/**
 * Forest Warfare: 244 m long, predominantly rectangular wooded valley.
 * All solid shapes are shared by the renderer and both physics simulations.
 * No hidden blocking boxes: boundary rock ridges are drawn from the same
 * regionBoundary() cover boxes, and cover props are rendered at these coordinates.
 */
import type { CoverBox, Vec3 } from "./game-protocol";
import { regionBoundary, type MapRegion } from "./map-blueprints";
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
}
const giant=(x:number,z:number,deckRadius:number,trunkRadius:number,ladderSide:1|-1):ForestGiant=>({x,z,deckRadius,trunkRadius,ladderSide});
export const FOREST_BASE_TREES: readonly ForestGiant[]=[
  giant(-CTF_TREE_X,0,13,2.55,-1),giant(CTF_TREE_X,0,13,2.55,1),
];
/** Waypoint trees at the bends of the canopy route; each is a mini base with
 * cover, a ladder to the ground and bridges on its rim. */
export const FOREST_CANOPY_TREES: readonly ForestGiant[]=[
  giant(-57,2,4.5,1.15,-1),giant(-15,0,4.5,1.15,-1),
  giant(15,0,4.5,1.15,1),giant(57,2,4.5,1.15,1),
  giant(-24,-10,4,1.05,-1),giant(42,19,4,1.05,1),
];
export const FOREST_GIANTS: readonly ForestGiant[]=[...FOREST_BASE_TREES,...FOREST_CANOPY_TREES];
/** Ladder centre distance from the trunk axis; rungs rest just outside the bark. */
export const forestLadderOffset=(t:ForestGiant)=>t.trunkRadius+1.25;
export const FOREST_LADDER_X_HALF=.52,FOREST_LADDER_Z_HALF=.14;
/** Square deck hatch the climber passes through, centred on the ladder. */
export const FOREST_HATCH_HALF=1.0;
export const FOREST_DECK_BOTTOM=CTF_TREE_TOP-.48,FOREST_DECK_HALF=.24;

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
export const FOREST_OBJECTS: readonly ForestObject[] = layout;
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
  pos:[t.x,FOREST_DECK_BOTTOM/2,t.z] as Vec3,
  size:[t.trunkRadius,FOREST_DECK_BOTTOM/2,t.trunkRadius] as Vec3,
  // Vocabulary: a natural solid is "concrete" (stops rounds; a 5m bole is far
  // too deep for a Phasebreaker rail to cross). "reinforced" means plated.
  kind:"cover" as const,material:"concrete" as const,
}));

/** Vertical ladders use rung collision only (flagged `ladder`, so the client
 * climbs them at a fixed speed and bots/bullets ignore them); rails are
 * rendered, not blocking. Each rung's top is one 12/29 rise above the previous. */
export const FOREST_TREE_LADDERS: CoverBox[] = FOREST_GIANTS.flatMap(t=>{
  const x=t.x+t.ladderSide*forestLadderOffset(t),count=Math.ceil(CTF_TREE_TOP/.42),rungs:CoverBox[]=[];
  for(let i=0;i<count;i++){
    const top=CTF_TREE_TOP*(i+1)/count;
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
  const holeLo=side>0?off-FOREST_HATCH_HALF:-off-FOREST_HATCH_HALF;
  const holeHi=side>0?off+FOREST_HATCH_HALF:-off+FOREST_HATCH_HALF;
  const pieces:CoverBox[]=[];
  const push=(z:number,lo:number,hi:number)=>{
    if(hi-lo<=.05)return;
    pieces.push({pos:[t.x+(lo+hi)/2,CTF_TREE_TOP-FOREST_DECK_HALF,t.z+z] as Vec3,
      size:[(hi-lo)/2,FOREST_DECK_HALF,depth/2+.025] as Vec3,kind:"platform" as const});
  };
  for(let i=0;i<slices;i++){
    const z=-radius+(i+.5)*depth;
    const hw=Math.sqrt(Math.max(0,radius*radius-z*z))+.05;
    // Slices crossing the hatch z-band are split around the hatch x-band.
    if(Math.abs(z)<FOREST_HATCH_HALF){push(z,-hw,holeLo);push(z,holeHi,hw);}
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

/** A staggered canopy route links both home trees without a single straight bridge.
 * Segments abut each other and the tree decks at their rims (no coplanar
 * overlaps: the decks own the junctions), so the whole network is walkable
 * end to end and each waypoint tree is a small fightable clearing. */
const RIM=(t:ForestGiant,offset:number)=>Math.sqrt(Math.max(0,t.deckRadius**2-offset**2));
const deckTop=CTF_TREE_TOP,bridgeHalf=.10,bridgeCentre=deckTop-.08;
const west=FOREST_BASE_TREES[0],east=FOREST_BASE_TREES[1];
const [nW,nCW,nCE,nE,nN,nS]=FOREST_CANOPY_TREES;
// Bridges are thin timber like every fence and rail in the game: the shared
// ballistic vocabulary (thin_wood) makes them shoot-through AND destructible,
// so a squad can cut a canopy route down. Each span is its own ballistic part.
export const FOREST_BRIDGE_ID_PREFIX="forest:bridge:";
const segment=(index:number,x0:number,x1:number,z0:number,z1:number):CoverBox=>({
  pos:[(x0+x1)/2,bridgeCentre,(z0+z1)/2] as Vec3,
  size:[(x1-x0)/2,bridgeHalf,(z1-z0)/2] as Vec3,kind:"cover" as const,
  material:"thin_wood" as const,ballisticId:`${FOREST_BRIDGE_ID_PREFIX}${index}`,
});
export const FOREST_CANOPY_BRIDGES: CoverBox[] = [
  // Main route: alternating offsets and widened junctions make the route bend.
  segment(0,west.x+RIM(west,0),nW.x-RIM(nW,2),-2,2),          // home tree → west waypoint
  segment(1,nW.x+RIM(nW,0),nCW.x-RIM(nCW,2),0,4),             // west waypoint → centre-west
  segment(2,nCW.x+RIM(nCW,3),nCE.x-RIM(nCE,3),-5,-1),         // centre crossing (low lane)
  segment(3,nCE.x+RIM(nCE,2),nE.x-RIM(nE,0),0,4),             // centre-east → east waypoint
  segment(4,nE.x+RIM(nE,2),east.x-RIM(east,0),-2,2),          // east waypoint → home tree
  // A northern loop gives the west-to-centre transition a genuine alternative.
  segment(5,nN.x+RIM(nN,1),nCW.x+2,-11,-7),                   // north waypoint → below centre-west
  segment(6,nCW.x-2,nCW.x+2,-7,-RIM(nCW,0)),                  // up into the centre-west deck
  // A short southern lookout spur offers a risky alternate firing position.
  segment(7,nS.x-2,nS.x+2,4,nS.z-RIM(nS,0)),                  // off the east lane → south lookout
];
/** Which forest collision boxes the shared cover renderer draws: stairs, the
 * elevated decks and the plank bridges. Trunks, rails, boulders, parapets and
 * ladder rungs have dedicated meshes in buildForestWarfare. */
export function forestCoverRenderedByProxy(c:CoverBox):boolean{
  if(c.ladder)return false;
  if(c.kind==="stair")return true;
  if(c.pos[1]<=11.85)return false;
  return c.kind==="platform"||(c.kind==="cover"&&!!c.ballisticId?.startsWith(FOREST_BRIDGE_ID_PREFIX));
}
/** Canopy platforms: bridges plus every waypoint deck (the home decks are in
 * FOREST_TREE_DECKS). Kept separate so route tests can reason about both. */
export const FOREST_CANOPY_COVER: CoverBox[] = [...FOREST_CANOPY_BRIDGES,...FOREST_CANOPY_DECKS];
/** Waist-high cover on each waypoint deck, beside the trunk and clear of the
 * ladder hatch and the bridge lanes that meet the rim. */
export const FOREST_CANOPY_TREE_COVER: CoverBox[] = FOREST_CANOPY_TREES.flatMap(t=>{
  // Flank the trunk along z. The ladder column and its hatch run along x, so a
  // bar parked on that axis is a waist-high wall across the top of the climb —
  // which is exactly how these two blocks used to seal the waypoint ladders.
  const top=CTF_TREE_TOP,hy=.45,w=t.trunkRadius+.85;
  return [-1,1].map(side=>({
    pos:[t.x,top+hy,t.z+side*w] as Vec3,size:[.9,hy,.55] as Vec3,
    kind:"cover" as const,material:"concrete" as const,
  }));
});
/** Low, staggered natural obstacles break the long sightline without sealing the walkway. */
export const FOREST_CANOPY_OBSTACLES: CoverBox[] = [
  {pos:[-69,12.52,.25],size:[.72,.5,.62],kind:"cover",material:"concrete"},
  {pos:[-34,12.48,3.6],size:[1.05,.46,.38],kind:"cover",material:"thin_wood",ballisticId:"forest:canopy:log:west"},
  {pos:[-7,12.43,-3.4],size:[.55,.41,.55],kind:"cover",material:"concrete"},
  {pos:[7,12.49,-2.4],size:[.8,.47,.72],kind:"cover",material:"concrete"},
  {pos:[36,12.48,1.4],size:[1.1,.46,.38],kind:"cover",material:"thin_wood",ballisticId:"forest:canopy:log:east"},
  {pos:[69,12.50,-.15],size:[.7,.48,.68],kind:"cover",material:"concrete"},
];
/** Timber support posts beneath exposed bridge joints, deliberately offset from the ground lanes. */
export const FOREST_CANOPY_SUPPORTS: CoverBox[] = [
  {pos:[-71,5.9,0],size:[.28,5.9,.28],kind:"cover",material:"thin_wood"},
  {pos:[-36,5.9,2],size:[.28,5.9,.28],kind:"cover",material:"thin_wood"},
  {pos:[-2,5.9,-3],size:[.28,5.9,.28],kind:"cover",material:"thin_wood"},
  {pos:[36,5.9,2],size:[.28,5.9,.28],kind:"cover",material:"thin_wood"},
  {pos:[71,5.9,0],size:[.28,5.9,.28],kind:"cover",material:"thin_wood"},
];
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
