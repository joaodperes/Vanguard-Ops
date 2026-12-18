/** Boot policy for the account/guest handoff.
 *
 *  The page used to decide this inline: any answer other than "yes, you are
 *  signed in" fell through to the guest branch while the boot screen was still
 *  a hub screen, so an unusable session could paint the game hub with no
 *  profile behind it (a "blank profile") until something else reloaded the
 *  page. This module is the single place that decides what the first paint is.
 *
 *  Rule: the hub is only ever shown when a session resolved *and* its profile
 *  loaded. Everything else lands on the auth screen, which is also the only
 *  place a guest can start from — nobody is silently dropped into the game.
 */

/** What `/api/auth/me` told us. */
export type SessionProbe =
  | "authenticated" // valid session cookie, account resolved
  | "guest"         // no cookie at all: a normal first visit
  | "expired"       // a cookie was sent but it no longer verifies
  | "error";        // the probe itself failed (offline, 5xx, DB down)

/** What the profile fetch for that identity told us. */
export type ProfileProbe =
  | "loaded"       // profile view came back
  | "authRequired" // key belongs to a password-protected account
  | "missing"      // no profile could be created/found
  | "error"        // request failed
  | "skipped";     // not attempted (no identity to load it for)

export interface BootDecision {
  authState: "authenticated" | "guest";
  screen: "auth" | "menu";
  /** Tear the unusable cookie down instead of reusing its playerKey. */
  discardSession: boolean;
  /** Shown once as a toast; null when nothing needs explaining. */
  notice: string | null;
}

const EXPIRED_NOTICE = "Your session expired — please sign in again.";
const UNLOADABLE_NOTICE = "We could not restore your account — please sign in again.";
const OFFLINE_NOTICE = "Could not reach the server. You can still play as a guest.";

/** Decide the first screen after boot probes complete. */
export function resolveAuthBoot(input: {
  session: SessionProbe;
  profile: ProfileProbe;
}): BootDecision {
  const { session, profile } = input;

  // Signed in and the profile actually loaded: straight to the hub.
  if (session === "authenticated" && profile === "loaded") {
    return { authState: "authenticated", screen: "menu", discardSession: false, notice: null };
  }

  // Signed in but the profile behind the cookie will not load. Never paint a
  // hub without a profile: drop the session and ask them to sign in again.
  if (session === "authenticated") {
    return {
      authState: "guest",
      screen: "auth",
      discardSession: true,
      notice: UNLOADABLE_NOTICE,
    };
  }

  // A cookie was present but no longer verifies (rotated secret, new token
  // format, deleted account). Clear it so the next visit is a clean guest.
  if (session === "expired") {
    return { authState: "guest", screen: "auth", discardSession: true, notice: EXPIRED_NOTICE };
  }

  // Probe failed: stay on the auth screen, but do not punish the cookie.
  if (session === "error") {
    return { authState: "guest", screen: "auth", discardSession: false, notice: OFFLINE_NOTICE };
  }

  // Plain guest. The auth screen is the first paint; entering the game is an
  // explicit choice ("Continue as guest"), never automatic.
  return { authState: "guest", screen: "auth", discardSession: false, notice: null };
}

/** True when the hub may be painted at all. */
export function mayEnterGame(decision: BootDecision, profileLoaded: boolean): boolean {
  return decision.screen === "menu" && decision.authState === "authenticated" && profileLoaded;
}
