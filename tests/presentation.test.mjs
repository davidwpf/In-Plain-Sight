import test from 'node:test';
import assert from 'node:assert/strict';
import {roleLabel,roleWording,killerCountFromSecret} from '../lib/game/presentation.mjs';
test('saved role identifiers and the current name both display as Killer',()=>{
  assert.equal(roleLabel('traitor'),'Killer');assert.equal(roleLabel('killer'),'Killer');assert.equal(roleLabel('faithful'),'Innocent');
});
test('recorded scoring explanations use Killer wording without changing saved history',()=>{
  const saved=Object.freeze({role:'traitor',reason:'Completed the task on another traitor (−2) · No traitor caught (+2)',delta:4});
  assert.equal(roleWording(saved.reason),'Completed the task on another killer (−2) · No killer caught (+2)');
  assert.equal(saved.role,'traitor');assert.equal(saved.reason,'Completed the task on another traitor (−2) · No traitor caught (+2)');assert.equal(saved.delta,4);
});
test('headings, plurals and unchanged scoring text retain their case and values',()=>{
  assert.equal(roleWording('TRAITORS · Traitor scoring · two traitors'),'KILLERS · Killer scoring · two killers');
  assert.equal(roleWording('Faithful correctly identifies a killer (+4)'),'Innocent correctly identifies a killer (+4)');
  assert.equal(roleWording(null),'');
});

test('Innocent labels and articles work for saved results without rewriting names',()=>{
  assert.equal(roleLabel('innocent'),'Innocent');
  assert.equal(roleWording('Accused a faithful (−1) · Most accusations (−1)'), 'Accused an innocent (−1) · Most accusations (−1)');
  assert.equal(roleWording('No faithful votes; no bonus'), 'No innocent votes; no bonus');
  assert.equal(roleWording('FAITHFUL · Faithful scoring'), 'INNOCENT · Innocent scoring');
});

import {scoreBreakdown,resultDetails,resultOutcome,personalResult,roundSummary,pointsLabel} from '../lib/game/presentation.mjs';
import {makeGame,addPlayer,startRound,openVoting,applyAction,finishRound,publicView} from '../lib/game/engine.mjs';
const storyNow=1000000;
function storyGame(count=8,{innocentPair=false,legacy=false}={}){
  const g=makeGame('ABC234','Results test',{id:'p0',name:'Alice'},storyNow);
  const names=['Alice','Jamie','Ben','Charlie','Robin','Sam','Grace','Noah','Isla','Alex'];
  for(let i=1;i<count;i++)addPlayer(g,{id:`p${i}`,name:names[i]});
  startRound(g,storyNow,innocentPair?()=>0:n=>n-1);g.roundRulesVersion=11;
  if(legacy)g.roundRulesVersion=1;
  openVoting(g);return g;
}
const storyReport=(g,id,target,performed)=>applyAction(g,id,{type:'ballot',target,...(performed===undefined?{}:{performed})},storyNow);
const storyVote=(g,id,target,suspectedAttempt=false)=>applyAction(g,id,{type:'ballot',target,suspectedAttempt},storyNow);
function storyResults(g){if(g.phase==='voting')finishRound(g,storyNow);return g.results;}
const storyPlayer=(r,id)=>r.players.find(p=>p.id===id);
const scenarios=[];

test('private Killer instructions work when a two-player round hides its public count',()=>{
  const g=storyGame(2),id=g.active.find(id=>g.roles[id]==='traitor'),view=publicView(g,id,storyNow);
  assert.equal(view.traitorCount,null);
  assert.equal(killerCountFromSecret(view.secret),1);
  const innocent=g.active.find(id=>g.roles[id]==='faithful');
  assert.equal(killerCountFromSecret(publicView(g,innocent,storyNow).secret),0);
});
test('private Killer instructions distinguish two and three Killers without reading other roles',()=>{
  for(const [players,expected] of [[6,2],[10,3]]){
    const g=storyGame(players),id=g.active.find(id=>g.roles[id]==='traitor');
    assert.equal(killerCountFromSecret(publicView(g,id,storyNow).secret),expected);
  }
  assert.equal(killerCountFromSecret(null),0);
});

test('a murder summary credits performers and keeps an accomplice out of the murderer list',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p2','p0');
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Alice murdered Ben with help from Jamie/);assert.doesNotMatch(story.body,/Alice and Jamie murdered/);
  assert.match(story.body,/Court caught Alice\./);
  assert.match(personalResult(storyPlayer(r,'p2'),r),/You were murdered by Alice/);
});
test('a mixed summary distinguishes a successful murder from the separate failed attempt',()=>{
  const g=storyGame(10);storyReport(g,'p0','p3',true);storyReport(g,'p1','p3',false);storyReport(g,'p2','p4',true);storyVote(g,'p5','p2');
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Alice murdered Charlie/);assert.match(story.notes.join(' '),/Ben tried to murder Robin/);
  assert.doesNotMatch(story.body,/Alice and Jamie murdered/);
  assert.match(scoreBreakdown(storyPlayer(r,'p2'),r)[0].text,/No successful murder; caught/);
  assert.match(scoreBreakdown(storyPlayer(r,'p0'),r)[0].text,/^Successful murder$/);
});
test('a minority completed task cannot turn a different name-only report into an actual attempt',()=>{
  const g=storyGame(10);storyReport(g,'p0','p3',false);storyReport(g,'p1','p3',false);storyReport(g,'p2','p4',true);
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Ben tried to murder Robin/);
  assert.doesNotMatch(story.body,/tried to murder Charlie/);
  assert.match(story.body,/Only one Killer reported Robin, so the murder failed/);
  assert.match(scoreBreakdown(storyPlayer(r,'p0'),r)[0].text,/^No successful murder$/);
});
test('name-only reports never claim the task happened or the target survived an actual attack',()=>{
  const g=storyGame();storyReport(g,'p0','p2',false);storyReport(g,'p1','p2',false);
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Alice and Jamie named Ben, but none of them attempted the murder/);
  assert.ok(!story.body.includes('survived'));assert.ok(!story.body.includes('tried to murder'));
  assert.match(personalResult(storyPlayer(r,'p2'),r),/nobody reported attempting to murder you/);
});
test('a failed completed task is described as an attempt, with the correct target and attacker',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1',null,false);
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.equal(story.body,'Alice tried to murder Ben. Only one Killer reported Ben, so the murder failed. No Innocents voted, so Court caught nobody.');
  assert.match(scoreBreakdown(storyPlayer(r,'p0'),r)[0].text,/^No successful murder$/);
});
test('friendly fire identifies a fellow Killer without claiming a murder succeeded',()=>{
  const g=storyGame();storyReport(g,'p0','p1',true);storyReport(g,'p1',null,false);
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Alice tried to murder Jamie, a fellow Killer\./);
  assert.ok(!story.body.includes('was murdered'));
  assert.ok(scoreBreakdown(storyPlayer(r,'p0'),r).some(line=>line.text==='Attempted to murder another Killer'&&line.points===-2));
});
test('an explicit No murder report is not described as an attempted murder',()=>{
  const g=storyGame();storyReport(g,'p0',null,false);storyReport(g,'p1',null,false);
  const r=storyResults(g);scenarios.push(r);
  assert.match(roundSummary(r).body,/Alice and Jamie failed to complete a murder/);
  assert.equal(scoreBreakdown(storyPlayer(r,'p0'),r)[0].text,'No successful murder');
});
test('missing ballots have one scored explanation and no repeated missing-answer labels',()=>{
  const r=storyResults(storyGame());scenarios.push(r);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p2'),r),[{text:'Did not vote',points:-2}]);
  assert.deepEqual(resultDetails(storyPlayer(r,'p2'),r),['0 votes received']);
  assert.match(roundSummary(r).body,/Alice and Jamie failed to complete a murder/);
  assert.match(roundSummary(r).body,/No Innocents voted, so Court caught nobody/);
  assert.ok(!personalResult(storyPlayer(r,'p2'),r).includes('did not vote'));
});
test('both Innocent players can correctly choose No killer without displaying a skipped awareness answer',()=>{
  const g=storyGame(2,{innocentPair:true});storyVote(g,'p0',null);storyVote(g,'p1',null);
  const r=storyResults(g);scenarios.push(r);
  assert.equal(roundSummary(r).body,'Both players were Innocent. Both correctly chose No killer this round.');
  assert.deepEqual(resultDetails(storyPlayer(r,'p0'),r),['0 votes received']);
});
test('an Innocent tied with a caught Killer does not make the summary say that no Killer was caught',()=>{
  const g=storyGame();storyVote(g,'p2','p0');storyVote(g,'p3','p4');
  const r=storyResults(g),story=roundSummary(r);scenarios.push(r);
  assert.match(story.body,/Alice and Robin tied for the most votes, so Court caught them all/);
  assert.match(story.body,/Robin was Innocent/);
});
test('a missed vote can still identify the player who received the most accusations',()=>{
  const g=storyGame();storyVote(g,'p2','p3');const r=storyResults(g);scenarios.push(r);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p3'),r),[{text:'Did not vote',points:-2},{text:'Received the most votes',points:-1}]);
});
test('the team bonus is explained separately from the task points, including a completed task on a second Killer',()=>{
  const g=storyGame(10);storyReport(g,'p0','p3',true);storyReport(g,'p1','p3',false);storyReport(g,'p2','p0',true);storyVote(g,'p4','p5');
  const r=storyResults(g);scenarios.push(r);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p0'),r).map(line=>line.points),[4,2,-1]);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p1'),r).map(line=>line.points),[0,2]);
  assert.match(roundSummary(r).notes.join(' '),/Ben tried to murder Alice, a fellow Killer/);
});
test('saved legacy results use the saved points and original performer information',()=>{
  const g=storyGame(8,{legacy:true});storyReport(g,'p0','p2');storyReport(g,'p1','p2');storyVote(g,'p3','p0');
  const r=storyResults(g);scenarios.push(r);
  assert.match(roundSummary(r).body,/Alice and Jamie murdered Ben/);
  assert.equal(scoreBreakdown(storyPlayer(r,'p0'),r)[0].points,storyPlayer(r,'p0').delta);
});
test('all four awareness outcomes have clear explanations and keep the awarded points',()=>{
  for(const completed of [true,false])for(const answer of [true,false]){
    const g=storyGame(3);if(completed)storyReport(g,'p0','p1');storyVote(g,'p1','p0',answer);
    const r=storyResults(g);scenarios.push(r);
    const line=scoreBreakdown(storyPlayer(r,'p1'),r).at(-1);
    assert.equal(line.points,answer?(completed?1:-1):(completed?-1:0));
    assert.doesNotMatch(resultDetails(storyPlayer(r,'p1'),r).join(' '),/suspected a murder attempt/);
  }
});
test('a caught murderer sees their victim, without listing the players who voted for them',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p0');
  const r=storyResults(g),p=storyPlayer(r,'p0');scenarios.push(r);
  assert.equal(resultOutcome(p,r),'You murdered Ben, but you were caught.');
  assert.deepEqual(scoreBreakdown(p,r),[{text:'Successful murder, but caught',points:1}]);
  assert.doesNotMatch(JSON.stringify([resultOutcome(p,r),resultDetails(p,r)]),/Charlie|voted for you|caught by/);
});
test('escaped murderers name the victim and retain their separately displayed team bonus',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p4');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p0'),r),'You murdered Ben. You received no votes.');
  assert.equal(resultOutcome(storyPlayer(r,'p1'),r),'You helped with the murder of Ben. Alice carried out the murder. You received no votes.');
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p0'),r).map(l=>l.points),[4,2]);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p1'),r).map(l=>l.points),[0,2]);
});
test('an escaped murderer names the caught accomplice and explains the missing team bonus',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p1');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p0'),r),'You murdered Ben. You received no votes. Jamie was caught.');
  assert.equal(resultOutcome(storyPlayer(r,'p1'),r),'You helped with the murder of Ben. Alice carried out the murder. You were caught.');
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p0'),r)[1],{text:'No team bonus: Jamie was caught',points:0});
});
test('an escaped accomplice names the caught murderer without taking credit for completing the task',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p0');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p1'),r),'You helped with the murder of Ben. Alice carried out the murder. You received no votes. Alice was caught.');
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p1'),r),[{text:'Helped with murder, but another Killer was caught',points:0}]);
});
test('three-Killer results identify all actual performers and both caught teammates in a tie',()=>{
  const g=storyGame(10);storyReport(g,'p0','p3',true);storyReport(g,'p1','p3',true);storyReport(g,'p2','p3',false);storyVote(g,'p4','p1');storyVote(g,'p5','p2');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p0'),r),'You murdered Charlie. You received no votes. Jamie and Ben were caught.');
  assert.equal(resultOutcome(storyPlayer(r,'p2'),r),'You helped with the murder of Charlie. Alice and Jamie carried out the murder. You were caught. You were tied for the most votes.');
  assert.match(resultOutcome(storyPlayer(r,'p1'),r),/You murdered Charlie, but you were caught\. You were tied for the most votes\./);
  assert.deepEqual(scoreBreakdown(storyPlayer(r,'p0'),r)[1],{text:'No team bonus: Jamie and Ben were caught',points:0});
});
test('failed tasks explain the missing agreement, without treating an unperformed report as an attempt',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p3',false);
  const r=storyResults(g);scenarios.push(r);
  assert.match(resultOutcome(storyPlayer(r,'p0'),r),/^You attempted to murder Ben\. The murder failed because not enough Killers reported the same victim\./);
  assert.match(resultOutcome(storyPlayer(r,'p1'),r),/^You reported Charlie as the victim without attempting the murder\./);
  assert.doesNotMatch(resultOutcome(storyPlayer(r,'p1'),r),/attempted to murder|You completed/);
  assert.match(personalResult(storyPlayer(r,'p2'),r),/^Alice attempted to murder you\. The murder failed because not enough Killers reported the same victim\./);
});
test('friendly-fire results name the other Killer without claiming a successful murder',()=>{
  const g=storyGame();storyReport(g,'p0','p1',true);storyReport(g,'p1',null,false);
  const r=storyResults(g);scenarios.push(r);
  assert.match(resultOutcome(storyPlayer(r,'p0'),r),/^You attempted to murder Jamie, who was also a Killer\./);
  assert.match(personalResult(storyPlayer(r,'p1'),r),/^Alice tried to murder you, a fellow Killer\./);
});
test('a correct accusation identifies a Killer without claiming that the vote caught them',()=>{
  const g=storyGame();storyVote(g,'p2','p0');storyVote(g,'p3','p5');storyVote(g,'p4','p5');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p2'),r),'You correctly identified Alice as a Killer. Alice did not receive the most votes and was not caught.');
  assert.equal(scoreBreakdown(storyPlayer(r,'p2'),r)[0].points,3);
  assert.equal(resultOutcome(storyPlayer(r,'p3'),r),'You voted for Sam, who was an Innocent.');
  assert.equal(resultOutcome(storyPlayer(r,'p5'),r),'You received the most votes, despite being an Innocent.');
});
test('correct accusations, mistaken accusations and ties are described with the right names',()=>{
  const g=storyGame();storyVote(g,'p2','p0');storyVote(g,'p3','p4');
  const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p2'),r),'You correctly identified Alice as a Killer. Alice was caught.');
  assert.equal(resultOutcome(storyPlayer(r,'p4'),r),'You were tied for the most votes, despite being an Innocent.');
});
test('murdered players get a named attacker and awareness outcome without implying they identified the attacker',()=>{
  for(const noticed of [true,false]){
    const g=storyGame(3);storyReport(g,'p0','p1');storyVote(g,'p1','p2',noticed);
    const r=storyResults(g);scenarios.push(r);
    assert.equal(personalResult(storyPlayer(r,'p1'),r),`You were murdered by Alice. ${noticed?'Your suspected attackers included an incorrect name.':'You did not spot the attempt on your life.'}`);
    assert.doesNotMatch(personalResult(storyPlayer(r,'p1'),r),/identified Alice|suspected Alice/);
  }
});
test('two-player No killer outcomes stay clear without adding an unanswered awareness question',()=>{
  const g=storyGame(2);storyVote(g,'p1',null);const r=storyResults(g);scenarios.push(r);
  assert.equal(resultOutcome(storyPlayer(r,'p1'),r),'You chose No killer this round, but Alice was a Killer.');
  assert.deepEqual(resultDetails(storyPlayer(r,'p1'),r),['0 votes received']);
  assert.equal(resultOutcome(storyPlayer(r,'p0'),r),'');
});
test('names are displayed verbatim, including apostrophes, without rewriting roles inside names',()=>{
  const g=storyGame();g.players[0].name='Faithful O’Connor';g.players[2].name='Killer Queen';
  storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p0');const r=storyResults(g);
  assert.match(resultOutcome(storyPlayer(r,'p1'),r),/murder of Killer Queen\. Faithful O’Connor carried out the murder/);
  assert.match(resultOutcome(storyPlayer(r,'p3'),r),/identified Faithful O’Connor as a Killer/);
});
test('another player’s result names them while the viewer’s own result stays personal',()=>{
  const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p0');
  const r=storyResults(g),murderer=storyPlayer(r,'p0'),accomplice=storyPlayer(r,'p1'),voter=storyPlayer(r,'p3');
  assert.equal(resultOutcome(murderer,r,'p7'),'Alice murdered Ben, but they were caught.');
  assert.equal(resultOutcome(accomplice,r,'p7'),'Jamie helped with the murder of Ben. Alice carried out the murder. Jamie received no votes. Alice was caught.');
  assert.equal(resultOutcome(voter,r,'p7'),'Charlie correctly identified Alice as a Killer. Alice was caught.');
  assert.equal(resultOutcome(murderer,r,murderer.id),resultOutcome(murderer,r));
  assert.equal(resultOutcome(murderer,r),'You murdered Ben, but you were caught.');
});
test('other-player awareness details and point labels never address the viewer',()=>{
  const g=storyGame();storyVote(g,'p2','p0',false);storyVote(g,'p3','p0',true);
  const r=storyResults(g),ben=storyPlayer(r,'p2'),charlie=storyPlayer(r,'p3');
  assert.deepEqual(resultDetails(ben,r,'p7'),['0 votes received']);
  assert.ok(scoreBreakdown(ben,r,'p7').some(line=>line.text==='Correctly recognised that nobody tried to murder them'));
  assert.ok(scoreBreakdown(charlie,r,'p7').some(line=>line.text==='Alice did not attempt to murder Charlie. They were a Killer'));
  assert.deepEqual(resultDetails(ben,r,ben.id),['0 votes received']);
  assert.ok(scoreBreakdown(ben,r,ben.id).some(line=>line.text==='Correctly recognised that nobody tried to murder them'));
});
test('third-person results preserve names and recorded totals across outcome types',()=>{
  const g=storyGame();g.players[0].name='You Know Who';storyReport(g,'p0','p1',true);storyReport(g,'p1',null,false);
  const r=storyResults(g);
  assert.match(resultOutcome(storyPlayer(r,'p0'),r,'p7'),/^You Know Who attempted to murder Jamie/);
  for(const saved of scenarios){
    const before=JSON.stringify(saved);
    for(const player of saved.players){
      const viewerId='a different viewer',lines=scoreBreakdown(player,saved,viewerId);
      assert.equal(lines.reduce((sum,line)=>sum+line.points,0),player.delta);
      assert.doesNotMatch(JSON.stringify([lines,resultDetails(player,saved,viewerId),resultOutcome(player,saved,viewerId)]),/\byou\b|\byour\b/i);
    }
    assert.equal(JSON.stringify(saved),before);
  }
});
test('presentation is stable, does not mutate saved rounds, and explains the exact recorded total',()=>{
  assert.ok(scenarios.length>=14);
  for(const r of scenarios){
    const before=JSON.stringify(r),story=roundSummary(r);
    assert.deepEqual(roundSummary(r),story);
    const copy=JSON.stringify(story);
    assert.doesNotMatch(copy,/\u2014|\b(?:isn|wasn|weren|didn|doesn|don|won|can|couldn|shouldn|wouldn|haven|hasn|hadn)['’]t\b|\b(?:you|we|they|it|that|there)['’](?:re|ve|ll|d|s)\b/i);
    for(const p of r.players){
      const lines=scoreBreakdown(p,r);assert.equal(lines.reduce((sum,line)=>sum+line.points,0),p.delta);
      assert.doesNotMatch(JSON.stringify([lines,resultDetails(p,r),resultOutcome(p,r),personalResult(p,r)]),/\u2014|\b(?:isn|wasn|weren|didn|doesn|don|won|couldn|shouldn|wouldn|haven|hasn|hadn)['’]t\b|\b(?:you|we|they|it|that|there)['’](?:re|ve|ll|d|s)\b/i);
    }
    assert.equal(JSON.stringify(r),before);
  }
  assert.equal(pointsLabel(-3),'−3');assert.equal(pointsLabel(4),'+4');assert.equal(pointsLabel(0),'0');
});
test('combined story names the murderer, accomplice and verdict',()=>{
 const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',false);storyVote(g,'p3','p0');
 const story=roundSummary(storyResults(g));
 assert.equal(story.body,'Alice murdered Ben with help from Jamie, but Court caught Alice. Jamie got away without suspicion.');
});
test('three-Killer summaries credit all performers and distinguish suspected from unnoticed',()=>{
 const g=storyGame(10);for(const [id,did] of [['p0',true],['p1',true],['p2',false]])storyReport(g,id,'p3',did);
 storyVote(g,'p4','p0');storyVote(g,'p5','p0');storyVote(g,'p6','p1');
 const story=roundSummary(storyResults(g));
 assert.equal(story.body,'Alice and Jamie murdered Charlie with help from Ben, but Court caught Alice. Jamie drew suspicion and got away. Ben got away without suspicion.');
});
test('failed murders use player names and everyday language when nobody submitted a report',()=>{
 const g=storyGame(10),r=storyResults(g),story=roundSummary(r);
 assert.equal(story.body,'Alice, Jamie and Ben failed to complete a murder. No Innocents voted, so Court caught nobody.');
 assert.deepEqual(resultDetails(storyPlayer(r,'p0'),r,'p0',false),[]);
});

test('two Killers completing tasks on different Innocents explain why neither murder succeeded',()=>{
 const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p3',true);
 const r=storyResults(g),before=JSON.stringify(r);
 assert.equal(roundSummary(r).body,'Alice tried to murder Ben. Jamie tried to murder Charlie. Those attempts failed because the Killers reported different victims. No Innocents voted, so Court caught nobody.');
 assert.equal(JSON.stringify(r),before);
 assert.ok(r.players.every(p=>!p.murdered&&!p.killed&&!p.accomplice));
});
test('three separate attempts are named after a single explanation about coordination',()=>{
 const g=storyGame(10);for(const [id,target] of [['p0','p3'],['p1','p4'],['p2','p5']])storyReport(g,id,target,true);
 const body=roundSummary(storyResults(g)).body;
 assert.equal(body,'Alice tried to murder Charlie. Jamie tried to murder Robin. Ben tried to murder Sam. Those attempts failed because the Killers reported different victims. No Innocents voted, so Court caught nobody.');
});
test('a name-only report for a different victim cannot confirm the actual attempt',()=>{
 const g=storyGame();storyReport(g,'p0','p2',true);storyReport(g,'p1','p3',false);
 assert.equal(roundSummary(storyResults(g)).body,'Alice tried to murder Ben. Only one Killer reported Ben, so the murder failed. No Innocents voted, so Court caught nobody.');
});
test('three Killers with only one matching report explain why the attempt failed',()=>{
 const g=storyGame(10);storyReport(g,'p0','p3',true);storyReport(g,'p1',null,false);
 assert.equal(roundSummary(storyResults(g)).body,'Alice tried to murder Charlie. Only one Killer reported Charlie, so the murder failed. No Innocents voted, so Court caught nobody.');
});
test('a successful majority is not described as failed coordination when a minority attacks elsewhere',()=>{
 const g=storyGame(10);storyReport(g,'p0','p3',true);storyReport(g,'p1','p3',false);storyReport(g,'p2','p4',true);
 const story=roundSummary(storyResults(g));
 assert.equal(story.body,'Alice murdered Charlie with help from Jamie. No Innocents voted, so Court caught nobody.');
 assert.deepEqual(story.notes,['Ben tried to murder Robin. That attempt failed.']);
});
test('no completed task, a fellow Killer target and a solo round do not blame coordination',()=>{
 for(const count of [3,8,10]){
  const g=storyGame(count),r=storyResults(g);
  assert.doesNotMatch(roundSummary(r).body,/reported different victims|Only one Killer reported/);
 }
 const g=storyGame();storyReport(g,'p0','p1',true);storyReport(g,'p1',null,false);
 assert.doesNotMatch(roundSummary(storyResults(g)).body,/reported different victims|Only one Killer reported/);
});


test('a shared task can be a successful murder and a spotted attempt in the same round',()=>{
  const g=storyGame();g.roundRulesVersion=13;
  storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',true);
  applyAction(g,'p2',{type:'ballot',targets:['p1'],suspectedAttackerIds:['p1']},storyNow);
  storyVote(g,'p3','p1');
  const r=storyResults(g);
  assert.deepEqual(roundSummary(r),{
    title:'Murder and attempted murder',hasMurder:true,
    body:'Alice murdered Ben. Ben spotted Jamie’s attempt. Court caught Jamie. Alice got away without suspicion.',notes:[],
  });
  const victim=storyPlayer(r,'p2'), spotted=storyPlayer(r,'p1'), unspotted=storyPlayer(r,'p0');
  assert.equal(personalResult(victim,r),'You were murdered by Alice. You spotted the attempt by Jamie.');
  assert.match(resultOutcome(spotted,r),/attempted to murder Ben, who spotted the attempt/);
  assert.deepEqual([unspotted.delta,spotted.delta,victim.delta],[4,1,4]);
  assert.deepEqual(scoreBreakdown(spotted,r),[{text:'Murder attempt, but caught',points:1}]);
  assert.deepEqual(r.murdererIds,['p0','p1']);
});
test('spotting every performer gives an attempt-only card while retaining completed-task points',()=>{
  const g=storyGame();g.roundRulesVersion=13;
  storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',true);
  applyAction(g,'p2',{type:'ballot',targets:['p0','p1'],suspectedAttackerIds:['p0','p1']},storyNow);
  const r=storyResults(g),story=roundSummary(r);
  assert.equal(story.title,'Attempted murder');assert.equal(story.hasMurder,false);
  assert.match(story.body,/Ben spotted attempts by Alice and Jamie/);
  assert.doesNotMatch(story.body,/murdered Ben/);
  assert.equal(personalResult(storyPlayer(r,'p2'),r),'You spotted attempts by Alice and Jamie.');
  assert.deepEqual([storyPlayer(r,'p0').delta,storyPlayer(r,'p1').delta,storyPlayer(r,'p2').delta],[1,1,6]);
});
test('the attempt note distinguishes explicit No from a skipped or missing answer',()=>{
  for(const verdict of ['accuse','no-killer','missed']){
    const g=storyGame(2);g.roundRulesVersion=13;
    storyReport(g,'p0','p1',true);
    if(verdict!=='missed')storyVote(g,'p1',verdict==='accuse'?'p0':null);
    const story=roundSummary(storyResults(g));
    assert.equal(story.title,'Successful murder');
    if(verdict==='accuse')assert.deepEqual(story.notes,['Jamie did not spot the attempt.']);
    else assert.deepEqual(story.notes,[]);
  }
});
test('naming a real attacker alongside a wrong name still identifies their attempt',()=>{
  const g=storyGame();g.roundRulesVersion=13;
  storyReport(g,'p0','p2',true);storyReport(g,'p1','p2',true);
  applyAction(g,'p2',{type:'ballot',targets:['p1','p3'],suspectedAttackerIds:['p1','p3']},storyNow);
  const r=storyResults(g);
  assert.equal(storyPlayer(r,'p2').awareness.points,0);
  assert.match(roundSummary(r).body,/Ben spotted Jamie’s attempt/);
});


test('an explicit No with no accusation against the actual attacker uses the unsuspecting line',()=>{
  const g=storyGame(3);g.roundRulesVersion=13;
  storyReport(g,'p0','p1',true);storyVote(g,'p1','p2');storyVote(g,'p2','p0');
  const story=roundSummary(storyResults(g));
  assert.equal(story.title,'Successful murder');
  assert.deepEqual(story.notes,['Jamie did not suspect a thing.']);
});
