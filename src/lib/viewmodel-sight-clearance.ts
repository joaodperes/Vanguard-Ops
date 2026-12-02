/** Does the weapon body itself block the sight picture while aiming down sights?
 *
 * When a first-person weapon is aimed, the whole rigid model is raised until its
 * mechanical sight sits on the camera's centre ray. Anything else on the model
 * that also reaches that height — a bullpup butt, a rear receiver hump, a tall
 * magazine well — then sits in the middle of the screen and hides the target
 * even though the reticle is clear.
 *
 * This module measures that directly from the geometry the viewmodel is built
 * from, so a new weapon (or a reshaped one) cannot quietly re-introduce the
 * problem. It only does geometry maths: no renderer, no textures.
 */
import * as THREE from "three";
import { weaponById } from "./game-data";
import { WEAPON_VISUALS, buildFirstPersonWeapon } from "./weapon-models";
import { adsClearance } from "./viewmodel-clearance";

/** The iron sight is a notch above its mount, exactly as the engine mounts it. */
export const IRON_SIGHT_LIFT = 0.013;
/** How much of the screen centre counts as "the sight picture". */
export const SIGHT_WINDOW_HALF_WIDTH = 0.05;
/** Rear-ward parts beyond this local Z sit in front of the eye and can block it. */
export const SIGHT_WINDOW_REAR_Z = -0.12;
/** Clearance a part must leave under the sight line to stay out of the picture. */
export const MIN_SIGHT_CLEARANCE = 0.02;

export interface WeaponBodyPart {
  name: string;
  /** Weapon-local extents, before the viewmodel is raised to sight height. */
  maxY: number;
  minY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SightOcclusion {
  weaponId: string;
  /** Weapon-local height of the sight centre the engine aligns to the crosshair. */
  sightAxisY: number;
  /** Parts that reach into the sight picture, worst first. */
  blocking: { name: string; clearance: number }[];
}

const matrices = new WeakMap<THREE.Object3D, THREE.Matrix4>();

/** Every solid piece of the first-person weapon, in weapon-local space. */
export function weaponBodyParts(id: string): WeaponBodyPart[] {
  const material = new THREE.MeshBasicMaterial();
  const parts: WeaponBodyPart[] = [];
  buildFirstPersonWeapon(id, material, material, (mesh, x, y, z) => {
    const box = new THREE.Box3();
    const geometry = (mesh as THREE.Mesh).geometry;
    if (!geometry) return;
    geometry.computeBoundingBox();
    mesh.updateMatrix();
    const local = mesh.matrix.clone();
    local.premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
    matrices.set(mesh, local);
    box.copy(geometry.boundingBox!).applyMatrix4(local);
    parts.push({
      name: mesh.name || geometry.type,
      maxY: box.max.y, minY: box.min.y,
      minX: box.min.x, maxX: box.max.x,
      minZ: box.min.z, maxZ: box.max.z,
    });
  });
  return parts;
}

/** Height of the sight centre the ADS pose puts on the crosshair. */
export function sightAxisHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  const def = weaponById(id);
  const receiverHeight = WEAPON_VISUALS[id]?.receiver?.[1] ?? 0.18;
  const clearance = adsClearance(def, sight, receiverHeight);
  return clearance.sightMountY + (sight === "iron" ? IRON_SIGHT_LIFT : 0);
}

/** Parts of the body that would cover the crosshair once the sight is on it. */
export function sightOcclusion(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): SightOcclusion {
  const sightAxisY = sightAxisHeight(id, sight);
  const blocking = weaponBodyParts(id)
    // A part only blocks the picture if it is both near the eye and inside the
    // narrow column of screen the sight looks through.
    .filter(part => part.maxZ > SIGHT_WINDOW_REAR_Z &&
      part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
    // A part already sitting entirely above the sight line is a rail or a carry
    // handle: it crowds the top of the screen but never the crosshair itself.
    .filter(part => part.minY < sightAxisY)
    .map(part => ({ name: part.name, clearance: sightAxisY - part.maxY }))
    // The riser converges *onto* MIN_SIGHT_CLEARANCE, so this comparison needs
    // an epsilon: a body part sitting exactly at the limit is clear.
    .filter(part => part.clearance < MIN_SIGHT_CLEARANCE - 1e-6)
    .sort((a, b) => a.clearance - b.clearance);
  return { weaponId: id, sightAxisY, blocking };
}

/** Weapons that aim off their own body by design (launcher tubes, tablet-like
 *  wonder devices, a shield band): they are not given a riser, because the body
 *  is the sight line. Kept in step with the test's exception list. */
export const CENTRED_BODY_WEAPONS: ReadonlySet<string> = new Set([
  "launcher_rocket", "launcher_breach", "launcher_swarm",
  "wonder_hellfire", "wonder_singularity",
  "wonder_chrono", "wonder_phantom", "wonder_juggernaut",
  "pistol_bastion",
]);

/**
 * How far the optic must be lifted off its rail so the weapon body cannot reach
 * into the sight picture.
 *
 * A rigid model cannot be both aligned to the eye *and* lowered out of the way,
 * so the fix belongs to the mount: raise the sight axis until the tallest part
 * inside the sight window clears it by `MIN_SIGHT_CLEARANCE`. The engine feeds
 * this into both the optic's own placement and the ADS alignment, which moves
 * the whole weapon down by the same amount — exactly what a real riser does.
 * Iron sights need zero on every weapon, so nothing changes for them.
 */
export function sightRiserHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  if (CENTRED_BODY_WEAPONS.has(id)) return 0;
  const parts = weaponBodyParts(id).filter(part =>
    part.maxZ > SIGHT_WINDOW_REAR_Z &&
    part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH);
  if (!parts.length) return 0;
  let axis = sightAxisHeight(id, sight);
  let riser = 0;
  // Raising the axis can bring a previously "above the line" part into the
  // window, so settle the value instead of trusting one pass.
  for (let pass = 0; pass < 4; pass++) {
    let worst = 0;
    for (const part of parts) {
      if (part.minY >= axis) continue;                 // a rail or carry handle
      const clearance = axis - part.maxY;
      if (clearance < MIN_SIGHT_CLEARANCE) worst = Math.max(worst, MIN_SIGHT_CLEARANCE - clearance);
    }
    if (worst <= 1e-6) break;
    riser += worst;
    axis += worst;
  }
  return Math.round(riser * 1e5) / 1e5;
}

/** The sight axis the ADS pose must use: rail mount plus any required riser. */
export function adsSightAxisHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  return sightAxisHeight(id, sight) + sightRiserHeight(id, sight);
}

/** Parts that still reach the sight picture once the riser is in place. Empty
 *  for every weapon that is meant to be aimed down its own sight. */
export function sightOcclusionWithRiser(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): SightOcclusion {
  if (CENTRED_BODY_WEAPONS.has(id)) return sightOcclusion(id, sight);
  const sightAxisY = adsSightAxisHeight(id, sight);
  const blocking = weaponBodyParts(id)
    .filter(part => part.maxZ > SIGHT_WINDOW_REAR_Z &&
      part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
    .filter(part => part.minY < sightAxisY)
    .map(part => ({ name: part.name, clearance: sightAxisY - part.maxY }))
    // The riser converges *onto* MIN_SIGHT_CLEARANCE, so this comparison needs
    // an epsilon: a body part sitting exactly at the limit is clear.
    .filter(part => part.clearance < MIN_SIGHT_CLEARANCE - 1e-6)
    .sort((a, b) => a.clearance - b.clearance);
  return { weaponId: id, sightAxisY, blocking };
}
