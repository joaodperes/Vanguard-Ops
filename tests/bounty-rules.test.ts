/** Most Wanted (`bounty`) — the mode that replaced Frontier.
 *
 *  The interesting part of this mode is entirely arithmetic, so the arithmetic
 *  is tested directly: what the mark is worth, what a kill pays, how the marked
 *  kill bonus accelerates and when it resets. The registration tests exist
 *  because a mode is only real once every table that enumerates `GameMode`
 *  knows about it — and, in this mode's history, once the score on screen is
 *  the score that wins.
 */
import { readFileSync } from "fs";
import { describe, expect, test } from "bun:test";
import {
  BOUNTY_BASE_VALUE, BOUNTY_DEFAULT_SCORE_LIMIT, BOUNTY_MARK_KILL_BASE, BOUNTY_MARK_KILL_MAX,
  BOUNTY_MAX_VALUE, BOUNTY_ORDINARY_KILL_POINTS, BOUNTY_VALUE_CLOCK_MS,
  bountyAward, bountyLeader, bountyMark, bountyReconcile, bountyValue, createBountyState, markKillPoints,
  type BountyState,
} from "../src/lib/bounty-rules";
import { DEFAULT_CONFIG, isFreeForAllMode, mapAllowedForMode, MAP_LIST } from "../src/lib/game-protocol";
import { MATCH_MODES } from "../src/lib/game-data";
import { matchHudInfo } from "../src/lib/match-hud";
import { killRank } from "../src/lib/hud-top-stats";
import { scoreboardRules } from "../src/lib/scoreboard-rules";

const MIN = 60_000;
const marked = (id = "alpha", now = 0): BountyState => bountyMark(createBountyState(), id, now);

describe("Most Wanted rules", () => {
  test("a fresh mark carries the base bounty", () => {
    expect(BOUNTY_BASE_VALUE).toBe(3);
    expect(marked().value).toBe(BOUNTY_BASE_VALUE);
    expect(bountyValue(marked(), 0)).toBe(3);
  });

  test("the mark's value climbs on a slow clock and per kill", () => {
    // +1 per 20 s carried …
    expect(bountyValue(marked("alpha", 0), BOUNTY_VALUE_CLOCK_MS)).toBe(4);
    expect(bountyValue(marked("alpha", 0), BOUNTY_VALUE_CLOCK_MS * 3)).toBe(6);
    // … and +1 for every kill made while carrying it.
    const aggressive: BountyState = { ...marked("alpha", 0), killsAsMark: 2 };
    expect(bountyValue(aggressive, 0)).toBe(5);
  });

  test("the mark's value is capped", () => {
    const hoarded: BountyState = { ...marked("alpha", 0), killsAsMark: 40 };
    expect(bountyValue(hoarded, MIN * 10)).toBe(BOUNTY_MAX_VALUE);
  });

  test("a kill pays one point when neither operative carries the mark", () => {
    const { state, points, kind } = bountyAward(marked("alpha", 0), "bravo", "charlie", 0);
    expect(points).toBe(BOUNTY_ORDINARY_KILL_POINTS);
    expect(kind).toBe("ordinary");
    expect(state.targetId).toBe("alpha");
  });

  test("dropping the mark pays its full value and clears the mark", () => {
    const aged: BountyState = { ...marked("alpha", 0), killsAsMark: 1 };
    const value = bountyValue(aged, 0);
    const { state, points, kind } = bountyAward(aged, "bravo", "alpha", 0);
    expect(kind).toBe("markPayout");
    expect(points).toBe(value);
    // No carrier until the next reconciliation picks one.
    expect(state.targetId).toBeNull();
    expect(state.killsAsMark).toBe(0);
  });

  test("kills made while carrying the mark pay an accelerating bonus", () => {
    const fresh = marked("alpha", 0);
    expect(markKillPoints(fresh, 0)).toBe(BOUNTY_MARK_KILL_BASE);
    const first = bountyAward(fresh, "alpha", "bravo", 0);
    expect(first.kind).toBe("markKill");
    expect(first.points).toBe(BOUNTY_MARK_KILL_BASE);
    // The kill feeds the acceleration: the next one pays more.
    const second = bountyAward(first.state, "alpha", "charlie", 0);
    expect(second.points).toBe(BOUNTY_MARK_KILL_BASE + 1);
    // Time carrying the mark accelerates it too.
    expect(markKillPoints(fresh, BOUNTY_VALUE_CLOCK_MS * 2)).toBe(BOUNTY_MARK_KILL_BASE + 2);
    expect(markKillPoints({ ...fresh, killsAsMark: 99 }, 0)).toBe(BOUNTY_MARK_KILL_MAX);
  });

  test("the acceleration resets when the mark dies", () => {
    const carrying = bountyAward(marked("alpha", 0), "alpha", "bravo", 0).state;
    expect(carrying.killsAsMark).toBe(1);
    // Somebody drops the mark; reconciliation hands it on with a clean slate.
    const cleared = bountyAward(carrying, "bravo", "alpha", 0).state;
    const moved = bountyReconcile(cleared, [{ id: "bravo", score: 9 }, { id: "charlie", score: 2 }], 5);
    expect(moved.targetId).toBe("bravo");
    expect(moved.killsAsMark).toBe(0);
    expect(moved.value).toBe(BOUNTY_BASE_VALUE);
  });

  test("the Most Wanted only ruleset pays the marked operative alone", () => {
    const state = marked("alpha", 0);
    // An ordinary kill earns nothing, and neither does dropping the mark.
    expect(bountyAward(state, "bravo", "charlie", 0, "mostWantedOnly").points).toBe(0);
    expect(bountyAward(state, "bravo", "alpha", 0, "mostWantedOnly").points).toBe(0);
    // Only the operative being hunted scores.
    const markedKill = bountyAward(state, "alpha", "bravo", 0, "mostWantedOnly");
    expect(markedKill.points).toBe(BOUNTY_MARK_KILL_BASE);
    expect(markedKill.kind).toBe("markKill");
  });

  test("the mark moves to the hottest living operative", () => {
    const candidates = [
      { id: "alpha", score: 4 },
      { id: "bravo", score: 12, alive: false },
      { id: "charlie", score: 7 },
    ];
    expect(bountyLeader(candidates)?.id).toBe("charlie");
    const moved = bountyReconcile(createBountyState(), candidates, 1000);
    expect(moved.targetId).toBe("charlie");
    expect(moved.sinceAt).toBe(1000);
  });

  test("a mark that leaves the match moves to somebody still in it", () => {
    const state = marked("alpha", 1000);
    const moved = bountyReconcile(state, [{ id: "bravo", score: 1 }], 2000);
    expect(moved.targetId).toBe("bravo");
    expect(moved.sinceAt).toBe(2000);
  });

  test("reconciliation is stable, and refreshes the cached value", () => {
    const state = marked("alpha", 0);
    const still = bountyReconcile(state, [{ id: "alpha", score: 1 }], 0);
    expect(still).toBe(state);
    const aged = bountyReconcile(state, [{ id: "alpha", score: 1 }], BOUNTY_VALUE_CLOCK_MS);
    expect(aged.value).toBe(BOUNTY_BASE_VALUE + 1);
  });

  test("the default goal is a hundred points", () => {
    expect(BOUNTY_DEFAULT_SCORE_LIMIT).toBe(100);
    expect(DEFAULT_CONFIG("bounty", 0).scoreLimit).toBe(100);
    expect(DEFAULT_CONFIG("bounty", 0).bountyRules).toBe("standard");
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
    expect(server).toContain('bountyAward(room.bounty ?? createBountyState(), attackerId, victim.id, bountyNow, room.config.bountyRules ?? "standard", bountyCandidates)');
    expect(server).toContain("const bountyCandidates = room.mode === \"bounty\" ? allCombatants(room).map(p => ({");
    expect(server).toContain("id: p.id, score: room.scores.get(p.id) ?? 0, alive: p.alive,");
    expect(server).toContain('room.bounty = bountyReconcile(room.bounty ?? createBountyState(), candidates, now);');
    expect(server).toContain('bounty: room.mode === "bounty" && room.bounty ? { ...room.bounty, value: bountyValue(room.bounty, Date.now()) } : undefined,');
    expect(server).toContain('room.bounty = room.mode === "bounty" ? createBountyState() : undefined;');
  });

  test("the offline engine pays the same bounty and reads the online mark", () => {
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain("private awardLocalBounty(killerId: string, victimId: string, preKillCandidates?: readonly BountyCandidate[]) {");
    expect(engine).toContain("this.bountyState, killerId, victimId, now, this.opts.bountyRules ?? \"standard\",");
    expect(engine).toContain("preKillCandidates ?? this.offlineBountyCandidates(),");
    expect(engine).toContain('this.awardLocalBounty(attacker.id,victim.id,bountySnapshot);');
    // The snapshot carries the whole mark, including the acceleration state.
    expect(engine).toContain("killsAsMark: msg.bounty.killsAsMark ?? 0, value: msg.bounty.value };");
    // Offline mark selection uses bounty points, not raw kills.
    expect(engine).toContain("{ id: this.selfId, score: this.bountyPoints, alive: this.alive },");
    expect(engine).toContain('bountyKillValue:this.opts.mode==="bounty"?markKillPoints(this.bountyState,Date.now()):undefined,');
  });

  test("the HUD names the mark and never substitutes an instruction for its name", () => {
    const hud = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");
    expect(hud).toContain('data-testid="bounty-banner"');
    expect(hud).toContain("{hud.bountyIsSelf ? \"You\" : hud.bountyTargetName}");
    // No instructional copy in the banner at all.
    expect(hud).not.toContain("Break line of sight");
  });

  test("the tracker ranks by the score the mode actually uses", () => {
    // Third by points while leading the kill column: the old kill-based rank
    // put this player first on screen, which is what the board contradicted.
    const rows = [
      { kills: 9, score: 22, isSelf: true },
      { kills: 11, score: 31, isSelf: false },
      { kills: 2, score: 27, isSelf: false },
    ];
    expect(killRank(rows, 0, "score")).toEqual({ rank: 3, players: 3 });
    expect(killRank(rows, 0, "kills")).toEqual({ rank: 2, players: 3 });
  });

  test("the scoreboard's rule line asks for bounty points", () => {
    const labels = scoreboardRules("bounty", { scoreLimit: 100, timeLimitSec: 480, elapsedSeconds: 60 });
    expect(labels[0]).toBe("First to 100 bounty points");
  });

  test("the offline board shows and sorts by bounty points", () => {
    const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
    expect(engine).toContain('|| this.opts.mode === "bounty" ? c.score : c.kills,');
    expect(engine).toContain('this.opts.mode === "bounty" ? this.bountyPoints : this.kills,');
  });

  test("free-for-all scoreboard rows carry no team colours", () => {
    const hud = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");
    expect(hud).toContain("isFreeForAllMode(mode) ? (r.isSelf ? \"bg-emerald-400\" : \"bg-rose-400/70\") : teamDot(r.team)");
    expect(hud).toContain('{mode === "bounty" ? "PTS" : "Score"}');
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
