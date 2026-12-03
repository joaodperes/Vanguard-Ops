/** First paint policy for sign-in, and the dev session secret that keeps you
 *  signed in across `next dev` restarts.
 *
 *  Contract under test:
 *   1. the game hub is only painted when a session resolved *and* its profile
 *      loaded — never a hub with a blank profile behind it;
 *   2. every other outcome lands on the sign-in screen, and a guest reaches the
 *      game only by pressing "Continue as guest";
 *   3. a cookie that no longer verifies is reported as expired and cleared, so
 *      the client stops reusing an account playerKey it cannot authorise;
 *   4. `bun run dev` seeds a stable VANGUARD_SESSION_SECRET once, into the
 *      git-ignored .env.local, so dev sessions survive restarts.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mayEnterGame, resolveAuthBoot, type ProfileProbe, type SessionProbe } from "../src/lib/auth-boot";

const source = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const repoFile = (rel: string) => new URL(`../${rel}`, import.meta.url).pathname;

describe("boot decision", () => {
  test("a resolved session with a loaded profile goes straight to the hub", () => {
    const decision = resolveAuthBoot({ session: "authenticated", profile: "loaded" });
    expect(decision).toEqual({ authState: "authenticated", screen: "menu", discardSession: false, notice: null });
    expect(mayEnterGame(decision, true)).toBe(true);
  });

  test("a first visit lands on the sign-in screen, not the hub", () => {
    const decision = resolveAuthBoot({ session: "guest", profile: "skipped" });
    expect(decision.authState).toBe("guest");
    expect(decision.screen).toBe("auth");
    expect(decision.notice).toBeNull();
    expect(mayEnterGame(decision, false)).toBe(false);
  });

  test("a guest is never auto-admitted even if a profile exists", () => {
    // Guests enter through the Auth screen's own button, which sets the screen
    // itself; boot must not do it for them.
    for (const profile of ["loaded", "missing", "authRequired", "error", "skipped"] as ProfileProbe[]) {
      expect(resolveAuthBoot({ session: "guest", profile }).screen).toBe("auth");
    }
  });

  test("an expired cookie clears the session and asks for a new sign-in", () => {
    const decision = resolveAuthBoot({ session: "expired", profile: "skipped" });
    expect(decision).toMatchObject({ authState: "guest", screen: "auth", discardSession: true });
    expect(decision.notice).toContain("expired");
  });

  test("a session whose profile cannot be loaded never paints an empty hub", () => {
    for (const profile of ["missing", "authRequired", "error", "skipped"] as ProfileProbe[]) {
      const decision = resolveAuthBoot({ session: "authenticated", profile });
      expect({ profile, screen: decision.screen }).toEqual({ profile, screen: "auth" });
      expect(decision.discardSession).toBe(true);
      expect(decision.notice).toContain("sign in again");
      expect(mayEnterGame(decision, false)).toBe(false);
    }
  });

  test("an unreachable server does not destroy the cookie", () => {
    const decision = resolveAuthBoot({ session: "error", profile: "skipped" });
    expect(decision.screen).toBe("auth");
    expect(decision.discardSession).toBe(false);
    expect(decision.notice).toContain("guest");
  });

  test("the boot probes cover every state combination without throwing", () => {
    const sessions: SessionProbe[] = ["authenticated", "guest", "expired", "error"];
    const profiles: ProfileProbe[] = ["loaded", "authRequired", "missing", "error", "skipped"];
    for (const session of sessions) {
      for (const profile of profiles) {
        const decision = resolveAuthBoot({ session, profile });
        expect(["auth", "menu"]).toContain(decision.screen);
        // Only a fully resolved account may reach the hub.
        if (decision.screen === "menu") {
          expect(session).toBe("authenticated");
          expect(profile).toBe("loaded");
        }
      }
    }
  });
});

describe("wiring", () => {
  test("the page boots through the shared decision instead of inline branches", () => {
    const page = source("src/app/page.tsx");
    expect(page).toContain("resolveAuthBoot({ session, profile })");
    expect(page).toContain('setScreen(decision.screen)');
    // The hub is gated on a loaded profile.
    expect(page).toContain('(!profile && screen !== "auth")');
    // A missing profile retries, then falls back to sign-in.
    expect(page).toContain("We could not load your profile");
  });

  test("the session probe distinguishes a first visit from a dead session", () => {
    const route = source("src/app/api/auth/me/route.ts");
    expect(route).toContain("expired: true");
    expect(route).toContain("clearSessionCookie(res, req)");
    expect(route).toContain("SESSION_COOKIE");
  });

  test("the profile load reports auth-required separately from a transient error", () => {
    const store = source("src/lib/game-store.ts");
    expect(store).toContain("authRequired?: boolean");
    expect(store).toContain("return { ok: false, authRequired, status: res.status };");
  });
});

describe("dev session secret", () => {
  const script = repoFile("scripts/dev-session-secret.ts");
  const runIn = (cwd: string, env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [script], {
      cwd,
      env: { ...process.env, VANGUARD_SESSION_SECRET: "", ...env },
      encoding: "utf8",
    });

  test("writes a stable secret once and stays idempotent", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanguard-secret-"));
    const first = runIn(dir);
    expect(first.status).toBe(0);
    const written = readFileSync(join(dir, ".env.local"), "utf8");
    const match = written.match(/^VANGUARD_SESSION_SECRET=([0-9a-f]{64})$/m);
    expect(match).not.toBeNull();

    const second = runIn(dir);
    expect(second.status).toBe(0);
    const after = readFileSync(join(dir, ".env.local"), "utf8");
    expect(after).toBe(written);                       // no second key, no re-roll
    expect(after.match(/VANGUARD_SESSION_SECRET=/g)!.length).toBe(1);
    expect(after).toContain(match![1]);                 // the same secret survives
  });

  test("keeps existing .env.local content, e.g. DATABASE_URL", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanguard-secret-"));
    writeFileSync(join(dir, ".env.local"), 'DATABASE_URL="file:./dev.db"');
    expect(runIn(dir).status).toBe(0);
    const written = readFileSync(join(dir, ".env.local"), "utf8");
    expect(written).toContain('DATABASE_URL="file:./dev.db"');
    expect(written).toMatch(/^VANGUARD_SESSION_SECRET=[0-9a-f]{64}$/m);
  });

  test("respects an externally provided secret and writes nothing", () => {
    const dir = mkdtempSync(join(tmpdir(), "vanguard-secret-"));
    const res = runIn(dir, { VANGUARD_SESSION_SECRET: "provided-by-env" });
    expect(res.status).toBe(0);
    expect(existsSync(join(dir, ".env.local"))).toBe(false);
  });

  test("bun run dev seeds the secret before the server starts", () => {
    const scripts = JSON.parse(source("package.json")).scripts as Record<string, string>;
    expect(scripts.dev.startsWith("bun scripts/dev-session-secret.ts &&")).toBe(true);
    expect(scripts.dev).toContain("next dev");
  });

  test(".env.example documents the secret and stays committed", () => {
    expect(source(".env.example")).toContain("VANGUARD_SESSION_SECRET");
    expect(source(".gitignore")).toContain("!.env.example");
  });
});
