/* VORTX glass. Clear, not frosted: what is behind stays sharp, and along the rim it is thrown back like a reflection, as in
   the round edge of a thick lens. The bend is a picture ("map"): red = sideways shift, green = up-down shift, 127.5 = none.
   A map is drawn once for each size. Nothing in a filter changes while something moves, so the phone has little to do. */
'use strict';
const Glass = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const agent = navigator.userAgent;
  const canBend = /Chrome\/\d/.test(agent) && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
  const defs = document.createElementNS(NS, 'svg');
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position:absolute;pointer-events:none';
  document.body.append(defs);

  const make = (name, attrs, into) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (into) into.append(n);
    return n;
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  /* A quarter circle: almost nothing for most of the way, then very steep at the edge. */
  const thrown = (deep, depth) => { const t = clamp(1 - deep / depth, 0, 1) * .985; return 1 - Math.sqrt(1 - t * t); };

  /* Points per point of a map. The browser hands every map to the graphics chip again in each frame, so small is fast. */
  const SHARP = 1;
  /* Draws a map for the part x0..x1 of a pill w x h. Returns a picture and the scale it needs. */
  function draw(w, h, x0, x1, depth, power, wide = () => 1) {
    const k = SHARP, W = Math.max(1, Math.round((x1 - x0) * k)), H = Math.round(h * k), r = Math.min(w, h) / 2;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H;
    const img = g.createImageData(W, H), d = img.data, most = power;
    for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i += 4) {
      const x = x0 + (a + .5) / k, y = (j + .5) / k;
      const dx = x - clamp(x, r, w - r), dy = y - clamp(y, r, h - r), far = Math.hypot(dx, dy);
      const by = far ? -power * thrown(r - far, depth) * wide((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) / far : 0;
      d[i] = Math.round(127.5 + clamp(dx * by / most, -1, 1) * 127.5);
      d[i + 1] = Math.round(127.5 + clamp(dy * by / most, -1, 1) * 127.5);
      d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return { href: c.toDataURL(), scale: most * 2 };
  }

  /* The map for a pill of exactly this size, drawn once. */
  const kept = new Map(), depthOf = (h) => h * .26, powerOf = (h) => h * .60;
  const whole = (w, h) => { const key = w + 'x' + h; if (!kept.has(key)) { if (kept.size > 24) kept.delete(kept.keys().next().value); kept.set(key, draw(w, h, 0, w, depthOf(h), powerOf(h))); } return kept.get(key); };

  let count = 0;
  const light = { on: false };
  const pills = new Set(), lenses = new Set();

  /* Lenses of the same shape share their maps. */
  const cut = new Map();
  const shared = (w, h, look, i) => { const key = [w, h, look.depth, look.power, look.split, i].join(); if (!cut.has(key)) cut.set(key, draw(w, h, 0, w, look.depth, look.power, (x, y) => 1 + (1 - i) * look.split * (.3 + 1.5 * Math.abs(x * y)))); return cut.get(key); };

  /* A pill of glass. While it changes size its map is only stretched; once it rests it gets the exact one. */
  class Pill {
    constructor(el, h) { this.el = el; this.w = 0; this.h = 0; this.h0 = h; this.job = 0; this.id = 'pill' + (++count); pills.add(this); this.dress(); }
    build() {
      const f = this.f = make('filter', { id: this.id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: this.w, height: this.h, 'color-interpolation-filters': 'sRGB' }, defs);
      this.pic = make('feImage', { preserveAspectRatio: 'none', x: 0, y: 0, width: this.w, height: this.h, result: 'map' }, f);
      this.move = make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    }
    /* While a sheet does the work, the piece itself only has its colour and its rim. */
    rest(v) { if (v === this.idle) return; this.idle = v; this.dress(); }
    dress() { const s = this.el.style, bend = canBend && !light.on; if (bend && this.idle) { s.backdropFilter = 'none'; s.background = ''; return; } s.backdropFilter = bend ? `url(#${this.id})` : light.on ? 'none' : 'blur(8px)'; s.background = light.on ? '#17171af5' : ''; }
    exact() { if (!this.f) return; const m = whole(this.w, this.h); if (this.now === m) return; this.now = m; this.pic.setAttribute('href', m.href); this.move.setAttribute('scale', m.scale.toFixed(2)); }
    size(w, h) {
      w = Math.round(w); h = Math.round(h);
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h; const s = this.el.style; s.width = w + 'px'; s.height = h + 'px';
      if (!canBend) return;
      if (!this.f) { this.build(); this.exact(); return; }
      for (const n of [this.f, this.pic]) { n.setAttribute('width', w); n.setAttribute('height', h); }
      if (kept.has(w + 'x' + h)) this.exact(); else { clearTimeout(this.job); this.job = setTimeout(() => this.exact(), 90); }
    }
  }

  /* Every element that bends what is behind it makes the phone stop, copy the screen and start again. So all pieces of
     glass that stand still share one sheet: one element, one map with all their shapes in it. The single pieces only take
     over while they change their shape. */
  const sheets = new Map();
  function many(w, h, shapes) {
    const key = w + 'x' + h + ':' + shapes.map((s) => s.join()).join(';'); if (sheets.has(key)) return sheets.get(key); if (sheets.size > 14) sheets.delete(sheets.keys().next().value);
    const k = SHARP, c = document.createElement('canvas'), q = c.getContext('2d'); c.width = Math.round(w * k); c.height = Math.round(h * k); q.fillStyle = 'rgb(128,128,128)'; q.fillRect(0, 0, c.width, c.height); const most = Math.max(...shapes.map((s) => powerOf(s[3])));
    /* The bend goes on for a few points past each shape; the sheet itself is cut out cleanly, so no edge is ever rough. */
    const img = q.getImageData(0, 0, c.width, c.height), d = img.data, M = 3;
    for (const [x, y, sw, sh] of shapes) {
      const r = Math.min(sw, sh) / 2, D = depthOf(sh), P = powerOf(sh);
      for (let j = Math.max(0, Math.floor((y - M) * k)); j < Math.min(c.height, (y + sh + M) * k); j++) for (let a = Math.max(0, Math.floor((x - M) * k)); a < Math.min(c.width, (x + sw + M) * k); a++) {
        const px = (a + .5) / k - x, py = (j + .5) / k - y, dx = px - clamp(px, r, sw - r), dy = py - clamp(py, r, sh - r), far = Math.hypot(dx, dy); if (far > r + M) continue;
        const by = far ? -P * thrown(r - far, D) / far / most : 0, i = (j * c.width + a) * 4; d[i] = Math.round(127.5 + dx * by * 127.5); d[i + 1] = Math.round(127.5 + dy * by * 127.5);
      }
    }
    q.putImageData(img, 0, 0);
    const m = { href: c.toDataURL(), scale: most * 2 }; sheets.set(key, m); return m;
  }
  class Sheet {
    constructor(el) { this.el = el; this.id = 'sheet' + (++count); this.on = false; this.key = ''; if (!canBend) return;
      this.f = make('filter', { id: this.id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: 10, height: 10, 'color-interpolation-filters': 'sRGB' }, defs);
      this.pic = make('feImage', { preserveAspectRatio: 'none', x: 0, y: 0, width: 10, height: 10, result: 'map' }, this.f); this.move = make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G' }, this.f); }
    /* True when the sheet has taken over. shapes: [x, y, width, height] inside it. */
    show(w, h, shapes) {
      if (!canBend || light.on) { this.hide(); return false; } const key = w + 'x' + h + shapes.join();
      if (key !== this.key) { this.key = key; const m = many(w, h, shapes); for (const n of [this.f, this.pic]) { n.setAttribute('width', w); n.setAttribute('height', h); } this.pic.setAttribute('href', m.href); this.move.setAttribute('scale', m.scale.toFixed(2)); this.el.style.width = w + 'px'; this.el.style.height = h + 'px'; this.el.style.clipPath = `path("${shapes.map(([x, y, a, b]) => { const r = Math.min(a, b) / 2; return `M${x + r} ${y}H${x + a - r}A${r} ${r} 0 0 1 ${x + a - r} ${y + b}H${x + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`; }).join('')}")`; }
      if (!this.on) { this.on = true; this.el.style.visibility = 'visible'; this.el.style.backdropFilter = `url(#${this.id})`; } return true;
    }
    hide() { if (this.on) { this.on = false; this.el.style.visibility = 'hidden'; this.el.style.backdropFilter = 'none'; } }
  }
  /* The top edge: three strengths of blur, each fading out at its own height, in one go. */
  function mist(el, h) {
    if (!canBend) return; const c = document.createElement('canvas'); c.width = 4; c.height = 128; const q = c.getContext('2d'), ramp = (a, b) => { q.clearRect(0, 0, 4, 128); const l = q.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, '#000'); l.addColorStop(a, '#000'); l.addColorStop((a + b) / 2, '#0008'); l.addColorStop(b, '#0000'); q.fillStyle = l; q.fillRect(0, 0, 4, 128); return c.toDataURL(); };
    document.getElementById('mist')?.remove(); const w = innerWidth, f = make('filter', { id: 'mist', filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h, 'color-interpolation-filters': 'sRGB' }, defs), out = ['SourceGraphic'];
    [[1.6, .68, 1], [4.500, .38, .78], [12, .08, .52]].forEach(([r, a, b], i) => { make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: r, edgeMode: 'duplicate', result: 'b' + i }, f); make('feImage', { href: ramp(a, b), preserveAspectRatio: 'none', x: 0, y: 0, width: w, height: h, result: 'm' + i }, f); make('feComposite', { in: 'b' + i, in2: 'm' + i, operator: 'in', result: 'c' + i }, f); out.push('c' + i); });
    const m = make('feMerge', {}, f); for (const n of out) make('feMergeNode', { in: n }, m); el.style.backdropFilter = 'url(#mist)';
  }

  /* The moving lens: a drop of clear glass. Red, green and blue are thrown a little differently far, which gives the
     rainbow at its rim. Everything about it is fixed; only its place, size and strength of light change. */
  class Lens {
    constructor(el, w, h, look = {}) {
      this.el = el; this.id = 'lens' + (++count); this.on = null; el.style.width = w + 'px'; el.style.height = h + 'px'; lenses.add(this);
      if (canBend) {
        const depth = look.depth || 11, power = look.power || 20, split = look.split ?? .2, m = shared(w, h, { depth, power, split: 0 }, 1);
        const f = this.f = make('filter', { id: this.id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h, 'color-interpolation-filters': 'sRGB' }, defs);
        const only = { R: '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', G: '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', B: '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0' };
        make('feImage', { href: m.href, preserveAspectRatio: 'none', x: 0, y: 0, width: w, height: h, result: 'map' }, f);
        ['R', 'G', 'B'].forEach((ch, i) => { make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: (m.scale * (1 + (1 - i) * split)).toFixed(2), xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + ch }, f); make('feColorMatrix', { in: 'd' + ch, values: only[ch], result: 'c' + ch }, f); });
        make('feBlend', { in: 'cR', in2: 'cG', mode: 'screen', result: 'rg' }, f); make('feBlend', { in: 'rg', in2: 'cB', mode: 'screen', result: 'all' }, f); make('feGaussianBlur', { in: 'all', stdDeviation: .35 }, f); /* takes the grain off the rim */
      }
    }
    drop() { lenses.delete(this); this.f?.remove(); }
    /* Off, it costs nothing. */
    lift(up) { const on = up > .02; if (on === this.on) return; this.on = on; const s = this.el.style; s.visibility = on ? 'visible' : 'hidden'; s.backdropFilter = on && canBend && !light.on ? `url(#${this.id})` : 'none'; }
  }

  return {
    canBend, Pill, Lens, Sheet, mist,
    get light() { return light.on; },
    set light(v) { light.on = v; document.documentElement.classList.toggle('light-glass', v); for (const p of pills) p.dress(); for (const l of lenses) { const u = l.on ? 1 : 0; l.on = null; l.lift(u); } },
  };
})();
