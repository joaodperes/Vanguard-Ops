/** All first- and third-person melee builds use this shared physical silhouette.
 * Axes use a rounded beveled cutting blade instead of a hammer-like box.
 */
import * as THREE from "three";
export function buildMeleeWeaponParts(
  id:string,metal:THREE.Material,grip:THREE.Material,
  place:(part:THREE.Mesh,x:number,y:number,z:number)=>void,
):number{
  const box=(w:number,h:number,d:number,mat:THREE.Material,x:number,y:number,z:number)=>{
    place(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat),x,y,z);
  };
  if(id==="wonder_seismic"){
    // Two-handed impact lance: long connected shaft, narrow penetrator and
    // stabilising vanes. The point is driven into the ground on activation.
    const energy=new THREE.MeshBasicMaterial({color:0xffb76d});
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.037,.049,1.05,12),grip);
    shaft.rotation.x=Math.PI/2;place(shaft,0,-.04,-.39);
    const spine=new THREE.Mesh(new THREE.CylinderGeometry(.025,.027,.70,10),metal);
    spine.rotation.x=Math.PI/2;place(spine,0,-.04,-.67);
    const collar=new THREE.Mesh(new THREE.CylinderGeometry(.092,.09,.10,12),metal);
    collar.rotation.x=Math.PI/2;place(collar,0,-.04,-.82);
    for(const side of [-1,1]){
      const vane=new THREE.Mesh(new THREE.BoxGeometry(.18,.038,.22),metal);
      vane.rotation.y=side*.28;place(vane,side*.13,-.04,-.84);
      const rail=new THREE.Mesh(new THREE.BoxGeometry(.014,.021,.53),energy);
      place(rail,side*.04,-.015,-.52);
    }
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.12,.45,6),metal);
    tip.rotation.x=-Math.PI/2;place(tip,0,-.04,-1.06);
    const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.065,1),energy);
    place(core,0,-.04,-.84);
    return -1.28;
  }
  if(id==="orbital_reaper"){
    // Curved plasma reaper: its crescent is a luminous cutting arc, never a
    // cross-shaped guard. Shared first/third-person profile.
    const energy=new THREE.MeshStandardMaterial({
      color:0xb98bff,emissive:0x8c36ff,emissiveIntensity:2.25,
      metalness:.25,roughness:.16,side:THREE.DoubleSide,
    });
    const handle=new THREE.Mesh(new THREE.CylinderGeometry(.026,.032,.96,10),grip);
    handle.rotation.x=Math.PI/2;place(handle,0,-.045,-.25);
    box(.09,.08,.08,metal,0,-.045,-.68);
    const crescent=new THREE.Shape();
    crescent.moveTo(.03,-.075);
    crescent.quadraticCurveTo(-.1,-.20,-.30,-.27);
    crescent.quadraticCurveTo(-.47,0,-.30,.27);
    crescent.quadraticCurveTo(-.12,.14,.03,.075);
    crescent.quadraticCurveTo(-.18,0,.03,-.075);
    const blade=new THREE.Mesh(new THREE.ExtrudeGeometry(crescent,{
      depth:.05,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:2,
    }),energy);
    place(blade,0,-.03,-.79);
    const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.09,1),energy);
    place(core,0,-.045,-.79);
    return -.86;
  }
  if(id==="hammer"||id==="axe"){
    const twoHanded=id==="hammer";
    // Two fists need a haft long enough to hold: a sledge is carried with both
    // hands near the butt, so the shaft now starts behind the pivot.
    const shaftLength=twoHanded?.98:.7;
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.024,twoHanded?.034:.029,shaftLength,12),grip);
    shaft.rotation.x=Math.PI/2;place(shaft,0,-.045,twoHanded?-.11:-.17);
    if(id==="hammer"){
      // ---- Two-handed sledge ------------------------------------------------
      // The head is a double-faced block whose striking faces sit on the axis of
      // the swing (-Z), so the face that hits is the one that leads. It used to
      // be a single box lying across X: the cheeks pointed at the target and the
      // weapon read as a block on a stick.
      const headZ=-.54;
      const faceZ=.115;
      box(.15,.17,.21,metal,0,-.045,headZ);                       // head body
      box(.178,.198,.045,metal,0,-.045,headZ-faceZ);              // striking face (leads)
      box(.178,.198,.045,metal,0,-.045,headZ+faceZ);              // rear face
      // Dark iron eye where the haft passes through the head, and the wedge.
      box(.132,.152,.052,grip,0,-.045,headZ);
      box(.052,.052,.20,metal,0,-.045,headZ);
      // Butt cap at the near end of the haft, where the second hand sits.
      box(.062,.062,.036,metal,0,-.045,.355);
      return headZ-faceZ-.03;
    }else{
      // Side-profile blade in the XY plane: the broad crescent is unmistakable
      // even when the player pitches the axe upright. Previously the head was
      // turned edge-on (rotated onto XZ) and resembled a hammer attachment.
      const outline=new THREE.Shape();
      outline.moveTo(.105,-.066);
      outline.lineTo(-.065,-.080);
      outline.quadraticCurveTo(-.16,-.13,-.32,-.23);
      outline.quadraticCurveTo(-.385,0,-.32,.23);
      outline.quadraticCurveTo(-.16,.13,-.065,.080);
      outline.lineTo(.105,.066);
      outline.closePath();
      const head=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{
        depth:.09,bevelEnabled:true,bevelSize:.010,
        bevelThickness:.012,bevelSegments:2,steps:1,
      }),metal);
      place(head,0,-.03,-.54);
      // Poll and socket connect the silhouette to the real shaft.
      box(.10,.085,.135,grip,.107,-.045,-.49);
      box(.055,.105,.13,metal,-.062,-.045,-.49);
      // Thin, continuous exposed crescent edge, running top to bottom.
      const edge=new THREE.Mesh(new THREE.BoxGeometry(.016,.43,.065),metal);
      place(edge,-.337,-.03,-.495);
    }
    return -.55;
  }

  if(id==="baton"){
    // Two compact knives with narrow blades and tapered points, not a baton.
    for(const x of [-.055,.055]){
      box(.035,.03,.18,grip,x,-.05,.07);
      // The bolster must overlap BOTH the grip and the cone, not merely
      // meet at two almost-coplanar end faces (which leaves a visible seam).
      box(.045,.018,.085,metal,x,-.05,-.044);
      const blade=new THREE.Mesh(new THREE.ConeGeometry(.04,.3,4),metal);
      blade.rotation.x=-Math.PI/2;place(blade,x,-.05,-.22);
    }
    return -.37;
  }
  const isShiv=id==="shiv",isMachete=id==="machete";
  const handleWidth=isShiv?.035:.042;
  const handleHeight=isShiv?.035:.046;
  const handleDepth=isShiv?.08:isMachete?.135:.105;
  box(handleWidth,handleHeight,handleDepth,grip,0,-.05,.07);
  // Pommel and a finger groove: a real grip, not a bare block behind the blade.
  box(handleWidth+.008,handleHeight+.008,.022,metal,0,-.05,isMachete?.132:.117);
  box(isShiv?.036:.046,.012,.026,metal,0,-.075,.03);

  /** Broad-face-forward blade. The profile is authored in the shape's own XY
   *  plane (x = distance from the hilt, y = spine above / edge below) and rolled
   *  so the flat faces the eye and the length still runs down the model's -Z,
   *  which is the axis the swing poses rotate around. Thickness ends up across
   *  Y, so the player sees the blade's outline rather than its edge.
   *
   *  Building the knife and the machete from an outline is what gives them a
   *  point: both used to be plain boxes, which is why the tactical knife ended
   *  in a squared-off blunt end. */
  const bladed=(outline:THREE.Shape,stock:number,zRicasso:number,mat:THREE.Material)=>{
    const geometry=new THREE.ExtrudeGeometry(outline,{
      depth:stock,bevelEnabled:true,bevelSize:.0035,bevelThickness:.0025,
      bevelSegments:2,steps:1,curveSegments:10,
    });
    const mesh=new THREE.Mesh(geometry,mat);
    // shape +X -> -Z (blade points forward), +Y -> +X (spine), +Z -> -Y (stock)
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0,0,-1), new THREE.Vector3(1,0,0), new THREE.Vector3(0,-1,0),
    ));
    place(mesh,0,-.05,zRicasso);
    return mesh;
  };

  if(isMachete){
    // Latin-pattern machete: the blade broadens toward the last third and keeps
    // a deep belly before sweeping to the point. A machete cut is made with that
    // wide end, so the flare is the silhouette, not decoration.
    const outline=new THREE.Shape();
    outline.moveTo(0,.022);                                  // slim at the hilt
    outline.quadraticCurveTo(.13,.026,.28,.048);             // spine climbs into the flare
    outline.lineTo(.438,.032);                               // long clipped tip
    outline.lineTo(.452,.008);                               // the point
    outline.quadraticCurveTo(.405,-.028,.325,-.052);         // deep belly under the flare
    outline.quadraticCurveTo(.19,-.050,.09,-.030);
    outline.lineTo(.012,-.020);
    outline.closePath();
    bladed(outline,.018,.044,metal);
    // Bolster and a pair of rivets through the handle.
    box(.082,.058,.030,grip,0,-.05,.024);
    box(.012,.012,.012,metal,0,-.038,.062);
    box(.012,.012,.012,metal,0,-.038,.098);
    return -.048-.455;
  }
  if(isShiv){
    // The improvised spike keeps its cheap, unshaped look; it is meant to read
    // as something filed down in a cell, not as a manufactured blade.
    box(.02,.035,.30,metal,0,-.05,-.10);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.024,.06,4),metal);
    tip.rotation.x=-Math.PI/2;place(tip,0,-.05,-.28);
    return -.31;
  }
  // Tactical knife: drop-point blade with a genuine point, a swedge along the
  // spine, a choil behind the edge and a small guard. The distance from the
  // ricasso to the point is .33, so reach is unchanged from the old box blade.
  const knife=new THREE.Shape();
  knife.moveTo(0,.025);                                     // spine at the ricasso
  knife.lineTo(.150,.026);                                   // straight spine
  knife.quadraticCurveTo(.265,.024,.336,.000);               // swedge sweeps into the point
  knife.quadraticCurveTo(.300,-.024,.222,-.029);             // edge back from the point
  knife.quadraticCurveTo(.115,-.031,.048,-.024);             // belly
  knife.lineTo(.016,-.016);                                  // choil notch
  knife.lineTo(0,-.010);
  knife.closePath();
  bladed(knife,.012,.020,metal);
  // Guard, so the hand cannot slide over the edge.
  box(.086,.062,.028,grip,0,-.05,.004);
  return -.05-.330;
}
