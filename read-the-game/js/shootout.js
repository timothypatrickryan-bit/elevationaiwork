// The penalty shootout. Each of your kicks is a question about a word from
// the word bank: answer it right and the kick goes in, answer it wrong and the
// keeper saves it. The other side's kicks are decided by chance. Five kicks
// each, then one at a time until somebody is ahead.
//
// It is used to practice vocabulary from the hub, and to settle a tied cup
// final.

import { el, esc, rich, ICON, crest, rng, hash, mix } from './ui.js';
import { sfx } from './audio.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function runShootout(host, cfg) {
  // cfg: { title, home, away, items: [{ word, kind, ask, options: [{ label, ok }], def }], more() -> item, speed, onAnswer(word, ok), theirChance }
  return new Promise((resolve) => {
    const root = el(`<div class="shoot">
      <div class="shoot-top">
        <h2>${esc(cfg.title || 'Penalty shootout')}</h2>
        <div class="marks">
          <div><span>${esc(cfg.home.short || 'YOU')}</span><span data-marks="us"></span><b data-n="us">0</b></div>
          <div><span>${esc(cfg.away.short || 'THEM')}</span><span data-marks="them"></span><b data-n="them">0</b></div>
        </div>
      </div>
      <canvas class="shoot-canvas"></canvas>
      <div class="shoot-q"><div class="shoot-q-inner"></div></div>
    </div>`);
    host.appendChild(root);
    const canvas = root.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const panel = root.querySelector('.shoot-q-inner');
    const speed = () => cfg.speed || 1;
    const chance = rng(hash(cfg.items.map((i) => i.word).join('|') + ':' + Date.now()));
    const theirChance = cfg.theirChance === undefined ? 0.68 : cfg.theirChance;
    const us = [];
    const them = [];
    let alive = true;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let now = 0;
    let last = performance.now();
    const timers = [];
    const wait = (secs) => new Promise((done) => timers.push({ at: now + secs, done }));

    // what is on the grass: one kick at a time
    const scene = { ours: true, ball: { x: 0, y: 0, s: 1, show: true }, fly: null, keeper: { x: 0, lean: 0, dive: null }, kicker: 0, net: 0, label: '' };

    function resize() {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      W = box.width;
      H = box.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    // The goal sits in a picture 100 wide and 60 tall, which is fitted to the canvas.
    const unit = () => Math.min(W / 100, H / 62);
    const gx = (x) => W / 2 + x * unit();
    const gy = (y) => H * 0.5 + (y - 30) * unit();

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const u = unit();
      // the night, the crowd, the grass
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0a1322');
      sky.addColorStop(0.55, '#14233d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      let n = 5;
      const tones = [cfg.home.c1, cfg.home.c2, '#d9dee7', '#8d99ae', '#f1c27d', '#3d4a5c'];
      for (let yy = gy(2); yy < gy(22); yy += u * 2.6) {
        for (let xx = -u; xx < W + u; xx += u * 2.6) {
          n = (n * 1103515245 + 12345) & 0x7fffffff;
          ctx.fillStyle = tones[(n >> 8) % tones.length];
          ctx.globalAlpha = 0.25 + ((n >> 4) % 30) / 100;
          ctx.beginPath();
          ctx.arc(xx + ((n >> 12) % 5), yy + ((n >> 16) % 4), u * 0.85, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      const grassTop = gy(40);
      ctx.fillStyle = '#2c8a3e';
      ctx.fillRect(0, grassTop, W, H - grassTop);
      ctx.fillStyle = '#329746';
      for (let i = -6; i < 7; i += 2) {
        ctx.beginPath();
        ctx.moveTo(gx(i * 9), grassTop);
        ctx.lineTo(gx((i + 1) * 9), grassTop);
        ctx.lineTo(gx((i + 1) * 15), H);
        ctx.lineTo(gx(i * 15), H);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = Math.max(2, u * 0.35);
      ctx.beginPath();
      ctx.moveTo(0, grassTop);
      ctx.lineTo(W, grassTop);
      ctx.stroke();

      // the goal: 44 wide, 20 high, standing on the goal line
      const left = -22;
      const right = 22;
      const top = 20;
      const bulge = scene.net > 0 ? Math.sin(scene.net * 20) * scene.net * 1.4 : 0;
      ctx.strokeStyle = 'rgba(255,255,255,.3)';
      ctx.lineWidth = 1;
      for (let x = left; x <= right; x += 2.75) {
        ctx.beginPath();
        ctx.moveTo(gx(x), gy(top));
        ctx.lineTo(gx(x + bulge * 0.2), gy(40));
        ctx.stroke();
      }
      for (let y = top; y <= 40; y += 2.5) {
        ctx.beginPath();
        ctx.moveTo(gx(left), gy(y));
        ctx.quadraticCurveTo(gx(0), gy(y + bulge), gx(right), gy(y));
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(4, u * 0.9);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(gx(left), gy(40));
      ctx.lineTo(gx(left), gy(top));
      ctx.lineTo(gx(right), gy(top));
      ctx.lineTo(gx(right), gy(40));
      ctx.stroke();

      // the keeper
      const k = scene.keeper;
      const kit = scene.ours ? cfg.away : cfg.home;
      const shirt = scene.ours ? '#ff9f1c' : '#c6f432';
      ctx.save();
      ctx.translate(gx(k.x), gy(40));
      ctx.rotate(k.lean);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 3.2, u * 0.7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#10151f';
      ctx.fillRect(-u * 1.5, -u * 5, u * 1.2, u * 5);
      ctx.fillRect(u * 0.3, -u * 5, u * 1.2, u * 5);
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.moveTo(-u * 2, -u * 4.6);
      ctx.lineTo(-u * 2, -u * 9.4);
      ctx.quadraticCurveTo(0, -u * 10.4, u * 2, -u * 9.4);
      ctx.lineTo(u * 2, -u * 4.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = shirt;
      ctx.lineWidth = u * 1.1;
      ctx.lineCap = 'round';
      const arm = k.dive ? -2.2 : -0.5;
      ctx.beginPath();
      ctx.moveTo(-u * 1.8, -u * 8.8);
      ctx.lineTo(-u * 4.2, -u * 8.8 + arm * u * 1.4);
      ctx.moveTo(u * 1.8, -u * 8.8);
      ctx.lineTo(u * 4.2, -u * 8.8 + arm * u * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * u * 4.4, -u * 8.8 + arm * u * 1.5, u * 0.85, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#e8b98a';
      ctx.beginPath();
      ctx.arc(0, -u * 11.3, u * 1.25, 0, TAU);
      ctx.fill();
      ctx.fillStyle = mix(kit.c1, '#000000', 0.2);
      ctx.fillRect(-u * 2, -u * 5.6, u * 4, u * 1);
      ctx.restore();

      // the penalty spot, and the kicker seen from behind
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.ellipse(gx(0), gy(55), u * 1.3, u * 0.5, 0, 0, TAU);
      ctx.fill();
      const b = scene.ball;
      if (b.show) {
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.beginPath();
        ctx.ellipse(gx(b.x) + u * 0.4, gy(Math.max(b.y, 40.5) + b.s * 1.2), u * 1.5 * b.s, u * 0.5 * b.s, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#10151f';
        ctx.lineWidth = Math.max(1.5, u * 0.3 * b.s);
        ctx.beginPath();
        ctx.arc(gx(b.x), gy(b.y), u * 1.7 * b.s, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#10151f';
        ctx.beginPath();
        ctx.arc(gx(b.x) + Math.cos(now * 9) * u * 0.5 * b.s, gy(b.y) + Math.sin(now * 9) * u * 0.5 * b.s, u * 0.6 * b.s, 0, TAU);
        ctx.fill();
      }
      const team = scene.ours ? cfg.home : cfg.away;
      const kx = gx(-7 + scene.kicker * 5.5);
      const ky = gy(61 - scene.kicker * 3);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.ellipse(kx, ky + u * 6.5, u * 3.4, u * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#10151f';
      ctx.fillRect(kx - u * 1.9, ky + u * 1, u * 1.6, u * 5.5);
      ctx.fillRect(kx + u * 0.3, ky + u * 1, u * 1.6, u * 5.5);
      ctx.fillStyle = team.c1;
      ctx.beginPath();
      ctx.moveTo(kx - u * 2.7, ky + u * 1.6);
      ctx.lineTo(kx - u * 2.7, ky - u * 5);
      ctx.quadraticCurveTo(kx, ky - u * 6.3, kx + u * 2.7, ky - u * 5);
      ctx.lineTo(kx + u * 2.7, ky + u * 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = team.c2;
      ctx.fillRect(kx - u * 2.7, ky - u * 0.2, u * 5.4, u * 0.9);
      ctx.fillStyle = '#e8b98a';
      ctx.beginPath();
      ctx.arc(kx, ky - u * 7.6, u * 1.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3b2a1a';
      ctx.beginPath();
      ctx.arc(kx, ky - u * 7.9, u * 1.6, Math.PI, 0);
      ctx.fill();
    }

    function update(dt) {
      now += dt;
      for (let i = timers.length - 1; i >= 0; i--) {
        if (timers[i].at <= now) {
          const t = timers[i];
          timers.splice(i, 1);
          t.done();
        }
      }
      const f = scene.fly;
      if (f) {
        f.t += dt;
        const k = clamp(f.t / f.T, 0, 1);
        scene.ball.x = lerp(f.x0, f.x1, k);
        scene.ball.y = lerp(f.y0, f.y1, k) - Math.sin(k * Math.PI) * (f.arc || 0);
        scene.ball.s = lerp(f.s0, f.s1, k);
        if (k >= 1) scene.fly = null;
      }
      const d = scene.keeper.dive;
      if (d) {
        d.t += dt;
        const k = clamp(d.t / d.T, 0, 1);
        scene.keeper.x = lerp(0, d.x, 1 - Math.pow(1 - k, 2));
        scene.keeper.lean = lerp(0, d.lean, k);
      }
      scene.net = Math.max(0, scene.net - dt);
    }
    function frame(t) {
      if (!alive) return;
      const dt = Math.min(0.05, (t - last) / 1000 || 0.016) * speed();
      last = t;
      update(dt);
      draw();
      window.requestAnimationFrame(frame);
    }

    function marks() {
      const row = (list, max) => Array.from({ length: Math.max(5, max) }, (_, i) => `<i class="${list[i] === undefined ? '' : list[i] ? 'is-in' : 'is-out'}"></i>`).join('');
      const max = Math.max(us.length, them.length);
      root.querySelector('[data-marks="us"]').innerHTML = row(us, max);
      root.querySelector('[data-marks="them"]').innerHTML = row(them, max);
      root.querySelector('[data-n="us"]').textContent = us.filter(Boolean).length;
      root.querySelector('[data-n="them"]').textContent = them.filter(Boolean).length;
    }

    // One kick, shown on the canvas. scores: does it go in?
    async function kick(ours, scores) {
      scene.ours = ours;
      scene.keeper = { x: 0, lean: 0, dive: null };
      scene.ball = { x: 0, y: 53.5, s: 1, show: true };
      scene.kicker = 0;
      await wait(0.35);
      // the run-up
      for (let i = 1; i <= 6; i++) {
        scene.kicker = i / 6;
        await wait(0.07);
      }
      sfx('kick');
      const side = chance() < 0.5 ? -1 : 1;
      const high = chance() < 0.4;
      const tx = side * (scores ? 17 : 13);
      const ty = high ? 24.5 : 35.5;
      // when he saves it he goes the right way; when it goes in he goes the wrong way, or gets there late
      const to = scores ? (chance() < 0.6 ? -side * 12 : side * 6) : side * 12.5;
      scene.keeper.dive = { t: 0, T: 0.42, x: to, lean: Math.sign(to) * 0.9 };
      scene.fly = { t: 0, T: 0.42, x0: 0, y0: 53.5, x1: tx, y1: ty, s0: 1, s1: 0.5, arc: 3 };
      await wait(0.42);
      if (scores) {
        scene.net = 0.7;
        sfx('net');
        sfx(ours ? 'goal' : 'groan');
        scene.fly = { t: 0, T: 0.5, x0: tx, y0: ty, x1: tx * 0.92, y1: 38.6, s0: 0.5, s1: 0.48 };
      } else {
        sfx('save');
        sfx(ours ? 'groan' : 'cheer');
        scene.fly = { t: 0, T: 0.6, x0: tx, y0: ty, x1: tx + side * 26, y1: 30, s0: 0.5, s1: 0.75, arc: 6 };
      }
      await wait(1.0);
    }

    let asking = null; // the question on screen, for the automated play-throughs
    function question(item, n) {
      return new Promise((done) => {
        asking = item;
        panel.innerHTML = `<p class="shoot-ask"><small>Kick ${n} · ${item.kind === 'gap' ? 'Which word fits?' : 'Which word means this?'}</small>${rich(item.ask)}</p>
          <div class="shoot-opts">${item.options.map((o, i) => `<button class="shoot-opt" data-i="${i}">${esc(o.label)}</button>`).join('')}</div>
          <p class="shoot-note">Choose, and your kicker will shoot.</p>`;
        const onClick = (e) => {
          const b = e.target.closest('.shoot-opt');
          if (!b) return;
          panel.removeEventListener('click', onClick);
          const picked = item.options[Number(b.dataset.i)];
          asking = null;
          panel.querySelectorAll('.shoot-opt').forEach((x, i) => {
            x.disabled = true;
            if (item.options[i].ok) x.classList.add('is-right');
            else if (x === b) x.classList.add('is-wrong');
          });
          panel.querySelector('.shoot-note').innerHTML = picked.ok ? 'Right!' : `<b>${esc(item.word)}</b>: ${esc(item.def)}`;
          sfx(picked.ok ? 'right' : 'missed');
          done(picked.ok);
        };
        panel.addEventListener('click', onClick);
      });
    }
    const watch = (line) => {
      panel.innerHTML = `<p class="shoot-ask"><small>${esc(cfg.away.name || 'They')}</small>${esc(line)}</p><div class="shoot-opts"></div><p class="shoot-note"></p>`;
    };
    // Is it settled? In the first five, a side wins as soon as the other cannot catch up.
    function decided() {
      const a = us.filter(Boolean).length;
      const b = them.filter(Boolean).length;
      if (us.length <= 5 && them.length <= 5) {
        if (a > b + (5 - them.length)) return true;
        if (b > a + (5 - us.length)) return true;
        return us.length === 5 && them.length === 5 && a !== b;
      }
      return us.length === them.length && a !== b;
    }

    async function play() {
      marks();
      let n = 0;
      const queue = cfg.items.slice();
      while (alive) {
        n++;
        const item = queue.shift() || (cfg.more ? cfg.more() : cfg.items[(n - 1) % cfg.items.length]);
        scene.ours = true;
        scene.keeper = { x: 0, lean: 0, dive: null };
        scene.ball = { x: 0, y: 53.5, s: 1, show: true };
        scene.kicker = 0;
        const ok = await question(item, n);
        if (!alive) return;
        if (cfg.onAnswer) cfg.onAnswer(item.word, ok);
        await kick(true, ok);
        if (!alive) return;
        us.push(ok);
        marks();
        if (decided()) break;
        watch(n <= 5 ? 'Now it is their turn.' : 'Sudden death. They must answer.');
        const theirs = chance() < theirChance;
        await kick(false, theirs);
        if (!alive) return;
        them.push(theirs);
        marks();
        if (decided()) break;
        await wait(0.3);
      }
      const a = us.filter(Boolean).length;
      const b = them.filter(Boolean).length;
      const won = a > b;
      sfx(won ? 'trophy' : 'missed');
      panel.innerHTML = `<p class="shoot-ask"><small>${won ? 'You win the shootout' : 'They win the shootout'}</small>${a} – ${b} on penalties.</p>
        <div><button class="btn btn-main btn-big" data-act="done" style="width:100%">Continue ${ICON.next}</button></div><p class="shoot-note"></p>`;
      panel.querySelector('[data-act="done"]').addEventListener('click', () => {
        sfx('tap');
        alive = false;
        window.removeEventListener('resize', resize);
        root.remove();
        resolve({ us: a, them: b, scored: a, taken: us.length, won });
      });
    }

    resize();
    window.addEventListener('resize', resize);
    window.requestAnimationFrame(frame);
    play();
    // for the automated play-throughs
    if (cfg.debug) cfg.debug({ look: () => ({ us: us.slice(), them: them.slice(), right: asking ? asking.options.findIndex((o) => o.ok) : -1, over: !!panel.querySelector('[data-act="done"]') }) });
  });
}
