import {DEFAULT_CONTROLS,canonicalKey,stick,type ControlSettings} from "./control-settings";
import { isStealthBarrel } from "./weapon-fire-rules";
import { applyDamageFactors, resolveHealthDamage, resolveEliminationState } from "./combat-damage-rules";
import { canRequestRespawn, resolveRespawnPromptState, resolveRespawnState, respawnDelayForMode } from "./respawn-rules";
import { accumulateDamageContribution, isAssistContributionEligible } from "./combat-assists";
import { resolveFrontierBotWeaponFallback } from "./bot-weapon-selection";
import { resolveBotPursuitSpeed, botFaceTravelYaw, botStuckIntent, botKeepClimbRoute, botRidingLadder } from "./bot-movement-rules";
import { cloneFrontierLoadout, frontierDropWeapon } from "./frontier-loadout-drops";
import { frontierLoadoutForPreset } from "./frontier-loadouts";
import { FRONTIER_LOADOUTS } from "./frontier-loadouts";
import {squadIntent} from "./squad-coordination";
import { operationById, createOperationState, tickOperation, operationEncounter, operationConfigValid, operationTarget, operationSite, operationAwarenessMultiplier, operationFeedbackEvents, syncOperationCartCollider, operationCartTransport, operationCartCollider, type OperationState } from "./operations";
import { survivalRoleForSlot, survivalRoleHealthMultiplier, survivalFrontalArmor, tickSurvivalSpecialists, createSurvivalObjective, tickSurvivalObjective, survivalObjectiveSite, survivalObjectiveText, SURVIVAL_ROLE_INFO, type SurvivalRole, type SurvivalActor, type SurvivalObjective } from "./survival-encounters";
import { combatIdentity, tracerIdentity } from "./combat-identity";
import { combatThreats, type CombatHazard, type CombatThreat } from "./combat-threats";
import { blastCanDamage, blastDistance, blastExposureDistance, blastUnobstructed } from "./explosion-damage-rules";
import {wonderModuleEffects,wonderFinishById} from "./wonder-expansion";
import {createWonderFinishTexture,updateWonderFinishTexture,createWonderKillVisual,type WonderKillVisual} from "./wonder-cosmetic-visuals";
import {wonderMechModel,wonderAircraftModel,wonderHologramModel,wonderDroneModel,type WonderWorldVisual,JUGGERNAUT_VISUAL_PALETTE} from "./wonder-models";
import {harbingerTuning,harbingerTargets,harbingerPlacement,HARBINGER_INTERVAL_MS,HARBINGER_SCAN_INTERVAL_MS} from "./harbinger-drone";
import {wonderConeHit,seismicPulseHit,seismicPushPosition,ripperSegments,juggernautDropPoint,crushesAtLanding,mechTuning,phantomSpawnPosition,phantomTravelPosition,CHRONO_ANCHOR_MS,PHANTOM_DURATION_MS,CRYO_SLOW_MS,CRYO_SLOW_FACTOR,JUGGERNAUT_CRUSH_RADIUS,JUGGERNAUT_DROP_MS,JUGGERNAUT_ACTIVE_MS,JUGGERNAUT_MINIGUN_RATE,JUGGERNAUT_SHOTGUN_RATE,JUGGERNAUT_SWARM_RATE} from "./wonder-abilities";
import { syncFirstPersonCameraFov } from "./camera-projection";
import { NvgScopePass, nvgScopeBlend } from "./nvg-scope-pass";
import { coverPanels, coverPlacement, coverIdForBox, coverNextHp, coverExplosionDamage, coverBlastContact, DEPLOY_COVER_HP, DEPLOY_COVER_LIFETIME_MS, DEPLOY_COVER_PREFIX, type DeployedCover } from "./deployable-cover";
import { rechargeTactical, spendTactical, tacticianRechargeProgress } from "./perks";
import { SURVIVAL_BOT_WEAPONS, botPerkForMode, botPrimaryForMode, botWonderForMode, botSecondaryPrimary, botMovementPerkMultiplier, botAwarenessPerkMultiplier, botAttachmentsForMode, botActiveAttachments, botMagazineCapacity, emptyBotAttachments, type BotAttachmentMap } from "./bot-loadouts";
import {addOperativeSkinDetails} from "./operative-appearance";
import { captureThirdPersonDeathPose, applyThirdPersonDeathPose, resetThirdPersonDeathPose, type ThirdPersonDeathPoseStart } from "./third-person-death-pose";
import { MATCH_FINALE_DURATION_MS, MATCH_FINALE_RECENT_DEATH_MS, MATCH_FINALE_PLAYBACK_RATE, finaleDeathProgress, finalTeamScores } from "./match-finale";
import {reactorObjective,teamObjective,objectiveDistance} from "./map-objectives";
import {chooseSpawn} from "./spawn-selection";
import {botOperativeSkinId, BOT_OPERATIVE_SKINS, SURVIVAL_BOSS_SKIN_ID, bossShockwaveCharge, isSurvivalBoss, isSurvivalElite} from "./bot-appearances";
import {addSurvivalBossArmor, addSurvivalEliteArmor, updateSurvivalBossArmor, type SurvivalBossVisual} from "./survival-boss-visuals";
import {FLOODGATE_CORE_ID,floodgateBreached,floodgateBreachTargets,floodgateDamageTarget,floodgateWaterEffect,floodgateRouteNeedsDetour,whiteoutIntensity,whiteoutVisibility,whiteoutExposure} from "./map-battle-events";
import {buildWhiteoutSnow,updateWhiteoutSnow} from "./whiteout-weather";
// ============================================================================
// VANGUARD OPS — Three.js FPS engine (vanilla, no R3F)
// Supports OFFLINE (local bots, client-authoritative) and ONLINE (socket.io,
// server-authoritative) modes. Renders arena, weapons, other players, HUD data.
// ============================================================================
import { clusterShots, clusterPositionAt, clusterDamage, clusterLifetime, CLUSTER_ID, CLUSTER_MAX_DAMAGE, type ClusterVolley } from "./cluster-grenades";
import { RIOT_SHIELD_ID, RIOT_SHIELD_HP, RIOT_SHIELD_RECHARGE_MS, rayRiotShield, damageRiotShield, shieldBlocksFire, hitRiotShield, tickRiotShield, accelerateRiotShield, riotShieldCooldownMs, riotBashProfile, RIOT_BASH_KNOCKBACK } from "./riot-shield";
import { usesWonderCharges, heatVentDurationMs, heatConversionReloadIsVent } from "./game-data";
import { createRiotShieldModel, applyRiotShieldDamageVisual } from "./riot-shield-model";
import { shieldPanel } from "./riot-shield";
import * as THREE from "three";
import { ExplosionEffects } from "./explosion-effects";
import { regionRectangles } from "./map-blueprints";
import { teamIdentity } from "./team-identity";
import { cityInteriorFixtures, cityFixtureMaterial, cityFixtureBallisticId, CITY_USE_FACADE_COLORS, CITY_FACADE_TINTS, mapPropBallisticId, type SurfaceRecipe } from "./map-visuals";
import {isCastlePropKind,castleFixtureBoxes} from "./castle-scenery";
import {buildCastleScenery} from "./castle-prop-model";

import {buildFactoryMachinery,buildFactoryInteriorArchitecture,isFactoryMachineKind} from "./factory-machinery";
import {
  buildDetailedJungleTempleOrRuin,
  buildJungleBush,
  buildJungleRock,
  buildJungleTree,
  buildVerdantMasonryDressing,
  buildVerdantProp,
  isVerdantPropKind,
} from "./verdant-scenery";
import {
  buildDetailedLamp,
  buildDetailedTerminal,
  buildOrbitalArchitectureAndVista,
  buildOrbitalProp,
  isOrbitalPropKind,
} from "./orbital-scenery";
import {buildWhiteoutProp,buildWhiteoutRailDressing,isWhiteoutPropKind} from "./snowfield-scenery";
import {buildBlacksiteProp,buildBlacksiteInteriorDressing,isBlacksitePropKind} from "./blacksite-scenery";
import {buildFloodgateProp,buildFloodgatePowerhouseDressing,isFloodgatePropKind} from "./floodgate-powerhouse";
import {buildSteamVent,updateSteamVent} from "./steam-vent-visuals";
import {whiteoutWeatherStatus,type MapEventStatus} from "./map-event-status";
import {ctfDeliveryMarker} from "./ctf-map-visuals";
import {buildFloodgateBackdrop,setFloodgateBreachVisual,setFloodgatePurgeVisual,updateFloodgateBreachVisual} from "./floodgate-scenery";
import {buildFloodgateColorDressing} from "./floodgate-color-dressing";
import {buildFloodgateFreight,updateFloodgateFreight,setFloodgateFreightStage,floodgatePathHazards} from "./floodgate-topple";
import {buildFloodgateDamCracks,updateFloodgateDamCracks} from "./floodgate-dam-cracks";
import { createMapSurfaceMaterials, createMossDecalMaterial, createPatternedMaterial, mapBoxUV, mapFloorUV, type MapSurfaceMaterials } from "./map-materials";
import { coolHeat, addHeat, freshHeat, nextArcTarget, burstShotIntervalMs, FEEDBACK_LOOP_TASER_MS, arcChainsEnabled, FLASH_BREACHER_FLASH_MS, CDP_PULSE_RADIUS, CDP_FLASH_MS, advanceCdpHitCount, DRILLCHARGE_BLAST_RADIUS, DRILLCHARGE_BLAST_DAMAGE, drillchargeSplashDamage, EXPLOSIVE_PAYLOAD_BLAST_RADIUS, EXPLOSIVE_PAYLOAD_BLAST_DAMAGE, explosivePayloadSplashDamage, precisionChargeProgress, precisionChargeMultiplier, precisionChargeConsumesLockout, precisionChargeHeatForHold, PRECISION_CHARGE_SHOT_HEAT, PRECISION_CHARGE_FULL_HEAT, FLASH_BREACHER_REARM_MS, PRECISION_CHARGE_LOCKOUT_MS, shotWouldOverheat, HEAT_CONVERSION_VENT_DELAY_MS, type HeatState, type ArcCandidate } from "@/lib/weapon-mechanics";
import { io as ioClient } from "socket.io-client";
import { resolveGameServerConnection } from "@/lib/game-network";
import { resolveMapLighting, normalizeTimeOfDay, timeOfDayBotVisionMultiplier, type TimeOfDay, type ResolvedMapLighting } from "@/lib/time-of-day";
import { equipmentById, tacticalSupplyAfterKitChange, SMOKE_GRENADE_DURATION_MS, STIM_HEAL_AMOUNT, STIM_BOOST_MS, STIM_SPEED_MULTIPLIER, type EquipmentId } from "@/lib/equipment";
import { equipmentSoundFor, equipmentSoundVolume, type EquipmentAudioPhase } from "@/lib/equipment-audio";
import { tacticalProjectileVisual } from "@/lib/tactical-projectile-visuals";
import { TASER_ADS_BLOCK_MS, TASER_HIPFIRE_SPREAD_MULTIPLIER, isTaserAdsBlocked, taserMovementJitter, flashFacingExposure, MINE_TRIGGER_RADIUS, MINE_SPLASH_RADIUS, groundMineImpact, mineContactPoint, closestShotMine, mineOwnerActive, fragDamage, flashDurationMs, flashAudioGain, mineSplashDamage, tacticalDirectDamage, survivalNonLethalTaserDamage } from "./tactical-balance";
import { botTacticalForArchetype, survivalBotTactical, botTacticalCanUse, planBotTacticalThrow } from "@/lib/bot-tactical";
import { tacticalGrenadePath } from "@/lib/tactical-grenades";
import { projectilePositionAt, type TimedProjectilePath } from "@/lib/bouncing-projectile";
import { friendlyOnRadar, canHearGunshot, shouldRevealGunshot, radarExpiresAt, radarDurationMs, radarToPercent, trackedRadarPosition } from "@/lib/radar";
import { quickSwapTarget } from "./quick-swap";
import { explonandoDamage, explonandoCanHit, EXPLO_FUSE_MS, EXPLO_RADIUS, EXPLO_DAMAGE } from "./explonando";
import { canCollectScavengerDrop, shouldCreateScavengerDrop } from "./scavenger-pickups";
import { chooseQuickMeleeTarget, quickMeleeProfile } from "./quick-melee";
import { THROWING_KNIFE_RANGE, THROWING_KNIFE_SPEED, fullThrowingKnives, isThrowingKnife, spendThrowingKnife, tickThrowingKnives, throwingKnifeRemainingMs, type ThrowingKnifeCharges } from "./throwing-knives";
import { rayCombatantHit } from "./combat-hitboxes";
import { selectBodyPenetrationHits, type BodyRayContact } from "./body-penetration";
import { resolveMaterialPenetrationShot, traceCoverPenetration } from "./cover-penetration";
import { authoredBallisticCover, applyConfirmedCoverImpact, coverMaxIntegrity, damageBallisticCoverOnShot, damageBallisticCoverFromExplosion, reconcileBallisticCover } from "./material-cover-damage";
import type { MaterialCoverImpact, GunGameAttachmentKits } from "./game-protocol";
import { launcherSplashFactor, launcherBlastVisibilityOrigin, launcherSplashContact } from "./launcher-effects";
import { meleeHoldPose, meleeSwingMs, meleeSwingPose, meleeUsesTwoHands } from "./melee-styles";
import { adsClearance } from "./viewmodel-clearance";
import { combatantMarkers, friendlyMarkerVisible } from "./combatant-markers";
import { sightRiserHeight } from "./viewmodel-sight-clearance";
import { decayViewmodelKick, viewmodelKickPerShot } from "./viewmodel-motion";
import { buildMeleeWeaponParts } from "./melee-model";
import { automaticBloom } from "./automatic-spread";
import { fullWonderCharges, drainedWonderCharges, tickWonderCharges, spendWonderCharge, spendHellfireFuelOnShot, accelerateWonderCharge, refundWonderCharge, wonderCooldownMs, type WonderChargeRules, type WonderChargeState } from "./wonder-charge";
import { selectSmartTarget, selectSmartTargets, SMART_MAX_TAGS, SMART_TAG_MS, HELLFIRE_FUEL_STEP_MS, HELLFIRE_RANGE, inFlameCone, sludgeMovementFactor } from "./wonder-tech";
import { botTactics, botDetectionRange, botWantsCombatJump, botCornerScan } from "./bot-difficulty";
import { botAirStep, botHasJumpClearance } from "./bot-physics";
import { botMoveMultiplier, botDecisionDelay, botReactionDelay, botTurnLerp, botAimDriftMultiplier } from "./bot-difficulty";
import { perkById, reloadDurationMultiplier, regenDelayMs, sprintDrainMultiplier, recoilMultiplier, swayMultiplier, explosiveDamageMultiplier, tacticalDebuffMultiplier, isExplosiveDamageSource, scavengerAmmoAmount, SCAVENGER_PICKUP_RADIUS, SCAVENGER_DROP_LIFETIME_MS, SCAVENGER_PICKUP_ARM_MS } from "@/lib/perks";
import { calculateThrowPath, type ThrowPath } from "@/lib/throw-trajectory";
import { weaponLaserRay } from "./weapon-laser";
import { sampleReloadMotion, sampleDeployMotion, sampleWeaponSwapMotion, sampleRiotShieldSwapMotion, WEAPON_SWAP_VISUAL_MS, WEAPON_SWAP_HANDOFF, reloadMotionFor, equipmentMotionFor, deployDurationMs, supportHandRestMode, supportActionWeight, usesCompactSupportArm, supportElbowPosition, animatedSupportArm, calibratedSupportArm, visualReloadRecoveryActive, supportArmFraming, usesLongSupportArm, SUPPORT_LONG_UPPER_ARM_LENGTH, SUPPORT_LONG_FOREARM_LENGTH, SUPPORT_UPPER_ARM_LENGTH, SUPPORT_FOREARM_LENGTH, SUPPORT_SIDEARM_UPPER_LENGTH, SUPPORT_SIDEARM_FOREARM_LENGTH, type DeployMotion, type ReloadMotion, type ActionPose, type ShellReloadSequence } from "@/lib/first-person-animation";
import { buildGunGameWeapons, buildGunGameAttachments, canCompleteGunGame, gunGameMeleeShortcutWeapon } from "@/lib/gun-game";
import { chooseBotPatrolPoint, botPatrolDistance } from "@/lib/bot-patrol";
import { botNextWaypoint, botHighGroundWaypoint, botEntersHazard, botMapRouteGoal } from "@/lib/bot-routing";
import { BotRouteBudget, botRouteJitter } from "./bot-performance-budget";
import { botAnimationIntervalMs, cityDetailDistance, pixelRatioCap, type RenderQuality } from "./render-performance";
import { batchStaticPropMeshes, batchStaticMapMeshes } from "./static-prop-batching";
import { CoverSpatialIndex } from "@/lib/cover-spatial-index";
import { mapCoverIndex, invalidateMapCoverIndex } from "./map-cover-index";
import { ActorSpatialIndex } from "./actor-spatial-index";
import { MovementSendBudget } from "./movement-send-budget";
import { PerformanceSamples } from "./performance-samples";
import { WorldLightBudget } from "./world-light-budget";
import {cityHighGroundGoals,surfaceHighGroundGoals,mergeHighGroundGoals,chooseCityHighGroundGoal,cityHighGroundStep,type HighGroundGoal} from "@/lib/city-high-ground";
import { cityCoverKey, hiddenCityColliderKeys } from "./city-render-colliders";
import { MAP_BLUEPRINTS } from "./map-blueprints";
import { castleWallDressing } from "./castle-wall-dressing";
import { BALLISTIC_MATERIAL_LOOKS, HARD_MATERIAL_TREATMENT, hasBallisticLook, occludesShots,
  type BallisticLook } from "./ballistic-material-visuals";
import type { BallisticMaterial } from "./cover-penetration";
import { turretCanTrack, turretCanAttack, turretDeployPosition, TURRET_DAMAGE, TURRET_INTERVAL_MS, TURRET_LIFETIME_MS, TURRET_MUZZLE_HEIGHT, TURRET_HP } from "./turret-rules";
import { buildBulletSpitterModel } from "./bullet-spitter-model";
import { createFiringRangeMap, RANGE_TARGETS, RANGE_MOVING_TARGETS, RANGE_MATERIAL_STATIONS, RANGE_MATERIAL_SHOOT_Z, movingRangeTargetPosition } from "./firing-range";
import { gravityTravelMs, gravityPullOffset, gravityBlastDamage, gravityImpact, gravityTargetDistance, gravityClientTime, GRAVITY_WELL_DURATION_MS, GRAVITY_WELL_RADIUS } from "./gravity-well";
import { dragonBreathIgnition,dragonBreathVisualUntil } from "./incendiary-status";
import { corrosionImpactDamage, corrosionTickDamage, corrosionImpactDistance, CORROSION_DURATION_MS, CORROSION_TICK_MS } from "./corrosion-damage";
import { stormPelletDirections, traceStormPellet, stormMinePosition, stormMineInReach, stormEnemy, stormTargetPoint, nextStormChainTarget, STORM_MINE_TRIGGER_RADIUS, STORM_MINE_ARM_MS, STORM_MINE_LIFETIME_MS, STORM_MAX_MINES_PER_OWNER, STORM_MINE_TARGET_COOLDOWN_MS, STORM_MAX_DIRECT_HITS_PER_TARGET, STORM_DIRECT_DAMAGE, STORM_MINE_DAMAGE, STORM_CHAIN_JUMPS, STORM_MINE_JUMPS, STORM_CHAIN_DECAY, STORM_MINE_CHAIN_RADIUS, type StormVictim } from "./stormweaver";
import { advanceKillChain, type KillChainState } from "./kill-chain";
import { frontierWeaponIdAllowed, frontierReserveAmmo, searchDestroySitesForMap, insideSearchDestroySite, SEARCH_DESTROY_RULES, hardpointZonesForMap } from "./game-mode-rules";
import { isFlagDefenseKill, largestScoreDeficit } from "./match-bonus-tracking";
import { advanceIncrementalReload } from "./incremental-reload";
import { botReloadDurationMs, incrementalReloadStepMs, shouldBotSmartReload, weaponReloadDurationMs } from "./weapon-reload-rules";
import { weaponFireIntervalMs, weaponShotReady } from "./weapon-fire-rules";
import { shotSpread, shotBloomIncrease, recoilKickRadians, sustainedRecoilMultiplier, firingMotionFactor, spreadShotDirection } from "./weapon-accuracy";
import { shotgunPelletDirection, shotgunConeRadians } from "./shotgun-pattern";
import { normalizeSurvivalTier, survivalWaveMutators, survivalWavesCleared, survivalBotDifficulty, survivalPrepSeconds, type SurvivalTier } from "./survival";
import { chooseSurvivalUpgrade, generateSurvivalUpgradeChoices, survivalUpgradeDue, survivalOutgoingMultiplier, survivalIncomingMultiplier, survivalKillReward, survivalWaveHealing, survivalRegenDelayMultiplier, survivalRegenRateMultiplier, survivalMovementMultiplier, survivalReloadMultiplier, canUseSelfRevive, SURVIVAL_SELF_REVIVE_MS, SURVIVAL_SELF_REVIVE_HP, type SurvivalUpgradeId, type SurvivalUpgradeOffer, type SurvivalUpgradeRanks } from "./survival-upgrades";
import { botCombatDecision, botPatrolSprint, botShotSpread } from "./bot-combat-posture";
import { scoreBotTarget } from "./bot-target-selection";
import { botRememberSighting, botInvestigation, botCanHearNoise, botRememberNoise, botRememberHit, botAlertInvestigation, type BotNoise, type BotAlert, type BotSighting } from "./bot-awareness";
import { botArchetypeForSlot, botArchetypeForCategory, botArchetypeWeapon, botArchetypeWeapons, BOT_ELIGIBLE_WEAPONS, FRONTIER_BOT_PRESET_BY_ARCHETYPE, botPersonality, botArchetypeHighGroundChance, type BotArchetype } from "./bot-archetypes";
import { MOVEMENT, SPRINT_STAMINA, BAYONET_CHARGE_TURN_LIMIT, BAYONET_CHARGE_COOLDOWN_MS, clampBayonetChargeYaw, shouldTouchAutoSprint, responsiveHorizontalVelocity, canUseBufferedJump, runJumpTakeoffVelocity, sprintRecoverySpreadMultiplier, sprintRecoveryAdsRate } from "@/lib/movement-rules";
import { FOREST_OBJECTS, FOREST_PERIMETER, FOREST_BASE_COVER, FOREST_TREE_PARAPETS,
  FOREST_CANOPY_OBSTACLES, FOREST_CANOPY_SUPPORTS, FOREST_CANOPY_TREE_COVER,
  FOREST_BASE_TREES, FOREST_CANOPY_TREES, FOREST_CANOPY_BRIDGES, forestCoverRenderedByProxy,
  forestLadderOffset, forestTreeHatch, type ForestGiant,
  FOREST_LADDER_Z_HALF, forestLogCoverId, forestTreeCanopyCenters } from "./forest-warfare";
import { advanceMatchElapsed } from "./match-clock";
import { bountyAward, bountyReconcile, bountyValue, createBountyState, markKillPoints, type BountyCandidate, type BountyScoring, type BountyState } from "./bounty-rules";
import {ORBITAL_REAPER_ID,orbitalRecordKill,orbitalCanClaim,orbitalGravity,orbitalBotShouldContest,orbitalBotDeckGoal,orbitalServerWarning,orbitalPulseTargets,ORBITAL_PULSE_DAMAGE,ORBITAL_PULSE_RADIUS,ORBITAL_REAPER_SPEED_MULTIPLIER,ORBITAL_REAPER_STAMINA_DRAIN_MULTIPLIER,ORBITAL_REAPER_JUMP_MOMENTUM_MULTIPLIER,orbitalReaperEquipped} from "./orbital-reactor";
import { CTF_SPEED_MULTIPLIER, CTF_TREE_TOP, ctfCarrierWeaponSpeed, createCtfFlags, ctfDrop, ctfTouch, ctfReturnExpired, ctfBotIntent, ctfStairWaypoint, ctfDefenderScanYaw, ctfEngageThreat, ctfResetMs, ctfBase, ctfHome, ctfWithin, flagAtHome, otherFlag, type CtfFlags, type FlagTeam } from "./ctf-rules";
import {
  getMap, MAP_LIST, rayBox, rayCapsule, PLAYER_RADIUS, PLAYER_HEIGHT, EYE_HEIGHT, MAX_HEALTH, RESPAWN_DELAY_MS, LADDER_CLIMB_SPEED,
  isFreeForAllMode,
  SURVIVAL_RESPAWN_MS, survivalWaveBotCount, survivalWaveHealthMul, survivalWaveDamageMul,
  GUN_GAME_PROGRESSION, GUN_GAME_TYPE_PROGRESSION, KC_TAG_LIFETIME_MS, KC_PICKUP_RADIUS, killConfirmedPickupPoints, killConfirmedTagExpiresAt,
  type C2S, type Vec3, type LoadoutWire, type GameMode, type MapId, type MapDef, type SnapshotPlayer, type S2C, type KillFeedEntry, type CoverBox, type BotDifficulty, type KillDifficulty, type KillConfirmedTag,
} from "@/lib/game-protocol";
import {
  ATTACHMENTS, attachmentById, weaponById, weaponSkinById, playerSkinById, computeEffectiveStats, effectiveHeatConfig, damageAtRange, maxWeaponHitRange, projectileSplashRadius,
  sightDefForType, hasMountedSight, weaponSlot, WEAPONS, weaponAttachmentSlots, weaponSupportsCharm,
  type AttachmentSlot, type EffectiveStats, type SightType, type SightDef,
  type WeaponSlot, type WeaponDef, type WeaponCategory, type WeaponConditionMetric,
} from "@/lib/game-data";
import { searchDestroyInteractionFor } from "@/lib/search-destroy-interaction";
import { SoundManager } from "@/lib/sound";
import { recordMagazineKill, resetMagazineKillCount } from "@/lib/magazine-kill-tracking";
import { ctfFeedback, type CtfAction } from "./ctf-feedback";
import { WeaponAudio, weaponAcousticSpace, type WeaponSoundCategory } from "@/lib/weapon-audio";
import { audioGainLevels, DEFAULT_AUDIO_MIX } from "./audio-mix";
import { buildFirstPersonWeapon, buildBastionIronSights, weaponHoldPoints, firstPersonSupportGrip, firstPersonShellContacts, WEAPON_VISUALS, firstPersonPresentationScale, firstPersonHipPull, FIRST_PERSON_COMPACT_SCALE, WORLD_WEAPON_VISUAL_SCALE } from "@/lib/weapon-models";
import { hideFirstPersonRigOnDeath, syncFirstPersonSupportArmVisibility } from "./first-person-rig-visibility";
import { ironAimLineLocal, IRON_POST_WIDTH, IRON_POST_HEIGHT, IRON_POST_DEPTH, IRON_POST_RISE, IRON_POST_Z, IRON_EAR_WIDTH, IRON_EAR_HEIGHT, IRON_EAR_DEPTH, IRON_EAR_X, IRON_EAR_Y, IRON_BRIDGE_WIDTH, IRON_BRIDGE_HEIGHT, IRON_BRIDGE_DEPTH, IRON_BRIDGE_Y, ADS_CAMERA_DISTANCE } from "@/lib/viewmodel-iron-sight";
import { BASTION_CARTRIDGE_SEATED_Z, BASTION_CARTRIDGE_TRAVEL_Z, BASTION_CYLINDER_OPEN_X, BASTION_REAR_SIGHT, BASTION_FRONT_SIGHT_Y, BASTION_FRONT_BLADE_HEIGHT, bastionReloadFrame } from "@/lib/bastion-revolver-rig";
import { placeFirstPersonActionTarget } from "./first-person-action-target";
import {
  NO_ATTACHMENTS, attachmentMap, equippedWeapon,
  needsFreshBoltChamber, needsFullKnifePouch, type AttachmentMap, type EquippedWeapon,
} from "./equipped-weapon";
import {
  ALTERNATE_FIRE_ATTACHMENTS, alternateFireAttachment, firesProjectileRound, hasAlternateFire,
  usesBoltCharges,
} from "./weapon-behaviour";
import { createWeaponCharm, swingWeaponCharm, weaponCharmMountPoint } from "@/lib/weapon-charms";
import { canStartWeaponReload, crossbowReloadCycleMs, crossbowReloadControlsCadence, isFanHammer, isAkimboWeapon, akimboHandCapacity, akimboPumpStroke, akimboHandReady, akimboReloadDip, akimboCrossDrawAmount, FAN_HAMMER_FIRE_RATE, FAN_HAMMER_SPREAD_MULTIPLIER, type AkimboHand } from "@/lib/weapon-mechanics";
import { cosmeticById } from "@/lib/cosmetics";
import { coatsAllWeaponParts } from "@/lib/weapon-finish";
import {
  makeEnvironmentMap, moveEnvironmentCover, breakEnvironmentWall, environmentPosition,
  withinEnvironment, spikesActive, periodicHazardPhase, closestCoverHit, lavaAt, LAVA_DEATH_SOURCE,
} from "@/lib/dynamic-environment";
import { buildLavaSurface } from "./lava-surface";
import {
  BOT_STEP_HEIGHT, botGroundHeight, botMoveBlocked as blocksBotMotion,
  resolveBotOverlap, botNextFeetY, botLadderClimb, ladderHorizontalCling,
} from "@/lib/bot-physics";

import { useGame } from "./game-store";
import { acquireRoomSocket, releaseRoomSession, getRoomStatus } from "./room-session";

export interface LobbyState {
  active: boolean;        // true while the room is in the "lobby" phase (pre-match)
  isHost: boolean;        // whether the local player is the room host (can start)
  players: SnapshotPlayer[];  // current lobby roster (humans only — no bots in lobby)
  roomName: string;
  hostSocketId?: string;
}

export interface EngineOptions {
  mode: GameMode;
  /** Most Wanted: which kill pays what. */
  bountyRules?: BountyScoring;
  gungamePreset?: "all" | "cqc" | "long_range" | "assault" | "smg" | "shotgun" | "dmr" | "sniper" | "lmg";
  gungameMultiplier?: number;
  botCount: number;
  online: boolean;
  /** Offline-only, non-rewarding equipment preview with stationary targets. */
  firingRange?: boolean;
  /** Unsaved offline Map Studio scene. Never accepted for online matches. */
  previewMap?: MapDef;
  loadout: LoadoutWire;
  playerName: string;
  playerKey: string;
  team: "red" | "blue" | "ffa";
  socketPort: number;
  mapId: MapId;
  timeOfDay?: TimeOfDay;
  onHud: (hud: HudState) => void;
  onKillFeed: (e: KillFeedEntry) => void;
  onMatchEnd: (r: MatchEndResult) => void;
  onReady: () => void;
  onRoomError?: (message: string) => void;   // fired when the server rejects a createRoom/joinRoom
  onLobbyState?: (state: LobbyState) => void; // fired when the lobby overlay should show/hide/update
  onSocketError?: () => void;   // Round 20a: fired when the socket can't connect (deploy without game server)
  // optional user-tunable settings
  sensitivity?: number;        // multiplier on base sensitivity, default 1.0
  fov?: number;                // 70..110, default 75
  scoreLimit?: number;         // kills to win, default 30 (ffa) / 60 (tdm)
  timeLimitSec?: number;       // default 360
  denialScoreEnabled?: boolean; // award +1 point for denying a friendly tag in offline play
  startedAt?: number;          // performance.now() at match start
  autoAdsOnFire?: boolean;     // automatically ADS when firing (default false)
  invertY?: boolean;           // invert vertical look (default false)
  operationId?: string;
  survivalTier?: SurvivalTier;
  botDifficulty?: BotDifficulty;  // scales bot skill ("mixed" rolls per bot), default "normal"
  renderQuality?: RenderQuality; // presentation only; never alters simulation or collision
  masterVolume?: number;       // 0..100, default 80. Scales every audio bus.
  footstepVolume?: number;     // 0..100, relative to master
  weaponVolume?: number;       // 0..100, gunfire, reloads, weapon handling
  combatVolume?: number;       // 0..100, hits, eliminations and damage
  uiVolume?: number;           // 0..100, countdown and match/objective alerts
  // Online play requires an explicit room creation or room-browser selection.
  roomConnect?: {
    kind: "create" | "join";
    config?: import("./game-protocol").CreateRoomConfig;
    roomId?: string;
    password?: string | null;
    roomName?: string;
    team?: "red" | "blue" | "auto";  // requested team for joinRoom (TDM only)
  };
}

/** How long a launcher shot verdict stays on the Gun Game HUD, and how long the
 *  client waits for the server's shotFx echo before calling the shot rejected. */
export const LAUNCHER_REPORT_MS = 6000;
export const LAUNCHER_REPORT_SETTLE_MS = 900;

export interface GungameLauncherReport {
  /** Display name of the launcher that fired. */
  weapon: string;
  /** The server echoed an accepted shotFx for it. */
  confirmed: boolean;
  /** The echo window elapsed with nothing back: the shot was dropped. */
  rejected: boolean;
}

export interface HudState {
  health: number;
  maxHealth: number;
  ammo: number;
  magSize: number;
  akimbo?: boolean;
  akimboLeftAmmo?: number;
  akimboRightAmmo?: number;
  akimboHandMagSize?: number;
  reloading: boolean;
  heat?: number;
  /** Precision Charge shares the heat bar: 0..1 while ADS-charging. */
  precisionCharge?: number;
  /** Remaining cooldown after a full-charge (lethal) shot, in ms. */
  precisionChargeCooldownMs?: number;
  /** A fully charged Electron shot is available right now. */
  precisionChargeReady?: boolean;
  overheated?: boolean;
  boltCharges?: number;
  knifeRechargeMs?: number;
  meleeKnifeCharges?: number;
  perkName?: string;
  scavengerFeedbackAt?: number;
  scavengerAmmoGained?: number;
  scavengerPacksNearby?: number;
  matchEnding?: string;
  quickMeleeAt?: number;
  equipmentId?: string;
  equipmentName?: string;
  equipmentCharges?: number;
  equipmentRechargeMs?: number;
  /** 0..1 progress of the Tactician perk's next charge (0 when not recharging).
   *  Drives the reloading pie around the tactical icon instead of a timer. */
  equipmentRechargeProgress?: number;
  flashRemainingMs?: number;
  taserRemainingMs?: number;
  suppressionRemainingMs?: number;
  /** Stable catalog id of the special action bound to V, if any. */
  specialActionId?: string;
  /** Multi-line description of special hardware kept off the tactical cluster. */
  specialAttachmentName?: string;
  /** Gun Game only: the attachments the current tier's weapon rolled, by display
   *  name, in slot order. The roll is optional — a tier can arrive bare, with one
   *  slot filled or with all four — so this is a list of what is fitted right
   *  now, never a fixed loadout. The HUD keeps it on screen for the whole tier,
   *  so the player always knows what the current gun actually has fitted. */
  gungameAttachmentNames?: string[];
  /** Gun Game only: verdict on the last launcher shot. The client draws its own
   *  rocket the instant the trigger is pressed, so a visible warhead does not
   *  prove the server accepted the shot. `rejected` means no shotFx echoed back
   *  in time: the server dropped the shot, so no splash was ever resolved. */
  gungameLauncherReport?: GungameLauncherReport;
  /** Most Wanted: the marked operative and what dropping them is worth. */
  bountyTargetId?: string;
  bountyTargetName?: string;
  bountyValue?: number;
  /** The local player is the mark. */
  bountyIsSelf?: boolean;
  /** Bounty points the local player has banked. */
  bountyScore?: number;
  /** What a kill pays right now while carrying the mark. */
  bountyKillValue?: number;
  specialActionLabel?: string;
  specialMode?: boolean;
  specialAmmo?: number;
  /** Flash Breacher rearm timer (ms) and whether its flash is on cooldown. */
  flashBreacherRearmMs?: number;
  /** 0..1 recharge completed, for the V icon's cooldown pie. Used by the
   *  bayonet charge (which has no charges, only a 6 s cooldown). */
  specialCooldownProgress?: number;
  weaponName: string;
  weaponId: string;
  alive: boolean;
  respawnIn: number;
  /** True once the respawn timer has elapsed: the HUD swaps the countdown for
   *  the click-to-respawn prompt instead of reviving the player. */
  respawnReady?: boolean;
  kills: number;
  deaths: number;
  score: number;
  teamScores: { red: number; blue: number };
  teamAlive?: { red: number; blue: number };
  playerTeam?: string; // authoritative viewer team, also available before scoreboard synchronization
  ctfFlags?: CtfFlags;
  hardpoint?: import("./game-mode-rules").HardpointState;
  searchDestroy?: import("./game-mode-rules").SearchDestroyState;
  searchDestroyCarrierAlert?: boolean;
  /** S&D prompt + hold state. `progress` is 0..100 for plant AND defuse. */
  searchDestroyInteraction?: import("./search-destroy-interaction").SearchDestroyInteractionView;
  searchDestroyRoundNotice?: { text: string; at: number };
  searchDestroyCarrierName?: string;
  searchDestroyBombDistance?: number;
  isBombCarrier?: boolean;
  frontierAmmoRemaining?: number;
  orbitalCharge?: number;
  orbitalKillsRequired?:number;
  orbitalReaper?: boolean;
  orbitalWarning?: string;
  mapEvent?: MapEventStatus;
  ctfCarrying?: boolean;
  ctfOvertime?: boolean;
  ctfFlagResetMs?: number;
  ctfNotice?: { label: string; at: number };
  ctfZoneError?: string;
  scoreLimit?: number;  // Kill target (or confirmed tags for Kill Confirmed)
  timeLimitSec?: number; // Room's configured duration (not the countdown)
  confirmations?: number;
  denials?: number;
  denialScoreEnabled?: boolean;
  tagNotice?: { action: "confirm" | "deny"; at: number };
  timeLeft: number;
  unlimitedTime: boolean;
  elapsedSeconds: number;
  scoreboard: ScoreRow[];
  killFeed: KillFeedEntry[];
  lastDeath?: { killer:string; weaponId:string; attachments:string[] };
  spectatorTargetName?: string;
  spectatorTargetHealth?: number;
  spectatorTargetMaxHealth?: number;
  spectatorTargetWeaponId?: string;
  spectatorTargetAmmo?: number;
  spectatorTargetIndex?: number;
  spectatorTargetCount?: number;
  lastElimination?: { at: number; victim: string; headshot: boolean };
  hitMarker: number;     // timestamp of last hit
  headshotMarker?: number;  // Round 20g: timestamp of last headshot hit (distinct visual)
  damageFlash: number;   // timestamp of last damage taken
  riotShieldHitFlash?: number; // softer impact cue when Bulwark absorbs a bullet
  pointerLocked: boolean;
  controllerScoreboard?:boolean;
  ping: number;
  // killstreak callout (timestamp + label) — set when player achieves multi-kill
  killstreak?: { at: number; label: string; color: string; icon: string };
  // damage direction indicator (radians, 0 = front)
  combatThreats?: CombatThreat[];
  damageDir?: number;
  damageDirAt?: number;
  // map info for HUD
  mapName: string;
  aiming: boolean;
  // equipped sight type (lets the HUD render the right reticle/scope overlay)
  sightType: SightType;
  // ADS progress 0..1 (lets HUD fade in the scope overlay smoothly)
  adsProgress: number;
  // True ONLY when the local player is meaningfully ADS-ing with a sniper-class
  // weapon (adsProgress past the scope-in threshold). Drives the dedicated
  // sniper-scope HUD overlay (black vignette + crosshair). Decoupled from
  // `sightType` so it triggers for any sniper regardless of equipped sight.
  scoped: boolean;
  // Round 20h: Local player spawn protection (for first-person shield overlay).
  selfSpawnProtected?: boolean;
  radar?: { size: number; playerX: number; playerZ: number; yaw: number; regions?: { x: number; z: number; w: number; h: number }[]; lava?: { x: number; z: number; w: number; h: number }[]; cover: { x: number; z: number; w: number; h: number }[]; markers: { id: string; x: number; z: number; kind: "ally" | "fire" }[]; hardpoint?: { x: number; z: number; nextX?: number; nextZ?: number; owner?: "red" | "blue" | "contested" | "neutral" } };
  // Dynamic crosshair spread: 0 = tight, 1 = max bloom. Driven by movement,
  // sprinting, jumping, firing — the HUD uses this to size the crosshair gap.
  spreadFactor: number;
  // Whether the player is currently sprinting (drives HUD sprint indicator +
  // weapon-sway visual on the viewmodel).
  sprinting: boolean;
  // Health-regen cooldown: ms since the player last took damage. Regen only
  // starts after REGEN_DELAY (5s). The HUD shows a "regen in Xs" ring while
  // waiting, and a healing pulse when regen is active.
  regenCooldownMs: number;   // 0 when regen is active, > 0 while waiting
  // Sprint stamina (0..100). Drains while sprinting, regens after a short delay
  // when not sprinting (like health regen, but faster). At 0 stamina, sprint is
  // blocked until stamina regens above a small threshold.
  stamina: number;
  staminaCooldownMs: number;
  weaponPickupPrompt?: string;
  // Equipped weapon slot. Drives the HUD's weapon-slot indicator (1/2/3).
  weaponSlot: WeaponSlot;
  // Per-slot weapon names (so the HUD can show all three slots' weapons).
  primaryName: string;
  emptyPrimary?: boolean;
  secondaryName: string;
  meleeName: string;
  wonderName?: string;
  // Per-slot weapon IDs (so the HUD can show a category-color dot per slot).
  primaryWeaponId: string;
  secondaryWeaponId: string;
  meleeWeaponId: string;
  wonderWeaponId?: string;
  wonderCharges?: number;
  wonderChargeMax?: number;
  wonderSlotCooldownMs?: number;
  wonderSlotChargeTotalMs?: number;
  sightAttachmentId?: string | null;
  aimDistanceMeters?: number | null;
  wonderShieldHp?: number;
  wonderShieldRechargeMs?: number;
  mechArmor?:number;
  mechArmorMax?:number;
  mechMinigunAmmo?:number;
  mechSecondaryAmmo?:number;
  mechSecondaryName?:string;
  mechEnterAvailable?:boolean;
  railChargePercent?:number;
  chronoRecallMs?:number;
  riotShieldHp?: number;
  riotShieldRaised?: boolean;
  riotShieldRechargeMs?: number;
  wonderRechargeMs?: number;
  turretDeployPending?: boolean;
  turretDeployFailed?: boolean;
  // survival mode info (undefined for FFA/TDM)
  survivalObjective?: SurvivalObjective;
  survivalObjectiveHint?: string;
  survivalSpecialistHints?: string[];
  survivalWave?: number;
  operation?: OperationState;
  operationNotice?: {kind:"objective"|"intel"|"challenge";message:string;at:number};
  operationWaypoint?: {x:number;z:number;distance:number;angle:number;vertical:number};
  operationIntel?: {x:number;z:number};
  survivalTier?: SurvivalTier;
  survivalUpgradeOffer?: SurvivalUpgradeOffer;
  survivalPaused?: boolean;
  survivalUpgradePendingCount?: number;
  survivalUpgradeSecondsLeft?: number;
  survivalUpgradeRanks?: SurvivalUpgradeRanks;
  survivalPlayerRanks?: Record<string,SurvivalUpgradeRanks>;
  survivalDownedLeft?: number;
  survivalModifierNames?: string[];
  survivalBossWave?: boolean;
  survivalEnemiesLeft?: number;
  survivalReinforcements?: number;
  survivalMaxReinforcements?: number;
  survivalDowned?: boolean;
  survivalWaitingForWave?: boolean;
  survivalPrepLeft?: number;
  survivalWaveActive?: boolean;
  // Round 18-b: wave banner — timestamp (ms) when the current wave started.
  // The HUD shows a "WAVE N — X enemies incoming" banner for ~3.5s after this.
  survivalWaveBannerAt?: number;
  // Gun Game progression (gungame mode only). Undefined for non-gungame modes.
  // `gungameIndex` is 0-based (the tier the local player is currently on);
  // `gungameTotal` is the progression length (number of weapons to cycle).
  // `gungameWeapons` is the actual per-match weapon ID list (so the HUD can
  // render the exact tier strip — different matches have different lists).
  gungameIndex?: number;
  gungameTotal?: number;
  gungameWeapons?: string[];
  // ---- Pre-match countdown ----
  // When > 0, the match is in a "get ready" phase before gameplay begins.
  // The HUD renders a big centered countdown (5..4..3..2..1..GO!) and the
  // engine suppresses player input, bot AI, firing, and the match timer.
  // Set to 5 on match start (offline constructor / online matchStarted).
  preMatchCountdown?: number;
}

export interface ScoreRow {
  id: string; name: string; team: string; kills: number; deaths: number; score: number; isBot: boolean; isSelf: boolean; isBombCarrier?: boolean;
}

export interface MatchEndResult {
  kills: number; deaths: number; headshots: number; assists?: number; won: boolean; score: number; mode: GameMode;
  matchRunId?: string;
  onlineMatchToken?: string;
  standings: { id: string; name: string; team: string; kills: number; deaths: number; score: number; assists?: number; isBot: boolean }[];
  durationSec?: number;
  completed?: boolean; // natural finish or early exit
  placement?: number;
  multikills?: number;
  // Highest chain with at most five seconds between consecutive kills.
  // Drives the player's lifetime bestKillstreak stat
  // (Triple Threat / Killstreak King / Untouchable Force achievements).
  bestStreak?: number;
  maxNoDeathStreak?: number;
  defenseKills?: number;
  flagReturns?: number;
  maxScoreDeficit?: number;
  participants?: number;
  weaponId?: string;
  survivalWaves?: number;
  operation?: OperationState;
  survivalTier?: SurvivalTier;
  // Per-kill difficulty breakdown (one entry per kill). Used by the rewards API
  // to scale XP/credits by victim difficulty. Values: easy|normal|hard|veteran|enemy_player.
  killDifficulties?: string[];
  // Per-weapon kill/headshot tallies for the match. In Gun Game the player cycles
  // through every weapon in GUN_GAME_PROGRESSION, so we attribute each kill to the
  // weapon actually held when the kill was scored (instead of attributing all
  // kills to the match-start weapon). The rewards API uses this map to evaluate
  // per-weapon skin challenges for EVERY weapon the player used — so the
  // Breacher's "Close Quarters" challenge progresses on gungame shotgun kills.
  // Undefined for non-gungame modes (legacy callers); the API falls back to
  // attributing all kills to `weaponId`.
  perWeaponKills?: Record<string, { kills: number; headshots: number }>;
  perWeaponActions?: Record<string, Partial<Record<WeaponConditionMetric, number>>>;
  mapId?: string;
  /** Actual room atmosphere at match completion, including live exits. */
  timeOfDay?: TimeOfDay;
  perAttachmentKills?: Record<string, number>;
  modeStats?: {
    searchDestroy?: { redRounds: number; blueRounds: number; roundsPlayed: number; playerRoundsWon?:number; plants?:number; defuses?:number };
    hardpoint?: { redObjectiveSeconds: number; blueObjectiveSeconds: number; contestedSeconds: number; redScore: number; blueScore: number; playerObjectiveSeconds?:number };
    frontier?: { ammoRemaining: number };
  };
  confirmations?: number;
  denials?: number;
}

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
  knifeNextAt?: number;
  reloadingUntil: number;
  strafeDir: number;
  moveSpeed: number;
  sprinting?: boolean;
  aiming?: boolean;
  attachments: Record<AttachmentSlot, string | null>;
  primaryAttachments?: BotAttachmentMap;
  secondaryAttachments?: BotAttachmentMap;
  // vertical navigation: try to climb to high ground when target is above
  wantsHighGround: boolean;
  highGroundPatrol?:HighGroundGoal|null;
  highGroundExpiresAt?:number;
  // reaction delay before first shot at a newly-acquired target (ms timestamp)
  acquiredTargetAt: number;
  // ---- Humanization fields ----
  // Per-bot skill (0..1). Lower = more missed shots, slower reaction, worse tracking.
  skill: number;
  // Burst fire: for auto weapons, fire N rounds then pause. Tracks remaining burst shots
  // and the timestamp when the next burst may start.
  burstShotsLeft: number;
  burstEndsAt: number;
  // Spray drift: accumulates while firing (simulating uncompensated recoil). Decays
  // when not firing. Applied as extra yaw/pitch offset on each shot.
  sprayDriftYaw: number;
  sprayDriftPitch: number;
  // Last fired timestamp — used to detect sustained fire for drift accumulation.
  lastFiredAt: number;
  // Aim error: a slow-varying random offset added to the bot's aim. Simulates the
  // imprecision of a human tracking a moving target.
  aimErrorYaw: number;
  aimErrorPitch: number;
  nextAimErrorAt: number;
  // Reload intent: bots reload earlier than empty when safe.
  wantsReload: boolean;
  // The resolved difficulty for this bot (never "mixed" — that's rolled at
  // spawn time into one of easy/normal/hard/veteran). Used for rewards scaling.
  difficulty: Exclude<BotDifficulty, "mixed">;
  archetype: BotArchetype;
  secondaryWeaponId?:string;
  primaryWeaponId?:string;
  frontierPresetId?: import("./game-mode-rules").FrontierLoadoutPresetId;
  secondaryAmmoInMag?:number;
  nextWeaponSwitchAt?:number;
  wonderEquippedUntil?:number;
  wonderReturnWeaponId?:string;
  ctfGuarding?: boolean;
  idleLookYaw?: number;
  // ---- Stuck detection / recovery ----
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
  lastPosX: number;
  lastPosZ: number;
  nextCombatJumpAt?:number;
  cornerUntil?:number;
  nextCornerAt?:number;
  envJumpVelocityY?: number;
  envLaunchX?: number;
  envLaunchZ?: number;
}

interface Combatant {
  id: string;
  name: string;
  team: string;
  isBot: boolean;
  isSelf: boolean;
  perkId?: string;
  botWonderId?: string;
  pos: Vec3;
  yaw: number;
  pitch: number;
  health: number;
  alive: boolean;
  weaponId: string;
  weaponSkinId: string;
  playerSkinId: string;
  akimbo?: boolean;
  akimboSightId?: string;
  akimboBarrelId?: string;
  charmId?: string;
  nameplateId?: string;
  kills: number;
  deaths: number;
  score: number;
  // local (offline bots) AI fields
  ai?: BotAI;
  group?: THREE.Group;
  nameSprite?: THREE.Sprite;
  healthBar?: THREE.Mesh;
  healthBarBg?: THREE.Mesh;
  survivalRole?: SurvivalRole;
  survivalMaxHealth?: number;
  survivalAbilityLeft?: number;
  bossMaxHealth?: number;
  eliteMaxHealth?: number;
  bossCharge?: number;
  bossVisual?: SurvivalBossVisual;
  downed?:boolean;
  skinMaterial?: THREE.MeshStandardMaterial;
  thermalOverlays?: THREE.Mesh[];
  remoteWeaponDetails?: THREE.Object3D[];
  // humanoid animation parts
  parts?: HumanoidParts;
  walkPhase?: number;
  lastFireRecoil?: number;
  // team ring at feet
  teamRing?: THREE.Mesh;
  // Friendly chevron: a floating diamond above the head for teammates (TDM).
  // Helps players distinguish friendlies from enemies at a glance, even at range.
  friendlyMarker?: THREE.Mesh;
  // Death animation: timestamp when the combatant died (mesh still visible
  // while the fall animation plays out). 0 = not dead / no anim playing.
  deathAnimAt?: number;
  deathAnimDur?: number;   // total duration of the fall animation (ms)
  deathPoseStart?: ThirdPersonDeathPoseStart; // held weapon/arm pose captured at the instant of death
  // Gun Game progression (offline gungame only) — 0-based tier index into
  // GUN_GAME_PROGRESSION. Undefined for non-gungame matches.
  gungameIndex?: number;
  // Round 19e: Spawn protection — timestamp (ms, Date.now()) until which this
  // combatant is immune to damage. Set by the server on spawn/respawn. The
  // client reads it from snapshots and shows a shield aura while active.
  spawnProtectedUntil?: number;
  // Shield mesh for spawn protection visual (created in addCombatantMesh,
  // toggled in updateCombatantMeshes).
  riotShieldHp?: number;
  riotShieldRaised?: boolean;
  riotShieldReadyAt?: number;
  riotShieldModel?: THREE.Group;
  shieldMesh?: THREE.Mesh;
}

interface HumanoidParts {
  root: THREE.Group;       // same as c.group
  torso: THREE.Object3D;
  head: THREE.Object3D;
  upperArmL: THREE.Object3D;
  upperArmR: THREE.Object3D;
  lowerArmL: THREE.Object3D;
  lowerArmR: THREE.Object3D;
  upperLegL: THREE.Object3D;
  upperLegR: THREE.Object3D;
  lowerLegL: THREE.Object3D;
  lowerLegR: THREE.Object3D;
  weaponStub: THREE.Object3D;
  /** Weapon-relative hand targets. Both arms are solved against these each frame. */
  weaponHoldRight: THREE.Vector3;
  weaponHoldLeft: THREE.Vector3;
  weaponBase: THREE.Vector3;
  weaponMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
}

// The character is 1.8m tall. Two slightly articulated 42cm segments reach
// the handgun grip and the rear handguards of even the longest weapons.
const BOT_UPPER_ARM_LENGTH = 0.42;
const BOT_FOREARM_LENGTH = 0.42;
const BOT_WEAPON_VISUAL_SCALE = WORLD_WEAPON_VISUAL_SCALE;

/**
 * Solve a two-segment arm in character-local space. The shoulder pivot has
 * a child at local (0, -upperLength, 0) for the elbow, and the glove at local
 * (0, -forearmLength, 0). Both meshes therefore follow the same IK target.
 *
 * An outward/backward elbow preference avoids the elbows passing through the
 * chest, while preserving a plausible elbow bend during weapon recoil.
 */
function poseBotArm(
  shoulder: THREE.Object3D,
  forearm: THREE.Object3D,
  target: THREE.Vector3,
  side: 1 | -1,
): void {
  const origin = shoulder.position;
  const toTarget = target.clone().sub(origin);
  const distance = Math.max(0.001, toTarget.length());
  const dir = toTarget.multiplyScalar(1 / distance);
  const reach = Math.min(distance, BOT_UPPER_ARM_LENGTH + BOT_FOREARM_LENGTH - 0.001);

  // Bend the elbow to the outside of the body and slightly rearward/down.
  const outward = new THREE.Vector3(side * 0.85, -0.60, -0.45);
  outward.addScaledVector(dir, -outward.dot(dir));
  if (outward.lengthSq() < 0.00001) outward.set(side, 0, 0);
  outward.normalize();

  const toward = (reach * reach + BOT_UPPER_ARM_LENGTH ** 2 - BOT_FOREARM_LENGTH ** 2) / (2 * reach);
  const sideways = Math.sqrt(Math.max(0, BOT_UPPER_ARM_LENGTH ** 2 - toward * toward));
  const elbow = origin.clone().addScaledVector(dir, toward).addScaledVector(outward, sideways);
  const upperDir = elbow.sub(origin).normalize();
  const boneDown = new THREE.Vector3(0, -1, 0);
  shoulder.quaternion.setFromUnitVectors(boneDown, upperDir);

  // For an unreachable target, point the wrist at the closest reachable point.
  const reachableHand = origin.clone().addScaledVector(dir, reach);
  const elbowPosition = origin.clone().addScaledVector(upperDir, BOT_UPPER_ARM_LENGTH);
  const lowerDir = reachableHand.sub(elbowPosition).normalize();
  lowerDir.applyQuaternion(shoulder.quaternion.clone().invert());
  forearm.quaternion.setFromUnitVectors(boneDown, lowerDir);
}

// Shared limb-inclusive humanoid ray collision (see combat-hitboxes.ts).

// ---- Vertical collision helpers -------------------------------------------
// Returns the highest walkable surface at (x,z) that is at or below feetY + stepTolerance.
function groundHeightAt(cover: CoverBox[], x: number, z: number, feetY: number, radius: number): number {
  let ground = 0; // arena floor
  for (const cov of cover) {
    const cx = cov.pos[0], cz = cov.pos[2];
    const hx = cov.size[0], hz = cov.size[2];
    const topY = cov.pos[1] + cov.size[1];
    // Ladder rungs support a climber who has reached them, but never yank the
    // player up a rung per frame: climbing speed is applied by updateMovement.
    const reach = cov.ladder ? radius + 0.05 : radius * 0.5;
    if (cov.ladder ? topY > feetY + 0.06 : topY > feetY + BOT_STEP_HEIGHT) continue;
    if (topY <= ground) continue;
    if (Math.abs(x - cx) < hx + reach && Math.abs(z - cz) < hz + reach) {
      ground = topY;
    }
  }
  return ground;
}

/** How far below the feet a rung can still be grabbed. Without this a player
 *  standing on the deck could not start climbing down: every rung of the column
 *  is at or under the feet up there. */
const LADDER_REACH_BELOW = 0.9;

/** The ladder rung volume the actor is holding, if any. Rungs above the feet
 * keep the climb going; the top rung only counts once the feet have reached it. */
function ladderAt(cover: CoverBox[], x: number, z: number, feetY: number, radius: number): CoverBox | null {
  for (const cov of cover) {
    if (!cov.ladder) continue;
    const topY = cov.pos[1] + cov.size[1], bottomY = cov.pos[1] - cov.size[1];
    // Rungs below the feet are still held: standing on a deck at the ladder's
    // crest has to let a player grab it and climb back down. Only rungs far
    // below the feet (more than one body of travel) are out of reach.
    if (topY <= feetY - LADDER_REACH_BELOW) continue;
    if (bottomY > feetY + PLAYER_HEIGHT * 0.6) continue; // rung above the hands: nothing to hold
    if (Math.abs(x - cov.pos[0]) < cov.size[0] + radius && Math.abs(z - cov.pos[2]) < cov.size[2] + radius) return cov;
  }
  return null;
}

type OfflineProximityMine = { pos: Vec3; mesh: THREE.Group; ownerId: string; ownerTeam: string };
/** Detailed static props whose many primitive parts are merged into a few
 *  draw calls after build. Nothing references their children afterwards and
 *  none of them is destructible (their colliders are concrete/reinforced). */
const STATIC_BATCHED_PROP_KINDS: ReadonlySet<string> = new Set([
  "container", "crane", "ladder", "dock", "boat", "sarcophagus", "terminal",
  "ruin", "temple", "tree", "bush", "rock",
  "furnace", "conveyor", "hydraulic_press", "vent_stack", "storage_rack",
  "generator", "steel_coil", "industrial_pipe",
  "molten_crucible", "robotic_arm", "cooling_silo", "transformer_bank", "foundry_hopper",
  "ancient_statue", "stone_obelisk", "brazier_pedestal", "stone_arch", "carved_stela", "jungle_fern", "vine_column",
  "cryo_pod", "holo_table", "reactor_pylon", "cargo_pod", "airlock_portal", "shield_emitter", "sensor_array", "energy_conduit",
  "rail_signal", "snow_shed", "freight_car", "ice_block", "plow_blade", "buffer_stop", "signal_gantry",
  "cell_block", "vault_door", "cctv_mast", "server_blade", "evidence_shelf", "decon_shower", "pipe_collar",
  "turbine_housing", "penstock", "draft_tube", "spillway_gate", "switchgear", "maintenance_crane", "flood_siren",
]);

/** World-space hardpoint colours, matching TEAM_IDENTITIES (teal Alpha, violet
 *  Bravo) with yellow reserved for neutral/contested. */
export const HARDPOINT_OWNER_HEX = { alpha: 0x14b8a6, bravo: 0x8b5cf6, neutral: 0xfacc15 } as const;

export class FPSEngine {
  private container: HTMLElement;
  private opts: EngineOptions;
  private renderer!: THREE.WebGLRenderer;
  // Lazy NVG lens pass; no extra allocations for normal gameplay.
  private nvgScopePass: NvgScopePass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  // Timer replaces deprecated THREE.Clock. Advance it once per animation frame.
  private timer = new THREE.Timer();
  private raf = 0;
  private disposed = false;

  // current map
  private map: MapDef;
  private actorIndex = new ActorSpatialIndex<Combatant>();
  private movementSendBudget = new MovementSendBudget();
  private movementPackets = 0;
  private frameSamples = new PerformanceSamples();
  private updateSamples = new PerformanceSamples();
  private renderSamples = new PerformanceSamples();
  private worldLightBudget: WorldLightBudget | null = null;
  private highGroundCache:{source:MapDef["props"];cover:MapDef["cover"];goals:HighGroundGoal[]}|null=null;
  // Only expensive A* searches are budgeted. Every bot still moves and collides each frame.
  private botRouteBudget = new BotRouteBudget();
  private botEnemySearchCache = new Map<string,{nextAt:number;targetId:string|null}>();
  // Target intent lasts beyond the short perception cache, so bots can maintain focus fire.
  private botTargetMemory = new Map<string,{targetId:string;until:number}>();
  private botAnimationAt = new Map<string,number>();
  // Decorative interior detail is distance-culled; collision never is.
  private cityInteriorDetailGroups:{node:THREE.Group;x:number;z:number}[]=[];
  private nextCityDetailUpdate=0;
  private renderFrameMs=16.7;
  private nextRenderQualityCheck=0;
  private renderResolutionScale=1;
  private renderMode():RenderQuality { return this.opts.renderQuality??"balanced"; }
  private isCityMap():boolean { return this.map.biome==="city"||this.map.biome==="city_day"; }
  private renderCap():number {
    return Math.min(window.devicePixelRatio,
      pixelRatioCap(this.renderMode(),this.isCityMap(),
        Math.max(this.opts.botCount,this.combatants.size)>=16));
  }
  private updateRenderBudget(now:number,elapsedMs:number){
    // The last requestAnimationFrame interval includes both CPU and GPU stalls.
    // Ignore background-tab catchup and adapt on all maps, not only the city.
    if(document.hidden||elapsedMs<=0||elapsedMs>=1000)return;
    this.renderFrameMs=this.renderFrameMs*.94+elapsedMs*.06;
    if(now<this.nextRenderQualityCheck)return;
    this.nextRenderQualityCheck=now+1800;
    const cap=this.renderCap();
    const floor=Math.min(cap,Math.max(.7,cap*.65));
    const next=this.renderFrameMs>28?Math.max(floor,this.renderResolutionScale-.12):
      this.renderFrameMs<18?Math.min(cap,this.renderResolutionScale+.08):
      Math.min(cap,this.renderResolutionScale);
    if(Math.abs(next-this.renderResolutionScale)>.005){
      this.renderResolutionScale=next;
      this.renderer.setPixelRatio(next);
    }
  }
  private updateCityDetailVisibility(now:number){
    if(now<this.nextCityDetailUpdate)return;
    this.nextCityDetailUpdate=now+350;
    const x=this.camera.position.x,z=this.camera.position.z;
    const distance=cityDetailDistance(this.renderMode());
    for(const item of this.cityInteriorDetailGroups)
      item.node.visible=Math.abs(item.x-x)<distance&&Math.abs(item.z-z)<distance;
  }
  /** Perches every map can offer: the authored city rooftops/bandstands plus
   * decks derived from the map's own collision (containers, catwalks, bridge
   * towers, tree platforms), so bots take high ground wherever it exists. */
  private highGroundGoals():HighGroundGoal[]{
    const city=this.map.biome==="city"||this.map.biome==="city_day";
    if(this.highGroundCache?.source!==this.map.props||this.highGroundCache?.cover!==this.map.cover)
      this.highGroundCache={source:this.map.props,cover:this.map.cover,
        goals:mergeHighGroundGoals(city?cityHighGroundGoals(this.map.props??[]):[],
          surfaceHighGroundGoals(this.map))};
    return this.highGroundCache!.goals;
  }
  /** Shared static broadphase with a live dynamic-overlay query on every map. */
  private coverIndex():CoverSpatialIndex { return mapCoverIndex(this.map); }
  private coverNear(x:number,z:number,pad=3):CoverBox[]{
    return this.coverIndex()?.near(x,z,pad)??this.map.cover;
  }
  private coverAlong(a:Vec3,b:Vec3,pad=2):CoverBox[]{
    return this.coverIndex()?.along(a[0],a[2],b[0],b[2],pad)??this.map.cover;
  }
  private coverForRay(origin:Vec3,dir:Vec3,range:number):CoverBox[]{
    if(!Number.isFinite(range)||range<0||!origin.every(Number.isFinite)||!dir.every(Number.isFinite))return this.map.cover.filter(occludesShots);
    // Ladder rungs are climb volumes, not cover: shots pass exactly where
    // movement and line of sight already pass (mirrored on the server).
    return this.coverAlong(origin,[origin[0]+dir[0]*range,origin[1]+dir[1]*range,origin[2]+dir[2]*range],.001).filter(occludesShots);
  }

  /** Read-only developer diagnostics; render time is CPU submission time,
   * while frame intervals include observed GPU/browser stalls. */
  getPerformanceStats() {
    const info=this.renderer.info;
    return { mapId:this.map.id, actors:this.combatants.size, pixelRatio:this.renderer.getPixelRatio(),
      frameMs:this.frameSamples.summary(), updateMs:this.updateSamples.summary(),
      renderMs:this.renderSamples.summary(), drawCalls:info.render.calls, triangles:info.render.triangles,
      geometries:info.memory.geometries, textures:info.memory.textures,
      shaderPrograms:info.programs?.length??0, movementPackets:this.movementPackets };
  }
  private surfaceMaterials: MapSurfaceMaterials | null = null;
  private gardenMaterial: THREE.MeshStandardMaterial | null = null;
  /** Procedural prop surfaces (painted containers, dock timber, hulls), keyed by recipe. */
  private propSurfaceMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private environmentTime = 0;
  private environmentWalls = new Map<string, number>();
  private floodgateBackdrop:THREE.Group|null=null;
  private floodgateFreight:THREE.Group|null=null;
  private floodgateBreachAt:number|null=null;
  private whiteoutSnow:THREE.Points|null=null;
  private environmentMeshes = new Map<string, THREE.Group>();
  private lavaTime = { value: 0 };
  private environmentCooldown = new Map<string, number>();


  // player
  private pos = new THREE.Vector3(0, 0, 0);
  private vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private health = MAX_HEALTH;
  private alive = true;
  private respawnAt = 0;
  /** The death timer is out: the player comes back when they click, never on
   *  their own. Bots still cycle automatically (server side). */
  private respawnReady = false;
  private respawnRequestedAt = 0;
  private onGround = true;
  private cameraFeetY: number | null = null;
  private lastGroundedAt = -Infinity;
  private lastJumpPressedAt = -Infinity;
  private wasJumpHeld = false;
  /** True while the local player is holding a ladder rung volume this frame. */
  private climbingLadder = false;
  private touchAutoSprintActive = false;

  // weapon
  // The equipped weapon is ONE value (id + stats + sight + magazine), not a set
  // of fields that can disagree. It is written only by equipWeapon(); the
  // triple below is a read-only projection of it for the hundreds of call sites
  // that just want "what am I holding".
  private equipped: EquippedWeapon = equippedWeapon({ id: "rifle_ar", ammoInMag: 0 });
  private get weaponId(): string { return this.equipped.id; }
  private get eff(): EffectiveStats { return this.equipped.eff; }
  private ammoInMag = 30;
  // ---- Round 19o: Per-slot ammo tracking ----
  // Previously, swapping weapons reset ammo to full (this.ammoInMag = this.eff.magSize).
  // This meant reloading the primary also "reloaded" the secondary — the player could
  // swap to a full mag without actually reloading. Now we track ammo per-slot and
  // preserve it across swaps. Each slot's ammo is only refilled by an explicit reload
  // of THAT slot, or on respawn.
  private primaryAmmoInMag = 30;
  private secondaryAmmoInMag = 12;
  // Akimbo may be equipped in BOTH the primary shotgun and secondary pistol
  // slots. Preserve each gun's independent magazines and fire clocks on swaps.
  private akimboAmmoBySlot:Record<"primary"|"secondary",Record<AkimboHand,number>>={
    primary:{left:6,right:6},secondary:{left:6,right:6},
  };
  private akimboLastHandShotBySlot:Record<"primary"|"secondary",Record<AkimboHand,number>>={
    primary:{left:-Infinity,right:-Infinity},secondary:{left:-Infinity,right:-Infinity},
  };
  private akimboAmmo:Record<AkimboHand,number>=this.akimboAmmoBySlot.primary;
  private akimboLastHandShot:Record<AkimboHand,number>=this.akimboLastHandShotBySlot.primary;
  private akimboPending:Record<AkimboHand,number>={left:-Infinity,right:-Infinity};
  private akimboRightDown=false;
  private akimboRightPressedThisFrame=false;
  private touchAkimboRight=false;
  private touchAkimboRightPressedThisFrame=false;
  private akimboKick:Record<AkimboHand,number>={left:0,right:0};
  private useAkimboSlot(slot:WeaponSlot){
    const key=slot==="secondary"?"secondary":"primary";
    this.akimboAmmo=this.akimboAmmoBySlot[key];
    this.akimboLastHandShot=this.akimboLastHandShotBySlot[key];
    this.akimboPending.left=this.akimboPending.right=-Infinity;
  }
  private resetAkimboAmmo(){
    for(const slot of ["primary","secondary"] as const){
      const capacity=akimboHandCapacity(slot==="primary"
        ?this.primaryEff.magSize:this.secondaryEff.magSize);
      this.akimboAmmoBySlot[slot]={left:capacity,right:capacity};
      this.akimboLastHandShotBySlot[slot]={left:-Infinity,right:-Infinity};
    }
    this.useAkimboSlot(this.currentSlot);
  }
  private refillCurrentAkimboAmmo(){
    const capacity=akimboHandCapacity(this.eff.magSize);
    if(this.opts.mode==="frontier"&&this.frontierAmmoRemaining!==undefined){
      // Frontier ammo is a total-round pool. Reload transfers reserve into the
      // cylinders; it must never manufacture rounds or refill already-full hands.
      let reserve=Math.max(0,this.frontierAmmoRemaining-this.akimboAmmo.left-this.akimboAmmo.right);
      for(const hand of ["left","right"] as const){
        const missing=Math.max(0,capacity-this.akimboAmmo[hand]);
        const loaded=Math.min(missing,reserve);
        this.akimboAmmo[hand]+=loaded;reserve-=loaded;
      }
      this.ammoInMag=this.akimboAmmo.left+this.akimboAmmo.right;
    }else{
      this.akimboAmmo.left=capacity;this.akimboAmmo.right=capacity;
    }
    this.akimboPending.left=this.akimboPending.right=-Infinity;
  }
  private isAkimboActive():boolean{
    return isAkimboWeapon(this.weaponId,this.getCurrentAttachments().grip);
  }
  private meleeAmmoInMag = 1;
  private throwingKnifeState: ThrowingKnifeCharges = fullThrowingKnives();
  private lastThrowingKnifeAt = -10000;
  // Bulwark's built-in P-9 has its own magazine, even when holstered.
  private wonderAmmoInMag = 12;
  private riotShieldHp=RIOT_SHIELD_HP;
  private riotShieldReadyAt=0;
  private riotShieldHitFlashAt=0;
  private riotShieldModel:THREE.Group|null=null;
  private lastCountdownSecond=0;
  private lastSearchDestroyBombTickSecond=-1;
  private clusterVolleys=new Map<string,ClusterVolley & {offline:boolean;done:Set<number>;dealt:Map<string,number>;meshes:Map<number,THREE.Mesh>}>();
  private wonderStates = new Map<string, WonderChargeState>();
  // Online deployment is NOT charged locally until server confirms placement.
  // This prevents rejected network/weapon-state packets from starting a
  // recharge timer while no turret exists in the match.
  private turretDeployPending = false;
  private turretDeployRequestedAt = 0;
  private turretDeployFailedAt = 0;
  private lastPlayerRespawnAt = -Infinity;
  private reloading = false;
  private reloadEndsAt = 0;
  private reloadStartedAt = 0;
  private reloadDurationMs = 0;
  // The Hunting Rifle cycles its bolt after every shot. This is a separate
  // firing lock/visual timeline, not a magazine reload or ammo refill.
  private boltActionStartedAt = 0;
  private boltActionUntil = 0;
  // The last shell is ready before its visual return stroke ends. This keeps
  // the final glove/elbow/upper-arm motion smooth without delaying firing.
  private fpReloadRecoveryUntil=0;
  private fpReloadRecoveryWeaponId="";
  // One credit per insert animation. Retained rounds survive sprint, swap and
  // firing interruptions; cancelling mid-cycle cannot undo prior inserts.
  private reloadRoundInserted = false;
  /** The reload timeline can repeat shells without returning the offhand to
   * the gun after each individual insertion. Reset only for a new reload. */
  private reloadShellCycleIndex = 0;
  // Equipment commits when the hand releases the device, not on key-down.
  // The server remains authoritative for damage, charges and cooldowns.
  private equipmentAction: { id: string; startedAt: number; kind: DeployMotion; duration: number; committed: boolean } | null = null;
  // Resources are per-weapon rather than per-slot so swapping cannot reset them.
  private heatStates = new Map<string, HeatState>();
  private boltCharges = 0;
  private boltPickups = new Map<string, { mesh: THREE.Object3D; ownerId: string; pos: Vec3; expiresAt: number; retryAt: number }>();
  private droppedWeaponMeshes = new Map<string,THREE.Object3D>();
  private localBoltSequence = 0;
  private boltFlights = new Map<string, { start: THREE.Vector3; end: THREE.Vector3; born: number; duration: number }>();
  private poisonByVictim = new Map<string, { expiresAt: number; tickAt: number; weaponId: string; damagePerTick?: number; ownerId?:string }>();
  private onlinePoisoned = new Map<string, number>();
  private poisonBubbles = new Map<string, THREE.Group>();
  private wonderFields = new Map<string, { mesh: THREE.Mesh; offline: boolean; ownerId: string; ownerTeam: string; weaponId: string; kind: "flame" | "sludge"; pos: Vec3; radius: number; expiresAt: number; tickAt: number }>();
  private stormMines = new Map<string,{mesh:THREE.Group; pos:Vec3;expiresAt:number;armedAt:number;offline:boolean;ownerId:string;ownerTeam:string}>();
  private stormMineCooldown = new Map<string,number>();
  private smartTags = new Map<string,number>();
  // End of the current ONE-second fuel slice. A released trigger never burns
  // another charge, and unused fuel remains in wonderStates.
  private hellfireActiveUntil = 0;
  private localBurning = new Map<string, number>();
  private onlineBurning = new Map<string, number>();
  private flamePlumes: {mesh:THREE.Mesh;born:number;life:number}[] = [];
  private stormArcMeshes: {mesh:THREE.Mesh;born:number;life:number}[] = [];
  private localWonderSequence = 0;
  private lastShotAt = 0;
  /** When a heat conversion's gauge topped out (see fireOneShot). Drives the
   *  short, predictable auto-vent that rewards burst discipline. */
  private heatOverheatedAt?: number;
  /** Short white flash on the Hyperburst capacitor strip when a group resolves. */
  private hyperburstFlashUntil = 0;
  /** Server-paced Hardpoint objective seconds for the local player. */
  private objectiveScoreSeconds = 0;


  // Burst-fire state: when a burst weapon's trigger is pulled, burstShotsLeft is
  // set to the burst count; the update loop drains it one shot per intra-burst
  // interval. burstEndsAt gates the NEXT allowed burst (between-burst delay).
  private burstShotsLeft = 0;
  private burstNextAt = 0;
  private fanHammerBurstActive = false;
  private burstEndsAt = 0;
  // Melee swing animation timestamp (set when a melee attack fires; positionViewmodel
  // reads this to drive a sweep animation across the swing duration).
  private meleeSwingAt = 0;
  private meleeSwingDur = 380;  // ms
  private aiming = false;
  private adsProgress = 0;
  private precisionChargeStartedAt = -Infinity;

  // viewmodel
  private viewmodel!: THREE.Group;
  private weaponMat!: THREE.MeshStandardMaterial;
  private prestigeTexture: THREE.CanvasTexture | null = null;
  private muzzleFlash!: THREE.Mesh;
  private muzzleLight!: THREE.PointLight;
  private muzzleFlashUntil = 0;
  private akimboLeftFlash:THREE.Mesh|null=null;
  private akimboLeftLight:THREE.PointLight|null=null;
  private akimboLeftFlashUntil=0;
  private viewmodelAkimbo=false;
  private readonly akimboPoseQuat=new THREE.Quaternion();
  private readonly akimboPoseEuler=new THREE.Euler();
  private readonly akimboPosePivot=new THREE.Vector3();
  private sightMesh: THREE.Object3D | null = null;
  // Iron-sight aim line inputs, captured when the viewmodel is built. The ADS
  // pose turns them into the local height that goes on the crosshair (see
  // viewmodel-iron-sight: the reticle sits above the blade, not inside it).
  private ironBladeTipY: number | null = null;
  private ironBladeDepth = 0;
  // The viewmodel's local offset (hip/ADS position) in camera space. Synced to the
  // camera's world transform each frame to position the weapon in front of the camera.
  private vmOffset = new THREE.Vector3(0.20, -0.18, -0.45);
  // Transient viewmodel recoil (decays each frame) — a kick back + up on the weapon.
  private vmRecoilZ = 0;
  private vmRecoilPitch = 0;
  // Camera-local viewmodel parts. Save each part's immutable rest pose so
  // animation always starts from the same geometry and never accumulates drift.
  // Both positions and orientations get the SAME rigid-body quaternion.
  private vmParts: {
    obj: THREE.Object3D;
    base: THREE.Vector3;
    baseQuat: THREE.Quaternion;
    baseScale: THREE.Vector3;
  }[] = [];
  private vmScale = FIRST_PERSON_COMPACT_SCALE;
  // Visual model can lag the active gameplay weapon until the holster handoff.
  private viewmodelWeaponId = "";
  private swapViewmodelPending = false;
  // Camera-local rest grip: the same contact point and rigid weapon transform
  // used by every mesh in vmParts. Reused each frame without allocations.
  private fpSupportGrip = new THREE.Vector3();
  private fpRestHand = new THREE.Vector3();
  private fpShellContacts:ReturnType<typeof firstPersonShellContacts>|null=null;
  private fpActionHand: THREE.Group | null = null;
  private fpSupportArm: { root: THREE.Group; upper: THREE.Mesh; forearm: THREE.Mesh; elbow: THREE.Mesh; shoulder: THREE.Mesh } | null = null;
  // The shoulder stays under the viewmodel, independent of the gun.
  // Its elbow is allowed to drop below the camera edge, as natural FPS arms do.
  private readonly fpShoulder = new THREE.Vector3(-.30, -.45, -.25);
  private readonly fpWrist = new THREE.Vector3();
  private readonly fpRestWrist = new THREE.Vector3();
  private readonly fpElbow = new THREE.Vector3();
  private readonly fpArmDirection = new THREE.Vector3();
  private readonly fpArmUp = new THREE.Vector3(0, 1, 0);
  private fpActionProp: THREE.Group | null = null;
  private fpActionPropId = "";
  private fpHandMat = new THREE.MeshBasicMaterial({color:0x384c58});
  private fpCuffMat = new THREE.MeshBasicMaterial({color:0x1b242b});
  // Round 19g: Reusable temp objects for quaternion-based viewmodel rotation
  // (avoids allocating new Quaternion/Euler objects every frame for every part).
  private _vmTotalQuat = new THREE.Quaternion();
  private _vmTotalEuler = new THREE.Euler();
  private _vmRevolverSide = new THREE.Vector3();

  // ---- Sight system ----
  // Effective sight for the player's loadout (iron if no sight equipped).
  // Resolved inside the equipped value; see equipWeapon().
  private get sightDef(): SightDef { return this.equipped.sight; }
  // Visible laser beam (THREE.Line) — shown when a laser sight is equipped.
  private laserBeam: THREE.Line | null = null;
  private laserDot: THREE.Mesh | null = null;
  // The active projector is a child of its animated weapon (right pistol for Akimbo).
  private laserEmitter: THREE.Object3D | null = null;
  private akimboLeftLaserEmitter: THREE.Object3D | null = null;
  private akimboLeftLaserBeam:THREE.Line|null=null;
  private akimboLeftLaserDot:THREE.Mesh|null=null;
  // Thermal/NVG overlay: brighten the scene lights when ADS with NVG, dim for thermal contrast.
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private nightStars: THREE.Points | null = null;
  private timeOfDay: TimeOfDay = "day";
  private lighting!: ResolvedMapLighting;

  // input
  private keys: Record<string, boolean> = {};
  private mouseDown = false;
  private fanHammerDown = false;
  private mechRightDown=false;
  private mechRightPressed=false;
  private lastMechPrimaryAt=0;
  private lastMechSecondaryAt=0;
  private mechSpinAt=0;
  private railChargeAt=0;
  private railRefundShotAt=-1;
  private railShotLocked=false;
  private mechActive:{id:string;moduleId:string;armor:number;minigunAmmo:number;secondaryAmmo:number;enteredAt:number;expiresAt:number}|null=null;
  private mechDrops=new Map<string,{ownerId:string;pos:Vec3;landAt:number;expiresAt:number;moduleId:string;landed:boolean;enteredBy?:string;mech:WonderWorldVisual;aircraft:WonderWorldVisual}>();
  private phantomDecoys=new Map<string,{pos:Vec3;spawnPos:Vec3;yaw:number;createdAt:number;expiresAt:number;count:number;visual:WonderWorldVisual}>();
  private harbingerDrones=new Map<string,{ownerId:string;ownerTeam:string;pos:Vec3;expiresAt:number;hp:number;moduleId:string;nextShotAt:number;nextScanAt:number;priorityId?:string;offline:boolean;visual:WonderWorldVisual}>();
  private lastHarbingerAimAt=0;
  private chronoAnchor:{pos:Vec3;expiresAt:number}|null=null;
  private chronoMarker:THREE.Mesh|null=null;
  private localCryoSlowUntil=0;
  private stimBoostUntil=0;
  private botCryoSlowUntil=new Map<string,number>();
  private frozenUntil=new Map<string,number>();
  private frozenFx=new Map<string,THREE.Group>();
  private ripperFlights:{group:THREE.Group;start:THREE.Vector3;end:THREE.Vector3;born:number;life:number}[]=[];
  private radialShockwaves:{mesh:THREE.Mesh;born:number;life:number;radius:number}[]=[];
  private mechCockpit:THREE.Group|null=null;
  private mechMuzzles:{minigun:THREE.Mesh;secondary:THREE.Mesh}|null=null;
  private mechMuzzleUntil:{minigun:number;secondary:number}={minigun:0,secondary:0};
  private mechRotary:THREE.Group|null=null;
  private wonderVisualFx:(WonderKillVisual&{born:number})[]=[];
  private mousePressedThisFrame = false;  // for semi-auto / burst: fires only on the press edge
  private pointerLocked = false;
  private inputSuspended = false;
  private controls:ControlSettings={...DEFAULT_CONTROLS};
  private controllerActive=false;
  private controllerButtons:boolean[]=[];
  private controllerNeutral=true;
  private inputAbort=new AbortController();
  private showHealthBars = true;
  private pendingLoadout: LoadoutWire | null = null;

  // touch input (mobile)
  private touchMode = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFiring = false;
  private touchPressedThisFrame = false;  // for semi-auto / burst on touch
  private touchAiming = false;
  private touchJumpQueued = false;
  private touchSprint = false;  // mobile sprint toggle (held)

  // combatants
  private combatants = new Map<string, Combatant>();
  private selfId = "self";
  private ctfFlags: CtfFlags = createCtfFlags();
  private hardpointState?: import("./game-mode-rules").HardpointState;
  private searchDestroyState?: import("./game-mode-rules").SearchDestroyState;
  private searchDestroyPlants=0;
  private searchDestroyDefuses=0;
  private searchDestroyRoundNotice?: {text:string;at:number};
  private searchDestroyRoundFinaleStartedAt = 0;
  private frontierAmmoRemaining?:number;
  private modeInteractHeld=false;
  private modeInteractSentAt=0;
  private ctfFlagMeshes: Record<FlagTeam, THREE.Group> | null = null;
  private ctfNotice: { label: string; at: number } | undefined;
  private ctfCaptures = 0;
  private ctfResetDurationMs = 30000;
  private ctfOvertime = false;
  private orbitalCharge=0;
  private orbitalServerVersion:number|undefined;
  private orbitalSnapshotSeen=false;
  private orbitalWeaponActive=false;
  private orbitalBotHolders=new Map<string,string>();
  private orbitalCore:THREE.Mesh|undefined;
  private orbitalRings:THREE.Mesh[]=[];
  private orbitalMotes:{mesh:THREE.Mesh;origin:Vec3;start:number}[]=[];
  private orbitalPulseRings:{mesh:THREE.Mesh;at:number}[]=[];
  private ctfMarkers: Partial<Record<FlagTeam, THREE.Mesh>> = {};
  private hardpointZoneMarkers: THREE.Group[] = [];
  private ctfBases: Record<FlagTeam, Vec3> = {red:ctfBase("red"),blue:ctfBase("blue")};
  private ctfRulesVerified = false;
  private floodgateServerRulesVersion:number|undefined;

  // tracers
  private tracers: { line: THREE.Line; born: number; life: number }[] = [];
  private ballisticOriginals = new Map<string,CoverBox>();
  private ballisticMeshes = new Map<string,THREE.Object3D>();
  private ballisticDetailMeshes = new Map<string,THREE.Object3D[]>();
  private ballisticDecals = new Map<string,THREE.Object3D[]>();
  private ballisticHp = new Map<string,number>();
  private ballisticDestroyed = new Set<string>();
  private ballisticParticles: {mesh:THREE.Mesh; velocity:THREE.Vector3; born:number; life:number}[] = [];
  private thrownKnives: { mesh: THREE.Group; start: THREE.Vector3; dir: THREE.Vector3; distance: number; born: number; travelMs: number; rotation: THREE.Quaternion }[] = [];
  // Rocket projectiles (visual only — damage is hitscan). Each entry tracks the
  // mesh, its start position, end position (impact point), birth time, and travel
  // duration. The projectile animates from start to end over `travelMs`, then
  // spawns an explosion at the impact point.
  private projectiles: { mesh: THREE.Object3D; start: THREE.Vector3; end: THREE.Vector3; born: number; travelMs: number; damage: number; splashRadius: number; weaponId: string; applyLocalSplash: boolean; ownerId?:string; ownerTeam?:string; mineTarget?:OfflineProximityMine }[] = [];
  // Explosion effects: expanding sphere + point light flash at an impact point.
  private explosionEffects!: ExplosionEffects;
  private deathBombs = new Map<string, { pos: Vec3; explodesAt: number; mesh: THREE.Group; local: boolean; ownerId:string; ownerTeam:string }>();
  private gravityWells = new Map<string, { pos: Vec3; ownerId: string; ownerTeam: string; weaponId: string; radius: number; activatesAt: number; expiresAt: number; offline: boolean; mesh: THREE.Group; light: THREE.PointLight }>();
  private bulletSpitters = new Map<string, { ownerId: string; pos: Vec3; yaw: number; expiresAt: number; nextShotAt: number; lastFiredAt: number; hp: number; mesh: THREE.Group; yawPivot: THREE.Group; barrelPivot: THREE.Group; offline: boolean }>();

  // scoring
  private kills = 0;
  private deaths = 0;
  private headshots = 0;
  private assists = 0;
  private offlineAssistDamage = new Map<string, {damage:number; at:number}>();
  private teamScores = { red: 0, blue: 0 };
  /** Most Wanted: the offline mirror of the server's mark. */
  private bountyState: BountyState = createBountyState();
  /** Bounty points the local player has banked this match. */
  private bountyPoints = 0;
  /** World-space marker over whoever is currently the Most Wanted. */
  private bountyMarker: THREE.Group | null = null;
  // Kill Confirmed collectibles and per-player objectives (separate from kills).
  private kcTags = new Map<string, { tag: KillConfirmedTag; mesh: THREE.Group }>();
  private kcNextTagId = 0;
  private confirmations = 0;
  private denials = 0;
  private denialScoreEnabled = false;
  private tagNotice: { action: "confirm" | "deny"; at: number } | undefined;
  private timeLeft = 360;
  private configuredTimeLimitSec = 360;
  private hasTimeLimit = true;
  private elapsedSeconds = 0;
  private matchEnded = false;
  private readonly matchRunId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  private trackedRafs = new Set<number>();
  private offlinePoisonDots: Array<{
    attacker: Combatant;
    victimId: string;
    deathCount: number;
    victimDeaths: number;
    ticksRemaining: number;
    nextTickInSec: number;
  }> = [];
  private scheduleTrackedRaf(cb: () => void): void {
    if (this.disposed) return;
    const handle = requestAnimationFrame(() => {
      this.trackedRafs.delete(handle);
      if (!this.disposed) cb();
    });
    this.trackedRafs.add(handle);
  }
  private matchFinishingLabel: string | null = null;
  private finaleStartedAt = 0;
  private finaleDeathAges = new Map<string, number>();
  private finaleTimer: ReturnType<typeof setTimeout> | null = null;
  private quickMeleeLastAt = -10000;
  private quickMeleeFeedbackAt = 0;
  private quickMeleeModel: THREE.Group | null = null;
  private swapReadyAt = 0;
  // Only current, audible gunshots appear as enemy pings; teammates are always shown.
  private radarPings = new Map<string, { expiresAt: number }>();
  private killFeed: KillFeedEntry[] = [];

  // killstreak / multikill tracking
  private recentKills: number[] = [];
  private multikillsCount = 0;
  private currentNoDeathStreak = 0;
  private maxNoDeathStreak = 0;
  private defenseKills = 0;
  private flagReturns = 0;
  private maxScoreDeficit = 0;
  private trackScoreDeficit(): void {
    if (this.opts.mode !== "tdm" && this.opts.mode !== "ctf" && this.opts.mode !== "killconfirmed") return;
    const team = this.opts.team;
    if (team !== "red" && team !== "blue") return;
    this.maxScoreDeficit = largestScoreDeficit(this.maxScoreDeficit,
      this.teamScores[team], this.teamScores[team === "red" ? "blue" : "red"]);
  }
  private killChain: KillChainState = { count: 0, lastKillAt: -Infinity };
  // Highest chain with up to five seconds between each consecutive kill.
  // Reset on match start. Forwarded in MatchEndResult so the rewards API can update the
  // player's lifetime bestKillstreak (used by the Triple Threat / Killstreak
  // King / Untouchable Force achievements).
  private bestStreak = 0;
  private lastKillstreak: { at: number; label: string; color: string; icon: string } | null = null;

  // damage direction indicator
  private lastDamageDir: number | null = null;
  private lastDamageDirAt = 0;

  // health regen: after REGEN_DELAY ms without taking damage, regen REGEN_RATE HP/sec
  private lastDamageAt = 0;
  private static readonly REGEN_RATE = 26;    // faster healing between encounters
  // Tracks the last health value received from the server snapshot. Used by the
  // online health-sync logic to distinguish "server says new damage" (server
  // health DROPPED) from "server health is stale" (server hasn't run regen, so
  // its value is frozen at the last damage — client is regenerating ahead of
  // it). Without this, the client's regen to 100 gets snapped back to the stale
  // server value every snapshot (the "reaches 100 then returns to pre-regen
  // value" bug).
  private lastServerHealth = MAX_HEALTH;

  // Sprint stamina: drains while sprinting, regens after a short delay when not.
  // At 0 stamina, sprint is blocked until stamina regens above the resume threshold.
  private stamina: number = SPRINT_STAMINA.maximum;
  private lastSprintAt = 0;         // performance.now() of last sprint frame

  // ---- Weapon slot system (primary / secondary / melee) ----
  // The local player's currently equipped slot. weaponId always reflects the
  // active weapon; the slot is tracked separately so the HUD can show 1/2/3.
  private currentSlot: WeaponSlot = "primary";
  private equipmentCharges = 0;
  private equipmentLastAt = -10000;
  private equipmentNextRechargeAt = 0;
  private deployedCovers = new Map<string,{cover:DeployedCover;mesh:THREE.Group}>();
  private equipmentFlashUntil = 0;
  private equipmentFlashAudioUntil = 0;
  private specialFireMode = false;
  private specialAmmoRemaining = new Map<string,number>();
  private localSuppressionUntil = 0;
  private offlineSuppressionProgress = new Map<string,{value:number;lastAt:number}>();
  private botSuppressionUntil = new Map<string,number>();
  private localSpecialFlashAt = -10000;
  /** Electron Precision Charge lockout: a maximum-charge shot must cool down
   * before another can be fired (matches the Annihilator's trade-off). */
  private precisionChargeLockedUntil = -Infinity;
  /** 0..1 smoothing for the reload pose so ADS can interrupt it visibly. */
  private reloadPoseWeight = 0;
  /** Mounted special-attachment hardware whose status material changes per frame. */
  private specialHardware: {group:THREE.Group;status:THREE.MeshBasicMaterial;statusLight:THREE.PointLight|null;modeCaps:THREE.Mesh[];weaponId:string}|null = null;
  /** Wall-clock (performance.now) when the bayonet charge becomes usable again. */
  private localBayonetReadyAt = 0;
  private bayonetChargeActive = false;
  private bayonetChargeYaw = 0;
  private bayonetChargeDir = new THREE.Vector3();
  private bayonetChargeStartedAt = 0;
  private bayonetTunnelGroup:THREE.Group|null=null;
  private bayonetChargeBlade:THREE.Group|null=null;
  private specialSmokeVisuals = new Map<string,{group:THREE.Group;born:number;expiresAt:number;radius:number}>();
  private specialGrenadeFlights:Array<{mesh:THREE.Mesh;from:Vec3;to:Vec3;born:number;life:number;weaponId:string;attachmentId:string;offline:boolean}> = [];
  private equipmentPreviewLine: THREE.Line | null = null;
  private touchEquipmentAiming = false;
  private equipmentAdsBlockedUntil = 0; // Taser: ADS-only; movement and hip-fire work
  private offlineMines: OfflineProximityMine[] = [];
  private botTacticalState = new Map<string,{ id:EquipmentId;charges:number;nextAt:number;rechargeAt?:number }>();
  private botWonderCharges = new Map<string,WonderChargeState>();
  private botFlashUntil = new Map<string,number>(); // Sensory blindness only, never immobilization
  private offlineCdpHits = 0;
  private botTacticalAdsBlockedUntil = new Map<string,number>(); // Taser only
  /** Arc/flash status visuals on affected opponents, disposed on expiry. */
  private tacticalStatusVisuals = new Map<string,{group:THREE.Group;expiresAt:number;effect:"stun"|"flash"}>();
  private tacticalBlastRings: {mesh:THREE.Mesh;born:number;duration:number;radius:number}[] = [];
  private remoteEquipmentMines = new Map<string, THREE.Group>();
  private primaryWeaponId: string;
  private secondaryWeaponId: string;
  private meleeWeaponId: string;
  private wonderWeaponId: string;
  private wonderModuleId="";
  private wonderSkinId="";
  private wonderKillEffectId="";
  // Per-slot effective stats (precomputed on swap to avoid recompute each shot).
  private primaryEff: EffectiveStats;
  private secondaryEff: EffectiveStats;
  private meleeEff: EffectiveStats;
  private wonderEff: EffectiveStats;
  private primarySight: SightDef;
  private secondarySight: SightDef;
  private meleeSight: SightDef;
  private wonderSight: SightDef;
  // Cosmetic swap timestamp; does not affect readiness, ammo, or network timing.
  private swapAnimAt = 0;
  // Last slot before switching (for quick-swap with Q)
  private lastSlot: WeaponSlot = "secondary"; // Q works on first press: primary -> secondary

  // ---- Sprint + dynamic spread ----
  // Sprinting is triggered by Shift + forward movement. While sprinting, the
  // viewmodel sways side-to-side, the crosshair opens up (higher spread), and
  // the player can't fire (must release sprint or ADS first).
  private sprinting = false;
  private sprintPhase = 0;       // accumulator for the sway sine
  private currentSpread = 0;     // 0..1 dynamic spread factor (drives HUD crosshair)
  private shotBloom = 0; // additional inaccuracy from repeated fire; decays on pause
  private lastBloomShotAt = -10000;
  private lastFootstepAt = 0;    // throttle footstep SFX
  // Bounded, physics-sourced audio stimulus journal (no per-frame sound raycasts).
  private botNoises:BotNoise[]=[];
  private publishBotNoise(noise:BotNoise):void {
    this.botNoises.push({...noise,pos:[...noise.pos] as Vec3});
    if(this.botNoises.length>64)this.botNoises.splice(0,this.botNoises.length-64);
  }
  private hearBotNoise(bot:Combatant,now:number):void {
    const ai=bot.ai!;
    if(now<(ai.nextHearingAt??0))return;
    ai.nextHearingAt=now+180;
    for(let i=this.botNoises.length-1;i>=0;i--){
      const noise=this.botNoises[i];
      if(noise.at<=(ai.lastAlert?.at??0)||now-noise.at>1500)break;
      if(noise.sourceId===bot.id)continue;
      const source=noise.sourceId===this.selfId
        ? {alive:this.alive,team:this.opts.team} : this.combatants.get(noise.sourceId);
      if(!source?.alive||(!isFreeForAllMode(this.opts.mode)&&source.team===bot.team))continue;
      if(Math.hypot(bot.pos[0]-noise.pos[0],bot.pos[2]-noise.pos[2])>105)continue;
      const occluded=!this.hasLineOfSight(
        [bot.pos[0],bot.pos[1]+PLAYER_HEIGHT/2,bot.pos[2]],
        [noise.pos[0],noise.pos[1]+PLAYER_HEIGHT/2,noise.pos[2]]);
      if(!botCanHearNoise(bot.pos,noise,now,ai.difficulty,occluded))continue;
      ai.lastAlert=botRememberNoise(noise);
      ai.nextDecisionAt=0;
      break;
    }
  }
  private remoteFootsteps = new Map<string, { pos: Vec3; at: number }>();

  // ---- Sound ----
  private sound: SoundManager;
  // Engine-owned weapon audio: one sound per confirmed shot, including opponents.
  private weaponAudio: WeaponAudio;
  private lastLowHealthVoiceAt = 0;
  private audioMix = { ...DEFAULT_AUDIO_MIX };
  private flashAudioFactor = 1;
  private lastHitSoundAt = 0;    // throttle hit-marker SFX

  // ---- Death animation ----
  // When a combatant dies, we play a fall animation (rotate forward 90°, sink
  // slightly) over ~900ms before hiding the mesh. The combatant.alive flag is
  // false during this animation; c.deathAnimAt is the timestamp death started.
  // c.deathAnimDur is the total animation duration (slight randomization for
  // variety). After it completes, the mesh is hidden as before.

  // survival mode (offline)
  private survivalObjective?: SurvivalObjective;
  private survivalObjectiveMarkers:THREE.Group[]=[];
  private survivalObjectiveMarkerKey="";
  private operation: OperationState | undefined;
  private operationNotice?: HudState["operationNotice"];
  private operationBeacons: THREE.Group[] = [];
  private operationEscortMesh?: THREE.Group;
  private operationEscortPayload = "";
  private survivalWave = 0;
  private survivalTier: SurvivalTier = "default";
  private survivalUpgradeRanks:SurvivalUpgradeRanks={};
  private survivalPlayerRanks:Record<string,SurvivalUpgradeRanks>={};
  private survivalSelfReviveUsedWave=-1;
  private survivalDownedUntil=0;
  private survivalUpgradeOffer:SurvivalUpgradeOffer|undefined;
  private survivalServerPaused=false;
  private survivalMenuPaused=false;
  private survivalPauseStartedAt=0;
  private survivalUpgradePendingCount=0;
  private survivalUpgradeSecondsLeft:number|undefined;
  private survivalRerolls=1;
  private survivalLastKillAt=-Infinity;
  private survivalLastHeadshotKillAt=-Infinity;
  private survivalBossTimers = new Map<string,{phase:number;nextPhaseAt:number;nextSkillAt:number}>();
  private getSurvivalClearedWaves() { return survivalWavesCleared(this.survivalWave,this.survivalWaveActive); }
  private survivalEnemiesLeft = 0;
  private survivalReinforcements = 0;
  private survivalMaxReinforcements = 0;
  private survivalDowned = false;
  private lastDeath: HudState["lastDeath"];
  private spectatorTargetId?: string;
  private survivalPrepLeft = 0;
  private survivalWaveActive = false;
  // Round 18-b: wave banner — set to performance.now() when a wave starts.
  // The HUD shows a "WAVE N — X enemies incoming" banner for ~3.5s after this.
  private survivalWaveBannerAt = 0;

  // settings
  private sensitivityMul = 1.0;
  private baseFov = 75;
  private scoreLimit = 30;
  private matchStartedAt = 0;
  private autoAdsOnFire = false;
  private invertY = false;
  // tracks whether the player is manually holding ADS (RMB / ADS button) so auto-ADS
  // doesn't release aim when the player explicitly wants to stay scoped.
  private manualAiming = false;
  // Bot difficulty scales bot skill (reaction time, miss chance, burst cadence).
  // "mixed" rolls a random difficulty per bot at spawn time.
  private botDifficulty: BotDifficulty = "normal";

  // ---- Room lobby state (online only) ----
  // While lobbyActive is true, the engine suppresses shooting/movement input
  // and the GameCanvas shows a Lobby overlay. The host can send `startMatch`
  // to transition the room to "playing", which triggers a `matchStarted` S2C
  // message that clears lobbyActive.
  private lobbyActive = false;
  private lobbyIsHost = false;
  private lobbyPlayers: SnapshotPlayer[] = [];
  private lobbyRoomName = "";

  // ---- Pre-match countdown ----
  // Seconds remaining before the match actually begins. While > 0, the update
  // loop renders the scene at the player's spawn but suppresses all gameplay
  // (movement, firing, bot AI, timer). Set to PRE_MATCH_COUNTDOWN_SEC on
  // offline match construction and on online `matchStarted`. The HUD shows a
  // big centered number; when it hits 0, a brief "GO!" flash plays and the
  // match timer starts ticking. This gives players time to orient themselves,
  // read the map/mode, and prepare before the action starts.
  private preMatchCountdown = 0;
  private rangeTimeSec = 0;
  private rangeSignMeshes: THREE.Mesh[] = [];
  private static readonly PRE_MATCH_COUNTDOWN_SEC = 5;

  // ---- Per-kill difficulty tracking (for rewards scaling) ----
  // One entry per kill the local player earns. Pushed in applyDamageLocal
  // (offline) and onServerMessage hit-with-killed (online). Sent in MatchEndResult.
  private killDifficulties: string[] = [];

  // ---- Per-weapon kill/headshot tracking (for Gun Game challenge attribution) ----
  // Keyed by weaponId; incremented on every local-player kill (offline + online).
  // In Gun Game the player cycles through every weapon in GUN_GAME_PROGRESSION,
  // so this map captures the per-weapon breakdown the rewards API needs to
  // progress per-weapon skin challenges (Breacher, Longshot, etc.) — instead of
  // attributing all kills to the match-start weapon. Sent in MatchEndResult.
  private perWeaponKills: Map<string, { kills: number; headshots: number }> = new Map();
  private perWeaponActions: Map<string, Partial<Record<WeaponConditionMetric, number>>> = new Map();
  /** Kills in the current magazine, retained per weapon while swapping slots. */
  private magazineKillsByWeapon: Map<string, number> = new Map();
  private perAttachmentKills: Map<string, number> = new Map();

  // ---- Gun Game progression (gungame mode only) ----
  // The local player's current tier index. Set to 0 at match start; advanced by
  // advanceGungameTier() on each kill (offline) or via the gungameProgress S2C (online).
  private gungameIndex = 0;
  // The per-match weapon list (resolved from the TYPE-based progression). In
  // online mode, this is synced from the server via the gungameProgress message
  // (which includes the weaponId). In offline mode, it's resolved locally at
  // match start via resolveGungameWeaponsLocal().
  private gungameWeapons: string[] = GUN_GAME_PROGRESSION;
  /** Match-wide Gun Game attachment kit, identical for every player. */
  private gungameAttachments: Record<string, { sight: string|null; barrel: string|null; grip: string|null; magazine: string|null }> = {};

  // socket
  private socket: any = null;
  private socketCleanup: (() => void)[] = [];
  private ping = 0;
  private lastPingAt = 0;

  // hud throttle
  private lastHudAt = 0;
  private hitMarkerAt = 0;
  // Round 20g: Headshot hit marker — separate timestamp so the HUD can show
  // a distinct (red/larger) headshot marker vs the normal white hit marker.
  private headshotMarkerAt = 0;
  private lastElimination: { at: number; victim: string; headshot: boolean } | undefined;
  private damageFlashAt = 0;
  // Round 20h: Local player spawn protection (offline). Set to Date.now()+3000
  // on respawn. While active, bots can't damage the player. The HUD shows a
  // shield vignette overlay.
  private selfSpawnProtectedUntil = 0;
  // Scavenger packs are rendered in the world and collected server-side online.
  private scavengerPickups = new Map<string, { pos: Vec3; expiresAt: number; mesh: THREE.Group; nextRequestAt: number }>();
  private scavengerFeedbackAt = 0;
  private scavengerAmmoGained = 0;
  private get activePerkId(): string | null {
    return this.opts.loadout.perkId ?? null;
  }


  constructor(container: HTMLElement, opts: EngineOptions) {
    this.container = container;
    this.opts = opts;
    this.map = makeEnvironmentMap(opts.firingRange ? createFiringRangeMap() : !opts.online && opts.previewMap ? opts.previewMap : getMap(opts.mapId,opts.mode));
    this.trackBallisticCover();
    this.ctfFlags = createCtfFlags(this.map);
    this.ctfBases = {red:ctfBase("red",this.map),blue:ctfBase("blue",this.map)};
    for (const o of this.map.environment ?? []) {
      if (o.type === "destructible_wall") this.environmentWalls.set(o.id, o.hp);
    }
    // ---- Weapon slot setup ----
    // Primary comes from loadout.weaponId. Secondary/melee fall back to defaults.
    const requestedPrimary = opts.loadout.weaponId;
    const requestedSecondary = opts.loadout.secondaryWeaponId ?? "pistol_side";
    // Match the server's Frontier-safe fallback in offline and online play.
    // The mode has no unrestricted default loadout: use a legal rifle and
    // revolver when the saved account loadout contains disallowed weapons.
    const primaryAllowed = frontierWeaponIdAllowed(requestedPrimary) &&
      !weaponById(requestedPrimary).disabled && !weaponById(requestedPrimary).wonder;
    const secondaryAllowed = frontierWeaponIdAllowed(requestedSecondary) &&
      !weaponById(requestedSecondary).disabled && !weaponById(requestedSecondary).wonder;
    this.primaryWeaponId = opts.mode === "frontier" && !primaryAllowed
      ? "sniper_scout" : weaponById(requestedPrimary).disabled ? "rifle_ar" : requestedPrimary;
    this.secondaryWeaponId = opts.mode === "frontier" && !secondaryAllowed
      ? "pistol_magnum" : weaponById(requestedSecondary).disabled
        ? "pistol_side" : requestedSecondary;
    this.meleeWeaponId = opts.loadout.meleeWeaponId ?? "knife_tactical";
    this.wonderModuleId=opts.loadout.wonderModuleId??"";
    this.wonderSkinId=opts.loadout.wonderSkinId??"";
    this.wonderKillEffectId=opts.loadout.wonderKillEffectId??"";
    this.wonderWeaponId = opts.mode !== "gungame" && opts.loadout.perkId === "wonder_weapon" && !!WEAPONS.find(w=>w.id===opts.loadout.wonderWeaponId && w.wonder&&!w.disabled) ? opts.loadout.wonderWeaponId! : "";
    this.currentSlot = opts.mode==="frontier"&&opts.loadout.emptyPrimary?"secondary":"primary";
    // Gun Game: the local player starts on the FIRST progression weapon,
    // regardless of their equipped loadout. The list is resolved BEFORE the
    // active weapon is built, so the first tier is built from its own kit — the
    // old order built it from an empty attachment map and then replaced the
    // stats with the kit's a few lines later.
    if (opts.mode === "gungame") {
      // Resolve the per-match weapon list from the TYPE progression. In online
      // mode, the server does this and we sync via gungameProgress — but we
      // also resolve locally so the initial weaponId is correct before the
      // first server message arrives.
      this.gungameWeapons = this.resolveGungameWeaponsLocal();
      this.gungameAttachments = this.resolveGungameAttachmentsLocal(this.gungameWeapons);
      this.gungameIndex = 0;
    }
    // Precompute effective stats + sights for all three slots. The primary's
    // attachments come from loadout.attachments; the secondary's come from
    // loadout.secondaryAttachments (sidearms now support attachments too).
    // Melee uses empty attachments (melee weapons don't take attachments).
    const primW = weaponById(this.primaryWeaponId);
    const secW = weaponById(this.secondaryWeaponId);
    const melW = weaponById(this.meleeWeaponId);
    this.primaryEff = computeEffectiveStats(primW, opts.loadout.attachments);
    const emptyAtts = { sight: null, barrel: null, grip: null, magazine: null } as Record<AttachmentSlot, string | null>;
    // Sidearms support attachments — use the secondary's attachment map if provided.
    const secAtts: Record<AttachmentSlot, string | null> = opts.loadout.secondaryAttachments
      ? {
          sight: opts.loadout.secondaryAttachments.sight ?? null,
          barrel: opts.loadout.secondaryAttachments.barrel ?? null,
          grip: opts.loadout.secondaryAttachments.grip ?? null,
          magazine: opts.loadout.secondaryAttachments.magazine ?? null,
        }
      : emptyAtts;
    this.secondaryEff = computeEffectiveStats(secW, secAtts);
    this.meleeEff = computeEffectiveStats(melW, emptyAtts);
    this.wonderEff = this.adjustWonderStats(computeEffectiveStats(weaponById(this.wonderWeaponId || "rifle_ar"), emptyAtts));
    this.primarySight = sightDefForType(this.primaryEff.sightType);
    this.secondarySight = sightDefForType(this.secondaryEff.sightType);
    this.meleeSight = sightDefForType(this.meleeEff.sightType);
    this.wonderSight=sightDefForType(this.wonderEff.sightType);
    this.wonderSight = sightDefForType(this.wonderEff.sightType);
    this.equipmentCharges = equipmentById(opts.loadout.equipmentId).charges;
    // Active slot = primary by default; Gun Game's tier is a primary too.
    const activeId = opts.mode === "gungame"
      ? this.gungameWeapons[0]
      : opts.mode==="frontier"&&opts.loadout.emptyPrimary ? this.secondaryWeaponId : this.primaryWeaponId;
    this.equipped = equippedWeapon({
      id: activeId,
      // Gun Game uses the shared per-match kit, exactly like getCurrentAttachments.
      attachments: opts.mode === "gungame"
        ? (this.gungameAttachments[activeId] ?? NO_ATTACHMENTS)
        : this.currentSlot === "secondary" ? secAtts : attachmentMap(opts.loadout.attachments),
      slot: this.currentSlot === "secondary" ? "secondary" : "primary",
      // A magazine starts full; throwing knives are spent from a pouch.
      ammoInMag: isThrowingKnife(activeId) ? this.throwingKnifeState.charges : undefined,
    });
    this.ammoInMag = this.equipped.ammoInMag;
    // New offline matches are protected after the pre-match countdown completes.
    // The authoritative online server supplies its own timestamp.
    // Initialize per-slot ammo (Round 19o: per-slot ammo tracking).
    const initialWonder=WEAPONS.find(w=>w.id===this.wonderWeaponId);
    if(initialWonder?.wonder){
      const now=performance.now();
      if(usesWonderCharges(initialWonder))
        this.wonderStates.set(initialWonder.id,this.opts.firingRange
          ? fullWonderCharges(initialWonder.wonder)
          : drainedWonderCharges(initialWonder.wonder,now));
      if(initialWonder.id===RIOT_SHIELD_ID && !this.opts.firingRange){
        this.riotShieldHp=0;
        this.riotShieldReadyAt=now+RIOT_SHIELD_RECHARGE_MS;
      }
    }
    this.primaryAmmoInMag = this.primaryEff.magSize;
    this.secondaryAmmoInMag = this.secondaryEff.magSize;
    this.resetAkimboAmmo();
    this.meleeAmmoInMag = this.meleeEff.magSize;
    this.wonderAmmoInMag = this.wonderEff.magSize;
    if (this.weaponId === this.primaryWeaponId) this.ammoInMag = this.primaryAmmoInMag;
    // ---- Sound manager ----
    this.sound = new SoundManager();
    this.weaponAudio = new WeaponAudio(80);
    this.setAudioMix({
      masterVolume: opts.masterVolume ?? DEFAULT_AUDIO_MIX.masterVolume,
      footstepVolume: opts.footstepVolume ?? DEFAULT_AUDIO_MIX.footstepVolume,
      weaponVolume: opts.weaponVolume ?? DEFAULT_AUDIO_MIX.weaponVolume,
      combatVolume: opts.combatVolume ?? DEFAULT_AUDIO_MIX.combatVolume,
      uiVolume: opts.uiVolume ?? DEFAULT_AUDIO_MIX.uiVolume,
    });
    this.sensitivityMul = opts.sensitivity && opts.sensitivity > 0 ? opts.sensitivity : 1.0;
    this.baseFov = opts.fov ? Math.max(60, Math.min(110, opts.fov)) : 75;
    this.scoreLimit = opts.scoreLimit ?? (opts.mode === "ctf" ? 3 : opts.mode === "ffa" ? 30 : opts.mode === "killconfirmed" ? 40 : opts.mode === "gungame" ? this.gungameWeapons.length : 60);
    this.denialScoreEnabled = opts.denialScoreEnabled === true || opts.roomConnect?.config?.denialScoreEnabled === true;
    this.timeLeft = opts.mode === "gungame" ? 0 : (opts.timeLimitSec ?? 360);
    this.configuredTimeLimitSec = opts.mode === "gungame" || opts.mode === "survival" ? 0 : this.timeLeft;
    this.ctfResetDurationMs = ctfResetMs(opts.roomConnect?.config?.ctfFlagResetMs);
    this.ctfRulesVerified = !opts.online;
    this.hasTimeLimit = opts.mode !== "survival" && opts.mode !== "gungame" && this.timeLeft > 0;
    this.matchStartedAt = opts.startedAt ?? performance.now();
    this.autoAdsOnFire = opts.autoAdsOnFire ?? false;
    this.invertY = opts.invertY ?? false;
    this.botDifficulty = opts.botDifficulty ?? "normal";
    this.survivalTier = normalizeSurvivalTier(opts.survivalTier);
    if(opts.operationId!==undefined){
      if(!operationConfigValid(opts))throw new Error("Invalid Operations configuration");
      this.operation=createOperationState(opts.operationId,this.botDifficulty);this.survivalTier="default";
    }
    // If we're creating a room, we know upfront that we're the host entering a
    // lobby. The server will confirm via roomJoined, but setting this early
    // lets the GameCanvas render the lobby overlay before the socket connects.
    if (opts.online && opts.roomConnect?.kind === "create") {
      this.lobbyActive = true;
      this.lobbyIsHost = true;
      this.lobbyRoomName = opts.roomConnect.roomName ?? "";
    }
    try {
      this.initThree();
    } catch (error) {
      // The constructor never returns if WebGL fails. Release resources
      // already allocated before renderer initialization.
      try { this.renderer?.dispose(); this.renderer?.forceContextLoss(); } catch {}
      try { this.explosionEffects?.dispose(); } catch {}
      try { this.sound.dispose(); } catch {}
      try { this.weaponAudio.dispose(); } catch {}
      throw error;
    }
    this.buildArena();
    this.buildMapProps();
    if (this.opts.mode === "ctf") this.buildCtfFlagModels();
    this.buildEnvironment();
    this.worldLightBudget=new WorldLightBudget(this.scene,
      this.renderMode()==="performance"?6:this.renderMode()==="quality"?20:10);
    this.buildViewmodel();
    this.createQuickMeleeModel();
    this.setupInput();
    if (opts.online) this.connectSocket();
    else if (opts.mode === "survival") this.setupSurvival();
    else if (opts.firingRange) this.setupFiringRangeTargets();
    else this.setupOfflineBots();
    this.respawnSelf();
    // ---- Start the pre-match countdown for offline matches ----
    // Online matches start the countdown when the server transitions the room
    // from lobby → playing (the `matchStarted` S2C handler). Offline matches
    // start immediately, so we kick off the countdown here. While
    // preMatchCountdown > 0, the update loop suppresses all gameplay so the
    // player has a few seconds to read the map/mode and get oriented before
    // the bots start shooting.
    if (!opts.online) {
      this.preMatchCountdown = opts.firingRange ? 0 : FPSEngine.PRE_MATCH_COUNTDOWN_SEC;
      this.matchStartedAt = performance.now() + this.preMatchCountdown * 1000;
      // 19a+19b: Explicit per-match reset for offline matches. The engine is
      // freshly constructed per offline match so the field defaults are already
      // 0, but setting them here keeps the offline path symmetric with the
      // online `matchStarted` handler resets and is defensively correct if a
      // future change ever reuses an engine instance across matches.
      this.multikillsCount = 0;
      this.currentNoDeathStreak = 0;
      this.maxNoDeathStreak = 0;
      this.defenseKills = 0;
      this.flagReturns = 0;
      this.maxScoreDeficit = 0;
      this.bestStreak = 0;
      this.recentKills = [];
      this.killChain = { count: 0, lastKillAt: -Infinity };
      this.shotBloom = 0;
      this.lastKillstreak = null;
    }
    // Emit the initial lobby state so the GameCanvas can render the Lobby
    // overlay immediately for hosts (before the socket even connects).
    this.emitLobbyState();
    this.opts.onReady();
    // Respect tab visibility when measuring frame time (avoids an enormous dt on return).
    this.timer.connect(document);
    this.loop();
  }

  // ---- Three.js setup ----
  private initThree() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "default" });
    // Count all scene/shadow/NVG passes once per logical frame.
    this.renderer.info.autoReset=false;
    // Cap pixel fill rate on large maps and adjust it down on slow frames.
    this.renderResolutionScale=this.renderCap();
    this.renderer.setPixelRatio(this.renderResolutionScale);
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    // Thousands of city interior and stair boxes would otherwise issue an
    // additional expensive shadow pass every frame. Keep shadows elsewhere.
    this.renderer.shadowMap.enabled = !this.isCityMap()&&this.renderMode()!=="performance";
    // Nearest comparison avoids implementation-defined LINEAR depth texture
    // filtering in WebGL browsers (and the resulting console warnings).
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.timeOfDay = normalizeTimeOfDay(this.opts.timeOfDay, this.map.id);
    this.lighting = resolveMapLighting(this.map, this.timeOfDay);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.lighting.skyColor);
    this.scene.fog = new THREE.Fog(this.lighting.fogColor, this.lighting.fogNear, this.lighting.fogFar);
    this.explosionEffects=new ExplosionEffects(this.scene);

    this.camera = new THREE.PerspectiveCamera(this.baseFov, this.container.clientWidth / this.container.clientHeight, 0.05, Math.max(500, this.map.size * 3));

    const hemi = new THREE.HemisphereLight(this.lighting.hemiSkyHex, this.lighting.hemiGroundHex, this.lighting.hemiIntensity);
    this.hemiLight = hemi;
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(this.lighting.dirHex, this.lighting.dirIntensity);
    this.dirLight = dir;
    dir.position.set(...this.lighting.dirPosition);
    dir.castShadow = true;
    const shadowSize=this.renderMode()==="quality"?2048:1024;
    dir.shadow.mapSize.set(shadowSize, shadowSize);
    const shadowExtent = Math.min(230, Math.max(65, this.map.size));
    dir.shadow.camera.left = -shadowExtent; dir.shadow.camera.right = shadowExtent;
    dir.shadow.camera.top = shadowExtent; dir.shadow.camera.bottom = -shadowExtent;
    dir.shadow.camera.far = 120;
    if (this.map.biome === "volcanic_castle") dir.shadow.bias = -.00035;
    this.scene.add(dir);
    const fill = new THREE.DirectionalLight(this.lighting.fillHex, this.lighting.fillIntensity);
    this.fillLight = fill;
    fill.position.set(-20, 20, -20);
    this.scene.add(fill);
    this.syncNightStarfield(this.lighting.showStars);
  }

  private syncNightStarfield(show: boolean) {
    if (!show) {
      if (this.nightStars) {
        this.scene.remove(this.nightStars);
        this.nightStars.geometry.dispose();
        (this.nightStars.material as THREE.Material).dispose();
        this.nightStars = null;
      }
      return;
    }
    if (this.nightStars) return;
    const count = 340;
    const positions = new Float32Array(count * 3);
    const radius = Math.max(180, this.map.size * 1.45);
    let seed = 1337;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0xffffffff; };
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.18 + rand() * 0.82); // upper sky hemisphere above horizon
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xdbeafe, size: 1.65, sizeAttenuation: false, transparent: true, opacity: 0.72, fog: false, depthWrite: false });
    this.nightStars = new THREE.Points(geo, mat);
    this.scene.add(this.nightStars);
  }

  private applyTimeOfDay(next?: TimeOfDay) {
    const resolved = normalizeTimeOfDay(next, this.map.id);
    if (resolved === this.timeOfDay && this.lighting) return;
    this.timeOfDay = resolved;
    this.lighting = resolveMapLighting(this.map, resolved);
    if (this.scene.background instanceof THREE.Color) this.scene.background.set(this.lighting.skyColor);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(this.lighting.fogColor);
      this.scene.fog.near = this.lighting.fogNear;
      this.scene.fog.far = this.lighting.fogFar;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(this.lighting.hemiSkyHex);
      this.hemiLight.groundColor.setHex(this.lighting.hemiGroundHex);
      this.hemiLight.intensity = this.lighting.hemiIntensity;
    }
    if (this.dirLight) {
      this.dirLight.color.setHex(this.lighting.dirHex);
      this.dirLight.intensity = this.lighting.dirIntensity;
      this.dirLight.position.set(...this.lighting.dirPosition);
    }
    if (this.fillLight) {
      this.fillLight.color.setHex(this.lighting.fillHex);
      this.fillLight.intensity = this.lighting.fillIntensity;
    }
    this.syncNightStarfield(this.lighting.showStars);
  }

  private buildArena() {
    const theme = this.map.theme;
    // World-scaled, themed materials generated once for this match from JSON.
    this.surfaceMaterials=createMapSurfaceMaterials(this.map);
    const {floor:floorMat,wall:wallMat,cover:coverMat,stair:stairMat,platform:platformMat}=this.surfaceMaterials;
    const floorTileSize=this.map.surfaces?.floor.tileSize??7;
        // The visible ground follows the union of authored regions, not a square.
    // Shared area overlaps are coplanar; polygon-union cells avoid Z fighting.
    const regions = this.map.regions?.length?regionRectangles(this.map.regions):undefined;
    if (regions?.length) {
      const xs = [...new Set(regions.flatMap(r => [r.x-r.w/2,r.x+r.w/2]))].sort((a,b)=>a-b);
      const zs = [...new Set(regions.flatMap(r => [r.z-r.d/2,r.z+r.d/2]))].sort((a,b)=>a-b);
      for (let i=0;i<xs.length-1;i++) for(let j=0;j<zs.length-1;j++) {
        const x=(xs[i]+xs[i+1])/2, z=(zs[j]+zs[j+1])/2;
        if (!regions.some(r=>Math.abs(x-r.x)<r.w/2 && Math.abs(z-r.z)<r.d/2)) continue;
        const groundGeo=new THREE.PlaneGeometry(xs[i+1]-xs[i],zs[j+1]-zs[j]);
        mapFloorUV(groundGeo,x,z,floorTileSize);
        const tile = new THREE.Mesh(groundGeo,floorMat);
        tile.rotation.x=-Math.PI/2; tile.position.set(x,0,z); tile.receiveShadow=true;
        this.scene.add(tile);
      }
    } else {
      const floorGeo=new THREE.PlaneGeometry(this.map.size*2,this.map.size*2);
      mapFloorUV(floorGeo,0,0,floorTileSize);
      const floor = new THREE.Mesh(floorGeo,floorMat);
      floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; this.scene.add(floor);
      const grid=new THREE.GridHelper(this.map.size*2,64,theme.gridColor,theme.gridColor);
      (grid.material as THREE.Material).opacity=0.4;
      (grid.material as THREE.Material).transparent=true;
      grid.position.y=0.02; if (this.map.id !== "forest_warfare") this.scene.add(grid);
    }

    // Ridgefall is an indoor factory. Render multi-bay Warren roof trusses,
    // clerestory skylights, overhead bridge-crane rails, and bay-coded structural
    // trim so the map reads as a living foundry hall rather than plain boxes.
    if (this.map.biome === "factory_interior" && this.map.regions?.length) {
      const factoryMeshes = buildFactoryInteriorArchitecture(this.scene, this.map.regions, this.map.cover);
      batchStaticMapMeshes(this.scene, factoryMeshes);
      for (const [x,z] of [[0,0],[-91,0],[91,0],[0,-86],[0,89]]) {
        const fixture=new THREE.PointLight(0xffc68d,2.4,82,1.7);
        fixture.position.set(x,15.4,z);
        this.scene.add(fixture);
      }
    }

    // walls
    const wallH = this.map.wallHeight;
    const t = 1;
    const s = this.map.size;
    const walls = this.map.regions?.length ? [] : [
      { pos: [0, wallH / 2, -s], size: [s * 2, wallH, t] },
      { pos: [0, wallH / 2, s], size: [s * 2, wallH, t] },
      { pos: [-s, wallH / 2, 0], size: [t, wallH, s * 2] },
      { pos: [s, wallH / 2, 0], size: [t, wallH, s * 2] },
    ] as const;
    for (const w of walls) {
      const geo = new THREE.BoxGeometry(w.size[0], w.size[1], w.size[2]);
      mapBoxUV(geo,w.pos[0],w.pos[2],this.map.surfaces?.wall.tileSize??6);
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set(w.pos[0], w.pos[1], w.pos[2]);
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
    }

    // cover / platforms / stairs
    const accentMat = new THREE.MeshStandardMaterial({ color: theme.coverAccent, roughness: 0.5, metalness: 0.3, emissive: theme.coverAccent, emissiveIntensity: 0.25 });
    // Penetrable cover is drawn from the shared ballistic vocabulary
    // (ballistic-material-visuals.ts): one textured look per behaviour on every
    // map, so timber, crates, sheet steel and glass read the same everywhere and
    // never as flat colour. Colliders are untouched.
    const ballisticMats:Record<string,THREE.MeshStandardMaterial>={};
    for(const [material,look] of Object.entries(BALLISTIC_MATERIAL_LOOKS) as [BallisticMaterial,BallisticLook][]){
      if(look.source!=="own")continue;
      if(!look.pattern){
        ballisticMats[material]=new THREE.MeshStandardMaterial({color:look.color,transparent:look.opacity<1,opacity:look.opacity,
          depthWrite:look.opacity>=1,roughness:look.roughness,metalness:look.metalness});
        continue;
      }
      const mat=this.propSurface("ballistic:"+material,look.color,{pattern:look.pattern,tileSize:look.tileSize,roughness:look.roughness});
      mat.metalness=look.metalness;
      ballisticMats[material]=mat;
    }
    // Hard cover keeps the map's own masonry; reinforced is that surface
    // darkened with a faint steel sheen so plated walls read as such at a glance.
    this.propSurfaceMaterials.get("armoured")?.dispose();
    const armouredMat=coverMat.clone();
    armouredMat.color.multiplyScalar(HARD_MATERIAL_TREATMENT.reinforced.tint);
    armouredMat.roughness=Math.min(1,Math.max(0,coverMat.roughness+HARD_MATERIAL_TREATMENT.reinforced.roughness));
    armouredMat.metalness=Math.min(1,coverMat.metalness+HARD_MATERIAL_TREATMENT.reinforced.metalness);
    this.propSurfaceMaterials.set("armoured",armouredMat);
    // The city once submitted one Mesh + draw call for EVERY wall section,
    // furniture AABB and step, and then rendered them a second time for
    // shadows. Instance equal-material solids; physics still reads every
    // individual CoverBox from this.map.cover unchanged.
    // Castle furniture uses detailed, collision-matched Three.js models.
    // Retain cover boxes for bullets/AI, but don't draw the old opaque stone
    // proxy over each bunk, anvil, trough, shelf or treatment bed.
    const detailedCastleFixtures=new Set((this.map.props??[])
      .filter(p=>p.kind==="castle_building")
      .flatMap(p=>castleFixtureBoxes(p).map(b=>JSON.stringify(b))));
    const cityBatch=this.map.biome==="city"||this.map.biome==="city_day";
    // Keep every physics collider, but never ALSO draw a proxy for a box that a
    // detailed model already fills (city furniture, columns, shops, Breakwater
    // containers, Dustwater interiors, tree trunks, rocks). Coplanar proxy and
    // model faces are what made the freight containers flicker all match.
    const hiddenBoxes = hiddenCityColliderKeys(
      this.map.props ?? [],
      MAP_BLUEPRINTS.maps[this.map.id]?.features ?? [],
    );
    const staticMeshes:THREE.Mesh[]=[];
    for(const c of this.map.cover) {
      // Ladder rungs are climb volumes drawn by their own rail/rung model
      // (prop ladders and the forest giants); never paint plank boxes over them.
      if (c.environmentId || c.ladder || hiddenBoxes.has(cityCoverKey(c)) ||
          detailedCastleFixtures.has(JSON.stringify(c))) continue;
      const kind = c.kind ?? "cover";
      if (this.map.id === "forest_warfare" && !forestCoverRenderedByProxy(c)) continue;
      const mat = kind==="cover"&&hasBallisticLook(c.material) ? ballisticMats[c.material]
        : kind==="cover"&&c.material==="reinforced" ? armouredMat
        : kind === "accent" ? accentMat : kind === "solid" ? wallMat : kind === "stair" ? stairMat : kind === "platform" ? platformMat : coverMat;
      const geo = new THREE.BoxGeometry(c.size[0] * 2, c.size[1] * 2, c.size[2] * 2);
      if(kind !== "accent"){
        // World-space UVs: one 128px tile covers the same number of metres on a
        // garden wall and on a 40m city block. The former city instancing stretched
        // a single tile across every face, which read as flat coloured polygons.
        const slot=kind==="solid"?"wall":kind==="stair"?"stair":kind==="platform"?"platform":"cover";
        const look=kind==="cover"?BALLISTIC_MATERIAL_LOOKS[c.material??"concrete"]:undefined;
        mapBoxUV(geo,c.pos[0],c.pos[2],look?.source==="own"?look.tileSize:this.map.surfaces?.[slot]?.tileSize??4);
      }
      const m = new THREE.Mesh(geo, mat);
      m.position.set(c.pos[0], c.pos[1], c.pos[2]);
      // The large city scenes skip shadow casting on architecture (the previous
      // instanced batches did too); everything else keeps contact shadows.
      m.castShadow = !cityBatch; m.receiveShadow = true;
      this.scene.add(m);
      if(c.ballisticId)this.ballisticMeshes.set(c.ballisticId,m);
      else staticMeshes.push(m);
      if (kind === "platform" && c.size[1] >= 1.5) {
        const stripeGeo = new THREE.BoxGeometry(c.size[0] * 2 + 0.05, 0.08, c.size[2] * 2 + 0.05);
        const stripe = new THREE.Mesh(stripeGeo, accentMat);
        stripe.position.set(c.pos[0], c.pos[1] + c.size[1], c.pos[2]);
        this.scene.add(stripe);
        if(!c.ballisticId)staticMeshes.push(stripe);
      }
    }
    // Spatial merges let Three.js reject entire unseen blocks on the big maps
    // while preserving the authored per-box UVs above.
    batchStaticMapMeshes(this.scene,staticMeshes);
    if (this.map.biome === "volcanic_castle") this.buildCastleWallDressing();
    if (this.map.biome === "jungle") {
      const verdantMeshes = buildVerdantMasonryDressing(this.scene, this.map.cover);
      batchStaticMapMeshes(this.scene, verdantMeshes);
    }
    // Whiteout Depot's alpine rail infrastructure (catenary, contact wire,
    // platform lighting, snow load on every flat roof, glacial ridge line).
    if (this.map.id === "whiteout_depot") {
      const whiteoutMeshes = buildWhiteoutRailDressing(this.scene, this.map.cover, this.map.regions ?? []);
      batchStaticMapMeshes(this.scene, whiteoutMeshes);
    }
    // Blacksite's stronghold interior (conduit runs, cable trays, emergency
    // luminaires, overhead supply trunk, vault floor markings).
    if (this.map.biome === "bunker") {
      const blacksiteMeshes = buildBlacksiteInteriorDressing(this.scene, this.map.cover, this.map.regions ?? []);
      batchStaticMapMeshes(this.scene, blacksiteMeshes);
    }
    // Floodgate's hydroelectric plant (platform handrails, turbine-hall pipe
    // headers and luminaires, spillway crest lights, reservoir booms, dam
    // abutment towers on the ridge).
    if (this.map.id === "floodgate") {
      const floodgateMeshes = buildFloodgatePowerhouseDressing(this.scene, this.map.cover, this.map.regions ?? []);
      batchStaticMapMeshes(this.scene, floodgateMeshes);
    }

    // ---- Spawn points: NO visible markers (players complained about colored
    // circles lying around the map — they were left-over debug visuals).
    // Spawn points are purely logical; the player never needs to see them. ----

    // ---- Per-map accent lights (colored point lights) ----
    // Each map's `lights` array places themed colored lights at key positions to give
    // the arena art direction: orange industrial lights in Shipyard, blue accent lights
    // in Terminal, warm yellow ceiling lights in Rats, etc.
    // NOTE: We previously added a small emissive sphere "bulb" marker at each light
    // position so the source was visible. Players reported these as mysterious
    // "floating balls" that didn't seem to do anything. They've been removed — the
    // PointLight alone is enough; maps already have visible cover/platforms that
    // the light reflects off of, giving the lighting visual presence without a
    // floating geometry marker.
    if (this.map.lights) {
      for (const L of this.map.lights) {
        const pl = new THREE.PointLight(L.color, L.intensity, L.distance);
        pl.position.set(L.pos[0], L.pos[1], L.pos[2]);
        this.scene.add(pl);
      }
    }
  }

  /** Cached procedural surface for prop models (painted steel, timber, hulls). */
  private propSurface(key:string,color:number,recipe:SurfaceRecipe):THREE.MeshStandardMaterial {
    let material=this.propSurfaceMaterials.get(key);
    if(!material){material=createPatternedMaterial(color,recipe);this.propSurfaceMaterials.set(key,material);}
    return material;
  }

  /**
   * Emberhold's masonry: arrow loops with dressed sills, moss at the damp foot
   * of each wall, cracks, spalled chips and fallen rubble. Purely cosmetic
   * (castle-wall-dressing.ts owns the deterministic grammar); nothing here
   * adds collision, lights or per-frame work, and nothing protrudes further
   * than the strip the player capsule cannot enter.
   */
  private buildCastleWallDressing() {
    const details=castleWallDressing(this.map.cover);
    if(!details.length)return;
    const crackMat=new THREE.MeshStandardMaterial({color:0x1d1714,roughness:1,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const rubbleMat=new THREE.MeshStandardMaterial({color:0x6f665b,roughness:.98});
    const mossMat=createMossDecalMaterial(0x5c7a3a);
    const lichenMat=createMossDecalMaterial(0x8a9a6c);
    const rubbleGeo=new THREE.DodecahedronGeometry(1,0);
    // ~1,700 individual meshes would be ~1,700 draw calls on Emberhold; they
    // are collected and merged per material and 64m cell below (opaque, static,
    // never referenced again), like the rest of the map architecture.
    const statics:THREE.Mesh[]=[];
    const add=(mesh:THREE.Mesh,x:number,y:number,z:number)=>{mesh.position.set(x,y,z);this.scene.add(mesh);statics.push(mesh);};
    for(const detail of details){
      const {x,y,z,w,h,d,seed}=detail;
      switch(detail.kind){
        case "crack":case "chip":{
          const flaw=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),crackMat);
          flaw.rotation.z=(seed-.5)*.9;add(flaw,x,y,z);break;
        }
        case "rubble":{
          const stone=new THREE.Mesh(rubbleGeo,rubbleMat);
          stone.scale.set(w/2,h/2,d/2);
          stone.rotation.set(seed*1.3,seed*2.1,seed*.7);stone.castShadow=true;stone.receiveShadow=true;
          add(stone,x,y,z);
          if(seed>.45){
            // Lichen cap on the larger fallen blocks ties them to the walls.
            const cap=new THREE.Mesh(new THREE.PlaneGeometry(w*.9,d*.9),lichenMat);
            cap.rotation.x=-Math.PI/2;add(cap,x,y+h/2+.01,z);
          }
          break;
        }
        case "moss":{
          const patch=new THREE.Mesh(new THREE.PlaneGeometry(w,h),seed>.5?mossMat:lichenMat);
          if(detail.face==="east"||detail.face==="west")patch.rotation.y=Math.PI/2;
          patch.rotation.z=(seed-.5)*.6;
          add(patch,x,y,z);break;
        }
      }
    }
    batchStaticMapMeshes(this.scene,statics);
  }

  /**
   * Landmarks, vegetation and city architecture are lightweight primitive
   * meshes driven by one authored JSON theme per map. These decorations are
   * visually distinct but never create a corridor wall; the world colliders
   * for solid props are generated separately on client AND server.
   */
  // Decorative geometry uses the same positions as the shared authoritative cover.
  // Meshes do not generate independent collision, so visuals and hitboxes stay aligned.
  private buildForestWarfare() {
    const bark = new THREE.MeshStandardMaterial({ color: 0x68462a, roughness: 1 });
    const barkLight = new THREE.MeshStandardMaterial({ color: 0x92663b, roughness: 1 });
    const leafA = new THREE.MeshStandardMaterial({ color: 0x387b3e, roughness: 1 });
    const leafB = new THREE.MeshStandardMaterial({ color: 0x5d9947, roughness: 1 });
    const leafC = new THREE.MeshStandardMaterial({ color: 0x244f32, roughness: 1 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x727a72, roughness: 0.95 });
    const cliff = new THREE.MeshStandardMaterial({ color: 0x5c6e5b, roughness: 1 });
    const moss = new THREE.MeshStandardMaterial({ color: 0x436d3b, roughness: 1 });
    // Every static mesh goes through add(): the whole forest (trunks, crowns,
    // rails, ladders, stairs, boulders) is merged into a few dozen draw calls at
    // the end of this method. Ballistic parts stay addressable so they can
    // vanish when shot apart.
    const statics:THREE.Mesh[]=[];
    const add=(mesh:THREE.Mesh)=>{this.scene.add(mesh);statics.push(mesh);return mesh;};
    const place = (mesh: THREE.Mesh,x:number,y:number,z:number) => {
      mesh.position.set(x,y,z);
      mesh.castShadow=true; mesh.receiveShadow=true; return add(mesh);
    };
    // Exact visual counterpart of every outside-edge collision slab: no
    // invisible cliffs and no unrendered collidable border walls.
    for (const wall of FOREST_PERIMETER) {
      const [x,y,z]=wall.pos, [hx,hy,hz]=wall.size;
      place(new THREE.Mesh(new THREE.BoxGeometry(hx*2,hy*2,hz*2),cliff),x,y,z);
      const cap=new THREE.Mesh(new THREE.BoxGeometry(hx*2+.16,.18,hz*2+.16),moss);
      cap.position.set(x,y+hy+.08,z);cap.receiveShadow=true;add(cap);
    }
    // Every new low barrier has the same rendered box and physics AABB.
    for (const cover of FOREST_BASE_COVER) {
      const rock=new THREE.Mesh(new THREE.BoxGeometry(cover.size[0]*2,cover.size[1]*2,cover.size[2]*2),stone);
      rock.rotation.y=0;place(rock,...cover.pos);
      const lichen=new THREE.Mesh(new THREE.BoxGeometry(cover.size[0]*2+.06,.08,cover.size[2]*2+.06),moss);
      place(lichen,cover.pos[0],cover.pos[1]+cover.size[1]+.03,cover.pos[2]);
    }
    // Natural obstacles and timber supports are rendered from the same
    // boxes used by player, bullet and bot collision.
    for (const cover of FOREST_CANOPY_SUPPORTS) {
      const post=new THREE.Mesh(new THREE.BoxGeometry(
        cover.size[0]*2,cover.size[1]*2,cover.size[2]*2),bark);
      place(post,...cover.pos);
    }
    for (const cover of FOREST_CANOPY_OBSTACLES) {
      const [x,y,z]=cover.pos,[sx,sy,sz]=cover.size;
      const material=cover.material==="thin_wood"?barkLight:stone;
      const obstacle=cover.ballisticId?.includes(":log:")
        ? new THREE.Mesh(new THREE.CylinderGeometry(sy*.82,sy*.82,sx*2,10),barkLight)
        : new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),material);
      if(cover.ballisticId?.includes(":log:"))obstacle.rotation.z=Math.PI/2;
      else obstacle.scale.set(sx*1.05,sy*1.05,sz*1.05);
      place(obstacle,x,y,z);
      if(cover.ballisticId)this.ballisticMeshes.set(cover.ballisticId,obstacle);
    }
    for (const cover of FOREST_TREE_PARAPETS) {
      const rail=new THREE.Mesh(new THREE.BoxGeometry(cover.size[0]*2,cover.size[1]*2,cover.size[2]*2),barkLight);
      place(rail,...cover.pos);
      if(cover.ballisticId)this.ballisticMeshes.set(cover.ballisticId,rail);
    }
    for (const prop of FOREST_OBJECTS) {
      const {x,z,w,d,h,kind}=prop;
      if(kind==="tree") {
        place(new THREE.Mesh(new THREE.CylinderGeometry(w*.85,w,5.3,8),bark),x,2.65,z);
        for(const [i,y] of forestTreeCanopyCenters(h).entries()){
          const foliage=new THREE.Mesh(new THREE.ConeGeometry(Math.max(1.1,3.0-i*.22),4.6,8),[leafC,leafA,leafB][i%3]);
          place(foliage,x,y,z);
        }
      } else if(kind==="bush") {
        for(const [ox,oz,scale] of [[0,0,1],[-.9,.28,.68],[.8,-.45,.62]]){
          const shrub=new THREE.Mesh(new THREE.IcosahedronGeometry(1.5*scale,1),scale===1?leafA:leafB);
          shrub.scale.y=.6;place(shrub,x+ox,.8*scale,z+oz);
        }
      } else if(kind==="rock") {
        const boulder=new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),stone);
        boulder.scale.set(w*1.07,h*.88,d*1.08);
        boulder.rotation.y=(x+z)*.14;place(boulder,x,h*.76,z);
      } else {
        const log=new THREE.Mesh(new THREE.CylinderGeometry(.88,.95,w*2,10),barkLight);
        log.rotation.z=Math.PI/2;place(log,x,.95,z);
        const ring=new THREE.Mesh(new THREE.CylinderGeometry(.90,.90,.13,10),bark);
        ring.rotation.z=Math.PI/2;place(ring,x+w,.95,z);
        this.ballisticDetailMeshes.set(forestLogCoverId(prop),[log,ring]);
      }
    }
    // Deck with the ladder hatch cut out: an extruded disc whose top face is
    // exactly y=12, matching the sliced collision (forestTreeDeckBoxes).
    const deckShape=(t:ForestGiant)=>{
      const shape=new THREE.Shape();
      shape.absarc(0,0,t.deckRadius,0,Math.PI*2,false);
      const hatch=forestTreeHatch(t);
      // Shape space (u,v) maps to world (x,-z) after the -90° X rotation.
      const u=hatch.x-t.x,v=hatch.z-t.z,r=hatch.half;
      const hole=new THREE.Path();
      hole.moveTo(u-r,v-r);hole.lineTo(u+r,v-r);hole.lineTo(u+r,v+r);hole.lineTo(u-r,v+r);hole.closePath();
      shape.holes.push(hole);
      const geo=new THREE.ExtrudeGeometry(shape,{depth:.48,bevelEnabled:false,curveSegments:48});
      geo.rotateX(-Math.PI/2);
      // After rotation the extrusion spans y∈[0,.48]; lift it to 11.52..12.
      geo.translate(t.x,t.top-.48,t.z);
      return geo;
    };
    // Landmark trees are intentionally MUCH taller and broader than ordinary
    // woodland trees. Crown leaves sit above the players' eye lines when
    // fighting on the accessible, 24m-wide circular treetop clearing.
    for(const tree of FOREST_BASE_TREES){
      const x=tree.x;
      place(new THREE.Mesh(new THREE.CylinderGeometry(2.65,3.1,11.52,16),bark),x,5.76,0);
      place(new THREE.Mesh(deckShape(tree),barkLight),0,0,0);
      // Narrow, visible vertical ladder resting on the trunk; side rails and
      // stand-offs are visual only so they cannot create invisible collision
      // walls along the canopy route. Rungs mirror the climbable treads.
      // The ladder hangs on the trunk's ±X face, so it is drawn in the X plane:
      // rails either side in Z, rungs spanning Z, brackets reaching back to the
      // bark. (It used to be modelled rotated 90°, which is why the climb read
      // as an edge-on panel a player walked straight through.)
      const ladderX=x+tree.ladderSide*forestLadderOffset(tree),ladderMetal=new THREE.MeshStandardMaterial({color:0x6f7b78,metalness:.55,roughness:.5});
      for(const sz of [-1,1])
        place(new THREE.Mesh(new THREE.BoxGeometry(.12,12,.12),ladderMetal),ladderX,6,sz*FOREST_LADDER_Z_HALF);
      for(let rung=0;rung<29;rung++)
        place(new THREE.Mesh(new THREE.BoxGeometry(.16,.12,FOREST_LADDER_Z_HALF*2),ladderMetal),ladderX,(rung+1)*12/29-.06,0);
      for(let y=1.2;y<11;y+=2.6)for(const sz of [-1,1]){
        const bracket=new THREE.Mesh(new THREE.BoxGeometry(.42,.1,.1),ladderMetal);
        bracket.position.set(ladderX-tree.ladderSide*.3,y,sz*FOREST_LADDER_Z_HALF);add(bracket);
      }
      // Leave the east/west deck edges open for the canopy bridge; a full
      // torus used to intersect the bridge and flicker at both connections.
      // Large high boughs frame the platform but never occlude a
      // standing defender's view across the treetop.
      for(let i=0;i<14;i++) {
        const angle=i*2*Math.PI/14;
        const canopy=new THREE.Mesh(new THREE.IcosahedronGeometry(4.1+(i%3)*.4,1),i%2?leafB:leafA);
        place(canopy,x+Math.cos(angle)*16.2,24.5+(i%3)*.6,Math.sin(angle)*16.2);
      }
      // Heavy branches physically meet the high canopy clusters. Kept above
      // player head height so the open flag deck remains a clear combat space.
      for(const branchIndex of [1,4,8,12]){
        const angle=branchIndex*2*Math.PI/14;
        const x2=x+Math.cos(angle)*16.2,z2=Math.sin(angle)*16.2;
        const start=new THREE.Vector3(x,18,0),end=new THREE.Vector3(x2,24.5+(branchIndex%3)*.6,z2);
        const direction=end.clone().sub(start);
        const branch=new THREE.Mesh(new THREE.CylinderGeometry(.45,1.05,direction.length(),10),bark);
        branch.position.copy(start.add(end).multiplyScalar(.5));
        branch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
        branch.castShadow=true;add(branch);
      }
      const crown=new THREE.Mesh(new THREE.ConeGeometry(9.4,9,11),leafC);
      place(crown,x,28.5,0);
    }
    // Canopy waypoint trees: solid trunks (FOREST_TREE_TRUNKS), hatched decks
    // and ladders (shared collision), rendered crowns and a boulder or two of
    // cover on each deck (FOREST_CANOPY_TREE_COVER). Bridges meet their rims.
    for(const cover of FOREST_CANOPY_TREE_COVER){
      const boulder=new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),stone);
      boulder.scale.set(cover.size[0]*1.05,cover.size[1]*.95,cover.size[2]*1.05);
      boulder.rotation.y=cover.pos[0]*.21;boulder.rotation.z=.1;
      place(boulder,cover.pos[0],cover.pos[1],cover.pos[2]);
      const lichen=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),moss);
      lichen.scale.set(cover.size[0]*.7,cover.size[1]*.25,cover.size[2]*.7);
      place(lichen,cover.pos[0],cover.pos[1]+cover.size[1]*.8,cover.pos[2]);
    }
    for(const tree of FOREST_CANOPY_TREES){
      // Each hub has its own deck height, so the bole, the deck, the rails and
      // the ladder all follow `tree.top` instead of one shared 12 m.
      const trunkH=Math.max(11.52,tree.top-.5),r=tree.trunkRadius;
      place(new THREE.Mesh(new THREE.CylinderGeometry(r+.1,r+.45,trunkH,12),bark),tree.x,trunkH/2,tree.z);
      place(new THREE.Mesh(deckShape(tree),barkLight),0,0,0);
      // Low rim rail posts read as a treehouse edge. They stay out of the
      // hatch and out of every bridge lane that meets the rim.
      const hatch=forestTreeHatch(tree);
      for(let i=0;i<12;i++){
        const angle=i*Math.PI*2/12+.26;
        const px=tree.x+Math.cos(angle)*(tree.deckRadius-.35),pz=tree.z+Math.sin(angle)*(tree.deckRadius-.35);
        if(Math.hypot(px-hatch.x,pz-hatch.z)<2.0)continue;
        if(FOREST_CANOPY_BRIDGES.some(b=>Math.abs(px-b.pos[0])<b.size[0]+.3&&Math.abs(pz-b.pos[2])<b.size[2]+.3))continue;
        place(new THREE.Mesh(new THREE.BoxGeometry(.14,.9,.14),barkLight),px,tree.top+.45,pz);
        place(new THREE.Mesh(new THREE.BoxGeometry(.1,.08,.1),barkLight),px,tree.top+.9,pz);
      }
      const ladderX=tree.x+tree.ladderSide*forestLadderOffset(tree),ladderMetal=new THREE.MeshStandardMaterial({color:0x6f7b78,metalness:.55,roughness:.5});
      const rungCount=Math.ceil(tree.top/.42);
      for(const sz of [-1,1])
        place(new THREE.Mesh(new THREE.BoxGeometry(.12,tree.top,.12),ladderMetal),ladderX,tree.top/2,tree.z+sz*FOREST_LADDER_Z_HALF);
      // Rungs mirror the climbable treads one for one, and the last one is the
      // hub's walking surface: the ladder ends where the deck begins.
      for(let rung=0;rung<rungCount;rung++)
        place(new THREE.Mesh(new THREE.BoxGeometry(.16,.12,FOREST_LADDER_Z_HALF*2),ladderMetal),ladderX,(rung+1)*tree.top/rungCount-.06,tree.z);
      for(let y=1.2;y<tree.top-1;y+=2.6)for(const sz of [-1,1]){
        const bracket=new THREE.Mesh(new THREE.BoxGeometry(.4,.1,.1),ladderMetal);
        bracket.position.set(ladderX-tree.ladderSide*.3,y,tree.z+sz*FOREST_LADDER_Z_HALF);add(bracket);
      }
      // Boughs and a broad crown lift the foliage above the deck fight.
      const boughY=tree.top+8.5;
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4+.2;
        const canopy=new THREE.Mesh(new THREE.IcosahedronGeometry(2.6+(i%3)*.35,1),i%2?leafB:leafA);
        place(canopy,tree.x+Math.cos(angle)*8.2,boughY+(i%3)*.7,tree.z+Math.sin(angle)*8.2);
      }
      place(new THREE.Mesh(new THREE.CylinderGeometry(.35,.8,7.4,10),bark),tree.x,tree.top+3.2,tree.z);
      for(const branchIndex of [0,2,4,6]){
        const angle=branchIndex*Math.PI/4+.2;
        const x2=tree.x+Math.cos(angle)*8.2,z2=tree.z+Math.sin(angle)*8.2;
        const start=new THREE.Vector3(tree.x,tree.top+3.2,tree.z),end=new THREE.Vector3(x2,boughY+(branchIndex%3)*.7,z2);
        const direction=end.clone().sub(start);
        const branch=new THREE.Mesh(new THREE.CylinderGeometry(.22,.5,direction.length(),8),bark);
        branch.position.copy(start.add(end).multiplyScalar(.5));
        branch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
        branch.castShadow=true;add(branch);
      }
      const crown=new THREE.Mesh(new THREE.ConeGeometry(5.6,6.5,10),leafC);
      place(crown,tree.x,tree.top+10.6,tree.z);
    }
    const live=new Set<THREE.Object3D>([
      ...this.ballisticMeshes.values(),...[...this.ballisticDetailMeshes.values()].flat()]);
    batchStaticMapMeshes(this.scene,statics.filter(mesh=>!live.has(mesh)));
  }


  /** Orbital Nexus spectacle, separate from server-authoritative collision. */
  private buildOrbitalScenery() {
    const luminous=(color:number,opacity=1)=>new THREE.MeshBasicMaterial({
      color,transparent:opacity<1,opacity,depthWrite:false,side:THREE.DoubleSide,
    });
    if(this.map.id==="orbital_nexus"){
    // Gas giant looming behind the station, planetary ring bands, station hull ribs,
    // docked escort frigate, exterior solar wings, and a deterministic star field.
    const planet=new THREE.Mesh(new THREE.SphereGeometry(57,36,24),
      new THREE.MeshBasicMaterial({color:0x59418e,fog:false}));
    planet.position.set(8,69,-205);this.scene.add(planet);
    const atmosphere=new THREE.Mesh(new THREE.TorusGeometry(67,1.2,8,84),luminous(0xab7dfb,.58));
    atmosphere.position.copy(planet.position);atmosphere.rotation.set(.24,.35,.2);this.scene.add(atmosphere);
    const outerRing=new THREE.Mesh(new THREE.TorusGeometry(79,.7,6,84),luminous(0x52dbff,.42));
    outerRing.position.copy(planet.position);outerRing.rotation.set(.24,.35,.2);this.scene.add(outerRing);
    const orbitalStatics=buildOrbitalArchitectureAndVista(this.scene,this.map.regions??[],this.map.cover);
    batchStaticMapMeshes(this.scene,orbitalStatics);
    const vertices:number[]=[];
    for(let i=0;i<220;i++){const a=i*2.3999632,r=135+(i%17)*5;
      vertices.push(Math.cos(a)*r,42+(i*37%120),Math.sin(a)*r);}
    const sky=new THREE.BufferGeometry();
    sky.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    this.scene.add(new THREE.Points(sky,new THREE.PointsMaterial({color:0xc6ddff,size:.85,fog:false})));
    }
    const reactor=reactorObjective(this.map);if(!reactor)return;
    const [rx,ry,rz]=reactor.pos;
    // Containment rings float safely above the open command deck.
    const coreMat=new THREE.MeshStandardMaterial({
      color:0x7859cd,emissive:0x9654e9,emissiveIntensity:1.2,metalness:.45,roughness:.24,
    });
    const core=new THREE.Mesh(new THREE.IcosahedronGeometry(3.4,2),coreMat);
    core.position.set(rx,ry+7.8,rz);this.scene.add(core);this.orbitalCore=core;
    for(const [radius,height,rotation,color] of [
      [6,11,.27,0x61e7ff],[8,11,1.13,0xd484ff],[5,13,.72,0x4ee9e5]
    ] as const){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.17,10,64),luminous(color,.9));
      ring.position.set(rx,ry+height-3.2,rz);ring.rotation.set(rotation,.45,rotation*.5);this.scene.add(ring);this.orbitalRings.push(ring);
    }
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(.35,.85,10,14),luminous(0x5ac5ff,.22));
    beam.position.set(rx,ry+4.8,rz);this.scene.add(beam);
  }


  private spawnOrbitalMote(pos:Vec3) {
    if(!reactorObjective(this.map)||this.orbitalMotes.length>=12)return;
    const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.32,1),
      new THREE.MeshBasicMaterial({color:0x93e7ff,transparent:true,opacity:.92,
        blending:THREE.AdditiveBlending,depthWrite:false}));
    mesh.position.set(pos[0],pos[1]+1.1,pos[2]);
    this.scene.add(mesh);
    this.orbitalMotes.push({mesh,origin:[...pos],start:performance.now()});
  }
  private showOrbitalPulse(pos:Vec3) {
    if(!reactorObjective(this.map))return;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.45,1,56),
      new THREE.MeshBasicMaterial({color:0xb26bff,transparent:true,opacity:.92,
        blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;
    ring.position.set(pos[0],pos[1]+.22,pos[2]);
    this.scene.add(ring);
    this.orbitalPulseRings.push({mesh:ring,at:performance.now()});
  }
  private animateOrbitalReactor(now:number) {
    if(!reactorObjective(this.map)||!this.orbitalCore)return;
    this.orbitalPulseRings=this.orbitalPulseRings.filter(p=>{
      const t=(now-p.at)/580;
      if(t>=1){
        this.scene.remove(p.mesh);p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();return false;
      }
      p.mesh.scale.setScalar(.2+ORBITAL_PULSE_RADIUS*t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity=.92*(1-t);
      return true;
    });
    this.orbitalMotes=this.orbitalMotes.filter(m=>{
      const t=Math.max(0,(now-m.start)/1050);
      if(t>=1){
        this.scene.remove(m.mesh);m.mesh.geometry.dispose();
        (m.mesh.material as THREE.Material).dispose();
        return false;
      }
      const eased=t*t*(3-2*t),inv=1-eased;
      const target=this.orbitalCore!.position;
      m.mesh.position.set(m.origin[0]*inv+target.x*eased,
        (m.origin[1]+1.1)*inv+target.y*eased+Math.sin(t*Math.PI)*2,
        m.origin[2]*inv+target.z*eased);
      m.mesh.scale.setScalar(.5+(1-t)*.9);
      (m.mesh.material as THREE.MeshBasicMaterial).opacity=.92*(1-t);
      return true;
    });
    const progress=this.orbitalCharge/(reactorObjective(this.map)?.killsRequired??10);
    const ready=this.orbitalCharge>=(reactorObjective(this.map)?.killsRequired??Infinity);
    const color=new THREE.Color(0x53dbff).lerp(new THREE.Color(0xa247ff),progress);
    const material=this.orbitalCore.material as THREE.MeshStandardMaterial;
    material.color.copy(color);material.emissive.copy(color);material.emissiveIntensity=.85+progress*.95;
    this.orbitalCore.scale.setScalar(1+progress*.38+(ready?.1*Math.sin(now*.009):0));
    this.orbitalRings.forEach((ring,i)=>{
      if(ready){ring.rotation.x+=.027*(i+1);ring.rotation.y+=.021*(i%2?-1:1);}
      const mat=ring.material as THREE.MeshBasicMaterial;
      mat.opacity=ready?.4+.6*Math.abs(Math.sin(now*.014+i*1.7)):.55+progress*.25;
      mat.color.copy(color);
    });
  }
  /** Match-only melee override, never saved to the player's loadout. */
  private grantOrbitalReaper(active:boolean){
    if(this.orbitalWeaponActive===active)return;
    this.orbitalWeaponActive=active;
    this.meleeWeaponId=active?ORBITAL_REAPER_ID:(this.opts.loadout.meleeWeaponId??"knife_tactical");
    this.meleeEff=computeEffectiveStats(weaponById(this.meleeWeaponId),
      {sight:null,barrel:null,grip:null,magazine:null});
    this.meleeSight=sightDefForType(this.meleeEff.sightType);
    this.meleeAmmoInMag=isThrowingKnife(this.meleeWeaponId)?this.throwingKnifeState.charges:this.meleeEff.magSize;
    if(this.currentSlot==="melee"){
      this.equipWeapon(equippedWeapon({
        id: this.meleeWeaponId, attachments: NO_ATTACHMENTS, slot: "melee",
        ammoInMag: this.meleeAmmoInMag,
      }));
      this.buildViewmodel();
      if(this.opts.online && this.alive && active && this.socket?.connected)
        this.socket.emit("message",{t:"weaponSwap",slot:"melee"});
    }
    if(this.quickMeleeModel){
      this.camera.remove(this.quickMeleeModel);
      this.quickMeleeModel.traverse(child=>{
        if(child instanceof THREE.Mesh){
          child.geometry.dispose();
          if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());
          else child.material.dispose();
        }
      });
      this.quickMeleeModel=null;
    }
    this.createQuickMeleeModel();
    // The weapon model is the pickup cue; no charged/claim pop-up.
  }
  /** Local kill scoring mirrors the multiplayer server's killer-or-victim
   * zone rule. Always pass the actual attacker position for credited kills.
   */
  private recordOrbitalKill(victimPos:Vec3,killerPos?:Vec3){
    if(this.opts.online||!reactorObjective(this.map))return;
    const prev=this.orbitalCharge;
    this.orbitalCharge=orbitalRecordKill(prev,victimPos,this.map,killerPos);
    if(this.orbitalCharge===prev)return;
    this.spawnOrbitalMote(victimPos);
    // Reactor progression is visible in the HUD; no charged/claim banners.
  }
  /** Every Reaper swing emits a 360° purple shockwave, including complete
   * blade misses. Only one damage instance per victim per swing is permitted.
   * Applies to offline player and bots; multiplayer uses server hit results.
   */
  private offlineOrbitalStrikeDamage(
    targetId:string,damage:number,attacker:Combatant|null,
  ) {
    if(targetId===this.selfId){
      if(attacker){
        const aliveBefore=this.alive;
        this.takeDamage(damage,attacker.name,attacker.team,false,
          ORBITAL_REAPER_ID,attacker.pos,attacker.id);
        if(aliveBefore&&!this.alive&&this.opts.mode!=="bounty")attacker.kills++;
      }
      return;
    }
    const victim=this.combatants.get(targetId);
    if(!victim?.alive)return;
    if(!attacker){
      this.applyDamageLocal(victim,damage,false,ORBITAL_REAPER_ID);
      return;
    }
    if((victim.spawnProtectedUntil??0)>Date.now())return;
    const healthResult=resolveHealthDamage(victim.health,damage,victim.alive);
    victim.health=healthResult.health;
    if(!healthResult.killed)return;
    const bountySnapshot=this.opts.mode==="bounty"?this.offlineBountyCandidates():undefined;
    const elimination=resolveEliminationState(victim.alive,victim.deaths);
    if(!elimination.eliminated)return;
    victim.alive=elimination.alive;victim.deaths=elimination.deaths;

    this.dropOfflineFrontierLoadout(victim);
    victim.deathAnimAt=performance.now();victim.deathAnimDur=900;
    attacker.kills++;
    if(this.opts.mode==="bounty")this.awardLocalBounty(attacker.id,victim.id,bountySnapshot);
    this.recordOrbitalKill(victim.pos,attacker.pos);
    this.releaseOrbitalBotWeapon(victim);
    if(this.opts.mode==="ctf")this.dropOfflineCtfCarrier(victim.id,[...victim.pos] as Vec3);
    const entry:KillFeedEntry={
      killer:attacker.name,victim:victim.name,weapon:ORBITAL_REAPER_ID,
      headshot:false,killerTeam:attacker.team,victimTeam:victim.team,
    };
    this.killFeed.unshift(entry);
    if(this.killFeed.length>6)this.killFeed.pop();
    this.opts.onKillFeed(entry);
    this.scheduleRespawn(victim);
    this.checkWin();
  }
  private offlineOrbitalPulse(
    origin:Vec3,team:string,attacker:Combatant|null,excluded:string[]=[],
  ) {
    this.showOrbitalPulse(origin);
    const candidates=[...this.combatants.values()].map(c=>({
      id:c.id,pos:c.pos as readonly number[],alive:c.alive,
      protected:(c.spawnProtectedUntil??0)>Date.now(),friendly:!isFreeForAllMode(this.opts.mode)&&c.team===team,
    }));
    if(attacker)candidates.push({
      id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],
      alive:this.alive,protected:this.selfSpawnProtectedUntil>Date.now(),
      friendly:!isFreeForAllMode(this.opts.mode)&&this.opts.team===team,
    });
    const targets=orbitalPulseTargets(origin,candidates,pos=>{
      const dist=Math.hypot(pos[0]-origin[0],pos[2]-origin[2]);
      if(dist<.001)return false;
      const eye:Vec3=[origin[0],origin[1]+1.1,origin[2]];
      const dir:Vec3=[(pos[0]-origin[0])/dist,0,(pos[2]-origin[2])/dist];
      return this.map.cover.some(box=>{
        const hit=rayBox(eye,dir,box.pos,box.size);
        return hit!==null&&hit>.08&&hit<dist-.15;
      });
    },excluded);
    for(const id of targets)this.offlineOrbitalStrikeDamage(id,ORBITAL_PULSE_DAMAGE,attacker);
  }
  /** Gun Game's final tier uses the normal melee arc and cover rules, even for
   * AI opponents. Ordinary bot weapon pools never contain melee equipment. */
  private offlineBotMeleeSwing(attacker:Combatant,weaponId:string){
    const profile=quickMeleeProfile(weaponById(weaponId).stats,weaponId);
    const candidates=[...this.combatants.values()].filter(c=>c.id!==attacker.id)
      .map(c=>({id:c.id,pos:c.pos,alive:c.alive,
        protected:(c.spawnProtectedUntil??0)>Date.now(),
        friendly:!isFreeForAllMode(this.opts.mode)&&c.team===attacker.team}));
    candidates.push({id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],
      alive:this.alive,protected:this.selfSpawnProtectedUntil>Date.now(),
      friendly:!isFreeForAllMode(this.opts.mode)&&this.opts.team===attacker.team});
    const target=chooseQuickMeleeTarget(attacker.pos,attacker.yaw,candidates,
      (victim,dist)=>{
        const eye:Vec3=[attacker.pos[0],attacker.pos[1]+1.1,attacker.pos[2]];
        const dir:Vec3=[(victim.pos[0]-attacker.pos[0])/dist,0,
          (victim.pos[2]-attacker.pos[2])/dist];
        return !this.map.cover.some(box=>{
          const hit=rayBox(eye,dir,box.pos,box.size);
          return hit!==null&&hit>.08&&hit<dist-.15;
        });
      },profile.reach,profile.halfArcDegrees);
    if(!target)return;
    if(target.id===this.selfId){
      // A bot's kill must advance THE BOT in Gun Game, never the local player.
      const lethal=this.health-profile.damage<=0;
      const won=lethal&&this.opts.mode==="gungame"
        ?this.advanceCombatantGungameTier(attacker):false;
      this.takeDamage(profile.damage,attacker.name,attacker.team,false,weaponId,attacker.pos,attacker.id);
      if(won)this.finalizeMatchLocal();
      return;
    }
    const victim=this.combatants.get(target.id);
    if(!victim||!victim.alive)return;
    const healthResult=resolveHealthDamage(victim.health,profile.damage,victim.alive);
    victim.health=healthResult.health;
    if(!healthResult.killed)return;
    const bountySnapshot=this.opts.mode==="bounty"?this.offlineBountyCandidates():undefined;
    const recent=this.offlineAssistDamage.get(victim.id);
    if(attacker.team===this.opts.team&&victim.team!==this.opts.team&&
      (this.opts.mode==="tdm"||this.opts.mode==="killconfirmed"||this.opts.mode==="ctf")&&
      recent&&isAssistContributionEligible(recent,performance.now()))this.assists++;
    this.offlineAssistDamage.delete(victim.id);
    victim.alive=false;victim.deaths+=1;
    this.dropOfflineFrontierLoadout(victim);
    victim.deathAnimAt=performance.now();victim.deathAnimDur=900;
    if(attacker.team!==victim.team)this.recordOrbitalKill(victim.pos,attacker.pos);
    this.releaseOrbitalBotWeapon(victim);
    if(this.opts.mode==="ctf")this.dropOfflineCtfCarrier(victim.id,[...victim.pos] as Vec3);
    if(this.opts.mode!=="killconfirmed"&&this.opts.mode!=="ctf"&&this.opts.mode!=="bounty")victim.score=victim.kills;
    attacker.kills+=1;
    // Hardpoint score is time on the point, never a kill tally. Kills still
    // count as kills everywhere, but the stand-alone standings stay objective-first.
    if(this.opts.mode!=="killconfirmed"&&this.opts.mode!=="ctf"&&this.opts.mode!=="bounty")attacker.score=attacker.kills;
    if(this.opts.mode==="killconfirmed")this.dropLocalKillConfirmedTag(victim.id,victim.team,victim.pos);
    if(this.opts.mode==="tdm")this.teamScores[attacker.team as "red"|"blue"]+=1;
    if(this.opts.mode==="bounty")this.awardLocalBounty(attacker.id,victim.id,bountySnapshot);
    const entry:KillFeedEntry={killer:attacker.name,victim:victim.name,weapon:weaponId,
      headshot:false,killerTeam:attacker.team,victimTeam:victim.team};
    this.killFeed.unshift(entry);if(this.killFeed.length>6)this.killFeed.pop();
    this.opts.onKillFeed(entry);
    if(this.opts.mode==="gungame"&&this.advanceCombatantGungameTier(attacker)){
      this.finalizeMatchLocal();return;
    }
    this.scheduleRespawn(victim);
    this.checkWin();
  }

  private offlineOrbitalBotSwing(attacker:Combatant){
    const candidates=[...this.combatants.values()].filter(c=>c.id!==attacker.id)
      .map(c=>({id:c.id,pos:c.pos,alive:c.alive,
        protected:(c.spawnProtectedUntil??0)>Date.now(),friendly:!isFreeForAllMode(this.opts.mode)&&c.team===attacker.team}));
    candidates.push({id:this.selfId,
      pos:[this.pos.x,this.pos.y,this.pos.z],alive:this.alive,
      protected:this.selfSpawnProtectedUntil>Date.now(),friendly:!isFreeForAllMode(this.opts.mode)&&this.opts.team===attacker.team});
    const profile=quickMeleeProfile(weaponById(ORBITAL_REAPER_ID).stats,ORBITAL_REAPER_ID);
    const target=chooseQuickMeleeTarget(attacker.pos,attacker.yaw,candidates,
      (candidate,dist)=>{
        const eye:Vec3=[attacker.pos[0],attacker.pos[1]+1.1,attacker.pos[2]];
        const dir:Vec3=[(candidate.pos[0]-attacker.pos[0])/dist,0,
          (candidate.pos[2]-attacker.pos[2])/dist];
        return !this.map.cover.some(box=>{
          const hit=rayBox(eye,dir,box.pos,box.size);
          return hit!==null&&hit>.08&&hit<dist-.15;
        });
      },profile.reach,profile.halfArcDegrees);
    if(target)this.offlineOrbitalStrikeDamage(target.id,profile.damage,attacker);
    this.offlineOrbitalPulse(attacker.pos,attacker.team,attacker,target?[target.id]:[]);
  }
  private refreshOfflineOrbitalBotModel(bot:Combatant){
    if(!bot.group||this.opts.online)return;
    this.scene.remove(bot.group);
    bot.group.traverse(child=>{
      if(child instanceof THREE.Mesh){
        child.geometry.dispose();
        const mat=child.material;
        if(Array.isArray(mat))mat.forEach(m=>m.dispose());
        else mat.dispose();
      }else if(child instanceof THREE.Sprite){
        const mat=child.material as THREE.SpriteMaterial;
        mat.map?.dispose();mat.dispose();
      }
    });
    bot.group=undefined;
    bot.parts=undefined;
    this.addCombatantMesh(bot);
  }
  private releaseOrbitalBotWeapon(bot:Combatant){
    const original=this.orbitalBotHolders.get(bot.id);
    if(!original)return;
    this.orbitalBotHolders.delete(bot.id);
    bot.weaponId=original;
    if(bot.ai){bot.ai.ammoInMag=weaponById(original).stats.magSize;bot.ai.nextDecisionAt=0;}
    this.refreshOfflineOrbitalBotModel(bot);
  }
  private tickOrbitalPickup(){
    if(this.opts.online||this.preMatchCountdown>0||
      this.orbitalCharge<(reactorObjective(this.map)?.killsRequired??Infinity)||!reactorObjective(this.map))return;
    const contenders:{id:string;pos:Vec3;self:boolean;bot?:Combatant}[]=[];
    if(!this.orbitalWeaponActive&&this.alive){
      const pos:Vec3=[this.pos.x,this.pos.y,this.pos.z];
      if(orbitalCanClaim(this.orbitalCharge,pos,this.map,true))
        contenders.push({id:this.selfId,pos,self:true});
    }
    for(const bot of this.combatants.values()){
      if(!bot.ai||this.orbitalBotHolders.has(bot.id)||!orbitalCanClaim(
        this.orbitalCharge,bot.pos,this.map,bot.alive))continue;
      contenders.push({id:bot.id,pos:bot.pos,self:false,bot});
    }
    contenders.sort((a,b)=>objectiveDistance(this.map,a.pos)-objectiveDistance(this.map,b.pos)||
      a.id.localeCompare(b.id));
    const winner=contenders[0];if(!winner)return;
    this.orbitalCharge=0;
    if(winner.self)this.grantOrbitalReaper(true);
    else if(winner.bot){
      const bot=winner.bot;
      this.orbitalBotHolders.set(bot.id,bot.weaponId);
      bot.weaponId=ORBITAL_REAPER_ID;
      bot.ai!.ammoInMag=1;
      bot.ai!.reloadingUntil=0;
      bot.ai!.nextDecisionAt=0;
      this.refreshOfflineOrbitalBotModel(bot);
      // No claim announcement; the glowing weapon model indicates ownership.
    }
  }

  private buildCtfFlagModels() {
    const create=(color:number):THREE.Group=>{
      const group=new THREE.Group();
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,2.3,8),
        new THREE.MeshStandardMaterial({color:0xddddc7,metalness:.5,roughness:.4}));
      pole.position.y=1.15;pole.castShadow=true;group.add(pole);
      const cloth=new THREE.Mesh(new THREE.PlaneGeometry(1.35,.75),
        new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:.86,emissive:color,emissiveIntensity:.12}));
      cloth.position.set(.65,1.85,0);cloth.castShadow=true;group.add(cloth);
      const tip=new THREE.Mesh(new THREE.SphereGeometry(.16,9,8),
        new THREE.MeshStandardMaterial({color:0xf4e8b3}));
      tip.position.y=2.33;group.add(tip);
      this.scene.add(group);
      return group;
    };
    this.ctfFlagMeshes={red:create(0xef4444),blue:create(0x22baf5)};
    // Bespoke forest/orbital scenery supplies its own rings. Authored CTF maps
    // still need a visible delivery destination at the shared scoring position.
    for(const team of ["red","blue"] as const){
      if(this.ctfMarkers[team])continue;
      const marker=ctfDeliveryMarker(team,ctfBase(team,this.map));
      this.scene.add(marker);this.ctfMarkers[team]=marker;
    }
  }

  private ensureHardpointZoneMarkers() {
    if (this.hardpointZoneMarkers.length) return;
    const positions: Vec3[] = hardpointZonesForMap(this.map.id).map(zone=>[...zone.pos] as Vec3);
    this.hardpointZoneMarkers = positions.map((pos) => {
      const group = new THREE.Group();
      const glow = new THREE.Mesh(new THREE.RingGeometry(5.35, 6.25, 64),
        new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:0.48,side:THREE.DoubleSide,depthWrite:false}));
      glow.rotation.x = -Math.PI / 2; glow.position.set(pos[0],pos[1]+0.12,pos[2]); group.add(glow);
      const boundary = new THREE.Mesh(new THREE.CylinderGeometry(6.15,6.15,0.7,64,1,true),
        new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:0.10,side:THREE.DoubleSide,depthWrite:false}));
      boundary.position.set(pos[0],pos[1]+.35,pos[2]); group.add(boundary);
      const top = new THREE.Mesh(new THREE.TorusGeometry(6.15,0.075,8,64),
        new THREE.MeshBasicMaterial({color:0x7dd3fc,transparent:true,opacity:0.85,depthWrite:false}));
      top.rotation.x=Math.PI/2; top.position.set(pos[0],pos[1]+.7,pos[2]); group.add(top);
      group.visible=false; this.scene.add(group); return group;
    });
  }

  private updateHardpointZoneMarkers() {
    if (this.opts.mode !== "hardpoint" || !this.hardpointState) {
      for (const marker of this.hardpointZoneMarkers) marker.visible=false;
      return;
    }
    this.ensureHardpointZoneMarkers();
    // Ownership is colour, not decoration: teal = your team, violet = the
    // enemy, yellow = neutral/contested. The outgoing point keeps its owner
    // colour during a transition and the incoming point previews in amber.
    const owner=this.hardpointState.owner;
    // Alpha (protocol "red") is the teal team, Bravo (protocol "blue") is the
    // violet team, and neutral/contested reads yellow.
    const ownerColor=owner==="red"?HARDPOINT_OWNER_HEX.alpha
      :owner==="blue"?HARDPOINT_OWNER_HEX.bravo:HARDPOINT_OWNER_HEX.neutral;
    this.hardpointZoneMarkers.forEach((marker,index)=>{
      const isCurrent=index===this.hardpointState!.activeIndex;
      const isNext=this.hardpointState!.phase==="transition"&&index===this.hardpointState!.nextIndex;
      marker.visible=isCurrent||isNext;
      const color=isNext?0xfbbf24:ownerColor;
      marker.traverse(child=>{
        if(child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial){
          child.material.color.setHex(color);
          child.material.opacity=child.geometry instanceof THREE.RingGeometry?0.52:child.geometry instanceof THREE.CylinderGeometry?0.12:0.9;
        }
      });
    });
  }

  private updateCtfFlagsVisuals() {
    if(!this.ctfFlagMeshes)return;
    for(const team of ["red","blue"] as const){
      const flag=this.ctfFlags[team],mesh=this.ctfFlagMeshes[team];
      let pos:Vec3=flag.pos;
      if(flag.carrierId){
        if(flag.carrierId===this.selfId)pos=[this.pos.x,this.pos.y+1.25,this.pos.z];
        else{
          const carrier=this.combatants.get(flag.carrierId);
          if(!carrier){mesh.visible=false;continue;}
          pos=[carrier.pos[0],carrier.pos[1]+1.25,carrier.pos[2]];
        }
      }
      // A carrier never sees their own attached flag model/pole obstructing ADS.
      mesh.visible=flag.carrierId!==this.selfId;
      mesh.position.set(pos[0],pos[1],pos[2]);
    }
  }

  /** Map explicit CTF actions to feedback for the listener's team. */
  private announceCtfEvent(action: CtfAction, flag: FlagTeam, playerId: string): void {
    if (this.opts.team !== "red" && this.opts.team !== "blue") return;
    const feedback = ctfFeedback(action, flag, playerId, this.selfId, this.opts.team);
    this.ctfNotice = { label: feedback.label, at: performance.now() };
    if (feedback.sound) this.sound.play(feedback.sound, {
      volume: action === "capture" ? .88 : .7,
      throttleMs: 220,
    });
  }

  /** Play the sudden-death cue exactly once when overtime first begins.
   * Online clients detect the authoritative snapshot transition; offline
   * matches enter here when their local regulation timer expires in a tie. */
  private beginCtfOvertime(): void {
    if (this.ctfOvertime || this.matchEnded) return;
    this.ctfOvertime = true;
    this.ctfNotice = { label: "OVERTIME — NEXT CAPTURE WINS", at: performance.now() };
    this.sound.play("overtime_start", { volume: .9 });
  }

  private dropOfflineCtfCarrier(id: string, pos: Vec3): void {
    const flag = ctfDrop(this.ctfFlags, id, pos);
    if (flag) this.announceCtfEvent("drop", flag, id);
  }

  private tickOfflineCtf() {
    if (this.opts.mode!=="ctf"||this.matchEnded)return;
    for (const flag of ctfReturnExpired(this.ctfFlags, Date.now(), this.ctfResetDurationMs, this.map))
      this.announceCtfEvent("auto_return", flag, "server");
    const actors:{id:string;team:FlagTeam;pos:Vec3;self:boolean;bot?:Combatant}[]=[];
    if(this.alive && (this.opts.team==="red"||this.opts.team==="blue"))
      actors.push({id:this.selfId,team:this.opts.team,pos:[this.pos.x,this.pos.y,this.pos.z],self:true});
    for(const bot of this.combatants.values())
      if(bot.alive&&(bot.team==="red"||bot.team==="blue"))
        actors.push({id:bot.id,team:bot.team,pos:bot.pos,self:false,bot});
    for(const actor of actors){
      const event=ctfTouch(this.ctfFlags,actor,this.map);
      if(!event)continue;
      this.announceCtfEvent(event.kind, event.flag, actor.id);
      if(event.kind==="return" && actor.self)this.flagReturns++;
      if(event.kind==="capture"){
        this.teamScores[actor.team]++;
        if(actor.self)this.ctfCaptures++;
        else if(actor.bot)actor.bot.score++;
        if (this.ctfOvertime) this.finalizeMatchLocal();
        else this.checkWin();
        if(this.matchEnded)return;
      }
    }
  }

  private buildObjectiveMarkers(){
    if(this.opts.mode!=="ctf")return;
    for(const team of ["red","blue"] as const){
      const zone=teamObjective(this.map,"capture_zone",team);if(!zone)continue;
      const marker=new THREE.Mesh(new THREE.RingGeometry(zone.radius*.65,zone.radius,48),
        new THREE.MeshBasicMaterial({color:team==="red"?0xff5959:0x55c8ff,side:THREE.DoubleSide,transparent:true,opacity:.8}));
      marker.rotation.x=-Math.PI/2;marker.position.set(zone.pos[0],zone.pos[1]+.07,zone.pos[2]);
      this.scene.add(marker);this.ctfMarkers[team]=marker;
      const flag=teamObjective(this.map,"flag",team);
      if(this.map.biome==="orbital"&&flag){
        const color=team==="red"?0xff5479:0x52ddff;
        const halo=new THREE.Mesh(new THREE.TorusGeometry(3.2,.15,8,40),
          new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide}));
        halo.position.set(flag.pos[0],flag.pos[1]+3.8,flag.pos[2]);halo.rotation.x=Math.PI/2;this.scene.add(halo);
        const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.11,.18,5,8),
          new THREE.MeshBasicMaterial({color,transparent:true,opacity:.68,depthWrite:false}));
        beacon.position.set(flag.pos[0],flag.pos[1]+6.4,flag.pos[2]);this.scene.add(beacon);
      }
    }
  }
  private buildSearchDestroySiteMarkers(){
    if(this.opts.mode!=="searchdestroy")return;
    const wood=new THREE.MeshStandardMaterial({color:0x765035,roughness:.9});
    const red=new THREE.MeshStandardMaterial({color:0xa82e27,roughness:.58,emissive:0x260604});
    const metal=new THREE.MeshStandardMaterial({color:0xc6b89d,roughness:.48,metalness:.28});
    for(const site of searchDestroySitesForMap(this.map.id,this.map.size)){
      const marker=new THREE.Group();
      marker.position.set(site.pos[0],site.pos[1],site.pos[2]);
      const ring=new THREE.Mesh(new THREE.RingGeometry(3.65,4.05,40),
        new THREE.MeshBasicMaterial({color:0xffb13b,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;ring.position.y=.055;marker.add(ring);
      const crate=new THREE.Mesh(new THREE.BoxGeometry(1.5,.68,1.12),wood);
      crate.position.y=.34;crate.castShadow=true;crate.receiveShadow=true;marker.add(crate);
      for(const offset of [-.42,0,.42]){
        const stick=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,1.08,8),red);
        stick.rotation.z=Math.PI/2;stick.position.set(offset,.92,0);stick.castShadow=true;marker.add(stick);
        for(const end of [-1,1]){
          const cap=new THREE.Mesh(new THREE.CylinderGeometry(.125,.125,.065,8),metal);
          cap.rotation.z=Math.PI/2;cap.position.set(offset+end*.55,.92,0);marker.add(cap);
        }
      }
      const beacon=new THREE.PointLight(0xff8d32,1.7,9);
      beacon.position.y=1.8;marker.add(beacon);
      this.scene.add(marker);
    }
  }
  private buildMapProps() {
    this.buildObjectiveMarkers();
    this.buildSearchDestroySiteMarkers();
    if(this.map.id==="orbital_nexus"||reactorObjective(this.map))this.buildOrbitalScenery();
    this.cityInteriorDetailGroups=[];
    if(this.map.id==="forest_warfare"){this.buildForestWarfare();return;}
    if(this.map.id==="floodgate"){
      this.floodgateBackdrop=buildFloodgateBackdrop(this.scene);
      this.floodgateFreight=buildFloodgateFreight(this.scene);
      buildFloodgateColorDressing(this.scene,this.map);
    }
    if(this.map.id==="whiteout_depot")this.whiteoutSnow=buildWhiteoutSnow(this.scene);
    const biome = this.map.biome ?? "industrial";
    const palette = this.map.theme;
    const stone = this.surfaceMaterials?.cover ?? new THREE.MeshStandardMaterial({color:palette.cover,roughness:.93});
    const masonry = this.surfaceMaterials?.wall ?? new THREE.MeshStandardMaterial({color:palette.wall,roughness:.8});
    const trim = new THREE.MeshStandardMaterial({color:palette.coverAccent,roughness:.48,metalness:.2});
    const trunk = new THREE.MeshStandardMaterial({color:biome==="jungle"?0x66523d:0x615448,roughness:1});
    const leaf = new THREE.MeshStandardMaterial({color:biome==="highlands"?0x326158:0x4a874e,roughness:1,side:THREE.DoubleSide});
    const leafDark = new THREE.MeshStandardMaterial({color:biome==="jungle"?0x315e37:0x3d6f5b,roughness:1});
    const moss = new THREE.MeshStandardMaterial({color:0x63834b,roughness:1});
    const glass = new THREE.MeshStandardMaterial({color:biome==="city"?0xffd7ac:0x8cdae7,
      metalness:.16,roughness:.3,emissive:biome==="city"?0xaa5d4b:0x317487,emissiveIntensity:.32});
    const asphalt = new THREE.MeshStandardMaterial({color:0x404858,roughness:.9});
    const scene = this.scene;
    if(biome==="city"||biome==="city_day"){
      this.gardenMaterial=createPatternedMaterial(biome==="city_day"?0x6e9f5b:0x408458,
        {pattern:"grass",tileSize:5,roughness:1});
    }
    const cube=(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
      const geo=new THREE.BoxGeometry(w,h,d);
      if(mat instanceof THREE.MeshStandardMaterial && mat.map?.wrapS===THREE.RepeatWrapping){
        const slot=mat===this.surfaceMaterials?.wall?"wall":"cover";
        mapBoxUV(geo,parent.position.x+x,parent.position.z+z,this.map.surfaces?.[slot]?.tileSize??4);
      }
      const m=new THREE.Mesh(geo,mat);
      m.position.set(x,y,z);m.castShadow=h>=1;m.receiveShadow=true;parent.add(m);return m;
    };
    // Show textured moss/lichen decals on the upper faces of existing solid ruins
    // (alpha-tested & polygonOffset so they merge cleanly into static batches).
    if(biome==="jungle") {
      const mossDecal=createMossDecalMaterial(0x5c823d);
      const lichenDecal=createMossDecalMaterial(0x7d9454);
      const mossPatches:THREE.Mesh[]=[];
      let planted=0;
      for(const c of this.map.cover){
        if(planted>=90)break;
        if(c.kind==="stair"||c.kind==="solid"||c.kind==="accent"||c.environmentId)continue;
        if(c.size[0]<1.5||c.size[2]<1.3||c.size[1]<.6)continue;
        if(Math.abs(c.pos[0])+Math.abs(c.pos[2])>320)continue;
        const patch=new THREE.Mesh(
          new THREE.PlaneGeometry(c.size[0]*2*.78,c.size[2]*2*.72),
          planted%3===0?lichenDecal:mossDecal,
        );
        patch.rotation.x=-Math.PI/2;
        patch.position.set(c.pos[0],c.pos[1]+c.size[1]+.015,c.pos[2]);
        scene.add(patch);mossPatches.push(patch);planted++;
      }
      batchStaticMapMeshes(scene,mossPatches);
    }

    let floodgateLampIndex=0;
    let orbitalLampIndex=0;
    let factoryLampIndex=0;
    for(const p of this.map.props ?? []){
      const group=new THREE.Group();
      group.position.set(p.x,p.y??0,p.z);
      const quarter=(((p.turns??0)%4)+4)%4;
      // Authored extents remain world-aligned for server collision, while
      // local geometry and door orientation preserve the saved quarter-turn.
      group.rotation.y=quarter*Math.PI/2;
      const worldW=p.w??8,worldD=p.d??7;
      const h=p.h??(p.kind==="shop"?8:4);
      const w=quarter%2?worldD:worldW,d=quarter%2?worldW:worldD;
      if(isCastlePropKind(p.kind)){
        buildCastleScenery(group,p);
      }else if(isVerdantPropKind(p.kind)){
        buildVerdantProp(group,p);
      }else if(isOrbitalPropKind(p.kind)){
        buildOrbitalProp(group,p);
      }else if(isWhiteoutPropKind(p.kind)){
        buildWhiteoutProp(group,p);
      }else if(isBlacksitePropKind(p.kind)){
        buildBlacksiteProp(group,p);
      }else if(isFloodgatePropKind(p.kind)){
        buildFloodgateProp(group,p);
      }else if(isFactoryMachineKind(p.kind)){
        // Most pallets dress named authored cover; whiteout uses a prop collider.
        // Both geometry and its visible contents disappear together when broken.
        if(p.kind==="cargo_pallet"){
          const matching=this.map.cover.find(c=>c.kind==="cover"&&
            c.material==="light_cover"&&!!c.ballisticId&&
            Math.abs(c.pos[0]-p.x)<.1&&Math.abs(c.pos[2]-p.z)<.1);
          group.userData.ballisticId=matching?.ballisticId??mapPropBallisticId(p);
        }
        buildFactoryMachinery(group,p.kind,w,d,h,p.color);
      }else if(p.kind==="tree"){
        if(biome==="jungle"){
          buildJungleTree(group,h,p.x,p.z);
        }else{
          const bole=new THREE.Mesh(new THREE.CylinderGeometry(.45,.55,h*.42,6),trunk);
          bole.position.y=h*.21;bole.castShadow=true;group.add(bole);
          for(let i=0;i<3;i++){
            const canopy=new THREE.Mesh(new THREE.ConeGeometry(h*(.4-i*.045),h*.56,7),i===1?leafDark:leaf);
            canopy.position.y=h*(.28+i*.18);canopy.castShadow=i===0;group.add(canopy);
          }
        }
      }else if(p.kind==="bush"){
        if(biome==="jungle"){
          buildJungleBush(group,h,p.x,p.z);
        }else{
          const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(Math.max(.7,h*.6),0),leaf);
          bush.scale.set(1.25,.65,1);bush.position.y=h*.4;group.add(bush);
          const other=new THREE.Mesh(new THREE.IcosahedronGeometry(h*.4,0),leafDark);
          other.position.set(.8,h*.35,.3);group.add(other);
        }
      }else if(p.kind==="rock"){
        if(biome==="jungle"){
          buildJungleRock(group,w,d,h,p.x,p.z);
        }else{
          const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),stone);
          rock.scale.set(w*.48,h*.56,d*.5);rock.position.y=h*.48;rock.rotation.y=p.x*.07;rock.castShadow=true;group.add(rock);
          if(biome==="highlands"){
            const snow=new THREE.Mesh(new THREE.ConeGeometry(w*.33,h*.25,6),
              new THREE.MeshStandardMaterial({color:0xe2edf0,roughness:1}));
            snow.position.y=h*.82;group.add(snow);
          }
        }

      }else if(p.kind==="garden"){
        // Large, accessible grass square; there is no solid collision volume.
        const parkGeo=new THREE.PlaneGeometry(w,d);
        mapFloorUV(parkGeo,p.x,p.z,5);
        const park=new THREE.Mesh(parkGeo,
          this.gardenMaterial??new THREE.MeshStandardMaterial({color:0x63965b,roughness:1}));
        park.rotation.x=-Math.PI/2;park.position.y=.035;park.receiveShadow=true;group.add(park);
        for(const side of [-1,1]){
          cube(group,stone,side*w*.49,.11,0,.45,.22,d);
          cube(group,stone,0,.11,side*d*.49,w,.22,.45);
        }
      }else if(p.kind==="bench"){
        group.userData.ballisticId=mapPropBallisticId(p);
        const wood=new THREE.MeshStandardMaterial({color:0xa8835c,roughness:.85});
        cube(group,wood,0,.78,0,2.5,.22,.9);
        cube(group,wood,0,1.3,-.43,2.5,1.1,.18);
        for(const x of [-.9,.9])cube(group,masonry,x,.36,0,.18,.65,.75);
      }else if(p.kind==="bandstand"){
        // Accessible sniper lookout: the shared physical roof + two full
        // stair flights are emitted by propColliders and drawn by buildArena.
        const columns=new THREE.MeshStandardMaterial({color:biome==="city_day"?0xf0d7ad:0xaec7d8,roughness:.72});
        for(const x of [-w*.42,w*.42])for(const z of [-d*.42,d*.42])
          cube(group,columns,x,(h+5.2)/2,z,.72,h+5.2,.72);
        const cap=new THREE.Mesh(new THREE.ConeGeometry(w*.63,2.4,8),trim);
        cap.position.y=h+6.1;cap.rotation.y=Math.PI/8;cap.castShadow=true;group.add(cap);
        cube(group,stone,0,.22,0,w*.88,.45,d*.88);
        for(const z of [-d*.42,d*.42])cube(group,columns,0,h+5.05,z,w*.82,.35,.45);
      }else if(p.kind==="building"){
        // The arena already renders cityBuildingBoxes via shared map.cover,
        // including polygonal/rectangular walls, stair treads and roof hatches.
        // Add architectural identity and themed, collision-matched furniture
        // WITHOUT placing an unrelated solid box over an enterable doorway.
        const daylight=biome==="city_day";
        const use=p.use??"house";
        const isRound=p.shape==="round";
        const facadeColor=new THREE.Color(CITY_USE_FACADE_COLORS[use]??0x9f8f87);
        facadeColor.lerp(new THREE.Color(CITY_FACADE_TINTS[p.facade??"brick"]),.39);
        const tint=new THREE.MeshStandardMaterial({
          color:facadeColor,roughness:daylight?.82:.7,
          metalness:use==="office"||p.facade==="industrial"?.22:.04,
        });
        const wood=new THREE.MeshStandardMaterial({color:daylight?0xa77855:0x70513f,roughness:.86});
        const seating=new THREE.MeshStandardMaterial({color:use==="cafe"?0x8b5347:0x54786f,roughness:.8});
        const metal=new THREE.MeshStandardMaterial({color:0x859397,roughness:.45,metalness:.55});
        const display=new THREE.MeshStandardMaterial({color:daylight?0xe1b887:0xf0a6b1,roughness:.45,emissive:daylight?0x161109:0x632638,emissiveIntensity:.24});
        const fabric=new THREE.MeshStandardMaterial({color:use==="clinic"?0xc9dbde:0xc2b5a4,roughness:.93});
        const wallPaint=new THREE.MeshStandardMaterial({color:daylight?0xc6b8a2:0x86808e,roughness:.94});
        const detailFirstChild=group.children.length;
        // Individual interiors have distinct floor materials, shop displays,
        // wall treatments and purpose-specific visual props. All SOLID items
        // come from cityInteriorFixtures and share collision with the server.
        // Interior floors are real surfaces, not flat colour: timber boards for
        // homes and hospitality, glazed pavers for shops/clinics, sealed concrete
        // for workshops. World UVs keep the board scale identical in every lot.
        const timberFloor=["cafe","bakery","diner","house","apartments","hotel","library","florist"].includes(use);
        const stoneFloor=["clinic","gym","supermarket","office","church","gallery"].includes(use);
        const floorPattern:SurfaceRecipe["pattern"]=timberFloor?"planks":stoneFloor?"pavers":"concrete";
        const floorTint=timberFloor?(daylight?0xb08a66:0x8d715b):stoneFloor?(daylight?0xc9c2b2:0x8e9496):0x5d6164;
        const interiorFloor=this.propSurface("interior-floor:"+use+":"+(daylight?"day":"night"),floorTint,
          {pattern:floorPattern,tileSize:timberFloor?2.4:2.8,roughness:stoneFloor?.6:.88});
        cube(group,interiorFloor,0,.035,0,w-.9,.07,d-.9);
        if(["house","apartments","hotel","library"].includes(use)){
          cube(group,fabric,-w*.23,.08,-d*.35,Math.min(4.6,w*.33),.045,Math.min(3.6,d*.27));
        }
        // Wall-mounted identity cues never obstruct doorways or walking lanes.
        const accentMat=new THREE.MeshStandardMaterial({color:
          ["clinic","office"].includes(use)?0x76c6c9:
          ["bakery","cafe","diner"].includes(use)?0xdfac73:
          ["gym","workshop"].includes(use)?0xdbb24f:
          ["gallery","florist"].includes(use)?0xb4b985:use==="church"?0xd2bd91:0xc6a48c,
          roughness:.72,emissive:daylight?0x070706:0x16100a,emissiveIntensity:.20});
        if(use==="church"){
          const cross=new THREE.MeshStandardMaterial({color:daylight?0x6c5135:0xb49a6b,roughness:.8});
          cube(group,cross,0,3.05,-d/2+.56,.20,2.15,.16);
          cube(group,cross,0,3.55,-d/2+.56,1.25,.20,.16);
          const stainedGlass=new THREE.MeshStandardMaterial({color:0x718b9a,roughness:.32,metalness:.08,emissive:0x172a38,emissiveIntensity:.2});
          for(const side of [-1,1])cube(group,stainedGlass,side*(w/2-.24),3.3,-d*.05,.10,1.35,1.0);
        }
        for(const side of [-1,1]){
          cube(group,accentMat,side*w*.29,Math.min(3.3,h*.64),-d/2+.53,
            Math.min(2.9,w*.20),.85,.12);
        }
        if(["supermarket","library","office","gym","clinic"].includes(use)){
          for(const side of [-1,1]){
            cube(group,accentMat,side*w*.40,.10,-d*.02,.10,.06,d*.66);
          }
        }
        // All large pieces use the exact collision footprint from map-visuals.
        // The decorative subdivisions remain inside the fixture's AABB.
        for(const [index,item] of cityInteriorFixtures({...p,w,d}).entries()){
          const {x,z,w:fw,d:fd,h:fh,style}=item;
          const itemGroup=new THREE.Group();
          if(cityFixtureMaterial(style)!=="reinforced")
            itemGroup.userData.ballisticId=cityFixtureBallisticId(p,index);
          group.add(itemGroup);
          const part=(mat:THREE.Material,px:number,py:number,pz:number,pw:number,ph:number,pd:number)=>
            cube(itemGroup,mat,x+px,py,z+pz,pw,ph,pd);
          if(style==="partition"){
            part(wallPaint,0,fh/2,0,fw,fh,fd);
            part(wood,0,.09,0,fw,.16,fd+.09);
            part(wood,0,fh-.09,0,fw,.16,fd+.09);
          }else if(style==="bed"){
            part(wood,0,.18,0,fw,.36,fd);
            part(fabric,0,.44,0,fw*.92,.25,fd*.87);
            part(display,0,.59,-fd*.31,fw*.72,.09,fd*.21);
            part(wood,0,fh*.58,-fd*.45,fw,.70,.13);
          }else if(style==="sofa"||style==="bench"){
            part(seating,0,.41,0,fw,.39,fd*.73);
            part(seating,0,fh*.52,-fd*.40,fw,fh*.9,fd*.20);
            for(const side of [-1,1])
              part(wood,side*(fw/2-.13),fh*.31,0,.25,fh*.5,fd*.9);
            if(style==="sofa")
              for(const side of [-1,1])part(fabric,side*fw*.21,.67,fd*.12,fw*.34,.13,fd*.40);
          }else if(style==="pew"){
            part(wood,0,.37,0,fw,.24,fd*.82);
            part(wood,0,.77,-fd*.34,fw,.62,.14);
            for(const side of [-1,1])part(wood,side*(fw*.40),.19,0,.16,.38,fd*.72);
          }else if(style==="altar"){
            part(wood,0,.46,0,fw*.86,.82,fd*.76);
            part(fabric,0,.91,0,fw,.12,fd);
            part(display,0,1.01,-fd*.28,fw*.68,.06,.12);
          }else if(style==="lectern"){
            part(wood,0,.20,0,fw*.65,.38,fd*.65);
            part(wood,0,.79,0,.20,1.18,.20);
            part(wood,0,1.39,-fd*.12,fw,.20,fd*.76);
}else if(style==="table"||style==="desk"||style==="workbench"){
            part(style==="workbench"?metal:wood,0,fh*.83,0,fw,.17,fd);
            for(const side of [-1,1])
              part(wood,side*fw*.40,fh*.40,0,.18,fh*.76,fd*.67);
            if(style==="desk"){
              part(metal,0,fh*.69,-fd*.18,fw*.30,.34,.13);
              part(display,0,fh*.75,-fd*.10,fw*.29,.14,.08);
            }else if(style==="workbench"){
              part(metal,0,fh*.49,-fd*.18,fw*.65,.16,fd*.28);
            }
          }else if(style==="shelf"||style==="cabinet"||style==="locker"){
            for(const side of [-1,1])
              part(metal,side*(fw/2-.08),fh/2,0,.15,fh,fd);
            for(let i=0;i<(style==="shelf"?4:3);i++){
              const y=.16+i*(fh-.26)/(style==="shelf"?3:2);
              part(style==="cabinet"?wood:metal,0,y,0,fw,.1,fd);
            }
            if(style==="locker")part(display,0,fh*.7,fd*.5,fw*.65,.04,.05);
          }else if(style==="counter"||style==="reception"){
            part(wood,0,fh*.41,0,fw,fh*.82,fd*.74);
            part(style==="reception"?display:metal,0,fh*.89,0,fw,.14,fd);
            part(display,-fw*.24,fh*.99,-fd*.13,fw*.20,.13,fd*.18);
          }else if(style==="display"){
            part(wood,0,fh*.27,0,fw,fh*.54,fd);
            part(display,0,fh*.60,0,fw*.8,fh*.14,fd*.78);
            part(metal,0,fh*.8,0,fw*.68,fh*.34,fd*.67);
          }else if(style==="plant"){
            part(wood,0,.3,0,fw*.65,.60,fd*.65);
            const leaves=new THREE.Mesh(new THREE.IcosahedronGeometry(.52,1),leaf);
            leaves.position.set(x,fh*.71,z);
            leaves.scale.set(.8,1.1,.8);itemGroup.add(leaves);
          }else if(style==="espresso"){
            part(metal,0,.28,0,fw*.94,.54,fd*.94);
            part(wood,0,.63,0,fw,.14,fd);
            part(display,-fw*.20,.97,0,fw*.28,.61,fd*.45);
            part(metal,fw*.25,.84,0,.19,.34,.24);
            part(seating,fw*.18,1.05,fd*.13,.28,.15,.22);
          }else if(style==="oven"){
            part(asphalt,0,fh*.42,0,fw,fh*.84,fd);
            part(metal,0,fh*.84,0,fw,.16,fd);
            part(display,0,fh*.43,fd/2+.015,fw*.76,fh*.48,.08);
            for(const side of [-1,1])part(wood,side*fw*.3,fh*.83,fd*.28,.22,.08,.21);
          }else if(style==="checkout"){
            part(wood,0,fh*.40,0,fw,fh*.8,fd);
            part(metal,0,fh*.89,0,fw,.17,fd);
            part(display,-fw*.22,fh*1.03,-fd*.15,fw*.25,.28,.16);
            part(asphalt,fw*.30,fh*.95,0,.19,.28,fd*.45);
          }else if(style==="treadmill"){
            part(asphalt,0,.13,0,fw,.24,fd);
            part(asphalt,0,.28,0,fw*.81,.07,fd*.83);
            for(const side of [-1,1])part(metal,side*fw*.44,fh*.52,-fd*.42,.13,fh*.82,.14);
            part(display,0,fh*.89,-fd*.44,fw*.71,.18,.15);
          }else if(style==="exam_bed"){
            part(metal,0,.26,0,fw*.93,.48,fd*.91);
            part(fabric,0,.62,0,fw,.22,fd);
            part(display,0,.80,-fd*.32,fw*.82,.12,fd*.20);
            part(metal,0,fh*.59,fd*.44,fw*.89,.55,.11);
          }else if(style==="sculpture"){
            part(wood,0,.23,0,fw*.92,.44,fd*.92);
            const sculpture=new THREE.Mesh(new THREE.IcosahedronGeometry(Math.min(fw,fd)*.40,1),display);
            sculpture.scale.set(.9,1.3,.8);sculpture.position.set(x,fh*.60,z);itemGroup.add(sculpture);
          }else if(style==="server_rack"){
            part(asphalt,0,fh*.48,0,fw,fh*.96,fd);
            for(let i=0;i<6;i++){
              part(metal,0,fh*(.15+i*.11),fd/2+.02,fw*.85,.12,.09);
              part(display,-fw*.30,fh*(.16+i*.11),fd/2+.08,.10,.06,.035);
            }
          }else if(style==="television"){
            part(wood,0,.25,0,fw*.87,.49,fd);
            part(asphalt,0,fh*.73,0,fw*.88,fh*.45,.22);
            part(display,0,fh*.75,fd*.12,fw*.74,fh*.32,.06);
          }
        }
        if(this.map.biome==="city"||this.map.biome==="city_day"){
          const details=new THREE.Group();
          for(const obj of group.children.slice(detailFirstChild))details.add(obj);
          group.add(details);
          this.cityInteriorDetailGroups.push({node:details,x:p.x,z:p.z});
        }
        const faceZ=d/2+.48;
        const doorWidth=Math.min(5,w*.31);
        // Slim external cladding sits flush on the collision-backed masonry.
        // Leave the real south entrance unpainted and avoid inventing square
        // facade faces around the rounded/stepped footprints.
        if(isRound){
          const shoulderX=w*.32,shoulderZ=d*.32;
          cube(group,tint,0,h/2,-d/2-.46,shoulderX*2-.15,h-.1,.055);
          for(const side of [-1,1]){
            cube(group,tint,side*(w/2+.46),h/2,0,.055,h-.1,shoulderZ*2-.12);
            const span=shoulderX-doorWidth/2;
            cube(group,tint,side*(shoulderX+doorWidth/2)/2,h/2,d/2+.46,span-.1,h-.1,.055);
          }
        }else{
          const segment=(w-doorWidth)/2;
          cube(group,tint,0,h/2,-d/2-.46,w-.15,h-.1,.055);
          for(const side of [-1,1]){
            cube(group,tint,side*(w/2+.46),h/2,0,.055,h-.1,d-.15);
            cube(group,tint,side*(w+doorWidth)/4,h/2,d/2+.46,segment-.1,h-.1,.055);
          }
        }
        // Jambs keep the entrance conspicuous. All ornamentation is thin and
        // the opening at ground level remains collision-free.
        for(const side of [-1,1]){
          cube(group,tint,side*(doorWidth/2+.12),1.26,faceZ,.19,2.52,.22);
          cube(group,tint,side*Math.min(w*.35,doorWidth/2+2.1),h*.67,faceZ+.02,
            Math.min(2.5,w*.13),h*.23,.11);
        }
        cube(group,tint,0,2.58,faceZ,doorWidth+.45,.23,.38);
        const windowZ=d/2+.53;
        for(const side of [-1,1]){
          const x=side*(isRound?w*.18:w*.32);
          cube(group,glass,x,h*.55,windowZ,Math.min(2.5,w*.16),Math.max(1.15,h*.19),.12);
          cube(group,tint,x,h*.67,windowZ+.02,Math.min(2.8,w*.18),.12,.22);
        }
        if(!isRound){
          for(const side of [-1,1])
            cube(group,glass,side*(w/2+.48),h*.49,-d*.19,.13,Math.max(1.05,h*.18),Math.min(3.6,d*.19));
        }
        // Taller offices/hotels/apartments reveal their different storeys.
        if(h>=8){
          for(const level of [.45,.73]){
            cube(group,tint,0,h*level,d/2+.51,w*.82,.19,.24);
          }
        }
        if(p.shape==="narrow"){
          cube(group,tint,0,h+.42,0,w+.65,.16,d*.86);
        }else if(isRound){
          // Stepped octagonal shell: this slender crown follows the smaller
          // polygonal roof without making an invisible solid interior.
          const ring=new THREE.Mesh(new THREE.TorusGeometry(Math.min(w,d)*.30,.14,6,12),tint);
          ring.rotation.x=Math.PI/2;ring.position.y=h+.4;group.add(ring);
        }else if(use==="house"){
          // Residential porch and a low slatted overhang distinguish homes.
          cube(group,wood,0,2.84,d/2+1.15,doorWidth+1.4,.15,1.7);
        }else if(use==="supermarket"){
          cube(group,tint,0,3.0,d/2+.95,w*.8,.17,1.9);
        }
        // Deliberately different street fronts: bay trims, slatted facades
        // and awnings respond to material palette and building use.
        if(p.facade==="timber"||p.facade==="industrial"){
          for(const side of [-1,1])
            cube(group,wood,side*(w*.41),h*.48,d/2+.54,.16,h*.63,.13);
        }
        if(p.facade==="glass"||p.facade==="stucco"){
          const panes=p.facade==="glass"?3:2;
          for(let i=0;i<panes;i++){
            const px=(-.30+i*.30)*w;
            if(Math.abs(px)<doorWidth/2+.2)continue;
            cube(group,glass,px,h*.43,d/2+.58,Math.min(1.7,w*.12),h*.2,.10);
          }
        }
        if(["cafe","bakery","diner","florist","clinic"].includes(use)){
          const awning=new THREE.MeshStandardMaterial({color:
            use==="florist"?0x518b69:use==="clinic"?0x6ca8c6:0xb85b52,roughness:.86});
          cube(group,awning,0,3.2,d/2+1.02,doorWidth+1.9,.15,1.5);
          for(const side of [-1,1])
            cube(group,display,side*(doorWidth/2+.72),2.86,d/2+1.37,.20,.48,.11);
        }
                // Building-name signs are intentionally omitted; p.text is semantic metadata only.
        if(use==="church"){
          const tx=0,tz=0;
          const towerStone=new THREE.MeshStandardMaterial({color:0x9c8873,roughness:.88});
          const spireMat=new THREE.MeshStandardMaterial({color:0x57483d,roughness:.9});
          // The church tower is an extra storey with an open vertical shaft.
          for(const side of [-1,1]){
            cube(group,towerStone,tx+side*1.85,h+4.4,tz,.28,8.8,.28);
            cube(group,towerStone,tx,h+4.4,tz+side*1.85,3.7,8.8,.28);
          }
          // Mid-tower landing is a ring, leaving a 2m square aperture for the ladder.
          const slabY=h+3.0;
          cube(group,towerStone,tx-1.8,slabY,tz,.6,.28,4.2);
          for(const side of [-1,1]){
            cube(group,towerStone,tx+1.55,slabY,tz+side*1.35,1.1,.28,1.5);
            cube(group,towerStone,tx-1.25,slabY,tz+side*1.55,.5,.28,1.1);
          }
          cube(group,towerStone,tx-.5,slabY,tz,2,.28,3.4);
          // Open top ring is a real ladder crest, not a decorative shaft that
          // ends in mid-air. The centre stays open so the last rung is reachable.
          const topY=h+8.8-.14;
          cube(group,towerStone,tx-1.8,topY,tz,.6,.28,4.2);
          for(const side of [-1,1]){
            cube(group,towerStone,tx+1.55,topY,tz+side*1.35,1.1,.28,1.5);
            cube(group,towerStone,tx-1.25,topY,tz+side*1.55,.5,.28,1.1);
          }
          cube(group,towerStone,tx-.5,topY,tz,2,.28,3.4);
          // Visible timber ladder matches the narrow climbable collision treads.
          const ladderBase=h,ladderHeight=8.8;
          for(const side of [-1,1])
            cube(group,wood,tx+1.0+side*.56,ladderBase+ladderHeight/2,tz,.12,ladderHeight,.12);
          for(let rung=0;rung<=20;rung++)
            cube(group,wood,tx+1.0,ladderBase+.35+rung*.42,tz,1.12,.09,.12);
          const spire=new THREE.Mesh(new THREE.ConeGeometry(2.65,3.1,4),spireMat);
          spire.position.set(tx,h+10.45,tz);spire.rotation.y=Math.PI/4;spire.castShadow=true;group.add(spire);
          cube(group,trim,tx,h+11.85,tz,.22,1.15,.22);
          cube(group,trim,tx,h+12.05,tz,.9,.18,.22);
        }
      }else if(p.kind==="dock"){
        const timber=new THREE.MeshStandardMaterial({color:0xa87b52,roughness:.9});
        cube(group,timber,0,.43,0,w,.7,d);
        for(let x=-w/2+1;x<w/2;x+=2)
          cube(group,masonry,x,.84,0,.08,.06,d);
        for(const x of [-w*.4,w*.4])for(const z of [-d*.42,d*.42])
          cube(group,stone,x,.85,z,.28,1.7,.28);
      }else if(p.kind==="boat"){
        // Clearly readable hull, gunwale and wheelhouse, authored at dockside.
        const hull=new THREE.MeshStandardMaterial({color:0x335872,roughness:.67});
        const boat=new THREE.Mesh(new THREE.CylinderGeometry(Math.min(d*.46,w*.26),Math.min(d*.36,w*.18),1.7,8),hull);
        boat.scale.set(w/Math.max(4,d),1,1);boat.rotation.z=Math.PI/2;
        boat.position.y=1.3;boat.castShadow=true;group.add(boat);
        cube(group,stone,0,1.95,0,w*.72,.35,d*.9);
        cube(group,masonry,-w*.13,3.3,0,w*.34,2.3,d*.58);
        cube(group,glass,-w*.13,3.6,d*.3,w*.24,.8,.12);
        cube(group,trim,w*.4,1.95,0,.2,2.6,.2);
      }else if(p.kind==="shop"){
        // Solid shop exteriors deliberately sit beside open streets/plazas.
        // Windows, illuminated signage and an entry graphic give recognisable
        // facades; no false doorway claims to be an enterable interior.
        cube(group,masonry,0,h/2,0,w,h,d);
        const windowCount=Math.max(2,Math.min(6,Math.round(w/3)));
        for(let i=0;i<windowCount;i++){
          const wx=-w/2+(i+.5)*w/windowCount;
          cube(group,glass,wx,h*.58,d/2+.07,w/windowCount*.64,h*.23,.14);
          cube(group,trim,wx,h*.73,d/2+.09,w/windowCount*.75,.14,.2);
        }
        cube(group,asphalt,-w*.22,h*.25,d/2+.09,w*.19,h*.47,.16);
        cube(group,trim,0,h*.84,d/2+.20,w*.86,h*.17,.24);
        if(p.text){
          const canvas=document.createElement("canvas");
          canvas.width=512;canvas.height=96;
          const ctx=canvas.getContext("2d");
          if(ctx){
            ctx.fillStyle="#202439";ctx.fillRect(0,0,512,96);
            ctx.fillStyle="#fff0c1";ctx.font="bold 44px sans-serif";
            ctx.textAlign="center";ctx.textBaseline="middle";
            ctx.fillText(p.text.slice(0,20),256,48,490);
            const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
            const sign=new THREE.Mesh(new THREE.PlaneGeometry(w*.83,h*.17),
              new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
            sign.position.set(0,h*.84,d/2+.35);group.add(sign);
          }
        }
      }else if(p.kind==="ruin"||p.kind==="temple"){
        if(biome==="jungle"){
          buildDetailedJungleTempleOrRuin(group,p.kind,w,d,h,p.x,p.z,p.color);
        }else{
          // Roofless broken masonry frame: open approach and sight through the
          // centre, with collision approximated by the JSON prop footprint.
          const col=Math.max(1.2,w*.14);
          for(const x of [-w*.35,w*.35])for(const z of [-d*.35,d*.35])
            cube(group,stone,x,h*.37,z,col,h*.74,col);
          cube(group,masonry,0,h*.8,0,w,.65,d*.16);
        }
      }else if(p.kind==="container"){
        // Painted steel body over a corrugated-metal surface: corner posts, top
        // and bottom rails, two door leaves with lock bars and handles, pressed
        // side rails, fork pockets and rust runs below the top rail. Every
        // part is slightly proud of or inside the body, and the physics proxy
        // is no longer drawn, so no two faces share a plane (the old flicker).
        const hex=p.color?Number.parseInt(p.color.slice(1),16):0xb74137;
        const paint=this.propSurface("container:"+hex.toString(16),hex,{pattern:"metal",tileSize:2.4,roughness:.72});
        const steel=new THREE.MeshStandardMaterial({color:0x4b5057,roughness:.55,metalness:.5});
        const rust=new THREE.MeshStandardMaterial({color:0x6b3a22,roughness:.95});
        const body=new THREE.Group();group.add(body);
        cube(body,paint,0,h/2,0,w-.12,h-.12,d-.12);
        for(const sx of [-1,1])for(const sz of [-1,1])cube(body,steel,sx*(w/2-.12),h/2,sz*(d/2-.12),.26,h,.26);
        for(const y of [.09,h-.09])for(const sz of [-1,1])cube(body,steel,0,y,sz*(d/2-.06),w,.18,.14);
        for(const y of [.09,h-.09])for(const sx of [-1,1])cube(body,steel,sx*(w/2-.06),y,0,.14,.18,d);
        // Door end (local +x): leaves, hinge rods and four locking bars.
        const doorX=w/2-.02;
        for(const sz of [-1,1]){
          cube(body,paint,doorX,h/2,sz*(d/4-.02),.06,h-.36,d/2-.12);
          cube(body,steel,doorX+.03,h/2,sz*(d/2-.1),.05,h-.3,.07);
          for(const bz of [-d*.3,-d*.11,d*.11,d*.3]){
            cube(body,steel,doorX+.05,h/2,bz,.06,h-.5,.06);
            cube(body,steel,doorX+.07,h*.42,bz,.1,.06,.3);
          }
        }
        for(const sz of [-1,1])for(const y of [h*.3,h*.7])cube(body,paint,0,y,sz*(d/2-.03),w-.5,.1,.04);
        for(const sz of [-1,1])cube(body,rust,sz*w*.18,.17,d/2-.1,.9,.26,.1);
        for(let i=0;i<3;i++)cube(body,rust,-w*.3+i*w*.3,h*.78,d/2-.02,.12+i*.04,h*.36,.02);
        if(p.tilt)body.rotation.z=p.tilt;
        // ~38 parts per container would be ~2,200 draw calls across the
        // Breakwater yard; merge by material inside the (possibly tilted) body.
        batchStaticPropMeshes(body);
      }else if(p.kind==="ladder"){
        // Rungs match the climbable collision treads (propColliders) exactly in
        // count and height; the rails and safety hoops are visual only. Stand-off
        // brackets reach back to the host the ladder rests on (local -z).
        const metal=new THREE.MeshStandardMaterial({color:0x78828b,metalness:.68,roughness:.45});
        const width=p.w??1.2,rail=width*.42,count=Math.ceil(h/.42),rise=h/count,base=p.y??0;
        cube(group,metal,-rail,base+h/2,0,.09,h,.09);cube(group,metal,rail,base+h/2,0,.09,h,.09);
        for(let i=0;i<count;i++)cube(group,trim,0,base+(i+1)*rise-.07,0,width*.92,.12,.14);
        for(let y=base+.9;y<base+h-.6;y+=2.6)for(const sx of [-1,1])cube(group,metal,sx*rail,y,-.2,.08,.08,.34);
        for(let y=base+3;y<base+h-1;y+=3){const hoop=new THREE.Mesh(new THREE.TorusGeometry(width*.78,.045,6,16),metal);hoop.position.y=y;hoop.rotation.x=Math.PI/2;group.add(hoop);}
      }else if(p.kind==="crane"){
        // Lattice tower crane matching its shared collision: 13m mast, slew
        // platform with cab and machinery house, counter-jib with counterweight,
        // lattice boom with a hoist rope and hook block. The authored lookout
        // deck and mast landing sit on the boom; the ladder rests on the mast.
        const yellow=new THREE.MeshStandardMaterial({color:0xd7a21f,roughness:.6,metalness:.3});
        const steel=new THREE.MeshStandardMaterial({color:0x5a6066,roughness:.5,metalness:.6});
        const concrete=new THREE.MeshStandardMaterial({color:0x8b8a84,roughness:.95});
        const mastH=h*2.6,boomHigh=h*2.55+.33,boomLow=h*2.55-.33;
        const bar=(mat:THREE.Material,x1:number,y1:number,z1:number,x2:number,y2:number,z2:number,t=.1)=>{
          const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2),dir=b.clone().sub(a),len=dir.length();
          const m=new THREE.Mesh(new THREE.BoxGeometry(t,len,t),mat);
          m.position.copy(a).add(b).multiplyScalar(.5);
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());group.add(m);return m;
        };
        const half=.62;
        for(const sx of [-1,1])for(const sz of [-1,1])bar(steel,sx*half,0,sz*half,sx*half,mastH,sz*half,.16);
        for(let level=0;level<=5;level++){
          const y=level*mastH/5;
          for(const sz of [-1,1])bar(yellow,-half,y,sz*half,half,y,sz*half,.09);
          for(const sx of [-1,1])bar(yellow,sx,y,-half,sx,y,half,.09);
          if(level<5){
            const yn=(level+1)*mastH/5;
            for(const sz of [-1,1]){bar(yellow,-half,y,sz*half,half,yn,sz*half,.07);bar(yellow,half,y,sz*half,-half,yn,sz*half,.07);}
            for(const sx of [-1,1]){bar(yellow,sx,y,-half,sx,yn,half,.07);bar(yellow,sx,y,half,sx,yn,-half,.07);}
          }
        }
        // Base plinth, slew ring, cab and machinery house.
        cube(group,concrete,0,.25,0,2.4,.5,2.4);
        cube(group,steel,0,mastH+.12,0,1.9,.24,1.9);
        cube(group,yellow,1.35,mastH-1.05,-1.6,1.9,1.9,1.6);
        cube(group,glass,1.35,mastH-.85,-2.42,1.5,.9,.08);
        cube(group,glass,2.33,mastH-.85,-1.6,.08,.9,1.3);
        cube(group,yellow,-3.1,mastH+.95,0,2.6,1.6,1.9);
        cube(group,concrete,-8.4,boomLow-.55,0,1.5,2.1,2.4);
        // Boom and counter-jib: bottom chords, top chord, diagonals, walk plate.
        const boomStart=-w*.325,boomEnd=w*.625;
        for(const sz of [-1,1])bar(yellow,boomStart,boomLow,sz*.36,boomEnd,boomLow,sz*.36,.11);
        bar(yellow,boomStart,boomHigh,0,boomEnd,boomHigh,0,.11);
        for(const s of [-1,1])bar(yellow,boomStart,boomLow,s*.36,boomStart,boomHigh,0,.08);
        for(let x=boomStart;x<boomEnd-.2;x+=1.6){
          bar(yellow,x,boomLow,.36,Math.min(x+1.6,boomEnd),boomHigh,0,.07);
          bar(yellow,x,boomLow,-.36,Math.min(x+1.6,boomEnd),boomHigh,0,.07);
          bar(steel,x,boomLow,-.36,x,boomLow,.36,.06);
        }
        // Walk plate: its top face is the boom's collision top.
        cube(group,steel,(boomStart+boomEnd)/2,boomHigh-.03,0,boomEnd-boomStart,.06,.72);
        // Hoist rope and hook block share the thin collision column.
        const ropeX=w*.55;
        cube(group,steel,ropeX,(boomLow+h*1.05)/2,0,.06,boomLow-h*1.05,.06);
        cube(group,yellow,ropeX,h*1.05-.35,0,.5,.7,.42);
        const hook=new THREE.Mesh(new THREE.TorusGeometry(.2,.06,6,12,Math.PI*1.4),steel);
        hook.position.set(ropeX,h*1.05-.85,0);group.add(hook);
        // Tower top (A-frame) and pendant ropes.
        cube(group,yellow,0,mastH+1.5,0,.2,3.0,.2);
        bar(steel,0,mastH+3,0,boomEnd-1,boomHigh,0,.05);
        bar(steel,0,mastH+3,0,boomStart+1,boomHigh,0,.05);
      }else if(p.kind==="antenna"){
        cube(group,stone,0,h/2,0,.35,h,.35);
        cube(group,trim,0,h*.75,0,5,.22,.22);
      }else if(p.kind==="terminal"){
        buildDetailedTerminal(group,Math.min(2,w),Math.min(1.4,d),Math.min(2.3,p.h??2.2),biome,p.color,p.x);
      }else if(p.kind==="sarcophagus"){
        // Distinct low dungeon furnishings. The rectangular stone body is
        // collision-matched by propColliders; raised lid stays within its volume.
        cube(group,stone,0,h*.39,0,w,h*.78,d);
        cube(group,trim,0,h*.83,0,w,h*.22,d);
        cube(group,masonry,0,h*.95,0,w*.7,h*.08,d*.73);
        for(const z of [-d*.31,d*.31]){
          cube(group,trim,-w*.30,h*.91,z,w*.12,.035,d*.15);
          cube(group,trim,w*.30,h*.91,z,w*.12,.035,d*.15);
        }
      }else if(p.kind==="lamp" && (biome==="volcanic_castle" || biome==="jungle")){
        const height = p.h ?? 3;
        cube(group, masonry, 0, height * 0.38, 0, .26, height * .76, .26);
        if(biome==="jungle")cube(group, moss, 0, .14, 0, .42, .22, .42);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.46, .20, .32, 8), trim);
        bowl.position.y = height * .76;
        group.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(.29, .73, 7),
          new THREE.MeshBasicMaterial({ color: p.color ?? "#ff943f" }));
        flame.position.set(.04, bowl.position.y + .43, 0);
        flame.rotation.z = -.18;
        group.add(flame);
        const light = new THREE.PointLight(p.color ?? "#ff943f", biome==="jungle"?3.2:22, biome==="jungle"?15:11);
        light.position.y = flame.position.y + .15;
        group.add(light);
      }else if(p.kind==="lamp" && (biome==="orbital" || biome==="factory_interior")){
        const postH=p.h??6.4;
        const {lightOffset,lightHex}=buildDetailedLamp(group,postH,biome,p.color,p.x);
        const illuminate = biome==="orbital"
          ? (++orbitalLampIndex%2===1)
          : (++factoryLampIndex%2===1);
        if(illuminate){
          const pl=new THREE.PointLight(lightHex,biome==="orbital"?1.1:.78,biome==="orbital"?22:18);
          pl.position.set(...lightOffset);group.add(pl);
        }
      }else if(p.kind==="lamp"){
        const postH=p.h??6.4;
        cube(group,masonry,0,postH/2,0,.19,postH,.19);
        cube(group,trim,.53,postH-.16,0,1.22,.17,.30);
        const glow=new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),
          new THREE.MeshBasicMaterial({color:p.color??"#ffd39c"}));
        glow.position.set(1.04,postH-.30,0);group.add(glow);
        // Long streets can have many posts; cap costly dynamic point lights
        // while keeping every lamp's glowing head visible.
        const illuminate = this.map.id==="floodgate"
          ?(++floodgateLampIndex%3===0)
          : ((this.map.biome!=="city"&&this.map.biome!=="city_day") ||
          (Math.abs(Math.round(p.x*7+p.z*11))%11)===0);
        if(illuminate){
          const pl=new THREE.PointLight(this.map.id==="floodgate"?(p.color??"#ffd39c"):0xffce90,
            this.map.id==="floodgate"?1.25:.52,this.map.id==="floodgate"?28:12);
          pl.position.set(.95,postH-.32,0);group.add(pl);
        }
      }else if(p.kind==="dynamite"){
        // A low-profile site marker: timber crate with bundled red dynamite.
        const crateWood=new THREE.MeshStandardMaterial({color:0x805635,roughness:.92});
        cube(group,crateWood,0,.42,0,1.35,.84,1.05);
        cube(group,trim,0,.88,0,1.42,.12,1.12);
        const stickMat=new THREE.MeshStandardMaterial({color:0x9b3028,roughness:.72});
        const capMat=new THREE.MeshStandardMaterial({color:0xd8c6a0,roughness:.8});
        for(const offset of [-.42,0,.42]){
          const stick=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.95,8),stickMat);
          stick.rotation.z=Math.PI/2;stick.position.set(offset,1.12,0);group.add(stick);
          for(const end of [-1,1]){
            const cap=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.07,8),capMat);
            cap.rotation.z=Math.PI/2;cap.position.set(offset+end*.49,1.12,0);group.add(cap);
          }
        }
      }else if(p.kind==="sign"){
        cube(group,masonry,0,2.15,0,.3,4.3,.3);
        cube(group,trim,0,4.35,0,w,1.4,.35);
        if(p.text){
          const canvas=document.createElement("canvas");
          canvas.width=512;canvas.height=96;
          const ctx=canvas.getContext("2d");
          if(ctx){
            ctx.clearRect(0,0,512,96);
            ctx.fillStyle="#ffffff";ctx.font="bold 38px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
            ctx.fillText(p.text.slice(0,22),256,48,480);
            const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
            const board=new THREE.Mesh(new THREE.PlaneGeometry(w*.92,1.15),
              new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
            board.position.set(0,4.35,.22);group.add(board);
          }
        }
      }
      if(group.children.length){
        // Reduce hundreds of separate façade draw calls; nested destructible
        // interior furniture stays independent and collision is unchanged.
        if(p.kind==="building"||isCastlePropKind(p.kind)||
           STATIC_BATCHED_PROP_KINDS.has(p.kind))batchStaticPropMeshes(group);
        if(isCastlePropKind(p.kind)||p.kind==="bench"||p.kind==="building"||p.kind==="cargo_pallet"){
          // Detailed props may render many meshes for one ballistic cover part., slate and furniture models on top of
          // shared physics boxes. Hide BOTH when the authoritative cover ID breaks.
          group.traverse(node=>{
            const id=node.userData.ballisticId;
            if(typeof id!=="string"||!this.ballisticOriginals.has(id))return;
            const nodes=this.ballisticDetailMeshes.get(id)??[];
            nodes.push(node);this.ballisticDetailMeshes.set(id,nodes);
          });
        }
        scene.add(group);
      }
    }
  }

  /** Geometry is local to this engine instance and cleaned up on dispose. */
  private buildEnvironment() {
    for (const o of this.map.environment ?? []) {
      const g = new THREE.Group();
      g.position.set(...o.pos);
      g.userData.environmentType = o.type;
      if (o.type === "lava") {
        g.add(buildLavaSurface(o, this.lavaTime));
      } else if (o.type === "fire") {
        const floor = new THREE.Mesh(
          new THREE.CylinderGeometry(o.size[0], o.size[0], 0.06, 28),
          new THREE.MeshBasicMaterial({ color: 0xb6300c, transparent: true, opacity: 0.5, depthWrite: false })
        );
        floor.position.y = 0.03;
        g.add(floor);
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2;
          const flame = new THREE.Mesh(
            new THREE.ConeGeometry(0.32 + (i % 3) * 0.08, 1.1 + (i % 2) * 0.5, 5),
            new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb326 : 0xff5416, transparent: true, opacity: 0.83, depthWrite: false })
          );
          flame.position.set(Math.sin(a) * o.size[0] * 0.58, 0.65, Math.cos(a) * o.size[2] * 0.58);
          flame.userData.flame = true;
          flame.userData.seed = i;
          g.add(flame);
        }
        const light = new THREE.PointLight(0xff5d1a, 2.2, 9);
        light.position.y = 1.3;
        g.add(light);
      } else if (o.type === "spikes" && o.visual === "steam") {
        buildSteamVent(g,o);
      } else if (o.type === "spikes") {
        const base = new THREE.Mesh(new THREE.BoxGeometry(o.size[0] * 2, 0.12, o.size[2] * 2),
          new THREE.MeshStandardMaterial({ color: 0x361318, roughness: 0.6, metalness: 0.6 }));
        g.add(base);
        for (let x = -1.5; x <= 1.5; x++) for (let z = -1.5; z <= 1.5; z++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.65, 4),
            new THREE.MeshStandardMaterial({ color: 0xc9d0d7, metalness: 0.85, roughness: 0.3 }));
          spike.position.set(x * o.size[0] / 2, 0.34, z * o.size[2] / 2);
          g.add(spike);
        }
      } else if (o.type === "jump_pad") {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(o.size[0], o.size[0], 0.18, 32),
          new THREE.MeshStandardMaterial({ color: 0x126577, emissive: 0x08beea, emissiveIntensity: 0.7, metalness: 0.3 }));
        disc.position.y = 0.05;
        g.add(disc);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(o.size[0] * 0.78, 0.10, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0x5beaff }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.17;
        g.add(ring);
      } else if (o.type === "moving_platform") {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(o.size[0] * 2, o.size[1] * 2, o.size[2] * 2),
          new THREE.MeshStandardMaterial({ color: 0x256d83, metalness: 0.6, roughness: 0.35, emissive: 0x0a4b60, emissiveIntensity: 0.25 }));
        slab.castShadow = true; slab.receiveShadow = true;
        g.add(slab);
      } else if (o.type === "destructible_wall") {
        const isDamCore=o.id===FLOODGATE_CORE_ID;
        const isDamPanel=floodgateDamageTarget(o.id)===FLOODGATE_CORE_ID;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(o.size[0] * 2, o.size[1] * 2, o.size[2] * 2),
          new THREE.MeshStandardMaterial({ color: isDamCore?0xf4b754:isDamPanel?0xc18248:0xa27b65, roughness: 0.88,
            emissive:isDamCore?0x6f2e08:0x000000, emissiveIntensity:isDamCore ? 0.55 : 0 }));
        wall.castShadow = true; wall.receiveShadow = true;
        g.add(wall);
        // Steel rim helps distinguish destructible cover from permanent concrete.
        const rim = new THREE.Mesh(new THREE.BoxGeometry(o.size[0] * 2 + 0.12, 0.12, o.size[2] * 2 + 0.12),
          new THREE.MeshStandardMaterial({ color: 0xf28d52, emissive: 0x7d3010, emissiveIntensity: 0.25 }));
        rim.position.y = o.size[1] - 0.07;
        g.add(rim);
        if(isDamPanel){
          // All five orange panels share one structural hit pool, so every
          // visible section invites fire instead of pretending to be invulnerable.
          const stripeMat=new THREE.MeshBasicMaterial({color:0xf7d16d});
          for(const stripeX of [-o.size[0]*.60,0,o.size[0]*.60]){
            const stripe=new THREE.Mesh(new THREE.BoxGeometry(.34,Math.min(3.4,o.size[1]*1.25),.08),stripeMat);
            stripe.position.set(stripeX,0,o.size[2]+.075);
            g.add(stripe);
          }
        }
        if(isDamPanel)buildFloodgateDamCracks(g,o.size[0],o.size[1],o.size[2]+.19,
          (o.pos[0]+150)*.13);
        if(isDamCore){
          // A bright physical target rather than another in-world text sign.
          const plate=new THREE.Mesh(new THREE.TorusGeometry(2.5,.21,8,32),
            new THREE.MeshBasicMaterial({color:0xffbd57}));
          plate.position.set(0,0,o.size[2]+.09);g.add(plate);
          const hub=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,.3,16),
            new THREE.MeshStandardMaterial({color:0x253943,emissive:0xee871d,emissiveIntensity:.7}));
          hub.rotation.x=Math.PI/2;hub.position.set(0,0,o.size[2]+.2);g.add(hub);
        }
      }
      this.scene.add(g);
      this.environmentMeshes.set(o.id, g);
    }
  }

  /** Update platform physics, trap animation and world visuals from shared time. */
  private updateEnvironment(dt: number): void {
    const previous = this.environmentTime;
    this.environmentTime += dt;
    this.lavaTime.value = this.environmentTime;
    // The distant spillway and the playable steam grates share the exact same
    // authoritative active window. Decorative water no longer suggests damage
    // while the grates are safe.
    if(this.map.id==="floodgate"&&this.floodgateBackdrop){
      const age=this.floodgateBreachAt===null?null:this.environmentTime-this.floodgateBreachAt;
      updateFloodgateBreachVisual(this.floodgateBackdrop,age);
      if(setFloodgateFreightStage(this.map,age)) {
        // Re-plan only when a pillar falls or its new bridge becomes solid.
        for(const bot of this.combatants.values())if(bot.isBot&&bot.ai){
          bot.ai.routeWaypoint=null;bot.ai.nextRouteAt=0;
        }
      }
      if(this.floodgateFreight)updateFloodgateFreight(this.floodgateFreight,age);
      const vent=(this.map.environment??[]).find(o=>o.type==="spikes"&&o.visual==="steam");
      if(vent&&vent.type==="spikes")
        setFloodgatePurgeVisual(this.floodgateBackdrop,age===null&&periodicHazardPhase(vent,this.environmentTime)==="active");
    }
    if(this.map.id==="whiteout_depot" && this.scene.fog instanceof THREE.Fog){
      const strength=whiteoutIntensity(this.environmentTime)*whiteoutExposure(this.pos.x,this.pos.z);
      const nvg=this.aiming&&this.adsProgress>.5&&this.sightDef.overlay==="nvg";
      // NVG helps in snow, but never extends sight as far as thermal heat signatures.
      this.scene.fog.near=THREE.MathUtils.lerp(this.lighting.fogNear,nvg?16:9,strength);
      this.scene.fog.far=THREE.MathUtils.lerp(this.lighting.fogFar,nvg?82:42,strength);
      if(this.scene.background instanceof THREE.Color)
        this.scene.background.set(this.lighting.skyColor).lerp(new THREE.Color(this.timeOfDay==="night"?"#2c3e55":"#e2edf4"),strength*.48);
      if(this.whiteoutSnow)updateWhiteoutSnow(this.whiteoutSnow,strength,this.environmentTime,this.pos.x,this.pos.y+2,this.pos.z);
    }
    const objects = this.map.environment ?? [];
    if (!this.opts.online && objects.some(o => o.type === "lava")) {
      const now = performance.now();
      for (const bot of this.combatants.values()) {
        if (bot.isBot && bot.alive && lavaAt(objects, bot.pos)) this.eliminateBotByEnvironment(bot, LAVA_DEATH_SOURCE, now);
      }
    }
    for (const o of objects) {
      const g = this.environmentMeshes.get(o.id);
      if (!g) continue;
      if (o.type === "moving_platform") {
        const oldPos = environmentPosition(o, previous);
        const newPos = environmentPosition(o, this.environmentTime);
        const top = oldPos[1] + o.size[1];
        const onPlatform = (p: Vec3) =>
          Math.abs(p[1] - top) < 0.28 && Math.abs(p[0] - oldPos[0]) <= o.size[0] && Math.abs(p[2] - oldPos[2]) <= o.size[2];
        if (this.alive && this.onGround && onPlatform([this.pos.x, this.pos.y, this.pos.z])) {
          this.pos.add(new THREE.Vector3(newPos[0] - oldPos[0], newPos[1] - oldPos[1], newPos[2] - oldPos[2]));
        }
        if (!this.opts.online) for (const c of this.combatants.values()) {
          if (c.alive && onPlatform(c.pos)) c.pos = [c.pos[0] + newPos[0] - oldPos[0], c.pos[1] + newPos[1] - oldPos[1], c.pos[2] + newPos[2] - oldPos[2]];
        }
        moveEnvironmentCover(this.map, o, this.environmentTime);
        g.position.set(...newPos);
      } else if (o.type === "spikes" && o.visual === "steam") {
        g.visible=this.floodgateBreachAt===null;
        if(g.visible)updateSteamVent(g,o,this.environmentTime);
      } else if (o.type === "spikes") {
        const phase=periodicHazardPhase(o,this.environmentTime),active=phase==="active";
        // The dark base remains visible during the inactive/telegraph phase.
        g.children.forEach((child, i) => { child.visible = i === 0 || active; });
        if((o.warningFor??0)>0){
          const base=g.children[0];
          if(base instanceof THREE.Mesh&&base.material instanceof THREE.MeshStandardMaterial){
            base.material.emissive.setHex(phase==="warning"?(Math.sin(this.environmentTime*12)>0?0xffa22b:0x603010):0);
            base.material.emissiveIntensity=.8;
          }
        }
      } else if (o.type === "fire") {
        g.children.forEach(c => {
          if (c.userData.flame) {
            const seed = c.userData.seed as number;
            c.scale.y = 0.75 + Math.sin(this.environmentTime * 11 + seed * 2.3) * 0.25;
            c.position.y = 0.55 + Math.sin(this.environmentTime * 8 + seed) * 0.13;
          } else if (c instanceof THREE.PointLight) {
            c.intensity = 1.8 + Math.sin(this.environmentTime * 9) * 0.45;
          }
        });
      } else if (o.type === "jump_pad") {
        const glow = g.children[1];
        if (glow) glow.rotation.z = this.environmentTime * 0.65;
      }
    }
  }

  private damageEnvironmentWall(id: string, damage: number): void {
    id=floodgateDamageTarget(id);
    const original = (this.map.environment ?? []).find(o => o.id === id);
    if (!original || original.type !== "destructible_wall") return;
    const hp = this.environmentWalls.get(id) ?? original.hp;
    if (hp <= 0) return;
    this.setEnvironmentWallHP(id, Math.max(0, hp - damage));
    if(!this.opts.online)this.hitMarkerAt=performance.now();
  }

  private setEnvironmentWallHP(id: string, hp: number): void {
    const o = (this.map.environment ?? []).find(o => o.id === id);
    if (!o || o.type !== "destructible_wall") return;
    const old = this.environmentWalls.get(id) ?? o.hp;
    this.environmentWalls.set(id, hp);
    const mesh = this.environmentMeshes.get(id);
    if(mesh&&floodgateDamageTarget(id)===FLOODGATE_CORE_ID)
      updateFloodgateDamCracks(mesh,hp,o.hp);
    if (mesh) {
      mesh.visible = hp > 0;
      const wall = mesh.children[0];
      if (wall instanceof THREE.Mesh && wall.material instanceof THREE.MeshStandardMaterial) {
        const t = Math.max(0, Math.min(1, hp / o.hp));
        if(id===FLOODGATE_CORE_ID)
          wall.material.color.setRGB(.62+t*.28,.27+t*.30,.08+t*.15);
        else if(floodgateDamageTarget(id)===FLOODGATE_CORE_ID)
          wall.material.color.setRGB(.46+.25*t,.24+.16*t,.10+.12*t);
        else wall.material.color.setRGB(0.4 + t * 0.22, 0.25 + t * 0.12, 0.24 + t * 0.12);
      }
    }
    if(id===FLOODGATE_CORE_ID && hp!==old){
      // Offline prediction and online snapshots use the same single HP pool.
      // Update each panel's actual HP, not just its paint material.
      for(const panelId of floodgateBreachTargets(id))
        if(this.environmentWalls.has(panelId))this.setEnvironmentWallHP(panelId,hp);
    }
    if (old > 0 && hp <= 0) {
      if(id===FLOODGATE_CORE_ID&&this.floodgateBreachAt===null){
        this.floodgateBreachAt=this.environmentTime;
        // Pillars stay upright until advancing water reaches them.
        // Wall removal also invalidates bot paths.
        for(const bot of this.combatants.values())if(bot.isBot&&bot.ai){
          bot.ai.routeWaypoint=null;bot.ai.nextRouteAt=0;
        }
      }
      breakEnvironmentWall(this.map, id);
      if(id===FLOODGATE_CORE_ID&&this.floodgateBackdrop)
        setFloodgateBreachVisual(this.floodgateBackdrop,true);
      // One core explosion, not five simultaneous particles for linked panels.
      if(floodgateDamageTarget(id)!==FLOODGATE_CORE_ID||id===FLOODGATE_CORE_ID)
        this.spawnExplosion(new THREE.Vector3(...o.pos));
    }
  }

  /** Offline player + bot hazard damage, and client-predicted jump pad launch. */
  private interactEnvironment(): void {
    if (!this.alive || this.matchEnded) return;
    const now = performance.now();
    const feet: Vec3 = [this.pos.x, this.pos.y, this.pos.z];
    const objects = this.map.environment ?? [];
    if (!this.opts.online && lavaAt(objects, feet)) {
      this.takeDamage(this.health, "Environment", "ffa", false, LAVA_DEATH_SOURCE);
      return;
    }
    const floodAge=this.map.id==="floodgate"&&this.floodgateBreachAt!==null
      ?this.environmentTime-this.floodgateBreachAt:null;
    const flood=floodgateWaterEffect(this.pos.x,this.pos.y,this.pos.z,floodAge,this.map.cover);
    if(!this.opts.online&&flood.surge&&now>=(this.environmentCooldown.get("floodgate-surge")??0)&&
        this.selfSpawnProtectedUntil<=Date.now()){
      this.environmentCooldown.set("floodgate-surge",now+900);
      this.takeDamage(28,"Environment","ffa",false,"env_floodgate_surge");
    }

    for (const o of objects) {
      if (o.type === "jump_pad" && withinEnvironment(o, feet) && this.onGround && now >= (this.environmentCooldown.get(o.id) ?? 0)) {
        this.environmentCooldown.set(o.id, now + 700);
        this.vel.y = o.launch[1];
        this.vel.x += o.launch[0];
        this.vel.z += o.launch[2];
        this.pos.y += 0.12;
        this.onGround = false;
        if (this.activePerkId !== "silent_steps") this.sound.play("footstep", { volume: 0.7 });
      }
      if (this.opts.online || (this.selfSpawnProtectedUntil > Date.now())) continue;
      if (o.type !== "fire" && o.type !== "spikes") continue;
      if (o.type === "spikes" && ((o.visual==="steam"&&floodAge!==null) ||
          !spikesActive(o, this.environmentTime))) continue;
      if (!withinEnvironment(o, feet)) continue;
      const interval = o.type === "fire" ? 250 : 900;
      if (now < (this.environmentCooldown.get(o.id) ?? 0)) continue;
      this.environmentCooldown.set(o.id, now + interval);
      this.takeDamage(o.type === "fire" ? o.dps * interval / 1000 : o.damage, "Environment", "ffa", false, o.type);
    }
    if (this.opts.online) return;
    // Bots receive environmental damage independently of player weapon scoring.
    for (const c of this.combatants.values()) {
      if (!c.isBot || !c.alive || c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now()) continue;
      const botFlood=floodgateWaterEffect(c.pos[0],c.pos[1],c.pos[2],floodAge,this.map.cover);
      if(botFlood.surge){
        const key=c.id+"|floodgate-surge";
        if(now>=(this.environmentCooldown.get(key)??0)){
          this.environmentCooldown.set(key,now+900);
          const healthResult=resolveHealthDamage(c.health,28,c.alive);
          c.health=healthResult.health;
          if(healthResult.killed){
            this.eliminateBotByEnvironment(c, "env_floodgate_surge", now);
            continue;
          }
        }
      }
      for (const o of objects) {
        if (o.type === "jump_pad" && c.ai && c.ai.envJumpVelocityY === undefined && withinEnvironment(o, c.pos)) {
          const key = `${c.id}|${o.id}|jump`;
          if (now >= (this.environmentCooldown.get(key) ?? 0)) {
            this.environmentCooldown.set(key, now + 900);
            c.ai.envJumpVelocityY = o.launch[1];
            c.ai.envLaunchX = o.launch[0];
            c.ai.envLaunchZ = o.launch[2];
            c.pos[1] += 0.12;
          }
        }
        if (o.type !== "fire" && o.type !== "spikes") continue;
        if (o.type === "spikes" && ((o.visual==="steam"&&floodAge!==null) ||
          !spikesActive(o, this.environmentTime))) continue;
        if (!withinEnvironment(o, c.pos)) continue;
        const key = `${c.id}|${o.id}`;
        const interval = o.type === "fire" ? 250 : 900;
        if (now < (this.environmentCooldown.get(key) ?? 0)) continue;
        this.environmentCooldown.set(key, now + interval);
        const hazardDamage=o.type === "fire" ? o.dps * interval / 1000 : o.damage;
        const healthResult=resolveHealthDamage(c.health,hazardDamage,c.alive);
        c.health=healthResult.health;
        if (healthResult.killed) {
          this.eliminateBotByEnvironment(c, o.type, now);
          break;
        }
      }
    }
  }

  private eliminateBotByEnvironment(bot: Combatant, weapon: string, now: number): void {
    bot.alive = false; bot.health = 0; bot.deaths++;

    this.dropOfflineFrontierLoadout(bot);
    if (this.opts.mode === "ctf") this.dropOfflineCtfCarrier(bot.id, [...bot.pos]);
    bot.deathAnimAt = now; bot.deathAnimDur = 900;
    const entry: KillFeedEntry = { killer: "Environment", victim: bot.name, weapon,
      headshot: false, killerTeam: "ffa", victimTeam: bot.team };
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 6) this.killFeed.pop();
    this.opts.onKillFeed(entry);
    if (this.opts.mode !== "survival") this.scheduleRespawn(bot);
  }

  /** Animated camo: scrolling procedural starfield or bioluminescent sludge.
   * No remote textures or assets; the same material moves across the actual
   * receiver and barrel meshes instead of just a static menu swatch.
   */
  private createPrestigeTexture(kind: "cosmic" | "toxic"): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 192; canvas.height = 192;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createLinearGradient(0, 0, 192, 192);
    if (kind === "cosmic") {
      gradient.addColorStop(0, "#020716");
      gradient.addColorStop(.4, "#392768");
      gradient.addColorStop(.7, "#070b24");
      gradient.addColorStop(1, "#102b58");
    } else {
      gradient.addColorStop(0, "#051609");
      gradient.addColorStop(.45, "#174f16");
      gradient.addColorStop(.75, "#9fbf20");
      gradient.addColorStop(1, "#112409");
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 192, 192);
    // Repeatable pseudo-random coordinates so the camo doesn't flicker on swap.
    let seed = kind === "cosmic" ? 31337 : 871;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < (kind === "cosmic" ? 175 : 100); i++) {
      const x = random() * 192, y = random() * 192;
      const radius = kind === "cosmic" ? .25 + random() * 1.5 : 1 + random() * 7;
      if (kind === "cosmic") {
        ctx.fillStyle = random() > .75 ? "#a7f3ff" : "#efe4ff";
        ctx.globalAlpha = .35 + random() * .65;
      } else {
        ctx.fillStyle = random() > .6 ? "#baff25" : "#07190b";
        ctx.globalAlpha = .12 + random() * .42;
      }
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.35, 1.35);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Contrasting procedural twill across the complete carbon-fiber finish. */
  private createCarbonTexture(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#111820"; ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) for (let x = 0; x < 256; x += 16) {
      const alt = ((x + y) / 16) % 2 === 0;
      ctx.fillStyle = alt ? "#647788" : "#344554";
      ctx.fillRect(x + 1, y + 1, 13, 13);
      ctx.strokeStyle = alt ? "#8995a3" : "#495968";
      ctx.lineWidth = 2;
      for (let i = 2; i <= 11; i += 4) {
        ctx.beginPath(); ctx.moveTo(x + i, y + 1); ctx.lineTo(x + i + 5, y + 14); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Procedural first-person surface pattern matching each non-default weapon finish's art brief. */
  private createWeaponSkinTexture(skin: { id: string; color: string; emissive?: string }): THREE.CanvasTexture | null {
    if (skin.id === "default") return null;
    if (skin.id === "carbon") return this.createCarbonTexture();
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const base = new THREE.Color(skin.color);
    const bright = base.clone().lerp(new THREE.Color(0xffffff), 0.22);
    const dark = base.clone().multiplyScalar(0.55);
    const accent = skin.emissive ? new THREE.Color(skin.emissive) : bright.clone().lerp(new THREE.Color(0xffffff), 0.35);

    const fillBase = `#${bright.getHexString()}`;
    const fillDark = `#${dark.getHexString()}`;
    const fillAccent = `#${accent.getHexString()}`;

    if (skin.id === "shop_void" || skin.id === "shop_voltage" || skin.id === "shop_royal" || skin.id === "neon") {
      // Glowing geometric circuit traces over dark metallic plates
      ctx.fillStyle = fillDark; ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = fillBase;
      for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
      ctx.strokeStyle = fillAccent; ctx.lineWidth = 2.5;
      const traces: [number, number, number, number, number, number][] = [
        [0, 32, 84, 32, 116, 64], [116, 64, 256, 64, 256, 64],
        [0, 148, 52, 148, 92, 108], [92, 108, 188, 108, 224, 144],
        [44, 0, 44, 92, 76, 124], [172, 0, 172, 68, 204, 100],
        [128, 144, 128, 212, 168, 256], [28, 220, 104, 220, 136, 188],
      ];
      for (const [x0, y0, x1, y1, x2, y2] of traces) {
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.fillStyle = fillAccent;
        ctx.beginPath(); ctx.arc(x1, y1, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (skin.id === "inferno" || skin.id === "shop_emberline") {
      // Forged volcanic charcoal plates with molten glowing ember veins
      ctx.fillStyle = fillDark; ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = fillBase;
      for (let i = 0; i < 18; i++) {
        const px = (i * 53) % 256, py = (i * 89) % 256;
        ctx.fillRect(px - 22, py - 14, 44, 28);
      }
      ctx.strokeStyle = fillAccent; ctx.lineWidth = 3.2;
      const veins: [number, number][][] = [
        [[0, 42], [46, 64], [92, 52], [146, 98], [204, 82], [256, 112]],
        [[0, 168], [58, 142], [118, 178], [176, 152], [228, 198], [256, 184]],
        [[72, 0], [88, 54], [64, 122], [108, 184], [84, 256]],
        [[186, 0], [164, 76], [198, 138], [172, 210], [202, 256]],
      ];
      for (const pts of veins) {
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      }
    } else if (skin.id === "arctic" || skin.id === "shop_frostbite") {
      // Crystalline glacier-shard splinter camo
      ctx.fillStyle = fillBase; ctx.fillRect(0, 0, 256, 256);
      const shards: [number, number, number, number, number, number, string][] = [
        [0, 0, 112, 28, 54, 120, fillDark], [120, 0, 256, 44, 180, 110, fillAccent],
        [40, 96, 168, 72, 124, 196, fillDark], [168, 108, 256, 142, 208, 240, fillDark],
        [0, 160, 94, 186, 36, 256, fillAccent], [96, 196, 212, 188, 146, 256, fillAccent],
      ];
      for (const [x1, y1, x2, y2, x3, y3, col] of shards) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
      }
    } else if (skin.id === "shop_aurora") {
      // Iridescent polar ribbon gradient with soft cyan highlights
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, fillDark);
      grad.addColorStop(0.35, fillBase);
      grad.addColorStop(0.68, fillAccent);
      grad.addColorStop(1, "#6366f1");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 4;
      for (let y = 24; y < 256; y += 44) {
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const wy = y + Math.sin((x / 256) * Math.PI * 2) * 14;
          if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    } else if (skin.id === "gold") {
      // Brushed gilded receiver with warm metallic grain
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, "#b8861b");
      grad.addColorStop(0.5, "#f3c95b");
      grad.addColorStop(1, "#9b6d11");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = "rgba(255,244,196,0.25)"; ctx.lineWidth = 1.5;
      for (let y = 0; y < 256; y += 6) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
    } else {
      // Tactical anodized micro-hex plate for crimson, emerald, dune, cobalt alloy, etc.
      ctx.fillStyle = fillBase; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = fillDark; ctx.lineWidth = 2;
      const step = 32;
      for (let row = 0; row < 10; row++) {
        for (let col = 0; col < 10; col++) {
          const cx = col * step + (row % 2 ? step / 2 : 0);
          const cy = row * (step * 0.86);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i + Math.PI / 6;
            const hx = cx + Math.cos(a) * 14, hy = cy + Math.sin(a) * 14;
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath(); ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildViewmodel() {
    // Direct rebuilds supersede pending visual handoffs.
    this.swapViewmodelPending = false;
    this.viewmodelWeaponId = this.weaponId;
    this.viewmodelAkimbo=this.isAkimboActive();
    this.akimboLeftFlash=null;this.akimboLeftLight=null;
    // Physical presentation: full-size firearms use the same nominal model
    // dimensions as the 1.8m third-person operatives, instead of rendering
    // them 67% larger than their world-model counterparts. Compact weapons
    // keep their familiar viewmodel proportions. No gameplay state changes.
    this.vmScale = firstPersonPresentationScale(
      this.weaponId, weaponById(this.weaponId).category,
    );
    if(this.riotShieldModel){this.disposeRiotModel(this.riotShieldModel);this.riotShieldModel=null;}
    if(this.weaponId===RIOT_SHIELD_ID){this.riotShieldModel=createRiotShieldModel(true);this.camera.add(this.riotShieldModel);}
    // ---- CRITICAL: tear down the previous viewmodel before building a new one ----
    // Old parts are parented directly to `this.camera` and never removed — without
    // this cleanup, every weapon swap stacks another full set of meshes on the
    // camera. After 10+ swaps the per-frame matrix updates balloon and the game
    // freezes. We remove each old part from the camera, dispose its geometry +
    // material, then clear the vmParts list.
    for (const p of this.vmParts) {
      this.camera.remove(p.obj);
      p.obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          const m = child.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m?.dispose();
        }
      });
    }
    this.vmParts = [];
    this.laserEmitter = null;
    this.akimboLeftLaserEmitter = null;
    this.prestigeTexture?.dispose();
    this.prestigeTexture = null;
    this.sightMesh = null;
    // The support-hand rig has a separate animation track but shares the
    // camera's local coordinate system and lifetime with the weapon model.
    this.clearFirstPersonRig();

    const selectedWonderFinish=this.currentSlot==="wonder"?wonderFinishById(this.wonderSkinId):undefined;
    const skin = weaponSkinById(this.weaponId==="wonder_turret"?"default":this.getCurrentSkinId());
    // Viewmodel uses MeshBasicMaterial (unlit, always full-bright) so the weapon is
    // guaranteed visible against any background — MeshStandardMaterial rendered too
    // dark without an environment map. We fake shading by using a lighter main colour
    // and darker accent parts.
    const baseCol = new THREE.Color(skin.color);
    // Lighten the base colour just enough to read cleanly against dark/bright map backdrops
    // without washing out unlocked weapon finishes.
    let lightCol = this.weaponId===ORBITAL_REAPER_ID?new THREE.Color(0xb578ff):baseCol.clone().lerp(new THREE.Color(0xaab4c0), skin.id === "default" ? 0.55 : skin.id === "gold" ? 0.14 : 0.28);
    // ---- Per-weapon body tint (Issue 7 + Issue c round 2) ----
    // Each weapon gets a VIBRANT unique hue so the player can tell at a glance
    // which weapon they're holding, even within the same category. Previously the
    // tints were too subtle (55% lerp toward grey washed them out). Now the tints
    // are applied with only 35% grey-lerp so the weapon's signature colour is
    // clearly visible. Default skins use the weapon's signature tint; unlocked
    // skins override this with the skin's color.
    const isDefaultSkin = skin.id === "default";
    const fullLegendaryFinish = coatsAllWeaponParts(skin) || skin.id === "carbon";
    if (isDefaultSkin) {
      const weaponTints: Record<string, number> = {
        rifle_electron: 0x097b99, // exposed cyan reactor
        crossbow_reclaimer: 0x344b2d, // muted green composite
        pistol_arc: 0x563582, // violet arc capacitor
        rifle_ar: 0x2b3a5a,       // steel blue
        rifle_dm: 0x4a2a1a,       // warm brown (battle rifle)
        rifle_burst: 0x1a3a4a,    // teal
        rifle_heavy: 0x3a1a1a,    // dark red
        rifle_falcon: 0x4b5842,   // olive-drab marksman chassis
        rifle_hydra: 0x2a4d5c,    // twin-barrel slate-cyan
        smg_kp: 0x1a3a2a,         // dark teal
        smg_vector: 0x2a1a3a,     // dark purple
        smg_compact: 0x2a3a1a,    // olive
        shotgun_br: 0x4a2a1a,     // wood-brown
        shotgun_auto: 0x1a1a1a,   // matte black
        shotgun_combat: 0x1a2a2a, // gunmetal
        pistol_side: 0x2a2a2a,    // dark grey
        pistol_ghost: 0x23303d,   // tactical blue-black
        pistol_magnum: 0x5a3a1a,  // gold-brown (revolver)
        pistol_bastion: 0x3a3531, // heavy satin gunmetal: bronze cylinder and grip details stand out
        pistol_burst: 0x1a2a3a,   // blue-grey
        pistol_machine: 0x3a1a1a, // dark red
        pdw_mamba: 0x2f4b38,      // venom green-slate
        pdw_sentinel: 0x3f4352,   // anodized charcoal-indigo
        dmr_scout: 0x1a3a1a,      // dark green
        dmr_heavy: 0x1a1a2a,      // dark indigo
        dmr_cyclone: 0x2c4a52,    // storm teal
        dmr_whisper: 0x2e2e36,    // matte suppressor charcoal
        lmg_hv: 0x3a2a2a,         // dark warm grey
        lmg_light: 0x1a2a1a,      // military green
        lmg_heavy: 0x4b3528,      // forged bronze-iron
        sniper_lr: 0x0a1a2a,      // dark blue-black
        sniper_scout: 0x1a2a2a,   // grey-blue (lighter than Longshot)
        sniper_heavy: 0x3b2c2a,   // heavy anti-materiel oxide
        launcher_rocket: 0x2a3a1a,// olive green
        launcher_breach: 0x4d4034, // steel brown
        launcher_swarm: 0x364753,  // gunmetal blue
        wonder_corrosion: 0x3b5535, // muted toxic olive, no cyan trim
        wonder_deadlock: 0x603076,
        wonder_hellfire: 0xe54512,
        wonder_singularity: 0x302164,
        wonder_turret: 0x4d565c,
        wonder_stormweaver: 0x2a6a8e, // arc-storm cobalt
        wonder_cluster: 0x8a4522,     // ordnance amber-rust
        wonder_riot_shield: 0x354659, // reinforced tactical steel
        wonder_phasebreaker: 0x1f7688,// railgun plasma cyan
        wonder_chrono: 0x5c4a8a,      // chronometric violet
        wonder_seismic: 0x7c4f2b,     // tectonic bronze
        wonder_phantom: 0x2e3b5c,     // holo-decoy twilight
        wonder_whiteout: 0x7ab4cc,    // cryo-glacier blue
        wonder_ripper: 0x8b2e3b,      // sawblade crimson-steel
        wonder_juggernaut: 0x525b66,  // exo-mech titanium
        wonder_harbinger: 0x3c5268,   // tactical drone slate-blue
      };
      const tint = weaponTints[this.weaponId];
      if (tint !== undefined) {
        // Reduced grey-lerp from 55% → 35% so the weapon's signature colour is
        // clearly visible (not washed out). The tint is the dominant colour now.
        lightCol = new THREE.Color(tint).lerp(new THREE.Color(0xaab4c0), 0.35);
      }
    }
    if(selectedWonderFinish)lightCol=new THREE.Color(selectedWonderFinish.color).lerp(new THREE.Color(0xffffff),.16);
    const darkCol = selectedWonderFinish?new THREE.Color(selectedWonderFinish.color).multiplyScalar(.35):skin.id === "gold" ? new THREE.Color(0x3c2c17) : baseCol.clone().lerp(new THREE.Color(0x000000), 0.35);
    const emissiveCol = skin.emissive ? new THREE.Color(skin.emissive) : null;
    this.weaponMat = new THREE.MeshBasicMaterial({
      color: lightCol,
    }) as unknown as THREE.MeshStandardMaterial; // keep type for muzzle flash tinting
    if (!skin.prestige && !isDefaultSkin && !selectedWonderFinish) {
      const skinTex = this.createWeaponSkinTexture(skin);
      if (skinTex) {
        this.prestigeTexture = skinTex;
        const material = this.weaponMat as unknown as THREE.MeshBasicMaterial;
        material.map = skinTex;
        material.color.set(0xffffff);
        material.needsUpdate = true;
      }
    }
    if (skin.prestige || (["wonder_singularity","wonder_stormweaver"].includes(this.weaponId) && isDefaultSkin&&!selectedWonderFinish)) {
      // Only explicitly selected Prestige skins override an existing cosmetic.
      // Event Horizon defaults to the Eventide cosmic pattern; explicit skins
      // take precedence. Hellfire stays red/orange instead of toxic green.
      this.prestigeTexture?.dispose();
      this.prestigeTexture = this.createPrestigeTexture(skin.prestige ?? "cosmic");
      const material = this.weaponMat as unknown as THREE.MeshBasicMaterial;
      material.map = this.prestigeTexture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    }
    if (emissiveCol && !skin.prestige && !this.prestigeTexture) {
      // For glowing skins without a procedural pattern, tint toward the emissive colour.
      (this.weaponMat as unknown as THREE.MeshBasicMaterial).color.lerp(emissiveCol, 0.4);
    }
    // Wonder-only cosmetics override ordinary camos on the receiver and barrel.
    // Generate a themed surface pattern ONCE per equip; per-frame animation
    // only updates its UV transform, avoiding new canvases/texture uploads.
    if(selectedWonderFinish){
      const pattern=createWonderFinishTexture(selectedWonderFinish.id);
      if(pattern){
        this.prestigeTexture?.dispose();
        this.prestigeTexture=pattern;
        const surface=this.weaponMat as unknown as THREE.MeshBasicMaterial;
        surface.map=pattern;
        surface.color.set(0xffffff);
        surface.needsUpdate=true;
      }
    }
    // Gold retains dark hardware and distinctive inserts; Inferno and animated
    // Prestige finishes deliberately coat the entire model.
    const accentMat = fullLegendaryFinish
      ? this.weaponMat
      : new THREE.MeshBasicMaterial({ color: darkCol });
    const glowMat = fullLegendaryFinish
      ? this.weaponMat
      : emissiveCol ? new THREE.MeshBasicMaterial({ color: emissiveCol })
        : new THREE.MeshBasicMaterial({ color: darkCol });

    // We add each viewmodel part DIRECTLY to the camera (not via a Group). Direct
    // camera children render reliably; parenting a Group to the camera caused the
    // group's children to not render in some environments. Each part's position is
    // set each frame to (base * scale + vmOffset) so the whole weapon moves together.
    this.viewmodel = new THREE.Group(); // kept for type compat; not added to the scene
    this.sightMesh = null;
    this.ironBladeTipY = null;
    this.ironBladeDepth = 0;

    const addPart = (mesh: THREE.Object3D, baseX: number, baseY: number, baseZ: number) => {
      // Capture the exact rest orientation and scale *before* applying the
      // viewmodel's global scale. Do not reconstruct the rest orientation from
      // Euler components (parts may use a non-default Euler order).
      const baseQuat = mesh.quaternion.clone();
      const baseScale = mesh.scale.clone();
      mesh.scale.copy(baseScale).multiplyScalar(this.vmScale);
      mesh.frustumCulled = false;
      this.vmParts.push({
        obj: mesh,
        base: new THREE.Vector3(baseX, baseY, baseZ),
        baseQuat,
        baseScale,
      });
      this.camera.add(mesh);
    };

    // ---- Body construction: distinct silhouette per weapon category ----
    // Each category gets its own body / barrel / mag / grip / stock dimensions
    // so the player can tell at a glance whether they're holding an SMG, sniper,
    // LMG, pistol, or melee weapon. `muzzleZ` is the forward end of the barrel
    // (camera-local -Z) — used by the suppressor + muzzle flash blocks below.
    const category: WeaponCategory = weaponById(this.weaponId).category;
    const wid = this.weaponId;
    // Dual shotguns need more lateral clearance than compact pistols.
    const akimboOffset=category==="shotgun"?.50:.34;
    let muzzleZ = -0.7;  // default (assault); overridden per-category

    if (category === "melee") {
      muzzleZ = buildMeleeWeaponParts(wid,this.weaponMat,accentMat,addPart);
    } else {
      // Every ranged weapon is now built from its OWN substantial 3D silhouette,
      // rather than a common category receiver with tiny extra details.
      // The helper returns the actual barrel tip for muzzle-flash attachments.
      if(this.viewmodelAkimbo){
        // Duplicate the complete weapon model for both hands.
        for(const hand of ["left","right"] as const){
          const sign=hand==="left"?-1:1;
          const mount:typeof addPart=(obj,x,y,z)=>{
            obj.userData.akimboHand=hand;
            addPart(obj,x+sign*akimboOffset/this.vmScale,y-.045/this.vmScale,z);
          };
          muzzleZ=buildFirstPersonWeapon(wid,this.weaponMat,accentMat,mount,
            fullLegendaryFinish?this.weaponMat:undefined,
            !isDefaultSkin?(skin.id==="gold"?accentMat:this.weaponMat):undefined);
        }
      }else{
        muzzleZ=buildFirstPersonWeapon(wid,this.weaponMat,accentMat,addPart,
          fullLegendaryFinish?this.weaponMat:undefined,
          !isDefaultSkin?(skin.id==="gold"?accentMat:this.weaponMat):undefined);
      }
    }
    // A purchased charm lives on the weapon model rather than the HUD. It
    // inherits all aim, reload, sway and recoil transforms automatically.
    const equippedCharm=this.currentSlot==="secondary"?this.opts.loadout.secondaryCharmId:
      this.currentSlot==="melee"?this.opts.loadout.meleeCharmId:this.opts.loadout.primaryCharmId;
    if(equippedCharm&&equippedCharm!=="none"&&weaponSupportsCharm(weaponById(this.weaponId))){
      const charm=createWeaponCharm(equippedCharm,true);
      if(charm){
        const [x,y,z]=weaponCharmMountPoint(this.weaponId,"firstPerson");
        if(this.viewmodelAkimbo)charm.userData.akimboHand="right";
        addPart(charm,x+(this.viewmodelAkimbo?akimboOffset/this.vmScale:0),y+(this.viewmodelAkimbo?-.045/this.vmScale:0),z);
      }
    }
    // ---- Category accent band (Issue c round 2) ----
    // A bright, saturated COLOURED BAND wrapped around the weapon body near the
    // front of the receiver. The colour identifies the weapon CATEGORY at a
    // glance — even if the player can't see the full silhouette, the coloured
    // band tells them "red = assault rifle, yellow = SMG, orange = shotgun,
    // purple = sniper, green = LMG, blue = DMR, white = pistol, lime = PDW, amber = launcher". This is the
    // single most impactful visual cue for weapon identification.
    // The band is ONLY added for ranged weapons (not melee — melee weapons
    // already have distinct shapes: knife/shiv/machete/hammer).
    // The Bastion already has a barrel and front blade. Its old bright
    // category band looked like a solid grey sight block during ADS.
    if (category !== "melee" && !weaponById(this.weaponId).wonder && this.weaponId !== "pistol_bastion") {
      const accentColor = combatIdentity(this.weaponId).color;
      const bandMat = fullLegendaryFinish
        ? this.weaponMat
        : new THREE.MeshBasicMaterial({ color: accentColor });
      // The band is a thin box positioned on top of the weapon body, near the
      // front (forward of the magazine). It's small enough to not clutter the
      // model but large enough to be clearly visible at a glance.
      // Akimbo needs two receiver accent bands, not one floating at screen centre.
      for(const hand of this.viewmodelAkimbo?["left","right"] as const:[null]){
        const band=new THREE.Mesh(new THREE.BoxGeometry(.105,.022,.115),bandMat);
        if(hand)band.userData.akimboHand=hand;
        const bandZ=muzzleZ*.35;
        addPart(band,hand?(hand==="left"?-akimboOffset:akimboOffset)/this.vmScale:0,
          hand?-.045/this.vmScale+.045:.045,bandZ);
      }
    }
    // ---- Sight (per-sight-type scope mesh) ----
    // The shape of the optic on the weapon varies by sight type so the player can
    // see at a glance what's equipped. The sight mesh is hidden during ADS so it
    // never blocks the camera (the HUD renders the reticle overlay instead).
    // Reads the CURRENT slot's attachments (primary, secondary, or melee) so the
    // viewmodel reflects what the player is actually holding.
    const currentAtts = this.getCurrentAttachments();
    // The physical optic must follow THIS weapon's explicit, compatible sight
    // attachment or its own built-in scope — never another weapon's old slot
    // value or an incompatible/stale attachment identifier.
    const wDef = weaponById(this.weaponId);
    if (category !== "melee" && (hasMountedSight(wDef, currentAtts) ||
        (!wDef.wonder && this.sightDef.type === "iron"))) {
      // Every visible sight (including laser projector and iron posts) is built
      // individually for both guns, with the same rigid hand tag as each receiver.
      for(const hand of this.viewmodelAkimbo ? ["left","right"] as const : [null]){
      const sightMount:typeof addPart=(obj,x,y,z)=>{
        if(hand)obj.userData.akimboHand=hand;
        const sign=hand==="left"?-1:1;
        addPart(obj,x+(hand?sign*akimboOffset/this.vmScale:0),
          y+(hand?-.045/this.vmScale:0),z);
      };
      const scopeGroup = new THREE.Group();
      const st = this.sightDef.type;
      const sightAttachmentId = currentAtts.sight;
      let bastionFront:THREE.Mesh | null=null;
      if (st === "acog" || st === "hunter" || st === "thermal" || st === "nvg" || st === "sniper_scope" || st === "rangefinder" || st === "hybrid") {
        // Magnified tube scope
        const tubeLen = (st === "hunter" || st === "sniper_scope" || st === "rangefinder") ? 0.16 : 0.12;
        const tubeRad = (st === "hunter" || st === "sniper_scope" || st === "rangefinder") ? 0.045 : 0.04;
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(tubeRad, tubeRad, tubeLen, 16, 1, true), accentMat);
        scope.rotation.x = Math.PI / 2;
        scopeGroup.add(scope);
        // Front + rear lens caps (rings)
        const ringGeo = new THREE.TorusGeometry(tubeRad + 0.006, 0.008, 8, 20);
        const frontRing = new THREE.Mesh(ringGeo, accentMat);
        frontRing.position.z = -tubeLen / 2;
        scopeGroup.add(frontRing);
        const rearRing = new THREE.Mesh(ringGeo, accentMat);
        rearRing.position.z = tubeLen / 2;
        scopeGroup.add(rearRing);
        // Intentionally NO opaque tinted cap: the tube is open-ended so the scene
        // is actually visible through the optic. Tint/reticle belongs in the HUD.
        // Mount post connecting scope to weapon body
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.04), accentMat);
        mount.position.y = -tubeRad;
        scopeGroup.add(mount);
      } else if (st === "red_dot" || st === "holo" || st === "threat_reflex") {
        // Reflex optics are distinct physical attachments, not screen-space lens
        // pictures. Their housings, windows and mounts inherit the weapon ADS pose.
        const compactReflex = sightAttachmentId === "sight_compact_reflex";
        if (st === "holo") {
          // Full-size holographic sight: deep, squared protective hood with a wide
          // rectangular viewing window and reinforced front/rear rails.
          for (const z of [-0.025, 0.025]) {
            for (const side of [-1, 1]) {
              const upright = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.071, 0.048), accentMat);
              upright.position.set(side * 0.039, 0, z);
              scopeGroup.add(upright);
            }
            for (const y of [-0.031, 0.031]) {
              const rail = new THREE.Mesh(new THREE.BoxGeometry(0.087, 0.009, 0.048), accentMat);
              rail.position.set(0, y, z);
              scopeGroup.add(rail);
            }
          }
          // Distinctive raised emitter housing on the right side of the optic.
          const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.035, 0.043), accentMat);
          emitter.position.set(0.052, -0.004, 0.006);
          scopeGroup.add(emitter);
          const emitterLens = new THREE.Mesh(new THREE.CircleGeometry(0.008, 12),
            new THREE.MeshBasicMaterial({ color: 0x22ff66 }));
          emitterLens.position.set(0.052, -0.004, -0.017);
          emitterLens.rotation.y = Math.PI / 2;
          scopeGroup.add(emitterLens);
          const base = new THREE.Mesh(new THREE.BoxGeometry(0.061, 0.024, 0.067), accentMat);
          base.position.y = -0.047;
          scopeGroup.add(base);
        } else if (compactReflex) {
          // Compact Reflex: a low-profile micro-window with a short integrated rail foot.
          for (const side of [-1, 1]) {
            const upright = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.038, 0.014), accentMat);
            upright.position.set(side * 0.025, 0, 0);
            scopeGroup.add(upright);
          }
          for (const y of [-0.017, 0.017]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.006, 0.014), accentMat);
            rail.position.y = y;
            scopeGroup.add(rail);
          }
          const base = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.052), accentMat);
          base.position.set(0, -0.027, 0);
          scopeGroup.add(base);
        } else {
          // Red Dot: round open-tube optic with a circular protective rim and
          // two compact side supports — unlike the holographic hood.
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0045, 8, 24), accentMat);
          ring.position.z = -0.012;
          scopeGroup.add(ring);
          for (const side of [-1, 1]) {
            const support = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.014), accentMat);
            support.position.set(side * 0.027, -0.005, 0.004);
            scopeGroup.add(support);
          }
          const base = new THREE.Mesh(new THREE.BoxGeometry(0.051, 0.018, 0.055), accentMat);
          base.position.y = -0.034;
          scopeGroup.add(base);
        }
      } else if (st === "laser") {
        // Side-mounted projector: preserve the central sight channel on compact
        // pistols instead of placing a grey housing directly over the bore.
        const laserSide = Math.max(.008, (WEAPON_VISUALS[this.weaponId]?.receiver?.[0] ?? .12) / 2 - .020);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.06), accentMat);
        box.position.x = laserSide;
        scopeGroup.add(box);
        const emitter = new THREE.Mesh(
          new THREE.CircleGeometry(0.005, 10),
          fullLegendaryFinish ? this.weaponMat : new THREE.MeshBasicMaterial({ color: 0xff2222 })
        );
        emitter.position.set(laserSide, 0, -0.031);
        emitter.rotation.y = Math.PI;
        scopeGroup.add(emitter);
        // This marker inherits the complete sight/weapon/hand transform.
        const rayOrigin = new THREE.Object3D();
        rayOrigin.position.set(laserSide, 0, -0.034);
        scopeGroup.add(rayOrigin);
        if(hand==="left")this.akimboLeftLaserEmitter=rayOrigin;
        else this.laserEmitter=rayOrigin;
      } else if (st === "iron" && wid === "pistol_bastion") {
        // Two dark, separated rear ears + low bridge, not an opaque block.
        // A front post remains visible through their centre in hipfire/ADS.
        const bastionSights=buildBastionIronSights(accentMat);
        scopeGroup.add(bastionSights.rear);
        bastionFront=bastionSights.front;
      } else if (wid !== "sniper_scout") {
        // Generic low-profile receiver notch for other unscoped weapons.
        // The Hunting Rifle's exposed top rail is deliberately left clear:
        // its front blade remains the only added iron-sight hardware.
        // Sizes and offsets live in viewmodel-iron-sight so the ADS aim line and
        // the geometry it must clear are authored in one place.
        for (const side of [-1,1]) {
          const ear = new THREE.Mesh(
            new THREE.BoxGeometry(IRON_EAR_WIDTH,IRON_EAR_HEIGHT,IRON_EAR_DEPTH),accentMat);
          ear.position.set(side*IRON_EAR_X,IRON_EAR_Y,0);
          scopeGroup.add(ear);
        }
        // Keep the U-notch bridge low and narrow so it sits below the
        // sight picture instead of forming a third bar across the opening.
        const rearBase = new THREE.Mesh(
          new THREE.BoxGeometry(IRON_BRIDGE_WIDTH,IRON_BRIDGE_HEIGHT,IRON_BRIDGE_DEPTH),accentMat);
        rearBase.position.y=IRON_BRIDGE_Y;
        scopeGroup.add(rearBase);
      }
      // The optic sits on its rail *plus* whatever riser the weapon body needs,
      // so a bulky receiver can never reach into the sight picture (see
      // sightRiserHeight: the same value also lowers the model when aiming).
      const mountHeight = adsClearance(
        wDef, st, WEAPON_VISUALS[this.weaponId]?.receiver?.[1] ?? .18,
      ).sightMountY + sightRiserHeight(wid, st);
      const bastionIron=wid==="pistol_bastion" && st==="iron";
      // This rear U-notch rests directly on the machined topstrap. A .09 Z
      // offset previously placed it behind the frame, floating in midair.
      sightMount(scopeGroup,bastionIron?BASTION_REAR_SIGHT.x:0,
        bastionIron?BASTION_REAR_SIGHT.y:mountHeight,
        bastionIron?BASTION_REAR_SIGHT.z:-.1);
      if (st === "iron") {
        // Front blade grows from the round barrel shroud's fitted pedestal.
        // It is now a short post whose *tip* — not its centre — is what the ADS
        // pose clears, so a compact receiver can no longer put a 30 px bar over
        // the crosshair (see viewmodel-iron-sight).
        const bladeY = bastionFront ? BASTION_FRONT_SIGHT_Y
          : mountHeight + IRON_POST_RISE - IRON_POST_HEIGHT / 2;
        const front=bastionFront ?? new THREE.Mesh(
          new THREE.BoxGeometry(IRON_POST_WIDTH,IRON_POST_HEIGHT,IRON_POST_DEPTH),accentMat);
        sightMount(front,0,bladeY,muzzleZ+IRON_POST_Z);
        this.ironBladeTipY = bastionFront
          ? BASTION_FRONT_SIGHT_Y + BASTION_FRONT_BLADE_HEIGHT / 2
          : mountHeight + IRON_POST_RISE;
        // Signed depth: the +Z side of the eye is nearer, so the same formula
        // as viewmodel-iron-sight's ironPostDepth() keeps the two in step.
        this.ironBladeDepth = ADS_CAMERA_DISTANCE - this.vmScale * (muzzleZ + IRON_POST_Z);
      } else {
        this.ironBladeTipY = null;
        this.ironBladeDepth = 0;
      }
      if(!this.viewmodelAkimbo)this.sightMesh=scopeGroup;
      }
    }
    // Poison tips are part of the BOLT, not a muzzle suppressor.
    const hasMuzzleAttachment = !!currentAtts.barrel && currentAtts.barrel !== "barrel_poison";
    if (usesBoltCharges(this.weaponId) && currentAtts.barrel === "barrel_poison") {
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.027, 0.11, 8),
        fullLegendaryFinish ? this.weaponMat : new THREE.MeshBasicMaterial({ color: 0x75f26d })
      );
      tip.rotation.x = -Math.PI / 2;
      addPart(tip, 0, 0.06, muzzleZ - 0.055);
    }
    if(hasMuzzleAttachment){
      for(const hand of this.viewmodelAkimbo?["left","right"] as const:[null]){
        const supp=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.2,12),accentMat);
        supp.rotation.x=Math.PI/2;
        if(hand)supp.userData.akimboHand=hand;
        addPart(supp,hand?(hand==="left"?-akimboOffset:akimboOffset)/this.vmScale:0,
          hand?-.045/this.vmScale:0,muzzleZ-.1);
      }
    }
    if (currentAtts.grip === "grip_laser") {
      for(const hand of this.viewmodelAkimbo?["left","right"] as const:[null]){
        const laser = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.08), glowMat);
        if(hand)laser.userData.akimboHand=hand;
        const laserSide=Math.max(.012,(WEAPON_VISUALS[this.weaponId]?.receiver?.[0] ?? .12)/2-.012);
        addPart(laser,laserSide+(hand?(hand==="left"?-akimboOffset:akimboOffset)/this.vmScale:0),
          -.09+(hand?-.045/this.vmScale:0),-.2);
        const rayOrigin=new THREE.Object3D();
        rayOrigin.position.set(0,0,-.041);
        laser.add(rayOrigin);
        // A sight laser takes priority over an underbarrel projector on the same gun.
        if(hand==="left"){
          if(!this.akimboLeftLaserEmitter)this.akimboLeftLaserEmitter=rayOrigin;
        }else if(!this.laserEmitter)this.laserEmitter=rayOrigin;
      }
    }
    // ---- Shoulder hardware (special barrel / grip conversions) ----
    // Special attachments physically change the gun. An MGL-1 is an
    // under-barrel tube with an orange muzzle cap, the smoke launcher is a
    // stubby canister, the Flash Breacher is a lamp with a charge light, and
    // the Hyperburst adds a stacked capacitor. Each piece carries its own
    // status material so fire-mode, rearm and suppression state are readable
    // on the weapon body itself instead of only in the HUD.
    this.buildSpecialAttachmentHardware(currentAtts, muzzleZ, addPart, accentMat);

    // Permanent right-hand contact at the trigger. The left hand has its own
    // camera-space rig, so it can leave the handguard during reloads and throws.
    const gloveMaterial = new THREE.MeshBasicMaterial({ color: 0x354652 });
    const cuffMaterial = new THREE.MeshBasicMaterial({ color: 0x1c2832 });
    for(const hand of this.viewmodelAkimbo?["left","right"] as const:[null]){
      const sign=hand==="left"?-1:1;
      const mount:typeof addPart=(obj,x,y,z)=>{
        if(hand)obj.userData.akimboHand=hand;
        addPart(obj,x+(hand?sign*akimboOffset/this.vmScale:0),y+(hand?-.045/this.vmScale:0),z);
      };
      const glove=new THREE.Mesh(new THREE.BoxGeometry(.11,.11,.12),gloveMaterial);
      glove.rotation.z=-sign*.15;
      mount(glove,sign*.09,-.15,.15);
      const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.054,.066,.13,9),cuffMaterial);
      cuff.rotation.x=-.55;cuff.rotation.z=-sign*.15;
      mount(cuff,sign*.11,-.23,.21);
      if(hand){
        const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(.059,.074,.4,9),cuffMaterial);
        sleeve.rotation.x=-.45;sleeve.rotation.z=-sign*.19;
        mount(sleeve,sign*.14,-.40,.33);
      }
    }

    // ---- Two-handed melee ----
    // A sledge or a fire axe is carried in both fists: the weight has to be
    // visible before the swing starts, and the second hand is what makes the
    // wind-up read as a wind-up. The support fist sits just ahead of the trigger
    // hand on the haft, so both hands travel with the weapon.
    if (category === "melee" && meleeUsesTwoHands(wid)) {
      const support=new THREE.Mesh(new THREE.BoxGeometry(.105,.10,.115),gloveMaterial);
      support.rotation.z=.12;support.rotation.x=.06;
      addPart(support,-.014,-.145,.02);
      const supportCuff=new THREE.Mesh(new THREE.CylinderGeometry(.056,.072,.42,9),cuffMaterial);
      supportCuff.rotation.x=-.95;supportCuff.rotation.z=.1;
      addPart(supportCuff,-.05,-.30,.155);
    }

    // muzzle flash — sits at the bare muzzle tip (or the suppressor tip if equipped)
    const flashZ = hasMuzzleAttachment ? muzzleZ - 0.2 : muzzleZ;
    const flashColor = weaponById(this.weaponId).wonder || weaponById(this.weaponId).special
      ? combatIdentity(this.weaponId).color : "#ffdd66";
    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: flashColor, transparent: true, opacity: 0 })
    );
    if(this.viewmodelAkimbo){
      this.muzzleFlash.userData.akimboHand="right";
      addPart(this.muzzleFlash,akimboOffset/this.vmScale,-.045/this.vmScale,flashZ);
      this.muzzleLight=new THREE.PointLight(flashColor,0,6);
      this.muzzleLight.userData.akimboHand="right";
      addPart(this.muzzleLight,akimboOffset/this.vmScale,-.045/this.vmScale,flashZ);
      this.akimboLeftFlash=new THREE.Mesh(new THREE.SphereGeometry(.07,8,8),
        new THREE.MeshBasicMaterial({color:flashColor,transparent:true,opacity:0}));
      this.akimboLeftFlash.userData.akimboHand="left";
      addPart(this.akimboLeftFlash,-akimboOffset/this.vmScale,-.045/this.vmScale,flashZ);
      this.akimboLeftLight=new THREE.PointLight(flashColor,0,6);
      this.akimboLeftLight.userData.akimboHand="left";
      addPart(this.akimboLeftLight,-akimboOffset/this.vmScale,-.045/this.vmScale,flashZ);
    }else{
      addPart(this.muzzleFlash,0,0,flashZ);
      this.muzzleLight=new THREE.PointLight(flashColor,0,6);
      addPart(this.muzzleLight,0,0,flashZ);
    }

    // Add the camera to the scene so its children (the viewmodel parts) are in the
    // scene graph and get their world matrices updated each frame.
    this.scene.add(this.camera);
    this.buildFirstPersonRig();
    this.positionViewmodel();
    // Rebuild the active sight's laser together with every weapon model change.
    this.rebuildLaserIndicator();
  }

  /** Special barrel/grip conversions are real hardware on the receiver.
   *
   * Battlefield/Infinite Warfare-style readability: the player must be able to
   * tell from the weapon alone (a) that a launcher/lamp/charge unit is fitted
   * and (b) whether its fire mode or rearm state changed. The meshes below are
   * rebuilt with the viewmodel, then their status materials/lights are updated
   * every frame by `updateSpecialAttachmentVisuals()`.
   */
  private buildSpecialAttachmentHardware(
    atts: Record<AttachmentSlot,string|null>, muzzleZ:number,
    addPart: (mesh: THREE.Object3D, baseX:number, baseY:number, baseZ:number)=>void,
    accentMat: THREE.Material,
  ) {
    const makeStatus=(color:number)=>new THREE.MeshBasicMaterial({color});
    const tube=(radius:number,length:number)=>new THREE.CylinderGeometry(radius,radius,length,12);
    const mountY=-.055;
    const mountZ=Math.max(-.34,muzzleZ*.52);
    if(atts.barrel==="barrel_mgl_falcon"){
      const group=new THREE.Group();
      const body=new THREE.Mesh(tube(.045,.26),accentMat);
      body.rotation.x=Math.PI/2;group.add(body);
      const cradle=new THREE.Mesh(new THREE.BoxGeometry(.07,.05,.15),accentMat);
      cradle.position.set(0,.045,.02);group.add(cradle);
      // Rotating cylinder: visually distinct from a plain handguard.
      for(const offset of [-.055,.055]){
        const disc=new THREE.Mesh(tube(.049,.02),accentMat);
        disc.rotation.x=Math.PI/2;disc.position.z=offset;group.add(disc);
      }
      const cap=makeStatus(0xff9a32);
      const capMesh=new THREE.Mesh(new THREE.CircleGeometry(.043,16),cap);
      capMesh.position.z=-.131;capMesh.rotation.y=Math.PI;group.add(capMesh);
      const status=makeStatus(0xffd166);
      const led=new THREE.Mesh(new THREE.SphereGeometry(.012,8,6),status);
      led.position.set(.046,-.02,.05);group.add(led);
      addPart(group,0,mountY,mountZ-.06);
      this.specialHardware={group,status,statusLight:null,modeCaps:[capMesh],weaponId:"barrel_mgl_falcon"};
      return;
    }
    if(atts.barrel==="barrel_smoke_launcher"){
      const group=new THREE.Group();
      const body=new THREE.Mesh(tube(.038,.20),accentMat);
      body.rotation.x=Math.PI/2;group.add(body);
      const collar=new THREE.Mesh(new THREE.BoxGeometry(.062,.045,.11),accentMat);
      collar.position.set(0,.04,.01);group.add(collar);
      // Canister band colour doubles as the fire-mode tell.
      const status=makeStatus(0x9aa3ad);
      const band=new THREE.Mesh(tube(.041,.035),status);
      band.rotation.x=Math.PI/2;band.position.z=-.05;group.add(band);
      const muzzle=new THREE.Mesh(new THREE.CircleGeometry(.034,14),makeStatus(0xcfd6de));
      muzzle.position.z=-.101;muzzle.rotation.y=Math.PI;group.add(muzzle);
      addPart(group,0,mountY,mountZ-.05);
      this.specialHardware={group,status,statusLight:null,modeCaps:[],weaponId:"barrel_smoke_launcher"};
      return;
    }
    if(atts.barrel==="barrel_flash_breacher"){
      const group=new THREE.Group();
      const housing=new THREE.Mesh(new THREE.BoxGeometry(.10,.055,.12),accentMat);
      group.add(housing);
      const cowl=new THREE.Mesh(tube(.03,.045),accentMat);
      cowl.rotation.x=Math.PI/2;cowl.position.z=-.075;group.add(cowl);
      const lens=new THREE.Mesh(new THREE.CircleGeometry(.027,14),makeStatus(0xf4f7ff));
      lens.position.z=-.099;lens.rotation.y=Math.PI;group.add(lens);
      // Amber while rearming, green when the flash is available (synchronised
      // every frame from the same rearm timer the HUD reads).
      const status=makeStatus(0xef4444);
      const led=new THREE.Mesh(new THREE.SphereGeometry(.016,10,8),status);
      led.position.set(0,-.038,.028);group.add(led);
      addPart(group,0,mountY-.005,mountZ-.04);
      this.specialHardware={group,status,statusLight:null,modeCaps:[],weaponId:"barrel_flash_breacher"};
      return;
    }
    if(atts.barrel==="barrel_hyperburst"){
      const group=new THREE.Group();
      // Stacked ramped capacitors: the silhouette change that identifies the
      // Reaver BR conversion at a glance.
      for(let i=0;i<3;i++){
        const coil=new THREE.Mesh(tube(.052-i*.006,.032),accentMat);
        coil.rotation.x=Math.PI/2;
        coil.position.set(0,.012+i*.032,-.02-i*.03);
        group.add(coil);
      }
      const status=makeStatus(0x2dd4bf);
      const strip=new THREE.Mesh(new THREE.BoxGeometry(.012,.05,.10),status);
      strip.position.set(.046,0,-.04);group.add(strip);
      addPart(group,0,.005,mountZ+.01);
      this.specialHardware={group,status,statusLight:null,modeCaps:[],weaponId:"barrel_hyperburst"};
      return;
    }
    if(atts.grip==="grip_bayonet_charge" && this.weaponId!=="wonder_seismic"){
      // Long fixed blade under the muzzle; it also reads as the charge weapon.
      const blade=new THREE.Group();
      const steel=new THREE.Mesh(new THREE.BoxGeometry(.014,.11,.038),accentMat);
      steel.position.set(0,-.055,-.02);blade.add(steel);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(.019,.06,4),accentMat);
      tip.rotation.x=-Math.PI/2;tip.position.set(0,-.055,-.069);blade.add(tip);
      const guard=new THREE.Mesh(new THREE.BoxGeometry(.05,.014,.03),accentMat);
      blade.add(guard);
      addPart(blade,.012,mountY+mountY,muzzleZ+.075);
      this.specialHardware=null;
      return;
    }
    this.specialHardware=null;
  }

  /** Per-frame status for the mounted special hardware: fire mode, flash
   * rearm and suppression charge. Cheap: only material colours change. */
  private updateSpecialAttachmentVisuals(now:number){
    const hardware=this.specialHardware;
    if(!hardware)return;
    const status=hardware.status;
    const mode=this.specialFireMode;
    if(hardware.weaponId==="barrel_flash_breacher"){
      // Red = charging/rearming, green = flash available.
      const rearm=Math.max(0,this.localSpecialFlashAt+FLASH_BREACHER_REARM_MS-now);
      status.color.setHex(rearm>0?(rearm<1800&&Math.sin(now*.02)>0?0x7f1d1d:0xef4444):0x22c55e);
    }else if(hardware.weaponId==="barrel_mgl_falcon"){
      status.color.setHex(mode?0xff9a32:0x7dd3fc);
      const cap=hardware.modeCaps[0];
      if(cap)(cap.material as THREE.MeshBasicMaterial).color.setHex(mode?0xff9a32:0x64748b);
    }else if(hardware.weaponId==="barrel_smoke_launcher"){
      status.color.setHex(mode?0xcfd6de:0x64748b);
    }else if(hardware.weaponId==="barrel_hyperburst"){
      // The capacitor strip discharges pink while the group is firing and
      // flashes white for 90 ms on the shot that RESOLVES a burst, so the
      // conversion's whole effect (one fast, grouped volley) is visible on the
      // gun even against a distant wall where tracers are easy to miss.
      const discharging=this.burstShotsLeft>0;
      const flash=now<this.hyperburstFlashUntil;
      status.color.setHex(flash?0xffffff:discharging?0xf0abfc:0x2dd4bf);
      if(hardware.statusLight)
        hardware.statusLight.intensity=flash?2.4:discharging?0.9:0;
    }
  }

  /** One shared left-hand rig: it holds each firearm during regular gameplay,
   *  then moves to the reload/equipment pose. It is not duplicated or embedded in
   *  the rigid weapon meshes, so the magazine can be removed independently. */
  private buildFirstPersonRig() {
    // Riot shield weapons render a sidearm under the shield. When the shield is
    // destroyed, the offhand resumes a conventional two-handed pistol grip.
    const contactId = this.weaponId === RIOT_SHIELD_ID ? "pistol_side" : this.weaponId;
    this.fpSupportGrip.set(...firstPersonSupportGrip(contactId));
    this.fpShellContacts=firstPersonShellContacts(contactId,this.vmScale);

    const hand = new THREE.Group();
    // The glove follows the weapon contact. The arm segments live in a
    // separate camera-local group: their ends are rebuilt from the fixed
    // shoulder and the animated glove wrist, so they cannot disconnect when
    // the weapon is long or the hand moves during a reload.
    const arm = new THREE.Group();
    // Two tapered sleeve pieces meet at a small joint. No enormous
    // spherical/elbow pad geometry that protrudes from the arm silhouette.
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(.067, .079, 1, 10), this.fpCuffMat);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(.052, .066, 1, 10), this.fpCuffMat);
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(.066, 10, 8), this.fpCuffMat);
    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(.080, 10, 8), this.fpCuffMat);
    shoulderJoint.position.copy(this.fpShoulder);
    for (const mesh of [upper, forearm, elbowJoint, shoulderJoint]) {
      mesh.frustumCulled = false;
      arm.add(mesh);
    }
    arm.visible = false;
    this.fpSupportArm = { root: arm, upper, forearm, elbow: elbowJoint, shoulder: shoulderJoint };
    this.camera.add(arm);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(.132, .108, .14), this.fpHandMat);
    glove.position.set(0, -.028, .015);
    hand.add(glove);
    const knuckles = new THREE.Mesh(new THREE.BoxGeometry(.112, .023, .052), this.fpCuffMat);
    knuckles.position.set(0, .029, -.043);
    hand.add(knuckles);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(.042, .077, .065), this.fpHandMat);
    thumb.position.set(.074, -.034, .017);
    thumb.rotation.z = -.30;
    hand.add(thumb);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.061, .066, .115, 9), this.fpCuffMat);
    cuff.position.set(-.045, -.117, .10);
    cuff.rotation.set(-.58, 0, -.32);
    hand.add(cuff);

    hand.visible = false;
    hand.frustumCulled = false;
    this.fpActionHand = hand;
    this.camera.add(hand);
    this.fpActionProp = new THREE.Group();
    this.fpActionProp.visible = false;
    this.camera.add(this.fpActionProp);
  }

  private clearFirstPersonRig() {
    for (const root of [this.fpActionHand, this.fpSupportArm?.root, this.fpActionProp]) {
      if (!root) continue;
      this.camera.remove(root);
      root.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          // The glove materials belong to the engine and are shared; only
          // per-prop materials may be owned/disposed here.
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) if (m !== this.fpHandMat && m !== this.fpCuffMat) m.dispose();
        }
      });
    }
    this.fpActionHand = null;
    this.fpSupportArm = null;
    this.fpShellContacts=null;
    this.fpActionProp = null;
    this.fpActionPropId = "";
  }

  private ensureFirstPersonProp(id: string) {
    const root = this.fpActionProp;
    if (!root || this.fpActionPropId === id) return;
    while (root.children.length) {
      const child = root.children[0]; root.remove(child);
      child.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => m.dispose());
        }
      });
    }
    this.fpActionPropId = id;
    const materials = new Map<number,THREE.MeshBasicMaterial>();
    const mat = (color:number) => {
      let material = materials.get(color);
      if (!material) { material = new THREE.MeshBasicMaterial({color}); materials.set(color,material); }
      return material;
    };
    const dark = mat(0x313c46), steel = mat(0x8c9ba8), amber = mat(0xf5ad42), cyan = mat(0x55d9ff);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at:[number,number,number], rotateX=0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(...at); m.rotation.x=rotateX; root.add(m);
      return m;
    };
    if (id === "mine") {
      add(new THREE.CylinderGeometry(.155,.17,.072,12),dark,[0,0,0]);
      add(new THREE.TorusGeometry(.124,.014,6,18),amber,[0,.043,0],-Math.PI/2);
      add(new THREE.SphereGeometry(.038,7,6),amber,[0,.06,0]);
    } else if (id === "frag") {
      add(new THREE.SphereGeometry(.108,10,8),dark,[0,0,0]);
      add(new THREE.BoxGeometry(.07,.035,.062),steel,[0,.115,0]);
      add(new THREE.TorusGeometry(.035,.009,6,14),amber,[.035,.145,0]);
    } else if (id === "flashbang") {
      add(new THREE.CylinderGeometry(.073,.073,.21,12),steel,[0,0,0]);
      add(new THREE.CylinderGeometry(.081,.081,.02,12),dark,[0,.113,0]);
    } else if (id === "smoke") {
      add(new THREE.CylinderGeometry(.075,.075,.22,12),dark,[0,0,0]);
      add(new THREE.CylinderGeometry(.078,.078,.04,12),steel,[0,.03,0]);
      add(new THREE.CylinderGeometry(.082,.082,.02,12),cyan,[0,.115,0]);
    } else if (id === "stim") {
      // Auto-injector held needle-down: barrel in the fist, dose window, and
      // the needle pointing at the thigh instead of up out of the hand.
      add(new THREE.CylinderGeometry(.032,.032,.19,10),steel,[0,0,0]);
      add(new THREE.CylinderGeometry(.028,.028,.09,10),new THREE.MeshBasicMaterial({color:0x4ade80}),[0,.01,0]);
      add(new THREE.ConeGeometry(.018,.05,8),steel,[0,-.115,0],Math.PI);
    } else if (id === "knives") {
      add(new THREE.BoxGeometry(.034,.12,.035),dark,[0,-.07,0]);
      add(new THREE.ConeGeometry(.025,.17,4),steel,[0,.07,0]);
    } else if (id === "poison_dart") {
      add(new THREE.CylinderGeometry(.013,.013,.25,8),steel,[0,0,0]);
      add(new THREE.ConeGeometry(.033,.08,8),new THREE.MeshBasicMaterial({color:0x80ea63}),[0,.15,0]);
    } else if (id === "taser") {
      add(new THREE.BoxGeometry(.14,.09,.16),dark,[0,0,0]);
      for (const x of [-.045,.045]) add(new THREE.CylinderGeometry(.011,.011,.09,8),cyan,[x,.065,-.065]);
    } else if (id === "vent") {
      add(new THREE.BoxGeometry(.095,.09,.16),cyan,[0,0,0]);
    } else if (id === "side_bolt") {
      add(new THREE.CylinderGeometry(.018,.018,.14,10),amber,[0,0,0],Math.PI/2);
      add(new THREE.ConeGeometry(.018,.055,10),steel,[0,0,-.09],-Math.PI/2);
    } else if (id === "bolt_action") {
      // Spent rifle casing: brass body with a wider extractor rim.
      add(new THREE.CylinderGeometry(.014,.012,.075,10),amber,[0,0,0],Math.PI/2);
      add(new THREE.CylinderGeometry(.017,.017,.012,10),steel,[0,0,-.037],Math.PI/2);
    } else if (id === "bolt") {
      add(new THREE.CylinderGeometry(.013,.013,.31,8),steel,[0,0,0],Math.PI/2);
      add(new THREE.ConeGeometry(.024,.065,7),amber,[0,0,-.18],-Math.PI/2);
    } else if (id === "shell") {
      add(new THREE.CylinderGeometry(.029,.029,.11,10),new THREE.MeshBasicMaterial({color:0xc75d32}),[0,0,0]);
      add(new THREE.CylinderGeometry(.030,.030,.023,10),amber,[0,-.067,0]);
    } else if (id === "cylinder_speedloader") {
      // Only the loader collar is a transient offhand prop. The six brass
      // cartridges are children of the actual swing-out cylinder and travel
      // axially INTO its six chambers. They remain there when this prop leaves.
      add(new THREE.CylinderGeometry(.061,.061,.040,12),dark,[0,0,0],Math.PI/2);
      add(new THREE.CylinderGeometry(.025,.025,.020,10),steel,[0,0,.038],Math.PI/2);
      add(new THREE.BoxGeometry(.065,.011,.022),amber,[0,0,.046]);
    } else if (id === "cylinder") {
      add(new THREE.CylinderGeometry(.056,.056,.13,9),steel,[0,0,0]);
    } else {
      // Detachable magazine / energy cell in the offhand.
      add(new THREE.BoxGeometry(.095,.24,.105),dark,[0,-.09,0]);
      add(new THREE.BoxGeometry(.105,.027,.115),steel,[0,-.22,0]);
    }
    // These materials are cached only for building this prop. Dispose materials
    // that no mesh used; referenced materials are disposed with the prop meshes.
    const used = new Set<THREE.Material>();
    root.traverse(obj => { if (obj instanceof THREE.Mesh) {
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) used.add(m);
    }});
    for (const m of materials.values()) if (!used.has(m)) m.dispose();
  }

  /** Place the shoulder, elbow, sleeve segments and glove cuff as ONE rig.
   * During reloads the shoulder subtly follows the moving wrist and the elbow
   * hint travels with it; this removes the old frozen-upper-arm illusion.
   * Reuse geometry and vectors; no new meshes are allocated per frame. */
  private poseFirstPersonArm(restPosition?: THREE.Vector3, restRotation?: THREE.Quaternion, actionWeight=0) {
    const hand = this.fpActionHand, arm = this.fpSupportArm;
    if (!hand || !arm) return;
    arm.root.visible = hand.visible;
    if (!hand.visible) return;

    const visualWeaponId=this.viewmodelWeaponId||this.weaponId;
    const shieldEquipped=visualWeaponId===RIOT_SHIELD_ID;
    const category=weaponById(visualWeaponId).category;
    // Use the actual model grip at nominal hipfire to calibrate the entire
    // arsenal. Camera-local shoulder stays stable while ADS/recoil/reload
    // moves the gun; no arbitrary rifle/DMR/LMG receiver cutoff.
    const touch=this.touchMode;
    const nominalWrist:[number,number,number]=[
      this.fpSupportGrip.x*this.vmScale+(touch?.22:.30)-.045,
      this.fpSupportGrip.y*this.vmScale+(touch?-.20:-.18)-.125,
      this.fpSupportGrip.z*this.vmScale+(touch?-.50:-.48)+.10,
    ];
    const frame=calibratedSupportArm(
      category,nominalWrist,this.camera.aspect,
      shieldEquipped&&!!this.riotShieldModel?.visible,
    );
    const {upperLength,forearmLength}=frame;

    // Both targets are the exact cuff offset on the animated/rest hand.
    this.fpWrist.set(-.045,-.125,.10).applyQuaternion(hand.quaternion).add(hand.position);
    this.fpRestWrist.set(-.045,-.125,.10).applyQuaternion(restRotation ?? hand.quaternion)
      .add(restPosition ?? hand.position);
    const joints = animatedSupportArm(
      frame,
      [this.fpRestWrist.x,this.fpRestWrist.y,this.fpRestWrist.z],
      [this.fpWrist.x,this.fpWrist.y,this.fpWrist.z],
      actionWeight,upperLength,forearmLength,
    );
    this.fpShoulder.set(...joints.shoulder);
    this.fpElbow.set(...joints.elbow);
    arm.shoulder.position.copy(this.fpShoulder);

    const alignSleeve = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
      this.fpArmDirection.copy(to).sub(from);
      const length = Math.max(.001, this.fpArmDirection.length());
      mesh.position.copy(from).addScaledVector(this.fpArmDirection, .5);
      mesh.quaternion.setFromUnitVectors(this.fpArmUp, this.fpArmDirection.multiplyScalar(1 / length));
      mesh.scale.set(1, length, 1);
    };
    alignSleeve(arm.upper,this.fpShoulder,this.fpElbow);
    alignSleeve(arm.forearm,this.fpElbow,this.fpWrist);
    arm.elbow.position.copy(this.fpElbow);
  }

  private shellSequenceFor(style:ReloadMotion):ShellReloadSequence|undefined {
    if(style!=="shell"||weaponById(this.weaponId).stats.reloadStyle!=="incremental")return undefined;
    return {
      firstCycle:this.reloadShellCycleIndex===0,
      // The final round counts for gameplay at 70%, but its cosmetic
      // return-to-grip should finish even after reloading becomes false.
      finalCycle:!this.reloading||this.ammoInMag>=this.eff.magSize-1,
    };
  }

  /** Gameplay reload and the optional post-insertion cosmetic return share
   * one timeline. New fire/ADS/equipment/swap inputs can cancel the latter. */
  private visualReloadActive(now:number):boolean {
    if(this.weaponId==="sniper_scout" && now<this.boltActionUntil)return true;
    // Raising the sights stops the reload animation for EVERY weapon, including
    // incremental shotgun shell loads and the bolt-action cycle. The support
    // hand releases the shell and returns to the grip; the timer itself is not
    // refunded, so the player still has to wait for the magazine to be filled.
    if(this.manualAiming||this.aiming)return false;
    if(this.reloading)return true;
    return visualReloadRecoveryActive(
      now,this.fpReloadRecoveryUntil,
      this.weaponId===this.fpReloadRecoveryWeaponId,
      !this.alive||!!this.equipmentAction||this.manualAiming||this.aiming||
        this.mouseDown||this.touchFiring,
    );
  }

  private renderFirstPersonAction(now: number, visibleWeapon: boolean, restPosition: THREE.Vector3,
    offsetX: number, offsetY: number, offsetZ: number) {
    const hand = this.fpActionHand, prop = this.fpActionProp;
    if(!hand||!prop)return;
    if(this.viewmodelAkimbo&&!this.equipmentAction){
      hand.visible=false;prop.visible=false;
      if(this.fpSupportArm)this.fpSupportArm.root.visible=false;
      return;
    }
    const visualWeaponId = this.viewmodelWeaponId || this.weaponId;
    const isShield = visualWeaponId === RIOT_SHIELD_ID;
    const restMode = supportHandRestMode(
      weaponById(visualWeaponId).category, isShield, !!this.riotShieldModel?.visible,
    );
    let restRotation: THREE.Quaternion = this._vmTotalQuat;
    if (restMode === "shield" && this.riotShieldModel) {
      // The raised and side-held Bulwark shield have their own camera-space
      // poses. Attach the LEFT glove to its inner grip, never to the pistol.
      const shield = this.riotShieldModel;
      restPosition.set(-.13, -.24, .115).multiply(shield.scale)
        .applyQuaternion(shield.quaternion).add(shield.position);
      restRotation = shield.quaternion;
    }

    let pose: ActionPose | null = null;
    let propId = "";
    let progress = 0;
    if (this.equipmentAction) {
      const a = this.equipmentAction;
      progress = (now - a.startedAt) / a.duration;
      pose = sampleDeployMotion(progress, a.kind);
      propId = a.id;
    } else if (this.visualReloadActive(now) && !(this.aiming || this.manualAiming)) {
      const def = weaponById(this.weaponId);
      const boltCycling = this.weaponId==="sniper_scout" && !this.reloading && now<this.boltActionUntil;
      const style = boltCycling ? "bolt_action" :
        reloadMotionFor(this.weaponId, def.category, def.special?.kind);
      const actionStart = boltCycling ? this.boltActionStartedAt : this.reloadStartedAt;
      const actionDuration = boltCycling ? 1050 : this.reloadDurationMs;
      progress = (now - actionStart) / Math.max(1, actionDuration);
      pose = sampleReloadMotion(progress, style, this.fpShellContacts ?? undefined,
        this.shellSequenceFor(style));
      propId = style;
    }

    // The offhand is present every frame for guns and an intact shield.
    // Melee holds stay one-handed, except during an equipment action.
    hand.visible = this.alive && visibleWeapon && (restMode !== "none" || !!pose);
    prop.visible = this.alive && visibleWeapon && !!pose?.propVisible;
    if (!hand.visible) {
      this.poseFirstPersonArm(); // hide the entire sleeve too
      return;
    }
    if (!pose) {
      hand.position.copy(restPosition);
      hand.quaternion.copy(restRotation);
      this.poseFirstPersonArm(restPosition,restRotation);
      return;
    }
    this.ensureFirstPersonProp(propId);
    if (this.equipmentAction) {
      // Equipment is a separate object and must never inherit gun sizing.
      prop.scale.setScalar(1);
      hand.position.set(...pose.hand);
      prop.position.set(...pose.prop);
    } else {
      // Legacy magazine/bolt tracks were authored against a 1.20-scale gun.
      // They must scale with the new gun body to stay on its action and mag
      // well; receiver-local shotgun shell contacts are ALREADY scaled.
      const contactScale=propId==="shell" ? 1
        : this.vmScale/FIRST_PERSON_COMPACT_SCALE;
      placeFirstPersonActionTarget(hand.position,pose.hand,this._vmTotalQuat,
        offsetX,offsetY,offsetZ,contactScale);
      placeFirstPersonActionTarget(prop.position,pose.prop,this._vmTotalQuat,
        offsetX,offsetY,offsetZ,contactScale);
      prop.scale.setScalar(this.vmScale/FIRST_PERSON_COMPACT_SCALE);
    }
    hand.rotation.set(pose.handRoll * .25, 0, pose.handRoll);
    prop.rotation.set(0, 0, pose.handRoll * .6);
    if (this.visualReloadActive(now) && !this.equipmentAction) {
      hand.quaternion.premultiply(this._vmTotalQuat);
      prop.quaternion.premultiply(this._vmTotalQuat);
    }
    const blend = pose.armWeight ?? supportActionWeight(progress);
    if (restMode !== "none") {
      hand.position.lerp(restPosition, 1 - blend);
      hand.quaternion.slerp(restRotation, 1 - blend);
    }
    this.poseFirstPersonArm(restPosition,restRotation,blend);
  }

  // ADS presents a proper shouldered firing stance: bring the physical sight
  // (rear notch / optic centre) onto the camera's eye line, while keeping the
  // receiver and magazine below it. Weapons without a physical sight retain a
  // conservative low-body pose so their geometry does not cover the aim point.
  // Hipfire stays offset to the right; on touch devices it is slightly more central
  // so the weapon remains clear of the bottom-right action buttons.
  private positionViewmodel() {
    this.updateSpecialAttachmentVisuals(performance.now());
    // Handoff at the midpoint, with the old weapon already out of view.
    // Gameplay weaponId/stats/readiness were switched by the caller immediately.
    if (this.swapViewmodelPending &&
        performance.now() - this.swapAnimAt >= WEAPON_SWAP_VISUAL_MS * WEAPON_SWAP_HANDOFF) {
      this.swapViewmodelPending = false;
      this.buildViewmodel(); // positions the new model and returns here once
      return;
    }
    if(this.currentSlot==="wonder"&&wonderFinishById(this.wonderSkinId)&&this.weaponMat){
      const t=performance.now()*.001,finish=wonderFinishById(this.wonderSkinId)!;
      const material=this.weaponMat as unknown as THREE.MeshBasicMaterial;
      const pulse=.83+Math.sin(t*3.2)*.09+Math.sin(t*.8)*.05;
      if(this.prestigeTexture){
        updateWonderFinishTexture(this.prestigeTexture,finish.id,t);
        material.color.setRGB(pulse,pulse,pulse);
      }else{
        // Graceful fallback for browsers without Canvas2D.
        material.color.set(finish.color).multiplyScalar(pulse);
      }
    }
    if (this.prestigeTexture && !(this.currentSlot==="wonder"&&wonderFinishById(this.wonderSkinId))) {
      const t = performance.now() * .001;
      this.prestigeTexture.offset.set(t * .045 % 1, t * .015 % 1);
    }
    // Weapon sits on the player's RIGHT side (positive X in camera-local space),
    // like every classic FPS viewmodel. Desktop uses a stronger rightward offset;
    // mobile uses a smaller rightward offset so it doesn't sit under the
    // bottom-right action buttons.
    // Pull resized long guns closer in hipfire without altering mesh scale.
    // The shared vmOffset keeps the offhand, reload, recoil and muzzle in sync.
    const hipPull = firstPersonHipPull(this.vmScale);
    const hipTarget=this.bayonetChargeActive?{x:.08,y:-.10,z:-.72}:this.viewmodelAkimbo?{x:0,y:-.23,z:-.51+hipPull}
      :this.touchMode?{x:.22,y:-.20,z:-.50+hipPull}
      :{x:.30,y:-.18,z:-.48+hipPull};
    // The HUD reticle and ballistic aim stay at the exact camera centre.
    // During ADS, the weapon's physical sight is aligned to that same point;
    // magnified optics transition to the HUD scope overlay to keep the view clear.
    const visualWeaponId = this.viewmodelWeaponId || this.weaponId;
    const wDef = weaponById(visualWeaponId);
    const isMagnifiedSight = this.sightDef.type === "acog" || this.sightDef.type === "hunter" ||
      this.sightDef.type === "thermal" || this.sightDef.type === "nvg" || this.sightDef.type === "sniper_scope" ||
      this.sightDef.type === "rangefinder" || this.sightDef.type === "hybrid";
    // A sniper using iron sights must use the same close, unobstructed iron-sight
    // framing as other weapons. The old category-only check retained the scope
    // camera distance after the Hunting Rifle's default scope was replaced.
    const isSniperScoped = wDef.category === "sniper" && this.adsProgress > 0.5 && isMagnifiedSight;
    const receiverHeight = (WEAPON_VISUALS[visualWeaponId]?.receiver?.[1] ?? .18)
      * (this.vmScale/FIRST_PERSON_COMPACT_SCALE);
    const clearance=adsClearance(wDef,this.sightDef.type,receiverHeight);
    // Sight geometry is authored in weapon-local units and then scaled with the
    // complete viewmodel. Cancel that exact mounted height so the rear aperture /
    // optic centre sits on screen centre instead of leaving the weapon down at chest
    // level. Iron sights have a small raised notch above their mount; Bastion uses
    // its separately authored rear-sight coordinate.
    const sightMountHeight=adsClearance(wDef,this.sightDef.type,
      WEAPON_VISUALS[visualWeaponId]?.receiver?.[1] ?? .18).sightMountY*this.vmScale;
    // Alignment uses the *risen* axis: raising the sight rather than shrinking
    // the gun is what keeps the body out of the picture, because the whole rigid
    // model then sits that much lower under the eye.
    const sightRiser=sightRiserHeight(visualWeaponId,this.sightDef.type)*this.vmScale;
    // Irons put the AIM LINE on the crosshair, so the blade tip lands a fixed
    // slice of screen height under the reticle instead of through it (the Wasp
    // PDW's front post used to swallow the whole crosshair). The aim line is
    // measured from the tip that buildViewmodel captured, so it follows the
    // weapon's real muzzle distance and the current FOV.
    const ironAimLine = this.sightDef.type === "iron" && this.ironBladeTipY !== null
      ? ironAimLineLocal({
          tipY: this.ironBladeTipY,
          depth: this.ironBladeDepth,
          vmScale: this.vmScale,
          fov: this.camera.fov,
        })
      : null;
    const sightCenterHeight = ironAimLine !== null
      ? ironAimLine*this.vmScale
      : sightMountHeight+sightRiser;
    const adsBodyY=this.sightMesh ? -sightCenterHeight : clearance.bodyY;
    const adsTarget = isMagnifiedSight || isSniperScoped
      ? { x: 0, y: adsBodyY, z: -.24 }
      : { x: 0, y: adsBodyY, z: -.43 };
    // Rigid ADS: the optic has a real mount, not a screen-space sight lift.
    // Sprint pose: weapon lowered + tilted inward (tucked run stance).
    const sprintTarget = this.bayonetChargeActive ? {x:.08,y:-.10,z:-.72} : this.viewmodelAkimbo ? {x:0,y:-.38,z:-.40} : { x: 0.32, y: -0.32, z: -0.40 };
    // Melee is a one-handed upright hold on the right, not a rifle held below
    // the camera. This also exposes the hammer/axe head during idle movement.
    const meleePose = this.touchMode ? { x: 0.25, y: -0.11, z: -0.47 } : { x: 0.35, y: -0.085, z: -0.49 };
    // Alternating fire mode is a POSE change, not only a HUD label. A rifle with
    // the MGL-1 or the smoke launcher rolled onto its alternate round is canted
    // inward and pushed toward the centre so the under-barrel tube leads the
    // sight picture — the same read Battlefield / Infinite Warfare give when a
    // launcher is brought up instead of the primary muzzle.
    const alternateFirePose = this.specialFireMode && !this.aiming ?
      {x:hipTarget.x-.09,y:hipTarget.y+.035,z:hipTarget.z+.03} : null;
    let target = wDef.category === "melee" ? meleePose : (this.aiming ? adsTarget : hipTarget);
    if(alternateFirePose)target=alternateFirePose;
    if(this.weaponId===RIOT_SHIELD_ID)target=this.shieldRaised()?{x:.4,y:-.6,z:-.35}:hipTarget;
    this.updateRiotModels();
    // Subtle head-bob while moving on the ground (skipped while aiming for stability).
    let bobY = 0;
    if (!this.controls.reducedMotion && !this.aiming && this.onGround && this.vel.lengthSq() > 1) {
      bobY = Math.sin(performance.now() * 0.012) * 0.012 * swayMultiplier(this.activePerkId);
    }
    // ---- Sprint sway: weapon sways left/right + bobs while sprinting ----
    let sprintSwayX = 0, sprintSwayY = 0, sprintPitch = 0, sprintRoll = 0;
    if (this.sprinting) {
      target = sprintTarget;
      const sway = this.controls.reducedMotion?0:Math.sin(this.sprintPhase);
      const sway2 = this.controls.reducedMotion?0:Math.sin(this.sprintPhase + Math.PI);
      sprintSwayX = sway * 0.05 * swayMultiplier(this.activePerkId);        // 5cm side-to-side
      sprintSwayY = Math.abs(sway2) * 0.04 * swayMultiplier(this.activePerkId);  // vertical bob (always positive — weapon pumps)
      sprintPitch = this.bayonetChargeActive ? 0.06 : -0.25; // thrust forward during charge
      sprintRoll = sway * 0.10 * swayMultiplier(this.activePerkId);         // weapon cants with the sway
    }
    // ---- Holster outgoing weapon, then draw incoming (cosmetic 450ms) ----
    let swapX = 0, swapY = 0, swapZ = 0, swapPitch = 0, swapRoll = 0;
    let swapActive = false;
    if (this.swapAnimAt) {
      const age = performance.now() - this.swapAnimAt;
      if (age < WEAPON_SWAP_VISUAL_MS) {
        swapActive = true;
        const pose = sampleWeaponSwapMotion(age / WEAPON_SWAP_VISUAL_MS);
        swapX = pose.x; swapY = pose.y; swapZ = pose.z;
        swapPitch = pose.pitch; swapRoll = pose.roll;
      } else {
        this.swapAnimAt = 0;
      }
    }
    // ---- Issue 4: ADS resets during weapon swap ----
    // While the swap animation is active, FORCE aiming off so the player exits
    // ADS before the new weapon is drawn. This prevents the jarring effect of
    // staying scoped while the gun changes underneath. The adsProgress smoothing
    // (below) will rapidly decay to 0 during the swap, and the ADS target
    // position is overridden by the hip position so the gun dips from hip, not
    // from ADS.
    if (swapActive) {
      this.manualAiming = false;
      target = hipTarget;  // dip from the hip position, not ADS
    }
    // Interpolate the camera-local offset. During a swap, use a faster lerp so
    // the weapon snaps down quickly (the dip should feel responsive, not floaty).
    // Quick-Ready recovers from the lowered sprint pose faster; other grips
    // retain the normal viewmodel smoothing and weapon-swap animation.
    const quickReadyRaise=sprintRecoveryAdsRate(performance.now(),this.lastSprintAt,
      this.getCurrentAttachments().grip)>12;
    const lerpRate = swapActive ? 0.4 : quickReadyRaise ? 0.43 : 0.25;
    const tasered=this.alive && isTaserAdsBlocked(this.equipmentAdsBlockedUntil,performance.now());
    const twitchTime=performance.now()*0.001;
    // Subtle high-frequency hand tremor, separate from recoil or sprint motion.
    const taserSwayX=tasered?0.028*Math.sin(twitchTime*21)+0.014*Math.sin(twitchTime*37):0;
    const taserSwayY=tasered?0.018*Math.sin(twitchTime*29+1.4):0;
    this.vmOffset.x += (target.x + sprintSwayX + swapX + taserSwayX - this.vmOffset.x) * lerpRate;
    this.vmOffset.y += (target.y + bobY + sprintSwayY + swapY + taserSwayY - this.vmOffset.y) * lerpRate;
    this.vmOffset.z += (target.z + swapZ - this.vmOffset.z) * lerpRate;

    // ---- First-person reload and equipment poses (v6) ----
    let reloadDipY=0,reloadPitch=0,reloadRoll=0;
    let hideFixedMagazine=false;
    const now=performance.now();
    // 0 = ordinary firing grip, 1 = full reload pose. A raised sight drives the
    // target to 0 so the reload animation stops instead of fighting the ADS.
    //
    // The pose is a WEIGHTED blend in both directions. It used to snap to 1 on
    // the first reloading frame (weight target === 1 applied the whole pose
    // instantly), which read as the weapon kicking itself up several degrees the
    // instant R was pressed. Approach and release now share one time-based
    // ramp: ~0.11 s in, ~0.16 s out. No gameplay timing changes.
    const reloadPoseWeightTarget = !this.reloading || this.aiming || this.manualAiming ? 0 : 1;
    const reloadPoseRate = reloadPoseWeightTarget === 0 ? 0.22 : 0.30;
    this.reloadPoseWeight += (reloadPoseWeightTarget - this.reloadPoseWeight) * reloadPoseRate;
    if (this.reloadPoseWeight < 0.002) this.reloadPoseWeight = 0;
    if (this.reloadPoseWeight > 0.998) this.reloadPoseWeight = 1;

    if (this.equipmentAction) {
      const a=this.equipmentAction;
      const pose=sampleDeployMotion((now-a.startedAt)/a.duration,a.kind);
      reloadDipY=pose.dip;reloadPitch=pose.pitch;reloadRoll=pose.roll;
    } else if(this.visualReloadActive(now)&&!this.viewmodelAkimbo){
      const def=weaponById(this.weaponId);
      const boltCycling=this.weaponId==="sniper_scout"&&!this.reloading&&now<this.boltActionUntil;
      const style=boltCycling?"bolt_action":reloadMotionFor(this.weaponId,def.category,def.special?.kind);
      const actionStart=boltCycling?this.boltActionStartedAt:this.reloadStartedAt;
      const actionDuration=boltCycling?1050:this.reloadDurationMs;
      // The support arm/live-prop track is gated separately from the weapon dip.
      // Without this, ADS visually stops the gun dipping but the arm keeps
      // feeding shells, so the hand detaches from the grip during the interruption.
      const pose=sampleReloadMotion((now-actionStart)/Math.max(1,actionDuration),
        style,this.fpShellContacts??undefined,this.shellSequenceFor(style));
      // The pose ramps in and out with the weight, so the weapon eases into the
      // reload stance instead of jumping into it. While ADS interrupts the
      // reload the weight drains to 0 and the gun stays in the firing grip while
      // the support hand finishes.
      const w=this.reloadPoseWeight;
      reloadDipY=pose.dip*w;reloadPitch=pose.pitch*w;reloadRoll=pose.roll*w;
      hideFixedMagazine=pose.hideFixedMagazine&&w>=1;
    }

    // Weapon-specific strike: stabbing, vertical chopping, horizontal axe,
    // or overhead hammer. The same pose and timer are used by F quick melee.
    let meleeSwingPitch=0,meleeSwingRoll=0,meleeSwingYaw=0;
    let meleeSwingX=0,meleeSwingY=0,meleeSwingZ=0;
    if(this.meleeSwingAt){
      const age=performance.now()-this.meleeSwingAt;
      if(age<this.meleeSwingDur){
        if(this.weaponId==="wonder_seismic"){
          const t=age/this.meleeSwingDur,impact=Math.sin(Math.PI*Math.min(1,t/.65));
          meleeSwingPitch=-.65*impact;
          meleeSwingY=-.36*impact;
          meleeSwingZ=-.24*impact;
        }else{
          const pose=meleeSwingPose(this.weaponId,age/this.meleeSwingDur);
          meleeSwingPitch=pose.pitch;meleeSwingRoll=pose.roll;meleeSwingYaw=pose.yaw;
          meleeSwingX=pose.x;meleeSwingY=pose.y;meleeSwingZ=pose.z;
        }
      }else this.meleeSwingAt=0;
    }

    // Cosmetic firing kick on the model itself.
    //
    // While the sights are up, the weapon pivots around the grip, so ANY model
    // pitch throws the muzzle up through the optic and the player's own sight
    // picture (worse on long receivers, where the muzzle is far from the
    // pivot). Gameplay recoil is untouched — this only damps the rigid-body
    // model motion so the reticle stays readable: 22% for every aimed weapon,
    // 34% for the compact automatics that previously read as a "punch".
    const adsViewmodelPitchFactor = !this.aiming ? 1 :
      ["smg","pdw","assault","lmg"].includes(wDef.category) ? 0.34 : 0.22;
    // Rearward kick is damped the same way while aiming: it walks the model
    // toward the lens, which is what makes the optic swell into the screen.
    const adsViewmodelTravelFactor = this.aiming ? 0.45 : 1;
    // Apply the offset (+ recoil kick-back + reload dip + sprint sway) to each viewmodel part.
    // Parts are direct children of the camera, so their local position is camera-local.
    // ---- Melee hold pose ----
    // Each melee weapon is carried its own way now (see melee-styles.ts): an
    // upright blade over the fist for the machete and axe, a point-forward grip
    // for the knife, and a two-handed carry for the sledge. `meleeHold` is the
    // rigid offset the swing pose is layered on top of.
    const isMeleeWeapon = wDef.category === "melee";
    const meleeHold = isMeleeWeapon ? meleeHoldPose(this.weaponId) : null;
    const ox = this.vmOffset.x + meleeSwingX + (meleeHold?.x ?? 0);
    const oy = this.vmOffset.y + reloadDipY + meleeSwingY + (meleeHold?.y ?? 0);
    const oz = this.vmOffset.z + this.vmRecoilZ * adsViewmodelTravelFactor + meleeSwingZ + (meleeHold?.z ?? 0);
    // ---- Rigid pivot rotation ----
    // The weapon should rotate as a single rigid body around the grip (the player's
    // right hand). Previously each part rotated around its OWN local origin, which
    // caused the muzzle to swing away from the barrel during sprint/reload (the
    // muzzle is 0.6 units forward of the grip — rotating around its own center
    // translated it visually off the barrel). Now we rotate each part's POSITION
    // around the grip pivot AND apply the same rotation to the part itself — net
    // effect: the whole weapon rotates together.
    const pivotX = 0, pivotY = -0.11, pivotZ = 0.12;  // grip position (camera-local)
    const fanHammerViewmodelActive=isFanHammer(this.weaponId,this.getCurrentAttachments().grip);
    // Fanning is a firing pose, not an idle/aim pose. Stop it immediately when
    // a reload, sprint, death or other action prevents the revolver from firing.
    const fanHammerAnimating=fanHammerViewmodelActive &&
      ((this.fanHammerDown && this.pointerLocked) ||
       ((this.touchMode||this.controllerActive) && this.touchAiming)) &&
      !this.reloading && !this.sprinting && this.alive && !this.equipmentAction &&
      this.ammoInMag>0 && !this.matchEnded;
    const fanAnim=fanHammerAnimating && !this.controls.reducedMotion ? Math.sin(now*.036)*.12 : 0;
    const fanRoll=fanHammerAnimating && !this.controls.reducedMotion ? Math.sin(now*.036+Math.PI/2)*.07 : 0;
    const totalRotX = reloadPitch + this.vmRecoilPitch * adsViewmodelPitchFactor + sprintPitch + meleeSwingPitch + swapPitch + (meleeHold?.pitch ?? 0) + fanAnim +
      (tasered?0.035*Math.sin(twitchTime*24.5):0);
    const totalRotZ = reloadRoll + sprintRoll + meleeSwingRoll + swapRoll + fanRoll + (meleeHold?.roll ?? 0) +
      (tasered?0.045*Math.sin(twitchTime*18.2+0.7):0);
    // Compute ONE quaternion for the complete weapon. The same quaternion must
    // rotate both each part's centre (around the grip) AND its orientation.
    // Euler XYZ composes X*Z; the old hand-written coordinates composed Z*X,
    // so parts diverged whenever reload pitch and roll were both non-zero.
    this._vmTotalQuat.setFromEuler(this._vmTotalEuler.set(totalRotX, meleeSwingYaw + (meleeHold?.yaw ?? 0), totalRotZ, "XYZ"));
    // ---- Issue d fix: Sights get in the way ----
    // The sight meshes (scope tube, iron sight ring/post, red dot window) are
    // SOLID 3D objects. If visible during ADS, they block the camera's center
    // and prevent the player from seeing the target. The fix:
    // 1. Hide the sight mesh EARLY in the ADS transition (adsProgress > 0.15)
    //    for ALL sight types — the HUD reticle/scope overlay takes over for
    //    aiming (always at exact screen center). Previously the threshold was
    //    0.4, which let the sight mesh cross the camera centerline during the
    //    transition and temporarily block the view.
    // 2. For scoped weapons (magnified + sniper) at full ADS (adsProgress > 0.5),
    //    hide the ENTIRE viewmodel so nothing blocks the scope view. The HUD
    //    scope overlay (vignette + reticle) handles the entire visual. This
    //    replaces the old behavior where the sniper scope tube stayed visible
    //    but was positioned below the camera (appearing as a solid object at
    //    the bottom of the screen instead of something to look through).
    const hideSightDuringADS = !clearance.sightVisible && this.adsProgress > 0.15;
    const hideEntireViewmodel = !this.reloading && !this.equipmentAction && (isSniperScoped || (isMagnifiedSight && this.adsProgress > 0.5));
    const quickMeleeActive = this.updateQuickMeleeModel(now);
    for (const p of this.vmParts) {
      if(p.obj.name==="weapon_charm")swingWeaponCharm(p.obj,now);
      if (quickMeleeActive || hideEntireViewmodel || !!this.mechActive ||
          (this.viewmodelAkimbo && !!this.equipmentAction && p.obj.userData.akimboHand==="left")) {
        // Scoped ADS: hide everything. The HUD scope overlay handles the visual.
        p.obj.visible = false;
        continue;
      }
      p.obj.visible = !hideFixedMagazine || !p.obj.userData.fpMagazine;
      // Start at this part's immutable rest position every frame (never add to
      // last frame's animated position). Rotate about the common weapon grip,
      // then add the shared ADS/recoil/reload translation.
      p.obj.position.copy(p.base).multiplyScalar(this.vmScale);
      p.obj.position.x -= pivotX;
      p.obj.position.y -= pivotY;
      p.obj.position.z -= pivotZ;
      p.obj.position.applyQuaternion(this._vmTotalQuat);
      p.obj.position.x += pivotX + ox;
      p.obj.position.y += pivotY + oy;
      p.obj.position.z += pivotZ + oz;
      // Compose the part's resting orientation with EXACTLY the same rotation
      // used for its position. This preserves barrel, optic, and grip alignment.
      p.obj.quaternion.copy(this._vmTotalQuat).multiply(p.baseQuat);
      if(p.obj.name==="wonder_ripper_carried_saw")p.obj.rotateY(now*.019);
      const akimboSide=p.obj.userData.akimboHand as AkimboHand|undefined;
      if(this.viewmodelAkimbo&&akimboSide){
        const sign=akimboSide==="left"?-1:1;
        const swapAge=this.swapAnimAt?Math.max(0,Math.min(1,(now-this.swapAnimAt)/WEAPON_SWAP_VISUAL_MS)):1;
        const cross=this.swapAnimAt&&swapAge<1
          ?akimboCrossDrawAmount(this.swapViewmodelPending
            ?Math.min(1,swapAge/WEAPON_SWAP_HANDOFF)
            :Math.max(0,(swapAge-WEAPON_SWAP_HANDOFF)/(1-WEAPON_SWAP_HANDOFF)),
            !this.swapViewmodelPending):0;
        // Opposite-side holsters: left hand crosses right, right hand crosses left.
        p.obj.position.x-=sign*.54*cross;
        p.obj.position.y-=.49*cross;
        p.obj.position.z+=.12*cross;
        let extraPitch=this.akimboKick[akimboSide]*.22;
        let extraRoll=-sign*this.akimboKick[akimboSide]*.13;
        if(this.reloading){
          // Both guns, gloves, sleeves and mounted attachments drop out of frame
          // together; they are reloaded offscreen, then raised in unison.
          const dip=akimboReloadDip((now-this.reloadStartedAt)/Math.max(1,this.reloadDurationMs));
          p.obj.position.y-=dip*1.18;
          p.obj.position.z+=dip*.13;
          extraPitch+=dip*.18;
          extraRoll+=sign*dip*.055;
        }
        this.akimboPoseQuat.setFromEuler(this.akimboPoseEuler.set(extraPitch,0,extraRoll,"XYZ"));
        this.akimboPosePivot.set(ox+sign*(wDef.category==="shotgun"?.50:.34),oy-.11,oz+.12);
        p.obj.position.sub(this.akimboPosePivot).applyQuaternion(this.akimboPoseQuat).add(this.akimboPosePivot);
        p.obj.quaternion.premultiply(this.akimboPoseQuat);
        if(this.weaponId==="shotgun_br"&&p.obj.name==="weapon_pump_foregrip"){
          // Independent receiver cycling: each pump follows its own last shot.
          p.obj.translateZ(akimboPumpStroke(now-this.akimboLastHandShot[akimboSide])*.15*this.vmScale);
        }
      }
      if(p.obj.userData.fpRevolverCylinder && this.weaponId==="pistol_bastion"){
        const fraction=this.reloading?(now-this.reloadStartedAt)/Math.max(1,this.reloadDurationMs):1;
        const frame=bastionReloadFrame(this.viewmodelAkimbo ? 0 : fraction);
        if(this.reloading&&!this.viewmodelAkimbo){
          // Swing sideways in the weapon's own right/left axis. Never yaw the
          // cylinder: the chamber bores remain PARALLEL to the barrel.
          const side=this._vmRevolverSide.set(1,0,0).applyQuaternion(this._vmTotalQuat);
          p.obj.position.addScaledVector(side,BASTION_CYLINDER_OPEN_X*this.vmScale*frame.open);
        }
        for(const component of p.obj.children){
          const index=component.userData.fpRevolverCartridgeIndex;
          if(typeof index==="number"){
            // During a reload, empty chambers become visible first; six rounds
            // then approach the open breech and seat along Z. Outside a reload,
            // chambers reflect exactly how many rounds remain.
            component.visible=this.viewmodelAkimbo&&akimboSide
              ? index<this.akimboAmmo[akimboSide]
              : this.reloading ? frame.cartridgesVisible : index<this.ammoInMag;
            component.position.z=BASTION_CARTRIDGE_SEATED_Z+
              (this.reloading&&!this.viewmodelAkimbo ? BASTION_CARTRIDGE_TRAVEL_Z*(1-frame.insertion) : 0);
          } else if(component.userData.fpRevolverYoke){
            component.visible=this.reloading&&!this.viewmodelAkimbo && frame.open>.01;
            component.position.x=.085*frame.open;
            component.scale.x=frame.open;
          }
        }
      }
      p.obj.scale.copy(p.baseScale).multiplyScalar(this.vmScale);
    }
    // Open iron and reflex frames remain physically visible in ADS.
    // Only magnified HUD optics are hidden to prevent the solid tube blocking view.
    if (this.sightMesh) {
      this.sightMesh.visible = !quickMeleeActive && !hideEntireViewmodel && !hideSightDuringADS;
    }
    // Solve the offhand's grip with the EXACT rigid-body transform that moved
    // each weapon part (including recoil, sprint, swapping, reload and ADS).
    // Unlike a screen-space approximation, its palm cannot drift off the gun.
    this.fpRestHand.copy(this.fpSupportGrip).multiplyScalar(this.vmScale);
    this.fpRestHand.x -= pivotX;
    this.fpRestHand.y -= pivotY;
    this.fpRestHand.z -= pivotZ;
    this.fpRestHand.applyQuaternion(this._vmTotalQuat);
    this.fpRestHand.x += pivotX + ox;
    this.fpRestHand.y += pivotY + oy;
    this.fpRestHand.z += pivotZ + oz;
    this.renderFirstPersonAction(now, !hideEntireViewmodel && !quickMeleeActive, this.fpRestHand, ox, oy, oz);
    // Match-finale rendering does not run the ordinary dead-player early
    // return; never resurrect the weapon/left sleeve on a fatal final hit.
    if(!this.alive) hideFirstPersonRigOnDeath(this.vmParts,this.fpActionHand,
      this.fpActionProp,this.fpSupportArm?.root ?? null);
  }

  // ---- Laser indicator ----
  // The laser belongs to the CURRENT weapon, never to the player globally.
  private rebuildLaserIndicator() {
    if (this.laserBeam) {
      this.scene.remove(this.laserBeam);
      this.laserBeam.geometry.dispose();
      (this.laserBeam.material as THREE.Material).dispose();
      this.laserBeam = null;
    }
    if (this.laserDot) {
      this.scene.remove(this.laserDot);
      this.laserDot.geometry.dispose();
      (this.laserDot.material as THREE.Material).dispose();
      this.laserDot = null;
    }
    for(const obj of [this.akimboLeftLaserBeam,this.akimboLeftLaserDot]){
      if(!obj)continue;
      this.scene.remove(obj);
      if(obj instanceof THREE.Line){
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }else{
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    }
    this.akimboLeftLaserBeam=null;this.akimboLeftLaserDot=null;
    this.buildLaserIndicator();
  }

  // Builds a thin red line + dot mesh emitted by the mounted projector.
  // Visible only when a laser sight is equipped (sight slot OR grip slot laser).
  private buildLaserIndicator() {
    const hasLaser = this.sightDef.type === "laser" || this.getCurrentAttachments().grip === "grip_laser";
    if (!hasLaser) return;
    // The beam: a thin line starting at each physical projector.
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.55 });
    this.laserBeam = new THREE.Line(geo, mat);
    this.laserBeam.frustumCulled = false;
    this.scene.add(this.laserBeam);
    // The dot at the impact point: a small bright sphere.
    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0.85 })
    );
    this.laserDot.frustumCulled = false;
    this.scene.add(this.laserDot);
    if(this.viewmodelAkimbo){
      this.akimboLeftLaserBeam=new THREE.Line(
        this.laserBeam.geometry.clone(),
        (this.laserBeam.material as THREE.LineBasicMaterial).clone());
      this.akimboLeftLaserBeam.frustumCulled=false;
      this.scene.add(this.akimboLeftLaserBeam);
      this.akimboLeftLaserDot=new THREE.Mesh(
        this.laserDot.geometry.clone(),
        (this.laserDot.material as THREE.MeshBasicMaterial).clone());
      this.akimboLeftLaserDot.frustumCulled=false;
      this.scene.add(this.akimboLeftLaserDot);
    }
  }

  // Each laser traces along its own weapon's bore axis. In Akimbo, the two
  // revolvers rotate/reload independently, so they must NOT share a target.
  private updateLaserIndicator() {
    if (!this.laserBeam || !this.laserDot) return;
    this.updateOneLaserIndicator(
      this.laserBeam, this.laserDot, this.laserEmitter, this.muzzleFlash.visible,
    );
    if (this.akimboLeftLaserBeam && this.akimboLeftLaserDot) {
      this.updateOneLaserIndicator(
        this.akimboLeftLaserBeam, this.akimboLeftLaserDot,
        this.akimboLeftLaserEmitter, !!this.akimboLeftFlash?.visible,
      );
    }
  }

  private updateOneLaserIndicator(
    beam: THREE.Line, dot: THREE.Mesh, emitter: THREE.Object3D | null,
    weaponVisible: boolean,
  ) {
    if (!this.alive || !emitter || !weaponVisible || this.mechActive ||
        (this.viewmodelAkimbo && this.reloading)) {
      beam.visible = false;
      dot.visible = false;
      return;
    }
    beam.visible = true;
    dot.visible = true;
    // The emitter is parented to the animated optic or underbarrel mount.
    // Its forward axis inherits ADS, sway, recoil and reload pitch/roll, so
    // the beam naturally sweeps away from the reticle as the gun moves.
    const { origin, direction } = weaponLaserRay(emitter);
    const dir: Vec3 = [direction.x, direction.y, direction.z];
    // Trace from the projected ray itself, never from the camera crosshair.
    let maxT = this.eff.range;
    for (const cov of this.map.cover) {
      const t = rayBox([origin.x, origin.y, origin.z], dir, cov.pos, cov.size);
      if (t !== null && t >= 0 && t < maxT) maxT = t;
    }
    for (const c of this.combatants.values()) {
      if (!c.alive || c.id === this.selfId) continue;
      if (!isFreeForAllMode(this.opts.mode) && c.team === this.opts.team) continue;
      const hit = rayCombatantHit([origin.x, origin.y, origin.z], dir, c.pos);
      if (hit && hit.t >= 0 && hit.t < maxT) maxT = hit.t;
    }
    const endpoint = origin.clone().addScaledVector(direction, maxT);
    const positions = beam.geometry.getAttribute("position") as THREE.BufferAttribute;
    positions.setXYZ(0, origin.x, origin.y, origin.z);
    positions.setXYZ(1, endpoint.x, endpoint.y, endpoint.z);
    positions.needsUpdate = true;
    beam.geometry.computeBoundingSphere();
    dot.position.copy(endpoint);
    (dot.material as THREE.MeshBasicMaterial).opacity =
      0.7 + 0.3 * Math.sin(performance.now() * 0.012);
  }

  /** Independent first-person quick-melee prop. Does not change the weapon slot,
   * active ammunition, attachment state, or multiplayer weapon identity. */
  private createQuickMeleeModel() {
    // Exactly the same weapon-specific meshes as slot 3; F only overlays
    // this independent model during the attack, without swapping loadouts.
    const group=new THREE.Group();
    const skin=weaponSkinById(this.opts.loadout.meleeWeaponSkinId??"default");
    const metal=new THREE.MeshStandardMaterial({
      color:this.orbitalWeaponActive?0xb578ff:(skin.id==="default"?0xb5c6d2:skin.color),
      emissive:skin.emissive??0x000000,
      emissiveIntensity:skin.emissive?.25:0,metalness:.76,roughness:.32,
    });
    const grip=new THREE.MeshStandardMaterial({color:0x323f47,metalness:.3,roughness:.78});
    buildMeleeWeaponParts(this.meleeWeaponId,metal,grip,(part,x,y,z)=>{
      part.position.set(x,y,z);group.add(part);
    });
    group.visible=false;
    this.camera.add(group);
    this.quickMeleeModel=group;
  }
  private updateQuickMeleeModel(now: number): boolean {
    if (!this.quickMeleeModel) return false;
    const progress = (now - this.quickMeleeFeedbackAt) / this.meleeSwingDur;
    const active = this.quickMeleeFeedbackAt > 0 && progress >= 0 && progress < 1;
    const bash=this.weaponId===RIOT_SHIELD_ID && this.riotShieldHp>0;
    this.quickMeleeModel.visible = active && this.alive && !bash;
    if (active) {
      const pose=meleeSwingPose(this.meleeWeaponId,progress);
      this.quickMeleeModel.position.set(.37+pose.x,-.3+pose.y,-.56+pose.z);
      this.quickMeleeModel.rotation.set(.95+pose.pitch,pose.yaw,-.55+pose.roll);
    }
    return active && !bash;
  }

  // ---- Input ----
  private setupInput() {
    // Detect touch devices — they use on-screen controls instead of pointer lock.
    this.touchMode = typeof window !== "undefined" &&
      ("ontouchstart" in window || (navigator as any).maxTouchPoints > 0 ||
        (window.matchMedia && window.matchMedia("(pointer: coarse)").matches));

    const canvas = this.renderer.domElement;
    const signal=this.inputAbort.signal;
    const on=(target:EventTarget,type:string,handler:(e:any)=>void)=>target.addEventListener(type,handler,{signal});
    canvas.tabIndex = 0;
    canvas.style.outline = "none";
    on(canvas, "click", () => {
      // Resume the audio context on first user gesture (browsers block audio
      // until a gesture). Safe to call repeatedly — no-op if already running.
      this.unlockAudio();
      if(this.controllerActive){this.clearInput();this.controllerActive=false;}
      if (this.touchMode || this.inputSuspended) return; // touch devices and menus do not use pointer lock
      if (!this.pointerLocked) canvas.requestPointerLock();
    });
    on(document, "pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === canvas;
      if(!this.pointerLocked)this.clearInput();
    });
    on(document, "mousemove", (e) => {
      if (!this.pointerLocked || this.inputSuspended) return;
      const baseSens = this.aiming ? 0.0014 : 0.0022;
      // High-zoom sights get a sensitivity reduction so the scope feels steady.
      const sightMul = this.aiming ? this.sightDef.adsSensMul : 1.0;
      // Sprinting slightly reduces look sensitivity for steadier tracking.
      const sprintMul = this.sprinting ? 0.85 : 1.0;
      const sens = baseSens * this.sensitivityMul * sightMul * (this.aiming?this.controls.adsSensitivity:1) * sprintMul;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens * (this.invertY ? -1 : 1);
      this.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch));
    });
    on(document, "mousedown", (e) => {
      if (this.touchMode || this.inputSuspended) return;
      this.unlockAudio();
      // Pointer lock sends clicks to the canvas, not to the HUD, so the death
      // screen's prompt is picked up here as well as on the button.
      if (e.button === 0 && !this.alive && this.respawnReady) { this.requestRespawn(); return; }
      if (e.button === 0) { this.mouseDown = true; this.mousePressedThisFrame = true; }
      if(e.button===2){
        if(this.mechActive){this.mechRightDown=true;this.mechRightPressed=true;}
        else if(this.isAkimboActive()){this.akimboRightDown=true;this.akimboRightPressedThisFrame=true;this.manualAiming=false;}
        else this.manualAiming=true;
      }
    });
    on(document, "mouseup", (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) {this.manualAiming = false;this.fanHammerDown=false;this.mechRightDown=false;this.akimboRightDown=false;}
    });
    on(document, "contextmenu", (e) => e.preventDefault());
    on(window, "keydown", (e) => {
      // Spectator controls must work after pointer lock is released on death.
      if(this.opts.mode==="searchdestroy"&&!this.alive&&
        (e.code==="ArrowRight"||e.code==="ArrowLeft")){
        e.preventDefault();if(!e.repeat)this.cycleSpectatorTarget(e.code==="ArrowRight"?1:-1);return;
      }
      if (this.inputSuspended || (!this.pointerLocked&&!(this.touchMode||this.controllerActive)&&!this.controllerActive)) return;
      // Death screen: the prompt reads "click or press SPACE".
      if (!this.alive && this.respawnReady && !e.repeat && (e.code === "Space" || e.code === "Enter")) { e.preventDefault(); this.requestRespawn(); return; }
      if(e.code==="KeyV"){e.preventDefault();if(!e.repeat)this.touchSpecialAction();return;}
      if(this.bayonetChargeActive){e.preventDefault();return;}
      const code=canonicalKey(this.controls.keyBindings,e.code);if(!code)return;
      // Record the edge in the browser event itself. Even a fast tap that starts
      // and ends between render frames must be eligible for jump buffering.
      if (code === "Space" && !e.repeat && !this.keys[code]) {
        this.lastJumpPressedAt = performance.now();
      }
      this.keys[code] = true;
      if (code === "KeyR" && !this.mechActive) this.startReload();
      if (code === "KeyE" && !e.repeat && (this.pointerLocked||this.touchMode)) {
        if(this.opts.mode==="searchdestroy"){e.preventDefault();this.modeInteractHeld=true;}
        else if(this.opts.mode==="frontier"){e.preventDefault();this.tryPickupNearbyWeapon();}
        else this.enterNearbyMech();
      }
      if(code==="KeyB"&&!e.repeat&&this.opts.mode==="searchdestroy"&&
        (this.pointerLocked||this.touchMode||this.controllerActive)){
        e.preventDefault();this.dropSearchDestroyBomb();
      }
      if (code === "KeyX" && !e.repeat && (this.pointerLocked||this.touchMode) && this.mechActive) {
        e.preventDefault();
        this.exitMech();
      }
      if (code === "KeyG" && !e.repeat && (this.pointerLocked || this.touchMode || this.controllerActive)) {
        e.preventDefault();
        this.useEquipment();
      }
      if (code === "KeyF" && !e.repeat && (this.pointerLocked || this.touchMode || this.controllerActive)) {
        e.preventDefault();
        this.unlockAudio();
        this.quickMelee();
      }
      if (code === "Space") e.preventDefault();
      // Weapon swap keys: 1=primary, 2=secondary, 3=melee, Q=quick-swap to last.
      if (code === "Digit1") this.swapWeapon("primary");
      if (code === "Digit2") this.swapWeapon("secondary");
      if (code === "Digit3") this.swapWeapon("melee");
      if (code === "Digit4") this.swapWeapon("wonder");
      if (code === "KeyQ" && !e.repeat) {
        e.preventDefault();
        // Q swaps between the last two distinct equipped weapons. With no
        // history yet, use primary <-> secondary (not the current slot).
        const target = quickSwapTarget(this.currentSlot, this.lastSlot);
        this.swapWeapon(target);
      }
    });
    on(window, "keyup", (e) => {
      if(e.code==="KeyE")this.setModeInteractHeld(false);
      const code=canonicalKey(this.controls.keyBindings,e.code);if(code)this.keys[code]=false;
    });
    on(window, "blur", ()=>this.clearInput());
    on(document,"visibilitychange",()=>{if(document.hidden)this.clearInput();});
    on(window, "resize", this.onResize);
  }

  /** Update all channels without reconstructing either Web Audio context. */
  setAudioMix(mix: typeof DEFAULT_AUDIO_MIX) {
    this.audioMix = { ...mix };
    this.applyAudioLevels();
  }

  /** Flashbang impairs hearing and visibility only, never movement or weapon controls.
   * Procedural sounds and weapon audio have separate outputs.
   */
  private applyAudioLevels() {
    const levels = audioGainLevels(this.audioMix);
    this.sound.setMasterVolume(levels.master * this.flashAudioFactor);
    this.sound.setFootstepVolume(levels.footsteps);
    this.sound.setChannelVolumes({ weapons: levels.weapons, combat: levels.combat, ui: levels.ui });
    this.weaponAudio.setVolume(levels.weaponOutputPercent * this.flashAudioFactor);
    this.weaponAudio.setFeedbackVolume(levels.combatOutputPercent * this.flashAudioFactor);
  }

  /** Cycle through living teammates while eliminated in Search & Destroy. */
  cycleSpectatorTarget(direction:number){
    if(this.opts.mode!=="searchdestroy"||this.alive||!direction)return;
    const targets=[...this.combatants.values()]
      .filter(c=>c.id!==this.selfId&&c.alive&&c.team===this.opts.team)
      .sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    if(!targets.length){this.spectatorTargetId=undefined;return;}
    const current=targets.findIndex(c=>c.id===this.spectatorTargetId);
    const next=current<0?(direction>0?0:targets.length-1):(current+Math.sign(direction)+targets.length)%targets.length;
    this.spectatorTargetId=targets[next].id;
    this.emitHud(performance.now());
  }
  setModeInteractHeld(held:boolean){
    if(this.modeInteractHeld&&!held&&this.opts.mode==="searchdestroy"&&this.opts.online&&this.socket?.connected)
      this.socket.emit("message",{t:"modeInteract",action:"cancel"} as C2S);
    this.modeInteractHeld=held;
  }
  /** Drop the bomb without dying; the server validates team, carrier and phase. */
  dropSearchDestroyBomb(){
    const state=this.searchDestroyState;
    if(this.opts.mode!=="searchdestroy"||!this.alive||!state||state.phase!=="live"||
      state.bomb.carrierId!==this.selfId||!this.opts.online||!this.socket?.connected)return;
    this.socket.emit("message",{t:"modeInteract",action:"drop"} as C2S);
  }
  /** Touch interaction mirrors keyboard/controller mode actions. */
  setTouchInteract(held:boolean){
    if(this.opts.mode==="searchdestroy"){this.setModeInteractHeld(held);return;}
    if(this.opts.mode==="frontier"){if(held)this.tryPickupNearbyWeapon();return;}
    if(held)this.touchInteract();
  }

  private updateModeInteraction(now:number){
    if(!this.modeInteractHeld||this.opts.mode!=="searchdestroy"||!this.opts.online||!this.socket?.connected||now-this.modeInteractSentAt<220)return;
    const state=this.searchDestroyState;if(!state||state.phase==="round_end"||state.phase==="match_end")return;
    let action:"plant"|"defuse"|"pickup"|undefined,siteId:"A"|"B"|undefined;
    if(state.bomb.status==="dropped"&&this.opts.team===state.attackerTeam)action="pickup";
    else if(state.phase==="planted"&&this.opts.team!==state.attackerTeam)action="defuse";
    else if(state.phase==="live"&&state.bomb.carrierId===this.selfId){action="plant";const sites=searchDestroySitesForMap(this.map.id,this.map.size);
      // Prefer a site the player is actually ON (radius and level); otherwise the
      // nearest one in plan, exactly as before.
      const here=sites.find(site=>insideSearchDestroySite(site,[this.pos.x,this.pos.y,this.pos.z]));
      siteId=here?.id??(Math.hypot(this.pos.x-sites[0].pos[0],this.pos.z-sites[0].pos[2])<=Math.hypot(this.pos.x-sites[1].pos[0],this.pos.z-sites[1].pos[2])?"A":"B");}
    if(action){this.socket.emit("message",{t:"modeInteract",action,siteId});this.modeInteractSentAt=now;}
  }

  private updateFlashAudio(now: number) {
    // Constructor-free engine stubs and early boot have no audio buses yet.
    if(!this.audioMix || !this.sound || !this.weaponAudio)return;
    const factor=flashAudioGain(Math.max(0,(this.equipmentFlashAudioUntil??0)-now));
    if(Math.abs(factor-(this.flashAudioFactor??1))<0.005)return;
    this.flashAudioFactor=factor;
    this.applyAudioLevels();
  }

  /** Wonder-specific module stats are computed once per loadout, never as regular attachments. */
  private adjustWonderStats(stats:EffectiveStats):EffectiveStats{
    const m=wonderModuleEffects(this.wonderWeaponId,this.wonderModuleId);
    return {...stats,damage:stats.damage*m.damageMul,range:stats.range*m.rangeMul,moveSpeed:stats.moveSpeed*m.mobilityMul};
  }

  /** Queue a saved preset for the next life. The server validates account inventory
   * before acknowledging authoritative loadout changes in online matches. */
  queueLoadout(next: LoadoutWire) {
    if (this.opts.mode === "gungame" || this.disposed) return;
    if (this.opts.online) {
      if (this.socket?.connected) this.socket.emit("message", { t: "queueLoadout", loadout: next });
    } else this.pendingLoadout = next;
  }

  queueFrontierLoadout(presetId: import("./game-mode-rules").FrontierLoadoutPresetId, next: LoadoutWire) {
    if (this.opts.mode !== "frontier" || this.disposed) return;
    if (this.opts.online) {
      if (this.socket?.connected) this.socket.emit("message", { t: "queueFrontierLoadout", presetId });
    } else this.pendingLoadout = next;
  }

  /** Apply queued kit only at spawn, never refill/change mid-life. */
  private equipQueuedLoadout() {
    const next = this.pendingLoadout;
    if (!next) return;
    this.pendingLoadout = null;
    this.opts.loadout = next;
    this.primaryWeaponId = next.weaponId;
    this.secondaryWeaponId = next.secondaryWeaponId ?? "pistol_side";
    this.meleeWeaponId = next.meleeWeaponId ?? "knife_tactical";
    this.wonderWeaponId=next.perkId==="wonder_weapon" && !!WEAPONS.find(w=>w.id===next.wonderWeaponId && w.wonder&&!w.disabled) ? next.wonderWeaponId! : "";
    this.wonderModuleId=next.wonderModuleId??"";
    this.wonderSkinId=next.wonderSkinId??"";
    this.wonderKillEffectId=next.wonderKillEffectId??"";
    this.mechActive=null;this.chronoAnchor=null;this.railChargeAt=0;this.railShotLocked=false;
    const empty = { sight: null, barrel: null, grip: null, magazine: null };
    this.primaryEff = computeEffectiveStats(weaponById(this.primaryWeaponId), next.attachments);
    this.secondaryEff = computeEffectiveStats(weaponById(this.secondaryWeaponId), next.secondaryAttachments ?? empty);
    this.meleeEff = computeEffectiveStats(weaponById(this.meleeWeaponId), empty);
    this.wonderEff=this.adjustWonderStats(computeEffectiveStats(weaponById(this.wonderWeaponId||"rifle_ar"),empty));
    this.primarySight = sightDefForType(this.primaryEff.sightType);
    this.secondarySight = sightDefForType(this.secondaryEff.sightType);
    this.meleeSight = sightDefForType(this.meleeEff.sightType);
    this.wonderSight = sightDefForType(this.wonderEff.sightType);
    this.currentSlot = next.emptyPrimary ? "secondary" : "primary"; this.lastSlot = this.currentSlot==="secondary"?"primary":"secondary";
    // Gun Game: a queued or picked-up kit refreshes the slot caches above, but it
    // must not replace the progression weapon the player is actually on. Before
    // this guard a loadout packet at spawn handed the player their own rifle
    // while the HUD still announced the tier.
    if (this.opts.mode === "gungame") {
      const tierId = this.gungameWeapons[this.gungameIndex] ?? this.gungameWeapons[0];
      this.equipWeapon(equippedWeapon({
        id: tierId, attachments: this.gungameAttachments[tierId] ?? NO_ATTACHMENTS, slot: "primary",
        ammoInMag: isThrowingKnife(tierId) ? this.throwingKnifeState.charges : undefined,
      }));
    } else {
      const activeSlot = next.emptyPrimary ? "secondary" : "primary";
      this.equipWeapon(equippedWeapon({
        id: activeSlot === "secondary" ? this.secondaryWeaponId : this.primaryWeaponId,
        attachments: activeSlot === "secondary"
          ? attachmentMap(next.secondaryAttachments) : attachmentMap(next.attachments),
        slot: activeSlot,
        ammoInMag: activeSlot === "secondary" ? this.secondaryEff.magSize : this.primaryEff.magSize,
      }));
    }
    // Every loadout change starts its selected Wonder completely drained.
    this.wonderStates.clear();
    const selected=WEAPONS.find(w=>w.id===this.wonderWeaponId);
    if(selected?.wonder && usesWonderCharges(selected))
      this.wonderStates.set(selected.id,drainedWonderCharges(selected.wonder,performance.now()));
    if(this.wonderWeaponId===RIOT_SHIELD_ID){
      this.riotShieldHp=0;this.riotShieldReadyAt=performance.now()+weaponById(RIOT_SHIELD_ID).wonder!.rechargeMs;
    }
    this.primaryAmmoInMag = this.primaryEff.magSize;
    this.secondaryAmmoInMag = this.secondaryEff.magSize;
    this.resetAkimboAmmo();
    this.throwingKnifeState=fullThrowingKnives();
    this.meleeAmmoInMag = isThrowingKnife(this.meleeWeaponId)?this.throwingKnifeState.charges:this.meleeEff.magSize;
    this.wonderAmmoInMag = this.wonderEff.magSize;
    this.ammoInMag = next.emptyPrimary ? this.secondaryAmmoInMag : this.primaryAmmoInMag;
    this.aiming = false; this.adsProgress = 0; this.manualAiming = false;
    this.reloading = false; this.equipmentAction = null;
    // A swap carries the remaining stock over (equipment.ts owns the rule); the
    // respawn path is what refills it, so the prediction can never promise a
    // charge the server has already spent — that desync cost a player both
    // charges on a single throw that then never happened.
    this.equipmentCharges = tacticalSupplyAfterKitChange(next.equipmentId, this.equipmentCharges);
    this.equipmentNextRechargeAt=0;
    this.equipmentLastAt = -10000;
    this.buildViewmodel();
    if (this.quickMeleeModel) {
      this.camera.remove(this.quickMeleeModel);
      this.quickMeleeModel.traverse(child => { if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach(m => m.dispose()); else material.dispose();
      }});
      this.quickMeleeModel = null;
    }
    this.createQuickMeleeModel();
  }

  /** The server validates online choices; offline uses the same catalog. */
  chooseSurvivalUpgrade(upgradeId:SurvivalUpgradeId) {
    if(this.opts.mode!=="survival"||!this.survivalUpgradeOffer?.choices.includes(upgradeId))return;
    if(this.opts.online){
      this.socket?.emit("message",{t:"chooseSurvivalUpgrade",upgradeId});
    }else{
      this.survivalUpgradeRanks=chooseSurvivalUpgrade(this.survivalUpgradeRanks,upgradeId);
    }
    this.survivalUpgradeOffer=undefined;
  }
  rerollSurvivalUpgrade() {
    const offer=this.survivalUpgradeOffer;
    if(this.opts.mode!=="survival"||!offer||offer.rerollsRemaining<=0)return;
    if(this.opts.online){
      this.socket?.emit("message",{t:"rerollSurvivalUpgrade"});
    }else{
      this.survivalRerolls--;
      this.survivalUpgradeOffer={...offer,
        choices:generateSurvivalUpgradeChoices(this.survivalUpgradeRanks,Math.random,offer.choices,
          survivalWaveMutators(this.survivalTier,offer.wave).boss),
        rerollsRemaining:this.survivalRerolls};
    }
  }
  /** Solo Survival Escape pause is authoritative on the server; offline freezes locally. */
  setSurvivalMenuPaused(paused:boolean) {
    if(this.opts.mode!=="survival")return;
    this.survivalMenuPaused=paused;
    if(this.opts.online)this.socket?.emit("message",{t:"setSurvivalPause",paused} as C2S);
  }
  /** In-game menu: suppress controls, even on touch devices, without resetting a match. */
  private clearInput(){
    this.setModeInteractHeld(false);
    this.keys={};this.mouseDown=false;this.fanHammerDown=false;this.manualAiming=false;this.touchFiring=false;this.touchAkimboRight=false;this.touchAiming=false;this.touchMoveX=0;this.touchMoveY=0;this.touchSprint=false;this.touchJumpQueued=false;this.mousePressedThisFrame=false;this.touchPressedThisFrame=false;this.mechRightDown=false;this.akimboRightDown=false;this.burstShotsLeft=0;this.fanHammerBurstActive=false;this.lastJumpPressedAt=-Infinity;this.controllerNeutral=true;
  }

  setInputSuspended(suspended: boolean) {
    this.clearInput();
    this.inputSuspended = suspended;
    this.keys = {};
    this.mouseDown = false;
    this.fanHammerDown = false;
    this.mousePressedThisFrame = false;
    this.manualAiming = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchFiring = false;
    this.touchAkimboRight=false;
    this.akimboRightDown=false;
    this.akimboPending.left=this.akimboPending.right=-Infinity;
    this.touchAiming = false;
    this.touchPressedThisFrame = false;
    this.akimboRightPressedThisFrame=false;
    this.touchAkimboRightPressedThisFrame=false;
    this.touchJumpQueued = false;
    if (suspended && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
  }

  resumePointerLock() {
    if (!(this.touchMode||this.controllerActive) && !this.inputSuspended) void this.renderer.domElement.requestPointerLock();
  }

  /** Apply preferences live. Health-bar visibility is local-only, never sent to the server. */
  applyDisplayAndControlSettings(settings: { showHealthBars: boolean; sensitivity: number; fov: number; autoAdsOnFire: boolean; invertY: boolean } & Partial<ControlSettings>) {
    if(JSON.stringify(this.controls.keyBindings)!==JSON.stringify(settings.keyBindings??this.controls.keyBindings))this.clearInput();
    this.controls={...this.controls,...settings};
    this.showHealthBars = settings.showHealthBars;
    this.sensitivityMul = settings.sensitivity;
    this.baseFov = Number.isFinite(settings.fov)
      ? Math.max(60, Math.min(110, settings.fov))
      : this.baseFov;
    this.autoAdsOnFire = settings.autoAdsOnFire;
    this.invertY = settings.invertY;
    // applyDisplayAndControlSettings can run while the lobby/countdown is
    // displayed, before the normal gameplay FOV update ever executes.
    // Refresh projection immediately so the first live frame does not "zoom"
    // all camera-mounted weapons when it picks up the saved FOV.
    syncFirstPersonCameraFov(this.camera, this.baseFov, this.sightDef,
      this.adsProgress, this.weaponId === RIOT_SHIELD_ID);
    for (const c of this.combatants.values()) {
      if (c.healthBar) c.healthBar.visible = this.showHealthBars && c.alive;
      if (c.healthBarBg) c.healthBarBg.visible = this.showHealthBars && c.alive;
    }
  }

  // Unlock both audio systems from the same user gesture (autoplay-safe).
  unlockAudio() {
    this.sound.resume();
    this.weaponAudio.unlock();
  }

  private pollController(dt:number){
    if(typeof navigator==="undefined"||!navigator.getGamepads)return;
    const pad=this.controls.controllerEnabled?[...navigator.getGamepads()].find(p=>p?.connected&&p.mapping==="standard"):undefined;
    if(!pad){if(this.controllerActive){this.clearInput();this.controllerActive=false;window.dispatchEvent(new CustomEvent("vanguard-controller-menu",{detail:"pause"}));}this.controllerButtons=[];return;}
    const buttons=pad.buttons.map(b=>b.pressed||b.value>.5);const previous=this.controllerButtons;this.controllerButtons=buttons;
    const edge=(i:number)=>buttons[i]&&!previous[i];
    if(edge(9)&&!document.hidden&&document.hasFocus()){
      this.unlockAudio();if(!this.controllerActive){this.controllerActive=true;this.controllerNeutral=true;}else window.dispatchEvent(new CustomEvent("vanguard-controller-menu",{detail:"toggle"}));return;
    }
    if(!this.controllerActive||this.inputSuspended||document.hidden||!document.hasFocus())return;
    const move=stick(pad.axes[0],pad.axes[1],this.controls.controllerDeadzone),look=stick(pad.axes[2],pad.axes[3],this.controls.controllerDeadzone);
    if(this.controllerNeutral){if(!buttons.some(Boolean)&&!move.some(Boolean)&&!look.some(Boolean))this.controllerNeutral=false;return;}
    this.setTouchMove(...move);this.setTouchSprint(!!buttons[10]);this.setTouchFire(!!buttons[7]);
    if(this.isAkimboActive())this.setTouchAkimboRight(!!buttons[6]);else this.setTouchADS(!!buttons[6]);
    const sensitivity=2.4*dt*this.controls.controllerSensitivity*(this.aiming?.64*this.controls.adsSensitivity*this.sightDef.adsSensMul:1);
    this.yaw-=look[0]*sensitivity;this.pitch-=look[1]*sensitivity*(this.invertY?-1:1);this.pitch=Math.max(-Math.PI/2+.05,Math.min(Math.PI/2-.05,this.pitch));
    if(edge(0))this.touchJump();if(edge(2))this.touchReload();if(edge(3))this.swapWeapon(quickSwapTarget(this.currentSlot,this.lastSlot));
    if(this.opts.mode==="searchdestroy")this.setModeInteractHeld(!!buttons[1]);
    else if(edge(1)){if(this.opts.mode==="frontier")this.tryPickupNearbyWeapon();else this.touchInteract();}
    if(edge(11))this.touchQuickMelee();if(edge(5))this.touchUseEquipment();if(edge(15))this.touchSpecialAction();
    if(edge(4))this.touchSwap("wonder");if(edge(12))this.touchSwap("primary");if(edge(13))this.touchSwap("secondary");if(edge(14))this.touchSwap("melee");
  }

  // ---- Public touch-input API (mobile) ----
  // Called by the TouchControls overlay. Lets mobile players move, look, fire,
  // aim, reload and jump without a pointer lock or keyboard.
  setTouchMove(x: number, y: number) {
    // x,y in [-1, 1] — joystick vector (y: -1 = forward)
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }
  applyTouchLook(dx: number, dy: number) {
    const baseSens = this.aiming ? 0.004 : 0.006;
    const sightMul = this.aiming ? this.sightDef.adsSensMul : 1.0;
    const sens = baseSens * this.sensitivityMul * sightMul * (this.aiming?this.controls.adsSensitivity:1);
    this.yaw -= dx * sens;
    this.pitch -= dy * sens * (this.invertY ? -1 : 1);
    this.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.pitch));
  }
  setTouchFire(b: boolean) {
    if (b && !this.touchFiring) { this.unlockAudio(); this.touchPressedThisFrame = true; }
    // Tapping the fire button on the death screen is the mobile respawn gesture.
    if (b && !this.alive && this.respawnReady) { this.touchFiring = false; this.requestRespawn(); return; }
    this.touchFiring = b;
  }
  setTouchADS(b:boolean){this.touchAiming=b;this.manualAiming=this.isAkimboActive()||!!this.mechActive?false:b;}
  touchInteract(){if(this.mechActive)this.exitMech();else this.enterNearbyMech();}
  setTouchAkimboRight(b:boolean){
    if(b&&!this.touchAkimboRight){this.unlockAudio();this.touchAkimboRightPressedThisFrame=true;}
    this.touchAkimboRight=b;
  }
  setTouchSprint(b: boolean) { this.touchSprint = b; }
  touchReload() { this.startReload(); }
  touchQuickMelee() { this.unlockAudio(); this.quickMelee(); }
  touchUseEquipment() { this.useEquipment(); }
  setTouchEquipmentAim(held: boolean) {
    if (this.touchEquipmentAiming && !held) this.useEquipment();
    this.touchEquipmentAiming=held;
  }
  touchJump() { this.touchJumpQueued = true; }
  // Touch weapon swap (called by on-screen slot buttons 1/2/3).
  touchSwap(slot: WeaponSlot) { this.swapWeapon(slot); }
  isTouchMode() { return this.touchMode; }

  // One-button quick melee; never changes the equipped slot or reloads a weapon.
  private quickMelee() {
    if(this.bayonetChargeActive)return;
    if (!this.alive || this.matchEnded || this.lobbyActive || this.preMatchCountdown > 0) return;
    if (this.opts.mode === "gungame") {
      // Gun Game forbids loadout quick-melee on firearm tiers, but F must still
      // swing the ACTUAL equipped progression weapon on melee tiers. Route it
      // through the normal melee shot path: same viewmodel animation, cooldown,
      // reach, damage and server-authoritative kill/finishing-tier validation as
      // left click. Do not create the unrelated loadout quick-melee prop.
      const meleeId = gunGameMeleeShortcutWeapon(
        this.gungameIndex, this.gungameWeapons, this.weaponId,
      );
      if (meleeId) this.fireOneShot(weaponById(meleeId));
      return;
    }
    const now = performance.now();
    const shieldBash=this.weaponId===RIOT_SHIELD_ID && this.riotShieldHp>0;
    if(isThrowingKnife(this.meleeWeaponId)&&!shieldBash){
      this.throwThrowingKnife(weaponById(this.meleeWeaponId),now,true);
      return;
    }
    const melee=shieldBash?riotBashProfile():quickMeleeProfile(weaponById(this.meleeWeaponId).stats,this.meleeWeaponId);
    if (now - this.quickMeleeLastAt < melee.cooldownMs ||
        (this.weaponId===this.meleeWeaponId && now-this.lastShotAt < melee.cooldownMs)) return;
    this.quickMeleeLastAt = now;
    if(this.weaponId===this.meleeWeaponId)this.lastShotAt=now;
    this.selfSpawnProtectedUntil = 0;
    this.quickMeleeFeedbackAt = now;
    this.meleeSwingAt = 0; // quick-melee viewmodel has its own animation
    this.meleeSwingDur = meleeSwingMs(this.meleeWeaponId,melee.swingMs);
    this.manualAiming = false;
    this.weaponAudio.play("melee", { weaponId: shieldBash?RIOT_SHIELD_ID:this.meleeWeaponId, volume: 0.9 });
    if (this.opts.online) {
      this.socket?.emit("message", { t: "quickMelee" });
      return;
    }
    const from: Vec3 = [this.pos.x, this.pos.y, this.pos.z];
    const candidate = chooseQuickMeleeTarget(from, this.yaw,
      [...this.combatants.values()].map(c => ({ id: c.id, pos: c.pos, alive: c.alive,
        protected: (c.spawnProtectedUntil ?? 0) > Date.now(),
        friendly: this.opts.mode !== "ffa" && c.team === this.opts.team })),
      (c, dist) => {
        const eye: Vec3 = [from[0], from[1] + 1.1, from[2]];
        const to: Vec3 = [c.pos[0], c.pos[1] + 1.1, c.pos[2]];
        const d: Vec3 = [(to[0]-eye[0])/dist, (to[1]-eye[1])/dist, (to[2]-eye[2])/dist];
        return !this.map.cover.some(box => { const t = rayBox(eye, d, box.pos, box.size); return t !== null && t > 0.08 && t < dist - 0.2; });
      }, melee.reach, melee.halfArcDegrees);
    if(!this.opts.online&&this.meleeWeaponId===ORBITAL_REAPER_ID)
      this.offlineOrbitalPulse(from,this.opts.team as string,null,candidate?[candidate.id]:[]);
    if(candidate){
      const target=this.combatants.get(candidate.id);
      if(target){
        this.applyDamageLocal(target,melee.damage,false,shieldBash?RIOT_SHIELD_ID:this.meleeWeaponId);
        if(shieldBash && target.alive){
          const dx=target.pos[0]-this.pos.x,dz=target.pos[2]-this.pos.z;
          const distance=Math.hypot(dx,dz)||1;
          const pushed:Vec3=[target.pos[0]+dx/distance*RIOT_BASH_KNOCKBACK,
            target.pos[1],target.pos[2]+dz/distance*RIOT_BASH_KNOCKBACK];
          if(!blocksBotMotion(this.map.cover,target.pos,pushed,target.pos[1])){target.pos=pushed;this.actorIndex?.update(target);}
        }
        if(this.meleeWeaponId==="baton"&&target.ai&&target.ai.reloadingUntil>now){
          target.ai.reloadingUntil=now+1100;
          target.ai.nextShotAt=Math.max(target.ai.nextShotAt,now+1100);
        }
        this.hitMarkerAt=now;
        this.sound.play("melee_hit",{volume:.7});
      }
    }
  }


  /** Physical four-panel barricade. The 1.34–1.72-high firing slit remains clear. */
  private installDeployCover(cover:DeployedCover):void{
    const existing=this.deployedCovers.get(cover.id);
    if(existing){
      existing.cover.hp=cover.hp;
      this.paintDeployCover(existing);
      return;
    }
    const group=new THREE.Group();
    const metal=new THREE.MeshStandardMaterial({color:0x53636a,metalness:.65,roughness:.55});
    const trim=new THREE.MeshStandardMaterial({color:0xaac5cd,metalness:.8,roughness:.38});
    for(const [i,panel] of coverPanels(cover).entries()){
      const block=new THREE.Mesh(new THREE.BoxGeometry(panel.size[0]*2,panel.size[1]*2,panel.size[2]*2),metal.clone());
      block.position.set(...panel.pos);
      block.castShadow=true;block.receiveShadow=true;
      group.add(block);
      if(i<=1){
        const alongX=panel.size[0]>panel.size[2];
        const rim=new THREE.Mesh(new THREE.BoxGeometry(alongX?panel.size[0]*2:.3,.035,alongX?.3:panel.size[2]*2),trim.clone());
        rim.position.set(panel.pos[0],panel.pos[1]+panel.size[1],panel.pos[2]);
        group.add(rim);
      }
    }
    metal.dispose();trim.dispose();
    this.scene.add(group);
    this.deployedCovers.set(cover.id,{cover:{...cover},mesh:group});
    this.map.cover=[...this.map.cover,...coverPanels(cover)];
    invalidateMapCoverIndex(this.map);
  }
  private paintDeployCover(item:{cover:DeployedCover;mesh:THREE.Group}):void{
    const frac=Math.max(0,item.cover.hp/DEPLOY_COVER_HP);
    item.mesh.traverse(object=>{
      if(object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial
          && object.material.metalness<.8)
        object.material.color.setHex(frac<.35?0x794b46:frac<.7?0x6a6860:0x53636a);
    });
  }
  private removeDeployCover(id:string):void{
    const item=this.deployedCovers.get(id);
    if(!item)return;
    this.deployedCovers.delete(id);
    this.map.cover=this.map.cover.filter(box=>box.environmentId!==DEPLOY_COVER_PREFIX+id);
    invalidateMapCoverIndex(this.map);
    this.scene.remove(item.mesh);
    item.mesh.traverse(object=>{
      if(object instanceof THREE.Mesh){
        object.geometry.dispose();
        const mats=Array.isArray(object.material)?object.material:[object.material];
        mats.forEach(mat=>mat.dispose());
      }
    });
  }
  private reconcileDeployCovers(covers:DeployedCover[]):void{
    const ids=new Set(covers.map(c=>c.id));
    for(const id of this.deployedCovers.keys())if(!ids.has(id))this.removeDeployCover(id);
    for(const cover of covers)this.installDeployCover(cover);
  }
  private tickDeployCovers():void{
    if(this.opts.online)return;
    for(const item of [...this.deployedCovers.values()])
      if(Date.now()>=item.cover.expiresAt)this.removeDeployCover(item.cover.id);
  }
  private damageDeployCoverRay(origin:Vec3,dir:Vec3,range:number,damage:number,stopAt:number):void{
    if(this.opts.online)return;
    const hit=closestCoverHit(this.coverForRay(origin,dir,range),origin,dir,range,rayBox);
    if(!hit || hit.distance>stopAt+.05)return;
    const id=coverIdForBox(hit.box);
    if(!id)return;
    const item=this.deployedCovers.get(id);
    if(!item)return;
    item.cover.hp=coverNextHp(item.cover.hp,damage);
    if(item.cover.hp<=0)this.removeDeployCover(id);else this.paintDeployCover(item);
  }
  private damageDeployCoverBlast(pos:Vec3,radius:number,damage:number):void{
    if(this.opts.online)return;
    for(const item of [...this.deployedCovers.values()]){
      const amount=coverExplosionDamage(item.cover,pos,radius,damage);
      if(amount<=0)continue;
      const target=coverBlastContact(item.cover,pos);
      if(!blastUnobstructed(pos,target,this.coverAlong(pos,target,2),
        DEPLOY_COVER_PREFIX+item.cover.id))continue;
      item.cover.hp=coverNextHp(item.cover.hp,amount);
      if(item.cover.hp<=0)this.removeDeployCover(item.cover.id);else this.paintDeployCover(item);
    }
  }

  // Fourth equipment slot. Offline damage is simulated locally; online usage
  // only sends an intent. The server validates the player's selection, charges,
  // cooldown, victim teams and spawn protection before applying damage.
  private useEquipment(): void {
    const now = performance.now();
    if (this.disposed || this.inputSuspended || !this.alive || this.survivalDowned ||
        this.matchEnded || this.lobbyActive || this.preMatchCountdown > 0 ||
        this.opts.mode === "gungame" || this.opts.mode === "frontier" || this.equipmentAction ||
        this.reloading ||
        (!this.pointerLocked && !(this.touchMode||this.controllerActive) && !this.controllerActive) || this.equipmentCharges <= 0 ||
        (this.opts.online && !this.socket?.connected)) return;
    const def = equipmentById(this.opts.loadout.equipmentId);
    if (now - this.equipmentLastAt < def.cooldownMs) return;
    const kind = equipmentMotionFor(def.id);
    this.unlockAudio();
    this.manualAiming = false;
    this.aiming = false;
    this.equipmentAction = { id: def.id, startedAt: now, kind,
      duration: deployDurationMs(kind), committed: false };
  }

  private updateEquipmentAction(now: number) {
    const action=this.equipmentAction;
    if (!action) return;
    if (!this.alive || this.matchEnded || this.lobbyActive) {
      this.equipmentAction=null; return;
    }
    const pose=sampleDeployMotion((now-action.startedAt)/action.duration, action.kind);
    if (pose.released && !action.committed) {
      action.committed=true;
      this.commitEquipmentUse(action.id);
    }
    if (now >= action.startedAt + action.duration) this.equipmentAction=null;
  }

  private equipmentTrajectory(id: string): TimedProjectilePath {
    const cp=Math.cos(this.pitch);
    const dir: Vec3=[Math.sin(this.yaw)*cp,Math.sin(this.pitch),Math.cos(this.yaw)*cp];
    const origin: Vec3=[this.pos.x,this.pos.y+EYE_HEIGHT*.86,this.pos.z];
    if (id === "frag" || id === "flashbang" || id === "smoke")
      return tacticalGrenadePath(origin,dir,this.map.cover,this.map.id);
    return calculateThrowPath(origin,dir,id as "knives"|"poison_dart"|"taser"|"mine",(at,v,d)=>
      closestCoverHit(this.coverForRay(at,v,d),at,v,d,rayBox)?.distance ?? null, this.pos.y+.12);
  }

  /** Grenades are aimed with the normal crosshair. No occluding dotted arc. */
  private updateEquipmentPreview(): void {
    if (this.equipmentPreviewLine) this.equipmentPreviewLine.visible = false;
  }

  /** Spatial tactical SFX. Online cues are driven by accepted server FX,
   * while offline players and bots use the exact same lifecycle mapping. */
  private playEquipmentCue(id: string, phase: EquipmentAudioPhase, at: Vec3): void {
    const cue = equipmentSoundFor(equipmentById(id).id, phase);
    if (!cue) return;
    const distance = Math.hypot(at[0] - this.pos.x, at[1] - (this.pos.y + EYE_HEIGHT), at[2] - this.pos.z);
    const volume = equipmentSoundVolume(distance);
    if (volume >= 0.012) this.sound.play(cue, { volume });
  }

  private commitEquipmentUse(id: string): void {
    const def=equipmentById(id), now=performance.now();
    let place:ReturnType<typeof coverPlacement>=null;
    if(def.type==="cover"&&!this.opts.online){
      place=coverPlacement([this.pos.x,this.pos.y,this.pos.z],this.yaw,this.map.cover,this.map.size,
        [...this.combatants.values()].filter(c=>c.alive).map(c=>c.pos));
      if(!place){void import("sonner").then(({toast})=>toast.error("No space to deploy cover"));return;}
    }
    const stock=spendTactical({charges:this.equipmentCharges,nextAt:this.equipmentNextRechargeAt},
      now,this.activePerkId,def.charges);
    this.equipmentCharges=stock.charges;
    this.equipmentNextRechargeAt=stock.nextAt;
    this.equipmentLastAt=now;
    if(this.opts.online){
      this.socket?.emit("message",{t:"useEquipment"});
      return;
    }
    if(def.type==="stim") {
      this.health = Math.min(MAX_HEALTH, this.health + STIM_HEAL_AMOUNT);
      this.equipmentFlashUntil = 0;
      this.equipmentFlashAudioUntil = 0;
      this.equipmentAdsBlockedUntil = 0;
      this.poisonByVictim.delete(this.selfId);
      this.stimBoostUntil = Math.max(this.stimBoostUntil, performance.now() + STIM_BOOST_MS);
      this.playEquipmentCue("stim", "deploy", [this.pos.x, this.pos.y + 1, this.pos.z]);
      this.spawnEquipmentVisual([this.pos.x, this.pos.y + 1, this.pos.z], 0x4ade80);
      return;
    }
    if(def.type==="cover"&&place){
      for(const item of [...this.deployedCovers.values()])
        if(item.cover.ownerId===this.selfId)this.removeDeployCover(item.cover.id);
      this.installDeployCover({id:"offline_cover_"+(++this.localWonderSequence),ownerId:this.selfId,
        ownerTeam:this.opts.team,pos:place.pos,yaw:place.yaw,hp:DEPLOY_COVER_HP,
        expiresAt:Date.now()+DEPLOY_COVER_LIFETIME_MS});
      this.playEquipmentCue("cover","deploy",place.pos);
      return;
    }
    const path=this.equipmentTrajectory(id);
    if(def.type==="mine"){
      const position=groundMineImpact(path.impact,this.pos.y,this.map.cover);
      this.offlineMines.push({pos:position,mesh:this.makeMineMarker(position),
        ownerId:this.selfId,ownerTeam:this.opts.team as string});
      this.playEquipmentCue(id,"placed",position);
      return;
    }
    this.playEquipmentCue(id,"release",path.points[0]);
    this.animateEquipmentPath(path.points,id,path.flightMs,()=>{
      if(this.disposed || this.matchEnded)return;
      const impact=path.impact;
      this.playEquipmentCue(id,"impact",impact);
      const targets=[...this.combatants.values()].filter(c=>c.alive && c.id!==this.selfId &&
        blastCanDamage(this.selfId,this.opts.team,c.id,c.team,this.opts.mode) &&
        !(c.spawnProtectedUntil && c.spawnProtectedUntil>Date.now()));
      if(def.type==="smoke"){
        this.addSpecialSmoke("equip_smoke_"+(++this.localWonderSequence),impact,def.radius,performance.now()+SMOKE_GRENADE_DURATION_MS);
        this.spawnEquipmentVisual(impact,0xcbd5e1);
        return;
      }
      if(def.type==="knife" || def.type==="poison" || def.type==="taser"){
        let first:{c:Combatant;index:number}|null=null;
        for(const c of targets){
          const center=[c.pos[0],c.pos[1]+1,c.pos[2]];
          for(let i=1;i<path.points.length;i++){
            const a=path.points[i-1],b=path.points[i],v=b.map((n,j)=>n-a[j]);
            const sq=v.reduce((sum,n)=>sum+n*n,0)||1;
            const t=Math.max(0,Math.min(1,v.reduce((sum,n,j)=>sum+n*(center[j]-a[j]),0)/sq));
            const d=Math.hypot(...center.map((n,j)=>n-a[j]-v[j]*t));
            if(d<.82 && (!first || i+t<first.index)) first={c,index:i+t};
          }
        }
        if(first){const hit:Combatant=first.c;
          this.applyDamageLocal(hit,def.damage,false,`equipment_${id}`,def.type==="knife");
          if(def.type==="poison" && hit.alive)this.poisonByVictim.set(hit.id,{expiresAt:performance.now()+4500,tickAt:performance.now()+500,weaponId:`equipment_${id}`});
          if(def.type==="taser" && hit.alive){
            const until=performance.now()+TASER_ADS_BLOCK_MS;
            this.botTacticalAdsBlockedUntil.set(hit.id,Math.max(this.botTacticalAdsBlockedUntil.get(hit.id)??0,until));
            if(hit.ai)hit.ai.aiming=false;
            this.spawnTacticalStatusVisual(hit.id,"stun",TASER_ADS_BLOCK_MS);
          }
        }
      } else {
        if(def.type==="blast"){
          const center:Vec3=[this.pos.x,this.pos.y+1,this.pos.z];
          const d=blastExposureDistance(impact,center,def.radius,(_from,to)=>
            this.hasLineOfSight([impact[0],impact[1]+.3,impact[2]],to));
          if(d!==null)this.takeDamage(fragDamage(d),this.opts.playerName,this.opts.team,false,"equipment_frag");
        }
        if(def.type==="flash"){
          const eye:Vec3=[this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z];
          const d=blastExposureDistance(impact,eye,def.radius,(_from,to)=>
            this.hasLineOfSight([impact[0],impact[1]+.3,impact[2]],to));
          if(d!==null){
            const duration=Math.round(flashDurationMs(d)*tacticalDebuffMultiplier(this.activePerkId)),now=performance.now();
            this.equipmentFlashAudioUntil=Math.max(this.equipmentFlashAudioUntil,now+duration);
            const visualMs=Math.round(duration*flashFacingExposure(eye,this.yaw,impact));
            if(visualMs>0)this.equipmentFlashUntil=Math.max(this.equipmentFlashUntil,now+visualMs);
          }
        }
        for(const c of targets){
          const center:Vec3=[c.pos[0],c.pos[1]+1,c.pos[2]];
          const dist=blastExposureDistance(impact,center,def.radius,(_from,to)=>
            this.hasLineOfSight([impact[0],impact[1]+.3,impact[2]],to));
          if(dist===null)continue;
          if(def.type==="blast")this.applyDamageLocal(c,fragDamage(dist),false,`equipment_${id}`);
          else if(def.type==="flash" && c.alive){
            const duration=Math.round(flashDurationMs(dist)*
              flashFacingExposure([c.pos[0],c.pos[1]+1,c.pos[2]],c.yaw,impact));
            if(duration>0){
              this.botFlashUntil.set(c.id,Math.max(this.botFlashUntil.get(c.id)??0,performance.now()+duration));
              if(c.ai){c.ai.targetId=null;c.ai.lastSighting=null;c.ai.lastAlert=null;c.ai.nextDecisionAt=0;}
              this.spawnTacticalStatusVisual(c.id,"flash",duration);
            }
          }
        }
        if(def.type==="blast"){
          this.damageLocalBallisticCoverExplosion(impact,def.radius,def.damage,def.id);
          this.spawnExplosion(new THREE.Vector3(...impact),undefined,def.radius);
        } else if(def.type==="flash")this.spawnEquipmentVisual(impact,0xffffff);
        if(def.type==="blast"||def.type==="flash")this.spawnTacticalBlastRing(impact,def.radius,def.type==="flash");
      }
    },path.timesMs);
  }

  /** Bullet Spitter is a placed machine, not a projectile. Uses world-space
   * yaw for the 140° arc and pivots its barrel toward elevated enemies.
   */
  private placeBulletSpitter(id: string, ownerId: string, pos: Vec3, yaw: number, expiresAt: number, offline: boolean) {
    if (this.bulletSpitters.has(id) || this.disposed || expiresAt <= Date.now()) return;
    // Physical map entity, built at true world scale (about shoulder-high,
    // with tripod legs, armored weapon head and twin barrels).
    // Never attach this to the camera / player's held weapon.
    const { root, yawPivot, barrelPivot } = buildBulletSpitterModel();
    root.position.set(pos[0], pos[1] + .015, pos[2]);
    root.rotation.y = yaw;
    root.userData.turretId = id;
    root.userData.ownerId = ownerId;
    this.scene.add(root);
    this.bulletSpitters.set(id, {
      ownerId, pos, yaw, expiresAt,
      nextShotAt: Date.now() + 300, lastFiredAt: 0, hp: TURRET_HP,
      mesh: root, yawPivot, barrelPivot, offline,
    });
  }

  private removeBulletSpitter(id: string) {
    const t = this.bulletSpitters.get(id);
    if (!t) return;
    this.scene.remove(t.mesh);
    t.mesh.traverse(o=>{if(o instanceof THREE.Mesh) {
      o.geometry.dispose();for(const mat of Array.isArray(o.material)?o.material:[o.material])mat.dispose();
    }});
    this.bulletSpitters.delete(id);
  }
  private tickBulletSpitters() {
    const now = Date.now();
    for (const [id,t] of this.bulletSpitters) {
      if (now >= t.expiresAt) {this.removeBulletSpitter(id);continue;}
      const sensor = t.mesh.getObjectByName("turretSensor");
      if (sensor) sensor.scale.setScalar(1 + Math.sin(now * .008) * .08);
      if (now - t.lastFiredAt > 550) {
        // Rotate across the permitted firing arc while searching for targets.
        t.yawPivot.rotation.y = Math.sin(now * .0015) * .98;
        t.barrelPivot.rotation.x *= .9;
      }
      if (!t.offline || now < t.nextShotAt || this.matchEnded) continue;
      const turretOwner=this.combatants.get(t.ownerId);
      const ownerTeam=turretOwner?.team??(this.opts.team as string);
      const targets:Combatant[]=[...this.combatants.values()];
      if(turretOwner&&this.alive)targets.push({
        id:this.selfId,name:this.opts.playerName,team:this.opts.team as string,isBot:false,isSelf:true,
        pos:[this.pos.x,this.pos.y,this.pos.z],yaw:this.yaw,pitch:this.pitch,
        health:this.health,alive:this.alive,weaponId:this.weaponId,weaponSkinId:"default",
        playerSkinId:"default",kills:this.kills,deaths:this.deaths,score:0,
      });
      const target = targets.filter(c=>
        c.id!==t.ownerId&&c.alive && turretCanAttack(this.opts.mode, ownerTeam, c.team, c.id === t.ownerId) &&
        turretCanTrack(t.pos,t.yaw,c.pos) &&
        this.hasLineOfSight([t.pos[0], t.pos[1]+TURRET_MUZZLE_HEIGHT, t.pos[2]], [c.pos[0], c.pos[1]+1, c.pos[2]])
      ).sort((a,b)=>Math.hypot(a.pos[0]-t.pos[0],a.pos[2]-t.pos[2]) -
        Math.hypot(b.pos[0]-t.pos[0],b.pos[2]-t.pos[2]))[0];
      if (!target) continue;
      t.nextShotAt = now + TURRET_INTERVAL_MS;
      t.lastFiredAt = now;
      const src: Vec3 = [t.pos[0], t.pos[1]+TURRET_MUZZLE_HEIGHT, t.pos[2]];
      const delta: Vec3 = [target.pos[0]-src[0],target.pos[1]+1-src[1],target.pos[2]-src[2]];
      const len=Math.hypot(...delta)||1;
      const targetYaw = Math.atan2(delta[0], delta[2]);
      t.yawPivot.rotation.y = Math.atan2(Math.sin(targetYaw - t.yaw), Math.cos(targetYaw - t.yaw));
      t.barrelPivot.rotation.x=-Math.atan2(delta[1],Math.hypot(delta[0],delta[2]));
      this.spawnTracer(src,[delta[0]/len,delta[1]/len,delta[2]/len],"default",0,len,undefined,"wonder_turret");
      // Placed Wonder Weapon fires independently of the player's equipped gun.
      this.playEnemyFireSound(src, "wonder_turret", false);
      if(target.id!==this.selfId && rayRiotShield(src,[delta[0]/len,delta[1]/len,delta[2]/len],target)!==null){
        const next=hitRiotShield(target.riotShieldHp??RIOT_SHIELD_HP,
          target.riotShieldReadyAt??0,TURRET_DAMAGE,performance.now());
        target.riotShieldHp=next.hp;target.riotShieldReadyAt=next.readyAt;
      }
      else if(turretOwner)this.damageFromOfflineBotTactical(turretOwner,target,TURRET_DAMAGE,"frag",false,"wonder_turret");
      else this.applyDamageLocal(target,TURRET_DAMAGE,false,"wonder_turret");
    }
  }

  private placeDeathBomb(id: string, pos: Vec3, explodesAt: number, local: boolean, ownerId=this.selfId,ownerTeam=this.opts.team as string) {
    if (this.deathBombs.has(id) || this.disposed) return;
    const mesh = this.makeMineMarker(pos);
    mesh.scale.setScalar(1.25);
    // Explonando is a bright amber death charge rather than a regular mine.
    const indicator = mesh.children.find(c => c instanceof THREE.Mesh && c.geometry instanceof THREE.SphereGeometry);
    if (indicator instanceof THREE.Mesh && indicator.material instanceof THREE.MeshBasicMaterial) {
      indicator.material.color.set(0xff8b20);
    }
    this.deathBombs.set(id, { pos, explodesAt, mesh, local, ownerId, ownerTeam });
  }

  private removeDeathBomb(id: string) {
    const bomb = this.deathBombs.get(id);
    if (!bomb) return;
    this.scene.remove(bomb.mesh);
    bomb.mesh.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) material.dispose();
      }
    });
    this.deathBombs.delete(id);
  }

  /** The online server owns all damage; local mode resolves the same fuse/AoE. */
  private tickDeathBombs() {
    const now = Date.now();
    for (const [id, bomb] of this.deathBombs) {
      const remaining = Math.max(0, bomb.explodesAt - now);
      bomb.mesh.rotation.y = (now / 380) % (Math.PI * 2);
      if (!bomb.local) {
        if (now > bomb.explodesAt + 4000) this.removeDeathBomb(id);
        continue;
      }
      if (remaining) continue;
      this.removeDeathBomb(id);
      this.spawnExplosion(new THREE.Vector3(...bomb.pos));
      // Destroy cover after resolving who was protected from the blast.
      for (const target of this.combatants.values()) {
        if (!target.alive || !explonandoCanHit(this.opts.mode, target.team, bomb.ownerTeam, target.id, bomb.ownerId)) continue;
        const origin:Vec3=[bomb.pos[0],bomb.pos[1]+.5,bomb.pos[2]];
        const center:Vec3=[target.pos[0],target.pos[1]+1,target.pos[2]];
        const d=blastExposureDistance(origin,center,EXPLO_RADIUS,(from,to)=>this.hasLineOfSight(from,to));
        if(d===null||target.spawnProtectedUntil&&target.spawnProtectedUntil>now)continue;
        const damage=explonandoDamage(d);
        if(!damage)continue;
        const botOwner=this.combatants.get(bomb.ownerId);
        if(botOwner)this.damageFromOfflineBotTactical(botOwner,target,damage,"frag",false,"equipment_frag");
        else this.applyDamageLocal(target,damage,false,"equipment_frag");
      }
      if(bomb.ownerId!==this.selfId && this.alive &&
         blastCanDamage(bomb.ownerId,bomb.ownerTeam,this.selfId,this.opts.team as string,this.opts.mode)){
        const origin:Vec3=[bomb.pos[0],bomb.pos[1]+.5,bomb.pos[2]];
        const center:Vec3=[this.pos.x,this.pos.y+1,this.pos.z];
        const d=blastExposureDistance(origin,center,EXPLO_RADIUS,(from,to)=>this.hasLineOfSight(from,to));
        const damage=d===null?0:explonandoDamage(d);
        if(damage>0){
          const owner=this.combatants.get(bomb.ownerId);
          this.takeDamage(damage,owner?.name??"Bot",bomb.ownerTeam,false,"equipment_frag",owner?.pos,owner?.id);
        }
      }
      this.damageLocalBallisticCoverExplosion(bomb.pos,EXPLO_RADIUS,EXPLO_DAMAGE,"equipment_frag");
    }
  }

  /** 3D mine: broad enough to read on the floor, flashing armed LED and raised fins. */
  private makeMineMarker(pos: Vec3): THREE.Group {
    const root = new THREE.Group();
    root.position.set(pos[0], pos[1], pos[2]);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 12),
      new THREE.MeshStandardMaterial({color:0x282d30,metalness:0.65,roughness:0.35}));
    root.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 24),
      new THREE.MeshBasicMaterial({color:0xf7a937}));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; root.add(ring);
    for (let i=0;i<4;i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.13,0.09,0.27),
        new THREE.MeshStandardMaterial({color:0x454b52}));
      const a = i*Math.PI/2;
      fin.position.set(Math.sin(a)*0.30,0.05,Math.cos(a)*0.30);
      fin.rotation.y = a; root.add(fin);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.095,10,8),
      new THREE.MeshBasicMaterial({color:0xff492e, transparent:true, opacity:1}));
    beacon.position.y = 0.18; root.add(beacon);
    // pulse with engine time; no separate timers or render loops needed
    beacon.userData.mineBeacon = true;
    this.scene.add(root);
    return root;
  }

  private removeMineMarker(marker: THREE.Group) {
    this.scene.remove(marker);
    marker.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => m.dispose());
      }
    });
  }

  /** Readable, physically sized projectile silhouettes with a small additive
   * halo and a short velocity-aligned streak. Nothing renders through cover:
   * depth tests stay enabled and the flight position is still the real physics
   * path. This is shared by offline and multiplayer tactical throws. */
  private animateEquipmentPath(points: Vec3[], id: string, durationMs: number, onImpact?:()=>void, timesMs?: number[]): void {
    if(points.length<2){onImpact?.();return;}
    const style=tacticalProjectileVisual(id);
    const root=new THREE.Group(), model=new THREE.Group();
    root.add(model);
    const dark=new THREE.MeshStandardMaterial({color:0x35424a,metalness:.48,roughness:.42});
    const pale=new THREE.MeshStandardMaterial({color:0xe6e9df,metalness:.34,roughness:.46});
    const steel=new THREE.MeshStandardMaterial({color:0xc9dae1,metalness:.68,roughness:.29});
    const accent=new THREE.MeshBasicMaterial({color:style.color});
    const add=(geo:THREE.BufferGeometry,mat:THREE.Material,y=0)=>{
      const mesh=new THREE.Mesh(geo,mat);
      mesh.position.y=y;model.add(mesh);
      return mesh;
    };
    if(id==="knives"){
      add(new THREE.BoxGeometry(.095,.30,.067),dark,-.16);
      add(new THREE.ConeGeometry(.070,.39,4),steel,.20);
      add(new THREE.BoxGeometry(.10,.038,.075),accent,-.02);
    }else if(id==="poison_dart"){
      add(new THREE.CylinderGeometry(.024,.024,.41,8),steel);
      add(new THREE.ConeGeometry(.072,.15,8),accent,.27);
      add(new THREE.BoxGeometry(.16,.045,.035),pale,-.17);
    }else if(id==="flashbang"){
      add(new THREE.CylinderGeometry(.13,.13,.32,12),pale);
      add(new THREE.CylinderGeometry(.135,.135,.038,12),dark,.17);
      add(new THREE.CylinderGeometry(.14,.14,.04,12),accent,-.08);
    }else if(id==="taser"){
      add(new THREE.BoxGeometry(.22,.15,.24),dark);
      add(new THREE.BoxGeometry(.19,.04,.05),accent,.07);
      const prong=add(new THREE.CylinderGeometry(.026,.026,.14,6),steel,.16);
      prong.position.x=-.064;
      const second=add(new THREE.CylinderGeometry(.026,.026,.14,6),steel,.16);
      second.position.x=.064;
    }else if(id==="mine"){
      add(new THREE.CylinderGeometry(.21,.21,.13,12),dark);
      add(new THREE.TorusGeometry(.19,.032,6,16),accent).rotation.x=Math.PI/2;
    }else{
      add(new THREE.SphereGeometry(.17,12,10),dark);
      add(new THREE.TorusGeometry(.177,.038,6,18),accent).rotation.x=Math.PI/2;
    }

    // A halo outlines small items against both bright concrete and dark rooms.
    // Additive blending is deliberately restrained: the object remains legible
    // as a physical projectile, not an oversized magic orb or a wallhack.
    const halo=new THREE.Mesh(new THREE.SphereGeometry(style.haloRadius,12,8),
      new THREE.MeshBasicMaterial({color:style.color,transparent:true,opacity:.24,
        blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true}));
    root.add(halo);
    const streak=new THREE.Mesh(new THREE.ConeGeometry(style.trailWidth,1,7),
      new THREE.MeshBasicMaterial({color:style.color,transparent:true,opacity:.44,
        blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true,side:THREE.DoubleSide}));
    streak.visible=false;
    streak.frustumCulled=false;
    root.add(streak);
    this.scene.add(root);

    const born=performance.now();
    const last=new THREE.Vector3(...points[0]),movement=new THREE.Vector3();
    const up=new THREE.Vector3(0,1,0);
    const flight:TimedProjectilePath={points,impact:points[points.length-1],flightMs:durationMs,timesMs};
    const dispose=()=>{
      this.scene.remove(root);
      const geos=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>();
      root.traverse(o=>{
        if(o instanceof THREE.Mesh){
          geos.add(o.geometry);
          for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);
        }
      });
      geos.forEach(g=>g.dispose());
      mats.forEach(m=>m.dispose());
    };
    const tick=()=>{
      if(this.disposed){dispose();return;}
      const age=Math.min(durationMs,Math.max(0,performance.now()-born));
      const p=projectilePositionAt(flight,age);
      root.position.set(p[0],p[1],p[2]);
      model.rotation.z=(age/Math.max(1,durationMs))*8;
      const traveled=movement.subVectors(root.position,last).length();
      if(traveled>.014 && age<durationMs){
        movement.multiplyScalar(1/traveled);
        const length=Math.min(style.trailLength,traveled*3);
        streak.visible=true;
        streak.scale.set(1,length,1);
        streak.quaternion.setFromUnitVectors(up,movement);
        streak.position.copy(movement).multiplyScalar(-length*.5);
      }else streak.visible=false;
      last.copy(root.position);
      if(age<durationMs)this.scheduleTrackedRaf(tick);
      else {dispose();onImpact?.();}
    };
    this.scheduleTrackedRaf(tick);
  }

  private spawnEquipmentVisual(pos: Vec3, color: number, burst = true) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(burst ? .26 : .13, 10, 8),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85}));
    mesh.position.set(pos[0],pos[1],pos[2]);
    this.scene.add(mesh);
    setTimeout(() => { this.scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }, burst ? 500 : 1300);
  }


  /** Short-lived electrical arcs or white disorientation sparks wrapped around
   * the affected operator, visible to the shooter and everyone else in range.
   * The local victim also receives a high-contrast HUD effect.
   */
  private spawnTacticalStatusVisual(victimId:string,effect:"stun"|"flash",durationMs:number):void {
    if(victimId===this.selfId)return;
    // The Armory battery has no live combatants: draw the halo on the static
    // dummy at the player's aim point instead so the effect is testable.
    if(!this.combatants.has(victimId)){
      const aim=this.aimDir(0),range=14;
      const cover=closestCoverHit(this.coverForRay([this.camera.position.x,this.camera.position.y,this.camera.position.z],aim,range),
        [this.camera.position.x,this.camera.position.y,this.camera.position.z],aim,range,rayBox);
      const distance=Math.min(range,cover?.distance??range);
      const point=new THREE.Vector3(
        this.camera.position.x+aim[0]*distance*.92,
        this.camera.position.y+aim[1]*distance*.92,
        this.camera.position.z+aim[2]*distance*.92);
      this.spawnStatusHaloAt(point,effect,durationMs);
      return;
    }
    const old=this.tacticalStatusVisuals.get(victimId);
    if(old?.effect===effect){
      old.expiresAt=Math.max(old.expiresAt,performance.now()+durationMs);
      return;
    }
    if(old)this.removeTacticalStatusVisual(victimId);
    const group=new THREE.Group(),color=effect==="stun"?0x42e8ff:0xfff5b0;
    const halo=new THREE.Mesh(new THREE.TorusGeometry(.55,.04,7,24),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide}));
    halo.position.y=.22;halo.rotation.x=Math.PI/2;group.add(halo);
    for(let k=0;k<5;k++){
      const points:THREE.Vector3[]=[];
      for(let i=0;i<7;i++){
        const angle=k*Math.PI*2/5+Math.sin(i*3+k)*.18;
        const radius=.4+(i%2)*.17;
        points.push(new THREE.Vector3(Math.cos(angle)*radius,-.62+i*.22,Math.sin(angle)*radius));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false})));
    }
    this.scene.add(group);
    this.tacticalStatusVisuals.set(victimId,{group,expiresAt:performance.now()+durationMs,effect});
  }
  /** One-shot muzzle-lamp cone so the Flash Breacher's effect is visible even
   *  when the only target nearby is a bot that does not report back. */
  private spawnFlashCone(){
    const aim=this.aimDir(0),dir=new THREE.Vector3(aim[0],aim[1],aim[2]).normalize();
    const origin=this.camera.position.clone();
    const cone=new THREE.Mesh(
      new THREE.ConeGeometry(1.15,5.2,18,1,true),
      new THREE.MeshBasicMaterial({color:0xfff7d6,transparent:true,opacity:.5,
        side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
    // Cone points down -Y by default: aim +Y along the view direction.
    cone.position.copy(origin).addScaledVector(dir,2.6);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),dir);
    this.scene.add(cone);
    const light=new THREE.PointLight(0xfff2c4,3.2,9);
    light.position.copy(origin).addScaledVector(dir,1.2);
    this.scene.add(light);
    const startedAt=performance.now();
    const tick=()=>{
      const t=(performance.now()-startedAt)/FLASH_BREACHER_FLASH_MS;
      if(t>=1||this.disposed){
        this.scene.remove(cone);this.scene.remove(light);
        (cone.material as THREE.MeshBasicMaterial).dispose();
        cone.geometry.dispose();
        return;
      }
      (cone.material as THREE.MeshBasicMaterial).opacity=.5*(1-t);
      light.intensity=3.2*(1-t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Halo + arcs at an arbitrary world point (Armory battery / ranged dummy). */
  private spawnStatusHaloAt(point:THREE.Vector3,effect:"stun"|"flash",durationMs:number):void {
    const color=effect==="stun"?0x42e8ff:0xfff5b0;
    const group=new THREE.Group();
    const halo=new THREE.Mesh(new THREE.TorusGeometry(.55,.04,7,24),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide}));
    halo.position.y=.22;halo.rotation.x=Math.PI/2;group.add(halo);
    for(let k=0;k<5;k++){
      const points:THREE.Vector3[]=[];
      for(let i=0;i<7;i++){
        const angle=k*Math.PI*2/5+Math.sin(i*3+k)*.18,radius=.4+(i%2)*.17;
        points.push(new THREE.Vector3(Math.cos(angle)*radius,-.62+i*.22,Math.sin(angle)*radius));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false})));
    }
    group.position.copy(point);
    this.scene.add(group);
    const startedAt=performance.now();
    const tick=()=>{
      if(this.disposed){this.scene.remove(group);return;}
      const t=(performance.now()-startedAt)/Math.max(120,durationMs);
      if(t>=1){
        this.scene.remove(group);
        group.traverse(o=>{if(o instanceof THREE.Line||o instanceof THREE.Mesh){
          o.geometry.dispose();(o.material as THREE.Material).dispose();}});
        return;
      }
      group.scale.setScalar(1+t*.35);
      group.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Line)
        (o.material as THREE.Material & {opacity:number}).opacity=.85*(1-t);});
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private removeTacticalStatusVisual(victimId:string):void {
    const fx=this.tacticalStatusVisuals.get(victimId);
    if(!fx)return;
    this.scene.remove(fx.group);
    fx.group.traverse(obj=>{
      if(obj instanceof THREE.Mesh||obj instanceof THREE.Line){
        obj.geometry.dispose();
        for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])mat.dispose();
      }
    });
    this.tacticalStatusVisuals.delete(victimId);
  }
  private spawnTacticalBlastRing(position:Vec3,radius:number,flash:boolean):void {
    const mesh=new THREE.Mesh(new THREE.RingGeometry(.85,1,40),
      new THREE.MeshBasicMaterial({color:flash?0xffffff:0xffa63a,
        transparent:true,opacity:flash?.8:.64,depthWrite:false,side:THREE.DoubleSide}));
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(position[0],Math.max(.06,position[1]+.03),position[2]);
    this.scene.add(mesh);
    this.tacticalBlastRings.push({mesh,born:performance.now(),duration:flash?480:560,radius});
  }
  private updateTacticalVisuals(now:number):void {
    for(const [id,fx] of this.tacticalStatusVisuals){
      const target=this.combatants.get(id);
      if(!target?.alive||now>=fx.expiresAt){this.removeTacticalStatusVisual(id);continue;}
      fx.group.position.set(target.pos[0],target.pos[1]+1,target.pos[2]);
      fx.group.rotation.y=now*.003;
      const pulse=.55+.4*Math.abs(Math.sin(now*.033));
      for(const child of fx.group.children){
        if(child instanceof THREE.Mesh || child instanceof THREE.Line){
          const mat=child.material;
          if(!Array.isArray(mat) && (mat instanceof THREE.LineBasicMaterial || mat instanceof THREE.MeshBasicMaterial))
            mat.opacity=pulse;
        }
      }
    }
    this.tacticalBlastRings=this.tacticalBlastRings.filter(fx=>{
      const t=(now-fx.born)/fx.duration;
      if(t>=1||this.disposed){
        this.scene.remove(fx.mesh);fx.mesh.geometry.dispose();(fx.mesh.material as THREE.Material).dispose();
        return false;
      }
      fx.mesh.scale.setScalar(Math.max(.1,fx.radius*(.12+.88*t)));
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity=(1-t)*.72;
      return true;
    });
  }

  private pulseMineBeacons(now: number): void {
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.011));
    for (const marker of [...this.offlineMines.map(m => m.mesh), ...this.remoteEquipmentMines.values()]) {
      marker.traverse(obj => {
        if (obj instanceof THREE.Mesh && obj.userData.mineBeacon && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.opacity = pulse;
        }
      });
    }
  }

  /** Remove an offline mine exactly once, including its owned 3D marker. */
  private removeOfflineMine(mine: OfflineProximityMine): void {
    const at = this.offlineMines.indexOf(mine);
    if (at < 0) return;
    this.offlineMines.splice(at, 1);
    this.removeMineMarker(mine.mesh);
  }

  /** Both stepping onto a mine and shooting it run the SAME owner-credited
   * explosion. Only a proximity intruder receives the guaranteed direct hit. */
  private detonateOfflineMine(
    mine: OfflineProximityMine,
    triggerId?: string,
  ): void {
    if (!this.offlineMines.includes(mine)) return;
    const owner = mine.ownerId === this.selfId ? null : this.combatants.get(mine.ownerId);
    if (!mineOwnerActive(mine.ownerId === this.selfId ? { alive: this.alive } : owner)) {
      this.removeOfflineMine(mine);
      return;
    }
    this.removeOfflineMine(mine); // clear before damage can cause more deaths
    this.playEquipmentCue("mine", "triggered", mine.pos);
    this.spawnEquipmentVisual(mine.pos, 0xffb448);
    this.spawnTacticalBlastRing(mine.pos, MINE_SPLASH_RADIUS, false);
    const origin: Vec3 = [mine.pos[0], mine.pos[1] + .2, mine.pos[2]];
    const distance = (feet: Vec3) => blastDistance(origin, mineContactPoint(origin, feet));
    const visible = (feet: Vec3) => this.hasLineOfSight(origin, mineContactPoint(origin, feet));
    const rivals = [...this.combatants.values()].filter(c => c.alive && c.id !== mine.ownerId &&
      (isFreeForAllMode(this.opts.mode) || c.team !== mine.ownerTeam) &&
      !(c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now()));
    for (const victim of rivals) {
      const d = distance(victim.pos);
      if (d > MINE_SPLASH_RADIUS || !visible(victim.pos)) continue;
      const direct = victim.id === triggerId;
      const damage = direct ? equipmentById("mine").damage : mineSplashDamage(d);
      if (damage <= 0) continue;
      if (owner) this.damageFromOfflineBotTactical(owner, victim, damage, "mine", direct);
      else this.applyDamageLocal(victim, damage, false, "equipment_mine", direct);
    }
    const playerPos: Vec3 = [this.pos.x, this.pos.y, this.pos.z];
    if (this.alive && distance(playerPos) <= MINE_SPLASH_RADIUS && visible(playerPos) &&
        this.selfSpawnProtectedUntil <= Date.now()) {
      if (mine.ownerId === this.selfId) {
        this.takeDamage(mineSplashDamage(distance(playerPos)), this.opts.playerName,
          this.opts.team, false, "equipment_mine");
      } else if (isFreeForAllMode(this.opts.mode) || this.opts.team !== mine.ownerTeam) {
        const direct = triggerId === this.selfId;
        const damage = direct
          ? Math.max(this.health * 8, equipmentById("mine").damage)
          : mineSplashDamage(distance(playerPos));
        if (damage > 0) {
          const deathsBefore = this.deaths;
          this.takeDamage(damage, owner?.name ?? "Proximity Mine",
            mine.ownerTeam, false, "equipment_mine", owner?.pos, owner?.id);
          // Credit the mine-owning bot, NOT whoever happened to shoot its mine.
          // Most Wanted kill/point credit is centralized in takeDamage.
          if (owner && this.deaths > deathsBefore) {
            if (this.opts.mode !== "bounty") owner.kills += 1;
            if (this.opts.mode !== "ctf" && this.opts.mode !== "killconfirmed" && this.opts.mode !== "bounty") owner.score = owner.kills;
            if (this.opts.mode === "tdm") this.teamScores[owner.team as "red" | "blue"] += 1;
            if (this.opts.mode === "gungame") {
              if (this.advanceCombatantGungameTier(owner)) this.finalizeMatchLocal();
            } else this.checkWin();
          }
        }
      }
    }
    if (owner?.alive && distance(owner.pos) <= MINE_SPLASH_RADIUS && visible(owner.pos)) {
      this.damageFromOfflineBotTactical(owner, owner, mineSplashDamage(distance(owner.pos)),
        "mine", false, "equipment_mine", true);
    }
    this.damageLocalBallisticCoverExplosion(mine.pos, MINE_SPLASH_RADIUS, equipmentById("mine").damage, "mine");
  }

  /** Local bullets and bot bullets can detonate either team's mines. The
   * shooter's identity is never passed to explosion damage or kill accounting. */
  private shootOfflineMine(origin: Vec3, dir: Vec3, maxDistance: number): boolean {
    if (!this.offlineMines.length || maxDistance <= 0) return false;
    const hit = closestShotMine(this.offlineMines, origin, dir, maxDistance);
    if (!hit) return false;
    this.detonateOfflineMine(hit.mine);
    return true;
  }

  private tickOfflineMines(_now: number): void {
    if (this.opts.online || !this.offlineMines.length) return;
    // Iterate a snapshot, because explosions and deaths remove mines mid-tick.
    for (const mine of [...this.offlineMines]) {
      if (!this.offlineMines.includes(mine)) continue;
      const owner = mine.ownerId === this.selfId ? { alive: this.alive && !this.survivalDowned } :
        this.combatants.get(mine.ownerId);
      if (!mineOwnerActive(owner)) {
        this.removeOfflineMine(mine);
        continue;
      }
      if (this.matchEnded) continue;
      const origin: Vec3 = [mine.pos[0], mine.pos[1] + .2, mine.pos[2]];
      const distance = (feet: Vec3) => blastDistance(origin, mineContactPoint(origin, feet));
      const visible = (feet: Vec3) => this.hasLineOfSight(origin, mineContactPoint(origin, feet));
      const rivals = [...this.combatants.values()].filter(c => c.alive && c.id !== mine.ownerId &&
        (isFreeForAllMode(this.opts.mode) || c.team !== mine.ownerTeam) &&
        !(c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now()));
      const playerIsRival = this.alive && mine.ownerId !== this.selfId &&
        (isFreeForAllMode(this.opts.mode) || this.opts.team !== mine.ownerTeam) &&
        this.selfSpawnProtectedUntil <= Date.now();
      const targets = [...rivals.map(c => ({ id: c.id, pos: c.pos })),
        ...(playerIsRival ? [{ id: this.selfId, pos: [this.pos.x, this.pos.y, this.pos.z] as Vec3 }] : [])];
      const trigger = targets.filter(target => distance(target.pos) <= MINE_TRIGGER_RADIUS && visible(target.pos))
        .sort((a, b) => distance(a.pos) - distance(b.pos))[0];
      if (trigger) this.detonateOfflineMine(mine, trigger.id);
    }
  }

  /** Cosmetic transition only. Ready/firing timers stay with the caller. */
  private startWeaponSwapVisual(elapsedOffsetMs = 0) {
    this.swapAnimAt = performance.now() - elapsedOffsetMs;
    this.swapViewmodelPending = true;
  }

  // ---- Weapon swap (primary / secondary / melee) ----
  // Switches the active weapon slot. Plays a swap SFX + dip animation, refreshes
  // eff/sightDef/ammo for the new slot, and notifies the server (online) so
  // other players see the weapon change. Gun Game ignores this (weapon is
  // driven by progression).
  swapWeapon(slot: WeaponSlot) {
    if(this.bayonetChargeActive)return;
    this.specialFireMode=false;
    if (this.equipmentAction || this.survivalDowned) return;
    if (this.opts.mode === "gungame") return;  // gungame auto-advances; no manual swap

    if (this.opts.mode === "frontier" && this.opts.loadout.emptyPrimary && slot === "primary") return;
    if (this.currentSlot === slot) return;
    if (slot === "wonder" && !this.wonderWeaponId) return;
    if (!this.alive) return;
    // Cancel an in-progress burst when switching weapons, including Fan the Hammer.
    this.burstShotsLeft=0;this.fanHammerBurstActive=false;this.burstNextAt=0;this.burstEndsAt=0;
    // ---- Round 19o: Save current slot's ammo before swapping ----
    // Previously, swapping reset ammo to full (this.ammoInMag = this.eff.magSize),
    // which effectively "reloaded" the weapon in the other slot for free. Now we
    // save the current ammo to the outgoing slot, and restore the incoming slot's
    // saved ammo (or full if it was never fired).
    if (this.reloading) {
      // Cancel reload — the current slot's ammo stays at whatever it was before
      // the reload started (reload completes = full mag; reload cancelled = partial).
      this.reloading = false;
    }
    // Save current ammo to the outgoing slot.
    this.saveAmmoToSlot(this.currentSlot);
    this.lastSlot = this.currentSlot;
    this.currentSlot = slot;
    // One equip call for all four slots: the weapon value, its magazine and the
    // per-weapon runtime reset happen in one place (equipWeapon).
    if (slot === "primary") {
      this.equipWeapon(equippedWeapon({
        id: this.primaryWeaponId, attachments: attachmentMap(this.opts.loadout.attachments),
        slot: "primary", ammoInMag: this.primaryAmmoInMag,
      }));
    } else if (slot === "secondary") {
      this.equipWeapon(equippedWeapon({
        id: this.secondaryWeaponId, attachments: attachmentMap(this.opts.loadout.secondaryAttachments),
        slot: "secondary", ammoInMag: this.secondaryAmmoInMag,
      }));
    } else if (slot === "melee") {
      this.equipWeapon(equippedWeapon({
        id: this.meleeWeaponId, attachments: NO_ATTACHMENTS, slot: "melee",
        ammoInMag: isThrowingKnife(this.meleeWeaponId)?this.throwingKnifeState.charges:this.meleeAmmoInMag,
      }));
    } else {
      this.equipWeapon(equippedWeapon({
        id: this.wonderWeaponId, attachments: NO_ATTACHMENTS, slot: "wonder",
        ammoInMag: usesWonderCharges(weaponById(this.wonderWeaponId))
          ? (this.wonderStates.get(this.wonderWeaponId)?.charges ?? 0)
          : this.wonderAmmoInMag,
      }));
    }
    this.reloading = false;
    this.useAkimboSlot(slot);
    this.akimboRightPressedThisFrame=false;
    this.touchAkimboRightPressedThisFrame=false;
    this.startWeaponSwapVisual(this.activePerkId === "quickdraw" ? 155 : 0);
    this.swapReadyAt = performance.now() + (this.activePerkId === "quickdraw" ? 110 : 290);
    this.sound.play("swap", { volume: 0.6 });
    // The old mesh remains for the holster half; rebuild at the visual handoff.
    // Notify the server (online) so other players see the swap + the server
    // validates shots against the new weapon's stats.
    if (this.opts.online && this.socket?.connected) {
      this.socket.emit("message", { t: "weaponSwap", slot } as any);
    }
  }

  // ---- Equip funnel ---------------------------------------------------------
  // The ONLY place the equipped weapon changes.
  //
  // Round 26 follow-up: Gun Game used to change it inline in five places, and
  // each copy set a different subset of "equipped". Nothing reset the incoming
  // weapon's runtime state, so a launcher tier could arrive with the MGL's
  // alternate-fire flag still set (the rocket path was skipped) and a crossbow
  // tier with an empty chamber — the "in my hands but does nothing" reports.
  // Every equip — loadout, slot swap, tier-up, pickup, revive, spawn — now goes
  // through here, so the per-weapon state is reset by construction.
  private equipWeapon(next: EquippedWeapon): void {
    const previousId = this.equipped.id;
    this.equipped = next;
    this.ammoInMag = next.ammoInMag;
    this.resetWeaponRuntime(previousId, next.id);
    if (next.id === "rifle_electron" && next.attachments.grip === "grip_precision_charge") {
      // A tier or kit change starts a fresh emitter. If the player is already
      // holding ADS, its clock starts now rather than inheriting the old gun's.
      this.heatStates.set(next.id, freshHeat());
      if (this.aiming) this.precisionChargeStartedAt = performance.now();
    }
    // Melee has no sight to aim down; every other weapon keeps the ADS state it
    // had, so a tier change mid-aim does not snap the camera.
    if (weaponById(next.id).category === "melee") { this.aiming = false; this.adsProgress = 0; }
  }

  /** Per-weapon runtime state that belongs to the outgoing weapon alone. */
  private resetWeaponRuntime(previousId: string, nextId: string): void {
    // Exactly WEAPON_RUNTIME_RESET_FIELDS; tests/equip-funnel.test.ts keeps the
    // list and this body in step.
    this.specialFireMode = false;
    this.burstShotsLeft = 0; this.fanHammerBurstActive = false;
    this.burstNextAt = 0; this.burstEndsAt = 0;
    this.reloading = false; this.reloadEndsAt = 0; this.reloadStartedAt = 0;
    this.boltActionUntil = 0;
    this.railChargeAt = 0; this.railShotLocked = false;
    this.precisionChargeStartedAt = -Infinity;
    this.precisionChargeLockedUntil = -Infinity;
    // A crossbow arrives as a fresh chamber, and knives are spent from a pouch
    // rather than a magazine.
    if (needsFreshBoltChamber(previousId, nextId)) this.boltCharges = 0;
    if (needsFullKnifePouch(nextId)) this.throwingKnifeState = fullThrowingKnives();
  }

  // Public getter for the current slot (used by the HUD).
  getCurrentSlot(): WeaponSlot { return this.currentSlot; }
  hasWonderSlot(): boolean { return !!this.wonderWeaponId && this.opts.mode!=="gungame"; }

  // Round 20a: Public getter for socket connection state (used by GameCanvas lobby UI).
  getSocketConnected(): boolean { return !!this.socket?.connected; }

  // ---- Round 19o: Per-slot ammo save/restore helpers ----
  // Saves the current ammoInMag to the specified slot's tracked ammo.
  private saveAmmoToSlot(slot: WeaponSlot) {
    if (slot === "primary") this.primaryAmmoInMag = this.ammoInMag;
    else if (slot === "secondary") this.secondaryAmmoInMag = this.ammoInMag;
    else if (slot === "melee") this.meleeAmmoInMag = isThrowingKnife(this.meleeWeaponId)?this.throwingKnifeState.charges:this.ammoInMag;
    else if (slot === "wonder" && this.wonderWeaponId === RIOT_SHIELD_ID)
      this.wonderAmmoInMag = this.ammoInMag;
  }

  // ---- Live match stats (for mid-match exit progression saving) ----
  // Returns the current match stats so the caller can POST them to
  // /api/match/complete when the user leaves mid-match (otherwise their
  // kills/XP/credits would be lost). Returns null if the match hasn't
  // started yet or has already been finalized.
  getLiveMatchStats(): MatchEndResult | null {
    if (this.matchEnded) return null;
    if (!this.matchStartedAt) return null;
    const isSurvival = this.opts.mode === "survival";
    const objectiveScore = this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.opts.mode === "bounty" ? this.bountyPoints : this.kills;
    const others = [...this.combatants.values()].filter((c) => c.id !== this.selfId);
    const standings = [...others, {
      id: this.selfId, name: this.opts.playerName, team: this.opts.team as string,
      kills: this.kills, deaths: this.deaths, score: isSurvival ? this.survivalWave : objectiveScore, isBot: false,
    }].map((c) => ({ id: c.id, name: c.name, team: c.team, kills: c.kills, deaths: c.deaths,
      assists:c.id===this.selfId?this.assists:0,
      score:this.opts.mode === "bounty" ? (c.id === this.selfId ? this.bountyPoints : c.score ?? 0)
        : (c.score ?? c.kills)+(c.id===this.selfId && this.opts.mode!=="ctf" && this.opts.mode!=="killconfirmed"?this.assists:0), isBot: c.isBot }))
      .sort((a, b) => b.score - a.score || b.kills - a.kills);
    const placement = standings.findIndex((s) => s.id === this.selfId) + 1;
    const durationSec = Math.max(0, Math.round((performance.now() - this.matchStartedAt) / 1000));
    // Treat a mid-match leave as a loss (the player didn't win by leaving).
    const won = false;
    return {
      matchRunId: this.matchRunId,
      kills: this.kills, deaths: this.deaths, headshots: this.headshots, assists:this.assists, won,
      score: isSurvival ? this.survivalWave : objectiveScore, mode: this.opts.mode, mapId: this.opts.mapId, timeOfDay: this.timeOfDay, standings,
      durationSec, completed: false, placement: placement || 1, multikills: this.multikillsCount, bestStreak: this.bestStreak, maxNoDeathStreak: this.maxNoDeathStreak, defenseKills: this.defenseKills, flagReturns: this.flagReturns, maxScoreDeficit: this.maxScoreDeficit, participants: standings.length, weaponId: this.weaponId,
      killDifficulties: this.killDifficulties.slice(),
      perWeaponKills: Object.fromEntries(this.perWeaponKills),
      perWeaponActions: Object.fromEntries(this.perWeaponActions),
      perAttachmentKills: Object.fromEntries(this.perAttachmentKills),
      ...(this.opts.mode==="searchdestroy"&&this.searchDestroyState?{modeStats:{searchDestroy:{
        redRounds:this.searchDestroyState.roundWins.red,blueRounds:this.searchDestroyState.roundWins.blue,
        roundsPlayed:this.searchDestroyState.round,
        playerRoundsWon:this.opts.team==="red"?this.searchDestroyState.roundWins.red:this.searchDestroyState.roundWins.blue,
        plants:this.searchDestroyPlants,defuses:this.searchDestroyDefuses,
      }}}:{}),

      confirmations: this.confirmations, denials: this.denials,
      ...(this.operation ? {operation:{...this.operation}} : {}),
      ...(isSurvival ? { survivalWaves: this.getSurvivalClearedWaves(), survivalTier: this.survivalTier } as any : {}),
    };
  }

  // Return the attachment map for the currently active slot. Used by
  // buildViewmodel and the laser-sight check so the viewmodel reflects the
  // attachments on the weapon the player is actually holding (not just the
  // primary). Gun Game always uses the primary's attachments (progression
  // weapons ignore sidearm attachments).
  private equippedSpecialAttachments(){
    const atts=this.getCurrentAttachments();
    return ATTACHMENTS.filter(a=>a.specialTag==="Special"&&Object.values(atts).includes(a.id));
  }
  private currentSpecialActionAttachment(){
    const atts=this.getCurrentAttachments();
    return ["grip_fan_hammer",...ALTERNATE_FIRE_ATTACHMENTS,"grip_bayonet_charge"].find(id=>Object.values(atts).includes(id))??null;
  }
  /** Touch/controller action wording only. The HUD never prints the generic
   * "Special Action" or "Alt Fire": the V cluster shows the gear glyph and, for
   * alt-fire launchers, which round is loaded. Same check re-runs every frame,
   * so equip/swap/touch layout stay aligned. */
  specialActionLabel():string|null{
    const id=this.currentSpecialActionAttachment();
    if(id==="grip_fan_hammer")return "Fan the Hammer";
    if(id==="barrel_mgl_falcon")return "Grenade";
    if(id==="barrel_smoke_launcher")return "Smoke";
    if(id==="grip_bayonet_charge")return "Bayonet Charge";
    return null;
  }
  touchSpecialAction(){
    const id=this.currentSpecialActionAttachment();
    if(id==="grip_fan_hammer"){
      if(this.reloading||this.sprinting||!this.alive||this.matchEnded||this.burstShotsLeft>0)return;
      if(this.ammoInMag<=0){this.sound.play("empty_click",{volume:.36});this.startReload();return;}
      this.fanHammerBurstActive=true;
      this.burstShotsLeft=this.ammoInMag;
      this.burstNextAt=performance.now();
      this.burstEndsAt=Infinity;
      this.aiming=false;
      this.manualAiming=false;
      this.sound.play("swap",{volume:.18});
      return;
    }
    if(id==="grip_bayonet_charge"){this.performBayonetCharge();return;}
    if(id==="barrel_mgl_falcon"||id==="barrel_smoke_launcher"){
      this.specialFireMode=!this.specialFireMode;
      this.sound.play("swap",{volume:.28});
    }
  }
  private specialAmmoKey(weaponId:string,attachmentId:string){return weaponId+":"+attachmentId;}
  private specialAmmoFor(weaponId:string,attachmentId:string){return this.specialAmmoRemaining.get(this.specialAmmoKey(weaponId,attachmentId))??2;}
  private specialAttachmentNames(){return this.equippedSpecialAttachments().map(a=>a.name);}
  /** Watchdog for the launcher tier: the local client paints the warhead at
   *  trigger time, so an online shot must be confirmed by the server's shotFx
   *  echo before we can claim it did anything at all. */
  private launcherShotWatch: { weaponId: string; at: number; confirmed: boolean } | null = null;
  /** Display names of the Gun Game kit fitted to `weaponId`, sight first. */  private gungameAttachmentNamesFor(weaponId:string):string[]{
    const kit=this.gungameAttachments[weaponId];
    if(!kit)return [];
    const names:string[]=[];
    for(const slot of ["sight","barrel","grip","magazine"] as const){
      const id=kit[slot];
      if(!id)continue;
      const name=attachmentById(id)?.name;
      if(name)names.push(name);
    }
    return names;
  }
  private updateSpecialSmoke(now:number){
    for(const [id,cloud] of this.specialSmokeVisuals){
      const remaining=cloud.expiresAt-now;
      if(remaining<=0){this.scene.remove(cloud.group);cloud.group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const m=o.material;if(Array.isArray(m))m.forEach(x=>x.dispose());else m.dispose();}});this.specialSmokeVisuals.delete(id);continue;}
      // A smoke screen is furniture, not weather: keep it still so it reads as
      // an opaque wall rather than a swirling effect that reveals shapes.
      cloud.group.rotation.y+=.00002*Math.max(0,now-cloud.born);
      // Only the last 1.2s fades; the cloud stays near-opaque for its lifetime.
      const fade=Math.min(1,remaining/1200);
      cloud.group.traverse(o=>{if(o instanceof THREE.Mesh){
        const m=o.material as THREE.MeshBasicMaterial;
        m.opacity=(o.userData.coreSmoke? .94 : .82)*fade;
      }});
    }
  }
  /** Dense smoke screen. Opaque, many-layered puffs fill the volume so the
   * cloud actually denies sightlines instead of reading as faint haze: the
   * old 13 sphere pass at 0.22 opacity was see-through from every angle. */
  /**
   * Automatic vent for a heat CONVERSION whose gauge topped out.
   *
   * The old behaviour locked the trigger at 100% and waited for the player to
   * press R, which read as "the gun stopped for no reason". A conversion keeps
   * a real belt, so it now vents by itself after a short pause — long enough
   * that a disciplined burst that stops early never triggers it (the passive
   * cool-down above resumes after HEAT_CONVERSION_COOL_DELAY_MS and empties the
   * gauge on its own), and short enough that holding the trigger costs one beat
   * rather than a manual reload.
   */
  private updateHeatConversionVent(now:number){
    if (this.matchEnded || !this.alive || this.reloading) return;
    if (this.heatOverheatedAt === undefined) return;
    const weapon = weaponById(this.weaponId);
    const heatConfig = effectiveHeatConfig(weapon, this.getCurrentAttachments());
    if (!heatConfig) { this.heatOverheatedAt = undefined; return; }
    // A pure heat cannon has no belt and no reload to play: its gauge is the
    // magazine, so it simply cools.
    if (weapon.special?.kind === "heat") { this.heatOverheatedAt = undefined; return; }
    if (now - this.heatOverheatedAt < HEAT_CONVERSION_VENT_DELAY_MS) return;
    const state = this.heatStates.get(this.weaponId);
    if (state && !state.locked && state.heat < heatConfig.overheatAt * 0.9) {
      this.heatOverheatedAt = undefined;
      return; // cooled on its own inside the delay: nothing to vent
    }
    this.heatOverheatedAt = undefined;
    if (this.equipmentAction || this.sprinting) return;
    // Offline vents locally; online the same call emits the `auto` reload the
    // server validates against its own heat state.
    this.startReload(true);
  }

  /** True when a world position sits inside a live smoke volume. Smoke blocks
   *  vision on screen, so it must also block the markers drawn over it. */
  private insideSmoke(pos:Vec3){
    for(const cloud of this.specialSmokeVisuals.values()){
      const g=cloud.group.position;
      if(Math.hypot(pos[0]-g.x,pos[1]+1.0-g.y,pos[2]-g.z)<cloud.radius)return true;
    }
    return false;
  }
  private addSpecialSmoke(id:string,pos:Vec3,radius:number,expiresAt:number){
    if(this.specialSmokeVisuals.has(id))return;
    const group=new THREE.Group();
    const puffs=46;
    for(let i=0;i<puffs;i++){
      const material=new THREE.MeshBasicMaterial({
        color:i%3===0?0xa6adb3:0x82898f,transparent:true,
        opacity:.86+Math.random()*.12,depthWrite:false,
      });
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(.85+Math.random()*1.15,10,8),material);
      const angle=Math.random()*Math.PI*2;
      const spread=Math.sqrt(Math.random())*radius*.86;
      mesh.position.set(Math.cos(angle)*spread,(Math.random()-.35)*2.6,Math.sin(angle)*spread);
      mesh.scale.set(1.35+Math.random()*.7,.95+Math.random()*.7,1.35+Math.random()*.7);
      // Opaque cores must not disappear as one another: draw order noise keeps
      // the silhouette broken up like real particulate smoke.
      mesh.renderOrder=1+(i%5);
      group.add(mesh);
    }
    // Inner volume: one large soft sphere guarantees the middle of the cloud is
    // never a hole the player can aim through.
    const coreMat=new THREE.MeshBasicMaterial({color:0x8b9298,transparent:true,opacity:.94,depthWrite:false});
    const core=new THREE.Mesh(new THREE.SphereGeometry(radius*.78,18,14),coreMat);
    core.position.y=.6;core.renderOrder=0;core.userData.coreSmoke=true;group.add(core);
    // A player standing INSIDE the cloud would otherwise look out through the
    // gaps between puffs. This back-facing shell guarantees the screen fills
    // the whole field of view from the middle of the volume too.
    const inner=new THREE.Mesh(new THREE.SphereGeometry(radius*.94,20,14),
      new THREE.MeshBasicMaterial({color:0x8b9298,transparent:true,opacity:.9,
        side:THREE.BackSide,depthWrite:false}));
    inner.position.y=.6;inner.renderOrder=0;inner.userData.coreSmoke=true;group.add(inner);
    group.position.set(...pos);this.scene.add(group);
    this.specialSmokeVisuals.set(id,{group,born:performance.now(),expiresAt,radius});
  }
  private spawnSpecialGrenadeFlight(from:Vec3,to:Vec3,weaponId:string,attachmentId:string,offline:boolean,lifeMs=600){
    const material=new THREE.MeshBasicMaterial({color:attachmentId==="barrel_smoke_launcher"?0x8c969d:0xff9a32});
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(.14,10,8),material);
    mesh.position.set(...from);this.scene.add(mesh);
    this.specialGrenadeFlights.push({mesh,from:[...from],to:[...to],born:performance.now(),life:Math.max(250,lifeMs),weaponId,attachmentId,offline});
  }
  private updateSpecialGrenadeFlights(now:number){
    for(let i=this.specialGrenadeFlights.length-1;i>=0;i--){
      const flight=this.specialGrenadeFlights[i],t=Math.min(1,Math.max(0,(now-flight.born)/flight.life));
      const x=flight.from[0]+(flight.to[0]-flight.from[0])*t,y=flight.from[1]+(flight.to[1]-flight.from[1])*t,z=flight.from[2]+(flight.to[2]-flight.from[2])*t;
      const arc=Math.sin(t*Math.PI)*Math.max(1.1,Math.hypot(flight.to[0]-flight.from[0],flight.to[2]-flight.from[2])*.075);
      flight.mesh.position.set(x,y+arc,z);
      if(t<1)continue;
      this.scene.remove(flight.mesh);flight.mesh.geometry.dispose();(flight.mesh.material as THREE.Material).dispose();this.specialGrenadeFlights.splice(i,1);
      if(flight.attachmentId==="barrel_smoke_launcher"){
        // Same radius/duration the server authorises, so the offline cloud is
        // neither smaller nor shorter-lived than the online one.
        if(flight.offline)this.addSpecialSmoke("offline_smoke_"+(++this.localWonderSequence),flight.to,6.2,now+7800);
      }else{
        this.spawnExplosion(new THREE.Vector3(...flight.to),undefined,3.35,flight.weaponId);
        if(flight.offline){
          this.damageDeployCoverBlast(flight.to,3.35,52);
          for(const target of this.combatants.values()){
            if(!target.alive||(!isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team))continue;
            const distance=Math.hypot(target.pos[0]-flight.to[0],target.pos[1]+PLAYER_HEIGHT/2-flight.to[1],target.pos[2]-flight.to[2]);
            if(distance>3.35||!this.hasLineOfSight(flight.to,[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
            const direct=distance<.85,damage=direct?76:Math.max(8,Math.round(52*Math.pow(1-distance/3.35,1.35)));
            this.applyDamageLocal(target,damage,false,flight.weaponId);
          }
        }
      }
    }
  }
  private tickOfflineFlashBreacher(now:number){
    // The lamp is a charge, not a per-target refresh: if nothing fills the
    // sightline the flash stays armed, so the rearm timer only starts once a
    // flash has actually been emitted. ADS with a target in the cone is the
    // trigger — without it the lamp would be a permanent blind aura.
    if(this.opts.online||!this.aiming||this.getCurrentAttachments().barrel!=="barrel_flash_breacher"||
      now-this.localSpecialFlashAt<FLASH_BREACHER_REARM_MS)return;
    // The flash must be observable in the Armory/Firing Range: the cone shows
    // momentarily where the lamp fired, and the victim gets the blind halo.
    this.spawnFlashCone();
    const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z],dir=this.aimDir(0);
    let best:Combatant|null=null,bestT=8;
    for(const c of this.combatants.values()){
      if(!c.alive||(!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team))continue;
      const hit=rayCombatantHit(origin,dir,c.pos);
      if(!hit||hit.t<0||hit.t>bestT||!this.hasLineOfSight(origin,[c.pos[0],c.pos[1]+1,c.pos[2]]))continue;
      best=c;bestT=hit.t;
    }
    if(!best){
      // Armory testing: with no bot in the cone the lamp still fires and the
      // dummy at the aim point takes the flash, so the effect is verifiable.
      this.localSpecialFlashAt=now;
      this.spawnTacticalStatusVisual("__armory_dummy","flash",FLASH_BREACHER_FLASH_MS);
      return;
    }
    // Use the shared blind duration so the offline Lamp matches the server rule
    // (server: round(850 * facingExposure)).
    const exposure=flashFacingExposure([best.pos[0],best.pos[1]+1,best.pos[2]],best.yaw??this.yaw,
      [this.pos.x,this.pos.y,this.pos.z]);
    const blindMs=Math.max(120,Math.round(FLASH_BREACHER_FLASH_MS*exposure));
    this.localSpecialFlashAt=now;this.botFlashUntil.set(best.id,now+blindMs);
    if(best.ai){best.ai.targetId=null;best.ai.lastSighting=null;best.ai.lastAlert=null;best.ai.nextDecisionAt=0;}
    this.spawnTacticalStatusVisual(best.id,"flash",blindMs);
  }
  private applyOfflineLmgSuppression(origin:Vec3,dir:Vec3,range:number,now:number){
    if(this.opts.online||weaponById(this.weaponId).category!=="lmg"||this.getCurrentAttachments().grip!=="grip_suppression")return;
    // No HUD gauge: when a burst actually suppresses a bot, the bot itself
    // flashes the stun halo, so the effect is visible without any read-out.
    const end:Vec3=[origin[0]+dir[0]*range,origin[1]+dir[1]*range,origin[2]+dir[2]*range];
    let suppressedAny=false;
    for(const c of this.combatants.values()){
      if(!c.alive||(!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team))continue;
      const point=[c.pos[0],c.pos[1]+1.05,c.pos[2]] as Vec3,seg=[end[0]-origin[0],end[1]-origin[1],end[2]-origin[2]];
      const len2=seg[0]*seg[0]+seg[1]*seg[1]+seg[2]*seg[2],t=len2?Math.max(0,Math.min(1,((point[0]-origin[0])*seg[0]+(point[1]-origin[1])*seg[1]+(point[2]-origin[2])*seg[2])/len2)):0;
      const near=[origin[0]+seg[0]*t,origin[1]+seg[1]*t,origin[2]+seg[2]*t];
      if(Math.hypot(point[0]-near[0],point[1]-near[1],point[2]-near[2])>2.25||!this.hasLineOfSight(origin,point))continue;
      const old=this.offlineSuppressionProgress.get(c.id)??{value:0,lastAt:now};
      const value=Math.min(100,Math.max(0,old.value-(now-old.lastAt)*.022)+22);
      this.offlineSuppressionProgress.set(c.id,{value,lastAt:now});
      if(value>=100&&(this.botSuppressionUntil.get(c.id)??0)<=now){
        this.botSuppressionUntil.set(c.id,now+820);this.offlineSuppressionProgress.set(c.id,{value:0,lastAt:now});
        if(c.ai)c.ai.nextShotAt=Math.max(c.ai.nextShotAt,now+340);
        this.spawnTacticalStatusVisual(c.id,"stun",820);
        suppressedAny=true;
      }
    }
    // Armory battery: an LMG sweeping fire that never passes a body near a
    // target still shows the cue on the dummy, so the conversion is testable.
    if(!suppressedAny&&!this.combatants.size)
      this.spawnTacticalStatusVisual("__armory_dummy","stun",620);
  }
  private fireSpecialAltShot(w:WeaponDef){
    const attachmentId=this.currentSpecialActionAttachment();
    if(attachmentId!=="barrel_mgl_falcon"&&attachmentId!=="barrel_smoke_launcher")return;
    const mode=attachmentId==="barrel_mgl_falcon"?"grenade":"smoke",key=this.specialAmmoKey(w.id,attachmentId);
    if(this.specialAmmoFor(w.id,attachmentId)<=0){this.sound.play("empty_click",{volume:.35});return;}
    const now=performance.now(),origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z],dir=this.aimDir(0);
    this.lastShotAt=now;this.triggerMuzzleFlash();
    const launcherId="launcher_rocket";this.weaponAudio.play(this.weaponSoundCategory(launcherId),{weaponId:launcherId,aiming:this.aiming,environment:weaponAcousticSpace(this.map.id),suppressed:false,volume:.72});
    if(!this.opts.online)this.publishBotNoise({sourceId:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],at:now,kind:"gunshot",suppressed:false});
    this.specialAmmoRemaining.set(key,this.specialAmmoFor(w.id,attachmentId)-1);this.specialFireMode=false;
    if(this.opts.online){
      this.socket?.emit("message",{t:"shot",origin,dir,weaponId:w.id,skinId:this.getCurrentSkinId(),aiming:this.aiming,specialMode:mode,specialAttachmentId:attachmentId} as C2S);
      if(mode==="grenade")this.spawnRocketProjectile(origin,dir,this.getCurrentSkinId(),0,false,w.id);
      return;
    }
    const range=mode==="grenade"?28:24,cover=closestCoverHit(this.coverForRay(origin,dir,range),origin,dir,range,rayBox);
    let impactT=cover?.distance??range;
    for(const c of this.combatants.values()){
      if(!c.alive||(!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team))continue;
      const hit=rayCombatantHit(origin,dir,c.pos);if(hit&&hit.t<impactT)impactT=hit.t;
    }
    const impact:Vec3=[origin[0]+dir[0]*impactT,origin[1]+dir[1]*impactT,origin[2]+dir[2]*impactT];
    this.spawnSpecialGrenadeFlight(origin,impact,w.id,attachmentId,true,Math.round(420+impactT*8));
  }
  private performBayonetCharge(){
     const id=this.currentSpecialActionAttachment();
     if(id!=="grip_bayonet_charge"||!this.alive||!this.sprinting||this.bayonetChargeActive||performance.now()<this.localBayonetReadyAt)return;
     const from:Vec3=[this.pos.x,this.pos.y,this.pos.z],dir:Vec3=[Math.sin(this.yaw),0,Math.cos(this.yaw)];
     this.bayonetChargeActive=true;this.bayonetChargeYaw=this.yaw;this.bayonetChargeDir.set(...dir);
     this.bayonetChargeStartedAt=performance.now();this.sprinting=true;this.aiming=false;this.reloading=false;
     this.vel.set(dir[0]*MOVEMENT.walk*MOVEMENT.sprintMultiplier,0,dir[2]*MOVEMENT.walk*MOVEMENT.sprintMultiplier);
     this.startBayonetChargeVisuals();
     if(this.opts.online)this.socket?.emit("message",{t:"bayonetCharge",origin:from,dir,weaponId:this.weaponId} as C2S);
   }
   private finishBayonetCharge(reason:"hit"|"exhausted"|"blocked",notifyServer=true){
     if(!this.bayonetChargeActive)return;
     this.bayonetChargeActive=false;this.sprinting=false;this.aiming=false;
     this.localBayonetReadyAt=performance.now()+BAYONET_CHARGE_COOLDOWN_MS;
     this.endBayonetChargeVisuals();
     if(this.opts.online&&notifyServer)this.socket?.emit("message",{t:"bayonetChargeEnd",weaponId:this.weaponId,reason} as C2S);
   }
   private startBayonetChargeVisuals(){
     this.endBayonetChargeVisuals();
     // Charging is communicated by the thrust pose, the blade and the FOV kick.
     // The old concentric torus "speed rings" were removed: they cluttered the
     // centre of the screen and obscured what the charge was about to hit.
     const tunnel=new THREE.Group();
     // A very light forward vignette admits motion without drawing circles.
     const sweep=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.2),
       new THREE.MeshBasicMaterial({color:0x9bb7cc,transparent:true,opacity:.035,depthWrite:false,
         side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
     sweep.position.set(0,-.06,-1.35);tunnel.add(sweep);
     tunnel.userData.sweep=sweep;
     this.camera.add(tunnel);this.bayonetTunnelGroup=tunnel;
     const blade=new THREE.Group();
     const steel=new THREE.Mesh(new THREE.ConeGeometry(.035,.46,4),
       new THREE.MeshStandardMaterial({color:0xc9d9e8,metalness:.8,roughness:.25}));
     steel.rotation.x=-Math.PI/2;steel.position.set(.10,-.08,-.78);blade.add(steel);
     const guard=new THREE.Mesh(new THREE.BoxGeometry(.20,.025,.04),
       new THREE.MeshStandardMaterial({color:0x5c6470,metalness:.7,roughness:.35}));
     guard.position.set(.10,-.08,-.56);blade.add(guard);
     this.camera.add(blade);this.bayonetChargeBlade=blade;
     this.renderer.domElement.style.filter="blur(1px)";
   }
   private endBayonetChargeVisuals(){
     if(this.bayonetTunnelGroup){this.camera.remove(this.bayonetTunnelGroup);this.bayonetTunnelGroup.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const m=o.material;if(Array.isArray(m))m.forEach(x=>x.dispose());else m.dispose();}});this.bayonetTunnelGroup=null;}
     if(this.bayonetChargeBlade){this.camera.remove(this.bayonetChargeBlade);this.bayonetChargeBlade.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});this.bayonetChargeBlade=null;}
     if(this.renderer?.domElement)this.renderer.domElement.style.filter="";
   }
   private updateBayonetChargeVisuals(dt:number){
     if(!this.bayonetChargeActive||!this.bayonetTunnelGroup)return;
     const sweep=this.bayonetTunnelGroup.userData.sweep as THREE.Mesh|undefined;
     if(!sweep)return;
     const material=sweep.material as THREE.MeshBasicMaterial;
     material.opacity=.03+Math.sin(performance.now()*.012)*.012;
     sweep.position.x=Math.sin(performance.now()*.009)*.05;
   }
   private toggleSpecialFireMode(){
    // The attachment list lives in weapon-behaviour so the toggle, the HUD label
    // and the rotation cannot disagree about which attachments have a second
    // firing mode.
    if(!alternateFireAttachment(this.getCurrentAttachments()))return;
    this.specialFireMode=!this.specialFireMode;this.sound.play("swap",{volume:.28});
  }
  /** Attachments of the equipped weapon.
   *
   * Resolved once, when the weapon was equipped (see equipWeapon), so the stats
   * in use and the attachments they came from can never disagree. This used to
   * re-derive the map from the slot, with a special branch for Gun Game's kit —
   * three ways to answer one question.
   */
  private getCurrentAttachments(): AttachmentMap {
    return this.equipped.attachments;
  }

  // Returns the weapon skin ID for the CURRENTLY active slot (primary/secondary/melee).
  // Skins are per-weapon (like attachments) — each slot has its own skin so
  // changing a skin on one weapon doesn't change it for the others. In Gun Game
  // the weapon cycles through a clean progression and ignores Armory skins.
  private getCurrentSkinId(): string {
    if (this.opts.mode === "gungame") return "default";
    if(this.currentSlot==="wonder")return "default";
    if (this.currentSlot === "secondary") return this.opts.loadout.secondaryWeaponSkinId ?? this.opts.loadout.weaponSkinId;
    if (this.currentSlot === "melee") return this.opts.loadout.meleeWeaponSkinId ?? this.opts.loadout.weaponSkinId;
    return this.opts.loadout.weaponSkinId;
  }

  private onResize = () => {
    if (!this.container) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  // ---- Offline bots ----
  /** Range dummies are regular hit-detectable combatants. Only scripted
   * side-to-side targets move; none shoot or award profile progression.
   */
  /** Range-only billboard signs are visual: never inject collision into the
   * bullet or player path, and always dispose their canvas textures on exit.
   */
  private addRangeStationSign(label:string,detail:string,x:number,y:number,z:number,color:string,width=5.6){
    const canvas=document.createElement("canvas");
    canvas.width=768;canvas.height=192;
    const ctx=canvas.getContext("2d");
    if(!ctx)return;
    ctx.fillStyle="#0c1420";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle=color;ctx.fillRect(0,0,canvas.width,10);
    ctx.strokeStyle=color;ctx.lineWidth=8;ctx.strokeRect(4,4,canvas.width-8,canvas.height-8);
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#f2f7fa";ctx.font="bold 65px sans-serif";
    ctx.fillText(label,canvas.width/2,72,canvas.width-52);
    ctx.fillStyle=color;ctx.font="bold 34px sans-serif";
    ctx.fillText(detail,canvas.width/2,149,canvas.width-48);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,1.4),
      new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,depthWrite:false}));
    mesh.position.set(x,y,z);
    mesh.rotation.y=Math.PI; // face the shooter entering from negative Z
    this.scene.add(mesh);
    this.rangeSignMeshes.push(mesh);
  }

  private setupFiringRangeTargets() {
    RANGE_TARGETS.forEach((point, i) => {
      const id = "range_target_" + i;
      const c: Combatant = {
        id, name: ["Near Target", "Mid Target", "Far Target", "Long Target"][i],
        team: "red", isBot: true, isSelf: false,
        pos: [...point], yaw: Math.PI, pitch: 0,
        health: MAX_HEALTH, alive: true, weaponId: "pistol_side",
        weaponSkinId: "default", playerSkinId: "red",
        kills: 0, deaths: 0, score: 0,
      };
      this.combatants.set(id, c);
      this.addCombatantMesh(c);
    });
    RANGE_MOVING_TARGETS.forEach(target => {
      const c: Combatant = {
        id: "range_mover_" + target.id, name: target.name,
        team: "red", isBot: true, isSelf: false,
        pos: movingRangeTargetPosition(target, 0),
        yaw: Math.PI, pitch: 0,
        health: MAX_HEALTH, alive: true,
        weaponId: "pistol_side", weaponSkinId: "default", playerSkinId: "blue",
        kills: 0, deaths: 0, score: 0,
      };
      this.combatants.set(c.id, c);
      this.addCombatantMesh(c);
      // Cyan tracks identify moving lanes (visual geometry, not collision).
      const track = new THREE.Mesh(
        new THREE.BoxGeometry(target.halfTravel * 2 + 0.4, 0.03, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x24d4ec }),
      );
      track.position.set(target.center[0], 0.065, target.center[2]);
      this.scene.add(track);
    });
    // Material stations occupy the two outer side corridors, not the center
    // lane. Each has a real, respawning enemy target behind its sample panel,
    // allowing damage comparison between normal ammo and Penetrator Rounds.
    const materialColors:Record<string,string>={
      glass:"#76dbea",thin_wood:"#d4a574",light_cover:"#dfc28c",
      sheet_metal:"#a5bacc",concrete:"#f0a7a7",
    };
    for(const station of RANGE_MATERIAL_STATIONS){
      const c:Combatant={
        id:"range_material_target_"+station.id,
        name:station.label+" · Test Dummy",
        team:"red",isBot:true,isSelf:false,pos:[...station.target],
        yaw:Math.PI,pitch:0,health:MAX_HEALTH,alive:true,
        weaponId:"pistol_side",weaponSkinId:"default",playerSkinId:"red",
        kills:0,deaths:0,score:0,
      };
      this.combatants.set(c.id,c);
      this.addCombatantMesh(c);
      this.addRangeStationSign(station.label,station.behavior,station.x,2.68,-.95,
        materialColors[station.material]);
      const line=new THREE.Mesh(new THREE.BoxGeometry(4.7,.025,.14),
        new THREE.MeshBasicMaterial({color:new THREE.Color(materialColors[station.material])}));
      line.position.set(station.x,.058,RANGE_MATERIAL_SHOOT_Z);
      this.scene.add(line);
    }
    // Mark the firing line and fixed target distances without bullet-blocking cover.
    for (const z of [-28, -10, 1, 13, 25]) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(18, 0.025, 0.12),
        new THREE.MeshBasicMaterial({ color: z === -28 ? 0xffbb55 : 0x4b6172 }));
      marker.position.set(0, 0.055, z);
      this.scene.add(marker);
    }
  }

  /** Advance target positions before projectile/hitscan resolution each frame.
   * Dead dummies stay down briefly, then rejoin their lane at the current phase.
   */
  private tickFiringRangeTargets(dt: number) {
    this.rangeTimeSec += Math.max(0, dt);
    for (const target of RANGE_MOVING_TARGETS) {
      const c = this.combatants.get("range_mover_" + target.id);
      if (c?.alive) c.pos = movingRangeTargetPosition(target, this.rangeTimeSec);
    }
  }

  private setupOfflineBots() {
    let i = 0;
    const skinRotation = Math.floor(Math.random()*BOT_OPERATIVE_SKINS.length);
    const isGungame = this.opts.mode === "gungame";
    for (let n = 0; n < this.opts.botCount; n++) {
      const team = (this.opts.mode === "tdm" || this.opts.mode === "killconfirmed" || this.opts.mode === "ctf") ? (i % 2 === 0 ? "red" : "blue") : "ffa";
      const id = "bot_" + n;
      const sp = this.pickSpawn(team);
      const teamSlot = team === "ffa" ? i : Math.floor(i/2);
      const archetype = botArchetypeForSlot(teamSlot);
      const perk=this.opts.mode==="frontier"?undefined:botPerkForMode(this.opts.mode,1,Math.random,archetype);
      const baseWid = isGungame ? this.gungameWeapons[0] : botArchetypeWeapon(archetype,Math.floor(Math.random()*botArchetypeWeapons(archetype).length));
      const baseAttachments=botAttachmentsForMode(this.opts.mode,archetype,baseWid);
      const frontierKit=this.opts.mode==="frontier"?frontierLoadoutForPreset({
        weaponId:baseWid,weaponSkinId:"default",playerSkinId:botOperativeSkinId(i,skinRotation),
        attachments:baseAttachments,
      },FRONTIER_BOT_PRESET_BY_ARCHETYPE[archetype]):undefined;
      const wid=frontierKit?(frontierKit.emptyPrimary?(frontierKit.secondaryWeaponId??"pistol_side"):frontierKit.weaponId):baseWid;
      const ai=this.makeBotAI(sp,undefined,archetype);
      ai.moveSpeed*=botMovementPerkMultiplier(perk);
      ai.primaryWeaponId=frontierKit?.weaponId??wid;
      ai.primaryAttachments=frontierKit?.attachments??baseAttachments;
      ai.attachments=frontierKit?.emptyPrimary?(frontierKit.secondaryAttachments??emptyBotAttachments()):ai.primaryAttachments;
      if(frontierKit){
        ai.secondaryWeaponId=frontierKit.secondaryWeaponId;
        ai.secondaryAttachments=frontierKit.secondaryAttachments??emptyBotAttachments();
        ai.secondaryAmmoInMag=frontierKit.emptyPrimary?0:botMagazineCapacity(frontierKit.secondaryWeaponId??"pistol_side",frontierKit.secondaryAttachments);
        ai.frontierPresetId=frontierKit.frontierPresetId;
      }else if(perk==="well_prepared"){
        ai.secondaryWeaponId=botSecondaryPrimary(wid,Math.random,archetype);
        ai.secondaryAttachments=botAttachmentsForMode(this.opts.mode,archetype,ai.secondaryWeaponId);
        ai.secondaryAmmoInMag=botMagazineCapacity(ai.secondaryWeaponId,ai.secondaryAttachments);
      }
      const wonderId=perk==="wonder_weapon" ? botWonderForMode(this.opts.mode) : undefined;
      const c: Combatant = {
        id, name: "Bot-" + (n + 1), team, isBot: true, isSelf: false,
        perkId:perk,botWonderId:wonderId,
        pos: sp, yaw: 0, pitch: 0, health: MAX_HEALTH, alive: true,
        weaponId: wid, weaponSkinId: "default", playerSkinId: botOperativeSkinId(i,skinRotation),
        kills: 0, deaths: 0, score: 0,
        ai,
        gungameIndex: isGungame ? 0 : undefined,
      };
      if(c.ai)c.ai.ammoInMag=botMagazineCapacity(wid,c.ai.attachments);
      this.combatants.set(id, c);
      if(wonderId){
        const wonder=weaponById(wonderId).wonder;
        if(wonder?.kind==="shield"){
          c.riotShieldHp=this.opts.mode==="survival"?RIOT_SHIELD_HP:0;
          c.riotShieldReadyAt=this.opts.mode==="survival"?0:performance.now()+RIOT_SHIELD_RECHARGE_MS;
        }else if(wonder){
          this.botWonderCharges.set(id,this.opts.mode==="survival"
            ?fullWonderCharges(wonder):drainedWonderCharges(wonder,performance.now()));
        }
      }
      this.addCombatantMesh(c);
      i++;
    }
    if (this.opts.mode === "tdm" || this.opts.mode === "killconfirmed" || this.opts.mode === "ctf") {
      const redCount = [...this.combatants.values()].filter((c) => c.team === "red").length;
      const blueCount = [...this.combatants.values()].filter((c) => c.team === "blue").length;
      (this.opts as any).team = redCount <= blueCount ? "red" : "blue";
    }
  }

  // Construct a fresh BotAI with humanization fields initialized. Skill is rolled
  // based on bot difficulty (easy = 0.28..0.45, normal = 0.45..0.65, hard = 0.65..0.80,
  // veteran = 0.80..0.95). "mixed" rolls a random difficulty per bot. Higher skill =
  // faster reaction, tighter aim, fewer misses. The resolved difficulty is stored on
  // the BotAI so per-kill rewards can scale with the victim's tier.
  private makeBotAI(sp: Vec3, overrideDifficulty?: Exclude<BotDifficulty, "mixed">, archetype: BotArchetype = "rifleman"): BotAI {
    const skillRange: Record<Exclude<BotDifficulty, "mixed">, [number, number]> = {
      easy: [0.28, 0.45],
      normal: [0.45, 0.65],
      hard: [0.65, 0.80],
      veteran: [0.80, 0.95],
    };
    // Resolve "mixed" by rolling a random tier for this bot.
    let diff: Exclude<BotDifficulty, "mixed">;
    if (overrideDifficulty) {
      diff = overrideDifficulty;
    } else if (this.botDifficulty === "mixed") {
      const opts: Exclude<BotDifficulty, "mixed">[] = ["easy", "normal", "hard", "veteran"];
      diff = opts[Math.floor(Math.random() * opts.length)];
    } else {
      diff = this.botDifficulty;
    }
    const [lo, hi] = skillRange[diff];
    const skill = lo + Math.random() * (hi - lo);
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
      moveSpeed: (0.55 + Math.random() * 0.3) * botMoveMultiplier(diff) * botPersonality(archetype).moveScale,
      attachments: { sight: null, barrel: null, grip: null, magazine: null },
      wantsHighGround: Math.random() < botArchetypeHighGroundChance(archetype,botTactics(diff).highGround),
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
      wantsReload: false,
      difficulty: diff,
      archetype,
      stuckSince: 0,
      lastPosX: sp[0],
      lastPosZ: sp[2],
    };
  }

  // ---- Survival mode (offline solo) ----
  // Endless waves of escalating bots. Player has a shared reinforcement pool;
  // each death consumes one. When the pool is empty and the player dies, game over.
  private setupSurvival() {
    (this.opts as any).team = "blue";
    this.survivalMaxReinforcements = 0;
    this.survivalReinforcements = 0;
    this.survivalObjective=undefined;
    this.survivalWave = 0;
    this.survivalUpgradeRanks={};
    this.survivalPlayerRanks={};
    this.survivalSelfReviveUsedWave=-1;
    this.survivalDowned=false;
    this.survivalDownedUntil=0;
    this.survivalUpgradeOffer=undefined;
    this.survivalRerolls=1;
    this.survivalLastKillAt=-Infinity;
    this.survivalLastHeadshotKillAt=-Infinity;
    this.survivalPrepLeft = 2;       // short initial prep before wave 1
    this.survivalWaveActive = false;
    this.timeLeft = 99999;           // survival has no time limit
  }

  private startSurvivalWave(reinforcement = false) {
    if(!reinforcement){
    if(this.survivalUpgradeOffer){
      this.survivalUpgradeRanks=chooseSurvivalUpgrade(this.survivalUpgradeRanks,this.survivalUpgradeOffer.choices[0]);
      this.survivalUpgradeOffer=undefined;
    }
    this.health=Math.min(MAX_HEALTH,this.health+survivalWaveHealing(this.survivalUpgradeRanks));
    // Clear obsolete phases and Wonder stocks from previous waves.
    this.survivalBossTimers.clear();
    this.botWonderCharges.clear();
    this.survivalWave += 1;
    this.survivalWaveActive = true;
    // Operations use clean mission-update cues rather than the low Survival horn.
    if (this.operation) {
      if (this.survivalWave === 1) this.announceOperationObjective();
    } else {
      this.sound.play("wave_start", { volume: 0.7 });
    }
    // ---- Round 18-b: wave banner ----
    // Set the banner timestamp so the HUD shows "WAVE N — X enemies incoming"
    // for ~3.5 seconds after the wave starts.
    this.survivalWaveBannerAt = performance.now();
    }
    const mutators=survivalWaveMutators(this.survivalTier,this.survivalWave);
    if(!reinforcement)this.survivalObjective=this.operation ? undefined : createSurvivalObjective(this.survivalWave,mutators.boss,this.map.spawns.ffa);
    const squadSize=this.operation ? 1+[...this.combatants.values()].filter(c=>!c.isBot&&!c.isSelf&&c.alive).length : 1;
    const encounter=this.operation ? operationEncounter(operationById(this.operation.missionId)!,this.operation.stage,this.operation.difficulty,squadSize,this.operation.optionalChallengeStatus==='failed'):undefined;
    const count=(reinforcement ? encounter?.reinforcementCount : encounter?.count) ?? Math.min(40,Math.ceil(survivalWaveBotCount(this.survivalWave)*mutators.spawnMul))+(mutators.boss ? 1 : 0);
    const bossWave=mutators.boss||!!encounter?.boss;
    const hpMul=survivalWaveHealthMul(this.survivalWave)*mutators.healthMul;
    const commanderObjective=encounter?.boss&&this.operation?operationById(this.operation.missionId)?.objectives[this.operation.stage]:undefined;
    const commanderSite=commanderObjective?operationSite(this.map,commanderObjective.site):undefined;
    const escortPos=this.operation?.escortPos;
    // Curated Survival arsenal; launchers are allowed, long-range snipers excluded.
    const botWeapons = SURVIVAL_BOT_WEAPONS.map(w=>w.id);
    const skinRotation = Math.floor(Math.random()*BOT_OPERATIVE_SKINS.length);
    // ---- Round 18-b: spread out spawns ----
    // Use FFA spawn list (typically 20 points across the whole map) instead of
    // red-team-only spawns (typically 10 points on one side). This spreads
    // bots across the entire arena so the player isn't swarmed from one
    // direction. The pickSpawn function already maximizes distance from
    // other combatants + the player, so bots naturally spread out.
    for (let n = 0; n < count; n++) {
      const boss=bossWave && n === count-1;
      const elite=!boss && !bossWave && this.survivalWave>=5 && this.survivalWave%5===0 &&
        n===count-1;
      const id=(boss ? "svboss_" : elite ? "svelite_" : "svbot_")+this.survivalWave+"_"+n+(this.operation ? "_"+this.operation.pulse : "");
      const commanderSpawn=boss&&commanderSite?this.map.spawns.ffa
        .filter(p=>Math.hypot(p[0]-commanderSite[0],p[2]-commanderSite[2])>6&&
          (!escortPos||Math.hypot(p[0]-escortPos[0],p[2]-escortPos[2])>6)&&
          Math.hypot(p[0]-this.pos.x,p[2]-this.pos.z)>6&&
          [...this.combatants.values()].every(c=>!c.alive||Math.hypot(p[0]-c.pos[0],p[2]-c.pos[2])>6))
        .sort((a,b)=>Math.hypot(a[0]-commanderSite[0],a[2]-commanderSite[2])-Math.hypot(b[0]-commanderSite[0],b[2]-commanderSite[2]))[0]:undefined;
      const sp=commanderSpawn?[...commanderSpawn] as Vec3:this.pickSpawn("ffa");
      const wid = boss ? "lmg_hv" : botWeapons[Math.floor(Math.random()*botWeapons.length)];
      const role=survivalRoleForSlot(encounter?.roleWave ?? this.survivalWave,n,boss,elite);
      const perk=boss||role?"steady":botPerkForMode("survival",this.survivalWave);
      const wonderId=perk==="wonder_weapon"?botWonderForMode("survival"):undefined;
      const ai=this.makeBotAI(sp,this.operation?.difficulty==='mixed'?undefined:encounter?.difficulty ?? survivalBotDifficulty(this.survivalTier,this.survivalWave),botArchetypeForCategory(weaponById(wid).category));
      ai.moveSpeed*=mutators.speedMul*(boss ? 1.3:1)*botMovementPerkMultiplier(perk);
      ai.skill=Math.min(0.98,ai.skill+mutators.skillBoost);
      if(mutators.skillBoost>0) ai.difficulty="veteran";
      ai.ammoInMag=weaponById(wid).stats.magSize;
      if(boss) this.survivalBossTimers.set(id,{phase:0,nextPhaseAt:performance.now()+5000,nextSkillAt:performance.now()+8500});
      const c: Combatant = {
        survivalRole:role,survivalAbilityLeft:role==="engineer"?6:4,
        survivalMaxHealth:Math.round(MAX_HEALTH*hpMul*(boss?6:elite?2.2:survivalRoleHealthMultiplier(role))),
        id, name: role ? `${SURVIVAL_ROLE_INFO[role].label} · W${this.survivalWave}` : boss ? (encounter?.boss ? "COMMANDER · ZERO HOUR" : `BOSS · W${this.survivalWave}`) : elite ? `ELITE · W${this.survivalWave}` : `W${this.survivalWave}·${n + 1}`, team: "red", isBot: true, isSelf: false,
        perkId:perk,botWonderId:wonderId,
        pos: sp, yaw: 0, pitch: 0, health: Math.round(MAX_HEALTH * hpMul * (boss ? 6 : elite ? 2.2 : survivalRoleHealthMultiplier(role))), alive: true,
        bossMaxHealth:boss?Math.round(MAX_HEALTH*hpMul*6):undefined,
        eliteMaxHealth:elite?Math.round(MAX_HEALTH*hpMul*2.2):undefined,
        weaponId: wid, weaponSkinId: "default", playerSkinId: boss ? SURVIVAL_BOSS_SKIN_ID : botOperativeSkinId(n,skinRotation),
        kills: 0, deaths: 0, score: 0,
        ai,
      };
      this.combatants.set(id, c);
      if(wonderId){
        const wonder=weaponById(wonderId).wonder;
        if(wonder?.kind==="shield"){
          c.riotShieldHp=this.opts.mode==="survival"?RIOT_SHIELD_HP:0;
          c.riotShieldReadyAt=this.opts.mode==="survival"?0:performance.now()+RIOT_SHIELD_RECHARGE_MS;
        }else if(wonder){
          this.botWonderCharges.set(id,this.opts.mode==="survival"
            ?fullWonderCharges(wonder):drainedWonderCharges(wonder,performance.now()));
        }
      }
      this.addCombatantMesh(c);
    }
    this.survivalEnemiesLeft = [...this.combatants.values()].filter(c=>c.isBot&&c.alive).length;
  }

  private announceOperationObjective() {
    const mission = this.operation ? operationById(this.operation.missionId) : undefined;
    const goal = mission?.objectives[this.operation?.stage ?? 0];
    if (!goal) return;
    this.operationNotice = { kind: "objective", message: "NEW OBJECTIVE · " + goal.label, at: performance.now() };
    this.sound.play("objective_assigned", { volume: 0.75, throttleMs: 250 });
  }

  private applyOperationFeedback(events: ReturnType<typeof operationFeedbackEvents>) {
    if (!events.length) return;
    if (events.some(event => event.kind === "objective")) {
      // A task transition can coincide with a sprint/burst/reload edge. Clear
      // both local and server-side firing locks so the next task starts clean.
      this.sprinting = false;
      this.reloading = false;
      this.burstShotsLeft = 0; this.fanHammerBurstActive = false;
      this.burstNextAt = 0;
      this.burstEndsAt = 0;
    }
    this.operationNotice = {
      kind: events.some(event => event.kind === "objective") ? "objective" : events[0].kind,
      message: events.map(event => event.message).join(" · "),
      at: performance.now(),
    };
    this.sound.play(events.some(event => event.kind === "objective") ? "objective_complete" : "intel_recovered",
      { volume: 0.8, throttleMs: 180 });
  }

  private updateSurvival(dt: number) {
    if (this.matchEnded) return;
    if(this.survivalDowned && this.survivalDownedUntil>0 &&
       performance.now()>=this.survivalDownedUntil){
      this.survivalDowned=false;this.survivalDownedUntil=0;
      this.alive=false;this.health=0;
      this.finalizeMatchLocal();
      return;
    }
    if (this.survivalPrepLeft > 0) {
      this.survivalPrepLeft -= dt;
      if (this.survivalPrepLeft <= 0) {
        this.survivalPrepLeft = 0;
        if (!this.survivalWaveActive) this.startSurvivalWave();
      }
    } else if (this.survivalWaveActive) {
      const aliveBots = [...this.combatants.values()].filter((c) => c.isBot && c.alive).length;
      this.survivalEnemiesLeft = aliveBots;
      this.tickSurvivalEncounters(dt);
      const previousOperation=this.operation;
      const previousStage=previousOperation?.stage,previousPulse=previousOperation?.pulse;
      if(this.operation){
        const operationActors=[
          {id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z] as Vec3,alive:this.alive&&!this.survivalDowned,kills:this.kills},
          ...[...this.combatants.values()].filter(c=>!c.isBot&&!c.isSelf).map(c=>({id:c.id,pos:c.pos,alive:c.alive&&!c.downed,kills:c.kills})),
        ];
        const operationEnemies=[...this.combatants.values()].filter(c=>c.isBot).map(c=>({id:c.id,pos:c.pos,alive:c.alive,kills:c.kills}));
        const nextOperation=tickOperation(this.operation,this.map,operationActors,operationEnemies,dt);
        const transports=previousOperation?operationCartTransport(previousOperation,nextOperation,[...operationActors,...operationEnemies]):[];
        for(const transport of transports){
          if(transport.id===this.selfId)this.pos.set(...transport.pos);
          const combatant=this.combatants.get(transport.id);
          if(combatant)combatant.pos=[...transport.pos] as Vec3;
        }
        this.operation=nextOperation;
        if(!this.opts.online&&!previousOperation?.escortComplete&&this.operation.escortComplete&&
          this.operation.escortPayload?.toLowerCase()==='juggernaut'&&this.operation.escortPos){
          const yaw=this.operation.escortYaw??0,cart=this.operation.escortPos;
          const dropPos=juggernautDropPoint(cart,yaw,this.map.cover,this.map.size)??juggernautDropPoint(cart,yaw+Math.PI/2,this.map.cover,this.map.size)??[...cart] as Vec3;
          const landAt=Date.now()+JUGGERNAUT_DROP_MS,id=`operation_juggernaut_${this.operation.missionId}_${Math.floor(Date.now())}`;
          this.addMechDrop(id,this.selfId,dropPos,landAt,landAt+25000,"",false);
        }
        this.applyOperationFeedback(operationFeedbackEvents(previousOperation!,this.operation));
        if(this.operation.status!=="active"){this.survivalWaveActive=false;this.finalizeMatchLocal();return;}
        if(this.operation.stage===previousStage&&this.operation.pulse!==previousPulse)this.startSurvivalWave(true);
      }
      if (this.operation ? this.operation.stage!==previousStage : aliveBots===0&&(!this.survivalObjective||this.survivalObjective.complete)) {
        // wave cleared — cleanup dead bots and start prep for next wave
        this.survivalWaveActive = false;
        for (const [id, c] of this.combatants) {
          if (c.isBot && !c.alive) {
            if (c.group) this.scene.remove(c.group);
            this.combatants.delete(id);
          }
        }
        if(this.survivalTier==="default" && this.survivalWave >= 30) {
          this.finalizeMatchLocal();
          return;
        }
        const bossCleared=survivalWaveMutators(this.survivalTier,this.survivalWave).boss;
        if(bossCleared)this.survivalRerolls++;
        if(!this.operation&&(survivalUpgradeDue(this.survivalWave)||bossCleared)){
          this.survivalPrepLeft=survivalPrepSeconds(this.survivalWave);
          this.survivalUpgradeOffer={wave:this.survivalWave,
            choices:generateSurvivalUpgradeChoices(this.survivalUpgradeRanks,Math.random,[],bossCleared),
            rerollsRemaining:this.survivalRerolls};
        }else this.survivalPrepLeft=survivalPrepSeconds(this.survivalWave);
      }
    }
  }

  private updateSurvivalObjectiveMarkers(){
    const o=this.survivalWaveActive?this.survivalObjective:undefined;
    const key=o&&!o.complete?JSON.stringify([o.kind,o.sites,o.kind==="supplies"?!!o.carrierId:o.progress>=3]):"";
    if(key===this.survivalObjectiveMarkerKey)return;
    this.survivalObjectiveMarkerKey=key;
    for(const marker of this.survivalObjectiveMarkers){
      this.scene.remove(marker);
      marker.traverse(node=>{
        if(node instanceof THREE.Mesh)node.geometry.dispose();
        if(node instanceof THREE.Mesh||node instanceof THREE.Sprite){
          for(const m of Array.isArray(node.material)?node.material:[node.material]){
            if("map" in m)(m.map as THREE.Texture|null)?.dispose();m.dispose();
          }
        }
      });
    }
    this.survivalObjectiveMarkers=[];
    if(!o||o.complete)return;
    const site=survivalObjectiveSite(o),index=o.sites.indexOf(site);
    const marker=new THREE.Group();marker.position.set(...site);
    const ring=new THREE.Mesh(new THREE.RingGeometry(2.7,3,48),
      new THREE.MeshBasicMaterial({color:0x22d3ee,side:THREE.DoubleSide,transparent:true,opacity:.8,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.08;marker.add(ring);
    const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.4),new THREE.MeshBasicMaterial({color:0x22d3ee,depthTest:false}));
    beacon.position.y=3;beacon.renderOrder=1000;marker.add(beacon);
    const label=this.makeTextSprite((index===0?"A":"B")+" · "+(o.kind==="supplies"?(o.carrierId?"DELIVER":"SUPPLIES"):o.kind==="defend"?"DEFEND":"TERMINAL"),"blue");
    label.position.y=3.8;label.material.depthTest=false;label.renderOrder=1001;marker.add(label);
    this.scene.add(marker);this.survivalObjectiveMarkers.push(marker);
  }

  private tickSurvivalEncounters(dt:number){
    const actors:SurvivalActor[]=[...this.combatants.values()].filter(c=>c.isBot).map(c=>({
      id:c.id,pos:c.pos,alive:c.alive,health:c.health,maxHealth:c.survivalMaxHealth??MAX_HEALTH,
      role:c.survivalRole,abilityLeft:c.survivalAbilityLeft}));
    const visible=(a:Vec3,b:Vec3)=>this.hasLineOfSight([a[0],a[1]+1,a[2]],[b[0],b[1]+1,b[2]]);
    const events=tickSurvivalSpecialists(actors,dt,visible);
    for(const a of actors){const c=this.combatants.get(a.id);if(c)c.survivalAbilityLeft=a.abilityLeft;}
    for(const e of events){
      const owner=this.combatants.get(e.ownerId);if(!owner)continue;
      const effect=this.combatants.get(e.targetId??e.ownerId);
      if(effect)this.spawnEquipmentVisual([effect.pos[0],effect.pos[1]+1,effect.pos[2]],e.kind==="heal"?0x4ade80:e.kind==="pulse"?0xc084fc:0x38bdf8);
      if(e.kind==="pulse")this.sound.play("equipment_taser",{volume:.2});
      if(e.kind==="heal"){const target=this.combatants.get(e.targetId!);if(target)target.health=Math.min(target.survivalMaxHealth??MAX_HEALTH,target.health+(e.amount??0));}
      if(e.kind==="sentry"){
        const candidate=turretDeployPosition(owner.pos,owner.yaw,this.map.cover,this.map.size);
        const pos:Vec3=[candidate[0],botGroundHeight(this.map.cover,candidate[0],candidate[2],candidate[1]),candidate[2]];
        for(const [id,t] of this.bulletSpitters)if(t.ownerId===owner.id)this.removeBulletSpitter(id);
        this.placeBulletSpitter("engineer_"+owner.id,owner.id,pos,owner.yaw,Date.now()+TURRET_LIFETIME_MS,true);
      }
      if(e.kind==="pulse"&&this.alive&&Math.hypot(this.pos.x-owner.pos[0],this.pos.y-owner.pos[1],this.pos.z-owner.pos[2])<=7&&visible(owner.pos,[this.pos.x,this.pos.y,this.pos.z]))
        this.takeDamage(22*.65*survivalWaveDamageMul(this.survivalWave)*survivalWaveMutators(this.survivalTier,this.survivalWave).damageMul,owner.name,owner.team,false,owner.weaponId);
    }
    for(const [id,t] of this.bulletSpitters)if(this.combatants.get(t.ownerId)?.survivalRole==="engineer"&&!this.combatants.get(t.ownerId)?.alive)this.removeBulletSpitter(id);
    tickSurvivalObjective(this.survivalObjective,[{id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],
      alive:this.alive&&!this.survivalDowned,health:this.health,maxHealth:MAX_HEALTH}],actors,dt,visible);
  }

  private combatantAppearance(c:Combatant):string {
    return JSON.stringify([c.playerSkinId,c.team,c.name,c.nameplateId]);
  }

  /** Reused by initial construction and weapon-only swaps. Body joints,
   * skin materials, labels and armor survive ordinary weapon changes. */
  private buildCombatantWeapon(c:Combatant) {
    const optionalDetails:THREE.Object3D[]=[];
    const weaponFinish = weaponSkinById(c.weaponId==="wonder_turret"?"default":c.weaponSkinId);
    const fullWorldLegendary = coatsAllWeaponParts(weaponFinish) || weaponFinish.id === "carbon";
    const worldDefaultTint = weaponFinish.id === "default"
      ? c.weaponId === "wonder_hellfire" ? "#db3a14"
        : c.weaponId === "wonder_deadlock" ? "#51246e"
        : weaponFinish.color
      : weaponFinish.color;
    const weaponMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(worldDefaultTint),
      roughness: weaponFinish.roughness, metalness: weaponFinish.metalness,
      emissive: new THREE.Color(weaponFinish.emissive ?? "#000000"),
      emissiveIntensity: weaponFinish.emissiveIntensity ?? 0,
    });
    if (weaponFinish.id === "carbon") {
      weaponMat.map = this.createCarbonTexture();
      weaponMat.color.set(0xffffff);
    }
    if (weaponFinish.prestige || (["wonder_singularity","wonder_stormweaver"].includes(c.weaponId) && weaponFinish.id==="default")) {
      weaponMat.map = this.createPrestigeTexture(weaponFinish.prestige ?? "cosmic");
      weaponMat.color.set(0xffffff);
    }

    // ---- Third-person weapon (model faces character-forward +Z) ----
    // The procedural weapon builder is camera-local (-Z forward). Its geometry,
    // hand contacts and muzzle direction are all rotated by 180° about Y for
    // soldiers, so rifles actually point ahead of the character.
    const weaponStub = new THREE.Group();
    const wcat = weaponById(c.weaponId).category;
    const wid = c.weaponId;
    if (wcat === "melee") {
      // World-space opponents carry the same identifiable blade/haft
      // profiles as first-person and F quick melee, rotated toward +Z.
      weaponStub.rotation.x=-Math.PI/2.7;
      const visual=new THREE.Group();
      visual.rotation.y=Math.PI;
      visual.scale.setScalar(BOT_WEAPON_VISUAL_SCALE);
      const grip=new THREE.MeshStandardMaterial({color:0x323f47,metalness:.3,roughness:.78});
      buildMeleeWeaponParts(wid,weaponMat,grip,(part,x,y,z)=>{
        part.position.set(x,y,z);visual.add(part);
      });
      batchStaticPropMeshes(visual);
      weaponStub.add(visual);
    } else {
      // Other players/bots carry the SAME distinctive weapon silhouettes as the
      // local player. The first-person builder points toward camera -Z; rotate
      // its output 180° so it points forward (+Z) in the humanoid's hands.
      const visual = new THREE.Group();
      visual.rotation.y = Math.PI;
      visual.scale.setScalar(BOT_WEAPON_VISUAL_SCALE);
      const weaponFurniture = fullWorldLegendary
        ? weaponMat
        : new THREE.MeshStandardMaterial({ color: 0x28323b, roughness: 0.82, metalness: 0.18 });
      if(c.akimbo&&isAkimboWeapon(wid,"grip_akimbo")){
        // Two receivers with symmetric true grip contacts: remote players also dual wield.
        for(const hand of ["left","right"] as const){
          const sign=hand==="left"?1:-1; // builder is rotated 180deg on Y
          const shiftX=sign*(wcat==="shotgun"?.42:.28)/BOT_WEAPON_VISUAL_SCALE;
          const shiftY=-.035/BOT_WEAPON_VISUAL_SCALE;
          const muzzleZ=buildFirstPersonWeapon(wid,weaponMat,weaponFurniture,(mesh,x,y,z)=>{
            mesh.position.set(x+shiftX,y+shiftY,z);
            visual.add(mesh);
          },fullWorldLegendary?weaponMat:undefined,
            weaponFinish.id!=="default"?(weaponFinish.id==="gold"?weaponFurniture:weaponMat):undefined);
          // Each receiver's hardware duplicates the owner's actual sight and
          // barrel attachment instead of showing bare guns to other players.
          if(c.akimboBarrelId){
            const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.2,10),weaponFurniture);
            barrel.rotation.x=Math.PI/2;
            barrel.position.set(shiftX,shiftY,muzzleZ-.1);
            visual.add(barrel);
          }
          if(c.akimboSightId){
            const laser=c.akimboSightId==="sight_laser";
            const sight=new THREE.Group();
            if(laser){
              const housing=new THREE.Mesh(new THREE.BoxGeometry(.055,.045,.075),weaponFurniture);
              sight.add(housing);
              const emitter=new THREE.Mesh(new THREE.SphereGeometry(.012,8,6),
                new THREE.MeshBasicMaterial({color:0xff3333}));
              emitter.position.z=-.042;
              sight.add(emitter);
            }else{
              // Lightweight open-frame reflex/holo hardware; no blocked optic window.
              for(const side of [-1,1]){
                const upright=new THREE.Mesh(new THREE.BoxGeometry(.009,.07,.012),weaponFurniture);
                upright.position.x=side*.041;sight.add(upright);
              }
              const bridge=new THREE.Mesh(new THREE.BoxGeometry(.092,.009,.012),weaponFurniture);
              bridge.position.y=.034;sight.add(bridge);
            }
            sight.position.set(shiftX,shiftY+.105,-.16);
            visual.add(sight);
          }
        }
      }else{
        buildFirstPersonWeapon(wid,weaponMat,weaponFurniture,(mesh,x,y,z)=>{
          mesh.position.set(x,y,z);visual.add(mesh);
        },fullWorldLegendary?weaponMat:undefined,
          weaponFinish.id!=="default"?(weaponFinish.id==="gold"?weaponFurniture:weaponMat):undefined);
      }
      if(c.charmId && c.charmId!=="none" && weaponSupportsCharm(weaponById(c.weaponId))){
        const charm=createWeaponCharm(c.charmId);
        if(charm){charm.position.set(...weaponCharmMountPoint(c.weaponId,"thirdPerson"));visual.add(charm);optionalDetails.push(charm);}
      }
      batchStaticPropMeshes(visual);
      weaponStub.add(visual);
    }
    // Place the gun ahead of the chest rather than through it. The right-hand
    // grip is near the trigger; the left hand reaches under the rear handguard.
    // For pistols both hands form a compact two-handed grip, while melee uses
    // a single weapon hand and a relaxed off-hand.
    const weaponBase = new THREE.Vector3(-0.08, wcat === "melee" ? 1.29 : 1.30, 0.36);
    weaponStub.position.copy(weaponBase);
    let weaponHoldRight: THREE.Vector3;
    let weaponHoldLeft: THREE.Vector3;
    if (wcat === "melee") {
      weaponHoldRight = new THREE.Vector3(-0.07, -0.01, 0.015);
      weaponHoldLeft = new THREE.Vector3(0.38, -0.19, -0.28);
    } else {
      const contacts = weaponHoldPoints(wid);
      const toBotHandSpace = ([x, y, z]: [number, number, number]) =>
        new THREE.Vector3(-x, y, -z).multiplyScalar(BOT_WEAPON_VISUAL_SCALE);
      if(c.akimbo&&isAkimboWeapon(wid,"grip_akimbo")){
        // Opposite hands now grip separate trigger guards rather than a support stock.
        weaponHoldRight=toBotHandSpace(contacts.trigger).add(new THREE.Vector3(wcat==="shotgun"?.42:.28,-.035,0));
        weaponHoldLeft=toBotHandSpace(contacts.trigger).add(new THREE.Vector3(wcat==="shotgun"?-.42:-.28,-.035,0));
      }else{
        weaponHoldRight=toBotHandSpace(contacts.trigger);
        weaponHoldLeft=toBotHandSpace(contacts.support);
      }
    }
    return {weaponStub,weaponHoldRight,weaponHoldLeft,weaponBase,weaponMat,optionalDetails};

  }

  // ---- Humanoid model builder ----
  // Articulated body: torso, head, arms (upper+lower), legs (upper+lower), weapon in hands.
  private addCombatantMesh(c: Combatant) {
    // The local player is drawn by the first-person rig only. A second body for
    // ourselves is the "impostor" bug: it stands at spawn wearing our name, our
    // skin and our current weapon, never shoots, never dies and never appears on
    // the scoreboard, because it has no simulation behind it at all.
    if (c.isSelf || c.id === this.selfId) return;
    const skin = playerSkinById(c.playerSkinId);
    const isBoss = isSurvivalBoss(c.id, c.name, c.isBot);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(skin.color),
      roughness: 0.6, metalness: 0.3,
      emissive: skin.emissive ? new THREE.Color(skin.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: skin.emissive ? 0.4 : 0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(skin.accent),
      roughness: 0.5, metalness: 0.4,
      emissive: skin.emissive ? new THREE.Color(skin.emissive) : new THREE.Color(skin.accent),
      emissiveIntensity: 0.3,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7, metalness: 0.2 });
    // Bosses wear a sealed Juggernaut exosuit rather than a legendary
    // operative skin. A neutral undersuit prevents exposed red cosmetic
    // panels from bleeding through the armor and its visor.
    if (isBoss) {
      bodyMat.color.setHex(JUGGERNAUT_VISUAL_PALETTE.shadow);
      bodyMat.emissive.setHex(0);
      bodyMat.emissiveIntensity = 0;
      accentMat.color.setHex(JUGGERNAUT_VISUAL_PALETTE.armor);
      accentMat.emissive.setHex(0);
      accentMat.emissiveIntensity = 0;
    }
    c.skinMaterial = bodyMat;
    const root = new THREE.Group();
    root.userData.appearance=this.combatantAppearance(c);

    // ---- Torso (chest + hips) ----
    const torsoGroup = new THREE.Group();
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.28), bodyMat);
    chest.position.y = 1.2;
    chest.castShadow = true;
    torsoGroup.add(chest);
    // Accent stripe across chest (team color cue)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.3), accentMat);
    stripe.position.y = 1.35;
    torsoGroup.add(stripe);
    // Hips
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.25), darkMat);
    hips.position.y = 0.85;
    hips.castShadow = true;
    torsoGroup.add(hips);
    root.add(torsoGroup);
    // Team identity is independent of the operative skin. Red and blue players
    // keep a readable chest band even when wearing an opposing-colour skin.
    if (c.team === "red" || c.team === "blue") {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.58,0.065,0.33),
        new THREE.MeshBasicMaterial({color:c.team==="red"?0xff4256:0x4fc9ff}));
      band.position.set(0,1.09,0.01);
      torsoGroup.add(band);
    }

    // ---- Head ----
    const headGroup = new THREE.Group();
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), bodyMat);
    head.castShadow = true;
    headGroup.add(head);
    // Visor (accent)
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.02), accentMat);
    visor.position.set(0, 0.02, 0.13);
    headGroup.add(visor);
    headGroup.position.y = 1.62;
    root.add(headGroup);

    // ---- Arms ----
    // The glove is attached to the true end of a two-bone arm rather than a
    // fixed chest-height pose. Each frame IK puts it on a weapon-specific grip.
    const makeArm = (side: 1 | -1) => {
      const upperArmPivot = new THREE.Group();
      upperArmPivot.position.set(side * 0.3, 1.4, 0);
      const upperArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, BOT_UPPER_ARM_LENGTH * 0.94, 0.13), bodyMat,
      );
      upperArm.position.y = -BOT_UPPER_ARM_LENGTH * 0.48;
      upperArm.castShadow = true;
      upperArmPivot.add(upperArm);
      const lowerArmPivot = new THREE.Group();
      lowerArmPivot.position.set(0, -BOT_UPPER_ARM_LENGTH, 0);
      const lowerArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, BOT_FOREARM_LENGTH * 0.94, 0.11), darkMat,
      );
      lowerArm.position.y = -BOT_FOREARM_LENGTH * 0.48;
      lowerArm.castShadow = true;
      lowerArmPivot.add(lowerArm);
      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.115, 0.14), darkMat);
      glove.position.y = -BOT_FOREARM_LENGTH;
      glove.castShadow = true;
      lowerArmPivot.add(glove);
      upperArmPivot.add(lowerArmPivot);
      root.add(upperArmPivot);
      return { upper: upperArmPivot, lower: lowerArmPivot };
    };
    const armL = makeArm(1);
    const armR = makeArm(-1);

    // ---- Legs ----
    const makeLeg = (side: 1 | -1) => {
      const upperLegPivot = new THREE.Group();
      upperLegPivot.position.set(side * 0.13, 0.8, 0);
      const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), darkMat);
      upperLeg.position.y = -0.21;
      upperLeg.castShadow = true;
      upperLegPivot.add(upperLeg);
      const lowerLegPivot = new THREE.Group();
      lowerLegPivot.position.set(0, -0.42, 0);
      const lowerLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.16), darkMat);
      lowerLeg.position.y = -0.2;
      lowerLeg.castShadow = true;
      lowerLegPivot.add(lowerLeg);
      // foot
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.28), bodyMat);
      foot.position.set(0, -0.42, 0.05);
      lowerLegPivot.add(foot);
      upperLegPivot.add(lowerLegPivot);
      root.add(upperLegPivot);
      return { upper: upperLegPivot, lower: lowerLegPivot };
    };
    const legL = makeLeg(1);
    const legR = makeLeg(-1);

    // Visual-only, skin-specific equipment with shared geometry for the Armory.
    // Details follow articulated limbs, but never alter combat hitboxes.
    if (!isBoss) addOperativeSkinDetails(skin, {
      torso: torsoGroup, head: headGroup,
      upperArmL: armL.upper, upperArmR: armR.upper,
      upperLegL: legL.upper, upperLegR: legR.upper,
    });

    // Larger-than-life armor is a cosmetic overlay over the standard hitbox.
    // Online boss identity is the authoritative name (IDs are random svbot IDs).
    c.bossVisual = isBoss
      ? addSurvivalBossArmor({root,torso:torsoGroup,head:headGroup,
          upperArmL:armL.upper,upperArmR:armR.upper,
          upperLegL:legL.upper,upperLegR:legR.upper,
          lowerLegL:legL.lower,lowerLegR:legR.lower})
      : undefined;
    if(!isBoss && isSurvivalElite(c.id,c.name,c.isBot))
      addSurvivalEliteArmor({torso:torsoGroup,head:headGroup,
        upperArmL:armL.upper,upperArmR:armR.upper});

    const {weaponStub,weaponHoldRight,weaponHoldLeft,weaponBase,weaponMat,optionalDetails}=this.buildCombatantWeapon(c);
    c.remoteWeaponDetails=optionalDetails;
    root.add(weaponStub);

    // ---- Name sprite ----
    const sprite = this.makeTextSprite(c.name + (c.isSelf ? " (You)" : ""), c.team, c.nameplateId);
    sprite.position.y = PLAYER_HEIGHT + 0.55;
    root.add(sprite);
    c.nameSprite = sprite;

    // ---- Health bar (floating above head) ----
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: true }));
    barBg.position.y = PLAYER_HEIGHT + 0.4;
    barBg.renderOrder = 999;
    root.add(barBg);
    barBg.visible = this.showHealthBars;
    c.healthBarBg = barBg;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.08), new THREE.MeshBasicMaterial({ color: 0x33dd66, depthTest: true }));
    bar.position.set(0, PLAYER_HEIGHT + 0.4, 0.01);
    bar.renderOrder = 1000;
    root.add(bar);
    c.healthBar = bar;
    bar.visible = this.showHealthBars;

    if(c.survivalRole){
      const info=SURVIVAL_ROLE_INFO[c.survivalRole];
      const badge=new THREE.Mesh(new THREE.OctahedronGeometry(.22),new THREE.MeshBasicMaterial({color:info.color}));
      badge.position.set(0,2.8,0);root.add(badge);
      if(c.survivalRole==="shield"){
        const plate=new THREE.Mesh(new THREE.BoxGeometry(.82,.9,.16),new THREE.MeshStandardMaterial({color:info.color,metalness:.7,roughness:.4}));
        plate.position.set(0,1.15,.32);root.add(plate);
      }else if(c.survivalRole==="medic"){
        for(const dims of [[.55,.14,.2],[.14,.55,.2]]){
          const cross=new THREE.Mesh(new THREE.BoxGeometry(...dims as [number,number,number]),new THREE.MeshBasicMaterial({color:info.color}));
          cross.position.set(0,1.5,.33);root.add(cross);
        }
      }else if(c.survivalRole==="engineer"){
        const pack=new THREE.Mesh(new THREE.BoxGeometry(.7,.7,.4),new THREE.MeshStandardMaterial({color:info.color}));
        pack.position.set(0,1.3,-.35);root.add(pack);
      }else{
        const warning=new THREE.Mesh(new THREE.RingGeometry(6.8,7,48),new THREE.MeshBasicMaterial({color:info.color,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));
        warning.visible=false;warning.name="survival_pulse_warning";warning.rotation.x=-Math.PI/2;warning.position.y=.1;root.add(warning);
      }
    }
    // ---- Team ring at feet (visible ground marker showing team color) ----
    const ringColor = teamIdentity(c.team)?.hex ?? "#9ca3af";
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.7, 24),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: true })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    ring.renderOrder = 998;
    root.add(ring);
    c.teamRing = ring;

    // ---- Friendly chevron (floating diamond above head) ----
    // Only shown for teammates in TDM mode (not self, not enemies). Helps the
    // player identify friendlies at a glance — the chevron is always visible
    // (depthTest false) so it shows even through walls, like a real FPS "ally marker".
    // The marker is initially hidden; updateCombatantMeshes toggles visibility
    // based on whether this combatant is a friendly.
    const chevron = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: 0x33dd66, transparent: true, opacity: 0.85, depthTest: false })
    );
    chevron.position.y = PLAYER_HEIGHT + 0.9;
    chevron.renderOrder = 1001;
    chevron.visible = false; // toggled per-frame in updateCombatantMeshes
    root.add(chevron);
    c.friendlyMarker = chevron;
    // Magenta lock diamonds mark Deadlock's acquired enemies in-world;
    // normal depth testing means cover still hides the marker.
    const tag=new THREE.Mesh(new THREE.TorusGeometry(.22,.036,8,4),
      new THREE.MeshBasicMaterial({color:0xff4fb4,transparent:true,opacity:.98,depthTest:true}));
    tag.name="deadlock_tag";
    tag.position.y=PLAYER_HEIGHT+.47;
    tag.visible=false;
    root.add(tag);

    // ---- Round 19e: Spawn protection shield ----
    // A translucent cyan sphere around the combatant that pulses while spawn
    // protection is active. Initially hidden; toggled in updateCombatantMeshes.
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.2, side: THREE.BackSide, depthTest: true, depthWrite: false })
    );
    shield.position.y = 1.0;
    shield.renderOrder = 997;
    // Bright ground ring makes spawn protection identifiable for both teams.
    const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.055, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x66f7ff, transparent: true, opacity: 0.9, depthTest: true, depthWrite: false }));
    shieldRing.rotation.x = -Math.PI / 2;
    shieldRing.position.y = -0.85;
    shield.add(shieldRing);
    shield.visible = false;
    root.add(shield);
    c.shieldMesh = shield;

    // Depth-tested heat silhouette meshes share the already-animated body
    // geometry. They ignore atmospheric fog but NOT concrete/wall occlusion.
    // No new allocations occur while switching scopes or during a blizzard.
    const hotMaterial=new THREE.MeshBasicMaterial({
      color:0xffe7a0,transparent:true,opacity:.88,depthTest:true,depthWrite:false,fog:false,
    });
    const bodyMeshes:THREE.Mesh[]=[];
    root.traverse(obj=>{
      if(obj instanceof THREE.Mesh && (obj.material===bodyMat||obj.material===darkMat))bodyMeshes.push(obj);
    });
    c.thermalOverlays=bodyMeshes.map(body=>{
      const hot=new THREE.Mesh(body.geometry,hotMaterial);
      hot.scale.setScalar(1.04);
      hot.visible=false;
      hot.renderOrder=1;
      body.add(hot);
      return hot;
    });
    root.position.set(c.pos[0], c.pos[1], c.pos[2]);
    root.frustumCulled = false; // Round 19l: never frustum-cull combatant groups
    this.scene.add(root);
    c.group = root;

    // A rebuilt model has new joints; never reuse a pose captured from the old mesh.
    c.deathPoseStart = undefined;
    c.parts = {
      root, torso: torsoGroup, head: headGroup,
      upperArmL: armL.upper, upperArmR: armR.upper,
      lowerArmL: armL.lower, lowerArmR: armR.lower,
      upperLegL: legL.upper, upperLegR: legR.upper,
      lowerLegL: legL.lower, lowerLegR: legL.lower,
      weaponStub, weaponHoldRight, weaponHoldLeft, weaponBase, weaponMat, bodyMat,
    };
    c.walkPhase = 0;
  }

  private makeTextSprite(text: string, team: string, plateId?: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const plate=cosmeticById(plateId??"standard","nameplate");
    if(plate&&plate.id!=="standard"){
      ctx.fillStyle="#0b1025";
      ctx.fillRect(8,6,240,52);
      ctx.strokeStyle=plate.color;ctx.lineWidth=3;ctx.strokeRect(9,7,238,50);
      ctx.fillStyle=plate.color;
      ctx.font="24px sans-serif";ctx.textAlign="left";ctx.fillText(plate.symbol,18,41);
    }
    ctx.fillStyle = plate?.id!=="standard" ? plate?.color??"#eeeeee" :
      teamIdentity(team)?.hex ?? "#dddddd";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 4;
    ctx.strokeText(text, plate?.id!=="standard"?142:128, 32);
    ctx.fillText(text, plate?.id!=="standard"?142:128, 32);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
    const s = new THREE.Sprite(mat);
    s.scale.set(1.6, 0.4, 1);
    return s;
  }

  // ---- Socket (online) ----
  private connectSocket() {
    console.log("[FPS] connectSocket starting, port", this.opts.socketPort, "map", this.opts.mapId);
    // Use the same endpoint as the room browser and server-health check.
    const { socketUrl, socketPath } = resolveGameServerConnection(
      window.location,
      this.opts.socketPort,
    );
    this.socket = this.opts.roomConnect ? acquireRoomSocket() : ioClient(socketUrl, {
      path: socketPath,
      transports: ["polling", "websocket"],
      withCredentials: true,
      reconnection: true, reconnectionAttempts: 8, reconnectionDelay: 1000, timeout: 10000,
    });
    if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
      (window as any).__socket = this.socket;
    }
    const listen = (event: string, listener: (...args: any[]) => void) => {
      this.socket.on(event, listener);
      this.socketCleanup.push(() => this.socket?.off(event, listener));
    };
    const join = () => {
      this.movementSendBudget.reset();
      const rc = this.opts.roomConnect ? useGame.getState().roomConnect ?? this.opts.roomConnect : undefined;
      if (rc?.kind === "create" && rc.config) {
        console.log("[FPS] socket connected, sending createRoom");
        this.socket.emit("message", {
          t: "createRoom", playerKey: this.opts.playerKey, name: this.opts.playerName,
          loadout: this.opts.loadout, config: rc.config,
        } as any);
      } else if (rc?.kind === "join" && rc.roomId) {
        console.log("[FPS] socket connected, sending joinRoom", rc.roomId);
        this.socket.emit("message", {
          t: "joinRoom", playerKey: this.opts.playerKey, name: this.opts.playerName,
          loadout: this.opts.loadout, roomId: rc.roomId, password: rc.password ?? null,
          team: rc.team ?? "auto",
        } as any);
      } else {
        this.socket.disconnect();
        this.opts.onRoomError?.("Select or create a room before connecting.");
        return;
      }
      this.lastPingAt = performance.now();
    };
    listen("connect", join);
    // Round 20a: Suppress noisy connect_error logs. The socket.io client retries
    // up to N times (1s apart), and each retry fires connect_error. Logging
    // every retry as console.error is noisy and looks like a crash. Instead:
    // - Log the FIRST error only (as a warning, not an error)
    // - Subsequent retries are silent
    // - If all retries fail, the caller (GameCanvas) will show a toast and
    //   offer offline play.
    let connectErrorLogged = false;
    listen("connect_error", (e: any) => {
      if (!connectErrorLogged) {
        connectErrorLogged = true;
        console.warn("[FPS] socket connect_error:", e.message || e, "— multiplayer may be unavailable. Offline play still works.");
      }
    });
    listen("reconnect_failed", () => {
      console.warn("[FPS] socket reconnect failed — multiplayer unavailable. Use offline play instead.");
      this.opts.onSocketError?.();
    });
    listen("disconnect", (r: string) => {
      console.log("[FPS] socket disconnected:", r);
      if (this.turretDeployPending) {
        this.turretDeployPending = false;
        this.turretDeployFailedAt = performance.now();
      }
    });
    listen("message", (msg: S2C) => this.onServerMessage(msg));
    const pingTimer = setInterval(() => {
      if (this.socket?.connected) {
        this.lastPingAt = performance.now();
        this.socket.emit("ping", Date.now());
      }
    }, 2000);
    listen("pong", (t: number) => {
      this.ping = Math.round(performance.now() - this.lastPingAt);
      void t;
    });
    this.socketCleanup.push(() => clearInterval(pingTimer));
    if (this.socket.connected) join();
  }

  private onServerMessage(msg: S2C) {
    switch (msg.t) {
      case "joined": {
        this.selfId = msg.selfId;
        this.reclaimSelfCombatants();
        this.scoreLimit = msg.config.scoreLimit;
        this.configuredTimeLimitSec = msg.config.timeLimit;
        this.denialScoreEnabled = msg.config.denialScoreEnabled === true;
        this.hasTimeLimit = msg.config.timeLimit > 0 && msg.mode !== "gungame" && msg.mode !== "survival";
        this.ctfResetDurationMs = ctfResetMs(msg.config.ctfFlagResetMs);
        (this.opts as any).team = msg.team;
        // switch to server's map if needed
        if (msg.mapId && msg.mapId !== this.opts.mapId) {
          this.opts.mapId = msg.mapId;
          this.map = makeEnvironmentMap(getMap(msg.mapId,msg.mode));
          this.trackBallisticCover();
          // Rebuild arena visuals for the new map. We can't easily rebuild mid-scene
          // without removing old meshes; in practice the server uses the same map as
          // the client requested (findOpenRoom matches by mode only — fix that later).
        }
        for (const p of msg.players) this.ensureCombatant(p);
        // Never retain the initial FFA preview position in team modes.
        // The server's assigned team spawn is authoritative for TDM, KC,
        // CTF and other modes alike, including late lobby joins.
        const assignedSpawn = msg.players.find(p=>p.id===msg.selfId)?.pos;
        if(assignedSpawn){
          this.pos.set(assignedSpawn[0],assignedSpawn[1],assignedSpawn[2]);
          this.vel.set(0,0,0);
          this.cameraFeetY=assignedSpawn[1];
        }
        break;
      }
      case "clusterVolley":
        this.addClusterVolley({...msg.volley,launchedAt:gravityClientTime(msg.volley.launchedAt,msg.serverNow,Date.now())},false);
        break;
      case "burnFx":
        // Do not wait for the next 20Hz snapshot to show an incendiary hit.
        // The next authoritative snapshot refreshes the same expiry.
        this.onlineBurning.set(msg.victimId,Date.now()+Math.max(0,msg.durationMs));
        break;
      case "snapshot": {
        if(msg.droppedWeapons){
          const live=new Set(msg.droppedWeapons.map(d=>d.id));
          for(const drop of msg.droppedWeapons)this.addDroppedWeapon(drop.id,drop.weaponId,drop.pos,drop.loadout,drop.expiresAt);
          for(const id of this.droppedWeaponMeshes.keys())if(!live.has(id))this.removeDroppedWeapon(id);
        }
        if(msg.deployedCovers)this.reconcileDeployCovers(msg.deployedCovers);
        for(const volley of msg.clusterVolleys??[])this.addClusterVolley({...volley,launchedAt:msg.serverNow?gravityClientTime(volley.launchedAt,msg.serverNow,Date.now()):volley.launchedAt},false);
        // Authoritative poison status is sent to everyone, not just the
        // attacker. Convert server timestamps so client clock skew is safe.
        this.onlinePoisoned.clear();
        for (const effect of msg.poisoned ?? []) {
          this.onlinePoisoned.set(effect.id, msg.serverNow
            ? gravityClientTime(effect.expiresAt, msg.serverNow, Date.now())
            : effect.expiresAt);
        }
        this.onlineBurning.clear();
        for (const effect of msg.burning ?? []) {
          this.onlineBurning.set(effect.id, msg.serverNow
            ? gravityClientTime(effect.expiresAt, msg.serverNow, Date.now())
            : effect.expiresAt);
        }
        for (const p of msg.players) {
          const c = this.ensureCombatant(p);
          if (p.id === this.selfId) {
            const shieldHp=p.riotShieldHp??RIOT_SHIELD_HP;
            if(shieldHp<this.riotShieldHp && this.alive){
              this.riotShieldHitFlashAt=performance.now();
              this.sound.play("melee_hit",{volume:.23,throttleMs:95});
            }
            this.riotShieldHp=shieldHp;
            // Server deadlines use epoch ms; local countdowns use performance.now.
            this.riotShieldReadyAt=p.riotShieldReadyAt
              ? performance.now()+Math.max(0,p.riotShieldReadyAt-(msg.serverNow??Date.now())) : 0;
            this.selfSpawnProtectedUntil = p.spawnProtectedUntil ?? 0;
            // Server now regenerates health authoritatively every combat tick.
            // Never let local predicted HP exceed the canonical value.
            this.health = p.health;
            this.lastServerHealth = p.health;
            // alive flag is always authoritative from the server.
            this.alive = p.alive;
            // Server is authoritative — sync from the snapshot. The instant
            // increment in the "hit" handler gives immediate HUD feedback;
            // the snapshot confirms the canonical value (resolves any race
            // where the hit event arrived slightly before the kill was credited).
            if (p.deaths > this.deaths) this.currentNoDeathStreak = 0;
            this.kills = p.kills; this.deaths = p.deaths;
            // Also update the local player's combatant so the scoreboard
            // (which iterates this.combatants) shows the right values.
            c.kills = p.kills; c.deaths = p.deaths;
            c.score = msg.scores[p.id] ?? (this.opts.mode === "bounty" ? this.bountyPoints : this.kills);
            c.health = p.health; c.alive = p.alive;
            c.weaponId = p.weaponId; c.weaponSkinId = p.weaponSkinId; c.playerSkinId = p.playerSkinId;
          } else {
            c.pos = p.pos; c.yaw = p.yaw; c.pitch = p.pitch;
            c.health = p.health; c.alive = p.alive;
            c.kills = p.kills; c.deaths = p.deaths; c.score = msg.scores[p.id] ?? c.score;
            c.weaponId = p.weaponId; c.weaponSkinId = p.weaponSkinId; c.playerSkinId = p.playerSkinId;
          }
        }
        if (typeof msg.environmentTime === "number") {
          // Snapshot clocks are authoritative; small drift is smoothed to avoid jitter.
          const drift = msg.environmentTime - this.environmentTime;
          const vent=(this.map.environment??[]).find(o=>o.type==="spikes"&&o.visual==="steam");
          const phaseChanged=vent?.type==="spikes" &&
            periodicHazardPhase(vent,msg.environmentTime)!==periodicHazardPhase(vent,this.environmentTime);
          // Never smooth across a hazard boundary: the warning light, jets and
          // damage frame must use the same server-owned phase.
          this.environmentTime += phaseChanged || Math.abs(drift)>0.5 ? drift : drift*.2;
        }
        if(this.map.id==="floodgate")this.floodgateBreachAt=typeof msg.floodgateBreachAt==="number"?msg.floodgateBreachAt:null;
        for (const [id, hp] of Object.entries(msg.environmentWalls ?? {})) {
          if (Number.isFinite(hp)) this.setEnvironmentWallHP(id, hp);
        }
        // Hydrate live turrets for late-joining clients; synchronize removals.
        if(msg.mechDrops){
          const current=new Set(msg.mechDrops.map(d=>d.id));
          for(const d of msg.mechDrops)this.addMechDrop(d.id,d.ownerId,d.pos,d.landAt,d.expiresAt,d.moduleId,d.landed,d.enteredBy);
          for(const [id] of this.mechDrops)if(!current.has(id))this.removeMechDrop(id);
        }
        if(msg.harbingerDrones){
          const active=new Set(msg.harbingerDrones.map(d=>d.id));
          for(const d of msg.harbingerDrones)this.addHarbinger(d.id,d.ownerId,d.ownerTeam,d.pos,d.expiresAt,d.hp,d.moduleId,false);
          for(const [id,d] of this.harbingerDrones)if(!d.offline&&!active.has(id))this.removeHarbinger(id);
        }
        if(msg.phantomDecoys){
          const current=new Set(msg.phantomDecoys.map(d=>d.id));
          for(const d of msg.phantomDecoys)this.addPhantom(d.id,d.ownerId,d.pos,d.yaw,d.createdAt,d.expiresAt,d.count);
          for(const [id] of this.phantomDecoys)if(!current.has(id))this.clearPhantom(id);
        }
        if (msg.gravityWells) {
          const activeIds = new Set(msg.gravityWells.map(w => w.id));
          for (const w of msg.gravityWells) this.addGravityWell(w.id, w.ownerId, w.ownerTeam, w.pos, w.radius, w.activatesAt, w.expiresAt, false, msg.serverNow);
          for (const [id, well] of this.gravityWells) if (!well.offline && !activeIds.has(id)) this.removeGravityWell(id);
        }
        if (msg.wonderFields) {
          const active=new Set(msg.wonderFields.map(f=>f.id));
          for(const f of msg.wonderFields)this.addWonderField(f.id,f.ownerId,f.ownerTeam,f.weaponId,f.kind,f.pos,f.radius,f.expiresAt,false);
          for(const [id,f] of this.wonderFields)if(!f.offline&&!active.has(id))this.removeWonderField(id);
        }
        if(msg.stormMines){
          const active=new Set(msg.stormMines.map(m=>m.id));
          for(const mine of msg.stormMines)
            this.addStormMine(mine.id,mine.pos,msg.serverNow
              ? gravityClientTime(mine.expiresAt,msg.serverNow,Date.now())
              : mine.expiresAt,false,mine.ownerId??"",mine.ownerTeam??"");
          for(const [id,mine] of this.stormMines)
            if(!mine.offline&&!active.has(id))this.removeStormMine(id);
        }
        if (msg.turrets) {
          const activeIds = new Set(msg.turrets.map(t => t.id));
          for (const t of msg.turrets) {
            if (!this.bulletSpitters.has(t.id)) this.placeBulletSpitter(t.id,t.ownerId,t.pos,t.yaw,t.expiresAt,false);
          }
          for (const [id,t] of this.bulletSpitters) if (!t.offline && !activeIds.has(id)) this.removeBulletSpitter(id);
        }
        if(this.opts.online&&this.map.id==="floodgate")
          this.floodgateServerRulesVersion=msg.floodgateRulesVersion;
        // Snapshots repair missed impact events and initialize late joiners.
        if(msg.materialCoverDestroyed){
          const broken=reconcileBallisticCover(this.map,this.ballisticHp,this.ballisticDestroyed,
            msg.materialCoverDestroyed,msg.materialCoverHp??{});
          for(const id of broken)this.hideBrokenBallisticCover(id);
          // Late joiners see a scar on already-damaged panels even if they
          // missed the original transient hit packets.
          for(const [id,hp] of Object.entries(msg.materialCoverHp??{})){
            const box=this.ballisticOriginals.get(id);
            const maximum=coverMaxIntegrity(box?.material);
            if(!box||maximum===null||hp>=maximum||hp<=0||
               this.ballisticDestroyed.has(id)||(this.ballisticDecals.get(id)?.length??0)>0)continue;
            const at:Vec3=[box.pos[0],box.pos[1],box.pos[2]-box.size[2]];
            this.displayBallisticImpact({coverId:id,material:box.material!,point:at,hp,destroyed:false});
          }
        }
        this.teamScores = msg.teamScores;
        // Most Wanted mark arrives with every snapshot; the banner reads it.
        if (msg.bounty) this.bountyState = { targetId: msg.bounty.targetId, sinceAt: msg.bounty.sinceAt, killsAsMark: msg.bounty.killsAsMark ?? 0, value: msg.bounty.value };
        // The server now owns objective scoring in Hardpoint: its snapshot
        // `scores` carry time-on-point seconds for everyone, so mirror them onto
        // the local combatants and keep the standings honest.
        if(this.opts.mode==="hardpoint"&&msg.scores){
          for(const [id,value] of Object.entries(msg.scores)){
            if(id===this.selfId){this.objectiveScoreSeconds=value;continue;}
            const c=this.combatants.get(id);
            if(c&&!c.isBot)c.score=value;
          }
        }
        if(msg.hardpoint){
          const previous=this.hardpointState,next=msg.hardpoint;
          if(previous&&previous.owner!==next.owner){
            this.sound.play("objective_assigned",{volume:0.72,throttleMs:700});
          }
          if(previous?.phase==="active"&&next.phase==="transition"){
            this.sound.play("countdown_tick",{volume:0.8,throttleMs:700});
          }
          if(previous?.phase==="transition"&&next.phase==="active"&&previous.activeIndex!==next.activeIndex){
            this.sound.play("objective_complete",{volume:0.62,throttleMs:1000});
          }
          this.hardpointState=next;
        }else this.hardpointState=undefined;
        this.updateHardpointZoneMarkers();
        const previousSearchDestroy=this.searchDestroyState;
        this.searchDestroyState=msg.searchDestroy;
        // Detonation is a cosmetic event only: the server remains authoritative
        // for round scoring, but every client sees/hears the blast at the planted
        // bomb's final position when the round transitions out of "planted".
        if(this.opts.mode==="searchdestroy"&&previousSearchDestroy?.phase==="planted"&&
          msg.searchDestroy?.phase==="round_end"&&msg.searchDestroy.lastRoundReason==="detonation"){
          this.spawnExplosion(new THREE.Vector3(...msg.searchDestroy.bomb.pos),undefined,12);
          this.sound.play("equipment_mine_detonate",{volume:0.92});
        }
        if(this.opts.mode==="searchdestroy"&&msg.searchDestroy?.phase==="planted"&&msg.searchDestroy.bomb.detonatesAt!==null){
          const seconds=Math.max(0,Math.ceil((msg.searchDestroy.bomb.detonatesAt-Date.now())/1000));
          if(seconds>0&&seconds<=10&&seconds!==this.lastSearchDestroyBombTickSecond){
            this.lastSearchDestroyBombTickSecond=seconds;
            this.sound.play("countdown_tick",{volume:Math.min(1,.78+(10-seconds)*.022)});
          }
        }else this.lastSearchDestroyBombTickSecond=-1;
        if(msg.frontierAmmoRemaining)this.frontierAmmoRemaining=msg.frontierAmmoRemaining[this.selfId];
        this.trackScoreDeficit();
        if(this.opts.mode==="bounty")this.bountyPoints=msg.scores?.[this.selfId]??this.bountyPoints;
        if(this.opts.mode==="ctf")this.ctfCaptures=msg.scores[this.selfId]??this.ctfCaptures;
        if(reactorObjective(this.map)){
          if(msg.orbitalCharge!==undefined)this.orbitalCharge=msg.orbitalCharge;
           this.orbitalServerVersion=msg.orbitalRulesVersion;
           this.orbitalSnapshotSeen=true;
          if(msg.orbitalHolders)this.grantOrbitalReaper(msg.orbitalHolders.includes(this.selfId));
        }
        if (this.opts.mode === "ctf") {
          this.ctfRulesVerified = msg.ctfRulesVersion === 2 && !!msg.ctfBases;
        if (msg.ctfBases) {
            this.ctfBases = msg.ctfBases;
            for (const team of ["red","blue"] as const) {
              const marker=this.ctfMarkers[team],base=msg.ctfBases[team];
              if (marker) marker.position.set(base[0],base[1]+.07,base[2]);
            }
          }
        }
        if (this.opts.mode === "ctf" && msg.ctfFlags) {
          // Snapshots update visuals only: discrete server events distinguish
          // capture, drop and return without a timing-dependent guess.
          this.ctfFlags = msg.ctfFlags;
          if (msg.ctfOvertime) this.beginCtfOvertime();
          else this.ctfOvertime = false;
        }
        if (this.opts.mode === "killconfirmed") {
          this.syncKillConfirmedTags(msg.tags ?? []);
          const stats = msg.tagStats?.[this.selfId];
          if (stats) {
            this.confirmations = stats.confirmations;
            this.denials = stats.denials;
          } else if (!this.denialScoreEnabled) {
            // Compatibility with servers that only send scored confirmations.
            this.confirmations = msg.scores[this.selfId] ?? this.confirmations;
          }
        }
        // Scavenger drops are owner-private push events, NOT part of the shared
        // snapshot. Do not clear a live private pickup on each 20Hz snapshot.
        // Legacy servers may still broadcast a shared list: ignore it entirely.
        if (this.activePerkId !== "scavenger") {
          for (const id of [...this.scavengerPickups.keys()]) this.removeScavengerPickup(id);
        }
        this.timeLeft = this.opts.mode === "gungame" ? 0 : msg.timeLeft;
        // Server snapshots remain authoritative for catch-up, but a delayed
        // or older server must not repeatedly reset the running elapsed clock.
        if (typeof msg.elapsedSeconds === "number" && Number.isFinite(msg.elapsedSeconds))
          this.elapsedSeconds = Math.max(this.elapsedSeconds, msg.elapsedSeconds);
        if(msg.operation){
          const previousOperation=this.operation;
          if(previousOperation){
            const transports=operationCartTransport(previousOperation,msg.operation,[{id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z] as Vec3,alive:this.alive}]);
            for(const transport of transports)if(transport.id===this.selfId)this.pos.set(...transport.pos);
          }
          this.operation=msg.operation;
          if(previousOperation)this.applyOperationFeedback(operationFeedbackEvents(previousOperation,msg.operation));
        }
        // Survival: sync wave/reinforcement state from the server.
        if (this.opts.mode === "survival") {
          const serverWave = (msg as any).wave ?? this.survivalWave;
          // Round 18-b: detect wave change to trigger the wave banner.
          if (serverWave > this.survivalWave) {
            this.survivalWaveBannerAt = performance.now();
            if (this.operation && this.survivalWave === 0) this.announceOperationObjective();
          }
          this.survivalObjective=msg.survivalObjective;
          this.survivalWave = serverWave;
          this.survivalEnemiesLeft = (msg as any).enemiesLeft ?? this.survivalEnemiesLeft;
          this.survivalReinforcements = (msg as any).reinforcements ?? this.survivalReinforcements;
          this.survivalPrepLeft = (msg as any).prepLeft ?? this.survivalPrepLeft;
          this.survivalWaveActive = (msg as any).waveActive ?? (this.survivalEnemiesLeft>0);
          this.survivalTier=normalizeSurvivalTier((msg as any).survivalTier ?? this.survivalTier);
          this.survivalPlayerRanks=msg.survivalPlayerRanks??this.survivalPlayerRanks;
          this.survivalServerPaused=msg.survivalPaused===true;
          this.survivalUpgradePendingCount=msg.survivalUpgradePendingCount??0;
          this.survivalUpgradeSecondsLeft=msg.survivalUpgradeSecondsLeft;
        }
        // Sync the server-side pre-match countdown. When > 0, the client's
        // update loop freezes local gameplay (movement, firing) and renders
        // the big "GET READY" overlay. The server also freezes bots during
        // this window.
        const serverPreMatch = (msg as any).preMatchCountdown;
        if (typeof serverPreMatch === "number" && serverPreMatch > 0) {
          this.preMatchCountdown = serverPreMatch;
        } else if (this.preMatchCountdown > 0 && (serverPreMatch === 0 || serverPreMatch === undefined)) {
          // Server says countdown is over — clear ours + play the GO sound.
          this.preMatchCountdown = 0;
          this.matchStartedAt = performance.now();
          this.sound.play("match_start", { volume: 0.8 });
        }
        // Sync the shared gungameWeapons list from the server (for late joiners
        // or if the matchStarted broadcast was missed). This keeps all clients
        // on the same per-match progression.
        if (this.opts.mode === "gungame") {
          const kitFromSnapshot = (msg as any).gungameAttachments as GunGameAttachmentKits | undefined;
          if (kitFromSnapshot && Object.keys(kitFromSnapshot).length) {
            const previousKit = this.gungameAttachments;
            const kitIds = new Set([...Object.keys(previousKit), ...Object.keys(kitFromSnapshot)]);
            const kitChanged = [...kitIds].some(id => {
              const before = previousKit[id], after = kitFromSnapshot[id];
              return !before || !after || (["sight", "barrel", "grip", "magazine"] as const)
                .some(slot => before[slot] !== after[slot]);
            });
            this.gungameAttachments = kitFromSnapshot;
            // A late kit packet must update the already-equipped tier too. Keep
            // the current magazine; this is a stats sync, not a respawn/refill.
            const currentKit = kitChanged ? this.gungameAttachments[this.weaponId] : undefined;
            if (currentKit) this.equipWeapon(equippedWeapon({
              id: this.weaponId, attachments: currentKit, slot: this.equipped.slot,
              ammoInMag: this.ammoInMag,
            }));
          }
          const serverGw = (msg as any).gungameWeapons as string[] | undefined;
          if (serverGw && serverGw.length > 0) {
            // Only adopt if our list differs (avoids resetting mid-match).
            if (this.gungameWeapons.length !== serverGw.length || this.gungameWeapons.some((id, i) => id !== serverGw[i])) {
              this.gungameWeapons = serverGw;
              if (this.gungameIndex === 0 && this.weaponId !== serverGw[0]) {
                const tierId = serverGw[0];
                this.equipWeapon(equippedWeapon({
                  id: tierId, attachments: this.gungameAttachments[tierId] ?? NO_ATTACHMENTS, slot: "primary",
                  ammoInMag: isThrowingKnife(tierId) ? this.throwingKnifeState.charges : undefined,
                }));
              }
            }
          }
        }
        break;
      }
      case "shieldBashPush":
        if(msg.victimId===this.selfId && this.alive){
          // The authoritative server collision-checked the shove. Apply it to
          // the owning client so client-sent movement cannot cancel the push.
          this.pos.set(msg.pos[0],msg.pos[1],msg.pos[2]);
          this.sprinting=false;
          this.sound.play("melee_hit",{volume:.55});
        }
        break;
      case "hit": {
        if(msg.killed&&msg.wonderKillEffectId){
          const victim=this.combatants.get(msg.victimId);
          if(victim)this.showWonderBurst(victim.pos,msg.wonderKillEffectId);
        }
        if (msg.victimId === this.selfId) {
          this.damageFlashAt = performance.now();
          // Only update the regen-cooldown timestamp when real damage is dealt.
          // The server emits a "hit" S2C for every bullet that lands on the
          // player — including 0-damage edge cases (e.g. already-dead frame,
          // redundant hit after kill). Updating lastDamageAt on those caused
          // the regen timer to constantly reset, trapping the player between
          // two HP values (e.g. 38 ↔ 39 oscillation). Guard with damage > 0.
          if ((msg as any).damage && (msg as any).damage > 0) {
            this.lastDamageAt = performance.now();
          }
          this.sound.play("hit_taken", { volume: 0.55, throttleMs: 80 });
        }
        if (msg.attackerId === this.selfId) {
          this.hitMarkerAt = performance.now();
          if (msg.headshot) this.headshotMarkerAt = performance.now(); // Round 20g
          // Do not refund twice for a rail shot that pierces multiple heads.
          if (msg.weaponId==="wonder_phasebreaker" && msg.headshot && msg.damage>0 &&
              this.railRefundShotAt!==this.lastShotAt) {
            const w=weaponById("wonder_phasebreaker"),state=this.wonderStates.get(w.id);
            if(state&&w.wonder){
              const next=refundWonderCharge(state,w.wonder,performance.now());
              this.wonderStates.set(w.id,next);
              this.wonderAmmoInMag=next.charges;
              if(this.weaponId===w.id)this.ammoInMag=next.charges;
              this.railRefundShotAt=this.lastShotAt;
            }
          }
          // Hit-marker SFX for non-killing hits (kills get the kill chime).
          if (!msg.killed) this.sound.play("hit_marker", { volume: 0.5, throttleMs: 60 });
        }
        // INSTANT kill/death count update (don't wait for the next snapshot —
        // gives immediate HUD feedback when the local player earns a kill or dies).
        if (msg.killed) {
          if (msg.attackerId === this.selfId) {
            this.kills += 1;
            if (msg.headshot) this.headshots += 1;
            if(this.opts.mode==="survival"){
              const reward=survivalKillReward(this.survivalUpgradeRanks,!!msg.headshot);
              if(weaponById(this.weaponId).category!=="melee"){
                this.ammoInMag=Math.min(this.eff.magSize,this.ammoInMag+reward.ammo);
                this.saveAmmoToSlot(this.currentSlot);
              }
              this.survivalLastKillAt=performance.now();
              if(msg.headshot)this.survivalLastHeadshotKillAt=this.survivalLastKillAt;
            }
            // Attribute the kill to the weapon the SERVER says was used
            // (msg.weaponId). In online Gun Game, the server advances our tier
            // via the separate "gungameProgress" S2C — using `this.weaponId`
            // here would be correct ONLY if the "hit" message is processed
            // before "gungameProgress". While message ordering makes that
            // likely, using the server's authoritative weaponId from the hit
            // event itself eliminates any race and guarantees per-weapon skin
            // challenges (Breacher, Longshot, etc.) progress on the weapon
            // actually used for the kill.
            if (msg.weaponId !== "equipment_frag") this.recordPerWeaponKill(msg.weaponId, !!msg.headshot, this.combatants.get(msg.victimId));
            // Kill confirmation SFX (headshot chime is brighter).
            if (msg.headshot) this.sound.play("headshot", { volume: 0.8 });
            this.sound.play("kill", { volume: 0.6 });
            this.weaponAudio.playElimination(!!msg.headshot);
            this.lastElimination = { at: performance.now(), victim: this.combatants.get(msg.victimId)?.name ?? "Enemy", headshot: !!msg.headshot };
            // Register the kill for killstreak callouts.
            if (msg.defendedFlag) this.defenseKills++;
            this.registerPlayerKill();
          }
          if (msg.victimId === this.selfId) {
            this.deaths += 1;
            this.currentNoDeathStreak = 0;
            this.alive = false;
            this.grantOrbitalReaper(false);
            this.killChain = { count: 0, lastKillAt: -Infinity };
            this.recentKills = [];
            this.shotBloom = 0;
            // Set the respawn timer so the HUD countdown ("Respawning in Ns")
            // actually counts down. Previously this was only set in the offline
            // takeDamage() path — online deaths left respawnAt at 0, so the
            // HUD always showed "Respawning in 0s". The server will send a
            // "respawn" S2C when the delay elapses (which resets respawnAt=0
            // and alive=true), so this is a client-side estimate that makes
            // the countdown visible during the wait.
            const respawnDelay = this.opts.mode === "survival" ? SURVIVAL_RESPAWN_MS : RESPAWN_DELAY_MS;
            this.respawnAt = this.opts.mode === "survival" || this.opts.mode === "searchdestroy"
              ? 0 : performance.now() + (respawnDelayForMode(this.opts.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS) ?? respawnDelay);
            this.sound.play("death", { volume: 0.8 });
          }
          // Trigger the death-fall animation on the victim's combatant (if it's
          // another player — bots in online mode also use this path).
          const victim = this.combatants.get(msg.victimId);
          if (victim) {
            // A winning hit may stop the server tick before its next snapshot.
            victim.alive = false;
            victim.health = 0;
            victim.deaths = msg.victimId === this.selfId ? this.deaths : victim.deaths + 1;
            victim.deathAnimAt = performance.now();
            victim.deathAnimDur = 800 + Math.random() * 250;
          }
        }
        // Track per-kill difficulty for rewards scaling. Only count kills where
        // the local player is the attacker.
        if (msg.killed && msg.attackerId === this.selfId && msg.botDifficulty) {
          this.killDifficulties.push(msg.botDifficulty as string);
        }
        break;
      }
      case "kill": {
        if(msg.entry.victim===this.opts.playerName)
          this.lastDeath={killer:msg.entry.killer,weaponId:msg.entry.weapon,
            attachments:msg.entry.attachments??[]};
        this.killFeed.unshift(msg.entry);
        if (this.killFeed.length > 6) this.killFeed.pop();
        this.opts.onKillFeed(msg.entry);
        break;
      }
      case "tagCollected":
        this.removeKillConfirmedTag(msg.tagId);
        if (msg.collectorId === this.selfId) {
          if (msg.action === "confirm") this.confirmations++;
          else this.denials++;
          this.tagNotice = { action: msg.action, at: performance.now() };
        }
        break;
      case "loadoutQueued":
        this.pendingLoadout = msg.loadout;
        if(msg.applyImmediately)this.equipQueuedLoadout();
        break;
      case "respawn":
        if (msg.playerId === this.selfId) {
          this.equipQueuedLoadout();
          this.pos.set(msg.pos[0], msg.pos[1], msg.pos[2]);
          this.health = msg.health; this.alive = true; this.respawnAt = 0; this.respawnReady = false; this.lastDeath=undefined;
          this.mechActive=null;this.mechRightDown=false;
          this.lastPlayerRespawnAt = performance.now();
          // Wonder charges persist without a refill. New queued kits start empty.
          this.refillAmmoOnRespawn(); this.reloading = false; this.equipmentAction = null;
    this.magazineKillsByWeapon.clear();
          this.heatStates.clear(); this.boltCharges = 0; this.poisonByVictim.clear();
          this.equipmentCharges = equipmentById(this.opts.loadout.equipmentId).charges;
    this.equipmentNextRechargeAt=0;
          this.equipmentAdsBlockedUntil=0;this.equipmentFlashUntil=0;this.equipmentFlashAudioUntil=0;this.specialFireMode=false;this.specialAmmoRemaining.clear();this.localSuppressionUntil=0;this.offlineSuppressionProgress.clear();this.botSuppressionUntil.clear();
          this.lastServerHealth = MAX_HEALTH;
        }
        break;
      case "gravityWell":
        this.addGravityWell(msg.id, msg.ownerId, msg.ownerTeam, msg.pos, msg.radius, msg.activatesAt, msg.expiresAt, false, msg.serverNow);
        break;
      case "gravityDetonate": {
        const radius = msg.radius ?? this.gravityWells.get(msg.id)?.radius ?? GRAVITY_WELL_RADIUS;
        this.removeGravityWell(msg.id);
        this.spawnExplosion(new THREE.Vector3(...msg.pos), "singularity", radius);
        break;
      }
      case "chronoAnchor":
        if(msg.playerId===this.selfId){this.chronoAnchor={pos:msg.pos,expiresAt:msg.expiresAt};this.placeChronoMarker(msg.pos);}
        break;
      case "chronoRecall":
        if(msg.playerId===this.selfId){this.pos.set(...msg.pos);this.chronoAnchor=null;this.vel.set(0,0,0);this.sound.play("swap",{volume:.5});}
        break;
      case "phantomDecoy":
        this.addPhantom(msg.id,msg.ownerId,msg.pos,msg.yaw,msg.createdAt,msg.expiresAt,msg.count);
        break;
      case "mechDrop":
        this.addMechDrop(msg.id,msg.ownerId,msg.pos,msg.landAt,msg.expiresAt,msg.moduleId,false);
        break;
      case "mechLanded":{
        const d=this.mechDrops.get(msg.id);if(d)d.landed=true;
        this.spawnExplosion(new THREE.Vector3(...msg.pos),undefined,3);
        break;
      }
      case "mechEntered":{
        const d=this.mechDrops.get(msg.id);if(d){d.enteredBy=msg.playerId;d.expiresAt=Date.now()+JUGGERNAUT_ACTIVE_MS;}
        if(msg.playerId===this.selfId){
          this.mechActive={id:msg.id,moduleId:msg.moduleId,armor:msg.armor,minigunAmmo:msg.minigunAmmo,
            secondaryAmmo:msg.secondaryAmmo,enteredAt:performance.now(),expiresAt:Date.now()+JUGGERNAUT_ACTIVE_MS};
          if(d)this.pos.set(...d.pos);
          this.aiming=false;this.manualAiming=false;this.sprinting=false;
          this.sound.play("swap",{volume:.7});
        }
        break;
      }
      case "mechDestroyed": {
        const drop=this.mechDrops.get(msg.id);
        if(drop || this.mechActive?.id===msg.id) {
          const pos=drop?.mech.group.position.clone() ??
            new THREE.Vector3(this.pos.x,this.pos.y+1,this.pos.z);
          this.showMechExitFx(pos);
        }
        if(this.mechActive?.id===msg.id){this.mechActive=null;this.mechRightDown=false;this.mechRightPressed=false;this.mouseDown=false;this.clearMechCockpit();}
        this.removeMechDrop(msg.id);
        break;
      }
      case "mechAmmo":
        if(this.mechActive){this.mechActive.armor=msg.armor;this.mechActive.minigunAmmo=msg.minigunAmmo;this.mechActive.secondaryAmmo=msg.secondaryAmmo;}
        break;
      case "wonderFrozen":
        this.frozenUntil.set(msg.victimId,performance.now()+msg.durationMs);
        break;
      case "mechShotFx":
        if(msg.attackerId!==this.selfId){
          if(msg.mode==="swarm")this.spawnRocketProjectile(msg.origin,msg.dir,"default",0,false,"launcher_swarm");
          else this.spawnTracer(msg.origin,msg.dir,"default",0,msg.mode==="minigun"?70:17,undefined,msg.mode==="minigun"?"lmg_hv":"shotgun_combat");
          this.playEnemyFireSound(msg.origin,msg.mode==="swarm"?"launcher_swarm":msg.mode==="minigun"?"lmg_hv":"shotgun_combat",false);
        }
        break;
      case "harbingerPlaced":
        this.addHarbinger(msg.id,msg.ownerId,msg.ownerTeam,msg.pos,msg.expiresAt,msg.hp,msg.moduleId,false);
        break;
      case "harbingerRemoved":
        this.removeHarbinger(msg.id);
        break;
      case "harbingerFired":{
        const d=this.harbingerDrones.get(msg.id);
        if(d){
          const dir=this.normalize([msg.target[0]-d.pos[0],msg.target[1]-d.pos[1],msg.target[2]-d.pos[2]]);
          this.spawnTracer(d.pos,dir,"default",0,Math.hypot(msg.target[0]-d.pos[0],msg.target[1]-d.pos[1],msg.target[2]-d.pos[2]),undefined,"wonder_harbinger");
          this.playEnemyFireSound(d.pos,"wonder_harbinger",false);
        }
        break;
      }
      case "harbingerScan":
        for(const id of msg.ids)this.smartTags.set(id,performance.now()+msg.durationMs);
        break;
      case "turretPlaced":
        this.placeBulletSpitter(msg.id, msg.ownerId, msg.pos, msg.yaw, msg.expiresAt, false);
        if (msg.ownerId === this.selfId && this.turretDeployPending) {
          this.turretDeployPending = false;
          const id = "wonder_turret";
          const rules = weaponById(id).wonder!;
          // This is an authoritative acceptance, not a speculative attempt to fire.
          const prior = this.wonderStates.get(id) ?? {charges:1,nextAt:0};
          const charged = spendWonderCharge(prior, rules, performance.now());
          if (charged) {
            this.wonderStates.set(id, charged);
            if (this.primaryWeaponId === id) this.primaryAmmoInMag = charged.charges;
            if (this.weaponId === id) this.ammoInMag = charged.charges;
          }
        }
        break;
      case "turretRejected":
        this.turretDeployPending = false;
        this.turretDeployFailedAt = performance.now();
        console.warn("[FPS] Bullet Spitter deployment declined:", msg.reason);
        this.sound.play("empty_click", { volume: .4 });
        break;
      case "turretFired": {
        const turret = this.bulletSpitters.get(msg.id);
        if (turret) {
          turret.lastFiredAt = Date.now();
          const origin: Vec3 = [turret.pos[0], turret.pos[1] + TURRET_MUZZLE_HEIGHT, turret.pos[2]];
          const delta: Vec3 = [msg.target[0]-origin[0],msg.target[1]-origin[1],msg.target[2]-origin[2]];
          const len = Math.hypot(...delta) || 1;
          const targetYaw = Math.atan2(delta[0], delta[2]);
          turret.yawPivot.rotation.y = Math.atan2(Math.sin(targetYaw - turret.yaw), Math.cos(targetYaw - turret.yaw));
          turret.barrelPivot.rotation.x = -Math.atan2(delta[1],Math.hypot(delta[0],delta[2]));
          this.spawnTracer(origin,[delta[0]/len,delta[1]/len,delta[2]/len], "default",0,len,undefined,"wonder_turret");
          // Network turrets emit turretFired rather than ordinary shotFx.
          this.playEnemyFireSound(origin, "wonder_turret", false);
        }
        break;
      }
      case "turretRemoved":
        this.removeBulletSpitter(msg.id);
        break;
      case "survivalUpgradeOffer":
        if(this.opts.mode==="survival"){
          this.survivalUpgradeOffer=msg.offer;
          this.survivalUpgradeRanks=msg.ranks;
          this.survivalRerolls=msg.offer.rerollsRemaining;
        }
        break;
      case "survivalAbility": {
        const c=this.combatants.get(msg.targetId??msg.ownerId);
        if(c)this.spawnEquipmentVisual([c.pos[0],c.pos[1]+1,c.pos[2]],msg.kind==="heal"?0x4ade80:msg.kind==="pulse"?0xc084fc:0x38bdf8);
        if(msg.kind==="pulse")this.sound.play("equipment_taser",{volume:.2});
        break;
      }
      case "survivalUpgradeChosen":
        if(this.opts.mode==="survival"){
          this.survivalUpgradeRanks=msg.ranks;
          this.survivalUpgradeOffer=undefined;
        }
        break;
      case "survivalDowned":
        if (msg.playerId === this.selfId) {
          // Save the outgoing primary's remaining ammo before locking swaps.
          this.saveAmmoToSlot(this.currentSlot);
          this.survivalDowned = true;
          this.survivalDownedUntil=msg.selfReviveUntil??0;
          this.alive = true; this.health = 1; this.respawnAt = 0; this.respawnReady = false;
          this.sprinting = false; this.reloading = false;
          this.burstShotsLeft = 0; this.fanHammerBurstActive = false; this.burstNextAt = 0; this.burstEndsAt = 0;
          // Downed status disallows the normal swap action, so activate the
          // sidearm slot directly without sending a rejected swap packet.
          this.currentSlot = "secondary";
          this.equipWeapon(equippedWeapon({
            id: this.secondaryWeaponId, attachments: attachmentMap(this.opts.loadout.secondaryAttachments),
            slot: "secondary", ammoInMag: this.secondaryAmmoInMag,
          }));
          this.buildViewmodel();
        }
        break;
      case "survivalReviveExpired":
        if(msg.playerId===this.selfId){
          this.survivalDowned=false;
          this.survivalDownedUntil=0;
          this.alive=false;this.health=0;this.respawnAt=0;
        }
        break;
      case "survivalRecovered":
        if (msg.playerId === this.selfId) {
          this.equipQueuedLoadout();
          this.survivalDowned = false;
          this.survivalDownedUntil=0;
          this.lastPlayerRespawnAt = performance.now();
          this.pos.set(...msg.pos); this.vel.set(0,0,0);
          this.alive = true; this.health = msg.health; this.respawnAt = 0; this.respawnReady = false; this.lastDeath = undefined;
          this.sprinting = false; this.reloading = false;
          this.burstShotsLeft = 0; this.fanHammerBurstActive = false; this.burstNextAt = 0; this.burstEndsAt = 0;
          this.currentSlot = "primary";
          this.equipWeapon(equippedWeapon({
            id: this.primaryWeaponId, attachments: attachmentMap(this.opts.loadout.attachments),
            slot: "primary", ammoInMag: this.primaryAmmoInMag,
          }));
          // Survival wave recovery is also a fresh deployment with full ammo.
          this.refillAmmoOnRespawn(); this.buildViewmodel();
          this.equipmentAdsBlockedUntil=0;this.equipmentFlashUntil=0;this.equipmentFlashAudioUntil=0;
        }
        break;
      case "deathBomb":
        this.placeDeathBomb(msg.id, msg.pos, msg.explodesAt, false);
        break;
      case "deathBombExplode":
        this.removeDeathBomb(msg.id);
        this.spawnExplosion(new THREE.Vector3(...msg.pos));
        break;
      case "scavengerDrop":
        if (this.activePerkId === "scavenger") this.spawnScavengerPickup(msg.id, msg.pos, msg.expiresAt);
        break;
      case "weaponPickup":
        this.removeDroppedWeapon(msg.id);
        if(msg.playerId===this.selfId){
          if(msg.loadout){
            this.pendingLoadout=msg.loadout;
            this.equipQueuedLoadout();
            this.frontierAmmoRemaining=msg.ammoRemaining;
            this.sound.play("swap",{volume:.65});
            break;
          }
          const receivedAttachments=msg.attachments??{};
          const attachments={sight:receivedAttachments.sight??null,barrel:receivedAttachments.barrel??null,
            grip:receivedAttachments.grip??null,magazine:receivedAttachments.magazine??null};
          const weapon=weaponById(msg.weaponId);
          const effective=computeEffectiveStats(weapon,attachments);
          if(msg.slot==="primary"){
            this.primaryWeaponId=msg.weaponId;this.opts.loadout.weaponId=msg.weaponId;
            this.opts.loadout.weaponSkinId=msg.skinId;this.opts.loadout.attachments=attachments;
            this.primaryEff=effective;this.primarySight=sightDefForType(effective.sightType);
            this.primaryAmmoInMag=Math.min(effective.magSize,msg.ammoRemaining);
          }else{
            this.secondaryWeaponId=msg.weaponId;this.opts.loadout.secondaryWeaponId=msg.weaponId;
            this.opts.loadout.secondaryWeaponSkinId=msg.skinId;this.opts.loadout.secondaryAttachments=attachments;
            this.secondaryEff=effective;this.secondarySight=sightDefForType(effective.sightType);
            this.secondaryAmmoInMag=Math.min(effective.magSize,msg.ammoRemaining);
          }
          if(this.currentSlot===msg.slot){
            this.equipWeapon(equippedWeapon({
              id: msg.weaponId, attachments, slot: msg.slot === "secondary" ? "secondary" : "primary",
              ammoInMag: Math.min(effective.magSize, msg.ammoRemaining),
            }));
            this.startWeaponSwapVisual(0);
          }
          if(usesBoltCharges(msg.weaponId)){
            // A picked-up crossbow is a fresh chamber, even when it replaces
            // another crossbow: discard stale cocking state.
            this.boltCharges=0;
            if(this.currentSlot===msg.slot){this.reloading=false;this.reloadEndsAt=0;this.reloadStartedAt=0;}
          }
          // Frontier reserve is a player-level pool, including pickups for the inactive slot.
          this.frontierAmmoRemaining=msg.ammoRemaining;
          this.sound.play("swap",{volume:.65});
        }
        break;
      case "scavengerRemove":
        this.removeScavengerPickup(msg.id);
        break;
      case "scavengerCollected":
        if (this.activePerkId === "scavenger") this.collectScavengerAmmo();
        break;
      case "boltDrop":
        this.spawnBoltPickup(msg.id, msg.ownerId, msg.pos, msg.expiresAt);
        break;
      case "boltRemoved":
        this.removeBoltPickup(msg.id);
        break;
      case "boltRecovered":
        this.removeBoltPickup(msg.id);
        if (msg.ownerId === this.selfId) this.recoverBolt();
        break;
      case "equipmentState":
        this.equipmentCharges=msg.remaining;
        this.equipmentNextRechargeAt=msg.nextRechargeMs?performance.now()+msg.nextRechargeMs:0;
        break;
      case "equipmentRejected":
        void import("sonner").then(({toast})=>toast.error(msg.reason));
        break;
      case "deployedCoverPlaced":
        this.installDeployCover(msg.cover);
        this.playEquipmentCue("cover","deploy",msg.cover.pos);
        break;
      case "deployedCoverDamaged": {
        const item=this.deployedCovers.get(msg.id);
        if(item){item.cover.hp=msg.hp;this.paintDeployCover(item);}
        break;
      }
      case "deployedCoverRemoved":
        this.removeDeployCover(msg.id);
        break;
      case "suppressionStatus":
        this.localSuppressionUntil=Math.max(this.localSuppressionUntil,performance.now()+msg.durationMs);
        break;
      case "specialAmmo":
        this.specialAmmoRemaining.set(this.specialAmmoKey(msg.weaponId,msg.attachmentId),msg.remaining);
        break;
      case "smokeFx":
        this.addSpecialSmoke(msg.id,msg.pos,msg.radius,performance.now()+Math.max(0,msg.expiresAt-Date.now()));
        break;
      case "specialDetonationFx":
        this.spawnExplosion(new THREE.Vector3(...msg.pos),undefined,msg.radius);
        break;
      case "bayonetChargeFx":
        if(msg.playerId===this.selfId){
          if(msg.to)this.pos.set(...msg.to);
          if(msg.phase==="end"||msg.phase==="hit")this.finishBayonetCharge(msg.phase==="hit"?"hit":"exhausted",false);
        }else{
          const target=this.combatants.get(msg.playerId);
          if(target&&msg.phase==="start"){target.pos=[...msg.from];this.actorIndex?.update(target);}
          if(target&&(msg.phase==="end"||msg.phase==="hit")&&msg.to){target.pos=[...msg.to];this.actorIndex?.update(target);}
        }
        break;
      case "equipmentStatus":
        if(msg.effect==="cryo"){
          // Whiteout slows locomotion and adds frost, but does not stun
          // aiming or prevent controls like the Taser tactical.
          this.localCryoSlowUntil=Math.max(this.localCryoSlowUntil,performance.now()+msg.durationMs);
        } else if(msg.effect==="flash"){
          const now=performance.now();
          this.equipmentFlashAudioUntil=Math.max(this.equipmentFlashAudioUntil,now+msg.durationMs);
          const visibleMs=msg.visualDurationMs??msg.durationMs;
          if(visibleMs>0)this.equipmentFlashUntil=Math.max(this.equipmentFlashUntil,now+visibleMs);
        }else{
          this.equipmentAdsBlockedUntil=Math.max(this.equipmentAdsBlockedUntil,performance.now()+msg.durationMs);
          this.aiming=false;
        }
        break;
      case "equipmentStatusFx":
        // Our own lamp report: the emitter went off, show the cooldown locally.
        if(msg.effect==="flashEmitter"){this.localSpecialFlashAt=performance.now();break;}
        this.spawnTacticalStatusVisual(msg.victimId,
          msg.effect==="taser"||msg.effect==="stun"?"stun":"flash",msg.durationMs);
        break;
      case "equipmentFx": {
        if(msg.equipmentId==="stim"){
          if(msg.ownerId===this.selfId){
            this.health=Math.min(MAX_HEALTH,this.health+STIM_HEAL_AMOUNT);
            this.equipmentFlashUntil=0;
            this.equipmentFlashAudioUntil=0;
            this.equipmentAdsBlockedUntil=0;
            this.stimBoostUntil=Math.max(this.stimBoostUntil,performance.now()+STIM_BOOST_MS);
          }
          this.playEquipmentCue("stim","deploy",msg.position);
          this.spawnEquipmentVisual(msg.position,0x4ade80);
          break;
        }
        if(msg.mineState==="placed" && msg.mineId){
          const existing=this.remoteEquipmentMines.get(msg.mineId);
          if(existing)this.removeMineMarker(existing);
          this.remoteEquipmentMines.set(msg.mineId,this.makeMineMarker(msg.position));
          this.playEquipmentCue("mine","placed",msg.position);
        } else if(msg.mineState==="triggered"){
          if(msg.mineId){const old=this.remoteEquipmentMines.get(msg.mineId);
            if(old)this.removeMineMarker(old);this.remoteEquipmentMines.delete(msg.mineId);}
          this.playEquipmentCue("mine","triggered",msg.position);
          this.spawnEquipmentVisual(msg.position,0xffb448);
          this.spawnTacticalBlastRing(msg.position,MINE_SPLASH_RADIUS,false);
        } else if(msg.path?.length){
          this.playEquipmentCue(msg.equipmentId,"release",msg.path[0]);
          this.animateEquipmentPath(msg.path,msg.equipmentId,msg.flightMs??500,()=>{
            this.playEquipmentCue(msg.equipmentId,"impact",msg.position);
            if(msg.equipmentId==="frag"){
              this.spawnExplosion(new THREE.Vector3(...msg.position),undefined,equipmentById("frag").radius);
              this.spawnTacticalBlastRing(msg.position,equipmentById("frag").radius,false);
            }else if(msg.equipmentId==="flashbang"){
              this.spawnEquipmentVisual(msg.position,0xffffff);
              this.spawnTacticalBlastRing(msg.position,equipmentById("flashbang").radius,true);
            }else this.spawnEquipmentVisual(msg.position,0xffb448,false);
          },msg.pathTimesMs);
        }
        break;
      }
      case "equipmentMineRemoved": {
        const old = this.remoteEquipmentMines.get(msg.mineId);
        if (old) this.removeMineMarker(old);
        this.remoteEquipmentMines.delete(msg.mineId);
        break;
      }
      case "arcFx":
        this.spawnArcBeam(msg.from, msg.to);
        break;
      case "wonderBeam":
        this.spawnWonderBeam(msg.from, msg.to, msg.kind);
        break;
      case "stormMinePlaced":
        this.addStormMine(msg.id,msg.pos,msg.expiresAt,false,msg.ownerId??"",msg.ownerTeam??"");
        break;
      case "stormMineRemoved":
        this.removeStormMine(msg.id);
        if(msg.triggered)this.spawnStormMineBurst(msg.pos);
        break;
      case "wonderField":
        this.addWonderField(msg.id,msg.ownerId,msg.ownerTeam,msg.weaponId,msg.kind,msg.pos,msg.radius,msg.expiresAt,false);
        break;
      case "radarPing":
        // Server sends only pings audible to this client. Never infer from globally
        // broadcast shotFx (which would allow long-range or suppressed detection).
        // Server decides who may receive a ping. Use the receiver's local clock
        // for duration so clock skew cannot make a valid ping vanish immediately.
        this.radarPings.set(msg.attackerId, {
          expiresAt: Math.max(this.radarPings.get(msg.attackerId)?.expiresAt ?? 0,
            Date.now() + (msg.durationMs === 3200 ? 3200 : msg.durationMs === 2200 ? 2200 : radarDurationMs(this.activePerkId))),
        });
        break;
      case "protectionEnded": {
        const target = this.combatants.get(msg.playerId);
        if (target) { target.spawnProtectedUntil = 0; if (target.shieldMesh) target.shieldMesh.visible = false; }
        if (msg.playerId === this.selfId) this.selfSpawnProtectedUntil = 0;
        break;
      }
      case "materialCoverImpact":
        this.displayBallisticImpact(msg.impact);
        break;
      case "shotFx":
        // An accepted shot always echoes back to the shooter, so the echo is the
        // only trustworthy proof that a launcher round was actually resolved.
        if (this.launcherShotWatch && !this.launcherShotWatch.confirmed &&
            msg.attackerId === this.selfId && msg.weaponId === this.launcherShotWatch.weaponId) {
          this.launcherShotWatch.confirmed = true;
        }
        if(msg.specialAttachmentId&&msg.specialImpact)
          this.spawnSpecialGrenadeFlight(msg.origin,msg.specialImpact,msg.weaponId,msg.specialAttachmentId,false,msg.specialFlightMs);
        if (msg.attackerId !== this.selfId) {
          // Every shotFx originates from a server-accepted shot. Use it as a
          // redundant radar reveal source because some targeted radarPing
          // packets may arrive before the combatant's snapshot or not arrive
          // on particular deployments. Do not reveal outside hearing range.
          const radarShooter = this.combatants.get(msg.attackerId);
          if (radarShooter && radarShooter.alive && shouldRevealGunshot(
            this.opts.mode, this.opts.team, radarShooter.team,
            { x: this.pos.x, z: this.pos.z },
            { x: msg.origin[0], z: msg.origin[2] }, !!msg.suppressed)) {
            this.radarPings.set(msg.attackerId, {
              expiresAt: radarExpiresAt(Date.now(), this.activePerkId),
            });
          }
          if(msg.specialAttachmentId&&msg.specialImpact){ /* alternate projectile handled above */ }
          else if(isThrowingKnife(msg.weaponId)){
             this.spawnThrowingKnifeProjectile(msg.origin,msg.dir);
           } else if(msg.weaponId===CLUSTER_ID){
            // The server-authored volley owns every shell and bomblet visual.
          } else if (!!weaponById(msg.weaponId).explosive || ["singularity","corrosion"].includes(weaponById(msg.weaponId).wonder?.kind ?? "")) {
            // Other players' rockets: visual only (server applies damage). damage=0, applyLocalSplash=false.
            this.spawnRocketProjectile(msg.origin, msg.dir, msg.skinId, 0, false, msg.weaponId);
          } else if (["turret", "chrono", "decoy", "mech", "drone", "seismic", "cryo", "ricochet", "smart", "sludge"].includes(weaponById(msg.weaponId).wonder?.kind ?? "")) {
            // Dedicated world/beam events own these effects; no phantom bullets.
          } else if (msg.weaponId==="wonder_stormweaver") {
            // Server broadcasts the seven pellet paths and their chain arcs.
          } else if (msg.weaponId==="wonder_hellfire") {
            this.spawnFlameSpray(msg.origin,msg.dir);
          } else {
            const shotStats=weaponById(msg.weaponId).stats;
            this.spawnTracer(msg.origin,msg.dir,msg.skinId,msg.coverPower??shotStats.coverPenetration??0,shotStats.range,msg.traceStop,msg.weaponId);
          }
          // Trigger recoil animation on the firing combatant
          const shooter = this.combatants.get(msg.attackerId);
          if (shooter) shooter.lastFireRecoil = performance.now();
          // Enemy fire sound: distance-attenuated + muffled if suppressed.
          if(!isThrowingKnife(msg.weaponId))this.playEnemyFireSound(msg.origin, msg.specialAttachmentId?"launcher_rocket":msg.weaponId, !!msg.suppressed, msg.dir);
        } else {
          // Self-fired shots were already given immediate audio/muzzle flash.
          // Special launcher trajectories were created from the authoritative impact above.
          if(msg.specialAttachmentId&&msg.specialImpact){ /* special projectile handled above */ }
          else {
          const confirmed = weaponById(msg.weaponId);
          // The launcher's own projectile was already spawned optimistically
          // when the trigger was pulled (it has to be: the echo is not the only
          // source of the visual). Spawning again here drew a SECOND rocket for
          // every shot — two warheads, one explosion, which is what made the
          // launcher look like it "hit but did nothing" in Gun Game. One shot
          // now draws exactly one rocket in both modes.
          if (!!confirmed.explosive || ["singularity", "corrosion"].includes(confirmed.wonder?.kind ?? "")) {
            // Self echo: visuals are owned by the local spawn; damage is the
            // server's. Nothing to do.
          } else if(confirmed.category !== "melee" &&
            !["cluster", "flame", "storm", "sludge", "seismic", "cryo", "ricochet",
              "smart", "decoy", "turret", "mech", "chrono", "drone"].includes(confirmed.wonder?.kind ?? "")) {
            this.spawnTracer(msg.origin,msg.dir,msg.skinId,
              msg.coverPower??confirmed.stats.coverPenetration??0,confirmed.stats.range,msg.traceStop,msg.weaponId);
          }
          }
        }
        break;
      case "orbitalAbsorb":
        this.spawnOrbitalMote(msg.pos);
        break;
      case "orbitalPulse":
        this.showOrbitalPulse(msg.pos);
        break;
      case "orbitalReactor":
        if(reactorObjective(this.map)){
          const old=this.orbitalCharge;
          this.orbitalCharge=msg.charge;
          void old; // Charge updates are reflected in the HUD only.
        }
        break;
      case "orbitalReward":
        if(msg.playerId===this.selfId)this.grantOrbitalReaper(msg.active);
        // No Reaper claim pop-ups.
        break;
      case "modeEvent":
        if(this.opts.mode==="searchdestroy"){
          if(msg.event.type==="planted"){
            // Shared non-directional cue; it does not announce the site.
            this.sound.play("countdown_tick",{volume:.9});
            if(msg.event.playerId===this.selfId)this.searchDestroyPlants++;
          }else if(msg.event.type==="defused"&&msg.event.playerId===this.selfId)this.searchDestroyDefuses++;
          else if(msg.event.type==="round_won"){
            this.searchDestroyRoundNotice={
              text:msg.event.winner===this.opts.team?"ROUND WON":"ROUND LOST",
              at:Date.now(),
            };
            this.searchDestroyRoundFinaleStartedAt=performance.now();
          }
        }
        break;
      case "ctfEvent":
        if (this.opts.mode === "ctf") {
          if (msg.action === "capture" && msg.playerId === this.selfId) this.ctfCaptures++;
          if (msg.action === "return" && msg.playerId === this.selfId) this.flagReturns++;
          this.announceCtfEvent(msg.action, msg.flag, msg.playerId);
        }
        break;
      case "matchEnd":
        this.finalizeMatch(msg.standings, msg.winnerTeam, msg.teamScores, msg.modeStats, msg.onlineMatchToken);
        break;
      case "chat":
        break;
      case "error":
        console.warn("[server error]", msg.message);
        break;
      case "roomJoined": {
        if (msg.config.timeOfDay) this.applyTimeOfDay(msg.config.timeOfDay);
        this.operation=operationById(msg.config.operationId) ? createOperationState(msg.config.operationId!) : undefined;
        this.ctfResetDurationMs = ctfResetMs(msg.config.ctfFlagResetMs);
        // Same semantics as "joined" but for the room-lobby flow.
        this.selfId = msg.selfId;
        this.reclaimSelfCombatants();
        this.scoreLimit = msg.config.scoreLimit;
        this.configuredTimeLimitSec = msg.config.timeLimit;
        this.denialScoreEnabled = msg.config.denialScoreEnabled === true;
        this.hasTimeLimit = msg.config.timeLimit > 0 && msg.mode !== "gungame" && msg.mode !== "survival";
        this.survivalTier=normalizeSurvivalTier(msg.config.survivalTier ?? this.survivalTier);
        (this.opts as any).team = msg.team;
        if (msg.mapId && msg.mapId !== this.opts.mapId) {
          this.opts.mapId = msg.mapId;
          this.map = makeEnvironmentMap(getMap(msg.mapId,msg.mode));
          this.trackBallisticCover();
        }
        for (const p of msg.players) this.ensureCombatant(p);
        // Never retain the initial FFA preview position in team modes.
        // The server's assigned team spawn is authoritative for TDM, KC,
        // CTF and other modes alike, including late lobby joins.
        const lobbySpawn = msg.players.find(p=>p.id===msg.selfId)?.pos;
        if(lobbySpawn){
          this.pos.set(lobbySpawn[0],lobbySpawn[1],lobbySpawn[2]);
          this.vel.set(0,0,0);
          this.cameraFeetY=lobbySpawn[1];
        }
        // Track lobby state from the server's response.
        this.lobbyRoomName = msg.roomName;
        this.lobbyIsHost = !!msg.isHost;
        this.lobbyPlayers = msg.players;
        this.lobbyActive = msg.state === "lobby";
        this.emitLobbyState();
        console.log("[FPS] roomJoined:", msg.roomName, "team:", msg.team, "state:", msg.state, "host:", msg.isHost);
        break;
      }
      case "lobbySnapshot":
        // Lobby roster update (join/leave). Refresh the overlay's player list.
        this.lobbyPlayers = msg.players;
        this.lobbyActive = true;
        // The hostSocketId tells us if we're still the host (host can transfer
        // on leave). We compare against our own socket id (=== selfId for humans).
        this.lobbyIsHost = msg.hostSocketId === this.selfId;
        this.emitLobbyState();
        break;
      case "matchStarted": {
        // A queued kit also applies when a fresh round starts before the player dies.
        if(this.pendingLoadout)this.equipQueuedLoadout();
        // Server transitioned the room from lobby → playing. Hide the lobby
        // overlay and reset the match clock so the timer/score display starts fresh.
        this.lobbyActive = false;
        this.lobbyPlayers = [];
        // ---- Start the pre-match countdown ----
        // The server says the match has started, but locally we freeze gameplay
        // for PRE_MATCH_COUNTDOWN_SEC so everyone has time to load the arena
        // and orient themselves before bots start shooting. The match clock is
        // shifted forward by the countdown duration so durationSec at match
        // end doesn't include the freeze.
        this.preMatchCountdown = FPSEngine.PRE_MATCH_COUNTDOWN_SEC;
        this.matchStartedAt = performance.now() + this.preMatchCountdown * 1000;
        if (msg.config) {
          this.survivalTier=normalizeSurvivalTier(msg.config.survivalTier ?? this.survivalTier);
          this.denialScoreEnabled = msg.config.denialScoreEnabled === true;
          this.opts.scoreLimit = msg.config.scoreLimit;
          this.scoreLimit = msg.config.scoreLimit;
          this.timeLeft = this.opts.mode === "gungame" ? 0 : msg.config.timeLimit;
          this.configuredTimeLimitSec = msg.config.timeLimit;
          this.hasTimeLimit = msg.config.timeLimit > 0 && this.opts.mode !== "gungame" && this.opts.mode !== "survival";
          this.ctfResetDurationMs = ctfResetMs(msg.config.ctfFlagResetMs);
          this.elapsedSeconds = 0;
        }
        // Reset tags and objective score for the new online match.
        for (const id of [...this.kcTags.keys()]) this.removeKillConfirmedTag(id);
        this.confirmations = 0; this.denials = 0; this.tagNotice = undefined;
        this.ctfFlags = createCtfFlags(this.map); this.ctfCaptures = 0; this.ctfOvertime = false; this.ctfNotice = undefined;
        this.orbitalCharge=0;
        this.orbitalServerVersion=undefined;this.orbitalSnapshotSeen=false;
        this.grantOrbitalReaper(false);
        // Reset per-kill tracking for the fresh match.
        this.killDifficulties = [];
        // Reset per-weapon kill tracking too (so a previous match's gungame
        // per-weapon tallies don't bleed into the new match).
        this.perWeaponKills = new Map();
        this.perWeaponActions = new Map();
        this.perAttachmentKills = new Map();
        this.wonderStates.clear();
        const startTime=performance.now();
        const matchWonder=WEAPONS.find(w=>w.id===this.wonderWeaponId);
        if(matchWonder?.wonder && usesWonderCharges(matchWonder))
          this.wonderStates.set(matchWonder.id,drainedWonderCharges(matchWonder.wonder,startTime));
        this.riotShieldHp=matchWonder?.id===RIOT_SHIELD_ID?0:RIOT_SHIELD_HP;
        this.riotShieldReadyAt=matchWonder?.id===RIOT_SHIELD_ID
          ? startTime+RIOT_SHIELD_RECHARGE_MS:0;
        this.wonderAmmoInMag=this.wonderEff.magSize;
        if(this.weaponId===RIOT_SHIELD_ID)this.ammoInMag=this.wonderAmmoInMag;
        this.primaryAmmoInMag=this.primaryEff.magSize;
        if (this.weaponId === this.primaryWeaponId) this.ammoInMag = this.primaryAmmoInMag;
        // 19a+19b: Reset killstreak counters for the fresh match. The engine
        // instance persists across lobby→playing transitions for online matches,
        // so without these resets multikillsCount + bestStreak would carry over
        // from the previous match. Offline matches create a fresh engine
        // instance per match (field defaults are 0) but the explicit reset is
        // harmless and keeps the two paths symmetric.
        this.multikillsCount = 0;
        this.searchDestroyPlants=0;this.searchDestroyDefuses=0;
        this.currentNoDeathStreak = 0;
        this.maxNoDeathStreak = 0;
        this.defenseKills = 0;
        this.flagReturns = 0;
        this.maxScoreDeficit = 0;
        this.bestStreak = 0;
        this.recentKills = [];
        this.killChain = { count: 0, lastKillAt: -Infinity };
        this.shotBloom = 0;
        this.lastKillstreak = null;
        // Reset Gun Game progression for the local player at match start.
        if (this.opts.mode === "gungame") {
          // Use the SERVER's resolved weapon list (shared across all players) when
          // available. This guarantees every player sees the same tier progression.
          // Fall back to a local resolution only in pure-offline mode.
          const serverWeapons = (msg as any).gungameWeapons as string[] | undefined;
          this.gungameWeapons = (serverWeapons && serverWeapons.length > 0)
            ? serverWeapons
            : this.resolveGungameWeaponsLocal();
          // Pure offline matches resolve the very same kit locally so a local
          // Gun Game behaves like an online one.
          const kitFromServer = (msg as any).gungameAttachments as GunGameAttachmentKits | undefined;
          this.gungameAttachments = (kitFromServer && Object.keys(kitFromServer).length)
            ? kitFromServer
            : this.resolveGungameAttachmentsLocal(this.gungameWeapons);
          this.gungameIndex = 0;
          this.equipGungameTier(0);
          // Round 20: Rebuild the viewmodel so it shows the correct first-tier
          // weapon. The constructor built it from the initial weaponId, but
          // the server's gungame weapon list may differ from the local resolution.
          // Without this, the player sees the wrong weapon model at match start.
          this.buildViewmodel();
        }
        this.emitLobbyState();
        break;
      }
      case "roomError":
        console.warn("[room error]", msg.message);
        this.opts.onRoomError?.(msg.message);
        break;
      case "roomList":
        // The engine doesn't act on room lists (the Play lobby screen does).
        break;
      case "knifeAmmo":
        this.throwingKnifeState={charges:msg.charges,nextAt:msg.rechargeMs>0?performance.now()+msg.rechargeMs:0};
        this.meleeAmmoInMag=msg.charges;
        if(isThrowingKnife(this.weaponId))this.ammoInMag=msg.charges;
        break;
      case "gungameProgress":
        // Server advanced a player's Gun Game tier. If it's the local player,
        // sync our own weaponId + effective stats so subsequent shots use the
        // new progression weapon. Other players' weaponId is already updated
        // via the snapshot (their `weaponId` field).
        if (msg.playerId === this.selfId) {
          this.gungameIndex = msg.weaponIndex;
          // One authority (stage D): online, the server owns progression and this
          // packet is the only thing that moves the player's weapon. If the two
          // sides ever disagree, say so loudly instead of shooting with a weapon
          // the server is not scoring.
          const tierId = this.gungameWeapons[msg.weaponIndex] ?? msg.weaponId;
          if (tierId !== msg.weaponId) {
            console.warn(`[gungame] tier ${msg.weaponIndex} resolves to ${tierId} locally but the server says ${msg.weaponId}; adopting the server's`);
          }
          this.equipGungameTier(msg.weaponIndex, msg.weaponId);
          if (this.weaponId !== msg.weaponId) {
            console.warn(`[gungame] equipped ${this.weaponId} after a server tier change to ${msg.weaponId}`);
          }
          // ---- Play the weapon-swap animation + SFX ----
          // Each Gun Game tier-up is effectively a weapon swap (the player's
          // gun changes), so we trigger the same swap animation + sound as a
          // manual 1/2/3 swap. This gives visible feedback that the new tier
          // weapon is being drawn. We also rebuild the viewmodel so the new
          // weapon's distinct shape (sniper barrel, SMG compact body, etc.)
          // is rendered.
          this.startWeaponSwapVisual();
          this.sound.play("swap", { volume: 0.5 });
          // The outgoing tier holsters before the new model is drawn.
        } else {
          const c = this.combatants.get(msg.playerId);
          if (c) {
            c.weaponId = msg.weaponId;
            c.gungameIndex = msg.weaponIndex;
          }
        }
        break;
    }
  }

  // Emit the current lobby state to the React layer (GameCanvas) so it can
  // show/hide the Lobby overlay and render the player list + Start button.
  private emitLobbyState() {
    if (!this.opts.onLobbyState) return;
    this.opts.onLobbyState({
      active: this.lobbyActive,
      isHost: this.lobbyIsHost,
      players: this.lobbyPlayers,
      roomName: this.lobbyRoomName,
      hostSocketId: getRoomStatus()?.hostSocketId,
    });
  }

  // Public API for the GameCanvas Lobby overlay: host requests match start.
  sendStartMatch() {
    if (!this.socket?.connected) {
      // Round 20a: Socket isn't connected (deploy without game server, or
      // server still starting). Show a helpful error instead of silently
      // doing nothing.
      console.warn("[FPS] sendStartMatch: socket not connected — can't start online match");
      this.opts.onSocketError?.();
      return;
    }
    this.socket.emit("message", { t: "startMatch" } as any);
  }

  // Public API for the GameCanvas Lobby overlay: leave the room cleanly.
  sendLeaveRoom() {
    if (this.socket?.connected) {
      this.socket.emit("message", { t: "leaveRoom" } as any);
    }
    if (this.opts.roomConnect) releaseRoomSession();
    this.lobbyActive = false;
    this.lobbyPlayers = [];
    this.emitLobbyState();
  }

  /** Materials and thermal-overlay geometry can occur on many body parts. */
  private disposeCombatantObject(root:THREE.Object3D):void{
    const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    root.traverse(node=>{
      if(node instanceof THREE.Mesh)geometries.add(node.geometry);
      if(node instanceof THREE.Mesh||node instanceof THREE.Sprite)
        for(const material of Array.isArray(node.material)?node.material:[node.material])materials.add(material);
    });
    for(const geometry of geometries)geometry.dispose();
    const textures=new Set<THREE.Texture>();
    for(const material of materials){
      const map=(material as THREE.MeshStandardMaterial).map;if(map)textures.add(map);
      material.dispose();
    }
    for(const texture of textures)texture.dispose();
  }

  /** Rebuild third-person weapon/armor geometry on a loadout change. */
  private rebuildCombatantMesh(c: Combatant): void {
    if (!c.group) return;
    if(c.alive && c.parts && c.group.userData.appearance===this.combatantAppearance(c)){
      const next=this.buildCombatantWeapon(c),old=c.parts.weaponStub;
      old.removeFromParent();
      this.disposeCombatantObject(old);
      c.group.add(next.weaponStub);Object.assign(c.parts,next);
      c.remoteWeaponDetails=next.optionalDetails;
      c.deathPoseStart=undefined;
      return;
    }
    this.scene.remove(c.group);
    this.disposeCombatantObject(c.group);
    this.frozenFx?.delete(c.id);
    c.riotShieldModel=undefined;
    c.group = undefined;
    c.parts = undefined;
    c.bossVisual = undefined;
    this.addCombatantMesh(c);
  }

  /** Strip the body (if any) that was built for the local player by mistake. */
  private dropSelfBody(c: Combatant): void {
    c.isSelf = true;
    if (!c.group) return;
    this.scene.remove(c.group);
    this.disposeCombatantObject(c.group);
    this.frozenFx?.delete(c.id);
    c.riotShieldModel = undefined;
    c.group = undefined;
    c.parts = undefined;
    c.bossVisual = undefined;
  }

  /** Snapshots can reach us before the server tells us which id is ours, and a
   *  room can hand out ids in any order. Any combatant that turns out to be the
   *  local player loses its third-person body the moment we learn the id. */
  private reclaimSelfCombatants(): void {
    if (!this.selfId) return;
    for (const c of this.combatants.values())
      if (c.id === this.selfId) this.dropSelfBody(c);
  }

  private ensureCombatant(p: SnapshotPlayer): Combatant {
    let c = this.combatants.get(p.id);
    // Late self-identification: entries created before we knew our own id are
    // repaired here instead of keeping a cosmetic clone at spawn forever.
    if (c && !c.isSelf && p.id === this.selfId) this.dropSelfBody(c);
    if (!c) {
      c = {
        id: p.id, name: p.name, team: p.team, isBot: p.isBot, isSelf: p.id === this.selfId,
        pos: p.pos, yaw: p.yaw, pitch: p.pitch, health: p.health, alive: p.alive,
        weaponId: p.weaponId, weaponSkinId: p.weaponSkinId, playerSkinId: p.playerSkinId,
        akimbo:p.akimbo===true,
        akimboSightId:p.akimboSightId,akimboBarrelId:p.akimboBarrelId,
        charmId:p.charmId,nameplateId:p.nameplateId,
        kills: p.kills, deaths: p.deaths, score: 0,
        survivalRole:p.survivalRole,survivalMaxHealth:p.survivalMaxHealth,survivalAbilityLeft:p.survivalAbilityLeft,
        bossMaxHealth:p.bossMaxHealth,eliteMaxHealth:p.eliteMaxHealth,bossCharge:p.bossCharge,downed:p.downed,
        spawnProtectedUntil: p.spawnProtectedUntil,
      };
      this.combatants.set(p.id, c);
      if (!c.isSelf) this.addCombatantMesh(c);
    } else {
      // Gun Game (and late joins): rebuild an opponent's third-person weapon
      // if their authoritative weapon ID changes. Previously the stats changed
      // but the model in their hands stayed visually the old category forever.
      if(!c.isSelf&&c.group&&(p.weaponId!==c.weaponId||
        (p.akimbo===true)!==(c.akimbo===true)||p.akimboSightId!==c.akimboSightId||
        p.akimboBarrelId!==c.akimboBarrelId||
        p.charmId!==c.charmId||p.nameplateId!==c.nameplateId||
        p.weaponSkinId!==c.weaponSkinId||p.playerSkinId!==c.playerSkinId||p.team!==c.team||p.name!==c.name)){
        c.weaponId=p.weaponId;c.weaponSkinId=p.weaponSkinId;
        c.playerSkinId=p.playerSkinId;c.team=p.team;c.name=p.name;
        c.akimbo=p.akimbo===true;
        c.akimboSightId=p.akimboSightId;
        c.akimboBarrelId=p.akimboBarrelId;
        c.charmId = p.charmId;
        c.nameplateId = p.nameplateId;
        this.rebuildCombatantMesh(c);
      }
      // Round 19e: Sync spawn protection from the snapshot.
      c.spawnProtectedUntil = p.spawnProtectedUntil;
    }
    c.survivalRole=p.survivalRole;c.survivalMaxHealth=p.survivalMaxHealth;c.survivalAbilityLeft=p.survivalAbilityLeft;
    c.bossMaxHealth=p.bossMaxHealth;
    c.eliteMaxHealth=p.eliteMaxHealth;
    c.bossCharge=p.bossCharge;
    c.downed=p.downed;
    c.riotShieldHp=p.riotShieldHp;c.riotShieldRaised=p.riotShieldRaised;c.riotShieldReadyAt=p.riotShieldReadyAt;
    c.perkId = p.perkId;
    return c;
  }

  // ---- Spawning ----
  // Shared collision, separation, enemy sightline and recent-use scoring.
  private pickSpawn(team: string): Vec3 {
    const occupants=[...this.combatants.values()].filter(c=>c.alive).map(c=>({pos:c.pos as Vec3,team:c.team}));
    if(this.alive)occupants.push({pos:[this.pos.x,this.pos.y,this.pos.z],team:this.opts.team});
    return chooseSpawn(this,this.map,team,occupants,Date.now(),Math.random,this.opts.mode);
  }

  /** Ordinary firearms refill on spawn; Wonder charges and cooldowns do not.
   * Applying a queued kit separately drains its selected Wonder to zero. */
  private refillAmmoOnRespawn() {
    this.resetAkimboAmmo();
    this.primaryAmmoInMag = this.primaryEff.magSize;
    this.secondaryAmmoInMag = this.secondaryEff.magSize;
    if(this.opts?.mode!=="gungame")this.throwingKnifeState=fullThrowingKnives();
    this.meleeAmmoInMag = isThrowingKnife(this.meleeWeaponId)?this.throwingKnifeState.charges:this.meleeEff.magSize;
    this.wonderAmmoInMag = this.wonderEff.magSize;
    this.ammoInMag = isThrowingKnife(this.weaponId)?this.throwingKnifeState.charges:
      usesWonderCharges(weaponById(this.weaponId))
        ? (this.wonderStates.get(this.weaponId)?.charges ?? 0)
        : this.eff.magSize;
  }

  /** Show the death screen's click-to-respawn prompt (timer elapsed). */
  private armRespawnPrompt(now: number) {
    const state = resolveRespawnPromptState({
      alive: this.alive, respawnAt: this.respawnAt, now,
      eliminationOnly: this.opts.mode === "searchdestroy" || this.opts.mode === "survival",
    });
    this.respawnReady = state === "ready";
  }

  /** The player asked to come back: click on the death screen, Space, or the
   *  prompt button. Offline revives immediately; online the server decides and
   *  answers with the authoritative "respawn" event. */
  requestRespawn() {
    const state = resolveRespawnPromptState({
      alive: this.alive, respawnAt: this.respawnAt, now: performance.now(),
      eliminationOnly: this.opts.mode === "searchdestroy" || this.opts.mode === "survival",
    });
    if (!canRequestRespawn(state) || !this.respawnReady) return;
    const now = performance.now();
    if (this.opts.online) {
      if (now - this.respawnRequestedAt < 400) return;
      this.respawnRequestedAt = now;
      this.socket?.emit("message", { t: "respawnRequest" });
      return;
    }
    this.respawnSelf();
  }

  private respawnSelf() {
    this.equipQueuedLoadout();
    const sp = this.pickSpawn(this.opts.team as string);
    const transition = resolveRespawnState({
      position: sp, maxHealth: MAX_HEALTH, now: Date.now(),
      spawnProtectionMs: this.opts.online ? 0 : 3000,
    });
    this.pos.set(...transition.position);
    this.cameraFeetY=this.pos.y;
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.lastGroundedAt = -Infinity;
    this.lastJumpPressedAt = -Infinity;
    this.wasJumpHeld = !!this.keys["Space"];
    this.touchJumpQueued = false;
    this.touchAutoSprintActive = false;
    if(this.wonderWeaponId!==RIOT_SHIELD_ID){this.riotShieldHp=RIOT_SHIELD_HP;this.riotShieldReadyAt=0;}
    this.health = transition.health; this.alive = transition.alive;
    this.lastPlayerRespawnAt = performance.now();
    this.lastServerHealth = transition.health; // reset so the next snapshot doesn't sync down
    this.refillAmmoOnRespawn();
    this.reloading = false;
    this.heatStates.clear(); this.boltCharges = 0; this.poisonByVictim.clear();
    this.equipmentCharges = equipmentById(this.opts.loadout.equipmentId).charges;
    this.equipmentNextRechargeAt=0;
    this.equipmentFlashUntil=0;this.equipmentFlashAudioUntil=0;this.equipmentAdsBlockedUntil=0;
    // Offline protection is part of the shared fresh-life transition; online
    // protection is assigned authoritatively by the server.
    if (!this.opts.online) this.selfSpawnProtectedUntil = transition.spawnProtectedUntil;
    this.respawnAt = 0; this.respawnReady = false;
  }

  private spawnScavengerPickup(id: string, pos: Vec3, expiresAt: number) {
    if (this.activePerkId !== "scavenger" || this.scavengerPickups.has(id)) return;
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.43),
      new THREE.MeshStandardMaterial({ color: 0x234b31, metalness: 0.4, roughness: 0.45, emissive: 0x083b20, emissiveIntensity: 0.35 }));
    mesh.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.065, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x74ef85 }));
    stripe.position.y = 0.15;
    mesh.add(stripe);
    mesh.position.set(...pos);
    this.scene.add(mesh);
    // High-contrast vertical beacon allows a small ammo pack to be found
    // among bodies, floor clutter and cover from a normal FPS viewing height.
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 1.45, 8),
      new THREE.MeshBasicMaterial({ color: 0x63ff9c, transparent: true, opacity: 0.55, depthWrite: false }));
    beacon.position.y = 0.80;
    mesh.add(beacon);
    const beaconCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0),
      new THREE.MeshBasicMaterial({ color: 0xb0ffd0 }));
    beaconCap.position.y = 1.59;
    mesh.add(beaconCap);
    this.scavengerPickups.set(id, { pos, expiresAt, mesh, nextRequestAt: 0 });
  }

  private removeScavengerPickup(id: string) {
    const item = this.scavengerPickups.get(id);
    if (!item) return;
    this.scene.remove(item.mesh);
    item.mesh.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(mat => mat.dispose());
    });
    this.scavengerPickups.delete(id);
  }

  private collectScavengerAmmo() {
    this.saveAmmoToSlot(this.currentSlot);
    const w=weaponById(this.weaponId);
    const eligible=(this.currentSlot==="primary" || this.currentSlot==="secondary") &&
      !w.wonder && w.category!=="melee" && w.special?.kind!=="heat";
    const before=this.ammoInMag;
    this.scavengerAmmoGained=eligible?Math.max(0,this.eff.magSize-this.ammoInMag):0;
    if(eligible){
      if(this.isAkimboActive()){
        const gained=Math.min(this.eff.magSize-this.ammoInMag,scavengerAmmoAmount(this.eff.magSize));
        for(let n=0;n<gained;n++){
          const hand=this.akimboAmmo.left<=this.akimboAmmo.right?"left":"right";
          if(this.akimboAmmo[hand]>=akimboHandCapacity(this.eff.magSize))break;
          this.akimboAmmo[hand]++;
        }
        this.ammoInMag=this.akimboAmmo.left+this.akimboAmmo.right;
      }else{
        this.ammoInMag=scavengerAmmoAmount(this.eff.magSize);
      }
      this.scavengerAmmoGained=Math.max(0,this.ammoInMag-before);
      this.saveAmmoToSlot(this.currentSlot);
    }
    this.scavengerFeedbackAt=performance.now();
    if(eligible)this.sound.play("reload",{volume:.34});
  }

  /** Missing match state starts an empty cooldown. The Firing Range is a
   * practice sandbox and allows immediate shots without an unlock or wait. */
  private ensureWonderState(id: string, rules: WonderChargeRules, now: number): WonderChargeState {
    const existing=this.wonderStates.get(id);
    if(existing)return existing;
    const fresh=this.opts.firingRange ? fullWonderCharges(rules) : drainedWonderCharges(rules,now);
    this.wonderStates.set(id,fresh);
    return fresh;
  }

  // ---- Special-weapon resources & ground pickups ----
  private updateSpecialResources(dt: number, now: number) {
    const clearExpired=(items:{mesh:THREE.Mesh;born:number;life:number}[])=>items.filter(item=>{
      const age=now-item.born;
      if(age>=item.life){
        this.scene.remove(item.mesh);item.mesh.geometry.dispose();
        (item.mesh.material as THREE.Material).dispose();return false;
      }
      const material=item.mesh.material as THREE.MeshBasicMaterial;
      material.opacity*=Math.max(.64,1-dt*2.3);
      return true;
    });
    this.flamePlumes=clearExpired(this.flamePlumes);
    this.stormArcMeshes=clearExpired(this.stormArcMeshes);
    for (const [id, state] of this.wonderStates) {
      const rules = weaponById(id).wonder;
      if (!rules) continue;
      const next = tickWonderCharges(state, {...rules,rechargeMs:rules.rechargeMs*wonderModuleEffects(id,this.wonderModuleId).rechargeMul}, now);
      this.wonderStates.set(id, next);
      // Show stored reserve only. Including the current prepaid slice caused
      // the HUD to drop by one AFTER trigger release when that slice expired.
      const ammo=next.charges;
      if (this.primaryWeaponId === id) this.primaryAmmoInMag = ammo;
      if (this.weaponId === id) this.ammoInMag = ammo;
    }
    // Local tags are visible, persistent and never reveal enemies through cover.
    for(const [id,expires] of this.smartTags)
      if(expires<=now||!this.combatants.get(id)?.alive)this.smartTags.delete(id);
    if(this.weaponId==="wonder_deadlock"&&this.alive&&this.aiming&&this.adsProgress>=.9){
      const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
      const targets=selectSmartTargets(origin,this.aimDir(0),
        [...this.combatants.values()].filter(c=>c.id!==this.selfId).map(c=>({
          id:c.id,pos:c.pos,alive:c.alive,team:c.team,
          protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>Date.now(),
        })),this.opts.team,isFreeForAllMode(this.opts.mode),
        this.eff.range,p=>this.hasLineOfSight(origin,[...p] as Vec3));
      for(const target of targets)if(this.smartTags.size<SMART_MAX_TAGS||this.smartTags.has(target.id))
        this.smartTags.set(target.id,now+SMART_TAG_MS);
    }
    for(const c of this.combatants.values()){
      const marker=c.group?.getObjectByName("deadlock_tag");
      if(marker){
        marker.visible=(this.weaponId==="wonder_deadlock"||[...this.harbingerDrones.values()].some(d=>d.ownerId===this.selfId&&d.expiresAt>Date.now()))&&c.alive&&this.smartTags.has(c.id);
        if(marker.visible)marker.rotation.z=now*.002;
      }
    }
    // The HUD reads this map even before the first shot. Create the current
    // weapon's state up front so Precision Charge can fill from zero on ADS.
    const currentHeat = effectiveHeatConfig(weaponById(this.weaponId), this.getCurrentAttachments());
    if (currentHeat && !this.heatStates.has(this.weaponId)) this.heatStates.set(this.weaponId, freshHeat());
    for (const [id, state] of this.heatStates) {
      const heatAtts = id === this.weaponId ? this.getCurrentAttachments() :
        id === this.primaryWeaponId ? (this.opts.loadout.attachments ?? {sight:null,barrel:null,grip:null,magazine:null}) :
        id === this.secondaryWeaponId ? (this.opts.loadout.secondaryAttachments ?? {sight:null,barrel:null,grip:null,magazine:null}) :
        {sight:null,barrel:null,grip:null,magazine:null};
      const heat = effectiveHeatConfig(weaponById(id),heatAtts);
      if (!heat) continue;
      const cooled = coolHeat(state, heat, dt, now);
      // Holding the sight on the Precision Charge emitter charges the very same
      // gauge instead of a parallel one; a blown emitter cannot be charged.
      const charging = id===this.weaponId&&this.aiming&&!cooled.locked&&
        id==="rifle_electron"&&(heatAtts?.grip??null)==="grip_precision_charge";
      this.heatStates.set(id, charging
        ? { ...cooled, heat: precisionChargeHeatForHold(Math.max(0,now-this.precisionChargeStartedAt), cooled.heat) }
        : cooled);
    }
    this.updateHeatConversionVent(now);
    const time=Date.now();
    this.updateStormMines(time);
    for(const [id,field] of this.wonderFields){
      if(time>=field.expiresAt){this.removeWonderField(id);continue;}
      const mat=field.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity=(field.kind==="flame"?.30:.24)+(Math.sin(now*.008+field.radius)*.04);
      if(!field.offline||this.opts.online||this.matchEnded||time<field.tickAt)continue;
      field.tickAt=time+500;
      for(const c of this.combatants.values()){
        if(!c.alive||c.id===field.ownerId||(!isFreeForAllMode(this.opts.mode)&&c.team===field.ownerTeam))continue;
        if(Math.hypot(c.pos[0]-field.pos[0],c.pos[2]-field.pos[2])>field.radius)continue;
        if(this.hasLineOfSight([field.pos[0],field.pos[1]+.35,field.pos[2]],[c.pos[0],c.pos[1]+.9,c.pos[2]])){
          const owner=this.combatants.get(field.ownerId);
          if(owner)this.damageFromOfflineBotTactical(owner,c,field.kind==="flame"?7:5,"frag",false,field.weaponId);
          else this.applyDamageLocal(c,field.kind==="flame"?7:5,false,field.weaponId);
        }
      }
      if(field.ownerId!==this.selfId&&this.alive &&
         blastCanDamage(field.ownerId,field.ownerTeam,this.selfId,this.opts.team as string,this.opts.mode)&&
         Math.hypot(this.pos.x-field.pos[0],this.pos.z-field.pos[2])<=field.radius &&
         this.hasLineOfSight([field.pos[0],field.pos[1]+.35,field.pos[2]],[this.pos.x,this.pos.y+.9,this.pos.z])){
        const owner=this.combatants.get(field.ownerId);
        this.takeDamage(field.kind==="flame"?7:5,owner?.name??"Bot",field.ownerTeam,false,field.weaponId,owner?.pos,owner?.id);
      }
    }
    // Poison ticks only in offline simulation; online the server owns the status.
    if (!this.opts.online && !this.matchEnded) {
      for (const [id, poison] of this.poisonByVictim) {
        const victim = this.combatants.get(id);
        if (!victim?.alive || now >= poison.expiresAt) { this.poisonByVictim.delete(id); continue; }
        if (now >= poison.tickAt) {
          poison.tickAt = now + 500;
          if (!victim.spawnProtectedUntil || victim.spawnProtectedUntil <= Date.now()) {
            const owner=poison.ownerId?this.combatants.get(poison.ownerId):null;
            if(owner)this.damageFromOfflineBotTactical(owner,victim,poison.damagePerTick??2,"frag",false,poison.weaponId);
            else this.applyDamageLocal(victim,poison.damagePerTick??2,false,poison.weaponId);
          }
        }
      }
    }
    for (const [id, pack] of this.scavengerPickups) {
      if (Date.now() >= pack.expiresAt) { this.removeScavengerPickup(id); continue; }
      pack.mesh.rotation.y += dt * 1.5;
      pack.mesh.position.y = pack.pos[1] + Math.sin(now * 0.003) * 0.09;
      const nearEnough = canCollectScavengerDrop({
        now: Date.now(), expiresAt: pack.expiresAt,
        distance: Math.hypot(this.pos.x - pack.pos[0], this.pos.z - pack.pos[2]),
        alive: this.alive, perkId: this.activePerkId,
        collectorId: this.selfId, ownerId: this.selfId,
        mode: this.opts.mode, collectorTeam: this.opts.team,
      });
      if (nearEnough && this.opts.online) {
        // Reliable pickup request; server checks its OWN position, alive state,
        // perk and team before granting ammunition. Never trust client coordinates.
        const timestamp = Date.now();
        if (timestamp >= pack.nextRequestAt && this.socket?.connected) {
          this.socket.emit("message", { t: "collectScavenger", id });
          pack.nextRequestAt = timestamp + 450;
        }
      } else if (nearEnough && !this.opts.online) {
        this.removeScavengerPickup(id);
        this.collectScavengerAmmo();
      }
    }
    for (const [id, flight] of this.boltFlights) {
      const bolt = this.boltPickups.get(id);
      if (!bolt) { this.boltFlights.delete(id); continue; }
      const t = Math.min(1, (now - flight.born) / flight.duration);
      bolt.mesh.position.lerpVectors(flight.start, flight.end, t);
      if (t >= 1) this.boltFlights.delete(id);
    }
    const boltSpecial = weaponById("crossbow_reclaimer").special;
    const boltPickupRadius = boltSpecial?.kind === "bolt" ? boltSpecial.pickupRadius : 2;
    for (const [id, bolt] of this.boltPickups) {
      if (Date.now() >= bolt.expiresAt) { this.removeBoltPickup(id); continue; }
      if (bolt.ownerId !== this.selfId || !this.alive || !this.pointerLocked && !(this.touchMode||this.controllerActive) && !this.controllerActive) continue;
      if (Math.hypot(this.pos.x - bolt.pos[0], this.pos.z - bolt.pos[2]) > boltPickupRadius) continue;
      if (this.getCurrentAttachments().magazine==="mag_bolt_quiver" &&
          usesBoltCharges(this.weaponId)) continue;
      if (this.opts.online) {
        if (now >= bolt.retryAt) {
          bolt.retryAt = now + 600;
          this.socket?.emit("message", { t: "recoverBolt", boltId: id });
        }
      } else {
        this.removeBoltPickup(id);
        this.recoverBolt();
      }
    }
  }

  private recoverBolt() {
    const special = weaponById("crossbow_reclaimer").special;
    if (special?.kind !== "bolt") return;
    // Heavy ammo belongs to the CROSSBOW SLOT, not the currently held gun.
    // Pickups while holding a sidearm must still replenish collected arrows.
    const heavyPrimary=this.primaryWeaponId==="crossbow_reclaimer" &&
      this.opts.loadout.attachments?.magazine==="mag_bolt_heavy";
    const heavySecondary=this.secondaryWeaponId==="crossbow_reclaimer" &&
      this.opts.loadout.secondaryAttachments?.magazine==="mag_bolt_heavy";
    if(heavyPrimary||heavySecondary){
      if(heavyPrimary){
        this.primaryAmmoInMag=Math.min(this.primaryEff.magSize,this.primaryAmmoInMag+1);
        if(this.currentSlot==="primary")this.ammoInMag=this.primaryAmmoInMag;
      }else{
        this.secondaryAmmoInMag=Math.min(this.secondaryEff.magSize,this.secondaryAmmoInMag+1);
        if(this.currentSlot==="secondary")this.ammoInMag=this.secondaryAmmoInMag;
      }
      this.sound.play("reload",{volume:.28});
      return;
    }
    if (usesBoltCharges(this.weaponId) && this.reloading) {
      // Keep the HUD/animation timeline aligned with an accelerated nock.
      const newEnd = Math.min(this.reloadEndsAt,
        performance.now() + crossbowReloadCycleMs(this.eff.reloadTime, special.quickReloadSeconds, true));
      this.reloadEndsAt = newEnd;
      this.reloadDurationMs = Math.max(1, newEnd - this.reloadStartedAt);
    } else {
      this.boltCharges = Math.min(3, this.boltCharges + 1);
    }
    this.sound.play("reload", { volume: 0.28 });
  }

  private dropOfflineFrontierLoadout(victim:Combatant):void {
    if(this.opts.mode!=="frontier"||this.opts.online||!victim.isBot||!victim.ai)return;
    const ai=victim.ai;
    const primaryId=ai.primaryWeaponId??victim.weaponId;
    const secondaryId=ai.secondaryWeaponId??(primaryId==="pistol_side"?"pistol_bastion":"pistol_side");
    const toWire=(a?:BotAttachmentMap)=>({sight:a?.sight??null,barrel:a?.barrel??null,grip:a?.grip??null,magazine:a?.magazine??null});
    const loadout:LoadoutWire=cloneFrontierLoadout({
      frontierPresetId:ai.frontierPresetId,emptyPrimary:ai.frontierPresetId==="gunslinger",
      weaponId:primaryId,secondaryWeaponId:secondaryId,meleeWeaponId:"knife_tactical",
      weaponSkinId:victim.weaponSkinId||"default",secondaryWeaponSkinId:"default",meleeWeaponSkinId:"default",
      playerSkinId:victim.playerSkinId||"default",attachments:toWire(ai.primaryAttachments??ai.attachments),
      secondaryAttachments:toWire(ai.secondaryAttachments??emptyBotAttachments()),
      nameplateId:victim.nameplateId??"standard",primaryCharmId:victim.charmId??"none",
      secondaryCharmId:"none",meleeCharmId:"none",
    });
    const dropped=frontierDropWeapon(loadout,victim.weaponId);
    this.addDroppedWeapon("offline_loadout_"+victim.id+"_"+Date.now(),dropped.weaponId,[...victim.pos] as Vec3,loadout,Date.now()+45000);
  }

  private dropOfflineFrontierPlayerLoadout():void {
    if(this.opts.mode!=="frontier"||this.opts.online)return;
    const copy=cloneFrontierLoadout(this.opts.loadout);
    const dropped=frontierDropWeapon(copy,this.weaponId);
    this.addDroppedWeapon("offline_loadout_"+this.selfId+"_"+Date.now(),dropped.weaponId,[this.pos.x,this.pos.y,this.pos.z],copy,Date.now()+45000);
  }

  private tryPickupNearbyWeapon():boolean {
    if(this.opts.mode!=="frontier"||!this.alive)return false;
    if(this.opts.online&&!this.socket?.connected)return false;
    let closest:string|undefined,best=2.25;
    for(const [id,mesh] of this.droppedWeaponMeshes){
      if((mesh.userData.expiresAt??Infinity)<=Date.now()){this.removeDroppedWeapon(id);continue;}
      const distance=Math.hypot(this.pos.x-mesh.position.x,this.pos.z-mesh.position.z);
      if(distance<best){best=distance;closest=id;}
    }
    if(!closest)return false;
    if(this.opts.online){
      this.socket!.emit("message",{t:"pickupWeapon",dropId:closest} as C2S);
      return true;
    }
    const drop=this.droppedWeaponMeshes.get(closest);
    const droppedLoadout=drop?.userData.loadout as LoadoutWire|undefined;
    if(!droppedLoadout)return false;
    const loadout=cloneFrontierLoadout(droppedLoadout);
    this.pendingLoadout=loadout;
    this.equipQueuedLoadout();
    const primaryMag=loadout.emptyPrimary?0:this.primaryEff.magSize;
    this.frontierAmmoRemaining=primaryMag+this.secondaryEff.magSize+
      frontierReserveAmmo(Math.max(primaryMag,this.secondaryEff.magSize)*3);
    this.removeDroppedWeapon(closest);
    this.sound.play("swap",{volume:.65});
    return true;
  }

  private addDroppedWeapon(id:string,weaponId:string,position:Vec3,loadout?:LoadoutWire,expiresAt?:number){
    if(this.droppedWeaponMeshes.has(id))return;
    const group=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(.82,.12,.16),
      new THREE.MeshStandardMaterial({color:0x64748b,metalness:.72,roughness:.3,emissive:0x172554,emissiveIntensity:.28}));
    body.position.y=.18;group.add(body);
    const stock=new THREE.Mesh(new THREE.BoxGeometry(.25,.1,.13),
      new THREE.MeshStandardMaterial({color:0x334155,roughness:.75}));
    stock.position.set(-.48,.16,0);group.add(stock);
    const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.42,7),
      new THREE.MeshStandardMaterial({color:0x94a3b8,metalness:.8,roughness:.25}));
    barrel.rotation.z=Math.PI/2;barrel.position.set(.55,.19,0);group.add(barrel);
    const glow=new THREE.Mesh(new THREE.TorusGeometry(.22,.018,5,20),
      new THREE.MeshBasicMaterial({color:0x38bdf8,transparent:true,opacity:.75}));
    glow.rotation.x=Math.PI/2;glow.position.y=.08;group.add(glow);
    group.position.set(position[0],Math.max(.12,position[1]),position[2]);
    group.userData.weaponId=weaponId;
    if(loadout)group.userData.loadout=loadout;
    if(expiresAt)group.userData.expiresAt=expiresAt;
    group.rotation.y=weaponId.length*.17;
    this.scene.add(group);this.droppedWeaponMeshes.set(id,group);
  }

  private removeDroppedWeapon(id:string){
    const mesh=this.droppedWeaponMeshes.get(id);if(!mesh)return;
    this.scene.remove(mesh);
    mesh.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose());}});
    this.droppedWeaponMeshes.delete(id);
  }

  private spawnBoltPickup(id: string, ownerId: string, position: Vec3, expiresAt: number) {
    if (this.boltPickups.has(id)) return;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.75, 6),
      new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 0.5 }),
    );
    const startPos = ownerId === this.selfId
      ? new THREE.Vector3(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z)
      : (() => { const c = this.combatants.get(ownerId); return c
          ? new THREE.Vector3(c.pos[0], c.pos[1] + EYE_HEIGHT, c.pos[2])
          : new THREE.Vector3(position[0], Math.max(0.4, position[1]), position[2]); })();
    const endPos = new THREE.Vector3(position[0], Math.max(0.4, position[1]), position[2]);
    mesh.position.copy(startPos);
    mesh.rotation.z = Math.PI / 2.8;
    this.scene.add(mesh);
    this.boltPickups.set(id, { mesh, ownerId, pos: position, expiresAt, retryAt: 0 });
    const travelTime = Math.max(100, Math.min(900, startPos.distanceTo(endPos) / 75 * 1000));
    this.boltFlights.set(id, { start: startPos, end: endPos, born: performance.now(), duration: travelTime });
  }

  private removeBoltPickup(id: string) {
    const b = this.boltPickups.get(id);
    if (!b) return;
    this.scene.remove(b.mesh);
    b.mesh.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(m => m.dispose()); } });
    this.boltPickups.delete(id);
    this.boltFlights.delete(id);
  }

  private boltLanding(origin: Vec3, dir: Vec3): Vec3 {
    let t = this.eff.range;
    for (const cover of this.map.cover) {
      const hit = rayBox(origin, dir, cover.pos, cover.size);
      if (hit !== null && hit >= 0 && hit < t) t = hit;
    }
    for (const c of this.combatants.values()) {
      if (!c.alive || ((this.opts.mode === "tdm" || this.opts.mode === "killconfirmed" || this.opts.mode === "ctf") && c.team === this.opts.team)) continue;
      const hit = rayCombatantHit(origin, dir, c.pos);
      if (hit && hit.t < t) t = hit.t;
    }
    const x = origin[0] + dir[0] * t, z = origin[2] + dir[2] * t;
    // Embedded bolts fall to ground level so they can actually be reclaimed.
    return [x, 0.4, z];
  }

  /** Smart bullets arc around the muzzle; electricity renders as flickering bolts. */
  /** A moving short-range cone of orange filaments, not a ground hazard. */
  private spawnFlameSpray(origin:Vec3,dir:Vec3){
    // Flare originates at the WEAPON muzzle, not a hitscan projectile leaving
    // the camera. Overlapping translucent tongues form a continuous fire cone.
    const forward=new THREE.Vector3(...dir).normalize();
    // The true animated muzzle for our own weapon; remote players start just
    // ahead of their networked eye instead of incorrectly using our gun.
    const ownShot=this.weaponId==="wonder_hellfire" &&
      this.camera.position.distanceTo(new THREE.Vector3(...origin))<.2;
    this.camera.updateMatrixWorld(true);
    const start=ownShot
      ? this.muzzleFlash.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(...origin).addScaledVector(forward,.48);
    for(let i=0;i<5;i++){
      // Visible flame fan follows the same broad forward arc as damage.
      const angle=(-.95+i*.475)+(Math.random()-.5)*.20;
      const spread=new THREE.Vector3(forward.x,forward.y*.45,forward.z).applyAxisAngle(new THREE.Vector3(0,1,0),angle).normalize();
      const length=1.15+Math.random()*1.25;
      const advance=i*.40;
      const centre=start.clone().addScaledVector(spread,advance+length*.5);
      centre.x+=(Math.random()-.5)*.07;centre.y+=(Math.random()-.5)*.07;
      const mesh=new THREE.Mesh(new THREE.ConeGeometry(.14+advance*.19,length,9,1),
        new THREE.MeshBasicMaterial({color:i===0?0xfff0a3:i===1?0xff981f:0xf03b13,
          transparent:true,opacity:i===0?.65:.46,depthWrite:false,
          side:THREE.DoubleSide}));
      // Three.js cones widen toward -Y. Point -Y toward the enemy so the
      // flames expand AWAY from the player, with the narrow end at the muzzle.
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),spread.clone().negate());
      mesh.position.copy(centre);this.scene.add(mesh);
      this.flamePlumes.push({mesh,born:performance.now(),life:165+i*33});
    }
  }
  private spawnWonderBeam(from:Vec3,to:Vec3,kind:Extract<S2C,{t:"wonderBeam"}>["kind"]){
    const start=new THREE.Vector3(...from),end=new THREE.Vector3(...to);
    const mid=start.clone().lerp(end,.5);
    if(kind==="seismic"){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.075,8,60),
        new THREE.MeshBasicMaterial({color:0xffc17e,transparent:true,opacity:.86,depthWrite:false}));
      ring.rotation.x=-Math.PI/2;ring.position.set(start.x,start.y+.10,start.z);
      ring.scale.setScalar(.2);this.scene.add(ring);
      this.radialShockwaves.push({mesh:ring,born:performance.now(),life:540,radius:8});
      return;
    }
    if(kind==="ripper"){
      // A visibly spinning and travelling sawblade for every ricochet leg.
      const dir=end.clone().sub(start),dist=dir.length();
      if(dist<.1)return;
      const group=new THREE.Group();group.name="ripper_flying_blade";
      const steel=new THREE.MeshBasicMaterial({color:0xc6cdd0,side:THREE.DoubleSide});
      const glow=new THREE.MeshBasicMaterial({color:0xff822e,side:THREE.DoubleSide});
      const core=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,.065,20),steel);
      core.name="ripper_blade_core";group.add(core);
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.095,.095,.075,12),glow);group.add(hub);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        const tooth=new THREE.Mesh(new THREE.BoxGeometry(.15,.05,.11),i%2?steel:glow);
        tooth.position.set(Math.cos(a)*.31,0,Math.sin(a)*.31);tooth.rotation.y=-a;
        group.add(tooth);
      }
      // Keep flying disc in the horizontal XZ plane, spinning about Y.
      group.position.copy(start);this.scene.add(group);
      // Follow a preceding segment's endpoint before playing this ricochet.
      // Server sends segments in one tick; they must appear as a SINGLE saw
      // travelling and rebounding, not multiple simultaneous blades.
      const now=performance.now();
      const prior=[...this.ripperFlights].reverse().find(f=>
        f.end.distanceTo(start)<.4&&now-f.born<3000);
      const begin=prior?prior.born+prior.life:now;
      group.visible=begin<=now;
      this.ripperFlights.push({group,start,end,born:begin,life:Math.max(180,dist/42*1000)});
      return;
    }
    if(kind==="storm"){
      mid.x+=.24;mid.y+=.18;
      // ONE thick, jagged electrical tube instead of three fine lines.
      const points=new THREE.QuadraticBezierCurve3(start,mid,end).getPoints(19);
      for(let i=1;i<points.length-1;i++){
        points[i].x+=Math.sin(i*13.5)*.16;
        points[i].y+=Math.cos(i*9.4)*.12;
      }
      const mesh=new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),28,.042,5,false),
        new THREE.MeshBasicMaterial({color:combatIdentity("wonder_stormweaver").color,transparent:true,
          opacity:.97,depthWrite:false}));
      this.scene.add(mesh);
      this.stormArcMeshes.push({mesh,born:performance.now(),life:440});
      return;
    }
    mid.y+=Math.min(2.5,start.distanceTo(end)*.055);
    const points=new THREE.QuadraticBezierCurve3(start,mid,end).getPoints(24);
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({color:combatIdentity(kind==="cryo"?"wonder_whiteout":"wonder_deadlock").color,transparent:true,opacity:.94}));
    this.scene.add(line);this.tracers.push({line,born:performance.now(),life:340});
  }
  /** Offline paths mirror server pellet hits, mine triggers and chain falloff. */
  private stormVictims(ownerId:string,ownerTeam:string):StormVictim[]{
    const candidates:StormVictim[]=[...this.combatants.values()].map(c=>({
      id:c.id,pos:c.pos,alive:c.alive,team:c.team,
      protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>Date.now(),
    }));
    if(ownerId!==this.selfId&&this.alive)candidates.push({
      id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],alive:true,
      team:this.opts.team as string,protected:this.selfSpawnProtectedUntil>Date.now(),
    });
    return candidates.filter(c=>stormEnemy(c,ownerId,ownerTeam,
      isFreeForAllMode(this.opts.mode)));
  }
  private chainStormOffline(first:Combatant,baseDamage:number,jumps:number,counts?:Map<string,number>,ownerId=this.selfId,ownerTeam=this.opts.team as string){
    const visited=new Set([first.id]);
    let from:Vec3=[first.pos[0],first.pos[1]+1.05,first.pos[2]];
    for(let jump=1;jump<=jumps;jump++){
      const next=nextStormChainTarget(from,this.stormVictims(ownerId,ownerTeam),
        visited,ownerId,ownerTeam,
        isFreeForAllMode(this.opts.mode),
        STORM_MINE_CHAIN_RADIUS,(a,b)=>this.hasLineOfSight(a,b));
      if(!next)break;
      visited.add(next.id);
      const to=stormTargetPoint(next);
      this.spawnWonderBeam(from,to,"storm");
      const victim=this.combatants.get(next.id);
      const owner=this.combatants.get(ownerId);
      const count=counts?.get(next.id)??0;
      if(count<2){
        const damage=baseDamage*Math.pow(STORM_CHAIN_DECAY,jump);
        if(next.id===this.selfId&&owner)
          this.takeDamage(damage,owner.name,owner.team,false,"wonder_stormweaver",owner.pos,owner.id);
        else if(victim?.alive){
          if(owner)this.damageFromOfflineBotTactical(owner,victim,damage,"frag",false,"wonder_stormweaver");
          else this.applyDamageLocal(victim,damage,false,"wonder_stormweaver");
        }
        counts?.set(next.id,count+1);
      }
      from=to;
    }
  }
  private addStormMine(id:string,pos:Vec3,expiresAt:number,offline:boolean,
    ownerId:string,ownerTeam:string){
    const existing=this.stormMines.get(id);
    if(existing){
      if(ownerId){existing.ownerId=ownerId;existing.ownerTeam=ownerTeam;}
      return;
    }
    const group=new THREE.Group();
    const bright=new THREE.MeshBasicMaterial({color:0x81f7ff,depthWrite:false});
    const dim=new THREE.MeshBasicMaterial({color:0x2779ff,transparent:true,opacity:.75,depthWrite:false});
    const core=new THREE.Mesh(new THREE.OctahedronGeometry(.20,0),bright);
    core.position.y=.13;group.add(core);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.37,.048,7,24),dim);
    ring.rotation.x=-Math.PI/2;group.add(ring);
    const cross=new THREE.Mesh(new THREE.TorusGeometry(.23,.029,6,18),bright);
    cross.rotation.y=Math.PI/2;cross.position.y=.14;group.add(cross);
    group.position.set(...pos);
    this.scene.add(group);
    this.stormMines.set(id,{mesh:group,pos,expiresAt,armedAt:Date.now()+STORM_MINE_ARM_MS*(ownerId===this.selfId?wonderModuleEffects("wonder_stormweaver",this.wonderModuleId).armMul:1),
      offline,ownerId,ownerTeam});
  }
  private removeStormMine(id:string){
    const mine=this.stormMines.get(id);if(!mine)return;
    this.scene.remove(mine.mesh);
    mine.mesh.traverse(obj=>{if(obj instanceof THREE.Mesh){
      obj.geometry.dispose();
      for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])mat.dispose();
    }});
    this.stormMines.delete(id);
  }
  private spawnStormMineBurst(pos:Vec3){
    const a:Vec3=[pos[0],pos[1]+.15,pos[2]],b:Vec3=[pos[0],pos[1]+1.3,pos[2]];
    this.spawnWonderBeam(a,b,"storm");
  }
  private updateStormMines(now:number){
    for(const [id,mine] of this.stormMines){
      if(now>=mine.expiresAt){this.removeStormMine(id);continue;}
      mine.mesh.rotation.y+=.035;
      mine.mesh.scale.setScalar(.92+Math.sin(now*.007+mine.pos[0])*.12);
      if(!mine.offline||this.opts.online||this.matchEnded||now<mine.armedAt)continue;
      const target=this.stormVictims(mine.ownerId,mine.ownerTeam).find(c=>
        (this.stormMineCooldown.get(mine.ownerId+":"+c.id)??0)<=now&&
        stormMineInReach(mine.pos,c.pos)&&
        this.hasLineOfSight(mine.pos,stormTargetPoint(c)));
      if(!target)continue;
      this.removeStormMine(id);
      this.stormMineCooldown.set(mine.ownerId+":"+target.id,now+STORM_MINE_TARGET_COOLDOWN_MS);
      this.spawnStormMineBurst(mine.pos);
      this.spawnWonderBeam(mine.pos,stormTargetPoint(target),"storm");
      const victim=this.combatants.get(target.id);
      const owner=this.combatants.get(mine.ownerId);
      if(target.id===this.selfId&&owner)
        this.takeDamage(STORM_MINE_DAMAGE,owner.name,owner.team,false,"wonder_stormweaver",owner.pos,owner.id);
      else if(victim?.alive){
        if(owner)this.damageFromOfflineBotTactical(owner,victim,STORM_MINE_DAMAGE,"frag",false,"wonder_stormweaver");
        else this.applyDamageLocal(victim,STORM_MINE_DAMAGE,false,"wonder_stormweaver");
        this.chainStormOffline(victim,STORM_MINE_DAMAGE,STORM_MINE_JUMPS,undefined,mine.ownerId,mine.ownerTeam);
      }
    }
  }
  private removeWonderField(id:string){
    const field=this.wonderFields.get(id);if(!field)return;
    this.scene.remove(field.mesh);field.mesh.geometry.dispose();
    const mat=field.mesh.material;if(Array.isArray(mat))mat.forEach(m=>m.dispose());else mat.dispose();
    this.wonderFields.delete(id);
  }
  private addWonderField(id:string,ownerId:string,ownerTeam:string,weaponId:string,kind:"flame"|"sludge",pos:Vec3,radius:number,expiresAt:number,offline:boolean){
    if(this.wonderFields.has(id))return;
    const mesh=new THREE.Mesh(new THREE.CircleGeometry(radius,40),new THREE.MeshBasicMaterial({color:combatIdentity(weaponId).color,transparent:true,opacity:kind==="flame"?.34:.28,depthWrite:false,side:THREE.DoubleSide}));
    mesh.rotation.x=-Math.PI/2;mesh.position.set(pos[0],pos[1]+.05,pos[2]);
    this.scene.add(mesh);
    this.wonderFields.set(id,{mesh,offline,ownerId,ownerTeam,weaponId,kind,pos,radius,expiresAt,tickAt:Date.now()+500});
  }
  private spawnArcBeam(from: Vec3, to: Vec3) {
    // A short, jagged electrical bolt makes each chain jump unmistakable.
    // Build the offsets deterministically so local and server FX look consistent.
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length < 0.001) return;
    const axis = direction.normalize();
    const reference = Math.abs(axis.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3().crossVectors(axis, reference).normalize();
    const vertical = new THREE.Vector3().crossVectors(axis, side).normalize();
    const points: THREE.Vector3[] = [start];
    const segments = Math.max(5, Math.min(10, Math.ceil(length / 1.5)));
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const envelope = Math.sin(Math.PI * t);
      const sign = i % 2 === 0 ? 1 : -1;
      const offset = 0.16 * envelope * sign;
      points.push(start.clone().lerp(end, t)
        .addScaledVector(side, offset)
        .addScaledVector(vertical, offset * (i % 3 === 0 ? -0.7 : 0.45)));
    }
    points.push(end);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.98 }),
    );
    this.scene.add(line);
    this.tracers.push({ line, born: performance.now(), life: 230 });
  }

  private chainArcOffline(first: Combatant, originWeaponId: string) {
    const special = weaponById(originWeaponId).special;
    if (special?.kind !== "arc") return;
    let from: ArcCandidate = { id: first.id, pos: first.pos, alive: true, team: first.team };
    const visited = new Set([first.id]);
    const candidates: ArcCandidate[] = [...this.combatants.values()]
      .filter(c => isFreeForAllMode(this.opts.mode) || c.team !== this.opts.team)
      .map(c => ({ id: c.id, pos: c.pos, alive: c.alive, team: c.team, protected: !!c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now() }));
    for (let jump = 1; jump <= special.jumps; jump++) {
      const next = nextArcTarget(from, candidates, visited, special.radius, true, (a, b) => {
        const o: Vec3 = [a.pos[0], a.pos[1] + 1.1, a.pos[2]];
        const d: Vec3 = [b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]];
        const len = Math.hypot(...d) || 1;
        return !this.map.cover.some(box => { const t = rayBox(o, [d[0] / len, d[1] / len, d[2] / len], box.pos, box.size); return t !== null && t >= 0 && t < len; });
      });
      if (!next) break;
      visited.add(next.id);
      this.spawnArcBeam([from.pos[0], from.pos[1] + 1.1, from.pos[2]], [next.pos[0], next.pos[1] + 1.1, next.pos[2]]);
      const victim = this.combatants.get(next.id);
      if (victim?.alive) this.applyDamageLocal(victim, this.eff.damage * Math.pow(special.decay, jump), false, originWeaponId);
      from = next;
    }
  }


  /** Full local/offline equivalents of the server's four novel actions. */
  private fireNovelWonderOffline(w:WeaponDef,origin:Vec3,dir:Vec3){
    const kind=w.wonder?.kind;
    const enemies=()=>[...this.combatants.values()].filter(c=>c.id!==this.selfId&&c.alive&&
      (isFreeForAllMode(this.opts.mode)||c.team!==this.opts.team));
    if(kind==="seismic"){
      const feet:Vec3=[this.pos.x,this.pos.y,this.pos.z],radius=w.wonder?.radius??8;
      this.spawnWonderBeam([feet[0],feet[1]+.12,feet[2]],[feet[0],feet[1]+.12,feet[2]],"seismic");
      this.sound.play("melee_hit",{volume:.95});
      for(const target of enemies()){
        if(!seismicPulseHit(feet,target.pos,radius))continue;
        if(!this.hasLineOfSight([feet[0],feet[1]+1,feet[2]],[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
        this.applyDamageLocal(target,this.eff.damage,false,w.id);
        if(!target.alive)continue;
        const next=seismicPushPosition(feet,target.pos,4.5*wonderModuleEffects(w.id,this.wonderModuleId).knockbackMul);
        if(!this.botMoveBlocked(target.pos,next,next[1])){target.pos=next;this.actorIndex?.update(target);}
      }
      this.damageDeployCoverBlast([feet[0],feet[1]+.5,feet[2]],radius,this.eff.damage);
      return;
    }
    if(kind==="cryo"){
      const mod=wonderModuleEffects(w.id,this.wonderModuleId),cosine=Math.cos(.20*mod.radiusMul);
      const end:Vec3=[origin[0]+dir[0]*this.eff.range,origin[1]+dir[1]*this.eff.range,origin[2]+dir[2]*this.eff.range];
      this.spawnWonderBeam(origin,end,"cryo");
      for(const target of enemies()){
        const point:Vec3=[target.pos[0],target.pos[1]+1,target.pos[2]];
        if(!wonderConeHit(origin,dir,point,this.eff.range,cosine)||!this.hasLineOfSight(origin,point))continue;
        this.applyDamageLocal(target,this.eff.damage,false,w.id);
        if(target.alive){
          this.botCryoSlowUntil.set(target.id,performance.now()+CRYO_SLOW_MS*mod.durationMul);
          this.frozenUntil.set(target.id,performance.now()+CRYO_SLOW_MS*mod.durationMul);
        }
      }
      return;
    }
    if(kind==="ricochet"){
      const mod=wonderModuleEffects(w.id,this.wonderModuleId);
      const visited=new Set<string>();
      for(const segment of ripperSegments(origin,dir,this.map.cover,this.eff.range,mod.targets||4)){
        const vector:Vec3=[segment.to[0]-segment.from[0],segment.to[1]-segment.from[1],segment.to[2]-segment.from[2]];
        const distance=Math.hypot(...vector);
        if(distance<.05)continue;
        const unit:Vec3=[vector[0]/distance,vector[1]/distance,vector[2]/distance];
        this.spawnWonderBeam(segment.from,segment.to,"ripper");
        for(const target of enemies()){
          if(visited.has(target.id))continue;
          const hit=rayCombatantHit(segment.from,unit,target.pos);
          if(hit&&hit.t<=distance){visited.add(target.id);this.applyDamageLocal(target,this.eff.damage*segment.damageScale,hit.head,w.id);}
        }
      }
      return;
    }
    if(kind==="smart"){
      // All valid acquired targets are struck by the same smart volley, not
      // only the first marker. A single charge is still consumed per volley.
      const tagged=[...this.smartTags].filter(([,expires])=>expires>performance.now())
        .map(([id])=>this.combatants.get(id))
        .filter((c):c is Combatant=>!!c&&c.alive&&
          (!c.spawnProtectedUntil||c.spawnProtectedUntil<=Date.now())&&
          Math.hypot(c.pos[0]-origin[0],c.pos[2]-origin[2])<=this.eff.range&&
          this.hasLineOfSight(origin,[c.pos[0],c.pos[1]+1.05,c.pos[2]]))
        .slice(0,SMART_MAX_TAGS);
      if(tagged.length){
        for(const victim of tagged){
          const to:Vec3=[victim.pos[0],victim.pos[1]+1.05,victim.pos[2]];
          this.spawnWonderBeam(origin,to,"smart");
          const path=this.normalize([to[0]-origin[0],to[1]-origin[1],to[2]-origin[2]]);
          if(rayRiotShield(origin,path,victim)!==null)victim.riotShieldHp=damageRiotShield(victim.riotShieldHp??RIOT_SHIELD_HP,this.eff.damage);
          else this.applyDamageLocal(victim,this.eff.damage,false,w.id);
        }
      }else{
        this.localFireRay(origin,dir,w.stats.headshotMult);
        this.spawnTracer(origin,dir,this.getCurrentSkinId());
      }
      return;
    }
    if(kind==="flame"){
      for(const c of enemies()){
        const target:Vec3=[c.pos[0],c.pos[1]+1,c.pos[2]];
        if(inFlameCone(origin,dir,target,HELLFIRE_RANGE)&&this.hasLineOfSight(origin,target)){
          this.applyDamageLocal(c,this.eff.damage,false,w.id);
          if(c.alive)this.localBurning.set(c.id,performance.now()+1100);
        }
      }
      return; // Burning spray never paints persistent damaging floors.
    }
    if(kind==="sludge"){
      const impact=this.boltLanding(origin,dir);
      const point:Vec3=[impact[0],this.pos.y+.12,impact[2]];
      this.addWonderField("local_field_"+(++this.localWonderSequence),this.selfId,this.opts.team,w.id,"sludge",point,w.wonder!.radius,Date.now()+8500,true);
      for(const c of enemies()){
        if(Math.hypot(c.pos[0]-point[0],c.pos[2]-point[2])<=w.wonder!.radius&&
          this.hasLineOfSight([point[0],point[1]+.5,point[2]],[c.pos[0],c.pos[1]+1,c.pos[2]]))
          this.applyDamageLocal(c,this.eff.damage,false,w.id);
      }
      return;
    }
    if(kind==="storm"){
      const hits=new Map<string,number>(),chains=new Map<string,number>();
      for(const pelletDir of stormPelletDirections(dir)){
        const impact=traceStormPellet(origin,pelletDir,this.eff.range,this.coverForRay(origin,pelletDir,this.eff.range),
          this.stormVictims(this.selfId,this.opts.team));
        // Pellet travel is not chain lightning: arcs begin only on impact,
        // between struck targets (or between a triggered mine and its victim).
        if(impact.victim){
          const victim=this.combatants.get(impact.victim.id);
          if(!victim?.alive)continue;
          const amount=hits.get(victim.id)??0;
          if(amount<STORM_MAX_DIRECT_HITS_PER_TARGET){
            this.applyDamageLocal(victim,STORM_DIRECT_DAMAGE,false,w.id);
            hits.set(victim.id,amount+1);
          }
          this.chainStormOffline(victim,STORM_DIRECT_DAMAGE,Math.max(1,Math.floor(STORM_CHAIN_JUMPS*wonderModuleEffects("wonder_stormweaver",this.wonderModuleId).chainMul)),chains);
        }else{
          const place=stormMinePosition(impact.point,this.map.cover);
          const owned=[...this.stormMines].filter(([,m])=>m.offline&&m.ownerId===this.selfId);
          if(owned.length>=STORM_MAX_MINES_PER_OWNER)this.removeStormMine(owned[0][0]);
          const id="offline_storm_"+(++this.localWonderSequence);
          this.addStormMine(id,place,Date.now()+STORM_MINE_LIFETIME_MS,true,this.selfId,this.opts.team);
        }
      }
      return;
    }
  }

  /** One model per drop, reused across snapshots and room broadcasts. */
  private addMechDrop(id:string,ownerId:string,pos:Vec3,landAt:number,expiresAt:number,moduleId:string,landed:boolean,enteredBy?:string){
    const previous=this.mechDrops.get(id);
    if(previous){previous.landed=landed;previous.expiresAt=expiresAt;previous.enteredBy=enteredBy;return;}
    const mech=wonderMechModel(),aircraft=wonderAircraftModel();
    mech.group.position.set(...pos);aircraft.group.position.set(pos[0]-28,pos[1]+31,pos[2]+15);
    this.scene.add(mech.group);this.scene.add(aircraft.group);
    this.mechDrops.set(id,{ownerId,pos,landAt,expiresAt,moduleId,landed,enteredBy,mech,aircraft});
  }
  private removeMechDrop(id:string){
    const d=this.mechDrops.get(id);if(!d)return;
    d.mech.dispose();d.aircraft.dispose();this.mechDrops.delete(id);
  }
  private addPhantom(id:string,ownerId:string,pos:Vec3,yaw:number,createdAt:number,expiresAt:number,count:number){
    const existing=this.phantomDecoys.get(id);
    if(existing){existing.pos=pos;existing.expiresAt=expiresAt;return;}
    const visual=wonderHologramModel();
    visual.group.position.set(pos[0],pos[1]+.04,pos[2]);
    visual.group.rotation.y=yaw+Math.PI; // Model muzzle faces -Z; game forward is +Z.
    this.scene.add(visual.group);
    this.phantomDecoys.set(id,{pos,spawnPos:[...pos],yaw,createdAt,expiresAt,count,visual});
  }
  private clearPhantom(id:string){const p=this.phantomDecoys.get(id);if(!p)return;p.visual.dispose();this.phantomDecoys.delete(id);}
  private addHarbinger(id:string,ownerId:string,ownerTeam:string,pos:Vec3,expiresAt:number,hp:number,moduleId:string,offline:boolean){
    const existing=this.harbingerDrones.get(id);
    if(existing){existing.pos=pos;existing.hp=hp;existing.expiresAt=expiresAt;return;}
    if(this.disposed||expiresAt<=Date.now())return;
    const visual=wonderDroneModel();visual.group.position.set(...pos);this.scene.add(visual.group);
    this.harbingerDrones.set(id,{ownerId,ownerTeam,pos,expiresAt,hp,moduleId,nextShotAt:Date.now()+750,nextScanAt:0,offline,visual});
  }
  private removeHarbinger(id:string){
    const d=this.harbingerDrones.get(id);if(!d)return;d.visual.dispose();this.harbingerDrones.delete(id);
  }
  private tickHarbingerWorld(now:number){
    const time=Date.now();
    for(const [id,d] of this.harbingerDrones){
      if(time>=d.expiresAt||d.hp<=0){this.removeHarbinger(id);continue;}
      d.visual.group.position.set(d.pos[0],d.pos[1]+Math.sin(now*.004)*.12,d.pos[2]);
      d.visual.group.rotation.y=now*.00052;
      // The four ducted propellers visibly spin even on remote (server-owned) drones.
      d.visual.group.traverse(node=>{if(node.name==="harbinger_rotor")node.rotation.y=now*.037;});
      if(!d.offline||this.matchEnded)continue;
      const tune=harbingerTuning(d.moduleId);
      const targets=harbingerTargets(d.pos,d.ownerId,d.ownerTeam,this.opts.mode,
        [...this.combatants.values()].map(c=>({id:c.id,pos:c.pos,team:c.team,alive:c.alive,
          protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>time})).concat(
          d.ownerId!==this.selfId&&this.alive?[{id:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z] as Vec3,
            team:this.opts.team as string,alive:true,protected:this.selfSpawnProtectedUntil>now}]:[]),
        tune.range,to=>this.hasLineOfSight(d.pos,[...to] as Vec3),d.priorityId);
      if(time>=d.nextScanAt){
        d.nextScanAt=time+HARBINGER_SCAN_INTERVAL_MS;
        if(d.ownerId===this.selfId)for(const t of targets.slice(0,3))this.smartTags.set(t.id,now+1800);
      }
      if(time<d.nextShotAt||!targets.length)continue;
      const target=targets[0],point:Vec3=[target.pos[0],target.pos[1]+1,target.pos[2]];
      const dir=this.normalize([point[0]-d.pos[0],point[1]-d.pos[1],point[2]-d.pos[2]]);
      d.nextShotAt=time+HARBINGER_INTERVAL_MS;
      this.spawnTracer(d.pos,dir,"default",0,Math.hypot(point[0]-d.pos[0],point[1]-d.pos[1],point[2]-d.pos[2]),undefined,"wonder_harbinger");
      this.playEnemyFireSound(d.pos,"wonder_harbinger",false);
      if(target.id===this.selfId)this.takeDamage(tune.damage,"Harbinger",d.ownerTeam,false,"wonder_harbinger",undefined,d.ownerId);
      else{
        const victim=this.combatants.get(target.id);
        if(!victim?.alive)continue;
        if(d.ownerId===this.selfId)this.applyDamageLocal(victim,tune.damage,false,"wonder_harbinger");
        else{
          const owner=this.combatants.get(d.ownerId);
          if(owner)this.botWonderDamage(owner,victim,tune.damage,"wonder_harbinger");
        }
      }
    }
    const own=[...this.harbingerDrones.values()].find(d=>d.ownerId===this.selfId&&d.expiresAt>time);
    if(!own||this.weaponId!=="wonder_harbinger"||!this.alive||!this.aiming||now-this.lastHarbingerAimAt<400)return;
    this.lastHarbingerAimAt=now;
    if(this.opts.online)this.socket?.emit("message",{t:"harbingerDesignate"} as C2S);
    else{
      const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z],dir=this.aimDir(0);
      const candidates=harbingerTargets(origin,this.selfId,this.opts.team as string,this.opts.mode,
        [...this.combatants.values()].map(c=>({id:c.id,pos:c.pos,team:c.team,alive:c.alive,
          protected:!!c.spawnProtectedUntil&&c.spawnProtectedUntil>time})),32,to=>this.hasLineOfSight(origin,[...to] as Vec3));
      const selected=candidates.find(c=>{
        const toward=this.normalize([c.pos[0]-origin[0],c.pos[1]+1-origin[1],c.pos[2]-origin[2]]);
        return toward[0]*dir[0]+toward[1]*dir[1]+toward[2]*dir[2]>.97;
      });
      if(selected)own.priorityId=selected.id;
    }
  }
  private showWonderBurst(pos:Vec3,id:string){
    const visual=createWonderKillVisual(id,pos);
    if(!visual)return;
    // High player counts can create many eliminations in one frame. Bound
    // active cosmetic effects and release GPU allocations for the oldest.
    if(this.wonderVisualFx.length>=12){
      const oldest=this.wonderVisualFx.shift();
      oldest?.dispose();
    }
    this.scene.add(visual.group);
    this.wonderVisualFx.push({...visual,born:performance.now()});
  }
  private placeChronoMarker(pos:Vec3){
    if(this.chronoMarker){this.chronoMarker.removeFromParent();this.chronoMarker.geometry.dispose();(this.chronoMarker.material as THREE.Material).dispose();}
    this.chronoMarker=new THREE.Mesh(new THREE.TorusGeometry(.58,.075,8,32),
      new THREE.MeshBasicMaterial({color:0x8fc5ff,transparent:true,opacity:.7}));
    this.chronoMarker.rotation.x=-Math.PI/2;
    this.chronoMarker.position.set(pos[0],pos[1]+.1,pos[2]);
    this.scene.add(this.chronoMarker);
  }
  private clearMechCockpit(){
    if(!this.mechCockpit)return;
    this.mechCockpit.removeFromParent();
    this.mechCockpit.traverse(o=>{if(o instanceof THREE.Mesh){
      o.geometry.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach(m=>m.dispose());
    }});
    this.mechCockpit=null;this.mechMuzzles=null;this.mechRotary=null;
  }
  private buildMechCockpit(){
    this.clearMechCockpit();
    const rig=new THREE.Group();rig.name="juggernaut_cockpit_weapons";
    const metal=new THREE.MeshBasicMaterial({color:0x344855});
    const black=new THREE.MeshBasicMaterial({color:0x131d24});
    const light=new THREE.MeshBasicMaterial({color:0x70bfd5});
    const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);rig.add(m);return m;
    };
    const barrel=(radius:number,length:number,x:number,y:number,z:number,mat:THREE.Material)=>{
      const m=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,12),mat);
      m.rotation.x=Math.PI/2;m.position.set(x,y,z);rig.add(m);return m;
    };
    // LEFT weapon: exposed rotating minigun barrel assembly.
    box(.29,.28,.66,-.49,-.36,-.62,metal);
    barrel(.16,.48,-.49,-.35,-1.03,black);
    const spin=new THREE.Group();spin.position.set(-.49,-.35,-1.05);
    for(let n=0;n<6;n++){
      const a=n*Math.PI/3;
      const m=new THREE.Mesh(new THREE.CylinderGeometry(.034,.034,.58,8),metal);
      m.rotation.x=Math.PI/2;m.position.set(Math.cos(a)*.105,Math.sin(a)*.105,-.17);spin.add(m);
    }
    rig.add(spin);this.mechRotary=spin;
    // RIGHT weapon: shotgun tubes or Swarm-3 triple-pod by module.
    const swarm=mechTuning(this.mechActive?.moduleId).secondary==="swarm";
    box(.32,.26,.50,.48,-.39,-.58,metal);
    if(swarm){
      for(let n=-1;n<=1;n++)barrel(.064,.49,.48+n*.09,-.38,-1,black);
      box(.33,.08,.24,.48,-.24,-.75,light);
    }else{
      barrel(.11,.74,.48,-.40,-.97,black);
      barrel(.07,.74,.48,-.29,-.97,metal);
      barrel(.16,.16,.48,-.50,-.44,black);
    }
    const flash=(x:number,y:number,z:number)=>{
      const m=new THREE.Mesh(new THREE.SphereGeometry(.15,8,6),
        new THREE.MeshBasicMaterial({color:0xffd283,transparent:true,opacity:.9,depthWrite:false}));
      m.position.set(x,y,z);m.visible=false;rig.add(m);return m;
    };
    this.mechMuzzles={minigun:flash(-.49,-.35,-1.49),secondary:flash(.48,-.37,-1.34)};
    this.camera.add(rig);this.mechCockpit=rig;
  }
  /** Cosmetic suit rupture: no damage, splash simulation or combat packets. */
  private showMechExitFx(pos: THREE.Vector3) {
    const listener=this.camera.position;
    this.explosionEffects?.spawn(pos,"ordinary",1.55,performance.now(),listener);
    const distance=pos.distanceTo(listener);
    if(distance<55)this.sound.play("mech_eject",{volume:.45*Math.max(.12,1-distance/55),throttleMs:100});
  }
  /** Voluntary ejection leaves normal health/ammo intact and consumes the suit. */
  public exitMech(){
    if(!this.mechActive||!this.alive)return;
    if(this.opts.online){
      this.socket?.emit("message",{t:"exitMech"} as C2S);
      return; // await the authoritative mechDestroyed broadcast
    }
    const id=this.mechActive.id;
    this.mechActive=null;
    this.mechRightDown=false;this.mechRightPressed=false;this.mouseDown=false;
    this.showMechExitFx(new THREE.Vector3(this.pos.x,this.pos.y+1,this.pos.z));
    this.clearMechCockpit();this.removeMechDrop(id);
  }
  private enterNearbyMech(){
    if(!this.alive||this.mechActive||this.opts.mode==="gungame")return;
    const nearby=[...this.mechDrops.entries()].find(([,d])=>d.landed&&!d.enteredBy&&d.expiresAt>Date.now()&&
      Math.hypot(this.pos.x-d.pos[0],this.pos.z-d.pos[2])<=3.2&&Math.abs(this.pos.y-d.pos[1])<2);
    if(!nearby)return;
    const [id,d]=nearby;
    if(this.opts.mode==="ctf"&&(this.ctfFlags.red.carrierId===this.selfId||this.ctfFlags.blue.carrierId===this.selfId))return;
    if(this.opts.online)this.socket?.emit("message",{t:"enterMech",dropId:id} as C2S);
    else{
      const t=mechTuning(d.moduleId);
      d.enteredBy=this.selfId;d.expiresAt=Date.now()+JUGGERNAUT_ACTIVE_MS*wonderModuleEffects("wonder_juggernaut",d.moduleId).durationMul;
      this.mechActive={id,moduleId:d.moduleId,armor:t.armor,minigunAmmo:t.minigunAmmo,
        secondaryAmmo:t.secondaryAmmo,enteredAt:performance.now(),expiresAt:Date.now()+JUGGERNAUT_ACTIVE_MS*wonderModuleEffects("wonder_juggernaut",d.moduleId).durationMul};
      this.pos.set(...d.pos);this.aiming=false;this.manualAiming=false;this.sprinting=false;
      this.sound.play("swap",{volume:.7});
    }
  }
  private updateWonderWorld(now:number){
    const time=Date.now();
    this.tickHarbingerWorld(now);
    for(const [id,drop] of this.mechDrops){
      if(time>=drop.expiresAt){this.removeMechDrop(id);continue;}
      if(!drop.landed&&time>=drop.landAt){
        drop.landed=true;
        if(!this.opts.online){
          this.spawnExplosion(new THREE.Vector3(...drop.pos),undefined,3);
          for(const target of this.combatants.values()){
            if(!target.alive||!crushesAtLanding(target.pos,drop.pos))continue;
            target.spawnProtectedUntil=0;this.applyDamageLocal(target,target.health+500,false,"wonder_juggernaut");
          }
          if(this.alive&&crushesAtLanding([this.pos.x,this.pos.y,this.pos.z],drop.pos)){
            this.selfSpawnProtectedUntil=0;this.takeDamage(this.health+500,"Drop pod",this.opts.team,false,"wonder_juggernaut",undefined,drop.ownerId);
          }
        }
      }
      const progress=Math.max(0,Math.min(1,1-(drop.landAt-time)/JUGGERNAUT_DROP_MS));
      const remotePilot=drop.enteredBy&&drop.enteredBy!==this.selfId?this.combatants.get(drop.enteredBy):undefined;
      drop.mech.group.visible=!drop.enteredBy||!!remotePilot?.alive;
      drop.mech.group.position.set(remotePilot?.pos[0]??drop.pos[0],remotePilot?.pos[1]??(drop.pos[1]+(!drop.landed?20*(1-progress):0)),remotePilot?.pos[2]??drop.pos[2]);
      if(remotePilot){
        drop.mech.group.rotation.y=remotePilot.yaw;
        // Rotate the barrel cluster around the cannon's forward axis only.
        drop.mech.group.getObjectByName("juggernaut_world_rotor")?.rotateZ(.24);
      }
      drop.aircraft.group.visible=!drop.landed&&progress<.88;
      drop.aircraft.group.position.set(drop.pos[0]-30+progress*62,drop.pos[1]+28,drop.pos[2]+15);
      drop.aircraft.group.rotation.y=-.18;
    }
    for(const [id,decoy] of this.phantomDecoys){
      if(time>=decoy.expiresAt){this.clearPhantom(id);continue;}
      const age=time-decoy.createdAt;
      if(!this.opts.online){
        const next=phantomTravelPosition(decoy.spawnPos,decoy.yaw,age);
        if(!this.botMoveBlocked(decoy.pos,next,decoy.pos[1]))decoy.pos=next;
      }
      decoy.visual.group.position.set(decoy.pos[0],decoy.pos[1]+.04,decoy.pos[2]);
      const flash=decoy.visual.group.getObjectByName("phantom_muzzle_flash");
      if(flash)flash.visible=age>250&&(age%850)<115;
      if(age>250&&Math.floor(age/850)!==Math.floor((age-50)/850)){
        this.playEnemyFireSound(decoy.pos,"rifle_ar",false);
        if(!this.opts.online&&this.combatants.size)
          this.publishBotNoise({sourceId:this.selfId,pos:decoy.pos,at:now,kind:"gunshot",suppressed:false});
      }
    }
    for(let i=this.ripperFlights.length-1;i>=0;i--){
      const f=this.ripperFlights[i],t=(now-f.born)/f.life;
      if(t<0){f.group.visible=false;continue;}
      f.group.visible=true;
      if(t>=1){f.group.removeFromParent();f.group.traverse(o=>{if(o instanceof THREE.Mesh){
        o.geometry.dispose();(o.material as THREE.Material).dispose();}});
        this.ripperFlights.splice(i,1);continue;}
      f.group.position.lerpVectors(f.start,f.end,Math.max(0,t));
      f.group.rotateY(.35);
    }
    for(let i=this.radialShockwaves.length-1;i>=0;i--){
      const f=this.radialShockwaves[i],t=(now-f.born)/f.life;
      if(t>=1){f.mesh.removeFromParent();f.mesh.geometry.dispose();(f.mesh.material as THREE.Material).dispose();this.radialShockwaves.splice(i,1);continue;}
      f.mesh.scale.setScalar(.3+f.radius*t);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity=.8*(1-t);
    }
    if(this.mechActive&&!this.mechCockpit)this.buildMechCockpit();
    else if(!this.mechActive&&this.mechCockpit)this.clearMechCockpit();
    if(this.mechRotary&&this.mechActive)this.mechRotary.rotateZ(.28);
    if(this.mechMuzzles){
      this.mechMuzzles.minigun.visible=now<this.mechMuzzleUntil.minigun;
      this.mechMuzzles.secondary.visible=now<this.mechMuzzleUntil.secondary;
    }
    if(this.chronoAnchor&&time>=this.chronoAnchor.expiresAt){this.chronoAnchor=null;}
    if(!this.chronoAnchor&&this.chronoMarker){this.chronoMarker.removeFromParent();this.chronoMarker.geometry.dispose();(this.chronoMarker.material as THREE.Material).dispose();this.chronoMarker=null;}
    if(this.chronoMarker){this.chronoMarker.rotation.z=now*.001;this.chronoMarker.scale.setScalar(1+Math.sin(now*.006)*.08);}
    for(let i=this.wonderVisualFx.length-1;i>=0;i--){
      const visual=this.wonderVisualFx[i];
      const fraction=(now-visual.born)/visual.duration;
      if(fraction>=1){
        visual.dispose();
        this.wonderVisualFx.splice(i,1);
      }else visual.update(fraction);
    }
    if(this.mechActive&&time>=this.mechActive.expiresAt){
      this.showMechExitFx(new THREE.Vector3(this.pos.x,this.pos.y+1,this.pos.z));
      this.removeMechDrop(this.mechActive.id);this.mechActive=null;this.clearMechCockpit();
    }
  }
  private fireMech(mode:"minigun"|"secondary",now:number){
    const mech=this.mechActive;if(!mech||!this.alive||this.matchEnded||this.survivalDowned)return;
    const tune=mechTuning(mech.moduleId),isSwarm=tune.secondary==="swarm";
    if(mode==="minigun"){
      if(mech.minigunAmmo<=0)return;
      if(now-this.lastMechPrimaryAt<1000/JUGGERNAUT_MINIGUN_RATE*.9)return;
      if(now-this.lastMechPrimaryAt>450)this.mechSpinAt=now;
      this.lastMechPrimaryAt=now;
      if(now-this.mechSpinAt<tune.minigunSpinupMs){
        if(this.opts.online){const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
          this.socket?.emit("message",{t:"mechShot",mode,origin,dir:this.aimDir(0)} as C2S);}
        return;
      }
      mech.minigunAmmo--;
    }else{
      const interval=1000/(isSwarm?JUGGERNAUT_SWARM_RATE:JUGGERNAUT_SHOTGUN_RATE);
      if(mech.secondaryAmmo<=0||now-this.lastMechSecondaryAt<interval*.9)return;
      this.lastMechSecondaryAt=now;mech.secondaryAmmo--;
    }
    const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
    const dir=this.aimDir(0);
    if(this.opts.online)this.socket?.emit("message",{t:"mechShot",mode,origin,dir} as C2S);
    else if(mode==="secondary"&&isSwarm){
      this.spawnRocketProjectile(origin,dir,"default",82,true,"launcher_swarm");
    }else{
      const pellets=mode==="minigun"?1:tune.shotgunPellets;
      for(let i=0;i<pellets;i++){
        const d=this.normalize(this.add(dir,this.randSpread(mode==="minigun"?.024:.14)));
        const cover=closestCoverHit(this.coverForRay(origin,d,mode==="minigun"?70:17),origin,d,mode==="minigun"?70:17,rayBox);
        const target=[...this.combatants.values()].filter(c=>c.alive&&
          (isFreeForAllMode(this.opts.mode)||c.team!==this.opts.team))
          .map(c=>({c,hit:rayCombatantHit(origin,d,c.pos)}))
          .filter((v):v is {c:Combatant;hit:{t:number;head:boolean}}=>v.hit!==null)
          .filter(v=>v.hit.t<=(mode==="minigun"?70:17)&&(!cover||v.hit.t<cover.distance))
          .sort((a,b)=>a.hit.t-b.hit.t)[0];
        if(target)this.applyDamageLocal(target.c,mode==="minigun"?tune.minigunDamage:tune.shotgunDamage,target.hit.head,"wonder_juggernaut");
      }
    }
    this.selfSpawnProtectedUntil=0;
    if(this.mechMuzzles){
      this.mechMuzzleUntil[mode]=now+95;
      this.mechMuzzles[mode].visible=true;
    }
    this.weaponAudio.play(mode==="secondary"?(isSwarm?"launcher":"shotgun"):"lmg",{
      weaponId:mode==="minigun"?"lmg_hv":isSwarm?"launcher_swarm":"shotgun_combat",
      volume:mode==="minigun"?.46:.75});
    if(mode!=="secondary"||!isSwarm)this.spawnTracer(origin,dir,"default",0,mode==="minigun"?70:17,undefined,mode==="minigun"?"lmg_hv":"shotgun_combat");
  }

  private shieldRaised():boolean{
    return this.weaponId===RIOT_SHIELD_ID && this.aiming && !this.reloading && !this.sprinting &&
      this.riotShieldHp>0 && (!this.quickMeleeFeedbackAt || performance.now()-this.quickMeleeFeedbackAt>=riotBashProfile().swingMs);
  }
  private disposeRiotModel(model:THREE.Object3D){
    model.removeFromParent();
    const mats=new Set<THREE.Material>();
    model.traverse(o=>{if(o instanceof THREE.Mesh || o instanceof THREE.Line){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});
    for(const m of mats)m.dispose();
  }
  private updateRiotModels(){
    if(!this.opts?.online){
      const next=tickRiotShield(this.riotShieldHp,this.riotShieldReadyAt,performance.now());
      this.riotShieldHp=next.hp;this.riotShieldReadyAt=next.readyAt;
    }
    const panel=shieldPanel(this.shieldRaised()), full=shieldPanel(true);
    if(this.riotShieldModel){
      const model=this.riotShieldModel;
      model.visible=this.alive&&this.riotShieldHp>0;
      applyRiotShieldDamageVisual(model,this.riotShieldHp);
      model.scale.set(panel.width/full.width,panel.height/full.height,1);
      model.position.set(panel.right,panel.centerY-EYE_HEIGHT,-Math.max(.75,panel.forward));
      const bashProgress=(performance.now()-this.quickMeleeFeedbackAt)/riotBashProfile().swingMs;
      if(this.weaponId===RIOT_SHIELD_ID && bashProgress>=0 && bashProgress<1)
        model.position.z-=.4*Math.sin(Math.PI*bashProgress);
      // Camera forward is -Z; the same panel angle is required, not its mirror.
      model.rotation.set(0,panel.yawOffset,0);
      // The Bulwark shield uses a separate left-shoulder draw, while its
      // sidearm follows the normal holster/draw timeline. Keep the new shield
      // off-screen at viewmodel handoff and sweep it into the guard pose instead
      // of making a full-size shield abruptly appear in front of the camera.
      const swapAge = this.swapAnimAt ? performance.now() - this.swapAnimAt : Infinity;
      if (swapAge >= 0 && swapAge < WEAPON_SWAP_VISUAL_MS) {
        const pose = sampleRiotShieldSwapMotion(swapAge / WEAPON_SWAP_VISUAL_MS);
        model.position.x += pose.x;
        model.position.y += pose.y;
        model.position.z += pose.z;
        model.rotation.x += pose.pitch;
        model.rotation.y += pose.yaw;
        model.rotation.z += pose.roll;
      }
    }
    for(const c of this.combatants.values()){
      if(!c.group||c.isSelf)continue;
      if(c.weaponId===RIOT_SHIELD_ID&&(!c.riotShieldModel||c.riotShieldModel.parent!==c.group)){
        c.riotShieldModel=createRiotShieldModel();c.group.add(c.riotShieldModel);
      }
      const model=c.riotShieldModel;if(!model)continue;
      model.visible=c.alive&&c.weaponId===RIOT_SHIELD_ID&&(c.riotShieldHp??RIOT_SHIELD_HP)>0;
      applyRiotShieldDamageVisual(model,c.riotShieldHp??RIOT_SHIELD_HP);
      const p=shieldPanel(!!c.riotShieldRaised);
      model.position.set(-p.right,p.centerY,p.forward);model.rotation.y=p.yawOffset;
      model.scale.set(p.width/full.width,p.height/full.height,1);
    }
  }
  private addClusterVolley(volley:ClusterVolley,offline:boolean){
    if(this.clusterVolleys.has(volley.id))return;
    const done=new Set<number>();
    // A late join must not replay old detonations.
    if(!offline)volley.shots.forEach((s,i)=>{if(Date.now()>volley.launchedAt+s.delayMs+s.path.flightMs)done.add(i);});
    this.clusterVolleys.set(volley.id,{...volley,offline,done,dealt:new Map(),meshes:new Map()});
  }
  private removeClusterVolley(id:string){
    const v=this.clusterVolleys.get(id);if(!v)return;
    for(const mesh of v.meshes.values()){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
    this.clusterVolleys.delete(id);
  }
  private tickClusterVolleys(){
    const now=Date.now();
    for(const [id,v] of this.clusterVolleys){
      v.shots.forEach((s,i)=>{
        const age=now-v.launchedAt-s.delayMs;
        if(age<0||v.done.has(i))return;
        if(age>=s.path.flightMs){
          v.done.add(i);
          const mesh=v.meshes.get(i);if(mesh){mesh.removeFromParent();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();v.meshes.delete(i);}
          this.spawnExplosion(new THREE.Vector3(...s.path.impact),undefined,s.radius,CLUSTER_ID);
          if(v.offline&&!this.matchEnded){
            const point=s.path.impact;
            for(const [turretId,turret] of this.bulletSpitters){if(turret.offline&&Math.hypot(turret.pos[0]-point[0],turret.pos[1]-point[1],turret.pos[2]-point[2])<=s.radius)this.removeBulletSpitter(turretId);}
            if(v.ownerId===this.selfId && this.alive){
              const center:Vec3=[this.pos.x,this.pos.y+.85,this.pos.z];
              const d=clusterDamage(Math.hypot(center[0]-point[0],center[1]-point[1],center[2]-point[2]),s);
              const dmg=Math.max(0,Math.min(d,CLUSTER_MAX_DAMAGE-(v.dealt.get(this.selfId)??0)));
              if(dmg>0 && this.hasLineOfSight(point,center)){
                v.dealt.set(this.selfId,(v.dealt.get(this.selfId)??0)+dmg);
                this.takeDamage(dmg,this.opts.playerName,this.opts.team,false,CLUSTER_ID);
              }
            }
            if(v.ownerId!==this.selfId&&this.alive&&
               blastCanDamage(v.ownerId,v.ownerTeam,this.selfId,this.opts.team as string,this.opts.mode)){
              const center:Vec3=[this.pos.x,this.pos.y+.85,this.pos.z];
              const d=clusterDamage(Math.hypot(center[0]-point[0],center[1]-point[1],center[2]-point[2]),s);
              const dmg=Math.min(d,CLUSTER_MAX_DAMAGE-(v.dealt.get(this.selfId)??0));
              if(dmg>0&&this.hasLineOfSight(point,center)){
                v.dealt.set(this.selfId,(v.dealt.get(this.selfId)??0)+dmg);
                const owner=this.combatants.get(v.ownerId);
                this.takeDamage(dmg,owner?.name??"Bot",v.ownerTeam,false,CLUSTER_ID,owner?.pos,owner?.id);
              }
            }
            for(const target of this.combatants.values()){
              if(!target.alive||!blastCanDamage(v.ownerId,v.ownerTeam,target.id,target.team,this.opts.mode))continue;
              const center:Vec3=[target.pos[0],target.pos[1]+.85,target.pos[2]];
              const dmg=Math.min(clusterDamage(Math.hypot(center[0]-point[0],center[1]-point[1],center[2]-point[2]),s),CLUSTER_MAX_DAMAGE-(v.dealt.get(target.id)??0));
              if(dmg<=0||!this.hasLineOfSight(point,center))continue;
              v.dealt.set(target.id,(v.dealt.get(target.id)??0)+dmg);
              const owner=this.combatants.get(v.ownerId);
              if(owner)this.damageFromOfflineBotTactical(owner,target,dmg,"frag",false,CLUSTER_ID,true);
              else this.applyDamageLocal(target,dmg,false,CLUSTER_ID);
            }
            this.damageLocalBallisticCoverExplosion(point,s.radius,s.damage,CLUSTER_ID);
          }
        }else{
          let mesh=v.meshes.get(i);
          if(!mesh){mesh=new THREE.Mesh(new THREE.SphereGeometry(i===0?.13:.09,8,6),new THREE.MeshBasicMaterial({color:i===0?0xffb535:0xff6030}));v.meshes.set(i,mesh);this.scene.add(mesh);}
          mesh.position.set(...clusterPositionAt(s.path,age));
        }
      });
      if(now>v.launchedAt+clusterLifetime(v.shots)+100)this.removeClusterVolley(id);
    }
  }
  // ---- Shooting ----
  // fireOneShot is called from the main loop's firing block (above). It handles
  // BOTH gun-fire and melee attacks — melee weapons route through tryMeleeAttack
  // instead of the ray-based gun path so they feel like real melee (short-range
  // arc hit, swing animation, no ammo, no tracer).
  private fireOneShot(w: WeaponDef, akimboHand?: AkimboHand, fanHammerShot = false) {
    if (!this.alive || this.reloading || this.matchEnded || performance.now() < this.swapReadyAt) return;
    if (w.disabled || !!this.mechActive || shieldBlocksFire(w.id,this.shieldRaised(),this.riotShieldHp)) return;
    // Can't fire while sprinting — must release sprint or ADS first (arcade rule).
    if (this.sprinting) return;
    const now = performance.now();
    // Alternate fire is an attachment capability, not a global flag: a stale
    // specialFireMode must never swallow a normal shot (that is exactly how a
    // launcher tier appeared to fire nothing in Gun Game).
    if(this.specialFireMode&&hasAlternateFire(this.getCurrentAttachments())){this.fireSpecialAltShot(w);return;}
    if(w.id==="sniper_scout" && now<this.boltActionUntil)return;
    if(isThrowingKnife(w.id)){
      this.throwThrowingKnife(w,now,false);
      return;
    }
    const isMelee = w.category === "melee";
    // Seismic Lance is held like melee gear but spends an actual wonder charge.
    if (isMelee && w.wonder?.kind !== "seismic") {
      this.tryMeleeAttack(w, now);
      return;
    }
    const special = w.special;
    const currentAttachments=this.getCurrentAttachments();
    const precisionChargeActive=w.id==="rifle_electron"&&currentAttachments.grip==="grip_precision_charge"&&this.aiming;
    const heatConfig = effectiveHeatConfig(w,currentAttachments);
    // Charge and heat are the same number. Holding the sight drives the weapon's
    // own gauge up; the shot is worth whatever the gauge reads when it leaves.
    const heatStateNow = this.heatStates.get(w.id) ?? freshHeat();
    const precisionHeat = precisionChargeActive&&heatConfig
      ? precisionChargeHeatForHold(Math.max(0,now-this.precisionChargeStartedAt), heatStateNow.heat) : 0;
    const precisionMultiplier=precisionChargeActive?precisionChargeMultiplier(precisionHeat):1;
    // A maximum-charge shot is spent: the emitter must cool before it can fire
    // again, exactly like a reload. Lockout is refunded only when the shot is.
    const precisionMaxCharge = precisionChargeActive&&heatConfig!==null&&!heatStateNow.locked&&
      precisionChargeConsumesLockout(precisionHeat);
    if(precisionMaxCharge&&this.precisionChargeLockedUntil>now)return;
    const heatConversion = heatConfig!==null && w.special?.kind!=="heat";
    if (heatConfig) {
      const state = heatStateNow;
      // The gauge is the magazine for a heat weapon, but a CONVERSION weapon
      // (Hailstrom + Overdrive, Electron + Precision Charge) still owns a real
      // belt. Refuse only the shot that would trip the overheat lockout and
      // leave headroom to keep firing, so heat fills and empties readably
      // instead of stopping the gun at a fraction of the gauge.
      // The charged shot is fired at the top of the track by definition, so it
      // is never the shot the conversion guard exists to refuse.
      const chargedState = precisionChargeActive
        ? { ...state, heat: Math.max(state.heat, precisionHeat) } : state;
      const shotHeat = precisionChargeActive&&!precisionMaxCharge ? PRECISION_CHARGE_SHOT_HEAT : 0;
      const blocked = heatConversion && !precisionMaxCharge &&
        (this.heatOverheatedAt !== undefined || shotWouldOverheat(chargedState, heatConfig, shotHeat));
      if (blocked) {
        // The gauge is full: refuse the shot instead of silently cutting the
        // burst short, and let the update loop start the vent a beat later so
        // the player sees the top of the track before it opens.
        this.heatOverheatedAt ??= now;
      } else {
        const next = addHeat(chargedState, heatConfig, now, shotHeat);
        if (!next) return; // locked by overheat; no bullets or energy consumed
        this.heatStates.set(w.id, next);
      }
    }
    if(precisionMaxCharge){
      // The lethal shot dumps the rest of the gauge: the emitter is blown and
      // has to cool before the next charge can start.
      const after = this.heatStates.get(w.id) ?? heatStateNow;
      this.heatStates.set(w.id, { ...after, heat: heatConfig?.overheatAt ?? PRECISION_CHARGE_FULL_HEAT, locked: true });
      this.precisionChargeLockedUntil=now+PRECISION_CHARGE_LOCKOUT_MS;
    }
    if (w.wonder?.kind === "turret" && this.opts.online) {
      if (this.turretDeployPending) return;
      const current = tickWonderCharges(
        this.ensureWonderState(w.id,w.wonder,now), w.wonder, now,
      );
      if (current.charges <= 0) { this.sound.play("empty_click", { volume: .4 }); return; }
      if (!this.socket?.connected) {
        this.turretDeployFailedAt = now;
        this.sound.play("empty_click", { volume: .4 });
        return;
      }
      this.turretDeployPending = true;
      this.turretDeployRequestedAt = now;
      this.lastShotAt = now;
      this.socket.emit("message", { t: "deployTurret" } as const);
      return;
    }
    if(w.wonder?.kind==="chrono"&&this.chronoAnchor&&this.chronoAnchor.expiresAt>Date.now()){
      const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
      if(!this.opts.online&&this.wonderModuleId==="residual_beacon"){
        const a=this.chronoAnchor.pos;
        for(const target of this.combatants.values())if(target.alive&&
          (isFreeForAllMode(this.opts.mode)||target.team!==this.opts.team)&&
          Math.hypot(target.pos[0]-a[0],target.pos[2]-a[2])<12&&
          this.hasLineOfSight(a,[target.pos[0],target.pos[1]+1,target.pos[2]]))
          this.smartTags.set(target.id,performance.now()+2200);
      }
      if(this.opts.online)this.socket?.emit("message",{t:"shot",origin,dir:this.aimDir(0),weaponId:w.id,skinId:"default"} as C2S);
      else {this.pos.set(...this.chronoAnchor.pos);this.chronoAnchor=null;}
      this.lastShotAt=now;return;
    }
    if(w.wonder?.kind==="mech"&&
      (!juggernautDropPoint([this.pos.x,this.pos.y,this.pos.z],this.yaw,this.map.cover,this.map.size)||
        [...this.mechDrops.values()].some(d=>d.ownerId===this.selfId&&d.expiresAt>Date.now()))){
      this.sound.play("wonder_error",{volume:.7,throttleMs:240});return;
    }
    if (usesWonderCharges(w) && w.wonder) {
      const state = this.ensureWonderState(w.id,w.wonder,now);
      if(w.wonder.kind==="flame"){
        // Only accepted trigger-held shots call this function.
        const spent=spendHellfireFuelOnShot(state,{...w.wonder,rechargeMs:w.wonder.rechargeMs*wonderModuleEffects(w.id,this.wonderModuleId).rechargeMul},now,
          this.hellfireActiveUntil,HELLFIRE_FUEL_STEP_MS);
        if(!spent){this.sound.play("empty_click",{volume:.4});return;}
        this.wonderStates.set(w.id,spent.state);
        this.hellfireActiveUntil=spent.paidThrough;
      }else{
        const next=spendWonderCharge(state,{...w.wonder,rechargeMs:w.wonder.rechargeMs*wonderModuleEffects(w.id,this.wonderModuleId).rechargeMul},now);
        if(!next){this.sound.play(w.wonder.kind==="mech"?"wonder_error":"empty_click",{volume:.5,throttleMs:240});return;}
        this.wonderStates.set(w.id,next);
      }
    }
    if (special?.kind !== "heat" && !usesWonderCharges(w) && this.ammoInMag <= 0) {
      this.sound.play("empty_click", { volume: 0.4 });
      this.startReload();
      return;
    }
    if(akimboHand){
      if(this.akimboAmmo[akimboHand]<=0)return;
      this.akimboAmmo[akimboHand]--;
      this.akimboLastHandShot[akimboHand]=now;
      this.akimboKick[akimboHand]=1;
    }
    this.lastShotAt = now;
    if(w.id==="sniper_scout"){
      this.boltActionStartedAt=now;
      this.boltActionUntil=now+1050;
    }
    if(w.wonder?.kind==="seismic"){this.meleeSwingAt=now;this.meleeSwingDur=660;}
    this.selfSpawnProtectedUntil = 0; // protection ends when the attack actually fires
    if (usesWonderCharges(w)) this.ammoInMag = this.wonderStates.get(w.id)!.charges;
    else if (special?.kind !== "heat") {
      this.ammoInMag--;
      if (this.opts.mode === "frontier" && this.frontierAmmoRemaining !== undefined) {
        this.frontierAmmoRemaining = Math.max(0, this.frontierAmmoRemaining - 1);
      }
    }
    // Round 19o: Keep per-slot ammo in sync so swapping preserves the correct count.
    this.saveAmmoToSlot(this.currentSlot);
    if(w.wonder?.kind==="drone"){
      const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z],dir=this.aimDir(0);
      if(this.opts.online)this.socket?.emit("message",{t:"shot",origin,dir,weaponId:w.id,skinId:"default"} as C2S);
      else{
        for(const [id,d] of this.harbingerDrones)if(d.ownerId===this.selfId)this.removeHarbinger(id);
        const hit=closestCoverHit(this.coverForRay(origin,dir,14),origin,dir,14,rayBox);
        const pos=harbingerPlacement(origin,dir,hit?.distance??14,this.map.size),tune=harbingerTuning(this.wonderModuleId);
        this.addHarbinger("offline_harbinger_"+(++this.localWonderSequence),this.selfId,this.opts.team as string,
          pos,Date.now()+tune.durationMs,tune.health,this.wonderModuleId,true);
      }
      this.weaponAudio.play(w.category,{weaponId:w.id,volume:.55});return;
    }
    if(w.wonder?.kind==="chrono"||w.wonder?.kind==="decoy"||w.wonder?.kind==="mech"){
      const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
      const dir=this.aimDir(0);
      if(this.opts.online)this.socket?.emit("message",{t:"shot",origin,dir,weaponId:w.id,skinId:"default"} as C2S);
      else if(w.wonder.kind==="chrono"){
        this.chronoAnchor={pos:[this.pos.x,this.pos.y,this.pos.z],expiresAt:Date.now()+CHRONO_ANCHOR_MS* wonderModuleEffects(w.id,this.wonderModuleId).durationMul};
        this.placeChronoMarker(this.chronoAnchor.pos);
      }else if(w.wonder.kind==="decoy"){
        const mod=wonderModuleEffects(w.id,this.wonderModuleId);
        for(let i=0;i<(mod.targets===2?2:1);i++){
          const id="offline_phantom_"+(++this.localWonderSequence);
          const feet:Vec3=[this.pos.x,this.pos.y,this.pos.z];
          const desired=phantomSpawnPosition(feet,this.yaw,i?1.5:0);
          const spawn=this.botMoveBlocked(feet,desired,feet[1])?feet:desired;
          this.addPhantom(id,this.selfId,spawn,this.yaw,
            Date.now(),Date.now()+PHANTOM_DURATION_MS*mod.durationMul,mod.targets===2?2:1);
        }
      }else{
        const pos=juggernautDropPoint([this.pos.x,this.pos.y,this.pos.z],this.yaw,this.map.cover,this.map.size);
        if(pos)this.addMechDrop("offline_mech_"+(++this.localWonderSequence),this.selfId,pos,
          Date.now()+JUGGERNAUT_DROP_MS,Date.now()+JUGGERNAUT_DROP_MS+25000,this.wonderModuleId,false);
      }
      this.weaponAudio.play(w.category,{weaponId:w.id,volume:.56});return;
    }
    if (w.wonder?.kind === "turret") {
      // Deploy equipment into the world; it is NOT a bullet, cannot hit a
      // target directly and never shows the normal muzzle flash / gunshot.
      const feet: Vec3 = [this.pos.x, this.pos.y, this.pos.z];
      const candidate = turretDeployPosition(feet, this.yaw, this.map.cover, this.map.size);
      const position: Vec3 = [candidate[0],
        groundHeightAt(this.map.cover, candidate[0], candidate[2], candidate[1], PLAYER_RADIUS),
        candidate[2]];
      if (this.opts.online) {
        this.socket?.emit("message", { t: "shot", origin: [this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z], dir: this.aimDir(0), weaponId: this.weaponId, skinId: this.getCurrentSkinId() });
      } else {
        for (const [id, item] of this.bulletSpitters) if (item.ownerId === this.selfId) this.removeBulletSpitter(id);
        this.placeBulletSpitter(`offline_turret_${Date.now()}`, this.selfId,
          position, this.yaw, Date.now() + TURRET_LIFETIME_MS, true);
      }
      this.sound.play("swap", { volume: 0.65 });
      return;
    }
    if(w.wonder?.kind!=="flame"&&w.wonder?.kind!=="seismic")this.triggerMuzzleFlash(akimboHand);
    // Hellfire uses a filtered combustion hiss, never a muzzle blast or bullet crack.
    if(!this.opts.online&&!this.opts.firingRange&&w.wonder?.kind!=="flame")
      this.publishBotNoise({sourceId:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],
        at:now,kind:"gunshot",suppressed:this.getCurrentAttachments().barrel==="barrel_suppressor"});
    this.weaponAudio.play(this.weaponSoundCategory(this.weaponId), {
      weaponId: this.weaponId,
      aiming:this.aiming,
      environment: weaponAcousticSpace(this.map.id),
      suppressed: this.getCurrentAttachments().barrel === "barrel_suppressor",
      volume: w.wonder?.kind==="flame" ? .47 : .9,
    });
    // Fire from the SAME camera eye the player sees. Stair/elevation smoothing
    // may temporarily put the rendered eye above the physics feet; firing from
    // pos.y + EYE_HEIGHT made magnified sniper shots land below the reticle.
    const origin: Vec3 = [this.camera.position.x, this.camera.position.y, this.camera.position.z];
    // Hipfire is deliberately imprecise. Repeated shots build additional bloom,
    // which recovers between engagements even for high rate-of-fire guns.
    const steadyAds = this.aiming && this.adsProgress >= 0.9 && this.onGround
      && (this.vel.x * this.vel.x + this.vel.z * this.vel.z) < 1;
    const taserSpread=isTaserAdsBlocked(this.equipmentAdsBlockedUntil,now)&&!this.aiming?
      TASER_HIPFIRE_SPREAD_MULTIPLIER:1;
    // A just-lowered weapon is temporarily less precise. Quick-Ready
    // restores hipfire after 95ms rather than the ordinary 300ms.
    const sprintRecovery=this.aiming?1:sprintRecoverySpreadMultiplier(
      now,this.lastSprintAt,this.getCurrentAttachments().grip);
    const spread = shotSpread(this.eff, w.category, this.aiming, this.currentSpread, this.shotBloom, steadyAds)*taserSpread*sprintRecovery*(fanHammerShot?FAN_HAMMER_SPREAD_MULTIPLIER:1)*(performance.now()<this.localSuppressionUntil?1.35:1);
    // Buckshot pellets originate at the true crosshair ray. Their individual
    // deviations are resolved once by the shared shotgun pattern function.
    const multiPelletShotgun = w.category === "shotgun" && !w.wonder && (this.eff.pellets ?? 1) > 1;
    // Online: send the clean aim ray; only the server rolls bullet dispersion.
    // Offline: apply the exact same shared sampler here, once.
    const dir = this.aimDir(this.opts.online || multiPelletShotgun ? 0 : spread);
    if(!this.opts.online)this.applyOfflineLmgSuppression(origin,dir,this.eff.range,now);
    // Apply recoil after locking the current shot's trajectory. Subsequent shots
    // must contend with the physical camera kick, not only cosmetic gun motion.
    this.applyRecoil();
    this.shotBloom = this.eff.auto
      ? automaticBloom(this.shotBloom,this.eff.fireRate,now-this.lastBloomShotAt)
      : Math.min(.28,this.shotBloom+shotBloomIncrease(this.eff.fireRate)*.32);
    this.lastBloomShotAt=now;
    const pellets = this.eff.pellets ?? 1;
    // Capture impact before damage can kill/remove a target. Reclaimed bolts
    // should land where the shot hit, not travel through a newly-dead enemy.
    const boltImpact = special?.kind === "bolt" ? this.boltLanding(origin, dir) : null;
    if(w.wonder?.kind==="cluster"){
      if(this.opts.online)this.socket?.emit("message",{t:"shot",origin,dir,weaponId:w.id,skinId:this.getCurrentSkinId()});
      else this.addClusterVolley({id:"local_cluster_"+(++this.localWonderSequence),ownerId:this.selfId,ownerTeam:this.opts.team,launchedAt:Date.now(),shots:clusterShots(origin,dir,this.map.cover,this.map,this.wonderModuleId)},true);
      return;
    }
    // These kinds implement new hitscan / area rules, never rocket splash.
    if(w.wonder&&["smart","flame","storm","sludge","seismic","cryo","ricochet"].includes(w.wonder.kind)){
      if(w.wonder.kind==="flame")this.spawnFlameSpray(origin,dir);
      if(this.opts.online)this.socket?.emit("message",{t:"shot",origin,dir,weaponId:this.weaponId,skinId:this.getCurrentSkinId()});
      else this.fireNovelWonderOffline(w,origin,dir);
      return;
    }
    // Turrets already return through the placement path, so any remaining
    // wonder weapon here is an explosive projectile.
    const isRocket = firesProjectileRound(w.id) || (usesWonderCharges(w)&&w.wonder?.kind!=="rail");

    if (isRocket) {
      // Rocket: fires a visible projectile that travels to the impact point and
      // detonates with SPLASH damage (AoE). The damage is applied on explosion
      // arrival (not hitscan) so near-misses still deal partial damage — this
      // matches the "Splash damage on impact" weapon description.
      if (this.opts.online) {
        // Server applies the splash damage authoritatively; we just emit the shot.
        // Start the echo watchdog so the HUD can tell an accepted shot from one
        // the server silently dropped (both paint an identical local warhead).
        if (w.explosive) this.launcherShotWatch = { weaponId: this.weaponId, at: performance.now(), confirmed: false };
        this.socket?.emit("message", { t: "shot", origin, dir, weaponId: this.weaponId, skinId: this.getCurrentSkinId() });
      }
      // The shooter's own rocket is drawn locally in BOTH modes. Online it used
      // to ride the server echo, which the client filters out as "my own shot" —
      // so the visual only ever appeared while the echo still looked like
      // somebody else's (before this client had learned its own id). Every later
      // rocket spent ammo and drew nothing: the Gun Game launcher report.
      this.spawnRocketProjectile(origin, dir, this.getCurrentSkinId(),
        this.opts.online ? 0 : w.stats.damage, !this.opts.online);
      if (!this.opts.online) {
        const first = closestCoverHit(this.coverForRay(origin,dir,this.eff.range), origin, dir, this.eff.range, rayBox);
        if (first?.box.environmentId && this.environmentWalls.has(first.box.environmentId)) {
          // Do not hit a wall that is behind the first combatant impact.
          const nearerEnemy = [...this.combatants.values()].some(c => {
            if (!c.alive || (!isFreeForAllMode(this.opts.mode) && c.team === this.opts.team)) return false;
            const hit = rayCombatantHit(origin, dir, c.pos);
            return hit !== null && hit.t < first.distance;
          });
          if (!nearerEnemy) this.damageEnvironmentWall(first.box.environmentId, this.eff.damage);
        }
      }
    } else if (this.opts.online) {
      // Each revolver sends its OWN shot; two simultaneous inputs yield two
      // messages and two server-authorized rays without an alternating delay.
      this.socket?.emit("message", {
        t:"shot", origin, dir, weaponId:this.weaponId,
        skinId:this.getCurrentSkinId(), aiming:akimboHand?false:this.aiming,
        akimboHand, fanHammerShot,
      } as C2S);
      // Multiplayer tracers use the server's accepted, spread-adjusted shotFx
      // direction, not a speculative local ray that might register elsewhere.
    } else {
      // Capture the tracer against PRE-destruction geometry; the finishing
      // shot is still blocked by the panel it breaks.
      // Bolts draw their own muted streak too: an online match gets one from the
      // server's accepted shotFx, so skipping it here left the crossbow firing
      // completely invisible shots in solo play.
      this.spawnTracer(origin,dir,this.getCurrentSkinId(),this.eff.coverPenetration??0,this.eff.range);
      for (let i = 0; i < pellets; i++) {
        const pdir = multiPelletShotgun
          ? shotgunPelletDirection(dir, {...this.eff,spread:this.eff.spread*taserSpread*sprintRecovery}, this.aiming, undefined, i)
          : pellets > 1 ? this.normalize(this.add(dir, this.randSpread(spread))) : dir;
        const victim = this.localFireRay(origin, pdir, w.stats.headshotMult, false, precisionMultiplier);
        if(victim && this.getCurrentAttachments().barrel==="barrel_explosive_payload"){
          const blastCenter:Vec3=[victim.pos[0],victim.pos[1]+1.0,victim.pos[2]];
          for(const target of this.combatants.values()){
            if(!target.alive||target.id===victim.id||target.id===this.selfId||!isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team)continue;
            const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
            const distance=blastExposureDistance(blastCenter,targetPoint,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,(from,to)=>this.hasLineOfSight(from,to));
            if(distance!==null)this.applyDamageLocal(target,explosivePayloadSplashDamage(distance),false,w.id);
          }
          this.damageLocalBallisticCoverExplosion(blastCenter,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,EXPLOSIVE_PAYLOAD_BLAST_DAMAGE,w.id);
          this.spawnExplosion(new THREE.Vector3(...blastCenter),undefined,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,w.id);
        }
        // A drill round also detonates on the material surface it punched through,
        // not only when a body was on the far side of the panel.
        const drill=this.offlineCoverStoppedAt(origin,pdir);
        if(drill!==null&&this.getCurrentAttachments().magazine==="mag_drillcharge"){
          const detonation:Vec3=[origin[0]+pdir[0]*drill,origin[1]+pdir[1]*drill,origin[2]+pdir[2]*drill];
          for(const target of this.combatants.values()){
            if(!target.alive||target.id===this.selfId||!isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team)continue;
            const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
            const distance=blastExposureDistance(detonation,targetPoint,DRILLCHARGE_BLAST_RADIUS,(from,to)=>this.hasLineOfSight(from,to));
            if(distance!==null)this.applyDamageLocal(target,drillchargeSplashDamage(distance),false,w.id);
          }
          this.damageLocalBallisticCoverExplosion(detonation,DRILLCHARGE_BLAST_RADIUS,DRILLCHARGE_BLAST_DAMAGE,w.id);
          this.spawnExplosion(new THREE.Vector3(...detonation),undefined,DRILLCHARGE_BLAST_RADIUS);
        }
        if(victim && this.getCurrentAttachments().magazine==="mag_drillcharge"){
          const blastCenter:Vec3=[victim.pos[0],victim.pos[1]+1.0,victim.pos[2]];
          for(const target of this.combatants.values()){
            if(!target.alive||target.id===victim.id||target.id===this.selfId||!isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team)continue;
            const targetPoint:Vec3=[target.pos[0],target.pos[1]+1.0,target.pos[2]];
            const distance=blastExposureDistance(blastCenter,targetPoint,DRILLCHARGE_BLAST_RADIUS,(from,to)=>this.hasLineOfSight(from,to));
            if(distance!==null)this.applyDamageLocal(target,drillchargeSplashDamage(distance),false,w.id);
          }
          this.damageLocalBallisticCoverExplosion(blastCenter,DRILLCHARGE_BLAST_RADIUS,DRILLCHARGE_BLAST_DAMAGE,w.id);
          this.spawnExplosion(new THREE.Vector3(...blastCenter),undefined,DRILLCHARGE_BLAST_RADIUS,w.id);
        }
        if(victim && this.getCurrentAttachments().barrel==="barrel_cdp" && victim.alive){
          const progress=advanceCdpHitCount(this.offlineCdpHits);this.offlineCdpHits=progress.hits;
          if(progress.pulse){
            const now=performance.now(),until=now+CDP_FLASH_MS;
            for(const target of this.combatants.values()){
              if(!target.alive || target.id===this.selfId || !isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team)continue;
              const distance=Math.hypot(target.pos[0]-victim.pos[0],target.pos[1]-victim.pos[1],target.pos[2]-victim.pos[2]);
              if(distance>CDP_PULSE_RADIUS || !this.hasLineOfSight([victim.pos[0],victim.pos[1]+1.1,victim.pos[2]],[target.pos[0],target.pos[1]+1.1,target.pos[2]]))continue;
              this.botFlashUntil.set(target.id,Math.max(this.botFlashUntil.get(target.id)??0,until));
              if(target.ai){target.ai.aiming=false;target.ai.targetId=null;target.ai.lastSighting=null;}
              this.spawnTacticalStatusVisual(target.id,"flash",CDP_FLASH_MS);
            }
          }
        }
        if (victim && special?.kind === "arc") {
          // The Feedback Loop grip turns the discharge into a taser on the SAME
          // victim, so it must not chain to anybody else.
          if(arcChainsEnabled(this.getCurrentAttachments().grip))this.chainArcOffline(victim, w.id);
          if(this.getCurrentAttachments().grip==="grip_feedback_loop" && victim.alive){
            const until=performance.now()+FEEDBACK_LOOP_TASER_MS;
            this.botTacticalAdsBlockedUntil.set(victim.id,Math.max(this.botTacticalAdsBlockedUntil.get(victim.id)??0,until));
            if(victim.ai)victim.ai.aiming=false;
            this.spawnArcBeam([victim.pos[0],victim.pos[1]+1.1,victim.pos[2]],origin);
            this.spawnTacticalStatusVisual(victim.id,"stun",FEEDBACK_LOOP_TASER_MS);
          }
        }
      }
      if (special?.kind === "bolt") {
        if(this.getCurrentAttachments().magazine!=="mag_bolt_quiver"){
          const id = `local_bolt_${++this.localBoltSequence}`;
          this.spawnBoltPickup(id, this.selfId, boltImpact!, Date.now() + special.lifetimeMs);
        }
      }
    }

    // ---- Auto-reload when the mag hits 0 ----
    // As soon as the magazine is emptied by this shot, kick off a reload
    // automatically. We do this AFTER the shot is fired and transmitted to the
    // server (so the server receives { t: "shot" } BEFORE { t: "reload" },
    // preventing the reload lockout from rejecting the final shot of the mag).
    const justEmptied = this.ammoInMag <= 0;
    if (!usesWonderCharges(w) && special?.kind !== "heat" && !heatConversion &&
        justEmptied && !this.reloading && this.eff.reloadTime > 0) {
      this.startReload();
    }
  }

  /** Two finite steel knives shared by F and the melee slot. All damage
   * happens on the short ray, never through walls or behind another target. */
  private throwThrowingKnife(w:WeaponDef,now:number,quick:boolean){
    const gap=weaponFireIntervalMs(w.stats.fireRate,.1);
    if(now-this.lastThrowingKnifeAt<gap || now-this.lastShotAt<gap)return;
    const spent=spendThrowingKnife(this.throwingKnifeState,now,this.opts.mode==="gungame");
    if(!spent){this.sound.play("empty_click",{volume:.35});return;}
    const origin:Vec3=[this.camera.position.x,this.camera.position.y,this.camera.position.z];
    const dir=this.aimDir(0);
    this.throwingKnifeState=spent;
    this.meleeAmmoInMag=spent.charges;
    if(isThrowingKnife(this.weaponId))this.ammoInMag=spent.charges;
    this.lastThrowingKnifeAt=now;
    if(quick){this.quickMeleeLastAt=now;this.quickMeleeFeedbackAt=now;this.meleeSwingAt=0;}
    else this.meleeSwingAt=now;
    this.lastShotAt=now;
    this.meleeSwingDur=350;
    this.selfSpawnProtectedUntil=0;
    this.weaponAudio.play("melee",{weaponId:w.id,volume:.7});
    this.spawnThrowingKnifeProjectile(origin,dir);
    if(this.opts.online){
      if(quick)this.socket?.emit("message",{t:"quickMelee"});
      else this.socket?.emit("message",{t:"shot",origin,dir,weaponId:w.id,skinId:this.getCurrentSkinId()});
      return;
    }
    let nearest:{victim:Combatant;t:number;head:boolean;shield:boolean}|null=null;
    for(const c of this.combatants.values()){
      if(!c.alive||(!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team))continue;
      const body=rayCombatantHit(origin,dir,c.pos);
      const shield=rayRiotShield(origin,dir,c);
      const shieldFirst=shield!==null&&shield>=0&&(!body||shield<body.t);
      const t=shieldFirst?shield!:body?.t;
      if(t===undefined||t<0||t>THROWING_KNIFE_RANGE||(nearest&&nearest.t<=t))continue;
      nearest={victim:c,t,head:!shieldFirst&&!!body?.head,shield:shieldFirst};
    }
    const cover=closestCoverHit(this.coverForRay(origin,dir,THROWING_KNIFE_RANGE),origin,dir,THROWING_KNIFE_RANGE,rayBox);
    if(nearest&&(!cover||cover.distance>=nearest.t)){
      if(nearest.victim.spawnProtectedUntil&&nearest.victim.spawnProtectedUntil>Date.now()){
        this.hitMarkerAt=now;return;
      }
      if(nearest.shield){
        const next=hitRiotShield(nearest.victim.riotShieldHp??RIOT_SHIELD_HP,
          nearest.victim.riotShieldReadyAt??0,w.stats.damage,now);
        nearest.victim.riotShieldHp=next.hp;nearest.victim.riotShieldReadyAt=next.readyAt;
        this.sound.play("melee_hit",{volume:.4});return;
      }
      this.applyDamageLocal(nearest.victim,w.stats.damage*(nearest.head?w.stats.headshotMult:1),nearest.head,w.id);
      this.hitMarkerAt=now;
      if(nearest.head)this.headshotMarkerAt=now;
      this.sound.play("melee_hit",{volume:.65});
    }
  }

  // ---- Melee attack ----
  // Melee weapons (knife, shiv, machete, hammer) don't fire a ray — they hit
  // everything in a short frontal arc within `eff.range` (2-3 units). The closest
  // enemy in the arc takes the weapon's full damage (no damage falloff at melee
  // range). Triggers a swing animation (positionViewmodel reads meleeSwingAt).
  private tryMeleeAttack(w: WeaponDef, now: number) {
    // Swing cooldown: based on the melee weapon's fireRate (1.6 rps machete →
    // ~625ms between swings; 3.5 rps shiv → ~285ms; 0.7 rps hammer → ~1430ms).
    const swingGap=quickMeleeProfile(w.stats,w.id).cooldownMs;
    if (now - this.lastShotAt < swingGap ||
        (w.id===this.meleeWeaponId && now-this.quickMeleeLastAt < swingGap)) return;
    this.lastShotAt = now;
    this.selfSpawnProtectedUntil = 0;
    this.meleeSwingAt = now;
    // Heavy weapons draw their wind-up and crash into a shorter frame than the
    // fire-rate cooldown, so the charge reads instead of becoming a slow sweep.
    this.meleeSwingDur = meleeSwingMs(w.id,quickMeleeProfile(w.stats,w.id).swingMs);
    // Actual swing event, not button press (respects melee cooldown).
    this.weaponAudio.play("melee", { weaponId: this.weaponId, volume: 0.85 });

    // Use exactly the same grounded reach, facing cone and cover checks as F.
    // Never multiply melee hits for headshots; knife is already a point-blank KO.
    const from:Vec3=[this.pos.x,this.pos.y,this.pos.z];
    const nearest=chooseQuickMeleeTarget(from,this.yaw,
      [...this.combatants.values()].map(c=>({
        id:c.id,pos:c.pos,alive:c.alive,
        protected:(c.spawnProtectedUntil??0)>Date.now(),
        friendly:!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team,
      })),
      (c,dist)=>{
        const eye:Vec3=[from[0],from[1]+1.1,from[2]];
        const dir:Vec3=[(c.pos[0]-from[0])/dist,0,(c.pos[2]-from[2])/dist];
        return !this.map.cover.some(box=>{
          const t=rayBox(eye,dir,box.pos,box.size);
          return t!==null&&t>.08&&t<dist-.15;
        });
      },quickMeleeProfile(w.stats,w.id).reach,quickMeleeProfile(w.stats,w.id).halfArcDegrees);
    if(!this.opts.online&&w.id===ORBITAL_REAPER_ID)
      this.offlineOrbitalPulse(from,this.opts.team as string,null,nearest?[nearest.id]:[]);
    if(nearest&&!this.opts.online){
      const victim=this.combatants.get(nearest.id);
      if(victim){
        this.applyDamageLocal(victim,this.eff.damage,false,w.id);
        this.hitMarkerAt=now;
        this.sound.play("melee_hit",{volume:.7});
      }
    }

    // Online: notify server of melee swing so other clients see the swing anim
    // and the server validates the hit. The server treats melee as a 0-range shot.
    if (this.opts.online && this.socket?.connected) {
      const cp=Math.cos(this.pitch);
      const origin: Vec3=[this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z];
      const dir: Vec3=[Math.sin(this.yaw)*cp,Math.sin(this.pitch),Math.cos(this.yaw)*cp];
      this.socket.emit("message",{t:"shot",origin,dir,weaponId:this.weaponId,skinId:this.getCurrentSkinId()});
    }
  }

  /** Apply Dragon's Breath after a real, unshielded hit, regardless of which
   * bullet penetration path resolved it. All regular shotguns have nonzero
   * coverPenetration, so a handler inside just the plain-ray path never ran. */
  private igniteDragonBreath(victim:Combatant) {
    const now=performance.now();
    const incendiary=this.eff.shotgunAmmo==="dragons_breath";
    const until=dragonBreathVisualUntil(now,incendiary,false,victim.alive);
    if(until!==null)this.localBurning.set(victim.id,until);
    const burn=dragonBreathIgnition(now,incendiary,victim.alive);
    // Lethal hits do not leave flames or damage-over-time on the corpse.
    if(burn)this.poisonByVictim.set(victim.id,{...burn,weaponId:this.weaponId});
  }

  private localFireRay(origin: Vec3, dir: Vec3, headshotMult: number, isMelee = false, damageMultiplier = 1) {
    // The mine is a physical, shootable floor target, not an enemy entity.
    // Compare the intersection against both blocking cover and the nearest
    // combatant, so bullets cannot detonate a mine through someone or a wall.
    if (!isMelee && this.offlineMines.length) {
      const range = maxWeaponHitRange(this.eff.range, this.eff);
      const coverStop = traceCoverPenetration(this.coverForRay(origin,dir,range), origin, dir, range,
        this.eff.coverPenetration ?? 0, this.weaponId === "wonder_phasebreaker").blockedAt;
      let firstBody = Infinity;
      for (const c of this.combatants.values()) {
        if (!c.alive || !isFreeForAllMode(this.opts.mode) && c.team === this.opts.team) continue;
        const body = rayCombatantHit(origin, dir, c.pos);
        const shield = rayRiotShield(origin, dir, c);
        if (body) firstBody = Math.min(firstBody, body.t);
        if (shield !== null) firstBody = Math.min(firstBody, shield);
      }
      if (this.shootOfflineMine(origin, dir, Math.min(range, coverStop ?? Infinity, firstBody))) return null;
    }
    // Offline hitscan shares the server's body + explicitly tagged cover trace.
    if ((this.eff.bodyPenetration || this.eff.coverPenetration) && !isMelee) {
      const maxDistance = maxWeaponHitRange(this.eff.range, this.eff);
      const contacts: BodyRayContact<Combatant>[] = [];
      for (const c of this.combatants.values()) {
        if (!c.alive || (!isFreeForAllMode(this.opts.mode) && c.team === this.opts.team)) continue;
        const panel = rayRiotShield(origin, dir, c);
        const body = rayCombatantHit(origin, dir, c.pos);
        const shieldFirst = panel !== null && panel >= 0 && (!body || panel < body.t);
        const t = shieldFirst ? panel! : body?.t;
        if (t !== undefined) contacts.push({ target: c, t, head: shieldFirst ? false : !!body?.head,
          shield: shieldFirst, protected: (c.spawnProtectedUntil ?? 0) > Date.now() });
      }
      const resolved = resolveMaterialPenetrationShot(contacts,this.coverForRay(origin,dir,maxDistance),
        origin,dir,maxDistance,this.eff.bodyPenetration,this.eff.coverPenetration??0,
        this.weaponId==="wonder_phasebreaker");
      const hits = resolved.hits;
      const cover = closestCoverHit(this.coverForRay(origin,dir,maxDistance), origin, dir, maxDistance, rayBox);
      const firstBody = selectBodyPenetrationHits(contacts, maxDistance, Infinity)[0];
      if (cover?.box.environmentId && this.environmentWalls.has(cover.box.environmentId) &&
          (!firstBody || firstBody.t >= cover.distance)) {
        this.damageEnvironmentWall(cover.box.environmentId, this.eff.damage);
        return null;
      }
      // The escort cart is an opaque, non-friendly objective collider. Player
      // fire must not damage it; the shared cart cover box absorbs the shot.
      this.damageLocalBallisticCover(origin,dir,maxDistance,this.eff.coverPenetration??0,this.eff.damage,
        resolved.stoppedAt);
      let firstVictim: Combatant | null = null;
      let refundedRailShot=false;
      for (const hit of hits) {
        const victim = hit.target;
        if (hit.protected) { this.hitMarkerAt = performance.now(); break; }
        if (hit.shield) {
          const next = hitRiotShield(victim.riotShieldHp ?? RIOT_SHIELD_HP,
            victim.riotShieldReadyAt ?? 0, this.eff.damage * hit.damageScale, performance.now());
          victim.riotShieldHp = next.hp; victim.riotShieldReadyAt = next.readyAt;
          this.sound.play("melee_hit", { volume: .45 });
          break;
        }
        const base = this.eff.damage * damageMultiplier * (hit.head ? headshotMult : 1);
        const damage = damageAtRange(base, hit.t, this.eff.range, this.eff) * hit.damageScale;
        const willKill = victim.health - damage <= 0 && victim.alive;
        this.applyDamageLocal(victim, damage, hit.head);
        this.igniteDragonBreath(victim);
        if(hit.head&&!refundedRailShot&&this.weaponId==="wonder_phasebreaker"){
          const rail=weaponById(this.weaponId),state=this.wonderStates.get(rail.id);
          if(state&&rail.wonder){
            const next=refundWonderCharge(state,rail.wonder,performance.now());
            this.wonderStates.set(rail.id,next);
            this.ammoInMag=next.charges;this.wonderAmmoInMag=next.charges;
            refundedRailShot=true;
          }
        }
        if (!firstVictim) firstVictim = victim;
        this.hitMarkerAt = performance.now();
        if (hit.head) this.headshotMarkerAt = performance.now();
        if (!willKill && performance.now() - this.lastHitSoundAt > 60) {
          this.lastHitSoundAt = performance.now();
          this.sound.play("hit_marker", { volume: .5 });
        }
        if (this.matchEnded) break;
      }
      return firstVictim;
    }
    let nearest: { c: Combatant; t: number; head: boolean; shield?:boolean } | null = null;
    for (const c of this.combatants.values()) {
      if (!c.alive) continue;
      if (!isFreeForAllMode(this.opts.mode) && c.team === this.opts.team) continue;
      const panel=rayRiotShield(origin,dir,c);
      if(panel!==null&&panel<=maxWeaponHitRange(this.eff.range,this.eff)&&(!nearest||panel<nearest.t))nearest={c,t:panel,head:false,shield:true};
      const hit = rayCombatantHit(origin, dir, c.pos);
      if (hit && hit.t <= maxWeaponHitRange(this.eff.range, this.eff)) {
        if (!nearest || hit.t < nearest.t) nearest = { c, t: hit.t, head: hit.head };
      }
    }
    // First hit on destructible cover absorbs the bullet (even the fatal bullet).
    const firstCover = closestCoverHit(this.coverForRay(origin,dir,this.eff.range * 1.6), origin, dir, this.eff.range * 1.6, rayBox);
    if (firstCover?.box.environmentId && this.environmentWalls.has(firstCover.box.environmentId) &&
        (!nearest || nearest.t >= firstCover.distance)) {
      this.damageEnvironmentWall(firstCover.box.environmentId, this.eff.damage);
      return null;
    }
    // cover blocking
    let blockedT = Infinity;
    for (const cov of this.coverAlong(origin,[origin[0]+dir[0]*this.eff.range,origin[1]+dir[1]*this.eff.range,origin[2]+dir[2]*this.eff.range],2)) {
      const t = rayBox(origin, dir, cov.pos, cov.size);
      if (t !== null && t < blockedT) blockedT = t;
    }
    // The cart is represented by the same opaque collision box as its visible
    // model; only hostile AI is allowed to damage it.
    // Ordinary calibers still crack, splinter or mark the first tagged panel,
    // even when they have no penetration budget at all.
    this.damageLocalBallisticCover(origin,dir,maxWeaponHitRange(this.eff.range,this.eff),0,this.eff.damage,
      nearest&&nearest.t<blockedT?nearest.t:Infinity);
    if (nearest && nearest.t < blockedT) {
      // Round 20h: Check bot spawn protection — skip damage if protected.
      if (nearest.c.spawnProtectedUntil && nearest.c.spawnProtectedUntil > Date.now()) {
        // Show a "shield" hit marker but no damage.
        this.hitMarkerAt = performance.now();
        return null;
      }
      if(nearest.shield){
        const next=hitRiotShield(nearest.c.riotShieldHp??RIOT_SHIELD_HP,
          nearest.c.riotShieldReadyAt??0,this.eff.damage,performance.now());
        nearest.c.riotShieldHp=next.hp;nearest.c.riotShieldReadyAt=next.readyAt;
        this.sound.play("melee_hit",{volume:.45});return null;
      }
      const baseDmg = this.eff.damage * damageMultiplier * (nearest.head ? headshotMult : 1);
      const dmg = damageAtRange(baseDmg, nearest.t, this.eff.range, this.eff);
      const willKill = nearest.c.health - dmg <= 0 && nearest.c.alive;
      this.applyDamageLocal(nearest.c, dmg, nearest.head);
      this.igniteDragonBreath(nearest.c);
      if (usesBoltCharges(this.weaponId) && this.getCurrentAttachments().barrel === "barrel_poison" && nearest.c.alive) {
        this.poisonByVictim.set(nearest.c.id, { expiresAt: performance.now() + 4000, tickAt: performance.now() + 500, weaponId: this.weaponId });
      }
      this.hitMarkerAt = performance.now();
      if (nearest.head) this.headshotMarkerAt = performance.now(); // Round 20g: headshot marker
      // Hit-marker / melee-hit SFX (throttled — auto weapons can hit many times per second).
      // Melee weapons play a meaty thwack; guns play the soft ding. Killing hits
      // are handled downstream by applyDamageLocal (which plays the kill chime).
      if (!willKill && performance.now() - this.lastHitSoundAt > 60) {
        this.lastHitSoundAt = performance.now();
        if (isMelee) this.sound.play("melee_hit", { volume: 0.7 });
        else this.sound.play("hit_marker", { volume: 0.5 });
      }
      return nearest.c;
    }
    return null;
  }

  // Launchers have their own signature even if catalogued as a sidearm.
  private weaponSoundCategory(weaponId: string): WeaponSoundCategory {
    if (weaponById(weaponId).explosive) return "launcher";
    return weaponById(weaponId).category;
  }

  /** Plays weapon-identifiable enemy gunfire for both local bots and the
   *  multiplayer shotFx event. Distance shapes loudness and high-frequency
   *  loss; stereo pan indicates which side the shot came from. */
  private playEnemyFireSound(shooterPos: Vec3, weaponId: string, suppressed: boolean, shotDir?: Vec3) {
    const dx = shooterPos[0] - this.pos.x;
    const dy = shooterPos[1] - this.pos.y;
    const dz = shooterPos[2] - this.pos.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance >= 90) return;
    // Player right vector projected onto XZ (yaw=0 looks toward +Z).
    const horizontal = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / horizontal;
    this.weaponAudio.play(this.weaponSoundCategory(weaponId), {
      weaponId,
      suppressed,
      distance,
      pan,
      environment: weaponAcousticSpace(this.map.id),
      volume: 0.92,
    });
    // Supersonic near-miss: the bullet passed within arm's reach of the player.
    if (shotDir && !suppressed) this.playNearMissWhiz(shooterPos, shotDir);
  }

  /** Bullet crack/whiz when an incoming round passes close to the player's head. */
  private playNearMissWhiz(shooterPos: Vec3, dir: Vec3) {
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const ux = dir[0] / len, uy = dir[1] / len, uz = dir[2] / len;
    // Chest height is a better acoustic reference than the player's feet.
    const ox = this.pos.x - shooterPos[0];
    const oy = this.pos.y + EYE_HEIGHT * 0.8 - shooterPos[1];
    const oz = this.pos.z - shooterPos[2];
    const along = ox * ux + oy * uy + oz * uz;
    if (along <= 0.5 || along > 70) return; // behind the muzzle or beyond earshot
    const miss = Math.hypot(ox - ux * along, oy - uy * along, oz - uz * along);
    if (miss < 2.6) this.sound.playBulletWhiz(miss);
  }

  /** Offline Most Wanted: bank the kill on the KILLER and keep the mark live.
   *  The mode scores per operative, so what matters is who got the kill, not
   *  which side of the lobby they were assigned to. */
  private offlineBountyCandidates(): BountyCandidate[] {
    const candidates: BountyCandidate[] = [
      { id: this.selfId, score: this.bountyPoints, alive: this.alive },
    ];
    for (const c of this.combatants.values()) {
      if (c.id !== this.selfId) candidates.push({ id: c.id, score: c.score ?? 0, alive: c.alive });
    }
    return candidates;
  }

  private awardLocalBounty(killerId: string, victimId: string, preKillCandidates?: readonly BountyCandidate[]) {
    const now = Date.now();
    const award = bountyAward(
      this.bountyState, killerId, victimId, now, this.opts.bountyRules ?? "standard",
      preKillCandidates ?? this.offlineBountyCandidates(),
    );
    this.bountyState = award.state;
    if (killerId === this.selfId) this.bountyPoints += award.points;
    else {
      const killer = this.combatants.get(killerId);
      // Most Wanted standings are points, never a kill tally with points added.
      if (killer) killer.score = (killer.score ?? 0) + award.points;
    }
    this.bountyState = bountyReconcile(this.bountyState, this.offlineBountyCandidates(), now);
  }

  private applyDamageLocal(victim: Combatant, damage: number, head: boolean, sourceWeaponId = this.weaponId, directLethal=false) {
    if (!victim.alive || (victim.spawnProtectedUntil ?? 0) > Date.now()) return;
    // Remember the player's meaningful non-lethal contributions so a
    // friendly offline bot finishing the same enemy can award an assist.
    if (!this.opts.online && victim.team !== this.opts.team &&
        (this.opts.mode==="tdm"||this.opts.mode==="killconfirmed"||this.opts.mode==="ctf"||this.opts.mode==="survival")) {
      const now=performance.now();
      const old=this.offlineAssistDamage.get(victim.id);
      this.offlineAssistDamage.set(victim.id,accumulateDamageContribution(old,damage,victim.health,now));
    }
    if(victim.ai && victim.team!==this.opts.team){
      victim.ai.lastAlert=botRememberHit(this.selfId,[this.pos.x,this.pos.y,this.pos.z],performance.now());
      victim.ai.nextDecisionAt=0;
    }
    if(this.opts.mode==="survival"&&victim.isBot&&!this.opts.online){
      damage=applyDamageFactors(damage,survivalOutgoingMultiplier(this.survivalUpgradeRanks,{
        headshot:head,
        distance:Math.hypot(this.pos.x-victim.pos[0],this.pos.z-victim.pos[2]),
        boss:!!victim.bossMaxHealth,aiming:this.aiming,
        healthFraction:this.health/MAX_HEALTH,
        sinceKillMs:performance.now()-this.survivalLastKillAt,
        sinceHeadshotKillMs:performance.now()-this.survivalLastHeadshotKillAt,
      }));
    }
    if(directLethal)damage=tacticalDirectDamage(damage,victim.health,!!victim.bossMaxHealth);
    if(this.opts.mode==="survival"&&victim.isBot&&!this.opts.online&&sourceWeaponId!==LAVA_DEATH_SOURCE)
      damage=applyDamageFactors(damage,survivalFrontalArmor(victim.survivalRole,victim.yaw,victim.pos,[this.pos.x,this.pos.y,this.pos.z],head));
    const healthResult = resolveHealthDamage(victim.health, damage, victim.alive);
    victim.health = healthResult.health;
    if (healthResult.killed) {
      const bountySnapshot = this.opts.mode === "bounty" ? this.offlineBountyCandidates() : undefined;
      if(sourceWeaponId==="wonder_deadlock"&&this.wonderModuleId==="tag_relay"){
        const expire=this.smartTags.get(victim.id)??0;
        if(expire>performance.now()){
          const match=[...this.combatants.values()].find(c=>c.alive&&c.id!==victim.id&&
            (isFreeForAllMode(this.opts.mode)||c.team!==this.opts.team)&&
            Math.hypot(c.pos[0]-victim.pos[0],c.pos[2]-victim.pos[2])<12&&
            this.hasLineOfSight(victim.pos,[c.pos[0],c.pos[1]+1,c.pos[2]]));
          if(match)this.smartTags.set(match.id,performance.now()+SMART_TAG_MS);
        }
      }
      const dot=this.poisonByVictim.get(victim.id);
      if(dot?.weaponId==="wonder_corrosion"&&this.wonderModuleId==="spore_relay"){
        for(const other of this.combatants.values())if(other.alive&&other.id!==victim.id&&
          (isFreeForAllMode(this.opts.mode)||other.team!==this.opts.team)&&
          Math.hypot(other.pos[0]-victim.pos[0],other.pos[2]-victim.pos[2])<=3.5&&
          this.hasLineOfSight(victim.pos,[other.pos[0],other.pos[1]+1,other.pos[2]]))
            this.poisonByVictim.set(other.id,{expiresAt:performance.now()+1800,tickAt:performance.now()+CORROSION_TICK_MS,
              weaponId:"wonder_corrosion",ownerId:this.selfId,damagePerTick:(dot.damagePerTick??2)*.4});
      }
      if(sourceWeaponId===this.wonderWeaponId && this.wonderKillEffectId)this.showWonderBurst(victim.pos,this.wonderKillEffectId);
      this.offlineAssistDamage.delete(victim.id);
      victim.alive = false;
      this.dropOfflineFrontierLoadout(victim);
      // Do not resurrect the burn overlay on a respawn or leave it on a
      // falling corpse after Dragon's Breath finishes the target.
      this.localBurning.delete(victim.id);
      this.poisonByVictim.delete(victim.id);
      victim.deaths += 1;
      if (isFreeForAllMode(this.opts.mode)||victim.team!==this.opts.team)
        this.recordOrbitalKill(victim.pos,[this.pos.x,this.pos.y,this.pos.z]);
      this.releaseOrbitalBotWeapon(victim);
      if (this.opts.mode === "ctf") this.dropOfflineCtfCarrier(victim.id, [...victim.pos] as Vec3);
      if (this.opts.mode !== "killconfirmed" && this.opts.mode !== "ctf" && this.opts.mode !== "bounty") victim.score = victim.kills;
      if (this.opts.mode === "bounty") this.awardLocalBounty(this.selfId, victim.id, bountySnapshot);
      this.kills += 1;
      this.headshots += head ? 1 : 0;
      if(this.opts.mode==="survival"){
        const selfRevived=this.survivalDowned;
        if(selfRevived){
          this.survivalDowned=false;
          this.survivalDownedUntil=0;
          this.health=SURVIVAL_SELF_REVIVE_HP;
          this.currentSlot="primary";
          this.equipWeapon(equippedWeapon({
            id: this.primaryWeaponId, attachments: attachmentMap(this.opts.loadout.attachments),
            slot: "primary", ammoInMag: this.primaryAmmoInMag,
          }));
          this.refillAmmoOnRespawn();this.buildViewmodel();
        }
        const reward=survivalKillReward(this.survivalUpgradeRanks,head);
        if(!selfRevived)this.health=Math.min(MAX_HEALTH,this.health+reward.health);
        if(weaponById(this.weaponId).category!=="melee"){
          this.ammoInMag=Math.min(this.eff.magSize,this.ammoInMag+reward.ammo);
          this.saveAmmoToSlot(this.currentSlot);
        }
        this.survivalLastKillAt=performance.now();
        if(head)this.survivalLastHeadshotKillAt=this.survivalLastKillAt;
      }
      // Offline: only a Scavenger player's kills create private ammo packs.
      if (shouldCreateScavengerDrop(this.selfId, victim.id, this.activePerkId)) {
        this.spawnScavengerPickup(`offline_ammo_${victim.id}_${Date.now()}`,
          [victim.pos[0], victim.pos[1] + 0.16, victim.pos[2]], Date.now() + SCAVENGER_DROP_LIFETIME_MS);
      }
      // Attribute this kill to the weapon the local player was holding. Critical
      // for Gun Game (where the player cycles through every progression weapon):
      // per-weapon skin challenges (Breacher, Longshot, etc.) read this map to
      // progress on the weapon actually used, not the match-start weapon.
      if (!this.opts.firingRange && sourceWeaponId !== "equipment_frag") this.recordPerWeaponKill(sourceWeaponId, head, victim);
      if (this.opts.mode === "ctf" && (this.opts.team === "red" || this.opts.team === "blue") &&
        isFlagDefenseKill(flagAtHome(this.ctfFlags[this.opts.team]), victim.pos, ctfHome(this.opts.team, this.map.id))) this.defenseKills++;
      if (this.opts.mode === "tdm") this.teamScores[this.opts.team as "red" | "blue"] += 1;
      if (this.opts.mode === "killconfirmed") this.dropLocalKillConfirmedTag(victim.id, victim.team, victim.pos);
      // Trigger the death animation (fall forward over ~900ms) before the
      // scheduleRespawn hides the mesh.
      victim.deathAnimAt = performance.now();
      victim.deathAnimDur = 800 + Math.random() * 250;
      // Kill confirmation SFX (slightly different pitch for headshots).
      if (head) this.sound.play("headshot", { volume: 0.8 });
      this.sound.play("kill", { volume: 0.6 });
      this.weaponAudio.playElimination(head);
      this.lastElimination = { at: performance.now(), victim: victim.name, headshot: head };
      this.sound.play("death", { volume: 0.5 });
      // Record the victim's difficulty for rewards scaling. Offline, all victims
      // are bots (no human opponents), so we read the bot's resolved difficulty.
      const diff: KillDifficulty = victim.ai?.difficulty ?? "normal";
      this.killDifficulties.push(diff);
      const entry: KillFeedEntry = {
        killer: this.opts.playerName, victim: victim.name, weapon: sourceWeaponId, headshot: head,
        killerTeam: this.opts.team as string, victimTeam: victim.team, botDifficulty: diff,
      };
      this.killFeed.unshift(entry);
      if (this.killFeed.length > 6) this.killFeed.pop();
      this.opts.onKillFeed(entry);
      this.registerPlayerKill();
      // Gun Game: advance the local player's tier on each kill. If they were
      // already on the final weapon (the knife), this kill wins the match.
      if (this.opts.mode === "gungame") {
        const won = this.advanceLocalGungameTier();
        if (won) { this.finalizeMatchLocal(); return; }
      }
      this.scheduleRespawn(victim);
      this.checkWin();
    }
  }

  // Resolve the per-match Gun Game weapon list from the TYPE progression.
  // For each type slot (sidearm, smg, shotgun, etc.), pick a random weapon of
  // that category from the catalog. Avoids repeats within the match where
  // possible. Only ONE melee slot exists (the last tier).
  private resolveGungameWeaponsLocal(): string[] {
    return buildGunGameWeapons(this.opts.gungamePreset, this.opts.gungameMultiplier);
  }

  // Offline Gun Game resolves the same shared attachment kit the server does.
  private resolveGungameAttachmentsLocal(weapons: readonly string[]) {
    return buildGunGameAttachments(weapons);
  }

  // Equip the weapon of Gun Game tier `index`.
  //
  // One implementation for every caller (offline advance, match start, and the
  // server's gungameProgress). The tier is a primary slot whose attachments come
  // from the shared per-match kit, and it goes through the same equip funnel as a
  // loadout swap — which is what resets the outgoing weapon's runtime state
  // (alternate fire, bolt chamber, bursts, reload) that a bare `weaponId =`
  // assignment used to leave behind.
  private equipGungameTier(index: number, serverWeaponId?: string): void {
    const tierId = serverWeaponId ?? this.gungameWeapons[index] ?? this.gungameWeapons[0];
    this.equipWeapon(equippedWeapon({
      id: tierId,
      attachments: this.gungameAttachments[tierId] ?? NO_ATTACHMENTS,
      slot: "primary",
      ammoInMag: isThrowingKnife(tierId) ? this.throwingKnifeState.charges : undefined,
    }));
  }

  // Advance the local player's Gun Game tier after a kill. Returns true if the
  // player was already on the final tier (the knife) — meaning this kill wins
  // the match.
  private advanceLocalGungameTier(): boolean {
    const last = this.gungameWeapons.length - 1;
    if (canCompleteGunGame(this.gungameIndex, this.gungameWeapons, this.weaponId)) return true;
    // One authority (stage D): online, the server advances progression and sends
    // gungameProgress. A client that also advanced itself could run a tier ahead
    // of the weapon the server scores shots with — the "hit but no damage"
    // symptom. Offline the engine is the only authority.
    if (!this.opts.online) {
      this.gungameIndex = Math.min(last, this.gungameIndex + 1);
      this.equipGungameTier(this.gungameIndex);
    }
    // ---- Play the weapon-swap animation + SFX on tier-up ----
    this.startWeaponSwapVisual();
    this.sound.play("swap", { volume: 0.5 });
    // The outgoing tier holsters before the new model is drawn.
    return false;
  }

  // Advance a (non-self) combatant's Gun Game tier after a kill they earned.
  // Returns true if they were on the final tier (this kill wins for them).
  private advanceCombatantGungameTier(c: Combatant): boolean {
    const last = this.gungameWeapons.length - 1;
    const idx = c.gungameIndex ?? 0;
    if (canCompleteGunGame(idx, this.gungameWeapons, c.weaponId)) return true;
    c.gungameIndex = Math.min(last, idx + 1);
    c.weaponId = this.gungameWeapons[c.gungameIndex];
    if (c.ai) { c.ai.ammoInMag = weaponById(c.weaponId).stats.magSize; c.ai.knifeNextAt = 0; c.ai.reloadingUntil = 0; }
    return false;
  }

  private registerPlayerKill() {
    const now = performance.now();
    // Refresh the full five-second grace period with each elimination.
    // Ten kills can span nine successive five-second intervals.
    this.killChain = advanceKillChain(this.killChain, now);
    this.currentNoDeathStreak++;
    this.maxNoDeathStreak = Math.max(this.maxNoDeathStreak, this.currentNoDeathStreak);
    this.recentKills = this.recentKills.filter(t => now - t <= 5000);
    this.recentKills.push(now);
    const streak = this.killChain.count;
    // Track the match-high streak for the new tiered achievements
    // (Triple Threat / Killstreak King / Untouchable Force). Updated every
    // kill so it captures streaks of any length, not just the multikill
    // thresholds below.
    if (streak > this.bestStreak) this.bestStreak = streak;
    const tiers: { threshold: number; label: string; color: string; icon: string }[] = [
      { threshold: 2, label: "DOUBLE KILL", color: "#22c55e", icon: "x2" },
      { threshold: 3, label: "TRIPLE KILL", color: "#06b6d4", icon: "x3" },
      { threshold: 4, label: "OVERKILL", color: "#a855f7", icon: "x4" },
      { threshold: 5, label: "KILLTACULAR", color: "#f59e0b", icon: "x5" },
      { threshold: 6, label: "KILLTASTROPHE", color: "#ef4444", icon: "x6" },
      { threshold: 8, label: "UNSTOPPABLE", color: "#ec4899", icon: "∞" },
    ];
    let callout: typeof tiers[number] | null = null;
    for (const t of tiers) if (streak >= t.threshold) callout = t;
    if (callout) {
      if (streak === 2) this.multikillsCount += 1;
      this.lastKillstreak = { at: now, label: callout.label, color: callout.color, icon: callout.icon };
    }
  }

  // Attribute a kill (and optionally a headshot) to the weapon the local player
  // was holding when the kill was scored. Used by the per-weapon challenge
  // progression (Breacher, Longshot, etc.) — especially in Gun Game, where the
  // player cycles through every weapon in GUN_GAME_PROGRESSION. Called from the
  // offline kill path (applyDamageLocal) and the online "hit" S2C handler.
  private recordPerWeaponKill(weaponId: string, headshot: boolean, victim?: Combatant) {
    const entry = this.perWeaponKills.get(weaponId);
    if (entry) {
      entry.kills += 1;
      if (headshot) entry.headshots += 1;
    } else {
      this.perWeaponKills.set(weaponId, { kills: 1, headshots: headshot ? 1 : 0 });
    }
    // Temporary Reaper kills earn their unique achievement, not regular
    // Armory challenge or permanent weapon mastery progression.
    if(weaponId===ORBITAL_REAPER_ID)return;
    // Count only attachments mounted on the weapon credited for the elimination.
    // Gun Game tiers carry the match's SHARED kit, not a personal build, so their
    // attachments never advance personal mastery or attachment challenges.
    if (weaponId === this.weaponId && this.opts.mode !== "gungame") {
      for (const attachmentId of Object.values(this.getCurrentAttachments())) {
        if (attachmentId) this.perAttachmentKills.set(attachmentId, (this.perAttachmentKills.get(attachmentId) ?? 0) + 1);
      }
    }
    // Applied at elimination, including online kills acknowledged by the server.
    const actions = this.perWeaponActions.get(weaponId) ?? {};
    const bump = (metric: WeaponConditionMetric) => { actions[metric] = (actions[metric] ?? 0) + 1; };
    if (weaponId === this.weaponId) {
      const currentWeapon = weaponById(weaponId);
      if (recordMagazineKill(this.magazineKillsByWeapon, weaponId, currentWeapon.category === "lmg"))
        bump("double_kills_without_reload");
      const slots = weaponAttachmentSlots(currentWeapon);
      const atts = this.getCurrentAttachments();
      // Gun Game deliberately does not auto-award no-attachment challenges:
      // its kit is shared by the lobby rather than chosen by the player.
      if (slots.length > 0 && this.opts.mode !== "gungame") {
        if (slots.every(slot => !atts[slot])) bump("bare_kills");
        if (slots.every(slot => !!atts[slot])) bump("fully_equipped_kills");
      }
      if (this.aiming) bump("ads_kills");
      else bump("hipfire_kills");
      if (!this.onGround) bump("airborne_kills");
      if (this.getCurrentAttachments().barrel === "barrel_suppressor") bump("suppressed_kills");
      if (this.health <= 35) bump("critical_health_kills");
      if (performance.now() - this.lastPlayerRespawnAt <= 10000) bump("comeback_kills");
    }
    if (victim) {
      const distance = Math.hypot(victim.pos[0] - this.pos.x, victim.pos[2] - this.pos.z);
      if (distance <= 10) bump("close_range_kills");
      if (distance >= 35) bump("long_range_kills");
    }
    if (this.recentKills.some(t => performance.now() - t < 5000)) bump("multikill_kills");
    this.perWeaponActions.set(weaponId, actions);
    // The P-9 is part of Bulwark: its kills ALSO speed up shield repair.
    if(this.riotShieldReadyAt>0){
      const next=accelerateRiotShield(this.riotShieldHp,this.riotShieldReadyAt,performance.now());
      this.riotShieldHp=next.hp;this.riotShieldReadyAt=next.readyAt;
    }
    if (!weaponById(weaponId).wonder) {
      for (const [id, state] of this.wonderStates) {
        const rules = weaponById(id).wonder;
        if (rules) this.wonderStates.set(id, accelerateWonderCharge(state, {...rules,rechargeMs:rules.rechargeMs*wonderModuleEffects(id,this.wonderModuleId).rechargeMul}, performance.now()));
      }
    }
  }

  private scheduleRespawn(c: Combatant) {
    if(!c.alive && c.perkId==="explonando")
      this.placeDeathBomb("bot_death_"+c.id+"_"+Date.now(),[...c.pos],
        Date.now()+EXPLO_FUSE_MS,true,c.id,c.team);
    // In survival, dead bots stay dead until the next wave resets them.
    if (this.opts.mode === "survival") return;
    setTimeout(() => {
      if (this.disposed || this.matchEnded) return;
      const movingTarget = this.opts.firingRange
        ? RANGE_MOVING_TARGETS.find(target => c.id === "range_mover_" + target.id) : undefined;
      const sp = movingTarget ? movingRangeTargetPosition(movingTarget, this.rangeTimeSec)
        : this.opts.firingRange ? c.pos : this.pickSpawn(c.team);
      this.offlineAssistDamage.delete(c.id);
      c.pos = sp; c.health = MAX_HEALTH; c.alive = true;
      if(c.ai){c.ai.lastSighting=null;c.ai.lastAlert=null;c.ai.investigationLookAt=null;c.ai.targetId=null;
        this.botTacticalAdsBlockedUntil.delete(c.id);
        const state=this.botTacticalState.get(c.id);
        if(state){state.charges=equipmentById(state.id).charges;state.rechargeAt=0;state.nextAt=performance.now()+3500+Math.random()*2500;}
        this.botFlashUntil.delete(c.id);
      }
      // Round 20h: Bot spawn protection — 2.5s immunity so bots don't get
      // spawn-killed. The shield mesh shows while active.
      c.spawnProtectedUntil = this.opts.firingRange ? 0 : Date.now() + 2500;
      // Clear the death animation so the mesh renders normally after respawn.
      c.deathAnimAt = 0;
      c.deathAnimDur = 0;
      if (c.parts) resetThirdPersonDeathPose(c.parts);
      c.deathPoseStart = undefined;
      if (c.group) {
        c.group.rotation.x = 0;
        c.group.rotation.z = 0;
        // Bug 3 fix: clear the death-anim Y offset (position.y was sunk by ease * 0.4).
        c.group.position.y = c.pos[1];
        // Bug 3 fix: visible immediately on respawn (don't wait for next mesh sync frame).
        c.group.visible = true;
      }
      // Bug 3 fix: name sprite + health bar visible immediately too.
      if (c.nameSprite) c.nameSprite.visible = true;
      if (c.healthBar) c.healthBar.visible = this.showHealthBars;
      if (c.healthBarBg) c.healthBarBg.visible = this.showHealthBars;
    }, this.opts.firingRange ? 900 : RESPAWN_DELAY_MS);
  }

  // --- Kill Confirmed dogtags (server-synced online, simulated offline) ---
  private addKillConfirmedTag(tag: KillConfirmedTag) {
    if (this.kcTags.has(tag.id)) return;
    const group = new THREE.Group();
    const tint = tag.victimTeam === "red" ? 0xff4757 : 0x22d3ee;
    const pendant = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.92 })
    );
    pendant.rotation.z = Math.PI / 4;
    group.add(pendant);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.53, 0.035, 5, 20),
      new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.7 })
    );
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    group.position.set(tag.pos[0], tag.pos[1] + 1, tag.pos[2]);
    this.scene.add(group);
    this.kcTags.set(tag.id, { tag, mesh: group });
  }
  private removeKillConfirmedTag(id: string) {
    const item = this.kcTags.get(id);
    if (!item) return;
    this.scene.remove(item.mesh);
    item.mesh.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      const material = obj.material;
      if (Array.isArray(material)) material.forEach(m => m.dispose());
      else material.dispose();
    });
    this.kcTags.delete(id);
  }
  private syncKillConfirmedTags(tags: KillConfirmedTag[]) {
    const ids = new Set(tags.map(t => t.id));
    for (const id of [...this.kcTags.keys()]) if (!ids.has(id)) this.removeKillConfirmedTag(id);
    for (const tag of tags) this.addKillConfirmedTag(tag);
  }
  private dropLocalKillConfirmedTag(victimId: string, victimTeam: string, pos: Vec3) {
    if (this.opts.mode !== "killconfirmed" || (victimTeam !== "red" && victimTeam !== "blue")) return;
    this.addKillConfirmedTag({
      id: "offline-tag-" + (++this.kcNextTagId),
      victimId, victimTeam, pos: [...pos] as Vec3,
      expiresAt: killConfirmedTagExpiresAt(Date.now(), KC_TAG_LIFETIME_MS),
    });
  }
  private animateKillConfirmedTags(now: number) {
    for (const item of this.kcTags.values()) {
      item.mesh.position.y = item.tag.pos[1] + 1 + Math.sin(now * 0.004 + item.tag.pos[0]) * 0.14;
      item.mesh.rotation.y += 0.012;
    }
  }
  private collectOfflineKillConfirmedTags() {
    const now = Date.now();
    for (const [id, item] of this.kcTags) {
      if (now >= item.tag.expiresAt) { this.removeKillConfirmedTag(id); continue; }
      const candidates: { id: string; team: string; pos: Vec3; c?: Combatant }[] = [];
      if (this.alive) candidates.push({ id: this.selfId, team: this.opts.team as string, pos: [this.pos.x, this.pos.y, this.pos.z] });
      for (const c of this.combatants.values()) if (c.alive && c.isBot) candidates.push({ id: c.id, team: c.team, pos: c.pos, c });
      for (const player of candidates) {
        if (player.team !== "red" && player.team !== "blue") continue;
        if (Math.hypot(player.pos[0] - item.tag.pos[0], player.pos[2] - item.tag.pos[2]) > KC_PICKUP_RADIUS) continue;
        if (Math.abs(player.pos[1] - item.tag.pos[1]) > 2.6) continue;
        const action = player.team === item.tag.victimTeam ? "deny" : "confirm";
        this.removeKillConfirmedTag(id);
        if (action === "confirm") {
          if (player.id === this.selfId) this.confirmations++;
        } else if (player.id === this.selfId) this.denials++;
        const earnsPoint = killConfirmedPickupPoints(action, this.denialScoreEnabled) === 1;
        if (earnsPoint) {
          this.teamScores[player.team as "red" | "blue"]++;
          if (player.c) player.c.score++;
        }
        if (player.id === this.selfId) this.tagNotice = { action, at: performance.now() };
        if (earnsPoint) this.checkWin();
        break;
      }
      if (this.matchEnded) return;
    }
  }

  private checkWin() {
    if (this.opts.firingRange || this.matchEnded) return;
    if (this.opts.mode === "survival") return; // endless — game over handled on reinforcement depletion
    if (this.scoreLimit <= 0) return; // time-only match
    // Round 20: Gun Game win condition is handled by advanceLocalGungameTier()
    // (reach the final melee tier + get a kill = win). Do NOT check scoreLimit
    // here — the total kill count can exceed the progression length (due to
    // deaths/respawns or bot kills) without the player reaching the final tier.
    if (this.opts.mode === "gungame") return;
    if (this.scoreLimit <= 0) return; // 0 means no score limit
    if (this.opts.mode === "bounty") {
      // Bounty points, not kills: the player or a bot can win the match.
      let best = this.bountyPoints;
      for (const c of this.combatants.values()) best = Math.max(best, c.score ?? 0);
      if (best >= this.scoreLimit) this.finalizeMatchLocal();
    } else if (this.opts.mode === "ffa") {
      if (this.kills >= this.scoreLimit) this.finalizeMatchLocal();
    } else {
      if (this.teamScores.red >= this.scoreLimit || this.teamScores.blue >= this.scoreLimit) this.finalizeMatchLocal();
    }
  }

  // The score is final; continue rendering the decisive action without
  // processing movement, shots, bot AI, pickups or any new scoring.
  private beginMatchFinale(): void {
    this.matchEnded = true;
    this.finaleStartedAt = performance.now();
    this.finaleDeathAges.clear();
    for (const combatant of this.combatants.values()) {
      if (combatant.alive || !combatant.deathAnimAt || !combatant.deathAnimDur) continue;
      const age = this.finaleStartedAt - combatant.deathAnimAt;
      if (age >= 0 && age <= MATCH_FINALE_RECENT_DEATH_MS)
        this.finaleDeathAges.set(combatant.id, age);
    }
    this.mouseDown = false;
    this.touchFiring = false;
    this.burstShotsLeft = 0; this.fanHammerBurstActive = false;
  }

  private deliverMatchEnd(result: MatchEndResult) {
    const payload: MatchEndResult = { matchRunId: this.matchRunId, ...result };
    this.matchFinishingLabel = payload.won ? "VICTORY" : "MATCH COMPLETE";
    this.emitHud(performance.now()); // Final standings are available before the results screen.
    this.finaleTimer = setTimeout(() => {
      this.finaleTimer = null;
      if (!this.disposed) this.opts.onMatchEnd(payload);
    }, MATCH_FINALE_DURATION_MS);
  }

  private finalizeMatchLocal() {
    if (this.matchEnded) return;
    if(this.operation&&this.operation.status==="active")this.operation={...this.operation,status:"failed"};
    this.beginMatchFinale();
    const isSurvival = this.opts.mode === "survival";
    const objectiveScore = this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.opts.mode === "bounty" ? this.bountyPoints : this.kills;
    // Build standings. CRITICAL: filter out any combatant whose id matches
    // this.selfId BEFORE adding the self entry — otherwise the player appears
    // twice in the standings (showing up as both 1st and 2nd place in the
    // results screen). This can happen if a bot was mis-seeded with the self id
    // or if the combatants map was populated from an online snapshot that
    // included the local player.
    const others = [...this.combatants.values()].filter((c) => c.id !== this.selfId);
    const standings = [...others, {
      id: this.selfId, name: this.opts.playerName, team: this.opts.team as string,
      kills: this.kills, deaths: this.deaths, score: isSurvival ? this.survivalWave : objectiveScore, isBot: false,
    }].map((c) => ({ id: c.id, name: c.name, team: c.team, kills: c.kills, deaths: c.deaths,
      assists:c.id===this.selfId?this.assists:0,
      score:this.opts.mode === "bounty" ? (c.id === this.selfId ? this.bountyPoints : c.score ?? 0)
        : (c.score ?? c.kills)+(c.id===this.selfId && this.opts.mode!=="ctf" && this.opts.mode!=="killconfirmed"?this.assists:0), isBot: c.isBot }))
      .sort((a, b) => b.score - a.score || b.kills - a.kills);
    const placement = standings.findIndex((s) => s.id === this.selfId) + 1;
    // Win detection: FFA and Gun Game are both free-for-all — the player wins
    // if they're at the top of the standings (or reached the score limit / final
    // gun-game tier). Previously gungame fell through to the team-score branch
    // which is always false for FFA-style modes, so the player could never
    // "win" a Gun Game match (Win Rate stayed 0%).
    const isFfaStyle = isFreeForAllMode(this.opts.mode);
    const ownTeam = this.opts.team as "red" | "blue";
    const otherTeam = ownTeam === "red" ? "blue" : "red";
    const won = this.operation ? this.operation.status==="won" : isSurvival ? (this.survivalTier==="default" && this.getSurvivalClearedWaves()>=30)
      : this.opts.mode === "killconfirmed" ? this.teamScores[ownTeam] > this.teamScores[otherTeam]
      : isFfaStyle ? (standings[0]?.id === this.selfId)
      : (this.teamScores[this.opts.team as "red" | "blue"] >
         this.teamScores[this.opts.team === "red" ? "blue" : "red"]);
    // End-of-match SFX: victory fanfare or defeat tone.
    this.sound.play(won ? "match_win" : "match_lose", { volume: 0.9 });
    const durationSec = Math.max(0, Math.round((performance.now() - this.matchStartedAt) / 1000));
    this.deliverMatchEnd({
      kills: this.kills, deaths: this.deaths, headshots: this.headshots, assists:this.assists, won, score: isSurvival ? this.survivalWave : objectiveScore, mode: this.opts.mode, mapId: this.opts.mapId, timeOfDay: this.timeOfDay, standings,
      durationSec, completed: true, placement, multikills: this.multikillsCount, bestStreak: this.bestStreak, maxNoDeathStreak: this.maxNoDeathStreak, defenseKills: this.defenseKills, flagReturns: this.flagReturns, maxScoreDeficit: this.maxScoreDeficit, participants: standings.length, weaponId: this.weaponId,
      killDifficulties: this.killDifficulties.slice(),
      perWeaponKills: Object.fromEntries(this.perWeaponKills),
      perWeaponActions: Object.fromEntries(this.perWeaponActions),
      perAttachmentKills: Object.fromEntries(this.perAttachmentKills),
      confirmations: this.confirmations, denials: this.denials,
      ...(this.operation ? {operation:{...this.operation}} : {}),
      ...(isSurvival ? { survivalWaves: this.getSurvivalClearedWaves(), survivalTier: this.survivalTier } as any : {}),
    });
  }

  private finalizeMatch(standings: any, winnerTeam: string | null, teamScores?: { red: number; blue: number }, modeStats?: MatchEndResult["modeStats"], onlineMatchToken?: string) {
    if (this.matchEnded) return;
    // A score-limit matchEnd may arrive without another periodic snapshot.
    // Apply the server's definitive scores and each player's final K/D first.
    const rows = Array.isArray(standings) ? standings : [];
    this.teamScores = finalTeamScores(rows, teamScores);
    for (const row of rows) {
      const combatant = this.combatants.get(row.id);
      if (combatant) {
        combatant.kills = row.kills;
        combatant.deaths = row.deaths;
        combatant.score = row.score;
      }
      if (row.id === this.selfId) {
        this.kills = row.kills;
        this.deaths = row.deaths;
        if (this.opts.mode === "ctf") this.ctfCaptures = row.score;
        if (this.opts.mode === "bounty") this.bountyPoints = row.score;
      }
    }
    this.beginMatchFinale();
    // Dedupe standings by id — a mis-seeded bot or online snapshot can include
    // the local player twice, which makes them appear in both 1st and 2nd place.
    const seen = new Set<string>();
    const dedup = (Array.isArray(standings) ? standings : []).filter((s: any) => {
      if (!s || typeof s.id !== "string") return false;
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    standings = dedup;
    const me = standings.find((s: any) => s.id === this.selfId);
    const placement = standings.findIndex((s: any) => s.id === this.selfId) + 1;
    const isSurvival = this.opts.mode === "survival";
    // The final kill ends Standard before a further snapshot can mark waveActive=false.
    if (isSurvival && winnerTeam === "blue") this.survivalWaveActive = false;
    // Gun Game is FFA — winnerTeam may be "ffa" OR the server may report the
    // winner id differently. Treat gungame like ffa: the local player wins if
    // they're at the top of the standings.
    const isFfaStyle = isFreeForAllMode(this.opts.mode);
    if(this.operation)this.operation={...this.operation,status:winnerTeam==="blue" ? "won" : "failed"};
    const won = this.operation ? winnerTeam==="blue" : isSurvival ? (this.survivalTier==="default" && winnerTeam === "blue")
      : (this.opts.mode === "tdm" || this.opts.mode === "killconfirmed" || this.opts.mode === "ctf" || this.opts.mode === "searchdestroy" || this.opts.mode === "hardpoint" || this.opts.mode === "frontier") ? winnerTeam === this.opts.team
      : isFfaStyle ? (winnerTeam === "ffa" ? (standings[0]?.id === this.selfId) : (standings[0]?.id === this.selfId))
      : true;
    // End-of-match SFX: victory fanfare or defeat tone.
    this.sound.play(won ? "match_win" : "match_lose", { volume: 0.9 });
    const durationSec = Math.max(0, Math.round((performance.now() - this.matchStartedAt) / 1000));
    this.deliverMatchEnd({
      onlineMatchToken,
      kills: me?.kills ?? this.kills, deaths: me?.deaths ?? this.deaths, headshots: this.headshots, assists:me?.assists??0, won: !!won,
      score: me?.score ?? (isSurvival ? this.survivalWave : this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.opts.mode === "bounty" ? this.bountyPoints : this.kills), mode: this.opts.mode, mapId: this.opts.mapId, timeOfDay: this.timeOfDay, standings,
      durationSec, completed: true, placement: placement || 1, multikills: this.multikillsCount, bestStreak: this.bestStreak, maxNoDeathStreak: this.maxNoDeathStreak, defenseKills: this.defenseKills, flagReturns: this.flagReturns, maxScoreDeficit: this.maxScoreDeficit, participants: standings.length, weaponId: this.weaponId,
      killDifficulties: this.killDifficulties.slice(),
      perWeaponKills: Object.fromEntries(this.perWeaponKills),
      perWeaponActions: Object.fromEntries(this.perWeaponActions),
      perAttachmentKills: Object.fromEntries(this.perAttachmentKills),
      modeStats:{
        ...modeStats,
        ...(modeStats?.searchDestroy?{searchDestroy:{...modeStats.searchDestroy,
          playerRoundsWon:this.opts.team==="red"?modeStats.searchDestroy.redRounds:modeStats.searchDestroy.blueRounds,
          plants:modeStats.searchDestroy.plants??this.searchDestroyPlants,
          defuses:modeStats.searchDestroy.defuses??this.searchDestroyDefuses}}:{}),
        ...(modeStats?.hardpoint?{hardpoint:{...modeStats.hardpoint,playerObjectiveSeconds:modeStats.hardpoint.playerObjectiveSeconds??0}}:{}),
        ...(this.opts.mode==="frontier"?{frontier:{ammoRemaining:this.frontierAmmoRemaining??0}}:{}),
      },
      confirmations: this.confirmations, denials: this.denials,
      ...(this.operation ? {operation:{...this.operation}} : {}),
      ...(isSurvival ? { survivalWaves: this.getSurvivalClearedWaves(), survivalTier: this.survivalTier } as any : {}),
    });
  }

  private applyRecoil() {
    const weapon = weaponById(this.weaponId);
    // The first shot remains predictable; heavy LMGs climb progressively while
    // the trigger is held. Pausing and bursting lets bloom settle naturally.
    const sustained = sustainedRecoilMultiplier(weapon.category, this.shotBloom, !!weapon.wonder);
    const heavyHandgun = weapon.id === "pistol_bastion" ? 1.08 : 1;
    const kick = recoilKickRadians(this.eff.recoil, this.aiming,
      recoilMultiplier(this.activePerkId)) * sustained * heavyHandgun;
    this.pitch += kick + (Math.random() - 0.5) * kick * 0.5;
    // Horizontal drift is less predictable on heavy weapons, without
    // replacing their learnable vertical climb with purely random spread.
    const yawVariance = weapon.category === "lmg" ? 0.85 :
      weapon.id === "pistol_bastion" ? 0.75 : 0.6;
    this.yaw += (Math.random() - 0.5) * kick * yawVariance;
    // A heavy shot must also be visible in the weapon/hands, not just the
    // camera. This remains rigid-body motion shared by all viewmodel parts, but
    // close-quarter automatics get a much smaller model kick: at 700+ rpm a big
    // vertical model punch reads as permanent shake over the target.
    const modelKick = viewmodelKickPerShot(weapon.category, this.eff.recoil, recoilMultiplier(this.activePerkId));
    this.vmRecoilZ = Math.min(modelKick.travelCap, this.vmRecoilZ + modelKick.travel);
    this.vmRecoilPitch = Math.min(modelKick.pitchCap, this.vmRecoilPitch + modelKick.pitch);
  }

  private triggerMuzzleFlash(akimboHand?: AkimboHand) {
    // The crossbow has no firearm flash. Bulwark's integrated P-9 also hides
    // its first-person flash: the camera-space effect obscures the shield visor.
    // The standalone P-9 keeps its normal flash and all shots still fire.
    if (usesBoltCharges(this.weaponId) || this.weaponId === RIOT_SHIELD_ID) return;
    const suppressed = this.getCurrentAttachments().barrel === "barrel_suppressor";
    const flash=akimboHand==="left"&&this.akimboLeftFlash?this.akimboLeftFlash:this.muzzleFlash;
    const light=akimboHand==="left"&&this.akimboLeftLight?this.akimboLeftLight:this.muzzleLight;
    (flash.material as THREE.MeshBasicMaterial).opacity=suppressed?.14:1;
    flash.scale.setScalar(suppressed?.65:1+Math.random()*.6);
    flash.rotation.z=Math.random()*Math.PI;
    light.intensity=suppressed?.25:3;
    if(akimboHand==="left"&&this.akimboLeftFlash)this.akimboLeftFlashUntil=performance.now()+60;
    else this.muzzleFlashUntil=performance.now()+60;
  }

  /** Tear the mark down when nobody carries it. */
  private clearBountyMarker() {
    if (!this.bountyMarker) return;
    this.bountyMarker.removeFromParent();
    this.bountyMarker.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.bountyMarker = null;
  }

  /**
   * Most Wanted needs a body marker, not just a name in the corner: the whole
   * point of the mode is that you can SEE who the lobby is hunting. A downward
   * chevron with a ring under it hangs over the marked operative, colour-coded
   * to the HUD banner. It is hidden for the player carrying the mark (you do
   * not need a beacon over your own head) and whenever the target is gone.
   */
  private updateBountyMarker(now: number) {
    const targetId = this.opts.mode === "bounty" ? this.bountyState.targetId : null;
    const target = targetId && targetId !== this.selfId ? this.combatants.get(targetId) : undefined;
    if (!targetId || !target || !target.alive || this.matchEnded || !this.alive) {
      this.clearBountyMarker();
      return;
    }
    if (!this.bountyMarker) {
      const group = new THREE.Group();
      const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 4),
        new THREE.MeshBasicMaterial({ color: 0xff4d6d }));
      chevron.rotation.x = Math.PI; // point down at the target
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.4, 4),
        new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.22, depthWrite: false }));
      glow.rotation.x = Math.PI;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xffb3c1, transparent: true, opacity: 0.75, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.22;
      group.add(chevron, glow, ring);
      group.frustumCulled = false;
      this.scene.add(group);
      this.bountyMarker = group;
    }
    const bob = Math.sin(now / 380) * 0.07;
    this.bountyMarker.position.set(target.pos[0], target.pos[1] + 2.2 + bob, target.pos[2]);
    const pulse = 1 + Math.sin(now / 220) * 0.06;
    this.bountyMarker.scale.setScalar(pulse);
  }

  private aimDir(spread: number): Vec3 {
    const cp = Math.cos(this.pitch);
    return spreadShotDirection([
      Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp,
    ], spread);
  }

  /** Render an actual spinning steel blade on a short trajectory, not a tracer. */
  private spawnThrowingKnifeProjectile(origin:Vec3,dir:Vec3){
    const d=new THREE.Vector3(...dir).normalize(),start=new THREE.Vector3(...origin);
    let distance=THROWING_KNIFE_RANGE;
    for(const cov of this.map.cover){
      const t=rayBox(origin,dir,cov.pos,cov.size);
      if(t!==null&&t>=0&&t<distance)distance=t;
    }
    for(const c of this.combatants.values()){
      if(!c.alive||(!isFreeForAllMode(this.opts.mode)&&c.team===this.opts.team))continue;
      const hit=rayCombatantHit(origin,dir,c.pos);
      if(hit&&hit.t>=0&&hit.t<distance)distance=hit.t;
    }
    const group=new THREE.Group();
    const steel=new THREE.MeshStandardMaterial({color:0xd6e2e8,metalness:.85,roughness:.27,side:THREE.DoubleSide});
    const grip=new THREE.MeshStandardMaterial({color:0x222a30,metalness:.2,roughness:.72});
    const blade=new THREE.Mesh(new THREE.ConeGeometry(.045,.29,4),steel);
    blade.rotation.x=-Math.PI/2;blade.position.z=-.14;
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(.025,.024,.19,8),grip);
    handle.rotation.x=Math.PI/2;handle.position.z=.12;
    group.add(blade,handle);
    const rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,-1),d);
    group.quaternion.copy(rotation);group.position.copy(start);
    this.scene.add(group);
    this.thrownKnives.push({mesh:group,start,dir:d,distance,born:performance.now(),
      travelMs:Math.max(90,distance/THROWING_KNIFE_SPEED*1000),rotation});
  }


  /** Preserve immutable source boxes so a shattered panel can still yield shards. */
  private trackBallisticCover(){
    this.ballisticOriginals.clear();
    this.ballisticMeshes.clear();
    this.ballisticDetailMeshes.clear();
    this.ballisticDecals.clear();
    this.ballisticHp.clear();
    this.ballisticDestroyed.clear();
    for(const box of authoredBallisticCover(this.map.cover))
      this.ballisticOriginals.set(box.ballisticId!,box);
    invalidateMapCoverIndex(this.map);
  }

  private hideBrokenBallisticCover(id:string){
    const mesh=this.ballisticMeshes.get(id);
    if(mesh)mesh.visible=false;
    for(const detail of this.ballisticDetailMeshes.get(id)??[])detail.visible=false;
    for(const decal of this.ballisticDecals.get(id)??[]){
      this.scene.remove(decal);
      decal.traverse(object=>{
        if(object instanceof THREE.Mesh||object instanceof THREE.LineSegments){
          object.geometry.dispose();
          const mats=Array.isArray(object.material)?object.material:[object.material];
          mats.forEach(m=>m.dispose());
        }
      });
    }
    this.ballisticDecals.delete(id);
    // Mutating cover invalidates the optional city broadphase immediately.
    invalidateMapCoverIndex(this.map);
  }

  /** Distance at which the current shot's material trace was stopped by cover,
   * or null when the round was not absorbed by a surface inside its range.
   * Used by drill rounds to detonate on the panel instead of only in a body. */
  private offlineCoverStoppedAt(origin:Vec3,dir:Vec3):number|null{
    const range=maxWeaponHitRange(this.eff.range,this.eff);
    const trace=traceCoverPenetration(this.coverForRay(origin,dir,range),origin,dir,range,
      this.eff.coverPenetration??0,this.weaponId==="wonder_phasebreaker");
    if(!Number.isFinite(trace.blockedAt)||trace.blockedAt>range||!trace.blockedBox)return null;
    // Identical rule to the server: a drill round only detonates on a soft
    // surface it can punch through, never on concrete or unlabelled solids.
    const box=trace.blockedBox;
    if(box.kind!=="cover"||box.environmentId||
      !box.material||!["glass","thin_wood","light_cover","sheet_metal"].includes(box.material))return null;
    return Math.max(.05,trace.blockedAt-.06);
  }

  private damageLocalBallisticCover(origin:Vec3,dir:Vec3,range:number,power:number,damage:number,stopAt=Infinity){
    if(this.opts.online)return; // only the server may destroy cover in a network match
    this.damageDeployCoverRay(origin,dir,range,damage,stopAt);
    const events=damageBallisticCoverOnShot(this.map,this.ballisticHp,this.ballisticDestroyed,
      origin,dir,range,power,damage,stopAt);
    for(const impact of events)this.displayBallisticImpact(impact);
  }

  /** Offline explosions use the same soft-cover HP model as the game server. */
  private damageLocalBallisticCoverExplosion(pos:Vec3,radius:number,damage:number,sourceId:string){
    if(this.opts.online)return;
    this.damageDeployCoverBlast(pos,radius,damage);
    for(const impact of damageBallisticCoverFromExplosion(this.map,this.ballisticHp,
      this.ballisticDestroyed,pos,radius,damage,sourceId))this.displayBallisticImpact(impact);
  }

  /** Small, capped decals and short-lived fragments; never emit heavy explosions
   * per pellet (a shotgun must not flood the renderer with draw calls). */
  private displayBallisticImpact(impact:MaterialCoverImpact){
    const box=this.ballisticOriginals.get(impact.coverId);
    if(!box)return;
    const p=new THREE.Vector3(...impact.point);
    const normal=new THREE.Vector3(0,0,0);
    let axis=0,closest=Infinity;
    for(let i=0;i<3;i++){
      const dist=Math.abs(Math.abs(impact.point[i]-box.pos[i])-box.size[i]);
      if(dist<closest){closest=dist;axis=i;}
    }
    const value=impact.point[axis]-box.pos[axis];
    normal.setComponent(axis,value<0?-1:1);
    const destroyed=impact.destroyed;
    const isGlass=impact.material==="glass";
    const isMetal=impact.material==="sheet_metal";
    const isWood=impact.material==="thin_wood";
    if(!destroyed){
      const group=new THREE.Group();
      const radius=isGlass ? 0.095 : 0.065;
      const spot=new THREE.Mesh(new THREE.CircleGeometry(radius,10),
        new THREE.MeshBasicMaterial({color:isGlass?0xdef9fc:isMetal?0x242e34:isWood?0x443022:0x4e4639,
          transparent:true,opacity:isGlass ? .62 : .78,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));
      group.add(spot);
      if(isGlass){
        // Spider-web fractures remain visible until the pane shatters.
        const lines:THREE.Vector3[]=[];
        for(let j=0;j<7;j++){
          const a=j*Math.PI*2/7,extent=.28+(j%3)*.11;
          const bend=.06*(j%2?1:-1);
          lines.push(new THREE.Vector3(0,0,.003),new THREE.Vector3(Math.cos(a)*extent*.54,Math.sin(a)*extent*.54,.003));
          lines.push(new THREE.Vector3(Math.cos(a)*extent*.54,Math.sin(a)*extent*.54,.003),
            new THREE.Vector3(Math.cos(a+bend)*extent,Math.sin(a+bend)*extent,.003));
        }
        group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines),
          new THREE.LineBasicMaterial({color:0xd4f5fa,transparent:true,opacity:.75,depthWrite:false})));
      }
      group.position.copy(p).addScaledVector(normal,.025);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
      this.scene.add(group);
      const items=this.ballisticDecals.get(impact.coverId)??[];
      items.push(group);
      // Keep at most six marked impacts on one panel and bound total decals.
      while(items.length>6){
        const old=items.shift()!;
        this.scene.remove(old);
        old.traverse(object=>{
          if(object instanceof THREE.Mesh||object instanceof THREE.LineSegments){
            object.geometry.dispose();(object.material as THREE.Material).dispose();
          }
        });
      }
      this.ballisticDecals.set(impact.coverId,items);
    }
    const count=destroyed?(isGlass?16:11):(isMetal?4:isGlass?3:5);
    const color=isGlass?0xb6f1f7:isMetal?0xffc472:isWood?0xad8654:0xb5aa86;
    for(let i=0;i<count;i++){
      if(this.ballisticParticles.length>=96)break;
      const size=isGlass ? .05 : isMetal ? .025 : .07;
      const particle=new THREE.Mesh(new THREE.BoxGeometry(size,size*(1+(i%3)),size*.35),
        new THREE.MeshBasicMaterial({color,transparent:true,opacity:1,depthWrite:false}));
      particle.position.copy(p).addScaledVector(normal,.04);
      particle.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3);
      this.scene.add(particle);
      this.ballisticParticles.push({
        mesh:particle,born:performance.now(),life:destroyed?800:330,
        velocity:new THREE.Vector3(normal.x*(2+Math.random()*3)+(Math.random()-.5)*3,
          (Math.random()-.2)*(destroyed?4:2),
          normal.z*(2+Math.random()*3)+(Math.random()-.5)*3),
      });
    }
    applyConfirmedCoverImpact(this.map,this.ballisticHp,this.ballisticDestroyed,impact);
    if(destroyed)this.hideBrokenBallisticCover(impact.coverId);
  }

  private spawnTracer(origin: Vec3, dir: Vec3, _skinId: string, penetrationPower = 0, range = this.eff.range, serverStop?:number, sourceWeaponId = this.weaponId) {
    const cue = tracerIdentity(sourceWeaponId);
    // Visual path must match the damage ray: punching through thin cover cannot
    // draw a tracer that stops at the entry face. Structural cover still stops it.
    const maxT = Math.max(0,Math.min(range,serverStop!==undefined&&Number.isFinite(serverStop)
      ?serverStop:traceCoverPenetration(this.coverForRay(origin,dir,range), origin, dir, range, penetrationPower, sourceWeaponId==="wonder_phasebreaker").blockedAt));
    const endX = origin[0] + dir[0] * maxT, endY = origin[1] + dir[1] * maxT, endZ = origin[2] + dir[2] * maxT;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(origin[0] - this.pos.x, origin[1] - (this.pos.y + EYE_HEIGHT), origin[2] - this.pos.z),
      new THREE.Vector3(endX - this.pos.x, endY - (this.pos.y + EYE_HEIGHT), endZ - this.pos.z),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(cue.color), transparent: true, opacity: 0.45 });
    const line = new THREE.Line(geo, mat);
    line.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
    this.scene.add(line);
    // Short life + low opacity so tracers are a subtle visual cue, not a screen-obscuring
    // mess. Especially important on the death screen where many tracers can accumulate.
    this.tracers.push({ line, born: performance.now(), life: cue.life });
  }

  // Spawn a visible rocket projectile that travels from `origin` along `dir`
  // until it hits a cover box or reaches max range. On impact, spawn an explosion
  // (expanding sphere + light flash). If `applyLocalSplash` is true (offline mode),
  // the explosion also applies SPLASH DAMAGE to all combatants within
  // `splashRadius` — damage falls off linearly from full (at center) to 30% (at edge).
  private spawnRocketProjectile(origin: Vec3, dir: Vec3, _skinId: string, damage: number, applyLocalSplash: boolean, weaponId = this.weaponId, shooter?:Combatant) {
    // Normalize the direction vector so the raycast + impact point math is stable.
    // (The caller's dir comes from aimDir(spread) which IS normalized, but defensive
    // normalization prevents any future edge case where a non-unit vector would
    // produce a wrong impact point and miss damage.)
    const dlen = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const ndir: Vec3 = [dir[0] / dlen, dir[1] / dlen, dir[2] / dlen];
    // Compute the impact point (same raycast as spawnTracer, but also stop at
    // the first combatant so the rocket detonates ON the target, not behind it).
    let maxT = weaponById(weaponId).stats.range;
    for (const cov of this.map.cover) {
      const t = rayBox(origin, ndir, cov.pos, cov.size);
      if (t !== null && t < maxT) maxT = t;
    }
    // A rocket always has to leave the tube. Firing from inside a cover volume
    // (a deck hatch, a doorway) started the ray *inside* a box, so maxT came out
    // at ~0: the projectile lived for one frame at the camera and the shot read
    // as "ammo spent, nothing fired".
    if (!Number.isFinite(maxT) || maxT < .2) maxT = 1.6;
    // Include the actual local human as an impact candidate when a bot launches.
    const rocketOwnerId=shooter?.id??this.selfId;
    const rocketOwnerTeam=shooter?.team??(this.opts.team as string);
    const projectileCandidates:Combatant[]=[...this.combatants.values()];
    if(shooter&&this.alive)projectileCandidates.push({
      id:this.selfId,name:this.opts.playerName,team:this.opts.team as string,
      isBot:false,isSelf:true,pos:[this.pos.x,this.pos.y,this.pos.z],
      yaw:this.yaw,pitch:this.pitch,health:this.health,alive:this.alive,
      weaponId:this.weaponId,weaponSkinId:"default",playerSkinId:"default",
      kills:this.kills,deaths:this.deaths,score:0,
    });
    // Also stop at the first hostile combatant hit.
    for (const c of projectileCandidates) {
      if (!c.alive || c.id === rocketOwnerId) continue;
      if (!isFreeForAllMode(this.opts.mode) && c.team === rocketOwnerTeam) continue;
      const center: Vec3 = [c.pos[0], c.pos[1] + PLAYER_HEIGHT / 2, c.pos[2]];
      const hit = rayCapsule(origin, ndir, center, PLAYER_RADIUS, PLAYER_HEIGHT);
      if (hit && hit.t >= 0 && hit.t < maxT) maxT = hit.t;
    }
    // Local launchers stop at a mine and set it off on actual projectile
    // arrival, not immediately on the shooter's button press.
    const mineTarget = applyLocalSplash && weaponById(weaponId).explosive
      ? closestShotMine(this.offlineMines, origin, ndir, maxT) : null;
    if (mineTarget) maxT = mineTarget.distance;
    const isGravity = weaponById(weaponId).wonder?.kind === "singularity";
    if (isGravity) {
      const candidates = [...this.combatants.values()].filter(c => c.alive && c.id !== this.selfId &&
        (isFreeForAllMode(this.opts.mode) || c.team !== this.opts.team))
        .map(c => [c.pos[0], c.pos[1] + PLAYER_HEIGHT / 2, c.pos[2]] as Vec3);
      const targetT = gravityTargetDistance(origin, ndir, candidates, maxT);
      if (targetT !== null) maxT = Math.min(maxT, targetT);
    }
    const safeImpact = isGravity ? gravityImpact(origin, ndir, maxT) : null;
    const endX = safeImpact?.[0] ?? origin[0] + ndir[0] * maxT;
    const endY = safeImpact?.[1] ?? origin[1] + ndir[1] * maxT;
    const endZ = safeImpact?.[2] ?? origin[2] + ndir[2] * maxT;
    // Event Horizon is an unmistakable glowing PURPLE GRAVITY BALL, not a
    // generic missile. Other wonders and rockets keep the classic warhead.
    const rocketGroup = new THREE.Group();
    const wonder = weaponById(weaponId).wonder;
    const isBreach=weaponId==="launcher_breach",isSwarm=weaponId==="launcher_swarm";
    if (wonder?.kind === "singularity") {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 18),
        new THREE.MeshBasicMaterial({ color: 0x9b57ff }));
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0x7138ff, transparent: true, opacity: 0.35, depthWrite: false }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xe0b5ff, transparent: true, opacity: 0.9 }));
      rocketGroup.add(core, halo, ring);
    } else {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(wonder?.kind==="corrosion" ? 0.095 : isBreach ? 0.125 : 0.075,
        wonder?.kind==="corrosion" ? 0.095 : isBreach ? 0.125 : 0.075,isBreach ? 0.36 : wonder ? 0.34 : 0.24,12),
      new THREE.MeshBasicMaterial({ color: wonder?.kind==="corrosion"?0x547743:isBreach?0xffac33:isSwarm?0x48d6f5:0x888888 }),
    );
    body.rotation.x = Math.PI / 2; // align with -Z (forward)
    rocketGroup.add(body);
    const warhead = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.10, 10),
      new THREE.MeshBasicMaterial({ color: wonder?.kind === "corrosion" ? 0x214e14 : 0x444444 }),
    );
    warhead.rotation.x = -Math.PI / 2; // point forward
    warhead.position.z = -0.16;
    rocketGroup.add(warhead);
    // Glowing trail (small sphere at the back)
    const trail = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: wonder?.kind==="corrosion"?0x718b46:isBreach?0xffd966:isSwarm?0x5fffea:0xff6600,transparent:true,opacity:.96 }),
    );
    trail.position.z = 0.14;
    rocketGroup.add(trail);
    if(isBreach||isSwarm){
      // Oversized emissive halo and pulsing light make both small rockets
      // readable against urban masonry and daylight sky.
      const glow=new THREE.Mesh(new THREE.SphereGeometry(isBreach ? 0.25 : 0.17,14,10),
        new THREE.MeshBasicMaterial({color:isBreach?0xffbe42:0x32f6dd,transparent:true,opacity:.41,depthWrite:false}));
      glow.position.z=-.04;rocketGroup.add(glow);
      for(let i=0;i<(isSwarm?4:3);i++){
        const bead=new THREE.Mesh(new THREE.SphereGeometry(isBreach ? 0.05 : 0.035,8,6),
          new THREE.MeshBasicMaterial({color:isBreach?0xffec99:0xa4fff6}));
        bead.position.set(Math.sin(i*Math.PI*.5)*.14,Math.cos(i*Math.PI*.5)*.14,.16+i*.09);
        rocketGroup.add(bead);
      }
    }
    }
    // Orient the rocket group to face the travel direction.
    const start = new THREE.Vector3(origin[0], origin[1], origin[2]);
    const end = new THREE.Vector3(endX, endY, endZ);
    rocketGroup.position.copy(start);
    rocketGroup.lookAt(end);
    this.scene.add(rocketGroup);
    // Travel time scales with distance but caps at 400ms (feels responsive).
    const dist = start.distanceTo(end);
    const travelMs = wonder?.kind === "singularity"
      ? gravityTravelMs(dist) : weaponId==="launcher_breach"
      ? Math.min(700,Math.max(270,dist*9))
      : weaponId==="launcher_swarm" ? Math.min(600,Math.max(170,dist*5.25))
      : Math.min(450,Math.max(140,dist*4));
    // Splash radius: 8 units (roughly 4x player width). Larger than before so
    // near-misses still deal meaningful damage — the rocket's value is area denial.
    const splashRadius = projectileSplashRadius(weaponById(weaponId));
    this.projectiles.push({ mesh: rocketGroup, start, end, born: performance.now(), travelMs, damage, splashRadius, weaponId, applyLocalSplash, ownerId:rocketOwnerId, ownerTeam:rocketOwnerTeam, mineTarget:mineTarget?.mine });
  }

  // Reuse bounded visuals and one permanent light; never vary the scene's light count per blast.
  private spawnExplosion(pos: THREE.Vector3, wonderKind?: "singularity" | "corrosion", radius = GRAVITY_WELL_RADIUS, weaponId = "") {
    const now=performance.now(),listener=this.camera.position;
    const style=wonderKind??(weaponId==="launcher_swarm"?"swarm":"ordinary");
    this.explosionEffects.spawn(pos,style,radius,now,listener);
    if(this.explosionEffects.soundDue(pos,listener,now)){
      const dx=pos.x-listener.x,dz=pos.z-listener.z,horizontal=Math.hypot(dx,dz)||1;
      this.weaponAudio.play("launcher",{weaponId:"launcher_rocket",volume:.95,
        distance:pos.distanceTo(listener),pan:(dx*Math.cos(this.yaw)-dz*Math.sin(this.yaw))/horizontal});
    }
  }

  /** Persistent visual vortex: purple heart, concentric orbiting rings and glow.
   * Online wells are synced from server events and snapshots; offline wells are
   * spawned when our locally simulated projectile reaches its impact.
   */
  private addGravityWell(id: string, ownerId: string, ownerTeam: string, pos: Vec3,
    radius: number, activatesAt: number, expiresAt: number, offline: boolean, serverNow?: number, weaponId = "wonder_singularity") {
    if (!offline && Number.isFinite(serverNow)) {
      const receivedAt=Date.now();
      activatesAt=gravityClientTime(activatesAt,serverNow!,receivedAt);
      expiresAt=gravityClientTime(expiresAt,serverNow!,receivedAt);
    }
    if (this.gravityWells.has(id) || expiresAt < Date.now() || this.disposed) return;
    const mesh = new THREE.Group();
    mesh.position.set(...pos);
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.1, 22, 18),
      new THREE.MeshBasicMaterial({ color: 0x5e1dbb }));
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.68, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xc57aff }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0x9a54ff, transparent: true, opacity: 0.19, depthWrite: false }));
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.10, 10, 70),
      new THREE.MeshBasicMaterial({ color: 0xb983ff, transparent: true, opacity: 0.67 }));
    // The translucent spherical shell is the EXACT 3D pull/damage radius;
    // a small decorative orbit remains inside it, not outside the hit range.
    const boundary = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20),
      new THREE.MeshBasicMaterial({ color: 0x955dff, transparent: true, opacity: 0.19, depthWrite: false, wireframe: true }));
    const fieldGlow = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x8f48ff, transparent: true, opacity: 0.065, depthWrite: false, side: THREE.BackSide }));
    mesh.add(core, inner, halo, orbit, boundary, fieldGlow);
    mesh.visible = false;
    const light = new THREE.PointLight(0x8844ff, 8, radius * 1.6);
    light.position.set(...pos);
    light.visible = false;
    this.scene.add(mesh);
    this.worldLightBudget?.register(light,()=>mesh.visible);
    this.gravityWells.set(id, { pos, ownerId, ownerTeam, weaponId, radius, activatesAt, expiresAt, offline, mesh, light });
  }

  private removeGravityWell(id: string) {
    const well = this.gravityWells.get(id);
    if (!well) return;
    this.scene.remove(well.mesh);
    this.worldLightBudget?.remove(well.light);
    well.mesh.traverse(child => { if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      for (const mat of Array.isArray(child.material) ? child.material : [child.material]) mat.dispose();
    } });
    well.light.dispose();
    this.gravityWells.delete(id);
  }

  private tickGravityWells(dt: number) {
    const now = Date.now();
    for (const [id, well] of this.gravityWells) {
      if (now < well.activatesAt) continue;
      if (now >= well.expiresAt) {
        if (well.offline && !this.matchEnded) {
          this.spawnExplosion(new THREE.Vector3(...well.pos), "singularity", well.radius);
          for (const enemy of this.combatants.values()) {
            if (!enemy.alive || enemy.id === well.ownerId ||
                (!isFreeForAllMode(this.opts.mode) && enemy.team === well.ownerTeam)) continue;
            const distance = Math.hypot(enemy.pos[0] - well.pos[0],
              enemy.pos[1] + PLAYER_HEIGHT / 2 - well.pos[1], enemy.pos[2] - well.pos[2]);
            const damage = gravityBlastDamage(distance, well.radius, weaponById(well.weaponId).stats.damage);
            if (damage && this.hasLineOfSight(well.pos,
              [enemy.pos[0], enemy.pos[1] + PLAYER_HEIGHT / 2, enemy.pos[2]])) {
              const owner=this.combatants.get(well.ownerId);
              if(owner)this.damageFromOfflineBotTactical(owner,enemy,damage,"frag",false,well.weaponId);
              else this.applyDamageLocal(enemy,damage,false,well.weaponId);
            }
          }
          if(well.ownerId!==this.selfId&&this.alive &&
             blastCanDamage(well.ownerId,well.ownerTeam,this.selfId,this.opts.team as string,this.opts.mode)){
            const dist=Math.hypot(this.pos.x-well.pos[0],this.pos.y+PLAYER_HEIGHT/2-well.pos[1],this.pos.z-well.pos[2]);
            const dmg=gravityBlastDamage(dist,well.radius,weaponById(well.weaponId).stats.damage);
            if(dmg&&this.hasLineOfSight(well.pos,[this.pos.x,this.pos.y+PLAYER_HEIGHT/2,this.pos.z])){
              const owner=this.combatants.get(well.ownerId);
              this.takeDamage(dmg,owner?.name??"Bot",well.ownerTeam,false,well.weaponId,owner?.pos,owner?.id);
            }
          }
          if(well.ownerId===this.selfId)this.hitMarkerAt = performance.now();
        }
        // Online wells are removed by the authoritative gravityDetonate message,
        // or the snapshot fallback below if a detonation packet was missed.
        if (well.offline || now > well.expiresAt + 1200) this.removeGravityWell(id);
        continue;
      }
      well.mesh.visible = true;
      well.light.visible = true;
      const phase = now * 0.003;
      const [core, inner, halo, orbit, boundary] = well.mesh.children;
      core.scale.setScalar(0.9 + Math.sin(phase * 3) * 0.14);
      inner.scale.setScalar(0.82 + Math.sin(phase * 4) * 0.22);
      halo.scale.setScalar(0.95 + Math.sin(phase * 2) * 0.18);
      orbit.rotation.z += dt * 2.2;
      orbit.rotation.y += dt;
      boundary.rotation.y += dt * 0.23;
      well.light.intensity = 4.6 + Math.sin(phase * 5) * 1.2;
      if (!well.offline || this.matchEnded) continue;
      for (const enemy of this.combatants.values()) {
        if (!enemy.alive || !enemy.isBot || enemy.id === well.ownerId ||
            (!isFreeForAllMode(this.opts.mode) && enemy.team === well.ownerTeam)) continue;
        const [dx, dz] = gravityPullOffset(well.pos, enemy.pos, well.radius, dt*wonderModuleEffects("wonder_singularity",well.ownerId===this.selfId?this.wonderModuleId:undefined).pullMul);
        if (!dx && !dz) continue;
        if (!this.hasLineOfSight(well.pos, [enemy.pos[0], enemy.pos[1] + 1, enemy.pos[2]])) continue;
        const dest: Vec3 = [enemy.pos[0] + dx, enemy.pos[1], enemy.pos[2] + dz];
        if (!blocksBotMotion(this.map.cover, enemy.pos, dest, enemy.pos[1])) enemy.pos = dest;
      }
    }
  }

  private startReload(auto=false) {
    if (this.equipmentAction) return;
    if (usesWonderCharges(weaponById(this.weaponId))) return;
    const special = weaponById(this.weaponId).special;
    const heatConfig = effectiveHeatConfig(weaponById(this.weaponId),this.getCurrentAttachments());
    // `weapon.special.kind === heat` and a heat CONVERSION attachment are both
    // vented with R. `special` stays the catalog special so the vent timeline
    // below (and the HUD's VENTING read-out) keep working for both.
    if (heatConfig) {
      const heat = this.heatStates.get(this.weaponId)?.heat ?? 0;
      if (this.reloading || !this.alive || heat <= 0) return;
      if (this.sprinting && this.activePerkId !== "field_loader") return;
      this.reloading = true;
      this.fpReloadRecoveryUntil=0;
      this.reloadStartedAt = performance.now();
      // Vent time is proportional to the current heat (and longer after an
      // overheat, and longer still with the Precision Charge emitter).
      this.reloadDurationMs = heatVentDurationMs(heatConfig,heat/(heatConfig.overheatAt||100),{
        precisionCharge:this.getCurrentAttachments().grip==="grip_precision_charge",
        perkMultiplier:reloadDurationMultiplier(this.activePerkId),
      });
      this.reloadEndsAt = this.reloadStartedAt + this.reloadDurationMs;
      this.sound.play("reload", { volume: 0.55 });
      // `auto` tells the server this vent was triggered by a topped-out gauge,
      // so it validates against the lockout instead of stored heat alone.
      this.socket?.emit("message", { t: "reload", ...(auto ? {auto:true} : {}) });
      return;
    }
    if (usesBoltCharges(this.weaponId) &&
        this.getCurrentAttachments().magazine==="mag_bolt_heavy") return; // scavenged heavy arrows only
    if (this.reloading || this.ammoInMag >= this.eff.magSize || !this.alive ||
        !canStartWeaponReload(weaponById(this.weaponId).stats, this.ammoInMag)) return;
    if(this.opts.mode==="frontier"&&this.frontierAmmoRemaining!==undefined&&
      this.frontierAmmoRemaining<=this.ammoInMag)return;
    if (this.sprinting && this.activePerkId !== "field_loader") return;
    // Melee weapons don't reload.
    if (weaponById(this.weaponId).category === "melee") return;
    this.reloading = true;
    // A reload breaks the sustained-fire streak, even if the magazine was not empty.
    resetMagazineKillCount(this.magazineKillsByWeapon, this.weaponId);
    this.fpReloadRecoveryUntil=0;
    this.reloadRoundInserted = false;
    this.reloadShellCycleIndex=0;
    const currentWeapon = weaponById(this.weaponId);
    // Shotguns and bolt-action rifles load one round at a time. Attachment
    // reload modifiers are applied to each shell/round, not the whole magazine.
    let duration = currentWeapon.stats.reloadStyle === "incremental" && !this.isAkimboActive()
      ? (currentWeapon.stats.reloadPerRound ?? this.eff.reloadTime / this.eff.magSize) *
        this.eff.reloadTime / Math.max(0.01, currentWeapon.stats.reloadTime)
      : this.eff.reloadTime;
    if (special?.kind === "bolt") {
      const reclaimed = this.boltCharges > 0;
      if (reclaimed) this.boltCharges--;
      duration = crossbowReloadCycleMs(this.eff.reloadTime, special.quickReloadSeconds, reclaimed) / 1000;
    }
    this.reloadStartedAt = performance.now();
    // Frontier reloads are deliberately longer, but topping up only one
    // akimbo cylinder is quicker than servicing both.
    const frontierAkimboReloadCount: 1 | 2 | undefined = this.opts.mode==="frontier"&&this.isAkimboActive()
      ? [this.akimboAmmo.left,this.akimboAmmo.right].filter(n=>n<akimboHandCapacity(this.eff.magSize)).length as 1 | 2
      : undefined;
    this.reloadDurationMs = weaponReloadDurationMs(duration, {
      frontier: this.opts.mode === "frontier",
      perkMultiplier: reloadDurationMultiplier(this.activePerkId),
      survivalMultiplier: this.opts.mode === "survival"
        ? survivalReloadMultiplier(this.survivalUpgradeRanks,performance.now()-this.survivalLastKillAt) : 1,
      akimboSingleHand: frontierAkimboReloadCount === 1,
    });
    this.reloadEndsAt = this.reloadStartedAt + this.reloadDurationMs;
    this.sound.play(this.weaponId==="pistol_bastion" ? "revolver_reload" : "reload", { volume: 0.55 });
    this.socket?.emit("message", { t: "reload", ...(frontierAkimboReloadCount ? {frontierAkimboReloadCount}: {}) });
  }

  private updateOperationBeacons() {
    if(!this.operation)return;
    syncOperationCartCollider(this.map,this.operation);
    const mission=operationById(this.operation.missionId),goal=mission?.objectives[this.operation.stage];
    const escortPos=this.operation.escortPos;
    const showEscort=!!escortPos&&(goal?.kind==='escort'||(goal?.kind==='survive'&&goal.targetHp!==undefined)||this.operation.escortComplete===true);
    if(showEscort&&escortPos){
      const payloadName=goal?.kind==='escort'?goal.payload??'Escort vehicle':this.operation.escortPayload??'Escort vehicle';
      if(!this.operationEscortMesh||this.operationEscortPayload!==payloadName){
        if(this.operationEscortMesh){
          this.operationEscortMesh.removeFromParent();
          this.operationEscortMesh.traverse(o=>{if(o instanceof THREE.Mesh){
            o.geometry.dispose();for(const material of Array.isArray(o.material)?o.material:[o.material])material.dispose();
          }});
          this.operationEscortMesh=undefined;
        }
        const group=new THREE.Group();
        const metal=new THREE.MeshStandardMaterial({color:0x64748b,metalness:.65,roughness:.42});
        const dark=new THREE.MeshStandardMaterial({color:0x202a34,metalness:.35,roughness:.75});
        const deck=new THREE.Mesh(new THREE.BoxGeometry(2.05,.22,3.05),metal);deck.position.y=.62;group.add(deck);
        const chassis=new THREE.Mesh(new THREE.BoxGeometry(1.45,.35,2.35),dark);chassis.position.y=.39;group.add(chassis);
        for(const x of [-1.02,1.02])for(const z of [-1.12,1.12]){
          const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.22,14),new THREE.MeshStandardMaterial({color:0x111827,roughness:.95}));
          wheel.rotation.z=Math.PI/2;wheel.position.set(x,.39,z);group.add(wheel);
        }
        if(payloadName.toLowerCase().includes('juggernaut')){
          const armor=new THREE.MeshStandardMaterial({color:0x8a783b,metalness:.72,roughness:.34});
          const trim=new THREE.MeshStandardMaterial({color:0x303b36,metalness:.48,roughness:.5});
          const torso=new THREE.Mesh(new THREE.BoxGeometry(.9,1.02,.58),armor);torso.position.set(0,1.55,0);group.add(torso);
          const helmet=new THREE.Mesh(new THREE.SphereGeometry(.34,14,10),trim);helmet.position.set(0,2.25,0);group.add(helmet);
          const visor=new THREE.Mesh(new THREE.BoxGeometry(.42,.12,.035),new THREE.MeshStandardMaterial({color:0xf59e0b,emissive:0x7c3f00,emissiveIntensity:.8}));
          visor.position.set(0,2.28,-.3);group.add(visor);
          for(const side of [-1,1]){
            const shoulder=new THREE.Mesh(new THREE.BoxGeometry(.48,.42,.62),armor);shoulder.position.set(side*.68,1.85,0);group.add(shoulder);
            const arm=new THREE.Mesh(new THREE.BoxGeometry(.3,.72,.36),trim);arm.position.set(side*.72,1.34,0);group.add(arm);
            const leg=new THREE.Mesh(new THREE.BoxGeometry(.34,.62,.42),trim);leg.position.set(side*.24,.98,.05);group.add(leg);
          }
          const weapon=new THREE.Mesh(new THREE.BoxGeometry(.18,.22,.95),dark);weapon.position.set(.82,1.38,-.43);group.add(weapon);
        }else if(payloadName.toLowerCase()==='pc'){
          const pcCase=new THREE.Mesh(new THREE.BoxGeometry(.48,.82,.52),dark);pcCase.position.set(-.48,1.18,.3);group.add(pcCase);
          const monitor=new THREE.Mesh(new THREE.BoxGeometry(.98,.64,.12),metal);monitor.position.set(.32,1.45,-.24);group.add(monitor);
          const screen=new THREE.Mesh(new THREE.BoxGeometry(.82,.47,.025),new THREE.MeshStandardMaterial({color:0x0e7490,emissive:0x0891b2,emissiveIntensity:1.1,metalness:.1,roughness:.3}));
          screen.position.set(.32,1.46,-.315);group.add(screen);
          const keyboard=new THREE.Mesh(new THREE.BoxGeometry(.62,.045,.24),dark);keyboard.position.set(.28,1.12,-.08);group.add(keyboard);
          const cable=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x22d3ee,transparent:true,opacity:.95}));cable.name='pc-connection-cable';group.add(cable);
        }
        const barGroup=new THREE.Group();barGroup.name='escort-health-group';barGroup.position.set(0,3.05,0);
        const bg=new THREE.Mesh(new THREE.PlaneGeometry(2.2,.18),new THREE.MeshBasicMaterial({color:0x111827,depthTest:false}));
        const bar=new THREE.Mesh(new THREE.PlaneGeometry(2.05,.11),new THREE.MeshBasicMaterial({color:0x22c55e,depthTest:false}));
        bar.position.z=.012;bar.name='escort-health';barGroup.add(bg,bar);group.add(barGroup);
        this.scene.add(group);this.operationEscortMesh=group;this.operationEscortPayload=payloadName;
      }
      this.operationEscortMesh.visible=this.operation.status==='active'&&!this.lobbyActive;
      this.operationEscortMesh.position.set(...escortPos);
      const destination=goal?.kind==='escort'?(goal.destination??operationSite(this.map,goal.site??0)):this.operation.escortDestination??escortPos;
      const dx=destination[0]-escortPos[0],dz=destination[2]-escortPos[2];
      this.operationEscortMesh.rotation.y=this.operation.escortYaw??Math.atan2(dx,dz);
      const cable=this.operationEscortMesh.getObjectByName('pc-connection-cable') as THREE.Line|undefined;
      if(cable){cable.visible=this.operation.escortComplete===true;const target=this.operation.escortConnectionTarget??this.operation.escortDestination;if(target){const local=this.operationEscortMesh.worldToLocal(new THREE.Vector3(target[0],target[1],target[2]));cable.geometry.setFromPoints([new THREE.Vector3(.32,1.46,-.315),local]);cable.geometry.computeBoundingSphere();}}
      const bar=this.operationEscortMesh.getObjectByName('escort-health') as THREE.Mesh|undefined;
      if(bar){
        const ratio=Math.max(0,Math.min(1,(this.operation.escortHp??0)/(this.operation.escortMaxHp??650)));
        bar.scale.x=ratio;bar.position.x=-(1-ratio)*1.025;
        (bar.material as THREE.MeshBasicMaterial).color.set(ratio>.5?0x22c55e:ratio>.25?0xf59e0b:0xef4444);
      }
      this.operationEscortMesh.getObjectByName('escort-health-group')?.lookAt(this.camera.position);
    }else if(this.operationEscortMesh)this.operationEscortMesh.visible=false;
    const sites=[operationTarget(this.operation,this.map),this.operation.intel ? undefined : operationSite(this.map,mission!.optionalObjective.site),goal?.kind==='escort'?(goal.destination??operationSite(this.map,goal.site??0)):undefined];
    for(let i=0;i<3;i++){
      if(!this.operationBeacons[i]){
        const group=new THREE.Group(),material=new THREE.MeshBasicMaterial({color:i===0?0xfbbf24:i===1?0xffffff:0x22c55e,transparent:true,opacity:.75,depthWrite:false});
        const ring=new THREE.Mesh(new THREE.TorusGeometry(i===1?2:3.5,.08,6,32),material);
        ring.rotation.x=Math.PI/2;ring.position.y=.12;group.add(ring);
        const diamond=new THREE.Mesh(new THREE.OctahedronGeometry(.65),material);diamond.position.y=3;group.add(diamond);
        this.scene.add(group);this.operationBeacons[i]=group;
      }
      const group=this.operationBeacons[i],site=sites[i];group.visible=!!site&&this.operation.status==='active'&&!this.lobbyActive;
      if(site)group.position.set(site[0],site[1],site[2]);group.children[1].rotation.y=performance.now()/1500;
    }
  }

  // ---- Loop ----
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const elapsed=this.timer.getDelta();
    const dt = Math.min(0.05, elapsed);
    const frameStart=performance.now();
    if(elapsed>0&&elapsed<.5)this.frameSamples.add(elapsed*1000);
    this.renderer.info.reset();
    this.botRouteBudget.beginWindow(frameStart,this.isCityMap()?1:2);
    this.update(dt);
    this.updateOperationBeacons();
    if(this.cityInteriorDetailGroups.length)this.updateCityDetailVisibility(performance.now());
    this.worldLightBudget?.update(frameStart,this.camera.position);
    const renderStart=performance.now();
    this.updateSamples.add(renderStart-frameStart);
    // Desaturate only the NVG lens. Other optics and hipfire keep the original render.
    const nvgBlend = nvgScopeBlend(this.sightDef.overlay, this.adsProgress, this.alive);
    if (nvgBlend > 0) {
      if (!this.nvgScopePass) this.nvgScopePass = new NvgScopePass();
      this.nvgScopePass.render(this.renderer, this.scene, this.camera, nvgBlend);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.renderSamples.add(performance.now()-renderStart);
    this.updateRenderBudget(frameStart,elapsed*1000);
  };

  private update(dt: number) {
    this.pollController(dt);
    this.updateWonderWorld(performance.now());
    this.updateSpecialSmoke(performance.now());
    this.updateSpecialGrenadeFlights(performance.now());
    const survivalPaused=this.opts.mode==="survival"&&
      (this.opts.online?this.survivalServerPaused:(this.survivalMenuPaused||!!this.survivalUpgradeOffer));
    if(survivalPaused&&!this.matchEnded&&!this.lobbyActive){
      if(this.survivalPauseStartedAt===0)this.survivalPauseStartedAt=performance.now();
      // Keep rendering the HUD, but do not simulate movement, AI, combat or timers.
      this.camera.position.set(this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z);
      this.camera.rotation.set(this.pitch,this.yaw+Math.PI,0,"YXZ");
      this.positionViewmodel();
      const now=performance.now();
      if(now-this.lastHudAt>80){this.lastHudAt=now;this.emitHud(now);}
      return;
    }
    if(this.survivalPauseStartedAt && this.survivalPauseStartedAt>0){
      // Keep wall-clock-based combat timers from expiring during a local pause.
      const delay=performance.now()-this.survivalPauseStartedAt;
      this.matchStartedAt+=delay;
      this.lastDamageAt+=delay;
      this.lastSprintAt+=delay;
      if(Number.isFinite(this.survivalLastKillAt))this.survivalLastKillAt+=delay;
      if(Number.isFinite(this.survivalLastHeadshotKillAt))this.survivalLastHeadshotKillAt+=delay;
      if(this.reloadEndsAt>0)this.reloadEndsAt+=delay;
      if(this.reloadStartedAt>0)this.reloadStartedAt+=delay;
      for(const boss of this.survivalBossTimers.values()){boss.nextPhaseAt+=delay;boss.nextSkillAt+=delay;}
      this.survivalPauseStartedAt=0;
    }
    this.tickDeployCovers();
    this.updateModeInteraction(performance.now());
    this.updateFlashAudio(performance.now());
    // Cinematic finish: keep recently killed operatives visible but never
    // simulate another combat tick or change match results after the verdict.
    if (this.matchEnded) {
      const now = performance.now();
      this.updateCombatantMeshes(dt * MATCH_FINALE_PLAYBACK_RATE, now);
      this.explosionEffects?.update(
        this.finaleStartedAt + (now - this.finaleStartedAt) * MATCH_FINALE_PLAYBACK_RATE,
        this.camera.position,
      );
      this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
      this.camera.rotation.set(this.pitch, this.yaw + Math.PI, 0, "YXZ");
      if (now - this.lastHudAt > 80) {
        this.lastHudAt = now;
        this.emitHud(now);
      }
      return;
    }
    if(this.opts.mode==="searchdestroy"&&this.searchDestroyState?.phase==="round_end"){
      const now=performance.now(),started=this.searchDestroyRoundFinaleStartedAt||now;
      this.updateCombatantMeshes(dt*MATCH_FINALE_PLAYBACK_RATE,now);
      this.explosionEffects?.update(started+(now-started)*MATCH_FINALE_PLAYBACK_RATE,this.camera.position);
      this.camera.position.set(this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z);
      this.camera.rotation.set(this.pitch,this.yaw+Math.PI,0,"YXZ");
      if(now-this.lastHudAt>80){this.lastHudAt=now;this.emitHud(now);}
      return;
    }
    this.searchDestroyRoundFinaleStartedAt=0;
    this.tickDeathBombs();
    this.tickBulletSpitters();
    if (this.opts.mode === "killconfirmed") this.animateKillConfirmedTags(performance.now());
    if (this.opts.mode === "ctf") this.updateCtfFlagsVisuals();
    this.animateOrbitalReactor(performance.now());
    this.tickOrbitalPickup();
    // ---- Lobby state: suppress all gameplay while the room is in the lobby
    // phase. The GameCanvas renders a Lobby overlay on top; we still render the
    // 3D scene underneath but don't process input, run AI, or count down the timer.
    if (this.lobbyActive) {
      // Keep the camera positioned at the player's spawn so the scene is visible
      // behind the overlay, but don't advance any gameplay state.
      this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
      this.camera.rotation.set(this.pitch, this.yaw + Math.PI, 0, "YXZ");
      this.positionViewmodel();
      // Still emit HUD so the overlay can read scoreboard/health if needed.
      const now = performance.now();
      if (now - this.lastHudAt > 200) {
        this.lastHudAt = now;
        this.emitHud(now);
      }
      return;
    }
    // ---- Pre-match countdown: freeze gameplay for a few seconds so the player
    // can orient themselves before bots start shooting. We still render the 3D
    // scene at the player's spawn and update the viewmodel, but we do NOT
    // process input, run bot AI, tick the match timer, or allow firing. The
    // HUD renders a big centered countdown number from `preMatchCountdown`.
    // When it hits 0, a "GO!" SFX plays and normal gameplay resumes.
    if (this.preMatchCountdown > 0) {
      const second=Math.ceil(this.preMatchCountdown);
      if(second!==this.lastCountdownSecond){this.lastCountdownSecond=second;this.sound.play("countdown_tick",{volume:.8});}
      this.preMatchCountdown -= dt;
      // Keep the camera at spawn so the player can look around (mouse-look is
      // still active via the pointer-lock handler, but movement keys are
      // suppressed because updateMovement isn't called).
      this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z);
      // Only allow yaw/pitch from the mouse — no movement, no firing.
      this.camera.rotation.set(this.pitch, this.yaw + Math.PI, 0, "YXZ");
      this.positionViewmodel();
      const now = performance.now();
      if (now - this.lastHudAt > 100) {
        this.lastHudAt = now;
        this.emitHud(now);
      }
      // When the countdown finishes, play a "go" sound and snap the match
      // start timestamp so durationSec doesn't include the freeze.
      if (this.preMatchCountdown <= 0) {
        this.preMatchCountdown = 0;
        this.matchStartedAt = performance.now();
        this.bountyState = createBountyState();
        this.bountyPoints = 0;
        if (!this.opts.online) {
          this.selfSpawnProtectedUntil = Date.now() + 2500;
          for (const c of this.combatants.values()) if (c.alive && this.opts.mode !== "survival") c.spawnProtectedUntil = Date.now() + 2500;
        }
        this.sound.play("match_start", { volume: 0.8 });
      }
      return;
    }
    // Count game time locally in *every* mode, including online Survival,
    // Gun Game and user-configured unlimited-time matches. Reconcile upward
    // with authoritative snapshots instead of letting stale zeroes freeze it.
    this.elapsedSeconds = advanceMatchElapsed(this.elapsedSeconds, dt, !this.matchEnded);
    if (!this.matchEnded && !this.opts.firingRange) this.trackScoreDeficit();
    if (!this.opts.firingRange && !this.matchEnded && !this.opts.online && this.opts.mode !== "survival") {
      // Round 20: Only tick the timer if there IS a time limit (timeLeft > 0).
      // timeLeft = 0 means "no limit" — the match runs until the kill target
      // is reached. Previously, a 0 timeLimit caused the match to end instantly
      // because `0 - dt <= 0` was always true.
      if (this.timeLeft > 0 && this.opts.mode !== "gungame") {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          if (this.opts.mode === "ctf" && this.teamScores.red === this.teamScores.blue)
            this.beginCtfOvertime();
          else this.finalizeMatchLocal();
        }
      }
    }
    if (!this.matchEnded) {
      this.tickOfflineMines(performance.now());
      this.pulseMineBeacons(performance.now());
    }
    if (!this.matchEnded) this.updateEnvironment(dt);
    if (this.opts.firingRange && !this.matchEnded) this.tickFiringRangeTargets(dt);
    this.tickGravityWells(dt);
    // Thrown ordnance keeps its authoritative schedule while its owner is dead.
    this.tickClusterVolleys();
    this.explosionEffects?.update(performance.now(),this.camera.position);
    // ---- Dead player: freeze camera + suppress all input/animation ----
    // When the local player is dead (waiting for respawn), we lock the camera
    // at the death position and suppress movement, firing, and viewmodel
    // animations. The player can still look around (mouse-look) but cannot
    // move, shoot, or play weapon animations. This prevents the jarring
    // effect of the gun continuing to sway/recoil while the player is dead.
    if (!this.alive && !this.matchEnded) {
      if(this.bayonetChargeActive)this.finishBayonetCharge("blocked",false);
      this.updateRiotModels(); // hide the local panel and continue remote stance updates
      // Follow the selected living teammate in S&D. The dead-player branch
      // returns before the normal camera update below, so it must do this here.
      const spectatorTargets=this.opts.mode==="searchdestroy"
        ? [...this.combatants.values()].filter(c=>c.id!==this.selfId&&c.alive&&c.team===this.opts.team)
        : [];
      let spectatorTarget=spectatorTargets.find(c=>c.id===this.spectatorTargetId);
      if(spectatorTargets.length&&!spectatorTarget){
        spectatorTarget=[...spectatorTargets].sort((a,b)=>
          Math.hypot(a.pos[0]-this.pos.x,a.pos[2]-this.pos.z)-Math.hypot(b.pos[0]-this.pos.x,b.pos[2]-this.pos.z))[0];
        this.spectatorTargetId=spectatorTarget.id;
      }else if(!spectatorTargets.length)this.spectatorTargetId=undefined;
      if(spectatorTarget){
        this.camera.position.set(spectatorTarget.pos[0],spectatorTarget.pos[1]+EYE_HEIGHT,spectatorTarget.pos[2]);
        this.camera.rotation.set(spectatorTarget.pitch??0,(spectatorTarget.yaw??0)+Math.PI,0,"YXZ");
      }else{
        this.camera.position.set(this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z);
        this.camera.rotation.set(this.pitch,this.yaw+Math.PI,0,"YXZ");
      }
      // Hide the entire first-person rig. In particular the articulated
      // support ARM is a separate camera child, not a vmPart: hiding only
      // the glove left a detached raised forearm after combat/lava deaths.
      hideFirstPersonRigOnDeath(this.vmParts,this.fpActionHand,
        this.fpActionProp,this.fpSupportArm?.root ?? null);
      this.equipmentAction = null;
      // Clear all active tracers + rocket projectiles so the death screen isn't
      // cluttered with lingering bullet lines (which previously stayed visible
      // for their full life and obscured the death camera).
      for (const t of this.tracers) {
        this.scene.remove(t.line);
        (t.line.geometry as THREE.BufferGeometry).dispose();
        (t.line.material as THREE.Material).dispose();
      }
      this.tracers = [];
      for(const k of this.thrownKnives??[]){this.scene.remove(k.mesh);k.mesh.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});}
      this.thrownKnives=[];
      for (const p of this.projectiles) {
        this.scene.remove(p.mesh);
        p.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry?.dispose();
            const m = child.material;
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m?.dispose();
          }
        });
      }
      this.projectiles = [];
      // Still tick respawns (offline) + emit HUD so the respawn countdown shows.
      const now = performance.now();
      if (!this.opts.online && this.opts.mode !== "searchdestroy" && this.respawnAt === 0) {
        this.respawnAt = now + (respawnDelayForMode(this.opts.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS) ?? RESPAWN_DELAY_MS);
      }
      // The death timer only ARMS the prompt: nothing comes back on its own.
      // Online too — the client estimate is what draws the prompt, and the
      // server waits for the click. Survival reinforcement is a shared wave
      // pool with no death timer, so it keeps its automatic return.
      if (this.opts.mode !== "searchdestroy" && this.respawnAt && now >= this.respawnAt) {
        if (this.opts.mode === "survival") { if (!this.opts.online) this.respawnSelf(); }
        else this.armRespawnPrompt(now);
      }
      if (now - this.lastHudAt > 100) {
        this.lastHudAt = now;
        this.emitHud(now);
      }
      if (!this.opts.online && this.opts.mode === "killconfirmed") this.collectOfflineKillConfirmedTags();
      // Still update combatant meshes so death animations play for OTHER players.
      this.updateCombatantMeshes(dt, now);
      return;
    }
    if(this.opts.mode==="survival")this.updateSurvivalObjectiveMarkers();

    // Survival wave management (offline)
    if (!this.opts.online && this.opts.mode === "survival" && !this.matchEnded) {
      this.updateSurvival(dt);
    }
    // Health regen: recover HP after a few seconds out of combat. This prevents the
    // "one bad engagement = dead" feel and lets players reset between fights.
    if (!this.opts.online && this.alive && !this.survivalDowned && this.health < MAX_HEALTH && !this.matchEnded) {
      const since = performance.now() - this.lastDamageAt;
      const ranks=this.opts.mode==="survival"?this.survivalUpgradeRanks:{};
      if (since > regenDelayMs(this.activePerkId)*survivalRegenDelayMultiplier(ranks)) {
        this.health = Math.min(MAX_HEALTH, this.health + FPSEngine.REGEN_RATE * dt *survivalRegenRateMultiplier(ranks));
      }
    }
    // A fatal hit interrupts any uncommitted deploy without consuming charges.
    if (!this.alive) this.equipmentAction = null;
    if(!this.opts.online&&this.alive){
      const def=equipmentById(this.opts.loadout.equipmentId);
      const stock=rechargeTactical({charges:this.equipmentCharges,nextAt:this.equipmentNextRechargeAt},
        performance.now(),this.activePerkId,def.charges);
      this.equipmentCharges=stock.charges;this.equipmentNextRechargeAt=stock.nextAt;
    }
    this.updateEquipmentAction(performance.now());
    this.updateEquipmentPreview();
    if (this.turretDeployPending && performance.now() - this.turretDeployRequestedAt > 3000) {
      // No authoritative placement arrived (e.g. dropped packet / disconnect).
      // The charge stays available; a subsequent press may retry.
      this.turretDeployPending = false;
      this.turretDeployFailedAt = performance.now();
    }
    this.shotBloom = Math.max(0, this.shotBloom - dt * 0.52);
    if (this.reloading && weaponById(this.weaponId).stats.reloadStyle === "incremental" && !this.isAkimboActive()) {
      // Credit each shell at the actual insertion frame, not at the end of
      // the recovery animation. This updates both HUD ammo and the saved slot
      // before the player can interrupt the ongoing reload.
      const step = advanceIncrementalReload(
        this.ammoInMag, this.eff.magSize, this.reloadRoundInserted,
        this.reloadStartedAt, this.reloadDurationMs, performance.now(),
      );
      if (step.ammo !== this.ammoInMag) {
        this.ammoInMag = step.ammo;
        this.saveAmmoToSlot(this.currentSlot);
        this.sound.play("reload", { volume: 0.23 });
      }
      this.reloadRoundInserted = step.inserted;
      if (step.magazineFull) {
        this.reloading = false;
        // The shell already counts for gameplay. Finish just its visual
        // return-to-grip stroke unless another action interrupts it.
        this.fpReloadRecoveryUntil=this.reloadStartedAt+this.reloadDurationMs;
        this.fpReloadRecoveryWeaponId=this.weaponId;
      } else if (step.cycleComplete) {
        this.reloadStartedAt = performance.now();
        this.reloadEndsAt = this.reloadStartedAt + this.reloadDurationMs;
        this.reloadRoundInserted = false;
        this.reloadShellCycleIndex++;
      }
    } else if (this.reloading && performance.now() >= this.reloadEndsAt) {
      this.reloading = false;
      // Vent finished. A heat CANNON has no belt; a heat CONVERSION (Hailstrom +
      // Overdrive) does, so its vent also hands back a full belt — otherwise the
      // gun would keep "reloading" empty forever after the gauge reached zero.
      if (weaponById(this.weaponId).special?.kind === "heat") {
        this.heatStates.set(this.weaponId, freshHeat());
      }
      else if(heatConversionReloadIsVent(weaponById(this.weaponId),this.getCurrentAttachments())){
        this.heatStates.set(this.weaponId, freshHeat());
        this.ammoInMag = this.eff.magSize;
        this.sound.play("reload",{volume:.4});
      }
      else if(this.opts.mode==="frontier"&&this.frontierAmmoRemaining!==undefined){
        const reserve=Math.max(0,this.frontierAmmoRemaining-this.ammoInMag);
        this.ammoInMag=Math.min(this.eff.magSize,this.ammoInMag+reserve);
      }else this.ammoInMag = this.eff.magSize;
      if(this.weaponId==="pistol_bastion")this.sound.play("revolver_close",{volume:.54});
      if(this.isAkimboActive())this.refillCurrentAkimboAmmo();
      this.saveAmmoToSlot(this.currentSlot);
    }
    // A new trigger press interrupts an incremental reload as soon as there is
    // ammo to fire. Already-inserted shells remain available after a swap.
    if (this.reloading && weaponById(this.weaponId).stats.reloadStyle === "incremental" &&
        !this.isAkimboActive() && this.ammoInMag > 0 && (this.mousePressedThisFrame || this.touchPressedThisFrame)) {
      this.reloading = false;
    }
    const refreshedKnives=tickThrowingKnives(this.throwingKnifeState,performance.now(),this.opts.mode==="gungame");
    if(refreshedKnives!==this.throwingKnifeState){
      this.throwingKnifeState=refreshedKnives;
      this.meleeAmmoInMag=refreshedKnives.charges;
      if(isThrowingKnife(this.weaponId))this.ammoInMag=refreshedKnives.charges;
    }
    const akimbo=this.isAkimboActive();
    const fanHammerActive=isFanHammer(this.weaponId,this.getCurrentAttachments().grip);
    const wantFire = !this.inputSuspended && ((this.mouseDown&&this.pointerLocked) ||
      (akimbo&&!this.mechActive&&this.akimboRightDown&&this.pointerLocked) ||
      ((this.touchMode||this.controllerActive)&&(this.touchFiring||(akimbo&&this.touchAkimboRight))));
    const inputActive = !this.inputSuspended && (this.pointerLocked || this.touchMode || this.controllerActive);
    // Effective aim: manually held ADS (RMB / ADS button) OR auto-ADS-while-firing.
    const wantsAds = !this.mechActive && !akimbo && !this.fanHammerBurstActive && (this.manualAiming || (this.weaponId!==RIOT_SHIELD_ID && this.autoAdsOnFire && wantFire && this.alive));
    // Shift / mobile auto-sprint takes priority: ADS cannot silently cancel sprint.
    const aimNow=performance.now(),wasAiming=this.aiming;
    this.aiming = !this.equipmentAction && !this.reloading && wantsAds &&
      !isTaserAdsBlocked(this.equipmentAdsBlockedUntil,aimNow) &&
      !this.sprinting;
    if(this.aiming){if(!wasAiming)this.precisionChargeStartedAt=aimNow;}
    else this.precisionChargeStartedAt=-Infinity;
    // The HUD charge window reopens only after a full-charge lockout has cooled.
    if(this.precisionChargeStartedAt<this.precisionChargeLockedUntil)
      this.precisionChargeStartedAt=this.precisionChargeLockedUntil;
    // Use this frame's ADS transition, not the previous frame's aiming flag,
    // so the charge bar begins moving on the same frame charging starts.
    this.updateSpecialResources(dt, performance.now());
    this.tickOfflineFlashBreacher(performance.now());
    if(this.mechActive){
      const now=performance.now();
      if(wantFire)this.fireMech("minigun",now);
      if((this.mechRightDown&&this.pointerLocked)||((this.touchMode||this.controllerActive)&&this.touchAiming))this.fireMech("secondary",now);
      this.mousePressedThisFrame=false;this.touchPressedThisFrame=false;this.mechRightPressed=false;
      this.akimboRightPressedThisFrame=false;this.touchAkimboRightPressedThisFrame=false;
    } else if(akimbo&&!this.equipmentAction&&!this.inputSuspended&&inputActive){
      // Independent left/right triggers. Process BOTH ready edges within the same
      // frame: neither hand is blocked by the other hand's firing timestamp.
      const now=performance.now(),w=weaponById(this.weaponId);
      if(!this.reloading){
        if(this.mousePressedThisFrame||this.touchPressedThisFrame)this.akimboPending.left=now;
        if(this.akimboRightPressedThisFrame||this.touchAkimboRightPressedThisFrame)
          this.akimboPending.right=now;
      }else this.akimboPending.left=this.akimboPending.right=-Infinity;
      const hands=(["left","right"] as const).filter(hand=>
        now-this.akimboPending[hand]<520 &&
        akimboHandReady(this.akimboAmmo[hand],this.akimboLastHandShot[hand],
          now,this.eff.fireRate));
      if(hands.length && !this.reloading&&!this.sprinting&&this.alive&&
         !this.matchEnded&&now>=this.swapReadyAt){
        // Sample each direction from the SAME pre-recoil camera when both are
        // pressed together; apply the accumulated kick only after both shots.
        const originalYaw=this.yaw,originalPitch=this.pitch;
        let recoilYaw=0,recoilPitch=0;
        for(const hand of hands){
          this.yaw=originalYaw;this.pitch=originalPitch;
          this.fireOneShot(w,hand);
          recoilYaw+=this.yaw-originalYaw;
          recoilPitch+=this.pitch-originalPitch;
          this.akimboPending[hand]=-Infinity;
        }
        this.yaw=originalYaw+recoilYaw;this.pitch=originalPitch+recoilPitch;
      }
      for(const hand of ["left","right"] as const){
        const pressed=hand==="left"
          ?this.mousePressedThisFrame||this.touchPressedThisFrame
          :this.akimboRightPressedThisFrame||this.touchAkimboRightPressedThisFrame;
        if(pressed&&this.akimboAmmo[hand]===0){
          this.akimboPending[hand]=-Infinity;
          this.sound.play("empty_click",{volume:.25,throttleMs:130});
        }
      }
      // Keep the surviving cylinder usable; automatically reload only when BOTH
      // cylinders are empty (or when the player explicitly presses R).
      if(this.ammoInMag===0&&!this.reloading&&
        (this.mousePressedThisFrame||this.touchPressedThisFrame||
         this.akimboRightPressedThisFrame||this.touchAkimboRightPressedThisFrame))this.startReload();
      this.mousePressedThisFrame=false;this.touchPressedThisFrame=false;
      this.akimboRightPressedThisFrame=false;this.touchAkimboRightPressedThisFrame=false;
    } else if (!this.equipmentAction && (wantFire || this.burstShotsLeft > 0 || this.fanHammerBurstActive)) {
      const w = weaponById(this.weaponId);
      const now = performance.now();
      // Semi-auto and burst weapons used to skip fireOneShot at zero ammo.
      if(wantFire && (this.mousePressedThisFrame || this.touchPressedThisFrame) &&
         this.ammoInMag<=0 && !this.reloading && !usesWonderCharges(w) &&
         w.category!=="melee" && w.special?.kind!=="heat"){
        this.sound.play("empty_click",{volume:.36});
        this.startReload();
      }
      // A depleted Juggernaut remote still responds to a trigger press.
      if (w.wonder?.kind === "mech" && wantFire &&
          (this.mousePressedThisFrame || this.touchPressedThisFrame) && this.ammoInMag <= 0) {
        this.sound.play("wonder_error", { volume: .7, throttleMs: 240 });
      }
      // ---- Burst-fire in progress: continue the burst even after trigger release ----
      if (this.burstShotsLeft > 0 && now >= this.burstNextAt && this.ammoInMag > 0 &&
          (!this.fanHammerBurstActive || (!this.reloading&&!this.sprinting&&this.alive&&!this.matchEnded))) {
        const fanHammerShot=this.fanHammerBurstActive;
        this.fireOneShot(w,undefined,fanHammerShot);
        this.burstShotsLeft -= 1;
        if (this.burstShotsLeft > 0) {
          // Fan the Hammer empties the remaining cylinder at its dedicated cadence.
          // Ordinary bursts use their weapon-specific burst interval.
          this.burstNextAt = now + (fanHammerShot
            ? weaponFireIntervalMs(FAN_HAMMER_FIRE_RATE)
            : burstShotIntervalMs(this.eff.fireRate, w.category, !!this.eff.hyperburst));
        } else {
          this.fanHammerBurstActive=false;
          if(this.eff.hyperburst){
            // Definite end-of-group cue: capacitor flashes, and the audio gets a
            // brighter report than a single round so a three-round volley is
            // audible even when the player is not watching the muzzle.
            this.hyperburstFlashUntil=now+90;
            this.sound.play("shot_dmr",{volume:.26,throttleMs:120});
          }
          // Burst complete — enforce a longer inter-burst delay (the weapon's stated fireRate).
          this.burstEndsAt = now + weaponFireIntervalMs(this.eff.fireRate);
        }
      }
      // ---- Decide whether to START a new shot / burst ----
      else if (now >= this.burstEndsAt) {
        const isAuto = this.eff.auto;
        const isBurst = (w.stats.burst ?? 1) > 1;
        const isSemi = !isAuto && !isBurst;
        if(fanHammerActive){
          // The main trigger remains precision/semi-auto; alternate fire starts
          // a separate magazine-emptying burst.
          if((this.mousePressedThisFrame||this.touchPressedThisFrame)&&this.ammoInMag>0&&weaponShotReady(now,this.lastShotAt,weaponFireIntervalMs(this.eff.fireRate),.9))
            this.fireOneShot(w);
        } else if (isAuto) {
          // Full-auto: fire continuously while trigger is held, gated by fireRate.
          // A heat conversion fires on its own belt and only stops when a shot is
          // refused (belt empty or gauge full); the refusal path owns the vent.
          if (weaponShotReady(now,this.lastShotAt,weaponFireIntervalMs(this.eff.fireRate),.9)) {
            this.fireOneShot(w);
          }
        } else if (isBurst) {
          // Burst-fire: only fire on the press edge (trigger pull), not while held.
          if ((this.mousePressedThisFrame || this.touchPressedThisFrame) && this.ammoInMag > 0) {
            const rounds=Math.min(w.stats.burst ?? 1, this.ammoInMag);
            // The press edge used to arm the burst counter only, so the FIRST
            // round of every group waited for the next frame. On Hyperburst the
            // three rounds then land inside ~40 ms with nothing to show for it.
            this.fireOneShot(w);
            this.burstShotsLeft = rounds-1;
            this.burstNextAt = now + burstShotIntervalMs(this.eff.fireRate, w.category, !!this.eff.hyperburst);
            this.burstEndsAt = Infinity;  // locked until burst completes
            if(rounds<=1)this.burstEndsAt = now + weaponFireIntervalMs(this.eff.fireRate);
          }
        } else if (isSemi) {
          // For an ordinary single-bolt crossbow the reload itself controls
          // cadence. Heavy arrows still obey their slower fire-rate limit.
          const singleBolt = w.special?.kind === "bolt" &&
            crossbowReloadControlsCadence(this.eff.magSize);
          const ready = singleBolt ||
            weaponShotReady(now,this.lastShotAt,
              weaponFireIntervalMs(this.eff.fireRate,w.special?.kind==="bolt" ? .1 : 1),
              w.special?.kind==="bolt" ? 1 : .9);
          if(w.wonder?.kind==="rail"){
            // Railgun must be deliberately charged by holding fire. No accidental instant shot.
            if(this.ammoInMag<=0||this.reloading){
              this.railChargeAt=0;this.railShotLocked=false;
              if(this.mousePressedThisFrame||this.touchPressedThisFrame)this.sound.play("empty_click",{volume:.36});
            }else if(!this.railChargeAt)this.railChargeAt=now;
            if(!this.railShotLocked&&this.railChargeAt>0&&now-this.railChargeAt>=650&&this.ammoInMag>0&&ready){
              this.fireOneShot(w);this.railShotLocked=true;
            }
          }else{
            const chronoRecall=w.wonder?.kind==="chrono"&&!!this.chronoAnchor&&this.chronoAnchor.expiresAt>Date.now();
            // A single-bolt crossbow is paced by its own nock, so a HELD trigger
            // re-fires the moment that nock completes. Requiring a fresh press
            // edge swallowed every pull made during the reload — the crossbow
            // looked like it fired once and then stopped dealing damage.
            const triggerIntent=this.mousePressedThisFrame||this.touchPressedThisFrame||(singleBolt&&wantFire);
            if(triggerIntent&&(this.ammoInMag>0||chronoRecall)&&ready)this.fireOneShot(w);
          }
        }
      }
      // Clear the press-edge flags after they've been consumed this frame.
      this.mousePressedThisFrame = false;
      this.touchPressedThisFrame = false;
      this.akimboRightPressedThisFrame=false;
      this.touchAkimboRightPressedThisFrame=false;
    } else {
      // Trigger released — clear press-edge flags too so they don't queue a shot on next press.
      this.mousePressedThisFrame = false;
      this.touchPressedThisFrame = false;
      this.akimboRightPressedThisFrame=false;
      this.touchAkimboRightPressedThisFrame=false;
      this.akimboPending.left=-Infinity;
      this.railChargeAt=0;this.railShotLocked=false;
    }
    if (this.alive && inputActive && !this.survivalDowned) this.updateMovement(dt);
    this.interactEnvironment();

    // ADS smoothing
    const targetAds = this.aiming ? 1 : 0;
    // Quick-Ready raises sights faster ONLY for a short sprint-exit window.
    this.adsProgress += (targetAds - this.adsProgress) * Math.min(1,
      dt * sprintRecoveryAdsRate(performance.now(),this.lastSprintAt,
        this.getCurrentAttachments().grip));
    // The optical zoom field determines actual magnification across all player FOV settings.
    // 1x sights retain their familiar ADS framing; HUD renders the matching scope overlay.
    syncFirstPersonCameraFov(this.camera, this.baseFov, this.sightDef,
      this.adsProgress, this.weaponId === RIOT_SHIELD_ID);
    this.positionViewmodel();
    this.updateBayonetChargeVisuals(dt);
    // An equipment throw can pose the left arm above the camera. Akimbo hides
    // the offhand once that throw is done; the sleeve must stay hidden too.
    syncFirstPersonSupportArmVisibility(this.fpSupportArm?.root ?? null,this.fpActionHand,!!this.mechActive);
    if(this.mechActive){
      if(this.fpActionHand)this.fpActionHand.visible=false;
      if(this.fpActionProp)this.fpActionProp.visible=false;
      if(this.riotShieldModel)this.riotShieldModel.visible=false;
    }
    // Update the laser indicator (visible only when a laser sight is equipped)
    this.updateLaserIndicator();
    // Thermal/NVG: brighten the scene lights while ADS with NVG; thermal uses a HUD overlay only.
    if (this.hemiLight && this.dirLight) {
      const isNvgAds = this.aiming && this.sightDef.overlay === "nvg";
      const targetHemi = isNvgAds ? 2.4 : this.lighting.hemiIntensity;
      const targetDir = isNvgAds ? 2.6 : this.lighting.dirIntensity;
      this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * Math.min(1, dt * 8);
      this.dirLight.intensity += (targetDir - this.dirLight.intensity) * Math.min(1, dt * 8);
    }

    if(performance.now()>this.muzzleFlashUntil){
      (this.muzzleFlash.material as THREE.MeshBasicMaterial).opacity*=.6;
      this.muzzleLight.intensity*=.6;
    }
    if(this.akimboLeftFlash&&this.akimboLeftLight&&performance.now()>this.akimboLeftFlashUntil){
      (this.akimboLeftFlash.material as THREE.MeshBasicMaterial).opacity*=.6;
      this.akimboLeftLight.intensity*=.6;
    }
    this.akimboKick.left*=.78;this.akimboKick.right*=.78;
    // Decay viewmodel recoil on wall-clock time, so a 144 Hz client and a 60 Hz
    // client see the same settle instead of a faster-snapping model on high fps.
    this.vmRecoilZ = decayViewmodelKick(this.vmRecoilZ, dt);
    this.vmRecoilPitch = decayViewmodelKick(this.vmRecoilPitch, dt);

    const now = performance.now();
    this.tracers = this.tracers.filter((t) => {
      const age = now - t.born;
      if (age > t.life) { this.scene.remove(t.line); (t.line.geometry as THREE.BufferGeometry).dispose(); (t.line.material as THREE.Material).dispose(); return false; }
      (t.line.material as THREE.LineBasicMaterial).opacity = 0.45 * (1 - age / t.life);
      return true;
    });

    this.ballisticParticles=this.ballisticParticles.filter(p=>{
      const age=now-p.born;
      if(age>=p.life){
        this.scene.remove(p.mesh);p.mesh.geometry.dispose();(p.mesh.material as THREE.Material).dispose();
        return false;
      }
      const seconds=Math.min(.05,dt);
      p.mesh.position.addScaledVector(p.velocity,seconds);
      p.velocity.y-=9.8*seconds;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity=1-age/p.life;
      return true;
    });

    this.thrownKnives=this.thrownKnives.filter(knife=>{
      const t=Math.min(1,(now-knife.born)/knife.travelMs);
      if(t>=1){this.scene.remove(knife.mesh);knife.mesh.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});return false;}
      knife.mesh.position.copy(knife.start).addScaledVector(knife.dir,knife.distance*t);
      knife.mesh.quaternion.copy(knife.rotation).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),t*Math.PI*2));
      return true;
    });
    // ---- Update rocket projectiles: animate from start to end, spawn explosion on arrival ----
    this.projectiles = this.projectiles.filter((p) => {
      const age = now - p.born;
      const ownerId=p.ownerId??this.selfId,ownerTeam=p.ownerTeam??(this.opts.team as string);
      const botOwner=this.combatants.get(ownerId);
      if (age >= p.travelMs) {
        // Owner-credited mine blast occurs before this launcher's own splash.
        if (p.applyLocalSplash && p.mineTarget) this.detonateOfflineMine(p.mineTarget);
        // Projectile reached the impact point — spawn explosion + remove.
        const rawExplosionKind = weaponById(p.weaponId).wonder?.kind;
        const explosionKind = rawExplosionKind === "singularity" || rawExplosionKind === "corrosion" ? rawExplosionKind : undefined;
        if (explosionKind === "singularity") {
          if (p.applyLocalSplash) {
            const at = Date.now();
            this.addGravityWell(`offline_gravity_${at}_${Math.random()}`, ownerId, ownerTeam,
              [p.end.x, p.end.y, p.end.z], p.splashRadius,
              at, at + GRAVITY_WELL_DURATION_MS*wonderModuleEffects(p.weaponId,this.wonderModuleId).durationMul, true, undefined, p.weaponId);
          }
        } else {
          this.spawnExplosion(p.end, explosionKind, p.splashRadius,p.weaponId);
        }
        // Apply SPLASH DAMAGE to all combatants within radius (offline only —
        // online damage is applied authoritatively by the server).
        //
        // CRITICAL FIX: The splash damage is computed against the rocket's FULL
        // TRAJECTORY LINE SEGMENT (start → end), NOT just the impact point. This
        // means a near-miss (rocket flies PAST an enemy and hits a far wall) still
        // deals splash damage based on the closest approach distance. Previously,
        // only enemies within `splashRadius` of the IMPACT point took damage — so
        // a rocket that narrowly missed an enemy but hit a wall 20m behind them
        // dealt ZERO damage. Now the closest point on the trajectory line is used,
        // so near-misses deal partial damage (the rocket's value is area denial).
        // Self-damage is determined only by proximity to the detonation, never flight path.
        if (p.applyLocalSplash && explosionKind !== "singularity") {
          const shotOrigin:Vec3=[p.start.x,p.start.y,p.start.z];
          const impact:Vec3=[p.end.x,p.end.y,p.end.z];
          for (const c of this.combatants.values()) {
            if (!c.alive) continue;
            if (!blastCanDamage(ownerId,ownerTeam,c.id,c.team,this.opts.mode)) continue;
            const cx = c.pos[0], cy = c.pos[1] + PLAYER_HEIGHT / 2, cz = c.pos[2];
            const corrosion=weaponById(p.weaponId).wonder?.kind==="corrosion";
            // Bot owners are only hurt by the detonation, not by their own flight-path near miss.
            const contact=launcherSplashContact(shotOrigin,impact,[cx,cy,cz],corrosion||c.id===ownerId);
            const d=contact.distance;
            if(d<=p.splashRadius&&this.hasLineOfSight(contact.visibilityOrigin,[cx,cy,cz])) {
              // Quadratic falloff: 100% damage at center (d=0), ~30% at half-radius,
              // ~10% at edge. This rewards direct hits much more than near-misses,
              // making the rocket feel powerful when it connects but not OP when it whiffs.
              // Plus a direct-hit bonus: if the combatant is within 1.5 units of the
              // closest point, apply full damage + 20% bonus (guaranteed kill on 100HP).
              const falloff = launcherSplashFactor(p.weaponId,d,p.splashRadius);
              const splashDmg = corrosion ? corrosionImpactDamage(p.damage, falloff) : p.damage * falloff;
              if(botOwner)this.damageFromOfflineBotTactical(botOwner,c,splashDmg,"frag",false,p.weaponId,true);
              else this.applyDamageLocal(c,splashDmg,false,p.weaponId);
              if (corrosion && c.alive) {
                // Repeated hits refresh the poison, never stack instant rocket damage.
                this.poisonByVictim.set(c.id, { expiresAt: now + CORROSION_DURATION_MS,
                  tickAt: now + CORROSION_TICK_MS, weaponId: p.weaponId, ownerId,
                  damagePerTick: corrosionTickDamage(p.damage) });
              }
            }
          }
          const selfDistance=blastDistance(impact,[this.pos.x,this.pos.y+PLAYER_HEIGHT/2,this.pos.z]);
          const blastLosOrigin=launcherBlastVisibilityOrigin(impact,shotOrigin);
          if(this.alive&&blastCanDamage(ownerId,ownerTeam,this.selfId,this.opts.team as string,this.opts.mode)&&selfDistance<=p.splashRadius&&this.hasLineOfSight(
            blastLosOrigin,[this.pos.x,this.pos.y+PLAYER_HEIGHT/2,this.pos.z])){
            const factor=launcherSplashFactor(p.weaponId,selfDistance,p.splashRadius);
            const dmg=explosionKind==="corrosion"?corrosionImpactDamage(p.damage,factor):p.damage*factor;
            this.takeDamage(dmg,botOwner?.name??this.opts.playerName,botOwner?.team??(this.opts.team as string),false,p.weaponId,botOwner?.pos,botOwner?.id);
          }
          this.damageLocalBallisticCoverExplosion([p.end.x,p.end.y,p.end.z],p.splashRadius,p.damage,p.weaponId);
          this.hitMarkerAt = performance.now();
        }
        this.scene.remove(p.mesh);
        // Dispose geometry/materials.
        p.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry?.dispose();
            const m = child.material;
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m?.dispose();
          }
        });
        return false;
      }
      const t = age / p.travelMs;
      p.mesh.position.lerpVectors(p.start, p.end, t);
      if (weaponById(p.weaponId).wonder?.kind === "singularity") p.mesh.rotation.z += dt * 5;
      return true;
    });

    // combatants mesh sync + humanoid animation
    this.updateCombatantMeshes(dt, now);
    this.updateTacticalVisuals(now);

    if (!this.opts.online && !this.matchEnded) {
      // Advance tick-driven offline poison DoTs so pause freezes them and dispose clears them cleanly.
      if (this.offlinePoisonDots.length > 0) {
        const remaining: typeof this.offlinePoisonDots = [];
        for (const dot of this.offlinePoisonDots) {
          dot.nextTickInSec -= dt;
          while (dot.nextTickInSec <= 0 && dot.ticksRemaining > 0 && !this.matchEnded) {
            dot.nextTickInSec += 0.5;
            dot.ticksRemaining--;
            if (dot.victimId === this.selfId) {
              if (this.alive && this.deaths === dot.deathCount) {
                this.takeDamage(2, dot.attacker.name, dot.attacker.team, false, "equipment_poison_dart", dot.attacker.pos, dot.attacker.id);
              } else {
                dot.ticksRemaining = 0;
              }
            } else {
              const victim = this.combatants.get(dot.victimId);
              if (victim?.alive && victim.deaths === dot.victimDeaths) {
                this.damageFromOfflineBotTactical(dot.attacker, victim, 2, "poison_dart");
              } else {
                dot.ticksRemaining = 0;
              }
            }
          }
          if (dot.ticksRemaining > 0) remaining.push(dot);
        }
        this.offlinePoisonDots = remaining;
      }
      // Rebuild once, then keep positions current as each bot moves.
      this.actorIndex.rebuild(this.combatants.values());
      for (const c of this.combatants.values()) {
        if (!this.opts.firingRange && c.isBot && c.alive && c.ai) {
          this.updateBotAI(c, dt, now);this.actorIndex.update(c);
        }
      }
    }
    this.updateRemoteFootsteps(now);

    if (!this.opts.online && this.opts.mode === "killconfirmed" && !this.matchEnded) {
      this.collectOfflineKillConfirmedTags();
    }
    if (!this.opts.online && !this.matchEnded)this.tickOrbitalPickup();
    if (!this.opts.online && this.opts.mode === "ctf" && !this.matchEnded) this.tickOfflineCtf();
    if (this.opts.online && this.socket?.connected && this.alive) {
      const state:Extract<C2S,{t:"state"}>={
        t: "state", pos: [this.pos.x, this.pos.y, this.pos.z] as Vec3, yaw: this.yaw, pitch: this.pitch,
        aiming: this.aiming, firing: this.mouseDown, reloading: this.reloading, alive: this.alive, sprinting: this.sprinting,
      };
      if(this.movementSendBudget.shouldSend(now,state)){
        this.socket.emit("message",state);this.movementPackets++;
      }
    }

    if (!this.alive && this.respawnAt === 0 && !this.opts.online && this.opts.mode !== "searchdestroy") {
      this.respawnAt = now + (respawnDelayForMode(this.opts.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS) ?? RESPAWN_DELAY_MS);
    }
    if (!this.alive && this.respawnAt && now >= this.respawnAt) {
      // Local, server and client agree on "time is up"; the player still has to
      // ask to come back. Survival keeps its automatic reinforcement return.
      if (this.opts.mode === "survival" && !this.opts.online) this.respawnSelf();
      else this.armRespawnPrompt(now);
    }

    // Physics remains exact; ease only the first-person camera across stair risers.
    if(this.cameraFeetY===null||Math.abs(this.cameraFeetY-this.pos.y)>3)this.cameraFeetY=this.pos.y;
    else this.cameraFeetY+=(this.pos.y-this.cameraFeetY)*Math.min(1,dt*11);
    const spectatorTargets=this.opts.mode==="searchdestroy"&&!this.alive
      ?[...this.combatants.values()].filter(c=>c.id!==this.selfId&&c.alive&&c.team===this.opts.team)
      :[];
    let spectatorTarget=spectatorTargets.find(c=>c.id===this.spectatorTargetId);
    if(spectatorTargets.length&&!spectatorTarget){
      spectatorTarget=[...spectatorTargets].sort((a,b)=>
        Math.hypot(a.pos[0]-this.pos.x,a.pos[2]-this.pos.z)-Math.hypot(b.pos[0]-this.pos.x,b.pos[2]-this.pos.z))[0];
      this.spectatorTargetId=spectatorTarget.id;
    }else if(!spectatorTargets.length)this.spectatorTargetId=undefined;
    if(spectatorTarget){
      // S&D deaths are permanent for the round: follow the selected living teammate.
      // Keep the spectator camera behind the operative rather than inside their
      // head mesh; the same offset is used by the match-finale camera path.
      this.camera.position.set(
        spectatorTarget.pos[0],
        spectatorTarget.pos[1]+EYE_HEIGHT,
        spectatorTarget.pos[2],
      );
      this.camera.rotation.set(spectatorTarget.pitch??0,(spectatorTarget.yaw??0)+Math.PI,0,"YXZ");
    }else{
      this.camera.position.set(this.pos.x,this.cameraFeetY+(this.mechActive?2.75:this.survivalDowned?0.45:EYE_HEIGHT),this.pos.z);
      // The game's yaw convention: forward = (sin yaw, 0, cos yaw) [see aimDir / updateMovement fwd].
      // Three.js camera local -Z is forward, so camera.rotation "YXZ" with yaw θ makes the
      // camera look toward (-sin θ, 0, -cos θ) — the OPPOSITE of our convention.
      // Adding π to the camera yaw aligns the camera forward with the game forward.
      this.camera.rotation.set(this.pitch, this.yaw + Math.PI, 0, "YXZ");
    }
    // Viewmodel parts are direct children of the camera; positionViewmodel (called above)
    // sets their camera-local positions. The camera's matrixWorld is updated by the renderer.

    this.updateBountyMarker(now);
    if (now - this.lastHudAt > 80) {
      this.lastHudAt = now;
      this.emitHud(now);
    }
  }

  // Sync all combatant meshes (position, rotation, death animation, occlusion
  // culling, humanoid animation). Extracted from the main update loop so the
  // dead-player branch can call it independently (to keep rendering other
  // players' death animations while the local player is dead).
  /** Generate opponent footfalls from observed world-space movement.
   * Works for offline bots and online snapshots. Perks are server-synchronized,
   * so Silent Steps players make no footfall sound to OTHER listeners either.
   */
  private updateRemoteFootsteps(now: number) {
    if (!this.alive || this.matchEnded) return;
    for (const c of this.combatants.values()) {
      if (c.isSelf || c.id === this.selfId || !c.alive) {
        this.remoteFootsteps.delete(c.id);
        continue;
      }
      const prev = this.remoteFootsteps.get(c.id);
      if (!prev || c.perkId === "silent_steps") {
        this.remoteFootsteps.set(c.id, { pos: [...c.pos], at: now });
        continue;
      }
      const distanceMoved = Math.hypot(c.pos[0] - prev.pos[0], c.pos[2] - prev.pos[2]);
      const elapsed = now - prev.at;
      if (distanceMoved < 0.9 && elapsed < 900) continue;
      // Large jumps are respawns / lag correction, not audible steps.
      if (distanceMoved > 10 || Math.abs(c.pos[1] - prev.pos[1]) > 0.55 || distanceMoved < 0.9) {
        this.remoteFootsteps.set(c.id, { pos: [...c.pos], at: now });
        continue;
      }
      const sprinting = distanceMoved / Math.max(0.1, elapsed / 1000) > 7.1;
      if (elapsed < (sprinting ? 245 : 335)) continue;
      this.remoteFootsteps.set(c.id, { pos: [...c.pos], at: now });
      const listenerDistance = Math.hypot(c.pos[0] - this.pos.x, c.pos[1] - this.pos.y, c.pos[2] - this.pos.z);
      const age=this.map.id==="floodgate"&&this.floodgateBreachAt!==null
        ?this.environmentTime-this.floodgateBreachAt:null;
      const wet=floodgateWaterEffect(c.pos[0],c.pos[1],c.pos[2],age,this.map.cover).flooded;
      this.sound.playFootstepAtDistance(listenerDistance,sprinting,wet);
    }
    for (const id of this.remoteFootsteps.keys()) {
      if (!this.combatants.has(id)) this.remoteFootsteps.delete(id);
    }
  }

  private updatePoisonVisual(id: string, pos: Vec3, status: "poison" | "burn" | null, now: number) {
    let fx = this.poisonBubbles.get(id);
    // One pool of procedural effects; when the damage type changes, replace
    // its geometry so acid green never disguises orange flame damage.
    if (fx && status && fx.userData.status !== status) {
      this.updatePoisonVisual(id,pos,null,now);
      fx = undefined;
    }
    if (!status) {
      if (fx) {
        this.scene.remove(fx);
        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        fx.traverse(obj => { if (obj instanceof THREE.Mesh) {
          geometries.add(obj.geometry);
          for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat);
        } });
        geometries.forEach(geo => geo.dispose());
        materials.forEach(mat => mat.dispose());
        this.poisonBubbles.delete(id);
      }
      return;
    }
    if (!fx) {
      fx = new THREE.Group();
      fx.userData.status = status;
      const burning=status==="burn";
      // The flame cannot rely on an emissive skin material: much of an
      // operative's body consists of separate armor meshes. Use a highly
      // visible, unlit envelope plus multiple moving tongues and embers.
      const aura = new THREE.Mesh(new THREE.SphereGeometry(burning?.73:.72, 12, 10),
        new THREE.MeshBasicMaterial({ color: burning?0xff5a0d:0x49ff68,
          transparent: true, opacity: burning?.25:.16, depthWrite: false,
          depthTest: true }));
      aura.position.y = burning?1.03:.98;
      fx.add(aura);
      const geo = burning ? new THREE.ConeGeometry(.10,.35,7) : new THREE.SphereGeometry(.105,8,6);
      const fireMaterials = burning ? [0xffb01c,0xff6117,0xffd357].map(color =>
        new THREE.MeshBasicMaterial({color,transparent:true,opacity:.86,depthWrite:false,depthTest:true}))
        : [];
      const poisonMat = burning ? null : new THREE.MeshBasicMaterial({color:0x80ff61,
        transparent:true,opacity:.78,depthWrite:false});
      for(let i=0;i<(burning?14:9);i++){
        const flame=new THREE.Mesh(geo,burning?fireMaterials[i%3]:poisonMat!);
        flame.userData.poisonBubble=i;
        fx.add(flame);
      }
      if(burning){
        const emberGeo=new THREE.SphereGeometry(.044,7,5);
        const emberMat=new THREE.MeshBasicMaterial({color:0xffdc70,
          transparent:true,opacity:.98,depthWrite:false,depthTest:true});
        for(let i=0;i<6;i++){
          const ember=new THREE.Mesh(emberGeo,emberMat);
          ember.userData.burnEmber=i;
          fx.add(ember);
        }
      }
      this.scene.add(fx);
      this.poisonBubbles.set(id, fx);
    }
    fx.position.set(...pos);
    let index = 0;
    for (const child of fx.children) {
      if (index++ === 0) {
        child.scale.setScalar(1 + Math.sin(now * 0.006) * 0.09);
        continue;
      }
      const i = index - 2;
      const burning=status==="burn";
      if(burning){
        const ember=child.userData.burnEmber!==undefined;
        const phase=ember ? child.userData.burnEmber : i;
        const t=(now*(ember?.0019:.00125)+phase*.163)%1;
        const angle=phase*2.39996+now*.0011;
        const radius=ember ? .25+(phase%3)*.19 : .28+(phase%4)*.14;
        child.position.set(Math.cos(angle)*radius,
          (ember?.42:.27)+t*(ember?1.68:1.53),
          Math.sin(angle)*radius);
        child.scale.setScalar(ember?.72+(.55*(1-t)):.59+(.53*(1-t)));
        if(!ember){
          child.rotation.z=Math.sin(now*.008+phase)*.25;
          child.rotation.x=Math.cos(now*.007+phase)*.17;
        }
      }else{
        const t=(now*.00055+i*.173)%1;
        const angle=i*2.39996+now*.0008;
        child.position.set(Math.cos(angle)*(.35+i%3*.14),.18+t*1.7,
          Math.sin(angle)*(.35+i%3*.14));
        child.scale.setScalar(.6+.6*(1-t));
      }
    }
  }

  private updateCombatantMeshes(dt: number, now: number) {
    // Round 20j: Thermal vision — when ADS with a thermal scope, make enemy
    // combatants emit a bright amber glow so they're visible through walls
    // (like a real thermal scope). Also brighten the scene for NVG.
    const isThermalAds = this.aiming && this.adsProgress > 0.3 && this.sightDef.overlay === "thermal";
    const isNvgAds = this.adsProgress > 0.3 && this.sightDef.overlay === "nvg";
    for (const id of this.poisonBubbles.keys()) {
      if (!this.combatants.has(id)) this.updatePoisonVisual(id, [0, 0, 0], null, now);
    }
    for (const [id,fx] of this.frozenFx) if(!this.combatants.has(id)){
      fx.removeFromParent();fx.traverse(o=>{if(o instanceof THREE.Mesh){
        o.geometry.dispose();(o.material as THREE.Material).dispose();
      }});this.frozenFx.delete(id);this.frozenUntil.delete(id);
    }
    for (const c of this.combatants.values()) {
      const frozen=c.alive&&(this.frozenUntil.get(c.id)??0)>now;
      if(frozen&&c.group&&!this.frozenFx.has(c.id)){
        const frost=new THREE.Group();frost.name="whiteout_frozen_crystals";
        const ice=new THREE.MeshBasicMaterial({color:0x9deeff,transparent:true,opacity:.52,depthWrite:false});
        for(let j=0;j<14;j++){
          const angle=j*2.39996,height=.20+(j%5)*.37;
          const shard=new THREE.Mesh(new THREE.ConeGeometry(.055+(j%3)*.013,.28+(j%4)*.11,5),ice);
          shard.position.set(Math.cos(angle)*(.25+j%3*.035),height,Math.sin(angle)*(.25+j%3*.035));
          shard.rotation.z=.3*Math.sin(angle);
          frost.add(shard);
        }
        c.group.add(frost);this.frozenFx.set(c.id,frost);
      }
      const frost=this.frozenFx.get(c.id);if(frost)frost.visible=frozen;
      const poisoned = c.alive && ((this.onlinePoisoned.get(c.id) ?? 0) > Date.now()
        || (this.poisonByVictim.get(c.id)?.expiresAt ?? 0) > now);
      // Death immediately ends the flames, regardless of remaining DoT expiry.
      // The downed death-animation mesh never carries a burning overlay.
      const burning = c.alive &&
        ((this.onlineBurning.get(c.id) ?? 0) > Date.now() ||
         (this.localBurning.get(c.id) ?? 0) > now);
      this.updatePoisonVisual(c.id, c.pos, burning ? "burn" : poisoned ? "poison" : null, now);
      if (!c.group) continue;
      const dx=c.pos[0]-this.pos.x,dz=c.pos[2]-this.pos.z;
      // Only tiny cosmetic attachments and unreadable labels use distance LOD.
      // Scoped aiming restores them; body/weapon silhouettes remain intact.
      const detailsVisible=this.adsProgress>.3 || dx*dx+dz*dz<90*90;
      for(const detail of c.remoteWeaponDetails??[])detail.visible=detailsVisible;
      // The Juggernaut's oversized mech replaces its pilot silhouette.
      const inMech=[...this.mechDrops.values()].some(d=>d.enteredBy===c.id&&d.expiresAt>Date.now());
      if(inMech){c.group.visible=false;continue;}
      if(c.alive)c.group.visible=true;
      // Thermal vision: override body material emissive for living enemies.
      if (c.skinMaterial && c.alive) {
        const isEnemy = c.team !== this.opts.team || isFreeForAllMode(this.opts.mode);
        if (frozen) {
          c.skinMaterial.emissive.setHex(0x8defff);
          c.skinMaterial.emissiveIntensity=.72;
        } else if (burning) {
          c.skinMaterial.emissive.setHex(0xff4b12);
          c.skinMaterial.emissiveIntensity = 1.1;
        } else if (poisoned) {
          c.skinMaterial.emissive.setHex(0x30ff56);
          c.skinMaterial.emissiveIntensity = 1.05;
        } else if (this.opts.mode === "ctf" && (this.ctfFlags.red.carrierId === c.id || this.ctfFlags.blue.carrierId === c.id)) {
          // Normal depth-tested material: hidden carriers never glow through cover.
          c.skinMaterial.emissive.setHex(0xffe56a);
          c.skinMaterial.emissiveIntensity = 1.0;
        } else if (isThermalAds && isEnemy && !c.isSelf) {
          // Bright amber emissive — "thermal signature"
          c.skinMaterial.emissive.setHex(0xff6600);
          c.skinMaterial.emissiveIntensity = 1.2;
        } else if (isNvgAds && isEnemy && !c.isSelf) {
          // Bright green signature survives the scope's selective color grading;
          // remains depth-tested, so enemies never glow through solid cover.
          c.skinMaterial.emissive.setHex(0x22ff55);
          c.skinMaterial.emissiveIntensity = 1.15;
        } else {
          // Reset to original skin emissive
          const skin = playerSkinById(c.playerSkinId);
          c.skinMaterial.emissive.set(c.bossVisual ? "#000000" : (skin.emissive ?? "#000000"));
          c.skinMaterial.emissiveIntensity = c.bossVisual ? 0 : skin.emissive ? 0.4 : 0;
        }
      }
      // Thermal ADS reveals exposed heat signatures through weather, not through
      // physical cover. The ordinary body shader is still obscured by snow fog.
      const warning=c.group?.getObjectByName("survival_pulse_warning");
      if(warning)warning.visible=c.alive&&(c.survivalAbilityLeft??9)<=2.2;
      if (c.bossVisual && c.alive) {
        const timer=this.survivalBossTimers.get(c.id);
        const charge=c.bossCharge ?? (timer?bossShockwaveCharge(timer.nextSkillAt,now):0);
        updateSurvivalBossArmor(c.bossVisual,c.weaponId,charge,now);
      }
      const thermalVisible=isThermalAds&&c.alive&&!c.isSelf&&
        (isFreeForAllMode(this.opts.mode)||c.team!==this.opts.team)&&
        Math.hypot(c.pos[0]-this.pos.x,c.pos[2]-this.pos.z)<165&&
        this.hasLineOfSight([this.pos.x,this.pos.y+EYE_HEIGHT,this.pos.z],
          [c.pos[0],c.pos[1]+1.1,c.pos[2]]);
      for(const overlay of c.thermalOverlays??[])overlay.visible=thermalVisible;
      c.group.position.set(c.pos[0], c.pos[1], c.pos[2]);
      c.group.rotation.y = c.yaw;
      // ---- Death animation: fall forward over ~900ms before hiding ----
      if (!c.alive && c.deathAnimAt && c.deathAnimDur) {
        const ageAtFinale = this.finaleDeathAges.get(c.id);
        const p = this.matchEnded && ageAtFinale !== undefined
          ? finaleDeathProgress(ageAtFinale, c.deathAnimDur, now - this.finaleStartedAt)
          : Math.min(1, (now - c.deathAnimAt) / c.deathAnimDur);
        if (p >= 1) {
          c.group.visible = false;
          if (c.nameSprite) c.nameSprite.visible = false;
          if (c.healthBar) c.healthBar.visible = false;
          if (c.healthBarBg) c.healthBarBg.visible = false;
          if (c.friendlyMarker) c.friendlyMarker.visible = false;
          if (c.shieldMesh) c.shieldMesh.visible = false;
          if (c.teamRing) c.teamRing.visible = false;
        } else {
          c.group.visible = true;
          // IK is only updated while alive. Without a death-specific arm
          // pose, the left support hand remains extended at the weapon grip
          // throughout lava/fire/spike deaths and ordinary combat deaths.
          if (c.parts) {
            c.deathPoseStart ??= captureThirdPersonDeathPose(c.parts);
            applyThirdPersonDeathPose(c.parts, c.deathPoseStart, p);
          }
          const ease = 1 - Math.pow(1 - p, 3);
          c.group.rotation.x = ease * (Math.PI / 2);
          c.group.position.y = c.pos[1] - ease * 0.4;
          c.group.rotation.z = Math.sin(p * Math.PI) * 0.15;
          if (c.nameSprite) c.nameSprite.visible = false;
          if (c.healthBar) c.healthBar.visible = false;
          if (c.healthBarBg) c.healthBarBg.visible = false;
          if (c.friendlyMarker) c.friendlyMarker.visible = false;
          if (c.shieldMesh) c.shieldMesh.visible = false;
          if (c.teamRing) c.teamRing.visible = false;
        }
      } else if (!c.alive) {
        c.group.visible = false;
        if (c.nameSprite) c.nameSprite.visible = false;
        if (c.healthBar) c.healthBar.visible = false;
          if (c.healthBarBg) c.healthBarBg.visible = false;
        if (c.friendlyMarker) c.friendlyMarker.visible = false;
        if (c.shieldMesh) c.shieldMesh.visible = false;
        if (c.teamRing) c.teamRing.visible = false;
      } else {
        // Server respawns and offline respawns both reset the entire rig.
        // Otherwise the weapon can reappear at the fallen position for a frame.
        if (c.deathPoseStart) {
          if (c.parts) resetThirdPersonDeathPose(c.parts);
          c.deathPoseStart = undefined;
        }
        // Downed co-op operatives lie prone (visual-only; no collision change).
        c.group.rotation.x = c.downed ? Math.PI/2 : 0;
        c.group.position.y = c.pos[1] + (c.downed ? 0.22 : 0);
        c.group.rotation.z = 0;
        c.group.visible = true;
        // The S&D spectator camera sits at the watched teammate's eyes, i.e.
        // inside their helmet. Hide that rig while it is being watched: the head
        // mesh otherwise fills the whole screen. The sync restores it next frame
        // once the spectator switches or respawns.
        if (c.id === this.spectatorTargetId) c.group.visible = false;
        // Name plate, health bar and the team ring on the floor all obey one
        // rule (combatant-markers.ts): smoke hides every world marker. The ring
        // used to punch straight through a cloud because smoke writes no depth,
        // which turned cover into a free enemy locator.
        const markers = combatantMarkers(
          { alive: true, detailsVisible, inSmoke: this.insideSmoke(c.pos) },
          this.showHealthBars,
        );
        if (c.nameSprite) c.nameSprite.visible = markers.name;
        if (c.teamRing) c.teamRing.visible = markers.groundRing;
        if (c.healthBarBg) c.healthBarBg.visible = markers.healthBar;
        if (c.healthBar) {
          c.healthBar.visible = markers.healthBar;
          const pct = Math.max(0, Math.min(1,c.health / (c.survivalMaxHealth ?? c.bossMaxHealth ?? c.eliteMaxHealth ?? MAX_HEALTH)));
          (c.healthBar as THREE.Mesh).scale.x = pct;
          (c.healthBar as THREE.Mesh).position.x = -0.45 * (1 - pct);
          (c.healthBar.material as THREE.MeshBasicMaterial).color.setHex(pct > 0.5 ? 0x33dd66 : pct > 0.25 ? 0xffaa33 : 0xff3333);
        }
        // Three.js depth testing already occludes the actual hidden pixels.
        // Never hide the WHOLE humanoid because a single chest ray touches cover:
        // a visible head/leg should stay visible while peeking around a wall.
        // The old ray-to-chest check made bots seem to vanish inside walls.

      }
      // ---- Friendly marker (TDM): show a floating green diamond above teammates.
      // Always visible (even through walls) so the player can locate their team.
      // Hidden for: self, enemies, dead players, and non-TDM modes.
      // A smoke cloud is opaque to EVERYTHING, including HUD markers: an ally
      // standing in smoke must not be a free target-locator through the screen.
      if (c.friendlyMarker) {
        const isFriendly = friendlyMarkerVisible({
          alive: c.alive,
          detailsVisible,
          inSmoke: this.insideSmoke(c.pos),
          teamMode: this.opts.mode === "tdm" || this.opts.mode === "killconfirmed" || this.opts.mode === "ctf",
          sameTeam: c.team === this.opts.team,
          isSelf: c.id === this.selfId,
        });
        c.friendlyMarker.visible = isFriendly;
        if (isFriendly) {
          // Gentle spin + vertical bob so the marker is eye-catching but not distracting.
          c.friendlyMarker.rotation.y += dt * 2;
          c.friendlyMarker.position.y = PLAYER_HEIGHT + 0.9 + Math.sin(now * 0.003) * 0.08;
        }
      }
      // ---- Round 19e: Spawn protection shield visibility ----
      if (c.shieldMesh) {
        const isProtected = c.spawnProtectedUntil && c.spawnProtectedUntil > Date.now() && c.alive;
        c.shieldMesh.visible = !!isProtected;
        if (isProtected) {
          // Pulse the opacity + scale for a "shield" effect.
          const pulse = 0.30 + Math.sin(now * 0.008) * 0.07;
          (c.shieldMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
          const s = 1 + Math.sin(now * 0.006) * 0.05;
          c.shieldMesh.scale.setScalar(s);
        }
      }
      // Offscreen/distant IK does not need sixty full rig solves each second.
      // This is presentation-only: positions, weapon hits and AI update normally.
      if (c.alive) {
        const last=this.botAnimationAt.get(c.id)??now-dt*1000;
        const dx=c.pos[0]-this.pos.x,dz=c.pos[2]-this.pos.z;
        const far=Math.abs(dx)>90||Math.abs(dz)>90;
        // Do not solve cosmetic limb IK at 60 Hz behind the player.
        const behind=dx*dx+dz*dz>225 &&
          dx*Math.sin(this.yaw)+dz*Math.cos(this.yaw)<-6;
        const interval=botAnimationIntervalMs(this.renderMode(),far,behind);
        if(!interval||now-last>=interval){
          this.animateHumanoid(c,interval?Math.min(.27,(now-last)/1000):dt,now);
          this.botAnimationAt.set(c.id,now);
        }
      }
    }
  }

  // Animate humanoid legs/arms based on movement. When the combatant is moving
  // horizontally, swing legs in opposition. When firing, kick arms back.
  private animateHumanoid(c: Combatant, dt: number, now: number) {
    if (!c.parts) return;
    const p = c.parts;
    // Detect motion by comparing position delta — we don't store prev pos per combatant,
    // so use a simple heuristic: bots always animate when alive (they're usually moving),
    // and the player animates only via the local engine (not rendered as a humanoid).
    // For online snapshots, we can detect motion by checking if pos changed since last frame.
    // Simpler: use the combatant's walkPhase and advance it when alive.
    const moving = c.alive;
    if (moving) {
      c.walkPhase = (c.walkPhase ?? 0) + dt * 8;
    } else {
      c.walkPhase = 0;
    }
    const swing = Math.sin(c.walkPhase ?? 0) * 0.5;
    const swing2 = Math.sin((c.walkPhase ?? 0) + Math.PI) * 0.5;
    p.upperLegL.rotation.x = swing;
    p.upperLegR.rotation.x = swing2;
    // Knee bends slightly when leg swings forward
    p.lowerLegL.rotation.x = Math.max(0, -swing * 0.6);
    p.lowerLegR.rotation.x = Math.max(0, -swing2 * 0.6);
    // Gun recoil is applied to the weapon first. Then solve BOTH arms against
    // the transformed grips so hands stay attached while firing and aiming.
    const recoilAge = c.lastFireRecoil ? now - c.lastFireRecoil : 9999;
    const recoil = recoilAge < 100 ? (1 - recoilAge / 100) * 0.15 : 0;
    p.weaponStub.traverse(obj=>{if(obj.name==="weapon_charm")swingWeaponCharm(obj,now);});
    p.weaponStub.position.copy(p.weaponBase);
    p.weaponStub.position.z -= recoil * 0.5;
    p.weaponStub.position.y += Math.sin(c.walkPhase ?? 0) * 0.006;
    // Third-person aim pitch is the same sign as the existing head pitch.
    p.weaponStub.rotation.x = c.pitch * 0.35 - recoil * 0.3;

    if(c.weaponId===RIOT_SHIELD_ID&&c.riotShieldRaised&&(c.riotShieldHp??RIOT_SHIELD_HP)>0){p.weaponStub.position.y-=.42;p.weaponStub.rotation.x+=.85;}
    const rightGrip = p.weaponHoldRight.clone()
      .applyQuaternion(p.weaponStub.quaternion).add(p.weaponStub.position);
    const leftGrip = p.weaponHoldLeft.clone()
      .applyQuaternion(p.weaponStub.quaternion).add(p.weaponStub.position);
    if(c.weaponId===RIOT_SHIELD_ID&&(c.riotShieldHp??RIOT_SHIELD_HP)>0){const panel=shieldPanel(!!c.riotShieldRaised);leftGrip.set(-panel.right+.12,.95,panel.forward-.07);}
    poseBotArm(p.upperArmR, p.lowerArmR, rightGrip, -1);
    poseBotArm(p.upperArmL, p.lowerArmL, leftGrip, 1);
    // Head tracks pitch (look up/down with aim)
    p.head.rotation.x = c.pitch * 0.7;
    // Torso also slightly pitches
    p.torso.rotation.x = c.pitch * 0.3;
  }

  private updateMovement(dt: number) {
    // Maintain mobile sprint hysteresis so small joystick fluctuations do not
    // repeatedly cancel sprint. The touch overlay uses the same shared rule.
    if(this.bayonetChargeActive)this.yaw=clampBayonetChargeYaw(this.bayonetChargeYaw,this.yaw,BAYONET_CHARGE_TURN_LIMIT);
    const touchAutoSprint = this.touchMode && shouldTouchAutoSprint(
      Math.hypot(this.touchMoveX, this.touchMoveY),
      -this.touchMoveY,
      this.touchAutoSprintActive,
    );
    this.touchAutoSprintActive = touchAutoSprint;
    const isSprintKey = this.bayonetChargeActive || this.keys["ShiftLeft"] || this.keys["ShiftRight"] || this.touchSprint || touchAutoSprint;
    // Sprint only when moving forward AND not ADS AND weapon allows it (melee always sprints).
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // right = forward × up (right-handed) — this is the player's actual right side,
    // matching the camera after the +π yaw fix. Previously this was (fwd.z, 0, -fwd.x),
    // which after the camera fix pointed LEFT (inverted strafe on desktop + mobile).
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const move = new THREE.Vector3();
    let forwardAmt = 0;
    if (this.touchMode || this.controllerActive) {
      // On-screen joystick: touchMoveY = -1 means forward
      move.addScaledVector(fwd, -this.touchMoveY);
      move.addScaledVector(right, this.touchMoveX);
      forwardAmt = -this.touchMoveY;
    } else {
      if (this.keys["KeyW"]) { move.add(fwd); forwardAmt += 1; }
      if (this.keys["KeyS"]) { move.sub(fwd); forwardAmt -= 1; }
      if (this.keys["KeyD"]) move.add(right);
      if (this.keys["KeyA"]) move.sub(right);
    }
    if(this.bayonetChargeActive){move.copy(fwd);forwardAmt=1;}
    const movingForward = forwardAmt > 0.3;
    // Sprint engaged: shift held + moving forward + not ADS + not firing + alive.
    // Can't sprint with a sniper/sniper-equivalent out at full ADS — must release.
    // ALSO gated on stamina: can't start a sprint with 0 stamina; must regen above
    // STAMINA_RESUME first (prevents stutter-sprint at the empty threshold).
    const reaperMovement=this.orbitalWeaponActive&&orbitalReaperEquipped(this.map,this.weaponId);
    const staminaAllowsSprint = this.stamina > SPRINT_STAMINA.resumeThreshold || (this.sprinting && this.stamina > 0);
    const wasSprinting = this.sprinting;
    // Sprint ADS has been removed: all weapons must lower their sights during
    // sprint and stop sprinting before firing, on mouse and touch alike.
    const firingInput=!this.bayonetChargeActive&&(this.mouseDown||this.touchFiring||this.akimboRightDown||this.touchAkimboRight);
    this.sprinting = this.bayonetChargeActive || (!this.mechActive && isSprintKey && movingForward && !this.aiming &&
      !firingInput && this.alive && this.onGround && staminaAllowsSprint);
    if (this.sprinting && this.reloading && this.activePerkId !== "field_loader") {
      this.reloading = false; // interrupted; keep partial mag
    }
    if (this.sprinting) this.aiming = false;
    if (this.sprinting && !wasSprinting) {
      // Just started sprinting — play a subtle ADS-out SFX for feedback.
      this.sound.play("ads_out", { volume: 0.3 });
    }
    // ---- Stamina drain / regen ----
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - SPRINT_STAMINA.drainPerSecond * sprintDrainMultiplier(this.activePerkId) *
        (reaperMovement?ORBITAL_REAPER_STAMINA_DRAIN_MULTIPLIER:1) * dt);
      this.lastSprintAt = performance.now();
      if (this.stamina <= 0) {
        // Exhausted — force-stop the sprint (will resume only after regen above threshold).
        this.sprinting = false;
        if(this.bayonetChargeActive)this.finishBayonetCharge("exhausted");
      }
    } else {
      const sinceSprint = performance.now() - this.lastSprintAt;
      if (sinceSprint > SPRINT_STAMINA.regenerationDelayMs) {
        this.stamina = Math.min(SPRINT_STAMINA.maximum, this.stamina + SPRINT_STAMINA.regenerationPerSecond * dt);
      }
    }
    // Speed multipliers.
    let speedMul = 1.0;
    if (this.sprinting && this.aiming) speedMul = MOVEMENT.sprintAdsMultiplier;
    else if (this.aiming) speedMul = 0.55;
    else if (this.sprinting) speedMul = MOVEMENT.sprintMultiplier;  // was 1.6 — higher sprint speed for better map traversal
    // Momentum is intentionally preserved in the air; ground stopping and
    // direction changes are tuned independently below.
    if(this.mechActive)speedMul*=mechTuning(this.mechActive.moduleId).movement;
    else if(this.activePerkId === "lightweight") speedMul *= 1.12;
    if(this.localCryoSlowUntil>performance.now())speedMul*=CRYO_SLOW_FACTOR;
    if(this.stimBoostUntil>performance.now())speedMul*=STIM_SPEED_MULTIPLIER;
    if(this.opts.mode==="survival")speedMul*=survivalMovementMultiplier(this.survivalUpgradeRanks,performance.now()-this.survivalLastKillAt);
    const carryingFlag=this.opts.mode==="ctf" && (this.ctfFlags.red.carrierId===this.selfId||this.ctfFlags.blue.carrierId===this.selfId);
    if(reaperMovement&&!carryingFlag)speedMul*=ORBITAL_REAPER_SPEED_MULTIPLIER;
    if(carryingFlag)speedMul*=CTF_SPEED_MULTIPLIER;
    const water=floodgateWaterEffect(this.pos.x,this.pos.y,this.pos.z,
      this.map.id==="floodgate"&&this.floodgateBreachAt!==null
        ?this.environmentTime-this.floodgateBreachAt:null,this.map.cover);
    const baseSpeed = MOVEMENT.walk * ctfCarrierWeaponSpeed(this.eff.moveSpeed,carryingFlag) * speedMul * sludgeMovementFactor([this.pos.x,this.pos.y,this.pos.z],this.opts.team,Date.now(),[...this.wonderFields.values()],isFreeForAllMode(this.opts.mode)) * water.speedMultiplier;
    // Footstep SFX: every ~320ms while running on ground. Louder/faster when sprinting.
    // Ladder climbing is silent: there is no footfall to report to nearby bots.
    if (this.onGround && move.lengthSq() > 0.1 && !this.climbingLadder) {
      const stepInterval = this.sprinting ? 260 : 360;
      if (performance.now() - this.lastFootstepAt > stepInterval) {
        this.lastFootstepAt = performance.now();
        if (this.activePerkId !== "silent_steps") {
          this.sound.play(water.flooded?"water_footstep":"footstep", { volume: water.flooded?(this.sprinting?.48:.34):(this.sprinting?.43:.3) });
          if(!this.opts.online&&!this.opts.firingRange)
            this.publishBotNoise({sourceId:this.selfId,pos:[this.pos.x,this.pos.y,this.pos.z],
              at:performance.now(),kind:"footstep",sprinting:this.sprinting});
        }
      }
    }
    if (move.lengthSq()>1 || (!this.controllerActive&&move.lengthSq()>0))move.normalize();
    if (isTaserAdsBlocked(this.equipmentAdsBlockedUntil,performance.now()) && this.alive) {
      const twitch=taserMovementJitter(performance.now());
      move.x+=twitch.x;move.z+=twitch.z;
    }
    move.multiplyScalar(baseSpeed);
    // Exponential response is stable across variable frame times. Separate
    // acceleration, braking, reversal, and aerial steering behavior.
    [this.vel.x, this.vel.z] = responsiveHorizontalVelocity(
      this.vel.x, this.vel.z, move.x, move.z, this.onGround, dt,
    );

    // Press-edge jump with landing buffer + ledge grace. Holding Space cannot
    // repeatedly bunny-hop; tap once shortly before landing or after a ledge.
    const now = performance.now();
    const jumpHeld = !!this.keys["Space"];
    if ((jumpHeld && !this.wasJumpHeld) || ((this.touchMode||this.controllerActive) && this.touchJumpQueued)) {
      this.lastJumpPressedAt = now;
    }
    this.wasJumpHeld = jumpHeld;
    this.touchJumpQueued = false;
    if (this.onGround) this.lastGroundedAt = now;
    const wantJump = !this.mechActive && !this.bayonetChargeActive && canUseBufferedJump(
      now, this.lastJumpPressedAt, this.lastGroundedAt, this.onGround,
    );
    if (wantJump) {
      this.lastJumpPressedAt = -Infinity;
      this.lastGroundedAt = -Infinity;
      this.vel.y = MOVEMENT.jumpVelocity * (this.activePerkId === "lightweight" ? 1.08 : 1);
      this.onGround = false;
      // Running takeoffs carry additional horizontal momentum, whether the
      // player is sprinting or moving at ordinary running speed.
      [this.vel.x, this.vel.z] = runJumpTakeoffVelocity(
        this.vel.x, this.vel.z, move.x, move.z, this.sprinting,
        reaperMovement?ORBITAL_REAPER_JUMP_MOMENTUM_MULTIPLIER:1,
      );
      if (this.activePerkId !== "silent_steps") this.sound.play(water.flooded?"water_footstep":"footstep", { volume: water.flooded?.34:.4 });
    }
    // Gravity: slightly stronger so jumps don't feel floaty.
    this.vel.y -= MOVEMENT.gravity * orbitalGravity(this.map,
      reaperMovement?this.weaponId:undefined) * dt;

    // ---- Ladders ----
    // Touching a ladder suspends gravity: W climbs, S descends, no input holds.
    // The rungs themselves never block, so the climber hugs the ladder's wall.
    // A fresh jump press wins over the ladder so the player can bail off it.
    this.climbingLadder = false;
    let heldLadder:CoverBox|null=null;
    let ladderCrest=0;
    if (this.alive && !this.mechActive && !wantJump) {
      const nearby=this.coverNear(this.pos.x,this.pos.z,1.5);
      const ladder=ladderAt(nearby,this.pos.x,this.pos.z,this.pos.y,PLAYER_RADIUS);
      if (ladder) {
        heldLadder=ladder;
        ladderCrest=nearby.filter(c=>c.ladder).reduce((top,c)=>Math.max(top,c.pos[1]+c.size[1]),0);
        this.climbingLadder = true;
        this.vel.y = Math.max(-1, Math.min(1, forwardAmt)) * LADDER_CLIMB_SPEED;
      }
    }

    const oldPos=this.pos.clone();
    const next = this.pos.clone();
    next.x += this.vel.x * dt;
    next.z += this.vel.z * dt + water.pushZ * dt;
    next.y += this.vel.y * dt;
    // The climb volume is deliberately non-blocking so bots and hitscan can
    // pass through it. Hold the player's horizontal position while their hands
    // are below the crest; otherwise forward input drifts through the rungs and
    // silently drops the climber. The last 0.8 m remains free for a clean step-off.
    if(heldLadder&&ladderHorizontalCling(this.pos.y,ladderCrest)){
      next.x=this.pos.x;next.z=this.pos.z;this.vel.x=0;this.vel.z=0;
    }
    // Gravity wells drag the local human player as well as bots. This remains
    // inside the normal collision resolution, so no pulling through walls.
    for (const well of this.gravityWells.values()) {
      const nowMs = Date.now();
      if (!this.alive || nowMs < well.activatesAt || nowMs >= well.expiresAt ||
          well.ownerId === this.selfId ||
          (!isFreeForAllMode(this.opts.mode) && well.ownerTeam === this.opts.team)) continue;
      if (!this.hasLineOfSight(well.pos, [this.pos.x, this.pos.y + 1, this.pos.z])) continue;
      const [dx, dz] = gravityPullOffset(well.pos, [this.pos.x, this.pos.y, this.pos.z], well.radius, dt*wonderModuleEffects("wonder_singularity",well.ownerId===this.selfId?this.wonderModuleId:undefined).pullMul);
      next.x += dx;
      next.z += dz;
    }
    const desiredHorizontalX = next.x, desiredHorizontalZ = next.z;

    // ---- Horizontal collision against cover (with step-up for short boxes) ----
    const r = PLAYER_RADIUS;
    const nearbyCover = this.coverAlong([this.pos.x,0,this.pos.z],[next.x,0,next.z],3);
    // Stop rising into the underside of a floor before resolving side contact.
    if (next.y > this.pos.y) {
      for (const cov of nearbyCover) {
        if (cov.kind === "accent" || cov.ladder) continue;
        const underside = cov.pos[1] - cov.size[1];
        if (this.pos.y + PLAYER_HEIGHT > underside || next.y + PLAYER_HEIGHT <= underside) continue;
        if (Math.abs(next.x - cov.pos[0]) >= cov.size[0] + r ||
            Math.abs(next.z - cov.pos[2]) >= cov.size[2] + r) continue;
        next.y = underside - PLAYER_HEIGHT - 0.001;
        this.vel.y = 0;
      }
    }
    for (const cov of nearbyCover) {
      // Ladder rungs are a climb volume, not a wall: holding W climbs them.
      if (cov.ladder) continue;
      const cx = cov.pos[0], cz = cov.pos[2];
      const hx = cov.size[0], hz = cov.size[2];
      const minY = cov.pos[1] - cov.size[1], maxY = cov.pos[1] + cov.size[1];
      // If player can step onto this box (top is within step reach), don't block horizontally
      if (maxY - next.y < BOT_STEP_HEIGHT && maxY > next.y) continue;
      // Skip if player is above the box top (standing on it) or below the box bottom
      if (next.y >= maxY - 0.05) continue;
      if (next.y + PLAYER_HEIGHT < minY) continue;
      if (Math.abs(next.x - cx) < hx + r && Math.abs(next.z - cz) < hz + r) {
        const overlapX = hx + r - Math.abs(next.x - cx);
        const overlapZ = hz + r - Math.abs(next.z - cz);
        if (overlapX < overlapZ) next.x = cx + Math.sign(next.x - cx) * (hx + r);
        else next.z = cz + Math.sign(next.z - cz) * (hz + r);
      }
    }
    // arena bounds
    const lim = this.map.size - 1;
    next.x = Math.max(-lim, Math.min(lim, next.x));
    next.z = Math.max(-lim, Math.min(lim, next.z));
    // A bayonet charge that runs into geometry stops there and enters its
    // cooldown, exactly like hitting a body. Without this the player slid along
    // the wall for the rest of the charge while the pose kept playing.
    const chargeBlockedByGeometry = this.bayonetChargeActive && !this.opts.online &&
      (Math.hypot(next.x-oldPos.x,next.z-oldPos.z) <
        Math.hypot(desiredHorizontalX-oldPos.x,desiredHorizontalZ-oldPos.z)*.55);
    // Don't keep accumulating velocity into a wall; removes wall-hugging
    // jitter and makes direction changes immediately responsive.
    if (Math.abs(next.x - desiredHorizontalX) > 0.001) this.vel.x = 0;
    if (Math.abs(next.z - desiredHorizontalZ) > 0.001) this.vel.z = 0;

    // ---- Vertical collision: stand on top of platforms/stairs ----
    const groundY = groundHeightAt(this.coverNear(next.x,next.z,2.5), next.x, next.z, next.y, r);
    if (next.y <= groundY) {
      next.y = groundY;
      this.vel.y = 0;
      this.onGround = true;
    } else if (next.y > 0) {
      // falling or jumping — check if still above ground
      this.onGround = false;
    }
    // Hanging on a ladder counts as grounded: sprint stamina, buffered jumps and
    // weapon sway all behave as if the player were standing, not airborne.
    if (this.climbingLadder) this.onGround = true;
    // also keep arena floor as minimum
    if (next.y < 0) { next.y = 0; this.vel.y = 0; this.onGround = true; }
    this.pos.copy(next);
    if(this.bayonetChargeActive&&!this.opts.online){
      // Keep the rest of the move update running: only the charge ends here.
      if(chargeBlockedByGeometry)this.finishBayonetCharge("blocked");
      else {
      const chargeLen=Math.hypot(next.x-oldPos.x,next.z-oldPos.z);
      if(chargeLen>.001){
        const origin:Vec3=[oldPos.x,oldPos.y+1.05,oldPos.z],dir:Vec3=[this.bayonetChargeDir.x,0,this.bayonetChargeDir.z];
        let hit:Combatant|null=null,bestT=chargeLen+1.15;
        for(const target of this.combatants.values()){
          if(!target.alive||(!isFreeForAllMode(this.opts.mode)&&target.team===this.opts.team)||
            (target.spawnProtectedUntil&&target.spawnProtectedUntil>Date.now()))continue;
          const ray=rayCombatantHit(origin,dir,target.pos);
          if(!ray||ray.t<0||ray.t>bestT||!this.hasLineOfSight(origin,[target.pos[0],target.pos[1]+1,target.pos[2]]))continue;
          bestT=ray.t;hit=target;
        }
        if(hit){this.pos.set(origin[0]+dir[0]*Math.max(0,bestT-.65),this.pos.y,origin[2]+dir[2]*Math.max(0,bestT-.65));this.applyDamageLocal(hit,100,false,this.weaponId);this.finishBayonetCharge("hit");}
      }
      }
    }

    // ---- Dynamic spread factor (drives HUD crosshair size) ----
    // 0 = perfectly accurate (still + ADS). 1 = max bloom (sprinting + jumping + firing).
    this.currentSpread = firingMotionFactor({
      sprinting: this.sprinting, airborne: !this.onGround, movingFast: this.vel.lengthSq() > 4,
      firing: this.mouseDown || this.touchFiring, aiming: this.aiming, bloom: this.shotBloom,
      tasered: isTaserAdsBlocked(this.equipmentAdsBlockedUntil,performance.now()),
    });
    // Advance the sprint-sway phase so the viewmodel bobs left/right while sprinting.
    if (this.sprinting) {
      this.sprintPhase += dt * 11;
    } else {
      this.sprintPhase *= 0.9;  // decay back to neutral when not sprinting
    }
  }

  /** Bot Wonder attacks use the existing projectile, chain and deployable
   * simulations. Damage is always attributed to the bot owner. */
  private botWonderTargets(owner:Combatant):Combatant[]{
    const targets:Combatant[]=[...this.combatants.values()];
    if(this.alive)targets.push({
      id:this.selfId,name:this.opts.playerName,team:this.opts.team as string,
      isBot:false,isSelf:true,pos:[this.pos.x,this.pos.y,this.pos.z],
      yaw:this.yaw,pitch:this.pitch,health:this.health,alive:true,
      weaponId:this.weaponId,weaponSkinId:"default",playerSkinId:"default",
      kills:this.kills,deaths:this.deaths,score:0,
    });
    return targets.filter(c=>c.alive&&c.id!==owner.id&&
      (isFreeForAllMode(this.opts.mode)||c.team!==owner.team)&&
      !(c.spawnProtectedUntil&&c.spawnProtectedUntil>Date.now()));
  }

  private botWonderDamage(owner:Combatant,victim:Combatant,damage:number,weaponId:string):void{
    const amount=this.opts.mode==="survival"
      ?damage*0.65*survivalWaveDamageMul(this.survivalWave)*
        survivalWaveMutators(this.survivalTier,this.survivalWave).damageMul
      :damage;
    this.damageFromOfflineBotTactical(owner,victim,amount,"frag",false,weaponId);
  }

  private fireOfflineBotWonder(owner:Combatant,w:WeaponDef,origin:Vec3,dir:Vec3):void{
    const targets=this.botWonderTargets(owner);
    const rules=w.wonder!;
    const kind=rules.kind;
    if(kind==="drone"){
      for(const [id,d] of this.harbingerDrones)if(d.ownerId===owner.id)this.removeHarbinger(id);
      const hit=closestCoverHit(this.coverForRay(origin,dir,14),origin,dir,14,rayBox);
      const pos=harbingerPlacement(origin,dir,hit?.distance??14,this.map.size),tune=harbingerTuning();
      this.addHarbinger("bot_harbinger_"+(++this.localWonderSequence),owner.id,owner.team,pos,
        Date.now()+tune.durationMs,tune.health,"",true);
    }else if(kind==="turret"){
      const candidate=turretDeployPosition(owner.pos,owner.yaw,this.map.cover,this.map.size);
      const pos:Vec3=[candidate[0],botGroundHeight(this.map.cover,candidate[0],candidate[2],candidate[1]),candidate[2]];
      for(const [id,t] of this.bulletSpitters)if(t.ownerId===owner.id)this.removeBulletSpitter(id);
      this.placeBulletSpitter("bot_spitter_"+owner.id+"_"+Date.now(),owner.id,pos,owner.yaw,
        Date.now()+TURRET_LIFETIME_MS,true);
    }else if(kind==="cluster"){
      this.addClusterVolley({id:"bot_cluster_"+(++this.localWonderSequence),ownerId:owner.id,
        ownerTeam:owner.team,launchedAt:Date.now(),
        shots:clusterShots(origin,dir,this.map.cover,this.map)},true);
    }else if(kind==="singularity"||kind==="corrosion"){
      this.spawnRocketProjectile(origin,dir,owner.weaponSkinId,w.stats.damage,true,w.id,owner);
    }else if(kind==="smart"){
      const matches=targets.filter(c=>
        Math.hypot(c.pos[0]-origin[0],c.pos[2]-origin[2])<=w.stats.range&&
        this.hasLineOfSight(origin,[c.pos[0],c.pos[1]+1.05,c.pos[2]]))
        .sort((a,b)=>Math.hypot(a.pos[0]-origin[0],a.pos[2]-origin[2])-
          Math.hypot(b.pos[0]-origin[0],b.pos[2]-origin[2])).slice(0,SMART_MAX_TAGS);
      for(const victim of matches){
        const to:Vec3=[victim.pos[0],victim.pos[1]+1.05,victim.pos[2]];
        this.spawnWonderBeam(origin,to,"smart");
        this.botWonderDamage(owner,victim,w.stats.damage,w.id);
      }
    }else if(kind==="flame"){
      this.spawnFlameSpray(origin,dir);
      for(const victim of targets){
        const to:Vec3=[victim.pos[0],victim.pos[1]+1,victim.pos[2]];
        if(inFlameCone(origin,dir,to,HELLFIRE_RANGE)&&this.hasLineOfSight(origin,to))
          this.botWonderDamage(owner,victim,w.stats.damage,w.id);
      }
    }else if(kind==="sludge"){
      const victim=targets.find(c=>this.hasLineOfSight(origin,[c.pos[0],c.pos[1]+1,c.pos[2]]));
      if(!victim)return;
      const at:Vec3=[victim.pos[0],victim.pos[1]+.12,victim.pos[2]];
      this.addWonderField("bot_sludge_"+(++this.localWonderSequence),owner.id,owner.team,w.id,
        "sludge",at,rules.radius,Date.now()+8500,true);
      for(const target of targets)if(
        Math.hypot(target.pos[0]-at[0],target.pos[2]-at[2])<=rules.radius&&
        this.hasLineOfSight([at[0],at[1]+.5,at[2]],[target.pos[0],target.pos[1]+1,target.pos[2]]))
        this.botWonderDamage(owner,target,w.stats.damage,w.id);
    }else if(kind==="storm"){
      const counts=new Map<string,number>();
      for(const pelletDir of stormPelletDirections(dir)){
        const impact=traceStormPellet(origin,pelletDir,w.stats.range,this.coverForRay(origin,pelletDir,w.stats.range),
          this.stormVictims(owner.id,owner.team));
        if(impact.victim){
          const victim=targets.find(c=>c.id===impact.victim!.id);
          if(!victim)continue;
          const hits=counts.get(victim.id)??0;
          if(hits<STORM_MAX_DIRECT_HITS_PER_TARGET){
            this.botWonderDamage(owner,victim,STORM_DIRECT_DAMAGE,w.id);
            counts.set(victim.id,hits+1);
          }
          this.spawnWonderBeam(origin,[victim.pos[0],victim.pos[1]+1.05,victim.pos[2]],"storm");
          this.chainStormOffline(victim,STORM_DIRECT_DAMAGE,STORM_CHAIN_JUMPS,counts,owner.id,owner.team);
        }else{
          const at=stormMinePosition(impact.point,this.map.cover);
          const own=[...this.stormMines].filter(([,m])=>m.ownerId===owner.id&&m.offline);
          if(own.length>=STORM_MAX_MINES_PER_OWNER)this.removeStormMine(own[0][0]);
          this.addStormMine("bot_storm_"+(++this.localWonderSequence),at,
            Date.now()+STORM_MINE_LIFETIME_MS,true,owner.id,owner.team);
        }
      }
    }else if(kind==="shield"){
      owner.riotShieldRaised=false;
      this.botFireRay(owner,origin,dir,computeEffectiveStats(w,
        owner.ai?.attachments??{sight:null,barrel:null,grip:null,magazine:null}),w.stats.headshotMult);
    }
    if(kind==="shield"||kind==="rail")
      this.spawnTracer(origin,dir,owner.weaponSkinId,0,w.stats.range,undefined,w.id);
    this.playEnemyFireSound(owner.pos,w.id,false);
  }
  private tryOfflineBotWonder(owner:Combatant,target:Combatant,now:number):boolean{
    const ai=owner.ai;
    if(!ai||owner.perkId!=="wonder_weapon"||!owner.botWonderId||
       ai.wonderEquippedUntil||this.orbitalBotHolders.has(owner.id))return false;
    const w=weaponById(owner.botWonderId);
    if(!w.wonder||w.disabled||
       Math.hypot(target.pos[0]-owner.pos[0],target.pos[2]-owner.pos[2])>w.stats.range)return false;
    if(w.wonder.kind==="shield"){
      const shield=tickRiotShield(owner.riotShieldHp??0,owner.riotShieldReadyAt??0,now);
      owner.riotShieldHp=shield.hp;owner.riotShieldReadyAt=shield.readyAt;
      if(!shield.hp){
        if(!owner.riotShieldReadyAt)owner.riotShieldReadyAt=now+RIOT_SHIELD_RECHARGE_MS;
        return false;
      }
    }else{
      const state=this.botWonderCharges.get(owner.id)??drainedWonderCharges(w.wonder,now);
      const paid=spendWonderCharge(state,w.wonder,now);
      if(!paid){
        this.botWonderCharges.set(owner.id,tickWonderCharges(state,w.wonder,now));
        return false;
      }
      this.botWonderCharges.set(owner.id,paid);
    }
    const origin:Vec3=[owner.pos[0],owner.pos[1]+1.5,owner.pos[2]];
    const delta:Vec3=[target.pos[0]-origin[0],target.pos[1]+1.05-origin[1],target.pos[2]-origin[2]];
    const len=Math.hypot(...delta)||1;
    const dir:Vec3=[delta[0]/len,delta[1]/len,delta[2]/len];
    ai.wonderReturnWeaponId=owner.weaponId;
    owner.weaponId=w.id;owner.riotShieldRaised=false;
    this.rebuildCombatantMesh(owner);
    this.fireOfflineBotWonder(owner,w,origin,dir);
    owner.riotShieldRaised=w.wonder.kind==="shield" && (owner.riotShieldHp??0)>0;
    owner.lastFireRecoil=now;
    ai.wonderEquippedUntil=now+850;
    ai.nextShotAt=now+1200;ai.burstEndsAt=ai.nextShotAt;ai.burstShotsLeft=0;
    owner.spawnProtectedUntil=0;
    return true;
  }

  // ---- Bot AI (offline) ----
  // Bots use the same ground-height logic as the player so they can climb
  // stairs/ramps and reach elevated positions on vertical maps.
  private updateBotAI(c: Combatant, dt: number, now: number) {
    const ai = c.ai!;
    // Any health drop since the last tick means the bot is under fire; it
    // feeds human-like dodge reactions (e.g. a break-gait combat hop).
    const healthBefore = ai.lastKnownHealth ?? c.health;
    if (c.health < healthBefore) ai.lastHurtAt = now;
    ai.lastKnownHealth = c.health;
    const perk=c.perkId;
    if(ai.wonderEquippedUntil && now>=ai.wonderEquippedUntil){
      ai.wonderEquippedUntil=0;c.riotShieldRaised=false;
      c.weaponId=ai.wonderReturnWeaponId??c.weaponId;
      this.rebuildCombatantMesh(c);
    }
    if(perk==="well_prepared" && ai.secondaryWeaponId &&
       !this.orbitalBotHolders.has(c.id) && !ai.wonderEquippedUntil &&
       now>=(ai.nextWeaponSwitchAt??0) && ai.ammoInMag<=1 &&
       (ai.secondaryAmmoInMag??0)>0){
      const next=c.weaponId===ai.secondaryWeaponId?(ai.primaryWeaponId??c.weaponId):ai.secondaryWeaponId;
      const oldAmmo=ai.ammoInMag;
      ai.ammoInMag=ai.secondaryAmmoInMag??weaponById(next).stats.magSize;
      ai.secondaryAmmoInMag=oldAmmo;
      c.weaponId=next;
      ai.attachments=botActiveAttachments(ai.primaryWeaponId??next,next,
        ai.primaryAttachments??emptyBotAttachments(),ai.secondaryWeaponId,ai.secondaryAttachments);
      ai.nextWeaponSwitchAt=now+1800;ai.nextShotAt=now+450;
      ai.reloadingUntil=0;
      this.rebuildCombatantMesh(c);
    }
    // Frontier bots can scavenge a nearby full kit after exhausting both firearms.
    if(this.opts.mode==="frontier" && weaponById(c.weaponId).category==="melee" &&
       (ai.secondaryAmmoInMag??0)<=0 && !this.orbitalBotHolders.has(c.id)){
      const nearby=[...this.droppedWeaponMeshes.entries()].map(([id,mesh])=>({id,mesh,
        distance:Math.hypot(c.pos[0]-mesh.position.x,c.pos[2]-mesh.position.z)}))
        .filter(d=>d.distance<=2.25).sort((a,b)=>a.distance-b.distance)[0];
      const dropped=nearby?.mesh.userData.loadout as LoadoutWire|undefined;
      if(nearby&&dropped){
        const kit=cloneFrontierLoadout(dropped);
        const primaryId=kit.emptyPrimary?(kit.secondaryWeaponId??"pistol_side"):kit.weaponId;
        const secondaryId=kit.secondaryWeaponId??"pistol_side";
        const primaryAtt=kit.emptyPrimary?kit.secondaryAttachments:kit.attachments;
        const secondaryAtt=kit.emptyPrimary?kit.attachments:kit.secondaryAttachments;
        ai.primaryWeaponId=kit.weaponId;ai.secondaryWeaponId=kit.secondaryWeaponId;ai.frontierPresetId=kit.frontierPresetId;
        ai.primaryAttachments=primaryAtt??emptyBotAttachments();ai.secondaryAttachments=secondaryAtt??emptyBotAttachments();
        ai.ammoInMag=botMagazineCapacity(primaryId,primaryAtt??emptyBotAttachments());
        ai.secondaryAmmoInMag=kit.emptyPrimary?0:botMagazineCapacity(secondaryId,secondaryAtt??emptyBotAttachments());
        ai.attachments=botActiveAttachments(kit.weaponId,primaryId,kit.attachments??emptyBotAttachments(),kit.secondaryWeaponId,kit.secondaryAttachments);
        c.weaponId=primaryId;c.weaponSkinId=kit.emptyPrimary?(kit.secondaryWeaponSkinId??"default"):kit.weaponSkinId;
        c.weaponSkinId=c.weaponSkinId??"default";
        this.removeDroppedWeapon(nearby.id);this.rebuildCombatantMesh(c);
        ai.reloadingUntil=0;ai.burstShotsLeft=0;ai.nextShotAt=now+350;
      }
    }
    // The same pure Frontier fallback decision is used by the authoritative server.
    if(this.opts.mode==="frontier" && !ai.wonderEquippedUntil &&
       !this.orbitalBotHolders.has(c.id)){
      const fallback=resolveFrontierBotWeaponFallback({
        currentWeaponId:c.weaponId,primaryWeaponId:ai.primaryWeaponId??"rifle_ar",
        secondaryWeaponId:ai.secondaryWeaponId,meleeWeaponId:this.opts.loadout.meleeWeaponId??"knife_tactical",
        ammoInMag:ai.ammoInMag,inactiveAmmoInMag:ai.secondaryAmmoInMag,
        meleeMagazineSize:weaponById(this.opts.loadout.meleeWeaponId??"knife_tactical").stats.magSize,
        now,nextSwitchAt:ai.nextWeaponSwitchAt,
      });
      if(fallback){
        c.weaponId=fallback.weaponId;ai.ammoInMag=fallback.ammoInMag;
        ai.secondaryAmmoInMag=fallback.inactiveAmmoInMag;
        ai.attachments=fallback.activeSlot==="melee"?emptyBotAttachments():
          botActiveAttachments(ai.primaryWeaponId??fallback.weaponId,fallback.weaponId,
            ai.primaryAttachments??emptyBotAttachments(),ai.secondaryWeaponId,ai.secondaryAttachments);
        ai.nextWeaponSwitchAt=fallback.nextSwitchAt;
        ai.reloadingUntil=0;ai.burstShotsLeft=0;this.rebuildCombatantMesh(c);
      }
    }
    const flashBlinded=(this.botFlashUntil.get(c.id)??0)>now;
    if(flashBlinded){ai.targetId=null;ai.lastSighting=null;ai.lastAlert=null;}
    else this.hearBotNoise(c,now);
    const floodAge=this.map.id==="floodgate"&&this.floodgateBreachAt!==null
      ?this.environmentTime-this.floodgateBreachAt:null;
    const boss=this.survivalBossTimers.get(c.id);
    if (boss) {
      if(now>=boss.nextPhaseAt) {
        boss.phase=(boss.phase+1)%3;
        const nextWeapon=["lmg_hv","shotgun_auto","rifle_heavy"][boss.phase];
        if (c.weaponId !== nextWeapon) {
          c.weaponId=nextWeapon;
          // Offline does not receive network snapshots: rebuild the held gun
          // so each phase is visually distinguishable, just like online.
          this.rebuildCombatantMesh(c);
        }
        ai.ammoInMag=weaponById(c.weaponId).stats.magSize;
        ai.burstShotsLeft=0; ai.burstEndsAt=0;
        boss.nextPhaseAt=now+5500;
      }
      if(now>=boss.nextSkillAt) {
        boss.nextSkillAt=now+12500;
        const d=Math.hypot(this.pos.x-c.pos[0],this.pos.z-c.pos[2]);
        if(this.alive && d<11) this.takeDamage(Math.round(28*(1-d/15)),c.name,c.team,false,c.weaponId);
      }
    }
    const w = weaponById(c.weaponId);
    if(isThrowingKnife(w.id)){
      const next=tickThrowingKnives({charges:ai.ammoInMag,nextAt:ai.knifeNextAt??0},now,this.opts.mode==="gungame");
      ai.ammoInMag=next.charges;ai.knifeNextAt=next.nextAt;
    }
    const eff = computeEffectiveStats(w, botActiveAttachments(
      ai.primaryWeaponId??c.weaponId,c.weaponId,ai.primaryAttachments??ai.attachments,
      ai.secondaryWeaponId,ai.secondaryAttachments));
    // Fix any pre-existing penetration before movement, including bad legacy spawns.
    c.pos = this.clamp(this.collideBots(c.pos, c.pos[1]));
    // Taser also produces small, collision-safe involuntary footwork in offline bots.
    if(isTaserAdsBlocked(this.botTacticalAdsBlockedUntil.get(c.id)??0,now)){
      const twitch=taserMovementJitter(now);
      const offset:Vec3=[c.pos[0]+twitch.x*.06,c.pos[1],c.pos[2]+twitch.z*.06];
      c.pos=this.clamp(this.collideBots(offset,c.pos[1]));
    }
    const rival=flashBlinded?null:this.nearestEnemy(c);
    const hostiles=[...this.bulletSpitters.entries()].filter(([,t])=>t.offline &&
      t.ownerId!==c.id && turretCanAttack(this.opts.mode,c.team,this.opts.team as string,false) &&
      Math.hypot(c.pos[0]-t.pos[0],c.pos[2]-t.pos[2])<25 &&
      this.hasLineOfSight([c.pos[0],c.pos[1]+1.45,c.pos[2]],[t.pos[0],t.pos[1]+TURRET_MUZZLE_HEIGHT,t.pos[2]]))
      .sort((a,b)=>Math.hypot(a[1].pos[0]-c.pos[0],a[1].pos[2]-c.pos[2])-
        Math.hypot(b[1].pos[0]-c.pos[0],b[1].pos[2]-c.pos[2]));
    if(!flashBlinded && hostiles.length && (!rival || Math.hypot(rival.pos[0]-c.pos[0],rival.pos[2]-c.pos[2])>17) &&
      now>=ai.nextShotAt && now>ai.reloadingUntil && ai.ammoInMag>0){
      const [id,t]=hostiles[0],origin:Vec3=[c.pos[0],c.pos[1]+1.45,c.pos[2]];
      const diff:Vec3=[t.pos[0]-origin[0],t.pos[1]+TURRET_MUZZLE_HEIGHT-origin[1],t.pos[2]-origin[2]];
      const len=Math.hypot(...diff)||1;
      t.hp-=Math.max(5,eff.damage*.55);ai.ammoInMag--;ai.lastFiredAt=now;
      ai.nextShotAt=now+weaponFireIntervalMs(eff.fireRate,.5);
      this.spawnTracer(origin,[diff[0]/len,diff[1]/len,diff[2]/len],"default",eff.coverPenetration??0,eff.range,undefined,c.weaponId);
      if(t.hp<=0)this.removeBulletSpitter(id);
    }
    const scout=[...this.harbingerDrones.values()].find(d=>d.offline&&d.ownerId!==c.id&&
      (isFreeForAllMode(this.opts.mode)||d.ownerTeam!==c.team)&&
      Math.hypot(c.pos[0]-d.pos[0],c.pos[2]-d.pos[2])<22&&
      this.hasLineOfSight([c.pos[0],c.pos[1]+1.45,c.pos[2]],d.pos));
    if(!flashBlinded&&scout&&(!rival||Math.hypot(rival.pos[0]-c.pos[0],rival.pos[2]-c.pos[2])>17)&&
      now>=ai.nextShotAt&&now>ai.reloadingUntil&&ai.ammoInMag>0){
      const origin:Vec3=[c.pos[0],c.pos[1]+1.45,c.pos[2]];
      const dir=this.normalize([scout.pos[0]-origin[0],scout.pos[1]-origin[1],scout.pos[2]-origin[2]]);
      scout.hp-=Math.max(5,eff.damage*.55);ai.ammoInMag--;ai.lastFiredAt=now;
      ai.nextShotAt=now+weaponFireIntervalMs(eff.fireRate,.5);this.spawnTracer(origin,dir,"default",eff.coverPenetration??0,eff.range,undefined,c.weaponId);
      if(scout.hp<=0)for(const [id,d] of this.harbingerDrones)if(d===scout)this.removeHarbinger(id);
    }
    if (now > ai.nextDecisionAt) {
      ai.nextDecisionAt = now + botDecisionDelay(ai.difficulty, Math.random());
      const enemy = flashBlinded?null:this.nearestEnemy(c);
      if(enemy)ai.lastSighting=botRememberSighting(enemy.id,enemy.pos,now);
      const remembered=ai.lastSighting;
      const rememberedEnemy=remembered
        ? remembered.targetId===this.selfId
          ? {alive:this.alive,team:this.opts.team}
          : this.combatants.get(remembered.targetId)
        : null;
      const alert=ai.lastAlert;
      const alertSource=alert?.sourceId===this.selfId
        ? {alive:this.alive,team:this.opts.team}
        : alert?this.combatants.get(alert.sourceId):null;
      const audioInvestigation=!enemy?botAlertInvestigation(alert,c.pos,now,ai.difficulty,
        ai.archetype,!!alertSource?.alive &&
        (isFreeForAllMode(this.opts.mode)||alertSource.team!==c.team)):null;
      if(alert&&!audioInvestigation&&!enemy)ai.lastAlert=null;
      if(enemy)ai.lastAlert=null;
      const investigation=!enemy ? botInvestigation(remembered,c.pos,now,
        ai.difficulty,ai.archetype,!!rememberedEnemy?.alive &&
        (isFreeForAllMode(this.opts.mode)||rememberedEnemy.team!==c.team),
        c.id) : null;
      if(remembered&&!investigation&&!enemy)ai.lastSighting=null;
      // Collect/deny nearby Kill Confirmed tags when immediate combat doesn't
      // demand attention. Bots actively pursue tags even if enemies are visible.
      const nearestTag = this.opts.mode === "killconfirmed"
        ? [...this.kcTags.values()].map(item => item.tag)
            .filter(tag => tag.expiresAt > Date.now())
            .sort((a, b) => Math.hypot(a.pos[0] - c.pos[0], a.pos[2] - c.pos[2]) -
              Math.hypot(b.pos[0] - c.pos[0], b.pos[2] - c.pos[2]))[0]
        : undefined;
      const tagDistance = nearestTag ? Math.hypot(nearestTag.pos[0] - c.pos[0], nearestTag.pos[2] - c.pos[2]) : Infinity;
      const threatDistance = enemy ? Math.hypot(enemy.pos[0] - c.pos[0], enemy.pos[2] - c.pos[2]) : Infinity;
      const pursueTag = !!nearestTag && tagDistance < 20 && threatDistance > 12;
      const roster=[...this.combatants.values()].filter(b=>!!b.ai).map(b=>({
        id:b.id,team:b.team,pos:b.pos,alive:b.alive,
        carryingFlag:this.ctfFlags.red.carrierId===b.id||this.ctfFlags.blue.carrierId===b.id,
        hasReward:this.orbitalBotHolders.has(b.id),
      }));
      const orbitalObjective=orbitalBotShouldContest(this.map,this.orbitalCharge,
        roster.find(b=>b.id===c.id)!,roster,threatDistance)
        ?orbitalBotDeckGoal(c.pos,c.team,this.map):null;
      const ctfIntent = !orbitalObjective && this.opts.mode === "ctf" && (c.team === "red" || c.team === "blue") && !ctfEngageThreat(threatDistance,c.weaponId,this.ctfOvertime)
        ? ctfBotIntent(this.ctfFlags,c.team,c.id,c.pos,c.weaponId,
            [...this.combatants.values()].filter(p=>p.isBot&&p.team===c.team).map(p=>p.id),
            Object.fromEntries([...this.combatants.values()].filter(p=>p.alive).map(p=>[p.id,p.pos]).concat(
              this.alive?[[this.selfId,[this.pos.x,this.pos.y,this.pos.z] as Vec3]]:[])),this.map,Date.now(),this.ctfOvertime)
        : null;
      const ctfObjective = ctfIntent ? ctfStairWaypoint(ctfIntent.goal,c.pos,this.map) : null;
      ai.ctfGuarding=!!ctfIntent && ctfIntent.role.startsWith("defend");
      const ctfCritical=ctfIntent?.role==="recover"||ctfIntent?.role==="escort";
      const base=c.team==="red"||c.team==="blue"?ctfBase(c.team,this.map.id):null;
      // Prefer the freshest audible threat near the flag, but retain objective priority.
    const stimulus=audioInvestigation &&
      (!investigation || (ai.lastAlert?.at??0) >= (remembered?.seenAt??0))
      ? audioInvestigation : investigation;
    const nearBase=!!stimulus&&!!base&&Math.hypot(
      stimulus.lookAt[0]-base[0],stimulus.lookAt[2]-base[2])<34;
      const investigate=stimulus&&!pursueTag&&!orbitalObjective&&!ctfCritical &&
        (!ctfIntent||!ctfIntent.role.startsWith("defend")||nearBase) ? stimulus : null;
      ai.investigationLookAt=investigate?[...investigate.lookAt] as Vec3:null;
      // Ground-level bots otherwise acquire distant opponents through map
      // walls on every decision tick and never enter patrol mode. Let designated
      // climbers first approach their real stair entry when combat is not
      // immediate; close or clearly visible threats still take precedence.
      const safeToClimb=ai.wantsHighGround&&!pursueTag&&!ctfObjective&&
        threatDistance>27;
      if(safeToClimb&&!ai.highGroundPatrol&&now>=(ai.highGroundCooldownUntil??0)){
        ai.highGroundPatrol=chooseCityHighGroundGoal(c.pos,this.highGroundGoals(),Math.random);
        if(ai.highGroundPatrol){
          ai.highGroundExpiresAt=now+24000;
          ai.routeWaypoint=null;ai.nextRouteAt=0;
        }
      }
      const climbing=safeToClimb&&!!ai.highGroundPatrol&&c.pos[1]<ai.highGroundPatrol.roof[1]-.65;
      const prevTarget = ai.targetId;
      ai.targetId = pursueTag || orbitalObjective || investigate || ctfObjective || climbing ? null : (enemy ? enemy.id : null);
      if (pursueTag && nearestTag) ai.wanderTarget = [...nearestTag.pos] as Vec3;
      else if (orbitalObjective) ai.wanderTarget = [...orbitalObjective] as Vec3;
      else if (investigate) ai.wanderTarget = [...investigate.goal] as Vec3;
      else if (ctfObjective) ai.wanderTarget = [...ctfObjective] as Vec3;
      // Record when a NEW target is acquired so we can enforce a human-like reaction delay.
      if (ai.targetId && ai.targetId !== prevTarget) {
        ai.acquiredTargetAt = now;
      }
      if (!ai.targetId) {
        if(orbitalObjective||investigate||ctfObjective||(pursueTag&&nearestTag)){
          ai.highGroundPatrol=null;
          ai.wanderTarget=[...(orbitalObjective??investigate?.goal??ctfObjective??nearestTag!.pos)] as Vec3;
        }else{
          if(ai.highGroundPatrol){
            const reached=c.pos[1]>=ai.highGroundPatrol.roof[1]-.8;
            if(now>(ai.highGroundExpiresAt??0)||reached){
              // A perch that timed out unreached gets a long cool-off: retrying
              // the same favourite spot every decision tick is what camped bots
              // on a single structure (e.g. the Forest Warfare canopy) instead
              // of letting them explore the rest of the map.
              if(!reached)ai.highGroundCooldownUntil=now+14000;
              ai.highGroundPatrol=null;
            }
          }
          if(!ai.highGroundPatrol && ai.wantsHighGround &&
            now>=(ai.highGroundCooldownUntil??0) &&
            Math.random()<(this.map.biome==="city"||this.map.biome==="city_day"?.92:.78)){
            const goal=chooseCityHighGroundGoal(c.pos,this.highGroundGoals(),Math.random);
            if(goal){
              ai.highGroundPatrol=goal;ai.highGroundExpiresAt=now+20000;
              ai.routeWaypoint=null;ai.nextRouteAt=0;
            }
          }
          if(ai.highGroundPatrol)ai.wanderTarget=[...ai.highGroundPatrol.roof] as Vec3;
          else if(botPatrolDistance(c.pos,ai.wanderTarget)<2.5)
            ai.wanderTarget=chooseBotPatrolPoint(c.team,this.opts.mode,c.pos,
              this.map.spawns.red,this.map.spawns.blue,this.map.spawns.ffa,Math.random,this.map.id,
              this.highGroundGoals().map(g=>g.entry));
        }
      }
      // During escort missions, nearby bots divert from distant players to attack the convoy.
      // They still engage threats at close range, but otherwise path toward the vulnerable cart.
      const escortGoal=this.operation&&operationById(this.operation.missionId)?.objectives[this.operation.stage];
      const escort=this.operation&&this.operation.status==='active'&&
        (escortGoal?.kind==='escort'||(escortGoal?.kind==='survive'&&escortGoal.targetHp!==undefined))
        ?this.operation.escortPos:undefined;
      if(escort&&this.operation&&(this.operation.escortHp??0)>0&&threatDistance>14){
        ai.targetId=null;ai.wanderTarget=[...escort] as Vec3;ai.highGroundPatrol=null;ai.investigationLookAt=null;
      }
      if (Math.random() < 0.4) ai.strafeDir = -ai.strafeDir;
    }
    const target = ai.targetId ? (ai.targetId==="__operation_escort__"?this.operationEscortTarget():this.combatants.get(ai.targetId)) : null;
    const targetIsSelf = ai.targetId === this.selfId;
    const selfCombatant: Combatant = {
      id: this.selfId, name: this.opts.playerName, team: this.opts.team as string, isBot: false, isSelf: true,
      pos: [this.pos.x, this.pos.y, this.pos.z], yaw: this.yaw, pitch: this.pitch, health: this.health,
      alive: this.alive, weaponId: this.weaponId, weaponSkinId: this.opts.loadout.weaponSkinId,
      playerSkinId: this.opts.loadout.playerSkinId, kills: this.kills, deaths: this.deaths, score: this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.kills,
    };
    const candidate = targetIsSelf ? selfCombatant : target;
    const candidateDist=candidate?Math.hypot(candidate.pos[0]-c.pos[0],candidate.pos[2]-c.pos[2]):Infinity;
    const tgt=!flashBlinded && candidate?.alive &&
      candidateDist<=Math.min(botDetectionRange(ai.difficulty,w.category)*timeOfDayBotVisionMultiplier(this.timeOfDay),
        this.map.id==="whiteout_depot"?whiteoutVisibility(this.environmentTime,c.pos):Infinity) &&
      this.hasLineOfSight([c.pos[0],c.pos[1]+PLAYER_HEIGHT/2,c.pos[2]],
        [candidate.pos[0],candidate.pos[1]+PLAYER_HEIGHT/2,candidate.pos[2]],candidate.id==="__operation_escort__")
      ? candidate : null;
    if(tgt)ai.lastSighting=botRememberSighting(tgt.id,tgt.pos,now);
    else if(ai.targetId){ai.targetId=null;ai.nextDecisionAt=0;}
    if(tgt && !boss && this.opts.mode!=="gungame")this.tryOfflineBotTacticalUse(c,tgt,now);
    // Bots receive each shell only after its insert time. They can return fire
    // after the first completed shell if threatened.
    if (w.stats.reloadStyle === "incremental" &&
        ai.reloadingUntil > 0 && now >= ai.reloadingUntil && ai.ammoInMag < eff.magSize) {
      ai.ammoInMag++;
      const stepMs = incrementalReloadStepMs(w.stats.reloadPerRound, eff.reloadTime,
        eff.magSize, w.stats.reloadTime);
      ai.reloadingUntil = ai.ammoInMag >= eff.magSize || ai.targetId ? 0 : now + stepMs;
    }
    if (tgt && tgt.alive) {
      const dx = tgt.pos[0] - c.pos[0], dz = tgt.pos[2] - c.pos[2], dy = (tgt.pos[1] + 1.5) - (c.pos[1] + 1.5);
      const dist = Math.hypot(dx, dz);
      // ---- Aim tracking: turn toward target, but with skill-scaled lag + drift ----
      // Lower-skill bots turn more slowly and overshoot more. Higher-skill bots snap closer.
      const turnLerp = botTurnLerp(ai.difficulty, ai.skill);
      const desiredYaw = Math.atan2(dx, dz);
      // Aim error: a slow-varying random offset (every ~500ms pick a new offset).
      // Magnitude scales inversely with skill — bad bots wobble more.
      if (now > ai.nextAimErrorAt) {
        ai.nextAimErrorAt = now + 350 + Math.random() * 400;
        const errMag = ((1 - ai.skill) * 0.18 + 0.02) * botAimDriftMultiplier(ai.difficulty);
        ai.aimErrorYaw = (Math.random() - 0.5) * errMag * 2;
        ai.aimErrorPitch = (Math.random() - 0.5) * errMag * 2;
      }
      c.yaw = this.lerpAngle(c.yaw, desiredYaw + ai.aimErrorYaw, turnLerp);
      c.pitch = this.lerpAngle(c.pitch, Math.atan2(dy, Math.hypot(dx, dz)) + ai.aimErrorPitch, turnLerp);

      // Spray drift accumulates while firing (simulating uncompensated recoil) and
      // decays when the bot isn't firing. Applied as an offset to the shot direction.
      const sinceFired = now - ai.lastFiredAt;
      if (sinceFired > 200) {
        // Recovering — drift decays toward 0
        ai.sprayDriftYaw *= 0.92;
        ai.sprayDriftPitch *= 0.92;
      }

      const clearShot = this.hasLineOfSight(
        [c.pos[0], c.pos[1] + 1.45, c.pos[2]],
        [tgt.pos[0], tgt.pos[1] + 1.45, tgt.pos[2]],
      );
      const reactionReady = now - ai.acquiredTargetAt >= botReactionDelay(ai.difficulty);
      const aimSettled = now - ai.acquiredTargetAt >=
        botReactionDelay(ai.difficulty) + eff.adsTime * 750;
      const stance = botCombatDecision(w.category, dist, clearShot,
        reactionReady, aimSettled, ai.ammoInMag > 0, now < ai.reloadingUntil,ai.difficulty,ai.archetype);
      ai.sprinting = stance.sprinting;
      ai.aiming = stance.aiming && !isTaserAdsBlocked(this.botTacticalAdsBlockedUntil.get(c.id)??0,now);
      if(now>=(ai.nextCombatJumpAt??0)&&botWantsCombatJump(ai.difficulty,w.category,dist,clearShot,
        ai.envJumpVelocityY===undefined&&botHasJumpClearance(this.coverNear(c.pos[0],c.pos[2],2.5),c.pos),now,ai.nextCombatJumpAt??0,Math.random(),
        {underFire:(ai.lastHurtAt??-Infinity)>now-1000,pushing:!!ai.sprinting,state:ai})){
        ai.envJumpVelocityY=MOVEMENT.jumpVelocity;ai.envLaunchX=0;ai.envLaunchZ=0;ai.nextCombatJumpAt=now+botTactics(ai.difficulty).jumpCooldown;
      }
      const botCarryingFlag=this.opts.mode==="ctf"&&(this.ctfFlags.red.carrierId===c.id||this.ctfFlags.blue.carrierId===c.id);
      const speed = resolveBotPursuitSpeed({
        moveSpeed:ai.moveSpeed,carryingFlag:botCarryingFlag,flagSpeedMultiplier:CTF_SPEED_MULTIPLIER,
        sprinting:ai.sprinting,perkSpeedMultiplier:botMovementPerkMultiplier(perk,ai.sprinting),
        perkBaseSpeedMultiplier:botMovementPerkMultiplier(perk),
        weaponMoveSpeedMultiplier:ctfCarrierWeaponSpeed(eff.moveSpeed,botCarryingFlag),
        orbitalMultiplier:orbitalReaperEquipped(this.map,c.weaponId)&&!botCarryingFlag?ORBITAL_REAPER_SPEED_MULTIPLIER:1,
        environmentMultiplier:sludgeMovementFactor(c.pos,c.team,Date.now(),[...this.wonderFields.values()],isFreeForAllMode(this.opts.mode)) * floodgateWaterEffect(c.pos[0],c.pos[1],c.pos[2],floodAge,this.map.cover).speedMultiplier * ((this.botCryoSlowUntil.get(c.id)??0)>now?CRYO_SLOW_FACTOR:1),
      });
      const ideal=w.category==="melee" ? Math.max(.7,w.stats.range-.15) : stance.idealDistance;
      const chaseThreshold=w.category==="melee" ? ideal : ideal+3;
      // Determine the desired movement vector for this frame.
      let mvx = 0, mvz = 0;
      if (dist > chaseThreshold) { mvx = Math.sin(c.yaw) * speed * dt; mvz = Math.cos(c.yaw) * speed * dt; }
      else if (dist < ideal - 3) { mvx = -Math.sin(c.yaw) * speed * dt; mvz = -Math.cos(c.yaw) * speed * dt; }
      else { mvx = Math.cos(c.yaw) * ai.strafeDir * speed * dt * stance.strafe; mvz = -Math.sin(c.yaw) * ai.strafeDir * speed * dt * stance.strafe; }
      const coordinated=squadIntent({self:c,allies:[...this.combatants.values()],mode:this.opts.mode,now,target:tgt.pos,critical:this.opts.mode==="ctf"&&(!!this.ctfFlags.red.carrierId||!!this.ctfFlags.blue.carrierId||ai.ctfGuarding)});
      if(coordinated){const dx=coordinated.goal[0]-c.pos[0],dz=coordinated.goal[2]-c.pos[2],length=Math.hypot(dx,dz);if(length>2){mvx=dx/length*speed*dt;mvz=dz/length*speed*dt;}}
      // Obstacle-aware chase navigation around the dense Bunker centre.
      if((dist > chaseThreshold || Math.abs(tgt.pos[1] - c.pos[1]) > 1.3) &&
          (Math.abs(tgt.pos[1] - c.pos[1]) > 1.3 || this.opts.mapId==="bunker" ||
          this.botMoveBlocked(c.pos,[c.pos[0]+mvx*6,c.pos[1],c.pos[2]+mvz*6],c.pos[1]) ||
          floodgateRouteNeedsDetour(c.pos,tgt.pos,floodAge,this.map.cover))) {
      if(now>=(ai.nextRouteAt??0)&&this.botRouteBudget.take()){
        ai.routeWaypoint=botKeepClimbRoute(botNextWaypoint(c.pos,botMapRouteGoal(this.map.id,c.pos,coordinated?.goal??tgt.pos),this.map.cover,this.map.size,3,floodgatePathHazards(this.map,this.floodgateBreachAt!==null),
            this.map.regions,this.coverIndex()??undefined,this.isCityMap()?280:1000,floodAge) ??
            botHighGroundWaypoint(c.pos,tgt.pos,this.map.cover),
            ai.routeWaypoint,ai.climbingLadder,c.pos[1]);
        ai.nextRouteAt=now+850+botRouteJitter(c.id);
      }
        const waypoint=ai.routeWaypoint;
        if(waypoint){const wx=waypoint[0]-c.pos[0],wz=waypoint[2]-c.pos[2],len=Math.hypot(wx,wz);
          if(len>.25){mvx=wx/len*speed*dt;mvz=wz/len*speed*dt;}else ai.nextRouteAt=0;
        }
      }
      // Stuck detection only cares about bots that *meant* to move: recording
      // the movement intent here keeps deliberate hold-position postures
      // (e.g. a low-skill bot trading shots at ideal range) out of recovery.
      // Riding a ladder: horizontal intent is ignored (see the wander branch).
      if(botRidingLadder(ai.climbingLadder,ai.routeWaypoint,c.pos[1])){mvx=0;mvz=0;}
      ai.moveIntent = Math.hypot(mvx, mvz) > 1e-4;
      // Substep the movement so bots can't tunnel through thin walls at high
      // speed. Each substep is at most 0.15 units (Task 16-a — tightened from
      // 0.20 so the upcoming thin cover boxes in Task 16-b with half-extent
      // 0.3-0.4 have more headroom). After each substep, run the pre-movement
      // probe — if the next substep would enter a wall, try sliding along it
      // (zero out the blocked axis), then a 45° diagonal nudge, before giving
      // up on the remaining substeps.
      const moveLen = Math.hypot(mvx, mvz);
      const SUBSTEP = 0.15;
      const steps = Math.max(1, Math.ceil(moveLen / SUBSTEP));
      const sx = mvx / steps, sz = mvz / steps;
      for (let s = 0; s < steps; s++) {
        const from: Vec3 = [c.pos[0], c.pos[1], c.pos[2]];
        const nextX = c.pos[0] + sx, nextZ = c.pos[2] + sz;
        const to: Vec3 = [nextX, c.pos[1], nextZ];
        if (!this.botMoveBlocked(from, to, c.pos[1])) {
          c.pos[0] = nextX; c.pos[2] = nextZ;
        } else {
          // Try sliding along X only (zero Z).
          const toX: Vec3 = [nextX, c.pos[1], c.pos[2]];
          if (!this.botMoveBlocked(from, toX, c.pos[1])) { c.pos[0] = nextX; continue; }
          // Try sliding along Z only (zero X).
          const toZ: Vec3 = [c.pos[0], c.pos[1], nextZ];
          if (!this.botMoveBlocked(from, toZ, c.pos[1])) { c.pos[2] = nextZ; continue; }
          // Task 16-a: 45° diagonal nudge — slide diagonally along the wall.
          // Rotates the intended direction (sx, sz) by 45° (CW) and tries that.
          // Helps bots slide around concave corners instead of jamming. The
          // magnitude is preserved at ~0.707 of the original substep.
          const diagX = (sx + sz) * 0.5;
          const diagZ = (sz - sx) * 0.5;
          const toDiag: Vec3 = [c.pos[0] + diagX, c.pos[1], c.pos[2] + diagZ];
          if (!this.botMoveBlocked(from, toDiag, c.pos[1])) { c.pos[0] = toDiag[0]; c.pos[2] = toDiag[2]; continue; }
          // Fully blocked — stop this frame's movement.
          break;
        }
      }
      // Final iterative push-out (handles any residual overlap from edge cases).
      c.pos = this.collideBots(c.pos, c.pos[1]);
      // Task 16-a: soft bot-vs-bot (and bot-vs-player) separation. Push the bot
      // away from any other combatant that's too close on XZ. Runs AFTER the
      // cover push-out and BEFORE the ground snap so the snap uses the
      // separated XZ position.
      this.separateBots(c, c.pos[1]);
        c.pos=this.collideBots(c.pos,c.pos[1]);
      // ---- Reaction delay: skill-scaled ----
      // Easy bots take 500-900ms; veteran bots take 120-250ms. Gives the player a window.
      const REACTION_MS = botReactionDelay(ai.difficulty);
      const reacted = now - ai.acquiredTargetAt >= REACTION_MS;

      // ---- Burst fire for auto weapons ----
      // Auto weapons fire 3-6 round bursts with a 200-500ms pause between bursts.
      // Semi-auto weapons tap at their natural cadence (no burst logic).
      const isAuto = w.stats.auto;
      // If we're between bursts, wait until burstEndsAt before firing again.
      const burstPaused = isAuto && now < ai.burstEndsAt;
      // Start a new burst if the previous one is exhausted
      if (isAuto && ai.burstShotsLeft <= 0 && now >= ai.burstEndsAt && reacted) {
        // Skill-scaled burst length: better bots fire longer, more controlled bursts.
        ai.burstShotsLeft = Math.max(2, Math.round(3 + ai.skill * 4 + (Math.random() - 0.5) * 2 + botPersonality(ai.archetype).extraBurstShots));
      }
      // Distance-scaled extra spread: bots are less accurate at long range.
      const distSpread = dist > 25 ? (dist - 25) * 0.0015 : 0;

      // ---- Intentional miss chance ----
      // Even with a clear shot, low-skill bots fluff some bullets. The miss is implemented
      // as extra spread on the shot (the bullet goes somewhere, just not on target).
      // Easy = 35% miss, normal = 22%, hard = 12%, veteran = 5%.
      const missChance = (1 - ai.skill) * 0.45 + 0.03;
      const missThisShot = Math.random() < missChance;
      const missSpread = missThisShot ? eff.spread * 8 + 0.04 : 0;
      const botTaserSpread=isTaserAdsBlocked(this.botTacticalAdsBlockedUntil.get(c.id)??0,now)?
        TASER_HIPFIRE_SPREAD_MULTIPLIER:1;
      const mechanicalSpread = botShotSpread(eff, !!ai.aiming, w.category)*botTaserSpread*((this.botSuppressionUntil.get(c.id)??0)>now?1.35:1);
      const botShotgun = w.category === "shotgun" && !w.wonder && (eff.pellets ?? 1) > 1;
      const baseAimJitter = botShotgun ? 0 : mechanicalSpread * 2;

      if(clearShot&&reacted&&!ai.sprinting&&now>ai.nextShotAt&&now>ai.reloadingUntil)
        this.tryOfflineBotWonder(c,tgt,now);

      const meleeInRange=w.category==="melee"&&dist<=w.stats.range+0.35;


      if(meleeInRange)ai.sprinting=false;


      if (!ai.sprinting && (clearShot||meleeInRange) && reacted && now > ai.nextShotAt && ai.ammoInMag > 0 && now > ai.reloadingUntil && !burstPaused && (w.id!==ORBITAL_REAPER_ID||dist<=ORBITAL_PULSE_RADIUS)) {
        const origin: Vec3 = [c.pos[0], c.pos[1] + 1.5, c.pos[2]];
        // Final aim = bot yaw/pitch + weapon spread + spray drift + distance spread + (miss boost)
        const aimYaw = c.yaw + ai.sprayDriftYaw + (Math.random() - 0.5) * (baseAimJitter + distSpread + missSpread);
        const aimPitch = c.pitch + ai.sprayDriftPitch + (Math.random() - 0.5) * (baseAimJitter + distSpread + missSpread);
        const dir = this.dirFromYawPitch(aimYaw, aimPitch);
        if(isThrowingKnife(w.id)){
          const spent=spendThrowingKnife({charges:ai.ammoInMag,nextAt:ai.knifeNextAt??0},now,this.opts.mode==="gungame");
          if(spent){
            ai.ammoInMag=spent.charges;ai.knifeNextAt=spent.nextAt;
            this.spawnThrowingKnifeProjectile(origin,dir);
            this.botFireRay(c,origin,dir,eff,w.stats.headshotMult);
          }
        }else if(w.category==="melee"){
          if(w.id===ORBITAL_REAPER_ID)this.offlineOrbitalBotSwing(c);
          else this.offlineBotMeleeSwing(c,w.id);
        }else if(w.explosive){
          this.spawnRocketProjectile(origin,dir,c.weaponSkinId,eff.damage,true,w.id,c);
        }else{
          const pellets = eff.pellets ?? 1;
          for (let i = 0; i < pellets; i++) {
            const pdir = botShotgun
              ? shotgunPelletDirection(dir, {...eff,spread:eff.spread*botTaserSpread}, !!ai.aiming, undefined, i)
              : pellets > 1 ? this.normalize(this.add(dir, this.randSpread(mechanicalSpread))) : dir;
            this.botFireRay(c, origin, pdir, eff, w.stats.headshotMult);
          }
        }
        if(w.category!=="melee"&&!w.explosive)this.spawnTracer(origin,dir,c.weaponSkinId,eff.coverPenetration??0,eff.range,undefined,c.weaponId);
        c.lastFireRecoil = now;
        ai.lastFiredAt = now;
        if(w.category!=="melee")ai.ammoInMag--;
        c.spawnProtectedUntil = 0; // attacking cancels bot spawn protection
        if (c.shieldMesh) c.shieldMesh.visible = false;
        if(w.category!=="melee"){
          this.recordRadarShot(c.id, c.pos, c.team, ai.attachments.barrel === "barrel_suppressor");
          this.publishBotNoise({sourceId:c.id,pos:c.pos,at:now,kind:"gunshot",
            suppressed:ai.attachments.barrel==="barrel_suppressor"});
        }
        // Enemy fire sound: distance-attenuated + muffled if suppressed.
        // Bots in offline mode have null barrel attachments (no suppressors),
        // but the check is wired correctly so a future loadout pass would Just Work.
        if(w.category!=="melee")this.playEnemyFireSound(c.pos, c.weaponId, ai.attachments.barrel === "barrel_suppressor");
        // Accumulate spray drift from this shot (recovers when not firing).
        const driftKick = eff.recoil * recoilMultiplier(perk) * 0.0042 * (1 - ai.skill * 0.5);
        ai.sprayDriftPitch += driftKick;  // climb up
        ai.sprayDriftYaw += (Math.random() - 0.5) * driftKick * 0.8;  // horizontal wander
        // Clamp drift so it doesn't spiral to infinity
        ai.sprayDriftYaw = Math.max(-0.18, Math.min(0.18, ai.sprayDriftYaw));
        ai.sprayDriftPitch = Math.max(0, Math.min(0.18, ai.sprayDriftPitch));
        // Compute next-shot timing.
        if (isAuto) {
          // Burst cadence: shots within a burst are at the weapon's fire rate (slightly
          // slower for low-skill bots). When the burst is exhausted, set a longer pause.
          ai.burstShotsLeft -= 1;
          if (ai.burstShotsLeft <= 0) {
            // End of burst — pause 200-500ms (less for higher skill)
            const pauseMs = 200 + (1 - ai.skill) * 350 + Math.random() * 200;
            ai.burstEndsAt = now + pauseMs;
            ai.nextShotAt = now + pauseMs;
          } else {
            ai.nextShotAt = now + weaponFireIntervalMs(eff.fireRate) * (1.0 + (1 - ai.skill) * 0.4) + Math.random() * 30;
          }
        } else {
          // Semi-auto: tap cadence, slower than full auto fire rate (human can't spam).
          ai.nextShotAt = now + weaponFireIntervalMs(eff.fireRate) * (1.4 + (1 - ai.skill) * 0.6) + Math.random() * 200;
        }
      }
      // ---- Reload decisions ----
      // Bots reload when empty (always) OR when below 30% mag AND no enemy is currently
      // visible/close (smart reload). Higher-skill bots are smarter about this.
      const enemyVisible = dist < 35;
      const wantSmartReload = shouldBotSmartReload(ai.ammoInMag, eff.magSize, enemyVisible,
        ai.skill, canStartWeaponReload(w.stats, ai.ammoInMag), Math.random());
      if (this.opts.mode!=="frontier" && !isThrowingKnife(w.id) && (!ai.sprinting || perk==="field_loader") && (ai.ammoInMag <= 0 || wantSmartReload) && now > ai.reloadingUntil) {
        const durationMs = botReloadDurationMs({
          reloadStyle: w.stats.reloadStyle, reloadPerRound: w.stats.reloadPerRound,
          effectiveReloadTime: eff.reloadTime, magazineSize: eff.magSize,
          weaponReloadTime: w.stats.reloadTime, frontier: false,
          perkMultiplier: reloadDurationMultiplier(perk),
        });
        ai.reloadingUntil = now + durationMs;
        if (w.stats.reloadStyle !== "incremental") ai.ammoInMag = eff.magSize;
        ai.burstShotsLeft = 0;
        ai.burstEndsAt = now + durationMs;
      }
    } else {
      const orderGoal=squadIntent({self:c,allies:[...this.combatants.values(),{id:this.selfId,team:this.opts.team,pos:[this.pos.x,this.pos.y,this.pos.z] as Vec3,alive:this.alive,health:this.health}],mode:this.opts.mode,now,critical:this.opts.mode==="ctf"&&(!!this.ctfFlags.red.carrierId||!!this.ctfFlags.blue.carrierId||ai.ctfGuarding)});
      if(orderGoal){ai.wanderTarget=[...orderGoal.goal];ai.highGroundPatrol=null;}
      const patrolGoal=ai.highGroundPatrol;
      const scavengerDrop=this.opts.mode==="frontier"&&weaponById(c.weaponId).category==="melee"&&(ai.secondaryAmmoInMag??0)<=0
        ?[...this.droppedWeaponMeshes.entries()].map(([id,mesh])=>({id,mesh,distance:Math.hypot(c.pos[0]-mesh.position.x,c.pos[2]-mesh.position.z)}))
          .filter(item=>item.distance<=35).sort((x,y)=>x.distance-y.distance)[0]
        :undefined;
      const scavengerPoint=scavengerDrop?[scavengerDrop.mesh.position.x,scavengerDrop.mesh.position.y,scavengerDrop.mesh.position.z] as Vec3:undefined;
      const patrolPoint=scavengerPoint??(patrolGoal?cityHighGroundStep(c.pos,patrolGoal,
        this.coverNear(c.pos[0],c.pos[2],35)):ai.wanderTarget);
      const navPoint=botMapRouteGoal(this.map.id,c.pos,patrolPoint);
      const dx=navPoint[0]-c.pos[0],dz=navPoint[2]-c.pos[2];
      const d=Math.hypot(dx,dz);
      const floorMismatch=Math.abs(navPoint[1]-c.pos[1])>1.15;
      ai.aiming=ai.archetype==="marksman" && d<=2.5 &&
        !isTaserAdsBlocked(this.botTacticalAdsBlockedUntil.get(c.id)??0,now);
      // Sudden death calls for direct objective pressure, not leisurely patrols.
      ai.sprinting = (this.opts.mode==="ctf" && this.ctfOvertime && d>6) ||
        botPatrolSprint(d,ai.difficulty,ai.archetype);
      ai.moveIntent=false;
      if(d<=1.5&&!floorMismatch){
        if(ai.investigationLookAt){
          const last=ai.investigationLookAt;
          const dx=last[0]-c.pos[0],dz=last[2]-c.pos[2];
          const angle=Math.hypot(dx,dz)>0.4?Math.atan2(dx,dz):c.yaw;
          c.yaw=this.lerpAngle(c.yaw,angle+Math.sin(now/850+c.id.length)*.38,.15);
        }else if(ai.ctfGuarding&&(c.team==="red"||c.team==="blue")){
          c.yaw=this.lerpAngle(c.yaw,ctfDefenderScanYaw(c.team,c.pos,c.id,this.map.id),.12);
        }else if(ai.archetype==="marksman"){
          if(ai.idleLookYaw===undefined)ai.idleLookYaw=c.yaw;
          c.yaw=this.lerpAngle(c.yaw,ai.idleLookYaw+Math.sin(now/2300+c.id.length)*.5,.1);
        }
      }else ai.idleLookYaw=undefined;
      if(d>(patrolGoal?.38:1.5)||floorMismatch){
        // Task 16-a: wall-ahead lookahead. Probe 2 units forward in the
        // movement direction. If blocked, rotate the movement direction by
        // ±35° (sign from ai.strafeDir) so the bot angles around the obstacle
        // instead of headbutting it. The yaw is set to the rotated direction
        // so the bot faces where it's going.
        // Sub-unit deltas are numerical noise when the bot stands X/Z-aligned
        // with a goal it cannot reach vertically (under a canopy deck, for
        // example). Treating them as a direction fed atan2() noise into the
        // heading and made bots spin in place; hold the current facing and
        // let stuck detection re-route instead.
        let fx = d>.6?dx/d:0, fz = d>.6?dz/d:0;
        const patrolBlocked = fx*fx+fz*fz>0.0025 &&
          this.botMoveBlocked(c.pos, [c.pos[0]+fx*4,c.pos[1],c.pos[2]+fz*4],c.pos[1]);
        if((patrolBlocked || (patrolGoal&&d>5) ||
            floorMismatch || this.opts.mapId==="bunker" ||
            floodgateRouteNeedsDetour(c.pos,patrolPoint,floodAge,this.map.cover)) &&
            (!patrolGoal||d>4.5||floorMismatch)){
          if(now>=(ai.nextRouteAt??0)&&this.botRouteBudget.take()){
            ai.routeWaypoint=botKeepClimbRoute(botNextWaypoint(c.pos,navPoint,this.map.cover,this.map.size,3,
              floodgatePathHazards(this.map,this.floodgateBreachAt!==null),this.map.regions,this.coverIndex()??undefined,this.isCityMap()?280:1000,floodAge),
              ai.routeWaypoint,ai.climbingLadder,c.pos[1]);
            ai.nextRouteAt=now+(this.isCityMap()?1500:850)+botRouteJitter(c.id);
          }
          const waypoint=ai.routeWaypoint;
          if(waypoint){const wx=waypoint[0]-c.pos[0],wz=waypoint[2]-c.pos[2],wd=Math.hypot(wx,wz);
            if(wd>.25){fx=wx/wd;fz=wz/wd;}else ai.nextRouteAt=0;
          }
        }
        // Riding a ladder: horizontal intent is ignored (a player's climb
        // input is vertical-only), so the route's sideways pull cannot walk
        // the bot off the rungs mid-ascent.
        if(botRidingLadder(ai.climbingLadder,ai.routeWaypoint,c.pos[1])){fx=0;fz=0;}
        const hasDir = fx*fx+fz*fz > 0.0025;
        if(hasDir){
          const probeFrom: Vec3 = [c.pos[0], c.pos[1], c.pos[2]];
          const probeTo: Vec3 = [c.pos[0] + fx * 2, c.pos[1], c.pos[2] + fz * 2];
          if (this.botMoveBlocked(probeFrom, probeTo, c.pos[1])) {
            const baseX=fx,baseZ=fz;
            const turns=[35,-35,70,-70,105,-105,145,-145,180];
            let clear=false;
            for(const angle of turns){
              const theta=angle*ai.strafeDir*Math.PI/180;
              const hx=baseX*Math.cos(theta)-baseZ*Math.sin(theta);
              const hz=baseX*Math.sin(theta)+baseZ*Math.cos(theta);
              if(!this.botMoveBlocked(probeFrom,[c.pos[0]+hx*1.5,c.pos[1],c.pos[2]+hz*1.5],c.pos[1])){
                fx=hx;fz=hz;clear=true;break;
              }
            }
            if(!clear) ai.strafeDir=-ai.strafeDir;
            // Turn into the detour at a believable neck rate; a single-frame
            // yaw snap reads as a robotic spin when the heading flickers.
            c.yaw = botFaceTravelYaw(c.yaw, fx, fz, .25);
          } else {
            // Face the direction of travel (including any route waypoint),
            // never a near-zero goal delta.
            c.yaw = botFaceTravelYaw(c.yaw, fx, fz, .15);
          }
        }
        const scan=botCornerScan(ai.difficulty,patrolBlocked,now,ai);
        if((ai.cornerUntil??0)>now&&hasDir){ai.sprinting=false;c.yaw=this.lerpAngle(c.yaw,Math.atan2(fx,fz)+scan,.28);}
        const cornerSpeed=(ai.cornerUntil??0)>now?.35:1;
        // Task 16-a: substepped, collision-aware movement (brings the wander
        // path to parity with the engage path so bots can't clip into walls
        // mid-wander). SUBSTEP=0.15, with slide-along-wall + 45° diagonal.
        const moveSpeed = (this.opts.mode === "ctf" && (this.ctfFlags.red.carrierId === c.id || this.ctfFlags.blue.carrierId === c.id) ? CTF_SPEED_MULTIPLIER : 1) * ai.moveSpeed * 5 * MOVEMENT.botPursuitMultiplier * (ai.sprinting ? 1.25 : 1) * dt * sludgeMovementFactor(c.pos,c.team,Date.now(),[...this.wonderFields.values()],isFreeForAllMode(this.opts.mode)) * floodgateWaterEffect(c.pos[0],c.pos[1],c.pos[2],floodAge,this.map.cover).speedMultiplier * ((this.botCryoSlowUntil.get(c.id)??0)>performance.now()?CRYO_SLOW_FACTOR:1);
        const mvx = fx * moveSpeed * cornerSpeed;
        const mvz = fz * moveSpeed * cornerSpeed;
        ai.moveIntent = Math.hypot(mvx, mvz) > 1e-4;
        const moveLen = Math.hypot(mvx, mvz);
        const SUBSTEP = 0.15;
        const steps = Math.max(1, Math.ceil(moveLen / SUBSTEP));
        const sx = mvx / steps, sz = mvz / steps;
        for (let s = 0; s < steps; s++) {
          const from: Vec3 = [c.pos[0], c.pos[1], c.pos[2]];
          const nextX = c.pos[0] + sx, nextZ = c.pos[2] + sz;
          const to: Vec3 = [nextX, c.pos[1], nextZ];
          if (!this.botMoveBlocked(from, to, c.pos[1])) {
            c.pos[0] = nextX; c.pos[2] = nextZ;
          } else {
            const toX: Vec3 = [nextX, c.pos[1], c.pos[2]];
            if (!this.botMoveBlocked(from, toX, c.pos[1])) { c.pos[0] = nextX; continue; }
            const toZ: Vec3 = [c.pos[0], c.pos[1], nextZ];
            if (!this.botMoveBlocked(from, toZ, c.pos[1])) { c.pos[2] = nextZ; continue; }
            // 45° diagonal nudge (same as the engage path).
            const diagX = (sx + sz) * 0.5;
            const diagZ = (sz - sx) * 0.5;
            const toDiag: Vec3 = [c.pos[0] + diagX, c.pos[1], c.pos[2] + diagZ];
            if (!this.botMoveBlocked(from, toDiag, c.pos[1])) { c.pos[0] = toDiag[0]; c.pos[2] = toDiag[2]; continue; }
            break;
          }
        }
        // Bug 1 fix: cover collision (same logic as player) — push out of any blocking cover box.
        c.pos = this.collideBots(c.pos, c.pos[1]);
        // Task 16-a: soft bot-vs-bot separation (same as engage path).
        this.separateBots(c, c.pos[1]);
        c.pos=this.collideBots(c.pos,c.pos[1]);

      }
    }
    // Ground-level bots are displaced by the same persistent southbound current
    // as human players; normal collision still prevents pushing through cover.
    const botWater=floodgateWaterEffect(c.pos[0],c.pos[1],c.pos[2],
      floodAge,this.map.cover);
    if(botWater.flooded){
      const next:[number,number,number]=[c.pos[0],c.pos[1],c.pos[2]+botWater.pushZ*dt];
      if(!this.botMoveBlocked(c.pos,next,c.pos[1]))c.pos=this.clamp(this.collideBots(next,next[1]));
    }
    // Always perform vertical navigation, including when stationary: a bot that
    // stops moving at a ledge must still fall, rather than float/phase through it.
    c.pos = this.clamp(this.collideBots(c.pos, c.pos[1]));
    if (c.ai?.envJumpVelocityY !== undefined) {
      const vy = c.ai.envJumpVelocityY;
      const launchDx=(c.ai.envLaunchX ?? 0)*dt,launchDz=(c.ai.envLaunchZ ?? 0)*dt;
      const airCover=this.coverAlong(c.pos,
        [c.pos[0]+launchDx,c.pos[1],c.pos[2]+launchDz],2.5);
      const airborne=botAirStep(airCover,c.pos,launchDx,vy*dt,launchDz);
      c.pos=airborne.pos;
      c.ai.envJumpVelocityY=airborne.hitCeiling?0:vy-22*orbitalGravity(this.map,c.weaponId)*dt;
      const ground = botGroundHeight(this.coverNear(c.pos[0],c.pos[2],2.5), c.pos[0], c.pos[2], c.pos[1]);
      if (c.ai.envJumpVelocityY <= 0 && c.pos[1] <= ground) {
        c.pos[1] = ground;
        c.ai.envJumpVelocityY = undefined;
      }
    } else {
      // Ladders are climb volumes, not stairs: a bot holding a rung rides it
      // toward the height its route asks for and hangs when it lets go, exactly
      // like a player. Climbing suspends gravity, so the stuck detector below
      // must not read a vertical-only climb as being jammed.
      const climbCover = this.coverNear(c.pos[0],c.pos[2],2.5);
      const climbGoal = ai.routeWaypoint ?? null;
      const wanted = climbGoal ? climbGoal[1] - c.pos[1] : 0;
      const climb = botLadderClimb(climbCover, c.pos, dt,
        Math.abs(wanted) > 0.4 ? Math.sign(wanted) * Math.min(1, Math.abs(wanted)) : -1);
      if (climb.climbing) { c.pos[1] = climb.feet; ai.climbingLadder = true; }
      else { ai.climbingLadder = false; c.pos[1] = botNextFeetY(climbCover, c.pos, dt); }
    }
    c.pos = this.clamp(this.collideBots(c.pos, c.pos[1]));
    // ---- Task 16-a: stuck detection & recovery ----
    // Measure how far the bot moved THIS tick (vs the position recorded at the
    // end of the previous tick). If the bot has a movement intent (target
    // acquired OR wander target > 1.5 away) but barely moved (< 0.05 units),
    // it's stuck — mark the start time. If still stuck after 1.2s, force a
    // recovery: new random wander target, clear the target (so it wanders),
    // flip strafe dir, nudge sideways, re-run collideBots.
    {
      // A bot climbing a ladder makes no horizontal progress by design.
      if (ai.climbingLadder) ai.stuckSince = 0;
      // Only a bot that meant to move can be stuck: this tick's movement
      // intent, or a goal on another floor it is X/Z-aligned with (standing
      // under an unreachable perch used to read as "not stuck" forever).
      const hasIntent = botStuckIntent({climbing:!!ai.climbingLadder,moving:!!ai.moveIntent,
        engaged:ai.targetId!==null,wanderTarget:ai.wanderTarget,pos:c.pos});
      const moved = Math.hypot(c.pos[0] - ai.lastPosX, c.pos[2] - ai.lastPosZ);
      if (hasIntent && moved < 0.05) {
        if (ai.stuckSince === 0) ai.stuckSince = now;
      } else {
        ai.stuckSince = 0;
      }
      if (ai.stuckSince > 0 && now - ai.stuckSince > 1200) {
        // Reset stuck patrol toward enemy territory, not the same team spawn.
        // Back off high ground for a while: retrying the same failed perch is
        // what kept bots glued to one structure.
        ai.wanderTarget = chooseBotPatrolPoint(c.team, this.opts.mode, c.pos,
          this.map.spawns.red, this.map.spawns.blue, this.map.spawns.ffa,Math.random,this.map.id,
          this.highGroundGoals().map(g=>g.entry));
        ai.highGroundPatrol=null;ai.highGroundCooldownUntil=now+14000;
        ai.targetId = null;        // wander instead of engaging
        ai.lastSighting=null;ai.investigationLookAt=null;
      ai.routeWaypoint=null;ai.nextRouteAt=0;
        ai.strafeDir = -ai.strafeDir;
        ai.stuckSince = 0;
        // Nudge sideways so the bot has a chance to unstick from the corner.
        const before: Vec3 = [...c.pos];
        const tryPos: Vec3 = [before[0] + (Math.random() - 0.5) * 0.6, before[1], before[2] + (Math.random() - 0.5) * 0.6];
        if (!this.botMoveBlocked(before, tryPos, before[1])) c.pos = tryPos;
        c.pos = this.clamp(this.collideBots(c.pos, c.pos[1]));
      }
    }
    // Record this tick's position for next tick's stuck measurement.
    const stepDistance=Math.hypot(c.pos[0]-ai.lastPosX,c.pos[2]-ai.lastPosZ);
    if(perk!=="silent_steps"&&stepDistance>.08&&now-(ai.lastNoiseStepAt??0)>(ai.sprinting?280:390)){
      ai.lastNoiseStepAt=now;
      this.publishBotNoise({sourceId:c.id,pos:c.pos,at:now,kind:"footstep",sprinting:!!ai.sprinting});
    }
    ai.lastPosX = c.pos[0];
    ai.lastPosZ = c.pos[2];
  }

  /** Offline tactical AI uses the same selection, cadence and physical throw
   * planner as the authoritative server. Match progression never credits the
   * local player for another bot's equipment damage.
   */
  private tryOfflineBotTacticalUse(bot:Combatant,target:Combatant,now:number):void {
    const ai=bot.ai;
    if(!ai||!bot.alive)return;
    let state=this.botTacticalState.get(bot.id);
    if(!state){
      const id=this.opts.mode==="survival"
        ?survivalBotTactical(Math.floor(Math.random()*2))
        :botTacticalForArchetype(ai.archetype,Math.floor(Math.random()*2));
      state={id,charges:equipmentById(id).charges,nextAt:now+3500+Math.random()*3000};
      this.botTacticalState.set(bot.id,state);
    }
    const def=equipmentById(state.id);
    const recharged=rechargeTactical({charges:state.charges,nextAt:state.rechargeAt??0},
      now,bot.perkId,def.charges);
    state.charges=recharged.charges;state.rechargeAt=recharged.nextAt;
    if(now<state.nextAt)return;
    const distance=Math.hypot(target.pos[0]-bot.pos[0],target.pos[2]-bot.pos[2]);
    const nearTarget=[...this.combatants.values()].some(c=>c.alive&&c.id!==bot.id&&
      this.opts.mode!=="ffa"&&c.team===bot.team&&
      Math.hypot(c.pos[0]-target.pos[0],c.pos[2]-target.pos[2])<def.radius+1)||
      (this.alive&&this.opts.mode!=="ffa"&&bot.team===this.opts.team&&
       Math.hypot(this.pos.x-target.pos[0],this.pos.z-target.pos[2])<def.radius+1);
    const allowed=botTacticalCanUse({equipmentId:state.id,distance,visible:true,
      targetProtected:target.id===this.selfId?this.selfSpawnProtectedUntil>Date.now():
        (target.spawnProtectedUntil??0)>Date.now(),
      friendlyAtImpact:(state.id==="frag"||state.id==="flashbang")&&nearTarget,
      charges:state.charges,now,readyAt:state.nextAt,targetAgeMs:now-ai.acquiredTargetAt,
      guarding:!!ai.ctfGuarding,lowHealth:bot.health<=45});
    state.nextAt=now+650;
    if(!allowed)return;
    const plan=planBotTacticalThrow(bot.pos,target.pos,state.id,this.map.cover,this.map.id,ai.difficulty);
    if(!plan)return;
    const unsafe=(state.id==="frag"||state.id==="flashbang")&&
      ([...this.combatants.values()].some(c=>c.alive&&c.id!==bot.id&&this.opts.mode!=="ffa"&&
        c.team===bot.team&&Math.hypot(c.pos[0]-plan.path.impact[0],c.pos[2]-plan.path.impact[2])<def.radius+1)||
        (this.alive&&this.opts.mode!=="ffa"&&bot.team===this.opts.team&&
         Math.hypot(this.pos.x-plan.path.impact[0],this.pos.z-plan.path.impact[2])<def.radius+1));
    if(unsafe)return;
    const spent=spendTactical({charges:state.charges,nextAt:state.rechargeAt??0},
      now,bot.perkId,def.charges);
    state.charges=spent.charges;state.rechargeAt=spent.nextAt;
    state.nextAt=now+7300+Math.random()*3200;
    ai.nextShotAt=Math.max(ai.nextShotAt,now+560);
    bot.spawnProtectedUntil=0;
    bot.yaw=plan.yaw;bot.pitch=plan.pitch;
    const path=plan.path,id=state.id;
    if(id==="mine"){
      const position=groundMineImpact(path.impact,bot.pos[1],this.map.cover);
      this.offlineMines.push({pos:position,mesh:this.makeMineMarker(position),
        ownerId:bot.id,ownerTeam:bot.team});
      this.playEquipmentCue(id,"placed",position);
      return;
    }
    this.playEquipmentCue(id,"release",path.points[0]);
    this.animateEquipmentPath(path.points,id,path.flightMs,()=>{
      if(this.disposed||this.matchEnded)return;
      const impact=path.impact;
      this.playEquipmentCue(id,"impact",impact);
      const targets=[...this.combatants.values()].filter(c=>c.alive&&c.id!==bot.id&&
        (this.opts.mode==="ffa"||c.team!==bot.team)&&
        !(c.spawnProtectedUntil&&c.spawnProtectedUntil>Date.now()));
      if(this.alive&&bot.team!==this.opts.team||this.alive&&this.opts.mode==="ffa"){
        targets.push({id:this.selfId,name:this.opts.playerName,team:this.opts.team as string,
          isBot:false,isSelf:true,pos:[this.pos.x,this.pos.y,this.pos.z],yaw:this.yaw,pitch:this.pitch,
          health:this.health,alive:this.alive,weaponId:this.weaponId,weaponSkinId:"default",
          playerSkinId:"default",kills:this.kills,deaths:this.deaths,score:this.kills});
      }
      if(def.type==="knife"||def.type==="poison"||def.type==="taser"){
        let nearest:{c:Combatant;t:number}|null=null;
        for(const c of targets){
          const center:Vec3=[c.pos[0],c.pos[1]+1,c.pos[2]];
          for(let i=1;i<path.points.length;i++){
            const a=path.points[i-1],b=path.points[i],v:Vec3=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
            const d2=v[0]*v[0]+v[1]*v[1]+v[2]*v[2]||1;
            const t=Math.max(0,Math.min(1,((center[0]-a[0])*v[0]+(center[1]-a[1])*v[1]+(center[2]-a[2])*v[2])/d2));
            const miss=Math.hypot(center[0]-a[0]-v[0]*t,center[1]-a[1]-v[1]*t,center[2]-a[2]-v[2]*t);
            if(miss<.78&&(!nearest||i+t<nearest.t))nearest={c,t:i+t};
          }
        }
        if(nearest){
          this.damageFromOfflineBotTactical(bot,nearest.c,def.damage,id,def.type==="knife");
          if(def.type==="taser" && (nearest.c.id===this.selfId?this.alive:nearest.c.alive)){
            const until=performance.now()+TASER_ADS_BLOCK_MS;
            if(nearest.c.id===this.selfId){
              this.equipmentAdsBlockedUntil=Math.max(this.equipmentAdsBlockedUntil,until);
              this.aiming=false;
            }else{
              this.botTacticalAdsBlockedUntil.set(nearest.c.id,Math.max(this.botTacticalAdsBlockedUntil.get(nearest.c.id)??0,until));
              if(nearest.c.ai)nearest.c.ai.aiming=false;
            }
            this.spawnTacticalStatusVisual(nearest.c.id,"stun",TASER_ADS_BLOCK_MS);
          }
          if(def.type==="poison"&&nearest.c.alive){
            this.offlinePoisonDots.push({
              attacker: bot,
              victimId: nearest.c.id,
              deathCount: this.deaths,
              victimDeaths: nearest.c.deaths,
              ticksRemaining: 9,
              nextTickInSec: 0.5,
            });
          }
        }
      }else{
        for(const c of targets){
          const d=Math.hypot(c.pos[0]-impact[0],c.pos[2]-impact[2]);
          if(d>def.radius||!this.hasLineOfSight([impact[0],impact[1]+.3,impact[2]],[c.pos[0],c.pos[1]+1,c.pos[2]]))continue;
          if(def.type==="blast")this.damageFromOfflineBotTactical(bot,c,fragDamage(d),id);
          else if(def.type==="flash"){
            const duration=flashDurationMs(d),now=performance.now();
            const eye:[number,number,number]=[c.pos[0],c.pos[1]+1,c.pos[2]];
            const visibleMs=Math.round(duration*flashFacingExposure(eye,c.id===this.selfId?this.yaw:c.yaw,impact));
            if(c.id===this.selfId){
              this.equipmentFlashAudioUntil=Math.max(this.equipmentFlashAudioUntil,now+duration);
              if(visibleMs>0)this.equipmentFlashUntil=Math.max(this.equipmentFlashUntil,now+visibleMs);
            }else if(visibleMs>0){
              this.botFlashUntil.set(c.id,Math.max(this.botFlashUntil.get(c.id)??0,now+visibleMs));
              if(c.ai){c.ai.targetId=null;c.ai.lastSighting=null;c.ai.lastAlert=null;c.ai.nextDecisionAt=0;}
              this.spawnTacticalStatusVisual(c.id,"flash",visibleMs);
            }
          }
        }
        if(def.type==="blast"){
          this.damageLocalBallisticCoverExplosion(impact,def.radius,def.damage,def.id);
          this.spawnExplosion(new THREE.Vector3(...impact),undefined,def.radius);
        } else this.spawnEquipmentVisual(impact,0xffffff);
        this.spawnTacticalBlastRing(impact,def.radius,def.type==="flash");
      }
    },path.timesMs);
  }

  private damageFromOfflineBotTactical(attacker:Combatant,victim:Combatant,damage:number,id:EquipmentId,directLethal=false,sourceWeaponId="equipment_"+id,allowSelf=false):void {
    if(!victim.alive||(victim.id===attacker.id&&!allowSelf))return;
    if(victim.id===this.selfId){
      // Survival defensive upgrades may reduce incoming damage, so a direct
      // knife or mine hit must stay lethal after that reduction.
      if(directLethal)damage=Math.max(damage,this.health*8);
      this.takeDamage(damage,attacker.name,attacker.team,false,sourceWeaponId,attacker.pos,attacker.id);
      return;
    }
    if((victim.spawnProtectedUntil??0)>Date.now())return;
    if(directLethal)damage=tacticalDirectDamage(damage,victim.health,!!victim.bossMaxHealth);
    damage=survivalNonLethalTaserDamage(damage,victim.health,this.opts.mode,attacker.isBot,sourceWeaponId);
    const healthResult=resolveHealthDamage(victim.health,damage,victim.alive);
    victim.health=healthResult.health;
    if(!healthResult.killed)return;
    const bountySnapshot=this.opts.mode==="bounty"?this.offlineBountyCandidates():undefined;
    const elimination=resolveEliminationState(victim.alive,victim.deaths);
    if(!elimination.eliminated)return;
    victim.alive=elimination.alive;victim.deaths=elimination.deaths;

    this.dropOfflineFrontierLoadout(victim);
    victim.deathAnimAt=performance.now();victim.deathAnimDur=900;
    this.offlineAssistDamage.delete(victim.id);
    if(this.opts.mode==="ffa"||attacker.team!==victim.team)this.recordOrbitalKill(victim.pos,attacker.pos);
    this.releaseOrbitalBotWeapon(victim);
    if(this.opts.mode==="ctf")this.dropOfflineCtfCarrier(victim.id,[...victim.pos] as Vec3);
    if(attacker.id!==victim.id)attacker.kills++;
    if(this.opts.mode!=="killconfirmed"&&this.opts.mode!=="ctf"&&this.opts.mode!=="bounty")attacker.score=attacker.kills;
    if(this.opts.mode==="tdm"&&attacker.id!==victim.id)this.teamScores[attacker.team as "red"|"blue"]++;
    if(this.opts.mode==="killconfirmed")this.dropLocalKillConfirmedTag(victim.id,victim.team,victim.pos);
    if(this.opts.mode==="bounty"&&attacker.id!==victim.id)this.awardLocalBounty(attacker.id,victim.id,bountySnapshot);
    const entry:KillFeedEntry={killer:attacker.name,victim:victim.name,weapon:sourceWeaponId,
      headshot:false,killerTeam:attacker.team,victimTeam:victim.team};
    this.killFeed.unshift(entry);if(this.killFeed.length>6)this.killFeed.pop();
    this.opts.onKillFeed(entry);
    if(attacker.perkId==="scavenger"&&attacker.ai)attacker.ai.ammoInMag=
      botMagazineCapacity(attacker.weaponId,attacker.ai.attachments);
    this.scheduleRespawn(victim);
    this.checkWin();
  }

  private operationEscortTarget(): Combatant | null {
    const g=this.operation&&operationById(this.operation.missionId)?.objectives[this.operation.stage],p=this.operation?.escortPos;
    if(!this.operation||this.operation.status!=="active"||!(g?.kind==="escort"||(g?.kind==="survive"&&g.targetHp!==undefined))||!p||(this.operation.escortHp??0)<=0)return null;
    return {id:"__operation_escort__",name:g.payload??"Escort vehicle",team:"__escort__",isBot:false,isSelf:false,pos:[...p] as Vec3,
      yaw:0,pitch:0,health:this.operation.escortHp!,alive:true,weaponId:"rifle_m4",weaponSkinId:"",playerSkinId:"",kills:0,deaths:0,score:0} as Combatant;
  }

  private nearestEnemy(c: Combatant): Combatant | null {
    let best: Combatant | null = null; let bestScore = Infinity;
    const selfC: Combatant = {
      id: this.selfId, name: this.opts.playerName, team: this.opts.team as string, isBot: false, isSelf: true,
      pos: [this.pos.x, this.pos.y, this.pos.z], yaw: 0, pitch: 0, health: this.health, alive: this.alive,
      weaponId: this.weaponId, weaponSkinId: "", playerSkinId: "", kills: 0, deaths: 0, score: 0,
    };
    // Reuse a very short-lived perception decision across render frames. Actual
    // attack checks below still test line of sight on the current positions.
    const now=performance.now();
    const cached=this.botEnemySearchCache.get(c.id);
    if(cached&&now<cached.nextAt){
      if(cached.targetId===null)return null;
      const target=cached.targetId===this.selfId?selfC:cached.targetId==="__operation_escort__"?this.operationEscortTarget():this.combatants.get(cached.targetId);
      if(target?.alive)return target;
    }
    const awareness=this.operation?operationAwarenessMultiplier(this.operation):1;
    const nightVis=timeOfDayBotVisionMultiplier(this.timeOfDay);
    const radius=Math.min(botDetectionRange(c.ai?.difficulty??"normal",weaponById(c.weaponId).category)*botAwarenessPerkMultiplier(c.perkId)*awareness*nightVis,
      this.map.id==="whiteout_depot"?whiteoutVisibility(this.environmentTime,c.pos):Infinity);
    const escort=this.operationEscortTarget();
    const candidates = [...(this.actorIndex.size
      ?this.actorIndex.near(c.pos[0],c.pos[2],radius):this.combatants.values()), selfC,...(escort?[escort]:[])];
    const weaponRange=Math.max(1,weaponById(c.weaponId).stats.range);
    const previous=this.botTargetMemory.get(c.id);
    const preferredTarget=previous&&now<previous.until?previous.targetId:null;
    // Coordinated bots softly favor enemies already being engaged by teammates.
    const focusCounts=new Map<string,number>();
    for(const [botId,intent] of this.botTargetMemory){
      if(botId===c.id||now>=intent.until)continue;
      focusCounts.set(intent.targetId,(focusCounts.get(intent.targetId)??0)+1);
    }
    // Bots require LINE OF SIGHT to acquire a target. If no visible enemy
    // exists, the bot wanders; target scoring only applies to visible rivals.
    for (const e of candidates) {
      if (e.id === c.id || !e.alive || (this.opts.mode === "survival" && e.isBot)) continue;
      if (e.id!=="__operation_escort__"&&e.team === c.team && !isFreeForAllMode(this.opts.mode)) continue;
      const d = Math.hypot(e.pos[0] - c.pos[0], e.pos[2] - c.pos[2]);
      if (d > radius) continue;
      const fromY = c.pos[1] + PLAYER_HEIGHT / 2;
      const toY = e.pos[1] + PLAYER_HEIGHT / 2;
      if (!this.hasLineOfSight([c.pos[0], fromY, c.pos[2]], [e.pos[0], toY, e.pos[2]],e.id==="__operation_escort__")) continue;
      const targetMaxHealth=e.survivalMaxHealth??e.bossMaxHealth??e.eliteMaxHealth??MAX_HEALTH;
      const score=scoreBotTarget({
        distance:d,health:e.health,maxHealth:targetMaxHealth,weaponRange,
        isPreferred:e.id===preferredTarget,focusCount:focusCounts.get(e.id)??0,
      });
      if(score<bestScore){bestScore=score;best=e;}
    }
    if(best)this.botTargetMemory.set(c.id,{targetId:best.id,until:now+2200});
    else this.botTargetMemory.delete(c.id);
    this.botEnemySearchCache.set(c.id,{targetId:best?.id??null,
      nextAt:now+130+botRouteJitter(c.id,90)});
    return best;
  }

  // Line-of-sight check: returns true if there's a clear line from `from` to `to`
  // (no blocking cover boxes in between). Used by the bot AI so bots require LoS
  // before acquiring a target (instead of being omniscient).
  private hasLineOfSight(from: Vec3, to: Vec3, ignoreOperationCart=false): boolean {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    const dir: Vec3 = [dx / len, dy / len, dz / len];
    for (const cov of this.coverAlong(from,to,2)) {
      if (cov.kind === "accent" || cov.kind === "stair" || (ignoreOperationCart&&cov.environmentId==="operation-escort-cart")) continue;
      const t = rayBox(from, dir, cov.pos, cov.size);
      if (t !== null && t < len) return false;
    }
    const segment=[to[0]-from[0],to[1]-from[1],to[2]-from[2]],len2=segment[0]*segment[0]+segment[1]*segment[1]+segment[2]*segment[2];
    for(const cloud of this.specialSmokeVisuals.values()){
      const t=len2?Math.max(0,Math.min(1,((cloud.group.position.x-from[0])*segment[0]+(cloud.group.position.y-from[1])*segment[1]+(cloud.group.position.z-from[2])*segment[2])/len2)):0;
      const near=[from[0]+segment[0]*t,from[1]+segment[1]*t,from[2]+segment[2]*t];
      if(Math.hypot(cloud.group.position.x-near[0],cloud.group.position.y-near[1],cloud.group.position.z-near[2])<cloud.radius)return false;
    }
    return true;
  }

  private botFireRay(attacker: Combatant, origin: Vec3, dir: Vec3, eff: EffectiveStats, headshotMult: number) {
    const contacts: BodyRayContact<Combatant>[] = [];
    const selfC: Combatant = {
      id: this.selfId, name: this.opts.playerName, team: this.opts.team as string, isBot: false, isSelf: true,
      pos: [this.pos.x, this.pos.y, this.pos.z], yaw: 0, pitch: 0, health: this.health, alive: this.alive,
      weaponId: "", weaponSkinId: "", playerSkinId: "", kills: 0, deaths: 0, score: 0,
    };
    selfC.weaponId=this.weaponId;selfC.yaw=this.yaw;selfC.riotShieldHp=this.riotShieldHp;selfC.riotShieldRaised=this.shieldRaised();
    const escort=this.operationEscortTarget();
    const candidates = [...this.combatants.values(), selfC,...(escort?[escort]:[])];
    for (const e of candidates) {
      if (e.id === attacker.id || e.id === "__operation_escort__" || !e.alive) continue;
      if (e.team === attacker.team && !isFreeForAllMode(this.opts.mode)) continue;
      const panel = rayRiotShield(origin, dir, e);
      const body = rayCombatantHit(origin, dir, e.pos);
      const shieldFirst = panel !== null && panel >= 0 && (!body || panel < body.t);
      const t = shieldFirst ? panel! : body?.t;
      if (t !== undefined) contacts.push({ target: e, t, head: shieldFirst ? false : !!body?.head,
        shield: shieldFirst, protected: e.id === this.selfId
          ? this.selfSpawnProtectedUntil > Date.now() : (e.spawnProtectedUntil ?? 0) > Date.now() });
    }
    const maxDistance = maxWeaponHitRange(eff.range, eff);
    const resolved=resolveMaterialPenetrationShot(contacts,this.coverForRay(origin,dir,maxDistance),origin,dir,maxDistance,
      eff.bodyPenetration,eff.coverPenetration);
    let hits=resolved.hits;
    if(escort&&!isThrowingKnife(attacker.weaponId)){
      const cartBox=operationCartCollider({escortPos:escort.pos,escortYaw:this.operation?.escortYaw});
      const cartHit=cartBox?rayBox(origin,dir,cartBox.pos,cartBox.size):null;
      if(cartHit!==null&&cartHit<(hits[0]?.t??Infinity)&&cartHit<=resolved.stoppedAt){
        const dealt=damageAtRange(eff.damage,cartHit,eff.range,eff)*0.65*survivalWaveDamageMul(this.survivalWave)*survivalWaveMutators(this.survivalTier,this.survivalWave).damageMul;
        this.operation!.escortHp=Math.max(0,(this.operation!.escortHp??0)-dealt);
        hits=[]; // The vehicle absorbs the shot instead of allowing it to pass through.
        if(this.operation!.escortHp<=0)this.operationNotice={kind:"objective",message:"ESCORT VEHICLE DESTROYED",at:performance.now()};
      }
    }
    if (!isThrowingKnife(attacker.weaponId) && this.offlineMines.length) {
      const coverStop = traceCoverPenetration(this.coverForRay(origin,dir,maxDistance), origin, dir, maxDistance,
        eff.coverPenetration ?? 0).blockedAt;
      const firstBody = hits.reduce((min, hit) => Math.min(min, hit.t), Infinity);
      if (this.shootOfflineMine(origin, dir,
        Math.min(maxDistance, coverStop ?? Infinity, resolved.stoppedAt, firstBody))) return;
    }
    if(!isThrowingKnife(attacker.weaponId))
      this.damageLocalBallisticCover(origin,dir,maxDistance,eff.coverPenetration??0,eff.damage,
        resolved.stoppedAt);
    for (const hit of hits) {
      const nearest = { victim: hit.target, t: hit.t, head: hit.head, shield: hit.shield };
      if (hit.protected) break;
      if(nearest.shield){
        if(nearest.victim.id===this.selfId){
          if(this.selfSpawnProtectedUntil>Date.now())return;
          const next=hitRiotShield(this.riotShieldHp,this.riotShieldReadyAt,eff.damage * hit.damageScale,performance.now());
          this.riotShieldHp=next.hp;this.riotShieldReadyAt=next.readyAt;
          this.riotShieldHitFlashAt=performance.now();
          this.sound.play("melee_hit",{volume:.35,throttleMs:90});
        }else{
          const next=hitRiotShield(nearest.victim.riotShieldHp??RIOT_SHIELD_HP,
            nearest.victim.riotShieldReadyAt??0,eff.damage * hit.damageScale,performance.now());
          nearest.victim.riotShieldHp=next.hp;nearest.victim.riotShieldReadyAt=next.readyAt;
        }
        break;
      }
      const baseDmg = eff.damage * (nearest.head ? headshotMult : 1);
      let dmg = damageAtRange(baseDmg, nearest.t, eff.range, eff) * hit.damageScale;
      // Survival: bots hit harder as waves progress, BUT base damage is reduced
      // by 35% to give players more survivability (Round 18-b balance fix).
      // Net: wave 1 = 65% damage, wave 8 = 65%*1.42 = 92%, wave 14 = 65%*1.78 = 116%.
      // This gives players a much better early game while still ramping up.
      if (this.opts.mode === "survival")
        dmg *= 0.65 * survivalWaveDamageMul(this.survivalWave) * survivalWaveMutators(this.survivalTier,this.survivalWave).damageMul;
      // Round 20h: Check local player spawn protection — skip damage if protected.
      if (nearest.victim.id === this.selfId && this.selfSpawnProtectedUntil > Date.now()) {
        break; // player is spawn-protected — bullet absorbed
      }
      if (nearest.victim.id === this.selfId) {
        const dx = this.pos.x - attacker.pos[0];
        const dz = this.pos.z - attacker.pos[2];
        const fwdX = Math.sin(this.yaw);
        const fwdZ = Math.cos(this.yaw);
        const angleToAttacker = Math.atan2(dx, dz);
        const angleToFwd = Math.atan2(fwdX, fwdZ);
        let rel = angleToAttacker - angleToFwd;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        this.lastDamageDir = rel;
        this.lastDamageDirAt = performance.now();
        // If this shot will kill the local player, advance the attacker's
        // gungame tier FIRST (mirroring the bot-on-bot path) so the killer's
        // progression updates even when they killed the human player.
        const willKill = this.health - dmg <= 0;
        if (willKill && this.opts.mode === "gungame") {
          const won = this.advanceCombatantGungameTier(attacker);
          if (won) { this.takeDamage(dmg, attacker.name, attacker.team, headshotMult > 1); this.finalizeMatchLocal(); return; }
        }
        this.takeDamage(dmg, attacker.name, attacker.team, headshotMult > 1,
          attacker.weaponId,attacker.pos,attacker.id);
      } else {
        if(nearest.victim.ai && (isFreeForAllMode(this.opts.mode)||nearest.victim.team!==attacker.team)){
          nearest.victim.ai.lastAlert=botRememberHit(attacker.id,attacker.pos,performance.now());
          nearest.victim.ai.nextDecisionAt=0;
        }
        const healthResult=resolveHealthDamage(nearest.victim.health,dmg,nearest.victim.alive);
        nearest.victim.health=healthResult.health;
        if (healthResult.killed) {
          const bountySnapshot=this.opts.mode==="bounty"?this.offlineBountyCandidates():undefined;
          const recent=this.offlineAssistDamage.get(nearest.victim.id);
          if (attacker.team === this.opts.team && nearest.victim.team !== this.opts.team &&
              (this.opts.mode==="tdm"||this.opts.mode==="killconfirmed"||this.opts.mode==="ctf") &&
              recent && isAssistContributionEligible(recent,performance.now()))
            this.assists++;
          this.offlineAssistDamage.delete(nearest.victim.id);
          nearest.victim.alive = false; nearest.victim.deaths += 1;

          this.dropOfflineFrontierLoadout(nearest.victim);
          nearest.victim.deathAnimAt = performance.now(); nearest.victim.deathAnimDur = 900;
          if(isFreeForAllMode(this.opts.mode)||attacker.team!==nearest.victim.team)
            this.recordOrbitalKill(nearest.victim.pos,attacker.pos);
          this.releaseOrbitalBotWeapon(nearest.victim);
          if (this.opts.mode === "ctf") this.dropOfflineCtfCarrier(nearest.victim.id, [...nearest.victim.pos] as Vec3);
          if (this.opts.mode !== "killconfirmed" && this.opts.mode !== "ctf" && this.opts.mode !== "bounty") nearest.victim.score = nearest.victim.kills;
          attacker.kills += 1;
          if (this.opts.mode !== "killconfirmed" && this.opts.mode !== "ctf" && this.opts.mode !== "bounty") attacker.score = attacker.kills;
          if (this.opts.mode === "killconfirmed") this.dropLocalKillConfirmedTag(nearest.victim.id, nearest.victim.team, nearest.victim.pos);
          if (this.opts.mode === "tdm") this.teamScores[attacker.team as "red" | "blue"] += 1;
          if (this.opts.mode === "bounty") this.awardLocalBounty(attacker.id, nearest.victim.id, bountySnapshot);
          const entry: KillFeedEntry = { killer: attacker.name, victim: nearest.victim.name, weapon: attacker.weaponId, headshot: nearest.head, killerTeam: attacker.team, victimTeam: nearest.victim.team };
          this.killFeed.unshift(entry); if (this.killFeed.length > 6) this.killFeed.pop();
          this.opts.onKillFeed(entry);
          if(attacker.perkId==="scavenger"&&attacker.ai)attacker.ai.ammoInMag=
      botMagazineCapacity(attacker.weaponId,attacker.ai.attachments);
          // Gun Game: advance the bot attacker's tier. If they were on the
          // knife tier, this kill wins the match for them.
          if (this.opts.mode === "gungame") {
            const won = this.advanceCombatantGungameTier(attacker);
            if (won) { this.finalizeMatchLocal(); return; }
          }
          this.scheduleRespawn(nearest.victim);
          this.checkWin();
        }
      }
    }
  }

  private takeDamage(
    dmg:number,attackerName:string,attackerTeam:string,head:boolean,
    weaponId="rifle_ar",attackerPos?:Vec3,attackerId?:string,
  ) {
    if (!this.alive || this.survivalDowned || (weaponId !== LAVA_DEATH_SOURCE && this.selfSpawnProtectedUntil > Date.now())) return;
    // Most Wanted catch-up must use the scores from before this damage or any
    // payout. Online deaths are credited by the authoritative server instead.
    const bountyCandidates = !this.opts.online && this.opts.mode === "bounty" && attackerId
      ? this.offlineBountyCandidates() : undefined;
    if (!this.opts.online && weaponId !== LAVA_DEATH_SOURCE && isExplosiveDamageSource(weaponId, !!weaponById(weaponId).explosive)) {
      dmg *= explosiveDamageMultiplier(this.activePerkId);
    }
    if(!this.opts.online&&this.opts.mode==="survival"&&weaponId!==LAVA_DEATH_SOURCE)
      dmg*=survivalIncomingMultiplier(this.survivalUpgradeRanks,{
        healthFraction:this.health/MAX_HEALTH,
        explosive:!!weaponById(weaponId).explosive,
        sprinting:this.sprinting,
      });
    dmg=survivalNonLethalTaserDamage(dmg,this.health,this.opts.mode,
      this.opts.mode==="survival"&&attackerTeam==="red",weaponId);
    if(this.mechActive&&!this.opts.online&&weaponId!==LAVA_DEATH_SOURCE){
      const front=attackerPos&&Math.atan2(attackerPos[0]-this.pos.x,attackerPos[2]-this.pos.z);
      const frontal=front!==undefined&&Math.cos(front-this.yaw)>0;
      if(this.mechActive.moduleId==="guardian_protocol"&&frontal)dmg*=.64;
      const armorResult=resolveHealthDamage(this.mechActive.armor,dmg,true);
      this.mechActive.armor=armorResult.health;
      this.damageFlashAt=performance.now();
      if(this.mechActive.armor<=0){
        this.sound.playArmorBreak();
        if(this.mechActive.moduleId==="emergency_ejection")this.health=Math.max(30,this.health);
        this.showMechExitFx(new THREE.Vector3(this.pos.x,this.pos.y+1,this.pos.z));
        this.removeMechDrop(this.mechActive.id);this.mechActive=null;this.clearMechCockpit();
      }
      return;
    }
    const healthResult = resolveHealthDamage(this.health, dmg, this.alive);
    this.health = healthResult.health;
    this.damageFlashAt = performance.now();
    this.lastDamageAt = performance.now();
    // Hit-taken SFX (sharp low thud). Throttled so a burst doesn't spam.
    this.sound.play("hit_taken", { volume: 0.55, throttleMs: 80 });
    if (healthResult.killed) {
      if(this.opts.mode==="survival" && weaponId!==LAVA_DEATH_SOURCE &&
         canUseSelfRevive(this.survivalUpgradeRanks,this.survivalSelfReviveUsedWave,this.survivalWave)){
        this.survivalSelfReviveUsedWave=this.survivalWave;
        this.survivalDowned=true;
        for (const mine of [...this.offlineMines]) if (mine.ownerId === this.selfId) this.removeOfflineMine(mine);
        this.survivalDownedUntil=performance.now()+SURVIVAL_SELF_REVIVE_MS;
        this.health=1;this.alive=true;this.deaths++;
        this.currentNoDeathStreak=0;
        this.saveAmmoToSlot(this.currentSlot);
        this.sprinting=false;this.reloading=false;
        this.currentSlot="secondary";
        this.equipWeapon(equippedWeapon({
          id: this.secondaryWeaponId, attachments: attachmentMap(this.opts.loadout.secondaryAttachments),
          slot: "secondary", ammoInMag: this.secondaryAmmoInMag,
        }));
        this.ammoInMag=this.secondaryAmmoInMag;this.buildViewmodel();
        this.sound.play("death",{volume:.7});
        return;
      }
      this.dropOfflineFrontierPlayerLoadout();
      this.health = 0; this.alive = false; this.deaths += 1;
      this.offlineCdpHits=0;
      for (const mine of [...this.offlineMines]) if (mine.ownerId === this.selfId) this.removeOfflineMine(mine);
      this.currentNoDeathStreak = 0;
      // Falling, environmental hazards and friendly damage must not charge
      // the reactor; only a legitimate opposing-team kill contributes.
      if ((attackerTeam==="red"||attackerTeam==="blue"||attackerTeam==="ffa"&&attackerPos!==undefined)&&
          (isFreeForAllMode(this.opts.mode)||attackerTeam!==this.opts.team))
        this.recordOrbitalKill([this.pos.x,this.pos.y,this.pos.z],attackerPos);
      this.grantOrbitalReaper(false);
      if (this.opts.mode === "ctf") this.dropOfflineCtfCarrier(this.selfId, [this.pos.x,this.pos.y,this.pos.z]);
      this.killChain = { count: 0, lastKillAt: -Infinity };
      this.recentKills = [];
      this.shotBloom = 0;
      if (this.activePerkId === "explonando") {
        const pos: Vec3 = [this.pos.x, this.pos.y, this.pos.z];
        this.placeDeathBomb("offline_death_" + this.deaths, pos, Date.now() + EXPLO_FUSE_MS, true);
      }
      if (this.opts.mode === "killconfirmed") this.dropLocalKillConfirmedTag(this.selfId, this.opts.team as string, [this.pos.x, this.pos.y, this.pos.z]);
      // Local player death SFX.
      this.sound.play("death", { volume: 0.8 });
      this.lastDeath={killer:attackerName,weaponId,attachments:[]};
      const entry: KillFeedEntry = { killer: attackerName, victim: this.opts.playerName, weapon: weaponId, headshot: head, killerTeam: attackerTeam, victimTeam: this.opts.team as string };
      this.killFeed.unshift(entry); if (this.killFeed.length > 6) this.killFeed.pop();
      this.opts.onKillFeed(entry);
      // Offline Survival is solo: one death ends the run; no reinforcements.
      if (this.opts.mode === "survival") {
        this.finalizeMatchLocal();
      } else {
        this.respawnAt = respawnDelayForMode(this.opts.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS) === null
          ? 0 : performance.now() + (respawnDelayForMode(this.opts.mode, RESPAWN_DELAY_MS, SURVIVAL_RESPAWN_MS) ?? RESPAWN_DELAY_MS);
      }
      if (bountyCandidates && attackerId && attackerId !== this.selfId) {
        const attacker = this.combatants.get(attackerId);
        if (attacker && (isFreeForAllMode(this.opts.mode) || attacker.team !== this.opts.team)) {
          attacker.kills += 1;
          this.awardLocalBounty(attackerId, this.selfId, bountyCandidates);
          this.checkWin();
        }
      }
    }
  }

  // Add a short-lived enemy position ping after a *validated* gunshot.
  // Offline bots use this locally; online players receive targeted radarPing packets.
  private recordRadarShot(id: string, pos: Vec3, team: string, suppressed: boolean) {
    if (id === this.selfId || friendlyOnRadar(this.opts.mode, this.opts.team, team)) return;
    if (!canHearGunshot({ x: this.pos.x, z: this.pos.z }, { x: pos[0], z: pos[2] }, suppressed)) return;
    this.radarPings.set(id, { expiresAt: radarExpiresAt(Date.now(), this.activePerkId) });
  }

  private visibleCombatThreats(): CombatThreat[] {
    if (!this.alive || this.matchEnded) return [];
    const hazards: CombatHazard[] = [];
    for (const [id, f] of this.wonderFields) hazards.push({ id, ...f });
    for (const [id, w] of this.gravityWells) if(w.mesh.visible) hazards.push({ id, ...w, spherical: true });
    // An old server may omit mine ownership: do not call friendly mines hostile.
    for (const [id, m] of this.stormMines) if (m.ownerId) hazards.push({
      id, ...m, weaponId: "wonder_stormweaver", radius: STORM_MINE_TRIGGER_RADIUS,
    });
    for (const [id, d] of this.mechDrops) if (!d.landed) hazards.push({
      id, pos: d.pos, ownerId: d.ownerId, ownerTeam: "", weaponId: "wonder_juggernaut",
      radius: JUGGERNAUT_CRUSH_RADIUS, expiresAt: d.landAt, hurtsEveryone: true,
    });
    return combatThreats(hazards, {
      id: this.selfId, team: this.opts.team as string,
      freeForAll: isFreeForAllMode(this.opts.mode),
      pos: [this.pos.x, this.pos.y, this.pos.z], yaw: this.yaw, now: Date.now(),
    }, point => this.hasLineOfSight(
      [this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z], point));
  }

  private measureRangefinderDistance(): number | null {
    if (!this.alive || !this.aiming || this.adsProgress <= 0.5 || this.sightDef.overlay !== "rangefinder") return null;
    const eye: Vec3 = [this.pos.x, this.pos.y + EYE_HEIGHT, this.pos.z];
    const cp = Math.cos(this.pitch);
    const dir: Vec3 = [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
    const maxRange = 240;
    let best = closestCoverHit(this.coverForRay(eye, dir, maxRange), eye, dir, maxRange, rayBox)?.distance ?? maxRange;
    if (dir[1] < -0.005) {
      const groundT = (0 - eye[1]) / dir[1];
      if (groundT > 0.2 && groundT < best) best = groundT;
    }
    for (const c of this.combatants.values()) {
      if (!c.alive || c.id === this.selfId) continue;
      const center: Vec3 = [c.pos[0], c.pos[1] + PLAYER_HEIGHT / 2, c.pos[2]];
      const hit = rayCapsule(eye, dir, center, PLAYER_RADIUS, PLAYER_HEIGHT);
      if (hit && hit.t > 0.2 && hit.t < best) best = hit.t;
    }
    return best < maxRange ? Math.round(best * 10) / 10 : null;
  }

  private emitHud(now: number) {
    const orbitalWarning=this.orbitalSnapshotSeen
      ?orbitalServerWarning(this.map,this.opts.online,this.orbitalServerVersion)
      :undefined;
    const radarNow = Date.now();
    for (const [id, ping] of this.radarPings) if (ping.expiresAt <= radarNow) this.radarPings.delete(id);
    const spectatorTargets=this.opts.mode==="searchdestroy"&&!this.alive
      ?[...this.combatants.values()].filter(c=>c.id!==this.selfId&&c.alive&&c.team===this.opts.team)
        .sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
      :[];
    let spectatorIndex=spectatorTargets.findIndex(c=>c.id===this.spectatorTargetId);
    if(spectatorTargets.length&&spectatorIndex<0){
      const nearest=[...spectatorTargets].sort((a,b)=>
        Math.hypot(a.pos[0]-this.pos.x,a.pos[2]-this.pos.z)-Math.hypot(b.pos[0]-this.pos.x,b.pos[2]-this.pos.z))[0];
      this.spectatorTargetId=nearest.id;
      spectatorIndex=spectatorTargets.findIndex(c=>c.id===nearest.id);
    }
    const scoreboard: ScoreRow[] = [];
    if (this.opts.online) {
      for (const c of this.combatants.values()) {
        scoreboard.push({ id: c.id, name: c.name, team: c.team, kills: c.kills, deaths: c.deaths, score: c.score, isBot: c.isBot, isSelf: c.id === this.selfId, isBombCarrier: this.opts.mode==="searchdestroy"&&this.opts.team===this.searchDestroyState?.attackerTeam&&c.id===this.searchDestroyState?.bomb.carrierId });
      }
    } else {
      for (const c of this.combatants.values()) {
        scoreboard.push({ id: c.id, name: c.name, team: c.team, kills: c.kills, deaths: c.deaths, score: this.opts.mode === "killconfirmed" || this.opts.mode === "ctf" || this.opts.mode === "bounty" ? c.score : c.kills, isBot: c.isBot, isSelf: false, isBombCarrier: this.opts.mode==="searchdestroy"&&this.opts.team===this.searchDestroyState?.attackerTeam&&c.id===this.searchDestroyState?.bomb.carrierId });
      }
      scoreboard.push({ id: this.selfId, name: this.opts.playerName, team: this.opts.team as string, kills: this.kills, deaths: this.deaths,
        // Offline Hardpoint has no server objective clock, so this column shows
        // the same value the online board shows when nobody has held the hill.
        score: this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.opts.mode === "hardpoint" ? this.objectiveScoreSeconds : this.opts.mode === "bounty" ? this.bountyPoints : this.kills,
        isBot: false, isSelf: true, isBombCarrier: this.opts.mode==="searchdestroy"&&this.opts.team===this.searchDestroyState?.attackerTeam&&this.selfId===this.searchDestroyState?.bomb.carrierId });
    }
    scoreboard.sort((a, b) => b.score - a.score || b.kills - a.kills);
    const nearbyWeapon=[...this.droppedWeaponMeshes.entries()]
      .map(([id,mesh])=>({id,weaponId:String(mesh.userData.weaponId??""),distance:Math.hypot(this.pos.x-mesh.position.x,this.pos.z-mesh.position.z)}))
      .filter(drop=>drop.distance<=2.25).sort((a,b)=>a.distance-b.distance)[0];
    const nearbyDropLoadout=nearbyWeapon
      ?this.droppedWeaponMeshes.get(nearbyWeapon.id)?.userData.loadout as LoadoutWire|undefined:undefined;
    const nearbyPreset=FRONTIER_LOADOUTS.find(p=>p.id===nearbyDropLoadout?.frontierPresetId)??
      FRONTIER_LOADOUTS.find(p=>p.primary===nearbyDropLoadout?.weaponId&&p.secondary===nearbyDropLoadout?.secondaryWeaponId);
    const nearbyKitName=nearbyPreset?.name??(nearbyWeapon?.weaponId?weaponById(nearbyWeapon.weaponId).name:"weapon");
    const weaponPickupPrompt=this.opts.mode==="frontier"&&this.alive&&nearbyWeapon
      ?(this.opts.online?(nearbyKitName.toUpperCase()+" KIT · PRESS E TO PICK UP"):(nearbyKitName.toUpperCase()+" KIT · LOADOUT DROP")):undefined;
    const hardpointZones = this.opts.mode === "hardpoint" && this.hardpointState
      ? hardpointZonesForMap(this.map.id) : [];
    const activeHardpointZone = this.hardpointState
      ? hardpointZones[this.hardpointState.activeIndex] : undefined;
    const nextHardpointZone = this.hardpointState?.phase === "transition"
      ? hardpointZones[this.hardpointState.nextIndex] : undefined;
    const mechEnterAvailable=!this.mechActive&&this.alive&&this.opts.mode!=="gungame"&&
      !(this.opts.mode==="ctf"&&(this.ctfFlags.red.carrierId===this.selfId||this.ctfFlags.blue.carrierId===this.selfId))&&
      [...this.mechDrops.values()].some(d=>d.landed&&!d.enteredBy&&d.expiresAt>Date.now()&&
        Math.hypot(this.pos.x-d.pos[0],this.pos.z-d.pos[2])<=3.2);
    this.opts.onHud({
      combatThreats: this.visibleCombatThreats(),
      mechArmor:this.mechActive?.armor,
      mechArmorMax:this.mechActive?mechTuning(this.mechActive.moduleId).armor:undefined,
      mechMinigunAmmo:this.mechActive?.minigunAmmo,
      mechSecondaryAmmo:this.mechActive?.secondaryAmmo,
      mechSecondaryName:this.mechActive?(mechTuning(this.mechActive.moduleId).secondary==="swarm"?"Swarm-3":"Shotgun"):undefined,
      mechEnterAvailable,
      railChargePercent:this.weaponId==="wonder_phasebreaker"&&this.ammoInMag>0&&this.railChargeAt?Math.max(0,Math.min(100,Math.round((now-this.railChargeAt)/650*100))):undefined,
      chronoRecallMs:this.chronoAnchor?Math.max(0,this.chronoAnchor.expiresAt-Date.now()):undefined,
      health: Math.max(0, Math.round(this.health)),
      maxHealth: MAX_HEALTH,
      ammo: this.ammoInMag,
      magSize: this.eff.magSize,
      akimbo:this.isAkimboActive(),
      akimboLeftAmmo:this.isAkimboActive()?this.akimboAmmo.left:undefined,
      akimboRightAmmo:this.isAkimboActive()?this.akimboAmmo.right:undefined,
      akimboHandMagSize:this.isAkimboActive()?akimboHandCapacity(this.eff.magSize):undefined,
      heat: effectiveHeatConfig(weaponById(this.weaponId),this.getCurrentAttachments()) ? (this.heatStates.get(this.weaponId)?.heat ?? 0) : undefined,
      // The read-out is the heat track itself: one bar, one number.
      precisionCharge: this.weaponId==="rifle_electron"&&this.getCurrentAttachments().grip==="grip_precision_charge"?precisionChargeProgress(this.heatStates.get(this.weaponId)?.heat??0):undefined,
      precisionChargeCooldownMs: this.weaponId==="rifle_electron"&&this.getCurrentAttachments().grip==="grip_precision_charge"?Math.max(0,this.precisionChargeLockedUntil-now):undefined,
      precisionChargeReady: this.weaponId==="rifle_electron"&&this.getCurrentAttachments().grip==="grip_precision_charge"
        ? this.precisionChargeLockedUntil<=now && !(this.heatStates.get(this.weaponId)?.locked??false)
          && precisionChargeProgress(this.heatStates.get(this.weaponId)?.heat??0)>=1 : undefined,
      overheated: this.heatStates.get(this.weaponId)?.locked ?? false,
      boltCharges: usesBoltCharges(this.weaponId) ? this.boltCharges : undefined,
      knifeRechargeMs: isThrowingKnife(this.weaponId)?throwingKnifeRemainingMs(this.throwingKnifeState,now,this.opts.mode==="gungame"):undefined,
      meleeKnifeCharges: isThrowingKnife(this.meleeWeaponId)||isThrowingKnife(this.weaponId)?this.throwingKnifeState.charges:undefined,
      perkName: perkById(this.opts.loadout.perkId).name,
      scavengerFeedbackAt: this.scavengerFeedbackAt,
      scavengerAmmoGained: this.scavengerAmmoGained,
      scavengerPacksNearby: this.activePerkId === "scavenger"
        ? [...this.scavengerPickups.values()].filter(p =>
            Math.hypot(this.pos.x - p.pos[0], this.pos.z - p.pos[2]) <= 45).length : 0,
      matchEnding: this.matchFinishingLabel ?? undefined,
      quickMeleeAt: this.quickMeleeFeedbackAt,
      equipmentName: this.opts.mode === "gungame" || this.opts.mode === "frontier" ? undefined : equipmentById(this.opts.loadout.equipmentId).name,
      equipmentCharges: this.opts.mode === "gungame" || this.opts.mode === "frontier" ? 0 : this.equipmentCharges,
      equipmentRechargeMs:Math.max(0,this.equipmentNextRechargeAt-now),
      equipmentRechargeProgress:this.opts.mode==="gungame"||this.opts.mode==="frontier"?undefined:tacticianRechargeProgress(
        {charges:this.equipmentCharges,nextAt:this.equipmentNextRechargeAt},now,
        this.activePerkId,equipmentById(this.opts.loadout.equipmentId).charges),
      flashRemainingMs: Math.max(0,this.equipmentFlashUntil-now),
      taserRemainingMs: Math.max(0,this.equipmentAdsBlockedUntil-now),
      suppressionRemainingMs:Math.max(0,this.localSuppressionUntil-now),
      equipmentId: this.opts.mode === "gungame" || this.opts.mode === "frontier" ? undefined : equipmentById(this.opts.loadout.equipmentId).id,
      // Only attachments the player triggers with V belong in the V cluster.
      // The Flash Breacher (auto on ADS) and the Suppression System (passive)
      // deliberately have NO HUD entry: their state is read from the world —
      // the lamp's red/green light and the stun halo on a suppressed target.
      specialActionId:this.currentSpecialActionAttachment()??undefined,
      specialAttachmentName:this.specialAttachmentNames().join(" · ")||undefined,
      gungameAttachmentNames:this.opts.mode==="gungame"?this.gungameAttachmentNamesFor(this.weaponId):undefined,
      bountyTargetId:this.opts.mode==="bounty"?this.bountyState.targetId??undefined:undefined,
      bountyTargetName:this.opts.mode==="bounty"&&this.bountyState.targetId
        ?(this.bountyState.targetId===this.selfId?this.opts.playerName:this.combatants.get(this.bountyState.targetId)?.name):undefined,
      bountyValue:this.opts.mode==="bounty"?bountyValue(this.bountyState,now):undefined,
      bountyIsSelf:this.opts.mode==="bounty"&&this.bountyState.targetId===this.selfId,
      bountyScore:this.opts.mode==="bounty"?this.bountyPoints:undefined,
      bountyKillValue:this.opts.mode==="bounty"?markKillPoints(this.bountyState,Date.now()):undefined,
      gungameLauncherReport:(()=>{
        const watch=this.launcherShotWatch;
        if(this.opts.mode!=="gungame"||!watch)return undefined;
        const age=now-watch.at;
        if(age>LAUNCHER_REPORT_MS)return undefined;
        return {weapon:weaponById(watch.weaponId).name,confirmed:watch.confirmed,
          rejected:!watch.confirmed&&age>LAUNCHER_REPORT_SETTLE_MS};
      })(),
      // The cluster label IS the fire-mode text, which is what the user reads:
      // "Fan the Hammer", "Alt Fire", "Bayonet Charge". No separate SPECIAL tag.
      specialActionLabel:this.specialActionLabel()||undefined,
      specialMode:this.specialFireMode,
      specialAmmo:(()=>{const id=this.currentSpecialActionAttachment();return id==="barrel_mgl_falcon"||id==="barrel_smoke_launcher"?this.specialAmmoFor(this.weaponId,id):undefined;})(),
      flashBreacherRearmMs:this.getCurrentAttachments().barrel==="barrel_flash_breacher"
        ? Math.max(0,this.localSpecialFlashAt+FLASH_BREACHER_REARM_MS-now) : undefined,
      specialCooldownProgress:this.currentSpecialActionAttachment()==="grip_bayonet_charge"
        ? Math.max(0,Math.min(1,1-(this.localBayonetReadyAt-now)/BAYONET_CHARGE_COOLDOWN_MS)) : undefined,
      reloading: this.reloading,
      weaponName: weaponById(this.weaponId).name,
      weaponId: this.weaponId,
      alive: this.alive,
      respawnIn: this.alive ? 0 : this.opts.mode==="searchdestroy" ? -1 : Math.max(0, Math.ceil((this.respawnAt - now) / 1000)),
      respawnReady: !this.alive && this.respawnReady,
      kills: this.kills,
      deaths: this.deaths,
      score: this.opts.online
        ? (this.opts.mode === "hardpoint" ? this.objectiveScoreSeconds
          : this.combatants.get(this.selfId)?.score ?? (this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.kills))
        // Hardpoint is server-authored (its standings carry objective seconds),
        // so a local match has no separate objective tally to show.
        : (this.opts.mode === "hardpoint" ? 0
          : this.opts.mode === "ctf" ? this.ctfCaptures : this.opts.mode === "killconfirmed" ? this.confirmations + (this.denialScoreEnabled ? this.denials : 0) : this.kills),
      teamScores: this.teamScores,
      teamAlive:{red:[...this.combatants.values()].filter(c=>c.alive&&c.team==="red").length+(this.alive&&this.opts.team==="red"&&!this.combatants.has(this.selfId)?1:0),blue:[...this.combatants.values()].filter(c=>c.alive&&c.team==="blue").length+(this.alive&&this.opts.team==="blue"&&!this.combatants.has(this.selfId)?1:0)},
      playerTeam: this.opts.team as string,
      ctfFlags: this.opts.mode === "ctf" ? this.ctfFlags : undefined,
      hardpoint: this.hardpointState,
      searchDestroy: this.searchDestroyState,
      searchDestroyCarrierAlert:this.searchDestroyState?.phase==="preparation"&&
        this.searchDestroyState.bomb.status==="carried"&&this.searchDestroyState.bomb.carrierId===this.selfId,
       searchDestroyRoundNotice:this.searchDestroyRoundNotice,
       // Shared with the HUD and the tests: one rule decides what the prompt
       // says and how far the hold has gone (plant AND defuse).
       searchDestroyInteraction:searchDestroyInteractionFor({
         state:this.searchDestroyState,team:this.opts.team as string,selfId:this.selfId,
         pos:[this.pos.x,this.pos.y,this.pos.z],alive:this.alive,
         sites:searchDestroySitesForMap(this.map.id,this.map.size),now:Date.now(),
       }),
      searchDestroyCarrierName: this.searchDestroyState?.bomb.status==="carried"&&
        this.opts.team===this.searchDestroyState.attackerTeam&&this.searchDestroyState.bomb.carrierId
          ? this.combatants.get(this.searchDestroyState.bomb.carrierId)?.name : undefined,
      isBombCarrier: this.searchDestroyState?.phase==="live"&&
        this.searchDestroyState.bomb.status==="carried"&&this.searchDestroyState.bomb.carrierId===this.selfId,
      searchDestroyBombDistance: this.searchDestroyState?.bomb.status==="dropped"
        ? Math.round(Math.hypot(this.pos.x-this.searchDestroyState.bomb.pos[0],this.pos.z-this.searchDestroyState.bomb.pos[2]))
        : undefined,
      frontierAmmoRemaining: this.frontierAmmoRemaining,
      weaponPickupPrompt,
      orbitalKillsRequired:reactorObjective(this.map)?.killsRequired,
      orbitalCharge:reactorObjective(this.map)?this.orbitalCharge:undefined,
      orbitalReaper:reactorObjective(this.map)?this.orbitalWeaponActive:undefined,
      orbitalWarning,
      mapEvent:this.map.id==="floodgate"
        ?(this.opts.online&&this.floodgateServerRulesVersion!==6
          ?{phase:"warning" as const,label:"FLOODGATE SERVER OUTDATED · redeploy to enable flood event",secondsLeft:0}
          :undefined)
        :this.map.id==="whiteout_depot"?whiteoutWeatherStatus(this.environmentTime):undefined,
      ctfOvertime: this.opts.mode === "ctf" ? this.ctfOvertime : undefined,
      ctfFlagResetMs: this.opts.mode === "ctf" ? this.ctfResetDurationMs : undefined,
      ctfCarrying: this.opts.mode === "ctf" &&
        (this.ctfFlags.red.carrierId === this.selfId || this.ctfFlags.blue.carrierId === this.selfId),
      ctfNotice: this.ctfNotice,
      ctfZoneError: orbitalWarning ?? (this.opts.mode === "ctf" && this.opts.online && !this.ctfRulesVerified
        ? "Multiplayer server has outdated CTF scoring rules. Restart/update the game server."
        : this.opts.mode === "ctf" && (this.opts.team === "red" || this.opts.team === "blue") &&
          (this.ctfFlags.red.carrierId === this.selfId || this.ctfFlags.blue.carrierId === this.selfId) &&
          ctfWithin([this.pos.x,this.pos.y,this.pos.z],this.ctfBases[this.opts.team],teamObjective(this.map,"capture_zone",this.opts.team)?.radius??4.7,teamObjective(this.map,"capture_zone",this.opts.team)?.verticalTolerance??3) &&
          !flagAtHome(this.ctfFlags[this.opts.team])
          ? "RETURN YOUR STOLEN OR DROPPED FLAG BEFORE SCORING" : undefined),
      scoreLimit: this.scoreLimit,
      timeLimitSec: this.configuredTimeLimitSec,
      confirmations: this.confirmations,
      denials: this.denials,
      denialScoreEnabled: this.denialScoreEnabled,
      tagNotice: this.tagNotice,
      timeLeft: Math.max(0, Math.ceil(this.timeLeft)),
      unlimitedTime: !this.hasTimeLimit || (this.opts.mode === "ctf" && this.ctfOvertime),
      elapsedSeconds: Math.max(0,Math.floor(this.elapsedSeconds)),
      scoreboard,
      killFeed: this.killFeed,
      lastDeath: this.lastDeath,
      spectatorTargetName:spectatorIndex>=0?spectatorTargets[spectatorIndex].name:undefined,
      spectatorTargetHealth:spectatorIndex>=0?spectatorTargets[spectatorIndex].health:undefined,
      spectatorTargetMaxHealth:spectatorIndex>=0?MAX_HEALTH:undefined,
      spectatorTargetWeaponId:spectatorIndex>=0?spectatorTargets[spectatorIndex].weaponId:undefined,
      spectatorTargetAmmo:spectatorIndex>=0?spectatorTargets[spectatorIndex].ai?.ammoInMag:undefined,
      spectatorTargetIndex:spectatorIndex>=0?spectatorIndex+1:undefined,
      spectatorTargetCount:spectatorTargets.length,
      lastElimination: this.lastElimination,
      hitMarker: this.hitMarkerAt,
      headshotMarker: this.headshotMarkerAt,  // Round 20g: headshot marker
      damageFlash: this.damageFlashAt,
      riotShieldHitFlash:this.riotShieldHitFlashAt,
      pointerLocked: this.pointerLocked || (this.controllerActive&&!this.inputSuspended),
      controllerScoreboard: this.controllerActive&&!this.inputSuspended&&!!this.controllerButtons[8],
      ping: this.ping,
      killstreak: this.lastKillstreak ?? undefined,
      damageDir: this.lastDamageDir ?? undefined,
      damageDirAt: this.lastDamageDirAt,
      mapName: this.map.name,
      radar: {
        size: this.map.size, playerX: this.pos.x, playerZ: this.pos.z, yaw: this.yaw,
        hardpoint: activeHardpointZone ? {
          x: radarToPercent(activeHardpointZone.pos[0], this.map.size),
          z: radarToPercent(activeHardpointZone.pos[2], this.map.size),
          owner: this.hardpointState?.owner,
          nextX: nextHardpointZone ? radarToPercent(nextHardpointZone.pos[0], this.map.size) : undefined,
          nextZ: nextHardpointZone ? radarToPercent(nextHardpointZone.pos[2], this.map.size) : undefined,
        } : undefined,
        regions:this.map.regions?.length ? regionRectangles(this.map.regions).map(r=>({
          x:radarToPercent(r.x-r.w/2,this.map.size),z:radarToPercent(r.z-r.d/2,this.map.size),
          w:r.w/(2*this.map.size)*100,h:r.d/(2*this.map.size)*100,
        })) : undefined,
        lava: this.map.environment?.filter(o => o.type === "lava").map(o => ({
          x: radarToPercent(o.pos[0] - o.size[0], this.map.size),
          z: radarToPercent(o.pos[2] - o.size[2], this.map.size),
          w: o.size[0] / this.map.size * 100,
          h: o.size[2] / this.map.size * 100,
        })),
        cover: this.map.cover.filter(c => c.kind !== "accent" && c.kind !== "stair").slice(0, 100).map(c => ({
          x: radarToPercent(c.pos[0] - c.size[0], this.map.size),
          z: radarToPercent(c.pos[2] - c.size[2], this.map.size),
          w: Math.max(0.5, c.size[0] / this.map.size * 100),
          h: Math.max(0.5, c.size[2] / this.map.size * 100),
        })),
        markers: [
          ...[...this.combatants.values()].filter(c => c.alive && !c.isSelf &&
            friendlyOnRadar(this.opts.mode, this.opts.team, c.team)).map(c =>
              ({ id: c.id, x: radarToPercent(c.pos[0], this.map.size), z: radarToPercent(c.pos[2], this.map.size), kind: "ally" as const })),
          ...[...this.radarPings.entries()].flatMap(([id, p]) => {
            const c = this.combatants.get(id);
            // A gunshot authorizes a temporary reveal, not permanent visibility.
            // Position comes from the combatant's current server snapshot (online)
            // or simulation state (offline), and follows movement while revealed.
            if (!c || id === this.selfId || friendlyOnRadar(this.opts.mode, this.opts.team, c.team)) return [];
            const current = trackedRadarPosition(radarNow, p.expiresAt, {
              x: c.pos[0], z: c.pos[2], alive: c.alive,
            });
            if (!current) return [];
            return [{ id, x: radarToPercent(current.x, this.map.size), z: radarToPercent(current.z, this.map.size), kind: "fire" as const }];
          }),
        ],
      },
      aiming: this.aiming,
      sightType: weaponById(this.weaponId).category === "melee" ? "iron" : this.sightDef.type,
      sightAttachmentId: this.getCurrentAttachments().sight,
      aimDistanceMeters: this.measureRangefinderDistance(),
      adsProgress: weaponById(this.weaponId).category === "melee" ? 0 : this.adsProgress,
      // `scoped` is true only when the player is meaningfully ADS-ing with a
      // sniper-class weapon (adsProgress past ~50% so the scope has actually
      // reached the eye). This drives the dedicated sniper-scope HUD overlay.
      scoped: this.aiming && this.adsProgress > 0.5 && weaponById(this.weaponId).category === "sniper" && this.sightDef.zoom > 1,
      // Round 20h: Local player spawn protection (for first-person shield overlay).
      selfSpawnProtected: this.selfSpawnProtectedUntil > Date.now(),
      // Crosshair reflects both inherent hipfire inaccuracy and accumulated
      // firing/movement bloom. High-spread weapons no longer show a misleading
      // pin-point reticle just because the player is standing still.
      spreadFactor: Math.min(2, this.currentSpread + Math.min(2,
        (weaponById(this.weaponId).category === "shotgun" && !weaponById(this.weaponId).wonder && (this.eff.pellets ?? 1) > 1
          ? shotgunConeRadians({...this.eff,spread:this.eff.spread*
              (isTaserAdsBlocked(this.equipmentAdsBlockedUntil,now)?TASER_HIPFIRE_SPREAD_MULTIPLIER:1)},this.aiming)
          : shotSpread(this.eff, weaponById(this.weaponId).category, this.aiming, 0, this.shotBloom, true)) / 0.12
      ) * (this.aiming ? 0.12 : 0.8)),
      // Sprinting flag (HUD shows sprint indicator + tighter weapon-sway logic).
      sprinting: this.sprinting,
      // Health-regen cooldown in ms (0 = regen active; >0 = ms until regen starts).
      regenCooldownMs: this.alive && this.health < MAX_HEALTH
        ? Math.max(0, regenDelayMs(this.activePerkId) - (now - this.lastDamageAt))
        : 0,
      // Sprint stamina (0..100) + regen cooldown (0 = regen active; >0 = ms until regen starts).
      stamina: Math.round(this.stamina),
      staminaCooldownMs: !this.sprinting && this.stamina < 100
        ? Math.max(0, SPRINT_STAMINA.regenerationDelayMs - (now - this.lastSprintAt))
        : 0,
      // Equipped weapon slot + per-slot weapon names (for the HUD slot strip).
      weaponSlot: this.currentSlot,
      primaryName: this.opts.loadout.emptyPrimary ? "Empty" : weaponById(this.primaryWeaponId).name,
      emptyPrimary: this.opts.mode==="frontier"&&!!this.opts.loadout.emptyPrimary,
      secondaryName: weaponById(this.secondaryWeaponId).name,
      meleeName: weaponById(this.meleeWeaponId).name,
      ...(this.wonderWeaponId ? {wonderName:weaponById(this.wonderWeaponId).name,wonderWeaponId:this.wonderWeaponId} : {}),
      primaryWeaponId: this.primaryWeaponId,
      secondaryWeaponId: this.secondaryWeaponId,
      meleeWeaponId: this.meleeWeaponId,
      ...(this.wonderWeaponId===RIOT_SHIELD_ID ? {
        wonderShieldHp:this.riotShieldHp,
        wonderShieldRechargeMs:riotShieldCooldownMs(this.riotShieldHp,this.riotShieldReadyAt,now),
      }:{}),
      ...(this.wonderWeaponId && usesWonderCharges(weaponById(this.wonderWeaponId)) ? {
        wonderCharges:this.wonderStates.get(this.wonderWeaponId)?.charges??0,
        wonderChargeMax:weaponById(this.wonderWeaponId).wonder!.maxCharges,
        wonderSlotCooldownMs:wonderCooldownMs(this.ensureWonderState(this.wonderWeaponId,weaponById(this.wonderWeaponId).wonder!,now),
          {...weaponById(this.wonderWeaponId).wonder!,rechargeMs:weaponById(this.wonderWeaponId).wonder!.rechargeMs*wonderModuleEffects(this.wonderWeaponId,this.wonderModuleId).rechargeMul},now),
        wonderSlotChargeTotalMs:weaponById(this.wonderWeaponId).wonder!.rechargeMs*wonderModuleEffects(this.wonderWeaponId,this.wonderModuleId).rechargeMul,
      }:{}),
      ...(this.weaponId === "wonder_turret" ? {
        turretDeployPending: this.turretDeployPending,
        turretDeployFailed: this.turretDeployFailedAt > 0 && now - this.turretDeployFailedAt < 2000,
      } : {}),
      ...(this.weaponId===RIOT_SHIELD_ID?{riotShieldHp:this.riotShieldHp,riotShieldRaised:this.shieldRaised(),riotShieldRechargeMs:riotShieldCooldownMs(this.riotShieldHp,this.riotShieldReadyAt,now)}:{}),
      ...(usesWonderCharges(weaponById(this.weaponId)) ? { wonderRechargeMs: wonderCooldownMs(this.ensureWonderState(this.weaponId,weaponById(this.weaponId).wonder!,now), weaponById(this.weaponId).wonder!, now) } : {}),
      ...(this.opts.mode === "survival" ? {
        survivalSpecialistHints:[...new Set([...this.combatants.values()].filter(c=>c.alive&&c.survivalRole).map(c=>c.survivalRole!))].map(role=>SURVIVAL_ROLE_INFO[role].label+": "+SURVIVAL_ROLE_INFO[role].hint),
        survivalObjective:this.survivalObjective,
        survivalObjectiveHint:this.survivalObjective&&!this.survivalObjective.complete
          ?survivalObjectiveText(this.survivalObjective)+" · "+Math.round(Math.hypot(
            survivalObjectiveSite(this.survivalObjective)[0]-this.pos.x,
            survivalObjectiveSite(this.survivalObjective)[1]-this.pos.y,
            survivalObjectiveSite(this.survivalObjective)[2]-this.pos.z))+"m to marker":undefined,
        operation:this.operation,
        operationNotice:this.operationNotice,
        ...(this.operation ? (()=>{
          const target=operationTarget(this.operation!,this.map),intel=operationSite(this.map,operationById(this.operation.missionId)!.optionalObjective.site);
          return {operationIntel:{x:radarToPercent(intel[0],this.map.size),z:radarToPercent(intel[2],this.map.size)},
            operationWaypoint:target ? {x:radarToPercent(target[0],this.map.size),z:radarToPercent(target[2],this.map.size),distance:Math.hypot(target[0]-this.pos.x,target[2]-this.pos.z),
              angle:Math.atan2(-(target[0]-this.pos.x),-(target[2]-this.pos.z))-this.yaw,vertical:target[1]-this.pos.y}:undefined};
        })():{}),
        survivalWave: this.survivalWave,
        survivalTier: this.survivalTier,
        survivalUpgradeOffer:this.survivalUpgradeOffer,
        survivalPaused:this.opts.online?this.survivalServerPaused:(this.survivalMenuPaused||!!this.survivalUpgradeOffer),
        survivalUpgradePendingCount:this.opts.online?this.survivalUpgradePendingCount:(this.survivalUpgradeOffer?1:0),
        survivalUpgradeSecondsLeft:this.survivalUpgradeSecondsLeft,
        survivalUpgradeRanks:this.survivalUpgradeRanks,
        survivalPlayerRanks:this.opts.online
          ?this.survivalPlayerRanks
          :{[this.selfId]:this.survivalUpgradeRanks},
        survivalDownedLeft:this.survivalDownedUntil>0
          ?Math.ceil(Math.max(0,(this.survivalDownedUntil-
            (this.opts.online?Date.now():performance.now()))/1000))
          :undefined,
        survivalModifierNames: survivalWaveMutators(this.survivalTier,this.survivalWave).names,
        survivalBossWave: survivalWaveMutators(this.survivalTier,this.survivalWave).boss,
        survivalEnemiesLeft: this.survivalEnemiesLeft,
        survivalReinforcements: this.survivalReinforcements,
        survivalMaxReinforcements: this.survivalMaxReinforcements,
        survivalDowned: this.survivalDowned,
        survivalWaitingForWave: this.opts.online && !this.alive && !this.matchEnded &&
          this.lastDeath?.weaponId === LAVA_DEATH_SOURCE,
        survivalPrepLeft: Math.max(0, Math.ceil(this.survivalPrepLeft)),
        survivalWaveActive: this.survivalWaveActive,
        // Round 18-b: wave banner timestamp (ms since page load). The HUD shows
        // a "WAVE N — X enemies incoming" banner for ~3.5s after this timestamp.
        survivalWaveBannerAt: this.survivalWaveBannerAt,
      } : {}),
      ...(this.opts.mode === "gungame" ? {
        gungameIndex: this.gungameIndex,
        gungameTotal: this.gungameWeapons.length,
        gungameWeapons: this.gungameWeapons,
      } : {}),
      // Pre-match countdown (0 when not counting down). The HUD shows a big
      // centered number while this is > 0.
      preMatchCountdown: Math.max(0, Math.ceil(this.preMatchCountdown)),
    });
  }

  // ---- helpers ----
  private clamp(pos: Vec3): Vec3 {
    const lim = this.map.size - 1;
    return [Math.max(-lim, Math.min(lim, pos[0])), Math.max(0, pos[1]), Math.max(-lim, Math.min(lim, pos[2]))];
  }
  // Bug 1 fix: apply the SAME cover collision logic that the player uses in
  // updateMovement to a bot's XZ position. `currentY` is the bot's feet Y at
  // the moment of the collision check (used for step-up test). Returns a new
  // Vec3 with X/Z pushed out of any blocking cover box along the axis of
  // least overlap. Used by both the engage and wander code paths in updateBotAI.
  //
  // ROBUSTNESS (Task 16-a): does 6 iterative resolution passes so a bot pushed
  // out of one box isn't pushed INTO an adjacent box. Dense maps (and the
  // upcoming density increase in Task 16-b) create clusters of adjacent boxes
  // where 3 passes could leave residual overlap. Also explicitly skips
  // "accent" and "stair" kind boxes (decorative / walkable) — only "solid",
  // "cover", and "platform" block horizontal movement. This matches the
  // player's collision behaviour (which also doesn't filter by kind but the
  // step-up + above/below checks handle platforms correctly).
  //
  // TUNNELING DEFENSE-IN-DEPTH: if a bot tunneled THROUGH a thin wall during a
  // fast frame (despite the tightened SUBSTEP=0.15 + botMoveBlocked probe), the
  // `Math.sign(out[0] - b.cx)` push-out could point to the WRONG side (the far
  // side), embedding the bot past the box edge. As a safety net, clamp the
  // result so the bot never ends up more than `b.hx + r + 0.1` from the box
  // center on the pushed axis — bounds the worst case so a wrong sign can't
  // fling the bot deep into another wall. The primary tunneling defence is the
  // substep + botMoveBlocked (which we've tightened); this clamp is just
  // insurance for the rare edge case where multiple boxes interact and a wrong
  // sign would compound.
  private collideBots(pos: Vec3, currentY: number): Vec3 {
    return resolveBotOverlap(this.coverNear(pos[0],pos[2],3), pos, currentY);
  }

  // Soft bot-vs-bot (and bot-vs-player) separation. After the cover push-out,
  // nudge the bot away from any other combatant that's too close on the XZ plane.
  // Uses a gentle lerp (* 0.5) so the push is soft — over successive frames, two
  // stacked bots move apart smoothly instead of snapping. This prevents doorway
  // jams and the ugly "two bots occupying the same point" stack.
  //
  // "Other combatants" = all other `this.combatants` (alive) PLUS the local
  // player at `this.pos` (only if `this.alive`). Dead combatants and combatants
  // on a different Y level (different floor — `|dY| > PLAYER_HEIGHT * 0.8`) are
  // skipped. The player is pushed ONLY on the bot's side — we don't mutate
  // `this.pos` (the player's own collision handles their side).
  private separateBots(bot: Combatant, currentY: number): void {
    const minDist = this.opts.mode === "ctf" ? 3.1 : 2 * PLAYER_RADIUS + 0.2;
    const minDistSq = minDist * minDist;
    const yTol = PLAYER_HEIGHT * 0.8;
    const others: { pos: Vec3; alive: boolean }[] = [];
    // Include the maximum possible accumulated push of this ordered pass.
    // Dense crowds retain the original solver's behavior as well as its order.
    const radius=minDist*(1+(this.combatants.size+1)/4);
    const neighbors=this.actorIndex.size?this.actorIndex.near(bot.pos[0],bot.pos[2],radius):this.combatants.values();
    for (const c of neighbors) {
      if (c.id === bot.id) continue;
      others.push({ pos: c.pos, alive: c.alive });
    }
    if (this.alive) others.push({ pos: [this.pos.x, this.pos.y, this.pos.z], alive: true });
    for (const o of others) {
      if (!o.alive) continue;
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
      if (!blocksBotMotion(this.coverAlong(before,after,2), before, after, currentY)) {
        bot.pos = after;
      }
    }
  }

  // Pre-movement collision probe: returns true if moving from `from` to `to`
  // (XZ only) would put the bot inside any blocking cover box. Used to gate
  // bot movement so they don't even STEP into a wall (prevents the visual
  // "bot clips into wall then pops out" flicker, and prevents tunneling at
  // high speeds). The check is conservative — it samples the destination only.
  private botMoveBlocked(from: Vec3, to: Vec3, currentY: number): boolean {
    const cover = this.coverAlong(from, to, 2);
    return blocksBotMotion(cover, from, to, currentY) ||
      botEntersHazard(cover, this.map.environment, from, to, this.environmentTime);
  }
  private lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
  private dirFromYawPitch(yaw: number, pitch: number): Vec3 {
    const cp = Math.cos(pitch);
    return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
  }
  private normalize(v: Vec3): Vec3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  private add(a: Vec3, b: Vec3): Vec3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  private randSpread(s: number): Vec3 { return [(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s]; }

  dispose() {
    this.inputAbort?.abort();
    this.clearBountyMarker();
    this.clearMechCockpit();
    for(const f of this.ripperFlights){
      f.group.removeFromParent();
      f.group.traverse(o=>{if(o instanceof THREE.Mesh){
        o.geometry.dispose();(o.material as THREE.Material).dispose();
      }});
    }
    this.ripperFlights=[];
    for(const f of this.radialShockwaves){
      f.mesh.removeFromParent();f.mesh.geometry.dispose();(f.mesh.material as THREE.Material).dispose();
    }
    this.radialShockwaves=[];
    for(const fx of this.frozenFx.values()){
      fx.removeFromParent();fx.traverse(o=>{if(o instanceof THREE.Mesh){
        o.geometry.dispose();(o.material as THREE.Material).dispose();
      }});
    }
    this.frozenFx.clear();this.frozenUntil.clear();
    for(const id of [...this.mechDrops.keys()])this.removeMechDrop(id);
    for(const id of [...this.phantomDecoys.keys()])this.clearPhantom(id);
    for(const id of [...this.harbingerDrones.keys()])this.removeHarbinger(id);
    if(this.operationEscortMesh){
      this.operationEscortMesh.removeFromParent();
      this.operationEscortMesh.traverse(o=>{if(o instanceof THREE.Mesh){
        o.geometry.dispose();for(const material of Array.isArray(o.material)?o.material:[o.material])material.dispose();
      }});
      this.operationEscortMesh=undefined;this.operationEscortPayload="";
    }
    for(const group of this.operationBeacons){
      group.removeFromParent();group.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
      ((group.children[0] as THREE.Mesh).material as THREE.Material).dispose();
    }
    this.operationBeacons=[];
    if(this.chronoMarker){this.chronoMarker.removeFromParent();this.chronoMarker.geometry.dispose();(this.chronoMarker.material as THREE.Material).dispose();this.chronoMarker=null;}
    for(const fx of this.wonderVisualFx)fx.dispose();
    this.wonderVisualFx=[];
    if (this.finaleTimer) { clearTimeout(this.finaleTimer); this.finaleTimer = null; }
    for (const id of [...this.poisonBubbles.keys()]) this.updatePoisonVisual(id, [0, 0, 0], null, 0);
    for(const id of [...this.tacticalStatusVisuals.keys()])this.removeTacticalStatusVisual(id);
    for(const fx of this.tacticalBlastRings){
      this.scene.remove(fx.mesh);fx.mesh.geometry.dispose();(fx.mesh.material as THREE.Material).dispose();
    }
    this.tacticalBlastRings=[];
    for (const id of [...this.kcTags.keys()]) this.removeKillConfirmedTag(id);
    this.disposed = true;
    for (const id of [...this.deathBombs.keys()]) this.removeDeathBomb(id);
    for (const id of [...this.bulletSpitters.keys()]) this.removeBulletSpitter(id);
    for (const id of [...this.gravityWells.keys()]) this.removeGravityWell(id);
    // Leaving during a throw must not retain its geometry/materials in WebGL.
    for(const knife of this.thrownKnives){
      this.scene.remove(knife.mesh);
      knife.mesh.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
    }
    this.thrownKnives=[];
    for(const mesh of this.rangeSignMeshes){
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      const material=mesh.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
    this.rangeSignMeshes=[];
    for(const item of this.ballisticParticles){
      this.scene.remove(item.mesh);item.mesh.geometry.dispose();(item.mesh.material as THREE.Material).dispose();
    }
    this.ballisticParticles=[];
    for(const id of [...this.ballisticDecals.keys()])this.hideBrokenBallisticCover(id);
    this.ballisticMeshes.clear();this.ballisticOriginals.clear();
    cancelAnimationFrame(this.raf);
    for (const handle of this.trackedRafs) cancelAnimationFrame(handle);
    this.trackedRafs.clear();
    this.offlinePoisonDots = [];
    this.timer.dispose();
    window.removeEventListener("resize", this.onResize);
    for (const cleanup of this.socketCleanup.splice(0)) cleanup();
    if (this.socket && !this.opts.roomConnect) this.socket.disconnect();
    if(this.equipmentPreviewLine){
      this.scene.remove(this.equipmentPreviewLine);
      this.equipmentPreviewLine.geometry.dispose();
      (this.equipmentPreviewLine.material as THREE.Material).dispose();
      this.equipmentPreviewLine=null;
    }
    // Clean up the laser indicator meshes (if any)
    if (this.laserBeam) { this.scene.remove(this.laserBeam); (this.laserBeam.geometry as THREE.BufferGeometry).dispose(); (this.laserBeam.material as THREE.Material).dispose(); this.laserBeam = null; }
    if (this.laserDot) { this.scene.remove(this.laserDot); (this.laserDot.geometry as THREE.BufferGeometry).dispose(); (this.laserDot.material as THREE.Material).dispose(); this.laserDot = null; }
    if(this.akimboLeftLaserBeam){
      this.scene.remove(this.akimboLeftLaserBeam);
      this.akimboLeftLaserBeam.geometry.dispose();
      (this.akimboLeftLaserBeam.material as THREE.Material).dispose();
      this.akimboLeftLaserBeam=null;
    }
    if(this.akimboLeftLaserDot){
      this.scene.remove(this.akimboLeftLaserDot);
      this.akimboLeftLaserDot.geometry.dispose();
      (this.akimboLeftLaserDot.material as THREE.Material).dispose();
      this.akimboLeftLaserDot=null;
    }
    for (const g of this.environmentMeshes.values()) {
      this.scene.remove(g);
      g.traverse(child => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    }
    this.environmentMeshes.clear();
    for(const cloud of this.specialSmokeVisuals.values()){this.scene.remove(cloud.group);cloud.group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const m=o.material;if(Array.isArray(m))m.forEach(x=>x.dispose());else m.dispose();}});}
    this.specialSmokeVisuals.clear();
    for(const flight of this.specialGrenadeFlights){this.scene.remove(flight.mesh);flight.mesh.geometry.dispose();(flight.mesh.material as THREE.Material).dispose();}
    this.specialGrenadeFlights.length=0;
    for (const id of [...this.scavengerPickups.keys()]) this.removeScavengerPickup(id);
    // Recoverable bolt meshes are owned by this engine instance.
    for (const id of [...this.boltPickups.keys()]) this.removeBoltPickup(id);
    // Dispose the sound system (closes the AudioContext).
    this.remoteFootsteps.clear();
    this.clearFirstPersonRig();
    if (this.quickMeleeModel) {
      this.camera.remove(this.quickMeleeModel);
      this.quickMeleeModel.traverse(obj => { if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }});
      this.quickMeleeModel = null;
    }
    this.fpHandMat.dispose(); this.fpCuffMat.dispose();
    this.sound.dispose();
    for(const id of [...this.clusterVolleys.keys()])this.removeClusterVolley(id);
    if(this.riotShieldModel)this.disposeRiotModel(this.riotShieldModel);
    this.weaponAudio.dispose();
    this.explosionEffects?.dispose();
    this.worldLightBudget?.dispose();
    if(this.gardenMaterial){
      this.gardenMaterial.map?.dispose();this.gardenMaterial.bumpMap?.dispose();
      this.gardenMaterial.dispose();
      this.gardenMaterial=null;
    }
    for(const m of this.propSurfaceMaterials.values()){m.map?.dispose();m.bumpMap?.dispose();m.dispose();}
    this.propSurfaceMaterials.clear();
    if(this.surfaceMaterials){
      for(const m of Object.values(this.surfaceMaterials)){
        m.map?.dispose();m.bumpMap?.dispose();
        m.dispose();
      }
      this.surfaceMaterials=null;
    }
    this.nvgScopePass?.dispose();
    this.nvgScopePass = null;
    // Safety sweep: dispose any remaining GPU geometries/materials/textures
    // still attached to the scene graph (map walls, combatants, decals, props).
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const anyObj = obj as unknown as {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      if (anyObj.geometry && !disposedGeoms.has(anyObj.geometry)) {
        disposedGeoms.add(anyObj.geometry);
        anyObj.geometry.dispose();
      }
      if (anyObj.material) {
        const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
        for (const m of mats) {
          if (!m || disposedMats.has(m)) continue;
          disposedMats.add(m);
          for (const value of Object.values(m as unknown as Record<string, unknown>)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          m.dispose();
        }
      }
    });
    this.scene.clear();
    this.renderer.dispose();
    // Promptly free the graphics context between matches and dev remounts.
    this.renderer.forceContextLoss();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (document.pointerLockElement) document.exitPointerLock();
  }
}

// Re-export for callers that want the map list (e.g. UI)
export { MAP_LIST };
