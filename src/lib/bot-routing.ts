/**
 * Height-aware bot pathfinding shared by offline and authoritative-server AI.
 *
 * Unlike the old 2D grid, states include support height, so bridges may be
 * crossed below as well as above. Each candidate edge is swept in small
 * increments to prove bots can actually traverse step-by-step geometry.
 * No teleporting, magical climbing or unverified jump links.
 */
import type { CoverBox, EnvironmentObject, Vec3 } from "./game-protocol";
import { BOT_LADDER_FOOT_REACH, botGroundHeight, botLadderLanding, botMoveBlocked, botPositionEmbedded, resolveBotOverlap } from "./bot-physics";
import { MAP_BLUEPRINTS, nextRegionPortal, type MapRegion } from "./map-blueprints";
import type {CoverSpatialIndex} from "./cover-spatial-index";
import {floodgateWaterEffect} from "./map-battle-events";
import { lavaSurfaceY, overLava, spikesActive, withinEnvironment, withinLava } from "./dynamic-environment";

type Hazard = { type: string; pos: readonly number[]; size: readonly number[] };
type Node = { x: number; z: number; y: number; g: number; f: number; key: string;
  /** Off-lattice standing point (stair portal); defaults to the grid position. */ wx?: number; wz?: number };
/** Where a node physically is: lattice nodes use their grid multiply, stair
 *  portals carry the exact tread centre they were created on. */
const nodeX = (n: Node) => n.wx ?? n.x * GRID;
const GRID = 2;
const STEP = 0.2;   // sample narrow 0.3-wide high-rise treads without skipping a riser
const MAX_EXPANSIONS = 1000;
const DIRECTIONS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;

class MinHeap {
  private items: Node[] = [];
  push(n: Node) {
    const q = this.items;
    q.push(n); let i = q.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (q[p].f <= n.f) break; q[i] = q[p]; i = p; }
    q[i] = n;
  }
  pop(): Node | undefined {
    const q = this.items;
    const root = q[0], last = q.pop();
    if (!q.length || !last) return root;
    let i = 0;
    while (i * 2 + 1 < q.length) {
      const a = i * 2 + 1, b = a + 1;
      const c = b < q.length && q[b].f < q[a].f ? b : a;
      if (q[c].f >= last.f) break;
      q[i] = q[c]; i = c;
    }
    q[i] = last;
    return root;
  }
  get length() { return this.items.length; }
}

function hazardAt(x: number, z: number, hazards: readonly Hazard[]): boolean {
  return hazards.some(h => (h.type === "fire" || h.type === "spikes") &&
    Math.abs(x - h.pos[0]) < h.size[0] + 0.7 &&
    Math.abs(z - h.pos[2]) < h.size[2] + 0.7);
}

/** The live bot motor checks support so a bridge stays traversable above lava. */
export function botEntersHazard(cover: CoverBox[], hazards: readonly EnvironmentObject[] | undefined,
  from: Vec3, to: Vec3, seconds: number): boolean {
  return hazards?.some(o => {
    if (o.type === "lava") {
      return overLava(o, to[0], to[2]) &&
        botGroundHeight(cover, to[0], to[2], from[1]) <= lavaSurfaceY(o);
    }
    return (o.type === "fire" || (o.type === "spikes" && spikesActive(o, seconds))) &&
      !withinEnvironment(o, from) && withinEnvironment(o, to);
  }) ?? false;
}

/**
 * Check each substep against bot collision rules and walkable support.
 * The path may descend a ledge, but never climb more than the same
 * 0.55-unit step enforced by bot physics.
 */
export function botTraversableEdge(
  from: Vec3, x: number, z: number, cover: CoverBox[], hazards: readonly Hazard[] = [], index?:CoverSpatialIndex,
): number | null {
  const distance = Math.hypot(x - from[0], z - from[2]);
  if (distance < 0.001) return from[1];
  const count = Math.ceil(distance / STEP);
  // Broadphase: the full arenas have hundreds of boxes (including generated
  // stair segments). Only boxes intersecting this short swept edge can matter.
  // Filter once per edge instead of scanning every box at every substep.
  const centreX = (from[0] + x) * 0.5, centreZ = (from[2] + z) * 0.5;
  const extentX = Math.abs(x - from[0]) * 0.5;
  const extentZ = Math.abs(z - from[2]) * 0.5;
  const nearby = index?.along(from[0],from[2],x,z,.85) ?? cover.filter(box =>
    Math.abs(box.pos[0] - centreX) <= box.size[0] + extentX + 0.85 &&
    Math.abs(box.pos[2] - centreZ) <= box.size[2] + extentZ + 0.85);
  const nearbyHazards = hazards.filter(h =>
    (h.type === "fire" || h.type === "spikes" || h.type === "lava") &&
    Math.abs(h.pos[0] - centreX) <= h.size[0] + extentX + 0.8 &&
    Math.abs(h.pos[2] - centreZ) <= h.size[2] + extentZ + 0.8);
  let previousX = from[0], previousZ = from[2], feet = from[1];
  for (let i = 1; i <= count; i++) {
    const t = i / count, nx = from[0] + (x - from[0]) * t;
    const nz = from[2] + (z - from[2]) * t;
    if (hazardAt(nx, nz, nearbyHazards)) return null;
    const origin: Vec3 = [previousX, feet, previousZ];
    const to: Vec3 = [nx, feet, nz];
    if (botMoveBlocked(nearby, origin, to, feet)) return null;
    const support = botGroundHeight(nearby, nx, nz, feet);
    if (nearbyHazards.some(h => withinLava(h, nx, support, nz))) return null;
    // Small steps are handled by botGroundHeight. Large drops are one-way
    // transitions; keep those modest so falling AI can recover quickly.
    if (feet - support > 2.5) return null;
    feet = support;
    previousX = nx; previousZ = nz;
  }
  return feet;
}

/**
 * Returns the immediate reachable X/Z waypoint with its expected feet Y.
 * Agents continue to use their existing movement motor and collision checks;
 * this function only chooses a route. Null means use normal obstacle avoidance.
 */
/**
 * If the bounded A* search cannot complete a route across a destructible wall,
 * guide the bot to a verified point around the wall instead of returning a
 * partial waypoint that repeatedly pushes into the obstruction.
 */
function destructibleWallDetour(
  start: readonly number[], goal: readonly number[], cover: CoverBox[],
  bounds: number, hazards: readonly Hazard[], index?: CoverSpatialIndex,
): Vec3 | null {
  const blockers = cover.filter(box => !!box.environmentId && box.kind !== "accent" &&
    segmentIntersectsBox(start[0], start[2], goal[0], goal[2], box.pos[0], box.pos[2], box.size[0], box.size[2]));
  if (!blockers.length) return null;
  const candidates: Vec3[] = [];
  for (const wall of blockers) {
    const margin = 2.5;
    const x = wall.pos[0], z = wall.pos[2], sx = wall.size[0] + margin, sz = wall.size[2] + margin;
    candidates.push([x-sx, start[1], z-sz], [x+sx, start[1], z-sz],
      [x-sx, start[1], z+sz], [x+sx, start[1], z+sz],
      [x-sx, start[1], z], [x+sx, start[1], z], [x, start[1], z-sz], [x, start[1], z+sz]);
  }
  const reachable = candidates.filter(point =>
    Math.abs(point[0]) < bounds-2 && Math.abs(point[2]) < bounds-2 &&
    Math.hypot(point[0]-start[0],point[2]-start[2]) > 2.5 &&
    botTraversableEdge(start as Vec3,point[0],point[2],cover,hazards,index) !== null);
  reachable.sort((a,b)=>
    Math.hypot(a[0]-start[0],a[2]-start[2])+Math.hypot(a[0]-goal[0],a[2]-goal[2])-
    (Math.hypot(b[0]-start[0],b[2]-start[2])+Math.hypot(b[0]-goal[0],b[2]-goal[2])));
  return reachable[0] ?? null;
}

function segmentIntersectsBox(
  x0: number, z0: number, x1: number, z1: number,
  cx: number, cz: number, hx: number, hz: number,
): boolean {
  // Slab intersection in X/Z, treating the wall as an axis-aligned rectangle.
  let tMin=0, tMax=1;
  for(const [origin,delta,lo,hi] of [[x0,x1-x0,cx-hx,cx+hx],[z0,z1-z0,cz-hz,cz+hz]] as const){
    if(Math.abs(delta)<1e-8){if(origin<lo||origin>hi)return false;continue;}
    const a=(lo-origin)/delta,b=(hi-origin)/delta;
    tMin=Math.max(tMin,Math.min(a,b));tMax=Math.min(tMax,Math.max(a,b));
    if(tMin>tMax)return false;
  }
  return true;
}

/**
 * Flights generated against a building wall are typically 1.1-1.4 wide and sit
 * wherever the wall happens to be, so their centre rarely falls on the 2 m plan
 * lattice the A* walks. A bot standing beside such a flight sees no node on it
 * and reports the roof above as unreachable while a player strolls up the same
 * treads. These portals hand the search the exact crest of every flight it can
 * step onto from the current position.
 */
export function botStairPortals(
  cover: CoverBox[], x: number, z: number, feet: number, index?: CoverSpatialIndex,
): Vec3[] {
  const reach = 2.6, highest = feet + 0.55, lowest = feet - 2.5;
  const out: Vec3[] = [];
  void index;
  for (const box of stairCrestsNear(cover, x, z, reach)) {
    if (box.kind !== "stair" || box.ladder) continue;
    const top = box.pos[1] + box.size[1];
    if (top > highest || top < lowest) continue;
    const px = Math.max(box.pos[0] - box.size[0], Math.min(x, box.pos[0] + box.size[0]));
    const pz = Math.max(box.pos[2] - box.size[2], Math.min(z, box.pos[2] + box.size[2]));
    if (Math.hypot(px - x, pz - z) > reach) continue;
    out.push([px, top, pz]);
  }
  return out;
}

/** Treads indexed on an 8 m lattice so the portal probe stays a handful of box
 *  tests per expansion instead of a broadphase sweep over every wall. */
const STAIR_CELL = 8;
const stairIndexes = new WeakMap<CoverBox[], Map<string, CoverBox[]>>();

function stairCellKey(x: number, z: number) {
  return `${Math.floor(x / STAIR_CELL)},${Math.floor(z / STAIR_CELL)}`;
}

function stairCrestsNear(cover: CoverBox[], x: number, z: number, reach: number): CoverBox[] {
  let cells = stairIndexes.get(cover);
  if (!cells) {
    cells = new Map();
    for (const box of cover) {
      if (box.kind !== "stair" || box.ladder) continue;
      const key = stairCellKey(box.pos[0], box.pos[2]);
      const list = cells.get(key);
      if (list) list.push(box); else cells.set(key, [box]);
    }
    stairIndexes.set(cover, cells);
  }
  const radius = Math.ceil(reach / STAIR_CELL);
  const out: CoverBox[] = [];
  const cx = Math.floor(x / STAIR_CELL), cz = Math.floor(z / STAIR_CELL);
  for (let i = cx - radius; i <= cx + radius; i++)
    for (let j = cz - radius; j <= cz + radius; j++) {
      const list = cells.get(`${i},${j}`);
      if (list) out.push(...list);
    }
  return out;
}

/** Ladder columns collapsed to one record each: a ladder is many rung boxes and
 *  the router only needs where it starts, how high it goes and how wide it is. */
interface LadderColumn { x: number; z: number; hx: number; hz: number; bottom: number; crest: number }

const ladderColumns = new WeakMap<CoverBox[], LadderColumn[]>();

function ladderColumnsOf(cover: CoverBox[]): LadderColumn[] {
  const cached = ladderColumns.get(cover);
  if (cached) return cached;
  const byKey = new Map<string, LadderColumn>();
  for (const box of cover) {
    if (!box.ladder) continue;
    const key = `${Math.round(box.pos[0] * 2)},${Math.round(box.pos[2] * 2)}`;
    const top = box.pos[1] + box.size[1], bottom = box.pos[1] - box.size[1];
    const found = byKey.get(key);
    if (!found) {
      byKey.set(key, { x: box.pos[0], z: box.pos[2], hx: box.size[0], hz: box.size[2], bottom, crest: top });
      continue;
    }
    found.bottom = Math.min(found.bottom, bottom);
    found.crest = Math.max(found.crest, top);
    found.hx = Math.max(found.hx, box.size[0]);
    found.hz = Math.max(found.hz, box.size[2]);
  }
  const columns = [...byKey.values()];
  ladderColumns.set(cover, columns);
  return columns;
}

/**
 * Both ends of every ladder a bot standing here can use. Rungs are climb
 * volumes, never solids, so a bot can only change level by *using* a column:
 * the search has to be offered the landing above (and the floor below) as a
 * node, validated against a real surface within a step of the crest.
 */
export function botLadderPortals(
  cover: CoverBox[], from: Vec3,
): { point: Vec3; climb: boolean; cost: number }[] {
  const out: { point: Vec3; climb: boolean; cost: number }[] = [];
  const [x, feet, z] = from;
  for (const column of ladderColumnsOf(cover)) {
    // Two hops, exactly like a player: walk to the foot of the ladder, then
    // climb. The foot is an off-lattice standing point, so it is offered as its
    // own node with a normal swept edge; the landing is only offered from there.
    const toFoot = Math.max(0, Math.abs(x - column.x) - column.hx);
    const toFootZ = Math.max(0, Math.abs(z - column.z) - column.hz);
    const footDistance = Math.hypot(toFoot, toFootZ);
    if (footDistance <= BOT_LADDER_FOOT_REACH) {
      const ground = botGroundHeight(cover, column.x, column.z, feet + 0.5);
      // The foot is where the bot stands to grab a rung. A ladder column can sit
      // inside a crane or scaffold volume, so the standing point is resolved out
      // of any overlap instead of being rejected as unreachable.
      const atFoot = footDistance < 0.35;
      let foot: Vec3 = [column.x, ground, column.z];
      if (botPositionEmbedded(cover, foot, ground)) foot = resolveBotOverlap(cover, foot, ground);
      const footClear = atFoot || !botMoveBlocked(cover, from, [foot[0], feet, foot[2]], feet);
      if (Math.abs(ground - feet) <= 2.5 && footClear) {
        const climbCost = Math.abs(feet - ground) + footDistance;
        if (!atFoot) out.push({ point: [foot[0], ground, foot[2]], climb: false, cost: climbCost });
        // The landing above is offered from anywhere the bot can walk to the
        // foot, not only when it already stands on the column. The router
        // returns its FIRST hop, so gating the landing on atFoot handed back
        // the foot (Y=ground) as the waypoint and the climb motor never saw a
        // vertical goal — bots held the bottom rung forever instead of
        // climbing. Cost keeps the walk to the foot so flat routes never
        // prefer a climb.
        if (column.crest > feet + 0.5) {
          const landing = botLadderLanding(cover, column.x, column.z, column.bottom + 0.2);
          // The route asks half a metre ABOVE the deck: the climb motor stops
          // pulling 0.4 below its goal, so a landing at deck height strands the
          // bot under the hatch. Overshooting keeps +1 intent alive until the
          // motor caps at the crest — the walkable deck height — where the
          // horizontal top-out shuffle takes over.
          if (landing) out.push({ point: [landing[0], landing[1] + 0.5, landing[2]], climb: true,
            cost: climbCost + Math.abs(landing[1] - feet) * 1.35 });
        }
        // Descending still requires standing on the column: a bot two steps
        // away must walk onto the rungs first, never drop mid-air.
        if (atFoot && feet > ground + 0.5 && column.crest > ground + 0.5) {
          out.push({ point: [foot[0], ground, foot[2]], climb: true, cost: (feet - ground) * 1.35 });
        }
      }
    }
  }
  return out;
}

export function botNextWaypoint(
  start: readonly number[], goal: readonly number[], cover: CoverBox[],
  bounds: number, _legacyStep = 3, hazards: readonly Hazard[] = [], regions: readonly MapRegion[] = [],
  index?:CoverSpatialIndex, maxExpansions=MAX_EXPANSIONS, floodAge:number|null=null,
): Vec3 | null {
  const target=nextRegionPortal(start,goal,regions,cover) ?? goal;
  const sx = Math.round(start[0] / GRID), sz = Math.round(start[2] / GRID);
  const goalX = Math.round(target[0] / GRID), goalZ = Math.round(target[2] / GRID);
  const sy = Math.max(0, start[1]);
  const key = (x: number, z: number, y: number) => `${x},${z},${Math.round(y * 2)}`;
  const heuristic = (x: number, z: number, y: number) =>
    Math.hypot(goalX - x, goalZ - z) + Math.abs(y - target[1]) * 2.5;
  const startKey = key(sx, sz, sy);
  const heap = new MinHeap();
  heap.push({ x: sx, z: sz, y: sy, g: 0, f: heuristic(sx,sz,sy), key: startKey });
  const bestCost = new Map<string, number>([[startKey, 0]]);
  const parents = new Map<string,string>();
  const nodes = new Map<string,Node>();
  const startNode: Node = { x: sx, z: sz, y: sy, g: 0, f: heuristic(sx,sz,sy), key: startKey };
  nodes.set(startKey, startNode);
  let closest = startNode, destination: Node | null = null;
  let expansions = 0;
  // Climbing is only worth probing when the route changes level at all; flat
  // chases (the overwhelming majority) never touch a rung column.
  const laddersUseful = Math.abs(target[1] - sy) >= 0.8;

  while (heap.length && expansions++ < maxExpansions) {
    const cur = heap.pop()!;
    if (cur.g > (bestCost.get(cur.key) ?? Infinity) + 1e-6) continue;
    if (cur.f - cur.g < closest.f - closest.g) closest = cur;
    // Grid tolerance is intentionally generous for non-start nodes, but the
    // start node itself must not count as an A* destination: it can be as far
    // as 2m away or one stair tread below a landing. Returning it as the next
    // waypoint makes bots stop in place mid-flight.
    if (cur.key !== startKey && Math.hypot(cur.x - goalX, cur.z - goalZ) <= 1.1 &&
        Math.abs(cur.y - target[1]) < 1.25) {
      destination = cur;
      break;
    }

    // Off-lattice stair portals: a narrow flight hugging a wall never touches a
    // lattice node, so offer its crest whenever the bot can step onto it.
    const curX = cur.wx ?? cur.x * GRID, curZ = cur.wz ?? cur.z * GRID;
    for (const portal of botStairPortals(cover, curX, curZ, cur.y, index)) {
      const [px, py, pz] = portal;
      const portalKey = `p${Math.round(px * 5)},${Math.round(pz * 5)},${Math.round(py * 2)}`;
      const step = botTraversableEdge([curX, cur.y, curZ], px, pz, cover, hazards, index);
      if (step === null) continue;
      const cost = cur.g + Math.hypot(px - curX, pz - curZ) + Math.abs(step - cur.y) * 0.65;
      if (cost >= (bestCost.get(portalKey) ?? Infinity) - 1e-6) continue;
      const h = heuristic(Math.round(px / GRID), Math.round(pz / GRID), step);
      const portalNode: Node = { x: Math.round(px / GRID), z: Math.round(pz / GRID), y: step,
        g: cost, f: cost + h, key: portalKey, wx: px, wz: pz };
      bestCost.set(portalKey, cost);
      nodes.set(portalKey, portalNode);
      parents.set(portalKey, cur.key);
      heap.push(portalNode);
    }

    // Ladder columns: the rungs themselves are not walkable, so a bot can only
    // change level here by climbing. Offer the landing above and the floor
    // below as nodes, priced by the climb.
    for (const portal of laddersUseful ? botLadderPortals(cover, [curX, cur.y, curZ]) : []) {
      const [px, py, pz] = portal.point;
      const key = `L${Math.round(px * 5)},${Math.round(pz * 5)},${Math.round(py * 2)}`;
      const cost = cur.g + portal.cost;
      if (cost >= (bestCost.get(key) ?? Infinity) - 1e-6) continue;
      const h = heuristic(Math.round(px / GRID), Math.round(pz / GRID), py);
      const ladderNode: Node = { x: Math.round(px / GRID), z: Math.round(pz / GRID), y: py,
        g: cost, f: cost + h, key, wx: px, wz: pz };
      bestCost.set(key, cost);
      nodes.set(key, ladderNode);
      parents.set(key, cur.key);
      heap.push(ladderNode);
    }

    for (const [dx, dz] of DIRECTIONS) {
      const x = cur.x + dx, z = cur.z + dz, wx = x * GRID, wz = z * GRID;
      if (Math.abs(wx) >= bounds - 2 || Math.abs(wz) >= bounds - 2) continue;
      const from: Vec3 = cur.wx === undefined
        ? [cur.x * GRID, cur.y, cur.z * GRID]
        : [cur.wx, cur.y, cur.wz!];
      // The first edge begins at the bot's actual location, not the
      // rounded grid centre, avoiding false starts inside adjacent walls.
      if (cur.key === startKey) { from[0] = start[0]; from[2] = start[2]; }
      const nextY = botTraversableEdge(from, wx, wz, cover, hazards, index);
      if (nextY === null) continue;
      const nextKey = key(x, z, nextY);
      // Prefer dry routes and elevated stair bridges over the active flood.
      // This is a cost, not an impassable wall: bots can still contest CTF
      // objectives or chase an enemy when there is no dry alternative.
      const water=floodgateWaterEffect(wx,nextY,wz,floodAge,cover);
      // Water is undesirable, not forbidden. Excessive penalties exhaust the
      // small A* expansion budget exploring dry shoreline and strand bots there.
      const floodPenalty=water.surge?2.5:water.flooded?0.75:0;
      const cost = cur.g + Math.hypot(dx,dz)*(1+floodPenalty) + Math.abs(nextY - cur.y) * 0.65;
      if (cost >= (bestCost.get(nextKey) ?? Infinity) - 1e-6) continue;
      const h = heuristic(x,z,nextY);
      const next: Node = { x, z, y: nextY, g: cost, f: cost + h, key: nextKey };
      bestCost.set(nextKey, cost);
      nodes.set(nextKey, next);
      parents.set(nextKey, cur.key);
      heap.push(next);
    }
  }

  // Do not return an arbitrary unproved detour if no destination was reached.
  // The existing avoidance/recovery system is a safer fallback in that case.
  // If the search budget was exhausted, do not keep sending an operative to
  // the same dry shoreline. Take a verified short crossing step instead;
  // collision and active steam hazards remain authoritative.
  if(floodAge!==null && !destination){
    const crossing=botFloodFallbackWaypoint(start,target,cover,hazards,index);
    if(crossing)return crossing;
  }
  const found = destination ?? (closest !== startNode &&
    closest.f - closest.g + 2 < startNode.f ? closest : null);
  // If A* only made partial progress and the straight route is blocked by a
  // destructible wall, use a short, collision-checked side waypoint.
  // Destructible walls frequently look traversable to the coarse grid, while
  // the movement motor still treats them as solid. Prefer a collision-checked
  // side waypoint whenever the straight objective line intersects a breakable
  // wall, even if bounded A* found a partial route that would push into it.
  const wallDetour=destructibleWallDetour(start,target,cover,bounds,hazards,index);
  if(wallDetour)return wallDetour;
  if (!found) return null;
  let cursor = found.key;
  while (parents.has(cursor) && parents.get(cursor) !== startKey) {
    cursor = parents.get(cursor)!;
  }
  const next = nodes.get(cursor);
  return next ? [nodeX(next), next.y, next.wx === undefined ? next.z * GRID : next.wz!] : null;
}

/** Bounded, collision-proved progress when the flood makes A* too expensive.
 * Search toward the objective first, then diagonal flanks. Unlike a detour
 * toward the water's edge this advances through water when necessary. */
export function botFloodFallbackWaypoint(
  start:readonly number[],goal:readonly number[],cover:CoverBox[],
  hazards:readonly Hazard[]=[],index?:CoverSpatialIndex,
):Vec3|null {
  const dx=goal[0]-start[0],dz=goal[2]-start[2],distance=Math.hypot(dx,dz);
  if(distance<1.5)return null;
  const yaw=Math.atan2(dz,dx);
  for(const angle of [0,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2]){
    const travel=Math.min(4,distance);
    const x=start[0]+Math.cos(yaw+angle)*travel;
    const z=start[2]+Math.sin(yaw+angle)*travel;
    const y=botTraversableEdge([start[0],start[1],start[2]],x,z,cover,hazards,index);
    if(y!==null)return [x,y,z];
  }
  return null;
}

/** Staircase fallback for a target on a bridge/balcony: the 2m A* grid
 * cannot land on every 0.5m tread. Seek the first physically reachable
 * lower tread, then recompute as the bot climbs, with no teleportation.
 * Returns a *real stair surface* rather than an arbitrary point above ground.
 */
export function botHighGroundWaypoint(
  start: readonly number[], goal: readonly number[], cover: CoverBox[],
): Vec3 | null {
  if (goal[1] <= start[1] + 1.25) return null;
  // Ladder rungs are not steps: bots cannot stand on them, so a waypoint
  // placed on one would be unreachable.
  const lowSteps = cover.filter(c => c.kind === "stair" && !c.ladder &&
    c.pos[1] + c.size[1] > start[1] + 0.12 &&
    c.pos[1] + c.size[1] <= start[1] + 0.66);
  let best: Vec3 | null = null;
  let score = Infinity;
  for (const step of lowSteps) {
    const p: Vec3 = [step.pos[0], step.pos[1] + step.size[1], step.pos[2]];
    const toStart = Math.hypot(p[0]-start[0], p[2]-start[2]);
    if (toStart > 45) continue;
    const value = toStart + Math.hypot(p[0]-goal[0], p[2]-goal[2]) * .30;
    if (value < score) { best = p; score = value; }
  }
  return best;
}

/** Four surface-to-dungeon flights derived from the authored Emberhold map.
 * There are no fake AI links: collision verifies every stair tread. */
const CASTLE_DUNGEON_IDS=new Set(["west-sally-stairs","east-sally-stairs","chapel-stairs","donjon-crypt-stair"]);
export interface CastleDungeonEntrance {id:string;upper:Vec3;lower:Vec3;}
export function castleDungeonEntrances():CastleDungeonEntrance[]{
  return MAP_BLUEPRINTS.maps.emberhold.features.filter(f=>f.kind==="stairs"&&CASTLE_DUNGEON_IDS.has(f.id))
    .map(f=>{
      const axis=f.axis??"z",offset=(f.sign??1)*(f.d+1.2),base=f.y??0;
      return {
        id:f.id,upper:[f.x,base+f.h,f.z] as Vec3,
        lower:[f.x+(axis==="x"?offset:0),base,f.z+(axis==="z"?offset:0)] as Vec3,
      };
    });
}
const castleEntrances=castleDungeonEntrances();

/** Stage cross-floor pursuits/patrols at real entrances. A* and the normal
 * movement motor still validate each edge; this cannot teleport bots. */
export function botMapRouteGoal(mapId:string,from:readonly number[],goal:readonly number[]):Vec3{
  const direct:Vec3=[goal[0],goal[1],goal[2]];
  if(mapId!=="emberhold")return direct;
  const down=goal[1]<1.5&&from[1]>=1.5;
  const up=goal[1]>=4.55&&from[1]<4.55;
  if((!down&&!up)||!castleEntrances.length)return direct;
  const dist=(a:readonly number[],b:readonly number[])=>
    Math.hypot(a[0]-b[0],a[2]-b[2]);
  // Keep a bot on the same flight while it is on intermediate treads.
  const inFlight=castleEntrances.filter(e=>{
    const dx=e.lower[0]-e.upper[0],dz=e.lower[2]-e.upper[2];
    const t=Math.max(0,Math.min(1,
      ((from[0]-e.upper[0])*dx+(from[2]-e.upper[2])*dz)/(dx*dx+dz*dz)));
    return Math.hypot(from[0]-(e.upper[0]+dx*t),from[2]-(e.upper[2]+dz*t))<3.4
      &&from[1]>1.05&&from[1]<4.7;
  });
  const available=inFlight.length?inFlight:castleEntrances;
  const best=available.reduce((a,b)=>{
    const score=(e:CastleDungeonEntrance)=>
      dist(from,down?e.upper:e.lower)+.8*dist(goal,down?e.lower:e.upper);
    return score(a)<=score(b)?a:b;
  });
  if(down){
    if(from[1]>=best.upper[1]-.7&&dist(from,best.upper)>2.6)return best.upper;
    return best.lower;
  }
  if(from[1]<=best.lower[1]+.7&&dist(from,best.lower)>2.6)return best.lower;
  return best.upper;
}
