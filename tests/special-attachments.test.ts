import {describe,expect,test} from "bun:test";
import {ATTACHMENTS,compatibleAttachments} from "../src/lib/game-data";

describe("Special attachment compatibility",()=>{
  const ids=[
    "grip_akimbo","grip_fan_hammer","mag_slug","mag_dragons_breath","mag_beanbag",
    "barrel_flash_breacher","barrel_mgl_falcon","barrel_smoke_launcher","grip_bayonet_charge","grip_suppression",
  ];
  test("all special-mechanic attachments carry the Special tag",()=>{
    for(const id of ids)expect(ATTACHMENTS.find(a=>a.id===id)?.specialTag).toBe("Special");
  });
  test("Akimbo includes the Bastion revolver and Fan the Hammer remains revolver-specific",()=>{
    expect(compatibleAttachments("pistol_bastion","grip")).toContain("grip_akimbo");
    expect(compatibleAttachments("pistol_bastion","grip")).toContain("grip_fan_hammer");
    expect(compatibleAttachments("pistol_side","grip")).toContain("grip_akimbo");\n    const akimbo=ATTACHMENTS.find(a=>a.id==="grip_akimbo")!;\n    expect(akimbo.weaponCategories).toEqual(["pistol"]);\n    expect(akimbo.exclusiveWeaponIds).toEqual(["pistol_side","pistol_ghost","pistol_magnum","pistol_bastion"]);
    for(const id of ["shotgun_br","shotgun_auto","shotgun_combat"])
      expect(compatibleAttachments(id,"grip")).not.toContain("grip_akimbo");
  });
  test("shotgun special attachments are restricted to conventional shotguns",()=>{
    for(const id of ["shotgun_br","shotgun_auto","shotgun_combat"])
      expect(compatibleAttachments(id,"barrel")).toContain("barrel_flash_breacher");
    expect(compatibleAttachments("wonder_corrosion","barrel")).not.toContain("barrel_flash_breacher");
    expect(compatibleAttachments("shotgun_br","magazine")).toContain("mag_slug");
  });
  test("launcher and smoke compatibility follows the intended rifle roles",()=>{
    expect(compatibleAttachments("rifle_falcon","barrel")).toContain("barrel_mgl_falcon");
    expect(compatibleAttachments("rifle_burst","barrel")).toContain("barrel_smoke_launcher");
    expect(compatibleAttachments("rifle_hydra","barrel")).toContain("barrel_smoke_launcher");
    expect(compatibleAttachments("rifle_ar","barrel")).not.toContain("barrel_mgl_falcon");
  });
  test("bayonet charge and suppression are limited to selected ARs and LMGs",()=>{
    for(const id of ["rifle_ar","rifle_heavy"])expect(compatibleAttachments(id,"grip")).toContain("grip_bayonet_charge");
    for(const id of ["lmg_hv","lmg_light","lmg_heavy"])expect(compatibleAttachments(id,"grip")).toContain("grip_suppression");
    expect(compatibleAttachments("lmg_hv","barrel")).not.toContain("grip_suppression");
  });
});
