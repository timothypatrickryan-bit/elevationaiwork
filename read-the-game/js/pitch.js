// The field: a top-down view of a soccer match drawn on a canvas, and a small
// "director" that moves the players and the ball through scripted plays.
//
// Distances are in meters on a 105 by 68 field. The home team (the player's
// club) always attacks to the right.
//
// A play is written from the attacking team's point of view, in the
// "attacking frame": x runs from 0 (own goal line) to 1 (the goal being
// attacked), y from 0 (the attackers' left touchline) to 1 (their right).
// The same play can then be run for either team, and mirrored left to right.

import { inkOn, mix, clash } from './ui.js';

export const LENGTH = 105;
export const WIDTH = 68;
const GOAL_W = 7.32;
const GOAL_D = 2.4;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 2.2);

// A 4-3-3 in the attacking frame.
export const SLOTS = {
  GK: [0.045, 0.5], LB: [0.24, 0.14], LCB: [0.2, 0.37], RCB: [0.2, 0.63], RB: [0.24, 0.86],
  CDM: [0.31, 0.5], LCM: [0.42, 0.3], RCM: [0.42, 0.7], LW: [0.6, 0.12], ST: [0.64, 0.5], RW: [0.6, 0.88],
};
export const ROLES = Object.keys(SLOTS);
const BAND = { GK: 0, LB: 1, LCB: 1, RCB: 1, RB: 1, CDM: 2, LCM: 2, RCM: 2, LW: 3, ST: 3, RW: 3 };
const MIRROR = { LB: 'RB', RB: 'LB', LCB: 'RCB', RCB: 'LCB', LCM: 'RCM', RCM: 'LCM', LW: 'RW', RW: 'LW' };
const KEEPER_KITS = ['#c6f432', '#ff9f1c', '#b388ff', '#ff5d8f', '#7bdff2'];

export function createPitch(canvas, opts) {
  // opts: { home, away: { c1, c2, pattern, squad: [{ pos, num, name }] }, stadium 0-4, host (0: home's ground, 1: away's), calm, onSay(text), onSound(name) }
  const ctx = canvas.getContext('2d');
  const say = opts.onSay || (() => {});
  const sound = opts.onSound || (() => {});
  let W = 0;
  let H = 0;
  let dpr = 1;
  let scale = 8; // pixels per meter
  let ox = 0; // where the field's top left corner is, in pixels
  let oy = 0;
  let inset = { top: 0, bottom: 0 };
  let field = null; // the grass, lines and stands, drawn once per size
  let tokens = []; // one small picture per player
  let raf = 0;
  let last = 0;
  let now = 0; // seconds of play time
  let speed = 1;
  let alive = true;
  let fade = 0;
  let fadeTo = 0;
  let flash = null; // { color, t }
  let netShake = [0, 0];
  let flagUp = null; // { x, y, t }
  const timers = [];
  const bits = []; // confetti
  const rings = []; // a ring that marks a player or a spot

  // The away team changes into its second colors when the two kits would look alike.
  const kits = [{ ...opts.home }, { ...opts.away }];
  if (clash(kits[0].c1, kits[1].c1)) {
    if (!clash(kits[0].c1, kits[1].c2)) kits[1] = { ...kits[1], c1: kits[1].c2, c2: kits[1].c1 };
    else kits[1] = { ...kits[1], c1: inkOn(kits[0].c1) === '#ffffff' ? '#f4f4f4' : '#15181f', c2: kits[1].c1, pattern: 'solid' };
  }
  const keeperKit = (team) => KEEPER_KITS.find((c, i) => !clash(c, kits[0].c1) && !clash(c, kits[1].c1) && i % 2 === team % 2) || KEEPER_KITS[team];

  const players = [];
  for (const team of [0, 1]) {
    ROLES.forEach((role, i) => {
      const who = (kits[team].squad || []).find((p) => p.pos === role) || { num: i + 1, name: '' };
      players.push({ team, role, band: BAND[role], num: who.num, name: who.name, x: 0, y: 0, vx: 0, vy: 0, run: null, face: team ? Math.PI : 0, dive: null, hop: 0 });
    });
  }
  const ball = { x: LENGTH / 2, y: WIDTH / 2, z: 0, owner: null, fly: null, spin: 0 };
  let possession = 0;

  // ---- frames of reference

  // From the attacking frame of `team` to the field.
  const world = (team, nx, ny, flip) => {
    const y = flip ? 1 - ny : ny;
    return team === 0 ? { x: nx * LENGTH, y: y * WIDTH } : { x: (1 - nx) * LENGTH, y: (1 - y) * WIDTH };
  };
  const dirOf = (team) => (team === 0 ? 1 : -1);
  const player = (team, role) => players.find((p) => p.team === team && p.role === role);

  // Where a player should stand when nothing special is asked of him: his place
  // in the formation, shifted toward the ball, a little higher up the field
  // when his team has the ball and a little deeper when it does not.
  function shape(p) {
    const [sx, sy] = SLOTS[p.role];
    const dir = dirOf(p.team);
    if (p.role === 'GK') {
      const line = p.team === 0 ? 0 : LENGTH;
      const out = clamp(Math.abs(ball.x - line) / LENGTH, 0, 1) * 7 + 2.2;
      return { x: line + out * dir, y: WIDTH / 2 + clamp((ball.y - WIDTH / 2) * 0.2, -3.4, 3.4) };
    }
    // the ball, as this team sees the field: 0 is their own goal line
    const bx = p.team === 0 ? ball.x / LENGTH : 1 - ball.x / LENGTH;
    const by = p.team === 0 ? ball.y / WIDTH : 1 - ball.y / WIDTH;
    const b = p.band;
    let nx = sx + (bx - 0.5) * [0, 0.22, 0.4, 0.4][b] + (possession === p.team ? 0.06 : -0.02) * [0, 0.7, 1, 1.15][b];
    // a back line never drops onto its own goal line, and forwards never stand on the keeper
    nx = clamp(nx, [0, 0.085, 0.17, 0.3][b], [0, 0.62, 0.82, 0.93][b]);
    const ny = clamp(sy + (by - 0.5) * [0, 0.26, 0.3, 0.24][b], 0.03, 0.97);
    return world(p.team, nx, ny, false);
  }

  function settle() {
    for (const p of players) {
      if (p.run && p.run.keep) continue;
      const t = shape(p);
      p.x = t.x;
      p.y = t.y;
      p.vx = p.vy = 0;
    }
  }

  // ---- the clock of the play

  const wait = (secs) => new Promise((resolve) => timers.push({ at: now + secs, resolve }));

  function update(dt) {
    now += dt;
    for (let i = timers.length - 1; i >= 0; i--) {
      if (timers[i].at <= now) {
        const t = timers[i];
        timers.splice(i, 1);
        t.resolve();
      }
    }
    // the ball
    if (ball.fly) {
      const f = ball.fly;
      f.t += dt;
      const u = clamp(f.t / f.T, 0, 1);
      const k = f.flat ? u : ease(u);
      ball.x = lerp(f.x0, f.x1, k);
      ball.y = lerp(f.y0, f.y1, k) + (f.bend || 0) * Math.sin(u * Math.PI);
      ball.z = (f.z0 || 0) * (1 - u) + (f.h || 0) * 4 * u * (1 - u);
      ball.spin += dt * 14;
      if (u >= 1) {
        ball.fly = null;
        ball.z = f.z1 || 0;
      }
    } else if (ball.owner) {
      const o = ball.owner;
      const want = { x: o.x + Math.cos(o.face) * 1.15, y: o.y + Math.sin(o.face) * 1.15 };
      ball.x += (want.x - ball.x) * Math.min(1, dt * 16);
      ball.y += (want.y - ball.y) * Math.min(1, dt * 16);
      ball.z = 0;
      ball.spin += dt * Math.hypot(o.vx, o.vy) * 0.9;
    }
    // the players
    for (const p of players) {
      let tx;
      let ty;
      let top = 5.2;
      if (p.dive) {
        p.dive.t += dt;
        const u = clamp(p.dive.t / p.dive.T, 0, 1);
        p.x = lerp(p.dive.x0, p.dive.x1, ease(u));
        p.y = lerp(p.dive.y0, p.dive.y1, ease(u));
        if (u >= 1 && p.dive.t > p.dive.T + 0.7) p.dive = null;
        continue;
      }
      if (p.run) {
        tx = p.run.x;
        ty = p.run.y;
        top = p.run.spd || 7;
      } else {
        const t = shape(p);
        tx = t.x;
        ty = t.y;
      }
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      const want = Math.min(top, dist * 3.2);
      const ax = dist > 0.01 ? (dx / dist) * want : 0;
      const ay = dist > 0.01 ? (dy / dist) * want : 0;
      p.vx += (ax - p.vx) * Math.min(1, dt * 7);
      p.vy += (ay - p.vy) * Math.min(1, dt * 7);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const moving = Math.hypot(p.vx, p.vy);
      if (moving > 0.6) p.face = Math.atan2(p.vy, p.vx);
      else if (!p.run) {
        // look at the ball when standing
        const to = Math.atan2(ball.y - p.y, ball.x - p.x);
        let d = to - p.face;
        while (d > Math.PI) d -= TAU;
        while (d < -Math.PI) d += TAU;
        p.face += d * Math.min(1, dt * 4);
      }
      p.hop = Math.max(0, p.hop - dt);
    }
    // nobody stands on top of anybody else
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        if (a.dive || b.dive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 2.3 && d > 0.001) {
          const pushBy = (2.3 - d) / 2;
          a.x -= (dx / d) * pushBy;
          a.y -= (dy / d) * pushBy;
          b.x += (dx / d) * pushBy;
          b.y += (dy / d) * pushBy;
        }
      }
    }
    fade += (fadeTo - fade) * Math.min(1, dt * 9);
    if (flash) {
      flash.t -= dt;
      if (flash.t <= 0) flash = null;
    }
    netShake[0] = Math.max(0, netShake[0] - dt);
    netShake[1] = Math.max(0, netShake[1] - dt);
    if (flagUp) {
      flagUp.t -= dt;
      if (flagUp.t <= 0) flagUp = null;
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 9 * dt;
      b.rot += b.spin * dt;
      if (b.life <= 0) bits.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt;
      if (rings[i].t > rings[i].life) rings.splice(i, 1);
    }
  }

  // ---- drawing

  const px = (x) => ox + x * scale;
  const py = (y) => oy + y * scale;

  function drawField() {
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const level = opts.stadium || 0;
    const hosts = kits[opts.host === 1 ? 1 : 0]; // whose ground it is: their colors fill the stands
    // the ground around the field
    g.fillStyle = level >= 3 ? '#161b26' : '#1d3a26';
    g.fillRect(0, 0, W, H);
    const off = 3.2 * scale; // the grass between the lines and the crowd
    const x0 = ox - off;
    const y0 = oy - off;
    const x1 = ox + LENGTH * scale + off;
    const y1 = oy + WIDTH * scale + off;

    // stands and the people in them
    const sides = [level >= 1, level >= 2, level >= 3, level >= 3]; // top, bottom, left, right
    const depth = [0, 5, 6.5, 8, 11][level] * scale;
    const seat = (sx, sy, sw, sh, seed) => {
      if (sw <= 0 || sh <= 0) return;
      g.fillStyle = level >= 4 ? '#232b3b' : '#2a3140';
      g.fillRect(sx, sy, sw, sh);
      const step = Math.max(4.5, scale * 0.62);
      let n = seed;
      const tones = [hosts.c1, hosts.c2, hosts.c1, '#d9dee7', '#8d99ae', '#f1c27d', '#3d4a5c', hosts.c1];
      for (let yy = sy + step * 0.6; yy < sy + sh - 2; yy += step) {
        for (let xx = sx + step * 0.6; xx < sx + sw - 2; xx += step) {
          n = (n * 1103515245 + 12345) & 0x7fffffff;
          if (n % 100 < [0, 62, 74, 84, 94][level]) {
            g.fillStyle = tones[(n >> 8) % tones.length];
            g.globalAlpha = 0.55 + ((n >> 4) % 40) / 100;
            g.beginPath();
            g.arc(xx + ((n >> 12) % 3) - 1, yy + ((n >> 16) % 3) - 1, step * 0.3, 0, TAU);
            g.fill();
          }
        }
      }
      g.globalAlpha = 1;
    };
    if (sides[0]) seat(x0, y0 - depth, x1 - x0, depth - 3, 11);
    if (sides[1]) seat(x0, y1 + 3, x1 - x0, depth - 3, 23);
    if (sides[2]) seat(x0 - depth, y0 - (sides[0] ? depth : 0), depth - 3, y1 - y0 + (sides[0] ? depth : 0) + (sides[1] ? depth : 0), 37);
    if (sides[3]) seat(x1 + 3, y0 - (sides[0] ? depth : 0), depth - 3, y1 - y0 + (sides[0] ? depth : 0) + (sides[1] ? depth : 0), 41);
    if (level === 0) {
      // a park: a rail, and a few people leaning on it
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1.5;
      g.strokeRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
      let n = 7;
      for (let i = 0; i < 26; i++) {
        n = (n * 1103515245 + 12345) & 0x7fffffff;
        const along = (n % 1000) / 1000;
        g.fillStyle = ['#d9dee7', hosts.c1, '#f1c27d', '#8d99ae'][i % 4];
        g.beginPath();
        g.arc(x0 + along * (x1 - x0), i % 3 === 0 ? y1 + 10 : y0 - 10, Math.max(2.5, scale * 0.35), 0, TAU);
        g.fill();
      }
    }
    if (level >= 4) {
      // floodlights in the corners
      for (const [fx, fy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
        const glow = g.createRadialGradient(fx, fy, 0, fx, fy, 26 * scale);
        glow.addColorStop(0, 'rgba(255,255,230,.22)');
        glow.addColorStop(1, 'rgba(255,255,230,0)');
        g.fillStyle = glow;
        g.fillRect(fx - 26 * scale, fy - 26 * scale, 52 * scale, 52 * scale);
      }
    }

    // the grass, mown in stripes
    g.fillStyle = '#2c8a3e';
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      if (i % 2) continue;
      g.fillStyle = '#329746';
      g.fillRect(px((i * LENGTH) / stripes), y0, (LENGTH / stripes) * scale, y1 - y0);
    }
    // boards along the sides
    if (level >= 1) {
      g.font = `700 ${Math.max(7, scale * 0.95)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      const words = ['READ THE GAME', (hosts.name || 'HOME').toUpperCase(), 'SEE WHAT OTHERS MISS', (hosts.name || 'HOME').toUpperCase()];
      const each = (x1 - x0) / 4;
      for (const [by, flipped] of [[y0 - 1.5 * scale, false], [y1 + 0.2 * scale, true]]) {
        if (flipped && level < 2) continue;
        for (let i = 0; i < 4; i++) {
          g.fillStyle = i % 2 ? '#10151f' : mix(hosts.c1, '#10151f', 0.25);
          g.fillRect(x0 + i * each, by, each - 2, 1.3 * scale);
          g.fillStyle = i % 2 ? '#e8edf5' : inkOn(mix(hosts.c1, '#10151f', 0.25));
          g.fillText(words[i], x0 + i * each + each / 2, by + 0.68 * scale);
        }
      }
    }

    // the lines
    const lw = Math.max(1.5, scale * 0.14);
    g.strokeStyle = 'rgba(255,255,255,.92)';
    g.fillStyle = 'rgba(255,255,255,.92)';
    g.lineWidth = lw;
    g.strokeRect(px(0), py(0), LENGTH * scale, WIDTH * scale);
    g.beginPath();
    g.moveTo(px(LENGTH / 2), py(0));
    g.lineTo(px(LENGTH / 2), py(WIDTH));
    g.stroke();
    g.beginPath();
    g.arc(px(LENGTH / 2), py(WIDTH / 2), 9.15 * scale, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(px(LENGTH / 2), py(WIDTH / 2), lw * 1.3, 0, TAU);
    g.fill();
    for (const side of [0, 1]) {
      const gx = side ? LENGTH : 0;
      const s = side ? -1 : 1;
      g.strokeRect(px(gx), py(WIDTH / 2 - 20.16), s * 16.5 * scale, 40.32 * scale);
      g.strokeRect(px(gx), py(WIDTH / 2 - 9.16), s * 5.5 * scale, 18.32 * scale);
      g.beginPath();
      g.arc(px(gx + s * 11), py(WIDTH / 2), lw * 1.3, 0, TAU);
      g.fill();
      g.beginPath();
      const a = Math.acos(5.5 / 9.15);
      g.arc(px(gx + s * 11), py(WIDTH / 2), 9.15 * scale, side ? Math.PI - a : -a, side ? Math.PI + a : a);
      g.stroke();
      for (const cy of [0, WIDTH]) {
        g.beginPath();
        g.arc(px(gx), py(cy), 1 * scale, side ? (cy ? Math.PI : Math.PI / 2) : cy ? -Math.PI / 2 : 0, side ? (cy ? Math.PI * 1.5 : Math.PI) : cy ? 0 : Math.PI / 2);
        g.stroke();
      }
    }
    // a soft shade at the edges
    const shade = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,.33)');
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
    field = c;
  }

  function drawToken(p) {
    const r = Math.max(7, 1.32 * scale);
    const size = Math.ceil(r * 2 + 6);
    const c = document.createElement('canvas');
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const kit = kits[p.team];
    const keeper = p.role === 'GK';
    const c1 = keeper ? keeperKit(p.team) : kit.c1;
    const c2 = keeper ? mix(c1, '#000000', 0.35) : kit.c2;
    const m = size / 2;
    g.save();
    g.beginPath();
    g.arc(m, m, r, 0, TAU);
    g.clip();
    g.fillStyle = c1;
    g.fillRect(0, 0, size, size);
    g.fillStyle = c2;
    const pattern = keeper ? 'solid' : kit.pattern;
    if (pattern === 'stripes') for (let i = -2; i <= 2; i++) g.fillRect(m + i * r * 0.56 - r * 0.14, 0, r * 0.28, size);
    else if (pattern === 'hoops') for (let i = -2; i <= 2; i++) g.fillRect(0, m + i * r * 0.56 - r * 0.14, size, r * 0.28);
    else if (pattern === 'halves') g.fillRect(m, 0, m, size);
    else if (pattern === 'sash') {
      g.translate(m, m);
      g.rotate(-Math.PI / 4);
      g.fillRect(-size, -r * 0.3, size * 2, r * 0.6);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    // a little light from above
    const light = g.createRadialGradient(m - r * 0.35, m - r * 0.4, 0, m, m, r * 1.1);
    light.addColorStop(0, 'rgba(255,255,255,.3)');
    light.addColorStop(1, 'rgba(0,0,0,.18)');
    g.fillStyle = light;
    g.fillRect(0, 0, size, size);
    g.restore();
    g.lineWidth = Math.max(1.5, r * 0.16);
    g.strokeStyle = keeper ? '#10151f' : mix(c1, '#000000', 0.55);
    g.beginPath();
    g.arc(m, m, r, 0, TAU);
    g.stroke();
    const ink = inkOn(pattern === 'solid' ? c1 : mix(c1, c2, 0.5));
    g.font = `800 ${Math.round(r * 1.22)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = Math.max(2, r * 0.26);
    g.strokeStyle = inkOn(ink);
    g.strokeText(String(p.num), m, m + r * 0.06);
    g.fillStyle = ink;
    g.fillText(String(p.num), m, m + r * 0.06);
    return { canvas: c, size, r };
  }

  function drawGoal(side) {
    const gx = side ? LENGTH : 0;
    const s = side ? 1 : -1;
    const top = WIDTH / 2 - GOAL_W / 2;
    const bulge = netShake[side] > 0 ? Math.sin(netShake[side] * 22) * netShake[side] * 0.9 : 0;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1;
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const yy = top + (GOAL_W * i) / n;
      ctx.beginPath();
      ctx.moveTo(px(gx), py(yy));
      ctx.lineTo(px(gx + s * (GOAL_D + bulge * Math.sin((i / n) * Math.PI))), py(yy));
      ctx.stroke();
    }
    for (let i = 1; i <= 3; i++) {
      const xx = gx + (s * GOAL_D * i) / 3;
      ctx.beginPath();
      ctx.moveTo(px(xx + s * bulge * 0.3 * i * 0.33), py(top));
      ctx.quadraticCurveTo(px(xx + s * bulge * i * 0.33), py(WIDTH / 2), px(xx + s * bulge * 0.3 * i * 0.33), py(top + GOAL_W));
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2.5, scale * 0.3);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px(gx), py(top));
    ctx.lineTo(px(gx), py(top + GOAL_W));
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (field) ctx.drawImage(field, 0, 0, W, H);
    drawGoal(0);
    drawGoal(1);
    // marks on the grass
    for (const ring of rings) {
      const u = ring.t / ring.life;
      const at = ring.who ? ring.who : ring;
      ctx.strokeStyle = ring.color || '#ffffff';
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.lineWidth = Math.max(2, scale * 0.22);
      ctx.beginPath();
      ctx.arc(px(at.x), py(at.y), (1.7 + u * 2.6) * scale, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // shadows first, then the players from the far side to the near side
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    for (const p of players) {
      ctx.beginPath();
      ctx.ellipse(px(p.x) + scale * 0.35, py(p.y) + scale * 0.5, scale * 1.25, scale * 0.8, 0, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(px(ball.x) + scale * 0.2 + ball.z * scale * 0.25, py(ball.y) + scale * 0.3 + ball.z * scale * 0.3, scale * 0.6, scale * 0.42, 0, 0, TAU);
    ctx.fill();
    const order = players.slice().sort((a, b) => a.y - b.y);
    for (const p of order) {
      const t = tokens[players.indexOf(p)];
      if (!t) continue;
      const lift = p.hop > 0 ? Math.sin((p.hop % 0.4) / 0.4 * Math.PI) * scale * 0.9 : 0;
      ctx.drawImage(t.canvas, px(p.x) - t.size / 2, py(p.y) - t.size / 2 - lift, t.size, t.size);
      if (ball.owner === p) {
        ctx.strokeStyle = 'rgba(255,255,255,.85)';
        ctx.lineWidth = Math.max(1.5, scale * 0.16);
        ctx.beginPath();
        ctx.arc(px(p.x), py(p.y), t.r + scale * 0.35, p.face - 0.9, p.face + 0.9);
        ctx.stroke();
      }
    }
    // the ball
    const br = Math.max(3.6, scale * 0.62) * (1 + ball.z * 0.07);
    const bx = px(ball.x);
    const by = py(ball.y) - ball.z * scale * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#10151f';
    ctx.lineWidth = Math.max(1, br * 0.2);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#10151f';
    ctx.beginPath();
    ctx.arc(bx + Math.cos(ball.spin) * br * 0.35, by + Math.sin(ball.spin) * br * 0.35, br * 0.36, 0, TAU);
    ctx.fill();
    // an assistant referee's flag
    if (flagUp) {
      const fx = px(flagUp.x);
      const fy = py(flagUp.y);
      const s = Math.max(10, scale * 1.6);
      ctx.strokeStyle = '#10151f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy - s * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(fx, fy - s * 1.6, s, s * 0.7);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(fx, fy - s * 1.6, s / 2, s * 0.35);
      ctx.fillRect(fx + s / 2, fy - s * 1.25, s / 2, s * 0.35);
    }
    for (const b of bits) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.globalAlpha = clamp(b.life * 1.6, 0, 1);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      ctx.restore();
    }
    if (flash) {
      ctx.globalAlpha = clamp(flash.t, 0, 1) * 0.3;
      ctx.fillStyle = flash.color;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (fade > 0.01) {
      ctx.globalAlpha = clamp(fade, 0, 1);
      ctx.fillStyle = '#080c14';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function frame(t) {
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    // several small steps when the play is sped up, so that nothing is skipped
    const steps = Math.max(1, Math.round(speed));
    for (let i = 0; i < steps; i++) update((dt * speed) / steps);
    draw();
    raf = window.requestAnimationFrame(frame);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    W = box.width;
    H = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (W * H * dpr * dpr > 4.2e6) dpr = Math.sqrt(4.2e6 / (W * H));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const margin = W < 600 ? 3 : 6.5; // meters of room around the lines
    const availH = H - inset.top - inset.bottom;
    scale = Math.min(W / (LENGTH + margin * 2), availH / (WIDTH + margin * 2));
    ox = (W - LENGTH * scale) / 2;
    oy = inset.top + (availH - WIDTH * scale) / 2;
    drawField();
    tokens = players.map(drawToken);
    draw();
  }

  // ---- the director: what a play can ask for

  function director(team, flip = false) {
    const other = 1 - team;
    const dir = dirOf(team);
    const role = (r) => (flip && MIRROR[r] ? MIRROR[r] : r);
    const d = {
      team,
      shooter: null, // whoever last shot, set by shot()
      us: team === 0,
      club: kits[team].name || 'They',
      rival: kits[other].name || 'They',
      // "right" as the attackers see it, allowing for a mirrored play
      wing: (side) => (flip ? (side === 'right' ? 'left' : 'right') : side),
      cut,
      // Everyone except the taker and the keeper leaves the penalty area.
      outOfBox(...stay) {
        let n = 0;
        for (const p of players) {
          if (stay.includes(p) || (p.role === 'GK' && p.team === other)) continue;
          const nx = team === 0 ? p.x / LENGTH : 1 - p.x / LENGTH;
          if (nx > 0.8 && p.role !== 'GK') {
            const w = world(team, 0.8 - (n % 3) * 0.02, 0.24 + (n * 0.085) % 0.56, false);
            p.x = w.x;
            p.y = w.y;
            p.run = null;
            n++;
          }
        }
      },
      me: (r) => player(team, role(r)),
      them: (r) => player(other, role(r)),
      at: (nx, ny) => world(team, nx, ny, flip),
      name: (p) => p.name || `Number ${p.num}`,
      wait,
      say,
      sound,
      // Puts a player somewhere at once (used when a play is cut to).
      put(p, nx, ny) {
        const w = d.at(nx, ny);
        p.x = w.x;
        p.y = w.y;
        p.vx = p.vy = 0;
        p.dive = null;
        return p;
      },
      // Everybody takes up the team shape for a ball at this spot.
      shape(nx, ny, hasBall = team) {
        const w = d.at(nx, ny);
        ball.x = w.x;
        ball.y = w.y;
        ball.z = 0;
        ball.fly = null;
        ball.owner = null;
        possession = hasBall;
        for (const p of players) {
          p.run = null;
          p.dive = null;
        }
        settle();
      },
      give(p) {
        ball.owner = p;
        ball.fly = null;
        ball.x = p.x + Math.cos(p.face) * 1.15;
        ball.y = p.y + Math.sin(p.face) * 1.15;
        possession = p.team;
      },
      face(p, nx, ny) {
        const w = d.at(nx, ny);
        p.face = Math.atan2(w.y - p.y, w.x - p.x);
      },
      // Sends a player on a run. He keeps going there until freed.
      run(p, nx, ny, spd = 7) {
        const w = d.at(nx, ny);
        p.run = { x: w.x, y: w.y, spd, keep: true };
      },
      free(...list) {
        for (const p of list) p.run = null;
      },
      // A player takes the ball with him.
      async carry(p, nx, ny, spd = 6) {
        const w = d.at(nx, ny);
        d.give(p);
        p.run = { x: w.x, y: w.y, spd, keep: true };
        await wait(Math.hypot(w.x - p.x, w.y - p.y) / spd + 0.12);
      },
      // The ball goes from whoever has it to a teammate, or to a spot. With
      // `lead` the pass is played ahead of the receiver, who runs onto it.
      async pass(to, { lead = null, air = 0, pace = 21, bend = 0, quiet = false, volley = false } = {}) {
        const from = ball.owner;
        const spot = lead ? d.at(lead[0], lead[1]) : to.run ? { x: to.run.x, y: to.run.y } : { x: to.x, y: to.y };
        const dist = Math.hypot(spot.x - ball.x, spot.y - ball.y);
        const T = clamp(dist / pace, 0.32, 1.9);
        ball.owner = null;
        ball.fly = { x0: ball.x, y0: ball.y, x1: spot.x, y1: spot.y, t: 0, T, h: air, bend: bend * (flip ? -1 : 1) * dir, z1: volley ? 1.9 : 0 };
        if (from) from.face = Math.atan2(spot.y - from.y, spot.x - from.x);
        if (!quiet) sound(air > 2 ? 'kick' : 'pass');
        if (to) {
          const need = Math.hypot(spot.x - to.x, spot.y - to.y) / T;
          to.run = { x: spot.x - dir * 0.9, y: spot.y, spd: Math.max(5, need * 1.08), keep: true };
        }
        await wait(T);
        if (to && !volley) ball.owner = to;
        if (to) possession = to.team;
      },
      // A shot (or a header) at the goal the team is attacking.
      //   side: -1 the attackers' left of the goal, 0 the middle, 1 their right
      //   result: goal, save, post, wide, over, block
      async shot(p, { side = 1, result = 'goal', high = false, pace = 27, header = false } = {}) {
        const gx = team === 0 ? LENGTH : 0;
        const sign = (flip ? -1 : 1) * dir; // which way "the attackers' right" is on the field
        const off = result === 'post' ? GOAL_W / 2 : result === 'wide' ? GOAL_W / 2 + 1.8 : result === 'over' ? 1.4 : side === 0 ? 0.7 : 2.75;
        const ty = WIDTH / 2 + (side === 0 ? 1 : side) * sign * off;
        const keeper = player(other, 'GK');
        const fromX = ball.x;
        const fromY = ball.y;
        d.shooter = p;
        if (p) p.face = Math.atan2(ty - fromY, gx - fromX);
        const dist = Math.hypot(gx - fromX, ty - fromY);
        const T = clamp(dist / pace, 0.28, 1.05);
        const z0 = ball.z;
        ball.owner = null;
        sound(header ? 'pass' : 'kick');
        const fly = (x1, y1, time, more = {}) => {
          ball.fly = { x0: ball.x, y0: ball.y, x1, y1, t: 0, T: time, flat: true, ...more };
        };
        const dive = (toY, time) => {
          keeper.run = null;
          keeper.dive = { x0: keeper.x, y0: keeper.y, x1: gx - dir * 1.1, y1: clamp(toY, WIDTH / 2 - 3.5, WIDTH / 2 + 3.5), t: 0, T: time };
        };
        if (result === 'goal') {
          // the keeper goes the right way, a moment too late, or the wrong way
          dive(ty + (Math.abs(ty - keeper.y) > 1.5 ? -sign * (side === 0 ? 2.6 : 1.3) * (side === 0 ? 1 : side) : sign * 2.4), T * 1.15);
          fly(gx + dir * (GOAL_D - 0.7), ty, T * 1.08, { z0, h: high ? 1.6 : 0.3 });
          await wait(T);
          netShake[team === 0 ? 1 : 0] = 0.7;
          sound('net');
          await wait(T * 0.1);
        } else if (result === 'save') {
          dive(ty, T * 0.92);
          fly(gx - dir * 1.2, ty, T, { z0, h: high ? 1.4 : 0.3 });
          await wait(T);
          sound('save');
          // pushed away and out of play
          fly(gx + dir * 2.5, ty + sign * (side === 0 ? 1 : side) * 9, 0.7, { h: 1.6 });
          await wait(0.7);
        } else if (result === 'post') {
          dive(ty - sign * (side === 0 ? 1 : side) * 1.1, T);
          fly(gx, ty, T, { z0, h: high ? 1.2 : 0.3 });
          await wait(T);
          sound('post');
          fly(gx - dir * 11, ty + sign * (side === 0 ? 1 : side) * 5, 0.8, { h: 1.2 });
          await wait(0.8);
        } else if (result === 'block') {
          const mid = { x: lerp(fromX, gx, 0.3), y: lerp(fromY, ty, 0.3) };
          fly(mid.x, mid.y, T * 0.3, { z0 });
          await wait(T * 0.3);
          sound('save');
          fly(mid.x - dir * 6, mid.y + sign * 7, 0.6, { h: 1.5 });
          await wait(0.6);
        } else {
          // wide of the post, or over the bar
          dive(ty - sign * (side === 0 ? 1 : side) * 0.8, T);
          fly(gx + dir * 5, ty, T * 1.15, { z0, h: result === 'over' ? 4.5 : 0.4 });
          await wait(T * 1.15);
        }
      },
      // A defender wins the ball from an attacker.
      async tackle(def, from) {
        def.run = { x: from.x, y: from.y, spd: 8.5, keep: true };
        await wait(clamp(Math.hypot(def.x - from.x, def.y - from.y) / 8.5, 0.15, 1.2));
        sound('save');
        ball.owner = def;
        possession = def.team;
        def.run = null;
      },
      // A long clearance up the field, away from danger.
      async clear(p, nx, ny) {
        const w = d.at(nx, ny);
        d.give(p);
        await wait(0.12);
        ball.owner = null;
        const T = clamp(Math.hypot(w.x - ball.x, w.y - ball.y) / 26, 0.6, 1.7);
        ball.fly = { x0: ball.x, y0: ball.y, x1: w.x, y1: w.y, t: 0, T, h: 6 };
        sound('kick');
        await wait(T);
      },
      // The keeper comes off his line toward a spot.
      rush(nx, ny, spd = 7.5) {
        const keeper = player(other, 'GK');
        const w = d.at(nx, ny);
        keeper.run = { x: w.x, y: w.y, spd, keep: true };
      },
      flag(nx, ny) {
        const w = d.at(nx, ny);
        flagUp = { x: w.x, y: w.y < WIDTH / 2 ? -1.2 : WIDTH + 1.2, t: 2.6 };
      },
      mark(p, color) {
        rings.push({ who: p, t: 0, life: 1.1, color });
      },
      // big: with a flash of color and confetti (kept for the player's own goals)
      celebrate(scorer, big = true) {
        for (const p of players) if (p.team === team && p.role !== 'GK') p.hop = 1.6 + Math.random() * 0.4;
        if (scorer) {
          const corner = d.at(0.97, scorer.y > WIDTH / 2 === (team === 0) ? 0.94 : 0.06);
          scorer.run = { x: corner.x, y: corner.y, spd: 8, keep: true };
          for (const p of players) {
            if (p.team === team && p.band >= 2 && p !== scorer) p.run = { x: corner.x - dir * (3 + Math.random() * 5), y: corner.y + (Math.random() - 0.5) * 8, spd: 7.5, keep: true };
          }
        }
        if (big) flash = { color: kits[team].c1, t: 0.9 };
        if (big && !opts.calm) {
          const colors = [kits[team].c1, kits[team].c2, '#ffffff'];
          for (let i = 0; i < 90; i++) bits.push({ x: Math.random() * W, y: -10 - Math.random() * 80, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12, s: 6 + Math.random() * 7, life: 2.2 + Math.random(), color: colors[i % 3] });
        }
      },
    };
    return d;
  }

  // Dims the picture, lets `change` rearrange it, and brings it back: the cut
  // between one highlight and the next.
  async function cut(change) {
    fadeTo = 1;
    await wait(0.22);
    change();
    await wait(0.08);
    fadeTo = 0;
    await wait(0.2);
  }

  resize();
  // everybody in place for the kickoff
  possession = 0;
  settle();
  last = performance.now();
  raf = window.requestAnimationFrame(frame);

  return {
    director,
    cut,
    wait,
    resize,
    setInset(top, bottom) {
      inset = { top, bottom };
      resize();
    },
    setSpeed(n) {
      speed = n;
    },
    kits,
    destroy() {
      alive = false;
      window.cancelAnimationFrame(raf);
      timers.length = 0;
    },
    // For the automated play-throughs and for checking the picture.
    debug: {
      state: () => ({ now, speed, ball: { x: ball.x, y: ball.y, z: ball.z, owner: ball.owner ? `${ball.owner.team}:${ball.owner.role}` : null }, players: players.map((p) => ({ team: p.team, role: p.role, x: p.x, y: p.y })), scale, ox, oy, W, H }),
    },
  };
}
