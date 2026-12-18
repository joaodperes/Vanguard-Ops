/** How much the gun model itself moves when a shot goes off.
 *
 * Camera recoil is a gameplay contract: it is what the player has to fight with
 * the reticle. The viewmodel, on the other hand, exists to show that the weapon
 * fired, and close-quarter automatics fire so often that a big model kick turns
 * into permanent vertical shake that obscures the target.
 *
 * So the model kick is deliberately smaller for the high rate-of-fire families
 * (PDW, SMG, assault rifle, LMG) and is capped much lower, while recoil on the
 * camera is untouched. Everything here is deterministic and frame-rate safe.
 */
export type ViewmodelFamily = "pdw" | "smg" | "assault" | "lmg" | string;

/** Families that spray: their model kick is damped and capped hard. */
const SPRAY_FAMILIES = new Set(["pdw", "smg", "assault", "lmg"]);
const SPRAY_KICK_SCALE = 0.45;
const SPRAY_TRAVEL_SCALE = 0.6;
/** Peak model pitch (radians) the kick may accumulate to. */
export const VIEWMODEL_PITCH_CAP_SPRAY = 0.075;
export const VIEWMODEL_PITCH_CAP = 0.13;
/** Peak rearward travel (viewmodel units). */
export const VIEWMODEL_TRAVEL_CAP_SPRAY = 0.075;
export const VIEWMODEL_TRAVEL_CAP = 0.115;
/** Kick decays with this time constant; independent of frame rate. */
const KICK_HALF_LIFE_S = 0.075;

export function isSprayFamily(category: ViewmodelFamily): boolean {
  return SPRAY_FAMILIES.has(category);
}

/** Model motion added by one shot. `recoil` is the weapon's recoil stat. */
export function viewmodelKickPerShot(
  category: ViewmodelFamily,
  recoil: number,
  perkMultiplier = 1,
): { pitch: number; travel: number; pitchCap: number; travelCap: number } {
  const spray = isSprayFamily(category);
  const weight = Math.max(1, Math.min(1.7, (Number.isFinite(recoil) ? recoil : 0) / 1.65 +
    (category === "lmg" ? 0.25 : 0)));
  const perk = Number.isFinite(perkMultiplier) ? Math.max(0.1, perkMultiplier) : 1;
  return {
    pitch: 0.05 * weight * perk * (spray ? SPRAY_KICK_SCALE : 1),
    travel: 0.04 * weight * perk * (spray ? SPRAY_TRAVEL_SCALE : 1),
    pitchCap: spray ? VIEWMODEL_PITCH_CAP_SPRAY : VIEWMODEL_PITCH_CAP,
    travelCap: spray ? VIEWMODEL_TRAVEL_CAP_SPRAY : VIEWMODEL_TRAVEL_CAP,
  };
}

/** Frame-rate independent decay of an accumulated kick value. */
export function decayViewmodelKick(value: number, dtSeconds: number): number {
  const dt = Number.isFinite(dtSeconds) ? Math.max(0, Math.min(0.25, dtSeconds)) : 0;
  return value * Math.pow(0.5, dt / KICK_HALF_LIFE_S);
}
