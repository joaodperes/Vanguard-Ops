"use client";
import {useEffect,useRef,useState} from 'react';
import {contentLabel} from '@/lib/display-labels';
import {useGame} from '@/lib/game-store';
import {OPERATIONS,OPERATION_ACT_REWARDS,operationUnlocked,operationFirstClearReward,operationTimePerformance,formatOperationTime,operationActSummary,operationActVeteranProgress,operationObjectiveTypeLabel,type OperationProgress,type OperationMission} from '@/lib/operations';
import {syncOperationProgress} from '@/lib/operations-client';
import {getMap,recommendedTeamSize,type BotDifficulty,type CreateRoomConfig} from '@/lib/game-protocol';
import {waitForAttachmentSaves} from '@/lib/attachment-save-queue';
import {Button} from '@/components/ui/button';
import {toast} from 'sonner';

export function Operations(){
 const {playerKey,profile,setScreen,setRoomConnect,setPlayConfig}=useGame();
 const [progress,setProgress]=useState<OperationProgress>({}),[selected,setSelected]=useState(OPERATIONS[0].id),[launching,setLaunching]=useState(false),[difficulty,setDifficulty]=useState<BotDifficulty>('normal');
 const launchLock=useRef(false);
 const [loaded,setLoaded]=useState(false),[loadError,setLoadError]=useState(false);
 const [reload,setReload]=useState(0);
 useEffect(()=>{let cancelled=false;setLoaded(false);setLoadError(false);setProgress({});
  syncOperationProgress(playerKey).then(result=>{if(cancelled)return;const saved=result.progress;setProgress(saved);setSelected((OPERATIONS.find(m=>operationUnlocked(m.id,saved)&&!saved[m.id]?.completions)??OPERATIONS[0]).id);setLoaded(true);for(const reward of result.firstClearRewards){const awarded=OPERATIONS.find(m=>m.id===reward.missionId);toast.success(`First clear reward${awarded?`: ${awarded.title}`:''}`,{description:`+${reward.xp} XP · +${reward.credits} CR`});}for(const reward of result.actRewards){const rewardKind=reward.kind==="wonder"?"weapon":reward.kind;toast.success(`Act ${reward.act} reward unlocked`,{description:contentLabel(rewardKind as "perk"|"weapon",reward.itemId)});}for(const reward of result.achievementRewards){toast.success(`Achievement unlocked: ${reward.title}`,{description:`+${reward.rewardXp} XP · +${reward.rewardCredits} CR`});}void useGame.getState().refreshProfile();}).catch(error=>{if(!cancelled){setLoadError(true);toast.error(error.message);}});
  return ()=>{cancelled=true;};
 },[playerKey,reload]);
 const mission=OPERATIONS.find(m=>m.id===selected)!,unlocked=operationUnlocked(mission.id,progress);
 const completed=OPERATIONS.filter(m=>progress[m.id]?.completions).length;
 const record=progress[mission.id],firstClear=operationFirstClearReward(mission);
 async function deploy(m:OperationMission,coOp=false){
  if(!loaded||launchLock.current||!operationUnlocked(m.id,progress))return;
  launchLock.current=true;setLaunching(true);
  try{
   await waitForAttachmentSaves();
   const response=await fetch(`/api/profile?playerKey=${encodeURIComponent(playerKey)}`,{cache:'no-store'});
   if(!response.ok)throw new Error('Unable to load your saved loadout.');
   const fresh=await response.json();if(!fresh?.loadout)throw new Error('A saved loadout is required.');
   useGame.getState().setProfile(fresh);
   if(coOp){
    const config:CreateRoomConfig={mode:'survival',operationId:m.id,mapId:m.mapId,teamSize:recommendedTeamSize(m.mapId,'survival'),fillWithBots:false,password:null,roomName:`Operations · ${m.title}`,botDifficulty:difficulty,survivalPlayers:2,survivalTier:'default'};
    setRoomConnect({kind:'create',config,roomName:config.roomName});
   }else setRoomConnect(null);
   setPlayConfig({mode:'survival',operationId:m.id,mapId:m.mapId,online:coOp,botCount:0,scoreLimit:0,timeLimit:0,botDifficulty:difficulty,survivalTier:'default'});
   setScreen('playing');
  }catch(error){toast.error(error instanceof Error?error.message:'Unable to deploy.');}
  finally{launchLock.current=false;setLaunching(false);}
 }
 return <main className="mx-auto max-w-6xl px-4 py-8 text-white">
  <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
   <div><p className="text-amber-400 text-xs tracking-[.3em] uppercase">Vanguard campaign</p><h1 className="text-4xl font-black mt-2">Operations</h1></div>
   <div className="text-sm text-amber-200">{completed}/{OPERATIONS.length} complete · {Object.values(progress).reduce((n,r)=>n+r.stars,0)}/{OPERATIONS.length*3} ★</div>
  </div>
  {!loaded&&<p role="status" className="text-amber-200 mb-4">{loadError?<>Unable to load campaign progress. <button onClick={()=>setReload(n=>n+1)} className="underline">Retry</button></>:"Loading player campaign progress…"}</p>}
  <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
   <section aria-label="Campaign missions" className="space-y-5">
    {[1,2,3].map(act=><div key={act}><div className="flex items-center justify-between gap-3 mb-2"><h2 className="text-sm font-bold text-white/70">ACT {act} · {['Trace the Signal','Break the Network','Shut It Down'][act-1]}</h2><span className="text-[10px] tabular-nums text-white/45">{operationActSummary(act,progress).completed}/{operationActSummary(act,progress).total} cleared · {operationActSummary(act,progress).stars}/{operationActSummary(act,progress).maxStars} ★</span></div><p className="text-[10px] text-amber-200/75 mb-2">Act reward: {OPERATION_ACT_REWARDS.find(reward=>reward.act===act)?.name} · {act===1?((profile?.unlocks?.perks?.includes("wonder_weapon")||(profile?.level??1)>=40)?"Unlocked":"Complete the act to earn it"):act===2?(profile?.unlocks?.weapons?.includes("pistol_arc")?"Unlocked":"Complete the act to earn it"):(profile?.prestige?.wonderWeapons?.includes("wonder_juggernaut")?"Unlocked":"Complete the act to earn it")} · Veteran clears {operationActVeteranProgress(act,progress)}/4</p><div className="h-1 rounded-full bg-white/10 mb-2 overflow-hidden"><div className="h-full bg-amber-400/80 transition-[width]" style={{width:`${operationActSummary(act,progress).maxStars?operationActSummary(act,progress).stars/operationActSummary(act,progress).maxStars*100:0}%`}} /></div>
     <div className="grid sm:grid-cols-2 gap-2">{OPERATIONS.filter(m=>m.act===act).map(m=>{
      const available=operationUnlocked(m.id,progress),record=progress[m.id];
      return <button key={m.id} aria-pressed={selected===m.id} onClick={()=>setSelected(m.id)} className={`text-left rounded-lg border p-3 transition-colors ${selected===m.id?'border-amber-400 bg-amber-500/15':'border-white/10 bg-white/5 hover:bg-white/10'}`}>
       <span className="text-xs text-white/50">{String(OPERATIONS.indexOf(m)+1).padStart(2,'0')} · {getMap(m.mapId).name}</span><span className="block font-bold mt-1">{!available?'🔒 ':''}{m.title}</span>
       <span className="text-amber-300 text-xs">{record?`${'★'.repeat(record.stars)}${'☆'.repeat(3-record.stars)} · ${record.completions} clear${record.completions===1?'':'s'}`:available?'Ready to deploy':'Complete the preceding mission'}</span>
       {record&&<span className="block text-[10px] text-white/45 mt-1">Best {formatOperationTime(record.bestSeconds)} · Target {formatOperationTime(m.parSeconds)}</span>}
      </button>;
     })}</div></div>)}
   </section>
   <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-900 to-black p-6 self-start lg:sticky lg:top-20" aria-label="Mission briefing">
    <p className="text-xs text-amber-300 uppercase tracking-widest">Act {mission.act} · {contentLabel("map", mission.mapId)}</p><h2 className="text-3xl font-black mt-2">{mission.title}</h2><p className="text-white/70 mt-4 leading-relaxed">{mission.briefing}</p>
    <div className="text-sm text-white/65 my-5 space-y-4">
     <div>
      <p className="text-white/85 font-semibold mb-2">◆ Main objectives</p>
      <ol className="space-y-1.5 list-decimal list-inside">
       {mission.objectives.map((objective,index)=><li key={index} className="leading-relaxed"><span className="inline-flex align-middle mr-2 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-amber-200">{operationObjectiveTypeLabel(objective.kind)}</span>{objective.label}</li>)}
      </ol>
     </div>
     <div>
      <p className="text-white/85 font-semibold mb-1">◇ Optional intel</p>
      <p className="leading-relaxed">{mission.optionalObjective.label}.</p>
     </div>
     {mission.optionalChallenge&&<div>
      <p className="text-white/85 font-semibold mb-1">◇ Optional objectives</p>
      <p className="leading-relaxed">{mission.optionalChallenge.label}: eliminate {mission.optionalChallenge.kills} enemies within {mission.optionalChallenge.seconds}s. Failure increases later enemy numbers.</p>
     </div>}
     {record&&(()=>{
      const pace=operationTimePerformance(mission,record.bestSeconds);
      return <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
       <p className="text-xs uppercase tracking-widest text-white/55 font-bold mb-1">Personal best</p>
       <p className="text-sm text-white/85">{formatOperationTime(record.bestSeconds)} <span className="text-white/40">/ target {formatOperationTime(mission.parSeconds)}</span></p>
       <p className={`text-xs mt-1 ${pace.withinPar?'text-emerald-300':'text-amber-200'}`}>{pace.withinPar?`${pace.deltaSeconds}s ahead of target`:`${pace.deltaSeconds}s over target`}</p>
      </div>;
     })()}
     <div className="border-t border-white/10 pt-3 space-y-1.5">
      <p>★ Complete the mission.</p>
      <p>★ Recover the optional intel.</p>
      <p>★ Complete all optional objectives (optional intel excluded).</p>
     </div>
    </div>
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 mb-5">
     <p className="text-xs uppercase tracking-widest text-white/65 font-bold mb-1">Two-player co-op</p>
     <p className="text-xs leading-relaxed text-white/55">Enemy squads scale up for two operatives. Either player can work objectives and recover intel; every living operative must reach extraction. Stay close to escort vehicles to keep them moving, and protect their integrity from enemy fire. If the package carrier is downed, the other player can recover the dropped package.</p>
    </div>
    <div className="mb-5">
     <p className="text-xs uppercase tracking-widest text-white/50 font-bold mb-2">Bot difficulty</p>
     <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{(['easy','normal','hard','veteran','mixed'] as BotDifficulty[]).map(level=><button key={level} type="button" aria-pressed={difficulty===level} onClick={()=>setDifficulty(level)} className={`rounded-lg border px-3 py-2 text-sm font-semibold capitalize ${difficulty===level?'border-amber-400 bg-amber-500/15 text-amber-200':'border-white/10 bg-black/30 text-white/65 hover:border-white/30'}`}>{level}</button>)}</div>
     <p className="text-xs leading-relaxed text-white/55 mt-2">{({
      easy:"Slower reactions and less accurate fire. A more forgiving deployment.",
      normal:"Balanced enemy reactions, accuracy and movement.",
      hard:"Faster target acquisition, stronger aim and more tactical movement.",
      veteran:"Fastest reactions and most accurate, aggressive enemies. Veteran clears count toward act achievements.",
      mixed:"Each enemy rolls a difficulty independently. Mixed deployments do not count toward Veteran act achievements."
     } as Record<BotDifficulty,string>)[difficulty]}</p>
    </div>
    {!record?.completions&&!record?.firstClearRewarded&&<div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 mb-4">
     <p className="text-xs uppercase tracking-widest text-amber-300 font-bold mb-2">First clear rewards</p>
     <p className="text-sm text-white/85">+{firstClear.xp} XP</p>
     <p className="text-sm text-white/85">+{firstClear.credits} credits</p>
     <p className="text-xs text-white/45 mt-2">Awarded once on your first successful clear</p>
    </div>}
    {!unlocked&&<p className="text-amber-200 mb-3">Complete the preceding mission to unlock this deployment.</p>}
    <div className="flex flex-wrap gap-2"><Button disabled={!loaded||!unlocked||launching||!profile} onClick={()=>deploy(mission)} className="bg-amber-500 hover:bg-amber-400 text-black font-bold">{launching?'Deploying…':'Deploy solo'}</Button><Button variant="outline" disabled={!loaded||!unlocked||launching||!profile} onClick={()=>deploy(mission,true)}>Host co-op</Button></div>
   </section>
  </div>
 </main>;
}
