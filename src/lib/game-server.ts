import {squadIntent} from "./squad-coordination";
import { isStealthBarrel } from "./weapon-fire-rules";
import { applyDamageFactors, resolveHealthDamage, resolveEliminationState } from "./combat-damage-rules";
import { resolveRespawnState, respawnDelayForMode } from "./respawn-rules";
import { resolveFrontierBotWeaponFallback } from "./bot-weapon-selection";
import { resolveBotPursuitSpeed, botFaceTravelYaw, botStuckIntent, botKeepClimbRoute, botRidingLadder } from "./bot-movement-rules";
import { cloneFrontierLoadout, frontierDropWeapon } from "./frontier-loadout-drops";
import { operationById, nextOperation, createOperationState, tickOperation, damageOperationEscort, operationSite, operationEncounter, operationConfigValid, operationAwarenessMultiplier, operationCartTransport, operationCartCollider, type OperationState } from "./operations";
import { survivalRoleForSlot, survivalRoleHealthMultiplier, survivalFrontalArmor, tickSurvivalSpecialists, createSurvivalObjective, tickSurvivalObjective, SURVIVAL_ROLE_INFO, type SurvivalActor, type SurvivalObjective } from "./survival-encounters";
import { survivalPauseActive, survivalFirstChoiceDeadline, remainingSurvivalUpgradeSeconds } from "./survival-pause";
import { blastCanDamage, blastDistance, blastExposureDistance, blastUnobstructed } from "./explosion-damage-rules";
import { coverPanels, coverPlacement, coverIdForBox, coverNextHp, coverExplosionDamage, coverBlastContact, DEPLOY_COVER_HP, DEPLOY_COVER_LIFETIME_MS, DEPLOY_COVER_PREFIX, type DeployedCover } from "./deployable-cover";
import { rechargeTactical, spendTactical, reloadDurationMultiplier, recoilMultiplier, scavengerAmmoAmount, sprintDrainMultiplier, explosiveDamageMultiplier, tacticalDebuffMultiplier, isExplosiveDamageSource, type TacticalStock } from "./perks";
import { botPerkForMode, botPrimaryForMode, botWonderForMode, botSecondaryPrimary, botMovementPerkMultiplier, botAwarenessPerkMultiplier, botAttachmentsForMode, botActiveAttachments, botMagazineCapacity, emptyBotAttachments } from "./bot-loadouts";
import {reactorObjective,objectiveDistance} from "./map-objectives";
import {chooseSpawn,spawnClear} from "./spawn-selection";
import {botOperativeSkinId, BOT_OPERATIVE_SKINS, SURVIVAL_BOSS_SKIN_ID, bossShockwaveCharge} from "./bot-appearances";
import {applyLinkedWallDamage,floodgateDamageTarget,FLOODGATE_CORE_ID,floodgateWaterEffect,floodgateRouteNeedsDetour,whiteoutVisibility} from "./map-battle-events";
import {setFloodgateFreightStage,floodgatePathHazards} from "./floodgate-topple";
import { clusterShots, clusterDamage, clusterLifetime, CLUSTER_ID, CLUSTER_MAX_DAMAGE, type ClusterVolley } from "./cluster-grenades";
import { RIOT_SHIELD_ID, RIOT_SHIELD_HP, RIOT_SHIELD_RECHARGE_MS, rayRiotShield, damageRiotShield, shieldBlocksFire, hitRiotShield, tickRiotShield, accelerateRiotShield, riotBashProfile, RIOT_BASH_KNOCKBACK } from "./riot-shield";
import { usesWonderCharges } from "./game-data";
import { resolveMatchLoadout } from "./match-loadout";
import { bountyAward, bountyReconcile, bountyValue, createBountyState, type BountyState } from "./bounty-rules";
import { cosmeticShopOwnership } from "./cosmetics";
import { parseWeaponSetups } from "./weapon-setups";
import { wonderModuleEffects, validWonderModule, validWonderFinish, validWonderKillEffect } from "./wonder-expansion";
import { harbingerTuning, harbingerTargets, harbingerRayHit, harbingerPlacement, HARBINGER_INTERVAL_MS, HARBINGER_SCAN_INTERVAL_MS } from "./harbinger-drone";
import { wonderConeHit, seismicPulseHit, seismicPushPosition, ripperSegments, CHRONO_ANCHOR_MS, PHANTOM_DURATION_MS, CRYO_SLOW_MS, CRYO_SLOW_FACTOR, mechTuning, phantomSpawnPosition, phantomTravelPosition, juggernautDropPoint, crushesAtLanding, JUGGERNAUT_DROP_MS, JUGGERNAUT_ACTIVE_MS, JUGGERNAUT_MINIGUN_RATE, JUGGERNAUT_SHOTGUN_RATE, JUGGERNAUT_SWARM_RATE } from "./wonder-abilities";
import { db } from "./db";
import { roomMapCandidates, roomTeamSizeForMap, winningRoomMap } from "./room-flow";
import { recommendedTeamSize, type RoomStatus, isValidKillConfirmedTagLifetimeMs, killConfirmedTagExpiresAt } from "./game-protocol";
import {ORBITAL_REAPER_ID,orbitalRecordKill,orbitalCanClaim,orbitalGravity,orbitalBotShouldContest,orbitalBotDeckGoal,ORBITAL_RULES_VERSION,ORBITAL_PULSE_DAMAGE,ORBITAL_PULSE_RADIUS,orbitalPulseTargets,orbitalReaperEquipped,ORBITAL_REAPER_SPEED_MULTIPLIER} from "./orbital-reactor";
import { advanceMatchElapsed } from "./match-clock";
import { insideSearchDestroySite, createHardpointState, tickHardpoint, hardpointObjectiveContributors, hardpointZonesForMap, createSearchDestroyState, beginNextSearchDestroyRound, tickSearchDestroy, applySearchDestroyAction, dropSearchDestroyBomb, releaseSearchDestroyPlayer, frontierWeaponIdAllowed, frontierReserveAmmo, distributedObjectivePosition, selectSearchDestroyCarrier, selectSearchDestroyCarrierOrAny, searchDestroySitesForMap, SEARCH_DESTROY_RULES, type HardpointState, type SearchDestroyState, type SearchDestroySite } from "./game-mode-rules";
import { fullWonderCharges, drainedWonderCharges, tickWonderCharges, spendWonderCharge, spendHellfireFuelOnShot, accelerateWonderCharge, refundWonderCharge, type WonderChargeState } from "./wonder-charge";
import { frontierLoadoutForPreset, isFrontierLoadoutPresetId } from "./frontier-loadouts";
import { selectSmartTarget, selectSmartTargets, SMART_MAX_TAGS, SMART_TAG_MS, HELLFIRE_FUEL_STEP_MS, inFlameCone, sludgeMovementFactor } from "./wonder-tech";
import { corrosionImpactDamage, corrosionTickDamage, corrosionImpactDistance, CORROSION_DURATION_MS, CORROSION_TICK_MS } from "./corrosion-damage";
import { stormPelletDirections, traceStormPellet, stormMinePosition, stormMineInReach, stormEnemy, stormTargetPoint, nextStormChainTarget, STORM_MINE_ARM_MS, STORM_MINE_LIFETIME_MS, STORM_MINE_TARGET_COOLDOWN_MS, STORM_MAX_MINES_PER_OWNER, STORM_MAX_DIRECT_HITS_PER_TARGET, STORM_DIRECT_DAMAGE, STORM_MINE_DAMAGE, STORM_CHAIN_JUMPS, STORM_MINE_JUMPS, STORM_CHAIN_DECAY, STORM_MINE_CHAIN_RADIUS, type StormVictim } from "./stormweaver";
// ============================================================================
// VANGUARD OPS — Game Server (socket.io) on port 3003
// Authoritative match host: player sync, server-side hit detection, bot AI,
// FFA & TDM scoring, respawns, match end. Path is "/" (Caddy gateway rule).
// Started inside the Next.js process via src/instrumentation.ts so it stays
// alive as long as the dev server (the sandbox reaps detached processes).
// ============================================================================
import { canHearGunshot, friendlyOnRadar, radarExpiresAt, radarDurationMs } from "./radar";
import { normalizeTimeOfDay, timeOfDayBotVisionMultiplier } from "./time-of-day";
import { equipmentById, tacticalSupplyAfterKitChange, SMOKE_GRENADE_DURATION_MS, STIM_HEAL_AMOUNT } from "./equipment";
import { TASER_ADS_BLOCK_MS, TASER_HIPFIRE_SPREAD_MULTIPLIER, isTaserAdsBlocked, flashFacingExposure, taserMovementJitter, MINE_TRIGGER_RADIUS, MINE_SPLASH_RADIUS, groundMineImpact, mineContactPoint, closestShotMine, mineOwnerActive, fragDamage, flashDurationMs, mineSplashDamage, tacticalDirectDamage, survivalNonLethalTaserDamage } from "./tactical-balance";
import { botTacticalForArchetype, survivalBotTactical, botTacticalCanUse, planBotTacticalThrow } from "./bot-tactical";
import { tacticalGrenadePath } from "./tactical-grenades";
import type { TimedProjectilePath } from "./bouncing-projectile";
import { shouldCreateScavengerDrop, canCollectScavengerDrop } from "./scavenger-pickups";
import { chooseQuickMeleeTarget, quickMeleeProfile } from "./quick-melee";
import { THROWING_KNIVES_ID, THROWING_KNIFE_RANGE, fullThrowingKnives, isThrowingKnife, spendThrowingKnife, tickThrowingKnives, throwingKnifeRemainingMs, type ThrowingKnifeCharges } from "./throwing-knives";
import { rayCombatantHit } from "./combat-hitboxes";
import { type BodyRayContact } from "./body-penetration";
import { resolveMaterialPenetrationShot, traceCoverPenetration } from "./cover-penetration";
import { occludesShots } from "./ballistic-material-visuals";
import { damageBallisticCoverOnShot, damageBallisticCoverFromExplosion } from "./material-cover-damage";
import { launcherSplashFactor, launcherBlastVisibilityOrigin, launcherSplashContact } from "./launcher-effects";
import { automaticBloom } from "./automatic-spread";
import { firingMotionFactor, spreadShotDirection, shotBloomIncrease, shotSpread } from "./weapon-accuracy";
import { dragonBreathIgnition,dragonBreathVisualUntil } from "./incendiary-status";
import { botCombatDecision, botPatrolSprint, botShotSpread } from "./bot-combat-posture";
import { shotgunPelletDirection } from "./shotgun-pattern";
import { botRememberSighting, botInvestigation, botCanHearNoise, botRememberNoise, botRememberHit, botAlertInvestigation, type BotNoise, type BotAlert, type BotSighting } from "./bot-awareness";
import { botArchetypeForSlot, botArchetypeForCategory, botArchetypeWeapon, botArchetypeWeapons, BOT_ELIGIBLE_WEAPONS, FRONTIER_BOT_PRESET_BY_ARCHETYPE, botPersonality, botArchetypeHighGroundChance, type BotArchetype } from "./bot-archetypes";
import { botTactics, botDetectionRange, botWantsCombatJump, botCornerScan } from "./bot-difficulty";
import { botAirStep, botHasJumpClearance } from "./bot-physics";
import { botMoveMultiplier, botTurnLerp, botDecisionDelay, botReactionDelay, botAimDriftMultiplier } from "./bot-difficulty";
import { survivalEnemyCount, regenDelayMs, SCAVENGER_DROP_LIFETIME_MS, SCAVENGER_PICKUP_RADIUS, SCAVENGER_PICKUP_ARM_MS } from "./perks";
import { EXPLO_FUSE_MS, EXPLO_RADIUS, EXPLO_DAMAGE, explonandoDamage, explonandoCanHit } from "./explonando";
import { calculateThrowPath } from "./throw-trajectory";
import { buildGunGameWeapons, buildGunGameAttachments, normalizeGunGameConfig, canCompleteGunGame } from "./gun-game";
import { canStartWeaponReload, crossbowReloadCycleMs, crossbowReloadControlsCadence, isFanHammer, FAN_HAMMER_FIRE_RATE, FAN_HAMMER_SPREAD_MULTIPLIER } from "./weapon-mechanics";
import { botReloadDurationMs, incrementalReloadStepMs, playerReloadWindowMs, shouldBotSmartReload, weaponReloadDurationMs } from "./weapon-reload-rules";
import { weaponFireIntervalMs, weaponShotReady } from "./weapon-fire-rules";
import { chooseBotPatrolPoint, botPatrolDistance } from "./bot-patrol";
import { botNextWaypoint, botHighGroundWaypoint, botEntersHazard, botMapRouteGoal } from "./bot-routing";
import { BotRouteBudget, botRouteJitter } from "./bot-performance-budget";
import {mapCoverIndex,invalidateMapCoverIndex} from "./map-cover-index";
import {ActorSpatialIndex} from "./actor-spatial-index";
import {PerformanceSamples} from "./performance-samples";
import {cityHighGroundGoals,surfaceHighGroundGoals,mergeHighGroundGoals,chooseCityHighGroundGoal,cityHighGroundStep,type HighGroundGoal} from "./city-high-ground";
import { turretCanTrack, turretCanAttack, turretDeployPosition, TURRET_DAMAGE, TURRET_INTERVAL_MS, TURRET_LIFETIME_MS, TURRET_MUZZLE_HEIGHT, TURRET_HP } from "./turret-rules";
import { MOVEMENT, SPRINT_STAMINA, BAYONET_CHARGE_TURN_LIMIT, BAYONET_CHARGE_COOLDOWN_MS, clampBayonetChargeYaw, sprintRecoverySpreadMultiplier } from "./movement-rules";
import { createCtfFlags, ctfDrop, ctfTouch, ctfReturnExpired, ctfBotIntent, ctfStairWaypoint, ctfDefenderScanYaw, ctfEngageThreat, ctfResetMs, ctfBase, ctfHome, flagAtHome, otherFlag, CTF_SPEED_MULTIPLIER, ctfCarrierWeaponSpeed, type CtfFlags, type FlagTeam } from "./ctf-rules";
import { gravityTravelMs, gravityPullOffset, gravityBlastDamage, gravityImpact, gravityTargetDistance, GRAVITY_WELL_DURATION_MS } from "./gravity-well";
import { accumulateDamageContribution, countEligibleAssists, type Contribution } from "./combat-assists";
import { isFlagDefenseKill } from "./match-bonus-tracking";
import { createServer, type Server as HttpServer } from "http";
import { getSurvivalProgress, getOrCreatePlayer } from "./player-service";
import { normalizeSurvivalTier, survivalUnlocked, survivalWaveMutators, survivalWavesCleared, survivalBotDifficulty, survivalPrepSeconds } from "./survival";
import { chooseSurvivalUpgrade, generateSurvivalUpgradeChoices, survivalUpgradeDue, survivalIncomingMultiplier, survivalOutgoingMultiplier, survivalKillReward, survivalWaveHealing, survivalRegenDelayMultiplier, survivalRegenRateMultiplier, survivalReloadMultiplier, canUseSelfRevive, SURVIVAL_SELF_REVIVE_MS, SURVIVAL_SELF_REVIVE_HP, type SurvivalUpgradeOffer, type SurvivalUpgradeRanks, type SurvivalUpgradeId } from "./survival-upgrades";
import { coolHeat, addHeat, freshHeat, nextArcTarget, burstShotIntervalMs, FEEDBACK_LOOP_TASER_MS, arcChainsEnabled, CDP_PULSE_RADIUS, CDP_FLASH_MS, advanceCdpHitCount, DRILLCHARGE_BLAST_RADIUS, DRILLCHARGE_BLAST_DAMAGE, drillchargeSplashDamage, EXPLOSIVE_PAYLOAD_BLAST_RADIUS, EXPLOSIVE_PAYLOAD_BLAST_DAMAGE, explosivePayloadSplashDamage, precisionChargeMultiplier, precisionChargeConsumesLockout, precisionChargeHeatForHold, PRECISION_CHARGE_SHOT_HEAT, PRECISION_CHARGE_LOCKOUT_MS, FLASH_BREACHER_REARM_MS, akimboHandReady, isAkimboWeapon, authorizedAkimboHand, shotWouldOverheat, type HeatConfig, type HeatState, type ArcCandidate } from "./weapon-mechanics";
import { Server } from "socket.io";
import type {
  C2S, S2C, PlayerNet, GameMode, MatchConfig, SnapshotPlayer, KillFeedEntry,
  LoadoutWire, Vec3, MapId, MapDef, RoomSummary, CreateRoomConfig, TeamSize,
  BotDifficulty, KillDifficulty, KillConfirmedTag, CoverBox,
} from "./game-protocol";
import {
  getMap, rayBox, rayCapsule, PLAYER_RADIUS, PLAYER_HEIGHT, EYE_HEIGHT, MAX_HEALTH, RESPAWN_DELAY_MS, DEFAULT_CONFIG,
  SURVIVAL_RESPAWN_MS, survivalWaveBotCount, survivalWaveHealthMul, survivalWaveDamageMul,
  roomCapacity, mapAllowedForMode, teamSizeAllowed, teamSizesForMap, KC_PICKUP_RADIUS, killConfirmedPickupPoints, GUN_GAME_PROGRESSION, GUN_GAME_TYPE_PROGRESSION, GUN_GAME_TYPE_PROGRESSION_FALLBACK, isFreeForAllMode,
} from "./game-protocol";
import {
  weaponById, computeEffectiveStats, compatibleAttachments, effectiveHeatConfig, heatVentDurationMs, damageAtRange, maxWeaponHitRange, projectileSplashRadius, WEAPONS, isPrimaryWeaponCategory, weaponSupportsCharm, type AttachmentSlot, type WeaponStats,
} from "./game-data";
import {
  makeEnvironmentMap, moveEnvironmentCover, breakEnvironmentWall,
  environmentPosition, withinEnvironment, spikesActive, closestCoverHit, withinLava, lavaAt, LAVA_DEATH_SOURCE,
} from "./dynamic-environment";
import {
  botGroundHeight, botMoveBlocked as blocksBotMotion,
  resolveBotOverlap, botNextFeetY, botLadderClimb,
} from "./bot-physics";
import { createOnlineMatchToken, resolveSocketPlayerKey } from "./auth";
import { SlidingWindowLimiter } from "./rate-limit";
import {
  MAX_ACTIVE_ROOMS,
  DEFAULT_RELOAD_GRACE_MS,
  clampPlayerMovementStep,
  isAllowedSocketOrigin,
  isReloadLocked,
  sanitizeArenaPosition,
  validateShotRay,
} from "./server-authority";

const httpServer: HttpServer = createServer();
const io = new Server(httpServer, {
  path: "/",
  cors: {
    origin: (origin, callback) => {
      callback(null, isAllowedSocketOrigin(origin));
    },
    methods: ["GET", "POST"],
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

const socketMsgLimiter = new SlidingWindowLimiter(140, 1000);
const socketChatLimiter = new SlidingWindowLimiter(5, 5000);
const socketRoomCreateLimiter = new SlidingWindowLimiter(6, 60_000);

// ---- Room / match state -----------------------------------------------------
interface BotAI {
  targetId: string | null;
  lastSighting?: BotSighting | null;
  lastAlert?: BotAlert | null;
  nextHearingAt?: number;
  lastNoiseStepAt?: number;
  investigationLookAt?: Vec3 | null;
  wanderTarget: Vec3;
  nextShotAt: number;
  nextDecisionAt: number;
  ammoInMag: number;
  frontierAmmoRemaining?: number;
  reloadingUntil: number;
  strafeDir: number;
  moveSpeed: number;
  sprinting?: boolean;
  aiming?: boolean;
  // ---- Humanization (mirrors the offline engine) ----
  acquiredTargetAt: number;
  skill: number;
  burstShotsLeft: number;
  burstEndsAt: number;
  sprayDriftYaw: number;
  sprayDriftPitch: number;
  lastFiredAt: number;
  aimErrorYaw: number;
  aimErrorPitch: number;
  nextAimErrorAt: number;
  // The resolved difficulty for this bot (never "mixed" — that's rolled at
  // spawn time into one of easy/normal/hard/veteran). Used for rewards scaling.
  difficulty: Exclude<BotDifficulty, "mixed">;
  archetype: BotArchetype;
  secondaryAmmoInMag?: number;
  nextWeaponSwitchAt?: number;
  wonderEquippedUntil?: number;
  wonderReturnWeaponId?: string;
  ctfGuarding?: boolean;
  idleLookYaw?: number;
  boss?: {phase:number;nextPhaseAt:number;nextSkillAt:number};
  // ---- Stuck detection / recovery (mirrors the offline engine) ----
  // Tracks when the bot started being stuck (ms timestamp). 0 = not stuck.
  // Each tick we measure how far the bot moved since lastPosX/lastPosZ; if it
  // barely moved (< 0.05 units) despite having a movement intent, we mark it
  // stuck. If still stuck after 1.2s, force a recovery (new wander target +
  // sideways nudge) so bots never jam forever against a wall/corner.
  stuckSince: number;
  nextRouteAt?: number;
  routeWaypoint?: Vec3 | null;
  /** True while the bot is holding a ladder rung this tick. */
  climbingLadder?: boolean;
  /** True when this tick computed a non-zero horizontal movement input.
   *  Stuck detection only fires on a bot that *meant* to move. */
  moveIntent?: boolean;
  /** Timestamp of the last health drop; drives dodge-jump decisions. */
  lastHurtAt?: number;
  /** Health at the end of the previous tick, to detect incoming damage. */
  lastKnownHealth?: number;
  /** Next time a combat jump may be re-rolled (one deliberate roll per window). */
  nextJumpRollAt?: number;
  /** After a perch attempt fails, bots explore ground level before trying again. */
  highGroundCooldownUntil?: number;
  wantsHighGround?:boolean;
  highGroundPatrol?:HighGroundGoal|null;
  highGroundExpiresAt?:number;
  lastPosX: number;
  lastPosZ: number;
  nextCombatJumpAt?:number;
  cornerUntil?:number;
  nextCornerAt?:number;
  envJumpVelocityY?: number;
  envLaunchX?: number;
  envLaunchZ?: number;
}

interface Room {
  mapVotes?: Record<string, MapId>;
  mapCandidates?: MapId[];
  resultsReady?: Set<string>;
  roundNumber?: number;
  hardpointState?: HardpointState;
  hardpointPlayerObjectiveMs: Map<string, number>;
  searchDestroyState?: SearchDestroyState;
  searchDestroyPlayerActions: Map<string,{plants:number;defuses:number}>;
  frontierAmmoRemaining?: Map<string,number>;
  droppedWeapons: Map<string,{id:string;ownerId:string;weaponId:string;slot:"primary"|"secondary";skinId:string;attachments:Record<string,string|null>;ammoRemaining:number;pos:Vec3;expiresAt:number;loadout:LoadoutWire}>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  id: string;
  mode: GameMode;
  config: MatchConfig;
  map: MapDef;
  players: Map<string, PlayerNet>;     // human (keyed by socket id)
  sockets: Map<string, string>;        // socketId -> playerId (same for humans)
  bots: Map<string, PlayerNet & { ai: BotAI; loadout: LoadoutWire }>;
  loadouts: Map<string, LoadoutWire>;  // playerId -> loadout
  pendingLoadouts: Map<string, LoadoutWire>; // applied only on the next respawn/recovery
  playerKeys: Map<string, string>; // stable key from authenticated join request
  assists: Map<string, number>;        // playerId -> successful team assists
  damageContributions: Map<string, Map<string, Contribution>>; // victimId -> allies recently damaging victim
  scores: Map<string, number>;         // playerId -> kills
  teamScores: { red: number; blue: number };
  /** Most Wanted: the marked operative and when the mark started. */
  bounty?: BountyState;
  flags: CtfFlags;
  overtime: boolean;
  orbitalCharge:number;
  orbitalHolders:Set<string>;
  tags: Map<string, KillConfirmedTag>; // Kill Confirmed, one collectible per enemy death
  tagConfirmations: Map<string, number>; // individual enemy tag pickups
  tagDenials: Map<string, number>;       // individual friendly tag pickups
  startTime: number;
  timeLeft: number;
  elapsedSeconds?: number;
  ended: boolean;
  // Lobby state machine: "lobby" = host waiting to start (no tick, no bots);
  // "playing" = match in progress (tick running, bots active); "ended" = cleaned up.
  state: "lobby" | "playing" | "ended";
  tick: NodeJS.Timeout | null;
  // Not serialized: spreads CPU-heavy A* replans across server ticks.
  routeBudget?: BotRouteBudget;
  actorIndex?: ActorSpatialIndex<PlayerNet>;
  respawnTimers: Map<string, number>;
  // Players whose respawn delay expired but who have not clicked to respawn
  // yet. Nothing comes back automatically: the death screen asks first.
  awaitingRespawn: Map<string, number>;
  chat: { name: string; text: string; team: string; at: number }[];
  survivalObjective?: SurvivalObjective;
  // survival mode state
  wave: number;
  operation?: OperationState;
  waveActive: boolean;
  prepLeft: number;
  reinforcements: number;
  reinforcementsMax: number;
  downed: Set<string>;
  survivalRanks: Map<string, SurvivalUpgradeRanks>;
  survivalOffers: Map<string, SurvivalUpgradeOffer>;
  survivalUpgradeDeadline: number | null;
  survivalPauseStartedAt: number | null;
  survivalMenuPaused: boolean;
  survivalSelfReviveUntil: Map<string, number>;
  survivalSelfReviveUsedWave: Map<string, number>;
  survivalRerolls: Map<string, number>;
  survivalLastKillAt: Map<string, number>;
  survivalLastHeadshotKillAt: Map<string, number>;
  // ---- Room lobby metadata ----
  name: string;            // display name
  hostName: string;        // host's player name
  hostSocketId: string;    // socket id of the host (for transfer / permissions)
  teamSize: TeamSize;      // per-team size (3/5/7). FFA: total = teamSize*2.
  fillWithBots: boolean;   // bots occupy empty slots; replaced on human join
  password: string | null; // null = open room
  capacity: number;        // total combatant slots (humans + bots)
  botDifficulty: BotDifficulty;  // per-room bot skill ("mixed" rolls per bot at spawn)
  // ---- Gun Game progression (gungame mode only) ----
  // Per-player current tier index into the match's gun game progression.
  // Reset to 0 at match start; incremented on each kill (clamped to length-1).
  // The player's PlayerNet.weaponId is kept in sync with the progression.
  gungameProgress: Map<string, number>;
  // The per-match weapon list (resolved at match start from the TYPE-based
  // progression). Each slot is a specific weapon ID. This way, even if the
  // TYPE list is fixed (e.g. slot 4 is always "sniper"), the specific sniper
  // is randomly chosen when the match starts — so each match feels different.
  gungameWeapons: string[];
  gungameAttachments: import("./game-protocol").GunGameAttachmentKits;
  gungamePreset: "all" | "cqc" | "long_range" | "assault" | "smg" | "shotgun" | "dmr" | "sniper" | "lmg";
  gungameMultiplier: number;
  sprintState: Map<string, boolean>;
  /** Last server-received sprint frame; used to settle hipfire after release. */
  sprintLastAt: Map<string, number>;
  // ---- Pre-match countdown (server-side) ----
  // When > 0, the match is in a "get ready" phase. Bots are frozen (no AI, no
  // shooting). Human players can still move and look around. The countdown
  // ticks down in the tickRoom loop; when it hits 0, normal gameplay resumes.
  preMatchCountdown: number;
  environmentTime: number;             // seconds since the fight became active
  floodgateBreachAt: number|null;      // authoritative environment clock at dam failure
  environmentWalls: Map<string, number>;
  /** Per-room cover state; never mutate shared compiled map geometry. */
  materialCoverHp: Map<string, number>;
  materialCoverDestroyed: Set<string>;
  environmentCooldown: Map<string, number>;
  specialHeat: Map<string, HeatState & { updatedAt: number; ventUntil: number }>;
  cdpHits: Map<string, number>;
  wonderCharges: Map<string, WonderChargeState>;
  chronoAnchors:Map<string,{pos:Vec3;expiresAt:number}>;
  phantomDecoys:Map<string,{id:string;ownerId:string;pos:Vec3;spawnPos:Vec3;yaw:number;createdAt:number;expiresAt:number;count:number}>;
  cryoSlowUntil:Map<string,number>;
  mechDrops:Map<string,{id:string;ownerId:string;pos:Vec3;landAt:number;expiresAt:number;moduleId:string;landed:boolean;enteredBy?:string}>;
  playerMechs:Map<string,{dropId:string;moduleId:string;armor:number;minigunAmmo:number;secondaryAmmo:number;enteredAt:number;lastPrimaryAt:number;lastSecondaryAt:number;spinAt:number;expiresAt:number}>;
  clusterVolleys: Map<string, ClusterVolley & { done: Set<number>; dealt: Map<string,number> }>;
  adsStartedAt: Map<string, number>;
  lastMotionAt: Map<string, number>;
  /** Persistent energy mines created only by missed Stormweaver pellets. */
  stormMines: Map<string, {id:string; ownerId:string; ownerTeam:string; pos:Vec3; armedAt:number; expiresAt:number}>;
  stormMineCooldown: Map<string, number>;
  smartTags: Map<string, { id:string; expiresAt:number }[]>;
  hellfireUntil: Map<string, number>;
  wonderFields: Map<string, { id: string; ownerId: string; ownerTeam: string; weaponId: string; kind: "flame" | "sludge"; pos: Vec3; radius: number; expiresAt: number; tickAt: number }>;
  deathBombs: Map<string, { ownerId: string; ownerTeam: string; pos: Vec3; explodesAt: number }>;
  harbingerDrones: Map<string, {id:string; ownerId:string; ownerTeam:string; pos:Vec3; expiresAt:number; hp:number; moduleId:string; nextShotAt:number; nextScanAt:number; priorityId?:string}>;
  turrets: Map<string, { ownerId: string; ownerTeam: string; pos: Vec3; yaw: number; expiresAt: number; nextShotAt: number; hp: number; priorityId?:string }>;
  gravityWells: Map<string, { ownerId: string; ownerTeam: string; weaponId: string; pos: Vec3; radius: number; damage: number; activatesAt: number; expiresAt: number }>;
  boltReadyAt: Map<string, number>;
  boltCharges: Map<string, number>;
  droppedBolts: Map<string, { id: string; ownerId: string; pos: Vec3; expiresAt: number }>;
  poison: Map<string, { attackerId: string; weaponId: string; expiresAt: number; tickAt: number; damagePerTick?: number }>;
  burning: Map<string, number>; // fire visuals; Dragon's Breath ticks are tracked in poison DoT state
  equipmentCharges: Map<string, number>;
  equipmentLastAt: Map<string, number>;
  equipmentBotNextAt: Map<string, number>;
  equipmentMines: Map<string, { pos: Vec3; ownerId: string }>;
  equipmentRechargeAt: Map<string, number>;
  deployedCovers: Map<string, DeployedCover>;
  equipmentFlashUntil: Map<string, number>; // AI sensory blindness only; player controls unaffected
  specialAmmo: Map<string, number>;
  specialFlashAt: Map<string, number>;
  suppressionProgress: Map<string, { value: number; lastAt: number }>;
  suppressionUntil: Map<string, number>;
  smokeClouds: Map<string, { pos: Vec3; radius: number; expiresAt: number; ownerId: string }>;
  bayonetChargeAt: Map<string, number>;
  /** Electron Precision Charge lockout after a lethal maximum-charge shot. */
  precisionChargeLockedUntil: Map<string, number>;
  bayonetCharges: Map<string,{weaponId:string;dir:Vec3;yaw:number;from:Vec3;startedAt:number;expiresAt:number}>;
  equipmentAdsBlockedUntil: Map<string,number>; // Taser: ADS-only restriction
  quickMeleeAt: Map<string, number>;
  throwingKnives: Map<string, ThrowingKnifeCharges>;
  /** Track accepted reload attempts for combat effects. */
  reloadingPlayers: Map<string, number>;
  /** Independent cooldowns: left and right shots can share a timestamp. */
  akimboLastHandShot: Map<string,{left:number;right:number}>;
  autoBloom: Map<string, { weaponId:string; value:number; at:number }>;
  /** Server-observed movement; the client cannot request its own accuracy bonus. */
  shotPosture: Map<string,{ movingFast:boolean; airborne:boolean; at:number }>;
  lastDamagedAt: Map<string, number>;
  scavengerDrops: Map<string, { id: string; pos: Vec3; expiresAt: number; ownerTeam: string; ownerId: string }>;

  // Per-player allowance for fast intra-burst shots; never accept unlimited
  // packets at burst cadence or a remote player could bypass fire-rate limits.
  burstState: Map<string, { weaponId: string; shotsRemaining: number; nextAt: number; until: number }>;
}

const rooms = new Map<string, Room>();
const socketToRoom = new Map<string, string>();
const botNoiseByRoom = new WeakMap<Room, BotNoise[]>();
const playerStepByRoom = new WeakMap<Room, Map<string, number>>();
function publishBotNoise(room:Room, noise:BotNoise):void {
  let events=botNoiseByRoom.get(room);
  if(!events){events=[];botNoiseByRoom.set(room,events);}
  events.push({...noise,pos:[...noise.pos] as Vec3});
  if(events.length>64)events.splice(0,events.length-64);
}
function hearBotNoise(room:Room,bot:PlayerNet & {ai:BotAI},now:number):void {
  const ai=bot.ai;
  if(now<(ai.nextHearingAt??0))return;
  ai.nextHearingAt=now+180;
  const events=botNoiseByRoom.get(room)??[];
  for(let i=events.length-1;i>=0;i--){
    const noise=events[i];
    if(noise.at<=(ai.lastAlert?.at??0) || now-noise.at>1500)break;
    if(noise.sourceId===bot.id)continue;
    const source=room.players.get(noise.sourceId)??room.bots.get(noise.sourceId);
    if(!source?.alive || (!isFreeForAllMode(room.mode)&&source.team===bot.team))continue;
    if(Math.hypot(noise.pos[0]-bot.pos[0],noise.pos[2]-bot.pos[2])>105)continue;
    const occluded=!hasLineOfSight(room,
      [bot.pos[0],bot.pos[1]+PLAYER_HEIGHT/2,bot.pos[2]],
      [noise.pos[0],noise.pos[1]+PLAYER_HEIGHT/2,noise.pos[2]]);
    if(!botCanHearNoise(bot.pos,noise,now,ai.difficulty,occluded))continue;
    ai.lastAlert=botRememberNoise(noise);
    ai.nextDecisionAt=0;
    break;
  }
}

function genId(prefix: string) {
  return prefix + "_" + Math.random().toString(36).slice(2, 8);
}

// ---- Gun Game: resolve the per-match weapon list ----
// For each TYPE in GUN_GAME_TYPE_PROGRESSION, pick a random weapon of that
// category from the catalog. This way the progression STRUCTURE is fixed
// (pistol → smg → shotgun → ... → melee) but the SPECIFIC weapons vary per
// match. Only ONE melee slot exists (the last tier — a kill with it wins).
// We also avoid repeating the same weapon within a match where possible.
function resolveGungameWeapons(preset?: string, multiplier?: number): string[] {
  return buildGunGameWeapons(preset, multiplier);
}

/** One attachment kit per tier weapon, resolved once per match and shared by
 *  every player so the same tier is the same gun for the whole lobby. */
function resolveGungameAttachments(weapons: readonly string[]): import("./game-protocol").GunGameAttachmentKits {
  return buildGunGameAttachments(weapons);
}

function pickSpawn(team: string, room: Room): Vec3 {
  // S&D spawns follow round role, not team colour, so the side switch also
  // switches which end of each arena the team deploys from.
  const spawnTeam = room.mode === "searchdestroy"
    ? (team === (room.searchDestroyState?.attackerTeam ?? "red") ? "red" : "blue")
    : team;
  const occupants=[...room.players.values(),...room.bots.values()].filter(p=>p.alive);
  if(room.mode==="searchdestroy"){
    // Keep each side together instead of using the normal spawn scorer, which
    // deliberately maximizes separation and scatters teammates around the map.
    const teammates=occupants.filter(p=>p.team===team);
    if(teammates.length){
      const anchor=teammates[0].pos;
      const offsets=[[1.2,0],[-1.2,0],[0,1.2],[0,-1.2],[1.2,1.2],[-1.2,-1.2]];
      const [dx,dz]=offsets[(teammates.length-1)%offsets.length];
      const candidate:Vec3=[anchor[0]+dx,anchor[1],anchor[2]+dz];
      if(spawnClear(room.map,candidate)&&teammates.every(p=>
        Math.hypot(p.pos[0]-candidate[0],p.pos[2]-candidate[2])>=0.85))
        return candidate;
    }
    // The first player on each side chooses a safe spawn away from opponents.
    return chooseSpawn(room,room.map,spawnTeam,occupants.filter(p=>p.team!==team));
  }
  return chooseSpawn(room,room.map,spawnTeam,occupants);
}

function assignTeam(mode: GameMode, room: Room, requested?: "red" | "blue" | "auto"): string {
  if (mode === "ffa" || mode === "gungame") return "ffa";
  if (mode === "survival") return "blue"; // all humans on the same side
  const occupants=[...room.players.values(),...room.bots.values()];
  // A full bot-filled room assigns joining humans by HUMAN counts, otherwise
  // equal total teams repeatedly replace red bots until red has no bot left.
  const replacingBot=room.fillWithBots && occupants.length>=room.capacity;
  // Honor an explicit side when there is an open or replaceable bot slot.
  if (requested === "red" || requested === "blue") {
    if (!teamIsFull(room, requested) || (replacingBot && [...room.bots.values()].some(b=>b.team===requested))) return requested;
    // requested team is full — fall through to auto-balance
  }
  const balance=replacingBot?[...room.players.values()]:occupants;
  const red = balance.filter((p) => p.team === "red").length;
  const blue = balance.filter((p) => p.team === "blue").length;
  return red <= blue ? "red" : "blue";
}

// Resolve a per-bot difficulty from the room's setting. "mixed" rolls a random
// difficulty for each bot; otherwise the room's fixed difficulty is used.
function resolveBotDifficulty(room: Room): Exclude<BotDifficulty, "mixed"> {
  if (room.botDifficulty === "mixed") {
    const opts: Exclude<BotDifficulty, "mixed">[] = ["easy", "normal", "hard", "veteran"];
    return opts[Math.floor(Math.random() * opts.length)];
  }
  return room.botDifficulty;
}

// Skill range per difficulty tier. Higher skill = faster reaction, tighter aim.
const SKILL_RANGE: Record<Exclude<BotDifficulty, "mixed">, [number, number]> = {
  easy: [0.28, 0.45],
  normal: [0.45, 0.65],
  hard: [0.65, 0.80],
  veteran: [0.80, 0.95],
};

function botLoadout(archetype?: BotArchetype, variant=0, mode:GameMode="ffa",wave=1): LoadoutWire {
  const role=archetype??"rifleman";
  const perkId=botPerkForMode(mode,wave,Math.random,role);
  const wid=mode==="survival" ? botPrimaryForMode(mode) :
    archetype ? botArchetypeWeapon(archetype,variant) : botPrimaryForMode(mode);
  const secondaryWeaponId=perkId==="well_prepared" ? botSecondaryPrimary(wid,Math.random,role) : undefined;
  return {
    weaponId: wid,
    perkId,
    wonderWeaponId: perkId==="wonder_weapon" ? botWonderForMode(mode) : undefined,
    secondaryWeaponId,
    equipmentId: botTacticalForArchetype(role,variant),
    weaponSkinId: "default",
    playerSkinId: botOperativeSkinId(Math.floor(Math.random()*BOT_OPERATIVE_SKINS.length)),
    attachments: botAttachmentsForMode(mode,role,wid),
    secondaryAttachments: secondaryWeaponId ? botAttachmentsForMode(mode,role,secondaryWeaponId) : undefined,
  };
}

/** Perk Wonder uses the player's independent slot-4 rechargeable stock, not a primary. */
function initializeBotWonder(room:Room,bot:PlayerNet & {loadout:LoadoutWire},now:number):void {
  if(bot.loadout.perkId!=="wonder_weapon")return;
  const w=WEAPONS.find(w=>w.id===bot.loadout.wonderWeaponId&&!w.disabled&&w.wonder);
  if(!w?.wonder)return;
  if(usesWonderCharges(w))room.wonderCharges.set(bot.id+":"+w.id,
    room.mode==="survival"?fullWonderCharges(w.wonder):drainedWonderCharges(w.wonder,now));
  else if(w.id===RIOT_SHIELD_ID){
    bot.riotShieldHp=room.mode==="survival"?RIOT_SHIELD_HP:0;
    bot.riotShieldReadyAt=room.mode==="survival"?0:now+RIOT_SHIELD_RECHARGE_MS;
  }
}

function spawnBots(room: Room) {
  // Survival rooms spawn bots per-wave, not up front.
  if (room.mode === "survival") return;
  // Target bot count: for lobby rooms with fillWithBots, fill to capacity.
  // For legacy rooms, use config.botCount.
  const target = room.fillWithBots
    ? Math.max(0, room.capacity - room.players.size)
    : room.config.botCount;
  const skinRotation = Math.floor(Math.random()*BOT_OPERATIVE_SKINS.length);
  while (room.bots.size < target) {
    const id = genId("bot");
    const team = assignTeam(room.mode, room);
    const sp = pickSpawn(team, room);
    const teamSlot = [...room.bots.values()].filter(b => b.team === team).length;
    const archetype = botArchetypeForSlot(teamSlot);
    const rawLoadout = botLoadout(archetype,Math.floor(Math.random()*botArchetypeWeapons(archetype).length),room.mode);
    // Keep Frontier bots on the same four curated kits available to players.
    const frontierPreset = FRONTIER_BOT_PRESET_BY_ARCHETYPE[archetype];
    const loadout = room.mode==="frontier"
      ? frontierSafeLoadout(frontierLoadoutForPreset(rawLoadout,frontierPreset))
      : rawLoadout;
    loadout.playerSkinId = botOperativeSkinId(room.bots.size, skinRotation);
    const difficulty = resolveBotDifficulty(room);
    const ai = makeBotAI(sp, loadout.weaponId, difficulty, 0, archetype);
    ai.moveSpeed*=botMovementPerkMultiplier(loadout.perkId);
    if(loadout.secondaryWeaponId){

      const reserveSlotWeapon=loadout.secondaryWeaponId;


      const reserveSlotAttachments=loadout.secondaryAttachments;


      ai.secondaryAmmoInMag=loadout.emptyPrimary?0:botMagazineCapacity(reserveSlotWeapon,reserveSlotAttachments);

    }
    // In gungame, every combatant (including bots) starts on the first
    // progression weapon and advances on each kill. Their loadout's
    // weaponId is overridden to the first tier of the per-match weapon list.
    const gungameWeaponId = room.mode === "gungame" ? (room.gungameWeapons[0] ?? GUN_GAME_TYPE_PROGRESSION_FALLBACK[0]) : (room.mode==="frontier"&&loadout.emptyPrimary?(loadout.secondaryWeaponId??"pistol_side"):loadout.weaponId);
    const gungameKit = room.mode === "gungame" ? room.gungameAttachments[gungameWeaponId] : undefined;
    ai.ammoInMag = botMagazineCapacity(gungameWeaponId,gungameKit ?? botActiveAttachments(loadout.weaponId,gungameWeaponId,loadout.attachments??emptyBotAttachments(),loadout.secondaryWeaponId,loadout.secondaryAttachments));
    if(room.mode==="frontier"){const mag=ai.ammoInMag;ai.frontierAmmoRemaining=mag+frontierReserveAmmo(mag*3);}
    const bot: PlayerNet & { ai: BotAI; loadout: LoadoutWire } = {
      id, name: "Bot-" + id.slice(4, 8).toUpperCase(), team: team as any, isBot: true,
      pos: sp, yaw: 0, pitch: 0, health: MAX_HEALTH, alive: true,
      weaponId: gungameWeaponId, weaponSkinId: room.mode === "gungame" ? "default" : loadout.weaponSkinId, playerSkinId: loadout.playerSkinId,
    charmId:room.mode==="gungame"?"none":loadout.primaryCharmId??"none",nameplateId:loadout.nameplateId??"standard",
      kills: 0, deaths: 0, lastShotAt: 0,
      spawnProtectedUntil: Date.now() + 3000,
      ai, loadout,
    };
    room.bots.set(id, bot);
    room.loadouts.set(id, loadout);
    initializeBotWonder(room,bot,Date.now());
    room.equipmentBotNextAt.set(id,Date.now()+3500+Math.random()*3000);
    if (room.mode === "gungame") room.gungameProgress.set(id, 0);
  }
}

// Construct a fresh BotAI with humanization fields. The skill range is set by
// the bot's resolved difficulty (easy/normal/hard/veteran). `skillBoost` is an
// optional additive bump used by survival waves so late waves feel harder.
function makeBotAI(sp: Vec3, _weaponId: string, difficulty: Exclude<BotDifficulty, "mixed">, skillBoost = 0, archetype: BotArchetype = "rifleman"): BotAI {
  const [lo0, hi0] = SKILL_RANGE[difficulty];
  const lo = Math.min(0.95, lo0 + skillBoost * 0.05);
  const hi = Math.min(0.97, hi0 + skillBoost * 0.05);
  const skill = Math.min(0.95, lo + Math.random() * (hi - lo));
  return {
    targetId: null,
    lastSighting: null,
    lastAlert: null,
    investigationLookAt: null,
    wanderTarget: sp,
    nextShotAt: 0,
    nextDecisionAt: 0,
    ammoInMag: 30,
    reloadingUntil: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    moveSpeed: (0.55 + Math.random() * 0.3) * botMoveMultiplier(difficulty) * botPersonality(archetype).moveScale,
    acquiredTargetAt: 0,
    skill,
    burstShotsLeft: 0,
    burstEndsAt: 0,
    sprayDriftYaw: 0,
    sprayDriftPitch: 0,
    lastFiredAt: 0,
    aimErrorYaw: 0,
    aimErrorPitch: 0,
    nextAimErrorAt: 0,
    difficulty,
    archetype,
    stuckSince: 0,
    lastPosX: sp[0],
    lastPosZ: sp[2],
  };
}

// ---- Room lobby system// ---- Room lobby system -------------------------------------------------------
// Builds a public RoomSummary for the browser. Omits the password.
function roomSummary(r: Room): RoomSummary {
  return {
    id: r.id,
    name: r.name,
    hostName: r.hostName,
    mode: r.mode,
    mapId: r.map.id,
    mapName: r.map.name,
    timeOfDay: r.config.timeOfDay,
    teamSize: r.teamSize,
    fillWithBots: r.fillWithBots,
    hasPassword: r.password !== null && r.password !== "",
    humans: r.players.size,
    capacity: r.capacity,
    state: r.state === "ended" ? "lobby" : r.state,
    hasStarted: r.state === "playing",
    operationId:r.config.operationId,
    survivalTier: r.config.survivalTier,
    createdAt: r.startTime,
  };
}

// Count humans + bots on a given team.
function teamCount(room: Room, team: string): number {
  let n = 0;
  for (const p of room.players.values()) if (p.team === team) n++;
  for (const b of room.bots.values()) if (b.team === team) n++;
  return n;
}

// Is the given team at its per-team size limit?
function teamIsFull(room: Room, team: string): boolean {
  if (isFreeForAllMode(room.mode)) return room.players.size + room.bots.size >= room.capacity;
  if (room.mode === "survival") return room.players.size >= room.capacity;
  return teamCount(room, team) >= room.teamSize;
}

// Remove one bot from the given team (used when a human replaces a bot).
function replaceBotOnTeam(room: Room, team: string): boolean {
  for (const [bid, b] of room.bots) {
    if (b.team === team) {
      room.bots.delete(bid);
      removeMinesOwnedBy(room, bid);
      room.equipmentFlashUntil.delete(bid);
      room.equipmentAdsBlockedUntil.delete(bid);
      room.loadouts.delete(bid);
      room.equipmentBotNextAt.delete(bid);
      room.equipmentCharges.delete(bid);
      room.scores.delete(bid);
      return true;
    }
  }
  return false;
}

// Add a human player to a room, replacing a bot on their team if the room is
// bot-filled and at capacity. Returns the assigned team. `requested` lets the
// joining player pick red/blue/auto for TDM.
function frontierSafeLoadout(loadout:LoadoutWire):LoadoutWire {
  const allowed=(id:string|undefined)=>!!id&&frontierWeaponIdAllowed(id)&&!weaponById(id).disabled&&!weaponById(id).wonder;
  // Stable defaults must not depend on the weapon catalog's display order.
  const fallback="sniper_scout";
  const pistol="pistol_magnum";
  const weaponId=allowed(loadout.weaponId)?loadout.weaponId:fallback;
  const secondaryWeaponId=allowed(loadout.secondaryWeaponId)?loadout.secondaryWeaponId:pistol;
  const emptyPrimary=loadout.emptyPrimary===true&&loadout.weaponId==="pistol_side"&&secondaryWeaponId==="pistol_bastion";
  return {...loadout,weaponId,secondaryWeaponId,emptyPrimary,
    meleeWeaponId:"knife_tactical",equipmentId:undefined,
    perkId:loadout.perkId==="wonder_weapon"||loadout.perkId==="explonando"?undefined:loadout.perkId,
    wonderWeaponId:undefined,wonderModuleId:undefined,
    attachments:loadout.attachments??emptyBotAttachments(),
    secondaryAttachments:loadout.secondaryAttachments??emptyBotAttachments()};
}

function addHumanToRoom(room: Room, socketId: string, p: PlayerNet, loadout: LoadoutWire, requested?: "red" | "blue" | "auto"): string {
  if(room.mode==="frontier"){
    loadout=frontierLoadoutForPreset(frontierSafeLoadout(loadout),"scout");
    p.weaponId=loadout.weaponId;
  }
  const team = assignTeam(room.mode, room, requested);
  p.team = team as any;
  // If the room is bot-filled and this team is full, replace a bot with the human.
  if (room.fillWithBots && teamIsFull(room, team)) {
    replaceBotOnTeam(room, team);
  }
  // Remove the replaced occupant before scoring the new human spawn.
  p.pos = pickSpawn(team,room);
  room.players.set(socketId, p);
  room.sockets.set(socketId, socketId);
  room.scores.set(socketId, 0);
  room.hardpointPlayerObjectiveMs.set(socketId, 0);
  room.searchDestroyPlayerActions.set(socketId,{plants:0,defuses:0});
  room.loadouts.set(socketId, loadout);
  return team;
}

// Build the player list (humans + bots) as SnapshotPlayer[] for a lobby snapshot.
function lobbyPlayers(room: Room): SnapshotPlayer[] {
  return [...room.players.values(), ...room.bots.values()].map(p => toSnap(p,room.loadouts.get(p.id)));
}

// Broadcast a lobby snapshot to every socket in the room. Sent whenever the
// player list changes during the lobby state (join/leave/transfer).
function broadcastRoomStatus(room: Room) {
  room.mapCandidates ??= roomMapCandidates(room.mode,room.map.id,room.teamSize,room.roundNumber,room.config.operationId,room.players.size,room.capacity===2?2:1);
  const status: RoomStatus = {
    room: roomSummary(room), phase: room.state, hostSocketId: room.hostSocketId,
    players: lobbyPlayers(room).filter(p => !p.isBot), candidates: room.mapCandidates,
    operationComplete:room.operation?.status==="won",
    votes: room.mapVotes ?? {}, ready: [...(room.resultsReady ?? [])],
  };
  io.to(room.id).emit("message", { t: "roomStatus", status } satisfies S2C);
}

function broadcastLobbySnapshot(room: Room) {
  broadcastRoomStatus(room);
  const msg: S2C = {
    t: "lobbySnapshot",
    players: lobbyPlayers(room),
    hostSocketId: room.hostSocketId,
    state: "lobby",
  };
  io.to(room.id).emit("message", msg);
}

// Create a brand-new lobby room from the host's config. The room enters the
// "lobby" state: no bots are spawned and no tick runs until the host sends
// `startMatch`. The host is added as the first player.
function createLobbyRoom(
  socketId: string, name: string, loadout: LoadoutWire, cfg: CreateRoomConfig
): Room {
  const id = genId("match");
  const mode = cfg.mode;
  if(mode==="frontier")loadout=frontierSafeLoadout(loadout);
  const map = makeEnvironmentMap(getMap((operationConfigValid(cfg)||mapAllowedForMode(mode,cfg.mapId))?cfg.mapId:mode==="ctf"?"forest_warfare":"compound",mode));
  const teamSize = cfg.teamSize;
  const capacity = roomCapacity(mode, teamSize, cfg.survivalPlayers === 2 ? 2 : 1);
  const config = DEFAULT_CONFIG(mode, mode === "survival" ? 0 : Math.max(0, capacity - 1));
  const isSurvival = mode === "survival";
  const isGungame = mode === "gungame";
  config.operationId=isSurvival ? operationById(cfg.operationId)?.id : undefined;
  config.survivalTier = isSurvival ? normalizeSurvivalTier(cfg.survivalTier) : undefined;
  config.timeOfDay = normalizeTimeOfDay(cfg.timeOfDay, map.id);
  // Round 19i: Apply custom match limits from the host's room config (FFA/TDM only).
  // Survival and Gun Game ignore custom limits (survival is endless; gungame uses
  // the progression length as the score limit).
  if (!isSurvival && !isGungame) {
    if (typeof cfg.scoreLimit === "number" && cfg.scoreLimit >= 0) config.scoreLimit = cfg.scoreLimit;
    if (cfg.bountyRules === "standard" || cfg.bountyRules === "mostWantedOnly") config.bountyRules = cfg.bountyRules;
    if (typeof cfg.timeLimit === "number" && cfg.timeLimit >= 0) config.timeLimit = cfg.timeLimit;
    if (mode === "killconfirmed" && isValidKillConfirmedTagLifetimeMs(cfg.tagLifetimeMs ?? config.tagLifetimeMs)) config.tagLifetimeMs = cfg.tagLifetimeMs ?? config.tagLifetimeMs;
    if (mode === "killconfirmed") config.denialScoreEnabled = cfg.denialScoreEnabled === true;
    if (mode === "ctf") config.ctfFlagResetMs = ctfResetMs(cfg.ctfFlagResetMs);
    if (mode === "searchdestroy") {
      config.searchDestroyRoundTimeSeconds = Math.max(60,Math.min(300,Math.floor(cfg.searchDestroyRoundTimeSeconds??120)));
      config.searchDestroyRoundsToWin = Math.max(3,Math.min(8,Math.floor(cfg.searchDestroyRoundsToWin??6)));
    }
  }
  // Gun Game: score limit will be set when the match starts (gungameWeapons resolved).
  // Use a placeholder for now; startMatchInRoom overwrites it.
  const room: Room = {
    id, mode, config, map,
    operation:config.operationId ? createOperationState(config.operationId,cfg.botDifficulty):undefined,
    players: new Map(), sockets: new Map(), bots: new Map(), loadouts: new Map(), pendingLoadouts: new Map(), playerKeys: new Map(),
    hardpointPlayerObjectiveMs: new Map(), searchDestroyPlayerActions: new Map(),
    assists: new Map(), damageContributions: new Map(), scores: new Map(), teamScores: { red: 0, blue: 0 }, flags: createCtfFlags(map), overtime: false, orbitalCharge:0, orbitalHolders:new Set<string>(), tags: new Map(), tagConfirmations: new Map(), tagDenials: new Map(),
    startTime: Date.now(), timeLeft: config.timeLimit, ended: false,
    state: "lobby",
    tick: null, respawnTimers: new Map(), awaitingRespawn: new Map(), chat: [],
    wave: 0, waveActive: false, prepLeft: isSurvival ? 2 : 0,
    reinforcements: 0, reinforcementsMax: 0, downed: new Set(),
    survivalRanks:new Map(), survivalOffers:new Map(), survivalUpgradeDeadline:null, survivalPauseStartedAt:null, survivalMenuPaused:false, survivalSelfReviveUntil:new Map(), survivalSelfReviveUsedWave:new Map(), survivalRerolls:new Map(), survivalLastKillAt:new Map(), survivalLastHeadshotKillAt:new Map(),
    name: cfg.roomName?.trim() || `${name}'s Room`,
    hostName: name, hostSocketId: socketId,
    teamSize, fillWithBots: cfg.fillWithBots, password: cfg.password || null,
    capacity,
    botDifficulty: cfg.botDifficulty || "normal",
    gungameProgress: new Map(),
    gungameWeapons: [],
    gungameAttachments: {},
    gungamePreset: normalizeGunGameConfig(cfg.gungamePreset, cfg.gungameMultiplier).preset,
    gungameMultiplier: normalizeGunGameConfig(cfg.gungamePreset, cfg.gungameMultiplier).multiplier,
    sprintState: new Map(), sprintLastAt: new Map(),
    preMatchCountdown: 0,  // lobby rooms set this when startMatch fires
    environmentTime: 0,
    floodgateBreachAt:null,
    environmentWalls: new Map((map.environment ?? []).filter(o => o.type === "destructible_wall").map(o => [o.id, o.type === "destructible_wall" ? o.hp : 0])),
    materialCoverHp: new Map(), materialCoverDestroyed: new Set(),
    environmentCooldown: new Map(),
    specialHeat: new Map(), cdpHits: new Map(), wonderCharges: new Map(), chronoAnchors:new Map(),phantomDecoys:new Map(),cryoSlowUntil:new Map(),mechDrops:new Map(),playerMechs:new Map(), clusterVolleys: new Map(), adsStartedAt: new Map(), lastMotionAt: new Map(), stormMines: new Map(), stormMineCooldown: new Map(), smartTags: new Map(), hellfireUntil: new Map(), wonderFields: new Map(), deathBombs: new Map(), turrets: new Map(), harbingerDrones: new Map(), gravityWells: new Map(), boltReadyAt: new Map(), boltCharges: new Map(), droppedBolts: new Map(), droppedWeapons:new Map(), poison: new Map(), burning: new Map(), equipmentCharges: new Map(), equipmentLastAt: new Map(), equipmentBotNextAt: new Map(), equipmentMines: new Map(), equipmentRechargeAt: new Map(), deployedCovers: new Map(), equipmentFlashUntil: new Map(), specialAmmo: new Map(), specialFlashAt: new Map(), suppressionProgress: new Map(), suppressionUntil: new Map(), smokeClouds: new Map(), bayonetChargeAt: new Map(), precisionChargeLockedUntil: new Map(), bayonetCharges: new Map(), equipmentAdsBlockedUntil: new Map(), quickMeleeAt: new Map(), throwingKnives: new Map(), reloadingPlayers: new Map(), akimboLastHandShot:new Map(), autoBloom: new Map(), shotPosture: new Map(), lastDamagedAt: new Map(), scavengerDrops: new Map(),
    burstState: new Map(),
  };
  room.map = {...room.map, cover:[...room.map.cover]}; // isolate per-room barricades from map catalog
  rooms.set(id, room);
  // Add the host as the first player. Host picks red team in TDM by default.
  const team = assignTeam(mode, room, (mode === "tdm" || mode === "killconfirmed" || mode === "ctf") ? "red" : undefined);
  const sp = pickSpawn(team, room);
  // In gungame, the host's initial weaponId is a placeholder — startMatchInRoom
  // resolves the per-match weapon list and resets everyone's weaponId. For the
  // lobby display, use the first catalog weapon of the first type (sidearm).
  const hostWeaponId = isGungame ? "pistol_side" : loadout.weaponId;
  const host: PlayerNet = {
    id: socketId, name: name.slice(0, 52) || "Host", team: team as any, isBot: false,
    pos: sp, yaw: 0, pitch: 0, health: MAX_HEALTH, alive: true,
    weaponId: hostWeaponId, weaponSkinId: room.mode === "gungame" ? "default" : loadout.weaponSkinId, playerSkinId: room.mode === "gungame" ? "default" : loadout.playerSkinId,
    charmId:room.mode==="gungame"?"none":loadout.primaryCharmId??"none",nameplateId:loadout.nameplateId??"standard",
    kills: 0, deaths: 0, lastShotAt: 0,
    spawnProtectedUntil: Date.now() + 3000,
  };
  room.players.set(socketId, host);
  room.sockets.set(socketId, socketId);
  room.scores.set(socketId, 0);
  room.hardpointPlayerObjectiveMs.set(socketId, 0);
  room.loadouts.set(socketId, loadout);
  if (isGungame) room.gungameProgress.set(socketId, 0);
  // NOTE: do NOT spawn bots or start the tick here — the room waits in lobby
  // state until the host sends `startMatch`. Bots (if fillWithBots) spawn then.
  return room;
}

function launchRoomRound(old: Room, socketId: string, advanceOperation=false): boolean {
  if (old.hostSocketId !== socketId || old.state === "playing" || old.players.size === 0) return false;
  if (old.state === "ended" && [...old.players.keys()].some(id => !old.resultsReady?.has(id))) return false;
  const candidates = old.mapCandidates ?? roomMapCandidates(old.mode,old.map.id,old.teamSize,old.roundNumber,old.config.operationId,old.players.size,old.capacity===2?2:1);
  const advance=advanceOperation&&old.state==="ended"&&old.operation?.status==="won" ? nextOperation(old.operation.missionId):undefined;
  if(advanceOperation&&!advance)return false;
  const mapId=advance?.mapId ?? winningRoomMap(candidates,old.mapVotes??{},[...old.players.keys()]);
  const nextTeamSize=advance ? recommendedTeamSize(mapId,"survival") : roomTeamSizeForMap(old.mode,mapId,old.teamSize,old.players.size,old.capacity===2?2:1) ?? old.teamSize;
  const host = old.players.get(socketId)!;
  const cfg: CreateRoomConfig = {
    ...old.config,
    timeOfDay: advance ? undefined : old.config.timeOfDay,
    operationId:advance?.id ?? old.config.operationId, mode: old.mode, mapId, teamSize:nextTeamSize, fillWithBots: old.fillWithBots,
    password: old.password, roomName:advance ? `Operations · ${advance.title}`:old.name, botDifficulty: old.botDifficulty,
    gungamePreset: old.gungamePreset, gungameMultiplier: old.gungameMultiplier,
    survivalPlayers: old.capacity === 2 ? 2 : 1,
  };
  const next = createLobbyRoom(socketId, host.name, old.loadouts.get(socketId)!, cfg);
  rooms.delete(next.id);
  next.id = old.id;
  next.roundNumber = (old.roundNumber ?? 0) + 1;
  next.players.clear(); next.loadouts.clear(); next.sockets.clear(); next.scores.clear();
  for (const [id, p] of old.players) {
    const loadout = old.pendingLoadouts.get(id) ?? old.loadouts.get(id)!;
    const fresh: PlayerNet = { ...p, kills: 0, deaths: 0, health: MAX_HEALTH, alive: true,
      weaponId: loadout.emptyPrimary?(loadout.secondaryWeaponId??"pistol_side"):loadout.weaponId, weaponSkinId: loadout.weaponSkinId, lastShotAt: 0,
      spawnProtectedUntil: Date.now() + 8000, pos: [0,0,0] };
    next.players.set(id, fresh); next.loadouts.set(id, loadout); next.sockets.set(id,id); next.scores.set(id,0);
    next.playerKeys.set(id, old.playerKeys.get(id)!);
  }
  for (const p of next.players.values()) p.pos = pickSpawn(p.team, next);
  if (old.cleanupTimer) clearTimeout(old.cleanupTimer);
  rooms.set(next.id, next);
  // Rebuild client geometry and server combat state for every new round.
  io.to(next.id).emit("message", { t: "roundLaunched", roomId: next.id, mode: next.mode, mapId, config: next.config } satisfies S2C);
  const started = startMatchInRoom(next, socketId);
  broadcastRoomStatus(next);
  return started;
}

// Transition a lobby room into the "playing" state. Only the host may start.
// Spawns bots (if fillWithBots), resets the match clock, and starts the tick.
// Returns true on success, false on rejection (not host / wrong state).
function startMatchInRoom(room: Room, socketId: string): boolean {
  if (room.ended) return false;
  if (room.state !== "lobby") return false;  // already playing or ended
  if (room.hostSocketId !== socketId) return false;  // only the host can start
  room.state = "playing";
  room.startTime = Date.now();
  if(room.mode==="searchdestroy"){
    room.searchDestroyPlayerActions.clear();
    for(const player of room.players.values())room.searchDestroyPlayerActions.set(player.id,{plants:0,defuses:0});
  }
  if(room.mode==="hardpoint"){
    room.hardpointState=createHardpointState(room.startTime,5,true);
    room.hardpointPlayerObjectiveMs.clear();
    for(const player of room.players.values())room.hardpointPlayerObjectiveMs.set(player.id,0);
  }
  room.environmentTime = 0;
  room.floodgateBreachAt=null;
  if(room.map.id==="floodgate")setFloodgateFreightStage(room.map,null);
  room.environmentCooldown.clear();
  room.timeLeft = room.config.timeLimit;
  room.elapsedSeconds = 0;
  // Reset scores/teamScores in case the lobby had any stale state.
  room.teamScores = { red: 0, blue: 0 };
  room.bounty = room.mode === "bounty" ? createBountyState() : undefined;
  room.flags = createCtfFlags(room.map);
  room.overtime = false;
  room.orbitalCharge=0;room.orbitalHolders.clear();
  room.tags.clear();
  room.tagConfirmations.clear();
  room.tagDenials.clear();
  room.clusterVolleys.clear();
  room.wonderCharges.clear(); // Fresh match: Wonders start empty and must earn their first charge.
  room.sprintState.clear(); room.sprintLastAt.clear(); room.bayonetCharges.clear(); room.bayonetChargeAt.clear();
  room.adsStartedAt.clear(); room.equipmentFlashUntil.clear(); room.equipmentAdsBlockedUntil.clear(); room.lastMotionAt.clear(); room.autoBloom.clear(); room.shotPosture.clear(); room.stormMines.clear(); room.stormMineCooldown.clear(); room.smartTags.clear(); room.hellfireUntil.clear(); room.wonderFields.clear();
  room.downed.clear();
  room.survivalObjective=undefined;
  room.survivalRanks.clear();room.survivalOffers.clear();room.survivalUpgradeDeadline=null;room.survivalPauseStartedAt=null;room.survivalMenuPaused=false;room.survivalSelfReviveUntil.clear();room.survivalSelfReviveUsedWave.clear();room.survivalRerolls.clear();room.survivalLastKillAt.clear();room.survivalLastHeadshotKillAt.clear();
  room.deathBombs.clear();
  room.turrets.clear();
  room.harbingerDrones.clear();
  room.gravityWells.clear();
  room.assists.clear(); room.damageContributions.clear();
  for (const id of room.scores.keys()) room.scores.set(id, 0);
  // ---- Gun Game: resolve the per-match weapon list from the TYPE progression ----
  // GUN_GAME_TYPE_PROGRESSION is a fixed list of weapon CATEGORIES (e.g.
  // ["sidearm","smg","shotgun",...,"melee"]). For each type slot, we randomly
  // pick one weapon of that category from the catalog. This way:
  //   - The progression STRUCTURE is always the same (pistol start, melee end).
  //   - The SPECIFIC weapons vary per match (different sniper each time, etc.).
  //   - Only ONE melee slot exists (always the last tier).
  if (room.mode === "gungame") {
    room.gungameWeapons = resolveGungameWeapons(room.gungamePreset, room.gungameMultiplier);
    room.gungameAttachments = resolveGungameAttachments(room.gungameWeapons);
    room.config.scoreLimit = 0; // final-tier kill is the only victory trigger
    room.config.timeLimit = 0;
    room.timeLeft = 0;
  }
  room.akimboLastHandShot.clear();
  for (const p of room.players.values()) {
    p.kills = 0; p.deaths = 0; p.riotShieldHp=RIOT_SHIELD_HP;p.riotShieldRaised=false;p.riotShieldReadyAt=0; p.health = MAX_HEALTH; p.alive = true;
    const kit=room.loadouts.get(p.id);
    const wonder=kit?.perkId==="wonder_weapon" ? WEAPONS.find(w=>w.id===kit.wonderWeaponId&&!w.disabled) : undefined;
    if(wonder?.wonder){
      if(usesWonderCharges(wonder))
        room.wonderCharges.set(p.id+":"+wonder.id,drainedWonderCharges(wonder.wonder,room.startTime));
      if(wonder.id===RIOT_SHIELD_ID){
        p.riotShieldHp=0;
        p.riotShieldReadyAt=room.startTime+RIOT_SHIELD_RECHARGE_MS;
      }
    }
    room.burstState.delete(p.id);
    room.throwingKnives.clear();
    // Reset gungame progress + weaponId for everyone (in case of restart).
    if (room.mode === "gungame") {
      room.gungameProgress.set(p.id, 0);
      p.weaponId = room.gungameWeapons[0];
      p.weaponSkinId = "default";
    }
  }
  // Frontier is always a bot-filled mode. Keep the server authoritative so
  // rooms created by older clients or direct socket requests still populate.
  if (room.mode === "frontier") room.fillWithBots = true;
  // Spawn bots to fill empty slots (survival spawns per-wave instead).
  if (room.fillWithBots && room.mode !== "survival") spawnBots(room);
  if(room.mode==="searchdestroy"){
    // Reset and deploy both teams as compact groups at their role-specific ends
    // of the map before selecting the bomb carrier.
    const actors=allCombatants(room);
    for(const actor of actors)actor.alive=false;
    for(const actor of actors){
      actor.pos=pickSpawn(actor.team,room);
      actor.alive=true;actor.health=MAX_HEALTH;
      actor.spawnProtectedUntil=room.startTime+2500;
    }
    // Resolve after bot fill: an attacker-side bot can carry the bomb when
    // the human player is on defence or no human attacker is present.
    const carrier=selectSearchDestroyCarrierOrAny(actors as import("./game-mode-rules").ModeCombatant[],"red");
    room.searchDestroyState=carrier
      ? createSearchDestroyState(room.startTime,carrier.id,carrier.pos,room.config.searchDestroyRoundTimeSeconds??120,room.config.searchDestroyRoundsToWin??6)
      : undefined;
    room.config.timeLimit=0;room.timeLeft=0;
  }
  for(const bot of room.bots.values())
    if(bot.loadout.perkId==="wonder_weapon" &&
       !room.wonderCharges.has(bot.id+":"+bot.loadout.wonderWeaponId))
      initializeBotWonder(room,bot,room.startTime);
  // ---- Start the pre-match countdown so bots don't shoot immediately ----
  room.preMatchCountdown = 5;
  // Broadcast the transition so clients hide the lobby overlay and start
  // processing snapshots. The tick interval begins emitting snapshots right away.
  // Include the resolved gungameWeapons list so ALL clients use the SAME per-match
  // weapon progression (previously each client generated its own local list,
  // causing tier mismatches between players).
  io.to(room.id).emit("message", {
    t: "matchStarted", config: room.config,
    ...(room.mode === "gungame" ? { gungameWeapons: room.gungameWeapons, gungameAttachments: room.gungameAttachments } : {}),
  } as S2C);
  room.tick = setInterval(() => tickRoom(room), 1000 / 20);
  return true;
}

// Join an existing lobby room by id + password. Returns the room or null on
// rejection (with an out-param error message). `requested` lets the joining
// player pick red/blue/auto for TDM (ignored for FFA/survival).
function joinLobbyRoom(
  socketId: string, name: string, loadout: LoadoutWire,
  roomId: string, password: string | null, requested?: "red" | "blue" | "auto"
): { room: Room | null; error: string | null } {
  const room = rooms.get(roomId);
  if (!room) return { room: null, error: "Room no longer exists." };
  if (room.players.has(socketId)) return { room, error: null };
  if (room.ended) return { room: null, error: "This room is between rounds. Try again when the next match starts." };
  if (room.players.size >= room.capacity) return { room: null, error: "Room is full." };
  if (room.password && room.password !== "" && room.password !== (password ?? "")) {
    return { room: null, error: "Incorrect password." };
  }
  const team = assignTeam(room.mode, room, requested);
  // In gungame, joining players get the first resolved weapon (or a placeholder
  // if the match hasn't started yet — startMatchInRoom will sync them).
  const joinWeaponId = room.mode === "gungame" ? (room.gungameWeapons[0] ?? "pistol_side") : loadout.weaponId;
  const p: PlayerNet = {
    id: socketId, name: name.slice(0, 52) || "Recruit", team: team as any, isBot: false,
    pos: [0,0,0], yaw: 0, pitch: 0, health: MAX_HEALTH, alive: true,
    weaponId: joinWeaponId, weaponSkinId: room.mode === "gungame" ? "default" : loadout.weaponSkinId, playerSkinId: room.mode === "gungame" ? "default" : loadout.playerSkinId,
    charmId:room.mode==="gungame"?"none":loadout.primaryCharmId??"none",nameplateId:loadout.nameplateId??"standard",
    kills: 0, deaths: 0, lastShotAt: 0,
    spawnProtectedUntil: Date.now() + 3000,
  };
  addHumanToRoom(room, socketId, p, loadout, requested);
  if (room.mode === "gungame") room.gungameProgress.set(socketId, 0);
  return { room, error: null };
}

function snapshot(room: Room): S2C {
  if(room.mode==="frontier")for(const [id,drop] of room.droppedWeapons)if(Date.now()>=drop.expiresAt)room.droppedWeapons.delete(id);
  const players: SnapshotPlayer[] = [];
  for (const p of room.players.values()) {
    players.push({ ...toSnap(p,room.loadouts.get(p.id)), perkId: room.loadouts.get(p.id)?.perkId, downed: room.downed.has(p.id) });
  }
  for (const b of room.bots.values()) {
    players.push(toSnap(b,room.loadouts.get(b.id)));
  }
  const scores: Record<string, number> = {};
  for (const [id, k] of room.scores) scores[id] = k;
  // Hardpoint is an objective mode: a player's score IS the uncontested time
  // they held the active point, so the scoreboard cannot be farmed with kills.
  // Kills stay visible in their own column.
  if (room.mode === "hardpoint") {
    for (const [id, ms] of room.hardpointPlayerObjectiveMs) scores[id] = Math.floor(ms / 1000);
  }
  const base: S2C = {
    t: "snapshot", serverNow:Date.now(), players, scores, teamScores: room.teamScores, bounty: room.mode === "bounty" && room.bounty ? { ...room.bounty, value: bountyValue(room.bounty, Date.now()) } : undefined,
    timeLeft: Math.max(0, Math.ceil(room.timeLeft)),
    elapsedSeconds: Math.floor(room.elapsedSeconds ?? 0),
    clusterVolleys: [...room.clusterVolleys.values()].map(({done,dealt,...v})=>v),
    environmentTime: room.environmentTime,
    floodgateBreachAt:room.floodgateBreachAt,
    environmentWalls: Object.fromEntries(room.environmentWalls),
    materialCoverHp: Object.fromEntries(room.materialCoverHp),
    materialCoverDestroyed: [...room.materialCoverDestroyed],
    ...(room.map.id==="floodgate"?{floodgateRulesVersion:6}:{}),
    deployedCovers: [...room.deployedCovers.values()],
    mechDrops:[...room.mechDrops.values()],phantomDecoys:[...room.phantomDecoys.values()],
    harbingerDrones: [...room.harbingerDrones.values()].map(d=>({id:d.id,ownerId:d.ownerId,ownerTeam:d.ownerTeam,pos:d.pos,expiresAt:d.expiresAt,hp:d.hp,moduleId:d.moduleId})),
    turrets: [...room.turrets.entries()].map(([id,t]) => ({ id, ownerId: t.ownerId, pos: t.pos, yaw: t.yaw, expiresAt: t.expiresAt })),
    gravityWells: [...room.gravityWells.entries()].map(([id,w]) => ({ id, ownerId: w.ownerId, ownerTeam: w.ownerTeam, pos: w.pos, radius: w.radius, activatesAt: w.activatesAt, expiresAt: w.expiresAt })),
    poisoned: [...room.poison.entries()].filter(([id, dot]) => dot.expiresAt > Date.now() && (room.players.get(id)?.alive || room.bots.get(id)?.alive)).map(([id, dot]) => ({ id, expiresAt: dot.expiresAt })),
    // Only living targets can be on fire; dead bodies and respawns are clean.
    burning: [...room.burning.entries()].filter(([id, until]) => until > Date.now() &&
      (room.players.get(id)?.alive || room.bots.get(id)?.alive)).map(([id, expiresAt]) => ({id,expiresAt})),
    wonderFields: [...room.wonderFields.values()].map(({id,ownerId,ownerTeam,weaponId,kind,pos,radius,expiresAt})=>({id,ownerId,ownerTeam,weaponId,kind,pos,radius,expiresAt})),
    stormMines: [...room.stormMines.values()].map(({id,pos,expiresAt,ownerId,ownerTeam})=>({id,pos,expiresAt,ownerId,ownerTeam})),
    ...(room.mode === "ctf" ? { ctfFlags: room.flags, ctfOvertime: room.overtime,
      ctfBases: {red:ctfBase("red",room.map),blue:ctfBase("blue",room.map)}, ctfRulesVersion: 2 } : {}),
    ...(room.hardpointState ? { hardpoint: room.hardpointState } : {}),
    ...(room.searchDestroyState ? { searchDestroy: room.searchDestroyState } : {}),
    ...(room.mode==="frontier" ? { droppedWeapons:[...room.droppedWeapons.values()], frontierAmmoRemaining: Object.fromEntries([...room.players.values()].map(player=>{
      const loadout=room.loadouts.get(player.id);
      const attachments=loadout?.secondaryWeaponId===player.weaponId?loadout.secondaryAttachments:loadout?.attachments;
      const mag=computeEffectiveStats(weaponById(player.weaponId),attachments).magSize;
      return [player.id,room.frontierAmmoRemaining?.get(player.id)??(mag+frontierReserveAmmo(mag*3))] as const;
    })) } : {}),
    ...(reactorObjective(room.map)?{
      orbitalCharge:room.orbitalCharge,
      orbitalHolders:[...room.orbitalHolders],orbitalRulesVersion:ORBITAL_RULES_VERSION,
    }:{}),
    // Scavenger boxes are private to the killer; they must never be broadcast in shared snapshots.
    ...(room.mode === "killconfirmed" ? {
      tags: [...room.tags.values()],
      tagStats: Object.fromEntries([...room.scores.keys()].map(id => [id, {
        confirmations: room.tagConfirmations.get(id) ?? 0,
        denials: room.tagDenials.get(id) ?? 0,
      }])),
    } : {}),
  };
  if (room.mode === "survival") {
    const enemiesLeft = [...room.bots.values()].filter((b) => b.alive).length;
    base.survivalObjective=room.survivalObjective;
    base.operation=room.operation;
    (base as any).wave = room.wave;
    (base as any).survivalTier = room.config.survivalTier;
    (base as any).waveActive = room.waveActive;
    (base as any).enemiesLeft = enemiesLeft;
    (base as any).reinforcements = room.reinforcements;
    (base as any).prepLeft = Math.max(0, Math.ceil(room.prepLeft));
    (base as any).survivalPlayerRanks = Object.fromEntries([...room.players.keys()].map(id=>[id,room.survivalRanks.get(id)??{}]));
    (base as any).survivalPaused = survivalPauseActive(room.players.size,room.survivalOffers.size,room.survivalMenuPaused);
    (base as any).survivalUpgradePendingCount = room.survivalOffers.size;
    (base as any).survivalUpgradeSecondsLeft = room.survivalUpgradeDeadline===null
      ? undefined : remainingSurvivalUpgradeSeconds(room.survivalUpgradeDeadline,Date.now());
  }
  // Include the pre-match countdown so the client can render the big "GET READY"
  // overlay + freeze local gameplay during the countdown.
  if (room.preMatchCountdown > 0) {
    (base as any).preMatchCountdown = Math.max(0, Math.ceil(room.preMatchCountdown));
  }
  // Include the resolved gungameWeapons list so late-joining clients (and any
  // client that missed the matchStarted broadcast) sync to the shared per-match
  // progression. This guarantees ALL players see the same weapon tiers.
  if (room.mode === "gungame" && room.gungameWeapons.length > 0) {
    (base as any).gungameWeapons = room.gungameWeapons;
    // The kit is shared match state too; late joiners must not miss it when
    // they did not receive the original matchStarted packet.
    (base as any).gungameAttachments = room.gungameAttachments;
  }
  return base;
}

function snapshotForPlayer(room:Room,viewer:PlayerNet,base:S2C=snapshot(room)):S2C {
  const state=room.searchDestroyState;
  // Defenders know the bomb is armed and can hear its fuse, but the server does
  // not send them the planted site or world position. Attackers retain both.
  if(base.t==="snapshot"&&room.mode==="searchdestroy"&&state?.bomb.status==="planted"&&
     viewer.team!==state.attackerTeam){
    return {...base,searchDestroy:{...state,bomb:{...state.bomb,siteId:null,pos:[0,0,0]}}} as S2C;
  }
  return base;
}

function broadcastRoomSnapshot(room:Room):void {
  const base=snapshot(room);
  if(room.mode==="searchdestroy"&&room.searchDestroyState?.bomb.status==="planted"){
    for(const viewer of room.players.values())
      io.to(viewer.id).emit("message",snapshotForPlayer(room,viewer,base));
  }else{
    io.to(room.id).emit("message",base);
  }
}

function toSnap(p: PlayerNet,loadout?:LoadoutWire): SnapshotPlayer {
  // Advance authoritative recharge even while the shield is holstered.
  const shield=tickRiotShield(p.riotShieldHp??RIOT_SHIELD_HP,p.riotShieldReadyAt??0,Date.now());
  p.riotShieldHp=shield.hp;p.riotShieldReadyAt=shield.readyAt;
  const currentCharm=loadout && p.weaponId===loadout.weaponId ? loadout.primaryCharmId :
    loadout && p.weaponId===loadout.secondaryWeaponId ? loadout.secondaryCharmId :
    loadout && p.weaponId===loadout.meleeWeaponId ? loadout.meleeCharmId : "none";
  const boss = (p as PlayerNet & {ai?:BotAI}).ai?.boss;
  return {
    id: p.id, name: p.name, team: p.team, isBot: p.isBot,
    pos: p.pos, yaw: p.yaw, pitch: p.pitch, health: p.health, alive: p.alive,
    weaponId: p.weaponId, weaponSkinId: p.weaponSkinId, playerSkinId: p.playerSkinId,
    akimbo:isAkimboWeapon(p.weaponId,p.weaponId===loadout?.weaponId
      ?loadout.attachments?.grip:p.weaponId===loadout?.secondaryWeaponId
        ?loadout.secondaryAttachments?.grip:null),
    akimboSightId:isAkimboWeapon(p.weaponId,p.weaponId===loadout?.weaponId
      ?loadout.attachments?.grip:loadout?.secondaryAttachments?.grip)
      ?(p.weaponId===loadout?.weaponId?loadout.attachments?.sight:loadout?.secondaryAttachments?.sight)??undefined:undefined,
    akimboBarrelId:isAkimboWeapon(p.weaponId,p.weaponId===loadout?.weaponId
      ?loadout.attachments?.grip:loadout?.secondaryAttachments?.grip)
      ?(p.weaponId===loadout?.weaponId?loadout.attachments?.barrel:loadout?.secondaryAttachments?.barrel)??undefined:undefined,
    // Defensively exclude Wonder charms even if a stale snapshot or loadout supplied one.
    charmId:weaponSupportsCharm(weaponById(p.weaponId))?(currentCharm??"none"):"none",nameplateId:p.nameplateId,
    perkId:loadout?.perkId,
    survivalRole:p.survivalRole,survivalMaxHealth:p.survivalMaxHealth,survivalAbilityLeft:p.survivalAbilityLeft,
    bossMaxHealth:p.bossMaxHealth,
    eliteMaxHealth:p.eliteMaxHealth,
    bossCharge:boss?bossShockwaveCharge(boss.nextSkillAt,Date.now()):undefined,
    riotShieldHp:p.riotShieldHp??RIOT_SHIELD_HP,riotShieldRaised:p.riotShieldRaised??false,riotShieldReadyAt:p.riotShieldReadyAt??0,
    kills: p.kills, deaths: p.deaths, aiming: (p as PlayerNet & { ai?: BotAI }).ai?.aiming ?? false, reloading: false,
    spawnProtectedUntil: p.spawnProtectedUntil && p.spawnProtectedUntil > Date.now() ? p.spawnProtectedUntil : 0,
  };
}

function allCombatants(room: Room): PlayerNet[] {
  return [...room.players.values(), ...room.bots.values()];
}

const OPERATION_ESCORT_TARGET_ID="__operation_escort__";
function operationEscortTarget(room:Room):PlayerNet|null {
  const state=room.operation,goal=state&&operationById(state.missionId)?.objectives[state.stage];
  if(!state||state.status!=="active"||!(goal?.kind==="escort"||(goal?.kind==="survive"&&goal.targetHp!==undefined))||!state.escortPos||(state.escortHp??0)<=0)return null;
  return {id:OPERATION_ESCORT_TARGET_ID,name:goal.payload??"Escort vehicle",team:"blue",isBot:false,
    pos:[...state.escortPos] as Vec3,yaw:0,pitch:0,health:state.escortHp!,alive:true,weaponId:"rifle_m4",
    weaponSkinId:"default",playerSkinId:"",kills:0,deaths:0,lastShotAt:0};
}
function roomCombatantById(room:Room,id:string):PlayerNet|undefined {
  return id===OPERATION_ESCORT_TARGET_ID?operationEscortTarget(room)??undefined:room.bots.get(id)??room.players.get(id);
}
function allCombatantsWithEscort(room:Room):PlayerNet[] {
  const escort=operationEscortTarget(room);
  return escort?[...allCombatants(room),escort]:allCombatants(room);
}

// Shared limb-inclusive humanoid ray collision (see combat-hitboxes.ts).

// ---- LOS & hit detection ----------------------------------------------------
function losBlocked(room: Room, origin: Vec3, dir: Vec3, maxT: number, ignoreOperationCart=false): boolean {
  for (const c of coverForRay(room,origin,dir,maxT)) {
    if(ignoreOperationCart&&c.environmentId==="operation-escort-cart")continue;
    const t = rayBox(origin, dir, c.pos, c.size);
    if (t !== null && t > 1e-4 && t < maxT) return true;
  }
  return false;
}

/** Broadcast gunfire reveal only to nearby enemy clients; suppressors shrink its radius. */
function broadcastRadarPing(room: Room, shooter: PlayerNet, suppressed: boolean) {
  const now = Date.now();
  for (const viewer of room.players.values()) {
    if (!viewer.alive || viewer.id === shooter.id || friendlyOnRadar(room.mode, viewer.team, shooter.team)) continue;
    if (!canHearGunshot({ x: viewer.pos[0], z: viewer.pos[2] }, { x: shooter.pos[0], z: shooter.pos[2] }, suppressed)) continue;
    const viewerPerk = room.loadouts.get(viewer.id)?.perkId;
    io.to(viewer.id).emit("message", { t: "radarPing", attackerId: shooter.id, pos: shooter.pos, expiresAt: radarExpiresAt(now, viewerPerk), durationMs: radarDurationMs(viewerPerk) } as S2C);
  }
}
/** Immediately clear third-person shield before the next snapshot. */
function clearSpawnProtection(room: Room, combatant: PlayerNet) {
  if (!combatant.spawnProtectedUntil) return;
  combatant.spawnProtectedUntil = 0;
  io.to(room.id).emit("message", { t: "protectionEnded", playerId: combatant.id } as S2C);
}

function fireRay(room: Room, attackerId: string, origin: Vec3, dir: Vec3, weaponId: string, range: number, falloffEndMultiplier = 1.6, hitMines = true): { victim: PlayerNet; t: number; head: boolean; shield?: boolean } | null {
  const attacker = room.players.get(attackerId) ?? room.bots.get(attackerId);
  const attackerTeam = attacker?.team;
  let nearest: { victim: PlayerNet; t: number; head: boolean; shield?: boolean } | null = null;
  for (const p of allCombatantsWithEscort(room)) {
    if (p.id === attackerId) continue;
    if (!p.alive) continue;
    if(p.id!==OPERATION_ESCORT_TARGET_ID&&room.config.friendlyFire===false&&p.team===attackerTeam&&!isFreeForAllMode(room.mode))continue;
    if(p.id===OPERATION_ESCORT_TARGET_ID){
      // Only hostile bots can damage the co-op escort objective. Human players
      // are always on the protected side, regardless of their local team flag.
      if (!attacker?.isBot) continue;
      const cartBox=operationCartCollider({escortPos:p.pos,escortYaw:room.operation?.escortYaw});
      const cartHit=cartBox?rayBox(origin,dir,cartBox.pos,cartBox.size):null;
      if(cartHit!==null&&cartHit>=0&&cartHit<=range*falloffEndMultiplier&&(!nearest||cartHit<nearest.t))nearest={victim:p,t:cartHit,head:false};
      continue;
    }
    const panel=rayRiotShield(origin,dir,p);
    if(panel!==null&&panel<=range*falloffEndMultiplier&&(!nearest||panel<nearest.t))nearest={victim:p,t:panel,head:false,shield:true};
    const hit = rayCombatantHit(origin, dir, p.pos);
    if (hit && hit.t <= range * falloffEndMultiplier) {
      if (!nearest || hit.t < nearest.t) nearest = { victim: p, t: hit.t, head: hit.head };
    }
  }
  // The first bullet collision can be an armed mine, even with no combatant
  // in sight. A character or opaque cover in front of it blocks the shot.
  if (hitMines) {
    const maxDistance = range * falloffEndMultiplier;
    const coverStop = traceCoverPenetration(coverForRay(room,origin,dir,maxDistance), origin, dir, maxDistance, 0).blockedAt;
    if (shootEquipmentMine(room, origin, dir,
      Math.min(maxDistance, coverStop ?? Infinity, nearest?.t ?? Infinity)) !== null) return null;
  }
  if (!nearest) return null;
  if (losBlocked(room, origin, dir, nearest.t,nearest.victim.id===OPERATION_ESCORT_TARGET_ID)) return null;
  return nearest;
}

/** Damage and broadcast cover impacts after target selection for the current pellet.
 * The fatal pellet still sees the pre-break collision, while the NEXT pellet/shot
 * sees the newly opened passage. Never use client-reported cover damage. */
function hitMaterialCover(room: Room, origin: Vec3, dir: Vec3, eff: WeaponStats,
  stopAt: number): void {
  const first=closestCoverHit(coverForRay(room,origin,dir,maxWeaponHitRange(eff.range,eff)),origin,dir,maxWeaponHitRange(eff.range,eff),rayBox);
  if(first && first.distance<=stopAt+.05){
    const id=coverIdForBox(first.box);
    if(id)damageServerCover(room,id,eff.damage);
  }
  const impacts=damageBallisticCoverOnShot(room.map,room.materialCoverHp,room.materialCoverDestroyed,
    origin,dir,maxWeaponHitRange(eff.range,eff),eff.coverPenetration ?? 0,eff.damage,stopAt);
  // A previously shattered window must not remain in the city LOS broadphase:
  // the next blast and the next shot can use the newly opened line of sight.
  if(impacts.some(impact=>impact.destroyed))invalidateMapCoverIndex(room.map);
  for (const impact of impacts) {
    io.to(room.id).emit("message",{t:"materialCoverImpact",impact} as S2C);
  }
}

/** Online detonations damage map cover only on the authoritative server. */
function blastMaterialCover(room:Room,pos:Vec3,radius:number,damage:number,sourceId:string):void{
  blastServerCover(room,pos,radius,damage);
  const impacts=damageBallisticCoverFromExplosion(room.map,room.materialCoverHp,
    room.materialCoverDestroyed,pos,radius,damage,sourceId);
  // Shattered map panels must immediately leave Afterlight's cached LOS index.
  if(impacts.some(impact=>impact.destroyed))invalidateMapCoverIndex(room.map);
  for(const impact of impacts)
    io.to(room.id).emit("message",{t:"materialCoverImpact",impact} as S2C);
}

/** Remove mines immediately when an owner dies or exits, and sync all clients. */
function removeMinesOwnedBy(room: Room, ownerId: string): void {
  for (const [id, mine] of room.equipmentMines) {
    if (mine.ownerId !== ownerId) continue;
    room.equipmentMines.delete(id);
    io.to(room.id).emit("message", { t: "equipmentMineRemoved", mineId: id } as S2C);
  }
}

/** One detonation entry point for proximity and shot-triggered mines.
 * Gunfire causes ordinary splash; a proximity trigger additionally receives
 * the direct lethal hit. All damage and kills belong to the mine's owner. */
function detonateEquipmentMine(room: Room, id: string, mine: { pos: Vec3; ownerId: string }, triggerId?: string): void {
  if (!room.equipmentMines.has(id)) return;
  room.equipmentMines.delete(id); // prevents double detonation
  const owner = room.players.get(mine.ownerId) ?? room.bots.get(mine.ownerId);
  if (!mineOwnerActive(owner)) {
    io.to(room.id).emit("message", { t: "equipmentMineRemoved", mineId: id } as S2C);
    return;
  }
  io.to(room.id).emit("message", { t: "equipmentFx", equipmentId: "mine", position: mine.pos,
    ownerId: mine.ownerId, mineId: id, mineState: "triggered" } as S2C);
  destroyTurretsNear(room, mine.pos, MINE_SPLASH_RADIUS);
  const origin: Vec3 = [mine.pos[0], mine.pos[1] + .2, mine.pos[2]];
  for (const victim of allCombatants(room)) {
    if (!victim.alive || victim.spawnProtectedUntil && victim.spawnProtectedUntil > Date.now()) continue;
    if (victim.id !== mine.ownerId && !isFreeForAllMode(room.mode) &&
        victim.team === owner.team) continue;
    const contact = mineContactPoint(origin, victim.pos);
    const distance = blastDistance(origin, contact);
    if (distance > MINE_SPLASH_RADIUS || !hasLineOfSight(room, origin, contact)) continue;
    const direct = victim.id === triggerId;
    const damage = direct ? equipmentById("mine").damage : mineSplashDamage(distance);
    if (damage > 0) applyDamage(room, mine.ownerId, victim, damage, false, "equipment_mine", false, direct);
    if (room.ended) break;
  }
  blastMaterialCover(room, mine.pos, MINE_SPLASH_RADIUS, equipmentById("mine").damage, "mine");
}

/** Called only for accepted, server-validated firing rays. */
function shootEquipmentMine(room: Room, origin: Vec3, dir: Vec3, maxDistance: number): number | null {
  if (!room.equipmentMines.size || maxDistance <= 0) return null;
  const candidates = [...room.equipmentMines].map(([id, mine]) => ({ id, pos: mine.pos, ownerId: mine.ownerId }));
  const hit = closestShotMine(candidates, origin, dir, maxDistance);
  if (!hit) return null;
  detonateEquipmentMine(room, hit.mine.id, hit.mine);
  return hit.distance;
}

/** Conventional hitscan rounds can cross explicitly tagged thin cover.
 * Structural cover, Bulwark shields and protected spawns still absorb shots. */
function firePenetratingRay(room: Room, attackerId: string, origin: Vec3, dir: Vec3,
  range: number, eff: WeaponStats, phasebreaker=false): { hits:{ victim: PlayerNet; t: number; head: boolean; shield?: boolean; damageScale: number }[]; stoppedAt:number } {
  if (!eff.bodyPenetration && !(eff.coverPenetration ?? 0)) {
    const first = fireRay(room, attackerId, origin, dir, "", range, eff.falloffEndMultiplier, false);
    const maxDistance = maxWeaponHitRange(range, eff);
    const coverStop = traceCoverPenetration(coverForRay(room,origin,dir,maxDistance), origin, dir, maxDistance, 0).blockedAt;
    const mineAt = shootEquipmentMine(room, origin, dir,
      Math.min(maxDistance, coverStop ?? Infinity, first?.t ?? Infinity));
    if (mineAt !== null) return { hits: [], stoppedAt: mineAt };
    return {hits:first ? [{ ...first, damageScale: 1 }] : [],stoppedAt:first?.t??Infinity};
  }
  const attacker = room.players.get(attackerId) ?? room.bots.get(attackerId);
  const maxDistance = maxWeaponHitRange(range, eff);
  const contacts: BodyRayContact<PlayerNet>[] = [];
  for (const target of allCombatantsWithEscort(room)) {
    if (!target.alive || target.id === attackerId) continue;
    if (target.id!==OPERATION_ESCORT_TARGET_ID&&room.config.friendlyFire === false && target.team === attacker?.team &&
        !isFreeForAllMode(room.mode)) continue;
    const cart=target.id===OPERATION_ESCORT_TARGET_ID;
    const panel=cart?null:rayRiotShield(origin,dir,target);
    const body=cart?null:rayCombatantHit(origin,dir,target.pos);
    const cartHit=cart?rayBox(origin,dir,[target.pos[0],target.pos[1]+.85,target.pos[2]],[2,1.5,3]):null;
    const shieldFirst=panel!==null&&panel>=0&&(!body||panel<body.t);
    const t=cart?cartHit:shieldFirst?panel!:body?.t;
    if(t===undefined||t===null||t<0)continue;
    contacts.push({target,t,head:shieldFirst?false:!!body?.head,shield:shieldFirst,protected:(target.spawnProtectedUntil??0)>Date.now()});
  }
  const resolved=resolveMaterialPenetrationShot(contacts,coverForRay(room,origin,dir,maxDistance),origin,dir,maxDistance,
      eff.bodyPenetration,eff.coverPenetration,phasebreaker);
  // Material-penetrating ammunition still requires an unobstructed ray to the
  // mine and cannot detonate one through a combatant in front of it.
  const firstVictimAt = resolved.hits.reduce((min, hit) => Math.min(min, hit.t), Infinity);
  const coverStop = traceCoverPenetration(coverForRay(room,origin,dir,maxDistance), origin, dir, maxDistance,
    eff.coverPenetration ?? 0, phasebreaker).blockedAt;
  const mineAt = shootEquipmentMine(room, origin, dir,
    Math.min(maxDistance, coverStop ?? Infinity, resolved.stoppedAt, firstVictimAt));
  if (mineAt !== null) return { hits: [], stoppedAt: mineAt };
  return {hits:resolved.hits.map(({ target, t, head, shield, damageScale }) => (
    { victim: target, t, head, shield, damageScale })),stoppedAt:resolved.stoppedAt};
}

// Determine the victim's "kill difficulty" for rewards scaling. Bot victims
// use their AI's resolved difficulty; human victims are treated as "veteran"
// (the top tier — PvP kills are the most valuable).
function victimKillDifficulty(victim: PlayerNet): KillDifficulty {
  const bot = victim as PlayerNet & { ai?: BotAI };
  if (victim.isBot && bot.ai) return bot.ai.difficulty;
  return "enemy_player";
}

/** Dense smoke screen: large enough and long enough that it actually denies a
 *  sightline instead of being a small see-through haze. */
const SMOKE_CLOUD_RADIUS = 6.2;
const SMOKE_CLOUD_MS = 7800;

const DRILL_PUNCTURABLE_MATERIALS=new Set(["glass","thin_wood","light_cover","sheet_metal"]);
/** Drill rounds pierce glass, thin wood, light cover and sheet metal — the same
 *  soft-surface rule the shared ballistic trace uses (soft materials only exist
 *  on `cover` colliders). Concrete, reinforced walls, structural solids and
 *  environment walls stop the round, and a stopped round does not explode. */
function drillRoundPunches(box:CoverBox):boolean{
  if(box.kind!=="cover"||box.environmentId||!box.material)return false;
  return DRILL_PUNCTURABLE_MATERIALS.has(box.material);
}

// ---- Special weapons: shared authoritative server state ----
/** Authoritative heat shot. `conversion` marks a heat CONVERSION attachment on a
 * weapon that still owns a real belt (Hailstrom + Overdrive, Electron +
 * Precision Charge): those refuse only the shot that would trip the overheat
 * lockout, so the gauge can be seen filling and emptying instead of stopping
 * the gun at a fraction of its track. */
/** The gauge as it stands, without spending a shot on it. Used to price a
 * Precision Charge shot, because the charge IS the heat the weapon already has. */
function peekHeat(room: Room, playerId: string, special: HeatConfig, now: number): HeatState {
  const old = room.specialHeat.get(playerId) ?? { ...freshHeat(), updatedAt: now, ventUntil: 0 };
  const state = old.ventUntil && old.ventUntil <= now
    ? { ...old, heat: 0, locked: false, ventUntil: 0 } : old;
  return coolHeat(state, special, (now - state.updatedAt) / 1000, now);
}

function allowHeatShot(room: Room, playerId: string, special: HeatConfig, now: number, extraHeat=0, conversion=false, heatFloor=0): boolean {
  const key = playerId;
  const old = room.specialHeat.get(key) ?? { ...freshHeat(), updatedAt: now, ventUntil: 0 };
  if (old.ventUntil > now) return false;
  if (old.ventUntil && old.ventUntil <= now) { old.heat = 0; old.locked = false; old.ventUntil = 0; }
  const state = coolHeat(old, special, (now - old.updatedAt) / 1000, now);
  // A charge is not a second resource: it IS this gauge. The held sight lifts
  // the track to the level it has reached, and the shot is priced from there.
  if (heatFloor > state.heat) state.heat = Math.min(special.overheatAt, heatFloor);
  if (conversion && shotWouldOverheat(state, special, extraHeat)) {
    room.specialHeat.set(key, { ...state, updatedAt: now, ventUntil: 0 });
    return false;
  }
  const shot = addHeat(state, special, now, extraHeat);
  room.specialHeat.set(key, { ...(shot ?? state), updatedAt: now, ventUntil: 0 });
  return shot !== null;
}

function canChainThroughCover(room: Room, from: ArcCandidate, to: ArcCandidate): boolean {
  const o: Vec3 = [from.pos[0], from.pos[1] + 1.1, from.pos[2]];
  const delta: Vec3 = [to.pos[0] - from.pos[0], to.pos[1] - from.pos[1], to.pos[2] - from.pos[2]];
  const distance = Math.hypot(...delta) || 1;
  const dir: Vec3 = [delta[0] / distance, delta[1] / distance, delta[2] / distance];
  return !room.map.cover.some(box => { const t = rayBox(o, dir, box.pos, box.size); return t !== null && t >= 0 && t < distance; });
}

function applyArcChains(room: Room, attacker: PlayerNet, first: PlayerNet, baseDamage: number, special: Extract<NonNullable<ReturnType<typeof weaponById>["special"]>, {kind:"arc"}>) {
  let from: ArcCandidate = { id: first.id, pos: first.pos, team: first.team, alive: true };
  const visited = new Set([first.id]);
  for (let jump = 1; jump <= special.jumps && !room.ended; jump++) {
    const candidates: ArcCandidate[] = allCombatants(room)
      .filter(c => c.id !== attacker.id && (isFreeForAllMode(room.mode) || c.team !== attacker.team))
      .map(c => ({ id: c.id, pos: c.pos, team: c.team, alive: c.alive, protected: !!c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now() }));
    const next = nextArcTarget(from, candidates, visited, special.radius, true, (a, b) => canChainThroughCover(room, a, b));
    if (!next) break;
    visited.add(next.id);
    const fromPoint: Vec3 = [from.pos[0], from.pos[1] + 1.1, from.pos[2]];
    const toPoint: Vec3 = [next.pos[0], next.pos[1] + 1.1, next.pos[2]];
    io.to(room.id).emit("message", { t: "arcFx", from: fromPoint, to: toPoint } as S2C);
    const victim = allCombatants(room).find(c => c.id === next.id);
    if (victim?.alive) applyDamage(room, attacker.id, victim, baseDamage * Math.pow(special.decay, jump), false, "pistol_arc");
    from = next;
  }
}

function serverBoltLanding(room: Room, attackerId: string, origin: Vec3, dir: Vec3, range: number): Vec3 {
  const d = Math.hypot(...dir) || 1;
  const nd: Vec3 = [dir[0] / d, dir[1] / d, dir[2] / d];
  let distance = range;
  const cover = closestCoverHit(coverForRay(room,origin,nd,distance), origin, nd, distance, rayBox);
  if (cover) distance = Math.max(0, cover.distance);
  for (const c of allCombatants(room)) {
    if (c.id === attackerId || !c.alive) continue;
    const hit = rayCapsule(origin, nd, [c.pos[0], c.pos[1] + PLAYER_HEIGHT / 2, c.pos[2]], PLAYER_RADIUS, PLAYER_HEIGHT);
    if (hit && hit.t >= 0 && hit.t < distance) distance = hit.t;
  }
  // Bolts are collectible on the floor, including bolts that hit walls/players.
  return [origin[0] + nd[0] * distance, 0.4, origin[2] + nd[2] * distance];
}


/** Fixed tactical barricades are real world collision, replicated to all clients. */
function removeServerCover(room:Room,id:string):void{
  if(!room.deployedCovers.delete(id))return;
  room.map.cover=room.map.cover.filter(box=>box.environmentId!==DEPLOY_COVER_PREFIX+id);
  invalidateMapCoverIndex(room.map); // invalidate precomputed collision broadphase after removal
  io.to(room.id).emit("message",{t:"deployedCoverRemoved",id} as S2C);
}
function damageServerCover(room:Room,id:string,damage:number):void{
  const c=room.deployedCovers.get(id);
  if(!c||damage<=0)return;
  c.hp=coverNextHp(c.hp,damage);
  if(c.hp<=0){removeServerCover(room,id);return;}
  io.to(room.id).emit("message",{t:"deployedCoverDamaged",id,hp:c.hp} as S2C);
}
function deployServerCover(room:Room,player:PlayerNet,now:number):boolean{
  const place=coverPlacement(player.pos,player.yaw,room.map.cover,room.map.size,
    allCombatants(room).filter(c=>c.alive).map(c=>c.pos));
  if(!place)return false;
  for(const c of [...room.deployedCovers.values()])if(c.ownerId===player.id)removeServerCover(room,c.id);
  const cover:DeployedCover={id:genId("cover"),ownerId:player.id,ownerTeam:player.team,
    ...place,hp:DEPLOY_COVER_HP,expiresAt:now+DEPLOY_COVER_LIFETIME_MS};
  room.deployedCovers.set(cover.id,cover);
  room.map.cover=[...room.map.cover,...coverPanels(cover)];
  invalidateMapCoverIndex(room.map); // include new blockers in hitscan, LOS and bot pathing
  io.to(room.id).emit("message",{t:"deployedCoverPlaced",cover} as S2C);
  return true;
}
function blastServerCover(room:Room,pos:Vec3,radius:number,damage:number):void{
  for(const c of [...room.deployedCovers.values()]){
    const amount=coverExplosionDamage(c,pos,radius,damage);
    if(amount<=0)continue;
    const target=coverBlastContact(c,pos);
    if(blastUnobstructed(pos,target,roomCoverAlong(room,pos,target,2),DEPLOY_COVER_PREFIX+c.id))
      damageServerCover(room,c.id,amount);
  }
}
function syncServerTactical(room:Room,id:string):void{
  if(!room.players.has(id))return;
  const def=equipmentById(room.loadouts.get(id)?.equipmentId);
  io.to(id).emit("message",{t:"equipmentState",
    remaining:room.equipmentCharges.get(id)??def.charges,
    nextRechargeMs:Math.max(0,(room.equipmentRechargeAt.get(id)??0)-Date.now()),
  } as S2C);
}
function tickServerTactical(room:Room,now:number):void{
  for(const c of allCombatants(room)){
    const def=equipmentById(room.loadouts.get(c.id)?.equipmentId);
    const before:TacticalStock={charges:room.equipmentCharges.get(c.id)??def.charges,
      nextAt:room.equipmentRechargeAt.get(c.id)??0};
    const after=rechargeTactical(before,now,room.loadouts.get(c.id)?.perkId,def.charges);
    if(after.charges!==before.charges){
      room.equipmentCharges.set(c.id,after.charges);
      room.equipmentRechargeAt.set(c.id,after.nextAt);
      syncServerTactical(room,c.id);
    }
  }
}

/** Only the server chooses the item and explosion; client submits no position,
 * damage, victim list or equipment ID. */
function serverUseEquipment(room: Room, playerId: string): number | null {
  if (room.state !== "playing" || room.ended || room.preMatchCountdown > 0 || room.mode === "gungame") return null;
  const player=room.players.get(playerId) ?? room.bots.get(playerId);
  if (!player?.alive || room.downed.has(playerId)) return null;
  const def=equipmentById(room.loadouts.get(playerId)?.equipmentId);
  const left=room.equipmentCharges.get(playerId) ?? def.charges;
  const now=Date.now();
  if (!left || now-(room.equipmentLastAt.get(playerId)??0)<def.cooldownMs) return null;
  if(def.type==="cover" && !deployServerCover(room,player,now)){
    if(!player.isBot)io.to(playerId).emit("message",{t:"equipmentRejected",reason:"No space to deploy cover"} as S2C);
    return null;
  }
  room.equipmentLastAt.set(playerId,now);
  const stock=spendTactical({charges:left,nextAt:room.equipmentRechargeAt.get(playerId)??0},
    now,room.loadouts.get(playerId)?.perkId,def.charges);
  room.equipmentCharges.set(playerId,stock.charges);
  room.equipmentRechargeAt.set(playerId,stock.nextAt);
  if(def.type==="cover")return stock.charges;
  if(def.type==="stim") {
    player.health = Math.min(MAX_HEALTH, player.health + STIM_HEAL_AMOUNT);
    room.poison.delete(playerId);
    room.equipmentFlashUntil.delete(playerId);
    room.equipmentAdsBlockedUntil.delete(playerId);
    io.to(room.id).emit("message", { t: "equipmentFx", equipmentId: def.id, position: player.pos, ownerId: playerId } as S2C);
    return stock.charges;
  }
  const cp=Math.cos(player.pitch);
  const dir: Vec3=[Math.sin(player.yaw)*cp,Math.sin(player.pitch),Math.cos(player.yaw)*cp];
  const from: Vec3=[player.pos[0],player.pos[1]+EYE_HEIGHT*.86,player.pos[2]];
  const path: TimedProjectilePath=def.id==="frag" || def.id==="flashbang" || def.id==="smoke"
    ? tacticalGrenadePath(from,dir,room.map.cover,room.map.id)
    : calculateThrowPath(from,dir,def.id, (at,vector,distance)=> {
      const collision=closestCoverHit(coverForRay(room,at,vector,distance),at,vector,distance,rayBox);
      return collision?.distance ?? null;
    },player.pos[1]+.12);
  const impact=path.impact;
  if(def.type==="mine") {
    const mineId=genId("mine");
    const grounded=groundMineImpact(impact,player.pos[1],room.map.cover);
    room.equipmentMines.set(mineId,{ownerId:playerId,pos:grounded});
    io.to(room.id).emit("message",{t:"equipmentFx",equipmentId:def.id,position:grounded,ownerId:playerId,mineId,mineState:"placed"} as S2C);
  } else {
    // Clients reconstruct the full throw from sampled positions. This first
    // event is visual only; impact damage is applied after the flight time.
    // Flight timestamps are necessary to render wall/floor ricochets correctly.
    const indices=path.points.map((_,i)=>i).filter(i=>i%3===0||i===path.points.length-1||
      path.timesMs?.some((time,j)=>j===i&&path.bounces?.some(b=>Math.abs(b.timeMs-time)<.001)));
    const sampled=indices.map(i=>path.points[i]);
    const pathTimesMs=path.timesMs && indices.map(i=>path.timesMs![i]);
    io.to(room.id).emit("message",{t:"equipmentFx",equipmentId:def.id,position:impact,ownerId:playerId,path:sampled,pathTimesMs,flightMs:path.flightMs} as S2C);
    setTimeout(()=>{
      if(room.ended || room.state!=="playing")return;
      if(def.type==="knife" || def.type==="poison" || def.type==="taser") {
        // Segment-based projectile collision: the first unprotected enemy near
        // the actual flight path is hit, rather than a hitscan shot at button-down.
        let closest:{victim:PlayerNet;distance:number}|null=null;
        for(const victim of allCombatants(room)) {
          if(!victim.alive || victim.id===playerId || room.mode!=="ffa" && victim.team===player.team ||
              victim.spawnProtectedUntil && victim.spawnProtectedUntil>Date.now())continue;
          const center: Vec3=[victim.pos[0],victim.pos[1]+1.0,victim.pos[2]];
          for(let i=1;i<path.points.length;i++){
            const a=path.points[i-1],b=path.points[i];
            const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2];
            const sq=vx*vx+vy*vy+vz*vz || 1;
            const t=Math.max(0,Math.min(1,((center[0]-a[0])*vx+(center[1]-a[1])*vy+(center[2]-a[2])*vz)/sq));
            const d=Math.hypot(center[0]-a[0]-vx*t,center[1]-a[1]-vy*t,center[2]-a[2]-vz*t);
            if(d<.82 && (!closest || i+t<closest.distance))closest={victim,distance:i+t};
          }
        }
        if(closest){const target:PlayerNet=closest.victim;
          const victimPerk = room.loadouts.get(target.id)?.perkId;
          const debuffMul = tacticalDebuffMultiplier(victimPerk);
          applyDamage(room,playerId,target,def.damage,false,`equipment_${def.id}`,false,def.type==="knife");
          if(target.alive && def.type==="poison")room.poison.set(target.id,{attackerId:playerId,weaponId:`equipment_${def.id}`,expiresAt:Date.now()+Math.round(4500*debuffMul),tickAt:Date.now()+500});
          if(target.alive && def.type==="taser"){
            const taserMs = Math.round(TASER_ADS_BLOCK_MS * debuffMul);
            const blockedUntil=Date.now()+taserMs;
            room.equipmentAdsBlockedUntil.set(target.id,Math.max(room.equipmentAdsBlockedUntil.get(target.id)??0,blockedUntil));
            room.adsStartedAt.delete(target.id); // No stale ADS charge or Deadlock targeting
            if(target.isBot){
              const ai=room.bots.get(target.id)?.ai;
              if(ai)ai.aiming=false;
            }
            io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"taser",victimId:target.id,durationMs:taserMs} as S2C);
            if(!target.isBot)io.to(target.id).emit("message",{t:"equipmentStatus",effect:"taser",durationMs:taserMs} as S2C);
          }
        }
      } else if(def.type==="smoke") {
        const smokeNow=Date.now();
        for(const id of room.smokeClouds.keys())if(room.smokeClouds.get(id)!.expiresAt<=smokeNow)room.smokeClouds.delete(id);
        while(room.smokeClouds.size>=8)room.smokeClouds.delete(room.smokeClouds.keys().next().value!);
        const id=genId("smoke"),data={id,pos:impact,radius:def.radius,expiresAt:smokeNow+SMOKE_GRENADE_DURATION_MS,ownerId:playerId};
        room.smokeClouds.set(id,{pos:impact,radius:data.radius,expiresAt:data.expiresAt,ownerId:playerId});
        io.to(room.id).emit("message",{t:"smokeFx",...data} as S2C);
      } else {
        if (def.type === "blast") destroyTurretsNear(room, impact, def.radius);
        // Blast occurs at landing, not at release. Flash affects the thrower
        // too when caught in line of sight, with stronger exposure nearby.
        for(const victim of allCombatants(room)) {
          if(!victim.alive || (def.type!=="flash" && !blastCanDamage(playerId,player.team,victim.id,victim.team,room.mode)))continue;
          if(victim.spawnProtectedUntil && victim.spawnProtectedUntil>Date.now())continue;
          const center:Vec3=[victim.pos[0],victim.pos[1]+1,victim.pos[2]];
          const dst=blastExposureDistance(impact,center,def.radius,(_from,to)=>
            hasLineOfSight(room,[impact[0],impact[1]+.3,impact[2]],to));
          if(dst===null)continue;
          if(def.type==="blast")applyDamage(room,playerId,victim,fragDamage(dst),false,`equipment_${def.id}`);
          if(def.type==="flash"){
            const debuffMul = tacticalDebuffMultiplier(room.loadouts.get(victim.id)?.perkId);
            const duration=Math.round(flashDurationMs(dst)*debuffMul);
            const visualMs=Math.round(duration*flashFacingExposure(
              [victim.pos[0],victim.pos[1]+1,victim.pos[2]],victim.yaw,impact));
            if(visualMs>0){
              room.equipmentFlashUntil.set(victim.id,Math.max(room.equipmentFlashUntil.get(victim.id)??0,Date.now()+visualMs));
              io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"flash",victimId:victim.id,durationMs:visualMs} as S2C);
            }
            // Hearing is omnidirectional when LOS permits; eyesight is not.
            if(!victim.isBot)io.to(victim.id).emit("message",
              {t:"equipmentStatus",effect:"flash",durationMs:duration,visualDurationMs:visualMs} as S2C);
          }
        }
        if(def.type==="blast")blastMaterialCover(room,impact,def.radius,def.damage,def.id);
      }
    },path.flightMs);
  }
  return stock.charges;
}

/** Explosive and melee hits destroy Bullet Spitter immediately. */
function destroyTurretsNear(room: Room, pos: Vec3, radius: number, onlyOwner?: string) {
  // Blast effects also destroy hovering drones; no teammate damage to operators.
  for(const [id,d] of room.harbingerDrones){
    if(onlyOwner&&d.ownerId!==onlyOwner)continue;
    if(Math.hypot(d.pos[0]-pos[0],d.pos[1]-pos[1],d.pos[2]-pos[2])>radius+.5)continue;
    room.harbingerDrones.delete(id);
    io.to(room.id).emit("message",{t:"harbingerRemoved",id} as S2C);
  }
  for (const [id, turret] of room.turrets) {
    if (onlyOwner && turret.ownerId !== onlyOwner) continue;
    if (Math.hypot(turret.pos[0] - pos[0], turret.pos[2] - pos[2]) > radius) continue;
    room.turrets.delete(id);
    io.to(room.id).emit("message", { t: "turretRemoved", id } as S2C);
  }
}

/** Melee must actually reach and face the turret, unlike a radial blast. */
function destroyTurretsHitByMelee(room: Room, player: PlayerNet, range: number) {
  for (const [id,turret] of room.turrets) {
    const distance = Math.hypot(turret.pos[0]-player.pos[0],turret.pos[2]-player.pos[2]);
    if (distance > range || !turretCanTrack(player.pos,player.yaw,turret.pos,range)) continue;
    if (!hasLineOfSight(room,[player.pos[0],player.pos[1]+1,player.pos[2]],
      [turret.pos[0],turret.pos[1]+.7,turret.pos[2]])) continue;
    room.turrets.delete(id);
    io.to(room.id).emit("message",{t:"turretRemoved",id} as S2C);
  }
}

/** One authoritative ammo reserve shared by slot-3 throws and F quick throws.
 * Both inputs pass through this short, cover-blocked ray with zero penetration. */
function syncThrowingKnifeAmmo(room:Room,p:PlayerNet,now:number){
  if(p.isBot)return;
  const state=room.throwingKnives.get(p.id)??fullThrowingKnives();
  io.to(p.id).emit("message",{t:"knifeAmmo",charges:state.charges,
    rechargeMs:throwingKnifeRemainingMs(state,now,room.mode==="gungame")} as S2C);
}
function throwKnifeFrom(room:Room,p:PlayerNet,origin:Vec3,dir:Vec3,now:number,skinId="default"):boolean{
  if(![...origin,...dir].every(Number.isFinite)||
     Math.abs(Math.hypot(...dir)-1)>.2||
     Math.hypot(origin[0]-p.pos[0],origin[1]-p.pos[1],origin[2]-p.pos[2])>3)return false;
  const state=room.throwingKnives.get(p.id)??fullThrowingKnives();
  const spent=spendThrowingKnife(state,now,room.mode==="gungame");
  if(!spent){syncThrowingKnifeAmmo(room,p,now);return false;}
  room.throwingKnives.set(p.id,spent);
  const bot=room.bots.get(p.id);
  if(bot)bot.ai.ammoInMag=spent.charges;
  p.lastShotAt=now;
  clearSpawnProtection(room,p);
  syncThrowingKnifeAmmo(room,p,now);
  const weapon=weaponById(THROWING_KNIVES_ID);
  const hit=firePenetratingRay(room,p.id,origin,dir,THROWING_KNIFE_RANGE,weapon.stats)
    .hits.find(h=>h.t<=THROWING_KNIFE_RANGE);
  if(hit)applyDamage(room,p.id,hit.victim,weapon.stats.damage*
    (hit.head?weapon.stats.headshotMult:1),hit.head,THROWING_KNIVES_ID,hit.shield);
  io.to(room.id).emit("message",{t:"shotFx",origin,dir,weaponId:THROWING_KNIVES_ID,
    attackerId:p.id,skinId,suppressed:true} as S2C);
  return true;
}
function tickThrowingKnifeRecovery(room:Room,now:number){
  if(room.mode!=="gungame")return;
  for(const [id,state] of room.throwingKnives){
    const next=tickThrowingKnives(state,now,true);
    if(next===state)continue;
    room.throwingKnives.set(id,next);
    const p=room.players.get(id)??room.bots.get(id);
    if(!p)continue;
    const bot=room.bots.get(id);if(bot)bot.ai.ammoInMag=next.charges;
    syncThrowingKnifeAmmo(room,p,now);
  }
}

/** Identical authoritative melee selection for equipped slot-3 swings and F.
 * Throwing knives use a dedicated limited-ammunition projectile, not this arc.
 */
function applyMeleeStrike(room:Room,attacker:PlayerNet,weaponId:string,now:number,weaponLabel?:string,damageOverride?:number):boolean{
  const weapon=weaponById(weaponId),attack=weaponId===RIOT_SHIELD_ID
    ? riotBashProfile() : quickMeleeProfile(weapon.stats,weaponId);
  destroyTurretsHitByMelee(room,attacker,attack.reach);
  const target=chooseQuickMeleeTarget(attacker.pos,attacker.yaw,
    allCombatantsWithEscort(room).filter(c=>c.id!==attacker.id).map(c=>({
      id:c.id,pos:c.pos,alive:c.alive,
      protected:(c.spawnProtectedUntil??0)>now,
      friendly:room.config.friendlyFire===false&&!isFreeForAllMode(room.mode)&&c.id!==OPERATION_ESCORT_TARGET_ID&&c.team===attacker.team,
    })),
    (c,dist)=>{
      const eye:Vec3=[attacker.pos[0],attacker.pos[1]+1.1,attacker.pos[2]];
      const dir:Vec3=[(c.pos[0]-attacker.pos[0])/dist,0,(c.pos[2]-attacker.pos[2])/dist];
      return !losBlocked(room,eye,dir,Math.max(.01,dist-.15),c.id===OPERATION_ESCORT_TARGET_ID);
    },attack.reach,attack.halfArcDegrees);
  const victim=target?roomCombatantById(room,target.id)??null:null;
  const hitIds:string[]=[];
  if(victim){
    hitIds.push(victim.id);
    applyDamage(room,attacker.id,victim,damageOverride??attack.damage,false,weaponId,false,false,weaponLabel);
    if(weaponId===RIOT_SHIELD_ID && victim.alive && victim.id!==OPERATION_ESCORT_TARGET_ID){
      const dx=victim.pos[0]-attacker.pos[0],dz=victim.pos[2]-attacker.pos[2];
      const dist=Math.hypot(dx,dz)||1;
      const pushed:Vec3=[victim.pos[0]+dx/dist*RIOT_BASH_KNOCKBACK,
        victim.pos[1],victim.pos[2]+dz/dist*RIOT_BASH_KNOCKBACK];
      if(!blocksBotMotion(room.map.cover,victim.pos,pushed,victim.pos[1])){
        victim.pos=clampToArena(room,pushed);room.actorIndex?.update(victim);
        if(!victim.isBot)io.to(victim.id).emit("message",
          {t:"shieldBashPush",victimId:victim.id,pos:victim.pos} as S2C);
      }
    }
  }
  // The Reaper pulse is a separate 360-degree area strike on EVERY swing,
  // including a swing that misses the primary frontal target.
  if(weaponId===ORBITAL_REAPER_ID){
    const eligible=allCombatants(room).filter(c=>c.id!==attacker.id);
    const pulseIds=orbitalPulseTargets(attacker.pos,eligible.map(c=>({
      id:c.id,pos:c.pos,alive:c.alive,
      protected:(c.spawnProtectedUntil??0)>now,
      friendly:room.config.friendlyFire===false&&!isFreeForAllMode(room.mode)&&c.team===attacker.team,
    })),pos=>{
      const dist=Math.hypot(pos[0]-attacker.pos[0],pos[2]-attacker.pos[2]);
      if(dist<.001)return false;
      return losBlocked(room,[attacker.pos[0],attacker.pos[1]+1.1,attacker.pos[2]],
        [(pos[0]-attacker.pos[0])/dist,0,(pos[2]-attacker.pos[2])/dist],Math.max(.01,dist-.15));
    },hitIds);
    for(const id of pulseIds){
      const enemy=room.players.get(id)??room.bots.get(id);
      if(enemy)applyDamage(room,attacker.id,enemy,ORBITAL_PULSE_DAMAGE,false,weaponId);
    }
    io.to(room.id).emit("message",{t:"orbitalPulse",playerId:attacker.id,
      pos:[...attacker.pos] as Vec3} as S2C);
  }
  return !!victim;
}
function finishServerBayonetCharge(room:Room,playerId:string,phase:"end"|"hit"){
  const charge=room.bayonetCharges.get(playerId),player=room.players.get(playerId);
  if(!charge||!player)return;
  room.bayonetCharges.delete(playerId);room.bayonetChargeAt.set(playerId,Date.now());
  room.sprintState.set(playerId,false);
  io.to(room.id).emit("message",{t:"bayonetChargeFx",phase,playerId,from:charge.from,to:[...player.pos] as Vec3,
    yaw:charge.yaw,weaponId:charge.weaponId,attachmentId:"grip_bayonet_charge"} as S2C);
}

/** Plant a genuine world entity. Also used by the legacy "shot" path. */
function placePlayerTurret(room: Room, player: PlayerNet, ownerId: string, now: number) {
  for (const [id, existing] of room.turrets) if (existing.ownerId === ownerId) {
    room.turrets.delete(id);
    io.to(room.id).emit("message", { t: "turretRemoved", id } as S2C);
  }
  const id = genId("spitter");
  const candidate = turretDeployPosition(player.pos, player.yaw, room.map.cover, room.map.size);
  const pos: Vec3 = [candidate[0],
    botGroundHeight(room.map.cover, candidate[0], candidate[2], candidate[1]),
    candidate[2]];
  const expiresAt = now + TURRET_LIFETIME_MS*wonderModuleEffects("wonder_turret",room.loadouts.get(ownerId)?.wonderModuleId).durationMul;
  room.turrets.set(id, {
    ownerId, ownerTeam: player.team, pos, yaw: player.yaw,
    expiresAt, nextShotAt: now + 300, hp: TURRET_HP*wonderModuleEffects("wonder_turret",room.loadouts.get(ownerId)?.wonderModuleId).durabilityMul,
  });
  io.to(room.id).emit("message", {
    t: "turretPlaced", id, ownerId, pos, yaw: player.yaw, expiresAt,
  } as S2C);
}

/** Server-authoritative tracking, damage, and 140° forward arc.
 * The arc applies horizontally; a target can be high above/below the turret.
 */
function tickBulletSpitters(room: Room, now: number) {
  for (const [id, turret] of room.turrets) {
    if (now >= turret.expiresAt || (!room.players.has(turret.ownerId)&&!room.bots.has(turret.ownerId))) {
      room.turrets.delete(id);
      io.to(room.id).emit("message", { t: "turretRemoved", id } as S2C);
      continue;
    }
    if (now < turret.nextShotAt || room.preMatchCountdown > 0) continue;
    const target = allCombatants(room).filter(p =>
      p.id !== turret.ownerId && p.alive &&
      !(room.mode === "survival" && room.downed.has(p.id)) &&
      turretCanAttack(room.mode, turret.ownerTeam, p.team, p.id === turret.ownerId) &&
      turretCanTrack(turret.pos, turret.yaw, p.pos) &&
      hasLineOfSight(room, [turret.pos[0], turret.pos[1] + TURRET_MUZZLE_HEIGHT, turret.pos[2]],
        [p.pos[0], p.pos[1] + PLAYER_HEIGHT / 2, p.pos[2]])
    ).sort((a,b) =>
      (a.id===turret.priorityId?-1000:0)-(b.id===turret.priorityId?-1000:0)+
      Math.hypot(a.pos[0]-turret.pos[0],a.pos[2]-turret.pos[2]) -
      Math.hypot(b.pos[0]-turret.pos[0],b.pos[2]-turret.pos[2]))[0];
    if (!target) continue;
    const mod=wonderModuleEffects("wonder_turret",room.loadouts.get(turret.ownerId)?.wonderModuleId);
    turret.nextShotAt = now + TURRET_INTERVAL_MS/(mod.damageMul>1?1.33:mod.damageMul<1?.75:1);
    io.to(room.id).emit("message", { t: "turretFired", id,
      target: [target.pos[0],target.pos[1]+PLAYER_HEIGHT/2,target.pos[2]] } as S2C);
    const turretOrigin:Vec3=[turret.pos[0],turret.pos[1]+TURRET_MUZZLE_HEIGHT,turret.pos[2]];
    const turretDir=normalize([target.pos[0]-turretOrigin[0],target.pos[1]+PLAYER_HEIGHT/2-turretOrigin[1],target.pos[2]-turretOrigin[2]]);
    applyDamage(room, turret.ownerId, target, TURRET_DAMAGE*wonderModuleEffects("wonder_turret",room.loadouts.get(turret.ownerId)?.wonderModuleId).damageMul, false, "wonder_turret",rayRiotShield(turretOrigin,turretDir,target)!==null);
    if (room.ended) return;
  }
}

/** The Harbinger scout scans only visible hostiles. All damage and target
 * acquisition are server-authoritative, including ADS priority designations.
 */
function tickHarbingerDrones(room:Room,now:number):void {
  for(const [id,d] of room.harbingerDrones){
    const owner=room.players.get(d.ownerId)??room.bots.get(d.ownerId);
    if(!owner?.alive||now>=d.expiresAt||d.hp<=0){
      room.harbingerDrones.delete(id);
      io.to(room.id).emit("message",{t:"harbingerRemoved",id} as S2C);
      continue;
    }
    if(room.preMatchCountdown>0)continue;
    const tune=harbingerTuning(d.moduleId);
    const candidates=harbingerTargets(d.pos,d.ownerId,d.ownerTeam,room.mode,
      allCombatants(room).map(e=>({id:e.id,pos:e.pos,team:e.team,alive:e.alive,protected:!!e.spawnProtectedUntil&&e.spawnProtectedUntil>now})),
      tune.range,to=>hasLineOfSight(room,d.pos,[...to] as Vec3),d.priorityId);
    if(now>=d.nextScanAt){
      d.nextScanAt=now+HARBINGER_SCAN_INTERVAL_MS;
      if(!owner.isBot)io.to(owner.id).emit("message",{t:"harbingerScan",ids:candidates.slice(0,3).map(e=>e.id),durationMs:1800} as S2C);
    }
    if(now<d.nextShotAt||!candidates.length)continue;
    const victim=room.players.get(candidates[0].id)??room.bots.get(candidates[0].id);
    if(!victim?.alive)continue;
    const hit:Vec3=[victim.pos[0],victim.pos[1]+1,victim.pos[2]];
    const dir=normalize([hit[0]-d.pos[0],hit[1]-d.pos[1],hit[2]-d.pos[2]]);
    d.nextShotAt=now+HARBINGER_INTERVAL_MS;
    io.to(room.id).emit("message",{t:"harbingerFired",id,target:hit} as S2C);
    applyDamage(room,d.ownerId,victim,tune.damage,false,"wonder_harbinger",rayRiotShield(d.pos,dir,victim)!==null);
    if(room.ended)return;
  }
}

/** Server-authoritative Event Horizon: pull bots each tick, then detonate.
 * Human movement stays client-authoritative: the client applies the same pull
 * to its own motion, with cover collision.
 */
function tickGravityWells(room: Room, now: number) {
  for (const [id, well] of room.gravityWells) {
    if (now < well.activatesAt) continue;
    if (now >= well.expiresAt) {
      room.gravityWells.delete(id);
      io.to(room.id).emit("message", { t: "gravityDetonate", id, pos: well.pos, radius: well.radius } as S2C);
      destroyTurretsNear(room, well.pos, well.radius);
      for (const target of allCombatants(room)) {
        if (!target.alive || target.id === well.ownerId ||
            (!isFreeForAllMode(room.mode) && target.team === well.ownerTeam)) continue;
        const dx = target.pos[0] - well.pos[0], dz = target.pos[2] - well.pos[2];
        const dy = target.pos[1] + PLAYER_HEIGHT / 2 - well.pos[1];
        const distance = Math.hypot(dx, dy, dz);
        const damage = gravityBlastDamage(distance, well.radius, well.damage);
        if (!damage || !hasLineOfSight(room, well.pos, [target.pos[0], target.pos[1] + PLAYER_HEIGHT / 2, target.pos[2]])) continue;
        applyDamage(room, well.ownerId, target, damage, false, well.weaponId);
        if (room.ended) return;
      }
      continue;
    }
    for (const bot of room.bots.values()) {
      if (!bot.alive || (!isFreeForAllMode(room.mode) && bot.team === well.ownerTeam) ||
          (bot.spawnProtectedUntil && bot.spawnProtectedUntil > now)) continue;
      const pull=wonderModuleEffects("wonder_singularity",room.loadouts.get(well.ownerId)?.wonderModuleId).pullMul;
      const [dx, dz] = gravityPullOffset(well.pos, bot.pos, well.radius, pull / 20);
      if (dx === 0 && dz === 0) continue;
      if (!hasLineOfSight(room, well.pos, [bot.pos[0], bot.pos[1] + 1, bot.pos[2]])) continue;
      const next: Vec3 = [bot.pos[0] + dx, bot.pos[1], bot.pos[2] + dz];
      if (!botMoveBlocked(room, bot.pos, next, bot.pos[1])) bot.pos = next;
    }
  }
}

/** Server owns world-effect lifetimes and periodic damage. */
function tickWonderFields(room:Room,now:number){
 for(const [id,field] of room.wonderFields){
  if(now>=field.expiresAt){room.wonderFields.delete(id);continue;}
  if(now<field.tickAt)continue;
  field.tickAt=now+500;
  for(const victim of allCombatants(room)){
   if(!victim.alive||victim.id===field.ownerId||(!isFreeForAllMode(room.mode)&&!room.config.friendlyFire&&victim.team===field.ownerTeam))continue;
   if(Math.hypot(victim.pos[0]-field.pos[0],victim.pos[2]-field.pos[2])>field.radius)continue;
   if(!hasLineOfSight(room,[field.pos[0],field.pos[1]+.35,field.pos[2]],[victim.pos[0],victim.pos[1]+.9,victim.pos[2]]))continue;
   applyDamage(room,field.ownerId,victim,field.kind==="flame"?7:5,false,field.weaponId);
   if(room.ended)return;
  }
 }
 // Stormweaver mines are proximity-triggered separately from old field DoTs.
}
function placeWonderField(room:Room,owner:PlayerNet,weaponId:string,kind:"flame"|"sludge",pos:Vec3,radius:number,now:number,durationMs:number){
 const id=genId("wonderfield");
 const field={id,ownerId:owner.id,ownerTeam:owner.team,weaponId,kind,pos,radius,expiresAt:now+durationMs,tickAt:now+500};
 room.wonderFields.set(id,field);
 io.to(room.id).emit("message",{t:"wonderField",...field} as S2C);
}
/** Independent Stormweaver pellet chains and floor mines.
 * Damage and targeting always resolve on the authoritative match server.
 */
function stormCandidates(room:Room,ownerId:string,ownerTeam:string,now:number):StormVictim[]{
  const allowFriendly=room.config.friendlyFire===true||isFreeForAllMode(room.mode);
  return allCombatants(room).map(c=>({
    id:c.id,pos:c.pos,alive:c.alive,team:c.team,
    protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>now,
  })).filter(c=>stormEnemy(c,ownerId,ownerTeam,allowFriendly));
}
function serverStormChain(room:Room,ownerId:string,ownerTeam:string,first:PlayerNet,
  baseDamage:number,maxJumps:number,now:number,hitCounts?:Map<string,number>){
  const allowFriendly=room.config.friendlyFire===true||isFreeForAllMode(room.mode);
  const visited=new Set([first.id]);
  let from:Vec3=[first.pos[0],first.pos[1]+1.05,first.pos[2]];
  for(let jump=1;jump<=maxJumps&&!room.ended;jump++){
    const target=nextStormChainTarget(from,stormCandidates(room,ownerId,ownerTeam,now),
      visited,ownerId,ownerTeam,allowFriendly,STORM_MINE_CHAIN_RADIUS,
      (a,b)=>hasLineOfSight(room,a,b));
    if(!target)break;
    visited.add(target.id);
    const to=stormTargetPoint(target);
    io.to(room.id).emit("message",{t:"wonderBeam",from,to,kind:"storm"} as S2C);
    const victim=allCombatants(room).find(c=>c.id===target.id);
    if(victim?.alive){
      const previous=hitCounts?.get(victim.id)??0;
      if(previous<2){
        applyDamage(room,ownerId,victim,baseDamage*Math.pow(STORM_CHAIN_DECAY,jump),false,"wonder_stormweaver");
        hitCounts?.set(victim.id,previous+1);
      }
    }
    from=to;
  }
}
function serverPlaceStormMine(room:Room,ownerId:string,ownerTeam:string,pos:Vec3,now:number){
  // Per-owner bound keeps multiplayer snapshots/particles under control.
  const own=[...room.stormMines.values()].filter(m=>m.ownerId===ownerId);
  if(own.length>=STORM_MAX_MINES_PER_OWNER){
    const oldest=own[0];
    room.stormMines.delete(oldest.id);
    io.to(room.id).emit("message",{t:"stormMineRemoved",id:oldest.id,triggered:false,pos:oldest.pos} as S2C);
  }
  const mine={id:genId("stormmine"),ownerId,ownerTeam,pos,
    armedAt:now+STORM_MINE_ARM_MS*wonderModuleEffects("wonder_stormweaver",room.loadouts.get(ownerId)?.wonderModuleId).armMul,expiresAt:now+STORM_MINE_LIFETIME_MS};
  room.stormMines.set(mine.id,mine);
  io.to(room.id).emit("message",{t:"stormMinePlaced",id:mine.id,pos,expiresAt:mine.expiresAt,ownerId:mine.ownerId,ownerTeam:mine.ownerTeam} as S2C);
}
function tickStormMines(room:Room,now:number){
  const allowFriendly=room.config.friendlyFire===true||isFreeForAllMode(room.mode);
  for(const [id,mine] of room.stormMines){
    if(now>=mine.expiresAt){
      room.stormMines.delete(id);
      io.to(room.id).emit("message",{t:"stormMineRemoved",id,triggered:false,pos:mine.pos} as S2C);
      continue;
    }
    if(now<mine.armedAt)continue;
    const target=stormCandidates(room,mine.ownerId,mine.ownerTeam,now).find(c=>{
      const nextAt=room.stormMineCooldown.get(mine.ownerId+":"+c.id)??0;
      return nextAt<=now&&stormMineInReach(mine.pos,c.pos)&&
        hasLineOfSight(room,mine.pos,stormTargetPoint(c));
    });
    if(!target)continue;
    room.stormMines.delete(id); // consumed once and never ticks damage again
    room.stormMineCooldown.set(mine.ownerId+":"+target.id,now+STORM_MINE_TARGET_COOLDOWN_MS);
    io.to(room.id).emit("message",{t:"stormMineRemoved",id,triggered:true,pos:mine.pos} as S2C);
    const victim=allCombatants(room).find(c=>c.id===target.id);
    if(!victim?.alive)continue;
    io.to(room.id).emit("message",{t:"wonderBeam",from:mine.pos,
      to:stormTargetPoint(target),kind:"storm"} as S2C);
    applyDamage(room,mine.ownerId,victim,STORM_MINE_DAMAGE,false,"wonder_stormweaver");
    if(room.ended)return;
    serverStormChain(room,mine.ownerId,mine.ownerTeam,victim,STORM_MINE_DAMAGE,
      STORM_MINE_JUMPS,now);
    if(room.ended)return;
  }
}
function tickClusters(room:Room,now:number){
 for(const [id,volley] of room.clusterVolleys){
  volley.shots.forEach((shot,index)=>{
   if(volley.done.has(index)||now<volley.launchedAt+shot.delayMs+shot.path.flightMs)return;
   volley.done.add(index);
   const point=shot.path.impact;
   destroyTurretsNear(room,point,shot.radius);
   for(const target of allCombatants(room)){
    if(room.ended||!target.alive)continue;
    if(!blastCanDamage(volley.ownerId,volley.ownerTeam,target.id,target.team,room.mode))continue;
    const center:Vec3=[target.pos[0],target.pos[1]+.85,target.pos[2]];
    const dmg=Math.min(clusterDamage(Math.hypot(center[0]-point[0],center[1]-point[1],center[2]-point[2]),shot),CLUSTER_MAX_DAMAGE-(volley.dealt.get(target.id)??0));
    if(dmg<=0||!hasLineOfSight(room,point,center))continue;
    volley.dealt.set(target.id,(volley.dealt.get(target.id)??0)+dmg);
    applyDamage(room,volley.ownerId,target,dmg,false,CLUSTER_ID);
   }
   blastMaterialCover(room,point,shot.radius,shot.damage,CLUSTER_ID);
  });
  if(now>=volley.launchedAt+clusterLifetime(volley.shots))room.clusterVolleys.delete(id);
 }
}
function tickSpecialEffects(room: Room, now: number) {
  tickServerTactical(room,now);
  for(const cover of [...room.deployedCovers.values()])if(now>=cover.expiresAt)removeServerCover(room,cover.id);
 tickClusters(room,now);
 tickWonderFields(room,now);
 tickStormMines(room,now);
  tickBulletSpitters(room, now);
  if (room.ended) return;
  tickHarbingerDrones(room, now);
  if (room.ended) return;
  tickGravityWells(room, now);
  for (const [id, bomb] of room.deathBombs) {
    if (now < bomb.explodesAt) continue;
    room.deathBombs.delete(id); // disarm first: no repeat detonations
    io.to(room.id).emit("message", { t: "deathBombExplode", id, pos: bomb.pos } as S2C);
    destroyTurretsNear(room, bomb.pos, 5);
    // A destroyed panel still protects the victim during this very explosion.
    for (const target of allCombatants(room)) {
      if (!target.alive || !explonandoCanHit(room.mode, target.team, bomb.ownerTeam, target.id, bomb.ownerId)) continue;
      const origin:Vec3=[bomb.pos[0],bomb.pos[1]+.5,bomb.pos[2]];
      const center:Vec3=[target.pos[0],target.pos[1]+1,target.pos[2]];
      const d=blastExposureDistance(origin,center,EXPLO_RADIUS,(from,to)=>hasLineOfSight(room,from,to));
      if(d===null)continue;
      const damage=explonandoDamage(d);
      if(damage>0)applyDamage(room,bomb.ownerId,target,damage,false,"equipment_frag");
    }
    blastMaterialCover(room,bomb.pos,EXPLO_RADIUS,EXPLO_DAMAGE,"equipment_frag");
    if (room.ended) return;
  }
  for (const [id, mine] of room.equipmentMines) {
    const owner = room.players.get(mine.ownerId) ?? room.bots.get(mine.ownerId);
    if (!mineOwnerActive(owner)) {
      removeMinesOwnedBy(room, mine.ownerId);
      continue;
    }
    const origin: Vec3 = [mine.pos[0], mine.pos[1] + .2, mine.pos[2]];
    const enemies = allCombatants(room).filter(c => c.alive && c.id !== mine.ownerId &&
      (isFreeForAllMode(room.mode) || c.team !== owner.team) &&
      !(c.spawnProtectedUntil && c.spawnProtectedUntil > now));
    const distance = (c: PlayerNet) => blastDistance(origin, mineContactPoint(origin, c.pos));
    const trigger = enemies.filter(c => distance(c) <= MINE_TRIGGER_RADIUS &&
      hasLineOfSight(room, origin, mineContactPoint(origin, c.pos)))
      .sort((a, b) => distance(a) - distance(b))[0];
    if (!trigger) continue;
    detonateEquipmentMine(room, id, mine, trigger.id);
    if (room.ended) return;
  }
  for (const [id, drop] of room.droppedBolts) {
    if (now >= drop.expiresAt) {
      room.droppedBolts.delete(id);
      io.to(room.id).emit("message", { t: "boltRemoved", id } as S2C);
    }
  }
  for (const [id, dot] of room.poison) {
    const victim = allCombatants(room).find(c => c.id === id);
    if (!victim?.alive || now >= dot.expiresAt) { room.poison.delete(id); continue; }
    if (now >= dot.tickAt) {
      dot.tickAt = now + 500;
      applyDamage(room, dot.attackerId, victim, dot.damagePerTick ?? 2, false, dot.weaponId);
      if (room.ended) break;
    }
  }
  for (const [id, until] of room.burning) if(now>=until)room.burning.delete(id);
}

function applyDamage(room: Room, attackerId: string, victim: PlayerNet, damage: number, head: boolean, weaponId: string, shieldHit=false, directLethal=false, weaponLabel?: string) {
  if (!victim.alive) return;
  // Player bullets, explosives and status effects cannot damage the escort cart.
  // Hostile bots and world hazards retain their existing damage behavior.
  if (victim.id === OPERATION_ESCORT_TARGET_ID && room.players.has(attackerId)) return;
  const fellInLava = attackerId === "world" && weaponId === LAVA_DEATH_SOURCE;
  // Spawn protection: skip damage entirely if the victim is within their grace period.
  // This prevents bots from killing a freshly-spawned player before they can react.
  if (room.mode === "survival" && room.downed.has(victim.id)) return;
  if (!fellInLava && victim.spawnProtectedUntil && victim.spawnProtectedUntil > Date.now()) return;
  if(shieldHit){
    const state=hitRiotShield(victim.riotShieldHp??RIOT_SHIELD_HP,victim.riotShieldReadyAt??0,damage,Date.now());
    victim.riotShieldHp=state.hp;victim.riotShieldReadyAt=state.readyAt;
    if(!state.hp)victim.riotShieldRaised=false;
    return; // shield impact absorbs shot, no health hit event
  }
  let dmg = damage;
  const victimPerk = room.loadouts.get(victim.id)?.perkId;
  if (!fellInLava && isExplosiveDamageSource(weaponId, !!weaponById(weaponId).explosive)) {
    dmg = applyDamageFactors(dmg, explosiveDamageMultiplier(victimPerk));
  }
  const source=room.players.get(attackerId)??room.bots.get(attackerId);
  if(room.mode==="survival"&&victim.isBot&&!fellInLava&&source)
    dmg=applyDamageFactors(dmg,survivalFrontalArmor(victim.survivalRole,victim.yaw,victim.pos,source.pos,head));
  const attacker = room.players.get(attackerId) ?? room.bots.get(attackerId);
  // Survival: bots hit harder as waves progress, BUT base damage is reduced
  // by 35% for player survivability (Round 18-b balance fix).
  if (room.mode === "survival" && attacker?.isBot) {
    const mutators=survivalWaveMutators(room.config.survivalTier ?? "default",room.wave);
    dmg = applyDamageFactors(dmg,0.65,survivalWaveDamageMul(room.wave),mutators.damageMul);
  }
  // Boss armor: prevents burst weapons from trivializing boss encounters.
  if (fellInLava) dmg = victim.health;
  else if (room.mode === "survival" && room.bots.get(victim.id)?.ai.boss) dmg = applyDamageFactors(dmg,0.80);
  if(victim.id===OPERATION_ESCORT_TARGET_ID){
    if(room.operation)room.operation=damageOperationEscort(room.operation,dmg);
    return;
  }
  if(room.mode==="survival"&&!fellInLava){
    if(attacker&&!attacker.isBot&&victim.isBot){
      const now=Date.now();
      dmg=applyDamageFactors(dmg,survivalOutgoingMultiplier(room.survivalRanks.get(attackerId)??{}, {
        headshot:head,distance:Math.hypot(attacker.pos[0]-victim.pos[0],attacker.pos[2]-victim.pos[2]),
        boss:!!room.bots.get(victim.id)?.ai.boss,aiming:room.adsStartedAt.has(attackerId),
        healthFraction:attacker.health/MAX_HEALTH,
        sinceKillMs:now-(room.survivalLastKillAt.get(attackerId)??-Infinity),
        sinceHeadshotKillMs:now-(room.survivalLastHeadshotKillAt.get(attackerId)??-Infinity),
      }));
    } else if(attacker?.isBot&&!victim.isBot){
      dmg=applyDamageFactors(dmg,survivalIncomingMultiplier(room.survivalRanks.get(victim.id)??{}, {
        healthFraction:victim.health/MAX_HEALTH,
        explosive:!!weaponById(weaponId).explosive,
        sprinting:room.sprintState.get(victim.id)??false,
      }));
    }
  }
  if(directLethal)dmg=tacticalDirectDamage(dmg,victim.health,!!room.bots.get(victim.id)?.ai.boss);
  dmg=survivalNonLethalTaserDamage(dmg,victim.health,room.mode,!!attacker?.isBot,weaponId);
  room.lastDamagedAt.set(victim.id, Date.now());
  if(attackerId!==victim.id && room.loadouts.get(victim.id)?.wonderModuleId==="targeting_uplink")
    for(const turret of room.turrets.values())if(turret.ownerId===victim.id)turret.priorityId=attackerId;
  const hitSource=room.players.get(attackerId)??room.bots.get(attackerId);
  const hurtBot=room.bots.get(victim.id);
  if(hurtBot?.ai && hitSource?.alive && hitSource.id!==victim.id &&
      (isFreeForAllMode(room.mode)||hitSource.team!==victim.team)){
    hurtBot.ai.lastAlert=botRememberHit(hitSource.id,hitSource.pos,Date.now());
    hurtBot.ai.nextDecisionAt=0;
  }
  // Only count actual opponent damage. Contributions are cleared at death, so
  // an assist cannot leak into the next respawn of the same victim.
  if (attacker && attacker.id !== victim.id && attacker.team !== victim.team &&
    (room.mode==="tdm"||room.mode==="killconfirmed"||room.mode==="ctf"||room.mode==="survival")) {
    const contributions=room.damageContributions.get(victim.id)??new Map<string,Contribution>();
    const now=Date.now();
    const previous=contributions.get(attackerId);
    contributions.set(attackerId,{
      ...accumulateDamageContribution(previous,dmg,victim.health,now),team:attacker.team,
    });
    room.damageContributions.set(victim.id,contributions);
  }
  // Armor takes damage before the operator does. Destroying a suit ejects its pilot.
  const mech=room.playerMechs.get(victim.id);
  if(mech&&!fellInLava){
    const attackerPos=attacker?.pos;
    if(mech.moduleId==="guardian_protocol"&&attackerPos){
      const angle=Math.atan2(attackerPos[0]-victim.pos[0],attackerPos[2]-victim.pos[2]);
      if(Math.cos(angle-victim.yaw)>0)dmg*=.64; // frontal armor, rear remains vulnerable
    }
    const armorResult=resolveHealthDamage(mech.armor,dmg,true);
    mech.armor=armorResult.health;
    io.to(victim.id).emit("message",{t:"mechAmmo",armor:mech.armor,minigunAmmo:mech.minigunAmmo,secondaryAmmo:mech.secondaryAmmo} as S2C);
    if(mech.armor<=0){if(mech.moduleId==="emergency_ejection")victim.health=Math.max(30,victim.health);room.playerMechs.delete(victim.id);io.to(room.id).emit("message",{t:"mechDestroyed",id:mech.dropId,playerId:victim.id} as S2C);}
    return;
  }
  const healthResult = resolveHealthDamage(victim.health, dmg, victim.alive);
  victim.health = healthResult.health;
  if(weaponId === "wonder_hellfire" && dmg > 0) room.burning.set(victim.id,Date.now()+1100);
  const killed = healthResult.killed;
  if(killed)room.burning.delete(victim.id);
  // For rewards scaling: attach the victim's difficulty to the hit event when
  // it's a kill. Non-killing hits don't need it (only kills earn rewards).
  const killDiff: KillDifficulty | undefined = killed ? victimKillDifficulty(victim) : undefined;
  const defendedFlag = killed && room.mode === "ctf" && attacker &&
    (attacker.team === "red" || attacker.team === "blue") && victim.team !== attacker.team &&
    isFlagDefenseKill(flagAtHome(room.flags[attacker.team]), victim.pos, ctfHome(attacker.team, room.map.id));
  io.to(room.id).emit("message", {
    t: "hit", attackerId, victimId: victim.id, damage: Math.round(dmg),
    headshot: head, killed, weaponId,
    wonderKillEffectId:killed&&weaponId.startsWith("wonder_")&&room.loadouts.get(attackerId)?.wonderWeaponId===weaponId
      ?room.loadouts.get(attackerId)?.wonderKillEffectId:undefined,
    ...(killDiff ? { botDifficulty: killDiff } : {}),
    ...(defendedFlag ? { defendedFlag: true } : {}),
  } as S2C);
  if(killed&&weaponId==="wonder_phasebreaker"&&room.loadouts.get(attackerId)?.wonderModuleId==="capacitor_siphon"&&attacker){
    const from:Vec3=[attacker.pos[0],attacker.pos[1]+1.4,attacker.pos[2]];
    const to:Vec3=[victim.pos[0],victim.pos[1]+1.0,victim.pos[2]];
    if(!hasLineOfSight(room,from,to)){
      const key=attackerId+":wonder_phasebreaker",w=weaponById("wonder_phasebreaker").wonder!;
      const state=room.wonderCharges.get(key);
      if(state)room.wonderCharges.set(key,accelerateWonderCharge(state,{...w,killBonusMs:12000},Date.now()));
    }
  }
  if (killed) {
    // Capture the leaderboard before death, assists, or any bounty payout can
    // change it. Only living combatants participate in the catch-up snapshot.
    const bountyCandidates = room.mode === "bounty" ? allCombatants(room).map(p => ({
      id: p.id, score: room.scores.get(p.id) ?? 0, alive: p.alive,
    })) : undefined;
    const poison=room.poison.get(victim.id);
    if(poison?.weaponId==="wonder_corrosion"&&room.loadouts.get(poison.attackerId)?.wonderModuleId==="spore_relay"){
      const owner=room.players.get(poison.attackerId)??room.bots.get(poison.attackerId);
      for(const other of allCombatants(room)){
        if(!other.alive||other.id===victim.id||other.id===poison.attackerId||
           (!isFreeForAllMode(room.mode)&&other.team===owner?.team))continue;
        if(Math.hypot(other.pos[0]-victim.pos[0],other.pos[2]-victim.pos[2])<=3.5&&
          hasLineOfSight(room,[victim.pos[0],victim.pos[1]+1,victim.pos[2]],
          [other.pos[0],other.pos[1]+1,other.pos[2]]))room.poison.set(other.id,{
          attackerId:poison.attackerId,weaponId:"wonder_corrosion",expiresAt:Date.now()+1800,
          tickAt:Date.now()+CORROSION_TICK_MS,damagePerTick:(poison.damagePerTick??2)*.4});
      }
    }
    if(weaponId==="wonder_deadlock"&&room.loadouts.get(attackerId)?.wonderModuleId==="tag_relay"){
      const tags=room.smartTags.get(attackerId)??[];
      if(tags.some(tag=>tag.id===victim.id&&tag.expiresAt>Date.now())){
        const owner=room.players.get(attackerId)??room.bots.get(attackerId);
        if(owner){
          const candidates=allCombatants(room).filter(e=>e.alive&&e.id!==victim.id&&e.id!==owner.id&&
            (isFreeForAllMode(room.mode)||e.team!==owner.team)&&
            Math.hypot(e.pos[0]-victim.pos[0],e.pos[2]-victim.pos[2])<12&&
            hasLineOfSight(room,victim.pos,[e.pos[0],e.pos[1]+1,e.pos[2]]));
          if(candidates.length)room.smartTags.set(attackerId,[...tags.filter(t=>t.id!==victim.id),{id:candidates[0].id,expiresAt:Date.now()+SMART_TAG_MS}].slice(-SMART_MAX_TAGS));
        }
      }
    }
    const contributions=room.damageContributions.get(victim.id);
    if (contributions && attacker) for(const id of countEligibleAssists(contributions,attackerId,attacker.team,Date.now()))
      { room.assists.set(id,(room.assists.get(id)??0)+1);
        // In objective modes, score is exclusively captures (CTF) or tags
        // (Kill Confirmed). Assists remain stats, never counterfeit objective
        // points in the HUD / standings.
        if (room.mode !== "ctf" && room.mode !== "killconfirmed" && room.mode !== "bounty")
          room.scores.set(id,(room.scores.get(id)??0)+1); }
    room.damageContributions.delete(victim.id);
    // Every elimination (including the Bulwark P-9) reduces an active
    // shield-rebuild clock. Do not accelerate from deaths with no attacker.
    if(attacker && attacker.id!==victim.id && (attacker.riotShieldReadyAt??0)>0){
      const next=accelerateRiotShield(attacker.riotShieldHp??RIOT_SHIELD_HP,
        attacker.riotShieldReadyAt??0,Date.now());
      attacker.riotShieldHp=next.hp;attacker.riotShieldReadyAt=next.readyAt;
    }
    if (attacker && attacker.id!==victim.id && !weaponById(weaponId).wonder) {
      // Only ordinary kills reduce Wonder recharge; its own blast and poison cannot.
      for (const [key, state] of room.wonderCharges) {
        if (!key.startsWith(attackerId + ":")) continue;
        const wid = key.slice(attackerId.length + 1);
        const rules = weaponById(wid).wonder;
        if (rules) room.wonderCharges.set(key, accelerateWonderCharge(state,{...rules,rechargeMs:rules.rechargeMs*wonderModuleEffects(wid,room.loadouts.get(attackerId)?.wonderModuleId).rechargeMul},Date.now()));
      }
    }
    if(room.mode==="frontier"){
      const kit=room.loadouts.get(victim.id);
      if(kit){
        const dropped=frontierDropWeapon(kit,victim.weaponId);
        const mag=computeEffectiveStats(weaponById(dropped.weaponId),dropped.attachments).magSize;
        const id=genId("loadout");
        const pos:Vec3=[victim.pos[0],Math.max(.35,victim.pos[1]+.12),victim.pos[2]];
        const expiresAt=Date.now()+45000;
        const droppedLoadout=cloneFrontierLoadout(kit);
        room.droppedWeapons.set(id,{id,ownerId:victim.id,weaponId:dropped.weaponId,slot:dropped.slot,skinId:dropped.skinId,attachments:{...dropped.attachments},ammoRemaining:mag+frontierReserveAmmo(mag*3),pos,expiresAt,loadout:droppedLoadout});
      }
    }
    const elimination=resolveEliminationState(victim.alive,victim.deaths);
    if(!elimination.eliminated)return;
    victim.alive=elimination.alive;
    victim.deaths=elimination.deaths;
    if(room.mode==="searchdestroy"&&room.searchDestroyState){
      const state=room.searchDestroyState;
      if(state.bomb.defuseProgress?.playerId===victim.id)state.bomb.defuseProgress=null;
      if(state.bomb.plantProgress?.playerId===victim.id)state.bomb.plantProgress=null;
      if(state.bomb.carrierId===victim.id)dropSearchDestroyBomb(state,victim.id,[...victim.pos] as Vec3);
    }
    removeMinesOwnedBy(room, victim.id);
    if(room.orbitalHolders.delete(victim.id)){
      if(victim.weaponId===ORBITAL_REAPER_ID){
        const deadBot=room.bots.get(victim.id);
        victim.weaponId=deadBot?.loadout.weaponId??room.loadouts.get(victim.id)?.meleeWeaponId??"knife_tactical";
        if(deadBot)deadBot.ai.ammoInMag=botMagazineCapacity(victim.weaponId,
          botActiveAttachments(deadBot.loadout.weaponId,victim.weaponId,deadBot.loadout.attachments,
            deadBot.loadout.secondaryWeaponId,deadBot.loadout.secondaryAttachments));
      }
      io.to(room.id).emit("message",{t:"orbitalReward",playerId:victim.id,active:false} as S2C);
    }
    if(attacker && attacker.id!==victim.id && (isFreeForAllMode(room.mode)||attacker.team!==victim.team) && reactorObjective(room.map)){
      // Either the attacker OR the defeated combatant can be in the central
      // charge zone; the server validates opponent ownership before counting.
      const charge=orbitalRecordKill(room.orbitalCharge,victim.pos,room.map,attacker.pos);
      if(charge!==room.orbitalCharge){
        room.orbitalCharge=charge;
        io.to(room.id).emit("message",{t:"orbitalAbsorb",pos:[...victim.pos] as Vec3} as S2C);
        io.to(room.id).emit("message",{t:"orbitalReactor",charge} as S2C);
      }
    }
    if (room.mode === "ctf") dropCarriedFlag(room, victim.id, [...victim.pos] as Vec3);
    // Server places exactly one death charge on a legitimate elimination.
    // The victim never chooses the position/timing; fuse survives respawn.
    if (room.loadouts.get(victim.id)?.perkId === "explonando" && !room.ended) {
      const id = genId("explonando");
      const pos: Vec3 = [...victim.pos] as Vec3;
      const explodesAt = Date.now() + EXPLO_FUSE_MS;
      room.deathBombs.set(id, { ownerId: victim.id, ownerTeam: victim.team, pos, explodesAt });
      io.to(room.id).emit("message", { t: "deathBomb", id, ownerId: victim.id, pos, explodesAt } as S2C);
    }
    const killerPerk = attacker ? room.loadouts.get(attacker.id)?.perkId : null;
    if(attacker?.isBot && killerPerk==="scavenger"){
      const bot=room.bots.get(attacker.id);
      if(bot){
        const mag=botMagazineCapacity(bot.weaponId,botActiveAttachments(bot.loadout.weaponId,
          bot.weaponId,bot.loadout.attachments,bot.loadout.secondaryWeaponId,bot.loadout.secondaryAttachments));
        bot.ai.ammoInMag=Math.min(mag,bot.ai.ammoInMag+scavengerAmmoAmount(mag));
      }
    }
    if (attacker && attacker.id!==victim.id && !attacker.isBot && shouldCreateScavengerDrop(attacker.id, victim.id, killerPerk)) {
      // Owner-only pack: never share the payload with other players' sockets.
      const id = genId("ammo");
      const pos: Vec3 = [victim.pos[0], victim.pos[1] + 0.16, victim.pos[2]];
      const expiresAt = Date.now() + SCAVENGER_DROP_LIFETIME_MS;
      room.scavengerDrops.set(id, { id, pos, expiresAt, ownerTeam: victim.team, ownerId: attacker.id });
      io.to(attacker.id).emit("message", { t: "scavengerDrop", id, pos, expiresAt } as S2C);
    }
    if (attacker && attacker.id!==victim.id) {
      if(room.mode==="survival"&&!attacker.isBot&&victim.isBot){
        const now=Date.now();
        const reward=survivalKillReward(room.survivalRanks.get(attackerId)??{},head);
        if(room.survivalSelfReviveUntil.has(attackerId)){
          // One confirmed enemy kill restores the downed operative.
          room.survivalSelfReviveUntil.delete(attackerId);
          room.downed.delete(attackerId);
          room.sprintState.set(attackerId,false);
          room.sprintLastAt.delete(attackerId);
          room.burstState.delete(attackerId);
          room.reloadingPlayers.delete(attackerId);
          room.adsStartedAt.delete(attackerId);
          attacker.weaponId=room.loadouts.get(attackerId)?.weaponId??"rifle_ar";
          attacker.alive=true;
          attacker.health=SURVIVAL_SELF_REVIVE_HP;
          attacker.spawnProtectedUntil=Date.now()+1000;
          room.lastDamagedAt.set(attackerId,Date.now());
          io.to(room.id).emit("message",{t:"survivalRecovered",playerId:attackerId,
            pos:[...attacker.pos] as Vec3,health:SURVIVAL_SELF_REVIVE_HP} as S2C);
        }else if(!room.downed.has(attackerId)){
          attacker.health=Math.min(MAX_HEALTH,attacker.health+reward.health);
        }
        room.survivalLastKillAt.set(attackerId,now);
        if(head)room.survivalLastHeadshotKillAt.set(attackerId,now);
      }
      attacker.kills += 1;
      // Kill Confirmed awards score only when the dropped tag is collected.
      if (room.mode === "bounty") {
        // Most Wanted: an ordinary kill pays 1, a kill made while you carry the
        // mark pays an accelerating bonus, and dropping the mark pays its full
        // value. `mostWantedOnly` pays the mark's kills alone.
        const bountyNow = Date.now();
        const award = bountyAward(room.bounty ?? createBountyState(), attackerId, victim.id, bountyNow, room.config.bountyRules ?? "standard", bountyCandidates);
        room.bounty = award.state;
        room.scores.set(attackerId, (room.scores.get(attackerId) ?? 0) + award.points);
      } else if (room.mode !== "killconfirmed" && room.mode !== "ctf") {
        room.scores.set(attackerId, (room.scores.get(attackerId) ?? 0) + 1);
      }
      if (room.mode === "tdm" || room.mode === "frontier") {
        room.teamScores[attacker.team as "red" | "blue"] += 1;
      }
    }
    if (room.mode === "killconfirmed" && attacker && attacker.team !== victim.team && (victim.team === "red" || victim.team === "blue")) {
      const tag: KillConfirmedTag = { id: genId("tag"), victimId: victim.id, victimTeam: victim.team, pos: [...victim.pos] as Vec3, expiresAt: killConfirmedTagExpiresAt(Date.now(), room.config.tagLifetimeMs) };
      room.tags.set(tag.id, tag);
    }
    const entry: KillFeedEntry = {
      killer: attacker?.name ?? (fellInLava ? "Environment" : "World"), victim: victim.name, weapon: weaponId, headshot: head,
      ...(weaponLabel ? { weaponLabel } : {}),
      killerTeam: attacker?.team ?? "ffa", victimTeam: victim.team,
      botDifficulty: killDiff,
      attachments:(()=>{
        const kit=room.loadouts.get(attackerId);
        const sel=kit && weaponId===kit.weaponId ? kit.attachments
          :kit && weaponId===kit.secondaryWeaponId ? kit.secondaryAttachments
          :kit && weaponId===kit.meleeWeaponId ? kit.meleeAttachments : undefined;
        return sel?Object.values(sel).filter((x):x is string=>!!x):[];
      })(),
    };
    io.to(room.id).emit("message", { t: "kill", entry } as S2C);
    if (room.mode === "survival") {
      if (!victim.isBot) {
        const hasRescuer=[...room.players.values()].some(p=>
          p.id!==victim.id&&!p.isBot&&p.alive&&!room.downed.has(p.id));
        const canRevive=!fellInLava&&canUseSelfRevive(room.survivalRanks.get(victim.id)??{},
          room.survivalSelfReviveUsedWave.get(victim.id)??-1,room.wave);
        if(!hasRescuer&&!canRevive){endMatch(room);return;}
        room.downed.add(victim.id);
        // The downed client may not send another movement packet before recovery.
        // Clear authoritative sprint/burst state so the operative can fire immediately after reviving.
        room.sprintState.set(victim.id,false);
        room.sprintLastAt.delete(victim.id);
        room.burstState.delete(victim.id);
        room.reloadingPlayers.delete(victim.id);
        room.adsStartedAt.delete(victim.id);
        // One temporary secondary-only recovery per wave; hazards remain fatal.
        const selfReviveUntil=canRevive?Date.now()+SURVIVAL_SELF_REVIVE_MS:undefined;
        if(canRevive){
          room.survivalSelfReviveUsedWave.set(victim.id,room.wave);
          room.survivalSelfReviveUntil.set(victim.id,selfReviveUntil!);
        }
        if(fellInLava)return;
        victim.health=1;
        victim.alive=true;
        victim.weaponId=room.loadouts.get(victim.id)?.secondaryWeaponId??"pistol_side";
        victim.spawnProtectedUntil=0;
        io.to(room.id).emit("message",{t:"survivalDowned",playerId:victim.id,
          weaponId:victim.weaponId,selfReviveUntil} as S2C);
      }
    } else if (room.mode === "gungame") {
      // Gun Game: the attacker advances their tier on each kill. If they were
      // already on the FINAL weapon (the last melee tier), this kill wins the match.
      if (attacker && attacker.id!==victim.id && weaponId !== "equipment_frag") {
        const idx = room.gungameProgress.get(attackerId) ?? 0;
        const last = room.gungameWeapons.length - 1;
        if (canCompleteGunGame(idx, room.gungameWeapons, attacker.weaponId)) {
          // Only a validated final-tier melee kill may finish Gun Game.
          endMatch(room, "gungame_victory");
        } else if (idx < last) {
          const newIdx = Math.min(last, idx + 1);
          room.gungameProgress.set(attackerId, newIdx);
          const newWeaponId = room.gungameWeapons[newIdx];
          const wasAiming = room.adsStartedAt.has(attackerId);
          attacker.weaponId = newWeaponId;
          // A tier is a new weapon runtime, not a continuation of the old
          // gun's heat, emitter lockout, or ADS charge clock.
          room.specialHeat.delete(attackerId);
          room.precisionChargeLockedUntil.delete(attackerId);
          room.adsStartedAt.delete(attackerId);
          if (wasAiming) room.adsStartedAt.set(attackerId, Date.now());
          if(isThrowingKnife(newWeaponId)){
            room.throwingKnives.set(attackerId,fullThrowingKnives());
            syncThrowingKnifeAmmo(room,attacker,Date.now());
          }
          if (attacker.isBot && room.bots.has(attacker.id)) { const botAI = room.bots.get(attacker.id)!.ai; botAI.ammoInMag = botMagazineCapacity(newWeaponId, room.gungameAttachments[newWeaponId]); botAI.reloadingUntil = 0; }
          io.to(room.id).emit("message", {
            t: "gungameProgress", playerId: attackerId, weaponIndex: newIdx, weaponId: newWeaponId,
          } as S2C);
        }
      }
      if (!room.ended) scheduleRespawn(room, victim);
    } else if(room.mode==="searchdestroy") {
      // Eliminated operatives remain out until the round resolves.
    } else {
      scheduleRespawn(room, victim);
    }
    checkWin(room);
  }
}

/** A weapon/perk swap is committed at spawn, never while the player is alive. */
function applyQueuedLoadout(room: Room, p: PlayerNet) {
  const queued = room.pendingLoadouts.get(p.id);
  if (!queued || p.isBot) return;
  room.pendingLoadouts.delete(p.id);
  const previousEquipment = room.loadouts.get(p.id)?.equipmentId;
  room.loadouts.set(p.id, queued);
  // A swap carries the remaining tactical stock over, capped by the new item —
  // the exact rule the client predicts with (equipment.ts). Resetting here or
  // leaving the old count untouched is what desynced a single throw into
  // spending both charges while nothing left the hand.
  if (previousEquipment !== queued.equipmentId) {
    const remaining = room.equipmentCharges.get(p.id);
    room.equipmentCharges.set(p.id, tacticalSupplyAfterKitChange(
      queued.equipmentId, remaining ?? equipmentById(previousEquipment).charges));
    room.equipmentRechargeAt.set(p.id, 0);
    syncServerTactical(room, p.id);
  }
  p.weaponId = queued.emptyPrimary?(queued.secondaryWeaponId??"pistol_side"):queued.weaponId;
  if(room.mode==="frontier"){
    room.frontierAmmoRemaining??=new Map();
    const atts=queued.secondaryWeaponId===p.weaponId?queued.secondaryAttachments:queued.attachments;
    const capacity=computeEffectiveStats(weaponById(p.weaponId),atts).magSize;
    const baseTotal = capacity + frontierReserveAmmo(capacity * 3);
    const existing = room.frontierAmmoRemaining.get(p.id) ?? 0;
    room.frontierAmmoRemaining.set(p.id, Math.max(existing, baseTotal));
  }
  p.weaponSkinId = queued.weaponSkinId;
  p.playerSkinId = queued.playerSkinId;
  p.charmId = queued.primaryCharmId ?? "none";
  p.nameplateId = queued.nameplateId ?? "standard";
  p.riotShieldRaised = false;
  room.smartTags.delete(p.id);
  // Every newly applied kit drains its Wonder to prevent cooldown bypasses.
  for(const key of room.wonderCharges.keys())
    if(key.startsWith(p.id+":"))room.wonderCharges.delete(key);
  const selected=WEAPONS.find(w=>w.id===queued.wonderWeaponId);
  if(queued.perkId==="wonder_weapon" && selected?.wonder && !selected.disabled){
    room.wonderCharges.set(p.id+":"+selected.id,drainedWonderCharges(selected.wonder,Date.now()));
    if(selected.id===RIOT_SHIELD_ID){
      p.riotShieldHp=0;p.riotShieldReadyAt=Date.now()+RIOT_SHIELD_RECHARGE_MS;
    }
  }
}

/** Spawning never changes Wonder charges or their recharge deadlines.
 * A queued kit is drained independently by applyQueuedLoadout. */
function refillPlayerWonderAmmo(room: Room, p: PlayerNet) {
  room.hellfireUntil.delete(p.id);
}

/** Apply a fresh life. Shared by the automatic bot path and by a player's
 *  explicit click-to-respawn, so both produce identical state. */
function performRespawn(room: Room, p: PlayerNet) {
  const sp = pickSpawn(p.team, room);
  const transition = resolveRespawnState({
    position: sp, maxHealth: MAX_HEALTH, now: Date.now(), spawnProtectionMs: 2500,
  });
  p.pos = transition.position;
  p.health = transition.health;
  p.alive = transition.alive;
  p.riotShieldRaised=false;
  const currentKit=room.loadouts.get(p.id);
  // Bulwark is also a Wonder: keep broken-shield cooldown across death.
  if(currentKit?.perkId!=="wonder_weapon" || currentKit.wonderWeaponId!==RIOT_SHIELD_ID){
    p.riotShieldHp=RIOT_SHIELD_HP;p.riotShieldReadyAt=0;
  }
  room.lastDamagedAt.delete(p.id);
  room.equipmentFlashUntil.delete(p.id);
  room.equipmentAdsBlockedUntil.delete(p.id);
  room.specialFlashAt.delete(p.id); room.suppressionProgress.delete(p.id); room.suppressionUntil.delete(p.id); if(room.bayonetCharges.has(p.id))finishServerBayonetCharge(room,p.id,"end");
  for(const key of room.specialAmmo.keys())if(key.startsWith(p.id+":"))room.specialAmmo.delete(key);
  applyQueuedLoadout(room, p);
  refillPlayerWonderAmmo(room, p);
  // Death restores normal-mode knives, but never shortcuts Gun Game's recharge.
  if(room.mode!=="gungame"){
    room.throwingKnives.set(p.id,fullThrowingKnives());
    syncThrowingKnifeAmmo(room,p,Date.now());
  }
  // Fresh life: no target memory may survive the bot's death.
  const revivedBot=room.bots.get(p.id);
  if(revivedBot){revivedBot.ai.lastSighting=null;revivedBot.ai.lastAlert=null;revivedBot.ai.investigationLookAt=null;revivedBot.ai.targetId=null;room.equipmentBotNextAt.set(p.id,Date.now()+3000+Math.random()*2000);}
  room.orbitalHolders.delete(p.id);
  const reserve = equipmentById(room.loadouts.get(p.id)?.equipmentId).charges;
  room.equipmentCharges.set(p.id,reserve);
  room.equipmentRechargeAt.set(p.id,0);
  if (!p.isBot) syncServerTactical(room,p.id);
  // Spawn protection: 2.5s grace period after respawn so the player can orient
  // before bots start shooting them. Bots also skip spawn-protected targets.
  p.spawnProtectedUntil = transition.spawnProtectedUntil;
  room.respawnTimers.delete(p.id);
  room.awaitingRespawn.delete(p.id);
  io.to(room.id).emit("message", { t: "respawn", playerId: p.id, pos: sp, health: MAX_HEALTH } as S2C);
}

function scheduleRespawn(room: Room, p: PlayerNet) {
  room.burstState.delete(p.id);
  room.poison.delete(p.id);
  room.burning.delete(p.id);
  room.specialHeat.delete(p.id);
  room.cdpHits.delete(p.id);
  room.boltReadyAt.delete(p.id);
  room.boltCharges.delete(p.id);
  // Search & Destroy is elimination-only: players return when the next round starts.
  const delay = respawnDelayForMode(room.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS);
  if (delay === null || room.respawnTimers.has(p.id)) return;
  const timer = setTimeout(() => {
    room.respawnTimers.delete(p.id);
    // Bots keep cycling through lives on their own; a human stays down until
    // they click the prompt, so nobody is yanked back into the fight. Survival
    // returns reinforcements automatically — its overlay has no death timer.
    if (p.isBot || room.mode === "survival") { performRespawn(room, p); return; }
    room.awaitingRespawn.set(p.id, Date.now());
  }, delay) as unknown as number;
  room.respawnTimers.set(p.id, timer);
}

// Collect Kill Confirmed dogtags within 2.25m of a living player or bot.
// Server alone decides captures, so two players can never score the same tag.
function tickKillConfirmedTags(room: Room, now: number) {
  for (const [id, tag] of room.tags) {
    if (tag.expiresAt <= now) { room.tags.delete(id); continue; }
    for (const player of allCombatants(room)) {
      if (!player.alive) continue;
      const d = Math.hypot(player.pos[0] - tag.pos[0], player.pos[2] - tag.pos[2]);
      const heightDiff = Math.abs(player.pos[1] - tag.pos[1]);
      if (d > KC_PICKUP_RADIUS || heightDiff > 2.6) continue;
      room.tags.delete(id);
      const action = player.team === tag.victimTeam ? "deny" : "confirm";
      const totals = action === "confirm" ? room.tagConfirmations : room.tagDenials;
      totals.set(player.id, (totals.get(player.id) ?? 0) + 1);
      const earnsPoint = killConfirmedPickupPoints(action, room.config.denialScoreEnabled) === 1;
      if (earnsPoint) {
        room.scores.set(player.id, (room.scores.get(player.id) ?? 0) + 1);
        room.teamScores[player.team as "red" | "blue"] += 1;
      }
      io.to(room.id).emit("message", { t: "tagCollected", tagId: id, collectorId: player.id, action } as S2C);
      if (earnsPoint) checkWin(room);
      break;
    }
    if (room.ended) return;
  }
}

// A drop is not a capture. Notify everyone at the authoritative mutation site,
// including disconnects and bot deaths, so clients never have to guess from snapshots.
function dropCarriedFlag(room: Room, carrierId: string, pos: Vec3): void {
  const flag = ctfDrop(room.flags, carrierId, pos);
  if (flag) io.to(room.id).emit("message",
    { t: "ctfEvent", action: "drop", flag, playerId: carrierId } as S2C);
}

// Flag contacts are resolved once by the server on its 20 Hz simulation tick.
function tickCaptureTheFlag(room: Room, now = Date.now()): void {
  for (const flag of ctfReturnExpired(room.flags, now, room.config.ctfFlagResetMs, room.map)) {
    io.to(room.id).emit("message",
      { t: "ctfEvent", action: "auto_return", flag, playerId: "server" } as S2C);
  }
  for (const player of allCombatants(room)) {
    if (!player.alive || (player.team !== "red" && player.team !== "blue")) continue;
    const event = ctfTouch(room.flags, { id: player.id, team: player.team as FlagTeam, pos: player.pos },room.map);
    if (!event) continue;
    io.to(room.id).emit("message", {t:"ctfEvent",action:event.kind,flag:event.flag,playerId:player.id} as S2C);
    if (event.kind === "capture") {
      room.teamScores[player.team as FlagTeam]++;
      room.scores.set(player.id, (room.scores.get(player.id) ?? 0) + 1);
      if (room.overtime) { endMatch(room); return; }
      checkWin(room);
      if (room.ended) return;
    }
  }
}

function checkWin(room: Room) {
  if (room.ended) return;
  if (room.mode === "survival") return; // endless — game over handled on reinforcement depletion
  if (room.mode === "gungame") return; // ONLY the final melee-tier kill ends Gun Game (applyDamage).
  if (room.config.scoreLimit <= 0) return; // zero disables score target
  if (room.mode === "ffa" || room.mode === "bounty") {
    // Both score per operative, not per team: first operative to the target wins.
    for (const [, k] of room.scores) if (k >= room.config.scoreLimit) return endMatch(room);
  } else {
    if (room.teamScores.red >= room.config.scoreLimit || room.teamScores.blue >= room.config.scoreLimit) return endMatch(room);
  }
}

function scheduleEmptyRoomCleanup(room: Room) {
  if (room.players.size || room.cleanupTimer) return;
  room.cleanupTimer = setTimeout(() => {
    room.cleanupTimer = undefined;
    if (rooms.get(room.id) !== room || room.players.size) return;
    if (room.tick) clearInterval(room.tick);
    for (const timer of room.respawnTimers.values()) clearTimeout(timer);
    rooms.delete(room.id);
  }, 15000);
}

function disbandRoom(room: Room, message: string) {
  if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
  if (room.tick) clearInterval(room.tick);
  room.tick = null;
  for (const timer of room.respawnTimers.values()) clearTimeout(timer as unknown as ReturnType<typeof setTimeout>);
  room.respawnTimers.clear();
  room.awaitingRespawn.clear();
  // Notify every connected operative before removing their shared room channel.
  io.to(room.id).emit("message", { t: "roomDisbanded", message } satisfies S2C);
  for (const playerId of room.players.keys()) {
    socketToRoom.delete(playerId);
    io.sockets.sockets.get(playerId)?.leave(room.id);
  }
  room.players.clear();
  room.sockets.clear();
  room.bots.clear();
  room.loadouts.clear();
  room.pendingLoadouts.clear();
  room.playerKeys.clear();
  room.ended = true;
  room.state = "ended";
  rooms.delete(room.id);
}

function endMatch(room: Room, reason: "other" | "gungame_victory" = "other", winnerOverride?: string) {
  // Prevent stale kill-count or timer handlers ending an active Gun Game.
  // A room with no humans may still be cleaned up normally.
  if (room.mode === "gungame" && room.players.size > 0 && reason !== "gungame_victory") return;
  if (room.ended) return;
  room.ended = true;
  room.state = "ended";
  if (room.tick) clearInterval(room.tick);
  room.tick = null;
  // No late respawn events while players watch the match-end sequence.
  for (const timer of room.respawnTimers.values()) {
    clearTimeout(timer as unknown as ReturnType<typeof setTimeout>);
  }
  room.respawnTimers.clear();
  room.awaitingRespawn.clear();
  const standings = allCombatants(room).map((p) => ({
    id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths,
    assists: room.assists.get(p.id) ?? 0,
    score: room.mode === "survival" ? (p.isBot ? p.kills : room.wave)
      : room.mode === "hardpoint" ? Math.floor((room.hardpointPlayerObjectiveMs.get(p.id) ?? 0) / 1000)
      : (room.scores.get(p.id) ?? 0), isBot: p.isBot,
  })).sort((a, b) => b.score - a.score || b.kills - a.kills);
  let winnerTeam: string | null = winnerOverride ?? null;
  if(!winnerOverride){
    if(room.mode==="tdm"||room.mode==="killconfirmed"||room.mode==="ctf"||room.mode==="hardpoint"||room.mode==="frontier")
      winnerTeam=room.teamScores.red>room.teamScores.blue?"red":room.teamScores.blue>room.teamScores.red?"blue":null;
    else if(room.mode==="searchdestroy")winnerTeam=room.searchDestroyState?(room.searchDestroyState.roundWins.red>room.searchDestroyState.roundWins.blue?"red":"blue"):null;
    else if(room.operation)winnerTeam=room.operation.status==="won"?"blue":null;
    else if(room.mode==="survival")winnerTeam=room.config.survivalTier==="default"&&survivalWavesCleared(room.wave,room.waveActive)>=30?"blue":null;
    else winnerTeam=standings[0]?standings[0].team:null;
  }
  // Decisive scores can end the server's 20Hz tick before its next snapshot.
  // Deliver one final authoritative state, then the verdict in socket order.
  broadcastRoomSnapshot(room);
  const sharedModeStats={
    ...(room.searchDestroyState?{searchDestroy:{redRounds:room.searchDestroyState.roundWins.red,blueRounds:room.searchDestroyState.roundWins.blue,roundsPlayed:room.searchDestroyState.round}}:{}),
    ...(room.hardpointState?{hardpoint:{redObjectiveSeconds:Math.floor(room.hardpointState.objectiveMs.red/1000),blueObjectiveSeconds:Math.floor(room.hardpointState.objectiveMs.blue/1000),contestedSeconds:Math.floor(Math.max(room.hardpointState.contestedMs.red,room.hardpointState.contestedMs.blue)/1000),redScore:Math.floor(room.hardpointState.scores.red),blueScore:Math.floor(room.hardpointState.scores.blue)}}:{}),
  };
  // Objective rewards are personal: never give every teammate the whole team's
  // Hardpoint time. Send each human their own contribution with shared totals.
  for(const [socketId] of room.players){
    const player=room.players.get(socketId);
    const searchStats=room.searchDestroyPlayerActions.get(socketId)??{plants:0,defuses:0};
    const playerModeStats={
      ...sharedModeStats,
      ...(sharedModeStats.searchDestroy?{searchDestroy:{...sharedModeStats.searchDestroy,
        playerRoundsWon:player?.team==="red"?sharedModeStats.searchDestroy.redRounds:sharedModeStats.searchDestroy.blueRounds,
        plants:searchStats.plants,defuses:searchStats.defuses}}:{}),
      ...(sharedModeStats.hardpoint?{hardpoint:{...sharedModeStats.hardpoint,
        playerObjectiveSeconds:Math.floor((room.hardpointPlayerObjectiveMs.get(socketId)??0)/1000)}}:{}),
    };
    const playerKey = room.playerKeys.get(socketId);
    const meStanding = standings.find((s) => s.id === socketId);
    const placement = Math.max(1, standings.findIndex((s) => s.id === socketId) + 1);
    const isFfaStyle = isFreeForAllMode(room.mode);
    const playerWon = room.operation
      ? winnerTeam === "blue"
      : room.mode === "survival"
        ? room.config.survivalTier === "default" && winnerTeam === "blue"
        : isFfaStyle
          ? standings[0]?.id === socketId
          : winnerTeam !== null && winnerTeam === player?.team;
    const onlineMatchToken = playerKey
      ? createOnlineMatchToken({
          nonce: `${room.id}:${room.roundNumber ?? 1}:${socketId}:${Date.now()}`,
          playerKey,
          mode: room.mode,
          kills: meStanding?.kills ?? player?.kills ?? 0,
          deaths: meStanding?.deaths ?? player?.deaths ?? 0,
          assists: meStanding?.assists ?? room.assists.get(socketId) ?? 0,
          score: meStanding?.score ?? 0,
          won: playerWon,
          placement,
          participants: standings.length,
          mapId: room.map.id,
          timeOfDay: room.config.timeOfDay,
          survivalWaves: room.mode === "survival" ? survivalWavesCleared(room.wave, room.waveActive) : 0,
        })
      : undefined;
    io.to(socketId).emit("message",{t:"matchEnd",standings,winnerTeam,
      teamScores:{...room.teamScores},onlineMatchToken,modeStats:playerModeStats} as S2C);
  }
  room.resultsReady = new Set();
  room.mapVotes = {};
  room.mapCandidates = roomMapCandidates(room.mode,room.map.id,room.teamSize,room.roundNumber,room.config.operationId,room.players.size,room.capacity===2?2:1);
  broadcastRoomStatus(room);
  scheduleEmptyRoomCleanup(room);
}

// ---- Run-only Survival upgrades. Offers are private and server-authoritative.
// Each player has their own build; neither upgrade picks nor ranks are capped.
function sendSurvivalOffer(room:Room, playerId:string) {
  const offer=room.survivalOffers.get(playerId);
  if(!offer)return;
  io.to(playerId).emit("message",{t:"survivalUpgradeOffer",offer,
    ranks:{...(room.survivalRanks.get(playerId)??{})}} as S2C);
}
function awardSurvivalUpgrade(room:Room,playerId:string,id:SurvivalUpgradeId) {
  const offer=room.survivalOffers.get(playerId);
  if(!offer||!offer.choices.includes(id))return false;
  const offersBefore=room.survivalOffers.size;
  const ranks=chooseSurvivalUpgrade(room.survivalRanks.get(playerId)??{},id);
  room.survivalRanks.set(playerId,ranks);
  room.survivalOffers.delete(playerId);
  if(room.survivalOffers.size===0)room.survivalUpgradeDeadline=null;
  else if(room.survivalUpgradeDeadline===null)room.survivalUpgradeDeadline=
    survivalFirstChoiceDeadline(room.players.size,offersBefore,room.survivalOffers.size,Date.now());
  io.to(playerId).emit("message",{t:"survivalUpgradeChosen",upgradeId:id,ranks} as S2C);
  return true;
}
function offerSurvivalUpgrades(room:Room) {
  room.survivalUpgradeDeadline=null;
  room.survivalMenuPaused=false;
  for(const player of room.players.values()) {
    const ranks=room.survivalRanks.get(player.id)??{};
    room.survivalRanks.set(player.id,ranks);
    const bossReward=survivalWaveMutators(room.config.survivalTier??"default",room.wave).boss;
    const offer:SurvivalUpgradeOffer={wave:room.wave,
      choices:generateSurvivalUpgradeChoices(ranks,Math.random,[],bossReward),
      rerollsRemaining:room.survivalRerolls.get(player.id)??1};
    room.survivalOffers.set(player.id,offer);
    sendSurvivalOffer(room,player.id);
  }
}
// ---- Survival wave spawning ----
// Survival mode tier fully determines bot aim and wave modifiers.

function resetOperationCombatInput(room: Room) {
  for (const playerId of room.players.keys()) {
    room.sprintState.set(playerId,false);
    room.sprintLastAt.delete(playerId);
    room.burstState.delete(playerId);
    room.reloadingPlayers.delete(playerId);
    room.adsStartedAt.delete(playerId);
  }
}

function startSurvivalWave(room: Room,reinforcement=false) {
  if (room.operation) resetOperationCombatInput(room);
  if(!reinforcement){
  // If a player was AFK during the break, award one of their offered picks.
  for(const [playerId,offer] of room.survivalOffers)
    awardSurvivalUpgrade(room,playerId,offer.choices[0]);
  for(const player of room.players.values()) {
    if(player.alive&&!room.downed.has(player.id))player.health=Math.min(MAX_HEALTH,
      player.health+survivalWaveHealing(room.survivalRanks.get(player.id)??{}));
  }
  room.wave += 1;
  }
  room.waveActive = true;
  if(!reinforcement)room.survivalObjective=room.operation ? undefined : createSurvivalObjective(room.wave,survivalWaveMutators(room.config.survivalTier??"default",room.wave).boss,room.map.spawns.ffa);
  // cleanup any leftover dead bots from the previous wave
  for (const [id, b] of room.bots) {
    if (!b.alive){
      room.bots.delete(id);room.loadouts.delete(id);
      for(const key of room.wonderCharges.keys())if(key.startsWith(id+":"))room.wonderCharges.delete(key);
      room.equipmentCharges.delete(id);room.equipmentBotNextAt.delete(id);
    }
  }
  const mutators=survivalWaveMutators(room.config.survivalTier ?? "default",room.wave);
  const baseCount=survivalEnemyCount(room.wave, room.players.size, survivalWaveBotCount);
  const encounter=room.operation ? operationEncounter(operationById(room.operation.missionId)!,room.operation.stage,room.botDifficulty,room.players.size,room.operation.optionalChallengeStatus==='failed'):undefined;
  const count=(reinforcement ? encounter?.reinforcementCount : encounter?.count) ?? Math.min(40,Math.ceil(baseCount*mutators.spawnMul))+(mutators.boss ? 1 : 0);
  const hpMul = survivalWaveHealthMul(room.wave)*mutators.healthMul;
  const bossWave=mutators.boss||!!encounter?.boss;
  const commanderObjective=encounter?.boss&&room.operation?operationById(room.operation.missionId)?.objectives[room.operation.stage]:undefined;
  const commanderSite=commanderObjective?operationSite(room.map,commanderObjective.site):undefined;
  const escortGoal=room.operation&&operationById(room.operation.missionId)?.objectives[room.operation.stage];
      const escortPos=room.operation&&(escortGoal?.kind==='escort'||(escortGoal?.kind==='survive'&&escortGoal.targetHp!==undefined))?room.operation.escortPos:undefined;
  // Match archetypes to any eligible standard weapon, not a legacy fixed list.
  const skinRotation = Math.floor(Math.random()*BOT_OPERATIVE_SKINS.length);
  const waveDiff=room.operation?.difficulty==='mixed'?resolveBotDifficulty(room):encounter?.difficulty ?? survivalBotDifficulty(room.config.survivalTier ?? "default",room.wave);
  for (let n = 0; n < count; n++) {
    const id = genId("svbot");
    // ---- Round 18-b: spread out spawns ----
    // Use FFA spawn list (spread across the whole map) instead of red-team-only
    // spawns (one side only). This prevents all bots from swarming from one
    // direction.
    const commanderSpawn=bossWave&&n===count-1&&commanderSite?room.map.spawns.ffa
      .filter(pos=>Math.hypot(pos[0]-commanderSite[0],pos[2]-commanderSite[2])>6&&
        (!escortPos||Math.hypot(pos[0]-escortPos[0],pos[2]-escortPos[2])>6)&&
        allCombatants(room).every(actor=>!actor.alive||Math.hypot(pos[0]-actor.pos[0],pos[2]-actor.pos[2])>6))
      .sort((a,b)=>Math.hypot(a[0]-commanderSite[0],a[2]-commanderSite[2])-Math.hypot(b[0]-commanderSite[0],b[2]-commanderSite[2]))[0]:undefined;
    const sp=commanderSpawn?[...commanderSpawn] as Vec3:pickSpawn("ffa",room);
    const loadout = botLoadout(undefined,n,"survival",room.wave);
    const boss = bossWave && n === count-1;
    const elite = !boss && !bossWave && room.wave>=5 && room.wave%5===0 && n===count-1;
    const role=survivalRoleForSlot(encounter?.roleWave ?? room.wave,n,boss,elite);
    if(role){loadout.perkId="steady";loadout.wonderWeaponId=undefined;}
    loadout.playerSkinId = boss ? SURVIVAL_BOSS_SKIN_ID : botOperativeSkinId(n,skinRotation);
    if (boss) {
      loadout.weaponId = "lmg_hv";
      // Boss phases have bespoke mechanics and should not also activate Wonders.
      if(loadout.perkId==="wonder_weapon"){loadout.perkId="steady";loadout.wonderWeaponId=undefined;}
    }
    const tacticalRole=botArchetypeForCategory(weaponById(loadout.weaponId).category);
    loadout.equipmentId=survivalBotTactical(n);
    const ai = makeBotAI(sp, loadout.weaponId, waveDiff, 0,tacticalRole);
    ai.moveSpeed *= mutators.speedMul * (boss ? 1.3 : 1)*botMovementPerkMultiplier(loadout.perkId);
    ai.skill = Math.min(0.98,ai.skill + mutators.skillBoost);
    if (mutators.skillBoost > 0) ai.difficulty = "veteran";
    if (boss) ai.boss={phase:0,nextPhaseAt:Date.now()+5000,nextSkillAt:Date.now()+8500};
    ai.ammoInMag = weaponById(loadout.weaponId).stats.magSize;
    const bot: PlayerNet & { ai: BotAI; loadout: LoadoutWire } = {
      survivalRole:role,survivalAbilityLeft:role==="engineer"?6:4,
      survivalMaxHealth:Math.round(MAX_HEALTH*hpMul*(boss?6:elite?2.2:survivalRoleHealthMultiplier(role))),
      id, name: role ? `${SURVIVAL_ROLE_INFO[role].label} · W${room.wave}` : boss ? (encounter?.boss ? "COMMANDER · ZERO HOUR" : `BOSS · W${room.wave}`) : elite ? `ELITE · W${room.wave}` : `W${room.wave}·${n + 1}`, team: "red", isBot: true,
      pos: sp, yaw: 0, pitch: 0, health: Math.round(MAX_HEALTH * hpMul * (boss ? 6 : elite ? 2.2 : survivalRoleHealthMultiplier(role))), alive: true,
      bossMaxHealth:boss?Math.round(MAX_HEALTH*hpMul*6):undefined,
      eliteMaxHealth:elite?Math.round(MAX_HEALTH*hpMul*2.2):undefined,
      weaponId: loadout.weaponId, weaponSkinId: "default", playerSkinId: loadout.playerSkinId,
    charmId:room.mode==="gungame"?"none":loadout.primaryCharmId??"none",nameplateId:loadout.nameplateId??"standard",
      kills: 0, deaths: 0, lastShotAt: 0,
      spawnProtectedUntil: 0,
      ai, loadout,
    };
    room.bots.set(id, bot);
    room.loadouts.set(id, loadout);
    initializeBotWonder(room,bot,Date.now());
    room.equipmentBotNextAt.set(id,Date.now()+4000+Math.random()*2500);
  }
}

function tickRoomSurvivalEncounters(room:Room,dt:number){
  const actors:SurvivalActor[]=[...room.bots.values()].map(b=>({id:b.id,pos:b.pos,alive:b.alive,health:b.health,
    maxHealth:b.survivalMaxHealth??MAX_HEALTH,role:b.survivalRole,abilityLeft:b.survivalAbilityLeft}));
  const visible=(a:Vec3,b:Vec3)=>hasLineOfSight(room,[a[0],a[1]+1,a[2]],[b[0],b[1]+1,b[2]]);
  const events=tickSurvivalSpecialists(actors,dt,visible);
  for(const a of actors){const b=room.bots.get(a.id);if(b)b.survivalAbilityLeft=a.abilityLeft;}
  for(const e of events){
    const owner=room.bots.get(e.ownerId);if(!owner)continue;
    io.to(room.id).emit("message",{t:"survivalAbility",ownerId:e.ownerId,kind:e.kind,targetId:e.targetId} as S2C);
    if(e.kind==="heal"){const target=room.bots.get(e.targetId!);if(target)target.health=Math.min(target.survivalMaxHealth??MAX_HEALTH,target.health+(e.amount??0));}
    if(e.kind==="sentry")placePlayerTurret(room,owner,owner.id,Date.now());
    if(e.kind==="pulse")for(const player of room.players.values())
      if(player.alive&&Math.hypot(player.pos[0]-owner.pos[0],player.pos[1]-owner.pos[1],player.pos[2]-owner.pos[2])<=7&&visible(owner.pos,player.pos))
        applyDamage(room,owner.id,player,22,false,owner.weaponId);
  }
  // A dead engineer cannot leave its sentry active into the next wave.
  for(const [id,t] of room.turrets)if(room.bots.get(t.ownerId)?.survivalRole==="engineer"&&!room.bots.get(t.ownerId)?.alive){
    room.turrets.delete(id);io.to(room.id).emit("message",{t:"turretRemoved",id} as S2C);
  }
  tickSurvivalObjective(room.survivalObjective,[...room.players.values()].map(p=>({
    id:p.id,pos:p.pos,alive:p.alive&&!room.downed.has(p.id),health:p.health,maxHealth:MAX_HEALTH})),actors,dt,visible);
}

function recoverSurvivalPlayers(room: Room) {
  for (const playerId of room.downed) {
    room.survivalSelfReviveUntil.delete(playerId);
    const p = room.players.get(playerId);
    if (!p) continue;
    room.sprintState.set(playerId,false);
    room.sprintLastAt.delete(playerId);
    room.burstState.delete(playerId);
    room.reloadingPlayers.delete(playerId);
    room.adsStartedAt.delete(playerId);
    const transition=resolveRespawnState({
      position:pickSpawn(p.team,room),maxHealth:MAX_HEALTH,now:Date.now(),spawnProtectionMs:0,
    });
    p.pos=transition.position;p.health=transition.health;p.alive=transition.alive;
    applyQueuedLoadout(room, p);
    p.weaponId = room.loadouts.get(p.id)?.weaponId ?? "rifle_ar";
    refillPlayerWonderAmmo(room, p);
    p.spawnProtectedUntil = transition.spawnProtectedUntil;
    room.lastDamagedAt.delete(p.id);
    room.throwingKnives.set(p.id,fullThrowingKnives());
    syncThrowingKnifeAmmo(room,p,Date.now());
    io.to(room.id).emit("message", { t: "survivalRecovered", playerId: p.id, pos: transition.position, health: transition.health } as S2C);
  }
  room.downed.clear();
}

// ---- Bot AI -----------------------------------------------------------------
/** Authoritative map-object damage. Player shots cannot request a wall's new HP. */
function damageEnvironmentWall(room: Room, id: string, damage: number): void {
  const result=applyLinkedWallDamage(room.environmentWalls,id,damage);
  if(!result)return;
  if(result.hp<=0){
    if(room.map.id==="floodgate"&&floodgateDamageTarget(id)===FLOODGATE_CORE_ID&&
      room.floodgateBreachAt===null){
      room.floodgateBreachAt=room.environmentTime;
      // The hydraulic front will topple each pillar when it reaches it.
      // A destroyed wall still invalidates existing waypoints.
      for(const bot of room.bots.values()){bot.ai.routeWaypoint=null;bot.ai.nextRouteAt=0;}
    }
    // The wall disappears physically on the server in the same shot that
    // depleted the shared structural pool; a future ray cannot hit a ghost wall.
    for(const wallId of result.ids)breakEnvironmentWall(room.map,wallId);
  }
}

function tickEnvironment(room: Room, dt: number): void {
  const beforeTime = room.environmentTime;
  room.environmentTime += dt;
  if(room.map.id==="floodgate"){
    const age=room.floodgateBreachAt===null?null:room.environmentTime-room.floodgateBreachAt;
    if(setFloodgateFreightStage(room.map,age)){
      // Every falling/landing pillar changes the traversable geometry.
      for(const bot of room.bots.values()){bot.ai.routeWaypoint=null;bot.ai.nextRouteAt=0;}
    }
  }
  const now = Date.now();
  for (const o of room.map.environment ?? []) {
    if (o.type === "moving_platform") {
      const oldPos = environmentPosition(o, beforeTime);
      const newPos = environmentPosition(o, room.environmentTime);
      // Only bots are moved here. Human riding is client-predicted via the same curve.
      for (const b of room.bots.values()) {
        if (!b.alive) continue;
        const top = oldPos[1] + o.size[1];
        if (Math.abs(b.pos[1] - top) < 0.30 &&
            Math.abs(b.pos[0] - oldPos[0]) <= o.size[0] &&
            Math.abs(b.pos[2] - oldPos[2]) <= o.size[2]) {
          b.pos = [b.pos[0] + newPos[0] - oldPos[0], b.pos[1] + newPos[1] - oldPos[1], b.pos[2] + newPos[2] - oldPos[2]];
        }
      }
      moveEnvironmentCover(room.map, o, room.environmentTime);
      continue;
    }
    if (o.type === "jump_pad") {
      for (const bot of room.bots.values()) {
        if (!bot.alive || bot.ai.envJumpVelocityY !== undefined || !withinEnvironment(o, bot.pos)) continue;
        const key = `${bot.id}|${o.id}|jump`;
        if (now < (room.environmentCooldown.get(key) ?? 0)) continue;
        room.environmentCooldown.set(key, now + 900);
        bot.ai.envJumpVelocityY = o.launch[1];
        bot.ai.envLaunchX = o.launch[0];
        bot.ai.envLaunchZ = o.launch[2];
        bot.pos[1] += 0.12;
      }
      continue;
    }
    if (o.type === "lava") {
      for (const player of allCombatants(room)) {
        if (!player.alive || !withinLava(o, ...player.pos)) continue;
        applyDamage(room, "world", player, player.health, false, LAVA_DEATH_SOURCE);
        if (room.ended) return;
      }
      continue;
    }
    if (o.type !== "fire" && o.type !== "spikes") continue;
    // Rushing water drowns the timed steam vents permanently.
    if (room.floodgateBreachAt!==null&&o.type==="spikes"&&o.visual==="steam")continue;
    if (o.type === "spikes" && !spikesActive(o, room.environmentTime)) continue;
    for (const player of allCombatants(room)) {
      if (!player.alive || !withinEnvironment(o, player.pos)) continue;
      if (player.spawnProtectedUntil && player.spawnProtectedUntil > now) continue;
      const key = `${player.id}|${o.id}`;
      const interval = o.type === "fire" ? 250 : 900;
      if (now < (room.environmentCooldown.get(key) ?? 0)) continue;
      room.environmentCooldown.set(key, now + interval);
      applyDamage(room, "world", player, o.type === "fire" ? o.dps * interval / 1000 : o.damage, false, o.type === "fire" ? "env_fire" : "env_spikes");
      if (room.ended) return;
    }
  }
  // Dam breach is an actual environmental event, not a blue floor decal.
  // The hydraulic front strikes ground-level occupants once per 900ms; shallow
  // flood water then keeps pushing/slowing the northern lane for the match.
  if(room.map.id==="floodgate"&&room.floodgateBreachAt!==null){
    const age=room.environmentTime-room.floodgateBreachAt;
    for(const player of allCombatants(room)){
      if(!player.alive)continue;
      const water=floodgateWaterEffect(player.pos[0],player.pos[1],player.pos[2],age,room.map.cover);
      if(water.flooded&&player.isBot){
        // Bots are server simulated; clients predict the identical current for
        // human movement. Resolve solid cover after the current is applied.
        const displaced:[number,number,number]=[player.pos[0],player.pos[1],player.pos[2]+water.pushZ*dt];
        if(!botMoveBlocked(room,player.pos,displaced,player.pos[1]))
          player.pos=clampToArena(room,collideBots(room,displaced,displaced[1]));
      }
      if(!water.surge||(player.spawnProtectedUntil??0)>now)continue;
      const key=player.id+"|floodgate-surge";
      if(now<(room.environmentCooldown.get(key)??0))continue;
      room.environmentCooldown.set(key,now+900);
      applyDamage(room,"world",player,28,false,"env_floodgate_surge");
      if(room.ended)return;
    }
  }
}

const roomTickSamples=new WeakMap<Room,PerformanceSamples>();

/** Internal diagnostics for local profiling/load harnesses; no public endpoint. */
export function getGameServerPerformanceStats(){
  return [...rooms.values()].map(room=>({roomId:room.id,mapId:room.map.id,
    players:room.players.size,bots:room.bots.size,state:room.state,
    tickMs:roomTickSamples.get(room)?.summary()}));
}
function updateRoomBots(room:Room,now:number):void{
  room.actorIndex??=new ActorSpatialIndex<PlayerNet>();
  // Preserve the solver's bots-first ordering.
  room.actorIndex.rebuild([...room.bots.values(),...room.players.values()]);
  for(const bot of room.bots.values())if(bot.alive){
    const botHash=[...bot.id].reduce((value,char)=>Math.imul(value^char.charCodeAt(0),16777619),2166136261)>>>0;
    if(room.mode==="hardpoint"&&room.hardpointState){
      const points:[number,number,number][]=[[-20,0,-34],[20,0,-34],[0,0,8],[-42,0,40],[42,0,40]];
      const targetIndex=room.hardpointState.phase==="transition"?room.hardpointState.nextIndex:room.hardpointState.activeIndex;
      bot.ai.wanderTarget=distributedObjectivePosition(points[targetIndex],bot.id,3.4);
    }
    if(room.mode==="searchdestroy"&&room.searchDestroyState){
      const state=room.searchDestroyState;
      const sites=searchDestroySitesForMap(room.map.id,room.map.size).map(site=>[...site.pos] as Vec3);
      if(state.phase==="planted"){
        bot.ai.wanderTarget=distributedObjectivePosition(state.bomb.pos,bot.id,2.5);
      }else if(state.phase==="live"&&bot.team===state.attackerTeam){
        const engagedEnemy=!!bot.ai.targetId&&allCombatants(room).some(c=>
          c.id===bot.ai.targetId&&c.alive&&c.team!==bot.team);
        if(state.bomb.status==="dropped"&&!engagedEnemy)
          bot.ai.wanderTarget=distributedObjectivePosition(state.bomb.pos,bot.id,1.5);
        else if(state.bomb.carrierId===bot.id){
          const chosen=sites.sort((a,b)=>Math.hypot(a[0]-bot.pos[0],a[2]-bot.pos[2])-Math.hypot(b[0]-bot.pos[0],b[2]-bot.pos[2]))[0];
          bot.ai.wanderTarget=[...chosen];
        }else{
          const carrier=allCombatants(room).find(c=>c.id===state.bomb.carrierId);
          if(carrier)bot.ai.wanderTarget=distributedObjectivePosition(carrier.pos,bot.id,2.8);
        }
      }else if(state.phase==="live"&&bot.team!==state.attackerTeam){
        const carrier=allCombatants(room).find(c=>c.id===state.bomb.carrierId);
        const guardIndex=botHash%2;
        const guardSite=sites[guardIndex];
        const carrierSite=carrier?sites.slice().sort((a,b)=>Math.hypot(a[0]-carrier.pos[0],a[2]-carrier.pos[2])-Math.hypot(b[0]-carrier.pos[0],b[2]-carrier.pos[2]))[0]:guardSite;
        const goal=carrier&&Math.hypot(carrier.pos[0]-carrierSite[0],carrier.pos[2]-carrierSite[2])<15?carrierSite:guardSite;
        bot.ai.wanderTarget=distributedObjectivePosition(goal,bot.id,2.6);
      }
    }
    updateBotAI(room,bot,now);
    if(room.mode==="searchdestroy"&&room.searchDestroyState){
      const state=room.searchDestroyState,sites:SearchDestroySite[]=searchDestroySitesForMap(room.map.id,room.map.size);
      if(state.phase==="live"&&bot.team===state.attackerTeam&&state.bomb.status==="dropped"&&Math.hypot(bot.pos[0]-state.bomb.pos[0],bot.pos[2]-state.bomb.pos[2])<=SEARCH_DESTROY_RULES.pickupRadius)
        applySearchDestroyAction(state,{kind:"pickup",playerId:bot.id,team:bot.team as "red"|"blue",pos:bot.pos,alive:true},sites,now);
      if(state.phase==="live"&&state.bomb.carrierId===bot.id){const site=sites.sort((a,b)=>Math.hypot(a.pos[0]-bot.pos[0],a.pos[2]-bot.pos[2])-Math.hypot(b.pos[0]-bot.pos[0],b.pos[2]-bot.pos[2]))[0];if(insideSearchDestroySite(site,[bot.pos[0],bot.pos[1],bot.pos[2]],4))applySearchDestroyAction(state,{kind:"plant",playerId:bot.id,team:bot.team as "red"|"blue",pos:bot.pos,alive:true,siteId:site.id},sites,now);}
      if(state.phase==="planted"&&bot.team!==state.attackerTeam&&Math.hypot(bot.pos[0]-state.bomb.pos[0],bot.pos[2]-state.bomb.pos[2])<2.6)
        applySearchDestroyAction(state,{kind:"defuse",playerId:bot.id,team:bot.team as "red"|"blue",pos:bot.pos,alive:true},sites,now);
    }
    room.actorIndex.update(bot);
  }
}
function tickRoom(room:Room){
  const start=performance.now();
  try{tickRoomSimulation(room);}
  finally{
    let samples=roomTickSamples.get(room);
    if(!samples){samples=new PerformanceSamples();roomTickSamples.set(room,samples);}
    samples.add(performance.now()-start);
  }
}
function tickRoomSimulation(room: Room) {
  if (room.ended) return;
  // Most Wanted: keep the mark on somebody who is actually alive and in the
  // match. A disconnected or dead target would otherwise leave the mode with
  // nothing to hunt until the next kill.
  if (room.mode === "bounty") {
    const now = Date.now();
    const candidates: { id: string; score: number; alive: boolean }[] = [];
    for (const p of room.players.values()) {
      candidates.push({ id: p.id, score: room.scores.get(p.id) ?? 0, alive: !!p.alive });
    }
    for (const b of room.bots.values()) {
      if (!room.bots.get(b.id)) continue;
      candidates.push({ id: b.id, score: room.scores.get(b.id) ?? 0, alive: !!b.alive });
    }
    room.bounty = bountyReconcile(room.bounty ?? createBountyState(), candidates, now);
  }
  room.routeBudget??=new BotRouteBudget();
  room.routeBudget.beginTick(denseBotMap(room)?1:2);
  if(room.mode==="survival"){
    const now=Date.now();
    if(survivalPauseActive(room.players.size,room.survivalOffers.size,room.survivalMenuPaused)){
      if(room.survivalPauseStartedAt===null)room.survivalPauseStartedAt=now;
      if(room.survivalUpgradeDeadline!==null&&now>=room.survivalUpgradeDeadline){
        // The second co-op player gets their first offered option after ten seconds.
        for(const [id,offer] of [...room.survivalOffers])
          awardSurvivalUpgrade(room,id,offer.choices[0]);
        room.survivalUpgradeDeadline=null;
      }
      if(survivalPauseActive(room.players.size,room.survivalOffers.size,room.survivalMenuPaused)){
        broadcastRoomSnapshot(room);
        return; // No wave prep, enemies, match clock, health regen or world ticks.
      }
    }
    if(room.survivalPauseStartedAt!==null){
      const delay=now-room.survivalPauseStartedAt;
      // Keep real-time cooldown/death timestamps aligned with simulation time.
      room.startTime+=delay;
      for(const [id,at] of room.lastDamagedAt)room.lastDamagedAt.set(id,at+delay);
      for(const [id,at] of room.survivalLastKillAt)room.survivalLastKillAt.set(id,at+delay);
      for(const [id,at] of room.survivalLastHeadshotKillAt)room.survivalLastHeadshotKillAt.set(id,at+delay);
      for(const [id,at] of room.survivalSelfReviveUntil)room.survivalSelfReviveUntil.set(id,at+delay);
      room.survivalPauseStartedAt=null;
    }
  }
  // ---- Pre-match countdown: decrement FIRST for ALL modes (including survival) ----
  // Previously the survival branch returned early, so `preMatchCountdown` never
  // decremented for survival rooms — the client's "GET READY 5" overlay stuck
  // at 5 forever and gameplay never began. Now we decrement it up here (before
  // the mode-specific branches) so every mode's countdown ticks down uniformly.
  if (room.preMatchCountdown > 0) {
    room.preMatchCountdown -= 1 / 20;
    if (room.preMatchCountdown <= 0) {
      room.preMatchCountdown = 0;
      // Protection starts after the countdown, not during the lobby/countdown.
      const until = Date.now() + 2500;
      for (const p of allCombatants(room)) if (p.alive && (room.mode !== "survival" || !p.isBot)) p.spawnProtectedUntil = until;
    }
  }
  if (room.preMatchCountdown <= 0) {
    if(reactorObjective(room.map)&&room.orbitalCharge>=(reactorObjective(room.map)?.killsRequired??Infinity)){
      // Authoritative single pickup: first eligible combatant occupying the
      // deck wins. Equal-tick ties are resolved by proximity, not player type.
      const contenders=allCombatants(room).filter(p=>
        !room.orbitalHolders.has(p.id)&&
        orbitalCanClaim(room.orbitalCharge,p.pos,room.map,p.alive))
        .sort((a,b)=>objectiveDistance(room.map,a.pos)-objectiveDistance(room.map,b.pos)||
          a.id.localeCompare(b.id));
      const winner=contenders[0];
      if(winner){
        room.orbitalHolders.add(winner.id);
        room.orbitalCharge=0;
        const bot=room.bots.get(winner.id);
        if(bot){
          bot.weaponId=ORBITAL_REAPER_ID;
          bot.ai.ammoInMag=1;
          bot.ai.reloadingUntil=0;
          bot.ai.burstShotsLeft=0;
          bot.ai.nextDecisionAt=0;
        }
        io.to(room.id).emit("message",{t:"orbitalReactor",charge:0} as S2C);
        io.to(room.id).emit("message",{t:"orbitalReward",playerId:winner.id,active:true} as S2C);
      }
    }
    tickEnvironment(room, 1 / 20);
    if (!room.ended) {
      const gameNow = Date.now();
      tickSpecialEffects(room, gameNow);
      tickThrowingKnifeRecovery(room,gameNow);
      // Server-authoritative regen; never heal during an active damage window.
      for (const c of allCombatants(room)) {
        const ranks=room.mode==="survival"?room.survivalRanks.get(c.id)??{}:{};
        if (c.alive && !room.downed.has(c.id) && c.health < MAX_HEALTH && gameNow - (room.lastDamagedAt.get(c.id) ?? 0) > regenDelayMs(room.loadouts.get(c.id)?.perkId)*survivalRegenDelayMultiplier(ranks))
          c.health = Math.min(MAX_HEALTH, c.health + 26 / 20*survivalRegenRateMultiplier(ranks));
      }
    }
  }
  if (room.ended) return;
  // All modes (including endless Survival and Gun Game) advance the same
  // match clock once the pre-match countdown ends. Previously this lived
  // below the Survival early return, freezing its online HUD at 00:00.
  room.elapsedSeconds = advanceMatchElapsed(room.elapsedSeconds, 1 / 20, room.preMatchCountdown <= 0);
  if (room.mode === "survival") {
    // Expired self-revives become real knockouts. In co-op, a living teammate
    // may still bring the player back when the next wave is cleared.
    for(const [id,until] of room.survivalSelfReviveUntil){
      if(Date.now()<until)continue;
      room.survivalSelfReviveUntil.delete(id);
      const player=room.players.get(id);
      if(player)player.alive=false;
      removeMinesOwnedBy(room, id);
      io.to(room.id).emit("message",{t:"survivalReviveExpired",playerId:id} as S2C);
    }
    if (room.downed.size > 0 && room.survivalSelfReviveUntil.size===0 &&
        ![...room.players.values()].some(p => p.alive && !room.downed.has(p.id))) {
      endMatch(room);
      return;
    }
    // Survival: no time limit. Run wave state machine.
    // Only tick the wave prep/wave-active logic once the pre-match countdown
    // has finished — otherwise the wave-1 prep (prepLeft=5) counts down in
    // parallel with the pre-match countdown, spawning bots before the player
    // can even move.
    if (room.preMatchCountdown <= 0) {
      if (room.prepLeft > 0) {
        room.prepLeft -= 1 / 20;
        if (room.prepLeft <= 0) {
          room.prepLeft = 0;
          if (!room.waveActive) startSurvivalWave(room);
        }
      } else if (room.waveActive) {
        const aliveBots = [...room.bots.values()].filter((b) => b.alive).length;
        tickRoomSurvivalEncounters(room,1/20);
        const previousOperation=room.operation,previousStage=room.operation?.stage,previousPulse=room.operation?.pulse;
        if(room.operation){
          const operationActors=[...room.players.values()].map(p=>({id:p.id,pos:p.pos,alive:p.alive&&!room.downed.has(p.id),kills:p.kills}));
          const operationEnemies=[...room.bots.values()].map(p=>({id:p.id,pos:p.pos,alive:p.alive}));
          const nextOperation=tickOperation(room.operation,room.map,operationActors,operationEnemies,1/20);
          const transports=previousOperation?operationCartTransport(previousOperation,nextOperation,[...operationActors,...operationEnemies]):[];
          for(const transport of transports){
            const actor=room.players.get(transport.id)??room.bots.get(transport.id);
            if(actor)actor.pos=clampToArena(room,transport.pos,actor.pos);
          }
          room.operation=nextOperation;
          if(!previousOperation?.escortComplete&&room.operation.escortComplete&&
            room.operation.escortPayload?.toLowerCase()==="juggernaut"&&room.operation.escortPos){
            const cart=room.operation.escortPos,yaw=room.operation.escortYaw??0;
            const pos=juggernautDropPoint(cart,yaw,room.map.cover,room.map.size)??juggernautDropPoint(cart,yaw+Math.PI/2,room.map.cover,room.map.size)??[...cart] as Vec3;
            const id=genId("mech"),landAt=Date.now()+JUGGERNAUT_DROP_MS;
            const drop={id,ownerId:"operation",pos,landAt,expiresAt:landAt+25000,moduleId:"",landed:false};
            room.mechDrops.set(id,drop);
            io.to(room.id).emit("message",{t:"mechDrop",...drop} as S2C);
          }
          if(room.operation.status!=="active"){room.waveActive=false;endMatch(room);return;}
          if(room.operation.stage===previousStage&&room.operation.pulse!==previousPulse)startSurvivalWave(room,true);
        }
        if (room.operation ? room.operation.stage!==previousStage : aliveBots===0&&(!room.survivalObjective||room.survivalObjective.complete)) {
          if (room.operation) resetOperationCombatInput(room);
          room.waveActive = false;
          if (room.config.survivalTier === "default" && room.wave >= 30) {
            endMatch(room);
            return;
          }
          room.prepLeft = survivalPrepSeconds(room.wave);
          recoverSurvivalPlayers(room);
          // Boss clears grant an additional upgrade choice; normal picks remain every five waves.
          // Award rerolls at boss clear, not only when a pick is available.
          if(survivalWaveMutators(room.config.survivalTier??"default",room.wave).boss)
            for(const p of room.players.values())room.survivalRerolls.set(p.id,(room.survivalRerolls.get(p.id)??1)+1);
          if(!room.operation&&(survivalUpgradeDue(room.wave)||survivalWaveMutators(room.config.survivalTier??"default",room.wave).boss)) offerSurvivalUpgrades(room);
        }
      }
    }
    const now = Date.now();
    // Only run bot AI once the pre-match countdown is over (bots freeze during
    // "GET READY" so the player has a moment to orient).
    if (room.preMatchCountdown <= 0) {
      updateRoomBots(room,now);
    }
    tickWonderExpansion(room,now);
    tickScavengerDrops(room, now);
    broadcastRoomSnapshot(room);
    return;
  }
  // Round 20: Only tick the timer if there IS a time limit (timeLeft > 0).
  // timeLeft = 0 means "no limit" — the match runs until the kill target
  // is reached. Previously, a 0 timeLimit caused the match to end instantly.
  if (room.preMatchCountdown <= 0 && room.timeLeft > 0) {
    room.timeLeft -= 1 / 20;
    if (room.timeLeft <= 0) {
      room.timeLeft = 0;
      // Capture the Flag: a tied regulation score enters sudden-death
      // overtime with no clock. The next successful capture wins.
      if (room.mode === "ctf" && room.teamScores.red === room.teamScores.blue) {
        room.overtime = true;
      } else {
        return endMatch(room);
      }
    }
  }
  const now = Date.now();
  if(room.mode==="hardpoint"&&room.preMatchCountdown<=0&&room.hardpointState){
    const zones=hardpointZonesForMap(room.map.id);
    const result=tickHardpoint(room.hardpointState,zones,allCombatants(room) as import("./game-mode-rules").ModeCombatant[],now,50);
    const activeZone=zones[result.state.activeIndex];
    if(activeZone){
      const humans=[...room.players.entries()].map(([socketId,player])=>({
        id:socketId,team:player.team as "red"|"blue",alive:player.alive,pos:player.pos,
      }));
      for(const playerId of hardpointObjectiveContributors(activeZone,result.state.owner,humans)){
        room.hardpointPlayerObjectiveMs.set(playerId,(room.hardpointPlayerObjectiveMs.get(playerId)??0)+50);
      }
    }
    room.teamScores={...result.state.scores};
    room.config.hardpointZone=result.state.activeIndex;
    room.config.hardpointProgress=Math.max(result.state.objectiveMs.red,result.state.objectiveMs.blue);
    if(room.config.scoreLimit>0&&(result.state.scores.red>=room.config.scoreLimit||result.state.scores.blue>=room.config.scoreLimit)){endMatch(room,"other",result.state.scores.red===result.state.scores.blue?undefined:result.state.scores.red>result.state.scores.blue?"red":"blue");return;}
  }
  if(room.mode==="searchdestroy"&&room.preMatchCountdown<=0)ensureSearchDestroyState(room,now);
  if(room.mode==="searchdestroy"&&room.preMatchCountdown<=0&&room.searchDestroyState){
    const state=room.searchDestroyState;
    if(state.phase==="round_end"&&now>=state.roundEndUntil){
      const actors=allCombatants(room);
      // Mark everyone inactive first so pickSpawn can build each team around a
      // fresh round anchor rather than clustering around stale combat positions.
      for(const c of actors)c.alive=false;
      for(const c of actors){
        const transition=resolveRespawnState({
          position:pickSpawn(c.team,room),maxHealth:MAX_HEALTH,now,spawnProtectionMs:1800,
        });
        c.pos=transition.position;c.alive=transition.alive;c.health=transition.health;
        c.spawnProtectedUntil=transition.spawnProtectedUntil;
        // Survivors also need a respawn event: otherwise their predicted local
        // position stays at the previous round's final location.
        if(!c.isBot)io.to(c.id).emit("message",{
          t:"respawn",playerId:c.id,pos:[...c.pos] as Vec3,health:MAX_HEALTH,
        } as S2C);
      }
      const carrier=selectSearchDestroyCarrier(actors as import("./game-mode-rules").ModeCombatant[],state.attackerTeam);
      if(carrier)beginNextSearchDestroyRound(state,now,carrier.id,carrier.pos);
    }
    const events=tickSearchDestroy(state,allCombatants(room) as import("./game-mode-rules").ModeCombatant[],now);
    for(const event of events)io.to(room.id).emit("message",{t:"modeEvent",event} as S2C);
    room.teamScores={...state.roundWins};
    const verdict=events.find((e):e is Extract<import("./game-mode-rules").SearchDestroyEvent,{type:"match_won"}>=>e.type==="match_won");
    if(verdict){endMatch(room,"other",verdict.winner);return;}
    room.config.searchDestroyRound=state.round;room.config.searchDestroyWins={...state.roundWins};
  }
  tickThrowingKnifeRecovery(room,now);
  tickWonderExpansion(room,now);
  // Only run bot AI when the pre-match countdown is over.
  if (room.preMatchCountdown <= 0 &&
      !(room.mode==="searchdestroy"&&(room.searchDestroyState?.phase==="preparation"||room.searchDestroyState?.phase==="round_end"))) {
    updateRoomBots(room,now);
  }
  tickScavengerDrops(room, now);
  if (room.mode === "killconfirmed" && room.preMatchCountdown <= 0) {
    tickKillConfirmedTags(room, now);
    if (room.ended) return;
  }
  if (room.mode === "ctf" && room.preMatchCountdown <= 0) {
    tickCaptureTheFlag(room, now);
    if (room.ended) return;
  }
  // broadcast ~ every tick (20Hz). Could throttle to 15Hz to save bandwidth but fine.
  broadcastRoomSnapshot(room);
}

/** Manage planted recall anchors, decoy signal, and physical drops at 20 Hz. */
/** A search & destroy room must never run without round state. Rooms that lost
 *  it (recovered state, a carrier-less start, a late mode switch) kept ticking
 *  with no fuse, no plant prompt and no win condition, which is exactly "the
 *  timer and the prompt are gone". Rebuild it from the living roster. */
function ensureSearchDestroyState(room:Room,now:number):void{
  if(room.mode!=="searchdestroy"||room.searchDestroyState)return;
  const actors=allCombatants(room);
  const carrier=selectSearchDestroyCarrierOrAny(actors as import("./game-mode-rules").ModeCombatant[],"red");
  if(!carrier)return;
  room.searchDestroyState=createSearchDestroyState(now,carrier.id,carrier.pos,
    room.config.searchDestroyRoundTimeSeconds??120,room.config.searchDestroyRoundsToWin??6);
}

function tickWonderExpansion(room:Room,now:number):void{
  for(const [id,anchor] of room.chronoAnchors)if(anchor.expiresAt<=now)room.chronoAnchors.delete(id);
  for(const [id,decoy] of room.phantomDecoys){
    if(now>=decoy.expiresAt){room.phantomDecoys.delete(id);continue;}
    const age=now-decoy.createdAt;
    const owner=room.players.get(decoy.ownerId)??room.bots.get(decoy.ownerId);
    if(!owner?.alive){room.phantomDecoys.delete(id);continue;}
    const next=phantomTravelPosition(decoy.spawnPos,decoy.yaw,age);
    if(Math.abs(next[0])<room.map.size-2&&Math.abs(next[2])<room.map.size-2&&!botMoveBlocked(room,decoy.pos,next,decoy.pos[1]))
      decoy.pos=next;
    const fakeCadence=room.loadouts.get(owner.id)?.wonderModuleId==="mimic_signal"?450:900;
    if(Math.floor(now/fakeCadence)!==Math.floor((now-50)/fakeCadence))publishBotNoise(room,{sourceId:owner.id,pos:decoy.pos,at:now,kind:"gunshot",suppressed:false});
  }
  for(const [id,drop] of room.mechDrops){
    if(drop.expiresAt<=now){room.mechDrops.delete(id);continue;}
    if(!drop.landed&&now>=drop.landAt){
      drop.landed=true;
      io.to(room.id).emit("message",{t:"mechLanded",id,pos:drop.pos} as S2C);
      for(const victim of allCombatants(room)){
        if(!victim.alive||!crushesAtLanding(victim.pos,drop.pos))continue;
        // Unlike gunfire, a multi-ton impact kills teammates, enemies, and its owner.
        victim.spawnProtectedUntil=0;
        const prior=room.playerMechs.get(victim.id);
        if(prior){room.playerMechs.delete(victim.id);
          io.to(room.id).emit("message",{t:"mechDestroyed",id:prior.dropId,playerId:victim.id} as S2C);}
        applyDamage(room,drop.ownerId,victim,victim.health+1000,false,"wonder_juggernaut");
        if(room.ended)break;
      }
    }
  }
  for(const [playerId,mech] of room.playerMechs){
    const player=room.players.get(playerId);
    if(player?.alive&&now<mech.expiresAt)continue;
    room.playerMechs.delete(playerId);
    io.to(room.id).emit("message",{t:"mechDestroyed",id:mech.dropId,playerId} as S2C);
  }
}

function tickScavengerDrops(room: Room, now: number): void {
  for (const [id, drop] of room.scavengerDrops) {
    if (now >= drop.expiresAt) {
      room.scavengerDrops.delete(id);
      io.to(drop.ownerId).emit("message", { t: "scavengerRemove", id } as S2C);
      continue;
    }
    for (const player of room.players.values()) {
      if (!canCollectScavengerDrop({
        now, expiresAt: drop.expiresAt,
        distance: Math.hypot(player.pos[0] - drop.pos[0], player.pos[2] - drop.pos[2]),
        alive: player.alive, perkId: room.loadouts.get(player.id)?.perkId,
        collectorId: player.id, ownerId: drop.ownerId,
        mode: room.mode, collectorTeam: player.team, defeatedTeam: drop.ownerTeam,
      })) continue;
      room.scavengerDrops.delete(id);
      io.to(drop.ownerId).emit("message", { t: "scavengerRemove", id } as S2C);
      io.to(player.id).emit("message", { t: "scavengerCollected", id } as S2C);
      break;
    }
  }
}

const botEnemySearchCaches = new WeakMap<Room,Map<string,{nextAt:number;targetId:string|null}>>();
function nearestEnemy(room: Room, p: PlayerNet): PlayerNet | null {
  const now=Date.now();
  let cache=botEnemySearchCaches.get(room);
  if(!cache){cache=new Map();botEnemySearchCaches.set(room,cache);}
  const previous=cache.get(p.id);
  if(previous&&now<previous.nextAt){
    if(previous.targetId===null)return null;
    const target=roomCombatantById(room,previous.targetId);
    if(target?.alive)return target;
  }
  let best: PlayerNet | null = null;
  let bestD = Infinity;
  // Bots require LINE OF SIGHT to acquire a target (they're no longer omniscient).
  // If no visible enemy exists, the bot falls back to wandering. This makes bots
  // feel less psychic — you can break LoS to escape them.
  const awareness=room.operation?operationAwarenessMultiplier(room.operation):1;
  const nightVis=timeOfDayBotVisionMultiplier(room.config.timeOfDay);
  const radius=Math.min(botDetectionRange(room.bots.get(p.id)?.ai.difficulty??"normal",weaponById(p.weaponId).category)*botAwarenessPerkMultiplier(room.loadouts.get(p.id)?.perkId)*awareness*nightVis,
    room.map.id==="whiteout_depot"?whiteoutVisibility(room.environmentTime,p.pos):Infinity);
  const escort=operationEscortTarget(room);
  const candidates=[...(room.actorIndex?.near(p.pos[0],p.pos[2],radius)
    .sort((a,b)=>Number(a.isBot)-Number(b.isBot))??allCombatants(room)),...(escort?[escort]:[])];
  for (const e of candidates) {
    if (e.id === p.id || !e.alive || (room.mode === "survival" && (e.isBot || room.downed.has(e.id)))) continue;
    if (e.id!==OPERATION_ESCORT_TARGET_ID&&e.team === p.team && !isFreeForAllMode(room.mode)) continue;
    const d = Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]);
    const priorityDistance=e.id===OPERATION_ESCORT_TARGET_ID?d*.78:d;
    if (priorityDistance >= bestD) continue;
    // Only acquire targets within the bot's engagement range AND with clear LoS.
    if (d > radius) continue;
    const fromY = p.pos[1] + PLAYER_HEIGHT / 2;
    const toY = e.pos[1] + PLAYER_HEIGHT / 2;
    if (!hasLineOfSight(room, [p.pos[0], fromY, p.pos[2]], [e.pos[0], toY, e.pos[2]],e.id===OPERATION_ESCORT_TARGET_ID)) continue;
    bestD = priorityDistance;
    best = e;
  }
  cache.set(p.id,{targetId:best?.id??null,nextAt:now+130+botRouteJitter(p.id,90)});
  return best;
}

/** Cover locality is shared across all maps; environment geometry is read live.
 * Preserve the existing tighter route budget for dense city/forest maps. */
const cityHighGoals=new WeakMap<MapDef,HighGroundGoal[]>();
function denseBotMap(room:Room):boolean {
  return room.map.biome==="city"||room.map.biome==="city_day"||room.map.biome==="forest_warfare";
}
function roomCoverIndex(room:Room){return mapCoverIndex(room.map);}
function roomCoverNear(room:Room,x:number,z:number,pad=3){return roomCoverIndex(room).near(x,z,pad);}
function roomCoverAlong(room:Room,a:Vec3,b:Vec3,pad=2){return roomCoverIndex(room).along(a[0],a[2],b[0],b[2],pad);}
function coverForRay(room:Room,origin:Vec3,dir:Vec3,range:number){
  if(!Number.isFinite(range)||range<0||!origin.every(Number.isFinite)||!dir.every(Number.isFinite))return room.map.cover.filter(occludesShots);
  // Ladder rungs are climb volumes, not cover: shots pass exactly where
  // movement and line of sight already pass (mirrored in the offline engine).
  return roomCoverAlong(room,origin,[origin[0]+dir[0]*range,origin[1]+dir[1]*range,origin[2]+dir[2]*range],.001).filter(occludesShots);
}
/** The same perch set the offline engine uses: authored city rooftops plus
 *  every deck the map's collision proves reachable by stairs or a ladder. */
function roomHighGroundGoals(room:Room):HighGroundGoal[]{
  let goals=cityHighGoals.get(room.map);
  if(!goals){
    const city=room.map.biome==="city"||room.map.biome==="city_day";
    goals=mergeHighGroundGoals(city?cityHighGroundGoals(room.map.props??[]):[],
      surfaceHighGroundGoals(room.map));
    cityHighGoals.set(room.map,goals);
  }
  return goals;
}

/** One authoritative firing path for players and bots. Rockets and Wonders
 * share all bespoke projectiles, damage, ownership and charge validation.
 */
function fireServerShot(room:Room,p:PlayerNet,msg:Extract<C2S,{t:"shot"}>):void {
      if (!room) return;
      if(room.mode==="frontier"&&!frontierWeaponIdAllowed(msg.weaponId))return;
      // No shooting in lobby state.
      if (room.state !== "playing") return;
      // No shooting during the pre-match countdown (bots are frozen, but
      // humans shouldn't be able to shoot either — prevents pre-countdown kills).
      if (room.preMatchCountdown > 0) return;
      if(room.mode==="searchdestroy"&&room.searchDestroyState?.phase!=="live"&&room.searchDestroyState?.phase!=="planted")return;
      if (!p || !p.alive || room.playerMechs.has(p.id)) return;
      // Sprinting players must lower their weapon before shooting.
      if (room.sprintState.get(p.id)) return;
      const weapon = weaponById(msg.weaponId);
      if(msg.specialMode){
        const kit=room.loadouts.get(p.id),activeAtts=attachmentForActiveWeapon(room,p,weapon.id);
        const attachmentId=msg.specialAttachmentId;
        const expected=msg.specialMode==="grenade"?"barrel_mgl_falcon":"barrel_smoke_launcher";
        const compatible=msg.specialMode==="grenade"?weapon.id==="rifle_falcon":
          (weapon.id==="rifle_burst"||weapon.id==="rifle_hydra");
        if(!kit||!activeAtts||attachmentId!==expected||activeAtts.barrel!==expected||!compatible||room.mode==="gungame"||weapon.disabled||weapon.id!==p.weaponId||(room.downed.has(p.id)&&msg.weaponId!==(room.loadouts.get(p.id)?.secondaryWeaponId??"pistol_side")))return;
        if(!validateShotRay(msg.origin,msg.dir,p.pos))return;
        const now=Date.now(),key=p.id+":"+weapon.id+":"+expected,remaining=room.specialAmmo.get(key)??2;
        if(remaining<=0)return;
        room.specialAmmo.set(key,remaining-1);p.lastShotAt=now;clearSpawnProtection(room,p);
        io.to(p.id).emit("message",{t:"specialAmmo",weaponId:weapon.id,attachmentId:expected,remaining:remaining-1} as S2C);
        const dir=normalize(msg.dir),range=msg.specialMode==="grenade"?28:24;
        let impactT=range;
        const cover=closestCoverHit(coverForRay(room,msg.origin,dir,range),msg.origin,dir,range,rayBox);
        if(cover)impactT=Math.min(impactT,cover.distance);
        for(const target of allCombatantsWithEscort(room)){
          if(target.id===p.id||!target.alive)continue;
          const hit=rayCapsule(msg.origin,dir,[target.pos[0],target.pos[1]+PLAYER_HEIGHT/2,target.pos[2]],PLAYER_RADIUS,PLAYER_HEIGHT);
          if(hit&&hit.t>=0&&hit.t<impactT)impactT=hit.t;
        }
        const impact:Vec3=[msg.origin[0]+dir[0]*impactT,msg.origin[1]+dir[1]*impactT,msg.origin[2]+dir[2]*impactT];
        const flightMs=Math.round(420+impactT*8);
        if(msg.specialMode==="grenade"){
          setTimeout(()=>{
            if(room.ended||rooms.get(room.id)!==room)return;
            const radius=3.35;
            destroyTurretsNear(room,impact,radius);
            for(const target of allCombatantsWithEscort(room)){
              if(!target.alive||!blastCanDamage(p.id,p.team,target.id,target.team,room.mode))continue;
              const distance=Math.hypot(target.pos[0]-impact[0],target.pos[1]+PLAYER_HEIGHT/2-impact[1],target.pos[2]-impact[2]);
              if(distance>radius||!hasLineOfSight(room,impact,[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
              const direct=target.id!==p.id&&distance<.85;
              const damage=direct?76:Math.max(8,Math.round(52*Math.pow(1-distance/radius,1.35)));
              applyDamage(room,p.id,target,damage,false,weapon.id,false,false,weapon.name+" · MGL-1 Compact Launcher");
            }
            blastMaterialCover(room,impact,radius,52,"mgl_special");
          },flightMs);
        }else{
          setTimeout(()=>{
            if(room.ended||rooms.get(room.id)!==room)return;
            for(const id of room.smokeClouds.keys())if(room.smokeClouds.get(id)!.expiresAt<=Date.now())room.smokeClouds.delete(id);
            while(room.smokeClouds.size>=6)room.smokeClouds.delete(room.smokeClouds.keys().next().value!);
            const radius=SMOKE_CLOUD_RADIUS;
            const id=genId("smoke"),smokeNow=Date.now(),data={id,pos:impact,radius,expiresAt:smokeNow+SMOKE_CLOUD_MS,ownerId:p.id};
            room.smokeClouds.set(id,{pos:impact,radius:data.radius,expiresAt:data.expiresAt,ownerId:p.id});
            io.to(room.id).emit("message",{t:"smokeFx",...data} as S2C);
          },flightMs);
        }
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir,weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false,specialAttachmentId:expected,specialImpact:impact,specialFlightMs:flightMs} as S2C);
        return;
      }
      // Reject malformed or spoofed shot rays on ALL weapons (normal, special,
      // and wonder) before spending ammo/charges or creating FX.
      if (!validateShotRay(msg.origin, msg.dir, p.pos)) return;
      if (weapon.disabled || (weapon.id===ORBITAL_REAPER_ID&&!room.orbitalHolders.has(p.id)) || weapon.id !== p.weaponId || (room.downed.has(p.id) && msg.weaponId !== (room.loadouts.get(p.id)?.secondaryWeaponId ?? "pistol_side"))) return;
      // Melee collision is resolved by the shared server-owned frontal arc.
      const now = Date.now();
      // Enforce authoritative reload lockout for magazine-fed weapons.
      // Incremental-reload weapons (shotguns/revolvers with reloadPerRound) can
      // legitimately interrupt a shell-by-shell reload by firing.
      if (weapon.stats.reloadPerRound) {
        room.reloadingPlayers.delete(p.id);
      } else if (
        weapon.category !== "melee" &&
        !usesWonderCharges(weapon) &&
        !isThrowingKnife(weapon.id) &&
        isReloadLocked(room.reloadingPlayers.get(p.id), now)
      ) {
        return;
      }
      // Quiver mode truly fires automatically; server honours its faster
      // cadence rather than retaining the single-bolt recovery interval.
      const equippedLoadout=room.loadouts.get(p.id);
      const crossbowMag=equippedLoadout?.secondaryWeaponId===p.weaponId
        ? equippedLoadout?.secondaryAttachments?.magazine
        : equippedLoadout?.attachments?.magazine;
      const quiver=weapon.id==="crossbow_reclaimer"&&crossbowMag==="mag_bolt_quiver";
      const heavy=weapon.id==="crossbow_reclaimer"&&crossbowMag==="mag_bolt_heavy";
      // Match the client cadence after shell and attachment fire-rate modifiers.
      // In particular, beanbags must not be throttled to the base weapon rate.
      const cadenceLoadout = room.loadouts.get(p.id);
      const cadenceAtts = cadenceLoadout?.secondaryWeaponId === p.weaponId
        ? cadenceLoadout.secondaryAttachments : cadenceLoadout?.attachments;
      // Hyperburst comes from the resolved loadout even on the fallback path, so
      // the cadence check reads the same flag the damage path uses.
      const cadenceHyperburst = weapon.id==="rifle_burst" && cadenceAtts?.barrel==="barrel_hyperburst" &&
        compatibleAttachments(weapon.id,"barrel").includes("barrel_hyperburst") && room.mode!=="gungame";
      const cadenceEff = cadenceLoadout && cadenceAtts
        ? computeEffectiveStats(weapon, room.mode === "gungame"
          ? (room.gungameAttachments[weapon.id] ?? { sight:null, barrel:null, grip:null, magazine:null })
          : cadenceAtts)
        : weapon.stats;
      // One input fires ONE revolver. Different hands have independent clocks,
      // so two packets can both be accepted within the same server tick.
      const akimbo=room.mode!=="gungame" && isAkimboWeapon(weapon.id,cadenceAtts?.grip);
      const acceptedHand = authorizedAkimboHand(akimbo,msg.akimboHand);
      if(acceptedHand){
        const last=room.akimboLastHandShot.get(p.id+":"+weapon.id);
        if(!akimboHandReady(1,last?.[acceptedHand]??-Infinity,now,cadenceEff.fireRate,.8))return;
      }
      // Old/stale clients can send a hand without server-verified Akimbo (or
      // omit one while the server still has it equipped). In that case allow
      // ordinary firing at the global weapon cooldown rather than dropping
      // every shot. Only a validated hand gets independent dual clocks.
      const fanHammerShot=msg.fanHammerShot===true && room.mode!=="gungame" && isFanHammer(weapon.id,cadenceAtts?.grip);
      const interval=weaponFireIntervalMs(
        fanHammerShot?FAN_HAMMER_FIRE_RATE:quiver ? weapon.stats.fireRate * 3.5 : cadenceEff.fireRate,.1);
      if(weapon.category==="melee" &&
        !weaponShotReady(now,room.quickMeleeAt.get(p.id)??0,interval)) return;
      const burstSize = weapon.stats.burst ?? 1;
      if (burstSize > 1) {
        const burstCadenceMs = burstShotIntervalMs(cadenceEff.fireRate, weapon.category, cadenceHyperburst);
        const previous = room.burstState.get(p.id);
        if (previous?.weaponId === weapon.id && previous.shotsRemaining > 0 && now <= previous.until) {
          // Accept modest network jitter, but enforce the shared weapon-specific
          // burst cadence; client and server must not disagree on fast bursts.
          if (now < previous.nextAt) return;
          previous.shotsRemaining--;
          previous.nextAt = now + burstCadenceMs * 0.85;
          if (previous.shotsRemaining === 0) previous.until = now + interval * 0.9;
        } else {
          // Begin a new burst only after the previous burst's cooldown.
          if (previous?.weaponId === weapon.id && now < previous.until) return;
          room.burstState.set(p.id, {
            weaponId: weapon.id, shotsRemaining: burstSize - 1,
            nextAt: now + burstCadenceMs * 0.85,
            until: now + 1500, // abandoned bursts expire; never remain infinite
          });
        }
      } else if (!acceptedHand &&
        // Standard bolts are authoritatively paced by their reload, so
        // reclaiming one should not hit a second hidden fire-rate throttle.
        !(weapon.special?.kind === "bolt" && crossbowReloadControlsCadence(cadenceEff.magSize)) &&
        !weaponShotReady(now,p.lastShotAt,interval,weapon.category === "melee" ? 1 : .8)) return;
      if (shieldBlocksFire(p.weaponId,!!p.riotShieldRaised,p.riotShieldHp??RIOT_SHIELD_HP)) return;
      // A deployed Chrono Anchor is recalled without spending a second charge.
      if(weapon.wonder?.kind==="chrono"){
        const anchor=room.chronoAnchors.get(p.id);
        if(anchor&&anchor.expiresAt>now){
          if(room.loadouts.get(p.id)?.wonderModuleId==="residual_beacon"){
            const origin:Vec3=[...anchor.pos] as Vec3;
            const ids=allCombatantsWithEscort(room).filter(e=>e.alive&&e.id!==p.id&&
              (isFreeForAllMode(room.mode)||e.team!==p.team)&&
              Math.hypot(e.pos[0]-origin[0],e.pos[2]-origin[2])<12&&
              hasLineOfSight(room,origin,[e.pos[0],e.pos[1]+1,e.pos[2]])).map(e=>e.id);
            io.to(p.id).emit("message",{t:"harbingerScan",ids,durationMs:2200} as S2C);
          }
          p.pos=clampToArena(room,anchor.pos);room.actorIndex?.update(p);
          room.chronoAnchors.delete(p.id);
          io.to(room.id).emit("message",{t:"chronoRecall",playerId:p.id,pos:p.pos} as S2C);
          return;
        }
      }
      if(weapon.wonder?.kind==="mech"){
        const location=juggernautDropPoint(p.pos,p.yaw,room.map.cover,room.map.size);
        if(!location||room.playerMechs.has(p.id)||[...room.mechDrops.values()].some(d=>d.ownerId===p.id&&d.expiresAt>now)){
          io.to(p.id).emit("message",{t:"turretRejected",reason:"Juggernaut requires a clear outdoor drop area and no active suit"} as S2C);
          return;
        }
      }
      const mod=weapon.wonder?wonderModuleEffects(weapon.id,room.loadouts.get(p.id)?.wonderModuleId):wonderModuleEffects("","");
      if (usesWonderCharges(weapon) && weapon.wonder) {
        const key = p.id + ":" + weapon.id;
        const state = room.wonderCharges.get(key) ?? drainedWonderCharges(weapon.wonder,now);
        room.wonderCharges.set(key,state);
        if(weapon.wonder.kind==="flame"){
          const paid=spendHellfireFuelOnShot(state,{...weapon.wonder,rechargeMs:weapon.wonder.rechargeMs*mod.rechargeMul},now,
            room.hellfireUntil.get(p.id)??0,HELLFIRE_FUEL_STEP_MS);
          if(!paid)return;
          room.wonderCharges.set(key,paid.state);
          room.hellfireUntil.set(p.id,paid.paidThrough);
        }else{
          const tunedRules={...weapon.wonder,rechargeMs:weapon.wonder.rechargeMs*mod.rechargeMul};
          const next=spendWonderCharge(state,tunedRules,now);
          if(!next)return;
          room.wonderCharges.set(key,next);
        }
      }
      const heatAtts = room.mode === "gungame"
        ? room.gungameAttachments[weapon.id]
        : (equippedLoadout?.secondaryWeaponId === p.weaponId
          ? equippedLoadout.secondaryAttachments : equippedLoadout?.attachments);
      const heat = effectiveHeatConfig(weapon, heatAtts ?? {sight:null,barrel:null,grip:null,magazine:null});
      const heatIsConversion = heat!==null && weapon.special?.kind!=="heat";
      const precisionChargeActive=weapon.id==="rifle_electron"&&heatAtts?.grip==="grip_precision_charge"&&room.adsStartedAt.has(p.id);
      const precisionHeldMs=precisionChargeActive?Math.max(0,now-(room.adsStartedAt.get(p.id)??now)):0;
      // Charge and heat are the same number: the held sight lifts this gauge and
      // the shot is worth whatever the gauge reads when it leaves.
      const heatBefore = heat ? peekHeat(room, p.id, heat, now) : null;
      const precisionHeat = precisionChargeActive&&heat ? precisionChargeHeatForHold(precisionHeldMs, heatBefore!.heat) : 0;
      const precisionMaxCharge=precisionChargeActive&&heat!==null&&!heatBefore!.locked&&precisionChargeConsumesLockout(precisionHeat);
      // A maximum-charge shot must cool before the emitter can fire again.
      const precisionLockUntil=room.precisionChargeLockedUntil.get(p.id)??0;
      if(precisionMaxCharge&&precisionLockUntil>now)return;
      const precisionMultiplier=precisionChargeActive?precisionChargeMultiplier(precisionHeat):1;
      const precisionShotHeat=precisionChargeActive&&!precisionMaxCharge?PRECISION_CHARGE_SHOT_HEAT:0;
      if (heat && !allowHeatShot(room, p.id, heat, now, precisionShotHeat, heatIsConversion, precisionChargeActive?precisionHeat:0)) return;
      if(precisionMaxCharge){
        // The lethal shot dumps the rest of the gauge: overheated, then a vent.
        const spent = room.specialHeat.get(p.id);
        room.specialHeat.set(p.id, { ...(spent ?? { ...freshHeat(), updatedAt: now, ventUntil: 0 }),
          heat: heat!.overheatAt, locked: true, updatedAt: now, ventUntil: 0 });
        room.precisionChargeLockedUntil.set(p.id,now+PRECISION_CHARGE_LOCKOUT_MS);
      }
      if(isThrowingKnife(weapon.id)){
        // Don't enter the infinite-ammo melee arc or the firearm reload path.
        throwKnifeFrom(room,p,msg.origin,msg.dir,now,room.mode==="gungame"?"default":msg.skinId);
        return;
      }
      // The nock window is measured from the receipt of the previous bolt, so a
      // client that fires the frame its own reload completes lands a few ms
      // early. Without the same latency grace the ordinary reload path uses,
      // those fully-reloaded bolts were dropped in silence.
      if (weapon.special?.kind === "bolt" &&
        now < (room.boltReadyAt.get(p.id) ?? 0) - DEFAULT_RELOAD_GRACE_MS) return;
      if(heavy && (room.boltCharges.get(p.id)??2)<=0) return;
      if (weapon.special?.kind === "bolt") {
        const charges = room.boltCharges.get(p.id) ?? (heavy?2:0);
        if(heavy){
          room.boltCharges.set(p.id,charges-1);
          room.boltReadyAt.set(p.id,now+Math.max(interval,200));
        }else if(quiver){
          // No retrieval window and no collectible bolt drops.
          room.boltReadyAt.set(p.id,now+interval*.85);
        }else if(crossbowMag==="mag_extended"){
          // Two bolts can be fired before reloading. Unlike the single-bolt
          // chamber, the fire-rate interval still controls its follow-up shot.
          room.boltReadyAt.set(p.id,now+interval);
        }else{
          // The single-bolt chamber is armed by its reload message (which also
          // spent any reclaimed bolt). Firing spends that nock, so the next
          // bolt needs a fresh reload — the same rule the client's chamber
          // follows. Re-arming here with a full nock would reject the bolt the
          // client had already fired.
          room.boltReadyAt.set(p.id,now+playerReloadWindowMs({
            reloadSeconds:cadenceEff.reloadTime,
            quickReloadSeconds:weapon.special.quickReloadSeconds,
            bolt:true,boltCharges:0,
            modifiers:{
              frontier:room.mode==="frontier",
              perkMultiplier:reloadDurationMultiplier(cadenceLoadout?.perkId),
              survivalMultiplier:room.mode === "survival" ? survivalReloadMultiplier(
                room.survivalRanks.get(p.id) ?? {}, now - (room.survivalLastKillAt.get(p.id) ?? -Infinity)
              ) : 1,
            },
          }).ms);
        }
      }
      if(acceptedHand){
        const key=p.id+":"+weapon.id;
        const last=room.akimboLastHandShot.get(key)??{left:-Infinity,right:-Infinity};
        last[acceptedHand]=now;
        room.akimboLastHandShot.set(key,last);
      }
      if(room.mode==="frontier"){
        room.frontierAmmoRemaining??=new Map();
        const mag=weapon.stats.magSize;
        const remaining=room.frontierAmmoRemaining.get(p.id)??(mag+frontierReserveAmmo(mag*3));
        if(remaining<=0)return;
        room.frontierAmmoRemaining.set(p.id,remaining-1);
      }
      p.lastShotAt = now;
      clearSpawnProtection(room, p); // accepted shot immediately removes visual shield + immunity
      const loadout = room.loadouts.get(p.id);
      // Pick the correct attachment map for the player's CURRENT slot — the
      // server validates shots against the same effective stats the client sees.
      // p.weaponId tells us which slot is active (primary / secondary / melee).
      let attsForShot: Record<string, string | null> | undefined = loadout?.attachments as Record<string, string | null> | undefined;
      if (loadout) {
        if (p.weaponId === loadout.secondaryWeaponId && loadout.secondaryAttachments) {
          attsForShot = loadout.secondaryAttachments as Record<string, string | null>;
        } else if (p.weaponId === loadout.meleeWeaponId && loadout.meleeAttachments) {
          attsForShot = loadout.meleeAttachments as Record<string, string | null>;
        }
      }
      if (room.mode === "gungame") {
        // The tier weapon carries the match's shared kit (identical for every
        // player), so Gun Game exercises attachments instead of bare guns.
        attsForShot = room.gungameAttachments[weapon.id] ??
          { sight: null, barrel: null, grip: null, magazine: null };
      }
      const baseEff = loadout && attsForShot ? computeEffectiveStats(weapon, attsForShot as Record<AttachmentSlot, string | null>) : weapon.stats;

      const eff={...baseEff,damage:baseEff.damage*mod.damageMul,range:baseEff.range*mod.rangeMul};
      if(weapon.category!=="melee" && weapon.wonder?.kind!=="flame" && weapon.wonder?.kind!=="turret")
        publishBotNoise(room,{sourceId:p.id,pos:p.pos,at:now,kind:"gunshot",
          suppressed:attsForShot?.barrel==="barrel_suppressor"});
      // Multiplayer humans transmit an UNMODIFIED camera aim ray. The server
      // alone computes the shot's inaccuracy from trusted weapon/loadout,
      // observed movement, ADS state and authoritative burst history.
      // No second automatic bloom roll or taser jitter is stacked afterward.
      let shotDir:Vec3=normalize(msg.dir);
      const suppressionAttachment=weapon.category==="lmg"&&attsForShot?.grip==="grip_suppression";
      const tasered=isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(p.id)??0,now);
      const human=room.players.has(p.id);
      const multiPelletShotgun=weapon.category==="shotgun"&&!weapon.wonder&&(eff.pellets??1)>1;
      const nonBallisticWonder=weapon.wonder &&
        ["chrono","decoy","mech","drone","turret","seismic"].includes(weapon.wonder.kind);
      if(human && weapon.category!=="melee" && !multiPelletShotgun && !nonBallisticWonder){
        const previous=room.autoBloom.get(p.id);
        const elapsed=previous?.weaponId===weapon.id?Math.max(0,now-previous.at):Infinity;
        // Client bloom decays by 0.52/s between shots; the same recovery
        // precedes the next shot's bloom accumulation on the server.
        const bloom=previous?.weaponId===weapon.id
          ? Math.max(0,previous.value-elapsed*.00052) : 0;
        const posture=room.shotPosture.get(p.id);
        const aiming=!tasered&&!room.sprintState.get(p.id)&&room.adsStartedAt.has(p.id)&&
          msg.aiming!==false&&!akimbo;
        const steadyAds=aiming&&now-(room.adsStartedAt.get(p.id)??now)>=250&&
          !posture?.movingFast&&!posture?.airborne;
        const motion=firingMotionFactor({
          sprinting:!!room.sprintState.get(p.id), airborne:!!posture?.airborne,
          movingFast:!!posture?.movingFast, firing:true, aiming,bloom,tasered,
        });
        const postSprint=aiming?1:sprintRecoverySpreadMultiplier(now,
          room.sprintLastAt.get(p.id)??0,attsForShot?.grip);
        const spread=shotSpread(eff,weapon.category,aiming,motion,bloom,steadyAds)*
          (tasered?TASER_HIPFIRE_SPREAD_MULTIPLIER:1)*postSprint*(fanHammerShot?FAN_HAMMER_SPREAD_MULTIPLIER:1)*((room.suppressionUntil.get(p.id)??0)>now?1.28:1);
        shotDir=spreadShotDirection(shotDir,spread);
        const nextBloom=eff.auto?automaticBloom(bloom,eff.fireRate,elapsed):
          Math.min(.28,bloom+shotBloomIncrease(eff.fireRate)*.32);
        room.autoBloom.set(p.id,{weaponId:weapon.id,value:nextBloom,at:now});
      }
      if(suppressionAttachment)applyLmgSuppression(room,p,msg.origin,shotDir,eff.range,now);
      // Preserve the struck cover for remote tracers even if it breaks before
      // shotFx is broadcast; attached ammo may also alter cover penetration.
      const shotCoverStop=traceCoverPenetration(coverForRay(room,msg.origin,shotDir,maxWeaponHitRange(eff.range,eff)),msg.origin,shotDir,
        maxWeaponHitRange(eff.range,eff),eff.coverPenetration??0,weapon.wonder?.kind==="rail").blockedAt;
      // Bullets can destroy enemy recon drones, but never through solid cover.
      if(weapon.category!=="melee"&&!weapon.wonder){
        const maxDist=Math.min(maxWeaponHitRange(eff.range,eff),shotCoverStop??Infinity);
        const hits=[...room.harbingerDrones.values()].filter(d=>d.ownerId!==p.id&&
          (isFreeForAllMode(room.mode)||d.ownerTeam!==p.team))
          .map(d=>({drone:d,t:harbingerRayHit(msg.origin,shotDir,d.pos,maxDist)}))
          .filter(h=>h.t!==null).sort((a,b)=>(a.t??0)-(b.t??0));
        if(hits.length){
          const d=hits[0].drone;
          d.hp-=Math.max(1,eff.damage);
          io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,
            weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
          if(d.hp<=0){room.harbingerDrones.delete(d.id);io.to(room.id).emit("message",{t:"harbingerRemoved",id:d.id} as S2C);}
          return;
        }
      }
      if(weapon.category==="melee"&&weapon.wonder?.kind!=="seismic"){
        applyMeleeStrike(room,p,weapon.id,now);
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:msg.dir,
          weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
        return;
      }
      const boltImpact = weapon.special?.kind === "bolt" ? serverBoltLanding(room, p.id, msg.origin, shotDir, eff.range) : null;
      // Backwards compatible with older clients that still use the generic
      // shot packet to deploy their Wonder Weapon.
      if (weapon.wonder?.kind === "turret") {
        placePlayerTurret(room, p, p.id, now);
        return;
      }

      if(weapon.wonder?.kind==="drone"){
        for(const [id,old] of room.harbingerDrones)if(old.ownerId===p.id){
          room.harbingerDrones.delete(id);
          io.to(room.id).emit("message",{t:"harbingerRemoved",id} as S2C);
        }
        const hit=closestCoverHit(coverForRay(room,msg.origin,shotDir,14),msg.origin,shotDir,14,rayBox);
        const pos=harbingerPlacement(msg.origin,shotDir,hit?.distance??14,room.map.size);
        const id=genId("harbinger"),tune=harbingerTuning(loadout?.wonderModuleId);
        const data={id,ownerId:p.id,ownerTeam:p.team,pos,
          expiresAt:now+tune.durationMs,hp:tune.health,moduleId:loadout?.wonderModuleId??""};
        room.harbingerDrones.set(id,{...data,nextShotAt:now+750,nextScanAt:now});
        io.to(room.id).emit("message",{t:"harbingerPlaced",...data} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="chrono"){
        const anchor={pos:[...p.pos] as Vec3,expiresAt:now+CHRONO_ANCHOR_MS*mod.durationMul};
        room.chronoAnchors.set(p.id,anchor);
        io.to(room.id).emit("message",{t:"chronoAnchor",playerId:p.id,pos:anchor.pos,expiresAt:anchor.expiresAt} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="decoy"){
        const count=mod.targets===2?2:1;
        for(let n=0;n<count;n++){
          const id=genId("phantom");
          const desired=phantomSpawnPosition(p.pos,p.yaw,n===1?1.5:0);
          const pos:Vec3=botMoveBlocked(room,p.pos,desired,p.pos[1])?[...p.pos]:desired;
          const decoy={id,ownerId:p.id,pos,spawnPos:[...pos] as Vec3,yaw:p.yaw,createdAt:now,expiresAt:now+PHANTOM_DURATION_MS*mod.durationMul,count};
          room.phantomDecoys.set(id,decoy);
          io.to(room.id).emit("message",{t:"phantomDecoy",...decoy} as S2C);
        }
        return;
      }
      if(weapon.wonder?.kind==="mech"){
        const pos=juggernautDropPoint(p.pos,p.yaw,room.map.cover,room.map.size);
        if(!pos)return; // Already checked before taking the charge.
        const id=genId("mech"),landAt=now+JUGGERNAUT_DROP_MS,expiresAt=now+JUGGERNAUT_DROP_MS+25000;
        const drop={id,ownerId:p.id,pos,landAt,expiresAt,moduleId:loadout?.wonderModuleId??"",landed:false};
        room.mechDrops.set(id,drop);
        io.to(room.id).emit("message",{t:"mechDrop",...drop} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="seismic"){
        // Point-first ground slam. Center the radius on server-authoritative
        // player feet, not client aim/origin; hits behind the wielder too.
        const feet:Vec3=[...p.pos],radius=weapon.wonder.radius||8;
        const center:Vec3=[feet[0],feet[1]+.12,feet[2]];
        io.to(room.id).emit("message",{t:"wonderBeam",from:center,to:center,kind:"seismic"} as S2C);
        for(const target of allCombatantsWithEscort(room)){
          if(target.id===p.id||!target.alive||(!room.config.friendlyFire&&!isFreeForAllMode(room.mode)&&target.team===p.team))continue;
          if(!seismicPulseHit(feet,target.pos,radius))continue;
          if(!hasLineOfSight(room,[feet[0],feet[1]+1,feet[2]],[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
          applyDamage(room,p.id,target,eff.damage,false,weapon.id);
          if(!target.alive)continue;
          const candidate=seismicPushPosition(feet,target.pos,4.5*mod.knockbackMul);
          if(!botMoveBlocked(room,target.pos,candidate,target.pos[1])){
            target.pos=clampToArena(room,candidate);room.actorIndex?.update(target);
            io.to(room.id).emit("message",{t:"shieldBashPush",victimId:target.id,pos:target.pos} as S2C);
          }
        }
        blastMaterialCover(room,center,radius,eff.damage,weapon.id);
        return;
      }
      if(weapon.wonder?.kind==="cryo"){
        const range=eff.range,cosine=Math.cos(.20*mod.radiusMul);
        const end:Vec3=[msg.origin[0]+shotDir[0]*range,msg.origin[1]+shotDir[1]*range,msg.origin[2]+shotDir[2]*range];
        io.to(room.id).emit("message",{t:"wonderBeam",from:msg.origin,to:end,kind:"cryo"} as S2C);
        for(const target of allCombatantsWithEscort(room)){
          if(target.id===p.id||!target.alive||(!room.config.friendlyFire&&!isFreeForAllMode(room.mode)&&target.team===p.team))continue;
          const point:Vec3=[target.pos[0],target.pos[1]+1,target.pos[2]];
          if(!wonderConeHit(msg.origin,shotDir,point,range,cosine)||!hasLineOfSight(room,msg.origin,point))continue;
          applyDamage(room,p.id,target,eff.damage,false,weapon.id);
          if(!target.alive)continue;
          room.cryoSlowUntil.set(target.id,now+CRYO_SLOW_MS*mod.durationMul);
          // All players see the ice coating, not only the slowed victim.
          io.to(room.id).emit("message",{t:"wonderFrozen",victimId:target.id,durationMs:CRYO_SLOW_MS*mod.durationMul} as S2C);
          if(!target.isBot)io.to(target.id).emit("message",{t:"equipmentStatus",effect:"cryo",durationMs:CRYO_SLOW_MS*mod.durationMul} as S2C);
        }
        blastMaterialCover(room,end,2.2,eff.damage*.9,weapon.id);
        return;
      }
      if(weapon.wonder?.kind==="ricochet"){
        const bounces=mod.targets||4;
        const segments=ripperSegments(msg.origin,shotDir,room.map.cover,eff.range,bounces);
        const hitIds=new Set<string>();
        for(const segment of segments){
          const toVec:Vec3=[segment.to[0]-segment.from[0],segment.to[1]-segment.from[1],segment.to[2]-segment.from[2]];
          const distance=Math.hypot(...toVec);
          if(distance<.05)continue;
          const d:Vec3=[toVec[0]/distance,toVec[1]/distance,toVec[2]/distance];
          io.to(room.id).emit("message",{t:"wonderBeam",from:segment.from,to:segment.to,kind:"ripper"} as S2C);
          for(const target of allCombatantsWithEscort(room)){
            if(!target.alive||target.id===p.id||hitIds.has(target.id)||(!room.config.friendlyFire&&!isFreeForAllMode(room.mode)&&target.team===p.team))continue;
            const hit=rayCapsule(segment.from,d,[target.pos[0],target.pos[1]+1,target.pos[2]],PLAYER_RADIUS,PLAYER_HEIGHT);
            if(hit&&hit.t<=distance){hitIds.add(target.id);
              applyDamage(room,p.id,target,eff.damage*segment.damageScale,false,weapon.id);}
          }
        }
        return;
      }
      if(weapon.wonder?.kind==="cluster"){
        const volley:ClusterVolley={id:genId("cluster"),ownerId:p.id,ownerTeam:p.team,launchedAt:now,
          shots:clusterShots(msg.origin,shotDir,room.map.cover,room.map,loadout?.wonderModuleId)};
        room.clusterVolleys.set(volley.id,{...volley,done:new Set(),dealt:new Map()});
        io.to(room.id).emit("message",{t:"clusterVolley",volley,serverNow:now} as S2C);
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
        return;
      }
      // Each new Wonder kind is a dedicated authoritative action rather than rocket splash.
      if(weapon.wonder?.kind==="smart"){
        // One smart shot strikes every marked exposed target (up to three).
        // Cover, teams and spawn protection are checked authoritatively.
        const marks=(room.smartTags.get(p.id)??[]).filter(t=>t.expiresAt>now);
        const victims=marks.map(t=>allCombatantsWithEscort(room).find(c=>c.id===t.id))
          .filter((c):c is PlayerNet=>!!c&&c.alive&&
            (!c.spawnProtectedUntil||c.spawnProtectedUntil<=now)&&
            (room.config.friendlyFire||isFreeForAllMode(room.mode)||c.team!==p.team)&&
            Math.hypot(c.pos[0]-msg.origin[0],c.pos[2]-msg.origin[2])<=eff.range&&
            hasLineOfSight(room,msg.origin,[c.pos[0],c.pos[1]+1.05,c.pos[2]]))
          .slice(0,mod.targets||SMART_MAX_TAGS);
        if(victims.length){
          for(const victim of victims){
            io.to(room.id).emit("message",{t:"wonderBeam",from:msg.origin,
              to:[victim.pos[0],victim.pos[1]+1.05,victim.pos[2]],kind:"smart"} as S2C);
            const to:Vec3=[victim.pos[0],victim.pos[1]+1.05,victim.pos[2]];
            const path=normalize([to[0]-msg.origin[0],to[1]-msg.origin[1],to[2]-msg.origin[2]]);
            applyDamage(room,p.id,victim,eff.damage,false,weapon.id,rayRiotShield(msg.origin,path,victim)!==null);
            if(room.ended)break;
          }
        }else{
          const hit=fireRay(room,p.id,msg.origin,shotDir,weapon.id,eff.range);
          if(hit)applyDamage(room,p.id,hit.victim,damageAtRange(eff.damage,hit.t,eff.range,eff),hit.head,weapon.id,hit.shield);
        }
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,
          weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="flame"){
        const len=Math.hypot(...shotDir)||1,dir:Vec3=[shotDir[0]/len,shotDir[1]/len,shotDir[2]/len];
        for(const victim of allCombatantsWithEscort(room)){
          if(victim.id===p.id||!victim.alive||(!room.config.friendlyFire&&!isFreeForAllMode(room.mode)&&victim.team===p.team))continue;
          const target:Vec3=[victim.pos[0],victim.pos[1]+1,victim.pos[2]];
          if(wonderConeHit(msg.origin,dir,target,eff.range,Math.cos(70*Math.PI/180*mod.radiusMul))&&
              Math.abs(target[1]-msg.origin[1])<=2.3&&hasLineOfSight(room,msg.origin,target))
            applyDamage(room,p.id,victim,eff.damage,false,weapon.id);
        }
        // Flames remain airborne: no persistent ground fire or floor damage.
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="sludge"){
        const impact=serverBoltLanding(room,p.id,msg.origin,shotDir,eff.range);
        const point:Vec3=[impact[0],p.pos[1]+.12,impact[2]];
        placeWonderField(room,p,weapon.id,"sludge",point,weapon.wonder.radius,now,8500);
        for(const victim of allCombatantsWithEscort(room)){
          if(victim.id===p.id||!victim.alive||(!room.config.friendlyFire&&!isFreeForAllMode(room.mode)&&victim.team===p.team))continue;
          if(Math.hypot(victim.pos[0]-point[0],victim.pos[2]-point[2])<=weapon.wonder.radius&&
            hasLineOfSight(room,[point[0],point[1]+.5,point[2]],[victim.pos[0],victim.pos[1]+1,victim.pos[2]]))
              applyDamage(room,p.id,victim,eff.damage,false,weapon.id);
        }
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,suppressed:false} as S2C);
        return;
      }
      if(weapon.wonder?.kind==="storm"){
        // One shot, seven independent electrical pellets. Every hit starts
        // its own two-jump chain; every true miss leaves a proximity mine.
        const hits=new Map<string,number>(),chains=new Map<string,number>();
        for(const pelletDir of stormPelletDirections(shotDir)){
          const contacts=stormCandidates(room,p.id,p.team,now);
          const impact=traceStormPellet(msg.origin,pelletDir,eff.range,coverForRay(room,msg.origin,pelletDir,eff.range),contacts);
          // Lightning is only emitted by serverStormChain from the impact victim
          // to the next target, never as a bogus arc from the firing muzzle.
          if(impact.victim){
            const victim=allCombatantsWithEscort(room).find(c=>c.id===impact.victim!.id);
            if(victim?.alive){
              const count=hits.get(victim.id)??0;
              if(count<STORM_MAX_DIRECT_HITS_PER_TARGET){
                applyDamage(room,p.id,victim,STORM_DIRECT_DAMAGE,false,weapon.id);
                hits.set(victim.id,count+1);
              }
              if(!room.ended)serverStormChain(room,p.id,p.team,victim,
                STORM_DIRECT_DAMAGE,Math.max(1,Math.floor(STORM_CHAIN_JUMPS*mod.chainMul)),now,chains);
            }
          }else{
            serverPlaceStormMine(room,p.id,p.team,
              stormMinePosition(impact.point,room.map.cover),now);
          }
          if(room.ended)break;
        }
        io.to(room.id).emit("message",{t:"shotFx",origin:msg.origin,dir:shotDir,
          weaponId:weapon.id,attackerId:p.id,skinId:msg.skinId,
          suppressed:false} as S2C);
        return;
      }
      // Rocket launcher: SPLASH damage (AoE). Instead of a single hitscan ray,
      // compute the impact point (first cover or combatant hit along the ray)
      // and apply area-of-effect damage to all enemies within the splash radius.
      // Damage uses a quadratic falloff (full at center, ~10% at edge) + a direct-hit
      // bonus (within 1.5 units = full damage + 20% bonus).
      if (weapon.explosive || (usesWonderCharges(weapon) && weapon.wonder?.kind!=="rail")) {
        // Normalize the direction vector so the raycast math is stable.
        const dlen = Math.hypot(shotDir[0], shotDir[1], shotDir[2]) || 1;
        const dir: Vec3 = [shotDir[0] / dlen, shotDir[1] / dlen, shotDir[2] / dlen];
        // Compute the impact point: nearest cover box OR combatant along the ray.
        let impactT = eff.range;
        const coverImpact = closestCoverHit(coverForRay(room,msg.origin,dir,impactT), msg.origin, dir, impactT, rayBox);
        if (coverImpact) impactT = coverImpact.distance;
        for (const e of allCombatantsWithEscort(room)) {
          if (e.id === p.id || !e.alive) continue;
          if (!blastCanDamage(p.id,p.team,e.id,e.team,room.mode)) continue;
          const center: Vec3 = [e.pos[0], e.pos[1] + PLAYER_HEIGHT / 2, e.pos[2]];
          const hit = rayCapsule(msg.origin, dir, center, PLAYER_RADIUS, PLAYER_HEIGHT);
          if (hit && hit.t >= 0 && hit.t < impactT) impactT = hit.t;
        }
        // A launcher that directly hits a mine detonates it with owner credit.
        // The projectile itself still explodes at the same impact point.
        if (weapon.explosive) {
          const mineAt = shootEquipmentMine(room, msg.origin, dir, impactT);
          if (mineAt !== null) impactT = mineAt;
        }
        // A gravity projectile should bloom beside an enemy near the crosshair,
        // not keep flying to the distant back wall on a slight aim miss.
        if (weapon.wonder?.kind === "singularity") {
          const candidates = allCombatantsWithEscort(room).filter(e => e.id !== p.id && e.alive &&
            (isFreeForAllMode(room.mode) || e.team !== p.team))
            .map(e => [e.pos[0], e.pos[1] + PLAYER_HEIGHT / 2, e.pos[2]] as Vec3);
          const targetT = gravityTargetDistance(msg.origin, dir, candidates, impactT);
          if (targetT !== null) impactT = Math.min(impactT, targetT);
        }
        if (weapon.wonder?.kind !== "singularity" && coverImpact?.box.environmentId && room.environmentWalls.has(coverImpact.box.environmentId) &&
            impactT >= coverImpact.distance - 1e-5) {
          damageEnvironmentWall(room, coverImpact.box.environmentId, eff.damage);
        }
        const impact: Vec3 = weapon.wonder?.kind === "singularity"
          ? gravityImpact(msg.origin, dir, impactT)
          : [msg.origin[0] + dir[0] * impactT, msg.origin[1] + dir[1] * impactT, msg.origin[2] + dir[2] * impactT];
        if (weapon.wonder?.kind === "singularity") {
          // Resolve travel from the actual floor-safe point, not the unbounded ray distance.
          const id = genId("gravity");
          const activatesAt = now + gravityTravelMs(Math.hypot(impact[0] - msg.origin[0], impact[1] - msg.origin[1], impact[2] - msg.origin[2]));
          const radius = weapon.wonder.radius*mod.radiusMul;
          const expiresAt = activatesAt + GRAVITY_WELL_DURATION_MS*mod.durationMul;
          room.gravityWells.set(id, {
            ownerId: p.id, ownerTeam: p.team, weaponId: weapon.id, pos: impact,
            radius, damage: eff.damage, activatesAt, expiresAt,
          });
          io.to(room.id).emit("message", {
            t: "gravityWell", id, ownerId: p.id, ownerTeam: p.team,
            pos: impact, radius, activatesAt, expiresAt, serverNow:now,
          } as S2C);
        } else {
        destroyTurretsNear(room, impact, projectileSplashRadius(weapon)*mod.radiusMul);
        const splashRadius = projectileSplashRadius(weapon)*mod.radiusMul;
        // Rockets keep trajectory near misses, but blast LOS now starts
        // at the closest travelled point and cannot pass through hard cover.
        for (const e of allCombatantsWithEscort(room)) {
          if (!e.alive) continue;
          if (!blastCanDamage(p.id,p.team,e.id,e.team,room.mode)) continue;
          const cx = e.pos[0], cy = e.pos[1] + PLAYER_HEIGHT / 2, cz = e.pos[2];
          const corrosion=weapon.wonder?.kind==="corrosion";
          const contact=launcherSplashContact(msg.origin,impact,[cx,cy,cz],
            corrosion||e.id===p.id);
          const d=contact.distance;
          if(d<=splashRadius && hasLineOfSight(room,contact.visibilityOrigin,[cx,cy,cz])){
            const falloff = launcherSplashFactor(weapon.id,d,splashRadius);
            const splashDmg = corrosion ? corrosionImpactDamage(eff.damage, falloff) : eff.damage * falloff;
            applyDamage(room, p.id, e, splashDmg, false, msg.weaponId);
            if (corrosion && e.alive) {
              // The impact is deliberately weak; poison does the meaningful work.
              room.poison.set(e.id, { attackerId: p.id, weaponId: weapon.id,
                expiresAt: now + CORROSION_DURATION_MS, tickAt: now + CORROSION_TICK_MS,
                damagePerTick: corrosionTickDamage(eff.damage) });
            }
          }
        }
        blastMaterialCover(room,impact,splashRadius,eff.damage,weapon.id);
        } // Other explosives retain their immediate splash behavior.
      } else {
        // Declared before the pellet loop so the drill detonation below can read
        // the last pellet's material trace.
        let lastDrillResolved:ReturnType<typeof firePenetratingRay>|null=null;
        let lastDrillDir:Vec3=shotDir;
        const incendiary = weapon.category === "shotgun" && attsForShot?.magazine === "mag_dragons_breath";
        const pellets = eff.pellets ?? 1;
        const multiPelletShotgun = weapon.category === "shotgun" && !weapon.wonder && pellets > 1;
        const shotgunAds = !tasered && !akimbo && (human
          ? room.adsStartedAt.has(p.id) && msg.aiming !== false
          : !!(p as PlayerNet & {ai?:BotAI}).ai?.aiming);
        for (let i = 0; i < pellets; i++) {
          const dir = multiPelletShotgun
            ? shotgunPelletDirection(shotDir, {...eff,spread:eff.spread*
                (tasered?TASER_HIPFIRE_SPREAD_MULTIPLIER:1)*
                (shotgunAds?1:sprintRecoverySpreadMultiplier(now,
                  room.sprintLastAt.get(p.id)??0,attsForShot?.grip))}, shotgunAds, undefined, i)
            : pellets > 1 ? normalize(add(shotDir, randSpread(eff.spread))) : shotDir;
          // A bullet first intersects cover. Damage destructible walls instead of
          // allowing it to continue through the wall in the same pellet.
          const coverHit = closestCoverHit(coverForRay(room,msg.origin,dir,maxWeaponHitRange(eff.range, eff)), msg.origin, dir, maxWeaponHitRange(eff.range, eff), rayBox);
          const resolved=firePenetratingRay(room, p.id, msg.origin, dir, eff.range, eff, weapon.wonder?.kind==="rail");
          const hits=resolved.hits;
          // Remember the last pellet's material trace so a drill round can detonate
          // on the cover surface it punched through (not only on a body hit).
          if(attsForShot?.magazine==="mag_drillcharge"){lastDrillResolved=resolved;lastDrillDir=dir;}
          let refundedRailShot=false;
          hitMaterialCover(room,msg.origin,dir,eff,resolved.stoppedAt);
          if (coverHit?.box.environmentId && room.environmentWalls.has(coverHit.box.environmentId) &&
              hits.length === 0) {
            damageEnvironmentWall(room, coverHit.box.environmentId, eff.damage);
            // A drill round only detonates on a surface it can actually punch
            // through. Map walls are labelled by material; unlabelled or heavy
            // concrete stops the round flat with no explosion.
            if(attsForShot?.magazine==="mag_drillcharge"&&drillRoundPunches(coverHit.box)){
              lastDrillResolved={hits:[],stoppedAt:coverHit.distance};
              lastDrillDir=dir;
            }
            continue;
          }
          for (const hit of hits) {
            const baseDmg = eff.damage * precisionMultiplier * (hit.head ? weapon.stats.headshotMult : 1);
            const dmg = damageAtRange(baseDmg, hit.t, eff.range, eff) * hit.damageScale;
            const railHeadshot=weapon.wonder?.kind==="rail"&&hit.head&&!hit.shield&&
              hit.victim.alive&&(!hit.victim.spawnProtectedUntil||hit.victim.spawnProtectedUntil<=now);
            applyDamage(room, p.id, hit.victim, dmg, hit.head, msg.weaponId,hit.shield);
            if(attsForShot?.barrel==="barrel_explosive_payload" && !hit.shield){
              const blastCenter:Vec3=[hit.victim.pos[0],hit.victim.pos[1]+1.0,hit.victim.pos[2]];
              for(const target of allCombatants(room)){
                if(!target.alive||target.id===hit.victim.id||target.id===p.id||!blastCanDamage(p.id,p.team,target.id,target.team,room.mode))continue;
                if(target.spawnProtectedUntil&&target.spawnProtectedUntil>now)continue;
                const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
                const distance=blastExposureDistance(blastCenter,targetPoint,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,(from,to)=>hasLineOfSight(room,from,to));
                if(distance!==null)applyDamage(room,p.id,target,explosivePayloadSplashDamage(distance),false,msg.weaponId);
              }
              blastMaterialCover(room,blastCenter,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,EXPLOSIVE_PAYLOAD_BLAST_DAMAGE,msg.weaponId);
              // Every client draws the blast at the row of pixels the previous
              // shotFx message carried, so the explosion is visible on the body.
              io.to(room.id).emit("message",{t:"specialDetonationFx",pos:blastCenter,
                radius:EXPLOSIVE_PAYLOAD_BLAST_RADIUS,weaponId:msg.weaponId,sourceId:p.id} as S2C);
            }
            if(attsForShot?.magazine==="mag_drillcharge" && !hit.shield){
              const blastCenter:Vec3=[hit.victim.pos[0],hit.victim.pos[1]+1.0,hit.victim.pos[2]];
              for(const target of allCombatants(room)){
                if(!target.alive||target.id===hit.victim.id||target.id===p.id||!blastCanDamage(p.id,p.team,target.id,target.team,room.mode))continue;
                if(target.spawnProtectedUntil&&target.spawnProtectedUntil>now)continue;
                const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
                const distance=blastExposureDistance(blastCenter,targetPoint,DRILLCHARGE_BLAST_RADIUS,(from,to)=>hasLineOfSight(room,from,to));
                if(distance!==null)applyDamage(room,p.id,target,drillchargeSplashDamage(distance),false,msg.weaponId);
              }
              blastMaterialCover(room,blastCenter,DRILLCHARGE_BLAST_RADIUS,DRILLCHARGE_BLAST_DAMAGE,msg.weaponId);
              io.to(room.id).emit("message",{t:"specialDetonationFx",pos:blastCenter,
                radius:DRILLCHARGE_BLAST_RADIUS,weaponId:msg.weaponId,sourceId:p.id} as S2C);
            }
            if(attsForShot?.barrel==="barrel_cdp" && !hit.shield &&
              !(hit.victim.spawnProtectedUntil&&hit.victim.spawnProtectedUntil>now)){
              const progress=advanceCdpHitCount(room.cdpHits.get(p.id)??0);
              room.cdpHits.set(p.id,progress.hits);
              if(progress.pulse){
                const until=now+CDP_FLASH_MS;
                for(const target of allCombatants(room)){
                  if(!target.alive||target.id===p.id||!isFreeForAllMode(room.mode)&&target.team===p.team)continue;
                  const distance=Math.hypot(target.pos[0]-hit.victim.pos[0],target.pos[1]-hit.victim.pos[1],target.pos[2]-hit.victim.pos[2]);
                  if(distance>CDP_PULSE_RADIUS||!hasLineOfSight(room,[hit.victim.pos[0],hit.victim.pos[1]+1.1,hit.victim.pos[2]],[target.pos[0],target.pos[1]+1.1,target.pos[2]]))continue;
                  const visualMs=CDP_FLASH_MS;
                  if(target.isBot)room.equipmentFlashUntil.set(target.id,Math.max(room.equipmentFlashUntil.get(target.id)??0,until));
                  io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"flash",victimId:target.id,durationMs:visualMs} as S2C);
                  if(!target.isBot)io.to(target.id).emit("message",{t:"equipmentStatus",effect:"flash",durationMs:visualMs,visualDurationMs:visualMs} as S2C);
                }
              }
            }
            if(weapon.special?.kind==="arc" && attsForShot?.grip==="grip_feedback_loop" && !hit.shield &&
              hit.victim.alive && !(hit.victim.spawnProtectedUntil&&hit.victim.spawnProtectedUntil>now)){
              const until=now+FEEDBACK_LOOP_TASER_MS;
              room.equipmentAdsBlockedUntil.set(hit.victim.id,Math.max(room.equipmentAdsBlockedUntil.get(hit.victim.id)??0,until));
              room.adsStartedAt.delete(hit.victim.id);
              if(hit.victim.isBot){const ai=room.bots.get(hit.victim.id)?.ai;if(ai)ai.aiming=false;}
              io.to(room.id).emit("message",{t:"arcFx",from:[hit.victim.pos[0],hit.victim.pos[1]+1.1,hit.victim.pos[2]],to:msg.origin} as S2C);
              io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"taser",victimId:hit.victim.id,durationMs:FEEDBACK_LOOP_TASER_MS} as S2C);
              if(!hit.victim.isBot)io.to(hit.victim.id).emit("message",{t:"equipmentStatus",effect:"taser",durationMs:FEEDBACK_LOOP_TASER_MS} as S2C);
            }
            if(railHeadshot&&!refundedRailShot){
              const key=p.id+":"+weapon.id,state=room.wonderCharges.get(key);
              if(state){
                room.wonderCharges.set(key,refundWonderCharge(state,weapon.wonder!,now));
                refundedRailShot=true;
              }
            }
            const shielded=!!hit.shield ||
              !!(hit.victim.spawnProtectedUntil && hit.victim.spawnProtectedUntil>now);
            const burn=dragonBreathIgnition(now,incendiary,hit.victim.alive,shielded);
            const flareUntil=dragonBreathVisualUntil(now,incendiary,shielded,hit.victim.alive);
            if(flareUntil!==null){
              // Ignite living victims only. De-duplicate pellet events and
              // replicate the ongoing flames in authoritative snapshots.
              const previousUntil=room.burning.get(hit.victim.id)??0;
              room.burning.set(hit.victim.id,Math.max(previousUntil,flareUntil));
              if(previousUntil<=now)io.to(room.id).emit("message",{
                t:"burnFx",victimId:hit.victim.id,durationMs:flareUntil-now,
              } as S2C);
            }
            if(burn){
              // Actual burning damage remains server-authoritative. Lethal
              // impacts receive neither burning status nor a cosmetic flare.
              room.poison.set(hit.victim.id,{...burn,
                attackerId:p.id,weaponId:msg.weaponId});
            }
            // The Feedback Loop grip replaces the chain with a taser on the same
            // victim: "No chaining to other players". Every other arc grip still
            // hands the discharge on to nearby enemies.
            if (!hit.shield && weapon.special?.kind === "arc" && !room.ended &&
              arcChainsEnabled(attsForShot?.grip)) applyArcChains(room, p, hit.victim, eff.damage, weapon.special);
            if (!hit.shield && weapon.special?.kind === "bolt" && !room.ended && attsForShot?.barrel === "barrel_poison" && hit.victim.alive) {
              room.poison.set(hit.victim.id, { attackerId: p.id, weaponId: msg.weaponId, expiresAt: now + 4000, tickAt: now + 500 });
            }
            if (room.ended) break;
          }
        }
        if(attsForShot?.magazine==="mag_drillcharge" && lastDrillResolved && lastDrillResolved.hits.length===0 &&
           lastDrillResolved.stoppedAt<maxWeaponHitRange(eff.range,eff)){
          const resolved=lastDrillResolved;
          const shotDir=lastDrillDir;
          // A drill round detonates where it spent its energy *through* thin cover
          // (glass, thin wood, light cover). The old rule only fired on a body hit,
          // so shooting a wall in the Armory never produced the explosion.
          const detonation:[number,number,number]=[
            msg.origin[0]+shotDir[0]*Math.max(.05,resolved.stoppedAt-.06),
            msg.origin[1]+shotDir[1]*Math.max(.05,resolved.stoppedAt-.06),
            msg.origin[2]+shotDir[2]*Math.max(.05,resolved.stoppedAt-.06)];
          for(const target of allCombatants(room)){
            if(!target.alive||target.id===p.id||!blastCanDamage(p.id,p.team,target.id,target.team,room.mode))continue;
            if(target.spawnProtectedUntil&&target.spawnProtectedUntil>now)continue;
            const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
            const distance=blastExposureDistance(detonation,targetPoint,DRILLCHARGE_BLAST_RADIUS,(from,to)=>hasLineOfSight(room,from,to));
            if(distance!==null)applyDamage(room,p.id,target,drillchargeSplashDamage(distance),false,msg.weaponId);
          }
          blastMaterialCover(room,detonation,DRILLCHARGE_BLAST_RADIUS,DRILLCHARGE_BLAST_DAMAGE,msg.weaponId);
          io.to(room.id).emit("message",{t:"specialDetonationFx",pos:detonation,radius:DRILLCHARGE_BLAST_RADIUS,
            weaponId:msg.weaponId,sourceId:p.id} as S2C);
        }
      }
      if (weapon.special?.kind === "bolt" && !quiver) {
        const pos = boltImpact!;
        const id = genId("bolt");
        const expiresAt = now + weapon.special.lifetimeMs;
        room.droppedBolts.set(id, { id, ownerId: p.id, pos, expiresAt });
        io.to(room.id).emit("message", { t: "boltDrop", id, ownerId: p.id, pos, expiresAt } as S2C);
      }
      // Each separately accepted hand sends one effect. Same-frame shots
      // result in two messages, not one doubled or delayed shot.
      io.to(room.id).emit("message", { t: "shotFx", origin: msg.origin, dir: shotDir, weaponId: msg.weaponId, attackerId: p.id, skinId: room.mode === "gungame" ? "default" : msg.skinId, suppressed: attsForShot?.barrel === "barrel_suppressor", coverPower:eff.coverPenetration,traceStop:Number.isFinite(shotCoverStop)?shotCoverStop:undefined } as S2C);
      broadcastRadarPing(room, p, attsForShot?.barrel === "barrel_suppressor");
      return;
    
}

function updateBotAI(room: Room, bot: PlayerNet & { ai: BotAI; loadout: LoadoutWire }, now: number) {
  const ai = bot.ai;
  // Any health drop since the last tick means the bot is under fire; it
  // feeds human-like dodge reactions (e.g. a break-gait combat hop).
  const healthBefore = ai.lastKnownHealth ?? bot.health;
  if (bot.health < healthBefore) ai.lastHurtAt = now;
  ai.lastKnownHealth = bot.health;
  const perk=bot.loadout.perkId;
  if(ai.wonderEquippedUntil && now>=ai.wonderEquippedUntil){
    ai.wonderEquippedUntil=0;bot.riotShieldRaised=false;
    if(!room.orbitalHolders.has(bot.id)&&!ai.boss)
      bot.weaponId=ai.wonderReturnWeaponId??bot.loadout.weaponId;
  }
  // Well Prepared: two primaries with independent magazines, swapped when dry.
  if(perk==="well_prepared" && bot.loadout.secondaryWeaponId &&
     !room.orbitalHolders.has(bot.id) && !ai.wonderEquippedUntil &&
     now>=(ai.nextWeaponSwitchAt??0) && ai.ammoInMag<=1 &&
     (ai.secondaryAmmoInMag??0)>0){
    const next=bot.weaponId===bot.loadout.weaponId?bot.loadout.secondaryWeaponId:bot.loadout.weaponId;
    const oldAmmo=ai.ammoInMag;
    ai.ammoInMag=ai.secondaryAmmoInMag??botMagazineCapacity(next,
      botActiveAttachments(bot.loadout.weaponId,next,bot.loadout.attachments,
        bot.loadout.secondaryWeaponId,bot.loadout.secondaryAttachments));
    ai.secondaryAmmoInMag=oldAmmo;
    bot.weaponId=next;ai.nextWeaponSwitchAt=now+1800;ai.nextShotAt=now+450;
    ai.reloadingUntil=0;
  }
  // Scavenge a nearby full kit once the bot has exhausted both firearms.
  if(room.mode==="frontier" && weaponById(bot.weaponId).category==="melee" &&
     (ai.secondaryAmmoInMag??0)<=0 && !room.orbitalHolders.has(bot.id)){
    const nearby=[...room.droppedWeapons.values()].map(drop=>({drop,
      distance:Math.hypot(bot.pos[0]-drop.pos[0],bot.pos[2]-drop.pos[2])}))
      .filter(item=>item.distance<=2.25 && Date.now()<item.drop.expiresAt)
      .sort((a,b)=>a.distance-b.distance)[0]?.drop;
    if(nearby){
      const kit=cloneFrontierLoadout(nearby.loadout);
      const primaryId=kit.emptyPrimary?(kit.secondaryWeaponId??"pistol_side"):kit.weaponId;
      const secondaryId=kit.secondaryWeaponId??"pistol_side";
      const primaryAtt=kit.emptyPrimary?kit.secondaryAttachments:kit.attachments;
      const secondaryAtt=kit.emptyPrimary?kit.attachments:kit.secondaryAttachments;
      bot.loadout=kit;room.loadouts.set(bot.id,kit);
      ai.ammoInMag=botMagazineCapacity(primaryId,primaryAtt??emptyBotAttachments());
      ai.secondaryAmmoInMag=kit.emptyPrimary?0:botMagazineCapacity(secondaryId,secondaryAtt??emptyBotAttachments());
      bot.weaponId=primaryId;bot.weaponSkinId=kit.emptyPrimary?(kit.secondaryWeaponSkinId??"default"):kit.weaponSkinId;
      ai.frontierAmmoRemaining=ai.ammoInMag+ai.secondaryAmmoInMag+frontierReserveAmmo(Math.max(ai.ammoInMag,ai.secondaryAmmoInMag)*3);
      room.droppedWeapons.delete(nearby.id);ai.reloadingUntil=0;ai.burstShotsLeft=0;ai.nextShotAt=now+350;
    }
  }
  // Frontier bots fall back to their sidearm when their current magazine is
  // empty, then to their configured melee weapon when both firearms are dry.
  // Keep Frontier's empty-magazine fallback identical to the offline bot simulation.
  if(room.mode==="frontier" && !ai.wonderEquippedUntil && !room.orbitalHolders.has(bot.id)){
    const kit=bot.loadout;
    const melee=kit.meleeWeaponId??"knife_tactical";
    const fallback=resolveFrontierBotWeaponFallback({
      currentWeaponId:bot.weaponId,primaryWeaponId:kit.weaponId,
      secondaryWeaponId:kit.secondaryWeaponId,meleeWeaponId:melee,
      ammoInMag:ai.ammoInMag,inactiveAmmoInMag:ai.secondaryAmmoInMag,
      totalAmmoRemaining:ai.frontierAmmoRemaining,
      meleeMagazineSize:weaponById(melee).stats.magSize,now,nextSwitchAt:ai.nextWeaponSwitchAt,
    });
    if(fallback){
      bot.weaponId=fallback.weaponId;ai.ammoInMag=fallback.ammoInMag;
      ai.secondaryAmmoInMag=fallback.inactiveAmmoInMag;
      ai.nextWeaponSwitchAt=fallback.nextSwitchAt;
      ai.reloadingUntil=0;ai.burstShotsLeft=0;
    }
  }
  // Frontier crossbow bots retrieve their own recoverable bolts just as
  // human crossbow users can. Keep ownership and radius checks server-side.
  if(room.mode==="frontier"){
    const boltWeapon=weaponById("crossbow_reclaimer");
    const boltSpecial=boltWeapon.special;
    const boltIsPrimary=bot.loadout.weaponId==="crossbow_reclaimer";
    const boltIsSecondary=bot.loadout.secondaryWeaponId==="crossbow_reclaimer";
    const boltAttachments=boltIsSecondary?bot.loadout.secondaryAttachments:bot.loadout.attachments;
    const boltEquipped=boltIsPrimary||boltIsSecondary;
    const boltIsActive=bot.weaponId==="crossbow_reclaimer";
    const pickupRadius=boltSpecial?.kind==="bolt"?boltSpecial.pickupRadius:0;
    if(boltEquipped && boltAttachments?.magazine!=="mag_bolt_quiver" && pickupRadius>0){
      for(const bolt of room.droppedBolts.values()){
        if(bolt.ownerId!==bot.id || now>=bolt.expiresAt)continue;
        if(Math.hypot(bot.pos[0]-bolt.pos[0],bot.pos[2]-bolt.pos[2])>pickupRadius)continue;
        const capacity=botMagazineCapacity("crossbow_reclaimer",boltAttachments);
        if(boltIsActive)ai.ammoInMag=Math.min(capacity,ai.ammoInMag+1);
        else ai.secondaryAmmoInMag=Math.min(capacity,(ai.secondaryAmmoInMag??0)+1);
        room.droppedBolts.delete(bolt.id);
        io.to(room.id).emit("message",{t:"boltRemoved",id:bolt.id} as S2C);
        break;
      }
    }
  }
  const flashBlinded=(room.equipmentFlashUntil.get(bot.id)??0)>now;
  if(flashBlinded){ai.targetId=null;ai.lastSighting=null;ai.lastAlert=null;}
  else hearBotNoise(room,bot,now);
  const floodAge=room.map.id==="floodgate"&&room.floodgateBreachAt!==null
    ?room.environmentTime-room.floodgateBreachAt:null;
  if (ai.boss) {
    if (now >= ai.boss.nextPhaseAt) {
      ai.boss.phase=(ai.boss.phase+1)%3;
      bot.weaponId=["lmg_hv","shotgun_auto","rifle_heavy"][ai.boss.phase];
      bot.loadout.weaponId=bot.weaponId;
      ai.ammoInMag=weaponById(bot.weaponId).stats.magSize;
      ai.burstEndsAt=0;
      ai.burstShotsLeft=0;
      ai.boss.nextPhaseAt=now+5500;
    }
    // Shockwave: periodic boss skill separate from gunfire. Nearby operatives
    // take a capped hit, so cover, distance and mobility still matter.
    if (now >= ai.boss.nextSkillAt) {
      ai.boss.nextSkillAt=now+12500;
      for (const p of room.players.values()) {
        if (!p.alive) continue;
        const d=Math.hypot(p.pos[0]-bot.pos[0],p.pos[2]-bot.pos[2]);
        if (d < 11) applyDamage(room,bot.id,p,Math.round(28*(1-d/15)),false,bot.weaponId);
      }
    }
  }
  const weapon = weaponById(bot.weaponId);
  if(isThrowingKnife(bot.weaponId)){
    const state=tickThrowingKnives(room.throwingKnives.get(bot.id)??fullThrowingKnives(),now,room.mode==="gungame");
    room.throwingKnives.set(bot.id,state);
    bot.ai.ammoInMag=state.charges;
  }
  const activeAttachments=botActiveAttachments(bot.loadout.weaponId,bot.weaponId,
    bot.loadout.attachments,bot.loadout.secondaryWeaponId,bot.loadout.secondaryAttachments);
  const eff = computeEffectiveStats(weapon,activeAttachments);
  bot.pos = clampToArena(room, collideBots(room, bot.pos, bot.pos[1]));
  const rival = flashBlinded?null:nearestEnemy(room,bot);
  const hostiles=[...room.turrets.entries()].filter(([,t])=>
    t.ownerId!==bot.id && turretCanAttack(room.mode,bot.team,t.ownerTeam,false) &&
    Math.hypot(bot.pos[0]-t.pos[0],bot.pos[2]-t.pos[2])<25 &&
    hasLineOfSight(room,[bot.pos[0],bot.pos[1]+1.45,bot.pos[2]],[t.pos[0],t.pos[1]+TURRET_MUZZLE_HEIGHT,t.pos[2]]))
    .sort((a,b)=>Math.hypot(a[1].pos[0]-bot.pos[0],a[1].pos[2]-bot.pos[2])-
      Math.hypot(b[1].pos[0]-bot.pos[0],b[1].pos[2]-bot.pos[2]));
  if(!flashBlinded && hostiles.length && (!rival || Math.hypot(rival.pos[0]-bot.pos[0],rival.pos[2]-bot.pos[2])>17) &&
    now>=ai.nextShotAt && now>ai.reloadingUntil && ai.ammoInMag>0) {
    const [id,t]=hostiles[0],origin:Vec3=[bot.pos[0],bot.pos[1]+1.45,bot.pos[2]];
    const diff:Vec3=[t.pos[0]-origin[0],t.pos[1]+TURRET_MUZZLE_HEIGHT-origin[1],t.pos[2]-origin[2]];
    const len=Math.hypot(...diff)||1;
    t.hp-=Math.max(5,eff.damage*.55);
    ai.ammoInMag--;ai.lastFiredAt=now;ai.nextShotAt=now+weaponFireIntervalMs(eff.fireRate,.5);
    io.to(room.id).emit("message",{t:"shotFx",origin,dir:[diff[0]/len,diff[1]/len,diff[2]/len],
      weaponId:bot.weaponId,attackerId:bot.id,skinId:bot.weaponSkinId,suppressed:false} as S2C);
    if(t.hp<=0){room.turrets.delete(id);io.to(room.id).emit("message",{t:"turretRemoved",id} as S2C);}
  }

  // Bots can disable hostile drones when no nearby opponent is available.
  const scout=[...room.harbingerDrones.values()].filter(d=>d.ownerId!==bot.id&&
    (isFreeForAllMode(room.mode)||d.ownerTeam!==bot.team)&&
    Math.hypot(bot.pos[0]-d.pos[0],bot.pos[2]-d.pos[2])<22&&
    hasLineOfSight(room,[bot.pos[0],bot.pos[1]+1.4,bot.pos[2]],d.pos))
    .sort((a,b)=>Math.hypot(bot.pos[0]-a.pos[0],bot.pos[2]-a.pos[2])-
      Math.hypot(bot.pos[0]-b.pos[0],bot.pos[2]-b.pos[2]))[0];
  if(!flashBlinded&&scout&&(!rival||Math.hypot(rival.pos[0]-bot.pos[0],rival.pos[2]-bot.pos[2])>17)&&
    now>=ai.nextShotAt&&now>ai.reloadingUntil&&ai.ammoInMag>0){
    const origin:Vec3=[bot.pos[0],bot.pos[1]+1.45,bot.pos[2]];
    const dir=normalize([scout.pos[0]-origin[0],scout.pos[1]-origin[1],scout.pos[2]-origin[2]]);
    scout.hp-=Math.max(5,eff.damage*.55);ai.ammoInMag--;ai.lastFiredAt=now;
    ai.nextShotAt=now+weaponFireIntervalMs(eff.fireRate,.5);
    io.to(room.id).emit("message",{t:"shotFx",origin,dir,weaponId:bot.weaponId,
      attackerId:bot.id,skinId:bot.weaponSkinId,suppressed:false} as S2C);
    if(scout.hp<=0){room.harbingerDrones.delete(scout.id);io.to(room.id).emit("message",{t:"harbingerRemoved",id:scout.id} as S2C);}
  }

  if (now > ai.nextDecisionAt) {
    ai.nextDecisionAt = now + botDecisionDelay(ai.difficulty, Math.random());
    const enemy = flashBlinded?null:nearestEnemy(room, bot);
    // Memory stores only a genuinely visible enemy position, never live
    // coordinates through a wall.
    if(enemy)ai.lastSighting=botRememberSighting(enemy.id,enemy.pos,now);
    const remembered=ai.lastSighting;
    const rememberedEnemy=remembered
      ? room.players.get(remembered.targetId)??room.bots.get(remembered.targetId)
      : null;
    const alert=ai.lastAlert;
    const alertSource=alert?room.players.get(alert.sourceId)??room.bots.get(alert.sourceId):null;
    const audioInvestigation=!enemy?botAlertInvestigation(alert,bot.pos,now,ai.difficulty,
      ai.archetype,!!alertSource?.alive &&
      (isFreeForAllMode(room.mode)||alertSource.team!==bot.team)):null;
    if(alert&&!audioInvestigation&&!enemy)ai.lastAlert=null;
    if(enemy)ai.lastAlert=null;
    const investigation=!enemy ? botInvestigation(remembered,bot.pos,now,
      ai.difficulty,ai.archetype,!!rememberedEnemy?.alive &&
      (isFreeForAllMode(room.mode)||rememberedEnemy.team!==bot.team),
      bot.id) : null;
    if(remembered&&!investigation&&!enemy)ai.lastSighting=null;
    // In Kill Confirmed, bots pursue nearby tags (enemy confirms or friendly
    // denials), unless an opponent poses an immediate close-range threat.
    const nearestTag = room.mode === "killconfirmed"
      ? [...room.tags.values()].filter(tag => tag.expiresAt > Date.now())
          .sort((a, b) => Math.hypot(a.pos[0] - bot.pos[0], a.pos[2] - bot.pos[2]) -
            Math.hypot(b.pos[0] - bot.pos[0], b.pos[2] - bot.pos[2]))[0]
      : undefined;
    const tagDistance = nearestTag
      ? Math.hypot(nearestTag.pos[0] - bot.pos[0], nearestTag.pos[2] - bot.pos[2]) : Infinity;
    const threatDistance = enemy
      ? Math.hypot(enemy.pos[0] - bot.pos[0], enemy.pos[2] - bot.pos[2]) : Infinity;
    const pursueTag = !!nearestTag && tagDistance < 20 && threatDistance > 12;
    const roster=[...room.bots.values()].map(b=>({
      id:b.id,team:b.team,pos:b.pos,alive:b.alive,
      carryingFlag:room.flags.red.carrierId===b.id||room.flags.blue.carrierId===b.id,
      hasReward:room.orbitalHolders.has(b.id),
    }));
    const orbitalObjective=orbitalBotShouldContest(room.map,room.orbitalCharge,
      roster.find(c=>c.id===bot.id)!,roster,threatDistance)
      ?orbitalBotDeckGoal(bot.pos,bot.team,room.map):null;
    const ctfIntent = !orbitalObjective && room.mode === "ctf" && (bot.team === "red" || bot.team === "blue") && !ctfEngageThreat(threatDistance, bot.weaponId, room.overtime)
      ? ctfBotIntent(room.flags,bot.team,bot.id,bot.pos,bot.weaponId,
          [...room.bots.values()].filter(b=>b.team===bot.team).map(b=>b.id),
          Object.fromEntries(allCombatants(room).filter(p=>p.alive).map(p=>[p.id,p.pos])),room.map,now,room.overtime)
      : null;
    const ctfObjective = ctfIntent ? ctfStairWaypoint(ctfIntent.goal,bot.pos,room.map) : null;
    ai.ctfGuarding=!!ctfIntent && ctfIntent.role.startsWith("defend");
    // Critical objectives retain priority. Defenders do not abandon their base
    // to chase memories of distant attackers.
    const ctfCritical=ctfIntent?.role==="recover"||ctfIntent?.role==="escort";
    const base=bot.team==="red"||bot.team==="blue"?ctfBase(bot.team,room.map.id):null;
    // Prefer the freshest audible threat near the flag, but retain objective priority.
    const stimulus=audioInvestigation &&
      (!investigation || (ai.lastAlert?.at??0) >= (remembered?.seenAt??0))
      ? audioInvestigation : investigation;
    const nearBase=!!stimulus&&!!base&&Math.hypot(
      stimulus.lookAt[0]-base[0],stimulus.lookAt[2]-base[2])<34;
    const investigate=stimulus&&!pursueTag&&!orbitalObjective&&!ctfCritical &&
      (!ctfIntent||!ctfIntent.role.startsWith("defend")||nearBase) ? stimulus : null;
    ai.investigationLookAt=investigate?[...investigate.lookAt] as Vec3:null;
    const prevTarget = ai.targetId;
    ai.targetId = pursueTag || orbitalObjective || investigate || ctfObjective ? null : (enemy ? enemy.id : null);
    if (pursueTag && nearestTag) ai.wanderTarget = [...nearestTag.pos] as Vec3;
    else if (orbitalObjective) ai.wanderTarget = [...orbitalObjective] as Vec3;
    else if (investigate) ai.wanderTarget = [...investigate.goal] as Vec3;
    else if (ctfObjective) ai.wanderTarget = [...ctfObjective] as Vec3;
    // Record when a NEW target is acquired so we can enforce a human-like reaction delay.
    if (ai.targetId && ai.targetId !== prevTarget) {
      ai.acquiredTargetAt = now;
    }
    if(!ai.targetId){
      if(orbitalObjective||investigate||ctfObjective||(pursueTag&&nearestTag)){
        ai.highGroundPatrol=null;
        ai.wanderTarget=[...(orbitalObjective??investigate?.goal??ctfObjective??nearestTag!.pos)] as Vec3;
      }else{
        if(ai.highGroundPatrol){
          const reached=bot.pos[1]>=ai.highGroundPatrol.roof[1]-.8;
          if(now>(ai.highGroundExpiresAt??0)||reached){
            // A perch that timed out unreached gets a long cool-off: retrying
            // the same favourite spot every decision tick is what camped bots
            // on a single structure (e.g. the Forest Warfare canopy) instead
            // of letting them explore the rest of the map.
            if(!reached)ai.highGroundCooldownUntil=now+14000;
            ai.highGroundPatrol=null;
          }
        }
        if(!ai.highGroundPatrol && ai.wantsHighGround === undefined)
          ai.wantsHighGround=Math.random()<botArchetypeHighGroundChance(ai.archetype,botTactics(ai.difficulty).highGround);
        if(!ai.highGroundPatrol&&ai.wantsHighGround&&
           now>=(ai.highGroundCooldownUntil??0)&&Math.random()<.55){
          const goal=chooseCityHighGroundGoal(bot.pos,roomHighGroundGoals(room),Math.random);
          if(goal){
            ai.highGroundPatrol=goal;ai.highGroundExpiresAt=now+20000;
            ai.routeWaypoint=null;ai.nextRouteAt=0;
          }
        }
        if(ai.highGroundPatrol)ai.wanderTarget=[...ai.highGroundPatrol.roof] as Vec3;
        else if(botPatrolDistance(bot.pos,ai.wanderTarget)<2.5)
          ai.wanderTarget=chooseBotPatrolPoint(bot.team,room.mode,bot.pos,
            room.map.spawns.red,room.map.spawns.blue,room.map.spawns.ffa,Math.random,room.map.id,
            roomHighGroundGoals(room).map(g=>g.entry));
      }
    }
    // In Operations escort stages, bots pressure the convoy whenever no player
    // is an immediate threat. The shared objective tick applies damage at cart range.
    const escort=room.operation&&room.operation.status==="active"&&
      operationById(room.operation.missionId)?.objectives[room.operation.stage]?.kind==="escort"
      ?room.operation.escortPos:undefined;
    if(escort&&room.operation&&(room.operation.escortHp??0)>0&&threatDistance>14){
      ai.targetId=null;ai.wanderTarget=[...escort] as Vec3;ai.highGroundPatrol=null;ai.investigationLookAt=null;
    }
    if (Math.random() < 0.4) ai.strafeDir = -ai.strafeDir;
  }

  const candidate = ai.targetId ? roomCombatantById(room,ai.targetId) : null;
  // Never track/fight an opponent behind cover even before the next AI
  // decision. Only refreshed visible positions can enter the memory.
  const candidateDist=candidate?Math.hypot(candidate.pos[0]-bot.pos[0],candidate.pos[2]-bot.pos[2]):Infinity;
  const target=!flashBlinded && candidate?.alive &&
    candidateDist<=Math.min(botDetectionRange(ai.difficulty,weapon.category)*botAwarenessPerkMultiplier(perk)*timeOfDayBotVisionMultiplier(room.config.timeOfDay),
      room.map.id==="whiteout_depot"?whiteoutVisibility(room.environmentTime,bot.pos):Infinity) &&
    hasLineOfSight(room,[bot.pos[0],bot.pos[1]+PLAYER_HEIGHT/2,bot.pos[2]],
      [candidate.pos[0],candidate.pos[1]+PLAYER_HEIGHT/2,candidate.pos[2]])
      ? candidate : null;
  if(target)ai.lastSighting=botRememberSighting(target.id,target.pos,now);
  else if(ai.targetId){ai.targetId=null;ai.nextDecisionAt=0;}
  // Tactical use follows actual target acquisition and ballistics; normal gun
  // aim and movement remain in the existing AI pipeline below.
  if(target && !ai.boss && room.mode!=="gungame" && room.mode!=="frontier" &&
      now >= (room.equipmentBotNextAt.get(bot.id)??Infinity)){
    const def=equipmentById(bot.loadout.equipmentId);
    const dist=Math.hypot(target.pos[0]-bot.pos[0],target.pos[2]-bot.pos[2]);
    const friendlyNearTarget=allCombatants(room).some(p=>p.alive && p.id!==bot.id &&
      room.mode!=="ffa" && p.team===bot.team &&
      Math.hypot(p.pos[0]-target.pos[0],p.pos[2]-target.pos[2])<def.radius+1);
    const friendlyDanger=(def.id==="frag"||def.id==="flashbang")&&friendlyNearTarget;
    const allowed=botTacticalCanUse({equipmentId:def.id,distance:dist,visible:true,
      targetProtected:(target.spawnProtectedUntil??0)>now,friendlyAtImpact:friendlyDanger,
      charges:room.equipmentCharges.get(bot.id)??def.charges,now,
      readyAt:room.equipmentBotNextAt.get(bot.id)??now+1,
      targetAgeMs:now-ai.acquiredTargetAt,guarding:!!ai.ctfGuarding,
      lowHealth:bot.health<=45});
    room.equipmentBotNextAt.set(bot.id,now+650);
    if(allowed){
      const plan=planBotTacticalThrow(bot.pos,target.pos,def.id,room.map.cover,room.map.id,ai.difficulty);
      const allyAtLanding=plan && room.mode!=="ffa" && (def.id==="frag"||def.id==="flashbang") &&
        allCombatants(room).some(p=>p.alive && p.id!==bot.id && p.team===bot.team &&
          Math.hypot(p.pos[0]-plan.path.impact[0],p.pos[2]-plan.path.impact[2])<def.radius+1);
      if(plan&&!allyAtLanding){
        bot.yaw=plan.yaw;bot.pitch=plan.pitch;
        if(serverUseEquipment(room,bot.id)!==null){
          room.equipmentBotNextAt.set(bot.id,now+7300+Math.random()*3200);
          ai.nextShotAt=Math.max(ai.nextShotAt,now+560);
          bot.spawnProtectedUntil=0;
        }
      }
    }
  }
  // Shell-fed shotguns and bolt-action rifles refill one round at a time.
  if (weapon.stats.reloadStyle === "incremental" &&
      ai.reloadingUntil > 0 && now >= ai.reloadingUntil && ai.ammoInMag < eff.magSize) {
    ai.ammoInMag++;
    const stepMs = incrementalReloadStepMs(weapon.stats.reloadPerRound, eff.reloadTime,
      eff.magSize, weapon.stats.reloadTime);
    ai.reloadingUntil = ai.ammoInMag >= eff.magSize || ai.targetId ? 0 : now + stepMs;
  }
  if (target && target.alive) {
    const dx = target.pos[0] - bot.pos[0];
    const dz = target.pos[2] - bot.pos[2];
    const dist = Math.hypot(dx, dz);
    const dy = (target.pos[1] + 1.5) - (bot.pos[1] + 1.5);
    const desiredYaw = Math.atan2(dx, dz);
    // Skill-scaled turn speed + slow-varying aim error (mirrors the offline engine).
    const turnLerp = botTurnLerp(ai.difficulty, ai.skill);
    if (now > ai.nextAimErrorAt) {
      ai.nextAimErrorAt = now + 350 + Math.random() * 400;
      const errMag = ((1 - ai.skill) * 0.18 + 0.02) * botAimDriftMultiplier(ai.difficulty);
      ai.aimErrorYaw = (Math.random() - 0.5) * errMag * 2;
      ai.aimErrorPitch = (Math.random() - 0.5) * errMag * 2;
    }
    bot.yaw = lerpAngle(bot.yaw, desiredYaw + ai.aimErrorYaw, turnLerp);
    bot.pitch = lerpAngle(bot.pitch, Math.atan2(dy, Math.hypot(dx, dz)) + ai.aimErrorPitch, turnLerp);

    // Spray drift accumulation/decay
    const sinceFired = now - ai.lastFiredAt;
    if (sinceFired > 200) {
      ai.sprayDriftYaw *= 0.92;
      ai.sprayDriftPitch *= 0.92;
    }

    const clearShot=hasLineOfSight(room,
      [bot.pos[0],bot.pos[1]+1.45,bot.pos[2]],
      [target.pos[0],target.pos[1]+1.45,target.pos[2]]);
    const reactionReady=now-ai.acquiredTargetAt>=botReactionDelay(ai.difficulty);
    const aimSettled=now-ai.acquiredTargetAt>=
      botReactionDelay(ai.difficulty)+eff.adsTime*750;
    const stance=botCombatDecision(weapon.category,dist,clearShot,
      reactionReady,aimSettled,ai.ammoInMag>0,now<ai.reloadingUntil,ai.difficulty,ai.archetype);
    ai.sprinting=stance.sprinting;
    ai.aiming=stance.aiming && !isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(bot.id)??0,now);
    tickFlashBreacher(room,bot,now);
    const hasCombatJumpClearance =
      ai.envJumpVelocityY===undefined &&
      botHasJumpClearance(roomCoverNear(room,bot.pos[0],bot.pos[2],2.5),bot.pos);
    const wantsCombatJump = botWantsCombatJump(
      ai.difficulty,weapon.category,dist,clearShot,hasCombatJumpClearance,
      now,ai.nextCombatJumpAt??0,Math.random(),
      {underFire:(ai.lastHurtAt??-Infinity)>now-1000,pushing:!!ai.sprinting,state:ai}
    );
    if(now>=(ai.nextCombatJumpAt??0)&&wantsCombatJump){
      ai.envJumpVelocityY=MOVEMENT.jumpVelocity;
      ai.envLaunchX=0;ai.envLaunchZ=0;
      ai.nextCombatJumpAt=now+botTactics(ai.difficulty).jumpCooldown;
    }
    const botCarryingFlag=room.mode==="ctf"&&(room.flags.red.carrierId===bot.id||room.flags.blue.carrierId===bot.id);
    const moveSpeed = resolveBotPursuitSpeed({
      moveSpeed:ai.moveSpeed,carryingFlag:botCarryingFlag,flagSpeedMultiplier:CTF_SPEED_MULTIPLIER,
      sprinting:ai.sprinting,perkSpeedMultiplier:botMovementPerkMultiplier(perk,ai.sprinting),
      perkBaseSpeedMultiplier:botMovementPerkMultiplier(perk),
      weaponMoveSpeedMultiplier:ctfCarrierWeaponSpeed(eff.moveSpeed,botCarryingFlag),
      orbitalMultiplier:orbitalReaperEquipped(room.map,bot.weaponId)&&!botCarryingFlag?ORBITAL_REAPER_SPEED_MULTIPLIER:1,
      environmentMultiplier:sludgeMovementFactor(bot.pos,bot.team,now,[...room.wonderFields.values()],isFreeForAllMode(room.mode)) * floodgateWaterEffect(bot.pos[0],bot.pos[1],bot.pos[2],floodAge,room.map.cover).speedMultiplier * ((room.cryoSlowUntil.get(bot.id)??0)>now?CRYO_SLOW_FACTOR:1),
    });
    const ideal = weapon.category==="melee" ? Math.max(.7,weapon.stats.range-.15) : stance.idealDistance;
    // Melee bots must close to the actual weapon's reach, not stop 3m short.
    const chaseThreshold=weapon.category==="melee" ? ideal : ideal+3;
    let mvx = 0, mvz = 0;
    if (dist > chaseThreshold) {
      mvx = Math.sin(bot.yaw) * moveSpeed / 20;
      mvz = Math.cos(bot.yaw) * moveSpeed / 20;
    } else if (dist < ideal - 3) {
      mvx = -Math.sin(bot.yaw) * moveSpeed / 20;
      mvz = -Math.cos(bot.yaw) * moveSpeed / 20;
    } else {
      // strafe
      mvx = Math.cos(bot.yaw) * ai.strafeDir * moveSpeed / 20 * stance.strafe;
      mvz = -Math.sin(bot.yaw) * ai.strafeDir * moveSpeed / 20 * stance.strafe;
    }
    // Bunker centre is a maze of tall blocks. Navigate toward a clear A*
    // waypoint when the direct chase lane is obstructed; keep weapon aim on target.
    const coordinated=squadIntent({self:bot,allies:allCombatants(room),mode:room.mode,now,target:target.pos,critical:room.mode==="ctf"&&(!!room.flags.red.carrierId||!!room.flags.blue.carrierId||ai.ctfGuarding)});
    if(coordinated){const dx=coordinated.goal[0]-bot.pos[0],dz=coordinated.goal[2]-bot.pos[2],length=Math.hypot(dx,dz);if(length>2){mvx=dx/length*moveSpeed/20;mvz=dz/length*moveSpeed/20;}}
    if ((dist > chaseThreshold || Math.abs(target.pos[1] - bot.pos[1]) > 1.3) &&
      (Math.abs(target.pos[1] - bot.pos[1]) > 1.3 || room.map.id==="bunker" ||
      botMoveBlocked(room,bot.pos,[bot.pos[0]+mvx*6,bot.pos[1],bot.pos[2]+mvz*6],bot.pos[1]) ||
      floodgateRouteNeedsDetour(bot.pos,target.pos,floodAge,room.map.cover))) {
      if(now>=(ai.nextRouteAt??0)&&room.routeBudget?.take()){
        const index=roomCoverIndex(room);
        ai.routeWaypoint=botKeepClimbRoute(botNextWaypoint(bot.pos,botMapRouteGoal(room.map.id,bot.pos,coordinated?.goal??target.pos),room.map.cover,room.map.size,3,
          floodgatePathHazards(room.map,room.floodgateBreachAt!==null),room.map.regions,index,denseBotMap(room)?280:1000,floodAge) ??
          botHighGroundWaypoint(bot.pos,target.pos,room.map.cover),
          ai.routeWaypoint,ai.climbingLadder,bot.pos[1]);
        ai.nextRouteAt=now+850+botRouteJitter(bot.id);
      }
      const waypoint=ai.routeWaypoint;
      if(waypoint){const wx=waypoint[0]-bot.pos[0],wz=waypoint[2]-bot.pos[2],len=Math.hypot(wx,wz);
        if(len>.25){mvx=wx/len*moveSpeed/20;mvz=wz/len*moveSpeed/20;}else ai.nextRouteAt=0;
      }
    }
    // Hardpoint bots retain combat awareness and weapon fire, but objective
    // movement takes priority over chasing a distant enemy. Once near the point,
    // combat movement is allowed so they can contest while fighting.
    if(room.mode==="hardpoint"&&room.hardpointState){
      const zones=hardpointZonesForMap(room.map.id);
      const zone=zones[room.hardpointState.phase==="transition"?room.hardpointState.nextIndex:room.hardpointState.activeIndex];
      if(zone){
        const goal=distributedObjectivePosition(zone.pos,bot.id,2.4);
        const od=Math.hypot(goal[0]-bot.pos[0],goal[2]-bot.pos[2]);
        if(od>7){
          if(now>=(ai.nextRouteAt??0)&&room.routeBudget?.take()){
            ai.routeWaypoint=botNextWaypoint(bot.pos,botMapRouteGoal(room.map.id,bot.pos,goal),room.map.cover,room.map.size,3,
              floodgatePathHazards(room.map,room.floodgateBreachAt!==null),room.map.regions,roomCoverIndex(room),denseBotMap(room)?280:1000,floodAge)??goal;
            ai.nextRouteAt=now+850+botRouteJitter(bot.id);
          }
          const waypoint=ai.routeWaypoint??goal;
          const wx=waypoint[0]-bot.pos[0],wz=waypoint[2]-bot.pos[2],len=Math.hypot(wx,wz);
          if(len>.25){mvx=wx/len*moveSpeed/20;mvz=wz/len*moveSpeed/20;ai.sprinting=od>18;}
        }else{
          ai.routeWaypoint=null;ai.nextRouteAt=0;
        }
      }
    }
    // Stuck detection only cares about bots that *meant* to move: recording
    // the movement intent here keeps deliberate hold-position postures
    // (e.g. a low-skill bot trading shots at ideal range) out of recovery.
    // Riding a ladder: horizontal intent is ignored (see the wander branch).
    if(botRidingLadder(ai.climbingLadder,ai.routeWaypoint,bot.pos[1])){mvx=0;mvz=0;}
    ai.moveIntent = Math.hypot(mvx, mvz) > 1e-4;
    // Substepped movement with wall collision (ported from the offline engine).
    // Without this, online bots teleport through walls/cover to reach the player.
    // Task 16-a: SUBSTEP tightened from 0.20 to 0.15 so the upcoming thin cover
    // boxes (half-extent 0.3-0.4) in Task 16-b have more headroom. Added a 45°
    // diagonal slide nudge after X-only/Z-only fail (same as the offline engine).
    const moveLen = Math.hypot(mvx, mvz);
    const SUBSTEP = 0.15;
    const steps = Math.max(1, Math.ceil(moveLen / SUBSTEP));
    const sx = mvx / steps, sz = mvz / steps;
    for (let s = 0; s < steps; s++) {
      const from: Vec3 = [bot.pos[0], bot.pos[1], bot.pos[2]];
      const nextX = bot.pos[0] + sx, nextZ = bot.pos[2] + sz;
      const to: Vec3 = [nextX, bot.pos[1], nextZ];
      if (!botMoveBlocked(room, from, to, bot.pos[1])) {
        bot.pos[0] = nextX; bot.pos[2] = nextZ;
      } else {
        // Try sliding along X only.
        const toX: Vec3 = [nextX, bot.pos[1], bot.pos[2]];
        if (!botMoveBlocked(room, from, toX, bot.pos[1])) { bot.pos[0] = nextX; continue; }
        // Try sliding along Z only.
        const toZ: Vec3 = [bot.pos[0], bot.pos[1], nextZ];
        if (!botMoveBlocked(room, from, toZ, bot.pos[1])) { bot.pos[2] = nextZ; continue; }
        // Task 16-a: 45° diagonal nudge — slide diagonally along the wall.
        // Rotates the intended direction (sx, sz) by 45° (CW) and tries that.
        // Helps bots slide around concave corners instead of jamming.
        const diagX = (sx + sz) * 0.5;
        const diagZ = (sz - sx) * 0.5;
        const toDiag: Vec3 = [bot.pos[0] + diagX, bot.pos[1], bot.pos[2] + diagZ];
        if (!botMoveBlocked(room, from, toDiag, bot.pos[1])) { bot.pos[0] = toDiag[0]; bot.pos[2] = toDiag[2]; continue; }
        break; // fully blocked
      }
    }
    // Final iterative push-out (handles residual overlap from edge cases).
    if(isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(bot.id)??0,now)){
      const twitch=taserMovementJitter(now);
      bot.pos=[bot.pos[0]+twitch.x*0.06,bot.pos[1],bot.pos[2]+twitch.z*0.06];
    }
    bot.pos = collideBots(room, bot.pos, bot.pos[1]);
    // Task 16-a: soft bot-vs-bot (and bot-vs-player) separation. Push the bot
    // away from any other combatant that's too close on XZ. Runs AFTER the
    // cover push-out and BEFORE the ground snap so the snap uses the
    // separated XZ position.
    separateBots(room, bot, bot.pos[1]);
        bot.pos=collideBots(room,bot.pos,bot.pos[1]);
    // ---- Reaction delay (skill-scaled) ----
    const REACTION_MS = botReactionDelay(ai.difficulty);
    const reacted = now - ai.acquiredTargetAt >= REACTION_MS;

    // ---- Burst fire for auto weapons ----
    const isAuto = weapon.stats.auto;
    const burstPaused = isAuto && now < ai.burstEndsAt;
    if (isAuto && ai.burstShotsLeft <= 0 && now >= ai.burstEndsAt && reacted) {
      ai.burstShotsLeft = Math.max(2, Math.round(3 + ai.skill * 4 + (Math.random() - 0.5) * 2 + botPersonality(ai.archetype).extraBurstShots));
    }

    // ---- Intentional miss chance ----
    const missChance = (1 - ai.skill) * 0.45 + 0.03;
    const missThisShot = Math.random() < missChance;
    const missSpread = missThisShot ? eff.spread * 8 + 0.04 : 0;
    const distSpread = dist > 25 ? (dist - 25) * 0.0015 : 0;
    const botTaserSpread=isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(bot.id)??0,now)?
      TASER_HIPFIRE_SPREAD_MULTIPLIER:1;
    const mechanicalSpread=botShotSpread(eff,!!ai.aiming,weapon.category)*botTaserSpread*((room.suppressionUntil.get(bot.id)??0)>now?1.35:1);
    const botShotgun = weapon.category === "shotgun" && !weapon.wonder && (eff.pellets ?? 1) > 1;
    const baseAimJitter = botShotgun ? 0 : mechanicalSpread * 2;

    // Equip the rechargeable slot-4 Wonder briefly while using its real
    // authoritative player action; return to the primary without using its mag.
    if(perk==="wonder_weapon" && !ai.boss && !ai.wonderEquippedUntil &&
       !room.orbitalHolders.has(bot.id) && clearShot && reacted &&
       !ai.sprinting && now>ai.nextShotAt && now>ai.reloadingUntil){
      const wonder=WEAPONS.find(w=>w.id===bot.loadout.wonderWeaponId&&!w.disabled&&w.wonder);
      if(wonder?.wonder && dist<=wonder.stats.range){
        const key=bot.id+":"+wonder.id;
        const state=room.wonderCharges.get(key)??drainedWonderCharges(wonder.wonder,now);
        const ready=tickWonderCharges(state,wonder.wonder,now);
        room.wonderCharges.set(key,ready);
        if(wonder.wonder.kind==="shield"){
          const shield=tickRiotShield(bot.riotShieldHp??0,bot.riotShieldReadyAt??0,now);
          bot.riotShieldHp=shield.hp;bot.riotShieldReadyAt=shield.readyAt;
        }
        if(!usesWonderCharges(wonder) ? (bot.riotShieldHp??0)>0 : ready.charges>0){
          const origin:Vec3=[bot.pos[0],bot.pos[1]+1.5,bot.pos[2]];
          const dir=normalize([target.pos[0]-origin[0],target.pos[1]+1.05-origin[1],target.pos[2]-origin[2]]);
          ai.wonderReturnWeaponId=bot.weaponId;
          bot.weaponId=wonder.id;
          bot.riotShieldRaised=false;
          // Deadlock's target tags normally come from the player's ADS state
          // packets. Bots don't send those packets, so acquire equivalent
          // server-owned marks from the same visible targets and aiming cone.
          if(wonder.wonder.kind==="smart"){
            const candidates=allCombatants(room).filter(c=>c.id!==bot.id).map(c=>({
              id:c.id,pos:c.pos,alive:c.alive,team:c.team,
              protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>now,
            }));
            const selected=selectSmartTargets(origin,dir,candidates,bot.team,
              isFreeForAllMode(room.mode)||room.config.friendlyFire===true,
              wonder.stats.range,point=>hasLineOfSight(room,origin,[...point] as Vec3));
            room.smartTags.set(bot.id,selected.map(c=>({id:c.id,expiresAt:now+SMART_TAG_MS})));
          }
          fireServerShot(room,bot,{t:"shot",origin,dir,weaponId:wonder.id,skinId:"default"});
          ai.wonderEquippedUntil=now+850;
          bot.riotShieldRaised=wonder.wonder.kind==="shield"&&(bot.riotShieldHp??0)>0;
          ai.nextShotAt=now+1200;
          ai.burstShotsLeft=0;ai.burstEndsAt=ai.nextShotAt;
        }
      }
    }
    // shooting
    const meleeInRange=weapon.category==="melee"&&dist<=weapon.stats.range+0.35;

    if(meleeInRange)ai.sprinting=false;

    if (!ai.sprinting && (clearShot||meleeInRange) && reacted && now > ai.nextShotAt && ai.ammoInMag > 0 && (room.mode!=="frontier"||weapon.category==="melee"||(ai.frontierAmmoRemaining??0)>0) && now > ai.reloadingUntil && !burstPaused && (weapon.id!==ORBITAL_REAPER_ID||dist<=ORBITAL_PULSE_RADIUS)) {
      const aimYaw = bot.yaw + ai.sprayDriftYaw + (Math.random() - 0.5) * (baseAimJitter + distSpread + missSpread);
      const aimPitch = bot.pitch + ai.sprayDriftPitch + (Math.random() - 0.5) * (baseAimJitter + distSpread + missSpread);
      const dir = dirFromYawPitch(aimYaw, aimPitch);
      const origin: Vec3 = [bot.pos[0], bot.pos[1] + 1.5, bot.pos[2]];
      const pellets = eff.pellets ?? 1;
      // Remember the cover visible to this shot, before its pellets can break it.
      const shotCoverStop=traceCoverPenetration(coverForRay(room,origin,dir,maxWeaponHitRange(eff.range,eff)),origin,dir,
        maxWeaponHitRange(eff.range,eff),eff.coverPenetration??0).blockedAt;
      let didHit = false;
      if(isThrowingKnife(weapon.id)){
        didHit=throwKnifeFrom(room,bot,origin,dir,now);
      }else if(weapon.category==="melee"){
        // Ordinary melee bots use the shared frontal arc.
        applyMeleeStrike(room,bot,weapon.id,now);
        didHit=true;
      }else if(weapon.explosive){
        // Use the same authoritative rocket splash and self-damage as humans.
        fireServerShot(room,bot,{t:"shot",origin,dir,weaponId:weapon.id,skinId:bot.weaponSkinId});
        didHit=true;
      }else for (let i = 0; i < pellets; i++) {
        const pdir = botShotgun
          ? shotgunPelletDirection(dir, {...eff,spread:eff.spread*botTaserSpread}, !!ai.aiming, undefined, i)
          : pellets > 1 ? normalize(add(dir, randSpread(mechanicalSpread))) : dir;
        const resolved=firePenetratingRay(room, bot.id, origin, pdir, eff.range, eff);
        const rayHits=resolved.hits;
        hitMaterialCover(room,origin,pdir,eff,resolved.stoppedAt);
        for (const hit of rayHits) {
          const baseDmg = eff.damage * (hit.head ? weapon.stats.headshotMult : 1);
          const dmg = damageAtRange(baseDmg, hit.t, eff.range, eff) * hit.damageScale;
          applyDamage(room, bot.id, hit.victim, dmg, hit.head, bot.weaponId,hit.shield);
          didHit = true;
          if (room.ended) break;
        }
      }
      // Reaper has its own purple pulse FX. It must not generate a gunshot
      // tracer or gunfire audio on other clients.
      if(weapon.category!=="melee" && !weapon.explosive){
        io.to(room.id).emit("message", { t: "shotFx", origin, dir, weaponId: bot.weaponId, attackerId: bot.id, skinId: bot.weaponSkinId, suppressed: activeAttachments.barrel === "barrel_suppressor", coverPower:eff.coverPenetration,traceStop:Number.isFinite(shotCoverStop)?shotCoverStop:undefined } as S2C);
        broadcastRadarPing(room, bot, activeAttachments.barrel === "barrel_suppressor");
        publishBotNoise(room,{sourceId:bot.id,pos:bot.pos,at:now,kind:"gunshot",
          suppressed:activeAttachments.barrel==="barrel_suppressor"});
      }
      if(weapon.category!=="melee")ai.ammoInMag--;
      if(room.mode==="frontier"&&weapon.category!=="melee")ai.frontierAmmoRemaining=Math.max(0,(ai.frontierAmmoRemaining??0)-1);
      clearSpawnProtection(room, bot); // bot firing also cancels its protective shield
      ai.lastFiredAt = now;
      // Accumulate spray drift from this shot.
      const driftKick = eff.recoil * recoilMultiplier(perk) * 0.0042 * (1 - ai.skill * 0.5);
      ai.sprayDriftPitch += driftKick;
      ai.sprayDriftYaw += (Math.random() - 0.5) * driftKick * 0.8;
      ai.sprayDriftYaw = Math.max(-0.18, Math.min(0.18, ai.sprayDriftYaw));
      ai.sprayDriftPitch = Math.max(0, Math.min(0.18, ai.sprayDriftPitch));
      // Compute next-shot timing (burst cadence for autos, tap cadence for semi).
      if (isAuto) {
        ai.burstShotsLeft -= 1;
        if (ai.burstShotsLeft <= 0) {
          const pauseMs = 200 + (1 - ai.skill) * 350 + Math.random() * 200;
          ai.burstEndsAt = now + pauseMs;
          ai.nextShotAt = now + pauseMs;
        } else {
          ai.nextShotAt = now + weaponFireIntervalMs(eff.fireRate) * (1.0 + (1 - ai.skill) * 0.4) + Math.random() * 30;
        }
      } else {
        ai.nextShotAt = now + weaponFireIntervalMs(eff.fireRate) * (1.4 + (1 - ai.skill) * 0.6) + Math.random() * 200;
      }
      if (!didHit && Math.random() < 0.15) ai.nextShotAt += 200; // miss hesitation
    }
    // ---- Reload decisions (smart: reload early when safe) ----
    const enemyVisible = dist < 35;
    const wantSmartReload = shouldBotSmartReload(ai.ammoInMag, eff.magSize, enemyVisible,
      ai.skill, canStartWeaponReload(weapon.stats, ai.ammoInMag), Math.random());
    if (!isThrowingKnife(weapon.id) && (!ai.sprinting || perk==="field_loader") && (ai.ammoInMag <= 0 || wantSmartReload) && now > ai.reloadingUntil) {
      const durationMs = botReloadDurationMs({
        reloadStyle: weapon.stats.reloadStyle, reloadPerRound: weapon.stats.reloadPerRound,
        effectiveReloadTime: eff.reloadTime, magazineSize: eff.magSize,
        weaponReloadTime: weapon.stats.reloadTime, frontier: room.mode === "frontier",
        perkMultiplier: reloadDurationMultiplier(perk),
      });
      ai.reloadingUntil = now + durationMs;
      if (weapon.stats.reloadStyle !== "incremental") ai.ammoInMag = eff.magSize;
      ai.burstShotsLeft = 0;
      ai.burstEndsAt = now + durationMs;
      io.to(room.id).emit("message", { t: "reloadFx", playerId: bot.id } as S2C);
    }
  } else {
    // wander toward wanderTarget (with wall collision so bots don't clip through cover)
    const orderGoal=squadIntent({self:bot,allies:allCombatants(room),mode:room.mode,now,critical:room.mode==="ctf"&&(!!room.flags.red.carrierId||!!room.flags.blue.carrierId||ai.ctfGuarding)});
    if(orderGoal){ai.wanderTarget=[...orderGoal.goal];ai.highGroundPatrol=null;}
    const patrolGoal=ai.highGroundPatrol;
    const scavengerDrop=room.mode==="frontier"&&weapon.category==="melee"&&(ai.secondaryAmmoInMag??0)<=0
      ?[...room.droppedWeapons.values()].map(drop=>({drop,distance:Math.hypot(bot.pos[0]-drop.pos[0],bot.pos[2]-drop.pos[2])}))
        .filter(item=>item.distance<=35&&Date.now()<item.drop.expiresAt).sort((x,y)=>x.distance-y.distance)[0]?.drop
      :undefined;
    const patrolPoint=scavengerDrop?scavengerDrop.pos:patrolGoal?cityHighGroundStep(bot.pos,patrolGoal,
      roomCoverNear(room,bot.pos[0],bot.pos[2],35)):ai.wanderTarget;
    const navPoint=botMapRouteGoal(room.map.id,bot.pos,patrolPoint);
    const dx=navPoint[0]-bot.pos[0],dz=navPoint[2]-bot.pos[2];
    const d=Math.hypot(dx,dz);
    const floorMismatch=Math.abs(navPoint[1]-bot.pos[1])>1.15;
    ai.aiming = ai.archetype === "marksman" && d <= 2.5 &&
      !isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(bot.id)??0,now);
    // In sudden death, break passive overwatch and sprint between objectives.
    ai.sprinting=(room.mode==="ctf" && room.overtime && d>6) ||
      botPatrolSprint(d,ai.difficulty,ai.archetype);
    ai.moveIntent=false;
    if(d<=1.5&&!floorMismatch){
      if(ai.investigationLookAt){
        const last=ai.investigationLookAt;
        const dx=last[0]-bot.pos[0],dz=last[2]-bot.pos[2];
        const angle=Math.hypot(dx,dz)>0.4?Math.atan2(dx,dz):bot.yaw;
        bot.yaw=lerpAngle(bot.yaw,angle+Math.sin(now/850+bot.id.length)*.38,.15);
      }else if(ai.ctfGuarding && (bot.team==="red"||bot.team==="blue")){
        bot.yaw=lerpAngle(bot.yaw,ctfDefenderScanYaw(bot.team,bot.pos,bot.id,room.map.id),.12);
      }else if(ai.archetype==="marksman"){
        if(ai.idleLookYaw===undefined)ai.idleLookYaw=bot.yaw;
        bot.yaw=lerpAngle(bot.yaw,ai.idleLookYaw+Math.sin(now/2300+bot.id.length)*.5,.1);
      }
    }else ai.idleLookYaw=undefined;
    if(d>(patrolGoal?.38:1.5)||floorMismatch){
      // Task 16-a: wall-ahead lookahead. Probe 2 units forward in the movement
      // direction. If blocked, rotate the movement direction by ±35° (sign
      // from ai.strafeDir) so the bot angles around the obstacle instead of
      // headbutting it. The yaw is set to the rotated direction so the bot
      // faces where it's going.
      // Sub-unit deltas are numerical noise when the bot stands X/Z-aligned
      // with a goal it cannot reach vertically (under a canopy deck, for
      // example). Treating them as a direction fed atan2() noise into the
      // heading and made bots spin in place; hold the current facing and
      // let stuck detection re-route instead.
      let fx = d>.6?dx/d:0, fz = d>.6?dz/d:0;
      const patrolBlocked = fx*fx+fz*fz>0.0025 &&
        botMoveBlocked(room, bot.pos, [bot.pos[0]+fx*4, bot.pos[1], bot.pos[2]+fz*4], bot.pos[1]);
      if((patrolBlocked||(patrolGoal&&d>5)||
          floorMismatch||room.map.id==="bunker" ||
          floodgateRouteNeedsDetour(bot.pos,patrolPoint,floodAge,room.map.cover)) &&
          (!patrolGoal||d>4.5||floorMismatch)){
        if(now>=(ai.nextRouteAt??0)&&room.routeBudget?.take()){
          const index=roomCoverIndex(room);
          ai.routeWaypoint=botKeepClimbRoute(botNextWaypoint(bot.pos,navPoint,room.map.cover,room.map.size,3,
            floodgatePathHazards(room.map,room.floodgateBreachAt!==null),room.map.regions,index,denseBotMap(room)?280:1000,floodAge),
            ai.routeWaypoint,ai.climbingLadder,bot.pos[1]);
          ai.nextRouteAt=now+(denseBotMap(room)?1500:850)+botRouteJitter(bot.id);
        }
        const waypoint=ai.routeWaypoint;
        if(waypoint){const wx=waypoint[0]-bot.pos[0],wz=waypoint[2]-bot.pos[2],wd=Math.hypot(wx,wz);
          if(wd>.25){fx=wx/wd;fz=wz/wd;}else ai.nextRouteAt=0;
        }
      }
      // Riding a ladder: horizontal intent is ignored (a player's climb
      // input is vertical-only), so the route's sideways pull cannot walk
      // the bot off the rungs mid-ascent.
      if(botRidingLadder(ai.climbingLadder,ai.routeWaypoint,bot.pos[1])){fx=0;fz=0;}
      const hasDir = fx*fx+fz*fz > 0.0025;
      if(hasDir){
        const probeFrom: Vec3 = [bot.pos[0], bot.pos[1], bot.pos[2]];
        const probeTo: Vec3 = [bot.pos[0] + fx * 2, bot.pos[1], bot.pos[2] + fz * 2];
        if (botMoveBlocked(room, probeFrom, probeTo, bot.pos[1])) {
          // Scan alternate headings, instead of repeatedly steering 35° into
          // the same wall. Favor the previous strafe direction for smooth motion.
          const baseX = fx, baseZ = fz;
          const turns = [35, -35, 70, -70, 105, -105, 145, -145, 180];
          let clear = false;
          for (const angle of turns) {
            const theta = angle * ai.strafeDir * Math.PI / 180;
            const hx = baseX*Math.cos(theta)-baseZ*Math.sin(theta);
            const hz = baseX*Math.sin(theta)+baseZ*Math.cos(theta);
            if (!botMoveBlocked(room, probeFrom, [bot.pos[0]+hx*1.5,bot.pos[1],bot.pos[2]+hz*1.5],bot.pos[1])) {
              fx=hx; fz=hz; clear=true; break;
            }
          }
          if (!clear) ai.strafeDir = -ai.strafeDir;
          // Turn into the detour at a believable neck rate; a single-frame
          // yaw snap reads as a robotic spin when the heading flickers.
          bot.yaw = botFaceTravelYaw(bot.yaw, fx, fz, .25);
        } else {
          // Face the direction of travel (including any route waypoint),
          // never a near-zero goal delta.
          bot.yaw = botFaceTravelYaw(bot.yaw, fx, fz, .15);
        }
      }
      const scan=botCornerScan(ai.difficulty,patrolBlocked,now,ai);
      if((ai.cornerUntil??0)>now&&hasDir){ai.sprinting=false;bot.yaw=lerpAngle(bot.yaw,Math.atan2(fx,fz)+scan,.28);}
      const cornerSpeed=(ai.cornerUntil??0)>now?.35:1;
      const mvx = cornerSpeed * fx * ai.moveSpeed * (room.mode === "ctf" && (room.flags.red.carrierId === bot.id || room.flags.blue.carrierId === bot.id) ? CTF_SPEED_MULTIPLIER : 1) * 5 * MOVEMENT.botPursuitMultiplier * (ai.sprinting ? 1.25 : 1) / 20;
      const mvz = cornerSpeed * fz * ai.moveSpeed * (room.mode === "ctf" && (room.flags.red.carrierId === bot.id || room.flags.blue.carrierId === bot.id) ? CTF_SPEED_MULTIPLIER : 1) * 5 * MOVEMENT.botPursuitMultiplier * (ai.sprinting ? 1.25 : 1) / 20;
      ai.moveIntent = Math.hypot(mvx, mvz) > 1e-4;
      // Substepped collision-aware movement (same as the chase path).
      // Task 16-a: SUBSTEP=0.15 (was 0.2), with slide-along-wall + 45° diagonal.
      const moveLen = Math.hypot(mvx, mvz);
      const SUBSTEP = 0.15;
      const steps = Math.max(1, Math.ceil(moveLen / SUBSTEP));
      const sx = mvx / steps, sz = mvz / steps;
      for (let s = 0; s < steps; s++) {
        const from: Vec3 = [bot.pos[0], bot.pos[1], bot.pos[2]];
        const nextX = bot.pos[0] + sx, nextZ = bot.pos[2] + sz;
        const to: Vec3 = [nextX, bot.pos[1], nextZ];
        if (!botMoveBlocked(room, from, to, bot.pos[1])) {
          bot.pos[0] = nextX; bot.pos[2] = nextZ;
        } else {
          const toX: Vec3 = [nextX, bot.pos[1], bot.pos[2]];
          if (!botMoveBlocked(room, from, toX, bot.pos[1])) { bot.pos[0] = nextX; continue; }
          const toZ: Vec3 = [bot.pos[0], bot.pos[1], nextZ];
          if (!botMoveBlocked(room, from, toZ, bot.pos[1])) { bot.pos[2] = nextZ; continue; }
          // 45° diagonal nudge (same as the engage path).
          const diagX = (sx + sz) * 0.5;
          const diagZ = (sz - sx) * 0.5;
          const toDiag: Vec3 = [bot.pos[0] + diagX, bot.pos[1], bot.pos[2] + diagZ];
          if (!botMoveBlocked(room, from, toDiag, bot.pos[1])) { bot.pos[0] = toDiag[0]; bot.pos[2] = toDiag[2]; continue; }
          break;
        }
      }
      bot.pos = collideBots(room, bot.pos, bot.pos[1]);
      // Task 16-a: soft bot-vs-bot separation (same as engage path).
      separateBots(room, bot, bot.pos[1]);
        bot.pos=collideBots(room,bot.pos,bot.pos[1]);

    }
  }
  // Apply the same vertical/collision resolution to chasing, wandering AND
  // stationary bots. A stationary bot must still descend from a ledge.
  bot.pos = clampToArena(room, collideBots(room, bot.pos, bot.pos[1]));
  if (bot.ai.envJumpVelocityY !== undefined) {
    const dy = bot.ai.envJumpVelocityY;
    const launchDx=(bot.ai.envLaunchX ?? 0)/20,launchDz=(bot.ai.envLaunchZ ?? 0)/20;
    const airCover=roomCoverAlong(room,bot.pos,
      [bot.pos[0]+launchDx,bot.pos[1],bot.pos[2]+launchDz],2.5);
    const airborne=botAirStep(airCover,bot.pos,launchDx,dy/20,launchDz);
    bot.pos=airborne.pos;
    bot.ai.envJumpVelocityY=airborne.hitCeiling?0:dy-22*orbitalGravity(room.map,bot.weaponId)/20;
    const ground = botGroundHeight(roomCoverNear(room,bot.pos[0],bot.pos[2],2.5), bot.pos[0], bot.pos[2], bot.pos[1]);
    if (bot.ai.envJumpVelocityY <= 0 && bot.pos[1] <= ground) {
      bot.pos[1] = ground;
      bot.ai.envJumpVelocityY = undefined;
    }
  } else {
    // Same ladder rule as the offline engine: hold a rung and ride it toward the
    // height the route asks for; gravity is suspended while climbing.
    const climbCover = roomCoverNear(room,bot.pos[0],bot.pos[2],2.5);
    const climbGoal = bot.ai.routeWaypoint ?? null;
    const wanted = climbGoal ? climbGoal[1] - bot.pos[1] : 0;
    const climb = botLadderClimb(climbCover, bot.pos, 1 / 20,
      Math.abs(wanted) > 0.4 ? Math.sign(wanted) * Math.min(1, Math.abs(wanted)) : -1);
    if (climb.climbing) { bot.pos[1] = climb.feet; bot.ai.climbingLadder = true; }
    else { bot.ai.climbingLadder = false; bot.pos[1] = botNextFeetY(climbCover, bot.pos, 1 / 20); }
  }
  bot.pos = clampToArena(room, collideBots(room, bot.pos, bot.pos[1]));
  // ---- Task 16-a: stuck detection & recovery (mirrors the offline engine) ----
  // Measure how far the bot moved THIS tick (vs the position recorded at the
  // end of the previous tick). If the bot has a movement intent (target
  // acquired OR wander target > 1.5 away) but barely moved (< 0.05 units),
  // it's stuck — mark the start time. If still stuck after 1.2s, force a
  // recovery: new random wander target, clear the target (so it wanders),
  // flip strafe dir, nudge sideways, re-run collideBots.
  {
    // A bot climbing a ladder makes no horizontal progress by design.
    if (bot.ai.climbingLadder) ai.stuckSince = 0;
    // Only a bot that meant to move can be stuck: this tick's movement
    // intent, or a goal on another floor it is X/Z-aligned with (standing
    // under an unreachable perch used to read as "not stuck" forever).
    const hasIntent = botStuckIntent({climbing:!!bot.ai.climbingLadder,moving:!!ai.moveIntent,
      engaged:ai.targetId!==null,wanderTarget:ai.wanderTarget,pos:bot.pos});
    const moved = Math.hypot(bot.pos[0] - ai.lastPosX, bot.pos[2] - ai.lastPosZ);
    if (hasIntent && moved < 0.05) {
      if (ai.stuckSince === 0) ai.stuckSince = now;
    } else {
      ai.stuckSince = 0;
    }
    if (ai.stuckSince > 0 && now - ai.stuckSince > 1200) {
      // Recovery: change patrol objective (prefer enemy territory in TDM).
      // Back off high ground for a while: retrying the same failed perch is
      // what kept bots glued to one structure.
      ai.wanderTarget=chooseBotPatrolPoint(bot.team,room.mode,bot.pos,
        room.map.spawns.red,room.map.spawns.blue,room.map.spawns.ffa,Math.random,room.map.id,
        roomHighGroundGoals(room).map(g=>g.entry));
      ai.highGroundPatrol=null;ai.highGroundCooldownUntil=now+14000;
      ai.targetId=null;        // wander instead of engaging
      ai.lastSighting=null;ai.investigationLookAt=null;
      ai.routeWaypoint=null;ai.nextRouteAt=0;
      ai.strafeDir = -ai.strafeDir;
      ai.stuckSince = 0;
      // Nudge sideways so the bot has a chance to unstick from the corner.
      const before: Vec3 = [...bot.pos];
      const tryPos: Vec3 = [before[0] + (Math.random() - 0.5) * 0.6, before[1], before[2] + (Math.random() - 0.5) * 0.6];
      if (!botMoveBlocked(room, before, tryPos, before[1])) bot.pos = tryPos;
      bot.pos = clampToArena(room, collideBots(room, bot.pos, bot.pos[1]));
    }
  }
  // Record this tick's position for next tick's stuck measurement.
  const stepDistance=Math.hypot(bot.pos[0]-ai.lastPosX,bot.pos[2]-ai.lastPosZ);
  if(stepDistance>.08 && now-(ai.lastNoiseStepAt??0)>(ai.sprinting?280:390)){
    ai.lastNoiseStepAt=now;
    publishBotNoise(room,{sourceId:bot.id,pos:bot.pos,at:now,kind:"footstep",sprinting:!!ai.sprinting});
  }
  ai.lastPosX = bot.pos[0];
  ai.lastPosZ = bot.pos[2];
}

function clampToArena(room: Room, pos: Vec3, fallback: Vec3 = [0, 0, 0]): Vec3 {
  return sanitizeArenaPosition(pos, fallback, room.map.size);
}
function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
function dirFromYawPitch(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
}
function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function add(a: Vec3, b: Vec3): Vec3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function randSpread(s: number): Vec3 {
  return [(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s];
}

// ---- Bot wall collision (ported from the offline engine) ----
// These helpers prevent bots from walking through walls/cover. Without them,
// online bots teleport through obstacles to reach their target. The logic
// mirrors fps-engine.ts `collideBots()` + `botMoveBlocked()`.

// Pre-movement probe: returns true if moving from `from` to `to` (XZ only)
// would put the bot inside any blocking cover box. Uses 3 samples (from, to,
// midpoint) so thin walls can't be tunneled.
function botMoveBlocked(room: Room, from: Vec3, to: Vec3, currentY: number): boolean {
  const cover = roomCoverAlong(room, from, to, 2);
  return blocksBotMotion(cover, from, to, currentY) ||
    botEntersHazard(cover, room.map.environment, from, to, room.environmentTime);
}

function collideBots(room: Room, pos: Vec3, currentY: number): Vec3 {
  return resolveBotOverlap(roomCoverNear(room,pos[0],pos[2],3), pos, currentY);
}

// Soft bot-vs-bot (and bot-vs-player) separation. After the cover push-out,
// nudge the bot away from any other combatant that's too close on the XZ plane.
// Uses a gentle lerp (* 0.5) so the push is soft — over successive frames, two
// stacked bots move apart smoothly instead of snapping. This prevents doorway
// jams and the ugly "two bots occupying the same point" stack.
//
// "Other combatants" = all other `room.bots` PLUS all `room.players` (alive).
// Dead combatants and combatants on a different Y level (different floor —
// `|dY| > PLAYER_HEIGHT * 0.8`) are skipped. Players are pushed ONLY on the
// bot's side — we don't mutate the player's pos (the player's own client-side
// collision handles their side; the server echoes the player's authoritative
// pos in snapshots).
function separateBots(room: Room, bot: PlayerNet & { ai: BotAI }, currentY: number): void {
  const minDist = room.mode === "ctf" ? 3.1 : 2 * PLAYER_RADIUS + 0.2;
  const minDistSq = minDist * minDist;
  const yTol = PLAYER_HEIGHT * 0.8;
  const radius=minDist*(1+(room.bots.size+room.players.size)/4);
  const others=room.actorIndex?.near(bot.pos[0],bot.pos[2],radius)??[...room.bots.values(),...room.players.values()];
  for (const o of others) {
    if (o.id===bot.id || !o.alive) continue;
    if (Math.abs(o.pos[1] - currentY) > yTol) continue;
    const ddx = bot.pos[0] - o.pos[0];
    const ddz = bot.pos[2] - o.pos[2];
    const dsq = ddx * ddx + ddz * ddz;
    if (dsq >= minDistSq || dsq < 1e-6) continue;
    const dist = Math.sqrt(dsq);
    const overlap = minDist - dist;
    // Push the BOT away by half the overlap (the other side handles its own
    // half — symmetric separation over successive frames). Soft lerp (0.5)
    // so it's a gentle nudge, not a snap.
    const push = overlap * 0.5 * 0.5;
    const before: Vec3 = [...bot.pos];
    const after: Vec3 = [before[0] + (ddx / dist) * push, before[1], before[2] + (ddz / dist) * push];
    if (!blocksBotMotion(roomCoverAlong(room,before,after,2), before, after, currentY)) bot.pos = after;
  }
}

// Line-of-sight check: returns true if there is a clear line of sight from
// `from` to `to` (no blocking cover boxes in between). Used by the bot AI to
// make bots require LoS before acquiring a target (instead of being omniscient).
function hasLineOfSight(room: Room, from: Vec3, to: Vec3, ignoreOperationCart=false): boolean {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.01) return true;
  const dir: Vec3 = [dx / len, dy / len, dz / len];
  for (const cov of roomCoverAlong(room,from,to,2)) {
    if (cov.kind === "accent" || cov.kind === "stair" || (ignoreOperationCart&&cov.environmentId==="operation-escort-cart")) continue;
    const t = rayBox(from, dir, cov.pos, cov.size);
    if (t !== null && t < len) return false;
  }
  return !smokeBlocksSight(room,from,to);
}

function attachmentForActiveWeapon(room:Room,p:PlayerNet,weaponId:string){
  if (room.mode === "gungame") return room.gungameAttachments[weaponId] ?? null;
  const kit=room.loadouts.get(p.id);
  if(!kit)return null;
  const atts=weaponId===kit.secondaryWeaponId?kit.secondaryAttachments:
    weaponId===kit.meleeWeaponId?kit.meleeAttachments:kit.attachments;
  return atts??null;
}
function tickFlashBreacher(room:Room,p:PlayerNet,now:number){
  if(!p.alive||room.mode==="gungame"||room.playerMechs.has(p.id))return;
  const atts=attachmentForActiveWeapon(room,p,p.weaponId);
  const botAiming=room.bots.get(p.id)?.ai.aiming??false;
  if(atts?.barrel!=="barrel_flash_breacher"||!(room.adsStartedAt.has(p.id)||botAiming)||
    now-(room.specialFlashAt.get(p.id)??0)<FLASH_BREACHER_REARM_MS)return;
  const cp=Math.cos(p.pitch),dir:Vec3=[Math.sin(p.yaw)*cp,Math.sin(p.pitch),Math.cos(p.yaw)*cp];
  const origin:Vec3=[p.pos[0],p.pos[1]+1.35,p.pos[2]];
  let best:{victim:PlayerNet;t:number}|null=null;
  for(const victim of allCombatants(room)){
    if(victim.id===p.id||!victim.alive||room.mode!=="ffa"&&victim.team===p.team)continue;
    const hit=rayCapsule(origin,dir,[victim.pos[0],victim.pos[1]+PLAYER_HEIGHT/2,victim.pos[2]],PLAYER_RADIUS,PLAYER_HEIGHT);
    if(!hit||hit.t<0||hit.t>8||(best&&best.t<=hit.t)||losBlocked(room,origin,dir,hit.t))continue;
    best={victim,t:hit.t};
  }
  if(!best)return;
  const target=best.victim,exposure=flashFacingExposure([target.pos[0],target.pos[1]+1,target.pos[2]],target.yaw,p.pos);
  const visualMs=Math.round(850*exposure);
  // Always report the emission so the lamp/HUD can go on cooldown, even when
  // the victim was facing away and received no blind duration.
  room.specialFlashAt.set(p.id,now);
  io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"flashEmitter",victimId:p.id,durationMs:FLASH_BREACHER_REARM_MS} as S2C);
  if(visualMs<=0)return;
  if(target.isBot)room.equipmentFlashUntil.set(target.id,Math.max(room.equipmentFlashUntil.get(target.id)??0,now+visualMs));
  io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"flash",victimId:target.id,durationMs:visualMs} as S2C);
  if(!target.isBot)io.to(target.id).emit("message",{t:"equipmentStatus",effect:"flash",durationMs:850,visualDurationMs:visualMs} as S2C);
}
function applyLmgSuppression(room:Room,shooter:PlayerNet,origin:Vec3,dir:Vec3,range:number,now:number){
  const end:Vec3=[origin[0]+dir[0]*range,origin[1]+dir[1]*range,origin[2]+dir[2]*range];
  for(const target of allCombatants(room)){
    if(target.id===shooter.id||!target.alive||!isFreeForAllMode(room.mode)&&target.team===shooter.team)continue;
    const point=[target.pos[0],target.pos[1]+1.05,target.pos[2]] as Vec3;
    const seg=[end[0]-origin[0],end[1]-origin[1],end[2]-origin[2]],len2=seg[0]*seg[0]+seg[1]*seg[1]+seg[2]*seg[2];
    const t=len2?Math.max(0,Math.min(1,((point[0]-origin[0])*seg[0]+(point[1]-origin[1])*seg[1]+(point[2]-origin[2])*seg[2])/len2)):0;
    const near=[origin[0]+seg[0]*t,origin[1]+seg[1]*t,origin[2]+seg[2]*t];
    if(Math.hypot(point[0]-near[0],point[1]-near[1],point[2]-near[2])>2.25||!hasLineOfSight(room,origin,point))continue;
    const prev=room.suppressionProgress.get(target.id)??{value:0,lastAt:now};
    const decayed=Math.max(0,prev.value-Math.max(0,now-prev.lastAt)*.022);
    const value=Math.min(100,decayed+22);
    room.suppressionProgress.set(target.id,{value,lastAt:now});
    if(value>=100&&(room.suppressionUntil.get(target.id)??0)<=now){
      const until=now+820;room.suppressionUntil.set(target.id,until);
      room.suppressionProgress.set(target.id,{value:0,lastAt:now});
      if(target.isBot){const ai=room.bots.get(target.id)?.ai;if(ai)ai.nextShotAt=Math.max(ai.nextShotAt,now+340);}
      else io.to(target.id).emit("message",{t:"suppressionStatus",durationMs:820} as S2C);
      // No HUD gauge for suppression: the suppressed target itself carries the
      // visible cue, which is all the shooter needs to confirm the burst landed.
      io.to(room.id).emit("message",{t:"equipmentStatusFx",effect:"stun",victimId:target.id,durationMs:820} as S2C);
    }
  }
}
function smokeBlocksSight(room:Room,from:Vec3,to:Vec3,now=Date.now()){
  const seg=[to[0]-from[0],to[1]-from[1],to[2]-from[2]],len2=seg[0]*seg[0]+seg[1]*seg[1]+seg[2]*seg[2];
  for(const [id,cloud] of room.smokeClouds){
    if(cloud.expiresAt<=now){room.smokeClouds.delete(id);continue;}
    const t=len2?Math.max(0,Math.min(1,((cloud.pos[0]-from[0])*seg[0]+(cloud.pos[1]-from[1])*seg[1]+(cloud.pos[2]-from[2])*seg[2])/len2)):0;
    const near=[from[0]+seg[0]*t,from[1]+seg[1]*t,from[2]+seg[2]*t];
    if(Math.hypot(cloud.pos[0]-near[0],cloud.pos[1]-near[1],cloud.pos[2]-near[2])<cloud.radius)return true;
  }
  return false;
}

function purgePlayerStateFromRoom(room: Room, playerId: string): void {
  const pendingRespawn = room.respawnTimers.get(playerId);
  if (pendingRespawn !== undefined) {
    clearTimeout(pendingRespawn as unknown as ReturnType<typeof setTimeout>);
    room.respawnTimers.delete(playerId);
  }
  room.awaitingRespawn.delete(playerId);
  room.players.delete(playerId);
  room.sockets.delete(playerId);
  room.scores.delete(playerId);
  room.assists.delete(playerId);
  room.damageContributions.delete(playerId);
  for (const contributors of room.damageContributions.values()) {
    contributors.delete(playerId);
  }
  room.tagConfirmations.delete(playerId);
  room.tagDenials.delete(playerId);
  room.loadouts.delete(playerId);
  room.pendingLoadouts.delete(playerId);
  room.playerKeys.delete(playerId);
  room.orbitalHolders.delete(playerId);
  room.downed.delete(playerId);
  room.survivalRanks.delete(playerId);
  room.survivalOffers.delete(playerId);
  room.survivalSelfReviveUntil.delete(playerId);
  room.survivalSelfReviveUsedWave.delete(playerId);
  room.survivalRerolls.delete(playerId);
  room.survivalLastKillAt.delete(playerId);
  room.survivalLastHeadshotKillAt.delete(playerId);
  room.gungameProgress.delete(playerId);
  room.sprintState.delete(playerId);
  room.sprintLastAt.delete(playerId);
  room.environmentCooldown.delete(playerId);
  room.specialHeat.delete(playerId);
  room.cdpHits.delete(playerId);
  room.chronoAnchors.delete(playerId);
  room.cryoSlowUntil.delete(playerId);
  room.playerMechs.delete(playerId);
  room.adsStartedAt.delete(playerId);
  room.lastMotionAt.delete(playerId);
  room.smartTags.delete(playerId);
  room.hellfireUntil.delete(playerId);
  room.boltReadyAt.delete(playerId);
  room.boltCharges.delete(playerId);
  room.poison.delete(playerId);
  room.burning.delete(playerId);
  room.equipmentCharges.delete(playerId);
  room.equipmentLastAt.delete(playerId);
  room.equipmentRechargeAt.delete(playerId);
  room.equipmentFlashUntil.delete(playerId);
  room.specialFlashAt.delete(playerId);
  room.suppressionProgress.delete(playerId);
  room.suppressionUntil.delete(playerId);
  room.bayonetChargeAt.delete(playerId);
  room.bayonetCharges.delete(playerId);
  room.equipmentAdsBlockedUntil.delete(playerId);
  room.quickMeleeAt.delete(playerId);
  room.throwingKnives.delete(playerId);
  room.reloadingPlayers.delete(playerId);
  room.autoBloom.delete(playerId);
  room.shotPosture.delete(playerId);
  room.lastDamagedAt.delete(playerId);
  room.burstState.delete(playerId);
  room.hardpointPlayerObjectiveMs.delete(playerId);
  room.searchDestroyPlayerActions.delete(playerId);
  room.frontierAmmoRemaining?.delete(playerId);
  playerStepByRoom.get(room)?.delete(playerId);
  const keyPrefix = playerId + ":";
  for (const key of [...room.wonderCharges.keys()]) {
    if (key.startsWith(keyPrefix)) room.wonderCharges.delete(key);
  }
  for (const key of [...room.akimboLastHandShot.keys()]) {
    if (key.startsWith(keyPrefix)) room.akimboLastHandShot.delete(key);
  }
  for (const key of [...room.specialAmmo.keys()]) {
    if (key.startsWith(keyPrefix)) room.specialAmmo.delete(key);
  }
  delete room.mapVotes?.[playerId];
  room.resultsReady?.delete(playerId);
}

/**
 * Unified room-departure cleanup used by `disconnect`, `leaveRoom`,
 * `leaveMatch`, and cross-room transitions (`createRoom`/`joinRoom`).
 * Ensures CTF flags, S&D bombs, bayonet charges, mines, timers, and all
 * per-player state maps are always released consistently.
 */
function removePlayerFromRoom(socket: any): void {
  const roomId = socketToRoom.get(socket.id);
  if (!roomId) return;
  socketToRoom.delete(socket.id);

  const room = rooms.get(roomId);
  if (!room) {
    socket.leave?.(roomId);
    return;
  }
  if (room.hostSocketId === socket.id) {
    disbandRoom(room, "The host left the room. Returning to the server browser.");
    return;
  }

  const departingPos = [...(room.players.get(socket.id)?.pos ?? [0, 0, 0])] as Vec3;
  if (room.mode === "ctf") dropCarriedFlag(room, socket.id, departingPos);
  if (room.mode === "searchdestroy" && room.searchDestroyState) {
    releaseSearchDestroyPlayer(room.searchDestroyState, socket.id, departingPos);
  }
  if (room.bayonetCharges.has(socket.id)) finishServerBayonetCharge(room, socket.id, "end");
  removeMinesOwnedBy(room, socket.id);
  purgePlayerStateFromRoom(room, socket.id);
  if (room.survivalOffers.size === 0) room.survivalUpgradeDeadline = null;
  if (room.players.size === 0) room.survivalMenuPaused = false;

  socket.leave?.(roomId);
  scheduleEmptyRoomCleanup(room);
  broadcastRoomStatus(room);
  if (room.state === "lobby") {
    if (room.players.size === 0) {
      endMatch(room);
    } else {
      broadcastLobbySnapshot(room);
    }
  } else if (room.state === "playing") {
    if (room.fillWithBots && !room.ended && room.mode !== "survival") {
      spawnBots(room);
    }
    if (room.players.size === 0 && !room.ended) {
      endMatch(room);
    }
  }
}

// ---- Connection handling ----------------------------------------------------
io.on("connection", (socket) => {
  socket.on("ping", (timestamp?: number) => {
    socket.emit("pong", typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp : Date.now());
  });
  socket.on("message", async (msg: C2S) => {
    if (!msg || typeof msg !== "object" || typeof (msg as { t?: unknown }).t !== "string") return;
    if (!socketMsgLimiter.consume(socket.id).allowed) return;
    try {
      await handle(socket, msg);
    } catch (e) {
      console.error("msg error", e);
    }
  });
  socket.on("disconnect", () => {
    removePlayerFromRoom(socket);
  });
});

/** Multiplayer progression guard. Socket packets are not proof that a level
 * was earned or that Well Prepared is selected in a saved loadout.
 */
async function validatedMatchLoadout(playerKey: string, requested: LoadoutWire): Promise<LoadoutWire> {
  const player = await getOrCreatePlayer(playerKey);
  const wonderUnlocks=await db.wonderUnlock.findMany({where:{playerId:player.id},select:{weaponId:true}});
  const resolved = resolveMatchLoadout({...player,wonderUnlocks}, requested);
  const purchases = await db.careerShopPurchase.findMany({where:{playerId:player.id},select:{itemKey:true}});
  const owned = cosmeticShopOwnership(purchases.map(p=>p.itemKey));
  // Match sockets cannot spoof paid Wonder modules, finish or elimination effects.
  const wonderId=resolved.wonderWeaponId??"";
  const setup=parseWeaponSetups(player.loadout?.weaponSetups)[wonderId];
  const keys=new Set(purchases.map(p=>p.itemKey));
  const wonderModuleId=setup?.moduleId&&validWonderModule(wonderId,setup.moduleId)&&keys.has("module_"+setup.moduleId)?setup.moduleId:"";
  const wonderSkinId=setup?.skin&&validWonderFinish(wonderId,setup.skin)&&keys.has(setup.skin+"_"+wonderId)?setup.skin:"";
  const wonderKillEffectId=setup?.killEffectId&&validWonderKillEffect(wonderId,setup.killEffectId)&&keys.has(setup.killEffectId+"_"+wonderId)?setup.killEffectId:"";
  // Match sockets cannot supply cosmetic IDs they did not purchase.
  return {
    wonderModuleId,wonderSkinId,wonderKillEffectId,
    ...resolved,
    primaryReticleId:owned.includes(resolved.primaryReticleId??"classic")?resolved.primaryReticleId:"classic",
    secondaryReticleId:owned.includes(resolved.secondaryReticleId??"classic")?resolved.secondaryReticleId:"classic",
    primaryCharmId:owned.includes(resolved.primaryCharmId??"none")&&weaponSupportsCharm(weaponById(resolved.weaponId))?resolved.primaryCharmId:"none",
    secondaryCharmId:owned.includes(resolved.secondaryCharmId??"none")&&weaponSupportsCharm(weaponById(resolved.secondaryWeaponId??"pistol_side"))?resolved.secondaryCharmId:"none",
    meleeCharmId:"none",
  };
}

async function handle(socket: any, msg: C2S) {
  const pauseRoom=rooms.get(socketToRoom.get(socket.id)??"");
  if(pauseRoom?.mode==="survival"&&pauseRoom.state==="playing"&&
      survivalPauseActive(pauseRoom.players.size,pauseRoom.survivalOffers.size,pauseRoom.survivalMenuPaused)&&
      !["chooseSurvivalUpgrade","rerollSurvivalUpgrade","setSurvivalPause","leaveRoom","leaveMatch","chat","queueLoadout"].includes(msg.t))
    return; // Ignore client state/shot/equipment intents during an authoritative pause.
  if (pauseRoom && pauseRoom.state !== "playing" &&
      !["listRooms","createRoom","joinRoom","startMatch","voteMap","readyNextRound","leaveRoom","leaveMatch","chat"].includes(msg.t)) return;
  switch (msg.t) {
    case "voteMap": {
      if (!pauseRoom || pauseRoom.state === "playing" || !pauseRoom.players.has(socket.id)) return;
      const candidates = pauseRoom.mapCandidates ?? roomMapCandidates(pauseRoom.mode,pauseRoom.map.id,pauseRoom.teamSize,pauseRoom.roundNumber,pauseRoom.config.operationId,pauseRoom.players.size,pauseRoom.capacity===2?2:1);
      if (!candidates.includes(msg.mapId)) return;
      (pauseRoom.mapVotes ??= {})[socket.id] = msg.mapId;
      broadcastRoomStatus(pauseRoom);
      break;
    }
    case "readyNextRound": {
      if (pauseRoom?.state !== "ended" || !pauseRoom.players.has(socket.id)) return;
      (pauseRoom.resultsReady ??= new Set()).add(socket.id);
      broadcastRoomStatus(pauseRoom);
      break;
    }
    case "leaveMatch": {
      removePlayerFromRoom(socket);
      break;
    }
    case "respawnRequest": {
      // The player clicked the death-screen prompt. Ignored unless the server
      // itself decided their respawn delay is over.
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      const p = room?.players.get(socket.id);
      if (!room || !p || p.isBot || p.alive || !room.awaitingRespawn.has(p.id)) return;
      if (room.state !== "playing") { room.awaitingRespawn.delete(p.id); return; }
      performRespawn(room, p);
      break;
    }
    case "state": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room) return;
      // Ignore movement updates while the room is in lobby state (no match running).
      if (room.state !== "playing") return;
      const p = room.players.get(socket.id);
      if (!p || !p.alive) return;
      if (typeof msg.yaw !== "number" || !Number.isFinite(msg.yaw) || typeof msg.pitch !== "number" || !Number.isFinite(msg.pitch)) return;
      const moveNow=Date.now();
      const bayonetCharge=room.bayonetCharges.get(socket.id);
      if(bayonetCharge)p.yaw=clampBayonetChargeYaw(bayonetCharge.yaw,msg.yaw,BAYONET_CHARGE_TURN_LIMIT);
      if(!room.downed.has(socket.id)){
       const rawElapsed = Math.max(16, moveNow - (room.lastMotionAt.get(socket.id) ?? moveNow - 50));
       let next = clampToArena(room, msg.pos, p.pos);
       next = clampPlayerMovementStep(p.pos, next, rawElapsed);
       const activeMech=room.playerMechs.get(socket.id);
       if(activeMech){
         const tuning=mechTuning(activeMech.moduleId);
         const elapsed=Math.min(200,Math.max(16,moveNow-(room.lastMotionAt.get(socket.id)??moveNow-50)));
         const maxStep=elapsed*.006*tuning.movement+.1;
         const dx=next[0]-p.pos[0],dz=next[2]-p.pos[2],dist=Math.hypot(dx,dz);
         if(dist>maxStep){next=[p.pos[0]+dx*maxStep/dist,p.pos[1],p.pos[2]+dz*maxStep/dist];}
         if(next[1]>p.pos[1]+.25)next[1]=p.pos[1]; // no mech jumping
       }else if((room.cryoSlowUntil.get(socket.id)??0)>moveNow){
         const elapsed=Math.min(200,Math.max(16,moveNow-(room.lastMotionAt.get(socket.id)??moveNow-50)));
         const dx=next[0]-p.pos[0],dz=next[2]-p.pos[2],dist=Math.hypot(dx,dz),maxStep=elapsed*.006*CRYO_SLOW_FACTOR+.1;
         if(dist>maxStep)next=[p.pos[0]+dx*maxStep/dist,next[1],p.pos[2]+dz*maxStep/dist];
       }
       const factor=sludgeMovementFactor(p.pos,p.team,moveNow,[...room.wonderFields.values()],isFreeForAllMode(room.mode));
       if(factor<1){
        const elapsed=Math.min(250,Math.max(16,moveNow-(room.lastMotionAt.get(socket.id)??moveNow-50)));
        const maxTravel=elapsed*.0035+.15;
        const dx=next[0]-p.pos[0],dz=next[2]-p.pos[2],distance=Math.hypot(dx,dz);
        if(distance>maxTravel){const t=maxTravel/distance;next=[p.pos[0]+dx*t,next[1],p.pos[2]+dz*t];}
       }
       let bayonetStoppedByObject=false;
       if(bayonetCharge){
         const elapsed=Math.max(16,moveNow-(room.lastMotionAt.get(socket.id)??moveNow-50));
         const dx=next[0]-p.pos[0],dz=next[2]-p.pos[2],projection=dx*bayonetCharge.dir[0]+dz*bayonetCharge.dir[2];
         const maxStep=elapsed*.017+0.08,step=Math.max(0,Math.min(maxStep,projection));
         const chargeNext:[number,number,number]=[
           p.pos[0]+bayonetCharge.dir[0]*step,p.pos[1],p.pos[2]+bayonetCharge.dir[2]*step];
         // A charge into a wall/cover stops on the spot and enters its cooldown;
         // it never slides along geometry for the remaining charge window.
         bayonetStoppedByObject=step<maxStep*.32;
         next=chargeNext;
       }
       const moved=Math.hypot(next[0]-p.pos[0],next[2]-p.pos[2]);
       const movementElapsed=Math.max(16,moveNow-(room.lastMotionAt.get(socket.id)??moveNow-50));
       room.shotPosture.set(socket.id,{
         movingFast:moved/movementElapsed>0.002,
         airborne:Math.abs(next[1]-p.pos[1])>0.08,
         at:moveNow,
       });
       p.pos=next;
       if(bayonetCharge){
         const hit=applyMeleeStrike(room,p,bayonetCharge.weaponId,moveNow,weaponById(bayonetCharge.weaponId).name+" · Bayonet Charge",100);
         if(hit)finishServerBayonetCharge(room,p.id,"hit");
         else if(bayonetStoppedByObject)finishServerBayonetCharge(room,p.id,"end");
         else if(moveNow>=bayonetCharge.expiresAt)finishServerBayonetCharge(room,p.id,"end");
       }

       if (!room.ended && room.preMatchCountdown <= 0 && lavaAt(room.map.environment, next)) {
         applyDamage(room, "world", p, p.health, false, LAVA_DEATH_SOURCE);
         break;
       }
       if(moved>.08 && !room.downed.has(socket.id) &&
           room.loadouts.get(socket.id)?.perkId!=="silent_steps"){
         let steps=playerStepByRoom.get(room);
         if(!steps){steps=new Map();playerStepByRoom.set(room,steps);}
         if(moveNow-(steps.get(socket.id)??0)>(msg.sprinting?280:390)){
           steps.set(socket.id,moveNow);
           publishBotNoise(room,{sourceId:p.id,pos:p.pos,at:moveNow,kind:"footstep",sprinting:!!msg.sprinting});
         }
       }
      }
      room.lastMotionAt.set(socket.id,moveNow);
      const canAds=!isTaserAdsBlocked(room.equipmentAdsBlockedUntil.get(socket.id)??0,moveNow);
      const aimLoadout=room.loadouts.get(socket.id);
      const aimGrip=room.mode === "gungame"
        ? room.gungameAttachments[p.weaponId]?.grip
        : aimLoadout?.secondaryWeaponId===p.weaponId
          ? aimLoadout.secondaryAttachments?.grip : aimLoadout?.attachments?.grip;
      const aiming=canAds && !!msg.aiming && !msg.sprinting &&
        !(room.mode!=="gungame" && isFanHammer(p.weaponId,aimGrip));
      if(aiming){if(!room.adsStartedAt.has(socket.id))room.adsStartedAt.set(socket.id,moveNow);}else room.adsStartedAt.delete(socket.id);
      tickFlashBreacher(room,p,moveNow);
      const activeSprint=!room.playerMechs.has(socket.id) && !room.downed.has(socket.id) && (room.bayonetCharges.has(socket.id)||(!bayonetCharge&&!!msg.sprinting));
      room.sprintState.set(socket.id,activeSprint);
      if(activeSprint)room.sprintLastAt.set(socket.id,moveNow);
      p.riotShieldRaised=p.weaponId===RIOT_SHIELD_ID && aiming && !msg.reloading && !msg.sprinting && (p.riotShieldHp??RIOT_SHIELD_HP)>0 && moveNow-(room.quickMeleeAt.get(socket.id)??0)>=riotBashProfile().swingMs;
      p.yaw = room.bayonetCharges.has(socket.id)?clampBayonetChargeYaw(room.bayonetCharges.get(socket.id)!.yaw,msg.yaw,BAYONET_CHARGE_TURN_LIMIT):msg.yaw;
      p.pitch = msg.pitch;
      // Server-owned Deadlock tags: ADS continuously acquires up to three
      // exposed opponents; markers survive releasing ADS for 4.5 seconds.
      if(p.weaponId==="wonder_deadlock"){
        const prev=(room.smartTags.get(socket.id)??[]).filter(t=>t.expiresAt>moveNow);
        if(aiming && moveNow-(room.adsStartedAt.get(socket.id)??moveNow)>=250){
          const cp=Math.cos(p.pitch);
          const dir:Vec3=[Math.sin(p.yaw)*cp,Math.sin(p.pitch),Math.cos(p.yaw)*cp];
          const origin:Vec3=[p.pos[0],p.pos[1]+EYE_HEIGHT,p.pos[2]];
          const options=allCombatants(room).filter(x=>x.id!==socket.id)
            .map(x=>({id:x.id,pos:x.pos,alive:x.alive,team:x.team,
              protected:!!x.spawnProtectedUntil&&x.spawnProtectedUntil>moveNow}));
          for(const target of selectSmartTargets(origin,dir,options,p.team,
            isFreeForAllMode(room.mode)||room.config.friendlyFire===true,
            weaponById(p.weaponId).stats.range,
            point=>hasLineOfSight(room,origin,[...point] as Vec3))){
            const existing=prev.findIndex(t=>t.id===target.id);
            if(existing>=0)prev[existing].expiresAt=moveNow+SMART_TAG_MS;
            else if(prev.length<SMART_MAX_TAGS)prev.push({id:target.id,expiresAt:moveNow+SMART_TAG_MS});
          }
        }
        room.smartTags.set(socket.id,prev);
      }else room.smartTags.delete(socket.id);
      break;
    }
    case "collectScavenger": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room || room.state !== "playing") return;
      const p = room.players.get(socket.id);
      const drop = room.scavengerDrops.get(msg.id);
      if (!p || !drop || !canCollectScavengerDrop({
        now: Date.now(), expiresAt: drop.expiresAt,
        distance: Math.hypot(p.pos[0] - drop.pos[0], p.pos[2] - drop.pos[2]),
        alive: p.alive, perkId: room.loadouts.get(p.id)?.perkId,
        collectorId: p.id, ownerId: drop.ownerId,
        mode: room.mode, collectorTeam: p.team, defeatedTeam: drop.ownerTeam,
      })) return;
      room.scavengerDrops.delete(msg.id);
      io.to(drop.ownerId).emit("message", { t: "scavengerRemove", id: msg.id } as S2C);
      io.to(socket.id).emit("message", { t: "scavengerCollected", id: msg.id } as S2C);
      break;
    }
    case "useEquipment": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room || !room.players.has(socket.id)) return;
      if(room.mode==="frontier"){socket.emit("message",{t:"equipmentRejected",reason:"Frontier rules disable tactical equipment."} as S2C);return;}
      const left = serverUseEquipment(room, socket.id);
      // A rejected intent also corrects the client's predicted ammo count.
      const remaining = left ?? (room.equipmentCharges.get(socket.id) ??
        equipmentById(room.loadouts.get(socket.id)?.equipmentId).charges);
      socket.emit("message", { t: "equipmentState", remaining, nextRechargeMs:Math.max(0,(room.equipmentRechargeAt.get(socket.id)??0)-Date.now()) } as S2C);
      break;
    }
    case "quickMelee": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room || room.state !== "playing" || room.ended || room.preMatchCountdown > 0 || room.mode === "gungame") return;
      const p = room.players.get(socket.id);
      if (!p?.alive || room.downed.has(socket.id)) return;
      const requestedMelee=room.loadouts.get(socket.id)?.meleeWeaponId;
      const shieldBash=p.weaponId===RIOT_SHIELD_ID && (p.riotShieldHp??RIOT_SHIELD_HP)>0;
      const meleeId=shieldBash?RIOT_SHIELD_ID:room.orbitalHolders.has(socket.id)?ORBITAL_REAPER_ID:(requestedMelee===ORBITAL_REAPER_ID?"knife_tactical":requestedMelee??"knife_tactical");
      const weapon=weaponById(meleeId);
      if(weapon.category!=="melee" && !shieldBash)return;
      const attack=shieldBash?riotBashProfile():quickMeleeProfile(weapon.stats,meleeId);
      const now = Date.now();
      if(isThrowingKnife(meleeId)&&!shieldBash){
        if(now-(room.quickMeleeAt.get(socket.id)??0)<attack.cooldownMs||
           now-p.lastShotAt<attack.cooldownMs)return;
        const dir=dirFromYawPitch(p.yaw,p.pitch);
        if(!throwKnifeFrom(room,p,[p.pos[0],p.pos[1]+EYE_HEIGHT,p.pos[2]],dir,now))return;
        room.quickMeleeAt.set(socket.id,now);
        break;
      }
      if (now - (room.quickMeleeAt.get(socket.id) ?? 0) < attack.cooldownMs ||
          (p.weaponId===meleeId && now - p.lastShotAt < attack.cooldownMs)) return;
      room.quickMeleeAt.set(socket.id, now);
      if(shieldBash)p.riotShieldRaised=false;
      if(p.weaponId===meleeId)p.lastShotAt=now;
      clearSpawnProtection(room, p);
      applyMeleeStrike(room,p,meleeId,now);
      break;
    }
    case "harbingerDesignate": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      const player=room?.players.get(socket.id);
      if(!room||room.state!=="playing"||room.ended||!player?.alive||player.weaponId!=="wonder_harbinger")break;
      const drone=[...room.harbingerDrones.values()].find(d=>d.ownerId===socket.id&&d.expiresAt>Date.now());
      if(!drone)break;
      const origin:Vec3=[player.pos[0],player.pos[1]+EYE_HEIGHT,player.pos[2]];
      const dir=dirFromYawPitch(player.yaw,player.pitch);
      const candidates=harbingerTargets(origin,player.id,player.team,room.mode,
        allCombatants(room).map(c=>({id:c.id,pos:c.pos,team:c.team,alive:c.alive,protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>Date.now()})),
        32,to=>hasLineOfSight(room,origin,[...to] as Vec3));
      const target=candidates.find(c=>{
        const v=normalize([c.pos[0]-origin[0],c.pos[1]+1-origin[1],c.pos[2]-origin[2]]);
        return v[0]*dir[0]+v[1]*dir[1]+v[2]*dir[2]>.97;
      });
      if(target)drone.priorityId=target.id;
      break;
    }
    case "deployTurret": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      const player = room?.players.get(socket.id);
      const denied = (reason: string) =>
        io.to(socket.id).emit("message", { t: "turretRejected", reason } as S2C);
      if (!room || room.state !== "playing" || room.ended || room.preMatchCountdown > 0 ||
          !player?.alive || room.downed.has(socket.id)) {
        denied("Deployment is unavailable right now");
        break;
      }
      if (player.weaponId !== "wonder_turret") {
        denied("Bullet Spitter is not currently equipped");
        break;
      }
      const now = Date.now();
      const weapon = weaponById(player.weaponId);
      const key = socket.id + ":" + weapon.id;
      // If a room is recovered without state, initialize it empty, not ready.
      const state = room.wonderCharges.get(key) ?? drainedWonderCharges(weapon.wonder!,now);
      room.wonderCharges.set(key,state);
      const charged = spendWonderCharge(state, weapon.wonder!, now);
      if (!charged) {
        denied("Bullet Spitter has not recharged");
        break;
      }
      room.wonderCharges.set(key, charged);
      player.lastShotAt = now;
      clearSpawnProtection(room, player);
      placePlayerTurret(room, player, socket.id, now);
      break;
    }
    case "enterMech": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      const p=room?.players.get(socket.id);
      if(!room||room.state!=="playing"||room.ended||!p?.alive||room.playerMechs.has(socket.id)||room.downed.has(socket.id))break;
      const drop=room.mechDrops.get(msg.dropId);
      if(!drop||!drop.landed||drop.enteredBy||drop.expiresAt<=Date.now()||
          Math.hypot(p.pos[0]-drop.pos[0],p.pos[2]-drop.pos[2])>3.2||
          Math.abs(p.pos[1]-drop.pos[1])>2)break;
      if(room.mode==="ctf"&&(room.flags.red.carrierId===p.id||room.flags.blue.carrierId===p.id))break;
      const tuning=mechTuning(drop.moduleId),now=Date.now();
      drop.enteredBy=p.id;
      drop.expiresAt=now+JUGGERNAUT_ACTIVE_MS*wonderModuleEffects("wonder_juggernaut",drop.moduleId).durationMul;
      const mech={dropId:drop.id,moduleId:drop.moduleId,armor:tuning.armor,minigunAmmo:tuning.minigunAmmo,
        secondaryAmmo:tuning.secondaryAmmo,enteredAt:now,lastPrimaryAt:0,lastSecondaryAt:0,
        spinAt:now,expiresAt:drop.expiresAt};
      room.playerMechs.set(p.id,mech);
      p.pos=[...drop.pos];
      io.to(room.id).emit("message",{t:"mechEntered",id:drop.id,playerId:p.id,armor:mech.armor,
        minigunAmmo:mech.minigunAmmo,secondaryAmmo:mech.secondaryAmmo,moduleId:drop.moduleId} as S2C);
      break;
    }
    case "exitMech": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      const player=room?.players.get(socket.id);
      const mech=room?.playerMechs.get(socket.id);
      if(!room||room.state!=="playing"||room.ended||!player?.alive||!mech)break;
      room.playerMechs.delete(socket.id);
      room.mechDrops.delete(mech.dropId); // consumed, never available for re-entry
      io.to(room.id).emit("message",{t:"mechDestroyed",id:mech.dropId,playerId:socket.id} as S2C);
      break;
    }
    case "mechShot": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      const p=room?.players.get(socket.id),mech=room?.playerMechs.get(socket.id);
      if(!room||room.state!=="playing"||room.ended||room.preMatchCountdown>0||!p?.alive||!mech)break;
      const now=Date.now(),tuning=mechTuning(mech.moduleId);
      if(now>=mech.expiresAt||![...msg.origin,...msg.dir].every(Number.isFinite)||
         Math.hypot(msg.origin[0]-p.pos[0],msg.origin[1]-p.pos[1],msg.origin[2]-p.pos[2])>3||
         Math.abs(Math.hypot(...msg.dir)-1)>.2)break;
      const dir=normalize(msg.dir);
      if(msg.mode==="minigun"){
        if(mech.minigunAmmo<=0||now-mech.lastPrimaryAt<1000/JUGGERNAUT_MINIGUN_RATE*.9)break;
        if(now-mech.lastPrimaryAt>450)mech.spinAt=now;
        mech.lastPrimaryAt=now;
        if(now-mech.spinAt<tuning.minigunSpinupMs)break;
        mech.minigunAmmo--;
        const d=normalize(add(dir,randSpread(.028)));
        const hit=fireRay(room,socket.id,msg.origin,d,"wonder_juggernaut",70);
        if(hit)applyDamage(room,socket.id,hit.victim,tuning.minigunDamage,hit.head,"wonder_juggernaut",hit.shield);
      }else{
        const isSwarm=tuning.secondary==="swarm";
        const rate=isSwarm?JUGGERNAUT_SWARM_RATE:JUGGERNAUT_SHOTGUN_RATE;
        if(mech.secondaryAmmo<=0||now-mech.lastSecondaryAt<1000/rate*.9)break;
        mech.lastSecondaryAt=now;mech.secondaryAmmo--;
        if(isSwarm){
          const point=serverBoltLanding(room,socket.id,msg.origin,dir,40);
          for(const target of allCombatants(room)){
            if(!target.alive||(!blastCanDamage(socket.id,p.team,target.id,target.team,room.mode)))continue;
            const dist=Math.hypot(target.pos[0]-point[0],target.pos[1]+1-point[1],target.pos[2]-point[2]);
            if(dist>6||!hasLineOfSight(room,point,[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
            applyDamage(room,socket.id,target,82*Math.max(.15,1-dist/6),false,"wonder_juggernaut");
          }
          blastMaterialCover(room,point,6,82,"launcher_swarm");
        }else for(let k=0;k<tuning.shotgunPellets;k++){
          const d=normalize(add(dir,randSpread(.135)));
          const hit=fireRay(room,socket.id,msg.origin,d,"wonder_juggernaut",17);
          if(hit)applyDamage(room,socket.id,hit.victim,tuning.shotgunDamage,hit.head,"wonder_juggernaut",hit.shield);
          if(room.ended)break;
        }
      }
      clearSpawnProtection(room,p);
      publishBotNoise(room,{sourceId:p.id,pos:p.pos,at:now,kind:"gunshot",suppressed:false});
      io.to(room.id).emit("message",{t:"mechShotFx",attackerId:p.id,
        mode:msg.mode==="minigun"?"minigun":tuning.secondary,origin:msg.origin,dir} as S2C);
      io.to(p.id).emit("message",{t:"mechAmmo",armor:mech.armor,minigunAmmo:mech.minigunAmmo,secondaryAmmo:mech.secondaryAmmo} as S2C);
      break;
    }
    case "modeInteract": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");const player=room?.players.get(socket.id);const state=room?.searchDestroyState;
      if(!room||room.mode!=="searchdestroy"||!player||!state)return;
      const sites:SearchDestroySite[]=searchDestroySitesForMap(room.map.id,room.map.size);
      const event=applySearchDestroyAction(state,{kind:msg.action,playerId:player.id,team:player.team as "red"|"blue",pos:player.pos,alive:player.alive,siteId:msg.siteId},sites,Date.now());
      if(event?.type==="planted"||event?.type==="defused"){
        const stats=room.searchDestroyPlayerActions.get(player.id)??{plants:0,defuses:0};
        if(event.type==="planted")stats.plants++;else stats.defuses++;
        room.searchDestroyPlayerActions.set(player.id,stats);
      }
      if(event?.type==="planted"){
        // Plant confirmation is global; only the attacking side receives the site id.
        for(const viewer of room.players.values()){
          const visibleEvent=viewer.team===state.attackerTeam
            ? event
            : {type:"planted" as const,playerId:event.playerId,detonatesAt:event.detonatesAt};
          io.to(viewer.id).emit("message",{t:"modeEvent",event:visibleEvent} as S2C);
        }
      }else if(event)io.to(room.id).emit("message",{t:"modeEvent",event} as S2C);
      break;
    }
    case "bayonetCharge": {
      const room=rooms.get(socketToRoom.get(socket.id)??""),p=room?.players.get(socket.id);
      if(!room||!p||!p.alive||room.state!=="playing"||!(room.sprintState.get(p.id)||(Date.now()-(room.sprintLastAt.get(p.id)??0)<350))||p.weaponId!==msg.weaponId||room.mode==="gungame"||room.bayonetCharges.has(p.id))return;
      if(![...msg.origin,...msg.dir].every(Number.isFinite)||Math.hypot(msg.origin[0]-p.pos[0],msg.origin[1]-p.pos[1],msg.origin[2]-p.pos[2])>3||Math.hypot(...msg.dir)<.8||Math.hypot(...msg.dir)>1.2)return;
      const chargeDir=normalize(msg.dir),expectedDir=[Math.sin(p.yaw),0,Math.cos(p.yaw)];
      if(chargeDir[0]*expectedDir[0]+chargeDir[2]*expectedDir[2]<Math.cos(BAYONET_CHARGE_TURN_LIMIT))return;
      const weapon=weaponById(p.weaponId),atts=attachmentForActiveWeapon(room,p,p.weaponId),now=Date.now();
      if(weapon.category!=="assault"||atts?.grip!=="grip_bayonet_charge"||now-(room.bayonetChargeAt.get(p.id)??0)<BAYONET_CHARGE_COOLDOWN_MS)return;
      const perk=room.loadouts.get(p.id)?.perkId,maxDuration=SPRINT_STAMINA.maximum/SPRINT_STAMINA.drainPerSecond/sprintDrainMultiplier(perk)*1000;
      const charge={weaponId:weapon.id,dir:chargeDir as Vec3,yaw:p.yaw,from:[...p.pos] as Vec3,startedAt:now,expiresAt:now+maxDuration};
      room.bayonetCharges.set(p.id,charge);room.sprintState.set(p.id,true);p.yaw=charge.yaw;
      io.to(room.id).emit("message",{t:"bayonetChargeFx",phase:"start",playerId:p.id,from:charge.from,yaw:charge.yaw,weaponId:weapon.id,attachmentId:"grip_bayonet_charge"} as S2C);
      break;
    }
    case "bayonetChargeEnd": {
      const room=rooms.get(socketToRoom.get(socket.id)??""),p=room?.players.get(socket.id);
      if(!room||!p||!room.bayonetCharges.has(p.id)||p.weaponId!==msg.weaponId)return;
      const charge=room.bayonetCharges.get(p.id)!;
      // "blocked" is self-reported (ran into geometry) and may arrive early;
      // "exhausted" is only valid once the stamina window has actually run out.
      if(msg.reason==="blocked"){finishServerBayonetCharge(room,p.id,"end");break;}
      if(msg.reason!=="exhausted")return;
      if(Date.now()<charge.expiresAt-250)return;
      finishServerBayonetCharge(room,p.id,"end");
      break;
    }
    case "shot": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      const player=room?.players.get(socket.id);
      if(!room||!player)return;
      if(room.mode==="frontier"&&!frontierWeaponIdAllowed(msg.weaponId))return;
      fireServerShot(room,player,msg);
      break;
    }
    case "setSurvivalPause": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      if(room?.mode!=="survival"||room.state!=="playing"||room.ended||!room.players.has(socket.id))return;
      // Co-op Escape never freezes the other operative.
      room.survivalMenuPaused=room.players.size===1&&msg.paused===true;
      break;
    }
    case "chooseSurvivalUpgrade": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      if(room?.mode!=="survival"||room.state!=="playing"||room.ended||room.waveActive||room.prepLeft<=0)return;
      if(!room.players.has(socket.id))return;
      awardSurvivalUpgrade(room,socket.id,msg.upgradeId);
      break;
    }
    case "rerollSurvivalUpgrade": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      if(room?.mode!=="survival"||room.state!=="playing"||room.ended||room.waveActive||room.prepLeft<=0)return;
      const offer=room.survivalOffers.get(socket.id);
      if(!offer||offer.rerollsRemaining<=0)return;
      const ranks=room.survivalRanks.get(socket.id)??{};
      const choices=generateSurvivalUpgradeChoices(ranks,Math.random,offer.choices,
        survivalWaveMutators(room.config.survivalTier??"default",offer.wave).boss);
      const remaining=offer.rerollsRemaining-1;
      room.survivalRerolls.set(socket.id,remaining);
      room.survivalOffers.set(socket.id,{...offer,choices,rerollsRemaining:remaining});
      sendSurvivalOffer(room,socket.id);
      break;
    }
    case "reload": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room) return;
      if (room.state !== "playing") return;
      const player = room.players.get(socket.id);
      if (!player?.alive) return;
      const loadout = room.loadouts.get(socket.id);
      const magazine = loadout?.secondaryWeaponId === player.weaponId
        ? loadout.secondaryAttachments?.magazine : loadout?.attachments?.magazine;
      if (room.sprintState.get(socket.id) && loadout?.perkId !== "field_loader") return;
      if (usesWonderCharges(weaponById(player.weaponId)) || isThrowingKnife(player.weaponId)) return; // Never manually reload knives or Wonders.
      if(player.weaponId==="crossbow_reclaimer"&&magazine==="mag_bolt_heavy")
        return; // heavy bolts are never replenished by standard reload
      const reloadAtts = room.mode === "gungame"
        ? room.gungameAttachments[player.weaponId]
        : (loadout?.secondaryWeaponId === player.weaponId ? loadout.secondaryAttachments : loadout?.attachments);
      const special = weaponById(player.weaponId).special;
      const heatConfig = effectiveHeatConfig(weaponById(player.weaponId),reloadAtts ?? {sight:null,barrel:null,grip:null,magazine:null});
      // Heat cannons and heat CONVERSIONS both vent with R; the conversion
      // reload is the vent, so it must never fall through to a magazine reload.
      // A topped-out heat CONVERSION vents by itself. The client asks for this
      // explicitly, so the server never has to guess from timing alone.
      const autoVent = !!msg.auto;
      if (heatConfig) {
        const now = Date.now();
        const old = room.specialHeat.get(socket.id) ?? { ...freshHeat(), updatedAt: now, ventUntil: 0 };
        if (old.ventUntil > now) return;
        // A cannon (no belt) still needs stored heat to vent; a conversion only
        // does so when its gauge actually reached the top.
        if (autoVent ? (!old.locked && old.heat < heatConfig.overheatAt * 0.9) : old.heat <= 0) return;
        // Same curve the client uses: venting scales with stored heat, punishes
        // an overheat, and slows further with the Precision Charge emitter.
        const ventMs = heatVentDurationMs(heatConfig, old.heat / (heatConfig.overheatAt || 100), {
          precisionCharge: reloadAtts?.grip === "grip_precision_charge",
          perkMultiplier: loadout?.perkId === "quickdraw" ? 0.8 : 1,
        });
        room.specialHeat.set(socket.id, { ...old, ventUntil: now + ventMs });
      }
      const reloadStats = computeEffectiveStats(weaponById(player.weaponId),reloadAtts ?? {sight:null,barrel:null,grip:null,magazine:null});
      // A crossbow re-nocks instead of changing a magazine, and a retrieved
      // bolt makes that nock quicker. Timing it as an ordinary reload kept the
      // server's trigger locked for seconds after the client's own nock had
      // finished, so every follow-up bolt was silently dropped.
      const reloadWindow = playerReloadWindowMs({
        reloadSeconds: reloadStats.reloadTime,
        quickReloadSeconds: special?.kind === "bolt" ? special.quickReloadSeconds : undefined,
        bolt: special?.kind === "bolt",
        boltCharges: room.boltCharges.get(socket.id) ?? 0,
        modifiers: {
          frontier: room.mode === "frontier",
          perkMultiplier: reloadDurationMultiplier(loadout?.perkId),
          survivalMultiplier: room.mode === "survival"
            ? survivalReloadMultiplier(room.survivalRanks.get(socket.id)??{},Date.now()-(room.survivalLastKillAt.get(socket.id)??-Infinity)) : 1,
          akimboSingleHand: msg.frontierAkimboReloadCount === 1 &&
            room.mode === "frontier" && isAkimboWeapon(player.weaponId,reloadAtts?.grip),
        },
      });
      const reloadMs = reloadWindow.ms;
      if (special?.kind === "bolt") {
        // The reload spends the reclaimed bolt, exactly like the client, and
        // arms the nock: the shot handler spends it and asks for another.
        room.boltCharges.set(socket.id, Math.max(0, reloadWindow.chargesLeft));
        room.boltReadyAt.set(socket.id, Date.now() + reloadMs);
      }
      room.reloadingPlayers.set(socket.id,Date.now()+reloadMs);
      io.to(room.id).emit("message", { t: "reloadFx", playerId: socket.id } as S2C);
      break;
    }
    case "pickupWeapon": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      if(!room||room.mode!=="frontier"||room.state!=="playing")return;
      const player=room.players.get(socket.id),drop=room.droppedWeapons.get(msg.dropId);
      if(!player?.alive||!drop||Date.now()>=drop.expiresAt||
        Math.hypot(player.pos[0]-drop.pos[0],player.pos[2]-drop.pos[2])>2.25)return;
      const received=cloneFrontierLoadout(drop.loadout);
       room.loadouts.set(socket.id,received);
       const activeSlot=received.emptyPrimary?"secondary":"primary";
       const activeId=activeSlot==="secondary"?(received.secondaryWeaponId??"pistol_side"):received.weaponId;
       const activeAttachments=activeSlot==="secondary"?received.secondaryAttachments:received.attachments;
       player.weaponId=activeId;
       player.weaponSkinId=activeSlot==="secondary"?(received.secondaryWeaponSkinId??received.weaponSkinId):received.weaponSkinId;
       player.playerSkinId=received.playerSkinId??player.playerSkinId;
       player.charmId=activeSlot==="secondary"?(received.secondaryCharmId??"none"):(received.primaryCharmId??"none");
       player.nameplateId=received.nameplateId??"standard";
       const primaryMag=received.emptyPrimary?0:computeEffectiveStats(weaponById(received.weaponId),received.attachments).magSize;
       const secondaryMag=computeEffectiveStats(weaponById(received.secondaryWeaponId??"pistol_side"),received.secondaryAttachments??{sight:null,barrel:null,grip:null,magazine:null}).magSize;
       room.frontierAmmoRemaining??=new Map();
       const ammoRemaining=primaryMag+secondaryMag+frontierReserveAmmo(Math.max(primaryMag,secondaryMag)*3);
       room.frontierAmmoRemaining.set(socket.id,ammoRemaining);
       room.boltReadyAt.delete(socket.id);room.boltCharges.set(socket.id,0);
       room.droppedWeapons.delete(drop.id);
       io.to(room.id).emit("message",{t:"weaponPickup",id:drop.id,playerId:socket.id,weaponId:activeId,slot:activeSlot,skinId:player.weaponSkinId,attachments:activeAttachments,ammoRemaining,loadout:received} as S2C);
       break;
    }
    case "recoverBolt": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room || room.state !== "playing") return;
      const player = room.players.get(socket.id);
      const bolt = room.droppedBolts.get(msg.boltId);
      if (!player?.alive || !bolt || bolt.ownerId !== socket.id || Date.now() >= bolt.expiresAt) return;
      const special = weaponById("crossbow_reclaimer").special;
      if (special?.kind !== "bolt") return;
      const equipped=room.loadouts.get(socket.id);
      const arrowMag=equipped?.secondaryWeaponId==="crossbow_reclaimer"
        ? equipped?.secondaryAttachments?.magazine
        : equipped?.attachments?.magazine;
      if(arrowMag==="mag_bolt_quiver")return;
      if (Math.hypot(player.pos[0] - bolt.pos[0], player.pos[2] - bolt.pos[2]) > special.pickupRadius) return;
      room.droppedBolts.delete(bolt.id);
      const now = Date.now();
      if(arrowMag==="mag_bolt_heavy"){
        // The only source of additional heavy arrows is a retrieved arrow.
        room.boltCharges.set(socket.id,Math.min(2,(room.boltCharges.get(socket.id)??0)+1));
      }else if(Number.isFinite(room.boltReadyAt.get(socket.id))&&now<(room.boltReadyAt.get(socket.id)??0)){
        // Shorten a nock that has not finished yet; a spent or unarmed chamber
        // must not be re-armed by a pickup.
        room.boltReadyAt.set(socket.id,Math.min(room.boltReadyAt.get(socket.id)!,now+special.quickReloadSeconds*1000));
      }else{
        room.boltCharges.set(socket.id,Math.min(3,(room.boltCharges.get(socket.id)??0)+1));
      }
      io.to(room.id).emit("message", { t: "boltRecovered", id: bolt.id, ownerId: socket.id } as S2C);
      break;
    }
    case "queueFrontierLoadout": {
      const room=rooms.get(socketToRoom.get(socket.id)??"");
      if(!room||room.mode!=="frontier"||room.state!=="playing"||room.ended||!room.players.has(socket.id)||!isFrontierLoadoutPresetId(msg.presetId))return;
      const current=room.loadouts.get(socket.id);
      if(!current)return;
      const loadout=frontierSafeLoadout(frontierLoadoutForPreset(current,msg.presetId));
      const player=room.players.get(socket.id);
      // The join-time selector chooses the kit for this first life. Later
      // changes remain queued and are committed at the next respawn.
      const applyImmediately=!!player&&player.kills===0&&player.deaths===0;
      if(applyImmediately){
        room.pendingLoadouts.delete(socket.id);
        room.loadouts.set(socket.id,loadout);
        player.weaponId=loadout.emptyPrimary?(loadout.secondaryWeaponId??"pistol_side"):loadout.weaponId;
        player.weaponSkinId=loadout.weaponSkinId;
        player.playerSkinId=loadout.playerSkinId;
        player.charmId=loadout.primaryCharmId??"none";
        player.nameplateId=loadout.nameplateId??"standard";
        room.frontierAmmoRemaining??=new Map();
        const atts=loadout.secondaryWeaponId===player.weaponId?loadout.secondaryAttachments:loadout.attachments;
        const mag=computeEffectiveStats(weaponById(player.weaponId),atts).magSize;
        room.frontierAmmoRemaining.set(player.id,mag+frontierReserveAmmo(mag*3));
      }else{
        room.pendingLoadouts.set(socket.id,loadout);
      }
      socket.emit("message",{t:"loadoutQueued",loadout,applyImmediately} as S2C);
      break;
    }
    case "queueLoadout": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room || room.state !== "playing" || room.ended || room.mode === "gungame" || room.mode === "frontier") return;
      const playerKey = room.playerKeys.get(socket.id);
      if (!room.players.has(socket.id) || !playerKey) return;
      // The packet is untrusted: check ownership, perks, skins and attachments
      // against the same authoritative validation as match joining.
      const validated = await validatedMatchLoadout(playerKey, msg.loadout);
      const loadout = validated;
      if (!room.players.has(socket.id) || room.ended) return;
      room.pendingLoadouts.set(socket.id, loadout);
      socket.emit("message", { t: "loadoutQueued", loadout } as S2C);
      break;
    }
    case "weaponSwap": {
      // Player switched weapon slots (1=primary, 2=secondary, 3=melee).
      // Update their equipped weaponId so the server validates shots against
      // the new weapon's stats. Other players see the swap via the snapshot.
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room) return;
      if (room.state !== "playing") return;
      // Gun Game ignores manual swaps — weapon is driven by progression.
      if (room.mode === "gungame") return;

      const p = room.players.get(socket.id);
      if (!p || !p.alive || room.downed.has(socket.id)) return;
      const loadout = room.loadouts.get(socket.id);
      if (!loadout) return;
      let newWeaponId = p.weaponId;
      if (msg.slot === "primary") {
        if(loadout.emptyPrimary)return;
        newWeaponId = loadout.weaponId;
      }
      else if (msg.slot === "secondary") {
        newWeaponId = loadout.secondaryWeaponId ?? "pistol_side";
        const selected = WEAPONS.find(w => w.id === newWeaponId);
        if (!selected) return;
        if (isPrimaryWeaponCategory(selected.category) &&
            (loadout.perkId !== "well_prepared" || selected.wonder || newWeaponId === loadout.weaponId)) return;
      }
      else if (msg.slot === "melee") newWeaponId = room.orbitalHolders.has(socket.id)?ORBITAL_REAPER_ID:(loadout.meleeWeaponId===ORBITAL_REAPER_ID?"knife_tactical":loadout.meleeWeaponId??"knife_tactical");
      else if (msg.slot === "wonder") {
        if(loadout.perkId!=="wonder_weapon" || !loadout.wonderWeaponId)return;
        const selected=WEAPONS.find(w=>w.id===loadout.wonderWeaponId);
        if(!selected?.wonder || selected.disabled)return;
        newWeaponId=selected.id;
      }
      // Validate the weapon exists and remains within the Frontier weapon set.
      if(room.mode==="frontier"&&msg.slot!=="melee"&&!frontierWeaponIdAllowed(newWeaponId))return;

      const w = weaponById(newWeaponId);

      if (!w) return;

      if(room.mode==="frontier"&&msg.slot==="melee"&&w.category!=="melee")return;
      p.weaponId = newWeaponId;
      p.riotShieldRaised=false;
      room.reloadingPlayers.delete(socket.id);
      room.smartTags.delete(socket.id);
      room.hellfireUntil.delete(socket.id);
      // No broadcast here — the next snapshot (20Hz) carries the new weaponId.
      break;
    }
    case "chat": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room) return;
      const p = room.players.get(socket.id);
      if (!p) return;
      if (!socketChatLimiter.consume(socket.id).allowed) return;
      const text = String(msg.text || "").replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 120);
      if (!text) return;
      io.to(room.id).emit("message", { t: "chat", name: p.name, text, team: p.team } as S2C);
      break;
    }
    // ---- Room lobby system ----
    case "listRooms": {
      const list: RoomSummary[] = [];
      for (const r of rooms.values()) {
        if (r.ended) continue;
        // Show both lobby and playing rooms in the browser. A room is "open" if
        // there's a human slot (or a bot to replace in a bot-filled room).
        const open = r.players.size < r.capacity || (r.fillWithBots && r.bots.size > 0);
        if (open) list.push(roomSummary(r));
      }
      // Most recently created first.
      list.sort((a, b) => b.createdAt - a.createdAt);
      socket.emit("message", { t: "roomList", rooms: list } as S2C);
      break;
    }
    case "createRoom": {
      if (!socketRoomCreateLimiter.consume(socket.id).allowed) {
        socket.emit("message", { t: "roomError", message: "Too many rooms created recently. Please wait a moment." } as S2C);
        break;
      }
      if (rooms.size >= MAX_ACTIVE_ROOMS) {
        socket.emit("message", { t: "roomError", message: "Server room limit reached. Join an existing room or try again shortly." } as S2C);
        break;
      }
      const auth = await resolveSocketPlayerKey(socket.handshake?.headers?.cookie, msg.playerKey);
      if (socket.connected === false) return;
      if (auth.authRequired || !auth.playerKey) {
        socket.emit("message", { t: "roomError", message: "Sign in to host a room with this account." } as S2C);
        break;
      }
      const verifiedPlayerKey = auth.playerKey;
      const loadout = await validatedMatchLoadout(verifiedPlayerKey, msg.loadout);
      if (socket.connected === false) return;
      const cfg = msg.config;
      if(cfg.mode==="frontier"||cfg.mapId==="dustwater"){
        socket.emit("message",{t:"roomError",message:"Frontier mode and Dustwater are temporarily disabled."} as S2C);
        break;
      }
      if(cfg.operationId!==undefined&&!operationConfigValid(cfg)){
        socket.emit("message",{t:"roomError",message:"Invalid Operations mission or map selection."} as S2C);break;
      }
      if (!operationConfigValid(cfg)&&!mapAllowedForMode(cfg.mode,cfg.mapId)) {
        socket.emit("message", { t: "roomError", message: "This map is not available in the selected mode." } as S2C);
        break;
      }
      if (!teamSizeAllowed(cfg.mapId, cfg.teamSize, cfg.mode)) {
        const supported = teamSizesForMap(cfg.mapId, cfg.mode).map(n => roomCapacity(cfg.mode, n, cfg.survivalPlayers)).join(", ");
        socket.emit("message", { t: "roomError",
          message: `Unsupported player count for ${getMap(cfg.mapId).name} (${cfg.mode}). Available room sizes: ${supported}. If the selected size appears in the menu, restart or redeploy the game server.` } as S2C);
        break;
      }
      if (cfg.mode === "ctf" &&
          (cfg.scoreLimit ?? DEFAULT_CONFIG("ctf",0).scoreLimit) === 0 &&
          (cfg.timeLimit ?? DEFAULT_CONFIG("ctf",0).timeLimit) === 0) {
        socket.emit("message", { t: "roomError", message: "CTF needs a capture limit or a time limit." } as S2C);
        break;
      }
      if (cfg.mode === "survival") {
        const tier=normalizeSurvivalTier(cfg.survivalTier);
        if (tier !== "default") {
          try {
            const progress=await getSurvivalProgress(verifiedPlayerKey);
            if (!survivalUnlocked(tier,progress)) {
              socket.emit("message",{t:"roomError",message:"Clear the preceding Survival milestone to unlock this tier."} as S2C);
              break;
            }
          } catch {
            socket.emit("message",{t:"roomError",message:"Unable to verify your Survival unlocks."} as S2C);
            break;
          }
        }
      }
      // Leave any existing room first so a socket can never belong to two rooms.
      if (socketToRoom.has(socket.id)) removePlayerFromRoom(socket);
      const room = createLobbyRoom(socket.id, msg.name, loadout, cfg);
      room.playerKeys.set(socket.id, verifiedPlayerKey);
      socketToRoom.set(socket.id, room.id);
      socket.join(room.id);
      const host = room.players.get(socket.id)!;
      const joined: S2C = {
        t: "roomJoined", matchId: room.id, selfId: socket.id, mode: room.mode,
        team: host.team, config: room.config, mapId: room.map.id,
        players: lobbyPlayers(room), roomName: room.name,
        state: "lobby", isHost: true,
      };
      socket.emit("message", joined);
      broadcastRoomStatus(room);
      // Send a lobby snapshot so the host's client can render the lobby overlay.
      socket.emit("message", { t: "lobbySnapshot", players: lobbyPlayers(room), hostSocketId: room.hostSocketId, state: "lobby" } as S2C);
      break;
    }
    case "joinRoom": {
      const auth = await resolveSocketPlayerKey(socket.handshake?.headers?.cookie, msg.playerKey);
      if (socket.connected === false) return;
      if (auth.authRequired || !auth.playerKey) {
        socket.emit("message", { t: "roomError", message: "Sign in to join a room with this account." } as S2C);
        break;
      }
      const verifiedPlayerKey = auth.playerKey;
      const loadout = await validatedMatchLoadout(verifiedPlayerKey, msg.loadout);
      if (socket.connected === false) return;
      const targetRoom=rooms.get(msg.roomId);
      if (targetRoom?.mode==="survival") {
        const tier=normalizeSurvivalTier(targetRoom.config.survivalTier);
        if(tier!=="default") {
          try {
            if(!survivalUnlocked(tier,await getSurvivalProgress(verifiedPlayerKey))) {
              socket.emit("message",{t:"roomError",message:"Unlock this Survival tier before joining this room."} as S2C);
              break;
            }
          } catch {
            socket.emit("message",{t:"roomError",message:"Could not verify Survival progression."} as S2C);
            break;
          }
        }
      }
      // Leave any DIFFERENT room before joining the new target room; keep same-room
      // rejoin intact (joinLobbyRoom handles idempotent reconnects).
      const prevRoomId = socketToRoom.get(socket.id);
      if (prevRoomId && prevRoomId !== msg.roomId) removePlayerFromRoom(socket);
      const { room, error } = joinLobbyRoom(socket.id, msg.name, loadout, msg.roomId, msg.password ?? null, msg.team);
      if (!room || error) {
        socket.emit("message", { t: "roomError", message: error ?? "Could not join room." } as S2C);
        return;
      }
      room.playerKeys.set(socket.id, verifiedPlayerKey);
      socketToRoom.set(socket.id, room.id);
      socket.join(room.id);
      const me = room.players.get(socket.id)!;
      const joined: S2C = {
        t: "roomJoined", matchId: room.id, selfId: socket.id, mode: room.mode,
        team: me.team, config: room.config, mapId: room.map.id,
        players: lobbyPlayers(room), roomName: room.name,
        state: room.state === "playing" ? "playing" : "lobby",
        isHost: room.hostSocketId === socket.id,
      };
      socket.emit("message", joined);
      broadcastRoomStatus(room);
      if (room.state === "lobby") {
        // Broadcast the updated player list to everyone in the lobby.
        broadcastLobbySnapshot(room);
      } else {
        // Match already in progress — send a live snapshot so the joiner sees
        // current positions/scores immediately, and tell others about the new
        // player so they render the joiner's avatar.
        socket.emit("message", snapshotForPlayer(room,me));
        socket.to(room.id).emit("message", { t: "respawn", playerId: socket.id, pos: me.pos, health: me.health } as S2C);
      }
      break;
    }
    case "startMatch": {
      const room = rooms.get(socketToRoom.get(socket.id) ?? "");
      if (!room) return;
      const ok = launchRoomRound(room,socket.id,msg.advanceOperation===true);
      if (!ok) {
        // Only the host can start, and only from the lobby state. Surface a
        // roomError so the client can react (e.g. disable the button).
        const reason=room.hostSocketId!==socket.id ? "Only the host can start the match."
          : room.state==="playing" ? "Match has already started."
          : room.state==="ended"&&[...room.players.keys()].some(id=>!room.resultsReady?.has(id)) ? "Wait for everyone to finish saving their results."
          : msg.advanceOperation ? "Complete the current mission before advancing; the final mission has no successor."
          : "Could not start the match.";
        socket.emit("message", { t: "roomError", message: reason } as S2C);
      }
      break;
    }
    case "leaveRoom": {
      removePlayerFromRoom(socket);
      break;
    }
  }
}

// The socket server survives Next.js dev hot updates. Keep a reference to the
// actual listener so an updated module can replace the old protocol instead of
// leaving a stale room-size validator running behind a refreshed UI.
const globalAny = globalThis as unknown as {
  __vanguardGameServerStarted?: boolean;
  __vanguardGameServerInstance?: {
    owner: typeof startGameServer;
    shutdown: () => Promise<void>;
  };
  __vanguardGameServerErrorHooksInstalled?: boolean;
  __vanguardGameServerSignalHooksInstalled?: boolean;
};

export async function startGameServer(port = 3003) {
  const previous = globalAny.__vanguardGameServerInstance;
  if (previous) {
    if (previous.owner === startGameServer || process.env.NODE_ENV !== "development") return;
    console.info("[VANGUARD] Server module updated; replacing stale multiplayer listener.");
    await previous.shutdown();
  } else if (globalAny.__vanguardGameServerStarted) {
    // A listener from a pre-hot-reload build cannot be shut down safely because
    // it did not register a shutdown handle. A one-time process restart is needed.
    console.warn("[VANGUARD] Multiplayer server was started by an older build. Restart the dev process to update room-size rules.");
    return;
  }
  globalAny.__vanguardGameServerStarted = true;
  globalAny.__vanguardGameServerInstance = {
    owner: startGameServer,
    shutdown: () =>
      new Promise<void>((resolve) => {
        for (const room of rooms.values()) {
          if (room.tick) clearInterval(room.tick);
          room.tick = null;
          if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
          room.cleanupTimer = undefined;
          for (const timer of room.respawnTimers.values()) {
            clearTimeout(timer as unknown as ReturnType<typeof setTimeout>);
          }
          room.respawnTimers.clear();
  room.awaitingRespawn.clear();
          room.ended = true;
        }
        rooms.clear();
        socketToRoom.clear();
        io.close(() => resolve());
      }),
  };

  // Log unhandled rejections cleanly without masking fatal synchronous
  // uncaughtException errors that indicate corrupted process state.
  if (!globalAny.__vanguardGameServerErrorHooksInstalled) {
    try {
      process.on("unhandledRejection", (reason) => {
        console.error("[VANGUARD] Unhandled promise rejection:", reason);
      });
      globalAny.__vanguardGameServerErrorHooksInstalled = true;
    } catch {
      // process.on may not be available in some environments — ignore.
    }
  }

  // CRITICAL: Attach an error listener BEFORE calling listen().
  // Without this, an EADDRINUSE / EACCES error (e.g. on deployment platforms
  // that only permit a single bound port) becomes an uncaught exception that
  // crashes the entire Next.js process — which manifests as "deployment failed"
  // on the publish step even though `next build` succeeds. The game server is
  // an OPTIONAL enhancement; the web UI (menu, armory, profile, offline play)
  // must remain functional without it.
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE" || err.code === "EACCES") {
      console.warn(
        `[VANGUARD] Game server could not bind port ${port} (${err.code}). ` +
        `Multiplayer/online features will be unavailable, but the web UI ` +
        `and offline play continue to work.`
      );
    } else {
      console.error(`[VANGUARD] Game server error:`, err);
    }
    // Do NOT re-throw — swallowing here keeps the Next.js process alive.
  });

  httpServer.listen(port, () => {
    console.info(`[VANGUARD] Game server listening on port ${port}`);
  });
  if (!globalAny.__vanguardGameServerSignalHooksInstalled) {
    globalAny.__vanguardGameServerSignalHooksInstalled = true;
    const stop = () => {
      const active = globalAny.__vanguardGameServerInstance;
      if (active) void active.shutdown().finally(() => process.exit(0));
      else process.exit(0);
    };
    process.on("SIGTERM", stop);
    process.on("SIGINT", stop);
  }
}
