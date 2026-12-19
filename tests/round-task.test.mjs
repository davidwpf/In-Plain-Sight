import {startConfirmedRound} from './confirmed-round.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,addPlayer,startRound,openVoting,finishRound,publicView,applyAction} from '../lib/game/engine.mjs';
const now=1_000_000;
function game(count=3,rng=n=>n-1){const g=makeGame('ABC234','Evening',{id:'alex',name:'Alex'},now);for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});startRound(g,now,rng);return g;}
const killer=g=>g.active.find(id=>g.roles[id]==='traitor');
test('the task stays private until Court has finished, including in two-player rounds',()=>{
 for(const count of [2,3,6]){const g=game(count);for(const phase of ['playing','voting']){if(phase==='voting')openVoting(g);for(const id of g.active){const v=publicView(g,id,now);assert.equal(v.murderTask,undefined);assert.equal(v.results,null);assert.equal(v.history.length,0);if(g.roles[id]==='faithful')assert.equal(v.secret.mission,undefined);}}}
});
test('results reveal the assigned task to everyone even when no murder was reported',()=>{
 const g=game(6),task=structuredClone(g.mission);openVoting(g);finishRound(g,now);assert.equal(g.results.murderedId,null);assert.equal(g.results.murderMethod,null);
 for(const id of g.active){const v=publicView(g,id,now);assert.deepEqual(v.results.murderTask,task);assert.deepEqual(v.history[0].murderTask,task);}
});
test('independent murders reveal the shared task',()=>{
 const g=game(6),ids=g.active.filter(id=>g.roles[id]==='traitor'),victims=g.active.filter(id=>g.roles[id]==='faithful'),task=structuredClone(g.mission);openVoting(g);
 for(const [i,id] of ids.entries())applyAction(g,id,{type:'ballot',target:victims[i],performed:true},now);finishRound(g,now);
 assert.deepEqual(g.results.murderedIds,victims.slice(0,ids.length));assert.equal(g.results.murderGroups.length,2);assert.deepEqual(g.results.murderTask,task);
});
test('a successful murder keeps both the task description and the existing murder method',()=>{
 const g=game(),id=killer(g),victim=g.active.find(id=>g.roles[id]==='faithful'),task=structuredClone(g.mission);openVoting(g);applyAction(g,id,{type:'ballot',target:victim},now);finishRound(g,now);
 assert.equal(g.results.murderedId,victim);assert.deepEqual(g.results.murderTask,task);assert.deepEqual(g.results.murderMethod,task);
});
test('a two-Innocent round explicitly saves no task',()=>{
 const g=game(2,()=>0);assert.equal(g.traitorCount,0);openVoting(g);finishRound(g,now);assert.ok(Object.hasOwn(g.results,'murderTask'));assert.equal(g.results.murderTask,null);assert.equal(g.results.murderMethod,null);
});
test('results retain the final replacement task through storage, disputes and later rounds',()=>{
 const g=game();applyAction(g,killer(g),{type:'changeMission',round:1,missionId:g.mission.id},now,()=>0);const task=structuredClone(g.mission);openVoting(g);finishRound(g,now);
 applyAction(g,g.adminId,{type:'openDispute',round:1},now);for(const id of g.active)if(g.dispute.status==='open')applyAction(g,id,{type:'disputeVote',round:1,choice:'discard'},now);assert.deepEqual(g.results.murderTask,task);
 startConfirmedRound(g,g.adminId,{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);const saved=JSON.parse(JSON.stringify(g));assert.deepEqual(saved.history[0].murderTask,task);assert.notEqual(saved.mission.id,task.id);
 for(const id of saved.active)assert.deepEqual(publicView(saved,id,now).history[0].murderTask,task);
});
test('older current results can use their saved game task without mutating state',()=>{
 const g=game(),task=structuredClone(g.mission);openVoting(g);finishRound(g,now);delete g.results.murderTask;const saved=JSON.stringify(g);
 const v=publicView(g,g.adminId,now);assert.deepEqual(v.results.murderTask,task);assert.deepEqual(v.history[0].murderTask,task);assert.equal(JSON.stringify(g),saved);
});
test('an old historical round is never assigned a newer round task',()=>{
 const g=game();openVoting(g);finishRound(g,now);delete g.results.murderTask;startConfirmedRound(g,g.adminId,{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);
 const v=publicView(g,g.adminId,now);assert.equal(v.history[0].murderTask,undefined);assert.equal(v.results,null);
});
test('the recognition signal is private until results and is revealed to every round participant',()=>{
 const g=game(9),signal=structuredClone(g.signal),task=structuredClone(g.mission);
 for(const id of g.active){const v=publicView(g,id,now);assert.equal(v.recognitionSignal,undefined);if(g.roles[id]==='faithful')assert.equal(v.secret.signal,undefined);}
 openVoting(g);for(const id of g.active){const v=publicView(g,id,now);assert.equal(v.results,null);assert.equal(v.recognitionSignal,undefined);}
 finishRound(g,now);
 for(const id of g.active){const v=publicView(g,id,now);assert.deepEqual(v.results.recognitionSignal,signal);assert.deepEqual(v.results.murderTask,task);assert.deepEqual(v.history[0].recognitionSignal,signal);}
});
test('solo rounds save no recognition signal, even with nine players',()=>{
 const g=makeGame('ABC234','Solo group',{id:'alex',name:'Alex'},now);for(let i=1;i<9;i++)addPlayer(g,{id:`p${i}`,name:`Player ${i}`});
 startRound(g,now,n=>n-1,1);openVoting(g);finishRound(g,now);assert.equal(g.results.recognitionSignal,null);
});
test('recognition snapshots survive another round and cannot be replaced by its signal',()=>{
 const g=game(9),signal=structuredClone(g.signal);openVoting(g);finishRound(g,now);
 startConfirmedRound(g,g.adminId,{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false,killerCount:1},now,n=>n-1);
 assert.equal(g.signal,null);assert.deepEqual(g.history[0].recognitionSignal,signal);
 openVoting(g);finishRound(g,now);startConfirmedRound(g,g.adminId,{type:'nextRound',round:2,expectedFinalRound:null,asFinal:false,killerCount:2},now,n=>n-1);
 assert.notEqual(g.signal.id,signal.id);assert.deepEqual(g.history[0].recognitionSignal,signal);
});
test('an older current result can reveal its own signal without changing historical rounds',()=>{
 const g=game(9),signal=structuredClone(g.signal);openVoting(g);finishRound(g,now);delete g.results.recognitionSignal;
 const before=JSON.stringify(g);assert.deepEqual(publicView(g,g.adminId,now).results.recognitionSignal,signal);assert.equal(JSON.stringify(g),before);
 startConfirmedRound(g,g.adminId,{type:'nextRound',round:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);
 assert.equal(publicView(g,g.adminId,now).history[0].recognitionSignal,undefined);
});
