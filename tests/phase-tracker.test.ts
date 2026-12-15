/** Phase Tracker — the Mauler CS focus-fire magazine.
 *
 *  Two promises are tested here:
 *  1. The projected rays are not decoration. While the tracker is fitted the
 *     pellet pattern is deterministic and both firing paths (offline engine and
 *     authoritative server) consume the exact same solution, so a ray the player
 *     sees is a ray that gets fired.
 *  2. Holding the sights long enough really does put the whole load on one
 *     point — and that point is worth a kill, which is the whole reason to fit
 *     the thing.
 */
import { readFileSync } from "fs";
import { describe, expect, test } from "bun:test";
import { ATTACHMENTS, compatibleAttachments, weaponById } from "../src/lib/game-data";
import { shotgunConeRadians } from "../src/lib/shotgun-pattern";
import type { Vec3 } from "../src/lib/game-protocol";
import {
  PHASE_TRACKER_ATTACHMENT_ID, PHASE_TRACKER_FOCUS_MS, PHASE_TRACKER_WEAPON_ID,
  phaseTrackerConverge, phaseTrackerConvergence, phaseTrackerEquipped, phaseTrackerFocus,
  phaseTrackerPellets, phaseTrackerSpreadDirections, phaseTrackerTarget,
} from "../src/lib/phase-tracker";

const MAULER = "shotgun_combat";
const mauler = weaponById(MAULER);
const stats = { spread: mauler.stats.spread, adsSpread: mauler.stats.adsSpread };
const AIM: Vec3 = [0, 0, 1];
const PITCHED_AIM: Vec3 = [Math.sin(0.35), Math.sin(-0.12), Math.cos(0.35)];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Where a pellet actually lands: walk its normalized ray to the target's depth. */
const impactAt = (origin: Vec3, dir: Vec3, reach: number): Vec3 =>
  [origin[0] + dir[0] * reach, origin[1] + dir[1] * reach, origin[2] + dir[2] * reach];

describe("Phase Tracker catalog entry", () => {
  const entry = ATTACHMENTS.find(a => a.id === PHASE_TRACKER_ATTACHMENT_ID)!;

  test("it is a magazine exclusive to the Mauler CS", () => {
    expect(entry).toBeDefined();
    expect(entry.name).toBe("Phase Tracker");
    expect(entry.slot).toBe("magazine");
    expect(entry.specialTag).toBe("Special");
    expect(entry.exclusiveWeaponIds).toEqual([MAULER]);
    expect(entry.weaponCategories).toEqual(["shotgun"]);
    // Geometry-only attachment: it must not smuggle in a damage or mag buff on
    // top of the pull-in, or the one-shot would come from the numbers instead.
    expect(entry.effects).toEqual({});
  });

  test("only the Mauler CS can reach it", () => {
    expect(compatibleAttachments(MAULER, "magazine")).toContain(PHASE_TRACKER_ATTACHMENT_ID);
    for (const other of ["shotgun_auto", "shotgun_br", "shotgun_pump", "shotgun_breach"]) {
      if (weaponById(other)?.category !== "shotgun") continue;
      expect(compatibleAttachments(other, "magazine")).not.toContain(PHASE_TRACKER_ATTACHMENT_ID);
    }
  });

  test("the old magazines stay available on the Mauler", () => {
    const pool = compatibleAttachments(MAULER, "magazine");
    for (const id of ["mag_quickdraw", "mag_shell_carrier", "mag_dragons_breath", "mag_beanbag"]) {
      expect(pool).toContain(id);
    }
  });

  test("the equipped check needs both the gun and the magazine", () => {
    expect(phaseTrackerEquipped(MAULER, PHASE_TRACKER_ATTACHMENT_ID)).toBe(true);
    expect(phaseTrackerEquipped(MAULER, null)).toBe(false);
    expect(phaseTrackerEquipped(MAULER, "mag_quickdraw")).toBe(false);
    expect(phaseTrackerEquipped("shotgun_auto", PHASE_TRACKER_ATTACHMENT_ID)).toBe(false);
  });
});

describe("Phase Tracker charge", () => {
  test("the meter fills over the advertised 1.2 s of sight time", () => {
    expect(PHASE_TRACKER_FOCUS_MS).toBe(1200);
    expect(phaseTrackerFocus(true, 1000, 1000)).toBe(0);
    expect(phaseTrackerFocus(true, 1000, 1600)).toBeCloseTo(0.5, 6);
    expect(phaseTrackerFocus(true, 1000, 2200)).toBe(1);
    expect(phaseTrackerFocus(true, 1000, 60000)).toBe(1);
  });

  test("sights down means no charge at all", () => {
    expect(phaseTrackerFocus(false, 1000, 9000)).toBe(0);
    expect(phaseTrackerFocus(true, -Infinity, 9000)).toBe(0);
    expect(phaseTrackerFocus(true, Number.NaN, 9000)).toBe(0);
  });

  test("the pull-in is eased, monotonic, and still a full lock at full charge", () => {
    expect(phaseTrackerConvergence(0)).toBe(0);
    expect(phaseTrackerConvergence(1)).toBe(1);
    expect(phaseTrackerConvergence(0.5)).toBeCloseTo(0.5, 6);
    let previous = -1;
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const value = phaseTrackerConvergence(p);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
    // Early charge leans towards the meter, not the pattern: half a second in,
    // the pellets have barely moved.
    expect(phaseTrackerConvergence(0.4)).toBeLessThan(0.4);
  });
});

describe("Phase Tracker pattern", () => {
  test("pellet zero keeps riding the reticle and the rest stay inside the cone", () => {
    const dirs = phaseTrackerSpreadDirections(AIM, stats, true, 8);
    expect(dirs).toHaveLength(8);
    expect(dirs[0]).toEqual(AIM);
    const cone = Math.atan(Math.tan(shotgunConeRadians(stats, true)));
    for (const dir of dirs) {
      expect(len(dir)).toBeCloseTo(1, 6);
      expect(angle(dir, AIM)).toBeLessThanOrEqual(cone + 1e-6);
    }
  });

  test("the pattern is deterministic — that is what makes the rays honest", () => {
    expect(phaseTrackerSpreadDirections(PITCHED_AIM, stats, true, 8))
      .toEqual(phaseTrackerSpreadDirections(PITCHED_AIM, stats, true, 8));
    // ...and it does not depend on the caller's random source at all.
    const hip = phaseTrackerSpreadDirections(AIM, stats, false, 8);
    const ads = phaseTrackerSpreadDirections(AIM, stats, true, 8);
    const widest = (dirs: Vec3[]) => Math.max(...dirs.map(d => angle(d, AIM)));
    expect(widest(hip)).toBeGreaterThan(widest(ads));
  });

  test("pellets fan out instead of stacking on one spoke", () => {
    const dirs = phaseTrackerSpreadDirections(AIM, stats, true, 8).slice(1);
    for (let a = 0; a < dirs.length; a++) {
      for (let b = a + 1; b < dirs.length; b++) {
        expect(angle(dirs[a], dirs[b])).toBeGreaterThan(1e-4);
      }
    }
  });
});

describe("Phase Tracker pull-in", () => {
  const origin: Vec3 = [0, 1.5, 0];
  const target: Vec3 = [1.2, 1.4, 10];
  const reach = len(sub(target, origin));

  test("zero convergence leaves the pattern untouched", () => {
    const base = phaseTrackerSpreadDirections(AIM, stats, true, 8);
    expect(phaseTrackerConverge(origin, base, target, 0)).toEqual(base);
    expect(phaseTrackerConverge(origin, base, null, 1)).toEqual(base);
  });

  test("a full charge lands every pellet on the same point", () => {
    const base = phaseTrackerSpreadDirections(AIM, stats, true, 8);
    const locked = phaseTrackerConverge(origin, base, target, 1);
    for (const dir of locked) {
      const impact = impactAt(origin, dir, reach);
      expect(len(sub(impact, target))).toBeLessThan(1e-6);
    }
    // Every ray is the same ray.
    for (const dir of locked) expect(angle(dir, locked[0])).toBeLessThan(1e-6);
  });

  test("the pattern only ever tightens as the charge builds", () => {
    const base = phaseTrackerSpreadDirections(AIM, stats, true, 8);
    const toTarget: Vec3 = (() => {
      const d = sub(target, origin); const l = len(d);
      return [d[0] / l, d[1] / l, d[2] / l];
    })();
    const spreadAt = (c: number) =>
      phaseTrackerConverge(origin, base, target, c).reduce((sum, dir) => sum + angle(dir, toTarget), 0);
    let previous = spreadAt(0);
    for (const c of [0.25, 0.5, 0.75, 1]) {
      const value = spreadAt(c);
      expect(value).toBeLessThanOrEqual(previous + 1e-9);
      previous = value;
    }
    expect(previous).toBeLessThan(1e-6);
  });

  test("it is not a magnet through walls: the client and server both gate on line of sight", () => {
    const hudSrc = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    const serverSrc = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");
    expect(hudSrc).toContain("const locked = !!target && this.hasLineOfSight(origin, target.point);");
    expect(serverSrc).toContain("return hasLineOfSight(room,origin,target.point)?target.point:null;");
  });
});

describe("Phase Tracker target", () => {
  const origin: Vec3 = [0, 1.5, 0];

  test("it picks the nearest body the reticle actually meets", () => {
    const bodies = [
      { id: "far", pos: [0, 0, 12] as Vec3 },
      { id: "near", pos: [0.05, 0, 5] as Vec3 },
      { id: "behind", pos: [0, 0, -6] as Vec3 },
    ];
    const target = phaseTrackerTarget(origin, AIM, 20, bodies)!;
    expect(target.id).toBe("near");
    // Centre of mass sits above the feet, not on them.
    expect(target.point[1]).toBeGreaterThan(0.9);
    expect(target.point[1]).toBeLessThan(1.8);
  });

  test("dead bodies and out-of-range bodies are ignored", () => {
    expect(phaseTrackerTarget(origin, AIM, 20, [{ id: "dead", pos: [0, 0, 5] as Vec3, alive: false }])).toBeNull();
    expect(phaseTrackerTarget(origin, AIM, 3, [{ id: "far", pos: [0, 0, 5] as Vec3 }])).toBeNull();
    expect(phaseTrackerTarget(origin, AIM, 20, [])).toBeNull();
  });
});

describe("Phase Tracker shots", () => {
  const origin: Vec3 = [0, 1.5, 0];
  const target: Vec3 = [0.8, 1.35, 9];
  const shot = (overrides: Partial<Parameters<typeof phaseTrackerPellets>[0]> = {}) => phaseTrackerPellets({
    weaponId: MAULER, magazine: PHASE_TRACKER_ATTACHMENT_ID, origin, aimDir: AIM,
    stats, aiming: true, count: mauler.stats.pellets ?? 1, focus: 1, target, ...overrides,
  });

  test("no tracker, no change: the ordinary random pattern keeps its path", () => {
    expect(shot({ magazine: "mag_quickdraw" })).toBeNull();
    expect(shot({ weaponId: "shotgun_auto" })).toBeNull();
    expect(shot({ magazine: undefined })).toBeNull();
  });

  test("hipfire prints the pattern but never pulls it in", () => {
    const hip = shot({ aiming: false })!;
    expect(hip).toEqual(phaseTrackerSpreadDirections(AIM, stats, false, mauler.stats.pellets ?? 1));
  });

  test("a charged ADS shot converges on the body under the reticle", () => {
    const dirs = shot()!;
    const reach = len(sub(target, origin));
    const impacts = dirs.map(dir => impactAt(origin, dir, reach));
    for (const impact of impacts) expect(len(sub(impact, target))).toBeLessThan(1e-6);
  });

  test("the full charge is worth the kill", () => {
    // Eight pellets, each at the catalog's per-pellet damage, all landing on the
    // same body. If a future damage pass quietly makes this number smaller than
    // a full health pool, the attachment's entire reason to exist is gone.
    const perTarget = (mauler.stats.pellets ?? 1) * mauler.stats.damage;
    expect(perTarget).toBeGreaterThanOrEqual(100);
    expect(mauler.stats.pellets).toBe(8);
    expect(mauler.stats.damage).toBe(15);
  });
});

describe("Phase Tracker wiring", () => {
  const engineSrc = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
  const serverSrc = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");
  const hudSrc = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");

  test("both firing paths consume the same solution", () => {
    expect(engineSrc).toContain("const phaseShot = multiPelletShotgun ? this.phaseTrackerSolution(origin, dir, now, pelletStats) : null;");
    expect(serverSrc).toContain("const phaseDirs = multiPelletShotgun ? phaseTrackerPellets({");
    expect(engineSrc).toContain("const pdir = phaseShot ? phaseShot.dirs[i]");
    expect(serverSrc).toContain("const dir = phaseDirs ? phaseDirs[i]");
  });

  test("the server charges the tracker from its own ADS clock", () => {
    expect(serverSrc).toContain("focus: phaseTrackerFocus(shotgunAds, room.adsStartedAt.get(p.id) ?? -Infinity, now),");
    expect(engineSrc).toContain("this.phaseRayFocus = phaseTrackerFocus(true, this.phaseTrackerAdsAt, now);");
  });

  test("the projected rays are drawn, throttled, and torn down with the engine", () => {
    expect(engineSrc).toContain("this.updatePhaseTrackerRays(now);");
    expect(engineSrc).toContain("PHASE_TRACKER_RAY_CAPACITY");
    expect(engineSrc).toContain("this.phaseRayNextAt = now + 70;");
    expect(engineSrc).toContain("this.clearPhaseTrackerRays();\n    this.clearMechCockpit();");
    expect(engineSrc).toContain("geometry.setDrawRange(0, count * 2);");
  });

  test("the HUD shows the charge and its lock", () => {
    expect(hudSrc).toContain('data-testid="phase-tracker-meter"');
    expect(hudSrc).toContain("hud.phaseTrackerFocus");
    expect(hudSrc).toContain("hud.phaseTrackerLocked");
  });
});
