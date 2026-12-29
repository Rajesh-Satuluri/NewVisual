/* layout.js — post-mount layout pass for the 2D Data Modeling scenes.

   Scene builders place captions at a fixed centre and font size, so a long
   sentence can run past the edge of the drawing and get clipped. After the
   scene is mounted (live text metrics), fitScene() makes every free caption
   fit inside the viewBox: first by shrinking it a little, and if that would
   make it too small, by wrapping it onto two balanced lines. */

const MARGIN = 14;
const MIN_SCALE = 0.8;

function vbox(svg) {
  const vb = svg.viewBox && svg.viewBox.baseVal;
  return vb && vb.width ? vb : null;
}

function wrapTwo(t) {
  const words = t.textContent.trim().split(/\s+/);
  if (words.length < 4) return false;
  let best = 1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ').length, b = words.slice(i).join(' ').length;
    if (Math.abs(a - b) < bestDiff) { bestDiff = Math.abs(a - b); best = i; }
  }
  const x = t.getAttribute('x');
  const l1 = words.slice(0, best).join(' '), l2 = words.slice(best).join(' ');
  const NS = 'http://www.w3.org/2000/svg';
  t.textContent = '';
  const s1 = document.createElementNS(NS, 'tspan'); s1.setAttribute('x', x); s1.setAttribute('dy', '-0.55em'); s1.textContent = l1;
  const s2 = document.createElementNS(NS, 'tspan'); s2.setAttribute('x', x); s2.setAttribute('dy', '1.2em'); s2.textContent = l2;
  t.append(s1, s2);
  t.dataset.wrapped = '1';
  return true;
}

/* make one free text fit horizontally inside [vb.x+MARGIN, vb.x+vb.width-MARGIN] */
function fitText(t, vb) {
  let b; try { b = t.getBBox(); } catch { return; }
  if (!b.width) return;
  const lo = vb.x + MARGIN, hi = vb.x + vb.width - MARGIN, room = hi - lo;
  // a long caption sentence reads better as two larger lines than one hairline
  if (/-cap\b/.test(t.getAttribute('class') || '') && !t.dataset.wrapped && b.width > room * 0.7
      && t.textContent.trim().split(/\s+/).length >= 8) {
    const fs0 = parseFloat(getComputedStyle(t).fontSize) || 12;
    if (wrapTwo(t)) { t.style.fontSize = (fs0 * 1.12).toFixed(2) + 'px'; try { b = t.getBBox(); } catch { return; } }
  }
  const over = b.x < lo - 0.5 || b.x + b.width > hi + 0.5;
  if (!over) return;
  const anchor = t.getAttribute('text-anchor') || 'start';
  const fs = parseFloat(getComputedStyle(t).fontSize) || 13;
  const k = room / b.width;
  if (k >= MIN_SCALE && k < 1) {
    t.style.fontSize = (fs * k * 0.98).toFixed(2) + 'px';
  } else if (k < MIN_SCALE) {
    if (!wrapTwo(t)) t.style.fontSize = (fs * Math.max(k, 0.6) * 0.98).toFixed(2) + 'px';
    else {
      const b2 = t.getBBox();
      if (b2.width > room) t.style.fontSize = (fs * (room / b2.width) * 0.98).toFixed(2) + 'px';
    }
  }
  // still sticking out on one side (an off-centre caption): slide it back in
  const b3 = t.getBBox();
  let dx = 0;
  if (b3.x < lo) dx = lo - b3.x; else if (b3.x + b3.width > hi) dx = hi - (b3.x + b3.width);
  if (dx && anchor) {
    const move = el => { const x = parseFloat(el.getAttribute('x')); if (!isNaN(x)) el.setAttribute('x', (x + dx).toFixed(1)); };
    move(t); t.querySelectorAll('tspan[x]').forEach(move);
  }
}

export function fitScene(svg) {
  const vb = vbox(svg); if (!vb) return;
  const stage = svg.querySelector('[class$="-stage"]') || svg;
  // free sentences: captions, and any direct text child of the stage
  const texts = [...stage.querySelectorAll(':scope > text, text[class$="-cap"]')];
  texts.forEach(t => fitText(t, vb));
}

/* union box (user units) of everything drawn on the stage */
export function contentBox(svg) {
  const stage = svg.querySelector('[class$="-stage"]');
  if (!stage) return null;
  let box = null;
  for (const c of stage.children) {
    let b; try { b = c.getBBox(); } catch { continue; }
    if (!b || !(b.width > 0 || b.height > 0)) continue;
    const t = c.transform && c.transform.baseVal && c.transform.baseVal.consolidate && c.transform.baseVal.consolidate();
    const x = b.x + (t ? t.matrix.e : 0), y = b.y + (t ? t.matrix.f : 0);
    if (!box) { box = { x, y, w: b.width, h: b.height }; continue; }
    const x2 = Math.max(box.x + box.w, x + b.width), y2 = Math.max(box.y + box.h, y + b.height);
    box.x = Math.min(box.x, x); box.y = Math.min(box.y, y); box.w = x2 - box.x; box.h = y2 - box.y;
  }
  return box;
}
