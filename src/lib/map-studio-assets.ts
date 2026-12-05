/** Editable recipes. Variants change defaults; placed instances are independent copies. */
import {STUDIO_BUILDING_PRESETS,STUDIO_STRUCTURE_PRESETS,studioBuildingPrefab,studioStructurePrefab} from "./map-studio-prefabs";
import {featureFootprint,reconcileFeatureAttachments,type MapFeature} from "./map-blueprints";
import type {MapProp} from "./map-visuals";
import {MAP_PROP_KINDS} from "./map-theme-contract";
import {CASTLE_SERVICES} from "./castle-scenery";

export interface StudioAsset {
  id:string;name:string;category:"Construction"|"Buildings"|"Props"|"My assets";
  features:MapFeature[];props:MapProp[];description?:string;
}
export const STUDIO_ASSETS:StudioAsset[]=[
  ...[4,8,16].map(length=>({id:"wall_"+length,name:length+"u wall",category:"Construction" as const,
    features:[{id:"wall",kind:"cover" as const,x:0,z:0,w:length,d:1,h:5,y:0,label:"Wall",material:"reinforced" as const}],props:[]})),
  ...STUDIO_STRUCTURE_PRESETS.map(p=>({id:"structure_"+p.id,name:p.label,category:"Construction" as const,features:studioStructurePrefab(p.id,0,0),props:[]})),
  ...([
    {id:"thin_wood_panel",name:"Thin wood screen",material:"thin_wood",w:6,d:.65,h:2.35},
    {id:"sheet_metal_panel",name:"Sheet metal screen",material:"sheet_metal",w:6,d:.45,h:3.1},
    {id:"glass_panel",name:"Glass partition",material:"glass",w:6,d:.38,h:3.1},
    {id:"light_cover",name:"Light barricade",material:"light_cover",w:6,d:1.1,h:1.6},
  ] as const).map(p=>({id:p.id,name:p.name,category:"Construction" as const,
    description:"Penetrable when a weapon has enough cover-penetration energy; front-facing shots lose damage.",
    features:[{id:"panel",kind:"cover" as const,x:0,z:0,w:p.w,d:p.d,h:p.h,y:0,label:p.name,material:p.material}],props:[]})),
  ...STUDIO_BUILDING_PRESETS.map(p=>({id:"building_"+p.id,name:p.label,category:"Buildings" as const,features:[],props:[studioBuildingPrefab(p.id,0,0)]})),
  ...CASTLE_SERVICES.map(service=>({id:"castle_"+service,name:"Castle "+service,category:"Buildings" as const,
    description:"Enterable medieval building with functional interior furniture.",features:[],
    props:[{kind:"castle_building" as const,castleUse:service,x:0,z:0,y:0,w:12,d:10,h:5.2}]})),
  ...(["castle_well","castle_stall","castle_cart","castle_target","castle_barrel","castle_brazier"] as const).map(kind=>({
    id:kind,name:kind.replace("castle_","Castle "),category:"Props" as const,features:[],
    props:[{kind,x:0,z:0,y:0,w:kind==="castle_well"?4.5:kind==="castle_stall"?5:kind==="castle_cart"?4.3:2,
      d:kind==="castle_stall"?4:kind==="castle_cart"?2.6:kind==="castle_well"?4.5:2,
      h:kind==="castle_stall"?3.5:kind==="castle_target"?2.8:1.55}]})),
  ...([
    {id:"verdant_statue",name:"Verdant deity statue",kind:"ancient_statue",w:3.2,d:3.2,h:4.8,desc:"Carved Mesoamerican guardian deity with jade pectoral and headdress."},
    {id:"verdant_obelisk",name:"Verdant jade obelisk",kind:"stone_obelisk",w:2.4,d:2.4,h:5.6,desc:"Tapered calendar obelisk with glowing jade glyph inlays."},
    {id:"verdant_brazier",name:"Verdant ceremonial brazier",kind:"brazier_pedestal",w:2.2,d:2.2,h:2.8,desc:"Stone fire altar with terracotta bowl and ceremonial embers."},
    {id:"verdant_arch",name:"Verdant stone arch",kind:"stone_arch",w:7.2,d:2.4,h:5.2,desc:"Walk-through corbelled ruin gateway with sun-disc keystone."},
    {id:"verdant_stela",name:"Verdant carved stela",kind:"carved_stela",w:2.6,d:1.4,h:3.8,desc:"Weathered hieroglyphic monument slab."},
    {id:"verdant_vine_col",name:"Verdant vine column",kind:"vine_column",w:2.2,d:2.2,h:4.2,desc:"Broken fluted temple column wrapped in strangler-fig roots."},
    {id:"verdant_fern",name:"Jungle giant fern",kind:"jungle_fern",w:3.2,d:3.2,h:1.8,desc:"Walk-through tropical rainforest cycad and palm-fern cluster."},
    {id:"orbital_cryo",name:"Orbital cryo pod",kind:"cryo_pod",w:2.4,d:2.4,h:3.6,desc:"Pressurized biogel stasis cylinder with biometric readout."},
    {id:"orbital_holo",name:"Orbital tactical holo-table",kind:"holo_table",w:3.6,d:3.6,h:2.6,desc:"Octagonal star-chart command console with 3D planetary hologram."},
    {id:"orbital_pylon",name:"Orbital plasma pylon",kind:"reactor_pylon",w:2.6,d:2.6,h:4.8,desc:"Magnetic induction coil column with gold foil containment rings."},
    {id:"orbital_cargo",name:"Orbital aerospace pod",kind:"cargo_pod",w:3.2,d:2.4,h:2.2,desc:"Exoskeleton cargo module with Mylar thermal insulation."},
    {id:"orbital_airlock",name:"Orbital bulkhead portal",kind:"airlock_portal",w:7.6,d:2.2,h:5.2,desc:"Walk-through pressurized station bulkhead frame."},
    {id:"orbital_shield",name:"Orbital shield emitter",kind:"shield_emitter",w:2.8,d:1.6,h:2.4,desc:"Armored energy barrier emitter pylon."},
    {id:"orbital_sensor",name:"Orbital telemetry dish",kind:"sensor_array",w:3.2,d:3.2,h:4.6,desc:"Deep-space parabolic receiver dish with gold feedhorn."},
    {id:"orbital_conduit",name:"Orbital plasma conduit",kind:"energy_conduit",w:6.0,d:1.4,h:1.4,desc:"Superconducting busbar with glowing inspection ports."},
    {id:"factory_crucible",name:"Foundry molten crucible",kind:"molten_crucible",w:3.8,d:3.4,h:3.6,desc:"Trunnion-mounted slag ladle brimming with incandescent steel."},
    {id:"factory_robot",name:"Assembly robotic arm",kind:"robotic_arm",w:2.8,d:3.2,h:3.8,desc:"6-axis articulated industrial welding robot."},
    {id:"factory_silo",name:"Quench cooling silo",kind:"cooling_silo",w:3.6,d:3.6,h:5.4,desc:"Pressurized industrial nitrogen/quench tank with inspection ladder."},
    {id:"factory_transformer",name:"Substation transformer",kind:"transformer_bank",w:4.2,d:2.6,h:3.8,desc:"High-voltage foundry transformer bank with porcelain bushings."},
    {id:"factory_hopper",name:"Foundry ore hopper",kind:"foundry_hopper",w:4.0,d:4.0,h:4.8,desc:"Elevated aggregate feed hopper on steel stanchions."},
    {id:"whiteout_signal",name:"Rail signal mast",kind:"rail_signal",w:1.6,d:1.6,h:6.2,desc:"Three-lens alpine railway signal with hooded heads and snow cap."},
    {id:"whiteout_shed",name:"Timber snow shed",kind:"snow_shed",w:8.5,d:5.5,h:5.0,desc:"Gabled plank snow shed over a track, banked with drifts and icicles."},
    {id:"whiteout_freight",name:"Freight boxcar",kind:"freight_car",w:14,d:3.4,h:4.2,desc:"Riveted oxide-red boxcar with roof walkway, brake wheel and bogies."},
    {id:"whiteout_ice",name:"Glacial ice block",kind:"ice_block",w:4,d:3.4,h:2.6,desc:"Wind-sculpted ice cluster with a frost cap and meltwater ring."},
    {id:"whiteout_plow",name:"Track snowplow",kind:"plow_blade",w:5.6,d:3.8,h:3.2,desc:"Wedged track plough with hazard chevrons and hydraulic rams."},
    {id:"whiteout_buffer",name:"Rail buffer stop",kind:"buffer_stop",w:4.4,d:2.6,h:1.8,desc:"Coil-sprung buffer stop with a striped crossbeam and beacon."},
    {id:"whiteout_gantry",name:"Signal gantry",kind:"signal_gantry",w:9.0,d:2.4,h:7.2,desc:"Overhead walk-through signal gantry with three-lens heads."},
    {id:"blacksite_cell",name:"Detention cell",kind:"cell_block",w:5,d:4.2,h:3.6,desc:"Barred concrete holding cell with a sliding steel door."},
    {id:"blacksite_vault",name:"Blast vault door",kind:"vault_door",w:5.2,d:2.2,h:4.4,desc:"Locked blast door with a spinning locking wheel and keypad."},
    {id:"blacksite_cctv",name:"CCTV mast",kind:"cctv_mast",w:1.4,d:1.4,h:4.4,desc:"Pan-tilt surveillance mast with twin cameras and IR illuminators."},
    {id:"blacksite_servers",name:"Comms server rack",kind:"server_blade",w:3.6,d:1.8,h:2.8,desc:"Perforated comms cabinets with status LEDs and rear cabling."},
    {id:"blacksite_evidence",name:"Evidence shelving",kind:"evidence_shelf",w:3.4,d:1.6,h:2.6,desc:"Tagged evidence archive shelving under a caged work light."},
    {id:"blacksite_decon",name:"Decon shower",kind:"decon_shower",w:2.6,d:2.6,h:3.0,desc:"Tiled decontamination stall with twin shower heads and drain."},
    {id:"blacksite_pipes",name:"Conduit pipe run",kind:"pipe_collar",w:4.0,d:1.6,h:2.2,desc:"Bracketed lagged conduit cluster with valve wheels and hazard bands."},
    {id:"floodgate_turbine",name:"Turbine housing",kind:"turbine_housing",w:4.6,d:4.6,h:6.4,desc:"Francis turbine scroll case and generator barrel with railing."},
    {id:"floodgate_penstock",name:"Steel penstock",kind:"penstock",w:7.0,d:2.4,h:3.2,desc:"Lagged high-pressure penstock on saddle supports with drain valve."},
    {id:"floodgate_draft",name:"Draft tube outlet",kind:"draft_tube",w:4.2,d:4.0,h:3.6,desc:"Flared draft-tube bell mouth discharging into a foaming tailrace."},
    {id:"floodgate_gate",name:"Spillway crest gate",kind:"spillway_gate",w:8.0,d:3.0,h:5.4,desc:"Radial Tainter gate with hoist gantry and water sheet."},
    {id:"floodgate_switchgear",name:"Switchgear bay",kind:"switchgear",w:4.6,d:2.6,h:3.8,desc:"Outdoor switchgear kiosk with insulators, busbar and transformer."},
    {id:"floodgate_crane",name:"Bridge crane",kind:"maintenance_crane",w:9.0,d:3.2,h:6.0,desc:"Travelling maintenance crane with trolley, hook block and walkway."},
    {id:"floodgate_siren",name:"Flood siren",kind:"flood_siren",w:2.6,d:2.0,h:5.0,desc:"Flood warning siren mast with horns, beacons and notice board."},
  ] as const).map(p=>({id:p.id,name:p.name,category:"Props" as const,description:p.desc,features:[],
    props:[{kind:p.kind,x:0,z:0,y:0,w:p.w,d:p.d,h:p.h}]})),
  ...[{id:"container",name:"Container",color:"#8c9aa8"},{id:"container_red",name:"Red container",color:"#a8483c"},
    {id:"container_blue",name:"Blue container",color:"#396b9b"}].map(p=>({id:p.id,name:p.name,category:"Props" as const,
      description:"Editable container: change color, dimensions and orientation after placement.",features:[],
      props:[{kind:"container" as const,x:0,z:0,y:0,w:12,d:5,h:5,color:p.color}]})),
];
export function assetBounds(asset:StudioAsset){
  const pieces=[...asset.features.map(featureFootprint),...asset.props.map(p=>({x:p.x,z:p.z,w:p.w??5,d:p.d??5,y:p.y??0,h:p.h??5}))];
  const minX=Math.min(...pieces.map(p=>p.x-p.w/2)),maxX=Math.max(...pieces.map(p=>p.x+p.w/2));
  const minZ=Math.min(...pieces.map(p=>p.z-p.d/2)),maxZ=Math.max(...pieces.map(p=>p.z+p.d/2));
  return {x:(minX+maxX)/2,z:(minZ+maxZ)/2,w:maxX-minX,d:maxZ-minZ};
}
export function instantiateStudioAsset(asset:StudioAsset,x:number,z:number,makeId:()=>string,y=0){
  const ids=new Map(asset.features.map(f=>[f.id,makeId()]));
  const assemblyId=asset.features.length>1?makeId():undefined;
  return {features:reconcileFeatureAttachments(asset.features.map(f=>({...structuredClone(f),
      ...(f.kind==="cover"?{material:f.material??"reinforced"}:{}),id:ids.get(f.id)!,
      assemblyId,x:f.x+x,z:f.z+z,y:(f.y??0)+y,
      attachment:f.attachment&&ids.has(f.attachment.platformId)?{...f.attachment,platformId:ids.get(f.attachment.platformId)!,baseY:(f.attachment.baseY??0)+y}:undefined}))),
    props:asset.props.map(p=>({...structuredClone(p),lotId:undefined,x:p.x+x,z:p.z+z,y:(p.y??0)+y}))};
}
export function saveStudioAsset(name:string,features:readonly MapFeature[],props:readonly MapProp[],id:string):StudioAsset {
  const reference=features[0]?featureFootprint(features[0]):props[0];
  if(!reference)throw Error("Select an object or assembly first");
  const x=reference.x,z=reference.z,y=reference.y??0;
  const ids=new Set(features.map(f=>f.id));
  return {id,name:name.trim().slice(0,80)||"Custom asset",category:"My assets",
    features:features.map(f=>({...structuredClone(f),
      ...(f.kind==="cover"?{material:f.material??"reinforced"}:{}),
      assemblyId:undefined,x:f.x-x,z:f.z-z,y:(f.y??0)-y,
      attachment:f.attachment&&ids.has(f.attachment.platformId)?{...f.attachment,baseY:(f.attachment.baseY??0)-y}:undefined})),
    props:props.map(p=>({...structuredClone(p),lotId:undefined,x:p.x-x,z:p.z-z,y:(p.y??0)-y}))};
}
/** Portable recipe import, never an executable model/script or arbitrary URL loader. */
export function importStudioAssets(input:unknown):StudioAsset[]{
  const doc=input as {version?:number;assets?:StudioAsset[]};
  if(doc?.version!==1||!Array.isArray(doc.assets)||doc.assets.length>200)throw Error("Expected a v1 asset library (up to 200 recipes)");
  const seen=new Set<string>();
  const kinds=new Set<string>(MAP_PROP_KINDS);
  for(const a of doc.assets){
    if(!a||typeof a.id!=="string"||!/^[a-z][a-z0-9_-]{0,100}$/.test(a.id)||seen.has(a.id)||typeof a.name!=="string"||!a.name.trim()||a.name.length>80||
      !Array.isArray(a.features)||!Array.isArray(a.props)||a.features.length+a.props.length<1||a.features.length+a.props.length>100)throw Error("Invalid asset recipe");
    seen.add(a.id);const ids=new Set(a.features.map(f=>f.id));
    if(ids.size!==a.features.length)throw Error("Duplicate feature ID in "+a.name);
    for(const p of [...a.features,...a.props]){
      if(![p.x,p.z,p.y??0,p.w??5,p.d??5,p.h??5].every(Number.isFinite)||(p.w??5)<=0||(p.d??5)<=0||(p.h??5)<=0||
        [p.w??5,p.d??5,p.h??5,Math.abs(p.x),Math.abs(p.z),Math.abs(p.y??0)].some(n=>n>2000))throw Error("Invalid dimensions in "+a.name);
    }
    for(const f of a.features){
      if(!["cover","platform","stairs","accent"].includes(f.kind)||typeof f.id!=="string")throw Error("Unsupported feature in "+a.name);
      if(f.axis!==undefined&&!['x','z'].includes(f.axis)||f.sign!==undefined&&f.sign!==1&&f.sign!==-1)throw Error("Invalid stair direction");
      if(f.attachment&&(!ids.has(f.attachment.platformId)||!["north","south","east","west"].includes(f.attachment.edge)))throw Error("Broken asset connection");
    }
    for(const p of a.props)if(!kinds.has(p.kind)||(p.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(p.color)))throw Error("Unsupported prop or color");
  }
  // Legacy custom recipes had no explicit cover material. Preserve their
  // protective behavior when migrating instead of guessing from their name.
  return structuredClone(doc.assets).map(a=>({...a,category:"My assets",
    features:a.features.map(f=>f.kind==="cover"?{...f,material:f.material??"reinforced"}:f)}));
}
