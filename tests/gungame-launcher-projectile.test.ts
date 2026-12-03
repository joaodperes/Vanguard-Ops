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

const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");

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
});
