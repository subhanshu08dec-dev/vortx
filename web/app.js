/* VORTX: a player for MP3 files kept on the phone.
   The same pages run on the web and inside the Android app. In the app, `Shell` is there: it finds the songs on the
   phone, plays them (also with the screen off) and installs updates. See android/app/src/main/java/app/vortx. */
'use strict';
{
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const time = (s) => { s = Math.max(0, Math.round(s || 0)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const shell = window.Shell || null;
window.__safe = (v) => { const [t, b] = v.split(','), r = document.documentElement.style; r.setProperty('--sat', t + 'px'); r.setProperty('--sab', b + 'px'); if (document.documentElement.dataset.ready) fit(); };
if (shell) window.__safe(shell.safe());
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Icons, drawn for VORTX ---------- */
const line = (d, w = 2.1) => `<svg viewBox="0 0 24 24" class="st" style="stroke-width:${w}">${d}</svg>`, solid = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const I = {
  home: solid('<path fill-rule="evenodd" d="M10.300 3.900a2.600 2.600 0 0 1 3.400 0l6.300 5.500c.7.600 1 1.400 1 2.200v6.200a3.200 3.200 0 0 1-3.200 3.200H6.200A3.200 3.200 0 0 1 3 17.800v-6.200c0-.8.300-1.600 1-2.200zM8 13.700a4 4 0 0 0 8 0 1 1 0 0 0-1-1H9a1 1 0 0 0-1 1z"/>'),
  songs: solid('<path d="M8.400 6.700c0-.9.600-1.700 1.500-1.900l8.200-1.900A1.900 1.900 0 0 1 20.400 4.800v10.700a3.400 3.400 0 1 1-2.300-3.200V8.100l-7.400 1.700v7.900a3.400 3.400 0 1 1-2.300-3.200z"/>'),
  albums: solid('<rect x="2.500" y="4.500" width="13.500" height="15" rx="3"/><path d="M17.800 6.700a5.900 5.900 0 0 1 0 10.600z"/><path d="M17.800 5.100v0" /><path fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" d="M20 4.900a8.300 8.300 0 0 1 0 14.200"/>'),
  lists: `<svg viewBox="0 0 24 24"><g class="st" style="stroke-width:2.600"><path d="M4 6.200h15.500M4 12h8M4 17.800h6"/></g><path d="M14.500 12.300c0-1 1.100-1.600 2-1.100l4.700 2.900c.8.500.8 1.700 0 2.200l-4.700 2.900c-.9.500-2-.1-2-1.100z"/></svg>`,
  search: line('<circle cx="10.500" cy="10.500" r="6.300"/><path d="m15.400 15.400 4.800 4.800"/>', 2.7),
  play: solid('<path d="M6.500 5.300c0-1.600 1.700-2.600 3.100-1.800l10 5.900c1.300.8 1.300 2.700 0 3.500l-10 5.900c-1.400.8-3.100-.2-3.100-1.800z" transform="translate(0 .8)"/>'),
  pause: solid('<rect x="5" y="4" width="5" height="16" rx="1.700"/><rect x="14" y="4" width="5" height="16" rx="1.700"/>'),
  next: solid('<path d="M3.500 7c0-1.300 1.400-2.100 2.500-1.500l8.900 5c1.100.6 1.100 2.300 0 2.900l-8.900 5c-1.100.7-2.500-.1-2.500-1.400z"/><rect x="17.300" y="5" width="3.200" height="14" rx="1.500"/>'),
  prev: solid('<path d="M20.500 7c0-1.300-1.400-2.100-2.500-1.500l-8.900 5c-1.100.6-1.100 2.300 0 2.900l8.900 5c1.100.7 2.500-.1 2.500-1.400z"/><rect x="3.500" y="5" width="3.200" height="14" rx="1.500"/>'),
  shuffle: line('<path d="M3 7h2.700c1.500 0 2.800.7 3.700 1.900l4.200 6.200c.9 1.200 2.200 1.900 3.700 1.900H20M3 17h2.700c1.500 0 2.800-.7 3.700-1.900M13.600 8.900A4.500 4.500 0 0 1 17.300 7H20M17.800 4.300 20.500 7l-2.700 2.700M17.800 14.300l2.700 2.700-2.700 2.700"/>'),
  repeat: line('<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H19M16 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H5M8 21l-3-3 3-3"/>'),
  timer: line('<path d="M19.500 14.500A8 8 0 1 1 9.500 4.500a6.500 6.500 0 0 0 10 10z"/>'),
  down: line('<path d="M12 4v11M7 10.500l5 5 5-5M5 20h14"/>', 2.3),
  queue: line('<path d="M4 6h16M4 12h16M4 18h10"/>', 2.3),
  heart: line('<path d="M12 20S3.700 15.300 3.700 9.500A4.400 4.400 0 0 1 12 7.400a4.400 4.400 0 0 1 8.300 2.100C20.300 15.300 12 20 12 20z"/>'),
  loved: solid('<path d="M12 21S2.700 15.600 2.700 9.400A5.300 5.300 0 0 1 12 6a5.300 5.300 0 0 1 9.300 3.400C21.300 15.600 12 21 12 21z"/>'),
  dots: solid('<circle cx="5.500" cy="12" r="1.700"/><circle cx="12" cy="12" r="1.700"/><circle cx="18.500" cy="12" r="1.700"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>', 2.4), after: line('<path d="M4 6h16M4 11h16M4 17h7M17.500 14.500v6M14.500 17.500h6"/>'), bin: line('<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7"/>'),
  note: solid('<circle cx="8" cy="17" r="3.400"/><path d="M9.200 17V5.500c0-.8.800-1.400 1.600-1.200 3 .7 6.400 2 7.200 5.700.2.900-.9 1.400-1.500.8-1.200-1.300-3-2-5-2.200V17z"/>'), clock: line('<circle cx="12" cy="12" r="8.300"/><path d="M12 7.300V12l3 2"/>'), glass: line('<circle cx="12" cy="12" r="8.300"/><path d="M7.300 10.200a5.200 5.200 0 0 1 4-3.200"/>'),
};
const BEAT = '<span class="beat"><s></s><s></s><s></s></span>';
const MARK = '<svg class="mark" viewBox="90 90 844 844" aria-hidden="true"><g transform="rotate(-6 512 512)"><path fill="currentColor" d="M226 166C286 128 364 150 392 218L468 402C484 442 540 442 556 402L632 218C660 150 738 128 798 166C850 200 866 262 842 320L654 768C602 892 422 892 370 768L182 320C158 262 174 200 226 166Z"/><path class="eyes" fill="#0b0b0e" d="M384 578L486 612C486 664 456 690 426 680C394 668 378 628 384 578ZM640 578L538 612C538 664 568 690 598 680C630 668 646 628 640 578Z"/></g></svg>';
$('m-next').innerHTML = $('p-next').innerHTML = I.next; $('p-prev').innerHTML = I.prev; $('p-timer').innerHTML = I.timer; $('p-shuffle').innerHTML = I.shuffle; $('p-queue').innerHTML = I.queue;

/* ---------- Springs: exact at any frame rate, and may be interrupted at any moment ---------- */
class Spring {
  constructor(v, k, c) { this.v = this.to = v; this.s = 0; this.set(k, c); }
  set(k, c) { this.w = Math.sqrt(k); this.z = Math.min(.999, c / (2 * this.w)); }
  jump(v) { this.v = this.to = v; this.s = 0; }
  step(dt) {
    if (this.v === this.to && !this.s) return false;
    const { w, z } = this, x = this.v - this.to, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), b = (this.s + z * w * x) / wd;
    this.v = this.to + e * (x * c + b * s); this.s = e * ((b * wd - z * w * x) * c - (x * wd + z * w * b) * s);
    if (Math.abs(this.v - this.to) < this.eps && Math.abs(this.s) < this.eps * 12) { this.v = this.to; this.s = 0; }
    return true;
  }
}
Spring.prototype.eps = .02;
const springs = [], spring = (v, k, c, eps) => { const s = new Spring(v, k, c); if (eps) s.eps = eps; springs.push(s); return s; };
let running = 0, last = 0;
const wake = () => { if (!running) { last = 0; running = requestAnimationFrame(tick); } };
/* A phone that cannot keep up gets one hint, once. */
let paced = 0, slow = 0;
function pace(dt) { if (saved.hinted || saved.light) return; paced++; if (dt > .034) slow++; if (paced < 240) return; if (slow / paced > .5) { saved.hinted = true; save(); toast('Not smooth? Try Light glass in the ⋯ menu'); } paced = slow = 0; }
function tick(now) {
  const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
  pace(dt);
  let busy = false;
  for (const s of springs) { if (calm.matches) { if (s.v !== s.to) { s.jump(s.to); busy = true; } } else if (s.step(dt)) busy = true; }
  drawDock(); drawPlayer();
  if (holdUntil && now > holdUntil && finger < 0) { holdUntil = 0; up.to = 0; busy = true; }
  running = busy || holdUntil ? requestAnimationFrame(tick) : 0;
}

/* ---------- What the app remembers ---------- */
const KEY = 'lilt.v1';
const saved = Object.assign({ favs: [], lists: [], plays: {}, last: null, shuffle: false, repeat: 0, samples: true, light: false, fps: false, sort: 'title', hide: [] }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* The app works without it. */ } };
const DB = {
  open() { return this.job ||= new Promise((ok, no) => { const r = indexedDB.open('lilt', 1); r.onupgradeneeded = () => { for (const s of ['songs', 'files', 'art']) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(store, mode, f) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction(store, mode), r = f(...[].concat(store).map((s) => t.objectStore(s))); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); },
};

/* ---------- Library ---------- */
const songs = new Map(), art = new Map(), loose = new Map();
let albums = new Map(), all = [];
const SAMPLES = [
  ['tide', 'Low Tide, High Noon', 'Noor & the Lanterns', 'Coastal pop', 2025, [['first-light-swim', 'First Light Swim', 58.4], ['salt-on-the-dashboard', 'Salt on the Dashboard', 59.9], ['harbour-lights-out', 'Harbour Lights Out', 54.4]]],
  ['umbrella', 'Umbrella Season', 'Kavya Rainwala', 'Monsoon folk', 2024, [['umbrella-season', 'Umbrella Season', 55.2], ['tin-roof-letters', 'Tin Roof Letters', 53.5]]],
  ['leaves', 'Glasshouse', 'Fernhall Club', 'Garden house', 2026, [['leaf-by-leaf', 'Leaf by Leaf', 58.1], ['greenhouse-static', 'Greenhouse Static', 56.3]]],
  ['ferry', 'Night Ferry', 'Ilo Martel', 'Night drive', 2023, [['last-boat-home', 'Last Boat Home', 56.9], ['neon-on-water', 'Neon on Water', 55.4]]],
  ['dunes', 'Saffron Hours', 'The Slow Parade', 'Desert jazz', 2022, [['long-shadow-waltz', 'Long Shadow Waltz', 52.1], ['caravan-of-one', 'Caravan of One', 55.8]]],
  ['bloom', 'Petal Machine', 'Juno Wavelet', 'Bedroom electronica', 2026, [['petal-machine', 'Petal Machine', 54.4]]],
];
if (!shell) SAMPLES.forEach(([k, album, artist, genre, year, list], a) => {
  art.set(k, { full: `covers/${k}.jpg`, thumb: `covers/${k}-s.jpg` });
  list.forEach(([f, title, dur], i) => songs.set('s-' + f, { id: 's-' + f, title, artist, album, genre, year, track: i + 1, disc: 1, dur, kbps: 112, ak: k, src: `songs/${f}.mp3`, sample: true, added: 1000 - a * 10 - i }));
});
const isFav = (id) => saved.favs.includes(id), plays = (s) => saved.plays[s.id] || 0;
const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
function index() {
  const own = [...songs.values()].some((s) => !s.sample);
  all = [...songs.values()].filter((s) => shell ? !saved.hide.includes(s.id) : !s.sample || saved.samples || !own);
  albums = new Map();
  for (const s of all) { let a = albums.get(s.ak); if (!a) albums.set(s.ak, a = { key: s.ak, title: s.album || s.title, artist: s.albumArtist || s.artist, year: s.year, genre: s.genre, songs: [], added: 0 }); a.songs.push(s); a.added = Math.max(a.added, s.added); }
  for (const a of albums.values()) { a.songs.sort((x, y) => x.disc - y.disc || x.track - y.track || byTitle(x, y)); if (!a.songs.every((s) => (s.albumArtist || s.artist) === a.artist)) a.artist = 'Various artists'; }
}
/* A cover for songs that have none, drawn from the name so it is always the same. */
function madeUp(name) {
  let h = 7; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const c = document.createElement('canvas'), g = c.getContext('2d'), hue = h % 360; c.width = c.height = 480;
  const r = (n) => ((h >>> n) % 97) / 97, bg = g.createLinearGradient(0, 0, 480, 480); bg.addColorStop(0, `hsl(${hue} 68% 60%)`); bg.addColorStop(1, `hsl(${(hue + 48) % 360} 70% 30%)`); g.fillStyle = bg; g.fillRect(0, 0, 480, 480);
  for (let i = 7; i > 0; i--) { g.fillStyle = `hsl(${(hue + i * 13) % 360} 74% ${28 + i * 7}% / .5)`; g.beginPath(); g.arc(120 + r(3) * 240, 200 + r(9) * 160, i * 46, 0, 7); g.fill(); }
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', .86));
}
const pic = (k, big) => { const a = art.get(k); return a ? big ? a.full || a.thumb : a.thumb : 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; };

/* ---------- Colours taken from a cover ---------- */
const lab = (r, g, b) => { const f = (c) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; r = f(r); g = f(g); b = f(b); const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
const lch = (l, c, h) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;
async function colours(k) {
  const a = art.get(k); if (!a) return { deep: '#2a1620', ink: '#fff1ec', tint: '#ff9d8a', mid: '#8a4a55' };
  return a.pal ||= (async () => {
    const im = new Image(); im.src = a.thumb; try { await im.decode(); } catch { return { deep: '#24242b', ink: '#fff', tint: '#d9d9e4', mid: '#555' }; }
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 24; g.drawImage(im, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data, bins = Array.from({ length: 18 }, () => [0, 0, 0, 0]), low = [0, 0, 0];
    for (let i = 0; i < 576; i++) {
      const [L, A, B] = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), C = Math.hypot(A, B), n = bins[((Math.atan2(B, A) / Math.PI + 1) * 9 | 0) % 18], w = C * (L > .22 && L < .93 ? 1 : .25);
      n[0] += w; n[1] += A * w; n[2] += B * w; n[3] += C * w;
      if (i > 335) { low[0] += L / 240; low[1] += A / 240; low[2] += B / 240; }
    }
    const top = bins.reduce((x, y) => y[0] > x[0] ? y : x), hue = (Math.atan2(top[2], top[1]) * 180 / Math.PI + 360) % 360, C = top[0] ? top[3] / top[0] : 0, grey = top[0] < 6;
    const lowC = Math.hypot(low[1], low[2]), dh = lowC > .03 ? (Math.atan2(low[2], low[1]) * 180 / Math.PI + 360) % 360 : hue, soft = grey ? .012 : 1;
    return { deep: lch(clamp(low[0] * .52, .2, .31), Math.min(.085, Math.max(lowC * .85, .035)) * soft, dh), mid: lch(.5, Math.min(.15, C) * soft, hue), tint: lch(.81, clamp(C * .95, .07, .155) * soft, hue), ink: lch(.955, .03 * soft, hue) };
  })();
}

/* ---------- Pieces of the pages ---------- */
const img = (k, big, extra = '') => `<img alt="" src="${esc(pic(k, big))}" decoding="async" draggable="false" ${extra}>`;
const row = (s, from, o = {}) => `<div class="row" role="button" tabindex="0" data-song="${esc(s.id)}" data-from="${esc(from)}">${o.num != null ? `<span class="num"><i style="font-style:normal">${o.num}</i>${BEAT}</span>` : `<span class="art">${img(s.ak)}${BEAT}</span>`}<div class="txt"><b class="cut">${esc(s.title)}</b>${o.num != null && !o.who ? '' : `<span class="cut">${esc(s.artist)}</span>`}</div>${o.time ? `<span class="time">${time(s.dur)}</span>` : ''}${o.plain ? '' : `<button class="dots" data-act="song-menu" data-id="${esc(s.id)}" aria-label="Options for ${esc(s.title)}">${I.dots}</button>`}</div>`;
const card = (a) => `<button class="card" data-go="album-${esc(a.key)}">${img(a.key, 0)}<b class="cut">${esc(a.title)}</b><span class="cut">${esc(a.artist)}</span></button>`;
const head = (t, m = '') => `<div class="head">${m}<h1>${t}</h1></div>`;
const LISTS = {
  favs: ['Favourites', () => saved.favs.map((i) => songs.get(i)).filter((s) => s && all.includes(s)), I.loved, 'oklch(.55 .19 12)'],
  recent: ['Recently added', () => [...all].sort((a, b) => b.added - a.added).slice(0, 100), I.clock, 'oklch(.52 .13 235)'],
  most: ['Most played', () => all.filter(plays).sort((a, b) => plays(b) - plays(a)).slice(0, 50), I.note, 'oklch(.56 .14 150)'],
};
const genreId = (g) => 'genre-' + encodeURIComponent(g).replace(/[^\w]/g, '');
function group(id) {
  if (id === 'all') return { title: 'Songs', songs: sorted() };
  if (id.startsWith('album-')) { const a = albums.get(id.slice(6)); return a && { ...a, art: a.key }; }
  if (id.startsWith('genre-')) { const l = all.filter((s) => genreId(s.genre || 'Other') === id); return l.length ? { title: l[0].genre || 'Other', songs: l, art: l[0].ak } : null; }
  if (id.startsWith('list-')) { const k = id.slice(5), l = LISTS[k]; if (l) return { title: l[0], songs: l[1](), list: k }; const u = saved.lists.find((x) => x.id === k); return u && { title: u.name, songs: u.ids.map((i) => songs.get(i)).filter(Boolean), list: k, own: u }; }
  if (id === 'found') return { title: 'Search', songs: found };
  return null;
}
const sorted = () => { const l = [...all]; return saved.sort === 'artist' ? l.sort((a, b) => a.artist.localeCompare(b.artist) || byTitle(a, b)) : saved.sort === 'new' ? l.sort((a, b) => b.added - a.added) : l.sort(byTitle); };
/* The first start, and a phone without songs. */
const welcome = (title) => (title ? head(title) : '') + `<div class="hello">${MARK}` + (!shell || access === 'yes'
  ? `<h1>${scanning ? 'Looking for your songs' : 'No songs found yet'}</h1><p>${scanning ? 'This takes a moment the first time.' : 'Copy MP3 files to the Music or Download folder on this phone. They show up here by themselves.'}</p>${scanning ? '' : '<button class="pill fill" data-act="add">Look again</button>'}`
  : `<h1>Your songs, in glass</h1><p>VORTX plays the music that is already on this phone. Nothing is uploaded, and it works without internet.</p><button class="pill fill" data-act="allow">Show my songs</button>`) + '</div>';
const hero = () => { const now = cur() || all[0]; return `<button class="hero" data-song="${esc(now.id)}" data-from="album-${esc(now.ak)}" data-open="1">${img(now.ak, 1)}<div class="in"><div><span>${!sound.paused ? 'Playing now' : saved.last?.t > 1 ? 'Pick up where you left off' : 'Start here'}</span><b class="cut">${esc(now.title)}</b><span class="cut">${esc(now.artist)}</span></div><i>${sound.paused ? I.play : I.pause}</i></div></button>`; };
const heroNow = () => { const h = $('home').querySelector('.hero'); if (h) h.outerHTML = hero(); };
const draw = {
  home() {
    if (!all.length) return welcome();
    const fresh = [...albums.values()].sort((a, b) => b.added - a.added);
    const loved = [...all].sort((a, b) => plays(b) - plays(a) || (a.id > b.id ? 1 : -1)).slice(0, 12), cols = []; for (let i = 0; i < loved.length; i += 3) cols.push(loved.slice(i, i + 3));
    const sample = all.every((s) => s.sample);
    return `<div class="head"><h1 class="name" aria-label="VORTX">${MARK}<span>ORTX</span></h1></div>` + news() + hero()
      + `<h2>New in your library</h2><div class="shelf">${fresh.slice(0, 14).map(card).join('')}</div><h2>On repeat</h2><div class="shelf">${cols.map((c) => `<div class="col">${c.map((s) => row(s, 'list-most-all')).join('')}</div>`).join('')}</div>`
      + `<h2>More to hear</h2><div class="grid">${fresh.slice().reverse().slice(0, 6).map(card).join('')}</div>` + (sample ? `<div class="note">These twelve songs are samples made for VORTX.<br><button data-act="add">Add your own MP3s</button></div>` : '');
  },
  songs() {
    if (!all.length) return welcome('Songs');
    const l = sorted(), b = (k, t) => `<button data-sort="${k}" aria-pressed="${saved.sort === k}">${t}</button>`;
    return head('Songs') + `<div class="pair"><button class="pill fill" data-play="all">${I.play}Play</button><button class="pill" data-mix="all">${I.shuffle}Shuffle</button></div><div class="sorts">${b('title', 'Title')}${b('artist', 'Artist')}${b('new', 'Newest')}</div><div class="rows">${l.map((s) => row(s, 'all')).join('')}</div><div class="note">${many(l.length, 'song')}, ${Math.round(l.reduce((n, s) => n + (s.dur || 0), 0) / 60)} minutes</div>`;
  },
  albums: () => !albums.size ? welcome('Albums') : head('Albums') + `<div class="grid">${[...albums.values()].sort((a, b) => a.title.localeCompare(b.title)).map(card).join('')}</div>`,
  lists() {
    const item = (id, name, n, inner, c) => `<div class="row" role="button" tabindex="0" data-go="list-${id}"><span class="art"><span class="listart" style="--c:${c}">${inner}</span></span><div class="txt"><b class="cut">${esc(name)}</b><span>${many(n, 'song')}</span></div></div>`;
    return head('Playlists') + `<div class="rows"><div class="row" role="button" tabindex="0" data-act="new-list"><span class="art"><span class="listart">${I.plus}</span></span><div class="txt"><b>New playlist</b></div></div>${Object.entries(LISTS).map(([k, l]) => item(k, l[0], l[1]().length, l[2], l[3])).join('')}${saved.lists.map((u) => { const f = songs.get(u.ids[0]); return item(u.id, u.name, u.ids.length, f ? img(f.ak) : I.lists, '#ffffff1c'); }).join('')}</div>`;
  },
  search() {
    const t = $('q').value.trim().toLowerCase();
    if (!t) {
      const g = new Map(); for (const s of all) if (!g.has(s.genre || 'Other')) g.set(s.genre || 'Other', s);
      const artists = [...new Set(all.map((s) => s.artist))].sort().slice(0, 40);
      queueMicrotask(() => document.querySelectorAll('.tile').forEach(async (e) => e.style.setProperty('--c', (await colours(e.dataset.k)).mid)));
      return head('Search') + `<div class="tiles">${[...g].slice(0, 40).map(([n, s]) => `<button class="tile" data-k="${esc(s.ak)}" data-go="${esc(genreId(n))}">${img(s.ak)}<b>${esc(n)}</b></button>`).join('')}</div><h2>Artists</h2><div class="rows">${artists.map((a) => { const s = all.find((x) => x.artist === a); return `<div class="row" role="button" tabindex="0" data-find="${esc(a)}"><span class="art">${img(s.ak, 0, 'style="border-radius:50%"')}</span><div class="txt"><b class="cut">${esc(a)}</b><span>${many(all.filter((x) => x.artist === a).length, 'song')}</span></div></div>`; }).join('')}</div>`;
    }
    const words = t.split(/\s+/); found = all.filter((s) => { const h = `${s.title} ${s.artist} ${s.album} ${s.genre}`.toLowerCase(); return words.every((w) => h.includes(w)); }).sort((a, b) => b.title.toLowerCase().startsWith(t) - a.title.toLowerCase().startsWith(t) || byTitle(a, b)).slice(0, 200);
    const al = [...albums.values()].filter((a) => words.every((w) => `${a.title} ${a.artist}`.toLowerCase().includes(w)));
    return head('Search') + (found.length ? (al.length ? `<div class="shelf" style="margin-bottom:12px">${al.slice(0, 12).map(card).join('')}</div>` : '') + `<div class="rows">${found.map((s) => row(s, 'found')).join('')}</div>` : `<div class="empty"><b>Nothing matches “${esc($('q').value.trim())}”</b>Try part of a title, an artist or an album.</div>`);
  },
};
let found = [];

/* ---------- Moving between pages ---------- */
const TABS = [['home', 'Home', I.home], ['songs', 'Songs', I.songs], ['albums', 'Albums', I.albums], ['lists', 'Playlists', I.lists], ['search', 'Search', I.search]];
let tab = 0, page = '', small = false, trail = ['home'];
const view = () => $(page ? 'page' : TABS[tab][0]);
const stale = new Set(TABS.map((t) => t[0]));
function render(name) { const v = $(name), y = v.scrollTop; v.innerHTML = draw[name](); v.scrollTop = y; stale.delete(name); mark(v); }
function refresh() { index(); TABS.forEach((t) => stale.add(t[0])); render(TABS[tab][0]); if (page) group(page) ? openPage(page, true) : back(); }
function showTab(i) {
  const was = view(); page = ''; tab = i; small = false;
  if (stale.has(TABS[i][0]) || i < 1 || i === 3) render(TABS[i][0]);
  for (const v of document.querySelectorAll('.view')) v.hidden = v !== view();
  if (view() !== was && !calm.matches) view().animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
  cells(); crown(); layout(); topFade();
}
let source = null;
async function openPage(id, quiet) {
  const g = group(id); if (!g) return go(TABS[tab][0]);
  const p = $('page'), c = await colours(g.art || g.songs[0]?.ak), y = quiet ? p.scrollTop : 0, isAlbum = id.startsWith('album-');
  page = id; for (const [k, v] of [['pd', c.deep], ['pi', c.ink], ['pt', c.tint]]) p.style.setProperty('--' + k, v);
  const rate = g.songs[0]?.kbps, about = [isAlbum && g.genre, isAlbum && g.year, isAlbum && rate && `${g.songs[0].fmt || 'MP3'} ${rate} kbps`].filter(Boolean).join(' · ');
  const allIn = g.songs.length && g.songs.every((s) => isFav(s.id)), more = isAlbum ? [...albums.values()].filter((a) => a.key !== g.key).sort((a, b) => (b.artist === g.artist) - (a.artist === g.artist)).slice(0, 10) : [];
  p.innerHTML = (g.songs.length ? `<div class="cover">${img(g.art || g.songs[0].ak, 1)}</div>` : `<div style="height:${130}px"></div>`) + `<div class="info" ${g.songs.length ? '' : 'style="margin-top:0!important"'}><h1>${esc(g.title)}</h1>${g.artist ? `<div class="by">${esc(g.artist)}</div>` : ''}<div class="sub">${esc(about || many(g.songs.length, 'song'))}</div>`
    + (g.songs.length ? `<div class="acts"><button class="ring" data-act="fav-all" aria-label="Add all to favourites">${allIn ? I.loved : I.heart}</button><button class="ring" data-act="queue-all" aria-label="Play after the current songs">${I.after}</button><span class="gap"></span><button class="ring" data-mix="${esc(id)}" aria-label="Shuffle">${I.shuffle}</button><button class="big" data-play="${esc(id)}" aria-label="Play">${I.play}</button></div>` : '') + '</div>'
    + (g.songs.length ? `<div class="rows">${g.songs.map((s, i) => row(s, id, isAlbum ? { num: s.track || i + 1, time: 1, who: g.artist === 'Various artists' } : { time: 1 })).join('')}</div><div class="foot sub">${many(g.songs.length, 'song')}, ${length(g.songs)}</div>` : `<div class="empty"><b>No songs here yet</b>${g.list === 'favs' ? 'Tap the heart on a song you love.' : g.list === 'most' ? 'Play a few songs and they show up here.' : 'Open the menu next to any song and choose “Add to a playlist”.'}</div>`)
    + (more.length ? `<h2>More albums</h2><div class="shelf">${more.map(card).join('')}</div>` : '');
  for (const v of document.querySelectorAll('.view')) v.hidden = v !== p;
  p.scrollTop = y; mark(p); crown(); topFade();
  if (!quiet) { small = true; layout(); fly(p); }
}
const length = (l) => { const m = Math.round(l.reduce((n, s) => n + (s.dur || 0), 0) / 60); return m > 59 ? `${m / 60 | 0} hr ${m % 60} min` : many(Math.max(1, m), 'minute'); };
/* The cover you tapped grows into the page. */
function fly(p) {
  const el = p.querySelector('.cover'), from = source; source = null;
  if (calm.matches) return;
  p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  if (from && el) { const b = el.getBoundingClientRect(), s = from.width / b.width, cut = Math.max(0, (b.height - from.height / s) / 2); el.animate([{ transform: `translate(${from.left}px,${from.top - cut * s}px) scale(${s})`, clipPath: `inset(${cut}px 0 round ${12 / s}px)`, transformOrigin: '0 0' }, { transform: 'none', clipPath: 'inset(0 round 0px)', transformOrigin: '0 0' }], { duration: 430, easing: 'cubic-bezier(.22,1.04,.3,1)' }); }
  [...p.children].slice(1).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: Math.min(i, 4) * 40, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
}
const crown = () => { $('c-back').classList.toggle('off', !page); $('c-add').classList.toggle('off', !!page || !!shell); };
function go(name, keep) {
  const t = TABS.findIndex((x) => x[0] === name);
  if (t >= 0 || keep) { try { history.replaceState(null, '', '#' + name); } catch { /* stays in the page */ } trail = [name]; route(name); }
  else if (location.hash.slice(1) !== name) location.hash = name; else route(name);
}
function back() { if (trail.length > 1) history.back(); else go(TABS[tab][0]); }
function route(name) {
  if (name === 'player') { openPlayer(); return; }
  if (sheet) { sheet.to = 0; wake(); }
  const t = TABS.findIndex((x) => x[0] === name);
  if (t >= 0) { if (t !== tab || page || $(name).hidden || stale.has(name)) showTab(t); }
  else if (name !== page) void openPage(name);
}
addEventListener('hashchange', () => { const n = decodeURIComponent(location.hash.slice(1)) || 'home'; if (n === trail[trail.length - 2]) trail.pop(); else if (n !== trail[trail.length - 1]) trail.push(n); route(n); });

/* ---------- Glass: the dock ---------- */
const H = 62, h = 52, GAP = 8, LW = 90, LH = 86;
const G = { tabs: new Glass.Pill($('tabs'), H), side: new Glass.Pill($('side'), h), mini: new Glass.Pill($('mini'), h) };
for (const id of ['c-back', 'c-add', 'c-more']) new Glass.Pill($(id), 44, { curve: '0.05 .19 .32 .42 .5 .56' }).size(44, 44);
const lensGlass = new Glass.Lens($('lens'), LW, LH), beadGlass = new Glass.Lens($('bead'), 52, 34, { depth: 11, power: 13, split: .2 });
let W = 0, X = 0;
const tw = spring(0, 380, 34), th = spring(H, 420, 36), ink = spring(1, 380, 34, .004), sx = spring(0, 380, 33), sw = spring(h, 360, 33), sa = spring(0, 520, 42, .004), mx = spring(0, 400, 33), my = spring(H + GAP, 360, 32), mw = spring(0, 400, 33), ma = spring(1, 380, 34, .004);
const lx = spring(0, 620, 40), up = spring(0, 520, 27, .004), gone = spring(0, 380, 36, .002);
let holdUntil = 0, finger = -1;
const centre = (i) => 5 + (i + .5) * (W - 10) / 5, nearest = (x) => clamp(Math.floor((x - 5) / ((W - 10) / 5)), 0, 4);
$('ink').lastElementChild.innerHTML = $('zoom').firstElementChild.innerHTML = TABS.map((t) => `<div>${t[2]}<span>${t[1]}</span></div>`).join('');
$('hit').innerHTML = TABS.map((t, i) => `<button role="tab" aria-label="${t[1]}" data-tab="${i}"></button>`).join('');
function cells() { [...$('ink').lastElementChild.children].forEach((c, i) => c.classList.toggle('on', i === tab)); [...$('hit').children].forEach((c, i) => c.setAttribute('aria-selected', i === tab)); $('solo').innerHTML = TABS[tab === 4 ? lastTab : tab][2]; if (tab !== 4) lastTab = tab; }
let lastTab = 0;
const mode = () => small ? 'small' : tab === 4 && !page ? 'search' : 'full';
function layout(now) {
  const m = mode(), has = !!cur(), full = m === 'full';
  const aim = [[tw, full ? W : h], [th, full ? H : h], [ink, full ? 1 : 0], [sx, m === 'search' ? h + GAP : W - h - (full ? 5 : 0)], [sw, m === 'search' ? W - h - GAP : h], [sa, full ? 0 : 1], [mx, m === 'small' ? h + GAP : 0], [my, full ? H + GAP : m === 'search' ? h + GAP : 0], [mw, m === 'small' ? W - (h + GAP) * 2 : W], [ma, has ? 1 : 0]];
  if (full) lx.to = finger < 0 ? centre(tab) : lx.to; else up.to = 0;
  for (const [s, v] of aim) now ? s.jump(v) : s.to = v;
  if (now) lx.jump(centre(tab));
  $('hit').style.display = full ? '' : 'none'; $('solo').style.pointerEvents = full ? 'none' : ''; $('solo').tabIndex = full ? -1 : 0; $('side').style.pointerEvents = full ? 'none' : ''; $('q').tabIndex = m === 'search' ? 0 : -1; $('q').style.pointerEvents = m === 'search' ? '' : 'none'; $('q').disabled = m !== 'search';
  if (now) { drawDock(); drawPlayer(); } else wake();
}
const px = (v) => Math.round(v * devicePixelRatio) / devicePixelRatio;
const show = (el, a) => { const v = a > .012 ? 'visible' : 'hidden'; if (el.style.visibility !== v) el.style.visibility = v; if (el.dataset.a !== a.toFixed(2)) { el.dataset.a = a.toFixed(2); el.style.opacity = a > .995 ? '' : a.toFixed(3); } };
const at = (el, x, y, more = '') => { const t = `translate3d(${px(x)}px,${px(y)}px,0)${more}`; if (el.dataset.t !== t) el.style.transform = el.dataset.t = t; };
let holed = false;
function drawDock() {
  const u = clamp(up.v, 0, 1.12), t = clamp(u, 0, 1), down = gone.v * 150, i = clamp(ink.v, 0, 1), lean = ((lx.v - W / 2) / W) * 8 * t;
  G.tabs.size(clamp(tw.v, h, W + 6), th.v); at($('tabs'), lean, down);
  at($('ink'), lean, down - Math.min(0, th.v - H)); show($('ink'), smooth(.45, 1, i));
  at($('hit'), 0, 0); show($('solo'), 1 - smooth(0, .55, i)); at($('solo'), 0, down);
  G.side.size(Math.max(h, sw.v), h); at($('side'), sx.v, down); show($('side'), clamp(sa.v, 0, 1));
  $('q').style.opacity = $('clear').style.opacity = smooth(150, 250, sw.v);
  G.mini.size(Math.max(120, mw.v), h); at($('mini'), mx.v, -my.v + (gone.v > .5 ? 0 : 0)); show($('mini'), clamp(ma.v, 0, 1) * (1 - smooth(.06, .2, gone.v)));
  const nx = smooth(W - 90, W - 20, mw.v), n = $('m-next'); n.style.opacity = nx; n.style.width = nx * 44 + 'px';
  const speed = clamp(Math.abs(lx.s) / 5200, 0, .13) * t;
  at($('frost'), lx.v - 34 + lean, down, ` scale(${(1 + speed).toFixed(3)},${(1 - speed * .6).toFixed(3)})`); show($('frost'), clamp(1 - t * 1.6, 0, 1) * smooth(.55, 1, i));
  const s = mix(.68, 1, u), a = s * (1 + speed), b = s * (1 - speed * .7), z = mix(1, 1.16, t), cx = lx.v + lean, on = u > .02 && i > .4;
  lensGlass.lift(on ? u : 0);
  if (on) {
    const place = ` scale(${a.toFixed(4)},${b.toFixed(4)})`, y = down;
    at($('lens'), cx - LW / 2, y, place); at($('zoom'), cx - LW / 2, y, place);
    $('zoom').style.visibility = 'visible';
    const c = $('zoom').firstElementChild; c.style.width = W - 10 + 'px'; c.style.transformOrigin = `${lx.v - 5}px 31px`; c.style.transform = `translateX(${LW / 2 - lx.v + 5}px) scale(${(z / a).toFixed(4)},${(z / b).toFixed(4)})`;
    /* What the lens covers is cut out of the normal row, so no icon shows twice. */
    const rx = LW / 2 * a, ry = LH / 2 * b, q = Math.min(rx, ry), l = lx.v - rx, r = lx.v + rx, o = 31 - ry, e = 31 + ry;
    $('ink').style.clipPath = `path(evenodd,"M-20 -20H${W + 20}V82H-20ZM${(l + q).toFixed(1)} ${o.toFixed(1)}H${(r - q).toFixed(1)}A${q} ${ry} 0 0 1 ${(r - q).toFixed(1)} ${e.toFixed(1)}H${(l + q).toFixed(1)}A${q} ${ry} 0 0 1 ${(l + q).toFixed(1)} ${o.toFixed(1)}Z")`; holed = true;
    $('glow').style.opacity = t;
  } else if (holed) { holed = false; $('ink').style.clipPath = ''; $('zoom').style.visibility = 'hidden'; $('glow').style.opacity = 0; }
}
const tickle = (n) => { if (shell) { shell.tick(); return; } try { navigator.vibrate?.(n); } catch { /* no motor */ } };
{ /* Holding and dragging the lens. */
  const hit = $('hit'); let x0 = 0, grab = 0, moved = false, over = 0;
  const where = (e) => e.clientX - X, light = (e) => { $('glow').style.setProperty('--gx', where(e) + 'px'); $('glow').style.setProperty('--gy', e.clientY - hit.getBoundingClientRect().top + 'px'); };
  hit.addEventListener('pointerdown', (e) => { if (finger >= 0 || e.button) return; finger = e.pointerId; hit.setPointerCapture(finger); x0 = where(e); moved = false; over = tab; light(e); grab = Math.abs(x0 - lx.v) < 44 ? lx.v - x0 : 0; lx.set(620, 40); if (!grab) lx.to = centre(nearest(x0)); up.to = 1; wake(); });
  hit.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return; light(e); const x = where(e);
    if (!moved && Math.abs(x - x0) > 5) { moved = true; lx.set(1500, 68); }
    if (!moved) return;
    const want = x + grab, lo = centre(0), hi = centre(4), past = Math.max(lo - want, want - hi, 0); lx.to = clamp(want, lo, hi) + (want < lo ? -1 : 1) * 24 * (1 - Math.exp(-past / 60));
    const n = nearest(lx.to); if (n !== over) { over = n; tickle(8); } wake();
  });
  const end = (e) => {
    if (e.pointerId !== finger) return; finger = -1; lx.set(620, 40); holdUntil = performance.now() + (moved ? 40 : 230);
    const i = e.type === 'pointercancel' ? tab : nearest(moved ? lx.to : where(e)); lx.to = centre(i);
    if (i === tab && !page) { view().scrollTo({ top: 0, behavior: 'smooth' }); wake(); } else { tickle(10); setTimeout(() => go(TABS[i][0]), i === 4 ? 90 : 0); wake(); }
  };
  hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', end);
  hit.addEventListener('click', (e) => { if (!e.detail && e.target.dataset.tab) go(TABS[+e.target.dataset.tab][0]); });
}
$('solo').onclick = () => { if (page) go(TABS[tab][0]); else if (small) { small = false; layout(); } else go(TABS[lastTab][0]); };
$('side').addEventListener('click', () => { if (mode() === 'small') { if (tab === 4 && !page) { small = false; layout(); } else go('search'); setTimeout(() => $('q').focus(), 60); } });
$('q').addEventListener('input', () => { $('clear').hidden = !$('q').value; render('search'); $('search').scrollTop = 0; });
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('q').blur(); });
$('clear').onclick = (e) => { e.preventDefault(); $('q').value = ''; $('clear').hidden = true; render('search'); };

/* Scrolling down folds the dock into one row; scrolling up opens it again. */
let run = 0, wasY = 0, wasView = null;
function topFade() { const v = view(), y = v.scrollTop; $('fade').classList.toggle('on', page ? y > v.clientHeight * .5 : y > 30); $('fade').style.setProperty('--fd', page ? $('page').style.getPropertyValue('--pd') : 'var(--deep)'); }
document.addEventListener('scroll', (e) => {
  const v = e.target; if (!v.classList?.contains('view') || v !== view()) return;
  const y = v.scrollTop, d = v === wasView ? y - wasY : 0; wasView = v; wasY = y; topFade();
  if (page) { const c = v.querySelector('.cover img'); if (c && y < 700) c.style.transform = `translateY(${px(y * .38)}px)`; return; }
  run = d * run > 0 ? run + d : d;
  const max = v.scrollHeight - v.clientHeight, want = y < 24 ? false : run > 22 && max > 160 ? true : run < -40 && y < max - 8 ? false : small;
  if (want !== small && finger < 0) { small = want; layout(); }
}, { capture: true, passive: true });

/* ---------- Playing ---------- */
/* In the app the phone's own player makes the sound, so it goes on with the screen off. This stands in for <audio>. */
class PhoneSound extends EventTarget {
  constructor() { super(); this.on = false; this.t = 0; this.at = 0; this.duration = 0; this.src = ''; setInterval(() => { if (this.on && !document.hidden) this.dispatchEvent(new Event('timeupdate')); }, 250); }
  get paused() { return !this.on; }
  get currentTime() { return this.on ? Math.min(this.duration || 1e9, this.t + (performance.now() - this.at) / 1000) : this.t; }
  set currentTime(v) { this.t = v; this.at = performance.now(); shell.seek(Math.round(v * 1000)); }
  play() { shell.play(); return Promise.resolve(); }
  pause() { shell.pause(); }
  hear(m) { const was = this.on; this.t = m.t; this.at = performance.now(); this.duration = m.d; this.on = m.on; if (was !== m.on) this.dispatchEvent(new Event(m.on ? 'play' : 'pause')); }
}
const sound = shell ? new PhoneSound() : new Audio(); if (!shell) sound.preload = 'metadata';
let queue = [], pos = -1, order = [], playingUrl = '', counted = false, sleepAt = 0, sleepEnd = false;
const cur = () => songs.get(queue[pos]);
const mixUp = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
async function urlOf(s) { if (s.src) return s.src; const f = loose.get(s.id) || await DB.run('files', 'readonly', (t) => t.get(s.id)).catch(() => null); return f ? URL.createObjectURL(f) : ''; }
let sent = '';
async function load(play, from = 0) {
  const s = cur(); if (!s) return;
  counted = false; remember(from, true); face(s); layout();
  if (shell) {
    const list = queue.join('\n'); sound.src = s.id; sound.t = from; sound.at = performance.now(); sound.duration = s.dur;
    if (list === sent) shell.jump(pos, Math.round(from * 1000), !!play); else { sent = list; shell.load(list, pos, Math.round(from * 1000), !!play); }
    return;
  }
  const u = await urlOf(s); if (cur() !== s) return;
  if (!u) { toast(`“${s.title}” is no longer on this phone`); return; }
  if (playingUrl.startsWith('blob:')) URL.revokeObjectURL(playingUrl);
  sound.src = playingUrl = u; if (from) sound.addEventListener('loadedmetadata', () => { if (cur() === s) sound.currentTime = from; }, { once: true });
  if (play) await start();
}
const start = () => sound.play().catch((e) => { if (e.name === 'NotAllowedError') toast('Tap play to start'); else if (e.name !== 'AbortError') toast('This file could not be played'); });
function playList(ids, i = 0, o = {}) { if (!ids.length) return; order = [...ids]; const first = ids[i]; if (o.mix ?? saved.shuffle) { queue = o.mix && !o.keep ? mixUp(ids) : [first, ...mixUp(ids.filter((x) => x !== first))]; pos = 0; } else { queue = [...ids]; pos = i; } if (o.mix != null) { saved.shuffle = o.mix; buttons(); } void load(true); }
function next(auto) { if (auto && saved.repeat === 2) { sound.currentTime = 0; void start(); return; } if (pos + 1 < queue.length) pos++; else if (saved.repeat === 1 || !auto) pos = 0; else { sound.currentTime = 0; sound.pause(); return; } void load(auto || !sound.paused); }
function prev() { if (sound.currentTime > 3 || pos < 1) { sound.currentTime = 0; clock(); } else { pos--; void load(!sound.paused); } }
const toggle = () => { if (!cur()) return; if (!sound.src) void load(true, saved.last?.id === cur().id ? saved.last.t || 0 : 0); else if (sound.paused) void start(); else sound.pause(); };
/* What the phone's player says: it moved on, stopped, or went away. */
window.__sound = (m) => {
  if (!m.n) { if (sound.src) { sound.t = sound.currentTime; sound.src = ''; sound.on = false; sent = ''; sound.dispatchEvent(new Event('pause')); } return; }
  if (queue[m.i] !== m.id) { const i = queue.indexOf(m.id); if (i < 0) return; m.i = i; }
  const moved = m.i !== pos; pos = m.i; sound.src = m.id; sound.hear(m);
  if (moved) { remember(m.t); void face(cur()); }
  if (m.slept) { sleepAt = 0; sleepEnd = false; buttons(); }
  if (m.bad) toast('One file could not be played');
  for (const id of JSON.parse(shell.heard())) saved.plays[id] = (saved.plays[id] || 0) + 1;
  clock();
};
function remember(t, loading) { if (shell && sent && !loading && queue.join('\n') !== sent) { sent = queue.join('\n'); shell.queue(sent, pos); } const s = cur(); if (s) { saved.last = { id: s.id, t: t ?? sound.currentTime, queue: queue.slice(0, 3000), pos: Math.min(pos, 2999) }; save(); } }
let faceJob = 0;
async function face(s) {
  const job = ++faceJob; $('m-title').textContent = $('p-title').textContent = s.title; $('m-artist').textContent = $('p-artist').textContent = s.artist;
  $('m-art').src = pic(s.ak); $('p-kind').innerHTML = `<svg viewBox="0 0 20 14" class="st" style="stroke-width:2"><path d="M1.500 5v4M5.700 2v10M10 4.500v5M14.300 1.500v11M18.500 5v4"/></svg>${s.fmt || 'MP3'}${s.kbps ? ' ' + s.kbps + ' kbps' : ''}`;
  $('p-img').src = pic(s.ak, 1); buttons(); mark(); clock(); heroNow();
  if (!shell && 'mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist, album: s.album || '', artwork: [{ src: new URL(pic(s.ak, 1), location.href).href, sizes: '512x512' }] });
  const c = await colours(s.ak); if (job !== faceJob) return;
  const r = document.documentElement.style; r.setProperty('--tint', c.tint); r.setProperty('--deep', c.deep); r.setProperty('--ink', c.ink);
  const im = new Image(); im.src = pic(s.ak); im.decode().then(() => { if (job !== faceJob) return; const g = $('p-wash').getContext('2d'); g.filter = 'blur(3px)'; g.drawImage(im, -4, -8, 40, 40); g.drawImage(im, -4, -8, 40, 40); g.filter = 'none'; }).catch(() => {});
}
function buttons() {
  const on = !sound.paused, s = cur(), set = (id, html, name) => { if ($(id).dataset.k !== name) { $(id).dataset.k = name; $(id).innerHTML = html; $(id).setAttribute('aria-label', name); } };
  set('m-play', on ? I.pause : I.play, on ? 'Pause' : 'Play'); set('p-play', on ? I.pause : I.play, on ? 'Pause' : 'Play');
  if (s) set('p-fav', isFav(s.id) ? I.loved : I.heart, isFav(s.id) ? 'Remove from favourites' : 'Add to favourites');
  $('p-shuffle').setAttribute('aria-pressed', saved.shuffle); $('p-repeat').setAttribute('aria-pressed', saved.repeat > 0); $('p-repeat').innerHTML = I.repeat + (saved.repeat === 2 ? '<em>1</em>' : ''); $('p-timer').setAttribute('aria-pressed', !!(sleepAt || sleepEnd));
  document.body.classList.toggle('playing', on); if (!shell && 'mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
}
function mark(inside = document) { const id = queue[pos]; inside.querySelectorAll('.row[data-song]').forEach((r) => r.classList.toggle('on', r.dataset.song === id)); }
for (const e of ['play', 'pause']) sound.addEventListener(e, () => { buttons(); remember(); beat(); heroNow(); if (e === 'play') play1('nod', 4500); });
sound.addEventListener('ended', () => { if (sleepEnd) { sleepEnd = false; buttons(); return; } next(true); });
sound.addEventListener('timeupdate', () => { const s = cur(); if (!s) return; if (!shell && !counted && sound.currentTime > Math.min(20, (s.dur || 60) / 2)) { counted = true; saved.plays[s.id] = plays(s) + 1; save(); } if (!shell && sleepAt && Date.now() > sleepAt) { sleepAt = 0; sound.pause(); toast('Good night'); } if (Math.abs(sound.currentTime - (saved.last?.t || 0)) > 5) remember(); clock(); });
if (!shell && 'mediaSession' in navigator) for (const [k, f] of [['play', start], ['pause', () => sound.pause()], ['nexttrack', () => next()], ['previoustrack', prev], ['seekto', (d) => { sound.currentTime = d.seekTime; clock(); }]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* not offered here */ }
const total = () => isFinite(sound.duration) && sound.duration ? sound.duration : cur()?.dur || 0;
let scrub = -1, filled = -1;
function clock() { const d = total(), t = scrub >= 0 ? scrub * d : sound.src ? sound.currentTime : saved.last?.t || 0, f = d ? clamp(t / d, 0, 1) : 0; const w = Math.round(f * 1400) / 1400; if (w !== filled) $('fill').style.transform = `scaleX(${filled = w})`; const a = time(t), b = '−' + time(d - t); if ($('p-now').textContent !== a) $('p-now').textContent = a; if ($('p-left').textContent !== b) $('p-left').textContent = b; if (said !== a + b) { said = a + b; $('seek').setAttribute('aria-valuenow', Math.round(f * 100)); $('seek').setAttribute('aria-valuetext', `${a} of ${time(d)}`); } }
let said = '';
/* The V blinks now and then, and nods when a song starts. */
const play1 = (name, ms) => { const c = document.body.classList; c.remove(name); requestAnimationFrame(() => { c.add(name); setTimeout(() => c.remove(name), ms); }); };
setInterval(() => { if (!document.hidden && !page && !tab && !sheet.to && !calm.matches) play1('blink', 320); }, 5600);
/* While the big player is open the line moves on every frame, not four times a second. */
let beating = 0; function beat() { if (!beating && !sound.paused && sheet.v > .5) { const f = () => { clock(); beating = !sound.paused && sheet.v > .5 && !document.hidden ? requestAnimationFrame(f) : 0; }; beating = requestAnimationFrame(f); } }
{ /* The seek line, with a bead of glass under the finger. */
  const el = $('seek'); let id = -1, box; const bead = $('bead');
  const move = (e) => { scrub = clamp((e.clientX - box.left) / box.width, 0, 1); bead.style.transform = `translateX(${scrub * box.width}px) scale(${beadUp.v.toFixed(3)})`; clock(); };
  el.addEventListener('pointerdown', (e) => { if (id >= 0) return; e.stopPropagation(); id = e.pointerId; el.setPointerCapture(id); box = el.getBoundingClientRect(); el.classList.add('held'); beadUp.to = 1; move(e); wake(); tickle(6); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = -1; el.classList.remove('held'); beadUp.to = 0; wake(); if (e.type === 'pointerup' && total()) { sound.currentTime = scrub * total(); remember(scrub * total()); } scrub = -1; clock(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { sound.currentTime = clamp(sound.currentTime + d, 0, total()); clock(); e.preventDefault(); } });
}
const beadUp = spring(0, 560, 26, .004);

/* ---------- The big player grows out of the mini player ---------- */
const sheet = spring(0, 300, 32, .0008);
let vw = 0, vh = 0, artW = 0, artH = 0, artX = 0, artY = 0, wide = false, shown = false;
function openPlayer() { if (cur()) { sheet.set(300, 31); sheet.to = 1; wake(); } }
function closePlayer() { if (trail[trail.length - 1] === 'player' && trail.length > 1) history.back(); else { sheet.to = 0; go(page || TABS[tab][0], true); wake(); } }
const lift = () => { if (location.hash === '#player') openPlayer(); else go('player'); };
function drawPlayer() {
  const p = clamp(sheet.v, 0, 1.02), el = $('player'), vis = p > .001; gone.to = sheet.to; gone.v = Math.min(1, p); gone.s = 0;
  if (vis !== shown) { shown = vis; el.style.visibility = vis ? 'visible' : 'hidden'; el.setAttribute('aria-hidden', !vis); if (vis) beat(); }
  /* Nothing behind a full player is drawn. */
  const cover = p > .998 && sheet.to === 1 ? 'hidden' : ''; if ($('views').style.visibility !== cover) { $('views').style.visibility = $('dock').style.visibility = $('crown').style.visibility = cover; $('dock').style.display = $('crown').style.display = cover ? 'none' : ''; }
  beadGlass.lift(beadUp.v); if (scrub >= 0) $('bead').style.transform = `translateX(${scrub * $('seek').clientWidth}px) scale(${mix(.5, 1, beadUp.v).toFixed(3)})`;
  if (!vis) return;
  const q = Math.min(1, p), l = X + mx.v, t = vh - inset - my.v - h, r = vw - l - mw.v, b = vh - t - h;
  el.style.clipPath = q > .999 ? 'none' : `inset(${(t * (1 - q)).toFixed(1)}px ${(r * (1 - q)).toFixed(1)}px ${(Math.max(0, b * (1 - q))).toFixed(1)}px ${(l * (1 - q)).toFixed(1)}px round ${mix(26, 38, smooth(0, .3, q)) * (q > .94 ? (1 - q) / .06 : 1)}px)`;
  el.style.opacity = smooth(0, .12, q);
  /* The cover fills the growing sheet early, so there is never an empty strip beside it. */
  const k = wide ? q : smooth(0, .26, q), sl = l * (1 - q), st = t * (1 - q), size = mix(37, wide ? artW : vw - sl - r * (1 - q), k), s = size / artW, cut = (artH - artW) / 2 * (1 - k), a = $('p-art');
  const ax = mix(sl + 9, wide ? artX : sl, k), ay = mix(st + 7.5 - cut * s, wide ? artY : st - cut * s, k);
  a.style.transform = `translate3d(${ax.toFixed(2)}px,${ay.toFixed(2)}px,0) scale(${s.toFixed(4)})`; a.style.clipPath = `inset(${Math.max(0, cut).toFixed(1)}px 0 round ${(mix(9, wide ? 26 : 0, k) / s).toFixed(1)}px)`; a.style.setProperty('--m', wide ? 1 : (1 - smooth(.05, .5, q)).toFixed(3));
  $('p-shade').style.opacity = q; $('p-ui').style.opacity = smooth(.45, .95, q); $('p-ui').style.transform = q > .999 ? '' : `translateY(${((1 - q) * 70).toFixed(1)}px)`;
}
{ /* Pull up from the mini player, pull down on the big one. Both can be turned around halfway. */
  let id = -1, y0 = 0, x0 = 0, from = 0, on = false, trackY = 0, trackT = 0, vel = 0, open = false;
  const down = (o) => (e) => { if (id >= 0 || e.button || e.target.closest('button,#seek')) return; id = e.pointerId; open = o; y0 = trackY = e.clientY; x0 = e.clientX; trackT = e.timeStamp; from = sheet.v; on = false; vel = 0; e.currentTarget.setPointerCapture(id); };
  const move = (e) => {
    if (e.pointerId !== id) return; const dy = e.clientY - y0;
    if (!on) { if (Math.abs(dy) < 7) return; if (Math.abs(e.clientX - x0) > Math.abs(dy) * 1.3) { id = -1; return; } on = true; y0 = e.clientY; sheet.set(1400, 72); }
    const dt = e.timeStamp - trackT; if (dt > 8) { vel = mix(vel, (e.clientY - trackY) / dt, .6); trackY = e.clientY; trackT = e.timeStamp; }
    sheet.to = clamp(from - (e.clientY - y0) / (vh * .78), 0, 1); wake();
  };
  const end = (e) => {
    if (e.pointerId !== id) return; id = -1;
    if (!on) { if (e.type === 'pointerup' && !open) lift(); return; }
    const opens = vel < -.35 || (vel < .35 && sheet.to > (open ? .72 : .3)); sheet.set(300, 31); sheet.s = clamp(-vel * 1000 / (vh * .78), -6, 6); sheet.to = opens ? 1 : 0; wake();
    if (opens && !open) lift(); else if (!opens && open) closePlayer();
  };
  for (const [el, o] of [[$('mini'), false], [$('player'), true]]) { el.addEventListener('pointerdown', down(o)); el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
}

/* ---------- Sheets ---------- */
let sheetGo = null;
function ask(html, on) { $('sheet').dataset.is = ''; $('sheet').innerHTML = html; document.body.classList.add('sheeted'); sheetGo = on; }
const shut = () => { document.body.classList.remove('sheeted'); sheetGo = null; document.activeElement?.blur?.(); };
$('scrim').onclick = shut;
{ let y = -1, d = 0; const s = $('sheet'); s.addEventListener('pointerdown', (e) => { if (!e.target.closest('.body') || !s.querySelector('.body')?.scrollTop) { y = e.clientY; d = 0; } }); s.addEventListener('pointermove', (e) => { if (y >= 0 && e.pointerType !== 'mouse') d = e.clientY - y; }); s.addEventListener('pointerup', () => { if (d > 70) shut(); y = -1; }); }
const opt = (a, icon, text, more = '') => `<button class="opt" data-do="${a}">${icon}<span>${text}</span>${more}</button>`;
const swt = (a, icon, text, small, on) => `<button class="opt" role="switch" aria-checked="${!!on}" data-do="${a}">${icon}<span>${text}<small>${small}</small></span><i class="sw"></i></button>`;
$('sheet').addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && sheetGo) sheetGo(b.dataset.do, b); });
function songMenu(s) {
  const own = page.startsWith('list-') && saved.lists.find((u) => 'list-' + u.id === page && u.ids.includes(s.id));
  ask(`<div class="who">${img(s.ak)}<div><b class="cut">${esc(s.title)}</b><span class="cut">${esc(s.artist)}</span></div></div><div class="body">${opt('next', I.after, 'Play next')}${opt('last', I.queue, 'Play last')}${opt('fav', isFav(s.id) ? I.loved : I.heart, isFav(s.id) ? 'Remove from favourites' : 'Add to favourites')}${opt('list', I.lists, 'Add to a playlist')}${opt('album', I.albums, 'Go to album')}${own ? opt('unlist', I.bin, 'Remove from this playlist') : ''}${s.sample ? '' : opt('del', I.bin, 'Remove from VORTX')}</div>`, (a) => {
    shut();
    if (a === 'next' || a === 'last') { if (!cur()) { playList([s.id]); return; } a === 'next' ? queue.splice(pos + 1, 0, s.id) : queue.push(s.id); remember(); toast(a === 'next' ? 'Plays next' : 'Plays last'); }
    if (a === 'fav') fav(s.id); if (a === 'album') { if (sheet.to) { sheet.to = 0; trail = trail.filter((x) => x !== 'player'); } go('album-' + s.ak); }
    if (a === 'list') setTimeout(() => pickList(s.id), 60); if (a === 'unlist') { own.ids = own.ids.filter((x) => x !== s.id); save(); refresh(); }
    if (a === 'del') setTimeout(() => ask(`<h3>Remove “${esc(s.title)}” from VORTX?</h3><div class="body"><div class="opt" style="color:var(--soft)">The MP3 file itself stays on your phone.</div>${opt('yes', I.bin, 'Remove')}${opt('no', I.repeat, 'Keep it')}</div>`, (x) => { shut(); if (x === 'yes') void remove([s.id]); }), 60);
  });
}
function pickList(id) { ask(`<h3>Add to a playlist</h3><div class="body">${opt('+', I.plus, 'New playlist')}${saved.lists.map((u) => opt(esc(u.id), I.lists, esc(u.name), `<span class="r">${many(u.ids.length, 'song')}</span>`)).join('')}</div>`, (a) => { if (a === '+') { newList(id); return; } const u = saved.lists.find((x) => x.id === a); if (!u.ids.includes(id)) u.ids.push(id); save(); shut(); toast(`Added to ${u.name}`); stale.add('lists'); }); }
function newList(id) { ask(`<h3>New playlist</h3><div class="field"><input id="list-name" placeholder="Name" aria-label="Playlist name" maxlength="60" autocomplete="off"><button class="pill fill" data-do="ok">Create</button></div>`, (a) => { const n = $('list-name').value.trim(); if (a !== 'ok' || !n) { $('list-name').focus(); return; } saved.lists.push({ id: 'p' + Date.now().toString(36), name: n, ids: id ? [id] : [] }); save(); shut(); toast(id ? `Added to ${n}` : `${n} is ready`); stale.add('lists'); if (TABS[tab][0] === 'lists' && !page) render('lists'); }); $('list-name').onkeydown = (e) => { if (e.key === 'Enter') sheetGo?.('ok'); }; setTimeout(() => $('list-name')?.focus(), 60); }
function showQueue() { const l = queue.slice(pos + 1, pos + 101); ask(`<h3>Up next</h3><div class="body">${l.length ? l.map((id, i) => { const s = songs.get(id); return s ? `<div class="opt" style="padding-block:4px"><button data-do="${i}" style="display:flex;gap:13px;align-items:center;flex:1;text-align:start">${img(s.ak, 0, 'style="width:46px;height:46px;border-radius:8px;object-fit:cover"')}<span style="flex:1"><b class="cut" style="display:block;font-weight:550">${esc(s.title)}</b><small class="cut">${esc(s.artist)}</small></span></button><button class="dots" data-do="x${i}" aria-label="Remove ${esc(s.title)}">${line('<path d="m7 7 10 10M17 7 7 17"/>')}</button></div>` : ''; }).join('') : `<div class="empty"><b>That was the last song</b>Turn on repeat, or play an album to fill this list.</div>`}</div>`, (a) => { if (a[0] === 'x') { queue.splice(pos + 1 + +a.slice(1), 1); remember(); const y = $('sheet').querySelector('.body').scrollTop; showQueue(); $('sheet').querySelector('.body').scrollTop = y; } else { pos += 1 + +a; shut(); void load(true); } }); }
function settings() {
  const own = [...songs.values()].filter((s) => !s.sample).length, up = update;
  ask(`<h3>VORTX</h3><div class="body">${shell ? updateRow() + opt('scan', I.repeat, 'Look for new songs', `<span class="r">${many(all.length, 'song')}</span>`) + (saved.hide.length ? opt('unhide', I.songs, 'Bring back removed songs', `<span class="r">${saved.hide.length}</span>`) : '') : opt('add', I.plus, 'Add MP3 files', own ? `<span class="r">${many(own, 'song')}</span>` : '')}${!shell && own ? swt('samples', I.note, 'Show sample songs', 'The twelve songs that came with VORTX', saved.samples) : ''}${swt('light', I.glass, 'Light glass', 'A plain dark tint, no bending. Fastest on older phones', saved.light)}${swt('fps', I.clock, 'Show frame rate', 'Check how smooth it runs on this phone', saved.fps)}${!shell && own ? opt('wipe', I.bin, 'Remove all my songs') : ''}</div>`, (a) => {
    if (a === 'add') { shut(); $('files').click(); return; }
    if (a === 'scan') { shut(); scan(true); return; }
    if (a === 'unhide') { saved.hide = []; save(); shut(); refresh(); toast('All songs are back'); return; }
    if (a === 'update') { if (up.kind === 'new' || up.kind === 'ready') install(); else if (up.kind !== 'busy') void check(); return; }
    if (a === 'wipe') { ask(`<h3>Remove all ${own} songs from VORTX?</h3><div class="body"><div class="opt" style="color:var(--soft)">The MP3 files stay on your phone. Playlists lose these songs.</div>${opt('yes', I.bin, 'Remove all')}${opt('no', I.repeat, 'Keep them')}</div>`, (x) => { shut(); if (x === 'yes') void remove([...songs.values()].filter((s) => !s.sample).map((s) => s.id)); }); return; }
    saved[a] = !saved[a]; save(); if (a === 'light') Glass.light = saved.light; if (a === 'fps') meter(); if (a === 'samples') refresh(); settings();
  });
  $('sheet').dataset.is = 'settings';
}

/* ---------- Updates from the project's GitHub releases ---------- */
let update = { kind: 'idle' };
const say = (kind, more = {}) => { update = { ...update, ...more, kind }; if (document.body.classList.contains('sheeted') && $('sheet').dataset.is === 'settings') settings(); const n = document.querySelector('.news-slot'); if (n) n.innerHTML = newsInner(); };
const updateRow = () => { const u = update, small = { idle: 'Tap to check for updates', checking: 'Checking', now: 'You have the newest version', new: esc(u.notes || 'A new version is ready'), busy: esc(u.text || 'Downloading'), ready: 'Downloaded. Tap to install', error: esc(u.text || '') }[u.kind];
  return `<button class="opt" data-do="update">${I.down}<span style="flex:1">${u.kind === 'new' || u.kind === 'ready' ? `Update to version ${esc(u.version)}` : `Version ${esc(shell.version())}`}<small>${small}</small>${u.kind === 'busy' ? `<span class="bar" style="display:block"><i style="width:${u.percent || 0}%"></i></span>` : ''}</span></button>`; };
const newsInner = () => shell && (update.kind === 'new' || update.kind === 'busy' || update.kind === 'ready') ? `<button class="news" data-act="update">${I.down}<div><b>${update.kind === 'busy' ? esc(update.text || 'Downloading') : `VORTX ${esc(update.version)} is here`}</b><span>${update.kind === 'busy' ? `${update.percent || 0} %` : 'Tap to update'}</span></div></button>` : '';
const news = () => `<div class="news-slot">${newsInner()}</div>`;
async function check(quiet) {
  if (!shell || ['checking', 'busy'].includes(update.kind)) return;
  if (!quiet) say('checking');
  try {
    const r = await fetch(`https://api.github.com/repos/${shell.repo()}/releases/latest`, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (r.status === 404) throw new Error('No update page yet. The GitHub project has to be public.');
    if (!r.ok) throw new Error('GitHub did not answer. Try again in a few minutes.');
    const j = await r.json(), build = Number(String(j.tag_name).replace('build-', '')), file = (j.assets || []).find((a) => a.name === 'vortx.apk');
    saved.checked = Date.now(); save();
    if (build > shell.build() && file) say('new', { version: String(j.name || build).replace('VORTX ', ''), url: file.browser_download_url, notes: [...String(j.body || '').matchAll(/^- (.+)$/gm)].map((m) => m[1].trim()).slice(0, 3).join('. ') });
    else if (!quiet) say('now');
  } catch (e) { if (!quiet) say('error', { text: navigator.onLine === false ? 'You are offline.' : /GitHub|public/.test(e.message) ? e.message : 'Could not reach GitHub. Check your connection.' }); }
}
function install() { if (update.url) { say('busy', { text: 'Downloading', percent: 0 }); shell.update(update.url); } }
window.__update = (kind, detail) => {
  if (kind === 'progress') say('busy', { text: 'Downloading', percent: +detail }); else if (kind === 'restart') say('busy', { text: 'Installing. VORTX closes for a moment', percent: 100 });
  else if (kind === 'permission') say('ready', { text: '' }), toast('Allow VORTX to install apps, then come back'); else if (kind === 'confirm' || kind === 'ready') say('ready'); else if (kind === 'error') { say('error', { text: detail }); toast(detail); if (update.url) update.kind = 'new'; }
};

/* ---------- Songs on the phone ---------- */
let access = shell ? shell.access() : 'yes', scanning = false, loud = false;
const PLACES = /^(downloads?|music|audio|songs?|media|documents|whatsapp audio|telegram|bluetooth|0|<unknown>|)$/i;
function phoneSongs(list) {
  songs.clear();
  for (const m of list) {
    let title = m.title, artist = /^<unknown>$/i.test(m.artist) ? '' : m.artist, album = PLACES.test(m.album) || (m.album === m.folder && !artist) ? '' : m.album;
    if (!artist) { const c = title.replace(/_/g, ' ').replace(/^\d{1,3}[\s.\-]+(?=\D)/, '').split(/\s+-\s+/); if (c.length > 1) { artist = c.shift().trim(); title = c.join(' - ').trim(); } else title = c[0].trim() || title; }
    const id = 'm-' + m.id, ak = album ? 'a' + m.albumId : 's' + m.id;
    songs.set(id, { id, title, artist: artist || 'Unknown artist', album, albumArtist: m.albumArtist || '', genre: m.genre || '', year: m.year || '', track: m.track % 1000, disc: Math.floor(m.track / 1000) || 1, dur: m.dur, kbps: m.kbps, fmt: m.fmt, ak, added: m.added });
    if (!art.has(ak)) art.set(ak, { full: `art/${m.id}?big`, thumb: `art/${m.id}` });
  }
}
function scan(noisy) { if (!shell) return; if (access !== 'yes') { shell.ask(); return; } loud = !!noisy; scanning = true; if (noisy) toast('Looking for songs'); shell.scan(); }
window.__songs = (list) => {
  const before = all.length, first = !songs.size; scanning = false; phoneSongs(list); index();
  if (first || !cur()) setUp(); else { const now = queue[pos]; queue = queue.filter((x) => songs.has(x)); pos = queue.indexOf(now); if (pos < 0) setUp(); }
  refresh(); layout(first);
  if (loud) { const n = all.length - before; toast(n > 0 ? `${many(n, 'new song')} found` : all.length ? 'No new songs' : 'No songs found'); } loud = false;
};
window.__access = (yes) => { access = yes ? 'yes' : 'no'; if (yes) { scanning = true; refresh(); shell.scan(); } else { toast('VORTX needs this to find your songs'); } };
/* The phone's back button. */
window.__back = () => { if (document.body.classList.contains('sheeted')) shut(); else if (sheet.to) closePlayer(); else if (page) back(); else if (tab === 4 && $('q').value) $('clear').click(); else if (tab) go('home'); else return false; return true; };
window.__shown = () => { if (access !== 'yes' && shell.access() === 'yes') window.__access(true); };
function sleepSheet() { ask(`<h3>Sleep timer</h3><div class="body">${sleepAt || sleepEnd ? opt('0', I.bin, 'Turn off', `<span class="r">${sleepEnd ? 'after this song' : Math.ceil((sleepAt - Date.now()) / 60000) + ' min left'}</span>`) : ''}${opt('end', I.note, 'When this song ends')}${[10, 20, 30, 45, 60].map((m) => opt(m, I.timer, m + ' minutes')).join('')}</div>`, (a) => { sleepEnd = a === 'end'; sleepAt = +a ? Date.now() + a * 60000 : 0; shell?.sleep(sleepEnd ? -1 : +a || 0); buttons(); shut(); toast(sleepEnd ? 'Stops when this song ends' : sleepAt ? `Stops in ${a} minutes` : 'Timer is off'); }); }
let toastJob = 0; function toast(t, stay) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastJob); if (!stay) toastJob = setTimeout(() => $('toast').classList.remove('on'), 2200); }
function fav(id) { saved.favs = isFav(id) ? saved.favs.filter((x) => x !== id) : [id, ...saved.favs]; save(); buttons(); toast(isFav(id) ? 'Added to favourites' : 'Removed from favourites'); stale.add('lists'); if (page === 'list-favs') void openPage(page, true); }

/* ---------- Adding MP3 files ---------- */
const slug = (s) => { let a = 5381, b = 52711; for (const c of s.toLowerCase().trim()) { const n = c.codePointAt(0); a = (a * 33 ^ n) >>> 0; b = (b * 31 + n) >>> 0; } return a.toString(36) + b.toString(36); };
async function shrink(blob, size) { const b = await createImageBitmap(blob), k = Math.min(1, size / Math.min(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close(); return new Promise((ok) => c.toBlob(ok, 'image/jpeg', .86)); }
const measure = (f) => new Promise((ok) => { const a = new Audio(), u = URL.createObjectURL(f), end = (d) => { URL.revokeObjectURL(u); ok(d); }; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); setTimeout(() => end(0), 4000); a.src = u; });
async function add(files) {
  const list = [...files].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|ogg|wav|flac|aac)$/i.test(f.name)); if (!list.length) { toast('Choose MP3 files'); return; }
  let n = 0, twice = 0, bad = 0, full = false; const stamp = Date.now();
  for (const [i, f] of list.entries()) {
    toast(`Adding ${i + 1} of ${list.length}`, true);
    try {
      const t = await Tags.read(f), dur = t.dur || await measure(f); if (!dur) { bad++; continue; }
      const id = 'u-' + slug(`${t.title}|${t.artist}|${f.size}`); if (songs.has(id)) { twice++; continue; }
      const artist = t.artist || 'Unknown artist', ak = 'u' + slug(`${t.album || t.title}|${t.albumArtist || (t.album ? '' : artist)}`);
      if (!art.has(ak) || (t.pic && art.get(ak).made)) { let big = t.pic ? new Blob([t.pic.data], { type: t.pic.mime }) : null, thumb; try { if (big) { thumb = await shrink(big, 300); if (big.size > 500000) big = await shrink(big, 1100); } } catch { big = null; } const made = !big; if (!big) { big = await madeUp((t.album || t.title) + artist); thumb = await shrink(big, 300); } art.set(ak, { full: URL.createObjectURL(big), thumb: URL.createObjectURL(thumb), made }); await DB.run('art', 'readwrite', (s) => s.put({ full: big, thumb, made }, ak)).catch(() => {}); }
      const s = { id, title: t.title, artist, album: t.album || '', albumArtist: t.albumArtist || '', genre: t.genre || '', year: t.year, track: t.track, disc: t.disc, dur, kbps: t.kbps || 0, ak, added: stamp - i }; songs.set(id, s); loose.set(id, f); n++;
      try { await DB.run(['songs', 'files'], 'readwrite', (a, b) => { a.put(s, id); b.put(new Blob([f], { type: f.type || 'audio/mpeg' }), id); }); loose.delete(id); } catch { full = true; }
    } catch (e) { console.warn('Could not add', f.name, e); bad++; }
  }
  if (n && saved.samples && ![...songs.values()].some((s) => !s.sample && s.added < stamp - 9999)) { saved.samples = false; save(); }
  try { void navigator.storage?.persist?.(); } catch { /* optional */ }
  if (n) { refresh(); if (page || tab > 2) go('songs'); if (cur()?.sample && sound.paused) { const l = sorted(); queue = l.map((s) => s.id); pos = 0; void load(false); render(TABS[tab][0]); } }
  toast(n ? `${many(n, 'song')} added${full ? '. Storage is full, so some are here until you close VORTX' : bad ? `. ${bad} could not be read` : ''}` : twice ? 'Those songs are already here' : 'These files could not be read');
}
async function remove(ids) { if (shell) { saved.hide.push(...ids); save(); } const gone = new Set(ids), playing = gone.has(queue[pos]); for (const id of ids) { if (!shell) songs.delete(id); loose.delete(id); } if (!shell) await DB.run(['songs', 'files'], 'readwrite', (a, b) => { for (const id of ids) { a.delete(id); b.delete(id); } }).catch(() => {}); saved.favs = saved.favs.filter((x) => !gone.has(x)); saved.lists.forEach((u) => { u.ids = u.ids.filter((x) => !gone.has(x)); }); const now = queue[pos]; queue = queue.filter((x) => !gone.has(x)); pos = queue.indexOf(now); index(); if (playing || pos < 0) { sound.pause(); if (!queue.length) queue = all.map((s) => s.id); pos = 0; void load(false); } save(); refresh(); toast(many(ids.length, 'song') + ' removed'); }
$('files').onchange = (e) => { void add(e.target.files).finally(() => { e.target.value = ''; }); };
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) void add(e.dataTransfer.files); });

/* ---------- Taps ---------- */
const acts = {
  back, add: () => shell ? scan(true) : $('files').click(), allow: () => shell.ask(), more: () => { const g = page && group(page); if (g?.own) ask(`<h3>${esc(g.title)}</h3><div class="body">${opt('del', I.bin, 'Delete this playlist')}${opt('set', I.glass, 'App settings')}</div>`, (a) => { shut(); if (a === 'set') setTimeout(settings, 60); else { saved.lists = saved.lists.filter((u) => u !== g.own); save(); stale.add('lists'); toast('Playlist deleted'); back(); } }); else settings(); },
  toggle, next: () => next(), prev, close: closePlayer, fav: () => cur() && fav(cur().id), queue: showQueue, timer: sleepSheet, 'new-list': () => newList(),
  'song-menu': (b) => { const s = songs.get(b.dataset.id) || cur(); if (s) songMenu(s); }, 'go-album': () => { const s = cur(); if (s) { sheet.to = 0; trail = trail.filter((x) => x !== 'player'); wake(); go('album-' + s.ak); } },
  update: () => install(),
  repeat: () => { saved.repeat = (saved.repeat + 1) % 3; shell?.repeat(saved.repeat); save(); buttons(); toast(['Repeat is off', 'Repeats the list', 'Repeats this song'][saved.repeat]); },
  shuffle: () => { saved.shuffle = !saved.shuffle; const now = queue[pos]; if (now) { if (saved.shuffle) { order = [...queue]; queue = [now, ...mixUp(queue.filter((x, i) => i !== pos))]; pos = 0; } else { queue = order.includes(now) ? [...order] : queue; pos = queue.indexOf(now); } } remember(); save(); buttons(); toast(saved.shuffle ? 'Shuffle is on' : 'Shuffle is off'); },
  'fav-all': () => { const g = group(page), on = g.songs.every((s) => isFav(s.id)); saved.favs = on ? saved.favs.filter((x) => !g.songs.some((s) => s.id === x)) : [...new Set([...g.songs.map((s) => s.id), ...saved.favs])]; save(); buttons(); toast(on ? 'Removed from favourites' : 'Added to favourites'); void openPage(page, true); },
  'queue-all': () => { const ids = group(page).songs.map((s) => s.id); if (!cur()) playList(ids); else { queue.push(...ids); remember(); toast(`${many(ids.length, 'song')} will play later`); } },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act],[data-go],[data-song],[data-play],[data-mix],[data-sort],[data-find]'); if (!b || b.closest('#sheet')) return; const d = b.dataset;
  if (d.act) acts[d.act]?.(b);
  else if (d.go) { const i = b.querySelector('img'); source = d.go.startsWith('album-') && i ? i.getBoundingClientRect() : null; go(d.go); }
  else if (d.song) { const s = songs.get(d.song); if (cur() === s && sound.src) { if (d.open || !sound.paused) { if (sound.paused) void start(); lift(); } else void start(); return; } const l = (group(d.from)?.songs || (d.from === 'list-most-all' ? [s, ...all.filter((x) => x !== s)] : [s])).map((x) => x.id); if (d.open && saved.last?.id === s.id && cur() === s) { void load(true, saved.last.t || 0); lift(); return; } playList(l, Math.max(0, l.indexOf(s.id))); if (d.open) lift(); }
  else if (d.play) playList(group(d.play).songs.map((s) => s.id), 0, { mix: false });
  else if (d.mix) playList(group(d.mix).songs.map((s) => s.id), 0, { mix: true });
  else if (d.sort) { saved.sort = d.sort; save(); render('songs'); }
  else if (d.find) { $('q').value = d.find; $('clear').hidden = false; render('search'); $('search').scrollTop = 0; }
});
document.addEventListener('keydown', (e) => { if (e.target.matches('input')) return; if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.row')) { e.preventDefault(); e.target.click(); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); toggle(); } else if (e.key === 'Escape') { if (document.body.classList.contains('sheeted')) shut(); else if (sheet.to) closePlayer(); else if (page) back(); } });
let meterOn = false; function meter() { $('fps').hidden = !saved.fps; if (saved.fps && !meterOn) { meterOn = true; let n = 0, t0 = performance.now(), worst = 0, was = t0; const f = (t) => { n++; worst = Math.max(worst, t - was); was = t; if (t - t0 > 500) { $('fps').textContent = `${Math.round(n * 1000 / (t - t0))} FPS, slowest frame ${Math.round(worst)} ms`; n = 0; t0 = t; worst = 0; } if (saved.fps) requestAnimationFrame(f); else meterOn = false; }; requestAnimationFrame(f); } }

/* ---------- Size and start ---------- */
let inset = 14;
function fit() {
  vw = innerWidth; vh = innerHeight; W = Math.round(Math.min(vw - 28, 430)); X = Math.round((vw - W) / 2); const d = $('dock').style; d.left = X + 'px'; inset = parseFloat(getComputedStyle($('dock')).bottom) || 14;
  $('ink').style.width = $('hit').style.width = W + 'px'; $('zoom').firstElementChild.style.width = W - 10 + 'px';
  wide = vw > 620 || vw > vh; const free = vh - 330; artW = wide ? Math.max(120, Math.min(free, vw * .6, 560)) : vw; artH = wide ? artW : Math.min(vw * 1.2, vh * .6); if (!wide && artH < artW * .7) artH = artW * .7; artX = (vw - artW) / 2; artY = wide ? Math.max(28, (free - artW) / 2 + 22) : 0;
  /* A phone on its side: cover on the left, controls on the right. */
  const side = vw > vh && vh < 560; if (side) { artW = artH = Math.min(vh - 56, vw * .42); artX = Math.max(26, vw * .04); artY = (vh - artH) / 2; }
  $('p-ui').style.paddingLeft = side ? artX + artW + 34 + 'px' : ''; $('p-ui').style.maxWidth = side ? 'none' : '';
  const a = $('p-art').style; a.width = artW + 'px'; a.height = artH + 'px'; layout(true);
}
addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); else { wake(); beat(); } }); addEventListener('pagehide', () => remember());
const setUp = () => { if (!all.length) { queue = []; pos = -1; return; } const l = saved.last, ok = l && (l.queue || []).filter((id) => songs.has(id)); if (ok?.length && ok.includes(l.id)) { queue = ok; pos = ok.indexOf(l.id); } else { queue = all.map((s) => s.id); pos = 0; saved.last = null; } order = [...queue]; if (cur()) { void face(cur()); } };
async function boot() {
  index(); Glass.light = saved.light;
  if (shell) { shell.repeat(saved.repeat); const was = shell.songs(); if (access === 'yes') { if (was) phoneSongs(JSON.parse(was)); else scanning = true; index(); } }
  setUp(); fit(); showTab(0); layout(true); buttons();
  const first = decodeURIComponent(location.hash.slice(1));
  if (shell) { if (access === 'yes') shell.scan(); shell.state(); if (Date.now() - (saved.checked || 0) > 6 * 3600e3) setTimeout(() => check(true), 3000); }
  else try {
    const [list, keys, arts] = await Promise.all([DB.run('songs', 'readonly', (s) => s.getAll()), DB.run('art', 'readonly', (s) => s.getAllKeys()), DB.run('art', 'readonly', (s) => s.getAll())]);
    keys.forEach((k, i) => art.set(k, { full: URL.createObjectURL(arts[i].full), thumb: URL.createObjectURL(arts[i].thumb), made: arts[i].made }));
    if (list.length) { const was = JSON.parse((() => { try { return localStorage.getItem(KEY); } catch { return null; } })() || '{}').last || null; for (const s of list) songs.set(s.id, s); saved.last = was; refresh(); if (sound.paused) setUp(); render(TABS[tab][0]); layout(true); }
  } catch (e) { console.warn('Nothing can be kept on this device', e); }
  if (first && first !== 'home') { if (TABS.some((t) => t[0] === first)) go(first); else if (first !== 'player' && group(first)) { trail = ['home', first]; route(first); } else go('home'); }
  meter(); document.documentElement.dataset.ready = '1'; shell?.ready();
}
void boot();
}
