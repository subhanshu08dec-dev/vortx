/* Everything that moves in VORTX. Springs are exact at any frame rate and can be interrupted at any moment.
   When nothing moves, nothing runs. */
'use strict';
const Motion = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const springs = new Set(), frames = new Set();
  class Spring {
    constructor(v, k, c, eps = .02) { this.v = this.to = v; this.s = 0; this.eps = eps; this.set(k, c); springs.add(this); }
    set(k, c) { this.w = Math.sqrt(k); this.z = Math.min(.999, c / (2 * this.w)); return this; }
    jump(v) { this.v = this.to = v; this.s = 0; }
    get still() { return this.v === this.to && !this.s; }
    step(dt) {
      if (this.still) return;
      if (calm.matches) { this.jump(this.to); return; }
      const { w, z } = this, x = this.v - this.to, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), b = (this.s + z * w * x) / wd;
      this.v = this.to + e * (x * c + b * s); this.s = e * ((b * wd - z * w * x) * c - (x * wd + z * w * b) * s);
      if (Math.abs(this.v - this.to) < this.eps && Math.abs(this.s) < this.eps * 12) { this.v = this.to; this.s = 0; }
    }
  }
  let running = 0, last = 0;
  const wake = () => { if (!running) { last = 0; running = requestAnimationFrame(tick); } };
  function tick(now) {
    const dt = last ? Math.min(.04, (now - last) / 1000) : 1 / 60; last = now;
    for (const s of springs) s.step(dt);
    let busy = false;
    for (const f of frames) if (f(dt, now)) busy = true;
    if (!busy) for (const s of springs) if (!s.still) { busy = true; break; }
    running = busy ? requestAnimationFrame(tick) : 0;
  }

  /* A drop of glass is soft. Moving fast it is drawn out and flattened; when it stops it swings back and is,
     for a moment, narrower and taller than at rest. Speeds are in widths of the drop per second. */
  class Jelly {
    constructor(k = 230, c = 12.500) { this.q = new Spring(0, k, c, .002); }
    feel(speed, squeeze = 0) { this.q.to = clamp(speed, 0, 1) - clamp(squeeze, 0, .8); }
    get wide() { const q = this.q.v; return q > 0 ? 1 + .40 * q : 1 + .30 * Math.max(q, -1); }
    get tall() { const q = this.q.v; return q > 0 ? 1 - .27 * q : 1 - .24 * Math.max(q, -1); }
    drop() { springs.delete(this.q); }
  }

  /* The switch: a white knob that turns to clear glass under the finger, swells over its track, bends the colour
     inside it, slides, and lands white again. */
  const TW = 63, TH = 28, live = new WeakMap();
  function toggle(el, on, change) {
    el.innerHTML = '<span class="tg-track"><b></b><u></u></span><span class="tg-knob"><i></i></span>';
    const track = el.firstChild, knob = el.lastChild, white = knob.firstChild, lens = new Glass.Lens(knob, 60, 40, { depth: 16, power: -13, split: .16 }) /* squeezes the track inside it, as thick glass does */;
    const x = new Spring(on ? 1 : 0, 340, 29, .003), up = new Spring(0, 520, 34, .004), jelly = new Jelly(300, 17);
    let id = -1, x0 = 0, from = 0, moved = false, until = 0;
    const paint = (dt, now = performance.now()) => {
      if (!el.isConnected) { frames.delete(paint); springs.delete(x); springs.delete(up); jelly.drop(); lens.drop(); return false; }
      if (until && now > until && id < 0 && Math.abs(x.v - x.to) < .06) { until = 0; up.to = 0; }
      const u = clamp(up.v, 0, 1.1), w = mix(37, 58, u) * mix(1, jelly.wide, clamp(u, 0, 1)), h = mix(24, 38, u) * mix(1, jelly.tall, clamp(u, 0, 1)), c = mix(20.500, TW - 20.500, x.v);
      jelly.feel(Math.abs(x.s) * 40 / 460);
      lens.lift(u); knob.style.visibility = 'visible';
      knob.style.transform = `translate(${(c - 30).toFixed(2)}px,${TH / 2 - 20}px) scale(${(w / 60).toFixed(4)},${(h / 40).toFixed(4)})`;
      white.style.opacity = (1 - smooth(.12, .72, u)).toFixed(3); knob.style.setProperty('--u', smooth(.3, .9, u).toFixed(3));
      track.style.setProperty('--x', (clamp(x.v, 0, 1) * 100).toFixed(1) + '%');
      return !!until;
    };
    const put = (v) => { if (v !== on) { on = v; el.setAttribute('aria-checked', on); change(on); } x.to = on ? 1 : 0; };
    el.addEventListener('pointerdown', (e) => { if (e.button) return; id = e.pointerId; el.setPointerCapture(id); x0 = e.clientX; from = x.v; moved = false; up.to = 1; wake(); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const d = e.clientX - x0; if (Math.abs(d) > 4) moved = true; if (moved) { x.to = clamp(from + d / 22, -.12, 1.12); wake(); } });
    const end = (e) => { if (e.pointerId !== id) return; id = -1; if (e.type === 'pointerup') put(moved ? x.to > .5 : !on); else x.to = on ? 1 : 0; until = performance.now() + 90; wake(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => { e.stopPropagation(); if (!e.detail) { put(!on); wake(); } });
    el.setAttribute('role', 'switch'); el.setAttribute('aria-checked', on);
    frames.add(paint); live.set(el, { flip() { up.to = 1; put(!on); until = performance.now() + 90; wake(); }, set(v) { on = v; el.setAttribute('aria-checked', v); x.to = v ? 1 : 0; wake(); } }); paint();
  }

  /* The slider. `knob: false` hides the knob until it is touched, as on the line of the player. */
  function slider(el, o) {
    el.innerHTML = '<span class="sl-rail"><i></i></span><span class="sl-knob"><i></i></span>';
    const rail = el.firstChild, fill = rail.firstChild, knob = el.lastChild, white = knob.firstChild, KW = 46, KH = 38;
    const lens = new Glass.Lens(knob, KW, KH, { depth: 13, power: 16, split: .16 });
    const x = new Spring(o.value, 900, 50, .0004), up = new Spring(0, 460, 26, .004), pull = new Spring(0, 260, 17, .02), jelly = new Jelly(250, 13);
    let id = -1, box = null, W = 1, value = o.value, shown = -1;
    const rest = o.knob === false ? 0 : 1;
    const paint = () => {
      if (!el.isConnected) { frames.delete(paint); for (const s of [x, up, pull]) springs.delete(s); jelly.drop(); lens.drop(); return false; }
      const u = clamp(up.v, 0, 1.15), v = clamp(x.v, 0, 1), p = pull.v, w = mix(24, KW * .72, u) * mix(1, jelly.wide, clamp(u, 0, 1)), h = mix(16, KH * .84, u) * mix(1, jelly.tall, clamp(u, 0, 1));
      jelly.feel(Math.abs(x.s) * W / 1500, Math.abs(p) / 46);
      const seen = rest || u > .02; lens.lift(u);
      if (seen) { knob.style.visibility = 'visible'; knob.style.transform = `translate(${(v * W + p * .8 - KW / 2).toFixed(2)}px,-50%) scale(${(w / KW).toFixed(4)},${(h / KH).toFixed(4)})`; knob.style.opacity = rest ? 1 : smooth(0, .35, u); white.style.opacity = rest ? (1 - smooth(.1, .7, u)).toFixed(3) : 0; knob.style.setProperty('--u', smooth(.3, .9, u).toFixed(3)); }
      else if (knob.style.visibility !== 'hidden') knob.style.visibility = 'hidden';
      /* The line gives way too: pulled past an end it gets longer and thinner. */
      rail.style.transformOrigin = p < 0 ? '100% 50%' : '0 50%'; rail.style.transform = u > .001 || p ? `scale(${(1 + Math.abs(p) / W * .5).toFixed(4)},${(1 + (o.grow ?? .45) * clamp(u, 0, 1) - Math.min(.4, Math.abs(p) / 60)).toFixed(4)})` : '';
      if (v !== shown) fill.style.transform = `translateX(${((shown = v) * 100 - 100).toFixed(3)}%)`;
      return false;
    };
    const at = (e) => { const raw = (e.clientX - box.left) / W, past = raw < 0 ? raw * W : raw > 1 ? (raw - 1) * W : 0; value = clamp(raw, 0, 1); x.to = value; pull.to = Math.sign(past) * 22 * (1 - Math.exp(-Math.abs(past) / 55)); o.input?.(value); wake(); };
    el.addEventListener('pointerdown', (e) => { if (id >= 0 || e.button) return; e.stopPropagation(); id = e.pointerId; el.setPointerCapture(id); box = el.getBoundingClientRect(); W = box.width; el.classList.add('held'); up.to = 1; o.down?.(); at(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = -1; el.classList.remove('held'); up.to = 0; pull.to = 0; o.up?.(value, e.type === 'pointerup'); wake(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    frames.add(paint);
    const size = () => { W = el.clientWidth || W; paint(); };
    new ResizeObserver(size).observe(el); size();
    return { get held() { return id >= 0; }, set(v) { if (id >= 0) return; value = v; if (Math.abs(v - x.v) < .02 || !el.clientWidth) { x.jump(v); if (Math.abs(v - shown) * W * devicePixelRatio >= .7) paint(); } else { x.to = v; wake(); } } };
  }
  return { Spring, Jelly, toggle, slider, wake, frames, calm, clamp, mix, smooth, live };
})();
