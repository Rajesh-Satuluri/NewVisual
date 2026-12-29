/* wal-scene.js — the "Write-Ahead Log (WAL)" scene, in the shared
   Designed-to-Scale isometric vocabulary: rounded iso cubes/slabs with icon
   glyphs and labels, soft ground shadows, halos, pill badges, dashed logical
   regions, routed connectors with arrows, a faded iso grid, and particle rails.

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'risk' (a page torn in place), 'wal' (log before heap), 'order' (the
   write-ahead ordering), 'replay' (recovery by replay), 'tradeoff', 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;
const LOGX = 500, LOGY = 300, LOGRX = 150;

/* a jagged red crack down the front face of a cube — a torn page */
function fault(cube) {
  const a = cube.verts.S, b = cube.verts.Sb;
  const n = 5, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const jitter = (i > 0 && i < n) ? (i % 2 ? 15 : -15) : 0;
    const x = a.x + (b.x - a.x) * t + jitter;
    const y = a.y + (b.y - a.y) * t;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `<polyline points="${pts.join(' ')}" fill="none" stroke="#e5484d" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}

export function renderWalScene(snap, opts = {}) {
  const view = snap.view || 'wal';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;
  const flows = [];

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);

  /* a row of small log-record tiles (keys r1…), each captioned underneath */
  const recRow = (x0, y, step, recs) => recs.map((r, i) => {
    const t = isoTile(x0 + i * step, y, 26, r.tone || 'amber', { h: 12, key: r.key, ghost: r.ghost });
    shadows.push(t.shadow); solids.push(t.g);
    if (r.cap) badges.push(`<text class="sst-cap" x="${A(x0 + i * step)}" y="${A(t.base[1] + 17)}" text-anchor="middle">${esc(r.cap)}</text>`);
    return t;
  });

  /* ── TRADE-OFF: one commit, two writes — a sequential log lane and a
     random data-file lane, with the cost / payoff summarised underneath ── */
  if (view === 'tradeoff') {
    const writer = isoCube(130, 250, 54, 62, 'blue', { icon: 'app', label: 'Writer', sub: 'commit', iconSize: 24 });
    shadows.push(writer.shadow); solids.push(writer.g);

    badges.push(pill(566, 96, 'WAL · small sequential appends', { icon: 'listOrdered', cls: 'pill--sst' }));
    const wl = [0, 1, 2, 3, 4, 5, 6].map(i => ({ key: 'w' + i, tone: 'amber', ghost: i > 4 }));
    const wTiles = recRow(380, 160, 62, wl);
    badges.push(`<text class="sst-cap" x="${A(wTiles[6].verts.E.x + 14)}" y="${A(166)}" text-anchor="start">→ end</text>`);

    badges.push(pill(566, 262, 'data file · large random page writes', { icon: 'file', cls: 'pill--sst' }));
    const dirty = new Set([2, 7, 9]);
    const dTiles = [];
    for (let i = 0; i < 12; i++) {
      const row = Math.floor(i / 6), col = i % 6;
      const t = isoTile(380 + col * 62 + row * 31, 326 + row * 56, 26, dirty.has(i) ? 'rose' : 'lilac', { h: 12, key: 'd' + i });
      shadows.push(t.shadow); solids.push(t.g); dTiles.push(t);
    }
    badges.push(`<text class="sst-cap" x="566" y="${A(432)}" text-anchor="middle">dirty pages (rose) wait in RAM, flushed later in a batch</text>`);

    const eLog = edge([V(writer.verts.E.x - 2, writer.front[1] - 10), V(300, 168), V(wTiles[0].verts.W.x - 8, wTiles[0].top[1] + 4)], { arrow: true });
    const ePage = edge([V(writer.verts.E.x - 2, writer.front[1] + 10), V(300, 330), V(dTiles[0].verts.W.x - 8, dTiles[0].top[1] + 4)], { arrow: true, dashed: true });
    guides.push(eLog.guide, ePage.guide);

    [['− every change written twice', 486], ['− fsync wait on every commit', 532]].forEach(([t, y]) => badges.push(pill(286, y, t, { icon: 'alert', w: 276 })));
    [['+ log writes: sequential, cheap', 486], ['+ page writes: deferred, batched', 532]].forEach(([t, y]) => badges.push(pill(760, y, t, { icon: 'check', w: 276 })));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: eLog.d, railOut: null,
      flows: [{ id: 'in', kind: 'write', speed: 150, size: 5 }], note: snap.note });
  }

  /* ── RISK: one page overwritten in place, sector by sector; a crash
     halfway leaves it torn — part new bytes, part old ─────────────────── */
  if (view === 'risk') {
    const writer = isoCube(160, 250, 54, 62, 'blue', { icon: 'app', label: 'Writer', sub: 'UPDATE', iconSize: 24 });
    shadows.push(writer.shadow); solids.push(writer.g);
    const page = isoCube(520, 214, 104, 96, 'lilac', { icon: 'file', label: 'Data page', sub: '8 KB · in place', iconSize: 26 });
    shadows.push(page.shadow); solids.push(page.g);
    overlays.push(fault(page));
    badges.push(region(340, 100, 360, 478, '', { r: 22 }));
    badges.push(pill(520, 124, 'overwrite in place', { icon: 'file', cls: 'pill--sst' }));
    badges.push(`<text class="sst-cap" x="520" y="${A(page.base[1] + 18)}" text-anchor="middle">part new, part old — unrecoverable</text>`);
    // the same page as the disk sees it: four sectors, written one at a time
    badges.push(`<text class="sst-cap" x="520" y="${A(424)}" text-anchor="middle">on disk: the page spans 4 sectors</text>`);
    ['new', 'new', 'old', 'old'].map((st, i) => {
      const t = isoTile(406 + i * 76, 468, 32, st === 'new' ? 'amber' : 'slate', { h: 14, key: 's' + i });
      shadows.push(t.shadow); solids.push(t.g);
      badges.push(`<text class="sst-cap" x="${A(406 + i * 76)}" y="${A(t.base[1] + 17)}" text-anchor="middle">${st}</text>`);
      return t;
    });
    badges.push(`<text class="iso-region__t" x="520" y="562" text-anchor="middle">CRASH MID-WRITE · TORN PAGE · NO TRACE</text>`);
    const e = edge([V(writer.verts.E.x - 2, writer.front[1]), V(300, 240), V(page.verts.W.x - 6, page.verts.W.y + 8)], { arrow: true });
    guides.push(e.guide);
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: e.d, railOut: null,
      flows: [{ id: 'in', kind: 'write', speed: 150, size: 6 }], note: snap.note });
  }

  /* ── ORDER: RAM above the line (writer + buffered page), disk below (WAL +
     the page's home on disk). Log reaches disk first; only then the page. ── */
  if (view === 'order') {
    const writer = isoCube(150, 150, 54, 62, 'blue', { icon: 'app', label: 'Writer', sub: 'change', iconSize: 24 });
    const buf = isoCube(420, 150, 70, 54, 'rose', { icon: 'file', label: 'Buffer page', sub: 'p42 · dirty', iconSize: 20 });
    const log = isoCube(440, 392, 130, 40, 'amber', { icon: 'listOrdered', label: 'WAL', sub: 'on disk', iconSize: 22, halo: true });
    const dpg = isoCube(820, 352, 66, 56, 'lilac', { icon: 'file', label: 'Data page', sub: 'p42 · on disk', iconSize: 20 });
    [writer, buf, log, dpg].forEach(c => { shadows.push(c.shadow); if (c.halo) halos.push(c.halo); solids.push(c.g); });

    badges.push(`<line class="band-rule" x1="40" y1="282" x2="${VW - 40}" y2="282"/>
      <text class="band-label" x="46" y="272">in RAM ↑</text>
      <text class="band-label" x="46" y="300">on disk ↓</text>`);

    const eBuf = edge([V(writer.verts.E.x - 2, writer.front[1]), V(buf.verts.W.x - 6, buf.verts.W.y + 10)], { arrow: true });
    const eLog = edge([V(writer.front[0] + 10, writer.base[1] - 4), V(writer.front[0] + 30, 330), V(log.verts.W.x - 6, log.verts.W.y + 6)], { arrow: true });
    const ePage = edge([V(buf.verts.E.x - 2, buf.front[1]), V(700, 214), V(dpg.verts.N.x - 6, dpg.verts.N.y - 4)], { arrow: true, dashed: true });
    guides.push(eBuf.guide, eLog.guide, ePage.guide);
    badges.push(pill(440, 540, '1 · log → disk (fsync)', { icon: 'check', w: 208 }));
    badges.push(pill(820, 486, '2 · page may flush', { icon: 'file', w: 196 }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: eLog.d, railOut: ePage.d,
      flows: [{ id: 'in', kind: 'write', speed: 150, size: 6 }, { id: 'out', kind: 'flush', speed: 130, size: 6 }], note: snap.note });
  }

  /* ── all remaining views: the log + the heap pages ────────────────────── */
  const hasWriter = (view === 'wal');
  const logHalo = (view !== 'replay');

  let writer = null;
  if (hasWriter) {
    writer = isoCube(150, 250, 54, 62, 'blue', { icon: 'app', label: 'Writer', sub: 'change', iconSize: 24 });
    shadows.push(writer.shadow); solids.push(writer.g);
  }

  const log = isoCube(LOGX, LOGY, LOGRX, 40, 'amber', {
    icon: 'listOrdered', label: 'WAL', sub: 'append-only log', iconSize: 22, halo: logHalo,
  });
  shadows.push(log.shadow); if (logHalo) halos.push(log.halo); solids.push(log.g);

  const pg1 = isoCube(810, 222, 70, 56, 'lilac', { icon: 'file', label: 'Page', sub: 'heap', iconSize: 20, key: 'p1' });
  const pg2 = isoCube(832, 340, 70, 56, 'lilac', { icon: 'file', label: 'Page', sub: 'heap', iconSize: 20, key: 'p2' });
  [pg1, pg2].forEach(p => { shadows.push(p.shadow); solids.push(p.g); });

  if (view !== 'replay') badges.push(pill(LOGX, 168, 'LSN grows →', { icon: 'listOrdered', cls: 'pill--sst' }));

  if (view === 'wal') {
    const e = edge([
      V(writer.verts.E.x - 2, writer.front[1]),
      V((writer.verts.E.x + log.verts.W.x) / 2, (writer.front[1] + log.front[1]) / 2),
      V(log.verts.W.x - 6, log.verts.W.y + 6),
    ], { arrow: true });
    guides.push(e.guide); railIn = e.d;
    flows.push({ id: 'in', kind: 'write', speed: 150, size: 6 });
    badges.push(pill(190, 150, 'page 42 · off 16 · old → new', { icon: 'file' }));
    // the records inside the log: LSN 1 is this change; 2 and 3 are still to come
    recRow(420, 478, 80, [
      { key: 'r1', cap: 'LSN 1' }, { key: 'r2', cap: 'LSN 2', ghost: true }, { key: 'r3', cap: 'LSN 3', ghost: true },
    ]);
    badges.push(`<text class="sst-cap" x="820" y="${A(pg2.base[1] + 18)}" text-anchor="middle">heap not yet touched</text>`);
  }

  else if (view === 'replay') {
    overlays.push(fault(pg1)); overlays.push(fault(pg2));
    const e = edge([
      V(log.verts.E.x - 2, log.front[1]),
      V((log.verts.E.x + pg1.verts.W.x) / 2, log.front[1] - 10),
      V(pg1.verts.W.x - 6, pg1.verts.W.y + 6),
    ], { arrow: true });
    guides.push(e.guide); railIn = e.d;
    flows.push({ id: 'in', kind: 'read', speed: 170, size: 5 });
    badges.push(pill(LOGX, 168, 'replay LSN 1 → end', { icon: 'listOrdered', cls: 'pill--sst' }));
    // the log's records: 1–6 reached disk before the crash; 7 was never fsynced
    recRow(308, 478, 64, [1, 2, 3, 4, 5, 6, 7].map(n => ({ key: 'r' + n, cap: 'LSN ' + n, ghost: n === 7 })));
    badges.push(`<text class="sst-cap" x="820" y="${A(pg2.base[1] + 18)}" text-anchor="middle">torn pages rebuilt from log</text>`);
  }

  else if (view === 'recap') {
    const e = edge([V(log.verts.W.x + 10, log.verts.W.y + 4), V(log.verts.E.x - 10, log.verts.E.y + 4)], { arrow: true });
    guides.push(e.guide); railIn = e.d;
    flows.push({ id: 'in', kind: 'write', speed: 160, size: 5 });
    const tags = ['durable', 'fast recovery', 'ships to replicas'];
    tags.forEach((t, i) => badges.push(pill(300 + i * 200, 480, t, { icon: 'check', w: 180 })));
    badges.push(`<text class="sst-cap" x="820" y="${A(pg2.base[1] + 18)}" text-anchor="middle">pages are just a cache of the log</text>`);
  }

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
  <svg class="scene scene--wal" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Write-ahead log and recovery">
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
