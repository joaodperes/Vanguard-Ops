/** Reachability parity between the local player and AI agents.
 *
 * Bots walk: they can step up 0.55, drop up to 2.5 and path over stairs, but
 * they never climb ladders (rungs are climb volumes, not surfaces to stand on).
 * A player can do all of that *plus* climb. This module answers, from geometry
 * alone, two questions the tests must keep true:
 *
 *  1. is a given walkable surface reachable by a walking agent from the map's
 *     spawns (the same rule bot-routing's A* uses per edge), and
 *  2. how is each elevated surface reached at all — by a flight of stairs, by a
 *     ladder, or not at all (a sealed roof nobody is meant to stand on)?
 *
 * Anything stair-served must be bot-reachable; anything ladder-served is
 * deliberately player-only until agents learn to climb.
 */
import type { CoverBox, MapDef, Vec3 } from "./game-protocol";
import { botLadderPortals, botStairPortals, botTraversableEdge } from "./bot-routing";
import { botGroundHeight, botMoveBlocked } from "./bot-physics";
import { mapCoverIndex } from "./map-cover-index";

/** Matches bot-routing's A* grid so reachability and routing agree. */
export const NAV_GRID = 2;
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** A surface counts as reached when a walking node sits on it. */
const SURFACE_TOLERANCE = 1.0;
const SURFACE_REACH = 2.2;
/** Stairs deliver onto a surface when the crest tread is this close to it. */
const SERVICE_RISE = 0.6;
const STAIR_SERVICE_REACH = 2.5;
const LADDER_SERVICE_REACH = 1.5;

type ReachabilityMap = Pick<MapDef, "cover" | "size" | "spawns">;

/** Every position a walking agent (bot) can stand on, seeded from all spawn
 *  pools. Uses the exact per-edge rule the A* uses, so a surface missing here is
 *  a surface the agent cannot route to either. */
export function botReachableNodes(
  map: ReachabilityMap,
  opts: { hazards?: MapDef["environment"]; seeds?: readonly Vec3[] } = {},
): Vec3[] {
  const cover: CoverBox[] = map.cover;
  const index = mapCoverIndex(map as unknown as { cover: CoverBox[] });
  const bounds = map.size;
  const key = (point: Vec3) => `${Math.round(point[0] * 5)},${Math.round(point[2] * 5)},${Math.round(point[1] * 2)}`;
  const visited = new Map<string, Vec3>();
  const queue: Vec3[] = [];
  const push = (point: Vec3) => {
    const k = key(point);
    if (visited.has(k)) return;
    visited.set(k, point);
    queue.push(point);
  };
  const hazards = (opts.hazards ?? []) as never;
  const seeds = opts.seeds ?? ([...map.spawns.ffa, ...map.spawns.red, ...map.spawns.blue] as Vec3[]);
  for (const spawn of seeds) {
    push([spawn[0], botGroundHeight(cover, spawn[0], spawn[2], spawn[1]), spawn[2]]);
  }
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    // Off-lattice stair portals: narrow flights hugging a wall never touch a
    // plan-lattice node, so offer their crest exactly like the router does.
    for (const portal of botStairPortals(cover, current[0], current[2], current[1], index)) {
      const feet = botTraversableEdge(current, portal[0], portal[2], cover, hazards, index);
      if (feet !== null) push([portal[0], feet, portal[2]]);
    }
    // Ladders: climb volumes, not treads. A walking agent changes level here by
    // holding a rung, so the flood follows the same landings the router offers.
    for (const portal of botLadderPortals(cover, current)) {
      // Foot steps are ordinary swept edges; climbs are the rung itself.
      if (!portal.climb && botMoveBlocked(cover, current, portal.point, current[1])) continue;
      push([portal.point[0], portal.point[1], portal.point[2]]);
    }
    const ix = Math.round(current[0] / NAV_GRID), iz = Math.round(current[2] / NAV_GRID);
    for (const [dx, dz] of DIRECTIONS) {
      const wx = (ix + dx) * NAV_GRID, wz = (iz + dz) * NAV_GRID;
      if (Math.abs(wx) >= bounds - 2 || Math.abs(wz) >= bounds - 2) continue;
      const feet = botTraversableEdge(current, wx, wz, cover, hazards, index);
      if (feet !== null) push([wx, feet, wz]);
    }
  }
  return [...visited.values()];
}

export interface SurfaceAccess {
  box: CoverBox;
  top: number;
  /** A flight of stairs tops out at this surface. */
  stairServed: boolean;
  /** A ladder tops out at this surface (player-only access). */
  ladderServed: boolean;
}

const top = (box: CoverBox) => box.pos[1] + box.size[1];

const nearXZ = (a: CoverBox, b: CoverBox, reach: number) =>
  Math.abs(a.pos[0] - b.pos[0]) < b.size[0] + reach &&
  Math.abs(a.pos[2] - b.pos[2]) < b.size[2] + reach;

/** How each meaningful platform/deck/roof gets reached: stairs, a ladder, or
 *  neither (sealed or decorative). Free-standing low platforms that a walker
 *  simply steps onto are reported as stair-served. */
export function surfaceAccess(map: Pick<MapDef, "cover">, minArea = 4): SurfaceAccess[] {
  const treads = map.cover.filter(box => box.kind === "stair" && !box.ladder);
  const rungs = map.cover.filter(box => box.kind === "stair" && box.ladder);
  return map.cover
    .filter(box => box.kind === "platform" && box.size[0] * box.size[2] >= minArea)
    .map(box => {
      const surfaceTop = top(box);
      const stepOn = surfaceTop <= 0.6;
      return {
        box,
        top: surfaceTop,
        stairServed: stepOn || treads.some(tread =>
          Math.abs(top(tread) - surfaceTop) <= SERVICE_RISE &&
          nearXZ(tread, box, STAIR_SERVICE_REACH)),
        ladderServed: rungs.some(rung =>
          Math.abs(top(rung) - surfaceTop) <= SERVICE_RISE &&
          nearXZ(rung, box, LADDER_SERVICE_REACH)),
      };
    });
}

/** True when a walking agent can stand on that surface. */
export function walkingAgentCanReach(nodes: readonly Vec3[], surface: Pick<SurfaceAccess, "box" | "top">): boolean {
  const { box } = surface;
  return nodes.some(node =>
    Math.abs(node[0] - box.pos[0]) < box.size[0] + SURFACE_REACH &&
    Math.abs(node[2] - box.pos[2]) < box.size[2] + SURFACE_REACH &&
    Math.abs(node[1] - surface.top) < SURFACE_TOLERANCE);
}
