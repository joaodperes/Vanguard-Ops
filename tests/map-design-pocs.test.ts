import {describe,expect,test} from "bun:test";
import {MAPS} from "../src/lib/game-protocol";
import {propColliders} from "../src/lib/map-visuals";
import {
  FOREST_CANOPY_COVER,FOREST_TREE_DECKS,FOREST_TREE_STAIRS,FOREST_TREE_LADDERS,
  FOREST_BASE_TREES,FOREST_CANOPY_TREES,FOREST_TREE_TRUNKS,FOREST_CANOPY_DECKS,
  forestLadderOffset,forestTreeHatch,forestTrunkCollider,FOREST_HATCH_HALF,
} from "../src/lib/forest-warfare";
import {PLAYER_RADIUS} from "../src/lib/game-protocol";
import {MAP_DOCUMENTS,validateMapDocument} from "../src/lib/map-documents";
import {containerSideStripes} from "../src/lib/container-details";

function rectanglesTouch(a:{pos:number[];size:number[]},b:{pos:number[];size:number[]}):boolean {
  const dx=Math.max(0,Math.abs(a.pos[0]-b.pos[0])-a.size[0]-b.size[0]);
  const dz=Math.max(0,Math.abs(a.pos[2]-b.pos[2])-a.size[2]-b.size[2]);
  return dx<=.025&&dz<=.025;
}

describe("Forest Warfare and Breakwater route-design PoCs",()=>{
  test("container flicker regression: no intersecting rib overlays",()=>{
    expect(containerSideStripes(12,4.4,3.2)).toEqual([]);
  });
  test("tilted Breakwater container high end is capped against side entry",()=>{
    const prop=MAPS.shipyard.props?.find(p=>p.kind==="container"&&p.tilt);
    expect(prop).toBeDefined();
    const cap=propColliders([prop!],[]).find(c=>c.kind==="cover"&&Math.abs(c.pos[0]-(prop!.x+(prop!.w??8)/2-.12))<.01&&Math.abs(c.pos[2]-prop!.z)<.01);
    expect(cap).toBeDefined();
    expect(cap!.size[0]).toBeCloseTo(.12);
  });
  test("thin stair treads are scoped to Forest Warfare and Breakwater",()=>{
    expect(FOREST_TREE_STAIRS.length).toBeGreaterThan(80);
    expect(FOREST_TREE_STAIRS.every(t=>t.size[1]<=.091)).toBe(true);
    expect(FOREST_TREE_LADDERS.length).toBeGreaterThanOrEqual(50);
    const bwStairs=MAPS.shipyard.cover.filter(c=>c.kind==="stair");
    const rampStairs=bwStairs.filter(c=>c.pos[0]>33&&c.pos[0]<47&&Math.abs(c.pos[2]+48)<2.3);
    expect(bwStairs.filter(c=>!rampStairs.includes(c)).every(c=>c.size[1]<=.091)).toBe(true);
    expect(rampStairs.length).toBeGreaterThanOrEqual(7);
    expect(rampStairs.some(c=>c.size[1]>.1)).toBe(true);
    expect(MAPS.compound.cover.some(c=>c.kind==="stair"&&c.size[1]>.4)).toBe(true);
    expect(MAPS.bunker.cover.some(c=>c.kind==="stair"&&c.size[1]>.4)).toBe(true);
  });

  test("Forest canopy bridges form one connected, branching route network",()=>{
    const platforms=FOREST_CANOPY_COVER;
    const reached=new Set<number>([0]),queue=[0];
    while(queue.length){
      const current=queue.shift()!;
      for(let i=0;i<platforms.length;i++){
        if(reached.has(i)||!rectanglesTouch(platforms[current],platforms[i]))continue;
        reached.add(i);queue.push(i);
      }
    }
    expect(reached.size).toBe(platforms.length);
    expect(platforms.length).toBeGreaterThanOrEqual(12);
    // Collision clutter along the canopy is intentionally removed until visible rail/ladder meshes exist.
  });

  test("Forest tree-deck collision covers the central playable disk except the ladder hatch",()=>{
    // The deck is solid everywhere a defender can stand. The one deliberate
    // opening is the hatch above each climbable ladder: without it the ladder
    // led into the deck's underside and could never be used to reach the top.
    for(const tree of FOREST_BASE_TREES){
      const hatch=forestTreeHatch(tree);
      for(let x=-12;x<=12;x+=.5)for(let z=-12;z<=12;z+=.5){
        if(x*x+z*z>12*12)continue;
        const wx=tree.x+x;
        // The bole now fills the deck right up to its top, so points inside the
        // trunk are held up by the trunk itself — the deck is not expected there.
        if(Math.abs(wx-tree.x)<=forestTrunkCollider(tree)&&Math.abs(z-tree.z)<=forestTrunkCollider(tree))continue;
        const inHatch=Math.abs(wx-hatch.x)<=FOREST_HATCH_HALF&&Math.abs(z-hatch.z)<FOREST_HATCH_HALF-.02;
        expect(FOREST_TREE_DECKS.some(box=>
          Math.abs(wx-box.pos[0])<=box.size[0]&&Math.abs(z-box.pos[2])<=box.size[2]
        ),`${inHatch?"hatch":"unsupported treetop"} point ${wx},${z}`).toBe(!inHatch);
      }
      // The hatch is centred on the ladder and wide enough for the capsule.
      expect(Math.abs(hatch.x-(tree.x+tree.ladderSide*forestLadderOffset(tree)))).toBeLessThan(.01);
      expect(FOREST_HATCH_HALF*2).toBeGreaterThan(PLAYER_RADIUS*2+.4);
    }
  });

  test("Breakwater document validates and includes authored freight/climb routes",()=>{
    expect(validateMapDocument(MAP_DOCUMENTS.shipyard)).toEqual([]);
    const map=MAPS.shipyard;
    const containers=map.props?.filter(p=>p.kind==="container")??[];
    expect(containers.length).toBeGreaterThanOrEqual(25);
    expect(MAP_DOCUMENTS.shipyard.theme.props.filter(p=>p.kind==="container").length).toBeGreaterThanOrEqual(40);
    expect(containers.some(p=>(p.y??0)>=3.2)).toBe(true);
    expect(map.cover.filter(c=>c.kind==="stair").length).toBeGreaterThan(40);
    expect(map.environment.length).toBe(0);
    expect(map.props?.some(p=>p.kind==="ladder")).toBe(true);
    expect(map.props?.some(p=>p.kind==="container"&&p.tilt!==undefined)).toBe(true);
    expect(map.cover.filter(c=>c.kind==="stair").length).toBeGreaterThan(70);
    expect(map.cover.some(c=>c.kind==="solid"&&Math.abs(c.pos[0]-13)<.1&&c.size[1]>=6)).toBe(true);
    expect(map.cover.some(c=>c.kind==="solid"&&c.size[1]>=10)).toBe(true);
    expect(map.cover.filter(c=>c.kind==="cover"&&c.size[1]>=.55&&Math.abs(c.pos[0])<22&&Math.abs(c.pos[2])<22).length).toBeGreaterThanOrEqual(4);
    expect(map.environment.length).toBe(0);
    expect(map.props?.some(p=>p.kind==="ladder")).toBe(true);
    expect(map.environment.length).toBe(0);
    expect(map.props?.some(p=>p.kind==="ladder")).toBe(true);
    // Lower and stacked container colliders align with their visible model bases.
    expect(map.cover.some(c=>c.kind==="cover"&&Math.abs(c.pos[0]-62)<.1&&Math.abs(c.pos[2]-38)<.1&&Math.abs(c.pos[1]-1.6)<.1)).toBe(true);
    expect(map.cover.some(c=>c.kind==="cover"&&Math.abs(c.pos[0]-62)<.1&&Math.abs(c.pos[2]-38)<.1&&Math.abs(c.pos[1]-4.8)<.1)).toBe(true);
    // The playable edge is now a proper wall, not a jumpable half-height lip.
    expect(map.cover.some(c=>c.kind==="solid"&&c.size[1]>=2.4)).toBe(true);
  });
});

import {searchDestroySitesForMap,insideSearchDestroySite,hardpointZonesForMap} from "../src/lib/game-mode-rules";
import {botNextWaypoint,botTraversableEdge} from "../src/lib/bot-routing";
import {mapAllowedForMode} from "../src/lib/game-protocol";
import {weaponAcousticSpace} from "../src/lib/weapon-audio";
import {CTF_LAYOUTS} from "../src/lib/ctf-layouts";

describe("Search & Destroy objective locations",()=>{
  test("sites are distributed into covered map areas rather than a shared open lane",()=>{
    const dustwater=searchDestroySitesForMap("dustwater",112);
    const verdant=searchDestroySitesForMap("compound",148);
    const ridgefall=searchDestroySitesForMap("skybridge",140);
    expect(dustwater[0].pos).toEqual([-12,0,-15]);
    expect(dustwater[1].pos).toEqual([15,0,25]);
    expect(verdant[0].pos).toEqual([-78,0,50]);
    expect(verdant[1].pos).toEqual([108,0,50]);
    expect(ridgefall[0].pos).toEqual([-110,0,15]);
    expect(ridgefall[1].pos).toEqual([100,0,30]);
    expect(Math.hypot(ridgefall[0].pos[0]-ridgefall[1].pos[0],ridgefall[0].pos[2]-ridgefall[1].pos[2])).toBeGreaterThan(150);
    const covered=(site:{pos:number[]},map:{cover:{pos:number[];size:number[]}[]})=>
      Math.min(...map.cover.map(box=>Math.hypot(
        Math.max(0,Math.abs(site.pos[0]-box.pos[0])-box.size[0]),
        Math.max(0,Math.abs(site.pos[2]-box.pos[2])-box.size[2]),
      )));
    for(const [sites,map] of [[dustwater,MAPS.dustwater],[verdant,MAPS.compound],[ridgefall,MAPS.skybridge]] as const)
      for(const site of sites)expect(covered(site,map)).toBeLessThanOrEqual(25);

    // Forest Warfare uses both halves of its own map: one site on the valley
    // floor, one up on the canopy pathway network. Each is level-locked, so a
    // player underneath a hub cannot plant or defuse through its deck.
    const forest=searchDestroySitesForMap("forest_warfare",MAPS.forest_warfare.size);
    expect(forest).toHaveLength(2);
    const floorSite=forest.find(s=>s.pos[1]===0)!, canopySite=forest.find(s=>s.pos[1]>0)!;
    expect(floorSite).toBeDefined();
    expect(canopySite).toBeDefined();
    expect(canopySite.pos[1]).toBeGreaterThan(8);
    for(const site of forest)expect(site.verticalTolerance).toBeGreaterThan(1);
    // The elevated site stands on a real hub deck (its own hub surface).
    expect(FOREST_CANOPY_TREES.some(t=>Math.hypot(t.x-canopySite.pos[0],t.z-canopySite.pos[2])<1&&
      Math.abs(t.top-canopySite.pos[1])<.1)).toBe(true);
    // Level matters: the floor is not the canopy site, and vice versa.
    const at=(x:number,y:number,z:number)=>[x,y,z] as [number,number,number];
    expect(insideSearchDestroySite(canopySite,at(canopySite.pos[0],0,canopySite.pos[2]))).toBe(false);
    expect(insideSearchDestroySite(canopySite,at(canopySite.pos[0],canopySite.pos[1],canopySite.pos[2]))).toBe(true);
    expect(insideSearchDestroySite(floorSite,at(floorSite.pos[0],canopySite.pos[1],floorSite.pos[2]))).toBe(false);

    // Expanded S&D, Hardpoint, Frontier, CTF, and mode-parity maps all have clear, walkable objective sites & spawns.
    for(const mapId of ["compound","skybridge","bunker","shipyard","whiteout_depot","emberhold"] as const){
      expect(mapAllowedForMode("searchdestroy",mapId)).toBe(true);
      const sites=searchDestroySitesForMap(mapId,MAPS[mapId].size);
      expect(sites.length).toBe(2);
      expect(Math.hypot(sites[0].pos[0]-sites[1].pos[0],sites[0].pos[2]-sites[1].pos[2])).toBeGreaterThanOrEqual(45);
      for(const site of sites)expect(covered(site,MAPS[mapId])).toBeLessThanOrEqual(25);
    }
    for(const mapId of ["whiteout_depot","floodgate","compound","skybridge","shipyard","emberhold"] as const){
      expect(mapAllowedForMode("hardpoint",mapId)).toBe(true);
      const zones=hardpointZonesForMap(mapId);
      expect(zones.length).toBe(5);
      for(const zone of zones)expect(covered(zone,MAPS[mapId])).toBeLessThanOrEqual(25);
    }

    // Afterlight City mode parity, Emberhold team separation, CTF layouts, and acoustics.
    expect(mapAllowedForMode("ffa","terminal")).toBe(true);
    expect(mapAllowedForMode("tdm","arena_neon")).toBe(true);
    expect(mapAllowedForMode("tdm","emberhold")).toBe(true);
    expect(MAPS.emberhold.spawns.red.every(p=>p[1]===5&&p[2]<0)).toBe(true);
    expect(MAPS.emberhold.spawns.blue.every(p=>p[1]===5&&p[2]>0)).toBe(true);
    expect(CTF_LAYOUTS.orbital_nexus?.spawns.red.length).toBeGreaterThanOrEqual(6);
    expect(CTF_LAYOUTS.floodgate?.spawns.red.length).toBeGreaterThanOrEqual(12);
    expect(weaponAcousticSpace("skybridge")).toBe("indoor");
    expect(weaponAcousticSpace("orbital_nexus")).toBe("indoor");
    expect(weaponAcousticSpace("compound")).toBe("outdoor");
    expect(weaponAcousticSpace("emberhold")).toBe("urban");
  });
});

describe("Bot navigation around destructible walls",()=>{
  test("uses a reachable side waypoint when bounded route search cannot complete",()=>{
    const wall={pos:[0,0,0] as [number,number,number],size:[4,2,1] as [number,number,number],kind:"cover" as const,environmentId:"test-wall"};
    const cover=[wall];
    const start:[number,number,number]=[-20,0,0],goal:[number,number,number]=[20,0,0];
    const waypoint=botNextWaypoint(start,goal,cover,50,3,[],[],undefined,1);
    expect(waypoint).not.toBeNull();
    expect(Math.abs(waypoint![0])).toBeGreaterThan(4);
    expect(botTraversableEdge(start,waypoint![0],waypoint![2],cover,[]) ).not.toBeNull();
  });
});
