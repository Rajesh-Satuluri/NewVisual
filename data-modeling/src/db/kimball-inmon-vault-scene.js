/* kimball-inmon-vault-scene.js — the "Kimball · Inmon · Data Vault" review scene,
   on the flat schema CANVAS (engine/schema2d.js). A Mastery & Review page: three
   warehouse philosophies compared through tiny schema sketches — Kimball's
   conformed star, Inmon's normalized core feeding marts, and the Data Vault's
   insert-only hubs / link / satellites — then a three-column side-by-side and a
   when-to-pick recap.

   Motion is CSS, keyed off a fresh mount each step: cards rise in, rows slide in,
   connectors self-draw, chips pop. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'question', 'kimball', 'inmon', 'vault', 'compare', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

export function renderKimballInmonVaultScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── question: many sources → one warehouse, three philosophies named ───── */
  if (view === 'question') {
    const srcNames = ['orders · OLTP', 'customers · CRM', 'shipments · logistics'];
    srcNames.forEach((n, i) => {
      body += chip(190, 180 + i * 80, n, { icon: 'app', iconVar: '--ink-2', w: 230, delay: 0.2 + i * 0.12 });
    });
    const wh = tableCard(560, 190, {
      name: 'warehouse', icon: 'database', tone: 'accent', w: 300,
      cols: [
        { name: 'one integrated model', type: 'goal', hot: true },
        { name: 'from many sources', type: 'feed' },
        { name: 'consistent & trusted', type: 'truth' },
      ],
    });
    body += wh.svg;
    srcNames.forEach((n, i) => {
      body += connector(
        { x: 305, y: 180 + i * 80, side: 'right' },
        { x: wh.left, y: wh.rowCy(1), side: 'left' },
        { delay: 0.8 + i * 0.1, ghost: true }).svg;
    });
    ['Kimball', 'Inmon', 'Data Vault'].forEach((p, i) => {
      body += chip(wh.cx - 150 + i * 150, wh.bottom + 48, p, { icon: 'layers', iconVar: ['--amber', '--accent', '--violet'][i], w: 134, delay: 1.3 + i * 0.12 });
    });
    body += caption(VW / 2, 540, 'Many source systems, one analytical model. Kimball, Inmon and Data Vault are three routes to the same destination.', { delay: 1.8 });
    return assemble({ slug: 'kimball-inmon-vault', aria: 'Many sources feeding one warehouse, answered by three philosophies', body, note: snap.note });
  }

  /* ── kimball: a conformed star — one fact, three dimensions ─────────────── */
  if (view === 'kimball') {
    const fact = tableCard(410, 230, {
      name: 'fact_sales', icon: 'listOrdered', tone: 'amber', w: 230,
      cols: [
        { name: 'date_key', type: 'int', fk: true },
        { name: 'customer_key', type: 'int', fk: true },
        { name: 'product_key', type: 'int', fk: true },
        { name: 'amount', type: 'money', hot: true },
      ],
    });
    const dims = [
      { x: 80, y: 130, name: 'dim_date', tone: 'accent', row: 0 },
      { x: 80, y: 330, name: 'dim_customer', tone: 'green', row: 1 },
      { x: 740, y: 230, name: 'dim_product', tone: 'violet', row: 2 },
    ];
    const cards = dims.map((d, i) => tableCard(d.x, d.y, {
      name: d.name, icon: 'app', tone: d.tone, w: 210, delay: 0.4 + i * 0.15,
      cols: [{ name: `${d.name.replace('dim_', '')}_key`, type: 'int', key: true }, { name: 'label', type: 'text' }],
    }));
    body += fact.svg + cards.map(c => c.svg).join('');
    cards.forEach((c, i) => {
      const onLeft = dims[i].x < fact.x;
      body += connector(
        { x: onLeft ? c.right : c.left, y: c.rowCy(0), side: onLeft ? 'right' : 'left' },
        { x: onLeft ? fact.left : fact.right, y: fact.rowCy(dims[i].row), side: onLeft ? 'left' : 'right' },
        { from: 'many', to: 'one', delay: 1.0 + i * 0.15 }).svg;
    });
    body += chip(fact.cx, fact.top - 26, 'conformed dimensions', { icon: 'merge', iconVar: '--green', w: 240, delay: 1.5 });
    body += caption(VW / 2, 560, 'Kimball: a central fact table of measures ringed by conformed dimensions — one definition of customer, date and product, reused across every mart.', { delay: 1.8 });
    return assemble({ slug: 'kimball-inmon-vault', aria: 'Kimball star schema: a fact table surrounded by conformed dimensions', body, note: snap.note });
  }

  /* ── inmon: a 3NF enterprise core feeding derived dependent marts ───────── */
  if (view === 'inmon') {
    const core = tableCard(380, 200, {
      name: 'enterprise_dw', icon: 'database', tone: 'accent', w: 280,
      cols: [
        { name: 'integrated · 3NF', type: 'core', hot: true },
        { name: 'non-redundant', type: 'one home' },
        { name: 'single source of truth', type: 'gov' },
      ],
    });
    body += core.svg;
    body += chip(core.cx, core.top - 26, 'normalized core first', { icon: 'check', iconVar: '--accent', w: 230, delay: 0.5 });
    const marts = [
      { y: 130, name: 'finance mart', tone: 'violet' },
      { y: 250, name: 'marketing mart', tone: 'green' },
      { y: 370, name: 'ops mart', tone: 'amber' },
    ];
    marts.forEach((m, i) => {
      const c = tableCard(760, m.y, {
        name: m.name, icon: 'grid', tone: m.tone, w: 210, delay: 1.1 + i * 0.15,
        cols: [{ name: 'star · derived', type: 'dim' }],
      });
      body += c.svg;
      body += connector(
        { x: core.right, y: core.rowCy(1), side: 'right' },
        { x: c.left, y: c.rowCy(0), side: 'left' },
        { delay: 1.4 + i * 0.12 }).svg;
    });
    body += caption(VW / 2, 540, 'Inmon: integrate every source into one normalized enterprise warehouse first, then derive dependent marts downstream — consistent by construction.', { delay: 1.9 });
    return assemble({ slug: 'kimball-inmon-vault', aria: 'Inmon: a normalized enterprise core feeding derived dependent marts', body, note: snap.note });
  }

  /* ── vault: insert-only hub / link / satellites around a business key ───── */
  if (view === 'vault') {
    const hub = tableCard(410, 240, {
      name: 'Hub_Customer', icon: 'target', tone: 'accent', w: 220,
      cols: [
        { name: 'cust_hk', type: 'hash', key: true },
        { name: 'customer_id', type: 'biz key', hot: true },
        { name: 'load_date', type: 'ts' },
      ],
    });
    const link = tableCard(730, 150, {
      name: 'Link_Order', icon: 'merge', tone: 'violet', w: 230, delay: 0.5,
      cols: [{ name: 'cust_hk', type: 'fk', fk: true }, { name: 'prod_hk', type: 'fk', fk: true }],
    });
    const sat = tableCard(70, 340, {
      name: 'Sat_Cust', icon: 'layers', tone: 'green', w: 220, delay: 0.7,
      cols: [{ name: 'name', type: 'text' }, { name: 'tier', type: 'text' }, { name: 'load_date', type: 'ts' }],
    });
    body += hub.svg + link.svg + sat.svg;
    body += connector(
      { x: hub.right, y: hub.rowCy(0), side: 'right' },
      { x: link.left, y: link.rowCy(0), side: 'left' },
      { delay: 1.1 }).svg;
    body += connector(
      { x: sat.right, y: sat.rowCy(0), side: 'right' },
      { x: hub.left, y: hub.rowCy(1), side: 'left' },
      { delay: 1.25, ghost: true }).svg;
    body += chip(hub.cx, hub.top - 26, 'insert-only · add never alter', { icon: 'bolt', iconVar: '--violet', w: 280, delay: 1.5 });
    body += caption(VW / 2, 540, 'Data Vault: a hub holds the business key, a link holds a relationship, satellites hold load-stamped context — every change a new row, auditable by construction.', { delay: 1.9 });
    return assemble({ slug: 'kimball-inmon-vault', aria: 'Data Vault: a hub, a link and a satellite as insert-only nodes', body, note: snap.note });
  }

  /* ── compare: three columns — speed · consistency · audit ───────────────── */
  if (view === 'compare') {
    const cols = [
      { x: 60, label: 'Kimball', sub: 'star-first · speed', tone: '--amber', ic: 'check', rows: ['fast time-to-value', 'query-friendly stars', 'silo risk if drift'] },
      { x: 380, label: 'Inmon', sub: '3NF core · consistency', tone: '--accent', ic: 'check', rows: ['one source of truth', 'low redundancy', 'slow, join-heavy start'] },
      { x: 700, label: 'Data Vault', sub: 'insert-only · audit', tone: '--violet', ic: 'check', rows: ['auditable by design', 'absorbs new sources', 'many narrow tables'] },
    ];
    cols.forEach((c, i) => {
      body += band(c.x, 130, 280, 300, c.label, { sub: c.sub, delay: 0.2 + i * 0.18 });
      c.rows.forEach((r, j) => {
        const warn = j === c.rows.length - 1;
        body += chip(c.x + 140, 210 + j * 62, r, { icon: warn ? 'alert' : c.ic, iconVar: warn ? '--amber' : '--green', w: 252, delay: 0.6 + i * 0.12 + j * 0.1 });
      });
    });
    body += caption(VW / 2, 480, 'Kimball protects speed, Inmon protects consistency, Data Vault protects audit and change. Read the columns as a decision aid, not a ranking.', { delay: 1.6 });
    return assemble({ slug: 'kimball-inmon-vault', aria: 'Three columns comparing Kimball, Inmon and Data Vault', body, note: snap.note });
  }

  /* ── recap: when to pick each, with the layered-core payoff ─────────────── */
  const PICKS = [
    { nf: 'Kimball', label: 'ship fast, read fast', sub: 'analytics that deliver quickly; govern conformed dimensions', ic: 'bolt', iv: '--amber' },
    { nf: 'Inmon', label: 'one governed truth', sub: 'enterprise-wide consistency over first-delivery speed', ic: 'database', iv: '--accent' },
    { nf: 'Data Vault', label: 'audit & change', sub: 'volatile sources, lineage non-negotiable, grow by addition', ic: 'layers', iv: '--violet' },
  ];
  const top = 110, h = 100, gap = 22;
  PICKS.forEach((t, k) => {
    const y = top + k * (h + gap);
    const d = k * 0.18;
    body += band(90, y, VW - 320, h, `${t.nf} — ${t.label}`, { sub: t.sub, delay: d });
    body += chip(VW - 170, y + h / 2, t.nf, { icon: t.ic, iconVar: t.iv, w: 150, delay: d + 0.25 });
  });
  body += caption(VW / 2, 560, 'Speed → Kimball, consistency → Inmon, audit → Data Vault. Modern stacks often layer a governed core beneath Kimball-style serving marts.', { delay: 0.9 });
  return assemble({ slug: 'kimball-inmon-vault', aria: 'Recap: when to pick Kimball, Inmon or Data Vault', body, note: snap.note });
}
