/** Cosmetic masonry dressing for Emberhold's curtain walls, towers and keeps.
 *
 * Pure, deterministic geometry grammar shared with the renderer and tests:
 * arrow slits with dressed sills, moss/lichen growth near the base, cracks and
 * spalled chips, and rubble that hugs the wall foot. Nothing here creates
 * collision. Every piece either lies on a wall face or sits within 0.4 units of
 * it, inside the strip the player capsule can never occupy, so no visible
 * decoration is ever walk-through. Timber (ballistic) parts and low furniture
 * are never dressed.
 */
import type { CoverBox } from "./game-protocol";

export type CastleWallFace = "north" | "south" | "east" | "west";
export type CastleWallDetailKind = "arrow_slit" | "slit_sill" | "moss" | "crack" | "chip" | "rubble";
export interface CastleWallDetail {
  kind: CastleWallDetailKind;
  /** World-space centre of the detail volume. */
  x: number; y: number; z: number;
  /** Full extents along world X/Y/Z. */
  w: number; h: number; d: number;
  face: CastleWallFace;
  /** Deterministic 0–1 variation seed for the renderer (tint, rotation). */
  seed: number;
}
export interface CastleWall {
  box: CoverBox;
  faces: CastleWallFace[];
  lengthAxis: "x" | "z";
  length: number;
  baseY: number;
  topY: number;
}

/** Minimum dressed height: battlement-high walls receive slits, low crates do not. */
export const CASTLE_WALL_MIN_HEIGHT = 4.4;
/** Walls thicker than this are towers/keeps and get slits on all four faces. */
export const CASTLE_WALL_THIN = 2.4;
/** Rubble never protrudes further than this from the wall (player radius is 0.45). */
export const CASTLE_RUBBLE_MAX_PROUD = 0.4;
export const CASTLE_SLIT_HEIGHT = 1.25;
export const CASTLE_SLIT_WIDTH = 0.26;
export const CASTLE_SLIT_SPACING = 4.6;

function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Solid masonry boxes that read as walls: tall, ground-standing, not timber. */
export function castleWalls(cover: readonly CoverBox[]): CastleWall[] {
  const walls: CastleWall[] = [];
  for (const box of cover) {
    if (box.environmentId || box.ladder) continue;
    const kind = box.kind ?? "cover";
    if (kind !== "solid" && kind !== "cover") continue;
    if (box.ballisticId) continue; // wooden/destructible parts are dressed by their own models
    const [hx, hy, hz] = box.size;
    const width = hx * 2, depth = hz * 2, height = hy * 2;
    const baseY = box.pos[1] - hy, topY = box.pos[1] + hy;
    if (height < CASTLE_WALL_MIN_HEIGHT || baseY > 1.2) continue;
    if (width < 1.6 || depth < 1.6) continue;
    if (width < 3.2 && depth < 3.2) continue;
    const thin = Math.min(width, depth) <= CASTLE_WALL_THIN;
    const lengthAxis: "x" | "z" = width >= depth ? "x" : "z";
    const faces: CastleWallFace[] = thin
      ? (lengthAxis === "x" ? ["north", "south"] : ["east", "west"])
      : ["north", "south", "east", "west"];
    walls.push({ box, faces, lengthAxis, length: Math.max(width, depth), baseY, topY });
  }
  return walls;
}

/** Outward normal and the in-plane horizontal axis for a wall face. */
function faceFrame(face: CastleWallFace): { nx: number; nz: number; along: "x" | "z" } {
  switch (face) {
    case "north": return { nx: 0, nz: -1, along: "x" };
    case "south": return { nx: 0, nz: 1, along: "x" };
    case "east": return { nx: 1, nz: 0, along: "z" };
    case "west": return { nx: -1, nz: 0, along: "z" };
  }
}

export function castleWallDressing(cover: readonly CoverBox[]): CastleWallDetail[] {
  const out: CastleWallDetail[] = [];
  for (const wall of castleWalls(cover)) {
    const { box, baseY, topY } = wall;
    const [hx, , hz] = box.size;
    const cx = box.pos[0], cz = box.pos[2];
    const id = `${Math.round(cx * 10)}:${Math.round(cz * 10)}:${Math.round(baseY * 10)}`;
    const length = wall.length;
    const height = topY - baseY;
    for (const face of wall.faces) {
      const frame = faceFrame(face);
      const alongX = frame.along === "x";
      const faceCoord = alongX ? cz + frame.nz * hz : cx + frame.nx * hx;
      const seedBase = `${id}:${face}`;
      // Place a detail on this face: `along` is the offset from the wall centre
      // along its length, `proud` is where the detail starts outside the face
      // and `thick` how far it extends. Flat details start flush (their back
      // face is culled against the wall); rubble starts just off the wall.
      const place = (kind: CastleWallDetailKind, along: number, y: number, w: number, h: number, proud: number, thick: number, seed: number) => {
        const [x, z] = alongX
          ? [cx + along, faceCoord + frame.nz * (proud + thick / 2)]
          : [faceCoord + frame.nx * (proud + thick / 2), cz + along];
        out.push({ kind, x, y, z, w: alongX ? w : thick, h, d: alongX ? thick : w, face, seed });
      };
      // Arrow loops sit above head height on the wall's outer and inner faces.
      const slitY = Math.max(baseY + 3.1, topY - 1.55);
      if (slitY - CASTLE_SLIT_HEIGHT / 2 > baseY + 2.2 && length >= 3.4) {
        const count = Math.max(1, Math.floor((length - 1.6) / CASTLE_SLIT_SPACING) + 1);
        const span = length - 2.2;
        for (let i = 0; i < count; i++) {
          const along = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1);
          const seed = hash01(seedBase + ":slit:" + i);
          // Narrow vertical loop with a splayed sill below and a lintel above.
          place("arrow_slit", along, slitY, CASTLE_SLIT_WIDTH, CASTLE_SLIT_HEIGHT, 0, .05, seed);
          place("slit_sill", along, slitY - CASTLE_SLIT_HEIGHT / 2 - .09, CASTLE_SLIT_WIDTH + .5, .16, 0, .11, seed);
          place("slit_sill", along, slitY + CASTLE_SLIT_HEIGHT / 2 + .09, CASTLE_SLIT_WIDTH + .42, .14, 0, .09, seed);
        }
      }
      // Damp-footed moss and lichen: irregular patches low on the face.
      const mossCount = Math.min(5, Math.max(1, Math.floor(length / 3.4)));
      for (let i = 0; i < mossCount; i++) {
        const seed = hash01(seedBase + ":moss:" + i);
        const along = (i + .5) / mossCount * (length - 1.2) - (length - 1.2) / 2 + (seed - .5) * .9;
        const patchW = .9 + hash01(seedBase + ":mw:" + i) * 1.6;
        const patchH = .55 + hash01(seedBase + ":mh:" + i) * 1.1;
        const y = baseY + .25 + patchH / 2 + hash01(seedBase + ":my:" + i) * Math.min(1.2, height * .18);
        place("moss", along, y, patchW, patchH, 0, .02, seed);
      }
      // Weathering cracks and spalled chips, denser on tall ramparts.
      const crackCount = height >= 7 ? 2 : 1;
      for (let i = 0; i < crackCount; i++) {
        const seed = hash01(seedBase + ":crack:" + i);
        const along = (hash01(seedBase + ":ca:" + i) - .5) * Math.max(0, length - 2.4);
        const y = baseY + 1.6 + hash01(seedBase + ":cy:" + i) * Math.max(.4, height - 3.2);
        place("crack", along, y, .07 + seed * .05, .7 + hash01(seedBase + ":cl:" + i) * 1.1, 0, .016, seed);
        place("crack", along + (seed - .5) * .5, y - .35, .06 + seed * .04, .5, 0, .016, seed);
        place("chip", along + (seed - .5) * 1.1, y + .3, .35 + seed * .5, .22 + seed * .3, 0, .012, seed);
      }
      // Fallen masonry hugs the foot of the wall, inside the capsule-free strip.
      const rubbleCount = Math.min(4, Math.max(1, Math.floor(length / 4)));
      for (let i = 0; i < rubbleCount; i++) {
        const seed = hash01(seedBase + ":rubble:" + i);
        const size = .28 + seed * .3;
        const along = (i + .5) / rubbleCount * (length - 1.4) - (length - 1.4) / 2 + (seed - .5) * 1.2;
        const proud = Math.min(CASTLE_RUBBLE_MAX_PROUD - size / 2, .12 + hash01(seedBase + ":rp:" + i) * .18);
        place("rubble", along, baseY + size * .42, size, size * .84, proud, size, seed);
      }
    }
  }
  return out;
}
