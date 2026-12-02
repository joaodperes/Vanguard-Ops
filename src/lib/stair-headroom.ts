/** Can an actor actually get off the top of a staircase?
 *
 * A flight is only usable if the treads near the top are not capped by a roof
 * slab, a deck, a catwalk or a railing: the player has to be able to stand at
 * full height on every step, otherwise they walk into the underside of the
 * geometry and can never climb out. Geometry-only, so it runs in tests.
 */
import type { CoverBox, MapDef, Vec3 } from "./game-protocol";

export const PLAYER_HEIGHT_CLEARANCE = 1.8;
/** A tread is only "blocked" if the obstruction is more than one step above it:
 *  a landing flush with the top step is a place to walk, not a ceiling. */
export const STEP_ALLOWANCE = 0.55;

export interface StairBlockage {
  tread: Vec3;
  treadTop: number;
  blocker: string;
  blockerPos: Vec3;
  headroom: number;
}

const overlaps = (a: CoverBox, b: CoverBox) =>
  Math.min(a.pos[0] + a.size[0], b.pos[0] + b.size[0]) - Math.max(a.pos[0] - a.size[0], b.pos[0] - b.size[0]) > 0.05 &&
  Math.min(a.pos[2] + a.size[2], b.pos[2] + b.size[2]) - Math.max(a.pos[2] - a.size[2], b.pos[2] - b.size[2]) > 0.05;

/** Treads whose headroom is under `minHeadroom` (default: a player's height). */
export function stairHeadroomIssues(
  map: Pick<MapDef, "cover">,
  minHeadroom = PLAYER_HEIGHT_CLEARANCE,
): StairBlockage[] {
  const cover = map.cover.filter(box => box.kind !== "accent");
  const treads = cover.filter(box => box.kind === "stair");
  const issues: StairBlockage[] = [];
  for (const tread of treads) {
    const treadTop = tread.pos[1] + tread.size[1];
    for (const blocker of cover) {
      if (blocker === tread || blocker.kind === "stair") continue;
      const bottom = blocker.pos[1] - blocker.size[1];
      if (bottom < treadTop + STEP_ALLOWANCE || bottom > treadTop + minHeadroom) continue;
      if (!overlaps(tread, blocker)) continue;
      issues.push({
        tread: [...tread.pos] as Vec3, treadTop,
        blocker: blocker.kind ?? "solid", blockerPos: [...blocker.pos] as Vec3,
        headroom: Math.round((bottom - treadTop) * 100) / 100,
      });
    }
  }
  return issues.sort((a, b) => a.headroom - b.headroom);
}
