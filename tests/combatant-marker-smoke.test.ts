/** Round 14b — markers must respect smoke, and the local player must never own
 *  a third-person body.
 *
 *  Two reports, one theme: things that exist only on the client.
 *   1. "Enemy rings on the ground are still visible through smoke." The team
 *      ring at a combatant's feet is a flat decal and smoke writes no depth, so
 *      it stayed painted on the floor while the body above it disappeared.
 *   2. "There is a fake duplicate of me standing at spawn with my name, my skin
 *      and my weapon." A snapshot that arrives before the server tells us our
 *      own id builds a body for ourselves; nothing simulated it, so it never
 *      fired, never died and never appeared on the scoreboard.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  combatantMarkerVisible,
  combatantMarkers,
  friendlyMarkerVisible,
} from "../src/lib/combatant-markers";

const clear = { alive: true, detailsVisible: true, inSmoke: false };

describe("world markers and smoke", () => {
  test("an exposed, living combatant keeps every marker", () => {
    expect(combatantMarkers(clear, true)).toEqual({ name: true, healthBar: true, groundRing: true });
  });

  test("smoke hides the name plate, the health bar and the ring at the feet", () => {
    const smoked = combatantMarkers({ ...clear, inSmoke: true }, true);
    expect(smoked).toEqual({ name: false, healthBar: false, groundRing: false });
  });

  test("the ground ring follows the name plate exactly, never the health-bar toggle", () => {
    // Turning name plates off must not resurrect the ring through smoke: the
    // ring is gated by smoke, not by the health-bar preference.
    const noBars = combatantMarkers(clear, false);
    expect(noBars.healthBar).toBe(false);
    expect(noBars.groundRing).toBe(true);
    expect(combatantMarkers({ ...clear, inSmoke: true }, false).groundRing).toBe(false);
  });

  test("corpses and distance-culled combatants show nothing", () => {
    expect(combatantMarkerVisible({ ...clear, alive: false })).toBe(false);
    expect(combatantMarkerVisible({ ...clear, detailsVisible: false })).toBe(false);
    expect(combatantMarkerVisible({ ...clear, alive: false, inSmoke: true })).toBe(false);
  });

  test("the ally chevron is hidden in smoke, for enemies, and for ourselves", () => {
    const ally = { ...clear, teamMode: true, sameTeam: true, isSelf: false };
    expect(friendlyMarkerVisible(ally)).toBe(true);
    expect(friendlyMarkerVisible({ ...ally, inSmoke: true })).toBe(false);
    expect(friendlyMarkerVisible({ ...ally, sameTeam: false })).toBe(false);
    expect(friendlyMarkerVisible({ ...ally, isSelf: true })).toBe(false);
    expect(friendlyMarkerVisible({ ...ally, teamMode: false })).toBe(false);
    expect(friendlyMarkerVisible({ ...ally, alive: false })).toBe(false);
  });
});

/** The engine needs WebGL, so the wiring is checked at the source level: these
 *  are the two structural invariants that made the bugs possible. */
describe("engine wiring", () => {
  const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");

  test("the team ring is driven by the shared marker rule, not created and forgotten", () => {
    expect(engine).toContain('import { combatantMarkers, friendlyMarkerVisible } from "./combatant-markers";');
    expect(engine).toContain("c.teamRing.visible = markers.groundRing;");
    // Created at the feet of every combatant…
    expect(engine).toContain("c.teamRing = ring;");
    // …and hidden again on every death path (death animation finished, dying,
    // corpse) so a fallen body never leaves a ring behind either.
    const hides = engine.match(/c\.teamRing\.visible = false;/g) ?? [];
    expect(hides.length).toBeGreaterThanOrEqual(3);
  });

  test("no third-person body is ever built for the local player", () => {
    const body = engine.slice(engine.indexOf("private addCombatantMesh"));
    const guard = body.slice(0, body.indexOf("const skin"));
    expect(guard).toContain("if (c.isSelf || c.id === this.selfId) return;");
  });

  test("a late self id reclaims any body that was built before it arrived", () => {
    expect(engine).toContain("private dropSelfBody(c: Combatant): void");
    expect(engine).toContain("private reclaimSelfCombatants(): void");
    // Both hand-outs of the local id ("joined" and "roomJoined") reclaim.
    const reclaims = engine.match(/this\.reclaimSelfCombatants\(\);/g) ?? [];
    expect(reclaims.length).toBe(2);
    // And an entry repaired mid-snapshot drops its clone too.
    expect(engine).toContain("if (c && !c.isSelf && p.id === this.selfId) this.dropSelfBody(c);");
  });
});
