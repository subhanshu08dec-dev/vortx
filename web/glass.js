/* VORTX glass. Bends what is behind an element, like the round rim of a thick lens.
   The bend is a picture ("map"): red = sideways shift, green = up-down shift, 127.5 = no shift.
   Pills are made of three pieces (left end, middle, right end), so a pill can change size every frame
   by moving three pieces. No map is ever drawn again while something moves. */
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
  const thrown = (deep, depth) => { const t = clamp(1 - deep / depth, 0, 1); return 1 - Math.sqrt(1 - t * t); };

  /* Draws a map for the part x0..x1 of a pill w x h. Returns a picture and the scale it needs. */
  function draw(w, h, x0, x1, depth, power, wide = () => 1) {
    const k = 2, W = Math.max(1, Math.round((x1 - x0) * k)), H = h * k, r = Math.min(w, h) / 2;
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H;
    const img = g.createImageData(W, H), d = img.data, most = power * 1.5;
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

  const kept = new Map();
  /* The three pieces for a pill of this height, drawn once and shared. */
  function pieces(h) {
    if (!kept.has(h)) {
      const depth = Math.min(20, h * .425), power = Math.min(40, h * .725), w = h * 3;
      kept.set(h, {
        left: draw(w, h, 0, h / 2, depth, power), mid: draw(w, h, h, h + 1, depth, power),
        right: draw(w, h, w - h / 2, w, depth, power),
      });
    }
    return kept.get(h);
  }

  /* After bending: richer colour, then bright parts are held down more than dark ones.
     White text stays readable over a white cover, and dark scenes keep their depth. */
  function finish(f, from, colour, curve) {
    make('feColorMatrix', { in: from, type: 'saturate', values: colour, result: 'rich' }, f);
    const t = make('feComponentTransfer', { in: 'rich' }, f);
    for (const ch of ['R', 'G', 'B']) make('feFunc' + ch, { type: 'table', tableValues: curve }, t);
  }

  let count = 0;
  const light = { on: false };
  const pills = new Set(), lenses = new Set();

  /* Lenses of the same shape share their maps. */
  const cut = new Map();
  const shared = (w, h, look, i) => { const key = [w, h, look.depth, look.power, look.split, i].join(); if (!cut.has(key)) cut.set(key, draw(w, h, 0, w, look.depth, look.power, (x, y) => 1 + (1 - i) * look.split * (.3 + 1.5 * Math.abs(x * y)))); return cut.get(key); };

  /* A pill of glass that may change size at any time: call size(w, h) as often as you like. */
  class Pill {
    constructor(el, h, look = {}) {
      this.el = el; this.h0 = h; this.w = 0; this.h = 0; this.id = 'pill' + (++count);
      this.curve = look.curve || '0.055 .125 .19 .245 .29 .325';
      this.colour = look.colour || 1.6;
      this.soft = look.soft || 2.4;
      pills.add(this);
      if (canBend) this.build();
      this.dress();
    }
    build() {
      const p = pieces(this.h0), f = this.f = make('filter', { id: this.id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: 10, height: 10, 'color-interpolation-filters': 'sRGB' }, defs);
      const pic = (href, result) => make('feImage', { href, preserveAspectRatio: 'none', x: 0, y: 0, width: 1, height: 1, result }, f);
      this.mid = pic(p.mid.href, 'm'); this.left = pic(p.left.href, 'l'); this.right = pic(p.right.href, 'r');
      const m = make('feMerge', { result: 'map' }, f);
      for (const n of ['m', 'l', 'r']) make('feMergeNode', { in: n }, m);
      make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: this.soft, result: 'soft' }, f);
      this.move = make('feDisplacementMap', { in: 'soft', in2: 'map', scale: p.mid.scale, xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' }, f);
      this.scale = p.mid.scale;
      finish(f, 'bent', this.colour, this.curve);
    }
    dress() {
      /* Light glass is a plain dark tint. A blur would look softer, but it costs three times as much as bending. */
      const s = this.el.style, bend = canBend && !light.on;
      s.backdropFilter = bend ? `url(#${this.id})` : light.on ? 'none' : 'blur(10px) brightness(.6)'; s.background = bend ? '' : light.on ? '#1b1b21f2' : '#16161c99';
    }
    size(w, h) {
      w = Math.round(w); h = Math.round(h / 2) * 2;
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h;
      const s = this.el.style; s.width = w + 'px'; s.height = h + 'px';
      if (!this.f) return;
      const e = Math.min(h / 2, w / 2), set = (n, x, width) => { n.setAttribute('x', x); n.setAttribute('width', Math.max(.01, width)); n.setAttribute('height', h); };
      this.f.setAttribute('width', w); this.f.setAttribute('height', h);
      set(this.left, 0, e); set(this.right, w - e, e); set(this.mid, Math.max(0, e - 1), w - e * 2 + 2);
      this.move.setAttribute('scale', (this.scale * h / this.h0).toFixed(2));
    }
  }

  /* The moving lens. Red, green and blue are thrown by slightly different amounts: a little everywhere
     along the rim, most on the diagonals, as in real glass. */
  class Lens {
    constructor(el, w, h, look = {}) {
      this.el = el; this.id = 'lens' + (++count); this.up = -1; this.w = w; this.h = h;
      el.style.width = w + 'px'; el.style.height = h + 'px';
      lenses.add(this);
      if (canBend) {
        const depth = look.depth || 13, power = look.power || 17, split = look.split ?? .2;
        const f = this.f = make('filter', { id: this.id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h, 'color-interpolation-filters': 'sRGB' }, defs);
        make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: .4, result: 'soft' }, f);
        const only = { R: '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0', G: '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0', B: '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0' };
        this.moves = ['R', 'G', 'B'].map((ch, i) => {
          const m = shared(w, h, { depth, power, split }, i);
          make('feImage', { href: m.href, preserveAspectRatio: 'none', x: 0, y: 0, width: w, height: h, result: 'm' + ch }, f);
          const n = make('feDisplacementMap', { in: 'soft', in2: 'm' + ch, scale: m.scale, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + ch }, f);
          make('feColorMatrix', { in: 'd' + ch, values: only[ch], result: 'c' + ch }, f);
          this.scale = m.scale;
          return n;
        });
        make('feBlend', { in: 'cR', in2: 'cG', mode: 'screen', result: 'rg' }, f);
        make('feBlend', { in: 'rg', in2: 'cB', mode: 'screen', result: 'rgb' }, f);
        make('feGaussianBlur', { in: 'rgb', stdDeviation: .3 }, f);
      }
    }
    drop() { lenses.delete(this); this.f?.remove(); }
    /* 0 = gone and free of cost, 1 = full bend. */
    lift(up) {
      up = Math.round(clamp(up, 0, 1.1) * 50) / 50;
      if (up === this.up) return;
      this.up = up;
      const on = up > .02, s = this.el.style;
      s.visibility = on ? 'visible' : 'hidden';
      s.backdropFilter = !on ? 'none' : canBend && !light.on ? `url(#${this.id})` : 'none';
      if (on && this.moves) for (const n of this.moves) n.setAttribute('scale', (this.scale * up).toFixed(2));
    }
  }

  return {
    canBend, Pill, Lens,
    get light() { return light.on; },
    set light(v) { light.on = v; document.documentElement.classList.toggle('light-glass', v); for (const p of pills) p.dress(); for (const l of lenses) { const u = l.up; l.up = -1; l.lift(Math.max(0, u)); } },
  };
})();
