/* graph-vs-relational-scene.js — "Graph vs Relational Traversal" on the graph
   canvas (engine/graph2d.js). The hero contrast: self-joins (a growing stack of
   the friends table) vs a traversal that walks rings of nodes; plus a cost-vs-depth
   crossover plot and the index-free-adjacency mechanism.

   Views: 'question', 'joins', 'traverse', 'crossover', 'adjacency', 'recap'. Unknown → recap. */

import { node, edge, traversal, propBox, chip, band, caption, assemble, VW, VH } from '../engine/graph2d.js';

/* a little friendship graph: Ada at center, 3 friends, then 2nd/3rd ring */
const ADA = { x: 150, y: 300 };
const R1 = [{ x: 360, y: 180 }, { x: 360, y: 300 }, { x: 360, y: 420 }];
const R2 = [{ x: 600, y: 230 }, { x: 600, y: 370 }];
const R3 = [{ x: 840, y: 300 }];

function graphBody(maxRing, hotRings) {
  let b = '';
  // edges first
  R1.forEach((f, i) => { b += edge({ ...ADA, r: 30 }, { ...f, r: 22 }, { delay: 0.4 + i * 0.08, hot: hotRings >= 1 }).svg; });
  if (maxRing >= 2) R2.forEach((f, i) => { b += edge({ ...R1[i], r: 22 }, { ...f, r: 22 }, { delay: 0.7 + i * 0.08, hot: hotRings >= 2 }).svg; b += edge({ ...R1[i + 1], r: 22 }, { ...f, r: 22 }, { delay: 0.75 + i * 0.08, hot: hotRings >= 2, curve: 24 }).svg; });
  if (maxRing >= 3) R3.forEach((f, i) => { b += edge({ ...R2[0], r: 22 }, { ...f, r: 26 }, { delay: 1.0, hot: hotRings >= 3 }).svg; b += edge({ ...R2[1], r: 22 }, { ...f, r: 26 }, { delay: 1.05, hot: hotRings >= 3 }).svg; });
  return b;
}
function graphNodes(maxRing, hotRings) {
  let b = '';
  b += node(ADA.x, ADA.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 30, delay: 0.15, hot: hotRings >= 1 }).svg;
  R1.forEach((f, i) => b += node(f.x, f.y, { tone: 'accent', r: 22, delay: 0.3 + i * 0.07, hot: hotRings >= 1 }).svg);
  if (maxRing >= 2) R2.forEach((f, i) => b += node(f.x, f.y, { tone: 'violet', r: 22, delay: 0.6 + i * 0.07, hot: hotRings >= 2 }).svg);
  if (maxRing >= 3) R3.forEach((f, i) => b += node(f.x, f.y, { tone: 'green', r: 26, delay: 0.9, hot: hotRings >= 3 }).svg);
  return b;
}

export function renderGraphVsRelationalScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── question: the two models side by side ─────────────────────────────── */
  if (view === 'question') {
    body += chip(VW / 2, 90, 'friends-of-friends-of-friends of Ada?', { icon: 'search', iconVar: '--accent', w: 380, delay: 0.3 });
    body += band(70, 150, 420, 300, 'Relational', { sub: 'friends(a_id, b_id) table', delay: 0.5 });
    body += band(550, 150, 420, 300, 'Graph', { sub: 'Person nodes, :FRIEND edges', delay: 0.6 });
    body += chip(280, 300, 'depth-3 self-join?', { icon: 'merge', iconVar: '--violet', w: 240, delay: 1.0 });
    body += chip(760, 300, 'depth-3 traversal?', { icon: 'target', iconVar: '--green', w: 240, delay: 1.1 });
    body += caption(VW / 2, 500, 'Same data, same question — the cost diverges entirely in how each model follows the relationship to depth 3.', { delay: 1.4 });
    return assemble({ slug: 'graph-vs-relational', aria: 'The same deep question in two models', body, note: snap.note });
  }

  /* ── joins: a growing stack of the friends table being self-joined ─────── */
  if (view === 'joins') {
    const labels = ['friends', '⋈ friends', '⋈ friends', '⋈ friends'];
    labels.forEach((t, i) => {
      body += band(130 + i * 60, 150 + i * 36, 420, 150, t, { sub: i === 0 ? 'base table' : `hop ${i} · set grows`, delay: 0.3 + i * 0.18 });
    });
    body += chip(760, 220, 'depth 3 → 3-way self-join', { icon: 'alert', iconVar: '--red', w: 280, delay: 1.2 });
    body += chip(760, 300, 'intermediate sets explode', { icon: 'alert', iconVar: '--amber', w: 280, delay: 1.4 });
    body += caption(VW / 2, 540, 'Each hop adds a self-join, probing the table for every frontier row; the intermediate sets balloon ring after ring.', { delay: 1.6 });
    return assemble({ slug: 'graph-vs-relational', aria: 'Self-joins stacking with depth', body, note: snap.note });
  }

  /* ── crossover: a cost-vs-depth plot ───────────────────────────────────── */
  if (view === 'crossover') {
    const ox = 170, oy = 470, w = 700, h = 330;
    body += `<line x1="${ox}" y1="${oy}" x2="${ox + w}" y2="${oy}" stroke="var(--line-2)" stroke-width="1.5"/>`;
    body += `<line x1="${ox}" y1="${oy}" x2="${ox}" y2="${oy - h}" stroke="var(--line-2)" stroke-width="1.5"/>`;
    body += caption(ox + w / 2, oy + 36, 'traversal depth →', { delay: 0.3 });
    body += `<text class="gr-cap" x="${ox - 14}" y="${oy - h / 2}" text-anchor="middle" transform="rotate(-90 ${ox - 14} ${oy - h / 2})">cost →</text>`;
    // traversal line: grows with the frontier, cheap per step
    let dl = `M${ox} ${oy - 20}`; for (let i = 1; i <= 5; i++) dl += ` L${ox + i * 130} ${oy - 20 - i * i * 3.6}`;
    body += `<path class="gr-drawn" d="${dl}" fill="none" stroke="var(--green)" stroke-width="3" style="animation-delay:.5s"/>`;
    body += chip(ox + 640, oy - 150, 'traversal — pointer/edge', { icon: 'target', iconVar: '--green', w: 240, delay: 1.3 });
    // self-join curve: same frontier, index probe + join work per row
    let dj = `M${ox} ${oy - 20}`; for (let i = 1; i <= 5; i++) dj += ` L${ox + i * 130} ${oy - 20 - i * i * 11}`;
    body += `<path class="gr-drawn" d="${dj}" fill="none" stroke="var(--red)" stroke-width="3" style="animation-delay:.8s"/>`;
    body += chip(ox + 540, oy - 285, 'self-join — probe/row', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.5 });
    body += caption(VW / 2, 560, 'One or two hops: a tie. Both grow with the frontier, but the join pays more per row, so its curve climbs far faster.', { delay: 1.8 });
    return assemble({ slug: 'graph-vs-relational', aria: 'Cost versus depth for joins and traversal', body, note: snap.note });
  }

  /* ── adjacency: one node pointing straight at its edges ────────────────── */
  if (view === 'adjacency') {
    const C = { x: 360, y: 300 };
    [{ x: 620, y: 180 }, { x: 650, y: 300 }, { x: 620, y: 420 }].forEach((f, i) => {
      body += edge({ ...C, r: 40 }, { ...f, r: 20 }, { label: ':FRIEND', tone: 'accent', delay: 0.5 + i * 0.1, hot: true }).svg;
    });
    body += node(C.x, C.y, { label: 'Person', name: 'Ada', tone: 'accent', r: 40, delay: 0.15, hot: true }).svg;
    [{ x: 620, y: 180 }, { x: 650, y: 300 }, { x: 620, y: 420 }].forEach((f, i) => body += node(f.x, f.y, { tone: 'accent', r: 20, delay: 0.35 + i * 0.1 }).svg);
    body += propBox(120, 250, { title: 'node → edge list', tone: 'accent', w: 190, delay: 1.0, rows: [{ k: 'edge[0]', v: '→ Lin' }, { k: 'edge[1]', v: '→ Bo' }, { k: 'edge[2]', v: '→ Mei' }] }).svg;
    body += chip(640, 500, 'O(1) pointer step — no index probe', { icon: 'bolt', iconVar: '--green', w: 330, delay: 1.4 });
    body += caption(VW / 2, 555, 'Index-free adjacency: a node holds direct pointers to its edges, so a hop is a dereference, not an index lookup.', { delay: 1.6 });
    return assemble({ slug: 'graph-vs-relational', aria: 'Index-free adjacency', body, note: snap.note });
  }

  /* ── traverse / recap: the graph walk ──────────────────────────────────── */
  const hot = view === 'traverse' || view === 'recap' ? 3 : 0;
  body += graphBody(3, hot);
  if (view === 'traverse' || view === 'recap') {
    body += traversal([{ cx: ADA.x, cy: ADA.y }, { cx: R1[1].x, cy: R1[1].y }, { cx: R2[0].x, cy: R2[0].y }, { cx: R3[0].x, cy: R3[0].y }], { delay: 1.1, label: 'walk rings 1 → 2 → 3' }).svg;
  }
  body += graphNodes(3, hot);
  if (view === 'recap') {
    body += chip(VW / 2, 90, 'pointer step vs index probe', { icon: 'target', iconVar: '--accent', w: 320, delay: 1.4 });
    body += caption(VW / 2, 555, 'The same question; the per-hop cost gap compounds — decided by how deep the relationships go.', { delay: 1.6 });
  } else {
    body += caption(VW / 2, 555, 'Ada → ring 1 → ring 2 → ring 3: each edge a pointer step, touching only the reachable nodes.', { delay: 1.6 });
  }
  return assemble({ slug: 'graph-vs-relational', aria: 'A three-ring traversal of a friendship graph', body, note: snap.note });
}
