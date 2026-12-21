import assert from 'node:assert/strict';
import test from 'node:test';
import {makeGame,addPlayer,startRound,openVoting,finishRound,applyAction,publicView,ROUND_RULES_VERSION} from '../lib/game/engine.mjs';
import {VICTIM_SPOTTED_SCORING_VERSION} from '../lib/game/independent-murders.mjs';
import {playerOutcomeBadges,personalResult,roundSummary,resultOutcome,scoreBreakdown,killerVerdict} from '../lib/game/presentation.mjs';
import {gameStandings} from '../lib/game/standings.mjs';

const now=1800000000000;
function game(count=9,killers=3){
  const g=makeGame('ABC234','Independent murders',{id:'p0',name:'Sam'},now);
  for(let i=1;i<count;i++)addPlayer(g,{id:'p'+i,name:'Player '+i});
  startRound(g,now,n=>n-1,count===2?undefined:killers);
  assert.equal(g.roundRulesVersion,ROUND_RULES_VERSION);
  return g;
}
const send=(g,id,action)=>applyAction(g,id,{type:'ballot',round:g.round,...action},now);
const murder=(g,id,target,killerGuesses)=>send(g,id,{target,performed:!!target,...(killerGuesses===undefined?{}:{killerGuesses})});
const accuse=(g,id,targets,attackers=[])=>send(g,id,{...(g.traitorCount>1?{targets}:{target:targets[0]??null}),suspectedAttackerIds:attackers});
const p=(g,id)=>g.results.players.find(player=>player.id===id);
function finish(g){
  if(g.phase==='voting')finishRound(g,now);
  for(const player of g.results.players){
    for(const viewer of [player.id,'guest'])assert.equal(scoreBreakdown(player,g.results,viewer).reduce((n,row)=>n+row.points,0),player.delta);
    assert.equal(player.accomplice,undefined);
  }
  assert.equal(g.results.accompliceIds,undefined);
  return g.results;
}

test('Three independent Killers can murder three different Innocents',()=>{
  const g=game();openVoting(g);
  murder(g,'p0','p3',['p1','p2']);murder(g,'p1','p4',['p0','p5']);murder(g,'p2','p5',[]);
  accuse(g,'p6',['p7']);accuse(g,'p7',['p8']);accuse(g,'p8',['p6']);
  const r=finish(g);
  assert.deepEqual(r.murderedIds,['p3','p4','p5']);
  assert.deepEqual(r.murdererIds,['p0','p1','p2']);
  assert.deepEqual(r.players.slice(0,3).map(x=>x.delta),[12,8,8]);
  assert.ok(r.murderGroups.every(group=>group.performerIds.length===1));
  assert.equal(roundSummary(r).sections.filter(s=>s.kind==='coordinated').length,0);
  assert.equal(personalResult(p(g,'p4'),r),'You were murdered by Player 1.');
  assert.ok(r.players.slice(0,3).every(x=>x.coordination===undefined));
  assert.ok(r.players.slice(0,3).every(x=>x.completedMurderTask));
  assert.ok(gameStandings(g.players,g.history).slice(0,3).every(x=>x.murdersCompleted===1));
});

test('Each unnoticed murder names its own victim across Court verdicts and viewers',()=>{
  const g=game();openVoting(g);
  murder(g,'p0','p3');murder(g,'p1','p4');murder(g,'p2','p5');
  accuse(g,'p3',['p0']);accuse(g,'p4',['p0']);accuse(g,'p5',['p1']);
  const r=finish(g);
  for(const viewer of g.active){
    const line=id=>scoreBreakdown(p(g,id),r,viewer)[0].text;
    assert.equal(line('p0'),'Murder went unnoticed by Player 3. Identified by Court');
    assert.equal(line('p1'),'Murder went unnoticed by Player 4. Suspected by Court');
    assert.equal(line('p2'),'Murder went unnoticed by Player 5. No votes against '+(viewer==='p2'?'you':'Player 2'));
  }
});

test('A two-Killer coordinated attack and independent spotted attempt coexist',()=>{
  const g=game();openVoting(g);
  murder(g,'p0','p3',['p1']);murder(g,'p1','p3',['p0']);murder(g,'p2','p4',[]);
  accuse(g,'p3',['p1'],['p1']);
  accuse(g,'p4',['p2'],['p2']);
  accuse(g,'p5',['p1']);accuse(g,'p6',['p1']);accuse(g,'p7',['p1','p2']);accuse(g,'p8',['p2']);
  const r=finish(g);
  assert.deepEqual(r.murderedIds,['p3']);assert.deepEqual(r.murdererIds,['p0']);
  assert.deepEqual(r.players.slice(0,5).map(x=>x.delta),[14,5,1,9,9]);
  assert.deepEqual(p(g,'p0').coordination,{partnerIds:['p1'],points:4});
  assert.deepEqual(p(g,'p1').coordination,{partnerIds:['p0'],points:2});
  assert.equal(p(g,'p2').coordination,undefined);
  assert.equal(killerVerdict(p(g,'p0'),r),'','The vote count already shows zero votes');
  const story=roundSummary(r);
  assert.deepEqual(story.sections.map(section=>section.kind),['coordinated','attempt','neutral']);
  assert.equal(story.sections[0].daggers,2);
  assert.equal(story.sections[0].text,'Sam murdered Player 3. Player 3 spotted Player 1’s attempt.');
  assert.equal(story.sections[1].text,'Player 4 spotted Player 2’s attempt.');
  assert.deepEqual(playerOutcomeBadges(p(g,'p3'),r),['murdered','attempted']);
  assert.deepEqual(playerOutcomeBadges(p(g,'p4'),r),['attempted']);
  assert.match(personalResult(p(g,'p3'),r),/You were murdered by Sam. You spotted the attempt by Player 1/);
  assert.match(resultOutcome(p(g,'p2'),r),/attempted to murder Player 4/);
  assert.deepEqual(scoreBreakdown(p(g,'p0'),r).map(row=>row.points),[8,4,2]);
  assert.equal(scoreBreakdown(p(g,'p0'),r)[0].text,'Murder went unnoticed by Player 3. No votes against you');
  assert.equal(scoreBreakdown(p(g,'p1'),r)[0].text,'Attempt spotted by Player 3');
});

for(const spot of [false,true]){
  test('Three-Killer coordination with every performer '+(spot?'spotted':'unspotted'),()=>{
    const g=game();openVoting(g);
    for(const id of ['p0','p1','p2'])murder(g,id,'p3',[]);
    if(spot)accuse(g,'p3',['p0','p1','p2'],['p0','p1','p2']);
    else accuse(g,'p4',['p5']);
    const r=finish(g);
    assert.equal(roundSummary(r).sections.find(section=>section.kind==='coordinated').daggers,3);
    assert.match(roundSummary(r).sections.find(section=>section.kind==='coordinated').text,spot?/Player 3 spotted attempts by Sam, Player 1 and Player 2/:/all murdered/);
    assert.deepEqual(r.players.slice(0,3).map(x=>x.delta),spot?[3,3,3]:[12,12,12]);
    assert.ok(scoreBreakdown(p(g,'p0'),r,'p3').some(row=>row.text===(spot?'Coordinated attempt with Player 1 and Player 2':'Coordinated with Player 1 and Player 2')));
    assert.deepEqual(r.murderedIds,spot?[]:['p3']);
    assert.deepEqual(playerOutcomeBadges(p(g,'p3'),r),spot?['attempted']:['murdered']);
    if(spot)assert.equal(p(g,'p3').delta,19);
    assert.equal(gameStandings(g.players,g.history).filter(x=>x.murdersCompleted===1).length,3);
  });
}

for(const court of ['clear','suspected','caught','no votes'])for(const together of [false,true]){
  test('Group score '+court+' '+(together?'coordinated':'independent'),()=>{
    const g=game(6,2);openVoting(g);
    murder(g,'p0','p2',[]);murder(g,'p1',together?'p2':'p3',[]);
    if(court==='clear')accuse(g,'p2',['p3']);
    if(court==='caught')accuse(g,'p2',['p0']);
    if(court==='suspected'){
      accuse(g,'p2',['p0','p4']);accuse(g,'p3',['p4']);
    }
    finish(g);
    const expected={'clear':8,'suspected':6,'caught':4,'no votes':4}[court]+(together?4:0);
    assert.equal(p(g,'p0').delta,expected);
    assert.equal(p(g,'p0').coordination?.points,together?4:undefined);
  });
}

for(const count of [5,9])for(const version of [VICTIM_SPOTTED_SCORING_VERSION,18,ROUND_RULES_VERSION]){
  const scenarios=[
    ['clear',6, 'p1', []],
    ['suspected',version===VICTIM_SPOTTED_SCORING_VERSION?3:4,'p1',[]],
    ['identified',2,'p1',[]],
    ['spotted',1,'p1',['p0']],
    ['no votes',3,'p1',[]],
    ['no murder, suspected',0,null,[]],
    ['no murder, identified',-2,null,[]],
  ];
  for(const [outcome,points,target,attackers] of scenarios)test(`Solo Killer, ${count} players, rules ${version}: ${outcome}`,()=>{
    let g=game(count,1);
    g.roundRulesVersion=version;
    openVoting(g);
    murder(g,'p0',target);
    if(outcome==='clear')accuse(g,'p2',['p4']);
    if(outcome.includes('suspected')||outcome==='spotted'){
      accuse(g,'p1',['p0'],attackers);
      accuse(g,'p2',['p4']);accuse(g,'p3',['p4']);
      assert.equal(g.ballots.p1.targetId,'p0');
    }
    if(outcome.includes('identified')){
      accuse(g,'p2',['p0']);accuse(g,'p3',['p0']);
    }
    g=JSON.parse(JSON.stringify(g));
    const r=finish(g),killer=p(g,'p0');
    const expected=version>=19?points*2:points;
    assert.equal(killer.delta,expected);
    assert.equal(killer.suspected,outcome.includes('suspected')||outcome==='spotted');
    assert.equal(killer.caught,outcome.includes('identified'));
    assert.equal(r.rulesVersion,version);
    assert.equal(scoreBreakdown(killer,r)[0].points,expected);
  });
}

test('No murder and mistaken attacks cannot earn coordination points; guesses remain available',()=>{
  const g=game();openVoting(g);
  murder(g,'p0','p1',['p1','p2']);murder(g,'p1',null,['p0']);murder(g,'p2','p1',['p0','p4']);
  accuse(g,'p3',['p0']);accuse(g,'p4',['p0']);
  const r=finish(g);
  assert.deepEqual(r.murderedIds,[]);assert.deepEqual(r.murdererIds,[]);
  assert.deepEqual(r.attempts[0].performerIds,['p0','p2']);
  assert.deepEqual(r.players.slice(0,3).map(x=>x.delta),[-4,1,-4]);
  assert.deepEqual(playerOutcomeBadges(p(g,'p1'),r),['mistaken']);
  assert.equal(p(g,'p1').penalties.traitorTarget,-1);
  assert.equal(p(g,'p0').penalties.mistakenAttack,-4);
  assert.ok(r.players.every(x=>!x.coordination));
  assert.match(roundSummary(r).sections[0].text,/fellow Killer/);
  assert.match(personalResult(p(g,'p1'),r),/tried to murder you, a fellow Killer/);
});

test('Guess answers are limited, do not affect Court, and stay private until the round closes',()=>{
  const g=game();applyAction(g,'p0',{type:'revealKillers',round:1},now);
  addPlayer(g,{id:'late',name:'Taylor'});
  openVoting(g);
  assert.throws(()=>murder(g,'p0','p3',['p1']),/question is not available/);
  assert.throws(()=>murder(g,'p1','p3',['p1']),/Choose different/);
  assert.throws(()=>murder(g,'p1','p3',['p0','p0']),/Choose different/);
  assert.throws(()=>murder(g,'p1','p3',['p0','p2','p3']),/Choose different/);
  assert.throws(()=>murder(g,'p1','p3',['late']),/Choose different/);
  assert.throws(()=>murder(g,'p1','p3','p0'),/Choose different/);
  assert.throws(()=>send(g,'p3',{targets:['p1'],suspectedAttackerIds:[],killerGuesses:['p2']}),/question is not available/);
  assert.throws(()=>send(g,'p1',{target:'p3',performed:false}),/Choose No murder/);
  assert.deepEqual(g.ballots,{});
  murder(g,'p0','p3');murder(g,'p1','p3',['p0','p3']);
  for(const id of ['p0','p2','p3','late']){
    const view=publicView(g,id,now);
    assert.equal(view.results,null);
    assert.equal(view.myBallot?.killerGuesses,undefined);
    assert.ok(view.players.every(player=>player.killerGuesses===undefined&&player.identification===undefined&&player.role===undefined));
  }
  assert.deepEqual(publicView(g,'p1',now).myBallot.killerGuesses,['p0','p3']);
  assert.throws(()=>murder(g,'p1','p3',['p0','p2']),/locked/);
  murder(g,'p2',null,['p0','p1']);
  const r=finish(g);
  assert.ok(r.players.every(player=>player.votes===0&&!player.caught));
  assert.equal(p(g,'p0').delta,4);
  assert.equal(p(g,'p0').identification,undefined);
  assert.deepEqual(p(g,'p1').identification,{selectedIds:['p0','p3'],correctIds:['p0'],wrongIds:['p3'],points:0});
  assert.equal(p(g,'p2').delta,4);
  assert.equal(p(g,'p0').killerRevealCost,4);
  assert.deepEqual(publicView(g,'late',now).results,r);
});

test('A solo Killer and two-player Killer cannot submit guesses',()=>{
  for(const count of [2,3,6]){
    const g=game(count,1);openVoting(g);
    assert.throws(()=>murder(g,'p0','p1',['p1']),/question is not available/);
    murder(g,'p0','p1');if(count>2)accuse(g,'p2',['p1']);else accuse(g,'p1',[]);
    finish(g);
    assert.equal(p(g,'p0').identification,undefined);
    assert.equal(p(g,'p0').delta,count===2?6:12);
  }
});

test('New bonuses and penalties are reversed exactly once when a stored round is discarded',()=>{
  let g=game(6,2);openVoting(g);
  murder(g,'p0','p2',['p1']);murder(g,'p1','p2',['p3']);accuse(g,'p2',['p0'],['p0']);finish(g);
  const saved=g.players.map(player=>player.score);
  assert.ok(saved.some(score=>score>0));
  g=JSON.parse(JSON.stringify(g));
  applyAction(g,'p0',{type:'openDispute',round:1},now);
  for(const id of g.active.slice(0,4))applyAction(g,id,{type:'disputeVote',round:1,choice:'discard'},now);
  assert.ok(g.players.every(player=>player.score===0));
  assert.ok(g.results.players.every(player=>player.delta===0&&player.originalDelta===saved[Number(player.id.slice(1))]));
  assert.ok(gameStandings(g.players,g.history).every(player=>player.roundsPlayed===0&&player.murdersCompleted===0));
  assert.deepEqual(playerOutcomeBadges(p(g,'p2'),g.results),[]);
  assert.deepEqual(scoreBreakdown(p(g,'p0'),g.results),[{text:'Round discarded; no points counted',points:0}]);
  assert.throws(()=>applyAction(g,'p5',{type:'disputeVote',round:1,choice:'discard'},now),/closed/);
  applyAction(g,'p0',{type:'openAttendance',round:1,check:0},now);
  applyAction(g,'p0',{type:'optInWaiting',round:1,check:1},now);
  const history=structuredClone(g.history);
  applyAction(g,'p0',{type:'nextRound',round:1,check:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);
  assert.equal(g.roundRulesVersion,ROUND_RULES_VERSION);
  assert.deepEqual(g.history,history);
  assert.deepEqual(g.ballots,{});
});

test('A saved in-progress version 14 round retains accomplice scoring and historical presentation',()=>{
  const g=game(6,2);g.roundRulesVersion=14;openVoting(g);
  send(g,'p0',{target:'p2',performed:true});
  send(g,'p1',{target:'p2',performed:false});accuse(g,'p2',['p0'],['p0']);
  finishRound(g,now);
  assert.equal(p(g,'p0').delta,2);assert.equal(p(g,'p1').delta,1);
  assert.deepEqual(g.results.accompliceIds,['p1']);
  assert.equal(g.results.murderGroups,undefined);
  assert.equal(roundSummary(g.results).title,'Attempted murder');
});

test('A spotted independent Killer earns one point even when Court identifies a different Killer',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0','p2',['p1']);
  murder(g,'p1','p3',[]);
  accuse(g,'p2',['p0'],['p0']);
  accuse(g,'p3',['p1']);accuse(g,'p4',['p1']);accuse(g,'p5',['p1']);
  const r=finish(g);
  assert.equal(p(g,'p0').caught,false);assert.equal(p(g,'p0').suspected,true);
  assert.equal(p(g,'p0').delta,3);assert.equal(p(g,'p1').delta,4);
  assert.equal(p(g,'p2').delta,9);assert.equal(p(g,'p3').delta,4);
  assert.equal(killerVerdict(p(g,'p0'),r),'Spotted by Player 2 · Suspected by Court');
  assert.equal(killerVerdict(p(g,'p1'),r),'Identified by Court');
  assert.deepEqual(scoreBreakdown(p(g,'p0'),r).map(row=>row.points),[1,2]);
  assert.match(roundSummary(r).sections.find(s=>s.kind==='attempt').text,/Player 2 spotted Sam’s attempt/);
  assert.match(roundSummary(r).sections.find(s=>s.kind==='murder').text,/Player 1 murdered Player 3. Player 3 did not spot the attempt/);
  assert.match(roundSummary(r).sections.find(s=>s.title==='Court').text,/Court identified Player 1 as a Killer/);
});
test('An incorrect attacker guess cannot reduce a Killer’s murder points',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0','p2');murder(g,'p1','p3');
  accuse(g,'p2',['p1'],['p1']);accuse(g,'p3',['p0'],['p0']);
  const r=finish(g);
  assert.deepEqual(r.murderedIds,['p2','p3']);
  assert.deepEqual(r.players.slice(0,4).map(player=>player.delta),[4,4,4,4]);
  assert.ok(r.murderGroups.every(group=>group.spottedIds.length===0));
  assert.match(roundSummary(r).sections.find(s=>s.title==='Court').text,/tied for the most votes/);
  assert.ok(r.players.slice(0,2).every(player=>killerVerdict(player,r)==='Identified by Court'));
});
test('Incorrect attacker guesses explain whether each suspect is an Innocent or a Killer',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0','p2');murder(g,'p1','p3');
  accuse(g,'p2',['p1','p4'],['p1','p4']);
  accuse(g,'p3',['p1'],['p1']);
  const r=finish(g),victim=p(g,'p2');
  assert.deepEqual(scoreBreakdown(victim,r).slice(-2),[
    {text:'Player 1 did not attempt to murder you. They were a Killer',points:-2},
    {text:'Player 4 did not attempt to murder you. They were an Innocent',points:-2},
  ]);
  assert.deepEqual(scoreBreakdown(victim,r,'p5').slice(-2),[
    {text:'Player 1 did not attempt to murder Player 2. They were a Killer',points:-2},
    {text:'Player 4 did not attempt to murder Player 2. They were an Innocent',points:-2},
  ]);
  assert.ok(scoreBreakdown(p(g,'p3'),r).some(row=>row.text==='Spotted a murder attempt by Player 1'&&row.points===3));
});
test('In a coordinated attack the spotted and unspotted bonuses are independent',()=>{
  const g=game(6,2);applyAction(g,'p0',{type:'revealKillers',round:1},now);
  openVoting(g);murder(g,'p0','p2');murder(g,'p1','p2',['p0']);
  accuse(g,'p2',['p0'],['p0']);accuse(g,'p3',['p1']);accuse(g,'p4',['p1']);
  const r=finish(g);
  assert.deepEqual(r.players.slice(0,2).map(player=>player.delta),[-1,10]);
  assert.deepEqual(p(g,'p0').coordination,{partnerIds:['p1'],points:2});
  assert.deepEqual(p(g,'p1').coordination,{partnerIds:['p0'],points:4});
  assert.ok(scoreBreakdown(p(g,'p0'),r).some(row=>row.text==='Coordinated attempt with Player 1'&&row.points===2));
  assert.ok(scoreBreakdown(p(g,'p1'),r).some(row=>row.text==='Coordinated with Sam'&&row.points===4));
  assert.equal(p(g,'p0').identification,undefined);
  assert.equal(p(g,'p0').killerRevealCost,4);
  assert.equal(p(g,'p0').caught,false);
  assert.equal(p(g,'p1').caught,true);
  assert.deepEqual(r.murderedIds,['p2']);
  const story=roundSummary(r);
  assert.equal(story.sections[0].daggers,2);
  assert.equal(story.title,'Murder and attempted murder');
  assert.deepEqual(story.sections.map(s=>s.title),['Coordinated attack','Court']);
});
for(const courtIdentified of [true,false])test('Sole group Killer spotted by their victim, identified by Court='+courtIdentified,()=>{
  const g=game(5,1);openVoting(g);murder(g,'p0','p1');
  accuse(g,'p1',['p0'],['p0']);
  if(!courtIdentified){accuse(g,'p2',['p3']);accuse(g,'p4',['p3']);}
  const r=finish(g);
  assert.equal(p(g,'p0').caught,courtIdentified);
  assert.equal(p(g,'p0').delta,2);
  assert.deepEqual(scoreBreakdown(p(g,'p0'),r),[{text:'Attempt spotted by Player 1',points:2}]);
  if(!courtIdentified)assert.match(roundSummary(r).body,/Court wrongly accused Player 3, an Innocent/);
});
test('A no-murder Killer identified by Court still loses four points and cannot be spotted',()=>{
  const g=game(6,2);openVoting(g);murder(g,'p0',null);murder(g,'p1',null);
  accuse(g,'p2',['p0'],['p0']);accuse(g,'p3',['p0']);const r=finish(g);
  assert.equal(p(g,'p0').delta,-4);assert.equal(p(g,'p2').delta,4);
  assert.equal(killerVerdict(p(g,'p0'),r),'Identified by Court');
  assert.ok(!roundSummary(r).sections.some(section=>section.kind==='attempt'));
});
test('A saved version 15 coordinated attempt keeps its original full task score and two-point bonus',()=>{
  const g=game(6,2);g.roundRulesVersion=15;openVoting(g);
  murder(g,'p0','p2',['p1']);murder(g,'p1','p2');
  accuse(g,'p2',['p0'],['p0']);accuse(g,'p3',['p1']);accuse(g,'p4',['p1']);
  const r=finish(g);
  assert.equal(p(g,'p0').delta,6);assert.equal(p(g,'p1').delta,4);
  assert.equal(p(g,'p0').coordination.points,2);assert.equal(killerVerdict(p(g,'p0'),r),'Suspected');
  assert.match(roundSummary(r).body,/Court caught Player 1/);
});

test('An Innocent can correctly accuse Sam and still miss the attempt, without repeating the Court verdict',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0','p2');murder(g,'p1',null);
  accuse(g,'p2',['p0']);accuse(g,'p3',['p0']);
  const results=finish(g),victim=p(g,'p2');
  assert.equal(resultOutcome(victim,results),'You correctly accused Sam, but missed the attempt on your life.');
  assert.equal(resultOutcome(victim,results,'p3'),'Player 2 correctly accused Sam, but missed the attempt on their life.');
  assert.deepEqual(scoreBreakdown(victim,results),[{text:'Correctly accused Sam',points:6},{text:'Missed a murder attempt',points:-2}]);
  assert.equal(victim.delta,4);
});

test('Mutual mistaken attacks cost each Killer four points for attacking and one for being targeted',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0','p1',[]);murder(g,'p1','p0',[]);
  const r=finish(g);
  for(const player of r.players.slice(0,2)){
    assert.equal(player.delta,-5);
    assert.deepEqual(player.penalties,{mistakenAttack:-4,traitorTarget:-1});
  }
});

test('Rounds already in progress keep the original mistaken attack scoring',()=>{
  const g=game(6,2);g.roundRulesVersion=17;openVoting(g);
  murder(g,'p0','p1',[]);murder(g,'p1',null,[]);
  assert.deepEqual(finish(g).players.slice(0,2).map(player=>player.delta),[-2,0]);
});

for(const version of [18,19])test('A saved game keeps one points scale across rounds, version '+version,()=>{
  let g=game(6,2);
  g.roundRulesVersion=version;
  const expected=version===19?[14,5,9,6,-4,-4]:[7,2,4,3,-2,-2];
  for(let round=1;round<=2;round++){
    const killers=g.active.filter(id=>g.roles[id]==='traitor');
    const innocents=g.active.filter(id=>g.roles[id]==='faithful');
    const [a,b]=killers,[victim,witness]=innocents;
    assert.equal(publicView(g,a,now).secret.killerReveal.cost,version===19?4:2);
    openVoting(g);
    murder(g,a,victim,[b]);murder(g,b,victim,[a]);
    accuse(g,victim,[b],[b]);accuse(g,witness,[b]);
    const result=finish(g);
    assert.equal(result.rulesVersion,version);
    assert.deepEqual([...killers,...innocents].map(id=>p(g,id).delta),expected);
    assert.deepEqual(scoreBreakdown(p(g,witness),result).map(row=>row.points),[expected[3]]);
    assert.deepEqual(scoreBreakdown(p(g,b),result).map(row=>row.points),version===19?[1,2,2]:[0,1,1]);
    for(const player of g.players){
      assert.equal(player.score,g.history.reduce((sum,r)=>sum+r.players.find(row=>row.id===player.id).delta,0));
    }
    if(round===1){
      g=JSON.parse(JSON.stringify(g));
      applyAction(g,g.adminId,{type:'openAttendance',round,check:0},now);
      applyAction(g,g.adminId,{type:'optInWaiting',round,check:1},now);
      applyAction(g,g.adminId,{type:'nextRound',round,check:1,expectedFinalRound:null,asFinal:false},now,n=>n-1);
    }
  }
});

test('Only routine zero explanations disappear, including for another viewer',()=>{
  const g=game(6,2);openVoting(g);
  murder(g,'p0',null,[]);murder(g,'p1','p2',[]);
  accuse(g,'p3',['p1']);const r=finish(g);
  for(const viewer of g.active){
    const killerLines=scoreBreakdown(p(g,'p0'),r,viewer);
    assert.equal(killerLines.length,1);
    assert.match(killerLines[0].text,/Reported No murder/);
    assert.equal(killerLines[0].points,0);
    assert.deepEqual(scoreBreakdown(p(g,'p3'),r,viewer),[{text:'Correctly accused Player 1',points:6}]);
  }
});

test('Partial credit for two accusations and one spotted attack, with separate wrong names',()=>{
  const g=game();openVoting(g);
  murder(g,'p0','p3');murder(g,'p1','p3');murder(g,'p2',null);
  accuse(g,'p3',['p0','p1','p4'],['p0','p4']);
  const r=finish(g),player=p(g,'p3');
  assert.deepEqual(scoreBreakdown(player,r).map(row=>row.points),[8,-4,3,-2]);
  assert.equal(player.delta,5);
});
