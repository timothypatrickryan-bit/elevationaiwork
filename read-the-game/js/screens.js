// The screens around a match: title, starting a club, the hub, reading the
// brief, the match itself, full time, and the league table. Each one is a
// function that fills the app and returns an object with an optional leave().

import { el, esc, rich, ICON, crest, jersey, toast, ask, holdButton, many, hash } from './ui.js';
import { DIVISIONS, divisionById, clubById, gamesOn, CLUB_COLORS, PATTERNS, CRESTS, CLUB_NAME_IDEAS } from './content/clubs.js';
import { textById, leagueTexts, cupText } from './content/index.js';
import { skillById } from './content/skills.js';
import { briefHtml, wireWords, wireListen } from './brief.js';
import { wordCount } from './text.js';
import { createMatch } from './match.js';
import { runShootout } from './shootout.js';
import { sfx, stopSpeaking } from './audio.js';
import {
  S, save, saveSession, divisionNow, reached, fixtureOpen, nextFixture, resultOf, leaguePlayed, table, finishMatch, pointsFor, overall, levelOf,
  shortName, shootoutOpen, dueWords, bankWords, shootoutItems, recordWord, TEXT_SIZES,
} from './store.js';

export function screen(app, cls, html) {
  app.innerHTML = '';
  const node = el(`<div class="screen ${cls}">${html}</div>`);
  app.appendChild(node);
  return node;
}
export const myClub = () => ({ id: 'me', ...S().club });
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const fixtureLabel = (text) => {
  const d = divisionById(text.division);
  return text.cup ? `${d.cup.name} final` : `Matchday ${leagueTexts(text.division).indexOf(text) + 1}${text.away ? ' · away' : ''}`;
};
// The other three games of a matchday, as "Mill Creek Rovers 2–0 Fox Hollow FC".
const otherGames = (d, day) => gamesOn(d, day).map((g) => `${esc(clubById(g.home).name)} <b>${g.hg}–${g.ag}</b> ${esc(clubById(g.away).name)}`);
const resultTag = (r, cup) => {
  if (!r) return '';
  const won = r.gf > r.ga || r.pens;
  const cls = won ? 'w' : r.gf === r.ga && !cup ? 'd' : 'l';
  return `<span class="res is-${cls}">${r.gf}–${r.ga}${r.pens ? ' p' : ''}</span>`;
};

// ------------------------------------------------------------------ title --

export function title(app, params, go) {
  const st = S();
  const node = screen(app, 'title', `
    <p class="tagline">See what others miss</p>
    <h1 class="logo">Read<br>the <span>Game</span></h1>
    <p class="title-sub">Take a club from the bottom division to the top. Every match is won by the manager who reads it best.</p>
    <button class="btn btn-main btn-big" data-act="play">${ICON.play} ${st.club.name ? 'Continue' : 'Start a club'}</button>
    <div class="title-foot"><button class="link hold" data-act="grown">For grown-ups (press and hold)<i></i></button></div>`);
  holdButton(node.querySelector('[data-act="grown"]'), () => go('grown', { from: 'title' }));
  node.querySelector('[data-act="play"]').addEventListener('click', () => {
    sfx('tap');
    go(st.club.name ? 'hub' : 'setup');
  });
  return {};
}

// ---------------------------------------------------------- start a club --

export function setup(app, params, go) {
  const st = S();
  const draft = { name: st.club.name, c1: st.club.c1, c2: st.club.c2, pattern: st.club.pattern, crest: st.club.crest };
  const node = screen(app, 'setup', `
    <div class="setup-main panel scroll">
      <h1>Start your club</h1>
      <input class="field" id="club" maxlength="22" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Club name" value="${esc(draft.name)}">
      <div class="chips">${CLUB_NAME_IDEAS.map((n) => `<button class="chip-btn" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <h3>First color</h3>
      <div class="swatches" data-pick="c1">${CLUB_COLORS.map(([hex, name]) => `<button class="swatch" data-v="${hex}" aria-label="${name}" style="background:${hex}"></button>`).join('')}</div>
      <h3>Second color</h3>
      <div class="swatches" data-pick="c2">${CLUB_COLORS.map(([hex, name]) => `<button class="swatch" data-v="${hex}" aria-label="${name}" style="background:${hex}"></button>`).join('')}</div>
      <h3>Jersey</h3>
      <div class="opts" data-pick="pattern">${PATTERNS.filter((p) => !p.cost).map((p) => `<button class="opt" data-v="${p.id}"><span data-shirt="${p.id}"></span>${p.name}</button>`).join('')}</div>
      <h3>Crest</h3>
      <div class="opts" data-pick="crest">${CRESTS.filter((c) => !c.cost).map((c) => `<button class="opt" data-v="${c.id}"><span data-crest="${c.id}"></span>${c.name}</button>`).join('')}</div>
    </div>
    <div class="setup-side panel">
      <div class="preview"></div>
      <h2 class="preview-name"></h2>
      <button class="btn btn-main btn-big" data-act="go">Take charge ${ICON.next}</button>
    </div>`);
  const field = node.querySelector('#club');
  const draw = () => {
    const name = field.value.trim() || 'Your club';
    const club = { id: 'me', name, short: shortName(name), ...draft };
    node.querySelector('.preview').innerHTML = crest(club, 96) + jersey(club, 130, 9);
    node.querySelector('.preview-name').textContent = name;
    node.querySelectorAll('[data-pick]').forEach((group) => group.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('is-on', b.dataset.v === draft[group.dataset.pick])));
    node.querySelectorAll('[data-shirt]').forEach((s) => (s.innerHTML = jersey({ ...club, pattern: s.dataset.shirt }, 54)));
    node.querySelectorAll('[data-crest]').forEach((s) => (s.innerHTML = crest({ ...club, crest: s.dataset.crest }, 44)));
  };
  draw();
  field.addEventListener('input', draw);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.name) {
      field.value = b.dataset.name;
      sfx('tap');
    } else if (b.dataset.v) {
      const key = b.closest('[data-pick]').dataset.pick;
      draft[key] = b.dataset.v;
      // two colors that are the same would make a blank shirt
      if (draft.c1 === draft.c2) draft[key === 'c1' ? 'c2' : 'c1'] = draft.c1 === '#f8f9fa' ? '#111111' : '#f8f9fa';
      sfx('pick');
    } else if (b.dataset.act === 'go') {
      const name = field.value.replace(/[<>&"]/g, '').trim().slice(0, 22) || 'Harbor City';
      Object.assign(st.club, draft, { name, short: shortName(name) });
      save();
      sfx('right');
      return go('hub', { welcome: true });
    } else return;
    draw();
  });
  return {};
}

// -------------------------------------------------------------------- hub --

export function hub(app, params = {}, go) {
  const st = S();
  const d = divisionNow();
  const standing = table(d.id);
  const next = nextFixture();
  const cup = cupText(d.id);
  const cupDone = cup && !!st.cups[cup.id];
  const cupReady = cup && fixtureOpen(cup.id);
  const due = dueWords().length;
  const session = st.session && textById(st.session.textId) ? st.session : null;

  let card;
  if (session) {
    const text = textById(session.textId);
    const rival = clubById(text.club);
    card = `<p class="eyebrow">Match in progress · ${esc(fixtureLabel(text))}</p>
      <div class="versus">${crest(myClub(), 62)}<b>${session.gf} – ${session.ga}</b>${crest(rival, 62)}<div><h2>${esc(rival.name)}</h2><p>${many(session.plan.length - session.at, 'key moment')} to go</p></div></div>
      <div class="chips"><button class="btn btn-main btn-big" data-act="resume">${ICON.play} Back to the match</button><button class="btn btn-ghost" data-act="drop">Give it up</button></div>`;
  } else if (next) {
    const rival = clubById(next.club);
    card = `<p class="eyebrow">${esc(fixtureLabel(next))} · ${esc(d.name)}</p>
      <div class="versus">${crest(myClub(), 62)}<b>vs</b>${crest(rival, 62)}<div><h2>${esc(rival.name)}</h2><p>${esc(rival.about)}</p></div></div>
      <p class="next-read">${ICON.book}<span>Your brief: <b>${esc(next.kind)}</b>, ${wordCount(next.text)} words</span></p>
      <button class="btn btn-main btn-big" data-act="play" data-id="${next.id}">Read the brief ${ICON.next}</button>`;
  } else {
    const last = DIVISIONS.indexOf(d) === DIVISIONS.length - 1;
    const line = st.titles[d.id]
      ? last
        ? 'Champions of the First Division. There is nothing left to win, but any match can be played again.'
        : `Champions of the ${d.name}.`
      : standing.rank <= 2 && last
        ? `You finished ${ordinal(standing.rank)}. Only first place wins the title. Play a match again to improve a result.`
        : `You finished ${ordinal(standing.rank)}. ${last ? 'Only first place wins the title.' : 'The top two go up.'} Play a match again to improve a result and climb the standings.`;
    card = `<p class="eyebrow">${esc(d.name)} · season complete</p>
      <div class="versus">${crest(myClub(), 62)}<div><h2>${ordinal(standing.rank)} place</h2><p>${esc(line)}</p></div></div>
      <button class="btn btn-main btn-big" data-go="league">See the schedule ${ICON.next}</button>`;
  }

  const node = screen(app, 'hub', `
    <header class="bar">
      <div class="bar-club">${crest(myClub(), 46)}<div><b>${esc(st.club.name)}</b><span>${esc(d.name)} · ${standing.played ? ordinal(standing.rank) + ' of 8' : 'season starts now'}</span></div></div>
      <div class="bar-space"></div>
      <span class="funds" aria-label="Club funds">${ICON.coin}<span>${st.funds}</span></span>
      <button class="round hold" data-act="grown" aria-label="For grown-ups: press and hold">${ICON.gear}<i></i></button>
    </header>
    <div class="hub-body scroll"><div class="hub-inner">
      <section class="next panel">${card}</section>
      <div class="tiles">
        <button class="tile" data-go="league">${ICON.table}<b>Standings</b><span>${standing.played ? `${ordinal(standing.rank)} · ${many(standing.points, 'point')} from ${many(standing.played, 'game')}` : 'Seven games. Top two go up.'}</span></button>
        <button class="tile ${cupReady && !cupDone ? 'is-hot' : ''} ${cupReady ? '' : 'is-locked'}" data-go="cup">${ICON.trophy}<b>${esc(d.cup.name)}</b><span>${cupDone ? 'Won. It is in your cabinet.' : cupReady ? 'The final is ready to play.' : `Opens after four league games (${leaguePlayed(d.id)} played).`}</span>${cupReady && !cupDone ? '<i class="pill">Final</i>' : ''}</button>
        <button class="tile ${shootoutOpen() && due ? 'is-hot' : ''} ${shootoutOpen() ? '' : 'is-locked'}" data-go="shootout">${ICON.ball}<b>Penalty shootout</b><span>${shootoutOpen() ? (due ? `${many(due, 'word')} ready to practice` : `${many(bankWords().length, 'word')} in your word bank`) : 'Play a match to collect words.'}</span>${shootoutOpen() && due ? `<i class="pill">${due}</i>` : ''}</button>
        <button class="tile" data-go="club">${ICON.shirt}<b>Club</b><span>Uniform, stadium, and squad</span></button>
        <button class="tile" data-go="profile">${ICON.user}<b>Manager</b><span>${esc(levelOf().name)} · rated ${overall()}</span></button>
      </div>
    </div></div>`);
  holdButton(node.querySelector('[data-act="grown"]'), () => go('grown', { from: 'hub' }));
  node.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'play') {
      sfx('tap');
      go('brief', { id: b.dataset.id });
    } else if (b.dataset.act === 'resume') {
      sfx('tap');
      go('match', { id: session.textId, resume: true });
    } else if (b.dataset.act === 'drop') {
      if (await ask(app, { title: 'Give up this match?', body: 'It will not count. You can play it again from the start.', yes: 'Give it up', no: 'Keep it' })) {
        saveSession(null);
        go('hub');
      }
    } else if (b.dataset.go === 'cup') {
      if (!cupReady) return toast(app, `The ${d.cup.name} final opens after four league games.`);
      sfx('tap');
      go('brief', { id: cup.id, rematch: !!resultOf(cup.id) });
    } else if (b.dataset.go === 'shootout') {
      if (!shootoutOpen()) return toast(app, 'Play a match first. Each brief adds three words to your word bank.');
      sfx('tap');
      go('shootout');
    } else if (b.dataset.go) {
      sfx('tap');
      go(b.dataset.go);
    }
  });
  if (params.welcome && !st.told.welcome) {
    st.told.welcome = true;
    save();
    ask(app, {
      title: `Welcome to ${st.club.name}`,
      body: 'Before each match you get a brief: a report, a news story, a letter. Read it well. The match is decided at six key moments, and each one is a question about the brief. Right the first time, and you score or stop a goal.',
      yes: 'Got it',
    });
  }
  return {};
}

// ---------------------------------------------------- reading the brief --

export function brief(app, params, go) {
  const st = S();
  const text = textById(params.id);
  if (!text) return go('hub');
  const rival = clubById(text.club);
  const rematch = !!resultOf(text.id);
  const started = Date.now();
  const node = screen(app, 'reader', `
    <header class="bar">
      <button class="round" data-act="back" aria-label="Back">${ICON.back}</button>
      <div class="bar-club">${crest(rival, 40)}<div><b>${esc(rival.name)}</b><span>${esc(fixtureLabel(text))}${rematch ? ' · rematch' : ''}</span></div></div>
      <div class="bar-space"></div>
      <button class="btn btn-ghost btn-small" data-act="listen" hidden></button>
      <div class="sizes" role="group" aria-label="Text size"><button data-act="smaller" aria-label="Smaller text">A−</button><button data-act="bigger" aria-label="Bigger text">A+</button></div>
    </header>
    <div class="reader-body scroll"><div class="reader-page">
      <div class="purpose">${ICON.eye}<div><b>Before you read</b>${esc(text.purpose)}</div></div>
      <div class="sheetpage">${briefHtml(text)}</div>
      <div class="reader-end">
        <p>Tap a dotted word to see what it means. The brief stays open during the match.</p>
        <button class="btn btn-main btn-big" data-act="kick">Kick off ${ICON.play}</button>
      </div>
    </div></div>`);
  const page = node.querySelector('.reader-body');
  const sheet = node.querySelector('.sheetpage');
  const size = () => {
    sheet.style.setProperty('--read', TEXT_SIZES[st.settings.size] + 'px');
    node.querySelector('[data-act="smaller"]').disabled = st.settings.size <= 0;
    node.querySelector('[data-act="bigger"]').disabled = st.settings.size >= TEXT_SIZES.length - 1;
  };
  size();
  const unwire = wireWords(page, text);
  const listen = wireListen(page, text, node.querySelector('[data-act="listen"]'));
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'back') {
      sfx('tap');
      go('hub');
    } else if (act === 'smaller' || act === 'bigger') {
      st.settings.size = Math.max(0, Math.min(TEXT_SIZES.length - 1, st.settings.size + (act === 'bigger' ? 1 : -1)));
      save();
      sfx('tap');
      size();
    } else if (act === 'kick') {
      sfx('tap');
      go('match', { id: text.id, readSecs: Math.round((Date.now() - started) / 1000) });
    }
  });
  return {
    leave() {
      listen.destroy();
      unwire();
      stopSpeaking();
    },
  };
}

// ------------------------------------------------------------- the match --

export function match(app, params, go) {
  const st = S();
  const text = textById(params.id);
  if (!text) return go('hub');
  app.innerHTML = '';
  const resume = params.resume && st.session && st.session.textId === text.id ? st.session : null;
  const rematch = resume ? resume.rematch : !!resultOf(text.id);
  const game = createMatch(app, {
    text,
    rematch,
    resume,
    seed: params.seed,
    speed: window.__rtg && window.__rtg.fast ? window.__rtg.fast : 1,
    penalties: (host, teams) =>
      runShootout(host, {
        title: 'Penalties',
        home: teams.home,
        away: teams.away,
        items: shootoutItems(5),
        more: () => shootoutItems(1)[0],
        speed: window.__rtg && window.__rtg.fast ? window.__rtg.fast : 1,
        onAnswer: recordWord,
        debug: (d) => window.__rtg && (window.__rtg.shoot = d),
      }),
    onQuit: () => {
      saveSession(null);
      go('hub');
    },
    onDone: (result) => {
      result.secs += params.readSecs || 0;
      const summary = finishMatch(text.id, result);
      go('result', { id: text.id, result, summary });
    },
  });
  if (window.__rtg) window.__rtg.match = game;
  return {
    leave() {
      game.destroy();
      if (window.__rtg) window.__rtg.match = null;
    },
  };
}

// -------------------------------------------------------------- full time --

export function result(app, { id, result: r, summary }, go) {
  const st = S();
  const text = textById(id);
  const rival = clubById(text.club);
  const d = divisionById(text.division);
  const won = summary.won;
  const lost = summary.lost;
  const heading = text.cup ? (won ? `${d.cup.name} winners!` : 'Beaten in the final') : won ? 'Three points!' : lost ? 'Beaten' : 'A point';
  const news = [];
  for (const n of summary.news) {
    if (n.kind === 'promoted') news.push(`${ICON.flag}<span><b>Promoted!</b> Next season you play in the ${esc(n.name)}.</span>`);
    if (n.kind === 'title') news.push(`${ICON.trophy}<span><b>Champions</b> of the ${esc(n.name)}!</span>`);
    if (n.kind === 'cup') news.push(`${ICON.trophy}<span>The <b>${esc(n.name)}</b> is yours.</span>`);
    if (n.kind === 'cupOpen') news.push(`${ICON.trophy}<span>The <b>${esc(n.name)}</b> final is now open.</span>`);
  }
  if (summary.levelUp) news.push(`${ICON.star}<span>New manager level: <b>${esc(summary.levelUp)}</b></span>`);
  for (const b of summary.badges) news.push(`${ICON.star}<span>Badge: <b>${esc(b.name)}</b></span>`);
  if (summary.rematch && !text.cup) news.push(summary.kept ? `${ICON.table}<span>A better result than before. It replaces the old one in the standings.</span>` : `${ICON.table}<span>Your earlier result was at least as good, so that one stays in the standings.</span>`);
  const plain = [];
  if (summary.standing) {
    const now = summary.standing;
    plain.push(`${ICON.table}<span>${esc(d.name)}: <b>${ordinal(now.rank)}</b> with ${many(now.points, 'point')} after ${many(now.played, 'game')}.${now.complete && !st.promoted[d.id] && now.rank > 2 && DIVISIONS.indexOf(d) < DIVISIONS.length - 1 ? ' The top two go up. Play a match again to improve a result.' : ''}</span>`);
  }
  if (!text.cup && !summary.rematch) {
    const others = otherGames(d, leagueTexts(d.id).indexOf(text));
    if (others.length) plain.push(`${ICON.whistle}<span class="others"><i>Elsewhere today</i>${others.map((g) => `<span>${g}</span>`).join('')}</span>`);
  }
  if (summary.newWords.length) plain.push(`${ICON.book}<span>New in your word bank: <b>${summary.newWords.map(esc).join(', ')}</b></span>`);
  const goals = r.events.map((e) => `<li><b>${e.min}′</b> ${esc(e.who || 'Goal')}${e.us ? '' : ` (${esc(rival.short)})`}${e.review ? ' · video review' : ''}</li>`).join('');
  const label = { first: 'First time', second: 'Second look', missed: 'Missed' };
  const node = screen(app, 'result', `
    <div class="result-body scroll"><div class="result-inner">
      <p class="eyebrow">Full time · ${esc(fixtureLabel(text))}${summary.rematch ? ' · rematch' : ''}</p>
      <div class="final">${crest(myClub(), 70)}<div><b>${r.gf} – ${r.ga}</b>${r.pens ? `<small>${r.pens.us} – ${r.pens.them} on penalties</small>` : ''}</div>${crest(rival, 70)}</div>
      <h1 class="${won ? 'is-win' : lost ? 'is-loss' : ''}">${esc(heading)}</h1>
      ${goals ? `<ul class="events">${goals}</ul>` : ''}
      <div class="stat-row">
        <div class="stat"><b>${summary.firstTry}/${r.moments.length}</b><span>Right first time</span></div>
        <div class="stat"><b>${text.cup ? (won ? 'Won' : 'Lost') : '+' + pointsFor(r)}</b><span>${text.cup ? 'Cup final' : 'League points'}</span></div>
        <div class="stat"><b>+${summary.funds}</b><span>Club funds</span></div>
        <div class="stat"><b>+${summary.xp}</b><span>${esc(summary.level.name)}</span></div>
      </div>
      ${news.length ? `<div class="news">${news.map((n) => `<div class="news-item">${n}</div>`).join('')}</div>` : ''}
      <div class="moments">${r.moments.map((m, i) => `<div class="moment is-${m.outcome}">${esc(skillById(m.skill).attr)}<b>${label[m.outcome]}${m.review === 'won' ? ' + review' : ''}</b></div>`).join('')}</div>
      ${plain.length ? `<div class="news">${plain.map((n) => `<div class="news-item is-plain">${n}</div>`).join('')}</div>` : ''}
      ${r.misses.length ? `<div class="look panel"><h3>Worth another look</h3><ul>${r.misses.map((m) => `<li>${esc(m.q)}<br><b>${esc(m.right)}</b>${m.picked ? ` <s>${esc(m.picked)}</s>` : ''}</li>`).join('')}</ul></div>` : ''}
    </div></div>
    <div class="result-foot">
      <button class="btn btn-ghost" data-act="again">${ICON.redo} Play it again</button>
      <button class="btn btn-ghost" data-act="table">${ICON.table} Standings</button>
      <button class="btn btn-main" data-act="hub">Continue ${ICON.next}</button>
    </div>`);
  sfx(summary.news.some((n) => n.kind === 'promoted' || n.kind === 'title' || n.kind === 'cup') ? 'trophy' : summary.levelUp ? 'level' : won ? 'right' : 'tap');
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    sfx('tap');
    if (b.dataset.act === 'again') go('brief', { id });
    else if (b.dataset.act === 'table') go('league', { division: text.division });
    else go('hub');
  });
  return {};
}

// ---------------------------------------------------------- league table --

export function league(app, params = {}, go) {
  const st = S();
  let divisionId = params.division || divisionNow().id;
  const node = screen(app, 'page', `
    <header class="bar"><button class="round" data-act="back" aria-label="Back">${ICON.back}</button><h1>League</h1><div class="bar-space"></div><span class="funds">${ICON.coin}<span>${st.funds}</span></span></header>
    <div class="page-body scroll"><div class="page-inner">
      <div class="tabs">${DIVISIONS.map((d) => `<button class="tab ${reached(d.id) ? '' : 'is-locked'}" data-division="${d.id}">${esc(d.name)}</button>`).join('')}</div>
      <div class="table-card panel"></div>
      <div class="fixtures"></div>
      <div class="results"></div>
    </div></div>`);
  function draw() {
    const d = divisionById(divisionId);
    const t = table(divisionId);
    node.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-on', b.dataset.division === divisionId));
    node.querySelector('.table-card').innerHTML = `<table class="league"><thead><tr><th></th><th>Club</th><th>P</th><th>W</th><th>T</th><th>L</th><th>GD</th><th>Pts</th></tr></thead><tbody>${t.rows
      .map((r) => `<tr class="${r.me ? 'is-me' : ''} ${r.rank <= 2 ? 'is-up' : ''}"><td>${r.rank}</td><td><span>${crest(r.club, 22)}${esc(r.name)}</span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td>${r.pts}</td></tr>`)
      .join('')}</tbody></table>
      <p class="table-note">${DIVISIONS.indexOf(d) < DIVISIONS.length - 1 ? 'The top two are promoted when all seven games have been played.' : 'First place wins the title.'} A match can be played again; your best result is the one that counts.</p>`;
    const texts = leagueTexts(divisionId);
    const next = texts.find((x) => !resultOf(x.id));
    const cup = cupText(divisionId);
    const row = (text, n) => {
      const rival = clubById(text.club);
      const r = resultOf(text.id);
      const open = fixtureOpen(text.id);
      return `<div class="fixture ${next === text && open ? 'is-next' : ''} ${open ? '' : 'is-locked'}">
        <span class="fixture-n">${n}</span>${crest(rival, 34)}
        <div class="fixture-main"><b>${text.away ? 'at ' : ''}${esc(rival.name)}</b><span>${esc(text.kind)} · ${esc(text.title)}</span></div>
        ${resultTag(r, text.cup)}
        ${open ? `<button class="btn ${r ? 'btn-ghost' : 'btn-main'} btn-small" data-play="${text.id}">${r ? 'Again' : 'Play'}</button>` : `<span class="fixture-n">${ICON.lock}</span>`}
      </div>`;
    };
    node.querySelector('.fixtures').innerHTML = texts.map((text, i) => row(text, i + 1)).join('') + (cup ? row(cup, ICON.trophy) : '');
    // every result of the matchdays played so far, the latest first
    const me = esc(st.club.name || 'Your club');
    const played = texts.map((text, i) => ({ text, i, r: resultOf(text.id) })).filter((x) => x.r).reverse();
    node.querySelector('.results').innerHTML = played.length
      ? `<h2>Results</h2>${played.map((x) => `<div class="panel matchday"><h3>Matchday ${x.i + 1}</h3><ul><li class="is-me">${x.text.away ? `${esc(clubById(x.text.club).name)} <b>${x.r.ga}–${x.r.gf}</b> ${me}` : `${me} <b>${x.r.gf}–${x.r.ga}</b> ${esc(clubById(x.text.club).name)}`}</li>${otherGames(d, x.i).map((g) => `<li>${g}</li>`).join('')}</ul></div>`).join('')}`
      : '';
  }
  draw();
  node.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'back') {
      sfx('tap');
      go('hub');
    } else if (b.dataset.division) {
      if (!reached(b.dataset.division)) return toast(app, 'Win promotion to open this division.');
      divisionId = b.dataset.division;
      sfx('tap');
      draw();
    } else if (b.dataset.play) {
      sfx('tap');
      go('brief', { id: b.dataset.play });
    }
  });
  return {};
}
