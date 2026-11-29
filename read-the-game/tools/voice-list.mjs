#!/usr/bin/env node
// Lists everything the recorded voice reads aloud, for tools/make-voice.py.
//
//   node tools/voice-list.mjs > /tmp/voice-list.json
//
// Each entry is { pack, kind, text } and sometimes { say }. A pack is one file
// of recordings: one per text (named after the text's id), and "ui" for the
// few lines that are not part of any text. `text` is what the game looks the
// recording up by; `say` is given only where the voice has to be told
// something else than what is written (a speaker called "Q" is announced as
// "Question"). `kind` is "title" for titles, headings and names, and "read"
// for sentences.
//
//   --count   only print how many lines and words there are
//   --odd     print the lines with digits or unusual characters in them
//             (worth a listen: the voice has to turn them into words)

import { TEXTS } from '../js/content/index.js';
import { spokenLines, TABLE_CUE } from '../js/text.js';

// How a speaker's name is announced, where reading the letters would not do.
const NAMES = {
  Q: 'Question.',
  FoxFan88: 'Fox Fan eighty-eight.',
  StatsSteve: 'Stats Steve.',
  OldTimerEd: 'Old Timer Ed.',
  GoalieMom: 'Goalie Mom.',
};

const out = [];
const seen = new Set();
// The same as clipKey() in js/audio.js.
const key = (text) => String(text).replace(/\*/g, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
function add(pack, kind, text, say) {
  if (!text) return;
  const k = key(text);
  if (seen.has(k)) return;
  seen.add(k);
  out.push(say ? { pack, kind, text: k, say } : { pack, kind, text: k });
}

add('ui', 'title', TABLE_CUE);
for (const t of TEXTS) {
  for (const line of spokenLines(t)) {
    if (line.at[0] === 'w') add(t.id, 'title', line.say, NAMES[line.say] || line.say + '.');
    else add(t.id, /^\d/.test(line.at) ? 'read' : 'title', line.say);
  }
}

if (process.argv.includes('--count')) {
  const words = out.reduce((n, e) => n + e.text.split(' ').length, 0);
  console.log(out.length, 'lines in', new Set(out.map((e) => e.pack)).size, 'packs ·', words, 'words · longest line', Math.max(...out.map((e) => e.text.split(' ').length)), 'words');
} else if (process.argv.includes('--odd')) {
  for (const e of out) if (/[^A-Za-z\s.,!?;:'"()-]/.test(e.text)) console.log(`${e.pack.padEnd(6)} ${e.text}`);
} else console.log(JSON.stringify(out, null, 1));
