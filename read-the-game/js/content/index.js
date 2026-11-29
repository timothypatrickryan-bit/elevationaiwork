// Gathers the texts of every division and gets them ready for the game.
//
// In the content files the right answer always comes first (see
// CONTENT-GUIDE.md). Here each question gets the fields the question widgets
// expect, and an id that saved progress can refer to.

import { DIVISIONS } from './clubs.js';
import d4 from './d4.js';
import d3 from './d3.js';
import d2 from './d2.js';
import d1 from './d1.js';

const FILES = { d4, d3, d2, d1 };

function ready(text, divisionId) {
  text.division = divisionId;
  text.questions.forEach((q, i) => {
    q.id = `${text.id}:${i}`;
    if (q.type === 'mc') q.answer = 0;
    if (q.type === 'multi') q.answers = Array.from({ length: q.pick }, (_, k) => k);
  });
  return text;
}

export const TEXTS = [];
for (const d of DIVISIONS) for (const text of FILES[d.id] || []) TEXTS.push(ready(text, d.id));

export const textById = (id) => TEXTS.find((t) => t.id === id) || null;
// The league texts of a division, in fixture order.
export const leagueTexts = (divisionId) => TEXTS.filter((t) => t.division === divisionId && !t.cup);
export const cupText = (divisionId) => TEXTS.find((t) => t.division === divisionId && t.cup) || null;

// Every vocabulary word in the game, with the text it comes from.
export const WORDS = TEXTS.flatMap((t) => t.words.map((w) => ({ ...w, from: t.id })));
export const wordByKey = (key) => WORDS.find((w) => w.word === key) || null;

export { DIVISIONS };
export { SKILLS, skillById } from './skills.js';
