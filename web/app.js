/* VORTX: a player for MP3 files kept on the phone.
   The same pages run on the web and inside the Android app. In the app, `Shell` is there: it finds the songs on the
   phone, plays them (also with the screen off), looks up covers and installs updates. See android/app/src/main/java/app/vortx. */
'use strict';
{
const { Spring, Jelly, wake, frames, calm, clamp, mix, smooth, live } = Motion;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const time = (s) => { s = Math.max(0, Math.floor((s || 0) + .001)); const h = s / 3600 | 0, m = (s / 60 | 0) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const shell = window.Shell || null;
window.__safe = (v) => { const [t, b] = v.split(','), r = document.documentElement.style; r.setProperty('--sat', t + 'px'); r.setProperty('--sab', b + 'px'); if (document.documentElement.dataset.ready) fit(); };
if (shell) window.__safe(shell.safe());
const spring = (v, k, c, eps) => new Spring(v, k, c, eps);

const BEAT = '<span class="beat"><s></s><s></s><s></s></span>';
const MARK = '<svg class="mark" viewBox="90 90 844 844" aria-hidden="true"><g transform="rotate(-6 512 512)"><path fill="currentColor" d="M226 166C286 128 364 150 392 218L468 402C484 442 540 442 556 402L632 218C660 150 738 128 798 166C850 200 866 262 842 320L654 768C602 892 422 892 370 768L182 320C158 262 174 200 226 166Z"/><path class="eyes" fill="#0b0b0e" d="M384 578L486 612C486 664 456 690 426 680C394 668 378 628 384 578ZM640 578L538 612C538 664 568 690 598 680C630 668 646 628 640 578Z"/></g></svg>';
$('m-next').innerHTML = $('p-next').innerHTML = I.next; $('p-prev').innerHTML = I.prev; $('p-shuffle').innerHTML = I.shuffle; $('p-queue').innerHTML = I.queue; $('p-lyrics').innerHTML = I.words; $('p-output').innerHTML = I.output; $('p-more').innerHTML = $('p-wmore').innerHTML = I.dots;
$('c-back').firstElementChild.innerHTML = I.back; $('c-more').firstElementChild.innerHTML = I.dots;

/* True while something moves. Heavy work waits until it is over. */
const busy = () => finger >= 0 || bound >= 0 || document.hidden || pulling || !sheet.still || up.v > .02 || performance.now() < calmAt;
let pulling = false, calmAt = 0; const hold = (ms) => { calmAt = Math.max(calmAt, performance.now() + ms); };
/* Pages that are out of date are brought up to date in quiet moments, one at a time. */
let freshJob = 0;
function freshen() {
  clearTimeout(freshJob); freshJob = setTimeout(() => {
    if (busy()) { freshen(); return; }
    const n = all.length && TABS.map((t) => t[0]).find((x) => stale.has(x) && (page || x !== TABS[tab][0] || sheet.v > .99)); if (n) { render(n); dress(n); freshen(); }
  }, 280);
}

/* ---------- What the app remembers ---------- */
const KEY = 'lilt.v1';
const saved = Object.assign({ favs: [], lists: [], plays: {}, last: null, shuffle: false, repeat: 0, samples: true, light: false, fps: false, sort: 'title', hide: [], looks: {}, online: true, haptic: true, tinted: .15, recent: [], real: false, mobile: true, songwords: true, pulse: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
/* Kept in a quiet moment, several changes at once. When the app goes away, at once. */
let saveJob = 0; const saveNow = () => { clearTimeout(saveJob); saveJob = 0; keepNet(); try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* The app works without it. */ } };
const save = () => { if (!saveJob) saveJob = setTimeout(function go() { if (document.documentElement.dataset.ready && !document.hidden && busy()) { saveJob = setTimeout(go, 400); return; } saveNow(); }, 350); };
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
  const own = [...songs.values()].some((s) => !s.sample && !s.online);
  all = [...songs.values()].filter((s) => s.online ? false : shell ? !saved.hide.includes(s.id) : !s.sample || saved.samples || !own);
  albums = new Map();
  for (const s of all) { let a = albums.get(s.ak); if (!a) albums.set(s.ak, a = { key: s.ak, title: s.album || s.title, artist: s.albumArtist || s.artist, year: s.year, genre: s.genre, songs: [], added: 0 }); a.songs.push(s); a.added = Math.max(a.added, s.added); }
  for (const a of albums.values()) { a.songs.sort((x, y) => x.disc - y.disc || x.track - y.track || byTitle(x, y)); if (!a.songs.every((s) => (s.albumArtist || s.artist) === a.artist)) a.artist = 'Various artists'; }
}
/* A cover for songs that have none, drawn from the name so it is always the same. */
function madeUp(name, who = '') {
  let h = 7; for (const c of name) h = (Math.imul(h, 31) + c.codePointAt(0)) | 0; h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = (h ^ h >>> 12) >>> 0;
  const dice = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const N = 700, c = document.createElement('canvas'), g = c.getContext('2d'), hue = Math.floor(dice() * 360), far = [38, 150, 205, 320][Math.floor(dice() * 4)]; c.width = c.height = N;
  g.fillStyle = `hsl(${hue} 64% 18%)`; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 5; i++) { const x = N * (dice() * 1.1 - .05), y = N * (i < 3 ? dice() * .75 : .75 + dice() * .4), r = N * (.48 + dice() * .34), t = (hue + (i % 2 ? far + dice() * 28 : dice() * 34)) % 360, m = g.createRadialGradient(x, y, 0, x, y, r), l = i < 3 ? 60 : 26; m.addColorStop(0, `hsl(${t} 82% ${l}% / .92)`); m.addColorStop(1, `hsl(${t} 82% ${l}% / 0)`); g.fillStyle = m; g.fillRect(0, 0, N, N); }
  const d = g.createLinearGradient(0, N * .35, 0, N); d.addColorStop(0, '#0000'); d.addColorStop(1, '#0000008c'); g.fillStyle = d; g.fillRect(0, 0, N, N);
  const edge = N * .075, room = N - edge * 2, words = name.split(/\s+/); let size = N * .19, lines = [name];
  for (; size > N * .07; size *= .92) { g.font = `900 ${size}px "SF Pro Display",Inter,Roboto,system-ui,sans-serif`; lines = []; let l = ''; for (const w of words) { const n = l ? l + ' ' + w : w; if (l && g.measureText(n).width > room) { lines.push(l); l = w; } else l = n; } lines.push(l); if (lines.length <= 4 && lines.length * size * .98 < N * .62 && lines.every((x) => g.measureText(x).width <= room)) break; }
  g.fillStyle = '#fff'; lines = lines.slice(0, 4); const foot = N - edge - (who ? N * .085 : 0); lines.forEach((l, i) => g.fillText(l, edge, foot - (lines.length - 1 - i) * size * .98 - size * .08, room));
  if (who) { g.font = `500 ${N * .052}px Inter,Roboto,system-ui,sans-serif`; g.fillStyle = '#ffffffcc'; g.fillText(who, edge, N - edge * 1.05, room); }
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', .9));
}
/* An album can have a picture the person chose. It is used wherever the album's cover would be. */
const own1 = (k) => { const n = 'look:album-' + k; return art.has(n) ? n : k; };
const pic = (k, big) => { const a = art.get(own1(k)); return a ? big ? a.full || a.thumb : a.thumb : 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; };

/* ---------- Colours taken from a cover ---------- */
const lab = (r, g, b) => { const f = (c) => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; r = f(r); g = f(g); b = f(b); const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
/* Lightness, strength and hue to #rrggbb. A colour the screen cannot show is made weaker until it can. */
function hex(L, C, h) {
  for (let c = C; ; c -= .006) {
    const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180), l = (L + .3963 * a + .2158 * b) ** 3, m = (L - .1056 * a - .0639 * b) ** 3, s = (L - .0895 * a - 1.2915 * b) ** 3;
    const v = [4.0767 * l - 3.3077 * m + .2310 * s, -1.2684 * l + 2.6098 * m - .3413 * s, -.0042 * l - .7034 * m + 1.7076 * s];
    if (c <= 0 || v.every((x) => x > -.002 && x < 1.002)) return '#' + v.map((x) => { x = clamp(x, 0, 1); return Math.round((x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055) * 255).toString(16).padStart(2, '0'); }).join('');
  }
}
const PLAIN = { deep: '#222229', mid: '#55555f', tint: '#c9ccff', ink: '#f6f5fb', lum: .2, alts: [] };
async function colours(k) {
  const a = art.get(own1(k)); if (!a) return PLAIN;
  return a.pal ||= (async () => {
    const N = 32; let d; try { d = await Poster.pixels(a.thumb); } catch { return PLAIN; }
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]), low = [0, 0, 0, 0], edge = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < N * N; i++) {
      const [L, A, B] = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), C = Math.hypot(A, B), n = bins[((Math.atan2(B, A) / Math.PI + 1) * 12 | 0) % 24], w = C * (L > .22 && L < .94 ? 1 : .25);
      n[0] += w; n[1] += A * w; n[2] += B * w; n[3] += C * w;
      /* The page grows out of the lower edge, so that part counts for its colour, strong colours more than grey. */
      if (i >= N * N * .66) { const q = (.5 + C * 1.6) * (i > N * N * .84 ? 2 : 1); for (const t of [low, edge[((Math.atan2(B, A) / Math.PI + 1) * 6 | 0) % 12]]) { t[0] += L * q; t[1] += A * q; t[2] += B * q; t[3] += q; } }
    }
    const hueOf = (n) => (Math.atan2(n[2], n[1]) * 180 / Math.PI + 360) % 360, order = bins.filter((n) => n[0] > 2).sort((x, y) => y[0] - x[0]), top = order[0], grey = !top || top[0] < 10, hue = top ? hueOf(top) : 270, C = top ? top[3] / top[0] : 0;
    const alts = []; for (const n of order) { const h = hueOf(n); if (alts.every((x) => Math.abs((h - x.h + 540) % 360 - 180) > 32) && alts.length < 5) alts.push({ h, c: n[3] / n[0] }); }
    /* The colour most of the lower edge has. Mixing all of them would give a brown that is not in the picture. */
    const main = edge.reduce((x, y) => y[3] > x[3] ? y : x), lL = low[0] / low[3], lC = Math.hypot(main[1], main[2]) / main[3], lh = (Math.atan2(main[2], main[1]) * 180 / Math.PI + 360) % 360;
    const own = lC > .028, h = own ? lh : hue, soft = grey ? .1 : 1;
    return { ...paint(h, own ? lC : Math.min(C, .06), lL, soft), tint: hex(.82, clamp(C * .9, .06, .15) * soft, hue), mid: hex(.5, Math.min(.15, C) * soft, hue), lum: lL, alts };
  })();
}
const paint = (h, c, L = .5, soft = 1) => ({ deep: hex(clamp(L * .58, .235, .345), clamp(c * 1.12, .022, .112) * soft, h), ink: hex(.955, .026 * soft, h) });
/* The colours of a page: from its picture, or the one the person picked. */
async function theme(k, look) {
  const c = await colours(k); if (look?.hue == null) return c;
  return look.hue < 0 ? { ...c, deep: '#121215', ink: '#f7f6f8', tint: '#e2e2ea', mid: '#3a3a42' } : { ...c, ...paint(look.hue, .095, .53), tint: hex(.83, .125, look.hue), mid: hex(.5, .13, look.hue) };
}

/* ---------- How a playlist or album looks. Everything here can be changed in "Make it yours". ---------- */
/* Name, font, weight, size, line height, letter spacing, capitals */
const FONTS = {
  clean: ['Clean', 'Inter', 700, 1, 1.1, '-.014em'], marker: ['Marker', "'VX marker','Permanent Marker'", 400, 1.32, 1.05, '-.01em'], graffiti: ['Graffiti', "'VX graffiti','Sedgwick Ave Display'", 400, 1.62, .92, '0'],
  bubble: ['Bubble', "'VX bubble','Modak'", 400, 1.72, .84, '.004em'], comic: ['Comic', "'VX comic','Bangers'", 400, 1.55, .96, '.025em'], poster: ['Poster', "'VX poster','Anton'", 400, 1.5, 1.04, '.004em', 'uppercase'],
  groovy: ['Groovy', "'VX groovy','Shrikhand'", 400, 1.36, 1.05, '0'], script: ['Script', "'VX script','Pacifico'", 400, 1.28, 1.3, '0'], elegant: ['Elegant', "'VX elegant','Playfair Display'", 800, 1.3, 1.05, '-.015em'],
  neon: ['Neon', "'VX neon','Monoton'", 400, 1.24, 1.12, '0'], pixel: ['Pixel', "'VX pixel','Silkscreen'", 400, 1.05, 1.05, '-.05em'], gothic: ['Gothic', "'VX gothic','Pirata One'", 400, 1.62, .98, '0'],
  desi: ['देसी', "'VX desi','Yatra One'", 400, 1.3, 1.16, '0'], hand: ['लिखावट', "'VX hand','Kalam'", 700, 1.24, 1.16, '-.01em'],
};
/* In the app the fonts come with it, so they work without internet. */
if (shell) { const s = document.createElement('style'), deva = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF'; s.textContent = Object.entries(FONTS).filter(([k]) => k !== 'clean').map(([k, f]) => `@font-face{font-family:'VX ${k}';font-weight:${f[2]};font-display:swap;src:url(fonts/title/${k}.woff2) format('woff2')}` + (/bubble|desi|hand/.test(k) ? `@font-face{font-family:'VX ${k}';font-weight:${f[2]};font-display:swap;unicode-range:${deva};src:url(fonts/title/${k}-hi.woff2) format('woff2')}` : '')).join(''); document.head.append(s); }
else { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?' + ['Permanent+Marker', 'Sedgwick+Ave+Display', 'Modak', 'Bangers', 'Anton', 'Shrikhand', 'Pacifico', 'Playfair+Display:wght@800', 'Monoton', 'Silkscreen', 'Pirata+One', 'Yatra+One', 'Kalam:wght@700'].map((f) => 'family=' + f).join('&') + '&display=swap'; document.head.append(l); }
const PRESET = { 'list-favs': { font: 'marker', lay: 'side' }, 'list-recent': { font: 'poster', lay: 'mid' }, 'list-most': { font: 'graffiti', lay: 'mid' }, 'album-tide': { font: 'bubble', lay: 'mid' }, 'album-leaves': { font: 'graffiti', lay: 'side' }, 'album-ferry': { font: 'neon', lay: 'mid' }, 'album-dunes': { font: 'groovy', lay: 'side' }, 'album-bloom': { font: 'comic', lay: 'mid' } };
const lookOf = (id) => ({ font: 'clean', lay: 'row', size: 1, ...PRESET[id], ...saved.looks[id] });
const lettering = (l) => { const f = FONTS[l.font] || FONTS.clean; return `--ff:${f[1]};--fw:${f[2]};--fz:${(f[3] * (l.size || 1)).toFixed(3)};--fl:${f[4]};--fs:${f[5]};--fc:${f[6] || 'none'}`; };
/* The picture of a page: the person's own, or else a cover. */
const faceOf = (id, g) => art.has('look:' + id) ? 'look:' + id : g.art || g.songs[g.list === 'recent' ? 0 : g.list === 'most' ? Math.min(1, g.songs.length - 1) : 0]?.ak;
/* Lays a poster into a box: the small cover at once, the drawn one as soon as it is ready. */
async function melt(box, k, look, o) {
  if (!box) return; const c = await theme(k, look), key = [pic(k, 1), c.deep, o.w, o.h, o.top].join(); if (box.dataset.key === key) return; box.dataset.key = key;
  const cv = document.createElement('canvas'), ok = await Poster.draw(cv, pic(k, 1), { ...o, deep: c.deep, lum: c.lum, still: () => box.dataset.key === key }).catch(() => false);
  if (!ok) return; const old = [...box.children]; box.append(cv); void cv.offsetWidth; cv.classList.add('on'); setTimeout(() => old.forEach((x) => x.remove()), 520);
}
const posterBox = (k, id = '') => `<div class="poster" ${id && `id="${id}"`} style="height:${posterH()}px"><img class="q" alt="" src="${esc(pic(k))}" style="top:${topY()}px;height:${side}px"></div>`;
/* Where pictures begin (just under the top edge, softened behind the clock) and how big they are. */
let side = 360; const sat = () => parseFloat(getComputedStyle($('fade')).height) - 66 || 0, topY = () => Math.round(sat() * .55), posterH = () => Math.round(topY() + side * 1.26);
const pageMelt = (box, k, look) => melt(box, k, look, { w: vw, h: posterH(), top: topY(), tall: side, melt: Poster.PAGE, shade: .16 });
/* ---------- Pieces of the pages ---------- */
const img = (k, big, extra = '') => `<img alt="" src="${esc(pic(k, big))}" data-k="${esc(k)}" decoding="async" draggable="false" ${extra}>`;
/* "Intentions (feat. Quavo)" is shown on two lines. */
const FEAT = /^(.+?)\s*[([]\s*((?:feat|ft|with)\b\.?\s+[^)\]]+)[)\]]\s*(.*)$/i;
const row = (s, from, o = {}) => {
  const f = o.num != null && FEAT.exec(s.title), title = f ? `${f[1]} ${f[3]}`.trim() : s.title, two = o.num == null || o.who ? s.artist : f ? f[2].replace(/^(feat|ft)\b\.?/i, 'feat.') : '';
  return `<div class="row" role="button" tabindex="0" data-song="${esc(s.id)}" data-from="${esc(from)}">${o.num != null ? `<span class="num">${String(o.num).padStart(2, '0')}</span>` : `<span class="art">${img(s.ak)}${BEAT}</span>`}<div class="txt"><b class="cut">${esc(title)}</b>${two || s.online ? `<span class="cut">${badge(s)}${esc(two || s.artist)}</span>` : ''}</div>${o.time ? `<span class="time">${time(s.dur)}</span>` : ''}${o.plain ? '' : `<button class="dots" data-act="song-menu" data-id="${esc(s.id)}" aria-label="Options for ${esc(s.title)}">${I.dots}</button>`}</div>`;
};
const card = (a) => `<button class="card" data-go="album-${esc(a.key)}">${img(a.key)}<b class="cut">${esc(a.title)}</b><span class="cut">${esc(a.artist)}</span></button>`;
const head = (t) => `<div class="head"><h1>${t}</h1></div>`;
/* A playlist as a tall poster. Its picture is drawn after it is on the page. Favourites has a star of its own until the
   person gives it a photo. */
const starry = (id) => id === 'list-favs' && !art.has('look:' + id);
const post = (id) => { const g = group(id), l = lookOf(id), s = starry(id); return `<button class="post ${l.lay === 'mid' || s ? 'mid' : ''}${g.songs.length && !s ? '' : ' bare ' + (g.list || '')}" data-go="${esc(id)}" style="${lettering(l)}">${s ? `<span class="pic">${I.starred}</span>` : ''}<span class="in"><b>${esc(g.title)}</b><span>${many(g.songs.length, 'song')}</span></span></button>`; };
function hang(inside) {
  inside.querySelectorAll('.post[data-go],.wave[data-k]').forEach(async (b) => {
    const wave = b.classList.contains('wave'), id = b.dataset.go, g = !wave && group(id), k = wave ? b.dataset.k : g && !starry(id) && faceOf(id, g); if (!k) return; const look = wave ? null : lookOf(id), c = await theme(k, look), w = b.offsetWidth, h = b.offsetHeight; if (!w) return;
    b.style.setProperty('--pd', c.deep); b.style.setProperty('--pi', c.ink); b.style.setProperty('--c', c.mid); const cv = document.createElement('canvas');
    if (await (wave ? Poster.wash(cv, pic(k, 1), { w, h, deep: c.deep, light: .30 }) : Poster.draw(cv, pic(k, w > 150), { w, h, top: 0, deep: c.deep, lum: c.lum, melt: Poster.CARD })).catch(() => false)) b.prepend(cv);
  });
}
const face1 = (n, s) => `<button class="face" data-go="${esc(artistId(n))}">${img(s.ak)}<b class="cut">${esc(n)}</b></button>`;
const LISTS = {
  favs: ['Favourites', () => saved.favs.map((i) => songs.get(i)).filter((s) => s && (s.online || all.includes(s)))],
  recent: ['Recently added', () => [...all].sort((a, b) => b.added - a.added).slice(0, 100)],
  most: ['On repeat', () => all.filter(plays).sort((a, b) => plays(b) - plays(a)).slice(0, 50)],
};
const artistId = (a) => 'artist-' + slug(a);
const genreId = (g) => 'genre-' + encodeURIComponent(g).replace(/[^\w]/g, '');
function group(id) {
  if (id === 'net') return { title: 'Online', songs: netFound() }; if (id.startsWith('net-')) return nets.get(id) || null;
  if (id === 'all') return { title: 'Songs', songs: sorted() };
  if (id.startsWith('album-')) { const a = albums.get(id.slice(6)); return a && { ...a, art: a.key }; }
  if (id.startsWith('artist-')) { const l = all.filter((s) => artistId(s.artist) === id).sort((a, b) => plays(b) - plays(a) || byTitle(a, b)); return l.length ? { title: l[0].artist, songs: l, art: l[0].ak, person: true } : null; }
  if (id.startsWith('radio-')) { const r = stations().find((x) => x.id === id); return r && { title: r.name, songs: r.pool, art: r.k }; }
  if (id.startsWith('genre-')) { const l = all.filter((s) => genreId(s.genre || 'Other') === id); return l.length ? { title: l[0].genre || 'Other', songs: l, art: l[0].ak } : null; }
  if (id.startsWith('list-')) { const k = id.slice(5), l = LISTS[k]; if (l) return { title: l[0], songs: l[1](), list: k }; const u = saved.lists.find((x) => x.id === k); return u && { title: u.name, songs: u.ids.map((i) => songs.get(i)).filter(Boolean), list: k, own: u }; }
  if (id === 'found') return { title: 'Search', songs: found };
  return null;
}
const sorted = () => { const l = [...all]; return saved.sort === 'artist' ? l.sort((a, b) => a.artist.localeCompare(b.artist) || byTitle(a, b)) : saved.sort === 'new' ? l.sort((a, b) => b.added - a.added) : l.sort(byTitle); };
/* What kind of file it is. "Lossless" only when it really is. */
const isPure = (s) => /^(flac|alac|wav|aiff?|ape|dsf|dff)$/i.test(s?.fmt || '');
/* The badge reads Lossless, as the person wants it. A tap on it, or a switch in Settings, shows what the file really is. */
const kind = (s, long, real = saved.real) => s?.online ? I.net + esc(place2(s)) : isPure(s) || !real ? I.pure + 'Lossless' : I.bars + (s?.fmt || 'MP3') + (long && s?.kbps ? ` ${s.kbps} kbps` : '');
/* The first start, and a phone without songs. */
const welcome = (title) => (title ? head(title) : '') + `<div class="hello">${MARK}` + (!shell || access === 'yes'
  ? `<h1>${scanning ? 'Looking for your songs' : 'No songs found yet'}</h1><p>${scanning ? 'This takes a moment the first time.' : 'Copy MP3 files to the Music or Download folder on this phone. They show up here by themselves.'}</p>${scanning ? '' : '<button class="pill fill" data-act="add">Look again</button>'}`
  : `<h1>Your songs, in glass</h1><p>VORTX plays the music that is already on this phone. Your files stay here. Covers are looked up online by song name.</p><button class="pill fill" data-act="allow">Show my songs</button>`) + '</div>';
/* Radio: endless mixes made from the person's own songs. */
let mixes = null;
function stations() {
  if (mixes) return mixes; const out = [], by = (f) => { const m = new Map(); for (const s of all) { const k = f(s); if (k && !/^unknown artist$/i.test(k)) m.set(k, [...(m.get(k) || []), s]); } return [...m].sort((a, b) => b[1].length - a[1].length); }, love = (l) => [...l].sort((a, b) => plays(b) - plays(a) || b.added - a.added)[0].ak;
  if (all.length) out.push({ id: 'radio-mine', name: 'My Station', small: 'Everything you have, what you love most often', pool: [...all, ...all.filter((s) => plays(s) > 1 || isFav(s.id))], k: love(all), big: true });
  const old = [...all].sort((a, b) => plays(a) - plays(b)).slice(0, Math.max(12, all.length / 3 | 0)); if (all.length > 5) out.push({ id: 'radio-lost', name: 'Lost and Found', small: 'Songs you have not played for a while', pool: old, k: old[old.length / 2 | 0].ak, big: true });
  const fresh = [...all].sort((a, b) => b.added - a.added).slice(0, 40); if (all.length > 3) out.push({ id: 'radio-new', name: 'Fresh Radio', small: 'Your newest songs', pool: fresh, k: fresh[0].ak, big: true });
  for (const [a, l] of by((s) => s.artist).slice(0, 16)) out.push({ id: 'radio-a' + slug(a), name: a + ' Radio', person: a, small: many(l.length, 'song'), pool: l, k: l[0].ak });
  for (const [a, l] of by((s) => s.genre).slice(0, 12)) out.push({ id: 'radio-g' + slug(a), name: a, small: many(l.length, 'song'), pool: l, k: l[0].ak, genre: true });
  return mixes = out;
}
/* Long enough to run all night, and never the same song twice in a row. */
function tune(id) { const r = stations().find((x) => x.id === id); if (!r) return; const ids = [], pool = r.pool.map((s) => s.id); while (ids.length < 250) { const l = mixUp(pool); if (l[0] === ids[ids.length - 1] && l.length > 1) l.push(l.shift()); ids.push(...l); if (pool.length < 2 && ids.length > 20) break; } playList(ids, 0, { mix: false }); toast(r.name); }
const wave = (r) => `<button class="wave" data-tune="${esc(r.id)}" data-k="${esc(r.k)}"><em>${I.radio}</em><span><b class="cut">${esc(r.name)}</b><small>${esc(r.small)}</small></span><i>${I.play}</i></button>`;
function heroNow() { if (tab || page) stale.add('home'); }
const decade = (s) => +s.year > 1900 ? Math.floor(+s.year / 10) * 10 + 's' : '';
const draw = {
  home() {
    if (!all.length) return welcome();
    const fresh = [...albums.values()].sort((a, b) => b.added - a.added), heard = saved.recent.map((k) => albums.get(k)).filter(Boolean), loved = [...all].sort((a, b) => plays(b) - plays(a) || (a.id > b.id ? 1 : -1)).slice(0, 12), cols = []; for (let i = 0; i < loved.length; i += 3) cols.push(loved.slice(i, i + 3));
    const lists = ['list-favs', ...saved.lists.map((u) => 'list-' + u.id), 'list-recent', all.some(plays) && 'list-most'].filter(Boolean), r = stations();
    return news() + `<div class="shelf">${lists.map(post).join('')}<button class="post new" data-act="new-list"><span>${I.plus}New playlist</span></button></div>`
      + (heard.length ? `<h2>Recently played</h2><div class="shelf">${heard.slice(0, 14).map(card).join('')}</div>` : '') + `<h2 data-go="radio">Made for you${I.into}</h2>${wave(r[0])}`
      + `<h2 data-go="albums">New in your library${I.into}</h2><div class="shelf">${fresh.slice(0, 14).map(card).join('')}</div><h2>Songs for you</h2><div class="shelf">${cols.map((c) => `<div class="col">${c.map((x) => row(x, 'list-most-all')).join('')}</div>`).join('')}</div>`
      + (all.every((x) => x.sample) ? `<div class="note">These twelve songs are samples made for VORTX.<br><button data-act="add">Add your own MP3s</button></div>` : '');
  },
  radio() {
    if (!all.length) return welcome(); const r = stations(), big = r.filter((x) => x.big), people = r.filter((x) => x.person), g = r.filter((x) => x.genre);
    return big.map((x) => wave(x)).join('<div style="height:14px"></div>') + (people.length ? `<h2>Artist stations</h2><div class="shelf">${people.map((x) => `<button class="face" data-tune="${esc(x.id)}">${img(x.k)}<b class="cut">${esc(x.person)}</b></button>`).join('')}</div>` : '')
      + (g.length ? `<h2>By genre</h2><div class="tiles">${g.map((x) => `<button class="tile" data-k="${esc(x.k)}" data-tune="${esc(x.id)}">${img(x.k)}<b>${esc(x.name)}</b></button>`).join('')}</div>` : '');
  },
  library() {
    const l = (id, icon, t) => `<button data-go="${id}">${icon}<span>${t}</span><i>${I.into}</i></button>`, fresh = [...albums.values()].sort((a, b) => b.added - a.added);
    return `<div class="lib">${l('lists', I.lists, 'Playlists')}${l('artists', I.artists, 'Artists')}${l('albums', I.albums, 'Albums')}${l('songs', I.songs, 'Songs')}${l('genres', I.genres, 'Genres')}${shell ? '' : `<button data-act="add">${I.plus}<span>Add MP3 files</span></button>`}</div>`
      + (fresh.length ? `<h2>Recently added</h2><div class="grid">${fresh.slice(0, 40).map(card).join('')}</div>` : welcome());
  },
  explore() {
    if (!all.length) return welcome();
    const years = new Map(); for (const s of all) { const d = decade(s); if (d) years.set(d, [...(years.get(d) || []), s]); }
    const people = new Map(); for (const s of all) if (!people.has(s.artist)) people.set(s.artist, s);
    return genreTiles() + `<h2 data-go="artists">Artists${I.into}</h2><div class="shelf">${[...people].slice(0, 20).map(([n, s]) => face1(n, s)).join('')}</div>`
      + (years.size > 1 ? `<h2>Through the years</h2><div class="tiles">${[...years].sort().reverse().map(([d, l]) => `<button class="tile" data-k="${esc(l[0].ak)}" data-find="${esc(d)}">${img(l[0].ak)}<b>${d}</b></button>`).join('')}</div>` : '')
      + `<h2>More to hear</h2><div class="grid">${[...albums.values()].sort((a, b) => a.added - b.added).slice(0, 12).map(card).join('')}</div>`;
  },
  search() {
    if (NET.on) return netPage(); const t = $('q').value.trim().toLowerCase(), online = shell && t ? `<div class="pair" style="margin-top:16px"><button class="pill" data-act="net" data-net="there">${I.net}Search online</button></div>` : '';
    if (!t) return swap() + genreTiles() + `<h2 data-go="artists">Artists${I.into}</h2>` + artistRows(30);
    const words = t.split(/\s+/); found = all.filter((s) => { const h = `${s.title} ${s.artist} ${s.album} ${s.genre} ${decade(s)}`.toLowerCase(); return words.every((w) => h.includes(w)); }).sort((a, b) => b.title.toLowerCase().startsWith(t) - a.title.toLowerCase().startsWith(t) || byTitle(a, b)).slice(0, 200);
    const al = [...albums.values()].filter((a) => words.every((w) => `${a.title} ${a.artist}`.toLowerCase().includes(w)));
    return swap() + (found.length ? (al.length ? `<div class="shelf" style="margin-bottom:12px">${al.slice(0, 12).map(card).join('')}</div>` : '') + `<div class="rows">${found.map((s) => row(s, 'found')).join('')}</div>` : `<div class="empty"><b>Nothing matches “${esc($('q').value.trim())}”</b>Try part of a title, an artist or an album.</div>`) + online;
  },
};
/* The lists behind Library. Each is a page of its own. */
const artistRows = (n) => { const m = new Map(); for (const s of all) m.set(s.artist, [...(m.get(s.artist) || []), s]); return `<div class="rows">${[...m].sort((a, b) => a[0].localeCompare(b[0])).slice(0, n).map(([a, l]) => `<div class="row" role="button" tabindex="0" data-go="${esc(artistId(a))}"><span class="art">${img(l[0].ak, 0, 'style="border-radius:50%"')}</span><div class="txt"><b class="cut">${esc(a)}</b><span class="cut">${many(l.length, 'song')}</span></div></div>`).join('')}</div>`; };
function genreTiles() { const g = new Map(); for (const s of all) if (!g.has(s.genre || 'Other')) g.set(s.genre || 'Other', s); return `<div class="tiles">${[...g].slice(0, 60).map(([n, s]) => `<button class="tile" data-k="${esc(s.ak)}" data-go="${esc(genreId(n))}">${img(s.ak)}<b>${esc(n)}</b></button>`).join('')}</div>`; }
const SUBS = {
  songs: ['Songs', () => { const l = sorted(), b = (k, t) => `<button data-sort="${k}" aria-pressed="${saved.sort === k}">${t}</button>`; return `<div class="pair"><button class="pill fill" data-play="all">${I.play}Play</button><button class="pill" data-mix="all">${I.shuffle}Shuffle</button></div><div class="sorts">${b('title', 'Title')}${b('artist', 'Artist')}${b('new', 'Newest')}</div><div class="rows">${l.map((s) => row(s, 'all')).join('')}</div><div class="note">${many(l.length, 'song')}, ${length(l)}</div>`; }],
  albums: ['Albums', () => `<div class="grid">${[...albums.values()].sort((a, b) => a.title.localeCompare(b.title)).map(card).join('')}</div>`],
  lists: ['Playlists', () => `<div class="grid"><button class="post new" data-act="new-list"><span>${I.plus}New playlist</span></button>${[...saved.lists.map((u) => 'list-' + u.id), ...Object.keys(LISTS).map((k) => 'list-' + k)].map(post).join('')}</div>`],
  artists: ['Artists', () => artistRows(5000)], genres: ['Genres', genreTiles],
};
const paintTiles = (v) => v.querySelectorAll('.tile[data-k]').forEach(async (e) => e.style.setProperty('--c', (await colours(e.dataset.k)).mid));
let found = [];

/* ---------- Moving between pages ---------- */
const TABS = [['home', 'Home', I.home], ['radio', 'Radio', I.radio], ['library', 'Library', I.library], ['explore', 'Explore', I.explore], ['search', 'Search', I.search]];
let tab = 0, page = '', small = false, trail = ['home'];
const view = () => $(page ? 'page' : TABS[tab][0]);
const stale = new Set(TABS.map((t) => t[0]));
/* Drawn while hidden, a page has no size yet, so posters are laid in once it shows. */
function render(name) { const v = $(name), y = v.scrollTop; v.innerHTML = draw[name](); v.scrollTop = y; stale.delete(name); mark(v); paintTiles(v); }
function dress(name) { hang($(name)); }
function refresh() { index(); mixes = null; TABS.forEach((t) => stale.add(t[0])); if (page) SUBS[page] || group(page) ? void openPage(page, true) : back(); else { render(TABS[tab][0]); dress(TABS[tab][0]); } }
function showTab(i) {
  const was = view(), name = TABS[i][0]; page = ''; tab = i; small = false;
  const drawn = stale.has(name); if (drawn) render(name);
  for (const v of document.querySelectorAll('.view')) v.hidden = v !== view();
  if (drawn) dress(name);
  if (view() !== was && !calm.matches) view().animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
  cells(); crown(); layout(); topFade(); freshen();
}
let source = null;
async function openPage(id, quiet) {
  if (SUBS[id]) {
    const p = $('page'), y = quiet ? p.scrollTop : 0, [name, body] = SUBS[id]; page = id; p.className = 'view plain'; for (const k of ['pd', 'pi', 'pt', 'pb']) p.style.removeProperty('--' + k);
    p.innerHTML = `<h1 class="big-t">${name}</h1>` + (all.length ? body() : welcome()); for (const v of document.querySelectorAll('.view')) v.hidden = v !== p; hang(p); paintTiles(p); p.scrollTop = y; mark(p); crown(); topFade();
    if (!quiet) { small = false; layout(); if (!calm.matches) p.animate([{ opacity: 0, transform: 'translateX(34px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
    return;
  }
  const g = group(id); if (!g) return go(TABS[tab][0]);
  const p = $('page'), look = lookOf(id), k = faceOf(id, g), c = await theme(k, look), y = quiet ? p.scrollTop : 0, far = id.startsWith('net-'), isAlbum = id.startsWith('album-') || !!g.album, n = g.songs.length, one = g.songs[0];
  page = id; p.className = 'view ' + (k && look.lay !== 'row' ? look.lay : 'base'); for (const [a, v] of [['pd', c.deep], ['pi', c.ink], ['pt', c.tint], ['pb', look.lay === 'side' ? c.ink : '#fff']]) p.style.setProperty('--' + a, v);
  const about = [isAlbum && g.genre, isAlbum && g.year, isAlbum ? n && `<span style="display:inline-flex;align-items:center;gap:3px">${kind(one)}</span>` : far ? esc(g.about) : many(n, 'song')].filter(Boolean).join('<span>·</span>');
  const starred = n && g.songs.every((s) => isFav(s.id)), more = isAlbum && !far ? [...albums.values()].filter((a) => a.key !== g.key) : [], same = more.filter((a) => a.artist === g.artist && a.artist !== 'Unknown artist');
  const keep = quiet && p.querySelector('.poster'), old = keep && keep.dataset.face === k + pic(k) ? keep : null;
  p.innerHTML = (k ? posterBox(k) + `<div style="height:${Math.round(topY() + side * (look.lay === 'mid' ? .955 : 1.035))}px"></div>` : '')
    + `<div class="info" style="${lettering(look)}"><div class="words"><h1>${esc(g.title)}</h1>${g.artist ? `<button class="by cut" ${far ? g.who ? `data-act="net" data-net="who" data-id="${esc(g.who.id)}"` : '' : `data-go="${esc(artistId(g.songs[0].artist))}"`}>${esc(g.artist)}</button>` : ''}<div class="sub">${about}</div></div>`
    + (n ? `<div class="acts"><button class="ring star" data-act="fav-all" aria-label="Add all to favourites">${starred ? I.starred : I.star}</button>${far ? '' : `<button class="ring down" data-act="covers" aria-label="Get the best cover">${I.down}</button>`}<span class="gap"></span><button class="ring shuf" data-mix="${esc(id)}" aria-label="Shuffle">${I.shuffle}</button><button class="big" data-play="${esc(id)}" aria-label="Play">${I.play}</button><button class="go" data-play="${esc(id)}">${I.play}Play</button></div>` : '') + '</div>'
    + (n ? `<div class="rows">${g.songs.map((s, i) => row(s, id, isAlbum ? { num: s.track || i + 1, time: 1, plain: 1, who: far || g.artist === 'Various artists' } : { time: 1, plain: 1 })).join('')}</div><div class="foot"><span>${many(n, 'song')}</span><span>${n > 9 ? length(g.songs) : time(g.songs.reduce((t, s) => t + (s.dur || 0), 0))}</span><small>${kind(one, isAlbum)}</small>${isAlbum && g.year ? `<small class="plain">${esc(g.year)} ${esc(g.artist)}</small>` : ''}</div>` : far ? g.wait > 0 || g.note ? `<div class="note">${esc(g.note || 'Looking…')}</div>` : '' : `<div class="empty"><b>No songs here yet</b>${g.list === 'favs' ? 'Tap the star on a song you love.' : g.list === 'most' ? 'Play a few songs and they show up here.' : 'Hold any song, then choose “Add to a playlist”.'}</div>`)
    + (more.length ? `<div class="more"><h2>${same.length ? 'More by ' + esc(g.artist) : 'More albums'}${I.into}</h2><div class="shelf">${(same.length ? same : more.sort((a, b) => b.added - a.added)).slice(0, 12).map(card).join('')}</div></div>` : '')
    + (far && g.shelves.length ? `<div class="more">${g.shelves.map(([t, l]) => `<h2>${esc(t)}</h2><div class="shelf">${l}</div>`).join('')}</div>` : '');
  for (const v of document.querySelectorAll('.view')) v.hidden = v !== p;
  const box = p.querySelector('.poster'); if (box) { if (old) { box.replaceWith(old); old.style.height = posterH() + 'px'; } const b = old || box; b.dataset.face = k + pic(k); void pageMelt(b, k, look); }
  p.scrollTop = y; mark(p); crown(); topFade();
  if (!quiet) { small = true; layout(); fly(p); if (n && !saved.held) { saved.held = true; save(); setTimeout(() => { if (page === id && !document.body.classList.contains('sheeted')) toast('Hold a song for more options'); }, 900); } }
}
const length = (l) => { const m = Math.round(l.reduce((n, s) => n + (s.dur || 0), 0) / 60); return m > 59 ? `${m / 60 | 0} hr ${m % 60} min` : many(Math.max(1, m), 'minute'); };
/* The cover you tapped grows into the page. */
function fly(p) {
  const el = p.querySelector('.poster'), from = source; source = null;
  if (calm.matches) return;
  if (from && el) {
    const s = from.width / vw, t = topY(), cut = Math.max(0, side - from.height / s) / 2, h = posterH();
    p.animate([{ backgroundColor: 'transparent' }, { backgroundColor: 'transparent', offset: .1 }, {}], { duration: 420 });
    el.animate([{ transform: `translate(${from.left}px,${from.top - (t + cut) * s}px) scale(${s})`, clipPath: `inset(${t + cut}px 0 ${h - t - side + cut}px round ${10 / s}px)`, transformOrigin: '0 0' }, { transform: 'none', clipPath: 'inset(0 0 0 round 0px)', transformOrigin: '0 0' }], { duration: 460, easing: 'cubic-bezier(.22,1.06,.3,1)' });
  } else p.animate([{ opacity: 0, transform: 'translateX(26px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1)' });
  [...p.children].slice(2).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 40 + Math.min(i, 4) * 40, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
}
const crown = () => { $('c-back').classList.toggle('off', !page); $('c-more').classList.toggle('off', !page || !!SUBS[page]); $('top').classList.toggle('off', !!page); $('top-t').textContent = TABS[tab][1]; };
function myPhoto() { const k = 'look:me'; $('me').innerHTML = art.has(k) ? `<img alt="" src="${esc(pic(k))}">` : I.me; }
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
  if (t >= 0) { if (t !== tab || page || $(name).hidden) showTab(t); }
  else if (name !== page || $('page').hidden) void openPage(name);
}
addEventListener('hashchange', () => { const n = decodeURIComponent(location.hash.slice(1)) || 'home'; if (n === trail[trail.length - 2]) trail.pop(); else if (n !== trail[trail.length - 1]) trail.push(n); route(n); });
/* ---------- Glass: the dock ---------- */
/* Measured from the reference: bar 68, song bar 54, folded 46, 8 between them. The mark on a tab is a circle of 60; lifted it
   is a drop of clear glass of 86, bigger than the bar. */
const H = 68, h = 46, HM = 54, GAP = 8, LR = 88, REST = 60, FULL = 86, PAD = 4, BIG = 1.12;
const G = { tabs: new Glass.Pill($('tabs'), H), side: new Glass.Pill($('side'), h), mini: new Glass.Pill($('mini'), HM) };
const pane = new Glass.Sheet($('pane'));
const lensGlass = new Glass.Lens($('lens'), LR, LR, { depth: 12, power: 23, split: .28 });
let W = 0, X = 0;
const tw = spring(0, 380, 34), th = spring(H, 420, 36), ink = spring(1, 380, 34, .004), sx = spring(0, 380, 33), sw = spring(h, 360, 33), sa = spring(0, 520, 42, .004), mx = spring(0, 400, 33), my = spring(H + GAP, 360, 32), mw = spring(0, 400, 33), ma = spring(1, 380, 34, .004), mh = spring(HM, 380, 33);
/* The drop of glass that marks a tab: where it is, how far it is lifted, and how it is stretched right now. */
const lx = spring(0, 420, 30), up = spring(0, 420, 27, .003), drop = new Jelly(240, 15);
let finger = -1, bound = -1, hot = -1;
const cell = () => (W - PAD * 2) / 5, centre = (i) => PAD + (i + .5) * cell(), nearest = (x) => clamp(Math.floor((x - PAD) / cell()), 0, 4);
$('ink').lastElementChild.innerHTML = $('zoom').firstElementChild.innerHTML = TABS.map((t) => `<div>${t[2]}<span>${t[1]}</span></div>`).join('');
$('hit').innerHTML = TABS.map((t, i) => `<button role="tab" aria-label="${t[1]}" data-tab="${i}"></button>`).join('');
const rows = [$('ink').lastElementChild, $('zoom').firstElementChild];
function cells() { [...rows[0].children].forEach((c, i) => c.classList.toggle('on', i === tab || i === hot)); [...$('hit').children].forEach((c, i) => c.setAttribute('aria-selected', i === tab)); $('solo').innerHTML = TABS[tab === 4 ? lastTab : tab][2]; if (tab !== 4) lastTab = tab; }
let lastTab = 0;
const mode = () => small ? 'small' : tab === 4 && !page ? 'search' : 'full';
function layout(now) {
  const m = mode(), has = !!cur(), full = m === 'full';
  const aim = [[tw, full ? W : h], [th, full ? H : h], [ink, full ? 1 : 0], [sx, m === 'search' ? h + GAP : W - h - (full ? 7 : 0)], [sw, m === 'search' ? W - h - GAP : h], [sa, full ? 0 : 1], [mx, m === 'small' ? h + GAP : 0], [my, full ? H + GAP : m === 'search' ? h + GAP : 0], [mw, m === 'small' ? W - (h + GAP) * 2 : W], [ma, has ? 1 : 0], [mh, m === 'small' ? h : HM]];
  if (full) { if (finger < 0 && bound < 0) lx.to = centre(tab); } else { up.to = 0; bound = -1; }
  for (const [s, v] of aim) now ? s.jump(v) : s.to = v;
  if (now) lx.jump(centre(tab));
  $('hit').style.display = full ? '' : 'none'; $('solo').style.pointerEvents = full ? 'none' : ''; $('solo').tabIndex = full ? -1 : 0; $('side').style.pointerEvents = full ? 'none' : ''; $('q').tabIndex = m === 'search' ? 0 : -1; $('q').style.pointerEvents = m === 'search' ? '' : 'none'; $('q').disabled = m !== 'search';
  if (now) { drawDock(); drawPlayer(); } else wake(); if (isTube(cur()?.id)) putTube();
}
const px = (v) => v.toFixed(2);
const show = (el, a) => { const v = a > .012 ? 'visible' : 'hidden', o = a > .995 ? '1' : a.toFixed(3); if (el._v !== v) el.style.visibility = el._v = v; if (el._a !== o) el.style.opacity = el._a = o; };
const at = (el, x, y, more = '') => { const t = `translate3d(${px(x)}px,${px(y)}px,0)${more}`; if (el._t !== t) el.style.transform = el._t = t; };
let holed = false;
const put = (el, name, v) => { if (el[name] !== v) { el[name] = v; return true; } return false; };
const paned2 = {};
/* When nothing changes its shape, one sheet of glass does the work of all pieces. */
const parts = [tw, th, ink, sx, sw, sa, mx, my, mw, ma, mh];
let paneJob = 0, paned = false;
function gather() {
  const still = sheet.v === 0 && parts.every((s) => s.still);
  /* Under the moving player the bar slides away: nobody sees it bend then, so it does not. */
  const under = sheet.v > 0; if (put(paned2, 'under', under)) { for (const k in G) G[k].rest(under || paned); $('fade').style.visibility = under ? 'hidden' : ''; }
  if (!still) { clearTimeout(paneJob); paneJob = 0; if (paned) { paned = false; for (const k in G) G[k].rest(under); pane.hide(); } return; }
  if (paned || paneJob) return;
  paneJob = setTimeout(() => {
    paneJob = 0; if (sheet.v !== 0 || !parts.every((s) => s.still)) return;
    const R = Math.round, all2 = R(Math.max(th.v, my.v + mh.v)), box = (x, y, w, b) => [R(x), all2 - R(y) - R(b), R(w), R(b)], l = [box(0, 0, clamp(tw.v, h, W), th.v)]; if (ma.v > .5) l.push(box(mx.v, my.v, Math.max(120, mw.v), mh.v)); if (sa.v > .5) l.push(box(sx.v, 0, Math.max(h, sw.v), h));
    if (pane.show(W, all2, l)) { paned = true; for (const k in G) G[k].rest(true); }
  }, 90);
}
function drawDock() {
  const away = clamp(sheet.v, 0, 1), u = clamp(up.v, 0, 1.15), t = clamp(u, 0, 1), down = away * 150, i = clamp(ink.v, 0, 1);
  gather();
  G.tabs.size(clamp(tw.v, h, W), th.v); at($('tabs'), 0, down);
  at($('ink'), 0, down - Math.min(0, th.v - H)); show($('ink'), smooth(.72, 1, i));
  show($('solo'), 1 - smooth(.08, .5, i)); at($('solo'), 0, down);
  G.side.size(Math.max(h, sw.v), h); at($('side'), sx.v, down); show($('side'), clamp(sa.v, 0, 1));
  const f = smooth(150, 250, sw.v).toFixed(2); if (put($('q'), '_o', f)) $('q').style.opacity = $('clear').style.opacity = f;
  G.mini.size(Math.max(120, mw.v), mh.v); at($('mini'), mx.v, -my.v); { const k = clamp((mh.v - h) / (HM - h), 0, 1).toFixed(3); if (put($('mini'), '_k', k)) $('mini').style.setProperty('--k', k); }
  show($('mini'), clamp(ma.v, 0, 1) * (1 - smooth(.06, .2, away)));
  const nx = smooth(W - 90, W - 20, mw.v).toFixed(2), n = $('m-next'); if (put(n, '_n', nx)) { n.style.opacity = nx; n.style.width = nx * 42 + 'px'; }
  /* A drop keeps its volume: moving, it is drawn out a little along its way and gets flatter by as much. */
  drop.feel(Math.abs(lx.s) / 2200 * t); const q = clamp(drop.q.v, -.6, 1) * t, wide = 1 + .13 * q, tall = 1 - .10 * q, d = mix(REST, FULL, u), w = d * wide, v = d * tall, cx = lx.v;
  const on = u > .02 && i > .4, clear = smooth(.10, .62, u), a = w / LR, b = v / LR;
  /* At rest: a round, frosted, brighter spot. Lifted: clear glass. They melt into each other. */
  at($('frost'), cx - REST / 2, down, ` scale(${(w / REST).toFixed(4)},${(v / REST).toFixed(4)})`); show($('frost'), (1 - clear) * smooth(.55, 1, i));
  lensGlass.lift(on ? 1 : 0);
  if (on) {
    const place = ` scale(${a.toFixed(4)},${b.toFixed(4)})`, z = mix(1, BIG, t) / BIG, x = (cx - PAD) * BIG;
    at($('lens'), cx - LR / 2, down, place); at($('zoom'), cx - LR / 2, down, place); if (put($('lens'), '_o', clear.toFixed(2))) { $('lens').style.opacity = clear.toFixed(2); $('zoom').style.opacity = smooth(0, .3, u).toFixed(2); }
    if ($('zoom').style.visibility !== 'visible') $('zoom').style.visibility = 'visible';
    /* The row inside the drop is drawn larger from the start, so it is only moved here and stays sharp. */
    rows[1].style.transform = `translate3d(${(LR / 2 - x * z / a).toFixed(2)}px,${(LR / 2 - H / 2 * BIG * z / b).toFixed(2)}px,0) scale(${(z / a).toFixed(4)},${(z / b).toFixed(4)})`;
    /* What the drop covers is cut out of the normal row, so no icon shows twice. */
    const rx = (w / 2).toFixed(1), ry = (v / 2).toFixed(1), l = (cx - w / 2).toFixed(1), r = (cx + w / 2).toFixed(1);
    $('ink').style.clipPath = `path(evenodd,"M-30 -30H${W + 30}V98H-30ZM${l} 34A${rx} ${ry} 0 0 1 ${r} 34A${rx} ${ry} 0 0 1 ${l} 34Z")`; holed = true;
    if (put($('glow'), '_o', t.toFixed(2))) $('glow').style.opacity = t.toFixed(2);
  } else if (holed) { holed = false; $('ink').style.clipPath = ''; $('zoom').style.visibility = 'hidden'; $('glow').style.opacity = 0; $('glow')._o = ''; }
}
/* Every tab has a small movement of its own when it is reached, part by part, timed after the recording. */
const bob = (e, y, o) => e?.animate(y.map((v, i) => ({ transform: `translateY(${v}px)`, offset: [0, .2, .5, .76, 1][i], easing: 'cubic-bezier(.4,0,.4,1)' })), { fill: 'backwards', ...o });
const MOVES = [
  (g) => g.animate([{ transform: 'none' }, { transform: 'translateY(-3px) scale(1.05)', offset: .38 }, { transform: 'translateY(.8px) scale(.985)', offset: .72 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.35,0,.35,1)' }),
  (g) => [1, .78, .55, .38].forEach((k, i) => bob(g.querySelector('.p' + i), [0, 4 * k, -4.400 * k, 1.300 * k, 0], { duration: 640, delay: i * 38 })),
  (g) => {
    const o = { duration: 640, easing: 'cubic-bezier(.4,0,.3,1)' }, [a, b, c] = [0, 1, 2].map((i) => g.querySelector('.p' + i)); for (const e of [a, b]) e.style.transformOrigin = '50% 100%';
    /* The cards behind roll up and away, the front one follows, and new ones grow from behind it. */
    a.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-3.400px) scale(.86,1.900)', opacity: 1, offset: .16 }, { transform: 'translateY(-4.600px) scale(.7,.5)', opacity: 0, offset: .28 }, { transform: 'translateY(5px) scale(1.2,.2)', opacity: 0, offset: .62 }, { transform: 'translateY(-.7px) scale(1,1.1)', opacity: 1, offset: .84 }, { transform: 'none', opacity: 1 }], o);
    b.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-2.800px) scale(.92,2)', opacity: 1, offset: .18 }, { transform: 'translateY(-5px) scale(.66,1)', opacity: 1, offset: .34 }, { transform: 'translateY(-5.500px) scale(.6,.2)', opacity: 0, offset: .44 }, { transform: 'translateY(3px) scale(1.1,.2)', opacity: 0, offset: .52 }, { transform: 'translateY(-.6px) scale(1,1.2)', opacity: 1, offset: .74 }, { transform: 'none', opacity: 1 }], o);
    c.animate([{ transform: 'none' }, { transform: 'translateY(-3px)', offset: .34 }, { transform: 'translateY(-2.600px)', offset: .5 }, { transform: 'translateY(.7px)', offset: .78 }, { transform: 'none' }], o);
  },
  (g) => [[2, 84], [1, 26], [3, 0], [0, 112]].forEach(([p, w]) => bob(g.querySelector('.p' + p), [0, -3.300, 2.400, -.7, 0], { duration: 600, delay: w })),
  (g) => g.animate([0, -13, 9, -4, 0].map((r, i) => ({ transform: `rotate(${r}deg) translate(${[0, -1.500, 1, 0, 0][i]}px,${[0, -1.200, .4, 0, 0][i]}px)` })), { duration: 560, easing: 'cubic-bezier(.4,0,.4,1)' }),
];
function ping(i) { if (calm.matches) return; for (const r of rows) { const g = r.children[i]?.querySelector('svg'); if (g) MOVES[i](g); } }
const tickle = (n) => { if (!saved.haptic) return; if (shell) { shell.tick(); return; } try { navigator.vibrate?.(n); } catch { /* no motor */ } };
frames.add((dt) => {
  drawDock(); drawPlayer();
  /* The drop has arrived. Now, while nothing moves, the page changes; then the drop comes down and the icon plays. */
  if (bound >= 0 && finger < 0 && Math.abs(lx.v - lx.to) < 1.6 && Math.abs(lx.s) < 90) { const i = bound; bound = -1; land(i); }
  return bound >= 0;
});
function land(i) {
  const stay = i === tab && !page; hot = -1; if (stay) { cells(); view().scrollTo({ top: 0, behavior: 'smooth' }); } else go(TABS[i][0]);
  const down = () => { ping(i); setTimeout(() => { if (finger < 0 && bound < 0) { up.set(300, 25); up.to = 0; wake(); } }, stay ? 40 : 90); };
  requestAnimationFrame(() => requestAnimationFrame(down));
}
{ /* Holding, dragging and throwing the drop. */
  const hit = $('hit'); let x0 = 0, grab = 0, moved = false, over = 0, was = 0, wasT = 0, vel = 0;
  const where = (e) => e.clientX - X, light = (e) => { $('glow').style.transform = `translate3d(${(clamp(where(e), 0, W) - W / 2).toFixed(1)}px,0,0)`; }; /* only sideways: moved down with the finger, its upper edge used to come into view */
  const lit = (i) => { if (hot !== i) { hot = i; cells(); } };
  hit.addEventListener('pointerdown', (e) => { if (finger >= 0 || e.button) return; finger = e.pointerId; bound = -1; hit.setPointerCapture(finger); x0 = was = where(e); wasT = e.timeStamp; vel = 0; moved = false; over = nearest(x0); light(e); grab = Math.abs(x0 - lx.v) < cell() * .7 ? lx.v - x0 : 0; lx.set(520, 37); if (!grab) { lx.to = centre(over); lit(over); } up.set(420, 27); up.to = 1; wake(); });
  hit.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return; const x = where(e), dt = e.timeStamp - wasT;
    if (dt > 6) { vel = mix(vel, (x - was) / dt, .6); was = x; wasT = e.timeStamp; }
    if (!moved && Math.abs(x - x0) > 5) { moved = true; hot = -1; cells(); lx.set(1500, 70); }
    if (!moved) return; light(e);
    const want = x + grab, lo = centre(0), hi = centre(4), past = Math.max(lo - want, want - hi, 0); lx.to = clamp(want, lo, hi) + (want < lo ? -1 : 1) * 22 * (1 - Math.exp(-past / 60));
    const n = nearest(lx.to); if (n !== over) { over = n; tickle(8); } wake();
  });
  const end = (e) => {
    if (e.pointerId !== finger) return; finger = -1; if (e.timeStamp - wasT > 80) vel = 0;
    /* Let go while moving and it flies on, the faster the further, runs past its place a little and comes back. */
    const i = e.type === 'pointercancel' ? tab : nearest(moved ? clamp(lx.to + vel * 95, PAD, W - PAD - 1) : where(e));
    if (moved) { lx.set(260, 21); lx.s = clamp(vel * 1000, -3600, 3600); } else lx.set(520, 37); lx.to = centre(i); lit(i); if (i !== tab) tickle(10); bound = i; wake();
  };
  hit.addEventListener('pointerup', end); hit.addEventListener('pointercancel', end);
  hit.addEventListener('click', (e) => { if (!e.detail && e.target.dataset.tab) go(TABS[+e.target.dataset.tab][0]); });
}
$('solo').onclick = () => { if (page && !SUBS[page]) go(TABS[tab][0]); else if (small) { small = false; layout(); } else go(TABS[lastTab][0]); };
$('side').addEventListener('click', () => { if (mode() === 'small') { if (tab === 4 && !page) { small = false; layout(); } else go('search'); setTimeout(() => $('q').focus(), 60); } });
$('q').addEventListener('input', () => { $('clear').hidden = !$('q').value; render('search'); $('search').scrollTop = 0; });
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('q').blur(); if (NET.on) void goNet(); } });
$('clear').onclick = (e) => { e.preventDefault(); $('q').value = ''; $('clear').hidden = true; render('search'); };

/* Scrolling down folds the dock into one row; scrolling up opens it again. */
let run = 0, wasY = 0, wasView = null;
function topFade() {
  const v = view(), art = page && !SUBS[page], off = v.scrollTop < 6 || !!(art && v.scrollTop < side * .5 && v.querySelector('.poster')), c = art ? $('page').style.getPropertyValue('--pd') || '#000' : '#000', f = $('fade');
  if (put(f, '_off', off)) f.classList.toggle('off', off); if (put(f, '_c', c)) f.style.setProperty('--fd', c);
}
const mistNow = () => { const f = $('fade'); if (!saved.light) Glass.mist(f.firstElementChild, f.offsetHeight || 108); else f.firstElementChild.style.backdropFilter = 'none'; };
document.addEventListener('scroll', (e) => {
  const v = e.target; if (!v.classList?.contains('view') || v !== view()) return;
  const y = v.scrollTop, d = v === wasView ? y - wasY : 0; wasView = v; wasY = y; topFade();
  if (page && !SUBS[page]) return;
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
  set currentTime(v) { this.t = v; this.at = performance.now(); isTube(this.src) ? shell.tube('seek', String(Math.max(0, +v || 0).toFixed(2))) : shell.seek(Math.round(v * 1000)); }
  play() { isTube(this.src) ? shell.tube('play', '') : shell.play(); return Promise.resolve(); }
  pause() { isTube(this.src) ? shell.tube('pause', '') : shell.pause(); }
  hear(m) { const was = this.on; this.t = m.t; this.at = performance.now(); this.duration = m.d; this.on = m.on; if (was !== m.on) this.dispatchEvent(new Event(m.on ? 'play' : 'pause')); }
}
const sound = shell ? new PhoneSound() : new Audio(); if (!shell) sound.preload = 'metadata';
let queue = [], pos = -1, order = [], playingUrl = '', counted = false, sleepAt = 0, sleepEnd = false;
const heardNow = (s) => { saved.recent = [s.ak, ...saved.recent.filter((k) => k !== s.ak)].slice(0, 20); mixes = null; if (tab || page) stale.add('home'); };
const cur = () => songs.get(queue[pos]);
const mixUp = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
async function urlOf(s) { if (s.src) return s.src; const f = loose.get(s.id) || await DB.run('files', 'readonly', (t) => t.get(s.id)).catch(() => null); return f ? URL.createObjectURL(f) : ''; }
let sent = '';
/* The phone's player gets the songs it can play by itself. With songs from YouTube in the queue that is the stretch around this
   one up to the next of those; without any, it is the whole queue, as always. */
let base = 0, part = false, tubeSince = 0;
function stretch() {
  const was = part; base = 0; part = queue.some(isTube); let l = queue;
  if (part) { let a = pos, z = pos + 1; while (a > 0 && !isTube(queue[a - 1])) a--; while (z < queue.length && !isTube(queue[z])) z++; base = a; l = queue.slice(a, z); }
  if (was !== part) phoneRepeat(); return l;
}
const phoneRepeat = () => shell?.repeat(part && saved.repeat === 1 ? 0 : saved.repeat);
async function load(play, from = 0) {
  const s = cur(); if (!s) return;
  if (s.online && !isTube(s.id) && !moduleOn(s.online)) { toast(`${place2(s)} is switched off`); if (queue.some((id) => !songs.get(id)?.online)) next(); return; }
  counted = false; remember(from, true); void face(s); layout(); if (!s.online) { heardNow(s); if (shell && saved.online) findCover(s.ak, true); }
  if (shell) {
    if (isTube(s.id)) { void tubePlay(s, from, play); return; } if (isTube(sound.src)) { shell.tube('stop', ''); sound.on = false; } tubeJob++;
    const list = stretch().join('\n'), at = pos - base; sound.src = s.id; sound.t = from; sound.at = performance.now(); sound.duration = s.dur;
    if (list === sent) shell.jump(at, Math.round(from * 1000), !!play); else { sent = list; shell.load(list, at, Math.round(from * 1000), !!play); }
    putTube(); return;
  }
  const u = await urlOf(s); if (cur() !== s) return;
  if (!u) { toast(`“${s.title}” is no longer on this phone`); return; }
  if (playingUrl.startsWith('blob:')) URL.revokeObjectURL(playingUrl);
  sound.src = playingUrl = u; if (from) sound.addEventListener('loadedmetadata', () => { if (cur() === s) sound.currentTime = from; }, { once: true });
  if (play) await start();
}
const start = () => sound.play().catch((e) => { if (e.name === 'NotAllowedError') toast('Tap play to start'); else if (e.name !== 'AbortError') toast('This file could not be played'); });
function playList(ids, i = 0, o = {}) { if (!ids.length) return; order = [...ids]; const first = ids[i]; if (o.mix ?? saved.shuffle) { queue = o.mix && !o.keep ? mixUp(ids) : [first, ...mixUp(ids.filter((x) => x !== first))]; pos = 0; } else { queue = [...ids]; pos = i; } if (o.mix != null) { saved.shuffle = o.mix; buttons(); } void load(true); }
function next(auto) { if (auto && saved.repeat === 2) { sound.currentTime = 0; void start(); return; }
  /* YouTube's player may not play out of sight. With the app in the background its songs are passed over. */
  if (auto && shell && document.hidden) { let i = pos + 1; while (i < queue.length && isTube(queue[i])) i++; if (i > pos + 1 && i < queue.length) pos = i - 1; }
  if (pos + 1 < queue.length) pos++; else if (saved.repeat === 1 || !auto) pos = 0; else { sound.currentTime = 0; sound.pause(); return; } void load(auto || !sound.paused); }
function prev() { if (sound.currentTime > 3 || pos < 1) { sound.currentTime = 0; clock(); } else { pos--; void load(!sound.paused); } }
const toggle = () => { if (!cur()) return; if (!sound.src) void load(true, saved.last?.id === cur().id ? saved.last.t || 0 : 0); else if (sound.paused) void start(); else sound.pause(); };
/* What the phone's player says: it moved on, stopped, or went away. */
window.__sound = (m) => {
  if (isTube(cur()?.id) && isTube(sound.src)) { if (m.slept) { sound.pause(); sleepAt = 0; sleepEnd = false; buttons(); } if (!m.n || !m.on || performance.now() - tubeSince < 1500) return; shell.tube('stop', ''); }
  const was = sound.on;
  if (!m.n) { if (sound.src) { sound.t = sound.currentTime; sound.src = ''; sound.on = false; sent = ''; sound.dispatchEvent(new Event('pause')); } return; }
  if (m.i >= 0) m.i += base;
  if (queue[m.i] !== m.id) { const i = queue.indexOf(m.id); if (i < 0) return; m.i = i; }
  const moved = m.i !== pos; pos = m.i; sound.src = m.id; sound.hear(m);
  if (moved) { remember(m.t); void face(cur()); if (!cur().online) { heardNow(cur()); if (saved.online) findCover(cur().ak, true); } }
  if (m.slept) { sleepAt = 0; sleepEnd = false; buttons(); }
  if (m.bad) toast(m.offline ? 'No internet for this song' : cur()?.online ? 'One online song could not be played' : 'One file could not be played');
  for (const id of JSON.parse(shell.heard())) saved.plays[id] = (saved.plays[id] || 0) + 1;
  if (m.end && part && was) next(true);
  clock(); resync();
};
function remember(t, loading) { if (shell && sent && !loading && !isTube(queue[pos])) { const l = stretch().join('\n'); if (l !== sent) { sent = l; shell.queue(l, pos - base); } } const s = cur(); if (s) { saved.last = { id: s.id, t: t ?? sound.currentTime, queue: queue.slice(0, 3000), pos: Math.min(pos, 2999) }; save(); } }
let faceJob = 0;
async function face(s) {
  const job = ++faceJob; $('m-title').textContent = $('p-title').textContent = $('s-title').textContent = s.title; $('p-artist').textContent = $('s-artist').textContent = s.artist; $('m-artist').textContent = (s.online ? place2(s) + ' · ' : '') + s.artist; if (isTube(s.id)) $('p-still').src = pic(s.ak, 1); putTube();
  $('m-art').src = $('s-img').src = pic(s.ak); $('p-kind').innerHTML = kind(s, true);
  $('p-img').src = pic(s.ak, 1); feel(); buttons(); mark(); clock(); heroNow(); if (document.body.classList.contains('words')) { void sing(s); void colours(s.ak).then((k) => Poster.wash($('p-wash'), pic(s.ak, 1), { w: vw, h: vh, deep: k.deep, light: .56 })).catch(() => {}); }
  if (!shell && 'mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist, album: s.album || '', artwork: [{ src: new URL(pic(s.ak, 1), location.href).href, sizes: '512x512' }] });
  const c = await colours(s.ak); if (job !== faceJob) return;
  /* Only the player takes the colours of the song. Set on the whole page they made the phone work out every element again. */
  const r = $('player').style; r.setProperty('--ink', c.ink); r.setProperty('--pl', c.deep);
  $('p-halo').style.setProperty('--halo', c.tint); setTimeout(() => { if (job === faceJob) void wear(s.ak); }, sheet.v > .1 ? 0 : 260); freshen();
}
/* Puts the poster of a song on the player. The old one stays underneath until the new one is there. */
let coat = '', coatDone = 0;
async function wear(k) {
  if (!vw) return; const c = await colours(k), soft = wide || isTube(cur()?.id), key = [pic(k, 1), vw, vh, wide, soft].join(); if (key === coat) return; coat = key;
  const [a, b] = $('p-cov').children, o = { lit: a.lastElementChild, w: vw, h: vh, top: artY, tall: artH, deep: c.deep, lum: c.lum, melt: Poster.PLAYER, shade: .10, still: () => coat === key };
  clearTimeout(coatDone); a.classList.remove('on'); a.style.transition = 'none'; b.after(a); /* the free one goes on top */
  if (!await (soft ? Poster.wash : Poster.draw)(a.firstElementChild, pic(k, 1), o).catch(() => false)) { if (coat === key) coat = ''; return; }
  void a.offsetWidth; a.style.transition = ''; a.classList.add('on'); coatDone = setTimeout(() => b.classList.remove('on'), 720);
}
function buttons() {
  const on = !sound.paused, s = cur(), set = (id, html, name) => { if ($(id).dataset.k !== name) { $(id).dataset.k = name; $(id).innerHTML = html; $(id).setAttribute('aria-label', name); } };
  set('m-play', on ? I.pause : I.play, on ? 'Pause' : 'Play'); set('p-play', on ? I.pause : I.play, on ? 'Pause' : 'Play');
  if (s) for (const f of ['p-fav', 's-fav']) set(f, isFav(s.id) ? I.starred : I.star, isFav(s.id) ? 'Remove from favourites' : 'Add to favourites');
  $('p-shuffle').setAttribute('aria-pressed', saved.shuffle); $('p-next').classList.toggle('end', pos + 1 >= queue.length && saved.repeat !== 1); $('p-prev').classList.toggle('end', pos < 1 && queue.length < 2);
  document.body.classList.toggle('playing', on); if (!shell && 'mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
}
function mark(inside = document) { const id = queue[pos]; inside.querySelectorAll('.row[data-song]').forEach((r) => r.classList.toggle('on', r.dataset.song === id)); }
for (const e of ['play', 'pause']) sound.addEventListener(e, () => { buttons(); remember(); beat(); });
sound.addEventListener('ended', () => { if (sleepEnd) { sleepEnd = false; buttons(); return; } next(true); });
sound.addEventListener('timeupdate', () => { const s = cur(); if (!s) return; if ((!shell || isTube(s.id)) && !counted && sound.currentTime > Math.min(20, (s.dur || 60) / 2)) { counted = true; saved.plays[s.id] = plays(s) + 1; save(); } if ((!shell || isTube(s.id)) && sleepAt && Date.now() > sleepAt) { sleepAt = 0; sound.pause(); toast('Good night'); } if (Math.abs(sound.currentTime - (saved.last?.t || 0)) > 20) remember(); if (sheet.v > .01) clock(); });
if (!shell && 'mediaSession' in navigator) for (const [k, f] of [['play', start], ['pause', () => sound.pause()], ['nexttrack', () => next()], ['previoustrack', prev], ['seekto', (d) => { sound.currentTime = d.seekTime; clock(); }]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* not offered here */ }
const total = () => isFinite(sound.duration) && sound.duration ? sound.duration : cur()?.dur || 0;
/* The line, the time that has passed and the time that is left. While a finger is on the line it shows where you would land. */
let scrub = -1, said = '', seekBar = null;
const place = () => sound.src ? sound.currentTime : saved.last?.t || 0;
function clock() {
  const d = total(), t = clamp(scrub >= 0 ? scrub * d : place(), 0, d || 0), f = d ? t / d : 0; if (scrub < 0) seekBar?.set(f);
  const a = time(t), b = '−' + time(Math.max(0, Math.floor(d + .001) - Math.floor(t + .001))); if (said === a + b) return; said = a + b;
  $('p-now').textContent = a; $('p-left').textContent = b; $('seek').setAttribute('aria-valuenow', Math.round(f * 100)); $('seek').setAttribute('aria-valuetext', `${a} of ${time(d)}`);
}
const jumpTo = (t) => { sound.currentTime = t; remember(t); clock(); if (shell) resync(); };
/* While the big player is open the line moves on every frame, not four times a second. */
let beating = 0; function beat() { if (!beating && !sound.paused && sheet.v > .5) { const f = () => { if (!pulling && sheet.still) { clock(); follow(); } beating = !sound.paused && sheet.v > .5 && !document.hidden ? requestAnimationFrame(f) : 0; }; beating = requestAnimationFrame(f); } }
$('seek').addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d) { jumpTo(clamp(sound.currentTime + d, 0, total())); e.preventDefault(); } });

/* ---------- Lyrics: from the song's own file, typed in by the person, or found online by song name ---------- */
let song = '', timed = null, at1 = -2, handsOff = 0, lines = [], tops = [], hand = 0, quietAt = 0;
const LRC = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g, WORD = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g, secs = (m) => +m[1] * 60 + +m[2] + (m[3] ? +('.' + m[3]) : 0);
function parse(text) {
  const out = [];
  for (const l of text.split('\n')) {
    const m = [...l.matchAll(LRC)]; if (!m.length) continue; const raw = l.replace(LRC, '').trim(), marks = [...raw.matchAll(WORD)], line = raw.replace(WORD, '').replace(/\s+/g, ' ').trim();
    /* Some files give every single word its time. */
    let own = null; if (marks.length > 1) { own = []; marks.forEach((x, i) => { const w = raw.slice(x.index + x[0].length, marks[i + 1]?.index ?? raw.length); if (w.trim()) own.push({ w, t: secs(x), e: marks[i + 1] ? secs(marks[i + 1]) : 0 }); }); }
    for (const x of m) out.push({ t: secs(x), text: line, own: m.length === 1 ? own : null });
  }
  return out.length > 1 ? out.sort((a, b) => a.t - b.t) : null;
}
/* How long a word takes to sing, roughly: by its letters, without counting the signs above and below Hindi letters. */
const heft = (w) => { const n = [...w].filter((c) => /[\p{L}\p{N}]/u.test(c)).length; return n ? 1 + n * .55 : .3; };
/* Lines with times become lines with timed words. A long wait gets three dots, as in the reference. */
function stage(l, end) {
  const out = []; if (l[0].t > 5) out.push({ t: .4, e: l[0].t - .35, dots: true });
  l.forEach((x, i) => {
    const next = l[i + 1]?.t ?? Math.max(end || 0, x.t + 6); if (!x.text) { if (next - x.t > 4.500) out.push({ t: x.t, e: next - .35, dots: true }); return; }
    const parts = x.own ? x.own.map((o) => o.w) : x.text.match(/\S+\s*/g) || [x.text], sum = parts.reduce((n, w) => n + heft(w), 0), room = Math.max(.35, next - x.t), sung = x.own ? 0 : Math.min(room * .94, sum * .30 + .5); let t = x.t;
    const words = x.own ? x.own.map((o, k) => ({ w: o.w, t: o.t, e: o.e || x.own[k + 1]?.t || Math.min(next, o.t + .6) })) : parts.map((w) => { const d = sung * heft(w) / sum, r = { w, t, e: t + d }; t += d; return r; });
    const e = words[words.length - 1].e; out.push({ t: x.t, e, words }); if (next - e > 7 && l[i + 1]?.text) out.push({ t: e + 1, e: next - .35, dots: true });
  });
  return out;
}
/* The app asks the internet; the page may not. Only the lyrics library can be asked. */
const asked = new Map(); let askNo = 0; window.__got = (n, ok, text) => { asked.get(n)?.(ok ? text : ok === false ? null : ''); asked.delete(n); };
const net = (url) => new Promise((done) => { if (!shell?.get) { done(null); return; } const n = ++askNo; asked.set(n, done); shell.get(n, url); setTimeout(() => { if (asked.delete(n)) done(null); }, 25000); });
const bare = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const near = (a, b) => { a = bare(a); b = bare(b); if (!a || !b) return 0; if (a.replace(/ /g, '') === b.replace(/ /g, '')) return 1; const x = new Set(a.split(' ')), y = new Set(b.split(' ')), n = [...x].filter((w) => y.has(w)).length; return Math.max(n / new Set([...x, ...y]).size, a.includes(b) || b.includes(a) ? .7 : 0); };
async function lookUp(s) {
  const w = wanted({ key: s.ak, songs: [s], artist: s.artist }), q = (o) => Object.entries(o).filter((x) => x[1]).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'), base = 'https://lrclib.net/api/';
  const good = (r) => { const off = r.duration && s.dur ? Math.abs(r.duration - s.dur) : 5, t = near(r.trackName, w.t), a = w.a ? near(r.artistName, w.a) : .5; return t < .5 || (w.a && a < .3) || off > 20 || !(r.syncedLyrics || r.plainLyrics) ? 0 : t * 3 + a * 2 + (r.syncedLyrics && off < 8 ? 4 : 0) - off * .18; };
  const first = w.a && await net(base + 'get?' + q({ track_name: w.t, artist_name: w.a, album_name: w.al, duration: Math.round(s.dur || 0) })); if (first === null && w.a) return 'offline';
  let list = []; try { if (first) list = [JSON.parse(first)]; } catch { /* asked again below */ }
  if (!list[0]?.syncedLyrics) for (const u of [q({ track_name: w.t, artist_name: w.a }), 'q=' + encodeURIComponent(`${w.t} ${w.a}`.trim()), w.a ? 'q=' + encodeURIComponent(w.t) : '']) {
    if (!u) continue; const r = await net(base + 'search?' + u); if (r === null) return 'offline'; try { if (r) list.push(...JSON.parse(r)); } catch { /* the next one */ } if (list.some((x) => x.syncedLyrics && good(x) > 5)) break;
  }
  const best = list.map((r) => [good(r), r]).sort((a, b) => b[0] - a[0])[0]; if (!best || !best[0]) return null;
  const r = best[1], off = Math.abs((r.duration || 0) - (s.dur || 0)); return { words: r.plainLyrics || String(r.syncedLyrics).replace(LRC, '').trim(), sync: off < 8 ? r.syncedLyrics || '' : '' };
}
const keepWords = (id, v) => DB.run('art', 'readwrite', (x) => v ? x.put(v, 'words:' + id) : x.delete('words:' + id));
async function lyricsOf(s, again) {
  const own = await DB.run('art', 'readonly', (t) => t.get('words:' + s.id)).catch(() => null);
  if (typeof own === 'string') return { words: own, timed: parse(own) }; if (own?.words) return { words: own.words, timed: parse(own.sync || '') };
  let b = null;
  try {
    if (s.online) b = null; else if (shell) { const r = await fetch('head/' + s.id.slice(2)); if (r.ok) b = await r.arrayBuffer(); }
    else if (s.sample) { const d = DEMO[s.id]; return d ? { words: d, timed: parse(d) } : null; }
    else { const f = loose.get(s.id) || await DB.run('files', 'readonly', (t) => t.get(s.id)); if (f) { const n = new Uint8Array(await f.slice(0, 10).arrayBuffer()); b = await f.slice(0, 10 + ((n[6] & 127) << 21 | (n[7] & 127) << 14 | (n[8] & 127) << 7 | n[9] & 127)).arrayBuffer(); } }
  } catch { /* none */ }
  const w = b && b.byteLength > 20 && Tags.words(new Uint8Array(b)), inFile = w && { words: w.words, timed: w.timed || parse(w.words || '') }; if (inFile?.timed) return inFile;
  if (saved.songwords && (again || !own?.none || Date.now() - own.none > 3 * 864e5)) { const r = await lookUp(s); if (r === 'offline') return inFile || 'offline'; await keepWords(s.id, r || { none: Date.now() }).catch(() => {}); if (r) return { words: r.words, timed: parse(r.sync) }; }
  return inFile || null;
}
async function sing(s, again) {
  if (song === s.id && !again) return; song = s.id; timed = null; at1 = -2; lines = []; hand = 0; const el = $('p-words'); el.classList.remove('hand'); quiet(false);
  el.innerHTML = '<div class="none"><i><u></u><u></u><u></u></i></div>'; const l = await lyricsOf(s, again); if (song !== s.id) return;
  if (l?.timed) {
    timed = stage(l.timed, s.dur); el.innerHTML = `<div>${timed.map((x, i) => x.dots ? `<p class="ln dots" data-line="${i}"><i></i><i></i><i></i></p>` : `<p class="ln" data-line="${i}">${x.words.map((w) => `<s>${esc(w.w)}</s>`).join('')}</p>`).join('')}</div>`;
    lines = [...el.firstChild.children]; measure2(); follow(true);
  } else if (l?.words) el.innerHTML = `<div class="plain">${esc(l.words)}</div>`;
  else el.innerHTML = `<div class="none"><b>${l === 'offline' ? 'No internet' : 'No lyrics found'}</b>${l === 'offline' ? 'Lyrics are looked up once and then stay on your phone.' : shell ? 'You can look again, or paste them yourself.' : 'In the Android app they are looked up by song name. Here you can paste them.'}<div style="display:flex;gap:10px">${shell ? '<button class="pill" data-act="words-again">Look again</button>' : ''}<button class="pill" data-act="paste">Paste</button></div></div>`;
}
function measure2() { let y = 0; tops = lines.map((p) => { const t = y; y += p.offsetHeight; return t; }); }
/* Every line has its own place. A new line pulls the others after it, each a little later than the one before. */
const anchor = () => document.body.classList.contains('tube') && !wide ? Math.min(.62, (sat() + 98 + stillBox()[3]) / vh + .10) : document.body.classList.contains('quiet') ? .49 : .30;
function set3(jump) {
  if (!lines.length) return; const i = Math.max(0, at1), off = vh * anchor() - tops[i] + hand, byHand = $('p-words').classList.contains('hand');
  lines.forEach((p, n) => {
    const d = n - i, y = off + tops[n], far = y < -220 || y > vh + 120, st = p.style; p.classList.toggle('far', far && Math.abs(d) > 3);
    st.transition = jump || calm.matches ? 'opacity .3s' : byHand ? 'opacity .3s' : `transform .72s cubic-bezier(.22,1,.32,1) ${clamp(d + 2, 0, 9) * 38}ms,opacity .5s,filter .5s`;
    st.transform = `translate3d(0,${y.toFixed(1)}px,0)`; const b = Math.abs(d); st.filter = d === 0 || byHand ? '' : `blur(${Math.min(4.200, d < 0 ? .35 + b * .55 : .5 + b * .42).toFixed(2)}px)`;
    p.classList.toggle('was', d < 0); if (d > 1 && !byHand) st.opacity = Math.max(.07, .17 - d * .012); else st.opacity = '';
  });
}
let lit = [];
function follow(now) {
  if (!timed || !lines.length || !document.body.classList.contains('words')) return; const t = place(); let i = timed.length - 1; while (i >= 0 && timed[i].t > t + .12) i--;
  if (i !== at1 || now) {
    lines[at1]?.classList.remove('now'); at1 = i; const p = lines[i]; if (p) p.classList.add('now'); lit = p && !timed[i].dots ? [...p.children] : [];
    lit.forEach((w) => w.style.setProperty('--w', 0)); if (performance.now() > handsOff) { hand = 0; $('p-words').classList.remove('hand'); set3(now === true); }
  }
  const x = timed[i]; if (!x) return;
  if (x.dots) { const p = clamp((t - x.t) / (x.e - x.t), 0, 1) * 3; [...lines[i].children].forEach((d, n) => d.style.setProperty('--w', clamp(p - n, 0, 1).toFixed(2))); return; }
  x.words.forEach((w, n) => { const v = clamp((t - w.t) / Math.max(.05, w.e - w.t), 0, 1).toFixed(3); if (lit[n] && lit[n].dataset.v !== v) { lit[n].dataset.v = v; lit[n].style.setProperty('--w', v); } });
}
/* Left alone for a moment, the buttons go and the words have the screen. */
function quiet(on) { const c = document.body.classList; if (c.contains('quiet') === on) return; c.toggle('quiet', on); if (timed) set3(); }
function awake() { quietAt = performance.now() + 4200; if (document.body.classList.contains('words')) quiet(false); }
setInterval(() => { const c = document.body.classList; if (c.contains('words') && timed && !sound.paused && !c.contains('sheeted') && scrub < 0 && performance.now() > quietAt && performance.now() > handsOff) quiet(true); if (handsOff && performance.now() > handsOff) { handsOff = 0; hand = 0; $('p-words').classList.remove('hand'); set3(); } }, 300);
{ /* A finger on the words moves them; let go and they fly on, then come back to the song. A tap on a line jumps there. */
  const el = $('p-words'); let id = -1, y0 = 0, h0 = 0, on = false, vel = 0, ly = 0, lt = 0, fly2 = 0;
  const lim = () => { if (!tops.length) return; const top = -tops[Math.max(0, at1)] , a = tops[Math.max(0, at1)], z = a - tops[tops.length - 1]; hand = clamp(hand, z, -top); };
  el.addEventListener('pointerdown', (e) => { if (!timed || e.target.closest('button')) return; id = e.pointerId; y0 = ly = e.clientY; lt = e.timeStamp; h0 = hand; on = false; vel = 0; cancelAnimationFrame(fly2); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const d = e.clientY - y0; if (!on && Math.abs(d) < 8) return; if (!on) { on = true; el.setPointerCapture(id); el.classList.add('hand'); } const dt = e.timeStamp - lt; if (dt > 6) { vel = mix(vel, (e.clientY - ly) / dt, .6); ly = e.clientY; lt = e.timeStamp; } hand = h0 + d; lim(); handsOff = performance.now() + 3600; set3(true); });
  const end = (e) => {
    if (e.pointerId !== id) return; id = -1;
    if (on) { const f = () => { vel *= .955; hand += vel * 16; lim(); set3(true); handsOff = performance.now() + 3200; if (Math.abs(vel) > .03) fly2 = requestAnimationFrame(f); }; if (Math.abs(vel) > .1) fly2 = requestAnimationFrame(f); return; }
    if (e.type !== 'pointerup') return; const was = document.body.classList.contains('quiet'); awake(); const p = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains('ln')); if (!p || was && !p.textContent) return;
    if (was) return; p.classList.add('tap'); setTimeout(() => p.classList.remove('tap'), 260); tickle(6); handsOff = 0; hand = 0; el.classList.remove('hand'); jumpTo(Math.max(0, timed[+p.dataset.line].t)); if (sound.paused) void start(); follow();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
$('player').addEventListener('pointerdown', awake, true);
/* The cover shrinks into the corner when the words come, and grows back when they go. */
function words(on) {
  const c = document.body.classList; if (c.contains('words') === on) return; const im = $('s-img'), s = cur(); c.toggle('words', on); putTube(); $('p-lyrics').setAttribute('aria-pressed', on); if (!on) { quiet(false); return; }
  quietAt = performance.now() + 5200; if (!s) return; song = ''; void sing(s); void colours(s.ak).then((k) => Poster.wash($('p-wash'), pic(s.ak, 1), { w: vw, h: vh, deep: k.deep, light: .56 })).catch(() => {});
  const b = im.getBoundingClientRect(); if (!calm.matches && !wide && b.width) im.animate([{ transform: `translate(${-b.left}px,${artY - b.top}px) scale(${vw / b.width})`, transformOrigin: '0 0', borderRadius: '0px', opacity: .9 }, { transform: 'none', transformOrigin: '0 0', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.22,1.02,.3,1)' });
}
function paste() { const s = cur(); if (!s) return; ask(`<h3>Lyrics</h3><textarea class="wordbox" id="word-box" placeholder="Paste the lyrics of “${esc(s.title)}” here" aria-label="Lyrics"></textarea><div class="pair"><button class="pill" data-do="no">Cancel</button><button class="pill fill" data-do="ok">Save</button></div>`, (a) => { if (a === 'ok') { const t = $('word-box').value.replace(/\r/g, '').trim(); void keepWords(s.id, t).then(() => { song = ''; words(true); void sing(s, false); toast(t ? 'Lyrics saved' : 'Lyrics removed'); }, () => toast('Could not save here')); } shut(); }); void DB.run('art', 'readonly', (t) => t.get('words:' + s.id)).then((l) => { if (l && $('word-box')) $('word-box').value = typeof l === 'string' ? l : l.sync || l.words || ''; }).catch(() => {}); }
function wordsMenu() { const s = cur(); if (!s) return; ask(`<h3>Lyrics</h3><div class="body">${shell ? opt('again', I.search, 'Look them up again') : ''}${opt('paste', I.words, 'Paste or change them')}${opt('gone', I.cross, 'Remove them')}</div>`, (a) => { shut(); if (a === 'paste') setTimeout(paste, 60); else void keepWords(s.id, null).catch(() => {}).then(() => sing(s, a === 'again')); }); }
/* A few lines written for VORTX, so the web version has something to show. */
const DEMO = { 's-umbrella-season': '[00:01.00]Clouds are parking on my street\n[00:04.80]Counting drops between two beats\n[00:08.90]Your umbrella, half for me\n[00:13.10]Tea is hot and roads are free\n[00:17.60]Let it pour, let it play\n[00:21.40]Every puddle knows our way\n[00:25.80]Season, season, stay a little more\n[00:31.20]Leave your colours by the door\n[00:36.40]\n[00:43.00]Let it pour, let it play\n[00:47.20]We were never going to stay dry anyway' };

/* ---------- The big player grows out of the mini player ---------- */
const sheet = spring(0, 300, 32, .0008);
let vw = 0, vh = 0, artW = 0, artH = 0, artX = 0, artY = 0, wide = false, shown = false;
function openPlayer() { if (cur()) { sheet.set(300, 31); sheet.to = 1; void wear(cur().ak); wake(); } }
function closePlayer() { if (trail[trail.length - 1] === 'player' && trail.length > 1) history.back(); else { sheet.to = 0; go(page || TABS[tab][0], true); wake(); } }
const lift = () => { if (location.hash === '#player') openPlayer(); else go('player'); };
const card1 = $('p-card'), art1 = $('p-art'), ui1 = $('p-ui'), grab1 = $('p-grab');
let full = false;
function drawPlayer() {
  const p = clamp(sheet.v, 0, 1.02), el = $('player'), vis = p > .001;
  if (vis !== shown) { shown = vis; el.style.visibility = vis ? 'visible' : 'hidden'; el.setAttribute('aria-hidden', !vis); if (vis) clock(); else { words(false); hold(250); freshen(); } }
  /* Fully open, the card hides everything. What lies below keeps its pictures, so nothing has to be drawn when the pull begins. */
  const all1 = p > .998 && sheet.to === 1; if (all1 !== full) { full = all1; $('dock').style.opacity = $('crown').style.opacity = $('top').style.opacity = full ? '0' : ''; }
  tend(); if (isTube(cur()?.id)) putTube(); if (!vis) return; if (p > .5) beat();
  const q = Math.min(1, p), l = X + mx.v, t = vh - inset - my.v - mh.v, r = vw - l - mw.v, b = vh - t - mh.v, sl = l * (1 - q), st = t * (1 - q), size = 1 - (l + r) * (1 - q) / vw, high = (vh - st - Math.max(0, b * (1 - q))) / size;
  /* One card: place and size as a whole, its lower end, its corners. */
  if (q > .9995) { if (put(card1, '_open', true)) { const c = card1.style; c.transform = 'none'; c.height = vh + 'px'; c.borderRadius = '0'; } }
  else { card1._open = false; const c = card1.style; c.transform = `translate3d(${sl.toFixed(2)}px,${st.toFixed(2)}px,0) scale(${size.toFixed(5)})`; c.height = high.toFixed(1) + 'px'; c.borderRadius = (mix(mh.v / 2, 40, smooth(0, .3, q)) * (q > .94 ? (1 - q) / .06 : 1) / size).toFixed(1) + 'px'; }
  const o = smooth(0, .12, q).toFixed(3); if (put(el, '_o', o)) el.style.opacity = o;
  /* The small cover flies onto its own place in the poster and melts in. Everything here is counted inside the card. */
  const mk = clamp((mh.v - h) / (HM - h), 0, 1), ms = (30 + 8 * mk) / size, k = wide ? q : smooth(0, .26, q), s = mix(ms / artH, 1, k), ax = mix((8 + 4 * mk) / size, wide ? artX : (artW - artH) / 2, k), ay = mix((mh.v - ms * size) / 2 / size, artY, k), seen = wide ? 1 : 1 - smooth(.24, .5, q);
  show(art1, seen); if (seen > .01) { at(art1, ax, ay, ` scale(${s.toFixed(4)})`); const rr = (mix(9 / size, wide ? 22 : 0, k) / s).toFixed(1); if (put(art1, '_r', rr)) art1.style.borderRadius = rr + 'px'; }
  const u = smooth(.45, .95, q); show(grab1, u); show(ui1, u); at(ui1, 0, q > .999 ? 0 : (1 - q) * 70);
}
/* ---------- The cover lives with the song ---------- */
/* While the big player is open and plays, the light in the cover does what the sound does: it rises where the kick or the bass
   hits, a snare lights up the lower part, and where the drums are silent the cover is still. Nothing here runs by the clock.
   The next nine seconds are worked out at once and handed to the graphics chip, which plays them by itself at the full rate
   of the screen. */
const alive = { id: '', b: null, on: false, t0: 0, w0: 0, job: 0, wait: 0, moves: [] }, LIFE = 9, felt = new Map();
const cover1 = $('p-cov'), halo1 = $('p-halo'), wash1 = $('p-wash'), lights = [...cover1.querySelectorAll('.light')];
const mayGlow = () => saved.pulse && !calm.matches && !sound.paused && !document.hidden && !pulling && sheet.to === 1 && sheet.v > .97 && !!alive.b && alive.id === cur()?.id;
/* The light at one moment of the song. g: 0 still, 1 fully alive. The song is read a blink ahead, because a picture needs that long
   to get onto the screen. Only the soft colours behind the lyrics also flow slowly by themselves. */
const LEAD = .025;
function pose(t, g) { const [hit, snap, full] = Pulse.at(alive.b, t + LEAD); return [g * (.06 * full + .44 * hit + .10 * snap), g * (.04 * full + .15 * hit + .12 * snap), g * (.010 + .012 * hit)]; }
const flow = (w, g, z) => { const s = (every, off = 0) => Math.sin(w / every * 2 * Math.PI + off); return `translate(${(g * vw * .05 * s(19)).toFixed(1)}px,${(g * vw * .06 * s(26, 1)).toFixed(1)}px) rotate(${(g * 4 * s(37)).toFixed(2)}deg) scale(${(1 + z * 1.6).toFixed(4)})`; };
/* Leaves out every point that lies on the line between its neighbours, so few are left and each hit keeps its exact place. */
function thin(v, near) { const n = v.length - 1, keep = [0]; let a = 0; for (let i = 2; i <= n; i++) { let ok = i - a < 25; for (let k = a + 1; ok && k < i; k++) if (Math.abs(v[a] + (v[i] - v[a]) * (k - a) / (i - a) - v[k]) > near) ok = false; if (!ok) keep.push(a = i - 1); } keep.push(n); return keep; }
function glow(start) {
  clearTimeout(alive.job); const n = LIFE * 60, t0 = alive.t0 = sound.currentTime, w0 = alive.w0 = performance.now(), l = new Float32Array(n + 1), h = new Float32Array(n + 1), z = new Float32Array(n + 1), gain = (i) => start ? smooth(0, .5, i / 60) : 1;
  for (let i = 0; i <= n; i++) [l[i], h[i], z[i]] = pose(t0 + i / 60, gain(i));
  const old = alive.moves, o = { duration: LIFE * 1000, fill: 'forwards' }, go = (el, k, v, near, f) => { const m = el.animate(thin(v, near).map((i) => ({ offset: i / n, [k]: f(v[i], i) })), o); m.startTime = w0; return [m, el, k]; }, light = (v) => v.toFixed(3), size = (v) => `scale(${(1 + v).toFixed(4)})`;
  alive.moves = [go(cover1, 'transform', z, .0006, size), ...lights.map((x) => go(x, 'opacity', l, .012, light)), go(halo1, 'opacity', h, .008, light), go(wash1, 'transform', z, .0009, (v, i) => flow(w0 / 1000 + i / 60, gain(i), v))]; if (wide) alive.moves.push(go($('p-img'), 'transform', z, .0006, size));
  for (const m of old) m[0].cancel(); alive.job = setTimeout(() => { if (mayGlow()) glow(); }, (LIFE - .5) * 1000);
  /* The phone's player says exactly where it is, soon after the start and then every few seconds. Off by more than a blink:
     start again from there. */
  if (shell && start) { clearInterval(alive.ear); alive.ear = setInterval(() => { if (alive.on) shell.state(); else clearInterval(alive.ear); }, 3000); for (const ms of [0, 500, 1300]) setTimeout(() => { if (alive.on) shell.state(); }, ms); }
}
/* Back to rest, quickly under a finger, slowly when the music stops. */
function rest(ms) {
  clearTimeout(alive.job); const old = alive.moves; alive.moves = []; alive.wait = performance.now() + ms; if (!old.length) return;
  const was = old.map(([, el, k]) => getComputedStyle(el)[k]); old.forEach(([m, el, k], i) => { el.animate({ [k]: [was[i], k === 'transform' ? 'none' : '0'] }, { duration: ms, easing: 'cubic-bezier(.35,0,.25,1)' }); m.cancel(); });
}
function tend() {
  const ok = mayGlow(); if (ok === alive.on) return; alive.on = ok; clearTimeout(alive.later);
  if (!ok) rest(sound.paused ? 800 : 220); else alive.later = setTimeout(() => { if (alive.on) glow(true); }, Math.max(60, alive.wait - performance.now()));
}
/* The song jumped, or the phone's player corrected the time. */
function resync() { if (!alive.on || !alive.moves.length) return; const off = Math.abs(sound.currentTime - alive.t0 - (performance.now() - alive.w0) / 1000); if (off > .35) { rest(180); alive.on = false; tend(); } else if (off > .03) glow(); }
/* The beat of a song is counted once. The app does it from the file, a little ahead for the next song too. */
function feel() {
  const s = cur(); if (!s || !saved.pulse) return; if (alive.id !== s.id) { alive.id = s.id; alive.b = felt.get(s.id) || null; tend(); } if (s.online) return; if (alive.b || document.hidden || sound.paused) return; const id = s.id;
  clearTimeout(alive.ask); alive.ask = setTimeout(async () => {
    if (alive.id !== id || alive.b || sound.paused) return; if (shell) { shell.pulse?.(id, songs.has(queue[pos + 1]) ? queue[pos + 1] : ''); return; }
    try { const d = await (await fetch(sound.src)).arrayBuffer(); if (d.byteLength > 4e7) return; const w = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(d), x = new Float32Array(w.getChannelData(0)); if (w.numberOfChannels > 1) { const y = w.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2; } felt1(id, await Pulse.fromSound(x, w.sampleRate)); } catch { /* it stays still */ }
  }, 700);
}
function felt1(id, b) { if (!b) return; if (felt.size > 30) felt.delete(felt.keys().next().value); felt.set(id, b); if (alive.id === id) { alive.b = b; tend(); } }
window.__pulse = async (id, d) => { if (d) felt1(id, await Pulse.fromMeter(Uint8Array.from(atob(d), (c) => c.charCodeAt(0)))); };
for (const e of ['play', 'pause']) sound.addEventListener(e, () => { feel(); tend(); });
sound.addEventListener('seeked', resync); document.addEventListener('visibilitychange', () => { if (!document.hidden) feel(); tend(); });

{ /* Pull up from the mini player, pull down on the big one. Both can be turned around halfway. */
  let id = -1, y0 = 0, x0 = 0, from = 0, on = false, key = null, trackY = 0, trackT = 0, vel = 0, open = false;
  const down = (o) => (e) => { if (id >= 0 || e.button || e.target.closest('#seek,#p-words')) return; id = e.pointerId; key = e.target.closest('button'); /* a pull may begin on a button or on the handle too */ open = o; y0 = trackY = e.clientY; x0 = e.clientX; trackT = e.timeStamp; from = sheet.v; on = false; vel = 0; };
  const move = (e) => {
    if (e.pointerId !== id) return; const dy = e.clientY - y0;
    if (!on) { if (Math.abs(dy) < 7) return; if (Math.abs(e.clientX - x0) > Math.abs(dy) * 1.3) { id = -1; return; } on = pulling = true; e.currentTarget.setPointerCapture(id); y0 = e.clientY; sheet.set(2600, 100); }
    const dt = e.timeStamp - trackT; if (dt > 8) { vel = mix(vel, (e.clientY - trackY) / dt, .6); trackY = e.clientY; trackT = e.timeStamp; }
    sheet.to = clamp(from - (e.clientY - y0) / (vh * .78), 0, 1); wake();
  };
  const end = (e) => {
    if (e.pointerId !== id) return; id = -1; pulling = false;
    if (!on) { if (e.type === 'pointerup' && !open && !key) lift(); return; }
    const opens = vel < -.35 || (vel < .35 && sheet.to > (open ? .72 : .3)); sheet.set(300, 31); sheet.s = clamp(-vel * 1000 / (vh * .78), -6, 6); sheet.to = opens ? 1 : 0; wake();
    if (opens && !open) lift(); else if (!opens && open) closePlayer();
  };
  for (const [el, o] of [[$('mini'), false], [$('player'), true]]) { el.addEventListener('pointerdown', down(o)); el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
}
/* ---------- Sheets ---------- */
let sheetGo = null;
function ask(html, on, view) { $('sheet').dataset.is = ''; $('sheet').innerHTML = html; document.body.classList.toggle('open-view', !!view); document.body.classList.add('sheeted'); sheetGo = on; putTube(); }
const shut = () => { const c = document.body.classList; if (c.contains('open-view')) $('page').scrollTo({ top: 0, behavior: 'smooth' }); c.remove('sheeted'); setTimeout(putTube, 260); setTimeout(() => { if (!c.contains('sheeted')) c.remove('open-view'); }, 300); sheetGo = null; document.activeElement?.blur?.(); };
$('scrim').onclick = shut;
{ let y = -1, d = 0; const s = $('sheet'); s.addEventListener('pointerdown', (e) => { if (e.target.closest('.tg,.sl,.pickrow,textarea')) return; if (!e.target.closest('.body') || !s.querySelector('.body')?.scrollTop) { y = e.clientY; d = 0; } }); s.addEventListener('pointermove', (e) => { if (y >= 0 && e.pointerType !== 'mouse') d = e.clientY - y; }); const up = () => { if (y >= 0 && d > 70) shut(); y = -1; d = 0; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', () => { y = -1; }); }
const opt = (a, icon, text, more = '') => `<button class="opt" data-do="${a}">${icon}<span>${text}</span>${more}</button>`;
$('sheet').addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && sheetGo) sheetGo(b.dataset.do, b); });
const later = (f) => setTimeout(f, 60);
const REPEAT = ['Repeat', 'Repeat all', 'Repeat one'], sleepOn = () => sleepAt || sleepEnd;
const trio = () => `<div class="trio"><button data-do="shuffle" aria-pressed="${saved.shuffle}">${I.shuffle}Shuffle</button><button data-do="repeat" aria-pressed="${saved.repeat > 0}">${I.repeat}${REPEAT[saved.repeat]}</button><button data-do="timer" aria-pressed="${!!sleepOn()}">${I.timer}${sleepEnd ? 'This song' : sleepAt ? Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000)) + ' min' : 'Timer'}</button></div>`;
function trioGo(a, b, again) { if (a === 'shuffle') acts.shuffle(true); else if (a === 'repeat') { saved.repeat = (saved.repeat + 1) % 3; phoneRepeat(); save(); buttons(); } else if (a === 'timer') { sleepSheet(); return true; } else return false; again(); return true; }
function songMenu(s) {
  const own = page.startsWith('list-') && saved.lists.find((u) => 'list-' + u.id === page && u.ids.includes(s.id)), playing = sheet.to && s === cur(), again = () => songMenu(s);
  ask(`<div class="who">${img(s.ak)}<div><b class="cut">${esc(s.title)}</b><span class="cut">${esc(s.artist)}</span></div></div><div class="body">${playing ? `<div style="height:8px"></div>${trio()}` : ''}${opt('fav', isFav(s.id) ? I.starred : I.star, isFav(s.id) ? 'Remove from favourites' : 'Add to favourites')}${opt('list', I.lists, 'Add to a playlist')}${playing ? '' : opt('next', I.after, 'Play next') + opt('last', I.queue, 'Play last')}${s.online ? (s.id[0] === 'c' ? opt('disc', I.albums, 'Go to album') : '') + opt('more', I.search, 'More by this artist') + (s.page || vidNow(s) ? opt('page', I.net, 'Open on ' + esc(place2(s))) : '') : opt('album', I.albums, 'Go to album') + opt('cover', I.image, 'Change the cover')}${own ? opt('unlist', I.cross, 'Remove from this playlist') : ''}${s.sample || s.online ? '' : opt('del', I.bin, 'Remove from VORTX')}</div>`, (a) => {
    if (trioGo(a, null, again)) return; shut();
    if (a === 'next' || a === 'last') { if (!cur()) { playList([s.id]); return; } a === 'next' ? queue.splice(pos + 1, 0, s.id) : queue.push(s.id); remember(); buttons(); toast(a === 'next' ? 'Plays next' : 'Plays last'); }
    if (a === 'fav') fav(s.id); if (a === 'more') netFind(s.artist.split(/,| & /)[0]); if (a === 'album' || a === 'disc') toAlbum(s); if (a === 'page') shell?.link?.(s.page || 'https://www.youtube.com/watch?v=' + vidNow(s));
    if (a === 'list') later(() => pickList(s.id)); if (a === 'unlist') { own.ids = own.ids.filter((x) => x !== s.id); save(); refresh(); }
    if (a === 'cover') later(() => coverSheet(s));
    if (a === 'del') later(() => ask(`<h3>Remove “${esc(s.title)}” from VORTX?</h3><div class="body"><div class="opt" style="color:var(--soft)">The MP3 file itself stays on your phone.</div>${opt('yes', I.bin, 'Remove')}${opt('no', I.back, 'Keep it')}</div>`, (x) => { shut(); if (x === 'yes') void remove([s.id]); }));
  });
}
const toAlbum = (s) => { if (s.id[0] === 'c') { if (sheet.to) { sheet.to = 0; trail = trail.filter((x) => x !== 'player'); wake(); } void recordOfSong(s); return; } if (s.online) { netFind(s.artist); return; } if (sheet.to) { sheet.to = 0; trail = trail.filter((x) => x !== 'player'); wake(); } go('album-' + s.ak); };
function pickList(id) { ask(`<h3>Add to a playlist</h3><div class="body">${opt('+', I.plus, 'New playlist')}${saved.lists.map((u) => opt(esc(u.id), I.lists, esc(u.name), `<span class="r">${many(u.ids.length, 'song')}</span>`)).join('')}</div>`, (a) => { if (a === '+') { newList(id); return; } const u = saved.lists.find((x) => x.id === a); if (!u.ids.includes(id)) u.ids.push(id); save(); shut(); toast(`Added to ${u.name}`); stale.add('home'); }); }
/* A new playlist starts with a lettering of its own, so no two look the same. */
function newList(id) {
  ask(`<h3>New playlist</h3><div class="field"><input id="list-name" placeholder="Name" aria-label="Playlist name" maxlength="60" autocomplete="off"><button class="pill fill" data-do="ok">Create</button></div>`, (a) => {
    const n = $('list-name').value.trim(); if (a !== 'ok' || !n) { $('list-name').focus(); return; }
    const k = 'p' + Date.now().toString(36), pick = (l) => l[Math.random() * l.length | 0]; saved.lists.unshift({ id: k, name: n, ids: id ? [id] : [] }); saved.looks['list-' + k] = { font: pick(['marker', 'graffiti', 'bubble', 'poster', 'comic', 'groovy']), lay: pick(['mid', 'side', 'mid']) }; save(); shut(); stale.add('home');
    if (id) toast(`Added to ${n}`); else { go('list-' + k); setTimeout(() => customise('list-' + k), 420); }
  });
  $('list-name').onkeydown = (e) => { if (e.key === 'Enter') sheetGo?.('ok'); }; later(() => $('list-name')?.focus());
}
function rename(u) { ask(`<h3>Rename playlist</h3><div class="field"><input id="list-name" value="${esc(u.name)}" aria-label="Playlist name" maxlength="60" autocomplete="off"><button class="pill fill" data-do="ok">Save</button></div>`, () => { const n = $('list-name').value.trim(); if (n) { u.name = n; save(); shut(); refresh(); } }); $('list-name').onkeydown = (e) => { if (e.key === 'Enter') sheetGo?.('ok'); }; later(() => $('list-name')?.focus()); }
function showQueue() {
  const l = queue.slice(pos + 1, pos + 101);
  ask(`<h3>Up next</h3>${trio()}<div class="body">${l.length ? l.map((id, i) => { const s = songs.get(id); return s ? `<div class="opt" style="padding-block:4px"><button data-do="${i}" style="display:flex;gap:13px;align-items:center;flex:1;text-align:start">${img(s.ak, 0, 'style="width:44px;height:44px;border-radius:7px;object-fit:cover"')}<span style="flex:1"><b class="cut" style="display:block;font-weight:500">${esc(s.title)}</b><small class="cut">${badge(s)}${esc(s.artist)}</small></span></button><button class="dots" data-do="x${i}" aria-label="Remove ${esc(s.title)}">${I.cross}</button></div>` : ''; }).join('') : `<div class="empty"><b>That was the last song</b>Turn on repeat, or play an album to fill this list.</div>`}</div>`, (a) => {
    if (trioGo(a, null, showQueue)) return;
    if (a[0] === 'x') { queue.splice(pos + 1 + +a.slice(1), 1); remember(); buttons(); const y = $('sheet').querySelector('.body').scrollTop; showQueue(); $('sheet').querySelector('.body').scrollTop = y; } else { pos += 1 + +a; shut(); void load(true); }
  });
}
function sleepSheet() { ask(`<h3>Sleep timer</h3><div class="body">${sleepOn() ? opt('0', I.cross, 'Turn off', `<span class="r">${sleepEnd ? 'after this song' : Math.ceil((sleepAt - Date.now()) / 60000) + ' min left'}</span>`) : ''}${opt('end', I.songs, 'When this song ends')}${[10, 20, 30, 45, 60].map((m) => opt(m, I.timer, m + ' minutes')).join('')}</div>`, (a) => { sleepEnd = a === 'end'; sleepAt = +a ? Date.now() + a * 60000 : 0; shell?.sleep(sleepEnd ? -1 : +a || 0); buttons(); shut(); toast(sleepEnd ? 'Stops when this song ends' : sleepAt ? `Stops in ${a} minutes` : 'Timer is off'); }); }

/* ---------- Make it yours: picture, lettering, layout, size and colour of a playlist or album ---------- */
const LAYS = [['row', 'Buttons below', '<rect x="3" y="3" width="40" height="16" rx="3" opacity=".3"/><rect x="3" y="22" width="20" height="3.500" rx="1.700"/><circle cx="6.500" cy="33" r="3.500" opacity=".6"/><circle cx="15.500" cy="33" r="3.500" opacity=".6"/><circle cx="38" cy="33" r="5"/>'], ['side', 'Play beside the title', '<rect x="3" y="3" width="40" height="19" rx="3" opacity=".3"/><rect x="3" y="26" width="18" height="4" rx="2"/><rect x="3" y="32.500" width="12" height="2.500" rx="1.200" opacity=".6"/><circle cx="28" cy="30.500" r="3.500" opacity=".6"/><circle cx="38" cy="30.500" r="5"/>'], ['mid', 'Centred', '<rect x="3" y="3" width="40" height="16" rx="3" opacity=".3"/><rect x="12" y="22" width="22" height="4" rx="2"/><circle cx="8" cy="33" r="3.500" opacity=".6"/><rect x="14" y="29.500" width="18" height="7" rx="3.500"/><circle cx="38" cy="33" r="3.500" opacity=".6"/>']];
let photoFor = '';
function customise(id) {
  const g = group(id); if (!g) return;
  const set = (v) => { saved.looks[id] = { ...saved.looks[id], ...v }; save(); stale.add('home'); stale.add('library'); };
  const build = async () => {
    const l = lookOf(id), own = art.has('look:' + id), k = faceOf(id, g), alts = k ? (await colours(k)).alts : [];
    ask(`<h3>Make it yours</h3><div class="body"><div class="thumbrow"><button class="pill" data-do="photo">${I.image}${own ? 'Change photo' : 'Choose a photo'}</button>${own ? '<button class="pill" data-do="plain">Use the cover</button>' : ''}</div>
      <div class="lab">Title font</div><div class="pickrow" id="fonts">${Object.entries(FONTS).map(([f, v]) => `<button class="fontb" data-do="font:${f}" aria-pressed="${l.font === f}" style="${lettering({ font: f })}"><b style="font-size:${(18 * v[3] ** .8).toFixed(1)}px">${/[a-z]/i.test(v[0]) ? esc(g.title.length > 11 ? g.title.split(' ')[0].slice(0, 11) : g.title) : v[0]}</b><span>${v[0]}</span></button>`).join('')}</div>
      <div class="lab">Title size</div><div style="display:flex;align-items:center;gap:14px;padding-inline:22px"><b style="font-size:13px">A</b><div class="sl" id="size"></div><b style="font-size:24px">A</b></div>
      <div class="lab">Layout</div><div class="pickrow">${LAYS.map(([a, n, d]) => `<button class="layb" data-do="lay:${a}" aria-pressed="${l.lay === a}" aria-label="${n}"><svg viewBox="0 0 46 40">${d}</svg></button>`).join('')}</div>
      <div class="lab">Colour</div><div class="pickrow swatches"><button data-do="hue:auto" aria-pressed="${l.hue == null}" class="auto">From the picture</button>${alts.map((x) => `<button data-do="hue:${x.h.toFixed(0)}" aria-label="Colour" aria-pressed="${l.hue != null && Math.abs(l.hue - x.h) < 1}" style="background:${hex(.55, .14, x.h)}"></button>`).join('')}${[25, 60, 145, 235, 300, 350].map((x) => `<button data-do="hue:${x}" aria-label="Colour" aria-pressed="${l.hue === x}" style="background:${hex(.42, .11, x)}"></button>`).join('')}<button data-do="hue:-1" aria-label="Black" aria-pressed="${l.hue === -1}" style="background:#121215"></button></div><div style="height:10px"></div></div>`, async (a) => {
      const [w, v] = a.split(':');
      if (w === 'photo') { photoFor = id; $('photo').click(); return; }
      if (w === 'plain') { art.delete('look:' + id); await DB.run('art', 'readwrite', (s) => s.delete('look:' + id)).catch(() => {}); set({}); }
      if (w === 'font') set({ font: v }); if (w === 'lay') set({ lay: v }); if (w === 'hue') set({ hue: v === 'auto' ? null : +v });
      const x = $('fonts').scrollLeft, y = $('sheet').querySelector('.body').scrollTop; tickle(6); await openPage(id, true); await build(); $('fonts').scrollLeft = x; $('sheet').querySelector('.body').scrollTop = y;
    }, true);
    const from = .7, to = 1.6; Motion.slider($('size'), { value: (l.size - from) / (to - from), input: (v) => { const n = from + v * (to - from), i = $('page').querySelector('.info'); i?.style.setProperty('--fz', (FONTS[lookOf(id).font][3] * n).toFixed(3)); }, up: (v) => set({ size: +(from + v * (to - from)).toFixed(2) }) });
  };
  const start2 = async () => { if (page !== id) { go(id); await new Promise((r) => setTimeout(r, 420)); } await build(); $('page').scrollTo({ top: side * .62, behavior: 'smooth' }); };
  void start2();
}
$('photo').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && photoFor) void usePhoto(f, photoFor); };
async function usePhoto(f, id) {
  try { const full = await shrink(f, 1200), thumb = await shrink(full, 300); await DB.run('art', 'readwrite', (s) => s.put({ full, thumb }, 'look:' + id)).catch(() => toast('Kept only until you close VORTX')); art.set('look:' + id, { full: URL.createObjectURL(full), thumb: URL.createObjectURL(thumb) }); }
  catch { toast('This picture could not be read'); return; }
  if (id === 'me') { myPhoto(); if ($('sheet').dataset.is === 'settings' && document.body.classList.contains('sheeted')) settings(); return; }
  if (saved.looks[id]?.hue != null) { delete saved.looks[id].hue; save(); }
  if (id.startsWith('album-')) newCover(id.slice(6), true); else { stale.add('home'); if (page === id) await openPage(id, true); }
  if (document.body.classList.contains('open-view')) customise(id); else toast('New cover set');
}
/* A picture shared to VORTX from another app: for the song it was looked up for, or the one that plays. */
window.__shared = async () => {
  let b; try { b = await (await fetch('shared?' + Date.now())).blob(); } catch { return; } const s = cur();
  ask(`<h3>Use this picture</h3><div class="body">${s ? opt('album-' + s.ak, I.songs, `As the cover of “${esc(s.title)}”`) : ''}${saved.lists.map((u) => opt('list-' + u.id, I.lists, 'For ' + esc(u.name))).join('')}${opt('me', I.me, 'As my photo')}</div>`, (a) => { shut(); void usePhoto(b, a); });
};
/* ⋯ on an album or playlist */
function pageMenu(id) {
  const g = group(id), own = g?.own; if (!g) return;
  ask(`<div class="who">${faceOf(id, g) ? img(faceOf(id, g)) : ''}<div><b class="cut">${esc(g.title)}</b><span class="cut">${esc(g.artist || many(g.songs.length, 'song'))}</span></div></div><div class="body">${id.startsWith('net-') ? '' : opt('look', I.brush, 'Make it yours<small>Photo, title font, layout and colour</small>')}${g.songs.length ? opt('last', I.queue, 'Play after the current songs') : ''}${g.songs.length && shell && !id.startsWith('net-') ? opt('covers', I.down, 'Find a sharper cover online') : ''}${own ? opt('name', I.songs, 'Rename') + opt('del', I.bin, 'Delete this playlist') : ''}</div>`, (a) => {
    shut(); if (a === 'look') later(() => customise(id)); if (a === 'last') acts['queue-all'](); if (a === 'covers') acts.covers(); if (a === 'name') later(() => rename(own));
    if (a === 'del') later(() => ask(`<h3>Delete “${esc(own.name)}”?</h3><div class="body"><div class="opt" style="color:var(--soft)">The songs stay in VORTX.</div>${opt('yes', I.bin, 'Delete')}${opt('no', I.back, 'Keep it')}</div>`, (x) => { shut(); if (x !== 'yes') return; saved.lists = saved.lists.filter((u) => u !== own); delete saved.looks[id]; art.delete('look:' + id); void DB.run('art', 'readwrite', (s) => s.delete('look:' + id)).catch(() => {}); save(); stale.add('home'); toast('Playlist deleted'); back(); }));
  });
}
function coverSheet(s) {
  const id = 'album-' + s.ak, own = art.has('look:' + id);
  ask(`<div class="who">${img(s.ak)}<div><b class="cut">${esc(s.album || s.title)}</b><span class="cut">${esc(s.artist)}</span></div></div><div class="body">${shell ? opt('find', I.search, 'Find it online') : ''}${opt('photo', I.image, 'Choose a photo')}${shell?.pick ? opt('mine', I.explore, 'Pick it myself<small>Tap the right cover from many music shops</small>') : ''}${own ? opt('plain', I.cross, 'Remove my photo') : ''}</div>`, (a) => { shut(); if (a === 'photo') { photoFor = id; $('photo').click(); } if (a === 'find') findCover(s.ak); if (a === 'mine') pickCovers(s.ak); if (a === 'plain') { art.delete('look:' + id); void DB.run('art', 'readwrite', (x) => x.delete('look:' + id)).catch(() => {}); newCover(s.ak, true); } });
}

/* ---------- Settings ---------- */
const profile = () => `<div class="set"><button data-do="me"><span class="mepic">${art.has('look:me') ? `<img alt="" src="${esc(pic('look:me'))}">` : I.me}</span>${line2('Your photo', art.has('look:me') ? 'Tap to change it' : 'Tap to choose one. It shows at the top of every page')}</button></div>`;
const line2 = (t, small) => `<div class="x">${t}${small ? `<small>${small}</small>` : ''}</div>`, sw1 = (k, t, small) => `<div class="tgl">${line2(t, small)}<div class="tg" data-key="${k}" tabindex="0" aria-label="${t}"></div></div>`, link = (a, icon, t, r = '', small = '') => `<button data-do="${a}">${icon}${line2(t, small)}<span class="r">${r}</span></button>`;
function settings() {
  const own = [...songs.values()].filter((s) => !s.sample && !s.online).length;
  ask(`<h3>Settings</h3><div class="body">${profile()}${shell ? `<div class="set">${updateRow()}</div>` : ''}
    <div class="lab">Liquid glass</div><div class="set"><div class="glassrow">${I.clear}<div class="sl" id="tinted" role="slider" aria-label="Glass, clear to tinted"></div>${I.tinted}</div>${sw1('light', 'Light glass', 'No bending. Fastest on older phones')}</div>
    <div class="lab">Covers</div><div class="set">${sw1('online', 'Find covers online', shell ? 'Sharp covers by song name' : 'Works in the Android app')}${shell ? sw1('mobile', 'Also on mobile data', 'About 200 KB for each cover') + link('look', I.image, 'Look for all covers again', '', `<span id="cv">${coverNews()}</span>`) + link('lack', I.explore, 'Pick missing covers', '', `<span id="cm">${lackNews()}</span>`) : ''}</div>
    ${shell ? `<div class="lab">Online music</div><div class="set">${link('tube', I.net, 'YouTube search', saved.tube ? 'On' : 'Off', saved.tube ? 'With your own key' : 'Needs your own free key, once')}${link('sources', I.net, 'External Media Sources', modules().length ? `${modules().filter((m) => m.on).length} on` : '', 'Connect open music services')}</div>` : ''}<div class="lab">Lyrics and player</div><div class="set">${sw1('songwords', 'Find lyrics online', shell ? 'By song name, then kept on your phone' : 'Works in the Android app')}${sw1('pulse', 'Living cover', 'Its light follows the drums and the bass')}${sw1('real', 'Show the real file type', 'The badge says MP3 320 kbps where a file is not lossless')}</div>
    <div class="lab">App</div><div class="set">${sw1('haptic', 'Vibration', 'A small tick when you slide between tabs')}${!shell && own ? sw1('samples', 'Sample songs', 'The twelve songs that came with VORTX') : ''}${sw1('fps', 'Show frame rate', 'Check how smooth it runs')}</div>
    <div class="set">${shell ? link('scan', I.repeat, 'Look for new songs', many(all.length, 'song')) + (saved.hide.length ? link('unhide', I.songs, 'Bring back removed songs', saved.hide.length) : '') : link('add', I.plus, 'Add MP3 files', own ? many(own, 'song') : '') + (own ? link('wipe', I.bin, 'Remove all my songs') : '')}</div>
    <div class="setnote">Your music stays on this device. ${shell ? 'For covers and lyrics only the song name, artist, album and length are sent: to Deezer, MusicBrainz, the Cover Art Archive, TheAudioDB and LRCLIB. Covers you pick yourself come from COV, covers.musichoarders.xyz, or a Google picture search. What you search for under Online goes to MusicBrainz, to the sources you connected and, with your key, to YouTube. Search and playback of YouTube songs use YouTube API Services: <button data-do="terms">YouTube Terms</button>, <button data-do="privacy">Google Privacy Policy</button>.' : ''}</div></div>`, (a) => {
    if (a === 'add') { shut(); $('files').click(); }
    if (a === 'me') { photoFor = 'me'; $('photo').click(); }
    if (a === 'look') { shell.forget(); shut(); wantCovers(true); toast('Looking for covers'); }
    if (a === 'sources') sourceSheet(); if (a === 'tube') tubeKey(); if (a === 'terms' || a === 'privacy') shell?.link?.(a === 'terms' ? 'https://www.youtube.com/t/terms' : 'https://policies.google.com/privacy');
    if (a === 'lack') { shut(); pickCovers(); }
    if (a === 'scan') { shut(); scan(true); }
    if (a === 'unhide') { saved.hide = []; save(); shut(); refresh(); toast('All songs are back'); }
    if (a === 'update') { if (update.kind === 'new' || update.kind === 'ready') install(); else if (update.kind !== 'busy') void check(); }
    if (a === 'wipe') ask(`<h3>Remove all ${own} songs from VORTX?</h3><div class="body"><div class="opt" style="color:var(--soft)">The MP3 files stay on your phone. Playlists lose these songs.</div>${opt('yes', I.bin, 'Remove all')}${opt('no', I.back, 'Keep them')}</div>`, (x) => { shut(); if (x === 'yes') void remove([...songs.values()].filter((s) => !s.sample && !s.online).map((s) => s.id)); });
  });
  $('sheet').dataset.is = 'settings'; countLacking();
  const done = { pulse: () => { feel(); tend(); }, light: (v) => { Glass.light = v; paned = false; for (const k in G) G[k].rest(false); pane.hide(); mistNow(); wake(); }, fps: meter, samples: refresh, online: netRules, mobile: netRules, real: () => { const s = cur(); if (s) $('p-kind').innerHTML = kind(s, true); if (page) void openPage(page, true); } };
  for (const t of $('sheet').querySelectorAll('.tg')) { const k = t.dataset.key; Motion.toggle(t, !!saved[k], (v) => { saved[k] = v; save(); tickle(8); done[k]?.(v); }); t.parentNode.addEventListener('click', (e) => { if (!t.contains(e.target)) live.get(t).flip(); }); t.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); live.get(t).flip(); } }); }
  Motion.slider($('tinted'), { value: saved.tinted, input: (v) => tint(v), up: (v) => { saved.tinted = +v.toFixed(3); save(); } });
}
const netRules = () => { shell?.online?.(saved.online, saved.mobile); if (saved.online) wantCovers(); };
const tint = (v) => document.documentElement.style.setProperty('--clear', (.30 + v * .6).toFixed(3));

/* ---------- Updates from the project's GitHub releases ---------- */
const TEST = true; let update = { kind: 'idle' };
const say = (kind, more = {}) => { update = { ...update, ...more, kind }; { const b = $('sheet').dataset.is === 'settings' && $('sheet').querySelector('[data-do=update]'); if (b) b.outerHTML = updateRow(); } const n = document.querySelector('.news-slot'); if (n) n.innerHTML = newsInner(); };
const updateRow = () => { const u = update, small = { idle: 'Tap to check for updates', checking: 'Checking', now: 'You have the newest version', new: esc((u.notes || []).join('. ') || 'A new version is ready'), busy: esc(u.text || 'Downloading'), ready: 'Downloaded. Tap to install', error: esc(u.text || '') }[u.kind];
  return `<button data-do="update">${I.down}<div class="x">${u.kind === 'new' || u.kind === 'ready' ? `Update to version ${esc(u.version)}` : `Version ${esc(shell.version())}`}<small>${small}</small>${u.kind === 'busy' ? `<div class="bar"><i style="width:${u.percent || 0}%"></i></div>` : ''}</div></button>`; };
const newsInner = () => shell && (update.kind === 'new' || update.kind === 'busy' || update.kind === 'ready') ? `<button class="news" data-act="update">${I.down}<div><b>${update.kind === 'busy' ? esc(update.text || 'Downloading') : `VORTX ${esc(update.version)} is here`}</b><span>${update.kind === 'busy' ? `${update.percent || 0} %` : 'Tap to update'}</span></div></button>` : lackCard();
/* When the search is over and some songs still have no cover, Home says so once. */
const lackCard = () => shell && lacking > 0 && lacking !== saved.lackSeen ? `<button class="news" data-act="lack">${I.image}<div><b>${many(lacking, 'album')} without a cover</b><span>Tap to pick them. One tap for each</span></div></button>` : '';
const news = () => `<div class="news-slot">${newsInner()}</div>`;
/* The newest version lies in the project itself, in the branch "updates": a small note (latest.json) and the APK. */
async function check(quiet) {
  if (TEST) { if (!quiet) say('error', { text: 'This is a test app. It does not update itself.' }); return; }
  if (!shell || ['checking', 'busy'].includes(update.kind)) return;
  if (!quiet) say('checking');
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${shell.repo()}/updates/latest.json?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(r.status === 404 ? 'No version found on GitHub. The project has to be public.' : 'GitHub did not answer. Try again in a few minutes.');
    const j = await r.json(); saved.checked = Date.now(); save();
    if (j.code > shell.build() && j.file) { say('new', { version: j.version, url: j.file, sha: j.sha256 || '', notes: (j.notes || []).slice(0, 6) }); if (saved.offered !== j.code || !quiet || Date.now() - (saved.offeredAt || 0) > 20 * 3600e3) { saved.offered = j.code; saved.offeredAt = Date.now(); save(); if (quiet) offer(); } }
    else if (!quiet) say('now'); else update.kind = 'idle';
  } catch (e) { if (!quiet) say('error', { text: navigator.onLine === false ? 'You are offline.' : /GitHub|public/.test(e.message) ? e.message : 'Could not reach GitHub. Check your connection.' }); }
}
/* A new version shows itself when the app opens. */
function offer() {
  if (document.body.classList.contains('sheeted') || sheet.to || update.kind !== 'new') return;
  ask(`<h3>VORTX ${esc(update.version)} is here</h3><div class="body">${update.notes.map((n) => `<div class="opt" style="min-height:36px"><span style="color:var(--soft)">• ${esc(n)}</span></div>`).join('')}<div class="pair" style="margin-top:12px"><button class="pill" data-do="no">Later</button><button class="pill fill" data-do="ok">Update now</button></div></div>`, (a) => { shut(); if (a === 'ok') { install(); toast('Downloading the update'); } });
}
function install() { if (update.url) { say('busy', { text: 'Downloading', percent: 0 }); shell.update(update.url, update.sha || ''); } }
window.__update = (kind, detail) => {
  if (kind === 'progress') say('busy', { text: 'Downloading', percent: +detail }); else if (kind === 'restart') say('busy', { text: 'Installing. VORTX closes for a moment', percent: 100 });
  else if (kind === 'permission') say('ready', { text: '' }), toast('Allow VORTX to install apps, then come back'); else if (kind === 'confirm' || kind === 'ready') say('ready'); else if (kind === 'error') { say('error', { text: detail }); toast(detail); if (update.url) update.kind = 'new'; }
};
/* ---------- Covers from the internet (in the app). By song name, sharp, one after the other. ---------- */
/* File names carry a lot that is not part of the song's name. */
const tidy = (t) => String(t || '').replace(/_/g, ' ').replace(/\b(?:www\.)?[\w-]+\.(?:com|in|net|org|co|info|me|pk|cc|fm|mobi|guru|site|xyz|se|to)\b/gi, ' ')
  .replace(/[([{][^)\]}]*\b(?:official|video|audio|lyrics?|lyrical|kbps|full song|hd|hq|4k|remaster(?:ed)?|visuali[sz]er|explicit|clean|prod|feat|ft|with|from|mp3|slowed|reverb|lo-?fi|bass boosted|title track|original)\b[^)\]}]*[)\]}]/gi, ' ')
  .replace(/\b\d{2,3}\s*kbps\b/gi, ' ').replace(/\s(?:feat|ft)\.?\s.+$/i, ' ').replace(/\s*[|｜].*$/, '').replace(/\s-\s(?:official|lyric|full|audio|video|single|remaster).*$/i, '').replace(/\s{2,}/g, ' ').replace(/^[\s\-–.]+|[\s\-–.]+$/g, '');
/* Channels and record companies that download sites and converters write where the artist belongs. */
const LABEL = /^(?:<?unknown(?: artist)?>?|various(?: artists)?|t-? ?series.*|zee music.*|sony ?music.*|saregama.*|tips(?: official| music| films)?|yrf|speed records|eros now.*|.*vevo|ultra (?:music|bollywood).*|venus(?: music)?|shemaroo.*|aditya music.*|lahari.*|think music.*|universal music.*|desi music factory|white hill.*|geet mp3|jass records|humble music|play dmf|goldmines.*|panorama music|times music.*|worldwide records.*|admin|artist)$/i;
const people = (a) => { const w = tidy(String(a || '').replace(/\s+-\s+topic$/i, '')), l = w.split(/\s*(?:,|;|\/|&|\+|\bx\b|\bvs\.?(?=\s)|\bfeat\.?(?=\s)|\bft\.?(?=\s)|\band\b)\s*/i); return [l[0], ...(l.length === 2 && w.split(' ').length < 6 ? [w] : []), ...l.slice(1)].map((x) => x.trim()).filter((x) => x.length > 1 && x.length < 40 && !LABEL.test(x)); };
const raw = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), each = (l) => { const had = new Set(); return l.filter((x) => { const b = raw(x); return b && !had.has(b) && had.add(b); }); };
/* What to look for: every name the song may go by and everyone who may have made it, the surest first. Titles from video sites
   carry the film and the singers: "Kesariya - Brahmastra | Ranbir | Pritam | Arijit Singh". */
const wanted = (a) => {
  const s = a.songs[0], segs = String(s.title).split(/\s*[|｜]\s*|\s+[-–—]\s+/).map((x) => tidy(x)).filter((x) => x && x.length < 70), film = /\b(?:from|movie|film)\s+["“'‘]?([^"”'’)\]|]+)/i.exec(s.title)?.[1], feat = /\b(?:feat|ft)\.?\s+([^)\]|]+)/i.exec(s.title)?.[1], known = each([...people(s.albumArtist), ...people(s.artist)]);
  const swapped = segs.length > 1 && known.some((x) => raw(x) === raw(segs[0])), t = (swapped ? segs[1] : segs[0]) || tidy(s.title) || s.title, others = segs.filter((x) => x !== t);
  return { k: a.key, ids: a.songs.map((x) => x.id), t, a: known[0] || '', al: tidy(s.album || film || '').replace(/\s*[([].*$/, '') || (known.length && others[0] && !known.some((x) => raw(x) === raw(others[0])) ? others[0] : ''), d: Math.round(s.dur || 0),
    as: each([...known, ...people(feat), ...others.flatMap(people), ...(known.length ? [] : segs.slice(0, 1))]).slice(0, 8), ts: each([t, ...(known.length ? [] : segs.slice(1, 2)), ...a.songs.slice(1, 3).map((x) => tidy(x.title))]).slice(0, 4) };
};
let found2 = [0, 0, 0]; const coverNews = () => found2[1] ? `${found2[2] ? 'Looking: ' : ''}${found2[0]} of ${found2[1]} checked, ${found2[3] || 0} new` : 'One after the other, newest first';
window.__covers = (did, of, on, fresh) => { found2 = [did, of, on, fresh]; const e = $('cv'); if (e) e.textContent = coverNews(); if (!on) countLacking(); };
function wantCovers() { if (!shell?.covers || !saved.online || !all.length) return; shell.covers(allWanted()); }
function findCover(k, quiet) { const a = albums.get(k); if (!a) return; if (!shell?.cover) { if (!quiet) toast('Covers are looked up in the Android app'); return; } if (!quiet) toast('Looking for a sharper cover', true); shell.cover(JSON.stringify(wanted(a)), !quiet); }
/* Every album without a real cover, one after the other: the person taps the right one and the next comes up. */
const allWanted = () => JSON.stringify([...albums.values()].sort((a, b) => b.added - a.added).map(wanted));
function pickCovers(k) { if (!shell?.pick) { toast('Covers are picked in the Android app'); return; } if (!navigator.onLine) { toast('No internet right now'); return; } saved.lackSeen = lacking; save(); const a = k && albums.get(k); shell.pick(a ? JSON.stringify([wanted(a)]) : allWanted(), !a); }
let lacking = -1; window.__missing = (n) => { lacking = n; const e = $('cm'), s = document.querySelector('.news-slot'); if (e) e.textContent = lackNews(); if (s) s.innerHTML = newsInner(); };
const countLacking = () => { if (shell?.missing && all.length) shell.missing(allWanted()); };
const lackNews = () => lacking < 0 ? 'Go through them one by one' : lacking ? `${many(lacking, 'album')} left. Tap the right cover, next one comes` : 'Every song has a cover';
/* A cover changed: show it everywhere it is on the screen. */
function newCover(k) {
  for (const n of [k, 'look:album-' + k]) { const a = art.get(n); if (a) a.pal = null; }
  for (const i of document.querySelectorAll('img[data-k]')) if (i.dataset.k === k) i.src = pic(k);
  stale.add('home'); stale.add('radio'); if (cur()?.ak === k) void face(cur());
  const g = page && group(page); if (g && [k, 'look:album-' + k].includes(faceOf(page, g))) void openPage(page, true); 
}
window.__cover = (k, what, asked) => {
  if (what === 'new') { const id = albums.get(k)?.songs[0].id.slice(2); if (id) { const v = Date.now().toString(36); art.set(k, { full: `art/${id}?big&${v}`, thumb: `art/${id}?${v}` }); newCover(k); } }
  if (asked) toast({ new: 'New cover', none: 'Not found by name. Tap “Pick it myself” to choose one', offline: 'No internet right now', good: 'This cover is already sharp' }[what] || 'Done');
};

/* ---------- Songs on the phone ---------- */
let access = shell ? shell.access() : 'yes', scanning = false, loud = false;
const PLACES = /^(downloads?|music|audio|songs?|media|documents|whatsapp audio|telegram|bluetooth|0|<unknown>|)$/i;
/* Files without an album get the name of their folder from the phone, and download sites write their own name there. Such songs
   have nothing to do with each other: each one is on its own and gets its own cover. */
function loners(list) {
  const by = new Map(), out = new Set(); for (const m of list) { let g = by.get(m.albumId); if (!g) by.set(m.albumId, g = { name: m.album, folder: m.folder, who: new Set(), numbered: false }); g.who.add(m.artist); g.numbered ||= m.track > 0; if (m.albumArtist) g.head = true; }
  for (const [id, g] of by) if (PLACES.test(g.name) || !tidy(g.name) || LABEL.test(g.name) || (/^(?:hindi|punjabi|english|bollywood|new|old|best|top|my|all|love|sad|party|romantic|telugu|tamil|haryanvi|bhojpuri)\b.*\b(?:songs?|mp3|music|hits|mix|playlist|collection)\b/i.test(g.name) && !g.head) || (g.name === g.folder && !g.numbered && !g.head && g.who.size > 2)) out.add(id);
  return out;
}
function phoneSongs(list) {
  { const l = [...songs.values()].filter((s) => s.online); songs.clear(); for (const s of l) songs.set(s.id, s); netBack(); } const alone = loners(list);
  for (const m of list) {
    let title = m.title, artist = /^<unknown>$/i.test(m.artist) ? '' : m.artist, album = alone.has(m.albumId) || (m.album === m.folder && !artist) ? '' : m.album;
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
  refresh(); layout(first); wantCovers();
  if (loud) { const n = all.length - before; toast(n > 0 ? `${many(n, 'new song')} found` : all.length ? 'No new songs' : 'No songs found'); } loud = false;
};
window.__access = (yes) => { access = yes ? 'yes' : 'no'; if (yes) { scanning = true; refresh(); shell.scan(); } else { toast('VORTX needs this to find your songs'); } };
/* The phone's back button. */
window.__back = () => { if (document.body.classList.contains('sheeted')) shut(); else if (sheet.to) closePlayer(); else if (page) back(); else if (tab === 4 && $('q').value) $('clear').click(); else if (tab) go('home'); else return false; return true; };
window.__shown = () => { if (access !== 'yes' && shell.access() === 'yes') window.__access(true); if (Date.now() - (saved.checked || 0) > 20 * 60e3) void check(true); };
window.__toast = (t) => toast(t);
const hush = () => { clearTimeout(toastJob); $('toast').classList.remove('on'); }; let toastJob = 0; function toast(t, stay) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastJob); if (!stay) toastJob = setTimeout(() => $('toast').classList.remove('on'), 2200); }
function fav(id) { saved.favs = isFav(id) ? saved.favs.filter((x) => x !== id) : [id, ...saved.favs]; save(); buttons(); toast(isFav(id) ? 'Added to favourites' : 'Removed from favourites'); stale.add('home'); if (page === 'list-favs') void openPage(page, true); }

/* ---------- Online music ---------- */
/* This is the bridge between three things that do not know each other: the sources (sources.js), the search page, and the player.
   A song from a source gets the same shape as one from the phone, so queue, player, lyrics and playlists take it as it is. It
   never mixes into the library, and it carries the name of its source wherever it shows up. */
const NET = { on: false, kind: 'all', people: null, discs: null, libBad: '', lang: '', from: '', key: '', busy: 0, found: null, bad: [] }, answers = new Map(); let netNo = 0;
const LANGS = [['', 'Any language'], ...['Hindi', 'Punjabi', 'English', 'Tamil', 'Telugu', 'Haryanvi', 'Bhojpuri', 'Marathi', 'Bengali', 'Gujarati', 'Malayalam', 'Kannada', 'Urdu', 'Korean', 'Spanish'].map((x) => [x.toLowerCase(), x])];
const isNet = (id) => !!id && /^[xyc]-/.test(id), modules = () => saved.sources || [], TUBE = { id: 'youtube', get on() { return !!saved.tube; }, source: { name: 'YouTube', version: '1' } }, moduleOf = (k) => k === 'youtube' ? TUBE : modules().find((m) => m.id === k), moduleOn = (k) => !!moduleOf(k)?.on, place2 = (s) => moduleOf(s.online)?.source.name || 'Online';
const badge = (s) => s.online ? `<i class="src">${esc(place2(s))}</i>` : '';
/* The app does the asking: only over https, only the servers a source named, and nothing about the person goes along. */
const reach = (url, hosts) => new Promise((ok, no) => {
  if (!shell?.source) { no(new Sources.Refused('Only in the Android app', 'Sources can be connected in the Android app.')); return; } const n = ++askNo, late = setTimeout(() => { if (asked.delete(n)) no(new Sources.Refused('No answer', 'It took too long. Check your internet and try again.')); }, 25000);
  asked.set(n, (t) => { clearTimeout(late); let a; try { a = JSON.parse(t); } catch { a = { error: 'odd' }; } if (!a.error) { ok(a); return; } no(a.error === 'offline' ? new Sources.Refused('No internet', 'It could not be reached. Check your internet and try again.') : a.error === 'host' ? new Sources.Refused('Sent somewhere else', 'The server passed the request on to a place the source did not name, so VORTX stopped.') : new Sources.Refused('An unexpected answer', 'The answer was not text, or far too big.')); }); shell.source(n, url, hosts.join(' '));
});
/* Plays the start of a song without a sound, with the same player that plays all music. Only then is it certain that a source works. */
const hearing = (url) => new Promise((ok) => { if (!shell?.trial) { ok({ why: 'app' }); return; } const n = ++askNo; asked.set(n, (t) => { try { ok(JSON.parse(t)); } catch { ok({ why: 'odd' }); } }); shell.trial(n, url); setTimeout(() => { if (asked.delete(n)) ok({ why: 'slow' }); }, 26000); });
async function trialPlay(s, l) {
  let why = ''; for (const x of l.slice(0, 3)) { const a = await hearing(x.audio); if (a.ok) return { title: x.title, length: a.d > 1 ? time(a.d) : '' }; why = a.why; }
  throw new Sources.Refused('Its songs do not play', why === 'slow' ? 'Search works, but the sound did not start in time. Try again with better internet.' : `Search works, but none of the first songs could be played, so ${s.name} was not connected.`);
}
/* Search and playback, both for real. Nothing counts as connected before. */
async function trial(s, values, step = () => {}) {
  const l = await Sources.search(s, s.test, reach, values); if (!l.length) throw new Sources.Refused('The trial search found nothing', `“${s.test}” gave no songs that can be played.`); step(['ok', 'Trial search works', `“${s.test}” found ${many(l.length, 'song')}`], 'Playing one without sound');
  const p = await trialPlay(s, l); step(['ok', 'Trial playback works', `“${p.title}”${p.length ? ', ' + p.length : ''}`]);
}
const saying = (e) => e instanceof Sources.Refused ? e : new Sources.Refused('Something went wrong', 'Try again in a moment.');

function netSong(from, o) {
  const id = o.key || `x-${from}-${/^[\w-]{1,40}$/.test(o.id) ? o.id : slug(o.id)}`, ak = o.ak || id, s = { albumArtist: o.albumArtist || '', track: o.track || 0, disc: 1, kbps: 0, fmt: '', added: 0, at: o.at || 0, id, ak, online: from, title: o.title, artist: o.artist, album: o.album || '', genre: o.genre || '', year: o.year || '', dur: o.dur || 0, cover: o.cover, audio: o.audio, page: o.page };
  songs.set(id, s); if (!art.has(ak)) art.set(ak, { full: `net/${ak}?big`, thumb: `net/${ak}` }); return s;
}
/* Tells the app where the sound and the picture of a song are. A source that is switched off gives no sound. */
const know = (l) => { if (l.length) shell?.know?.(JSON.stringify([...l.map((s) => ({ id: s.id, title: s.title, artist: s.artist, album: s.album, art: s.cover, url: moduleOn(s.online) ? s.audio : '' })), ...new Map(l.filter((s) => s.ak !== s.id).map((s) => [s.ak, { id: s.ak, title: s.album, artist: s.albumArtist || s.artist, art: s.cover }])).values()])); return l; };
/* Only what is in the queue, in the favourites or in a playlist is remembered. */
function keepNet() { const o = {}; for (const id of [...(saved.last?.queue || []), ...saved.favs, ...saved.lists.flatMap((u) => u.ids)]) { const s = isNet(id) && !o[id] && songs.get(id); if (s) o[id] = { from: s.online, title: s.title, artist: s.artist, album: s.album, genre: s.genre, year: s.year, dur: s.dur, cover: s.cover, audio: s.audio, page: s.page, ...(s.ak === id ? {} : { ak: s.ak, track: s.track, albumArtist: s.albumArtist }), ...(s.at ? { at: s.at } : {}) }; } saved.net = o; }
function netBack() { know(Object.entries(saved.net || {}).filter(([, o]) => moduleOf(o.from)).map(([id, o]) => songs.get(id) || netSong(o.from, { ...o, key: id }))); }

/* One question goes to every source that is on. Their songs come in turns: the best of each first. */
async function goNet() {
  const q = $('q').value.trim(); $('q').blur(); if (!q && !NET.lang) return; const l = modules().filter((m) => m.on), key = netKey(q), no = ++netNo; if (saved.tube) l.unshift(TUBE); if (q) void shelvesFor(q, no); if (!l.length) { NET.key = key; NET.found = []; NET.bad = []; NET.busy = 0; remind(q); netShow(); return; }
  remind(q); NET.key = key; NET.bad = []; const was = answers.get(key); if (was) { NET.found = was; NET.busy = 0; netShow(); $('search').scrollTop = 0; return; }
  const words = q ? (NET.lang && !q.toLowerCase().includes(NET.lang) ? `${q} ${NET.lang}` : q) : `${NET.lang} songs`, got = l.map(() => []); NET.found = []; NET.busy = l.length; netShow(); $('search').scrollTop = 0;
  await Promise.all(l.map(async (m, i) => { try { got[i] = m === TUBE ? await tubeSearch(words, LANG2[NET.lang]) : know((await Sources.search(m.source, words, reach, m.values)).map((o) => netSong(m.id, o))); } catch (e) { if (no === netNo) NET.bad.push(m === TUBE ? plainly(e.message) : m.source.name + ': ' + saying(e).message); } if (no !== netNo) return; NET.busy--; const all = l[0] === TUBE ? [...got[0]] : [], rest = l[0] === TUBE ? got.slice(1) : got; for (let k = 0; k < Math.max(0, ...rest.map((g) => g.length)); k++) for (const g of rest) if (g[k]) all.push(g[k]); NET.found = all; netShow(); }));
  if (no === netNo && !NET.bad.length) { answers.set(key, NET.found); if (answers.size > 30) answers.delete(answers.keys().next().value); }
}
function netShow() { if (tab === 4 && !page && NET.on) render('search'); else stale.add('search'); }
const netFound = () => (NET.found || []).filter((s) => !NET.from || s.online === NET.from);
const swap = () => `<div class="sorts"><button data-act="net" data-net="here" aria-pressed="${!NET.on}">On this phone</button><button data-act="net" data-net="there" aria-pressed="${NET.on}">Online</button></div>`;
const LANG2 = { hindi: 'hi', punjabi: 'pa', english: 'en', tamil: 'ta', telugu: 'te', haryanvi: 'hi', bhojpuri: 'hi', marathi: 'mr', bengali: 'bn', gujarati: 'gu', malayalam: 'ml', kannada: 'kn', urdu: 'ur', korean: 'ko', spanish: 'es' };
const netKey = (q) => [NET.lang, q.toLowerCase(), !!saved.tube, modules().filter((m) => m.on).map((m) => m.id + m.source.version)].join('|');
const remind = (q) => { if (q) { saved.asked = [q, ...(saved.asked || []).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8); save(); } };
/* Artists and albums come from the open library, one after the other, while the songs come from YouTube. */
async function shelvesFor(q, no) {
  NET.people = NET.discs = null; NET.libBad = ''; const got = (k, v) => { if (no !== netNo) return; NET[k] = v; netShow(); };
  try { got('people', await findPeople(q)); got('discs', await findRecords(q)); } catch (e) { if (no !== netNo) return; NET.people ||= []; NET.discs ||= []; NET.libBad = libSays(e); netShow(); }
}
function netPage() {
  const chip = (k, v, t, on) => `<button data-act="net" data-net="${k}" data-v="${esc(v)}" aria-pressed="${on}">${esc(t)}</button>`, q = $('q').value.trim(), on = [...(saved.tube ? [TUBE] : []), ...modules().filter((m) => m.on)], fresh = NET.key === netKey(q), K = NET.kind;
  let h = swap(); if (!shell) return h + '<div class="empty"><b>Online music plays in the Android app</b>This page only has the songs you add.</div>';
  h += `<div class="sorts slide">${[['all', 'All'], ['songs', 'Songs'], ['artists', 'Artists'], ['albums', 'Albums']].map((x) => chip('kind', x[0], x[1], K === x[0])).join('')}</div>`; if (K === 'all' || K === 'songs') h += `<div class="sorts slide" data-keep="lang">${LANGS.map((l) => chip('lang', l[0], l[1], NET.lang === l[0])).join('')}</div>`;
  if (on.length > 1 && K === 'songs') h += `<div class="sorts slide">${chip('from', '', 'All sources', !NET.from)}${on.map((m) => chip('from', m.id, m.source.name, NET.from === m.id)).join('')}</div>`;
  if (!saved.tube) h += `<button class="news" data-act="net" data-net="key">${I.net}<div><b>Turn on YouTube search</b><span>Needs your own free Google key, once. Artists and albums work without it</span></div></button>`;
  if (!fresh) return h + (q || NET.lang ? `<div class="pair" style="margin-top:16px"><button class="pill fill" data-act="net" data-net="ask">${I.search}Search online</button></div>` : '') + (q ? '' : (saved.asked || []).length ? `<h2>Searched before</h2><div class="rows">${saved.asked.map((x) => `<div class="row" role="button" tabindex="0" data-act="net" data-net="again" data-v="${esc(x)}"><div class="txt"><b class="cut">${esc(x)}</b></div></div>`).join('')}</div>` : '<div class="empty"><b>Search all the music there is</b>Type a song, an artist or an album, then press search.</div>');
  const l = netFound(), wait = '<div class="note">Looking…</div>', note = (t) => `<div class="note">${esc(t)}</div>`, short = K === 'all' && l.length > 6, asked1 = on.length > 0;
  const songs1 = () => (K === 'all' && (l.length || NET.busy) ? `<h2 ${short ? 'data-act="net" data-net="kind" data-v="songs"' : ''}>Songs${short ? I.into : ''}</h2>` : '') + (l.length ? `<div class="rows">${(short ? l.slice(0, 6) : l).map((s) => row(s, 'net', { time: 1 })).join('')}</div>` : NET.busy ? wait : NET.bad.length || !asked1 ? '' : K === 'songs' ? '<div class="empty"><b>No songs found</b>Try other words, or only the name of the artist.</div>' : '') + NET.bad.map(note).join('');
  const part = (title, v, card1, box) => v?.length ? (K === 'all' ? `<h2>${title}</h2>` : '') + `<div class="${K === 'all' ? 'shelf' : box}">${v.map(card1).join('')}</div>` : v || !q ? (K === 'all' ? '' : NET.libBad ? '' : `<div class="empty"><b>Nothing found</b>Try the name in English letters.</div>`) : K === 'all' && !NET.people ? '' : wait;
  if (K === 'songs') return h + songs1(); if (K === 'artists') return h + part('Artists', NET.people, faceCard, 'faces') + (NET.libBad ? note(NET.libBad) : ''); if (K === 'albums') return h + part('Albums', NET.discs, discCard, 'grid') + (NET.libBad ? note(NET.libBad) : '');
  const none = !l.length && !NET.busy && NET.people && !NET.people.length && NET.discs && !NET.discs.length && !NET.libBad && !NET.bad.length; return h + (none ? '<div class="empty"><b>Nothing found online</b>Try other words, or only the name of the artist.</div>' : songs1() + part('Artists', NET.people, faceCard) + part('Albums', NET.discs, discCard) + (NET.libBad ? note(NET.libBad) : ''));
}
const netTaps = {
  here: () => { NET.on = false; render('search'); }, there: () => { NET.on = true; render('search'); if ($('q').value.trim()) void goNet(); }, set: () => sourceSheet(), ask: () => void goNet(), again: (d) => { $('q').value = d.v; $('clear').hidden = false; void goNet(); },
  kind: (d) => { NET.kind = d.v; NET.from = ''; render('search'); $('search').scrollTop = 0; }, key: () => tubeKey(), who: (d) => void openPerson(d.id), disc: (d) => void openRecord(d.id),
  lang: (d) => { NET.lang = d.v; const x = $('search').querySelector('[data-keep]')?.scrollLeft || 0; render('search'); const e = $('search').querySelector('[data-keep]'); if (e) e.scrollLeft = x; if ($('q').value.trim() || d.v) void goNet(); }, from: (d) => { NET.from = d.v; render('search'); },
};
const netFind = (words) => { NET.kind = 'all'; if (sheet.to) { sheet.to = 0; trail = trail.filter((x) => x !== 'player'); wake(); } NET.on = true; NET.lang = NET.from = ''; $('q').value = words; $('clear').hidden = false; stale.add('search'); go('search'); void goNet(); };

/* ---------- External Media Sources: connect, switch, update, remove ---------- */
const EXAMPLE = () => 'https://github.com/' + (shell?.repo?.() || 'subhanshu08dec-dev/vortx');
const ticks = (l) => `<div class="steps">${l.map(([s, t, small]) => `<div class="${s}"><i>${s === 'ok' ? I.tick : s === 'no' ? I.cross : ''}</i><div>${esc(t)}${small ? `<small>${esc(small)}</small>` : ''}</div></div>`).join('')}</div>`;
function sourceSheet(link1 = '', trouble = null) {
  const l = modules(); ask(`<h3>External Media Sources</h3><div class="body"><div class="setnote lead">Connect an open music service, then search and play its songs in VORTX. Paste the link of its GitHub project or of its source file.</div>
    <div class="field"><input id="src-link" value="${esc(link1)}" placeholder="https://github.com/…" aria-label="Link of the source" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="pair"><button class="pill fill" data-do="connect">${I.net}Connect Source</button></div>
    ${trouble ? `<div class="trouble"><b>${esc(trouble.title)}</b>${esc(trouble.message)}</div>` : ''}${l.length ? '' : `<button class="news example" data-do="example">${I.songs}<div><b>Try the example</b><span>Audius: whole songs by independent artists, free, no account</span></div></button>`}
    ${l.length ? '<div class="lab">Installed</div>' : ''}${l.map((m) => `<div class="set module"><div class="tgl"><span class="tile1">${esc(m.source.name[0])}</span><div class="x">${esc(m.source.name)}<small>Version ${esc(m.source.version)} by ${esc(m.source.author)}</small></div><div class="tg" data-key="${esc(m.id)}" tabindex="0" aria-label="${esc(m.source.name)} on or off"></div></div><div class="deeds"><button data-do="update:${esc(m.id)}">Update</button><button data-do="about:${esc(m.id)}">Details</button><button data-do="remove:${esc(m.id)}">Remove</button></div></div>`).join('')}
    <div class="setnote lead">A source is only a description, never a program. It cannot see your songs or files. VORTX does not connect services that keep other apps out.</div></div>`, (a) => {
    const [what, id] = a.split(':'), m = moduleOf(id); if (what === 'connect') void connect($('src-link').value); if (what === 'example') { $('src-link').value = EXAMPLE(); void connect(EXAMPLE()); }
    if (what === 'update') void renew(m); if (what === 'about') aboutSource(m); if (what === 'remove') later(() => ask(`<h3>Remove ${esc(m.source.name)}?</h3><div class="body"><div class="opt" style="color:var(--soft)">Its songs leave your queue, favourites and playlists. Songs on your phone stay as they are.</div>${opt('yes', I.bin, 'Remove')}${opt('no', I.back, 'Keep it')}</div>`, (x) => { if (x === 'yes') dropSource(m); sourceSheet(); }));
  });
  for (const t of $('sheet').querySelectorAll('.tg')) { const m = moduleOf(t.dataset.key); Motion.toggle(t, m.on, (v) => switchSource(m, v)); t.parentNode.addEventListener('click', (e) => { if (!t.contains(e.target)) live.get(t).flip(); }); }
  $('src-link').onkeydown = (e) => { if (e.key === 'Enter') sheetGo?.('connect'); };
}
let checkNo = 0;
/* The checks are shown one by one while they happen. Nothing is added before the person says yes. */
async function connect(text, chosen) {
  const no = ++checkNo, done = [], show = (now) => { if (no === checkNo) ask(`<h3>Checking the source</h3><div class="body">${ticks([...done, ['now', now]])}<div class="pair"><button class="pill" data-do="stop">Cancel</button></div></div>`, () => { checkNo++; sourceSheet(text); }); }, fail = (e) => { if (no === checkNo) sourceSheet(text, saying(e)); };
  try {
    show('Is the link safe?'); const at = Sources.locate(text); done.push(['ok', 'The link is safe', at.from]); show('Looking for the source file'); const r = await Sources.load(chosen || text, reach); if (no !== checkNo) return;
    if (r.files) { if (r.files.length === 1) { void connect(text, r.files[0]); return; } ask(`<h3>Which one?</h3><div class="body">${r.files.map((f, i) => opt(String(i), I.net, esc(f.split('/').pop().replace('.json', '')))).join('')}</div>`, (a) => void connect(text, r.files[+a])); return; }
    done.push(['ok', 'Source file found', `VORTX source file, format ${Sources.FORMAT}`], ['ok', 'Only data, no program code'], ['ok', 'Its servers are named and public', r.source.hosts.join(', ')]); const was = moduleOf(r.source.id); if (was && was.url !== r.url) throw new Sources.Refused('Already installed', `A source with the name “${was.source.id}” is there already. Remove it first if you want this one.`);
    if (r.source.settings.length) { askValues(r, done, was?.values || {}); return; } show('A trial search'); await trial(r.source, {}, (x, next) => { done.push(x); if (next) show(next); }); if (no === checkNo) permit(r, done, {});
  } catch (e) { fail(e); }
}
const askValues = (r, done, had) => ask(`<h3>Set up ${esc(r.source.name)}</h3><div class="body">${ticks(done)}${r.source.settings.map((x) => `<div class="lab">${esc(x.label)}</div>${x.help ? `<div class="setnote lead">${esc(x.help)}</div>` : ''}${x.link ? opt('go:' + x.key, I.net, 'Get it here') : ''}<div class="field"><input data-value="${esc(x.key)}" value="${esc(had[x.key] || '')}" aria-label="${esc(x.label)}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`).join('')}</div><div class="pair foot2"><button class="pill" data-do="no">Cancel</button><button class="pill fill" data-do="ok">Check it</button></div>`, async (a) => {
  if (a.startsWith('go:')) { shell?.link?.(r.source.settings.find((x) => x.key === a.slice(3)).link); return; } if (a !== 'ok') { sourceSheet(); return; } const v = {}; for (const i of $('sheet').querySelectorAll('[data-value]')) v[i.dataset.value] = i.value.trim(); if (Object.values(v).some((x) => !x)) { toast('Fill in every field'); return; }
  toast('Trying it', true); try { const more = [...done]; await trial(r.source, v, (x) => more.push(x)); toast('It works'); permit(r, more, v); } catch (e) { toast(saying(e).message); }
});
function permit(r, done, values, more) {
  const s = r.source; ask(`<h3>${more ? `${esc(s.name)} wants more` : `Connect ${esc(s.name)}?`}</h3><div class="body"><div class="setnote lead">${esc(s.about)}</div>${ticks(done)}<div class="lab">It may</div>${ticks([['dot', 'Get the words you search for', s.hosts.join(', ')], ['dot', 'Play sound and show covers', 'Also from the servers its answers point to']])}<div class="lab">It may not</div>${ticks([['no', 'See your songs, files or playlists'], ['no', 'Run anything on your phone']])}
    ${opt('terms', I.into, 'Read its terms of use')}</div><div class="pair foot2"><button class="pill" data-do="no">Cancel</button><button class="pill fill" data-do="ok">Allow</button></div>`, (a) => {
    if (a === 'terms') { shell?.link?.(s.terms); return; } if (a !== 'ok') { sourceSheet(); return; } const was = moduleOf(s.id), m = { id: s.id, url: r.url, on: true, at: Date.now(), source: s, values }; saved.sources = was ? modules().map((x) => x === was ? m : x) : [...modules(), m]; afterSources(); saveNow(); sourceSheet(); toast(was ? `${s.name} is up to date` : `${s.name} is connected`);
  });
}
/* A newer file is taken over by itself only when it asks for nothing new. */
async function renew(m) {
  toast('Looking for a newer version', true); try {
    const r = await Sources.load(m.url, reach); if (!r.source || r.source.id !== m.id) throw new Sources.Refused('Another source', 'The link now leads to a different source.'); if (!Sources.newer(r.source.version, m.source.version)) { toast(`${m.source.name} is up to date`); return; }
    if (m.source.settings.length === r.source.settings.length) try { await trial(r.source, m.values); } catch (e) { toast('The newer version does not work: ' + saying(e).message + ' The old one stays.'); return; }
    const extra = Sources.wantsMore(r.source, m.source); if (extra.length) { toast('It needs your permission'); if (r.source.settings.length > m.source.settings.length) askValues(r, [['dot', 'New in this version', extra.join(', ')]], m.values); else permit(r, [['dot', 'New servers', extra.join(', ')]], m.values, true); return; } m.source = r.source; m.at = Date.now(); afterSources(); saveNow(); sourceSheet(); toast(`Updated to ${r.source.version}`);
  } catch (e) { toast(saying(e).message); }
}
function aboutSource(m) { const s = m.source; ask(`<h3>${esc(s.name)}</h3><div class="body"><div class="setnote lead">${esc(s.about)}</div>${ticks([['dot', 'Version ' + s.version, 'By ' + s.author], ['dot', 'Asks', s.hosts.join(', ')], ['dot', 'Came from', m.url]])}${s.settings.length ? opt('set', I.brush, 'Change its settings') : ''}${opt('site', I.net, 'Open its website')}${opt('terms', I.into, 'Terms of use')}${opt('back', I.back, 'Back')}</div>`, (a) => { if (a === 'site') shell?.link?.(s.site); if (a === 'terms') shell?.link?.(s.terms); if (a === 'back') sourceSheet(); if (a === 'set') askValues({ source: s, url: m.url }, [], m.values); }); }
function afterSources() { answers.clear(); NET.key = ''; if (!moduleOn(NET.from)) NET.from = ''; know([...songs.values()].filter((s) => s.online)); stale.add('home'); netShow(); }
function switchSource(m, v) { m.on = v; save(); tickle(8); afterSources(); if (!v && cur()?.online === m.id && !sound.paused) sound.pause(); }
function dropSource(m) {
  const gone = (id) => songs.get(id)?.online === m.id, now = queue[pos]; if (gone(now)) sound.pause(); if (m !== TUBE) saved.sources = modules().filter((x) => x !== m); else nets.clear(); saved.favs = saved.favs.filter((x) => !gone(x)); for (const u of saved.lists) u.ids = u.ids.filter((x) => !gone(x)); order = order.filter((x) => !gone(x));
  if (queue.some(gone)) { queue = queue.filter((x) => !gone(x)); pos = queue.indexOf(now); if (pos < 0) { saved.last = null; setUp(); sound.src = ''; layout(); } remember(); } for (const [id, s] of songs) if (s.online === m.id) { songs.delete(id); art.delete(id); } afterSources(); saveNow(); toast(`${m.source.name} removed`);
}
/* ---------- The open music library: artists, albums and their songs ---------- */
/* MusicBrainz knows who made what: artists, albums, track lists, lengths, years. The Cover Art Archive has the covers. Both are
   open to everyone and need no key, so looking around costs none of the YouTube searches. A song from here has no sound of its
   own: it is looked up on YouTube when it is played, see tube.js. */
const shelves = new Map(), nets = new Map(), folk = new Map();
const library = (path) => {
  path = path.replace(/[()!'~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()); if (shelves.has(path)) return shelves.get(path);
  const p = new Promise((ok, no) => {
    if (!shell?.library) { no(new Error('app')); return; } const n = ++askNo, late = setTimeout(() => { if (asked.delete(n)) no(new Error('offline')); }, 40000);
    asked.set(n, (t) => { clearTimeout(late); if (!t) { no(new Error(t === null ? 'offline' : 'busy')); return; } try { ok(JSON.parse(t)); } catch { no(new Error('odd')); } }); shell.library(n, path);
  });
  p.catch(() => shelves.delete(path)); shelves.set(path, p); if (shelves.size > 80) shelves.delete(shelves.keys().next().value); return p;
};
const libSays = (e) => e.message === 'offline' ? 'No internet, or the music library did not answer.' : 'The music library is busy. Try again in a moment.';
const wordsOf = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const credit = (l) => (l || []).map((c) => c.name + (c.joinphrase || '')).join('').trim(), lucene = (t) => t.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').replace(/\s+/g, ' ').trim();
const coverOf = (rg) => `https://coverartarchive.org/release-group/${rg}/front-500`;
/* A picture has a name of its own (a: album, p: person), so all songs of an album share it. */
const face3 = (k, title, artist, cover) => { if (!art.has(k)) { art.set(k, { full: `net/${k}?big`, thumb: `net/${k}` }); shell?.know?.(JSON.stringify([{ id: k, title, artist, art: cover || '' }])); } return k; };
const personOf = (a, more = {}) => { const was = folk.get(a.id), p = { id: a.id, name: a.name, about: '', ...was, ...more }; folk.set(a.id, p); face3('p-' + a.id, a.name, ''); return p; };
const recordOf = (g) => { const who = g['artist-credit']?.[0]?.artist, kinds = [g['primary-type'], ...(g['secondary-types'] || [])], tags = (g.tags || []).filter((t) => t.count > 0 && !/^\d|\d0s$/.test(t.name)).sort((a, b) => b.count - a.count); return { id: g.id, title: g.title, artist: credit(g['artist-credit']), who: who && { id: who.id, name: who.name }, year: (g['first-release-date'] || '').slice(0, 4), date: g['first-release-date'] || '', single: kinds[0] === 'Single', kinds, genre: tags[0] ? tags[0].name.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : '' }; };
const worthy = (r) => !r.kinds.some((k) => /interview|audiobook|spokenword|audio drama|field recording/i.test(k || ''));
const newest = (a, b) => b.date.localeCompare(a.date);
const once = (l) => { const seen = new Set(); return l.filter((x) => !seen.has(x.id) && seen.add(x.id)); };
const records = new Map(), keepRecord = (r) => { records.set(r.id, r); face3('a-' + r.id, r.title, r.artist, coverOf(r.id)); return r; };

/* Searching. The library answers with everything that is only a little alike, so what does not carry the words is left out. */
async function findPeople(q) {
  const j = await library('artist?fmt=json&limit=15&query=' + encodeURIComponent(lucene(q))), mine = wordsOf(q);
  const near = (n) => { const w = wordsOf(n); return w.length && (w.every((x) => mine.includes(x)) || mine.every((x) => w.some((y) => y.startsWith(x)))); };
  return (j.artists || []).filter((a) => a.name && !/^(various artists|\[.*\])$/i.test(a.name) && [a.name, a['sort-name'], ...(a.aliases || []).map((x) => x.name)].some(near)).sort((a, b) => (wordsOf(b.name).join() === mine.join()) - (wordsOf(a.name).join() === mine.join()) || b.score - a.score).slice(0, 10)
    .map((a) => personOf(a, { about: [a.disambiguation || (a.type === 'Group' ? 'Group' : ''), a.area?.name].filter(Boolean).join(' · ') }));
}
async function findRecords(q) {
  const c = lucene(q), j = await library('release-group?fmt=json&limit=60&query=' + encodeURIComponent(`releasegroup:"${c}"^3 OR artist:"${c}"^2 OR releasegroup:(${c})`)), mine = wordsOf(q);
  const has = (r) => { const w = wordsOf(`${r.title} ${r.artist}`); return mine.every((x) => w.some((y) => y.startsWith(x))); }, titled = (r) => { const t = wordsOf(r.title); return mine.every((x) => t.some((y) => y.startsWith(x))) && t.length <= mine.length + 4; };
  return (j['release-groups'] || []).map(recordOf).filter((r) => worthy(r) && has(r)).sort((a, b) => titled(b) - titled(a) || a.single - b.single || newest(a, b)).slice(0, 30).map(keepRecord);
}
const faceCard = (p) => `<button class="face" data-act="net" data-net="who" data-id="${esc(p.id)}">${img('p-' + p.id, 0, 'loading="lazy"')}<b class="cut">${esc(p.name)}</b></button>`;
const discCard = (r) => `<button class="card" data-act="net" data-net="disc" data-id="${esc(r.id)}">${img('a-' + r.id, 0, 'loading="lazy"')}<b class="cut">${esc(r.title)}</b><span class="cut">${esc([r.single && 'Single', r.year, r.artist].filter(Boolean).slice(0, 2).join(' · '))}</span></button>`;

/* An album: the list of songs from its best known edition. */
async function openRecord(id, quietly) {
  const key = 'net-a-' + id; if (nets.has(key)) { if (!quietly) go(key); return key; } const r = records.get(id); if (!r) return ''; if (!quietly) toast('Opening', true);
  try {
    const at = 'release?fmt=json&limit=8&inc=recordings+artist-credits+media&release-group=' + id; let l = (await library(at + '&status=official')).releases || []; if (!l.length) l = (await library(at)).releases || [];
    const songsIn = (x) => (x.media || []).filter((m) => !/dvd|blu-?ray|vhs/i.test(m.format || '')).flatMap((m) => (m.tracks || []).filter((t) => t.recording && !t.recording.video).map((t) => ({ ...t, disc: m.position || 1 }))), much = l.map((x) => songsIn(x).length).sort((a, b) => a - b), usual = much[much.length >> 1] || 0;
    const mark = (x) => { const n = songsIn(x).length; return (n ? 0 : -99) - Math.abs(n - usual) * .5 + (/digital/i.test(x.media?.[0]?.format || '') ? 2 : 0) + (x['text-representation']?.script === 'Latn' ? 1.5 : 0) + (/^(IN|XW)$/.test(x.country || '') ? 1 : 0); }, best = [...l].sort((a, b) => mark(b) - mark(a))[0], tracks = best ? songsIn(best) : [];
    if (!tracks.length) { toast('The library has no songs for this one yet'); return ''; }
    const made = tracks.map((t, i) => netSong('youtube', { key: 'c-' + t.recording.id, title: t.title, artist: credit(t['artist-credit']) || r.artist, album: r.title, albumArtist: r.artist, track: i + 1, disc: 1, dur: Math.round((t.length || t.recording.length || 0) / 1000), year: r.year, genre: r.genre, ak: 'a-' + id, cover: coverOf(id) }));
    for (const t of tracks) for (const c of t['artist-credit'] || []) if (c.artist) folk.set(c.artist.id, folk.get(c.artist.id) || { id: c.artist.id, name: c.artist.name, about: '' });
    know(made); nets.set(key, { title: r.title, artist: r.artist, who: r.who, songs: made, art: 'a-' + id, year: r.year, genre: r.genre, album: true, shelves: [] });
  } catch (e) { toast(libSays(e)); return ''; }
  if (quietly) return key; hush(); go(key); if (r.who && !/^various artists$/i.test(r.who.name)) void worksOf(r.who.id).then((w) => { const g = nets.get(key), more = [...w.albums, ...w.singles].filter((x) => x.id !== id).slice(0, 14); if (more.length) { g.shelves = [['More by ' + r.who.name, more.map(discCard).join('')]]; if (page === key) void openPage(key, true); } }).catch(() => {});
  return key;
}
/* What an artist made, and where they sing on somebody else's record: in films that is most of it. */
async function worksOf(id) {
  const l = async (kind) => ((await library(`release-group?fmt=json&limit=100&inc=artist-credits&type=${kind}&artist=${id}`))['release-groups'] || []).map(recordOf).filter(worthy).sort(newest).map(keepRecord), albums = await l('album|ep'); return { albums, singles: await l('single') };
}
const guestOf = async (id) => { const j = await library(`release?fmt=json&limit=100&inc=release-groups+artist-credits&status=official&track_artist=${id}`); return once((j.releases || []).filter((x) => x['release-group']).map((x) => recordOf({ 'artist-credit': x['artist-credit'], ...x['release-group'] }))).filter(worthy).sort(newest).map(keepRecord); };
async function openPerson(id) {
  const key = 'net-p-' + id, p = folk.get(id); if (!p) return; if (nets.has(key)) { go(key); return; }
  face3('p-' + id, p.name, ''); const g = { title: p.name, songs: [], art: 'p-' + id, person: true, about: p.about, shelves: [], wait: saved.tube ? 2 : 1, note: saved.tube ? '' : 'Turn on YouTube search to see and play the top songs.' }; nets.set(key, g); go(key);
  const again = () => { if (page === key) void openPage(key, true); }, shelf = (t, l) => { if (l.length) g.shelves.push([t, l.slice(0, 40).map(discCard).join('')]); };
  if (saved.tube) void tubeSearch(p.name + ' songs').then((l) => { g.songs = l.slice(0, 15); }, (e) => { g.note = plainly(e.message); }).then(() => { g.wait--; again(); });
  try { const w = await worksOf(id); shelf('Albums', w.albums); shelf('Singles', w.singles); again(); const have = new Set([...w.albums, ...w.singles].map((x) => x.id)); shelf('Appears on', (await guestOf(id)).filter((x) => !have.has(x.id))); } catch (e) { if (!g.shelves.length) { g.note ||= libSays(e); nets.delete(key); nets.set(key, g); g.again = true; } }
  g.wait--; again();
}
const recordOfSong = async (s) => { const id = s.ak.slice(2); if (!records.has(id)) keepRecord({ id, title: s.album, artist: s.albumArtist || s.artist, who: null, year: s.year, date: '', single: false, kinds: [], genre: s.genre }); await openRecord(id); };
/* ---------- YouTube: its official search and its official player ---------- */
/* The search needs a key of the person's own, about 100 searches a day. The player is YouTube's own, in a view above the page
   (Tube.java): always in sight, its ads left alone, silent when the app is out of sight. */
const isTube = (id) => !!id && /^[yc]-/.test(id), YT = 'https://www.googleapis.com/youtube/v3/', FRESH = 28 * 864e5;
const region2 = () => /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'IN' : (navigator.language.split('-')[1] || 'IN').toUpperCase().slice(0, 2);
async function askTube(what, o, key = saved.tube) {
  let r; try { r = await fetch(YT + what + '?' + new URLSearchParams({ ...o, key }), { signal: AbortSignal.timeout(15000), cache: 'no-store' }); } catch { throw new Error('offline'); }
  const j = await r.json().catch(() => null); if (r.ok && j) return j; const e = j?.error; throw new Error(e?.details?.find((x) => x.reason)?.reason || e?.errors?.[0]?.reason || e?.status || 'status ' + r.status);
}
const plainly = (m) => /offline/.test(m) ? 'No internet, or YouTube did not answer.' : /quota|rateLimit/i.test(m) ? 'Today’s free YouTube searches are used up. They come back in the early afternoon.' : /API_KEY_INVALID|keyInvalid|badRequest|INVALID_ARGUMENT/i.test(m) ? 'YouTube does not know this key. Check it in Settings.' : /accessNotConfigured|SERVICE_DISABLED/i.test(m) ? 'The key is right, but “YouTube Data API v3” is not turned on yet. Do step 1, wait a minute, try again.' : /BLOCKED|forbidden|ipReferer/i.test(m) ? 'This key does not allow YouTube search. Remove its restrictions on the Google page.' : 'YouTube did not answer. Try again in a moment.';
const seconds = (d) => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || '') || []; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };
const face2 = (t) => (t?.maxres || t?.standard || t?.high || t?.medium || t?.default)?.url || '';
/* The names on YouTube carry a lot: "Artist - Song (Official Video) | Film | Label". The song and the artist are taken out of
   them, so the lyrics can be found. Where it is not clear, the name stays as it is. */
const JUNK = /\s*[([][^)\]]*\b(?:official|video|audio|lyrics?|lyrical|visuali[sz]er|full|hd|4k|8k|song|remaster(?:ed)?|out now|music)\b[^)\]]*[)\]]/gi;
const TAILS = [/\s+[-:]?\s*(?:(?:full|official|latest|new|4k|hd|lyrical|music)\s+)*(?:video|audio)\s+songs?\b.*$/i, /\s+[-:]?\s*(?:full|official|latest|new)\s+(?:(?:full|official|music|lyrical?|punjabi|hindi|bollywood)\s+)*(?:songs?|video|audio|lyrical?|visuali[sz]er)\b.*$/i, /\s+[-:]?\s*(?:with\s+)?(?:lyrics|lyrical)\b.*$/i, /\s+(?:music\s+)?(?:video|audio)(?:\s+(?:hd|4k|\d{4}))*$/i];
const cutTail = (t) => { for (const x of TAILS) { const n = t.replace(x, '').trim(); if (n.length > 1) t = n; } return (t.match(/["“”]/g) || []).length % 2 ? t.replace(/\s*["“”][^"“”]*$/, '') || t : t; };
/* A label's channel says nothing about who sings. Then a name counts that is known from the library or from the phone. */
const knownIn = (t) => { const w = ' ' + wordsOf(t).join(' ') + ' ', l = [...folk.values()].map((p) => p.name); for (const s of all) l.push(s.artist); return [...new Set(l)].filter((n) => { const x = wordsOf(n).join(' '); return x.includes(' ') && w.includes(' ' + x + ' '); }).slice(0, 3); };
function neat(title, channel) {
  const auto = /\s+-\s+Topic$/.test(channel), by = channel.replace(/\s+-\s+Topic$/, '').replace(/VEVO$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim(); if (auto) return { title, artist: by };
  /* "Song (Official Video) Artist | Film": what stands behind the bracket is who sings. */
  const b = /^([^|｜([]{2,}?)\s*[([][^)\]]*\b(?:official|video|audio|lyrics?|lyrical|visuali[sz]er|full)\b[^)\]]*[)\]]\s*([^|｜([]{2,}?)\s*(?:[|｜([]|$)/i.exec(title), behind = b && !/\s[-–—]\s/.test(b[1]) && !/^[-–—:]/.test(b[2]) ? cutTail(b[2]) : '';
  const parts = (b ? title.replace(b[2], ' ') : title).replace(/^(?:(?:full|official|lyrical?|lyrics|new|video|audio|song)\s*)+[:|-]\s*/i, '').replace(JUNK, ' ').split(/\s*[|｜]\s*/).map((x) => x.trim()).filter(Boolean), quoted = /^["“'‘](.{2,60}?)["”'’](?:\s|$)/.exec(parts[0] || ''), first = quoted ? quoted[1] : cutTail(parts[0] || title), m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(first), alike = (a) => { const x = wordsOf(a).join(''), y = wordsOf(by).join(''); return x && y && (x.includes(y) || y.includes(x)); };
  const label = LABEL.test(by) || /\b(?:music|records?|films?|series|entertainment|company|studios?|movies|productions?)\b/i.test(by); let t = first, a = behind || (label ? '' : by);
  if (m) { const l = knownIn(m[1]).length > 0; if (alike(m[2]) && !alike(m[1])) { t = m[1]; a = m[2]; } else if (alike(m[1]) || l || !parts[1]) { a = m[1]; t = m[2]; } else t = m[1]; }
  const sung = label && /^(.{2,}?)\s+by\s+(\p{Lu}.+)$/u.exec(t); if (sung) { t = sung[1]; a ||= cutTail(sung[2]).replace(/\s*["“].*$/, ''); }
  t = cutTail(t).replace(/\s+/g, ' ').replace(/^["“'‘]+|["”'’]+$/g, '').trim(); if (!t) t = title; if (!a) a = knownIn(title).join(', '); return { title: t, artist: a || by };
}
/* What the videos are called, how long they are, and whether they may be played here. This costs next to nothing. */
async function videos(ids, music) {
  const out = []; for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50), by = new Map(((await askTube('videos', { part: 'snippet,contentDetails,status', maxResults: '50', id: part.join() })).items || []).map((v) => [v.id, v]));
    for (const id of part) {
      const v = by.get(id), r = v?.contentDetails.regionRestriction, dur = seconds(v?.contentDetails.duration); if (!v || !v.status.embeddable || v.status.privacyStatus === 'private' || dur < 45 || (v.snippet.liveBroadcastContent || 'none') !== 'none' || (music && v.snippet.categoryId !== '10') || r?.blocked?.includes(region2()) || (r?.allowed && !r.allowed.includes(region2()))) continue;
      out.push({ id, name: v.snippet.title, channel: v.snippet.channelTitle, dur, year: v.snippet.publishedAt?.slice(0, 4) || '', pic: face2(v.snippet.thumbnails) });
    }
  }
  return out;
}
const lookFor = async (q, n, code) => videos(((await askTube('search', { part: 'snippet', maxResults: String(n), regionCode: region2(), q, type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', videoSyndicated: 'true', ...(code ? { relevanceLanguage: code } : {}) })).items || []).map((x) => x.id?.videoId).filter(Boolean));
const tubeSong = (v) => netSong('youtube', { key: 'y-' + v.id, ...neat(v.name, v.channel), dur: v.dur, year: v.year, cover: v.pic, page: 'https://www.youtube.com/watch?v=' + v.id, at: Date.now() });
const tubeSearch = async (q, code) => know((await lookFor(q, 30, code)).map(tubeSong));

/* ---------- From a song in the library to its video ---------- */
/* Which of these videos is this song? The words of its name have to be there, the artist and the length speak for it, and a
   cover, a remix or a slowed version only counts when the song itself is one. */
const OTHER = /\b(?:cover|karaoke|instrumental|remix|lo-?fi|slowed|reverb|8d|live|status|reaction|jukebox|mashup|teaser|trailer|tutorial|unplugged|sped|nightcore|dance|guitar|piano|ringtone|promo|making|concert|female|male|reprise|non ?stop)\b/gi;
function fits(s, v) {
  const name = wordsOf(s.title.replace(/\s*[([](?:feat|ft|with|from)\b[^)\]]*[)\]]/gi, '')), all1 = wordsOf(v.name), has = (w) => all1.includes(w) || (w.length > 4 && all1.some((x) => Math.abs(x.length - w.length) < 2 && x.slice(0, -1).startsWith(w.slice(0, -2)))), hit = name.length ? name.filter(has).length / name.length : 0; if (hit < (name.length < 3 ? 1 : .66)) return 0;
  const where = wordsOf(v.name + ' ' + v.channel).join(' '), names = s.artist.split(/\s*(?:,|&|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i).filter(Boolean), who = names.some((n) => { const w = wordsOf(n); return w.length && w.every((x) => where.includes(x)); }), film = s.album && wordsOf(s.album).every((x) => where.includes(x));
  const off = s.dur ? v.dur - s.dur : 0, odd = (t) => new Set((t.match(OTHER) || []).map((x) => x.toLowerCase())), own2 = odd(s.title), strange = [...odd(v.name)].filter((x) => !own2.has(x)).length + [...own2].filter((x) => !odd(v.name).has(x)).length;
  return hit + (who ? .5 : 0) + (film ? .25 : 0) + (!s.dur ? .1 : Math.abs(off) <= 4 ? .5 : Math.abs(off) <= 20 ? .25 : off > 0 && off < 150 ? 0 : -.7) + (/ - Topic$/.test(v.channel) ? .3 : /vevo$/i.test(v.channel) || LABEL.test(v.channel) ? .15 : 0) - strange * .6;
}
const pickVideo = (s, l) => l.map((v, i) => [v, fits(s, v) - i * .004]).filter((x) => x[1] >= 1.2).sort((a, b) => b[1] - a[1]).map((x) => x[0].id).slice(0, 3);
/* What was found is kept for four weeks: [time, best, second, third]. */
const vids = () => saved.vids ||= {}, vidNow = (s) => { if (!s) return ''; if (s.id[0] === 'y') return s.id.slice(2); const v = vids()[s.id]; return v && Date.now() - v[0] < FRESH ? v[1] || '' : ''; };
const seeking = new Map(), tried = new Set();
function vidOf(s) {
  const now = vidNow(s); if (now) return Promise.resolve(now); if (seeking.has(s.id)) return seeking.get(s.id);
  const keep = (x, l) => { const v = pickVideo(x, l); if (v.length) { vids()[x.id] = [Date.now(), ...v]; save(); } return v[0] || ''; };
  const p = (async () => {
    /* A whole album is asked for at once: one search instead of one for each song. */
    const mates = [...songs.values()].filter((x) => x.id[0] === 'c' && x.ak === s.ak && !vidNow(x)); if (mates.length > 3 && !tried.has(s.ak)) { tried.add(s.ak); const l = await lookFor(`${s.album} ${/^various/i.test(s.albumArtist) ? '' : s.albumArtist.split(/,| & /)[0]}`.trim(), 50); for (const x of mates) keep(x, l); if (vidNow(s)) return vidNow(s); }
    return keep(s, await lookFor(`${s.title} ${s.artist.split(/,| & | feat/)[0]}`, 15));
  })(); seeking.set(s.id, p); void p.catch(() => {}).then(() => seeking.delete(s.id)); return p;
}

/* ---------- The key ---------- */
function tubeKey(why = '') {
  ask(`<h3>Turn on YouTube search</h3><div class="body"><div class="setnote lead">${why ? `<b style="color:var(--text)">${esc(why)}</b><br><br>` : ''}Google gives every person a free key, for about 100 searches a day. You do this once, it takes a few minutes.</div>
    ${opt('api', I.net, '1. Turn on the YouTube service<small>Sign in, make a project if Google asks, then press Enable</small>')}${opt('make', I.plus, '2. Make the key<small>Create credentials, then API key. Copy it</small>')}
    <div class="lab">3. Paste the key here</div><div class="field"><input id="tube-key" value="${esc(saved.tube || '')}" placeholder="Paste the key" aria-label="YouTube key" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div class="pair"><button class="pill fill" data-do="ok">Check and save</button></div>${saved.tube ? opt('off', I.cross, 'Forget the key') : ''}
    <div class="setnote">The key stays on this phone and is only ever sent to Google. Do not share it. By using this you accept the <button data-do="terms">YouTube Terms</button> and the <button data-do="privacy">Google Privacy Policy</button>.</div></div>`, async (a) => {
    if (a === 'terms' || a === 'privacy') { shell?.link?.(a === 'terms' ? 'https://www.youtube.com/t/terms' : 'https://policies.google.com/privacy'); return; }
    if (a === 'api' || a === 'make') { shell?.link?.(a === 'api' ? 'https://console.cloud.google.com/apis/library/youtube.googleapis.com' : 'https://console.cloud.google.com/apis/credentials'); return; }
    if (a === 'off') { delete saved.tube; saved.vids = {}; dropSource(TUBE); shut(); return; } if (a !== 'ok') return;
    const k = $('tube-key').value.trim(); if (!/^[\w-]{20,}$/.test(k)) { toast('This does not look like a key'); return; } toast('Checking the key', true);
    try { await askTube('i18nRegions', { part: 'id' }, k); saved.tube = k; saveNow(); answers.clear(); NET.key = ''; for (const [x, g] of nets) if (g.person) nets.delete(x); shut(); toast('YouTube search is on'); netShow(); if (NET.on && $('q').value.trim()) void goNet(); } catch (e) { toast(plainly(e.message)); }
  });
}
/* What YouTube says about its songs is asked again after four weeks, as its rules want, and forgotten when it cannot be asked. */
async function netFresh() {
  for (const [id, v] of Object.entries(vids())) if (Date.now() - v[0] > FRESH) delete vids()[id]; if (!navigator.onLine) return; const old = [...songs.values()].filter((s) => s.id[0] === 'y' && Date.now() - (s.at || 0) > FRESH); if (!old.length) return;
  try { if (!saved.tube) throw new Error('key'); const l = await videos(old.slice(0, 200).map((s) => s.id.slice(2))); for (const v of l) { const s = songs.get('y-' + v.id); Object.assign(s, neat(v.name, v.channel), { dur: v.dur, cover: v.pic, at: Date.now() }); } know(l.map((v) => songs.get('y-' + v.id))); save(); } catch { for (const s of old) if (Date.now() - (s.at || 0) > 30 * 864e5) { s.title = 'YouTube song'; s.artist = 'Not refreshed for 30 days'; s.cover = ''; } }
}

/* ---------- The player, where the cover is ---------- */
/* The page only says where it goes: over the picture of the open player, or as a small window while you look around. While the
   player moves, the still picture of the song holds its place. */
let tubeBox = '', tubeAgain = '', tubeJob = 0;
const stillBox = () => { const w = wide ? artW : vw, h = Math.max(200, Math.round(w * 9 / 16)); return document.body.classList.contains('words') ? [wide ? artX : 0, Math.round(sat() + 98), w, h] : [wide ? artX : 0, Math.round(artY + (artH - h) / 2), w, h]; };
function putTube() {
  const c = document.body.classList, on = isTube(cur()?.id); if (c.contains('tube') !== on) c.toggle('tube', on);
  let b = null; if (on && vw) {
    const f = stillBox(), st = $('p-still').style; st.left = f[0] + 'px'; st.top = f[1] + 'px'; st.width = f[2] + 'px'; st.height = f[3] + 'px';
    if (isTube(sound.src) && vidNow(cur())) { if (sheet.to === 1 && sheet.v > .985 && !pulling) b = f; else if (!sheet.to && sheet.v < .01) b = [vw - 214, c.contains('sheeted') || vh < 520 ? Math.round(sat() + 8) : Math.round(vh - inset - my.to - mh.to - 212), 200, 200]; }
    if (b) document.documentElement.style.setProperty('--tb', b[1] + b[3] + 12 + 'px');
  }
  const t = b ? b.join() : ''; if (t !== tubeBox) { tubeBox = t; b ? shell?.tubeAt?.(...b) : shell?.tubeAt?.(0, 0, 0, 0); }
}
/* Starts a song on YouTube's player. A song from the library is looked up first. */
async function tubePlay(s, from, play) {
  const job = ++tubeJob; shell.pause(); sent = ''; tubeSince = performance.now(); const other = isTube(sound.src) && sound.src !== s.id; sound.src = s.id; sound.t = from; sound.at = performance.now(); sound.duration = s.dur; sound.on = false; buttons();
  let v = vidNow(s); if (!v) {
    if (other) shell.tube('stop', '');
    if (!saved.tube) { sound.src = ''; putTube(); tubeKey('This song needs YouTube search to be found.'); return; } toast('Finding it on YouTube', true); putTube();
    try { v = await vidOf(s); } catch (e) { if (job === tubeJob && cur() === s) { sound.src = ''; toast(plainly(e.message)); } return; } if (job !== tubeJob || cur() !== s) return; hush();
    if (!v) { sound.src = ''; toast(`“${s.title}” was not found on YouTube`); if (play && ++badRow < 5 && pos + 1 < queue.length) setTimeout(() => { if (cur() === s) next(true); }, 1200); return; }
  }
  shell.tubeLoad(v, from, !!play); putTube();
}
let badRow = 0;
window.__tube = (m) => {
  const s = cur(); if (m.s === 'late') { if (isTube(sound.src)) sound.hear({ on: false, t: sound.t, d: s?.dur || 0 }); return; } if (!isTube(s?.id) || sound.src !== s.id || vidNow(s) !== m.id) return;
  if (m.s === 'end') { if (sleepEnd) { sleepEnd = false; sound.hear({ on: false, t: 0, d: s.dur }); buttons(); return; } next(true); return; }
  if (m.s === 'bad') {
    sound.hear({ on: false, t: sound.currentTime, d: s.dur }); if (m.code === 'offline') { toast('YouTube cannot be reached'); return; } const l = vids()[s.id]; if (l && l.length > 2) { l.splice(1, 1); save(); shell.tubeLoad(l[1], 0, true); return; }
    delete vids()[s.id]; toast('YouTube does not let this one play here'); if (++badRow < 5 && pos + 1 < queue.length) setTimeout(() => { if (cur() === s) next(true); }, 900); return;
  }
  if (m.s === 'play') badRow = 0; sound.hear({ on: m.s === 'play' || (m.s !== 'pause' && sound.on), t: m.t, d: m.d > 1 ? m.d : s.dur }); clock();
  /* The next song of an album is looked up shortly before this one ends. */
  const n = songs.get(queue[pos + 1]); if (m.d > 1 && m.d - m.t < 25 && n && isTube(n.id) && saved.tube && !vidNow(n) && n.seek !== s.id) { n.seek = s.id; void vidOf(n).catch(() => {}); }
};
/* Out of sight it is silent. Back in the app it goes on where it was. */
document.addEventListener('visibilitychange', () => { if (document.hidden) { tubeAgain = isTube(sound.src) && !sound.paused ? sound.src : ''; return; } const id = tubeAgain; tubeAgain = ''; if (id && cur()?.id === id) setTimeout(() => { if (sound.src === id && sound.paused) void sound.play(); }, 500); });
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
      if (!art.has(ak) || (t.pic && art.get(ak).made)) { let big = t.pic ? new Blob([t.pic.data], { type: t.pic.mime }) : null, thumb; try { if (big) { thumb = await shrink(big, 300); if (big.size > 900000) big = await shrink(big, 1200); } } catch { big = null; } const made = !big; if (!big) { big = await madeUp(t.album || t.title, artist); thumb = await shrink(big, 300); } art.set(ak, { full: URL.createObjectURL(big), thumb: URL.createObjectURL(thumb), made }); await DB.run('art', 'readwrite', (s) => s.put({ full: big, thumb, made }, ak)).catch(() => {}); }
      const s = { id, title: t.title, artist, album: t.album || '', albumArtist: t.albumArtist || '', genre: t.genre || '', year: t.year, track: t.track, disc: t.disc, dur, kbps: t.kbps || 0, ak, added: stamp - i }; songs.set(id, s); loose.set(id, f); n++;
      try { await DB.run(['songs', 'files'], 'readwrite', (a, b) => { a.put(s, id); b.put(new Blob([f], { type: f.type || 'audio/mpeg' }), id); }); loose.delete(id); } catch { full = true; }
    } catch (e) { console.warn('Could not add', f.name, e); bad++; }
  }
  if (n && saved.samples && ![...songs.values()].some((s) => !s.sample && s.added < stamp - 9999)) { saved.samples = false; save(); }
  try { void navigator.storage?.persist?.(); } catch { /* optional */ }
  if (n) { refresh(); go('songs'); if (cur()?.sample && sound.paused) { const l = sorted(); queue = l.map((s) => s.id); pos = 0; void load(false); render(TABS[tab][0]); dress(TABS[tab][0]); } }
  toast(n ? `${many(n, 'song')} added${full ? '. Storage is full, so some are here until you close VORTX' : bad ? `. ${bad} could not be read` : ''}` : twice ? 'Those songs are already here' : 'These files could not be read');
}
async function remove(ids) { if (shell) { saved.hide.push(...ids); save(); } const gone = new Set(ids), playing = gone.has(queue[pos]); for (const id of ids) { if (!shell) songs.delete(id); loose.delete(id); } if (!shell) await DB.run(['songs', 'files'], 'readwrite', (a, b) => { for (const id of ids) { a.delete(id); b.delete(id); } }).catch(() => {}); saved.favs = saved.favs.filter((x) => !gone.has(x)); saved.lists.forEach((u) => { u.ids = u.ids.filter((x) => !gone.has(x)); }); const now = queue[pos]; queue = queue.filter((x) => !gone.has(x)); pos = queue.indexOf(now); index(); if (playing || pos < 0) { sound.pause(); if (!queue.length) queue = all.map((s) => s.id); pos = 0; void load(false); } save(); refresh(); toast(many(ids.length, 'song') + ' removed'); }
$('files').onchange = (e) => { void add(e.target.files).finally(() => { e.target.value = ''; }); };
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) void add(e.dataTransfer.files); });

/* ---------- Taps ---------- */
const acts = {
  back, add: () => shell ? scan(true) : $('files').click(), allow: () => shell.ask(), more: () => page && pageMenu(page), settings, open: () => cur() && lift(),
  toggle, next: () => next(), prev, close: closePlayer, fav: () => { const s = cur() || all[0]; if (s) fav(s.id); }, queue: showQueue, 'new-list': () => newList(), paste, 'words-menu': wordsMenu, 'words-again': () => cur() && sing(cur(), true),
  /* A tap on the badge shows for a moment what the file really is. */
  kind: () => { const s = cur(); if (!s) return; $('p-kind').innerHTML = kind(s, true, true); setTimeout(() => { if (cur() === s) $('p-kind').innerHTML = kind(s, true); }, 2600); },
  'song-menu': (b) => { const s = songs.get(b.dataset.id) || cur(); if (s) songMenu(s); }, 'go-album': () => { const s = cur(); if (s) toAlbum(s); },
  words: () => words(!document.body.classList.contains('words')), output: () => shell?.output ? shell.output() : toast('Speakers and headphones open here in the Android app'),
  net: (b) => netTaps[b.dataset.net]?.(b.dataset), update: () => install(), lack: () => pickCovers(), covers: () => { const g = group(page); for (const k of [...new Set(g.songs.map((s) => s.ak))].slice(0, shell ? 40 : 1)) findCover(k); },
  shuffle: (quiet) => { saved.shuffle = !saved.shuffle; const now = queue[pos]; if (now) { if (saved.shuffle) { order = [...queue]; queue = [now, ...mixUp(queue.filter((x, i) => i !== pos))]; pos = 0; } else { queue = order.includes(now) ? [...order] : queue; pos = queue.indexOf(now); } } remember(); save(); buttons(); if (quiet !== true) toast(saved.shuffle ? 'Shuffle is on' : 'Shuffle is off'); },
  'fav-all': () => { const g = group(page), on = g.songs.every((s) => isFav(s.id)); saved.favs = on ? saved.favs.filter((x) => !g.songs.some((s) => s.id === x)) : [...new Set([...g.songs.map((s) => s.id), ...saved.favs])]; save(); buttons(); toast(on ? 'Removed from favourites' : 'Added to favourites'); stale.add('home'); void openPage(page, true); },
  'queue-all': () => { const ids = group(page).songs.map((s) => s.id); if (!cur()) playList(ids); else { queue.push(...ids); remember(); buttons(); toast(`${many(ids.length, 'song')} will play later`); } },
};
let heldRow = false;
document.addEventListener('click', (e) => {
  if (heldRow) { heldRow = false; e.preventDefault(); return; }
  const b = e.target.closest('[data-act],[data-go],[data-song],[data-play],[data-mix],[data-sort],[data-find],[data-tune]'); if (!b || b.closest('#sheet')) { if (b?.dataset.act === 'paste') paste(); return; } const d = b.dataset;
  if (d.act) acts[d.act]?.(b);
  else if (d.go) { const i = b.querySelector('img'); source = d.go.startsWith('album-') && i ? i.getBoundingClientRect() : null; go(d.go); }
  else if (d.song) { const s = songs.get(d.song); if (cur() === s && sound.src) { if (!sound.paused) lift(); else void start(); return; } const l = (group(d.from)?.songs || (d.from === 'list-most-all' ? [s, ...all.filter((x) => x !== s)] : [s])).map((x) => x.id); playList(l, Math.max(0, l.indexOf(s.id))); }
  else if (d.tune) tune(d.tune);
  else if (d.play) { const g = group(d.play); if (g.songs.includes(cur()) && sound.paused && sound.src && d.play !== 'all') void start(); else playList(g.songs.map((s) => s.id), 0, { mix: false }); }
  else if (d.mix) playList(group(d.mix).songs.map((s) => s.id), 0, { mix: true });
  else if (d.sort) { saved.sort = d.sort; save(); if (page === 'songs') void openPage('songs', true); }
  else if (d.find) { $('q').value = d.find; $('clear').hidden = false; stale.add('search'); if (tab === 4 && !page) { render('search'); $('search').scrollTop = 0; } else go('search'); }
});
{ /* Holding a song opens its menu. */
  let job = 0, x = 0, y = 0; const stop = () => { clearTimeout(job); job = 0; };
  document.addEventListener('pointerdown', (e) => { stop(); heldRow = false; const r = e.target.closest('.row[data-song]'); if (!r || e.button || e.target.closest('.dots')) return; x = e.clientX; y = e.clientY; job = setTimeout(() => { const s = songs.get(r.dataset.song); if (!s) return; heldRow = true; tickle(12); songMenu(s); }, 430); });
  document.addEventListener('pointermove', (e) => { if (job && Math.hypot(e.clientX - x, e.clientY - y) > 9) stop(); }); for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { stop(); setTimeout(() => { heldRow = false; }, 80); });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.row,.card,.post,img')) e.preventDefault(); });
}
document.addEventListener('keydown', (e) => { if (e.target.matches('input,textarea')) return; if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.row')) { e.preventDefault(); e.target.click(); } else if (e.key === ' ' && !e.target.closest('button,.tg')) { e.preventDefault(); toggle(); } else if (e.key === 'Escape') { if (document.body.classList.contains('sheeted')) shut(); else if (sheet.to) closePlayer(); else if (page) back(); } });
let meterOn = false; function meter() { $('fps').hidden = !saved.fps; if (saved.fps && !meterOn) { meterOn = true; let n = 0, t0 = performance.now(), worst = 0, was = t0; const f = (t) => { n++; worst = Math.max(worst, t - was); was = t; if (t - t0 > 500) { $('fps').textContent = `${Math.round(n * 1000 / (t - t0))} FPS, slowest frame ${Math.round(worst)} ms`; n = 0; t0 = t; worst = 0; } if (saved.fps) requestAnimationFrame(f); else meterOn = false; }; requestAnimationFrame(f); } }

/* ---------- Size and start ---------- */
let inset = 14;
function fit() {
  const was = vw + 'x' + vh; vw = innerWidth; vh = innerHeight; W = Math.round(Math.min(vw - 41, 430)); X = Math.round((vw - W) / 2); const d = $('dock').style; d.left = X + 'px'; inset = parseFloat(getComputedStyle($('dock')).bottom) || 14;
  $('ink').style.width = $('hit').style.width = W + 'px'; $('zoom').style.setProperty('--w', W + 'px'); side = Math.round(Math.min(vw, vh * .6));
  const u = clamp(vw / 360, .86, 1.18), clear = sat();
  /* Upright: the cover fills the width, and gives up height only when the controls would not fit. */
  wide = vw > vh; artW = vw; artX = 0; artY = Math.round(Math.max(clear, 20)); artH = Math.round(clamp(vh - artY - 330 * u, vw * .6, vw));
  /* On its side: cover on the left, controls on the right. */
  if (wide) { artW = artH = Math.round(Math.min(vh - 90, vw * .44)); artX = Math.round(vw * .05); artY = Math.round((vh - artH) / 2); }
  $('p-ui').style.paddingLeft = wide ? artX + artW + 40 + 'px' : ''; $('p-words').style.left = wide ? artX + artW + 16 + 'px' : ''; $('p-small').style.left = wide ? artX + artW + 40 + 'px' : ''; $('p-ui').style.maxWidth = wide ? 'none' : ''; $('p-ui').style.justifyContent = wide ? 'center' : '';
  mistNow(); pane.key = ''; if (paned) { paned = false; for (const k in G) G[k].rest(false); pane.hide(); }
  const a = $('p-art').style; a.width = a.height = artH + 'px'; $('p-in').style.width = vw + 'px'; $('p-in').style.height = vh + 'px'; card1._open = false; layout(true); putTube();
  if (was !== vw + 'x' + vh && document.documentElement.dataset.ready) { if (page) void openPage(page, true); else { TABS.forEach((t) => stale.add(t[0])); if (stale.has(TABS[tab][0])) { render(TABS[tab][0]); dress(TABS[tab][0]); } } if (cur() && sheet.v > .1) void wear(cur().ak); if (timed) { measure2(); set3(true); } }
}
/* The keyboard changes the height too. That is no reason to draw the posters again. */
addEventListener('resize', () => { if (document.activeElement?.matches('input,textarea') && innerWidth === vw) { vh = innerHeight; layout(true); } else fit(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { remember(); saveNow(); } else { wake(); beat(); } }); addEventListener('pagehide', () => { remember(); saveNow(); });
const setUp = () => { if (!all.length) { queue = []; pos = -1; return; } const l = saved.last, ok = l && (l.queue || []).filter((id) => songs.has(id)); if (ok?.length && ok.includes(l.id)) { queue = ok; pos = ok.indexOf(l.id); } else { queue = all.map((s) => s.id); pos = 0; saved.last = null; } order = [...queue]; if (cur()) { void face(cur()); } };
async function keepsakes() {
  const [keys, arts] = await Promise.all([DB.run('art', 'readonly', (s) => s.getAllKeys()), DB.run('art', 'readonly', (s) => s.getAll())]);
  keys.forEach((k, i) => { const a = arts[i]; if (a?.full && (!shell || k.startsWith('look:'))) art.set(k, { full: URL.createObjectURL(a.full), thumb: URL.createObjectURL(a.thumb), made: a.made }); });
  return keys.some((k) => k.startsWith('look:'));
}
async function boot() {
  index(); Glass.light = saved.light; tint(saved.tinted || 0);
  seekBar = Motion.slider($('seek'), { value: 0, knob: false, grow: .5, down: () => tickle(6), input: (v) => { scrub = v; clock(); }, up: (v, ok) => { scrub = -1; if (ok && total()) jumpTo(v * total()); else clock(); } });
  if (shell) { netBack(); shell.repeat(saved.repeat); shell.online?.(saved.online, saved.mobile); const was = shell.songs(); if (access === 'yes') { if (was) phoneSongs(JSON.parse(was)); else scanning = true; index(); } }
  if (shell) await Promise.race([keepsakes().catch(() => false), new Promise((r) => setTimeout(r, 500))]);
  fit(); setUp(); myPhoto(); showTab(0); layout(true); buttons();
  const first = decodeURIComponent(location.hash.slice(1));
  if (shell) { if (access === 'yes') shell.scan(); shell.state(); setTimeout(netFresh, 9000); }
  else try {
    const [list, looks] = await Promise.all([DB.run('songs', 'readonly', (s) => s.getAll()), keepsakes()]);
    if (list.length) { const was = JSON.parse((() => { try { return localStorage.getItem(KEY); } catch { return null; } })() || '{}').last || null; for (const s of list) songs.set(s.id, s); saved.last = was; index(); if (sound.paused) setUp(); }
    if (list.length || looks) { myPhoto(); refresh(); layout(true); }
  } catch (e) { console.warn('Nothing can be kept on this device', e); }
  if (first && first !== 'home') { if (TABS.some((t) => t[0] === first)) go(first); else if (first !== 'player' && (SUBS[first] || group(first))) { trail = ['home', first]; route(first); } else go('home'); }
  meter(); freshen(); document.documentElement.dataset.ready = '1'; shell?.ready();
}
void boot();
}
