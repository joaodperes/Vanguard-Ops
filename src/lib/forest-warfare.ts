/**
 * Forest Warfare: 244 m long, predominantly rectangular wooded valley.
 * All solid shapes are shared by the renderer and both physics simulations.
 * No hidden blocking boxes: boundary rock ridges are drawn from the same
 * regionBoundary() cover boxes, and cover props are rendered at these coordinates.
 */
import type { CoverBox, Vec3 } from "./game-protocol";
import { insideRegions, regionBoundary, type MapRegion } from "./map-blueprints";
import { CTF_TREE_X, CTF_TREE_TOP } from "./ctf-rules";

export const FOREST_HALF_EXTENT = 124;
export const FOREST_REGIONS: MapRegion[] = [
  { x: 0, z: 0, w: 218, d: 88 },
  { x: -85, z: 0, w: 73, d: 96 },
  { x: 85, z: 0, w: 73, d: 96 },
];

// ---- Tree sites -----------------------------------------------------------
/** A climbable forest giant: solid trunk, circular deck with a ladder hatch,
 * and a vertical ladder resting on the trunk. Base trees carry the flags and
 * exterior stairs; canopy trees are smaller waypoints along the bridge network. */
export interface ForestGiant {
  x:number; z:number; deckRadius:number; trunkRadius:number; ladderSide:1|-1;
  /** Walking surface of the deck, and therefore the height its ladder crests at. */
  top:number;
}
const giant=(x:number,z:number,deckRadius:number,trunkRadius:number,ladderSide:1|-1,
  top:number=CTF_TREE_TOP):ForestGiant=>({x,z,deckRadius,trunkRadius,ladderSide,top});
/** The two home trees. Their decks carry the flags, so they keep the CTF height. */
export const FOREST_BASE_TREES: readonly ForestGiant[]=[
  giant(-CTF_TREE_X,0,13,2.55,-1),giant(CTF_TREE_X,0,13,2.55,1),
];
/** Canopy hubs: six platforms at their OWN heights, spread out from the valley
 *  centre, each with cover, a ground ladder and a pathway on its rim. A single
 *  shared height made the canopy one flat ring — every hub was the same fight at
 *  the same elevation, and the route read as a bridge rather than a network. */
export const FOREST_CANOPY_TREES: readonly ForestGiant[]=[
  giant(-57,2,4.5,1.15,-1,14.0),   // west shoulder, high
  giant(-15,0,4.5,1.15,-1,11.0),   // centre-west, low
  giant(15,0,4.5,1.15,1,13.5),     // centre-east, high
  giant(57,2,4.5,1.15,1,10.0),     // east shoulder, lowest
  giant(-24,-10,4,1.05,-1,12.5),   // northern spur
  giant(42,19,4,1.05,1,13.0),      // southern lookout
  giant(-42,.5,4,1.05,-1,12.2),    // west mid-canopy waypoint
  giant(36,.5,4,1.05,1,11.8),      // east mid-canopy waypoint
  // Outer canopy nodes extend the floating route into both woodland flanks.
  // Each is linked back to the existing spine with a continuous, walkable run.
  giant(-82,-20,3.8,1.0,-1,11.9), // west outer, lower
  giant(-82,25,3.8,1.0,-1,12.0),  // west outer, upper
  giant(82,-20,3.8,1.0,1,11.5),   // east outer, lower
  giant(82,25,3.8,1.0,1,12.4),    // east outer, upper
];
export const FOREST_GIANTS: readonly ForestGiant[]=[...FOREST_BASE_TREES,...FOREST_CANOPY_TREES];
/** Visible bark radius: the collision box matches the drawn bole, so a player
 *  cannot walk into the trunk they can see (it used to be 0.45 narrower than the
 *  cylinder on every hub). */
export const forestTrunkCollider=(t:ForestGiant)=>t.trunkRadius+.45;
/** Ladder centre distance from the trunk axis: rungs stand just clear of the
 *  bark on brackets, in the plane a climber presses against. */
/** The climb column has to sit clear of the bark by a whole body: a ladder
 *  closer than `trunk half + player radius` puts the climber inside the trunk
 *  collider, which shoves them off the rungs every frame. That was the real
 *  reason forest ladders only "worked" when you spammed jump at them. */
export const forestLadderOffset=(t:ForestGiant)=>forestTrunkCollider(t)+.6;
/** The ladder is mounted on the trunk's ±X face, so its rungs span Z: a rung is
 *  thin in X and wide in Z, exactly like the Breakwater prop ladder (whose rung
 *  footprint is the other way round because it hangs on a Z face). */
export const FOREST_LADDER_X_HALF=.10,FOREST_LADDER_Z_HALF=.55;
/** Square deck hatch the climber passes through, centred on the ladder. Wide
 *  enough to climb back DOWN through: a 2 m hole let the deck collision catch a
 *  descending climber by the shoulders before they reached a rung. */
export const FOREST_HATCH_HALF=1.6;
export const FOREST_DECK_BOTTOM=CTF_TREE_TOP-.48,FOREST_DECK_HALF=.24;
/** Deck underside for a hub at its own height (thickness is shared). */
export const forestDeckBottom=(t:ForestGiant)=>t.top-.48;

/** World position of a giant's climb column: rungs, hatch and landing all sit
 *  on this line, so nothing else may be placed near it. */
export const forestLadderColumn=(t:ForestGiant)=>({
  x:t.x+t.ladderSide*forestLadderOffset(t), z:t.z,
});
/** Ground props keep this far from a climb column (player radius + hatch lip). */
export const FOREST_LADDER_CLEARANCE=1.7;
/** True when a prop footprint would foul a trunk or a climb column. Scenery is
 *  solid, so a boulder beside a ladder is the same bug as a wall across it. */
export function forestBlocksClimb(x:number,z:number,pad=0):boolean{
  for(const t of FOREST_GIANTS){
    const c=forestLadderColumn(t);
    if(Math.hypot(x-c.x,z-c.z)<FOREST_LADDER_CLEARANCE+pad)return true;
    if(Math.hypot(x-t.x,z-t.z)<t.trunkRadius+1.4+pad)return true;
  }
  return false;
}

export type ForestObject = { kind: "tree" | "bush" | "rock" | "log"; x: number; z: number; w: number; d: number; h: number; sideways?: boolean };
const layout: ForestObject[] = [];
const samples: [number,number,"tree"|"bush"|"rock"|"log"][] = [
  [6,7,"tree"],[13,16,"rock"],[21,3,"bush"],[30,27,"tree"],
  [3,22,"log"],[30,-31,"rock"],[48,15,"tree"],[57,-8,"rock"],[86,16,"log"],
  [9,33,"bush"],[22,38,"tree"],[35,39,"rock"],
  [14,-10,"rock"],[27,-23,"tree"],[42,-8,"bush"],[50,-32,"log"],
  [59,9,"tree"],[67,23,"bush"],[72,37,"tree"],[55,-18,"rock"],
  [67,-34,"tree"],[77,-4,"rock"],[82,35,"tree"],[104,38,"bush"],
  [109,-39,"rock"],[112,22,"tree"],[111,-22,"tree"],
  [10,-34,"log"],[18,-36,"rock"],[25,13,"tree"],[33,-14,"bush"],
  [39,37,"bush"],[52,3,"tree"],[60,38,"rock"],
  [65,-5,"bush"],[73,13,"log"],[79,-37,"tree"],[85,-22,"bush"],
  [88,43,"rock"],[115,-38,"bush"],[117,5,"tree"],
];
for (const [x,z,kind] of samples) for (const side of [-1,1]) {
  // Protect the home-tree decks, the north/south climb lanes, and team spawns.
  const px=side*x;
  // Authored scenery obeys the same climb clearance as the seeded infill.
  if(forestBlocksClimb(px,z,1.1))continue;
  const w=kind==="tree"?1.35:kind==="bush"?1.8:kind==="rock"?2.3:3.3;
  const d=kind==="tree"?1.35:kind==="bush"?1.6:kind==="rock"?2.4:1.0;
  const h=kind==="tree"?9+(x+Math.abs(z))%5:kind==="bush"?1.25:kind==="rock"?1.8:1.05;
  layout.push({kind,x:px,z,w,d,h,sideways:(x+z)%2===0});
}
// Seeded asymmetrical infill: enough small cover to fracture long sight-lines
// without sealing routes, flag circles, spawns, or any of the four stairways.
// All objects participate in identical renderer / server / client collision.
let forestSeed = 0x9e3779b9;
const nextForestRandom = () => {
  forestSeed ^= forestSeed << 13;
  forestSeed ^= forestSeed >>> 17;
  forestSeed ^= forestSeed << 5;
  return (forestSeed >>> 0) / 0x100000000;
};
const protectedSpawns = [
  ...([-1,1] as const).flatMap(sign => [
    [-104*sign,-29],[-84*sign,-29],[-108*sign,18],[-81*sign,26],
    [-95*sign,41],[-113*sign,-8],[-78*sign,-16],
    [107*sign,0],[94*sign,0],
  ]),
];
// Round 14c: the valley was a corridor. Props now spread across the full floor
// union (the side wings included) and go in denser, with a tail of true giants,
// so the woodland reads as forest instead of a hedge along the centre path.
let added = 0;
for(let trial=0;trial<2600 && added<104;trial++) {
  const x=(nextForestRandom()*2-1)*118;
  const z=(nextForestRandom()*2-1)*45;
  // Avoid the tree trunks, deck-access footprint, entrance runs,
  // delivery circles and spawn protection zones.
  if(Math.abs(Math.abs(x)-94)<5 && Math.abs(z)<37)continue;
  // Keep the four new canopy access flights clear from ground to landing.
  if([-45,45].some(rampX=>Math.abs(x-rampX)<4.5&&Math.abs(z)>13&&Math.abs(z)<38))continue;
  if(Math.abs(Math.abs(x)-107)<6 && Math.abs(z)<8)continue;
  if(protectedSpawns.some(([sx,sz])=>Math.hypot(x-sx,z-sz)<5.8))continue;
  if(layout.some(o=>Math.hypot(x-o.x,z-o.z)<(o.kind==="tree"?7:5.2)))continue;
  // Never bury a ladder: the column and its hatch stay open from root to deck.
  if(forestBlocksClimb(x,z,1.4))continue;
  const roll=nextForestRandom();
  const kind:ForestObject["kind"]=roll<.4?"tree":roll<.75?"bush":"rock";
  const wide=.8+nextForestRandom()*.7;
  const prop:ForestObject={
    kind,x:Math.round(x*10)/10,z:Math.round(z*10)/10,
    w:kind==="tree"?.95*wide:kind==="rock"?1.5*wide:1.2*wide,
    d:kind==="tree"?.95*wide:kind==="rock"?1.5*wide:1.1*wide,
    // Height variation: ordinary woodland, then a rarer band of emergent
    // giants whose crowns sit clear above the canopy route at 12 m.
    h:kind==="tree"?(nextForestRandom()<.18?16+nextForestRandom()*5:8+nextForestRandom()*6):
      kind==="rock"?1+nextForestRandom()*1.2:1.1+nextForestRandom()*.65,
  };
  layout.push(prop);
  added++;
}
// Round 23: the infill above is a uniform rectangle sample, so under the
// separation rules it settles into the middle of the valley and the last 15 m
// before the rock rim stays bare — from the canopy the forest visibly stops
// short of the border. This second pass only samples the rim belt (the wings and
// the north/south edges) so the woodland runs all the way out to the ridge.
let borderAdded = 0;
for (let trial = 0; trial < 4000 && borderAdded < 46; trial++) {
  const inBelt = nextForestRandom() < 0.42;
  const x = (nextForestRandom() * 2 - 1) * 120;
  // Wings run to |z| 48, the main valley only to 44: keep the belt inside both.
  const zLim = Math.abs(x) > 106 ? 47 : 43;
  const z = (nextForestRandom() * 2 - 1) * zLim;
  // The belt is the border band of the floor union: the long side edges and the
  // wing ends where the rim rocks start.
  const nearSide = Math.abs(z) > (inBelt ? 33 : 30);
  const nearEnd = Math.abs(x) > 96;
  if (!nearSide && !nearEnd) continue;
  if (Math.abs(Math.abs(x) - 94) < 5 && Math.abs(z) < 37) continue;
  if ([-45, 45].some(rampX => Math.abs(x - rampX) < 4.5 && Math.abs(z) > 13 && Math.abs(z) < 38)) continue;
  if (Math.abs(Math.abs(x) - 107) < 6 && Math.abs(z) < 8) continue;
  if (protectedSpawns.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 5.8)) continue;
  if (layout.some(o => Math.hypot(x - o.x, z - o.z) < (o.kind === "tree" ? 5.6 : 4.4))) continue;
  if (forestBlocksClimb(x, z, 1.4)) continue;
  const roll = nextForestRandom();
  const kind: ForestObject["kind"] = roll < .5 ? "tree" : roll < .8 ? "bush" : "rock";
  const wide = .8 + nextForestRandom() * .7;
  layout.push({
    kind, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10,
    w: kind === "tree" ? .95 * wide : kind === "rock" ? 1.5 * wide : 1.2 * wide,
    d: kind === "tree" ? .95 * wide : kind === "rock" ? 1.5 * wide : 1.1 * wide,
    h: kind === "tree" ? (nextForestRandom() < .18 ? 16 + nextForestRandom() * 5 : 8 + nextForestRandom() * 6) :
      kind === "rock" ? 1 + nextForestRandom() * 1.2 : 1.1 + nextForestRandom() * .65,
  });
  borderAdded++;
}
// A second, deliberately flank-weighted tree pass connects the scattered
// woodland into alternate routes beyond the central trunk corridor. It reuses
// the same spawn, ladder, stair and region guards as the main infill.
let flankTreesAdded=0;
for(let trial=0;trial<6000&&flankTreesAdded<28;trial++){
  const edge=nextForestRandom()<.62;
  const side=nextForestRandom()<.5?-1:1;
  const x=edge?side*(66+nextForestRandom()*49):(nextForestRandom()*2-1)*112;
  const z=edge?(nextForestRandom()*2-1)*44:side*(29+nextForestRandom()*14);
  if(!insideRegions(x,z,FOREST_REGIONS,2))continue;
  if(Math.abs(Math.abs(x)-94)<5&&Math.abs(z)<37)continue;
  if([-45,45].some(rampX=>Math.abs(x-rampX)<4.5&&Math.abs(z)>13&&Math.abs(z)<38))continue;
  if(Math.abs(Math.abs(x)-107)<6&&Math.abs(z)<8)continue;
  if(protectedSpawns.some(([sx,sz])=>Math.hypot(x-sx,z-sz)<6.2))continue;
  if(forestBlocksClimb(x,z,1.5))continue;
  if(layout.some(o=>Math.hypot(x-o.x,z-o.z)<(o.kind==="tree"?6.2:5.0)))continue;
  layout.push({kind:"tree",x:Math.round(x*10)/10,z:Math.round(z*10)/10,
    w:1.0+nextForestRandom()*.35,d:1.0+nextForestRandom()*.35,
    h:nextForestRandom()<.22?16+nextForestRandom()*5:8+nextForestRandom()*6});
  flankTreesAdded++;
}
export const FOREST_OBJECTS: readonly ForestObject[] = layout;
/** Connected lower crown levels for ordinary/emergent forest trees. The first
 * cone overlaps the 5.3m bole even on the tallest specimens; upper tiers rise
 * gradually, so foliage never appears as a detached floating cluster. */
export const FOREST_SMALL_TREE_TRUNK_HEIGHT=5.3;
export function forestTreeCanopyCenters(height:number):number[]{
  // Retain the emergent crowns (the old third tier reached h*0.52 + 3), but
  // interpolate every intervening tier so the foliage path starts inside the
  // bole instead of appearing as a detached crown on taller specimens.
  const upper=Math.max(7.7,height*.52+3),lower=4.7;
  const intervals=Math.max(2,Math.ceil((upper-lower)/1.5));
  return Array.from({length:intervals+1},(_,i)=>lower+(upper-lower)*i/intervals);
}
/** Stable from authored tree/log coordinates, never an array index or RNG. */
export function forestLogCoverId(p:Pick<ForestObject,"x"|"z">):string{
  return `forest:log:${p.x}:${p.z}`;
}

// Natural, VISIBLE cliff/rock barrier around precisely the floor union.
export const FOREST_PERIMETER: CoverBox[] = regionBoundary(FOREST_REGIONS, 10);

// Narrow, open timber flights reach each tree deck from opposite sides.
// Treads are thin surfaces (not overlapping full-height wedges), so the
// trunk remains visible and the stairs occupy a much smaller visual volume.
export const FOREST_TREE_STAIRS: CoverBox[] = ([-1,1] as const).flatMap(sign=>{
  const x=sign*CTF_TREE_X;
  const steps:CoverBox[]=[];
  const count=Math.ceil(CTF_TREE_TOP/.42),tread=.56,thickness=.16;
  for(const side of [-1,1] as const) for(let i=0;i<count;i++){
    const top=CTF_TREE_TOP*(i+1)/count;
    const center=side*(11.6+(count-i-.5)*tread);
    steps.push({pos:[x,top-thickness/2,center],size:[.78,thickness/2,tread/2+.025],kind:"stair"});
  }
  return steps;
});


/** Solid trunks: the two home trees used to be walk-through despite their
 * visible 5–6m bole. The box sits inside the rendered cylinder. */
export const FOREST_TREE_TRUNKS: CoverBox[] = FOREST_GIANTS.map(t=>({
  // The bole runs all the way to the deck, not to 0.48 below it: a trunk that
  // stopped short left a notched pit in the middle of the deck where the hatch
  // opening met the bark, and the deck had to be cut back around it.
  pos:[t.x,t.top/2,t.z] as Vec3,
  size:[forestTrunkCollider(t),t.top/2,forestTrunkCollider(t)] as Vec3,
  // Vocabulary: a natural solid is "concrete" (stops rounds; a 5m bole is far
  // too deep for a Phasebreaker rail to cross). "reinforced" means plated.
  kind:"cover" as const,material:"concrete" as const,
}));

/** Vertical ladders use rung collision only (flagged `ladder`, so the client
 * climbs them at a fixed speed and bots/bullets ignore them); rails are
 * rendered, not blocking. Each rung's top is one 12/29 rise above the previous. */
export const FOREST_TREE_LADDERS: CoverBox[] = FOREST_GIANTS.flatMap(t=>{
  const x=t.x+t.ladderSide*forestLadderOffset(t),count=Math.ceil(t.top/.42),rungs:CoverBox[]=[];
  for(let i=0;i<count;i++){
    // The last rung's walking face IS the deck surface: a crest that stopped at
    // the slab's underside left a lip of deck over the top of every climb.
    const top=t.top*(i+1)/count;
    rungs.push({pos:[x,top-.07,t.z],size:[FOREST_LADDER_X_HALF,.07,FOREST_LADDER_Z_HALF],kind:"stair",ladder:true});
  }
  return rungs;
});

/** Deck collision: fine circular slices closely following the rendered deck,
 * with a square hatch left open around each ladder so the climber can top out
 * onto the deck instead of hitting its underside. */
export function forestTreeDeckBoxes(t:ForestGiant):CoverBox[]{
  const radius=t.deckRadius,slices=Math.max(24,Math.round(radius*8)),depth=radius*2/slices;
  const off=forestLadderOffset(t),side=t.ladderSide;
  // The hatch is centred on the ladder, but its inner lip never cuts deck that
  // sits over the bole: that would leave a waist-deep pit at the trunk foot.
  const inner=Math.max(forestTrunkCollider(t)+.05,off-FOREST_HATCH_HALF);
  // The hatch never runs into the rim: leaving at least 0.7 m of deck outside
  // it keeps the lip solid. Cutting the opening all the way to the edge gave
  // 10–35 cm fringe pieces by the ladder foot — loose plates to the eye, and
  // islands in the collision graph.
  const outer=Math.min(off+FOREST_HATCH_HALF,t.deckRadius-.7);
  const holeLo=side>0?inner:-outer;
  const holeHi=side>0?outer:-inner;
  const pieces:CoverBox[]=[];
  const push=(z:number,lo:number,hi:number)=>{
    if(hi-lo<=.05)return;
    // Butt-jointed slices, no height jitter. The old 5 cm overlap laid two
    // coplanar top faces on top of each other at every seam, which is exactly
    // the flicker the hub decks showed from the air; nudging alternate rows by
    // a couple of millimetres fixed the flicker but opened a hairline gap
    // between every pair of slices. Butt joints have neither problem: the
    // ground query pads by half a body, so a seam is not a hole.
    pieces.push({pos:[t.x+(lo+hi)/2,t.top-FOREST_DECK_HALF,t.z+z] as Vec3,
      size:[(hi-lo)/2,FOREST_DECK_HALF,depth/2] as Vec3,kind:"platform" as const});
  };
  for(let i=0;i<slices;i++){
    const z=-radius+(i+.5)*depth;
    const hw=Math.sqrt(Math.max(0,radius*radius-z*z))+.05;
    // Slices crossing the hatch z-band are split around the hatch x-band.
    // A slice whose own footprint touches the hatch band is split: testing the
    // slice centre alone left a full-width sliver of deck inside the hatch, so
    // the opening was 20 cm narrower than advertised at the seams.
    if(Math.abs(z)-depth/2<FOREST_HATCH_HALF){push(z,-hw,holeLo);push(z,holeHi,hw);}
    else push(z,-hw,hw);
  }
  return pieces;
}
export const FOREST_TREE_DECKS: CoverBox[] = FOREST_BASE_TREES.flatMap(forestTreeDeckBoxes);
export const FOREST_CANOPY_DECKS: CoverBox[] = FOREST_CANOPY_TREES.flatMap(forestTreeDeckBoxes);
/** Hatch rectangles (world space) for tests and the deck renderer. */
export function forestTreeHatch(t:ForestGiant){
  const cx=t.x+t.ladderSide*forestLadderOffset(t);
  return {x:cx,z:t.z,half:FOREST_HATCH_HALF};
}

/** Visible low cover flanking each root and either stair approach. */
export const FOREST_BASE_COVER: CoverBox[] = ([-1,1] as const).flatMap(sign=>{
  const x=sign*CTF_TREE_X;
  return [
    // Bush-height root boulders around both lower approaches.
    ...([-1,1] as const).flatMap(side=>[
      {pos:[x+side*8,1.25,-23] as Vec3,size:[2.3,1.25,2.4] as Vec3,kind:"cover" as const,material:"concrete" as const},
      {pos:[x+side*7,1.05,26] as Vec3,size:[2.0,1.05,2.6] as Vec3,kind:"cover" as const,material:"concrete" as const},
      {pos:[x+side*13,.8,-8] as Vec3,size:[3,.8,1.2] as Vec3,kind:"cover" as const,material:"concrete" as const},
    ]),
    // Keep the delivery objective open; cover sits left/right of its approach.
    {pos:[x+sign*15,1.0,-9] as Vec3,size:[2.1,1.0,1.3] as Vec3,kind:"cover" as const,material:"concrete" as const},
    {pos:[x+sign*15,1.0,9] as Vec3,size:[2.1,1.0,1.3] as Vec3,kind:"cover" as const,material:"concrete" as const},
  ];
});

/** The canopy network: six hubs at six heights, joined by pathways.
 *
 *  A single shared deck height made the old canopy one flat ring: every
 *  waypoint was the same fight at the same elevation, and every ladder ended at
 *  the same place. The route is now a hub network — each hub sits at its own
 *  height, spread out from the valley centre, and is reached by its own ground
 *  ladder whose last rung is its walking surface.
 *
 *  The pathways are SOLID and INDESTRUCTIBLE (masonry-class collision): a squad
 *  could previously cut a plank span out from under the enemy and strand the
 *  whole canopy, which turned the vertical half of the map into a sabotage
 *  minigame. A span whose two ends sit at different heights is a run of short
 *  slices stepping up by at most PATHWAY_STEP — every step is inside the shared
 *  walk-up threshold, so the network is walkable from ground to ground.
 */
const RIM=(t:ForestGiant,offset:number)=>Math.sqrt(Math.max(0,t.deckRadius**2-offset**2));
export const FOREST_PATHWAY_ID_PREFIX="forest:path:";
/** Deck half-thickness of a pathway slab (thin decking, full collision). */
export const FOREST_PATHWAY_HALF=.17;
/** Keep the bridge's top face 1.5 cm below the tree deck. This tiny reveal
 *  avoids coplanar faces without leaving the visible/collision lip that made
 *  joins feel like a step down. */
export const FOREST_PATHWAY_LIP=.015;
/** How far neighbouring pathway slices overlap along the run (metres, per end). */
export const FOREST_PATHWAY_OVERLAP=.015;
/** Largest rise between two neighbouring pathway slices: walkable, never a step
 *  the shared movement code refuses. Kept below the 0.55 step threshold. */
export const FOREST_PATHWAY_STEP=.06;
/** How far a run reaches back inside a hub's rim so rim and decking overlap
 *  rather than meeting at a hairline buttered joint. */
export const FOREST_PATHWAY_JOIN=.10;
const west=FOREST_BASE_TREES[0],east=FOREST_BASE_TREES[1];
const [nW,nCW,nCE,nE,nN,nS,nWest,nEast,nOuterWestLow,nOuterWestHigh,nOuterEastLow,nOuterEastHigh]=FOREST_CANOPY_TREES;

/** One pathway run along a single axis, stepped from `topA` to `topB`.
 *  `cross` is the centre of the other axis, `width` the slab's full width. */
function pathwayRun(id:string,axis:"x"|"z",a:number,b:number,cross:number,width:number,
  topA:number,topB:number):CoverBox[]{
  const steps=Math.max(1,Math.ceil(Math.abs(topB-topA)/FOREST_PATHWAY_STEP));
  const out:CoverBox[]=[];
  for(let i=0;i<steps;i++){
    const t0=i/steps,t1=(i+1)/steps;
    const p0=a+(b-a)*t0,p1=a+(b-a)*t1;
    // Centre each shallow tread on the linear grade. Using the far-end height
    // for the whole box made every run begin with a full step and caused a
    // visible lip at L-junctions. Midpoint heights keep both ends within half
    // a riser of their deck and adjacent faces within PATHWAY_STEP.
    const top=topA+(topB-topA)*((t0+t1)/2)-FOREST_PATHWAY_LIP;
    // Slices overlap by 3 cm along the run: a hairline butt joint between two
    // boxes is a gap the shared collider test (and a walking player) can find.
    const lo=Math.min(p0,p1)-FOREST_PATHWAY_OVERLAP,hi=Math.max(p0,p1)+FOREST_PATHWAY_OVERLAP;
    out.push({
      pos:(axis==="x"?[(lo+hi)/2,top-FOREST_PATHWAY_HALF,cross]:[cross,top-FOREST_PATHWAY_HALF,(lo+hi)/2]) as Vec3,
      size:(axis==="x"?[(hi-lo)/2,FOREST_PATHWAY_HALF,width/2]:[width/2,FOREST_PATHWAY_HALF,(hi-lo)/2]) as Vec3,
      kind:"cover" as const,material:"concrete" as const,
      ballisticId:`${FOREST_PATHWAY_ID_PREFIX}${id}:${i}`,
    });
  }
  return out;
}
/** Two runs meeting at a corner: how a hub pair that is offset on both axes is
 *  joined without a diagonal (collision here is axis-aligned by design). */
function pathwayElbow(id:string,from:{x:number;z:number;top:number},to:{x:number;z:number;top:number},
  width:number):CoverBox[]{
  // The corner square belongs to the second run only. Letting both runs cover
  // it put slabs of the two legs on top of each other at different heights —
  // the L read as a pile of loose plates at the bend. The first leg stops at the
  // corner's near face and both legs are level where they meet.
  const midX=to.x;
  const mid=(from.top+to.top)/2;
  const direction=Math.sign(to.z-from.z)||1;
  // A flat corner landing absorbs the width of the turn. Without it, the first
  // descending/ascending slices of leg B overlapped leg A at different heights,
  // creating a chunky step exactly where the route bends.
  const landingEnd=from.z+direction*width/2;
  return [
    ...pathwayRun(`${id}a`,"x",from.x,midX-width/2,from.z,width,from.top,mid),
    ...pathwayRun(`${id}b`,"z",from.z,landingEnd,midX,width,mid,mid),
    ...pathwayRun(`${id}c`,"z",landingEnd,to.z,midX,width,mid,to.top),
  ].filter(slab=>slab.size[0]>=.05&&slab.size[2]>=.05);
}

/** Attach point on a hub's rim, measured across the widest chord the run can
 *  touch: the decking then meets the rim instead of creeping over the deck's own
 *  top face (which is how these seams used to z-fight) or stopping short of it
 *  (which is a gap the collider test finds). */
const hubEdge=(t:ForestGiant,axis:"x"|"z",side:1|-1,cross:number,width:number)=>{
  const centre=axis==="x"?t.z:t.x;
  // Measure the chord where the run's near edge meets the deck, then pull the
  // attach point 0.15 m back inside the rim. Butting a straight run against a
  // round rim left a 20–25 cm sliver of air at every junction (the network only
  // hung together through the wide middle of each deck); overlapping it means the
  // decking is continuous to the walk and to the collider.
  const across=Math.max(0,Math.abs(cross-centre)-width/2);
  const at=(axis==="x"?t.x:t.z)+side*(RIM(t,across)-FOREST_PATHWAY_JOIN);
  return at;
};
/** Build a routed extension between two hubs while landing both legs on the
 * actual circular rim. `fromCross` lets a branch leave a side of a hub clear of
 * a neighbouring ladder instead of running through its climb column. */
function canopyElbow(id:string,from:ForestGiant,to:ForestGiant,fromSide:1|-1,fromCross:number,
  toSide:1|-1,toZSide:1|-1,width:number):CoverBox[]{
  const fromX=hubEdge(from,"x",fromSide,fromCross,width);
  const toX=hubEdge(to,"x",toSide,to.z,width);
  const toZ=hubEdge(to,"z",toZSide,toX,width);
  return pathwayElbow(id,{x:fromX,z:fromCross,top:from.top},
    {x:toX,z:toZ,top:to.top},width);
}

const homeToWest=pathwayRun("0","x",hubEdge(west,"x",1,.5,4),hubEdge(nW,"x",-1,.5,4),.5,4,west.top,nW.top);
const westToMidCanopy=pathwayRun("1a","x",hubEdge(nW,"x",1,.5,4),hubEdge(nWest,"x",-1,.5,4),.5,4,nW.top,nWest.top);
const midCanopyToCentreWest=pathwayRun("1b","x",hubEdge(nWest,"x",1,.5,4),hubEdge(nCW,"x",-1,.5,4),.5,4,nWest.top,nCW.top);
const centreCrossing=pathwayRun("2","x",hubEdge(nCW,"x",1,-3,4),hubEdge(nCE,"x",-1,-3,4),-3,4,nCW.top,nCE.top);
const centreEastToMidCanopy=pathwayRun("3a","x",hubEdge(nCE,"x",1,.5,4),hubEdge(nEast,"x",-1,.5,4),.5,4,nCE.top,nEast.top);
const midCanopyToEast=pathwayRun("3b","x",hubEdge(nEast,"x",1,.5,4),hubEdge(nE,"x",-1,.5,4),.5,4,nEast.top,nE.top);
const eastToHome=pathwayRun("4","x",hubEdge(nE,"x",1,.5,4),hubEdge(east,"x",-1,.5,4),.5,4,nE.top,east.top);
/** Northern loop: an L from the north spur hub down onto the centre-west deck,
 *  so the west half of the network is not a single corridor. */
const northernLoop=pathwayElbow("5",{x:hubEdge(nN,"x",1,nN.z,3),z:nN.z,top:nN.top},
  {x:nCW.x-1.5,z:hubEdge(nCW,"z",-1,nCW.x-1.5,3),top:nCW.top},3);
/** The east lane's own decking height directly above the lookout spur's foot,
 *  read off the slice it lands on so the junction is flush rather than a guess. */
/** Southern lookout branch: a direct run between two tree hubs, avoiding a
 * mid-span junction with the sloping east lane that created a stepped crossing. */
const southernSpur=pathwayRun("6","z",
  hubEdge(nEast,"z",1,40,3),hubEdge(nS,"z",-1,40,3),
  40,3,nEast.top,nS.top);
export const FOREST_CANOPY_BRIDGES: CoverBox[] = [
  ...homeToWest,...westToMidCanopy,...midCanopyToCentreWest,...centreCrossing,
  ...centreEastToMidCanopy,...midCanopyToEast,...eastToHome,
  ...northernLoop,...southernSpur,
  ...canopyElbow("7",nWest,nOuterWestLow,-1,-4,1,1,3),
  // Outer west loop goes around the home deck's north edge instead of
  // crossing its surface or the home-to-canopy lane.
  ...pathwayRun("8a","x",hubEdge(nOuterWestLow,"x",-1,nOuterWestLow.z,3),
    -110,nOuterWestLow.z,3,nOuterWestLow.top,nOuterWestLow.top),
  ...pathwayRun("8b","z",nOuterWestLow.z,nOuterWestHigh.z+3,-110,3,
    nOuterWestLow.top,nOuterWestHigh.top),
  ...pathwayRun("8c","x",-110,hubEdge(nOuterWestHigh,"x",1,nOuterWestHigh.z+3,3),
    nOuterWestHigh.z+3,3,nOuterWestHigh.top,nOuterWestHigh.top),
  ...canopyElbow("9",nEast,nOuterEastLow,1,-4,-1,1,3),
  // Mirrored outer east loop serves the extended flank without crossing the
  // central spine.
  ...pathwayRun("10a","x",hubEdge(nOuterEastLow,"x",1,nOuterEastLow.z,3),
    110,nOuterEastLow.z,3,nOuterEastLow.top,nOuterEastLow.top),
  ...pathwayRun("10b","z",nOuterEastLow.z,nOuterEastHigh.z+3,110,3,
    nOuterEastLow.top,nOuterEastHigh.top),
  ...pathwayRun("10c","x",110,hubEdge(nOuterEastHigh,"x",-1,nOuterEastHigh.z+3,3),
    nOuterEastHigh.z+3,3,nOuterEastHigh.top,nOuterEastHigh.top),
];
/** Which forest collision boxes the shared cover renderer draws: stairs and
 * pathway decking. Circular decks are rendered once as custom hatched meshes;
 * trunks, rails, boulders, parapets and ladder rungs also have dedicated meshes. */
export function forestCoverRenderedByProxy(c:CoverBox):boolean{
  if(c.ladder)return false;
  if(c.kind==="stair")return true;
  if(c.kind==="cover"&&c.ballisticId?.startsWith(FOREST_PATHWAY_ID_PREFIX))return true;
  if(c.kind==="platform")return false;
  return false;
}
/** Canopy platforms: pathways plus every hub deck (the home decks are in
 * FOREST_TREE_DECKS). Kept separate so route tests can reason about both. */
export const FOREST_CANOPY_COVER: CoverBox[] = [...FOREST_CANOPY_BRIDGES,...FOREST_CANOPY_DECKS];
/** Waist-high cover on each hub deck, beside the trunk and clear of the ladder
 * hatch and the pathway lanes that meet the rim. */
export const FOREST_CANOPY_TREE_COVER: CoverBox[] = FOREST_CANOPY_TREES.flatMap(t=>{
  // Flank the trunk along z. The ladder column and its hatch run along x, so a
  // bar parked on that axis is a waist-high wall across the top of the climb —
  // which is exactly how these two blocks used to seal the waypoint ladders.
  const top=t.top,hy=.45,w=t.trunkRadius+.85;
  return [-1,1].map(side=>({
    pos:[t.x,top+hy,t.z+side*w] as Vec3,size:[.9,hy,.55] as Vec3,
    kind:"cover" as const,material:"concrete" as const,
  }));
});
/** Low, staggered natural obstacles break the long sightline without sealing the
 *  walkway. They sit ON the pathway slices, so each one is exactly where a
 *  player has to step around it rather than floating at a stale height. */
export const FOREST_CANOPY_OBSTACLES: CoverBox[] = FOREST_CANOPY_BRIDGES
  .filter((_,i)=>i%5===2)
  .slice(0,6)
  .map((slab,i)=>{
    const along=slab.size[0]>=slab.size[2];
    const log=i%2===1;
    const w=along?.75:.45,d=along?.45:.75,hy=log?.2:.44;
    return {
      pos:[slab.pos[0]+(along?0:.9),slab.pos[1]+slab.size[1]+hy,slab.pos[2]+(along?.9:0)] as Vec3,
      size:[w,hy,d] as Vec3,kind:"cover" as const,
      ...(log?{material:"thin_wood" as const,ballisticId:`forest:path:log:${i}`}
        :{material:"concrete" as const}),
    };
  });
/** Timber posts support each long pathway run at regular intervals. Grouping by
 * authored run keeps supports distributed across the expanded network instead
 * of clustering at the first few slabs when a route gains more segments. */
export const FOREST_CANOPY_SUPPORTS: CoverBox[] = (()=>{
  const groups=new Map<string,CoverBox[]>();
  for(const slab of FOREST_CANOPY_BRIDGES){
    const id=slab.ballisticId?.slice(0,slab.ballisticId.lastIndexOf(":"));
    if(!id)continue;
    const list=groups.get(id)??[];list.push(slab);groups.set(id,list);
  }
  const supports:CoverBox[]=[];
  for(const slabs of groups.values()){
    const alongX=Math.max(...slabs.map(s=>s.pos[0]+s.size[0]))-Math.min(...slabs.map(s=>s.pos[0]-s.size[0])) >=
      Math.max(...slabs.map(s=>s.pos[2]+s.size[2]))-Math.min(...slabs.map(s=>s.pos[2]-s.size[2]));
    const lo=Math.min(...slabs.map(s=>alongX?s.pos[0]-s.size[0]:s.pos[2]-s.size[2]));
    const hi=Math.max(...slabs.map(s=>alongX?s.pos[0]+s.size[0]:s.pos[2]+s.size[2]));
    const count=Math.floor((hi-lo)/20);
    for(let i=1;i<=count;i++){
      const target=lo+(hi-lo)*i/(count+1);
      const slab=slabs.reduce((best,current)=>Math.abs((alongX?current.pos[0]:current.pos[2])-target)<
        Math.abs((alongX?best.pos[0]:best.pos[2])-target)?current:best);
      const bottom=slab.pos[1]-slab.size[1];
      if(bottom<1)continue;
      supports.push({pos:[slab.pos[0],bottom/2,slab.pos[2]] as Vec3,
        size:[.28,bottom/2,.28] as Vec3,kind:"cover" as const,material:"thin_wood" as const});
    }
  }
  return supports;
})();
/** Waist-high parapets on the home decks. The side facing the canopy bridge
 * leaves the lane open: the old continuous rail spanned z=-4.1..4.1 and was
 * the invisible block that stopped players stepping off the deck onto the
 * bridges. */
export const FOREST_TREE_PARAPETS: CoverBox[] = ([-1,1] as const).flatMap(sign=>{
  const x=sign*CTF_TREE_X;
  return ([-1,1] as const).flatMap(side=>{
    const inward=side===-sign;
    const rail=(z:number,halfZ:number,index:number)=>({
      pos:[x+side*10.3,12.65,z] as Vec3,size:[.7,.65,halfZ] as Vec3,
      kind:"cover" as const,material:"thin_wood" as const,ballisticId:`forest:parapet:${sign}:${side}:${index}`,
    });
    return [
      ...(inward?[rail(-3.25,.85,0),rail(3.25,.85,3)]:[rail(0,4.1,0)]),
      {pos:[x+side*7.7,12.65,8.0] as Vec3,size:[2.8,.65,.65] as Vec3,kind:"cover" as const,material:"thin_wood" as const,ballisticId:`forest:parapet:${sign}:${side}:1`},
      {pos:[x+side*7.7,12.65,-8.0] as Vec3,size:[2.8,.65,.65] as Vec3,kind:"cover" as const,material:"thin_wood" as const,ballisticId:`forest:parapet:${sign}:${side}:2`},
    ];
  });
});
export const FOREST_WARFARE_COVER: CoverBox[]=[
  ...FOREST_PERIMETER,
  ...FOREST_TREE_TRUNKS,
  ...FOREST_TREE_DECKS,
  ...FOREST_TREE_LADDERS,
  ...FOREST_CANOPY_COVER,
  ...FOREST_CANOPY_TREE_COVER,
  ...FOREST_TREE_STAIRS,
  ...FOREST_BASE_COVER,
  ...FOREST_TREE_PARAPETS,
  // Foliage is visual-only; fallen logs splinter while mature trunks
  // remain too thick for the thin-wood penetration profile.
  ...layout.filter(p=>p.kind!=="bush").map(p=>({
    pos:[p.x,p.kind==="tree"?2.65:p.kind==="log"?.95:p.h/2,p.z] as Vec3,
    size:[p.w,p.kind==="tree"?2.65:p.kind==="log"?.95:p.h/2,p.d] as Vec3,
    kind:p.kind==="rock"?"platform" as const:"cover" as const,
    ...(p.kind==="log"
      ?{material:"thin_wood" as const,ballisticId:forestLogCoverId(p)}
      :p.kind==="tree"?{material:"concrete" as const}:{}),
  })),
];
// All spawns are on solid ground around their home tree, outside the ramp lanes.
// Nine points a side so the valley can actually host its 9v9 ladder; the extra
// two sit on the authored rear ridge, mirrored across the valley axis.
export const FOREST_SPAWNS={
  red:[[-104,0,-29],[-84,0,-29],[-108,0,18],[-81,0,26],[-95,0,41],[-113,0,-8],[-78,0,-16],[-99,0,-44],[-112,0,33]] as Vec3[],
  blue:[[104,0,-29],[84,0,-29],[108,0,18],[81,0,26],[95,0,41],[113,0,-8],[78,0,-16],[99,0,-44],[112,0,33]] as Vec3[],
  // The valley's FFA cap is 18 operatives, so the pool carries one point per
  // player: the rear pairs plus mirrored midfield anchors.
  ffa:[[-104,0,-29],[104,0,-29],[-45,0,0],[45,0,0],[-95,0,41],[95,0,41],[-99,0,-44],[99,0,-44],[-112,0,33],[112,0,33],
    [-84,0,-29],[84,0,-29],[-81,0,26],[81,0,26],[-60,0,-29],[60,0,-29],[-60,0,26],[60,0,26]] as Vec3[],
};
