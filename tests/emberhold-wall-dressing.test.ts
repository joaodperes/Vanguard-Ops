/** Round 14e — Emberhold's weathering belongs on the castle, not the border.
 *
 *  castleWalls() only accepted tall, ground-standing masonry with no ballistic
 *  id. Both halves of that rule pointed away from the castle:
 *   - every battlements, tower and curtain of Emberhold stands on the raised
 *     courtyard at y=5, so "baseY <= 1.2" rejected all of them;
 *   - authored walls carry a ballistic id, and the blanket "no ballistic id"
 *     skip threw the rest out.
 *  The only masonry left was the generated `solid` barrier ring from
 *  regionBoundary(), which is why the moss, cracks and arrow loops grew on the
 *  map boundary while the castle itself stayed bare.
 */
import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/lib/game-protocol";
import type { CoverBox } from "../src/lib/game-protocol";
import {
  CASTLE_MOSS_PATTERNS,
  CASTLE_MOSS_PER_FACE_MAX,
  CASTLE_RUBBLE_MAX_PROUD,
  CASTLE_WALL_MIN_HEIGHT,
  castleWallDressing,
  castleWalls,
  type CastleWall,
} from "../src/lib/castle-wall-dressing";

const cover = MAPS["emberhold"].cover;
const walls = castleWalls(cover);
const details = castleWallDressing(cover);

/** Castle grounds: the raised courtyard and its ring of towers. The generated
 *  border barrier sits far outside this at |x| >= 85 or |z| >= 85. */
/** Corner towers reach z = ±49 and x = ±60; the barrier ring starts at 85. */
const onCastleGrounds = (b: CoverBox) => Math.abs(b.pos[0]) <= 62 && Math.abs(b.pos[2]) <= 52;

const wallOf = (d: { x: number; y: number; z: number }): CastleWall | undefined =>
  walls.find(w => {
    const [hx, hy, hz] = w.box.size;
    return Math.abs(d.x - w.box.pos[0]) <= hx + 0.6 &&
      Math.abs(d.z - w.box.pos[2]) <= hz + 0.6 &&
      d.y >= w.baseY - 0.6 && d.y <= w.topY + 0.6;
  });

describe("Emberhold castle dressing", () => {
  test("the castle is dressed, and the generated border is not", () => {
    expect(walls.length).toBeGreaterThanOrEqual(12);
    for (const wall of walls) {
      expect(wall.box.kind).toBe("cover");
      expect(onCastleGrounds(wall.box)).toBe(true);
      expect(wall.topY - wall.baseY).toBeGreaterThanOrEqual(CASTLE_WALL_MIN_HEIGHT);
    }
    // Not a single outer barrier segment may be dressed any more.
    const border = cover.filter(b => b.kind === "solid" && !b.ladder);
    expect(border.length).toBeGreaterThan(0);
    for (const b of border) expect(walls.some(w => w.box === b)).toBe(false);
  });

  test("towers, curtain walls, gatehouses and the keep all carry dressing", () => {
    const ids = walls.map(w => w.box.ballisticId ?? "");
    for (const required of ["raven-tower-base", "ash-tower-base", "bell-tower-base", "watch-tower-base",
      "north-east-curtain", "north-west-curtain", "gatehouse-west", "gatehouse-east", "donjon-core"]) {
      expect({ required, present: ids.includes(required) }).toEqual({ required, present: true });
    }
  });

  test("one dressing per vertical stack (courses never repeat their loops)", () => {
    const seen = new Set<string>();
    for (const wall of walls) {
      const key = `${Math.round(wall.box.pos[0] * 10)}:${Math.round(wall.box.pos[2] * 10)}`;
      expect({ key, dup: seen.has(key) }).toEqual({ key, dup: false });
      seen.add(key);
    }
  });

  test("every moss patch, crack, loop and rubble pile sits on a castle wall", () => {
    expect(details.length).toBeGreaterThan(0);
    for (const detail of details) {
      const wall = wallOf(detail);
      expect({ detail: detail.kind, onWall: !!wall }).toEqual({ detail: detail.kind, onWall: true });
      expect(onCastleGrounds({ pos: [detail.x, detail.y, detail.z], size: [0, 0, 0] } as unknown as CoverBox)).toBe(true);
    }
  });

  test("nothing protrudes into the strip the player can stand in", () => {
    for (const detail of details) {
      const wall = wallOf(detail)!;
      const [hx, , hz] = wall.box.size;
      // How far the detail's centre sits outside the wall face it dresses.
      const proud = detail.face === "north" || detail.face === "south"
        ? Math.abs(detail.z - wall.box.pos[2]) - hz
        : Math.abs(detail.x - wall.box.pos[0]) - hx;
      expect(proud).toBeLessThanOrEqual(CASTLE_RUBBLE_MAX_PROUD + 0.001);
    }
  });

  test("no painted-on openings, and moss stays a rare low-foot detail", () => {
    // Round 22: the arrow loops and their sills were near-black boxes standing
    // 2 cm proud of the masonry — black rectangles, never openings. They are
    // gone rather than faked; nothing in the grammar draws an opening now.
    expect(details.some(d => (d.kind as string) === "arrow_slit")).toBe(false);
    expect(details.some(d => (d.kind as string) === "slit_sill")).toBe(false);
    const moss = details.filter(d => d.kind === "moss");
    expect(moss.length).toBeGreaterThan(0);
    // At most two patches per face, so a wall reads as weathered, not blotched.
    const perFace = new Map<string, number>();
    for (const patch of moss) {
      // One wall face is identified by its wall and the axis it faces.
      const wall = wallOf(patch)!;
      const key = `${Math.round(wall.box.pos[0])}:${Math.round(wall.box.pos[2])}:${patch.face}`;
      perFace.set(key, (perFace.get(key) ?? 0) + 1);
      // Damp-foot moss: low on the wall, never mid-shield.
      expect(patch.y).toBeLessThan(wall.baseY + 2.6);
    }
    for (const count of perFace.values()) expect(count).toBeLessThanOrEqual(CASTLE_MOSS_PER_FACE_MAX);
    // …and the patches are not one repeated shape: the grammar has several
    // footprints, and a map this size uses more than one of them.
    const ratios = new Set(moss.map(p => `${(p.w / p.h).toFixed(2)}`));
    expect(ratios.size).toBeGreaterThanOrEqual(CASTLE_MOSS_PATTERNS);
  });
});
