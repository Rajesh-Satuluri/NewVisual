/* medallion-architecture-scene.js — "Medallion Architecture" on the evolution
   canvas (engine/time2d.js). The bronze → silver → gold lakehouse pattern: raw
   data landed, then cleaned, then aggregated, flowing left to right as refining
   change tokens travel the pipe.

   Views: 'setup', 'bronze', 'silver', 'gold', 'flow', 'recap'. Unknown → recap. */

import { box, connector, chip, tag, caption, assemble, VW, VH } from '../engine/time2d.js';

export function renderMedallionArchitectureScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: raw messy source arriving ──────────────────────────────────── */
  if (view === 'setup') {
    body += box(90, 210, { title: 'source feeds', sub: 'apps · CDC · files · APIs', icon: 'app', tone: 'slate', w: 230, delay: 0.2 }).svg;
    body += box(600, 180, {
      title: 'raw arrivals', sub: 'untrusted', icon: 'flush', tone: 'rose', w: 250, delay: 0.7,
      rows: [{ k: 'order 42', v: 'dup ×3', state: 'drop' }, { k: 'amount', v: 'null', state: 'drop' }, { k: 'ts', v: 'wrong type', state: 'rename' }],
    }).svg;
    body += connector({ x: 320, y: 255 }, { x: 600, y: 255 }, { tone: 'rose', delay: 1.1 }).svg;
    body += chip(460, 160, 'messy, drifting', { icon: 'alert', iconVar: '--red', w: 200, delay: 1.5 });
    body += chip(VW / 2, 110, 'can’t query it, can’t throw it away', { icon: 'alert', iconVar: '--amber', w: 330, delay: 0.2 });
    body += caption(VW / 2, 540, 'Raw data lands duplicated, null-ridden and schema-unstable. Cleaning it in one hidden step loses the evidence and cannot be replayed.', { delay: 1.8 });
    return assemble({ slug: 'medallion-architecture', aria: 'Raw messy source data arriving', body, note: snap.note });
  }

  /* ── bronze: raw landing lane ──────────────────────────────────────────── */
  if (view === 'bronze') {
    body += box(70, 190, { title: 'source', sub: 'as it arrives', icon: 'app', tone: 'slate', w: 160, delay: 0.2 }).svg;
    body += box(360, 150, {
      title: 'BRONZE', sub: 'raw · immutable · append-only', icon: 'layers', tone: 'amber', w: 320, badge: 'raw', badgeTone: 'amber', delay: 0.7,
      rows: [{ k: 'all records', v: 'kept as-is' }, { k: 'schema', v: 'on read' }, { k: 'edits', v: 'none' }, { k: 'role', v: 'replay point' }],
    }).svg;
    body += connector({ x: 230, y: 255 }, { x: 360, y: 255 }, { tone: 'amber', hot: true, delay: 1.1, tokens: [{ kind: 'event' }] }).svg;
    body += chip(820, 220, 'faithful archive', { icon: 'check', iconVar: '--green', w: 220, delay: 1.6 });
    body += chip(820, 290, 'reprocess from here', { icon: 'check', iconVar: '--green', w: 240, delay: 1.8 });
    body += caption(VW / 2, 540, 'Bronze lands every record exactly as it arrived — append-only, immutable, schema-on-read. Not correct, but complete and durable: the replay point for all downstream.', { delay: 2.0 });
    return assemble({ slug: 'medallion-architecture', aria: 'Bronze: the immutable raw landing lane', body, note: snap.note });
  }

  /* ── silver: cleaned lane ──────────────────────────────────────────────── */
  if (view === 'silver') {
    body += box(70, 160, { title: 'BRONZE', sub: 'raw', icon: 'layers', tone: 'amber', w: 180, delay: 0.2,
      rows: [{ k: 'order 42', v: 'dup ×3' }, { k: 'amount', v: 'null' }] }).svg;
    body += box(430, 150, {
      title: 'SILVER', sub: 'cleaned · conformed', icon: 'check', tone: 'slate', w: 300, badge: 'clean', delay: 0.9,
      rows: [{ k: 'order 42', v: 'deduped', state: 'add' }, { k: 'amount', v: 'validated', state: 'add' }, { k: 'customer', v: 'joined', state: 'add' }, { k: 'keys', v: 'standardized', state: 'add' }],
    }).svg;
    body += connector({ x: 250, y: 230 }, { x: 430, y: 255 }, { label: 'clean · dedupe · join', tone: 'accent', hot: true, delay: 1.3, tokens: [{ kind: 'update' }] }).svg;
    body += chip(VW / 2, 110, 'correct, consistent, reproducible', { icon: 'check', iconVar: '--green', w: 320, delay: 1.8 });
    body += chip(840, 240, 'trustworthy detail', { icon: 'database', iconVar: '--accent', w: 230, delay: 2.0 });
    body += caption(VW / 2, 560, 'Silver reads bronze and produces the conformed detail layer — deduplicated, type-cast, validated, joined. Derived purely from bronze, so a rule change just rebuilds it.', { delay: 2.2 });
    return assemble({ slug: 'medallion-architecture', aria: 'Silver: the cleaned, conformed detail lane', body, note: snap.note });
  }

  /* ── gold: aggregated marts ────────────────────────────────────────────── */
  if (view === 'gold') {
    body += box(70, 170, { title: 'SILVER', sub: 'conformed detail', icon: 'check', tone: 'slate', w: 200, delay: 0.2,
      rows: [{ k: 'orders', v: '5.2M rows' }, { k: 'customers', v: 'conformed' }] }).svg;
    body += box(470, 150, {
      title: 'GOLD', sub: 'business marts · aggregates', icon: 'scale', tone: 'green', w: 290, badge: 'served', badgeTone: 'green', delay: 0.9,
      rows: [{ k: 'revenue_by_region', v: 'daily' }, { k: 'customer_ltv', v: 'per cust' }, { k: 'rows', v: '42k' }],
    }).svg;
    body += connector({ x: 270, y: 240 }, { x: 470, y: 255 }, { label: 'aggregate', tone: 'green', hot: true, delay: 1.3, tokens: [{ kind: 'event' }] }).svg;
    body += box(850, 190, { title: 'dashboards', sub: '· ML', icon: 'gauge', tone: 'violet', w: 140, delay: 1.7 }).svg;
    body += connector({ x: 760, y: 255 }, { x: 850, y: 240 }, { tone: 'violet', hot: true, delay: 2.0 }).svg;
    body += chip(VW / 2, 110, 'pre-aggregated · fast · agreed', { icon: 'bolt', iconVar: '--green', w: 300, delay: 2.2 });
    body += caption(VW / 2, 560, 'Gold shapes silver into business-ready marts — aggregated metrics, dimensional models — optimized for consumption. Small, fast, and rebuilt from silver like any transform.', { delay: 2.4 });
    return assemble({ slug: 'medallion-architecture', aria: 'Gold: business-ready aggregate marts', body, note: snap.note });
  }

  /* ── flow: all three lanes left→right ──────────────────────────────────── */
  if (view === 'flow') {
    const lanes = [
      { x: 70, title: 'BRONZE', sub: 'raw · immutable', icon: 'layers', tone: 'amber', badge: 'raw', rows: [{ k: 'as-is', v: '8.0M' }, { k: 'append-only', v: '✓' }] },
      { x: 400, title: 'SILVER', sub: 'cleaned · conformed', icon: 'check', tone: 'slate', badge: 'clean', rows: [{ k: 'deduped', v: '5.2M' }, { k: 'validated', v: '✓' }] },
      { x: 730, title: 'GOLD', sub: 'aggregated marts', icon: 'scale', tone: 'green', badge: 'served', rows: [{ k: 'metrics', v: '42k' }, { k: 'fast', v: '✓' }] },
    ];
    lanes.forEach((l, i) => {
      body += box(l.x, 200, { title: l.title, sub: l.sub, icon: l.icon, tone: l.tone, w: 240, badge: l.badge, badgeTone: l.tone, delay: 0.4 + i * 0.3, rows: l.rows }).svg;
    });
    body += connector({ x: 310, y: 265 }, { x: 400, y: 265 }, { tone: 'accent', hot: true, delay: 1.4, tokens: [{ kind: 'update' }, { kind: 'event' }] }).svg;
    body += connector({ x: 640, y: 265 }, { x: 730, y: 265 }, { tone: 'green', hot: true, delay: 1.8, tokens: [{ kind: 'event' }, { kind: 'event' }] }).svg;
    body += chip(VW / 2, 120, 'more trustworthy & more useful at every hop', { icon: 'merge', iconVar: '--accent', w: 400, delay: 2.2 });
    body += tag(355, 160, 'refine →', { tone: 'accent', w: 90, delay: 2.0 });
    body += tag(685, 160, 'refine →', { tone: 'green', w: 90, delay: 2.1 });
    body += caption(VW / 2, 540, 'One left-to-right pipeline of durable, queryable layers. Each is reproducible from the one before, so you fix any hop and rebuild forward — the raw archive never moves.', { delay: 2.4 });
    return assemble({ slug: 'medallion-architecture', aria: 'The full bronze-silver-gold pipeline', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const lanes = [
    { x: 70, title: 'BRONZE', sub: 'raw · replay point', icon: 'layers', tone: 'amber' },
    { x: 400, title: 'SILVER', sub: 'cleaned · trusted', icon: 'check', tone: 'slate' },
    { x: 730, title: 'GOLD', sub: 'served · aggregates', icon: 'scale', tone: 'green' },
  ];
  lanes.forEach((l, i) => {
    body += box(l.x, 220, { title: l.title, sub: l.sub, icon: l.icon, tone: l.tone, w: 240, delay: 0.3 + i * 0.3 }).svg;
  });
  body += connector({ x: 310, y: 250 }, { x: 400, y: 250 }, { tone: 'accent', hot: true, delay: 1.2, tokens: [{ kind: 'update' }] }).svg;
  body += connector({ x: 640, y: 250 }, { x: 730, y: 250 }, { tone: 'green', hot: true, delay: 1.6, tokens: [{ kind: 'event' }] }).svg;
  body += chip(VW / 2, 150, 'preserve → clean → serve', { icon: 'listOrdered', iconVar: '--accent', w: 280, delay: 1.9 });
  body += caption(VW / 2, 500, 'Bronze preserves, silver cleans, gold serves — three durable layers, each reproducible from the last. Refine forward; never mutate the raw archive.', { delay: 2.1 });
  return assemble({ slug: 'medallion-architecture', aria: 'Recap of the medallion architecture', body, note: snap.note });
}
