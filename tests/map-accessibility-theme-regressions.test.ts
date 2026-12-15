/** Player-reported map pass: entrances, climbable tops, solid tilted shells,
 * biome-specific surfaces, and density in large open environments. */
import {describe,expect,test} from "bun:test";
import {MAPS,type CoverBox,type MapProp} from "../src/lib/game-protocol";
import {MAP_BLUEPRINTS,insideRegions} from "../src/lib/map-blueprints";
import {
  MAP_VISUAL_THEMES,cityBuildingBoxes,cityChurchTowerBoxes,cityEntranceDirection,mapProps,propColliders,
} from "../src/lib/map-visuals";
import {MAP_SURFACE_PATTERNS} from "../src/lib/map-theme-contract";
import {botLadderAt,botLadderCrest,botLadderLanding} from "../src/lib/bot-physics";
import {cityCoverKey,hiddenCityColliderKeys} from "../src/lib/city-render-colliders";
import {
  FOREST_OBJECTS,FOREST_SMALL_TREE_TRUNK_HEIGHT,forestTreeCanopyCenters,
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
    const ladder=map.cover.filter(c=>c.ladder&&Math.abs(c.pos[0]-church!.x)<.1&&Math.abs(c.pos[2]-church!.z)<.1);
    const tower=cityChurchTowerBoxes(church!);
    const hidden=hiddenCityColliderKeys(map.props??[]);
    expect(tower.length).toBeGreaterThan(ladder.length);
    expect(tower.every(c=>hidden.has(cityCoverKey(c)))).toBe(true);
    const expectedTop=(church!.y??0)+(church!.h??6.2)+8.8;
    expect(ladder.length).toBe(Math.ceil(8.8/.42));
    const first=botLadderAt(map.cover,church!.x,church!.z,church!.h??6.2);
    expect(first).not.toBeNull();
    expect(botLadderCrest(map.cover,first!)).toBeCloseTo(expectedTop,6);
    const landing=botLadderLanding(map.cover,church!.x,church!.z,church!.h??6.2);
    expect(landing).not.toBeNull();
    expect(landing![1]).toBeCloseTo(expectedTop,6);
    // The tower has an actual roof cutout: no slab or stair wedge caps its foot.
    for(let y=(church!.h??6.2);y<expectedTop+.5;y+=.4){
      const blockers=map.cover.filter(c=>!c.ladder&&bodyIntersects(c,church!.x,y,church!.z));
      expect({y,blockers:blockers.length}).toEqual({y,blockers:0});
    }
  });

  test("Breakwater crane ladder crests onto an enlarged, walkable platform",()=>{
    const map=MAPS.shipyard,ladder=(map.props??[]).find(p=>p.kind==="ladder");
    expect(ladder).toBeDefined();
    const landing=botLadderLanding(map.cover,ladder!.x,ladder!.z,ladder!.y??0);
    expect(landing).not.toBeNull();
    expect(landing![1]).toBeCloseTo(ladder!.h??0,5);
    expect(Math.hypot(landing![0]-ladder!.x,landing![2]-ladder!.z)).toBeLessThan(.45);
    const deck=map.cover.find(c=>c.kind==="platform"&&Math.abs(c.pos[0]-12.145)<.01&&Math.abs(c.pos[2]-ladder!.z)<.01);
    expect(deck).toBeDefined();
    expect(deck!.pos[0]+deck!.size[0]-ladder!.x).toBeGreaterThan(.35);
  });

  test("tilted Breakwater containers have solid side skirts as well as walkable ramp treads",()=>{
    const tilted=(MAPS.shipyard.props??[]).find(p=>p.kind==="container"&&p.tilt);
    expect(tilted).toBeDefined();
    const boxes=propColliders([tilted!],[]);
    const stairs=boxes.filter(c=>c.kind==="stair");
    const skirts=boxes.filter(c=>c.kind==="cover"&&c.material==="reinforced");
    expect(stairs.length).toBe(Math.ceil((tilted!.h??3)/.42));
    expect(skirts.length).toBe(stairs.length*2);
    expect(skirts.every(c=>c.size[2]===.12)).toBe(true);
    expect(boxes.every(c=>c.material==="reinforced")).toBe(true);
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
