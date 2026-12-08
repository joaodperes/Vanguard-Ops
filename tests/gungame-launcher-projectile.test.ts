/** Round 23 — "Gun Game: only the first projectile fires; later shots spend
 *  ammo but no projectile."
 *
 *  Reported on the launcher tier, both online and offline. Two defects lined up
 *  behind one symptom:
 *
 *   1. the shooter's own rocket was drawn from the *server echo* of the shot. The
 *      client ignores echoes whose attacker is itself, so once the client knew
 *      its own id every later rocket was dropped — the only rocket that ever
 *      appeared was the one fired before the id arrived;
 *   2. a shot fired from inside a cover volume (a deck hatch, a doorway) started
 *      the impact ray inside a box, so the travel distance collapsed to ~0 and
 *      the projectile existed for a single frame at the camera.
 *
 *  The launcher path is wiring, not physics, so it is pinned at the source: the
 *  spawn must not live inside the offline branch, and the impact distance must be
 *  floored.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { WEAPONS, weaponById } from "../src/lib/game-data";
import { blastCanDamage } from "../src/lib/explosion-damage-rules";
import { launcherSplashFactor } from "../src/lib/launcher-effects";

const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");

/** The launchers the Gun Game rotation can hand a player (no Wonder launchers). */
const gunGameLaunchers = WEAPONS
  .filter(weapon => weapon.category === "launcher" && !weapon.wonder)
  .map(weapon => weapon.id);

describe("launcher projectile wiring", () => {
  test("the shooter's own rocket is spawned locally, in both modes", () => {
    const branch = engine.slice(engine.indexOf("if (isRocket) {"));
    const spawn = branch.slice(0, branch.indexOf("} else if (this.opts.online)"));
    // The spawn call is outside any `if (!this.opts.online)` guard.
    expect(spawn).toContain('this.spawnRocketProjectile(origin, dir, this.getCurrentSkinId(),');
    expect(spawn).toContain("this.opts.online ? 0 : w.stats.damage, !this.opts.online);");
    expect(spawn).not.toContain("if (!this.opts.online)\n        this.spawnRocketProjectile");
    // Online damage stays server-authoritative: the local visual never splashes.
    expect(spawn).toContain("!this.opts.online);");
  });

  test("echoes of the shooter's own shot are still ignored for the visual", () => {
    // Otherwise the local rocket and the echo would draw two rockets for one shot.
    expect(engine).toContain("if (msg.attackerId !== this.selfId) {");
  });

  test("a rocket fired from inside cover still travels", () => {
    expect(engine).toContain("if (!Number.isFinite(maxT) || maxT < .2) maxT = 1.6;");
  });

  test("one shot draws one rocket, never two", () => {
    // "RL-7 in Gun Game does no damage": the optimistic local spawn drew the
    // rocket the player judges the shot by, and the self echo drew a second one
    // from the same origin. Two warheads, one explosion — and when the echo
    // landed short the player saw a hit that the server never scored. The echo
    // is now a no-op for explosives; the local spawn owns the visual.
    const selfEcho = engine.slice(engine.indexOf("// Self-fired shots were already given immediate audio/muzzle flash."));
    const branch = selfEcho.slice(0, selfEcho.indexOf('case "orbitalAbsorb"'));
    expect(branch).toContain("if (!!confirmed.explosive");
    expect(branch).not.toContain("spawnRocketProjectile");
  });

  test("every launcher the rotation can give deals lethal splash in Gun Game", () => {
    // The tier is only winnable if the warhead actually hurts its own lobby.
    expect(gunGameLaunchers.length).toBeGreaterThanOrEqual(3);
    for (const id of gunGameLaunchers) {
      // Gun Game is free-for-all-like: no team line can swallow a blast.
      expect({ id, friendly: blastCanDamage("me", "blue", "bot", "blue", "gungame") })
        .toEqual({ id, friendly: true });
      // ...and a direct hit is a hard hit: 150 for the RL-7, 63 for the
      // Breacher (a two-hit kill by design), 44 for the Swarm-3 before splash.
      expect({ id, hard: weaponById(id).stats.damage >= 40 }).toEqual({ id, hard: true });
      // Contact must still deliver most of the warhead, and fall off outward.
      expect({ id, close: launcherSplashFactor(id, 0, 1.9) >= 0.5 }).toEqual({ id, close: true });
      expect({ id, falls: launcherSplashFactor(id, 0, 1.9) >= launcherSplashFactor(id, 0.8, 1.9) })
        .toEqual({ id, falls: true });
    }
  });

  test("auto-reload runs after emitting the shot packet so magazine-emptying shots are not dropped", () => {
    // Firing the final shot in a magazine must emit the `shot` packet BEFORE
    // starting the auto-reload (`reload` packet). Otherwise the server receives
    // `reload` first, locks `reloadingPlayers`, and immediately drops the `shot`.
    const fireOneShot = engine.slice(engine.indexOf("private fireOneShot("));
    const fireBody = fireOneShot.slice(0, fireOneShot.indexOf("private throwThrowingKnife("));

    const shotEmitIndex = fireBody.indexOf('t: "shot"');
    const autoReloadIndex = fireBody.indexOf("const justEmptied = this.ammoInMag <= 0;");

    expect(shotEmitIndex).toBeGreaterThan(-1);
    expect(autoReloadIndex).toBeGreaterThan(-1);
    expect(autoReloadIndex).toBeGreaterThan(shotEmitIndex);
  });
});
