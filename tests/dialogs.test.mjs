import {test} from 'node:test';
import assert from 'node:assert/strict';
import {concealDialog,dialogAfterUpdate} from '../lib/game/dialogs.mjs';

const player={me:{isAdmin:false},phase:'playing',secret:{mission:{id:'one'}}};
const master={...player,me:{isAdmin:true}};

test('leaving the browser hides private information but keeps public help open',()=>{
  for(const name of ['code','switchPlayer','leave','adminHandover','changeMission','missionChange','killerReveal','ballot','disputeVote']){
    assert.equal(concealDialog(name),null,name);
  }
  assert.equal(concealDialog('rules'),'rules');
  assert.equal(concealDialog(null),null);
});

test('ordinary updates preserve a ballot, changing round or phase closes it',()=>{
  const voting={...player,phase:'voting'};
  assert.equal(dialogAfterUpdate('ballot',voting,voting,false),'ballot');
  assert.equal(dialogAfterUpdate('ballot',voting,{...player,phase:'results'},true),null);
});

test('a handover withdraws Game Master controls and protects the new Game Master',()=>{
  for(const name of ['roundtable','finishVoting','end','roundStart','finishGame']){
    assert.equal(dialogAfterUpdate(name,master,player,false),null,name);
  }
  assert.equal(dialogAfterUpdate('leave',player,master,false),'adminHandover');
});

test('a replacement task invalidates the old request confirmation',()=>{
  assert.equal(dialogAfterUpdate('changeMission',player,player,false),'changeMission');
  for(const status of ['expired','rejected']){
    const locked={...player,secret:{...player.secret,missionChange:{status}}};
    assert.equal(dialogAfterUpdate('changeMission',player,locked,false),null);
    assert.equal(dialogAfterUpdate('missionChange',player,locked,false),'missionChange');
  }
  assert.equal(dialogAfterUpdate('changeMission',player,{...player,secret:{mission:{id:'two'}}},false),null);
});

test('an open dispute interrupts round setup and a recorded vote closes the review',()=>{
  const review={...master,phase:'results',dispute:{status:'open'}};
  for(const name of ['attendance','roundStart','finishGame','end']){
    assert.equal(dialogAfterUpdate(name,review,review,false),null,name);
  }
  assert.equal(dialogAfterUpdate('disputeVote',review,review,false),'disputeVote');
  assert.equal(dialogAfterUpdate('disputeVote',review,{...review,dispute:{status:'open',myVote:'keep'}},false),null);
});
