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
const taskPerformers=(results,attempt)=>attempt.performerIds??((results.rulesVersion??1)<2?attempt.reporterIds??[]:[]);
export const pointsLabel=points=>points>0?`+${points}`:points<0?`−${Math.abs(points)}`:'0';

const murderers=results=>results.murdererIds??results.players.filter(p=>p.killed).map(p=>p.id);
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
  const {subject,past}=resultVoice(player,viewerId),others=caughtOthers(player,results);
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
    const victim=people.find(p=>p.id===results.murderedId||p.murdered);
    const reported=people.find(p=>p.id===player.reportedVictim);
    if(player.killed){
      const action=victim?`${subject} murdered ${victim.name}`:`${subject} carried out the murder`;
      if((results.rulesVersion??1)>=7&&!player.caught)return `${action}. ${caughtStatus(player,results,viewerId)}`;
      return player.caught?`${action}, but ${clauseSubject} were caught.${caughtTie(player,results,viewerId)}`:`${action} and ${past} not caught.${caughtOthers(player,results).length?` ${caughtNames(caughtOthers(player,results))}.`:''}`;
    }
    if(player.accomplice){
      const ids=murderers(results);
      return `${victim?`${subject} helped with the murder of ${victim.name}.`:`${subject} helped with the murder.`}${ids.length?` ${named(results,ids)} completed the task.`:''} ${caughtStatus(player,results,viewerId)}`;
    }
    if(player.submitted&&reported){
      if(player.performed===true||(results.rulesVersion??1)<2){
        const action=killerRole(reported.role)
          ?`${subject} attempted to murder ${reported.name}, who was also a Killer.`
          :`${subject} completed the task on ${reported.name}, but the murder failed because not enough Killers reported the same victim.`;
        return `${action} ${caughtStatus(player,results,viewerId)}`;
      }
      return `${subject} reported ${reported.name} as the victim without completing the task. No murder was confirmed for that report. ${caughtStatus(player,results,viewerId)}`;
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
    }else if(target){
      lines.push(killerRole(target.role)
        ?`${subject} correctly identified ${target.name} as a Killer. ${target.name} ${target.caught?'was caught':'did not receive the most votes and was not caught'}.`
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
  if(!killer&&player.caught&&results.mode!=='two-player'){
    const tied=people.filter(p=>p.caught).length>1;
    add(tied?'Tied for the most votes':'Received the most votes',-1);
  }
  const {subject,object,past,own}=resultVoice(player,viewerId);
  if(!modern&&!killer&&player.murdered&&!correct)add(`${subject} ${past} murdered without identifying a Killer`,-1);
  if(player.penalties?.mistakenAttack)add('Attempted to murder another Killer',player.penalties.mistakenAttack);
  if(player.penalties?.traitorTarget)add('Targeted by another Killer',player.penalties.traitorTarget);
  if(killer&&player.killerRevealCost)add('Revealed the other Killers',-player.killerRevealCost);
  const awareness=player.awareness;
  if(awareness&&!awareness.skipped&&typeof awareness.answer==='boolean'){
    if(Array.isArray(awareness.selectedAttackerIds)&&awareness.answer){
      const selected=awareness.selectedAttackerIds,incorrect=awareness.incorrectAttackerIds;
      if(results.rulesVersion>=12){
        for(const id of awareness.matchedAttackerIds)add(`Spotted a murder attempt by ${named(results,[id])}`,1);
        for(const id of incorrect)add(`${named(results,[id])} did not complete the task on ${object}`,-1);
      }else add(awareness.points===1?`Spotted a murder attempt by ${named(results,selected)}`:incorrect.length===selected.length?`Incorrectly identified ${named(results,incorrect)} as ${incorrect.length===1?'an attacker':'attackers'}`:`Suspected ${named(results,selected)}; ${named(results,incorrect)} did not complete the task on ${object}`,awareness.points);
    }else add(awareness.answer
      ?awareness.taskCompleted?'Spotted a murder attempt':`Suspected an attempt, but nobody completed the task on ${object}`
      :awareness.taskCompleted?'Missed a murder attempt':'Correctly recognised that nobody tried to murder them',awareness.points);
  }
  if(!killer&&player.submitted&&player.accusations){
    const a=player.accusations,lines=[];
    if(a.correct)lines.push({text:`Identified ${a.correct===1?'a Killer':`${a.correct} Killers`}`,points:a.correctPoints});
    if(a.wrong)lines.push({text:`Accused ${a.wrong===1?'an Innocent':`${a.wrong} Innocents`}`,points:a.wrongPoints});
    return [...lines,...extras];
  }
  let base=player.delta-extras.reduce((sum,line)=>sum+line.points,0),text;
  if(killer){
    if(!player.submitted)text='Missed the murder report';
    else if(player.killed)text=player.caught?'Successful murder, but caught':player.suspected?'Successful murder; suspected, but not caught':'Successful murder';
    else if(player.accomplice){
      const clause=own?'you':subject,others=caughtOthers(player,results);
      text=player.caught?`Helped with murder, but ${clause} ${past} caught`
        :player.suspected?`Helped with murder, but ${clause} ${past} suspected`
        :others.length?`Helped with murder, but ${others.length===1?'another Killer was':'other Killers were'} caught`:'Helped with murder';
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
  else text=correct?'Voted for a Killer':'Voted for an Innocent';
  return [{text,points:base},...extras];
}

export function resultDetails(player,results,viewerId=player.id,showVoteCount=true){
  const details=showVoteCount?[`${player.votes} vote${player.votes===1?'':'s'} received`]:[];
  if(results.review?.status==='discarded'&&player.submitted){
    const target=results.players.find(p=>p.id===(killerRole(player.role)?player.reportedVictim:player.votedFor));
    details.push(killerRole(player.role)?`Original murder report: ${target?.name??'No murder'}.`:resultAccusations(player).length>1?`Original votes: ${named(results,resultAccusations(player))}.`:`Original vote: ${target?.name??'No killer this round'}.`);
    if(killerRole(player.role)&&typeof player.performed==='boolean')details.push(`Reported completing the task: ${player.performed?'Yes':'No'}.`);
    if(player.awareness&&!player.awareness.skipped&&typeof player.awareness.answer==='boolean')details.push(Array.isArray(player.awareness.selectedAttackerIds)?`Original suspected attackers: ${player.awareness.selectedAttackerIds.length?named(results,player.awareness.selectedAttackerIds):'Nobody'}.`:`${resultVoice(player,viewerId).subject} suspected a murder attempt: ${player.awareness.answer?'Yes':'No'}.`);
  }
  return details;
}

export function personalResult(player,results){
  if(results.review?.status==='discarded')return 'This round was discarded. Your earlier score is unchanged.';
  const awareness=player.awareness;
  const noticed=awareness&&!awareness.skipped&&typeof awareness.answer==='boolean'&&awareness.taskCompleted
    ?Array.isArray(awareness.selectedAttackerIds)?results.rulesVersion>=12&&awareness.matchedAttackerIds?.length?' You spotted a murder attempt.':awareness.points===1?' You correctly identified an attacker.':awareness.answer?' Your suspected attackers included an incorrect name.':' You did not spot the attempt on your life.':awareness.answer?' You spotted the attempt on your life.':' You did not spot the attempt on your life.':'';
  if(player.murdered){
    const ids=murderers(results);
    return (ids.length?`You were murdered by ${named(results,ids)}.`:'You were murdered this round.')+noticed;
  }
  if(player.attempted){
    const attempt=results.attempts?.find(a=>a.targetId===player.id);
    const ids=player.attemptedBy??(attempt?taskPerformers(results,attempt):[]);
    if(!ids.length)return 'You were named in a murder report, but nobody confirmed completing the task on you.';
    if(killerRole(player.role))return `${named(results,ids)} tried to murder you, a fellow Killer.`;
    return `${named(results,ids)} completed the task on you, but the murder failed because not enough Killers reported the same victim.${noticed}`;
  }
  return '';
}

// Describe only the actions and outcomes recorded for this round.
export function roundSummary(results){
  if(results.review?.status==='discarded')return {headline:'',body:'This round was discarded. No points or penalties count.',notes:[],court:'The Game Master can start a new round when everyone is ready.'};
  const people=results.players??[],killers=people.filter(p=>killerRole(p.role)),innocents=people.filter(p=>!killerRole(p.role));
  const victim=people.find(p=>p.id===results.murderedId||p.murdered),performers=murderers(results);
  const accomplices=results.accompliceIds??killers.filter(p=>p.accomplice).map(p=>p.id);
  const attempts=results.attempts??[],lines=[],covered=new Set();
  if(victim){
    lines.push(performers.length?`${victim.name} was murdered by ${named(results,performers)}.`:`${victim.name} was murdered.`);
    if(accomplices.length)lines.push(`${named(results,accomplices)} ${accomplices.length===1?'was an accomplice':'were accomplices'}.`);
  }
  const majority=Math.floor(killers.length/2)+1;
  const uncoordinated=!victim&&killers.length>1&&attempts.some(attempt=>{
    const target=people.find(p=>p.id===attempt.targetId);
    return target&&!killerRole(target.role)&&taskPerformers(results,attempt).length>0&&(attempt.reporterIds?.length??0)<majority;
  });
  if(uncoordinated)lines.push('The murder failed because the Killers did not work together.');
  for(const attempt of attempts){
    const performed=taskPerformers(results,attempt),actors=performed.length?performed:attempt.reporterIds??[];
    if(!actors.length)continue;
    // Naming a victim alone is not an attempt. In a failed team murder,
    // describe actual attempts first, then identify who did not help.
    if(uncoordinated&&!performed.length)continue;
    for(const id of uncoordinated?performed:attempt.reporterIds??actors)covered.add(id);
    const target=people.find(p=>p.id===attempt.targetId);
    if(killerRole(target?.role))lines.push(`${named(results,actors)} ${performed.length?'tried':'failed'} to murder ${target.name}, a fellow Killer.`);
    else lines.push(`${named(results,actors)} ${performed.length?'attempted':'failed'} to murder ${target?.name??'their chosen person'}.`);
  }
  if(!victim&&killers.length){
    const others=killers.filter(p=>!covered.has(p.id));
    if(others.length){
      const names=joined(others.map(p=>p.name));
      if(uncoordinated&&lines.length===2)lines[1]=`${lines[1].slice(0,-1)}, but ${names} did not help.`;
      else lines.push(`${names} ${uncoordinated?'did not help':'failed to murder any Innocents'}.`);
    }
  }
  if(!killers.length)lines.push(people.length===2?'Both players were Innocent.':'Everyone was Innocent.');
  const court=[];
  if(!innocents.some(p=>p.submitted))court.push('No Innocents voted.');
  if(!killers.length){
    if(innocents.some(p=>p.submitted))court.push(people.length===2&&innocents.every(p=>p.noKiller)?'Both players correctly chose No killer this round.':'There was no Killer this round.');
  }else{
    const caught=killers.filter(p=>p.caught),suspected=killers.filter(p=>!p.caught&&p.votes>0),unnoticed=killers.filter(p=>!p.caught&&!(p.votes>0));
    if(caught.length)court.push(`Court caught ${joined(caught.map(p=>p.name))}.`);
    if(results.mode!=='two-player'){
      const wronglyCaught=innocents.filter(p=>p.caught);
      if(wronglyCaught.length)court.push(`Court caught ${joined(wronglyCaught.map(p=>p.name))}, ${wronglyCaught.length===1?'an Innocent':'who were Innocents'}.`);
    }
    if(suspected.length)court.push(`${joined(suspected.map(p=>p.name))} ${suspected.length===1?'was':'were'} suspected, but got away.`);
    if(unnoticed.length)court.push(`${joined(unnoticed.map(p=>p.name))} got away without suspicion.`);
  }
  return {headline:'',body:lines.join(' '),notes:[],court:court.join(' ')};
}
