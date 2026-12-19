// A round keeps the rules it started with, including across a deployment.
export const TASK_SCORING_VERSION = 14;
export const SOLO_SUSPECTED_SCORING_VERSION = 17;

export const groupTaskPoints = {
  clear:          {performer: 6, accomplice: 3},
  teammateCaught: {performer: 4, accomplice: 1},
  suspected:      {performer: 3, accomplice: 1},
  caught:         {performer: 2, accomplice: -1},
  noVotes:        {performer: 3, accomplice: 1},
};

export const duelTaskPoints = {
  escaped: 3,
  caughtUnspotted: 1,
  spotted: 0,
  missedVote: 1,
};

export function soloSuspectedPoints(rulesVersion) {
  return rulesVersion >= SOLO_SUSPECTED_SCORING_VERSION ? 4 : groupTaskPoints.suspected.performer;
}

export function groupTaskScore({performed, caught, suspected, voted, teammateCaught, solo, rulesVersion}) {
  const column = performed ? 'performer' : 'accomplice';
  if (!voted) return groupTaskPoints.noVotes[column];
  if (caught) return groupTaskPoints.caught[column];
  if (suspected) return solo && performed ? soloSuspectedPoints(rulesVersion) : groupTaskPoints.suspected[column];
  if (teammateCaught) return groupTaskPoints.teammateCaught[column];
  return groupTaskPoints.clear[column];
}

// Called only for a completed and reported task in a two-player round.
export function duelTaskOutcome(voted, caught, spotted) {
  if (!voted) return 'missedVote';
  if (!caught) return 'escaped';
  return spotted ? 'spotted' : 'caughtUnspotted';
}

export function innocentVotePenalty(version, twoPlayer, caught, votes) {
  if (twoPlayer || !caught) return 0;
  if (version >= TASK_SCORING_VERSION && votes < 2) return 0;
  return -1;
}
