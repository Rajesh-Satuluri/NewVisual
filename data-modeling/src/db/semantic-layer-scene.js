/* semantic-layer-scene.js — "Semantic / Metrics Layer" on the graph canvas
   (engine/graph2d.js). Raw tables at the bottom, a governed semantic-layer band in
   the middle, and consumers (BI, notebook, AI) at the top. In 'chaos' the consumers
   bypass the layer each with their own SQL; in 'consumers' they all pull one shared
   definition.

   Views: 'chaos', 'layer', 'definitions', 'consumers', 'governance', 'recap'.
   Unknown → recap. Edges before nodes. */

import { node, edge, propBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

/* raw tables along the bottom */
const TBL = [
  { x: 230, y: 450, label: 'orders' },
  { x: 520, y: 450, label: 'payments' },
  { x: 810, y: 450, label: 'users' },
];
/* consumers along the top */
const CON = [
  { x: 230, y: 150, label: 'BI', sub: 'dashboard', icon: 'gauge', tone: 'violet' },
  { x: 520, y: 150, label: 'Notebook', sub: 'analysis', icon: 'book', tone: 'amber' },
  { x: 810, y: 150, label: 'AI', sub: 'agent', icon: 'bolt', tone: 'green' },
];
/* the semantic layer node (center) */
const SL = { x: 520, y: 300 };

function tables(delayBase = 0.5) {
  let b = '';
  TBL.forEach((t, i) => { b += node(t.x, t.y, { label: t.label, sub: 'raw table', tone: 'slate', r: 34, delay: delayBase + i * 0.08, icon: 'database' }).svg; });
  return b;
}
function consumers(delayBase = 0.15) {
  let b = '';
  CON.forEach((c, i) => { b += node(c.x, c.y, { label: c.label, sub: c.sub, tone: c.tone, r: 32, delay: delayBase + i * 0.08, icon: c.icon }).svg; });
  return b;
}

export function renderSemanticLayerScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── chaos: consumers bypass the layer, each its own SQL to the tables ──── */
  if (view === 'chaos') {
    CON.forEach((c, i) => { body += edge({ ...c, r: 32 }, { ...TBL[i], r: 34 }, { tone: 'rose', delay: 0.5 + i * 0.1, dashed: true, curve: i === 1 ? 0 : (i === 0 ? -40 : 40) }).svg; });
    body += consumers();
    body += tables();
    body += propBox(60, 250, { title: 'BI · own SQL', tone: 'violet', w: 190, delay: 1.0, rows: [{ k: 'revenue', v: 'SUM(amount)' }] }).svg;
    body += propBox(430, 230, { title: 'Notebook · own SQL', tone: 'amber', w: 210, delay: 1.15, rows: [{ k: 'revenue', v: "…WHERE paid" }] }).svg;
    body += propBox(790, 250, { title: 'AI · own SQL', tone: 'green', w: 190, delay: 1.3, rows: [{ k: 'revenue', v: '+ refunds' }] }).svg;
    body += chip(VW / 2, 300, 'three queries → three numbers', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.5 });
    body += caption(VW / 2, 555, 'Every tool writes its own SQL against raw tables, so revenue drifts into three different numbers nobody can reconcile.', { delay: 1.7 });
    return assemble({ slug: 'semantic-layer', aria: 'Every tool writing its own SQL', body, note: snap.note });
  }

  /* ── definitions: a focused look inside the layer ──────────────────────── */
  if (view === 'definitions') {
    body += node(SL.x, SL.y, { label: 'Semantic', sub: 'layer', tone: 'accent', r: 46, delay: 0.2, icon: 'scale' }).svg;
    body += propBox(70, 130, { title: 'Entities', tone: 'accent', w: 230, delay: 0.7, rows: [{ k: 'Customer', v: '→ users' }, { k: 'Order', v: '→ orders' }] }).svg;
    body += propBox(70, 320, { title: 'Dimensions', tone: 'violet', w: 230, delay: 0.9, rows: [{ k: 'region', v: 'users.geo' }, { k: 'month', v: 'orders.ts' }] }).svg;
    body += propBox(730, 220, { title: 'Metrics', tone: 'green', w: 250, delay: 1.1, rows: [{ k: 'revenue', v: 'SUM(amount)' }, { k: 'where', v: "status='paid'" }, { k: 'active', v: 'COUNT(DISTINCT)' }] }).svg;
    body += caption(VW / 2, 555, 'Inside the layer: entities map objects to tables, dimensions are the slice-by attributes, metrics are named formulas — defined once.', { delay: 1.4 });
    return assemble({ slug: 'semantic-layer', aria: 'Entities, dimensions and metrics defined in the layer', body, note: snap.note });
  }

  /* ── layer / consumers / governance / recap: the three-tier stack ──────── */
  const pulling = view === 'consumers' || view === 'governance' || view === 'recap';
  // consumers → layer (the 'revenue' tags ride the two diagonal edges: the short
  // centre edge has no room clear of the Notebook node's sub-label)
  CON.forEach((c, i) => { body += edge({ ...c, r: 32 }, { ...SL, r: 46 }, { label: i === 1 ? '' : 'revenue', tone: 'accent', delay: 0.6 + i * 0.1, hot: pulling }).svg; });
  // layer → tables
  TBL.forEach((t, i) => { body += edge({ ...SL, r: 46 }, { ...t, r: 34 }, { tone: 'slate', delay: 0.9 + i * 0.1 }).svg; });

  body += consumers();
  body += node(SL.x, SL.y, { label: 'Semantic', sub: 'layer', tone: 'accent', r: 46, delay: 0.35, icon: 'scale', hot: pulling }).svg;
  body += tables();

  if (view === 'layer') {
    body += caption(VW / 2, 555, 'The semantic layer stands between raw tables and every consumer — nothing queries the tables directly any more.', { delay: 1.3 });
  } else if (view === 'consumers') {
    body += chip(VW / 2, 90, 'one definition → many consumers', { icon: 'check', iconVar: '--green', w: 300, delay: 1.3 });
    body += caption(VW / 2, 555, 'BI, notebook and AI all pull the same revenue definition — one source of truth, so every tool reports the same number.', { delay: 1.5 });
  } else if (view === 'governance') {
    body += propBox(60, 250, { title: 'revenue · governed', tone: 'accent', w: 210, delay: 1.2, rows: [{ k: 'version', v: 'v3' }, { k: 'owner', v: 'finance' }, { k: 'lineage', v: 'orders.amt' }] }).svg;
    body += chip(VW / 2, 90, 'versioned · lineage · reviewed', { icon: 'check', iconVar: '--accent', w: 310, delay: 1.3 });
    body += caption(VW / 2, 555, 'One governed definition: version-controlled, lineage-traced to its columns, reviewed like code — and fixed in a single place.', { delay: 1.5 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 90, 'define once · consume everywhere', { icon: 'target', iconVar: '--accent', w: 320, delay: 1.3 });
    body += caption(VW / 2, 555, 'Raw tables below, governed definitions in the middle, agreeing consumers above — "revenue" means one thing everywhere.', { delay: 1.5 });
  }
  return assemble({ slug: 'semantic-layer', aria: 'Raw tables, a semantic layer, and consumers', body, note: snap.note });
}
