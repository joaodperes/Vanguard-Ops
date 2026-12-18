/** Melee weapon silhouettes and swings.
 *
 *  Reported, in the player's words:
 *   - the tactical knife "ends a bit blunt rather than having a tipped edge",
 *     and swings "like using a cleaver to cut something, rather than a stab";
 *   - the machete should have "a wider blade at the end, as in real life";
 *   - the hammer "doesn't really look like a hammer at the top", its heavy part
 *     is "sideways instead of facing the enemies when swinging", it should be
 *     held in both hands, and the swing should "charge before crashing down
 *     massively" instead of being a slow top-down movement.
 *
 *  These tests measure the built geometry and the sampled swing curves, so the
 *  regressions they guard are the ones that were actually visible in play.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { buildMeleeWeaponParts } from "../src/lib/melee-model";
import {
  MELEE_UPRIGHT_PITCH, SLAM_CHARGE_END, SLAM_CRASH_END,
  meleeHoldPose, meleeSlamDrive, meleeStyle, meleeSwingMs, meleeSwingPose, meleeUsesTwoHands,
} from "../src/lib/melee-styles";

type V = { x: number; y: number; z: number };
type Tri = { a: V; b: V; c: V };

/** Every triangle of the built weapon, in the weapon's own model space. */
function triangles(id: string): Tri[] {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial();
  buildMeleeWeaponParts(id, material, material, (part, x, y, z) => {
    part.position.set(x, y, z);
    group.add(part);
  });
  group.updateMatrixWorld(true);
  const out: Tri[] = [];
  group.traverse((obj: unknown) => {
    const mesh = obj as {
      isMesh?: boolean; geometry?: THREE.BufferGeometry;
      localToWorld?: (v: THREE.Vector3) => THREE.Vector3;
    };
    if (!mesh.isMesh || !mesh.geometry) return;
    const position = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex();
    const at = (i: number): V => {
      const v = new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i));
      mesh.localToWorld!(v);
      return { x: v.x, y: v.y, z: v.z };
    };
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const [i0, i1, i2] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
      out.push({ a: at(i0), b: at(i1), c: at(i2) });
    }
  });
  return out;
}

const extent = (values: number[]) => Math.max(...values) - Math.min(...values);
/** Coordinates of every mesh vertex (used for overall size only). */
function vertices(tris: Tri[]): V[] {
  const out: V[] = [];
  for (const t of tris) out.push(t.a, t.b, t.c);
  return out;
}

/** The silhouette the player actually sees, measured from the geometry.
 *
 *  Every melee blade here is a flat plate whose face looks back at the eye, so
 *  the readable profile is the (length, height) plane: a blade's height at any
 *  station along its length is exactly what the report was about ("blunt end",
 *  "wider at the end", "the head faces sideways"). Rasterising the projected
 *  triangles gives that height per station without depending on how the
 *  geometry happens to be triangulated. */
function silhouette(tris: Tri[], window = { length: [-.90, .30], height: [-.16, .16] }) {
  const step = .002;
  const [u0, u1] = window.length, [v0, v1] = window.height;
  const nu = Math.ceil((u1 - u0) / step), nv = Math.ceil((v1 - v0) / step);
  const grid = new Uint8Array(nu * nv);
  const px = (u: number) => (u - u0) / step;
  const py = (v: number) => (v - v0) / step;
  for (const { a, b, c } of tris) {
    const p = [a, b, c].map(v => ({ u: v.z, v: v.x }));
    const minX = Math.max(0, Math.floor(Math.min(...p.map(q => px(q.u)))));
    const maxX = Math.min(nu - 1, Math.ceil(Math.max(...p.map(q => px(q.u)))));
    const minY = Math.max(0, Math.floor(Math.min(...p.map(q => py(q.v)))));
    const maxY = Math.min(nv - 1, Math.ceil(Math.max(...p.map(q => py(q.v)))));
    const area = (p[1].u - p[0].u) * (p[2].v - p[0].v) - (p[2].u - p[0].u) * (p[1].v - p[0].v);
    if (Math.abs(area) < 1e-12) continue;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const u = u0 + (x + .5) * step, v = v0 + (y + .5) * step;
        const w0 = ((p[1].u - u) * (p[2].v - v) - (p[2].u - u) * (p[1].v - v)) / area;
        const w1 = ((p[2].u - u) * (p[0].v - v) - (p[0].u - u) * (p[2].v - v)) / area;
        if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue;
        grid[y * nu + x] = 1;
      }
    }
  }
  /** Height of the silhouette at one station along the blade. */
  const heightAt = (station: number) => {
    const x = Math.round(px(station));
    if (x < 0 || x >= nu) return 0;
    let lo = Infinity, hi = -Infinity;
    for (let y = 0; y < nv; y++) if (grid[y * nu + x]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return lo === Infinity ? 0 : (hi - lo + 1) * step;
  };
  return { heightAt };
}

describe("tactical knife", () => {
  const tris = triangles("knife_tactical");
  const tipZ = Math.min(...vertices(tris).map(v => v.z));
  const profile = silhouette(tris);

  test("the blade ends in a point, not a squared-off end", () => {
    // A few millimetres from the end the silhouette has to be nearly nothing: a
    // box blade still shows its full 5 cm width right up to the tip, which is
    // exactly what read as blunt.
    expect(profile.heightAt(tipZ + .01)).toBeLessThan(.02);
    expect(profile.heightAt(tipZ + .03)).toBeLessThan(.035);
    // …while the middle of the blade is a real, wide blade.
    expect(profile.heightAt(tipZ + .12)).toBeGreaterThan(.045);
  });

  test("it is carried point-forward and thrusts, rather than chopping", () => {
    expect(meleeStyle("knife_tactical")).toBe("stab");
    // Held forward of upright: a knife standing over the fist swings like a cleaver.
    expect(meleeHoldPose("knife_tactical").pitch).toBeLessThan(MELEE_UPRIGHT_PITCH - .1);
    const pokes = [0, .1, .2, .3, .45, .6, .8, 1].map(p => meleeSwingPose("knife_tactical", p));
    // The strike is a lunge along the view axis, and it barely rotates: the
    // machete's chop turns the blade through -1.3 rad, the knife through a
    // fraction of that while travelling three times as far forward.
    const reach = Math.max(...pokes.map(p => Math.abs(p.z)));
    const rotation = Math.max(...pokes.map(p => Math.abs(p.pitch)));
    const chopPitch = Math.max(...[0, .25, .5, .75, 1].map(p => Math.abs(meleeSwingPose("machete", p).pitch)));
    expect(reach).toBeGreaterThan(.45);
    expect(rotation).toBeLessThan(chopPitch * .6);
    // …that punches out early and is drawn back for the rest of the frame.
    expect(Math.abs(meleeSwingPose("knife_tactical", .26).z)).toBeGreaterThan(.45);
    expect(Math.abs(meleeSwingPose("knife_tactical", .85).z)).toBeLessThan(.15);
  });
});

describe("machete", () => {
  const tris = triangles("machete");
  const verts = vertices(tris);
  const tipZ = Math.min(...verts.map(v => v.z));
  const profile = silhouette(tris);

  test("the blade widens toward the tip", () => {
    // The flare is the whole point of a machete: the far third has to be clearly
    // deeper than the ricasso, and the widest point must be out near the end.
    const ricasso = profile.heightAt(-.05);
    const belly = profile.heightAt(tipZ + .12);
    expect(ricasso).toBeGreaterThan(.045);
    expect(belly).toBeGreaterThan(ricasso * 1.4);
  });

  test("it keeps its long chopping blade and its chop", () => {
    expect(meleeStyle("machete")).toBe("vertical");
    expect(extent(verts.map(v => v.z))).toBeGreaterThan(.45);
  });
});

describe("hammer", () => {
  const tris = triangles("hammer");
  const verts = vertices(tris);
  const tipZ = Math.min(...verts.map(v => v.z));
  const profile = silhouette(tris, { length: [-.95, .45], height: [-.30, .30] });

  test("the heavy part is a big flat face looking down the swing", () => {
    // The striking face sits at the far end and is wide across the swing plane:
    // the old head was a box lying across X, so only a cheek pointed at the
    // target. Its mass is also deep along the haft, i.e. a head, not a plate.
    expect(profile.heightAt(tipZ + .02)).toBeGreaterThan(.14);
    expect(profile.heightAt(tipZ + .15)).toBeGreaterThan(.14);
    expect(profile.heightAt(-.05)).toBeLessThan(.09); // the haft, for contrast
    const headDepth = extent(verts.filter(v => v.z <= tipZ + .30).map(v => v.z));
    expect(headDepth).toBeGreaterThan(.18);
  });

  test("the haft is long enough for two fists", () => {
    const haftLength = extent(verts.map(v => v.z));
    expect(haftLength).toBeGreaterThan(.85);
  });

  test("it is held in both hands", () => {
    expect(meleeUsesTwoHands("hammer")).toBe(true);
    // The hold pulls the weapon in towards the middle of the screen for the
    // second hand, rather than leaving it parked at the right edge.
    expect(meleeHoldPose("hammer").x).toBeLessThan(0);
  });

  test("the sledge is carried across the body, not folded into it", () => {
    // Reported: the left (support) arm looked like it grew straight out of the
    // chest. The haft leaned the wrong way — a negative roll tipped the head to
    // the player's right, so the support hand had to reach back across the
    // shoulders. A positive roll and yaw swing the head and the leading fist out
    // over the empty left side of the frame instead.
    const hold = meleeHoldPose("hammer");
    expect({ roll: hold.roll > 0, yaw: hold.yaw > 0 }).toEqual({ roll: true, yaw: true });
    // Still a two-handed carry, out in front, angled down like a sledge.
    expect(meleeUsesTwoHands("hammer")).toBe(true);
    expect(hold.pitch).toBeGreaterThan(.5);
    expect(hold.y).toBeLessThan(0);
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain("meleeUsesTwoHands(wid)");
    expect(engine).toContain("Two-handed melee");
  });
});

describe("hammer swing: charge, then crash", () => {
  const steps = 400;
  const drive = Array.from({ length: steps + 1 }, (_, i) => meleeSlamDrive(i / steps));
  const rates = drive.slice(1).map((v, i) => Math.abs(v - drive[i]));
  const inWindow = (from: number, to: number) =>
    rates.filter((_, i) => (i + .5) / steps >= from && (i + .5) / steps <= to);
  const peak = (v: number[]) => Math.max(...v);

  test("the wind-up lifts the head behind the shoulder", () => {
    expect(drive[0]).toBeCloseTo(0, 6);
    // Most of the charge is spent raised (negative drive = lifted).
    expect(meleeSlamDrive(SLAM_CHARGE_END)).toBeLessThan(-.35);
    expect(meleeSlamDrive(SLAM_CHARGE_END * .5)).toBeLessThan(0);
  });

  test("the crash is several times faster than the charge", () => {
    const chargeRate = peak(inWindow(0, SLAM_CHARGE_END));
    const crashRate = peak(inWindow(SLAM_CHARGE_END, SLAM_CRASH_END));
    expect(crashRate).toBeGreaterThan(chargeRate * 4);
    // The crash is a short, sharp window, not a sweep.
    expect(SLAM_CRASH_END - SLAM_CHARGE_END).toBeLessThan(.25);
  });

  test("it bottoms out, then settles back to rest", () => {
    expect(meleeSlamDrive(SLAM_CRASH_END)).toBeCloseTo(1, 6);
    expect(meleeSlamDrive(1)).toBeCloseTo(0, 6);
    // Weighted recovery: still low a moment after impact, not a spring back.
    expect(meleeSlamDrive(SLAM_CRASH_END + .05)).toBeGreaterThan(.7);
  });

  test("the pose it produces drives the head down through the frame", () => {
    const raised = meleeSwingPose("hammer", SLAM_CHARGE_END * .9);
    const struck = meleeSwingPose("hammer", SLAM_CRASH_END);
    // Positive pitch raises (the engine adds the hold pose on top), so the
    // lift is positive here and the strike plunges well below it.
    expect(raised.pitch).toBeGreaterThan(0);
    expect(struck.pitch).toBeLessThan(raised.pitch - 1);
    expect(struck.z).toBeLessThan(0);
    expect(meleeSwingPose("hammer", 0)).toMatchObject({ pitch: 0, yaw: 0, roll: 0 });
    expect(meleeSwingPose("hammer", 1).pitch).toBeCloseTo(0, 6);
  });

  test("the visual swing is shorter than the fire-rate cooldown", () => {
    // The hammer's cooldown is ~1.43 s; a symmetric sine over that was the slow
    // top-down sweep. The charge/crash is compressed into a readable frame.
    expect(meleeSwingMs("hammer", 971)).toBeLessThanOrEqual(640);
    expect(meleeSwingMs("machete", 612)).toBe(612);
  });
});
