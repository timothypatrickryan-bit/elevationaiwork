// Starts the game and moves between screens.

import * as first from './screens.js';
import * as more from './screens2.js';
import { S, save, addTime } from './store.js';
import { unlockAudio, sleepAudio, loadVoice, resetVoice, stopSpeaking } from './audio.js';

const screens = { ...first, ...more };
const app = document.getElementById('app');
let current = null;
let shown = '';

// A handle for the automated play-throughs. `?fast=4` runs the action on the
// field four times as fast; nothing else changes.
const fast = Number(new URLSearchParams(window.location.search).get('fast')) || 0;
window.__rtg = { fast, match: null, shoot: null, go: (name, params) => go(name, params), state: S, screen: () => shown };

function go(name, params) {
  if (current && current.leave) current.leave();
  stopSpeaking();
  app.querySelectorAll('.toast, .modal, .wordcard').forEach((n) => n.remove());
  shown = name;
  current = screens[name](app, params || {}, go) || {};
}

// An iPad lets a page make sound only after a tap.
document.addEventListener('touchend', unlockAudio, true);
document.addEventListener('click', unlockAudio, true);
document.addEventListener('visibilitychange', () => sleepAudio(document.hidden));

// Minutes played, for the grown-ups page: time spent reading a brief or in the
// menus. Matches report their own time.
let tick = Date.now();
window.setInterval(() => {
  const now = Date.now();
  const secs = (now - tick) / 1000;
  tick = now;
  if (document.hidden || secs > 30 || ['title', 'grown', 'match', 'brief', ''].includes(shown)) return;
  addTime(secs);
  save();
}, 15000);

// Keep the screen from being dragged or zoomed while playing.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

async function start() {
  try {
    await Promise.all(['400 20px "Atkinson Hyperlegible Next"', '800 24px "Barlow Condensed"', 'italic 800 24px "Barlow Condensed"', '700 24px "Barlow Condensed"'].map((f) => document.fonts.load(f)));
  } catch (e) {
    /* the game works with the device's own typefaces */
  }
  loadVoice();
  go('title');
}
start();

// Offline support, only when the game is served as its own site.
if ('serviceWorker' in navigator && window.top === window.self && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .then(() => navigator.serviceWorker.ready)
      // once the game is running, have the recordings saved for offline use
      .then((registration) => registration.active && registration.active.postMessage({ type: 'save-voice' }))
      .catch(() => {});
  });
  // A new version of the game has taken over. Its recordings may differ, and it
  // has not been asked to save them yet.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    resetVoice();
    const worker = navigator.serviceWorker.controller;
    if (worker) worker.postMessage({ type: 'save-voice' });
  });
}
