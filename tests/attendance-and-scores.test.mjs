import assert from 'node:assert/strict';
import test from 'node:test';
import {makeGame,addPlayer,startRound,applyAction,openVoting,finishRound,tick,publicView} from '../lib/game/engine.mjs';
import {scoreBreakdown} from '../lib/game/presentation.mjs';
import {gameStandings} from '../lib/game/standings.mjs';
const now=1800000000000;
const last=n=>n-1;
function deal(n=6,count=2,rng=last){
  const g=makeGame('ABC234','Attendance',{id:'p0',name:'Sam'},now);
  for(let i=1;i<n;i++)addPlayer(g,{id:'p'+i,name:'Player '+i});
  startRound(g,now,rng,n===2?undefined:count);openVoting(g);return g;
}
function send(g,id,action,at=now){return applyAction(g,id,{round:g.round,...action},at,last);}
function report(g,id,target,performed){send(g,id,{type:'ballot',target,performed});}
function vote(g,id,targets,attackers=[]){send(g,id,{type:'ballot',...(g.traitorCount>1?{targets}:{target:targets[0]??null}),suspectedAttackerIds:attackers});}
function results(g){
  if(g.phase==='voting')finishRound(g,now);
  for(const p of g.results.players)for(const viewer of [p.id,'other'])
    assert.equal(scoreBreakdown(p,g.results,viewer).reduce((a,b)=>a+b.points,0),p.delta);
  return g.results.players;
}
for(const [status,did,helped] of [['escape',6,3],['teammate caught',4,2],['suspected',3,1],['caught',1,-1],['no votes',4,1]]){
  for(const performer of [true,false])test('Group murder: '+status+', performed='+performer,()=>{
    const g=deal();report(g,'p0','p2',performer);report(g,'p1','p2',!performer);
    if(status==='escape')vote(g,'p3',['p4']);
    if(status==='teammate caught')vote(g,'p3',['p1']);
    if(status==='caught')vote(g,'p3',['p0','p1']);
    if(status==='suspected'){vote(g,'p3',['p0','p1']);vote(g,'p4',['p1']);}
    assert.equal(results(g)[0].delta,performer?did:helped);
  });
}
for(const [targets,attackers,points,award] of [
  [['p0','p1'],['p0','p1'],2,2],[['p0','p2'],['p0','p2'],0,1],
  [['p4','p5'],['p4','p5'],-2,0],[['p0','p1'],['p0'],1,1],[['p0'],[],-1,0]
])test('Attacker choices '+JSON.stringify([targets,attackers]),()=>{
  const g=deal(9,3);
  report(g,'p0','p3',true);report(g,'p1','p3',true);report(g,'p2','p3',false);
  vote(g,'p3',targets,attackers);const p=results(g)[3];
  assert.equal(p.awareness.points,points);
  assert.equal(gameStandings(g.players,g.history).find(x=>x.id==='p3').attemptsSpotted,award);
  send(g,'p0',{type:'openDispute'});for(const id of g.active.slice(0,5))send(g,id,{type:'disputeVote',choice:'discard'});
  assert.equal(g.players[3].score,0);assert.equal(gameStandings(g.players,g.history).find(x=>x.id==='p3').attemptsSpotted,0);
});
test('Failed murder can earn an attacker point, and a single wrong accusation costs one',()=>{
  const g=deal();report(g,'p0','p2',true);report(g,'p1','p4',true);
  vote(g,'p2',['p0'],['p0']);vote(g,'p5',['p3']);const p=results(g);
  assert.equal(g.results.murderedId,null);assert.equal(p[2].awareness.points,1);assert.equal(p[5].delta,-1);
});
for(const [ballot,total] of [['miss',3],['no killer',3],['accuse',-1]])test('Duel task when opponent chooses '+ballot,()=>{
  const g=deal(2,1);report(g,'p0','p1',true);
  if(ballot!=='miss')vote(g,'p1',ballot==='accuse'?['p0']:[]);
  const p=results(g);assert.equal(p[0].delta,total);assert.equal(p[1].delta,ballot==='miss'?-2:ballot==='no killer'?-1:1);
});
test('Both Innocents earn two for a correct verdict',()=>{
  const g=deal(2,0,()=>0);vote(g,'p0',[]);vote(g,'p1',[]);assert.deepEqual(results(g).map(p=>p.delta),[2,2]);
});
test('Attendance stays open after everyone confirms and only explicit start deals roles',()=>{
  let g=deal();results(g);const before=structuredClone(g.history);
  const start={type:'nextRound',expectedFinalRound:null,asFinal:false,check:1};
  assert.throws(()=>send(g,'p0',start),/next-round setup/);
  send(g,'p0',{type:'openAttendance',check:0});
  send(g,'p0',{type:'optInWaiting',check:1});
  assert.equal(publicView(g,'p1').readyCount,6);
  g=JSON.parse(JSON.stringify(g));tick(g,now+600000);
  const attendance=publicView(g,'p1').attendance;
  assert.equal(attendance.open,true);assert.equal(attendance.myAnswer,true);assert.equal(attendance.deadline,undefined);
  assert.equal(Object.keys(attendance.answers).length,6);
  assert.equal(g.phase,'results');
  send(g,'p2',{type:'ready',check:1,ready:false},now+600001);
  addPlayer(g,{id:'late',name:'Taylor'});
  assert.equal(publicView(g,'late').attendance.myAnswer,null);
  send(g,'late',{type:'ready',check:1,ready:true},now+600002);
  assert.throws(()=>send(g,'p0',{...start,readyIds:['p0','p1','p2','p3','p4','p5']},now+600003),/players who are ready have changed/);
  send(g,'p0',{...start,asFinal:true},now+600004);
  assert.deepEqual(g.active,['p0','p1','p3','p4','p5','late']);
  assert.equal(g.finalRound,2);assert.deepEqual(g.history,before);
});
test('Only the Game Master can sit out another player or opt in the waiting group',()=>{
  const g=deal();results(g);send(g,'p0',{type:'openAttendance',check:0});
  const action={type:'setAttendanceSitOut',check:1,playerId:'p2',sitOut:true};
  assert.throws(()=>send(g,'p1',action),/Game Master/);
  assert.throws(()=>send(g,'p1',{type:'optInWaiting',check:1}),/Game Master/);
  send(g,'p2',{type:'ready',check:1,ready:true});
  send(g,'p0',action);assert.equal(publicView(g,'p2').attendance.myAnswer,false);
  send(g,'p3',{type:'ready',check:1,ready:false});
  send(g,'p0',{type:'optInWaiting',check:1});
  assert.equal(publicView(g,'p0').readyCount,4);
  send(g,'p2',{type:'ready',check:1,ready:true});
  const view=publicView(g,'p0');
  assert.equal(view.readyCount,5);
  assert.equal(view.attendance.answers.p2,true);
  assert.ok(!view.attendance.excluded.includes('p2'));
  assert.equal(view.attendance.answers.p3,false);
  send(g,'p0',{type:'nextRound',check:1,asFinal:false,expectedFinalRound:null});
  assert.ok(g.active.includes('p2'));
  assert.throws(()=>applyAction(g,'p2',{type:'ready',round:1,check:1,ready:true},now),/attendance check has ended/);
});
test('Mark waiting players ready is recorded only when the Game Master uses it',()=>{
  let g=deal(2);results(g);
  send(g,'p0',{type:'openAttendance',check:0});
  assert.equal(publicView(g,'p0').attendance.waitingPlayersMarked,false);
  send(g,'p0',{type:'ready',check:1,ready:true});
  send(g,'p1',{type:'ready',check:1,ready:true});
  assert.equal(publicView(g,'p0').attendance.waitingPlayersMarked,false);
  addPlayer(g,{id:'late',name:'Taylor'});
  send(g,'p0',{type:'optInWaiting',check:1});
  g=JSON.parse(JSON.stringify(g));
  assert.equal(publicView(g,'p0').attendance.waitingPlayersMarked,true);
  assert.equal(publicView(g,'p0').readyCount,3);
  addPlayer(g,{id:'later',name:'Morgan'});
  assert.equal(publicView(g,'later').attendance.myAnswer,null);
  send(g,'p0',{type:'optInWaiting',check:1});
  assert.equal(publicView(g,'p0').readyCount,4);
  send(g,'p0',{type:'nextRound',check:1,asFinal:false,expectedFinalRound:null});
  openVoting(g);results(g);
  send(g,'p0',{type:'openAttendance',check:0});
  assert.equal(publicView(g,'p0').attendance.waitingPlayersMarked,false);
});
test('Attendance handover, leaving, and fresh replies in the following round',()=>{
  const g=deal();results(g);send(g,'p0',{type:'openAttendance',check:0});
  send(g,'p0',{type:'ready',ready:false,check:1,newAdminId:'p1'});
  for(const id of ['p1','p2','p3'])send(g,id,{type:'ready',check:1,ready:true});
  send(g,'p3',{type:'leave'});assert.equal(g.players[3].nextActive,false);
  assert.throws(()=>send(g,'p0',{type:'nextRound',asFinal:false,expectedFinalRound:null,check:1}),/Game Master/);
  send(g,'p1',{type:'nextRound',asFinal:false,expectedFinalRound:null,check:1});
  assert.deepEqual(g.active,['p1','p2']);
  openVoting(g);results(g);send(g,'p1',{type:'openAttendance',check:0});
  assert.equal(publicView(g,'p0').attendance.myAnswer,null);assert.equal(publicView(g,'p1').readyCount,0);
});
test('A saved timed attendance check keeps its answers and accepts new replies after upgrade',()=>{
  const g=deal();results(g);
  g.attendance={id:1,open:false,deadline:now+1,answers:{p0:true}};
  g.players.forEach(p=>{p.nextActive=p.id==='p0';});
  tick(g,now+600000);
  assert.equal(publicView(g,'p0').attendance.myAnswer,true);
  send(g,'p2',{type:'ready',check:1,ready:true},now+600000);
  assert.equal(publicView(g,'p0').readyCount,2);
});
test('An underway version 12 duel keeps its previous scores',()=>{
  const g=deal(2,1);g.roundRulesVersion=12;report(g,'p0','p1',true);
  vote(g,'p1',['p0'],['p0']);
  assert.deepEqual(results(g).map(p=>p.delta),[3,4]);
});
for(const [caught,total] of [[false,0],[true,-2]])test('Duel with no completed task, caught='+caught,()=>{
  const g=deal(2,1);report(g,'p0',null,false);vote(g,'p1',caught?['p0']:[]);
  const p=results(g);assert.equal(p[0].delta,total);assert.equal(p[1].delta,caught?2:-1);
});
