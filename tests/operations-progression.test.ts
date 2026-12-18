import {describe, expect, test} from "bun:test";
import achievements from "../src/data/catalogs/achievements.json";
import {eligibleOperationAchievements} from "../src/lib/operation-achievements";
import {
  OPERATIONS,createOperationState,operationById,operationStarCriteria,operationStars,
  recordOperation,operationActVeteranProgress,operationActVeteranComplete,
  operationActAchievementId,normalizeOperationProgress,
  type OperationState,type OperationProgress,
} from "../src/lib/operations";

function completedState(missionId:string,difficulty:OperationState["difficulty"]="normal",optional:"active"|"complete"|"failed"="complete"):OperationState {
  const mission=operationById(missionId)!;
  return {...createOperationState(missionId,difficulty),stage:mission.objectives.length,elapsed:60,status:"won",optionalChallengeStatus:optional};
}

describe("Operations third-star and Veteran act progression",()=>{
  test("every mission has an optional objective separate from intel",()=>{
    expect(OPERATIONS).toHaveLength(12);
    expect([1,2,3].every(act=>OPERATIONS.filter(mission=>mission.act===act).length===4)).toBe(true);
    expect(OPERATIONS.every(mission=>!!mission.optionalChallenge)).toBe(true);
    expect(OPERATIONS.every(mission=>mission.optionalObjective.label.length>0)).toBe(true);
  });

  test("the third star uses optional objectives, not Veteran or personal deaths",()=>{
    const normal=completedState("silent_entry","normal","complete");
    const criteria=operationStarCriteria(normal,99);
    expect(criteria[2]).toEqual({label:"Complete all optional objectives",earned:true});
    expect(operationStars(operationById("silent_entry")!,normal,99)).toBe(2);

    const veteranWithoutObjective=completedState("silent_entry","veteran","failed");
    expect(operationStarCriteria(veteranWithoutObjective,0)[2].earned).toBe(false);

    const intelOnly=completedState("silent_entry","normal","failed");
    intelOnly.intel=true;
    expect(operationStarCriteria(intelOnly,0)[2].earned).toBe(false);
  });

  test("Veteran clears persist across later non-Veteran replays",()=>{
    const veteran=recordOperation({},completedState("silent_entry","veteran","failed"));
    expect(veteran.silent_entry.veteran).toBe(true);
    const replay=recordOperation(veteran,completedState("silent_entry","normal","complete"));
    expect(replay.silent_entry.veteran).toBe(true);
    expect(replay.silent_entry.completions).toBe(2);

    const normalized=normalizeOperationProgress(replay);
    expect(normalized.silent_entry.veteran).toBe(true);
  });

  test("an act achievement requires all four distinct missions on Veteran",()=>{
    const progress:OperationProgress={};
    for(const mission of OPERATIONS.filter(m=>m.act===1))progress[mission.id]={stars:1,bestSeconds:60,intel:false,completions:1,veteran:true};
    expect(operationActVeteranProgress(1,progress)).toBe(4);
    expect(operationActVeteranComplete(1,progress)).toBe(true);
    expect(operationActVeteranComplete(2,progress)).toBe(false);

    delete progress.cold_trail;
    expect(operationActVeteranProgress(1,progress)).toBe(3);
    expect(operationActVeteranComplete(1,progress)).toBe(false);
    expect(new Set([1,2,3].map(operationActAchievementId)).size).toBe(3);
  });

  test("each completed act yields one achievement and no other act is granted",()=>{
    const progress:OperationProgress={};
    for(const mission of OPERATIONS.filter(m=>m.act===1))progress[mission.id]={stars:1,bestSeconds:60,intel:false,completions:1,veteran:true};
    expect(eligibleOperationAchievements(progress).map(a=>a.id)).toEqual(["operations_act_1_veteran"]);
    for(const mission of OPERATIONS)progress[mission.id]={stars:1,bestSeconds:60,intel:false,completions:1,veteran:true};
    expect(eligibleOperationAchievements(progress).map(a=>a.id)).toEqual([
      "operations_act_1_veteran","operations_act_2_veteran","operations_act_3_veteran",
    ]);
  });

  test("the catalog contains exactly three title-less Operations act achievements",()=>{
    const operations=achievements.filter(a=>a.id.startsWith("operations_act_"));
    expect(operations).toHaveLength(3);
    expect(operations.every(a=>!("rewardTitle" in a))).toBe(true);
    expect(operations.map(a=>a.metric).sort()).toEqual([1,2,3].map(operationActAchievementId).sort());
  });
});
