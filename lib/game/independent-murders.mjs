// Versioned independently so already-started rounds retain their original rules.
export const INDEPENDENT_MURDERS_VERSION = 15;
export const VICTIM_SPOTTED_SCORING_VERSION = 16;
export const SPOTTED_TASK_POINTS = 0;
export const SPOTTED_SOLO_TASK_POINTS = 1;
export const SPOTTED_COORDINATION_BONUS = 1;
export const COORDINATION_BONUS = 2;
export const IDENTIFICATION_POINTS = 1;
export const independentTaskPoints = {
  clear: 4,
  suspected: 3,
  caught: 2,
  noVotes: 2,
};

export function independentTaskScore(caught, suspected, voted) {
  if (!voted) return independentTaskPoints.noVotes;
  if (caught) return independentTaskPoints.caught;
  if (suspected) return independentTaskPoints.suspected;
  return independentTaskPoints.clear;
}

// Every completed report is resolved against its own target. A shared victim
// earns a coordination bonus for every performer, with the amount based on their own outcome.
export function resolveIndependentMurders(game) {
  const reports = new Map();
  for (const id of game.active) {
    const ballot = game.ballots[id];
    if (game.roles[id] !== 'traitor' || !ballot?.performed || !game.active.includes(ballot.targetId) || ballot.targetId === id) continue;
    if (!reports.has(ballot.targetId)) reports.set(ballot.targetId, []);
    reports.get(ballot.targetId).push(id);
  }
  const murderGroups = [];
  const attempts = [];
  for (const [targetId, performerIds] of reports) {
    if (game.roles[targetId] === 'traitor') {
      attempts.push({targetId, reporterIds: performerIds, performerIds});
      continue;
    }
    const guesses = game.ballots[targetId]?.suspectedAttackerIds ?? [];
    const spottedIds = performerIds.filter(id => guesses.includes(id));
    const unspottedIds = performerIds.filter(id => !spottedIds.includes(id));
    murderGroups.push({targetId, performerIds, spottedIds, unspottedIds});
  }
  const murderedIds = murderGroups.filter(group => group.unspottedIds.length).map(group => group.targetId);
  return {
    murderGroups,
    murderedIds,
    murderedId: murderedIds[0] ?? null,
    murdererIds: murderGroups.flatMap(group => group.unspottedIds),
    attempts,
    accompliceIds: [],
  };
}

export function validateKillerGuesses(game, actorId, submitted) {
  if (submitted === undefined) return undefined;
  const eligible = game.roundRulesVersion >= INDEPENDENT_MURDERS_VERSION
    && game.roles[actorId] === 'traitor' && game.traitorCount > 1 && !game.killerReveals?.[actorId];
  if (!eligible) throw new Error('The other Killer question is not available. Refresh the page.');
  if (!Array.isArray(submitted) || submitted.length > game.traitorCount - 1
      || new Set(submitted).size !== submitted.length
      || submitted.some(id => typeof id !== 'string' || id === actorId || !game.active.includes(id))) {
    throw new Error('Choose different players taking part in this round, or I do not know.');
  }
  return [...submitted];
}

export function killerIdentification(game, id) {
  if (game.roundRulesVersion < INDEPENDENT_MURDERS_VERSION || game.roles[id] !== 'traitor'
      || !game.ballots[id] || game.traitorCount < 2 || game.killerReveals?.[id]) return undefined;
  const selectedIds = game.ballots[id].killerGuesses ?? [];
  const correctIds = selectedIds.filter(other => game.roles[other] === 'traitor');
  const wrongIds = selectedIds.filter(other => game.roles[other] !== 'traitor');
  return {selectedIds, correctIds, wrongIds, points: IDENTIFICATION_POINTS * (correctIds.length - wrongIds.length)};
}
