/** Round 14d — the crane lookout has to face the climber.
 *
 *  Breakwater's crane ladder climbs the mast's east face, so a climber holding
 *  the rungs faces west with their back to the east. The lookout deck and its
 *  nest of sheet-metal guards used to sit east of the mast — directly behind
 *  them — which is why the nest was described as "behind the climber's back".
 *  The crane top is now turned 180° about its tower: boom, walk plate, hoist
 *  column and nest all hang west, the ladder is untouched, and the climb ends
 *  looking at the nest instead of turning your back on it.
 *
 *  These checks run on the shipped cover array, which the renderer, the client
 *  and the server all read, so a future re-author cannot quietly undo it.
 */
import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/lib/game-protocol";
import type { CoverBox, MapProp } from "../src/lib/game-protocol";

type Crane = { prop: MapProp; mapId: string };

const cranesWithLadder: Crane[] = [];
for (const [mapId, map] of Object.entries(MAPS)) {
  const props: readonly MapProp[] = (map as { props?: readonly MapProp[] }).props ?? [];
  for (const prop of props.filter(p => p.kind === "crane")) {
    const ladder = props.find(p => p.kind === "ladder" && Math.hypot(p.x - prop.x, p.z - prop.z) < 3);
    if (ladder) cranesWithLadder.push({ prop, mapId });
  }
}

const coverOf = (mapId: string): readonly CoverBox[] => MAPS[mapId].cover;

/** The boom's walk plate: the long, shallow solid hanging off the mast. */
function boomPlate(boxes: readonly CoverBox[], prop: MapProp): CoverBox | undefined {
  const boomTop = (prop.h ?? 5) * 2.55 + 0.33;
  return boxes
    .filter(b => b.kind === "solid" && Math.abs(b.pos[1] + b.size[1] - boomTop) < 0.06)
    .sort((a, b) => Math.max(b.size[0], b.size[2]) - Math.max(a.size[0], a.size[2]))[0];
}

/** Lookout decks ride on top of the boom plate. */
function lookoutDecks(boxes: readonly CoverBox[], plate: CoverBox): CoverBox[] {
  const plateTop = plate.pos[1] + plate.size[1];
  return boxes.filter(b => b.kind === "platform" &&
    b.pos[1] - b.size[1] - plateTop > -0.1 && b.pos[1] - b.size[1] - plateTop < 0.6 &&
    Math.abs(b.pos[0] - plate.pos[0]) <= plate.size[0] + b.size[0] &&
    Math.abs(b.pos[2] - plate.pos[2]) <= plate.size[2] + b.size[2]);
}

describe("crane lookouts with climbing ladders", () => {
  test("at least one crane is climbable, so these rules are actually exercised", () => {
    expect(cranesWithLadder.length).toBeGreaterThan(0);
    expect(cranesWithLadder.map(c => c.mapId)).toContain("shipyard");
  });

  test("the nest sits on the side the climber faces, not behind their back", () => {
    for (const { prop, mapId } of cranesWithLadder) {
      const props: readonly MapProp[] = (MAPS[mapId] as { props?: readonly MapProp[] }).props ?? [];
      const ladder = props.find(p => p.kind === "ladder" && Math.hypot(p.x - prop.x, p.z - prop.z) < 3)!;
      const boxes = coverOf(mapId);
      const plate = boomPlate(boxes, prop);
      expect({ mapId, plate: !!plate }).toEqual({ mapId, plate: true });
      const decks = lookoutDecks(boxes, plate!);
      expect({ mapId, decks: decks.length }).toEqual({ mapId, decks: decks.length });
      expect(decks.length).toBeGreaterThan(0);

      // A climber grabs the rungs from outside the mast and holds on facing it.
      // Odd quarter-turn ladders mount to an X face even when their landing is
      // shifted sideways along Z to clear an overhead obstruction.
      const axis = (ladder.turns??0)%2===1 ? "x" : "z";
      const toLadder = ladder[axis] - prop[axis];
      // The ladder-side hatch panels are also within this broad deck query.
      // At least one real lookout deck must still sit beyond the mast, in front
      // of the climber rather than behind their back.
      expect(decks.some(deck=>{
        const toDeck=deck.pos[axis==="x"?0:2]-(axis==="x"?prop.x:prop.z);
        return Math.sign(toDeck)===-Math.sign(toLadder);
      })).toBe(true);
    }
  });

  test("the ladder clears the low boom chord while remaining on the crane landing", () => {
    for (const { prop, mapId } of cranesWithLadder) {
      const props: readonly MapProp[] = (MAPS[mapId] as { props?: readonly MapProp[] }).props ?? [];
      const ladder = props.find(p => p.kind === "ladder" && Math.hypot(p.x - prop.x, p.z - prop.z) < 3)!;
      const plate = boomPlate(coverOf(mapId), prop)!;
      // Keep the ladder on the boom's long span, but outside the narrow low
      // chord so a player can crest without their head entering the steel.
      expect(Math.abs(ladder.x - plate.pos[0])).toBeLessThanOrEqual(plate.size[0]);
      expect(Math.abs(ladder.z - plate.pos[2])).toBeGreaterThan(plate.size[2]+.45);
      // …and the plate still covers the tower footprint itself.
      expect(Math.abs(prop.x - plate.pos[0])).toBeLessThanOrEqual(plate.size[0]);
      expect(Math.abs(prop.z - plate.pos[2])).toBeLessThanOrEqual(plate.size[2]);
    }
  });

  test("the hoist column and hook stay clear of the nest deck", () => {
    for (const { prop, mapId } of cranesWithLadder) {
      const boxes = coverOf(mapId);
      const plate = boomPlate(boxes, prop)!;
      const rope = boxes.find(b => b.kind === "solid" && b.size[0] < 0.2 && b.size[2] < 0.2 &&
        b.pos[1] > plate.pos[1] - 6 && b.pos[1] < plate.pos[1]);
      if (rope) for (const deck of lookoutDecks(boxes, plate)) {
        const inside = Math.abs(rope.pos[0] - deck.pos[0]) <= deck.size[0] &&
          Math.abs(rope.pos[2] - deck.pos[2]) <= deck.size[2];
        expect(inside).toBe(false);
      }
    }
  });
});
