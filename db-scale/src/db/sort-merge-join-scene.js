/* sort-merge-join-scene.js — the "Sort-Merge Join" scene, in the shared
   Designed-to-Scale isometric vocabulary (rounded iso cubes & tiles, pills,
   dashed regions, routed connectors, particle rails).

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, flows, note }.

   Views: 'idea' (two unsorted inputs), 'sort' (order each side), 'merge'
   (lockstep cursors), 'presorted' (index gives sorted input), 'when'
   (trade-offs), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* The worked example every view shares:
     users  (join key id):       3 · 1 · 4 · 2      → sorted 1 · 2 · 3 · 4
     orders (order → user_id):   o1→4 · o2→2 · o3→1 · o4→2
                                  → sorted o3→1 · o2→2 · o4→2 · o1→4
   external sort of orders: two runs [2 · 4] and [1 · 2], merged back.
   merge output: 1·o3, 2·o2, 2·o4, 4·o1 (user 3 has no orders). */
const U_RAW = [3, 1, 4, 2];
const U_SORT = [1, 2, 3, 4];
const O_RAW = [['o1', 4], ['o2', 2], ['o3', 1], ['o4', 2]];
const O_SORT = [['o3', 1], ['o2', 2], ['o4', 2], ['o1', 4]];
const OUT = [[1, 'o3'], [2, 'o2'], [2, 'o4'], [4, 'o1']];

export function renderSortMergeJoinScene(snap, opts = {}) {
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
  /* a column of rows; items are [label, key]; returns the cubes */
  const column = (cx, y0, items, tone, o = {}) => items.map(([label, key], i) => row(cx, y0 + i * (o.gap || 70), label, tone, key, o));
  const usersRaw = (cx, y0, o) => column(cx, y0, U_RAW.map(id => ['id ' + id, 'ur' + id]), 'blue', o);
  const usersSorted = (cx, y0, o) => column(cx, y0, U_SORT.map(id => ['id ' + id, 'us' + id]), 'blue', o);
  const ordersRaw = (cx, y0, o) => column(cx, y0, O_RAW.map(([k, u]) => [`${k} → ${u}`, 'or' + k.slice(1)]), 'lilac', o);
  const ordersSorted = (cx, y0, o) => column(cx, y0, O_SORT.map(([k, u], i) => [`${k} → ${u}`, 'os' + i]), 'lilac', o);
  const output = (y) => {
    OUT.forEach(([id, o], i) => row(385 + i * 90, y, `${id} · ${o}`, 'green', 'm' + i, { rx: 38, h: 20 }));
    cap(520, y + 68, 'joined rows (user · order)');
  };

  /* ── IDEA: two unsorted inputs, must be ordered first ─────────────────── */
  if (view === 'idea') {
    usersRaw(200, 150);
    ordersRaw(840, 150);
    cap(200, 420, 'users · unsorted ids');
    cap(840, 420, 'orders · unsorted user_ids');
    const op = push(isoCube(520, 210, 56, 56, 'amber', { label: '⋈', sub: 'sort-merge', key: 'op' }));
    const e1 = edge([V(250, 220), V(op.verts.W.x - 6, op.verts.W.y + 10)], { arrow: true });
    const e2 = edge([V(790, 220), V(op.verts.E.x + 6, op.verts.E.y + 10)], { arrow: true });
    guides.push(e1.guide, e2.guide); railIn = e1.d;
    badges.push(pill(520, 92, 'users.id = orders.user_id', { icon: 'merge', cls: 'pill--sst' }));
    badges.push(pill(520, 400, '1 · sort both sides on the key', { icon: 'listOrdered', w: 280 }));
    badges.push(pill(520, 450, '2 · merge them in one pass', { icon: 'merge', w: 280 }));
    title(520, 520, 'neither side is ordered yet');
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── SORT: users in memory; orders by external sort (runs on disk) ────── */
  if (view === 'sort') {
    usersRaw(100, 150, { ghost: true });
    usersSorted(290, 150);
    cap(100, 420, 'users');
    cap(290, 420, 'sorted by id');
    const eu = edge([V(150, 240), V(240, 240)], { arrow: true }); guides.push(eu.guide);
    cap(195, 116, 'in memory');

    ordersRaw(500, 150, { ghost: true });
    badges.push(region(620, 150, 160, 230, '', { r: 18 }));
    title(700, 400, 'disk · sorted runs');
    row(700, 210, '2 · 4', 'rose', 'run0', { rx: 46 });
    row(700, 310, '1 · 2', 'rose', 'run1', { rx: 46 });
    ordersSorted(920, 150);
    cap(500, 420, 'orders');
    cap(920, 420, 'sorted by user_id');
    const er = edge([V(550, 220), V(650, 220)], { arrow: true, dashed: true });
    const em = edge([V(750, 260), V(870, 260)], { arrow: true });
    guides.push(er.guide, em.guide); railIn = er.d; railOut = em.d;
    cap(600, 116, 'split + sort runs');
    cap(810, 116, 'merge runs');
    badges.push(pill(520, 490, 'sort: O(n log n) · the expensive half', { icon: 'listOrdered' }));
    flows.push({ id: 'in', kind: 'write', speed: 140, size: 5 }, { id: 'out', kind: 'read', speed: 140, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── PRESORTED: both sides arrive in order through an index ────────── */
  if (view === 'presorted') {
    // users read through its primary-key index
    row(150, 120, 'PK id', 'amber', 'uidx', { rx: 46 });
    row(95, 230, '1 · 2', 'amber', 'ul0', { rx: 40, h: 18 });
    row(205, 230, '3 · 4', 'amber', 'ul1', { rx: 40, h: 18 });
    guides.push(edge([V(132, 172), V(105, 202)], { arrow: true }).guide, edge([V(168, 172), V(195, 202)], { arrow: true }).guide);
    cap(150, 300, 'users · primary-key index');
    // orders read through an index on user_id
    row(890, 120, 'idx user_id', 'amber', 'oidx', { rx: 58 });
    row(835, 230, '1 · 2', 'amber', 'ol0', { rx: 40, h: 18 });
    row(945, 230, '2 · 4', 'amber', 'ol1', { rx: 40, h: 18 });
    guides.push(edge([V(872, 176), V(845, 202)], { arrow: true }).guide, edge([V(908, 176), V(935, 202)], { arrow: true }).guide);
    cap(890, 300, 'orders · index on user_id');

    usersSorted(345, 140, { gap: 66 });
    ordersSorted(695, 140, { gap: 66 });
    const eu = edge([V(150, 262), V(230, 330), V(296, 330)], { arrow: true });
    const eo = edge([V(890, 262), V(810, 330), V(744, 330)], { arrow: true });
    guides.push(eu.guide, eo.guide); railIn = eu.d;
    push(isoCube(520, 230, 52, 48, 'green', { label: '⋈', sub: 'merge', key: 'op' }));
    badges.push(pill(520, 92, 'sort phase', { icon: 'listOrdered', cls: 'pill--sst' }));
    title(520, 470, 'already sorted · straight to merge');
    badges.push(pill(520, 520, 'merge only: one linear pass', { icon: 'bolt' }));
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── WHEN IT WINS ────────────────────────────────────────────────────── */
  if (view === 'when') {
    badges.push(region(60, 62, 560, 300, '', { r: 22 }));
    badges.push(pill(340, 92, 'range join · ON a.x < b.y', { icon: 'listOrdered', cls: 'pill--sst' }));
    column(170, 160, [['x 1', 'ax1'], ['x 3', 'ax3'], ['x 5', 'ax5']], 'blue', { gap: 64, rx: 40 });
    row(450, 200, 'b.y = 4', 'lilac', 'by', { rx: 46 });
    cap(340, 345, 'sorted a.x: every x < 4 is one prefix');
    badges.push(pill(220, 410, 'large inputs', { icon: 'check', w: 190 }));
    badges.push(pill(460, 410, 'pre-sorted data', { icon: 'check', w: 190 }));
    badges.push(pill(220, 460, 'range joins (< >)', { icon: 'check', w: 190 }));
    badges.push(pill(460, 460, 'ORDER BY on the key', { icon: 'check', w: 190 }));
    title(340, 520, 'sort-merge wins');
    badges.push(region(680, 62, 300, 300, '', { r: 22 }));
    badges.push(pill(830, 92, 'the exception', { icon: 'alert' }));
    row(780, 190, 'id 3', 'slate', 'hx0', { rx: 40, ghost: true });
    row(880, 230, 'o2 → 2', 'slate', 'hx1', { rx: 40, ghost: true });
    cap(830, 320, 'small + unsorted + equality');
    title(830, 410, 'hash join wins');
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── MERGE / RECAP: two sorted inputs, cursors, joined rows ──────────── */
  usersSorted(300, 110);
  ordersSorted(740, 110);
  cap(300, 380, 'users · sorted by id');
  cap(740, 380, 'orders · sorted by user_id');
  badges.push(pill(520, 92, view === 'recap' ? 'sort once, merge linearly' : 'two forward-only cursors', { icon: 'merge', cls: 'pill--sst' }));
  const cmp = push(isoCube(520, 196, 50, 44, 'amber', { label: '=?', sub: 'compare', key: 'cmp' }));
  const el = edge([V(350, 212), V(cmp.verts.W.x - 6, 212)], { arrow: true });
  const er = edge([V(690, 212), V(cmp.verts.E.x + 6, 212)], { arrow: true });
  const eo = edge([V(520, cmp.base[1] + 8), V(520, 436)], { arrow: true });
  guides.push(el.guide, er.guide, eo.guide); railIn = el.d; railOut = eo.d;
  cap(520, 330, 'equal → emit · else advance the smaller');
  output(474);
  flows.push({ id: 'out', kind: 'write', speed: 120, size: 5 });
  if (view === 'recap') {
    badges.push(pill(170, 560, 'O(n log n) sort', { icon: 'listOrdered' }));
    badges.push(pill(870, 560, 'O(n + m) merge', { icon: 'bolt' }));
  }
  flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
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
  <svg class="scene scene--dbms" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Sort-merge join">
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
