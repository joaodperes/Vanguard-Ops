/** Rotation and class shape: what the map picker lists, what lobby size a map
 *  recommends, and what the assault-rifle class offers in the way of fire modes.
 */
import { describe, expect, test } from "bun:test";
import {
  MAPS, MAP_LIST, RECOMMENDED_CAPACITY_SHARE, canonicalMapId, isAfterlightCityMap,
  recommendedTeamSize, teamSizesForMap,
} from "../src/lib/game-protocol";
import { WEAPONS, weaponById } from "../src/lib/game-data";

const assaultRifles = () => WEAPONS.filter(w => w.category === "assault" && !w.wonder && !w.disabled);

describe("map rotation", () => {
  test("Afterlight City is listed once and resolves from either edition id", () => {
    // Day/Night is a room setting now, so a second copy of the same geometry in
    // the picker is a duplicate, not a variant.
    const ids = MAP_LIST.map(map => map.id);
    expect(ids).toContain("terminal");
    expect(ids).not.toContain("arena_neon");
    expect(new Set(ids).size).toBe(ids.length);
    expect(canonicalMapId("arena_neon")).toBe("terminal");
    expect(canonicalMapId("terminal")).toBe("terminal");
    expect(canonicalMapId("dustwater")).toBe("dustwater");
    // The alias must still be a real arena, or a stored room id would break.
    expect(MAPS.arena_neon).toBeDefined();
    expect(isAfterlightCityMap(canonicalMapId("arena_neon"))).toBe(true);
    // Both ids keep the same lobby options and the same geometry.
    expect(teamSizesForMap("arena_neon")).toEqual(teamSizesForMap("terminal"));
    expect(MAPS.arena_neon.cover.length).toBe(MAPS.terminal.cover.length);
  });

  test("the picker never lists two arenas with identical footprints", () => {
    const seen = new Map<string, string>();
    for (const map of MAP_LIST) {
      const key = `${map.size}:${map.cover.length}:${map.spawns.ffa.length}:${map.spawns.red.length}`;
      const other = seen.get(key);
      expect({ map: map.id, duplicateOf: other ?? null }).toEqual({ map: map.id, duplicateOf: null });
      seen.set(key, map.id);
    }
  });
});

describe("recommended lobby size", () => {
  test("a recommendation always fits the map and reflects its capacity", () => {
    for (const map of MAP_LIST) {
      const sizes = teamSizesForMap(map.id, "tdm");
      const recommended = recommendedTeamSize(map.id, "tdm");
      expect({ map: map.id, legal: sizes.includes(recommended) }).toEqual({ map: map.id, legal: true });
      // Never recommend a token lobby that uses a third of the arena the map
      // was validated for.
      const capacity = sizes[sizes.length - 1];
      expect({ map: map.id, share: recommended >= capacity * 0.6 }).toEqual({ map: map.id, share: true });
    }
  });

  test("bigger arenas recommend bigger lobbies than small ones", () => {
    // The regression that started this: Whiteout Depot hosts 12v12 but told
    // players to bring 5v5.
    expect(teamSizesForMap("whiteout_depot", "tdm")).toContain(12);
    expect(recommendedTeamSize("whiteout_depot", "tdm")).toBeGreaterThan(5);
    expect(RECOMMENDED_CAPACITY_SHARE).toBeGreaterThan(0.5);
    expect(RECOMMENDED_CAPACITY_SHARE).toBeLessThan(1);
    // Whiteout Depot: 12 a side legal, 9 recommended (was 5, less than half).
    expect(recommendedTeamSize("whiteout_depot", "tdm")).toBe(9);
    // Objective modes are authored around five a side and must not scale.
    expect(recommendedTeamSize("whiteout_depot", "searchdestroy")).toBe(5);
    expect(recommendedTeamSize("compound", "hardpoint")).toBe(5);
  });

  test("the recommendation is derived from the map's own capacity", () => {
    for (const map of MAP_LIST) {
      const sizes = teamSizesForMap(map.id, "tdm");
      const max = sizes[sizes.length - 1];
      const target = max * RECOMMENDED_CAPACITY_SHARE;
      const expected = [...sizes].sort((a, b) =>
        Math.abs(a - target) - Math.abs(b - target) || b - a)[0];
      expect({ map: map.id, recommended: recommendedTeamSize(map.id, "tdm") })
        .toEqual({ map: map.id, recommended: expected });
    }
  });
});

describe("assault rifle fire modes", () => {
  test("the class offers two distinct full-auto rifles", () => {
    // Only the VK-12 was automatic, which reads as a mistake for the class that
    // defines sustained fire. The Behemoth is now the slow, heavy automatic:
    // same damage-per-second band as the VK-12, far worse recoil and cadence.
    const autos = assaultRifles().filter(w => w.stats.auto);
    expect(autos.map(w => w.id).sort()).toEqual(["rifle_ar", "rifle_electron", "rifle_heavy"]);
    const behemoth = weaponById("rifle_heavy").stats;
    const vk = weaponById("rifle_ar").stats;
    expect(behemoth.auto).toBe(true);
    expect(behemoth.fireRate).toBeLessThan(vk.fireRate);
    expect(behemoth.damage).toBeGreaterThan(vk.damage);
    expect(behemoth.recoil).toBeGreaterThan(vk.recoil);
  });

  test("burst and precision roles stay unassaulted", () => {
    const burst = assaultRifles().filter(w => (w.stats.burst ?? 0) > 0).map(w => [w.id, w.stats.burst]);
    expect(burst).toEqual([["rifle_hydra", 2], ["rifle_burst", 3]]);
    // The Falcon is the class's precision semi-auto; it must stay single-shot.
    expect(weaponById("rifle_falcon").stats.auto).toBe(false);
    expect(weaponById("rifle_falcon").stats.burst ?? 0).toBe(0);
  });

  test("auto rifles stay inside the class damage band", () => {
    const autos = assaultRifles().filter(w => w.stats.auto && !w.stats.burst).map(w => w.id);
    const dps = autos.map(id => weaponById(id).stats.damage * weaponById(id).stats.fireRate);
    const spread = Math.max(...dps) / Math.min(...dps);
    // No auto rifle may be more than 1.6x the sustained output of the baseline.
    expect(spread).toBeLessThan(1.6);
  });
});
