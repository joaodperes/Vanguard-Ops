import { WEAPONS, compatibleAttachments } from "./game-data";
import { GUN_GAME_TYPE_PROGRESSION, GUN_GAME_PROGRESSION } from "./game-protocol";
export type GunGamePreset = "all" | "cqc" | "long_range" | "assault" | "smg" | "shotgun" | "dmr" | "sniper" | "lmg";
export const GUN_GAME_BASE_TIERS = 30;
export const GUN_GAME_MAX_MULTIPLIER = 5;
export function normalizeGunGameConfig(preset?: string, multiplier?: number) {
  return {
    preset: (["cqc", "long_range", "assault", "smg", "shotgun", "dmr", "sniper", "lmg"].includes(preset ?? "") ? preset : "all") as GunGamePreset,
    multiplier: Number.isInteger(multiplier) ? Math.max(1, Math.min(GUN_GAME_MAX_MULTIPLIER, multiplier!)) : 1,
  };
}
const CQC = new Set(["pistol", "pdw", "smg", "shotgun"]);
const LONG = new Set(["assault", "dmr", "sniper", "lmg"]);
const PRIMARY_CATEGORIES = new Set(["assault", "smg", "shotgun", "dmr", "sniper", "lmg"]);
const sample = <T>(values: T[], random: () => number): T =>
  values[Math.min(values.length - 1, Math.floor(Math.max(0, Math.min(.999999,random())) * values.length))];
/** Builds each 30-tier cycle from 28 firearms, a standard launcher, and standard melee.
 * Broad presets avoid repeats when possible; category-only presets repeat within
 * their selected type when the catalog contains fewer than 28 matching weapons.
 */
export function buildGunGameWeapons(preset?: string, multiplier?: number, random: () => number = Math.random): string[] {
  const config = normalizeGunGameConfig(preset, multiplier);
  const ranged = WEAPONS.filter(w => !w.wonder && !w.disabled && w.category !== "melee" && w.category !== "launcher");
  const launchers = WEAPONS.filter(w => !w.wonder && !w.disabled && w.category === "launcher");
  const melee = WEAPONS.filter(w => !w.wonder && !w.disabled && w.category === "melee");
  if (!launchers.length || !melee.length) throw new Error("Gun Game needs standard launcher and melee finishers");
  if (ranged.length < GUN_GAME_BASE_TIERS - 2) throw new Error("Gun Game needs at least 28 unique ranged weapons");
  const cycles: string[] = [];
  for (let cycle = 0; cycle < config.multiplier; cycle++) {
    const used = new Set<string>();
    const cycleWeapons: string[] = [];
    for (let tier = 0; tier < GUN_GAME_BASE_TIERS - 2; tier++) {
      let choices = ranged.filter(w => !used.has(w.id));
      if (PRIMARY_CATEGORIES.has(config.preset)) {
        // Category-specific pools stay exclusive. If a category has fewer than
        // 28 distinct weapons, cycle through that category rather than silently
        // introducing weapons from another type.
        const categoryChoices = ranged.filter(w => w.category === config.preset);
        if (!categoryChoices.length) throw new Error("Gun Game has no weapons in the " + config.preset + " category");
        choices = choices.filter(w => w.category === config.preset);
        if (!choices.length) choices = categoryChoices;
      } else if (config.preset !== "all") {
        const allowed = config.preset === "cqc" ? CQC : LONG;
        const preferred = choices.filter(w => allowed.has(w.category));
        if (preferred.length) choices = preferred;
      } else {
        const targetCategory = GUN_GAME_TYPE_PROGRESSION[tier];
        const categoryChoices = choices.filter(w => w.category === targetCategory);
        if (categoryChoices.length) choices = categoryChoices;
      }
      const picked = sample(choices,random);
      cycleWeapons.push(picked.id);
      used.add(picked.id);
    }
    // Each cycle ends with a random standard launcher and then a random standard melee weapon.
    cycles.push(...cycleWeapons, sample(launchers,random).id, sample(melee,random).id);
  }
  return cycles;
}
/** Server and offline engine may end Gun Game ONLY on the final standard melee kill,
 * immediately preceded by any standard launcher in the active 30-step list. */
export function canCompleteGunGame(index: number, weapons: readonly string[], activeWeaponId: string): boolean {
  if (weapons.length < GUN_GAME_BASE_TIERS || weapons.length % GUN_GAME_BASE_TIERS !== 0 ||
    !Number.isInteger(index) || index !== weapons.length - 1) return false;
  const last = weapons[index];
  return last === activeWeaponId && WEAPONS.some(w => w.id === last && w.category === "melee" && !w.wonder && !w.disabled) &&
    WEAPONS.some(w => w.id === weapons[index - 1] && w.category === "launcher" && !w.wonder && !w.disabled);
}

/** F is an alternate attack key only when Gun Game has actually equipped a
 * progression melee weapon. Never allow a loadout knife to bypass firearm tiers.
 * This also covers the melee checkpoint at the end of each multiplier cycle. */
export function gunGameMeleeShortcutWeapon(
  index: number, weapons: readonly string[], activeWeaponId: string,
): string | null {
  if (!Number.isInteger(index) || index < 0 || index >= weapons.length ||
      weapons[index] !== activeWeaponId) return null;
  const active = WEAPONS.find(w => w.id === activeWeaponId);
  return active && active.category === "melee" && !active.wonder && !active.disabled
    ? active.id : null;
}

/**
 * Per-match Gun Game attachment kit.
 *
 * Attachments are drawn once when the match starts and handed to every player,
 * so the whole lobby sees the same gun on the same tier. The kit is authored
 * per weapon id because compatibility differs: a sniper's sight list is not an
 * SMG's, and a heat weapon takes cooling hardware instead of magazines.
 * Only attachment slots the weapon really supports are filled, and every id is
 * re-validated through compatibleAttachments before it is used.
 */
/**
 * Hardware that must never appear on a Gun Game tier.
 *
 * Every tier is a gun you have to be able to *keep shooting*: if a kit turns the
 * tier weapon into a one-shot dead end, that player is stuck on that tier until
 * someone kills them. Heavy Arrows is exactly that case — it disables
 * conventional reloading and expects you to walk over and reclaim fired arrows,
 * which a shared Gun Game tier cannot rely on. The launcher/hyperburst swaps are
 * excluded for the same reason: they quietly change what the tier *is*.
 */
export const GUN_GAME_EXCLUDED_ATTACHMENTS: ReadonlySet<string> = new Set([
  "barrel_mgl_falcon", "barrel_smoke_launcher", "barrel_hyperburst",
  "barrel_flash_breacher", "grip_overdrive", "grip_fan_hammer", "grip_akimbo",
  "mag_bolt_heavy",
]);

/** Attachments a Gun Game tier may roll for one weapon + slot. */
export function gunGameAttachmentPool(weaponId: string, slot: "sight" | "barrel" | "grip" | "magazine"): string[] {
  return compatibleAttachments(weaponId, slot)
    .filter(optionId => !GUN_GAME_EXCLUDED_ATTACHMENTS.has(optionId));
}

export function buildGunGameAttachments(
  weaponIds: readonly string[],
  random: () => number = Math.random,
): Record<string, { sight: string | null; barrel: string | null; grip: string | null; magazine: string | null }> {
  const kit: Record<string, { sight: string | null; barrel: string | null; grip: string | null; magazine: string | null }> = {};
  for (const id of weaponIds) {
    const weapon = WEAPONS.find(w => w.id === id);
    if (!weapon || weapon.wonder || weapon.category === "melee") continue;
    const pick = (slot: "sight" | "barrel" | "grip" | "magazine") => {
      // Game-ending conversion hardware and dead-end magazines stay out of Gun
      // Game (see GUN_GAME_EXCLUDED_ATTACHMENTS).
      const filtered = gunGameAttachmentPool(id, slot);
      return filtered.length ? sample(filtered, random) : null;
    };
    kit[id] = { sight: pick("sight"), barrel: pick("barrel"), grip: pick("grip"), magazine: pick("magazine") };
  }
  return kit;
}
