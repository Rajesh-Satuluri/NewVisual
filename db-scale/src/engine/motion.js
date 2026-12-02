/* motion.js — a tiny, dependency-free motion toolkit shared by every scene.
   Pure requestAnimationFrame + CSS; honours prefers-reduced-motion centrally
   so individual call-sites never have to. This is the "sub-tool" the M-series
   leans on — count-up HUD values (M1), staggered scene entrances (M1) and FLIP
   position tweening between steps (M2) — with zero third-party libraries, in
   keeping with the pure-SVG + CSS vocabulary the rest of the app is built on. */

export const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

/* tween a scalar from→to over dur ms, calling onUpdate(value) each frame.
   Returns a cancel() handle. Under reduced-motion it jumps straight to `to`. */
export function tween({ from, to, dur = 520, ease = easeOutCubic, onUpdate, onDone }) {
  if (REDUCED || from === to || dur <= 0 || !isFinite(from) || !isFinite(to)) {
    onUpdate && onUpdate(to); onDone && onDone(); return () => {};
  }
  const t0 = performance.now();
  let raf = 0, cancelled = false;
  function frame(now) {
    if (cancelled) return;
    const p = Math.min(1, (now - t0) / dur);
    onUpdate && onUpdate(from + (to - from) * ease(p));
    if (p < 1) raf = requestAnimationFrame(frame);
    else onDone && onDone();
  }
  raf = requestAnimationFrame(frame);
  return () => { cancelled = true; cancelAnimationFrame(raf); };
}

/* roll a number element from→to, formatting each intermediate frame with fmt.
   Integer endpoints round so no fractional noise shows mid-roll. */
export function countUp(el, from, to, fmt = String, opts = {}) {
  if (!el) return () => {};
  const round = Number.isInteger(from) && Number.isInteger(to);
  return tween({
    from, to, dur: opts.dur || 560,
    onUpdate: v => { try { el.textContent = fmt(round ? Math.round(v) : v); } catch (e) {} },
  });
}

/* add an entrance class to a node list, offset by index, so they cascade in.
   The class maps to a CSS keyframe; we only set animation-delay here. */
export function stagger(nodes, { cls = 'is-enter', step = 38, base = 0, max = 60 } = {}) {
  if (REDUCED) return;
  const list = [...nodes];
  list.slice(0, max).forEach((n, i) => {
    n.style.animationDelay = (base + i * step) + 'ms';
    n.classList.add(cls);
  });
}

/* stagger the solid shapes of a freshly-mounted scene (progressive: a no-op
   when the scene has no `.solids > g`, so it is safe on every lesson). */
export function enterScene(root) {
  if (!root || REDUCED) return;
  const solids = root.querySelectorAll('.scene .solids > g');
  stagger(solids, { cls: 'is-enter', step: 34 });
}

/* ── FLIP (First · Last · Invert · Play) — used by M2 ───────────────────────
   capture positions of keyed nodes BEFORE a re-render; after the new DOM is
   mounted, play() inverts each matched key to its old box and transitions to
   its new one, so persistent shapes glide instead of teleporting. */
export function captureRects(root, selector = '[data-key]') {
  const map = new Map();
  if (!root) return map;
  root.querySelectorAll(selector).forEach(el => {
    const k = el.getAttribute('data-key');
    if (k) map.set(k, el.getBoundingClientRect());
  });
  return map;
}

export function playFlip(root, prevRects, { selector = '[data-key]', dur = 460 } = {}) {
  if (!root || REDUCED || !prevRects || !prevRects.size) return;
  root.querySelectorAll(selector).forEach(el => {
    const k = el.getAttribute('data-key');
    const first = prevRects.get(k);
    if (!first) return;
    const last = el.getBoundingClientRect();
    const dx = first.left - last.left, dy = first.top - last.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    requestAnimationFrame(() => {
      el.style.transition = `transform ${dur}ms cubic-bezier(.2,.9,.3,1)`;
      el.style.transform = '';
    });
  });
}
