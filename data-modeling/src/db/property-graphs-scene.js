/* property-graphs-scene.js — "Property Graphs" on the graph canvas
   (engine/graph2d.js). Three nodes (Ada, Lin, a course) joined by typed edges;
   property boxes hang off nodes and edges; the traverse view walks the graph.

   Input: a view-snapshot { view, note }.
   Views: 'nodes', 'labels', 'edges', 'traverse', 'when', 'recap'. Unknown → recap.
   Edges are emitted BEFORE nodes so nodes sit on top of the lines. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW } from '../engine/graph2d.js';

/* fixed positions for the little social graph */
const ADA = { x: 250, y: 300 };
const LIN = { x: 560, y: 220 };
const CRS = { x: 820, y: 360 };

/* give the n-th `<g class="CLS"` group in an svg string a data-key, so lesson
   beats can address one line / row / item as '#key' */
function keyed(svg, cls, keys) {
  let i = 0;
  return svg.replace(new RegExp(`<g class="${cls}"[^>]*>`, 'g'), m => { const k = keys[i++]; return k ? m.replace(/>$/, ` data-key="${k}">`) : m; });
}

export function renderPropertyGraphsScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── when: a comparison band, no graph ─────────────────────────────────── */
  if (view === 'when') {
    body += band(70, 150, 420, 250, 'Graphs win', { sub: 'deep · variable-length relationships', delay: 0.2 });
    body += band(550, 150, 420, 250, 'Relational wins', { sub: 'bulk · set-oriented aggregates', delay: 0.35 });
    [['friends of friends of friends', 0], ['fraud rings & shared devices', 1], ['shortest path / routing', 2], ['recommendations', 3]].forEach(([t, i]) =>
      body += chip(280, 205 + i * 46, t, { icon: 'target', iconVar: '--green', w: 360, delay: 0.6 + i * 0.1 }));
    [['SUM(revenue) by region', 0], ['count rows this quarter', 1], ['scan + group a billion rows', 2], ['columnar analytics', 3]].forEach(([t, i]) =>
      body += chip(760, 205 + i * 46, t, { icon: 'gauge', iconVar: '--violet', w: 360, delay: 0.75 + i * 0.1 }));
    body += caption(VW / 2, 440, 'Reach for a graph when the questions are about connectedness — not when they are about totals over huge sets.', { delay: 1.4 });
    return assemble({ slug: 'property-graphs', aria: 'When graphs win versus relational', body, note: snap.note });
  }

  /* ── the graph itself (nodes / labels / edges / traverse / recap) ───────── */
  const hotTrav = view === 'traverse';
  // EDGES first (under the nodes)
  const eKnows = { label: view === 'nodes' ? ':KNOWS' : ':KNOWS', tone: 'accent', delay: 0.5, hot: hotTrav };
  body += keyed(edge({ ...ADA, r: 36 }, { ...LIN, r: 36 }, { label: ':KNOWS', tone: 'accent', delay: 0.55, hot: hotTrav }).svg, 'gr-fade', ['e-knows']);
  body += keyed(edge({ ...LIN, r: 36 }, { ...CRS, r: 40 }, { label: ':ENROLLED_IN', tone: 'violet', delay: 0.7, hot: hotTrav }).svg, 'gr-fade', ['e-lin-crs']);
  body += keyed(edge({ ...ADA, r: 36 }, { ...CRS, r: 40 }, { label: ':ENROLLED_IN', tone: 'violet', delay: 0.85, curve: -70, hot: false, dashed: view === 'traverse' }).svg, 'gr-fade', ['e-ada-crs']);

  // traversal route (under nodes, over edges)
  if (view === 'traverse') {
    body += traversal([{ cx: ADA.x, cy: ADA.y }, { cx: LIN.x, cy: LIN.y }, { cx: CRS.x, cy: CRS.y }], { delay: 1.0, label: '(ada)-[:KNOWS]->()-[:ENROLLED_IN]->(c)' }).svg;
  }

  // NODES on top
  body += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 36, delay: 0.15, icon: 'app', hot: hotTrav }).svg;
  body += node(LIN.x, LIN.y, { label: 'Person', name: 'Lin', tone: 'accent', r: 36, delay: 0.25, icon: 'app', hot: hotTrav }).svg;
  body += node(CRS.x, CRS.y, { label: 'Course', name: 'Graphs 101', tone: 'green', r: 40, delay: 0.35, icon: 'book', hot: hotTrav }).svg;

  if (view === 'labels') {
    body += propBox(150, 365, { title: ':Person', tone: 'accent', w: 180, delay: 1.0, rows: [{ k: 'name', v: '"Ada"' }, { k: 'since', v: '2019' }] }).svg.replace('<g class="gr-fade"', '<g class="gr-fade" data-key="p-person"');
    body += propBox(760, 430, { title: ':Course', tone: 'green', w: 180, delay: 1.15, rows: [{ k: 'code', v: '"G101"' }, { k: 'credits', v: '4' }] }).svg.replace('<g class="gr-fade"', '<g class="gr-fade" data-key="p-course"');
    body += caption(VW / 2, 540, 'A node carries a label (its type) and a schema-free bag of key/value properties.', { delay: 1.4 });
  } else if (view === 'edges') {
    body += propBox(360, 150, { title: ':KNOWS', tone: 'accent', w: 160, delay: 1.0, rows: [{ k: 'since', v: '2021' }] }).svg.replace('<g class="gr-fade"', '<g class="gr-fade" data-key="p-knows"');
    body += propBox(690, 250, { title: ':ENROLLED_IN', tone: 'violet', w: 180, delay: 1.15, rows: [{ k: 'grade', v: '"A"' }] }).svg.replace('<g class="gr-fade"', '<g class="gr-fade" data-key="p-enrolled"');
    body += caption(VW / 2, 540, 'Edges are typed, directed records with their own properties — the relationship as first-class data.', { delay: 1.4 });
  } else if (view === 'traverse') {
    body += caption(VW / 2, 540, 'Start at Ada, walk :KNOWS to Lin, then :ENROLLED_IN to the course — each hop a constant-time pointer step.', { delay: 1.6 });
  } else if (view === 'recap') {
    body += chip(VW / 2, 120, 'nodes + typed edges + properties, queried by traversal', { icon: 'target', iconVar: '--accent', w: 420, delay: 1.1 });
    body += caption(VW / 2, 540, 'Entities as nodes, connections as typed property-bearing edges — walk the edges instead of joining tables.', { delay: 1.4 });
  } else {
    body += caption(VW / 2, 540, 'Nodes are entities, edges are relationships — both real objects you can point at and traverse.', { delay: 1.2 });
  }
  return assemble({ slug: 'property-graphs', aria: 'A small property graph of people and a course', body, note: snap.note });
}
