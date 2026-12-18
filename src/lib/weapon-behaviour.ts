/** What a weapon *does*, as capabilities instead of string comparisons.
 *
 * The engine asks `this.weaponId === "…"` in dozens of places, and every special
 * mechanic carries its own private state. That is why the launcher and the
 * crossbow failed the same way in the same mode: both are projectile weapons
 * whose trigger path is a wall of per-weapon guards, and any code path that
 * changed the weapon without running *that weapon's* setup turned the trigger
 * into a no-op.
 *
 * This module is the single place that answers the questions the fire path
 * actually asks, derived from the catalog wherever the catalog knows the answer:
 *
 *   - how does the trigger produce damage (`weaponShotKind`);
 *   - can the trigger be switched to a second round (attachment-driven alt fire);
 *   - does the weapon carry per-shot chamber state that has to be re-seeded when
 *     it is equipped.
 *
 * New string checks should be added here, not in the engine:
 * `tests/weapon-behaviour.test.ts` fails if the count of raw weapon-id
 * comparisons in the engine grows.
 */
import { weaponById, type WeaponDef } from "./game-data";
import type { AttachmentMap } from "./equipped-weapon";
import { isThrowingKnife } from "./throwing-knives";

export type ShotKind =
  /** A ray the moment the trigger is pulled. */
  | "hitscan"
  /** A body that travels, then explodes or impacts (launchers, projectors). */
  | "projectile"
  /** A continuous beam or spray owned by a world effect. */
  | "beam"
  /** Places something in the world instead of firing (turret, decoy, mech). */
  | "deployable"
  /** A melee swing, resolved on the swing clock. */
  | "melee"
  /** A thrown object with its own flight time and pouch of charges. */
  | "thrown";

/** Wonder kinds that place hardware in the world rather than firing a round. */
const DEPLOYABLE_WONDER_KINDS = new Set([
  "turret", "decoy", "mech", "drone", "chrono", "seismic", "cryo",
]);
/** Wonder kinds whose damage is delivered by a continuous or chained effect. */
const BEAM_WONDER_KINDS = new Set(["flame", "storm", "sludge", "ricochet", "smart", "rail"]);
/** Wonder kinds that launch a physical round (and therefore splash). */
const PROJECTILE_WONDER_KINDS = new Set(["singularity", "corrosion"]);

export function weaponShotKind(weapon: Pick<WeaponDef, "id" | "category" | "explosive" | "wonder">): ShotKind {
  if (weapon.category === "melee") return isThrowingKnife(weapon.id) ? "thrown" : "melee";
  if (weapon.explosive) return "projectile";
  const kind = weapon.wonder?.kind;
  if (kind && PROJECTILE_WONDER_KINDS.has(kind)) return "projectile";
  if (kind && DEPLOYABLE_WONDER_KINDS.has(kind)) return "deployable";
  if (kind && BEAM_WONDER_KINDS.has(kind)) return "beam";
  return "hitscan";
}

/** Convenience for the fire path: does the trigger put a body in the air? */
export function firesProjectileRound(weaponId: string): boolean {
  return weaponShotKind(weaponById(weaponId)) === "projectile";
}

/**
 * Attachments that replace the trigger with a second firing mode.
 *
 * The list used to be duplicated in three places (the toggle, the HUD label and
 * the Gun Game kit filter), so a mode could exist for an attachment the label
 * and the rotation did not know about.
 */
export const ALTERNATE_FIRE_ATTACHMENTS = Object.freeze([
  "barrel_mgl_falcon", "barrel_smoke_launcher",
] as const);

export type AlternateFireAttachment = typeof ALTERNATE_FIRE_ATTACHMENTS[number];

export function alternateFireAttachment(
  attachments: Partial<AttachmentMap> | null | undefined,
): AlternateFireAttachment | null {
  const equipped = [attachments?.sight, attachments?.barrel, attachments?.grip, attachments?.magazine];
  return ALTERNATE_FIRE_ATTACHMENTS.find(id => equipped.includes(id)) ?? null;
}

/** Does this weapon, with these attachments, have a second firing mode at all? */
export function hasAlternateFire(attachments: Partial<AttachmentMap> | null | undefined): boolean {
  return alternateFireAttachment(attachments) !== null;
}

/** Weapons that keep a cocked chamber between shots. */
const BOLT_CHAMBER_WEAPONS: ReadonlySet<string> = new Set(["crossbow_reclaimer"]);

export function usesBoltCharges(weaponId: string): boolean {
  return BOLT_CHAMBER_WEAPONS.has(weaponId);
}

export interface WeaponBehaviour {
  shot: ShotKind;
  /** Alt fire exists for this weapon once its attachment is fitted. */
  alternateFire: boolean;
  /** Crossbow-style chamber that a fresh equip must empty. */
  boltCharges: boolean;
  /** The weapon's own runtime state the trigger reads between shots. */
  runtimeState: readonly string[];
}

/**
 * The per-weapon state a trigger reads. Anything listed here must be re-seeded
 * when the weapon is equipped — see `WEAPON_RUNTIME_RESET_FIELDS`.
 */
export function weaponBehaviour(weaponId: string, attachments?: Partial<AttachmentMap> | null): WeaponBehaviour {
  const weapon = weaponById(weaponId);
  const shot = weaponShotKind(weapon);
  const runtimeState: string[] = [];
  if (shot === "projectile") runtimeState.push("specialFireMode", "reloadEndsAt");
  if (usesBoltCharges(weaponId)) runtimeState.push("boltCharges", "boltActionUntil");
  if (weapon.wonder?.kind === "rail") runtimeState.push("railChargeAt", "railShotLocked");
  if (weapon.id === "sniper_scout") runtimeState.push("boltActionUntil");
  if (weapon.id === "pistol_bastion") runtimeState.push("fpRevolverCylinder");
  if (weapon.stats.burst && weapon.stats.burst > 1) runtimeState.push("burstShotsLeft", "burstEndsAt");
  if (attachments) {
    const alt = alternateFireAttachment(attachments);
    if (alt) runtimeState.push("specialFireMode", "specialAmmoRemaining");
  }
  return {
    shot,
    alternateFire: !!attachments && hasAlternateFire(attachments),
    boltCharges: usesBoltCharges(weaponId),
    runtimeState,
  };
}
