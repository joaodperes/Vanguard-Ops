import {describe,expect,test} from "bun:test";
import {BAYONET_CHARGE_TURN_LIMIT,BAYONET_CHARGE_COOLDOWN_MS,clampBayonetChargeYaw} from "../src/lib/movement-rules";

describe("Bayonet charge steering and cooldown rules",()=>{
  test("turn limit is a tight 8 degrees and cooldown begins after charge end",()=>{
    expect(BAYONET_CHARGE_TURN_LIMIT).toBeCloseTo(Math.PI*2/45);
    expect(BAYONET_CHARGE_TURN_LIMIT).toBeLessThan(Math.PI/12);
    expect(BAYONET_CHARGE_COOLDOWN_MS).toBe(6000);
  });
  test("clamps positive and negative turns around the initial yaw",()=>{
    const initial=1.1,limit=BAYONET_CHARGE_TURN_LIMIT;
    expect(clampBayonetChargeYaw(initial,initial+Math.PI/3)).toBeCloseTo(initial+limit);
    expect(clampBayonetChargeYaw(initial,initial-Math.PI/3)).toBeCloseTo(initial-limit);
  });
  test("wraps correctly when yaw crosses the -pi/pi boundary",()=>{
    const initial=Math.PI-.05;
    const current=-Math.PI+.3;
    expect(clampBayonetChargeYaw(initial,current)).toBeCloseTo(initial+BAYONET_CHARGE_TURN_LIMIT);
  });
  test("keeps small steering adjustments unchanged",()=>{
    const initial=-.8,delta=.1;
    expect(clampBayonetChargeYaw(initial,initial+delta)).toBeCloseTo(initial+delta);
  });
});
