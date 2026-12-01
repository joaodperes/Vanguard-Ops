/**
 * The ballistic material vocabulary: ONE look per gameplay behaviour, shared by
 * every map, so a player can read what a surface does from across the room.
 *
 *   Looks like timber boards      → thin_wood   rounds pass through, it breaks
 *   Looks like pale crate slats   → light_cover rounds pass through, sturdier
 *   Looks like galvanised sheet   → sheet_metal rounds pass through at a cost, holds
 *   Looks like glass              → glass       rounds pass through, shatters
 *   Looks like the map's masonry  → concrete    stops rounds (Phasebreaker pierces)
 *   Same masonry, darker/armoured → reinforced  stops everything
 *
 * Behaviour lives in cover-penetration.ts (penetration) and
 * material-cover-damage.ts (integrity); this table only describes appearance
 * and must never imply a behaviour those modules do not implement. Tests assert
 * the three stay in agreement. Renderers (proxy cover meshes, Map Studio,
 * prop models) read from here instead of inventing per-map colours.
 */
import {BALLISTIC_MATERIALS, type BallisticMaterial} from "./cover-penetration";
import type {SurfacePattern} from "./map-theme-contract";

export interface BallisticLook {
  /** One-line legend for docs, Map Studio tooltips and the map guide. */
  legend:string;
  /** "own": drawn from this table. "map": follows the map's cover surface,
   *  tinted by HARD_MATERIAL_TREATMENT, so castles stay stone and bunkers concrete. */
  source:"own"|"map";
  /** Procedural surface pattern; null leaves the material untextured (glass). */
  pattern:SurfacePattern|null;
  color:number;
  /** Metres covered by one texture tile (world-space UVs on every box). */
  tileSize:number;
  roughness:number;
  metalness:number;
  /** Below 1 the material renders transparent (glass). */
  opacity:number;
}

export const BALLISTIC_MATERIAL_LOOKS:Record<BallisticMaterial,BallisticLook>={
  glass:{
    legend:"Glass — rounds pass through; shatters",
    source:"own",pattern:null,color:0x7fc0cc,tileSize:1,roughness:.14,metalness:.1,opacity:.55,
  },
  thin_wood:{
    legend:"Timber boards — rounds pass through; breaks apart",
    source:"own",pattern:"planks",color:0x9c7446,tileSize:2,roughness:.92,metalness:0,opacity:1,
  },
  light_cover:{
    legend:"Crates and pallets — rounds pass through; sturdier than boards",
    source:"own",pattern:"planks",color:0xc4ad7c,tileSize:1.4,roughness:.86,metalness:0,opacity:1,
  },
  sheet_metal:{
    legend:"Sheet steel — rounds pass through at a cost; holds",
    source:"own",pattern:"metal",color:0x8d9ba5,tileSize:2.4,roughness:.46,metalness:.6,opacity:1,
  },
  // Hard materials follow each map's own architecture (its cover surface);
  // the treatment below is applied on top so reinforced reads as armoured.
  concrete:{
    legend:"Stone and concrete — stops rounds (Phasebreaker pierces)",
    source:"map",pattern:null,color:0,tileSize:0,roughness:0,metalness:0,opacity:1,
  },
  reinforced:{
    legend:"Armoured plate — stops everything",
    source:"map",pattern:null,color:0,tileSize:0,roughness:0,metalness:0,opacity:1,
  },
};

/** How the two hard materials tint the map's cover surface. */
export const HARD_MATERIAL_TREATMENT:Record<"concrete"|"reinforced",{
  tint:number;roughness:number;metalness:number;
}>={
  concrete:{tint:1,roughness:0,metalness:0},
  reinforced:{tint:.72,roughness:-.06,metalness:.18},
};

/** Materials rendered with their OWN look rather than the map's architecture
 *  surface: exactly the penetrable ones. */
export function hasBallisticLook(material:BallisticMaterial|undefined):material is BallisticMaterial{
  return material!==undefined&&BALLISTIC_MATERIAL_LOOKS[material].source==="own";
}

/** Boxes that stop or slow a hitscan round. Ladder rungs are traversal only:
 * they never block movement, sight or shots, exactly like the rails they are. */
export function occludesShots(box:{ladder?:boolean}):boolean{
  return !box.ladder;
}

/** Ordered legend for the map guide / Map Studio material picker. */
export function ballisticMaterialLegend():{material:BallisticMaterial;legend:string}[]{
  return BALLISTIC_MATERIALS.map(material=>({material,legend:BALLISTIC_MATERIAL_LOOKS[material].legend}));
}
