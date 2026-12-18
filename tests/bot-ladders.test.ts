/** Ladder climbing for walking agents (bots).
 *
 *  Rungs are climb volumes, never solids: a bot cannot stand on one, walk up a
 *  column like a staircase, or be supported by one. What it can do is the same
 *  thing a player does — hold a rung and ride it vertically while gravity is
 *  suspended, then step off onto a real deck at the top.
 */
import { describe, expect, test } from "bun:test";
import { LADDER_CLIMB_SPEED, MAPS } from "../src/lib/game-protocol";
import type { CoverBox, Vec3 } from "../src/lib/game-protocol";
import { botLadderPortals } from "../src/lib/bot-routing";
import {
  botGroundHeight,
  botLadderAt,
  botLadderClimb,
  botLadderCrest,
  botLadderLanding,
  ladderHorizontalCling,
} from "../src/lib/bot-physics";

const box = (kind: CoverBox["kind"], pos: [number, number, number], size: [number, number, number]): CoverBox =>
  ({ kind, pos, size }) as CoverBox;

/** A 6 m ladder column at the origin (rungs every 0.5 m) with a deck at 6 m
 *  standing 0.6 m to the east, the way the shipyard crane ladder is built. */
const rungColumn = (crest = 6): CoverBox[] => {
  const rungs: CoverBox[] = [];
  for (let top = 0.5; top <= crest; top += 0.5) {
    rungs.push({ ...box("stair", [0, top - 0.06, 0], [0.5, 0.06, 0.15]), ladder: true });
  }
  return rungs;
};
const deckAt = (x: number, top: number, half = 1.5): CoverBox => box("platform", [x, top - 0.1, 0], [half, 0.1, half]);
const craneLadder = (): CoverBox[] => [...rungColumn(6), deckAt(2, 6)];

const DT = 1 / 60;

describe("bot ladder climbing", () => {
  test("the player clings horizontally below the crest, then may step onto the landing",()=>{
    const crest=12;
    expect(ladderHorizontalCling(crest-2,crest)).toBe(true);
    expect(ladderHorizontalCling(crest-.81,crest)).toBe(true);
    expect(ladderHorizontalCling(crest-.8,crest)).toBe(false);
    expect(ladderHorizontalCling(crest-.3,crest)).toBe(false);
  });
  test("rungs never support a bot", () => {
    const cover = craneLadder();
    expect(botGroundHeight(cover, 0, 0, 3)).toBe(0);
    const grounded = botLadderClimb(cover, [0, 0, 0], DT, 0);
    expect(grounded.climbing).toBe(false);
    expect(grounded.feet).toBe(0);
  });

  test("a bot at the foot holds the rungs and climbs at the player's speed", () => {
    const foot: Vec3 = [0, 0, 0];
    expect(botLadderAt(craneLadder(), foot[0], foot[2], foot[1])).not.toBeNull();
    const { feet, climbing } = botLadderClimb(craneLadder(), foot, DT, 1);
    expect(climbing).toBe(true);
    expect(feet).toBeCloseTo(LADDER_CLIMB_SPEED * DT, 6);
  });

  test("climbing stops at the top rung instead of floating above the column", () => {
    const cover = craneLadder();
    const crest = botLadderCrest(cover, cover[0]);
    expect(crest).toBe(6);
    const next = botLadderClimb(cover, [0, 5.9, 0], 1, 1);
    expect(next.feet).toBe(6);
    expect(next.climbing).toBe(true);
  });

  test("a climber without vertical intent hangs instead of dropping", () => {
    const cover = craneLadder();
    const held = botLadderClimb(cover, [0, 3, 0], DT, 0);
    expect(held.climbing).toBe(true);
    expect(held.feet).toBe(3);
  });

  test("letting go slides down and lands on the floor, never below it", () => {
    const cover = craneLadder();
    expect(botLadderClimb(cover, [0, 3, 0], 1, -1).feet).toBe(0);
    expect(botLadderClimb(cover, [0, 0.1, 0], 1, -1).feet).toBe(0);
  });

  test("the landing is the deck beside the crest", () => {
    const landing = botLadderLanding(craneLadder(), 0, 0, 0.2);
    expect(landing).not.toBeNull();
    expect(landing![1]).toBeCloseTo(6, 5);
    expect(landing![0]).toBeGreaterThan(0);
    expect(Math.abs(landing![2])).toBeLessThan(1e-6);
  });

  test("a ladder that tops out in mid-air is not a route", () => {
    // No deck within a stride of the crest: nothing to step onto.
    expect(botLadderLanding(rungColumn(6), 0, 0, 0.2)).toBeNull();
  });

  test("a deck far from the column is not a landing either", () => {
    const cover = [...rungColumn(6), deckAt(9, 6, 1)];
    expect(botLadderLanding(cover, 0, 0, 0.2)).toBeNull();
  });

  test("an agent at the foot of the shipyard crane climbs to the lookout", () => {
    // End-to-end on real geometry: walk to the foot, hold the rungs, step off on
    // the landing. This is the loop the bot motor runs in fps-engine and
    // game-server (botLadderClimb in place of gravity while a rung is held).
    const cover = MAPS.shipyard.cover;
    const rungs = cover.filter(c => c.ladder);
    const lowest = rungs.reduce((low, r) => (r.pos[1] < low.pos[1] ? r : low), rungs[0]);
    const column: Vec3 = [lowest.pos[0], 0, lowest.pos[2]];
    const portals = botLadderPortals(cover, column);
    const landing = portals.find(p => p.climb && p.point[1] > 1);
    expect(landing, "the crane ladder must offer a landing").toBeDefined();
    const target = landing!.point;
    let pos: Vec3 = [column[0], botGroundHeight(cover, column[0], column[2], 0.5), column[2]];
    let climbed = false;
    for (let i = 0; i < 4000; i++) {
      const dy = target[1] - pos[1];
      const dx = target[0] - pos[0], dz = target[2] - pos[2];
      const step = botLadderClimb(cover, pos, DT, Math.abs(dy) > 0.4 ? Math.sign(dy) : 0);
      if (step.climbing) climbed = true;
      pos = [pos[0], step.climbing ? step.feet : botGroundHeight(cover, pos[0], pos[2], pos[1]), pos[2]];
      // Top-out: the route asks half a metre above the deck so the climb
      // motor keeps pulling (+1 intent) until it caps at the crest; the
      // horizontal move then walks onto the landing at its real surface
      // height, exactly like the engine's wander branch does once the bot
      // is within a step of the landing.
      if (target[1] - pos[1] <= 0.55) {
        pos = [target[0], botGroundHeight(cover, target[0], target[2], target[1]), target[2]];
        break;
      }
      if (Math.abs(dx) + Math.abs(dz) > 4) break;
    }
    expect(climbed).toBe(true);
    const deck = botGroundHeight(cover, target[0], target[2], target[1]);
    expect(pos[1]).toBeGreaterThan(12);
    expect(Math.abs(pos[1] - deck)).toBeLessThan(0.1);
  });

  test("rungs out of arm's reach are not grabbed", () => {
    const cover = craneLadder();
    // Standing 3 m away: nothing to hold.
    expect(botLadderAt(cover, 3, 0, 0)).toBeNull();
    // Standing at the crest still holds the column: that is how an agent on the
    // deck grabs the ladder to climb back down (round 23 — before this, a body
    // that had topped out could only leave by walking off the edge).
    expect(botLadderAt(cover, 0, 0, 6.2)).not.toBeNull();
    // Well above it there is nothing left to hold: the top rung is out of reach.
    expect(botLadderAt(cover, 0, 0, 8)).toBeNull();
  });
});
