/** Player-reported map pass: entrances, climbable tops, solid tilted shells,
 * biome-specific surfaces, and density in large open environments. */
import {describe,expect,test} from "bun:test";
import {MAPS,type CoverBox,type MapProp} from "../src/lib/game-protocol";
import {MAP_BLUEPRINTS,insideRegions} from "../src/lib/map-blueprints";
import {
  MAP_VISUAL_THEMES,cityBuildingBoxes,cityChurchTowerBoxes,cityEntranceDirection,mapProps,propColliders,
} from "../src/lib/map-visuals";
import {MAP_SURFACE_PATTERNS} from "../src/lib/map-theme-contract";
import {botLadderAt,botLadderCrest,botLadderLanding,botMoveBlocked,botPositionEmbedded} from "../src/lib/bot-physics";
import {cityCoverKey,hiddenCityColliderKeys} from "../src/lib/city-render-colliders";
import {
  FOREST_OBJECTS,FOREST_SMALL_TREE_TRUNK_HEIGHT,FOREST_PATHWAY_LIP,FOREST_CANOPY_TREES,
  FOREST_CANOPY_BRIDGES,forestTreeCanopyCenters,
} from "../src/lib/forest-warfare";

const bodyIntersects=(box:CoverBox,x:number,y:number,z:number,r=.4,h=1.8)=>
  box.pos[1]+box.size[1]>y&&box.pos[1]-box.size[1]<y+h&&
  Math.abs(box.pos[0]-x)<box.size[0]+r&&Math.abs(box.pos[2]-z)<box.size[2]+r;
const top=(box:CoverBox)=>box.pos[1]+box.size[1];

describe("Map accessibility and art-direction regressions",()=>{
  test("Afterlight doors face a playable approach instead of another building wall",()=>{
    for(const id of ["terminal","arena_neon"]){
      const buildings=(MAPS[id].props??[]).filter(p=>p.kind==="building");
      expect(buildings.length).toBeGreaterThan(100);
      const boxes=buildings.map(p=>({prop:p,boxes:cityBuildingBoxes(p)}));
      for(const {prop,boxes:own} of boxes){
        expect(prop.turns).toBeDefined();
        const [nx,nz]=cityEntranceDirection(prop);
        const localDepth=(prop.turns!%2===1?(prop.w??20):(prop.d??20));
        const faceX=prop.x+nx*localDepth/2,faceZ=prop.z+nz*localDepth/2;
        // The centre of the front opening must be genuinely open in collision.
        expect(own.some(c=>bodyIntersects(c,faceX,0.05,faceZ))).toBe(false);
        for(const distance of [.9,2.2,3.5]){
          const x=faceX+nx*distance,z=faceZ+nz*distance;
          expect(insideRegions(x,z,MAP_BLUEPRINTS.maps[id].regions,1)).toBe(true);
          const obstructed=boxes.some(other=>other.prop!==prop&&
            other.boxes.some(c=>bodyIntersects(c,x,0,z)));
          expect({map:id,lot:[prop.x,prop.z],distance,obstructed}).toEqual({
            map:id,lot:[prop.x,prop.z],distance,obstructed:false,
          });
        }
      }
    }
  });

  test("Dustwater church roof opens into a real tower ladder shaft and top landing",()=>{
    const map=MAPS.dustwater;
    const church=(map.props??[]).find(p=>p.kind==="building"&&p.use==="church");
    expect(church).toBeDefined();
    const ladder=map.cover.filter(c=>c.ladder&&Math.abs(c.pos[0]-(church!.x+1.0))<.1&&Math.abs(c.pos[2]-church!.z)<.1);
    const tower=cityChurchTowerBoxes(church!);
    const hidden=hiddenCityColliderKeys(map.props??[]);
    expect(tower.length).toBeGreaterThan(ladder.length);
    expect(tower.every(c=>hidden.has(cityCoverKey(c)))).toBe(true);
    // Use only the centered, built-in bell tower: a second offset set of
    // authored walls/platforms created a disconnected pseudo-tower and blocked
    // movement inside the church.
    expect(MAP_BLUEPRINTS.maps.dustwater.features.some(f=>f.id.startsWith("church-tower-"))).toBe(false);
    expect(church!.text).toBe("CHURCH");
    const expectedTop=(church!.y??0)+(church!.h??6.2)+8.8;
    expect(ladder.length).toBe(Math.ceil(8.8/.42));
    const ladderX=church!.x+1.0;
    const first=botLadderAt(map.cover,ladderX,church!.z,church!.h??6.2);
    expect(first).not.toBeNull();
    expect(botLadderCrest(map.cover,first!)).toBeCloseTo(expectedTop,6);
    const landing=botLadderLanding(map.cover,ladderX,church!.z,church!.h??6.2);
    expect(landing).not.toBeNull();
    expect(landing![1]).toBeCloseTo(expectedTop,6);
    // The ladder stays clear through both ring levels; it is mounted beside the
    // wall and the side landing tongue does not cross its body column.
    for(let y=(church!.h??6.2);y<expectedTop+.5;y+=.4){
      const blockers=map.cover.filter(c=>!c.ladder&&bodyIntersects(c,ladderX,y,church!.z,.35,1.8));
      expect({y,blockers:blockers.length}).toEqual({y,blockers:0});
    }
  });

  test("Breakwater crane ladder crests onto an enlarged, walkable platform",()=>{
    const map=MAPS.shipyard,ladder=(map.props??[]).find(p=>p.kind==="ladder");
    expect(ladder).toBeDefined();
    const landing=botLadderLanding(map.cover,ladder!.x,ladder!.z,ladder!.y??0);
    expect(landing).not.toBeNull();
    expect(landing![1]).toBeCloseTo(ladder!.h??0,5);
    expect(Math.hypot(landing![0]-ladder!.x,landing![2]-ladder!.z)).toBeLessThan(1.2);
    const deckPanels=map.cover.filter(c=>c.kind==="platform"&&
      Math.abs(top(c)-landing![1])<.01&&Math.abs(c.pos[0]-12)<3&&Math.abs(c.pos[2]-ladder!.z)<3);
    expect(deckPanels.length).toBeGreaterThanOrEqual(2);
    // The mast-side ladder passes through an actual edge hatch rather than
    // ending under a solid landing slab. The west panel is reachable by stepping
    // sideways at the crest.
    for(let y=12.0;y<landing![1]+.2;y+=.2){
      expect(deckPanels.some(c=>bodyIntersects(c,ladder!.x,y,ladder!.z,.35,1.8))).toBe(false);
    }
    expect(deckPanels.some(c=>
      Math.abs(c.pos[0]-12)<3&&c.pos[0]+c.size[0]>=13.0&&
      Math.abs(c.pos[2]-ladder!.z)<c.size[2]+.1)).toBe(true);
    // The mast centre / old ladder position is outside the rung grab volume;
    // only the designated face-side ladder can be climbed.
    expect(botLadderAt(map.cover,13,59,0)).toBeNull();
    expect(botLadderAt(map.cover,ladder!.x,ladder!.z,0)).not.toBeNull();
    // The ladder is mounted on the mast face but offset from the low boom chord,
    // giving the climber head clearance at the crest.
    const crestY=landing![1];
    const headRoom=map.cover.filter(c=>!c.ladder&&c.kind!=="platform"&&
      bodyIntersects(c,ladder!.x,crestY,ladder!.z,.35,1.8));
    expect(headRoom).toHaveLength(0);
  });

  test("tilted Breakwater containers have solid side skirts as well as walkable ramp treads",()=>{
    const tilted=(MAPS.shipyard.props??[]).find(p=>p.kind==="container"&&p.tilt);
    expect(tilted).toBeDefined();
    const boxes=propColliders([tilted!],[]);
    const stairs=boxes.filter(c=>c.kind==="stair");
    const skirts=boxes.filter(c=>c.kind==="cover"&&c.material==="reinforced");
    expect(stairs.length).toBe(Math.ceil((tilted!.h??3)/.42));
    expect(skirts.length).toBe(stairs.length*2+1);
    const ramp=[...stairs].sort((a,b)=>a.pos[0]-b.pos[0]);
    for(let i=1;i<ramp.length;i++)
      expect(ramp[i-1].pos[0]+ramp[i-1].size[0]+ramp[i].size[0]-ramp[i].pos[0]).toBeGreaterThanOrEqual(.03);
    expect(skirts.filter(c=>c.size[2]===.12)).toHaveLength(stairs.length*2);
    expect(boxes.every(c=>c.material==="reinforced")).toBe(true);
    const highEnd=boxes.find(c=>c.kind==="cover"&&Math.abs(c.pos[0]-(tilted!.x+(tilted!.w??8)/2-.12))<.01&&
      Math.abs(c.pos[2]-tilted!.z)<.01)!;
    expect(highEnd).toBeDefined();
    // The end cap blocks both a direct bot sweep and an actor already pushed
    // against the sloped container shell; the same shared cover array is used
    // by local players, solo bots and authoritative server bots.
    expect(botPositionEmbedded(boxes,[tilted!.x+(tilted!.w??8)/2,1.5,tilted!.z],1.5)).toBe(true);
    expect(botMoveBlocked(boxes,[tilted!.x+(tilted!.w??8)/2+1,0,tilted!.z],
      [tilted!.x+(tilted!.w??8)/2-.02,0,tilted!.z],1.5)).toBe(true);
  });

  test("Whiteout, Floodgate and Orbital use unmistakable local wall motifs",()=>{
    expect(MAP_SURFACE_PATTERNS).toContain("ice_panel");
    expect(MAP_SURFACE_PATTERNS).toContain("hydro_concrete");
    expect(MAP_SURFACE_PATTERNS).toContain("orbital_panel");
    expect(MAP_VISUAL_THEMES.whiteout_depot.surfaces?.wall.pattern).toBe("ice_panel");
    expect(MAP_VISUAL_THEMES.floodgate.surfaces?.wall.pattern).toBe("hydro_concrete");
    expect(MAP_VISUAL_THEMES.orbital_nexus.surfaces?.wall.pattern).toBe("orbital_panel");
    expect(MAP_VISUAL_THEMES.whiteout_depot.palette.wall).not.toBe(MAP_VISUAL_THEMES.floodgate.palette.wall);
    expect(MAP_VISUAL_THEMES.orbital_nexus.palette.accent).toBe("#42e6f4");
  });

  test("Verdant Ruins fills more of its broad outer paths without burying spawns",()=>{
    const plan=MAP_BLUEPRINTS.maps.compound;
    const props=mapProps("compound",plan,MAP_VISUAL_THEMES.compound);
    const trees=props.filter(p=>p.kind==="tree");
    expect(props.length).toBeGreaterThanOrEqual(190);
    expect(trees.length).toBeGreaterThanOrEqual(100);
    expect(trees.filter(p=>Math.abs(p.x)>60).length).toBeGreaterThan(35);
    expect(trees.filter(p=>Math.abs(p.z)>50).length).toBeGreaterThan(20);
    const spawns=[...plan.spawns.ffa,...plan.spawns.red,...plan.spawns.blue];
    for(const p of props.filter(p=>["tree","rock","ruin","temple"].includes(p.kind)))
      expect(spawns.some(s=>Math.abs(s[0]-p.x)<((p.w??(p.kind==="tree"?1:8))/2)+2.5&&
        Math.abs(s[2]-p.z)<((p.d??(p.kind==="tree"?1:7))/2)+2.5)).toBe(false);
  });

  test("Floodgate generators use visible-sized collision and no duplicate invisible machine walls",()=>{
    const plan=MAP_BLUEPRINTS.maps.floodgate;
    const generators=(MAPS.floodgate.props??[]).filter(p=>p.kind==="generator");
    expect(generators.length).toBeGreaterThanOrEqual(4);
    for(const p of generators){
      const colliders=propColliders([p],[],plan.features);
      expect(colliders).toHaveLength(1);
      expect(colliders[0].size[0]).toBeCloseTo((p.w??0)*.49,5);
      expect(colliders[0].size[2]).toBeCloseTo((p.d??0)*.49,5);
      expect(plan.features.some(f=>f.kind==="cover"&&f.x===p.x&&f.z===p.z)).toBe(false);
    }
  });

  test("Verdant Ruins gives shrines real stairs and telegraphed timed spike routes",()=>{
    const plan=MAP_BLUEPRINTS.maps.compound;
    const shrines=plan.features.filter(f=>f.id.includes("verdant-")&&f.kind==="platform");
    expect(shrines).toHaveLength(2);
    expect(new Set(shrines.map(f=>(f.y??0)+f.h)).size).toBe(2);
    for(const shrine of shrines){
      const surface=MAPS.compound.cover.find(c=>c.kind==="platform"&&
        Math.abs(c.pos[0]-shrine.x)<.01&&Math.abs(c.pos[2]-shrine.z)<.01&&
        Math.abs(c.pos[1]+c.size[1]-(shrine.y??0)-shrine.h)<.01);
      expect(surface).toBeDefined();
      const treads=MAPS.compound.cover.filter(c=>c.kind==="stair"&&!c.ladder&&
        Math.abs(c.pos[0]-shrine.x)<3&&Math.abs(c.pos[2]-shrine.z)<18);
      // Platform features generate two real physical stair flights.
      expect(shrine.autoStairs).not.toBe(false);
      expect(treads.length).toBeGreaterThan(4);
    }
    expect(plan.hazards?.filter(h=>h.type==="spikes"&&h.warningFor&&h.activeFor)).toHaveLength(2);
  });

  test("Forest Warfare has more floating-tree hubs and separated, connected decking",()=>{
    expect(FOREST_CANOPY_TREES.length).toBeGreaterThanOrEqual(10);
    expect(FOREST_PATHWAY_LIP).toBeLessThanOrEqual(.02);
    const contestedHubs=FOREST_CANOPY_TREES.filter(t=>Math.abs(t.x)<=35&&Math.abs(t.z)>=25);
    expect(contestedHubs.length).toBeGreaterThanOrEqual(2);
    expect(contestedHubs.every(t=>Math.abs(t.x)<60&&Math.abs(t.z)<40)).toBe(true);
    const contestedRoutes=FOREST_CANOPY_BRIDGES.filter(b=>
      b.ballisticId?.startsWith("forest:path:7:")||b.ballisticId?.startsWith("forest:path:8:"));
    expect(contestedRoutes.length).toBeGreaterThanOrEqual(7);
    expect(contestedRoutes.every(b=>Math.abs(b.pos[0])<40&&Math.abs(b.pos[2])<30)).toBe(true);
    for(const hub of FOREST_CANOPY_TREES){
      const touching=FOREST_CANOPY_BRIDGES.filter(b=>
        Math.abs(b.pos[0]-hub.x)<b.size[0]+hub.deckRadius&&
        Math.abs(b.pos[2]-hub.z)<b.size[2]+hub.deckRadius);
      expect(touching.length,`floating tree ${hub.x},${hub.z} needs a bridge`).toBeGreaterThan(0);
    }
    expect(FOREST_CANOPY_BRIDGES.every(b=>b.pos[1]+b.size[1] <=
      Math.max(...FOREST_CANOPY_TREES.map(t=>t.top))-.02)).toBe(true);
  });

  test("Forest Warfare spreads more trees into the flanks and every crown meets its bole",()=>{
    const trees=FOREST_OBJECTS.filter(p=>p.kind==="tree");
    expect(trees.length).toBeGreaterThanOrEqual(110);
    expect(trees.filter(p=>Math.abs(p.x)>80).length).toBeGreaterThan(30);
    expect(trees.filter(p=>Math.abs(p.z)>30).length).toBeGreaterThan(30);
    for(const p of trees){
      const lowerConeBottom=forestTreeCanopyCenters(p.h)[0]-2.3;
      expect(lowerConeBottom).toBeLessThanOrEqual(FOREST_SMALL_TREE_TRUNK_HEIGHT);
      expect(lowerConeBottom).toBeGreaterThan(0);
      expect(forestTreeCanopyCenters(p.h).at(-1)!+2.3)
        .toBeGreaterThanOrEqual(Math.max(10,p.h*.52+5.29));
    }
  });
});
