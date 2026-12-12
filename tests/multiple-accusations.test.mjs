import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,applyAction,finishRound,publicView,VOTE_MS} from '../lib/game/engine.mjs';
import {scoreBreakdown,resultOutcome,roundSummary} from '../lib/game/presentation.mjs';
import {gameStandings} from '../lib/game/standings.mjs';
const now=1800000000000;
function game(count=9,killers=3,version=9){
 const g=makeGame('ABC234','Multiple accusations',{id:'p0',name:'Alex'},now);
 for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});
 startRound(g,now,n=>n-1,killers);g.roundRulesVersion=version;openVoting(g);return g;
}
const cast=(g,id,targets,answer=false)=>applyAction(g,id,{type:'ballot',round:g.round,targets,suspectedAttempt:answer},now);
const p=(g,id)=>g.results.players.find(player=>player.id===id);
const finish=g=>{if(g.phase==='voting')finishRound(g,now);};
for(const [count,killers] of [[6,2],[8,2],[9,3],[15,3],[30,3]]){
 for(let correct=0;correct<=killers;correct++)for(let wrong=0;wrong<=killers-correct;wrong++)if(correct+wrong){
  test(`${count} players, ${killers} Killers: ${correct} correct and ${wrong} wrong accusations`,()=>{
   const g=game(count,killers),actor=`p${killers}`,targets=[...g.active.slice(0,correct),...g.active.slice(killers+1,killers+1+wrong)];
   cast(g,actor,targets);assert.equal(g.voteDeadline,null);assert.equal(publicView(g,actor,now).submittedCount,1);
   finish(g);const expected=(correct?correct+2:0)-wrong*2,result=p(g,actor);
   assert.equal(result.delta,expected);assert.equal(result.score,expected);assert.deepEqual(result.votedForIds,targets);
   assert.equal(result.accusations.correct,correct);assert.equal(result.accusations.wrong,wrong);
   assert.equal(scoreBreakdown(result,g.results).reduce((sum,line)=>sum+line.points,0),expected);
   assert.equal(gameStandings(g.players,g.history).find(player=>player.id===actor).correctAccusations,correct);
   for(const player of g.results.players)assert.equal(player.votes,targets.includes(player.id)?1:0);
   assert.deepEqual(g.results,JSON.parse(JSON.stringify(g.results)));
  });
 }
}
test('the order of selections never changes points, tally or caught status',()=>{
 const outcomes=[];
 for(const targets of [['p0','p1','p4'],['p4','p0','p1'],['p1','p4','p0']]){
  const g=game();cast(g,'p3',targets);finish(g);
  outcomes.push(g.results.players.map(player=>({id:player.id,delta:player.delta,votes:player.votes,caught:player.caught})));
 }
 assert.deepEqual(outcomes[0],outcomes[1]);assert.deepEqual(outcomes[1],outcomes[2]);
});
test('each accusation is counted once and split votes keep the existing caught and suspected rules',()=>{
 const g=game();cast(g,'p3',['p0','p1','p2']);cast(g,'p4',['p0','p1']);cast(g,'p5',['p0']);finish(g);
 assert.deepEqual(['p0','p1','p2'].map(id=>p(g,id).votes),[3,2,1]);
 assert.deepEqual(['p0','p1','p2'].map(id=>p(g,id).caught),[true,false,false]);
 assert.deepEqual(['p0','p1','p2'].map(id=>p(g,id).suspected),[false,true,true]);
 assert.match(roundSummary(g.results).court,/Alex.*caught|Court caught Alex/);
});
test('a positive tie can catch several Killers; untouched players are never caught',()=>{
 const g=game();cast(g,'p3',['p0','p1']);cast(g,'p4',['p0','p1']);finish(g);
 assert.equal(p(g,'p0').caught,true);assert.equal(p(g,'p1').caught,true);assert.equal(p(g,'p2').caught,false);
});
for(const targets of [[],['p0','p0'],['p0','p1','p2','p4'],['p3'],['missing'],[null],['p0',3],null,'p0'])test(`invalid multi-accusation list is rejected without a partial submission: ${JSON.stringify(targets)}`,()=>{
 const g=game(),before=structuredClone(g);assert.throws(()=>cast(g,'p3',targets));assert.deepEqual(g,before);
});
test('a late arrival is not an eligible suspect or voter in the current round',()=>{
 const g=game();addPlayer(g,{id:'late',name:'Taylor'});
 assert.throws(()=>cast(g,'p3',['late']),/taking part/);assert.throws(()=>cast(g,'late',['p0']),/next round/);
 assert.deepEqual(g.ballots,{});
});
test('a Killer cannot use the multi-accusation ballot and an Innocent cannot submit competing target fields',()=>{
 const g=game();assert.throws(()=>cast(g,'p0',['p3']),/one choice/);
 assert.throws(()=>applyAction(g,'p3',{type:'ballot',target:'p0',targets:['p0','p1'],suspectedAttempt:false},now),/one set/);
 assert.deepEqual(g.ballots,{});
});
test('a locked array is copied, private and stable across reconnection',()=>{
 const g=game(),targets=['p0','p1'];cast(g,'p3',targets,true);targets.push('p2');
 assert.deepEqual(g.ballots.p3.targetIds,['p0','p1']);assert.throws(()=>cast(g,'p3',['p2']),/locked/);
 for(const id of ['p0','p4']){
  const v=publicView(g,id,now);assert.equal(v.myBallot,null);assert.equal(v.results,null);
  assert.ok(v.players.every(player=>player.targetIds===undefined&&player.votedForIds===undefined&&player.accusations===undefined));
 }
 const saved=JSON.parse(JSON.stringify(g));assert.deepEqual(publicView(saved,'p3',now).myBallot,g.ballots.p3);
 assert.equal(publicView(saved,'p3',now).accusationLimit,3);
});
test('the halfway timer counts submissions rather than selected names',()=>{
 const g=game();cast(g,'p3',['p0','p1','p2']);assert.equal(g.voteDeadline,null);
 for(const id of ['p0','p1','p2'])applyAction(g,id,{type:'ballot',target:null},now);
 assert.equal(g.voteDeadline,null);cast(g,'p4',['p0']);assert.equal(g.voteDeadline,now+VOTE_MS);
 for(const id of ['p5','p6','p7','p8'])cast(g,id,['p0']);
 assert.equal(g.phase,'results');assert.equal(g.results.submittedCount,9);
});
test('the murder-attempt bonus and most-accused penalty apply once to the whole ballot',()=>{
 const g=game();for(const id of ['p0','p1'])applyAction(g,id,{type:'ballot',target:'p3',performed:true},now);
 applyAction(g,'p2',{type:'ballot',target:'p3',performed:false},now);
 cast(g,'p3',['p0','p1','p2'],true);for(const id of ['p4','p5','p6'])cast(g,id,['p3']);finish(g);
 assert.equal(p(g,'p3').murdered,true);assert.equal(p(g,'p3').caught,true);assert.equal(p(g,'p3').delta,5);
 assert.deepEqual(scoreBreakdown(p(g,'p3'),g.results).map(line=>line.points),[5,-1,1]);
});
test('discarding reverses multi-accusation scores and removes their award counts',()=>{
 const g=game();cast(g,'p3',['p0','p1','p2']);finish(g);assert.equal(p(g,'p3').delta,5);
 applyAction(g,'p0',{type:'openDispute',round:1},now+1);
 for(let i=0;i<5;i++)applyAction(g,`p${i}`,{type:'disputeVote',round:1,choice:'discard'},now+2);
 assert.ok(g.players.every(player=>player.score===0));assert.equal(p(g,'p3').originalDelta,5);
 assert.ok(gameStandings(g.players,g.history).every(player=>player.correctAccusations===0));
});
test('an existing version 8 round keeps one accusation and its original wrong-vote penalty',()=>{
 const g=game(9,3,8);assert.equal(publicView(g,'p3',now).accusationLimit,1);
 assert.throws(()=>cast(g,'p3',['p0','p1']),/one choice/);
 applyAction(g,'p3',{type:'ballot',target:'p4',suspectedAttempt:false},now);finish(g);
 assert.equal(p(g,'p3').delta,-1);assert.equal(p(g,'p3').accusations,undefined);
 const saved=structuredClone(g.results);applyAction(g,'p0',{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false,killerCount:2},now+1,n=>n-1);
 assert.equal(g.traitorCount,2);assert.equal(publicView(g,'p3',now).accusationLimit,2);assert.deepEqual(g.history[0],saved);
});
