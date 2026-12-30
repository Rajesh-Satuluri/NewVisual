/* relationships-cardinality-scene.js — the "Relationships & Cardinality" scene,
   on the flat schema CANVAS (engine/schema2d.js). Relationships are self-drawing
   connectors whose crow's-foot / single-bar markers carry the cardinality: a bar
   means "one", a crow's-foot means "many". One-to-one draws a bar at each end,
   one-to-many a bar and a foot, many-to-many resolves into a central join card,
   and a unary relationship loops a connector from a card back to itself. Motion
   is CSS: cards rise, connectors draw, chips pop.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'setup', 'one-to-one', 'one-to-many', 'many-to-many',
   'participation', 'ternary-trap', 'bom', 'recap'. Any unknown view falls
   through to the 'recap' path. */

import { tableCard, connector, chip, caption, assemble, VW } from '../engine/schema2d.js';

const CUSTOMER_COLS = [
  { name: 'customer_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
];
const ORDER_COLS = [
  { name: 'order_id', type: 'int', key: true },
  { name: 'customer_id', type: 'int', fk: true },
  { name: 'total', type: 'decimal' },
];

export function renderRelationshipsCardinalityScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: a relationship whose shape is unknown ──────────────────────── */
  if (view === 'setup') {
    const cust = tableCard(150, 200, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_COLS, w: 250 });
    const order = tableCard(640, 200, { name: 'Order', icon: 'listOrdered', tone: 'violet', cols: ORDER_COLS, w: 250 });
    body += cust.svg + order.svg;
    body += connector(
      { x: cust.right, y: cust.rowCy(1), side: 'right' },
      { x: order.left, y: order.rowCy(1), side: 'left' },
      { label: 'places', delay: 0.7 }).svg;
    body += caption(VW / 2, 500, 'Customer places Order. The link exists — but how many of each side take part? That count is its cardinality.', { delay: 1.1 });
    return assemble({ slug: 'relationships-cardinality', aria: 'Two entities joined by an uncounted relationship', body, note: snap.note });
  }

  /* ── one-to-one ────────────────────────────────────────────────────────── */
  if (view === 'one-to-one') {
    const cust = tableCard(150, 200, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_COLS, w: 250 });
    const card = tableCard(640, 200, {
      name: 'LoyaltyCard', icon: 'target', tone: 'green', w: 250,
      cols: [
        { name: 'card_id', type: 'int', key: true },
        { name: 'customer_id', type: 'int · unique', fk: true },
        { name: 'points', type: 'int' },
      ],
    });
    body += cust.svg + card.svg;
    body += connector(
      { x: cust.right, y: cust.rowCy(0), side: 'right' },
      { x: card.left, y: card.rowCy(1), side: 'left' },
      { from: 'one', to: 'one', label: '1 : 1', delay: 0.7 }).svg;
    body += caption(VW / 2, 500, 'A single bar at each end. One customer, one loyalty card — a foreign key made exclusive by a UNIQUE constraint.', { delay: 1.1 });
    return assemble({ slug: 'relationships-cardinality', aria: 'A one-to-one relationship', body, note: snap.note });
  }

  /* ── one-to-many ───────────────────────────────────────────────────────── */
  if (view === 'one-to-many') {
    const cust = tableCard(150, 200, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_COLS, w: 250 });
    const order = tableCard(640, 200, { name: 'Order', icon: 'listOrdered', tone: 'violet', cols: ORDER_COLS, w: 250 });
    body += cust.svg + order.svg;
    body += connector(
      { x: cust.right, y: cust.rowCy(0), side: 'right' },
      { x: order.left, y: order.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.7 }).svg;
    body += caption(VW / 2, 500, 'A bar at Customer, a crow’s-foot at Order. One customer, many orders — and the foreign key lives on the many side.', { delay: 1.1 });
    return assemble({ slug: 'relationships-cardinality', aria: 'A one-to-many relationship', body, note: snap.note });
  }

  /* ── many-to-many → join entity ────────────────────────────────────────── */
  if (view === 'many-to-many') {
    const student = tableCard(90, 150, {
      name: 'Student', icon: 'app', tone: 'accent', w: 230,
      cols: [{ name: 'student_id', type: 'int', key: true }, { name: 'name', type: 'text' }],
    });
    const course = tableCard(720, 150, {
      name: 'Course', icon: 'book', tone: 'violet', w: 230, delay: 0.2,
      cols: [{ name: 'course_id', type: 'int', key: true }, { name: 'title', type: 'text' }],
    });
    const enr = tableCard(405, 330, {
      name: 'Enrollment', icon: 'merge', tone: 'amber', w: 230, delay: 0.5,
      cols: [
        { name: 'student_id', type: 'int', fk: true },
        { name: 'course_id', type: 'int', fk: true },
        { name: 'grade', type: 'text' },
      ],
    });
    body += student.svg + course.svg + enr.svg;
    body += connector(
      { x: student.right, y: student.rowCy(0), side: 'right' },
      { x: enr.left, y: enr.rowCy(0), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.9 }).svg;
    body += connector(
      { x: course.left, y: course.rowCy(0), side: 'left' },
      { x: enr.right, y: enr.rowCy(1), side: 'right' },
      { from: 'one', to: 'many', label: '1 : N', delay: 1.05 }).svg;
    body += caption(VW / 2, 548, 'Student N:M Course becomes two 1:N links through Enrollment — one row per student per course, home to grade.', { delay: 1.4 });
    return assemble({ slug: 'relationships-cardinality', aria: 'A many-to-many relationship resolved by a join entity', body, note: snap.note });
  }

  /* ── participation & degree ────────────────────────────────────────────── */
  if (view === 'participation') {
    // unary self-relationship: Employee manages Employee
    const emp = tableCard(330, 175, {
      name: 'Employee', icon: 'app', tone: 'accent', w: 300,
      cols: [
        { name: 'employee_id', type: 'int', key: true },
        { name: 'name', type: 'text' },
        { name: 'manager_id', type: 'int · null', fk: true },
      ],
    });
    body += emp.svg;
    // loop from manager_id (many: reports) back to employee_id (one: manager)
    body += connector(
      { x: emp.right, y: emp.rowCy(2), side: 'right' },
      { x: emp.right, y: emp.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: 'manages', bow: 110, delay: 0.7 }).svg;
    body += chip(emp.cx, emp.top - 34, 'unary · self-relationship', { icon: 'merge', w: 248, delay: 0.5 });
    // participation chips
    body += chip(VW / 2 - 160, 500, 'total — must take part', { icon: 'check', iconVar: '--green', w: 236, delay: 1.0 });
    body += chip(VW / 2 + 160, 500, 'partial — may take part', { icon: 'alert', w: 236, delay: 1.15 });
    body += caption(VW / 2, 548, 'manager_id is a foreign key back into Employee — a unary link. Total participation is NOT NULL; partial allows a null.', { delay: 1.4 });
    return assemble({ slug: 'relationships-cardinality', aria: 'Participation and a unary self-relationship', body, note: snap.note });
  }

  /* ── ternary-trap: three binaries joined back invent a triple ──────────── */
  if (view === 'ternary-trap') {
    const pairs = [
      { name: 'SupplierPart', rows: ['Acme · bolts', 'Acme · nuts', 'Zenith · bolts'] },
      { name: 'PartProject', rows: ['bolts · Bridge', 'nuts · Tower', 'bolts · Tower'] },
      { name: 'SupplierProject', rows: ['Acme · Bridge', 'Acme · Tower', 'Zenith · Tower'] },
    ];
    pairs.forEach((p, i) => {
      body += tableCard(30 + i * 335, 40, { name: p.name, icon: 'merge', tone: 'slate', w: 310, delay: 0.3 + i * 0.1,
        cols: p.rows.map(r => ({ name: r })) }).svg;
    });
    const facts = tableCard(40, 250, { name: 'Supplies', icon: 'listOrdered', tone: 'green', w: 300, cols: [
      { name: 'Acme · bolts · Bridge' }, { name: 'Acme · nuts · Tower' }, { name: 'Zenith · bolts · Tower' }] });
    const joined = tableCard(560, 250, { name: 'Joined back', icon: 'merge', tone: 'rose', w: 360, delay: 0.7, cols: [
      { name: 'Acme · bolts · Bridge' }, { name: 'Acme · bolts · Tower', hot: true },
      { name: 'Acme · nuts · Tower' }, { name: 'Zenith · bolts · Tower' }] });
    body += facts.svg + joined.svg;
    body += chip(facts.cx, 426, 'keep it as one 3-key table', { icon: 'check', iconVar: '--green', w: 270, delay: 1.0 });
    body += chip(joined.cx, 455, 'spurious: never happened', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.2 });
    body += caption(VW / 2, 548, 'Three true facts, stored as pairs, join back into four. Acme never supplied bolts to Tower.', { delay: 1.4 });
    return assemble({ slug: 'relationships-cardinality', aria: 'A ternary relationship split into three binaries produces a spurious row', body, note: snap.note });
  }

  /* ── bom: recursive many-to-many, a bill of materials ─────────────────── */
  if (view === 'bom') {
    const part = tableCard(395, 50, { name: 'Part', icon: 'grid', tone: 'accent', w: 250, cols: [
      { name: 'part_id', type: 'int', key: true }, { name: 'name', type: 'text' }] });
    const pc = tableCard(380, 250, { name: 'PartComponent', icon: 'merge', tone: 'amber', w: 280, delay: 0.3, cols: [
      { name: 'assembly_id', type: 'int · FK', key: true },
      { name: 'component_id', type: 'int · FK', key: true },
      { name: 'quantity', type: 'int' }] });
    body += part.svg + pc.svg;
    body += connector({ x: part.left, y: part.rowCy(0), side: 'left' }, { x: pc.left, y: pc.rowCy(0), side: 'left' },
      { from: 'one', to: 'many', label: 'assembly', bow: 80, delay: 0.6 }).svg;
    body += connector({ x: part.right, y: part.rowCy(0), side: 'right' }, { x: pc.right, y: pc.rowCy(1), side: 'right' },
      { from: 'one', to: 'many', label: 'component', bow: 90, delay: 0.75 }).svg;
    body += chip(170, 120, 'CHECK assembly_id <> component_id', { icon: 'alert', iconVar: '--amber', w: 310, delay: 0.9 });
    body += chip(880, 120, 'two FKs, same table', { icon: 'key', iconVar: '--amber', w: 210, delay: 1.0 });
    const tree = [['Bike', 180, 110], ['2 × Wheel', 390, 140], ['32 × Spoke', 600, 150], ['= 64 spokes per bike', 840, 230]];
    tree.forEach(([t, x, w], i) => {
      body += chip(x, 460, t, { icon: i === 3 ? 'check' : 'layers', iconVar: i === 3 ? '--green' : '--accent', w, delay: 1.1 + i * 0.15 });
      if (i) {
        const [, px, pw] = tree[i - 1];
        body += connector({ x: px + pw / 2, y: 460, side: 'right' }, { x: x - w / 2, y: 460, side: 'left' }, { delay: 1.2 + i * 0.15 }).svg;
      }
    });
    body += caption(VW / 2, 548, 'A part contains parts: one link table, both FKs into Part, quantity on the link. Walk it and multiply.', { delay: 1.8 });
    return assemble({ slug: 'relationships-cardinality', aria: 'A bill of materials as a recursive many-to-many', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const cust = tableCard(150, 180, { name: 'Customer', icon: 'app', tone: 'accent', cols: CUSTOMER_COLS, w: 250 });
  const order = tableCard(640, 180, { name: 'Order', icon: 'listOrdered', tone: 'violet', cols: ORDER_COLS, w: 250 });
  body += cust.svg + order.svg;
  body += connector(
    { x: cust.right, y: cust.rowCy(0), side: 'right' },
    { x: order.left, y: order.rowCy(1), side: 'left' },
    { from: 'one', to: 'many', label: '1 : N', delay: 0.7 }).svg;
  const checks = ['1:1', '1:N', 'N:M', 'ternary', 'recursive'];
  const gap = 190, startX = VW / 2 - (checks.length - 1) * gap / 2;
  checks.forEach((t, i) => { body += chip(startX + i * gap, 548, t, { icon: 'check', w: 150, delay: 1.0 + i * 0.1 }); });
  body += caption(VW / 2, 500, 'Three shapes, counted on both sides — refine with participation and degree and the keys follow on their own.', { delay: 1.3 });
  return assemble({ slug: 'relationships-cardinality', aria: 'The relationship shapes, counted on both sides', body, note: snap.note });
}
