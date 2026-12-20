import test from 'node:test';
import assert from 'node:assert/strict';
import prompts from '../content/court-prompts.json' with {type:'json'};
import {createDemo} from '../lib/game/demo.mjs';
import {applyAction,publicView,tick,openVoting,finishRound,startRound} from '../lib/game/engine.mjs';

const now=1_800_000_000_000;
for(const size of [2,6,9])test(`One shared question in ${size}-player Court, across refreshes and submissions`,()=>{
 const g=createDemo(size,'faithful',now);
 const before=publicView(g,'demo-me',now);
 assert.equal(before.courtPrompt,undefined);
 applyAction(g,'demo-me',{type:'roundtable'},now+1);
 const question=publicView(g,'demo-me',now+1).courtPrompt;
 assert.ok(prompts[size===2?'duel':'group'].includes(question));
 assert.equal(g.voteDeadline,null);
 for(const id of g.active){
   const view=publicView(JSON.parse(JSON.stringify(g)),id,now+3);
   assert.equal(view.courtPrompt,question);
   assert.equal(view.courtHistory,undefined);
 }
 applyAction(g,'demo-me',{type:'ballot',round:1,target:g.active[1],suspectedAttackerIds:[]},now+5);
 assert.equal(publicView(g,g.active[1],now+6).courtPrompt,question);
 finishRound(g,now+7);
 assert.equal(publicView(g,'demo-me',now+8).courtPrompt,undefined);
});
for(const size of [2,6])test(`Timed Court rotates through the ${size}-player deck without repeating`,()=>{
 const g=createDemo(size,'traitor',now),seen=[];
 const deck=prompts[size===2?'duel':'group'];
 for(let i=0;i<=deck.length;i++){
   const end=g.deadline;
   tick(g,end);
   const question=publicView(g,'demo-me',end).courtPrompt;
   assert.ok(deck.includes(question));
   if(i<deck.length)assert.ok(!seen.includes(question));
   else assert.notEqual(question,seen.at(-1));
   seen.push(question);finishRound(g,end);
   startRound(g,end+5,()=>0);
 }
});
test('Both two-player outcomes use the same questions, including older open Courts',()=>{
 const g=createDemo(2,'traitor',now);
 openVoting(g);delete g.courtPrompt;
 const first=publicView(g,'demo-me',now);
 assert.ok(prompts.duel.includes(first.courtPrompt));assert.equal(first.traitorCount,null);
 finishRound(g,now);startRound(g,now+1,()=>0);openVoting(g);
 assert.equal(g.traitorCount,0);
 const second=publicView(g,'demo-me',now+2);
 assert.ok(prompts.duel.includes(second.courtPrompt));assert.equal(second.traitorCount,null);
});

test('Court discussion is independent of the task, role draw and opening time',()=>{
 const early=createDemo(9,'traitor',now);
 const timed=createDemo(9,'faithful',now);
 assert.notEqual(early.roles['demo-me'],timed.roles['demo-me']);
 timed.mission={id:'different',title:'Different task'};
 timed.signal={id:'different',prompt:'Different signal'};
 applyAction(early,'demo-me',{type:'roundtable'},now+10);
 tick(timed,timed.deadline);
 assert.equal(early.courtPrompt,timed.courtPrompt);
 assert.ok(prompts.group.includes(early.courtPrompt));
});
