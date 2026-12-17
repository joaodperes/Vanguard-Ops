/**
 * Most Wanted — the `bounty` match mode.
 *
 * A team elimination match with a public target. One operative is marked as the
 * Most Wanted: everyone can see who they are and how much they are worth, and
 * that value grows the longer they stay alive. Dropping them pays the full
 * bounty to the killer's team; ordinary kills still pay a single point. The
 * mark then moves to the next-hottest player, so the match keeps producing a
 * focal point instead of flattening into a scoreboard.
 *
 * Everything here is pure: the live server, the offline engine and the HUD all
 * read the same functions, so the number a player sees on the banner is the
 * number the next kill pays.
 */

export const BOUNTY_MODE_ID = "bounty" as const;
/** What a marked player is worth the moment the mark lands. */
export const BOUNTY_BASE_VALUE = 3;
/** Extra value earned for every `BOUNTY_ESCALATION_MS` spent alive and marked. */
export const BOUNTY_ESCALATION_STEP = 2;
/** A bounty stops growing here so a runaway leader is not worth the whole match. */
export const BOUNTY_MAX_VALUE = 15;
export const BOUNTY_ESCALATION_MS = 20_000;
/** An ordinary kill is still worth this much. */
export const BOUNTY_KILL_POINTS = 1;

export interface BountyState {
  /** Player carrying the mark, or null before the first mark is placed. */
  targetId: string | null;
  /** When the current mark was placed; drives escalation. */
  sinceAt: number;
}

export interface BountyCandidate {
  id: string;
  score: number;
  /** Dead players cannot be the Most Wanted. Omitted means alive. */
  alive?: boolean;
}

export function createBountyState(): BountyState {
  return { targetId: null, sinceAt: 0 };
}

/** Current worth of the mark, escalating on a fixed clock. */
export function bountyValue(state: BountyState, now: number): number {
  if (!state.targetId) return 0;
  const elapsed = Number.isFinite(now) && Number.isFinite(state.sinceAt) ? now - state.sinceAt : 0;
  const steps = Math.max(0, Math.floor(elapsed / BOUNTY_ESCALATION_MS));
  return Math.min(BOUNTY_MAX_VALUE, BOUNTY_BASE_VALUE + steps * BOUNTY_ESCALATION_STEP);
}

/** Place (or keep) the mark. Re-marking the same player never resets the clock,
 *  so the bounty cannot be farmed by dying and returning. */
export function bountyMark(state: BountyState, targetId: string | null, now: number): BountyState {
  if (!targetId) return { targetId: null, sinceAt: 0 };
  if (state.targetId === targetId) return { ...state, sinceAt: Number.isFinite(state.sinceAt) ? state.sinceAt : now };
  return { targetId, sinceAt: now };
}

export function bountyClear(): BountyState {
  return createBountyState();
}

/**
 * The hottest player who is not already excluded, preferring the living. Ties
 * resolve to the earliest id so two servers watching the same snapshot agree.
 */
export function bountyLeader(
  candidates: readonly BountyCandidate[],
  excludeId?: string | null,
): string | null {
  let best: BountyCandidate | null = null;
  for (const candidate of candidates) {
    if (candidate.id === excludeId) continue;
    if (candidate.alive === false) continue;
    if (!best || candidate.score > best.score ||
        (candidate.score === best.score && candidate.id < best.id)) {
      best = candidate;
    }
  }
  return best?.id ?? null;
}

export interface BountyAward {
  state: BountyState;
  /** Points the killer's team banks for this kill. */
  points: number;
  /** The part of `points` that came from the bounty itself. */
  collected: number;
  /** True when this kill took the mark down. */
  tookTheMark: boolean;
}

/**
 * Resolve a kill. Dropping the Most Wanted pays their full current value and
 * clears the mark (the caller re-marks from the scoreboard); every other kill
 * pays the flat kill value and leaves the mark alone.
 */
export function bountyAward(
  state: BountyState,
  victimId: string,
  now: number,
  killPoints: number = BOUNTY_KILL_POINTS,
): BountyAward {
  const flat = Number.isFinite(killPoints) ? Math.max(0, killPoints) : BOUNTY_KILL_POINTS;
  if (state.targetId && state.targetId === victimId) {
    const collected = bountyValue(state, now);
    return { state: createBountyState(), points: collected, collected, tookTheMark: true };
  }
  return { state, points: flat, collected: 0, tookTheMark: false };
}

/** Ensure the mark points at somebody live, re-marking from the scoreboard when
 *  the current target is gone. Returns the same object when nothing changed. */
export function bountyReconcile(
  state: BountyState,
  candidates: readonly BountyCandidate[],
  now: number,
): BountyState {
  const current = state.targetId;
  if (current) {
    const target = candidates.find(candidate => candidate.id === current);
    if (target && target.alive !== false) return state;
  }
  return bountyMark(state, bountyLeader(candidates, current), now);
}
