/** Visibility rules for the world-space combatant markers.
 *
 *  Every marker the engine paints onto another operative — the name plate, the
 *  health bar, the team ring at the feet and the friendly chevron — is a
 *  *locator*: it tells the player where somebody stands without them having to
 *  look. Smoke is one of the game's few hard cover tools, so a smoke cloud is
 *  opaque to every one of those markers. A ring lying flat on the ground was
 *  the one that escaped the rule: smoke meshes do not write depth, so the decal
 *  stayed painted on the floor while the body behind it disappeared.
 *
 *  Keeping the rule in one pure function means a new marker cannot quietly be
 *  added without inheriting it.
 */

export interface MarkerContext {
  /** The combatant is alive (corpses keep no markers). */
  alive: boolean;
  /** Distance/stance gate the engine shares across all world markers. */
  detailsVisible: boolean;
  /** The combatant's world position is inside an active smoke cloud. */
  inSmoke: boolean;
}

/** Name plates, team rings and health bars share one rule. */
export function combatantMarkerVisible(ctx: MarkerContext): boolean {
  return ctx.alive && ctx.detailsVisible && !ctx.inSmoke;
}

export interface CombatantMarkers {
  name: boolean;
  healthBar: boolean;
  groundRing: boolean;
}

/** Resolve every per-combatant marker in one call. */
export function combatantMarkers(ctx: MarkerContext, showHealthBars: boolean): CombatantMarkers {
  const visible = combatantMarkerVisible(ctx);
  return {
    name: visible,
    healthBar: visible && showHealthBars,
    groundRing: visible,
  };
}

export interface FriendlyMarkerContext extends MarkerContext {
  /** The mode shows ally identity (TDM-family modes). */
  teamMode: boolean;
  sameTeam: boolean;
  isSelf: boolean;
}

/** The ally diamond is the one marker allowed to render through walls, so it
 *  is the one that most needs the smoke veto. */
export function friendlyMarkerVisible(ctx: FriendlyMarkerContext): boolean {
  return ctx.teamMode && ctx.sameTeam && !ctx.isSelf && ctx.alive && !ctx.inSmoke;
}
