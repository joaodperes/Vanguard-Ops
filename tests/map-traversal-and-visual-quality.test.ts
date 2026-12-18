import {describe,expect,test} from "bun:test";
import {MAPS,LADDER_CLIMB_SPEED,PLAYER_RADIUS,type Vec3} from "../src/lib/game-protocol";
import {propColliders} from "../src/lib/map-visuals";
import {cityCoverKey,hiddenCityColliderKeys,hiddenDetailedPropColliderKeys} from "../src/lib/city-render-colliders";
import {surfaceBumpScale} from "../src/lib/map-materials";
import {
  CASTLE_MASONRY_MATERIALS,CASTLE_RUBBLE_MAX_PROUD,CASTLE_WALL_MIN_HEIGHT,
  castleWallDressing,castleWalls,
} from "../src/lib/castle-wall-dressing";
import {
  FOREST_BASE_TREES,FOREST_CANOPY_COVER,FOREST_CANOPY_TREES,FOREST_TREE_DECKS,
  FOREST_TREE_LADDERS,FOREST_TREE_PARAPETS,FOREST_TREE_TRUNKS,FOREST_CANOPY_BRIDGES,FOREST_CANOPY_DECKS,forestCoverRenderedByProxy,forestLadderOffset,
  FOREST_PATHWAY_HALF,FOREST_PATHWAY_STEP,
} from "../src/lib/forest-warfare";
import {botGroundHeight,botMoveBlocked} from "../src/lib/bot-physics";

const overlapXZ=(a:{pos:Vec3;size:Vec3},b:{pos:Vec3;size:Vec3})=>
  Math.abs(a.pos[0]-b.pos[0])<a.size[0]+b.size[0]&&Math.abs(a.pos[2]-b.pos[2])<a.size[2]+b.size[2];
const touchesXZ=(a:{pos:Vec3;size:Vec3},b:{pos:Vec3;size:Vec3},tolerance=.05)=>{
  const dx=Math.max(0,Math.abs(a.pos[0]-b.pos[0])-a.size[0]-b.size[0]);
  const dz=Math.max(0,Math.abs(a.pos[2]-b.pos[2])-a.size[2]-b.size[2]);
  return dx<=tolerance&&dz<=tolerance;
};
const top=(b:{pos:Vec3;size:Vec3})=>b.pos[1]+b.size[1];
const sameTop=(a:{pos:Vec3;size:Vec3},b:{pos:Vec3;size:Vec3})=>Math.abs(top(a)-top(b))<.3;

describe("Climbable ladders (Breakwater crane and Forest Warfare)",()=>{
  test("ladder props become flagged rung volumes that never block actors",()=>{
    const ladder=MAPS.shipyard.props?.find(p=>p.kind==="ladder");
    expect(ladder).toBeDefined();
    const rungs=propColliders([ladder!],[]);
    expect(rungs.length).toBeGreaterThanOrEqual(30);
    expect(rungs.every(r=>r.kind==="stair"&&r.ladder===true)).toBe(true);
    // Rungs ascend from the ground to the lookout height in steps a climber can follow.
    const sorted=[...rungs].sort((a,b)=>top(a)-top(b));
    expect(top(sorted[0])).toBeLessThanOrEqual(.45);
    expect(Math.abs(top(sorted.at(-1)!)-(ladder!.h??0))).toBeLessThan(.01);
    for(let i=1;i<sorted.length;i++)expect(top(sorted[i])-top(sorted[i-1])).toBeLessThanOrEqual(.42);
    // Rungs support nobody: bots hold them (botLadderClimb) instead of standing on them.
    const [x,,z]=sorted[0].pos;
    expect(botMoveBlocked(rungs,[x,0,z+3],[x,0,z-3],0)).toBe(false);
    expect(botGroundHeight(rungs,x,z,0)).toBe(0);
    expect(LADDER_CLIMB_SPEED).toBeGreaterThan(2);
    expect(LADDER_CLIMB_SPEED).toBeLessThan(6);
  });

  test("Breakwater's crane ladder tops out facing the lookout nest",()=>{
    const props=MAPS.shipyard.props??[];
    const ladder=props.find(p=>p.kind==="ladder")!;
    const crane=props.find(p=>p.kind==="crane")!;
    const colliders=propColliders([crane],[]);
    const mast=colliders.find(c=>c.kind==="solid"&&Math.abs(c.pos[0]-crane.x)<.01&&Math.abs(c.pos[2]-crane.z)<.01)!;
    // The ladder leans on the mast face that is on its own side of the tower.
    const ladderSide=Math.sign(ladder.x-mast.pos[0]);
    const mastFace=mast.pos[0]+ladderSide*mast.size[0];
    expect(Math.abs(ladder.x-mastFace)).toBeLessThan(.25);
    // ...and it crests at the walking surface, not at the mast cap: ending on
    // the slab's underside left a knee-high lip of deck over the last rung.
    const mastCap=top(mast);
    expect(ladder.h!).toBeGreaterThan(mastCap);
    // A climber holds those rungs facing the tower, so the lookout nest has to
    // stand on the far side of the mast — behind the climber's back was the bug.
    const landing=MAPS.shipyard.cover.find(c=>c.kind==="platform"&&Math.abs(c.pos[2]-crane.z)<1&&
      Math.sign(c.pos[0]-mast.pos[0])===-ladderSide);
    expect(landing).toBeDefined();
    // The climb crest and the nest are both carried by the boom's walk plate, so
    // the crossing over the mast cap is steel, not air.
    const boom=colliders.find(c=>c.kind==="solid"&&c.size[0]>5)!;
    for(const cx of [ladder.x,landing!.pos[0]]){
      expect(Math.abs(cx-boom.pos[0])).toBeLessThanOrEqual(boom.size[0]);
      expect(Math.abs(crane.z-boom.pos[2])).toBeLessThanOrEqual(boom.size[2]);
    }
    // The nest is not floating, and the ladder's own side of the mast now has a
    // landing plate flush with it: the climber steps off level, not into air.
    expect(top(landing!)).toBeGreaterThan(top(boom));
    const ladderLanding=MAPS.shipyard.cover.find(c=>c.kind==="platform"&&
      Math.abs(top(c)-ladder.h!)<.01&&c.pos[0]+c.size[0]>=13.0&&
      Math.abs(c.pos[2]-ladder.z)<c.size[2]+.1);
    expect(ladderLanding).toBeDefined();
    expect(top(ladderLanding!)).toBeCloseTo(ladder.h!,5);
    // The hatch removes platform collision directly below the ladder, while a
    // neighbouring panel is within one step for the sideways crest.
    expect(Math.abs(ladderLanding!.pos[0]-ladder.x)-ladderLanding!.size[0]).toBeLessThan(1.2);
    // Every plate of the lookout touches the next one, from the deck the squads
    // fight over out to the ladder: no plate is reachable only by jumping.
    const walkway=MAPS.shipyard.cover
      .filter(c=>c.kind==="platform"&&Math.abs(c.pos[2]-crane.z)<1&&Math.abs(top(c)-top(landing!))<.01)
      .sort((a,b)=>a.pos[0]-b.pos[0]);
    expect(walkway.length).toBeGreaterThanOrEqual(3);
    for(let i=1;i<walkway.length;i++)expect(touchesXZ(walkway[i-1],walkway[i],.01)).toBe(true);
    const deck=MAPS.shipyard.cover.find(c=>c.kind==="platform"&&Math.abs(c.pos[2]-crane.z)<1&&c!==landing&&
      Math.abs(top(c)-top(landing!))<.01)!;
    expect(touchesXZ(landing!,deck,.01)).toBe(true);
    // The deck rides the same boom, further out along it.
    expect(deck.pos[0]).toBeGreaterThan(boom.pos[0]-boom.size[0]);
    expect(deck.pos[0]+deck.size[0]).toBeLessThan(boom.pos[0]+boom.size[0]);
  });
});

describe("Breakwater freight containers",()=>{
  const containers=()=>MAPS.shipyard.props?.filter(p=>p.kind==="container")??[];
  const cover=()=>MAPS.shipyard.cover;

  test("every visible container has a matching solid collider and nothing floats",()=>{
    const hidden=hiddenDetailedPropColliderKeys(MAPS.shipyard.props??[]);
    for(const p of containers()){
      if(p.tilt){
        // Toppled containers are climbable ramps (stair boxes along their length).
        const ramp=cover().filter(c=>c.kind==="stair"&&c.ladder!==true&&Math.abs(c.pos[2]-p.z)<.05&&
          Math.abs(c.pos[0]-p.x)<(p.w??8)/2+.05);
        expect(ramp.length).toBeGreaterThanOrEqual(7);
        for(const step of ramp)expect(hidden.has(cityCoverKey(step))).toBe(true);
        continue;
      }
      const body=cover().find(c=>c.kind==="cover"&&Math.abs(c.pos[0]-p.x)<.05&&Math.abs(c.pos[2]-p.z)<.05&&
        Math.abs(c.pos[1]-((p.y??0)+(p.h??3.2)/2))<.05);
      expect(body,`container ${p.x},${p.z} y=${p.y??0} has no collider`).toBeDefined();
      expect(body!.size[0]).toBeCloseTo((p.w??8)/2,2);
      expect(body!.size[2]).toBeCloseTo((p.d??7)/2,2);
      // The textured proxy must not be drawn over the painted model (flicker).
      expect(hidden.has(cityCoverKey(body!))).toBe(true);
      if((p.y??0)>0){
        const base=containers().find(q=>q!==p&&Math.abs(q.x-p.x)<.05&&Math.abs(q.z-p.z)<.05&&
          Math.abs((q.y??0)+(q.h??3.2)-(p.y??0))<.05);
        expect(base,`stacked container ${p.x},${p.z} floats without a container beneath`).toBeDefined();
      }
    }
    expect(containers().length).toBeGreaterThanOrEqual(40);
  });

  test("container tops form multilevel routes linked by gantries and stairs",()=>{
    const c=cover();
    const stackTop=(x:number,z:number)=>c.find(b=>b.kind==="cover"&&Math.abs(b.pos[0]-x)<.05&&Math.abs(b.pos[2]-z)<.05&&Math.abs(top(b)-6.4)<.05);
    // 6.4m gantry between the two double stacks.
    const gantry=c.find(b=>b.kind==="platform"&&Math.abs(top(b)-6.4)<.05&&Math.abs(b.pos[2]+17)<.05&&b.size[0]>5)!;
    expect(gantry).toBeDefined();
    const west=stackTop(-38,-17)!,east=stackTop(-13,-17)!;
    expect(sameTop(gantry,west)&&sameTop(gantry,east)).toBe(true);
    expect(touchesXZ(gantry,west,.05)).toBe(true);
    expect(touchesXZ(gantry,east,.05)).toBe(true);
    // Thin stairs climb from a single container top (3.2) to the central double stack.
    const stairs=c.filter(b=>b.kind==="stair"&&b.ladder!==true&&b.pos[1]>3&&b.pos[1]<7&&Math.abs(b.pos[2]+1)<.05);
    expect(stairs.length).toBeGreaterThanOrEqual(8);
    expect(stairs.every(b=>b.size[1]<=.091)).toBe(true);
    expect(Math.max(...stairs.map(top))).toBeCloseTo(6.4,1);
    // 3.2m gap bridges tie adjacent single containers into a lower loop.
    const bridges=c.filter(b=>b.kind==="platform"&&Math.abs(top(b)-3.2)<.05);
    expect(bridges.length).toBeGreaterThanOrEqual(4);
    for(const bridge of bridges){
      const neighbours=c.filter(b=>b.kind==="cover"&&Math.abs(top(b)-3.2)<.05&&touchesXZ(bridge,b,.05));
      expect(neighbours.length,`bridge ${bridge.pos.join(",")} links nothing`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("Forest Warfare giants",()=>{
  test("custom hatched decks are not overdrawn by collision proxies",()=>{
    expect(FOREST_CANOPY_DECKS.length).toBeGreaterThan(300);
    expect(FOREST_CANOPY_DECKS.every(deck=>!forestCoverRenderedByProxy(deck))).toBe(true);
    expect(FOREST_CANOPY_BRIDGES.filter(b=>b.ballisticId?.startsWith("forest:path:")).every(
      bridge=>forestCoverRenderedByProxy(bridge))).toBe(true);
  });
  test("home tree trunks are solid and ladders are climb volumes through deck hatches",()=>{
    expect(FOREST_TREE_TRUNKS.length).toBe(FOREST_BASE_TREES.length+FOREST_CANOPY_TREES.length);
    for(const tree of FOREST_BASE_TREES){
      const trunk=FOREST_TREE_TRUNKS.find(t=>Math.abs(t.pos[0]-tree.x)<.01&&Math.abs(t.pos[2]-tree.z)<.01)!;
      expect(trunk.kind).toBe("cover");
      expect(trunk.size[0]).toBeGreaterThanOrEqual(2.4);
      // The bole now reaches the deck surface: a trunk that stopped 0.48 short
      // left a notched pit in the middle of every hub deck.
      expect(trunk.size[1]*2).toBeCloseTo(tree.top,1);
      const rungs=FOREST_TREE_LADDERS.filter(r=>Math.abs(r.pos[0]-(tree.x+tree.ladderSide*forestLadderOffset(tree)))<.01);
      expect(rungs.length).toBe(29);
      expect(rungs.every(r=>r.ladder===true&&r.kind==="stair")).toBe(true);
      expect(Math.abs(rungs[0].pos[0]-(tree.x+tree.ladderSide*forestLadderOffset(tree)))).toBeLessThan(.01);
      expect(Math.max(...rungs.map(top))).toBeCloseTo(12,2);
      // The climber's capsule at the ladder is clear of the trunk box.
      expect(Math.abs(rungs[0].pos[0]-tree.x)-PLAYER_RADIUS).toBeGreaterThan(trunk.size[0]);
      // Directly above the ladder there is a hole in the deck (the hatch).
      const above=FOREST_TREE_DECKS.filter(d=>Math.abs(d.pos[2]-tree.z)<.9&&
        Math.abs(rungs[0].pos[0]-d.pos[0])<d.size[0]);
      expect(above).toHaveLength(0);
    }
  });

  test("the inward deck parapet leaves the canopy bridge lane open",()=>{
    for(const sign of [-1,1]){
      const inward=FOREST_TREE_PARAPETS.filter(p=>Math.abs(Math.abs(p.pos[0])-(94-10.3))<.01&&Math.sign(p.pos[0])===sign);
      expect(inward.length).toBe(2);
      for(const rail of inward){
        expect(Math.abs(rail.pos[2])-rail.size[2]).toBeGreaterThanOrEqual(2.2);
      }
      const outward=FOREST_TREE_PARAPETS.filter(p=>Math.abs(Math.abs(p.pos[0])-(94+10.3))<.01&&Math.sign(p.pos[0])===sign);
      expect(outward).toHaveLength(1);
    }
  });

  test("every hub carries a deck, cover and a pathway that meets its rim",()=>{
    // Round 22: the canopy is a hub network, not a single flat ring. Each hub
    // stands at its own height and is joined to at least one other hub by a
    // pathway whose decking actually reaches its rim.
    expect(FOREST_CANOPY_TREES.length).toBeGreaterThanOrEqual(10);
    const contestedHubs=FOREST_CANOPY_TREES.filter(t=>Math.abs(t.x)<=35&&Math.abs(t.z)>=25);
    expect(contestedHubs.length).toBeGreaterThanOrEqual(2);
    // New route hubs stay between the home-tree lines instead of clustering at
    // either base; the connecting loop occupies the central combat lanes.
    expect(contestedHubs.every(t=>Math.abs(t.x)<60)).toBe(true);
    const tops=FOREST_CANOPY_TREES.map(t=>t.top);
    expect(new Set(tops).size).toBe(tops.length);          // all different
    expect(Math.max(...tops)-Math.min(...tops)).toBeGreaterThan(3);
    for(const tree of FOREST_CANOPY_TREES){
      const deck=FOREST_CANOPY_COVER.filter(b=>b.kind==="platform"&&Math.hypot(b.pos[0]-tree.x,b.pos[2]-tree.z)<tree.deckRadius);
      expect(deck.length).toBeGreaterThan(10);
      // The deck's walking surface is the hub's own height, not a shared one.
      expect(Math.max(...deck.map(top))).toBeCloseTo(tree.top,6);
      const touchingPathways=FOREST_CANOPY_COVER.filter(b=>b.size[1]===FOREST_PATHWAY_HALF&&
        b.pos[0]+b.size[0]>tree.x-tree.deckRadius-1&&b.pos[0]-b.size[0]<tree.x+tree.deckRadius+1&&
        b.pos[2]+b.size[2]>tree.z-tree.deckRadius-1&&b.pos[2]-b.size[2]<tree.z+tree.deckRadius+1&&
        deck.some(d=>touchesXZ(b,d,.06)));
      expect(touchingPathways.length,`hub ${tree.x},${tree.z} has no pathway`).toBeGreaterThanOrEqual(1);
    }
    // Pathways join the home deck rims with only a tiny 1.5 cm reveal; the
    // visible and collision surfaces should not form a wide gap or overlap.
    for(const slab of FOREST_CANOPY_BRIDGES)
      for(const deck of FOREST_TREE_DECKS){
        const ox=slab.size[0]+deck.size[0]-Math.abs(slab.pos[0]-deck.pos[0]);
        const oz=slab.size[2]+deck.size[2]-Math.abs(slab.pos[2]-deck.pos[2]);
        if(ox>0&&oz>0)
          expect(Math.min(ox,oz),`pathway ${slab.pos.join(",")} overlaps home deck`).toBeLessThanOrEqual(.2);
      }
  });

  test("the pathway network is solid, indestructible and walkable end to end",()=>{
    // Every span is masonry-class decking: it stops rounds and carries no hp
    // pool, so no squad can cut the canopy out from under another.
    for(const slab of FOREST_CANOPY_BRIDGES){
      expect(slab.material).toBe("concrete");
      expect(["glass","thin_wood","light_cover"]).not.toContain(slab.material);
      expect(slab.ballisticId?.startsWith("forest:path:")).toBe(true);
    }
    // Neighbouring slices meet in XZ and rise by less than one walk-up step, so
    // the network can be walked from ground to ground without a jump.
    for(const a of FOREST_CANOPY_BRIDGES) for(const b of FOREST_CANOPY_BRIDGES){
      if(a===b||!touchesXZ(a,b,.02))continue;
      expect(Math.abs(top(a)-top(b))).toBeLessThanOrEqual(FOREST_PATHWAY_STEP+1e-6);
    }
    // ...and the whole thing is one connected graph, decks included.
    const platforms=FOREST_CANOPY_COVER,seen=new Set<number>([0]),queue=[0];
    while(queue.length){
      const current=queue.shift()!;
      for(let i=0;i<platforms.length;i++){
        if(seen.has(i)||!touchesXZ(platforms[current],platforms[i],.02))continue;
        seen.add(i);queue.push(i);
      }
    }
    expect(seen.size).toBe(platforms.length);
  });
});

describe("Emberhold masonry dressing",()=>{
  const cover=MAPS.emberhold.cover;
  test("moss, cracks and rubble dress tall stone walls only",()=>{
    const walls=castleWalls(cover);
    expect(walls.length).toBeGreaterThanOrEqual(10);
    expect(walls.every(w=>w.topY-w.baseY>=CASTLE_WALL_MIN_HEIGHT)).toBe(true);
    const details=castleWallDressing(cover);
    expect(details.length).toBeGreaterThan(80);
    // Round 22: no painted-on openings. The arrow loops were near-black boxes
    // 2 cm proud of the wall, which read as black rectangles; the grammar now
    // draws no opening at all, so nothing on a wall is a fake hole.
    expect(details.some(d=>(d.kind as string)==="arrow_slit"||(d.kind as string)==="slit_sill")).toBe(false);
    const moss=details.filter(d=>d.kind==="moss");
    expect(moss.length).toBeLessThan(walls.length*6);   // rarer than the old blotching
    expect(moss.length).toBeGreaterThan(0);
    for(const rubble of details.filter(d=>d.kind==="rubble")){
      const wall=walls.find(w=>rubble.x>=w.box.pos[0]-w.box.size[0]-.5&&rubble.x<=w.box.pos[0]+w.box.size[0]+.5&&
        rubble.z>=w.box.pos[2]-w.box.size[2]-.5&&rubble.z<=w.box.pos[2]+w.box.size[2]+.5)!;
      const dx=Math.max(0,Math.abs(rubble.x-wall.box.pos[0])-wall.box.size[0]);
      const dz=Math.max(0,Math.abs(rubble.z-wall.box.pos[2])-wall.box.size[2]);
      const proud=Math.max(dx-rubble.w/2,dz-rubble.d/2);
      expect(proud).toBeLessThanOrEqual(CASTLE_RUBBLE_MAX_PROUD);
      // Low enough to step over where it lies: Emberhold's castle stands on the
      // raised courtyard, so the foot of a wall is at its own base, not at y=0.
      expect(rubble.y+rubble.h/2).toBeLessThan(wall.baseY+.75);
    }
    // Deterministic: identical input yields identical dressing.
    expect(castleWallDressing(cover)).toEqual(details);
    // Timber and light props are never dressed. Masonry is dressed whether or
    // not it carries a ballistic id: the castle walls are authored segments, and
    // skipping ids was what left Emberhold's battlements bare.
    for(const box of cover)if(box.material&&!CASTLE_MASONRY_MATERIALS.has(box.material))
      expect(walls.some(w=>w.box===box)).toBe(false);
    expect(walls.some(w=>!!w.box.ballisticId)).toBe(true);
  });
});

describe("Detailed prop models never z-fight their physics proxies",()=>{
  test("hidden proxy keys cover every biome's detailed props",()=>{
    const shipyard=hiddenCityColliderKeys(MAPS.shipyard.props??[]);
    for(const p of MAPS.shipyard.props??[])if(p.kind==="container")
      for(const box of propColliders([p],[]))expect(shipyard.has(cityCoverKey(box))).toBe(true);
    // Authored city interiors (Afterlight's diner/library/office/workshop) are
    // drawn by the prop model; their furniture proxies must stay hidden.
    const afterlight=hiddenCityColliderKeys(MAPS.terminal.props??[]);
    const buildings=(MAPS.terminal.props??[]).filter(p=>p.kind==="building");
    expect(buildings.length).toBeGreaterThanOrEqual(3);
    expect(afterlight.size).toBeGreaterThan(20);
    // Jungle trunks and rocks: proxies hidden everywhere.
    const compound=hiddenDetailedPropColliderKeys(MAPS.compound.props??[]);
    expect(compound.size).toBeGreaterThan(10);
  });
  test("surface relief strengths favour masonry over asphalt",()=>{
    for(const pattern of ["brick","stone","pavers","planks","grate","metal","rust","concrete","moss","grass","asphalt","snow"] as const)
      expect(surfaceBumpScale(pattern)).toBeGreaterThan(0);
    expect(surfaceBumpScale("brick")).toBeGreaterThan(surfaceBumpScale("asphalt"));
    expect(surfaceBumpScale("stone")).toBeGreaterThan(surfaceBumpScale("snow"));
  });
});
