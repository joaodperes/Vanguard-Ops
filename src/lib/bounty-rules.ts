/**
 * Most Wanted (`bounty`) — the whole ruleset, pure and shared.
 *
 * Scoring, as specified:
 *
 * - An ordinary kill pays `BOUNTY_ORDINARY_KILL_POINTS` (+1).
 * - A kill made WHILE you carry the mark pays `markKillPoints()` — a value that
 *   accelerates with how long you have held the mark and with how many kills you
 *   have already made in that state. It resets when the mark leaves you, which
 *   in practice means on your death.
 * - Dropping the mark pays its current bounty value (3 … 15).
 * - The mark's value climbs on a slower clock (+1 per 20 s) and also +1 per kill
 *   made while carrying it, so an aggressive mark is the lobby's jackpot.
 *
 * `mostWantedOnly` is the alternative ruleset offered in the lobby: ordinary
 * kills and killing the mark are worth nothing, and the ONLY scoring event is a
 * kill made while you are the Most Wanted.
 */

export type BountyScoring = "standard" | "mostWantedOnly";

export const BOUNTY_SCORING_LABELS: Record<BountyScoring, { label: string; hint: string }> = {
  standard: {
    label: "Standard",
    hint: "Kills +1 · marked kills +N · dropping the mark pays its value",
  },
  mostWantedOnly: {
    label: "Most Wanted only",
    hint: "Only kills made while you ARE the Most Wanted score",
  },
};

/** Bounty a fresh mark carries. */
export const BOUNTY_BASE_VALUE = 3;
/** Ceiling on a mark's payout. */
export const BOUNTY_MAX_VALUE = 15;
/** How long the mark's value takes to climb one step. */
export const BOUNTY_VALUE_CLOCK_MS = 20_000;
/** Value gained per elapsed clock while marked. */
export const BOUNTY_VALUE_PER_CLOCK = 1;
/** Value gained per kill made while marked. */
export const BOUNTY_VALUE_PER_MARK_KILL = 1;

/** A kill made by somebody who is not the mark and is not killing the mark. */
export const BOUNTY_ORDINARY_KILL_POINTS = 1;

/** Standard-mode catch-up for killing the mark while behind the leader. */
export const BOUNTY_CATCH_UP_DEFICIT_STEP = 5;
export const BOUNTY_CATCH_UP_MAX_POINTS = 10;

/** First kill a fresh mark makes. */
export const BOUNTY_MARK_KILL_BASE = 2;
/** Ceiling on what a marked kill can pay. */
export const BOUNTY_MARK_KILL_MAX = 8;

export const BOUNTY_DEFAULT_SCORE_LIMIT = 100;

export interface BountyState {
  /** Operative carrying the mark, or null before the first placement. */
  targetId: string | null;
  /** When the current mark was placed. */
  sinceAt: number;
  /** Kills the current mark has made while marked — the acceleration state. */
  killsAsMark: number;
  /** Cached payout of the mark, recomputed by `bountyReconcile`. */
  value: number;
}

export interface BountyCandidate {
  id: string;
  score?: number;
  alive?: boolean;
}

export const createBountyState = (): BountyState => ({
  targetId: null,
  sinceAt: 0,
  killsAsMark: 0,
  value: BOUNTY_BASE_VALUE,
});

const elapsedSteps = (state: BountyState, now: number) =>
  Math.max(0, Math.floor((now - state.sinceAt) / BOUNTY_VALUE_CLOCK_MS));

/** Current payout of the mark: base + clock + kills made while marked. */
export function bountyValue(state: BountyState, now: number): number {
  if (!state.targetId) return 0;
  return Math.min(
    BOUNTY_MAX_VALUE,
    BOUNTY_BASE_VALUE
      + elapsedSteps(state, now) * BOUNTY_VALUE_PER_CLOCK
      + state.killsAsMark * BOUNTY_VALUE_PER_MARK_KILL,
  );
}

/**
 * What a kill pays the operative who carries the mark. Accelerates with time
 * marked and with kills already made in the state, so a mark that is rampaging
 * is both richer to kill and harder to keep off the board.
 */
export function markKillPoints(state: BountyState, now: number): number {
  if (!state.targetId) return BOUNTY_ORDINARY_KILL_POINTS;
  return Math.min(
    BOUNTY_MARK_KILL_MAX,
    BOUNTY_MARK_KILL_BASE + elapsedSteps(state, now) + state.killsAsMark,
  );
}

/** Place (or move) the mark on an operative, resetting its state. */
export function bountyMark(state: BountyState, targetId: string, now: number): BountyState {
  return { targetId, sinceAt: now, killsAsMark: 0, value: bountyValue({ targetId, sinceAt: now, killsAsMark: 0, value: 0 }, now) };
}

/** The hottest living operative — who the mark should move to. */
export function bountyLeader(candidates: BountyCandidate[]): BountyCandidate | null {
  let best: BountyCandidate | null = null;
  for (const c of candidates) {
    if (c.alive === false) continue;
    if (!best || (c.score ?? 0) > (best.score ?? 0)) best = c;
  }
  return best;
}

/**
 * Standard-mode catch-up earned by killing the Most Wanted. The caller supplies
 * a pre-kill snapshot of living combatants, before either payout is banked.
 * A killer already at the lead receives no catch-up points.
 */
export function bountyCatchUpPoints(killerId: string, candidates: readonly BountyCandidate[]): number {
  const killer = candidates.find(c => c.id === killerId);
  if (!killer) return 0;
  const leader = bountyLeader([...candidates]);
  if (!leader || leader.id === killerId) return 0;
  const deficit = Math.max(0, (leader.score ?? 0) - (killer.score ?? 0));
  return Math.min(
    BOUNTY_CATCH_UP_MAX_POINTS,
    Math.floor(deficit / BOUNTY_CATCH_UP_DEFICIT_STEP),
  );
}

export type BountyKillKind = "markPayout" | "markKill" | "ordinary" | "none";

export interface BountyKill {
  state: BountyState;
  /** Normal payout plus the optional Standard-mode catch-up. */
  points: number;
  /** The deficit component, kept separate for rules/tests and future HUD feedback. */
  catchUpPoints: number;
  kind: BountyKillKind;
}

/**
 * Bank a kill. Returns the next mark state (never mutates the input) and what
 * the killer is owed under the active ruleset.
 */
export function bountyAward(
  state: BountyState,
  killerId: string,
  victimId: string,
  now: number,
  scoring: BountyScoring = "standard",
  candidates: readonly BountyCandidate[] = [],
): BountyKill {
  const killerIsMark = state.targetId !== null && state.targetId === killerId;
  const victimWasMark = state.targetId !== null && state.targetId === victimId;

  let points = 0;
  let kind: BountyKillKind = "none";
  if (victimWasMark) {
    // Dropping the mark clears it; `bountyReconcile` hands it to the next
    // hottest operative. Under `mostWantedOnly` the kill is worth nothing —
    // the ruleset only pays the operative who is being hunted.
    if (scoring === "standard") {
      points = bountyValue(state, now);
      kind = "markPayout";
    }
  } else if (killerIsMark) {
    points = markKillPoints(state, now);
    kind = "markKill";
  } else if (scoring === "standard") {
    points = BOUNTY_ORDINARY_KILL_POINTS;
    kind = "ordinary";
  }

  // The selected catch-up is an additional Standard-mode mark payout, not a
  // replacement for it. `mostWantedOnly` retains its original scoring contract.
  const catchUpPoints = victimWasMark && scoring === "standard"
    ? bountyCatchUpPoints(killerId, candidates)
    : 0;
  points += catchUpPoints;

  let next: BountyState;
  if (victimWasMark) {
    // The mark is dead: the acceleration state dies with them.
    next = { targetId: null, sinceAt: 0, killsAsMark: 0, value: 0 };
  } else if (killerIsMark) {
    next = { ...state, killsAsMark: state.killsAsMark + 1 };
  } else {
    next = state;
  }
  if (next.targetId) next = { ...next, value: bountyValue(next, now) };
  return { state: next, points, catchUpPoints, kind };
}

/**
 * Keep the mark on a living operative and refresh its value. Returns the same
 * object when nothing changed, which is what keeps this cheap enough to run
 * every room tick.
 */
export function bountyReconcile(
  state: BountyState,
  candidates: BountyCandidate[],
  now: number,
): BountyState {
  const alive = candidates.filter(c => c.alive !== false);
  const current = state.targetId ? alive.find(c => c.id === state.targetId) : undefined;
  if (!current) {
    const next = bountyLeader(alive);
    if (!next) return state.targetId === null ? state : { targetId: null, sinceAt: 0, killsAsMark: 0, value: 0 };
    return { targetId: next.id, sinceAt: now, killsAsMark: 0, value: BOUNTY_BASE_VALUE };
  }
  const value = bountyValue(state, now);
  return value === state.value ? state : { ...state, value };
}
