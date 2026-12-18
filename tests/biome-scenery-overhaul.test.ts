/**
 * Art-direction, 3D scenery builder, collision parity, and proxy-hiding
 * verification for Verdant Ruins (compound), Orbital Nexus (orbital_nexus),
 * and Ridgefall (skybridge).
 */
import * as THREE from "three";
import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/lib/game-protocol";
import { MAP_DOCUMENTS } from "../src/lib/map-documents";
import { propColliders } from "../src/lib/map-visuals";
import { cityCoverKey, hiddenCityColliderKeys, hiddenDetailedPropColliderKeys } from "../src/lib/city-render-colliders";
import { STUDIO_ASSETS } from "../src/lib/map-studio-assets";
import {
  VERDANT_PROP_KINDS,
  buildVerdantProp,
  buildDetailedJungleTempleOrRuin,
  buildJungleTree,
  buildJungleBush,
  buildJungleRock,
  buildVerdantMasonryDressing,
} from "../src/lib/verdant-scenery";
import {
  ORBITAL_PROP_KINDS,
  buildOrbitalProp,
  buildDetailedTerminal,
  buildDetailedLamp,
  buildOrbitalArchitectureAndVista,
} from "../src/lib/orbital-scenery";
import {
  FACTORY_MACHINE_KINDS,
  buildFactoryMachinery,
  buildFactoryInteriorArchitecture,
} from "../src/lib/factory-machinery";

function countMeshesAndMaterials(root: THREE.Object3D): { meshes: number; nonStandard: number } {
  let meshes = 0;
  let nonStandard = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes++;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) nonStandard++;
      }
    }
  });
  return { meshes, nonStandard };
}

describe("Verdant Ruins, Orbital Nexus & Ridgefall visual overhaul", () => {
  test("zero authored props are silently dropped by spawn or boundary filters on all three maps", () => {
    for (const id of ["compound", "orbital_nexus", "skybridge"] as const) {
      const authored = MAP_DOCUMENTS[id].theme.props;
      const compiled = MAPS[id].props ?? [];
      const missing = authored.filter(
        (ap) => !compiled.some((cp) => cp.kind === ap.kind && Math.abs(cp.x - ap.x) < 0.01 && Math.abs(cp.z - ap.z) < 0.01),
      );
      expect({ id, missing }).toEqual({ id, missing: [] });
    }
  });

  test("each map ships rich biome-faithful authored props covering every new prop kind", () => {
    const compoundKinds = new Set((MAPS.compound.props ?? []).map((p) => p.kind));
    for (const kind of VERDANT_PROP_KINDS) {
      expect({ map: "compound", kind, present: compoundKinds.has(kind) }).toEqual({
        map: "compound",
        kind,
        present: true,
      });
    }
    expect((MAPS.compound.props ?? []).length).toBeGreaterThanOrEqual(150);

    const orbitalKinds = new Set((MAPS.orbital_nexus.props ?? []).map((p) => p.kind));
    for (const kind of ORBITAL_PROP_KINDS) {
      expect({ map: "orbital_nexus", kind, present: orbitalKinds.has(kind) }).toEqual({
        map: "orbital_nexus",
        kind,
        present: true,
      });
    }
    expect((MAPS.orbital_nexus.props ?? []).length).toBeGreaterThanOrEqual(45);

    const ridgefallKinds = new Set((MAPS.skybridge.props ?? []).map((p) => p.kind));
    for (const kind of [
      "molten_crucible",
      "robotic_arm",
      "cooling_silo",
      "transformer_bank",
      "foundry_hopper",
      "furnace",
      "conveyor",
      "hydraulic_press",
      "vent_stack",
      "storage_rack",
      "generator",
      "steel_coil",
    ] as const) {
      expect({ map: "skybridge", kind, present: ridgefallKinds.has(kind) }).toEqual({
        map: "skybridge",
        kind,
        present: true,
      });
    }
    expect((MAPS.skybridge.props ?? []).length).toBeGreaterThanOrEqual(95);
  });

  test("all new Verdant, Orbital, and Foundry prop builders construct rich 3D MeshStandardMaterial hierarchies for static batching", () => {
    for (const kind of VERDANT_PROP_KINDS) {
      const g = new THREE.Group();
      buildVerdantProp(g, { kind, x: 0, z: 0, w: 3, d: 3, h: 4 });
      const stats = countMeshesAndMaterials(g);
      expect(stats.meshes).toBeGreaterThanOrEqual(6);
      expect(stats.nonStandard).toBe(0);
    }

    for (const kind of ["temple", "ruin"] as const) {
      const g = new THREE.Group();
      buildDetailedJungleTempleOrRuin(g, kind, 12, 12, 6, 10, -10);
      const stats = countMeshesAndMaterials(g);
      expect(stats.meshes).toBeGreaterThanOrEqual(16);
      expect(stats.nonStandard).toBe(0);
    }

    const treeGroup = new THREE.Group();
    buildJungleTree(treeGroup, 12, 20, -20);
    expect(countMeshesAndMaterials(treeGroup).meshes).toBeGreaterThanOrEqual(10);
    expect(countMeshesAndMaterials(treeGroup).nonStandard).toBe(0);

    const bushGroup = new THREE.Group();
    buildJungleBush(bushGroup, 2.4, 15, 15);
    expect(countMeshesAndMaterials(bushGroup).meshes).toBeGreaterThanOrEqual(6);
    expect(countMeshesAndMaterials(bushGroup).nonStandard).toBe(0);

    const rockGroup = new THREE.Group();
    buildJungleRock(rockGroup, 5, 4, 3, -12, 18);
    expect(countMeshesAndMaterials(rockGroup).meshes).toBeGreaterThanOrEqual(5);
    expect(countMeshesAndMaterials(rockGroup).nonStandard).toBe(0);

    for (const kind of ORBITAL_PROP_KINDS) {
      const g = new THREE.Group();
      buildOrbitalProp(g, { kind, x: 0, z: 0, w: 3, d: 3, h: 4, color: "#4ce8fb" });
      const stats = countMeshesAndMaterials(g);
      expect(stats.meshes).toBeGreaterThanOrEqual(6);
      expect(stats.nonStandard).toBe(0);
    }

    const termGroup = new THREE.Group();
    buildDetailedTerminal(termGroup, 2.6, 1.9, 2.4, "orbital", "#4ce8fb", -30);
    expect(countMeshesAndMaterials(termGroup).meshes).toBeGreaterThanOrEqual(8);
    expect(countMeshesAndMaterials(termGroup).nonStandard).toBe(0);

    const lampGroup = new THREE.Group();
    buildDetailedLamp(lampGroup, 8, "orbital", "#63e7ff", 73);
    expect(countMeshesAndMaterials(lampGroup).meshes).toBeGreaterThanOrEqual(5);
    expect(countMeshesAndMaterials(lampGroup).nonStandard).toBe(0);

    for (const kind of FACTORY_MACHINE_KINDS) {
      const g = new THREE.Group();
      buildFactoryMachinery(g, kind, 5, 5, 4.5);
      const stats = countMeshesAndMaterials(g);
      expect(stats.meshes).toBeGreaterThanOrEqual(6);
      expect(stats.nonStandard).toBe(0);
    }
  });

  test("biome architectural shells & vistas construct deterministic 3D structural framing", () => {
    const verdantScene = new THREE.Scene();
    const verdantMeshes = buildVerdantMasonryDressing(verdantScene, MAPS.compound.cover);
    expect(verdantMeshes.length).toBeGreaterThan(40);
    expect(countMeshesAndMaterials(verdantScene).nonStandard).toBe(0);

    const orbitalScene = new THREE.Scene();
    const orbitalMeshes = buildOrbitalArchitectureAndVista(
      orbitalScene,
      MAPS.orbital_nexus.regions ?? [],
      MAPS.orbital_nexus.cover,
    );
    expect(orbitalMeshes.length).toBeGreaterThan(50);
    expect(countMeshesAndMaterials(orbitalScene).nonStandard).toBe(0);

    const factoryScene = new THREE.Scene();
    const factoryMeshes = buildFactoryInteriorArchitecture(
      factoryScene,
      MAPS.skybridge.regions ?? [],
      MAPS.skybridge.cover,
    );
    expect(factoryMeshes.length).toBeGreaterThan(60);
    expect(countMeshesAndMaterials(factoryScene).nonStandard).toBe(0);
  });

  test("walk-through portals stay open in the centre and all solid props hide their physics proxies to prevent z-fighting", () => {
    for (const kind of ["stone_arch", "airlock_portal"] as const) {
      const boxes = propColliders([{ kind, x: 0, z: 0, w: 8, d: 2.4, h: 5 }], []);
      expect(boxes.length).toBe(3); // 2 side piers + 1 overhead lintel
      const centreBlockedAtPlayerHeight = boxes.some(
        (b) =>
          Math.abs(b.pos[0]) - b.size[0] < 1.1 &&
          b.pos[1] - b.size[1] < 1.8 &&
          b.pos[1] + b.size[1] > 0.1,
      );
      expect(centreBlockedAtPlayerHeight).toBe(false);
    }

    for (const id of ["compound", "orbital_nexus", "skybridge"] as const) {
      const props = MAPS[id].props ?? [];
      const features = MAP_DOCUMENTS[id].blueprint.features;
      const hidden = hiddenCityColliderKeys(props, features);
      const detailedHidden = hiddenDetailedPropColliderKeys(props, features);
      expect(detailedHidden.size).toBeGreaterThan(15);
      for (const p of props) {
        for (const box of propColliders([p], [], features)) {
          expect(hidden.has(cityCoverKey(box))).toBe(true);
        }
      }
    }

    // Verify Ridgefall & Orbital Nexus authored cover features dressed by 3D machines also hide their opaque proxy boxes
    const skybridgeHidden = hiddenCityColliderKeys(MAPS.skybridge.props ?? [], MAP_DOCUMENTS.skybridge.blueprint.features);
    expect(skybridgeHidden.has(cityCoverKey({ pos: [-83, 3.9, -8], size: [6, 3.9, 8] }))).toBe(true); // furnace-housing
    expect(skybridgeHidden.has(cityCoverKey({ pos: [-43, 2.9, -12], size: [2.5, 2.9, 20] }))).toBe(true); // press-line-west

    const orbitalHidden = hiddenCityColliderKeys(MAPS.orbital_nexus.props ?? [], MAP_DOCUMENTS.orbital_nexus.blueprint.features);
    expect(orbitalHidden.has(cityCoverKey({ pos: [-43, 0.8, -20], size: [2.25, 0.8, 2.25] }))).toBe(true); // red-cargo-n dressed by cargo_pod
  });

  test("Orbital Nexus preserves mirror-symmetric props across X=0 and Map Studio exposes presets for all three themes", () => {
    const orbitalProps = MAPS.orbital_nexus.props ?? [];
    for (const p of orbitalProps) {
      if (Math.abs(p.x) < 0.01) continue;
      const mirror = orbitalProps.find(
        (q) => q.kind === p.kind && Math.abs(q.x + p.x) < 0.05 && Math.abs(Math.abs(q.z) - Math.abs(p.z)) < 0.05,
      );
      expect(mirror, `missing mirror for ${p.kind} at (${p.x},${p.z})`).toBeDefined();
    }

    const studioKinds = new Set(STUDIO_ASSETS.flatMap((a) => a.props.map((p) => p.kind)));
    for (const kind of [
      ...VERDANT_PROP_KINDS,
      ...ORBITAL_PROP_KINDS,
      "molten_crucible",
      "robotic_arm",
      "cooling_silo",
      "transformer_bank",
      "foundry_hopper",
    ] as const) {
      expect({ kind, inStudio: studioKinds.has(kind) }).toEqual({ kind, inStudio: true });
    }
  });
});
