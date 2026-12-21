import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,applyAction,finishRound,publicView,tick,LAST_ORIGINAL_SCALE_VERSION} from '../lib/game/engine.mjs';
import {gameStandings} from '../lib/game/standings.mjs';
import {scoreBreakdown,personalResult,resultOutcome} from '../lib/game/presentation.mjs';
const now=1800000000000;
function game(count=9,killers){
 const g=makeGame('ABC234','Named attackers',{id:'p0',name:'Alice'},now);
 for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:['Alice','Ben','Charlie','Sam','Grace','Jamie','Isla','Harper','Robin'][i]??`Player ${i}`});
 startRound(g,now,n=>n-1,killers);g.roundRulesVersion=11;openVoting(g);return g;
}
const vote=(g,id,targets,attackers)=>applyAction(g,id,{type:'ballot',round:g.round,...(g.traitorCount>1?{targets}:{target:targets[0]??null}),suspectedAttackerIds:attackers},now);
const report=(g,id,target,performed=true)=>applyAction(g,id,{type:'ballot',round:g.round,target,performed:target?performed:false},now);
const finish=g=>{finishRound(g,now);return g.results;};
const person=(g,id)=>g.results.players.find(p=>p.id===id);
function checkTotals(g){for(const p of g.results.players)for(const viewer of [p.id,'somebody else'])assert.equal(scoreBreakdown(p,g.results,viewer).reduce((sum,line)=>sum+line.points,0),p.delta);}

for(const count of [3,6,9])for(const killerCount of [1,2,3].filter(n=>n<=(count===3?1:count===6?2:3))){
 for(const answer of ['right','wrong','nobody'])for(const attacked of [true,false])test(`${count} players, ${killerCount} Killers: ${answer}, actual task=${attacked}`,()=>{
  const g=game(count,killerCount),victim=`p${killerCount}`,wrong=`p${killerCount+1}`;
  for(let i=0;i<killerCount;i++)report(g,`p${i}`,attacked?victim:null,i===0);
  const suspect=answer==='wrong'?wrong:'p0';vote(g,victim,[suspect],answer==='nobody'?[]:[suspect]);finish(g);
  const a=person(g,victim).awareness;
  assert.equal(a.points,answer==='nobody'?(attacked?-1:0):answer==='right'&&attacked?1:-1);
  assert.equal(a.taskCompleted,attacked);assert.deepEqual(a.selectedAttackerIds,answer==='nobody'?[]:[suspect]);
  assert.equal(gameStandings(g.players,g.history).find(p=>p.id===victim).attemptsSpotted,a.points===1?1:0);checkTotals(g);
 });
}

for(const named of ['p1','p4'])test(`unrelated attack gives no bonus when suspected attacker is ${named==='p1'?'another Killer':'an Innocent'}`,()=>{
 const g=game();report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p3',false);
 vote(g,'p3',[named],[named]);finish(g);
 assert.equal(person(g,'p3').murdered,true);assert.equal(person(g,'p3').awareness.points,-1);
 assert.deepEqual(person(g,'p3').awareness.matchedAttackerIds,[]);
 assert.doesNotMatch(personalResult(person(g,'p3'),g.results),/correctly identified an attacker|spotted the attempt/);
 checkTotals(g);
});
for(const selected of [['p0'],['p1'],['p0','p1'],['p0','p1','p2']])test(`naming real attackers ${selected.join(',')} earns exactly one point`,()=>{
 const g=game();for(const id of ['p0','p1','p2'])report(g,id,'p3');
 vote(g,'p3',['p0','p1','p2'],selected);finish(g);
 assert.equal(person(g,'p3').awareness.points,1);assert.deepEqual(person(g,'p3').awareness.matchedAttackerIds,selected);
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p3').attemptsSpotted,1);checkTotals(g);
});
for(const selected of [['p0','p1'],['p1'],['p0','p1','p4']])test(`including a non-performer or Innocent loses one point: ${selected}`,()=>{
 const g=game();report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p3',false);
 vote(g,'p3',['p0','p1','p4'],selected);finish(g);
 assert.equal(person(g,'p3').awareness.points,-1);assert.ok(person(g,'p3').awareness.incorrectAttackerIds.length);
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p3').attemptsSpotted,0);checkTotals(g);
});
test('a real minority attacker counts even when the coordinated murder fails',()=>{
 const g=game();report(g,'p0','p3');report(g,'p1','p4');report(g,'p2','p5');vote(g,'p3',['p0'],['p0']);finish(g);
 assert.equal(g.results.murderedId,null);assert.equal(person(g,'p3').attempted,true);assert.equal(person(g,'p3').awareness.points,1);checkTotals(g);
});
test('a name-only report does not count as an attack',()=>{
 const g=game();report(g,'p0','p3',false);report(g,'p1','p3',false);report(g,'p2','p3',false);
 vote(g,'p3',['p0'],['p0']);finish(g);assert.equal(person(g,'p3').awareness.points,-1);assert.equal(person(g,'p3').awareness.taskCompleted,false);checkTotals(g);
});
test('Nobody loses one when the actual attacker is outside the accusation list',()=>{
 const g=game();report(g,'p0','p3');vote(g,'p3',['p4'],[]);finish(g);
 assert.equal(person(g,'p3').awareness.points,-1);assert.deepEqual(person(g,'p3').awareness.selectedAttackerIds,[]);checkTotals(g);
});
test('missing the ballot adds no extra awareness penalty and earns no award',()=>{
 const g=game();report(g,'p0','p3');finish(g);
 assert.equal(person(g,'p3').delta,-2);assert.equal(person(g,'p3').awareness.answer,null);assert.equal(person(g,'p3').awareness.points,0);
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p3').attemptsSpotted,0);checkTotals(g);
});

for(const invalid of [undefined,null,true,false,0,'p0',{},['p0','p0'],['p1'],['p3'],['late'],[null]])test(`invalid named answer is rejected without locking or starting the timer: ${JSON.stringify(invalid)}`,()=>{
 const g=game();addPlayer(g,{id:'late',name:'Late'});const before=JSON.stringify(g);
 assert.throws(()=>vote(g,'p3',['p0'],invalid),/Choose/);assert.equal(JSON.stringify(g),before);
});
test('a legacy Yes requires exactly one suspect, and explicit names cannot contradict the boolean',()=>{
 const g=game(),before=JSON.stringify(g);
 assert.throws(()=>applyAction(g,'p3',{type:'ballot',targets:['p0','p1'],suspectedAttempt:true},now),/Choose/);
 assert.throws(()=>applyAction(g,'p3',{type:'ballot',targets:['p0'],suspectedAttackerIds:['p0'],suspectedAttempt:false},now),/consistent/);
 assert.throws(()=>applyAction(g,'p3',{type:'ballot',targets:['p0'],suspectedAttackerIds:[],suspectedAttempt:true},now),/consistent/);
 assert.equal(JSON.stringify(g),before);
 applyAction(g,'p3',{type:'ballot',targets:['p0'],suspectedAttempt:true},now);assert.deepEqual(g.ballots.p3.suspectedAttackerIds,['p0']);
 applyAction(g,'p4',{type:'ballot',targets:['p0','p1'],suspectedAttempt:false},now);assert.deepEqual(g.ballots.p4.suspectedAttackerIds,[]);
});
for(const role of ['traitor','faithful'])test(`validation accepts an accused ${role} without revealing whether they performed a task`,()=>{
 const g=game();vote(g,'p3',[role==='traitor'?'p0':'p4'],[role==='traitor'?'p0':'p4']);
 assert.equal(g.phase,'voting');assert.equal(publicView(g,'p3',now).results,null);assert.equal(publicView(g,'p3',now).me.score,0);
});
test('Killers cannot answer the attacker question',()=>{
 const g=game(),before=JSON.stringify(g);assert.throws(()=>applyAction(g,'p0',{type:'ballot',target:'p3',performed:true,suspectedAttackerIds:[]},now),/Only Innocents/);assert.equal(JSON.stringify(g),before);
});
test('locked answers survive persistence and remain private to their owner',()=>{
 let g=game();vote(g,'p3',['p0','p1'],['p0']);g=JSON.parse(JSON.stringify(g));
 const own=publicView(g,'p3',now).myBallot;assert.deepEqual(own.suspectedAttackerIds,['p0']);assert.equal(own.suspectedAttempt,true);
 assert.throws(()=>vote(g,'p3',['p1'],[]),/locked/);
 for(const id of g.active.filter(id=>id!=='p3')){
  const view=publicView(g,id,now);assert.equal(view.myBallot,null);assert.equal(view.results,null);
  assert.equal(view.ballots,undefined);assert.ok(view.players.every(p=>p.suspectedAttackerIds===undefined&&p.awareness===undefined));
 }
});
test('actual attacks are resolved from final reports irrespective of submission order',()=>{
 for(const innocentFirst of [true,false]){
  const g=game();if(innocentFirst)vote(g,'p3',['p0'],['p0']);
  report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p3',false);
  if(!innocentFirst)vote(g,'p3',['p0'],['p0']);finish(g);assert.equal(person(g,'p3').awareness.points,1);checkTotals(g);
 }
});
test('deadline, pause, stale-round and late-player rules also apply to named attackers',()=>{
 const g=game();addPlayer(g,{id:'late',name:'Late'});
 assert.throws(()=>vote(g,'late',['p0'],['p0']),/next round/);
 applyAction(g,'p0',{type:'pause'},now);assert.throws(()=>vote(g,'p3',['p0'],['p0']),/paused/);applyAction(g,'p0',{type:'resume'},now);
 assert.throws(()=>applyAction(g,'p3',{type:'ballot',round:0,targets:['p0'],suspectedAttackerIds:['p0']},now),/moved on/);
 report(g,'p0','p3');report(g,'p1','p3',false);report(g,'p2','p3',false);vote(g,'p3',['p0'],['p0']);assert.equal(g.voteDeadline,null);
 vote(g,'p4',['p0'],[]);assert.equal(g.voteDeadline,now+300000);tick(g,g.voteDeadline);
 assert.equal(g.phase,'results');assert.equal(person(g,'p3').awareness.points,1);assert.equal(person(g,'p5').awareness.points,0);checkTotals(g);
});
test('two-player accusing and No killer use the correct simplified forms',()=>{
 const g=game(2);report(g,'p0','p1');vote(g,'p1',['p0'],['p0']);assert.equal(person(g,'p1').awareness.points,1);
 const other=game(2);report(other,'p0','p1');vote(other,'p1',[],[]);
 assert.equal(person(other,'p1').awareness.skipped,true);assert.equal(person(other,'p1').awareness.points,0);
 const invalid=game(2);assert.throws(()=>vote(invalid,'p1',[],['p0']),/No killer/);checkTotals(g);checkTotals(other);
});
for(const version of [4,5,6,7,8,9,10])test(`saved version ${version} preserves the previous Yes/No scoring, wording and awards`,()=>{
 const g=game(6);g.roundRulesVersion=version;report(g,'p0','p2');report(g,'p1','p2',false);
 applyAction(g,'p2',{type:'ballot',target:'p3',suspectedAttempt:true},now);finish(g);
 assert.deepEqual(person(g,'p2').awareness,{answer:true,taskCompleted:true,points:1});assert.match(person(g,'p2').reason,/Spotted a murder attempt/);
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p2').attemptsSpotted,1);
 const saved=JSON.stringify(g.results);applyAction(g,'p0',{type:'nextRound',round:g.round,expectedFinalRound:null,asFinal:false},now,n=>n-1);
 assert.equal(g.roundRulesVersion,LAST_ORIGINAL_SCALE_VERSION);assert.equal(JSON.stringify(g.history[0]),saved);assert.deepEqual(g.ballots,{});
});
test('discarding a round reverses all scores and removes the named-attacker award',()=>{
 const g=game(6);report(g,'p0','p2');report(g,'p1','p2',false);vote(g,'p2',['p0'],['p0']);finish(g);
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p2').attemptsSpotted,1);
 applyAction(g,'p2',{type:'openDispute',round:g.round},now);
 for(let i=0;i<4;i++)applyAction(g,`p${i}`,{type:'disputeVote',round:g.round,choice:'discard'},now);
 assert.equal(g.results.review.status,'discarded');assert.ok(g.players.every(p=>p.score===0));
 assert.equal(gameStandings(g.players,g.history).find(p=>p.id==='p2').attemptsSpotted,0);
 assert.deepEqual(person(g,'p2').awareness.selectedAttackerIds,['p0']);checkTotals(g);
});
test('a spotted Killer’s result describes the task and verdict in both views',()=>{
 const g=game(3);report(g,'p0','p1');vote(g,'p1',['p0'],['p0']);vote(g,'p2',['p0'],[]);
 assert.equal(resultOutcome(person(g,'p0'),g.results),'You attempted to murder Ben, who spotted the attempt. You were caught.');
 assert.equal(resultOutcome(person(g,'p0'),g.results,'p2'),'Alice attempted to murder Ben, who spotted the attempt. Alice was caught.');checkTotals(g);
});
