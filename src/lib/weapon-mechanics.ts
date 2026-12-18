import { FRAG_BLAST_RADIUS } from "./equipment";

/** Standard semi-auto pistols and revolvers only.
 * Burst, Arc and full-auto machine pistols are deliberately excluded.
 * The same allowlist is used by the viewmodel, client trigger and server. */
export const AKIMBO_GRIP_ID = "grip_akimbo";
export const AKIMBO_WEAPON_IDS = [
  "pistol_side", "pistol_ghost", "pistol_magnum", "pistol_bastion",
] as const;
export const AKIMBO_CYLINDER_CAPACITY = 6; // Bastion and Magnum base revolvers
export type AkimboHand = "left" | "right";
export function isAkimboWeapon(weaponId:string,grip:string|null|undefined):boolean {
  return grip===AKIMBO_GRIP_ID &&
    (AKIMBO_WEAPON_IDS as readonly string[]).includes(weaponId);
}
/** The live server is authoritative for whether Akimbo is equipped.
 * When a client's loadout is stale (e.g. a swapped preset or an old packet),
 * fall back to the regular global shot cadence instead of silently discarding
 * EVERY shot with an unexpected hand flag. This does not grant two-gun cadence
 * to an unequipped weapon: independent clocks require server-verified Akimbo. */
export function authorizedAkimboHand(
  serverAkimbo: boolean,
  requestedHand: string | undefined,
): AkimboHand | undefined {
  return serverAkimbo && (requestedHand === "left" || requestedHand === "right")
    ? requestedHand : undefined;
}
export function isBastionAkimbo(weaponId:string,grip:string|null|undefined):boolean {
  return weaponId==="pistol_bastion"&&isAkimboWeapon(weaponId,grip);
}
/** Effective dual magazine capacity is always even; each hand owns half. */
export function akimboHandCapacity(combinedMagSize:number):number {
  return Math.max(1,Math.floor(combinedMagSize/2));
}
/** Pump gun's fore-end travels rearward and returns after its own last shot.
 * The other hand is never delayed by this animation. */
export function akimboPumpStroke(msSinceShot:number):number {
  if(msSinceShot<95||msSinceShot>485)return 0;
  const t=(msSinceShot-95)/390;
  return t<.43 ? Math.sin(Math.PI/2*t/.43) :
    Math.cos(Math.PI/2*(t-.43)/.57);
}
/** The listed combined fire rate counts shots from BOTH guns. Each cylinder
 * therefore has its own two-bullet-equivalent recovery time. A shot from the
 * other hand never delays it, even when both triggers arrive on the same frame. */
export function akimboHandIntervalMs(combinedFireRate: number):number {
  return 2000 / Math.max(.01,combinedFireRate);
}
export function akimboHandReady(ammo:number,lastHandShot:number,now:number,
  combinedFireRate:number,tolerance=.9):boolean {
  return ammo>0 && now-lastHandShot>=akimboHandIntervalMs(combinedFireRate)*tolerance;
}
/** Both revolvers drop below the camera frame together, remain out while refreshed,
 * then return simultaneously. No third hand or sequential swing-out cylinder. */
export function akimboReloadDip(progress:number):number {
  const p=Math.max(0,Math.min(1,progress));
  const smooth=(v:number)=>v*v*(3-2*v);
  if(p<.20)return smooth(p/.20);
  if(p<.76)return 1;
  return 1-smooth((p-.76)/.24);
}
/** Hand crosses to the opposite hip during the holster/draw half of the shared swap. */
export function akimboCrossDrawAmount(progress: number, incoming: boolean): number {
  const p = Math.max(0, Math.min(1, progress));
  return incoming ? 1 - p : p;
}

/** Standard crossbow bolts are paced by their nocking cycle rather than a
 * second fire-rate throttle. Reclaimed bolts use a quick nock, but never
 * increase stock magazine capacity. Shared by client and authoritative server. */
export function crossbowReloadCycleMs(
  standardSeconds: number, quickSeconds: number, reclaimed: boolean,
  durationMultiplier = 1,
): number {
  return Math.max(150, (reclaimed ? quickSeconds : standardSeconds) * 1000 *
    Math.max(0.1, durationMultiplier));
}

/** Only an actual single-bolt chamber is paced entirely by re-nocking.
 * Two-bolt magazines retain their separate inter-shot cooldown. */
export function crossbowReloadControlsCadence(magazineSize: number): boolean {
  return magazineSize === 1;
}

/** Shared, deterministic helpers for special weapons (safe for browser and Node). */
export const FAN_HAMMER_RATE_MULTIPLIER = 1.85;
export const FAN_HAMMER_FIRE_RATE = 5.5;
export const FAN_HAMMER_SPREAD_MULTIPLIER = 5;
export function fanHammerIntervalMs(): number { return 1000 / FAN_HAMMER_FIRE_RATE; }
/** Fanning applies only to the Bastion's dedicated grip, never all revolvers. */
export function isFanHammer(weaponId: string, grip: string | null | undefined): boolean {
  return weaponId === "pistol_bastion" && grip === "grip_fan_hammer";
}

/** The Executioner and future en-bloc magazine weapons may only reload when empty. */
export function canStartWeaponReload(stats: { reloadOnlyWhenEmpty?: boolean }, ammoInMag: number): boolean {
  return !stats.reloadOnlyWhenEmpty || ammoInMag <= 0;
}
/** Special-weapon shape comes from the same contract as the authored weapon JSON.
 * Keep actual mechanics here; don't duplicate schema field declarations.
 */
export type WeaponSpecial = NonNullable<import("./catalog-contract").WeaponCatalogDef["special"]>;
export type HeatConfig = Extract<WeaponSpecial,{kind:"heat"}>;
export type ArcConfig = Extract<WeaponSpecial,{kind:"arc"}>;
export type BoltConfig = Extract<WeaponSpecial,{kind:"bolt"}>;
export type ThrowingKnifeConfig = Extract<WeaponSpecial,{kind:"throwing_knife"}>;
export interface HeatState { heat: number; lastShotAt: number; locked: boolean; }
export const freshHeat = (): HeatState => ({ heat: 0, lastShotAt: -Infinity, locked: false });
export function coolHeat(state: HeatState, config: HeatConfig, elapsedSeconds: number, nowMs: number): HeatState {
  const coolAfter = Math.max(0, nowMs - state.lastShotAt - config.coolDelayMs);
  const elapsedMs = Math.max(0, elapsedSeconds * 1000);
  const effectiveMs = Math.min(elapsedMs, coolAfter);
  const heat = Math.max(0, state.heat - config.coolPerSecond * effectiveMs / 1000);
  return { ...state, heat, locked: state.locked && heat > config.resumeAt };
}
export function addHeat(state: HeatState, config: HeatConfig, nowMs: number, extraHeat = 0): HeatState | null {
  if (state.locked || state.heat >= config.overheatAt) return null;
  const heat = Math.min(config.overheatAt, state.heat + config.heatPerShot + Math.max(0,extraHeat));
  return { heat, lastShotAt: nowMs, locked: heat >= config.overheatAt };
}
/** The heat a single shot adds, before any Precision Charge bonus. */
export function heatAddedPerShot(config: HeatConfig): number {
  return Math.max(0, config.heatPerShot);
}
/**
 * True when a shot fired at the CURRENT heat would trip the overheat lockout.
 *
 * The lockout is what forces the vent. Heat weapons must therefore be allowed
 * to finish at a non-lethal temperature: the conversion weapons (Hailstrom with
 * Overdrive, Electron with Precision Charge) keep a real magazine and fire on
 * that magazine, so a hard heat stop in the middle of a belt is indistinguishable
 * from "the gun ran out of ammo and reloaded itself". The last shot that would
 * reach overheatAt is discarded, and three shots' worth of headroom is reserved
 * so the player can keep firing until the gauge visibly tops out.
 */
export function shotWouldOverheat(state: HeatState, config: HeatConfig, extraHeat = 0): boolean {
  return state.heat + heatAddedPerShot(config) + Math.max(0, extraHeat) >= config.overheatAt;
}
/** How long a topped-out heat CONVERSION waits before it vents itself. Short
 *  enough to read as an automatic action, long enough that the player sees the
 *  gauge reach the top first. */
export const HEAT_CONVERSION_VENT_DELAY_MS = 380;
/**
 * Cooling delay left before the passive cool-down begins, in ms.
 *
 * This is also the burst-firing reward window: stopping fire inside the delay
 * keeps the gauge below the vent threshold, so controlled bursts never trigger
 * the vent while a held trigger does.
 */
export function heatCooldownRemainingMs(state: HeatState, config: HeatConfig, nowMs: number): number {
  return Math.max(0, config.coolDelayMs - Math.max(0, nowMs - state.lastShotAt));
}
export interface ArcCandidate { id: string; pos: readonly [number, number, number]; alive: boolean; team: string; protected?: boolean; }
/** Select the closest eligible chain target, respecting teams, cover and hit history. */
export function nextArcTarget(
  from: ArcCandidate, candidates: ArcCandidate[], visited: ReadonlySet<string>,
  radius: number, sameTeamCanBeHit: boolean,
  hasLineOfSight: (from: ArcCandidate, to: ArcCandidate) => boolean,
): ArcCandidate | null {
  let closest: ArcCandidate | null = null;
  let distance = radius;
  for (const c of candidates) {
    if (!c.alive || c.protected || visited.has(c.id) || (!sameTeamCanBeHit && c.team === from.team)) continue;
    const d = Math.hypot(c.pos[0] - from.pos[0], c.pos[1] - from.pos[1], c.pos[2] - from.pos[2]);
    if (d <= distance && hasLineOfSight(from, c)) { closest = c; distance = d; }
  }
  return closest;
}

/**
 * Burst cadence is faster than the displayed rate, but no longer 3x faster.
 * DMRs have a deliberately slower precision cadence. Both the client
 * simulation and authoritative server must use this same interval.
 *
 * fireRate measures inter-burst recovery / nominal shots per second.
 */
export const HYPERBURST_INTRA_BURST_MULTIPLIER = 4.0;
export function burstShotIntervalMs(fireRate: number, category: string, hyperburst = false): number {
  const intraBurstMultiplier = category === "dmr" ? 1.25
    : hyperburst ? HYPERBURST_INTRA_BURST_MULTIPLIER : 1.65;
  return 1000 / Math.max(0.1, fireRate * intraBurstMultiplier);
}

/** Feedback Loop's returning arc briefly disrupts ADS, but deals no return damage. */
export const FEEDBACK_LOOP_TASER_MS = 500;

/** The Feedback Loop grip REPLACES the arc chain with a taser on the victim it
 * already hit ("No chaining to other players"). Both the authoritative server
 * and the offline engine must skip their chain walk when this grip is fitted. */
export function arcChainsEnabled(grip: string | null | undefined): boolean {
  return grip !== "grip_feedback_loop";
}

/** CDP pulses after four direct enemy hits; pulse is HUD-only disruption. */
export const CDP_HITS_PER_PULSE = 4;
export const CDP_PULSE_RADIUS = 5.5;
export const CDP_FLASH_MS = 400;
export function advanceCdpHitCount(currentHits:number):{hits:number;pulse:boolean}{
  const next=Math.max(0,Math.floor(currentHits))+1;
  return next>=CDP_HITS_PER_PULSE?{hits:0,pulse:true}:{hits:next,pulse:false};
}

/** Drillcharge uses a two-round magazine and a Frag-sized impact blast.
 * Its detonation is the heaviest of the two impact charges: the round already
 * costs most of the magazine and must be spent through cover to pay off. */
export const DRILLCHARGE_BLAST_RADIUS = FRAG_BLAST_RADIUS;
export const DRILLCHARGE_BLAST_DAMAGE = 32;
export function drillchargeSplashDamage(distance:number):number{
  if(!Number.isFinite(distance)||distance<0||distance>=DRILLCHARGE_BLAST_RADIUS)return 0;
  return DRILLCHARGE_BLAST_DAMAGE*(1-distance/DRILLCHARGE_BLAST_RADIUS);
}

/** Longshot explosive payload bursts over the same Frag-sized footprint, with
 * damage falloff from the impact point. It sits below the Drillcharge. */
export const EXPLOSIVE_PAYLOAD_BLAST_RADIUS = FRAG_BLAST_RADIUS;
export const EXPLOSIVE_PAYLOAD_BLAST_DAMAGE = 24;
export function explosivePayloadSplashDamage(distance:number):number{
  if(!Number.isFinite(distance)||distance<0||distance>=EXPLOSIVE_PAYLOAD_BLAST_RADIUS)return 0;
  return EXPLOSIVE_PAYLOAD_BLAST_DAMAGE*(1-distance/EXPLOSIVE_PAYLOAD_BLAST_RADIUS);
}

/** Electron precision conversion: heat and charge are ONE property.
 *
 * There is no second bar and no second timer. Holding the sight with the
 * Precision Charge grip pushes the weapon's own heat up the same track a
 * hipfire shot fills; whatever that track reads when the shot leaves is both
 * how much damage the shot deals and how close the emitter is to blowing. At
 * the top of the track the shot is lethal, and firing it dumps the rest of the
 * gauge: the weapon is left overheated and must cool before it can charge
 * again. Hipfire and quick-ADS taps add a few points each, so sustained
 * semi-auto stays at base damage and never cooks the gun.
 *
 * Without the grip the Electron is the catalog's ordinary full-auto rifle: it
 * builds heat on every shot, ADS or hipfire, and vents when the track fills.
 */
export const PRECISION_CHARGE_FULL_MS = 1200;
export const PRECISION_CHARGE_MAX_DAMAGE_MULTIPLIER = 3.8;
/** Top of the track that still reads as "charged but not blown". */
export const PRECISION_CHARGE_FULL_HEAT = 96;
/** Charge rate, expressed in the same units as every other heat source. */
export const PRECISION_CHARGE_HEAT_PER_SECOND = PRECISION_CHARGE_FULL_HEAT / (PRECISION_CHARGE_FULL_MS / 1000);
/** What one hipfire or quick-ADS tap adds to the same track: a fifth of a full
 * charge at most, so a tapping player never approaches lethal damage. */
export const PRECISION_CHARGE_SHOT_HEAT = 2;
/** Recovery imposed after the charged shot leaves (the emitter is blown). */
export const PRECISION_CHARGE_LOCKOUT_MS = 2600;

/** The track reading after `heldMs` of held sight, from a `heat` of heat. */
export function precisionChargeHeatForHold(heldMs: number, heat: number): number {
  const held = Number.isFinite(heldMs) ? Math.max(0, Math.min(PRECISION_CHARGE_FULL_MS, heldMs)) : 0;
  const charged = PRECISION_CHARGE_HEAT_PER_SECOND * (held / 1000);
  const base = Number.isFinite(heat) ? Math.max(0, heat) : 0;
  return Math.max(0, Math.min(PRECISION_CHARGE_FULL_HEAT, Math.max(base, charged)));
}
/** Charge level as a 0..1 read-out of the heat track. */
export function precisionChargeProgress(heat: number): number {
  if (!Number.isFinite(heat)) return 0;
  return Math.max(0, Math.min(1, heat / PRECISION_CHARGE_FULL_HEAT));
}
/** Damage multiplier for the heat the shot is fired at. A top-of-track shot is
 * explicitly lethal (>=100 raw damage before range falloff). */
export function precisionChargeMultiplier(heat: number): number {
  return 1 + (PRECISION_CHARGE_MAX_DAMAGE_MULTIPLIER - 1) * precisionChargeProgress(heat);
}
/** True when this heat level fires the lethal shot and blows the track. */
export function precisionChargeConsumesLockout(heat: number): boolean {
  return Number.isFinite(heat) && heat >= PRECISION_CHARGE_FULL_HEAT - 0.5;
}

/** Flash Breacher rearm time. Shared by the offline tick and the server so the
 * HUD countdown always matches the authoritative rearm. */
export const FLASH_BREACHER_REARM_MS = 7000;
/** Flash Breacher visual/bot-disorientation duration while rearming. */
export const FLASH_BREACHER_FLASH_MS = 850;

/** Suppression System: near-miss buildup lives on the shared 0..100 scale. */
export const SUPPRESSION_TRIGGER_VALUE = 100;
export const SUPPRESSION_DECAY_PER_SECOND = 22;
export const SUPPRESSION_GAIN_PER_NEAR_MISS = 17;
export const SUPPRESSION_EFFECT_MS = 620;
