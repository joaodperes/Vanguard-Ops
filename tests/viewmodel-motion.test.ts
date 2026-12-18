import { describe, expect, test } from "bun:test";
import {
  VIEWMODEL_PITCH_CAP, VIEWMODEL_PITCH_CAP_SPRAY, decayViewmodelKick, isSprayFamily, viewmodelKickPerShot,
} from "../src/lib/viewmodel-motion";

describe("first-person weapon kick while firing", () => {
  test("close-quarter automatics move the model less than one-shot weapons", () => {
    const rifle = viewmodelKickPerShot("dmr", 1.2);
    for (const family of ["pdw", "smg", "assault", "lmg"]) {
      expect(isSprayFamily(family)).toBe(true);
      const spray = viewmodelKickPerShot(family, 1.2);
      expect({ family, smaller: spray.pitch < rifle.pitch * 0.6 }).toEqual({ family, smaller: true });
      expect({ family, cap: spray.pitchCap }).toEqual({ family, cap: VIEWMODEL_PITCH_CAP_SPRAY });
    }
    expect(isSprayFamily("dmr")).toBe(false);
    expect(rifle.pitchCap).toBe(VIEWMODEL_PITCH_CAP);
  });

  test("a held trigger cannot stack the model into permanent shake", () => {
    for (const family of ["pdw", "smg", "assault", "lmg", "sniper"]) {
      const kick = viewmodelKickPerShot(family, 2.4);
      let pitch = 0, travel = 0;
      // Thirty shots at an automatic cadence with no settle between them.
      for (let i = 0; i < 30; i++) {
        pitch = Math.min(kick.pitchCap, pitch + kick.pitch);
        travel = Math.min(kick.travelCap, travel + kick.travel);
      }
      expect({ family, pitch: pitch <= VIEWMODEL_PITCH_CAP }).toEqual({ family, pitch: true });
      expect({ family, travel: travel <= kick.travelCap }).toEqual({ family, travel: true });
    }
  });

  test("the model settles at the same rate on any frame rate", () => {
    const oneBigStep = decayViewmodelKick(1, 0.1);
    let smallSteps = 1;
    for (let i = 0; i < 10; i++) smallSteps = decayViewmodelKick(smallSteps, 0.01);
    expect(Math.abs(oneBigStep - smallSteps) < 1e-9).toBe(true);
    // A stalled frame is clamped instead of collapsing the model pose, and a
    // negative frame cannot grow the kick back.
    expect(decayViewmodelKick(0.5, 5)).toBe(decayViewmodelKick(0.5, 0.25));
    expect(decayViewmodelKick(0.5, 5) < 0.06).toBe(true);
    expect(decayViewmodelKick(0.5, -1)).toBe(0.5);
    expect(Number.isFinite(decayViewmodelKick(0.5, Number.NaN))).toBe(true);
  });

  test("odd recoil values stay finite", () => {
    for (const recoil of [0, -3, Number.NaN, 99]) {
      const kick = viewmodelKickPerShot("smg", recoil, Number.NaN);
      expect(Number.isFinite(kick.pitch) && Number.isFinite(kick.travel)).toBe(true);
    }
  });
});
