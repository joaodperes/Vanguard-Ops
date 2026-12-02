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

/** A standable top with the physical way up, so AI can patrol verticality on
 *  every map instead of only the authored city rooftops. */
export interface StandableSurface {
  box: CoverBox;
  top: number;
  /** How an agent gets onto it: a stair flight tops out here, or a ladder
   *  rests against it. "none" means sealed/decorative and is never offered. */
  via: "stairs" | "ladder" | "none";
  /** Ground-level staging point for the way up (lowest tread of the serving
   *  flight, or the foot of the serving ladder column). */
  entry: Vec3 | null;
  /** A point on the deck that is clear of masts, trunks and hatches. */
  stand: Vec3 | null;
}

const STAND_KINDS: readonly NonNullable<CoverBox["kind"]>[] = ["platform", "cover", "solid"];
const STAND_CLEARANCE = 1.75;   // room for a crouched-to-standing actor
const FLIGHT_REACH = 4.0;       // treads this close horizontally serve the deck
const RUNGS_REACH = 2.4;        // rungs this close horizontally serve the deck
const ENTRY_RISE = 0.7;         // a tread/ladder within this of the deck serves it
const MIN_FLIGHT_RISE = 0.95;   // a flight must start at least this far below

/** True when nothing (mast, trunk, hatch, stacked crate) occupies the standing
 *  space on top of `box` at (x,z). */
function standingSpaceClear(cover: readonly CoverBox[], box: CoverBox, x: number, z: number): boolean {
  const deckTop = top(box);
  for (const other of cover) {
    if (other === box || other.ladder) continue;
    const otherTop = top(other);
    if (otherTop <= deckTop + 0.05) continue;              // below the deck: a support
    if (other.pos[1] >= deckTop + STAND_CLEARANCE) continue; // above the head
    if (Math.abs(x - other.pos[0]) >= other.size[0] + 0.35) continue;
    if (Math.abs(z - other.pos[2]) >= other.size[2] + 0.35) continue;
    return false;
  }
  return true;
}

/** First clear standing point on a deck: centre first, then a ring inside the
 *  footprint, so a deck with a mast in the middle still offers its corners. */
function deckStandPoint(cover: readonly CoverBox[], box: CoverBox): Vec3 | null {
  const deckTop = top(box);
  const candidates: Array<[number, number]> = [[0, 0]];
  for (const f of [0.55, 0.85]) {
    for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      candidates.push([ux * box.size[0] * f, uz * box.size[2] * f]);
    }
  }
  for (const [dx, dz] of candidates) {
    const x = box.pos[0] + dx, z = box.pos[2] + dz;
    if (standingSpaceClear(cover, box, x, z)) return [x, deckTop, z];
  }
  return null;
}

/** Lowest tread of a flight that tops out on this deck; null when unreachable. */
function stairEntryFor(treads: readonly CoverBox[], box: CoverBox): Vec3 | null {
  const deckTop = top(box);
  const flight = treads.filter(tread => nearXZ(tread, box, FLIGHT_REACH) &&
    top(tread) <= deckTop + ENTRY_RISE && top(tread) >= deckTop - 12);
  if (!flight.length) return null;
  // Only treads that actually crest at the deck prove the flight arrives here.
  const crest = flight.some(tread => Math.abs(top(tread) - deckTop) <= ENTRY_RISE);
  if (!crest) return null;
  const bottom = flight.reduce((a, b) => (top(a) <= top(b) ? a : b));
  // A flight that merely passes by (its lowest tread already at deck height,
  // e.g. the top of a tower stair beside a lower deck) does not deliver anyone.
  if (top(bottom) > deckTop - MIN_FLIGHT_RISE) return null;
  return [bottom.pos[0], top(bottom), bottom.pos[2]];
}

function ladderEntryFor(rungs: readonly CoverBox[], box: CoverBox): Vec3 | null {
  const deckTop = top(box);
  // A ladder "serves" the deck when a rung crests it just below the lip. The
  // foot is then the bottom of that same column — not the crest rung itself,
  // which sits metres in the air.
  const crest = rungs.filter(rung => nearXZ(rung, box, RUNGS_REACH) &&
    top(rung) >= deckTop - 1.2 && rung.pos[1] < deckTop);
  if (!crest.length) return null;
  const near = crest.reduce((a, b) =>
    Math.hypot(a.pos[0] - box.pos[0], a.pos[2] - box.pos[2]) <=
    Math.hypot(b.pos[0] - box.pos[0], b.pos[2] - box.pos[2]) ? a : b);
  const column = rungs.filter(rung => Math.abs(rung.pos[0] - near.pos[0]) < 0.4 &&
    Math.abs(rung.pos[2] - near.pos[2]) < 0.4);
  const foot = column.reduce((a, b) => (top(a) <= top(b) ? a : b));
  return [foot.pos[0], top(foot), foot.pos[2]];
}

/** Every elevated deck on the map that an agent can actually get onto, with
 *  its entry point. Shared by client and server bot AI so both ends pick the
 *  same perches. */
export function standableSurfaces(
  map: Pick<MapDef, "cover">,
  opts: { kinds?: readonly NonNullable<CoverBox["kind"]>[]; minArea?: number;
    minTop?: number; maxTop?: number } = {},
): StandableSurface[] {
  const kinds = opts.kinds ?? STAND_KINDS;
  const minArea = opts.minArea ?? 1.6;
  const minTop = opts.minTop ?? 2.2;
  const maxTop = opts.maxTop ?? 40;
  // Walls, parapets and boundary ridges are thin slabs: narrow across and tall.
  // An agent balanced on one is a bug, not a perch. Deck plates (a crane nest,
  // a catwalk) are the opposite — wide across, thin in height — and stay.
  const wallLike = (box: CoverBox) =>
    Math.min(box.size[0], box.size[2]) < 1.2 && box.size[1] > 1.2;
  const treads = map.cover.filter(box => box.kind === "stair" && !box.ladder);
  const rungs = map.cover.filter(box => box.kind === "stair" && box.ladder);
  const out: StandableSurface[] = [];
  for (const box of map.cover) {
    if (!box.kind || !kinds.includes(box.kind)) continue;
    if (box.size[0] * box.size[2] < minArea) continue;
    if (wallLike(box)) continue;
    const deckTop = top(box);
    if (deckTop < minTop || deckTop > maxTop) continue;
    const stand = deckStandPoint(map.cover, box);
    if (!stand) continue;
    const stairs = stairEntryFor(treads, box);
    const ladder = stairs ? null : ladderEntryFor(rungs, box);
    const entry = stairs ?? ladder;
    out.push({ box, top: deckTop, via: stairs ? "stairs" : ladder ? "ladder" : "none",
      entry: entry ?? null, stand });
  }
  return out;
}
