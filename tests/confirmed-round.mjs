// For multi-round scenarios that exercise another feature, take the existing
// intended roster through the same check and confirmation as real players.
import {applyAction} from '../lib/game/engine.mjs';
export function startConfirmedRound(g,actor,action,now,rng){
  if(action.type!=='nextRound'||g.phase!=='results'||g.roundRulesVersion<12||actor!==g.adminId||action.round!==g.round||g.pausedAt!==null||g.dispute?.status==='open')return applyAction(g,actor,action,now,rng);
  const ready=g.players.filter(p=>!p.left).map(p=>[p.id,p.nextActive]);
  const round=g.round;
  applyAction(g,actor,{type:'openAttendance',round,check:g.attendance?.id??0},now);
  const check=g.attendance.id;
  for(const [id,playing] of ready)applyAction(g,id,{type:'ready',ready:playing,round,check},now);
  applyAction(g,actor,{type:'finishAttendance',round,check},now);
  return applyAction(g,actor,{...action,check},now,rng);
}
