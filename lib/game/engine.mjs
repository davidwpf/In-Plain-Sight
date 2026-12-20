import {INDEPENDENT_MURDERS_VERSION,VICTIM_SPOTTED_SCORING_VERSION,SPOTTED_TASK_POINTS,SPOTTED_SOLO_TASK_POINTS,SPOTTED_COORDINATION_BONUS,COORDINATION_BONUS,independentTaskScore,resolveIndependentMurders,validateKillerGuesses,killerIdentification} from './independent-murders.mjs';
import {TASK_SCORING_VERSION,groupTaskScore,duelTaskOutcome,duelTaskPoints,innocentVotePenalty} from './task-scoring.mjs';
import {displayNameKey} from './identity.mjs';
import courtPrompts from '../../content/court-prompts.json' with {type:'json'};
import library from '../../content/tasks.json' with {type:'json'};
import {gameStandings,gameFinishSummary} from './standings.mjs';
import {disputeOpen,openDispute,voteOnDispute,tickDispute,publicDispute} from './disputes.mjs';
import {MOST_LIKELY_QUESTIONS,privateMostLikely,answerMostLikely,mostLikelyResult} from './most-likely.mjs';
import {accusationTargets,accusationLimit,multipleAccusationScore} from './accusations.mjs';
import {TARGETED_AWARENESS_RULES_VERSION,validateAttackerChoices,targetedAwareness} from './attacker-awareness.mjs';
export {TARGETED_AWARENESS_RULES_VERSION} from './attacker-awareness.mjs';
export const MIN_PLAYERS=2;
export const MAX_PLAYERS=30;
export const DEFAULT_ROUND_MINUTES=30;
export const ROUND_MS=DEFAULT_ROUND_MINUTES*60000;
export const VOTE_MS=5*60*1000;
export const DUEL_SCORING_RULES_VERSION=13;
export const MISTAKEN_TARGET_VERSION=18;
export const ROUND_RULES_VERSION=MISTAKEN_TARGET_VERSION;
export const KILLER_REVEAL_RULES_VERSION=10;
export const KILLER_REVEAL_COST=2;
const PARTICIPATION_RULES_VERSION=2;
export const AWARENESS_RULES_VERSION=4;
export const TWO_PLAYER_RULES_VERSION=5;
export const MAX_MISSION_CHANGES=2;
export const TASK_CHANGE_MS=90_000;
const NO_KILLER_SKIP_RULES_VERSION=6;
export function correctAccusationPoints(rulesVersion=ROUND_RULES_VERSION){return rulesVersion>=8?3:4;}
export function suspectedMurderPoints(rulesVersion=ROUND_RULES_VERSION){return rulesVersion>=12?3:rulesVersion>=10?4:2;}
export const CONTENT=library;
function need(condition,message){if(!condition)throw new Error(message);}
// Two-player rounds draw zero or one; null means the count is not fixed.
export function maximumKillerCount(count){return count<2?0:count<6?1:count<9?2:3;}
export function traitorCountFor(count){return count===2?null:maximumKillerCount(count);}
export function suggestedKillerCount(count,preferred){return count===2?null:Math.min(maximumKillerCount(count),Number.isInteger(preferred)&&preferred>=1?preferred:maximumKillerCount(count));}
export function isTwoPlayerRound(g){return g.roundRulesVersion>=TWO_PLAYER_RULES_VERSION&&g.active.length===2;}
export function randomInt(n){need(Number.isInteger(n)&&n>0,'Invalid random range.');const a=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a);}while(a[0]>=limit);return a[0]%n;}
export function shuffled(items,rng=randomInt){const a=[...items];for(let i=a.length-1;i>0;i--){const j=rng(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
export function validateRoundMinutes(minutes=DEFAULT_ROUND_MINUTES){
  need(Number.isSafeInteger(minutes)&&minutes>=15&&minutes%15===0&&Number.isSafeInteger(Date.now()+minutes*60000),'Choose a round length in 15-minute steps: 15, 30, 45…');return minutes;
}
export function traitorWeights(g,active){
  const records=new Map(active.map(id=>[id,{expected:0,traitor:0}]));
  for(const round of g.history||[]){
    const players=round.players||[];if(!players.length)continue;
    const chance=players.filter(p=>p.role==='traitor').length/players.length;
    for(const p of players){const record=records.get(p.id);if(record){record.expected+=chance;if(p.role==='traitor')record.traitor++;}}
  }
  // New players start neutral. Sitting out adds no opportunities. Bound the weights so everyone stays eligible.
  return Object.fromEntries([...records].map(([id,r])=>[id,Math.round(100*2**Math.max(-2,Math.min(2,2*(r.expected-r.traitor))))]));
}
export function drawTraitors(active,weights,count,rng=randomInt){
  if(active.every(id=>weights[id]===weights[active[0]]))return shuffled(active,rng).slice(0,count);
  const pool=[...active],chosen=[];
  while(chosen.length<count){
    const total=pool.reduce((sum,id)=>sum+weights[id],0);let ticket=rng(total),index=0;
    while(ticket>=weights[pool[index]]){ticket-=weights[pool[index]];index++;}
    chosen.push(pool.splice(index,1)[0]);
  }return chosen;
}
export function validateContent(content=library){
  need(Array.isArray(content.recognition)&&content.recognition.length>0,'Add at least one recognition signal.');
  need(Array.isArray(content.murders)&&content.murders.length>0,'Add at least one murder task.');
  for(const [key,fields] of [['recognition',['id','prompt']],['murders',['id','title','kind','difficulty','instruction']]]){
    const ids=new Set();for(const entry of content[key]){for(const f of fields)need(typeof entry[f]==='string'&&entry[f].trim().length>0,`${key}: every entry needs ${f}.`);if(key==='recognition'&&Object.hasOwn(entry,'reply'))need(typeof entry.reply==='string'&&entry.reply.trim().length>0,'recognition: reply must be non-empty when provided.');need(!ids.has(entry.id),`${key}: duplicate id ${entry.id}.`);ids.add(entry.id);}
  }return true;
}
validateContent();
function gameType(value='open'){
  need(value==='open'||value==='close','Choose Open Season or Close Quarters.');
  return value;
}
function taskPool(g,items){
  return items.filter(item=>(g.gameType!=='close'||item.seated===true)&&g.active.length>=(item.minPlayers??2));
}
// Keep the shared signal distinct from the murder task, including replacements.
const signalConflicts = new Map([
  ['pretend-sneeze','bless-you'],
  ['thumbs-up','give-thumbs-up'],
]);
function missionPool(g,items){
  const conflict=signalConflicts.get(g.signal?.id);
  return taskPool(g,items).filter(item=>item.id!==conflict);
}
// Protect the last unused task when another signal is still available.
function drawSignal(g,rng){
  const remaining=taskPool(g,library.murders).filter(t=>!g.usedTaskIds?.murders?.includes(t.id));
  const avoid=remaining.length===1
    ?library.recognition.filter(signal=>signalConflicts.get(signal.id)===remaining[0].id).map(signal=>signal.id)
    :[];
  const another=taskPool(g,library.recognition).some(s=>!avoid.includes(s.id)&&!g.usedTaskIds?.recognition?.includes(s.id));
  return drawTask(g,'recognition',library.recognition,g.signal,rng,another?avoid:[]);
}
function drawTask(g,key,items,previous,rng,excluded=[]){
  g.usedTaskIds??={};
  let used=g.usedTaskIds[key]??(previous?[previous.id]:[]);
  const previousId=previous?.id??used.at(-1);
  const pool=key==='mostLikely'?items:key==='murders'?missionPool(g,items):taskPool(g,items);
  const eligible=pool.filter(item=>!excluded.includes(item.id));need(eligible.length>0,'No other task is available.');
  let available=eligible.filter(item=>!used.includes(item.id));
  if(!available.length){
    // Refill only this pool so playing seated preserves history for tasks outside this pool.
    const ids=new Set(pool.map(item=>item.id));
    used=used.filter(id=>!ids.has(id));available=eligible.length>1?eligible.filter(item=>item.id!==previousId):eligible;}
  const chosen=available[rng(available.length)];
  g.usedTaskIds[key]=[...used,chosen.id];return {...chosen};
}
export function missionChangesRemaining(g){
  if(g.traitorCount<1||!g.mission)return 0;
  if(g.traitorCount>1&&['rejected','expired'].includes(g.missionChangeRequest?.status))return 0;
  const offered=[...(g.roundMissionIds??[]),g.mission.id];
  return Math.min(Math.max(0,MAX_MISSION_CHANGES-(g.missionChanges??0)),missionPool(g,library.murders).filter(item=>!offered.includes(item.id)).length);
}
function replaceMission(g,rng){
  need(missionChangesRemaining(g)>0,'No change left.');
  const offered=[...new Set([...(g.roundMissionIds??[]),g.mission.id])];
  g.mission=drawTask(g,'murders',library.murders,g.mission,rng,offered);
  g.missionChanges=(g.missionChanges??0)+1;g.roundMissionIds=[...offered,g.mission.id];
}
function taskChangeWindow(g){
  need(g.phase==='playing','Tasks can only be changed before Court opens.');
  need(g.pausedAt===null,'Resume the game before changing a task.');
}
function taskChangeSnapshot(g,action){
  need(action.round===g.round&&action.missionId===g.mission?.id,'This task has already changed. Refresh the page.');
}
function publicMissionChange(g,id){
  const request=g.missionChangeRequest;
  if(g.phase!=='playing'||!request||request.round!==g.round||!request.voters.includes(id))return null;
  return {id:request.id,status:request.status,...(request.status==='open'?{deadline:request.deadline}:{}),total:request.voters.length,acceptedCount:Object.values(request.votes).filter(v=>v===true).length,
    requestedByMe:request.requestedBy===id,myDecision:Object.hasOwn(request.votes,id)?request.votes[id]:null,
    canRespond:request.status==='open'&&!Object.hasOwn(request.votes,id)};
}
function privateKillerReveal(g,id){
  const used=g.killerReveals?.[id]===true;
  return {cost:KILLER_REVEAL_COST,used,others:used?g.active.filter(other=>other!==id&&g.roles[other]==='traitor').map(other=>({id:other,name:g.players.find(p=>p.id===other).name})):[]};
}
export function makeGame(code,name,admin,now=Date.now(),roundMinutes=DEFAULT_ROUND_MINUTES,setting="open"){
  roundMinutes=validateRoundMinutes(roundMinutes);
  return {schemaVersion:2,roundRulesVersion:ROUND_RULES_VERSION,code,name,gameType:gameType(setting),roundMinutes,adminId:admin.id,adminRevision:0,createdAt:now,phase:'lobby',round:0,finalRound:null,deadline:null,voteDeadline:null,pausedAt:null,
    players:[{...admin,score:0,nextActive:true}],active:[],roles:{},ballots:{},history:[],results:null,traitorCount:0,signal:null,mission:null,missionChanges:0,roundMissionIds:[],missionChangeRequest:null,missionChangeRevision:0,killerReveals:{},mostLikely:null,loginAttempts:{}};
}
export function startRound(g,now=Date.now(),rng=randomInt,killerChoice,setting=g.gameType,duration=g.roundMinutes){
  const active=g.players.filter(p=>p.nextActive).map(p=>p.id);need(active.length>=MIN_PLAYERS,'At least two players need to be ready.');
  if(killerChoice!==undefined)need(active.length>=3&&Number.isInteger(killerChoice)&&killerChoice>=1&&killerChoice<=maximumKillerCount(active.length),'Choose a Killer count that fits the players who are ready.');
  const roundMinutes=validateRoundMinutes(duration);
  g.gameType=gameType(setting);g.roundMinutes=roundMinutes;
  if(killerChoice!==undefined&&active.length>=6)g.preferredKillerCount=killerChoice;
  g.attendance=null;g.active=active;g.round++;g.phase='playing';g.deadline=now+roundMinutes*60000;g.voteDeadline=null;g.pausedAt=null;g.traitorCount=active.length===2?(rng(4)===0?0:1):suggestedKillerCount(active.length,killerChoice??g.preferredKillerCount);
  g.roles={};g.ballots={};g.results=null;g.dispute=null;g.killerReveals={};g.roundRulesVersion=ROUND_RULES_VERSION;
  const traitors=g.traitorCount?drawTraitors(active,traitorWeights(g,active),g.traitorCount,rng):[];for(const id of active)g.roles[id]=traitors.includes(id)?'traitor':'faithful';
  g.signal=g.traitorCount>1?drawSignal(g,rng):null;
  g.mission=g.traitorCount?drawTask(g,'murders',library.murders,g.mission,rng):null;
  g.mostLikely=active.length>=3?{round:g.round,question:drawTask(g,'mostLikely',MOST_LIKELY_QUESTIONS,g.mostLikely?.question,rng),answers:{}}:null;
  g.missionChanges=0;g.roundMissionIds=g.mission?[g.mission.id]:[];g.missionChangeRequest=null;g.missionChangeRevision=0;return g;
}
function startChosenRound(g,action,now,rng){
  // An old tab must not bypass the start-choice dialog with a legacy command.
  need(Object.hasOwn(action,'asFinal')&&typeof action.asFinal==='boolean','Choose Start or Start as final round. Refresh the page if these buttons are missing.');
  need(action.round===g.round&&action.expectedFinalRound===(g.finalRound??null),'The round or final-round choice has changed. Refresh the page.');
  if(action.readyIds!==undefined){
    const ready=g.players.filter(p=>p.nextActive).map(p=>p.id).sort();
    need(Array.isArray(action.readyIds)&&JSON.stringify([...action.readyIds].sort())===JSON.stringify(ready),'The players who are ready have changed. Check the round options and try again.');
  }
  startRound(g,now,rng,action.killerCount,action.gameType,action.roundMinutes);
  g.finalRound=action.asFinal?g.round:null;
}
// Draw once when Court opens. Only the public group size affects the deck.
// Keep discussion separate from the private tasks, roles and Most Likely To.
function drawCourtPrompt(g){
  const mode=g.active.length===2?'duel':'group';
  const prompts=courtPrompts[mode];
  g.courtHistory??={};
  let used=g.courtHistory[mode]??[];
  let available=prompts.filter(prompt=>!used.includes(prompt));
  if(!available.length){
    available=prompts.filter(prompt=>prompt!==used.at(-1));
    used=[];
  }
  // Use the random public game code, never the secret role draw or task.
  // Calling Court early and reaching the timer produce the same prompt.
  let seed=g.round;
  for(const c of g.code)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  const prompt=available[seed%available.length];
  g.courtHistory[mode]=[...used,prompt];
  return prompt;
}
export function openVoting(g){
  need(g.phase==='playing','Court is not ready.');
  g.courtPrompt=drawCourtPrompt(g);
  g.phase='voting';g.deadline=null;g.voteDeadline=null;g.missionChangeRequest=null;
  return g;
}
function joinedNames(names){return names.length<2?names[0]||'':`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`;}
export function resolveMurder(g){
  if(g.roundRulesVersion>=INDEPENDENT_MURDERS_VERSION)return resolveIndependentMurders(g);
  const traitors=g.active.filter(id=>g.roles[id]==='traitor'),reports={};
  const modern=g.roundRulesVersion>=PARTICIPATION_RULES_VERSION;
  for(const id of traitors){const target=g.ballots[id]?.targetId;if(target&&g.active.includes(target)){(reports[target]??=[]).push(id);}}
  const majority=Math.floor(traitors.length/2)+1;
  const performers=ids=>ids.filter(id=>g.ballots[id].performed===true);
  const murderedId=Object.keys(reports).find(id=>reports[id].length>=majority&&g.roles[id]==='faithful'&&(!modern||performers(reports[id]).length>0))||null;
  const matching=murderedId?reports[murderedId]:[];
  return {murderedId,murdererIds:modern?performers(matching):matching,
    ...(modern?{accompliceIds:matching.filter(id=>g.ballots[id].performed===false)}:{}),
    attempts:Object.entries(reports).filter(([id])=>id!==murderedId).map(([targetId,reporterIds])=>({targetId,reporterIds,...(modern?{performerIds:performers(reporterIds)}:{})})),majority};
}
export function finishRound(g,now=Date.now()){
  need(g.phase==='voting','Voting is not open.');
  const counts=Object.fromEntries(g.active.map(id=>[id,0]));
  for(const [id,ballot] of Object.entries(g.ballots))if(g.roles[id]==='faithful'&&ballot.kind==='accusation')for(const target of accusationTargets(ballot))if(g.active.includes(target))counts[target]++;
  const max=Math.max(0,...Object.values(counts));const caughtIds=g.active.filter(id=>max>0&&counts[id]===max);
  const murder=resolveMurder(g);
  const independent=g.roundRulesVersion>=INDEPENDENT_MURDERS_VERSION;
  const traitorsCaught=caughtIds.filter(id=>g.roles[id]==='traitor');
  const revised=g.roundRulesVersion>=12;
  const modern=g.roundRulesVersion>=PARTICIPATION_RULES_VERSION;
  const penaltyRules=g.roundRulesVersion>=3;
  const suspicionRules=g.roundRulesVersion>=7;
  const awarenessRules=g.roundRulesVersion>=AWARENESS_RULES_VERSION;
  // A completed task counts even when the reports do not confirm a murder.
  const completedTargets=new Set(g.active.filter(id=>g.roles[id]==='traitor'&&g.ballots[id]?.performed===true).map(id=>g.ballots[id].targetId).filter(id=>g.active.includes(id)));
  const mistakenAttacks=penaltyRules?murder.attempts.filter(a=>g.roles[a.targetId]==='traitor'&&a.performerIds.length>0):[];
  const mistakenAttackers=new Set(mistakenAttacks.flatMap(a=>a.performerIds));
  const mistakenTargets=new Set(mistakenAttacks.map(a=>a.targetId));
  const penaliseTarget=!revised||g.roundRulesVersion>=MISTAKEN_TARGET_VERSION;
  const twoPlayer=isTwoPlayerRound(g);
  const newDuelScoring=twoPlayer&&g.roundRulesVersion>=DUEL_SCORING_RULES_VERSION;
  const innocentVoteSubmitted=twoPlayer?g.active.some(id=>g.roles[id]==='faithful'&&g.ballots[id]?.kind==='accusation'):Object.values(counts).some(n=>n>0);
  const escapeBonus=traitorsCaught.length===0&&innocentVoteSubmitted?2:0;
  const results=g.active.map(id=>{
    const p=g.players.find(p=>p.id===id),role=g.roles[id],caught=caughtIds.includes(id),ballot=g.ballots[id];
    const suspected=suspicionRules&&role==='traitor'&&!caught&&counts[id]>0;
    const targets=role==='faithful'?accusationTargets(ballot):[],correctIds=targets.filter(target=>g.roles[target]==='traitor');
    const performedGroup=murder.murderGroups?.find(group=>group.performerIds.includes(id));
    const victimGroup=murder.murderGroups?.find(group=>group.targetId===id);
    // The victim's correct attacker answer takes priority over Court's tally.
    const spottedScoring=g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION
      && !twoPlayer && performedGroup?.spottedIds.includes(id);
    const coordination=performedGroup&&performedGroup.performerIds.length>1
      ?{partnerIds:performedGroup.performerIds.filter(other=>other!==id),points:spottedScoring?SPOTTED_COORDINATION_BONUS:COORDINATION_BONUS}:undefined;
    const killed=independent?!!performedGroup:murder.murdererIds.includes(id),correct=role==='faithful'&&correctIds.length>0;
    const accusations=role==='faithful'&&ballot&&accusationLimit(g)>1?multipleAccusationScore(correctIds.length,targets.length-correctIds.length,g.roundRulesVersion):null;
    const attempt=murder.attempts.find(a=>a.targetId===id),attemptedBy=independent?(victimGroup?.spottedIds??attempt?.performerIds??[]):attempt?(modern?attempt.performerIds:attempt.reporterIds):[];
    const accomplice=modern&&murder.accompliceIds.includes(id);let delta,reason;
    if(modern&&role==='traitor'){
      if(!ballot){delta=-2;reason='Did not submit a murder report (−2)';}
      else if(suspicionRules&&(killed||accomplice)){
        let outcome;
        if (g.roundRulesVersion >= TASK_SCORING_VERSION) {
          if (twoPlayer) {
            const vote = g.ballots[independent?ballot.targetId:murder.murderedId];
            const spotted = vote?.suspectedAttackerIds?.includes(id);
            const result = duelTaskOutcome(innocentVoteSubmitted, caught, spotted);
            delta = duelTaskPoints[result];
            outcome = {
              escaped: 'the Innocent chose No killer',
              caughtUnspotted: g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'identified by the Innocent, attempt unnoticed':'caught, but the attempt went unnoticed',
              spotted: g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'attempt spotted by the Innocent':'caught and the attempt was spotted',
              missedVote: 'the Innocent missed the vote',
            }[result];
          } else if(spottedScoring) {
            delta=g.traitorCount===1?SPOTTED_SOLO_TASK_POINTS:SPOTTED_TASK_POINTS;
            outcome='the victim spotted the attempt';
          } else if(independent&&g.traitorCount>1) {
            delta = independentTaskScore(caught,suspected,innocentVoteSubmitted);
            outcome = caught?(g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'identified by Court':'caught'):suspected?'suspected':innocentVoteSubmitted?'no votes against you':'no Innocents voted';
          } else {
            delta = groupTaskScore({
              performed: killed, caught, suspected, voted: innocentVoteSubmitted,
              teammateCaught: traitorsCaught.length > 0,
              solo: g.traitorCount === 1,
              rulesVersion: g.roundRulesVersion,
            });
          }
        } else if(revised){
          if(newDuelScoring)delta=caught?-1:3;
          else if(twoPlayer)delta=3+(innocentVoteSubmitted&&!caught?1:0);
          else if(caught)delta=killed?1:-1;
          else if(suspected)delta=killed?3:1;
          else if(!innocentVoteSubmitted)delta=killed?4:1;
          else if(traitorsCaught.length)delta=killed?4:2;
          else delta=killed?6:3;
        } else {
          delta=caught?(killed?1:-1):suspected?(killed?suspectedMurderPoints(g.roundRulesVersion):0):(killed?4:0)+escapeBonus;
        }
        outcome ??= caught?(g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'identified by Court':'caught'):suspected?'suspected, but not caught':!innocentVoteSubmitted?'no Innocents voted':traitorsCaught.length?'no votes against you; another Killer caught':'no votes against you; no Killer caught';
        const action = g.roundRulesVersion >= TASK_SCORING_VERSION
          ? (killed ? 'Completed the task' : 'Accomplice')
          : (killed ? 'Carried out the murder' : 'Helped with the murder');
        reason=`${action} · ${outcome} (${delta>0?'+':''}${delta})`;
      }else if(killed){
        delta=caught?1:4+escapeBonus;
        reason=caught?'Carried out the murder · caught (+1)':`Carried out the murder (+4)${escapeBonus?' · No traitor caught (+2)':traitorsCaught.length?' · Another traitor caught; no bonus':' · No faithful votes; no bonus'}`;
      }else if(accomplice){
        delta=escapeBonus;reason=escapeBonus?'Accomplice · no traitor caught (+2)':caught?'Accomplice · caught (0)':traitorsCaught.length?'Accomplice · another traitor caught (0)':'Accomplice · no faithful votes (0)';
      }else{delta=caught?-2:0;reason=`No confirmed murder · ${caught?(g.roundRulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'identified by Court (−2)':'caught (−2)'):'escaped (0)'}`;}
    }else if(modern){
      const noKiller=twoPlayer&&ballot?.kind==='accusation'&&ballot.targetId===null;
      const accusationPoints=newDuelScoring?2:correctAccusationPoints(g.roundRulesVersion);
      const noKillerPoints=revised&&!newDuelScoring?3:2;
      const votePenalty=innocentVotePenalty(g.roundRulesVersion,twoPlayer,caught,counts[id]);
      delta=(accusations?accusations.correctPoints+accusations.wrongPoints:correct?accusationPoints:noKiller&&g.traitorCount===0?noKillerPoints:ballot?-1:-2)+votePenalty;
      reason=accusations?`Identified ${accusations.correct} Killer${accusations.correct===1?'':'s'} (+${accusations.correctPoints}); accused ${accusations.wrong} Innocent${accusations.wrong===1?'':'s'} (${accusations.wrongPoints})`:correct?`Correctly identified a Killer (+${accusationPoints})`:noKiller?(g.traitorCount===0?`Correctly chose No killer this round (+${noKillerPoints})`:'Chose No killer, but a killer was present (−1)'):ballot?'Accused a faithful (−1)':'Did not vote (−2)';
      if(votePenalty)reason+=' · Most accusations (−1)';
    }else if(role==='traitor'){
      delta=killed?(caught?1:traitorsCaught.length?2:4):(caught?-3:0);
      reason=killed?(caught?'Successful murder · caught':traitorsCaught.length?'Successful murder · another traitor caught':'Successful murder · escaped'):(caught?'No successful murder · caught':ballot?.targetId?'Attempted murder · escaped':'No murder · escaped');
    }else{
      const murderPenalty=murder.murderedId===id&&!correct;
      delta=(correct?4:-1)-(caught?1:0)-(murderPenalty?1:0);
      reason=correct?'Correctly identified a traitor (+4)':ballot?'Incorrect accusation (−1)':'Did not vote (−1)';
      if(caught)reason+=' · Most accusations (−1)';
      if(murderPenalty)reason+=' · Murdered (−1)';
    }
    const penalties=penaltyRules?{mistakenAttack:mistakenAttackers.has(id)?-2:0,traitorTarget:penaliseTarget&&mistakenTargets.has(id)?-1:0}:null;
    if(penalties?.mistakenAttack){delta+=penalties.mistakenAttack;reason+=' · Attempted to murder another Killer (−2)';}
    if(penalties?.traitorTarget){delta+=penalties.traitorTarget;reason+=' · Targeted by another Killer (−1)';}
    let awareness;
    if(awarenessRules&&role==='faithful'){
      const skipped=!!ballot&&twoPlayer&&ballot.targetId===null&&(g.roundRulesVersion>=NO_KILLER_SKIP_RULES_VERSION||typeof ballot.suspectedAttempt!=='boolean');
      const answer=!skipped&&typeof ballot?.suspectedAttempt==='boolean'?ballot.suspectedAttempt:null,taskCompleted=completedTargets.has(id);
      const points=answer===null?0:answer?(taskCompleted?1:-1):(taskCompleted?-1:0);
      awareness=g.roundRulesVersion>=TARGETED_AWARENESS_RULES_VERSION?targetedAwareness(ballot,g.active.filter(attacker=>g.roles[attacker]==='traitor'&&g.ballots[attacker]?.performed===true&&g.ballots[attacker].targetId===id),skipped,g.roundRulesVersion):{answer,taskCompleted,points,...(skipped?{skipped:true}:{})};
      delta+=awareness.points;
      if(revised&&awareness.answer!==null)reason+=` · Murder attempt answer (${awareness.points>0?'+':''}${awareness.points})`;
      else if(awareness.answer!==null)reason+=g.roundRulesVersion>=TARGETED_AWARENESS_RULES_VERSION?awareness.answer?(awareness.points===1?' · Spotted a murder attempt (+1)':' · Incorrect suspected attacker (−1)'):(taskCompleted?' · Missed a murder attempt (−1)':' · No murder attempt; answered Nobody (0)'):answer?(taskCompleted?' · Spotted a murder attempt (+1)':' · Expected a murder attempt; no completed task (−1)'):(taskCompleted?' · Missed a murder attempt (−1)':' · No murder attempt; answered No (0)');
    }
    const identification=independent?killerIdentification(g,id):undefined;
    if(coordination){delta+=coordination.points;reason+=` · Coordinated attack (+${coordination.points})`;}
    if(identification?.selectedIds.length){delta+=identification.points;reason+=` · Other Killers identified (${identification.points>0?'+':''}${identification.points})`;}
    const killerRevealCost=role==='traitor'&&g.roundRulesVersion>=KILLER_REVEAL_RULES_VERSION&&g.killerReveals?.[id]===true?KILLER_REVEAL_COST:0;
    if(killerRevealCost){delta-=killerRevealCost;reason+=' · Revealed the other Killers (−2)';}
    p.score+=delta;
    const murdered=independent?murder.murderedIds.includes(id):murder.murderedId===id;
    const killers=(independent?(victimGroup?.unspottedIds??[]):murder.murdererIds).map(pid=>g.players.find(x=>x.id===pid).name);const attackers=attemptedBy.map(pid=>g.players.find(x=>x.id===pid).name);
    const blurb=independent?null:murder.murderedId===id?`You were murdered. ${joinedNames(killers)}${killers.length===2?' both':killers.length>2?' all':''} killed you.`:attempt?attemptedBy.length?`You survived an attempted murder. ${joinedNames(attackers)} tried to kill you, but the murder failed.`:'An attempted murder was reported against you, but nobody confirmed carrying out the task.':null;
    return {id,name:p.name,role,caught,...(suspicionRules?{suspected}:{}),murdered,attempted:independent?attemptedBy.length>0:!!attempt,attemptedBy,killed:independent?murder.murdererIds.includes(id):killed,...(modern?{performed:role==='traitor'&&ballot?ballot.performed:null,...(!independent?{accomplice}:{completedMurderTask:killed})}:{}),...(coordination?{coordination}:{}),...(identification?{identification}:{}),...(penalties?{penalties}:{}),...(killerRevealCost?{killerRevealCost}:{}),...(awareness?{awareness}:{}),...(twoPlayer?{noKiller:role==='faithful'&&ballot?.kind==='accusation'&&ballot.targetId===null}:{}),votes:counts[id],delta,score:p.score,reason,blurb,
      votedFor:role==='faithful'?ballot?.targetId||null:null,...(role==='faithful'&&g.roundRulesVersion>=9?{votedForIds:targets,...(accusations?{accusations}:{})}:{}),reportedVictim:role==='traitor'?ballot?.targetId||null:null,submitted:!!ballot};
  });
  const questionResult=mostLikelyResult(g);
  g.results={round:g.round,...(g.roundRulesVersion>=TWO_PLAYER_RULES_VERSION?{mode:twoPlayer?'two-player':'group'}:{}),...(modern?{rulesVersion:g.roundRulesVersion,...(independent?{murderGroups:murder.murderGroups,murderedIds:murder.murderedIds}:{accompliceIds:murder.accompliceIds})}:{}),...(g.roundRulesVersion>=9?{accusationLimit:accusationLimit(g)}:{}),...(questionResult?{mostLikely:questionResult}:{}),players:results,murderTask:g.mission?{...g.mission}:null,recognitionSignal:g.signal?{...g.signal}:null,murderedId:murder.murderedId,murderMethod:murder.murderedId?{...g.mission}:null,murdererIds:murder.murdererIds,attempts:murder.attempts,submittedCount:Object.keys(g.ballots).length,totalActive:g.active.length,finishedAt:now};
  g.history.push(g.results);g.phase='results';g.deadline=null;g.voteDeadline=null;return g;
}
export function tick(g,now=Date.now()){
  // Results stay visible until the admin starts another round. Clear saved
  // countdowns from earlier versions too, including already-expired ones.
  if(g.phase==='results'){g.deadline=null;g.voteDeadline=null;tickDispute(g,now);
    // Keep replies when upgrading an attendance check saved with a timer.
    if(g.attendance&&Object.hasOwn(g.attendance,'deadline')){
      g.attendance.open=true;
      delete g.attendance.deadline;
    }
    return g;}
  const request=g.missionChangeRequest;
  if(g.phase==='playing'&&request?.status==='open'){
    // Older pending requests get a full window from the first updated snapshot.
    request.deadline??=Math.min(g.deadline,(g.pausedAt??now)+TASK_CHANGE_MS);
    if(g.pausedAt===null&&now>=request.deadline)request.status='expired';
  }
  if(g.pausedAt!==null)return g;
  if(g.phase==='playing'&&now>=g.deadline)openVoting(g);
  if(g.phase==='voting'&&g.voteDeadline!==null&&now>=g.voteDeadline)finishRound(g,now);
  return g;
}
export function addPlayer(g,player){
  need(g.phase!=='ended','This game has ended. Create a new game.');need(g.players.length<MAX_PLAYERS,'This game is full (30 players).');
  const key=displayNameKey(player.name);
  need(key,'Enter your name.');
  need(!g.players.some(p=>displayNameKey(p.name)===key),'That name is already in the game. Add an initial or sign back in if it is yours.');
  g.players.push({...player,score:0,nextActive:!g.attendance});return g;
}
function transferAdmin(g,actorId,newAdminId){
  need(g.adminId===actorId,'Only the Game Master can choose another Game Master.');
  need(typeof newAdminId==='string'&&newAdminId!==actorId,'Choose another player to be Game Master.');
  const replacement=g.players.find(p=>p.id===newAdminId);
  need(replacement&&!replacement.left,'That player is no longer available. Choose another Game Master.');
  g.adminId=replacement.id;g.adminRevision=(g.adminRevision??0)+1;
}
function currentAttendance(g,action){
  const attendance=g.attendance;
  need(g.phase==='results'&&g.pausedAt===null&&!disputeOpen(g)&&attendance?.open&&action.round===g.round&&action.check===attendance.id,'The next-round setup is unavailable. Check the game and try again.');
  return attendance;
}

export function applyAction(g,actorId,action,now=Date.now(),rng=randomInt){
  tick(g,now,rng);const actor=g.players.find(p=>p.id===actorId);need(actor,'Player not found.');const admin=g.adminId===actorId;
  switch(action.type){
    case 'mostLikelyAnswer':answerMostLikely(g,actorId,action);break;
    case 'start':need(admin,'Only the Game Master can start the game.');need(g.phase==='lobby','The game has already started.');need(g.pausedAt===null,'Resume the game first.');startChosenRound(g,action,now,rng);break;
    case 'openAttendance':{
      need(admin&&g.phase==='results'&&g.round===action.round,'Only the Game Master can open the next round check after results.');
      need(!disputeOpen(g)&&g.pausedAt===null,'Wait until the game can continue.');
      need(g.finalRound!==g.round||g.results?.review?.status==='discarded','Choose Keep playing to continue after the final round.');
      need(!g.attendance?.open&&action.check===(g.attendance?.id??0),'The attendance check has changed.');
      g.attendance={id:action.check+1,open:true,answers:{},excluded:{}};
      for(const player of g.players){
        // Active players with nextActive off also include earlier games saved before
        // we tracked the intended round for players joining midway through play.
        const declined=player.sitOutRound===g.round+1||(!player.nextActive&&g.active.includes(player.id));
        if(declined&&!player.left)g.attendance.answers[player.id]=false;
        player.nextActive=false;
      }
      break;
    }
    case 'setAttendanceSitOut':{
      need(admin,'Only the Game Master can sit out another player.');
      const attendance=currentAttendance(g,action);
      need(typeof action.sitOut==='boolean','Choose whether the player can take part.');
      const player=g.players.find(p=>p.id===action.playerId&&!p.left&&p.id!==actorId);
      need(player,'Choose another player in the game.');
      attendance.excluded??={};
      if(action.sitOut){
        attendance.excluded[player.id]=true;
        attendance.answers[player.id]=false;
        player.nextActive=false;
      }else if(attendance.excluded[player.id]){
        delete attendance.excluded[player.id];
        delete attendance.answers[player.id];
      }
      break;
    }
    case 'optInWaiting':{
      need(admin,'Only the Game Master can mark waiting players ready.');
      const attendance=currentAttendance(g,action);
      for(const player of g.players){
        if(player.left||Object.hasOwn(attendance.answers,player.id))continue;
        attendance.answers[player.id]=true;
        player.nextActive=true;
      }
      attendance.waitingPlayersMarked=true;
      break;
    }
    case 'nextRound':
      need(admin,'Only the Game Master can start the next round.');need(g.phase==='results','The next round can only start after the results.');
      need(action.round===g.round,'This round has already moved on. Refresh the page.');need(g.pausedAt===null,'Resume the game first.');
      need(!disputeOpen(g),'Wait for the dispute vote to finish before starting the next round.');
      if(g.roundRulesVersion>=12||g.attendance)currentAttendance(g,action);
      startChosenRound(g,action,now,rng);break;
    case 'setFinalRound':{
      need(admin,'Only the Game Master can choose the final round.');need(g.phase!=='ended','This game has ended.');
      need(action.round===g.round&&action.expectedFinalRound===(g.finalRound??null),'The round or final-round choice has changed. Refresh the page.');
      need(typeof action.enabled==='boolean','Choose whether the next round is final.');
      need(action.enabled?!g.finalRound:!!g.finalRound,'The final-round choice has already changed. Refresh the page.');
      g.finalRound=action.enabled?g.round+1:null;break;
    }
    case 'openDispute':openDispute(g,actorId,action.round,now);break;
    case 'disputeVote':voteOnDispute(g,actorId,action,now);break;
    case 'revealKillers':{
      need(g.roundRulesVersion>=KILLER_REVEAL_RULES_VERSION,'Revealing the other Killers is available from the next round.');
      need(g.phase==='playing','The other Killers can only be revealed before Court opens.');
      need(g.pausedAt===null,'Resume the game before revealing the other Killers.');
      need(g.active.includes(actorId)&&g.roles[actorId]==='traitor'&&g.traitorCount>1,'Only Killers with teammates can use this reveal.');
      need(action.round===g.round,'This round has already moved on. Check your new role.');
      // Retried requests remain one purchase. Scores change only at Court results.
      g.killerReveals??={};g.killerReveals[actorId]=true;break;
    }
    case 'changeMission':{
      taskChangeWindow(g);
      need(g.active.includes(actorId)&&g.roles[actorId]==='traitor'&&g.traitorCount===1,'Only a solo Killer can change the murder task.');
      taskChangeSnapshot(g,action);
      replaceMission(g,rng);break;
    }
    case 'requestMissionChange':{
      taskChangeWindow(g);
      need(g.active.includes(actorId)&&g.roles[actorId]==='traitor'&&g.traitorCount>1,'Only Killers sharing this task can request a change.');
      taskChangeSnapshot(g,action);
      need(action.requestRevision===(g.missionChangeRevision??0),'The task-change request has already changed. Check your role.');
      need(g.missionChangeRequest?.status!=='expired','The task change timed out. No more requests this round.');
      need(g.missionChangeRequest?.status!=='rejected','A Killer rejected a change. No more requests are allowed this round.');
      need(g.missionChangeRequest?.status!=='open','A task-change request is already waiting for the other Killers.');
      need(missionChangesRemaining(g)>0,'No change left.');
      const revision=(g.missionChangeRevision??0)+1;
      g.missionChangeRevision=revision;g.missionChangeRequest={id:`${g.round}:${revision}`,round:g.round,missionId:g.mission.id,status:'open',requestedBy:actorId,
        deadline:Math.min(g.deadline,now+TASK_CHANGE_MS),
        voters:g.active.filter(id=>g.roles[id]==='traitor'),votes:{[actorId]:true}};break;
    }
    case 'respondMissionChange':{
      taskChangeWindow(g);
      need(g.active.includes(actorId)&&g.roles[actorId]==='traitor'&&g.traitorCount>1,'Only Killers sharing this task can answer the request.');
      taskChangeSnapshot(g,action);
      const request=g.missionChangeRequest;
      need(request?.status==='open'&&request.round===g.round&&request.id===action.requestId&&request.missionId===g.mission.id,'This task-change request is no longer open. Check your role.');
      need(request.voters.includes(actorId)&&!Object.hasOwn(request.votes,actorId),'Your answer to this request is already locked.');
      need(typeof action.accept==='boolean','Choose Accept change or Reject change.');
      const votes={...request.votes,[actorId]:action.accept};
      if(!action.accept)g.missionChangeRequest={...request,votes,status:'rejected'};
      else if(request.voters.every(id=>votes[id]===true)){replaceMission(g,rng);g.missionChangeRequest={...request,votes,status:'accepted'};}
      else g.missionChangeRequest={...request,votes};
      break;
    }
    case 'roundtable':need(admin,'Only the Game Master can call Court.');need(g.pausedAt===null,'Resume the game first.');openVoting(g);break;
    case 'finishVoting':need(admin,'Only the Game Master can finish voting.');need(g.pausedAt===null,'Resume the game before finishing voting.');if(g.phase!=='results')finishRound(g,now);break;
    case 'pause':need(!disputeOpen(g),'The dispute vote must finish before pausing.');need(admin,'Only the Game Master can pause the game.');need(['playing','voting','results'].includes(g.phase),'There is no round to pause.');need(g.pausedAt===null,'The game is already paused.');g.pausedAt=now;break;
    case 'resume':{
      need(admin,'Only the Game Master can resume the game.');
      need(g.pausedAt!==null,'The game is not paused.');
      const duration=now-g.pausedAt;
      if(g.deadline!==null)g.deadline+=duration;
      if(g.voteDeadline!==null)g.voteDeadline+=duration;
      if(g.missionChangeRequest?.status==='open')g.missionChangeRequest.deadline+=duration;
      g.pausedAt=null;break;
    }
    case 'ballot':{
      need(g.pausedAt===null,'The game is paused. Wait for the Game Master to resume.');need(g.phase==='voting','Court is not open for voting yet.');need(g.active.includes(actorId),'You are joining the next round.');need(!Object.hasOwn(g.ballots,actorId),'Your submission is already locked.');
      if(action.round!==undefined)need(action.round===g.round,'This round has already moved on. Refresh the page.');
      const traitor=g.roles[actorId]==='traitor',multi=!traitor&&accusationLimit(g)>1;
      let targets;
      if(multi){
        targets=action.targets===undefined?[action.target]:action.targets;
        need(Array.isArray(targets)&&targets.length>=1&&targets.length<=accusationLimit(g),`Choose between 1 and ${accusationLimit(g)} different players.`);
        need(new Set(targets).size===targets.length,'Choose each player only once.');
        need(targets.every(target=>typeof target==='string'&&target!==actorId&&g.active.includes(target)),'Choose other players taking part in this round.');
        need(action.target===undefined||targets.length===1&&action.target===targets[0],'Send one set of accusations.');
      }else{
        need(action.targets===undefined,'This ballot accepts one choice.');
        need((traitor||isTwoPlayerRound(g))&&action.target===null||g.active.includes(action.target)&&action.target!==actorId,'Choose another player.');
      }
      let performed;
      if(g.roundRulesVersion>=PARTICIPATION_RULES_VERSION){
        if(traitor){
          if(action.target===null){need(action.performed===undefined||action.performed===false,'No murder cannot include a completed task.');performed=false;}
          else if(g.traitorCount===1||g.roundRulesVersion>=INDEPENDENT_MURDERS_VERSION){need(action.performed===undefined||action.performed===true,'Choosing a victim confirms that you completed the task. Choose No murder if you did not.');performed=true;}
          else{need(typeof action.performed==='boolean','Choose whether you personally completed the murder task. Refresh the page if the question is missing.');performed=action.performed;}
        }else need(action.performed===undefined,'An Innocent vote does not need a murder-task answer.');
      }
      let suspectedAttempt,suspectedAttackerIds;
      if(g.roundRulesVersion>=AWARENESS_RULES_VERSION){
        if(traitor)need(action.suspectedAttempt===undefined&&action.suspectedAttackerIds===undefined,'Only Innocents answer the murder-attempt question.');
        else if(isTwoPlayerRound(g)&&action.target===null){
          need(action.suspectedAttackerIds===undefined||Array.isArray(action.suspectedAttackerIds)&&action.suspectedAttackerIds.length===0,'No killer this round cannot include a suspected attacker.');
          need(action.suspectedAttempt===undefined||typeof action.suspectedAttempt==='boolean','Choose Yes or No for whether someone tried to murder you.');
          // Preserve answers already supported by version 5, while allowing its
          // unsubmitted No killer ballots to use the simplified form immediately.
          if(g.roundRulesVersion<NO_KILLER_SKIP_RULES_VERSION)suspectedAttempt=action.suspectedAttempt;
        }
        else if(g.roundRulesVersion>=TARGETED_AWARENESS_RULES_VERSION){suspectedAttackerIds=validateAttackerChoices(action,multi?targets:[action.target]);suspectedAttempt=suspectedAttackerIds.length>0;}
        else{need(typeof action.suspectedAttempt==='boolean','Choose Yes or No for whether someone tried to murder you. Refresh the page if the question is missing.');suspectedAttempt=action.suspectedAttempt;}
      }
      const killerGuesses=validateKillerGuesses(g,actorId,action.killerGuesses);
      g.ballots[actorId]={...(killerGuesses!==undefined?{killerGuesses}:{}),kind:traitor?'report':'accusation',targetId:multi?targets[0]:action.target,...(multi?{targetIds:[...targets]}:{}),...(performed!==undefined?{performed}:{}),...(suspectedAttempt!==undefined?{suspectedAttempt}:{}),...(suspectedAttackerIds!==undefined?{suspectedAttackerIds}:{})};
      if(g.voteDeadline===null&&Object.keys(g.ballots).length>=Math.ceil(g.active.length/2))g.voteDeadline=now+VOTE_MS;
      if(Object.keys(g.ballots).length===g.active.length)finishRound(g,now);break;
    }
    case 'ready':{
      need(g.phase!=='ended','This game has ended.');need(typeof action.ready==='boolean','Choose whether to play.');
      if(g.phase==='results'&&(g.roundRulesVersion>=12||g.attendance)){
        currentAttendance(g,action);
        need(!actor.left,'Sign back in to take part in the next round.');
      }else need(action.check===undefined,'The attendance check has ended.');
      if(Object.hasOwn(action,'newAdminId')){need(!action.ready,'Game Master control can only be passed on when sitting out or leaving.');transferAdmin(g,actorId,action.newAdminId);}
      if(g.attendance){
        g.attendance.answers[actorId]=action.ready;
        if(g.attendance.excluded)delete g.attendance.excluded[actorId];
      }
      if(action.ready)delete actor.sitOutRound;
      else if(g.phase==='playing'||g.phase==='voting')actor.sitOutRound=g.round+1;
      actor.nextActive=action.ready;if(action.ready)actor.left=false;
      break;
    }
    case 'leave':{
      need(g.phase!=='ended','This game has ended.');
      need(!admin||Object.hasOwn(action,'newAdminId'),'Choose another Game Master before leaving, or end the game.');
      if(Object.hasOwn(action,'newAdminId'))transferAdmin(g,actorId,action.newAdminId);
      if(g.attendance){
        delete g.attendance.answers[actorId];
        if(g.attendance.excluded)delete g.attendance.excluded[actorId];
      }
      delete actor.sitOutRound;actor.nextActive=false;actor.left=true;break;
    }
    case 'finishGame':
      need(admin,'Only the Game Master can finish the game.');need(g.phase==='results'&&action.round===g.round&&g.finalRound===g.round,'The final-round results have changed. Refresh the page.');
      need(!disputeOpen(g),'Wait for the dispute vote to finish before ending the game.');
      need(g.results.review?.status!=='discarded','Replay the discarded final round, or use End game to finish now.');
      g.phase='ended';g.deadline=null;g.voteDeadline=null;g.pausedAt=null;break;
    case 'end':need(!disputeOpen(g),'Wait for the dispute vote to finish before ending the game.');need(admin,'Only the Game Master can end the game.');need(g.phase!=='ended','This game has ended.');g.phase='ended';g.deadline=null;g.voteDeadline=null;g.pausedAt=null;g.missionChangeRequest=null;g.mostLikely=null;break;
    default:throw new Error('Unknown action.');
  }return g;
}
export function publicView(g,id,now=Date.now()){
  const p=g.players.find(p=>p.id===id);need(p,'Player not found.');const active=g.active.includes(id),secretActive=active&&['playing','voting'].includes(g.phase),traitor=g.roles[id]==='traitor';
  const twoPlayer=isTwoPlayerRound(g),hideKillerCount=twoPlayer&&!g.results;
  const mostLikely=privateMostLikely(g,id);
  const killerReveal=secretActive&&traitor&&g.traitorCount>1&&g.roundRulesVersion>=KILLER_REVEAL_RULES_VERSION?privateKillerReveal(g,id):null;
  const standings=gameStandings(g.players,g.history),roundsById=new Map(standings.map(p=>[p.id,p.roundsPlayed]));
  // Older completed current rounds still have their task on the Game. Never
  // infer a historical task from a new round, or expose an unfinished task.
  const currentResults=g.results&&['results','ended'].includes(g.phase)&&g.results.round===g.round?{...g.results,...(!Object.hasOwn(g.results,'murderTask')?{murderTask:g.mission?{...g.mission}:null}:{}),...(!Object.hasOwn(g.results,'recognitionSignal')?{recognitionSignal:g.signal?{...g.signal}:null}:{})}:g.results||null;
  return {schemaVersion:2,roundRulesVersion:g.roundRulesVersion??1,code:g.code,name:g.name,gameType:g.gameType??'open',roundMinutes:g.roundMinutes??DEFAULT_ROUND_MINUTES,phase:g.phase,round:g.round,finalRound:g.finalRound??null,deadline:g.deadline,voteDeadline:g.voteDeadline,paused:g.pausedAt!==null,pausedAt:g.pausedAt,serverTime:now,
    me:{id:p.id,name:p.name,score:p.score,roundsPlayed:roundsById.get(p.id)??0,nextActive:p.nextActive,active,isAdmin:g.adminId===id,adminRevision:g.adminId===id?g.adminRevision??0:0},
    players:g.players.map(p=>({id:p.id,name:p.name,score:p.score,roundsPlayed:roundsById.get(p.id)??0,nextActive:p.nextActive,left:!!p.left,isAdmin:g.adminId===p.id,active:g.active.includes(p.id),submitted:g.phase==='voting'&&g.active.includes(p.id)?Object.hasOwn(g.ballots,p.id):undefined})),
    roundMode:twoPlayer?'two-player':'group',activeCount:g.active.length,readyCount:g.players.filter(p=>p.nextActive).length,traitorCount:hideKillerCount?null:g.traitorCount,nextTraitorCount:suggestedKillerCount(g.players.filter(p=>p.nextActive).length,g.preferredKillerCount),accusationLimit:accusationLimit(g),...(g.adminId===id?{preferredKillerCount:g.preferredKillerCount??null}:{}),
    ...(g.phase==='voting'?{courtPrompt:g.courtPrompt??courtPrompts[twoPlayer?'duel':'group'][0]}:{}),
    submittedCount:Object.keys(g.ballots).length,myBallot:g.ballots[id]||null,
    secret:secretActive?{role:g.roles[id],otherTraitors:traitor?g.traitorCount-1:undefined,signal:traitor?g.signal:undefined,mission:traitor?g.mission:undefined,...(traitor?{missionChangesRemaining:missionChangesRemaining(g),...(g.traitorCount>1?{missionChange:publicMissionChange(g,id),missionChangeRevision:g.missionChangeRevision??0}:{})}:{}),...(killerReveal?{killerReveal}:{}),...(mostLikely?{mostLikely}:{})}:null,
    attendance:g.phase==='results'&&g.attendance?.open?{id:g.attendance.id,open:true,myAnswer:g.attendance.answers[id]??null,
      waitingPlayersMarked:!!g.attendance.waitingPlayersMarked,
      answers:{...g.attendance.answers},excluded:id===g.adminId?Object.keys(g.attendance.excluded??{}):g.attendance.excluded?.[id]?[id]:[]}:null,
    standings,finishSummary:['results','ended'].includes(g.phase)?gameFinishSummary(standings,g.history):null,dispute:publicDispute(g,id),results:currentResults,history:g.history.map(result=>result===g.results||result.round===currentResults?.round?currentResults:result)};
}
