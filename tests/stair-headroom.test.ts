import { describe, expect, test } from "bun:test";
import { MAPS, MAP_LIST } from "../src/lib/game-protocol";
import { PLAYER_HEIGHT_CLEARANCE, stairHeadroomIssues } from "../src/lib/stair-headroom";

/** Interior and exterior flights must deliver the player onto the roof, deck or
 *  landing they serve. A slab, deck, catwalk or railing hanging over the last
 *  steps caps the flight: the player walks into its underside and can never
 *  climb out.
 *
 * Four maps still have a handful of capped treads in geometry authored by their
 * own bespoke builders (forest canopy decks, the shipyard catwalk, the castle
 * battlements and the Dustwater water-tower deck ring). The budgets below are a
 * ceiling: they may go down, never up.
 */
const KNOWN_CAPPED_TREADS: Record<string, { full: number; waist: number }> = {
  forest_warfare: { full: 18, waist: 6 },
  shipyard: { full: 7, waist: 3 },
  dustwater: { full: 13, waist: 3 },
  emberhold: { full: 2, waist: 0 },
};
const NO_CAPPED_TREADS = { full: 0, waist: 0 };

describe("staircase headroom", () => {
  test("every flight can be climbed out of", () => {
    for (const map of MAP_LIST) {
      const budget = KNOWN_CAPPED_TREADS[map.id] ?? NO_CAPPED_TREADS;
      const issues = stairHeadroomIssues(MAPS[map.id], PLAYER_HEIGHT_CLEARANCE);
      // Report the worst offender so a regression says what to look at.
      const worst = issues.length > budget.full ? issues[0] : null;
      expect({ map: map.id, ok: issues.length <= budget.full, worst })
        .toEqual({ map: map.id, ok: true, worst: null });
    }
  });

  test("no flight is capped below waist height", () => {
    for (const map of MAP_LIST) {
      const budget = KNOWN_CAPPED_TREADS[map.id] ?? NO_CAPPED_TREADS;
      const issues = stairHeadroomIssues(MAPS[map.id], 1.0);
      expect({ map: map.id, ok: issues.length <= budget.waist, worst: issues.length > budget.waist ? issues[0] : null })
        .toEqual({ map: map.id, ok: true, worst: null });
    }
  });

  test("the Afterlight city interiors open a stairwell over the flight", () => {
    // The reported bug: a fixed square roof hatch left slab over the top steps,
    // so nothing could climb out of the shop and clinic interiors.
    for (const id of ["terminal", "arena_neon"]) {
      expect({ map: id, capped: stairHeadroomIssues(MAPS[id], PLAYER_HEIGHT_CLEARANCE).length })
        .toEqual({ map: id, capped: 0 });
    }
  });
});
