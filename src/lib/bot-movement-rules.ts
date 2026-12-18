import { MOVEMENT } from "./movement-rules";
import type { Vec3 } from "./game-protocol";

/** Shared vertical-route guard: while a bot rides a ladder upward, the route
 *  it is riding to (the landing) wins over any fresh probe. A mid-climb probe
 *  cannot leave the column — no lattice edges exist in the air — so it returns
 *  null (or a hijack like a distant stair tread), and either result would drop
 *  the landing and strand the bot mid-ascent. */
export function botKeepClimbRoute(
  fresh: Vec3 | null,
  previous: Vec3 | null | undefined,
  climbing: boolean | undefined,
  feetY: number,
): Vec3 | null {
  if (climbing && previous && previous[1] > feetY + 0.4) return previous;
  return fresh;
}

/** True while a bot is riding a ladder with real vertical intent: horizontal
 *  input is ignored the way a player's climb input is, so the route's sideways
 *  pull cannot walk the bot off the rungs mid-ascent. The 0.6 band leaves the
 *  top-out shuffle free once the bot is within a step of the landing, which is
 *  exactly when it must walk sideways onto the deck. */
export function botRidingLadder(
  climbing: boolean | undefined,
  route: Vec3 | null | undefined,
  feetY: number,
): boolean {
  return !!climbing && !!route && Math.abs(route[1] - feetY) > 0.6;
}

/** Inputs to the shared bot pursuit-speed calculation (world units/second). */
export interface BotPursuitSpeedInput {
  moveSpeed: number;
  carryingFlag: boolean;
  flagSpeedMultiplier: number;
  sprinting: boolean;
  perkSpeedMultiplier: number;
  perkBaseSpeedMultiplier: number;
  weaponMoveSpeedMultiplier: number;
  orbitalMultiplier?: number;
  environmentMultiplier?: number;
}

/**
 * Resolve the common bot locomotion speed used by both simulations.
 * Map hazards and mode-specific effects are calculated by the caller, then
 * supplied as environmentMultiplier; the movement/perk/weapon composition
 * itself has one source of truth.
 */
export function resolveBotPursuitSpeed(input: BotPursuitSpeedInput): number {
  const perkRatio = input.perkBaseSpeedMultiplier > 0
    ? input.perkSpeedMultiplier / input.perkBaseSpeedMultiplier
    : 1;
  return (input.carryingFlag ? input.flagSpeedMultiplier : 1) *
    input.moveSpeed * 6 * MOVEMENT.botPursuitMultiplier *
    (input.sprinting ? 1.25 : 1) * perkRatio *
    input.weaponMoveSpeedMultiplier * (input.orbitalMultiplier ?? 1) *
    (input.environmentMultiplier ?? 1);
}

/** Shortest-arc turn toward a heading. Shared by offline and server bots so
 *  neither simulation snaps the yaw in a single frame — a snap reads as a
 *  robotic spin, especially when the desired heading flickers. */
export function botTurnToward(currentYaw: number, targetYaw: number, rate: number): number {
  let diff = targetYaw - currentYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return currentYaw + diff * Math.min(1, Math.max(0, rate));
}

/** Human-like wander facing: turn toward the direction of travel at a
 *  believable neck rate, and hold the current heading when there is no
 *  meaningful direction. Deriving a heading from a near-zero delta (a bot
 *  standing under a raised goal, X/Z aligned with it) fed atan2() numerical
 *  noise into the turn and made bots spin in place endlessly. */
export function botFaceTravelYaw(
  currentYaw: number, dirX: number, dirZ: number, rate = 0.2,
): number {
  if (dirX * dirX + dirZ * dirZ < 0.0025) return currentYaw;
  return botTurnToward(currentYaw, Math.atan2(dirX, dirZ), rate);
}

/** A bot is only "stuck" when it *meant* to move this tick: walking a route,
 *  pushing a chase, or trying to reach a goal on another floor. Standing
 *  still to hold a firing lane or scan from cover is deliberate posture, not
 *  a jam — treating it as one made bots break off fights every 1.2 s. The
 *  vertical clause catches the classic jam: X/Z aligned with a perch (e.g.
 *  the Forest Warfare canopy) that the bot cannot actually reach, where no
 *  horizontal intent would ever fire the recovery. It only applies while
 *  patrolling — during a fight the wander target is stale state, not a
 *  commitment the bot is failing to keep. */
export function botStuckIntent(args: {
  climbing: boolean;
  moving: boolean;
  engaged: boolean;
  wanderTarget: Vec3;
  pos: Vec3;
}): boolean {
  if (args.climbing) return false;
  if (args.moving) return true;
  if (args.engaged) return false;
  return Math.abs(args.wanderTarget[1] - args.pos[1]) > 1.5;
}
