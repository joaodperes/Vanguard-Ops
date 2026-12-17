/** Most Wanted (`bounty`) — the mode that replaced Frontier.
 *
 *  The interesting part of this mode is entirely arithmetic, so the arithmetic
 *  is tested directly: what the mark is worth, who carries it, and what a kill
 *  pays. The registration tests exist because a mode is only real once every
 *  table that enumerates `GameMode` knows about it.
 */
import { readFileSync } from "fs";
import { describe, expect, test } from "bun:test";
import {
  BOUNTY_BASE_VALUE, BOUNTY_ESCALATION_MS, BOUNTY_ESCALATION_STEP, BOUNTY_KILL_POINTS, BOUNTY_MAX_VALUE,
  bountyAward, bountyLeader, bountyMark, bountyReconcile, bountyValue, createBountyState,
} from "../src/lib/bounty-rules";
import { DEFAULT_CONFIG, MAP_LIST, isFreeForAllMode, mapAllowedForMode } from "../src/lib/game-protocol";
import { MATCH_MODES } from "../src/lib/game-data";
import { matchHudInfo } from "../src/lib/match-hud";

describe("Most Wanted rules", () => {
  test("the mark starts at the base value and escalates on a fixed clock", () => {
    const state = bountyMark(createBountyState(), "alpha", 1000);
    expect(bountyValue(state, 1000)).toBe(BOUNTY_BASE_VALUE);
    expect(bountyValue(state, 1000 + BOUNTY_ESCALATION_MS - 1)).toBe(BOUNTY_BASE_VALUE);
    expect(bountyValue(state, 1000 + BOUNTY_ESCALATION_MS)).toBe(BOUNTY_BASE_VALUE + BOUNTY_ESCALATION_STEP);
    expect(bountyValue(state, 1000 + BOUNTY_ESCALATION_MS * 2)).toBe(BOUNTY_BASE_VALUE + BOUNTY_ESCALATION_STEP * 2);
  });

  test("a bounty stops growing so one leader cannot be worth the whole match", () => {
    const state = bountyMark(createBountyState(), "alpha", 0);
    expect(bountyValue(state, BOUNTY_ESCALATION_MS * 500)).toBe(BOUNTY_MAX_VALUE);
  });

  test("there is no value without a target", () => {
    expect(bountyValue(createBountyState(), 999999)).toBe(0);
  });

  test("re-marking the same player never resets the clock", () => {
    const first = bountyMark(createBountyState(), "alpha", 1000);
    const again = bountyMark(first, "alpha", 40000);
    expect(again).toEqual(first);
    expect(bountyValue(again, 1000 + BOUNTY_ESCALATION_MS)).toBeGreaterThan(BOUNTY_BASE_VALUE);
  });

  test("marking somebody else restarts the clock", () => {
    const first = bountyMark(createBountyState(), "alpha", 1000);
    const swapped = bountyMark(first, "bravo", 30000);
    expect(swapped.targetId).toBe("bravo");
    expect(bountyValue(swapped, 30000)).toBe(BOUNTY_BASE_VALUE);
  });

  test("dropping the Most Wanted pays the full bounty and clears the mark", () => {
    const state = bountyMark(createBountyState(), "alpha", 0);
    const now = BOUNTY_ESCALATION_MS * 2;
    const award = bountyAward(state, "alpha", now);
    expect(award.points).toBe(bountyValue(state, now));
    expect(award.collected).toBe(award.points);
    expect(award.tookTheMark).toBe(true);
    expect(award.state.targetId).toBeNull();
  });

  test("an ordinary kill pays one point and leaves the mark alone", () => {
    const state = bountyMark(createBountyState(), "alpha", 0);
    const award = bountyAward(state, "bravo", 5000);
    expect(award.points).toBe(BOUNTY_KILL_POINTS);
    expect(award.collected).toBe(0);
    expect(award.tookTheMark).toBe(false);
    expect(award.state).toEqual(state);
  });

  test("the mark goes to the hottest living operative", () => {
    const candidates = [
      { id: "alpha", score: 4 },
      { id: "bravo", score: 9 },
      { id: "charlie", score: 9 },
      { id: "delta", score: 12, alive: false },
    ];
    // charlie wins the tie on id order, and the dead leader is skipped.
    expect(bountyLeader(candidates)).toBe("bravo");
    expect(bountyLeader(candidates, "bravo")).toBe("charlie");
  });

  test("an empty or fully-dead scoreboard has no mark", () => {
    expect(bountyLeader([])).toBeNull();
    expect(bountyLeader([{ id: "alpha", score: 3, alive: false }])).toBeNull();
  });

  test("reconcile keeps a live mark and replaces a dead one", () => {
    const state = bountyMark(createBountyState(), "alpha", 1000);
    const alive = [{ id: "alpha", score: 2 }, { id: "bravo", score: 5 }];
    expect(bountyReconcile(state, alive, 2000)).toEqual(state);

    const dead = [{ id: "alpha", score: 2, alive: false }, { id: "bravo", score: 5 }];
    const moved = bountyReconcile(state, dead, 2000);
    expect(moved.targetId).toBe("bravo");
    expect(moved.sinceAt).toBe(2000);
  });

  test("a mark that leaves the match moves to somebody still in it", () => {
    // Disconnects must not leave the mode with nothing to hunt.
    const state = bountyMark(createBountyState(), "alpha", 1000);
    const moved = bountyReconcile(state, [{ id: "bravo", score: 1 }], 2000);
    expect(moved.targetId).toBe("bravo");
    expect(moved.sinceAt).toBe(2000);
  });
});

describe("Most Wanted registration", () => {
  test("the mode is in the catalog as a free-for-all", () => {
    const mode = MATCH_MODES.bounty;
    expect(mode).toBeDefined();
    expect(mode.label).toBe("Most Wanted");
    // The mark can be anybody, so team-mate logic must not apply anywhere.
    expect(mode.teamBased).toBe(false);
    expect(isFreeForAllMode("bounty")).toBe(true);
    expect(mode.defaultScoreLimit).toBe(DEFAULT_CONFIG("bounty", 0).scoreLimit);
    expect(mode.defaultTimeLimit * 60).toBe(DEFAULT_CONFIG("bounty", 0).timeLimit);
  });

  test("it runs on every enabled map, and the disabled one stays disabled", () => {
    for (const map of MAP_LIST) expect(mapAllowedForMode("bounty", map.id)).toBe(true);
    expect(mapAllowedForMode("bounty", "dustwater")).toBe(false);
    expect(MAP_LIST.some(map => map.id === "dustwater")).toBe(false);
  });

  test("the scoreboard and countdown name it", () => {
    const info = matchHudInfo("bounty");
    expect(info.title).toBe("Most Wanted");
    expect(info.teamBased).toBe(false);
    expect(info.personalPrimary).toBe("PTS");
  });

  test("every hostile check treats the mode as free-for-all", () => {
    // The mode shipped as team-based first and read as broken: the sweep that
    // put bounty behind the shared predicate is what keeps it that way.
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    const server = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");
    expect(engine).toContain("!isFreeForAllMode(this.opts.mode)");
    expect(server).toContain("!isFreeForAllMode(room.mode)");
    expect(engine).not.toContain('this.opts.mode === "ffa" || this.opts.mode === "gungame"');
    expect(server).not.toContain('room.mode !== "ffa" && room.mode !== "gungame"');
  });

  test("scoring is per operative, not per team", () => {
    const server = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");
    expect(server).toContain('if (room.mode === "ffa" || room.mode === "bounty") {');
    expect(server).toContain('room.scores.set(attackerId, (room.scores.get(attackerId) ?? 0) + award.points);');
    // A bounty kill must not also feed a team total in a free-for-all.
    expect(server).not.toContain('room.teamScores[attacker.team as "red" | "blue"] += award.points;');
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain('if (killerId === this.selfId) this.bountyPoints += award.points;');
    expect(engine).toContain('let best = this.bountyPoints;');
  });

  test("the play screen offers it and lets the host set limits", () => {
    const play = readFileSync(new URL("../src/components/screens/Play.tsx", import.meta.url), "utf8");
    expect(play).toContain('"hardpoint", "bounty"] as GameMode[]');
    expect(play).toContain('mode === "hardpoint" || mode === "bounty") ? roomConfig.scoreLimit');
    expect(play).toContain('mode === "bounty" ? Crosshair');
  });

  test("the server banks the bounty, reconciles the mark, and ships it in snapshots", () => {
    const server = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");
    expect(server).toContain('import { bountyAward, bountyReconcile, bountyValue, createBountyState, type BountyState } from "./bounty-rules";');
    expect(server).toContain('const award = bountyAward(room.bounty ?? createBountyState(), victim.id, bountyNow);');
    expect(server).toContain('room.bounty = bountyReconcile(room.bounty ?? createBountyState(), candidates, now);');
    expect(server).toContain('bounty: room.mode === "bounty" && room.bounty ? { ...room.bounty, value: bountyValue(room.bounty, Date.now()) } : undefined,');
    expect(server).toContain('room.bounty = room.mode === "bounty" ? createBountyState() : undefined;');
  });

  test("the offline engine pays the same bounty and reads the online mark", () => {
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain("private awardLocalBounty(killerId: string, victimId: string) {");
    expect(engine).toContain('if(this.opts.mode==="bounty")this.awardLocalBounty(attacker.id,victim.id);');
    expect(engine).toContain('if (msg.bounty) this.bountyState = { targetId: msg.bounty.targetId, sinceAt: msg.bounty.sinceAt };');
    expect(engine).toContain("bountyValue:this.opts.mode===\"bounty\"?bountyValue(this.bountyState,now):undefined,");
  });

  test("the HUD names the mark and never substitutes an instruction for its name", () => {
    const hud = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");
    expect(hud).toContain('data-testid="bounty-banner"');
    expect(hud).toContain("{hud.bountyIsSelf ? \"You\" : hud.bountyTargetName}");
    // No instructional copy in the banner at all.
    expect(hud).not.toContain("Break line of sight");
  });

  test("the HUD scores in bounty points, not kills", () => {
    const hud = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");
    expect(hud).toContain('{Math.round(hud.bountyScore ?? 0)}');
    expect(hud).toContain('mode === "bounty" ? (');
    // The old readout showed the kill counter under a PTS-shaped header.
    expect(hud).not.toMatch(/mode === "bounty"[\s\S]{0,600}?\{hud\.kills\}/);
  });

  test("nobody is friendly on the radar in a free-for-all", () => {
    const radar = readFileSync(new URL("../src/lib/radar.ts", import.meta.url), "utf8");
    expect(radar).toContain("if (isFreeForAllMode(mode as GameMode)) return false;");
    expect(radar).not.toContain('mode !== "ffa" && mode !== "gungame" && observerTeam');
  });

  test("the room is described as player slots, never team sizes", () => {
    const play = readFileSync(new URL("../src/components/screens/Play.tsx", import.meta.url), "utf8");
    expect(play).not.toContain('roomConfig.mode === "ffa" || roomConfig.mode === "gungame"');
    expect(play).toContain("isFreeForAllMode(roomConfig.mode)");
  });

  test("the engine hangs a body marker over the marked operative", () => {
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain("private updateBountyMarker(now: number) {");
    expect(engine).toContain("this.updateBountyMarker(now);");
    expect(engine).toContain("const target = targetId && targetId !== this.selfId ? this.combatants.get(targetId) : undefined;");
    expect(engine).toContain("this.clearBountyMarker();\n    this.clearMechCockpit();");
  });
});
