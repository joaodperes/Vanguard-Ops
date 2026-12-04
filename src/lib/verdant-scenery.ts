import * as THREE from "three";
import type { CoverBox } from "./game-protocol";
import type { MapProp } from "./map-visuals";

export const VERDANT_PROP_KINDS = [
  "ancient_statue",
  "stone_obelisk",
  "brazier_pedestal",
  "stone_arch",
  "carved_stela",
  "jungle_fern",
  "vine_column",
] as const;

export type VerdantPropKind = (typeof VERDANT_PROP_KINDS)[number];

const VERDANT_PROP_KIND_SET: ReadonlySet<string> = new Set(VERDANT_PROP_KINDS);

export function isVerdantPropKind(kind: string): kind is VerdantPropKind {
  return VERDANT_PROP_KIND_SET.has(kind);
}

/** Deterministic [0, 1) hash from world/local coordinates so organic clutter
 *  and weathering look hand-authored without diverging between sessions. */
function propSeed(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

const matCache = new Map<string, THREE.Material>();

function stdMat(
  key: string,
  color: number,
  roughness = 0.88,
  metalness = 0.04,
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
  seg = 8,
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

/** Shared palette for weathered Mesoamerican / jungle temple architecture. */
function verdantPalette(customHex?: string) {
  const accentColor = customHex ? Number.parseInt(customHex.replace("#", ""), 16) : 0xd4a24c;
  return {
    limestone: stdMat("vr-limestone", 0x7c8070, 0.92, 0.03),
    limestoneLight: stdMat("vr-limestone-lt", 0x939684, 0.89, 0.03),
    limestoneDark: stdMat("vr-limestone-dk", 0x565b4f, 0.95, 0.04),
    carvedStone: stdMat("vr-carved", 0x676d5e, 0.9, 0.05),
    jade: stdMat("vr-jade", 0x2f8f72, 0.42, 0.18, 0x104736, 0.35),
    jadeGlow: stdMat("vr-jade-glow", 0x52eab8, 0.25, 0.1, 0x2bd9a2, 0.95),
    gold: stdMat("vr-gold", Number.isFinite(accentColor) ? accentColor : 0xd4a24c, 0.44, 0.62),
    obsidian: stdMat("vr-obsidian", 0x23282c, 0.32, 0.28),
    terracotta: stdMat("vr-terracotta", 0x9b5a3c, 0.86, 0.05),
    moss: stdMat("vr-moss", 0x4d7738, 0.96, 0.02),
    mossBright: stdMat("vr-moss-br", 0x679444, 0.94, 0.02),
    vine: stdMat("vr-vine", 0x355c2b, 0.95, 0.02),
    bark: stdMat("vr-bark", 0x5d4632, 0.96, 0.02),
    barkDark: stdMat("vr-bark-dk", 0x433122, 0.98, 0.02),
    leafDeep: stdMat("vr-leaf-deep", 0x264f2c, 0.9, 0.02, 0, 0, true),
    leafMid: stdMat("vr-leaf-mid", 0x3b7439, 0.88, 0.02, 0, 0, true),
    leafCanopy: stdMat("vr-leaf-canopy", 0x558f44, 0.86, 0.02, 0, 0, true),
    flower: stdMat("vr-flower", 0xe06d44, 0.72, 0.04, 0x421508, 0.2),
    ember: stdMat("vr-ember", 0xff9b38, 0.3, 0.05, 0xff6e1a, 1.35),
    charcoal: stdMat("vr-charcoal", 0x272320, 0.95, 0.08),
  };
}

/** Upgrade `ruin` and `temple` props from 5 plain boxes into stepped Mesoamerican
 *  shrine colonnades, carved entablatures, serpent-head cornerstones, jade
 *  glyph inlays, broken corner drums, and hanging jungle creepers.
 *  Notice: open sightlines through the centre are preserved and the 4 corner
 *  columns align with `propColliders` (±0.35w, ±0.35d). */
export function buildDetailedJungleTempleOrRuin(
  group: THREE.Group,
  kind: "temple" | "ruin",
  w: number,
  d: number,
  h: number,
  seedX = 0,
  seedZ = 0,
  color?: string,
): void {
  const pal = verdantPalette(color);
  const seed = propSeed(seedX, seedZ, kind === "temple" ? 11 : 23);
  const col = Math.max(1.2, w * 0.14);
  const cx = w * 0.35;
  const cz = d * 0.35;

  // Low weathered stone threshold border / floor flagstones around perimeter (thin so players walk smoothly)
  for (const sx of [-1, 1]) {
    addBox(group, pal.limestoneDark, sx * cx, 0.07, 0, col * 1.32, 0.14, d * 0.86);
  }
  for (const sz of [-1, 1]) {
    addBox(group, pal.limestoneDark, 0, 0.07, sz * cz, w * 0.86, 0.14, col * 1.32);
  }

  // Four corner columns matching propColliders: (±w*0.35, ±d*0.35), width `col`, height ~0.74h (temple) or broken (ruin)
  const corners: [number, number, number][] = [
    [-1, -1, 0],
    [1, -1, 1],
    [-1, 1, 2],
    [1, 1, 3],
  ];

  for (const [sx, sz, idx] of corners) {
    const px = sx * cx;
    const pz = sz * cz;
    // Ruin has one weathered/crumbled upper column top while keeping solid lower shaft
    const broken = kind === "ruin" && idx === Math.floor(seed * 4);
    const shaftH = broken ? h * 0.62 : h * 0.76;

    // Stepped plinth base
    addBox(group, pal.limestoneDark, px, 0.22, pz, col * 1.24, 0.44, col * 1.24);
    addBox(group, pal.limestone, px, 0.52, pz, col * 1.1, 0.2, col * 1.1);

    // Segmented stone column drums with carved relief bands
    const courses = 3;
    const bodyH = Math.max(0.8, shaftH - 0.62);
    const drumH = bodyH / courses;
    for (let c = 0; c < courses; c++) {
      const dy = 0.62 + (c + 0.5) * drumH;
      const inset = c % 2 === 1 ? 0.95 : 1.0;
      addBox(group, c === 1 ? pal.carvedStone : pal.limestone, px, dy, pz, col * inset, drumH - 0.04, col * inset);
      // Horizontal mortar collar
      addBox(group, pal.limestoneDark, px, 0.62 + (c + 1) * drumH - 0.02, pz, col * 1.04, 0.05, col * 1.04);
    }

    // Jade relief tablet on outer faces of intact temple columns
    if (kind === "temple" || !broken) {
      const tabletY = 0.62 + bodyH * 0.52;
      addBox(group, pal.gold, px + sx * (col * 0.51), tabletY, pz, 0.06, col * 0.54, col * 0.46);
      addBox(group, pal.jade, px + sx * (col * 0.53), tabletY, pz, 0.05, col * 0.34, col * 0.28);
      addBox(group, pal.gold, px, tabletY, pz + sz * (col * 0.51), col * 0.46, col * 0.54, 0.06);
      addBox(group, pal.jade, px, tabletY, pz + sz * (col * 0.53), col * 0.28, col * 0.34, 0.05);
    }

    // Stepped corbel capital or fractured rubble crown
    if (!broken) {
      addBox(group, pal.limestoneLight, px, shaftH + 0.12, pz, col * 1.16, 0.24, col * 1.16);
      addBox(group, pal.carvedStone, px, shaftH + 0.32, pz, col * 1.3, 0.2, col * 1.3);
    } else {
      addBox(group, pal.limestoneDark, px - sx * 0.12, shaftH + 0.14, pz + sz * 0.1, col * 0.72, 0.28, col * 0.68, 0.12, 0.3, -0.18);
      addBox(group, pal.moss, px, shaftH + 0.04, pz, col * 0.88, 0.1, col * 0.88);
    }

    // Creeping vines wrapping column
    if ((idx + Math.round(seed * 10)) % 2 === 0) {
      addBox(group, pal.vine, px + sx * (col * 0.52), shaftH * 0.48, pz + sz * 0.18, 0.09, shaftH * 0.72, 0.14, 0, 0, sx * 0.06);
      addBox(group, pal.mossBright, px, 0.46, pz + sz * (col * 0.58), col * 0.78, 0.12, 0.18);
    }
  }

  const lintelY = h * 0.82;
  if (kind === "temple") {
    // Full four-sided stepped temple entablature + roof comb crest (above player head at ~4.8m+)
    const spanW = cx * 2 + col * 1.35;
    const spanD = cz * 2 + col * 1.35;
    const beamThick = Math.max(0.75, col * 0.68);
    for (const sz of [-1, 1]) {
      addBox(group, pal.limestone, 0, lintelY, sz * cz, spanW, 0.46, beamThick);
      addBox(group, pal.carvedStone, 0, lintelY + 0.38, sz * cz, spanW + 0.36, 0.32, beamThick + 0.24);
      addBox(group, pal.limestoneLight, 0, lintelY + 0.66, sz * cz, spanW + 0.62, 0.24, beamThick + 0.42);
      // Carved step-fret frieze blocks along front & back lintels
      const fretCount = Math.max(3, Math.floor(spanW / 2.2));
      for (let i = 0; i < fretCount; i++) {
        const fx = (-0.5 + (i + 0.5) / fretCount) * (spanW * 0.82);
        addBox(group, i % 2 === 0 ? pal.gold : pal.jade, fx, lintelY + 0.38, sz * (cz + (beamThick + 0.26) * 0.5 * sz), 0.52, 0.2, 0.08);
      }
      // Moss cap & hanging vines from lintel
      addBox(group, pal.moss, 0, lintelY + 0.81, sz * cz, spanW * 0.92, 0.08, beamThick + 0.32);
      for (const vx of [-spanW * 0.24, spanW * 0.18]) {
        const vLen = 0.75 + propSeed(vx, sz, 5) * 0.85;
        addBox(group, pal.vine, vx, lintelY - vLen * 0.5, sz * (cz + 0.18), 0.12, vLen, 0.08);
      }
    }
    for (const sx of [-1, 1]) {
      addBox(group, pal.limestone, sx * cx, lintelY, 0, beamThick, 0.46, spanD - beamThick);
      addBox(group, pal.carvedStone, sx * cx, lintelY + 0.38, 0, beamThick + 0.24, 0.32, spanD + 0.2);
      addBox(group, pal.limestoneLight, sx * cx, lintelY + 0.66, 0, beamThick + 0.42, 0.24, spanD + 0.4);
    }

    // Ornate Maya-style perforated roof comb rising at the crown
    const combY = lintelY + 1.15;
    addBox(group, pal.carvedStone, 0, combY, -cz, spanW * 0.58, 0.72, 0.44);
    addBox(group, pal.limestoneLight, 0, combY + 0.52, -cz, spanW * 0.4, 0.42, 0.38);
    addBox(group, pal.jadeGlow, 0, combY + 0.05, -cz + 0.25, 0.48, 0.48, 0.08, 0, 0, Math.PI / 4);
    // Serpent-snout corner finials
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(group, pal.carvedStone, sx * (spanW * 0.5 + 0.22), lintelY + 0.62, sz * (spanD * 0.5 + 0.12), 0.48, 0.34, 0.48);
        addBox(group, pal.gold, sx * (spanW * 0.5 + 0.38), lintelY + 0.58, sz * (spanD * 0.5 + 0.22), 0.22, 0.18, 0.22);
      }
    }
  } else {
    // Ruin: fractured partial architraves spanning intact corners + moss blankets + hanging lianas
    const spanW = cx * 2 + col * 1.25;
    const beamThick = Math.max(0.68, col * 0.62);
    addBox(group, pal.limestone, -spanW * 0.12, lintelY, -cz, spanW * 0.76, 0.48, beamThick);
    addBox(group, pal.carvedStone, -spanW * 0.16, lintelY + 0.36, -cz, spanW * 0.62, 0.28, beamThick + 0.18);
    addBox(group, pal.moss, -spanW * 0.16, lintelY + 0.53, -cz, spanW * 0.56, 0.09, beamThick + 0.12);

    // Opposite side shorter broken cantilever lintel
    addBox(group, pal.limestoneDark, spanW * 0.18, lintelY - 0.06, cz, spanW * 0.58, 0.44, beamThick, 0, 0, -0.04);
    addBox(group, pal.mossBright, spanW * 0.16, lintelY + 0.19, cz, spanW * 0.48, 0.09, beamThick * 0.9);

    // Cross tie beam on intact west/east flank
    const sideSign = seed > 0.5 ? -1 : 1;
    const spanD = cz * 2 + col * 1.1;
    addBox(group, pal.limestone, sideSign * cx, lintelY, 0, beamThick, 0.44, spanD);
    addBox(group, pal.moss, sideSign * cx, lintelY + 0.25, 0, beamThick * 0.9, 0.08, spanD * 0.84);

    // Hanging jungle vines from broken lintels
    for (let i = 0; i < 4; i++) {
      const vx = (-0.34 + i * 0.2) * spanW;
      const len = 0.7 + propSeed(seedX + i, seedZ, 31) * 1.15;
      addBox(group, i % 2 === 0 ? pal.vine : pal.leafMid, vx, lintelY - len * 0.5, -cz + 0.2, 0.1, len, 0.08);
    }
  }
}

/** Upgrade `tree` in jungle biome into a buttressed tropical rainforest giant
 *  with flared roots, crooked limbs, layered canopy clusters, and hanging lianas.
 *  Central bole stays aligned with the ±0.48m trunk collider. */
export function buildJungleTree(
  group: THREE.Group,
  h: number,
  seedX = 0,
  seedZ = 0,
): void {
  const pal = verdantPalette();
  const seed = propSeed(seedX, seedZ, 41);
  const trunkH = h * 0.54;

  // Main trunk cylinder (matches ±0.48 collider at base)
  addCyl(group, pal.bark, 0, trunkH * 0.5, 0, 0.34, 0.54, trunkH, 8);
  // Subtle upper bole taper
  addCyl(group, pal.barkDark, (seed - 0.5) * 0.18, trunkH * 0.88, (propSeed(seedZ, seedX, 3) - 0.5) * 0.18, 0.24, 0.36, trunkH * 0.42, 7);

  // 4 flared tropical buttress roots hugging the base (kept compact within ~0.85m at ankle height)
  for (let i = 0; i < 4; i++) {
    const angle = i * (Math.PI / 2) + seed * 1.2;
    const rx = Math.cos(angle) * 0.46;
    const rz = Math.sin(angle) * 0.46;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.16, 0.62), pal.barkDark);
    fin.position.set(rx, h * 0.075, rz);
    fin.rotation.y = -angle + Math.PI / 2;
    fin.rotation.x = 0.28;
    fin.castShadow = true;
    fin.receiveShadow = true;
    group.add(fin);
  }

  // Moss collar at base
  addCyl(group, pal.moss, 0, 0.14, 0, 0.58, 0.68, 0.28, 7);

  // Spreading structural boughs high above player head
  const branchCount = 3;
  for (let i = 0; i < branchCount; i++) {
    const a = seed * Math.PI * 2 + (i * Math.PI * 2) / branchCount;
    const reach = h * (0.16 + (i % 2) * 0.04);
    const by = h * (0.48 + i * 0.06);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, reach * 1.35, 6), pal.bark);
    limb.position.set(Math.cos(a) * reach * 0.55, by, Math.sin(a) * reach * 0.55);
    limb.rotation.z = -Math.cos(a) * 0.68;
    limb.rotation.x = Math.sin(a) * 0.68;
    group.add(limb);

    // Secondary canopy crown puff on each bough
    const crownMat = i === 0 ? pal.leafDeep : i === 1 ? pal.leafMid : pal.leafCanopy;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(h * 0.22, 1), crownMat);
    puff.scale.set(1.28, 0.62, 1.22);
    puff.position.set(Math.cos(a) * reach * 1.02, by + h * 0.09, Math.sin(a) * reach * 1.02);
    puff.castShadow = i === 0;
    puff.receiveShadow = true;
    group.add(puff);

    // Hanging liana vine from outer bough (terminating ≥ 2.8m above ground so it never blocks sight/walk)
    if (h >= 9 && i < 2) {
      const vineBottom = Math.max(2.9, by - h * 0.22);
      const vineLen = Math.max(0.6, by - vineBottom);
      addBox(
        group,
        pal.vine,
        Math.cos(a) * reach * 0.9,
        vineBottom + vineLen * 0.5,
        Math.sin(a) * reach * 0.9,
        0.07,
        vineLen,
        0.07,
      );
    }
  }

  // Tiered main rainforest crown (broad umbrella silhouette)
  const mainLow = new THREE.Mesh(new THREE.DodecahedronGeometry(h * 0.34, 1), pal.leafDeep);
  mainLow.scale.set(1.22, 0.52, 1.18);
  mainLow.position.y = h * 0.58;
  mainLow.castShadow = true;
  group.add(mainLow);

  const mainMid = new THREE.Mesh(new THREE.DodecahedronGeometry(h * 0.29, 1), pal.leafMid);
  mainMid.scale.set(1.18, 0.55, 1.14);
  mainMid.position.set((seed - 0.5) * 0.5, h * 0.73, (0.5 - seed) * 0.5);
  group.add(mainMid);

  const mainTop = new THREE.Mesh(new THREE.DodecahedronGeometry(h * 0.21, 1), pal.leafCanopy);
  mainTop.scale.set(1.15, 0.52, 1.12);
  mainTop.position.y = h * 0.87;
  group.add(mainTop);
}

/** Upgrade `bush` in jungle biome into lush tropical monstera/fern foliage clusters
 *  with vibrant blossoms and layered leaf fronds. */
export function buildJungleBush(
  group: THREE.Group,
  h: number,
  seedX = 0,
  seedZ = 0,
): void {
  const pal = verdantPalette();
  const seed = propSeed(seedX, seedZ, 57);
  const r = Math.max(0.65, h * 0.55);

  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), pal.leafDeep);
  core.scale.set(1.3, 0.62, 1.15);
  core.position.y = h * 0.36;
  core.rotation.y = seed * Math.PI;
  group.add(core);

  const sideA = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 0), pal.leafMid);
  sideA.scale.set(1.15, 0.6, 1.05);
  sideA.position.set(r * 0.68, h * 0.32, r * 0.28);
  group.add(sideA);

  const sideB = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.64, 0), pal.leafCanopy);
  sideB.scale.set(1.1, 0.58, 1.1);
  sideB.position.set(-r * 0.58, h * 0.3, -r * 0.34);
  group.add(sideB);

  // Arching tropical fern blades radiating from the shrub
  const frondCount = 6;
  for (let i = 0; i < frondCount; i++) {
    const a = seed * 3.1 + (i * Math.PI * 2) / frondCount;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, r * 1.15), i % 2 === 0 ? pal.leafCanopy : pal.leafMid);
    blade.position.set(Math.cos(a) * r * 0.55, h * 0.44, Math.sin(a) * r * 0.55);
    blade.rotation.y = -a + Math.PI / 2;
    blade.rotation.x = -0.36;
    group.add(blade);
  }

  // Occasional tropical heliconia / hibiscus accent blossoms
  if (seed > 0.38) {
    for (let i = 0; i < 2; i++) {
      const a = seed * 5 + i * 2.4;
      addBox(group, pal.flower, Math.cos(a) * r * 0.48, h * 0.58 + i * 0.08, Math.sin(a) * r * 0.48, 0.18, 0.22, 0.18, 0.2, a, 0.15);
    }
  }
}

/** Upgrade `rock` in jungle biome into stratified mossy limestone boulders with
 *  carved ancient glyph fragments and fern tufts. Fits within `(w*0.84, h, d*0.84)`. */
export function buildJungleRock(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  seedX = 0,
  seedZ = 0,
): void {
  const pal = verdantPalette();
  const seed = propSeed(seedX, seedZ, 73);

  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), pal.limestone);
  main.scale.set(w * 0.44, h * 0.54, d * 0.44);
  main.position.y = h * 0.46;
  main.rotation.set((seed - 0.5) * 0.2, seed * Math.PI, (0.5 - seed) * 0.18);
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  // Secondary shoulder boulder
  const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), pal.limestoneDark);
  shoulder.scale.set(w * 0.28, h * 0.34, d * 0.28);
  shoulder.position.set(w * 0.22 * (seed > 0.5 ? 1 : -1), h * 0.28, d * 0.18);
  shoulder.rotation.y = seed * 2.2;
  shoulder.castShadow = true;
  shoulder.receiveShadow = true;
  group.add(shoulder);

  // Thick Cushion Moss blanket on upper shelf
  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), pal.moss);
  mossCap.scale.set(w * 0.36, h * 0.15, d * 0.34);
  mossCap.position.set(0, h * 0.84, 0);
  mossCap.rotation.y = seed * 1.7;
  group.add(mossCap);

  // Small fern Sprout on mossy shelf
  for (let i = 0; i < 3; i++) {
    const a = seed * 4 + i * 2.1;
    addBox(group, pal.leafCanopy, Math.cos(a) * w * 0.14, h * 0.94, Math.sin(a) * d * 0.14, 0.2, 0.05, 0.58, -0.3, a, 0);
  }
}

/** Build bespoke Verdant Ruins landmark and architectural props. */
export function buildVerdantProp(group: THREE.Group, p: MapProp): void {
  const quarter = (((p.turns ?? 0) % 4) + 4) % 4;
  const worldW = p.w ?? 3.2;
  const worldD = p.d ?? 3.2;
  const w = quarter % 2 ? worldD : worldW;
  const d = quarter % 2 ? worldW : worldD;
  const h = p.h ?? 4.2;
  const pal = verdantPalette(p.color);
  const seed = propSeed(p.x, p.z, 91);

  switch (p.kind as VerdantPropKind) {
    case "ancient_statue": {
      // Stepped ceremonial pedestal + carved guardian deity / feathered-serpent idol with jade eyes
      const pedH = h * 0.36;
      addBox(group, pal.limestoneDark, 0, pedH * 0.28, 0, w * 0.94, pedH * 0.56, d * 0.94);
      addBox(group, pal.carvedStone, 0, pedH * 0.74, 0, w * 0.78, pedH * 0.38, d * 0.78);
      addBox(group, pal.gold, 0, pedH * 0.95, 0, w * 0.82, 0.08, d * 0.82);

      // Seated stone guardian torso & folded arms
      const bodyH = h * 0.34;
      const bodyY = pedH + bodyH * 0.5;
      addBox(group, pal.limestone, 0, bodyY, 0, w * 0.58, bodyH, d * 0.52);
      // Pectoral jade & gold chest medallion
      addBox(group, pal.gold, 0, bodyY + bodyH * 0.12, d * 0.28, w * 0.34, bodyH * 0.36, 0.08);
      addBox(group, pal.jadeGlow, 0, bodyY + bodyH * 0.12, d * 0.31, w * 0.18, bodyH * 0.2, 0.06);
      // Folded stone arms
      for (const sx of [-1, 1]) {
        addBox(group, pal.carvedStone, sx * w * 0.33, bodyY - bodyH * 0.06, d * 0.06, w * 0.14, bodyH * 0.72, d * 0.44);
      }

      // Masked deity head + tiered feathered headdress
      const headH = h * 0.22;
      const headY = pedH + bodyH + headH * 0.5;
      addBox(group, pal.limestoneLight, 0, headY, 0.04, w * 0.5, headH, d * 0.48);
      // Brow ridge & snout mask
      addBox(group, pal.carvedStone, 0, headY + headH * 0.18, d * 0.26, w * 0.54, headH * 0.22, 0.12);
      addBox(group, pal.carvedStone, 0, headY - headH * 0.14, d * 0.28, w * 0.26, headH * 0.34, 0.16);
      // Glowing jade eyes & ear spools
      for (const sx of [-1, 1]) {
        addBox(group, pal.jadeGlow, sx * w * 0.14, headY + headH * 0.04, d * 0.25, w * 0.1, headH * 0.14, 0.06);
        addCyl(group, pal.gold, sx * w * 0.3, headY - headH * 0.04, 0.02, headH * 0.22, headH * 0.22, 0.1, 8, 0, 0, Math.PI / 2);
      }
      // Feathered plume crown
      const crownY = pedH + bodyH + headH + h * 0.06;
      addBox(group, pal.carvedStone, 0, crownY, -0.02, w * 0.72, h * 0.14, d * 0.26);
      addBox(group, pal.jade, 0, crownY + h * 0.08, 0, w * 0.52, h * 0.1, d * 0.18);
      addBox(group, pal.moss, -w * 0.18, pedH + 0.04, d * 0.22, w * 0.42, 0.08, d * 0.34);
      break;
    }

    case "stone_obelisk": {
      // Tapered carved calendar obelisk with glowing jade glyph channels and pyramidal capstone
      addBox(group, pal.limestoneDark, 0, 0.24, 0, w * 0.95, 0.48, d * 0.95);
      addBox(group, pal.carvedStone, 0, 0.62, 0, w * 0.78, 0.28, d * 0.78);
      const shaftH = Math.max(1.4, h - 1.35);
      addCyl(group, pal.limestone, 0, 0.76 + shaftH * 0.5, 0, w * 0.28, w * 0.42, shaftH, 4, 0, Math.PI / 4, 0);
      // Carved horizontal collar rings & vertical jade glyph inlays on all 4 faces
      for (const frac of [0.28, 0.58, 0.85]) {
        const ry = 0.76 + shaftH * frac;
        const rw = w * (0.66 - frac * 0.18);
        addBox(group, pal.gold, 0, ry, 0, rw, 0.09, rw);
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const offset = w * 0.27;
        addBox(
          group,
          pal.jadeGlow,
          dx * offset,
          0.76 + shaftH * 0.5,
          dz * offset,
          dx ? 0.06 : w * 0.11,
          shaftH * 0.64,
          dz ? 0.06 : d * 0.11,
        );
      }
      // Pyramidal gold-tipped apex
      const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.32, 0.65, 4), pal.gold);
      cap.position.y = 0.76 + shaftH + 0.32;
      cap.rotation.y = Math.PI / 4;
      cap.castShadow = true;
      group.add(cap);
      addBox(group, pal.mossBright, w * 0.16, 0.5, d * 0.18, w * 0.44, 0.08, d * 0.42);
      break;
    }

    case "brazier_pedestal": {
      // Ornate carved stone fire altar with bronze bowl, glowing charcoal & ceremonial flame
      const baseH = h * 0.58;
      addBox(group, pal.limestoneDark, 0, 0.18, 0, w * 0.92, 0.36, d * 0.92);
      addBox(group, pal.carvedStone, 0, baseH * 0.52, 0, w * 0.64, baseH * 0.72, d * 0.64);
      addBox(group, pal.limestoneLight, 0, baseH * 0.92, 0, w * 0.82, 0.18, d * 0.82);
      // Terracotta / gold bowl
      const bowlY = baseH + 0.22;
      addCyl(group, pal.terracotta, 0, bowlY, 0, w * 0.44, w * 0.26, 0.38, 8);
      addCyl(group, pal.gold, 0, bowlY + 0.16, 0, w * 0.47, w * 0.45, 0.08, 8);
      addCyl(group, pal.charcoal, 0, bowlY + 0.19, 0, w * 0.38, w * 0.36, 0.07, 8);
      // Multi-tongue flame sculpture (batch-safe MeshStandardMaterial with high emissive)
      const flameMain = new THREE.Mesh(new THREE.ConeGeometry(w * 0.24, Math.max(0.55, h * 0.28), 6), pal.ember);
      flameMain.position.set(0, bowlY + 0.46, 0);
      group.add(flameMain);
      for (const [fx, fz, sc] of [[-0.14, 0.08, 0.65], [0.15, -0.07, 0.58]] as const) {
        const tongue = new THREE.Mesh(new THREE.ConeGeometry(w * 0.16 * sc, Math.max(0.38, h * 0.2 * sc), 5), pal.ember);
        tongue.position.set(fx * w, bowlY + 0.38, fz * d);
        tongue.rotation.z = fx * -0.35;
        group.add(tongue);
      }
      break;
    }

    case "stone_arch": {
      // Walk-through corbelled ceremonial stone gateway with hanging vines and carved lintel crest.
      // Piers align with propColliders at x = ±(w*0.38), leaving a wide central walkway.
      const pierW = Math.max(1.0, w * 0.2);
      const pierX = w * 0.38;
      const clearH = Math.max(3.1, h * 0.68);
      for (const sx of [-1, 1]) {
        addBox(group, pal.limestoneDark, sx * pierX, 0.25, 0, pierW * 1.22, 0.5, d * 0.96);
        addBox(group, pal.limestone, sx * pierX, clearH * 0.5, 0, pierW, clearH, d * 0.82);
        addBox(group, pal.carvedStone, sx * pierX, clearH - 0.18, 0, pierW * 1.18, 0.36, d * 0.9);
        // Jade glyph plaque on pier
        for (const sz of [-1, 1]) {
          addBox(group, pal.gold, sx * pierX, clearH * 0.55, sz * d * 0.43, pierW * 0.52, 0.76, 0.06);
          addBox(group, pal.jade, sx * pierX, clearH * 0.55, sz * d * 0.45, pierW * 0.32, 0.52, 0.05);
        }
      }
      // Corbelled arch shoulders + heavy lintel crown above player headroom
      for (const sx of [-1, 1]) {
        addBox(group, pal.limestoneLight, sx * (pierX - pierW * 0.36), clearH + 0.2, 0, pierW * 0.9, 0.36, d * 0.84);
      }
      addBox(group, pal.limestone, 0, clearH + 0.56, 0, w * 1.02, 0.48, d * 0.9);
      addBox(group, pal.carvedStone, 0, clearH + 0.94, 0, w * 1.08, 0.32, d * 0.98);
      addBox(group, pal.moss, 0, clearH + 1.14, 0, w * 0.94, 0.1, d * 0.88);
      // Sun-disc keystone emblem
      for (const sz of [-1, 1]) {
        addCyl(group, pal.gold, 0, clearH + 0.72, sz * d * 0.51, 0.44, 0.44, 0.08, 10, Math.PI / 2, 0, 0);
        addCyl(group, pal.jadeGlow, 0, clearH + 0.72, sz * d * 0.54, 0.22, 0.22, 0.06, 8, Math.PI / 2, 0, 0);
      }
      // Short hanging vines from outer arch corners (kept high above central passage)
      for (const sx of [-1, 1]) {
        addBox(group, pal.vine, sx * (pierX - pierW * 0.15), clearH - 0.35, d * 0.42, 0.09, 0.85, 0.08);
      }
      break;
    }

    case "carved_stela": {
      // Mayan relief slab monument with stepped altar base, hieroglyphic blocks, and moss crown
      addBox(group, pal.limestoneDark, 0, 0.2, 0, w * 0.96, 0.4, d * 0.96);
      const slabH = Math.max(1.2, h - 0.55);
      addBox(group, pal.limestone, 0, 0.4 + slabH * 0.5, 0, w * 0.78, slabH, d * 0.56);
      // Rounded/stepped top crest
      addBox(group, pal.carvedStone, 0, 0.4 + slabH + 0.16, 0, w * 0.62, 0.32, d * 0.5);
      addBox(group, pal.moss, 0, 0.4 + slabH + 0.34, 0, w * 0.54, 0.08, d * 0.44);
      // Relief glyph registers on front and back
      const rows = 3;
      for (const sz of [-1, 1]) {
        addBox(group, pal.carvedStone, 0, 0.4 + slabH * 0.52, sz * (d * 0.29), w * 0.64, slabH * 0.8, 0.06);
        for (let r = 0; r < rows; r++) {
          const ry = 0.4 + slabH * (0.24 + r * 0.26);
          addBox(group, r === 1 ? pal.jade : pal.gold, 0, ry, sz * (d * 0.32), w * 0.44, slabH * 0.14, 0.05);
        }
      }
      break;
    }

    case "jungle_fern": {
      // Decorative walk-through giant rainforest cycad / palm-fern cluster (zero collision)
      const stemH = Math.max(0.28, h * 0.22);
      addCyl(group, pal.barkDark, 0, stemH * 0.5, 0, 0.22, 0.32, stemH, 7);
      const fronds = 9;
      for (let i = 0; i < fronds; i++) {
        const a = seed * Math.PI * 2 + (i * Math.PI * 2) / fronds;
        const len = Math.max(0.9, Math.min(w, d) * (0.44 + (i % 3) * 0.08));
        const mat = i % 3 === 0 ? pal.leafCanopy : i % 3 === 1 ? pal.leafMid : pal.leafDeep;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, len), mat);
        frond.position.set(Math.cos(a) * len * 0.46, stemH + h * 0.22 + (i % 2) * 0.12, Math.sin(a) * len * 0.46);
        frond.rotation.y = -a + Math.PI / 2;
        frond.rotation.x = -0.38 - (i % 3) * 0.12;
        group.add(frond);
      }
      if (seed > 0.45) {
        addCyl(group, pal.flower, 0, stemH + h * 0.35, 0, 0.08, 0.14, h * 0.34, 6);
      }
      break;
    }

    case "vine_column": {
      // Broken fluted temple drum column wrapped in strangler-fig roots and blooming jungle vines
      addBox(group, pal.limestoneDark, 0, 0.22, 0, w * 0.94, 0.44, d * 0.94);
      const shaftH = Math.max(1.2, h - 0.55);
      addCyl(group, pal.limestone, 0, 0.44 + shaftH * 0.5, 0, w * 0.36, w * 0.4, shaftH, 10);
      // Drum seams
      for (const f of [0.33, 0.67]) {
        addCyl(group, pal.carvedStone, 0, 0.44 + shaftH * f, 0, w * 0.41, w * 0.41, 0.1, 10);
      }
      // Broken top drum + moss cushion
      addCyl(group, pal.limestoneLight, 0.06, 0.44 + shaftH + 0.12, -0.04, w * 0.3, w * 0.36, 0.26, 8, 0.14, 0.4, -0.1);
      addCyl(group, pal.mossBright, 0, 0.44 + shaftH + 0.04, 0, w * 0.34, w * 0.36, 0.1, 8);
      // Spiralling strangler-fig roots & foliage
      for (let i = 0; i < 4; i++) {
        const a = seed * 3 + i * (Math.PI / 2);
        const vy = 0.44 + shaftH * (0.22 + i * 0.18);
        addBox(group, pal.vine, Math.cos(a) * w * 0.39, vy, Math.sin(a) * d * 0.39, 0.14, shaftH * 0.42, 0.14, 0.18, -a, 0.22);
        addBox(group, pal.leafMid, Math.cos(a + 0.4) * w * 0.42, vy + 0.18, Math.sin(a + 0.4) * d * 0.42, 0.28, 0.18, 0.28, 0.2, a, 0);
      }
      break;
    }
  }
}

/** Deterministic non-colliding Mesoamerican step-fret trims, carved relief
 *  cornices, root tendrils, and weathered stone caps applied to Verdant Ruins'
 *  bare concrete/reinforced cover and platform blocks so the courtyard and
 *  sanctuaries read as ancient overgrown ruins rather than grey boxes. */
export function buildVerdantMasonryDressing(scene: THREE.Scene, cover: readonly CoverBox[]): THREE.Mesh[] {
  const pal = verdantPalette();
  const statics: THREE.Mesh[] = [];

  const place = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = h >= 0.4;
    m.receiveShadow = true;
    scene.add(m);
    statics.push(m);
    return m;
  };

  for (const c of cover) {
    if (c.environmentId || c.ladder) continue;
    const kind = c.kind ?? "cover";
    const [cx, cy, cz] = c.pos;
    const [hx, hy, hz] = c.size;
    const fullW = hx * 2;
    const fullH = hy * 2;
    const fullD = hz * 2;
    const topY = cy + hy;
    const botY = cy - hy;
    const seed = propSeed(cx, cz, 109);

    // Dress elevated platforms (catwalks, shrine decks, central temple dais) with carved stone cornices & corner finials
    if (kind === "platform" && fullW >= 3 && fullD >= 2.2) {
      const trimH = Math.min(0.24, fullH * 0.45);
      // North/south cornice ledges (proud by only 4cm so zero gameplay interference)
      for (const sz of [-1, 1]) {
        place(pal.carvedStone, cx, topY - trimH * 0.55, cz + sz * (hz + 0.035), fullW + 0.08, trimH, 0.07);
      }
      for (const sx of [-1, 1]) {
        place(pal.carvedStone, cx + sx * (hx + 0.035), topY - trimH * 0.55, cz, 0.07, trimH, fullD + 0.08);
      }
      // Jade/gold step-fret accents along broad temple platforms
      if (fullW >= 7 && fullD >= 7) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            place(pal.gold, cx + sx * (hx - 0.28), topY + 0.025, cz + sz * (hz - 0.28), 0.52, 0.05, 0.52);
          }
        }
      }
      continue;
    }

    // Dress hard masonry cover walls & low stone blocks (skip breakable/penetrable materials)
    if (kind !== "cover") continue;
    if (c.material && c.material !== "concrete" && c.material !== "reinforced") continue;
    if (c.ballisticId) continue;
    // Skip generated outer map border walls (huge 60m+ perimeter segments) except subtle base moss
    if (Math.max(fullW, fullD) > 45) continue;

    // Tall pillars (e.g. sight-blocking obelisk pillars 1.2x6x1.2)
    if (fullW <= 1.8 && fullD <= 1.8 && fullH >= 3.6) {
      place(pal.limestoneDark, cx, botY + 0.18, cz, fullW + 0.14, 0.36, fullD + 0.14);
      place(pal.carvedStone, cx, topY - 0.18, cz, fullW + 0.16, 0.32, fullD + 0.16);
      place(pal.gold, cx, cy + fullH * 0.12, cz, fullW + 0.08, 0.14, fullD + 0.08);
      for (const sz of [-1, 1]) {
        place(pal.jadeGlow, cx, cy + fullH * 0.12, cz + sz * (hz + 0.045), fullW * 0.36, 0.42, 0.04);
      }
      continue;
    }

    // Low crate-sized stone blocks & chest-high ruin walls: add weathered stone cap + base plinth + occasional vine/jade relief
    if (fullH >= 0.85 && fullH <= 5.5 && fullW >= 1.4 && fullD >= 0.8) {
      // Chiseled coping cornice near top edge (kept flush in Y so standing height never changes)
      place(pal.limestoneLight, cx, topY - 0.09, cz, fullW + 0.07, 0.16, fullD + 0.07);
      if (botY <= 0.05) {
        place(pal.limestoneDark, cx, 0.1, cz, fullW + 0.09, 0.2, fullD + 0.09);
      }
      // Carved relief band on longer walls
      if (Math.max(fullW, fullD) >= 5.2 && fullH >= 1.4) {
        const alongX = fullW >= fullD;
        const span = alongX ? fullW : fullD;
        const count = Math.min(5, Math.max(2, Math.floor(span / 2.8)));
        for (let i = 0; i < count; i++) {
          const offset = (-0.5 + (i + 0.5) / count) * (span * 0.78);
          const mat = (i + Math.round(seed * 5)) % 3 === 0 ? pal.jade : pal.carvedStone;
          if (alongX) {
            for (const sz of [-1, 1]) {
              place(mat, cx + offset, cy + 0.08, cz + sz * (hz + 0.035), 0.68, 0.28, 0.05);
            }
          } else {
            for (const sx of [-1, 1]) {
              place(mat, cx + sx * (hx + 0.035), cy + 0.08, cz + offset, 0.05, 0.28, 0.68);
            }
          }
        }
      }
      // Trailing moss & vine strip on half of blocks
      if (seed > 0.42) {
        const alongX = fullW >= fullD;
        const vLen = Math.min(fullH * 0.62, 1.15);
        if (alongX) {
          place(pal.vine, cx + (seed - 0.5) * fullW * 0.5, topY - vLen * 0.5, cz + (seed > 0.7 ? 1 : -1) * (hz + 0.04), 0.16, vLen, 0.05);
        } else {
          place(pal.vine, cx + (seed > 0.7 ? 1 : -1) * (hx + 0.04), topY - vLen * 0.5, cz + (seed - 0.5) * fullD * 0.5, 0.05, vLen, 0.16);
        }
      }
    }
  }

  // Distant Mesoamerican stepped temple-pyramids & misty jungle karst cliffs outside the playable wall ring
  // Purely scenic skybox silhouette landmarks (far outside walkable regions at r ≈ 175–220m)
  const backdropPyramids: [number, number, number, number, number][] = [
    [0, -192, 46, 32, 0],
    [178, -96, 38, 26, 0.35],
    [-168, -82, 36, 24, -0.28],
    [164, 118, 42, 29, -0.4],
    [-156, 134, 40, 27, 0.3],
  ];
  for (const [bx, bz, bw, bh, rot] of backdropPyramids) {
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const frac = 1 - t * 0.16;
      const tierH = (bh * 0.78) / tiers;
      const ty = (t + 0.5) * tierH;
      place(t % 2 === 0 ? pal.limestoneDark : pal.limestone, bx, ty, bz, bw * frac, tierH, bw * frac, rot);
    }
    const sanctuaryY = bh * 0.78;
    place(pal.carvedStone, bx, sanctuaryY + bh * 0.09, bz, bw * 0.28, bh * 0.18, bw * 0.24, rot);
    place(pal.moss, bx, sanctuaryY + bh * 0.19, bz, bw * 0.3, 0.5, bw * 0.26, rot);
    place(pal.jadeGlow, bx, sanctuaryY + bh * 0.08, bz, bw * 0.08, bh * 0.08, bw * 0.26, rot);
  }

  return statics;
}
