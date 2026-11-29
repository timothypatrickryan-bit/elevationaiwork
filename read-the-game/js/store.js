// Everything the game remembers, and the rules of the career: league tables,
// promotion, cups, funds, the manager's attributes, the word bank and its
// review dates. It is all kept on this device only.

import { DIVISIONS, divisionById, gamesOn, SQUAD, MANAGER_LEVELS, STADIUMS, PATTERNS, CRESTS } from './content/clubs.js';
import { textById, leagueTexts, cupText, WORDS, wordByKey } from './content/index.js';
import { SKILLS } from './content/skills.js';
import { BADGES } from './content/badges.js';
import { hash, shuffle } from './ui.js';

const KEY = 'readthegame.save.v1';
const DAY = 24 * 60 * 60 * 1000;
const COME_BACK = [1, 3, 7, 14, 30]; // days until a word returns, after each time it is got right
export const TEXT_SIZES = [18, 20, 22, 25];

let store = typeof window !== 'undefined' ? window.localStorage : null;
let clock = () => Date.now();
let state = null;

// Tests hand in their own storage and clock.
export function setup({ storage, now } = {}) {
  if (storage !== undefined) store = storage;
  if (now) clock = now;
  state = null;
}

const fresh = () => ({
  v: 1,
  manager: { name: '', created: clock() },
  club: { name: '', short: '', c1: '#e63946', c2: '#f8f9fa', pattern: 'solid', crest: 'shield', stadium: 0 },
  squad: SQUAD.map((p) => ({ ...p })),
  captain: 7,
  owned: { patterns: PATTERNS.filter((p) => !p.cost).map((p) => p.id), crests: CRESTS.filter((c) => !c.cost).map((c) => c.id) },
  funds: 0,
  xp: 0,
  settings: { sfx: true, crowd: true, voice: true, size: 1, calm: false, unlockAll: false },
  results: {}, // text id -> the best result so far: { gf, ga, pens, plays, firstTry, firstAt, lastAt }
  promoted: {}, // division id -> when promotion from it was won
  titles: {}, // division id -> when first place was won
  cups: {}, // cup text id -> when it was won
  skills: {}, // skill id -> { n, first, second } on first plays, { rn, rfirst } on rematches
  words: {}, // word -> { box, due (day number), n, right }
  log: [], // the latest misses, for the grown-ups page
  days: {}, // day number -> { secs, words, qs, right }
  goals: {}, // squad index -> goals scored
  counters: { matches: 0, wordsRead: 0, var: 0, perfect: 0, clean: 0, threes: 0, comebacks: 0, run: 0, bestRun: 0, shootouts: 0, shootoutWins: 0, fives: 0 },
  streak: { day: 0, count: 0, best: 0 },
  shootout: { day: 0 },
  badges: {}, // id -> when
  session: null, // a match in progress
  told: {}, // one-time explanations already shown
});

function merge(base, saved) {
  for (const k of Object.keys(saved)) {
    if (saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], saved[k]);
    else base[k] = saved[k];
  }
  return base;
}

export function S() {
  if (state) return state;
  state = fresh();
  try {
    const raw = store && store.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && saved.v === 1) merge(state, saved);
    }
  } catch (e) {
    state = fresh();
  }
  return state;
}

export function save() {
  try {
    if (store) store.setItem(KEY, JSON.stringify(S()));
  } catch (e) {
    /* storage is full or switched off; the game carries on without saving */
  }
}

export function resetAll() {
  state = fresh();
  save();
}

// ---- days

export const dayNumber = (t = clock()) => {
  const d = new Date(t);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
};
export const dayOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);

function touchDay() {
  const st = S();
  const today = dayNumber();
  if (!st.days[today]) st.days[today] = { secs: 0, words: 0, qs: 0, right: 0 };
  const days = Object.keys(st.days).map(Number).sort((a, b) => a - b);
  while (days.length > 90) delete st.days[days.shift()];
  return st.days[today];
}
export function addTime(secs) {
  touchDay().secs += Math.max(0, Math.min(secs, 45 * 60));
}
function markPlayed() {
  const st = S();
  const today = dayNumber();
  if (st.streak.day === today) return;
  st.streak.count = st.streak.day === today - 1 ? st.streak.count + 1 : 1;
  st.streak.day = today;
  st.streak.best = Math.max(st.streak.best, st.streak.count);
}

// ---- the manager

export function levelOf(xp = S().xp) {
  let at = 0;
  MANAGER_LEVELS.forEach(([need], i) => {
    if (xp >= need) at = i;
  });
  const next = MANAGER_LEVELS[at + 1];
  return { index: at, name: MANAGER_LEVELS[at][1], from: MANAGER_LEVELS[at][0], next: next ? next[0] : null };
}

const skillState = (id) => {
  const st = S();
  if (!st.skills[id]) st.skills[id] = { n: 0, first: 0, second: 0, rn: 0, rfirst: 0 };
  return st.skills[id];
};

// Each reading skill as a rating from 40 to 99, the way a soccer game rates a
// player. It rises with answers that are right the first time, and with the
// number of questions answered.
export function attributes() {
  return SKILLS.map((skill) => {
    const sk = S().skills[skill.id] || { n: 0, first: 0, second: 0, rn: 0, rfirst: 0 };
    const weight = sk.n + 0.5 * sk.rn;
    const quality = weight ? (sk.first + 0.5 * sk.second + 0.5 * sk.rfirst) / weight : 0;
    const volume = Math.min(1, weight / 18);
    return { id: skill.id, attr: skill.attr, name: skill.name, n: sk.n, first: sk.first, second: sk.second, rating: Math.round(40 + 59 * quality * (0.45 + 0.55 * volume)) };
  });
}
export const overall = () => {
  const a = attributes();
  return Math.round(a.reduce((n, x) => n + x.rating, 0) / a.length);
};

// ---- results, tables and what is open

export const pointsFor = (r) => (r.gf > r.ga ? 3 : r.gf === r.ga ? 1 : 0);
const better = (a, b) => pointsFor(a) - pointsFor(b) || a.gf - a.ga - (b.gf - b.ga) || a.gf - b.gf;

export const resultOf = (textId) => S().results[textId] || null;
export const leaguePlayed = (divisionId) => leagueTexts(divisionId).filter((t) => resultOf(t.id)).length;

// The division being played now: the first one not yet won promotion from.
export function divisionNow() {
  const st = S();
  return DIVISIONS.find((d, i) => i === DIVISIONS.length - 1 || !st.promoted[d.id]);
}
export const reached = (divisionId) => S().settings.unlockAll || DIVISIONS.findIndex((d) => d.id === divisionId) <= DIVISIONS.indexOf(divisionNow());

export function fixtureOpen(textId) {
  const text = textById(textId);
  if (!text || !reached(text.division)) return false;
  if (S().settings.unlockAll) return true;
  if (text.cup) return leaguePlayed(text.division) >= 4;
  const texts = leagueTexts(text.division);
  const at = texts.indexOf(text);
  return at === 0 || !!resultOf(texts[at - 1].id);
}

// What to play next: the first league fixture of the current division that has
// not been played, or nothing if they all have.
export function nextFixture() {
  const d = divisionNow();
  return leagueTexts(d.id).find((t) => !resultOf(t.id)) || null;
}

// The league table of a division after the matchdays played so far. Every
// club has played the same matchdays: on each one you play one rival, and the
// other six play each other (their results are in content/clubs.js). A rival's
// game against you counts with your best result in it.
export function table(divisionId) {
  const st = S();
  const d = divisionById(divisionId);
  const texts = leagueTexts(divisionId);
  const days = texts.map((t, i) => (resultOf(t.id) ? i : -1)).filter((i) => i >= 0);
  const row = (club, me) => ({ id: club.id, name: club.name, short: club.short, club, me, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
  const add = (r, gf, ga) => {
    r.p++;
    r.gf += gf;
    r.ga += ga;
    if (gf > ga) { r.w++; r.pts += 3; } else if (gf === ga) { r.d++; r.pts += 1; } else r.l++;
  };
  const mine = row({ id: 'me', name: st.club.name || 'Your club', short: st.club.short || 'YOU', c1: st.club.c1, c2: st.club.c2, pattern: st.club.pattern, crest: st.club.crest }, true);
  const rows = d.clubs.map((club) => row(club, false));
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  for (const day of days) {
    const res = resultOf(texts[day].id);
    add(rows[day], res.ga, res.gf);
    add(mine, res.gf, res.ga);
    for (const g of gamesOn(d, day)) {
      add(byId[g.home], g.hg, g.ag);
      add(byId[g.away], g.ag, g.hg);
    }
  }
  rows.push(mine);
  rows.sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || (b.me ? 1 : 0) - (a.me ? 1 : 0) || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i + 1));
  return { rows, played: days.length, total: texts.length, complete: days.length === texts.length, rank: rows.find((r) => r.me).rank, points: mine.pts };
}

// ---- finishing a match

// m: { gf, ga, pens: null | { us, them }, half: { gf, ga }, moments: [{ skill, kind, outcome, review }],
//      scorers: [squad index], misses: [{ q, right, picked }], words, secs }
// Returns what the full-time screen needs to show.
export function finishMatch(textId, m) {
  const st = S();
  const text = textById(textId);
  const d = divisionById(text.division);
  const before = levelOf();
  const hadBadges = { ...st.badges };
  const old = st.results[textId];
  const rematch = !!old;
  const rankBefore = text.cup ? 0 : table(d.id).rank;
  const playedBefore = leaguePlayed(d.id);
  const result = { gf: m.gf, ga: m.ga, pens: !!(m.pens && m.pens.us > m.pens.them) };
  const firstTry = m.moments.filter((x) => x.outcome === 'first').length;
  const won = m.gf > m.ga || result.pens;
  const lost = m.gf < m.ga || (text.cup && m.gf === m.ga && !result.pens);

  // the record keeps the best result; a cup tie is simply won or not
  const keep = !old || (text.cup ? won && !(old.gf > old.ga || old.pens) : better(result, old) > 0);
  st.results[textId] = {
    ...(keep ? result : { gf: old.gf, ga: old.ga, pens: old.pens }),
    plays: (old ? old.plays : 0) + 1,
    firstTry: Math.max(old ? old.firstTry : 0, firstTry),
    firstAt: old ? old.firstAt : clock(),
    lastAt: clock(),
  };

  // skills: first plays count in full, rematches as practice
  for (const x of m.moments) {
    const sk = skillState(x.skill);
    if (rematch) {
      sk.rn++;
      if (x.outcome === 'first') sk.rfirst++;
    } else {
      sk.n++;
      if (x.outcome === 'first') sk.first++;
      else if (x.outcome === 'second') sk.second++;
    }
  }
  const day = touchDay();
  day.qs += m.moments.length;
  day.right += firstTry;
  day.words += m.words || 0;
  addTime(m.secs || 0);
  markPlayed();
  for (const miss of m.misses || []) st.log.unshift({ t: clock(), text: textId, q: miss.q, right: miss.right, picked: miss.picked || '' });
  if (st.log.length > 60) st.log.length = 60;

  // counters
  const c = st.counters;
  c.matches++;
  c.wordsRead += m.words || 0;
  c.var += m.moments.filter((x) => x.review === 'won').length;
  if (firstTry === m.moments.length) c.perfect++;
  if (won && m.ga === 0) c.clean++;
  if (m.gf >= 3) c.threes++;
  if (won && m.half && m.half.gf < m.half.ga) c.comebacks++;
  c.run = lost ? 0 : c.run + 1;
  c.bestRun = Math.max(c.bestRun, c.run);
  for (const who of m.scorers || []) st.goals[who] = (st.goals[who] || 0) + 1;

  // new words for the word bank
  const newWords = [];
  for (const w of text.words) {
    if (!st.words[w.word]) {
      st.words[w.word] = { box: 0, due: dayNumber(), n: 0, right: 0 };
      newWords.push(w.word);
    }
  }

  // rewards: a rematch pays less, so that new texts are always worth more
  const scale = rematch ? 0.4 : 1;
  let funds = Math.round(((won ? 120 : lost ? 20 : 50) + 15 * m.gf + (won && m.ga === 0 ? 30 : 0) + (firstTry === m.moments.length ? 50 : 0)) * scale);
  let xp = Math.round((m.moments.reduce((n, x) => n + (x.outcome === 'first' ? 30 : x.outcome === 'second' ? 15 : 5) + (x.review === 'won' ? 10 : 0), 0) + (won ? 60 : lost ? 0 : 25)) * scale);

  // what the result means for the season
  const news = [];
  if (text.cup) {
    if (won && !st.cups[textId]) {
      st.cups[textId] = clock();
      funds += 200;
      xp += 100;
      news.push({ kind: 'cup', name: d.cup.name });
    }
  } else {
    const now = table(d.id);
    if (now.complete) {
      if (now.rank === 1 && !st.titles[d.id]) {
        st.titles[d.id] = clock();
        funds += 500;
        xp += 150;
        news.push({ kind: 'title', name: d.name });
      }
      const at = DIVISIONS.indexOf(d);
      if (now.rank <= 2 && !st.promoted[d.id] && at < DIVISIONS.length - 1) {
        st.promoted[d.id] = clock();
        funds += 300;
        xp += 100;
        news.push({ kind: 'promoted', name: DIVISIONS[at + 1].name });
      }
    }
    if (playedBefore < 4 && leaguePlayed(d.id) >= 4 && cupText(d.id)) news.push({ kind: 'cupOpen', name: d.cup.name });
  }
  st.funds += funds;
  st.xp += xp;
  st.session = null;
  const badges = awardBadges(hadBadges);
  const after = levelOf();
  save();
  const standing = text.cup ? null : table(d.id);
  return {
    rematch, won, lost, firstTry, funds, xp, news, badges, newWords,
    kept: keep,
    levelUp: after.index > before.index ? after.name : '',
    level: after,
    rankBefore: rematch || text.cup ? rankBefore : 0,
    standing,
  };
}

function awardBadges(had) {
  const st = S();
  const won = [];
  for (const badge of BADGES) {
    if (!st.badges[badge.id] && badge.test(st)) {
      st.badges[badge.id] = clock();
      if (!had[badge.id]) won.push(badge);
    }
  }
  return won;
}

// ---- a match in progress, so that closing the game does not lose it

export function saveSession(session) {
  S().session = session;
  save();
}

// ---- the word bank and the penalty shootout

export const bankWords = () => Object.keys(S().words);
export const dueWords = () => {
  const st = S();
  const today = dayNumber();
  return Object.keys(st.words).filter((w) => st.words[w].due <= today);
};
export const shootoutOpen = () => bankWords().length >= 3;
export const shootoutBonusLeft = () => S().shootout.day !== dayNumber();

// The questions for a shootout: one for each kick. Words that are due come
// first. Each is either "which word fits this sentence?" or "which word means
// this?", with two wrong answers taken from the word's own "wrong" list.
export function shootoutItems(count = 5, rnd = Math.random) {
  const st = S();
  const bank = bankWords();
  if (bank.length < 3) return [];
  const today = dayNumber();
  const due = shuffle(bank.filter((w) => st.words[w].due <= today), rnd).sort((a, b) => st.words[a].due - st.words[b].due);
  const rest = shuffle(bank.filter((w) => st.words[w].due > today), rnd).sort((a, b) => st.words[a].box - st.words[b].box);
  const chosen = [...due, ...rest].slice(0, count);
  while (chosen.length < count) chosen.push(bank[Math.floor(rnd() * bank.length)]);
  return chosen.map((key, i) => {
    const w = wordByKey(key);
    // Each word names the words that may stand beside it as wrong answers: ones
    // that plainly do not fit its example sentence. (Picking at random now and
    // then offers a word that fits just as well.)
    const picked = shuffle((w.wrong || []).map(wordByKey).filter(Boolean), rnd);
    const same = shuffle(WORDS.filter((x) => x.word !== w.word && x.pos === w.pos && !picked.includes(x)), rnd);
    const other = shuffle(WORDS.filter((x) => x.word !== w.word && x.pos !== w.pos && !picked.includes(x)), rnd);
    const wrong = [...picked, ...(picked.length >= 2 ? [] : [...same, ...other])].slice(0, 2);
    const gap = i % 2 === 0;
    const shown = (x) => (gap ? x.in || x.word : x.word);
    return {
      word: w.word,
      kind: gap ? 'gap' : 'def',
      ask: gap ? w.ex.replace(/\*[^*]+\*/, '_____') : w.def,
      options: shuffle([{ label: shown(w), ok: true }, ...wrong.map((x) => ({ label: shown(x), ok: false }))], rnd),
      def: w.def,
      ex: w.ex,
    };
  });
}

export function recordWord(word, ok) {
  const st = S();
  const card = st.words[word];
  if (!card) return;
  const today = dayNumber();
  card.n++;
  if (ok) {
    card.right++;
    card.due = today + COME_BACK[Math.min(card.box, COME_BACK.length - 1)];
    card.box = Math.min(card.box + 1, COME_BACK.length);
  } else {
    card.box = 0;
    card.due = today;
  }
}
export const wordsLearned = () => Object.values(S().words).filter((w) => w.box >= 3).length;

// result: { scored, taken, won }
export function finishShootout(result) {
  const st = S();
  const hadBadges = { ...st.badges };
  const before = levelOf();
  const bonus = result.won && shootoutBonusLeft() ? 60 : 0;
  if (result.won && bonus) st.shootout.day = dayNumber();
  const funds = result.scored * 10 + bonus;
  const xp = result.scored * 12 + (result.won ? 20 : 0);
  st.counters.shootouts++;
  if (result.won) st.counters.shootoutWins++;
  if (result.scored >= 5 && result.taken === 5) st.counters.fives++;
  st.funds += funds;
  st.xp += xp;
  markPlayed();
  const badges = awardBadges(hadBadges);
  const after = levelOf();
  save();
  return { funds, xp, bonus, badges, levelUp: after.index > before.index ? after.name : '', level: after };
}

// ---- the club: kit, crest, stadium, squad

export function setKit(change) {
  const st = S();
  for (const key of ['c1', 'c2']) if (change[key]) st.club[key] = change[key];
  if (change.pattern && st.owned.patterns.includes(change.pattern)) st.club.pattern = change.pattern;
  if (change.crest && st.owned.crests.includes(change.crest)) st.club.crest = change.crest;
  save();
}
export function buyLook(kind, id) {
  const st = S();
  const list = kind === 'pattern' ? PATTERNS : CRESTS;
  const owned = kind === 'pattern' ? st.owned.patterns : st.owned.crests;
  const item = list.find((x) => x.id === id);
  if (!item || owned.includes(id) || st.funds < item.cost) return false;
  st.funds -= item.cost;
  owned.push(id);
  st.club[kind] = id;
  save();
  return true;
}
export const stadiumCost = () => {
  const next = STADIUMS[S().club.stadium + 1];
  return next ? next.cost : null;
};
export function upgradeStadium() {
  const st = S();
  const cost = stadiumCost();
  if (cost === null || st.funds < cost) return false;
  st.funds -= cost;
  st.club.stadium++;
  awardBadges({});
  save();
  return true;
}
export function renamePlayer(i, name) {
  const clean = String(name).replace(/[<>&"]/g, '').trim().slice(0, 14);
  if (!clean || !S().squad[i]) return false;
  S().squad[i].name = clean;
  save();
  return true;
}
export function setCaptain(i) {
  if (S().squad[i]) S().captain = i;
  save();
}
export function shortName(name) {
  const words = String(name).toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
  if (!words.length) return 'FC';
  if (words.length >= 3) return words.slice(0, 3).map((w) => w[0]).join('');
  if (words.length === 2) return (words[0].slice(0, 2) + words[1][0]).slice(0, 3);
  return words[0].slice(0, 3);
}
export const topScorers = () =>
  S()
    .squad.map((p, i) => ({ ...p, i, goals: S().goals[i] || 0 }))
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals);

// ---- backup code for the grown-ups page

export function exportCode() {
  const text = JSON.stringify({ ...S(), session: null });
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return 'RTG1.' + btoa(bin);
}
export function importCode(code) {
  try {
    const clean = String(code).trim();
    if (!clean.startsWith('RTG1.')) return false;
    const bin = atob(clean.slice(5));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const saved = JSON.parse(new TextDecoder().decode(bytes));
    if (!saved || saved.v !== 1 || !saved.club || !saved.results) return false;
    state = merge(fresh(), saved);
    save();
    return true;
  } catch (e) {
    return false;
  }
}
