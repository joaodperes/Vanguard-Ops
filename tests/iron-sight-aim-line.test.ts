import { describe, expect, test } from "bun:test";
import { WEAPONS, weaponById } from "../src/lib/game-data";
import { WEAPON_VISUALS, firstPersonPresentationScale } from "../src/lib/weapon-models";
import { adsClearance } from "../src/lib/viewmodel-clearance";
import { sightAxisHeight, ironBladeTipHeight } from "../src/lib/viewmodel-sight-clearance";
import {
  ADS_CAMERA_DISTANCE, IRON_BRIDGE_HEIGHT, IRON_BRIDGE_Y, IRON_EAR_HEIGHT, IRON_EAR_Y,
  IRON_POST_HEIGHT, IRON_POST_RISE, IRON_POST_WIDTH, IRON_POST_Z, IRON_REFERENCE_FOV,
  IRON_SIGHT_RETICLE_CLEARANCE, firstPersonMuzzleZ, ironNdcY, ironPostDepth, tanHalfFov,
} from "../src/lib/viewmodel-iron-sight";

/** Where the ADS pose actually puts a weapon-local point, in NDC and in pixel
 *  rows at 720p (the renderer's 360 px half-height). */
function screenRow(id: string, localY: number, localZ: number) {
  const vmScale = firstPersonPresentationScale(id, weaponById(id).category);
  const depth = ADS_CAMERA_DISTANCE - vmScale * localZ;
  const axis = sightAxisHeight(id, "iron");
  const ndc = ironNdcY(localY, axis, vmScale, depth);
  return { ndc, px: ndc * 360, depth };
}

const ironWeapons = WEAPONS.filter(weapon => weapon.category !== "melee" && !weapon.wonder);

/** Blade tip in weapon-local space, exactly as the engine's sight geometry
 *  builds it: the generic post, or the Bastion's authored front blade. */
function bladeTip(id: string) {
  const receiverHeight = WEAPON_VISUALS[id]?.receiver?.[1] ?? 0.18;
  const mountY = adsClearance(weaponById(id), "iron", receiverHeight).sightMountY;
  return { y: ironBladeTipHeight(id, mountY), z: firstPersonMuzzleZ(id) + IRON_POST_Z, mountY };
}

describe("iron sights sit under the reticle, not around it", () => {
  test("the blade tip lands just below the crosshair on every iron-sighted weapon", () => {
    // The bug this pins: the aim line was the top of the *mount*, then a 1.3 cm
    // lift, so the blade stood in the middle of the screen and its tip covered
    // the dot the player was aiming with. Now the alignment is derived from the
    // tip, which always projects IRON_SIGHT_RETICLE_CLEARANCE below the reticle.
    for (const weapon of ironWeapons) {
      const tip = bladeTip(weapon.id);
      const row = screenRow(weapon.id, tip.y, tip.z);
      expect({ weapon: weapon.id, ndc: Number(row.ndc.toFixed(6)) })
        .toEqual({ weapon: weapon.id, ndc: -IRON_SIGHT_RETICLE_CLEARANCE });
    }
  });

  test("nothing of the iron sight reaches back up to the reticle", () => {
    for (const weapon of ironWeapons) {
      const tip = bladeTip(weapon.id);
      const base = screenRow(weapon.id, tip.mountY, tip.z);
      const ear = screenRow(weapon.id, tip.mountY + IRON_EAR_Y + IRON_EAR_HEIGHT / 2, tip.z);
      const bridge = screenRow(weapon.id, tip.mountY + IRON_BRIDGE_Y + IRON_BRIDGE_HEIGHT / 2, tip.z);
      // The blade's base, the notch's wings and the rail bridge all finish below
      // the reticle line: the whole rear sight lives in the lower half.
      for (const [name, row] of [["base", base], ["ear", ear], ["bridge", bridge]] as const) {
        expect({ weapon: weapon.id, part: name, belowReticle: row.ndc < 0 })
          .toEqual({ weapon: weapon.id, part: name, belowReticle: true });
      }
    }
  });

  test("the front post is small: a blade, not a slab across the sight picture", () => {
    // It used to be 12 x 38 mm, which at the Wasp's presentation scale covered
    // ~24 px of the screen centre. It is 9 x 30 mm now, and every number comes
    // from one place so the three sites that draw it cannot drift apart.
    expect(IRON_POST_WIDTH).toBeLessThan(0.012);
    expect(IRON_POST_HEIGHT).toBeLessThan(0.038);
    expect(IRON_POST_RISE).toBeLessThan(0.007);
    const wasp = screenRow("smg_compact", bladeTip("smg_compact").y, bladeTip("smg_compact").z);
    // 3/4 of an inch of steel at 40 cm: ~12 px of screen, not the 24 px slab.
    expect(firstPersonPresentationScale("smg_compact", weaponById("smg_compact").category) * IRON_POST_WIDTH /
      (wasp.depth * tanHalfFov(IRON_REFERENCE_FOV)) * 640).toBeLessThan(16);
  });

  test("the alignment moves the model down, never up, and not off the screen", () => {
    // Dropping the axis by a blade height has to stay a nudge. A weapon whose
    // body fell tens of pixels would read as a different gun.
    for (const weapon of ironWeapons) {
      const tip = bladeTip(weapon.id);
      const vmScale = firstPersonPresentationScale(weapon.id, weapon.category);
      const depth = ADS_CAMERA_DISTANCE - vmScale * tip.z;
      const mountRow = ironNdcY(tip.mountY, tip.mountY, vmScale, depth) * 360;
      const axisRow = ironNdcY(tip.mountY, sightAxisHeight(weapon.id, "iron"), vmScale, depth) * 360;
      const shift = mountRow - axisRow;
      expect({ weapon: weapon.id, down: shift > 0 }).toEqual({ weapon: weapon.id, down: true });
      expect({ weapon: weapon.id, bounded: shift < 60 }).toEqual({ weapon: weapon.id, bounded: true });
    }
  });

  test("the shared rule is what the sight axis is built from", () => {
    // sightAxisHeight must not quietly go back to mount + lift: check the two
    // agree for a weapon whose blade is the generic post.
    const mountY = adsClearance(weaponById("rifle_ar"), "iron",
      WEAPON_VISUALS.rifle_ar.receiver[1]).sightMountY;
    const tipY = ironBladeTipHeight("rifle_ar", mountY);
    const expected = tipY + IRON_SIGHT_RETICLE_CLEARANCE * ironPostDepth("rifle_ar") *
      tanHalfFov(IRON_REFERENCE_FOV) / firstPersonPresentationScale("rifle_ar", weaponById("rifle_ar").category);
    expect(sightAxisHeight("rifle_ar", "iron")).toBeCloseTo(expected, 9);
    expect(tipY).toBeCloseTo(mountY + IRON_POST_RISE, 9);
  });
});
