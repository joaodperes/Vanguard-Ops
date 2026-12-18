import {db} from "./db";
import {ACHIEVEMENTS,type AchievementDef} from "./game-data";
import {levelForXp} from "./progression";
import {careerXpAfterMatch} from "./career";
import {
  operationActAchievementId,operationActVeteranComplete,
  type OperationProgress,type OperationAchievementReward,
} from "./operations";

export function eligibleOperationAchievements(progress:OperationProgress):AchievementDef[] {
  return [1,2,3].flatMap(act=>{
    const achievement=ACHIEVEMENTS.find(a=>a.id===operationActAchievementId(act));
    return achievement&&operationActVeteranComplete(act,progress)?[achievement]:[];
  });
}

function achievementReward(achievement:AchievementDef):OperationAchievementReward {
  return {id:achievement.id,title:achievement.title,description:achievement.description,rewardXp:achievement.rewardXp,rewardCredits:achievement.rewardCredits};
}

/** Grant eligible act achievements idempotently, including their catalog XP and
 * credits. The player update is optimistic so concurrent completion requests
 * cannot pay the same reward twice. */
export async function grantOperationAchievements(playerId:string,progress:OperationProgress):Promise<OperationAchievementReward[]> {
  for(let attempt=0;attempt<4;attempt++){
    try{
      const result=await db.$transaction(async tx=>{
        const player=await tx.player.findUniqueOrThrow({where:{id:playerId},include:{achievements:true}});
        const earned=new Set(player.achievements.map(a=>a.achievementId));
        const missing=eligibleOperationAchievements(progress).filter(a=>!earned.has(a.id));
        if(!missing.length)return [] as OperationAchievementReward[];
        const xp=missing.reduce((sum,a)=>sum+a.rewardXp,0),credits=missing.reduce((sum,a)=>sum+a.rewardCredits,0);
        const updated=await tx.player.updateMany({
          where:{id:playerId,xp:player.xp,credits:player.credits,careerXp:player.careerXp,careerRank:player.careerRank},
          data:{
            xp:{increment:xp},credits:{increment:credits},level:levelForXp(player.xp+xp),
            careerXp:careerXpAfterMatch(player.careerXp,player.careerRank,player.xp,xp),
          },
        });
        if(!updated.count)return undefined;
        for(const achievement of missing)
          await tx.playerAchievement.create({data:{playerId,achievementId:achievement.id}});
        return missing.map(achievementReward);
      });
      if(result)return result;
    }catch(error){
      // A concurrent request may have inserted the same unique achievement row.
      // Re-read and retry; the final failure is surfaced to the caller.
      if(attempt===3)throw error;
    }
  }
  return [];
}
