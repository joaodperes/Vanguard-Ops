import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  verifyPassword,
  dummyVerifyPassword,
  createSessionToken,
  setSessionCookie,
  MAX_PASSWORD_LENGTH,
} from "@/lib/auth";
import { SlidingWindowLimiter, clientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const loginIpLimiter = new SlidingWindowLimiter(25, 5 * 60 * 1000);
const loginEmailLimiter = new SlidingWindowLimiter(10, 5 * 60 * 1000);

// POST /api/auth/login { email, password }
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { email, password } = body as { email?: string; password?: string };
  const emailNorm = (email ?? "").trim().toLowerCase();

  if (!emailNorm || typeof password !== "string" || !password) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const ip = clientIpFromHeaders(req.headers);
  const ipDecision = loginIpLimiter.consume(`ip:${ip}`);
  const emailDecision = loginEmailLimiter.consume(`email:${emailNorm}`);
  if (!ipDecision.allowed || !emailDecision.allowed) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil(Math.max(ipDecision.retryAfterMs, emailDecision.retryAfterMs) / 1000),
    );
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
    );
  }

  // Round 20a: Catch DB errors and return a proper JSON response instead of
  // crashing with a 500 (which causes the client's res.json() to throw and
  // show "network error").
  let user;
  try {
    user = await db.user.findUnique({
      where: { email: emailNorm },
      select: {
        email: true,
        passwordHash: true,
        player: { select: { id: true, playerKey: true, name: true } },
      },
    });
  } catch (dbErr) {
    console.error("[auth/login] DB error:", dbErr);
    return NextResponse.json(
      { error: "Database unavailable — please try again. If this persists, the server may be initializing." },
      { status: 503 }
    );
  }
  if (!user || !user.player) {
    await dummyVerifyPassword(password);
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const token = createSessionToken(user.player.id);
  const res = NextResponse.json({
    ok: true,
    playerKey: user.player.playerKey,
    playerId: user.player.id,
    name: user.player.name,
    email: user.email,
  });
  setSessionCookie(res, token, req);
  return res;
}
