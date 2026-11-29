// Badges: small awards for things done along the way. `test` looks at the
// saved game and says whether the badge has been earned.

const wins = (st) => Object.values(st.results).filter((r) => r.gf > r.ga || r.pens).length;

export const BADGES = [
  { id: 'first', name: 'Kickoff', how: 'Play your first match.', test: (st) => Object.keys(st.results).length >= 1 },
  { id: 'win', name: 'Three Points', how: 'Win a match.', test: (st) => wins(st) >= 1 },
  { id: 'clean', name: 'Clean Sheet', how: 'Win without letting in a goal.', test: (st) => st.counters.clean >= 1 },
  { id: 'hat', name: 'Hat Trick', how: 'Score three in one match.', test: (st) => st.counters.threes >= 1 },
  { id: 'perfect', name: 'Perfect Read', how: 'Get all six key moments right the first time.', test: (st) => st.counters.perfect >= 1 },
  { id: 'comeback', name: 'Comeback', how: 'Win a match you were losing at halftime.', test: (st) => st.counters.comebacks >= 1 },
  { id: 'var', name: 'Eagle Eye', how: 'Win three video reviews.', test: (st) => st.counters.var >= 3 },
  { id: 'unbeaten', name: 'Unbeaten in Five', how: 'Go five matches in a row without losing.', test: (st) => st.counters.bestRun >= 5 },
  { id: 'promo', name: 'Going Up', how: 'Win promotion.', test: (st) => Object.keys(st.promoted).length >= 1 },
  { id: 'title', name: 'Champions', how: 'Finish first in a division.', test: (st) => Object.keys(st.titles).length >= 1 },
  { id: 'cup', name: 'Cup Winner', how: 'Win a cup final.', test: (st) => Object.keys(st.cups).length >= 1 },
  { id: 'top', name: 'Top of the Pile', how: 'Win the First Division.', test: (st) => !!st.titles.d1 },
  { id: 'words', name: 'Word Bank', how: 'Collect 25 words.', test: (st) => Object.keys(st.words).length >= 25 },
  { id: 'ice', name: 'Ice Cold', how: 'Score five out of five in a shootout.', test: (st) => st.counters.fives >= 1 },
  { id: 'reader', name: 'Five Thousand Words', how: 'Read 5,000 words of match briefs.', test: (st) => st.counters.wordsRead >= 5000 },
  { id: 'days3', name: 'Three Days Running', how: 'Play three days in a row.', test: (st) => st.streak.best >= 3 },
  { id: 'days7', name: 'Seven Days Running', how: 'Play seven days in a row.', test: (st) => st.streak.best >= 7 },
  { id: 'ground', name: 'Home Improvement', how: 'Upgrade your stadium.', test: (st) => st.club.stadium >= 1 },
];
