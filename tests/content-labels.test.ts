import {describe,expect,test} from "bun:test";
import {contentLabel,labelFromContentDefinition,displayLabel} from "../src/lib/display-labels";
import {WEAPONS,ATTACHMENTS,WEAPON_SKINS,PLAYER_SKINS} from "../src/lib/game-data";
import {EQUIPMENT} from "../src/lib/equipment";
import {PERKS} from "../src/lib/perks";
import {COSMETICS} from "../src/lib/cosmetics";
import {WONDER_MODULES,WONDER_FINISHES,WONDER_KILL_EFFECTS} from "../src/lib/wonder-expansion";
import {SURVIVAL_TIER_INFO} from "../src/lib/survival";
import {TEAM_IDENTITIES} from "../src/lib/team-identity";
import {MAP_DOCUMENTS} from "../src/lib/map-documents";
import modes from "../src/data/catalogs/match-modes.json";
import {weaponChallengeDescription,WEAPON_CHALLENGES} from "../src/lib/game-data";
import achievements from "../src/data/catalogs/achievements.json";

describe("centralized content display labels",()=>{
  test("resolve entity names from the authoritative catalogs",()=>{
    expect(contentLabel("weapon",WEAPONS[0].id)).toBe(WEAPONS[0].name);
    expect(contentLabel("attachment",ATTACHMENTS[0].id)).toBe(ATTACHMENTS[0].name);
    expect(contentLabel("equipment",EQUIPMENT[0].id)).toBe(EQUIPMENT[0].name);
    expect(contentLabel("perk",PERKS[0].id)).toBe(PERKS[0].name);
    expect(contentLabel("weaponSkin",WEAPON_SKINS[0].id)).toBe(WEAPON_SKINS[0].name);
    expect(contentLabel("operatorSkin",PLAYER_SKINS[0].id)).toBe(PLAYER_SKINS[0].name);
    expect(contentLabel("cosmetic",COSMETICS[0].id)).toBe(COSMETICS[0].name);
    expect(contentLabel("wonderModule",WONDER_MODULES[0].id)).toBe(WONDER_MODULES[0].name);
    expect(contentLabel("wonderFinish",WONDER_FINISHES[0].id)).toBe(WONDER_FINISHES[0].name);
    expect(contentLabel("wonderKillEffect",WONDER_KILL_EFFECTS[0].id)).toBe(WONDER_KILL_EFFECTS[0].name);
    expect(contentLabel("team","red")).toBe(TEAM_IDENTITIES.red.label);
    expect(contentLabel("survivalTier","default")).toBe(SURVIVAL_TIER_INFO.default.label);
  });
  test("maps and modes use catalog names, not generated ID text",()=>{
    const mapId=Object.keys(MAP_DOCUMENTS)[0];
    expect(contentLabel("map",mapId)).toBe(MAP_DOCUMENTS[mapId].blueprint.name);
    const modeId=Object.keys(modes)[0];
    expect(contentLabel("mode",modeId)).toBe(modes[modeId].label);
  });
  test("achievement and rank labels resolve and unknown IDs safely fall back",()=>{
    expect(contentLabel("achievement",achievements[0].id)).toBe(achievements[0].title);
    expect(contentLabel("rank","1")).toBeTruthy();
    expect(contentLabel("weapon","missing_weapon")).toBe(displayLabel("missing_weapon"));
    expect(contentLabel("map","missing_map")).toBe(displayLabel("missing_map"));
    expect(contentLabel("map","custom_map_id","Custom Map Name")).toBe("Custom Map Name");
    expect(contentLabel("perk",null)).toBe("");
  });
  test("weapon challenge descriptions resolve current catalog weapon names",()=>{
    const challenge=WEAPON_CHALLENGES.find(item=>item.weaponId===WEAPONS[0].id && item.metric==="kills");
    if(challenge) expect(challenge.description).toContain(WEAPONS[0].name);
    expect(weaponChallengeDescription({metric:"kills",goal:12},"Renamed Weapon")).toBe("Get 12 kills with the Renamed Weapon.");
    expect(weaponChallengeDescription({metric:"double_kills_without_reload",goal:5},"Renamed Weapon")).toBe("Get 2 kills with the Renamed Weapon without reloading, 5 times.");
  });
  test("renaming a catalog label changes resolved display without editing consumers",()=>{
    expect(labelFromContentDefinition({name:"Renamed Item"},"stable_item_id")).toBe("Renamed Item");
    expect(labelFromContentDefinition(undefined,"stable_item_id")).toBe("Stable Item Id");
  });
});
