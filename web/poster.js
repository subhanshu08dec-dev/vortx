/* Posters: a cover that fills the screen and melts away. The picture stays sharp. Above and below it the picture goes
   on, mirrored, and gets softer step by step, the way a lens loses focus. That is a progressive blur: each layer is
   blurrier than the last and starts a little further out. It is drawn once and is then only a picture.
   All drawing happens on a thread of its own, so nothing on the screen ever has to wait for it. */
'use strict';
const Poster = (() => {
  /* Everything in here is also sent to the other thread as text, so it uses nothing from outside. */
  const core = () => {
    const canvas = (w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const clear = (v) => Math.min(1, Math.max(0, v));
    /* A white picture needs more colour over it before white letters can be read. */
    const firm = (a, lum) => 1 - (1 - a) * (1 - .55 * clear((lum - .5) / .4));
    /* w, h: size on the page. top: where the picture begins. tall: height of the picture (a square if not given).
       deep: the colour it melts into. melt: pairs of [distance from the top, in picture heights, and how much colour]. */
    function draw(im, o) {
      const dpr = Math.min(o.dpr, 1080 / o.w), W = Math.round(o.w * dpr), H = Math.round(o.h * dpr), S = (o.tall || o.w) * dpr, top = o.top * dpr;
      /* A photo that is taller than a square keeps its lower part, under the colour. */
      const iw = im.width, ih = im.height, shape = Math.min(Math.max(S / W, Math.min(ih / iw, S / W * 1.3)), 2), sw = Math.min(iw, ih / shape), sh = sw * shape, sx = (iw - sw) / 2, sy = (ih - sh) * .35, P = W * shape;
      const base = canvas(W, H), g = base.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.fillStyle = o.deep; g.fillRect(0, 0, W, H);
      const put = (y, turned) => { g.save(); g.translate(0, turned ? y + P : y); if (turned) g.scale(1, -1); g.drawImage(im, sx, sy, sw, sh, 0, 0, W, P + 1); g.restore(); };
      let turned = false; for (let y = top + P; y < H; y += P) put(y, turned = !turned);
      if (top > 0) put(top - P, true);
      put(top, false);
      const soft = [.0045, .011, .024, .05, .095].map((r, k) => {
        const R = r * W, f = Math.min(1, 5 / R), c = canvas(W * f, H * f), q = c.getContext('2d');
        q.drawImage(base, 0, 0, c.width, c.height); q.filter = `blur(${(R * f).toFixed(2)}px)`; q.drawImage(base, 0, 0, c.width, c.height); q.filter = 'none';
        /* Where this layer is seen: from a little above the lower edge down, and at the very top. */
        const from = (top + S * (.895 + k * .035)) / H, to = (top + S * (.985 + k * .045)) / H, up = (top + S * .05) * (1 - k * .17) / H, m = q.createLinearGradient(0, 0, 0, c.height), s = (at, a) => m.addColorStop(clear(at), `rgba(0,0,0,${a})`);
        if (up > .004) { s(0, 1); s(up * .45, .8); s(up, 0); } else s(0, 0);
        s(from, 0); s((from + to) / 2, .5); s(to, 1); s(1, 1);
        q.globalCompositeOperation = 'destination-in'; q.fillStyle = m; q.fillRect(0, 0, c.width, c.height);
        return c;
      });
      for (const c of soft) g.drawImage(c, 0, 0, W, H);
      if (o.shade) { const e = top + S * .16, s = g.createLinearGradient(0, 0, 0, e); s.addColorStop(0, `rgba(0,0,0,${o.shade})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, W, e); }
      /* The colour rises like mist. */
      const mist = canvas(8, H), a = mist.getContext('2d'); a.fillStyle = o.deep; a.fillRect(0, 0, 8, H);
      const l = a.createLinearGradient(0, 0, 0, H); for (const [d, v] of o.melt) l.addColorStop(clear((top + S * d) / H), `rgba(0,0,0,${firm(v, d > .8 ? o.lum || 0 : 0)})`);
      a.globalCompositeOperation = 'destination-in'; a.fillStyle = l; a.fillRect(0, 0, 8, H);
      g.drawImage(mist, 0, 0, W, H);
      return base;
    }
    /* The same poster in stronger light, small and soft: its bright places shine out over their surroundings. Laid over the
       poster for a moment, it looks as if the light in the picture itself rose. */
    function lit(base) {
      const W = Math.min(480, base.width), H = Math.round(W * base.height / base.width), c = canvas(W, H), g = c.getContext('2d', { alpha: false }), w = 120, h = Math.round(w * H / W), s = canvas(w, h), q = s.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.filter = 'brightness(1.36) saturate(1.22)'; g.drawImage(base, 0, 0, W, H); g.filter = 'none';
      q.filter = 'contrast(1.7) brightness(.86) saturate(1.5) blur(5px)'; q.drawImage(base, 0, 0, w, h);
      g.globalCompositeOperation = 'screen'; g.globalAlpha = .5; g.drawImage(s, 0, 0, W, H); return c;
    }
    /* The whole cover out of focus, behind the lyrics or a screen on its side. */
    function wash(im, o) {
      const W = 200, H = Math.round(W * o.h / o.w), c = canvas(W, H), g = c.getContext('2d', { alpha: false }), k = Math.max(W / im.width, H / im.height) * 1.25, w = im.width * k, h = im.height * k;
      g.fillStyle = o.deep; g.fillRect(0, 0, W, H); g.filter = 'blur(16px)'; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); g.filter = 'none'; g.globalAlpha = o.light ?? .55; g.fillRect(0, 0, W, H);
      return c;
    }
    /* The picture made very small, to count its colours. */
    function pixels(im) { const N = 32, c = canvas(N, N), g = c.getContext('2d', { willReadFrequently: true }), side = Math.min(im.width, im.height); g.drawImage(im, (im.width - side) / 2, (im.height - side) * .35, side, side, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; }
    return { draw, wash, lit, pixels };
  };
  const blobs = new Map();
  const blob = (src) => { if (!blobs.has(src)) { if (blobs.size > 12) blobs.delete(blobs.keys().next().value); blobs.set(src, fetch(src).then((r) => { if (!r.ok) throw new Error('picture'); return r.blob(); }).catch((e) => { blobs.delete(src); throw e; })); } return blobs.get(src); };
  let worker = null, no = 0; const jobs = new Map();
  try {
    if (typeof OffscreenCanvas !== 'undefined' && 'filter' in OffscreenCanvasRenderingContext2D.prototype) {
      const code = `'use strict';const P=(${core})();const kept=new Map();
        onmessage=async(e)=>{const{no,what,key,blob,o}=e.data;try{let im=kept.get(key);if(!im){if(!blob)throw new Error('empty');im=await createImageBitmap(blob);if(kept.size>5){const[k,v]=kept.entries().next().value;kept.delete(k);v.close()}kept.set(key,im)}
        const r=P[what](im,o);if(what==='pixels')postMessage({no,data:r});else{const l=o.lit?P.lit(r).transferToImageBitmap():null,b=r.transferToImageBitmap();postMessage({no,bmp:b,lit:l},l?[b,l]:[b])}}catch(x){postMessage({no,bad:String(x)})}}`;
      worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      worker.onmessage = (e) => { const j = jobs.get(e.data.no); jobs.delete(e.data.no); e.data.bad ? j?.no(new Error(e.data.bad)) : j?.ok(e.data); };
      worker.onerror = () => { worker = null; for (const j of jobs.values()) j.no(new Error('worker')); jobs.clear(); };
    }
  } catch { worker = null; }
  const here = core();
  /* Where a page may not fetch its own pictures, an ordinary image brings them. */
  const asImage = async (src) => { const i = new Image(); i.src = src; await i.decode(); return createImageBitmap(i); };
  async function run(what, src, o) {
    let b = null; try { b = await blob(src); } catch { /* tried as an image below */ }
    if (worker) try { return await new Promise((ok, bad) => { jobs.set(++no, { ok, no: bad }); worker.postMessage({ no, what, key: b ? src : '', blob: b, o }); }); } catch { /* drawn here instead */ }
    const im = b ? await createImageBitmap(b) : await asImage(src), r = here[what](im, o); im.close(); return what === 'pixels' ? { data: r } : { canvas: r, lit: o.lit ? here.lit(r) : null };
  }
  async function lay(what, into, src, o) {
    const { still, lit, ...rest } = o, r = await run(what, src, { ...rest, lit: !!lit, dpr: devicePixelRatio || 1 }); if (still && !still()) { r.bmp?.close(); r.lit?.close?.(); return false; }
    const put = (el, x) => { if (!el || !x) return; el.width = x.width; el.height = x.height; if (r.bmp) el.getContext('bitmaprenderer', { alpha: false }).transferFromImageBitmap(x); else el.getContext('2d', { alpha: false }).drawImage(x, 0, 0); };
    put(into, r.bmp || r.canvas); put(lit, r.lit);
    return true;
  }
  const PAGE = [[.74, 0], [.90, .22], [1, .60], [1.09, .88], [1.20, 1]], PLAYER = [[.80, 0], [.98, .20], [1.12, .44], [1.40, .68], [1.80, .86]], CARD = [[.50, 0], [.76, .34], [.98, .76], [1.22, .96]];
  return { draw: (into, src, o) => lay('draw', into, src, o), wash: (into, src, o) => lay('wash', into, src, o), pixels: async (src) => (await run('pixels', src, {})).data, PAGE, PLAYER, CARD };
})();
