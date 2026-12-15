export const MULTIPLE_ACCUSATIONS_VERSION=9;

export function accusationTargets(ballot){
  const ids=Array.isArray(ballot?.targetIds)?ballot.targetIds:ballot?.targetId?[ballot.targetId]:[];
  return [...new Set(ids)];
}
export function resultAccusations(player){
  const ids=Array.isArray(player?.votedForIds)?player.votedForIds:player?.votedFor?[player.votedFor]:[];
  return [...new Set(ids)];
}
export function accusationLimit(g){
  return (g.roundRulesVersion??1)>=MULTIPLE_ACCUSATIONS_VERSION?Math.max(1,g.traitorCount??1):1;
}
export function multipleAccusationScore(correct,wrong,version=11){
  return {correct,wrong,correctPoints:correct?correct+2:0,wrongPoints:wrong?(version>=12&&correct+wrong===1?-1:-2*wrong):0};
}
