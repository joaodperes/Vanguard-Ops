import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapRegion } from "./map-blueprints";
import type { MapProp } from "./map-visuals";

/**
 * Floodgate: a concrete hydroelectric dam complex.
 *
 * The map already owns water, spillway and breach visuals in
 * `floodgate-scenery.ts`; this module supplies the *plant* around it —
 * turbine housings, draft tubes, penstocks, switchgear, cranes, spillway
 * crest gates, warning klaxons, flood-lit railings and the aerial choreography
 * that makes the dam read as a working power station.
 *
 * Every builder emits `MeshStandardMaterial` only so the engine can merge the
 * whole static prop hierarchy into batched draw calls.
 */
export const FLOODGATE_PROP_KINDS = [
  "turbine_housing",
  "penstock",
  "draft_tube",
  "spillway_gate",
  "switchgear",
  "maintenance_crane",
  "flood_siren",
] as const;

export type FloodgatePropKind = (typeof FLOODGATE_PROP_KINDS)[number];

const FLOODGATE_PROP_KIND_SET: ReadonlySet<string> = new Set(FLOODGATE_PROP_KINDS);

export function isFloodgatePropKind(kind: string): kind is FloodgatePropKind {
  return FLOODGATE_PROP_KIND_SET.has(kind);
}

function propSeed(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

const matCache = new Map<string, THREE.Material>();

function stdMat(
  key: string,
  color: number,
  roughness = 0.8,
  metalness = 0.24,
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

function floodgatePalette(customHex?: string) {
  const accentHex = customHex ? Number.parseInt(customHex.replace("#", ""), 16) : 0x69cce0;
  const accent = Number.isFinite(accentHex) ? accentHex : 0x69cce0;
  return {
    concrete: stdMat("fg-concrete", 0x536973, 0.94, 0.06),
    concreteDark: stdMat("fg-concrete-dk", 0x3a4b53, 0.96, 0.05),
    concreteLight: stdMat("fg-concrete-lt", 0x71858f, 0.9, 0.06),
    water: stdMat("fg-water", 0x2b8fa9, 0.28, 0.2, 0x14637d, 0.34),
    waterFoam: stdMat("fg-foam", 0xb7f4ff, 0.22, 0.08, 0x77dbea, 0.7),
    steel: stdMat("fg-steel", 0x62727c, 0.5, 0.62),
    steelDark: stdMat("fg-steel-dk", 0x323d45, 0.58, 0.58),
    paintedTeal: stdMat("fg-teal", 0x2f8a92, 0.62, 0.34),
    turbineYellow: stdMat("fg-turbine-yellow", 0xd9a12a, 0.5, 0.3),
    serviceOrange: stdMat("fg-service", 0xe08a3c, 0.58, 0.24),
    hazard: stdMat("fg-hazard", accent, 0.46, 0.26, accent, 0.18),
    safetyYellow: stdMat("fg-safety", 0xf4d15e, 0.54, 0.2, 0xf4d15e, 0.12),
    copper: stdMat("fg-copper", 0xb87333, 0.42, 0.68),
    rust: stdMat("fg-rust", 0x7d4a2a, 0.95, 0.1),
    porcelain: stdMat("fg-porcelain", 0xdfe8ea, 0.3, 0.12),
    glowWarm: stdMat("fg-glow", 0xffe2b0, 0.18, 0.05, 0xffc376, 1.5),
    glowRed: stdMat("fg-glow-red", 0xff5b4a, 0.22, 0.08, 0xff4130, 1.7),
    glowCyan: stdMat("fg-glow-cyan", 0x6fe6f5, 0.2, 0.06, 0x37c6df, 1.5),
    moss: stdMat("fg-moss", 0x456b46, 0.96, 0.02),
    stain: stdMat("fg-stain", 0x2d3d43, 0.98, 0.02),
  };
}

/** Build one authored Floodgate prop in local space. */
export function buildFloodgateProp(group: THREE.Group, p: MapProp): void {
  const quarter = (((p.turns ?? 0) % 4) + 4) % 4;
  const worldW = p.w ?? 3;
  const worldD = p.d ?? 3;
  const w = quarter % 2 ? worldD : worldW;
  const d = quarter % 2 ? worldW : worldD;
  const h = p.h ?? 4;
  const pal = floodgatePalette(p.color);
  const seed = propSeed(p.x, p.z, 83);

  switch (p.kind as FloodgatePropKind) {
    case "turbine_housing": {
      // Vertical Francis turbine housing: a round draft cone under a spiral
      // casing, a bolted generator barrel with inspection hatches, an oil head
      // and the shaft top with a service railing.
      addCyl(group, pal.concreteDark, 0, 0.16, 0, Math.min(w, d) * 0.5, Math.min(w, d) * 0.54, 0.32, 20);
      // Scroll case (volute) with inlet flange
      addCyl(group, pal.paintedTeal, 0, 0.72, 0, Math.min(w, d) * 0.44, Math.min(w, d) * 0.48, h * 0.24, 20);
      const scroll = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.34, Math.min(w, d) * 0.09, 8, 22), pal.paintedTeal);
      scroll.position.set(0, 0.95, 0);
      scroll.rotation.x = Math.PI / 2;
      group.add(scroll);
      addCyl(group, pal.steel, -Math.min(w, d) * 0.5, 0.95, 0, Math.min(w, d) * 0.1, Math.min(w, d) * 0.12, Math.min(w, d) * 0.2, 12, 0, 0, Math.PI / 2);
      // Generator barrel
      const barrelH = h * 0.5;
      const barrelY = h * 0.24 + 0.32 + barrelH * 0.5;
      addCyl(group, pal.steel, 0, barrelY, 0, Math.min(w, d) * 0.36, Math.min(w, d) * 0.38, barrelH, 20);
      // Bolt rings and circumferential bands
      for (const f of [0.18, 0.5, 0.82]) {
        addCyl(group, pal.steelDark, 0, barrelY - barrelH * 0.5 + barrelH * f, 0, Math.min(w, d) * 0.39, Math.min(w, d) * 0.39, 0.09, 20);
      }
      const bolts = 14;
      for (let i = 0; i < bolts; i++) {
        const a = (i / bolts) * Math.PI * 2;
        const r = Math.min(w, d) * 0.37;
        addCyl(group, pal.copper, Math.cos(a) * r, barrelY - barrelH * 0.5 + 0.06, Math.sin(a) * r, 0.05, 0.05, 0.1, 6);
      }
      // Inspection hatches and cooling jacket ribs on the front face
      for (const sx of [-1, 1]) {
        addBox(group, pal.paintedTeal, sx * Math.min(w, d) * 0.2, barrelY, Math.min(w, d) * 0.36, 0.42, 0.54, 0.08);
        addBox(group, pal.steelDark, sx * Math.min(w, d) * 0.2, barrelY + 0.12, Math.min(w, d) * 0.41, 0.3, 0.08, 0.03);
      }
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.steelDark, 0, barrelY - barrelH * 0.28 + i * (barrelH * 0.14), Math.min(w, d) * 0.39, 0.5, 0.05, 0.08);
      }
      // Oil head, thrust bearing and shaft top
      const topY = barrelY + barrelH * 0.5;
      addCyl(group, pal.turbineYellow, 0, topY + 0.16, 0, Math.min(w, d) * 0.22, Math.min(w, d) * 0.26, 0.32, 14);
      addCyl(group, pal.steel, 0, topY + 0.42, 0, 0.11, 0.11, h * 0.16, 10);
      addCyl(group, pal.copper, 0, topY + 0.42 + h * 0.16, 0, 0.2, 0.24, 0.14, 10);
      // Service railing around the top deck
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = Math.min(w, d) * 0.42;
        addCyl(group, pal.safetyYellow, Math.cos(a) * r, topY + 0.45, Math.sin(a) * r, 0.035, 0.035, 0.9, 6);
      }
      addCyl(group, pal.safetyYellow, 0, topY + 0.9, 0, Math.min(w, d) * 0.44, Math.min(w, d) * 0.44, 0.06, 20);
      // Station plate + water stain at the base
      addBox(group, pal.hazard, 0, 0.5, Math.min(w, d) * 0.45, 0.6, 0.26, 0.04);
      addBox(group, pal.stain, 0, 0.1, Math.min(w, d) * 0.5, Math.min(w, d) * 0.7, 0.06, 0.3);
      addBox(group, pal.moss, Math.min(w, d) * 0.3, 0.34, Math.min(w, d) * 0.34, 0.5, 0.05, 0.4);
      break;
    }

    case "penstock": {
      // Inclined steel penstock: a lagged high-pressure pipe on saddle supports
      // with expansion joints, drain valve, and a protective trashrack screen.
      const len = Math.max(w, d);
      const alongX = w >= d;
      const radius = Math.max(0.42, Math.min(w, d) * 0.26);
      // A cylinder is built along +Y: rotate about Z to lay it along X, about X
      // to lay it along Z, so the pipe always follows the authored long side.
      const axisRx = alongX ? 0 : Math.PI / 2;
      const axisRz = alongX ? Math.PI / 2 : 0;
      const pipeY = h * 0.62;
      // Pipe body (slightly tapering toward the turbine)
      addCyl(group, pal.paintedTeal, 0, pipeY, 0, radius * 0.92, radius, len * 0.9, 16, axisRx, 0, axisRz);
      // Band joints
      for (const f of [-0.3, 0, 0.3]) {
        const off = f * len * 0.9;
        addCyl(
          group,
          pal.steelDark,
          alongX ? off : 0,
          pipeY,
          alongX ? 0 : off,
          radius * 1.12,
          radius * 1.12,
          0.14,
          16,
          axisRx,
          0,
          axisRz,
        );
      }
      // Saddle supports under the pipe
      for (const f of [-0.32, 0, 0.32]) {
        const off = f * len * 0.9;
        const sx = alongX ? off : 0;
        const sz = alongX ? 0 : off;
        addBox(group, pal.steel, sx, pipeY * 0.5, sz, alongX ? 0.32 : radius * 2.2, pipeY, alongX ? radius * 2.2 : 0.32);
        addBox(group, pal.concreteDark, sx, 0.12, sz, alongX ? 0.9 : radius * 2.6, 0.24, alongX ? radius * 2.6 : 0.9);
        // Pipe clamp over the top of the saddle
        const clamp = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.05, 6, 16, Math.PI), pal.steelDark);
        clamp.position.set(sx, pipeY, sz);
        clamp.rotation.y = alongX ? 0 : Math.PI / 2;
        group.add(clamp);
      }
      // Trashrack screen inlet at the lower end
      const inletX = alongX ? -len * 0.47 : 0;
      const inletZ = alongX ? 0 : -len * 0.47;
      addBox(group, pal.steel, inletX, pipeY, inletZ, alongX ? 0.14 : radius * 2.2, radius * 2.2, alongX ? radius * 2.2 : 0.14);
      for (let i = 0; i < 6; i++) {
        const t = -radius + (i / 5) * radius * 2;
        addBox(group, pal.steelDark, inletX + (alongX ? 0.1 : t), pipeY, inletZ + (alongX ? t : 0.1),
          alongX ? 0.05 : 0.05, radius * 1.9, alongX ? 0.05 : 0.05);
      }
      // Drain valve with hand-wheel
      const vx = alongX ? len * 0.2 : 0;
      const vz = alongX ? 0 : len * 0.2;
      addCyl(group, pal.serviceOrange, vx, pipeY - radius - 0.16, vz, 0.12, 0.12, 0.42, 8);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), pal.glowRed);
      wheel.position.set(vx, pipeY - radius - 0.42, vz);
      wheel.rotation.x = Math.PI / 2;
      group.add(wheel);
      // Pressure gauge and hazard band on the pipe face
      addCyl(group, pal.porcelain, alongX ? -len * 0.1 : 0, pipeY + radius * 0.5, alongX ? radius * 0.5 : 0, 0.12, 0.12, 0.05, 10);
      addBox(group, pal.hazard, 0, pipeY, alongX ? radius + 0.02 : 0, alongX ? len * 0.5 : 0.06, 0.16, alongX ? 0.06 : radius * 2);
      addBox(group, pal.stain, 0, 0.06, 0, alongX ? len * 0.4 : radius * 1.6, 0.04, alongX ? radius * 1.6 : len * 0.4);
      break;
    }

    case "draft_tube": {
      // Draft tube outlet: a flared concrete bell-mouth discharging into the
      // tailrace, with a steel liner, guide vanes and a permanent boil.
      const bellH = Math.max(1.4, h * 0.8);
      addBox(group, pal.concreteDark, 0, 0.14, 0, w * 0.98, 0.28, d * 0.98);
      addBox(group, pal.concrete, 0, bellH * 0.5, 0, w * 0.86, bellH, d * 0.86);
      // Flared mouth facing local +z
      addCyl(group, pal.concreteLight, 0, bellH * 0.42, d * 0.28, Math.min(w, d) * 0.42, Math.min(w, d) * 0.3, 0.3, 18, Math.PI / 2, 0, 0);
      addCyl(group, pal.steel, 0, bellH * 0.42, d * 0.36, Math.min(w, d) * 0.34, Math.min(w, d) * 0.34, 0.12, 18, Math.PI / 2, 0, 0);
      addCyl(group, pal.water, 0, bellH * 0.42, d * 0.38, Math.min(w, d) * 0.3, Math.min(w, d) * 0.3, 0.06, 18, Math.PI / 2, 0, 0);
      // Guide vanes inside the mouth
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        addBox(group, pal.steelDark, Math.sin(a) * Math.min(w, d) * 0.3, bellH * 0.42 + Math.cos(a) * Math.min(w, d) * 0.3, d * 0.33,
          0.07, 0.07, 0.4, 0, 0, a);
      }
      // Tailrace boil and foam sheets
      addCyl(group, pal.waterFoam, 0, 0.16, d * 0.32, Math.min(w, d) * 0.3, Math.min(w, d) * 0.34, 0.06, 16);
      for (let i = 0; i < 4; i++) {
        addBox(group, pal.waterFoam, (i - 1.5) * w * 0.18, 0.09, d * 0.36, w * 0.12, 0.03, d * 0.18);
      }
      // Access ladder up the side + perched inspection hatch
      for (const sx of [-1, 1]) {
        addBox(group, pal.steel, sx * w * 0.4, bellH * 0.5, -d * 0.34, 0.07, bellH, 0.07);
      }
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.steel, 0, 0.4 + i * (bellH * 0.16), -d * 0.34, w * 0.8, 0.05, 0.05);
      }
      addBox(group, pal.hazard, 0, bellH - 0.12, d * 0.44, w * 0.7, 0.14, 0.05);
      addBox(group, pal.moss, -w * 0.3, 0.3, -d * 0.2, w * 0.34, 0.06, d * 0.3);
      break;
    }

    case "spillway_gate": {
      // Radial (Tainter) crest gate: a curved skinplate on a trunnion with
      // lifting hoist, side seals, stoplog slots, and a service walkway on top.
      const gateH = Math.max(1.8, h * 0.78);
      const gateW = w;
      for (const sx of [-1, 1]) {
        // Gate pier / trunnion tower
        addBox(group, pal.concrete, sx * gateW * 0.46, gateH * 0.55, 0, gateW * 0.12, gateH * 1.1, d * 0.92);
        addBox(group, pal.concreteLight, sx * gateW * 0.46, gateH * 1.1 + 0.1, 0, gateW * 0.14, 0.16, d * 0.96);
        // Trunnion bearing and arm
        addCyl(group, pal.steelDark, sx * gateW * 0.38, gateH * 0.62, 0, 0.16, 0.16, 0.24, 10, Math.PI / 2, 0, 0);
      }
      // Curved skinplate approximated by three pitched steel panels
      for (let i = 0; i < 3; i++) {
        const frac = i / 3;
        const py = 0.4 + frac * gateH * 0.78;
        const pz = -frac * d * 0.16;
        const panel = addBox(group, pal.steel, 0, py, pz, gateW * 0.84, gateH * 0.3, 0.14, 0.24, 0, 0);
        panel.receiveShadow = true;
        // Stiffener ribs across each panel
        for (let r = 0; r < 4; r++) {
          addBox(group, pal.steelDark, -gateW * 0.32 + r * (gateW * 0.21), py, pz - 0.1, 0.1, gateH * 0.28, 0.08, 0.24, 0, 0);
        }
      }
      // Radial arms to the trunnion
      for (const sx of [-1, 1]) {
        addBox(group, pal.steelDark, sx * gateW * 0.2, gateH * 0.6, d * 0.2, gateW * 0.4, 0.16, 0.16);
      }
      // Hoist gantry and cable
      addBox(group, pal.serviceOrange, 0, gateH * 1.22, 0, gateW * 0.9, 0.14, 0.4);
      for (const sx of [-1, 1]) {
        addBox(group, pal.serviceOrange, sx * gateW * 0.36, gateH * 1.12, 0, 0.14, 0.34, 0.3);
        addBox(group, pal.steel, sx * gateW * 0.24, gateH * 0.86, 0, 0.05, gateH * 0.5, 0.05);
      }
      // Side seals + stoplog slots
      for (const sx of [-1, 1]) {
        addBox(group, pal.rust, sx * gateW * 0.42, gateH * 0.5, 0, 0.08, gateH, d * 0.5);
        for (let i = 0; i < 3; i++) {
          addBox(group, pal.steelDark, sx * gateW * 0.4, 0.3 + i * 0.34, -d * 0.42, 0.16, 0.1, 0.16);
        }
      }
      // Water sheet peeling under the gate
      addBox(group, pal.water, 0, 0.22, d * 0.28, gateW * 0.8, 0.34, d * 0.24);
      addBox(group, pal.waterFoam, 0, 0.42, d * 0.46, gateW * 0.76, 0.06, d * 0.16);
      // Hazard walkway strip and beacon
      addBox(group, pal.hazard, 0, gateH * 1.3, d * 0.22, gateW * 0.86, 0.06, 0.12);
      addCyl(group, pal.glowRed, gateW * 0.3, gateH * 1.38, 0, 0.09, 0.11, 0.18, 8);
      break;
    }

    case "switchgear": {
      // Outdoor switchgear bay: concrete plinth, steel kiosk with louvres,
      // porcelain insulators, busbar and a step-down transformer beside it.
      const kioskH = h * 0.66;
      addBox(group, pal.concreteDark, 0, 0.14, 0, w, 0.28, d);
      addBox(group, pal.steel, 0, kioskH * 0.5 + 0.28, 0, w * 0.9, kioskH, d * 0.84);
      addBox(group, pal.serviceOrange, 0, kioskH * 0.5 + 0.28, d * 0.43, w * 0.92, 0.16, 0.06);
      // Louvre panels on both flanks
      for (const sz of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          addBox(group, pal.steelDark, -w * 0.18 + i * (w * 0.12), kioskH * 0.5 + 0.35, sz * (d * 0.42 + 0.02), w * 0.1, kioskH * 0.5, 0.04);
        }
      }
      // Door with status panel and warning placard
      addBox(group, pal.steelDark, w * 0.22, kioskH * 0.5 + 0.28, d * 0.43, w * 0.3, kioskH * 0.78, 0.05);
      addBox(group, pal.glowCyan, w * 0.22, kioskH * 0.64, d * 0.46, 0.14, 0.08, 0.02);
      addBox(group, pal.hazard, w * 0.22, kioskH * 0.34, d * 0.46, 0.22, 0.16, 0.02);
      addBox(group, pal.steel, w * 0.36, kioskH * 0.42, d * 0.48, 0.05, 0.2, 0.05);
      // Porcelain insulator stacks and busbar on the roof
      const topY = kioskH + 0.28;
      for (let i = 0; i < 3; i++) {
        const ix = -w * 0.24 + i * (w * 0.24);
        for (let lvl = 0; lvl < 4; lvl++) {
          addCyl(group, pal.porcelain, ix, topY + 0.14 + lvl * 0.16, 0, 0.1 - lvl * 0.008, 0.11 - lvl * 0.008, 0.08, 10);
        }
        addCyl(group, pal.copper, ix, topY + 0.78, 0, 0.035, 0.035, 0.2, 8);
      }
      addBox(group, pal.copper, 0, topY + 0.94, 0, w * 0.62, 0.06, 0.06);
      // Transformer radiator bank alongside
      addBox(group, pal.paintedTeal, -w * 0.28, (topY + 0.4) * 0.5 + 0.2, -d * 0.16, w * 0.34, kioskH * 0.9, d * 0.5);
      for (let i = 0; i < 5; i++) {
        addBox(group, pal.steelDark, -w * 0.44, 0.6 + i * (kioskH * 0.14), -d * 0.16, 0.05, kioskH * 0.08, d * 0.42);
      }
      // Cables dropping from the busbar to the ground
      for (const sx of [-0.3, 0, 0.3]) {
        addCyl(group, pal.steelDark, sx * w, topY * 0.5, d * 0.34, 0.035, 0.035, topY, 6);
      }
      // Warning sign, gravel base and a stray cable coil
      addBox(group, pal.safetyYellow, 0, 1.1, d * 0.46, 0.3, 0.3, 0.03);
      addBox(group, pal.stain, 0, 0.3, d * 0.4, w * 0.8, 0.04, d * 0.24);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 14), pal.steelDark);
      coil.position.set(w * 0.36, 0.36, d * 0.28);
      coil.rotation.x = Math.PI / 2;
      group.add(coil);
      break;
    }

    case "maintenance_crane": {
      // Overhead travelling crane: a gantry beam on two end trucks, a hoist
      // trolley with hook block, drag chain, control pendant and rail stops.
      const span = Math.max(w, d);
      const alongX = w >= d;
      const beamH = Math.max(2.6, h);
      const truckY = beamH * 0.72;
      const put = (along: number, across: number, y: number, lw: number, lh: number, ld: number, mat: THREE.Material, rx = 0, ry = 0, rz = 0) =>
        alongX
          ? addBox(group, mat, along, y, across, lw, lh, ld, rx, ry, rz)
          : addBox(group, mat, across, y, along, ld, lh, lw, rx, ry, rz);
      // Runway legs down to the floor, then the end trucks on top of them
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, pal.turbineYellow, alongX ? sx * span * 0.42 : sz * d * 0.26, truckY * 0.5,
            alongX ? sz * d * 0.26 : sx * span * 0.42, 0.26, truckY, 0.26);
          addBox(group, pal.concreteDark, alongX ? sx * span * 0.42 : sz * d * 0.26, 0.12,
            alongX ? sz * d * 0.26 : sx * span * 0.42, 0.6, 0.24, 0.6);
        }
        // Diagonal bracing between the leg pair
        addBox(group, pal.steel, alongX ? sx * span * 0.42 : 0, truckY * 0.45,
          alongX ? 0 : sx * span * 0.42, span * 0.06, 0.1, d * 0.42, 0.7, 0, 0);
        put(sx * span * 0.42, 0, truckY, span * 0.14, 0.34, d * 0.7, pal.turbineYellow);
        for (const w2 of [-1, 1]) {
          for (const sx2 of [-1, 1]) {
            addCyl(group, pal.steelDark, alongX ? sx * span * 0.42 + sx2 * span * 0.04 : w2 * d * 0.22,
              truckY - 0.2, alongX ? w2 * d * 0.22 : sx * span * 0.42 + sx2 * span * 0.04,
              0.14, 0.14, 0.1, 10, 0, 0, Math.PI / 2);
          }
        }
        put(sx * span * 0.5, 0, truckY, 0.2, 0.5, d * 0.5, pal.serviceOrange);
      }
      // Main bridge girder with web stiffeners
      put(0, 0, truckY + 0.3, span * 0.94, 0.7, d * 0.34, pal.turbineYellow);
      put(0, 0, truckY + 0.68, span * 0.94, 0.1, d * 0.44, pal.steelDark);
      put(0, 0, truckY - 0.06, span * 0.94, 0.1, d * 0.44, pal.steelDark);
      const stiffs = Math.max(4, Math.round(span / 1.4));
      for (let i = 0; i < stiffs; i++) {
        put(-span * 0.45 + (i + 0.5) * ((span * 0.9) / stiffs), 0, truckY + 0.3, 0.06, 0.64, d * 0.4, pal.steel);
      }
      // Walkway along one side of the girder
      put(0, d * 0.3, truckY + 0.05, span * 0.9, 0.06, 0.5, pal.steelDark);
      for (let i = 0; i < stiffs; i += 2) {
        put(-span * 0.45 + (i + 0.5) * ((span * 0.9) / stiffs), d * 0.52, truckY + 0.35, 0.04, 0.6, 0.04, pal.safetyYellow);
      }
      // Hoist trolley and hook block
      const trolleyX = existingOffset(seed, span);
      put(trolleyX, 0, truckY - 0.4, 1.1, 0.5, d * 0.6, pal.steel);
      put(trolleyX, 0, truckY - 0.66, 0.7, 0.2, d * 0.4, pal.steelDark);
      addCyl(group, pal.steel, alongX ? trolleyX : 0, truckY - 1.5, alongX ? 0 : trolleyX, 0.04, 0.04, 1.7, 6);
      put(trolleyX, 0, truckY - 2.3, 0.5, 0.4, 0.4, pal.serviceOrange);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 12, Math.PI * 1.5), pal.steelDark);
      hook.position.set(alongX ? trolleyX : 0, truckY - 2.66, alongX ? 0 : trolleyX);
      group.add(hook);
      // Drag chain and pendant control
      put(trolleyX + (alongX ? 0.6 : 0), 0, truckY - 0.3, 0.24, 0.08, 0.24, pal.steelDark);
      addCyl(group, pal.steelDark, alongX ? trolleyX + 0.6 : 0, truckY - 1.2, alongX ? 0 : trolleyX + 0.6, 0.03, 0.03, 1.6, 6);
      put(trolleyX + (alongX ? 0.6 : 0), 0, truckY - 2.0, 0.2, 0.34, 0.2, pal.turbineYellow);
      // Rail stops and the crane rail under each truck
      for (const sx of [-1, 1]) {
        put(sx * span * 0.5, 0, truckY - 0.34, 0.24, 0.2, d * 0.24, pal.hazard);
        put(0, 0, truckY - 0.44, span * 0.98, 0.09, d * 0.24, pal.steelDark);
      }
      put(0, -d * 0.2, truckY + 0.86, span * 0.7, 0.05, 0.05, pal.glowWarm);
      break;
    }

    case "flood_siren": {
      // Flood warning siren: mast on a concrete pad, twin horn speakers, beacon
      // stack, solar panel and the notice board it stands beside.
      const mastH = Math.max(2.6, h);
      addBox(group, pal.concreteDark, 0, 0.16, 0, Math.min(w, 1.8), 0.32, Math.min(d, 1.8));
      addCyl(group, pal.steel, 0, mastH * 0.5, 0, 0.09, 0.13, mastH, 8);
      for (let i = 0; i < 4; i++) {
        addBox(group, pal.steelDark, 0, 0.4 + i * (mastH * 0.2), 0, 0.2, 0.06, 0.2);
      }
      // Horn speakers aimed outward
      for (const sx of [-1, 1]) {
        addCyl(group, pal.serviceOrange, sx * 0.34, mastH * 0.86, 0, 0.1, 0.24, 0.5, 10, 0, 0, sx * Math.PI / 2);
        addCyl(group, pal.glowRed, sx * 0.6, mastH * 0.86, 0, 0.24, 0.26, 0.05, 10, 0, 0, sx * Math.PI / 2);
      }
      // Beacon stack (amber / red) and solar panel
      addCyl(group, pal.turbineYellow, 0, mastH + 0.08, 0, 0.16, 0.14, 0.22, 10);
      addCyl(group, pal.glowRed, 0, mastH + 0.3, 0, 0.14, 0.1, 0.16, 10);
      addBox(group, pal.steelDark, 0.3, mastH * 0.62, 0, 0.9, 0.06, 0.7, 0, 0.4, -0.24);
      addBox(group, pal.glowCyan, 0.3, mastH * 0.62 + 0.05, 0, 0.8, 0.03, 0.6, 0, 0.4, -0.24);
      // Warning notice board on its own legs
      addBox(group, pal.steelDark, -w * 0.32, 0.9, 0, 0.08, 1.8, 0.08);
      addBox(group, pal.safetyYellow, -w * 0.32, 1.7, 0, 0.8, 0.6, 0.06);
      addBox(group, pal.steelDark, -w * 0.32, 1.7, 0.04, 0.7, 0.5, 0.02);
      addBox(group, pal.glowRed, -w * 0.32, 1.78, 0.06, 0.4, 0.12, 0.02);
      addBox(group, pal.stain, 0, 0.28, 0, w * 0.6, 0.04, d * 0.3);
      break;
    }
  }
}

/** Deterministic trolley position along the girder so cranes near each other
 *  do not all hang their hooks in the same place. */
function existingOffset(seed: number, span: number): number {
  return (seed - 0.5) * span * 0.42;
}

/** Deterministic, non-colliding plant dressing for Floodgate.
 *
 * Adds the hydroelectric identity the dam was missing: penstock headers and
 * gallery pipe runs inside the powerhouse, catwalk handrails on the authored
 * platforms, spillway crest light bars along the breach face, turbine hall
 * signage, floating boom lines in the reservoir and flood-lit gantry rails.
 * Everything is proud of the authored collision by a few centimetres and adds
 * no volume to the map.
 */
export function buildFloodgatePowerhouseDressing(
  scene: THREE.Scene,
  cover: readonly CoverBox[],
  regions: readonly MapRegion[] = [],
): THREE.Mesh[] {
  const pal = floodgatePalette();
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
  const cyl = (mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 10, rx = 0, ry = 0, rz = 0) =>
    place(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat), x, y, z, rx, ry, rz);

  // ---- 1. Dress the concrete turbine hall: cobbled plinths, floor drains,
  // pipe gantries at head height, suspended luminaires and gallery signage.
  let dressed = 0;
  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    const kind = c.kind ?? "cover";
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const fullW = hx * 2;
    const fullH = hy * 2;
    const fullD = hz * 2;
    const topY = cy + hy;

    if (kind === "platform" && fullW >= 6 && fullD >= 5) {
      // Handrails and toe boards on every walkable platform (visual only: the
      // platform top itself is unchanged so bots and players walk the same line).
      const railH = 1.02;
      const railY = topY + railH;
      for (const sz of [-1, 1]) {
        box(pal.safetyYellow, cx, railY, cz + sz * hz, fullW, 0.06, 0.06);
        box(pal.safetyYellow, cx, topY + railH * 0.5, cz + sz * hz, fullW, 0.04, 0.04);
        for (let i = 0; i <= Math.floor(fullW / 2.4); i++) {
          box(pal.safetyYellow, cx - hx + (i / Math.max(1, Math.floor(fullW / 2.4))) * fullW, topY + railH * 0.5, cz + sz * hz, 0.05, railH, 0.05);
        }
        box(pal.steelDark, cx, topY + 0.06, cz + sz * (hz - 0.06), fullW, 0.12, 0.06);
      }
      for (const sx of [-1, 1]) {
        box(pal.safetyYellow, cx + sx * hx, railY, cz, 0.06, 0.06, fullD);
        box(pal.safetyYellow, cx + sx * hx, topY + railH * 0.5, cz, 0.04, 0.04, fullD);
      }
      continue;
    }

    if (kind !== "cover") continue;
    if (c.material !== "concrete" && c.material !== "reinforced") continue;
    if (c.ballisticId) continue;
    if (fullH < 1.6 || fullH > 12) continue;
    if (Math.max(fullW, fullD) < 2 || Math.max(fullW, fullD) > 48) continue;
    if (dressed >= 40) break;
    dressed++;
    const alongX = fullW >= fullD;
    const seed = propSeed(cx, cz, 97);
    const nz = cz < 0 ? 1 : -1;
    const nx = cx < 0 ? 1 : -1;

    // Turbine-hall pipe header running along the wall at chest height
    if (alongX) {
      cyl(pal.paintedTeal, cx, cy + fullH * 0.12, cz + nz * (hz + 0.08), 0.11, fullW * 0.9, 10, 0, 0, Math.PI / 2);
      cyl(pal.steel, cx, cy + fullH * 0.32, cz + nz * (hz + 0.08), 0.07, fullW * 0.9, 8, 0, 0, Math.PI / 2);
      for (let i = 0; i < Math.floor(fullW / 3); i++) {
        const px = cx - fullW * 0.42 + i * 3;
        box(pal.steelDark, px, cy + fullH * 0.22, cz + nz * (hz + 0.06), 0.16, 0.5, 0.12);
      }
      box(pal.safetyYellow, cx, Math.min(topY - 0.4, cy + fullH * 0.36), cz + nz * (hz + 0.04), fullW * 0.9, 0.18, 0.05);
      box(pal.stain, cx, cy - fullH * 0.34, cz + nz * (hz + 0.03), fullW * 0.5, fullH * 0.2, 0.02);
    } else {
      cyl(pal.paintedTeal, cx + nx * (hx + 0.08), cy + fullH * 0.12, cz, 0.11, fullD * 0.9, 10, Math.PI / 2, 0, 0);
      cyl(pal.steel, cx + nx * (hx + 0.08), cy + fullH * 0.32, cz, 0.07, fullD * 0.9, 8, Math.PI / 2, 0, 0);
      for (let i = 0; i < Math.floor(fullD / 3); i++) {
        const pz = cz - fullD * 0.42 + i * 3;
        box(pal.steelDark, cx + nx * (hx + 0.06), cy + fullH * 0.22, pz, 0.12, 0.5, 0.16);
      }
      box(pal.safetyYellow, cx + nx * (hx + 0.04), Math.min(topY - 0.4, cy + fullH * 0.36), cz, 0.05, 0.18, fullD * 0.9);
      box(pal.stain, cx + nx * (hx + 0.03), cy - fullH * 0.34, cz, 0.02, fullH * 0.2, fullD * 0.5);
    }

    // Stencilled unit number / hazard placard over the header
    if (seed > 0.45) {
      const mat = seed > 0.78 ? pal.hazard : pal.safetyYellow;
      if (alongX) box(mat, cx + (seed - 0.5) * fullW * 0.55, cy + fullH * 0.06, cz + nz * (hz + 0.05), 0.5, 0.3, 0.03);
      else box(mat, cx + nx * (hx + 0.05), cy + fullH * 0.06, cz + (seed - 0.5) * fullD * 0.55, 0.03, 0.3, 0.5);
    }
  }

  // ---- 2. Suspended turbine-hall luminaires along the central gallery spine.
  const halfSpan = Math.max(96, ...regions.map((r) => Math.max(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2)));
  const hallX = Math.min(halfSpan - 12, 132);
  for (let x = -hallX; x <= hallX; x += 22) {
    for (const sz of [-1, 1]) {
      box(pal.steelDark, x, 10.4, sz * 26, 0.07, 2.2, 0.07);
      box(pal.steel, x, 9.24, sz * 26, 1.5, 0.14, 0.4);
      box(pal.glowWarm, x, 9.14, sz * 26, 1.32, 0.06, 0.3);
      // Reflector hood
      box(pal.steel, x, 9.34, sz * 26, 1.66, 0.08, 0.56, 0, 0, 0);
    }
  }

  // ---- 3. Spillway crest light bars and floating booms above the breach.
  // The authored breach face sits at z = -99; these are the warning lights and
  // containment booms that read from the reservoir approach.
  for (let x = -120; x <= 120; x += 20) {
    box(pal.concreteDark, x, 0.5, -92, 2.2, 1.0, 2.2);
    box(pal.hazard, x, 1.06, -92, 2.3, 0.14, 2.3);
    cyl(pal.glowRed, x, 1.24, -92, 0.11, 0.14, 8);
  }
  for (let x = -114; x <= 114; x += 19) {
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 17, 8), pal.serviceOrange);
    place(boom, x + 9, 0.34, -104, 0, 0, Math.PI / 2);
    cyl(pal.steel, x, 0.5, -104, 0.05, 1.0, 6);
    cyl(pal.glowCyan, x, 1.02, -104, 0.09, 0.12, 6);
  }

  // ---- 4. Distant dam abutment silhouettes closing the horizon: penstock
  // towers on the ridge either side and the downstream gantry lights.
  for (const [dx, dz, dw, dh] of [[-212, -150, 26, 44], [212, -150, 26, 44], [0, -232, 92, 58]] as const) {
    box(pal.concreteDark, dx, dh * 0.5 - 4, dz, dw, dh, dw * 0.8);
    box(pal.concreteLight, dx, dh - 3.6, dz, dw * 1.06, 1.4, dw * 0.86);
    for (let i = 0; i < 3; i++) {
      box(pal.glowWarm, dx - dw * 0.3 + i * dw * 0.3, dh - 6, dz + dw * 0.44, 1.4, 0.5, 0.3);
    }
  }

  return statics;
}
