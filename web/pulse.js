/* The beat of a song. Two numbers for every fiftieth of a second say how loud its low and its high notes are. Out of them
   come the speed of the song, every single beat, and how strong each one is. The whole song is known beforehand, so the light
   can already rise a moment before the beat, softly, instead of jumping after it.
   The counting happens on a thread of its own. */
'use strict';
const Pulse = (() => {
  const core = () => {
    const RATE = 50, lim = (v, a, b) => v < a ? a : v > b ? b : v;
    /* From the sound itself (web version; the app does the same in Pulse.java). */
    function meter(x, rate) {
      const step = rate / RATE, n = Math.floor(x.length / step), out = new Uint8Array(n * 2), kl = 1 - Math.exp(-2 * Math.PI * 140 / rate), kh = 1 - Math.exp(-2 * Math.PI * 1800 / rate), code = (e) => lim(Math.round((10 * Math.log10(e + 1e-9) + 72) / 72 * 255), 0, 255);
      let a = 0, b = 0, c = 0, el = 0, eh = 0, k = 0, i = 0;
      for (let f = 0; f < n; f++) { const end = Math.floor((f + 1) * step), from = i; for (; i < end; i++) { const v = x[i]; a += kl * (v - a); b += kl * (a - b); c += kh * (v - c); el += b * b; eh += (v - c) * (v - c); } const m = i - from || 1; out[k++] = code(el / m); out[k++] = code(eh / m); el = eh = 0; }
      return out;
    }
    /* A running mean over 2r + 1 places. */
    function mean(x, r) { const n = x.length, s = new Float32Array(n); let sum = 0, m = 0; for (let i = 0; i < Math.min(r, n); i++) { sum += x[i]; m++; } for (let i = 0; i < n; i++) { if (i + r < n) { sum += x[i + r]; m++; } if (i - r - 1 >= 0) { sum -= x[i - r - 1]; m--; } s[i] = sum / m; } return s; }
    function beats(d) {
      const n = d.length >> 1; if (n < RATE * 4) return { t: [], p: [], level: [] };
      const low = new Float32Array(n), high = new Float32Array(n), on = new Float32Array(n), all = new Float32Array(n);
      for (let i = 0; i < n; i++) { low[i] = d[i * 2] / 255; high[i] = d[i * 2 + 1] / 255; all[i] = Math.max(low[i], high[i] + .06); }
      /* Where something begins: the sound is louder than a moment ago. Low notes count more. */
      const loud = mean(all, 3), top = [...loud].sort((a, b) => a - b)[Math.floor(n * .92)] || 1;
      for (let i = 2; i < n; i++) on[i] = (Math.max(0, low[i] - Math.max(low[i - 2], top - .5)) * 1.5 + Math.max(0, high[i] - Math.max(high[i - 2], top - .6))) * lim((all[i] - top + .42) / .3, 0, 1);
      const m = mean(on, 20); for (let i = 0; i < n; i++) on[i] = Math.max(0, on[i] - m[i]);
      const e = mean(on.map((v) => v * v), RATE * 4); for (let i = 0; i < n; i++) on[i] = Math.min(4, on[i] / (Math.sqrt(e[i]) + .012));
      const o = on.slice(); for (let i = 1; i < n - 1; i++) o[i] = on[i] * .6 + (on[i - 1] + on[i + 1]) * .2;
      /* The speed: how far the song has to be moved to lie on itself again. Around 100 beats a minute is felt as the beat. */
      const corr = (l) => { let s = 0; for (let i = l; i < n; i++) s += o[i] * o[i - l]; return s / (n - l); }, A = Math.round(RATE * .3), Z = Math.round(RATE * 1.1), c = []; for (let l = 0; l <= Z * 2 + 2; l++) c[l] = l < A - 1 ? 0 : corr(l);
      let P = 30, best = -1; for (let l = A; l <= Z; l++) { const two = Math.max(c[l * 2 - 1], c[l * 2], c[l * 2 + 1]), v = (c[l] + .5 * two) * Math.exp(-.5 * (Math.log2(l / RATE / .58) / .75) ** 2); if (v > best) { best = v; P = l; } }
      const y0 = c[P - 1], y1 = c[P], y2 = c[P + 1], w = y0 - 2 * y1 + y2; if (w < 0) P += lim(.5 * (y0 - y2) / w, -.5, .5);
      /* The row of beats that meets the most beginnings while keeping that speed. */
      const sum = new Float32Array(n), from = new Int32Array(n).fill(-1), cost = []; for (let g = 0; g <= Math.ceil(P * 2); g++) cost[g] = g ? 60 * Math.log(g / P) ** 2 : 1e9;
      for (let i = 0; i < n; i++) { let bv = 0, bj = -1; for (let j = Math.max(0, i - Math.ceil(P * 2)); j <= i - Math.floor(P / 2); j++) { const v = sum[j] - cost[i - j]; if (v > bv) { bv = v; bj = j; } } sum[i] = o[i] + bv; from[i] = bj; }
      let i = n - 1; for (let j = n - Math.ceil(P * 1.2); j < n; j++) if (j >= 0 && sum[j] > sum[i]) i = j;
      const at = []; for (; i >= 0; i = from[i]) at.push(i); at.reverse();
      /* How strong: what begins there, next to what the song usually does. Quiet parts stay quiet. */
      const hit = at.map((k) => { let v = 0; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) v = Math.max(v, on[j]); return v; }), usual = [...hit].sort((a, b) => a - b)[Math.floor(hit.length * .75)] || 1, slow = mean(all, RATE * 1.2 | 0);
      const force = (k) => lim((slow[k] - top + .30) / .26, 0, 1);
      const level = []; for (let k = 0; k < n; k += RATE / 2) level.push(+force(Math.floor(k)).toFixed(3));
      return { t: at.map((k) => k / RATE), p: at.map((k, x) => +(lim(.12 + .88 * hit[x] / usual, 0, 1) * (.25 + .75 * force(k)) * lim((slow[k] - .12) / .2, 0, 1)).toFixed(3)), level, every: P / RATE };
    }
    return { meter, beats };
  };
  let worker = null, no = 0; const jobs = new Map(), here = core();
  try {
    worker = new Worker(URL.createObjectURL(new Blob([`'use strict';const P=(${core})();onmessage=(e)=>{const{no,d,x,rate}=e.data;try{postMessage({no,r:P.beats(d||P.meter(x,rate))})}catch(b){postMessage({no,r:null})}}`], { type: 'text/javascript' })));
    worker.onmessage = (e) => { jobs.get(e.data.no)?.(e.data.r); jobs.delete(e.data.no); }; worker.onerror = () => { worker = null; for (const f of jobs.values()) f(null); jobs.clear(); };
  } catch { worker = null; }
  const ask = (m, give) => worker ? new Promise((ok) => { jobs.set(++no, ok); worker.postMessage({ no, ...m }, give); }) : Promise.resolve(here.beats(m.d || here.meter(m.x, m.rate)));
  /* Softly up to the beat, slower down again. s: seconds from the beat. */
  const UP = .11, shape = (s) => { if (s < -UP) return 0; if (s < .03) { const k = (s + UP) / (UP + .03); return k * k * (3 - 2 * k); } return Math.exp(-(s - .03) / .24); };
  /* b: what beats() gave. Returns [light on the beat, how full the song is], both 0 to 1. */
  function at(b, t) {
    const T = b.t; let a = 0, z = T.length; while (a < z) { const m = (a + z) >> 1; T[m] <= t + UP ? a = m + 1 : z = m; }
    let v = 0; for (let i = a - 1; i >= 0 && i > a - 5; i--) v = Math.max(v, b.p[i] * shape(t - T[i]));
    const x = Math.max(0, t * 2), i = Math.floor(x), l = b.level; return [v, (l[i] ?? 0) + ((l[i + 1] ?? l[i] ?? 0) - (l[i] ?? 0)) * (x - i)];
  }
  return { fromMeter: (d) => ask({ d }, [d.buffer]), fromSound: (x, rate) => ask({ x, rate }, [x.buffer]), at, core: here };
})();
