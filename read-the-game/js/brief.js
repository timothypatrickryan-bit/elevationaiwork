// The brief: the text that is read before a match and kept open during it.
// This file turns a text from js/content into a page, lets vocabulary words be
// tapped for their meaning, and reads the text aloud with the recorded voice.

import { blockOf, unitsOf, spokenLines } from './text.js';
import { rich, esc, el, ICON } from './ui.js';
import { speak, stopSpeaking, hasVoice, prepareVoice, sfx } from './audio.js';

// Wraps the first place each vocabulary word appears, so it can be tapped.
function markWords(text, pending) {
  let out = text;
  pending.forEach((w, key) => {
    const surface = (w.in || w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exact = new RegExp('(^|[^A-Za-z\u0001-\u0003])(' + surface + ')(?![A-Za-z])');
    const m = exact.exec(out) || new RegExp(exact.source, 'i').exec(out);
    if (!m) return;
    const at = m.index + m[1].length;
    out = out.slice(0, at) + '\u0001' + key + '\u0002' + m[2] + '\u0003' + out.slice(at + m[2].length);
    pending.delete(key);
  });
  return rich(out).replace(/\u0001([^\u0002]+)\u0002([^\u0003]+)\u0003/g, (_, key, shown) => `<span class="pw" role="button" tabindex="0" data-word="${esc(key)}">${shown}</span>`);
}

export function briefHtml(text) {
  const pending = new Map(text.words.map((w) => [w.word, w]));
  let para = 0;
  const body = text.text
    .map((block, bi) => {
      const b = blockOf(block);
      if (b.as === 'heading') return `<h3 class="b b-heading" data-b="${bi}">${rich(b.text)}</h3>`;
      if (b.as === 'table') {
        return `<table class="b b-table" data-b="${bi}">${b.caption ? `<caption>${rich(b.caption)}</caption>` : ''}<thead><tr>${b.cols.map((c) => `<th>${rich(c)}</th>`).join('')}</tr></thead><tbody>${b.rows
          .map((r) => `<tr>${r.map((c) => `<td>${rich(String(c))}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`;
      }
      para++;
      const spans = unitsOf(block)
        .map((unit, ui) => `<span class="u" data-u="${bi}.${ui}">${markWords(unit, pending)}</span>`)
        .join(' ');
      const lead = b.as === 'who' ? `<b class="who${b.name === 'Q' ? ' is-q' : ''}">${esc(b.name)}</b> ` : b.as === 'step' ? `<b class="step-n">${esc(b.n)}</b> ` : '';
      return `<p class="b b-${b.as}" data-b="${bi}"><i class="b-n" aria-hidden="true">${para}</i>${lead}${spans}</p>`;
    })
    .join('');
  return `<article class="brief">
    <p class="brief-kind">${esc(text.kind)}</p>
    <h2 class="brief-title">${rich(text.title)}</h2>
    <p class="brief-by">${esc(text.by)}</p>
    <div class="brief-rule"></div>
    ${body}
  </article>`;
}

// Tapping a vocabulary word shows what it means. Returns a function that
// stops listening. `held()` may name one word whose meaning is not shown for
// now, because a question is asking for it.
export function wireWords(root, text, onLook, held) {
  let card = null;
  const close = () => {
    if (card) card.remove();
    card = null;
  };
  const show = (target) => {
    close();
    const w = text.words.find((x) => x.word === target.dataset.word);
    if (!w) return;
    sfx('tap');
    const hide = held && held() === w.word;
    card = el(hide ? `<div class="wordcard" role="note"><b>${esc(w.in || w.word)}</b><p>That is the question. Work it out from the sentences around it.</p></div>` : `<div class="wordcard" role="note"><b>${esc(w.word)}</b> <i>${esc(w.pos)}</i><p>${esc(w.def)}</p></div>`);
    const host = root.closest('.screen, .match') || document.body;
    host.appendChild(card);
    const r = target.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    const cw = card.offsetWidth;
    card.style.left = Math.max(8, Math.min(h.width - cw - 8, r.left - h.left + r.width / 2 - cw / 2)) + 'px';
    const below = r.bottom - h.top + 8;
    card.style.top = (below + card.offsetHeight > h.height - 8 ? r.top - h.top - card.offsetHeight - 8 : below) + 'px';
    if (onLook && !hide) onLook(w.word);
  };
  const onClick = (e) => {
    const target = e.target.closest('.pw');
    // While a sentence is being chosen as proof, a tap belongs to the sentence.
    if (target && root.contains(target) && !root.classList.contains('picking')) show(target);
    else close();
  };
  document.addEventListener('click', onClick);
  root.addEventListener('scroll', close, { passive: true });
  return () => {
    close();
    document.removeEventListener('click', onClick);
    root.removeEventListener('scroll', close);
  };
}

// The read-aloud button. It reads the text one line at a time (the title, the
// headings, who is speaking, and every sentence) and lights up what is being
// read. The button hides itself when there are no recordings for this text.
export function wireListen(root, text, button) {
  const lines = spokenLines(text);
  const says = lines.map((l) => l.say);
  let playing = false;
  let from = 0;
  button.hidden = true;
  hasVoice(says).then((ok) => {
    button.hidden = !ok;
    if (ok) prepareVoice(says.slice(0, 1));
  });
  const nodeAt = (at) =>
    at === 'title' ? root.querySelector('.brief-title') : at[0] === 'b' ? root.querySelector(`.b[data-b="${at.slice(1)}"]`) : at[0] === 'w' ? root.querySelector(`.b[data-b="${at.slice(1)}"] .who`) : root.querySelector(`.u[data-u="${at}"]`);
  const mark = (at) => {
    root.querySelectorAll('.is-read').forEach((x) => x.classList.remove('is-read'));
    const node = at === null ? null : nodeAt(at);
    if (!node) return;
    node.classList.add('is-read');
    const box = root.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    if (r.top < box.top + 30 || r.bottom > box.bottom - 60) root.scrollTo ? root.scrollTo({ top: root.scrollTop + r.top - box.top - box.height * 0.3, behavior: 'smooth' }) : (root.scrollTop += r.top - box.top - 60);
  };
  const paint = () => {
    button.innerHTML = playing ? `${ICON.pause}<span>Pause</span>` : `${ICON.sound}<span>Listen</span>`;
    button.setAttribute('aria-pressed', playing ? 'true' : 'false');
  };
  const stop = () => {
    if (!playing) return;
    playing = false;
    stopSpeaking();
    paint();
  };
  const start = (at) => {
    from = at;
    playing = true;
    paint();
    speak(says.slice(at), (i) => {
      if (i < 0) return;
      from = at + i;
      mark(lines[from].at);
    }).then((how) => {
      if (how === 'stopped' && playing) return; // a new start took over
      if (how !== 'stopped') from = 0;
      playing = false;
      mark(how === 'stopped' && lines[from] ? lines[from].at : null);
      paint();
    });
  };
  const onButton = () => {
    sfx('tap');
    if (playing) stop();
    else start(from);
  };
  // While it is reading, a tap on a sentence jumps to it.
  const onText = (e) => {
    const u = e.target.closest('.u');
    if (!u || !playing || root.classList.contains('picking')) return;
    const at = lines.findIndex((l) => l.at === u.dataset.u);
    if (at >= 0) {
      playing = false;
      stopSpeaking();
      start(at);
    }
  };
  paint();
  button.addEventListener('click', onButton);
  root.addEventListener('click', onText);
  return {
    stop,
    destroy() {
      stop();
      mark(null);
      button.removeEventListener('click', onButton);
      root.removeEventListener('click', onText);
    },
  };
}
