/* entity-resolution-scene.js — "Entity Resolution" on the graph canvas
   (engine/graph2d.js). Duplicate records of one person, grouped by a blocking key,
   scored for similarity, then merged into one canonical golden node that inherits
   the union of their edges.

   Views: 'duplicates', 'blocking', 'score', 'merge', 'golden', 'recap'.
   Unknown → recap. Edges before nodes. */

import { node, edge, propBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

/* the two primary duplicate records (used in score/merge) */
const A = { x: 300, y: 210 };
const B = { x: 300, y: 410 };
/* the canonical golden node */
const G = { x: 700, y: 310 };
/* neighbour entities the golden node connects to */
const ORDER = { x: 930, y: 150 };
const TICKET = { x: 930, y: 310 };
const LIST = { x: 930, y: 470 };

export function renderEntityResolutionScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── duplicates: three records that are really one person ──────────────── */
  if (view === 'duplicates') {
    const recs = [
      { p: { x: 250, y: 160 }, label: 'J. Smith', src: 'billing', box: [{ k: 'name', v: '"J. Smith"' }, { k: 'zip', v: '94107' }] },
      { p: { x: 250, y: 310 }, label: 'John Smith', src: 'support', box: [{ k: 'name', v: '"John Smith"' }, { k: 'zip', v: '94107' }] },
      { p: { x: 250, y: 460 }, label: 'jsmith@…', src: 'mailing', box: [{ k: 'email', v: 'jsmith@acme' }, { k: 'zip', v: '94102' }] },
    ];
    recs.forEach((r, i) => body += node(r.p.x, r.p.y, { label: r.label, sub: r.src, tone: 'violet', r: 32, delay: 0.2 + i * 0.12, icon: 'app' }).svg);
    recs.forEach((r, i) => body += propBox(400, 120 + i * 150, { title: 'source: ' + r.src, tone: 'violet', w: 200, delay: 0.7 + i * 0.12, rows: r.box }).svg);
    body += chip(760, 300, 'one real person · 3 records', { icon: 'alert', iconVar: '--amber', w: 280, delay: 1.3 });
    body += caption(VW / 2, 555, 'Three records from three systems — different spellings, a differing ZIP — but one real-world entity nothing yet links.', { delay: 1.5 });
    return assemble({ slug: 'entity-resolution', aria: 'Duplicate records of one person', body, note: snap.note });
  }

  /* ── blocking: group candidates by a cheap key ─────────────────────────── */
  if (view === 'blocking') {
    body += band(120, 130, 420, 360, 'block: last_name = "Smith"', { sub: 'only records here are compared', delay: 0.3 });
    body += node(330, 230, { label: 'J. Smith', sub: 'billing', tone: 'accent', r: 32, delay: 0.6, icon: 'app' }).svg;
    body += node(330, 390, { label: 'John Smith', sub: 'support', tone: 'accent', r: 32, delay: 0.72, icon: 'app' }).svg;
    body += node(830, 300, { label: 'A. Chen', sub: 'other block', tone: 'slate', r: 32, delay: 0.9, icon: 'app' }).svg;
    body += chip(830, 400, 'never compared', { icon: 'check', iconVar: '--slate', w: 190, delay: 1.2 });
    body += caption(VW / 2, 555, 'Blocking groups records by a cheap key — last name "Smith" — so only candidates in the same block are ever scored.', { delay: 1.4 });
    return assemble({ slug: 'entity-resolution', aria: 'Blocking candidates by last name', body, note: snap.note });
  }

  /* ── score: the pair scored against a threshold ────────────────────────── */
  if (view === 'score') {
    body += edge({ ...A, r: 32 }, { ...B, r: 32 }, { label: 'compare', tone: 'accent', delay: 0.5, hot: true }).svg;
    body += node(A.x, A.y, { label: 'J. Smith', sub: 'billing', tone: 'accent', r: 32, delay: 0.2, icon: 'app' }).svg;
    body += node(B.x, B.y, { label: 'John Smith', sub: 'support', tone: 'accent', r: 32, delay: 0.3, icon: 'app' }).svg;
    body += propBox(520, 180, { title: 'field similarity', tone: 'accent', w: 230, delay: 0.9, rows: [{ k: 'name', v: '0.88' }, { k: 'email', v: '1.00' }, { k: 'zip', v: '1.00' }] }).svg;
    body += chip(640, 360, 'score 0.94', { icon: 'gauge', iconVar: '--green', w: 160, delay: 1.2 });
    body += chip(840, 360, '≥ threshold 0.85', { icon: 'check', iconVar: '--green', w: 220, delay: 1.35 });
    body += caption(VW / 2, 555, 'Fuzzy field similarities combine to 0.94, above the 0.85 match threshold — so the pair is declared a match.', { delay: 1.5 });
    return assemble({ slug: 'entity-resolution', aria: 'Scoring a candidate pair against a threshold', body, note: snap.note });
  }

  /* ── merge: duplicates pull together into the golden node ──────────────── */
  if (view === 'merge') {
    body += edge({ ...A, r: 32 }, { ...G, r: 44 }, { label: 'merge', tone: 'green', delay: 0.6, hot: true }).svg;
    body += edge({ ...B, r: 32 }, { ...G, r: 44 }, { label: 'merge', tone: 'green', delay: 0.7, hot: true }).svg;
    body += node(A.x, A.y, { label: 'J. Smith', sub: 'retired', tone: 'slate', r: 30, delay: 0.2, icon: 'app' }).svg;
    body += node(B.x, B.y, { label: 'John Smith', sub: 'retired', tone: 'slate', r: 30, delay: 0.3, icon: 'app' }).svg;
    body += node(G.x, G.y, { label: 'Customer', name: 'John Smith', sub: 'golden record', tone: 'green', r: 44, delay: 0.9, icon: 'merge', hot: true }).svg;
    body += propBox(760, 220, { title: 'golden · best value', tone: 'green', w: 230, delay: 1.3, rows: [{ k: 'name', v: '"John Smith"' }, { k: 'email', v: 'jsmith@acme' }, { k: 'id', v: 'cust_0041' }] }).svg;
    body += caption(VW / 2, 555, 'Matching records merge into one canonical golden node — best value kept per field, provenance back to each source.', { delay: 1.6 });
    return assemble({ slug: 'entity-resolution', aria: 'Duplicates merging into a golden record', body, note: snap.note });
  }

  /* ── golden / recap: one node inheriting the union of edges ────────────── */
  body += edge({ ...G, r: 44 }, { ...ORDER, r: 30 }, { label: ':PLACED', tone: 'accent', delay: 0.6, hot: true }).svg;
  body += edge({ ...G, r: 44 }, { ...TICKET, r: 30 }, { label: ':OPENED', tone: 'violet', delay: 0.72, hot: true }).svg;
  body += edge({ ...G, r: 44 }, { ...LIST, r: 30 }, { label: ':SUBSCRIBED', tone: 'amber', delay: 0.84, hot: true }).svg;
  body += node(G.x, G.y, { label: 'Customer', name: 'John Smith', sub: 'golden record', tone: 'green', r: 44, delay: 0.3, icon: 'merge', hot: true }).svg;
  body += node(ORDER.x, ORDER.y, { label: 'Order', tone: 'accent', r: 30, delay: 0.5, icon: 'grid' }).svg;
  body += node(TICKET.x, TICKET.y, { label: 'Ticket', tone: 'violet', r: 30, delay: 0.6, icon: 'file' }).svg;
  body += node(LIST.x, LIST.y, { label: 'List', tone: 'amber', r: 30, delay: 0.7, icon: 'book' }).svg;

  if (view === 'recap') {
    body += chip(VW / 2, 90, 'block → score → merge → inherit edges', { icon: 'target', iconVar: '--accent', w: 360, delay: 1.1 });
    body += propBox(70, 300, { title: 'before → after', tone: 'green', w: 210, delay: 1.3, rows: [{ k: 'records', v: '3 → 1' }, { k: 'edges', v: 'union' }] }).svg;
    body += caption(VW / 2, 555, 'Duplicates resolve to one golden node whose edges are the union of theirs — counts become true, relationships converge.', { delay: 1.5 });
  } else {
    body += propBox(70, 300, { title: 'edges converge', tone: 'green', w: 220, delay: 1.1, rows: [{ k: 'from billing', v: ':PLACED' }, { k: 'from support', v: ':OPENED' }, { k: 'from list', v: ':SUBSCRIBED' }] }).svg;
    body += caption(VW / 2, 555, 'The golden node inherits every edge of its duplicates — :PLACED, :OPENED and :SUBSCRIBED now hang off one entity.', { delay: 1.4 });
  }
  return assemble({ slug: 'entity-resolution', aria: 'A golden node inheriting the union of its duplicates edges', body, note: snap.note });
}
