/**
 * Physics proxy meshes must not z-fight with detailed prop meshes.
 *
 * All colliders stay in MapDef.cover for movement, bullets and server parity.
 * This file only identifies the subset whose visual representation already
 * comes from buildMapProps(). Building walls/roof/stairs remain visible through
 * the normal cover renderer.
 */
import type { CoverBox } from "./game-protocol";
import { cityBandstandBoxes, cityBuildingBoxes, cityChurchTowerBoxes, cityInteriorFixtures,
  propColliders, type MapProp } from "./map-visuals";

/** Stable at authored/map-physics precision, including rotated fixtures. */
export function cityCoverKey(box: Pick<CoverBox, "pos" | "size">): string {
  return [...box.pos, ...box.size].map(n => n.toFixed(4)).join(":");
}

/** Prop kinds whose detailed model fully represents their collision body.
 * Drawing the textured proxy as well produced coplanar faces: the flickering
 * Breakwater containers were the proxy and the painted box fighting for the
 * same pixels, long after the corrugation ribs had been removed. */
const FULLY_MODELLED_PROP_KINDS: ReadonlySet<string> = new Set([
  "bench", "shop", "container", "boat", "dock", "terminal", "sarcophagus",
  "ruin", "temple", "tree", "rock", "cargo_pallet",
  "ancient_statue", "stone_obelisk", "brazier_pedestal", "stone_arch", "carved_stela", "vine_column",
  "cryo_pod", "holo_table", "reactor_pylon", "cargo_pod", "airlock_portal", "shield_emitter", "sensor_array",
  "molten_crucible", "robotic_arm", "cooling_silo", "transformer_bank", "foundry_hopper",
  "rail_signal", "snow_shed", "freight_car", "ice_block", "plow_blade", "buffer_stop", "signal_gantry",
  "cell_block", "vault_door", "cctv_mast", "server_blade", "evidence_shelf", "decon_shower", "pipe_collar",
  "turbine_housing", "penstock", "draft_tube", "spillway_gate", "switchgear", "maintenance_crane", "flood_siren",
  "furnace", "conveyor", "hydraulic_press", "vent_stack", "storage_rack", "generator", "steel_coil",
  // Rails, rungs, brackets and hoops (ladder) and the lattice mast, jib, cab
  // and rope (crane) are modelled in full; a plank/wall proxy on top of them
  // z-fights and fills the open lattice with a solid box.
  "ladder", "crane",
]);

/** Detail meshes take precedence; never remove the actual physics boxes. */
export function hiddenCityColliderKeys(
  props: readonly MapProp[],
  authoredFeatures: readonly import("./map-blueprints").MapFeature[] = [],
): Set<string> {
  const hidden = new Set<string>();
  const hide = (boxes: readonly CoverBox[]) => {
    for (const box of boxes) hidden.add(cityCoverKey(box));
  };

  for (const prop of props) {
    if (prop.kind === "building") {
      const turn = (((prop.turns ?? 0) % 4) + 4) % 4;
      const w = turn % 2 ? prop.d ?? 20 : prop.w ?? 20;
      const d = turn % 2 ? prop.w ?? 20 : prop.d ?? 20;
      const fixtureCount = cityInteriorFixtures({ ...prop, w, d }).length;
      // cityBuildingBoxes appends furniture + partition AABBs after the
      // architectural walls, roofs and real staircase treads.
      if (fixtureCount) hide(cityBuildingBoxes(prop).slice(-fixtureCount));
      if (prop.use === "church") hide(cityChurchTowerBoxes(prop));
    } else if (prop.kind === "bandstand") {
      // The four decorative columns coincide exactly with pillar colliders.
      hide(cityBandstandBoxes(prop).slice(-4));
    }
  }
  // Interior furniture, bandstand columns and fully modelled solid props apply
  // to every biome: Dustwater's diner/library/workshop use the same building
  // grammar as Afterlight and used to draw stone proxies over their fixtures.
  for (const key of hiddenDetailedPropColliderKeys(props, authoredFeatures)) hidden.add(key);
  return hidden;
}

/** Props (any biome) whose own model is the visual for their collider. */
export function hiddenDetailedPropColliderKeys(
  props: readonly MapProp[],
  authoredFeatures: readonly import("./map-blueprints").MapFeature[] = [],
): Set<string> {
  const hidden = new Set<string>();
  for (const prop of props) {
    if (!FULLY_MODELLED_PROP_KINDS.has(prop.kind)) continue;
    for (const box of propColliders([prop], [], authoredFeatures)) hidden.add(cityCoverKey(box));
    // Also hide any blueprint cover box whose volume is dressed directly by a
    // full-scale 3D machine/cargo/shield/pallet prop so the textured proxy box
    // never z-fights with or swallows the detailed 3D machine inside it.
    if (
      prop.kind === "furnace" ||
      prop.kind === "conveyor" ||
      prop.kind === "hydraulic_press" ||
      prop.kind === "vent_stack" ||
      prop.kind === "storage_rack" ||
      prop.kind === "generator" ||
      prop.kind === "steel_coil" ||
      prop.kind === "cargo_pallet" ||
      prop.kind === "cargo_pod" ||
      prop.kind === "shield_emitter" ||
      prop.kind === "freight_car" ||
      prop.kind === "switchgear" ||
      prop.kind === "server_blade" ||
      prop.kind === "turbine_housing"
    ) {
      for (const f of authoredFeatures) {
        if (
          f.kind === "cover" &&
          Math.abs(f.x - prop.x) < 0.25 &&
          Math.abs(f.z - prop.z) < 0.25 &&
          Math.abs((f.y ?? 0) - (prop.y ?? 0)) < 0.25 &&
          Math.abs(f.w - (prop.w ?? f.w)) < 0.6 &&
          Math.abs(f.d - (prop.d ?? f.d)) < 0.6
        ) {
          hidden.add(cityCoverKey({ pos: [f.x, (f.y ?? 0) + f.h / 2, f.z], size: [f.w / 2, f.h / 2, f.d / 2] }));
        }
      }
    }
  }
  return hidden;
}
