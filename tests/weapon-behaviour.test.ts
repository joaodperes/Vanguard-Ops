/** Weapon behaviour: capabilities instead of raw weapon-id string checks.
 *
 * The engine asked `this.weaponId === "…"` in 48 places and every special
 * mechanic kept its own private state, which is why the launcher and the
 * crossbow failed the same way in the same mode: both are projectile weapons
 * whose trigger path is a wall of per-weapon guards. This module is the single
 * place that answers "how does this weapon fire" and "what state must be
 * re-seeded when it is equipped".
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { WEAPONS, weaponById } from "../src/lib/game-data";
import {
  ALTERNATE_FIRE_ATTACHMENTS, alternateFireAttachment, firesProjectileRound,
  hasAlternateFire, usesBoltCharges, weaponBehaviour, weaponShotKind,
} from "../src/lib/weapon-behaviour";

const engine = readFileSync(new URL("../src/lib/fps-engine.ts", import.meta.url), "utf8");

describe("shot kinds come from the catalog", () => {
  test("each family resolves to the mechanic it is implemented by", () => {
    expect(weaponShotKind(weaponById("rifle_ar"))).toBe("hitscan");
    expect(weaponShotKind(weaponById("launcher_rocket"))).toBe("projectile");
    expect(weaponShotKind(weaponById("launcher_breach"))).toBe("projectile");
    expect(weaponShotKind(weaponById("crossbow_reclaimer"))).toBe("hitscan");
    expect(weaponShotKind(weaponById("knife_tactical"))).toBe("melee");
    // The melee-slot throwing knives are a pouch of thrown objects.
    expect(weaponShotKind(weaponById("baton"))).toBe("thrown");
    expect(weaponShotKind(weaponById("wonder_turret"))).toBe("deployable");
    expect(weaponShotKind(weaponById("wonder_hellfire"))).toBe("beam");
  });

  test("firesProjectileRound agrees with the catalog for every weapon", () => {
    // The rocket branch and the catalog must not be able to drift: whatever the
    // blast profile marks as explosive is a projectile, and nothing else is.
    const mismatched = WEAPONS
      .filter(weapon => firesProjectileRound(weapon.id) !== (!!weapon.explosive ||
        ["singularity", "corrosion"].includes(weapon.wonder?.kind ?? "")))
      .map(weapon => weapon.id);
    expect(mismatched).toEqual([]);
  });

  test("every projectile weapon is a launcher or a projectile wonder", () => {
    const projectiles = WEAPONS.filter(weapon => firesProjectileRound(weapon.id));
    expect(projectiles.length).toBeGreaterThanOrEqual(3);
    for (const weapon of projectiles) {
      expect({ id: weapon.id, ok: weapon.category === "launcher" || !!weapon.wonder })
        .toEqual({ id: weapon.id, ok: true });
    }
  });
});

describe("alternate fire is one list", () => {
  test("only the two launcher barrels offer a second firing mode", () => {
    expect(ALTERNATE_FIRE_ATTACHMENTS.length).toBe(2);
    expect(hasAlternateFire({ barrel: "barrel_mgl_falcon" })).toBe(true);
    expect(hasAlternateFire({ barrel: "barrel_smoke_launcher" })).toBe(true);
    // A grip action (fan hammer, bayonet charge) is not an alternate round.
    expect(hasAlternateFire({ grip: "grip_fan_hammer" })).toBe(false);
    expect(hasAlternateFire(null)).toBe(false);
    expect(alternateFireAttachment({ sight: "sight_red_dot" })).toBeNull();
  });

  test("the engine's toggle and fire path read the same rule", () => {
    // The flag alone must never swallow a normal shot: a stale specialFireMode
    // from a previous weapon was how a launcher tier fired "nothing".
    expect(engine).toContain("if(!alternateFireAttachment(this.getCurrentAttachments()))return;");
    expect(engine).toContain("this.specialFireMode&&hasAlternateFire(this.getCurrentAttachments())");
    // ...and the action list is built from the shared constant, not a copy.
    expect(engine).toContain('"grip_fan_hammer",...ALTERNATE_FIRE_ATTACHMENTS,"grip_bayonet_charge"');
  });
});

describe("per-weapon runtime state", () => {
  test("the crossbow is the weapon with a cocked chamber", () => {
    expect(usesBoltCharges("crossbow_reclaimer")).toBe(true);
    expect(usesBoltCharges("rifle_ar")).toBe(false);
    expect(weaponBehaviour("crossbow_reclaimer").runtimeState).toContain("boltCharges");
  });

  test("a launcher's trigger reads alternate fire and reload state", () => {
    const behaviour = weaponBehaviour("launcher_rocket");
    expect(behaviour.shot).toBe("projectile");
    expect(behaviour.runtimeState).toContain("specialFireMode");
    expect(behaviour.alternateFire).toBe(false);
    // With the grenade barrel fitted it does have a second mode.
    expect(weaponBehaviour("launcher_rocket", { barrel: "barrel_mgl_falcon" }).alternateFire).toBe(true);
  });
});

describe("the string checks only go down", () => {
  test("no new raw weapon-id comparisons in the engine", () => {
    // Ratchet: 49 before the capability module, 42 after the crossbow sites were
    // converted to usesBoltCharges(). Convert the next mechanic and lower this
    // number; never raise it.
    const count = (engine.match(/this\.weaponId\s*===/g) ?? []).length;
    expect(count).toBeLessThanOrEqual(42);
  });

  test("the fire path asks the capability, not the id", () => {
    expect(engine).toContain("const isRocket = firesProjectileRound(w.id)");
    expect(engine).not.toContain("const isRocket = !!w.explosive");
  });
});
