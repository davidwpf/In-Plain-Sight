import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,applyAction,finishRound,publicView,correctAccusationPoints,ROUND_RULES_VERSION,LAST_ORIGINAL_SCALE_VERSION} from '../lib/game/engine.mjs';
import {scoreBreakdown} from '../lib/game/presentation.mjs';

const now=1800000000000;
function game(count=6,version=ROUND_RULES_VERSION){
  const g=makeGame('ABC234','Innocent points',{id:'p0',name:'Alex'},now);
  for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});
  startRound(g,now,n=>n-1);g.roundRulesVersion=version;return g;
}
const result=(g,id)=>g.results.players.find(p=>p.id===id);
const accuse=(g,id,target,answer=false)=>applyAction(g,id,{type:'ballot',target,suspectedAttempt:answer},now);
function finish(g){if(g.phase==='voting')finishRound(g,now);}

test('role-card and full-rules point values use the saved round version',()=>{
  assert.equal(correctAccusationPoints(),6);
  for(let version=1;version<=7;version++)assert.equal(correctAccusationPoints(version),4);
  assert.equal(correctAccusationPoints(8),3);
});
for(const count of [2,3,6,10,30])test(`a correct accusation earns the expected points in a new ${count}-player round`,()=>{
  const g=game(count),innocent=g.active.find(id=>g.roles[id]==='faithful'),killer=g.active.find(id=>g.roles[id]==='traitor');
  openVoting(g);accuse(g,innocent,killer);finish(g);
  const points=count===2?4:6;
  assert.equal(result(g,innocent).delta,points);assert.equal(result(g,innocent).score,points);
  assert.ok(result(g,innocent).reason.includes(`(+${points})`));
  assert.equal(scoreBreakdown(result(g,innocent),g.results)[0].points,points);
});
for(const version of [2,3,4,5,6,7])test(`an already-started version ${version} round still earns +4`,()=>{
  const g=game(6,version);applyAction(g,'p0',{type:'roundtable'},now);
  applyAction(g,'p2',{type:'ballot',target:'p0',...(version>=4?{suspectedAttempt:false}:{})},now);finish(g);
  assert.equal(g.results.rulesVersion,version);assert.equal(result(g,'p2').delta,4);
  const saved=structuredClone(g.results),scores=g.players.map(p=>p.score);
  applyAction(g,'p0',{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false},now+1,n=>n-1);
  assert.equal(g.roundRulesVersion,LAST_ORIGINAL_SCALE_VERSION);assert.deepEqual(g.history[0],saved);assert.deepEqual(g.players.map(p=>p.score),scores);
  openVoting(g);const innocent=g.active.find(id=>g.roles[id]==='faithful'),killer=g.active.find(id=>g.roles[id]==='traitor');
  accuse(g,innocent,killer);finish(g);assert.equal(result(g,innocent).delta,3);
  assert.deepEqual(g.history[0],saved);
});
test('a version 7 Court already accepting answers finishes with its original +4 score',()=>{
  const g=game(6,7);openVoting(g);accuse(g,'p2','p0');
  const saved=JSON.parse(JSON.stringify(g));applyAction(saved,'p0',{type:'finishVoting'},now);
  assert.equal(result(saved,'p2').delta,4);assert.equal(publicView(saved,'p2',now).results.rulesVersion,7);
});
test('a correct accusation and spotted attempt total +9, and discarded points are reversed once',()=>{
  const g=game();openVoting(g);
  for(const [id,performed] of [['p0',true],['p1',false]])applyAction(g,id,{type:'ballot',target:performed?'p2':null,performed},now);
  accuse(g,'p2','p0',true);finish(g);
  const p=result(g,'p2');assert.equal(p.delta,9);assert.equal(p.awareness.points,3);
  assert.deepEqual(scoreBreakdown(p,g.results).map(line=>line.points),[6,3]);
  const saved=structuredClone(g.results);publicView(g,'p2',now);assert.deepEqual(g.results,saved);
  applyAction(g,'p0',{type:'openDispute',round:1},now+1);
  for(let i=0;i<4;i++)applyAction(g,`p${i}`,{type:'disputeVote',round:1,choice:'discard'},now+2);
  assert.ok(g.players.every(player=>player.score===0));assert.equal(result(g,'p2').originalDelta,9);
});
