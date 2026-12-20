// Hide private decisions when the browser loses visibility.
/** @param {string|null} previous */
export const concealDialog = previous=>['code','switchPlayer','leave','adminHandover','changeMission','missionChange','killerReveal','ballot','disputeVote'].includes(previous||'')?null:previous;

/**
 * @param {string|null} dialog
 * @param {import('./contracts').GameView|null} prev
 * @param {import('./contracts').GameView} next
 * @param {boolean} transition
 */
export function dialogAfterUpdate(dialog,prev,next,transition){
  if(!dialog)return null;
  if(transition&&['ballot','roundtable','finishVoting','changeMission','missionChange','roundStart','attendance','killerReveal','openDispute','disputeVote'].includes(dialog))return null;
  if(!next.me.isAdmin&&['adminHandover','roundtable','finishVoting','end','finalPlan','finishGame','roundStart'].includes(dialog))return null;
  if(next.me.isAdmin&&dialog==='leave')return 'adminHandover';
  if(dialog==='killerReveal'&&next.secret?.killerReveal?.used)return null;
  if(dialog==='changeMission'&&(prev?.secret?.mission?.id!==next.secret?.mission?.id||
    ['rejected','expired'].includes(next.secret?.missionChange?.status??'')))return null;
  if(dialog==='openDispute'&&next.dispute)return null;
  if(dialog==='disputeVote'&&(next.dispute?.status!=='open'||next.dispute.myVote))return null;
  if(next.dispute?.status==='open'&&['end','roundStart','attendance','finishGame'].includes(dialog))return null;
  if(dialog==='finalPlan'&&next.phase==='ended')return null;
  if(dialog==='finishGame'&&(next.phase!=='results'||next.finalRound!==next.round||next.results?.review?.status==='discarded'))return null;
  return dialog;
}
