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
    .filter(part => part.clearance < MIN_SIGHT_CLEARANCE)
    .sort((a, b) => a.clearance - b.clearance);
  return { weaponId: id, sightAxisY, blocking };
}
