import {describe,expect,test} from "bun:test";
import {MAP_LIST,mapAllowedForMode,getMap} from "../src/lib/game-protocol";
import {MATCH_MODES,DAILY_CHALLENGE_POOL,WEEKLY_CHALLENGE_POOL} from "../src/lib/game-data";
import {COMPETITIVE_MODE_IDS,MAP_GUIDES} from "../src/lib/tutorial";

describe("retired Dustwater and Frontier content",()=>{
  test("retired map and mode are absent from public choices",()=>{
    expect(MAP_LIST.some(map=>map.id==="dustwater")).toBe(false);
    expect(Reflect.get(MATCH_MODES,"frontier")).toBeUndefined();
    expect(mapAllowedForMode("tdm","dustwater")).toBe(false);
    expect(mapAllowedForMode("frontier","compound")).toBe(false);
    expect(getMap("dustwater").id).toBe("compound");
    expect(COMPETITIVE_MODE_IDS).not.toContain("frontier");
    expect(MAP_GUIDES.some(map=>map.id==="dustwater")).toBe(false);
  });
  test("retired map and mode have no rotating challenges",()=>{
    for(const challenge of [...DAILY_CHALLENGE_POOL,...WEEKLY_CHALLENGE_POOL]){
      expect(challenge.mapId).not.toBe("dustwater");
      expect(challenge.metric).not.toMatch(/^frontier_/);
    }
  });
});
