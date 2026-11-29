// Sound: effects and crowd noise made on the fly, and the recorded read-aloud
// voice.
//
// Effects and the crowd are built from simple tones and hiss (no sound files).
// The voice is a set of recordings in audio/ (see tools/make-voice.py); they
// play through an ordinary <audio> element, the same way a song or a video
// does, so they are heard even when an iPad is on silent.
//
// An iPad only lets a page make sound after a tap. main.js calls unlockAudio()
// on the first tap, and everything here stays quiet until then.

import { S } from './store.js';

const hasWindow = typeof window !== 'undefined';
let ctx = null;
let out = null; // effects
let stands = null; // the crowd
let hiss = null; // two seconds of noise, reused by everything that needs it
let unlocked = false;

function audio() {
  if (!hasWindow) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    limit.connect(ctx.destination);
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(limit);
    stands = ctx.createGain();
    stands.gain.value = 0;
    stands.connect(limit);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) | 0;
      data[i] = (seed / 2147483648) * 0.9;
    }
  }
  if (ctx.state !== 'running' && unlocked) ctx.resume().catch(() => {});
  return ctx;
}

// ---- waking the sound up on the first tap

// Effects would be muted by an iPad's silent mode. Newer iPads let a page say
// what kind of sound it makes; older ones treat the page as "media" for as
// long as an <audio> element is playing, so a silent one is kept looping.
let keepAwake = null;
function silentLoop() {
  const rate = 8000;
  const n = rate / 2;
  const bytes = new Uint8Array(44 + n);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, n, true);
  bytes.fill(128, 44);
  return window.URL.createObjectURL(new window.Blob([bytes], { type: 'audio/wav' }));
}

export function unlockAudio() {
  if (!hasWindow) return;
  const first = !unlocked;
  unlocked = true;
  const a = audio();
  if (a && a.state !== 'running') a.resume().catch(() => {});
  if (!first) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    else if (typeof window.Audio === 'function') {
      keepAwake = new window.Audio(silentLoop());
      keepAwake.loop = true;
      keepAwake.setAttribute('x-webkit-airplay', 'deny');
      const p = keepAwake.play();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) {
    /* not available; sound still works when the iPad is not on silent */
  }
  if (player) {
    try {
      player.src = SILENCE;
      const started = player.play();
      if (started && started.catch) {
        started.catch((e) => {
          if (e && e.name === 'NotAllowedError') unlocked = false;
        });
      }
    } catch (e) {
      unlocked = false;
    }
  }
  setCrowd(crowdWanted);
}

// The game is hidden (another app, the Home Screen): everything goes quiet.
export function sleepAudio(asleep) {
  if (ctx && unlocked) {
    if (asleep) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  }
  if (keepAwake) {
    if (asleep) keepAwake.pause();
    else {
      const p = keepAwake.play();
      if (p && p.catch) p.catch(() => {});
    }
  }
  if (asleep) stopSpeaking();
}

// ---- effects

function tone(type, f0, f1, at, length, peak, { attack = 0.005, dest = out, curve = 'exp' } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  if (f1 !== f0) {
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + length);
    else o.frequency.linearRampToValueAtTime(f1, at + length);
  }
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g);
  g.connect(dest);
  o.start(at);
  o.stop(at + length + 0.02);
}

function rush(at, length, peak, f0, f1, { type = 'lowpass', q = 0.8, dest = out, attack = 0.004 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f0, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), at + length);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(at, (at * 7.3) % 1.7);
  src.stop(at + length + 0.02);
}

const NOTE = (n) => 440 * Math.pow(2, n / 12); // semitones from the A above middle C

// A referee's whistle: two close tones with a fast warble.
function whistle(t, length) {
  for (const f of [2350, 2520]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    wobble.frequency.value = 38;
    depth.gain.value = 60;
    wobble.connect(depth);
    depth.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
    g.gain.setValueAtTime(0.09, t + length - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g);
    g.connect(out);
    o.start(t);
    wobble.start(t);
    o.stop(t + length + 0.02);
    wobble.stop(t + length + 0.02);
  }
  rush(t, length, 0.05, 5000, 5000, { type: 'bandpass', q: 2 });
}

const SOUNDS = {
  tap: (t) => tone('triangle', 700, 980, t, 0.05, 0.1),
  pick: (t) => tone('triangle', 520, 640, t, 0.06, 0.1),
  place: (t) => tone('sine', 420, 620, t, 0.08, 0.12),
  no: (t) => tone('square', 180, 140, t, 0.16, 0.07),
  right: (t) => [0, 4, 7, 12].forEach((n, i) => tone('triangle', NOTE(3 + n), NOTE(3 + n), t + i * 0.06, i === 3 ? 0.3 : 0.14, 0.13)),
  almost: (t) => [3, 0].forEach((n, i) => tone('triangle', NOTE(n - 2), NOTE(n - 2), t + i * 0.14, 0.2, 0.11)),
  missed: (t) => [0, -4].forEach((n, i) => tone('sine', NOTE(n - 7), NOTE(n - 7), t + i * 0.18, 0.3, 0.14)),
  kick: (t) => {
    tone('sine', 170, 55, t, 0.11, 0.5);
    rush(t, 0.05, 0.25, 2600, 500);
  },
  pass: (t) => {
    tone('sine', 150, 70, t, 0.07, 0.28);
    rush(t, 0.03, 0.12, 2000, 600);
  },
  save: (t) => {
    tone('sine', 120, 60, t, 0.12, 0.4);
    rush(t, 0.12, 0.3, 1400, 300);
  },
  post: (t) => {
    tone('triangle', 620, 600, t, 0.35, 0.22);
    tone('sine', 1240, 1200, t, 0.2, 0.08);
  },
  net: (t) => rush(t, 0.5, 0.28, 5000, 900, { type: 'bandpass', q: 0.7 }),
  whistle: (t) => whistle(t, 0.45),
  halftime: (t) => {
    whistle(t, 0.3);
    whistle(t + 0.42, 0.7);
  },
  fulltime: (t) => {
    whistle(t, 0.3);
    whistle(t + 0.42, 0.3);
    whistle(t + 0.84, 1.0);
  },
  // the crowd rising for a goal
  goal: (t) => {
    rush(t, 3.4, 0.75, 500, 1500, { type: 'bandpass', q: 0.5, attack: 0.18, dest: stands_or_out() });
    rush(t + 0.05, 3.0, 0.35, 1500, 3200, { type: 'bandpass', q: 0.8, attack: 0.3, dest: stands_or_out() });
    tone('sawtooth', 190, 260, t, 1.4, 0.05, { attack: 0.3, curve: 'lin' });
  },
  ooh: (t) => {
    rush(t, 1.3, 0.4, 900, 380, { type: 'bandpass', q: 0.8, attack: 0.08, dest: stands_or_out() });
    tone('sawtooth', 240, 150, t, 0.9, 0.03, { attack: 0.1, curve: 'lin' });
  },
  groan: (t) => rush(t, 1.5, 0.35, 420, 200, { type: 'bandpass', q: 0.9, attack: 0.15, dest: stands_or_out() }),
  cheer: (t) => rush(t, 1.6, 0.4, 700, 1300, { type: 'bandpass', q: 0.6, attack: 0.12, dest: stands_or_out() }),
  var: (t) => [0, 0.22, 0.44].forEach((d) => tone('square', 880, 880, t + d, 0.1, 0.06)),
  tick: (t) => tone('square', 1300, 1300, t, 0.03, 0.04),
  coin: (t) => [12, 19].forEach((n, i) => tone('sine', NOTE(n), NOTE(n), t + i * 0.07, 0.18, 0.12)),
  buy: (t) => [7, 12, 19].forEach((n, i) => tone('sine', NOTE(n), NOTE(n), t + i * 0.07, 0.2, 0.13)),
  level: (t) => [0, 5, 7, 12, 17, 19, 24].forEach((n, i) => tone('triangle', NOTE(n - 2), NOTE(n - 2), t + i * 0.09, i === 6 ? 0.8 : 0.18, 0.14)),
  trophy: (t) => [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone('triangle', NOTE(n), NOTE(n), t + i * 0.13, i === 6 ? 0.9 : 0.2, 0.15)),
};
// Crowd effects belong with the effects switch, so they go to the effects channel.
function stands_or_out() {
  return out;
}

export function sfx(name, arg) {
  if (!unlocked || S().settings.sfx === false) return;
  const a = audio();
  if (!a || !SOUNDS[name]) return;
  try {
    SOUNDS[name](a.currentTime + 0.005, arg);
  } catch (e) {
    /* a sound that fails must never stop the game */
  }
}

// ---- the crowd: a steady murmur under a match, louder in a bigger ground

let crowdWanted = 0;
let crowdSrc = null;
let crowdTimer = 0;
let ducked = false;

function crowdLevel() {
  if (!unlocked || S().settings.sfx === false || S().settings.crowd === false) return 0;
  return crowdWanted * (ducked ? 0.3 : 1);
}

// level: 0 is silence; 1 is a full stadium in full voice.
export function setCrowd(level) {
  crowdWanted = level;
  const a = audio();
  if (!a || !unlocked) return;
  const want = crowdLevel();
  if (want > 0 && !crowdSrc) {
    crowdSrc = [];
    for (const [freq, q, gain] of [[420, 0.5, 1], [950, 0.7, 0.55], [2100, 0.9, 0.22]]) {
      const src = a.createBufferSource();
      src.buffer = hiss;
      src.loop = true;
      const filter = a.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = a.createGain();
      g.gain.value = gain;
      src.connect(filter);
      filter.connect(g);
      g.connect(stands);
      src.start(a.currentTime, Math.random() * 1.5);
      crowdSrc.push(src);
    }
    // a crowd is never perfectly even: let it breathe
    crowdTimer = window.setInterval(() => {
      if (!ctx || !stands) return;
      const base = crowdLevel() * 0.16;
      stands.gain.setTargetAtTime(base * (0.75 + Math.random() * 0.5), ctx.currentTime, 0.5);
    }, 700);
  }
  if (stands) stands.gain.setTargetAtTime(want * 0.16, a.currentTime, 0.4);
  if (want <= 0 && crowdSrc && crowdWanted <= 0) {
    const old = crowdSrc;
    crowdSrc = null;
    window.clearInterval(crowdTimer);
    window.setTimeout(() => old.forEach((s) => { try { s.stop(); } catch (e) { /* already stopped */ } }), 900);
  }
}
export const refreshCrowd = () => setCrowd(crowdWanted);

function duck(down) {
  ducked = down;
  if (stands && ctx) stands.gain.setTargetAtTime(crowdLevel() * 0.16, ctx.currentTime, 0.2);
}

// ---- the recorded voice

const player = hasWindow && typeof window.Audio === 'function' ? new window.Audio() : null;
if (player) player.preload = 'auto';
// a moment of silence, used to start the player from inside the first tap
const SILENCE = 'data:audio/mpeg;base64,//MkxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//MkxCMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBV//MkxEYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxGkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxIwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxK8AAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxNIAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxNwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//MkxNwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

let index = null; // { packs: [name], clips: { text: [pack, offset, length] } }
let indexAsked = null;
const packs = new Map(); // pack name -> promise of its bytes
let run = 0; // goes up whenever something new is said or speech is stopped
let settle = null; // ends the line now playing

export const voiceOn = () => !!player && S().settings.voice !== false;

// A recording is found by the words it says.
export const clipKey = (text) => String(text).replace(/\*/g, '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

export function loadVoice() {
  if (!indexAsked) {
    indexAsked = window
      .fetch('audio/index.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        index = data && data.clips ? data : null;
        return index;
      })
      .catch(() => {
        indexAsked = null; // offline for now; ask again next time
        return null;
      });
  }
  return indexAsked;
}
export function resetVoice() {
  index = null;
  indexAsked = null;
  packs.clear();
}
function loadPack(name) {
  if (!packs.has(name)) {
    const asked = window
      .fetch(`audio/${name}.bin`)
      .then((r) => {
        if (!r.ok) throw new Error('no pack');
        return r.arrayBuffer();
      })
      .catch((e) => {
        packs.delete(name);
        throw e;
      });
    packs.set(name, asked);
  }
  return packs.get(name);
}
function clipAddress(bytes, offset, length) {
  const view = new Uint8Array(bytes, offset, length);
  let text = '';
  for (let i = 0; i < view.length; i += 0x2000) text += String.fromCharCode.apply(null, view.subarray(i, i + 0x2000));
  return 'data:audio/mpeg;base64,' + window.btoa(text);
}

// Is there a recording for every one of these lines? Resolves true or false.
export function hasVoice(texts) {
  if (!voiceOn()) return Promise.resolve(false);
  return loadVoice().then((idx) => !!idx && texts.length > 0 && texts.every((t) => idx.clips[clipKey(t)]));
}

// Fetches ahead of time the recordings for these lines, so that the first one
// does not have to wait.
export function prepareVoice(texts) {
  if (!voiceOn()) return;
  loadVoice().then((idx) => {
    if (!idx) return;
    const names = new Set();
    for (const text of texts) {
      const at = idx.clips[clipKey(text)];
      if (at) names.add(idx.packs[at[0]]);
    }
    names.forEach((name) => loadPack(name).catch(() => {}));
  });
}

// Reads lines aloud, one after another. onLine(i) is called as line i starts
// (so the reader can light it up) and onLine(-1) when it is all over.
// Resolves 'spoken' when the last one ends, 'silent' if there is no recording
// or the voice is off, 'stopped' if it was cut short.
export function speak(lines, onLine) {
  const texts = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
  stopSpeaking();
  if (!voiceOn() || !unlocked || !texts.length) return Promise.resolve('silent');
  const mine = ++run;
  return new Promise((resolve) => {
    let done = false;
    let started = false;
    let watchdog = 0;
    let at = 0;
    let clips = [];
    const finish = (value) => {
      if (done) return;
      done = true;
      window.clearTimeout(watchdog);
      if (settle === stop) settle = null;
      if (player.onended === onEnded) {
        player.onended = null;
        player.onerror = null;
        player.onplaying = null;
      }
      if (started) duck(false);
      if (onLine) onLine(-1);
      resolve(value);
    };
    const stop = () => finish('stopped');
    settle = stop;
    const onPlaying = () => {
      // The watchdog only guards the start. Once a clip is really playing it
      // must go, or it would end a long reading a few seconds in.
      window.clearTimeout(watchdog);
      if (!started) {
        started = true;
        duck(true);
      }
    };
    const onEnded = () => {
      if (mine !== run) return finish('stopped');
      window.setTimeout(next, 260);
    };
    const onError = () => finish(mine !== run ? 'stopped' : started ? 'spoken' : 'silent');
    function next() {
      if (mine !== run) return finish('stopped');
      if (at >= clips.length) return finish('spoken');
      if (!started) {
        window.clearTimeout(watchdog);
        watchdog = window.setTimeout(() => finish(mine !== run ? 'stopped' : started ? 'spoken' : 'silent'), 3500);
      }
      if (onLine) onLine(at);
      player.src = clips[at++];
      const p = player.play();
      if (p && p.catch) {
        p.catch((e) => {
          if (mine !== run) return finish('stopped');
          if (!started && e && e.name === 'NotAllowedError') finish('silent');
        });
      }
    }
    watchdog = window.setTimeout(() => finish(mine !== run ? 'stopped' : 'silent'), 12000);
    loadVoice()
      .then((idx) => {
        if (!idx) throw new Error('no index');
        const where = texts.map((text) => idx.clips[clipKey(text)]);
        if (where.some((spot) => !spot)) throw new Error('no clip');
        return Promise.all(where.map((spot) => loadPack(idx.packs[spot[0]]).then((bytes) => clipAddress(bytes, spot[1], spot[2]))));
      })
      .then((ready) => {
        if (done) return;
        if (mine !== run) return finish('stopped');
        clips = ready;
        player.onplaying = onPlaying;
        player.onended = onEnded;
        player.onerror = onError;
        next();
      })
      .catch(() => finish(mine !== run ? 'stopped' : 'silent'));
  });
}

export function stopSpeaking() {
  run++;
  if (settle) settle();
  if (player && !player.paused) {
    try {
      player.pause();
    } catch (e) {
      /* nothing was playing */
    }
  }
}
