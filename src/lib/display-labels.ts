import { WEAPONS, ATTACHMENTS, WEAPON_SKINS, PLAYER_SKINS, weaponById } from "./game-data";
import { EQUIPMENT } from "./equipment";
import { PERKS } from "./perks";
import { MAP_DOCUMENTS } from "./map-documents";
import matchModes from "../data/catalogs/match-modes.json";
import achievements from "../data/catalogs/achievements.json";
import ranks from "../data/catalogs/ranks.json";
import { COSMETICS } from "./cosmetics";
import { WONDER_MODULES, WONDER_FINISHES, WONDER_KILL_EFFECTS } from "./wonder-expansion";
import { TEAM_IDENTITIES } from "./team-identity";
import { SURVIVAL_TIER_INFO } from "./survival";

/**
 * Presentation-only labels for IDs coming from game rules, maps and API data.
 * IDs themselves must remain unchanged for saves, unlocks and networking.
 */
const ACRONYMS: Record<string, string> = {
  ads: "ADS", cqc: "CQC", dmr: "DMR", ffa: "FFA", lmg: "LMG",
  pve: "PvE", pvp: "PvP", smg: "SMG", xp: "XP",
};

const WEAPON_CATEGORY_LABELS: Record<string, string> = {
  assault: "Assault Rifle",
  smg: "SMG",
  shotgun: "Shotgun",
  dmr: "DMR",
  sniper: "Sniper Rifle",
  lmg: "LMG",
  pistol: "Pistol",
  pdw: "PDW / Compact SMG",
  launcher: "Launcher",
  melee: "Melee",
};

function titleToken(token: string): string {
  return ACRONYMS[token.toLowerCase()]
    ?? token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

/** Convert machine identifiers into labels, preserving already-authored copy. */
export function displayLabel(value: string | null | undefined): string {
  const label = value?.trim() ?? "";
  if (!label) return "";
  // Leave proper names, descriptions, and other authored text untouched.
  if (!/^[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*$/.test(label)) return label;
  return label.split(/[_-]/).map(titleToken).join(" ");
}

/** Map variant IDs such as city_day are shown as City (Day). */
export function displayMapLabel(value: string | null | undefined): string {
  const label = value?.trim() ?? "";
  if (!label) return "Unknown Map";
  const variant = label.match(/^(.+)[_-](day|night|dawn|dusk)$/i);
  return variant
    ? `${displayLabel(variant[1])} (${displayLabel(variant[2])})`
    : displayLabel(label);
}

export function weaponCategoryLabel(category: string): string {
  return WEAPON_CATEGORY_LABELS[category] ?? displayLabel(category);
}

export type ContentLabelKind =
  | "weapon" | "attachment" | "equipment" | "perk"
  | "weaponSkin" | "operatorSkin" | "cosmetic" | "wonderModule" | "wonderFinish" | "wonderKillEffect"
  | "team" | "survivalTier" | "map" | "mode" | "achievement" | "rank";

/** Resolve the canonical display field from a content definition, falling back to the stable ID. */
export function labelFromContentDefinition(definition: { name?: string; title?: string; label?: string } | null | undefined, id: string | null | undefined): string {
  return definition?.name?.trim() || definition?.title?.trim() || definition?.label?.trim() || displayLabel(id);
}

/**
 * Shared content-name resolver. Stable IDs are retained in storage, networking
 * and rules; only presentation is resolved through the canonical content source.
 */
export function contentLabel(kind: ContentLabelKind, id: string | null | undefined, fallbackName?: string): string {
  const key = id?.trim() ?? "";
  if (!key) return "";
  switch (kind) {
    case "weapon": {
      const item = WEAPONS.find(entry => entry.id === key) ?? (key === "orbital_reaper" ? weaponById(key) : undefined);
      return labelFromContentDefinition(item, key);
    }
    case "attachment": return labelFromContentDefinition(ATTACHMENTS.find(entry => entry.id === key), key);
    case "equipment": return labelFromContentDefinition(EQUIPMENT.find(entry => entry.id === key), key);
    case "perk": return labelFromContentDefinition(PERKS.find(entry => entry.id === key), key);
    case "weaponSkin": return labelFromContentDefinition(WEAPON_SKINS.find(entry => entry.id === key), key);
    case "operatorSkin": return labelFromContentDefinition(PLAYER_SKINS.find(entry => entry.id === key), key);
    case "cosmetic": return labelFromContentDefinition(COSMETICS.find(entry => entry.id === key), key);
    case "wonderModule": return labelFromContentDefinition(WONDER_MODULES.find(entry => entry.id === key), key);
    case "wonderFinish": return labelFromContentDefinition(WONDER_FINISHES.find(entry => entry.id === key), key);
    case "wonderKillEffect": return labelFromContentDefinition(WONDER_KILL_EFFECTS.find(entry => entry.id === key), key);
    case "team": return TEAM_IDENTITIES[key as keyof typeof TEAM_IDENTITIES]?.label ?? displayLabel(key);
    case "survivalTier": return SURVIVAL_TIER_INFO[key as keyof typeof SURVIVAL_TIER_INFO]?.label ?? displayLabel(key);
    case "map": {
      const variant = key.match(/^(.+?)[_-](day|night|dawn|dusk)$/i);
      const baseId = variant?.[1] ?? key;
      const canonicalName = MAP_DOCUMENTS[baseId]?.blueprint?.name;
      if (canonicalName) return variant ? `${canonicalName} (${displayLabel(variant[2])})` : canonicalName;
      return fallbackName?.trim() || displayMapLabel(key);
    }
    case "mode": return labelFromContentDefinition((matchModes as Record<string, {label?:string}>)[key], key);
    case "achievement": return labelFromContentDefinition((achievements as {id:string;title:string}[]).find(entry => entry.id === key), key);
    case "rank": {
      const level = Number(key.replace(/^level[_-]?/i, ""));
      if (Number.isFinite(level) && level > 0) {
        const rank = (ranks as {level:number;name:string}[]).filter(entry => entry.level <= level).at(-1);
        if (rank) return rank.name;
      }
      return (ranks as {level:number;name:string;shortName?:string}[]).find(entry =>
        entry.name.toLowerCase() === key.toLowerCase() || entry.shortName?.toLowerCase() === key.toLowerCase()
      )?.name ?? displayLabel(key);
    }
  }
}
