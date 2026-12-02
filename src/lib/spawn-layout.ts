/** Spawn pools are two different problems that must not share data.
 *
 * FREE-FOR-ALL has no teams, so every anchor should be as evenly spread over
 * the walkable arena as the geometry allows: the pool is built by farthest-point
 * selection over a walkable grid, one anchor per player the mode can host.
 *
 * TEAM modes want the opposite shape: allies start together in their own rear
 * area, and both sides must be equally far from the action. The pools are made
 * exactly mirror-symmetric across the perpendicular bisector of the two team
 * bases, so no side is handed a shorter walk to the objective.
 *
 * Everything here is deterministic: identical input always yields the same
 * pools, which keeps client, server, radar and tests in agreement.
 */
import { PLAYER_RADIUS, PLAYER_HEIGHT, type CoverBox, type Vec3 } from "./game-protocol";
import { insideRegions, type MapRegion } from "./map-blueprints";

export interface SpawnProp { kind: string; x: number; z: number; y?: number; h?: number }
export interface SpawnObjective { kind: string; team?: string; pos: Vec3 }
/** Structural slice of EnvironmentObject; keeps this module free of the render graph. */
export interface SpawnHazard { type: string; pos: readonly number[]; size: readonly number[] }

export interface SpawnPools { ffa: Vec3[]; red: Vec3[]; blue: Vec3[] }

export interface SpawnBalanceInput {
  spawns: SpawnPools;
  objectives?: readonly SpawnObjective[];
  regions: readonly MapRegion[];
  cover: readonly CoverBox[];
  props?: readonly SpawnProp[];
  environment?: readonly SpawnHazard[];
  /** FFA anchors to author: one per player the mode can host. */
  ffaCount: number;
  /** Anchors to author per team for the map's largest legal team size. */
  teamCount: number;
}

export interface SpawnBalanceResult extends SpawnPools { teamAxis: { x: number; z: number; dirX: number; dirZ: number } }

// Player dimensions are read inside functions, not at module scope: this module
// is imported by game-protocol, which defines them after its own imports run.
const freeSpaceMargin = () => PLAYER_RADIUS + 0.35;
const GRID_STEP = 2.5;
/** FFA spread is measured in tens of metres, so a coarse grid is plenty. */
const FFA_GRID_STEP = 4;
/** Districts smaller than this are rear pockets, not places to start a match. */
export const MIN_FFA_REGION_AREA = 600;
/** Allies may not start closer than this to each other in their own rear. */
const MIN_TEAM_SPACING = 8;

/** Corner-point spatial index so legality checks stay cheap on the 100k m2 maps. */
class CoverGrid {
  readonly cell = 8;
  /** Boxes are filed inflated by this much, so a point only has to look in its
   *  own cell: the legality margin is under a metre and the cell is eight. */
  readonly pad = 1;
  private readonly buckets = new Map<string, CoverBox[]>();
  constructor(cover: readonly CoverBox[]) {
    for (const box of cover) {
      const x0 = Math.floor((box.pos[0] - box.size[0] - this.pad) / this.cell), x1 = Math.floor((box.pos[0] + box.size[0] + this.pad) / this.cell);
      const z0 = Math.floor((box.pos[2] - box.size[2] - this.pad) / this.cell), z1 = Math.floor((box.pos[2] + box.size[2] + this.pad) / this.cell);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = `${x}:${z}`;
        const list = this.buckets.get(key);
        if (list) list.push(box); else this.buckets.set(key, [box]);
      }
    }
  }
  /** Every box that could block the point. Insertion pads by `pad`, so the
   *  point's own cell is enough. */
  near(x: number, z: number): CoverBox[] {
    return this.buckets.get(`${Math.floor(x / this.cell)}:${Math.floor(z / this.cell)}`) ?? [];
  }
}

/** Fire, spikes and lava kill a fresh spawn, so an anchor may not sit in one.
 *  Mirrors spawnClear's hazard rules without importing the render-heavy modules. */
function hazardAt(hazards: readonly SpawnHazard[], p: Vec3): boolean {
  return hazards.some(o => {
    if (o.type === "lava") return Math.abs(p[0] - o.pos[0]) <= o.size[0] && Math.abs(p[2] - o.pos[2]) <= o.size[2] && p[1] <= o.pos[1] + o.size[1];
    if (o.type !== "fire" && o.type !== "spikes") return false;
    return Math.abs(p[0] - o.pos[0]) < o.size[0] + 1 && Math.abs(p[2] - o.pos[2]) < o.size[2] + 1 &&
      p[1] >= o.pos[1] - 0.45 && p[1] <= o.pos[1] + o.size[1] + 0.5;
  });
}

function blockedAt(grid: CoverGrid, props: readonly SpawnProp[], p: Vec3): boolean {
  const feet = p[1], head = p[1] + PLAYER_HEIGHT;
  for (const box of grid.near(p[0], p[2])) {
    if (Math.abs(p[0] - box.pos[0]) < box.size[0] + freeSpaceMargin() &&
      Math.abs(p[2] - box.pos[2]) < box.size[2] + freeSpaceMargin() &&
      box.pos[1] + box.size[1] > feet + 0.5 && box.pos[1] - box.size[1] < head) return true;
  }
  // Torch posts are render-only props with no collider, but a spawn inside one
  // still looks like a spawn kill.
  return props.some(prop => prop.kind === "lamp" &&
    Math.hypot(p[0] - prop.x, p[2] - prop.z) < 1.7 &&
    (prop.y ?? 0) < head && (prop.y ?? 0) + (prop.h ?? 3) > feet);
}

const key = (p: Vec3) => `${p[0].toFixed(1)}:${p[1].toFixed(1)}:${p[2].toFixed(1)}`;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const centre = (points: readonly Vec3[], fallback: Vec3): Vec3 => points.length
  ? [points.reduce((s, p) => s + p[0], 0) / points.length, fallback[1], points.reduce((s, p) => s + p[2], 0) / points.length]
  : fallback;

/** Both team bases, preferring the authored objective geometry over spawn maths. */
function teamBases(objectives: readonly SpawnObjective[], pools: SpawnPools, regions: readonly MapRegion[]): { red: Vec3; blue: Vec3 } {
  const anchorFor = (team: "red" | "blue"): Vec3 | null => {
    const owned = objectives.filter(o => o.team === team &&
      (o.kind === "capture_zone" || o.kind === "flag" || o.kind === "base" || o.kind === "spawn"));
    if (!owned.length) return null;
    return centre(owned.map(o => o.pos), owned[0].pos);
  };
  const extent = regions.length ? Math.max(...regions.map(r => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2))) : 50;
  const fallbackRed: Vec3 = [-extent * 0.7, 0, 0], fallbackBlue: Vec3 = [extent * 0.7, 0, 0];
  return {
    red: anchorFor("red") ?? centre(pools.red, fallbackRed),
    blue: anchorFor("blue") ?? centre(pools.blue, fallbackBlue),
  };
}

/** Mirror across the perpendicular bisector of the two bases: every mirrored
 * pair is exactly equidistant from both bases and from the bisector itself. */
function mirrorFactory(red: Vec3, blue: Vec3) {
  const mx = (red[0] + blue[0]) / 2, mz = (red[2] + blue[2]) / 2;
  const dx0 = blue[0] - red[0], dz0 = blue[2] - red[2];
  const len = Math.hypot(dx0, dz0) || 1;
  const dirX = dx0 / len, dirZ = dz0 / len;
  const mirror = (p: Vec3): Vec3 => {
    const vx = p[0] - mx, vz = p[2] - mz;
    const along = vx * dirX + vz * dirZ;
    return [
      Math.round((vx - 2 * along * dirX + mx) * 10) / 10,
      p[1],
      Math.round((vz - 2 * along * dirZ + mz) * 10) / 10,
    ];
  };
  return { mirror, axis: { x: mx, z: mz, dirX, dirZ } };
}

/** Evenly spread FFA anchors: authored points are kept where they already help
 * the spread, and the gaps are filled by farthest-point selection. */
function buildFfaPool(
  input: SpawnBalanceInput, legal: (p: Vec3) => boolean, regions: readonly MapRegion[],
): Vec3[] {
  const target = Math.max(1, Math.floor(input.ffaCount));
  const authored = input.spawns.ffa.filter(legal);
  const chosen: Vec3[] = [];
  const seen = new Set<string>();
  const add = (p: Vec3) => {
    const k = key(p);
    if (seen.has(k)) return false;
    seen.add(k);
    chosen.push([p[0], p[1], p[2]]);
    return true;
  };
  // Walkable grid, 4 m granularity: finer than the separations that matter here
  // (every pool settles above 15 m) and cheap enough to run at catalog compile.
  const extent = regions.length ? Math.max(...regions.map(r => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2))) : 60;
  const candidates: Vec3[] = [];
  for (let x = -extent; x <= extent; x += FFA_GRID_STEP) {
    for (let z = -extent; z <= extent; z += FFA_GRID_STEP) {
      if (regions.length && !insideRegions(x, z, regions, 2.2)) continue;
      const point: Vec3 = [Math.round(x * 10) / 10, 0, Math.round(z * 10) / 10];
      if (!legal(point)) continue;
      candidates.push(point);
    }
  }
  // A region with no anchor at all is how a flank ends up feeling unplayed, so
  // every walkable region is seeded first, then spread, then topped up.
  if (regions.length) {
    for (const region of regions) {
      // Rear alcoves (a spawn pocket a few metres across) are not districts and
      // must not pull an FFA anchor away from the play space.
      if (region.w * region.d < MIN_FFA_REGION_AREA) continue;
      const inRegion = candidates.filter(c => Math.abs(c[0] - region.x) <= region.w / 2 && Math.abs(c[2] - region.z) <= region.d / 2);
      if (!inRegion.length) continue;
      if (chosen.some(c => Math.abs(c[0] - region.x) <= region.w / 2 && Math.abs(c[2] - region.z) <= region.d / 2)) continue;
      const best = inRegion.reduce((a, b) => {
        const da = Math.hypot(a[0] - region.x, a[2] - region.z), db = Math.hypot(b[0] - region.x, b[2] - region.z);
        const spreadA = chosen.length ? Math.min(...chosen.map(c => flat(c, a))) : -da;
        const spreadB = chosen.length ? Math.min(...chosen.map(c => flat(c, b))) : -db;
        return spreadB > spreadA ? b : a;
      });
      add(best);
    }
  }
  // Keep authored anchors that are already spread out (each at least 62% of the
  // running best distance). Rear-clustered legacy points fall away on their own.
  for (const point of authored) {
    if (chosen.length >= target) break;
    const nearest = Math.min(...chosen.map(c => flat(c, point)));
    const best = Math.max(...authored.map(c => Math.min(...chosen.map(k => flat(k, c)))));
    if (nearest >= best * 0.62) add(point);
  }
  // Farthest-point fill, keeping one running distance per candidate instead of
  // re-measuring the whole chosen set (that inner loop is the whole cost of this
  // module, and it runs while the map catalog compiles).
  const minDistance = candidates.map(c => (chosen.length ? Math.min(...chosen.map(k => flat(k, c))) : Infinity));
  while (chosen.length < target && candidates.length) {
    let bestIndex = -1, bestDistance = -1;
    for (let i = 0; i < candidates.length; i++) {
      if (minDistance[i] > bestDistance) { bestDistance = minDistance[i]; bestIndex = i; }
    }
    if (bestIndex < 0 || bestDistance < 4) break;
    const point = candidates[bestIndex];
    add(point);
    candidates.splice(bestIndex, 1);
    minDistance.splice(bestIndex, 1);
    for (let i = 0; i < candidates.length; i++) {
      const distance = flat(point, candidates[i]);
      if (distance < minDistance[i]) minDistance[i] = distance;
    }
  }
  return chosen;
}

/** Compact cluster of at most `limit` anchors: starts at the point nearest the
 * base, then repeatedly prefers spread while penalising distance from home. */
function pruneToCompactCluster(points: Vec3[], base: Vec3, limit: number): Vec3[] {
  if (points.length <= limit) return points.slice();
  const remaining = points.slice();
  const first = remaining.reduce((a, b) => (flat(a, base) <= flat(b, base) ? a : b));
  const kept: Vec3[] = [first];
  remaining.splice(remaining.indexOf(first), 1);
  const addBest = (minSpacing: number): boolean => {
    let bestIndex = -1, bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const spread = Math.min(...kept.map(k => flat(k, remaining[i])));
      if (spread < minSpacing) continue;
      const score = spread - 0.5 * flat(remaining[i], base);
      if (score > bestScore) { bestScore = score; bestIndex = i; }
    }
    if (bestIndex < 0) return false;
    kept.push(remaining[bestIndex]);
    remaining.splice(bestIndex, 1);
    return true;
  };
  // Two allies on the same tile is worse than a slightly longer walk home, so
  // spacing is a floor first; only a map too cramped for it relaxes the floor.
  while (kept.length < limit && addBest(MIN_TEAM_SPACING)) { /* spaced */ }
  while (kept.length < limit && addBest(0)) { /* map is too tight for the floor */ }
  return kept;
}

/** Mirror-symmetric team pools: allies keep their authored rear areas, both sides
 * get exactly the same shape, and the pool is topped up to the ladder's largest
 * team size with mirrored pairs. */
function buildTeamPools(
  input: SpawnBalanceInput, legal: (p: Vec3) => boolean, reflect: (p: Vec3) => Vec3,
  regions: readonly MapRegion[], redBase: Vec3,
): { red: Vec3[]; blue: Vec3[] } {
  const target = Math.max(1, Math.floor(input.teamCount));
  const seen = new Set<string>();
  const canonical: Vec3[] = [];
  const addPair = (p: Vec3) => {
    const mirrored = reflect(p);
    if (!legal(p) || !legal(mirrored)) return false;
    const k = key(p);
    if (seen.has(k)) return false;
    seen.add(k);
    canonical.push([p[0], p[1], p[2]]);
    return true;
  };
  // Symmetric closure of what the level already authorises: a red anchor brings
  // its blue twin, and a blue anchor brings its red twin.
  for (const p of input.spawns.red) addPair(p);
  for (const p of input.spawns.blue) addPair(reflect(p));
  // Top up to the ladder's largest size, keeping newcomers in the rear areas and
  // away from the enemy's half.
  if (canonical.length < target) {
    const extent = regions.length ? Math.max(...regions.map(r => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2))) : 60;
    const rearRadius = Math.min(extent, 62);
    const enemySide = reflect(redBase);
    const candidates: Vec3[] = [];
    for (let x = -extent; x <= extent; x += GRID_STEP) {
      for (let z = -extent; z <= extent; z += GRID_STEP) {
        if (regions.length && !insideRegions(x, z, regions, 2.2)) continue;
        // Own rear only: shorter trip back to base than to the enemy base.
        const toOwn = Math.hypot(x - redBase[0], z - redBase[2]);
        if (toOwn > rearRadius) continue;
        if (toOwn > Math.hypot(x - enemySide[0], z - enemySide[2]) - 10) continue;
        const point: Vec3 = [Math.round(x * 10) / 10, redBase[1], Math.round(z * 10) / 10];
        if (!legal(point) || !legal(reflect(point))) continue;
        if (canonical.some(c => flat(c, point) < 6)) continue;
        candidates.push(point);
      }
    }
    while (canonical.length < target && candidates.length) {
      let bestIndex = 0, bestScore = -Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const spread = Math.min(...canonical.map(c => flat(c, candidates[i])));
        const score = spread - 0.2 * Math.hypot(candidates[i][0] - redBase[0], candidates[i][2] - redBase[2]);
        if (score > bestScore) { bestScore = score; bestIndex = i; }
      }
      addPair(candidates[bestIndex]);
      candidates.splice(bestIndex, 1);
    }
  }
  // Allies should start together. A pool far larger than the team scatters them
  // across the whole half, so keep a compact, well-spaced subset around the base.
  const keep = canonical.length > target ? pruneToCompactCluster(canonical, redBase, target) : canonical;
  return { red: keep.map(p => [p[0], p[1], p[2]] as Vec3), blue: keep.map(reflect) };
}

/** Rebuild both halves of a map's spawn data from its compiled geometry. */
export function balanceSpawnPools(input: SpawnBalanceInput): SpawnBalanceResult {
  const grid = new CoverGrid(input.cover);
  const props = input.props ?? [];
  const hazards = input.environment ?? [];
  const legal = (p: Vec3): boolean => {
    if (input.regions.length && !insideRegions(p[0], p[2], input.regions, 1.6)) return false;
    if (hazards.length && hazardAt(hazards, p)) return false;
    return !blockedAt(grid, props, p);
  };
  const bases = teamBases(input.objectives ?? [], input.spawns, input.regions);
  const { mirror, axis } = mirrorFactory(bases.red, bases.blue);
  const teams = buildTeamPools(input, legal, mirror, input.regions, bases.red);
  const ffa = buildFfaPool(input, legal, input.regions);
  return { ...teams, ffa, teamAxis: axis };
}
