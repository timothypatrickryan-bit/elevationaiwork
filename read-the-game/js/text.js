// Text helpers shared by the game and by the tools. Nothing in this file
// touches the page, so Node can import it too.
//
// A text is a list of blocks. A block is either a plain string (a normal
// paragraph) or an object:
//   { as: 'heading', text }            a subheading
//   { as: 'who', name, text }          one turn of an interview, a forum post, a speaker
//   { as: 'step', n, text }            a numbered step
//   { as: 'note', text }               a document inside the text (a clause, a letter)
//   { as: 'table', caption, cols, rows } a small table
// Inside any block, *asterisks* mark italics.
//
// Each block is cut into "units", one per sentence. Units are what the reader
// taps in "find the proof" questions, what lights up when an answer is
// explained, and what the recorded voice reads one at a time.

const SPEECH_VERBS =
  'said|asked|whispered|shouted|called|cried|replied|answered|muttered|yelled|gasped|laughed|added|' +
  'began|continued|exclaimed|groaned|sighed|snapped|demanded|wondered|murmured|warned|announced|agreed|' +
  'admitted|insisted|repeated|joked|grumbled|declared|roared|growled|chuckled|suggested|promised|' +
  'protested|explained|wrote|told|argued|claimed|noted|recalled';

// “Go!” Marek shouted.  ->  the words after the closing quote are a dialogue
// tag, not a new sentence.
const TAG_AFTER_QUOTE = new RegExp("^[A-Z][A-Za-z’']*(?:\\s[A-Z][A-Za-z’']*)?\\s(?:" + SPEECH_VERBS + ')\\b');

// A full stop after one of these is not the end of a sentence.
const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Mt|vs|etc|No)|\b[A-Z])\.$/;

const SENTENCE_BREAK = /([.!?…]+)(["”’)\]*]*)\s+(?=["“‘(\[*]*[A-Z0-9$])/g;

export function blockOf(block) {
  if (typeof block === 'string') return { as: 'p', text: block };
  return { ...block, as: block.as || 'p', text: block.text || '' };
}

export function splitSentences(text) {
  const out = [];
  let start = 0;
  let m;
  SENTENCE_BREAK.lastIndex = 0;
  while ((m = SENTENCE_BREAK.exec(text))) {
    const end = m.index + m[0].length;
    const upToStop = text.slice(start, m.index + m[1].length);
    if (m[1] === '.' && ABBREVIATION.test(upToStop)) continue;
    const closesQuote = /["”]/.test(m[2]);
    if (closesQuote && m[1] !== '.' && TAG_AFTER_QUOTE.test(text.slice(end))) continue;
    out.push(text.slice(start, end).trim());
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

// Units of one block: none for headings and tables, sentences otherwise.
export function unitsOf(block) {
  const b = blockOf(block);
  if (b.as === 'heading' || b.as === 'table') return [];
  return splitSentences(b.text);
}

// Every unit in a text, in reading order, with a stable id "block.unit".
export function textUnits(blocks) {
  const all = [];
  blocks.forEach((block, bi) => {
    unitsOf(block).forEach((text, ui) => all.push({ id: bi + '.' + ui, block: bi, index: ui, text }));
  });
  return all;
}

// What the recorded voice reads, in order: the title, then every heading,
// every speaker's name and every sentence. A table is not read aloud; the
// voice only says that it is there. Each line is { say, at }:
//   say   the words, which are also how the recording is found
//   at    what lights up meanwhile: 'title', 'b3' (block 3, a heading or a
//         table), 'w3' (the speaker's name on block 3) or a unit id like '3.0'
export const TABLE_CUE = 'Now read the table.';
export function spokenLines(text) {
  const lines = [{ say: text.title, at: 'title' }];
  text.text.forEach((block, bi) => {
    const b = blockOf(block);
    if (b.as === 'heading') lines.push({ say: b.text, at: 'b' + bi });
    else if (b.as === 'table') lines.push({ say: TABLE_CUE, at: 'b' + bi });
    else {
      if (b.as === 'who') lines.push({ say: b.name, at: 'w' + bi });
      unitsOf(block).forEach((unit, ui) => lines.push({ say: unit, at: bi + '.' + ui }));
    }
  });
  return lines;
}

export function plain(text) {
  return String(text).replace(/\*/g, '');
}

// Loose matching form: no italics markers, straight quotes, single spaces.
export function normalize(text) {
  return plain(text)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Ids of the units that contain the snippet (a snippet is a short exact quote
// copied from the text).
export function unitsMatching(units, snippet) {
  const needle = normalize(snippet);
  return units.filter((u) => normalize(u.text).includes(needle)).map((u) => u.id);
}

export function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Escapes, then turns *italics* into <em>.
export function inlineHtml(text) {
  return escapeHtml(text).replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

// The words a reader has to read: paragraphs, headings and table cells.
export function wordsIn(blocks) {
  const parts = [];
  for (const raw of blocks) {
    const b = blockOf(raw);
    if (b.as === 'table') parts.push(b.caption || '', ...(b.cols || []), ...(b.rows || []).flat().map(String));
    else parts.push(plain(b.text));
  }
  return parts
    .join(' ')
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w));
}

export const wordCount = (blocks) => wordsIn(blocks).length;
