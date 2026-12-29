/* crash-recovery-scene.js — the "Crash Recovery" scene, in the shared
   Designed-to-Scale isometric vocabulary: rounded iso cubes/tiles with icon
   glyphs and labels, soft ground shadows, halos, pill badges, dashed logical
   regions, routed connectors with arrows, a faded iso grid, and particle rails.

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'crash' (torn files + intact log), 'aries' (the three passes),
   'analyze' (scan forward), 'redo' (replay forward), 'undo' (walk backward),
   'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* a row of heap pages; `state` per page: 'ok' | 'stale' | 'dirty' */
function heapRow(cx, cy, n, gap, states) {
  const start = cx - (n - 1) * gap / 2;
  const out = [];
  for (let i = 0; i < n; i++) {
    const st = states[i] || 'ok';
    const mat = st === 'stale' ? 'slate' : st === 'dirty' ? 'rose' : 'green';
    out.push({ tile: isoTile(start + i * gap, cy, 30, mat, { halo: st === 'dirty', key: 'h' + i }), x: start + i * gap, st });
  }
  return out;
}

export function renderCrashRecoveryScene(snap, opts = {}) {
  const view = snap.view || 'aries';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);

  /* shared geometry: a WAL slab low-centre, a heap-page row above it */
  const HEAP_CX = 540, HEAP_CY = 212, HEAP_GAP = 92;
  const WAL_CX = 540, WAL_CY = 430, WAL_RX = 150;

  /* ── ARIES: three labelled phase cubes, the log feeding them ───────────── */
  if (view === 'aries') {
    badges.push(region(300, 92, 460, 150, '', { r: 22 }));
    badges.push(pill(530, 104, 'ARIES  ·  three passes over the WAL', { icon: 'merge', w: 320 }));
    const phases = [
      { cx: 400, mat: 'blue',  icon: 'search', label: 'Analyze', sub: 'who & what' },
      { cx: 530, mat: 'amber', icon: 'bolt',   label: 'Redo',    sub: 'repeat history' },
      { cx: 660, mat: 'rose',  icon: 'trash',  label: 'Undo',    sub: 'roll back' },
    ];
    const cubes = phases.map(p => isoCube(p.cx, 150, 52, 52, p.mat, { icon: p.icon, label: p.label, sub: p.sub, iconSize: 20 }));
    cubes.forEach((c, i) => {
      shadows.push(c.shadow); solids.push(c.g);
      if (i < cubes.length - 1) {
        const e = edge([V(cubes[i].verts.E.x - 2, cubes[i].front[1]), V(cubes[i + 1].verts.W.x + 2, cubes[i + 1].front[1])], { arrow: true });
        guides.push(e.guide);
      }
    });
    // the WAL + last checkpoint below, feeding the passes
    const wal = isoCube(WAL_CX, WAL_CY, WAL_RX, 40, 'amber', { icon: 'listOrdered', label: 'Write-Ahead Log', sub: 'the one surviving truth', iconSize: 20 });
    shadows.push(wal.shadow); solids.push(wal.g);
    const ck = isoTile(WAL_CX - WAL_RX + 34, WAL_CY - 2, 24, 'green', { halo: true, key: 'ck' });
    shadows.push(ck.shadow); halos.push(ck.halo); solids.push(ck.g);
    badges.push(pill(WAL_CX - WAL_RX + 34, WAL_CY + 60, 'last checkpoint', { icon: 'target', cls: 'pill--sst' }));
    const up = edge([V(WAL_CX, wal.verts.N.y - 2), V(WAL_CX, 230)], { arrow: true, dashed: true });
    guides.push(up.guide); railIn = up.d;
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut: null,
      flows: [{ id: 'in', kind: 'read', speed: 150, size: 5 }], note: snap.note });
  }

  /* ── all other views draw the heap row + WAL slab ──────────────────────── */
  const states = view === 'crash'
    ? ['ok', 'stale', 'dirty', 'stale']
    : view === 'redo'
      ? ['ok', 'dirty', 'dirty', 'dirty']       // after replay: matches crash instant
      : view === 'undo' || view === 'recap'
        ? ['ok', 'ok', 'ok', 'ok']              // losers erased, winners kept
        : ['ok', 'stale', 'dirty', 'stale'];    // analyze = same torn files as crash

  const pages = heapRow(HEAP_CX, HEAP_CY, 4, HEAP_GAP, states);
  pages.forEach(p => { shadows.push(p.tile.shadow); if (p.st === 'dirty') halos.push(p.tile.halo); solids.push(p.tile.g); });
  badges.push(pill(HEAP_CX, HEAP_CY - 66, 'heap pages  ·  on disk', { icon: 'file', cls: 'pill--sst' }));

  // page names above each tile (the space below is kept free for beat tags)
  pages.forEach((p, i) => badges.push(`<text class="sst-cap" x="${A(p.x)}" y="${A(p.tile.verts.N.y - 8)}" text-anchor="middle">P${i + 1}</text>`));

  /* the WAL itself, record by record, from the last checkpoint:
     T1 and T2 commit (winners); T3 and T4 never do (losers). Undo appends
     one compensation record (CLR) per reversed change. */
  const LOG_Y = 424, LOG_X0 = 342, LOG_STEP = 66;
  const recs = [
    { cap: 'CKPT', tone: 'blue' },
    { cap: 'T1→P1' }, { cap: 'T2→P2' }, { cap: 'T1 ✓', tone: 'green' },
    { cap: 'T3→P3' }, { cap: 'T2 ✓', tone: 'green' }, { cap: 'T4→P4' },
  ];
  if (view === 'undo') recs.push({ cap: 'CLR T4', tone: 'rose' }, { cap: 'CLR T3', tone: 'rose' });
  const logR = LOG_X0 + (recs.length - 1) * LOG_STEP + 40;
  badges.push(region(LOG_X0 - 40, LOG_Y - 40, logR - LOG_X0 + 40, 122, '', { r: 18 }));
  badges.push(pill(540, LOG_Y + 82, view === 'crash' ? 'Write-Ahead Log · intact' : 'Write-Ahead Log', { icon: 'listOrdered', cls: 'pill--sst' }));
  const tiles = recs.map((r, i) => {
    const t = isoTile(LOG_X0 + i * LOG_STEP, LOG_Y, 26, r.tone || 'amber', { h: 12, key: 'r' + i });
    shadows.push(t.shadow); solids.push(t.g);
    badges.push(`<text class="sst-cap" x="${A(LOG_X0 + i * LOG_STEP)}" y="${A(t.base[1] + 17)}" text-anchor="middle">${esc(r.cap)}</text>`);
    return t;
  });
  const BOT = 556;

  if (view === 'crash') {
    // RAM held the buffer pool; the power cut takes it, the disk keeps a torn mix
    const pool = isoCube(190, 196, 64, 60, 'blue', { icon: 'layers', label: 'Buffer pool', sub: 'RAM', iconSize: 20 });
    shadows.push(pool.shadow); solids.push(pool.g);
    badges.push(pill(190, 104, 'POWER LOST', { icon: 'alert', cls: 'pill--sst' }));
    badges.push(`<text class="sst-cap" x="${HEAP_CX}" y="${A(HEAP_CY + 74)}" text-anchor="middle">stale · committed-but-not-flushed · uncommitted-but-flushed</text>`);
    badges.push(region(HEAP_CX - 230, HEAP_CY - 48, 460, 158, '', { r: 20 }));
    badges.push(`<text class="iso-region__t" x="${HEAP_CX}" y="${A(HEAP_CY + 96)}" text-anchor="middle">TORN STATE — TRUST NOTHING HERE</text>`);
    badges.push(pill(WAL_CX, BOT, 'the log is complete & ordered', { icon: 'check', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
  }

  if (view === 'analyze') {
    // scan forward from the checkpoint along the log
    const yS = tiles[0].top[1] - 22;
    const e = edge([V(tiles[0].top[0], yS), V(tiles[tiles.length - 1].top[0] + 20, yS)], { arrow: true });
    guides.push(e.guide); railIn = e.d;
    badges.push(pill(WAL_CX, BOT, 'scan forward from checkpoint', { icon: 'search', cls: 'pill--sst' }));
    badges.push(pill(206, 150, 'txn table: T3, T4 running', { icon: 'merge', w: 232 }));
    badges.push(pill(206, 202, 'dirty pages: P1–P4', { icon: 'alert', w: 232 }));
    badges.push(`<text class="sst-cap" x="${HEAP_CX}" y="${A(HEAP_CY + 74)}" text-anchor="middle">no writes yet — just reading the log</text>`);
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut: null,
      flows: [{ id: 'in', kind: 'read', speed: 150, size: 5 }], note: snap.note });
  }

  if (view === 'redo') {
    // replay log → heap, forward (upward) arrow
    const e = edge([V(WAL_CX, LOG_Y - 46), V(HEAP_CX, HEAP_CY + 88)], { arrow: true });
    guides.push(e.guide); railOut = e.d;
    badges.push(pill(860, 150, 'repeat history →', { icon: 'bolt', cls: 'pill--sst' }));
    badges.push(`<text class="sst-cap" x="${HEAP_CX}" y="${A(HEAP_CY + 74)}" text-anchor="middle">every change replayed — page LSN skips what's already there</text>`);
    badges.push(pill(WAL_CX, BOT, 'heap now = crash instant', { icon: 'check', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut,
      flows: [{ id: 'out', kind: 'write', speed: 140, size: 6 }], note: snap.note });
  }

  if (view === 'undo') {
    // walk backward: heap ← log, reversing the losers
    const e = edge([V(HEAP_CX, HEAP_CY + 88), V(WAL_CX, LOG_Y - 46)], { arrow: true });
    guides.push(e.guide); railOut = e.d;
    badges.push(pill(860, 150, '← walk backward', { icon: 'trash', cls: 'pill--sst' }));
    badges.push(`<text class="sst-cap" x="${HEAP_CX}" y="${A(HEAP_CY + 74)}" text-anchor="middle">2 unfinished txns reversed — winners untouched</text>`);
    badges.push(pill(WAL_CX, BOT, 'each undo logged as a CLR', { icon: 'listOrdered', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut,
      flows: [{ id: 'out', kind: 'write', speed: 140, size: 6 }], note: snap.note });
  }

  // recap: clean heap, guarantee pills
  badges.push(`<text class="sst-cap" x="${HEAP_CX}" y="${A(HEAP_CY + 74)}" text-anchor="middle">exactly the committed work — nothing more, nothing less</text>`);
  const tags = ['committed present', 'uncommitted gone', 'crash-safe recovery'];
  tags.forEach((t, i) => badges.push(pill(860, 140 + i * 54, t, { icon: 'check', w: 196 })));
  badges.push(pill(WAL_CX, BOT, 'durability + atomicity restored', { icon: 'check', cls: 'pill--sst' }));
  return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
}

/* stitch the SVG together in the shared layer order */
function assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note }) {
  const VH = 600;
  const regionBadges = badges.filter(b => b.includes('iso-region'));
  const otherBadges = badges.filter(b => !b.includes('iso-region'));
  const rails = (railIn ? `<path id="rail-in" class="rail" d="${railIn}"/>` : '')
    + (railOut ? `<path id="rail-out" class="rail" d="${railOut}"/>` : '');

  const svgStr = `
  <svg class="scene scene--crash-recovery" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Crash recovery with ARIES">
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
