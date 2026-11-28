/* bitemporal-modeling-scene.js — "Bitemporal Modeling" on the evolution canvas
   (engine/time2d.js). Two independent time axes: a horizontal valid-time axis and a
   (conceptually vertical) transaction-time axis. Facts become cells in a 2-D grid;
   an as-of query names a coordinate on each axis.

   Views: 'recap-temporal', 'two-axes', 'correction', 'grid', 'query', 'recap'.
   Unknown → recap. */

import { box, timeAxis, validitySpan, cursor, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

const AX_X = 150, AX_W = 760, AX_Y = 430, BAR_Y = 350;
const VT = ['Jan', 'Mar', 'May', 'Aug', 'now'];
const F = { jan: 0.02, mar: 0.26, may: 0.5, aug: 0.74, now: 0.99 };

function validAxis(delay) {
  return timeAxis(AX_X, AX_Y, AX_W, { ticks: VT, label: 'valid time →', delay });
}

export function renderBitemporalModelingScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── recap-temporal: the single valid-time axis from last lesson ───────────── */
  if (view === 'recap-temporal') {
    const ax = validAxis(0.3); body += ax.svg;
    body += validitySpan(ax.tx(F.jan), ax.tx(F.mar), BAR_Y, { label: 'bronze', tone: 'amber', delay: 0.6, sub: '[Jan, Mar)' }).svg;
    body += validitySpan(ax.tx(F.mar), ax.tx(F.aug), BAR_Y, { label: 'silver', tone: 'slate', delay: 0.8, sub: '[Mar, Aug)' }).svg;
    body += validitySpan(ax.tx(F.aug), ax.tx(F.now), BAR_Y, { label: 'gold', tone: 'accent', delay: 1.0, sub: '[Aug, now)', open: true }).svg;
    body += cursor(ax.tx(F.may), 300, AX_Y + 6, { label: 'AS OF May → silver', tone: 'accent', delay: 1.4 });
    body += chip(VW / 2, 120, 'one axis: "what was true?"', { icon: 'clock', iconVar: '--accent', w: 280, delay: 0.3 });
    body += chip(VW / 2, 165, 'but NOT "when did we learn it?"', { icon: 'alert', iconVar: '--amber', w: 320, delay: 0.5 });
    body += caption(VW / 2, 540, 'Valid-time history answers what the value was, but a later correction rewrites it — the old belief is gone. One axis is not enough for audit.', { delay: 1.8 });
    return assemble({ slug: 'bitemporal-modeling', aria: 'A single valid-time axis cannot record belief', body, note: snap.note });
  }

  /* ── two-axes: a horizontal valid axis + a vertical transaction axis ───────── */
  if (view === 'two-axes') {
    const ax = validAxis(0.4); body += ax.svg;
    body += validitySpan(ax.tx(F.mar), ax.tx(F.aug), BAR_Y, { label: 'silver', tone: 'slate', delay: 0.8, sub: '[Mar, Aug) valid' }).svg;
    // the transaction-time axis as a vertical line with ticks + label
    const txX = 90, txTop = 150, txBot = AX_Y;
    body += `<g class="tm-fade" style="animation-delay:0.5s"><line class="tm-axis" x1="${txX}" y1="${txBot}" x2="${txX}" y2="${txTop}" marker-end="url(#tm-arrow)"/>`;
    ['Mar', 'Jun', 'now'].forEach((t, i) => {
      const ty = txBot - (txBot - txTop) * (i / 2);
      body += `<line class="tm-tick" x1="${txX - 5}" y1="${ty}" x2="${txX + 5}" y2="${ty}"/><text class="tm-tickt" x="${txX - 12}" y="${ty + 4}" text-anchor="end">${t}</text>`;
    });
    body += `<text class="tm-axist" x="${txX + 4}" y="${txTop - 10}">↑ transaction time</text></g>`;
    body += chip(VW / 2, 120, 'two independent clocks per fact', { icon: 'layers', iconVar: '--accent', w: 320, delay: 0.3 });
    body += tag(ax.tx(F.may), 250, 'valid: [Mar, Aug)', { tone: 'slate', w: 170, delay: 1.2 });
    body += tag(ax.tx(F.may), 285, 'transaction: [Mar, ∞)', { tone: 'violet', w: 200, delay: 1.4 });
    body += caption(VW / 2, 540, 'Each fact carries four timestamps: valid [from,to) — true in the world — and transaction [from,to) — held by the database. The axes run independently.', { delay: 1.7 });
    return assemble({ slug: 'bitemporal-modeling', aria: 'A valid-time axis and a transaction-time axis', body, note: snap.note });
  }

  /* ── correction: valid-from early (Mar), transaction-from late (Jun) ──────── */
  if (view === 'correction') {
    const ax = validAxis(0.4); body += ax.svg;
    // the real-world truth: gold valid from March
    body += validitySpan(ax.tx(F.mar), ax.tx(F.now), BAR_Y, { label: 'gold (true from Mar)', tone: 'green', delay: 0.8, sub: 'valid [Mar, now)', open: true, current: true }).svg;
    // the superseded belief, closed in transaction time
    body += validitySpan(ax.tx(F.mar), ax.tx(F.now), BAR_Y + 44, { label: 'silver (old belief)', tone: 'slate', delay: 1.1, sub: 'tx closed @ Jun', open: false }).svg;
    body += cursor(ax.tx(F.mar), 300, AX_Y + 6, { label: 'valid_from = Mar', tone: 'green', delay: 1.5 });
    body += chip(760, 180, 'recorded (tx_from) = Jun', { icon: 'clock', iconVar: '--violet', w: 280, delay: 1.7 });
    body += chip(300, 180, 'true (valid_from) = Mar', { icon: 'check', iconVar: '--green', w: 270, delay: 1.5 });
    body += caption(VW / 2, 540, 'A backdated correction: the gold fact was true from March but only keyed in June. The old belief is closed in transaction time, not deleted — fully auditable.', { delay: 2.0 });
    return assemble({ slug: 'bitemporal-modeling', aria: 'A backdated correction across both time axes', body, note: snap.note });
  }

  /* ── grid: valid time on x, transaction time on y, facts as cells ─────────── */
  if (view === 'grid') {
    const gx = 220, gy = 150, gw = 620, gh = 300;
    body += band(gx, gy, gw, gh, 'valid × transaction', { sub: 'every fact is a rectangular cell', delay: 0.3 });
    // axis labels around the plane
    body += `<text class="tm-axist tm-fade" x="${gx + gw / 2}" y="${gy + gh + 34}" text-anchor="middle" style="animation-delay:0.6s">valid time →</text>`;
    body += `<text class="tm-axist tm-fade" x="${gx - 22}" y="${gy + gh / 2}" text-anchor="middle" transform="rotate(-90 ${gx - 22} ${gy + gh / 2})" style="animation-delay:0.6s">↑ transaction time</text>`;
    // cells: a current fact (early-mid x, full y) + the correction (early x, high y)
    body += box(gx + 40, gy + 150, { title: 'silver', sub: 'valid Mar–Aug · tx Mar–Jun', icon: 'clock', tone: 'slate', w: 230, delay: 0.9 }).svg;
    body += box(gx + 320, gy + 30, { title: 'gold', sub: 'valid Mar–now · tx Jun–now', icon: 'target', tone: 'green', w: 240, delay: 1.2, hot: true }).svg;
    body += chip(gx + 440, gy + 150, 'early-x, high-y = backdated', { icon: 'bolt', iconVar: '--accent', w: 300, delay: 1.6 });
    body += caption(VW / 2, 540, 'A horizontal slice (fix transaction time) is a past snapshot of belief; a vertical slice (fix valid time) is the belief history of one real-world instant.', { delay: 1.9 });
    return assemble({ slug: 'bitemporal-modeling', aria: 'The bitemporal grid of valid and transaction time', body, note: snap.note });
  }

  /* ── query: two cursors cross at one cell ─────────────────────────────────── */
  if (view === 'query') {
    const ax = validAxis(0.4); body += ax.svg;
    body += validitySpan(ax.tx(F.mar), ax.tx(F.aug), BAR_Y, { label: 'silver', tone: 'slate', delay: 0.8, sub: 'tx Mar–Jun' }).svg;
    body += validitySpan(ax.tx(F.mar), ax.tx(F.now), BAR_Y + 44, { label: 'gold', tone: 'green', delay: 1.0, sub: 'tx Jun–now', open: true }).svg;
    // valid-time cursor at May
    body += cursor(ax.tx(F.may), 300, AX_Y + 6, { label: 'valid = May', tone: 'accent', delay: 1.4 });
    // transaction-time pin via chip (before June → old belief)
    body += chip(130, 200, 'transaction = April', { icon: 'clock', iconVar: '--violet', w: 240, delay: 1.6 });
    body += box(700, 150, {
      title: 'result', sub: 'the belief in force then', icon: 'search', tone: 'accent', w: 250, delay: 1.9,
      rows: [{ k: 'tier', v: 'silver' }, { k: 'because', v: 'tx<Jun' }],
    }).svg;
    body += caption(VW / 2, 540, 'AS OF valid=May, transaction=April lands before the June correction, so the query returns the OLD belief — silver. Name both coordinates and one cell answers.', { delay: 2.2 });
    return assemble({ slug: 'bitemporal-modeling', aria: 'A bitemporal query naming both coordinates', body, note: snap.note });
  }

  /* ── recap ────────────────────────────────────────────────────────────────── */
  const gx = 230, gy = 150, gw = 580, gh = 290;
  body += band(gx, gy, gw, gh, 'two periods, never overwritten', { sub: 'valid × transaction', delay: 0.3 });
  body += `<text class="tm-axist tm-fade" x="${gx + gw / 2}" y="${gy + gh + 34}" text-anchor="middle" style="animation-delay:0.6s">valid time →</text>`;
  body += `<text class="tm-axist tm-fade" x="${gx - 22}" y="${gy + gh / 2}" text-anchor="middle" transform="rotate(-90 ${gx - 22} ${gy + gh / 2})" style="animation-delay:0.6s">↑ transaction time</text>`;
  body += box(gx + 40, gy + 140, { title: 'old belief', sub: 'closed in tx, kept', icon: 'clock', tone: 'slate', w: 220, delay: 0.9 }).svg;
  body += box(gx + 300, gy + 40, { title: 'corrected fact', sub: 'early valid · late tx', icon: 'target', tone: 'green', w: 240, delay: 1.2, hot: true }).svg;
  body += chip(VW / 2, 120, 'what did we know, and when did we know it?', { icon: 'check', iconVar: '--accent', w: 400, delay: 0.3 });
  body += caption(VW / 2, 540, 'Two append-only periods per fact: fix transaction time to replay any past report, fix valid time to audit a changing belief. Nothing is ever erased.', { delay: 1.8 });
  return assemble({ slug: 'bitemporal-modeling', aria: 'Recap of the bitemporal model', body, note: snap.note });
}
