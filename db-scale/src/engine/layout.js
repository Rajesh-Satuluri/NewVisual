/* layout.js — post-mount scene layout passes, shared by every lesson.

   Scenes are authored as fixed-coordinate SVG strings, so labels placed by
   hand occasionally collide (a caption under a pill, a region title across a
   cube's label). Rather than hand-tune 130+ scene files, two passes run once
   the SVG is in the DOM (they need real text metrics):

   declutter(svg)  — nudges movable labels (pills, captions, free region
                     titles) to the nearest free spot so no two labels
                     overlap and no pill covers a cube's body.
   contentBox(svg) — the union bbox of everything drawn (minus the background
                     grid), used to frame a lesson's scenes tightly.

   Both are deterministic: the same scene always lays out the same way, so the
   lesson-wide framing computed off-screen matches what is shown. */

const PAD = 3;            // breathing room between labels (user units)
const STEP = 6;           // search granularity
const MAX_DY = 84, MAX_DX = 60;

function bb(el) {
  try { const b = el.getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }
  catch { return null; }
}
const shift = (b, dx, dy) => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });
function hit(a, b, pad = PAD) {
  return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
}
function overlapArea(a, b) {
  const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ix > 0 && iy > 0 ? ix * iy : 0;
}
function rotated(el) {
  const t = el.getAttribute('transform') || '';
  const m = /rotate\(\s*(-?[\d.]+)/.exec(t);
  return m && Math.abs(parseFloat(m[1])) > 0.5;
}

/* the cube's body (the part a pill must not cover): its group bbox minus the
   top rhombus, where pills legitimately perch as "lids". */
function cubeBody(g) {
  const o = g.querySelector(':scope > path.iso-outline');
  const b = bb(o || g); if (!b || b.w < 8) return null;
  const top = b.h * 0.16;                        // a pill may perch on the very top vertex
  return { x: b.x + b.w * 0.14, y: b.y + top, w: b.w * 0.72, h: Math.max(0, b.h - top - b.h * 0.08) };
}

/* pills are sized from a character-count estimate when the SVG string is
   built; widen any whose real text (caps, wide glyphs) overflows its rect. */
export function fitPills(svg) {
  svg.querySelectorAll('g.iso-pill').forEach(g => {
    const rect = g.querySelector(':scope > rect'), t = g.querySelector(':scope > text.iso-pill__t');
    if (!rect || !t) return;
    let tw; try { tw = t.getComputedTextLength(); } catch { return; }
    const x = +rect.getAttribute('x'), w = +rect.getAttribute('width');
    const tx = +t.getAttribute('x');
    const need = (tx - x) + tw + 13;               // left inset (pad+icon) + text + right pad
    if (need <= w + 0.5) return;
    const grow = need - w, nx = x - grow / 2;
    rect.setAttribute('x', nx.toFixed(2)); rect.setAttribute('width', need.toFixed(2));
    t.setAttribute('x', (tx - grow / 2).toFixed(2));
    const ic = g.querySelector(':scope > svg');
    if (ic) ic.setAttribute('x', (+ic.getAttribute('x') - grow / 2).toFixed(2));
  });
}

export function declutter(svg) {
  if (!svg) return 0;
  fitPills(svg);
  const vb = svg.viewBox && svg.viewBox.baseVal;
  const bounds = vb && vb.width ? { x: vb.x, y: vb.y, w: vb.width, h: vb.height } : null;

  const isMovable = el =>
    !el.closest('.solids') || el.classList.contains('iso-cap-below');
  const movSel = 'g.iso-pill, text.sst-cap, text.iso-region__t, text.iso-cap-below';
  const movables = [...svg.querySelectorAll(movSel)].filter(el => isMovable(el) && !rotated(el)
    && !(el.tagName === 'text' && el.closest('g.iso-pill')));

  // fixed text: everything that is not itself movable (cube labels, level
  // labels, icons on cube tops…)
  const movSet = new Set(movables);
  const fixed = [];
  svg.querySelectorAll('text, svg.iso-ic').forEach(el => {
    if (movSet.has(el) || el.closest('g.iso-pill') || el.closest('.flow-layer')) return;
    if (el.closest('defs')) return;
    const b = bb(el); if (b && b.w > 1) fixed.push(b);
  });
  const bodies = [...svg.querySelectorAll('.solids g.iso-cube')].map(cubeBody).filter(Boolean);

  // pills first (they carry the most meaning), then captions, then the
  // free-floating region titles, which are the most expendable to move.
  const rank = el => el.matches('g.iso-pill') ? 0 : el.matches('text.sst-cap, text.iso-cap-below') ? 1 : 2;
  movables.sort((a, b) => rank(a) - rank(b));

  const placed = [];
  let moved = 0;
  for (const el of movables) {
    const b0 = bb(el); if (!b0 || b0.w < 1) continue;
    // short key chips ("16", "k=7") deliberately sit on the node they label
    const isPill = el.matches('g.iso-pill') && b0.w >= 60;
    const bad = (b, strict) => {
      for (const f of fixed) if (hit(b, f)) return true;
      for (const p of placed) if (hit(b, p)) return true;
      if (isPill) for (const c of bodies) if (overlapArea(b, c) > b.w * b.h * (strict ? 0.10 : 0.06)) return true;
      if (bounds && strict === false && (b.x < bounds.x || b.y < bounds.y || b.x + b.w > bounds.x + bounds.w || b.y + b.h > bounds.y + bounds.h)) return true;
      return false;
    };
    // a label already in a legal spot stays exactly where the author put it
    if (!bad(b0, true)) { placed.push(b0); continue; }
    let best = null;
    for (let r = STEP; r <= MAX_DY && !best; r += STEP) {
      const cands = [[0, -r], [0, r]];
      for (let dx = STEP * 2; dx <= MAX_DX; dx += STEP * 2) cands.push([dx, -r], [-dx, -r], [dx, r], [-dx, r]);
      // also pure-horizontal slides at this radius
      if (r <= MAX_DX) cands.push([r, 0], [-r, 0]);
      for (const [dx, dy] of cands) {
        const nb = shift(b0, dx, dy);
        if (!bad(nb, false)) { best = [dx, dy, nb]; break; }
      }
    }
    if (best) {
      const [dx, dy, nb] = best;
      // the CSS `translate` property (not the transform attribute) so the nudge
      // composes with entrance/pop animations, which own `transform`.
      el.style.translate = `${dx}px ${dy}px`;
      el.dataset.nx = dx; el.dataset.ny = dy;
      el.classList.add('is-nudged');
      placed.push(nb); moved++;
    } else placed.push(b0);
  }
  return moved;
}

/* union bbox of the drawn content, ignoring the decorative ground grid, the
   particle layer and invisible rails. */
export function contentBox(svg) {
  let box = null;
  const add = b => {
    if (!b || !(b.w > 0 || b.h > 0)) return;
    if (!box) { box = { ...b }; return; }
    const x2 = Math.max(box.x + box.w, b.x + b.w), y2 = Math.max(box.y + box.h, b.y + b.h);
    box.x = Math.min(box.x, b.x); box.y = Math.min(box.y, b.y); box.w = x2 - box.x; box.h = y2 - box.y;
  };
  [...svg.children].forEach(ch => {
    const tag = ch.tagName.toLowerCase();
    if (tag === 'defs' || tag === 'style' || tag === 'title') return;
    if (ch.classList.contains('iso-grid') || ch.classList.contains('flow-layer') || ch.classList.contains('rail')) return;
    if (tag === 'g' && !ch.children.length) return;
    if (tag === 'g') {
      // descend one level so nudged children (with their own transforms) count
      [...ch.children].forEach(c => {
        if (c.tagName.toLowerCase() === 'defs') return;
        const b = bb(c); if (!b) return;
        const t = c.transform && c.transform.baseVal && c.transform.baseVal.consolidate && c.transform.baseVal.consolidate();
        let r = t ? shift(b, t.matrix.e, t.matrix.f) : b;
        if (c.dataset && c.dataset.nx) r = shift(r, +c.dataset.nx, +c.dataset.ny);
        add(r);
      });
    } else add(bb(ch));
  });
  return box;
}
