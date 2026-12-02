import { describe, expect, test } from "bun:test";
import { WEAPONS } from "../src/lib/game-data";
import {
  MIN_SIGHT_CLEARANCE, SIGHT_WINDOW_HALF_WIDTH, sightAxisHeight, sightOcclusion, weaponBodyParts,
} from "../src/lib/viewmodel-sight-clearance";

/** Weapons whose model is deliberately centred on the eye line, or which carry
 *  their own authored sight geometry instead of the generic rail mount:
 *
 *  - launchers are aimed off the tube, so the tube *is* the sight line;
 *  - the handheld wonder devices (deployable controllers) are tablets, not guns;
 *  - Hellfire is a shielded flamethrower whose shield band crosses the eye line;
 *  - the Singularity projector's housing wraps its own aperture;
 *  - Bastion mounts its rear sight at its own authored coordinate.
 *
 * Every other weapon must keep its body out of the sight picture. If one of
 * these is fixed, delete it here: the second test keeps this list honest.
 */
const CENTRED_BY_DESIGN = new Set([
  "launcher_rocket", "launcher_breach", "launcher_swarm",
  "wonder_hellfire", "wonder_singularity",
  "wonder_chrono", "wonder_phantom", "wonder_juggernaut",
  "pistol_bastion",
]);

describe("weapon body vs sight picture while aiming", () => {
  test("no weapon body part covers the crosshair once the sight is aligned", () => {
    for (const weapon of WEAPONS) {
      if (weapon.category === "melee") continue;
      if (CENTRED_BY_DESIGN.has(weapon.id)) continue;
      const occlusion = sightOcclusion(weapon.id, "iron");
      // The failure message names the part and how far it intrudes, so a
      // reshaped stock is obvious rather than a bare boolean.
      expect({ weapon: weapon.id, blocking: occlusion.blocking }).toEqual({ weapon: weapon.id, blocking: [] });
    }
  });

  test("the documented exceptions are still the only ones", () => {
    const offenders = WEAPONS
      .filter(weapon => weapon.category !== "melee" && sightOcclusion(weapon.id, "iron").blocking.length > 0)
      .map(weapon => weapon.id)
      .sort();
    // A weapon that gets fixed must leave this list, and a new offender cannot
    // hide behind an allowlist entry that no longer applies.
    expect(offenders).toEqual([...CENTRED_BY_DESIGN].sort());
  });

  test("bullpup butts keep their top line under the sight", () => {
    // A bullpup places its butt directly under the eye, which is what made the
    // Hydra Twin's back end cover the target while aiming. Grow those butts up
    // to a hard ceiling 30 mm below the sight axis and never past it.
    for (const id of ["rifle_hydra", "rifle_burst", "rifle_electron"]) {
      const axis = sightAxisHeight(id, "iron");
      const rear = weaponBodyParts(id)
        .filter(part => part.maxZ > -0.12 && part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
        .reduce((top, part) => Math.max(top, part.maxY), -Infinity);
      expect({ weapon: id, clearance: rear <= axis - MIN_SIGHT_CLEARANCE }).toEqual({ weapon: id, clearance: true });
    }
  });
});
