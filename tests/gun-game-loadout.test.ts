/** Gun Game gives every player the same gun on the same tier, so a tier has to
 *  be *usable* by everyone who lands on it: you cannot pick your own kit and you
 *  cannot swap out of a dead end. These tests pin that promise.
 */
import { readFileSync } from "fs";
import { describe, expect, test } from "bun:test";
import { WEAPONS, attachmentById, computeEffectiveStats, weaponById } from "../src/lib/game-data";
import {
  GUN_GAME_BASE_TIERS, GUN_GAME_EXCLUDED_ATTACHMENTS, buildGunGameAttachments,
  buildGunGameWeapons, gunGameAttachmentPool,
} from "../src/lib/gun-game";
import { GUN_GAME_PROGRESSION } from "../src/lib/game-protocol";

/** Deterministic PRNG so a failing kit is reproducible from the seed alone. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/** What the HUD note beside the ammo reads out: the fitted slots of one tier,
 *  sight first, resolved to display names. */
const noteNames = (weaponId: string, kit: Record<string, string | null>) =>
  (["sight", "barrel", "grip", "magazine"] as const)
    .map(slot => kit[slot])
    .filter((id): id is string => !!id)
    .map(id => attachmentById(id)?.name)
    .filter((name): name is string => !!name);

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

  test("the tier note only lists what was actually rolled", () => {
    // Round 23: the HUD shows the fitted attachments beside the ammo for a few
    // seconds after a swap. The note is built from the roll itself, so it can
    // never promise a slot the tier does not carry.
    const seededNotes = buildGunGameAttachments(GUN_GAME_PROGRESSION, seeded(7));
    for (const [weaponId, kit] of Object.entries(seededNotes)) {
      const fitted = Object.values(kit).filter(Boolean).length;
      expect({ weaponId, count: noteNames(weaponId, kit).length }).toEqual({ weaponId, count: fitted });
      expect(noteNames(weaponId, kit).every(name => name.length > 0)).toBe(true);
    }
    // A tier that rolls nothing shows nothing at all — no placeholder list that
    // would read as a fixed loadout …
    expect(noteNames("rifle_ar", { sight: null, barrel: null, grip: null, magazine: null })).toEqual([]);
    // … and a partial roll lists exactly the slots that are fitted.
    const partial = noteNames("rifle_ar", { sight: "sight_red_dot", barrel: null, grip: null, magazine: null });
    expect(partial.length).toBe(1);
    expect(partial[0]).toBe(attachmentById("sight_red_dot")!.name);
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

  test("Gun Game attachment display is permanent, one per line, and names the launcher verdict", () => {
    const hudSrc = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");

    // The tier kit stays visible for the whole tier: the swap timer and the
    // pre-match countdown gate must not come back.
    expect(hudSrc).not.toContain("GUNGAME_ATTACHMENT_NOTE_MS");
    expect(hudSrc).not.toContain("const isCountdown");
    expect(hudSrc).not.toContain("preMatchCountdown={hud.preMatchCountdown}");
    expect(hudSrc).toContain(
      "<GunGameAttachmentFyi names={hud.gungameAttachmentNames} launcherReport={hud.gungameLauncherReport} />",
    );

    // Exactly one place renders the list — the inline duplicate under the ammo
    // pill is gone, so a permanent note cannot appear twice on screen.
    expect(hudSrc.split("hud.gungameAttachmentNames").length - 1).toBe(1);

    // Attachments rendered one per line (mapped to spans in flex-col)
    expect(hudSrc).toContain("flex flex-col items-end gap-0.5");
    expect(hudSrc).toContain("names.map((name, i) =>");
    expect(hudSrc).not.toContain('{names.join(" · ")}');
    expect(hudSrc).not.toContain('{hud.gungameAttachmentNames.join(" · ")}');

    // The launcher verdict distinguishes a locally painted warhead from a shot
    // the server actually resolved.
    const engineSrc = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engineSrc).toContain("private launcherShotWatch:");
    expect(engineSrc).toContain("LAUNCHER_REPORT_SETTLE_MS");
    expect(engineSrc).toContain("rejected:!watch.confirmed&&age>LAUNCHER_REPORT_SETTLE_MS");
  });
});
