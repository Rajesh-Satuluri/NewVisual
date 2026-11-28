/* inmon-vs-kimball-scene.js — "Inmon vs Kimball" on the evolution canvas
   (engine/time2d.js). Two warehouse philosophies: a central normalized EDW that
   feeds derived marts (top-down) versus conformed dimensional marts tied by a bus
   matrix (bottom-up), with their trade-offs and a hybrid.

   Views: 'question', 'inmon', 'kimball', 'compare', 'hybrid', 'recap'. Unknown → recap. */

import { box, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

function sources(x, delay) {
  let s = '';
  const defs = [
    { title: 'orders', tone: 'slate', sub: 'OLTP' },
    { title: 'customers', tone: 'slate', sub: 'CRM' },
    { title: 'shipments', tone: 'slate', sub: 'logistics' },
  ];
  defs.forEach((d, i) => {
    s += box(x, 130 + i * 120, { title: d.title, sub: d.sub, icon: 'app', tone: d.tone, w: 150, delay: delay + i * 0.1 }).svg;
  });
  return s;
}

export function renderInmonVsKimballScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── question: the two philosophies side by side ───────────────────────── */
  if (view === 'question') {
    body += band(70, 150, 420, 240, 'Inmon', { sub: 'top-down · integrate the enterprise first', delay: 0.3 });
    body += band(550, 150, 420, 240, 'Kimball', { sub: 'bottom-up · build the business marts first', delay: 0.5 });
    body += chip(280, 250, 'central normalized EDW', { icon: 'database', iconVar: '--accent', w: 260, delay: 0.9 });
    body += chip(280, 320, 'then derive data marts', { icon: 'layers', iconVar: '--violet', w: 240, delay: 1.1 });
    body += chip(760, 250, 'conformed dimensional marts', { icon: 'grid', iconVar: '--amber', w: 290, delay: 1.1 });
    body += chip(760, 320, 'warehouse = their union', { icon: 'merge', iconVar: '--green', w: 250, delay: 1.3 });
    body += chip(VW / 2, 110, 'where does the integrated model live?', { icon: 'target', iconVar: '--accent', w: 340, delay: 0.2 });
    body += caption(VW / 2, 450, 'Both want one integrated analytical model from many sources. They disagree on the order of build: the enterprise core first, or the business marts first.', { delay: 1.6 });
    return assemble({ slug: 'inmon-vs-kimball', aria: 'Inmon and Kimball philosophies side by side', body, note: snap.note });
  }

  /* ── inmon: top-down — sources → central EDW → derived marts ────────────── */
  if (view === 'inmon') {
    body += sources(70, 0.2);
    const edw = box(360, 200, {
      title: 'Enterprise DW', sub: '3NF · single source of truth', icon: 'database', tone: 'accent', w: 230, badge: '3NF', delay: 0.7,
      rows: [{ k: 'integrated', v: 'non-redundant' }, { k: 'normalized', v: 'one home' }],
    });
    body += edw.svg;
    [130, 250, 370].forEach((y, i) => {
      body += connector({ x: 220, y: y + 30 }, { x: 360, y: 270 }, { tone: 'slate', delay: 1.0 + i * 0.1 }).svg;
    });
    const marts = [
      { title: 'finance mart', tone: 'violet' }, { title: 'marketing mart', tone: 'green' }, { title: 'ops mart', tone: 'amber' },
    ];
    marts.forEach((m, i) => {
      body += box(760, 130 + i * 120, { title: m.title, sub: 'star · derived', icon: 'grid', tone: m.tone, w: 190, delay: 1.5 + i * 0.12 }).svg;
      body += connector({ x: 590, y: 270 }, { x: 760, y: 160 + i * 120 }, { tone: 'accent', hot: true, delay: 1.8 + i * 0.12 }).svg;
    });
    body += caption(VW / 2, 560, 'Top-down: every source integrates into one normalized enterprise warehouse, and the dimensional marts are derived downstream — consistent by construction.', { delay: 2.2 });
    return assemble({ slug: 'inmon-vs-kimball', aria: 'Inmon top-down: sources integrate into a central warehouse feeding marts', body, note: snap.note });
  }

  /* ── kimball: bottom-up — marts first, tied by a bus matrix ─────────────── */
  if (view === 'kimball') {
    body += sources(70, 0.2);
    const marts = [
      { title: 'sales mart', tone: 'violet' }, { title: 'inventory mart', tone: 'amber' },
    ];
    marts.forEach((m, i) => {
      body += box(330, 150 + i * 150, { title: m.title, sub: 'star schema', icon: 'grid', tone: m.tone, w: 210, delay: 0.7 + i * 0.15,
        rows: [{ k: 'fact', v: 'measures' }, { k: 'dims', v: 'conformed' }] }).svg;
      body += connector({ x: 220, y: 180 + i * 90 }, { x: 330, y: 200 + i * 150 }, { tone: 'slate', delay: 1.1 + i * 0.1 }).svg;
    });
    const bus = box(680, 220, { title: 'bus matrix', sub: 'conformed dimensions', icon: 'merge', tone: 'green', w: 220, badge: 'shared', badgeTone: 'green', delay: 1.4,
      rows: [{ k: 'customer', v: 'one def' }, { k: 'date', v: 'one def' }, { k: 'product', v: 'one def' }] });
    body += bus.svg;
    [0, 1].forEach((i) => {
      body += connector({ x: 540, y: 200 + i * 150 }, { x: 680, y: 270 }, { tone: 'green', hot: true, delay: 1.8 + i * 0.12 }).svg;
    });
    body += chip(VW / 2, 110, 'warehouse = the union of conformed marts', { icon: 'check', iconVar: '--green', w: 340, delay: 2.1 });
    body += caption(VW / 2, 560, 'Bottom-up: ship star-schema marts fast, and keep them aligned by reusing the same conformed customer, date and product dimensions across every mart.', { delay: 2.3 });
    return assemble({ slug: 'inmon-vs-kimball', aria: 'Kimball bottom-up: marts first tied by conformed dimensions', body, note: snap.note });
  }

  /* ── compare: pros and cons in two columns ─────────────────────────────── */
  if (view === 'compare') {
    body += band(70, 140, 420, 300, 'Inmon', { sub: 'integration-first', delay: 0.3 });
    body += band(550, 140, 420, 300, 'Kimball', { sub: 'value-first', delay: 0.5 });
    body += chip(280, 215, 'one source of truth', { icon: 'check', iconVar: '--green', w: 250, delay: 0.9 });
    body += chip(280, 270, 'low redundancy (3NF)', { icon: 'check', iconVar: '--green', w: 250, delay: 1.0 });
    body += chip(280, 340, 'slow, costly to start', { icon: 'alert', iconVar: '--red', w: 240, delay: 1.2 });
    body += chip(280, 395, 'heavier joins to query', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.3 });
    body += chip(760, 215, 'fast business value', { icon: 'check', iconVar: '--green', w: 240, delay: 1.1 });
    body += chip(760, 270, 'query-friendly stars', { icon: 'check', iconVar: '--green', w: 240, delay: 1.2 });
    body += chip(760, 340, 'silo risk if drift', { icon: 'alert', iconVar: '--red', w: 230, delay: 1.4 });
    body += chip(760, 395, 'controlled redundancy', { icon: 'alert', iconVar: '--amber', w: 250, delay: 1.5 });
    body += caption(VW / 2, 490, 'Inmon protects enterprise consistency; Kimball protects time-to-value. Choose the risk you can manage, not the one that sounds safest.', { delay: 1.9 });
    return assemble({ slug: 'inmon-vs-kimball', aria: 'Pros and cons of Inmon versus Kimball', body, note: snap.note });
  }

  /* ── hybrid: normalized core feeding dimensional marts ─────────────────── */
  if (view === 'hybrid') {
    body += sources(70, 0.2);
    const core = box(330, 210, { title: 'integrated core', sub: 'normalized · governed', icon: 'database', tone: 'accent', w: 220, badge: 'core', delay: 0.7,
      rows: [{ k: 'data vault', v: 'or 3NF' }, { k: 'source', v: 'of truth' }] });
    body += core.svg;
    [130, 250, 370].forEach((y, i) => {
      body += connector({ x: 220, y: y + 30 }, { x: 330, y: 270 }, { tone: 'slate', delay: 1.0 + i * 0.1 }).svg;
    });
    const marts = [{ title: 'sales mart', tone: 'violet' }, { title: 'finance mart', tone: 'amber' }];
    marts.forEach((m, i) => {
      body += box(740, 170 + i * 150, { title: m.title, sub: 'conformed star', icon: 'grid', tone: m.tone, w: 200, delay: 1.4 + i * 0.15 }).svg;
      body += connector({ x: 550, y: 270 }, { x: 740, y: 210 + i * 150 }, { tone: 'green', hot: true, delay: 1.7 + i * 0.12, tokens: [{ kind: 'event' }] }).svg;
    });
    body += chip(VW / 2, 110, 'integration-first AND dimensional serving', { icon: 'layers', iconVar: '--accent', w: 360, delay: 2.0 });
    body += caption(VW / 2, 560, 'The modern blend: a normalized, governed integrated core below as the source of truth, with Kimball-style conformed dimensional marts layered on top.', { delay: 2.3 });
    return assemble({ slug: 'inmon-vs-kimball', aria: 'Hybrid: a normalized core feeding dimensional marts', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += band(70, 150, 420, 260, 'Inmon · top-down', { sub: 'normalized EDW → derived marts', delay: 0.3 });
  body += band(550, 150, 420, 260, 'Kimball · bottom-up', { sub: 'conformed marts → warehouse', delay: 0.5 });
  body += box(120, 230, { title: 'Enterprise DW', sub: '3NF core', icon: 'database', tone: 'accent', w: 180, delay: 0.9 }).svg;
  body += box(600, 230, { title: 'dimensional marts', sub: 'bus matrix', icon: 'grid', tone: 'amber', w: 200, delay: 1.1 }).svg;
  body += tag(280, 360, 'consistency', { tone: 'accent', w: 140, delay: 1.4 });
  body += tag(760, 360, 'speed', { tone: 'amber', w: 110, delay: 1.5 });
  body += caption(VW / 2, 480, 'Two directions to one integrated model: integrate first and derive marts, or build conformed marts and let the warehouse emerge. Most stacks now layer both.', { delay: 1.9 });
  return assemble({ slug: 'inmon-vs-kimball', aria: 'Recap of Inmon versus Kimball', body, note: snap.note });
}
