import type { Vec3 } from "./game-protocol";

export const MAX_ACTIVE_ROOMS = 64;
export const MAX_ARENA_HEIGHT = 48;
export const DEFAULT_SHOT_ORIGIN_TOLERANCE = 3.2;
export const DEFAULT_EYE_HEIGHT = 1.6;
export const DEFAULT_RELOAD_GRACE_MS = 120;

/**
 * Validates that a client-supplied shot ray has finite coordinates, a near-unit
 * direction vector, and an origin close to the server-authoritative player eye
 * position. Prevents cross-map wallbang / origin-spoof exploits on ALL weapons
 * (normal, special, underbarrel, and wonder).
 */
export function validateShotRay(
  origin: unknown,
  dir: unknown,
  playerPos: Vec3,
  maxOriginDistance = DEFAULT_SHOT_ORIGIN_TOLERANCE,
): boolean {
  if (!Array.isArray(origin) || origin.length !== 3) return false;
  if (!Array.isArray(dir) || dir.length !== 3) return false;
  if (!origin.every((v) => typeof v === "number" && Number.isFinite(v))) return false;
  if (!dir.every((v) => typeof v === "number" && Number.isFinite(v))) return false;

  const dirLen = Math.hypot(dir[0], dir[1], dir[2]);
  if (dirLen < 0.8 || dirLen > 1.2) return false;

  const eyeX = playerPos[0];
  const eyeY = playerPos[1] + DEFAULT_EYE_HEIGHT;
  const eyeZ = playerPos[2];
  const distFromEye = Math.hypot(origin[0] - eyeX, origin[1] - eyeY, origin[2] - eyeZ);
  return distFromEye <= maxOriginDistance;
}

/**
 * Validates and clamps a client- or simulation-supplied position to arena bounds.
 * Rejects NaN / Infinity / malformed coordinates by falling back to `fallback`,
 * and enforces both floor (0) and ceiling (`maxY`) bounds so clients cannot
 * float out of the arena or poison spatial indexes with NaN.
 */
export function sanitizeArenaPosition(
  raw: unknown,
  fallback: Vec3,
  mapSize: number,
  maxY = MAX_ARENA_HEIGHT,
): Vec3 {
  const lim = Math.max(1, mapSize - 1);
  if (
    !Array.isArray(raw) ||
    raw.length !== 3 ||
    !raw.every((v) => typeof v === "number" && Number.isFinite(v))
  ) {
    return [
      Math.max(-lim, Math.min(lim, Number.isFinite(fallback[0]) ? fallback[0] : 0)),
      Math.max(0, Math.min(maxY, Number.isFinite(fallback[1]) ? fallback[1] : 0)),
      Math.max(-lim, Math.min(lim, Number.isFinite(fallback[2]) ? fallback[2] : 0)),
    ];
  }
  return [
    Math.max(-lim, Math.min(lim, raw[0])),
    Math.max(0, Math.min(maxY, raw[1])),
    Math.max(-lim, Math.min(lim, raw[2])),
  ];
}

/**
 * Clamps a single movement update step from `prev` to `candidate` so clients
 * cannot teleport across the arena or speed-hack far beyond legitimate sprint,
 * perk, and launch-pad speeds while still accommodating network jitter.
 */
export function clampPlayerMovementStep(
  prev: Vec3,
  candidate: Vec3,
  elapsedMs: number,
  maxHorizontalSpeedPerSec = 28,
  horizontalSlack = 1.6,
  maxVerticalStep = 14,
): Vec3 {
  const dtSec = Math.min(0.5, Math.max(0.016, elapsedMs / 1000));
  const maxHoriz = dtSec * maxHorizontalSpeedPerSec + horizontalSlack;
  const dx = candidate[0] - prev[0];
  const dz = candidate[2] - prev[2];
  const dist = Math.hypot(dx, dz);

  let nextX = candidate[0];
  let nextZ = candidate[2];
  if (dist > maxHoriz && dist > 1e-6) {
    const scale = maxHoriz / dist;
    nextX = prev[0] + dx * scale;
    nextZ = prev[2] + dz * scale;
  }

  const dy = candidate[1] - prev[1];
  const nextY = Math.abs(dy) > maxVerticalStep
    ? prev[1] + Math.sign(dy) * maxVerticalStep
    : candidate[1];

  return [nextX, Math.max(0, nextY), nextZ];
}

/**
 * Returns true if the player is still inside an authoritative reload window
 * (minus a small latency grace so honest clients don't drop their first shot).
 */
export function isReloadLocked(
  reloadUntil: number | undefined,
  now: number,
  graceMs = DEFAULT_RELOAD_GRACE_MS,
): boolean {
  if (typeof reloadUntil !== "number" || !Number.isFinite(reloadUntil)) return false;
  return now < reloadUntil - graceMs;
}

/**
 * Checks whether a Socket.IO `Origin` header is permitted.
 * - If `allowedOriginsEnv` (comma-separated) is configured, only exact origins in
 *   that list (plus requests with no Origin header) are allowed.
 * - Otherwise permits localhost, 127.0.0.1, ::1, RFC1918 LAN addresses, and
 *   `.e2b.app` preview hosts so LAN/dev/sandbox play works without `origin: "*"`.
 */
export function isAllowedSocketOrigin(
  origin: string | undefined,
  allowedOriginsEnv = process.env.ALLOWED_ORIGINS,
): boolean {
  if (!origin) return true;

  if (allowedOriginsEnv && allowedOriginsEnv.trim().length > 0) {
    const allowed = allowedOriginsEnv
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.includes("*")) return true;
    return allowed.includes(origin);
  }

  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]") {
      return true;
    }
    if (host.endsWith(".local") || host.endsWith(".e2b.app")) {
      return true;
    }
    // RFC1918 private LAN ranges (10.x, 192.168.x, 172.16-31.x)
    if (
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
