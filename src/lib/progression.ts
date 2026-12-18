/** Equipment progression stops at the final current weapon tier. Lifetime XP
 * remains intact; post-cap matches advance Career Contracts. */
export const MAX_PLAYER_LEVEL = 40;

/** Preserves the L1–L20 early ramp while easing the steep L21–L40 late-game cliff (~22% smoother from L30–L40). */
export function totalXpForLevel(level: number): number {
  const bounded = Number.isNaN(level) ? 1 : Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  const scale = bounded <= 20 ? bounded : 20 + (bounded - 20) * 0.65;
  return Math.round(15 * (bounded - 1) * (bounded - 1) * scale);
}

export function levelForXp(xp: number): number {
  if (Number.isNaN(xp) || xp <= 0) return 1;
  let low = 1, high = MAX_PLAYER_LEVEL;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (totalXpForLevel(mid) <= xp) low = mid;
    else high = mid - 1;
  }
  return low;
}

export function xpProgressInLevel(xp: number): { current: number; needed: number; level: number } {
  const level = levelForXp(xp);
  if (level === MAX_PLAYER_LEVEL) return { current: 0, needed: 0, level };
  const base = totalXpForLevel(level);
  return { current: Math.max(0, xp - base), needed: totalXpForLevel(level + 1) - base, level };
}
