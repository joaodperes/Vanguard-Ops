import { describe, expect, test } from "bun:test";
import { WEAPONS } from "../src/lib/game-data";
import {
  CENTRED_BODY_WEAPONS, MIN_SIGHT_CLEARANCE, SIGHT_WINDOW_HALF_WIDTH, adsSightAxisHeight,
  sightAxisHeight, sightOcclusion, sightOcclusionWithRiser, sightRiserHeight, weaponBodyParts,
} from "../src/lib/viewmodel-sight-clearance";
import { compatibleAttachments } from "../src/lib/game-data";

/** Every sight the weapon can actually mount, plus bare irons. */
const mountedSights = (id: string) => ["iron", ...compatibleAttachments(id, "sight").map(attachment =>
  attachment.replace(/^sight_/, ""))] as ReturnType<typeof sightOcclusion>[1][];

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

  test("iron sights need no riser on any weapon", () => {
    // Zero riser for irons keeps the existing look untouched; this is the
    // regression that would silently lift every gun off its rail.
    for (const weapon of WEAPONS) {
      if (weapon.category === "melee") continue;
      expect({ weapon: weapon.id, riser: sightRiserHeight(weapon.id, "iron") }).toEqual({ weapon: weapon.id, riser: 0 });
    }
  });

  test("mounted optics get a riser instead of a body in the sight picture", () => {
    // The Arc Pistol and Hydra Twin were reported as "parts of the weapon body
    // in the way through the sight". A rigid model cannot be aligned to the eye
    // and lowered out of the way at once, so the mount moves instead: every
    // weapon/sight pair must end up with a clear window.
    const failures: string[] = [];
    for (const weapon of WEAPONS) {
      if (weapon.category === "melee" || CENTRED_BODY_WEAPONS.has(weapon.id)) continue;
      for (const sight of mountedSights(weapon.id)) {
        const occlusion = sightOcclusionWithRiser(weapon.id, sight);
        if (occlusion.blocking.length) {
          failures.push(`${weapon.id}/${sight}: ${occlusion.blocking.map(b => `${b.name} ${b.clearance.toFixed(3)}`).join(", ")}`);
        }
        const riser = sightRiserHeight(weapon.id, sight);
        if (riser < 0 || riser > 0.05) failures.push(`${weapon.id}/${sight}: riser ${riser}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("the riser moves the axis, never the body", () => {
    // Whatever the riser is, the axis it produces must clear every part of the
    // body that shares the sight window by MIN_SIGHT_CLEARANCE.
    for (const id of ["rifle_hydra", "pistol_arc", "rifle_electron", "crossbow_reclaimer"]) {
      const axis = adsSightAxisHeight(id, "reflex");
      const topMost = weaponBodyParts(id)
        .filter(part => part.maxZ > -0.12 && part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
        .filter(part => part.minY < axis)
        .reduce((top, part) => Math.max(top, part.maxY), -Infinity);
      expect({ id, clear: topMost <= axis - MIN_SIGHT_CLEARANCE + 1e-6 }).toEqual({ id, clear: true });
    }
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
