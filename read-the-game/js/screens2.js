// More screens: the club (kit, stadium, squad), the manager's profile, the
// penalty shootout, and the page for grown-ups.

import { el, esc, ICON, crest, jersey, toast, ask, many, inkOn, pick } from './ui.js';
import { DIVISIONS, CLUB_COLORS, PATTERNS, CRESTS, STADIUMS, POSITION_NAMES } from './content/clubs.js';
import { TEXTS } from './content/index.js';
import { skillById } from './content/skills.js';
import { BADGES } from './content/badges.js';
import { runShootout } from './shootout.js';
import { sfx, refreshCrowd, stopSpeaking } from './audio.js';
import { screen, myClub } from './screens.js';
import {
  S, save, resetAll, divisionNow, attributes, overall, levelOf, setKit, buyLook, stadiumCost, upgradeStadium, renamePlayer, setCaptain, topScorers,
  shootoutItems, recordWord, finishShootout, shootoutBonusLeft, bankWords, dueWords, wordsLearned, dayNumber, dayOf, exportCode, importCode, shortName, TEXT_SIZES,
} from './store.js';

// A dialog with one line to type in. Resolves with the text, or null.
function askText(host, { title, value = '', max = 14 }) {
  return new Promise((resolve) => {
    const box = el(`<div class="modal" role="dialog" aria-modal="true"><div class="modal-card">
      <h2>${esc(title)}</h2>
      <input class="field" maxlength="${max}" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(value)}">
      <div class="modal-row"><button class="btn btn-ghost" data-act="no">Cancel</button><button class="btn btn-main" data-act="yes">Save</button></div>
    </div></div>`);
    const field = box.querySelector('input');
    const done = (ok) => {
      box.remove();
      resolve(ok ? field.value : null);
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b) done(b.dataset.act === 'yes');
    });
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') done(true);
    });
    host.appendChild(box);
    field.focus();
    field.select();
  });
}

// A small picture of the home ground at a given level, seen from above.
function groundPicture(level, club) {
  const stand = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#2a3140"/>${Array.from({ length: Math.floor((w * h) / 46) }, (_, i) => {
    const cx = x + 4 + ((i * 37) % Math.max(1, w - 8));
    const cy = y + 4 + ((i * 53) % Math.max(1, h - 8));
    return `<circle cx="${cx}" cy="${cy}" r="1.700" fill="${[club.c1, club.c2, '#d9dee7', '#8d99ae'][i % 4]}" opacity=".85"/>`;
  }).join('')}`;
  const d = [0, 12, 14, 16, 22][level];
  return `<svg class="ground" viewBox="0 0 320 210" role="img" aria-label="${esc(STADIUMS[level].name)}">
    <rect width="320" height="210" rx="14" fill="${level >= 3 ? '#161b26' : '#1d3a26'}"/>
    ${level >= 1 ? stand(60, 38 - d, 200, d) : ''}${level >= 2 ? stand(60, 172, 200, d) : ''}${level >= 3 ? stand(54 - d, 38 - d, d, 134 + 2 * d) + stand(266, 38 - d, d, 134 + 2 * d) : ''}
    <rect x="54" y="38" width="212" height="134" fill="#2c8a3e"/>
    ${[0, 2, 4, 6].map((i) => `<rect x="${60 + i * 25}" y="42" width="25" height="126" fill="#329746"/>`).join('')}
    <g fill="none" stroke="#fff" stroke-width="1.600" opacity=".9"><rect x="60" y="42" width="200" height="126"/><path d="M160 42v126"/><circle cx="160" cy="105" r="17"/><rect x="60" y="67" width="31" height="76"/><rect x="229" y="67" width="31" height="76"/></g>
    ${level === 0 ? '<rect x="50" y="34" width="220" height="142" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-dasharray="3 5"/>' : ''}
    ${level >= 4 ? [[46, 12], [274, 12], [46, 198], [274, 198]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="26" fill="#fffbe0" opacity=".18"/><circle cx="${x}" cy="${y}" r="4" fill="#fffbe0"/>`).join('') : ''}
  </svg>`;
}

// ------------------------------------------------------------------- club --

export function club(app, params = {}, go) {
  let tab = params.tab || 'kit';
  const node = screen(app, 'page', `
    <header class="bar"><button class="round" data-act="back" aria-label="Back">${ICON.back}</button><h1>Club</h1><div class="bar-space"></div><span class="funds">${ICON.coin}<span data-funds></span></span></header>
    <div class="page-body scroll"><div class="page-inner">
      <div class="tabs">${[['kit', 'Uniform'], ['stadium', 'Stadium'], ['squad', 'Squad']].map(([id, name]) => `<button class="tab" data-tab="${id}">${name}</button>`).join('')}</div>
      <div class="club-grid"><div class="club-view panel"></div><div class="club-side panel"></div></div>
    </div></div>`);
  const view = node.querySelector('.club-view');
  const side = node.querySelector('.club-side');
  function draw() {
    const st = S();
    const me = myClub();
    node.querySelector('[data-funds]').textContent = st.funds;
    node.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === tab));
    if (tab === 'kit') {
      view.innerHTML = `<div class="preview">${crest(me, 110)}${jersey(me, 150, st.squad[st.captain] ? st.squad[st.captain].num : 10)}</div><h2 class="preview-name">${esc(st.club.name)}</h2><button class="btn btn-ghost btn-small" data-act="rename">${ICON.pen} Rename the club</button>`;
      const swatches = (key) => `<div class="swatches" data-pick="${key}">${CLUB_COLORS.map(([hex, name]) => `<button class="swatch ${st.club[key] === hex ? 'is-on' : ''}" data-v="${hex}" aria-label="${name}" style="background:${hex}"></button>`).join('')}</div>`;
      const opts = (kind, list, owned, picture) =>
        `<div class="opts">${list
          .map((x) => {
            const has = owned.includes(x.id);
            return `<button class="opt ${st.club[kind] === x.id ? 'is-on' : ''} ${has ? '' : 'is-locked'}" data-kind="${kind}" data-v="${x.id}">${picture(x.id)}${x.name}${has ? '' : `<span class="cost">${ICON.coin}${x.cost}</span>`}</button>`;
          })
          .join('')}</div>`;
      side.innerHTML = `<h3>First color</h3>${swatches('c1')}<h3>Second color</h3>${swatches('c2')}
        <h3>Jersey</h3>${opts('pattern', PATTERNS, st.owned.patterns, (id) => jersey({ ...me, pattern: id }, 54))}
        <h3>Crest</h3>${opts('crest', CRESTS, st.owned.crests, (id) => crest({ ...me, crest: id }, 44))}`;
    } else if (tab === 'stadium') {
      const level = st.club.stadium;
      view.innerHTML = `${groundPicture(level, me)}<h2 class="preview-name">${esc(STADIUMS[level].name)}</h2><p style="color:var(--dim)">${esc(STADIUMS[level].about)} Room for ${STADIUMS[level].seats.toLocaleString('en-US')} fans.</p>`;
      side.innerHTML =
        '<h3>Home stadium</h3>' +
        STADIUMS.map((g, i) => {
          const cost = stadiumCost();
          const action = i <= level ? ICON.check : i === level + 1 ? `<button class="btn btn-main btn-small" data-act="build" ${st.funds < cost ? 'disabled' : ''}>${ICON.coin} ${g.cost}</button>` : ICON.lock;
          return `<div class="ground-row ${i === level ? 'is-on' : i === level + 1 ? 'is-next' : ''}"><div><b>${esc(g.name)}</b><span>${esc(g.about)} ${g.seats.toLocaleString('en-US')} fans.</span></div>${action}</div>`;
        }).join('') +
        '<p style="color:var(--dim);font-size:.92rem">A bigger stadium means a bigger crowd, and a louder one, at every home game.</p>';
    } else {
      const scorers = topScorers();
      view.innerHTML = `<div class="preview">${jersey(me, 150, scorers.length ? scorers[0].num : 9)}</div><h2 class="preview-name">${scorers.length ? esc(scorers[0].name) : 'No goals yet'}</h2><p style="color:var(--dim)">${scorers.length ? `Top scorer with ${many(scorers[0].goals, 'goal')}.` : 'Your top scorer will show up here.'}</p>`;
      const ink = inkOn(st.club.c1);
      side.innerHTML =
        '<h3>Tap a name to change it. Tap the star to pick your captain.</h3>' +
        st.squad
          .map((p, i) => `<div class="squad-row"><span class="num" style="background:${st.club.c1};color:${ink}">${p.num}</span><div><b>${esc(p.name)}</b><span>${esc(POSITION_NAMES[p.pos])}</span></div><span class="goals">${st.goals[i] ? many(st.goals[i], 'goal') : ''}</span>
            <button class="round" style="width:40px;height:40px" data-captain="${i}" aria-label="Make ${esc(p.name)} captain" aria-pressed="${st.captain === i}"><span class="${st.captain === i ? 'cap' : ''}" style="${st.captain === i ? '' : 'opacity:.3'}">${ICON.star}</span></button>
            <button class="round" style="width:40px;height:40px" data-rename="${i}" aria-label="Rename ${esc(p.name)}">${ICON.pen}</button></div>`)
          .join('');
    }
  }
  draw();
  node.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const st = S();
    if (b.dataset.act === 'back') {
      sfx('tap');
      return go('hub');
    }
    if (b.dataset.tab) {
      tab = b.dataset.tab;
      sfx('tap');
    } else if (b.dataset.act === 'rename') {
      const name = await askText(app, { title: 'Club name', value: st.club.name, max: 22 });
      const clean = name === null ? '' : name.replace(/[<>&"]/g, '').trim().slice(0, 22);
      if (clean) {
        st.club.name = clean;
        st.club.short = shortName(clean);
        save();
      }
    } else if (b.closest('[data-pick]')) {
      const key = b.closest('[data-pick]').dataset.pick;
      const other = key === 'c1' ? 'c2' : 'c1';
      if (st.club[other] === b.dataset.v) return toast(app, 'The two colors have to be different.');
      setKit({ [key]: b.dataset.v });
      sfx('pick');
    } else if (b.dataset.kind) {
      const kind = b.dataset.kind;
      const owned = kind === 'pattern' ? st.owned.patterns : st.owned.crests;
      if (owned.includes(b.dataset.v)) {
        setKit({ [kind]: b.dataset.v });
        sfx('pick');
      } else if (buyLook(kind, b.dataset.v)) sfx('buy');
      else {
        sfx('no');
        return toast(app, 'Not enough club funds yet. Win matches to earn more.');
      }
    } else if (b.dataset.act === 'build') {
      if (upgradeStadium()) {
        sfx('buy');
        toast(app, `Welcome to ${STADIUMS[S().club.stadium].name}!`);
      } else sfx('no');
    } else if (b.dataset.captain !== undefined) {
      setCaptain(Number(b.dataset.captain));
      sfx('pick');
    } else if (b.dataset.rename !== undefined) {
      const i = Number(b.dataset.rename);
      const name = await askText(app, { title: `Number ${st.squad[i].num}: ${POSITION_NAMES[st.squad[i].pos]}`, value: st.squad[i].name });
      if (name !== null && !renamePlayer(i, name)) toast(app, 'A name needs at least one letter.');
    } else return;
    draw();
  });
  return {};
}

// --------------------------------------------------------------- manager --

function radar(attrs) {
  const cx = 150;
  const cy = 140;
  const R = 96;
  const point = (i, k) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / attrs.length;
    return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k];
  };
  const ring = (k) => attrs.map((_, i) => point(i, k).map((v) => v.toFixed(1)).join(',')).join(' ');
  const shape = attrs.map((a, i) => point(i, Math.max(0.12, (a.rating - 30) / 69)).map((v) => v.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 300 280" role="img" aria-label="Manager attributes">
    ${[0.33, 0.66, 1].map((k) => `<polygon points="${ring(k)}" fill="none" stroke="#2b3b5c" stroke-width="1.500"/>`).join('')}
    ${attrs.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${point(i, 1)[0].toFixed(1)}" y2="${point(i, 1)[1].toFixed(1)}" stroke="#2b3b5c" stroke-width="1.500"/>`).join('')}
    <polygon points="${shape}" fill="rgba(215,255,62,.28)" stroke="#d7ff3e" stroke-width="3" stroke-linejoin="round"/>
    ${attrs
      .map((a, i) => {
        const [x, y] = point(i, 1.2);
        return `<text x="${x.toFixed(1)}" y="${(y + 2).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="15" fill="#9fb0cc" letter-spacing="1">${esc(a.attr.toUpperCase())}</text><text x="${x.toFixed(1)}" y="${(y + 19).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="18" fill="#eef3fb">${a.rating}</text>`;
      })
      .join('')}
  </svg>`;
}

export function profile(app, params, go) {
  const st = S();
  const attrs = attributes();
  const level = levelOf();
  const span = level.next ? (st.xp - level.from) / (level.next - level.from) : 1;
  const trophies = DIVISIONS.flatMap((d) => [
    { name: d.name, what: 'League title', won: !!st.titles[d.id] },
    { name: d.cup.name, what: 'Cup', won: !!st.cups[d.cup.id] },
  ]);
  const node = screen(app, 'page', `
    <header class="bar"><button class="round" data-act="back" aria-label="Back">${ICON.back}</button><h1>Manager</h1></header>
    <div class="page-body scroll"><div class="page-inner">
      <div class="profile-grid">
        <div class="ovr-card panel">
          <p class="eyebrow">${esc(level.name)}</p>
          <div class="ovr">${overall()}<small>OVERALL</small></div>
          <div class="xp" aria-label="Progress to the next level"><i style="width:${Math.round(span * 100)}%"></i></div>
          <p style="color:var(--dim);font-size:.92rem">${level.next ? `${level.next - st.xp} more experience for the next level` : 'The top level'}</p>
          ${radar(attrs)}
        </div>
        <div class="attrs panel">
          <p style="color:var(--dim)">Your ratings are your reading. Each one rises when you get key moments right the first time.</p>
          ${attrs.map((a) => `<div class="attr"><div class="attr-n">${a.rating}</div><div><b>${esc(a.attr)}</b><span>${esc(skillById(a.id).kid)}${a.n ? ` · ${a.first} of ${a.n} right first time` : ''}</span></div></div>`).join('')}
        </div>
      </div>
      <div class="cabinet panel"><h3>Trophy cabinet</h3><div class="trophies">${trophies.map((t) => `<div class="trophy ${t.won ? 'is-won' : ''}">${ICON.trophy}<b>${esc(t.name)}</b>${esc(t.what)}</div>`).join('')}</div></div>
      <div class="cabinet panel"><h3>Badges</h3><div class="trophies">${BADGES.map((b) => `<div class="trophy ${st.badges[b.id] ? 'is-won' : ''}">${ICON.star}<b>${esc(b.name)}</b>${esc(b.how)}</div>`).join('')}</div></div>
    </div></div>`);
  node.querySelector('[data-act="back"]').addEventListener('click', () => {
    sfx('tap');
    go('hub');
  });
  return {};
}

// --------------------------------------------------------------- shootout --

export function shootout(app, params, go) {
  const st = S();
  const bank = bankWords().length;
  const due = dueWords().length;
  const d = divisionNow();
  const rival = pick(d.clubs);
  const node = screen(app, 'page', `
    <header class="bar"><button class="round" data-act="back" aria-label="Back">${ICON.back}</button><h1>Penalty shootout</h1><div class="bar-space"></div><span class="funds">${ICON.coin}<span>${st.funds}</span></span></header>
    <div class="page-body scroll"><div class="page-inner">
      <section class="next panel">
        <p class="eyebrow">Word bank practice</p>
        <div class="versus">${crest(myClub(), 62)}<b>vs</b>${crest(rival, 62)}<div><h2>${esc(rival.name)}</h2><p>Five kicks each. Every kick of yours is a word from your word bank.</p></div></div>
        <p class="next-read">${ICON.book}<span><b>${many(bank, 'word')}</b> in the bank · <b>${due}</b> ready to practice · <b>${wordsLearned()}</b> learned</span></p>
        <p class="next-read">${ICON.coin}<span>${shootoutBonusLeft() ? 'Win today for a bonus of 60 for the club.' : 'You have already won today’s bonus. Practice still earns a little.'}</span></p>
        <button class="btn btn-main btn-big" data-act="start">Take the first kick ${ICON.play}</button>
      </section>
    </div></div>`);
  node.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    sfx('tap');
    if (b.dataset.act === 'back') return go('hub');
    if (b.dataset.act !== 'start') return;
    const result = await runShootout(app, {
      title: 'Penalty shootout',
      home: myClub(),
      away: rival,
      items: shootoutItems(5),
      more: () => shootoutItems(1)[0],
      speed: window.__rtg && window.__rtg.fast ? window.__rtg.fast : 1,
      onAnswer: recordWord,
      debug: (d2) => window.__rtg && (window.__rtg.shoot = d2),
    });
    if (window.__rtg) window.__rtg.shoot = null;
    const summary = finishShootout(result);
    const lines = [`${ICON.coin}<span><b>+${summary.funds}</b> for the club${summary.bonus ? ' (with today’s bonus)' : ''}</span>`];
    if (summary.levelUp) lines.push(`${ICON.star}<span>New manager level: <b>${esc(summary.levelUp)}</b></span>`);
    for (const badge of summary.badges) lines.push(`${ICON.star}<span>Badge: <b>${esc(badge.name)}</b></span>`);
    const done = screen(app, 'result', `
      <div class="result-body scroll"><div class="result-inner">
        <p class="eyebrow">Penalty shootout</p>
        <div class="final">${crest(myClub(), 70)}<div><b>${result.us} – ${result.them}</b></div>${crest(rival, 70)}</div>
        <h1 class="${result.won ? 'is-win' : 'is-loss'}">${result.won ? 'You win!' : 'Beaten this time'}</h1>
        <div class="news">${lines.map((n) => `<div class="news-item is-plain">${n}</div>`).join('')}</div>
        <p style="color:var(--dim)">${many(dueWords().length, 'word')} still ready to practice. Words you get right come back after a day, then three, then a week.</p>
      </div></div>
      <div class="result-foot"><button class="btn btn-ghost" data-act="again">${ICON.redo} Another shootout</button><button class="btn btn-main" data-act="hub">Continue ${ICON.next}</button></div>`);
    done.addEventListener('click', (ev) => {
      const x = ev.target.closest('[data-act]');
      if (!x) return;
      sfx('tap');
      go(x.dataset.act === 'again' ? 'shootout' : 'hub');
    });
  });
  return {};
}

// -------------------------------------------------------------- grown-ups --

export function grown(app, params = {}, go) {
  const st = S();
  const attrs = attributes();
  const today = dayNumber();
  const days = Array.from({ length: 14 }, (_, i) => today - 13 + i);
  const mins = days.map((d) => (st.days[d] ? Math.round(st.days[d].secs / 60) : 0));
  const top = Math.max(10, ...mins);
  const week = days.slice(7).reduce((n, d) => n + (st.days[d] ? st.days[d].secs : 0), 0);
  const read = TEXTS.filter((t) => st.results[t.id]).length;
  const tried = attrs.filter((a) => a.n >= 4);
  const weak = tried.slice().sort((a, b) => a.first / a.n - b.first / b.n).slice(0, 2).filter((a) => a.first / a.n < 0.75);
  const toggles = [
    ['voice', 'Read-aloud voice', 'A Listen button on each brief reads it aloud and lights up each sentence. It is a recording, so it works when the iPad is on silent.'],
    ['sfx', 'Sound effects', 'Whistles, kicks, and the crowd.'],
    ['crowd', 'Crowd noise', 'The background murmur during a match.'],
    ['calm', 'Calm screen', 'No confetti, and no sliding when the brief scrolls.'],
    ['unlockAll', 'Open every match', 'For looking around. Results still have to be earned.'],
  ];
  const node = screen(app, 'page grown', `
    <header class="bar"><button class="round" data-act="back" aria-label="Back">${ICON.back}</button><h1>For grown-ups</h1></header>
    <div class="page-body scroll"><div class="page-inner">
      <section class="panel"><h2>At a glance</h2>
        <p><b>${esc(st.club.name || 'No club yet')}</b> · ${esc(divisionNow().name)} · ${read} of ${TEXTS.length} briefs read · ${st.counters.wordsRead.toLocaleString('en-US')} words read · ${many(Math.round(week / 60), 'minute')} in the last 7 days · ${many(st.streak.count > 0 && st.streak.day >= today - 1 ? st.streak.count : 0, 'day')} in a row · ${many(Object.keys(st.words).length, 'word')} in the word bank, ${wordsLearned()} learned.</p>
        <div class="chart" aria-label="Minutes played on each of the last 14 days">${days.map((d, i) => `<div><span>${mins[i] || ''}</span><i style="height:${(mins[i] / top) * 78}%"></i><span>${dayOf(d).slice(8)}</span></div>`).join('')}</div>
      </section>
      <section class="panel"><h2>What to work on</h2>
        ${weak.length ? `<p>These are going least well right now.</p><ul class="missed">${weak.map((a) => `<li><b>${esc(a.name)}</b>: ${Math.round((a.first / a.n) * 100)}% right the first time. ${esc(skillById(a.id).parent)}</li>`).join('')}</ul>` : `<p>${tried.length ? 'Nothing is going badly. Every skill tried so far is at 75% or better on the first try.' : 'Not enough matches yet to tell. Check back after two or three.'}</p>`}
      </section>
      <section class="panel"><h2>Every skill</h2>
        <div class="table-wrap"><table><thead><tr><th>Skill</th><th>Right first time</th><th class="num">Second try</th><th class="num">Questions</th><th class="num">In the game</th></tr></thead><tbody>
        ${attrs
          .map((a) => {
            const share = a.n ? a.first / a.n : 0;
            return `<tr><td>${esc(a.name)}</td><td>${a.n ? `<span class="meter ${share < 0.5 ? 'is-low' : share < 0.75 ? 'is-mid' : ''}"><i style="width:${Math.round(share * 100)}%"></i></span>${Math.round(share * 100)}%` : '<span style="color:var(--dim)">not yet</span>'}</td><td class="num">${a.n ? a.second : ''}</td><td class="num">${a.n}</td><td class="num">${esc(a.attr)} ${a.rating}</td></tr>`;
          })
          .join('')}
        </tbody></table></div>
        <p style="margin-top:8px">These numbers count each brief the first time it is played. Matches that are played again count as practice. “In the game” is the rating the player sees for that skill.</p>
      </section>
      <section class="panel"><h2>Latest misses</h2>
        ${st.log.length ? `<ul class="missed">${st.log.slice(0, 15).map((m) => `<li>${esc(m.q)}<br><b style="color:var(--green)">${esc(m.right)}</b>${m.picked ? ` <span style="color:var(--dim)">answered: ${esc(m.picked)}</span>` : ''}</li>`).join('')}</ul>` : '<p>None yet.</p>'}
      </section>
      <section class="panel"><h2>Settings</h2>
        ${toggles.map(([id, name, what]) => `<button class="toggle" data-set="${id}" aria-pressed="${st.settings[id] ? 'true' : 'false'}"><span><b>${name}</b><span>${what}</span></span><i class="switch"></i></button>`).join('')}
        <div class="toggle"><span><b>Text size</b><span>The size of the briefs. It can also be changed while reading.</span></span><div class="sizes"><button data-act="smaller" aria-label="Smaller text">A−</button><button data-act="bigger" aria-label="Bigger text">A+</button></div></div>
      </section>
      <section class="panel"><h2>Backup</h2>
        <p>Progress is kept only on this device. This code holds all of it. Keep a copy somewhere safe, or paste a code here to bring progress back.</p>
        <textarea class="code" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
        <div class="row"><button class="btn btn-ghost btn-small" data-act="export">Show my code</button><button class="btn btn-ghost btn-small" data-act="import">Load this code</button><button class="btn btn-ghost btn-small" data-act="reset">Erase everything</button></div>
      </section>
      <section class="panel"><h2>How it works</h2>
        <p>Before each match there is a brief to read: a scouting report, a news story, an interview, a rule, a short story. There are ${TEXTS.length} of them, and they get longer and harder with each division. The match is then decided at six key moments. Each one is a question about the brief, tagged with one of six reading skills, and the brief stays open the whole time. Looking back at the text is encouraged.</p>
        <p style="margin-top:8px">A right answer on the first try scores a goal or stops one. After a miss, the part of the brief to reread is marked and there is a second try. Every question ends with an explanation and the proof lit up in the text. Twice a match a “video review” asks for the sentence that proves an answer. Three words from each brief go into a word bank, which is practiced in penalty shootouts on a schedule: after one day, then three, seven, fourteen, and thirty.</p>
        <p style="margin-top:8px">Nothing is sent anywhere, and there are no ads or purchases. Club funds are earned only by playing.</p>
      </section>
    </div></div>`);
  const code = node.querySelector('.code');
  const sizes = () => {
    node.querySelector('[data-act="smaller"]').disabled = st.settings.size <= 0;
    node.querySelector('[data-act="bigger"]').disabled = st.settings.size >= TEXT_SIZES.length - 1;
  };
  sizes();
  node.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'back') return go(params.from === 'hub' ? 'hub' : 'title');
    if (b.dataset.set) {
      const id = b.dataset.set;
      st.settings[id] = !st.settings[id];
      b.setAttribute('aria-pressed', st.settings[id] ? 'true' : 'false');
      save();
      refreshCrowd();
      if (id === 'voice' && !st.settings.voice) stopSpeaking();
      sfx('tap');
    } else if (act === 'smaller' || act === 'bigger') {
      st.settings.size = Math.max(0, Math.min(TEXT_SIZES.length - 1, st.settings.size + (act === 'bigger' ? 1 : -1)));
      save();
      sizes();
      toast(app, `Text size ${st.settings.size + 1} of ${TEXT_SIZES.length}`, 1200);
    } else if (act === 'export') {
      code.value = exportCode();
      code.focus();
      code.select();
    } else if (act === 'import') {
      if (!code.value.trim()) return toast(app, 'Paste a code into the box first.');
      if (await ask(app, { title: 'Load this code?', body: 'It replaces the progress on this device.', yes: 'Load it', no: 'Cancel' })) {
        if (importCode(code.value)) {
          toast(app, 'Progress loaded.');
          go('grown', params);
        } else toast(app, 'That code could not be read.');
      }
    } else if (act === 'reset') {
      if (await ask(app, { title: 'Erase everything?', body: 'The club, its results, and the word bank on this device will be gone for good.', yes: 'Erase', no: 'Keep it' })) {
        resetAll();
        go('title');
      }
    }
  });
  return {};
}

