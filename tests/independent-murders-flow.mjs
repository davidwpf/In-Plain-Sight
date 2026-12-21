import {testGameName} from './fixture-name.mjs';
import assert from 'node:assert/strict';
const origin=process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173';
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname))throw new Error('This test only runs against a local preview.');

async function raw(action,actor){
  const response=await fetch(origin+'/api/game',{
    method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json',...(actor?{Authorization:'Bearer '+actor.token}:{})},
    body:JSON.stringify({...action,...(actor?{code:actor.view.code}:{})}),
  });
  return {status:response.status,body:await response.json()};
}
async function act(action,actor){
  const r=await raw(action,actor);
  assert.ok(r.status===200||r.status===201,r.body.error);
  return r.body;
}
async function read(actor){
  const response=await fetch(origin+'/api/game?code='+actor.view.code,{headers:{Authorization:'Bearer '+actor.token}});
  assert.equal(response.status,200);
  return response.json();
}
const id=actor=>actor.view.me.id;
const host=await act({type:'create',name:'Master',gameName:testGameName('Independent murder API'),passcode:'4928'});
try{
  const actors=[host];
  for(let i=1;i<9;i++)actors.push(await act({type:'join',code:host.view.code,invite:host.view.inviteKey,name:'Guest '+i,passcode:'4928'}));
  await act({type:'start',round:0,asFinal:false,expectedFinalRound:null,killerCount:3},host);
  const views=await Promise.all(actors.map(read));
  const [a,b,c]=actors.filter((_,i)=>views[i].secret.role==='traitor');
  const [v,w,x,y,z,q]=actors.filter((_,i)=>views[i].secret.role==='faithful');
  await act({type:'revealKillers',round:1},c);
  await act({type:'roundtable'},host);
  const report=(target,killerGuesses)=>({type:'ballot',round:1,target,performed:!!target,...(killerGuesses===undefined?{}:{killerGuesses})});
  for(const [actor,action] of [[a,report(id(v),[id(a)])],[c,report(id(w),[id(a)])],[a,report(id(v),[id(b),id(b)])],[v,{type:'ballot',targets:[id(a)],suspectedAttackerIds:[],killerGuesses:[id(c)]}]]){
    assert.equal((await raw(action,actor)).status,400);
  }
  const raced=await Promise.all([raw(report(id(v),[id(b),id(c)]),a),raw(report(id(w),[id(v)]),a)]);
  assert.deepEqual(raced.map(r=>r.status).sort(),[200,400]);
  const accepted=(await read(a)).myBallot;
  assert.ok(accepted.targetId===id(v)||accepted.targetId===id(w));
  assert.deepEqual(accepted.killerGuesses,accepted.targetId===id(v)?[id(b),id(c)]:[id(v)]);
  await act(report(id(v),[id(a)]),b);
  await act(report(id(w)),c);
  const privateViews=await Promise.all(actors.map(read));
  assert.ok(privateViews.every(view=>view.results===null&&view.history.length===0));
  for(const [i,view] of privateViews.entries()){
    assert.ok(view.players.every(player=>player.killerGuesses===undefined&&player.identification===undefined&&player.role===undefined));
    if(actors[i]!==a)assert.ok(JSON.stringify(view.myBallot?.killerGuesses??[])!==JSON.stringify(accepted.killerGuesses));
  }
  const vote=(actor,targets,attempts=[])=>act({type:'ballot',round:1,targets:targets.map(id),suspectedAttackerIds:attempts.map(id)},actor);
  await Promise.all([vote(v,[b],[b]),vote(w,[c],[c]),vote(x,[b]),vote(y,[b]),vote(z,[b,c]),vote(q,[c])]);
  const result=(await read(host)).results;
  const score=player=>result.players.find(p=>p.id===id(player)).delta;
  if(accepted.targetId===id(v)){
    assert.deepEqual([score(a),score(b),score(c)],[16,5,-3]);
    assert.deepEqual(result.murderedIds,[id(v)]);
  }else{
    assert.deepEqual([score(a),score(b),score(c)],[10,3,-1]);
    assert.deepEqual(result.murderedIds,[id(w)]);
  }
  assert.deepEqual([score(v),score(w)],[9,9]);
  assert.equal(result.players.find(p=>p.id===id(a)).votes,0);
  assert.ok(result.players.every(p=>p.murdered===result.murderedIds.includes(p.id)));
  assert.equal(result.players.find(p=>p.id===id(c)).identification,undefined);
  const all=await Promise.all(actors.map(read));
  assert.ok(all.every(view=>JSON.stringify(view.results)===JSON.stringify(result)));
  await act({type:'openDispute',round:1},host);
  await Promise.all(actors.slice(0,5).map(actor=>act({type:'disputeVote',round:1,choice:'discard'},actor)));
  const discarded=await read(host);
  assert.ok(discarded.players.every(player=>player.score===0));
  assert.equal(discarded.results.review.status,'discarded');
  console.log('PASS: independent murder API validates and locks private guesses, atomically accepts one concurrent report, awards correct multi-victim scores and reverses all points on discard.');
}finally{await act({type:'end'},host);}
