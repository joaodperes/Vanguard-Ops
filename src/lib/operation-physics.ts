import type {CoverBox, Vec3} from "./game-protocol";
import {PLAYER_RADIUS} from "./game-protocol";

/**
 * Operations carts use the same small, deterministic physics solver in offline
 * and networked play. Positions are the cart's ground contact point; CoverBox
 * sizes are half-extents, just like authored map cover.
 */
export const OPERATION_CART_COLLIDER_ID = "operation-escort-cart";
export const OPERATION_CART_HALF_EXTENTS: Vec3 = [1.025, 0.375, 1.525];
export const OPERATION_CART_RIDE_HEIGHT = OPERATION_CART_HALF_EXTENTS[1] * 2;
export const OPERATION_CART_GRAVITY = 22.5;

const EPS = 0.0001;
const MAX_FALL_SPEED = 30;

export interface OperationCartState {
  missionId?: string;
  escortPos?: Vec3;
  escortYaw?: number;
  escortVelY?: number;
}
export interface OperationCartActor {id: string; pos: Vec3; alive: boolean}
export interface OperationCartTransport {id: string; pos: Vec3}
export interface OperationCoverMap {cover?: CoverBox[]}

/** A yaw-aware AABB approximates the rotating rectangular cart without letting
 * its corners clip through walls. The deck is the rideable top surface. */
export function operationCartHalfExtents(yaw = 0): Vec3 {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const [hx, hy, hz] = OPERATION_CART_HALF_EXTENTS;
  return [c * hx + s * hz, hy, s * hx + c * hz];
}

export function operationCartCollider(state: OperationCartState): CoverBox | undefined {
  if (!state.escortPos) return undefined;
  const [x, y, z] = state.escortPos;
  return {
    pos: [x, y + OPERATION_CART_HALF_EXTENTS[1], z],
    size: operationCartHalfExtents(state.escortYaw ?? 0),
    kind: "solid",
    environmentId: OPERATION_CART_COLLIDER_ID,
  };
}

/** Keep the moving cart in the shared collision broadphase on both simulations. */
export function syncOperationCartCollider(map: OperationCoverMap, state: OperationCartState): void {
  if (!map.cover) return;
  const index = map.cover.findIndex(box => box.environmentId === OPERATION_CART_COLLIDER_ID);
  if (!state.escortPos) {
    if (index >= 0) map.cover.splice(index, 1);
    return;
  }
  const collider = operationCartCollider(state)!;
  if (index < 0) {
    map.cover.push(collider);
    return;
  }
  // Mutate the existing object: MapCoverIndex keeps object identities for its
  // deterministic overlap ordering.
  const box = map.cover[index];
  box.pos = collider.pos;
  box.size = collider.size;
  box.kind = "solid";
  box.environmentId = OPERATION_CART_COLLIDER_ID;
  box.ladder = false;
  delete box.material;
  delete box.ballisticId;
}

function solidCartCover(cover: readonly CoverBox[]): CoverBox[] {
  return cover.filter(box =>
    box.environmentId !== OPERATION_CART_COLLIDER_ID &&
    box.kind !== "accent" && !box.ladder
  );
}

function verticalOverlap(position: Vec3, box: CoverBox): boolean {
  const bottom = box.pos[1] - box.size[1], top = box.pos[1] + box.size[1];
  return position[1] + OPERATION_CART_RIDE_HEIGHT > bottom + EPS &&
    position[1] < top - EPS;
}

function horizontalOverlap(position: Vec3, box: CoverBox, half: Vec3): boolean {
  return Math.abs(position[0] - box.pos[0]) < half[0] + box.size[0] - EPS &&
    Math.abs(position[2] - box.pos[2]) < half[2] + box.size[2] - EPS;
}

/** True when the cart's current footprint intersects a solid. This is used
 * before rotating as well as after moving: a safe translation must not be
 * followed by a rotation that pushes a corner through a wall. */
export function operationCartPositionBlocked(position: Vec3, yaw: number, cover: readonly CoverBox[]): boolean {
  const half = operationCartHalfExtents(yaw);
  return solidCartCover(cover).some(box =>
    verticalOverlap(position, box) && horizontalOverlap(position, box, half),
  );
}

function overlapsAxis(min: number, max: number, boxMin: number, boxMax: number): boolean {
  return min < boxMax - EPS && max > boxMin + EPS;
}

/** Move one horizontal axis with swept AABB contact, allowing wall sliding but
 * never crossing a solid box between the start and end positions. */
function moveCartAxis(
  position: Vec3,
  axis: 0 | 2,
  amount: number,
  otherAxis: 0 | 2,
  half: Vec3,
  cover: readonly CoverBox[],
  mapSize: number,
): {amount: number; blocked: boolean} {
  if (Math.abs(amount) < EPS) return {amount: 0, blocked: false};
  let allowed = amount, blocked = false;
  const other = position[otherAxis];
  for (const box of cover) {
    if (!verticalOverlap(position, box)) continue;
    if (Math.abs(other - box.pos[otherAxis]) >= half[otherAxis] + box.size[otherAxis] - EPS) continue;
    const boxMin = box.pos[axis] - box.size[axis], boxMax = box.pos[axis] + box.size[axis];
    const current = position[axis];
    const currentMin = current - half[axis], currentMax = current + half[axis];
    const target = current + allowed;
    const targetMin = target - half[axis], targetMax = target + half[axis];
    const currentOverlap = overlapsAxis(currentMin, currentMax, boxMin, boxMax);
    const targetOverlap = overlapsAxis(targetMin, targetMax, boxMin, boxMax);
    if (currentOverlap && targetOverlap) {
      // Do not deepen an existing overlap (for example after a map or cart
      // rotation changes the footprint), but still allow movement that moves
      // the cart back out of it. Otherwise a small spawn/rotation overlap can
      // trap the cart forever.
      const movingAway = Math.abs(target - box.pos[axis]) > Math.abs(current - box.pos[axis]) + EPS;
      if (!movingAway) {blocked = true;allowed = 0;}
      continue;
    }
    if (allowed > 0 && currentMax <= boxMin + EPS && targetMax > boxMin + EPS) {
      const contact = Math.max(0, boxMin - half[axis] - current - EPS);
      if (contact < allowed) {allowed = contact; blocked = true;}
    } else if (allowed < 0 && currentMin >= boxMax - EPS && targetMin < boxMax + EPS) {
      const contact = Math.min(0, boxMax + half[axis] - current + EPS);
      if (contact > allowed) {allowed = contact; blocked = true;}
    }
  }
  const limit = Math.max(0, mapSize - 1);
  const min = Math.min(0, -limit + half[axis]), max = Math.max(0, limit - half[axis]);
  const requested = position[axis] + allowed;
  const clamped = Math.max(min, Math.min(max, requested));
  if (Math.abs(clamped - requested) > EPS) blocked = true;
  return {amount: clamped - position[axis], blocked};
}

/** Swept horizontal cart movement. Vertical velocity is handled separately so
 * a blocked waypoint cannot be marked as reached merely because it was requested. */
export function moveOperationCartHorizontal(
  position: Vec3,
  yaw: number,
  delta: Vec3,
  cover: readonly CoverBox[],
  mapSize = 150,
): {pos: Vec3; blocked: boolean} {
  const solids = solidCartCover(cover);
  const half = operationCartHalfExtents(yaw);
  const pos: Vec3 = [...position];
  const distance = Math.hypot(delta[0], delta[2]);
  const steps = Math.max(1, Math.ceil(distance / 0.12));
  const dx = delta[0] / steps, dz = delta[2] / steps;
  let blocked = false;
  for (let i = 0; i < steps; i++) {
    const x = moveCartAxis(pos, 0, dx, 2, half, solids, mapSize);
    pos[0] += x.amount;
    blocked ||= x.blocked;
    const z = moveCartAxis(pos, 2, dz, 0, half, solids, mapSize);
    pos[2] += z.amount;
    blocked ||= z.blocked;
  }
  return {pos, blocked};
}

/** Gravity, landing on cover, and ceiling contact for the cart. */
export function advanceOperationCartVertical(
  position: Vec3,
  yaw: number,
  cover: readonly CoverBox[],
  mapSize: number,
  verticalVelocity: number,
  dt: number,
): {pos: Vec3; verticalVelocity: number; blocked: boolean} {
  const solids = solidCartCover(cover);
  const half = operationCartHalfExtents(yaw);
  const pos: Vec3 = [...position];
  const delta = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 1)) : 0;
  let velocity = Number.isFinite(verticalVelocity) ? verticalVelocity : 0;
  velocity = Math.max(-MAX_FALL_SPEED, velocity - OPERATION_CART_GRAVITY * delta);
  let dy = velocity * delta;
  const steps = Math.max(1, Math.ceil(Math.abs(dy) / 0.12));
  dy /= steps;
  let blocked = false;
  for (let i = 0; i < steps; i++) {
    const nextY = pos[1] + dy;
    if (dy < 0) {
      let landing = 0; // arena floor
      for (const box of solids) {
        if (!horizontalOverlap(pos, box, half)) continue;
        const top = box.pos[1] + box.size[1];
        if (pos[1] >= top - EPS && nextY <= top + EPS) landing = Math.max(landing, top);
      }
      if (nextY <= landing + EPS) {
        pos[1] = landing;
        velocity = 0;
      } else pos[1] = nextY;
    } else if (dy > 0) {
      let ceiling = Infinity;
      for (const box of solids) {
        if (!horizontalOverlap(pos, box, half)) continue;
        const bottom = box.pos[1] - box.size[1];
        const currentTop = pos[1] + OPERATION_CART_RIDE_HEIGHT;
        const nextTop = nextY + OPERATION_CART_RIDE_HEIGHT;
        if (currentTop <= bottom + EPS && nextTop > bottom - EPS)
          ceiling = Math.min(ceiling, bottom - OPERATION_CART_RIDE_HEIGHT - EPS);
      }
      if (Number.isFinite(ceiling) && nextY >= ceiling) {
        pos[1] = Math.max(pos[1], ceiling);
        velocity = 0;
        blocked = true;
      } else pos[1] = nextY;
    }
  }
  if (pos[1] < 0) {pos[1] = 0; velocity = 0;}
  const limit = Math.max(0, mapSize - 1);
  pos[0] = Math.max(-limit + half[0], Math.min(limit - half[0], pos[0]));
  pos[2] = Math.max(-limit + half[2], Math.min(limit - half[2], pos[2]));
  return {pos, verticalVelocity: velocity, blocked};
}

/** Convenience combined step for tests and non-waypoint cart motion. */
export function advanceOperationCart(
  position: Vec3,
  yaw: number,
  delta: Vec3,
  cover: readonly CoverBox[],
  mapSize = 150,
  verticalVelocity = 0,
  dt = 0,
): {pos: Vec3; verticalVelocity: number; blocked: boolean} {
  const horizontal = moveOperationCartHorizontal(position, yaw, delta, cover, mapSize);
  const vertical = advanceOperationCartVertical(horizontal.pos, yaw, cover, mapSize, verticalVelocity, dt);
  return {pos: vertical.pos, verticalVelocity: vertical.verticalVelocity, blocked: horizontal.blocked || vertical.blocked};
}

/**
 * Return the positions of actors standing on the cart's previous deck. The
 * caller applies these deltas to its own player/bot objects; this keeps the
 * reducer pure while allowing offline, server, and snapshot prediction to share
 * exactly the same rider rule.
 */
export function operationCartTransport(
  previous: (OperationCartState & {missionId?: string}) | undefined,
  next: OperationCartState & {missionId?: string},
  actors: readonly OperationCartActor[],
): OperationCartTransport[] {
  if (!previous?.escortPos || !next.escortPos || previous.missionId !== next.missionId) return [];
  const from = previous.escortPos, to = next.escortPos;
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  if (!Number.isFinite(dx + dy + dz) || Math.hypot(dx, dy, dz) > 4) return [];
  const previousYaw = previous.escortYaw ?? 0, nextYaw = next.escortYaw ?? previousYaw;
  const yawDelta = Math.atan2(Math.sin(nextYaw - previousYaw), Math.cos(nextYaw - previousYaw));
  if (Math.hypot(dx, dy, dz) < 0.00001 && Math.abs(yawDelta) < 0.00001) return [];
  const half = operationCartHalfExtents(previousYaw);
  const top = from[1] + OPERATION_CART_RIDE_HEIGHT;
  const c = Math.cos(yawDelta), s = Math.sin(yawDelta);
  const transported: OperationCartTransport[] = [];
  for (const actor of actors) {
    if (!actor.alive) continue;
    const onDeck = Math.abs(actor.pos[1] - top) <= 0.2 &&
      Math.abs(actor.pos[0] - from[0]) <= half[0] + PLAYER_RADIUS * 0.5 &&
      Math.abs(actor.pos[2] - from[2]) <= half[2] + PLAYER_RADIUS * 0.5;
    if (!onDeck) continue;
    const rx = actor.pos[0] - from[0], rz = actor.pos[2] - from[2];
    transported.push({id: actor.id, pos: [
      to[0] + rx * c + rz * s,
      actor.pos[1] + dy,
      to[2] - rx * s + rz * c,
    ]});
  }
  return transported;
}
