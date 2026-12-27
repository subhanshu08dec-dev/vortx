/* Posters: a cover that fills the screen and melts away. The picture stays sharp. Above and below it the picture goes
   on, mirrored, and gets softer step by step, the way a lens loses focus. That is a progressive blur: each layer is
   blurrier than the last and starts a little further out. It is drawn once and is then only a picture, so scrolling
   and glass over it cost nothing extra. */
'use strict';
const Poster = (() => {
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const clear = (v) => Math.min(1, Math.max(0, v));
  const pictures = new Map();
  const picture = (src) => { if (!pictures.has(src)) { if (pictures.size > 16) pictures.delete(pictures.keys().next().value); pictures.set(src, (async () => { const i = new Image(); i.src = src; await i.decode(); return i; })().catch((e) => { pictures.delete(src); throw e; })); } return pictures.get(src); };
  /* A white picture needs more colour over it before white letters can be read. */
  const firm = (a, lum) => 1 - (1 - a) * (1 - .55 * clear((lum - .5) / .4));

  /* w, h: size on the page. top: where the picture begins. tall: height of the picture (a square if not given).
     deep: the colour it melts into. melt: pairs of [distance from the top, in picture heights, and how much colour]. */
  async function draw(into, src, o) {
    const im = await picture(src), dpr = Math.min(devicePixelRatio || 1, 1080 / o.w), W = Math.round(o.w * dpr), H = Math.round(o.h * dpr), S = (o.tall || o.w) * dpr, top = o.top * dpr;
    /* A photo that is taller than a square keeps its lower part, under the colour. */
    const iw = im.naturalWidth, ih = im.naturalHeight, shape = Math.min(Math.max(S / W, Math.min(ih / iw, S / W * 1.3)), 2), sw = Math.min(iw, ih / shape), sh = sw * shape, sx = (iw - sw) / 2, sy = (ih - sh) * .35, P = W * shape;
    const base = canvas(W, H), g = base.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = o.deep; g.fillRect(0, 0, W, H);
    const put = (y, turned) => { g.save(); g.translate(0, turned ? y + P : y); if (turned) g.scale(1, -1); g.drawImage(im, sx, sy, sw, sh, 0, 0, W, P + 1); g.restore(); };
    let turned = false; for (let y = top + P; y < H; y += P) put(y, turned = !turned);
    if (top > 0) put(top - P, true);
    put(top, false);
    [.0045, .011, .024, .05, .095].forEach((r, k) => {
      const R = r * W, f = Math.min(1, 5 / R), c = canvas(W * f, H * f), q = c.getContext('2d');
      q.drawImage(base, 0, 0, c.width, c.height); q.filter = `blur(${(R * f).toFixed(2)}px)`; q.drawImage(base, 0, 0, c.width, c.height); q.filter = 'none';
      /* Where this layer is seen: from a little above the lower edge down, and at the very top. */
      const from = (top + S * (.895 + k * .035)) / H, to = (top + S * (.985 + k * .045)) / H, up = (top + S * .05) * (1 - k * .17) / H, m = q.createLinearGradient(0, 0, 0, c.height), s = (at, a) => m.addColorStop(clear(at), `rgba(0,0,0,${a})`);
      if (up > .004) { s(0, 1); s(up * .45, .8); s(up, 0); } else s(0, 0);
      s(from, 0); s((from + to) / 2, .5); s(to, 1); s(1, 1);
      q.globalCompositeOperation = 'destination-in'; q.fillStyle = m; q.fillRect(0, 0, c.width, c.height);
      soft.push(c);
    });
    for (const c of soft.splice(0)) g.drawImage(c, 0, 0, W, H);
    if (o.shade) { const e = top + S * .16, s = g.createLinearGradient(0, 0, 0, e); s.addColorStop(0, `rgba(0,0,0,${o.shade})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, W, e); }
    /* The colour rises like mist. */
    const mist = canvas(8, H), a = mist.getContext('2d'); a.fillStyle = o.deep; a.fillRect(0, 0, 8, H);
    const l = a.createLinearGradient(0, 0, 0, H); for (const [d, v] of o.melt) l.addColorStop(clear((top + S * d) / H), `rgba(0,0,0,${firm(v, d > .8 ? o.lum || 0 : 0)})`);
    a.globalCompositeOperation = 'destination-in'; a.fillStyle = l; a.fillRect(0, 0, 8, H);
    g.drawImage(mist, 0, 0, W, H);
    return done(into, base, o);
  }
  const soft = [];
  const done = (into, from, o) => { if (o.still && !o.still()) return false; into.width = from.width; into.height = from.height; into.getContext('2d').drawImage(from, 0, 0); return true; };
  /* For a screen on its side: the whole cover out of focus, behind everything. */
  async function wash(into, src, o) {
    const im = await picture(src), W = 200, H = Math.round(W * o.h / o.w), c = canvas(W, H), g = c.getContext('2d'), k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.25, w = im.naturalWidth * k, h = im.naturalHeight * k;
    g.fillStyle = o.deep; g.fillRect(0, 0, W, H); g.filter = 'blur(16px)'; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); g.filter = 'none'; g.globalAlpha = o.light ?? .55; g.fillRect(0, 0, W, H);
    return done(into, c, o);
  }
  const PAGE = [[.74, 0], [.90, .22], [1, .60], [1.09, .88], [1.20, 1]], PLAYER = [[.80, 0], [.98, .20], [1.12, .44], [1.40, .68], [1.80, .86]], CARD = [[.50, 0], [.76, .34], [.98, .76], [1.22, .96]];
  return { draw, wash, picture, PAGE, PLAYER, CARD };
})();
