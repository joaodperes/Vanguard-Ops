/** Design limits around stair flights, shared by every map builder, the map
 *  compiler and the content validator.
 *
 * A staircase is only usable if the treads near its top are not capped: the
 * player has to stand at full height on every step, otherwise they walk into
 * the underside of a roof slab, a mezzanine, a deck or a railing and can never
 * climb out. Instead of patching that building by building, the limits below
 * are the single source of truth:
 *
 *  - builders carve their openings with `stairWellSpan()` (so a hatch is always
 *    sized from the flight, never from a fixed square), and
 *  - the map compiler runs `openStairWells()` over the final collision set, so
 *    authored geometry from any map — including hand-written JSON — cannot ship
 *    a capped flight either.
 */
import type { CoverBox, MapDef, Vec3 } from "./game-protocol";

/** Full standing height an actor needs above a tread. */
export const STAIR_HEADROOM_M = 1.8;
/** An obstruction within one step of the tread is a landing to walk onto, not a
 *  ceiling: only geometry more than this far above a tread can cap it. */
export const STAIR_STEP_ALLOWANCE_M = 0.55;
/** Openings are cut a little wider than the tread footprint so shoulders and
 *  the camera never clip the sill. */
export const STAIR_WELL_MARGIN_M = 0.3;
/** Smallest piece a carved slab may be split into; anything thinner is noise. */
export const STAIR_MIN_FRAGMENT_M = 0.05;

const EPSILON = 0.01;

const treadTop = (box: CoverBox) => box.pos[1] + box.size[1];
const boxBottom = (box: CoverBox) => box.pos[1] - box.size[1];

interface Span { x0: number; x1: number; z0: number; z1: number }

const spanOf = (box: CoverBox): Span => ({
  x0: box.pos[0] - box.size[0], x1: box.pos[0] + box.size[0],
  z0: box.pos[2] - box.size[2], z1: box.pos[2] + box.size[2],
});

const spanOverlaps = (a: Span, b: Span) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > EPSILON &&
  Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > EPSILON;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Flight geometry the well must clear: every tread that would otherwise pass
 *  under covering geometry with less than a player's height of headroom.
 *  `run` is how far the opening has to reach past the top of the flight. */
export interface StairWellSpanInput {
  /** Tread depth, metres. */
  tread: number;
  /** Run of the whole flight, metres. */
  runLength: number;
  /** Total rise of the flight, metres (top tread's height above its base). */
  rise: number;
  /** Thickness of the slab the flight emerges through, metres. */
  slabThickness?: number;
  headroom?: number;
}

export function stairWellSpan(input: StairWellSpanInput): { run: number; treads: number } {
  const tread = Math.max(0.05, input.tread);
  const runLength = Math.max(tread, input.runLength);
  const rise = Math.max(0.05, input.rise);
  const headroom = Math.max(0.5, input.headroom ?? STAIR_HEADROOM_M);
  const slab = Math.max(0, input.slabThickness ?? 0.32);
  const perMetre = rise / runLength;                     // rise per metre of run
  // Height above the base a tread must reach for the slab to clear the player.
  const needed = headroom + slab;
  if (perMetre <= 0) return { run: runLength, treads: Math.ceil(runLength / tread) };
  const clearRun = Math.min(runLength, needed / perMetre + tread);
  return { run: clearRun, treads: Math.max(1, Math.ceil(clearRun / tread)) };
}

export interface StairBlockage {
  tread: Vec3;
  treadTop: number;
  blocker: string;
  blockerPos: Vec3;
  headroom: number;
}

export interface StairBlockageHit extends StairBlockage {
  treadIndex: number;
  blockerIndex: number;
}

/** Every place a tread is capped below `minHeadroom`. Geometry only: runs in
 *  tests, in the map compiler and in the content validator. */
export function findStairBlockages(
  cover: readonly CoverBox[],
  minHeadroom = STAIR_HEADROOM_M,
): StairBlockageHit[] {
  const hits: StairBlockageHit[] = [];
  for (let t = 0; t < cover.length; t++) {
    const tread = cover[t];
    if (tread.kind !== "stair" || tread.ladder) continue;
    const top = treadTop(tread);
    const treadSpan = spanOf(tread);
    for (let b = 0; b < cover.length; b++) {
      if (b === t) continue;
      const blocker = cover[b];
      if (blocker.kind === "stair" || blocker.kind === "accent") continue;
      const bottom = boxBottom(blocker);
      if (bottom < top + STAIR_STEP_ALLOWANCE_M) continue;
      if (bottom > top + minHeadroom) continue;
      if (!spanOverlaps(treadSpan, spanOf(blocker))) continue;
      hits.push({
        tread: [...tread.pos] as Vec3, treadTop: top,
        blocker: blocker.kind ?? "solid", blockerPos: [...blocker.pos] as Vec3,
        headroom: Math.round((bottom - top) * 100) / 100,
        treadIndex: t, blockerIndex: b,
      });
    }
  }
  return hits.sort((a, b) => a.headroom - b.headroom ||
    a.treadIndex - b.treadIndex || a.blockerIndex - b.blockerIndex);
}

/** Public audit shape: the capped treads of a compiled map. */
export function stairHeadroomIssues(
  map: Pick<MapDef, "cover">,
  minHeadroom = STAIR_HEADROOM_M,
): StairBlockage[] {
  return findStairBlockages(map.cover, minHeadroom).map(
    ({ tread, treadTop, blocker, blockerPos, headroom }) =>
      ({ tread, treadTop, blocker, blockerPos, headroom }),
  );
}

/** Merge overlapping/touching openings so one slab is never carved twice. */
function mergeSpans(spans: readonly Span[], margin: number): Span[] {
  const grown = spans.map(s => ({
    x0: s.x0 - margin, x1: s.x1 + margin, z0: s.z0 - margin, z1: s.z1 + margin,
  }));
  const merged: Span[] = [];
  for (const span of grown) {
    const hit = merged.find(m => spanOverlaps(m, span) ||
      (m.x0 <= span.x1 + 0.2 && span.x0 <= m.x1 + 0.2 &&
       m.z0 <= span.z1 + 0.2 && span.z0 <= m.z1 + 0.2));
    if (!hit) { merged.push({ ...span }); continue; }
    hit.x0 = Math.min(hit.x0, span.x0); hit.x1 = Math.max(hit.x1, span.x1);
    hit.z0 = Math.min(hit.z0, span.z0); hit.z1 = Math.max(hit.z1, span.z1);
  }
  return merged;
}

/** Split one slab around a rectangular opening, keeping its identity on the
 *  largest surviving piece. */
function carveAround(
  box: CoverBox, opening: Span, inheritedId: boolean,
): CoverBox[] {
  const own = spanOf(box);
  const ix0 = clamp(opening.x0, own.x0, own.x1), ix1 = clamp(opening.x1, own.x0, own.x1);
  const iz0 = clamp(opening.z0, own.z0, own.z1), iz1 = clamp(opening.z1, own.z0, own.z1);
  if (ix1 - ix0 <= EPSILON || iz1 - iz0 <= EPSILON) return [box];
  const pieces: CoverBox[] = [];
  const push = (x0: number, x1: number, z0: number, z1: number) => {
    const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    if (hx <= STAIR_MIN_FRAGMENT_M || hz <= STAIR_MIN_FRAGMENT_M) return;
    const piece: CoverBox = {
      ...box,
      pos: [(x0 + x1) / 2, box.pos[1], (z0 + z1) / 2] as Vec3,
      size: [hx, box.size[1], hz] as Vec3,
    };
    pieces.push(piece);
  };
  push(own.x0, ix0, own.z0, own.z1);       // west of the well
  push(ix1, own.x1, own.z0, own.z1);       // east of the well
  push(ix0, ix1, own.z0, iz0);             // south of the well
  push(ix0, ix1, iz1, own.z1);             // north of the well
  if (!pieces.length) return [box];
  if (!inheritedId) return pieces;
  // Destructible cover stays destructible after the split: every piece keeps a
  // unique, derivable id (the vocabulary contract forbids penetrable geometry
  // that can never break) and the original prefix, so existing id checks and
  // per-material behaviour still match.
  return pieces.map((piece, i) => ({ ...piece, ballisticId: `${box.ballisticId}~${i + 1}` }));
}

/** Open a well through every slab, deck, mezzanine or railing that caps a
 *  flight. Pure and deterministic: the client and the authoritative server
 *  compile the identical collision set from it. */
export function openStairWells(cover: readonly CoverBox[]): CoverBox[] {
  if (!cover.length) return [...cover];
  const hits = findStairBlockages(cover);
  if (!hits.length) return [...cover];
  const openingsByBlocker = new Map<number, Span[]>();
  for (const hit of hits) {
    const list = openingsByBlocker.get(hit.blockerIndex) ?? [];
    list.push(spanOf(cover[hit.treadIndex]));
    openingsByBlocker.set(hit.blockerIndex, list);
  }
  const result: CoverBox[] = [];
  for (let i = 0; i < cover.length; i++) {
    const openings = openingsByBlocker.get(i);
    if (!openings?.length) { result.push(cover[i]); continue; }
    const box = cover[i];
    let pieces: CoverBox[] = [box];
    for (const opening of mergeSpans(openings, STAIR_WELL_MARGIN_M)) {
      pieces = pieces.flatMap(piece => carveAround(piece, opening, !!box.ballisticId));
    }
    result.push(...pieces);
  }
  return result;
}
