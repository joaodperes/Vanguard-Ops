import { describe, expect, test } from "bun:test";
import { resolveBotPursuitSpeed } from "../src/lib/bot-movement-rules";
import { MOVEMENT } from "../src/lib/movement-rules";
import { botReloadDurationMs, incrementalReloadStepMs, shouldBotSmartReload, weaponReloadDurationMs } from "../src/lib/weapon-reload-rules";

describe("shared bot pursuit speed", () => {
  test("matches the established sprint, perk, weapon and environment composition", () => {
    const speed = resolveBotPursuitSpeed({
      moveSpeed: 1.4, carryingFlag: true, flagSpeedMultiplier: 0.82,
      sprinting: true, perkSpeedMultiplier: 1.2, perkBaseSpeedMultiplier: 1.1,
      weaponMoveSpeedMultiplier: 0.9, orbitalMultiplier: 1.15, environmentMultiplier: 0.75,
    });
    const expected = 0.82 * 1.4 * 6 * MOVEMENT.botPursuitMultiplier *
      1.25 * (1.2 / 1.1) * 0.9 * 1.15 * 0.75;
    expect(speed).toBeCloseTo(expected);
  });

  test("uses a neutral perk ratio when the base multiplier is zero", () => {
    expect(resolveBotPursuitSpeed({
      moveSpeed: 1, carryingFlag: false, flagSpeedMultiplier: 0.8,
      sprinting: false, perkSpeedMultiplier: 0, perkBaseSpeedMultiplier: 0,
      weaponMoveSpeedMultiplier: 1,
    })).toBeCloseTo(6 * MOVEMENT.botPursuitMultiplier);
  });
});


describe("shared bot reload timing", () => {
  test("uses the same incremental shell interval in both simulations", () => {
    expect(Math.abs(incrementalReloadStepMs(0.42, 2.4, 6, 2.4) - 420)).toBeLessThan(1e-9);
    expect(incrementalReloadStepMs(undefined, 2.4, 6, 2.4)).toBeCloseTo(400);
  });

  test("applies perk multipliers to conventional reloads", () => {
    expect(botReloadDurationMs({
      reloadStyle: "magazine", effectiveReloadTime: 2, magazineSize: 30,
      weaponReloadTime: 2, perkMultiplier: 0.8,
    })).toBeCloseTo(1600);
  });

  test("incremental weapons schedule one round at a time with perk timing", () => {
    expect(botReloadDurationMs({
      reloadStyle: "incremental", reloadPerRound: 0.35,
      effectiveReloadTime: 2.1, magazineSize: 6, weaponReloadTime: 2.1,
      perkMultiplier: 0.9,
    })).toBeCloseTo(315);
  });
});


describe("shared player reload timing", () => {
  test("composes perk, Survival and single-hand modifiers", () => {
    expect(weaponReloadDurationMs(2, {
      perkMultiplier: 0.8, survivalMultiplier: 0.9, akimboSingleHand: true,
    })).toBeCloseTo(2 * 1000 * 0.8 * 0.9 * 0.72);
  });

  test("applies Quickdraw consistently", () => {
    expect(weaponReloadDurationMs(2.5, { perkMultiplier: 0.8 })).toBe(2000);
  });

  test("keeps ordinary reload timing unchanged without modifiers", () => {
    expect(weaponReloadDurationMs(1.75)).toBe(1750);
  });
});


describe("shared bot smart-reload decision", () => {
  test("requests a smart reload only when low on ammo, safe and capable", () => {
    expect(shouldBotSmartReload(3, 30, false, 0.8, true, 0.01)).toBe(true);
    expect(shouldBotSmartReload(20, 30, false, 0.8, true, 0.01)).toBe(false);
    expect(shouldBotSmartReload(3, 30, true, 0.8, true, 0.01)).toBe(false);
    expect(shouldBotSmartReload(3, 30, false, 0.4, true, 0.01)).toBe(false);
    expect(shouldBotSmartReload(3, 30, false, 0.8, false, 0.01)).toBe(false);
    expect(shouldBotSmartReload(3, 30, false, 0.8, true, 0.02)).toBe(false);
  });
});
