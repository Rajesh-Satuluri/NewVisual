/* hash-join-scene.js — the "Join Algorithms / Hash Join" scene, in the shared
   Designed-to-Scale isometric vocabulary (rounded iso cubes/tiles, pills, dashed
   regions, routed connectors with arrows, a faded grid, particle rails).

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'phases' (build ↔ probe overview), 'build', 'probe', 'memory'
   (spill), 'when' (equi vs range), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* The worked example every view shares (small enough to follow by eye):
     users  (build side):  id 1 · 2 · 3 · 4
     orders (probe side):  o1→2 · o2→4 · o3→5 · o4→1 · o5→2   (order → user_id)
   hash h(id) = id mod 3 → three buckets:  b0 {3} · b1 {1, 4} · b2 {2}
   probe result: o1, o2, o4, o5 match; o3 (user 5) lands in b2 and misses. */
const USERS = [1, 2, 3, 4];
const ORDERS = [['o1', 2], ['o2', 4], ['o3', 5], ['o4', 1], ['o5', 2]];
const BUCKETS = [[3], [1, 4], [2]];
const JOINED = [[2, 'o1'], [4, 'o2'], [1, 'o4'], [2, 'o5']];

export function renderHashJoinScene(snap, opts = {}) {
  const view = snap.view || 'phases';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;
  const flows = [];

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);
  const push = (o) => { shadows.push(o.shadow); if (o.halo) halos.push(o.halo); solids.push(o.g); return o; };
  const cap = (x, y, t, extra = '') => badges.push(`<text class="sst-cap" x="${A(x)}" y="${A(y)}" text-anchor="middle"${extra}>${esc(t)}</text>`);
  const title = (x, y, t) => badges.push(`<text class="iso-region__t" x="${A(x)}" y="${A(y)}" text-anchor="middle">${esc(t)}</text>`);
  const row = (cx, cy, label, tone, key, o = {}) => push(isoCube(cx, cy, o.rx || 44, o.h || 22, tone, { label, key, ghost: o.ghost, r: 9 }));

  /* ── WHEN: equality hashes to one bucket; a range has no bucket ───────── */
  if (view === 'when') {
    badges.push(region(70, 62, 400, 420, '', { r: 22 }));
    badges.push(region(570, 62, 400, 420, '', { r: 22 }));
    badges.push(pill(270, 100, 'ON users.id = orders.user_id', { icon: 'check', cls: 'pill--sst' }));
    badges.push(pill(770, 100, 'ON a.x < b.y', { icon: 'alert', cls: 'pill--sst' }));
    row(270, 170, 'o2 → 4', 'lilac', 'qe');
    row(770, 170, 'b.y = 7', 'lilac', 'qr');
    [0, 1, 2].forEach(i => row(170 + i * 100, 300, 'b' + i, i === 1 ? 'green' : 'slate', 'eb' + i, { rx: 40 }));
    [0, 1, 2].forEach(i => row(670 + i * 100, 300, 'b' + i, 'slate', 'rb' + i, { rx: 40 }));
    const e = edge([V(270, 214), V(270, 262)], { arrow: true }); guides.push(e.guide); railIn = e.d;
    cap(270, 392, 'h(4) = 1 → exactly one bucket');
    cap(770, 392, 'x < 7: 1, 2, 3 … live in every bucket');
    title(270, 450, 'equi-join  ✓');
    title(770, 450, 'range join  ✗');
    badges.push(pill(270, 530, 'big, unsorted, equality → hash join', { icon: 'bolt' }));
    badges.push(pill(770, 530, 'fall back: sort-merge or nested loop', { icon: 'merge' }));
    flows.push({ id: 'in', kind: 'read', speed: 120, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── MEMORY: grace hash join — partition both sides to disk ───────────── */
  if (view === 'memory') {
    USERS.forEach((id, i) => row(110, 150 + i * 70, 'id ' + id, 'blue', 'u' + id));
    cap(110, 420, 'users · build side');
    ORDERS.forEach(([o, u], i) => row(930, 120 + i * 70, `${o} → ${u}`, 'lilac', o));
    cap(930, 470, 'orders · probe side');
    // RAM: the work_mem budget, with a table that no longer fits
    badges.push(region(380, 56, 280, 150, '', { r: 20 }));
    title(520, 84, 'RAM · work_mem');
    push(isoCube(520, 128, 70, 30, 'amber', { label: 'hash table', key: 'ht', r: 10 }));
    // disk: three partition pairs, split by the same hash
    badges.push(region(330, 244, 380, 262, '', { r: 20 }));
    title(520, 496, 'disk · partitions by h(key)');
    [0, 1, 2].forEach(p => {
      const x = 410 + p * 110;
      row(x, 300, 'U·p' + p, 'blue', 'up' + p, { rx: 42 });
      row(x, 390, 'O·p' + p, 'lilac', 'op' + p, { rx: 42 });
    });
    const e = edge([V(520, 236), V(520, 268)], { arrow: true, dashed: true }); guides.push(e.guide);
    const eu = edge([V(160, 250), V(250, 290), V(360, 300)], { arrow: true, dashed: true });
    const eo = edge([V(880, 330), V(780, 380), V(680, 390)], { arrow: true, dashed: true });
    guides.push(eu.guide, eo.guide); railOut = eu.d;
    badges.push(pill(520, 560, 'partition & spill, then join pair by pair', { icon: 'file' }));
    flows.push({ id: 'out', kind: 'write', speed: 120, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── PHASES / BUILD / PROBE / RECAP: the full pipeline ──────────────── */
  const ghostUsers = view === 'probe';
  const ghostOrders = view === 'build';
  const showOut = view !== 'build';

  // build side (left)
  USERS.forEach((id, i) => row(110, 150 + i * 70, 'id ' + id, 'blue', 'u' + id, { ghost: ghostUsers }));
  cap(110, 420, 'users · build (small)');
  // probe side (right)
  ORDERS.forEach(([o, u], i) => row(930, 120 + i * 70, `${o} → ${u}`, 'lilac', o, { ghost: ghostOrders }));
  cap(930, 470, 'orders · probe (big)');
  cap(930, 488, 'order → user_id');

  // the hash table: 3 bucket heads, entries chained beneath
  badges.push(region(356, 112, 328, 262, '', { r: 20 }));
  title(520, 398, 'hash table · in memory');
  badges.push(pill(520, 84, 'h(id) = id mod 3', { icon: 'layers', cls: 'pill--sst' }));
  BUCKETS.forEach((ids, b) => {
    const x = 420 + b * 100;
    row(x, 160, 'b' + b, 'slate', 'b' + b, { rx: 40, h: 18 });
    ids.forEach((id, j) => {
      if (j) guides.push(edge([V(x, 236 + (j - 1) * 64 + 34), V(x, 236 + j * 64 - 16)], { arrow: true }).guide);
      row(x, 236 + j * 64, 'id ' + id, 'blue', 'e' + id, { rx: 32, h: 18 });
    });
    guides.push(edge([V(x, 160 + 38), V(x, 236 - 20)], { arrow: true }).guide);
  });

  // build → table
  if (view !== 'probe') {
    const e = edge([V(160, 160), V(300, 130), V(372, 150)], { arrow: true, dashed: view === 'phases' });
    guides.push(e.guide); railIn = e.d;
    cap(272, 116, 'hash → bucket');
  }
  // probe → table
  if (view !== 'build') {
    const e = edge([V(880, 130), V(740, 120), V(668, 150)], { arrow: true, dashed: view === 'phases' });
    guides.push(e.guide);
    if (view !== 'phases') railIn = e.d;
    cap(770, 106, 'look up bucket');
  }
  // joined output
  if (showOut) {
    JOINED.forEach(([id, o], i) => row(385 + i * 90, 480, `${id} · ${o}`, 'green', 'j' + i, { rx: 38, h: 20 }));
    const oe = edge([V(520, 410), V(520, 446)], { arrow: true });
    guides.push(oe.guide); railOut = oe.d;
    cap(520, 548, 'joined rows (user · order)');
  }

  if (view === 'recap') badges.push(pill(170, 560, 'O(N + M)', { icon: 'check' }));
  if (view === 'build') badges.push(pill(520, 470, 'build: every users row, once', { icon: 'database' }));
  if (view === 'probe') badges.push(pill(170, 560, 'probe rows stream, never stored', { icon: 'search' }));

  if (railIn) flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
  if (railOut) flows.push({ id: 'out', kind: 'write', speed: 130, size: 6 });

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
  <svg class="scene scene--dbms" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Hash join algorithm">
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
