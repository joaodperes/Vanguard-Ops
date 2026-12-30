// ============================================================================
// VANGUARD OPS — Lightweight credentials auth (no external deps)
// - Password hashing: Node crypto.scrypt (salt + hash, stored as "salt:hash")
// - Session token: base64url({ sub, exp }).base64url(hmac-sha256(payload))
//   signed with a server secret (env VANGUARD_SESSION_SECRET, or an ephemeral
//   per-process 256-bit CSPRNG fallback — never a hardcoded secret in git).
// - Guest mode: if no session cookie is present, API routes fall back to the
//   client-supplied playerKey ONLY if that playerKey does not belong to a
//   password-protected User account.
// ============================================================================
import { scrypt as scryptCb, randomBytes, createHmac, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number
) => Promise<Buffer>;

const SESSION_COOKIE = "vanguard_session";
const SESSION_TTL_DAYS = 30;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const MAX_PASSWORD_LENGTH = 128;
const MAX_PLAYER_KEY_LENGTH = 128;

// Precomputed dummy hash (salt:hash) for constant-time missing-user login checks.
const DUMMY_PASSWORD_HASH =
  "000102030405060708090a0b0c0d0e0f:" + "00".repeat(64);

const globalForAuth = globalThis as unknown as {
  __vanguardEphemeralSecret?: string;
  __vanguardSecretWarningShown?: boolean;
};

function sessionSecret(): string {
  const envSecret = process.env.VANGUARD_SESSION_SECRET?.trim();
  if (envSecret) return envSecret;

  if (!globalForAuth.__vanguardEphemeralSecret) {
    globalForAuth.__vanguardEphemeralSecret = randomBytes(32).toString("hex");
    if (process.env.NODE_ENV === "production" && !globalForAuth.__vanguardSecretWarningShown) {
      globalForAuth.__vanguardSecretWarningShown = true;
      console.error(
        "[auth] VANGUARD_SESSION_SECRET is not set. Generated an ephemeral per-process secret; " +
        "sessions and profile export signatures will reset on restart. Set VANGUARD_SESSION_SECRET in production."
      );
    }
  }
  return globalForAuth.__vanguardEphemeralSecret;
}

function domainKey(purpose: string): Buffer {
  return createHmac("sha256", sessionSecret()).update(purpose).digest();
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

// ---- Player key generation ----
export function generatePlayerKey(): string {
  return "p_" + randomBytes(12).toString("hex");
}

// ---- Password hashing ----
export async function hashPassword(password: string): Promise<string> {
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new Error("Password exceeds maximum length");
  }
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!password || password.length > MAX_PASSWORD_LENGTH) return false;
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  const derived = await scrypt(password, salt, 64);
  const a = Buffer.from(hashHex, "hex");
  const b = derived;
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function dummyVerifyPassword(password: string): Promise<void> {
  try {
    await verifyPassword(password.slice(0, MAX_PASSWORD_LENGTH), DUMMY_PASSWORD_HASH);
  } catch {
    // Ignore errors from dummy verification.
  }
}

// ---- Session token ----
function b64url(s: string | Buffer): string {
  return Buffer.from(s as string | Buffer).toString("base64url");
}

export function createSessionToken(playerId: string, ttlMs = SESSION_TTL_MS, now = Date.now()): string {
  const exp = now + ttlMs;
  const payload = b64url(JSON.stringify({ sub: playerId, exp }));
  const sig = createHmac("sha256", domainKey("session-v2")).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null, now = Date.now()): string | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expected = createHmac("sha256", domainKey("session-v2")).update(payload).digest("base64url");
  if (!safeEqualString(sig, expected)) return null;

  try {
    const raw = Buffer.from(payload, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as { sub?: unknown; exp?: unknown };
    if (typeof parsed.sub !== "string" || !parsed.sub) return null;
    if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || now >= parsed.exp) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

// ---- Profile export HMAC signing ----
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function signProfileExport(exportPayload: Record<string, unknown>): string {
  const { signature: _ignored, ...unsigned } = exportPayload;
  void _ignored;
  return createHmac("sha256", domainKey("profile-export-v1"))
    .update(canonicalJson(unsigned))
    .digest("base64url");
}

export function verifyProfileExport(
  exportPayload: Record<string, unknown>,
  signature: unknown,
): boolean {
  if (typeof signature !== "string" || !signature) return false;
  const expected = signProfileExport(exportPayload);
  return safeEqualString(signature, expected);
}

// ---- Online match-result HMAC signing ----
export interface SignedOnlineMatchPayload {
  nonce: string;
  playerKey: string;
  mode: string;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  won: boolean;
  placement: number;
  survivalWaves: number;
  participants: number;
  /** Signed map identity for contextual quest credit. */
  mapId?: string;
  /** Signed room atmosphere for Day/Night contextual quest credit. */
  timeOfDay?: import("./time-of-day").TimeOfDay;
  exp: number;
}

export function createOnlineMatchToken(
  data: Omit<SignedOnlineMatchPayload, "exp">,
  ttlMs = 10 * 60 * 1000,
  now = Date.now(),
): string {
  const payload = b64url(JSON.stringify({ ...data, exp: now + ttlMs }));
  const sig = createHmac("sha256", domainKey("online-match-v1")).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOnlineMatchToken(
  token: unknown,
  expectedPlayerKey: string,
  now = Date.now(),
): SignedOnlineMatchPayload | null {
  if (typeof token !== "string" || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", domainKey("online-match-v1")).update(payload).digest("base64url");
  if (!safeEqualString(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<SignedOnlineMatchPayload>;
    if (
      typeof parsed.nonce !== "string" ||
      typeof parsed.playerKey !== "string" ||
      parsed.playerKey !== expectedPlayerKey ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      now >= parsed.exp
    ) {
      return null;
    }
    return parsed as SignedOnlineMatchPayload;
  } catch {
    return null;
  }
}

// ---- Cookie helpers ----
function isSecureRequest(req?: NextRequest): boolean {
  if (req) {
    const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (fwdProto) return fwdProto === "https";
    return req.nextUrl?.protocol === "https:";
  }
  return process.env.NODE_ENV === "production";
}

export function setSessionCookie(res: NextResponse, token: string, req?: NextRequest): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): void {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: 0,
  });
}

function readCookie(req: NextRequest, name: string): string | undefined {
  return req.cookies.get(name)?.value;
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      const val = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return undefined;
}

export interface SessionInfo {
  playerKey: string;
  playerId: string;
  email: string;
  name: string;
}

async function resolveSessionByToken(token: string | undefined | null): Promise<SessionInfo | null> {
  const playerId = verifySessionToken(token);
  if (!playerId) return null;
  // Keep session resolution independent of newer Player columns. Existing
  // SQLite databases may not have received lazy schema additions yet; selecting
  // the entire Player row here would fail before getOrCreatePlayer can apply
  // its compatibility checks.
  const user = await db.user.findUnique({
    where: { playerId },
    select: {
      email: true,
      player: {
        select: {
          id: true,
          playerKey: true,
          name: true,
        },
      },
    },
  });
  if (!user || !user.player) return null;
  return {
    playerKey: user.player.playerKey,
    playerId: user.player.id,
    email: user.email,
    name: user.player.name,
  };
}

// Resolve the player from a session cookie. Returns null if no valid session.
export async function getSession(req: NextRequest): Promise<SessionInfo | null> {
  return resolveSessionByToken(readCookie(req, SESSION_COOKIE));
}

function sanitizeGuestPlayerKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PLAYER_KEY_LENGTH) return null;
  return trimmed;
}

// Resolve the effective playerKey for a request:
// 1. If a valid session cookie is present, use the account's playerKey.
// 2. Otherwise fall back to the client-supplied playerKey (guest mode) ONLY if
//    that playerKey does not belong to a password-protected User account.
export async function resolvePlayerKey(
  req: NextRequest,
  bodyPlayerKey?: string
): Promise<{ playerKey: string | null; session: SessionInfo | null; authRequired?: boolean }> {
  const session = await getSession(req);
  if (session) return { playerKey: session.playerKey, session, authRequired: false };
  const guestKey = sanitizeGuestPlayerKey(bodyPlayerKey);
  if (!guestKey) return { playerKey: null, session: null, authRequired: false };
  const existing = await db.player.findUnique({
    where: { playerKey: guestKey },
    select: { user: { select: { id: true } } },
  });
  if (existing?.user) {
    return { playerKey: null, session: null, authRequired: true };
  }
  return { playerKey: guestKey, session: null, authRequired: false };
}

/** Socket.IO equivalent of resolvePlayerKey using the HTTP handshake Cookie header. */
export async function resolveSocketPlayerKey(
  cookieHeader: string | undefined,
  claimedPlayerKey: unknown,
): Promise<{ playerKey: string | null; session: SessionInfo | null; authRequired?: boolean }> {
  const token = parseCookieHeader(cookieHeader, SESSION_COOKIE);
  const session = await resolveSessionByToken(token);
  if (session) return { playerKey: session.playerKey, session, authRequired: false };
  const guestKey = sanitizeGuestPlayerKey(claimedPlayerKey);
  if (!guestKey) return { playerKey: null, session: null, authRequired: false };
  const existing = await db.player.findUnique({
    where: { playerKey: guestKey },
    select: { user: { select: { id: true } } },
  });
  if (existing?.user) {
    return { playerKey: null, session: null, authRequired: true };
  }
  return { playerKey: guestKey, session: null, authRequired: false };
}

export { SESSION_COOKIE };
