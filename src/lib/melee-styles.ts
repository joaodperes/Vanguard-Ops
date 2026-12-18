/** One animation/timer per equipped melee weapon; used by slot 3 and quick F.
 *
 *  Three tracks live here, all keyed off the weapon id:
 *
 *  - the hold (idle) pose, so a knife is carried as a knife and a sledge is
 *    carried in two fists, instead of every melee weapon sharing one upright
 *    "blade over the fist" grip;
 *  - the swing pose, whose shape is what the player actually judges the weapon
 *    by — a knife has to thrust, a sledge has to charge and then crash;
 *  - whether the weapon needs a second hand on the haft, and whether its visual
 *    swing needs a shorter frame than the fire-rate cooldown implies.
 */

export type MeleeStyle = "stab" | "vertical" | "horizontal" | "slam" | "throw";

export function meleeStyle(weaponId: string): MeleeStyle {
  if (weaponId === "baton") return "throw";
  if (weaponId === "knife_tactical" || weaponId === "shiv") return "stab";
  if (weaponId === "axe" || weaponId === "orbital_reaper") return "horizontal";
  if (weaponId === "hammer") return "slam";
  return "vertical"; // machete, baton
}

export interface MeleePose {
  pitch: number; yaw: number; roll: number;
  x: number; y: number; z: number;
}

const REST: MeleePose = { pitch: 0, yaw: 0, roll: 0, x: 0, y: 0, z: 0 };
/** Every melee weapon used to be pitched by this much: the forward-pointing
 *  blade ends up standing over the fist. It stays the default (machete, axe,
 *  reaper, seismic lance) but a knife is now carried pointed forward. */
export const MELEE_UPRIGHT_PITCH = Math.PI / 2.9;

/** Base (idle) hold. Applied before the swing pose, so these are offsets. */
export function meleeHoldPose(weaponId: string): MeleePose {
  switch (meleeStyle(weaponId)) {
    case "stab":
      // A fighting knife is carried with the point forward and the flat turned
      // toward the eye: the old upright grip meant a "stab" travelled upward
      // along a vertical blade and read as a cleaver chop.
      return { pitch: .86, yaw: -.26, roll: .42, x: -.07, y: -.01, z: .06 };
    case "slam":
      // A sledge is carried out in front, haft across both fists — not upright
      // over the shoulder, which puts the head off the top of the screen for a
      // weapon this long.
      //
      // The haft leans to the player's LEFT so the head and the support fist
      // sit out over the empty side of the frame. It used to lean the other way
      // (a negative roll), which folded the support arm back across the body:
      // from the player's own camera the left glove read as growing straight out
      // of the chest instead of reaching across the haft.
      return { pitch: .58, yaw: .09, roll: .13, x: -.16, y: -.10, z: .04 };
    default:
      return { pitch: MELEE_UPRIGHT_PITCH, yaw: 0, roll: 0, x: 0, y: 0, z: 0 };
  }
}

/** Heavy melee is held in both hands; the viewmodel adds a support fist.
 *  Only the weapons whose haft passes the second fist's position: the seismic
 *  lance is authored lower and would leave that hand hanging in the air. */
export function meleeUsesTwoHands(weaponId: string): boolean {
  return weaponId === "hammer" || weaponId === "axe";
}

/** Visual swing length. The hammer's fire-rate cooldown is ~1.4 s; drawing a
 *  symmetric sine over that long made it a slow even sweep, so its wind-up and
 *  crash are compressed into a shorter frame instead. */
export function meleeSwingMs(weaponId: string, baseSwingMs: number): number {
  if (weaponId === "hammer") return Math.min(baseSwingMs, 640);
  return baseSwingMs;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Hammer swing shape: charge, crash, settle.
 *
 *  Returns a signed drive value — negative while the head is being raised behind
 *  the shoulder, positive once it has been driven down (1 = bottomed out).
 *  `SLAM_CHARGE_END`/`SLAM_CRASH_END` bracket the fast part: the crash occupies
 *  one seventh of the swing, which is what makes it read as weight rather than
 *  as a slow top-down sweep. */
export const SLAM_CHARGE_END = .46;
export const SLAM_CRASH_END = .66;
const SLAM_RAISE = -.42;
export function meleeSlamDrive(progress: number): number {
  const p = clamp01(progress);
  if (p <= SLAM_CHARGE_END) {
    // Lift, decelerating into the hold at the top: the weapon is being wound up.
    return SLAM_RAISE * Math.sin((p / SLAM_CHARGE_END) * Math.PI / 2);
  }
  if (p <= SLAM_CRASH_END) {
    // Nothing, nothing, everything: a cubic ramp inside the crash window.
    const t = (p - SLAM_CHARGE_END) / (SLAM_CRASH_END - SLAM_CHARGE_END);
    return SLAM_RAISE + (1 - SLAM_RAISE) * t * t * t;
  }
  // Bottomed out, then hauled back up with the same weight.
  const t = (p - SLAM_CRASH_END) / (1 - SLAM_CRASH_END);
  return 1 - t * t * (3 - 2 * t);
}

export function meleeSwingPose(weaponId: string, progress: number): MeleePose {
  const p = Math.max(0, Math.min(1, progress));
  const peak = Math.sin(p * Math.PI);
  switch (meleeStyle(weaponId)) {
    case "throw":
      return { pitch: -.65 * peak, yaw: .1 * peak, roll: -.25 * peak, x: .03 * peak, y: -.12 * peak, z: -.5 * peak };
    case "stab": {
      // A thrust: the point leaves the fist fast, held out, then drawn back.
      const out = p < .24 ? easeOutCubic(p / .24) : p < .40 ? 1 : 1 - easeOutCubic((p - .40) / .60);
      return {
        // Level the blade into the target as it extends (the hold carries it
        // pitched up), and roll the edge down behind the point.
        pitch: -.55 * out, yaw: -.05 * out, roll: -.08 * out,
        x: -.02 * out, y: .02 * out, z: -.52 * out,
      };
    }
    case "horizontal":
      return { pitch: -.42 * peak, yaw: -.52 * peak, roll: .53 * peak, x: -.13 * peak, y: -.06 * peak, z: -.21 * peak };
    case "slam": {
      const drive = meleeSlamDrive(p);
      const raised = Math.max(0, -drive) / Math.max(.0001, -SLAM_RAISE);
      const crashed = Math.max(0, drive);
      return {
        pitch: -1.00 * drive,
        // A little tremble at the top of the charge, then straight down the
        // middle: both hands keep the head on the centre line.
        yaw: .04 * crashed,
        roll: -.09 * drive + .035 * raised * Math.sin(p * 140),
        x: 0,
        y: .12 * raised - .01 * crashed,
        z: .10 * raised - .30 * crashed,
      };
    }
    case "vertical":
      return { pitch: -1.3 * peak, yaw: .16 * peak, roll: -.12 * peak, x: 0, y: -.12 * peak, z: -.16 * peak };
    default:
      return { ...REST };
  }
}
