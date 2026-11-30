import { describe, expect, test } from "bun:test";
import { MAPS, mapAllowedForMode } from "../src/lib/game-protocol";
import { CTF_LAYOUTS } from "../src/lib/ctf-layouts";
import { FRONTIER_LOADOUTS } from "../src/lib/frontier-loadouts";
import { EQUIPMENT, equipmentById, SMOKE_GRENADE_DURATION_MS, STIM_HEAL_AMOUNT, STIM_BOOST_MS, STIM_SPEED_MULTIPLIER } from "../src/lib/equipment";
import { PERKS, explosiveDamageMultiplier, tacticalDebuffMultiplier, isExplosiveDamageSource } from "../src/lib/perks";
import { wonderModulesFor } from "../src/lib/wonder-expansion";
import { harbingerTuning } from "../src/lib/harbinger-drone";
import { SHOP_ITEMS } from "../src/lib/shop-catalog";
import { OPERATIONS } from "../src/lib/operations";
import { totalXpForLevel, levelForXp, MAX_PLAYER_LEVEL } from "../src/lib/progression";
import { defaultTimeOfDayForMap, normalizeTimeOfDay, resolveMapLighting, timeOfDayBotVisionMultiplier, NIGHT_BOT_VISION_MULTIPLIER } from "../src/lib/time-of-day";
import { WEAPONS, ATTACHMENTS, ELITE_QUESTS, DAILY_CHALLENGE_POOL, WEEKLY_CHALLENGE_POOL } from "../src/lib/game-data";
import weaponsJson from "../src/data/catalogs/weapons.json";

describe("content expansion invariants", () => {
  test("expanded S&D, Hardpoint, Frontier, CTF, and Dustwater/Emberhold mode coverage", () => {
    const allMaps = Object.values(MAPS);
    const sdMaps = allMaps.filter((m) => mapAllowedForMode("searchdestroy", m.id)).map((m) => m.id);
    const hpMaps = allMaps.filter((m) => mapAllowedForMode("hardpoint", m.id)).map((m) => m.id);
    const frMaps = allMaps.filter((m) => mapAllowedForMode("frontier", m.id)).map((m) => m.id);

    expect(sdMaps.length).toBeGreaterThanOrEqual(7);
    expect(hpMaps.length).toBeGreaterThanOrEqual(7);
    expect(frMaps.length).toBeGreaterThanOrEqual(6);
    expect(Object.keys(CTF_LAYOUTS)).toContain("orbital_nexus");
    expect(Object.keys(CTF_LAYOUTS)).toContain("floodgate");
    expect(mapAllowedForMode("tdm", "dustwater")).toBe(true);
    expect(mapAllowedForMode("hardpoint", "dustwater")).toBe(true);
    expect(mapAllowedForMode("tdm", "emberhold")).toBe(true);
    expect(mapAllowedForMode("searchdestroy", "emberhold")).toBe(true);
    expect(mapAllowedForMode("hardpoint", "emberhold")).toBe(true);
  });

  test("three Special sights exist and disabled melees remain disabled", () => {
    const attIds = new Set(ATTACHMENTS.map((a) => a.id));
    expect(attIds.has("sight_rangefinder")).toBe(true);
    expect(attIds.has("sight_threat_reflex")).toBe(true);
    expect(attIds.has("sight_hybrid")).toBe(true);

    const byId = new Map(WEAPONS.map((w) => [w.id, w]));
    expect(byId.get("knife_tactical")!.stats.fireRate).toBeGreaterThan(byId.get("machete")!.stats.fireRate);
    expect(byId.get("machete")!.stats.damage).toBeGreaterThan(byId.get("knife_tactical")!.stats.damage);
    const rawById = new Map((weaponsJson as Array<{ id: string; disabled?: boolean }>).map((w) => [w.id, w]));
    expect(rawById.get("baton")?.disabled).toBe(true);
    expect(rawById.get("axe")?.disabled).toBe(true);
    expect(rawById.get("shiv")?.disabled).toBe(true);
  });

  test("Smoke Grenade, Field Stim, and Blast Shield perk contracts hold", () => {
    const eqIds = new Set(EQUIPMENT.map((e) => e.id));
    expect(eqIds.has("smoke")).toBe(true);
    expect(eqIds.has("stim")).toBe(true);
    expect(equipmentById("smoke").type).toBe("smoke");
    expect(equipmentById("stim").type).toBe("stim");
    expect(SMOKE_GRENADE_DURATION_MS).toBeGreaterThan(0);
    expect(STIM_HEAL_AMOUNT).toBeGreaterThan(0);
    expect(STIM_BOOST_MS).toBeGreaterThan(0);
    expect(STIM_SPEED_MULTIPLIER).toBeGreaterThan(1);

    expect(PERKS.some((p) => p.id === "flak_vest")).toBe(true);
    expect(explosiveDamageMultiplier("flak_vest")).toBeLessThan(1);
    expect(explosiveDamageMultiplier("lightweight")).toBe(1);
    expect(tacticalDebuffMultiplier("flak_vest")).toBeLessThan(1);
    expect(isExplosiveDamageSource("equipment_frag", false)).toBe(true);
    expect(isExplosiveDamageSource("equipment_mine", false)).toBe(true);
    expect(isExplosiveDamageSource("launcher_rpg", true)).toBe(true);
    expect(isExplosiveDamageSource("rifle_ar", false)).toBe(false);
  });

  test("Frontier has six symmetric old-school presets with zero modern tech", () => {
    expect(FRONTIER_LOADOUTS.length).toBe(6);
    const forbiddenTech = new Set([
      "sight_laser", "sight_red_dot", "sight_holo", "sight_acog", "sight_thermal",
      "sight_nvg", "sight_compact_reflex", "sight_rangefinder", "sight_threat_reflex",
      "sight_hybrid", "grip_laser", "barrel_cdp", "barrel_mgl_falcon", "barrel_smoke_launcher",
    ]);
    for (const kit of FRONTIER_LOADOUTS) {
      for (const att of [...Object.values(kit.primaryAttachments), ...Object.values(kit.secondaryAttachments)]) {
        if (att) expect(forbiddenTech.has(att)).toBe(false);
      }
    }
    const breacher = FRONTIER_LOADOUTS.find((l) => l.id === "breacher");
    const marshal = FRONTIER_LOADOUTS.find((l) => l.id === "marshal");
    const outlaw = FRONTIER_LOADOUTS.find((l) => l.id === "outlaw");
    expect(breacher?.primaryAttachments.barrel).toBe("barrel_choke");
    expect(breacher?.primaryAttachments.magazine).toBe("mag_shell_carrier");
    expect(breacher?.secondaryAttachments.sight).toBeNull();
    expect(marshal?.primary).toBe("dmr_scout");
    expect(marshal?.secondary).toBe("pistol_magnum");
    expect(outlaw?.primary).toBe("dmr_heavy");
    expect(outlaw?.secondary).toBe("pistol_bastion");
  });

  test("Harbinger has three modules and shop descriptions have no placeholders", () => {
    const modules = wonderModulesFor("wonder_harbinger");
    expect(modules.length).toBe(3);
    expect(modules.some((m) => m.id === "extended_loiter")).toBe(true);
    expect(harbingerTuning("extended_loiter").durationMs).toBeGreaterThan(harbingerTuning(null).durationMs);
    expect(harbingerTuning("extended_loiter").health).toBeGreaterThan(harbingerTuning(null).health);

    const placeholders = SHOP_ITEMS.filter((i) => / cosmetic\.$/i.test(i.description));
    expect(placeholders).toEqual([]);
  });

  test("all 12 Operations have optional challenges, XP curve is strictly monotonic, and challenges cover new maps", () => {
    expect(OPERATIONS.length).toBe(12);
    expect(OPERATIONS.every((op) => !!op.optionalChallenge)).toBe(true);

    let prev = -1;
    for (let l = 1; l <= MAX_PLAYER_LEVEL; l++) {
      const xp = totalXpForLevel(l);
      expect(xp).toBeGreaterThan(prev);
      expect(levelForXp(xp)).toBe(l);
      prev = xp;
    }

    expect(ELITE_QUESTS.length).toBeGreaterThanOrEqual(14);
    for (const mapId of ["compound", "shipyard", "dustwater", "terminal"] as const) {
      expect(DAILY_CHALLENGE_POOL.some((c) => c.mapId === mapId)).toBe(true);
      expect(WEEKLY_CHALLENGE_POOL.some((c) => c.mapId === mapId)).toBe(true);
    }
  });

  test("Day/Night lighting resolves cleanly for every map in both modes and trims night bot sight", () => {
    expect(defaultTimeOfDayForMap("compound")).toBe("day");
    expect(defaultTimeOfDayForMap("terminal")).toBe("day");
    expect(defaultTimeOfDayForMap("arena_neon")).toBe("night");
    expect(normalizeTimeOfDay("night", "compound")).toBe("night");
    expect(normalizeTimeOfDay("day", "arena_neon")).toBe("day");
    expect(normalizeTimeOfDay(undefined, "dustwater")).toBe("day");
    expect(timeOfDayBotVisionMultiplier("day")).toBe(1);
    expect(timeOfDayBotVisionMultiplier("night")).toBe(NIGHT_BOT_VISION_MULTIPLIER);
    expect(NIGHT_BOT_VISION_MULTIPLIER).toBeLessThan(1);

    for (const map of Object.values(MAPS)) {
      const day = resolveMapLighting(map, "day");
      const night = resolveMapLighting(map, "night");
      expect(day.timeOfDay).toBe("day");
      expect(night.timeOfDay).toBe("night");
      expect(day.dirIntensity).toBeGreaterThan(night.dirIntensity);
      expect(day.hemiIntensity).toBeGreaterThan(night.hemiIntensity);
      expect(day.fogFar).toBeGreaterThan(day.fogNear);
      expect(night.fogFar).toBeGreaterThan(night.fogNear);
    }
  });

  test("weapon balance updates hold across Ghost-18, LMGs, Executioner DMR, and Tight Choke", () => {
    const byId = new Map(WEAPONS.map((w) => [w.id, w]));
    expect(byId.get("pistol_ghost")!.stats.minDamageMultiplier).toBeGreaterThanOrEqual(0.4);
    expect(byId.get("lmg_light")!.stats.adsSpread).toBeLessThanOrEqual(0.004);
    expect(byId.get("lmg_heavy")!.stats.adsSpread).toBeLessThanOrEqual(0.006);
    expect(byId.get("dmr_heavy")!.stats.recoil).toBeLessThanOrEqual(1.4);
    const choke = ATTACHMENTS.find((a) => a.id === "barrel_choke");
    expect(choke?.effects.adsSpread).toBeLessThanOrEqual(-25);
  });
});
