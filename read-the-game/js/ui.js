// Small helpers shared by every screen: making elements, icons, club crests
// and jerseys.

import { inlineHtml } from './text.js';

export const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
// Safe for HTML, with *italics* turned into <em>.
export const rich = (s) => inlineHtml(String(s));
export const many = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function shuffle(list, rnd = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];

// A small random number maker that gives the same numbers for the same seed.
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

// ---- colors

export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// The ink that shows up on this color.
export const inkOn = (hex) => (luminance(hex) > 0.42 ? '#10151f' : '#ffffff');
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
}
// Two kits clash when their main colors are too alike to tell apart on grass.
export function clash(a, b) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const d = [16, 8, 0].reduce((n, s) => n + Math.pow(((pa >> s) & 255) - ((pb >> s) & 255), 2), 0);
  return Math.sqrt(d) < 110;
}

// ---- icons

const svg = (body, box = '0 0 24 24') => `<svg class="ico" viewBox="${box}" aria-hidden="true">${body}</svg>`;
const line = (d, w = 2.4) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const ICON = {
  play: svg('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.500 3.640A1 1 0 0 0 7 4.500z"/>'),
  pause: svg('<rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/>'),
  back: svg(line('M14.5 4 6.5 12l8 8', 3)),
  next: svg(line('m9.5 4 8 8-8 8', 3)),
  check: svg(line('m4.5 12.5 5 5 10-11', 3.2)),
  x: svg(line('m6 6 12 12M18 6 6 18', 3.2)),
  lock: svg('<rect x="5" y="10.5" width="14" height="10.5" rx="2.2"/>' + line('M8 10.5V8a4 4 0 0 1 8 0v2.5')),
  sound: svg('<path d="M4 9v6h4l5 4V5L8 9H4z"/>' + line('M16 8.5a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12', 2)),
  book: svg(line('M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500V19.500', 2)),
  ball: svg('<circle cx="12" cy="12" r="9.200" fill="none" stroke="currentColor" stroke-width="2"/><path d="m12 7.600 4 2.900-1.500 4.700h-5L8 10.500z"/>' + line('M12 7.600V3M16 10.500l4.200-1.700M14.500 15.200l2.700 3.800M9.500 15.200l-2.700 3.800M8 10.500 3.800 8.800', 1.6)),
  table: svg(line('M4 6h16M4 12h16M4 18h16', 2.6)),
  trophy: svg('<path d="M7 3h10v5a5 5 0 0 1-10 0V3z"/>' + line('M7 5H4c0 3 1.300 4.500 3.400 5M17 5h3c0 3-1.300 4.500-3.400 5M12 13v4M8.500 20.500h7M10 17h4', 2)),
  shirt: svg('<path d="M8 3 3 6l2 4 2-1v11h10V9l2 1 2-4-5-3c-.5 1.400-1.700 2.200-3 2.200S9.500 4.400 8 3z"/>'),
  stadium: svg(line('M3 10c0-2.200 4-4 9-4s9 1.800 9 4v6c0 2.200-4 4-9 4s-9-1.800-9-4v-6z', 2) + line('M3 10c0 2.200 4 4 9 4s9-1.800 9-4', 2)),
  star: svg('<path d="M12 2.200 14.900 8.600l6.900.7-5.200 4.700 1.500 6.800L12 17.300 5.900 20.800l1.500-6.800L2.200 9.300l6.900-.7z"/>'),
  coin: svg('<circle cx="12" cy="12" r="9" fill="#ffd166" stroke="#a36a00" stroke-width="1.6"/><path d="M12 7v10M9.500 9.500c0-1.200 1.100-2 2.500-2s2.500.8 2.500 2-1.100 1.700-2.500 2-2.500.9-2.500 2.200 1.100 2 2.500 2 2.500-.8 2.500-2" fill="none" stroke="#7a4f00" stroke-width="1.700" stroke-linecap="round"/>'),
  gear: svg('<path d="M12 8.200a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600zm9 3.800-2.100-.7a7 7 0 0 0-.6-1.500l1-2-1.900-1.900-2 1a7 7 0 0 0-1.500-.6L13.200 3h-2.400l-.7 2.100a7 7 0 0 0-1.500.6l-2-1-1.900 1.900 1 2a7 7 0 0 0-.6 1.500L3 10.800v2.400l2.100.7c.1.5.4 1 .6 1.500l-1 2 1.900 1.900 2-1c.5.2 1 .5 1.500.6l.7 2.100h2.400l.7-2.100c.5-.1 1-.4 1.500-.6l2 1 1.900-1.900-1-2c.2-.5.5-1 .6-1.500l2.100-.7z" fill-rule="evenodd"/>'),
  home: svg('<path d="M3 11.500 12 3l9 8.500V21h-6v-6H9v6H3z"/>'),
  redo: svg(line('M5 12a7 7 0 1 1 2.200 5.100M3 10.500 5.200 15l4-2.600', 2.6)),
  eye: svg(line('M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z', 2) + '<circle cx="12" cy="12" r="3"/>'),
  screen: svg('<rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2.200"/>' + line('M9 21h6M12 17v4', 2.2)),
  whistle: svg('<circle cx="9" cy="14" r="5.500"/><path d="M9 8.500h12v4h-7"/>' + line('M8 4v2.500M4.500 5.500 6 7.500', 1.800)),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7z"/>'),
  minus: svg(line('M6 12h12', 3)),
  plus: svg(line('M12 6v12M6 12h12', 3)),
  pen: svg('<path d="m4 20 1-4.500L16.500 4l3.500 3.500L8.500 19z"/>'),
  flag: svg(line('M6 21V4', 2.6) + '<path d="M6 4h11l-2.500 4L17 12H6z"/>'),
  boot: svg('<path d="M4 5h6v7l8 3c1.700.6 3 1.500 3 3v1H4z"/>'),
  glove: svg('<path d="M7 21v-6l-2-3V7.500a1.500 1.500 0 0 1 3 0V5a1.500 1.500 0 0 1 3 0V4.500a1.500 1.500 0 0 1 3 0V6a1.500 1.500 0 0 1 3 0v6l-1.500 4v5z"/>'),
};

// ---- crests and jerseys

const CREST_PATH = {
  shield: 'M6 5h52v33c0 15-12 23-26 29C18 61 6 53 6 38z',
  round: 'M32 5a31 31 0 1 0 .01 0z',
  diamond: 'M32 3 60 36 32 69 4 36z',
  banner: 'M8 5h48v60L32 53 8 65z',
};
const CREST_ORDER = ['shield', 'round', 'diamond', 'banner'];
let crestN = 0;

// A club badge: its shape in the club colors with its three letters.
export function crest(club, size = 56) {
  const shape = club.crest || CREST_ORDER[hash(club.id || club.short || 'x') % CREST_ORDER.length];
  const id = 'cr' + ++crestN;
  const ink = inkOn(club.c1);
  return `<svg class="crest" width="${size}" height="${Math.round(size * 1.125)}" viewBox="0 0 64 72" role="img" aria-label="${esc(club.name || club.short)}">
    <defs><clipPath id="${id}"><path d="${CREST_PATH[shape]}"/></clipPath></defs>
    <path d="${CREST_PATH[shape]}" fill="${club.c1}"/>
    <g clip-path="url(#${id})"><path d="M0 46h64v9H0z" fill="${club.c2}"/><path d="M0 0h64v14H0z" fill="${club.c2}" opacity=".9"/><circle cx="32" cy="7" r="3" fill="${club.c1}"/></g>
    <path d="${CREST_PATH[shape]}" fill="none" stroke="${mix(club.c1, '#000000', 0.45)}" stroke-width="2.500"/>
    <text x="32" y="38" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="${(club.short || '').length > 2 ? 19 : 22}" fill="${ink}" letter-spacing=".5">${esc(club.short || '')}</text>
  </svg>`;
}

const SHIRT = 'M30 10 42 6q8 9 16 0l12 4 24 16-10 18-10-6v54H26V38l-10 6L6 26z';
let shirtN = 0;
export function patternShapes(pattern, c2, w = 100, h = 100) {
  if (pattern === 'stripes') return [14, 38, 62, 86].map((x) => `<rect x="${(x / 100) * w - w * 0.06}" y="0" width="${w * 0.12}" height="${h}" fill="${c2}"/>`).join('');
  if (pattern === 'hoops') return [16, 40, 64, 88].map((y) => `<rect x="0" y="${(y / 100) * h - h * 0.06}" width="${w}" height="${h * 0.12}" fill="${c2}"/>`).join('');
  if (pattern === 'halves') return `<rect x="${w / 2}" y="0" width="${w / 2}" height="${h}" fill="${c2}"/>`;
  if (pattern === 'sash') return `<path d="M0 ${h * 0.1} L${w * 0.22} 0 L${w} ${h * 0.82} L${w * 0.8} ${h} Z" fill="${c2}"/>`;
  return '';
}
// A jersey in a club's colors, with an optional number.
export function jersey(club, size = 90, num = '') {
  const id = 'sh' + ++shirtN;
  const ink = inkOn(club.pattern === 'solid' || !club.pattern ? club.c1 : mix(club.c1, club.c2, 0.5));
  return `<svg class="jersey" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <defs><clipPath id="${id}"><path d="${SHIRT}"/></clipPath></defs>
    <path d="${SHIRT}" fill="${club.c1}"/>
    <g clip-path="url(#${id})">${patternShapes(club.pattern, club.c2)}<path d="M42 6q8 9 16 0l3 1q-11 14-22 0z" fill="${club.c2}"/></g>
    <path d="${SHIRT}" fill="none" stroke="${mix(club.c1, '#000000', 0.5)}" stroke-width="2.500" stroke-linejoin="round"/>
    ${num !== '' ? `<text x="50" y="66" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-size="34" fill="${ink}" stroke="${inkOn(ink)}" stroke-width="1.200" paint-order="stroke">${esc(num)}</text>` : ''}
  </svg>`;
}

// ---- small pieces of screen

// A dialog that covers the screen and resolves with the button that was tapped.
export function ask(host, { title, body = '', yes = 'OK', no = '' }) {
  return new Promise((resolve) => {
    const box = el(`<div class="modal" role="dialog" aria-modal="true"><div class="modal-card">
      <h2>${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ''}
      <div class="modal-row">${no ? `<button class="btn btn-ghost" data-act="no">${esc(no)}</button>` : ''}<button class="btn btn-main" data-act="yes">${esc(yes)}</button></div>
    </div></div>`);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      box.remove();
      resolve(b.dataset.act === 'yes');
    });
    host.appendChild(box);
  });
}

export function toast(host, text, ms = 2600) {
  host.querySelectorAll('.toast').forEach((n) => n.remove());
  const t = el(`<div class="toast" role="status">${esc(text)}</div>`);
  host.appendChild(t);
  window.setTimeout(() => t.remove(), ms);
}

// A button that only works when held down, to keep it for grown-ups.
export function holdButton(button, action, ms = 1500) {
  let timer = 0;
  const start = (e) => {
    e.preventDefault();
    button.classList.add('is-held');
    timer = window.setTimeout(() => {
      button.classList.remove('is-held');
      action();
    }, ms);
  };
  const stop = () => {
    button.classList.remove('is-held');
    window.clearTimeout(timer);
  };
  button.addEventListener('pointerdown', start);
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointerleave', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}
