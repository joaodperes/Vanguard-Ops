/** The equipped weapon, as one value instead of four loose fields.
 *
 * Reported (round 26 follow-up): "why have these sorts of issues been specific
 * to Gun Game?" Because Gun Game was the one mode that changed the equipped
 * weapon *without* going through the loadout/swap path, and it did it in five
 * different places, each copying a different subset of "equipped":
 *
 *   - weaponId + eff + sightDef, from the progression list, in the constructor,
 *     in the matchStarted sync, in the gungameProgress S2C and in the offline
 *     tier advance;
 *   - nothing reset the per-weapon runtime state (alternate-fire mode, bolt
 *     chamber, burst timers, reload flags), which is exactly why a launcher or a
 *     crossbow tier could arrive "in your hands but doing nothing".
 *
 * `FPSEngine.equipWeapon()` is now the single writer, and this module is what it
 * writes: id, effective stats, resolved sight and magazine, plus the attachment
 * map they came from. Anything that needs to know what the player is holding
 * reads the value, not a bag of fields that can disagree.
 */
import {
  computeEffectiveStats, sightDefForType, weaponById,
  type AttachmentSlot, type EffectiveStats, type SightDef,
} from "./game-data";
import { isThrowingKnife } from "./throwing-knives";

export type EquippedSlot = "primary" | "secondary" | "melee" | "wonder";

export type AttachmentMap = Record<AttachmentSlot, string | null>;

export const NO_ATTACHMENTS: Readonly<AttachmentMap> = Object.freeze({
  sight: null, barrel: null, grip: null, magazine: null,
});

/** Normalize any partial/legacy attachment map into a complete one. */
export function attachmentMap(atts?: Partial<AttachmentMap> | null): AttachmentMap {
  return {
    sight: atts?.sight ?? null, barrel: atts?.barrel ?? null,
    grip: atts?.grip ?? null, magazine: atts?.magazine ?? null,
  };
}

export interface EquippedWeapon {
  id: string;
  eff: EffectiveStats;
  sight: SightDef;
  ammoInMag: number;
  /** Which slot the weapon came from. Gun Game's tier is a primary. */
  slot: EquippedSlot;
  /** The attachments `eff` was resolved from, kept so nothing has to re-derive them. */
  attachments: AttachmentMap;
}

export interface EquippedWeaponInput {
  id: string;
  attachments?: Partial<AttachmentMap> | null;
  /** Rounds in the magazine. Defaults to a full magazine. */
  ammoInMag?: number;
  slot?: EquippedSlot;
}

/** Build the value for one weapon. The only place effective stats are derived. */
export function equippedWeapon(input: EquippedWeaponInput): EquippedWeapon {
  const attachments = attachmentMap(input.attachments);
  const eff = computeEffectiveStats(weaponById(input.id), attachments);
  return {
    id: input.id,
    eff,
    sight: sightDefForType(eff.sightType),
    ammoInMag: Math.max(0, input.ammoInMag ?? eff.magSize),
    slot: input.slot ?? "primary",
    attachments,
  };
}

/**
 * Per-weapon runtime state that an equip must clear.
 *
 * This is the list the launcher and crossbow reports came from. Every entry is a
 * field on FPSEngine that belongs to *one weapon's* mechanic and is meaningless
 * — or actively harmful — once a different weapon is in the player's hands. A
 * tier change that skipped them left the trigger doing the previous weapon's
 * thing: the RL-7 fired "nothing" because `specialFireMode` was still set from
 * the MGL, and the crossbow's bolt chamber stayed empty.
 *
 * `resetWeaponRuntime()` clears exactly these names, and
 * `tests/equip-funnel.test.ts` fails if one is added here without being cleared
 * there (or if a new one appears in the engine and is never reset).
 */
export const WEAPON_RUNTIME_RESET_FIELDS: readonly string[] = Object.freeze([
  "specialFireMode",       // MGL / smoke alt-fire toggle
  "burstShotsLeft",        // in-flight burst
  "fanHammerBurstActive",
  "burstNextAt",
  "burstEndsAt",
  "reloading",             // the outgoing weapon's reload
  "reloadEndsAt",
  "reloadStartedAt",
  "boltActionUntil",       // Hunting Rifle chamber cycle
  "railChargeAt",          // Phasebreaker rail wind-up
  "railShotLocked",
  "precisionChargeStartedAt", // Electron charge clock belongs to the equipped emitter
  "precisionChargeLockedUntil",
]);

/** A crossbow is only ever loaded when its own chamber is fresh. */
export function needsFreshBoltChamber(previousId: string | null, nextId: string): boolean {
  return nextId === "crossbow_reclaimer" && previousId !== "crossbow_reclaimer";
}

/** Throwing knives are spent from a shared pouch, not a magazine. */
export function needsFullKnifePouch(nextId: string): boolean {
  return isThrowingKnife(nextId);
}
