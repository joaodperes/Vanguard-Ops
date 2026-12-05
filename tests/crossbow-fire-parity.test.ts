import { describe, expect, test } from "bun:test";
import { computeEffectiveStats, weaponById } from "../src/lib/game-data";
import { crossbowReloadCycleMs, crossbowReloadControlsCadence } from "../src/lib/weapon-mechanics";
import { playerReloadWindowMs, weaponReloadDurationMs } from "../src/lib/weapon-reload-rules";

const crossbow = weaponById("crossbow_reclaimer");
const boltSpecial = crossbow.special;
if (boltSpecial?.kind !== "bolt") throw new Error("crossbow is expected to carry a bolt special");

/** The bug this pins down: the client animates the crossbow nock (quick when a
 *  retrieved bolt is in reach) and fires the instant it ends, but the server
 *  timed the reload as an ordinary magazine reload — seconds longer. Every bolt
 *  after the first was rejected as "still reloading", so the crossbow visibly
 *  fired and dealt no damage. The server now derives its window from the same
 *  helper as the client. */
describe("crossbow reload/nock parity", () => {
  test("the authoritative reload window follows the bolt nock, quick or not", () => {
    const stats = computeEffectiveStats(crossbow, { sight: null, barrel: null, grip: null, magazine: null });
    const window = playerReloadWindowMs({
      reloadSeconds: stats.reloadTime,
      quickReloadSeconds: boltSpecial.quickReloadSeconds,
      bolt: true,
      boltCharges: 0,
    });
    expect(window.ms).toBe(crossbowReloadCycleMs(stats.reloadTime, boltSpecial.quickReloadSeconds, false));
    expect(window.reclaimed).toBe(false);
    expect(window.chargesLeft).toBe(0);
    // A reclaimed bolt is the case that used to break: the client re-nocks in
    // 0.65s while the server waited out the full 1.65s magazine reload.
    const reclaimed = playerReloadWindowMs({
      reloadSeconds: stats.reloadTime,
      quickReloadSeconds: boltSpecial.quickReloadSeconds,
      bolt: true,
      boltCharges: 1,
    });
    expect(reclaimed.ms).toBeLessThan(weaponReloadDurationMs(stats.reloadTime));
    expect(weaponReloadDurationMs(stats.reloadTime) - reclaimed.ms).toBeGreaterThan(500);
  });

  test("a reclaimed bolt shortens the nock and spends one charge", () => {
    const stats = computeEffectiveStats(crossbow, { sight: null, barrel: null, grip: null, magazine: null });
    const full = playerReloadWindowMs({
      reloadSeconds: stats.reloadTime, quickReloadSeconds: boltSpecial.quickReloadSeconds,
      bolt: true, boltCharges: 0,
    });
    const quick = playerReloadWindowMs({
      reloadSeconds: stats.reloadTime, quickReloadSeconds: boltSpecial.quickReloadSeconds,
      bolt: true, boltCharges: 2,
    });
    expect(quick.ms).toBeLessThan(full.ms);
    expect(quick.reclaimed).toBe(true);
    expect(quick.chargesLeft).toBe(1);
  });

  test("server and client compute the identical nock window", () => {
    const stats = computeEffectiveStats(crossbow, { sight: null, barrel: null, grip: null, magazine: null });
    const modifiers = { frontier: false, perkMultiplier: 0.8, survivalMultiplier: 1 };
    for (const charges of [0, 1, 3]) {
      const reclaimed = charges > 0;
      // Client: crossbowReloadCycleMs in seconds, then the shared modifier pass.
      const clientMs = weaponReloadDurationMs(
        crossbowReloadCycleMs(stats.reloadTime, boltSpecial.quickReloadSeconds, reclaimed) / 1000,
        modifiers,
      );
      expect(playerReloadWindowMs({
        reloadSeconds: stats.reloadTime, quickReloadSeconds: boltSpecial.quickReloadSeconds,
        bolt: true, boltCharges: charges, modifiers,
      }).ms).toBe(clientMs);
    }
  });

  test("only a single-bolt chamber is paced by its nock", () => {
    expect(crossbowReloadControlsCadence(1)).toBe(true);
    expect(crossbowReloadControlsCadence(2)).toBe(false);
    // A normal gun keeps its plain magazine reload window.
    const rifle = weaponById("rifle_hydra");
    const stats = computeEffectiveStats(rifle, { sight: null, barrel: null, grip: null, magazine: null });
    expect(playerReloadWindowMs({ reloadSeconds: stats.reloadTime }).ms)
      .toBe(weaponReloadDurationMs(stats.reloadTime));
  });
});
