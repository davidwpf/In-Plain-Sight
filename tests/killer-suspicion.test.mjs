import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,applyAction,finishRound,publicView,ROUND_RULES_VERSION} from '../lib/game/engine.mjs';
import {scoreBreakdown,resultOutcome} from '../lib/game/presentation.mjs';

const now=1800000000000;
function game(count=8,version=ROUND_RULES_VERSION){
  const g=makeGame('ABC234','Suspected Killers',{id:'p0',name:'Alex'},now);
  for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});
  startRound(g,now,n=>n-1);g.roundRulesVersion=version;openVoting(g);return g;
}
const report=(g,id,target,performed=true)=>applyAction(g,id,{type:'ballot',target,performed},now);
const vote=(g,id,target)=>applyAction(g,id,{type:'ballot',target,suspectedAttempt:false},now);
const result=(g,id)=>g.results.players.find(p=>p.id===id);
const finish=g=>{if(g.phase==='voting')finishRound(g,now);return g.results;};
const sum=lines=>lines.reduce((total,line)=>total+line.points,0);
function assertPresentation(g){
  const saved=JSON.stringify(g.results);
  for(const p of g.results.players){
    assert.equal(sum(scoreBreakdown(p,g.results)),p.delta);
    assert.equal(sum(scoreBreakdown(p,g.results,'another viewer')),p.delta);
    assert.doesNotMatch(JSON.stringify([scoreBreakdown(p,g.results),resultOutcome(p,g.results)]),/\u2014|\b(?:wasn|weren|didn|don|can)['’]t\b/i);
  }
  assert.equal(JSON.stringify(g.results),saved);
}

const outcomes=[
  ['unnoticed, no Killer caught',['p7'],6,2,false,false],
  ['unnoticed, another Killer caught',['p1'],4,0,false,false],
  ['suspected, another Killer caught',['p0','p1','p1'],2,0,false,true],
  ['suspected, an Innocent caught',['p0','p7','p7'],2,0,false,true],
  ['caught',['p0','p0','p1'],1,-1,true,false],
  ['tied with another Killer',['p0','p1'],1,-1,true,false],
  ['tied with an Innocent',['p0','p7'],1,-1,true,false],
  ['no Innocents vote',[],4,0,false,false],
];
for(const count of [6,8])for(const didTask of [true,false])for(const [label,targets,did,didNot,caught,suspected] of outcomes){
  test(`${count} players: ${label}; personally performed=${didTask}`,()=>{
    const g=game(count),victim='p2',innocent=`p${count-1}`;
    report(g,'p0',victim,didTask);report(g,'p1',victim,true);
    targets.forEach((target,i)=>vote(g,`p${i+2}`,target==='p7'?innocent:target));
    finish(g);const p=result(g,'p0');
    assert.equal(g.results.murderedId,victim);assert.equal(p.delta,didTask?did:didNot);
    assert.equal(p.caught,caught);assert.equal(p.suspected,suspected);assert.equal(p.score,p.delta);
    if(suspected){
      assert.match(resultOutcome(p,g.results),/suspected, but not caught/);
      assert.match(scoreBreakdown(p,g.results)[0].text,didTask?/suspected, but not caught/:/^Helped with murder, but you were suspected$/);
      assert.ok(!scoreBreakdown(p,g.results).some(line=>line.text.includes('Team bonus')));
    }
    assertPresentation(g);
  });
}

const splits=[
  ['three, one, zero',['p0','p0','p0','p1'],['caught','suspected','unnoticed']],
  ['two, two, one',['p0','p0','p1','p1','p2'],['caught','caught','suspected']],
  ['two, two, two',['p0','p0','p1','p1','p2','p2'],['caught','caught','caught']],
  ['all below an Innocent',['p0','p1','p2','p9','p9'],['suspected','suspected','suspected']],
];
for(let mask=1;mask<8;mask++)for(const [label,targets,statuses] of splits){
  test(`three Killers, split ${label}, performers mask ${mask}`,()=>{
    const g=game(10);
    for(let i=0;i<3;i++)report(g,`p${i}`,'p3',!!(mask&(1<<i)));
    targets.forEach((target,i)=>vote(g,`p${i+3}`,target));finish(g);
    for(let i=0;i<3;i++){
      const p=result(g,`p${i}`),did=!!(mask&(1<<i));
      const points={caught:did?1:-1,suspected:did?2:0,unnoticed:did?4:0};
      assert.equal(p.delta,points[statuses[i]]);
      assert.equal(p.caught,statuses[i]==='caught');assert.equal(p.suspected,statuses[i]==='suspected');
    }
    assertPresentation(g);
  });
}

for(const status of ['unnoticed','suspected','caught'])test(`failed murder keeps its existing score when ${status}`,()=>{
  const g=game();report(g,'p0','p2');report(g,'p1','p3',false);
  if(status!=='unnoticed')vote(g,'p2','p0');
  if(status==='suspected'){vote(g,'p3','p7');vote(g,'p4','p7');}
  finish(g);assert.equal(g.results.murderedId,null);
  assert.equal(result(g,'p0').delta,status==='caught'?-2:0);
  assert.equal(result(g,'p0').suspected,status==='suspected');assertPresentation(g);
});
test('a minority murderer does not get successful-murder points for a different victim',()=>{
  const g=game(10);report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p4');
  vote(g,'p3','p2');vote(g,'p4','p0');vote(g,'p5','p0');finish(g);
  assert.equal(g.results.murderedId,'p3');assert.equal(result(g,'p2').suspected,true);
  assert.equal(result(g,'p2').delta,0);assertPresentation(g);
});
test('missing reports keep the single missed-report penalty, even when suspected',()=>{
  const g=game();vote(g,'p2','p0');vote(g,'p3','p7');vote(g,'p4','p7');finish(g);
  assert.equal(result(g,'p0').suspected,true);assert.equal(result(g,'p0').delta,-2);assertPresentation(g);
});
test('mistaken-target penalties still add to the suspected murderer score',()=>{
  const g=game(10);report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p0');
  vote(g,'p3','p0');vote(g,'p4','p9');vote(g,'p5','p9');finish(g);
  assert.equal(result(g,'p0').delta,1);assert.equal(result(g,'p0').penalties.traitorTarget,-1);
  assert.equal(result(g,'p2').delta,-2);assert.equal(result(g,'p2').penalties.mistakenAttack,-2);
  assertPresentation(g);
});
test('suspicion is only public after Court results, and a correct accusation earns +3',()=>{
  const g=game();report(g,'p0','p2');report(g,'p1','p2',false);
  vote(g,'p3','p0');vote(g,'p4','p7');vote(g,'p5','p7');
  for(const id of g.active){
    const v=publicView(g,id,now);assert.equal(v.results,null);
    assert.ok(v.players.every(p=>p.role===undefined&&p.suspected===undefined&&p.votes===undefined));
  }
  finish(g);assert.equal(result(g,'p3').delta,3);assert.equal(result(g,'p0').suspected,true);
  assert.equal(publicView(g,'p3',now).results.players.find(p=>p.id==='p0').delta,2);
});
test('two-player murder scores remain +6 for No killer, +1 for caught, and +4 for no vote',()=>{
  for(const target of [null,'p0',undefined]){
    const g=game(2);report(g,'p0','p1');if(target!==undefined)vote(g,'p1',target);finish(g);
    assert.equal(result(g,'p0').delta,target===undefined?4:target===null?6:1);
    assert.equal(result(g,'p0').suspected,false);assertPresentation(g);
  }
});
test('a solo Killer can be suspected without being caught in a group round',()=>{
  const g=game(5);report(g,'p0','p1');vote(g,'p1','p0');vote(g,'p2','p4');vote(g,'p3','p4');finish(g);
  assert.equal(result(g,'p0').suspected,true);assert.equal(result(g,'p0').caught,false);
  assert.equal(result(g,'p0').delta,2);assertPresentation(g);
});
test('an unnoticed murderer keeps the team bonus when a teammate is only suspected',()=>{
  const g=game();report(g,'p0','p2');report(g,'p1','p2',false);
  vote(g,'p2','p1');vote(g,'p3','p7');vote(g,'p4','p7');finish(g);
  assert.equal(result(g,'p0').delta,6);assert.equal(result(g,'p0').suspected,false);
  assert.equal(result(g,'p1').delta,0);assert.equal(result(g,'p1').suspected,true);assertPresentation(g);
});
test('current version 6 rounds and saved histories keep their original scoring',()=>{
  const g=game(8,6);report(g,'p0','p2');report(g,'p1','p2',false);
  vote(g,'p3','p0');vote(g,'p4','p7');vote(g,'p5','p7');finish(g);
  assert.equal(result(g,'p0').delta,6);assert.equal(result(g,'p0').suspected,undefined);
  assertPresentation(g);const saved=structuredClone(g.results),scores=g.players.map(p=>p.score);
  applyAction(g,'p0',{type:'nextRound',round:g.round,expectedFinalRound:null,asFinal:false},now+1,n=>n-1);
  assert.equal(g.roundRulesVersion,ROUND_RULES_VERSION);assert.deepEqual(g.history[0],saved);assert.deepEqual(g.players.map(p=>p.score),scores);
});
test('version 6 caught accomplices retain zero rather than the new minus one',()=>{
  const g=game(8,6);report(g,'p0','p2');report(g,'p1','p2',false);vote(g,'p3','p1');finish(g);
  assert.equal(result(g,'p1').delta,0);assertPresentation(g);
});
test('reconnecting does not rescore results and discarding reverses the new scores exactly once',()=>{
  let g=game();report(g,'p0','p2');report(g,'p1','p2',false);
  vote(g,'p3','p0');vote(g,'p4','p7');vote(g,'p5','p7');finish(g);
  const scores=g.players.map(p=>p.score),saved=structuredClone(g.results);
  g=JSON.parse(JSON.stringify(g));
  for(const id of g.active){publicView(g,id,now);assert.deepEqual(g.results,saved);assert.deepEqual(g.players.map(p=>p.score),scores);}
  applyAction(g,'p0',{type:'openDispute',round:g.round},now+1);
  for(let i=0;i<5;i++)applyAction(g,`p${i}`,{type:'disputeVote',round:g.round,choice:'discard'},now+2);
  assert.ok(g.players.every(p=>p.score===0));assert.ok(g.results.players.every(p=>p.delta===0));
  assertPresentation(g);
});
