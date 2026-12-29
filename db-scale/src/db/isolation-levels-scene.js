/* isolation-levels-scene.js — the "Isolation Levels" scene, in the shared
   Designed-to-Scale isometric vocabulary: rounded iso cubes/tiles with icon
   glyphs and labels, soft ground shadows, halos, pill badges, dashed logical
   regions, routed connectors with arrows, a faded iso grid, and particle rails.

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'anomalies' (the three read phenomena), 'readcommitted',
   'repeatable', 'serializable' (two-transaction schedules), 'ladder' (the four
   levels as rungs with an anomaly matrix), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* small free-standing caption */
function cap(x, y, text, cls = 'sst-cap') {
  return `<text class="${cls}" x="${A(x)}" y="${A(y)}" text-anchor="middle">${esc(text)}</text>`;
}
/* a ✓ / ✗ mark drawn as caption text */
function mark(x, y, ok, key) {
  return `<text class="iso-region__t"${key ? ` data-key="${key}"` : ''} x="${A(x)}" y="${A(y)}" text-anchor="middle" style="font-size:20px;opacity:1;fill:var(${ok ? '--green' : '--red'})">${ok ? '✓' : '✗'}</text>`;
}

export function renderIsolationLevelsScene(snap, opts = {}) {
  const view = snap.view || 'anomalies';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;
  const flows = [];

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);

  /* ── ANOMALIES: three mini-cases side by side ─────────────────────────── */
  if (view === 'anomalies') {
    // each panel plays one anomaly as three moments, left → right in time:
    // T2's reads (blue), T1's interfering action (amber), the read that lies (rose)
    const cases = [
      { x: 198, k: 'd', title: 'Dirty read', tag: 'reads uncommitted', steps: [
        { label: 'T1 write', sub: '= 250', mat: 'amber' },
        { label: 'T2 read', sub: 'sees 250', mat: 'rose' },
        { label: 'T1 abort', sub: 'back to 100', mat: 'amber' }] },
      { x: 520, k: 'n', title: 'Non-repeatable', tag: 'row changes mid-txn', steps: [
        { label: 'T2 read', sub: '= 100', mat: 'blue' },
        { label: 'T1 commit', sub: 'sets 250', mat: 'amber' },
        { label: 'T2 read', sub: '= 250', mat: 'rose' }] },
      { x: 842, k: 'p', title: 'Phantom', tag: 'range gains rows', steps: [
        { label: 'T2 count', sub: '3 rows', mat: 'blue' },
        { label: 'T1 insert', sub: '+1 row', mat: 'amber' },
        { label: 'T2 count', sub: '4 rows', mat: 'rose' }] },
    ];
    cases.forEach(c => {
      badges.push(region(c.x - 138, 96, 276, 380, '', { r: 22 }));
      badges.push(pill(c.x, 118, c.title, { icon: 'alert', w: 220, cls: 'pill--sst' }));
      const cubes = c.steps.map((st, i) => {
        const k = isoCube(c.x - 84 + i * 84, 204 + i * 78, 40, 40, st.mat, { icon: st.mat === 'amber' ? 'merge' : 'search', label: st.label, sub: st.sub, iconSize: 16, key: c.k + (i + 1) });
        shadows.push(k.shadow); solids.push(k.g);
        return k;
      });
      for (let i = 0; i < 2; i++) {
        const a = cubes[i], b = cubes[i + 1];
        const e = edge([V(a.verts.E.x - 4, a.front[1]), V(b.top[0], a.front[1]), V(b.top[0], b.verts.N.y + 2)], { arrow: true, dashed: true });
        guides.push(e.guide);
      }
      badges.push(cap(c.x, 452, c.tag, 'iso-region__t'));
    });
    badges.push(pill(VW / 2, 56, 'three transactions · three ways a read lies', { icon: 'alert' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
  }

  /* ── LADDER: four stepped rungs + anomaly matrix ──────────────────────── */
  if (view === 'ladder') {
    const rungs = [
      { label: 'Read Uncommitted', sub: 'forbids nothing', mat: 'rose',  dirty: 0, nonrep: 0, phantom: 0 },
      { label: 'Read Committed',   sub: 'no dirty reads',  mat: 'amber', dirty: 1, nonrep: 0, phantom: 0 },
      { label: 'Repeatable Read',  sub: '+ stable rows',   mat: 'blue',  dirty: 1, nonrep: 1, phantom: 0 },
      { label: 'Serializable',     sub: '+ no phantoms',   mat: 'green', dirty: 1, nonrep: 1, phantom: 1 },
    ];
    const baseX = 150, baseY = 430, stepX = 134, stepY = 86;
    // matrix column x's for the three anomalies, to the right
    const colX = [712, 802, 892];
    const colHdr = ['dirty', 'non-rep', 'phantom'];
    colX.forEach((cx, i) => badges.push(cap(cx, 92, colHdr[i], 'iso-region__t')));
    badges.push(cap(802, 70, 'FORBIDDEN?', 'iso-region__t'));

    rungs.forEach((r, i) => {
      const cx = baseX + i * stepX, cy = baseY - i * stepY;
      const c = isoCube(cx, cy, 72, 48, r.mat, { icon: 'layers', label: r.label.split(' ')[0] === 'Read' ? r.label.replace('Read ', 'R. ') : r.label, sub: r.sub, iconSize: 18, halo: i === 3 });
      shadows.push(c.shadow); if (i === 3) halos.push(c.halo); solids.push(c.g);
      // matrix row aligned to this rung's height
      const rowY = cy + 4;
      badges.push(mark(colX[0], rowY, r.dirty, 'm' + i + '0'));
      badges.push(mark(colX[1], rowY, r.nonrep, 'm' + i + '1'));
      badges.push(mark(colX[2], rowY, r.phantom, 'm' + i + '2'));
      badges.push(cap(colX[2] + 104, rowY - 4, i === 0 ? 'fastest' : i === 3 ? 'safest' : '', 'iso-region__t'));
    });
    // climbing arrow up the steps
    const e = edge([V(baseX, baseY + 70), V(baseX + 3 * stepX, baseY - 3 * stepY + 70)], { arrow: true });
    guides.push(e.guide);
    badges.push(pill(baseX + 150, baseY + 96, 'more isolation → less concurrency', { icon: 'gauge', w: 320 }));
    badges.push(region(662, 50, 300, 426, '', { r: 22 }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
  }

  /* ── two-transaction schedule views (RC / RR / Serializable) ───────────── */
  // level config: which anomalies are blocked at this rung
  const LVL = {
    readcommitted: { title: 'Read Committed', blocked: ['dirty read'], open: ['non-repeatable', 'phantom'], mat: 'amber', snap: false, serial: false },
    repeatable:    { title: 'Repeatable Read', blocked: ['dirty read', 'non-repeatable'], open: ['phantom'], mat: 'blue', snap: true, serial: false },
    serializable:  { title: 'Serializable', blocked: ['dirty read', 'non-repeatable', 'phantom'], open: [], mat: 'green', snap: true, serial: true },
  };
  if (LVL[view]) {
    const L = LVL[view];
    // two transaction lanes
    const laneY = [196, 372];
    const lanes = ['T1  (writer)', 'T2  (reader)'];
    lanes.forEach((t, i) => {
      badges.push(region(120, laneY[i] - 70, 800, 140, '', { r: 20 }));
      badges.push(pill(190, laneY[i] - 48, t, { icon: i === 0 ? 'merge' : 'search', w: 160, cls: 'pill--sst' }));
    });
    // T1: write then commit
    const w1 = isoCube(300, laneY[0], 56, 56, L.mat, { icon: 'merge', label: 'WRITE', iconSize: 20, key: 'w1' });
    const c1 = isoCube(560, laneY[0], 56, 56, L.mat, { icon: 'check', label: 'COMMIT', iconSize: 20, halo: true, key: 'c1' });
    [w1, c1].forEach(k => { shadows.push(k.shadow); solids.push(k.g); });
    halos.push(c1.halo);
    const te = edge([V(w1.verts.E.x - 4, w1.front[1]), V(c1.verts.W.x + 4, c1.front[1])], { arrow: true });
    guides.push(te.guide);
    // T2: read before commit (hidden), read after commit
    const r1 = isoCube(430, laneY[1], 56, 56, 'blue', { icon: 'search', label: 'read', iconSize: 20, key: 'r1' });
    const r2 = isoCube(690, laneY[1], 56, 56, L.snap ? 'blue' : 'rose', { icon: 'search', label: 'read', iconSize: 20, key: 'r2' });
    [r1, r2].forEach(k => { shadows.push(k.shadow); solids.push(k.g); });
    const re = edge([V(r1.verts.E.x - 4, r1.front[1]), V(r2.verts.W.x + 4, r2.front[1])], { arrow: true });
    guides.push(re.guide);
    // Serializable: T2 then writes from its stale read — a conflict the engine aborts
    if (L.serial) {
      const w2 = isoCube(830, laneY[1], 48, 50, 'rose', { icon: 'merge', label: 'write', iconSize: 18, key: 'w2' });
      shadows.push(w2.shadow); solids.push(w2.g);
      const we = edge([V(r2.verts.E.x - 4, r2.front[1]), V(w2.verts.W.x + 4, w2.front[1])], { arrow: true });
      guides.push(we.guide);
      badges.push(cap(830, A(w2.base[1] + 18), 'uses 100'));
    }
    // the "no dirty read" barrier between T1's uncommitted write and T2's early read
    const bx = (c1.top[0] + r1.top[0]) / 2;
    badges.push(cap(300, A(w1.base[1] + 18), 'bal 100 → 250'));
    badges.push(cap(560, A(c1.base[1] + 18), '250 now visible'));
    badges.push(cap(430, A(r1.base[1] + 18), 'sees 100'));
    badges.push(cap(690, A(r2.base[1] + 18), L.snap ? 'still 100 (snapshot)' : 'sees 250 (changed)'));
    // snapshot band for RR / serializable
    if (L.snap) {
      badges.push(region(372, laneY[1] - 86, 376, 24, '', { r: 10 }));
      badges.push(cap(560, laneY[1] - 70, 'FROZEN SNAPSHOT — same row reads the same', 'iso-region__t'));
    }
    if (L.serial) {
      badges.push(pill(VW / 2, 500, 'schedule ≡ some serial order · conflicts abort', { icon: 'check', w: 440 }));
    }
    // status pills: what's blocked / open
    let py = 100;
    L.blocked.forEach(b => { badges.push(pill(VW - 180, py, '✓ ' + b + ' blocked', { icon: 'check', w: 240 })); py += 40; });
    L.open.forEach(b => { badges.push(pill(VW - 180, py, '✗ ' + b + ' open', { icon: 'alert', w: 240 })); py += 40; });
    badges.push(pill(240, 92, L.title, { icon: 'gauge' }));

    // a read rail along T2's lane
    const rr = edge([V(150, laneY[1] + 36), V(900, laneY[1] + 36)], {});
    railIn = rr.d; guides.push(rr.guide);
    flows.push({ id: 'in', kind: 'read', speed: 150, size: 5 });
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── RECAP: the dial ──────────────────────────────────────────────────── */
  const levels = [
    { x: 200, label: 'Read Uncommitted', mat: 'rose',  tag: 'fastest' },
    { x: 410, label: 'Read Committed',   mat: 'amber', tag: 'default' },
    { x: 620, label: 'Repeatable Read',  mat: 'blue',  tag: 'most apps' },
    { x: 830, label: 'Serializable',     mat: 'green', tag: 'safest' },
  ];
  levels.forEach((lv, i) => {
    const cy = 300;
    const c = isoCube(lv.x, cy, 70, 52, lv.mat, { icon: 'layers', label: lv.label.replace('Read ', 'R. '), iconSize: 18, halo: i === 2 });
    shadows.push(c.shadow); if (i === 2) halos.push(c.halo); solids.push(c.g);
    badges.push(cap(lv.x, A(c.base[1] + 18), lv.tag));
    if (i < levels.length - 1) {
      const e = edge([V(c.verts.E.x - 2, c.front[1]), V(levels[i + 1].x - 72, cy + 26)], { arrow: true });
      guides.push(e.guide);
    }
  });
  badges.push(pill(VW / 2, 150, 'pick the weakest level your data can survive', { icon: 'check', w: 460 }));
  badges.push(cap(VW / 2, 180, 'correctness  ◀───────────▶  concurrency', 'iso-region__t'));
  badges.push(cap(VW / 2, 420, 'safety climbs left → right · throughput falls', 'iso-region__t'));
  return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null, flows: [], note: snap.note });
}

/* stitch the SVG together in the shared layer order */
function assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note }) {
  const VH = 600;
  // only the dashed region frames sit in the regions layer; free-standing
  // region captions go with the badges so a beat can bring them into focus
  const isFrame = b => b.startsWith('<g class="iso-region"');
  const regionBadges = badges.filter(isFrame);
  const otherBadges = badges.filter(b => !isFrame(b));
  const rails = (railIn ? `<path id="rail-in" class="rail" d="${railIn}"/>` : '')
    + (railOut ? `<path id="rail-out" class="rail" d="${railOut}"/>` : '');

  const svgStr = `
  <svg class="scene scene--isolation-levels" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Isolation levels">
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
