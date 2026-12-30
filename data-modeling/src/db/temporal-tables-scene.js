/* temporal-tables-scene.js — "Temporal Tables" on the evolution canvas
   (engine/time2d.js). A time axis carries validity bars for each row version; an
   as-of cursor sweeps across to pick the version in force at an instant.

   Views: 'overwrite', 'periods', 'close', 'asof', 'cost', 'recap'. Unknown → recap. */

import { box, timeAxis, validitySpan, cursor, chip, band, caption, assemble, VW, VH } from '../engine/time2d.js';

/* a shared time axis for the version bars. ticks Jan..Now across the width. */
const AX_X = 120, AX_W = 820, AX_Y = 420, BAR_Y = 340;
const TICKS = ['Jan', 'Mar', 'May', 'Aug', 'now'];
// fractions along the axis for the period boundaries
const F = { jan: 0.02, mar: 0.26, may: 0.5, aug: 0.74, now: 0.99 };

function axis(delay) {
  return timeAxis(AX_X, AX_Y, AX_W, { ticks: TICKS, label: 'valid time →', delay });
}
function bars(ax, { closeGold, hotAt }) {
  // three version bars tiling one row just above the axis (a Gantt of versions)
  let s = '';
  s += validitySpan(ax.tx(F.jan), ax.tx(F.mar), BAR_Y, { label: 'bronze', tone: 'amber', delay: 0.5, sub: '[Jan, Mar)', current: hotAt === 'bronze' }).svg;
  s += validitySpan(ax.tx(F.mar), ax.tx(F.aug), BAR_Y, { label: 'silver', tone: 'slate', delay: 0.7, sub: '[Mar, Aug)', current: hotAt === 'silver' }).svg;
  if (closeGold) s += validitySpan(ax.tx(F.aug), ax.tx(F.now), BAR_Y, { label: 'gold', tone: 'accent', delay: 0.95, sub: '[Aug, now)', open: true, current: hotAt === 'gold' }).svg;
  return s;
}

/* key one <text> (found by its exact content) with a data-key, so lesson beats
   can address — and relabel — that single value as '#key' */
function keyText(svg, text, key) {
  return svg.replace(`>${text}</text>`, ` data-key="${key}">${text}</text>`);
}

export function renderTemporalTablesScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── overwrite: a plain UPDATE destroys history ────────────────────────── */
  if (view === 'overwrite') {
    body += keyText(box(400, 150, {
      title: 'customer', sub: 'plain table', icon: 'app', tone: 'slate', w: 250, delay: 0.2,
      rows: [{ k: 'id', v: '42' }, { k: 'tier', v: 'gold' }],
    }).svg, 'gold', 'tier-val');
    body += chip(205, 250, 'was bronze', { icon: 'trash', iconVar: '--red', w: 170, delay: 0.9 });
    body += chip(205, 310, 'was silver', { icon: 'trash', iconVar: '--red', w: 170, delay: 1.1 });
    body += chip(820, 250, 'UPDATE tier = gold', { icon: 'bolt', iconVar: '--amber', w: 230, delay: 1.0 });
    body += caption(VW / 2, 470, 'Each change overwrites the cell in place. After three UPDATEs only gold remains — the bronze and silver facts are gone.', { delay: 1.4 });
    body += caption(VW / 2, 515, '“What tier were they when they placed that order?” is now unanswerable.', { delay: 1.7 });
    return assemble({ slug: 'temporal-tables', aria: 'A plain UPDATE overwriting history', body, note: snap.note });
  }

  /* ── periods: three bars on a time axis ────────────────────────────────── */
  if (view === 'periods') {
    const ax = axis(0.3); body += ax.svg;
    body += bars(ax, { closeGold: true });
    body += chip(VW / 2, 110, 'one row per version, not per customer', { icon: 'layers', iconVar: '--accent', w: 340, delay: 0.3 });
    body += chip(ax.tx(F.now) - 60, 305, 'open → now', { icon: 'clock', iconVar: '--accent', w: 150, delay: 1.3 });
    body += caption(VW / 2, 540, 'Each version is a value-over-an-interval: bronze [Jan,Mar), silver [Mar,Aug), gold [Aug,now). The periods tile the axis with no gap.', { delay: 1.5 });
    return assemble({ slug: 'temporal-tables', aria: 'Three row versions as bars on a time axis', body, note: snap.note });
  }

  /* ── close: update = close current + open new ──────────────────────────── */
  if (view === 'close') {
    const ax = axis(0.3); body += ax.svg;
    body += validitySpan(ax.tx(F.jan), ax.tx(F.mar), BAR_Y, { label: 'bronze', tone: 'amber', delay: 0.5, sub: '[Jan, Mar)' }).svg;
    body += keyText(validitySpan(ax.tx(F.mar), ax.tx(F.aug), BAR_Y, { label: 'silver', tone: 'slate', delay: 0.7, sub: 'valid_to ← Aug' }).svg, 'valid_to ← Aug', 'silver-to');
    body += validitySpan(ax.tx(F.aug), ax.tx(F.now), BAR_Y, { label: 'gold', tone: 'green', delay: 1.1, sub: '[Aug, now)', open: true, current: true }).svg;
    body += cursor(ax.tx(F.aug), 300, AX_Y + 6, { label: 'change @ Aug', tone: 'green', delay: 1.4 });
    body += chip(255, 275, 'close the open period', { icon: 'check', iconVar: '--slate', w: 240, delay: 1.0 });
    body += chip(790, 232, 'insert a new open period', { icon: 'bolt', iconVar: '--green', w: 260, delay: 1.3 });
    body += caption(VW / 2, 540, 'The write is append-and-close: silver’s valid_to is set to the change instant, and a new gold row opens there. Nothing is erased.', { delay: 1.7 });
    return assemble({ slug: 'temporal-tables', aria: 'An update closing one period and opening the next', body, note: snap.note });
  }

  /* ── asof: cursor picks the version in force ───────────────────────────── */
  if (view === 'asof') {
    const ax = axis(0.3); body += ax.svg;
    body += bars(ax, { closeGold: true, hotAt: 'silver' });
    body += cursor(ax.tx(F.may), 300, AX_Y + 6, { label: 'AS OF May 10', tone: 'accent', delay: 1.1 });
    body += box(700, 120, {
      title: 'result', sub: 'one version matches', icon: 'search', tone: 'accent', w: 230, delay: 1.5,
      rows: [{ k: 'tier', v: 'silver' }, { k: 'period', v: '[Mar, Aug)' }],
    }).svg;
    body += caption(VW / 2, 540, 'Valid-time as-of — valid_from ≤ ’2024-05-10’ < valid_to: the cursor lands inside the silver bar, so exactly one version matches — silver.', { delay: 1.9 });
    return assemble({ slug: 'temporal-tables', aria: 'An as-of query resolving to the silver version', body, note: snap.note });
  }

  /* ── cost: history grows; current is a filter ──────────────────────────── */
  if (view === 'cost') {
    const ax = axis(0.3); body += ax.svg;
    body += bars(ax, { closeGold: true, hotAt: 'gold' });
    body += chip(VW / 2, 110, 'rows grow with change volume, not entity count', { icon: 'layers', iconVar: '--amber', w: 400, delay: 0.3 });
    body += chip(ax.tx(F.now) - 50, 305, 'current = valid_to IS NULL', { icon: 'target', iconVar: '--accent', w: 260, delay: 1.3 });
    body += caption(VW / 2, 540, 'Every version is kept, so “current customers” becomes a filter at the open end. Version where history is worth it; leave high-churn trivia alone.', { delay: 1.6 });
    return assemble({ slug: 'temporal-tables', aria: 'The storage and query cost of keeping history', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const ax = axis(0.3); body += ax.svg;
  body += bars(ax, { closeGold: true, hotAt: 'gold' });
  body += chip(VW / 2, 110, 'period on the row · keep every version · query as-of', { icon: 'clock', iconVar: '--accent', w: 420, delay: 0.3 });
  body += cursor(ax.tx(F.may), 300, AX_Y + 6, { label: 'any instant → one version', tone: 'violet', delay: 1.3 });
  body += caption(VW / 2, 540, 'Model time as a [valid_from, valid_to) period; history becomes a column you select on. Next: bitemporal adds a second axis — when a fact was recorded.', { delay: 1.7 });
  return assemble({ slug: 'temporal-tables', aria: 'Recap of the temporal-table model', body, note: snap.note });
}
