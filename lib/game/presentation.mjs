import {INDEPENDENT_MURDERS_VERSION,VICTIM_SPOTTED_SCORING_VERSION,IDENTIFICATION_POINTS} from './independent-murders.mjs';
import {TASK_SCORING_VERSION,duelTaskOutcome,innocentVotePenalty} from './task-scoring.mjs';
import {resultAccusations} from './accusations.mjs';
// Role keys stay compatible with Games already saved and clients still open.
export function roleLabel(role){
  if(role==='traitor'||role==='killer')return 'Killer';
  return role==='faithful'||role==='innocent'?'Innocent':'Player';
}
// The public count is deliberately hidden in two-player rounds. Private
// instructions must use the Killer's own information instead.
export function killerCountFromSecret(secret){
  if(secret?.role!=='traitor'&&secret?.role!=='killer')return 0;
  return Number.isInteger(secret.otherTraitors)&&secret.otherTraitors>=0&&secret.otherTraitors<=2?secret.otherTraitors+1:1;
}
// Translate recorded system explanations without changing scores or player names.
export function roleWording(text=''){
  return String(text??'').replace(/\b(traitors?|faithfuls?)\b/gi,word=>{
    const label=word.toLowerCase().startsWith('faithful')?(word.toLowerCase()==='faithfuls'?'innocents':'innocent'):(word.toLowerCase()==='traitors'?'killers':'killer');
    if(word===word.toUpperCase())return label.toUpperCase();
    return word[0]===word[0].toUpperCase()?label[0].toUpperCase()+label.slice(1):label;
  }).replace(/\ba innocent\b/gi,phrase=>phrase===phrase.toUpperCase()?'AN INNOCENT':phrase[0]==='A'?'An innocent':'an innocent');
}

const killerRole=role=>role==='traitor'||role==='killer';
const joined=items=>items.length<2?items[0]||'':`${items.slice(0,-1).join(', ')} and ${items.at(-1)}`;
const named=(results,ids)=>joined(ids.map(id=>results.players.find(p=>p.id===id)?.name||'an unknown player'));
function incorrectAttackerText(results,id,object){
  const player=results.players.find(p=>p.id===id);
  if(!player)return `An unknown player did not attempt to murder ${object}`;
  const role=roleLabel(player.role);
  const explanation=role==='Innocent'?'. They were an Innocent':role==='Killer'?'. They were a Killer':'';
  return `${player.name} did not attempt to murder ${object}${explanation}`;
}
const taskPerformers=(results,attempt)=>attempt.performerIds??((results.rulesVersion??1)<2?attempt.reporterIds??[]:[]);
export const pointsLabel=points=>points>0?`+${points}`:points<0?`−${Math.abs(points)}`:'0';

const murderers=results=>results.murdererIds??results.players.filter(p=>p.killed).map(p=>p.id);
// Recognition changes how the result is described. The recorded murder and scores stay intact.
function murderOutcome(results){
  const victim=results.players.find(p=>p.id===results.murderedId||p.murdered);
  const performers=murderers(results);
  const matches=victim?.awareness?.skipped?[]:victim?.awareness?.matchedAttackerIds??[];
  const spotted=performers.filter(id=>matches.includes(id));
  const unspotted=performers.filter(id=>!spotted.includes(id));
  return {victim,performers,spotted,unspotted,hasMurder:!!victim&&(unspotted.length>0||performers.length===0)};
}

// Public badges reflect each victim's outcome, including mixed murder and attempts.
export function playerOutcomeBadges(player,results){
  if(results.review?.status==='discarded')return [];
  if(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION){
    const badges=[];
    if(player.murdered)badges.push('murdered');
    if(player.attemptedBy?.length)badges.push(killerRole(player.role)?'mistaken':'attempted');
    return badges;
  }
  const {victim,hasMurder,spotted}=murderOutcome(results);
  const badges=[];
  if(victim?.id===player.id&&hasMurder)badges.push('murdered');
  const attempted=results.attempts?.some(a=>a.targetId===player.id&&taskPerformers(results,a).length);
  if(attempted||victim?.id===player.id&&spotted.length)badges.push(killerRole(player.role)?'mistaken':'attempted');
  return badges;
}

// An accusation about a murder attempt only counts when the named person
// actually completed the task on that voter.
export function spottedVictim(player,results){
  const group=results.murderGroups?.find(group=>group.spottedIds.includes(player.id));
  return group?results.players.find(p=>p.id===group.targetId):undefined;
}

export function killerVerdict(player,results){
  if((results.rulesVersion??1)<VICTIM_SPOTTED_SCORING_VERSION)return player.caught?'Caught':player.suspected||player.votes>0?'Suspected':'Escaped';
  const victim=spottedVictim(player,results);
  const court=player.caught?'Identified by Court':player.suspected||player.votes>0?'Suspected by Court':'No votes';
  return victim?`Spotted by ${victim.name} · ${court}`:court;
}

function independentStory(results){
  const groups=results.murderGroups??[],people=results.players;
  const killers=people.filter(p=>killerRole(p.role));
  const distinct=results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION;
  const name=id=>named(results,[id]);
  const murders=[],attempts=[],coordination=[],mistakes=[],verdict=[];
  for(const group of groups){
    const victim=name(group.targetId);
    const player=people.find(p=>p.id===group.targetId);
    let missedNote='';
    if(!group.spottedIds.length&&player?.awareness?.answer===false&&!player.awareness.skipped){
      const accused=resultAccusations(player).some(id=>group.unspottedIds.includes(id));
      missedNote=accused?` ${victim} did not spot the ${group.performerIds.length===1?'attempt':'attempts'}.`:` ${victim} did not suspect a thing.`;
    }
    if(group.unspottedIds.length&&(group.performerIds.length===1||group.spottedIds.length)){
      murders.push(`${named(results,group.unspottedIds)} murdered ${victim}.`+missedNote);
    }
    if(group.spottedIds.length){
      const spotted=group.spottedIds.length===1?named(results,group.spottedIds)+'’s attempt':'attempts by '+named(results,group.spottedIds);
      attempts.push(`${victim} spotted ${spotted}.`);
    }
    if(group.performerIds.length>1){
      const attackers=named(results,group.performerIds);
      const text=group.unspottedIds.length===group.performerIds.length
        ?`${attackers} ${group.performerIds.length===2?'both':'all'} murdered ${victim}.`
        :`${attackers} coordinated ${group.unspottedIds.length?'the murder':'an attempted murder'} of ${victim}.`;
      coordination.push({kind:'coordinated',title:'Coordinated attack',text:text+missedNote,daggers:group.performerIds.length});
    }
  }
  for(const attempt of results.attempts??[]){
    if(attempt.performerIds?.length)mistakes.push(`${named(results,attempt.performerIds)} tried to murder ${name(attempt.targetId)}, a fellow Killer.`);
  }
  const none=killers.filter(p=>p.submitted&&!p.reportedVictim);
  const missing=killers.filter(p=>!p.submitted);
  const noTask=[];
  if(none.length)noTask.push(`${joined(none.map(p=>p.name))} failed to complete a murder.`);
  if(missing.length)noTask.push(`${joined(missing.map(p=>p.name))} did not submit a murder report.`);
  const voters=people.filter(p=>!killerRole(p.role)&&p.submitted);
  const caught=people.filter(p=>p.caught&&(results.mode!=='two-player'||killerRole(p.role)));
  if(!killers.length){
    verdict.push('Both players were Innocent.');
    for(const p of people)verdict.push(p.submitted
      ?p.noKiller?`${p.name} correctly chose No killer this round.`:`${p.name} suspected ${people.find(other=>other.id!==p.id).name}.`
      :`${p.name} did not vote.`);
  }else if(!voters.length)verdict.push(distinct?'No Innocents voted.':'No Innocents voted, so Court caught nobody.');
  else{
    if(caught.length){
      const names=joined(caught.map(p=>p.name));
      if(distinct){
        if(caught.length>1)verdict.push(`${names} tied for the most votes.`);
        const identified=caught.filter(p=>killerRole(p.role));
        const wronglyAccused=caught.filter(p=>!killerRole(p.role));
        if(identified.length)verdict.push(`Court identified ${joined(identified.map(p=>p.name))} as ${identified.length===1?'a Killer':'Killers'}.`);
        if(wronglyAccused.length)verdict.push(`Court wrongly accused ${joined(wronglyAccused.map(p=>p.name))}, ${wronglyAccused.length===1?'an Innocent':'Innocents'}.`);
      }else{
      verdict.push(caught.length===1?`Court caught ${names}${killerRole(caught[0].role)?'':', an Innocent'}.`:`${names} tied for the most votes and were caught.`);
      if(caught.length>1){
        const innocents=caught.filter(p=>!killerRole(p.role));
        if(innocents.length)verdict.push(`${joined(innocents.map(p=>p.name))} ${innocents.length===1?'was an Innocent':'were Innocents'}.`);
      }
      }
    }
    const suspected=killers.filter(p=>p.suspected);
    const escaped=killers.filter(p=>!p.caught&&!p.suspected);
    if(suspected.length)verdict.push(`${joined(suspected.map(p=>p.name))} ${suspected.length===1?'was':'were'} suspected.`);
    if(escaped.length)verdict.push(distinct?`${joined(escaped.map(p=>p.name))} received no votes.`:`${joined(escaped.map(p=>p.name))} escaped without suspicion.`);
  }
  const hasMurder=groups.some(group=>group.unspottedIds.length);
  const sections=[];
  if(murders.length)sections.push({kind:'murder',title:'Murder',text:murders.join(' '),daggers:1});
  if(attempts.length)sections.push({kind:'attempt',title:'Attempted murder',text:attempts.join(' '),daggers:1});
  if(mistakes.length)sections.push({kind:'attempt',title:'Mistaken attack',text:mistakes.join(' '),daggers:1});
  sections.push(...coordination);
  if(noTask.length||!sections.length)sections.push({kind:'neutral',title:sections.length?'No murder reported':'No murder',text:noTask.join(' ')||'Nobody was murdered.',daggers:0});
  if(verdict.length)sections.push({kind:'neutral',title:'Court',text:verdict.join(' '),daggers:0});
  return {title:hasMurder?(attempts.length||mistakes.length?'Murder and attempted murder':'Successful murder'):attempts.length||mistakes.length?'Attempted murder':'No murder',hasMurder,body:sections.map(section=>section.text).join(' '),notes:[],sections};
}

const caughtOthers=(player,results)=>results.players.filter(p=>p.id!==player.id&&killerRole(p.role)&&p.caught);
const caughtNames=people=>`${joined(people.map(p=>p.name))} ${people.length===1?'was':'were'} caught`;
function resultVoice(player,viewerId){
  const own=viewerId===player.id;
  return {own,subject:own?'You':player.name,object:own?'you':player.name,past:own?'were':'was'};
}
const caughtTie=(player,results,viewerId=player.id)=>{
  const voice=resultVoice(player,viewerId);
  return player.caught&&results.players.filter(p=>p.caught).length>1?` ${voice.subject} ${voice.past} tied for the most votes.`:'';
};
const caughtStatus=(player,results,viewerId=player.id)=>{
  const {subject,past,object}=resultVoice(player,viewerId),others=caughtOthers(player,results);
  if(results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION){
    if(player.caught)return `Court identified ${object} as a Killer.${caughtTie(player,results,viewerId)}`;
    if(player.suspected)return `${subject} ${past} suspected at Court. Someone else received more votes.`;
    return `${subject} received no votes.`;
  }
  if((results.rulesVersion??1)>=7){
    if(player.caught)return `${subject} ${past} caught.${caughtTie(player,results,viewerId)}`;
    const status=player.suspected?`${subject} ${past} suspected, but not caught.`:`${subject} received no votes.`;
    return status+(others.length?` ${caughtNames(others)}.`:'');
  }
  return player.caught?`${subject} ${past} caught.${caughtTie(player,results,viewerId)}`:others.length
    ?`${subject} ${past} not caught, but ${joined(others.map(p=>p.name))} ${others.length===1?'was':'were'}.`:`${subject} ${past} not caught.`;
};

// Describe actions and outcomes separately from the short points labels.
// A correct accusation does not mean that the accused received the most votes.
export function resultOutcome(player,results,viewerId=player.id){
  if(results.review?.status==='discarded')return 'This round was discarded. No points or penalties were counted.';
  const people=results.players,target=people.find(p=>p.id===player.votedFor),voice=resultVoice(player,viewerId);
  const {own,subject,past}=voice,clauseSubject=own?'you':'they';
  if(killerRole(player.role)){
    if(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION){
      const reported=people.find(p=>p.id===player.reportedVictim);
      const group=results.murderGroups?.find(group=>group.performerIds.includes(player.id));
      let action;
      if(group&&reported){
        action=group.spottedIds.includes(player.id)
          ?`${subject} attempted to murder ${reported.name}, who spotted ${own?'you':'them'}.`
          :`${subject} murdered ${reported.name}.`;
      }else if(reported&&player.performed)action=`${subject} attempted to murder ${reported.name}, a fellow Killer.`;
      else if(player.submitted)action=`${subject} reported no murder.`;
      else action=`${subject} did not submit a murder report.`;
      // The row already shows the Court verdict beside the Killer's name.
      return results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?action:action+' '+caughtStatus(player,results,viewerId);
    }
    const {victim,spotted,hasMurder}=murderOutcome(results);
    const reported=people.find(p=>p.id===player.reportedVictim);
    if(player.killed){
      if(victim&&spotted.includes(player.id))return `${subject} attempted to murder ${victim.name}, who spotted the attempt. ${caughtStatus(player,results,viewerId)}`;
      const action=victim?`${subject} murdered ${victim.name}`:`${subject} carried out the murder`;
      if((results.rulesVersion??1)>=7&&!player.caught)return `${action}. ${caughtStatus(player,results,viewerId)}`;
      return player.caught?`${action}, but ${clauseSubject} were caught.${caughtTie(player,results,viewerId)}`:`${action} and ${past} not caught.${caughtOthers(player,results).length?` ${caughtNames(caughtOthers(player,results))}.`:''}`;
    }
    if(player.accomplice){
      const ids=murderers(results);
      return `${victim?`${subject} helped with the ${hasMurder?'murder of':'attempt on'} ${victim.name}.`:`${subject} helped with the murder.`}${ids.length?` ${named(results,ids)} ${spotted.length?'attempted':'carried out'} the murder.`:''} ${caughtStatus(player,results,viewerId)}`;
    }
    if(player.submitted&&reported){
      if(player.performed===true||(results.rulesVersion??1)<2){
        const action=killerRole(reported.role)
          ?`${subject} attempted to murder ${reported.name}, who was also a Killer.`
          :`${subject} attempted to murder ${reported.name}. The murder failed because not enough Killers reported the same victim.`;
        return `${action} ${caughtStatus(player,results,viewerId)}`;
      }
      return `${subject} reported ${reported.name} as the victim without attempting the murder. No murder was confirmed for that report. ${caughtStatus(player,results,viewerId)}`;
    }
    return player.submitted?`${subject} reported no murder. ${caughtStatus(player,results,viewerId)}`:player.caught||player.suspected?caughtStatus(player,results,viewerId):'';
  }
  const lines=[];
  if(player.submitted){
    if(player.noKiller){
      const killers=people.filter(p=>killerRole(p.role));
      lines.push(killers.length?`${subject} chose No killer this round, but ${joined(killers.map(p=>p.name))} ${killers.length===1?'was a Killer':'were Killers'}.`:`${subject} correctly chose No killer this round.`);
    }else if(player.accusations&&resultAccusations(player).length>1){
      const choices=resultAccusations(player).map(id=>people.find(p=>p.id===id)).filter(Boolean);
      const right=choices.filter(p=>killerRole(p.role)),wrong=choices.filter(p=>!killerRole(p.role));
      if(right.length)lines.push(`${subject} identified ${joined(right.map(p=>p.name))} as ${right.length===1?'a Killer':'Killers'}.`);
      if(wrong.length)lines.push(`${subject} accused ${joined(wrong.map(p=>p.name))}, ${wrong.length===1?'an Innocent':'who were Innocents'}.`);
    }else if(target&&results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION){
      const missed=player.awareness?.taskCompleted&&player.awareness.answer===false;
      const verdict=killerRole(target.role)
        ?`${subject} correctly accused ${target.name}`
        :`${subject} accused ${target.name}, an Innocent`;
      lines.push(missed?`${verdict}, but missed the attempt on ${own?'your':'their'} life.`:`${verdict}.`);
    }else if(target){
      lines.push(killerRole(target.role)
        ?`${subject} correctly identified ${target.name} as a Killer. ${results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION
          ?target.caught?`Court identified ${target.name} as a Killer.`:`${target.name} received fewer votes than the leading suspect.`
          :`${target.name} ${target.caught?'was caught':'did not receive the most votes and was not caught'}.`}`
        :`${subject} voted for ${target.name}, who was an Innocent.`);
    }
  }
  if(player.caught&&results.mode!=='two-player')lines.push(people.filter(p=>p.caught).length>1
    ?`${subject} ${past} tied for the most votes, despite being an Innocent.`
    :`${subject} received the most votes, despite being an Innocent.`);
  return lines.join(' ');
}

// Explain the points already saved for a player. Never change or award scores here.
export function scoreBreakdown(player,results,viewerId=player.id){
  if(results.review?.status==='discarded')return [{text:'Round discarded; no points counted',points:0}];
  const modern=(results.rulesVersion??1)>=2,killer=killerRole(player.role),people=results.players;
  const target=people.find(p=>p.id===player.votedFor),correct=!!target&&killerRole(target.role);
  const extras=[];
  const add=(text,points)=>extras.push({text,points});
  if(!killer&&innocentVotePenalty(results.rulesVersion,results.mode==='two-player',player.caught,player.votes)){
    const tied=people.filter(p=>p.caught).length>1;
    add(tied?'Tied for the most votes':'Received the most votes',-1);
  }
  const {subject,object,past,own}=resultVoice(player,viewerId);
  if(!modern&&!killer&&player.murdered&&!correct)add(`${subject} ${past} murdered without identifying a Killer`,-1);
  if(player.penalties?.mistakenAttack)add('Attempted to murder another Killer',player.penalties.mistakenAttack);
  if(player.penalties?.traitorTarget)add('Targeted by another Killer',player.penalties.traitorTarget);
  if(killer&&player.killerRevealCost)add('Revealed the other Killers',-player.killerRevealCost);
  if(player.coordination?.points){
    const spotted=results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION&&spottedVictim(player,results);
    add(`Coordinated with ${named(results,player.coordination.partnerIds)}${spotted?' (spotted attempt)':''}`,player.coordination.points);
  }
  if(player.identification){
    for(const id of player.identification.correctIds)add(`Identified ${named(results,[id])} as a Killer`,IDENTIFICATION_POINTS);
    for(const id of player.identification.wrongIds)add(`Incorrectly identified ${named(results,[id])} as a Killer`,-IDENTIFICATION_POINTS);
    if(!player.identification.selectedIds.length)add('No guesses about other Killers',0);
  }
  const awareness=player.awareness;
  if(awareness&&!awareness.skipped&&typeof awareness.answer==='boolean'){
    if(Array.isArray(awareness.selectedAttackerIds)&&awareness.answer){
      const matched=awareness.matchedAttackerIds,incorrect=awareness.incorrectAttackerIds;
      if(results.rulesVersion>=12){
        for(const id of matched)add(`Spotted a murder attempt by ${named(results,[id])}`,1);
        for(const id of incorrect)add(incorrectAttackerText(results,id,object),-1);
      }else{
        const descriptions=matched.length?[`Spotted a murder attempt by ${named(results,matched)}`]:[];
        descriptions.push(...incorrect.map(id=>incorrectAttackerText(results,id,object)));
        add(descriptions.join('. '),awareness.points);
      }
    }else add(awareness.answer
      ?awareness.taskCompleted?'Spotted a murder attempt':`Suspected a murder attempt. Nobody tried to murder ${object}`
      :awareness.taskCompleted?'Missed a murder attempt':'Correctly recognised that nobody tried to murder them',awareness.points);
  }
  if(!killer&&player.submitted&&player.accusations){
    const a=player.accusations,lines=[];
    if(results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION){
      const choices=resultAccusations(player);
      const names=(right)=>named(results,choices.filter(id=>people.some(p=>p.id===id&&killerRole(p.role)===right)));
      if(a.correct)lines.push({text:'Correctly accused '+names(true),points:a.correctPoints});
      if(a.wrong)lines.push({text:'Wrongly accused '+names(false),points:a.wrongPoints});
      return [...lines,...extras];
    }
    if(a.correct)lines.push({text:`Identified ${a.correct===1?'a Killer':`${a.correct} Killers`}`,points:a.correctPoints});
    if(a.wrong)lines.push({text:`Accused ${a.wrong===1?'an Innocent':`${a.wrong} Innocents`}`,points:a.wrongPoints});
    return [...lines,...extras];
  }
  let base=player.delta-extras.reduce((sum,line)=>sum+line.points,0),text;
  if(killer){
    if(!player.submitted)text='Missed the murder report';
    else if(results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION&&results.mode!=='two-player'&&player.completedMurderTask){
      const victim=spottedVictim(player,results);
      if(victim)text=`Attempt spotted by ${victim.name}`;
      else if(player.caught)text='Murder went unnoticed. Identified by Court';
      else if(player.suspected)text='Murder went unnoticed. Suspected by Court';
      else if(!people.some(p=>!killerRole(p.role)&&p.submitted))text='Successful murder. No Innocents voted';
      else text='Murder went unnoticed. No votes against '+object;
    }
    else if(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION&&results.mode!=='two-player'&&player.completedMurderTask){
      const action=spottedVictim(player,results)?'Murder attempt':'Successful murder';
      text=player.caught?`${action}, but caught`:player.suspected?`${action}, but drew suspicion`:!people.some(p=>!killerRole(p.role)&&p.submitted)?`${action}. No Innocents voted`:`${action}. No votes against ${object}`;
    }
    else if(results.rulesVersion>=TASK_SCORING_VERSION && (player.killed||player.accomplice||player.completedMurderTask)){
      if(results.mode==='two-player'){
        const victim=people.find(p=>p.id===(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION?player.reportedVictim:results.murderedId));
        const spotted=victim?.awareness?.matchedAttackerIds?.includes(player.id);
        const outcome=duelTaskOutcome(victim?.submitted,player.caught,spotted);
        text={
          escaped:'Successful murder. The Innocent chose No killer this round',
          caughtUnspotted:results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'Accused by the Innocent. Attempt went unnoticed':'Caught, but the Innocent missed the attempt',
          spotted:results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'Attempt spotted by the Innocent':'Caught and the Innocent spotted the attempt',
          missedVote:'Successful murder. The Innocent missed the vote',
        }[outcome];
      }else{
        const role=player.killed?(murderOutcome(results).spotted.includes(player.id)?'Murder attempt':'Successful murder'):'Accomplice';
        if(player.caught)text=player.killed?`${role}, but caught`:'Caught as an accomplice';
        else if(player.suspected)text=player.killed?`${role}, but drew suspicion`:'Suspected as an accomplice';
        else if(!people.some(p=>!killerRole(p.role)&&p.submitted))text=role+'. No Innocents voted';
        else if(caughtOthers(player,results).length)text=role+'. Another Killer was caught';
        else text=role+'. Nobody accused '+object+' and no Killer was caught';
      }
    }
    else if(player.killed){
      const action=murderOutcome(results).spotted.includes(player.id)?'Murder attempt':'Successful murder';
      text=player.caught?`${action}, but caught`:player.suspected?`${action}, but drew suspicion`:action;
    }
    else if(player.accomplice){
      const clause=own?'you':subject,others=caughtOthers(player,results);
      const help=murderOutcome(results).hasMurder?'Helped with murder':'Helped with the attempt';
      text=player.caught?`${help}, but ${clause} ${past} caught`
        :player.suspected?`${help}, but ${clause} ${past} suspected`
        :others.length?`${help}, but ${others.length===1?'another Killer was':'other Killers were'} caught`:help;
    }
    else if(results.rulesVersion>=TASK_SCORING_VERSION){
      const report=player.reportedVictim?(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION?'No murder scored':'The report did not confirm a victim'):'Reported No murder';
      if(player.caught)text=report+(results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION?'. Court identified ':'. Court caught ')+object;
      else if(player.suspected)text=report+'. '+subject+' '+past+' suspected';
      else text=report;
    }
    else text=player.caught?'No successful murder; caught':player.suspected?'No successful murder; suspected, but not caught':'No successful murder';
    if(results.rulesVersion>=12)return [{text,points:base},...extras];
    if(modern&&!player.suspected&&(player.killed&&base===6||player.accomplice&&base===2)){
      base-=2;extras.unshift({text:(results.rulesVersion??1)>=7?`Team bonus: no Killer caught; no votes against ${object}`:'Team bonus: no Killers were caught',points:2});
    }else if(modern&&(player.killed||player.accomplice)&&!player.caught&&!player.suspected){
      const others=caughtOthers(player,results);
      if(!player.accomplice||!others.length)extras.unshift({text:others.length?`No team bonus: ${caughtNames(others)}`:'No team bonus: no Innocents voted',points:0});
    }
  }else if(!player.submitted)text='Did not vote';
  else if(player.noKiller)text=people.some(p=>killerRole(p.role))?'Chose No killer, but a Killer was present':'Correctly chose No killer this round';
  else if(target&&results.rulesVersion>=VICTIM_SPOTTED_SCORING_VERSION)text=(correct?'Correctly accused ':'Wrongly accused ')+target.name;
  else text=correct?'Voted for a Killer':'Voted for an Innocent';
  return [{text,points:base},...extras];
}

export function resultDetails(player,results,viewerId=player.id,showVoteCount=true){
  const details=showVoteCount?[`${player.votes} vote${player.votes===1?'':'s'} received`]:[];
  if(results.review?.status==='discarded'&&player.submitted){
    const target=results.players.find(p=>p.id===(killerRole(player.role)?player.reportedVictim:player.votedFor));
    details.push(killerRole(player.role)?`Original murder report: ${target?.name??'No murder'}.`:resultAccusations(player).length>1?`Original votes: ${named(results,resultAccusations(player))}.`:`Original vote: ${target?.name??'No killer this round'}.`);
    if(player.identification)details.push(`Original other Killer guesses: ${player.identification.selectedIds.length?named(results,player.identification.selectedIds):'I do not know'}.`);
    if(killerRole(player.role)&&typeof player.performed==='boolean')details.push(`Reported a murder attempt: ${player.performed?'Yes':'No'}.`);
    if(player.awareness&&!player.awareness.skipped&&typeof player.awareness.answer==='boolean')details.push(Array.isArray(player.awareness.selectedAttackerIds)?`Original suspected attackers: ${player.awareness.selectedAttackerIds.length?named(results,player.awareness.selectedAttackerIds):'Nobody'}.`:`${resultVoice(player,viewerId).subject} suspected a murder attempt: ${player.awareness.answer?'Yes':'No'}.`);
  }
  return details;
}

export function personalResult(player,results){
  if(results.review?.status==='discarded')return 'This round was discarded. Your earlier score is unchanged.';
  if(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION){
    const group=results.murderGroups?.find(group=>group.targetId===player.id);
    if(group){
      const lines=[];
      if(group.unspottedIds.length)lines.push(`You were murdered by ${named(results,group.unspottedIds)}.`);
      if(group.spottedIds.length)lines.push(`You spotted ${group.spottedIds.length===1?'the attempt':'attempts'} by ${named(results,group.spottedIds)}.`);
      return lines.join(' ');
    }
    if(player.attemptedBy?.length)return `${named(results,player.attemptedBy)} tried to murder you, a fellow Killer.`;
    return '';
  }
  const awareness=player.awareness;
  const noticed=awareness&&!awareness.skipped&&typeof awareness.answer==='boolean'&&awareness.taskCompleted
    ?Array.isArray(awareness.selectedAttackerIds)?results.rulesVersion>=12&&awareness.matchedAttackerIds?.length?' You spotted a murder attempt.':awareness.points===1?' You correctly identified an attacker.':awareness.answer?' Your suspected attackers included an incorrect name.':' You did not spot the attempt on your life.':awareness.answer?' You spotted the attempt on your life.':' You did not spot the attempt on your life.':'';
  if(player.murdered){
    const {spotted,unspotted}=murderOutcome(results);
    if(spotted.length){
      const murder=unspotted.length?`You were murdered by ${named(results,unspotted)}. `:'';
      return `${murder}You spotted ${spotted.length===1?'the attempt':'attempts'} by ${named(results,spotted)}.`;
    }
    return (unspotted.length?`You were murdered by ${named(results,unspotted)}.`:'You were murdered this round.')+noticed;
  }
  if(player.attempted){
    const attempt=results.attempts?.find(a=>a.targetId===player.id);
    const ids=player.attemptedBy??(attempt?taskPerformers(results,attempt):[]);
    if(!ids.length)return 'You were named in a murder report, but nobody reported attempting to murder you.';
    if(killerRole(player.role))return `${named(results,ids)} tried to murder you, a fellow Killer.`;
    return `${named(results,ids)} attempted to murder you. The murder failed because not enough Killers reported the same victim.${noticed}`;
  }
  return '';
}

// Put the murder and verdict in the same story, using only recorded actions.
export function roundSummary(results){
  if(results.review?.status==='discarded')return {title:'',hasMurder:false,body:'This round was discarded. No points or penalties count.',notes:[]};
  if(results.rulesVersion>=INDEPENDENT_MURDERS_VERSION)return independentStory(results);
  const people=results.players??[];
  const killers=people.filter(p=>killerRole(p.role));
  const innocents=people.filter(p=>!killerRole(p.role));
  const voters=innocents.filter(p=>p.submitted);
  const {victim,performers,spotted,unspotted,hasMurder}=murderOutcome(results);
  const accomplices=results.accompliceIds??killers.filter(p=>p.accomplice).map(p=>p.id);
  const peopleNamed=list=>joined(list.map(p=>p.name));
  if(!killers.length){
    const lines=[people.length===2?'Both players were Innocent.':'Everyone was Innocent.'];
    if(!voters.length)lines.push(people.length===2?'Neither voted.':'Nobody voted.');
    else if(people.length===2){
      const [first,second]=people;
      if(voters.length===2&&voters.every(p=>p.noKiller))lines.push('Both correctly chose No killer this round.');
      else if(voters.length===2&&voters.every(p=>!p.noKiller))lines.push('They suspected each other.');
      else for(const [player,other] of [[first,second],[second,first]]){
        lines.push(player.submitted
          ?player.noKiller?`${player.name} correctly chose No killer this round.`:`${player.name} suspected ${other.name}.`
          :`${player.name} did not vote.`);
      }
    }
    return {title:'No murder',hasMurder:false,body:lines.join(' '),notes:[]};
  }

  const attempts=results.attempts??[];
  const completedAttempts=attempts.map(attempt=>({
    ...attempt, performers:taskPerformers(results,attempt), target:people.find(p=>p.id===attempt.targetId),
  })).filter(attempt=>attempt.performers.length>0);
  const attemptText=({performers,target})=>`${named(results,performers)} tried to murder ${target?.name??'their chosen person'}${killerRole(target?.role)?', a fellow Killer':''}.`;
  const lines=[],notes=[];
  const hasAttempt=spotted.length>0||completedAttempts.length>0;
  const title=hasMurder?(hasAttempt?'Murder and attempted murder':'Successful murder'):hasAttempt?'Attempted murder':'No murder';
  if(victim){
    const help=accomplices.length?` with help from ${named(results,accomplices)}`:'';
    if(hasMurder){
      lines.push(unspotted.length?`${named(results,unspotted)} murdered ${victim.name}${help}.`:`${victim.name} was murdered.`);
    }
    if(spotted.length){
      const spottedNames=named(results,spotted);
      const spotting=spotted.length===1?`${victim.name} spotted ${spottedNames}’s attempt`:`${victim.name} spotted attempts by ${spottedNames}`;
      lines.push(`${spotting}.`);
      if(!hasMurder&&accomplices.length)lines.push(`${named(results,accomplices)} helped target ${victim.name}.`);
    }else if(!victim.awareness?.skipped&&victim.awareness?.answer===false){
      const accused=resultAccusations(victim);
      notes.push(performers.some(id=>accused.includes(id))
        ?`${victim.name} did not spot the ${performers.length>1?'attempts':'attempt'}.`
        :`${victim.name} did not suspect a thing.`);
    }
    notes.push(...completedAttempts.map(attempt=>`${attemptText(attempt)} That attempt failed.`));
  }else if(completedAttempts.length){
    lines.push(...completedAttempts.map(attemptText));
    const required=Math.floor(killers.length/2)+1;
    const unmatched=completedAttempts.filter(a=>a.target&&!killerRole(a.target.role)&&(a.reporterIds?.length??0)<required);
    if(unmatched.length>1)lines.push('Those attempts failed because the Killers reported different victims.');
    else if(unmatched.length===1){
      const reportCount=unmatched[0].reporterIds?.length??0;
      lines.push(reportCount===1?`Only one Killer reported ${unmatched[0].target.name}, so the murder failed.`:'There were too few matching reports for the murder to count.');
    }
  }else{
    for(const attempt of attempts){
      const reporters=attempt.reporterIds??[];
      if(!reporters.length)continue;
      const target=people.find(p=>p.id===attempt.targetId);
      lines.push(`${named(results,reporters)} named ${target?.name??'their chosen person'}, but ${reporters.length===1?'did not attempt the murder':'none of them attempted the murder'}.`);
    }
    if(!lines.length)lines.push(`${peopleNamed(killers)} failed to complete a murder.`);
  }

  if(!voters.length){
    lines.push('No Innocents voted, so Court caught nobody.');
  }else{
    const caught=people.filter(p=>p.caught&&(results.mode!=='two-player'||killerRole(p.role)));
    const caughtInnocents=caught.filter(p=>!killerRole(p.role));
    const suspected=killers.filter(p=>!p.caught&&p.votes>0);
    const unnoticed=killers.filter(p=>!p.caught&&!(p.votes>0));
    if(caught.length===1){
      const verdict=`Court caught ${caught[0].name}${caughtInnocents.length?', an Innocent':''}.`;
      if(hasMurder&&[...unspotted,...accomplices].includes(caught[0].id))lines[0]=`${lines[0].slice(0,-1)}, but ${verdict}`;
      else lines.push(verdict);
    }else if(caught.length>1){
      lines.push(`${peopleNamed(caught)} tied for the most votes, so Court caught them all.`);
      if(caughtInnocents.length)lines.push(`${peopleNamed(caughtInnocents)} ${caughtInnocents.length===1?'was':'were'} Innocent.`);
    }
    if(suspected.length)lines.push(`${peopleNamed(suspected)} drew suspicion and got away.`);
    if(unnoticed.length){
      if(hasMurder&&unspotted.length===1&&!accomplices.length&&killers.length===1&&!caught.length&&!suspected.length)lines[0]=`${lines[0].slice(0,-1)} and got away without suspicion.`;
      else lines.push(`${peopleNamed(unnoticed)} got away without suspicion.`);
    }
  }
  return {title,hasMurder,body:lines.join(' '),notes};
}
