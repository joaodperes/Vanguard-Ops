/** Round 14e — the three Search & Destroy reports.
 *
 *  1. Spectating a teammate put the camera inside their head: the S&D camera
 *     sits exactly at the watched operative's eye height, which is where their
 *     helmet mesh is, so the view was a wall of helmet.
 *  2. The plant prompt and the round/fuse clock disappeared, which happens when
 *     the room has no round state at all: the tick only advances S&D `if
 *     (room.searchDestroyState)`, so a carrier-less start left the mode with no
 *     fuse, no prompt and no win condition, forever.
 *  3. One throw ate both tactical charges and nothing left the hand. The client
 *     refilled the counter to the new item's charges on any queued kit while the
 *     server kept the spent count, so the HUD promised a grenade the server had
 *     already paid for: the press spent the prediction and the authority at once
 *     and the server rejected the throw.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  selectSearchDestroyCarrier,
  selectSearchDestroyCarrierOrAny,
  type ModeCombatant,
} from "../src/lib/game-mode-rules";
import { equipmentById, tacticalSupplyAfterKitChange } from "../src/lib/equipment";
import { spendTactical, rechargeTactical } from "../src/lib/perks";

const actor = (id: string, team: "red" | "blue", alive = true, isBot = false): ModeCombatant & { isBot: boolean } =>
  ({ id, team, alive, isBot, pos: [0, 0, 0] });

describe("search & destroy always has a bomb carrier", () => {
  test("a living attacker human is preferred", () => {
    const roster = [actor("defender", "blue"), actor("bot", "red", true, true), actor("human", "red")];
    expect(selectSearchDestroyCarrierOrAny(roster, "red")?.id).toBe("human");
  });

  test("an attacker bot carries when no human attacks", () => {
    const roster = [actor("defender", "blue"), actor("bot", "red", true, true)];
    expect(selectSearchDestroyCarrier(roster, "red")?.id).toBe("bot");
    expect(selectSearchDestroyCarrierOrAny(roster, "red")?.id).toBe("bot");
  });

  test("a defending roster still yields a carrier instead of an empty round", () => {
    const roster = [actor("defender-a", "blue"), actor("defender-b", "blue", false)];
    expect(selectSearchDestroyCarrier(roster, "red")).toBeUndefined();
    expect(selectSearchDestroyCarrierOrAny(roster, "red")?.id).toBe("defender-a");
  });

  test("the fallback prefers a living body over a corpse", () => {
    const roster = [actor("corpse", "blue", false), actor("alive", "blue", true)];
    expect(selectSearchDestroyCarrierOrAny(roster, "red")?.id).toBe("alive");
  });

  test("an empty room has no carrier to invent", () => {
    expect(selectSearchDestroyCarrierOrAny([], "red")).toBeUndefined();
  });
});

/** Both ends of the wire must agree on tactical stock, or a press is rejected
 *  after the client already paid for it. */
describe("tactical stock parity across a kit swap", () => {
  const client = (charges: number, nextId: string) => tacticalSupplyAfterKitChange(nextId, charges);
  const server = (charges: number, nextId: string) => tacticalSupplyAfterKitChange(nextId, charges);

  test("a swap keeps what is left instead of refilling", () => {
    expect(client(0, "frag")).toBe(0);
    expect(client(1, "frag")).toBe(1);
    expect(server(0, "smoke")).toBe(0);
    expect(server(1, "smoke")).toBe(1);
  });

  test("a smaller-carry item cannot hold more than it has", () => {
    // Throwing knives carry one per life: two frags never become two knives.
    expect(tacticalSupplyAfterKitChange("knives", 2)).toBe(1);
    expect(tacticalSupplyAfterKitChange("frag", 3)).toBe(2);
  });

  test("re-selecting the same item is not a free refill", () => {
    let charges = 0;
    charges = client(charges, "frag");
    expect(charges).toBe(0);
  });

  test("one throw costs one charge on both sides, never two", () => {
    const start = equipmentById("frag").charges;
    expect(start).toBe(2);
    let clientCharges = start, serverCharges = start;
    // Kit swap mid-round: both ends apply the same rule.
    clientCharges = client(clientCharges, "frag");
    serverCharges = server(serverCharges, "frag");
    expect(clientCharges).toBe(serverCharges);
    // The client predicts the press, the server spends its own copy.
    const now = 1_000;
    const predicted = clientCharges - 1;
    const spent = spendTactical({ charges: serverCharges, nextAt: 0 }, now, null, start);
    expect(spent.charges).toBe(predicted);
    expect(spent.charges).toBe(1);
  });

  test("a spent-out tactical stays spent until respawn, on both ends", () => {
    const now = 5_000;
    // No Tactician perk: nothing regenerates on its own.
    const server = rechargeTactical({ charges: 0, nextAt: 0 }, now, null, 2);
    expect(server.charges).toBe(0);
    expect(tacticalSupplyAfterKitChange("frag", server.charges)).toBe(0);
  });
});

/** Engine/server wiring that cannot be exercised without a browser or a socket. */
describe("wiring", () => {
  const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");
  const server = readFileSync(new URL("../src/lib/game-server.ts", import.meta.url), "utf8");

  test("the watched teammate's own rig is hidden from the spectator camera", () => {
    expect(engine).toContain("if (c.id === this.spectatorTargetId) c.group.visible = false;");
  });

  test("the client predicts a kit swap with the shared rule, not a reset", () => {
    expect(engine).toContain("this.equipmentCharges = tacticalSupplyAfterKitChange(next.equipmentId, this.equipmentCharges);");
    expect(engine).not.toContain("this.equipmentCharges = equipmentById(next.equipmentId).charges;");
  });

  test("the server applies the same rule when a queued kit changes the item", () => {
    expect(server).toContain("const previousEquipment = room.loadouts.get(p.id)?.equipmentId;");
    expect(server).toContain("tacticalSupplyAfterKitChange(");
    expect(server).toContain("syncServerTactical(room, p.id);");
  });

  test("a search & destroy room rebuilds missing round state instead of ticking blind", () => {
    expect(server).toContain("function ensureSearchDestroyState(room:Room,now:number):void{");
    expect(server).toContain('if(room.mode==="searchdestroy"&&room.preMatchCountdown<=0)ensureSearchDestroyState(room,now);');
    expect(server).toContain('const carrier=selectSearchDestroyCarrierOrAny(actors as import("./game-mode-rules").ModeCombatant[],"red");');
  });
});
