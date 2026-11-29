// One match. The brief has been read; now the game is decided at six key
// moments, three chances for the player's club and three for the other side.
// Each key moment is a question about the brief:
//
//   right the first time    a goal for you, or a clean stop at the back
//   right the second time   so close: a save, the post, a scramble
//   missed                  the chance is gone, or the other side scores
//
// Twice in a match a video review can change that: by finding the sentence
// that proves the right answer, a saved shot is given as a goal, or a goal
// against is ruled out.

import { el, esc, rich, ICON, crest, rng, hash, shuffle, pick } from './ui.js';
import { createPitch, ROLES } from './pitch.js';
import { SCENES, sceneById, kickoff } from './scenes.js';
import { briefHtml, wireWords } from './brief.js';
import { makeWidget, howTo, rightAnswer } from './questions.js';
import { textUnits, unitsMatching, plain, wordCount } from './text.js';
import { sfx, setCrowd, stopSpeaking } from './audio.js';
import { S, saveSession, TEXT_SIZES } from './store.js';
import { clubById, divisionById, DIVISIONS, RIVAL_NAMES } from './content/clubs.js';
import { skillById } from './content/skills.js';

const HEAD = {
  first: ['Spot on.', 'Read it perfectly.', 'Exactly right.', 'That is the one.'],
  retry: ['Not quite.', 'Look again.', 'Not that one.'],
  second: ['Got it on the second look.', 'Right this time.'],
  missed: ['Not this time.', 'That one got away.'],
};
const ORDERS = ['ADADAD', 'AADDAD', 'DAADDA', 'ADDADA', 'DADAAD'];
const NUMBERS = [1, 3, 5, 4, 2, 6, 8, 10, 11, 9, 7]; // shirt numbers in the order of ROLES

const canReview = (q) => (q.type === 'mc' || q.type === 'multi') && Array.isArray(q.evidence) && q.evidence.length > 0 && q.review !== false;
const resultFor = (kind, outcome) => (kind === 'attack' ? { first: 'goal', second: 'near', missed: 'stopped' } : { first: 'stopped', second: 'near', missed: 'goal' })[outcome];

export function createMatch(host, cfg) {
  // cfg: { text, rematch, resume (a saved session or null), speed, penalties(host) -> Promise<{ us, them }>, onDone(result), onQuit() }
  const st = S();
  const text = cfg.text;
  const rival = clubById(text.club);
  const units = textUnits(text.text);
  const plays = (st.results[text.id] || {}).plays || 0;
  const rnd = rng(hash(text.id + ':' + plays + ':' + (cfg.seed || 0)));
  let alive = true;
  let phase = 'watch'; // watch, think, review, half, full
  let current = null; // the question on screen, for the automated play-throughs
  let tick = Date.now();

  function makePlan() {
    const order = pick(ORDERS, rnd);
    const mins = [...[0, 1, 2].map((k) => 5 + k * 13 + Math.floor(rnd() * 11)), ...[0, 1, 2].map((k) => 48 + k * 14 + Math.floor(rnd() * 12))];
    const deck = () => {
      const open = shuffle(SCENES.filter((s) => s.id !== 'penalty'), rnd).map((s) => s.id);
      if (rnd() < 0.3) open.splice(1 + Math.floor(rnd() * 2), 0, 'penalty');
      return open;
    };
    const decks = { A: deck(), D: deck() };
    return order.split('').map((k, i) => ({ kind: k === 'A' ? 'attack' : 'defend', scene: decks[k].shift(), flip: rnd() < 0.5, minute: mins[i] }));
  }
  const session = cfg.resume || { textId: text.id, rematch: !!cfg.rematch, at: 0, gf: 0, ga: 0, half: null, moments: [], scorers: [], misses: [], events: [], reviews: 2, plan: makePlan(), secs: 0 };

  // ---- the two teams
  // A player the text names takes the field in his own position.
  const cast = rival.cast || {};
  const names = shuffle(RIVAL_NAMES, rng(hash(rival.id)));
  // When the brief keeps a player out (the doctor's email about the Number 9), a substitute takes his place.
  const bench = text.lineup || null;
  const squad = st.squad.map((p) => (bench && p.pos === bench.out ? { ...p, num: bench.num, name: bench.name } : p));
  const home = { name: st.club.name, short: st.club.short, c1: st.club.c1, c2: st.club.c2, pattern: st.club.pattern, crest: st.club.crest, squad };
  // Where the game is played: at home, at the other club's ground (which grows
  // with the division), or, for a final, at a big ground that belongs to neither.
  const tier = DIVISIONS.indexOf(divisionById(text.division));
  const ground = text.cup ? Math.min(4, 2 + tier) : text.away ? Math.min(4, 1 + tier) : st.club.stadium;
  const away = { ...rival, squad: ROLES.map((pos, i) => ({ pos, num: NUMBERS[i], name: cast[pos] || names[i] })) };

  // ---- the page
  const root = el(`<div class="match" style="--read:${TEXT_SIZES[st.settings.size] || 20}px">
    <canvas class="match-canvas"></canvas>
    <div class="scorebar">
      <button class="round" data-act="pause" aria-label="Pause">${ICON.pause}</button>
      <div class="score" role="status">
        <span class="score-team">${crest({ ...home, id: 'me' }, 30)}<b>${esc(home.short)}</b></span>
        <span class="score-num"><b data-gf>0</b><i>–</i><b data-ga>0</b></span>
        <span class="score-team"><b>${esc(away.short)}</b>${crest(away, 30)}</span>
      </div>
      <div class="clock" data-clock>0′</div>
      <div class="reviews" data-reviews aria-label="Video reviews left"></div>
    </div>
    <div class="commentary" aria-live="polite"><span></span></div>
    <div class="bigcall" hidden></div>
    <div class="think" hidden>
      <div class="think-text scroll">${briefHtml(text)}</div>
      <div class="think-panel scroll"></div>
    </div>
    <div class="sheet" hidden></div>
  </div>`);
  host.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const dom = { canvas: $('.match-canvas'), bar: $('.scorebar'), gf: $('[data-gf]'), ga: $('[data-ga]'), clock: $('[data-clock]'), reviews: $('[data-reviews]'), say: $('.commentary span'), sayBox: $('.commentary'), call: $('.bigcall'), think: $('.think'), text: $('.think-text'), panel: $('.think-panel'), sheet: $('.sheet') };
  // The word a question asks about keeps its meaning to itself until the question is settled.
  let heldWord = '';
  const wordAsked = (q) => {
    if (q.skill !== 'words') return '';
    const asked = (q.q.match(/\*([^*]+)\*/g) || []).map((m) => m.slice(1, -1).toLowerCase());
    const w = text.words.find((x) => asked.includes(x.word.toLowerCase()) || asked.includes(String(x.in || '').toLowerCase()));
    return w ? w.word : '';
  };
  const unwire = wireWords(dom.text, text, null, () => heldWord);

  const say = (line) => {
    dom.say.textContent = line;
    dom.sayBox.classList.remove('is-new');
    void dom.sayBox.offsetWidth;
    dom.sayBox.classList.add('is-new');
  };
  const pitch = createPitch(dom.canvas, { home, away, stadium: ground, host: text.away ? 1 : 0, calm: st.settings.calm, onSay: say, onSound: sfx });
  const speedNow = () => cfg.speed || 1;
  pitch.setSpeed(speedNow());
  const fit = () => pitch.setInset(dom.bar.offsetHeight + 6, dom.sayBox.offsetHeight + 10);
  fit();
  const onResize = () => fit();
  window.addEventListener('resize', onResize);
  setCrowd(0.4 + 0.13 * ground);

  function drawScore() {
    dom.gf.textContent = session.gf;
    dom.ga.textContent = session.ga;
    dom.reviews.innerHTML = [0, 1].map((i) => `<i class="${i < session.reviews ? 'is-left' : ''}">${ICON.screen}</i>`).join('');
  }
  let callTimer = 0;
  function call(label, cls = '', ms = 1700) {
    window.clearTimeout(callTimer);
    dom.call.className = 'bigcall ' + cls;
    dom.call.textContent = label;
    dom.call.hidden = false;
    callTimer = window.setTimeout(() => (dom.call.hidden = true), ms / Math.max(1, speedNow() / 2));
  }
  function keepTime() {
    const now = Date.now();
    const secs = (now - tick) / 1000;
    tick = now;
    if (!document.hidden && secs < 60) session.secs += secs;
  }
  const timer = window.setInterval(keepTime, 5000);

  // ---- thinking: the brief on one side, the question on the other

  const proofIds = (q) => {
    const ids = [];
    for (const quote of q.evidence || (q.type === 'evidence' ? q.answer : [])) for (const id of unitsMatching(units, quote)) if (!ids.includes(id)) ids.push(id);
    return ids;
  };
  const clearMarks = () => dom.text.querySelectorAll('.is-proof, .is-hint').forEach((x) => x.classList.remove('is-proof', 'is-hint'));
  function bringIntoView(node) {
    if (!node) return;
    const box = dom.text.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    if (r.top < box.top + 20 || r.bottom > box.bottom - 30) {
      const to = Math.max(0, dom.text.scrollTop + r.top - box.top - box.height * 0.3);
      if (dom.text.scrollTo) dom.text.scrollTo({ top: to, behavior: st.settings.calm ? 'auto' : 'smooth' });
      else dom.text.scrollTop = to;
    }
  }
  const showProof = (q) => {
    clearMarks();
    const ids = proofIds(q);
    ids.forEach((id) => dom.text.querySelector(`.u[data-u="${id}"]`).classList.add('is-proof'));
    if (ids.length) bringIntoView(dom.text.querySelector(`.u[data-u="${ids[0]}"]`));
    return ids.length > 0;
  };
  const showHint = (q) => {
    clearMarks();
    const blocks = [...new Set(proofIds(q).map((id) => id.split('.')[0]))];
    blocks.forEach((b) => dom.text.querySelector(`.b[data-b="${b}"]`).classList.add('is-hint'));
    if (blocks.length) bringIntoView(dom.text.querySelector(`.b[data-b="${blocks[0]}"]`));
    return blocks.length > 0;
  };
  const dots = (now) =>
    session.plan
      .map((m, i) => {
        const done = session.moments[i];
        return `<i class="dot ${done ? 'is-' + done.outcome : i === now ? 'is-now' : ''}"></i>`;
      })
      .join('');
  const feedback = (kind, body) => `<div class="fb is-${kind}"><div class="fb-head">${kind === 'retry' || kind === 'missed' ? ICON.x : ICON.check}<b>${esc(pick(HEAD[kind]))}</b></div>${body}</div>`;
  function openThink(mode) {
    phase = mode;
    window.clearTimeout(callTimer);
    dom.call.hidden = true;
    dom.think.hidden = false;
    dom.think.classList.toggle('is-review', mode === 'review');
    dom.panel.scrollTop = 0;
  }
  function closeThink() {
    dom.think.hidden = true;
    clearMarks();
    current = null;
    phase = 'watch';
  }

  // Asks question i. Resolves with how it went: first, second or missed.
  function ask(i, about) {
    return new Promise((resolve) => {
      const m = session.plan[i];
      const q = text.questions[i];
      const skill = skillById(q.skill);
      const how = howTo(q);
      const reviewNext = (outcome) => session.reviews > 0 && canReview(q) && ((m.kind === 'attack' && outcome === 'second') || (m.kind === 'defend' && outcome === 'missed'));
      let tries = 0;
      let firstPick = '';
      const widget = makeWidget(q, {
        page: dom.text,
        units,
        changed: () => {
          const b = dom.panel.querySelector('[data-act="lock"]');
          if (b) b.disabled = !widget.ready();
        },
      });
      current = { q, widget, settled: false };
      heldWord = wordAsked(q);
      dom.panel.innerHTML = `<div class="q">
        <div class="q-head is-${m.kind}"><span class="q-tag">${m.kind === 'attack' ? 'Chance' : 'Danger'} · ${m.minute}′</span><span class="dots" role="img" aria-label="Key moment ${i + 1} of ${session.plan.length}">${dots(i)}</span></div>
        <p class="q-scene">${esc(about)}</p>
        <p class="q-skill"><b>${esc(skill.attr)}</b>${esc(skill.name)}</p>
        <h2 class="q-prompt">${rich(q.q)}</h2>
        <div class="q-feedback" aria-live="polite"></div>
        ${how ? `<p class="q-how">${esc(how)}</p>` : ''}
        <div class="q-widget">${widget.html}</div>
        <div class="q-actions"><button class="btn btn-main btn-big" data-act="lock" disabled>Lock it in</button></div>
      </div>`;
      widget.mount(dom.panel.querySelector('.q-widget'));
      clearMarks();
      openThink('think');

      const slot = () => dom.panel.querySelector('.q-feedback');
      function settle(outcome) {
        current.settled = true;
        heldWord = '';
        widget.reveal();
        const later = reviewNext(outcome);
        let body;
        if (later) {
          clearMarks();
          body = `<p class="fb-why">${outcome === 'second' ? 'You got there. Hold on to where the text says so. You may need to show it.' : `<span class="fb-label">The answer</span>${esc(rightAnswer(q))}. Hold on to that. There may be a way back.`}</p>`;
        } else {
          const lit = showProof(q);
          body = `<p class="fb-why"><span class="fb-label">${outcome === 'missed' ? 'The answer' : 'Why'}</span>${rich(q.why)}</p>${lit ? `<p class="fb-look">${ICON.book} The proof is lit up in the brief.</p>` : ''}`;
        }
        sfx(outcome === 'first' ? 'right' : outcome === 'second' ? 'almost' : 'missed');
        slot().innerHTML = feedback(outcome, body);
        const note = dom.panel.querySelector('.q-how');
        if (note) note.hidden = true;
        dom.panel.querySelector('.q-actions').innerHTML = `<button class="btn btn-main btn-big" data-act="on">Play on ${ICON.play}</button>`;
        dom.panel.querySelector('.dots').innerHTML = dots(i).replace('is-now', 'is-' + outcome);
        dom.panel.scrollTop = 0;
        if (outcome !== 'first') session.misses.push({ q: plain(q.q), right: rightAnswer(q), picked: firstPick });
        const onClick = (e) => {
          if (!e.target.closest('[data-act="on"]')) return;
          dom.panel.removeEventListener('click', onClick);
          sfx('tap');
          widget.destroy();
          closeThink();
          resolve(outcome);
        };
        dom.panel.addEventListener('click', onClick);
      }
      const onLock = (e) => {
        const b = e.target.closest('[data-act="lock"]');
        if (!b || b.disabled || current.settled) return;
        const verdict = widget.check();
        tries++;
        if (verdict.ok) {
          dom.panel.removeEventListener('click', onLock);
          return settle(tries === 1 ? 'first' : 'second');
        }
        if (tries === 1) {
          firstPick = widget.picked();
          sfx('almost');
          widget.afterMiss();
          b.disabled = true;
          const marked = showHint(q);
          const where = marked ? (q.type === 'evidence' ? 'It is in the part of the brief that Riley has marked.' : 'Riley has marked the part of the brief to reread.') : 'Think about the whole brief, then try once more.';
          slot().innerHTML = feedback('retry', `<p class="fb-why">${esc([verdict.note, where].filter(Boolean).join(' '))}</p><p class="fb-tip">${ICON.whistle}<span>${esc(skill.tips[0])}</span></p>`);
          dom.panel.scrollTop = 0;
          return;
        }
        dom.panel.removeEventListener('click', onLock);
        settle('missed');
      };
      dom.panel.addEventListener('click', onLock);
    });
  }

  // A video review: find the sentence that proves the right answer.
  // Resolves 'won' or 'lost'.
  function review(i) {
    return new Promise((resolve) => {
      const m = session.plan[i];
      const q = text.questions[i];
      let tries = 0;
      const widget = makeWidget({ type: 'evidence', answer: q.evidence }, {
        page: dom.text,
        units,
        changed: () => {
          const b = dom.panel.querySelector('[data-act="lock"]');
          if (b) b.disabled = !widget.ready();
        },
      });
      current = { q: { type: 'evidence' }, widget, settled: false, review: true };
      dom.panel.innerHTML = `<div class="q">
        <div class="q-head is-review"><span class="q-tag">${ICON.screen} Video review · ${m.minute}′</span></div>
        <p class="q-scene">${m.kind === 'attack' ? 'Did it cross the line? Show the referee the proof and the goal is yours.' : 'Was it offside? Show the referee the proof and the goal is ruled out.'}</p>
        <h2 class="q-prompt">${rich(q.q)}</h2>
        <p class="q-answer"><span class="fb-label">The answer</span>${esc(rightAnswer(q))}</p>
        <div class="q-feedback" aria-live="polite"></div>
        <p class="q-how">Tap the sentence in the brief that proves it, then lock it in.</p>
        <div class="q-widget">${widget.html}</div>
        <div class="q-actions"><button class="btn btn-main btn-big" data-act="lock" disabled>Lock it in</button></div>
      </div>`;
      widget.mount(dom.panel.querySelector('.q-widget'));
      clearMarks();
      openThink('review');
      const slot = () => dom.panel.querySelector('.q-feedback');
      const finish = (won) => {
        current.settled = true;
        widget.reveal();
        showProof(q);
        sfx(won ? 'right' : 'missed');
        const verdict = m.kind === 'attack' ? (won ? 'Goal given!' : 'No goal. The save stands.') : won ? 'No goal! It is ruled out.' : 'The goal stands.';
        slot().innerHTML = `<div class="fb is-${won ? 'first' : 'missed'}"><div class="fb-head">${won ? ICON.check : ICON.x}<b>${esc(verdict)}</b></div><p class="fb-why"><span class="fb-label">Why</span>${rich(q.why)}</p><p class="fb-look">${ICON.book} The proof is lit up in the brief.</p></div>`;
        dom.panel.querySelector('.q-how').hidden = true;
        dom.panel.querySelector('.q-actions').innerHTML = `<button class="btn btn-main btn-big" data-act="on">Play on ${ICON.play}</button>`;
        dom.panel.scrollTop = 0;
        const onClick = (e) => {
          if (!e.target.closest('[data-act="on"]')) return;
          dom.panel.removeEventListener('click', onClick);
          sfx('tap');
          widget.destroy();
          closeThink();
          resolve(won ? 'won' : 'lost');
        };
        dom.panel.addEventListener('click', onClick);
      };
      const onLock = (e) => {
        const b = e.target.closest('[data-act="lock"]');
        if (!b || b.disabled || current.settled) return;
        tries++;
        if (widget.check().ok) {
          dom.panel.removeEventListener('click', onLock);
          return finish(true);
        }
        if (tries === 1) {
          sfx('almost');
          widget.afterMiss();
          b.disabled = true;
          // the hint: light up the paragraph, but leave the wrong tap marked
          const blocks = [...new Set(proofIds(q).map((id) => id.split('.')[0]))];
          blocks.forEach((bl) => dom.text.querySelector(`.b[data-b="${bl}"]`).classList.add('is-hint'));
          bringIntoView(dom.text.querySelector(`.b[data-b="${blocks[0]}"]`));
          slot().innerHTML = feedback('retry', '<p class="fb-why">That sentence does not prove it. Riley has marked the part of the brief to look in. One more try.</p>');
          return;
        }
        dom.panel.removeEventListener('click', onLock);
        finish(false);
      };
      dom.panel.addEventListener('click', onLock);
    });
  }

  // ---- sheets: halftime and the pause menu

  function sheet(html) {
    return new Promise((resolve) => {
      dom.sheet.innerHTML = `<div class="sheet-card">${html}</div>`;
      dom.sheet.hidden = false;
      const onClick = (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        dom.sheet.removeEventListener('click', onClick);
        dom.sheet.hidden = true;
        sfx('tap');
        resolve(b.dataset.act);
      };
      dom.sheet.addEventListener('click', onClick);
    });
  }
  async function halftime() {
    phase = 'half';
    session.half = { gf: session.gf, ga: session.ga };
    sfx('halftime');
    say('The referee blows for halftime.');
    const slips = session.moments.filter((x) => x.outcome !== 'first');
    const skill = slips.length ? skillById(slips[0].skill) : null;
    const talk = skill
      ? `<p class="talk-skill">${esc(skill.attr)} · ${esc(skill.name)}</p><p>${esc(skill.tips[slips.length > 1 ? 1 : 0])}</p>`
      : '<p>Three out of three. You are reading this game perfectly. Keep finding the line in the brief before you answer.</p>';
    await sheet(`<p class="eyebrow">Halftime</p>
      <div class="sheet-score">${crest({ ...home, id: 'me' }, 44)}<b>${session.gf} – ${session.ga}</b>${crest(away, 44)}</div>
      <div class="talk"><div class="talk-who">${ICON.whistle}<span>Riley, your assistant</span></div>${talk}</div>
      <div class="sheet-row"><button class="btn btn-main btn-big" data-act="go">Second half ${ICON.play}</button></div>`);
    phase = 'watch';
  }
  let pausing = false;
  async function pause() {
    if (pausing || phase === 'half' || phase === 'full' || !dom.sheet.hidden) return;
    pausing = true;
    pitch.setSpeed(0);
    const act = await sheet(`<p class="eyebrow">Paused</p><h2>${esc(home.name)} ${session.gf} – ${session.ga} ${esc(away.name)}</h2>
      <div class="sheet-col"><button class="btn btn-main" data-act="go">${ICON.play} Keep playing</button><button class="btn btn-ghost" data-act="quit">${ICON.home} Leave the match</button></div>
      <p class="sheet-note">If you leave, this match will not count. You can play it again from the start.</p>`);
    pausing = false;
    pitch.setSpeed(speedNow());
    if (act === 'quit') {
      destroy();
      cfg.onQuit();
    }
  }
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="pause"]')) pause();
  });
  // a tap on the field hurries the action along
  dom.canvas.addEventListener('pointerdown', () => {
    if (phase === 'watch' && !pausing) pitch.setSpeed(Math.max(speedNow(), 3.5));
  });
  const onHide = () => {
    keepTime();
    if (document.hidden) stopSpeaking();
  };
  document.addEventListener('visibilitychange', onHide);

  // ---- the match itself

  async function moment(i) {
    const m = session.plan[i];
    const q = text.questions[i];
    const scene = sceneById(m.scene);
    const d = pitch.director(m.kind === 'attack' ? 0 : 1, m.flip);
    pitch.setSpeed(speedNow());
    await pitch.cut(() => {
      dom.clock.textContent = m.minute + '′';
      say('');
    });
    await scene.setup(d);
    if (!alive) return;
    call(m.kind === 'attack' ? 'Chance!' : 'Danger!', m.kind === 'attack' ? 'is-chance' : 'is-danger', 1300);
    sfx(m.kind === 'attack' ? 'cheer' : 'ooh');
    await pitch.wait(1.0);
    if (!alive) return;
    const outcome = await ask(i, scene.about(d));
    if (!alive) return;
    const result = resultFor(m.kind, outcome);
    pitch.setSpeed(speedNow());
    const scorer = await scene.finish(d, result);
    if (!alive) return;
    const done = { skill: q.skill, kind: m.kind, outcome, review: null };
    const ours = m.kind === 'attack';
    const credit = (p) => {
      if (!p) return '';
      if (ours && !(bench && p.role === bench.out)) session.scorers.push(ROLES.indexOf(p.role)); // a stand-in's goal is not credited to the player he replaced
      return d.name(p);
    };
    if (result === 'goal') {
      if (ours) {
        session.gf++;
        session.events.push({ min: m.minute, us: true, who: credit(scorer) });
        call('Goal!', 'is-goal', 2400);
        sfx('goal');
        d.celebrate(scorer, true);
      } else {
        session.ga++;
        session.events.push({ min: m.minute, us: false, who: d.name(scorer) });
        call(`Goal · ${away.short}`, 'is-against', 2200);
        sfx('groan');
        d.celebrate(scorer, false);
      }
    } else if (result === 'near') {
      call(ours ? 'So close!' : 'Saved!', ours ? 'is-near' : 'is-ok');
      sfx(ours ? 'ooh' : 'cheer');
    } else {
      call(ours ? 'Chance gone' : 'Defended!', ours ? 'is-flat' : 'is-ok');
      sfx(ours ? 'groan' : 'cheer');
    }
    drawScore();
    await pitch.wait(result === 'goal' ? 2.6 : 1.7);
    if (!alive) return;

    // a video review, when one is left and there is something to prove
    const wants = session.reviews > 0 && canReview(q) && ((ours && outcome === 'second') || (!ours && outcome === 'missed'));
    if (wants) {
      session.reviews--;
      drawScore();
      call('Video review', 'is-var', 2000);
      sfx('var');
      say(ours ? 'Hold on. Did that cross the line before the keeper got to it? The referee is going to the screen.' : 'Hold on. The referee is going to the screen. Was there an offside in the build-up?');
      await pitch.wait(1.9);
      if (!alive) return;
      done.review = await review(i);
      if (!alive) return;
      if (done.review === 'won') {
        if (ours) {
          session.gf++;
          session.events.push({ min: m.minute, us: true, who: credit(d.shooter), review: true });
          call('Goal given!', 'is-goal', 2400);
          sfx('goal');
          d.celebrate(d.shooter, true);
          say('It crossed the line! The goal is given.');
        } else {
          session.ga--;
          const at = session.events.map((e) => e.us === false && e.min === m.minute).lastIndexOf(true);
          if (at >= 0) session.events.splice(at, 1);
          call('No goal!', 'is-ok', 2200);
          sfx('cheer');
          say('Offside! The goal is ruled out.');
        }
      } else {
        call(ours ? 'No goal' : 'Goal stands', 'is-flat', 1800);
        sfx('groan');
        say(ours ? 'The referee says no. It stays out.' : 'The referee has looked, and the goal stands.');
      }
      drawScore();
      await pitch.wait(done.review === 'won' && ours ? 2.4 : 1.6);
      if (!alive) return;
    }
    session.moments[i] = done;
    session.at = i + 1;
    keepTime();
    saveSession(session);
  }

  async function run() {
    drawScore();
    if (session.at === 0) {
      say(text.cup ? `The final. ${home.name} against ${away.name}.` : text.away ? `Away at ${away.name}. We are about to get going.` : `${home.name} against ${away.name}. We are about to get going.`);
      if (bench && bench.say) {
        await pitch.wait(2.2);
        if (!alive) return;
        say(bench.say);
        await pitch.wait(2.6);
        if (!alive) return;
      }
      await kickoff(pitch.director(0, false));
    } else {
      say('Back to the action.');
      dom.clock.textContent = session.plan[session.at - 1].minute + '′';
    }
    for (let i = session.at; i < session.plan.length && alive; i++) {
      if (i === 3 && !session.half) await halftime();
      if (!alive) return;
      await moment(i);
    }
    if (!alive) return;
    phase = 'full';
    dom.clock.textContent = '90′';
    sfx('fulltime');
    call('Full time', 'is-flat', 2200);
    say(`Full time. ${home.name} ${session.gf}, ${away.name} ${session.ga}.`);
    await pitch.wait(2.3);
    if (!alive) return;
    let pens = null;
    if (text.cup && session.gf === session.ga && cfg.penalties) {
      call('Penalties!', 'is-var', 2000);
      say('It is tied, and a final needs a winner. It goes to penalties.');
      await pitch.wait(1.8);
      if (!alive) return;
      pens = await cfg.penalties(root, { home, away });
      if (!alive) return;
    }
    keepTime();
    const result = { gf: session.gf, ga: session.ga, pens, half: session.half, moments: session.moments, scorers: session.scorers, misses: session.misses, events: session.events, words: session.rematch ? 0 : wordCount(text.text), secs: Math.round(session.secs) };
    destroy();
    cfg.onDone(result);
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    window.clearInterval(timer);
    window.clearTimeout(callTimer);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onHide);
    unwire();
    if (current && current.widget) current.widget.destroy();
    pitch.destroy();
    setCrowd(0);
    root.remove();
  }

  run();

  return {
    destroy,
    pause,
    // For the automated play-throughs.
    debug: {
      setSpeed(n) {
        cfg.speed = n;
        pitch.setSpeed(n);
      },
      look: () => ({
        phase,
        at: session.at,
        score: [session.gf, session.ga],
        reviews: session.reviews,
        plan: session.plan.map((m) => `${m.kind[0]}:${m.scene}`),
        moments: session.moments.map((m) => `${m.outcome}${m.review ? '/' + m.review : ''}`),
        question: current && !dom.think.hidden ? { type: current.q.type, settled: current.settled, review: !!current.review, ready: current.widget.ready(), solution: current.widget.solution() } : null,
        sheet: !dom.sheet.hidden,
        pitch: pitch.debug.state(),
      }),
    },
  };
}
