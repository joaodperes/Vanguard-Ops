import { crossbowReloadCycleMs } from "./weapon-mechanics";

/**
 * Shared bot reload timing for the offline simulation and authoritative server.
 * Incremental weapons schedule one shell/round at a time; conventional weapons
 * complete the magazine reload immediately and use the full reload duration.
 */
export interface BotReloadTimingInput {
  reloadStyle?: string;
  reloadPerRound?: number;
  effectiveReloadTime: number;
  magazineSize: number;
  weaponReloadTime: number;
  frontier: boolean;
  perkMultiplier: number;
}

export function incrementalReloadStepMs(
  reloadPerRound: number | undefined,
  effectiveReloadTime: number,
  magazineSize: number,
  weaponReloadTime: number,
): number {
  const perRound = reloadPerRound ?? effectiveReloadTime / Math.max(1, magazineSize);
  return Math.max(300, perRound * effectiveReloadTime /
    Math.max(0.01, weaponReloadTime) * 1000);
}

export function botReloadDurationMs(input: BotReloadTimingInput): number {
  const baseDuration = input.reloadStyle === "incremental"
    ? incrementalReloadStepMs(input.reloadPerRound, input.effectiveReloadTime,
        input.magazineSize, input.weaponReloadTime)
    : input.effectiveReloadTime * 1000 * (input.frontier ? 1.12 : 1);
  return baseDuration * input.perkMultiplier;
}

/** Compose the modifiers applied to a player-initiated reload in both runtimes. */
export interface WeaponReloadModifiers {
  frontier?: boolean;
  perkMultiplier?: number;
  survivalMultiplier?: number;
  akimboSingleHand?: boolean;
}

export function weaponReloadDurationMs(
  baseDurationSeconds: number,
  modifiers: WeaponReloadModifiers = {},
): number {
  return Math.max(0, baseDurationSeconds) * 1000 *
    (modifiers.frontier ? 1.12 : 1) *
    (modifiers.perkMultiplier ?? 1) *
    (modifiers.survivalMultiplier ?? 1) *
    (modifiers.akimboSingleHand ? 0.72 : 1);
}

/** Shared low-ammo reload decision for offline and authoritative AI. */
export function shouldBotSmartReload(
  ammoInMag: number,
  magazineSize: number,
  enemyVisible: boolean,
  skill: number,
  canReload: boolean,
  randomRoll: number,
): boolean {
  const lowAmmo = ammoInMag <= Math.max(1, Math.floor(magazineSize * 0.3));
  return lowAmmo && !enemyVisible && skill > 0.4 && canReload && randomRoll < 0.02;
}

/** Authoritative reload window for a player-initiated reload.
 *
 * A crossbow is NOT a magazine reload: it re-nocks, and a retrieved bolt makes
 * that nock much quicker. The client animates crossbowReloadCycleMs and fires
 * the instant that animation ends, so the server must time the same window —
 * arming the plain magazine reload kept the trigger locked for whole seconds
 * after the client had already loosed, and every follow-up bolt was dropped in
 * silence (the bolt visibly left the crossbow and dealt no damage).
 */
export interface PlayerReloadWindowInput {
  /** Effective magazine reload time in seconds (computeEffectiveStats().reloadTime). */
  reloadSeconds: number;
  /** Crossbow only: the quicker nock funded by a reclaimed bolt. */
  quickReloadSeconds?: number;
  bolt?: boolean;
  boltCharges?: number;
  modifiers?: WeaponReloadModifiers;
}

export interface PlayerReloadWindow {
  /** Milliseconds the reload/nock window lasts. */
  ms: number;
  /** True when a retrieved bolt funded the quick nock. */
  reclaimed: boolean;
  /** Bolt charges left once this reload has spent one. */
  chargesLeft: number;
}

export function playerReloadWindowMs(input: PlayerReloadWindowInput): PlayerReloadWindow {
  const modifiers = input.modifiers ?? {};
  const charges = Number.isFinite(input.boltCharges)
    ? Math.max(0, Math.floor(input.boltCharges as number)) : 0;
  const reclaimed = !!input.bolt && charges > 0;
  const baseSeconds = input.bolt
    ? crossbowReloadCycleMs(
        input.reloadSeconds,
        input.quickReloadSeconds ?? input.reloadSeconds,
        reclaimed,
      ) / 1000
    : input.reloadSeconds;
  return {
    ms: weaponReloadDurationMs(baseSeconds, modifiers),
    reclaimed,
    chargesLeft: reclaimed ? charges - 1 : charges,
  };
}
