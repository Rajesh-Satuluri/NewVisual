/* nested-loop-join-scene.js — the "Nested Loop Join" scene, in the shared
   Designed-to-Scale isometric vocabulary. Two relations drawn as stacks of
   thin iso tiles; an outer cursor probing the inner relation (the inner loop);
   an index variant that collapses the scan into a single lookup.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note }.

   Views: 'idea', 'loops', 'indexed', 'cost', 'when', 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* The worked example every view shares:
     users  (outer):  id 1 · 2 · 3 · 4
     orders (inner):  o1→2 · o2→4 · o3→5 · o4→1 · o5→2   (order → user_id)
   matches: 1·o4, 2·o1, 2·o5, 4·o2 — found by 4 × 5 = 20 comparisons, or by
   4 index lookups of ~2 steps each (8) when orders has an index on user_id. */
const USERS = [1, 2, 3, 4];
const ORDERS = [['o1', 2], ['o2', 4], ['o3', 5], ['o4', 1], ['o5', 2]];
const JOINED = [[1, 'o4'], [2, 'o1'], [2, 'o5'], [4, 'o2']];
const isMatch = (id, j) => ORDERS[j][1] === id;

export function renderNestedLoopJoinScene(snap, opts = {}) {
  const view = snap.view || 'idea';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;
  const flows = [];

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);
  const push = (o) => { shadows.push(o.shadow); if (o.halo) halos.push(o.halo); solids.push(o.g); return o; };
  const cap = (x, y, t) => badges.push(`<text class="sst-cap" x="${A(x)}" y="${A(y)}" text-anchor="middle">${esc(t)}</text>`);
  const title = (x, y, t) => badges.push(`<text class="iso-region__t" x="${A(x)}" y="${A(y)}" text-anchor="middle">${esc(t)}</text>`);
  const row = (cx, cy, label, tone, key, o = {}) => push(isoCube(cx, cy, o.rx || 44, o.h || 22, tone, { label, key, ghost: o.ghost, r: 9 }));
  const users = (cx, y0, o = {}) => USERS.map((id, i) => row(cx, y0 + i * (o.gap || 70), 'id ' + id, 'blue', 'u' + id, o));
  const orders = (cx, y0, o = {}) => ORDERS.map(([k, u], i) => row(cx, y0 + i * (o.gap || 70), `${k} → ${u}`, 'lilac', k, o));
  const output = (y, x0 = 385) => JOINED.forEach(([id, o], i) => row(x0 + i * 90, y, `${id} · ${o}`, 'green', 'j' + i, { rx: 38, h: 20 }));
  /* a comparison matrix: one small tile per (outer row, inner probe) */
  const matrix = (x0, y0, nr, nc, key, toneOf, o = {}) => {
    const dx = o.dx || 50, dy = o.dy || 44;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++)
      push(isoTile(x0 + j * dx, y0 + i * dy, o.rx || 19, toneOf(i, j), { h: 8, key: `${key}${i}${j}` }));
  };

  /* ── IDEA: one outer row walks the entire inner table ─────────────────── */
  if (view === 'idea' || view === 'recap') {
    const U = users(200, 150);
    orders(840, 120);
    cap(200, 420, 'users · outer');
    cap(840, 470, 'orders · inner');
    // the inner loop for the current outer row: a probe to every inner row
    ORDERS.forEach(([k, u], i) => {
      const y = 120 + i * 70;
      const e = edge([V(248, 160), V(520, (160 + y) / 2 - 10), V(792, y + 6)], { arrow: true, dashed: !isMatch(1, i) });
      guides.push(e.guide); if (i === 3) railIn = e.d;
    });
    badges.push(pill(520, 92, 'for each outer row → scan every inner row', { icon: 'merge', cls: 'pill--sst' }));
    cap(520, 300, 'compare u.id = o.user_id');
    output(480);
    cap(520, 548, 'joined rows (user · order)');
    if (view === 'recap') {
      badges.push(pill(170, 560, 'any predicate · no setup', { icon: 'check' }));
      badges.push(pill(870, 560, 'big equi-join → hash / sort-merge', { icon: 'alert' }));
    }
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── LOOPS: every (outer, inner) pair is one comparison — N × M ─────── */
  if (view === 'loops') {
    users(120, 150);
    orders(920, 120);
    cap(120, 420, 'users · N = 4');
    cap(920, 470, 'orders · M = 5');
    badges.push(pill(520, 92, 'for u in users:  for o in orders:  compare', { icon: 'merge', cls: 'pill--sst' }));
    ORDERS.forEach(([k], j) => cap(420 + j * 50, 160, k));
    USERS.forEach((id, i) => cap(366, 200 + i * 44, 'id ' + id));
    matrix(420, 196, 4, 5, 'c', (i, j) => isMatch(USERS[i], j) ? 'green' : 'slate');
    title(520, 380, 'N × M comparisons');
    cap(520, 404, '4 outer × 5 inner = 20');
    badges.push(pill(520, 470, '1 million × 1 million = 1 trillion', { icon: 'alert' }));
    const e = edge([V(166, 160), V(380, 160)], { arrow: true, dashed: true }); guides.push(e.guide); railIn = e.d;
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── INDEXED: each inner scan becomes a B-tree descent ───────────────── */
  if (view === 'indexed') {
    users(120, 150);
    cap(120, 420, 'users · outer');
    orders(910, 120);
    cap(910, 470, 'orders · inner');
    row(480, 140, 'idx user_id', 'amber', 'root', { rx: 60 });
    row(400, 262, '1 · 2 · 2', 'amber', 'l0', { rx: 54, h: 20 });
    row(560, 262, '4 · 5', 'amber', 'l1', { rx: 54, h: 20 });
    guides.push(edge([V(458, 196), V(414, 230)], { arrow: true }).guide, edge([V(502, 196), V(546, 230)], { arrow: true }).guide);
    badges.push(region(320, 88, 320, 236, '', { r: 20 }));
    title(480, 344, 'index on orders.user_id');
    const e1 = edge([V(166, 160), V(300, 120), V(414, 132)], { arrow: true }); guides.push(e1.guide); railIn = e1.d;
    const e2 = edge([V(616, 270), V(760, 250), V(862, 200)], { arrow: true, dashed: true }); guides.push(e2.guide); railOut = e2.d;
    cap(740, 226, 'fetch matching rows');
    output(470, 385);
    badges.push(pill(520, 560, 'index nested loop: N × log M', { icon: 'layers' }));
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 }, { id: 'out', kind: 'read', speed: 130, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── COST: count the probes, plain vs indexed ────────────────────────── */
  if (view === 'cost') {
    badges.push(region(70, 70, 420, 360, '', { r: 22 }));
    badges.push(region(550, 70, 420, 360, '', { r: 22 }));
    badges.push(pill(280, 100, 'plain:  N × M = 20', { icon: 'alert', cls: 'pill--sst' }));
    badges.push(pill(760, 100, 'indexed:  N × log M = 8', { icon: 'check', cls: 'pill--sst' }));
    USERS.forEach((id, i) => { cap(140, 196 + i * 50, 'id ' + id); cap(650, 196 + i * 50, 'id ' + id); });
    matrix(190, 192, 4, 5, 'p', () => 'rose', { dy: 50 });
    matrix(720, 192, 4, 2, 'x', () => 'green', { dy: 50, dx: 70 });
    cap(290, 400, 'every outer row × every inner row');
    cap(755, 400, '~2 index steps per outer row');
    badges.push(pill(520, 480, 'smaller table outside = fewer probes', { icon: 'gauge' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── WHEN: brilliant small, hopeless big ─────────────────────────────── */
  badges.push(region(60, 62, 420, 400, '', { r: 22 }));
  badges.push(region(560, 62, 420, 400, '', { r: 22 }));
  badges.push(pill(270, 92, 'one user · indexed orders', { icon: 'check', cls: 'pill--sst' }));
  badges.push(pill(770, 92, 'two big tables · no index', { icon: 'alert', cls: 'pill--sst' }));
  row(150, 170, 'id 7', 'blue', 'w', { rx: 40 });
  row(320, 170, 'idx', 'amber', 'widx', { rx: 40 });
  [0, 1, 2].forEach(i => row(200 + i * 100, 300, 'o → 7', 'green', 'wo' + i, { rx: 40 }));
  guides.push(edge([V(194, 180), V(276, 180)], { arrow: true }).guide);
  const ew = edge([V(320, 214), V(320, 262)], { arrow: true }); guides.push(ew.guide); railIn = ew.d;
  cap(270, 380, 'fetch the 3 orders for this user, stop');
  title(270, 430, 'a win  ✓');
  matrix(640, 150, 6, 6, 'g', () => 'rose', { dx: 52, dy: 40, rx: 20 });
  cap(770, 400, 'every row × every row');
  title(770, 430, 'a disaster  ✗');
  badges.push(pill(770, 510, 'reach for hash or sort-merge', { icon: 'merge' }));
  flows.push({ id: 'in', kind: 'read', speed: 120, size: 5 });
  return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
}

/* stitch the SVG together in the shared layer order */
function assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note }) {
  const VH = 600;
  const regionBadges = badges.filter(b => b.includes('iso-region'));
  const otherBadges = badges.filter(b => !b.includes('iso-region'));
  const rails = (railIn ? `<path id="rail-in" class="rail" d="${railIn}"/>` : '')
    + (railOut ? `<path id="rail-out" class="rail" d="${railOut}"/>` : '');

  const svgStr = `
  <svg class="scene scene--dbms" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Nested loop join">
    ${iso3dDefs()}
    ${grid}
    <g class="ground">${halos.join('')}${shadows.join('')}</g>
    <g class="regions">${regionBadges.join('')}</g>
    ${guides.join('')}
    ${rails}
    <g class="solids">${solids.join('')}</g>
    <g class="overlays">${overlays.join('')}</g>
    <g class="badges">${otherBadges.join('')}</g>
    <g class="flow-layer"></g>
  </svg>`;

  const wrap = document.createElement('div');
  wrap.innerHTML = svgStr;
  const svg = wrap.querySelector('svg');
  return {
    svg,
    layer: svg.querySelector('.flow-layer'),
    rail: (id) => svg.querySelector('#rail-' + id),
    flows: flows || [],
    note: note || '',
  };
}
