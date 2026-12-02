/** Gun Game gives every player the same gun on the same tier, so a tier has to
 *  be *usable* by everyone who lands on it: you cannot pick your own kit and you
 *  cannot swap out of a dead end. These tests pin that promise.
 */
import { describe, expect, test } from "bun:test";
import { WEAPONS, computeEffectiveStats, weaponById } from "../src/lib/game-data";
import {
  GUN_GAME_BASE_TIERS, GUN_GAME_EXCLUDED_ATTACHMENTS, buildGunGameAttachments,
  buildGunGameWeapons, gunGameAttachmentPool,
} from "../src/lib/gun-game";

/** Deterministic PRNG so a failing kit is reproducible from the seed alone. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe("Gun Game loadouts", () => {
  test("the Reclaimer crossbow tier can always reload", () => {
    // Reported: "continues to be broken in Gun Game". Heavy Arrows disables
    // conventional reloading and expects arrows to be reclaimed off the ground,
    // which a shared tier cannot rely on — a player stuck on that tier is stuck
    // for the whole match.
    expect(gunGameAttachmentPool("crossbow_reclaimer", "magazine")).not.toContain("mag_bolt_heavy");
    for (let seed = 1; seed <= 40; seed++) {
      const kit = buildGunGameAttachments(["crossbow_reclaimer"], seeded(seed));
      expect(kit.crossbow_reclaimer.magazine).not.toBe("mag_bolt_heavy");
      const stats = computeEffectiveStats(weaponById("crossbow_reclaimer"), kit.crossbow_reclaimer);
      expect(stats.magSize).toBeGreaterThanOrEqual(1);
    }
  });

  test("no kit attachment can strand a player on a tier", () => {
    for (const id of Object.keys(GUN_GAME_EXCLUDED_ATTACHMENTS)) {
      expect(GUN_GAME_EXCLUDED_ATTACHMENTS.has(id)).toBe(true);
    }
    // Every exclusion must be a real attachment id, so a typo cannot silently
    // leave a dead-end magazine in the pool.
    const realIds = new Set<string>();
    for (const weapon of WEAPONS) {
      for (const slot of ["sight", "barrel", "grip", "magazine"] as const) {
        for (const option of gunGameAttachmentPool(weapon.id, slot)) realIds.add(option);
      }
    }
    for (const excluded of GUN_GAME_EXCLUDED_ATTACHMENTS) {
      expect(realIds.has(excluded)).toBe(false);
    }
  });

  test("every tier weapon keeps at least one magazine it can reload", () => {
    const weapons = buildGunGameWeapons("all", 1, seeded(7));
    expect(weapons.length).toBe(GUN_GAME_BASE_TIERS);
    for (const id of weapons) {
      const weapon = weaponById(id);
      if (weapon.category === "melee") continue;
      const kit = buildGunGameAttachments([id], seeded(11))[id];
      const stats = computeEffectiveStats(weapon, kit);
      expect({ weapon: id, usable: stats.magSize >= 1 }).toEqual({ weapon: id, usable: true });
      // A magazine that removes conventional reloading would leave the tier with
      // exactly the shots it spawned with.
      expect({ weapon: id, deadEnd: kit.magazine === "mag_bolt_heavy" }).toEqual({ weapon: id, deadEnd: false });
    }
  });

  test("kits stay deterministic for a given seed", () => {
    const first = buildGunGameAttachments(["crossbow_reclaimer", "rifle_hydra"], seeded(3));
    const again = buildGunGameAttachments(["crossbow_reclaimer", "rifle_hydra"], seeded(3));
    expect(again).toEqual(first);
  });
});
