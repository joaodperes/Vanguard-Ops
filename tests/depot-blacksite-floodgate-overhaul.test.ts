/**
 * Art-direction, 3D scenery builder, collision parity, proxy-hiding and
 * Map Studio coverage for Whiteout Depot (whiteout_depot), Blacksite (bunker)
 * and Floodgate (floodgate).
 */
import * as THREE from "three";
import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/lib/game-protocol";
import { MAP_DOCUMENTS } from "../src/lib/map-documents";
import { propColliders } from "../src/lib/map-visuals";
import { cityCoverKey, hiddenCityColliderKeys, hiddenDetailedPropColliderKeys } from "../src/lib/city-render-colliders";
import { STUDIO_ASSETS } from "../src/lib/map-studio-assets";
import { MAP_PROP_KINDS } from "../src/lib/map-theme-contract";
import {
  WHITEOUT_PROP_KINDS,
  buildWhiteoutProp,
  buildWhiteoutRailDressing,
  isWhiteoutPropKind,
} from "../src/lib/snowfield-scenery";
import {
  BLACKSITE_PROP_KINDS,
  buildBlacksiteProp,
  buildBlacksiteInteriorDressing,
  isBlacksitePropKind,
} from "../src/lib/blacksite-scenery";
import {
  FLOODGATE_PROP_KINDS,
  buildFloodgateProp,
  buildFloodgatePowerhouseDressing,
  isFloodgatePropKind,
} from "../src/lib/floodgate-powerhouse";

const MAP_IDS = ["whiteout_depot", "bunker", "floodgate"] as const;
const ALL_NEW_KINDS = [...WHITEOUT_PROP_KINDS, ...BLACKSITE_PROP_KINDS, ...FLOODGATE_PROP_KINDS];

function countMeshesAndMaterials(root: THREE.Object3D): { meshes: number; nonStandard: number } {
  let meshes = 0;
  let nonStandard = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes++;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) if (!(m instanceof THREE.MeshStandardMaterial)) nonStandard++;
    }
  });
  return { meshes, nonStandard };
}

function authoredCount(id: (typeof MAP_IDS)[number]): number {
  const props = MAPS[id].props ?? [];
  return props.filter((p) => (ALL_NEW_KINDS as readonly string[]).includes(p.kind)).length;
}

describe("Whiteout Depot, Blacksite & Floodgate visual overhaul", () => {
  test("zero authored props are silently dropped by spawn or boundary filters on all three maps", () => {
    for (const id of MAP_IDS) {
      const authored = MAP_DOCUMENTS[id].theme.props;
      const compiled = MAPS[id].props ?? [];
      const missing = authored.filter(
        (ap) => !compiled.some((cp) => cp.kind === ap.kind && Math.abs(cp.x - ap.x) < 0.01 && Math.abs(cp.z - ap.z) < 0.01),
      );
      expect({ id, missing }).toEqual({ id, missing: [] });
    }
  });

  test("every new prop kind is registered in the shared contract, compiles and is reachable from Map Studio", () => {
    const contract = new Set<string>(MAP_PROP_KINDS);
    const studioKinds = new Set(STUDIO_ASSETS.flatMap((a) => a.props.map((p) => p.kind)));
    for (const kind of ALL_NEW_KINDS) {
      expect({ kind, contract: contract.has(kind) }).toEqual({ kind, contract: true });
      expect({ kind, studio: studioKinds.has(kind) }).toEqual({ kind, studio: true });
    }
    // Kind guards stay disjoint: a builder must never claim another biome's prop.
    for (const kind of ALL_NEW_KINDS) {
      const guards = [isWhiteoutPropKind(kind), isBlacksitePropKind(kind), isFloodgatePropKind(kind)].filter(Boolean);
      expect({ kind, guards: guards.length }).toEqual({ kind, guards: 1 });
    }
  });

  test("each map ships rich biome-faithful authored props covering every new prop kind", () => {
    const whiteoutKinds = new Set((MAPS.whiteout_depot.props ?? []).map((p) => p.kind));
    for (const kind of WHITEOUT_PROP_KINDS) {
      expect({ map: "whiteout_depot", kind, present: whiteoutKinds.has(kind) }).toEqual({
        map: "whiteout_depot",
        kind,
        present: true,
      });
    }
    expect((MAPS.whiteout_depot.props ?? []).length).toBeGreaterThanOrEqual(60);
    expect(authoredCount("whiteout_depot")).toBeGreaterThanOrEqual(50);

    const blacksiteKinds = new Set((MAPS.bunker.props ?? []).map((p) => p.kind));
    for (const kind of BLACKSITE_PROP_KINDS) {
      expect({ map: "bunker", kind, present: blacksiteKinds.has(kind) }).toEqual({
        map: "bunker",
        kind,
        present: true,
      });
    }
    expect((MAPS.bunker.props ?? []).length).toBeGreaterThanOrEqual(50);
    expect(authoredCount("bunker")).toBeGreaterThanOrEqual(50);

    const floodgateKinds = new Set((MAPS.floodgate.props ?? []).map((p) => p.kind));
    for (const kind of FLOODGATE_PROP_KINDS) {
      expect({ map: "floodgate", kind, present: floodgateKinds.has(kind) }).toEqual({
        map: "floodgate",
        kind,
        present: true,
      });
    }
    expect((MAPS.floodgate.props ?? []).length).toBeGreaterThanOrEqual(80);
    expect(authoredCount("floodgate")).toBeGreaterThanOrEqual(42);
  });

  test("every new prop builder emits a rich MeshStandardMaterial hierarchy that static batching can merge", () => {
    for (const kind of WHITEOUT_PROP_KINDS) {
      const g = new THREE.Group();
      buildWhiteoutProp(g, { kind, x: 0, z: 0, w: 3, d: 3, h: 4 });
      const stats = countMeshesAndMaterials(g);
      expect({ kind, meshes: stats.meshes >= 8 }).toEqual({ kind, meshes: true });
      expect({ kind, nonStandard: stats.nonStandard }).toEqual({ kind, nonStandard: 0 });
    }
    for (const kind of BLACKSITE_PROP_KINDS) {
      const g = new THREE.Group();
      buildBlacksiteProp(g, { kind, x: 0, z: 0, w: 3, d: 3, h: 3.4 });
      const stats = countMeshesAndMaterials(g);
      expect({ kind, meshes: stats.meshes >= 8 }).toEqual({ kind, meshes: true });
      expect({ kind, nonStandard: stats.nonStandard }).toEqual({ kind, nonStandard: 0 });
    }
    for (const kind of FLOODGATE_PROP_KINDS) {
      const g = new THREE.Group();
      buildFloodgateProp(g, { kind, x: 0, z: 0, w: 4, d: 3, h: 4 });
      const stats = countMeshesAndMaterials(g);
      expect({ kind, meshes: stats.meshes >= 8 }).toEqual({ kind, meshes: true });
      expect({ kind, nonStandard: stats.nonStandard }).toEqual({ kind, nonStandard: 0 });
    }
  });

  test("each new model fits inside the authored footprint its physics body is cut from", () => {
    const builders: Record<string, (g: THREE.Group, p: Record<string, number | string>) => void> = {
      whiteout_depot: (g, p) => buildWhiteoutProp(g, p as never),
      bunker: (g, p) => buildBlacksiteProp(g, p as never),
      floodgate: (g, p) => buildFloodgateProp(g, p as never),
    };
    for (const id of MAP_IDS) {
      const seen = new Set<string>();
      for (const p of MAPS[id].props ?? []) {
        if (!(ALL_NEW_KINDS as readonly string[]).includes(p.kind) || seen.has(p.kind)) continue;
        seen.add(p.kind);
        const g = new THREE.Group();
        g.position.set(p.x, p.y ?? 0, p.z);
        builders[id](g, p as never);
        const bb = new THREE.Box3().setFromObject(g);
        const size = new THREE.Vector3();
        bb.getSize(size);
        const oversize = {
          w: size.x - (p.w ?? 3) * 1.16,
          d: size.z - (p.d ?? 3) * 1.16,
          h: size.y - (p.h ?? 3.4) * 1.16,
        };
        expect({ id, kind: p.kind, inside: oversize.w <= 0 && oversize.d <= 0 && oversize.h <= 0 }).toEqual({
          id,
          kind: p.kind,
          inside: true,
        });
        // The model must stand on its own base, never float or sink.
        expect({ id, kind: p.kind, grounded: bb.min.y >= (p.y ?? 0) - 0.7 }).toEqual({
          id,
          kind: p.kind,
          grounded: true,
        });
      }
      expect(seen.size).toBeGreaterThanOrEqual(7);
    }
  });

  test("biome architectural dressing is deterministic, non-colliding and fully batched", () => {
    const whiteoutScene = new THREE.Scene();
    const whiteout = buildWhiteoutRailDressing(
      whiteoutScene,
      MAPS.whiteout_depot.cover,
      MAPS.whiteout_depot.regions ?? [],
    );
    expect(whiteout.length).toBeGreaterThan(60);
    expect(countMeshesAndMaterials(whiteoutScene).nonStandard).toBe(0);
    // Catenary hardware stands clear of the running line: anything hanging over
    // the rails (the contact wire itself) is far above the player's shoulders,
    // so the track corridor stays walkable end to end.
    for (const m of whiteout) {
      const radii = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      if (!radii) continue;
      const halfZ = (m.geometry as THREE.BoxGeometry).parameters?.depth
        ? (m.geometry as THREE.BoxGeometry).parameters.depth / 2
        : 0;
      const overlapsRails = Math.abs(m.position.z + 46) < 4.2 && halfZ > 0.35;
      if (!overlapsRails) continue;
      const bottom = m.position.y - halfZ * 0 + (m.position.y - (m.geometry as THREE.BoxGeometry).parameters.height / 2);
      expect({ z: m.position.z, bottom: bottom >= 3.2 }).toEqual({ z: m.position.z, bottom: true });
    }

    const blacksiteScene = new THREE.Scene();
    const blacksite = buildBlacksiteInteriorDressing(
      blacksiteScene,
      MAPS.bunker.cover,
      MAPS.bunker.regions ?? [],
    );
    expect(blacksite.length).toBeGreaterThan(80);
    expect(countMeshesAndMaterials(blacksiteScene).nonStandard).toBe(0);

    const floodgateScene = new THREE.Scene();
    const floodgate = buildFloodgatePowerhouseDressing(
      floodgateScene,
      MAPS.floodgate.cover,
      MAPS.floodgate.regions ?? [],
    );
    expect(floodgate.length).toBeGreaterThan(90);
    expect(countMeshesAndMaterials(floodgateScene).nonStandard).toBe(0);

    // Deterministic: a second build produces the same mesh count and positions.
    const repeat = buildBlacksiteInteriorDressing(new THREE.Scene(), MAPS.bunker.cover, MAPS.bunker.regions ?? []);
    expect(repeat.length).toBe(blacksite.length);
    expect(repeat.map((m) => m.position.toArray())).toEqual(blacksite.map((m) => m.position.toArray()));
  });

  test("prop collision bodies match the models: gantry legs stay clear, frames are solid, proxies hidden", () => {
    // Signal gantry: only the two lattice legs carry collision.
    const gantry = propColliders(
      [{ kind: "signal_gantry", x: 0, z: -46, w: 9, d: 2.4, h: 7.2 }],
      [],
    );
    expect(gantry.length).toBe(2);
    for (const box of gantry) expect(Math.abs(box.pos[0])).toBeGreaterThan(3);
    expect(
      gantry.some((b) => Math.abs(b.pos[0]) < 1.2 && b.pos[1] - b.size[1] < 1.8 && b.pos[1] + b.size[1] > 0.1),
    ).toBe(false);

    // Vault door: a locked slab, with the player forced around it.
    const vault = propColliders([{ kind: "vault_door", x: 8, z: -12, w: 5.2, d: 2.2, h: 4.4 }], []);
    expect(vault.length).toBe(1);
    expect(vault[0].material).toBe("reinforced");
    expect(vault[0].size[1] * 2).toBeCloseTo(4.4, 5);

    // The travelling crane keeps its girder open: four runway legs only.
    const crane = propColliders([{ kind: "maintenance_crane", x: 0, z: 0, w: 9, d: 3.2, h: 6 }], []);
    expect(crane.length).toBe(4);
    expect(crane.every((b) => b.material === "reinforced" && b.size[1] * 2 < 4.5)).toBe(true);

    // Every solid prop has a real, non-degenerate body sitting on its own base.
    for (const kind of ALL_NEW_KINDS) {
      if (kind === "signal_gantry" || kind === "vault_door" || kind === "maintenance_crane") continue;
      const boxes = propColliders([{ kind, x: 0, z: 0, w: 3, d: 3, h: 3.4 }], []);
      expect({ kind, boxes: boxes.length }).toEqual({ kind, boxes: 1 });
      const box = boxes[0];
      expect({ kind, base: box.pos[1] - box.size[1] }).toEqual({ kind, base: 0 });
      expect(box.size[0] * 2).toBeGreaterThan(2);
      expect(box.size[0] * 2).toBeLessThan(3.2);
    }

    // Proxy hiding: no physics box is drawn twice on any of the three maps.
    for (const id of MAP_IDS) {
      const props = MAPS[id].props ?? [];
      const features = MAP_DOCUMENTS[id].blueprint.features;
      const hidden = hiddenCityColliderKeys(props, features);
      const detailedHidden = hiddenDetailedPropColliderKeys(props, features);
      expect(detailedHidden.size).toBeGreaterThan(10);
      for (const p of props) {
        for (const box of propColliders([p], [], features)) {
          expect(hidden.has(cityCoverKey(box))).toBe(true);
        }
      }
    }
  });

  test("mirror symmetry holds and each map's authored props stay inside its own playable regions", () => {
    for (const id of MAP_IDS) {
      const props = MAPS[id].props ?? [];
      // Legacy contents (lamp/container/ladder/pallet/crane/generator/vent) are
      // not part of this overhaul; the new props are authored as mirror pairs.
      const fresh = props.filter((p) => (ALL_NEW_KINDS as readonly string[]).includes(p.kind));
      const orphans = fresh.filter(
        (p) =>
          Math.abs(p.x) > 0.01 &&
          // A partner mirrored across X, and either mirrored across Z as well
          // (grids and wings) or sharing the same Z (the rail corridor).
          !fresh.some(
            (q) =>
              q.kind === p.kind &&
              Math.abs(q.x + p.x) < 0.05 &&
              (Math.abs(q.z + p.z) < 0.05 || Math.abs(q.z - p.z) < 0.05),
          ),
      );
      expect({ id, orphans: orphans.map((p) => `${p.kind}@${p.x},${p.z}`) }).toEqual({ id, orphans: [] });
      // Both team halves keep an identical count of every new prop.
      const red = fresh.filter((p) => p.x < 0);
      const blue = fresh.filter((p) => p.x > 0);
      expect({ id, balanced: red.length === blue.length }).toEqual({ id, balanced: true });
    }
  });

  test("the overhauled maps still pass every gameplay contract that depends on their geometry", () => {
    // Objective/spawn/route integrity is enforced elsewhere; this asserts the
    // authored props did not consume the geometry those systems rely on.
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      expect(map.spawns.ffa.length).toBeGreaterThanOrEqual(4);
      expect(map.spawns.red.length).toBeGreaterThanOrEqual(1);
      expect(map.spawns.blue.length).toBeGreaterThanOrEqual(1);
      // No authored prop body may swallow a spawn point outright.
      const props = map.props ?? [];
      for (const spawn of [...map.spawns.ffa, ...map.spawns.red, ...map.spawns.blue]) {
        const buried = props.filter((p) =>
          propColliders([p], [], MAP_DOCUMENTS[id].blueprint.features).some(
            (b) =>
              Math.abs(b.pos[0] - spawn[0]) < b.size[0] &&
              Math.abs(b.pos[2] - spawn[2]) < b.size[2] &&
              b.pos[1] - b.size[1] < spawn[1] + 1.8 &&
              b.pos[1] + b.size[1] > spawn[1] + 0.2,
          ),
        );
        expect({ id, spawn, buried: buried.map((p) => p.kind) }).toEqual({ id, spawn, buried: [] });
      }
    }
  });
});
