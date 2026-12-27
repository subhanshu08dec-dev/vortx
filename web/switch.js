/* The switch. Its knob is white at rest. Under a finger it turns into a drop of clear glass that swells over the track,
   shows the track smaller inside itself with a bright line of it along the rim, slides, frosts and lands white again.
   Every point of the glass is worked out here, so it looks the same on every phone. All sizes are in points. */
'use strict';
const Switch = (() => {
  const TW = 63, TH = 28, PX = 12, PY = 12, W = TW + PX * 2, H = TH + PY * 2, KW = 37, KH = 23.600, GW = 62, GH = 39.200, IN = 20.200;
  const ON = [43, 202, 78], OFF = [80, 79, 83], lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* data: RGBA of W*k by H*k. s: x 0..1 where the knob is (0 = off), p 0..1 colour of the track, f 0..1 how much it is glass,
     stretch: longer and flatter while it moves fast. bg: what the switch lies on. */
  function paint(data, k, s, bg) {
    const w = Math.round(W * k), h = Math.round(H * k), f = clamp(s.f, 0, 1.05), white = 1 - Math.pow(clamp(f, 0, 1), .75), soft = white * 15 + .5 / k;
    const gw = lerp(KW, GW, f) / 2 * (1 + (s.stretch || 0)), gh = lerp(KH, GH, f) / 2 * (1 - (s.stretch || 0) * .6), cx = PX + lerp(IN, TW - IN, s.x), cy = PY + TH / 2, flat = gw - gh;
    const p = clamp(s.p, 0, 1), tr = lerp(OFF[0], ON[0], p), tg = lerp(OFF[1], ON[1], p), tb = lerp(OFF[2], ON[2], p), small = lerp(.30, .895, Math.pow(clamp(f, 0, 1), 1.7)), m = .5 / k;
    const bar = .56 * step(.12, .9, p), ring = .52 * step(.9, .12, p), N = 2.420, D = 7.500, P = 15.500 * step(.25, 1, f);
    /* What lies under the glass at a point: the track with its two marks. */
    let r = 0, g = 0, b = 0;
    const scene = (x, y, q) => {
      const dx = Math.max(Math.abs(x - PX - TW / 2) - (TW - TH) / 2, 0), dy = y - cy, d = TH / 2 - Math.sqrt(dx * dx + dy * dy), t = step(-q, q, d);
      r = lerp(bg[0], tr, t); g = lerp(bg[1], tg, t); b = lerp(bg[2], tb, t);
      const wide = Math.max(q, m), dim = Math.min(1, .7 / wide);
      if (bar > .01) { const a = bar * dim * step(wide, -wide, Math.abs(x - PX - 14.800) - .55) * step(wide, -wide, Math.abs(dy) - 4.900); if (a > .003) { r = lerp(r, 255, a); g = lerp(g, 255, a); b = lerp(b, 255, a); } }
      if (ring > .01) { const o = Math.abs(Math.hypot(x - PX - 48.300, dy) - 4.300) - .55, a = ring * dim * step(wide, -wide, o); if (a > .003) { r = lerp(r, 255, a); g = lerp(g, 255, a); b = lerp(b, 255, a); } }
    };
    for (let j = 0, i = 0; j < h; j++) for (let c = 0; c < w; c++, i += 4) {
      const x = (c + .5) / k, y = (j + .5) / k, ox = x - cx, oy = y - cy, ax = Math.max(Math.abs(ox) - flat, 0), ay = Math.abs(oy);
      const far = ax > 0 ? Math.pow(Math.pow(ax, N) + Math.pow(ay, N), 1 / N) : ay, e = gh - far, inside = step(-m, m, e);
      let R = 0, G = 0, B = 0;
      if (inside < 1) {
        scene(x, y, m); R = r; G = g; B = b;
        /* The rim is a thin dark line. Below it lies a soft shadow. */
        if (f > .02) { const line = .82 * step(1.300, .2, -e) * f, yy = oy - 3, a2 = Math.hypot(Math.max(Math.abs(ox) - flat, 0), yy) - gh, sh = .30 * step(7, -3, a2) * f, a = 1 - (1 - line) * (1 - sh); R *= 1 - a; G *= 1 - a; B *= 1 - a; }
      }
      if (inside > 0) {
        const l = Math.hypot(ax, oy) || 1, nx = ax > 0 ? Math.sign(ox) * ax / l : 0, ny = oy / l, t = clamp(1 - e / D, 0, 1), pull = P * (1 - Math.sqrt(1 - t * t)), zx = lerp(1, small, .55 + .45 * step(0, flat + gh, Math.abs(ox)));
        scene(cx + ox / zx - nx * pull, cy + oy / small - ny * pull, soft);
        if (f > .02) {
          /* Clear glass is a touch lighter than what it lies on, darker in its upper half, with a fine bright rim. */
          const deep = 1 - f * (.27 * step(gh * .15, -gh * .8, oy) + .06 * step(gw * .5, gw, Math.abs(ox))), edge = f * (.15 * step(1.400, .2, e) + .03 * step(3.500, .5, e)), add = 19 * f;
          r *= deep; g *= deep; b *= deep;
          const grey = .06 * f, y0 = r * .3 + g * .59 + b * .11; r = lerp(r, y0, grey); g = lerp(g, y0, grey); b = lerp(b, y0, grey);
          const lit = add * (1 - Math.min(.75, g / 230)); r += (255 - r) * edge + lit; g += (255 - g) * edge + lit; b += (255 - b) * edge + lit;
        }
        if (white > 0) { const a = white * (1 - .10 * (1 - white) * step(gw, 0, Math.abs(ox))); r = lerp(r, 255, a); g = lerp(g, 255, a); b = lerp(b, 255, a); }
        R = lerp(R, r, inside); G = lerp(G, g, inside); B = lerp(B, b, inside);
      }
      data[i] = R; data[i + 1] = G; data[i + 2] = B; data[i + 3] = 255;
    }
  }
  return { paint, W, H, PX, PY, TW, TH, IN };
})();
