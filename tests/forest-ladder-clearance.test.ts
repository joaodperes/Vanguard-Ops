/** Round 14c — Forest Warfare climbs must stay open from root to deck.
 *
 *  Three reports share one cause: something solid parked where a climber has to
 *  pass.
 *   - the waypoint ladders "phase through": the waist-high deck cover that is
 *     meant to flank each trunk sat *on the hatch axis*, so the last metre of
 *     every waypoint climb ended inside a crate;
 *   - the same bars overlapped the ladder itself when seen from the ground;
 *   - ground scenery was scattered without any regard for the eight climb
 *     columns, so boulders and bushes could bury a ladder's foot.
 *
 *  The contract below is checked for every giant, on the same cover array the
 *  renderer, the client and the server all read.
 */
import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/lib/game-protocol";
import { CTF_TREE_TOP } from "../src/lib/ctf-rules";
import { botLadderAt, botLadderCrest, botLadderLanding } from "../src/lib/bot-physics";
import {
  FOREST_CANOPY_TREES,
  FOREST_BASE_TREES,
  FOREST_GIANTS,
  FOREST_LADDER_CLEARANCE,
  FOREST_OBJECTS,
  forestLadderColumn,
  forestLadderOffset,
} from "../src/lib/forest-warfare";

const cover = MAPS["forest_warfare"].cover;
const PLAYER_R = 0.4;
const PLAYER_H = 1.8;
/** Hubs stand at their own heights now; the tallest one sets the probe ceiling. */
const MAX_TOP = Math.max(...FOREST_GIANTS.map(t => t.top));

/** Cover a climbing body would collide with over the whole flight. */
function blockers(column: { x: number; z: number }): string[] {
  const hits = new Set<string>();
  for (let y = 0; y <= MAX_TOP + 0.6; y += 0.1) {
    for (const c of cover) {
      if (c.ladder) continue;
      const minY = c.pos[1] - c.size[1], maxY = c.pos[1] + c.size[1];
      if (maxY <= y + 0.05 || minY >= y + PLAYER_H) continue;
      if (Math.abs(column.x - c.pos[0]) >= c.size[0] + PLAYER_R) continue;
      if (Math.abs(column.z - c.pos[2]) >= c.size[2] + PLAYER_R) continue;
      hits.add(`${c.kind}@${c.pos.map(v => v.toFixed(2)).join(",")}`);
    }
  }
  return [...hits];
}

describe("forest climb columns", () => {
  test("there are eight giants and each one has a ladder column", () => {
    expect(FOREST_GIANTS.length).toBe(8);
    for (const t of FOREST_GIANTS) {
      const column = forestLadderColumn(t);
      // The column is outside the bark, so the climber stands clear of the trunk.
      expect(Math.abs(column.x - t.x)).toBeCloseTo(forestLadderOffset(t), 6);
      expect(column.z).toBe(t.z);
      expect(forestLadderOffset(t)).toBeGreaterThan(t.trunkRadius + 0.5);
    }
  });

  test("no solid cover intrudes on any climb, from the ground to the deck lip", () => {
    for (const t of FOREST_GIANTS) {
      const found = blockers(forestLadderColumn(t));
      expect({ tree: [t.x, t.z], found }).toEqual({ tree: [t.x, t.z], found: [] });
    }
  });

  test("every deck leaves a real hatch under its ladder", () => {
    for (const t of [...FOREST_BASE_TREES, ...FOREST_CANOPY_TREES]) {
      const column = forestLadderColumn(t);
      // Deck collision sits at the tree top; nothing may cover the opening.
      const deckBoxesOverColumn = cover.filter(c =>
        !c.ladder &&
        c.kind === "platform" &&
        Math.abs(column.x - c.pos[0]) < c.size[0] + PLAYER_R * 0.5 &&
        Math.abs(column.z - c.pos[2]) < c.size[2] + PLAYER_R * 0.5 &&
        Math.abs(c.pos[1] + c.size[1] - t.top) < 0.5);
      expect({ tree: [t.x, t.z], holes: deckBoxesOverColumn.length })
        .toEqual({ tree: [t.x, t.z], holes: 0 });
    }
  });

  test("ground scenery keeps out of every climb column", () => {
    for (const t of FOREST_GIANTS) {
      const column = forestLadderColumn(t);
      const offenders = FOREST_OBJECTS.filter(p =>
        p.kind !== "bush" &&
        Math.hypot(p.x - column.x, p.z - column.z) < FOREST_LADDER_CLEARANCE);
      expect({ tree: [t.x, t.z], offenders: offenders.map(p => [p.kind, p.x, p.z]) })
        .toEqual({ tree: [t.x, t.z], offenders: [] });
      // …and off the trunk too: a tree grown through the bole hides the route.
      const buried = FOREST_OBJECTS.filter(p =>
        p.kind === "tree" && Math.hypot(p.x - t.x, p.z - t.z) < t.trunkRadius + 1.4);
      expect(buried.length).toBe(0);
    }
  });

  test("what a bot can climb, a player can top out of (shared crest and landing)", () => {
    for (const t of FOREST_GIANTS) {
      const column = forestLadderColumn(t);
      const rung = botLadderAt(cover, column.x, column.z, 0);
      expect(rung).not.toBeNull();
      // The crest reaches this hub's deck height but never overshoots it, so a
      // human can still step sideways onto the deck from the top rung.
      expect(botLadderCrest(cover, rung!)).toBeCloseTo(t.top, 6);
      const landing = botLadderLanding(cover, column.x, column.z, 0);
      expect(landing).not.toBeNull();
      expect(landing![1]).toBeCloseTo(t.top, 6);
      // The landing search is what a player emulates by walking forward; it must
      // stay inside the hatch lip rather than on some unrelated roof.
      expect(Math.hypot(landing![0] - column.x, landing![2] - column.z)).toBeLessThan(1.6);
    }
  });
});

/** Round 14c: the valley was a hedgerow along the centre path — props only ever
 *  appeared within |x|<=116, |z|<=40 and topped out at 14 m, so both side wings
 *  and the whole vertical band above the canopy route read as empty. */
describe("forest density and spread", () => {
  const trees = FOREST_OBJECTS.filter(o => o.kind === "tree");

  test("the woodland is dense enough to break sightlines everywhere", () => {
    expect(FOREST_OBJECTS.length).toBeGreaterThanOrEqual(170);
    expect(trees.length).toBeGreaterThanOrEqual(60);
    expect(FOREST_OBJECTS.filter(o => o.kind === "rock").length).toBeGreaterThanOrEqual(35);
  });

  test("props reach the side wings and the deep flanks, not just the centre path", () => {
    expect(FOREST_OBJECTS.filter(o => Math.abs(o.x) > 109).length).toBeGreaterThan(8);
    expect(FOREST_OBJECTS.filter(o => Math.abs(o.z) > 40).length).toBeGreaterThan(8);
  });

  test("tree heights are varied, with emergent giants above the canopy decks", () => {
    const heights = trees.map(t => t.h);
    expect(Math.min(...heights)).toBeLessThan(9.5);
    expect(Math.max(...heights)).toBeGreaterThan(17);
    // The canopy route sits at 12 m, so a real giant has to clear it.
    expect(heights.filter(h => h > MAX_TOP + 3).length).toBeGreaterThan(4);
    // …and they are still a minority: ordinary woodland must dominate.
    expect(heights.filter(h => h <= 15).length).toBeGreaterThan(heights.length * 0.6);
  });

  test("emergent giants never sit on a climb column or a trunk", () => {
    for (const p of trees.filter(t => t.h > MAX_TOP + 3))
      for (const g of FOREST_GIANTS) {
        const column = forestLadderColumn(g);
        expect(Math.hypot(p.x - column.x, p.z - column.z)).toBeGreaterThan(FOREST_LADDER_CLEARANCE);
        expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeGreaterThan(g.trunkRadius + 1.4);
      }
  });
});
