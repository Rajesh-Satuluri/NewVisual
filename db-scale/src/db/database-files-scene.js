/* database-files-scene.js — the "Database Files" storage scene, in the same
   Designed-to-Scale isometric vocabulary as the other lessons: rounded iso
   cubes with icon glyphs and body labels, soft ground shadows, halos, pill
   badges, dashed logical regions, routed connectors with arrows, a faded iso
   grid, and particle rails.

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'heap' (one file = a stack of pages), 'hierarchy' (file → page →
   record), 'organization' (heap / sorted / hashed), 'segments' (data / index /
   overflow), 'growth' (append extents), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* a vertical stack of page tiles = a data file. nearest (i=0) paints last. */
function pageStack(cx, topY, rx, tone, layers, opts = {}) {
  const tiles = [];
  for (let i = layers - 1; i >= 0; i--) {
    tiles.push(isoTile(cx, topY + i * 15, rx, tone, {
      h: rx * 0.28,
      halo: opts.halo && i === 0,
      pulse: opts.pulse && (opts.pulseAll || i < (opts.pulseN || 0)),
    }));
  }
  return tiles;
}

export function renderDatabaseFilesScene(snap, opts = {}) {
  const view = snap.view || 'heap';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);

  /* ── HEAP: one data file as a tall stack of pages ─────────────────────── */
  if (view === 'heap') {
    const cx = VW / 2, topY = 150, rx = 150;
    const stack = pageStack(cx, topY, rx, 'lilac', 8, { halo: true });
    stack.forEach((t, i) => { shadows.push(t.shadow); if (i === stack.length - 1) halos.push(t.halo); solids.push(t.g); });

    badges.push(pill(cx, 112, 'users.dat', { icon: 'file', cls: 'pill--sst' }));
    const bottom = stack[0];
    badges.push(`<text class="sst-cap" x="${cx}" y="${A(bottom.base[1] + 16)}" text-anchor="middle">8 fixed-size pages · the physical home of the users table</text>`);
    badges.push(pill(cx + 300, 190, 'one file on disk', { icon: 'database' }));
    badges.push(pill(cx + 300, 242, 'a sequence of pages', { icon: 'layers' }));

    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
  }

  /* ── HIERARCHY: file → page → record, three labelled levels ───────────── */
  if (view === 'hierarchy') {
    const fileC = isoCube(210, 196, 92, 118, 'lilac', { icon: 'file', label: 'File', sub: 'users.dat', halo: true });
    shadows.push(fileC.shadow); halos.push(fileC.halo); solids.push(fileC.g);
    badges.push(pill(210, 92, 'unit of allocation', { icon: 'database' }));

    // a single page lifted out of the file
    const page = isoTile(540, 212, 108, 'blue', { h: 34, halo: true });
    shadows.push(page.shadow); halos.push(page.halo); solids.push(page.g);
    badges.push(pill(540, 118, 'Page · 4–16 KB', { icon: 'layers', cls: 'pill--sst' }));
    badges.push(pill(540, 300, 'unit of I/O', { icon: 'database' }));

    // records as a neat column of pills to the right
    const rX = 858;
    [0, 1, 2, 3].forEach(i => badges.push(pill(rX, 150 + i * 44, `record ${i + 1}`, { icon: 'listOrdered', w: 128 })));
    badges.push(pill(rX, 150 + 4 * 44 + 6, 'unit of data', { icon: 'key' }));

    // arrows: file → page → records
    const e1 = edge([V(fileC.verts.E.x - 2, fileC.front[1]), V((fileC.verts.E.x + page.verts.W.x) / 2, fileC.front[1]), V(page.verts.W.x - 6, page.verts.W.y + 8)], { arrow: true });
    guides.push(e1.guide); railIn = e1.d;
    const e2 = edge([V(page.verts.E.x - 2, page.front[1] - 6), V((page.verts.E.x + rX) / 2, 210), V(rX - 70, 196)], { arrow: true, dashed: true });
    guides.push(e2.guide); railOut = e2.d;

    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut,
      flows: [{ id: 'in', kind: 'read', speed: 150, size: 5 }, { id: 'out', kind: 'read', speed: 170, size: 5 }], note: snap.note });
  }

  /* ── ORGANIZATION: heap / sorted / hashed, three file layouts ─────────── */
  if (view === 'organization') {
    const cols = [
      { cx: 234, tone: 'blue',  title: 'Heap',   sub: 'append anywhere', cap: 'cheap writes · full scans', order: [3, 1, 4, 2] },
      { cx: 520, tone: 'green', title: 'Sorted', sub: 'ordered by key',  cap: 'binary search · costly inserts', order: [1, 2, 3, 4] },
      { cx: 806, tone: 'amber', title: 'Hashed', sub: 'bucket by hash',  cap: 'point lookups · no ranges', order: [2, 4, 1, 3] },
    ];
    cols.forEach(c => {
      const topY = 190, rx = 104;
      const stack = pageStack(c.cx, topY, rx, c.tone, 4);
      stack.forEach(t => { shadows.push(t.shadow); solids.push(t.g); });
      badges.push(pill(c.cx, 120, c.title, { icon: 'file', cls: 'pill--sst' }));
      badges.push(pill(c.cx, 162, c.sub, { w: 150 }));
      const bottom = stack[0];
      badges.push(`<text class="sst-cap" x="${c.cx}" y="${A(bottom.base[1] + 16)}" text-anchor="middle">${esc(c.cap)}</text>`);
    });
    badges.push(region(120, 96, 800, 260, '', { r: 24 }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
  }

  /* a row of page tiles laid side by side, grouped into extents of `per`
     pages, each extent wrapped in a dashed box with a caption. Tiles carry
     data-keys (`${key}${i}`) so beats can sweep them page by page. */
  function extentRow({ x0, y, n, per = 4, tone, key, ghostFrom = Infinity, newFrom = Infinity, capPrefix = 'extent', capBelow = true }) {
    const rx = 30, step = 68, out = [];
    for (let i = 0; i < n; i++) {
      const isNew = i >= newFrom;
      const t = isoTile(x0 + i * step + Math.floor(i / per) * 22, y, rx, isNew ? 'green' : tone,
        { h: 17, key: key + i, ghost: i >= ghostFrom });
      shadows.push(t.shadow); solids.push(t.g); out.push(t);
    }
    for (let e = 0; e * per < n; e++) {
      const first = out[e * per], last = out[Math.min(n, (e + 1) * per) - 1];
      const L = first.verts.W.x - 10, R = last.verts.E.x + 10;
      badges.push(region(L, y - 30, R - L, 64, '', { r: 14 }));
      if (capBelow) badges.push(`<text class="sst-cap" x="${A((L + R) / 2)}" y="${A(y + 52)}" text-anchor="middle">${esc(capPrefix)} ${e + 1} · ${per} pages</text>`);
    }
    return out;
  }

  /* ── SEGMENTS: data / index / overflow segments, each a run of extents ── */
  if (view === 'segments') {
    badges.push(pill(VW / 2, 70, 'users · one table, many segments', { icon: 'database' }));
    const X0 = 320;
    const rows = [
      { y: 160, label: 'Data segment', sub: 'the rows', icon: 'layers', tone: 'lilac', key: 'd', n: 8 },
      { y: 290, label: 'Index segment', sub: 'lookup trees', icon: 'search', tone: 'green', key: 'i', n: 4 },
      { y: 420, label: 'Overflow segment', sub: 'rows that outgrew a page', icon: 'merge', tone: 'amber', key: 'o', n: 4, ghostFrom: 2 },
    ];
    let data = null;
    rows.forEach(r => {
      badges.push(pill(170, r.y - 6, r.label, { icon: r.icon, cls: 'pill--sst', w: 176 }));
      badges.push(`<text class="sst-cap" x="170" y="${A(r.y + 24)}" text-anchor="middle">${esc(r.sub)}</text>`);
      const tiles = extentRow({ x0: X0, y: r.y, n: r.n, tone: r.tone, key: r.key, ghostFrom: r.ghostFrom });
      if (r.key === 'd') data = tiles;
    });
    // a sequential read sweeping the data segment's two extents, page by page
    const yR = data[0].top[1] - 2;
    railIn = `M${A(data[0].verts.W.x - 30)} ${A(yR)} L${A(data[data.length - 1].verts.E.x + 30)} ${A(yR)}`;
    badges.push(pill(data[data.length - 1].verts.E.x + 96, 160 - 6, 'one sequential sweep', { icon: 'bolt' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut: null,
      flows: [{ id: 'in', kind: 'read', speed: 170, size: 5, count: 2 }], note: snap.note });
  }

  /* ── GROWTH: the file appends a whole new extent at the end ───────────── */
  if (view === 'growth') {
    badges.push(pill(VW / 2, 92, 'users.dat · data segment', { icon: 'file', cls: 'pill--sst' }));
    // extents 1–2 full; extent 3 just allocated: 1 page in use, 3 pages of slack
    const tiles = extentRow({ x0: 110, y: 210, n: 12, tone: 'lilac', key: 'g', ghostFrom: 9, newFrom: 8, capBelow: false });
    [['extent 1 · full', 0], ['extent 2 · full', 4], ['extent 3 · new', 8]].forEach(([t, i]) => {
      const L = tiles[i].verts.W.x, R = tiles[i + 3].verts.E.x;
      badges.push(`<text class="sst-cap" x="${A((L + R) / 2)}" y="${A(262)}" text-anchor="middle">${t}</text>`);
    });
    const slackL = tiles[9].verts.W.x, slackR = tiles[11].verts.E.x;
    badges.push(`<text class="sst-cap" x="${A((slackL + slackR) / 2)}" y="${A(160)}" text-anchor="middle">slack: allocated, not yet used</text>`);

    // the write that triggered the growth lands in the new extent's first page
    const tgt = tiles[8];
    const e = edge([V(tgt.top[0] - 40, 120), V(tgt.top[0] - 10, 150), V(tgt.top[0], tgt.top[1] - 10)], { arrow: true, dashed: true });
    guides.push(e.guide); railOut = e.d;
    badges.push(pill(tgt.top[0] - 120, 118, 'INSERT · no free page', { icon: 'alert', cls: 'pill--sst' }));

    const py = 340;
    badges.push(pill(250, py, 'grows by extents', { icon: 'merge' }));
    badges.push(pill(470, py, 'not row-by-row', { w: 160 }));
    badges.push(pill(690, py, 'pages stay contiguous', { icon: 'check' }));
    badges.push(pill(470, py + 48, 'some slack at the tail', { icon: 'alert' }));
    // sequential read across all three extents
    railIn = `M${A(tiles[0].verts.W.x - 24)} ${A(tiles[0].top[1] - 2)} L${A(tiles[11].verts.E.x + 24)} ${A(tiles[0].top[1] - 2)}`;
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut,
      flows: [{ id: 'out', kind: 'write', speed: 130, size: 6 }, { id: 'in', kind: 'read', speed: 190, size: 5, count: 2 }], note: snap.note });
  }

  /* ── RECAP: the three units, labelled ─────────────────────────────────── */
  const fileC = isoCube(260, 210, 96, 120, 'lilac', { icon: 'file', label: 'File', sub: 'allocation', halo: true });
  shadows.push(fileC.shadow); halos.push(fileC.halo); solids.push(fileC.g);
  const page = isoTile(540, 224, 100, 'blue', { h: 32, halo: true });
  shadows.push(page.shadow); halos.push(page.halo); solids.push(page.g);
  const rec = isoCube(812, 212, 72, 78, 'amber', { icon: 'listOrdered', label: 'Record', sub: 'data', halo: true });
  shadows.push(rec.shadow); halos.push(rec.halo); solids.push(rec.g);

  badges.push(pill(260, 104, 'unit of allocation', { icon: 'database' }));
  badges.push(pill(540, 126, 'Page · unit of I/O', { icon: 'layers', cls: 'pill--sst' }));
  badges.push(pill(812, 104, 'unit of data', { icon: 'key' }));

  const a1 = edge([V(fileC.verts.E.x - 2, fileC.front[1]), V((fileC.verts.E.x + page.verts.W.x) / 2, fileC.front[1]), V(page.verts.W.x - 6, page.verts.W.y + 8)], { arrow: true });
  guides.push(a1.guide); railIn = a1.d;
  const a2 = edge([V(page.verts.E.x - 2, page.front[1] - 4), V((page.verts.E.x + rec.verts.W.x) / 2, 210), V(rec.verts.W.x - 6, rec.verts.W.y + 8)], { arrow: true });
  guides.push(a2.guide); railOut = a2.d;

  return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut,
    flows: [{ id: 'in', kind: 'read', speed: 150, size: 5 }, { id: 'out', kind: 'read', speed: 170, size: 5 }], note: snap.note });
}

/* stitch the SVG together in the shared layer order */
function assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note }) {
  const VH = 600;
  const regionBadges = badges.filter(b => b.includes('iso-region'));
  const otherBadges = badges.filter(b => !b.includes('iso-region'));
  const rails = (railIn ? `<path id="rail-in" class="rail" d="${railIn}"/>` : '')
    + (railOut ? `<path id="rail-out" class="rail" d="${railOut}"/>` : '');

  const svgStr = `
  <svg class="scene scene--database-files" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Database files on disk">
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
