import { describe, expect, test } from "bun:test";
import { MAP_LIST, TEAM_SIZES, getMap, roomCapacity, teamSizeAllowed, teamSizesForMap } from "../src/lib/game-protocol";
import { CTF_LAYOUTS } from "../src/lib/ctf-layouts";
import { MAP_BLUEPRINTS, insideRegions } from "../src/lib/map-blueprints";
import { spawnClear } from "../src/lib/spawn-selection";
import { FOREST_SPAWNS } from "../src/lib/forest-warfare";

/** A ladder that promises a size the arena cannot deploy is a lie in the lobby:
 * every legal team size needs at least that many spawn anchors per side, and the
 * FFA total needs one anchor per player. */
describe("map team-size ladders and spawn capacity", () => {
  test("every legal ladder size fits the map's own spawn pools", () => {
    for (const map of MAP_LIST) {
      const tdmMax = teamSizesForMap(map.id, "tdm").at(-1)!;
      const compiled = getMap(map.id, "tdm");
      expect({ map: map.id, red: compiled.spawns.red.length }).toEqual(
        expect.objectContaining({ map: map.id }),
      );
      expect(compiled.spawns.red.length).toBeGreaterThanOrEqual(tdmMax);
      expect(compiled.spawns.blue.length).toBeGreaterThanOrEqual(tdmMax);

      const ffaMax = teamSizesForMap(map.id, "ffa").at(-1)!;
      expect(compiled.spawns.ffa.length).toBeGreaterThanOrEqual(ffaMax * 2);
    }
  });

  test("CTF rear pools cover the ladder too, on every map that runs CTF", () => {
    for (const [mapId, layout] of Object.entries(CTF_LAYOUTS)) {
      expect(teamSizeAllowed(mapId, teamSizesForMap(mapId, "ctf").at(-1)!)).toBe(true);
      const max = teamSizesForMap(mapId, "ctf").at(-1)!;
      expect(layout.spawns.red.length).toBeGreaterThanOrEqual(max);
      expect(layout.spawns.blue.length).toBeGreaterThanOrEqual(max);
    }
  });

  test("spawn anchors are legal: on walkable ground and clear of cover", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "tdm");
      for (const team of ["red", "blue", "ffa"] as const) {
        for (const point of compiled.spawns[team]) {
          expect({ map: map.id, team, point, clear: spawnClear(compiled, point) })
            .toEqual({ map: map.id, team, point, clear: true });
        }
      }
      // Authored blueprint anchors must also sit inside a walkable region.
      const regions = MAP_BLUEPRINTS.maps[map.id as keyof typeof MAP_BLUEPRINTS.maps]?.regions;
      if (regions?.length) {
        const authored = MAP_BLUEPRINTS.maps[map.id as keyof typeof MAP_BLUEPRINTS.maps].spawns;
        for (const point of [...authored.red, ...authored.blue]) {
          expect({ map: map.id, point, inside: insideRegions(point[0], point[2], regions, 1) })
            .toEqual({ map: map.id, point, inside: true });
        }
      }
    }
  });

  test("the woodland valley is not the default bucket any more", () => {
    // Forest Warfare has no blueprint entry, so it used to inherit [3,5,7].
    expect(teamSizesForMap("forest_warfare", "tdm")).toEqual([5, 7, 9]);
    expect(FOREST_SPAWNS.red.length).toBeGreaterThanOrEqual(9);
    expect(FOREST_SPAWNS.blue.length).toBeGreaterThanOrEqual(9);
  });

  test("sizes follow footprint: the big arenas carry the big ladders", () => {
    // Snowbound Depot is larger than the castle and used to cap at 7v7.
    expect(teamSizesForMap("whiteout_depot", "tdm").at(-1)).toBe(12);
    expect(teamSizesForMap("emberhold", "tdm").at(-1)).toBe(12);
    expect(teamSizesForMap("compound", "tdm").at(-1)).toBe(12);
    // Floodgate sits above 16, Afterlight City above that.
    expect(teamSizesForMap("floodgate", "tdm").at(-1)).toBe(20);
    expect(teamSizesForMap("terminal", "tdm").at(-1)).toBe(24);
    expect(teamSizesForMap("arena_neon", "tdm").at(-1)).toBe(24);
    // A cramped arena stays cramped.
    expect(teamSizesForMap("bunker", "tdm").at(-1)).toBe(5);
    // 24 a side is the global ceiling; capacity reporting follows it.
    expect(Math.max(...TEAM_SIZES)).toBe(24);
    expect(roomCapacity("tdm", 24)).toBe(48);
    expect(roomCapacity("ffa", 24)).toBe(48);
    // Objective modes keep their authored five-a-side geometry.
    expect(teamSizesForMap("dustwater", "searchdestroy")).toEqual([3, 4, 5]);
    expect(teamSizesForMap("dustwater", "hardpoint")).toEqual([3, 4, 5]);
  });

  test("ladders are monotonic subsets of the global size list", () => {
    for (const map of MAP_LIST) {
      for (const mode of ["tdm", "ffa", "gungame", "killconfirmed", "ctf"] as const) {
        const ladder = teamSizesForMap(map.id, mode);
        expect(ladder.length).toBeGreaterThan(0);
        for (const size of ladder) expect(TEAM_SIZES).toContain(size);
        expect([...ladder].sort((a, b) => a - b)).toEqual([...ladder]);
      }
    }
  });
});
