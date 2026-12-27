/* External media sources. A source is a small file of plain data that describes the documented, open interface of a music service:
   where to ask, and where in the answer the title, the artist, the cover and the sound are. It is never a program. VORTX reads
   it, checks it, and asks by itself. Nothing in it is ever run.

   This file knows nothing about the search page, the settings or the player. It gets a function that fetches text, and gives
   back plain songs. The format is explained in /sources/README.md. */
'use strict';
const Sources = (() => {
  const FORMAT = 1, NAME = 'vortx-source.json', MOST = 64 * 1024;
  const own = (o, k) => o != null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k), isText = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max && !/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(v);
  class Refused extends Error { constructor(title, text) { super(text); this.title = title; } }

  /* ---- Servers ---- */
  /* These services do not let other apps play their sound directly. A file that points there is not accepted. */
  const CLOSED = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'googlevideo.com', 'youtubei.googleapis.com', 'spotify.com', 'scdn.co', 'spotifycdn.com', 'music.apple.com', 'itunes.apple.com', 'mzstatic.com', 'jiosaavn.com', 'saavn.com', 'saavncdn.com', 'gaana.com', 'gaanacdn.com', 'wynk.in', 'hungama.com', 'tidal.com', 'deezer.com', 'dzcdn.net', 'music.amazon.com', 'qobuz.com'], GRABBER = /(?:^|[.-])(?:invidious|piped|pipedapi|hyperpipe|cobalt|y2mate|savefrom|ytdl|yt-dlp|saavn|jiosaavn|spotdl|spotifydown)(?=[.-]|\d|$)/i;
  const plainHost = (h) => /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(h) && !/\.(?:local|localhost|internal|lan|home|arpa|test|invalid|example|onion)$/.test(h);
  const closed = (h) => CLOSED.some((c) => h === c || h.endsWith('.' + c)) || GRABBER.test(h);
  /* "api.name.com" is that server. "*.name.com" is every server of name.com. */
  const within = (host, list) => list.some((h) => h.startsWith('*.') ? host.endsWith(h.slice(1)) : host === h);
  function address(text) { let u; try { u = new URL(text); } catch { return null; } return u.protocol === 'https:' && !u.username && !u.password && !u.port && plainHost(u.hostname) ? u : null; }

  /* ---- What was pasted ---- */
  /* A page on GitHub becomes the address of the file itself. Anything else has to be the address of a file. */
  function locate(text) {
    let t = String(text || '').trim().replace(/^<|>$/g, ''); if (!t) throw new Refused('Nothing pasted', 'Paste the link of a source first.'); if (!/^[a-z]+:\/\//i.test(t)) t = 'https://' + t;
    const u = address(t); if (!u) throw new Refused('This is not a safe link', 'It has to be a normal web address that starts with https://');
    const p = u.pathname.split('/').filter(Boolean).map(decodeURIComponent), raw = (...x) => 'https://raw.githubusercontent.com/' + x.map((y) => y.split('/').map(encodeURIComponent).join('/')).join('/');
    if (u.hostname === 'github.com' || u.hostname === 'www.github.com') {
      if (p.length < 2) throw new Refused('Which project?', 'Paste the link of one project, like github.com/name/project'); const o = p[0], r = p[1].replace(/\.git$/, '');
      if (p[2] === 'blob' && p.length > 4) return { url: raw(o, r, p[3], p.slice(4).join('/')), from: 'a file on GitHub', repo: [o, r] };
      if (p[2] === 'tree' && p.length > 3) return { url: raw(o, r, p[3], [...p.slice(4), NAME].join('/')), from: 'a folder on GitHub', repo: [o, r] };
      return { url: raw(o, r, 'HEAD', NAME), from: 'a GitHub project', repo: [o, r] };
    }
    return { url: u.href.split('#')[0], from: u.hostname === 'raw.githubusercontent.com' ? 'a file on GitHub' : 'a file on ' + u.hostname, repo: null };
  }

  /* ---- Checking ---- */
  const WORD = /\{(\+?)([\w.]{1,80})\}/g, PATH = /^[\w-]{1,40}(?:\.[\w-]{1,40}){0,6}$/;
  /* The server of a pattern has to be written out: nothing from an answer can decide where VORTX goes. */
  function pattern(v, hosts, what, known) {
    if (!isText(v, 12, 600)) throw new Refused('The file is not complete', `“${what}” is missing or too long.`); const bare = v.replace(WORD, 'x'), u = address(bare); if (!u || /[{}]/.test(v.slice(0, v.indexOf('/', 8) < 0 ? v.length : v.indexOf('/', 8)))) throw new Refused('Not a safe address', `“${what}” has to start with https:// and name its server.`);
    if (!within(u.hostname, hosts)) throw new Refused('A server is not declared', `“${what}” goes to ${u.hostname}, but the file does not list that server under “hosts”.`);
    if (known) for (const m of v.matchAll(WORD)) if (!known.includes(m[2]) && !m[2].startsWith('setting.')) throw new Refused('Unknown placeholder', `“{${m[2]}}” in “${what}” is not known.`); return v;
  }
  function check(text) {
    if (text.length > MOST) throw new Refused('The file is too big', 'A source file is a few lines of text. This one is something else.');
    let m; try { m = JSON.parse(text); } catch { throw new Refused('Not a source file', /^\s*</.test(text) ? 'The link opens a web page, not a source file.' : 'The link opens something that is not a VORTX source file.'); }
    if (!m || typeof m !== 'object' || Array.isArray(m) || !own(m, 'vortx')) throw new Refused('Not a VORTX source file', 'It is a data file, but not one that describes a music source for VORTX.');
    if (own(m, 'sources')) { const l = Array.isArray(m.sources) ? m.sources.filter((x) => isText(x, 5, 200) && /^[\w-][\w./-]*\.json$/.test(x) && !x.includes('..')).slice(0, 20) : []; if (m.vortx !== FORMAT || !l.length) throw new Refused('An empty list', 'This project lists no sources that VORTX can use.'); return { list: l }; }
    if (m.vortx !== FORMAT) throw new Refused('Made for another version', `The file uses format ${String(m.vortx).slice(0, 8)}. This version of VORTX knows format ${FORMAT}. ${m.vortx > FORMAT ? 'Update VORTX first.' : ''}`);
    for (const [k, a, b] of [['id', 2, 24], ['name', 2, 32], ['version', 5, 16], ['about', 4, 240], ['author', 2, 60]]) if (!isText(m[k], a, b)) throw new Refused('The file is not complete', `“${k}” is missing or not usable.`);
    if (!/^[a-z][a-z0-9]{1,23}$/.test(m.id)) throw new Refused('The file is not complete', '“id” may only have small letters and digits.'); if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(m.version)) throw new Refused('The file is not complete', '“version” has to look like 1.0.0');
    const site = address(m.site), terms = address(m.terms); if (!site || !terms) throw new Refused('No terms of use', 'A source has to name the website of the service (“site”) and its terms of use (“terms”).');
    if (!Array.isArray(m.hosts) || !m.hosts.length || m.hosts.length > 8) throw new Refused('No servers named', 'The file has to list the servers it needs under “hosts”, eight at most.');
    const hosts = m.hosts.map((h) => String(h).toLowerCase()); for (const h of hosts) { const b = h.replace(/^\*\./, ''); if (!plainHost(b)) throw new Refused('Not a safe server', `“${h.slice(0, 60)}” is not a public server on the internet.`); if (closed(b)) throw new Refused('This service is closed to other apps', `${b} does not allow other apps to play its music directly, so VORTX does not connect to it.`); }
    const settings = []; for (const x of Array.isArray(m.settings) ? m.settings.slice(0, 5) : []) { if (!x || !/^[a-z][a-z0-9_]{0,23}$/.test(x.key) || !isText(x.label, 2, 40)) throw new Refused('The file is not complete', 'One of its “settings” is not usable.'); if (/pass(?:word|code)|cookie|session/i.test(x.key + ' ' + x.label)) throw new Refused('It asks for a password', 'VORTX sources may ask for a free app ID or key, never for a password or a login.'); settings.push({ key: x.key, label: x.label, help: isText(x.help, 2, 200) ? x.help : '', link: address(x.link)?.href || '' }); }
    const s = m.search; if (!s || typeof s !== 'object') throw new Refused('No search', 'The file does not say how to search.'); const known = ['query'], url = pattern(s.url, hosts, 'search.url', known); if (!url.includes('{query}')) throw new Refused('No search', '“search.url” has no place for the words you search for: {query}');
    for (const t of [...url.matchAll(WORD)].map((x) => x[2]).filter((x) => x.startsWith('setting.'))) if (!settings.some((x) => 'setting.' + x.key === t)) throw new Refused('Unknown placeholder', `“{${t}}” has no setting of that name.`);
    const path = (v, what, must) => { if (v == null || v === '') { if (must) throw new Refused('The file is not complete', `“${what}” is missing.`); return ''; } if (typeof v !== 'string' || !PATH.test(v) || /(?:^|\.)(?:__proto__|constructor|prototype)(?:\.|$)/.test(v)) throw new Refused('The file is not complete', `“${what}” is not usable.`); return v; };
    const g = s.song || {}, song = { id: path(g.id, 'song.id', true), title: path(g.title, 'song.title', true), artist: path(g.artist, 'song.artist', true), album: path(g.album, 'song.album'), seconds: path(g.seconds, 'song.seconds'), genre: path(g.genre, 'song.genre'), year: path(g.year, 'song.year'), cover: (Array.isArray(g.cover) ? g.cover : [g.cover]).filter(Boolean).slice(0, 4).map((x) => path(x, 'song.cover')) };
    song.audio = /^https:/.test(g.audio) ? pattern(g.audio, hosts, 'song.audio') : path(g.audio, 'song.audio', true); song.page = !g.page ? '' : /^https:/.test(g.page) ? pattern(g.page, [...hosts, site.hostname], 'song.page') : path(g.page, 'song.page');
    const skip = (Array.isArray(s.skip) ? s.skip.slice(0, 20) : []).map((x) => ({ field: path(x?.field, 'skip.field', true), is: own(x, 'is') ? x.is : undefined, below: typeof x.below === 'number' ? x.below : undefined, has: Array.isArray(x.has) ? x.has.filter((y) => isText(y, 2, 40)).slice(0, 40).map((y) => y.toLowerCase()) : [] }));
    return { source: { id: m.id, name: m.name.trim(), version: m.version, about: m.about.trim(), author: m.author.trim(), site: site.href, terms: terms.href, hosts, settings, test: isText(m.test, 2, 40) ? m.test : 'love', search: { url, list: path(s.list, 'search.list'), song, skip } } };
  }

  /* ---- Getting a source ---- */
  /* fetch: (address, servers) => { code, text }. It has to refuse every other server and throw when there is no internet. */
  async function load(text, fetch) {
    const at = locate(text), host = new URL(at.url).hostname, a = await fetch(at.url, [host]);
    if (a.code !== 200) throw at.repo && (a.code === 404 || a.code === 400) ? await whatIsIt(at.repo, fetch) : new Refused('The file did not open', a.code === 404 ? 'There is no file at this link.' : `The server answered with number ${a.code}. Try again later.`);
    const c = check(a.text); return { ...c, url: at.url, from: at.from, files: c.list?.map((f) => at.url.slice(0, at.url.lastIndexOf('/') + 1) + f) };
  }
  /* A project without a source file: say what it is instead, so the person knows why it cannot be connected. */
  async function whatIsIt([o, r], fetch) {
    const why = (t) => new Refused('VORTX cannot connect this project', t + ` It would need a file named ${NAME} that describes an open music service.`);
    try {
      const a = await fetch(`https://api.github.com/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}/contents/`, ['api.github.com']); if (a.code === 404) return new Refused('Project not found', 'GitHub does not know this project, or it is private.'); if (a.code !== 200) return why('It has no source file.');
      const f = JSON.parse(a.text).map((x) => String(x.name).toLowerCase()), has = (...n) => n.some((x) => f.includes(x)); if (!f.length) return why('It is empty.');
      if (has('build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts')) return why('It is a complete Android app, written as program code. VORTX never runs code from other projects.'); if (has('package.json')) return why('It is a JavaScript program. VORTX never runs code from other projects.'); if (has('setup.py', 'pyproject.toml', 'requirements.txt')) return why('It is a Python program. VORTX never runs code from other projects.'); return why('It has no source file.');
    } catch (e) { return e instanceof Refused ? e : why('It has no source file.'); }
  }

  /* ---- Searching ---- */
  const dig = (o, path) => { if (!path) return undefined; for (const k of path.split('.')) { if (!own(o, k)) return undefined; o = o[k]; } return o; }, word = (v, n = 200) => v == null || typeof v === 'object' ? '' : String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  /* {name} is filled in safely. {+name} may keep its slashes, for a path. */
  const fill = (t, get) => t.replace(WORD, (_, plus, k) => { const v = word(get(k), 600); return plus ? encodeURI(v.replace(/^\/+/, '')).replace(/[?#]/g, encodeURIComponent) : encodeURIComponent(v); });
  const clock = (v) => { if (typeof v === 'number') return v; const t = word(v, 20); if (/^\d+(?:\.\d+)?$/.test(t)) return +t; const p = t.split(':'); return p.length > 1 && p.every((x) => /^\d+$/.test(x)) ? p.reduce((a, b) => a * 60 + +b, 0) : 0; };
  const left = (s, x) => s.search.skip.some((k) => { const v = dig(x, k.field); if (k.is !== undefined && v === k.is) return true; if (k.below !== undefined && clock(v) < k.below) return true; const t = word(v, 400).toLowerCase(); return k.has.some((w) => t.includes(w)); });
  function songsIn(s, j, values) {
    const l = s.search.list ? dig(j, s.search.list) : j, g = s.search.song, out = []; if (!Array.isArray(l)) throw new Refused('An unexpected answer', `${s.name} answered in a way its source file does not describe.`);
    for (const x of l.slice(0, 100)) {
      if (!x || typeof x !== 'object' || left(s, x)) continue; const id = word(dig(x, g.id), 120), title = word(dig(x, g.title)), get = (k) => k.startsWith('setting.') ? values[k.slice(8)] : dig(x, k); if (!id || !title) continue;
      const a = address(/^https:/.test(g.audio) ? fill(g.audio, get) : word(dig(x, g.audio), 2000)); if (!a || !within(a.hostname, s.hosts) || closed(a.hostname)) continue; const page = g.page && address(/^https:/.test(g.page) ? fill(g.page, get) : word(dig(x, g.page), 600));
      out.push({ id, title, artist: word(dig(x, g.artist)) || s.name, album: word(dig(x, g.album)), dur: clock(dig(x, g.seconds)), genre: word(dig(x, g.genre), 60), year: word(dig(x, g.year), 40).match(/\b(?:19|20)\d\d\b/)?.[0] || '', cover: g.cover.map((p) => address(word(dig(x, p), 1000))?.href).find(Boolean) || '', audio: a.href, page: page && within(page.hostname, [...s.hosts, new URL(s.site).hostname]) ? page.href : s.site });
    }
    return out;
  }
  async function search(s, words, fetch, values = {}) {
    for (const x of s.settings) if (!values[x.key]) throw new Refused('Not set up yet', `${s.name} needs “${x.label}” first.`);
    const u = address(fill(s.search.url, (k) => k === 'query' ? words : k.startsWith('setting.') ? values[k.slice(8)] : '')); if (!u || !within(u.hostname, s.hosts)) throw new Refused('Not a safe address', 'The search address is not allowed.');
    const a = await fetch(u.href, s.hosts); if (a.code === 401 || a.code === 403) throw new Refused('Not allowed', `${s.name} refused the request. Check its settings.`); if (a.code === 429) throw new Refused('Too many searches', `${s.name} asks for a short break.`); if (a.code !== 200) throw new Refused('No answer', `${s.name} answered with number ${a.code}.`);
    let j; try { j = JSON.parse(a.text); } catch { throw new Refused('An unexpected answer', `${s.name} did not answer with data.`); } return songsIn(s, j, values);
  }
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  /* Servers or settings that were not there before need a new yes. */
  const wantsMore = (now, was) => now.hosts.filter((h) => !was.hosts.includes(h)).concat(now.settings.filter((x) => !was.settings.some((y) => y.key === x.key)).map((x) => x.label));
  return { FORMAT, NAME, Refused, locate, check, load, search, newer, wantsMore };
})();
