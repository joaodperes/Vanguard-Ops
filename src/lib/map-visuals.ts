/**
 * Visual vocabulary for each map. Colors, biome and authored landmarks live in
 * one JSON file per map; the 3D builder only knows reusable prop primitives.
 * Never use Math.random here: browser and server share collision silhouettes.
 */
import {MAP_DOCUMENTS} from "./map-documents";
import type { CoverBox, MapTheme, Vec3 } from "./game-protocol";
import type { MapBlueprint } from "./map-blueprints";
import { insideRegions, featureBoxes, type MapFeature } from "./map-blueprints";
import { stairWellSpan } from "./stair-design";
import {castleSceneryBoxes,isCastlePropKind} from "./castle-scenery";

import type {MapProp,MapVisualTheme,PropKind,SurfacePattern,SurfaceSlot,SurfaceRecipe} from "./map-theme-contract";
export {MAP_SURFACE_PATTERNS as SURFACE_PATTERNS} from "./map-theme-contract";
export type {MapProp,MapVisualTheme,PropKind,SurfacePattern,SurfaceSlot,SurfaceRecipe} from "./map-theme-contract";
export type MapSurfaceRecipes = Record<SurfaceSlot,SurfaceRecipe>;
/** Shared runtime/editor façade recipes, blended by the renderer in linear color space. */
export const CITY_USE_FACADE_COLORS:Record<string,number>={
  house:0xac866c,cafe:0xb87d58,supermarket:0x548477,
  bakery:0xbf9569,apartments:0x8993a4,office:0x577b9c,
  hotel:0x9e7396,library:0x8b7862,diner:0xa94d66,church:0x9c8873,
  clinic:0x9abfc2,workshop:0x827d68,gallery:0xb0a3bb,
  florist:0x82a979,gym:0x648d96,
};
export const CITY_FACADE_TINTS:Record<string,number>={
  brick:0xa45b48,stucco:0xd1bba0,concrete:0x92949b,
  glass:0x638aa2,timber:0x947556,industrial:0x777e86,
};
export const MAP_VISUAL_THEMES:Record<string,MapVisualTheme>=Object.fromEntries(Object.entries(MAP_DOCUMENTS).map(([id,d])=>[id,d.theme]));

export function visualThemeForMap(id:string,templateMapId?:string):MapVisualTheme {
  const own=MAP_VISUAL_THEMES[id] ?? MAP_VISUAL_THEMES[templateMapId ?? ""] ?? MAP_VISUAL_THEMES.compound;
  const parent=own.inheritPropsFrom ? MAP_VISUAL_THEMES[own.inheritPropsFrom] : undefined;
  return parent ? {...own, props:[...parent.props,...own.props]} : own;
}
const numberColor=(s:string)=>Number.parseInt(s.slice(1),16);
export function paletteToGameTheme(spec:MapVisualTheme,base:MapTheme):MapTheme {
  const p=spec.palette;
  return {
    ...base, floor:numberColor(p.floor),floorPattern:numberColor(p.grid),
    wall:numberColor(p.wall),cover:numberColor(p.cover),coverAccent:numberColor(p.accent),
    platform:numberColor(p.platform),stair:numberColor(p.stair),sky:p.sky,fog:p.fog,
    gridColor:numberColor(p.grid),ambient:spec.ambient,
  };
}

function hashed(seed:string):number {
  let h=2166136261;
  for(let i=0;i<seed.length;i++)h=Math.imul(h^seed.charCodeAt(i),16777619);
  return (h>>>0)/4294967296;
}
/**
 * Add atmospheric foliage along the outer edges and within courtyards.
 * Keep generated trees away from spawns and built geometry. The centre
 * stays open for actual gunfights and the foliage never forms a wall.
 */
export function mapProps(id:string,plan:MapBlueprint,theme:MapVisualTheme,extraSpawns:Vec3[]=[]):MapProp[] {
  const spawns=[...plan.spawns.ffa,...plan.spawns.red,...plan.spawns.blue,...extraSpawns];
  // Never show the generic RESIDENCE placard, including authored city houses.
  // Keep named commercial and civic signs unchanged on both day/night variants.
  const city = theme.biome === "city" || theme.biome === "city_day";
  const result=[...theme.props].filter(p=>insideRegions(p.x,p.z,plan.regions,2))
    .map(p => city && p.kind === "building" && p.text?.trim().toUpperCase() === "RESIDENCE"
      ? { ...p, text: undefined } : p);
  const authoredBuildings=result.filter(p=>p.kind==="building");
  // Both Afterlight editions compile the EXACT same authored geometry. Vary the
  // lot dimensions, floor heights, entrances and functions; keep roads walkable.
  if(theme.biome==="city"||theme.biome==="city_day"){
    result.push({kind:"garden",x:0,z:0,w:80,d:80});
    result.push({kind:"bandstand",x:0,z:0,w:16,d:16,h:5});
    for(let x=-30;x<=30;x+=12)for(let z=-30;z<=30;z+=12){
      if(Math.hypot(x,z)<14||Math.abs(x)<5&&Math.abs(z)<26)continue;
      result.push({kind:(x+z)%24===0?"bench":"tree",x,z,h:6.8});
    }
    const purposes=["house","cafe","supermarket","apartments","bakery","office","hotel","library","diner","clinic","workshop","gallery","florist","gym"] as const;
    const facades=["brick","stucco","concrete","glass","timber","industrial"] as const;
    const signs:Record<(typeof purposes)[number],string>={
      house:"",cafe:"CAFÉ",supermarket:"SUPERMARKET",
      apartments:"APARTMENTS",bakery:"BAKERY",office:"OFFICES",
      hotel:"HOTEL",library:"LIBRARY",diner:"DINER",
      clinic:"CLINIC",workshop:"WORKSHOP",gallery:"GALLERY",florist:"FLOWERS",gym:"FITNESS",
    };
    const buildings:MapProp[]=[];
    const addBuilding=(draft:MapProp)=>{
      const key=Math.round(draft.x)+":"+Math.round(draft.z);
      const lotId=draft.lotId??("city:"+Math.round(draft.x*100)+":"+Math.round(draft.z*100));
      if(plan.cityBuildingDisabled?.includes(lotId))return;
      const prop:MapProp={...draft,lotId,
        facade:draft.facade??facades[Math.floor(hashed("facade:"+key)*facades.length)],
        roofAccess:draft.roofAccess??(hashed("roof:"+key)<(draft.use==="house"?.19:.39) && (draft.d??20)>=18),
      };
      const w=prop.w??20,d=prop.d??20;
      // Avoid the actual park square (not just a radial exclusion), allow
      // close-in infill without swallowing the public walking paths.
      if(Math.abs(prop.x)<40+w/2+5 && Math.abs(prop.z)<40+d/2+5)return;
      const edgeShopfront=w<=11.5&&d<=14.5&&prop.roofAccess===false;
      if(edgeShopfront){
        // Boundary shops can sit a couple of metres from a district wall.
        // Test *all* corners, not just a large circular setback from its
        // centre; no walls or stairs are allowed outside the playable union.
        if(!([-1,1] as const).every(sx=>([-1,1] as const).every(sz=>
          insideRegions(prop.x+sx*w/2,prop.z+sz*d/2,plan.regions,1.45))))return;
      }else if(!insideRegions(prop.x,prop.z,plan.regions,Math.max(w,d)/2+3.5))return;
      if([...authoredBuildings,...buildings].some(q=>Math.abs(prop.x-q.x)<(w+(q.w??20))/2+4 &&
        Math.abs(prop.z-q.z)<(d+(q.d??20))/2+4))return;
      const boxes=cityBuildingBoxes(prop);
      if(boxes.some(c=>spawns.some(s=>s[1]<c.pos[1]+c.size[1]+.3 &&
        s[1]+1.8>c.pos[1]-c.size[1] &&
        Math.abs(s[0]-c.pos[0])<c.size[0]+2.6 &&
        Math.abs(s[2]-c.pos[2])<c.size[2]+2.6)))return;
      buildings.push(prop);result.push(prop);
    };
    // Reserve small residential lots on all four park frontages FIRST.
    // Legacy arena spawns crowd several obvious lots, so probe extra
    // deterministic positions and keep at most two safe houses per frontage.
    // addBuilding still rejects spawn collisions, overlapping lots and park
    // intrusions; never bypass those constraints to meet the infill target.
    const infillOffsets=[-27,0,27,-36,-18,-9,9,18,36];
    for(const side of [-1,1])for(const onXAxis of [true,false]){
      let placed=0;
      for(const offset of infillOffsets){
        const x=onXAxis?side*55:offset,z=onXAxis?offset:side*55;
        const before=buildings.length;
        addBuilding({kind:"building",x,z,w:14,d:15,h:4.6,use:"house",
          shape:"narrow",stairSide:side>0?"east":"west"});
        if(buildings.length>before && ++placed===2)break;
      }
    }
    // Additional residential lots in the wider districts (from dev). They
    // follow the same footprint, overlap and spawn checks as park infill.
    for(const side of [-1,1])for(const offset of [-40,-20,0,20,40])
      for(const [x,z] of [[side*78,offset],[offset,side*78]])
        addBuilding({kind:"building",x,z,w:14,d:15,h:4.6,use:"house",
          shape:"narrow",stairSide:side>0?"east":"west"});
    // 32m urban blocks, with narrow homes among bigger civic / retail
    // buildings. The old 40m grid left 25m+ dead zones around the park.
    for(let x=-180;x<=180;x+=32)for(let z=-180;z<=180;z+=32){
      const n=Math.floor(hashed("use:"+x+":"+z)*purposes.length);
      const use=purposes[n];
      const variant=hashed("shape:"+x+":"+z);
      const shape:MapProp["shape"]=variant<.28?"round":variant<.52?"narrow":"rect";
      const w=shape==="round"?20:shape==="narrow"?13:use==="supermarket"?26:use==="hotel"?23:18+Math.floor(hashed("width:"+x+":"+z)*4)*2;
      const d=shape==="round"?20:shape==="narrow"?23:use==="supermarket"?25:18+Math.floor(hashed("depth:"+x+":"+z)*4)*2;
      const baseHeight=use==="hotel"?10.4:use==="apartments"?9.1:use==="office"?8.2:
        use==="house"?4.8:use==="supermarket"?6.1:use==="cafe"?5.4:
        use==="clinic"?7.1:use==="workshop"?5.3:use==="gallery"?6.8:
        use==="gym"?7.2:use==="florist"?4.9:6.5;
      const h=shape==="round"?Math.min(6.6,baseHeight):baseHeight;
      const jitterX=(hashed("offsetX:"+x+":"+z)-.5)*1.2;
      const jitterZ=(hashed("offsetZ:"+x+":"+z)-.5)*1.2;
      addBuilding({kind:"building",x:x+jitterX,z:z+jitterZ,w,d,h,use,shape,
        stairSide:hashed("stairs:"+x+":"+z)<.5?"east":"west",text:signs[use]});
    }
    // Slim 10x13 shopfronts and row homes follow OUTER district walls.
    // They are deliberately added after the large blocks, filling otherwise
    // empty 20m+ roadside gaps while retaining existing spawn clearance.
    const microUses:(typeof purposes)[number][]=["house","bakery","workshop","florist","cafe","house"];
    let fringeIndex=0;
    for(const r of plan.regions){
      const placement=(x:number,z:number)=>{
        const use=microUses[fringeIndex++%microUses.length];
        const w=10.2,d=12.8,h=4.5+Math.round(hashed("edge-height:"+x+":"+z)*2)*.55;
        addBuilding({kind:"building",x:Math.round(x*10)/10,z:Math.round(z*10)/10,
          w,d,h,use,shape:"narrow",roofAccess:false,
          facade:facades[Math.floor(hashed("edge-facade:"+x+":"+z)*facades.length)],
          text:signs[use]});
      };
      const startZ=r.z-r.d/2+9,endZ=r.z+r.d/2-9;
      for(let z=startZ;z<=endZ;z+=17){
        placement(r.x-r.w/2+5.1+1.9,z);
        placement(r.x+r.w/2-5.1-1.9,z);
      }
      const startX=r.x-r.w/2+8,endX=r.x+r.w/2-8;
      for(let x=startX;x<=endX;x+=17){
        placement(x,r.z-r.d/2+6.4+1.9);
        placement(x,r.z+r.d/2-6.4-1.9);
      }
    }
    // Independent pedestrian lighting replaces the former sparse
    // building-based 30% chance. The same seed applies to day and night.
    // Avoid façade intersections, exits, stairs, spawns and park planting.
    const lamps:MapProp[]=[];
    const candidates:[number,number][]=[];
    for(let x=-174;x<=174;x+=24)for(let z=-174;z<=174;z+=24){
      if(hashed("streetlamp:"+x+":"+z)<.31)continue;
      candidates.push([x,z]);
    }
    for(const side of [-1,1])for(let t=-32;t<=32;t+=16){
      candidates.push([side*44,t],[t,side*44]);
    }
    for(const [x,z] of candidates){
      if(lamps.length>=62)break;
      if(!insideRegions(x,z,plan.regions,2.6))continue;
      if(Math.abs(x)<40.5&&Math.abs(z)<40.5)continue;
      if(spawns.some(p=>Math.hypot(p[0]-x,p[2]-z)<6))continue;
      if(lamps.some(p=>Math.hypot(p.x-x,p.z-z)<13))continue;
      if([...authoredBuildings,...buildings].some(p=>
        Math.abs(x-p.x)<(p.w??20)/2+2.1&&Math.abs(z-p.z)<(p.d??20)/2+2.1))continue;
      if(buildings.some(p=>cityBuildingBoxes(p).some(c=>c.kind==="stair"&&
        Math.abs(x-c.pos[0])<c.size[0]+2&&Math.abs(z-c.pos[2])<c.size[2]+2)))continue;
      lamps.push({kind:"lamp",x,z,h:6.7,color:"#ffd69a"});
    }
    result.push(...lamps);
    const sourceBuildings=result.filter(p=>p.kind==="building");
    const fixedOrientation=new Set(sourceBuildings.filter(p=>p.turns!==undefined));
    let oriented=[...sourceBuildings];
    // Two deterministic relaxation passes account for neighbouring lots that
    // themselves rotate away from a dead-end street during the first pass.
    for(let pass=0;pass<2;pass++)for(let i=0;i<oriented.length;i++){
      const building=oriented[i];
      if(fixedOrientation.has(sourceBuildings[i]))continue;
      const neighbors=oriented.filter(q=>q!==building&&
        Math.abs(q.x-building.x)<22&&Math.abs(q.z-building.z)<22);
      const turns=cityEntranceQuarter(building,neighbors,plan.regions,spawns);
      oriented[i]={...building,turns:turns as 0|1|2|3};
    }
    for(let i=0;i<sourceBuildings.length;i++){
      const original=sourceBuildings[i],index=result.indexOf(original);
      if(index>=0)result[index]=oriented[i];
    }
  } else {
    const frequency=Math.ceil(theme.vegetation*(theme.biome==="highlands"?36:theme.biome==="jungle"?48:18));
  for(let r=0;r<plan.regions.length;r++){
    const region=plan.regions[r];
    for(let n=0;n<frequency;n++){
      const x=region.x+(hashed(id+":x:"+r+":"+n)-.5)*region.w*.82;
      const z=region.z+(hashed(id+":z:"+r+":"+n)-.5)*region.d*.82;
      if(!insideRegions(x,z,plan.regions,5))continue;
      if(spawns.some(p=>Math.hypot(p[0]-x,p[2]-z)<9))continue;
      if(plan.features.some(f=>Math.abs(f.x-x)<f.w/2+5&&Math.abs(f.z-z)<f.d/2+5))continue;
      // Avoid clutter over the inherited centre, which already contains cover.
      if(r===0&&Math.abs(x)<36&&Math.abs(z)<36)continue;
      const kind:PropKind=theme.biome==="jungle"?(n%4===0?"bush":"tree"):
        theme.biome==="highlands"?(n%2===0?"rock":"tree"):"bush";
      result.push({kind,x:Math.round(x),z:Math.round(z),h:kind==="tree"?9+hashed(id+":h:"+n+r)*5:kind==="rock"?2.5:1.6,
        w:kind==="rock"?4:undefined,d:kind==="rock"?3:undefined});
    }
  }
  }
  // Deterministic visual/physics parity: do not render an actor-blocking
  // structure whose generated hitboxes would be missing or intersect a spawn.
  const solidKinds=new Set<PropKind>(["tree","rock","ruin","temple","shop","building","container","boat","dock",
  "ancient_statue","stone_obelisk","brazier_pedestal","stone_arch","carved_stela","vine_column",
  "rail_signal","snow_shed","freight_car","ice_block","plow_blade","buffer_stop","signal_gantry",
  "cell_block","vault_door","cctv_mast","server_blade","evidence_shelf","decon_shower","pipe_collar",
  "turbine_housing","penstock","draft_tube","spillway_gate","switchgear","maintenance_crane","flood_siren",
  "cryo_pod","holo_table","reactor_pylon","cargo_pod","airlock_portal","shield_emitter","sensor_array",
  "molten_crucible","robotic_arm","cooling_silo","transformer_bank","foundry_hopper",
  "furnace","conveyor","hydraulic_press","vent_stack","storage_rack","generator","steel_coil",
  "castle_building","castle_well","castle_stall","castle_cart","castle_target","castle_barrel","castle_brazier"]);
  const stairways=result.filter(p=>p.kind==="building"||p.kind==="bandstand")
    .flatMap(p=>(p.kind==="building"?cityBuildingBoxes(p):cityBandstandBoxes(p)).filter(c=>c.kind==="stair"));
  const radiusOf=(p:MapProp,axis:"x"|"z")=>{
    if(p.kind==="tree")return 0.5;
    if(p.kind==="ancient_statue"||p.kind==="stone_obelisk"||p.kind==="brazier_pedestal"||
       p.kind==="carved_stela"||p.kind==="vine_column"||
       p.kind==="rail_signal"||p.kind==="snow_shed"||p.kind==="freight_car"||
       p.kind==="ice_block"||p.kind==="plow_blade"||p.kind==="buffer_stop"||p.kind==="signal_gantry"||
       p.kind==="cell_block"||p.kind==="vault_door"||p.kind==="cctv_mast"||
       p.kind==="server_blade"||p.kind==="evidence_shelf"||p.kind==="decon_shower"||p.kind==="pipe_collar"||
       p.kind==="turbine_housing"||p.kind==="penstock"||p.kind==="draft_tube"||
       p.kind==="spillway_gate"||p.kind==="switchgear"||p.kind==="maintenance_crane"||p.kind==="flood_siren"||
       p.kind==="cryo_pod"||p.kind==="holo_table"||p.kind==="reactor_pylon"||
       p.kind==="cargo_pod"||p.kind==="shield_emitter"||p.kind==="sensor_array"||
       p.kind==="molten_crucible"||p.kind==="robotic_arm"||p.kind==="cooling_silo"||
       p.kind==="transformer_bank"||p.kind==="foundry_hopper"||
       p.kind==="furnace"||p.kind==="conveyor"||p.kind==="hydraulic_press"||
       p.kind==="vent_stack"||p.kind==="storage_rack"||p.kind==="generator"||p.kind==="steel_coil"){
      return ((axis==="x"?p.w:p.d)??2.8)/2;
    }
    return ((axis==="x"?p.w:p.d)??(p.kind==="rock"?(axis==="x"?4:3):(axis==="x"?8:7)))/2;
  };
  return result.filter(p=>{
    if(p.kind==="tree"||p.kind==="bush"||p.kind==="bench"){
      if(stairways.some(c=>Math.abs(c.pos[0]-p.x)<c.size[0]+3&&
        Math.abs(c.pos[2]-p.z)<c.size[2]+3))return false;
    }
    if(!solidKinds.has(p.kind))return true;
    if(isCastlePropKind(p.kind))
      // A dungeon spawn beneath a courtyard prop must not hide its upper-floor model.
      return !castleSceneryBoxes(p).some(c=>spawns.some(s=>
        s[1]<c.pos[1]+c.size[1]+.3 && s[1]+1.8>c.pos[1]-c.size[1] &&
        Math.abs(s[0]-c.pos[0])<c.size[0]+1.25 &&
        Math.abs(s[2]-c.pos[2])<c.size[2]+1.25));
    if(p.kind==="building")
      // Same 3D spawn clearance as addBuilding: elevated spawns must not
      // disqualify safe residences many metres below them.
      return !cityBuildingBoxes(p).some(c=>spawns.some(s=>
        s[1]<c.pos[1]+c.size[1]+.3 && s[1]+1.8>c.pos[1]-c.size[1] &&
        Math.abs(s[0]-c.pos[0])<c.size[0]+2.6 &&
        Math.abs(s[2]-c.pos[2])<c.size[2]+2.6));
    if(p.kind==="stone_arch"||p.kind==="airlock_portal")
      return !propColliders([p],[]).some(c=>spawns.some(s=>
        s[1]<c.pos[1]+c.size[1]+.3 && s[1]+1.8>c.pos[1]-c.size[1] &&
        Math.abs(s[0]-c.pos[0])<c.size[0]+1.8 &&
        Math.abs(s[2]-c.pos[2])<c.size[2]+1.8));
    if(p.kind!=="container"&&(p.y??0)>=2.4)
      return !spawns.some(s=>s[1]+1.8>(p.y??0) && s[1]<(p.y??0)+(p.h??3)+.3 &&
        Math.abs(s[0]-p.x)<radiusOf(p,"x")+2.4 && Math.abs(s[2]-p.z)<radiusOf(p,"z")+2.4);
    const coversExistingFeature=p.kind!=="container"&&plan.features.some(f=>f.kind==="cover"&&
      Math.abs(f.x-p.x)<Math.max(1.2,f.w*.45)&&Math.abs(f.z-p.z)<Math.max(1.2,f.d*.45));
    if(coversExistingFeature)return true;
    const radiusX=radiusOf(p,"x");
    const radiusZ=radiusOf(p,"z");
    return !spawns.some(s=>Math.abs(s[0]-p.x)<radiusX+3&&Math.abs(s[2]-p.z)<radiusZ+3);
  });
}
/** Collision parity: solid props participate in server/bot/player hit tests.
 * Low foliage is atmospheric; trees have slender trunks only, not an invisible
 * solid canopy. Shop fronts/ruins are solid exteriors, not fictitious entrances.
 */

/** Purpose-built physical furniture and partition walls, mirrored in Three.js.
 * The rear room is separated by a real wall with a 3.4m doorway. The main
 * entrance and any interior flight aisle remain unobstructed.
 */
export type CityFixtureStyle = "partition"|"bed"|"sofa"|"table"|"counter"|
  "shelf"|"desk"|"cabinet"|"workbench"|"plant"|"bench"|"display"|
  "locker"|"reception"|"espresso"|"oven"|"checkout"|"treadmill"|
  "exam_bed"|"sculpture"|"server_rack"|"television"|"pew"|"altar"|"lectern";
export interface CityFixture { x:number;z:number;w:number;d:number;h:number;style:CityFixtureStyle }
export function cityInteriorFixtures(p:MapProp):CityFixture[]{
  const w=p.w??20,d=p.d??20,access=p.roofAccess??true,round=p.shape==="round";
  const out:CityFixture[]=[];
  if(p.use==="church"){
    for(const z of [-d*.22,0,d*.22])for(const x of [-w*.18,w*.18])
      out.push({x,z,w:2.7,d:.9,h:1.05,style:"pew"});
    out.push({x:0,z:-d*.36,w:4.2,d:1.5,h:1.25,style:"altar"});
    out.push({x:-2.7,z:-d*.27,w:.9,d:1,h:1.55,style:"lectern"});
    return out;
  }
  const wallZ=-d*.15,doorHalf=1.7,left=-w/2+.7,right=access&&!round?w/2-4.25:w/2-.7;
  if(-doorHalf-left>.35)out.push({x:(left-doorHalf)/2,z:wallZ,w:-doorHalf-left,d:.24,h:2.85,style:"partition"});
  if(right-doorHalf>.35)out.push({x:(doorHalf+right)/2,z:wallZ,w:right-doorHalf,d:.24,h:2.85,style:"partition"});
  const dims:Record<CityFixtureStyle,[number,number,number]>={
    partition:[1,.24,2.85],bed:[2.1,2.7,.9],sofa:[2.8,1.15,1.2],
    table:[1.65,1.55,.8],counter:[2.8,1,1.2],shelf:[1.1,3.0,2.05],
    desk:[2.5,1.15,1.15],cabinet:[1.4,.82,2],workbench:[2.6,1.1,1.2],
    plant:[1,1,1.6],bench:[2.2,1,.96],display:[1.9,1.15,1.5],
    locker:[1.4,.85,2.1],reception:[2.9,1,1.2],
    espresso:[1.65,.85,1.35],oven:[2.0,1.4,1.65],checkout:[1.6,1.0,1.15],
    treadmill:[1.2,2.5,1.25],exam_bed:[1.9,2.3,1.05],
    sculpture:[1.2,1.2,1.65],server_rack:[1.35,1.0,2.15],
    television:[1.55,.45,1.45],pew:[2.7,.9,1.05],altar:[4.2,1.5,1.25],lectern:[.9,1,1.55],
  };
  // Every function has its own fixtures and several different layouts.
  // Seed variations by the lot, not by map ID: day/night remain identical.
  const rooms:Record<NonNullable<MapProp["use"]>,readonly CityFixtureStyle[]>={
    house:["bed","cabinet","sofa","table","television","plant","shelf","desk"],
    apartments:["bed","cabinet","desk","sofa","television","shelf","table","plant"],
    cafe:["counter","espresso","table","table","display","shelf","plant","bench"],
    supermarket:["shelf","checkout","shelf","cabinet","shelf","display","shelf","shelf"],
    bakery:["oven","counter","display","shelf","table","espresso","cabinet","bench"],
    office:["desk","server_rack","desk","cabinet","plant","desk","shelf","reception"],
    hotel:["bed","cabinet","reception","sofa","television","plant","desk","bench"],
    library:["shelf","desk","shelf","bench","shelf","shelf","plant","table"],
    church:[],
    diner:["counter","table","bench","table","espresso","checkout","bench","cabinet"],
    clinic:["exam_bed","cabinet","reception","bench","desk","shelf","plant","exam_bed"],
    workshop:["workbench","shelf","workbench","cabinet","locker","workbench","shelf","bench"],
    gallery:["sculpture","display","display","bench","sculpture","display","plant","desk"],
    florist:["plant","counter","plant","shelf","display","plant","plant","table"],
    gym:["treadmill","locker","bench","treadmill","bench","locker","plant","treadmill"],
  };
  const layout=rooms[p.use??"house"],seed=(p.lotId??"authored")+":"+Math.round(p.x*10)+":"+Math.round(p.z*10);
  const varied=Math.floor(hashed("interior-var:"+seed)*3);
  // Candidate rows hug the walls; preserve an unobstructed central entrance
  // and passage to the rear room. Roof-access buildings reserve the entire
  // east-side staircase aisle, including the upper hatch approach.
  const rowZ=[-d*.33,d*.20,-d*.055,d*.36];
  for(let row=0;row<4;row++)for(let side=0;side<2;side++){
    const slot=row*2+side;
    const index=slot===0?0:1+((slot-1+varied*2)%(layout.length-1));
    const style=layout[index];
    const [fw,fd,fh]=dims[style];
    const leftSide=side===0;
    if(access&&!round&&!leftSide)continue;
    const baseX=leftSide?-w*.30:w*.30;
    const wobble=(hashed("furniture-x:"+seed+":"+slot)-.5)*.35;
    const x=baseX+wobble;
    const z=rowZ[row]+(hashed("furniture-z:"+seed+":"+slot)-.5)*.42;
    if(Math.abs(x)+fw/2>w/2-.68||Math.abs(z)+fd/2>d/2-.73)continue;
    if(Math.abs(x)<fw/2+1.7)continue;
    if(access&&!round&&x+fw/2>w/2-4.75)continue;
    if(Math.abs(z-wallZ)<fd/2+.45)continue;
    if(out.some(q=>Math.abs(q.x-x)<(q.w+fw)/2+.28&&Math.abs(q.z-z)<(q.d+fd)/2+.28))continue;
    out.push({x,z,w:fw,d:fd,h:fh,style});
  }
  return out;
}
/**
 * Shared physics and visual envelope. Rectangular and narrow buildings have
 * functional interior roof hatches; round buildings use a stepped octagonal
 * shell and a roof accessed from a separate exterior stair.
 */
/** Roof openings are only legal when the interior has a reliably climbable
 * stair flight. Narrow/steep structures use an intact roof and exterior
 * fire escape instead of exposing a fatal, unreachable hatch. */
/** Run reserved for the front wall, the entrance and the well edge inside a
 *  city block: the flight spans the rest of the building's depth. */
const CITY_STAIR_RUN_INSET=4.6;

export function cityHasUsableInteriorStairs(p:MapProp):boolean{
  if(p.roofAccess===false||p.shape==="round")return false;
  const odd=(((p.turns??0)%4)+4)%4%2===1;
  const w=odd?(p.d??20):(p.w??20),d=odd?(p.w??20):(p.d??20),h=p.h??6.4;
  // Same flight the builder will lay out: a tread narrower than the design
  // minimum is not a staircase, it is a ramp with delusions.
  const tread=(d-CITY_STAIR_RUN_INSET)/Math.ceil(h/.39);
  return w>=15.5&&d>=16&&tread>=.55&&h<=7.2;
}
/** Collision material is an authored gameplay role, not guessed from a facade
 * color. Thin interior furniture can be shot through and destroyed; the heavy
 * machinery and the building envelope cannot.
 */
export function cityFixtureMaterial(style:CityFixtureStyle):
  "thin_wood"|"light_cover"|"reinforced" {
  // Ordinary interior decoration is timber and can be destroyed; heavy machinery
  // remains reinforced. This keeps the same material contract in solo and online play.
  if(["oven","server_rack","treadmill","locker","espresso"].includes(style))return "reinforced";
  return "thin_wood";
}
export function cityFixtureBallisticId(p:MapProp,index:number):string{
  return `city:fixture:${p.lotId??(`${p.x}:${p.z}`)}:${index}`;
}
/** World-space outward normal for a city's front entrance (+local Z).
 * The same quarter-turn is applied by the visible building group and collision. */
export function cityEntranceDirection(p:MapProp):[number,number]{
  const quarter=(((p.turns??0)%4)+4)%4;
  return [[0,1],[1,0],[0,-1],[-1,0]][quarter] as [number,number];
}
/** Pick the quarter-turn whose front door opens onto the clearest playable
 * street, rather than into the neighbouring lot. This is deterministic and
 * only rotates generated/authored buildings that did not specify an orientation. */
function cityEntranceQuarter(p:MapProp,others:readonly MapProp[],regions:readonly import("./map-blueprints").MapRegion[],spawns:readonly Vec3[]):number{
  let best=0,bestScore=-Infinity;
  const prepared=others.filter(q=>q!==p).map(q=>cityBuildingBoxes(q));
  for(let quarter=0;quarter<4;quarter++){
    const candidate={...p,turns:quarter as 0|1|2|3};
    const [nx,nz]=cityEntranceDirection(candidate);
    const qodd=quarter%2===1,d=qodd?(p.w??20):(p.d??20);
    let score=0;
    for(const distance of [1.2,2.5,3.8,5.1,6.4,7.7]){
      const x=p.x+nx*(d/2+distance),z=p.z+nz*(d/2+distance);
      if(insideRegions(x,z,regions,1))score+=8;else score-=22;
      const blocked=prepared.some(boxes=>boxes.some(c=>
        c.pos[1]-c.size[1]<1.9&&c.pos[1]+c.size[1]>.05&&
        Math.abs(x-c.pos[0])<c.size[0]+.48&&Math.abs(z-c.pos[2])<c.size[2]+.48));
      if(blocked)score-=20+Math.max(0,7.7-distance)*2;
    }
    const own=cityBuildingBoxes(candidate);
    if(own.some(c=>spawns.some(s=>s[1]<c.pos[1]+c.size[1]+.3&&s[1]+1.8>c.pos[1]-c.size[1]&&
      Math.abs(s[0]-c.pos[0])<c.size[0]+.4&&Math.abs(s[2]-c.pos[2])<c.size[2]+.4)))score-=1000;
    if(score>bestScore){bestScore=score;best=quarter;}
  }
  return best;
}

/** Shared collision geometry for the walkable bell-tower ladder. The renderer
 * draws these same frame, rings and rungs with detailed meshes. */
export function cityChurchTowerBoxes(p:MapProp):CoverBox[]{
  if(p.use!=="church")return [];
  const quarter=(((p.turns??0)%4)+4)%4,odd=quarter%2===1;
  const h=p.h??6.4;
  const cosine=[1,0,-1,0][quarter],sine=[0,1,0,-1][quarter],base=p.y??0;
  const boxes:CoverBox[]=[];
  const put=(x:number,y:number,z:number,hx:number,hy:number,hz:number,kind:"cover"|"platform"|"stair"="cover")=>{
    const wx=p.x+cosine*x+sine*z,wz=p.z-sine*x+cosine*z;
    boxes.push({kind,pos:[wx,base+y,wz],size:[odd?hz:hx,hy,odd?hx:hz],
      ...(kind==="cover"?{material:"reinforced" as const}:{})});
  };
  const tx=0,tz=0,wall=.14,wallH=4.4,ladderX=1.0;
  for(const side of [-1,1]){
    put(tx+side*1.85,h+wallH,tz,wall,wallH,wall);
    put(tx,h+wallH,tz+side*1.85,1.85,wallH,wall);
  }
  const ring=(y:number)=>{
    // The ladder hugs the inside of the east wall. Notch both ring levels at
    // its climb column instead of burying a centered rung ladder in the slab.
    put(tx-1.8,y,tz,.3,.14,2.1,"platform");
    for(const side of [-1,1]){
      put(tx+1.55,y,tz+side*1.35,.55,.14,.75,"platform");
      put(tx-1.25,y,tz+side*1.55,.25,.14,.55,"platform");
    }
    // A broad landing tongue occupies the west half of the shaft. Its edge is
    // 0.5 m clear of the wall-mounted ladder, so the crest is open to step off.
    put(tx-.5,y,tz,1.0,.14,1.7,"platform");
  };
  ring(h+3.0);ring(h+8.8-.14);
  const count=Math.ceil(8.8/.42),rise=8.8/count;
  for(let i=0;i<count;i++){
    const wx=p.x+cosine*ladderX,wz=p.z-sine*ladderX;
    boxes.push({kind:"stair",ladder:true,
      pos:[wx,base+h+(i+1)*rise-.07,wz],
      size:[odd?.06:.56,.07,odd?.56:.06]});
  }
  return boxes;
}

export function cityBuildingBoxes(p:MapProp):CoverBox[]{
  const quarter=(((p.turns??0)%4)+4)%4;
  const odd=quarter%2===1;
  // Width/depth in authored JSON are always WORLD extents. Building layout
  // is constructed in its own coordinates, then quarter-turned as a whole.
  const w=odd?(p.d??20):(p.w??20),d=odd?(p.w??20):(p.d??20),h=p.h??6.4;
  const cosine=[1,0,-1,0][quarter],sine=[0,1,0,-1][quarter];
  const wall=.42,door=Math.min(5,w*.31);
  const a:CoverBox[]=[];
  const put=(x:number,y:number,z:number,hx:number,hy:number,hz:number,kind:"cover"|"platform"|"stair"="cover",material:CoverBox["material"]="reinforced",ballisticId?:string)=>{
    if(hx>.01&&hy>.01&&hz>.01)a.push({
      kind,pos:[p.x+cosine*x+sine*z,(p.y??0)+y,p.z-sine*x+cosine*z],
      size:[odd?hz:hx,hy,odd?hx:hz],
      ...(kind==="cover"?{material,ballisticId}:{}),
    });
  };
  if(p.shape==="round"){
    // Twelve connected orthogonal faces approximate an octagon without
    // introducing rotated hitboxes (server/player physics uses AABBs).
    const X=w/2,Z=d/2,shoulderX=X*.64,shoulderZ=Z*.64;
    put(0,h/2,-Z,shoulderX,h/2,wall);
    for(const side of [-1,1]){
      put(side*shoulderX,h/2,-(Z+shoulderZ)/2,wall,h/2,(Z-shoulderZ)/2);
      put(side*(X+shoulderX)/2,h/2,-shoulderZ,(X-shoulderX)/2,h/2,wall);
      put(side*X,h/2,0,wall,h/2,shoulderZ);
      put(side*(X+shoulderX)/2,h/2,shoulderZ,(X-shoulderX)/2,h/2,wall);
      put(side*shoulderX,h/2,(Z+shoulderZ)/2,wall,h/2,(Z-shoulderZ)/2);
      put(side*(shoulderX+door/2)/2,h/2,Z,(shoulderX-door/2)/2,h/2,wall);
    }
    put(0,(h+2.5)/2,Z,door,(h-2.5)/2,wall);
    // Walkable roof follows the smaller stepped footprint.
    const roofKind=p.roofAccess??true?"platform":"cover";
    put(0,h+.16,0,X*.65,.16,Z,roofKind);
    put(-(X*.825),h+.16,0,X*.175,.16,Z*.63,roofKind);
    put(X*.825,h+.16,0,X*.175,.16,Z*.63,roofKind);
  }else{
    put(0,h/2,-d/2,w/2,h/2,wall);
    put(-w/2,h/2,0,wall,h/2,d/2);
    put(w/2,h/2,0,wall,h/2,d/2);

    // Keep the street entrance and add a separate entrance aligned with the
    // interior stair aisle; otherwise the first treads sit behind a solid wall.
    const interiorStairs=cityHasUsableInteriorStairs(p);
    const hatchX=w/2-2.8;
    const openings:[number,number][]=[[-door/2,door/2]];
    if(interiorStairs)openings.push([hatchX-2.1,hatchX+2.1]);
    openings.sort((a,b)=>a[0]-b[0]);
    let cursor=-w/2;
    for(const [start,end] of openings){
      if(start>cursor+.01)put((cursor+start)/2,h/2,d/2,(start-cursor)/2,h/2,wall);
      if(h>2.5)put((start+end)/2,(h+2.5)/2,d/2,(end-start)/2,(h-2.5)/2,wall);
      cursor=Math.max(cursor,end);
    }
    if(cursor<w/2-.01)put((cursor+w/2)/2,h/2,d/2,(w/2-cursor)/2,h/2,wall);

    if(interiorStairs){
      // The stairwell opening is cut from the flight itself. A fixed square
      // hatch used to leave roof slab hanging over the last steps: the player
      // then walked into its underside and could never climb out onto the roof.
      const count=Math.ceil(h/.39),stairRise=h+.32;
      const crest=-d/2+3.6;
      const runLength=d-CITY_STAIR_RUN_INSET,tread=runLength/count;
      // Design limit (src/lib/stair-design.ts): the well is sized from the
      // flight, so no tread ever ends up under the roof without a player's
      // height of headroom.
      const wellRun=stairWellSpan({tread,runLength,rise:stairRise,slabThickness:.32}).run;
      const wellZ0=crest-.7,wellZ1=crest+wellRun;
      const ax=hatchX-1.35,bx=hatchX+1.35;
      const az=Math.max(-d/2,wellZ0),bz=Math.min(d/2,wellZ1);
      const slab=(x0:number,x1:number,z0:number,z1:number)=>{
        const hx=(x1-x0)/2,hz=(z1-z0)/2;
        if(hx<=.02||hz<=.02)return;
        put((x0+x1)/2,h+.16,(z0+z1)/2,hx,.16,hz,"platform");
      };
      if(p.use==="church"){
        // Keep the bell-tower shaft clear as well as the stairwell. Splitting the
        // roof into cells avoids a hidden slab across either route.
        const holes=[{x0:ax,x1:bx,z0:az,z1:bz},{x0:-1.35,x1:1.35,z0:-1.35,z1:1.35}];
        const xs=[...new Set([-w/2,w/2,...holes.flatMap(v=>[v.x0,v.x1])])].sort((a,b)=>a-b);
        const zs=[...new Set([-d/2,d/2,...holes.flatMap(v=>[v.z0,v.z1])])].sort((a,b)=>a-b);
        for(let xi=0;xi<xs.length-1;xi++)for(let zi=0;zi<zs.length-1;zi++){
          const x0=xs[xi],x1=xs[xi+1],z0=zs[zi],z1=zs[zi+1];
          const cx=(x0+x1)/2,cz=(z0+z1)/2;
          if(holes.some(v=>cx>v.x0&&cx<v.x1&&cz>v.z0&&cz<v.z1))continue;
          slab(x0,x1,z0,z1);
        }
      }else{
        slab(-w/2,ax,-d/2,d/2);
        slab(bx,w/2,-d/2,d/2);
        slab(ax,bx,-d/2,az);
        slab(ax,bx,bz,d/2);
      }
      for(let i=0;i<count;i++){
        const height=stairRise*(i+1)/count,z=crest+(count-1-i)*tread;
        put(hatchX,height/2,z,1.15,height/2+.001,tread/2+.015,"stair");
      }
      // Small bridge from the top of the flight across the well to the roof.
      const landingOffset=Math.max(1.15,tread/2+.65);
      put(hatchX,h+.16,crest+landingOffset,1.3,.16,Math.min(.55,(bz-crest)/2-.05),"platform");
    }else{
      // Sealed roof: no hatch, hidden stairs or fake fire-escape access.
      put(0,h+.16,0,w/2,.16,d/2,"platform");
    }
  }
  if(p.roofAccess??true){
    // Move the external flight beyond the wall's collision envelope so its
    // entrance and treads are reachable from the street.
    const side=p.stairSide==="east"?1:-1;
    const stairX=side*(w/2+1.67),count=Math.ceil(h/.39);
    const tread=(d-5.2)/count,crest=-d/2+3.2;
    for(let i=0;i<count;i++){
      const height=h*(i+1)/count,z=crest+(count-1-i)*tread;
      put(stairX,height/2,z,1.25,height/2+.001,tread/2+.015,"stair");
    }
    // The landing bridge sits at roof level and must not hang over the treads
    // that lead up to it: a slab centred on the crest leaves 0.75 m of headroom
    // over the last steps, so the player walks into its underside and can never
    // climb out. Push it off the crest, towards the roof, to clear the flight.
    const landingHalf=1.5;
    put(side*(w/2+.95),h+.16,crest-landingHalf+.35,1.45,.16,landingHalf,"platform");

    // Timber parapets protect the roof perimeter, with one opening at the
    // external stair landing. Their ballistic IDs replicate destruction online.
    const roofY=h+.32,parapetHalf=.55,lot=p.lotId??(p.x+":"+p.z);
    put(0,roofY+parapetHalf,-d/2,w/2,parapetHalf,.18,"cover","thin_wood",`city:roof-parapet:${lot}:north`);
    put(0,roofY+parapetHalf,d/2,w/2,parapetHalf,.18,"cover","thin_wood",`city:roof-parapet:${lot}:south`);
    for(const sideSign of [-1,1]){
      const intervals:[number,number][]=sideSign===side
        ?[[-d/2,crest-1.8],[crest+1.8,d/2]]
        :[[-d/2,d/2]];
      for(let i=0;i<intervals.length;i++){
        const [start,end]=intervals[i],length=end-start;
        if(length<=.1)continue;
        put(sideSign*w/2,roofY+parapetHalf,(start+end)/2,.18,parapetHalf,length/2,
          "cover","thin_wood",`city:roof-parapet:${lot}:side-${sideSign}:${i}`);
      }
    }
  }
  if(p.use==="church")a.push(...cityChurchTowerBoxes(p));
  for(const [index,fixture] of cityInteriorFixtures({...p,w,d}).entries()){
    const material=cityFixtureMaterial(fixture.style);
    put(fixture.x,fixture.h/2,fixture.z,fixture.w/2,fixture.h/2,fixture.d/2,
      "cover",material,material==="reinforced"?undefined:cityFixtureBallisticId(p,index));
  }
  return a;
}
export function cityBandstandBoxes(p:MapProp):CoverBox[]{
  const w=p.w??16,d=p.d??16,h=p.h??5;
  const roof:CoverBox={kind:"platform",pos:[p.x,h+.22,p.z],size:[w/2,.22,d/2]};
  const steps=featureBoxes({id:"bandstand",kind:"platform",x:p.x,z:p.z,w,d,h}).slice(1);
  const pillars:CoverBox[]=[];
  for(const x of [-w*.42,w*.42])for(const z of [-d*.42,d*.42])
    pillars.push({kind:"cover",material:"reinforced",pos:[p.x+x,(h+5.2)/2,p.z+z],size:[.36,(h+5.2)/2,.36]});
  return [roof,...steps,...pillars];
}

/** Namespaced, coordinate-stable ID for non-structural authored map furniture. */
export function mapPropBallisticId(p:MapProp):string {
  return `prop:${p.kind}:${p.x}:${p.y??0}:${p.z}`;
}
export function propColliders(props:readonly MapProp[],spawns:readonly Vec3[],authoredFeatures:readonly MapFeature[]=[]):CoverBox[] {
  const result:CoverBox[]=[];
  for(const p of props){
    if(isCastlePropKind(p.kind)){
      result.push(...castleSceneryBoxes(p));
      continue;
    }
    const h=p.h??(p.kind==="shop"?7:3);
    if(p.kind==="ladder"){
      // Climbable rungs: flagged so the client climbs at LADDER_CLIMB_SPEED and
      // bots/bullets treat them as empty air. A quarter-turn swaps the rung
      // footprint so the ladder can rest against any face of its host.
      const quarter=(((p.turns??0)%4)+4)%4,odd=quarter%2===1;
      const count=Math.ceil(h/.42),rise=h/count,width=p.w??1.2,depth=Math.max(.16,p.d??.16),base=p.y??0;
      const halfX=odd?depth/2:width/2,halfZ=odd?width/2:depth/2;
      for(let i=0;i<count;i++)result.push({kind:"stair",ladder:true,pos:[p.x,base+(i+1)*rise-.07,p.z],size:[halfX,.07,halfZ]});
      continue;
    }
    if(p.kind==="container"&&p.tilt){
      const width=p.w??8,depth=p.d??7,count=Math.ceil(h/.42),rise=h/count,stepDepth=width/count,base=p.y??0;
      for(let i=0;i<count;i++){
        const top=(i+1)*rise,x=p.x-width/2+(i+.5)*stepDepth;
        // Adjacent stair/skirt slices overlap slightly. Exact butt joints let
        // a fast-moving capsule leak through floating-point seams in the tilted
        // shell's stepped approximation.
        const halfStep=stepDepth/2+.035;
        result.push({kind:"stair",pos:[x,base+top/2,p.z],size:[halfStep,top/2,depth/2],material:"reinforced"});
        // Close both long sloping flanks: the ramp-facing surface remains
        // walkable, but its side walls now reach the actual container edges.
        for(const side of [-1,1])result.push({kind:"cover",material:"reinforced",
          pos:[x,base+top/2,p.z+side*(depth/2-.12)],size:[halfStep,top/2,.12]});
      }
      // The sloped shell is approximated by walkable stair slices. Cap its
      // high end so the axis-aligned slices cannot be entered through the open
      // end face (the source of the Breakwater container clipping report).
      result.push({kind:"cover",material:"reinforced",
        pos:[p.x+width/2-.12,base+h/2,p.z],size:[.12,h/2+.04,depth/2]});
      continue;
    }
    // Tower crane: lattice mast, boom and the hoist rope column. The rope spans
    // the hook block to the boom's underside exactly like the rendered model.
    if(p.kind==="crane"){
      // The boom, its walk plate and the hoist column all hang off local +x, so a
      // quarter-turn has to rotate those offsets exactly like the rendered model
      // (group.rotation.y = quarter*90°). Breakwater's crane is turned 180° about
      // its mast so the lookout nest faces the climber instead of their back.
      const cw=p.w??29,quarter=(((p.turns??0)%4)+4)%4,swapped=quarter%2===1;
      const turn=(dx:number,dz:number):[number,number]=>{
        switch(quarter){case 1:return [dz,-dx];case 2:return [-dx,-dz];case 3:return [-dz,dx];default:return [dx,dz];}
      };
      const [ropeX,ropeZ]=turn(cw*.55,0),[boomX,boomZ]=turn(cw*.15,0);
      result.push({kind:"solid",pos:[p.x,h*1.3,p.z],size:[.7,h*1.3,.7]});
      result.push({kind:"solid",pos:[p.x+ropeX,h*1.767,p.z+ropeZ],size:[.12,h*.717,.12]});
      result.push({kind:"solid",pos:[p.x+boomX,h*2.55,p.z+boomZ],
        size:[swapped?.4:cw*.95/2,.33,swapped?cw*.95/2:.4]});
      continue;
    }
    let size:Vec3|null=null;
    if(p.kind==="tree")size=[0.45,Math.min(3,h)/2,0.45];
    if(p.kind==="rock")size=[(p.w??4)/2,h*.38,(p.d??3)/2];
    if(p.kind==="shop"||p.kind==="ruin"||p.kind==="temple"||p.kind==="container"||p.kind==="boat"||p.kind==="dock")
      size=[(p.w??8)/2,h/2,(p.d??7)/2];
    if(p.kind==="building"){
      result.push(...cityBuildingBoxes(p));
      continue;
    }
    if(p.kind==="bench"){
      result.push({kind:"cover",pos:[p.x,.56,p.z],size:[1.3,.56,.53],
        material:"thin_wood",ballisticId:mapPropBallisticId(p)});
      continue;
    }
    if(p.kind==="cargo_pallet"){
      // Most factory pallets dress an explicit blueprint crate. Whiteout's
      // pallets were visual-only: give them the exact same server/client body.
      const alreadyAuthored=authoredFeatures.some(f=>f.kind==="cover" &&
        Math.abs(f.x-p.x)<.1&&Math.abs(f.z-p.z)<.1 &&
        Math.abs(f.w-(p.w??7))<.2&&Math.abs(f.d-(p.d??6))<.2);
      if(!alreadyAuthored)result.push({kind:"cover",pos:[p.x,(p.y??0)+h/2,p.z],
        size:[(p.w??7)/2,h/2,(p.d??6)/2],material:"light_cover",
        ballisticId:mapPropBallisticId(p)});
      continue;
    }
    if(p.kind==="dock"){
      // Raised timber deck: the collider is the visible plank body (top .78),
      // not the authored sign height; mooring posts remain visual. Thick
      // structural timber is a natural solid in the ballistic vocabulary.
      result.push({kind:"cover",pos:[p.x,.39,p.z],size:[(p.w??8)/2,.39,(p.d??7)/2],material:"concrete"});
      continue;
    }
    if(p.kind==="sarcophagus"){
      // Solid stone burial chests: preserve the exact same footprint in both
      // authoritative collision and the client renderer.
      result.push({kind:"cover",pos:[p.x,(p.y??0)+h/2,p.z],
        size:[(p.w??2.2)/2,h/2,(p.d??3.1)/2],material:"concrete"});
      continue;
    }
    if(p.kind==="terminal"){
      // 3D terminals are solid-looking consoles, not walk-through decoration.
      // Match the renderer's 2 x 2.2 x 1.3 body plus its shallow front screen
      // (the screen extends to local Z +0.74). Keep this collider in the
      // shared map so movement, bots and bullets agree in solo and online.
      result.push({kind:"cover",pos:[p.x,(p.y??0)+1.1,p.z],size:[1,1.1,.75],material:"reinforced"});
      continue;
    }
    // Walk-through architectural arches, airlocks and gantries.
    if(p.kind==="signal_gantry"){
      // High overhead signal gantry: only the two lattice legs stop an actor or
      // a bullet; the span above the tracks is open sky.
      const gw=p.w??7.4,gh=p.h??5.6,base=p.y??0,legHalf=Math.min(.55,gw*.07);
      for(const sx of [-1,1])result.push({kind:"cover",pos:[p.x+sx*gw*.42,base+gh/2,p.z],
        size:[legHalf,gh/2,Math.min(.55,(p.d??2.4)*.22)],material:"reinforced"});
      continue;
    }
    if(p.kind==="maintenance_crane"){
      // Overhead travelling crane: the four runway legs carry collision so an
      // actor and a bullet pass under the girder exactly where the model is open.
      const cw=p.w??9,cd=p.d??3.2,ch=p.h??6,base=p.y??0;
      const odd=(((p.turns??0)%4)+4)%4%2===1;
      const spanX=odd?cd:cw,spanZ=odd?cw:cd;
      for(const sx of [-1,1])for(const sz of [-1,1])
        result.push({kind:"cover",material:"reinforced",
          pos:[p.x+sx*spanX*.42,base+ch*.36,p.z+sz*spanZ*.26],
          size:[.18,ch*.36,.18]});
      continue;
    }
    if(p.kind==="vault_door"){
      // Blast door frame plus the locked leaf between its jambs: a solid slab the
      // player has to walk around, never a hole in the stronghold.
      const vw=p.w??4.4,vd=p.d??2.2,vh=p.h??4.2,base=p.y??0;
      result.push({kind:"cover",pos:[p.x,base+vh/2,p.z],size:[vw/2,vh/2,vd/2],material:"reinforced"});
      continue;
    }
    if(p.kind==="stone_arch"||p.kind==="airlock_portal"){
      const q=(((p.turns??0)%4)+4)%4,odd=q%2===1;
      const w=odd?(p.d??2.4):(p.w??7),d=odd?(p.w??7):(p.d??2.4);
      const archH=p.h??4.8;
      const clearH=Math.max(3.1,archH*(p.kind==="stone_arch"?.68:.74));
      const pierW=Math.max(.85,w*(p.kind==="stone_arch"?.2:.18));
      const pierX=w*(p.kind==="stone_arch"?.38:.4);
      const mat=p.kind==="stone_arch"?"concrete":"reinforced";
      const cos=[1,0,-1,0][q],sin=[0,1,0,-1][q];
      const base=p.y??0;
      const put=(x:number,y:number,z:number,wx:number,hy:number,dz:number)=>{
        result.push({kind:"cover",material:mat,
          pos:[p.x+cos*x+sin*z,base+y,p.z-sin*x+cos*z],
          size:[odd?dz:wx,hy,odd?wx:dz]});
      };
      for(const sx of [-1,1])put(sx*pierX,clearH/2,0,pierW/2,clearH/2,d*.44);
      put(0,clearH+.45,0,w/2,.45,d*.46);
      continue;
    }
    // Verdant Ruins solid carved stone monuments & shrines
    if(p.kind==="ancient_statue"||p.kind==="stone_obelisk"||p.kind==="brazier_pedestal"||
       p.kind==="carved_stela"||p.kind==="vine_column"){
      const pw=p.w??2.8,pd=p.d??2.8,ph=p.h??3.6,base=p.y??0;
      const alreadyCovered=authoredFeatures.some(f=>f.kind==="cover"&&
        Math.abs(f.x-p.x)<.2&&Math.abs(f.z-p.z)<.2);
      const hitsSpawn=spawns.some(s=>s[1]+1.8>base&&s[1]<base+ph+.3&&
        Math.abs(s[0]-p.x)<pw/2+3&&Math.abs(s[2]-p.z)<pd/2+3);
      if(!alreadyCovered&&!hitsSpawn){
        result.push({kind:"cover",pos:[p.x,base+ph/2,p.z],size:[pw*.44,ph/2,pd*.44],material:"concrete"});
      }
      continue;
    }
    // Orbital Nexus & Ridgefall solid sci-fi / foundry machinery (skips duplicating when dressing an existing cover feature)
    if(p.kind==="cryo_pod"||p.kind==="holo_table"||p.kind==="reactor_pylon"||
       p.kind==="cargo_pod"||p.kind==="shield_emitter"||p.kind==="sensor_array"||
       p.kind==="molten_crucible"||p.kind==="robotic_arm"||p.kind==="cooling_silo"||
       p.kind==="transformer_bank"||p.kind==="foundry_hopper"||
       p.kind==="furnace"||p.kind==="conveyor"||p.kind==="hydraulic_press"||
       p.kind==="vent_stack"||p.kind==="storage_rack"||p.kind==="generator"||p.kind==="steel_coil"){
      const pw=p.w??2.8,pd=p.d??2.8,ph=p.h??3.2,base=p.y??0;
      const colH=p.kind==="holo_table"?Math.min(1.25,ph*.52):ph;
      const alreadyCovered=p.kind==="generator"
        ?authoredFeatures.some(f=>f.kind==="cover"&&Math.abs(f.x-p.x)<.25&&Math.abs(f.z-p.z)<.25&&
          Math.abs(f.w-pw)<.25&&Math.abs(f.d-pd)<.25)
        :authoredFeatures.some(f=>f.kind==="cover"&&
          Math.abs(f.x-p.x)<Math.max(1.2,f.w*.45)&&Math.abs(f.z-p.z)<Math.max(1.2,f.d*.45));
      const hitsSpawn=spawns.some(s=>s[1]+1.8>base&&s[1]<base+colH+.3&&
        Math.abs(s[0]-p.x)<pw/2+3&&Math.abs(s[2]-p.z)<pd/2+3);
      if(!alreadyCovered&&!hitsSpawn){
        // Generator skids/body span almost the entire authored footprint; the
        // former .44 inset left a visible border players and rays could enter.
        const halfScale=p.kind==="generator"?.49:.44;
        result.push({kind:"cover",pos:[p.x,base+colH/2,p.z],size:[pw*halfScale,colH/2,pd*halfScale],material:"reinforced"});
      }
      continue;
    }
    // Whiteout Depot alpine rail furniture, Blacksite stronghold fixtures and
    // Floodgate plant machinery: one honest body per model, raised by p.y, and
    // skipped when the authored blueprint already owns that footprint.
    if(p.kind==="rail_signal"||p.kind==="snow_shed"||p.kind==="freight_car"||
       p.kind==="ice_block"||p.kind==="plow_blade"||p.kind==="buffer_stop"||
       p.kind==="cell_block"||p.kind==="cctv_mast"||p.kind==="server_blade"||
       p.kind==="evidence_shelf"||p.kind==="decon_shower"||p.kind==="pipe_collar"||
       p.kind==="turbine_housing"||p.kind==="penstock"||p.kind==="draft_tube"||
       p.kind==="spillway_gate"||p.kind==="switchgear"||p.kind==="flood_siren"){
      const pw=p.w??2.8,pd=p.d??2.8,ph=p.h??3.4,base=p.y??0;
      // Lower, honest collision heights for pieces whose visible mass is short.
      const colH=p.kind==="ice_block"?Math.min(ph,.95*pd)
        :p.kind==="buffer_stop"?Math.min(ph,1.1)
        :p.kind==="pipe_collar"?Math.min(ph,2.2)
        :p.kind==="draft_tube"?Math.min(ph,ph*.86)
        :ph;
      const material=p.kind==="ice_block"||p.kind==="rail_signal"||p.kind==="snow_shed"||
        p.kind==="buffer_stop"||p.kind==="flood_siren"?"concrete":"reinforced";
      const alreadyCovered=authoredFeatures.some(f=>f.kind==="cover"&&
        Math.abs(f.x-p.x)<Math.max(1.2,f.w*.45)&&Math.abs(f.z-p.z)<Math.max(1.2,f.d*.45));
      const hitsSpawn=spawns.some(s=>s[1]+1.8>base&&s[1]<base+colH+.3&&
        Math.abs(s[0]-p.x)<pw/2+3&&Math.abs(s[2]-p.z)<pd/2+3);
      if(!alreadyCovered&&!hitsSpawn){
        const machineFullBody=["turbine_housing","penstock","draft_tube","spillway_gate","switchgear"].includes(p.kind);
        const halfScale=machineFullBody?.49:.44;
        result.push({kind:"cover",pos:[p.x,base+colH/2,p.z],size:[pw*halfScale,colH/2,pd*halfScale],material});
      }
      continue;
    }
    if(p.kind==="bandstand"){
      result.push(...cityBandstandBoxes(p));
      continue;
    }
    if(!size)continue;
    if(spawns.some(s=>Math.abs(s[0]-p.x)<size[0]+3&&Math.abs(s[2]-p.z)<size[2]+3))continue;
    if(p.kind==="ruin"||p.kind==="temple"){
      // The models are OPEN stone frames, not solid volumes. Previously the
      // invisible AABB blocked bullets and actors through the centre of a
      // visibly empty ruin. Match all four columns and the overhead lintel.
      const q=(((p.turns??0)%4)+4)%4,odd=q%2===1;
      const w=odd?(p.d??7):(p.w??8),d=odd?(p.w??8):(p.d??7);
      const cos=[1,0,-1,0][q],sin=[0,1,0,-1][q],col=Math.max(1.2,w*.14);
      const put=(x:number,y:number,z:number,wx:number,hy:number,dz:number)=>{
        result.push({kind:"cover",material:"concrete",
          pos:[p.x+cos*x+sin*z,(p.y??0)+y,p.z-sin*x+cos*z],
          size:[odd?dz:wx,hy,odd?wx:dz]});
      };
      for(const x of [-w*.35,w*.35])for(const z of [-d*.35,d*.35])
        put(x,h*.37,z,col/2,h*.37,col/2);
      put(0,h*.8,0,w/2,.325,d*.08);
      continue;
    }
    // Elevated containers use bottom elevation (p.y) in both the visible
    // model and collision body; centring the collider at p.y made stacked
    // containers physically offset from their rendered mesh.
    // Ballistic vocabulary: natural mass and masonry (rock, tree, shop walls)
    // are "concrete"; plated steel (containers, boat hulls) is "reinforced".
    result.push({kind:"cover",pos:[p.x,(p.y??0)+size[1],p.z],size,
      material:p.kind==="container"||p.kind==="boat"?"reinforced":"concrete"});
  }
  return result;
}
