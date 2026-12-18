import {startConfirmedRound} from './confirmed-round.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,finishRound,applyAction,publicView,tick,KILLER_REVEAL_COST,ROUND_RULES_VERSION} from '../lib/game/engine.mjs';
import {scoreBreakdown} from '../lib/game/presentation.mjs';
const now=1800000000000;
function game(count=6,choice){
 const g=makeGame('ABC234','Private reveal',{id:'p0',name:'Alex'},now);
 for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});
 startRound(g,now,n=>n-1,choice);return g;
}
const reveal=(g,id='p0',round=g.round)=>applyAction(g,id,{type:'revealKillers',round},now);
const report=(g,id,target,performed)=>applyAction(g,id,{type:'ballot',target,performed},now);
const vote=(g,id,target)=>applyAction(g,id,{type:'ballot',target,suspectedAttempt:false},now);
const finish=g=>{if(g.phase==='voting')finishRound(g,now);return g.results;};
const result=(g,id='p0')=>g.results.players.find(p=>p.id===id);
function successful(g,did,status){
 openVoting(g);const killers=g.active.filter(id=>g.roles[id]==='traitor'),victim=`p${killers.length}`;
 killers.forEach((id,i)=>report(g,id,victim,i===0?did:i===1));
 const voters=g.active.filter(id=>g.roles[id]==='faithful');
 if(status==='clean')vote(g,voters[0],voters.at(-1));
 if(status==='anotherCaught')vote(g,voters[0],'p1');
 if(status==='caught')vote(g,voters[0],'p0');
 if(status==='suspected'){
  vote(g,voters[0],'p0');vote(g,voters[1],voters.at(-1));vote(g,voters[2],voters.at(-1));
 }
 finish(g);
}
for(const count of [6,9])test(`${count} players: only the buyer learns the other Killers and public views stay unchanged`,()=>{
 const g=game(count),before=new Map(g.active.map(id=>[id,publicView(g,id,now)]));
 assert.equal(before.get('p0').secret.killerReveal.used,false);
 assert.deepEqual(before.get('p0').secret.killerReveal.others,[]);
 reveal(g);
 for(const id of g.active){
  const view=publicView(g,id,now);
  if(id==='p0'){
   assert.equal(view.me.score,0);assert.equal(view.secret.killerReveal.used,true);
   assert.equal(view.secret.killerReveal.cost,KILLER_REVEAL_COST);
   assert.deepEqual(view.secret.killerReveal.others.map(p=>p.id),count===6?['p1']:['p1','p2']);
   assert.ok(view.secret.killerReveal.others.every(p=>Object.keys(p).sort().join(',')==='id,name'));
  }else assert.deepEqual(view,before.get(id));
  assert.equal(view.killerReveals,undefined);
  assert.ok(view.players.every(p=>p.killerReveal===undefined&&p.killerRevealCost===undefined&&p.role===undefined));
 }
});
for(const count of [6,9])for(const did of [true,false])for(const status of ['clean','anotherCaught','suspected','caught','noVotes']){
 test(`${count} players: reveal costs only its buyer two points; task=${did}, outcome=${status}`,()=>{
  const g=game(count),control=structuredClone(g);reveal(g);successful(g,did,status);successful(control,did,status);
  for(const p of g.results.players){
   const original=result(control,p.id);
   assert.equal(p.delta,original.delta-(p.id==='p0'?2:0));
   assert.equal(p.killerRevealCost,p.id==='p0'?2:undefined);
   const lines=scoreBreakdown(p,g.results),otherView=scoreBreakdown(p,g.results,'another player');
   assert.equal(lines.reduce((sum,line)=>sum+line.points,0),p.delta);
   assert.equal(otherView.reduce((sum,line)=>sum+line.points,0),p.delta);
   assert.equal(lines.filter(line=>line.text==='Revealed the other Killers').length,p.id==='p0'?1:0);
  }
 });
}
test('repeated requests, persistence and reconnecting do not buy the reveal twice',()=>{
 let g=game();reveal(g);reveal(g);g=JSON.parse(JSON.stringify(g));reveal(g);
 const names=publicView(g,'p0',now).secret.killerReveal.others;
 assert.deepEqual(names,[{id:'p1',name:'Player 1'}]);assert.equal(g.players[0].score,0);
 successful(g,true,'clean');assert.equal(result(g).delta,4);
 const saved=JSON.stringify(g.results);tick(g,now+1000);publicView(g,'p0',now+1000);
 assert.equal(JSON.stringify(g.results),saved);assert.equal(g.players[0].score,4);
});
test('each Killer independently buys their own reveal',()=>{
 const g=game(9);reveal(g,'p0');reveal(g,'p1');
 assert.equal(publicView(g,'p2',now).secret.killerReveal.used,false);
 successful(g,true,'noVotes');assert.equal(result(g,'p0').killerRevealCost,2);assert.equal(result(g,'p1').killerRevealCost,2);
 assert.equal(result(g,'p2').killerRevealCost,undefined);
});
for(const kind of ['innocent','solo','two players','waiting','lobby','paused','stale round','Court','results','ended','previous rules'])test(`reveal is rejected for ${kind}`,()=>{
 const g=game(kind==='solo'?3:kind==='two players'?2:6);let actor='p0',round=g.round;
 if(kind==='innocent')actor='p2';
 if(kind==='waiting'){addPlayer(g,{id:'late',name:'Late player'});actor='late';}
 if(kind==='lobby')g.phase='lobby';
 if(kind==='paused')applyAction(g,'p0',{type:'pause'},now);
 if(kind==='stale round')round--;
 if(kind==='Court')openVoting(g);
 if(kind==='results'){openVoting(g);finish(g);}
 if(kind==='ended')applyAction(g,'p0',{type:'end'},now);
 if(kind==='previous rules')g.roundRulesVersion=9;
 const before=JSON.stringify(g);assert.throws(()=>reveal(g,actor,round));assert.equal(JSON.stringify(g),before);
});
test('an expired timer closes the reveal window before the action runs',()=>{
 const g=game();tick(g,g.deadline);assert.throws(()=>reveal(g),/before Court/);assert.deepEqual(g.killerReveals,{});
});
for(const status of ['notCaught','caught','missingReport'])test(`the reveal still costs two points when the murder fails: ${status}`,()=>{
 const g=game();reveal(g);openVoting(g);
 if(status!=='missingReport')report(g,'p0','p2',true);
 report(g,'p1',null,false);if(status==='caught')vote(g,'p2','p0');finish(g);
 assert.equal(result(g).delta,status==='notCaught'?-2:-4);
 assert.equal(scoreBreakdown(result(g),g.results).reduce((sum,line)=>sum+line.points,0),result(g).delta);
});
test('a discarded round refunds the complete saved score, including the reveal cost, once',()=>{
 let g=game();reveal(g);successful(g,true,'caught');assert.equal(result(g).delta,0);
 assert.deepEqual(scoreBreakdown(result(g),g.results).map(line=>line.points),[2,-2]);
 g=JSON.parse(JSON.stringify(g));applyAction(g,'p0',{type:'openDispute',round:g.round},now);
 for(let i=0;i<4;i++)applyAction(g,`p${i}`,{type:'disputeVote',round:g.round,choice:'discard'},now);
 assert.ok(g.players.every(p=>p.score===0));assert.ok(g.results.players.every(p=>p.delta===0));
 assert.deepEqual(scoreBreakdown(result(g),g.results),[{text:'Round discarded; no points counted',points:0}]);
 tick(g,now+999999);assert.ok(g.players.every(p=>p.score===0));
});
test('new rounds reset purchases and names while preserving completed scores and history',()=>{
 const g=game();reveal(g);successful(g,true,'clean');const saved=structuredClone(g.results);
 startConfirmedRound(g,'p0',{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);
 assert.deepEqual(g.killerReveals,{});assert.deepEqual(g.history[0],saved);assert.equal(g.players[0].score,4);
 for(const id of g.active){const v=publicView(g,id,now);if(v.secret.killerReveal){assert.equal(v.secret.killerReveal.used,false);assert.deepEqual(v.secret.killerReveal.others,[]);}}
 assert.throws(()=>reveal(g,'p0',1));
});
test('joining, leaving next round and changing the task do not reset or widen a paid reveal',()=>{
 const g=game();reveal(g);addPlayer(g,{id:'late',name:'Late player'});
 applyAction(g,'p1',{type:'ready',ready:false},now);
 assert.deepEqual(publicView(g,'p0',now).secret.killerReveal.others,[{id:'p1',name:'Player 1'}]);
 assert.equal(publicView(g,'late',now).secret,null);
 applyAction(g,'p0',{type:'requestMissionChange',round:1,missionId:g.mission.id,requestRevision:0},now);
 applyAction(g,'p1',{type:'respondMissionChange',round:1,missionId:g.mission.id,requestId:g.missionChangeRequest.id,accept:true},now);
 assert.equal(publicView(g,'p0',now).secret.killerReveal.used,true);assert.equal(g.players[0].score,0);
});
for(const version of [7,8,9,11,ROUND_RULES_VERSION])test(`saved rules version ${version} uses its own suspicion score`,()=>{
 const g=game();g.roundRulesVersion=version;successful(g,true,'suspected');
 assert.equal(result(g).delta,version>=12?3:version>=10?4:2);
 if(version<10){assert.equal(result(g).killerRevealCost,undefined);assert.equal(publicView(g,'p0',now).secret,null);}
});
for(const choice of [1,2,3])test(`a nine-player round offers the reveal according to its chosen ${choice} Killers`,()=>{
 const g=game(9,choice),v=publicView(g,'p0',now);
 if(choice===1){assert.equal(v.secret.killerReveal,undefined);assert.throws(()=>reveal(g));}
 else{reveal(g);assert.equal(publicView(g,'p0',now).secret.killerReveal.others.length,choice-1);}
});
test('the buyer pays for the reveal but is not penalised for being targeted',()=>{
 const g=game(9);reveal(g);openVoting(g);
 report(g,'p0','p3',true);report(g,'p1','p3',false);report(g,'p2','p0',true);vote(g,'p4','p8');finish(g);
 assert.equal(result(g).delta,4);assert.equal(result(g).penalties.traitorTarget,0);
 assert.equal(scoreBreakdown(result(g),g.results).reduce((sum,line)=>sum+line.points,0),4);
});
test('a caught mistaken attacker still pays every distinct penalty exactly once',()=>{
 const g=game();reveal(g);openVoting(g);report(g,'p0','p1',true);report(g,'p1',null,false);vote(g,'p2','p0');finish(g);
 assert.equal(result(g).delta,-6);
 assert.equal(scoreBreakdown(result(g),g.results).reduce((sum,line)=>sum+line.points,0),-6);
});
