/* Reads what an MP3 file says about itself: title, artist, album, cover, length and bitrate.
   Only the first part of the file is read, so a big library is added quickly. */
'use strict';
const Tags = (() => {
  const GENRES = 'Blues,Classic Rock,Country,Dance,Disco,Funk,Grunge,Hip-Hop,Jazz,Metal,New Age,Oldies,Other,Pop,R&B,Rap,Reggae,Rock,Techno,Industrial,Alternative,Ska,Death Metal,Pranks,Soundtrack,Euro-Techno,Ambient,Trip-Hop,Vocal,Jazz+Funk,Fusion,Trance,Classical,Instrumental,Acid,House,Game,Sound Clip,Gospel,Noise,Alternative Rock,Bass,Soul,Punk,Space,Meditative,Instrumental Pop,Instrumental Rock,Ethnic,Gothic,Darkwave,Techno-Industrial,Electronic,Pop-Folk,Eurodance,Dream,Southern Rock,Comedy,Cult,Gangsta,Top 40,Christian Rap,Pop/Funk,Jungle,Native American,Cabaret,New Wave,Psychedelic,Rave,Showtunes,Trailer,Lo-Fi,Tribal,Acid Punk,Acid Jazz,Polka,Retro,Musical,Rock & Roll,Hard Rock'.split(',');
  const latin = new TextDecoder('windows-1252'), utf8 = new TextDecoder('utf-8'), le = new TextDecoder('utf-16le'), be = new TextDecoder('utf-16be');
  const decode = (b, enc) => {
    if (enc === 1) return b[0] === 0xFE && b[1] === 0xFF ? be.decode(b.subarray(2)) : le.decode(b[0] === 0xFF && b[1] === 0xFE ? b.subarray(2) : b);
    return enc === 2 ? be.decode(b) : enc === 3 ? utf8.decode(b) : latin.decode(b);
  };
  const text = (b) => decode(b.subarray(1), b[0]).split('\0').map((s) => s.trim()).filter(Boolean).join(', ');
  const safe = (b, i) => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | b[i + 3] & 127;
  const plain = (b, i) => ((b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0);
  const unsync = (b) => { const o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { o[n++] = b[i]; if (b[i] === 0xFF && b[i + 1] === 0) i++; } return o.subarray(0, n); };
  const end = (b, i, wide) => { if (!wide) { while (i < b.length && b[i]) i++; return i; } while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2; return i; };

  function picture(b, old) {
    const enc = b[0], wide = enc === 1 || enc === 2; let i = 1, mime;
    if (old) { mime = latin.decode(b.subarray(1, 4)); i = 4; } else { const e = end(b, 1, false); mime = latin.decode(b.subarray(1, e)); i = e + 1; }
    const kind = b[i++], e = end(b, i, wide), data = b.subarray(e + (wide ? 2 : 1));
    return { kind, data, mime: /png/i.test(mime) || data[0] === 0x89 ? 'image/png' : /webp/i.test(mime) ? 'image/webp' : 'image/jpeg' };
  }
  function id3(b, out) {
    const v = b[3], flags = b[5]; let body = b.subarray(10, 10 + safe(b, 6));
    if (flags & 128 && v < 4) body = unsync(body);
    let i = 0;
    if (flags & 64 && v > 2) i = v === 4 ? safe(body, 0) : plain(body, 0) + 4;
    const H = v === 2 ? 6 : 10, named = (at) => at + H > body.length || body[at] === 0 || /^[A-Z][A-Z0-9]{2,3}$/.test(latin.decode(body.subarray(at, at + (v === 2 ? 3 : 4))));
    while (i + H < body.length && body[i]) {
      const id = latin.decode(body.subarray(i, i + (v === 2 ? 3 : 4)));
      let n = v === 2 ? body[i + 3] << 16 | body[i + 4] << 8 | body[i + 5] : v === 4 ? safe(body, i + 4) : plain(body, i + 4);
      /* Some programs write version 4 sizes the old way. */
      if (v === 4 && !named(i + H + n) && named(i + H + plain(body, i + 4))) n = plain(body, i + 4);
      if (n <= 0 || i + H + n > body.length) break;
      let d = body.subarray(i + H, i + H + n);
      if (v === 4) { const f = body[i + 9]; if (f & 2) d = unsync(d); if (f & 1) d = d.subarray(4); }
      const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album', TPE2: 'albumArtist', TP2: 'albumArtist', TRCK: 'track', TRK: 'track', TPOS: 'disc', TPA: 'disc', TYER: 'year', TYE: 'year', TDRC: 'year', TCON: 'genre', TCO: 'genre' }[id];
      if (key) out[key] ||= text(d);
      else if (id === 'APIC' || id === 'PIC') { const p = picture(d, id === 'PIC'); if (p.data.length > 64 && (!out.pic || p.kind === 3)) out.pic = p; }
      else if (id === 'USLT' || id === 'ULT') out.words ||= decode(lines(d.subarray(4), d[0]), d[0]).replace(/\r\n?/g, '\n').replace(/\0+$/, '').trim();
      else if (id === 'SYLT' || id === 'SLT') out.timed ||= sung(d);
      i += H + n;
    }
  }
  /* Lyrics start with a short description. This gives what comes after it. */
  const lines = (b, enc) => b.subarray(end(b, 0, enc === 1 || enc === 2) + (enc === 1 || enc === 2 ? 2 : 1));
  /* Lyrics where every line has its time, in milliseconds. */
  function sung(b) {
    const enc = b[0], wide = enc === 1 || enc === 2, out = []; if (b[4] !== 2) return null;
    let i = 6; i = end(b, i, wide) + (wide ? 2 : 1);
    while (i + 5 < b.length) { const e = end(b, i, wide), t = decode(b.subarray(i, e), enc).trim(); i = e + (wide ? 2 : 1); if (i + 4 > b.length) break; out.push({ t: plain(b, i) / 1000, text: t }); i += 4; }
    return out.length > 1 ? out : null;
  }
  const RATE = { 1: { 3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], 1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448] }, 2: { 3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] } };
  RATE[2][2] = RATE[2][3]; RATE[2][1] = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256];
  /* The first frame of sound tells the bitrate. A Xing, Info or VBRI note inside it tells the exact length. */
  function sound(b, start, size, out) {
    for (let i = 0; i + 4 < b.length; i++) {
      if (b[i] !== 0xFF || (b[i + 1] & 0xE0) !== 0xE0) continue;
      const ver = b[i + 1] >> 3 & 3, lay = 4 - (b[i + 1] >> 1 & 3), br = b[i + 2] >> 4, sr = b[i + 2] >> 2 & 3;
      if (ver === 1 || lay === 4 || br === 0 || br === 15 || sr === 3) continue;
      const v = ver === 3 ? 1 : 2, kbps = RATE[v][lay][br], hz = [44100, 48000, 32000][sr] / (ver === 3 ? 1 : ver === 2 ? 2 : 4);
      const per = lay === 1 ? 384 : lay === 3 && v === 2 ? 576 : 1152, len = lay === 1 ? (Math.floor(12000 * kbps / hz) + (b[i + 2] >> 1 & 1)) * 4 : Math.floor(per / 8 * 1000 * kbps / hz) + (b[i + 2] >> 1 & 1);
      const next = i + len;
      if (next + 1 < b.length && (b[next] !== 0xFF || (b[next + 1] & 0xE0) !== 0xE0)) continue;
      const mono = b[i + 3] >> 6 === 3, x = i + 4 + (v === 1 ? mono ? 17 : 32 : mono ? 9 : 17), word = latin.decode(b.subarray(x, x + 4));
      let frames = 0;
      if ((word === 'Xing' || word === 'Info') && b[x + 7] & 1) frames = plain(b, x + 8);
      else if (latin.decode(b.subarray(i + 36, i + 40)) === 'VBRI') frames = plain(b, i + 50);
      const bytes = size - start - i;
      out.dur = frames ? frames * per / hz : bytes * 8 / kbps / 1000;
      out.kbps = frames && word !== 'Info' ? Math.round(bytes * 8 / out.dur / 1000) : kbps; out.vbr = !!frames && word !== 'Info'; out.hz = hz;
      return;
    }
  }
  const bytes = async (f, a, z) => new Uint8Array(await f.slice(a, z).arrayBuffer());
  async function read(file) {
    const out = {}; let start = 0;
    const h = await bytes(file, 0, 10);
    if (h[0] === 73 && h[1] === 68 && h[2] === 51) {
      start = 10 + safe(h, 6) + (h[5] & 16 ? 10 : 0);
      try { id3(await bytes(file, 0, start), out); } catch (e) { console.warn('Tag not readable', file.name, e); }
    }
    sound(await bytes(file, start, start + 16384), start, file.size, out);
    if (!out.title && file.size > 128) {
      const t = await bytes(file, file.size - 128, file.size);
      if (t[0] === 84 && t[1] === 65 && t[2] === 71) {
        const s = (a, z) => latin.decode(t.subarray(a, z)).split('\0')[0].trim();
        out.title ||= s(3, 33); out.artist ||= s(33, 63); out.album ||= s(63, 93); out.year ||= s(93, 97); if (!t[125] && t[126]) out.track ||= String(t[126]); out.genre ||= GENRES[t[127]] || '';
      }
    }
    if (!out.title) {
      const name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.\-]+(?=\D)/, '').trim(), cut = name.split(/\s+-\s+/);
      if (cut.length > 1 && !out.artist) { out.artist = cut.shift().trim(); out.title = cut.join(' - ').trim(); } else out.title = name || file.name;
    }
    const g = /^\(?(\d+)\)?$/.exec(out.genre || ''); if (g) out.genre = GENRES[+g[1]] || ''; else out.genre = (out.genre || '').replace(/^\(\d+\)/, '');
    out.year = (/\d{4}/.exec(out.year || '') || [''])[0]; out.track = parseInt(out.track, 10) || 0; out.disc = parseInt(out.disc, 10) || 1;
    return out;
  }
  /* Only the lyrics, from the first bytes of a file. */
  const words = (b) => { const out = {}; if (b[0] === 73 && b[1] === 68 && b[2] === 51) try { id3(b, out); } catch { /* none */ } return out.timed || out.words ? { timed: out.timed, words: out.words } : null; };
  return { read, words };
})();
