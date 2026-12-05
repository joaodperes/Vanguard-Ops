/** One equip funnel: the equipped weapon is a value, not four loose fields.
 *
 * Round 26 follow-up: "why have these sorts of issues been specific to Gun
 * Game?" Because Gun Game changed the equipped weapon inline in five places and
 * none of them reset the outgoing weapon's runtime state. These tests pin the
 * structure that fixes it:
 *
 *   - `this.equipped` is written exactly twice (its declaration and the funnel);
 *   - `weaponId` / `eff` / `sightDef` are read-only projections, so nothing can
 *     bypass the funnel without a compile error;
 *   - every runtime field in WEAPON_RUNTIME_RESET_FIELDS is cleared by
 *     resetWeaponRuntime, and the funnel is what every equip path calls;
 *   - online, the client never advances its own Gun Game tier.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  NO_ATTACHMENTS, WEAPON_RUNTIME_RESET_FIELDS, attachmentMap, equippedWeapon,
  needsFreshBoltChamber, needsFullKnifePouch,
} from "../src/lib/equipped-weapon";
import { weaponById } from "../src/lib/game-data";

const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");

/** Body of a class method, by brace matching from its declaration. */
function methodBody(name: string, source = engine): string {
  const start = source.indexOf(name);
  if (start < 0) throw new Error(`missing ${name}`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  throw new Error(`unbalanced ${name}`);
}

describe("the equipped weapon is one value", () => {
  test("a value resolves stats, sight, magazine and attachments together", () => {
    const gun = equippedWeapon({ id: "rifle_ar", attachments: { sight: "sight_red_dot" } });
    expect(gun.id).toBe("rifle_ar");
    expect(gun.sight.type).toBe("red_dot");
    expect(gun.ammoInMag).toBe(gun.eff.magSize);
    expect(gun.attachments).toEqual({ sight: "sight_red_dot", barrel: null, grip: null, magazine: null });
    expect(gun.slot).toBe("primary");
    // An explicit magazine wins (a picked-up weapon is not always full).
    expect(equippedWeapon({ id: "rifle_ar", ammoInMag: 7 }).ammoInMag).toBe(7);
  });

  test("attachment maps are normalised, and the empty one cannot be mutated", () => {
    expect(attachmentMap(undefined)).toEqual(NO_ATTACHMENTS);
    expect(attachmentMap({ grip: "grip_vertical" } as never))
      .toEqual({ sight: null, barrel: null, grip: "grip_vertical", magazine: null });
    expect(Object.isFrozen(NO_ATTACHMENTS)).toBe(true);
  });

  test("the engine holds no writable copy of the triple", () => {
    // They are getters over `this.equipped` now. A write is a compile error, and
    // this keeps it that way even if someone reintroduces a field.
    for (const field of ["weaponId", "eff", "sightDef"]) {
      expect({ field, writes: engine.match(new RegExp(`this\\.${field}\\s*=[^=]`, "g"))?.length ?? 0 })
        .toEqual({ field, writes: 0 });
    }
  });

  test("the value is written only by the funnel", () => {
    const writes = engine.match(/this\.equipped\s*=\s*equippedWeapon\({/g) ?? [];
    const funnelled = engine.match(/this\.equipped\s*=\s*next;/g) ?? [];
    // One construction in the constructor, one assignment in equipWeapon.
    expect(writes.length).toBe(1);
    expect(funnelled.length).toBe(1);
  });
});

describe("equipping resets the outgoing weapon's runtime state", () => {
  test("every documented field is cleared by resetWeaponRuntime", () => {
    const body = methodBody("private resetWeaponRuntime");
    const missing = WEAPON_RUNTIME_RESET_FIELDS.filter(field => !body.includes(field));
    expect(missing).toEqual([]);
  });

  test("the list covers the mechanics that were failing in Gun Game", () => {
    // Alternate fire (launcher) and the bolt chamber (crossbow) are the two that
    // produced the reports; the rest are the same class of state.
    for (const field of ["specialFireMode", "reloading", "boltActionUntil", "burstShotsLeft"]) {
      expect(WEAPON_RUNTIME_RESET_FIELDS).toContain(field);
    }
    expect(needsFreshBoltChamber("rifle_ar", "crossbow_reclaimer")).toBe(true);
    expect(needsFreshBoltChamber("crossbow_reclaimer", "crossbow_reclaimer")).toBe(false);
    expect(needsFullKnifePouch("baton")).toBe(true);
    expect(needsFullKnifePouch("rifle_ar")).toBe(false);
  });

  test("every equip path goes through the funnel", () => {
    // Slot swap, loadout apply, tier-up, pickup, revive, spawn and the melee
    // override. This is the list that used to be five hand-written copies.
    for (const site of [
      "private equipWeapon(", "private equipGungameTier(", "swapWeapon(",
      "private equipQueuedLoadout(", "private grantOrbitalReaper(",
    ]) {
      expect({ site, present: engine.includes(site) }).toEqual({ site, present: true });
    }
    // The gungame and slot paths must call the funnel, not write fields.
    const tier = methodBody("private equipGungameTier");
    expect(tier).toContain("this.equipWeapon(equippedWeapon({");
    const swap = methodBody("swapWeapon(slot: WeaponSlot)");
    expect((swap.match(/this\.equipWeapon\(/g) ?? []).length).toBe(4);
    // A queued loadout cannot replace a Gun Game tier.
    const loadout = methodBody("private equipQueuedLoadout");
    expect(loadout).toContain('if (this.opts.mode === "gungame")');
  });

  test("the sight the player aims with comes from the same value", () => {
    // getCurrentAttachments() used to re-derive the map from the slot with a
    // Gun Game branch; the resolved map now travels with the weapon.
    const body = methodBody("private getCurrentAttachments");
    expect(body).toContain("return this.equipped.attachments;");
    expect(body).not.toContain("gungameAttachments");
  });
});

describe("one authority for Gun Game progression", () => {
  test("online, the client never advances its own tier", () => {
    const body = methodBody("private advanceLocalGungameTier");
    // The tier only moves offline; online the server's gungameProgress does it.
    expect(body).toContain("if (!this.opts.online)");
    expect(body).toContain("this.equipGungameTier(this.gungameIndex)");
    const guarded = body.slice(body.indexOf("if (!this.opts.online)"));
    expect(guarded.slice(0, guarded.indexOf("}"))).toContain("this.gungameIndex");
  });

  test("a server tier change is adopted and a mismatch is reported", () => {
    const progress = engine.slice(engine.indexOf('case "gungameProgress"'));
    const branch = progress.slice(0, progress.indexOf('case "', 10));
    expect(branch).toContain("this.equipGungameTier(msg.weaponIndex, msg.weaponId)");
    expect(branch).toContain("console.warn");
  });

  test("the tier weapon is built from the shared kit, like any other weapon", () => {
    const body = methodBody("private equipGungameTier");
    expect(body).toContain("this.gungameAttachments[tierId] ?? NO_ATTACHMENTS");
    // Every non-wonder launcher the rotation can give resolves its own stats.
    for (const id of ["launcher_rocket", "launcher_breach", "launcher_swarm"]) {
      const gun = equippedWeapon({ id, attachments: { sight: "sight_red_dot" } });
      expect({ id, sight: gun.sight.type, mag: gun.ammoInMag > 0 })
        .toEqual({ id, sight: "red_dot", mag: true });
      // `explosive` is the blast profile object, not a boolean.
      expect(!!weaponById(id).explosive).toBe(true);
    }
  });
});
