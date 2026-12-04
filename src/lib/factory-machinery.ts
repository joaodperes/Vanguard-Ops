import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapRegion } from "./map-blueprints";

export const FACTORY_MACHINE_KINDS = [
  "furnace",
  "conveyor",
  "hydraulic_press",
  "vent_stack",
  "storage_rack",
  "generator",
  "cargo_pallet",
  "steel_coil",
  "industrial_pipe",
  "molten_crucible",
  "robotic_arm",
  "cooling_silo",
  "transformer_bank",
  "foundry_hopper",
] as const;

export type FactoryMachineKind = (typeof FACTORY_MACHINE_KINDS)[number];

const FACTORY_MACHINE_SET: ReadonlySet<string> = new Set(FACTORY_MACHINE_KINDS);

export function isFactoryMachineKind(kind: string): kind is FactoryMachineKind {
  return FACTORY_MACHINE_SET.has(kind);
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function stdMat(
  key: string,
  color: number,
  roughness = 0.62,
  metalness = 0.55,
  emissive = 0,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  const id = `${key}:${color.toString(16)}:${roughness}:${metalness}:${emissive.toString(16)}:${emissiveIntensity}`;
  let m = matCache.get(id);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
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
  mesh.castShadow = h >= 0.7;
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
  mesh.castShadow = h >= 0.7;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildFactoryMachinery(
  group: THREE.Group,
  kind: FactoryMachineKind,
  w: number,
  d: number,
  h: number,
  accentHex?: string,
): void {
  const steelDark = stdMat("steel-dark", 0x2a323b, 0.58, 0.72);
  const steelMid = stdMat("steel-mid", 0x46525e, 0.52, 0.68);
  const steelLight = stdMat("steel-light", 0x738290, 0.38, 0.78);
  const chrome = stdMat("chrome", 0xb8c4cf, 0.22, 0.9);
  const parsedAccent = accentHex ? Number.parseInt(accentHex.replace("#", ""), 16) : NaN;
  const safetyYellow = Number.isFinite(parsedAccent)
    ? stdMat("accent:" + parsedAccent.toString(16), parsedAccent, 0.52, 0.35)
    : stdMat("safety-yellow", 0xd99b26, 0.55, 0.3);
  const oxideRed = stdMat("oxide-red", 0x8f3f2e, 0.68, 0.38);
  const copper = stdMat("copper", 0xb5673b, 0.42, 0.76);
  const rubber = stdMat("rubber", 0x1b1f24, 0.88, 0.12);
  const wood = stdMat("wood-pallet", 0x8b6843, 0.88, 0.05);
  const carton = stdMat("carton", 0x9c8462, 0.84, 0.08);
  const tarp = Number.isFinite(parsedAccent)
    ? stdMat("tarp:" + parsedAccent.toString(16), parsedAccent, 0.72, 0.14)
    : stdMat("tarp", 0x3b5f6f, 0.74, 0.12);
  const moltenGlow = stdMat("molten-glow", 0xff7b29, 0.3, 0.1, 0xff5a14, 1.85);
  const moltenBright = stdMat("molten-bright", 0xffb347, 0.22, 0.06, 0xff8c1a, 2.1);
  const statusCyan = stdMat("status-cyan", 0x38bdf8, 0.25, 0.2, 0x0ea5e9, 1.35);
  const ceramic = stdMat("ceramic", 0xc8d0d8, 0.35, 0.18);

  switch (kind) {
    case "furnace": {
      // Heavy industrial blast furnace: refractory brick base, cylindrical vessel,
      // molten slag viewport, bustle pipe torus, twin off-take stacks & catwalk collar.
      const baseH = h * 0.26;
      addBox(group, steelDark, 0, baseH / 2, 0, w * 0.96, baseH, d * 0.96);
      // Hazard plinth trim
      addBox(group, safetyYellow, 0, 0.12, 0, w * 0.98, 0.18, d * 0.98);
      // Main cylindrical vessel
      const r = Math.min(w, d) * 0.41;
      const bodyH = h * 0.56;
      addCyl(group, oxideRed, 0, baseH + bodyH / 2, 0, r * 0.88, r, bodyH, 16);
      // Bustle hot-blast manifold ring around mid-belly
      const bustle = new THREE.Mesh(new THREE.TorusGeometry(r * 1.06, 0.18, 8, 24), copper);
      bustle.rotation.x = Math.PI / 2;
      bustle.position.y = baseH + bodyH * 0.36;
      group.add(bustle);
      // Reinforcing steel bands + vertical buckstays
      for (const frac of [0.18, 0.58, 0.88]) {
        addCyl(group, steelDark, 0, baseH + bodyH * frac, 0, r * 1.03, r * 1.03, 0.2, 16);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        addBox(group, steelMid, Math.cos(a) * r * 0.98, baseH + bodyH * 0.5, Math.sin(a) * r * 0.98, 0.16, bodyH, 0.16, 0, -a, 0);
      }
      // Glowing molten viewport doors + pouring spout trough on front & back
      for (const sign of [-1, 1]) {
        addBox(group, steelMid, 0, baseH * 0.65, sign * (d * 0.48), w * 0.46, baseH * 0.62, 0.16);
        addBox(group, moltenGlow, 0, baseH * 0.65, sign * (d * 0.49 + 0.03), w * 0.34, baseH * 0.4, 0.08);
        addBox(group, moltenBright, 0, baseH * 0.52, sign * (d * 0.52), w * 0.18, 0.1, 0.24);
      }
      // Upper inspection collar & twin exhaust stacks
      const stackH = h * 0.26;
      const topY = baseH + bodyH;
      addCyl(group, steelMid, 0, topY + 0.1, 0, r * 1.08, r * 1.08, 0.18, 16);
      for (const sx of [-0.24, 0.24]) {
        addCyl(group, steelMid, w * sx, topY + stackH / 2, 0, r * 0.24, r * 0.3, stackH, 12);
        addCyl(group, moltenGlow, w * sx, topY + stackH - 0.06, 0, r * 0.2, r * 0.2, 0.14, 12);
      }
      break;
    }

    case "conveyor": {
      // Roller conveyor assembly with steel side rails, stanchion legs, drive motor, sensor arch & billets
      const bedY = Math.min(1.05, h * 0.72);
      const railH = 0.24;
      for (const sz of [-1, 1]) {
        addBox(group, safetyYellow, 0, bedY, sz * (d * 0.44), w * 0.98, railH, 0.14);
      }
      // Rubber belt + steel rollers
      addBox(group, rubber, 0, bedY - 0.03, 0, w * 0.94, 0.1, d * 0.78);
      const rollerCount = Math.max(4, Math.min(14, Math.floor(w / 1.1)));
      for (let i = 0; i < rollerCount; i++) {
        const rx = -w * 0.44 + (i / Math.max(1, rollerCount - 1)) * (w * 0.88);
        addCyl(group, chrome, rx, bedY + 0.04, 0, 0.07, 0.07, d * 0.82, 8, Math.PI / 2, 0, 0);
      }
      // Support legs
      const legPairs = Math.max(2, Math.round(w / 4));
      for (let i = 0; i < legPairs; i++) {
        const lx = -w * 0.42 + (i / Math.max(1, legPairs - 1)) * (w * 0.84);
        for (const sz of [-1, 1]) {
          addBox(group, steelDark, lx, bedY / 2, sz * (d * 0.42), 0.16, bedY, 0.16);
        }
        addBox(group, steelMid, lx, 0.22, 0, 0.12, 0.1, d * 0.84);
      }
      // Optical scanner arch & drive gearbox housing
      addBox(group, steelMid, -w * 0.36, bedY + 0.24, d * 0.48, 0.72, 0.48, 0.38);
      addBox(group, statusCyan, -w * 0.36, bedY + 0.5, d * 0.48, 0.28, 0.08, 0.16);
      if (w >= 6) {
        for (const sz of [-1, 1]) addBox(group, steelLight, 0, bedY + 0.42, sz * (d * 0.46), 0.12, 0.76, 0.12);
        addBox(group, safetyYellow, 0, bedY + 0.82, 0, 0.18, 0.14, d * 0.98);
        addBox(group, statusCyan, 0, bedY + 0.73, 0, 0.12, 0.05, d * 0.62);
      }
      // Stamped steel billets / ingots riding the belt
      const itemCount = Math.max(1, Math.floor(w / 4.2));
      for (let i = 0; i < itemCount; i++) {
        const ix = -w * 0.28 + i * 3.4;
        if (Math.abs(ix) < w * 0.4) {
          addBox(group, steelLight, ix, bedY + 0.24, 0, 1.3, 0.36, d * 0.52);
          addBox(group, copper, ix, bedY + 0.45, 0, 0.95, 0.08, d * 0.42);
        }
      }
      break;
    }

    case "hydraulic_press": {
      // Four-column stamping press: anvil bolster, chrome guide rods, upper crown, hydraulic cylinder & operator console
      const anvilH = h * 0.22;
      addBox(group, steelDark, 0, anvilH / 2, 0, w * 0.94, anvilH, d * 0.94);
      addBox(group, safetyYellow, 0, anvilH - 0.08, 0, w * 0.98, 0.14, d * 0.98);
      // Lower die block with hot-forged workpiece glow
      addBox(group, steelMid, 0, anvilH + 0.14, 0, w * 0.56, 0.28, d * 0.56);
      addBox(group, moltenGlow, 0, anvilH + 0.31, 0, w * 0.34, 0.08, d * 0.34);
      // Four chrome tie-columns
      const colH = h * 0.62;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addCyl(group, chrome, sx * (w * 0.37), anvilH + colH / 2, sz * (d * 0.37), 0.14, 0.14, colH, 10);
        }
      }
      // Mid stamping ram platen
      const ramY = anvilH + colH * 0.48;
      addBox(group, safetyYellow, 0, ramY, 0, w * 0.82, h * 0.14, d * 0.82);
      // Upper crown platen + hydraulic actuator dome + pressure accumulators
      const crownH = h * 0.18;
      const crownY = anvilH + colH + crownH / 2;
      addBox(group, steelMid, 0, crownY, 0, w * 0.94, crownH, d * 0.94);
      addCyl(group, steelDark, 0, crownY + crownH * 0.55, 0, Math.min(w, d) * 0.24, Math.min(w, d) * 0.28, h * 0.16, 12);
      addCyl(group, chrome, 0, (ramY + crownY) / 2, 0, 0.24, 0.24, crownY - ramY, 12);
      for (const sx of [-1, 1]) {
        addCyl(group, oxideRed, sx * w * 0.32, crownY + crownH * 0.52, 0, 0.16, 0.16, h * 0.14, 10);
      }
      break;
    }

    case "vent_stack": {
      // Twin-flue exhaust scrubber unit with louvred intake housing, damper valves & roof stacks
      const boxH = h * 0.45;
      addBox(group, steelMid, 0, boxH / 2, 0, w * 0.92, boxH, d * 0.92);
      addBox(group, steelDark, 0, boxH + 0.08, 0, w * 0.96, 0.16, d * 0.96);
      for (let i = 0; i < 4; i++) {
        const ly = boxH * (0.22 + i * 0.18);
        addBox(group, steelDark, 0, ly, d * 0.47, w * 0.74, 0.09, 0.08);
        addBox(group, steelDark, 0, ly, -d * 0.47, w * 0.74, 0.09, 0.08);
      }
      const stackH = h * 0.55;
      const r = Math.min(w, d) * 0.24;
      for (const sx of [-0.24, 0.24]) {
        addCyl(group, steelLight, w * sx, boxH + stackH / 2, 0, r * 0.88, r, stackH, 12);
        addCyl(group, safetyYellow, w * sx, boxH + stackH - 0.12, 0, r * 1.12, r * 1.02, 0.18, 12);
        // Conical rain cap above flue
        addCyl(group, steelDark, w * sx, boxH + stackH + 0.16, 0, 0.06, r * 1.18, 0.22, 10);
      }
      break;
    }

    case "storage_rack": {
      // Multi-tier heavy pallet racking with uprights, orange beams, cross-bracing & assorted industrial crates/drums
      const levels = Math.max(2, Math.min(4, Math.round(h / 1.45)));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, steelMid, sx * (w * 0.46), h / 2, sz * (d * 0.44), 0.14, h, 0.14);
        }
        // Diagonal side truss bracing
        for (let lv = 0; lv < levels; lv++) {
          const yMid = ((lv + 0.5) * h) / levels;
          addBox(group, steelLight, sx * (w * 0.46), yMid, 0, 0.06, 0.07, d * 0.86, (lv % 2 ? 1 : -1) * 0.42, 0, 0);
        }
      }
      for (let lv = 0; lv < levels; lv++) {
        const sy = 0.22 + (lv * (h - 0.55)) / Math.max(1, levels - 1);
        for (const sz of [-1, 1]) {
          addBox(group, safetyYellow, 0, sy, sz * (d * 0.44), w * 0.94, 0.12, 0.1);
        }
        addBox(group, wood, 0, sy + 0.06, 0, w * 0.88, 0.06, d * 0.84);
        if (lv < levels - 1) {
          const boxH = ((h - 0.55) / levels) * 0.56;
          addBox(group, lv % 2 === 0 ? carton : tarp, -w * 0.22, sy + 0.09 + boxH / 2, 0, w * 0.34, boxH, d * 0.68);
          // Paired chemical drums on opposite side of shelf
          addCyl(group, oxideRed, w * 0.16, sy + 0.09 + boxH * 0.48, -d * 0.16, 0.26, 0.26, boxH * 0.94, 10);
          addCyl(group, steelLight, w * 0.32, sy + 0.09 + boxH * 0.48, d * 0.14, 0.26, 0.26, boxH * 0.94, 10);
        }
      }
      break;
    }

    case "generator": {
      // Diesel/turbine generator skid with ribbed stator housing, cooling radiator, exhaust muffler & control panel
      const skidH = 0.24;
      addBox(group, steelDark, 0, skidH / 2, 0, w * 0.98, skidH, d * 0.96);
      const bodyH = (h - skidH) * 0.78;
      addBox(group, safetyYellow, -w * 0.08, skidH + bodyH / 2, 0, w * 0.74, bodyH, d * 0.86);
      // Cooling fins along side
      const finCount = Math.max(4, Math.floor(w / 0.55));
      for (let i = 0; i < finCount; i++) {
        const fx = -w * 0.38 + (i / Math.max(1, finCount - 1)) * (w * 0.6);
        addBox(group, steelDark, fx, skidH + bodyH * 0.52, 0, 0.07, bodyH * 0.78, d * 0.9);
      }
      // Alternator cylinder at +X end + control box with illuminated gauge
      addCyl(group, steelMid, w * 0.34, skidH + bodyH * 0.46, 0, bodyH * 0.42, bodyH * 0.42, w * 0.24, 14, 0, 0, Math.PI / 2);
      addBox(group, steelDark, w * 0.34, skidH + bodyH * 0.56, d * 0.38, 0.46, 0.54, 0.16);
      addBox(group, statusCyan, w * 0.34, skidH + bodyH * 0.62, d * 0.47, 0.3, 0.18, 0.04);
      // Overhead exhaust silencer
      addCyl(group, steelLight, -w * 0.08, skidH + bodyH + 0.22, 0, 0.18, 0.18, w * 0.58, 10, 0, 0, Math.PI / 2);
      break;
    }

    case "cargo_pallet": {
      // Wooden pallet deck with shrink-wrapped / strapped industrial crates & hazard stencil
      const palletH = 0.18;
      for (const sx of [-0.38, 0, 0.38]) {
        addBox(group, wood, w * sx, palletH * 0.45, 0, w * 0.14, palletH * 0.9, d * 0.96);
      }
      addBox(group, wood, 0, palletH, 0, w * 0.96, 0.06, d * 0.96);
      const stackH = Math.max(0.4, h - palletH - 0.04);
      addBox(group, tarp, -w * 0.18, palletH + stackH * 0.5, -d * 0.1, w * 0.54, stackH, d * 0.7);
      addBox(group, carton, w * 0.24, palletH + stackH * 0.38, d * 0.12, w * 0.4, stackH * 0.76, d * 0.64);
      // Tensioning straps
      addBox(group, safetyYellow, -w * 0.18, palletH + stackH * 0.51, -d * 0.1, 0.08, stackH + 0.04, d * 0.72);
      addBox(group, safetyYellow, w * 0.24, palletH + stackH * 0.39, d * 0.12, 0.08, stackH * 0.78, d * 0.66);
      break;
    }

    case "steel_coil": {
      // Rolled sheet-metal coil resting on a timber/steel V-cradle with tensioning bands
      addBox(group, wood, 0, 0.14, 0, w * 0.88, 0.28, d * 0.88);
      for (const sz of [-0.28, 0.28]) {
        addBox(group, safetyYellow, 0, 0.3, d * sz, w * 0.84, 0.18, 0.22);
      }
      const radius = Math.min(h * 0.46, d * 0.46);
      const length = w * 0.84;
      addCyl(group, steelLight, 0, radius + 0.2, 0, radius, radius, length, 18, 0, 0, Math.PI / 2);
      addCyl(group, steelDark, 0, radius + 0.2, 0, radius * 0.42, radius * 0.42, length + 0.04, 14, 0, 0, Math.PI / 2);
      // Circumferential steel strapping bands
      for (const bx of [-0.28, 0.28]) {
        addCyl(group, copper, length * bx, radius + 0.2, 0, radius * 1.015, radius * 1.015, 0.09, 18, 0, 0, Math.PI / 2);
      }
      break;
    }

    case "industrial_pipe": {
      // Flanged overhead/wall steam or coolant conduit run with bolted collars, pressure gauge & handwheel valve
      const radius = Math.min(h * 0.45, Math.min(w, d) * 0.45);
      const alongX = w >= d;
      const span = alongX ? w : d;
      const rotZ = alongX ? Math.PI / 2 : 0;
      const rotX = alongX ? 0 : Math.PI / 2;
      addCyl(group, steelMid, 0, h / 2, 0, radius * 0.78, radius * 0.78, span, 12, rotX, 0, rotZ);
      const flangeCount = Math.max(2, Math.round(span / 4.5));
      for (let i = 0; i < flangeCount; i++) {
        const offset = -span * 0.44 + (i / Math.max(1, flangeCount - 1)) * (span * 0.88);
        addCyl(
          group,
          i % 2 === 0 ? safetyYellow : copper,
          alongX ? offset : 0,
          h / 2,
          alongX ? 0 : offset,
          radius * 1.04,
          radius * 1.04,
          0.16,
          12,
          rotX,
          0,
          rotZ,
        );
      }
      // Red shutoff valve wheel + hanger bracket + pressure gauge dial at midpoint
      const valveR = Math.max(0.24, radius * 0.75);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(valveR, 0.045, 6, 16), oxideRed);
      wheel.position.set(0, h / 2 + radius * 1.05, 0);
      wheel.rotation.x = Math.PI / 2;
      group.add(wheel);
      addCyl(group, chrome, 0, h / 2 + radius * 0.65, 0, 0.05, 0.05, radius * 0.8, 8);
      addBox(group, steelDark, 0, h / 2, 0, alongX ? 0.34 : radius * 1.9, radius * 1.9, alongX ? radius * 1.9 : 0.34);
      break;
    }

    case "molten_crucible": {
      // Foundry slag ladle on trunnion A-frames with incandescent molten steel bath & tilting gearwheel
      addBox(group, steelDark, 0, 0.16, 0, w * 0.96, 0.32, d * 0.92);
      addBox(group, safetyYellow, 0, 0.34, 0, w * 0.98, 0.08, d * 0.94);
      // Side A-frame trunnion pedestals
      const ladleR = Math.min(w, d) * 0.36;
      const ladleH = Math.max(1.2, h * 0.68);
      const trunnionY = 0.38 + ladleH * 0.56;
      for (const sx of [-1, 1]) {
        addBox(group, steelMid, sx * (w * 0.42), trunnionY * 0.55, 0, 0.24, trunnionY, d * 0.54);
        addCyl(group, chrome, sx * (w * 0.36), trunnionY, 0, 0.16, 0.16, 0.36, 10, 0, 0, Math.PI / 2);
      }
      // Geared handwheel on +X trunnion
      const gear = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 18), oxideRed);
      gear.rotation.y = Math.PI / 2;
      gear.position.set(w * 0.48, trunnionY, 0);
      group.add(gear);

      // Tapered steel ladle bucket + reinforcing belly band + glowing molten metal pool at rim
      addCyl(group, steelDark, 0, 0.42 + ladleH * 0.5, 0, ladleR * 1.06, ladleR * 0.84, ladleH, 16);
      addCyl(group, steelLight, 0, trunnionY, 0, ladleR * 1.12, ladleR * 1.12, 0.24, 16);
      addCyl(group, moltenBright, 0, 0.42 + ladleH - 0.06, 0, ladleR * 0.94, ladleR * 0.92, 0.14, 16);
      // Pouring lip spout
      addBox(group, moltenGlow, 0, 0.42 + ladleH - 0.08, ladleR * 0.98, 0.36, 0.16, 0.32);
      break;
    }

    case "robotic_arm": {
      // Articulated 6-axis industrial assembly/welding robot on yellow safety pedestal
      addBox(group, steelDark, 0, 0.18, 0, w * 0.88, 0.36, d * 0.88);
      addCyl(group, safetyYellow, 0, 0.54, 0, Math.min(w, d) * 0.34, Math.min(w, d) * 0.38, 0.38, 12);
      // Turret waist & shoulder joint
      addBox(group, steelMid, 0, 0.92, 0, 0.68, 0.48, 0.68);
      addCyl(group, steelDark, 0, 1.08, 0, 0.26, 0.26, 0.82, 10, 0, 0, Math.PI / 2);
      // Lower boom arm angled upward
      const armLen = Math.max(1.1, h * 0.44);
      addBox(group, safetyYellow, 0, 1.08 + armLen * 0.44, -0.18, 0.34, armLen, 0.34, 0.32, 0, 0);
      // Elbow joint & forearm reaching forward
      const elbowY = 1.08 + armLen * 0.84;
      addCyl(group, steelDark, 0, elbowY, -0.34, 0.22, 0.22, 0.62, 10, 0, 0, Math.PI / 2);
      const foreLen = Math.max(0.95, d * 0.48);
      addBox(group, safetyYellow, 0, elbowY + 0.12, 0.12, 0.26, 0.26, foreLen, 0.18, 0, 0);
      // Laser/plasma welder wrist head with bright arc tip
      const wristZ = 0.12 + foreLen * 0.48;
      addCyl(group, chrome, 0, elbowY - 0.04, wristZ, 0.12, 0.08, 0.42, 8, 0.55, 0, 0);
      addBox(group, statusCyan, 0, elbowY - 0.22, wristZ + 0.12, 0.14, 0.14, 0.14);
      break;
    }

    case "cooling_silo": {
      // Pressurized cylindrical quench/nitrogen tank with cage ladder, dome head, spherical relief valve & twin pipes
      addBox(group, steelDark, 0, 0.2, 0, w * 0.92, 0.4, d * 0.92);
      const r = Math.min(w, d) * 0.4;
      const bodyH = Math.max(1.6, h - 1.15);
      addCyl(group, steelLight, 0, 0.4 + bodyH * 0.5, 0, r, r, bodyH, 16);
      // Hazard & identification bands
      addCyl(group, safetyYellow, 0, 0.4 + bodyH * 0.72, 0, r * 1.02, r * 1.02, 0.24, 16);
      addCyl(group, tarp, 0, 0.4 + bodyH * 0.3, 0, r * 1.015, r * 1.015, 0.18, 16);
      // Hemispherical top cap
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), steelMid);
      dome.position.y = 0.4 + bodyH;
      group.add(dome);
      addCyl(group, copper, 0, 0.4 + bodyH + r + 0.12, 0, 0.14, 0.18, 0.32, 8);
      // Decorative side inspection ladder rails
      for (const lx of [-0.18, 0.18]) {
        addBox(group, steelDark, lx, 0.4 + bodyH * 0.5, r + 0.08, 0.05, bodyH * 0.9, 0.06);
      }
      break;
    }

    case "transformer_bank": {
      // High-voltage foundry substation cabinet with radiator fins, ribbed porcelain bushings & copper busbars
      addBox(group, steelDark, 0, 0.16, 0, w * 0.96, 0.32, d * 0.96);
      const cabH = Math.max(1.2, h * 0.66);
      addBox(group, steelMid, 0, 0.32 + cabH * 0.5, 0, w * 0.86, cabH, d * 0.78);
      // Radiator cooling fins along front & back
      const fins = Math.max(4, Math.floor(w / 0.45));
      for (let i = 0; i < fins; i++) {
        const fx = (-0.5 + (i + 0.5) / fins) * (w * 0.76);
        addBox(group, steelDark, fx, 0.32 + cabH * 0.5, 0, 0.06, cabH * 0.82, d * 0.92);
      }
      // High-voltage warning stripe & status indicator
      addBox(group, safetyYellow, 0, 0.32 + cabH * 0.78, d * 0.41, w * 0.88, 0.14, 0.04);
      addBox(group, statusCyan, w * 0.3, 0.32 + cabH * 0.52, d * 0.41, 0.18, 0.12, 0.05);
      // Three ribbed porcelain HV insulator stacks & overhead copper busbar
      const insH = Math.max(0.55, h - 0.32 - cabH - 0.15);
      const topCab = 0.32 + cabH;
      for (const ix of [-w * 0.28, 0, w * 0.28]) {
        addCyl(group, ceramic, ix, topCab + insH * 0.5, 0, 0.11, 0.14, insH, 10);
        for (const frac of [0.25, 0.55, 0.82]) {
          addCyl(group, ceramic, ix, topCab + insH * frac, 0, 0.2, 0.2, 0.06, 10);
        }
      }
      addCyl(group, copper, 0, topCab + insH + 0.06, 0, 0.05, 0.05, w * 0.72, 8, 0, 0, Math.PI / 2);
      break;
    }

    case "foundry_hopper": {
      // Elevated aggregate/ore feed hopper on 4 steel stanchions with pyramidal chute & discharge gate
      const legH = h * 0.44;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, steelDark, sx * (w * 0.42), legH * 0.5, sz * (d * 0.42), 0.2, legH, 0.2);
        }
        addBox(group, safetyYellow, sx * (w * 0.42), legH * 0.48, 0, 0.1, 0.12, d * 0.84);
      }
      // Inverted pyramidal funnel chute
      const funnelH = h * 0.26;
      addCyl(group, oxideRed, 0, legH + funnelH * 0.35, 0, Math.min(w, d) * 0.58, 0.32, funnelH, 4, 0, Math.PI / 4, 0);
      // Upper bin collar & ore heap
      const binH = h * 0.3;
      const binY = legH + funnelH * 0.7 + binH * 0.5;
      addBox(group, steelMid, 0, binY, 0, w * 0.92, binH, d * 0.92);
      addBox(group, safetyYellow, 0, binY + binH * 0.46, 0, w * 0.96, 0.14, d * 0.96);
      break;
    }
  }
}

/** Build Ridgefall's (`factory_interior`) rich industrial roof trusswork,
 *  clerestory skylights, suspended overhead bridge crane rails, bay-coded safety
 *  stripes, and steel-plate trim on plain wall/platform blocks.
 *  Replaces the old 1-box-per-region flat ceiling with a multi-bay industrial hall
 *  merged into static draw-call batches. */
export function buildFactoryInteriorArchitecture(
  scene: THREE.Scene,
  regions: readonly MapRegion[],
  cover: readonly CoverBox[],
): THREE.Mesh[] {
  const statics: THREE.Mesh[] = [];
  const roofDark = stdMat("fac-roof-dk", 0x262f37, 0.78, 0.58);
  const girderMat = stdMat("fac-girder", 0x4f5f6b, 0.58, 0.72);
  const craneYellow = stdMat("fac-crane-ylw", 0xd69624, 0.52, 0.36);
  const forgeTrim = stdMat("fac-forge-trim", 0xc45633, 0.62, 0.38);
  const dispatchCyan = stdMat("fac-disp-cyan", 0x389bb8, 0.54, 0.42);
  const luminaire = stdMat("fac-luminaire", 0xffd59e, 0.22, 0.08, 0xffaa52, 1.85);
  const skylight = stdMat("fac-skylight", 0x89b4cf, 0.28, 0.15, 0x3b6d8c, 0.65);

  const box = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.receiveShadow = true;
    scene.add(m);
    statics.push(m);
    return m;
  };

  const roofY = 17.9;
  regions.forEach((r, idx) => {
    // Corrugated steel deck ceiling per bay
    box(roofDark, r.x, roofY + idx * 0.014, r.z, r.w, 0.45, r.d);

    // Repeating transverse Warren roof trusses every ~24m across each bay
    const trussCount = Math.max(2, Math.min(6, Math.round(r.d / 24)));
    for (let t = 0; t < trussCount; t++) {
      const tz = r.z - r.d * 0.38 + (t / Math.max(1, trussCount - 1)) * (r.d * 0.76);
      // Upper & lower chord I-beams
      box(girderMat, r.x, roofY - 0.55, tz, r.w * 0.94, 0.26, 0.52);
      box(girderMat, r.x, roofY - 1.55, tz, r.w * 0.94, 0.26, 0.52);
      // Vertical struts along truss
      const posts = Math.max(3, Math.floor(r.w / 18));
      for (let p = 0; p < posts; p++) {
        const px = r.x - r.w * 0.42 + (p / Math.max(1, posts - 1)) * (r.w * 0.84);
        box(girderMat, px, roofY - 1.05, tz, 0.24, 0.95, 0.34);
      }
      // Paired industrial high-bay LED/sodium luminaire strips under each truss
      for (const side of [-0.24, 0.24]) {
        box(luminaire, r.x + r.w * side, roofY - 1.74, tz, Math.min(14, r.w * 0.28), 0.14, 0.44);
      }
    }

    // Recessed clerestory skylight monitor running down the bay spine
    box(girderMat, r.x, roofY - 0.3, r.z, Math.min(r.w * 0.68, 72), 0.32, Math.min(8.5, r.d * 0.16));
    box(skylight, r.x, roofY - 0.48, r.z, Math.min(r.w * 0.64, 68), 0.08, Math.min(6.8, r.d * 0.13));
  });

  // Overhead Yellow Bridge-Crane Runway Rails & Rolling Trolley Gantry spanning the main Central Assembly Hall (y = 14.8m, well above 9.5m gantries)
  for (const rz of [-38, 38]) {
    box(craneYellow, 0, 14.8, rz, 128, 0.55, 0.48);
    box(girderMat, 0, 15.18, rz, 128, 0.22, 0.66);
  }
  // Two overhead travelling bridge girders across the hall at x = -34 and x = 34
  for (const bx of [-34, 34]) {
    box(craneYellow, bx, 15.35, 0, 1.35, 0.72, 76.8);
    box(girderMat, bx, 14.85, bx < 0 ? -12 : 14, 2.2, 0.55, 2.6);
  }

  // Dress Ridgefall's plain structural features (dividers, baffles, gantries, perimeter walls) with industrial I-beam trim & bay color bands
  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    const kind = c.kind ?? "cover";
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const fullW = hx * 2;
    const fullH = hy * 2;
    const fullD = hz * 2;
    const topY = cy + hy;

    // Sector color coding matching factory bays: West Loading (safety yellow), East Dispatch (cyan), South Forge (oxide orange), North Paint/Service (steel/yellow)
    const bayMat =
      cz > 48 ? forgeTrim : cx < -52 ? craneYellow : cx > 52 ? dispatchCyan : girderMat;

    if (kind === "platform" && fullW >= 6 && fullD >= 3) {
      // Steel toe-kick & yellow hazard fascia along elevated catwalk gantries
      for (const sz of [-1, 1]) {
        box(craneYellow, cx, topY - 0.1, cz + sz * (hz + 0.03), fullW + 0.06, 0.18, 0.05);
      }
      for (const sx of [-1, 1]) {
        box(craneYellow, cx + sx * (hx + 0.03), topY - 0.1, cz, 0.05, 0.18, fullD + 0.06);
      }
      continue;
    }

    if (kind !== "cover") continue;
    if (c.material && c.material !== "reinforced" && c.material !== "concrete") continue;

    // Perimeter hall walls: add horizontal safety dado rail at y=1.35m and upper steel header
    if (Math.max(fullW, fullD) > 42 && fullH >= 8) {
      const alongX = fullW >= fullD;
      if (alongX) {
        const inward = cz < 0 ? 1 : -1;
        box(bayMat, cx, 1.45, cz + inward * (hz + 0.04), fullW * 0.94, 0.26, 0.06);
      } else {
        const inward = cx < 0 ? 1 : -1;
        box(bayMat, cx + inward * (hx + 0.04), 1.45, cz, 0.06, 0.26, fullD * 0.94);
      }
      continue;
    }

    // Interior assembly dividers, forge baffles & security walls: add steel coping cap + bay stripe + vertical I-beam pilasters
    if (fullH >= 1.8 && fullH <= 7.5 && Math.max(fullW, fullD) >= 3.5 && Math.max(fullW, fullD) <= 42) {
      box(girderMat, cx, topY - 0.08, cz, fullW + 0.08, 0.16, fullD + 0.08);
      const alongX = fullW >= fullD;
      if (alongX) {
        for (const sz of [-1, 1]) {
          box(bayMat, cx, Math.min(topY - 0.45, 1.35), cz + sz * (hz + 0.035), fullW * 0.92, 0.2, 0.05);
        }
      } else {
        for (const sx of [-1, 1]) {
          box(bayMat, cx + sx * (hx + 0.035), Math.min(topY - 0.45, 1.35), cz, 0.05, 0.2, fullD * 0.92);
        }
      }
    }
  }

  return statics;
}
