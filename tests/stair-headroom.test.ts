import { describe, expect, test } from "bun:test";
import { MAPS, MAP_LIST } from "../src/lib/game-protocol";
import type { CoverBox } from "../src/lib/game-protocol";
import {
  STAIR_HEADROOM_M, STAIR_STEP_ALLOWANCE_M,
  findStairBlockages, openStairWells, stairHeadroomIssues, stairWellSpan,
} from "../src/lib/stair-design";

/** Design limit: a staircase is only usable when the player can stand at full
 *  height on every tread. Roof slabs, mezzanines, decks, catwalks and railings
 *  used to cap flights on several maps — the player walked into the underside
 *  and could never climb out. The rule is now enforced for the whole game:
 *  builders size their openings with stairWellSpan() and the map compiler runs
 *  openStairWells() over the final collision set, so authored geometry cannot
 *  ship a capped flight either. */
describe("stair design limits", () => {
  test("no compiled map caps a flight", () => {
    for (const map of MAP_LIST) {
      const issues = stairHeadroomIssues(MAPS[map.id], STAIR_HEADROOM_M);
      // The worst offender is reported so a regression names the geometry.
      expect({ map: map.id, capped: issues.length, worst: issues[0] ?? null })
        .toEqual({ map: map.id, capped: 0, worst: null });
    }
  });

  test("no compiled map caps a flight below waist height either", () => {
    for (const map of MAP_LIST) {
      expect({ map: map.id, issues: stairHeadroomIssues(MAPS[map.id], 1.0) })
        .toEqual({ map: map.id, issues: [] });
    }
  });

  test("Afterlight interiors open a stairwell over the flight", () => {
    for (const id of ["terminal", "arena_neon"]) {
      const map = MAPS[id as keyof typeof MAPS];
      const treads = map.cover.filter(box => box.kind === "stair" && !box.ladder).length;
      expect(treads).toBeGreaterThan(200);
      expect({ map: id, capped: stairHeadroomIssues(map, STAIR_HEADROOM_M).length })
        .toEqual({ map: id, capped: 0 });
    }
  });

  test("the repair pass opens a well in any authored slab that caps treads", () => {
    // A mezzanine deck over a flight, plus a destructible railing across it.
    const treads: CoverBox[] = Array.from({ length: 8 }, (_, i) => ({
      kind: "stair" as const,
      pos: [0, 0.25 * (i + 1), 3 - i * 0.6] as [number, number, number],
      size: [1.2, 0.25 * (i + 1), 0.31] as [number, number, number],
    }));
    const deck: CoverBox = {
      kind: "platform", pos: [0, 5.2, 0] as [number, number, number],
      size: [6, 0.1, 6] as [number, number, number],
    };
    const railing: CoverBox = {
      kind: "cover", material: "thin_wood", ballisticId: "test:railing",
      pos: [0, 5.9, 3] as [number, number, number],
      size: [6, 0.5, 0.12] as [number, number, number],
    };
    const capped = [...treads, deck, railing];
    expect(findStairBlockages(capped).length).toBeGreaterThan(0);
    const repaired = openStairWells(capped);
    expect(findStairBlockages(repaired)).toEqual([]);
    // The deck survives around the well instead of being deleted.
    const decks = repaired.filter(box => box.kind === "platform");
    expect(decks.length).toBeGreaterThan(1);
    expect(decks.every(box => box.size[0] > 0.05 && box.size[2] > 0.05)).toBe(true);
    // Destructible identity is kept exactly once for the carved railing.
    expect(repaired.filter(box => box.ballisticId === "test:railing").length).toBe(1);
  });

  test("a landing flush with the top tread is walkable, not a ceiling", () => {
    // 0.4 m risers: every tread below the top sits inside the one-step
    // allowance of the landing, so the landing is a surface to walk onto.
    const treads: CoverBox[] = Array.from({ length: 6 }, (_, i) => {
      const top = 0.4 * (i + 1);
      return {
        kind: "stair" as const,
        pos: [0, top / 2, 2 - i * 0.6] as [number, number, number],
        size: [1.2, top / 2, 0.31] as [number, number, number],
      };
    });
    const top = treads[treads.length - 1];
    const landing: CoverBox = {
      kind: "platform",
      pos: [0, top.pos[1] + top.size[1] + 0.1, top.pos[2]] as [number, number, number],
      // Sits over the top tread only: a real landing, not a floor slab.
      size: [1.4, 0.1, 0.3] as [number, number, number],
    };
    // Bottom of the landing sits inside the one-step allowance: leave it alone.
    expect(findStairBlockages([...treads, landing])).toEqual([]);
    expect(openStairWells([...treads, landing]).length).toBe(treads.length + 1);
  });

  test("the repair pass is deterministic and idempotent", () => {
    for (const id of ["emberhold", "shipyard", "forest_warfare", "whiteout_depot"]) {
      const cover = MAPS[id as keyof typeof MAPS].cover;
      const once = openStairWells(cover);
      expect(openStairWells(cover)).toEqual(once);
      expect(openStairWells(once)).toEqual(once);
      // Carving opens geometry, it never drops the map's collision wholesale.
      expect(once.length).toBeGreaterThanOrEqual(cover.length);
    }
  });

  test("well spans follow the flight and stay inside its run", () => {
    // A steep flight clears the slab sooner, so it needs a shorter well; a
    // shallow one has to stay open almost all the way.
    const shallow = stairWellSpan({ tread: 0.4, runLength: 8, rise: 3 });
    const steep = stairWellSpan({ tread: 0.4, runLength: 8, rise: 8 });
    expect(steep.run).toBeLessThan(shallow.run);
    for (const span of [shallow, steep]) {
      expect(span.run).toBeGreaterThan(0);
      expect(span.run).toBeLessThanOrEqual(8);
      expect(span.treads).toBeGreaterThanOrEqual(1);
    }
    // A flight that barely rises needs the whole run open to stand up at all.
    expect(stairWellSpan({ tread: 1, runLength: 6, rise: 0.4 }).run).toBeGreaterThan(4);
  });

  test("the step allowance is smaller than the headroom limit", () => {
    expect(STAIR_STEP_ALLOWANCE_M).toBeLessThan(STAIR_HEADROOM_M);
    expect(STAIR_HEADROOM_M).toBeGreaterThanOrEqual(1.7);
  });
});
