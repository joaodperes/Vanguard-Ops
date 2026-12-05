import { describe, expect, test } from "bun:test";
import { MAP_LIST, getMap, teamSizesForMap } from "../src/lib/game-protocol";
import { MIN_FFA_REGION_AREA } from "../src/lib/spawn-layout";

/** FFA and team modes want opposite spawn shapes, and the pools must say so.
 *
 * Free-for-all has no allies, so its anchors are spread as evenly over the
 * walkable arena as the geometry allows: one per player, with a nearest-neighbour
 * floor and at least one anchor in every real district.
 *
 * Team modes want allies to start together in their own rear, and neither side
 * handed a shorter walk: the two pools are mirror images across the bisector of
 * the team bases, which is what makes own-base and enemy-base travel identical
 * for red and blue. */
type Pt = [number, number, number];

const flat = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
const nearestNeighbours = (pool: Pt[]) =>
  pool.map(p => Math.min(...pool.filter(q => q !== p).map(q => flat(p, q)))).filter(Number.isFinite);

/** Team bases exactly as the balancer derives them: owned capture zone / flag,
 *  falling back to the pool centroid when the map authors no owned objective. */
function bases(spawns: { red: Pt[]; blue: Pt[] }, objectives: readonly { kind: string; team?: string; pos: readonly number[] }[]) {
  const own = (team: "red" | "blue"): Pt => [mean(spawns[team].map(p => p[0])), 0, mean(spawns[team].map(p => p[2]))];
  const base = (team: "red" | "blue"): Pt => {
    const owned = objectives.filter(o => o.team === team && ["capture_zone", "flag", "base", "spawn"].includes(o.kind));
    return owned.length ? [mean(owned.map(o => o.pos[0])), 0, mean(owned.map(o => o.pos[2]))] : own(team);
  };
  return { red: base("red"), blue: base("blue") };
}

describe("spawn pools are built per mode family", () => {
  test("free-for-all carries one anchor per player the mode can host", () => {
    for (const map of MAP_LIST) {
      const ffa = getMap(map.id, "ffa").spawns.ffa as Pt[];
      const need = teamSizesForMap(map.id, "ffa").at(-1)! * 2;
      expect({ map: map.id, anchors: ffa.length, need }).toEqual({ map: map.id, anchors: need, need });
    }
  });

  test("free-for-all anchors are spread over the arena, not stacked in one rear", () => {
    for (const map of MAP_LIST) {
      const ffa = getMap(map.id, "ffa").spawns.ffa as Pt[];
      const nn = nearestNeighbours(ffa);
      // A pool with two anchors on the same tile is how FFA turns into a queue.
      expect({ map: map.id, minNN: Math.min(...nn) >= 15 }).toEqual({ map: map.id, minNN: true });
      expect({ map: map.id, meanNN: mean(nn) >= 20 }).toEqual({ map: map.id, meanNN: true });
    }
  });

  test("every district of the arena gets at least one free-for-all anchor", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "ffa");
      const ffa = compiled.spawns.ffa as Pt[];
      const districts = (compiled.regions ?? []).filter(r => r.w * r.d >= MIN_FFA_REGION_AREA);
      for (const region of districts) {
        const inside = ffa.some(p => Math.abs(p[0] - region.x) <= region.w / 2 && Math.abs(p[2] - region.z) <= region.d / 2);
        expect({ map: map.id, district: `${region.x},${region.z}`, inside }).toEqual({ map: map.id, district: `${region.x},${region.z}`, inside: true });
      }
    }
  });

  test("free-for-all anchors are not recycled team anchors", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "tdm");
      const ffa = compiled.spawns.ffa as Pt[];
      const team = [...compiled.spawns.red, ...compiled.spawns.blue] as Pt[];
      const far = ffa.map(p => Math.min(...team.map(t => flat(t, p))));
      // The pool exists to open up the whole map: most of it lives away from the
      // two rear clusters the team modes use.
      expect({ map: map.id, farShare: (far.filter(d => d > 10).length / ffa.length) >= 0.25 })
        .toEqual({ map: map.id, farShare: true });
      expect({ map: map.id, reachesOut: Math.max(...far) > 20 }).toEqual({ map: map.id, reachesOut: true });
    }
  });

  test("the two team pools are mirror images of each other", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "tdm");
      const red = compiled.spawns.red as Pt[], blue = compiled.spawns.blue as Pt[];
      const { red: redBase, blue: blueBase } = bases(compiled.spawns as { red: Pt[]; blue: Pt[] }, (compiled.objectives ?? []) as never);
      expect({ map: map.id, sizes: [red.length, blue.length] }).toEqual({ map: map.id, sizes: [blue.length, blue.length] });

      // Symmetry without trusting the axis: a reflection swaps a point's distance
      // to the red base with its distance to the blue base, so every red signature
      // must reappear swapped in the blue pool.
      const signature = (p: Pt) => [flat(p, redBase), flat(p, blueBase)] as const;
      const near = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
      for (const point of red) {
        const [ownD, enemyD] = signature(point);
        const twin = blue.some(q => { const [qRed, qBlue] = signature(q); return near([qRed, qBlue], [enemyD, ownD]); });
        expect({ map: map.id, side: "red", point, twin }).toEqual({ map: map.id, side: "red", point, twin: true });
      }
      for (const point of blue) {
        const [redD, blueD] = signature(point);
        const twin = red.some(q => { const [qRed, qBlue] = signature(q); return near([qRed, qBlue], [blueD, redD]); });
        expect({ map: map.id, side: "blue", point, twin }).toEqual({ map: map.id, side: "blue", point, twin: true });
      }
    }
  });

  test("allies never share a spawn tile", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "tdm");
      for (const side of ["red", "blue"] as const) {
        const pool = compiled.spawns[side] as Pt[];
        const pairs = pool.flatMap((p, i) => pool.slice(i + 1).map(q => flat(p, q)));
        // Two allies on the same tile is a spawn kill waiting to happen.
        expect({ map: map.id, side, minPair: Math.min(...pairs) >= 5.5 }).toEqual({ map: map.id, side, minPair: true });
      }
    }
  });

  test("both sides are equally far from the objective", () => {
    for (const map of MAP_LIST) {
      const compiled = getMap(map.id, "tdm");
      const red = compiled.spawns.red as Pt[], blue = compiled.spawns.blue as Pt[];
      const { red: redBase, blue: blueBase } = bases(compiled.spawns as { red: Pt[]; blue: Pt[] }, (compiled.objectives ?? []) as never);
      const ownRed = mean(red.map(p => flat(p, redBase))), ownBlue = mean(blue.map(p => flat(p, blueBase)));
      const enemyRed = mean(red.map(p => flat(p, blueBase))), enemyBlue = mean(blue.map(p => flat(p, redBase)));
      // Equidistance: neither side walks further to the same objective.
      expect({ map: map.id, own: Math.abs(ownRed - ownBlue) < 0.5 }).toEqual({ map: map.id, own: true });
      expect({ map: map.id, enemy: Math.abs(enemyRed - enemyBlue) < 0.5 }).toEqual({ map: map.id, enemy: true });
      // And both sides really are in their own rear, not scattered over the map.
      expect({ map: map.id, rear: ownRed < enemyRed * 0.7 }).toEqual({ map: map.id, rear: true });
    }
  });
});
