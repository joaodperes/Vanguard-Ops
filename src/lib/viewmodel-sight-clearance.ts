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
import { WEAPON_VISUALS, buildFirstPersonWeapon, firstPersonPresentationScale } from "./weapon-models";
import { adsClearance } from "./viewmodel-clearance";
import { BASTION_FRONT_BLADE_HEIGHT, BASTION_FRONT_SIGHT_Y } from "./bastion-revolver-rig";
import {
  ADS_CAMERA_DISTANCE, IRON_REFERENCE_FOV, IRON_POST_RISE,
  ironAimLineLocal, ironNdcY, ironPostDepth, tanHalfFov,
} from "./viewmodel-iron-sight";

/** The iron sight is a notch above its mount, exactly as the engine mounts it. */
export const IRON_SIGHT_LIFT = 0.013;
/** How much of the screen centre counts as "the sight picture". */
export const SIGHT_WINDOW_HALF_WIDTH = 0.05;
/** Rear-ward parts beyond this local Z sit in front of the eye and can block it. */
export const SIGHT_WINDOW_REAR_Z = -0.12;
/** Clearance a part must leave under the sight line to stay out of the picture. */
export const MIN_SIGHT_CLEARANCE = 0.02;
/**
 * Depth-aware clearance for firearms.
 *
 * A flat 2 cm rule only protects parts that sit right in front of the eye. A
 * barrel or coil stack half a metre out subtends a much larger angle: 9 mm of
 * clearance at 40 cm is barely 1.3° below the crosshair, which is exactly the
 * "the barrel is in the way" report the Arc Pistol produced. Firearms therefore
 * must also keep the whole body under a narrow cone measured from the eye at
 * the far end of each part, where the angle is tightest.
 *
 * Wonder devices are exempt: they are aimed off their own housing, not down a
 * sight rail, and their emitter orbs *are* the silhouette.
 */
export const SIGHT_CONE_DEGREES = 1.6;
export const SIGHT_CONE_TAN = Math.tan((SIGHT_CONE_DEGREES * Math.PI) / 180);
/** Closest a part can be to the eye before the angular test stops shrinking. */
export const SIGHT_CONE_MIN_DEPTH = 0.08;

/** A sighted firearm: not a wonder device (those are aimed off their own
 *  housing) and not one of the centred-body exceptions. */
export function usesSightCone(weaponId: string): boolean {
  const def = weaponById(weaponId);
  // Launchers are aimed along the tube itself; their screen presence is the
  // design, so they only answer to the near-eye rule.
  if (def.wonder || def.category === "melee" || def.category === "launcher") return false;
  return !CENTRED_BODY_WEAPONS.has(weaponId);
}

/** Extra clearance a part needs under the cone, given how far forward it runs. */
export function coneClearance(part: { minZ: number }): number {
  return SIGHT_CONE_TAN * Math.max(SIGHT_CONE_MIN_DEPTH, -part.minZ);
}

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

/** Height of the sight axis the ADS pose puts on the crosshair.
 *
 * Irons use the shared aim line from viewmodel-iron-sight: the reticle sits
 * *above* the blade instead of being framed by it, which is also the highest
 * local point any body part may reach. A mounted optic keeps its window centre
 * on the reticle — the HUD dot is drawn there, so the housing must agree.
 */
export function sightAxisHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  const def = weaponById(id);
  const receiverHeight = WEAPON_VISUALS[id]?.receiver?.[1] ?? 0.18;
  const clearance = adsClearance(def, sight, receiverHeight);
  if (sight !== "iron") return clearance.sightMountY;
  return ironAimLineLocal({
    tipY: ironBladeTipHeight(id, clearance.sightMountY),
    depth: ironPostDepth(id),
    vmScale: firstPersonPresentationScale(id, def.category),
  });
}

/** Blade tip in weapon-local units: the generic post, or the Bastion rig. */
export function ironBladeTipHeight(id: string, mountY: number): number {
  if (id === "pistol_bastion") return BASTION_FRONT_SIGHT_Y + BASTION_FRONT_BLADE_HEIGHT / 2;
  return mountY + IRON_POST_RISE;
}

/** Horizontal half-angle of the window the sight looks through. */
export const SIGHT_WINDOW_TAN = Math.tan((9.5 * Math.PI) / 180);

/** Body parts that share the sight's line of sight, near the eye or — for
 *  firearms — anywhere inside the narrow cone the sight looks down. */
function sightWindowParts(id: string, coneAllowed: boolean): WeaponBodyPart[] {
  // Iron sights sit on the weapon's own rail, so their window is the near-eye
  // rule alone: nothing can be raised under them and nothing should change for
  // irons. Mounted optics are the pair the riser exists for.
  const cone = coneAllowed && usesSightCone(id);
  return weaponBodyParts(id).filter(part => {
    const nearEye = part.maxZ > SIGHT_WINDOW_REAR_Z &&
      part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH;
    if (nearEye) return true;
    if (!cone || part.maxZ >= 0) return false;
    const half = SIGHT_WINDOW_TAN * Math.max(SIGHT_CONE_MIN_DEPTH, -part.minZ);
    return part.minX < half && part.maxX > -half;
  });
}

/** Clearance this part must leave under the sight line to stay out of the way. */
function requiredClearance(id: string, part: WeaponBodyPart, coneAllowed: boolean): number {
  return coneAllowed && usesSightCone(id)
    ? Math.max(MIN_SIGHT_CLEARANCE, coneClearance(part))
    : MIN_SIGHT_CLEARANCE;
}

/** Parts of the body that would cover the crosshair once the sight is on it. */
export function sightOcclusion(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): SightOcclusion {
  return occlusionAtAxis(id, sightAxisHeight(id, sight), sight !== "iron");
}

/** Occlusion measured against an explicit axis (the ADS pose's real line). */
function occlusionAtAxis(id: string, sightAxisY: number, coneAllowed: boolean): SightOcclusion {
  const blocking = sightWindowParts(id, coneAllowed)
    // A part already sitting entirely above the sight line is a rail or a carry
    // handle: it crowds the top of the screen but never the crosshair itself.
    .filter(part => part.minY < sightAxisY)
    .map(part => ({ name: part.name,
      clearance: sightAxisY - part.maxY - requiredClearance(id, part, coneAllowed) }))
    // Sub-0.1 mm convergence slop: the riser solves *onto* the limit.
    .filter(part => part.clearance < -1e-4)
    .sort((a, b) => a.clearance - b.clearance);
  return { weaponId: id, sightAxisY, blocking };
}

/** Weapons that aim off their own body by design (launcher tubes, tablet-like
 *  wonder devices, a shield band): they are not given a riser, because the body
 *  is the sight line. Kept in step with the test's exception list. */
export const CENTRED_BODY_WEAPONS: ReadonlySet<string> = new Set([
  "launcher_rocket", "launcher_breach",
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
/** Screen-space window a mounted optic needs around the reticle.
 *
 * The local 2 cm rule measures the body in weapon units, which is the wrong
 * yardstick for a launcher: a 3 cm rail 0.5 m from the eye is only 3 cm of body
 * but ~20 px of screen, and it sat exactly across the top of the Breach-2 and
 * Swarm-3 sight pictures. A mounted optic therefore also has to leave a clear
 * band of screen height around the crosshair, so the reticle *fits* inside the
 * window and there is daylight between it and the weapon body. */
export const OPTIC_RETICLE_WINDOW_NDC = 0.045;

/** Riser a mounted optic needs for the body to leave that clear band. */
function screenSpaceRiser(id: string, sight: Parameters<typeof adsClearance>[1]): number {
  const def = weaponById(id);
  const receiverHeight = WEAPON_VISUALS[id]?.receiver?.[1] ?? 0.18;
  const mountY = adsClearance(def, sight, receiverHeight).sightMountY;
  const vmScale = firstPersonPresentationScale(id, def.category);
  const tan = tanHalfFov(IRON_REFERENCE_FOV);
  let riser = 0;
  // Every part of the body that shares the optic's column, at any depth: an
  // optic looks straight through it, so a rail half a metre out counts exactly
  // as much as a receiver hump 8 cm from the eye.
  for (const part of weaponBodyParts(id).filter(part =>
    part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)) {
    const near = ADS_CAMERA_DISTANCE - vmScale * part.maxZ;
    const far = ADS_CAMERA_DISTANCE - vmScale * part.minZ;
    if (!(near > 0.05) || !(far > 0.05)) continue;
    const top = ironNdcY(part.maxY, mountY, vmScale, near);
    const bottom = ironNdcY(part.minY, mountY, vmScale, far);
    // Already entirely above the window (a carry handle over the rail): it
    // crowds the top of the screen, never the crosshair.
    if (bottom >= OPTIC_RETICLE_WINDOW_NDC) continue;
    if (top <= -OPTIC_RETICLE_WINDOW_NDC) continue;
    const needed = (part.maxY - mountY) +
      (OPTIC_RETICLE_WINDOW_NDC * near * tan) / Math.max(1e-4, vmScale);
    riser = Math.max(riser, needed);
  }
  return riser;
}

export function sightRiserHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  // A tube-aimed body IS the iron sight line, so irons keep it centred. A
  // mounted optic is a rail device with a bore of its own: without a riser the
  // launcher tube reaches up into the window the optic just opened, which is
  // what made the Breach-2 and Swarm-3 scopes unreadable.
  if (CENTRED_BODY_WEAPONS.has(id) && sight === "iron") return 0;
  // Irons already sit on the weapon's own rail and are clear by construction;
  // only a mounted optic is lifted, and only it must clear the sight cone.
  const coneAllowed = sight !== "iron";
  const parts = sightWindowParts(id, coneAllowed);
  if (!parts.length) return 0;
  const needed = parts.map(part => ({ part, required: requiredClearance(id, part, coneAllowed) }));
  let axis = sightAxisHeight(id, sight);
  let riser = 0;
  // Raising the axis can bring a previously "above the line" part into the
  // window, so settle the value instead of trusting one pass.
  for (let pass = 0; pass < 4; pass++) {
    let worst = 0;
    for (const { part, required } of needed) {
      if (part.minY >= axis) continue;                 // a rail or carry handle
      const clearance = axis - part.maxY;
      if (clearance < required) worst = Math.max(worst, required - clearance);
    }
    if (worst <= 1e-6) break;
    riser += worst;
    axis += worst;
  }
  // A mounted optic also has to clear the reticle in screen space, which is the
  // rule launchers actually failed (see OPTIC_RETICLE_WINDOW_NDC). Irons clear
  // the reticle through the aim line instead, so they never take this path.
  // Wonder weapons are authored with their own sights (and exempt from the
  // sight cone), so the screen window is a firearm rule only.
  if (sight !== "iron" && !weaponById(id).wonder) riser = Math.max(riser, screenSpaceRiser(id, sight));
  return Math.round(riser * 1e5) / 1e5;
}

/** The sight axis the ADS pose must use: rail mount plus any required riser. */
export function adsSightAxisHeight(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): number {
  return sightAxisHeight(id, sight) + sightRiserHeight(id, sight);
}

/** Parts that still reach the sight picture once the riser is in place. Empty
 *  for every weapon that is meant to be aimed down its own sight. */
export function sightOcclusionWithRiser(id: string, sight: Parameters<typeof adsClearance>[1] = "iron"): SightOcclusion {
  return occlusionAtAxis(id, adsSightAxisHeight(id, sight), sight !== "iron");
}
