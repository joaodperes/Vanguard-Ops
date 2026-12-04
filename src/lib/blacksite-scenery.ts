import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapRegion } from "./map-blueprints";
import type { MapProp } from "./map-visuals";

/**
 * Blacksite: a red-lit underground detention and research stronghold.
 *
 * The palette is deliberately different from the orbital cyan/hull look — this
 * is stained cast concrete, olive drab steel, hazard chevrons and the emergency
 * red of the map's own palette. Every builder emits `MeshStandardMaterial`
 * only, so the whole static prop hierarchy can be merged into batched draw
 * calls by the engine.
 */
export const BLACKSITE_PROP_KINDS = [
  "cell_block",
  "vault_door",
  "cctv_mast",
  "server_blade",
  "evidence_shelf",
  "decon_shower",
  "pipe_collar",
] as const;

export type BlacksitePropKind = (typeof BLACKSITE_PROP_KINDS)[number];

const BLACKSITE_PROP_KIND_SET: ReadonlySet<string> = new Set(BLACKSITE_PROP_KINDS);

export function isBlacksitePropKind(kind: string): kind is BlacksitePropKind {
  return BLACKSITE_PROP_KIND_SET.has(kind);
}

function propSeed(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

const matCache = new Map<string, THREE.Material>();

function stdMat(
  key: string,
  color: number,
  roughness = 0.82,
  metalness = 0.16,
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
  mesh.castShadow = h >= 0.55;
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
  seg = 10,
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

function blacksitePalette(customHex?: string) {
  const accentHex = customHex ? Number.parseInt(customHex.replace("#", ""), 16) : 0xff6457;
  const accent = Number.isFinite(accentHex) ? accentHex : 0xff6457;
  return {
    concrete: stdMat("bs-concrete", 0x8c735f, 0.94, 0.05),
    concreteDark: stdMat("bs-concrete-dk", 0x5f4b3e, 0.96, 0.05),
    concreteLight: stdMat("bs-concrete-lt", 0xae977e, 0.9, 0.05),
    stain: stdMat("bs-stain", 0x4a3a30, 0.98, 0.02),
    steel: stdMat("bs-steel", 0x55606a, 0.5, 0.66),
    steelDark: stdMat("bs-steel-dk", 0x2d353c, 0.58, 0.6),
    olive: stdMat("bs-olive", 0x5a6150, 0.78, 0.22),
    gunmetal: stdMat("bs-gunmetal", 0x1d2227, 0.44, 0.74),
    chrome: stdMat("bs-chrome", 0xb0bcc6, 0.24, 0.9),
    hazard: stdMat("bs-hazard", accent, 0.46, 0.3, accent, 0.2),
    emergency: stdMat("bs-emergency", accent, 0.2, 0.08, accent, 1.7),
    warmGlow: stdMat("bs-warm", 0xffd9a8, 0.2, 0.05, 0xffb268, 1.5),
    screen: stdMat("bs-screen", 0x0d1a1a, 0.22, 0.4, 0x143b33, 0.55),
    greenLed: stdMat("bs-led-green", 0x5ce09a, 0.24, 0.1, 0x2fbb74, 1.5),
    amberLed: stdMat("bs-led-amber", 0xf4ba46, 0.24, 0.1, 0xe0952a, 1.45),
    rust: stdMat("bs-rust", 0x7c4526, 0.95, 0.1),
    paper: stdMat("bs-paper", 0xd8cfb4, 0.96, 0.02),
    wire: stdMat("bs-wire", 0x181c20, 0.7, 0.2),
  };
}

/** Build one authored Blacksite prop in local space. */
export function buildBlacksiteProp(group: THREE.Group, p: MapProp): void {
  const quarter = (((p.turns ?? 0) % 4) + 4) % 4;
  const worldW = p.w ?? 3;
  const worldD = p.d ?? 3;
  const w = quarter % 2 ? worldD : worldW;
  const d = quarter % 2 ? worldW : worldD;
  const h = p.h ?? 3.2;
  const pal = blacksitePalette(p.color);
  const seed = propSeed(p.x, p.z, 53);

  switch (p.kind as BlacksitePropKind) {
    case "cell_block": {
      // Detention cell unit: solid concrete shell with a barred front, a sliding
      // steel door, an observation slot and a caged ceiling lamp.
      const bodyH = h;
      addBox(group, pal.concreteDark, 0, 0.12, 0, w, 0.24, d);
      // Back and side walls
      addBox(group, pal.concrete, 0, bodyH * 0.5, -d * 0.44, w * 0.96, bodyH, 0.24);
      for (const sx of [-1, 1]) {
        addBox(group, pal.concrete, sx * w * 0.45, bodyH * 0.5, 0, 0.24, bodyH, d * 0.92);
      }
      // Roof with a rim
      addBox(group, pal.concreteLight, 0, bodyH + 0.08, 0, w, 0.16, d);
      addBox(group, pal.steelDark, 0, bodyH + 0.2, d * 0.44, w * 0.98, 0.12, 0.18);
      // Barred front: jambs, head and vertical bars
      const frontZ = d * 0.45;
      addBox(group, pal.steelDark, 0, bodyH * 0.5, frontZ, w * 0.1, bodyH, 0.14);
      addBox(group, pal.steelDark, w * 0.42, bodyH * 0.5, frontZ, w * 0.14, bodyH, 0.14);
      addBox(group, pal.steelDark, w * 0.14, bodyH - 0.2, frontZ, w * 0.62, 0.16, 0.14);
      const bars = Math.max(4, Math.round(w * 1.6));
      for (let i = 0; i < bars; i++) {
        const bx = -w * 0.26 + (i + 0.5) * ((w * 0.62) / bars);
        addBox(group, pal.olive, bx, bodyH * 0.52, frontZ, 0.075, bodyH * 0.86, 0.075);
      }
      // Horizontal cross rails on the bars
      for (const y of [0.7, bodyH * 0.5, bodyH * 0.82]) {
        addBox(group, pal.olive, w * 0.14, y, frontZ + 0.03, w * 0.62, 0.06, 0.05);
      }
      // Sliding steel door leaf, rolled back against the jamb
      addBox(group, pal.gunmetal, w * 0.26, bodyH * 0.46, frontZ + 0.1, w * 0.3, bodyH * 0.88, 0.09);
      addBox(group, pal.hazard, w * 0.26, bodyH * 0.62, frontZ + 0.16, w * 0.24, 0.1, 0.04);
      addBox(group, pal.steel, w * 0.15, bodyH * 0.42, frontZ + 0.17, 0.08, 0.3, 0.08);
      // Observation slot and caged lamp
      addBox(group, pal.gunmetal, -w * 0.16, bodyH * 0.7, frontZ + 0.02, w * 0.16, 0.16, 0.05);
      addBox(group, pal.warmGlow, 0, bodyH - 0.3, 0, w * 0.34, 0.07, d * 0.2);
      for (const sx of [-1, 1]) {
        addBox(group, pal.steel, sx * w * 0.17, bodyH - 0.3, 0, 0.03, 0.12, d * 0.24);
      }
      // Rust weeping from the bars and a small drain channel at the door
      addBox(group, pal.rust, 0, 0.34, frontZ + 0.1, w * 0.8, 0.1, 0.05);
      addBox(group, pal.steelDark, 0, 0.03, d * 0.5, w * 0.5, 0.06, 0.3);
      break;
    }

    case "vault_door": {
      // Blast / vault door frame: heavy cast jambs, a round locking wheel,
      // exposed bolt bosses, hazard chevrons and a status beacon.
      // The beacon sits on top of the frame, so the frame itself stays inside
      // the authored height and the whole model keeps its authored depth.
      const frameH = Math.max(2.2, h - 0.42);
      addBox(group, pal.concreteDark, 0, 0.1, 0, w, 0.2, d);
      for (const sx of [-1, 1]) {
        addBox(group, pal.concrete, sx * w * 0.44, frameH * 0.5, 0, w * 0.12, frameH, d * 0.9);
        addBox(group, pal.steelDark, sx * w * 0.38, frameH * 0.5, d * 0.44, w * 0.08, frameH * 0.94, 0.1);
      }
      addBox(group, pal.concrete, 0, frameH - 0.14, 0, w, 0.28, d * 0.9);
      addBox(group, pal.hazard, 0, frameH - 0.3, d * 0.45, w * 0.86, 0.16, 0.05);
      // The slab itself, recessed into the frame
      const slabW = w * 0.68;
      const slabH = frameH * 0.82;
      addBox(group, pal.steel, 0, slabH * 0.5 + 0.1, 0, slabW, slabH, 0.28);
      addBox(group, pal.steelDark, 0, slabH * 0.5 + 0.1, 0.16, slabW * 0.86, slabH * 0.86, 0.06);
      // Bolt bosses around the slab edge
      const bosses = 10;
      for (let i = 0; i < bosses; i++) {
        const a = (i / bosses) * Math.PI * 2;
        addCyl(
          group,
          pal.chrome,
          Math.cos(a) * slabW * 0.38,
          slabH * 0.5 + 0.1 + Math.sin(a) * slabH * 0.36,
          0.2,
          0.07,
          0.07,
          0.08,
          8,
          Math.PI / 2,
          0,
          0,
        );
      }
      // Locking wheel + spokes on the face
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(slabW * 0.26, 0.07, 8, 20), pal.chrome);
      wheel.position.set(0, slabH * 0.5 + 0.1, 0.2);
      group.add(wheel);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        addBox(group, pal.chrome, 0, slabH * 0.5 + 0.1, 0.2, slabW * 0.5, 0.06, 0.06, 0, 0, a);
      }
      addCyl(group, pal.gunmetal, 0, slabH * 0.5 + 0.1, 0.22, 0.14, 0.14, 0.1, 10, Math.PI / 2, 0, 0);
      // Keypad + intercom beside the frame
      addBox(group, pal.gunmetal, w * 0.3, 1.35, d * 0.42, 0.3, 0.42, 0.09);
      addBox(group, pal.screen, w * 0.3, 1.42, d * 0.44, 0.2, 0.16, 0.04);
      for (let i = 0; i < 6; i++) {
        addBox(group, pal.greenLed, w * 0.3 - 0.06 + (i % 3) * 0.06, 1.26 + Math.floor(i / 3) * 0.08, d * 0.44, 0.03, 0.03, 0.02);
      }
      // Status beacon above the frame + floor marking
      addCyl(group, pal.emergency, 0, frameH + 0.2, 0, 0.1, 0.13, 0.2, 8);
      addBox(group, pal.hazard, 0, 0.22, d * 0.42, w * 0.9, 0.04, 0.4);
      break;
    }

    case "cctv_mast": {
      // Camera mast: bolted base, slim pole, junction box, pan-tilt head with two
      // cameras, IR illuminators and a wiring drop.
      // Leave headroom for the camera head and antenna whip inside the authored height.
      const poleH = Math.max(2.0, h * 0.78);
      addBox(group, pal.concreteDark, 0, 0.14, 0, Math.min(w, 1.2), 0.28, Math.min(d, 1.2));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addCyl(group, pal.chrome, sx * 0.16, 0.3, sz * 0.16, 0.035, 0.035, 0.06, 6);
      }
      addCyl(group, pal.steel, 0, poleH * 0.5 + 0.24, 0, 0.075, 0.1, poleH, 8);
      // Junction box and cable drop
      addBox(group, pal.gunmetal, 0, poleH * 0.55, 0.12, 0.26, 0.42, 0.16);
      addBox(group, pal.greenLed, 0.06, poleH * 0.58, 0.21, 0.05, 0.05, 0.02);
      addBox(group, pal.wire, 0.06, poleH * 0.28, 0.16, 0.035, poleH * 0.5, 0.035);
      // Pan-tilt head
      const headY = poleH + 0.16;
      addBox(group, pal.steelDark, 0, headY, 0, 0.34, 0.18, 0.34);
      addBox(group, pal.steel, 0, headY + 0.16, 0, 0.5, 0.1, 0.12);
      // Cameras: body, lens hood, IR ring
      for (const sx of [-1, 1]) {
        addBox(group, pal.olive, sx * 0.2, headY + 0.24, 0, 0.24, 0.18, 0.4);
        addCyl(group, pal.gunmetal, sx * 0.2, headY + 0.24, 0.2, 0.07, 0.09, 0.16, 10, Math.PI / 2, 0, 0);
        addBox(group, pal.gunmetal, sx * 0.2, headY + 0.34, 0.24, 0.2, 0.04, 0.2, 0.2, 0, 0);
        addCyl(group, pal.emergency, sx * 0.2 + 0.07, headY + 0.24, 0.14, 0.025, 0.025, 0.03, 6, Math.PI / 2, 0, 0);
      }
      // Small antenna whip
      addCyl(group, pal.steel, 0.16, headY + 0.42, -0.1, 0.02, 0.014, 0.9, 6);
      addBox(group, pal.hazard, 0, poleH * 0.86, 0, 0.2, 0.1, 0.2);
      break;
    }

    case "server_blade": {
      // Comms / server cabinet rack row: perforated doors, drive bays, status LED
      // strips, cable spaghetti at the rear and a raised anti-static floor.
      const rackH = h;
      addBox(group, pal.steelDark, 0, 0.05, 0, w, 0.1, d);
      const bays = Math.max(2, Math.round(w / 1.1));
      for (let b = 0; b < bays; b++) {
        const bx = -w * 0.5 + (b + 0.5) * (w / bays);
        addBox(group, pal.gunmetal, bx, rackH * 0.5 + 0.1, 0, w / bays - 0.08, rackH, d * 0.9);
        // Perforated front door: horizontal louvres + status LEDs
        for (let i = 0; i < 6; i++) {
          addBox(group, pal.steelDark, bx, 0.4 + i * (rackH * 0.14), d * 0.45 + 0.02, w / bays - 0.2, 0.05, 0.03);
        }
        addBox(group, pal.screen, bx, rackH * 0.72, d * 0.46, w / bays - 0.3, 0.2, 0.02);
        for (let i = 0; i < 3; i++) {
          addBox(group, (b + i) % 2 ? pal.greenLed : pal.amberLed, bx - 0.12 + i * 0.12, rackH * 0.62, d * 0.47, 0.04, 0.04, 0.02);
        }
        // Rear cable bundle + exhaust fan
        addBox(group, pal.wire, bx, rackH * 0.42, -d * 0.46, 0.06, rackH * 0.6, 0.05);
        addCyl(group, pal.steelDark, bx, rackH * 0.3, -d * 0.45, w / (bays * 2.6), w / (bays * 2.6), 0.03, 10, Math.PI / 2, 0, 0);
      }
      // Top cable tray and a manhole-free cable ladder
      addBox(group, pal.steel, 0, rackH + 0.16, 0, w * 1.04, 0.09, d * 0.7);
      for (let i = 0; i < bays + 1; i++) {
        addBox(group, pal.steel, -w * 0.5 + i * (w / bays), rackH + 0.22, 0, 0.05, 0.1, d * 0.7);
      }
      addBox(group, pal.hazard, 0, rackH + 0.06, d * 0.44, w * 0.9, 0.06, 0.1);
      break;
    }

    case "evidence_shelf": {
      // Evidence / archives shelving: uprights, four shelves of tagged document
      // boxes, an inventory clipboard and a caged work light above.
      const shelfH = h;
      const levels = 4;
      // Sink the uprights to the floor: the physics body sits on the ground.
      const y0 = 0;
      for (const sx of [-1, 1]) {
        addBox(group, pal.olive, sx * w * 0.46, shelfH * 0.5 + y0, 0, 0.1, shelfH, d * 0.9);
      }
      for (const sz of [-1, 1]) {
        for (const sx of [-1, 1]) {
          addBox(group, pal.olive, sx * w * 0.46, shelfH * 0.5 + y0, sz * d * (0.42 - 0.1), 0.08, shelfH, 0.09);
        }
      }
      for (let l = 0; l < levels; l++) {
        const ly = 0.12 + l * ((shelfH - 0.3) / (levels - 1 || 1));
        addBox(group, pal.steelDark, 0, ly, 0, w * 0.92, 0.06, d * 0.82);
        addBox(group, pal.hazard, 0, ly - 0.06, d * 0.42, w * 0.9, 0.05, 0.04);
        // Boxes on this shelf, deterministic widths and varied fills
        let bx = -w * 0.4;
        let k = 0;
        while (bx < w * 0.34) {
          const bw = 0.34 + ((seed + k * 0.37) % 0.4);
          const bh = 0.22 + ((seed * 3 + k) % 0.16);
          addBox(group, k % 3 === 0 ? pal.concreteLight : pal.paper, bx + bw / 2, ly + bh / 2 + 0.03, sz5(seed, k),
            bw - 0.04, bh, d * (0.5 + ((seed + k) % 0.2)));
          // Evidence tag
          addBox(group, pal.emergency, bx + bw / 2, ly + bh * 0.62, d * 0.28, 0.05, 0.09, 0.02);
          bx += bw + 0.05;
          k++;
        }
      }
      // Clipboard hanging off the shelf post
      addBox(group, pal.olive, w * 0.3, shelfH * 0.42, d * 0.46, 0.26, 0.36, 0.03);
      addBox(group, pal.paper, w * 0.3, shelfH * 0.44, d * 0.48, 0.2, 0.26, 0.01);
      // Cage lamp
      addBox(group, pal.warmGlow, 0, shelfH + 0.12, 0, w * 0.4, 0.05, d * 0.3);
      for (const sx of [-1, 1]) addBox(group, pal.steel, sx * w * 0.2, shelfH + 0.12, 0, 0.03, 0.16, d * 0.34);
      break;
    }

    case "decon_shower": {
      // Decontamination stall: tiled plinth, chrome riser, twin nozzle heads,
      // curtain rails and a drain grate.
      const stallH = Math.max(2.4, h);
      addBox(group, pal.concreteLight, 0, 0.1, 0, w, 0.2, d);
      addBox(group, pal.steelDark, 0, 0.02, 0, w * 0.6, 0.06, d * 0.6);
      for (let i = 0; i < 4; i++) {
        addBox(group, pal.chrome, -w * 0.24 + i * (w * 0.16), 0.08, 0, 0.04, 0.04, d * 0.55);
      }
      // Back panel + riser pipe
      addBox(group, pal.concrete, 0, stallH * 0.5, -d * 0.42, w * 0.94, stallH, 0.14);
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.concreteLight, 0, 0.4 + i * (stallH * 0.18), -d * 0.34, w * 0.84, 0.04, 0.02);
      }
      addCyl(group, pal.chrome, 0, stallH * 0.5, -d * 0.32, 0.06, 0.06, stallH * 0.9, 8);
      addBox(group, pal.chrome, 0, stallH * 0.86, -d * 0.16, 0.1, 0.1, 0.34);
      // Twin high-volume shower heads
      for (const sx of [-1, 1]) {
        addCyl(group, pal.chrome, sx * w * 0.22, stallH * 0.8, -d * 0.06, 0.16, 0.2, 0.07, 10, 0.2, 0, 0);
        addCyl(group, pal.steel, sx * w * 0.22, stallH * 0.83, -d * 0.06, 0.12, 0.12, 0.03, 8);
      }
      // Curtain rail + hazard floor marking
      addBox(group, pal.steel, 0, stallH - 0.06, 0, w * 0.96, 0.08, 0.08);
      addBox(group, pal.hazard, 0, 0.22, d * 0.42, w * 0.9, 0.03, 0.3);
      // Wall-mounted control valve + emergency pull
      addBox(group, pal.gunmetal, w * 0.34, 1.35, -d * 0.34, 0.3, 0.28, 0.14);
      addBox(group, pal.greenLed, w * 0.34, 1.4, -d * 0.42, 0.12, 0.06, 0.03);
      addBox(group, pal.emergency, -w * 0.34, 1.6, -d * 0.34, 0.16, 0.16, 0.06);
      break;
    }

    case "pipe_collar": {
      // Conduit run: a cluster of lagged supply pipes bracketed off a cast
      // pedestal, with valve wheels, hazard bands and condensation drips.
      const runH = Math.max(1.2, Math.min(h, 2.6));
      addBox(group, pal.concreteDark, 0, 0.16, 0, Math.min(w, 2.4), 0.32, Math.min(d, 1.6));
      const pipes: [number, number, number, THREE.Material][] = [
        [-1, 0.95, 0.16, pal.steel],
        [-1, 1.3, 0.13, pal.olive],
        [1, 1.1, 0.2, pal.rust],
      ];
      for (const [offset, py, radius, mat] of pipes) {
        addCyl(group, mat, offset * w * 0.12, py, 0, radius, radius, w * 0.78, 10, 0, 0, Math.PI / 2);
        // Flange collars at both ends
        for (const sx of [-1, 1]) {
          addCyl(group, pal.steelDark, offset * w * 0.12 + sx * w * 0.34, py, 0, radius * 1.3, radius * 1.3, 0.08, 10, 0, 0, Math.PI / 2);
        }
      }
      // Bracket frames + valve wheel
      for (const sx of [-1, 1]) {
        addBox(group, pal.steelDark, sx * w * 0.36, runH * 0.55, 0, 0.12, runH * 1.1, d * 0.7);
        addBox(group, pal.steel, sx * w * 0.36, runH * 0.55, d * 0.34, 0.1, 0.1, d * 0.4);
      }
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), pal.emergency);
      wheel.position.set(w * 0.14, runH * 0.86, 0.16);
      group.add(wheel);
      for (let i = 0; i < 3; i++) {
        addBox(group, pal.emergency, w * 0.14, runH * 0.86, 0.16, 0.36, 0.035, 0.035, 0, 0, (i / 3) * Math.PI);
      }
      // Hazard bands along the run and drip stains beneath
      addBox(group, pal.hazard, 0, runH * 0.72, 0, w * 0.7, 0.08, 0.06);
      addBox(group, pal.stain, 0, 0.3, d * 0.2, w * 0.5, 0.06, 0.22);
      break;
    }
  }
}

/** Small helper: deterministic per-box lateral placement inside the shelf. */
function sz5(seed: number, k: number): number {
  return ((seed * (k + 1) * 3.7) % 1 - 0.5) * 0.16;
}

/** Deterministic, non-colliding interior dressing for Blacksite.
 *
 * The stronghold is built from interlocking rooms: corridor emergency
 * luminaires and pipe runs above head height, cable trays, floor hazard
 * lining, doorway hazard frames, cell signage on the authored walls, and a
 * faint red bounce light in the central vault. Nothing here is solid.
 */
export function buildBlacksiteInteriorDressing(
  scene: THREE.Scene,
  cover: readonly CoverBox[],
  regions: readonly MapRegion[] = [],
): THREE.Mesh[] {
  const pal = blacksitePalette();
  const statics: THREE.Mesh[] = [];

  const place = (mesh: THREE.Mesh, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    mesh.position.set(x, y, z);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    mesh.receiveShadow = true;
    scene.add(mesh);
    statics.push(mesh);
    return mesh;
  };
  const box = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) =>
    place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, rx, ry, rz);
  const cyl = (mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 8, rx = 0, ry = 0, rz = 0) =>
    place(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat), x, y, z, rx, ry, rz);

  // ---- 1. Wall dressing: conduit runs, cable trays, emergency luminaires and
  // cell-number stencils on every tall interior wall. Trims stay proud of the
  // authored surface by a few centimetres so they never z-fight or add volume.
  let dressed = 0;
  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    if ((c.kind ?? "cover") !== "cover") continue;
    if (c.material !== "concrete" && c.material !== "reinforced") continue;
    if (c.ballisticId) continue;
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const fullW = hx * 2;
    const fullH = hy * 2;
    const fullD = hz * 2;
    const topY = cy + hy;
    if (fullH < 2.6 || fullH > 12) continue;
    if (Math.max(fullW, fullD) < 2.2 || Math.max(fullW, fullD) > 46) continue;
    if (dressed >= 46) break;
    dressed++;
    const alongX = fullW >= fullD;
    const seed = propSeed(cx, cz, 71);

    // Surface normal: dress the face that looks toward the arena centre.
    const nx = cx === 0 ? 0 : cx < 0 ? 1 : -1;
    const nz = cz === 0 ? 0 : cz < 0 ? 1 : -1;
    const ox = alongX ? 0 : nx * (hx + 0.05);
    const oz = alongX ? nz * (hz + 0.05) : 0;

    // Conduit + cable tray at two heights
    for (const [frac, radius] of [[0.62, 0.07], [0.78, 0.05]] as const) {
      const y = cy + fullH * (frac - 0.5);
      if (alongX) {
        cyl(pal.steel, cx, y, cz + oz, radius, fullW * 0.9, 6, 0, 0, Math.PI / 2);
      } else {
        cyl(pal.steel, cx + ox, y, cz, radius, fullD * 0.9, 6, Math.PI / 2, 0, 0);
      }
    }
    // Perforated cable tray
    if (alongX) {
      box(pal.steelDark, cx, cy + fullH * 0.22, cz + oz, fullW * 0.86, 0.07, 0.34);
      for (let i = 0; i < Math.floor(fullW * 0.86 / 0.7); i++) {
        box(pal.steel, cx - fullW * 0.41 + i * 0.7, cy + fullH * 0.22 + 0.07, cz + oz, 0.06, 0.06, 0.34);
      }
    } else {
      box(pal.steelDark, cx + ox, cy + fullH * 0.22, cz, 0.34, 0.07, fullD * 0.86);
      for (let i = 0; i < Math.floor(fullD * 0.86 / 0.7); i++) {
        box(pal.steel, cx + ox, cy + fullH * 0.22 + 0.07, cz - fullD * 0.41 + i * 0.7, 0.34, 0.06, 0.06);
      }
    }
    // Emergency luminaire with a cage and a status LED
    const lampY = Math.min(topY - 0.45, cy + fullH * 0.44);
    if (alongX) {
      box(pal.gunmetal, cx, lampY, cz + oz, 0.5, 0.2, 0.14);
      box(pal.emergency, cx, lampY, cz + oz + 0.02, 0.4, 0.1, 0.12);
      for (const sx of [-1, 1]) box(pal.steel, cx + sx * 0.24, lampY, cz + oz, 0.04, 0.24, 0.16);
    } else {
      box(pal.gunmetal, cx + ox, lampY, cz, 0.14, 0.2, 0.5);
      box(pal.emergency, cx + ox + 0.02, lampY, cz, 0.12, 0.1, 0.4);
      for (const sz of [-1, 1]) box(pal.steel, cx + ox, lampY, cz + sz * 0.24, 0.16, 0.24, 0.04);
    }
    // Stencilled cell number / hazard placard
    if (seed > 0.35) {
      const placardMat = seed > 0.7 ? pal.hazard : pal.emergency;
      if (alongX) {
        box(placardMat, cx + (seed - 0.5) * fullW * 0.5, cy + fullH * 0.08, cz + oz, 0.46, 0.3, 0.03);
      } else {
        box(placardMat, cx + ox, cy + fullH * 0.08, cz + (seed - 0.5) * fullD * 0.5, 0.03, 0.3, 0.46);
      }
    }
    // Rust weeping down from the tray
    if (seed > 0.62) {
      const len = Math.min(fullH * 0.3, 0.9);
      if (alongX) box(pal.stain, cx + (seed - 0.5) * fullW * 0.6, cy + fullH * 0.22 - len * 0.5, cz + oz, 0.1, len, 0.02);
      else box(pal.stain, cx + ox, cy + fullH * 0.22 - len * 0.5, cz + (seed - 0.5) * fullD * 0.6, 0.02, len, 0.1);
    }
  }

  // ---- 2. Overhead ducting: a main supply trunk down the central spine with
  // take-off droppers, and transverse runs across the flanking rooms.
  const halfSpan = Math.max(
    46,
    ...regions.map((r) => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2)),
  );
  const trunkY = 8.6;
  box(pal.steel, 0, trunkY, 0, Math.min(halfSpan * 1.6, 96), 0.9, 1.1);
  box(pal.olive, 0, trunkY - 0.52, 0, Math.min(halfSpan * 1.6, 96), 0.14, 0.5);
  for (let x = -Math.min(44, halfSpan - 6); x <= Math.min(44, halfSpan - 6); x += 11) {
    cyl(pal.steelDark, x, trunkY, 0, 1, 1, 10, 0, 0, Math.PI / 2);
    cyl(pal.steelDark, x, trunkY, 0, 0.78, 0.16, 10, 0, 0, Math.PI / 2);
    // Dropper with a grille
    box(pal.steel, x, trunkY - 1.2, 0.3, 0.5, 1.5, 0.5);
    box(pal.steelDark, x, trunkY - 1.96, 0.3, 0.66, 0.1, 0.66);
  }
  for (const sx of [-1, 1]) {
    box(pal.steel, sx * 26, trunkY - 0.4, 0, 1.0, 0.8, Math.min(halfSpan * 1.4, 74));
    for (let z = -20; z <= 20; z += 10) {
      box(pal.steelDark, sx * 26, trunkY - 0.9, z, 1.2, 0.16, 0.3);
    }
  }
  // Hangers from the ceiling
  for (let x = -44; x <= 44; x += 8) {
    box(pal.steelDark, x, trunkY + 0.62, 0, 0.08, 0.36, 0.08);
  }

  // ---- 3. Central vault bounce light and the floor hazard lining around the
  // reactor well / vault ring.
  cyl(pal.emergency, 0, 0.05, 0, 5.6, 0.03, 28);
  cyl(pal.steelDark, 0, 0.09, 0, 5.2, 0.03, 28);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(pal.hazard, Math.cos(a) * 6.2, 0.06, Math.sin(a) * 6.2, 1.2, 0.03, 0.3, 0, -a, 0);
  }

  return statics;
}
