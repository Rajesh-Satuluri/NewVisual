/* normal-forms-reference-scene.js — the "Normal Forms Reference" review scene,
   on the flat schema canvas (engine/schema2d.js). The normal-form ladder as a
   reference: one rung per step — UNF → 1NF → 2NF → 3NF → BCNF — each stating its
   rule in a band and showing the offending shape beside the fixed one, then a
   stacked recap of all five rungs.

   Motion is CSS, keyed off a fresh mount each step: the rule band fades in, the
   before/after cards rise, the foreign-key connector draws, chips pop. One fixed
   snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'unf', '1nf', '2nf', '3nf', 'bcnf', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

export function renderNormalFormsReferenceScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── UNF: repeating groups / multi-valued cells ────────────────────────── */
  if (view === 'unf') {
    body += band(90, 108, VW - 180, 64, 'UNF — below first normal form', { sub: 'a cell holds a list, or columns are numbered to repeat', delay: 0.2 });
    const t = tableCard(390, 220, {
      name: 'orders', icon: 'listOrdered', tone: 'rose', w: 300,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'products', type: "'A, B, C'", hot: true },
        { name: 'qty1, qty2, qty3', type: 'int×3', hot: true },
      ],
    });
    body += t.svg;
    body += chip(t.cx, t.top - 26, 'repeating group', { icon: 'alert', iconVar: '--red', w: 190, delay: 0.7 });
    body += chip(t.cx, t.bottom + 40, 'cannot query a value inside a value', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.0 });
    body += caption(VW / 2, 540, 'Unnormalized form breaks the first rule: a list packed into one cell, or numbered repeating columns. Every rung above is defined against this.', { delay: 1.3 });
    return assemble({ slug: 'normal-forms-reference', aria: 'UNF — a table with a multi-valued cell and repeating columns', body, note: snap.note });
  }

  /* ── 1NF: atomic cells, a key per row ──────────────────────────────────── */
  if (view === '1nf') {
    body += band(90, 108, VW - 180, 64, '1NF — atomic cells', { sub: 'one value per cell · no repeating groups · a key per row', delay: 0.2 });
    const bad = tableCard(130, 210, {
      name: 'orders · before', icon: 'listOrdered', tone: 'rose', w: 300,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'products', type: "'A, B, C'", hot: true },
      ],
    });
    const good = tableCard(600, 210, {
      name: 'order_items · 1NF', icon: 'grid', tone: 'green', w: 300, delay: 0.4,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'product_id', type: 'int', key: true },
        { name: 'qty', type: 'int' },
      ],
    });
    body += bad.svg + good.svg;
    body += chip(VW / 2, 250, 'flatten', { icon: 'chevron', iconVar: '--accent', w: 120, delay: 0.9 });
    body += caption(VW / 2, 540, 'First normal form flattens the list to one row per value under a key. It fixes no redundancy yet — it is the floor every higher form stands on.', { delay: 1.2 });
    return assemble({ slug: 'normal-forms-reference', aria: '1NF — the repeating group flattened to atomic rows', body, note: snap.note });
  }

  /* ── 2NF: no partial dependency on a composite key ─────────────────────── */
  if (view === '2nf') {
    body += band(90, 104, VW - 180, 64, '2NF — no partial dependency', { sub: 'no non-key column depends on only part of a composite key', delay: 0.2 });
    const orders = tableCard(140, 210, {
      name: 'order_items', icon: 'listOrdered', tone: 'accent', w: 280, delay: 0.3,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'product_id', type: 'int', key: true, fk: false },
        { name: 'product_name', type: 'text', ghost: true },
        { name: 'qty', type: 'int' },
      ],
    });
    const products = tableCard(640, 230, {
      name: 'products', icon: 'grid', tone: 'green', w: 260, delay: 0.6,
      cols: [
        { name: 'product_id', type: 'int', key: true },
        { name: 'name', type: 'text' },
        { name: 'price', type: 'money' },
      ],
    });
    body += orders.svg + products.svg;
    body += connector(
      { x: orders.right, y: orders.rowCy(1), side: 'right' },
      { x: products.left, y: products.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 1.0 }).svg;
    body += chip(products.cx, products.top - 26, 'depends on product_id alone', { icon: 'check', iconVar: '--green', w: 290, delay: 1.3 });
    body += caption(VW / 2, 540, 'name and price depended on part of the key (product_id), so they split into their own table — the order line keeps just a foreign key.', { delay: 1.1 });
    return assemble({ slug: 'normal-forms-reference', aria: '2NF — product facts split out of a composite-key table', body, note: snap.note });
  }

  /* ── 3NF: no transitive dependency ─────────────────────────────────────── */
  if (view === '3nf') {
    body += band(90, 100, VW - 180, 60, '3NF — no transitive dependency', { sub: 'no non-key column depends on another non-key column', delay: 0.2 });
    const customers = tableCard(80, 210, { name: 'customers', icon: 'app', tone: 'green', w: 250, delay: 0.3,
      cols: [{ name: 'customer_id', type: 'int', key: true }, { name: 'name', type: 'text' }, { name: 'email', type: 'text' }] });
    const orders = tableCard(400, 200, { name: 'orders', icon: 'listOrdered', tone: 'accent', w: 250, delay: 0.5,
      cols: [{ name: 'order_id', type: 'int', key: true }, { name: 'customer_id', type: 'int', fk: true }, { name: 'product_id', type: 'int', fk: true }] });
    const products = tableCard(720, 210, { name: 'products', icon: 'grid', tone: 'violet', w: 250, delay: 0.5,
      cols: [{ name: 'product_id', type: 'int', key: true }, { name: 'name', type: 'text' }, { name: 'price', type: 'money' }] });
    body += customers.svg + orders.svg + products.svg;
    body += connector({ x: orders.left, y: orders.rowCy(1), side: 'left' }, { x: customers.right, y: customers.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += connector({ x: orders.right, y: orders.rowCy(2), side: 'right' }, { x: products.left, y: products.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.1 }).svg;
    body += chip(VW / 2, 470, 'each fact in exactly one table', { icon: 'merge', iconVar: '--accent', w: 290, delay: 1.4 });
    body += caption(VW / 2, 540, 'email depended on customer_id — itself a non-key column. That transitive chain splits out, leaving three clean tables joined only by keys.', { delay: 1.2 });
    return assemble({ slug: 'normal-forms-reference', aria: '3NF — the transitive customer dependency split out', body, note: snap.note });
  }

  /* ── BCNF: every determinant is a candidate key ────────────────────────── */
  if (view === 'bcnf') {
    body += band(90, 104, VW - 180, 64, 'BCNF — every determinant is a candidate key', { sub: 'the strict form of 3NF: if X → Y, then X must be a key', delay: 0.2 });
    const bad = tableCard(120, 220, {
      name: 'enrol · 3NF but not BCNF', icon: 'alert', tone: 'rose', w: 330, delay: 0.3,
      cols: [
        { name: 'student', type: 'int', key: true },
        { name: 'subject', type: 'text', key: true },
        { name: 'tutor', type: 'text', hot: true },
      ],
    });
    const good = tableCard(620, 230, {
      name: 'tutors · BCNF', icon: 'check', tone: 'green', w: 280, delay: 0.6,
      cols: [
        { name: 'tutor', type: 'text', key: true },
        { name: 'subject', type: 'text' },
      ],
    });
    body += bad.svg + good.svg;
    body += connector({ x: bad.right, y: bad.rowCy(2), side: 'right' }, { x: good.left, y: good.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += chip(bad.cx, bad.bottom + 40, 'tutor → subject, but tutor is not a key', { icon: 'alert', iconVar: '--red', w: 360, delay: 1.2 });
    body += caption(VW / 2, 540, 'A determinant that is not a candidate key slips through 3NF. BCNF splits it out so that anything determining another column is itself a key.', { delay: 1.4 });
    return assemble({ slug: 'normal-forms-reference', aria: 'BCNF — an overlapping-key table split so every determinant is a key', body, note: snap.note });
  }

  /* ── recap: the five rungs stacked, each with its rule ─────────────────── */
  const RUNGS = [
    { nf: 'UNF', rule: 'repeating groups — below the ladder', ic: 'alert', iv: '--red', tone: 'rose' },
    { nf: '1NF', rule: 'atomic cells · a key per row — the key', ic: 'grid', iv: '--accent', tone: 'accent' },
    { nf: '2NF', rule: 'no partial dependency — the whole key', ic: 'layers', iv: '--accent', tone: 'accent' },
    { nf: '3NF', rule: 'no transitive dependency — nothing but the key', ic: 'merge', iv: '--green', tone: 'green' },
    { nf: 'BCNF', rule: 'every determinant is a candidate key', ic: 'check', iv: '--green', tone: 'green' },
  ];
  const top = 110, h = 58, gap = 10;
  RUNGS.forEach((r, i) => {
    const y = top + i * (h + gap);
    const d = i * 0.15;
    body += band(110, y, VW - 360, h, `${r.nf}  —  ${r.rule}`, { delay: d });
    body += chip(VW - 180, y + h / 2, r.nf, { icon: r.ic, iconVar: r.iv, w: 130, delay: d + 0.2 });
  });
  body += caption(VW / 2, 556, 'The key, the whole key, and nothing but the key — and at the top, every determinant a key. Five rungs you can run on any table in seconds.', { delay: 1.1 });
  return assemble({ slug: 'normal-forms-reference', aria: 'The five normal-form rungs stacked from UNF to BCNF', body, note: snap.note });
}
