#!/usr/bin/env node
// Checks the texts in js/content for mistakes the game cannot recover from (a
// proof quote that is not in the text, a question with no explanation, ...)
// and reports how long and how hard each text is.
//
//   node tools/validate-content.mjs                 check everything
//   node tools/validate-content.mjs --units         also print how each text is cut into sentences
//   node tools/validate-content.mjs --list          print every text and question for proofreading
//   node tools/validate-content.mjs --dict FILE     also spell-check against a word list (one word per line)
//
// Exit code 1 if there are errors. Warnings are things to look at, not failures.

import { readFileSync } from 'node:fs';
import { blockOf, textUnits, unitsMatching, plain, wordsIn } from '../js/text.js';
import { SKILLS } from '../js/content/skills.js';
import { DIVISIONS, clubById, gamesOn } from '../js/content/clubs.js';
import { TEXTS } from '../js/content/index.js';

const args = process.argv.slice(2);
const showUnits = args.includes('--units');
const list = args.includes('--list');
const dictFile = args.includes('--dict') ? args[args.indexOf('--dict') + 1] : '';
const SKILL_IDS = SKILLS.map((s) => s.id);
const POS = ['noun', 'verb', 'adjective', 'adverb'];
const TYPES = ['mc', 'multi', 'evidence', 'order', 'sort', 'cloze'];
const BLOCKS = ['p', 'heading', 'who', 'step', 'note', 'table'];
const LITERARY = ['Short story', 'Memoir', 'Speech'];
const POSITIONS = ['GK', 'LB', 'LCB', 'RCB', 'RB', 'CDM', 'LCM', 'RCM', 'LW', 'ST', 'RW'];
// How long a text should be and how hard, by division: [words low, words high, grade low, grade high]
const TARGET = { d4: [120, 200, 1.8, 5.5], d3: [170, 260, 3, 7], d2: [220, 330, 4, 8.5], d1: [270, 420, 5, 10.5] };

let errors = 0;
let warnings = 0;
const err = (where, msg) => { errors++; console.log(`  ✖ [${where}] ${msg}`); };
const warn = (where, msg) => { warnings++; console.log(`  ! [${where}] ${msg}`); };
const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const distinct = (items) => new Set(items.map((s) => String(s).trim().toLowerCase())).size === items.length;

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}
// The Flesch-Kincaid grade: a rough school grade from sentence length and word length.
function readingGrade(blocks, units) {
  const words = wordsIn(blocks.filter((b) => blockOf(b).as !== 'table' && blockOf(b).as !== 'heading')).filter((w) => /[A-Za-z]/.test(w));
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (words.length / Math.max(1, units.length)) + 11.8 * (syl / Math.max(1, words.length)) - 15.59;
}

const dict = dictFile ? new Set(readFileSync(dictFile, 'utf8').split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter(Boolean)) : null;
// Words the simple endings below cannot work out.
const known = new Set(["can't", "won't", "o'clock"]);
function spell(where, text) {
  if (!dict) return;
  for (const raw of plain(String(text)).replace(/[’‘]/g, "'").split(/[^A-Za-z']+/)) {
    const w = raw.replace(/^'+|'+$/g, '');
    if (w.length < 3 || /^[A-Z]/.test(w) || known.has(w.toLowerCase())) continue;
    const forms = [w, w.replace(/'s$/, ''), w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/ly$/, ''), w.replace(/n't$/, ''), w.replace(/ies$/, 'y'), w.replace(/ied$/, 'y'), w.replace(/(.)\1ing$/, '$1'), w.replace(/(.)\1ed$/, '$1'), w.replace(/er$/, ''), w.replace(/est$/, ''), w.replace(/'(ll|ve|re|d)$/, '')];
    if (!forms.some((f) => dict.has(f.toLowerCase()))) warn(where, `not in the word list: “${w}”`);
  }
}

const ALL_WORDS = new Set(TEXTS.flatMap((t) => (t.words || []).map((w) => w.word)));
const seenIds = new Set();
const seenWords = new Map();
const rows = [];
const mix = {};

for (const d of DIVISIONS) {
  const texts = TEXTS.filter((t) => t.division === d.id);
  const league = texts.filter((t) => !t.cup);
  if (!texts.length) { warn(d.id, 'no texts yet'); continue; }
  if (league.length !== d.clubs.length) err(d.id, `${league.length} league texts for ${d.clubs.length} fixtures`);
  if (texts.filter((t) => t.cup).length !== 1) err(d.id, 'needs exactly one cup text');
  league.forEach((t, i) => { if (t.club !== d.clubs[i].id) err(t.id, `fixture ${i + 1} is against ${d.clubs[i].id}, but this text names ${t.club}`); });
  for (const club of [...d.clubs, d.cup.club]) for (const pos of Object.keys(club.cast || {})) if (!POSITIONS.includes(pos)) err(club.id, `cast: "${pos}" is not a position (${POSITIONS.join(', ')})`);
  // ---- the rivals' games against each other: three on each matchday, every pair once
  const ids = d.clubs.map((c) => c.id);
  const met = new Set();
  if (!Array.isArray(d.games) || d.games.length !== ids.length) err(d.id, `"games" needs one line for each of the ${ids.length} matchdays`);
  else {
    d.games.forEach((line, day) => {
      const games = gamesOn(d, day);
      if (games.length !== 3 || line.split(',').length !== 3) err(d.id, `matchday ${day + 1}: needs three games written like "pinecrest 2-1 millcreek"`);
      const busy = new Set();
      for (const g of games) {
        for (const c of [g.home, g.away]) {
          if (!ids.includes(c)) err(d.id, `matchday ${day + 1}: "${c}" is not a club of this division`);
          else if (c === ids[day]) err(d.id, `matchday ${day + 1}: ${c} plays you that day`);
          else if (busy.has(c)) err(d.id, `matchday ${day + 1}: ${c} plays twice`);
          busy.add(c);
        }
        const pair = [g.home, g.away].sort().join(' and ');
        if (met.has(pair)) err(d.id, `matchday ${day + 1}: ${pair} have already met`);
        met.add(pair);
      }
    });
    const pairs = (ids.length * (ids.length - 1)) / 2;
    if (met.size !== pairs) err(d.id, `the rivals should meet in ${pairs} games, not ${met.size}`);
  }
  mix[d.id] = { skills: {}, types: {}, mc: 0, longest: 0 };

  for (const t of texts) {
    const at = t.id || t.title || '?';
    if (!isText(t.id)) err(at, 'missing id');
    if (seenIds.has(t.id)) err(at, 'duplicate id');
    seenIds.add(t.id);
    for (const key of ['kind', 'title', 'by', 'purpose']) if (!isText(t[key])) err(at, `missing "${key}"`);
    if (!clubById(t.club)) err(at, `unknown club "${t.club}"`);
    if (t.cup && t.club !== d.cup.club.id) err(at, `the cup text must be against ${d.cup.club.id}`);
    if (!Array.isArray(t.text) || !t.text.length) { err(at, 'missing "text"'); continue; }

    // ---- the text itself
    t.text.forEach((block, i) => {
      const b = blockOf(block);
      if (!BLOCKS.includes(b.as)) err(at, `text[${i}] has unknown "as: ${b.as}"`);
      if (b.as === 'table') {
        if (!Array.isArray(b.cols) || !Array.isArray(b.rows) || b.rows.some((r) => r.length !== b.cols.length)) err(at, `text[${i}]: every table row needs ${b.cols ? b.cols.length : '?'} cells`);
        return;
      }
      if (!isText(b.text)) return err(at, `text[${i}] is empty`);
      if (b.as === 'who' && !isText(b.name)) err(at, `text[${i}] needs a name`);
      if (/["']/.test(b.text)) warn(at, `text[${i}] uses straight quotes; use curly “ ” ‘ ’: ${b.text.slice(0, 50)}…`);
      if (/ {2,}/.test(b.text)) warn(at, `text[${i}] has a double space`);
      spell(at, b.text);
    });
    const units = textUnits(t.text);
    for (const u of units) {
      if ((u.text.match(/\*/g) || []).length % 2) err(at, `italics (*…*) must open and close inside one sentence: “${u.text}”`);
      if (/^[a-z]/.test(plain(u.text))) warn(at, `sentence starts with a lowercase letter (bad split?): “${u.text}”`);
    }
    const dupes = units.filter((u, i) => units.findIndex((x) => x.text === u.text) !== i);
    for (const u of dupes) warn(at, `the same sentence appears twice (proof quotes cannot tell them apart): “${u.text}”`);
    const count = wordsIn(t.text).length;
    const grade = readingGrade(t.text, units);
    const [lo, hi, glo, ghi] = TARGET[d.id];
    if (count < lo || count > hi) warn(at, `${count} words (${d.name} aims for ${lo}–${hi})`);
    // (Stories, memoirs and speeches are written in short sentences and always
    // score low. What makes them hard is under the words, so only the top of
    // the range is checked for them.)
    const literary = t.cup || LITERARY.includes(t.kind);
    if ((grade < glo && !literary) || grade > ghi) warn(at, `reading grade ≈ ${grade.toFixed(1)} (${d.name} aims for ${glo}–${ghi})`);
    rows.push({ id: t.id, kind: t.kind, words: count, sentences: units.length, grade });
    if (showUnits) for (const u of units) console.log(`      ${u.id.padEnd(5)} ${u.text}`);

    const resolve = (snippet, what, many) => {
      if (!isText(snippet)) return err(at, `${what}: empty quote`);
      const hits = unitsMatching(units, snippet);
      if (hits.length === 0) err(at, `${what}: not found in the text: “${snippet}”`);
      else if (hits.length > 1 && !many) err(at, `${what}: matches ${hits.length} sentences, make it longer: “${snippet}”`);
    };

    // ---- vocabulary
    const all = t.text.map((b) => plain(blockOf(b).text || '')).join('\n');
    if (!Array.isArray(t.words) || t.words.length !== 3) err(at, 'needs exactly 3 vocabulary words');
    for (const w of t.words || []) {
      const wat = `${at} › word ${w.word}`;
      if (!isText(w.word) || !isText(w.def) || !isText(w.ex)) { err(wat, 'needs word, def and ex'); continue; }
      if (!POS.includes(w.pos)) err(wat, `"pos" must be one of ${POS.join(', ')}`);
      const surface = w.in || w.word;
      if (!new RegExp('(^|[^A-Za-z])' + surface.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)', 'i').test(all)) err(wat, `“${surface}” does not appear in the text (set "in" to the exact form used)`);
      const marked = w.ex.match(/\*([^*]+)\*/g) || [];
      if (marked.length !== 1 || marked[0].slice(1, -1).toLowerCase() !== (w.in || w.word).toLowerCase()) err(wat, `"ex" must contain the word once, marked like *${w.in || w.word}*`);
      if (w.def.split(/\s+/).length > 18) warn(wat, 'definition is long; aim for 16 words or fewer');
      if (new RegExp('\\b' + w.word + '\\b', 'i').test(w.def)) warn(wat, 'definition uses the word itself');
      const key = w.word.toLowerCase();
      if (seenWords.has(key)) err(wat, `vocabulary word also used in ${seenWords.get(key)}`);
      seenWords.set(key, t.id);
      if (!Array.isArray(w.wrong) || w.wrong.length < 3) warn(wat, 'give "wrong": three or more other vocabulary words that plainly do not fit the example sentence');
      else {
        if (!distinct(w.wrong) || w.wrong.includes(w.word)) err(wat, '"wrong" must list different words, and not the word itself');
        for (const x of w.wrong) if (!ALL_WORDS.has(x)) err(wat, `"wrong" names "${x}", which is not a vocabulary word of any brief`);
      }
      spell(wat, w.def + ' ' + w.ex);
    }

    // ---- questions
    const qs = Array.isArray(t.questions) ? t.questions : [];
    if (qs.length !== 6) err(at, `has ${qs.length} questions (needs 6)`);
    const plainQs = qs.filter((q) => q.type === 'mc').length;
    if (plainQs > 4) warn(at, `${plainQs} of the questions are plain multiple choice; use the other kinds too`);
    const want = d.id === 'd4' ? 3 : 4;
    qs.forEach((q, i) => {
      const qat = `${at} › Q${i + 1}`;
      if (!TYPES.includes(q.type)) return err(qat, `unknown type "${q.type}"`);
      if (!SKILL_IDS.includes(q.skill)) err(qat, `unknown skill "${q.skill}"`);
      mix[d.id].skills[q.skill] = (mix[d.id].skills[q.skill] || 0) + 1;
      mix[d.id].types[q.type] = (mix[d.id].types[q.type] || 0) + 1;
      if (!isText(q.q)) err(qat, 'missing "q"');
      if (!isText(q.why)) err(qat, 'missing "why"');
      else if (q.why.split(/\s+/).length > 75) warn(qat, '"why" is long; keep it under about 65 words');
      spell(qat, `${q.q} ${q.why}`);
      if (q.evidence !== undefined) {
        if (!Array.isArray(q.evidence)) err(qat, '"evidence" must be a list of quotes');
        else q.evidence.forEach((s) => resolve(s, `${qat} evidence`));
      }
      // (a question about a table has no sentence to point at: mark it `table: true`)
      if ((q.type === 'mc' || q.type === 'multi') && q.skill !== 'main' && q.skill !== 'craft' && !q.table && !(q.evidence && q.evidence.length)) warn(qat, 'add "evidence" quotes so the explanation can point at the text');

      if (q.type === 'mc') {
        if (!Array.isArray(q.choices) || q.choices.length !== want) return err(qat, `mc needs exactly ${want} choices in the ${d.name}`);
        if (!q.choices.every(isText) || !distinct(q.choices)) err(qat, 'choices must be different, non-empty strings');
        const lens = q.choices.map((c) => c.length);
        const longestWrong = Math.max(...lens.slice(1));
        if (lens[0] > 1.25 * longestWrong && lens[0] > 30) warn(qat, `the right answer is much longer than the wrong ones (${lens.join(', ')})`);
        mix[d.id].mc++;
        if (lens[0] > longestWrong) mix[d.id].longest++;
        q.choices.forEach((c) => spell(qat, c));
      } else if (q.type === 'multi') {
        if (!Array.isArray(q.choices) || q.choices.length < 4 || q.choices.length > 6) return err(qat, 'multi needs 4 to 6 choices');
        if (!distinct(q.choices)) err(qat, 'choices must be different');
        if (!Number.isInteger(q.pick) || q.pick < 2 || q.pick >= q.choices.length - 1) err(qat, '"pick" must be 2 or more, and leave at least two wrong choices');
        if (!new RegExp(['', '', 'TWO', 'THREE'][q.pick] || 'x').test(q.q)) warn(qat, `the question should say how many to choose (${['', '', 'TWO', 'THREE'][q.pick]})`);
        q.choices.forEach((c) => spell(qat, c));
      } else if (q.type === 'evidence') {
        if (!Array.isArray(q.answer) || !q.answer.length) return err(qat, 'evidence needs "answer": a list of quotes');
        q.answer.forEach((s) => resolve(s, `${qat} answer`));
      } else if (q.type === 'order') {
        if (!Array.isArray(q.items) || q.items.length < 3 || q.items.length > 5) return err(qat, 'order needs 3 to 5 items');
        if (!distinct(q.items)) err(qat, 'items must be different');
        q.items.forEach((c) => spell(qat, c));
      } else if (q.type === 'sort') {
        if (!Array.isArray(q.bins) || q.bins.length < 2 || q.bins.length > 3) return err(qat, 'sort needs 2 or 3 bins');
        if (!Array.isArray(q.items) || q.items.length < 4 || q.items.length > 6) return err(qat, 'sort needs 4 to 6 items');
        for (const it of q.items) if (!isText(it.t) || !Number.isInteger(it.bin) || it.bin < 0 || it.bin >= q.bins.length) err(qat, `bad item: ${JSON.stringify(it)}`);
        for (let b = 0; b < q.bins.length; b++) if (!q.items.some((it) => it.bin === b)) err(qat, `nothing goes in “${q.bins[b]}”`);
        if (q.bins.length === 2 && q.items.every((it, k) => it.bin === k % 2)) warn(qat, 'the items alternate neatly between the bins; mix them up');
        q.items.forEach((it) => spell(qat, it.t));
      } else if (q.type === 'cloze') {
        const marks = (q.text.match(/\[(\d)\]/g) || []).map((m) => Number(m[1]));
        if (!Array.isArray(q.blanks) || marks.length !== q.blanks.length || marks.some((m, k) => m !== k + 1)) return err(qat, 'cloze text must contain [1], [2], ... once each, one per blank');
        if (!Array.isArray(q.extra) || q.extra.length < 2) err(qat, 'cloze needs at least 2 extra words');
        if (!distinct([...q.blanks, ...(q.extra || [])])) err(qat, 'blanks and extra words must all be different');
        spell(qat, q.text + ' ' + [...q.blanks, ...(q.extra || [])].join(' '));
      }
    });

    if (list) {
      console.log(`\n=== ${t.id} · ${t.kind} · ${t.title} (${count} words, grade ${grade.toFixed(1)})\n    ${t.purpose}`);
      for (const block of t.text) {
        const b = blockOf(block);
        if (b.as === 'table') console.log(`    [table] ${b.cols.join(' | ')}\n` + b.rows.map((r) => '            ' + r.join(' | ')).join('\n'));
        else console.log(`    ${b.as === 'heading' ? '## ' : b.as === 'who' ? b.name + ': ' : b.as === 'step' ? b.n + '. ' : ''}${plain(b.text)}`);
      }
      for (const w of t.words) console.log(`    · ${w.word} (${w.pos}): ${w.def} — ${plain(w.ex)}`);
      qs.forEach((q, i) => {
        console.log(`  Q${i + 1} [${q.type}/${q.skill}] ${plain(q.q)}`);
        if (q.type === 'mc') q.choices.forEach((c, k) => console.log(`       ${k === 0 ? '✓' : ' '} ${plain(c)}`));
        if (q.type === 'multi') q.choices.forEach((c, k) => console.log(`       ${k < q.pick ? '✓' : ' '} ${plain(c)}`));
        if (q.type === 'evidence') q.answer.forEach((c) => console.log(`       ✓ “${c}”`));
        if (q.type === 'order') q.items.forEach((c, k) => console.log(`       ${k + 1}. ${plain(c)}`));
        if (q.type === 'sort') q.items.forEach((it) => console.log(`       ${plain(it.t)}  →  ${q.bins[it.bin]}`));
        if (q.type === 'cloze') console.log(`       ${q.text.replace(/\[(\d)\]/g, (_, n) => '[' + q.blanks[n - 1] + ']')}   (extra: ${q.extra.join(', ')})`);
        console.log(`       why: ${plain(q.why)}`);
      });
    }
  }
}

console.log('\nText                 Kind                     Words  Sentences  Grade');
for (const r of rows) console.log(`${r.id.padEnd(20)} ${r.kind.padEnd(24)} ${String(r.words).padStart(5)}  ${String(r.sentences).padStart(9)}  ${r.grade.toFixed(1).padStart(5)}`);
for (const [id, m] of Object.entries(mix)) {
  console.log(`${id}: skills ${JSON.stringify(m.skills)} · kinds ${JSON.stringify(m.types)} · right answer is the longest choice in ${m.longest} of ${m.mc} pick-one questions`);
  // By chance it would be the longest in a third (three choices) or a quarter (four) of them.
  if (m.mc && m.longest / m.mc > 0.4) warn(id, `the right answer is the longest choice in ${m.longest} of ${m.mc} pick-one questions; a reader can learn to pick the long one`);
}
const total = rows.reduce((n, r) => n + r.words, 0);
console.log(`\n${rows.length} texts, ${total} words, ${TEXTS.reduce((n, t) => n + t.questions.length, 0)} questions, ${seenWords.size} vocabulary words · ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
