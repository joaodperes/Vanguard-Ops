/**
 * Physics proxy meshes must not z-fight with detailed prop meshes.
 *
 * All colliders stay in MapDef.cover for movement, bullets and server parity.
 * This file only identifies the subset whose visual representation already
 * comes from buildMapProps(). Building walls/roof/stairs remain visible through
 * the normal cover renderer.
 */
import type { CoverBox } from "./game-protocol";
import { cityBandstandBoxes, cityBuildingBoxes, cityInteriorFixtures,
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
  // Rails, rungs, brackets and hoops (ladder) and the lattice mast, jib, cab
  // and rope (crane) are modelled in full; a plank/wall proxy on top of them
  // z-fights and fills the open lattice with a solid box.
  "ladder", "crane",
]);

/** Detail meshes take precedence; never remove the actual physics boxes. */
export function hiddenCityColliderKeys(props: readonly MapProp[]): Set<string> {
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
    } else if (prop.kind === "bandstand") {
      // The four decorative columns coincide exactly with pillar colliders.
      hide(cityBandstandBoxes(prop).slice(-4));
    }
  }
  // Interior furniture, bandstand columns and fully modelled solid props apply
  // to every biome: Dustwater's diner/library/workshop use the same building
  // grammar as Afterlight and used to draw stone proxies over their fixtures.
  for (const key of hiddenDetailedPropColliderKeys(props)) hidden.add(key);
  return hidden;
}

/** Props (any biome) whose own model is the visual for their collider. */
export function hiddenDetailedPropColliderKeys(props: readonly MapProp[]): Set<string> {
  const hidden = new Set<string>();
  for (const prop of props) {
    if (!FULLY_MODELLED_PROP_KINDS.has(prop.kind)) continue;
    for (const box of propColliders([prop], [])) hidden.add(cityCoverKey(box));
  }
  return hidden;
}
