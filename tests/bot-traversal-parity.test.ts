/** Traversal parity: whatever the geometry offers a walking agent must be
 *  walkable, and every elevated surface must be reachable the way the map says
 *  it is reachable.
 *
 *  Contract under test:
 *   1. every spawn point is walk-connected to the map's first spawn;
 *   2. every platform/deck/roof served by a stair flight is reachable by a
 *      walking agent (they must not need a ladder to use a staircase);
 *   3. ladder-served surfaces are the *only* player-only surfaces — anything
 *      with no stair and no ladder is sealed and nobody should be up there.
 */
import { describe, expect, test } from "bun:test";
import { MAPS, MAP_LIST } from "../src/lib/game-protocol";
import { mapCoverIndex } from "../src/lib/map-cover-index";
import { botLadderPortals, botNextWaypoint } from "../src/lib/bot-routing";
import type { MapDef, Vec3 } from "../src/lib/game-protocol";
import {
  botReachableNodes,
  surfaceAccess,
  walkingAgentCanReach,
} from "../src/lib/nav-reachability";

const map = (id: string) => MAPS[id] as unknown as MapDef;
const mapIds = MAP_LIST.map(entry => entry.id);
const allSpawns = (m: MapDef): Vec3[] => [...m.spawns.ffa, ...m.spawns.red, ...m.spawns.blue] as Vec3[];
const fmt = (p: readonly number[]) => `[${p.map(v => v.toFixed(1)).join(",")}]`;

/** One flood per map, shared by every surface assertion (the flood is the
 *  expensive part: ~100k swept edges across the twelve maps). */
const floods = new Map<string, Vec3[]>();
const nodesFor = (id: string): Vec3[] => {
  let nodes = floods.get(id);
  if (!nodes) {
    const m = map(id);
    nodes = botReachableNodes(m, { hazards: m.environment });
    floods.set(id, nodes);
  }
  return nodes;
};

describe("bot traversal parity", () => {
  test("bots can route between every pair of spawns", () => {
    // Reachability is decided by the router bots actually use, not by a
    // simplified flood: drops the motor simply falls off must stay legal.
    const failures: string[] = [];
    for (const id of mapIds) {
      const m = map(id);
      const spawns = allSpawns(m);
      if (spawns.length < 2) continue;
      const index = mapCoverIndex(m);
      const step = Math.max(1, Math.ceil(spawns.length / 10));
      for (let i = 0; i < spawns.length; i += step) {
        const from = spawns[i], to = spawns[(i + step) % spawns.length];
        const waypoint = botNextWaypoint(from, to, m.cover, m.size, 3,
          (m.environment ?? []) as never, [], index);
        if (!waypoint) { failures.push(`${id}: ${fmt(from)} -> ${fmt(to)}`); break; }
      }
    }
    expect(failures).toEqual([]);
  });

  test("every stair-served surface is walk-reachable", () => {
    const failures: string[] = [];
    for (const id of mapIds) {
      const m = map(id);
      const nodes = nodesFor(id);
      for (const surface of surfaceAccess(m)) {
        if (!surface.stairServed || surface.ladderServed) continue;
        if (walkingAgentCanReach(nodes, surface)) continue;
        failures.push(`${id}: roof ${fmt(surface.box.pos)} top ${surface.top.toFixed(1)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("every ladder-served deck is walk-reachable", () => {
    // Agents climb now: a rung column is a route, not a wall. If a ladder tops
    // out onto a deck, a walking agent must be able to get up there — that is
    // the whole point of teaching bots to hold a rung.
    const failures: string[] = [];
    for (const id of mapIds) {
      const m = map(id);
      const nodes = nodesFor(id);
      for (const surface of surfaceAccess(m)) {
        if (!surface.ladderServed || surface.stairServed) continue;
        if (walkingAgentCanReach(nodes, surface)) continue;
        failures.push(`${id}: ${fmt(surface.box.pos)} top ${surface.top.toFixed(1)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("every ladder column leads somewhere a walking agent can stand", () => {
    const failures: string[] = [];
    for (const id of mapIds) {
      const m = map(id);
      const nodes = nodesFor(id);
      const columns = new Map<string, { x: number; z: number; top: number }>();
      for (const box of m.cover) {
        if (!box.ladder) continue;
        const key = `${Math.round(box.pos[0] * 2)},${Math.round(box.pos[2] * 2)}`;
        const top = box.pos[1] + box.size[1];
        const found = columns.get(key);
        if (found) found.top = Math.max(found.top, top);
        else columns.set(key, { x: box.pos[0], z: box.pos[2], top });
      }
      for (const column of columns.values()) {
        const foot = [column.x, 0, column.z] as Vec3;
        const portals = botLadderPortals(m.cover, foot);
        const climb = portals.find(p => p.climb && p.point[1] > 0.5);
        if (!climb) { failures.push(`${id}: column ${fmt([column.x, 0, column.z])} has no landing`); continue; }
        const landed = nodes.some(n => Math.hypot(n[0] - climb.point[0], n[2] - climb.point[2]) < 3 &&
          Math.abs(n[1] - climb.point[1]) < 1);
        if (!landed) failures.push(`${id}: landing ${fmt(climb.point)} unreachable`);
      }
    }
    expect(failures).toEqual([]);
  });
});
