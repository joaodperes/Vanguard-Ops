/** Lateral half of the stair design limit: a flight is a corridor, not just a
 *  height budget. A wall, railing or machine body standing through the treads
 *  leaves the headroom test satisfied and the flight unusable, so the compiler
 *  carves those bodies out and the validator refuses to ship any that survive.
 */
import { describe, expect, test } from "bun:test";
import { MAPS, MAP_LIST, PLAYER_RADIUS } from "../src/lib/game-protocol";
import type { CoverBox } from "../src/lib/game-protocol";
import {
  findStairCorridorBlockages,
  openStairCorridors,
  STAIR_CORRIDOR_MARGIN_M,
  STAIR_MIN_FRAGMENT_M,
} from "../src/lib/stair-design";

const box = (kind: CoverBox["kind"], pos: [number, number, number], size: [number, number, number]): CoverBox =>
  ({ kind, pos, size }) as CoverBox;

/** A three-tread flight climbing north along z, plus whatever is placed on it. */
const flight = (): CoverBox[] => [
  box("stair", [0, 0.2, 0], [1.15, 0.2, 0.5]),
  box("stair", [0, 0.41, -1], [1.15, 0.41, 0.5]),
  box("stair", [0, 0.61, -2], [1.15, 0.61, 0.5]),
];

describe("stair corridor limits", () => {
  test("no compiled map walls a flight in", () => {
    for (const entry of MAP_LIST) {
      const map = MAPS[entry.id as keyof typeof MAPS];
      expect({ map: entry.id, walled: findStairCorridorBlockages(map.cover) }).toEqual({
        map: entry.id, walled: [],
      });
    }
  });

  test("a post standing in the flight is reported and removed", () => {
    const post = box("cover", [0, 1.5, -1], [0.25, 1.5, 0.25]);
    const cover = [...flight(), post];
    const hits = findStairCorridorBlockages(cover);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].blocker).toBe("cover");
    const opened = openStairCorridors(cover);
    expect(findStairCorridorBlockages(opened)).toEqual([]);
    expect(opened.some(c => c.pos[1] === post.pos[1] && c.pos[2] === post.pos[2])).toBe(false);
  });

  test("an overhanging wall is split, not deleted, and keeps its identity", () => {
    const wall: CoverBox = { ...box("cover", [2.4, 1.5, -1], [1.2, 1.5, 2]), ballisticId: "wall-1" };
    const opened = openStairCorridors([...flight(), wall]);
    expect(findStairCorridorBlockages(opened)).toEqual([]);
    const survivors = opened.filter(c => c.pos[1] === wall.pos[1]);
    expect(survivors.length).toBeGreaterThan(0);
    for (const piece of survivors) expect(piece.ballisticId).toStartWith("wall-1");
    // Nothing was dropped: the wall still reaches its original far edge.
    const far = Math.max(...survivors.map(p => p.pos[0] + p.size[0]));
    expect(far).toBeCloseTo(3.6, 5);
  });

  test("the carve clears the actor capsule, not just the tread", () => {
    expect(STAIR_CORRIDOR_MARGIN_M).toBeGreaterThan(PLAYER_RADIUS);
    const wall = box("cover", [1.1, 1.5, -1], [0.3, 1.5, 2]);
    const opened = openStairCorridors([...flight(), wall]);
    const nearest = Math.min(...opened
      .filter(c => c.pos[1] === wall.pos[1])
      .map(c => Math.abs(c.pos[0]) - c.size[0]));
    expect(nearest).toBeGreaterThan(PLAYER_RADIUS);
  });

  test("a thin landing above a tread is a step, never a wall", () => {
    const landing = box("platform", [0, 0.75, -2.6], [1.4, 0.1, 1]);
    expect(findStairCorridorBlockages([...flight(), landing])).toEqual([]);
  });

  test("geometry below the flight is not a wall either", () => {
    const plinth = box("cover", [0, 0, -1], [0.25, 0.2, 0.25]);
    expect(findStairCorridorBlockages([...flight(), plinth])).toEqual([]);
  });

  test("ladder rungs are climb volumes and never counted as treads", () => {
    const rungs = [
      { ...box("stair", [0, 0.4, 0], [0.6, 0.4, 0.1]), ladder: true },
      { ...box("stair", [0, 1.2, 0], [0.6, 1.2, 0.1]), ladder: true },
    ];
    const wall = box("cover", [0, 1.5, 0], [0.25, 1.5, 0.25]);
    expect(findStairCorridorBlockages([...rungs, wall])).toEqual([]);
  });

  test("the carve is deterministic and idempotent", () => {
    const cover = [...flight(), box("cover", [0, 1.5, -1], [0.25, 1.5, 0.25]),
      box("cover", [1.4, 1.5, -1.4], [1, 1.5, 1])];
    const once = openStairCorridors(cover);
    const twice = openStairCorridors(once);
    const again = openStairCorridors(cover);
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
    expect(JSON.stringify(again)).toBe(JSON.stringify(once));
    expect(once.length).toBeGreaterThan(0);
  });

  test("no fragment thinner than the noise limit is produced", () => {
    const cover = [...flight(), box("cover", [1.85, 1.5, -1], [1.2, 1.5, 2])];
    for (const piece of openStairCorridors(cover)) {
      if (piece.kind === "stair") continue;
      const thin = piece.size[0] <= STAIR_MIN_FRAGMENT_M && piece.size[2] <= STAIR_MIN_FRAGMENT_M;
      expect(thin).toBe(false);
    }
  });
});
