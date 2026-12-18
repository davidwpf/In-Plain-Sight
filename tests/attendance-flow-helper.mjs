import assert from 'node:assert/strict';

// Exercise the real attendance endpoints with the intended roster of each scenario.
export async function confirmRoster(admin){
  const base=new URL(process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173');
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
  const code=admin.view.code;
  async function send(body){
    const res=await fetch(base.origin+'/api/game'+(body?'':'?code='+code),{
      method:body?'POST':'GET',headers:{Authorization:'Bearer '+admin.token,'Content-Type':'application/json'},
      body:body?JSON.stringify({code,...body}):undefined
    });
    const data=await res.json();
    assert.equal(res.status,200,data.error);
    return data;
  }
  const before=await send();
  if(!before.round)return {};
  if(before.attendance?.open)return {check:before.attendance.id};
  const round=before.round;
  const opened=await send({type:'openAttendance',round,check:0});
  const check=opened.attendance.id;
  for(const p of before.players.filter(p=>!p.nextActive&&!p.left)){
    await send(p.id===before.me.id?{type:'ready',ready:false,round,check}:{type:'setAttendanceSitOut',playerId:p.id,sitOut:true,round,check});
  }
  const ready=await send({type:'optInWaiting',round,check});
  assert.deepEqual(ready.players.filter(p=>p.nextActive).map(p=>p.id),before.players.filter(p=>p.nextActive&&!p.left).map(p=>p.id));
  return {check};
}
