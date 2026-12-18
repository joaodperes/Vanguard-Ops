/** S&D plant / defuse prompts and their hold bars.
 *
 *  Reported: "plant/defuse prompts and their respective progress bars are still
 *  not visible". Two separate faults:
 *
 *   1. the prompt and bar were rendered with `position: fixed` inside the centred
 *      top column, which has a `-translate-x-1/2` transform. A transform makes
 *      that column the containing block, so `bottom-24`/`bottom-36` resolved to
 *      roughly 6–9 rem above a ~90 px box: both elements sat off the top of the
 *      viewport. They were in the DOM the whole time.
 *   2. only `kind === "plant"` ever produced a bar and a progress value, so a
 *      defender holding E on the bomb had nothing to look at.
 *
 *  The prompt rule now lives in one shared module (which the server-side
 *  acceptance rules mirror), and the overlay draws a bar for both holds.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SEARCH_DESTROY_RULES, createSearchDestroyState, type SearchDestroyState } from "../src/lib/game-mode-rules";
import { searchDestroySitesForMap } from "../src/lib/game-mode-rules";
import { searchDestroyInteractionFor } from "../src/lib/search-destroy-interaction";

const sites = searchDestroySitesForMap("shipyard", 200);
const siteA = sites[0];
const now = 1_000_000;
/** Attacker-side state: bomb in hand, live round. */
const live = (): SearchDestroyState => {
  const state = createSearchDestroyState(now, "self", [0, 0, 0]);
  state.phase = "live"; // the prep timer is over, the round is being played
  return state;
};
const planted = (): SearchDestroyState => {
  const state = live();
  state.phase = "planted";
  state.bomb.status = "planted";
  state.bomb.carrierId = null;
  state.bomb.siteId = siteA.id;
  state.bomb.pos = [...siteA.pos];
  state.bomb.plantedAt = now;
  state.bomb.detonatesAt = now + SEARCH_DESTROY_RULES.bombFuseSeconds * 1000;
  return state;
};
describe("S&D interaction prompts", () => {
  test("the carrier standing on a site is asked to plant", () => {
    const view = searchDestroyInteractionFor({
      state: live(), team: "red", selfId: "self", pos: [...siteA.pos], alive: true, sites, now,
    });
    expect(view?.kind).toBe("plant");
    expect(view?.label).toBe("HOLD E TO PLANT");
    expect(view?.title).toBe("PLANTING BOMB");
    expect(view?.progress).toBe(0);
    expect(view?.secondsLeft).toBe(SEARCH_DESTROY_RULES.plantSeconds);
  });

  test("no prompt for the wrong team, a dead player, or off the site", () => {
    const base = { state: live(), selfId: "self", alive: true, sites, now };
    expect(searchDestroyInteractionFor({ ...base, team: "blue", pos: [...siteA.pos] })).toBeUndefined();
    expect(searchDestroyInteractionFor({ ...base, team: "red", pos: [...siteA.pos], alive: false })).toBeUndefined();
    expect(searchDestroyInteractionFor({ ...base, team: "red", pos: [900, 0, 900] })).toBeUndefined();
  });

  test("planting progress fills and counts down", () => {
    const state = live();
    const half = now + (SEARCH_DESTROY_RULES.plantSeconds * 1000) / 2;
    state.bomb.plantProgress = { playerId: "self", startedAt: now };
    const view = searchDestroyInteractionFor({
      state, team: "red", selfId: "self", pos: [...siteA.pos], alive: true, sites, now: half,
    });
    expect(view?.progress).toBeCloseTo(50, 5);
    expect(view?.secondsLeft).toBe(Math.ceil(SEARCH_DESTROY_RULES.plantSeconds / 2));
    // Someone else's hold is not ours to draw.
    expect(searchDestroyInteractionFor({
      state, team: "red", selfId: "other", pos: [...siteA.pos], alive: true, sites, now: half,
    })).toBeUndefined();
  });
});

describe("S&D defuse prompt", () => {
  test("a defender on the bomb gets a prompt and its own bar", () => {
    const view = searchDestroyInteractionFor({
      state: planted(), team: "blue", selfId: "self", pos: [...siteA.pos], alive: true, sites, now,
    });
    expect(view?.kind).toBe("defuse");
    expect(view?.label).toBe("HOLD E TO DEFUSE");
    expect(view?.title).toBe("DEFUSING BOMB");
    // The bar exists for defusing too — that was the missing half of the report.
    expect(view?.progress).toBe(0);
    expect(view?.secondsLeft).toBe(SEARCH_DESTROY_RULES.defuseSeconds);
  });

  test("defusing progress is 0..100 over the defuse hold", () => {
    const state = planted();
    const threeQuarters = now + SEARCH_DESTROY_RULES.defuseSeconds * 1000 * 0.75;
    state.bomb.defuseProgress = { playerId: "self", startedAt: now };
    const view = searchDestroyInteractionFor({
      state, team: "blue", selfId: "self", pos: [...siteA.pos], alive: true, sites, now: threeQuarters,
    });
    expect(view?.progress).toBeCloseTo(75, 5);
    expect(view?.secondsLeft).toBe(Math.ceil(SEARCH_DESTROY_RULES.defuseSeconds * 0.25));
    // Held past the end, the bar stops at full rather than overflowing.
    expect(searchDestroyInteractionFor({
      state, team: "blue", selfId: "self", pos: [...siteA.pos], alive: true, sites,
      now: now + SEARCH_DESTROY_RULES.defuseSeconds * 4000,
    })?.progress).toBe(100);
  });

  test("no defuse prompt away from the bomb, or for the attacking team", () => {
    const base = { state: planted(), selfId: "self", alive: true, sites, now };
    expect(searchDestroyInteractionFor({ ...base, team: "blue", pos: [siteA.pos[0] + 40, 0, siteA.pos[2]] })).toBeUndefined();
    expect(searchDestroyInteractionFor({ ...base, team: "red", pos: [...siteA.pos] })).toBeUndefined();
  });

  test("an elevated site cannot be defused from the floor underneath it", () => {
    // Forest Warfare plants on a canopy hub; the bomb keeps the hub's level.
    const forest = searchDestroySitesForMap("forest_warfare", 248);
    const raised = forest.find(site => site.verticalTolerance !== undefined) ?? forest[1];
    const state = planted();
    state.bomb.siteId = raised.id;
    state.bomb.pos = [...raised.pos];
    const under = [raised.pos[0], raised.pos[1] - 12, raised.pos[2]] as [number, number, number];
    expect(searchDestroyInteractionFor({
      state, team: "blue", selfId: "self", pos: under, alive: true, sites: forest, now,
    })).toBeUndefined();
    expect(searchDestroyInteractionFor({
      state, team: "blue", selfId: "self", pos: [...raised.pos], alive: true, sites: forest, now,
    })?.kind).toBe("defuse");
  });
});

describe("S&D pickup prompt", () => {
  test("only attackers standing on a dropped bomb are asked to pick it up", () => {
    const state = live();
    state.bomb.status = "dropped";
    state.bomb.carrierId = null;
    state.bomb.pos = [...siteA.pos];
    const base = { state, selfId: "self", alive: true, sites, now };
    expect(searchDestroyInteractionFor({ ...base, team: "red", pos: [...siteA.pos] })?.kind).toBe("pickup");
    expect(searchDestroyInteractionFor({ ...base, team: "blue", pos: [...siteA.pos] })).toBeUndefined();
    expect(searchDestroyInteractionFor({
      ...base, team: "red", pos: [siteA.pos[0] + SEARCH_DESTROY_RULES.pickupRadius + 2, 0, siteA.pos[2]],
    })).toBeUndefined();
  });
});

describe("S&D overlay wiring", () => {
  const hud = readFileSync(new URL("../src/components/game/Hud.tsx", import.meta.url), "utf8");

  test("the overlay is anchored to the HUD root, never with fixed positioning", () => {
    const overlay = hud.slice(hud.indexOf("function SearchDestroyInteractionOverlay"));
    const body = overlay.slice(0, overlay.indexOf("function GunGameAttachmentFyi"));
    // `absolute` against the screen-sized root: a `fixed` child of the centred
    // top column resolves against that column and lands off-screen.
    expect(body).toContain("absolute left-1/2 z-[90]");
    // No Tailwind `fixed` utility anywhere in the overlay's markup.
    expect(body).not.toContain("fixed bottom");
    expect(body).not.toMatch(/className=(\{`|"|'){1}[^\n]*\bfixed\b/);
    // …and the old off-screen block is gone for good.
    expect(hud).not.toContain("fixed bottom-24 left-1/2");
    expect(hud).not.toContain("fixed bottom-36");
  });

  test("both holds get a bar, not just planting", () => {
    const overlay = hud.slice(hud.indexOf("function SearchDestroyInteractionOverlay"));
    const body = overlay.slice(0, overlay.indexOf("function GunGameAttachmentFyi"));
    // No `kind === "plant"` gate around the bar any more.
    expect(body).not.toContain('kind === "plant"');
    expect(body).toContain('role="progressbar"');
    expect(body).toContain("interaction.title");
  });

  test("the overlay is rendered once, next to the HUD root", () => {
    const calls = hud.match(/<SearchDestroyInteractionOverlay/g) ?? [];
    expect(calls.length).toBe(1);
    // Rendered as the first child of the root container, i.e. outside the
    // transformed top column that broke the fixed positioning.
    const root = hud.indexOf('<div className="absolute inset-0 pointer-events-none select-none font-mono">');
    const render = hud.indexOf("<SearchDestroyInteractionOverlay");
    const column = hud.indexOf("absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center");
    expect(root).toBeGreaterThan(-1);
    expect(render).toBeGreaterThan(root);
    expect(render).toBeLessThan(column);
  });
});
