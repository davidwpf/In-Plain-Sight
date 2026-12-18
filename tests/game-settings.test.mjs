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
for(const [mode,count] of [['open',57],['close',37]])test(mode+' cycles through eligible tasks and signals and preserves questions',()=>{
  const g=game(mode),tasks=new Set(),signals=new Set(),questions=new Set();
  for(let i=0;i<CONTENT.murders.length;i++){
    begin(g);
    assert.equal(publicView(g,'0',now).gameType,mode);
    if(mode==='close'){assert.equal(g.mission.seated,true);assert.equal(g.signal.seated,true);}
    if(i<count)tasks.add(g.mission.id);
    if(i<32)signals.add(g.signal.id);
    if(i<45)questions.add(g.mostLikely.question.id);
  }
  for(const id of ['the-warning','the-countdown','absolutely-not','the-clock'])assert.ok(tasks.has(id),id);
  for(const id of ['the-handover','the-photocopier','the-grand-entrance','the-inspection','the-photographer']){
    assert.equal(tasks.has(id),mode==='open',id);
  }
  assert.equal(tasks.size,count);assert.equal(signals.size,32);assert.equal(questions.size,45);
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
