/** Where the iron-sight hardware is allowed to sit while aiming.
 *
 * Reported: "the middle bar in the iron sight covers the entire crosshair. It
 * should be smaller and end below the crosshair."
 *
 * The Wasp PDW is the worst case of a general fault. Its receiver is the
 * shortest in the catalog, so the blade sits ~25 cm from the eye: a blade that
 * is 12 × 38 mm in the model is roughly 5 × 30 px on screen, i.e. taller than
 * the crosshair itself. Every iron-sighted weapon had the same shape of problem,
 * because the ADS pose aligned the *notch* with the reticle — exactly the
 * height the blade tip occupies — so the reticle always sat inside the sight.
 *
 * The rule is therefore screen-space and shared, never a Wasp special case:
 *
 *   at full ADS the machined iron hardware ends *below* the reticle.
 *
 * It is expressed as an aim line: instead of putting the notch (`mount +
 * IRON_SIGHT_LIFT` in the old pose) on the reticle, the engine puts
 * `ironAimLineLocal()` there — the blade tip plus enough of a gap that the tip
 * projects `IRON_SIGHT_RETICLE_CLEARANCE` of screen height under the reticle.
 * Because the whole rigid model is moved, the notch and the receiver drop by the
 * same amount, so the picture reads as "sights below the crosshair" rather than
 * as a longer blade.
 *
 * Reflex optics are untouched: their reticle *is* the ring's centre, so the
 * window stays centred on the crosshair. Magnified optics draw a HUD overlay and
 * hide the viewmodel entirely, so they have nothing to clear.
 */
import * as THREE from "three";
import { weaponById } from "./game-data";
import { buildFirstPersonWeapon, firstPersonPresentationScale } from "./weapon-models";

/** Vertical FOV the sight picture is authored against (the engine's default). */
export const IRON_REFERENCE_FOV = 75;
/** Depth of the non-magnified ADS pose: the weapon's own origin sits here. */
export const ADS_CAMERA_DISTANCE = 0.43;
/** How far below the reticle the hardware ends, in NDC (≈13 px of a 720 px view). */
export const IRON_SIGHT_RETICLE_CLEARANCE = 0.035;

/** Generic receiver-notch hardware, in weapon-local units.
 *
 * The blade is deliberately smaller than the old 12 × 38 × 23 mm part: it is
 * short enough that its own height no longer spans the reticle, and narrow
 * enough to read as a front post instead of a grey bar.
 */
export const IRON_POST_WIDTH = 0.009;
export const IRON_POST_HEIGHT = 0.030;
export const IRON_POST_DEPTH = 0.020;
/** Blade tip, measured up from the sight mount plane. */
export const IRON_POST_RISE = 0.004;
/** The blade sits this far ahead of the muzzle, as before. */
export const IRON_POST_Z = 0.08;

/** Rear notch: two low ears and a bridge, all inside the sight window edges. */
export const IRON_EAR_WIDTH = 0.013;
export const IRON_EAR_HEIGHT = 0.030;
export const IRON_EAR_DEPTH = 0.024;
export const IRON_EAR_X = 0.029;
/** Ear centre: low enough that the notch's wings also end under the reticle. */
export const IRON_EAR_Y = 0.002;
export const IRON_BRIDGE_WIDTH = 0.045;
export const IRON_BRIDGE_HEIGHT = 0.005;
export const IRON_BRIDGE_DEPTH = 0.040;
export const IRON_BRIDGE_Y = -0.009;

const muzzleZCache = new Map<string, number>();

/** Camera-local -Z of a weapon's muzzle, straight from the model builder. */
export function firstPersonMuzzleZ(id: string): number {
  const cached = muzzleZCache.get(id);
  if (cached !== undefined) return cached;
  const material = new THREE.MeshBasicMaterial();
  const muzzleZ = buildFirstPersonWeapon(id, material, material, () => {});
  muzzleZCache.set(id, muzzleZ);
  return muzzleZ;
}

/** Depth (metres in front of the eye) of the blade at full ADS. */
export function ironPostDepth(id: string, vmScale?: number): number {
  const scale = vmScale ?? firstPersonPresentationScale(id, weaponById(id).category);
  // Signed: a local +Z is towards the eye, so the depth shrinks with it.
  return ADS_CAMERA_DISTANCE - scale * (firstPersonMuzzleZ(id) + IRON_POST_Z);
}

export function tanHalfFov(fov: number): number {
  return Math.tan((Math.max(1, fov) * Math.PI) / 360);
}

export interface IronAimLineOptions {
  /** Blade tip in weapon-local units (mount plane + rise, or the rig's own). */
  tipY: number;
  /** Blade depth in front of the eye. */
  depth: number;
  /** Presentation scale of the viewmodel, so local units match camera metres. */
  vmScale: number;
  /** Camera vertical FOV in degrees. */
  fov?: number;
  clearance?: number;
}

/** The weapon-local height the ADS pose must align with the crosshair centre.
 *
 * A local height `y` projects to `vmScale * (y - aim) / (depth * tan(fov/2))`;
 * requiring the blade tip to land `clearance` below the centre gives this line.
 */
export function ironAimLineLocal(options: IronAimLineOptions): number {
  const { tipY, depth, vmScale } = options;
  const tan = tanHalfFov(options.fov ?? IRON_REFERENCE_FOV);
  const clearance = options.clearance ?? IRON_SIGHT_RETICLE_CLEARANCE;
  const safeScale = Math.max(1e-4, vmScale);
  return tipY + (clearance * Math.max(0, depth) * tan) / safeScale;
}

/** Vertical NDC (0 = reticle centre, 1 = top of the view) of a local height. */
export function ironNdcY(
  localY: number,
  aimLine: number,
  vmScale: number,
  depth: number,
  fov = IRON_REFERENCE_FOV,
): number {
  const projection = Math.max(1e-6, depth * tanHalfFov(fov));
  return (vmScale * (localY - aimLine)) / projection;
}
