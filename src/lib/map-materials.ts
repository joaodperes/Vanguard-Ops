/**
 * Small, original, retro-FPS surface generator.
 *
 * Inspired by the strong material hierarchy and tiling rhythm of classic FPS
 * environments, not copied from LibreQuake or any external art pack.
 * All textures are built once per map load and tiled in world units: one
 * cobblestone cannot suddenly stretch across an eighty-metre courtyard.
 *
 * Deliberately uses opaque CanvasTexture / MeshStandardMaterial rather than
 * external URLs, alpha-blended decals, live CDNs or hundreds of unique maps.
 * Server map collision never imports Three.js or this module.
 */
import * as THREE from "three";
import {mapTexture} from "./map-textures";
import type { MapDef } from "./game-protocol";
import type { SurfacePattern, SurfaceRecipe, SurfaceSlot } from "./map-visuals";

const SLOTS: SurfaceSlot[]=["floor","wall","cover","stair","platform"];
const DEFAULTS: Record<SurfaceSlot,SurfaceRecipe>={
  floor:{pattern:"concrete",tileSize:7,roughness:.94},
  wall:{pattern:"brick",tileSize:6,roughness:.87},
  cover:{pattern:"stone",tileSize:4,roughness:.89},
  stair:{pattern:"grate",tileSize:3,roughness:.78},
  platform:{pattern:"metal",tileSize:5,roughness:.81},
};
export type MapSurfaceMaterials = {
  [K in SurfaceSlot]: THREE.MeshStandardMaterial
};
const colorString=(c:THREE.Color)=>"#"+c.getHexString();
function tone(color:number,dl:number):string {
  const c=new THREE.Color(color);
  c.offsetHSL(0,0,dl);
  return colorString(c);
}
function hash(s:string):number {
  let h=2166136261;
  for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
  return h>>>0;
}
function rand(seed:number):()=>number{
  let value=seed || 7;
  return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
}
function patternCanvas(pattern:SurfacePattern,color:number):HTMLCanvasElement {
  const c=document.createElement("canvas");c.width=128;c.height=128;
  const g=c.getContext("2d");
  if(!g)return c;
  const r=rand(hash(pattern+":"+color.toString(16)));
  const base=tone(color,.025),light=tone(color,.13),dark=tone(color,-.115);
  g.fillStyle=base;g.fillRect(0,0,128,128);
  const rule=(x1:number,y1:number,x2:number,y2:number,alpha=.5,width=2)=>{
    g.globalAlpha=alpha;g.strokeStyle=dark;g.lineWidth=width;g.beginPath();
    g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.globalAlpha=1;
  };
  const rect=(x:number,y:number,w:number,h:number,fill:string,alpha=1)=>{
    g.globalAlpha=alpha;g.fillStyle=fill;g.fillRect(x,y,w,h);g.globalAlpha=1;
  };
  if(pattern==="brick" || pattern==="pavers" || pattern==="moss"){
    const h=pattern==="brick"?24:32,w=pattern==="brick"?48:32;
    for(let row=0;row<Math.ceil(128/h)+1;row++){
      const offset=(row%2)*w/2;
      for(let x=-w;x<=128+w;x+=w){
        const px=x+offset,py=row*h;
        rect(px+2,py+2,w-4,h-4,r()>.45?light:base,pattern==="moss"?.20:.18);
        rule(px,py,px+w,py,.65,2);
        rule(px,py,px,py+h,.65,2);
      }
    }
    if(pattern==="moss"){
      for(let i=0;i<75;i++){
        const x=r()*128,y=r()*128,sz=1+r()*10;
        rect(x,y,sz,sz*.68,i%4===0?"#799b4a":"#547944",.30+r()*.25);
      }
    }
  }else if(pattern==="concrete"){
    for(let i=0;i<=128;i+=64){rule(i,0,i,128,.42,3);rule(0,i,128,i,.42,3);}
    for(let n=0;n<4;n++){
      let x=r()*128,y=r()*128;
      for(let k=0;k<5;k++){
        const nx=x+(r()-.5)*13,ny=y+(r()-.5)*11;
        rule(x,y,nx,ny,.23,1);x=nx;y=ny;
      }
    }
  }else if(pattern==="planks"){
    for(let i=0;i<=128;i+=22){
      rect(0,i+2,128,18,i%44===0?light:base,.24);
      rule(0,i,128,i,.72,2);
      for(let x=0;x<128;x+=64){
        const seam=(i%44===0?x:x+32);
        rule(seam,i,seam,i+21,.4,1);
        rect(seam+2,i+5,2,2,dark,.6);
        rect(seam+2,i+17,2,2,dark,.6);
      }
    }
  }else if(pattern==="metal" || pattern==="rust" || pattern==="grate"){
    if(pattern==="grate"){
      rect(0,0,128,128,dark,.45);
      for(let i=-128;i<256;i+=16){
        rule(i,0,i+128,128,.65,3);
        rule(i+128,0,i,128,.40,3);
      }
      for(let i=0;i<=128;i+=64){
        rect(i-3,0,6,128,light,.23);
      }
    }else {
      for(let i=0;i<=128;i+=32){
        rule(i,0,i,128,.65,3);
        rule(i+3,0,i+3,128,.32,1);
      }
      for(let i=12;i<128;i+=64)for(let j=12;j<128;j+=64){
        rect(i,j,4,4,dark,.8);
        rect(i+1,j+1,2,2,light,.64);
      }
      if(pattern==="rust"){
        for(let n=0;n<40;n++)
          rect(r()*128,r()*128,3+r()*12,2+r()*7,r()>.6?"#ba6435":"#794b34",.28);
      }
    }
  }else if(pattern==="stone"){
    for(let y=0;y<128;y+=32){
      const offset=(y/32)%2*17;
      for(let x=-48;x<130;x+=44){
        const xx=x+offset,yy=y;
        rect(xx+3,yy+3,38,26,r()>.5?light:dark,.15);
        rule(xx,yy,xx+44,yy,.54,2.5);
        rule(xx,yy,xx,yy+32,.54,2.5);
      }
    }
  }else if(pattern==="snow"){
    for(let i=0;i<42;i++){
      const x=r()*128,y=r()*128;
      rect(x,y,10+r()*16,2+r()*5,light,.23);
    }
    for(let i=0;i<12;i++){
      const x=r()*128,y=r()*128;
      rule(x,y,x+12+r()*14,y-2-r()*4,.18,2);
    }
  }else if(pattern==="asphalt"){
    for(let i=0;i<24;i++){
      const x=r()*128,y=r()*128;
      rule(x,y,x+2+r()*12,y+r()*5,.25,1);
    }
  }else if(pattern==="grass"){
    for(let i=0;i<180;i++){
      const x=r()*128,y=r()*128;
      rule(x,y,x+(r()-.5)*5,y-2-r()*6,.24,1);
    }
  }else if(pattern==="ice_panel"){
    // Frosted depot bulkheads: deep gasket seams, beveled enamel panels and
    // occasional hairline ice cracks, kept legible at the 4m authored scale.
    for(let y=-2;y<130;y+=42)for(let x=-2;x<130;x+=64){
      rect(x+3,y+3,58,36,r()>.5?light:base,.20);
      rule(x,y,x+64,y,.8,3);rule(x,y,x,y+42,.78,3);
      rule(x+3,y+3,x+61,y+3,.42,1);rule(x+3,y+3,x+3,y+39,.38,1);
      for(const [sx,sy] of [[8,8],[56,8],[8,34],[56,34]]){
        rect(x+sx,y+sy,2,2,light,.75);rect(x+sx+1,y+sy+1,1,1,dark,.7);
      }
      if(r()>.58){
        const cx=x+12+r()*38,cy=y+10+r()*18;
        rule(cx,cy,cx+5,cy+7,.42,1);rule(cx+5,cy+7,cx+2,cy+13,.34,1);
      }
    }
    for(let i=0;i<45;i++){
      const x=r()*128,y=r()*128;rect(x,y,1+r()*4,1+r()*3,light,.08+r()*.14);
    }
  }else if(pattern==="hydro_concrete"){
    // Dam-face aggregate blocks, tide marks and mineral/rust streaks.
    for(let row=0;row<5;row++){
      const y=row*28,offset=row%2?28:0;
      for(let x=-56+offset;x<160;x+=56){
        rect(x+2,y+2,52,24,r()>.5?light:base,.18);
        rule(x,y,x+56,y,.62,2.5);rule(x,y,x,y+28,.58,2);
        rule(x+3,y+25,x+51,y+25,.24,1);
      }
    }
    for(let i=0;i<9;i++){
      const x=r()*128,y=r()*128,len=8+r()*30;
      rule(x,y,x+(r()-.5)*3,y+len,.16,1+r()*2);
    }
    for(let i=0;i<24;i++){
      const x=r()*128,y=78+r()*50;rect(x,y,4+r()*18,1+r()*3,light,.06+r()*.10);
    }
  }else if(pattern==="orbital_panel"){
    // Modular spacecraft bulkhead: inset plates, vent slots, fasteners and
    // sparse cyan/gold service markings rather than a featureless concrete tile.
    for(let y=-2;y<132;y+=40)for(let x=-2;x<132;x+=48){
      rect(x+3,y+3,42,34,r()>.52?light:base,.18);
      rule(x,y,x+48,y,.72,2.5);rule(x,y,x,y+40,.72,2.5);
      rule(x+4,y+4,x+44,y+4,.4,1);rule(x+4,y+4,x+4,y+36,.38,1);
      rect(x+11,y+10,20,2,dark,.55);rect(x+11,y+14,16,2,dark,.44);
      rect(x+34,y+10,5,12,light,.22);
      for(const [sx,sy] of [[7,7],[39,7],[7,31],[39,31]])rect(x+sx,y+sy,2,2,light,.72);
      if(r()>.48)rect(x+11,y+27,8+r()*8,2,r()>.5?"#38d9ee":"#e0ac54",.7);
    }
  }
  // Granular wear and small chipped edges echo low-resolution retro material
  // work without importing third-party image pixels.
  for(let i=0;i<330;i++){
    const x=Math.floor(r()*128),y=Math.floor(r()*128);
    rect(x,y,1+r()*2,1+r()*2,r()>.53?light:dark,.08+r()*.18);
  }
  return c;
}
/** Relief strength per motif: mortar joints and planks read as deep, snow and
 * asphalt barely at all. Scaled for 128px tiles at the authored world sizes. */
export function surfaceBumpScale(pattern:SurfacePattern):number {
  switch(pattern){
    case "brick":case "stone":case "pavers":return .5;
    case "planks":return .38;
    case "grate":case "metal":case "rust":return .3;
    case "concrete":return .2;
    case "moss":return .28;
    case "ice_panel":return .34;
    case "hydro_concrete":return .38;
    case "orbital_panel":return .32;
    case "grass":return .22;
    case "asphalt":return .14;
    case "snow":return .12;
  }
}
/** Luminance of the colour tile becomes height: mortar, seams and chips sink,
 * raised faces catch the light. Gives the retro tiles relief under the
 * directional sun without a second hand-painted map per surface. */
function bumpCanvasFrom(source:HTMLCanvasElement):HTMLCanvasElement|null {
  const g=source.getContext("2d");
  if(!g)return null;
  let data:ImageData;
  try{data=g.getImageData(0,0,source.width,source.height);}catch{return null;}
  const out=document.createElement("canvas");out.width=source.width;out.height=source.height;
  const og=out.getContext("2d");
  if(!og)return null;
  const img=og.createImageData(source.width,source.height);
  for(let i=0;i<data.data.length;i+=4){
    const l=data.data[i]*.299+data.data[i+1]*.587+data.data[i+2]*.114;
    img.data[i]=img.data[i+1]=img.data[i+2]=l;img.data[i+3]=255;
  }
  og.putImageData(img,0,0);
  return out;
}
function attachBump(material:THREE.MeshStandardMaterial,canvas:HTMLCanvasElement,pattern:SurfaceRecipe["pattern"]){
  const bump=bumpCanvasFrom(canvas);
  if(!bump)return;
  const map=new THREE.CanvasTexture(bump);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.NearestFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  material.bumpMap=map;material.bumpScale=surfaceBumpScale(pattern);
}
export function createPatternedMaterial(color:number,recipe:SurfaceRecipe):THREE.MeshStandardMaterial {
  const canvas=patternCanvas(recipe.pattern,color);
  const tex=new THREE.CanvasTexture(canvas);
  const asset=mapTexture(recipe.textureId);
  if(asset){
    let disposed=false;tex.addEventListener("dispose",()=>{disposed=true;});
    const image=new Image();
    image.onload=()=>{if(disposed)return;const g=canvas.getContext("2d");if(!g)return;
      g.imageSmoothingEnabled=false;g.clearRect(0,0,128,128);g.drawImage(image,0,0,128,128);tex.needsUpdate=true;};
    // Keep the procedural surface if a local resource cannot be loaded.
    image.src=asset.path;
  }
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.magFilter=THREE.NearestFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.anisotropy=8;
  const material=new THREE.MeshStandardMaterial({
    map:tex,color:0xffffff,roughness:recipe.roughness,
    metalness:["metal","rust","grate","orbital_panel","ice_panel"].includes(recipe.pattern)?.20:0,
  });
  attachBump(material,canvas,recipe.pattern);
  return material;
}
export function createMapSurfaceMaterials(map:MapDef):MapSurfaceMaterials{
  const colors:Record<SurfaceSlot,number>={
    floor:map.theme.floor,wall:map.theme.wall,cover:map.theme.cover,
    stair:map.theme.stair,platform:map.theme.platform,
  };
  return Object.fromEntries(SLOTS.map(slot=>{
    const recipe=map.surfaces?.[slot]??DEFAULTS[slot];
    return [slot,createPatternedMaterial(colors[slot],recipe)];
  })) as MapSurfaceMaterials;
}
/** World-space UVs keep the surface scale consistent across differently sized
 * map-region tiles (e.g., a 5m hall next to a 100m plaza). */
export function mapFloorUV(geometry:THREE.PlaneGeometry,centerX:number,centerZ:number,tileSize:number){
  const uv=geometry.getAttribute("uv"),pos=geometry.getAttribute("position");
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(centerX+pos.getX(i))/tileSize,(centerZ-pos.getY(i))/tileSize);
  }
  uv.needsUpdate=true;
}
/** Axis-aligned combat boxes share texture scale on roof/side faces. This is
 * visual UV work only; actual CoverBox collision remains unchanged. */
export function mapBoxUV(geometry:THREE.BoxGeometry,centerX:number,centerZ:number,tileSize:number){
  const uv=geometry.getAttribute("uv"),pos=geometry.getAttribute("position"),normal=geometry.getAttribute("normal");
  for(let i=0;i<uv.count;i++){
    const x=centerX+pos.getX(i),z=centerZ+pos.getZ(i),y=pos.getY(i);
    if(Math.abs(normal.getY(i))>.5)uv.setXY(i,x/tileSize,z/tileSize);
    else if(Math.abs(normal.getX(i))>.5)uv.setXY(i,z/tileSize,y/tileSize);
    else uv.setXY(i,x/tileSize,y/tileSize);
  }
  uv.needsUpdate=true;
}

/** Blotchy, semi-transparent lichen/moss decal for castle masonry and rocks.
 * Alpha-tested (not blended) so patches never sort against the wall behind
 * them; the polygon offset keeps the decal winning the depth test without a
 * visible gap. Browser-only like the rest of this module. */
export function createMossDecalMaterial(color=0x5f7d3a):THREE.MeshStandardMaterial {
  const c=document.createElement("canvas");c.width=64;c.height=64;
  const g=c.getContext("2d");
  if(g){
    const r=rand(hash("moss-decal:"+color.toString(16)));
    g.clearRect(0,0,64,64);
    const base=tone(color,-.04),light=tone(color,.14),dark=tone(color,-.16);
    for(let i=0;i<46;i++){
      const x=8+r()*48,y=8+r()*48,rx=3+r()*9,ry=2.5+r()*7;
      g.globalAlpha=.55+r()*.45;g.fillStyle=[base,light,dark][Math.floor(r()*3)];
      g.beginPath();g.ellipse(x,y,rx,ry,r()*Math.PI,0,Math.PI*2);g.fill();
    }
    for(let i=0;i<70;i++){
      g.globalAlpha=.5+r()*.5;g.fillStyle=r()>.5?light:dark;
      g.fillRect(6+r()*52,6+r()*52,1+r()*2,1+r()*2);
    }
    g.globalAlpha=1;
  }
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.NearestFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;
  // Opaque alpha-cutout (not transparent) so the decals merge into the static
  // wall batches; polygonOffset keeps them in front of the masonry they dress.
  return new THREE.MeshStandardMaterial({
    map:tex,alphaTest:.42,roughness:1,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  });
}
