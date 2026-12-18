import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapRegion } from "./map-blueprints";
import type { MapProp } from "./map-visuals";

export const ORBITAL_PROP_KINDS = [
  "cryo_pod",
  "holo_table",
  "reactor_pylon",
  "cargo_pod",
  "airlock_portal",
  "shield_emitter",
  "sensor_array",
  "energy_conduit",
] as const;

export type OrbitalPropKind = (typeof ORBITAL_PROP_KINDS)[number];

const ORBITAL_PROP_KIND_SET: ReadonlySet<string> = new Set(ORBITAL_PROP_KINDS);

export function isOrbitalPropKind(kind: string): kind is OrbitalPropKind {
  return ORBITAL_PROP_KIND_SET.has(kind);
}

const matCache = new Map<string, THREE.Material>();

function stdMat(
  key: string,
  color: number,
  roughness = 0.45,
  metalness = 0.65,
  emissive = 0,
  emissiveIntensity = 0,
  doubleSided = false,
): THREE.MeshStandardMaterial {
  const id = `${key}:${color.toString(16)}:${roughness}:${metalness}:${emissive.toString(16)}:${emissiveIntensity}:${doubleSided ? 1 : 0}`;
  let m = matCache.get(id) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    matCache.set(id, m);
  }
  return m;
}

function addBox(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = h >= 0.6;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rt: number,
  rb: number,
  h: number,
  seg = 12,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = h >= 0.6;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function orbitalPalette(customHex?: string, posX = 0) {
  // Subtle sector color-coding: Alpha/West (-X) crimson-amber trim, Bravo/East (+X) cyan-azure, Centre violet-plasma
  const defaultGlow = posX < -28 ? 0xff4f7b : posX > 28 ? 0x4ce8fb : 0xa864ff;
  const glowHex = customHex ? Number.parseInt(customHex.replace("#", ""), 16) : defaultGlow;
  const glow = Number.isFinite(glowHex) ? glowHex : defaultGlow;

  return {
    hullDark: stdMat("orb-hull-dk", 0x1b2336, 0.5, 0.72),
    hullMid: stdMat("orb-hull-md", 0x2c3854, 0.44, 0.68),
    hullLight: stdMat("orb-hull-lt", 0x526384, 0.38, 0.62),
    titanium: stdMat("orb-titanium", 0x8fa1be, 0.3, 0.78),
    chrome: stdMat("orb-chrome", 0xc3d2e8, 0.2, 0.88),
    goldFoil: stdMat("orb-foil", 0xd49b35, 0.34, 0.84),
    hazard: stdMat("orb-hazard", 0xe59f28, 0.52, 0.35),
    glow: stdMat("orb-glow", glow, 0.22, 0.12, glow, 1.35),
    glowSoft: stdMat("orb-glow-soft", glow, 0.32, 0.2, glow, 0.65),
    cyan: stdMat("orb-cyan", 0x4ce8fb, 0.2, 0.1, 0x28c7ef, 1.25),
    violet: stdMat("orb-violet", 0xb374ff, 0.22, 0.15, 0x8e42f5, 1.3),
    crimson: stdMat("orb-crimson", 0xff547a, 0.22, 0.15, 0xe62e5c, 1.25),
    screenDark: stdMat("orb-screen", 0x0d1729, 0.22, 0.45, 0x102c44, 0.45),
    solarCell: stdMat("orb-solar", 0x152952, 0.28, 0.76, 0x0b1a3a, 0.25),
  };
}

/** Upgrade `terminal` from 2 plain boxes into a multi-screen command console
 *  with angled holographic HUD displays, keyboard deck, server blades, and status telemetry.
 *  Fits cleanly inside the standard `(w=2, d=1.3, h=2.2)` collider. */
export function buildDetailedTerminal(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  biome = "industrial",
  color?: string,
  posX = 0,
): void {
  const isOrbital = biome === "orbital";
  const pal = orbitalPalette(color, posX);
  const bodyMat = isOrbital ? pal.hullMid : stdMat("term-ind-body", 0x36414d, 0.56, 0.58);
  const trimMat = isOrbital ? pal.titanium : stdMat("term-ind-trim", 0x6f7f8c, 0.42, 0.68);
  const accentMat = color
    ? pal.glow
    : isOrbital
      ? pal.cyan
      : stdMat("term-ind-glow", 0x38bdf8, 0.24, 0.12, 0x0ea5e9, 1.15);

  // Heavy bolted base plinth
  addBox(group, pal.hullDark, 0, 0.11, 0, w * 0.96, 0.22, d * 0.94);
  // Lower cabinet housing with recessed server rack blades
  const cabH = h * 0.48;
  addBox(group, bodyMat, 0, 0.22 + cabH * 0.5, -d * 0.05, w * 0.9, cabH, d * 0.78);
  for (const sx of [-1, 1]) {
    addBox(group, trimMat, sx * w * 0.44, h * 0.46, 0, 0.08, h * 0.84, d * 0.84);
  }
  // Front server rack louvers & status LEDs
  for (let i = 0; i < 3; i++) {
    const ry = 0.36 + i * (cabH * 0.26);
    addBox(group, pal.hullDark, -w * 0.14, ry, d * 0.35, w * 0.48, 0.11, 0.04);
    addBox(group, i === 0 ? accentMat : pal.hazard, w * 0.24, ry, d * 0.35, 0.12, 0.06, 0.04);
  }

  // Angled operator keyboard / throttle shelf
  const deskY = 0.22 + cabH + 0.06;
  addBox(group, trimMat, 0, deskY, d * 0.12, w * 0.92, 0.12, d * 0.72, 0.16, 0, 0);
  addBox(group, accentMat, -w * 0.16, deskY + 0.08, d * 0.18, w * 0.38, 0.03, d * 0.28, 0.16, 0, 0);
  addBox(group, pal.hazard, w * 0.24, deskY + 0.09, d * 0.18, 0.14, 0.05, 0.14, 0.16, 0, 0);

  // Upper monitor hood & three-panel curved display array
  const upperY = deskY + (h - deskY) * 0.52;
  const upperH = Math.max(0.55, (h - deskY) * 0.86);
  addBox(group, bodyMat, 0, upperY, -d * 0.14, w * 0.88, upperH, d * 0.42);
  // Main widescreen display + telemetry readout bars
  addBox(group, pal.screenDark, 0, upperY + 0.03, d * 0.08, w * 0.76, upperH * 0.76, 0.05, -0.1, 0, 0);
  addBox(group, accentMat, 0, upperY + upperH * 0.22, d * 0.1, w * 0.64, 0.06, 0.04, -0.1, 0, 0);
  addBox(group, accentMat, -w * 0.15, upperY - 0.04, d * 0.1, w * 0.32, upperH * 0.34, 0.04, -0.1, 0, 0);
  addBox(group, isOrbital ? pal.violet : pal.hazard, w * 0.19, upperY - 0.02, d * 0.1, w * 0.22, upperH * 0.28, 0.04, -0.1, 0, 0);

  // Top comms antenna / status beacon bar
  addBox(group, trimMat, 0, h - 0.05, -d * 0.14, w * 0.92, 0.09, d * 0.48);
  addCyl(group, trimMat, w * 0.34, h + 0.18, -d * 0.2, 0.025, 0.04, 0.42, 6);
  addBox(group, accentMat, w * 0.34, h + 0.4, -d * 0.2, 0.08, 0.08, 0.08);
}

/** Upgrade `lamp` for sci-fi orbital and industrial factory interiors so they
 *  read as engineered twin-head deck luminaires or caged foundry stanchions
 *  rather than stick-and-ball streetlamps. */
export function buildDetailedLamp(
  group: THREE.Group,
  h: number,
  biome: string,
  color?: string,
  posX = 0,
): { lightOffset: [number, number, number]; lightHex: number } {
  const pal = orbitalPalette(color, posX);
  const customHex = color ? Number.parseInt(color.replace("#", ""), 16) : NaN;

  if (biome === "orbital") {
    const hex = Number.isFinite(customHex) ? customHex : posX < -28 ? 0xff5d84 : posX > 28 ? 0x5ce8ff : 0xb57bff;
    const emitMat = stdMat("orb-lamp-emit:" + hex.toString(16), hex, 0.18, 0.08, hex, 1.55);
    // Heavy octagonal base & sleek twin-ribbed sci-fi pylon
    addCyl(group, pal.hullDark, 0, 0.14, 0, 0.34, 0.44, 0.28, 8);
    addBox(group, pal.hullMid, 0, h * 0.48, 0, 0.22, h * 0.9, 0.22);
    for (const sx of [-1, 1]) {
      addBox(group, pal.titanium, sx * 0.13, h * 0.46, 0, 0.05, h * 0.82, 0.1);
    }
    // Vertical light strip along pylon shaft
    addBox(group, emitMat, 0, h * 0.5, 0.12, 0.06, h * 0.62, 0.03);
    // Twin gull-wing luminaire head
    addBox(group, pal.hullLight, 0, h - 0.18, 0, 1.56, 0.18, 0.38);
    for (const sx of [-1, 1]) {
      addBox(group, emitMat, sx * 0.46, h - 0.28, 0, 0.56, 0.09, 0.28);
    }
    return { lightOffset: [0, h - 0.38, 0], lightHex: hex };
  }

  // Factory / industrial heavy-duty stanchion floodlight with safety cage
  const hex = Number.isFinite(customHex) ? customHex : 0xffbe76;
  const emitMat = stdMat("ind-lamp-emit:" + hex.toString(16), hex, 0.2, 0.08, hex, 1.5);
  const steel = stdMat("ind-lamp-steel", 0x47535e, 0.52, 0.68);
  const yellow = stdMat("ind-lamp-yellow", 0xd99b26, 0.55, 0.32);

  addBox(group, yellow, 0, 0.16, 0, 0.52, 0.32, 0.52);
  addCyl(group, steel, 0, h * 0.5, 0, 0.11, 0.14, h * 0.94, 8);
  // Gusseted crossarm & twin floodlight housings
  addBox(group, steel, 0.42, h - 0.14, 0, 1.18, 0.16, 0.24);
  addBox(group, steel, 0.24, h - 0.42, 0, 0.08, 0.62, 0.08, 0, 0, -0.62);
  addBox(group, yellow, 0.82, h - 0.24, 0, 0.56, 0.22, 0.46);
  addBox(group, emitMat, 0.82, h - 0.36, 0, 0.44, 0.08, 0.36);
  return { lightOffset: [0.82, h - 0.45, 0], lightHex: hex };
}

/** Build bespoke Orbital Nexus sci-fi station props. */
export function buildOrbitalProp(group: THREE.Group, p: MapProp): void {
  const quarter = (((p.turns ?? 0) % 4) + 4) % 4;
  const worldW = p.w ?? 2.8;
  const worldD = p.d ?? 2.8;
  const w = quarter % 2 ? worldD : worldW;
  const d = quarter % 2 ? worldW : worldD;
  const h = p.h ?? 3.4;
  const pal = orbitalPalette(p.color, p.x);

  switch (p.kind as OrbitalPropKind) {
    case "cryo_pod": {
      // Stasis chamber cylinder with illuminated biogel core, armored end-caps, life-support umbilical & diagnostic panel
      addCyl(group, pal.hullDark, 0, 0.18, 0, w * 0.48, w * 0.52, 0.36, 12);
      addCyl(group, pal.titanium, 0, 0.42, 0, w * 0.44, w * 0.48, 0.14, 12);
      const tubeH = Math.max(1.2, h - 0.95);
      // Inner glowing cryo-chamber column
      addCyl(group, pal.cyan, 0, 0.49 + tubeH * 0.5, 0, w * 0.33, w * 0.33, tubeH * 0.92, 12);
      // Armored vertical containment ribs around chamber so it stays opaque & batch-friendly
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        addBox(
          group,
          pal.hullMid,
          Math.cos(a) * w * 0.36,
          0.49 + tubeH * 0.5,
          Math.sin(a) * d * 0.36,
          0.14,
          tubeH,
          0.14,
          0,
          -a,
          0,
        );
      }
      // Rear spine manifold
      addBox(group, pal.hullDark, 0, 0.49 + tubeH * 0.5, -d * 0.36, w * 0.42, tubeH * 1.02, 0.22);
      // Upper armored dome cap & Gold thermal foil collar
      const topY = 0.49 + tubeH;
      addCyl(group, pal.titanium, 0, topY + 0.12, 0, w * 0.44, w * 0.46, 0.24, 12);
      addCyl(group, pal.hullDark, 0, topY + 0.32, 0, w * 0.32, w * 0.44, 0.2, 12);
      addCyl(group, pal.goldFoil, 0, topY + 0.45, 0, w * 0.22, w * 0.28, 0.08, 10);
      // Front biometric readout pedestal
      addBox(group, pal.hullMid, 0, 0.58, d * 0.4, w * 0.44, 0.72, 0.18, -0.2, 0, 0);
      addBox(group, pal.glow, 0, 0.76, d * 0.47, w * 0.32, 0.24, 0.05, -0.2, 0, 0);
      break;
    }

    case "holo_table": {
      // Tactical star-chart command table with octagonal armored rim & floating 3D planet/ring hologram projection
      const tableH = Math.min(1.18, h * 0.48);
      addCyl(group, pal.hullDark, 0, 0.14, 0, w * 0.42, w * 0.48, 0.28, 8);
      addCyl(group, pal.hullMid, 0, tableH * 0.52, 0, w * 0.3, w * 0.38, tableH * 0.68, 8);
      // Wide bevelled tactical console tabletop
      addCyl(group, pal.hullLight, 0, tableH, 0, w * 0.49, w * 0.44, 0.22, 8);
      addCyl(group, pal.screenDark, 0, tableH + 0.12, 0, w * 0.41, w * 0.41, 0.04, 12);
      // 4 projector emitter nodes around rim
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        addBox(group, pal.titanium, Math.cos(a) * w * 0.43, tableH + 0.14, Math.sin(a) * d * 0.43, 0.22, 0.1, 0.22, 0, -a, 0);
        addBox(group, pal.cyan, Math.cos(a) * w * 0.38, tableH + 0.18, Math.sin(a) * d * 0.38, 0.1, 0.06, 0.1, 0, -a, 0);
      }
      // Floating holographic star-system miniature above projector well (within prop height)
      const holoY = tableH + Math.max(0.62, (h - tableH) * 0.54);
      const holoCore = new THREE.Mesh(new THREE.IcosahedronGeometry(Math.min(w, d) * 0.16, 1), pal.glow);
      holoCore.position.y = holoY;
      group.add(holoCore);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.28, 0.028, 8, 28), pal.cyan);
      ringA.position.y = holoY;
      ringA.rotation.set(1.15, 0.3, 0.2);
      group.add(ringA);
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.21, 0.022, 8, 24), pal.violet);
      ringB.position.y = holoY;
      ringB.rotation.set(0.55, -0.6, 0.4);
      group.add(ringB);
      break;
    }

    case "reactor_pylon": {
      // Magnetic plasma induction coil tower with copper/gold torus rings, coolant struts & glowing energy core
      addCyl(group, pal.hullDark, 0, 0.22, 0, w * 0.46, w * 0.5, 0.44, 8);
      addCyl(group, pal.titanium, 0, 0.52, 0, w * 0.4, w * 0.44, 0.18, 8);
      const coreH = Math.max(1.5, h - 1.05);
      // Glowing plasma core shaft
      addCyl(group, pal.violet, 0, 0.6 + coreH * 0.5, 0, w * 0.18, w * 0.18, coreH, 10);
      // 4 exterior structural superconductor struts
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        addBox(group, pal.hullMid, Math.cos(a) * w * 0.36, 0.6 + coreH * 0.5, Math.sin(a) * d * 0.36, 0.16, coreH, 0.16, 0, -a, 0);
      }
      // Stacked magnetic containment torus coils
      const coilCount = Math.max(3, Math.round(coreH / 0.95));
      for (let i = 0; i < coilCount; i++) {
        const cy = 0.85 + (i / Math.max(1, coilCount - 1)) * (coreH - 0.5);
        const torus = new THREE.Mesh(new THREE.TorusGeometry(w * 0.32, 0.075, 8, 20), i % 2 === 0 ? pal.goldFoil : pal.chrome);
        torus.rotation.x = Math.PI / 2;
        torus.position.y = cy;
        group.add(torus);
      }
      // Crown capacitor cap & discharge finial
      const capY = 0.6 + coreH;
      addCyl(group, pal.hullDark, 0, capY + 0.18, 0, w * 0.34, w * 0.44, 0.36, 8);
      addCyl(group, pal.cyan, 0, capY + 0.42, 0, 0.08, 0.16, 0.24, 8);
      break;
    }

    case "cargo_pod": {
      // Aerospace beveled hex-crate with gold Mylar thermal foil panels, locking clamps & hazard bars
      addBox(group, pal.hullDark, 0, 0.12, 0, w * 0.96, 0.24, d * 0.96);
      addBox(group, pal.hullMid, 0, h * 0.5, 0, w * 0.92, h - 0.28, d * 0.92);
      // Chamfered exoskeleton ribs
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, pal.titanium, sx * (w * 0.45), h * 0.5, sz * (d * 0.45), 0.18, h - 0.08, 0.18);
        }
      }
      addBox(group, pal.hullLight, 0, h - 0.1, 0, w * 0.96, 0.18, d * 0.96);
      // Gold thermal insulation recesses on side faces & status lock indicators
      for (const sz of [-1, 1]) {
        addBox(group, pal.goldFoil, 0, h * 0.52, sz * (d * 0.47), w * 0.58, h * 0.52, 0.05);
        addBox(group, pal.glow, w * 0.34, h * 0.78, sz * (d * 0.48), 0.22, 0.08, 0.04);
      }
      for (const sx of [-1, 1]) {
        addBox(group, pal.hazard, sx * (w * 0.47), h * 0.26, 0, 0.05, 0.14, d * 0.62);
      }
      break;
    }

    case "airlock_portal": {
      // Walk-through pressurized bulkhead frame with chamfered blast-door jambs, status chevrons & overhead header.
      // Side jambs align with propColliders at x = ±(w*0.4), leaving wide central corridor clearance.
      const jambW = Math.max(0.85, w * 0.18);
      const jambX = w * 0.4;
      const clearH = Math.max(3.2, h * 0.74);
      for (const sx of [-1, 1]) {
        addBox(group, pal.hullDark, sx * jambX, clearH * 0.5, 0, jambW, clearH, d * 0.92);
        addBox(group, pal.titanium, sx * (jambX - sx * jambW * 0.38), clearH * 0.5, 0, jambW * 0.28, clearH * 0.94, d * 0.98);
        // Illuminated airlock pressure status strips on both approaches
        for (const sz of [-1, 1]) {
          addBox(group, pal.glow, sx * jambX, clearH * 0.54, sz * (d * 0.48), 0.12, clearH * 0.68, 0.05);
          addBox(group, pal.hazard, sx * jambX, 0.22, sz * (d * 0.48), jambW * 0.85, 0.22, 0.06);
        }
      }
      // Heavy overhead blast-door housing & docking telemetry header
      const headH = Math.max(0.95, h - clearH);
      addBox(group, pal.hullMid, 0, clearH + headH * 0.5, 0, w * 1.02, headH, d * 0.96);
      addBox(group, pal.titanium, 0, clearH + 0.12, 0, w * 1.04, 0.22, d * 1.02);
      for (const sz of [-1, 1]) {
        addBox(group, pal.glow, 0, clearH + headH * 0.55, sz * (d * 0.5), w * 0.46, 0.14, 0.05);
      }
      break;
    }

    case "shield_emitter": {
      // Tactical sci-fi barrier projector pylon with armored emitter forks and energy field strip
      addBox(group, pal.hullDark, 0, 0.16, 0, w * 0.94, 0.32, d * 0.94);
      addBox(group, pal.hullMid, 0, h * 0.45, 0, w * 0.78, h * 0.72, d * 0.72);
      for (const sx of [-1, 1]) {
        addBox(group, pal.titanium, sx * w * 0.34, h * 0.56, 0, w * 0.18, h * 0.84, d * 0.82);
      }
      // Central glowing field capacitor bar
      addBox(group, pal.glow, 0, h * 0.64, 0, w * 0.54, h * 0.42, d * 0.24);
      addBox(group, pal.hullDark, 0, h - 0.12, 0, w * 0.86, 0.2, d * 0.78);
      break;
    }

    case "sensor_array": {
      // Deep-space telemetry dish & phased-array radar mast with gold foil receiver feedhorn
      addBox(group, pal.hullDark, 0, 0.22, 0, w * 0.65, 0.44, d * 0.65);
      const mastH = h * 0.68;
      addCyl(group, pal.titanium, 0, 0.44 + mastH * 0.5, 0, 0.16, 0.26, mastH, 8);
      // Gimbal yoke
      const dishY = 0.44 + mastH;
      addBox(group, pal.hullMid, 0, dishY, 0, 0.55, 0.42, 0.55);
      // Parabolic dish approximated by shallow flared cylinder + rim + gold feedhorn
      const dishR = Math.min(w, d) * 0.46;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(dishR, dishR * 0.24, dishR * 0.42, 16), pal.chrome);
      dish.position.set(0, dishY + 0.32, 0.18);
      dish.rotation.x = 0.85;
      group.add(dish);
      addCyl(group, pal.goldFoil, 0, dishY + 0.62, 0.52, 0.1, 0.14, 0.42, 8, 0.85, 0, 0);
      addBox(group, pal.glow, 0, dishY + 0.8, 0.7, 0.14, 0.14, 0.14);
      break;
    }

    case "energy_conduit": {
      // Floor/wall-mounted armored superconducting plasma busbar with glowing inspection ports, end manifolds & flange clamps
      const radius = Math.min(h * 0.42, Math.min(w, d) * 0.42);
      const alongX = w >= d;
      const span = alongX ? w : d;
      const rotZ = alongX ? Math.PI / 2 : 0;
      const rotX = alongX ? 0 : Math.PI / 2;
      const centerY = Math.max(radius + 0.14, h * 0.5);

      addCyl(group, pal.hullMid, 0, centerY, 0, radius * 0.86, radius * 0.86, span * 0.96, 12, rotX, 0, rotZ);
      addCyl(group, pal.glow, 0, centerY, 0, radius * 0.91, radius * 0.91, span * 0.3, 12, rotX, 0, rotZ);
      // End manifold collars + gold-foil thermal couplings
      for (const s of [-1, 1]) {
        const endOff = s * span * 0.45;
        addCyl(
          group,
          pal.hullDark,
          alongX ? endOff : 0,
          centerY,
          alongX ? 0 : endOff,
          radius * 1.04,
          radius * 1.04,
          0.24,
          12,
          rotX,
          0,
          rotZ,
        );
      }
      const clampCount = Math.max(2, Math.round(span / 2.6));
      for (let i = 0; i < clampCount; i++) {
        const offset = (-0.5 + (i + 0.5) / clampCount) * (span * 0.84);
        const cx = alongX ? offset : 0;
        const cz = alongX ? 0 : offset;
        addBox(
          group,
          pal.titanium,
          cx,
          centerY * 0.55,
          cz,
          alongX ? 0.26 : radius * 2.1,
          centerY + radius * 0.95,
          alongX ? radius * 2.1 : 0.26,
        );
      }
      break;
    }
  }
}

/** Build Orbital Nexus's grand sci-fi architectural framing, station viewport
 *  arches, overhead curved hull ribs, reactor containment cradle, and exterior
 *  deep-space spectacle (docked frigate silhouette, solar wing arrays, ringed
 *  gas giant moons, and orbital ring station). Purely visual, static-batched. */
export function buildOrbitalArchitectureAndVista(
  scene: THREE.Scene,
  regions: readonly MapRegion[],
  cover: readonly CoverBox[],
): THREE.Mesh[] {
  const pal = orbitalPalette();
  const statics: THREE.Mesh[] = [];

  const place = (
    mesh: THREE.Mesh,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    mesh.position.set(x, y, z);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    scene.add(mesh);
    statics.push(mesh);
    return mesh;
  };

  const box = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) =>
    place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, rx, ry, rz);

  // 1. Overhead open-lattice orbital dome ribs & skylight transoms spanning the main station spine (x: -90..90, z: -41..41)
  // Leaves open view to the gas giant & starfield while giving genuine indoor orbital-station architecture!
  const archXs = [-76, -52, -28, 0, 28, 52, 76];
  const archTopY = 22.5;
  for (const ax of archXs) {
    const sectorMat = ax < -30 ? pal.crimson : ax > 30 ? pal.cyan : pal.violet;
    const spanZ = Math.abs(ax) > 60 ? 50 : 41;
    // Vertical hull stanchions tucked flush against outer walls (never inside walkable lanes)
    for (const sz of [-1, 1]) {
      box(pal.hullDark, ax, 10.5, sz * (spanZ - 0.35), 1.1, 21, 0.9);
      box(pal.titanium, ax, 10.5, sz * (spanZ - 0.72), 0.42, 20.2, 0.24);
      box(sectorMat, ax, 11.5, sz * (spanZ - 0.86), 0.14, 14, 0.08);
      // Angled knee braces from wall to overhead transom
      box(pal.hullMid, ax, archTopY - 2.6, sz * (spanZ - 5.2), 0.92, 0.85, 11.2, sz * 0.42, 0, 0);
    }
    // Overhead transverse truss beam high above jump-pad arcs (y = 22.5m)
    box(pal.hullMid, ax, archTopY, 0, 1.05, 0.95, spanZ * 2 - 1.2);
    box(sectorMat, ax, archTopY - 0.52, 0, 0.24, 0.1, spanZ * 1.65);
  }

  // Longitudinal spine keels & observation skylight frames at y = 23.1m
  for (const kz of [-18, 0, 18]) {
    box(pal.hullDark, 0, 23.1, kz, 176, 0.75, 0.85);
    if (kz !== 0) {
      box(pal.titanium, 0, 22.65, kz, 168, 0.18, 0.36);
    }
  }

  // Central Reactor Oculus Ring suspended at y = 21.8m directly over the (0, 3.2, 0) reactor core
  const oculusOuter = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 0.9, 24, 1, true), pal.hullMid);
  place(oculusOuter, 0, 21.8, 0);
  const oculusGlow = new THREE.Mesh(new THREE.TorusGeometry(12.8, 0.22, 8, 36), pal.violet);
  place(oculusGlow, 0, 21.3, 0, Math.PI / 2, 0, 0);

  // Reactor Pedestal Base Ring on the central command deck (x=0, y=3.2, z=0) — flush 6cm rim so it never trips players
  const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.12, 16), pal.hullDark);
  place(cradleBase, 0, 3.26, 0);
  const cradleGlow = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.07, 8, 32), pal.cyan);
  place(cradleGlow, 0, 3.33, 0, Math.PI / 2, 0, 0);

  // 2. Dress plain reinforced cover walls & platforms inside Orbital Nexus with sci-fi bevel trims & sector telemetry stripes
  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    const kind = c.kind ?? "cover";
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const fullW = hx * 2;
    const fullH = hy * 2;
    const fullD = hz * 2;
    const topY = cy + hy;
    const sectorGlow = cx < -28 ? pal.crimson : cx > 28 ? pal.cyan : pal.violet;

    if (kind === "platform" && fullW >= 6 && fullD >= 6) {
      // Illuminated deck edge trim on central reactor deck & west/east overlooks
      for (const sz of [-1, 1]) {
        box(pal.titanium, cx, topY - 0.12, cz + sz * (hz + 0.03), fullW + 0.06, 0.22, 0.06);
        box(sectorGlow, cx, topY - 0.28, cz + sz * (hz + 0.04), fullW * 0.82, 0.07, 0.04);
      }
      for (const sx of [-1, 1]) {
        box(pal.titanium, cx + sx * (hx + 0.03), topY - 0.12, cz, 0.06, 0.22, fullD + 0.06);
      }
      continue;
    }

    if (kind !== "cover") continue;
    if (c.material && c.material !== "reinforced" && c.material !== "concrete") continue;
    if (Math.max(fullW, fullD) > 40) continue; // skip outer boundary solids

    if (fullH >= 1.1 && fullH <= 4.5 && fullW >= 1.2 && fullD >= 1.0) {
      // Armored top cap + glowing horizontal telemetry bar (proud by only 3.5cm)
      box(pal.titanium, cx, topY - 0.07, cz, fullW + 0.06, 0.12, fullD + 0.06);
      const alongX = fullW >= fullD;
      if (alongX) {
        for (const sz of [-1, 1]) {
          box(sectorGlow, cx, cy + fullH * 0.14, cz + sz * (hz + 0.035), fullW * 0.68, 0.08, 0.04);
        }
      } else {
        for (const sx of [-1, 1]) {
          box(sectorGlow, cx + sx * (hx + 0.035), cy + fullH * 0.14, cz, 0.04, 0.08, fullD * 0.68);
        }
      }
    }
  }

  // 3. Exterior Deep-Space Spectacle beyond the station perimeter (no fog attenuation on vista landmarks;
  // uses MeshStandardMaterial so static batching merges the entire vista cleanly)
  const vistaMat = (key: string, color: number, emissive = color, emissiveIntensity = 0.65) => {
    const m = stdMat(key, color, 0.42, 0.55, emissive, emissiveIntensity);
    m.fog = false;
    return m;
  };
  const hullVista = vistaMat("orb-vista-hull", 0x26334d, 0x1b2740, 0.55);
  const hullVistaLight = vistaMat("orb-vista-hull-lt", 0x45587a, 0x324466, 0.6);
  const solarVista = vistaMat("orb-vista-solar", 0x18346e, 0x163c8c, 0.72);
  const thrusterCyan = vistaMat("orb-vista-thruster", 0x5beeff, 0x4ce8fb, 1.9);
  const beaconPink = vistaMat("orb-vista-beacon", 0xff5983, 0xff4f7b, 1.8);
  const moonMat = vistaMat("orb-vista-moon", 0x8fa0c4, 0x5d6e94, 0.5);

  // Escort Vanguard Frigate cruising off starboard/north-east bow
  const fx = 148, fy = 54, fz = -158;
  box(hullVista, fx, fy, fz, 68, 9, 16, 0, -0.32, 0.05);
  box(hullVistaLight, fx - 14, fy + 6.5, fz - 2, 24, 5.5, 10, 0, -0.32, 0.05);
  box(hullVistaLight, fx + 22, fy, fz + 7, 26, 4.5, 28, 0, -0.32, 0.05);
  // Twin glowing ion drive nacelles
  box(thrusterCyan, fx - 35, fy + 1, fz - 11, 3, 4.5, 4.5, 0, -0.32, 0.05);
  box(thrusterCyan, fx - 33, fy + 1, fz - 4, 3, 4.5, 4.5, 0, -0.32, 0.05);
  box(beaconPink, fx - 12, fy + 10.2, fz - 2, 2.2, 1.4, 2.2, 0, -0.32, 0);

  // Exterior Station Solar Array Wings extending beyond East & West bays
  for (const sx of [-1, 1]) {
    const wx = sx * 146;
    box(hullVistaLight, wx, 18, 0, 44, 1.8, 2.2);
    for (const panelOff of [-14, 0, 14]) {
      for (const sz of [-1, 1]) {
        box(solarVista, wx + panelOff, 18, sz * 22, 10.5, 0.35, 36, 0.22 * sz, 0, 0);
        box(hullVistaLight, wx + panelOff, 18, sz * 22, 0.6, 0.5, 36.5, 0.22 * sz, 0, 0);
      }
    }
  }

  // Companion moons orbiting the looming gas giant
  const moonA = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 14), moonMat);
  place(moonA, -78, 86, -185);
  const moonB = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 12), hullVistaLight);
  place(moonB, 92, 48, -190);

  // Suppress unused warning on regions if empty while preserving signature symmetry
  if (regions.length < 0) box(hullVista, 0, 0, 0, 0.1, 0.1, 0.1);

  return statics;
}
