// Read the same table for Court, private role cards and saved score breakdowns.
export const REVISED_POINTS_VERSION = 19;
const previous = {
  accusation: [0, 3, 4, 5], wrong: -1, wrongMultiple: -2, missed: -2,
  spot: 1, wrongAttacker: -1, duelVerdict: 2, duelSpot: 1,
  solo: {clear: 6, suspected: 4, caught: 2, spotted: 1, noVotes: 3},
  independent: {clear: 4, suspected: 3, caught: 2, spotted: 0, noVotes: 2},
  duel: {escaped: 3, caughtUnspotted: 1, spotted: 0, missedVote: 1},
  coordination: 2, spottedCoordination: 1, identification: 1,
  revealCost: 2, noMurderIdentified: -2, mistakenAttack: -2,
};
const revised = {
  accusation: [0, 6, 8, 10], wrong: -2, wrongMultiple: -4, missed: -4,
  spot: 3, wrongAttacker: -2, duelVerdict: 4, duelSpot: 2,
  solo: {clear: 12, suspected: 8, caught: 4, spotted: 2, noVotes: 6},
  independent: {clear: 8, suspected: 6, caught: 4, spotted: 1, noVotes: 4},
  duel: {escaped: 6, caughtUnspotted: 2, spotted: 0, missedVote: 2},
  coordination: 4, spottedCoordination: 2, identification: 2,
  revealCost: 4, noMurderIdentified: -4, mistakenAttack: -4,
};
const beforeSoloChange = {...previous, solo: {...previous.solo, suspected: 3}};
export function pointsFor(version) {
  if (version >= REVISED_POINTS_VERSION) return revised;
  return version >= 17 ? previous : beforeSoloChange;
}
