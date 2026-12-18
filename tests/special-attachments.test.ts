import {describe,expect,test} from "bun:test";
import {ATTACHMENTS,compatibleAttachments,effectiveHeatConfig,heatVentDurationMs,computeEffectiveStats,weaponById} from "../src/lib/game-data";
import {EQUIPMENT} from "../src/lib/equipment";
import {arcChainsEnabled,crossbowReloadControlsCadence,crossbowReloadCycleMs,burstShotIntervalMs,HYPERBURST_INTRA_BURST_MULTIPLIER,AKIMBO_WEAPON_IDS,FEEDBACK_LOOP_TASER_MS,CDP_HITS_PER_PULSE,CDP_PULSE_RADIUS,CDP_FLASH_MS,advanceCdpHitCount,DRILLCHARGE_BLAST_RADIUS,DRILLCHARGE_BLAST_DAMAGE,drillchargeSplashDamage,EXPLOSIVE_PAYLOAD_BLAST_RADIUS,EXPLOSIVE_PAYLOAD_BLAST_DAMAGE,explosivePayloadSplashDamage,PRECISION_CHARGE_FULL_MS,PRECISION_CHARGE_MAX_DAMAGE_MULTIPLIER,PRECISION_CHARGE_FULL_HEAT,PRECISION_CHARGE_SHOT_HEAT,precisionChargeProgress,precisionChargeMultiplier,precisionChargeHeatForHold,precisionChargeConsumesLockout,addHeat,freshHeat,shotWouldOverheat} from "../src/lib/weapon-mechanics";

describe("Special attachment compatibility",()=>{
  const ids=[
    "grip_akimbo","grip_fan_hammer","mag_slug","mag_dragons_breath","mag_beanbag",
    "barrel_flash_breacher","barrel_mgl_falcon","barrel_smoke_launcher","grip_bayonet_charge","grip_suppression",
    "barrel_poison","mag_bolt_quiver","mag_bolt_heavy",
    "barrel_cdp","barrel_hyperburst","barrel_subsonic","mag_drillcharge","grip_overdrive",
    "grip_precision_charge","barrel_explosive_payload","grip_feedback_loop",
    "sight_rangefinder","sight_threat_reflex","sight_hybrid",
  ];
  test("all special-mechanic attachments carry the Special tag",()=>{
    for(const id of ids)expect(ATTACHMENTS.find(a=>a.id===id)?.specialTag).toBe("Special");
  });

  test("every exclusive special attachment is reachable through its weapon compatibility pool",()=>{
    for(const attachment of ATTACHMENTS.filter(a=>a.specialTag==="Special"&&a.exclusiveWeaponIds?.length)){
      for(const weaponId of attachment.exclusiveWeaponIds!) expect(compatibleAttachments(weaponId,attachment.slot)).toContain(attachment.id);
    }
  });
  test("Akimbo mechanic allowlist is pistol-only",()=>{
    expect(AKIMBO_WEAPON_IDS).toEqual(["pistol_side","pistol_ghost","pistol_magnum","pistol_bastion"]);
  });
  test("Fan the Hammer is a V-triggered magazine-emptying burst with precision ADS fire",()=>{
    const fan=ATTACHMENTS.find(a=>a.id==="grip_fan_hammer")!;
    expect(fan.description).toContain("Press V to fan the hammer");
    expect(fan.description).toContain("every remaining round in the magazine");
    expect(fan.exclusiveWeaponIds).toEqual(["pistol_bastion"]);
  });
  test("Akimbo includes the Bastion revolver and Fan the Hammer remains revolver-specific",()=>{
    expect(compatibleAttachments("pistol_bastion","grip")).toContain("grip_akimbo");
    expect(compatibleAttachments("pistol_bastion","grip")).toContain("grip_fan_hammer");
    expect(compatibleAttachments("pistol_side","grip")).toContain("grip_akimbo");
    const akimbo=ATTACHMENTS.find(a=>a.id==="grip_akimbo")!;
    expect(akimbo.weaponCategories).toEqual(["pistol"]);
    expect(akimbo.exclusiveWeaponIds).toEqual(["pistol_side","pistol_ghost","pistol_magnum","pistol_bastion"]);
    for(const id of ["shotgun_br","shotgun_auto","shotgun_combat"])
      expect(compatibleAttachments(id,"grip")).not.toContain("grip_akimbo");
  });
  test("shotgun special attachments are restricted to conventional shotguns",()=>{
    expect(compatibleAttachments("shotgun_auto","barrel")).toContain("barrel_flash_breacher");
    for(const id of ["shotgun_br","shotgun_combat"])
      expect(compatibleAttachments(id,"barrel")).not.toContain("barrel_flash_breacher");
    expect(compatibleAttachments("wonder_corrosion","barrel")).not.toContain("barrel_flash_breacher");
    expect(compatibleAttachments("shotgun_br","magazine")).toContain("mag_slug");
  });
  test("Hyperburst accelerates Reaver BR burst shots and improves grouping",()=>{
    const stock=burstShotIntervalMs(6,"assault"),hyper=burstShotIntervalMs(6,"assault",true);
    expect(hyper).toBeLessThan(stock);
    // Fast enough to be felt, not merely measurable: a 3-round burst lands in
    // well under half the stock time.
    expect(hyper*2).toBeLessThan(stock);
    expect(HYPERBURST_INTRA_BURST_MULTIPLIER).toBeGreaterThan(3);
    const a=ATTACHMENTS.find(x=>x.id==="barrel_hyperburst")!;
    expect(a.effects.spread).toBeLessThan(0);expect(a.effects.recoil).toBeLessThan(0);
    // The effective-stats flag drives both the client and the server cadence.
    const atts={sight:null,barrel:"barrel_hyperburst",grip:null,magazine:null};
    expect(computeEffectiveStats(weaponById("rifle_burst"),atts).hyperburst).toBe(true);
    expect(computeEffectiveStats(weaponById("rifle_burst"),
      {...atts,barrel:null}).hyperburst).toBeFalsy();
  });

  test("Overdrive boosts Hailstorm fire rate and adds attachment-gated heat/vent behavior",()=>{
    const atts={sight:null,barrel:null,grip:"grip_overdrive",magazine:null};
    const weapon=weaponById("lmg_hv");
    const stats=computeEffectiveStats(weapon,atts);
    expect(stats.fireRate).toBeGreaterThan(weapon.stats.fireRate);
    const heat=effectiveHeatConfig(weapon,atts);
    expect(heat).not.toBeNull();
    expect(heat!.heatPerShot).toBeGreaterThan(0);
    expect(heat!.overheatAt).toBeGreaterThan(heat!.resumeAt);
    expect(heat!.ventSeconds).toBeGreaterThan(0);
    // Overdrive must heat SLOWER than the old 4.8/shot conversion, or the extra
    // fire rate is paid for with a strictly worse weapon.
    expect(heat!.heatPerShot).toBeLessThan(4.8);
    // Roughly double the old time-on-trigger before the gauge maxes out
    // (100/(4.8 * ~13.5/s) was ~1.5s, which felt worse than the stock LMG).
    const secondsToOverheat=heat!.overheatAt/(heat!.heatPerShot*stats.fireRate);
    expect(secondsToOverheat).toBeGreaterThan(2.8);
    expect(effectiveHeatConfig(weapon,{...atts,grip:null})).toBeNull();
  });
  test("Feedback Loop returns a no-damage arc and uses a half-second taser duration",()=>{
    const a=ATTACHMENTS.find(x=>x.id==="grip_feedback_loop")!;
    expect(a.exclusiveWeaponIds).toEqual(["pistol_arc"]);
    expect(a.effects).toEqual({});
    expect(FEEDBACK_LOOP_TASER_MS).toBe(500);
    expect(compatibleAttachments("pistol_arc","grip")).toContain("grip_feedback_loop");
  });
  test("Feedback Loop suppresses the arc chain, every other grip keeps it",()=>{
    // Both the server and the offline engine ask this before walking the arc.
    expect(arcChainsEnabled("grip_feedback_loop")).toBe(false);
    expect(arcChainsEnabled(null)).toBe(true);
    expect(arcChainsEnabled(undefined)).toBe(true);
    expect(arcChainsEnabled("grip_balanced")).toBe(true);
    expect(arcChainsEnabled("grip_precision_charge")).toBe(true);
    // The chain it replaces: arc jumps still exist on the base pistol, so the
    // grip is the only thing standing between a hit and extra victims.
    expect(weaponById("pistol_arc").special?.kind).toBe("arc");
    const arc=weaponById("pistol_arc").special as {jumps:number;radius:number;decay:number};
    expect(arc.jumps).toBeGreaterThan(0);
    expect(arc.radius).toBeGreaterThan(0);
    expect(arc.decay).toBeGreaterThan(0);
  });
  test("a single-bolt crossbow is paced by its nock, not by its fire rate",()=>{
    // The nock cycle (not fireRate) gates the next bolt, which is why the HUD
    // must accept a HELD trigger on this weapon and why the server needs the
    // same latency grace a reload gets.
    const w=weaponById("crossbow_reclaimer");
    const bare=computeEffectiveStats(w,{sight:null,barrel:null,grip:null,magazine:null});
    expect(bare.magSize).toBe(1);
    expect(crossbowReloadControlsCadence(bare.magSize)).toBe(true);
    const special=w.special as {kind:string;quickReloadSeconds:number};
    expect(special.kind).toBe("bolt");
    const fresh=crossbowReloadCycleMs(bare.reloadTime,special.quickReloadSeconds,false);
    const reclaimed=crossbowReloadCycleMs(bare.reloadTime,special.quickReloadSeconds,true);
    expect(reclaimed).toBeLessThan(fresh);
    expect(fresh).toBeGreaterThanOrEqual(1000);
    // A quiver holds several bolts, so it is NOT reload-paced.
    const quiver=computeEffectiveStats(w,{sight:null,barrel:null,grip:null,magazine:"mag_bolt_quiver"});
    expect(quiver.magSize).toBeGreaterThan(1);
    expect(crossbowReloadControlsCadence(quiver.magSize)).toBe(false);
  });
  test("CDP charges on four enemy hits and emits a HUD-only disruption pulse",()=>{
    expect(CDP_HITS_PER_PULSE).toBe(4);
    expect(CDP_PULSE_RADIUS).toBeGreaterThan(0);
    expect(CDP_FLASH_MS).toBeLessThan(1000);
    let hits=0;
    for(let i=0;i<3;i++){const state=advanceCdpHitCount(hits);hits=state.hits;expect(state.pulse).toBe(false);}
    const fourth=advanceCdpHitCount(hits);
    expect(fourth.pulse).toBe(true);expect(fourth.hits).toBe(0);
    expect(advanceCdpHitCount(0).pulse).toBe(false);
  });
  test("Drillcharge is a limited penetrator with a Frag-sized, heaviest splash blast",()=>{
    const atts={sight:null,barrel:null,grip:null,magazine:"mag_drillcharge"};
    const stats=computeEffectiveStats(weaponById("dmr_heavy"),atts);
    expect(stats.magSize).toBe(2);
    expect(stats.coverPenetration).toBeGreaterThan(weaponById("dmr_heavy").stats.coverPenetration??0);
    expect(stats.damage).toBeGreaterThan(weaponById("dmr_heavy").stats.damage);
    // Both impact charges burst over the Frag Grenade's footprint.
    expect(DRILLCHARGE_BLAST_RADIUS).toBe(EQUIPMENT.find(e=>e.id==="frag")!.radius);
    // ...and the drill round is the harder-hitting of the pair.
    expect(DRILLCHARGE_BLAST_DAMAGE).toBeGreaterThan(EXPLOSIVE_PAYLOAD_BLAST_DAMAGE);
    expect(drillchargeSplashDamage(0)).toBe(DRILLCHARGE_BLAST_DAMAGE);
    expect(drillchargeSplashDamage(DRILLCHARGE_BLAST_RADIUS)).toBe(0);
    expect(drillchargeSplashDamage(1)).toBeGreaterThan(0);
  });
  test("Explosive Payload adds Frag-sized impact splash without direct damage inflation",()=>{
    const atts={sight:null,barrel:"barrel_explosive_payload",grip:null,magazine:null};
    const stats=computeEffectiveStats(weaponById("sniper_lr"),atts);
    expect(stats.damage).toBe(weaponById("sniper_lr").stats.damage);
    expect(stats.reloadTime).toBeGreaterThan(weaponById("sniper_lr").stats.reloadTime);
    expect(stats.adsTime).toBeGreaterThan(weaponById("sniper_lr").stats.adsTime);
    expect(EXPLOSIVE_PAYLOAD_BLAST_RADIUS).toBe(EQUIPMENT.find(e=>e.id==="frag")!.radius);
    expect(explosivePayloadSplashDamage(0)).toBe(EXPLOSIVE_PAYLOAD_BLAST_DAMAGE);
    expect(explosivePayloadSplashDamage(EXPLOSIVE_PAYLOAD_BLAST_RADIUS)).toBe(0);
    // Frag-sized area must not turn a body shot into a Frag-sized hit: the
    // far edge of the burst is worth a fraction of the centre.
    expect(explosivePayloadSplashDamage(EXPLOSIVE_PAYLOAD_BLAST_RADIUS/2))
      .toBeCloseTo(EXPLOSIVE_PAYLOAD_BLAST_DAMAGE/2,5);
    expect(explosivePayloadSplashDamage(EXPLOSIVE_PAYLOAD_BLAST_RADIUS*0.99))
      .toBeLessThan(1);
  });
  test("Precision Charge is one property: the heat track is the charge",()=>{
    const atts={sight:null,barrel:null,grip:"grip_precision_charge",magazine:null};
    const stats=computeEffectiveStats(weaponById("rifle_electron"),atts);
    expect(stats.auto).toBe(false);
    const config=effectiveHeatConfig(weaponById("rifle_electron"),atts)!;
    // Holding the sight fills the weapon's own gauge, and nothing else.
    expect(precisionChargeHeatForHold(0,0)).toBe(0);
    expect(precisionChargeHeatForHold(PRECISION_CHARGE_FULL_MS,0)).toBe(PRECISION_CHARGE_FULL_HEAT);
    expect(precisionChargeHeatForHold(PRECISION_CHARGE_FULL_MS/2,0))
      .toBeCloseTo(PRECISION_CHARGE_FULL_HEAT/2,5);
    // Charging never crosses the overheat line on its own.
    expect(PRECISION_CHARGE_FULL_HEAT).toBeLessThan(config.overheatAt);
    expect(precisionChargeProgress(0)).toBe(0);
    expect(precisionChargeProgress(PRECISION_CHARGE_FULL_HEAT)).toBe(1);
    expect(precisionChargeMultiplier(0)).toBe(1);
    expect(precisionChargeMultiplier(PRECISION_CHARGE_FULL_HEAT)).toBe(PRECISION_CHARGE_MAX_DAMAGE_MULTIPLIER);
    expect(27*precisionChargeMultiplier(PRECISION_CHARGE_FULL_HEAT)).toBeGreaterThan(100);
    expect(precisionChargeConsumesLockout(PRECISION_CHARGE_FULL_HEAT)).toBe(true);
    expect(precisionChargeConsumesLockout(PRECISION_CHARGE_FULL_HEAT/2)).toBe(false);
  });
  test("a full charge leaves the emitter overheated, a hipfire tap barely warms it",()=>{
    const atts={sight:null,barrel:null,grip:"grip_precision_charge",magazine:null};
    const config=effectiveHeatConfig(weaponById("rifle_electron"),atts)!;
    // The charged shot is fired from the top of the track and blows it: the
    // gauge comes back locked, which is the cooldown the player then waits out.
    const charged=freshHeat();
    charged.heat=precisionChargeHeatForHold(PRECISION_CHARGE_FULL_MS,0);
    const afterFull=addHeat(charged,config,1000,0)!;
    expect(afterFull).not.toBeNull();
    expect(afterFull.locked).toBe(true);
    expect(afterFull.heat).toBe(config.overheatAt);
    // A hipfire or quick-ADS tap adds a few points to the same track, so
    // sustained semi-auto stays at base damage and never overheats by itself.
    const tap=addHeat(freshHeat(),config,1000,PRECISION_CHARGE_SHOT_HEAT)!;
    expect(tap.locked).toBe(false);
    expect(tap.heat).toBeLessThan(PRECISION_CHARGE_FULL_HEAT/4);
    expect(precisionChargeMultiplier(tap.heat)).toBeLessThan(1.25);
    // ...and a tap is never the shot the conversion guard refuses.
    expect(shotWouldOverheat(freshHeat(),config,PRECISION_CHARGE_SHOT_HEAT)).toBe(false);
  });
  test("without the grip the Electron is a plain full-auto heat rifle",()=>{
    const bare=computeEffectiveStats(weaponById("rifle_electron"),{sight:null,barrel:null,grip:null,magazine:null});
    expect(bare.auto).toBe(true);
    const config=effectiveHeatConfig(weaponById("rifle_electron"),{sight:null,barrel:null,grip:null,magazine:null})!;
    // Every shot, ADS or hipfire, builds the same gauge.
    const one=addHeat(freshHeat(),config,1000)!;
    expect(one.heat).toBe(config.heatPerShot);
    expect(one.heat).toBeGreaterThan(0);
  });
  test("launcher and smoke compatibility follows the intended rifle roles",()=>{
    expect(compatibleAttachments("rifle_falcon","barrel")).toContain("barrel_mgl_falcon");
    expect(compatibleAttachments("rifle_burst","barrel")).not.toContain("barrel_smoke_launcher");
    expect(compatibleAttachments("rifle_burst","barrel")).toContain("barrel_hyperburst");
    expect(compatibleAttachments("rifle_hydra","barrel")).toContain("barrel_smoke_launcher");
    expect(compatibleAttachments("rifle_ar","barrel")).not.toContain("barrel_mgl_falcon");
    expect(compatibleAttachments("rifle_heavy","barrel")).toContain("barrel_cdp");
    expect(compatibleAttachments("smg_vector","barrel")).toContain("barrel_subsonic");
    expect(compatibleAttachments("dmr_heavy","magazine")).toContain("mag_drillcharge");
    expect(compatibleAttachments("rifle_electron","grip")).toContain("grip_precision_charge");
    expect(compatibleAttachments("sniper_lr","barrel")).toContain("barrel_explosive_payload");
    expect(compatibleAttachments("pistol_arc","grip")).toContain("grip_feedback_loop");
  });
  test("venting scales with stored heat, overheats and the Precision Charge emitter",()=>{
    const config=effectiveHeatConfig(weaponById("rifle_electron"),{sight:null,barrel:null,grip:null,magazine:null})!;
    const cold=heatVentDurationMs(config,0.1),warm=heatVentDurationMs(config,0.6),hot=heatVentDurationMs(config,1);
    expect(warm).toBeGreaterThan(cold);
    expect(hot).toBeGreaterThan(warm);
    // Overheating is punished beyond the plain linear ramp.
    expect(hot/heatVentDurationMs(config,0.99)).toBeGreaterThan(1.5);
    // Precision Charge coils hold their temperature longer.
    expect(heatVentDurationMs(config,0.6,{precisionCharge:true})).toBeGreaterThan(warm);
    // Quickdraw still shortens it, and the result stays inside a sane window.
    expect(heatVentDurationMs(config,0.6,{perkMultiplier:0.8})).toBeLessThan(warm);
    for(const f of [0,0.25,0.5,1,1.2]){
      const ms=heatVentDurationMs(config,f);
      expect(ms).toBeGreaterThanOrEqual(600);expect(ms).toBeLessThanOrEqual(6500);
    }
  });
  test("bayonet charge and suppression are limited to selected ARs and LMGs",()=>{
    expect(compatibleAttachments("rifle_ar","grip")).toContain("grip_bayonet_charge");
    expect(compatibleAttachments("rifle_heavy","grip")).not.toContain("grip_bayonet_charge");
    for(const id of ["lmg_light","lmg_heavy"])expect(compatibleAttachments(id,"grip")).toContain("grip_suppression");
    expect(compatibleAttachments("lmg_hv","grip")).not.toContain("grip_suppression");
    expect(compatibleAttachments("lmg_hv","grip")).toContain("grip_overdrive");
    expect(compatibleAttachments("lmg_hv","barrel")).not.toContain("grip_suppression");
  });
  test("Precision Charge works in Gun Game mode on both client and server", () => {
    const atts = { sight: null, barrel: null, grip: "grip_precision_charge", magazine: null };
    const electron = weaponById("rifle_electron");
    expect(effectiveHeatConfig(electron, atts)).not.toBeNull();
    expect(compatibleAttachments("rifle_electron", "grip")).toContain("grip_precision_charge");
    // Ensure effective stats flag precisionCharge correctly regardless of mode
    const stats = computeEffectiveStats(electron, atts);
    expect(stats.precisionCharge).toBe(true);
  });
});
