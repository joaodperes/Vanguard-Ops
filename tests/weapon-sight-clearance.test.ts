import { describe, expect, test } from "bun:test";
import { WEAPONS, weaponById } from "../src/lib/game-data";
import {
  CENTRED_BODY_WEAPONS, MIN_SIGHT_CLEARANCE, OPTIC_RETICLE_WINDOW_NDC, SIGHT_WINDOW_HALF_WIDTH,
  adsSightAxisHeight, coneClearance, usesSightCone,
  sightAxisHeight, sightOcclusion, sightOcclusionWithRiser, sightRiserHeight, weaponBodyParts,
} from "../src/lib/viewmodel-sight-clearance";
import { WEAPON_VISUALS, firstPersonPresentationScale } from "../src/lib/weapon-models";
import { adsClearance } from "../src/lib/viewmodel-clearance";
import { ADS_CAMERA_DISTANCE, ironNdcY } from "../src/lib/viewmodel-iron-sight";
import { compatibleAttachments } from "../src/lib/game-data";

/** Every sight the weapon can actually mount, plus bare irons. */
const mountedSights = (id: string) => ["iron", ...compatibleAttachments(id, "sight").map(attachment =>
  attachment.replace(/^sight_/, ""))] as ReturnType<typeof sightOcclusion>[1][];

/** Weapons whose model is deliberately centred on the eye line, or which carry
 *  their own authored sight geometry instead of the generic rail mount:
 *
 *  - launchers are aimed off the tube, so the tube *is* the sight line. The
 *    Breacher, Swarm-3 and RL-7 all left this list once their top rail was moved
 *    under the optic mount and the iron aim line dropped the body below the
 *    reticle; they now pass the ordinary rule like any firearm;
 *  - the handheld wonder devices (deployable controllers) are tablets, not guns;
 *  - the Singularity projector's housing wraps its own aperture.
 *
 *  Hellfire (shield band) and Bastion (authored rear sight) used to be here; both
 *  pass the ordinary rule now that the aim line is derived from the blade tip
 *  instead of the mount, which drops the body below the reticle.
 *
 *  The Swarm-3 used to be listed here too. It is not a tube-aimed launcher in
 *  the same sense: its rear exhaust bell was wider than its own sight rail, so
 *  the body sat on the eye line. The bell was trimmed inside the tube profile
 *  and the platform now passes the ordinary body-clearance rule.
 *
 * Every other weapon must keep its body out of the sight picture. If one of
 * these is fixed, delete it here: the second test keeps this list honest.
 */
const CENTRED_BY_DESIGN = new Set([
  "wonder_singularity",
  "wonder_chrono", "wonder_phantom", "wonder_juggernaut",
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
        // 6 cm is the ceiling: the tallest thing that has to clear the window is
        // the Reclaimer's bow prod, ~1 m from the eye. A larger value means a
        // sight is being lifted off a weapon instead of the body being fixed.
        if (riser < 0 || riser > 0.06) failures.push(`${weapon.id}/${sight}: riser ${riser}`);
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

  test("the reported bodies stay out of the sight picture", () => {
    // Arc Pistol: the emitter coils used to sit 9 mm under the axis, which put
    // a violet ring around the dot. Swarm-3: the rear exhaust bell was wider
    // than its own rail, so the launcher body filled the view.
    const arc = weaponBodyParts("pistol_arc").filter(part => part.name === "weapon_arc_coil");
    expect(arc.length).toBeGreaterThan(0);
    const arcAxis = sightAxisHeight("pistol_arc", "iron");
    for (const coil of arc) expect(arcAxis - coil.maxY).toBeGreaterThanOrEqual(0.02);

    const swarmExempt = CENTRED_BODY_WEAPONS.has("launcher_swarm");
    expect({ "swarm exempt": swarmExempt }).toEqual({ "swarm exempt": false });
    expect({ swarm: sightOcclusion("launcher_swarm", "iron").blocking })
      .toEqual({ swarm: [] });
    const swarmAxis = sightAxisHeight("launcher_swarm", "iron");
    const swarmBody = weaponBodyParts("launcher_swarm")
      .filter(part => part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
      .filter(part => part.minY < swarmAxis)          // the rail sits above the line
      .reduce((top, part) => Math.max(top, part.maxY), -Infinity);
    expect({ clear: swarmAxis - swarmBody >= 0.015 }).toEqual({ clear: true });
  });

  test("a barrel far from the eye still has to clear the sight", () => {
    // The near-eye rule alone cannot see a long barrel: at 40 cm, 2 cm of
    // clearance is only 2.8° and the part still crowds the dot. The cone rule
    // scales the requirement with distance, so this cannot regress.
    const near = coneClearance({ minZ: -0.12 });
    const far = coneClearance({ minZ: -1.0 });
    expect(far).toBeGreaterThan(near);
    expect(far).toBeGreaterThan(MIN_SIGHT_CLEARANCE);
    // Firearms are cone-checked, wonder devices and launchers are not.
    expect([usesSightCone("pistol_arc"), usesSightCone("rifle_ar"), usesSightCone("wonder_hellfire"), usesSightCone("launcher_swarm")])
      .toEqual([true, true, false, false]);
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

  test("a launcher's own rail sits under the optic it carries", () => {
    // Reported: "the scope of the RL-7, Breach-2 and Swarm-3 sits on a railing,
    // and the railing in between the weapon body and the scope does not let you
    // see a gap to aim". The rail was authored 3 cm ABOVE the sight mount plane,
    // so the optic was mounted inside its own rail. It is a platform now.
    for (const id of ["launcher_rocket", "launcher_breach", "launcher_swarm"]) {
      const mountY = adsClearance(weaponById(id), "iron",
        WEAPON_VISUALS[id]?.receiver?.[1] ?? 0.18).sightMountY;
      const rail = weaponBodyParts(id).find(part => part.name === "weapon_launcher_rail");
      expect({ weapon: id, rail: !!rail }).toEqual({ weapon: id, rail: true });
      expect({ weapon: id, underMount: rail!.maxY <= mountY - 0.004 })
        .toEqual({ weapon: id, underMount: true });
    }
  });

  test("a launcher optic leaves daylight between the reticle and the body", () => {
    // The screen-space rule (OPTIC_RETICLE_WINDOW_NDC) is what makes the launcher
    // scopes readable: the housing is 0.5-1.1 m from the eye, so 2 cm of weapon
    // clearance is ~20 px of screen. Measure the picture the renderer draws.
    for (const id of ["launcher_rocket", "launcher_breach", "launcher_swarm"]) {
      const def = weaponById(id);
      const vmScale = firstPersonPresentationScale(id, def.category);
      const axis = adsSightAxisHeight(id, "red_dot");
      const topmost = weaponBodyParts(id)
        .filter(part => part.minX < SIGHT_WINDOW_HALF_WIDTH && part.maxX > -SIGHT_WINDOW_HALF_WIDTH)
        .reduce((top, part) => {
          const near = ADS_CAMERA_DISTANCE - vmScale * part.maxZ;
          if (!(near > 0.05)) return top;
          return Math.min(top, ironNdcY(part.maxY, axis, vmScale, near));
        }, Infinity);
      // Negative is below the reticle; the window asks for a crosshair-sized gap.
      expect({ weapon: id, gap: topmost <= -OPTIC_RETICLE_WINDOW_NDC + 1e-6 })
        .toEqual({ weapon: id, gap: true });
    }
  });
});
