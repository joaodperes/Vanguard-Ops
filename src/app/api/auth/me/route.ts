import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, clearSessionCookie, getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET /api/auth/me — returns the logged-in account info, or 401 for guests.
// A cookie that did not resolve is reported as `expired` and cleared here, so
// the client can tell "first visit" apart from "session died" and show the
// sign-in screen instead of falling back to a playerKey it may not use.
export async function GET(req: NextRequest) {
  const session = await getSession(req);
  if (!session) {
    const hadCookie = !!req.cookies.get(SESSION_COOKIE)?.value;
    const res = NextResponse.json(
      hadCookie ? { authenticated: false, expired: true } : { authenticated: false },
      { status: 401 },
    );
    if (hadCookie) clearSessionCookie(res, req);
    return res;
  }
  return NextResponse.json({
    authenticated: true,
    playerKey: session.playerKey,
    playerId: session.playerId,
    name: session.name,
    email: session.email,
  });
}
