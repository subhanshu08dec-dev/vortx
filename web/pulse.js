/* The light that belongs to a song. Two numbers for every hundredth of a second say how loud its low notes (kick, bass) and its
   high ones (snare, clap, hats) are. The light is made from exactly that, moment by moment: it rises where a drum hits, stays
   while a bass note is held, and is dark where nothing plays. Nothing is counted out evenly. The whole song is known beforehand,
   so the light can be soft and still be there on time.
   The counting happens on a thread of its own. */
'use strict';
const Pulse = (() => {
  const core = () => {
    const RATE = 100, lim = (v, a, b) => v < a ? a : v > b ? b : v;
    /* A filter of the second order, twice in a row for the low notes: voices stay out of them. Pulse.java has the same ones. */
    const filter = (hz, rate, high, q) => { const w = 2 * Math.PI * hz / rate, c = Math.cos(w), a = Math.sin(w) / 2 / q, n = 1 + a, k = high ? (1 + c) / 2 / n : (1 - c) / 2 / n, b1 = (high ? -2 : 2) * k, a1 = -2 * c / n, a2 = (1 - a) / n; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x) => { const y = k * x + b1 * x1 + k * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
    /* From the sound itself (web version; the app does the same in Pulse.java). */
    function meter(x, rate) {
      const step = rate / RATE, n = Math.floor(x.length / step), out = new Uint8Array(n * 2), l1 = filter(110, rate, false, .5412), l2 = filter(110, rate, false, 1.3066), h1 = filter(2000, rate, true, .7071), code = (e) => lim(Math.round((10 * Math.log10(e + 1e-9) + 72) / 72 * 255), 0, 255);
      let el = 0, eh = 0, k = 0, i = 0;
      for (let f = 0; f < n; f++) { const end = Math.floor((f + 1) * step), from = i; for (; i < end; i++) { const a = l2(l1(x[i])), b = h1(x[i]); el += a * a; eh += b * b; } const m = i - from || 1; out[k++] = code(el / m); out[k++] = code(eh / m); el = eh = 0; }
      return out;
    }
    /* A running mean over 2r + 1 places. */
    function mean(x, r) { const n = x.length, s = new Float32Array(n); let sum = 0, m = 0; for (let i = 0; i < Math.min(r, n); i++) { sum += x[i]; m++; } for (let i = 0; i < n; i++) { if (i + r < n) { sum += x[i + r]; m++; } if (i - r - 1 >= 0) { sum -= x[i - r - 1]; m--; } s[i] = sum / m; } return s; }
    const top = (x, f) => { const s = Float32Array.from(x).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * f))] || 0; };
    /* What counts as loud here: next to the few seconds around, but never less than half of what is loud in the whole song.
       So a quiet verse still moves a little, and silence does not move at all. */
    function loudest(x) { const all = top(x, .97), B = RATE, m = Math.ceil(x.length / B), p = []; for (let b = 0; b < m; b++) p.push(top(x.subarray(b * B, (b + 1) * B), .97)); const r = new Float32Array(m); for (let b = 0; b < m; b++) { let v = 0; for (let k = -5; k <= 5; k++) v = Math.max(v, (p[b + k] || 0) * (1 - Math.abs(k) * .05)); r[b] = Math.max(v, all * .5, .004); } return (i) => { const f = lim(i / B - .5, 0, m - 1), a = Math.floor(f), z = Math.min(m - 1, a + 1); return r[a] + (r[z] - r[a]) * (f - a); }; }
    /* Up with the sound, down softly after it, and rounded so nothing jumps. */
    function soft(x, fall) { const n = x.length, y = new Float32Array(n), k = Math.exp(-1 / RATE / fall); let v = 0; for (let i = 0; i < n; i++) y[i] = v = Math.max(x[i], v * k); return mean(mean(y, 2), 2); }
    function light(d) {
      const n = d.length >> 1; if (n < RATE * 2) return null; const amp = (c) => 10 ** ((c / 255 * 72 - 72) / 20), L = new Float32Array(n), H = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), e = new Float32Array(n);
      for (let i = 0; i < n; i++) { L[i] = amp(d[i * 2]); H[i] = amp(d[i * 2 + 1]); e[i] = L[i] + H[i]; }
      const refL = loudest(L), refH = loudest(H), slow = mean(L, 12), D = (i, c) => d[lim(i, 0, n - 1) * 2 + c] * 72 / 255;
      for (let i = 0; i < n; i++) {
        const v = Math.min(1, L[i] / refL(i)), was = Math.min(1, (i > 16 ? slow[i - 14] : 0) / refL(i));
        /* A hit is where the low notes are suddenly louder than just before; a held note keeps a third of the light. */
        a[i] = lim(1.15 * Math.max(0, v - was) + .34 * v, 0, 1);
        /* Snare and clap: the high notes jump by many decibels within three hundredths of a second. Voices swell, they do not jump. */
        const up = D(i, 1) - Math.min(D(i - 3, 1), D(i - 4, 1)); b[i] = lim((up - 9) / 10, 0, 1) * lim(H[i] / refH(i) * 1.6 - .5, 0, 1);
      }
      const q = (x) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = Math.round(lim(x[i], 0, 1) * 255); return o; }, all = mean(e, RATE * 1.5 | 0), t = top(all, .95) || 1; for (let i = 0; i < n; i++) e[i] = lim((all[i] / t - .1) / .8, 0, 1);
      return { hit: q(soft(a, .20)), snap: q(soft(b, .13)), full: q(e), rate: RATE, n };
    }
    return { meter, light };
  };
  let worker = null, no = 0; const jobs = new Map(), here = core();
  try {
    worker = new Worker(URL.createObjectURL(new Blob([`'use strict';const P=(${core})();onmessage=(e)=>{const{no,d,x,rate}=e.data;try{postMessage({no,r:P.light(d||P.meter(x,rate))})}catch(b){postMessage({no,r:null})}}`], { type: 'text/javascript' })));
    worker.onmessage = (e) => { jobs.get(e.data.no)?.(e.data.r); jobs.delete(e.data.no); }; worker.onerror = () => { worker = null; for (const f of jobs.values()) f(null); jobs.clear(); };
  } catch { worker = null; }
  const ask = (m, give) => worker ? new Promise((ok) => { jobs.set(++no, ok); worker.postMessage({ no, ...m }, give); }) : Promise.resolve(here.light(m.d || here.meter(m.x, m.rate)));
  /* b: what light() gave. Returns [drum and bass, snare and clap, how full the song is], each 0 to 1, at one moment of the song. */
  function at(b, t) { const f = Math.max(0, t * b.rate), i = Math.floor(f); if (i >= b.n - 1) return [0, 0, 0]; const k = f - i, g = (x) => (x[i] + (x[i + 1] - x[i]) * k) / 255; return [g(b.hit), g(b.snap), g(b.full)]; }
  return { fromMeter: (d) => ask({ d }, [d.buffer]), fromSound: (x, rate) => ask({ x, rate }, [x.buffer]), at, core: here };
})();
