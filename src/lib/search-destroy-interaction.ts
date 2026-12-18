/** What the S&D operator is being asked to do right now, and how far along the
 *  hold is.
 *
 *  This used to live inline in the HUD publisher: one long expression that only
 *  produced a numeric progress value for *planting*. Defusing therefore had no
 *  bar at all, and because the whole thing was inlined it could not be tested.
 *  The rules here are the ones the server actually accepts, so a prompt is never
 *  shown for an action that would be rejected:
 *
 *  - plant: live round, you are the carrier, and you are standing on a site;
 *  - defuse: planted bomb, you are a defender, and you are on the bomb (the
 *    bomb keeps the site's level, so a defender under a canopy deck is not on it);
 *  - pickup: the bomb was dropped and you are an attacker close enough to take it.
 */
import {
  SEARCH_DESTROY_RULES, insideSearchDestroySite,
  type SearchDestroySite, type SearchDestroyState,
} from "./game-mode-rules";

export type SearchDestroyInteractionKind = "plant" | "defuse" | "pickup";

export interface SearchDestroyInteractionView {
  kind: SearchDestroyInteractionKind;
  /** Prompt text, e.g. "HOLD E TO PLANT". */
  label: string;
  /** Short action name for the progress bar heading. */
  title: string;
  /** 0 while nobody of yours is holding the key yet, else 0..100. */
  progress: number;
  /** Whole seconds left on the hold (0 when not holding). */
  secondsLeft: number;
}

export interface SearchDestroyInteractionInput {
  state: SearchDestroyState | undefined;
  /** The local player's team and id. */
  team: string;
  selfId: string;
  pos: readonly [number, number, number];
  alive: boolean;
  sites: readonly SearchDestroySite[];
  now: number;
}

const horizontal = (a: readonly [number, number, number], b: readonly [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Fraction of a hold that has elapsed, as 0..100, plus the seconds left. */
function holdProgress(
  hold: { playerId: string; startedAt: number } | null,
  requiredSeconds: number,
  selfId: string, now: number,
): { progress: number; secondsLeft: number } {
  if (!hold || hold.playerId !== selfId) return { progress: 0, secondsLeft: Math.ceil(requiredSeconds) };
  const elapsed = Math.max(0, now - hold.startedAt);
  const total = requiredSeconds * 1000;
  return {
    progress: Math.min(100, (elapsed / total) * 100),
    secondsLeft: Math.max(0, Math.ceil((total - elapsed) / 1000)),
  };
}

export function searchDestroyInteractionFor(
  input: SearchDestroyInteractionInput,
): SearchDestroyInteractionView | undefined {
  const { state, team, selfId, pos, alive, sites, now } = input;
  if (!state || !alive) return undefined;
  // Nothing to do while the round is being set up, scored or finished.
  if (state.phase === "preparation" || state.phase === "round_end" || state.phase === "match_end") return undefined;
  const attacker = team === state.attackerTeam;

  if (state.bomb.status === "dropped" && attacker &&
      horizontal(pos, state.bomb.pos) <= SEARCH_DESTROY_RULES.pickupRadius) {
    return { kind: "pickup", label: "HOLD E TO PICK UP BOMB", title: "PICKING UP", progress: 0, secondsLeft: 0 };
  }

  if (state.phase === "planted" && !attacker) {
    // The bomb carries the level of the site it was planted on.
    const planted = sites.find(site => site.id === state.bomb.siteId) ?? sites[0];
    if (!planted) return undefined;
    const atBomb: SearchDestroySite = { ...planted, pos: state.bomb.pos as [number, number, number] };
    if (!insideSearchDestroySite(atBomb, pos as [number, number, number], SEARCH_DESTROY_RULES.interactionRadius)) {
      return undefined;
    }
    const hold = holdProgress(state.bomb.defuseProgress, SEARCH_DESTROY_RULES.defuseSeconds, selfId, now);
    return { kind: "defuse", label: "HOLD E TO DEFUSE", title: "DEFUSING BOMB", ...hold };
  }

  // Planting belongs to the attacking side; the server rejects anything else.
  if (state.phase === "live" && attacker && state.bomb.status === "carried" && state.bomb.carrierId === selfId) {
    const onSite = sites.find(site => insideSearchDestroySite(site, pos as [number, number, number]));
    if (!onSite) return undefined;
    const hold = holdProgress(state.bomb.plantProgress, SEARCH_DESTROY_RULES.plantSeconds, selfId, now);
    return { kind: "plant", label: "HOLD E TO PLANT", title: "PLANTING BOMB", ...hold };
  }

  return undefined;
}
