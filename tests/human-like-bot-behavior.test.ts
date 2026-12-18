import { describe, expect, test } from "bun:test";
import {
  DAILY_CHALLENGE_POOL, contextualChallengeDelta, weaponById, weeklyChallengeSet,
} from "../src/lib/game-data";
import { canonicalMapId, canonicalMatchMapId } from "../src/lib/game-protocol";
import {
  BOUNTY_BASE_VALUE, BOUNTY_CATCH_UP_MAX_POINTS, bountyAward, bountyMark,
  createBountyState,
} from "../src/lib/bounty-rules";
import { gunGameAttachmentPool } from "../src/lib/gun-game";
import { WEAPON_RUNTIME_RESET_FIELDS } from "../src/lib/equipped-weapon";

const match = (mapId?: string, mode = "ffa", kills = 12) => ({ mapId, mode, kills });

describe("Afterlight contextual quest map identity", () => {
  test("the active 2026-12-18 weekly Afterlight quest accepts either edition", () => {
    const weekly = weeklyChallengeSet(new Date("2026-12-18T12:00:00Z"));
    const challenge = weekly.find(c => c.id === "wk_map_afterlight_60");
    expect(challenge).toBeDefined();
    expect(canonicalMapId("arena_neon")).toBe("terminal");
    expect(contextualChallengeDelta(challenge!, match("terminal", "gungame", 60), 60)).toBe(60);
    expect(contextualChallengeDelta(challenge!, match("arena_neon", "ffa", 60), 60)).toBe(60);
  });

  test("daily legacy and current aliases qualify in both directions", () => {
    const legacy = DAILY_CHALLENGE_POOL.find(c => c.id === "ch_map_afterlight_12")!;
    const current = DAILY_CHALLENGE_POOL.find(c => c.id === "ch_map_terminal_12")!;
    expect(contextualChallengeDelta(legacy, match("terminal"), 12)).toBe(12);
    expect(contextualChallengeDelta(legacy, match("arena_neon"), 12)).toBe(12);
    expect(contextualChallengeDelta(current, match("arena_neon"), 12)).toBe(12);
  });

  test("missing, unknown, and different maps never qualify", () => {
    const challenge = DAILY_CHALLENGE_POOL.find(c => c.id === "ch_map_afterlight_12")!;
    expect(contextualChallengeDelta(challenge, match(undefined), 12)).toBe(0);
    expect(contextualChallengeDelta(challenge, match("not_a_shipped_map"), 12)).toBe(0);
    expect(contextualChallengeDelta({ ...challenge, mapId: "not_a_shipped_map" }, match("not_a_shipped_map"), 12)).toBe(0);
    expect(contextualChallengeDelta(challenge, match("shipyard"), 12)).toBe(0);
    expect(canonicalMatchMapId("arena_neon")).toBe("terminal");
    expect(canonicalMatchMapId("terminal")).toBe("terminal");
    expect(canonicalMatchMapId("not_a_shipped_map")).toBeUndefined();
    expect(canonicalMatchMapId(undefined)).toBeUndefined();
  });
});

describe("Most Wanted deficit catch-up", () => {
  const candidates = [
    { id: "killer", score: 10, alive: true },
    { id: "mark", score: 30, alive: true },
    { id: "dead-leader", score: 100, alive: false },
  ];

  test("adds one point per full five deficit to the normal mark payout", () => {
    const award = bountyAward(
      bountyMark(createBountyState(), "mark", 0), "killer", "mark", 0,
      "standard", candidates,
    );
    expect(award.catchUpPoints).toBe(4);
    expect(award.points).toBe(BOUNTY_BASE_VALUE + 4);
    expect(award.kind).toBe("markPayout");
  });

  test("caps the bonus and ignores dead leaders or an already-leading killer", () => {
    const capped = bountyAward(
      bountyMark(createBountyState(), "mark", 0), "killer", "mark", 0,
      "standard", [
        { id: "killer", score: 0, alive: true },
        { id: "mark", score: 200, alive: true },
      ],
    );
    expect(capped.catchUpPoints).toBe(BOUNTY_CATCH_UP_MAX_POINTS);
    expect(capped.points).toBe(BOUNTY_BASE_VALUE + BOUNTY_CATCH_UP_MAX_POINTS);

    const leading = bountyAward(
      bountyMark(createBountyState(), "mark", 0), "killer", "mark", 0,
      "standard", [
        { id: "mark", score: 10, alive: true },
        { id: "killer", score: 50, alive: true },
      ],
    );
    // The killer already leads, so only the normal mark payout is awarded.
    expect(leading.catchUpPoints).toBe(0);
    expect(leading.points).toBe(BOUNTY_BASE_VALUE);
  });

  test("does not alter ordinary kills or the Most Wanted Only ruleset", () => {
    const state = bountyMark(createBountyState(), "mark", 0);
    const ordinary = bountyAward(state, "killer", "other", 0, "standard", candidates);
    expect(ordinary.points).toBe(1);
    expect(ordinary.catchUpPoints).toBe(0);
    const only = bountyAward(state, "killer", "mark", 0, "mostWantedOnly", candidates);
    expect(only.points).toBe(0);
    expect(only.catchUpPoints).toBe(0);
  });
});

describe("selected weapon and runtime tuning", () => {
  test("Wraith Auto keeps its damage and pellet balance", () => {
    const stats = weaponById("shotgun_auto").stats;
    expect(stats.fireRate).toBe(3.0);
    expect(stats.magSize).toBe(12);
    expect(stats.damage).toBe(13);
    expect(stats.pellets).toBe(8);
    expect(stats.damage * stats.pellets!).toBe(104);
    expect(stats.damage * stats.headshotMult! * stats.pellets!).toBeCloseTo(135.2, 5);
  });

  test("Precision Charge remains available to Gun Game kits and resets on equip", () => {
    expect(gunGameAttachmentPool("rifle_electron", "grip")).toContain("grip_precision_charge");
    expect(WEAPON_RUNTIME_RESET_FIELDS).toContain("precisionChargeStartedAt");
    expect(WEAPON_RUNTIME_RESET_FIELDS).toContain("precisionChargeLockedUntil");
  });
});
