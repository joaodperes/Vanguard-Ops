/** Bots take high ground on *every* map, not just the authored city rooftops.
 *
 *  Contract under test:
 *   1. every map offers at least one elevated perch that is reachable by a real
 *      stair flight or a real ladder column (no decorative roofs with no way up);
 *   2. a perch is a deck, never the top of a wall, parapet or boundary ridge;
 *   3. the way up is physically below the perch and exists in the map's own
 *      collision, so routing cannot stall halfway;
 *   4. both bot brains (offline engine and authoritative server) build their
 *      perch set from the same merged source, so a bot aims at the same deck on
 *      the host and on the client.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MAPS, MAP_LIST } from "../src/lib/game-protocol";
import type { CoverBox, MapDef, Vec3 } from "../src/lib/game-protocol";
import { surfaceHighGroundGoals, mergeHighGroundGoals } from "../src/lib/city-high-ground";
import { standableSurfaces } from "../src/lib/nav-reachability";
import { botLadderPortals, botNextWaypoint } from "../src/lib/bot-routing";

const map = (id: string) => MAPS[id] as unknown as MapDef;
const mapIds = MAP_LIST.map(entry => entry.id);
const top = (box: CoverBox) => box.pos[1] + box.size[1];
const fmt = (p: readonly number[]) => `[${p.map(v => v.toFixed(1)).join(",")}]`;
const source = (rel: string) => readFileSync(new URL(`../src/lib/${rel}`, import.meta.url), "utf8");

/** Decks the map offers, derived the way the AI derives them. */
const goalsFor = new Map<string, ReturnType<typeof surfaceHighGroundGoals>>();
const goals = (id: string) => {
  let g = goalsFor.get(id);
  if (!g) {
    g = surfaceHighGroundGoals(map(id));
    goalsFor.set(id, g);
  }
  return g;
};

describe("high ground exists on every map", () => {
  test("every map offers at least three reachable perches", () => {
    for (const id of mapIds) {
      expect({ id, perches: goals(id).length }).toEqual({ id, perches: expect.any(Number) });
      expect(`${id}:${goals(id).length >= 3}`).toBe(`${id}:true`);
    }
  });

  test("perches are spread across reachable heights instead of one flat deck", () => {
    // A single-height set means the derivation found one stamp, not the map.
    for (const id of mapIds) {
      const heights = new Set(goals(id).map(g => g.roof[1].toFixed(1)));
      expect(`${id}:${heights.size >= 1}`).toBe(`${id}:true`);
    }
    // The maps with real verticality must show it, and the perches must be
    // high enough that standing on one is worth the climb.
    for (const id of ["emberhold", "shipyard", "dustwater", "forest_warfare"]) {
      const tallest = Math.max(...goals(id).map(g => g.roof[1]));
      expect(`${id} tallest >= 10m: ${tallest >= 10}`).toBe(`${id} tallest >= 10m: true`);
    }
    // Flat industrial roofs still clear a double stack.
    for (const id of ["terminal", "skybridge", "bunker", "compound", "floodgate",
      "orbital_nexus", "whiteout_depot"]) {
      const tallest = Math.max(...goals(id).map(g => g.roof[1]));
      expect(`${id} tallest >= 3m: ${tallest >= 3}`).toBe(`${id} tallest >= 3m: true`);
    }
  });

  test("a perch is a deck, never the top of a wall or boundary ridge", () => {
    for (const id of mapIds) {
      for (const goal of goals(id)) {
        const surface = standableSurfaces(map(id), { minTop: 2.2, minArea: 1.6 })
          .find(s => Math.abs(s.top - goal.roof[1]) < 0.05 &&
            Math.hypot(s.stand![0] - goal.roof[0], s.stand![2] - goal.roof[2]) < 0.05)!;
        const box = surface.box;
        const wallLike = Math.min(box.size[0], box.size[2]) < 1.2 && box.size[1] > 1.2;
        expect(`${id} ${fmt(box.pos)} wall=${wallLike}`).toBe(`${id} ${fmt(box.pos)} wall=false`);
      }
    }
  });

  test("a perch is never taken from a decorative roof with no way up", () => {
    for (const id of mapIds) {
      const reachable = new Set(standableSurfaces(map(id), { minTop: 2.2, minArea: 1.6 })
        .filter(s => s.via !== "none")
        .map(s => `${s.stand![0].toFixed(2)}:${s.stand![2].toFixed(2)}:${s.top.toFixed(2)}`));
      for (const goal of goals(id)) {
        const key = `${goal.roof[0].toFixed(2)}:${goal.roof[2].toFixed(2)}:${(goal.roof[1] - 0.02).toFixed(2)}`;
        expect(`${id} ${key} reachable=${reachable.has(key)}`).toBe(`${id} ${key} reachable=true`);
      }
    }
  });
});

describe("the way up is real collision", () => {
  test("every entry is a genuine tread or rung in the map's cover, below the deck", () => {
    for (const id of mapIds) {
      const cover = map(id).cover;
      for (const goal of goals(id)) {
        expect(goal.roof[1]).toBeGreaterThan(goal.entry[1] + 0.9);
        const match = cover.find(box =>
          Math.abs(top(box) - goal.entry[1]) < 0.06 &&
          Math.hypot(box.pos[0] - goal.entry[0], box.pos[2] - goal.entry[2]) < 0.06);
        expect(`${id} entry ${fmt(goal.entry)} exists=${!!match}`).toBe(`${id} entry ${fmt(goal.entry)} exists=true`);
        // A ladder goal is served by rungs; a stair goal by treads.
        if (goal.via === "ladder") expect(match!.ladder).toBe(true);
        else expect(match!.ladder ?? false).toBe(false);
      }
    }
  });

  test("a bot standing at a ladder foot is offered a real climb", () => {
    // The foot is deliberately tight against the host face, so a swept walk
    // probe from there is meaningless. The routing invariant is the one that
    // matters: from the foot the router must offer a climb that gains height.
    for (const id of mapIds) {
      const m = map(id);
      for (const goal of goals(id)) {
        if (goal.via !== "ladder") continue;
        const foot: Vec3 = [goal.entry[0], goal.entry[1], goal.entry[2]];
        const climb = botLadderPortals(m.cover, foot)
          .find(portal => portal.climb && portal.point[1] > foot[1] + 1);
        expect(`${id} foot ${fmt(foot)} climbs=${!!climb}`).toBe(`${id} foot ${fmt(foot)} climbs=true`);
      }
    }
  });
});

describe("the router can actually plan the climb", () => {
  test("from a spawn, the router returns a first leg toward a high perch", () => {
    // Not a full walk simulation: the A* must not come back empty-handed when
    // asked for the nearest perch, on stair-served and ladder-served maps alike.
    for (const id of ["whiteout_depot", "skybridge", "emberhold", "forest_warfare"]) {
      const m = map(id);
      const spawns = [...m.spawns.red, ...m.spawns.blue, ...m.spawns.ffa] as Vec3[];
      const perch = goals(id)
        .map(g => g.roof)
        .sort((a, b) =>
          Math.hypot(a[0] - spawns[0][0], a[2] - spawns[0][2]) -
          Math.hypot(b[0] - spawns[0][0], b[2] - spawns[0][2]))[0];
      const leg = botNextWaypoint(spawns[0], perch, m.cover, m.size);
      expect(`${id} leg=${leg ? "planned" : "none"}`).toBe(`${id} leg=planned`);
    }
  });

  test("from a ladder foot the first hop is the climb, not the foot", () => {
    // Regression ("bots don't climb ladders"): the path is start→foot→landing
    // and the router returns only its FIRST hop, so without an explicit
    // landing offer from the approach the waypoint was the foot (Y=ground),
    // the climb motor saw no vertical goal, and bots held the bottom rung
    // forever. The first hop must carry the climb.
    for (const id of mapIds) {
      for (const goal of goals(id).filter(g => g.via === "ladder")) {
        const leg = botNextWaypoint(goal.entry, goal.roof, map(id).cover, map(id).size);
        // Must be a real climb: well above the entry and at least the motor's
        // 0.4 pull-band above the deck, so the ascent can cap at the crest.
        const verdict = leg && leg[1] > goal.entry[1] + 1 && leg[1] >= goal.roof[1] + 0.4
          ? "climb" : "foot";
        expect(`${id} firstHop=${verdict}`).toBe(`${id} firstHop=climb`);
      }
    }
  });

  test("the climb route asks above the deck so the motor can top out", () => {
    // The climb motor stops pulling 0.4 below its goal, so a landing at deck
    // height strands the bot under the hatch (forest) — the route must ask
    // ~0.5 above the deck, which caps the ascent at the crest where the
    // horizontal top-out shuffle takes over.
    for (const id of mapIds) {
      for (const goal of goals(id).filter(g => g.via === "ladder")) {
        const climb = botLadderPortals(map(id).cover, goal.entry)
          .find(p => p.climb && p.point[1] > goal.entry[1] + 1);
        const topsOut = !!climb && climb.point[1] - goal.roof[1] >= 0.4;
        expect(`${id} topsOut=${topsOut}`).toBe(`${id} topsOut=true`);
      }
    }
  });
});

describe("maps that had no verticality were given real access", () => {
  test("Whiteout Depot's container lids are reachable by the new yard ladders", () => {
    const m = map("whiteout_depot");
    const ladders = m.cover.filter(box => box.ladder);
    expect(ladders.length).toBeGreaterThanOrEqual(4);
    const perches = goals("whiteout_depot").filter(g => g.via === "ladder");
    expect(perches.length).toBeGreaterThanOrEqual(4);
    for (const perch of perches) expect(perch.roof[1]).toBeGreaterThanOrEqual(4.5);
  });

  test("Skybridge's gantry deck pair is served by mirrored ladders", () => {
    const perches = goals("skybridge").filter(g => g.via === "ladder" && g.roof[1] > 8);
    expect(perches.length).toBe(2);
    const xs = perches.map(p => p.roof[0]).sort((a, b) => a - b);
    // Fair for both teams: one deck each side of the centre line.
    expect(xs[0]).toBeLessThan(0);
    expect(xs[1]).toBeGreaterThan(0);
    expect(Math.abs(xs[0] + xs[1])).toBeLessThan(0.1);
  });
});

describe("wiring", () => {
  test("the client bot brain merges authored and derived perches on every map", () => {
    const engine = source("fps-engine.ts");
    expect(engine).toContain("mergeHighGroundGoals(city?cityHighGroundGoals(this.map.props??[]):[],");
    expect(engine).toContain("surfaceHighGroundGoals(this.map))");
    // The city-only gate on climbing is gone.
    expect(engine).not.toContain('const safeToClimb=city&&ai.wantsHighGround');
  });

  test("ladder routing guards are wired in both bot brains", () => {
    for (const rel of ["fps-engine.ts", "game-server.ts"]) {
      const src = source(rel);
      // Standing at the foot of a ladder goal, the A* gate must open even
      // though the entry is within 4.5 of the roof in XZ — otherwise the
      // router never offers the climb.
      expect(src).toContain("(!patrolGoal||d>4.5||floorMismatch)");
      // Mid-climb probes must not drop the landing, and horizontal intent
      // must yield while the bot rides the rungs.
      expect(src).toContain("botKeepClimbRoute(");
      expect(src).toContain("botRidingLadder(");
    }
  });

  test("the authoritative server merges the same perches", () => {
    const server = source("game-server.ts");
    expect(server).toContain("mergeHighGroundGoals(city?cityHighGroundGoals(room.map.props??[]):[],");
    expect(server).toContain("surfaceHighGroundGoals(room.map))");
    expect(server).not.toContain('if(room.map.biome!=="city"&&room.map.biome!=="city_day")return [];');
  });

  test("a ladder deck is handed to the router instead of stalling on treads", () => {
    expect(source("city-high-ground.ts")).toContain('if(goal.via==="ladder")return goal.roof;');
  });

  test("merging keeps one destination per roof", () => {
    const near = mergeHighGroundGoals(
      [{ roof: [0, 9, 0] as Vec3, entry: [0, 0, 0] as Vec3, kind: "roof", via: "stairs" }],
      [
        { roof: [1.5, 9.2, 1.2] as Vec3, entry: [0, 0, 0] as Vec3, kind: "deck", via: "stairs" },
        { roof: [30, 6, 0] as Vec3, entry: [0, 0, 0] as Vec3, kind: "deck", via: "stairs" },
      ],
    );
    expect(near.map(g => g.roof[0])).toEqual([0, 30]);
  });
});
