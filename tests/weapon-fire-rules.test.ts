import { describe, expect, test } from "bun:test";
import { weaponFireIntervalMs, weaponShotReady, isStealthBarrel } from "../src/lib/weapon-fire-rules";
import { traceCoverPenetration } from "../src/lib/cover-penetration";
import { closestCoverHit } from "../src/lib/dynamic-environment";
import { MATCH_MODES } from "../src/lib/game-data";
import { DEFAULT_CONFIG } from "../src/lib/game-protocol";
import type { CoverBox } from "../src/lib/game-protocol";

describe("shared weapon firing cadence", () => {
  test("subsonic and suppressor barrels use stealth shot feedback",()=>{
    expect(isStealthBarrel("barrel_suppressor")).toBe(true);
    expect(isStealthBarrel("barrel_subsonic")).toBe(true);
    expect(isStealthBarrel("barrel_compensator")).toBe(false);
    expect(isStealthBarrel(undefined)).toBe(false);
  });
  test("converts fire rates into intervals with a configurable minimum rate", () => {
    expect(weaponFireIntervalMs(5)).toBe(200);
    expect(weaponFireIntervalMs(0.25)).toBe(1000);
    expect(weaponFireIntervalMs(0.25, 0.1)).toBe(4000);
  });

  test("preserves grace tolerances used by client input and server validation", () => {
    expect(weaponShotReady(180, 0, 200, 0.9)).toBe(true);
    expect(weaponShotReady(179, 0, 200, 0.9)).toBe(false);
    expect(weaponShotReady(160, 0, 200, 0.8)).toBe(true);
  });

  test("allows the first shot and rejects invalid timing inputs", () => {
    expect(weaponShotReady(0, Number.NEGATIVE_INFINITY, 200)).toBe(true);
    expect(weaponShotReady(Number.NaN, 0, 200)).toBe(false);
    expect(weaponShotReady(200, Number.NaN, 200)).toBe(false);
    expect(weaponShotReady(200, 0, Number.NaN)).toBe(false);
  });

  test("falls back to the normal cooldown for invalid negative tolerance", () => {
    expect(weaponShotReady(199, 0, 200, -1)).toBe(false);
    expect(weaponShotReady(200, 0, 200, -1)).toBe(true);
  });

  test("cover penetration does not collapse blockedAt to 0 when origin is inside cover", () => {
    const boxes: CoverBox[] = [{
      pos: [0, 1.6, 0],
      size: [0.5, 0.5, 0.5],
      kind: "wall",
      material: "concrete",
    }];
    // Origin inside box at [0, 1.6, 0], aiming along +Z
    const trace = traceCoverPenetration(boxes, [0, 1.6, 0], [0, 0, 1], 10, 0);
    expect(trace.blockedAt).toBeGreaterThan(0);
  });

  test("closestCoverHit does not return distance 0 when origin is inside cover", () => {
    const boxes: CoverBox[] = [{
      pos: [0, 1.6, 0],
      size: [0.5, 0.5, 0.5],
      kind: "wall",
      material: "concrete",
    }];
    const rayBox = (origin: [number, number, number], dir: [number, number, number], center: [number, number, number], half: [number, number, number]) => 0;
    const hit = closestCoverHit(boxes, [0, 1.6, 0], [0, 0, 1], 10, rayBox);
    expect(hit).not.toBeNull();
    expect(hit!.distance).toBeGreaterThan(0);
  });

  test("Frontier kill limit is set to 40, lower than TDM (60) for limited-ammo mode", () => {
    expect(MATCH_MODES.frontier.defaultScoreLimit).toBe(40);
    expect(MATCH_MODES.frontier.defaultScoreLimit).toBeLessThan(MATCH_MODES.tdm.defaultScoreLimit);
    expect(DEFAULT_CONFIG("frontier", 4).scoreLimit).toBe(40);
  });
});
