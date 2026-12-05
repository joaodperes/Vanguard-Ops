/** Shared Day / Night atmosphere and gameplay lighting rules.
 * Decouples lighting/time-of-day from map geometry so every arena supports
 * both Day and Night without duplicating map JSON documents.
 */
import type { MapDef, MapId } from "./game-protocol";

export type TimeOfDay = "day" | "night";

/** Subtle reduction to unsuppressed-free bot sight range in Night mode so
 * NVG, Thermal, Threat Reflex, and Suppressors gain tangible tactical value.
 */
export const NIGHT_BOT_VISION_MULTIPLIER = 0.85;

const NIGHT_DEFAULT_MAPS: ReadonlySet<string> = new Set([
  "arena_neon",
  "orbital_nexus",
  "skybridge",
  "bunker",
  "emberhold",
]);

const INDOOR_BIOMES: ReadonlySet<string> = new Set([
  "bunker",
  "factory_interior",
]);

export function isTimeOfDay(value: unknown): value is TimeOfDay {
  return value === "day" || value === "night";
}

export function defaultTimeOfDayForMap(mapId: MapId | string): TimeOfDay {
  return NIGHT_DEFAULT_MAPS.has(mapId) ? "night" : "day";
}

export function normalizeTimeOfDay(value: unknown, mapId: MapId | string): TimeOfDay {
  return isTimeOfDay(value) ? value : defaultTimeOfDayForMap(mapId);
}

export function timeOfDayBotVisionMultiplier(timeOfDay?: TimeOfDay): number {
  return timeOfDay === "night" ? NIGHT_BOT_VISION_MULTIPLIER : 1;
}

export interface ResolvedMapLighting {
  timeOfDay: TimeOfDay;
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  dirHex: number;
  dirIntensity: number;
  dirPosition: [number, number, number];
  fillHex: number;
  fillIntensity: number;
  showStars: boolean;
}

const NIGHT_PALETTE_BY_BIOME: Record<string, { sky: string; fog: string; fogNearScale: number; fogFarScale: number }> = {
  city_day:         { sky: "#17223d", fog: "#29385b", fogNearScale: 0.92, fogFarScale: 0.78 },
  western:          { sky: "#0f1529", fog: "#1e243c", fogNearScale: 0.88, fogFarScale: 0.82 },
  snow_rail:        { sky: "#101b2c", fog: "#20324a", fogNearScale: 0.85, fogFarScale: 0.76 },
  jungle:           { sky: "#0b191f", fog: "#162b30", fogNearScale: 0.85, fogFarScale: 0.72 },
  forest_warfare:   { sky: "#0c1722", fog: "#172736", fogNearScale: 0.80, fogFarScale: 0.72 },
  harbor:           { sky: "#0c1625", fog: "#1a293f", fogNearScale: 0.86, fogFarScale: 0.78 },
  hydroelectric:    { sky: "#0e1a2b", fog: "#1c3045", fogNearScale: 0.86, fogFarScale: 0.76 },
};

const DAY_OVERRIDE_BY_BIOME: Record<string, { sky: string; fog: string; ambient: number; hemiSky: number; hemiGround: number; dirHex: number; dirIntensity: number; fillHex: number; fillIntensity: number }> = {
  city: {
    sky: "#abd6ec",
    fog: "#cbe0e6",
    ambient: 1.85,
    hemiSky: 0xe9f2ff,
    hemiGround: 0x887b65,
    dirHex: 0xffedcf,
    dirIntensity: 2.0,
    fillHex: 0xaad9ee,
    fillIntensity: 0.65,
  },
  volcanic_castle: {
    sky: "#988479",
    fog: "#b0998d",
    ambient: 1.58,
    hemiSky: 0xf7e6d4,
    hemiGround: 0x6b4c3d,
    dirHex: 0xffdeb8,
    dirIntensity: 1.9,
    fillHex: 0xb8a394,
    fillIntensity: 0.55,
  },
  factory_interior: {
    sky: "#7b93a8",
    fog: "#97acb9",
    ambient: 1.7,
    hemiSky: 0xe6f0fa,
    hemiGround: 0x626b73,
    dirHex: 0xfff3dd,
    dirIntensity: 1.8,
    fillHex: 0x99bdd6,
    fillIntensity: 0.58,
  },
  bunker: {
    sky: "#7a7672",
    fog: "#96908a",
    ambient: 1.72,
    hemiSky: 0xebe8e0,
    hemiGround: 0x5c554e,
    dirHex: 0xfff1d6,
    dirIntensity: 1.75,
    fillHex: 0xa3b3bf,
    fillIntensity: 0.55,
  },
  orbital: {
    sky: "#1c2d54",
    fog: "#2e4675",
    ambient: 1.82,
    hemiSky: 0xd9e8ff,
    hemiGround: 0x3b4963,
    dirHex: 0xfff7e6,
    dirIntensity: 1.95,
    fillHex: 0x8db6e6,
    fillIntensity: 0.6,
  },
};

export function resolveMapLighting(map: Pick<MapDef, "id" | "biome" | "theme">, timeOfDay?: TimeOfDay): ResolvedMapLighting {
  const mode = normalizeTimeOfDay(timeOfDay, map.id);
  const theme = map.theme;
  const biome = map.biome ?? "";
  const isNaturallyNight = NIGHT_DEFAULT_MAPS.has(map.id);
  const isIndoor = INDOOR_BIOMES.has(biome);

  if (mode === "day") {
    if (isNaturallyNight && DAY_OVERRIDE_BY_BIOME[biome]) {
      const ov = DAY_OVERRIDE_BY_BIOME[biome];
      return {
        timeOfDay: "day",
        skyColor: ov.sky,
        fogColor: ov.fog,
        fogNear: theme.fogNear,
        fogFar: Math.round(theme.fogFar * 1.1),
        hemiSkyHex: ov.hemiSky,
        hemiGroundHex: ov.hemiGround,
        hemiIntensity: 1.02 * ov.ambient,
        dirHex: ov.dirHex,
        dirIntensity: ov.dirIntensity,
        dirPosition: [30, 50, 20],
        fillHex: ov.fillHex,
        fillIntensity: ov.fillIntensity,
        showStars: biome === "orbital",
      };
    }
    const cityDay = biome === "city_day";
    return {
      timeOfDay: "day",
      skyColor: theme.sky,
      fogColor: theme.fog,
      fogNear: theme.fogNear,
      fogFar: theme.fogFar,
      hemiSkyHex: cityDay ? 0xe9f2ff : 0x9db4c0,
      hemiGroundHex: cityDay ? 0x887b65 : 0x202830,
      hemiIntensity: (cityDay ? 1.05 : 0.9) * theme.ambient,
      dirHex: cityDay ? 0xffedcf : 0xffffff,
      dirIntensity: cityDay ? 2.0 : 1.4,
      dirPosition: [30, 50, 20],
      fillHex: cityDay ? 0xaad9ee : 0x4a6080,
      fillIntensity: cityDay ? 0.65 : 0.4,
      showStars: false,
    };
  }

  // Night mode
  if (isNaturallyNight) {
    return {
      timeOfDay: "night",
      skyColor: theme.sky,
      fogColor: theme.fog,
      fogNear: theme.fogNear,
      fogFar: theme.fogFar,
      hemiSkyHex: 0x9db4c0,
      hemiGroundHex: 0x202830,
      hemiIntensity: 0.9 * theme.ambient,
      dirHex: 0xd8e8ff,
      dirIntensity: 1.32,
      dirPosition: [-26, 46, -18],
      fillHex: 0x4a6080,
      fillIntensity: 0.4,
      showStars: !isIndoor,
    };
  }

  const night = NIGHT_PALETTE_BY_BIOME[biome] ?? {
    sky: "#0e172a",
    fog: "#1b2840",
    fogNearScale: 0.85,
    fogFarScale: 0.76,
  };
  return {
    timeOfDay: "night",
    skyColor: night.sky,
    fogColor: night.fog,
    fogNear: Math.max(18, Math.round(theme.fogNear * night.fogNearScale)),
    fogFar: Math.max(120, Math.round(theme.fogFar * night.fogFarScale)),
    hemiSkyHex: 0x6b89b8,
    hemiGroundHex: 0x121824,
    hemiIntensity: 0.56 * theme.ambient,
    dirHex: 0x9ec5ff,
    dirIntensity: 0.82,
    dirPosition: [-28, 44, -22],
    fillHex: 0x2e4466,
    fillIntensity: 0.34,
    showStars: !isIndoor,
  };
}
