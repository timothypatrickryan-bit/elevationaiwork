// The league: four divisions of eight clubs (the player's club and seven
// rivals), and the cup final that goes with each division.
//
// A club:   id, name, short (three letters for the scoreboard), c1 and c2 (kit
//           colors), pattern (solid, stripes, hoops, halves, sash), about, and
//           sometimes cast (a player the brief names, by position).
//
// The fixture list is the order of `clubs`: on matchday 1 you play the first
// club, on matchday 2 the second, and so on. While you play one rival, the
// other six play each other. `games` holds those results, one line for each
// matchday, home club first. Every pair of rivals meets exactly once. The
// league table is built from these games and from your own results, so
// beating the leaders really does pull them back.
//
// Several briefs talk about these results (Fox Hollow have "lost three of our
// last five", Windmere is unbeaten with two ties, the form guide in the
// Third Division gives four clubs' last three games). If a result is changed
// here, check the briefs; tools/validate-content.mjs checks the schedule.
//
// Never change an id: saved progress is stored under it.

export const DIVISIONS = [
  {
    id: 'd4',
    name: 'Fourth Division',
    blurb: 'Park fields, cold showers, and nowhere to hide. Everybody starts here.',
    cup: { id: 'cup4', name: 'County Cup', club: { id: 'maplegrove', name: 'Maple Grove FC', short: 'MAP', c1: '#d9480f', c2: '#fff4e6', pattern: 'halves', about: 'County Cup holders three years running.' } },
    clubs: [
      { id: 'pinecrest', name: 'Pinecrest Athletic', short: 'PIN', c1: '#1f6b3a', c2: '#f1f5f2', pattern: 'hoops', about: 'Tall, strong, and direct.' },
      { id: 'millcreek', name: 'Mill Creek Rovers', short: 'MCR', c1: '#7a1f2b', c2: '#8ecae6', pattern: 'stripes', about: 'Unbeaten at home on the narrowest field in the league.', cast: { ST: 'Tanner' } },
      { id: 'hollowell', name: 'Hollowell Town', short: 'HOL', c1: '#f2a900', c2: '#1b1b1b', pattern: 'solid', about: 'Short of wins, but they never stop running.' },
      { id: 'cedarridge', name: 'Cedar Ridge FC', short: 'CED', c1: '#1d3557', c2: '#f77f00', pattern: 'sash', about: 'Masters of the offside trap.' },
      { id: 'dunmoor', name: 'Dunmoor United', short: 'DUN', c1: '#c1121f', c2: '#fdf0d5', pattern: 'halves', about: 'Built around a seventeen-year-old winger.', cast: { RW: 'Okoro' } },
      { id: 'baypoint', name: 'Bay Point SC', short: 'BAY', c1: '#0a9396', c2: '#e9f5f5', pattern: 'hoops', about: 'A seaside club with the wettest field around.' },
      { id: 'foxhollow', name: 'Fox Hollow FC', short: 'FOX', c1: '#e85d04', c2: '#2b2d42', pattern: 'solid', about: 'Loud fans, shaky form.' },
    ],
    games: [
      'millcreek 2-0 foxhollow, hollowell 2-1 baypoint, cedarridge 1-1 dunmoor',
      'hollowell 0-3 pinecrest, cedarridge 1-2 foxhollow, dunmoor 0-1 baypoint',
      'cedarridge 0-1 millcreek, dunmoor 2-1 pinecrest, baypoint 1-1 foxhollow',
      'dunmoor 3-1 hollowell, baypoint 1-1 millcreek, foxhollow 0-2 pinecrest',
      'baypoint 2-2 cedarridge, foxhollow 0-1 hollowell, pinecrest 2-1 millcreek',
      'foxhollow 1-2 dunmoor, pinecrest 1-1 cedarridge, millcreek 3-0 hollowell',
      'pinecrest 1-1 baypoint, millcreek 2-2 dunmoor, hollowell 0-1 cedarridge',
    ],
  },
  {
    id: 'd3',
    name: 'Third Division',
    blurb: 'Real stands, real scouts, and coaches with a plan.',
    cup: { id: 'cup3', name: 'Regional Cup', club: { id: 'glenmoor', name: 'Glenmoor Rovers', short: 'GLE', c1: '#2b9348', c2: '#111111', pattern: 'stripes', about: 'They have traveled four hours for this.' } },
    clubs: [
      { id: 'larkspur', name: 'Larkspur City', short: 'LAR', c1: '#5a189a', c2: '#ffd60a', pattern: 'solid', about: 'They press like a pack of wolves.' },
      { id: 'stonebridge', name: 'Stonebridge United', short: 'STO', c1: '#6c757d', c2: '#d00000', pattern: 'stripes', about: 'Fit, patient, and deadly late in games.' },
      { id: 'copperhill', name: 'Copper Hill FC', short: 'COP', c1: '#b5651d', c2: '#fefae0', pattern: 'solid', about: 'One star striker and a lot of rumors.', cast: { ST: 'Voss' } },
      { id: 'elmpark', name: 'Elm Park Rangers', short: 'ELM', c1: '#2d6a4f', c2: '#f8f9fa', pattern: 'halves', about: 'The youngest team in the division.' },
      { id: 'brightwater', name: 'Brightwater SC', short: 'BRI', c1: '#48cae4', c2: '#03045e', pattern: 'hoops', about: 'They do not miss penalties.' },
      { id: 'ashgrove', name: 'Ashgrove Athletic', short: 'ASH', c1: '#212529', c2: '#b5e48c', pattern: 'sash', about: 'A goalkeeper who came to the game late.', cast: { GK: 'Castillo' } },
      { id: 'riverton', name: 'Riverton Wanderers', short: 'RIV', c1: '#1e40af', c2: '#facc15', pattern: 'stripes', about: 'A terrible start, and the best form in the division.' },
    ],
    games: [
      'stonebridge 2-0 riverton, copperhill 3-0 ashgrove, elmpark 1-1 brightwater',
      'copperhill 2-2 larkspur, elmpark 1-0 riverton, brightwater 2-0 ashgrove',
      'elmpark 1-3 stonebridge, brightwater 0-2 larkspur, ashgrove 2-1 riverton',
      'brightwater 2-0 copperhill, ashgrove 1-0 stonebridge, riverton 3-1 larkspur',
      'ashgrove 0-0 elmpark, riverton 2-0 copperhill, larkspur 1-1 stonebridge',
      'riverton 3-0 brightwater, larkspur 2-0 elmpark, stonebridge 1-1 copperhill',
      'larkspur 3-0 ashgrove, stonebridge 2-1 brightwater, copperhill 1-1 elmpark',
    ],
  },
  {
    id: 'd2',
    name: 'Second Division',
    blurb: 'Cameras at every game. Every mistake is replayed.',
    cup: { id: 'cup2', name: 'National Trophy', club: { id: 'eastgate', name: 'Eastgate United', short: 'EAS', c1: '#1d4ed8', c2: '#fde047', pattern: 'sash', about: 'Twice finalists, never winners.' } },
    clubs: [
      { id: 'granitebay', name: 'Granite Bay FC', short: 'GRA', c1: '#495057', c2: '#f8f9fa', pattern: 'solid', about: 'Three goals ruled out by video review last season.' },
      { id: 'redmesa', name: 'Red Mesa United', short: 'RED', c1: '#9d0208', c2: '#e9c46a', pattern: 'sash', about: 'They play a mile above sea level.' },
      { id: 'blueharbor', name: 'Blue Harbor SC', short: 'BLU', c1: '#0077b6', c2: '#f1faee', pattern: 'stripes', about: 'A goalkeeper who starts every attack.' },
      { id: 'ironwood', name: 'Ironwood City', short: 'IRO', c1: '#343a40', c2: '#fb8500', pattern: 'halves', about: 'Run by the numbers.' },
      { id: 'kestrelbay', name: 'Kestrel Bay Rovers', short: 'KES', c1: '#6a040f', c2: '#ffba08', pattern: 'hoops', about: 'A proud old club with a new sponsor at the door.' },
      { id: 'highbridge', name: 'Highbridge Athletic', short: 'HIG', c1: '#386641', c2: '#ffe66d', pattern: 'solid', about: 'Led by a captain back from nine months out.', cast: { CDM: 'Brennan' } },
      { id: 'portcalder', name: 'Port Calder FC', short: 'POR', c1: '#14213d', c2: '#e63946', pattern: 'stripes', about: 'A new coach and a nervous locker room.' },
    ],
    games: [
      'redmesa 2-0 portcalder, blueharbor 1-1 highbridge, ironwood 3-0 kestrelbay',
      'blueharbor 0-1 granitebay, ironwood 2-0 portcalder, kestrelbay 1-1 highbridge',
      'ironwood 2-1 redmesa, kestrelbay 0-2 granitebay, highbridge 0-1 portcalder',
      'kestrelbay 1-1 blueharbor, highbridge 2-1 redmesa, portcalder 1-3 granitebay',
      'highbridge 0-2 ironwood, portcalder 0-2 blueharbor, granitebay 1-1 redmesa',
      'kestrelbay 4-0 portcalder, granitebay 0-1 ironwood, redmesa 2-0 blueharbor',
      'granitebay 2-1 highbridge, redmesa 3-1 kestrelbay, blueharbor 1-1 ironwood',
    ],
  },
  {
    id: 'd1',
    name: 'First Division',
    blurb: 'The top. Full stadiums, and no easy games.',
    cup: { id: 'cup1', name: 'Crown Cup', club: { id: 'oakmont', name: 'Oakmont City', short: 'OAK', c1: '#7f5539', c2: '#ffd166', pattern: 'hoops', about: 'The most successful cup team in the country.' } },
    clubs: [
      { id: 'meridian', name: 'Meridian City', short: 'MER', c1: '#f1f3f5', c2: '#111111', pattern: 'solid', about: 'The best-rested team in the league.' },
      { id: 'summitvalley', name: 'Summit Valley FC', short: 'SUM', c1: '#7209b7', c2: '#f8f9fa', pattern: 'sash', about: 'Big spenders with a short memory.' },
      { id: 'valecity', name: 'Vale City', short: 'VAL', c1: '#ffd60a', c2: '#1b4332', pattern: 'halves', about: 'Sure of themselves. Maybe too sure.' },
      { id: 'northgate', name: 'Northgate United', short: 'NOR', c1: '#ae2012', c2: '#111111', pattern: 'stripes', about: 'Saying goodbye to a club legend.', cast: { RCM: 'Banks' } },
      { id: 'silverlake', name: 'Silver Lake SC', short: 'SIL', c1: '#adb5bd', c2: '#023e8a', pattern: 'hoops', about: 'Sharp wingers and sharper lawyers.' },
      { id: 'crestview', name: 'Crestview Athletic', short: 'CRE', c1: '#ff4d6d', c2: '#0b132b', pattern: 'solid', about: 'A full stadium at a rising price.' },
      { id: 'windmere', name: 'Windmere FC', short: 'WIN', c1: '#90e0ef', c2: '#03045e', pattern: 'solid', about: 'Unbeaten. For now.', cast: { CDM: 'Maren' } },
    ],
    games: [
      'summitvalley 1-4 windmere, valecity 2-0 crestview, northgate 2-1 silverlake',
      'valecity 1-1 meridian, northgate 0-3 windmere, silverlake 2-1 crestview',
      'northgate 0-2 summitvalley, silverlake 0-1 meridian, crestview 1-5 windmere',
      'silverlake 1-2 valecity, crestview 2-1 summitvalley, windmere 1-1 meridian',
      'crestview 2-2 northgate, windmere 2-2 valecity, meridian 2-0 summitvalley',
      'windmere 4-1 silverlake, meridian 3-1 northgate, summitvalley 1-0 valecity',
      'meridian 2-1 crestview, summitvalley 2-2 silverlake, valecity 3-0 northgate',
    ],
  },
];

export const divisionById = (id) => DIVISIONS.find((d) => d.id === id);

// The rivals' games on one matchday (0 is the first): [{ home, away, hg, ag }], with club ids.
export function gamesOn(division, day) {
  return String(division.games[day] || '')
    .split(',')
    .map((g) => /^\s*(\w+) (\d+)-(\d+) (\w+)\s*$/.exec(g))
    .filter(Boolean)
    .map((m) => ({ home: m[1], away: m[4], hg: Number(m[2]), ag: Number(m[3]) }));
}
export const clubById = (id) => {
  for (const d of DIVISIONS) {
    if (d.cup.club.id === id) return d.cup.club;
    const c = d.clubs.find((x) => x.id === id);
    if (c) return c;
  }
  return null;
};

// ---- the player's own club

export const CLUB_COLORS = [
  ['#e63946', 'Red'], ['#f77f00', 'Orange'], ['#ffd60a', 'Yellow'], ['#2a9d8f', 'Teal'], ['#2b9348', 'Green'],
  ['#0077b6', 'Blue'], ['#1d3557', 'Navy'], ['#7209b7', 'Purple'], ['#ff4d8d', 'Pink'], ['#111111', 'Black'], ['#f8f9fa', 'White'], ['#8ecae6', 'Sky'],
];
export const PATTERNS = [
  { id: 'solid', name: 'Solid', cost: 0 },
  { id: 'stripes', name: 'Stripes', cost: 0 },
  { id: 'hoops', name: 'Hoops', cost: 150 },
  { id: 'halves', name: 'Halves', cost: 150 },
  { id: 'sash', name: 'Sash', cost: 200 },
];
export const CRESTS = [
  { id: 'shield', name: 'Shield', cost: 0 },
  { id: 'round', name: 'Roundel', cost: 0 },
  { id: 'diamond', name: 'Diamond', cost: 120 },
  { id: 'banner', name: 'Banner', cost: 120 },
];
export const CLUB_NAME_IDEAS = ['Harbor City', 'Northside United', 'Riverbend FC', 'Summit Athletic', 'Eastfield Rovers', 'Lakeshore SC', 'Ironbridge Town', 'Southgate FC'];

// The home ground grows with the club. Each level is bought with club funds.
export const STADIUMS = [
  { name: 'The Rec', about: 'A park field with a rope around it.', cost: 0, seats: 150 },
  { name: 'The Grandstand', about: 'One covered grandstand and a snack hut.', cost: 400, seats: 1200 },
  { name: 'Twin Stands', about: 'Seats on both sides, and a scoreboard that works.', cost: 900, seats: 4500 },
  { name: 'The Bowl', about: 'Seats all the way around.', cost: 1600, seats: 12000 },
  { name: 'The Fortress', about: 'A roof, floodlights, and a wall of noise.', cost: 2600, seats: 32000 },
];

// The squad starts with these names; every one can be changed. Shirt numbers
// follow the formation, so the Number 9 is always the striker.
export const SQUAD = [
  { pos: 'GK', num: 1, name: 'Brooks' },
  { pos: 'LB', num: 3, name: 'Novak' },
  { pos: 'LCB', num: 5, name: 'Adeyemi' },
  { pos: 'RCB', num: 4, name: 'Castro' },
  { pos: 'RB', num: 2, name: 'Lindgren' },
  { pos: 'CDM', num: 6, name: 'Kim' },
  { pos: 'LCM', num: 8, name: 'Rahimi' },
  { pos: 'RCM', num: 10, name: 'Silva' },
  { pos: 'LW', num: 11, name: 'Mbeki' },
  { pos: 'ST', num: 9, name: 'Okafor' },
  { pos: 'RW', num: 7, name: 'Torres' },
];
export const POSITION_NAMES = { GK: 'Goalkeeper', LB: 'Left back', LCB: 'Center back', RCB: 'Center back', RB: 'Right back', CDM: 'Holding midfielder', LCM: 'Midfielder', RCM: 'Playmaker', LW: 'Left winger', ST: 'Striker', RW: 'Right winger' };

// Names for the other clubs' players, used by the commentary. A club's `cast`
// puts a player its text names into the team (Mill Creek's striker is Tanner),
// so none of the names in the texts are in this list.
export const RIVAL_NAMES = ['Ferro', 'Mercer', 'Dossou', 'Kovac', 'Reyes', 'Whitfield', 'Amari', 'Stone', 'Vega', 'Lund', 'Mwangi', 'Lindahl', 'Duarte', 'Ibarra', 'Quinn', 'Sato', 'Moreau', 'Finch', 'Abara', 'Holt', 'Petrov', 'Nash'];

export const MANAGER_LEVELS = [
  [0, 'Trainee'],
  [300, 'Youth Coach'],
  [800, 'Assistant Coach'],
  [1500, 'Head Coach'],
  [2500, 'Manager'],
  [4000, 'Elite Manager'],
  [6000, 'Master Tactician'],
  [9000, 'Legend'],
];
