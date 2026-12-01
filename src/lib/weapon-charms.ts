import * as THREE from "three";
import { cosmeticById } from "./cosmetics";
import { WEAPON_VISUALS, firstPersonSupportGrip } from "./weapon-models";

/**
 * Receiver-mounted, but clear of the actual left-hand grip for each weapon.
 * Viewmodel proportions changed without moving old charm pins, so pendants
 * ended up inside the support glove on some short/long platforms.
 *
 * Choose the rear or front receiver-side anchor furthest from that weapon's
 * support hand, then move outward only if its hanging pendant needs clearance.
 * World-model pins remain unchanged (bots don't share the first-person pose).
 */
export function weaponCharmMountPoint(weaponId:string,view:"firstPerson"|"thirdPerson"):[number,number,number]{
  const p=WEAPON_VISUALS[weaponId];
  const width=p?.receiver[0]??.13;
  // Sit the mounting ring ON the receiver's side wall. Small platforms (P-9,
  // Ghost-18, Mamba) are only .08-.09 wide, so the previous .09 minimum edge
  // pushed the ring 2-3cm into empty air — the visible "floating charm".
  const edge=width/2+.008;
  if(view==="thirdPerson"){
    const length=p?.receiver[2]??.35;
    return [edge,.02,-.12-length*.18];
  }
  const length=p?.receiver[2]??.35;
  const hand=firstPersonSupportGrip(weaponId);
  const rear=-.12+length*.35;
  const front=-.12-length*.42;
  const z=Math.abs(front-hand[2])>Math.abs(rear-hand[2])?front:rear;
  const y=.04;
  // A charm hangs roughly 0.13 units below its mount. Keep a 0.17m buffer from
  // the support hand (pendant + glove + sway) without detaching from the body.
  const dz=z-hand[2],dy=(y-.13)-hand[1];
  const lateral=Math.sqrt(Math.max(0,.17**2-dz**2-dy**2));
  const x=Math.min(-edge,hand[0]-lateral);
  // Never float further than 3cm off the receiver wall.
  const anchored=Math.max(-edge-.03,Math.min(-edge,x));
  return [anchored,y,z];
}

/** Model dimensions relative to the previous release: first person 1.22,
 * third person 1.00. The mount itself does not move with this reduction. */
export const CHARM_SCALE={firstPerson:.82,thirdPerson:.76} as const;

/** Individual procedural pendants, each with its own geometry. Purely visual;
 * never added to collision detection, weapons stats or bullet calculations. */
export function createWeaponCharm(id:string,firstPerson=false):THREE.Group|null{
  const cosmetic=cosmeticById(id,"charm");
  if(!cosmetic||id==="none")return null;

  const root=new THREE.Group();root.name="weapon_charm";
  root.scale.setScalar(firstPerson?CHARM_SCALE.firstPerson:CHARM_SCALE.thirdPerson);
  root.userData.cosmeticId=id;
  const basic=(color:THREE.ColorRepresentation)=>new THREE.MeshBasicMaterial({color});
  const silver=firstPerson?basic(0xb9c8d5):
    new THREE.MeshStandardMaterial({color:0xb9c8d5,metalness:.5,roughness:.38});
  const main=firstPerson?basic(cosmetic.color):
    new THREE.MeshStandardMaterial({color:cosmetic.color,metalness:.4,roughness:.34,
      emissive:new THREE.Color(cosmetic.color),emissiveIntensity:.16});
  const dark=basic(0x161820);
  const bright=basic(0xf5eac9);

  const add=(parent:THREE.Group,geometry:THREE.BufferGeometry,material:THREE.Material,
    x:number,y:number,z:number,name?:string)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    if(name)mesh.name=name;
    parent.add(mesh);
    return mesh;
  };

  add(root,new THREE.TorusGeometry(.028,.008,7,12),silver,0,-.020,0,"attachment_ring");
  add(root,new THREE.CylinderGeometry(.005,.005,.065,6),silver,0,-.064,0,"hanging_link");
  const pendant=new THREE.Group();
  pendant.name="weapon_charm_pendant";
  pendant.position.y=-.105;
  root.add(pendant);

  if(id==="charm_tag"){
    add(pendant,new THREE.BoxGeometry(.072,.098,.018),main,0,-.042,0,"tag");
    add(pendant,new THREE.BoxGeometry(.052,.008,.020),silver,0,-.064,.005,"tag_stripe");
  }else if(id==="charm_skull"){
    add(pendant,new THREE.DodecahedronGeometry(.052,0),main,0,-.042,0,"skull");
    add(pendant,new THREE.BoxGeometry(.058,.027,.038),main,0,-.079,.016,"jaw");
    for(const x of [-.020,.020])
      add(pendant,new THREE.SphereGeometry(.011,8,7),dark,x,-.034,.049,"eye_socket");
    const nose=add(pendant,new THREE.ConeGeometry(.007,.015,3),dark,0,-.055,.052,"nose");
    nose.rotation.z=Math.PI;
    for(const x of [-.020,-.007,.007,.020])
      add(pendant,new THREE.BoxGeometry(.009,.013,.004),silver,x,-.088,.037,"tooth");
  }else if(id==="charm_orb"){
    add(pendant,new THREE.IcosahedronGeometry(.049,1),main,0,-.042,0,"nebula_orb");
    const cage=add(pendant,new THREE.TorusGeometry(.060,.004,5,20),silver,0,-.042,0,"orb_cage");
    cage.rotation.y=.4;
  }else if(id==="charm_reactor"){
    const core=add(pendant,new THREE.CylinderGeometry(.047,.047,.031,6),main,0,-.042,0,"reactor_case");
    core.rotation.x=Math.PI/2;
    add(pendant,new THREE.SphereGeometry(.021,10,8),basic(0x9ff6ff),0,-.042,.029,"reactor_light");
  }else if(id==="charm_casing"){
    add(pendant,new THREE.CylinderGeometry(.022,.028,.091,10),main,0,-.044,0,"brass_casing");
    add(pendant,new THREE.CylinderGeometry(.031,.031,.013,10),silver,0,-.092,0,"casing_rim");
    add(pendant,new THREE.ConeGeometry(.023,.050,10),basic(0xe79b57),0,.023,0,"copper_tip");
    add(pendant,new THREE.CylinderGeometry(.010,.010,.003,8),dark,0,-.100,0,"primer");
  }else if(id==="charm_dice"){
    add(pendant,new THREE.BoxGeometry(.077,.077,.077),main,0,-.046,0,"lucky_die");
    // Six readable pips on the outward face.
    for(const x of [-.023,.023])for(const y of [-.069,-.046,-.023])
      add(pendant,new THREE.SphereGeometry(.0065,7,6),dark,x,y,.040,"pip");
    add(pendant,new THREE.BoxGeometry(.077,.006,.077),silver,0,-.006,0,"die_rim");
  }else if(id==="charm_compass"){
    const body=add(pendant,new THREE.CylinderGeometry(.052,.052,.022,20),main,0,-.046,0,"compass_case");
    body.rotation.x=Math.PI/2;
    add(pendant,new THREE.TorusGeometry(.048,.006,7,24),silver,0,-.046,.017,"compass_bezel");
    const needle=add(pendant,new THREE.ConeGeometry(.013,.047,3),basic(0xf43f5e),0,-.027,.020,"compass_needle");
    needle.rotation.z=Math.PI;
    const south=add(pendant,new THREE.ConeGeometry(.013,.037,3),bright,0,-.065,.020,"compass_south");
    south.rotation.z=0;
    add(pendant,new THREE.SphereGeometry(.007,6,6),dark,0,-.047,.026,"compass_pin");
  }else if(id==="charm_drone"){
    add(pendant,new THREE.BoxGeometry(.062,.035,.038),main,0,-.044,0,"drone_body");
    add(pendant,new THREE.SphereGeometry(.014,8,7),dark,0,-.044,.025,"drone_camera");
    add(pendant,new THREE.BoxGeometry(.146,.012,.012),silver,0,-.038,0,"drone_arm");
    for(const x of [-.068,.068]){
      add(pendant,new THREE.CylinderGeometry(.013,.013,.010,8),silver,x,-.038,0,"rotor_hub");
      add(pendant,new THREE.TorusGeometry(.025,.004,5,16),main,x,-.038,0,"rotor_guard");
      add(pendant,new THREE.BoxGeometry(.045,.005,.008),bright,x,-.038,.006,"rotor_blades");
    }
    add(pendant,new THREE.BoxGeometry(.024,.013,.027),dark,0,-.069,0,"drone_battery");
  }else if(id==="charm_phoenix"){
    const outline=new THREE.Shape();
    outline.moveTo(-.015,.022);
    outline.bezierCurveTo(.055,.013,.061,-.041,.035,-.071);
    outline.bezierCurveTo(.016,-.092,-.002,-.105,-.040,-.124);
    outline.bezierCurveTo(-.018,-.069,-.064,-.019,-.015,.022);
    const feather=add(pendant,new THREE.ExtrudeGeometry(outline,{
      depth:.010,bevelEnabled:false,curveSegments:7}),main,0,.015,0,"phoenix_feather");
    feather.rotation.z=-.18;
    const quill=add(pendant,new THREE.CylinderGeometry(.003,.004,.147,7),bright,-.008,-.031,.014,"feather_quill");
    quill.rotation.z=-.29;
    for(let i=0;i<3;i++){
      const barb=add(pendant,new THREE.BoxGeometry(.041,.004,.005),silver,.010,-.026-i*.024,.018,"feather_barb");
      barb.rotation.z=.35+i*.18;
    }
  }else if(id==="charm_prism"){
    add(pendant,new THREE.OctahedronGeometry(.058,0),main,0,-.044,0,"void_crystal");
    const halo=add(pendant,new THREE.TorusGeometry(.065,.006,6,16),silver,0,-.044,0,"prism_halo");
    halo.rotation.x=.65;
    add(pendant,new THREE.OctahedronGeometry(.022,0),bright,0,-.044,.047,"prism_glint");
  }else if(id==="charm_solar"){
    add(pendant,new THREE.SphereGeometry(.033,12,8),main,0,-.045,0,"sun_disc");
    add(pendant,new THREE.TorusGeometry(.036,.006,6,16),silver,0,-.045,.010,"sun_ring");
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      const ray=add(pendant,new THREE.ConeGeometry(.010,.028,5),main,
        Math.sin(angle)*.061,-.045+Math.cos(angle)*.061,0,"sun_ray");
      ray.rotation.z=-angle;
    }
  }else if(id==="charm_satellite"){
    add(pendant,new THREE.BoxGeometry(.037,.052,.037),silver,0,-.044,0,"satellite_body");
    add(pendant,new THREE.BoxGeometry(.023,.026,.041),main,0,-.044,.004,"satellite_transmitter");
    for(const x of [-.069,.069]){
      add(pendant,new THREE.BoxGeometry(.079,.046,.008),main,x,-.045,0,"solar_panel");
      add(pendant,new THREE.BoxGeometry(.006,.046,.012),silver,x,-.045,.002,"panel_strut");
      for(const offset of [-.019,.019])
        add(pendant,new THREE.BoxGeometry(.004,.043,.010),dark,x+offset,-.045,.004,"solar_cell_divider");
    }
    add(pendant,new THREE.CylinderGeometry(.003,.003,.038,6),silver,0,.001,0,"satellite_antenna");
    add(pendant,new THREE.SphereGeometry(.009,6,6),main,0,.024,0,"antenna_tip");
  }else if(id==="charm_bolt"){
    const shape=new THREE.Shape();
    shape.moveTo(.003,.026);shape.lineTo(-.036,-.036);shape.lineTo(-.007,-.032);
    shape.lineTo(-.024,-.111);shape.lineTo(.041,-.023);shape.lineTo(.012,-.025);shape.closePath();
    add(pendant,new THREE.ExtrudeGeometry(shape,{depth:.013,bevelEnabled:false}),main,0,.015,0,"lightning_token");
    add(pendant,new THREE.BoxGeometry(.012,.006,.018),silver,0,-.032,.011,"lightning_glint");
  }else if(id==="charm_anchor"){
    add(pendant,new THREE.CylinderGeometry(.006,.006,.098,8),silver,0,-.044,0,"anchor_shaft");
    add(pendant,new THREE.TorusGeometry(.015,.006,8,12),main,0,.018,0,"anchor_loop");
    add(pendant,new THREE.BoxGeometry(.068,.010,.015),silver,0,-.010,0,"anchor_stock");
    const arms=new THREE.Shape();
    arms.moveTo(-.043,-.060);arms.lineTo(-.030,-.095);arms.lineTo(0,-.103);
    arms.lineTo(.030,-.095);arms.lineTo(.043,-.060);arms.lineTo(.057,-.066);
    arms.lineTo(.047,-.110);arms.lineTo(0,-.126);arms.lineTo(-.047,-.110);
    arms.lineTo(-.057,-.066);arms.closePath();
    add(pendant,new THREE.ExtrudeGeometry(arms,{depth:.011,bevelEnabled:false}),main,0,.020,0,"anchor_flukes");
  }else if(id==="charm_rocket"){
    add(pendant,new THREE.CylinderGeometry(.022,.025,.095,9),main,0,-.042,0,"rocket_body");
    add(pendant,new THREE.ConeGeometry(.025,.043,9),silver,0,.026,0,"rocket_nose");
    for(let i=0;i<3;i++){
      const fin=add(pendant,new THREE.BoxGeometry(.025,.040,.009),main,
        Math.cos(i*Math.PI*2/3)*.028,-.077,Math.sin(i*Math.PI*2/3)*.028,"rocket_fin");
      fin.rotation.y=-i*Math.PI*2/3;
    }
    add(pendant,new THREE.CylinderGeometry(.010,.014,.008,8),bright,0,-.092,0,"rocket_exhaust");
  }else if(id==="charm_moon"){
    const crescent=new THREE.Shape();
    crescent.absarc(0,-.046,.055,-Math.PI/2,Math.PI*1.5,false);
    const hole=new THREE.Path();
    hole.absarc(.025,-.025,.050,-Math.PI/2,Math.PI*1.5,true);
    crescent.holes.push(hole);
    add(pendant,new THREE.ExtrudeGeometry(crescent,{depth:.012,bevelEnabled:false,curveSegments:24}),main,0,0,0,"moon_crescent");
    add(pendant,new THREE.SphereGeometry(.009,7,6),bright,-.036,-.014,.020,"moon_star");
  }else{
    return null;
  }
  root.traverse(obj=>{obj.frustumCulled=false;});
  return root;
}

/** Pendant-only pendulum sway; fixed mount stays anchored to the gun. */
export function swingWeaponCharm(charm:THREE.Object3D,now:number){
  const pendant=charm.getObjectByName("weapon_charm_pendant");
  if(pendant){pendant.rotation.z=Math.sin(now*.004)*.16;pendant.rotation.x=Math.cos(now*.003)*.09;}
}
