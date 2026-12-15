import {startConfirmedRound} from './confirmed-round.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,applyAction,publicView,maximumKillerCount} from '../lib/game/engine.mjs';
const now=1800000000000;
function lobby(count){const g=makeGame('ABC234','Round choices',{id:'p0',name:'Alex'},now);for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});return g;}
const action=(g,killerCount)=>({type:g.phase==='lobby'?'start':'nextRound',round:g.round,expectedFinalRound:g.finalRound??null,asFinal:false,readyIds:g.players.filter(p=>p.nextActive).map(p=>p.id),...(killerCount!==undefined?{killerCount}:{})});
const start=(g,killerCount)=>startConfirmedRound(g,g.adminId,action(g,killerCount),now,n=>n-1);
const complete=g=>{applyAction(g,g.adminId,{type:'roundtable'},now);applyAction(g,g.adminId,{type:'finishVoting'},now);};
for(let count=3;count<=30;count++)for(let choice=1;choice<=(count<6?1:count<9?2:3);choice++)test(`${count} ready players can start with ${choice} Killer(s)`,()=>{
 const g=lobby(count);start(g,choice);
 assert.equal(g.traitorCount,choice);assert.equal(Object.values(g.roles).filter(role=>role==='traitor').length,choice);
 assert.equal(publicView(g,'p0',now).accusationLimit,choice);
 assert.equal(g.signal!==null,choice>1);assert.equal(g.phase,'playing');
});
test('two-player rounds retain their hidden zero-or-one draw with no manual override',()=>{
 for(const [rng,count] of [[()=>0,0],[n=>n-1,1]]){
  const g=lobby(2);applyAction(g,'p0',action(g),now,rng);assert.equal(g.traitorCount,count);
  for(const id of g.active){const v=publicView(g,id,now);assert.equal(v.traitorCount,null);assert.equal(v.accusationLimit,1);}
 }
 const g=lobby(2),before=structuredClone(g);assert.throws(()=>start(g,1),/Killer count/);assert.deepEqual(g,before);
});
for(const [count,choice] of [[5,2],[8,3],[9,4],[9,0],[9,-1],[9,1.5],[9,'2'],[9,null]])test(`invalid choice ${JSON.stringify(choice)} with ${count} players cannot start the round`,()=>{
 const g=lobby(count),before=structuredClone(g);assert.throws(()=>start(g,choice),/Killer count/);assert.deepEqual(g,before);
});
test('the count is chosen using ready players, including a Game Master who sits out',()=>{
 const g=lobby(10);g.players[0].nextActive=false;g.players[1].nextActive=false;
 assert.equal(publicView(g,'p0',now).readyCount,8);assert.throws(()=>start(g,3),/Killer count/);start(g,2);
 assert.equal(g.active.length,8);assert.ok(!g.active.includes('p0'));assert.equal(g.traitorCount,2);
});
test('a roster change after the confirmation was prepared requires checking the options again',()=>{
 const g=lobby(8),pending=action(g,2);addPlayer(g,{id:'late',name:'Taylor'});const saved=structuredClone(g);
 assert.throws(()=>applyAction(g,'p0',pending,now),/players who are ready have changed/);assert.deepEqual(g,saved);
 start(g,3);assert.ok(g.active.includes('late'));assert.equal(g.traitorCount,3);
});
test('only the Game Master can choose the count and start either kind of round',()=>{
 const g=lobby(9);assert.throws(()=>applyAction(g,'p1',action(g,1),now),/Game Master/);assert.equal(g.phase,'lobby');
 const pending=action(g,1);applyAction(g,'p0',{...pending,asFinal:true},now,n=>n-1);assert.equal(g.finalRound,1);assert.equal(g.traitorCount,1);
});
test('the previous preference is remembered, clamped for smaller groups, and editable next round',()=>{
 const g=lobby(9);start(g,3);complete(g);const saved=structuredClone(g.results);
 for(const player of g.players.slice(6))player.nextActive=false;
 assert.equal(publicView(g,'p0',now).nextTraitorCount,2);start(g,2);assert.equal(g.traitorCount,2);assert.equal(g.preferredKillerCount,2);complete(g);
 for(const player of g.players.slice(4))player.nextActive=false;
 start(g);assert.equal(g.traitorCount,1);assert.equal(g.preferredKillerCount,2);complete(g);
 for(const player of g.players)player.nextActive=true;
 assert.equal(publicView(g,'p0',now).nextTraitorCount,2);start(g,1);assert.equal(g.traitorCount,1);assert.deepEqual(g.history[0],saved);
});
test('joining and leaving affect the next round and never change a live round count or task',()=>{
 const g=lobby(8);start(g,1);const roles={...g.roles},task=structuredClone(g.mission);
 addPlayer(g,{id:'late',name:'Taylor'});applyAction(g,'p2',{type:'ready',ready:false},now);
 assert.deepEqual(g.roles,roles);assert.deepEqual(g.mission,task);assert.equal(g.traitorCount,1);assert.equal(publicView(g,'late',now).secret,null);
 complete(g);start(g,2);assert.equal(g.active.length,8);assert.ok(g.active.includes('late'));assert.ok(!g.active.includes('p2'));assert.equal(g.traitorCount,2);
});
