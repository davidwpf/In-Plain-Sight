import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,applyAction,publicView,openVoting,finishRound,CONTENT} from '../lib/game/engine.mjs';
import {startConfirmedRound} from './confirmed-round.mjs';

const now=100000, first=()=>0;
function game(mode){
  const g=makeGame('ABC234','Settings',{id:'0',name:'Sam'},now,60,mode);
  for(let i=1;i<9;i++)addPlayer(g,{id:String(i),name:'Guest '+i});
  return g;
}
function begin(g,gameType,killerCount=2){
  if(g.round){openVoting(g);finishRound(g,now);}
  startConfirmedRound(g,'0',{type:g.round?'nextRound':'start',gameType,killerCount,round:g.round,expectedFinalRound:null,asFinal:false},now,first);
}
const removedMurderIds=['make-heart','tell-joke','nod-agreement','the-shrug','shake-your-head','join-countdown','air-guitar','the-countdown'];
const removedSignalId='would-you-believe-it';
for(const [mode,count] of [['open',66],['close',42]])test(mode+' cycles through eligible tasks and signals and preserves questions',()=>{
  const g=game(mode),tasks=new Set(),signals=new Set(),questions=new Set();
  for(let i=0;i<CONTENT.murders.length;i++){
    begin(g);
    assert.equal(publicView(g,'0',now).gameType,mode);
    if(mode==='close'){assert.equal(g.mission.seated,true);assert.equal(g.signal.seated,true);}
    if(i<count)tasks.add(g.mission.id);
    if(i<31)signals.add(g.signal.id);
    assert.ok(!removedMurderIds.includes(g.mission.id),g.mission.id);
    assert.notEqual(g.signal.id,removedSignalId);
    if(i<45)questions.add(g.mostLikely.question.id);
  }
  for(const id of ['the-warning','take-a-look-at-this','accusatory-finger','absolutely-not','the-clock','say-hello','say-yes','name-colour','name-animal','what-day-is-it','got-the-time','say-it-again','the-compliment','look-behind'])assert.ok(tasks.has(id),id);
  for(const id of ['the-handover','the-photocopier','the-grand-entrance','the-inspection','the-photographer','take-a-seat','up-you-get','fancy-a-drink','the-shortcut']){
    assert.equal(tasks.has(id),mode==='open',id);
  }
  assert.equal(tasks.size,count);assert.deepEqual(tasks,new Set(CONTENT.murders.filter(task=>mode==='open'||task.seated).map(task=>task.id)));
  assert.equal(signals.size,31);assert.deepEqual(signals,new Set(CONTENT.recognition.filter(signal=>mode==='open'||signal.seated).map(signal=>signal.id)));
  assert.equal(questions.size,45);
});
for(const mode of ['open','close'])test(mode+' preserves an already assigned removed task but excludes it from new deals',()=>{
  let g=game(mode);begin(g,mode);
  const oldTask={id:'make-heart',title:'Make a heart',kind:'action',difficulty:'easy',instruction:'Make a heart shape with your hands while your chosen person is looking at you.',seated:true};
  const oldSignal={id:removedSignalId,prompt:'Say “Would you believe it?”',seated:true};
  g.mission=oldTask;g.signal=oldSignal;g.roundMissionIds=[oldTask.id];
  g.usedTaskIds.murders=[...removedMurderIds,...CONTENT.murders.filter(task=>mode==='open'||task.seated).map(task=>task.id)];
  g.usedTaskIds.recognition=[oldSignal.id,...CONTENT.recognition.map(signal=>signal.id)];
  g=JSON.parse(JSON.stringify(g));
  const killer=g.active.find(id=>g.roles[id]==='traitor');
  assert.deepEqual(publicView(g,killer,now).secret.mission,oldTask);
  assert.deepEqual(publicView(g,killer,now).secret.signal,oldSignal);
  begin(g,mode);
  assert.deepEqual(g.history[0].murderTask,oldTask);assert.deepEqual(g.history[0].recognitionSignal,oldSignal);
  assert.ok(!removedMurderIds.includes(g.mission.id));assert.notEqual(g.signal.id,removedSignalId);
  if(mode==='close'){assert.equal(g.mission.seated,true);assert.equal(g.signal.seated,true);}
});
test('switch settings with the roster check, retaining history and supporting old games',()=>{
  const g=game();delete g.gameType;
  assert.equal(publicView(g,'0',now).gameType,'open');
  begin(g,'close');const id=g.mission.id;
  begin(g,'open');assert.equal(g.mission.id,'hold-object');
  begin(g,'close');assert.notEqual(g.mission.id,id);assert.equal(g.mission.seated,true);
  assert.throws(()=>game('unknown'),/Open Season/);
});
for(const n of [1,2,3])test(n+' Killer seated replacements stay seated even on refill',()=>{
  const g=game('close');begin(g,'close',n);
  const ids=g.active.filter(id=>g.roles[id]==='traitor');
  g.usedTaskIds.murders=CONTENT.murders.filter(t=>t.seated).map(t=>t.id);
  const seen=new Set([g.mission.id]);
  for(let i=0;i<2;i++){
    applyAction(g,ids[0],{type:n===1?'changeMission':'requestMissionChange',missionId:g.mission.id,round:g.round,requestRevision:g.missionChangeRevision},now,first);
    for(const id of ids.slice(1))applyAction(g,id,{type:'respondMissionChange',round:g.round,missionId:g.mission.id,requestId:g.missionChangeRequest.id,accept:true},now,first);
    assert.equal(g.mission.seated,true);seen.add(g.mission.id);
  }
  assert.equal(seen.size,3);
});

for(const mode of ['open','close'])test(mode+' excludes group tasks from two-player draws and redraws',()=>{
  const g=game(mode);
  g.players=g.players.slice(0,2);
  const excluded=['the-accusation','the-photographer','special-delivery','the-handover'];
  const eligible=CONTENT.murders.filter(t=>!excluded.includes(t.id)&&(mode==='open'||t.seated));
  const seen=new Set();
  for(let i=0;i<Math.ceil(eligible.length/3);i++){
    const rng=n=>n-1;
    if(i){openVoting(g);finishRound(g,now);}
    startConfirmedRound(g,'0',{type:i?'nextRound':'start',round:g.round,expectedFinalRound:null,asFinal:false},now,rng);
    const killer=g.active.find(id=>g.roles[id]==='traitor');
    for(let j=0;j<3;j++){
      if(j)applyAction(g,killer,{type:'changeMission',round:g.round,missionId:g.mission.id},now,rng);
      seen.add(g.mission.id);
    }
  }
  assert.deepEqual(seen,new Set(eligible.map(t=>t.id)));
});

test('Round countdown uses hours for long rounds and keeps short timers readable',async()=>{
 const {timeLeft}=await import('../lib/game/display.ts');
 assert.equal(timeLeft(9000000,1000),'2:29:59');
 assert.equal(timeLeft(3600000,0),'1:00:00');
 assert.equal(timeLeft(3600000,1000),'59:59');
 assert.equal(timeLeft(300000,0),'05:00');
 assert.equal(timeLeft(0,1),'00:00');
});
