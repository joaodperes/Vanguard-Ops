/** Map edition aliases shared by protocol, content, and completion code.
 * Keep this module free of game-data/game-protocol imports: both of those
 * modules depend on map identity in one direction or the other.
 */
export const MAP_EDITION_ALIASES: Readonly<Record<string, string>> = {
  arena_neon: "terminal",
};

/** Resolve a stored/legacy map edition without validating catalog membership. */
export function canonicalMapEditionId(id: string): string {
  return MAP_EDITION_ALIASES[id] ?? id;
}
