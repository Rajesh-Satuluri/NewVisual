/* slotted-pages-scene.js — the "Slotted Pages" layout scene, in the same
   Designed-to-Scale isometric vocabulary as the other lessons: a page drawn as
   a dashed region with four zones (header · slot directory · free space ·
   records), record and slot chips as small rounded iso tiles, pill labels,
   dashed logical bands, routed connectors with arrows, a faded iso grid and
   particle rails.

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'problem' (byte-offset holes), 'layout' (the four zones),
   'indirection' (row id → slot → record), 'delete' (free a slot),
   'compact' (slide records, rewrite offsets), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* page frame geometry (axis-aligned, like the dbms disk regions) */
const PX0 = 182, PX1 = 884, PY0 = 150, PY1 = 388;
const SLOT_Y = 206;     // slot directory band baseline
const REC_Y = 322;      // record band baseline

/* a record chip = a flat rounded iso slab sized by its byte length, its name
   written on it (so beats can address it as '#r3', and the label dims and
   brightens with its slab) */
function recChip(cx, cy, rx, mat, opts = {}) {
  return isoCube(cx, cy, rx, rx * 0.42, mat, {
    r: Math.min(11, rx * 0.2), label: opts.label, sub: opts.sub,
    halo: opts.halo, pulse: opts.pulse, ghost: opts.ghost, key: opts.key,
  });
}

export function renderSlottedPagesScene(snap, opts = {}) {
  const view = snap.view || 'layout';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;
  const push = (c) => { shadows.push(c.shadow); if (c.halo) halos.push(c.halo); solids.push(c.g); };

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);

  /* ── the page outline + header, shared by every "page" view ───────────── */
  const pageFrame = () => {
    badges.push(region(PX0, PY0, PX1 - PX0, PY1 - PY0, '', { r: 20 }));
    badges.push(pill((PX0 + PX1) / 2, PY0 - 4, 'one page · 8 KB', { icon: 'file', cls: 'pill--sst' }));
    // header column on the far left
    push(recChip(PX0 + 52, (PY0 + PY1) / 2, 34, 'slate', { label: 'HDR', key: 'hdr' }));
  };

  /* ── PROBLEM: records by raw offset, a hole after a delete ────────────── */
  if (view === 'problem') {
    pageFrame();
    // variable-length records packed left→right, each named by its byte offset;
    // the one at byte 106 was deleted and left a 128-byte hole
    const defs = [
      { rx: 46, id: 'r0', off: 0 },
      { rx: 64, id: 'hole', off: 106, hole: true },
      { rx: 34, id: 'r2', off: 248 },
      { rx: 56, id: 'r3', off: 330 },
    ];
    let x = PX0 + 150;
    const at = {};
    defs.forEach(d => {
      const cx = x + d.rx;
      at[d.id] = cx;
      push(d.hole
        ? recChip(cx, REC_Y, d.rx, 'rose', { label: 'hole', ghost: true, key: 'hole' })
        : recChip(cx, REC_Y, d.rx, 'lilac', { label: d.id, key: d.id }));
      badges.push(`<text class="sst-cap" x="${A(cx)}" y="${A(REC_Y + d.rx * 0.92 + 18)}" text-anchor="middle">${d.hole ? '128 B free' : '@ byte ' + d.off}</text>`);
      x += d.rx * 2 + 14;
    });
    // the next insert: bigger than the hole
    push(recChip(at.hole, 226, 80, 'amber', { label: 'new', sub: '160 B', key: 'new' }));
    // an outside pointer that remembers a raw byte offset
    badges.push(pill(780, 226, 'row → byte 330', { icon: 'key' }));
    const e = edge([V(780, 242), V(780, 268), V(at.r3, 286)], { arrow: true, dashed: true });
    guides.push(e.guide);
    badges.push(`<text class="iso-region__t" x="${A((PX0 + PX1) / 2)}" y="${A(PY1 + 34)}" text-anchor="middle">ADDRESS BY BYTE OFFSET → RECORDS CAN NEVER MOVE</text>`);
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn: null, railOut: null,
      flows: [], note: snap.note });
  }

  /* ── the four-zone slotted page (layout / indirection / delete / compact / recap) ── */
  pageFrame();

  // slot directory: small chips growing right from just after the header.
  // Slot numbers never change: a freed slot stays in place (and can be reused).
  const slotDefs = ['s0', 's1', 's2', 's3', 's4'];
  if (view === 'layout') slotDefs.push('s5');
  const freedSlot = (view === 'delete' || view === 'compact') ? 2 : -1;
  let sx = PX0 + 118;
  const slots = slotDefs.map((id, i) => {
    const cx = sx + 22;
    const freed = (freedSlot === i);
    const next = (view === 'layout' && id === 's5');
    push(isoCube(cx, SLOT_Y, 22, 10, freed ? 'rose' : next ? 'amber' : 'blue', { r: 4, label: id, key: id, ghost: next }));
    sx += 56;
    return { cx, cy: SLOT_Y, id, freed };
  });
  const slotRight = sx;
  badges.push(pill(PX0 + 210, PY0 + 24, 'slot directory  →', { icon: 'listOrdered' }));

  // records: variable-length chips growing LEFT from the right edge
  const recWidths = view === 'compact'
    ? [{ rx: 46, id: 'r0' }, { rx: 36, id: 'r1' }, { rx: 56, id: 'r3' }, { rx: 40, id: 'r4' }]
    : view === 'delete'
      ? [{ rx: 46, id: 'r0' }, { rx: 36, id: 'r1' }, { rx: 50, id: 'hole', hole: true }, { rx: 56, id: 'r3' }, { rx: 40, id: 'r4' }]
      : [{ rx: 46, id: 'r0' }, { rx: 36, id: 'r1' }, { rx: 50, id: 'r2' }, { rx: 56, id: 'r3' }, { rx: 40, id: 'r4' }];
  if (view === 'layout') recWidths.push({ rx: 34, id: 'r5', next: true });
  let rx = PX1 - 22;
  const recs = recWidths.map((d) => {
    const cx = rx - d.rx;
    if (d.hole) {
      push(recChip(cx, REC_Y, d.rx, 'rose', { label: 'dead', ghost: true, key: 'hole' }));
    } else {
      const hot = (view === 'indirection' && d.id === 'r2');
      push(recChip(cx, REC_Y, d.rx, hot || d.next ? 'amber' : 'lilac', { halo: hot, label: d.id, key: d.id, ghost: d.next }));
    }
    rx -= d.rx * 2 + 14;
    return { cx, cy: REC_Y, id: d.id, rx: d.rx, hole: d.hole };
  });
  const recLeft = rx;
  badges.push(pill(PX1 - 150, PY1 - 22, '←  records', { icon: 'database', cls: 'pill--sst' }));

  // free space: the page's bytes run along the slot row, then on along the
  // record row, so the unused gap is the rest of the slot row after the last
  // slot plus the start of the record row before the first record
  // (a region outline plus a pill name, so a beat can light the name up)
  const fr1L = slotRight + 6, fr1R = PX1 - 22;
  if (fr1R > fr1L + 120) {
    badges.push(region(fr1L, SLOT_Y - 28, fr1R - fr1L, 58, '', { r: 14 }));
    badges.push(pill((fr1L + fr1R) / 2, SLOT_Y + 1, 'free space', { cls: 'pill--free' }));
  }
  const fr2L = PX0 + 106, fr2R = recLeft + 6;
  if (fr2R > fr2L + 120) {
    badges.push(region(fr2L, REC_Y - 34, fr2R - fr2L, 70, '', { r: 14 }));
    badges.push(pill((fr2L + fr2R) / 2, REC_Y + 1, 'free space', { cls: 'pill--free' }));
  }

  /* ── view-specific overlays ───────────────────────────────────────────── */
  if (view === 'layout') {
    badges.push(pill((PX0 + PX1) / 2, PY1 + 40, 'next insert: one more slot + one more record — the ends meet when full', { icon: 'layers' }));
  }

  if (view === 'indirection') {
    // row id → slot 2 → record r2
    const slot = slots[2], rec = recs.find(r => r.id === 'r2');
    const idPill = pill(PX0 + 40, PY1 + 44, 'row id = (page, slot 2)', { icon: 'key' });
    badges.push(idPill);
    // arrow: id pill → slot 2
    const e1 = edge([V(PX0 + 120, PY1 + 44), V(slot.cx - 30, PY1 + 20), V(slot.cx, slot.cy + 14)], { arrow: true });
    guides.push(e1.guide); railIn = e1.d;
    // arrow: slot 2 → record r2
    if (rec) {
      const e2 = edge([V(slot.cx, slot.cy + 14), V((slot.cx + rec.cx) / 2, (SLOT_Y + REC_Y) / 2), V(rec.cx, rec.cy - rec.rx * 0.5 - 4)], { arrow: true, dashed: true });
      guides.push(e2.guide); railOut = e2.d;
      badges.push(`<text class="sst-cap" x="${A((slot.cx + rec.cx) / 2 + 24)}" y="${A((SLOT_Y + REC_Y) / 2)}" text-anchor="middle">offset + length</text>`);
    }
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut,
      flows: [{ id: 'in', kind: 'read', speed: 150, size: 5 }, { id: 'out', kind: 'read', speed: 150, size: 5 }], note: snap.note });
  }

  if (view === 'delete') {
    badges.push(pill((PX0 + PX1) / 2, PY1 + 40, 'slot 2 freed · bytes left as a hole · other ids unchanged', { icon: 'trash' }));
  }

  if (view === 'compact') {
    badges.push(pill((PX0 + PX1) / 2, PY1 + 40, 'records slid together · slot offsets rewritten · slot #s unchanged', { icon: 'merge' }));
    // a small write rail from the slot directory into the record area
    const e = edge([V(slots[0].cx, SLOT_Y + 14), V((slots[0].cx + recLeft) / 2, (SLOT_Y + REC_Y) / 2), V(recLeft + 20, REC_Y - 26)], { arrow: true, dashed: true });
    guides.push(e.guide); railOut = e.d;
  }

  if (view === 'recap') {
    const tags = [
      ['header', 'file'], ['slot directory', 'listOrdered'],
      ['free space', 'grid'], ['records', 'database'],
    ];
    tags.forEach(([t, ic], i) => badges.push(pill((PX0 + PX1) / 2 - 240 + i * 162, PY1 + 44, t, { icon: ic, w: 150 })));
  }

  const flows = railOut ? [{ id: 'out', kind: 'write', speed: 130, size: 6 }] : [];
  return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
}

/* stitch the SVG together in the shared layer order */
function assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note }) {
  const VH = 600;
  // only the dashed region outlines sit in the (always-dimmed) regions layer;
  // region-style titles stay with the badges so a beat can bring them into focus
  const isRegion = b => b.includes('class="iso-region"');
  const regionBadges = badges.filter(isRegion);
  const otherBadges = badges.filter(b => !isRegion(b));
  const rails = (railIn ? `<path id="rail-in" class="rail" d="${railIn}"/>` : '')
    + (railOut ? `<path id="rail-out" class="rail" d="${railOut}"/>` : '');

  const svgStr = `
  <svg class="scene scene--slotted-pages" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Slotted page layout">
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
