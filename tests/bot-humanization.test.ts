/** Human-like bot behaviour contracts shared by the offline engine and the
 *  authoritative server:
 *
 *   1. combat jumps are deliberate — rolled once per window, only when the
 *      hop changes the fight (dodging fire or pushing forward), never as a
 *      per-frame tic on every clear shot;
 *   2. wander facing never derives a heading from numerical noise — a bot
 *      standing X/Z-aligned with a raised goal holds its gaze instead of
 *      spinning in place, and turns are rate-limited like a real neck;
 *   3. stuck recovery only fires on bots that *meant* to move, while still
 *      catching the vertical jam (aligned under an unreachable perch);
 *   4. perch selection is randomised among the nearest options and failed
 *      attempts cool down, so squads do not camp one favourite structure;
 *   5. patrol picks can circulate through verified roam anchors instead of
 *      shuttling only between spawn points.
 */
import { describe, expect, test } from "bun:test";
// Side-effect first: game-protocol must finish initializing before
// city-high-ground pulls in map-visuals (same ordering as bot-verticality).
import "../src/lib/game-protocol";
import {
  botWantsCombatJump, BOT_JUMP_ROLL_MS, type BotJumpContext,
} from "../src/lib/bot-difficulty";
import {
  botFaceTravelYaw, botTurnToward, botStuckIntent,
  botKeepClimbRoute, botRidingLadder,
} from "../src/lib/bot-movement-rules";
import { chooseCityHighGroundGoal, type HighGroundGoal } from "../src/lib/city-high-ground";
import { chooseBotPatrolPoint } from "../src/lib/bot-patrol";

/** Scripted random: each call consumes the next value (last one repeats). */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};
const ctx = (underFire = false, pushing = false, state: { nextJumpRollAt?: number } = {}): BotJumpContext =>
  ({ underFire, pushing, state });

describe("deliberate combat jumps", () => {
  const base = {
    tier: "veteran" as const, category: "assault", distance: 12,
    clearShot: true, grounded: true, now: 10_000, nextAt: 0,
  };
  const jump = (roll: number, context: BotJumpContext, overrides: Partial<typeof base> = {}) =>
    botWantsCombatJump(base.tier, overrides.category ?? base.category,
      overrides.distance ?? base.distance,
      overrides.clearShot ?? base.clearShot, overrides.grounded ?? base.grounded,
      overrides.now ?? base.now, overrides.nextAt ?? base.nextAt, roll, context);

  test("a clear shot alone never triggers a hop", () => {
    expect(jump(0, ctx())).toBe(false);
  });

  test("dodging incoming fire allows the hop when the roll succeeds", () => {
    expect(jump(0, ctx(true))).toBe(true);
  });

  test("pushing forward while sprinting allows the hop", () => {
    expect(jump(0, ctx(false, true))).toBe(true);
  });

  test("the roll is consumed once per window, not once per frame", () => {
    const state: { nextJumpRollAt?: number } = {};
    // First frame after the window opens: roll resolves.
    expect(jump(0, ctx(false, true, state))).toBe(true);
    // Frames that follow within the window are gated even with a perfect roll.
    for (const later of [base.now + 16, base.now + 500, base.now + BOT_JUMP_ROLL_MS - 1]) {
      expect(jump(0, ctx(false, true, state), { now: later })).toBe(false);
    }
    // Once the window re-opens the decision is taken again.
    expect(jump(0, ctx(false, true, state), { now: base.now + BOT_JUMP_ROLL_MS + 1 })).toBe(true);
  });

  test("the per-jump cooldown still applies", () => {
    expect(jump(0, ctx(true), { nextAt: base.now + 5_000 })).toBe(false);
  });

  test("long-range snipers never hop", () => {
    expect(jump(0, ctx(true), { category: "sniper", distance: 20 })).toBe(false);
  });

  test("distances outside the mid-range band never hop", () => {
    expect(jump(0, ctx(true), { distance: 4 })).toBe(false);
    expect(jump(0, ctx(true), { distance: 40 })).toBe(false);
  });

  test("airborne or no-clear-shot states never hop", () => {
    expect(jump(0, ctx(true), { grounded: false })).toBe(false);
    expect(jump(0, ctx(true), { clearShot: false })).toBe(false);
  });

  test("a failed roll never hops even under fire", () => {
    // Veteran jumpChance is 0.2, so 0.99 always misses.
    expect(jump(0.99, ctx(true))).toBe(false);
  });
});

describe("human-like wander facing", () => {
  test("a near-zero direction holds the current heading (no atan2 spin)", () => {
    expect(botFaceTravelYaw(1.234, 1e-9, -1e-9)).toBe(1.234);
    expect(botFaceTravelYaw(-0.5, 0, 0)).toBe(-0.5);
    expect(botFaceTravelYaw(2.9, 0.01, -0.01)).toBe(2.9);
  });

  test("a real direction turns toward the travel heading", () => {
    // Facing north (0), travelling east (+X): heading is +PI/2, one step at
    // rate 0.2 moves a fifth of the short arc.
    const next = botFaceTravelYaw(0, 1, 0, 0.2);
    expect(next).toBeCloseTo(Math.PI / 2 * 0.2, 6);
    expect(Math.abs(next)).toBeLessThan(Math.PI);
  });

  test("turns take the short arc across the +/-PI seam", () => {
    const start = 3.0;
    const target = -3.0;
    const step = botTurnToward(start, target, 0.3);
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const circDist = (a: number, b: number) => Math.abs(wrap(a - b));
    // The short arc crosses +PI (i.e. increases a little), never sweeps the
    // 6-rad way round, and lands closer to the target on the circle.
    expect(step).toBeGreaterThan(start);
    expect(step - start).toBeLessThan(0.5);
    expect(circDist(step, target)).toBeLessThan(circDist(start, target));
    expect(circDist(step, target)).toBeLessThan(0.25);
  });

  test("the turn rate is clamped", () => {
    expect(botTurnToward(0, Math.PI, 5)).toBeCloseTo(Math.PI, 6);
    expect(botTurnToward(0, Math.PI, -1)).toBe(0);
  });
});

describe("stuck detection intent", () => {
  const pos: [number, number, number] = [10, 0, 10];
  const floorGoal: [number, number, number] = [40, 0, 10];
  const perchGoal: [number, number, number] = [10, 12, 10];
  const idle = { climbing: false, moving: false, engaged: false };

  test("a climbing bot is never reported stuck", () => {
    expect(botStuckIntent({ ...idle, climbing: true, wanderTarget: perchGoal, pos })).toBe(false);
  });

  test("a bot that moved this tick is never reported stuck", () => {
    expect(botStuckIntent({ ...idle, moving: true, wanderTarget: floorGoal, pos })).toBe(true);
    expect(botStuckIntent({ ...idle, moving: true, wanderTarget: perchGoal, pos })).toBe(true);
  });

  test("holding position on the same floor is deliberate, not stuck", () => {
    expect(botStuckIntent({ ...idle, wanderTarget: floorGoal, pos })).toBe(false);
    expect(botStuckIntent({
      ...idle, wanderTarget: [pos[0] + 1, 0, pos[2]], pos,
    })).toBe(false);
  });

  test("standing aligned under an unreachable perch is a jam", () => {
    expect(botStuckIntent({ ...idle, wanderTarget: perchGoal, pos })).toBe(true);
    expect(botStuckIntent({
      ...idle, wanderTarget: [pos[0], -4, pos[2]], pos,
    })).toBe(true);
  });

  test("a bot engaged in a fight holds its lane without being called stuck", () => {
    // The wander target is stale state during combat: an easy bot trading
    // shots at ideal range must not be torn off its target every 1.2 s.
    expect(botStuckIntent({
      ...idle, engaged: true, wanderTarget: perchGoal, pos,
    })).toBe(false);
    expect(botStuckIntent({
      ...idle, engaged: true, wanderTarget: floorGoal, pos,
    })).toBe(false);
  });

  test("an engaged bot that wants to move but cannot is still stuck", () => {
    expect(botStuckIntent({
      ...idle, engaged: true, moving: true, wanderTarget: floorGoal, pos,
    })).toBe(true);
  });
});

describe("perch selection variety", () => {
  const goal = (x: number, z: number, roofY: number): HighGroundGoal => ({
    roof: [x, roofY, z], entry: [x, 0, z], kind: "roof",
  });
  // Deliberately out of distance order; selection must sort by entry distance.
  const goals = [goal(30, 0, 9), goal(10, 0, 9), goal(50, 0, 9), goal(20, 0, 9)];
  const from: [number, number, number] = [0, 0, 0];

  test("only reachable-height, in-range perches are offered", () => {
    const tooClose = [goal(1, 0, 9)];
    expect(chooseCityHighGroundGoal(from, tooClose, () => 0)).toBeNull();
    const tooFar = [goal(80, 0, 9)];
    expect(chooseCityHighGroundGoal(from, tooFar, () => 0)).toBeNull();
    const tooLow = [goal(10, 0, 0.5)];
    expect(chooseCityHighGroundGoal(from, tooLow, () => 0)).toBeNull();
  });

  test("the pick comes from the three nearest perches", () => {
    const picks = [0, 0.34, 0.67, 0.999].map(r => chooseCityHighGroundGoal(from, goals, () => r)!);
    const entries = picks.map(p => p.entry[0]);
    // Shortlist by entry distance: 10, 20, 30 (50 is excluded).
    for (const x of entries) expect([10, 20, 30]).toContain(x);
    expect(entries[0]).toBe(10);
    expect(entries[1]).toBe(20);
    expect(entries[2]).toBe(30);
  });

  test("the same roll yields the same perch (deterministic under test)", () => {
    const a = chooseCityHighGroundGoal(from, goals, () => 0.5);
    const b = chooseCityHighGroundGoal(from, goals, () => 0.5);
    expect(a).toEqual(b);
  });

  test("different rolls spread bots across the shortlist", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 10; i++) seen.add(chooseCityHighGroundGoal(from, goals, () => i / 10)!.entry[0]);
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
});

describe("patrol roam anchors", () => {
  const red = [[-50, 0, 0]];
  const blue = [[50, 0, 0]];
  const ffa = [[0, 0, 40], [0, 0, -40]];
  const at: [number, number, number] = [0, 0, 0];
  const pick = (random: () => number, extras?: number[][], mapId = "forest_warfare") =>
    chooseBotPatrolPoint("red", "ffa", at, red, blue, ffa, random, mapId, extras);

  test("spawn pools remain the default destination", () => {
    const point = pick(seq(0.4));
    expect(point).toEqual([0, 0, 40]);
    const other = pick(seq(0.9));
    expect(other).toEqual([0, 0, -40]);
  });

  test("a roam anchor within range wins its share of picks", () => {
    const point = pick(seq(0.1, 0), [[0, 0, 100]]);
    expect(point).toEqual([0, 0, 100]);
  });

  test("anchors the bot is already standing on are filtered out", () => {
    const point = pick(seq(0.1, 0), [[1, 0, 1]]);
    expect(point).not.toEqual([1, 0, 1]);
    expect(ffa).toContainEqual(point);
  });

  test("TDM keeps patrolling enemy territory", () => {
    const point = chooseBotPatrolPoint("red", "tdm", at, red, blue, ffa, seq(0.5, 0),
      "forest_warfare", [[0, 0, 100]]);
    expect(point).toEqual([50, 0, 0]);
  });

  test("Emberhold keeps its authored level visitation instead of roam anchors", () => {
    // Emberhold branch consumes the first roll for level preference; the
    // result must still be a spawn point, never the supplied anchor.
    const point = pick(seq(0.9, 0), [[0, 0, 100]], "emberhold");
    expect(ffa).toContainEqual(point);
  });
});

describe("vertical route guards", () => {
  // Ladder regression ("bots don't climb ladders"): a mid-climb probe cannot
  // leave the column, so it returns null or a hijack (a distant stair tread).
  // Either would drop the landing and strand the bot mid-ascent.
  const landing: [number, number, number] = [-58.7, 14.5, 2];

  test("a bot riding up keeps its landing over any fresh probe", () => {
    const stair: [number, number, number] = [-94, 4.1, 22.5];
    expect(botKeepClimbRoute(stair, landing, true, 5)).toEqual(landing);
    expect(botKeepClimbRoute(null, landing, true, 13.9)).toEqual(landing);
    // Released once the bot has arrived at the landing height (top-out band).
    expect(botKeepClimbRoute(null, landing, true, 14.2)).toBeNull();
    // Not riding: the fresh probe always wins, null included.
    expect(botKeepClimbRoute(stair, landing, false, 5)).toEqual(stair);
    expect(botKeepClimbRoute(null, landing, false, 5)).toBeNull();
  });

  test("horizontal intent yields only while genuinely riding the rungs", () => {
    // Mid-ascent and mid-descent: vertical-only, like a player's climb input.
    expect(botRidingLadder(true, landing, 5)).toBe(true);
    expect(botRidingLadder(true, [0, 0, 0], 10)).toBe(true);
    // Top-out band: within a step of the landing the shuffle onto the deck
    // must be free, or the bot hangs under the hatch forever.
    expect(botRidingLadder(true, landing, 14)).toBe(false);
    // Off the ladder or without a vertical goal: normal walking.
    expect(botRidingLadder(false, landing, 5)).toBe(false);
    expect(botRidingLadder(true, null, 5)).toBe(false);
    // Brushing a ladder base on a flat patrol is not a ride.
    expect(botRidingLadder(true, [10, 0.2, 10], 0)).toBe(false);
  });
});
