import { PLAYER_HEIGHT, PLAYER_RADIUS, rayCapsule, type Vec3 } from "./game-protocol";
import type { WeaponStats } from "./game-data";
import { shotgunConeRadians } from "./shotgun-pattern";

/**
 * Phase Tracker — Mauler CS focus-fire magazine.
 *
 * The optic draws the buckshot pattern as real rays. Holding the sights spools
 * the tracker up, and while it holds a body under the reticle every pellet is
 * pulled onto that body's centre of mass. At full charge the whole eight-pellet
 * load lands on one point, which is what turns the Mauler into a shotgun that
 * can delete a full-health target from outside arm's reach — paid for with
 * 1.2 s of standing still and a visible tell for everyone watching.
 *
 * Two properties matter for fairness and for the projected rays to be honest:
 *
 *  1. The pattern is deterministic. While the tracker is fitted the pellets use
 *     a golden-angle spiral inside the same cone the random pattern draws from,
 *     so the client and the server compute identical pellet rays. A ray the
 *     player sees is a ray that will be fired.
 *  2. The charge is *sight* time, not target-lock time. The server derives it
 *     from its own `adsStartedAt`, so no client claim is trusted and latency
 *     cannot shift the pellet geometry between the prediction and the shot.
 */

export const PHASE_TRACKER_ATTACHMENT_ID = "mag_phase_tracker";
/** The Tracker is cut for the Mauler CS only; other shotguns keep their cones. */
export const PHASE_TRACKER_WEAPON_ID = "shotgun_combat";
/** Sight time needed for a full pull-in. Tuned by feel, not by the catalog. */
export const PHASE_TRACKER_FOCUS_MS = 1200;
/** Centre of mass the pellets are pulled onto, as a fraction of body height.
 *  Upper chest: still below the head, so headshots stay a choice, not a gift. */
export const PHASE_TRACKER_AIM_FRACTION = 0.55;
export const PHASE_TRACKER_AIM_HEIGHT = PLAYER_HEIGHT * PHASE_TRACKER_AIM_FRACTION;
/** Golden angle keeps consecutive pellets from lining up on the same spoke. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function phaseTrackerEquipped(weaponId: string, magazine?: string | null): boolean {
  return weaponId === PHASE_TRACKER_WEAPON_ID && magazine === PHASE_TRACKER_ATTACHMENT_ID;
}

/**
 * 0..1 charge for time spent in the sights. Linear on purpose: the HUD meter
 * reads as the literal timer the description promises, and `shotgunAds` in both
 * firing paths already requires the sights to be up.
 */
export function phaseTrackerFocus(
  aiming: boolean,
  adsStartedAt: number,
  now: number,
  focusMs = PHASE_TRACKER_FOCUS_MS,
): number {
  if (!aiming || !Number.isFinite(adsStartedAt) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.min(1, (now - adsStartedAt) / Math.max(1, focusMs)));
}

/**
 * Blend weight for the pull-in. Eased so the first half charges the meter while
 * the pattern is still wide, and the last few tenths of a second do the actual
 * closing. Monotonic, 0 -> 0 and 1 -> 1, so the full charge stays a full lock.
 */
export function phaseTrackerConvergence(focus: number): number {
  const f = Math.max(0, Math.min(1, Number.isFinite(focus) ? focus : 0));
  return f * f * (3 - 2 * f);
}

export interface PhaseTrackerTarget {
  id: string;
  /** Centre of mass the pellets aim at. */
  point: Vec3;
  /** Distance along the aim ray to the body's capsule. */
  distance: number;
}

/**
 * Nearest body the aim ray actually meets. Cover is deliberately not part of
 * this test: the shot ray still resolves against cover, and the projected rays
 * are drawn to their real stopping point, so a target behind a wall simply
 * produces rays that end on that wall.
 */
export function phaseTrackerTarget(
  origin: Vec3,
  dir: Vec3,
  range: number,
  bodies: readonly { id: string; pos: Vec3; alive?: boolean }[],
): PhaseTrackerTarget | null {
  let best: PhaseTrackerTarget | null = null;
  for (const body of bodies) {
    if (body.alive === false) continue;
    const center: Vec3 = [body.pos[0], body.pos[1] + PLAYER_HEIGHT / 2, body.pos[2]];
    const hit = rayCapsule(origin, dir, center, PLAYER_RADIUS, PLAYER_HEIGHT);
    if (!hit || hit.t < 0 || hit.t > range) continue;
    if (best && hit.t >= best.distance) continue;
    best = {
      id: body.id,
      point: [body.pos[0], body.pos[1] + PHASE_TRACKER_AIM_HEIGHT, body.pos[2]],
      distance: hit.t,
    };
  }
  return best;
}

const normalize = (v: Vec3): Vec3 => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};

/**
 * Deterministic buckshot pattern. Pellet zero rides the reticle (the contract
 * `shotgunPelletDirection` already keeps), the rest fill a golden-angle spiral
 * out to the edge of the same cone the random pattern uses.
 */
export function phaseTrackerSpreadDirections(
  aimDir: Vec3,
  stats: Pick<WeaponStats, "spread" | "adsSpread">,
  aiming: boolean,
  count: number,
): Vec3[] {
  const forward = normalize(aimDir);
  const upReference: Vec3 = Math.abs(forward[1]) < 0.98 ? [0, 1, 0] : [1, 0, 0];
  const right = normalize([
    upReference[1] * forward[2] - upReference[2] * forward[1],
    upReference[2] * forward[0] - upReference[0] * forward[2],
    upReference[0] * forward[1] - upReference[1] * forward[0],
  ]);
  const up: Vec3 = [
    forward[1] * right[2] - forward[2] * right[1],
    forward[2] * right[0] - forward[0] * right[2],
    forward[0] * right[1] - forward[1] * right[0],
  ];
  const cone = Math.tan(shotgunConeRadians(stats, aiming));
  const pellets = Math.max(1, Math.floor(count));
  const dirs: Vec3[] = [];
  for (let i = 0; i < pellets; i++) {
    if (i === 0) {
      dirs.push(forward);
      continue;
    }
    // sqrt() spreads the pellets by area rather than by radius, so the outer
    // ring is not starved; the first non-centre pellet still sits close in.
    const ring = Math.sqrt(i / (pellets - 1));
    const angle = i * GOLDEN_ANGLE;
    const x = Math.cos(angle) * cone * ring;
    const y = Math.sin(angle) * cone * ring;
    dirs.push(normalize([
      forward[0] + right[0] * x + up[0] * y,
      forward[1] + right[1] * x + up[1] * y,
      forward[2] + right[2] * x + up[2] * y,
    ]));
  }
  return dirs;
}

/**
 * Pull every pellet's impact point toward the target's centre of mass. Each
 * pellet is re-aimed at the target's own distance, so the pattern closes as a
 * cone instead of collapsing in front of the muzzle. At convergence 1 every ray
 * is the same ray.
 */
export function phaseTrackerConverge(
  origin: Vec3,
  dirs: readonly Vec3[],
  target: Vec3 | null,
  convergence: number,
): Vec3[] {
  if (!target || !Number.isFinite(convergence) || convergence <= 0) return [...dirs];
  const c = Math.max(0, Math.min(1, convergence));
  const reach = Math.max(1e-3, Math.hypot(
    target[0] - origin[0], target[1] - origin[1], target[2] - origin[2],
  ));
  return dirs.map((dir) => {
    const end: Vec3 = [origin[0] + dir[0] * reach, origin[1] + dir[1] * reach, origin[2] + dir[2] * reach];
    return normalize([
      end[0] + (target[0] - end[0]) * c - origin[0],
      end[1] + (target[1] - end[1]) * c - origin[1],
      end[2] + (target[2] - end[2]) * c - origin[2],
    ]);
  });
}

export interface PhaseTrackerShot {
  weaponId: string;
  magazine?: string | null;
  origin: Vec3;
  aimDir: Vec3;
  stats: Pick<WeaponStats, "spread" | "adsSpread">;
  aiming: boolean;
  count: number;
  focus: number;
  target: Vec3 | null;
}

/**
 * Complete pellet solution for one shot, or null when the tracker is not
 * fitted — callers then keep the ordinary random pattern untouched.
 */
export function phaseTrackerPellets(shot: PhaseTrackerShot): Vec3[] | null {
  if (!phaseTrackerEquipped(shot.weaponId, shot.magazine)) return null;
  const base = phaseTrackerSpreadDirections(shot.aimDir, shot.stats, shot.aiming, shot.count);
  // Hipfire keeps the printed pattern: there is nothing to project without the
  // optic up, and the pull-in is the optic's whole promise.
  if (!shot.aiming) return base;
  return phaseTrackerConverge(shot.origin, base, shot.target, phaseTrackerConvergence(shot.focus));
}
