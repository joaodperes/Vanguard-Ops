import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapRegion } from "./map-blueprints";
import type { MapProp } from "./map-visuals";

/**
 * Whiteout Depot: an alpine freight terminus buried in snow.
 *
 * Every prop builder here is deliberately built from `MeshStandardMaterial`
 * only, so the engine can merge the whole static prop hierarchy into a handful
 * of draw calls (`batchStaticPropMeshes`) without losing a single part. Nothing
 * in this module creates colliders: authoritative collision stays in
 * `propColliders` (map-visuals) and the authored blueprint.
 */
export const WHITEOUT_PROP_KINDS = [
  "rail_signal",
  "snow_shed",
  "freight_car",
  "ice_block",
  "plow_blade",
  "buffer_stop",
  "signal_gantry",
] as const;

export type WhiteoutPropKind = (typeof WHITEOUT_PROP_KINDS)[number];

const WHITEOUT_PROP_KIND_SET: ReadonlySet<string> = new Set(WHITEOUT_PROP_KINDS);

export function isWhiteoutPropKind(kind: string): kind is WhiteoutPropKind {
  return WHITEOUT_PROP_KIND_SET.has(kind);
}

/** Deterministic [0,1) so frost, drift and rust patterns never reshuffle. */
function propSeed(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

const matCache = new Map<string, THREE.Material>();

function stdMat(
  key: string,
  color: number,
  roughness = 0.86,
  metalness = 0.08,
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

/** Weathered alpine rail furniture: galvanised steel, oxide paint, timber and
 *  the blue-white snow/ice that ties every prop to the map's palette. */
function whiteoutPalette(customHex?: string) {
  const accentHex = customHex ? Number.parseInt(customHex.replace("#", ""), 16) : 0xf6c56b;
  const accent = Number.isFinite(accentHex) ? accentHex : 0xf6c56b;
  return {
    snow: stdMat("wh-snow", 0xe7f0f5, 0.72, 0.02, 0x2a3a44, 0.08),
    snowShade: stdMat("wh-snow-dk", 0xc2d2dd, 0.8, 0.02),
    ice: stdMat("wh-ice", 0x9fc8dc, 0.24, 0.18, 0x1d4a63, 0.22),
    iceDeep: stdMat("wh-ice-deep", 0x517f9b, 0.3, 0.22, 0x123246, 0.16),
    steel: stdMat("wh-steel", 0x6d7c88, 0.46, 0.68),
    steelDark: stdMat("wh-steel-dk", 0x39434c, 0.52, 0.62),
    galvanised: stdMat("wh-galv", 0x9aa9b4, 0.38, 0.72),
    rust: stdMat("wh-rust", 0x8a4a2c, 0.94, 0.12),
    oxideRed: stdMat("wh-oxide", 0x8e4c3f, 0.78, 0.18),
    teal: stdMat("wh-teal", 0x446975, 0.7, 0.24),
    timber: stdMat("wh-timber", 0x6d5238, 0.94, 0.02),
    timberDark: stdMat("wh-timber-dk", 0x4a3624, 0.96, 0.02),
    black: stdMat("wh-black", 0x20272d, 0.66, 0.2),
    hazard: stdMat("wh-hazard", accent, 0.48, 0.24, accent, 0.16),
    redLens: stdMat("wh-lens-red", 0xd8422f, 0.28, 0.1, 0xd83b26, 1.5),
    amberLens: stdMat("wh-lens-amber", 0xf0b13c, 0.28, 0.1, 0xe89a24, 1.4),
    greenLens: stdMat("wh-lens-green", 0x53d18b, 0.28, 0.1, 0x2ea86a, 1.3),
    lampGlow: stdMat("wh-lamp", 0xffe6bd, 0.18, 0.05, 0xffc078, 1.6),
  };
}

/** Frost cap that hugs a box top without a coplanar face. */
function frostCap(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, d: number, depth = 0.07) {
  return addBox(parent, mat, x, y + depth / 2, z, w, depth, d);
}

/** Snow drift: a low, wide, slightly rotated wedge that reads as wind-blown. */
function drift(parent: THREE.Object3D, mat: THREE.Material, x: number, z: number, w: number, d: number, h = 0.42, ry = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 5), mat);
  m.scale.set(w / 2, h / 2, d / 2);
  m.position.set(x, h * 0.3, z);
  if (ry) m.rotation.y = ry;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Build one authored Whiteout Depot prop in local space. */
export function buildWhiteoutProp(group: THREE.Group, p: MapProp): void {
  const quarter = (((p.turns ?? 0) % 4) + 4) % 4;
  const worldW = p.w ?? 3;
  const worldD = p.d ?? 3;
  const w = quarter % 2 ? worldD : worldW;
  const d = quarter % 2 ? worldW : worldD;
  const h = p.h ?? 4;
  const pal = whiteoutPalette(p.color);
  const seed = propSeed(p.x, p.z, 37);

  switch (p.kind as WhiteoutPropKind) {
    case "rail_signal": {
      // Concrete footing, striped mast, three-lens head with hoods, rung ladder
      // up the back of the mast and a snow cap on the head.
      const footH = 0.42;
      addBox(group, pal.steelDark, 0, footH / 2, 0, Math.min(w, 1.6), footH, Math.min(d, 1.6));
      addBox(group, pal.galvanised, 0, footH + 0.06, 0, Math.min(w, 1.2) * 0.82, 0.1, Math.min(d, 1.2) * 0.82);
      const mastH = Math.max(1.6, h - 1.35);
      addCyl(group, pal.galvanised, 0, footH + mastH / 2, 0, 0.12, 0.15, mastH, 8);
      // Rungs up the mast's rear face
      for (let i = 0; i < 6; i++) {
        addBox(group, pal.steel, 0, footH + 0.35 + i * (mastH * 0.15), -0.14, 0.34, 0.05, 0.05);
      }
      // Signal head with three hooded lenses
      const headY = footH + mastH - 0.12;
      addBox(group, pal.black, 0, headY, 0, 0.62, Math.max(0.9, h * 0.3), 0.34);
      const lens = [pal.redLens, pal.amberLens, pal.greenLens];
      for (let i = 0; i < 3; i++) {
        const ly = headY + Math.max(0.9, h * 0.3) * (0.3 - i * 0.3);
        addCyl(group, lens[i], 0, ly, 0.19, 0.13, 0.13, 0.07, 10, Math.PI / 2, 0, 0);
        // Hood over each lens
        addBox(group, pal.black, 0, ly + 0.15, 0.24, 0.34, 0.05, 0.2, -0.22, 0, 0);
      }
      // Number plate / identification board
      addBox(group, pal.hazard, 0, headY + Math.max(0.9, h * 0.3) * 0.5 + 0.16, 0, 0.52, 0.14, 0.06);
      frostCap(group, pal.snow, 0, headY + Math.max(0.9, h * 0.3) * 0.5 + 0.24, 0, 0.56, 0.24);
      // Cable duct foot run
      addBox(group, pal.steelDark, 0, 0.16, -0.34, 0.18, 0.3, 0.7);
      drift(group, pal.snow, seed > 0.5 ? 0.28 : -0.28, 0.3, 1.0, 0.8, 0.34, seed * 2);
      break;
    }

    case "snow_shed": {
      // Timber snow shed: gabled plank roof shedding to both eaves, braced side
      // walls, a wide rail-side opening and a heavy drift banked on the windward
      // face.
      const wallH = h * 0.62;
      const halfW = w / 2;
      const halfD = d / 2;
      // Footing plinth
      addBox(group, pal.steelDark, 0, 0.14, 0, w * 0.98, 0.28, d * 0.96);
      // Side walls (leave the two track faces open)
      for (const sx of [-1, 1]) {
        addBox(group, pal.timber, sx * (halfW - 0.16), 0.28 + wallH * 0.5, 0, 0.3, wallH, d * 0.92);
        // Horizontal girt boards
        for (let i = 0; i < 3; i++) {
          addBox(group, pal.timberDark, sx * (halfW - 0.02), 0.55 + i * (wallH * 0.3), 0, 0.1, 0.16, d * 0.9);
        }
        // Diagonal knee braces under the eaves
        for (const sz of [-1, 1]) {
          addBox(group, pal.timberDark, sx * (halfW - 0.4), 0.28 + wallH * 0.78, sz * (halfD - 0.5), 0.14, wallH * 0.3, 0.14, 0, 0, sx * 0.7);
        }
      }
      // Rear wall closes one end
      addBox(group, pal.timber, 0, 0.28 + wallH * 0.5, -halfD + 0.18, w * 0.9, wallH, 0.28);
      addBox(group, pal.timberDark, 0, 1.05, -halfD + 0.35, 1.5, 1.5, 0.1);
      // Gabled roof: two plank pitches meeting at a ridge
      const pitch = Math.atan2(h * 0.42, halfW);
      for (const sx of [-1, 1]) {
        const slab = addBox(group, pal.timberDark, sx * halfW * 0.5, 0.28 + wallH + h * 0.19, 0, halfW * 1.08, 0.18, d * 1.06, 0, 0, sx * pitch);
        slab.receiveShadow = true;
        // Snow load on the pitch
        const snowSlab = addBox(group, pal.snow, sx * halfW * 0.5, 0.28 + wallH + h * 0.19 + 0.15, 0, halfW * 1.06, 0.12, d * 1.04, 0, 0, sx * pitch);
        snowSlab.castShadow = false;
      }
      // Ridge beam + gable rafters
      addBox(group, pal.timber, 0, 0.28 + wallH + h * 0.4, 0, 0.2, 0.24, d * 1.08);
      for (const sz of [-1, 1]) {
        for (const sx of [-1, 1]) {
          addBox(group, pal.timber, sx * halfW * 0.55, 0.28 + wallH + h * 0.1, sz * (halfD - 0.1), halfW * 0.6, 0.14, 0.16);
        }
      }
      // Icicles hanging from the eaves
      for (let i = 0; i < 5; i++) {
        const ix = -halfW + 0.5 + i * ((w - 1) / 4);
        addCyl(group, pal.ice, ix, 0.28 + wallH - 0.05, halfD, 0.01, 0.05, 0.22 + (i % 3) * 0.1, 5);
      }
      drift(group, pal.snow, -halfW * 0.42, halfD * 0.42, w * 0.5, d * 0.5, 0.5, 0.4);
      break;
    }

    case "freight_car": {
      // Boxcar: oxide-red body with vertical panel ribs, roof walkway, end ladders,
      // brake wheel, freight doors, rust runs, bogeys and snow on the roof.
      const bodyH = h * 0.72;
      const baseY = 0.62;
      const halfLen = w / 2;
      // Bogeys and wheels
      for (const sx of [-0.3, 0.3]) {
        addBox(group, pal.black, sx * w, 0.5, 0, w * 0.16, 0.28, d * 0.78);
        for (const cx of [-0.28, 0.28]) {
          for (const sz of [-1, 1]) {
            addCyl(group, pal.steelDark, sx * w + cx * w * 0.16, 0.34, sz * d * 0.34, 0.34, 0.34, 0.16, 12, Math.PI / 2, 0, 0);
          }
        }
      }
      // Underframe and centre sill
      addBox(group, pal.steelDark, 0, baseY, 0, w * 0.96, 0.24, d * 0.6);
      // Body shell
      addBox(group, pal.oxideRed, 0, baseY + bodyH * 0.5, 0, w * 0.98, bodyH, d * 0.9);
      // Vertical panel ribs on both long faces
      const ribs = Math.max(4, Math.round(w / 1.1));
      for (let i = 0; i < ribs; i++) {
        const rx = -halfLen * 0.9 + (i + 0.5) * ((w * 0.9) / ribs);
        for (const sz of [-1, 1]) {
          addBox(group, pal.oxideRed, rx, baseY + bodyH * 0.5, sz * (d * 0.45 + 0.02), 0.1, bodyH * 0.94, 0.05);
        }
      }
      // Freight door leaves with locking bars
      for (const sz of [-1, 1]) {
        addBox(group, pal.teal, 0, baseY + bodyH * 0.5, sz * (d * 0.45 + 0.07), w * 0.34, bodyH * 0.82, 0.06);
        for (const bx of [-w * 0.12, w * 0.12]) {
          addBox(group, pal.steel, bx, baseY + bodyH * 0.5, sz * (d * 0.45 + 0.11), 0.05, bodyH * 0.8, 0.05);
          addBox(group, pal.steel, bx, baseY + bodyH * 0.34, sz * (d * 0.45 + 0.14), 0.26, 0.05, 0.05);
        }
      }
      // Top and bottom chords
      for (const y of [baseY + 0.12, baseY + bodyH - 0.08]) {
        for (const sz of [-1, 1]) addBox(group, pal.rust, 0, y, sz * (d * 0.45 + 0.03), w * 0.98, 0.14, 0.06);
      }
      // Rust runs bleeding down the flanks
      for (let i = 0; i < 3; i++) {
        const rx = (seed - 0.5) * w * 0.7 + i * 1.2 - 1.2;
        addBox(group, pal.rust, rx, baseY + bodyH * 0.68, d * 0.45 + 0.04, 0.12 + (i % 2) * 0.05, bodyH * 0.34, 0.02);
      }
      // Roof walkway and running board
      addBox(group, pal.steelDark, 0, baseY + bodyH + 0.04, 0, w * 0.9, 0.08, d * 0.22);
      for (let i = 0; i < 4; i++) {
        addBox(group, pal.timberDark, -w * 0.3 + i * (w * 0.2), baseY + bodyH + 0.12, 0, 0.7, 0.06, d * 0.5);
      }
      frostCap(group, pal.snow, 0, baseY + bodyH + 0.08, 0, w * 0.96, d * 0.86, 0.09);
      addBox(group, pal.snowShade, 0, baseY + bodyH + 0.17, 0, w * 0.94, 0.05, d * 0.6);
      // End ladders and brake wheel
      for (const sx of [-1, 1]) {
        addBox(group, pal.steel, sx * (w * 0.46), baseY + bodyH * 0.5, d * 0.2, 0.08, bodyH, 0.08);
        addBox(group, pal.steel, sx * (w * 0.46), baseY + bodyH * 0.5, -d * 0.2, 0.08, bodyH, 0.08);
        for (let i = 0; i < 7; i++) {
          addBox(group, pal.steel, sx * (w * 0.46), baseY + 0.3 + i * (bodyH * 0.13), 0, 0.06, 0.05, d * 0.42);
        }
      }
      const brake = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 6, 14), pal.steelDark);
      brake.position.set(w * 0.46, baseY + bodyH - 0.35, 0);
      brake.rotation.y = Math.PI / 2;
      group.add(brake);
      // Hazard placard on both flanks
      for (const sz of [-1, 1]) {
        addBox(group, pal.hazard, w * 0.32, baseY + bodyH * 0.66, sz * (d * 0.45 + 0.05), 0.44, 0.3, 0.04);
      }
      break;
    }

    case "ice_block": {
      // Glacial ice cluster: stacked faceted ice chunks with frost dusting and a
      // translucent-looking blue core that reads at a distance.
      const chunks = 5;
      const base = Math.min(w, d, h * 1.2) * 0.72;
      for (let i = 0; i < chunks; i++) {
        const a = seed * 6.28 + i * 1.42;
        const r = i === 0 ? 0 : (0.25 + (i % 3) * 0.14) * base;
        const size = (i === 0 ? 0.26 : 0.12 + (i % 3) * 0.04) * base;
        const mat = i === 0 ? pal.ice : i % 2 ? pal.iceDeep : pal.snowShade;
        const chunk = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), mat);
        chunk.position.set(Math.cos(a) * r, size * 0.95, Math.sin(a) * r);
        chunk.rotation.set(seed * 3 + i, a, seed * 2);
        chunk.castShadow = true;
        chunk.receiveShadow = true;
        group.add(chunk);
      }
      // Frost cap on the tallest chunk
      addBox(group, pal.snow, 0, Math.min(w, d) * 0.52 * 0.62 + Math.min(w, d) * 0.26, 0, Math.min(w, d) * 0.34, 0.06, Math.min(w, d) * 0.3, 0, seed * 3, 0);
      // Meltwater pool ring at the base
      addCyl(group, pal.iceDeep, 0, 0.03, 0, Math.min(w, d) * 0.34, Math.min(w, d) * 0.38, 0.05, 12);
      drift(group, pal.snow, seed > 0.5 ? w * 0.14 : -w * 0.14, d * 0.14, w * 0.42, d * 0.34, 0.26, seed * 3);
      break;
    }

    case "plow_blade": {
      // Track snowplow: wedge blade with hazard chevrons over a ballast block,
      // hydraulic rams and a drift piled against the blade.
      const bodyH = h * 0.62;
      addBox(group, pal.steelDark, 0, 0.22, 0, w * 0.92, 0.44, d * 0.9);
      addBox(group, pal.hazard, 0, 0.5, 0, w * 0.86, 0.12, d * 0.86);
      // Wedge blade, angled forward and slightly swept
      const blade = addBox(group, pal.oxideRed, 0, bodyH * 0.7, d * 0.1, w * 0.94, bodyH, 0.22, -0.42, 0, 0);
      blade.castShadow = true;
      // Chevrron bands on the blade face
      for (let i = 0; i < 4; i++) {
        const bx = -w * 0.33 + i * (w * 0.22);
        addBox(group, pal.hazard, bx, bodyH * 0.7, d * 0.1 + 0.14, w * 0.14, bodyH * 0.82, 0.05, -0.42, 0, 0.42);
      }
      // Cutting edge and side wings
      addBox(group, pal.steel, 0, 0.62, d * 0.36, w * 0.98, 0.16, 0.24, -0.42, 0, 0);
      for (const sx of [-1, 1]) {
        addBox(group, pal.steelDark, sx * w * 0.47, bodyH * 0.55, -d * 0.2, 0.16, bodyH * 0.8, d * 0.5);
        // Hydraulic ram from the ballast block to the blade
        addCyl(group, pal.galvanised, sx * w * 0.28, bodyH * 0.42, d * 0.12, 0.06, 0.06, bodyH * 0.6, 6, -0.7, 0, 0);
      }
      // Beacon on the rear frame
      addBox(group, pal.steelDark, 0, bodyH + 0.18, -d * 0.28, 0.16, 0.36, 0.16);
      addCyl(group, pal.amberLens, 0, bodyH + 0.42, -d * 0.28, 0.1, 0.12, 0.18, 8);
      drift(group, pal.snow, 0, d * 0.3, w * 0.9, d * 0.45, 0.55, 0);
      addBox(group, pal.snow, 0, bodyH * 0.45, d * 0.24, w * 0.5, 0.1, 0.3, -0.42, 0, 0);
      break;
    }

    case "buffer_stop": {
      // Track buffer stop: two heavy posts with coil springs, a red/white striped
      // crossbeam and the rail ends running under it.
      const beamY = Math.max(0.9, h * 0.58);
      for (const sx of [-1, 1]) {
        addBox(group, pal.steelDark, sx * w * 0.34, 0.16, 0, w * 0.22, 0.32, d * 0.9);
        addBox(group, pal.steel, sx * w * 0.34, beamY * 0.55, 0, 0.24, beamY * 1.1, 0.3);
        // Coil spring stack facing the track
        for (let i = 0; i < 4; i++) {
          addCyl(group, pal.galvanised, sx * w * 0.34, beamY * 0.45 + i * 0.13, d * 0.22, 0.16, 0.16, 0.06, 10, Math.PI / 2, 0, 0);
        }
        // Buffer head
        addCyl(group, pal.rust, sx * w * 0.34, beamY * 0.45, d * 0.34, 0.2, 0.22, 0.16, 12, Math.PI / 2, 0, 0);
      }
      addBox(group, pal.hazard, 0, beamY, 0, w * 0.94, 0.34, 0.34);
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.steel, -w * 0.38 + i * (w * 0.19), beamY, 0.19, w * 0.1, 0.36, 0.04);
      }
      // Rails continuing under the stop
      for (const sx of [-1, 1]) {
        addBox(group, pal.steel, sx * w * 0.16, 0.09, 0, 0.14, 0.14, d * 1.1);
        addBox(group, pal.steel, sx * w * 0.16, 0.18, 0, 0.09, 0.06, d * 1.1);
      }
      // Warning beacon and snow
      addCyl(group, pal.redLens, 0, beamY + 0.28, 0, 0.1, 0.12, 0.16, 8);
      frostCap(group, pal.snow, 0, beamY + 0.17, -0.2, w * 0.9, 0.5, 0.06);
      drift(group, pal.snow, 0, -d * 0.34, w * 0.9, d * 0.5, 0.3, 0);
      break;
    }

    case "signal_gantry": {
      // Overhead signal gantry: two lattice legs, a Warren truss beam and
      // hooded signal heads + floodlights hung over the tracks. The centre stays
      // open, matching the walk-through collision shape.
      const legH = Math.max(3.4, h);
      const legX = w * 0.42;
      const span = w;
      for (const sx of [-1, 1]) {
        // Lattice legs (four chords + cross bracing)
        for (const cx of [-0.22, 0.22]) {
          for (const cz of [-0.22, 0.22]) {
            addBox(group, pal.galvanised, sx * legX + cx, legH / 2, cz, 0.1, legH, 0.1);
          }
        }
        for (let i = 0; i < 7; i++) {
          const y = 0.4 + i * (legH / 7);
          addBox(group, pal.galvanised, sx * legX, y, 0.22, 0.42, 0.06, 0.06);
          addBox(group, pal.galvanised, sx * legX, y, -0.22, 0.42, 0.06, 0.06);
          addBox(group, pal.galvanised, sx * legX + 0.22, y, 0, 0.06, 0.06, 0.42);
          addBox(group, pal.galvanised, sx * legX - 0.22, y, 0, 0.06, 0.06, 0.42);
          if (i < 6) {
            addBox(group, pal.steel, sx * legX, y + legH / 14, 0.22, 0.05, legH / 7, 0.05, 0, 0, 0.7);
            addBox(group, pal.steel, sx * legX, y + legH / 14, -0.22, 0.05, legH / 7, 0.05, 0, 0, -0.7);
          }
        }
        // Concrete pad + snow collar
        addBox(group, pal.steelDark, sx * legX, 0.14, 0, 0.86, 0.28, 0.86);
        addBox(group, pal.snow, sx * legX, 0.3, 0, 0.92, 0.05, 0.92);
      }
      // Truss beam across the span (top and bottom chords + zig-zag web)
      const beamY = legH - 0.5;
      for (const y of [beamY, beamY - 0.95]) {
        addBox(group, pal.galvanised, 0, y, 0.2, span * 0.92, 0.12, 0.12);
        addBox(group, pal.galvanised, 0, y, -0.2, span * 0.92, 0.12, 0.12);
      }
      const webs = Math.max(4, Math.round(span / 1.4));
      for (let i = 0; i < webs; i++) {
        const bx = -span * 0.44 + i * ((span * 0.88) / webs) + (span * 0.44) / webs;
        addBox(group, pal.steel, bx, beamY - 0.48, 0.2, 0.075, 1.0, 0.075, 0, 0, i % 2 ? 0.5 : -0.5);
        addBox(group, pal.steel, bx, beamY - 0.48, -0.2, 0.075, 1.0, 0.075, 0, 0, i % 2 ? 0.5 : -0.5);
      }
      // Walkway plate on the beam
      addBox(group, pal.steelDark, 0, beamY + 0.12, 0, span * 0.9, 0.06, 0.78);
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.galvanised, -span * 0.4 + i * (span * 0.2), beamY + 0.4, 0.36, 0.06, 0.6, 0.06);
        addBox(group, pal.galvanised, -span * 0.4 + i * (span * 0.2), beamY + 0.4, -0.36, 0.06, 0.6, 0.06);
      }
      addBox(group, pal.galvanised, 0, beamY + 0.7, 0.36, span * 0.88, 0.05, 0.05);
      // Hanging signal heads and work lights
      const heads = Math.max(2, Math.round(span / 4));
      for (let i = 0; i < heads; i++) {
        const hx = -span * 0.32 + (i + 0.5) * ((span * 0.64) / heads);
        addBox(group, pal.steel, hx, beamY - 1.15, 0, 0.08, 0.4, 0.08);
        addBox(group, pal.black, hx, beamY - 1.55, 0.24, 0.34, 0.72, 0.26);
        for (let lens = 0; lens < 3; lens++) {
          const lensMat = lens === 0 ? pal.redLens : lens === 1 ? pal.amberLens : pal.greenLens;
          addCyl(group, lensMat, hx, beamY - 1.32 - lens * 0.22, 0.38, 0.085, 0.085, 0.06, 8, Math.PI / 2, 0, 0);
        }
        if (i % 2 === 0) {
          addBox(group, pal.lampGlow, hx, beamY - 1.05, -0.28, 0.3, 0.06, 0.2);
        }
      }
      // Cable tray along the beam
      addBox(group, pal.steelDark, 0, beamY + 0.3, -0.34, span * 0.9, 0.1, 0.16);
      frostCap(group, pal.snow, 0, beamY + 0.18, 0, span * 0.9, 0.7, 0.06);
      break;
    }
  }
}

/** Deterministic, non-colliding alpine rail dressing for Whiteout Depot.
 *
 * Catenary masts march down the track corridor, contact wire spans between
 * them, platform lamps and signal boxes sit inside the authored platform
 * footprints, snow caps dress the flat roofs of the sheds and tram shelters,
 * and a glaciated ridge closes the horizon beyond the playable ring.
 */
export function buildWhiteoutRailDressing(
  scene: THREE.Scene,
  cover: readonly CoverBox[],
  regions: readonly MapRegion[] = [],
): THREE.Mesh[] {
  const pal = whiteoutPalette();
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

  const halfSpan = Math.max(
    120,
    ...regions.map((r) => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2)),
  );

  // ---- 1. Catenary masts + contact wire down the two outbound track corridors.
  // The authored track pair sits at z = -46 (rails at -49.5 / -42.5); the masts
  // stand outside the rails so the running lines stay clear.
  for (let x = -Math.min(120, halfSpan - 8); x <= Math.min(120, halfSpan - 8); x += 24) {
    for (const sz of [-1, 1]) {
      const mz = -46 + sz * 6.6;
      box(pal.steelDark, x, 0.2, mz, 0.9, 0.4, 0.9);
      box(pal.galvanised, x, 3.3, mz, 0.34, 6.2, 0.34);
      // Cantilever arm reaching over the track
      box(pal.galvanised, x, 6.15, mz - sz * 3.1, 0.18, 0.18, 6.3);
      box(pal.steel, x, 5.55, mz - sz * 4.5, 0.12, 1.2, 0.12, sz * 0.55, 0, 0);
      // Registration arm + insulator stack
      box(pal.galvanised, x, 4.75, mz - sz * 6.1, 0.1, 1.9, 0.12);
      for (let i = 0; i < 3; i++) cyl(pal.ice, x, 5.9 + i * 0.16, mz - sz * 6.1, 0.11, 0.13, 8);
      // Snow cap on the footing
      box(pal.snow, x, 0.42, mz, 0.94, 0.06, 0.94);
    }
    // Contact wire spans (thin, unlit steel) between the arms
    for (const sz of [-1, 1]) {
      box(pal.steel, x + 12, 4.68, -46 + sz * 6.6 - sz * 6.1, 24.2, 0.05, 0.05);
    }
  }

  // ---- 2. Track-end signal boxes and switch heaters beside the running lines.
  for (const sx of [-1, 1]) {
    const bx = sx * 26;
    box(pal.steelDark, bx, 0.7, -56.4, 1.5, 1.4, 1.1);
    box(pal.hazard, bx, 1.42, -56.4, 1.56, 0.12, 1.16);
    box(pal.snow, bx, 1.51, -56.4, 1.6, 0.06, 1.2);
    cyl(pal.redLens, bx + 0.5, 1.72, -56.4, 0.09, 0.16, 8);
  }

  // ---- 3. Platform canopy columns and hanging lamps inside the authored
  // platform footprints, plus snow guards on the shed roofs.
  let canopies = 0;
  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    const kind = c.kind ?? "cover";
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const topY = cy + hy;
    // Flat sheet-metal roofs and canopies get a thin snow load + drip edge.
    if (kind === "cover" && c.material === "sheet_metal" && hx * 2 >= 2 && hz * 2 >= 2 && hy * 2 <= 2.2) {
      box(pal.snow, cx, topY + 0.045, cz, hx * 2 * 0.94, 0.09, hz * 2 * 0.94);
      if (canopies < 14) {
        box(pal.snowShade, cx, topY + 0.1, cz + hz * 0.9, hx * 2 * 0.8, 0.05, 0.22);
        canopies++;
      }
      continue;
    }
    // Concrete snow-break walls get a wind-scoured cap and a drift at the foot.
    if (kind === "cover" && (c.material === "concrete" || c.material === "reinforced") &&
        hy * 2 >= 3 && hy * 2 <= 7.5 && Math.max(hx, hz) * 2 <= 30 && Math.max(hx, hz) * 2 >= 2.5) {
      box(pal.snow, cx, topY + 0.05, cz, hx * 2 + 0.12, 0.1, hz * 2 + 0.12);
      continue;
    }
  }

  // Platform lamp masts along the central concourse (z = 0) between the sheds.
  for (const x of [-72, -48, -24, 24, 48, 72]) {
    box(pal.steelDark, x, 0.2, 0, 0.7, 0.4, 0.7);
    box(pal.galvanised, x, 2.6, 0, 0.22, 5.2, 0.22);
    box(pal.steelDark, x, 5.05, 0, 1.5, 0.16, 0.3);
    for (const sx of [-1, 1]) box(pal.lampGlow, x + sx * 0.55, 4.92, 0, 0.5, 0.08, 0.22);
    box(pal.snow, x, 5.2, 0, 1.54, 0.06, 0.36);
  }

  // ---- 4. Distant glaciated ridge line beyond the playable ring: static, fog
  // attenuated silhouettes that give Whiteout Depot an alpine horizon.
  const ridges: [number, number, number, number][] = [
    [0, -238, 96, 78],
    [-186, -206, 74, 62],
    [184, -212, 82, 68],
    [-244, 40, 68, 54],
    [248, 62, 72, 58],
    [-150, 236, 80, 60],
    [158, 244, 86, 64],
  ];
  for (const [rx, rz, rw, rh] of ridges) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rw / 2, rh, 5), pal.iceDeep);
    place(peak, rx, rh / 2 - 6, rz, 0, rx * 0.011, 0);
    const capHeight = rh * 0.34;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rw * 0.026, capHeight, 5), pal.snow);
    place(cap, rx, rh - 6 - capHeight / 2 + 0.4, rz, 0, rx * 0.011, 0);
  }

  return statics;
}
