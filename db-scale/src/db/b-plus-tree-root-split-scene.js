/* b-plus-tree-root-split-scene.js — the "B+ Tree Split" scene, in the shared
   Designed-to-Scale isometric vocabulary (rounded iso cubes, soft shadows,
   halos, pill badges, dashed regions, routed arrow connectors, faded iso grid).

   Input: a view-snapshot { view, note, ... }.
   Output: { svg, layer, rail, note, flows }.

   Views: 'full-path' (every node on the insert path is full), 'leaf-split'
   (leaf splits, separator copied up), 'parent-full' (the push-up overflows the
   parent), 'internal-split' (internal node splits, middle key moves up),
   'root-split' (the root splits and a new root is born, +1 level), 'recap'. */

import { iso3dDefs, isoCube, isoTile, pill, edge, region, isoGrid, ISO } from '../engine/iso3d.js';

const { A, V } = ISO;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));

const VW = 1040;

/* a B+ tree node: an iso cube whose label is its sorted keys. Keyed by its
   label (or opts.key) so beats can address it and FLIP can follow it. */
function bnode(cx, cy, rx, mat, keys, opts = {}) {
  return isoCube(cx, cy, rx, opts.h != null ? opts.h : 40, mat, {
    r: opts.r != null ? opts.r : 9,
    label: keys != null ? keys : opts.label,
    sub: opts.sub || '',
    halo: opts.halo, pulse: opts.pulse, ghost: opts.ghost,
    iconSize: opts.iconSize,
    key: opts.key != null ? opts.key : (keys ? 'bn:' + keys : undefined),
  });
}

/* connector from a parent node's base down to a child node's top point */
function link(parent, child, opts = {}) {
  return edge([
    V(parent.base[0], parent.base[1] - 4),
    V((parent.base[0] + child.verts.N.x) / 2, (parent.base[1] + child.verts.N.y) / 2 + 6),
    V(child.verts.N.x, child.verts.N.y - 2),
  ], { arrow: true, dashed: opts.dashed, cls: opts.cls });
}

/* a short upward connector carrying a promoted key from (fromX,fromY) up to
   (toX,toY) — used for "copied up" / "moved up" separators */
function upLink(fromX, fromY, toX, toY, opts = {}) {
  return edge([
    V(fromX, fromY),
    V((fromX + toX) / 2, (fromY + toY) / 2),
    V(toX, toY),
  ], { arrow: true, dashed: opts.dashed, cls: opts.cls });
}

/* The running example (capacity 3 keys per node, fanout 4):
     root 30·60·80  →  parent 38·44·50  →  leaf 44·46·48,  insert 49.
   leaf   44·46·48·49 → 44·46 | 48·49, 48 COPIED up
   parent 38·44·48·50 → 38 | 48·50,    44 MOVED up
   root   30·44·60·80 → 30·44 | 80,    60 MOVED up into a NEW root. */

export function renderBPlusTreeRootSplitScene(snap, opts = {}) {
  const view = snap.view || 'full-path';

  const shadows = [], halos = [], solids = [], overlays = [], badges = [];
  const guides = [];
  let railIn = null, railOut = null;

  const grid = isoGrid(VW / 2, 250, 30, 20, 30);
  const push = (c) => { shadows.push(c.shadow); if (c.halo) halos.push(c.halo); solids.push(c.g); };
  const flows = [];

  /* ── FULL-PATH: every node on the insert path is full ─────────────────── */
  if (view === 'full-path') {
    const rootY = 100, midY = 236, leafY = 372;
    const root = bnode(520, rootY, 96, 'rose', '30·60·80', { h: 46, halo: true });
    const midXs = [300, 520, 740];
    const midKeys = ['10·20', '38·44·50', '65·72'];
    const mids = midXs.map((x, i) => bnode(x, midY, 74, i === 1 ? 'rose' : 'lilac', midKeys[i], { h: 42, halo: i === 1 }));
    const leafXs = [206, 332, 458, 582, 708, 834];
    const leafKeys = ['3·9', '12·25', '40·42', '44·46·48', '62·68', '73·77'];
    const hot = 3;
    const leaves = leafXs.map((x, i) => bnode(x, leafY, 56, i === hot ? 'rose' : 'green', leafKeys[i], { h: 34, halo: i === hot }));

    push(root); mids.forEach(push); leaves.forEach(push);
    mids.forEach((m, i) => { const e = link(root, m, { cls: i === 1 ? 'is-hot' : '' }); guides.push(e.guide); });
    mids.forEach((m, i) => [i * 2, i * 2 + 1].forEach(li => {
      const e = link(m, leaves[li], { cls: (i === 1 && li === hot) ? 'is-hot' : '' }); guides.push(e.guide);
    }));

    badges.push(pill(92, rootY, 'root · FULL', { icon: 'alert', cls: 'pill--sst' }));
    badges.push(pill(92, midY, 'parent · FULL', { icon: 'alert', cls: 'pill--sst' }));
    badges.push(pill(92, leafY, 'leaf · FULL', { icon: 'alert', cls: 'pill--sst' }));
    badges.push(pill(520, 458, 'insert 49 → no room anywhere on the path', { icon: 'key', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── LEAF-SPLIT: leaf becomes two, separator COPIED up ────────────────── */
  if (view === 'leaf-split') {
    const parent = bnode(520, 118, 96, 'lilac', '38·44·50', { h: 46 });
    push(parent);
    badges.push(pill(820, 118, 'parent must take 48', { icon: 'key' }));

    const left = bnode(360, 352, 74, 'green', '44·46', { h: 38 });
    const right = bnode(680, 352, 74, 'green', '48·49', { h: 38, halo: true });
    push(left); push(right);
    badges.push(pill(150, 352, 'insert 49', { icon: 'key', cls: 'pill--sst' }));

    // the copied-up separator, rising from the right leaf's first key to the parent
    const sep = pill(520, 232, '48  copied up', { icon: 'bolt', cls: 'pill--sst' });
    const eUp = upLink(right.verts.N.x, right.verts.N.y - 2, parent.base[0] + 2, parent.base[1] - 2, { cls: 'is-hot' });
    guides.push(eUp.guide);
    // parent → the two new leaves
    guides.push(link(parent, left).guide);
    guides.push(link(parent, right).guide);
    badges.push(sep);

    // sibling chain pointer between the two leaves (B+ leaves stay linked)
    const chain = edge([V(left.verts.E.x - 4, left.front[1]), V((left.verts.E.x + right.verts.W.x) / 2, left.front[1] + 6), V(right.verts.W.x + 4, right.front[1])], { arrow: true, dashed: true });
    guides.push(chain.guide);
    badges.push(`<text class="sst-cap" x="520" y="${A(left.base[1] + 20)}" text-anchor="middle">two half-full leaves, still chained — key 48 kept in the leaf</text>`);
    badges.push(pill(520, 462, 'leaf split: separator COPIED up (key stays below)', { icon: 'file', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── PARENT-FULL: the pushed-up separator overflows the parent ────────── */
  if (view === 'parent-full') {
    const node = bnode(520, 132, 140, 'rose', '38 · 44 · 50', { h: 52, halo: true, sub: 'parent · 3 of 3 slots used' });
    push(node);
    badges.push(`<text class="iso-region__t" x="520" y="${A(node.verts.N.y - 18)}" text-anchor="middle">NO FREE SLOT — THE SPLIT MUST CASCADE UP</text>`);

    // the separator, still sitting in the right leaf it came from
    const leaf = bnode(850, 352, 58, 'green', '48·49', { h: 32 });
    push(leaf);
    badges.push(pill(850, 446, 'separator 48 from the leaf split', { icon: 'key' }));
    const eUp = upLink(leaf.verts.N.x, leaf.verts.N.y - 2, node.verts.E.x - 20, node.base[1] - 10, { cls: 'is-hot' });
    guides.push(eUp.guide);

    // what the parent would have to hold, in sorted order: four keys
    const row = ['38', '44', '48', '50'];
    row.forEach((k, i) => {
      const c = bnode(404 + i * 78, 316, 32, k === '48' ? 'amber' : 'lilac', k, { h: 26, r: 7, key: 'k' + k, halo: k === '48' });
      push(c);
    });
    badges.push(`<text class="sst-cap" x="521" y="${A(392)}" text-anchor="middle">sorted, the parent needs 4 slots — a page has 3</text>`);
    badges.push(pill(470, 462, 'a split at one level can force a split at the level above', { icon: 'merge', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── INTERNAL-SPLIT: node splits, MIDDLE key MOVES up ─────────────────── */
  if (view === 'internal-split') {
    // the grandparent (the root) that receives the promoted middle key
    const gp = bnode(520, 104, 88, 'lilac', '30·60·80', { h: 42, sub: 'receives 44' });
    push(gp);

    // the overfull parent, before the split (ghosted)
    const before = bnode(170, 214, 82, 'rose', '38·44·48·50', { h: 34, ghost: true, sub: 'before · 4 keys' });
    push(before);

    // the two internal halves — middle key 44 is GONE from both
    const left = bnode(340, 348, 84, 'lilac', '38', { h: 44 });
    const right = bnode(700, 348, 84, 'lilac', '48 · 50', { h: 44 });
    push(left); push(right);

    // the promoted middle key, moving up (not copied)
    const mid = pill(520, 230, '44  moves up', { icon: 'bolt', cls: 'pill--sst' });
    const eUp = upLink(520, 300, gp.base[0], gp.base[1] - 2, { cls: 'is-hot' });
    guides.push(eUp.guide);
    guides.push(link(gp, left).guide);
    guides.push(link(gp, right).guide);
    badges.push(mid);
    badges.push(`<text class="sst-cap" x="340" y="${A(left.base[1] + 18)}" text-anchor="middle">keys &lt; 44</text>`);
    badges.push(`<text class="sst-cap" x="700" y="${A(right.base[1] + 18)}" text-anchor="middle">keys &gt; 44</text>`);
    badges.push(pill(520, 462, 'internal split: middle key MOVES up — removed from both halves', { icon: 'layers', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── ROOT-SPLIT: the root splits, a NEW root is born, height +1 ───────── */
  if (view === 'root-split') {
    // the old root, overfull once 44 arrived (ghosted: it no longer exists)
    const old = bnode(124, 86, 72, 'rose', '30·44·60·80', { h: 30, ghost: true, sub: 'old root' });
    push(old);

    // the brand-new root, minted above everything
    const newRoot = bnode(520, 74, 70, 'green', '60', { h: 40, halo: true, sub: 'new root' });
    push(newRoot);
    badges.push(pill(820, 74, 'NEW ROOT created', { icon: 'bolt', cls: 'pill--sst' }));

    // the two halves of the old root — now internal nodes
    const left = bnode(300, 196, 78, 'lilac', '30 · 44', { h: 42 });
    const right = bnode(740, 196, 78, 'lilac', '80', { h: 42 });
    push(left); push(right);
    guides.push(link(newRoot, left).guide);
    guides.push(link(newRoot, right).guide);
    badges.push(`<text class="sst-cap" x="520" y="150" text-anchor="middle">the old root, split in two — now internal nodes</text>`);

    // ghosted subtrees beneath, to imply the unchanged lower levels at equal depth
    const subXs = [206, 394, 646, 834];
    const subs = subXs.map((x, i) => bnode(x, 320, 52, 'lilac', '', { h: 30, ghost: true, key: 'sub' + i }));
    subs.forEach(push);
    [left, left, right, right].forEach((p, i) => { guides.push(link(p, subs[i], { dashed: true }).guide); });
    const leafXs = [160, 252, 348, 440, 600, 692, 788, 880];
    const leaves = leafXs.map((x, i) => bnode(x, 420, 36, 'green', '', { h: 22, ghost: true, key: 'lf' + i }));
    leaves.forEach(push);

    // a baseline: every leaf still at equal depth
    const by = A(420 + leaves[0].ry + leaves[0].bodyH + 12);
    badges.push(`<line class="iso-seam" x1="120" y1="${by}" x2="920" y2="${by}" stroke-dasharray="5 6"/>`);
    badges.push(`<text class="sst-cap" x="520" y="${by + 18}" text-anchor="middle">every leaf still at the same depth — the tree grew at the TOP</text>`);
    badges.push(pill(930, 196, 'height 3 → 4', { icon: 'layers', cls: 'pill--sst' }));
    return assemble({ grid, halos, shadows, solids, overlays, badges, guides, railIn, railOut, flows, note: snap.note });
  }

  /* ── RECAP: the three rules + a balanced tree ─────────────────────────── */
  // the tree after the cascade, drawn small: new root, its two children, leaves
  const rootY = 110, midY = 236, leafY = 356;
  const root = bnode(470, rootY, 78, 'green', '60', { h: 42 });
  const midXs = [300, 640];
  const mids = midXs.map((x, i) => bnode(x, midY, 66, 'lilac', i === 0 ? '30·44' : '80', { h: 38 }));
  const leafXs = [214, 360, 548, 724];
  const leaves = leafXs.map((x, i) => bnode(x, leafY, 50, 'green', '', { h: 30, key: 'lf' + i }));
  push(root); mids.forEach(push); leaves.forEach(push);
  mids.forEach(m => guides.push(link(root, m).guide));
  guides.push(link(mids[0], leaves[0]).guide); guides.push(link(mids[0], leaves[1]).guide);
  guides.push(link(mids[1], leaves[2]).guide); guides.push(link(mids[1], leaves[3]).guide);
  const by = A(leafY + leaves[0].ry + leaves[0].bodyH + 12);
  badges.push(`<line class="iso-seam" x1="176" y1="${by}" x2="760" y2="${by}" stroke-dasharray="5 6"/>`);
  badges.push(`<text class="sst-cap" x="468" y="${by + 18}" text-anchor="middle">all leaves equidistant from the root</text>`);

  const tags = [
    ['leaf split: COPY key up', 'file'],
    ['internal split: MOVE key up', 'layers'],
    ['root split: +1 level', 'gauge'],
    ['splits cascade only as needed', 'merge'],
  ];
  tags.forEach((t, i) => badges.push(pill(892, 108 + i * 54, t[0], { icon: t[1], w: 240 })));
  badges.push(pill(468, 54, 'B+ trees grow at the top', { icon: 'check', cls: 'pill--sst' }));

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
  <svg class="scene scene--b-plus-tree-root-split" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMin meet" role="img" aria-label="B+ Tree cascading split and root split">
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
