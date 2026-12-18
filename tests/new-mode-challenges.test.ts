import { describe, expect, test } from "bun:test";
import { DAILY_CHALLENGE_POOL, WEEKLY_CHALLENGE_POOL } from "../src/lib/game-data";

describe("new rotating mode challenges", () => {
  test("active mode objectives remain while disabled Frontier and Dustwater challenges are absent", () => {
    expect(DAILY_CHALLENGE_POOL.some(c => c.id === "ch_sd_obj_1" && c.metric === "searchdestroy_objectives")).toBe(true);
    expect(DAILY_CHALLENGE_POOL.some(c => c.id === "ch_hp_time_90" && c.metric === "hardpoint_objective_seconds")).toBe(true);
    expect(WEEKLY_CHALLENGE_POOL.some(c => c.id === "wk_sd_obj_5")).toBe(true);
    expect(WEEKLY_CHALLENGE_POOL.some(c => c.id === "wk_hp_wins_5")).toBe(true);
    for(const challenge of [...DAILY_CHALLENGE_POOL,...WEEKLY_CHALLENGE_POOL]) {
      expect(challenge.mapId).not.toBe("dustwater");
      expect(challenge.metric).not.toMatch(/^frontier_/);
    }
  });
});
