import {describe,expect,test} from "bun:test";
import * as THREE from "three";
// Loaded first: the map documents and their visual themes are a cycle, and the
// entry point decides which half of it initialises first.
import {MAPS,type CoverBox} from "../src/lib/game-protocol";
import {
  BALLISTIC_MATERIAL_LOOKS,HARD_MATERIAL_TREATMENT,ballisticMaterialLegend,
  hasBallisticLook,occludesShots,
} from "../src/lib/ballistic-material-visuals";
import {
  BALLISTIC_MATERIALS,MATERIAL_PENETRATION_RULES,traceCoverPenetration,
} from "../src/lib/cover-penetration";
import {coverMaxIntegrity} from "../src/lib/material-cover-damage";
import {propColliders,type MapProp} from "../src/lib/map-visuals";
import {hiddenDetailedPropColliderKeys,cityCoverKey} from "../src/lib/city-render-colliders";
import {
  FOREST_BASE_TREES,FOREST_CANOPY_BRIDGES,FOREST_CANOPY_OBSTACLES,FOREST_CANOPY_TREE_COVER,
  FOREST_TREE_PARAPETS,FOREST_TREE_TRUNKS,forestCoverRenderedByProxy,
} from "../src/lib/forest-warfare";
import {batchStaticMapMeshes,batchStaticPropMeshes} from "../src/lib/static-prop-batching";
import {castleWallDressing} from "../src/lib/castle-wall-dressing";

const softMaterials=Object.keys(MATERIAL_PENETRATION_RULES).sort();

describe("Ballistic material vocabulary",()=>{
  test("every ballistic material has exactly one look and a behaviour legend",()=>{
    expect(Object.keys(BALLISTIC_MATERIAL_LOOKS).sort()).toEqual([...BALLISTIC_MATERIALS].sort());
    for(const material of BALLISTIC_MATERIALS){
      const look=BALLISTIC_MATERIAL_LOOKS[material];
      expect(look.legend.length).toBeGreaterThan(12);
      expect(look.source==="own").toBe(hasBallisticLook(material));
      if(look.source==="own"){
        expect(look.tileSize).toBeGreaterThan(0);
        expect(look.opacity).toBeGreaterThan(0);expect(look.opacity).toBeLessThanOrEqual(1);
        expect(look.pattern===null).toBe(material==="glass"); // only glass is untextured
        expect(look.pattern===null).toBe(look.opacity<1);       // and only glass is transparent
      }
    }
    expect(ballisticMaterialLegend().map(l=>l.material).sort()).toEqual([...BALLISTIC_MATERIALS].sort());
  });

  test("the four looks with their own material are exactly the penetrable ones",()=>{
    const own=BALLISTIC_MATERIALS.filter(hasBallisticLook).sort();
    expect(own).toEqual(softMaterials);
    const breakable=BALLISTIC_MATERIALS.filter(m=>coverMaxIntegrity(m)!==null).sort();
    for(const material of breakable)expect(softMaterials).toContain(material);
    // And they are distinguishable at a glance: no two share pattern AND colour.
    const signatures=own.map(m=>{const l=BALLISTIC_MATERIAL_LOOKS[m];return `${l.pattern}:${l.color}:${l.opacity<1}`;});
    expect(new Set(signatures).size).toBe(own.length);
  });

  test("hard materials keep the map's surface; reinforced is visibly the heavier variant",()=>{
    for(const material of ["concrete","reinforced"] as const){
      expect(BALLISTIC_MATERIAL_LOOKS[material].source).toBe("map");
      expect(HARD_MATERIAL_TREATMENT[material]).toBeDefined();
    }
    expect(HARD_MATERIAL_TREATMENT.concrete.tint).toBe(1);
    expect(HARD_MATERIAL_TREATMENT.reinforced.tint).toBeLessThan(.8);
    expect(HARD_MATERIAL_TREATMENT.reinforced.tint).toBeGreaterThan(.5);
    // Both stop ordinary rounds; only concrete yields to the Phasebreaker.
    // The ray crosses the wall's 1m thickness (x), not its 6m length.
    const wall:CoverBox={kind:"cover",pos:[0,1,0],size:[.5,1,3],material:"reinforced"};
    expect(traceCoverPenetration([wall],[-5,1,0],[1,0,0],10,6,true).blockedAt).toBe(4.5);
    const concrete:CoverBox={...wall,material:"concrete"};
    expect(traceCoverPenetration([concrete],[-5,1,0],[1,0,0],10,0,false).blockedAt).toBe(4.5);
    expect(traceCoverPenetration([concrete],[-5,1,0],[1,0,0],10,6,true).blockedAt).toBe(Infinity);
  });

  test("ladder rungs never stop a shot, exactly like movement and line of sight",()=>{
    const rung:CoverBox={kind:"stair",ladder:true,pos:[0,1,0],size:[.5,.07,.16]};
    const tread:CoverBox={kind:"stair",pos:[0,.1,0],size:[.5,.1,.3]};
    expect(occludesShots(rung)).toBe(false);
    expect(occludesShots(tread)).toBe(true);
    const shots=[rung,tread].filter(occludesShots);
    expect(traceCoverPenetration(shots,[0,1,-3],[0,0,1],6,0).crossings).toHaveLength(0);
    expect(traceCoverPenetration(shots,[0,1,-3],[0,0,1],6,0).blockedAt).toBe(Infinity);
  });
});

describe("Props follow the vocabulary",()=>{
  const collider=(p:MapProp)=>propColliders([p],[]);
  test("plated steel is reinforced; natural mass and masonry are concrete; timber and pallets are soft",()=>{
    const at=(kind:MapProp["kind"],extra:Partial<MapProp>={})=>collider({kind,x:0,z:0,...extra} as MapProp);
    const materialOf=(boxes:CoverBox[])=>[...new Set(boxes.map(b=>b.material))];
    expect(materialOf(at("container",{w:10,d:4.4,h:3.2,color:"#437c8f"}))).toEqual(["reinforced"]);
    expect(materialOf(at("boat",{w:11,d:5,h:2.4}))).toEqual(["reinforced"]);
    expect(materialOf(at("terminal",{w:2,d:1.3,h:2.2}))).toEqual(["reinforced"]);
    expect(materialOf(at("tree",{h:8}))).toEqual(["concrete"]);
    expect(materialOf(at("rock",{w:4,d:3,h:2}))).toEqual(["concrete"]);
    expect(materialOf(at("dock",{w:23,d:6,h:1.1}))).toEqual(["concrete"]);
    expect(materialOf(at("sarcophagus",{w:2.2,d:3.1,h:1.4}))).toEqual(["concrete"]);
    expect(materialOf(at("shop",{w:12,d:10,h:7}))).toEqual(["concrete"]);
    expect(materialOf(at("bench"))).toEqual(["thin_wood"]);
    expect(materialOf(at("cargo_pallet",{w:7,d:6,h:1.2}))).toEqual(["light_cover"]);
  });

  test("every detailed static prop hides its physics proxy (no z-fighting) on every biome",()=>{
    const props:MapProp[]=[
      {kind:"container",x:0,z:0,w:10,d:4.4,h:3.2,color:"#437c8f"},
      {kind:"ladder",x:13.82,z:59,y:0,w:1.1,d:.16,h:13.075,turns:1},
      {kind:"crane",x:13,z:59,w:29,h:5},
      {kind:"dock",x:31,z:-43,w:23,d:6,h:1.1},
    ] as MapProp[];
    const hidden=hiddenDetailedPropColliderKeys(props);
    for(const p of props)for(const box of propColliders([p],[]))
      expect(hidden.has(cityCoverKey(box)),`${p.kind} proxy ${box.pos.join(",")}`).toBe(true);
  });

  test("no cover box in any shipped map is penetrable but indestructible",()=>{
    for(const [id,map] of Object.entries(MAPS))
      for(const box of map.cover){
        if(box.kind!=="cover"||!box.material||!hasBallisticLook(box.material))continue;
        if(box.material==="sheet_metal")continue; // holds: penetrable, never breaks (by design)
        expect(box.ballisticId,`${id} ${box.material} at ${box.pos.join(",")}`).toBeDefined();
      }
  });
});

/** The three materials the integrity table gives an hp pool. */
const BREAKABLE_MATERIALS = ["glass", "thin_wood", "light_cover"] as const;

describe("Forest Warfare materials",()=>{
  test("the canopy pathway is a solid, indestructible deck; trunks and boulders are natural solids",()=>{
    // Round 22: the plank spans used to be thin_wood, i.e. shoot-through AND
    // destructible, so one squad could cut the canopy network down and strand
    // the other. The pathway network is now masonry-class: it stops rounds and
    // cannot be destroyed, and it is still drawn by the shared cover renderer.
    for(const slab of FOREST_CANOPY_BRIDGES){
      expect(slab.kind).toBe("cover");
      expect(slab.material).toBe("concrete");
      expect(slab.ballisticId).toMatch(/^forest:path:/);
      // Indestructible: masonry-class materials carry no integrity pool at all,
      // only glass, boards and crate slats can be broken.
      expect(BREAKABLE_MATERIALS).not.toContain(slab.material);
      expect(forestCoverRenderedByProxy(slab)).toBe(true);
      // Solid: an ordinary round does not cross the decking.
      const [cx,cy,cz]=slab.pos,[hx,,hz]=slab.size;
      const alongX=hx<hz;
      const origin:CoverBox["pos"]=alongX?[cx-hx-3,cy,cz]:[cx,cy,cz-hz-3];
      const dir:CoverBox["pos"]=alongX?[1,0,0]:[0,0,1];
      expect(traceCoverPenetration([slab],origin,dir,40,1).blockedAt).not.toBe(Infinity);
    }
    expect(new Set(FOREST_CANOPY_BRIDGES.map(b=>b.ballisticId)).size).toBe(FOREST_CANOPY_BRIDGES.length);
    for(const trunk of FOREST_TREE_TRUNKS)expect(trunk.material).toBe("concrete");
    for(const box of [...FOREST_CANOPY_TREE_COVER,...FOREST_CANOPY_OBSTACLES])
      expect(box.material).toBe(box.ballisticId?"thin_wood":"concrete");
    // Rails have dedicated meshes (and must not ALSO be drawn by the proxy loop);
    // nothing in a forest is plated.
    for(const rail of FOREST_TREE_PARAPETS){expect(forestCoverRenderedByProxy(rail)).toBe(false);expect(rail.material).toBe("thin_wood");}
    expect(FOREST_BASE_TREES.length).toBeGreaterThanOrEqual(2);
  });

  test("the proxy render gate draws exactly stairs, decks and bridges above the canopy floor",()=>{
    // Tree decks (pos y = CTF_TREE_TOP-.24 = 11.76) are extruded discs drawn by
    // buildForestWarfare and never proxy-rendered; only elevated platforms above
    // the canopy floor, stairs and bridges go through the shared cover loop.
    const deck={kind:"platform",pos:[0,11.76,0],size:[1,.24,1]} as CoverBox;
    expect(forestCoverRenderedByProxy(deck)).toBe(false);
    expect(forestCoverRenderedByProxy({...deck,pos:[0,12.5,0]})).toBe(true);
    expect(forestCoverRenderedByProxy({...deck,pos:[0,.5,0]})).toBe(false);
    expect(forestCoverRenderedByProxy({kind:"stair",pos:[0,.2,0],size:[1,.08,1]} as CoverBox)).toBe(true);
    expect(forestCoverRenderedByProxy({kind:"stair",ladder:true,pos:[0,.2,0],size:[1,.07,.16]} as CoverBox)).toBe(false);
    expect(forestCoverRenderedByProxy({kind:"cover",pos:[0,12,0],size:[1,.5,1],material:"thin_wood",ballisticId:"forest:parapet:1:1:0"} as CoverBox)).toBe(false);
  });
});

describe("Static batching keeps the new detail affordable",()=>{
  test("castle dressing shapes merge into a handful of draws per material",()=>{
    // Same shapes the engine builds for Emberhold: boxes and one shared dodecahedron.
    const details=castleWallDressing(MAPS.emberhold.cover);
    // Fewer pieces than the pre-Round-22 grammar (1,270), which counted 216
    // painted-on arrow loops and 432 sills; the batch still has to stay small.
    expect(details.length).toBeGreaterThan(400);
    const scene=new THREE.Scene();
    const crack=new THREE.MeshStandardMaterial(),rubble=new THREE.MeshStandardMaterial(),
      moss=new THREE.MeshStandardMaterial({alphaTest:.42,polygonOffset:true});
    const dodeca=new THREE.DodecahedronGeometry(1,0),plane=new THREE.PlaneGeometry(1,1);
    for(const d of details){
      const geo=d.kind==="rubble"?dodeca:d.kind==="moss"?plane:new THREE.BoxGeometry(d.w,d.h,d.d);
      const mesh=new THREE.Mesh(geo,d.kind==="crack"||d.kind==="chip"?crack:d.kind==="rubble"?rubble:moss);
      mesh.position.set(d.x,d.y,d.z);scene.add(mesh);
    }
    const before=scene.children.length;
    const meshes=scene.children.filter((c):c is THREE.Mesh=>c instanceof THREE.Mesh);
    batchStaticMapMeshes(scene,meshes);
    let draws=0;scene.traverse(o=>{if(o instanceof THREE.Mesh)draws++;});
    expect(draws).toBeLessThan(120);
    expect(draws).toBeLessThan(before/10);
  });

  test("a container's parts collapse to one mesh per material inside its tilted body",()=>{
    const body=new THREE.Group();
    const paint=new THREE.MeshStandardMaterial(),steel=new THREE.MeshStandardMaterial(),rust=new THREE.MeshStandardMaterial();
    const cube=(m:THREE.Material,w:number,h:number,d:number)=>body.add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m));
    cube(paint,9.88,3.08,4.28);
    for(let i=0;i<30;i++)cube(steel,.26,3.2,.26);
    for(let i=0;i<5;i++)cube(rust,.9,.26,.1);
    expect(body.children.length).toBe(36);
    batchStaticPropMeshes(body);
    expect(body.children.length).toBe(3);
    expect(body.children.every(c=>(c as THREE.Mesh).geometry instanceof THREE.BufferGeometry)).toBe(true);
  });
});
