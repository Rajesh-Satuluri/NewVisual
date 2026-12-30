/* modeling-quiz-scene.js — the "Modeling Quiz" scene, on the flat schema CANVAS
   (engine/schema2d.js). A Mastery & Review page: each step is one scored
   question set. The right-hand band lists the set's questions as chips (the
   beats sweep through them); the left half draws a small picture of the ideas
   the set tests — a 1:N with its keys, a table splitting along a dependency, a
   mini star, an item collection and an index, a fraud ring walked hop by hop,
   expand/contract on a live column, a narrowing funnel, a ledger beside a
   booking table.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'foundations', 'normalization', 'dimensional', 'nosql', 'graph',
   'evolution', 'analytics', 'apppatterns'. Unknown views fall back to
   'foundations'. */

import { tableCard, connector, chip, band, caption, assemble } from '../engine/schema2d.js';

/* the question list for each set — must match the beats in content/modeling-quiz.js */
const SETS = {
  foundations: { label: 'Set 1 · Foundations & ER', qs: ['Q1 · FK on the many side', 'Q2 · a key that changes', 'Q3 · NULL in WHERE', 'Q4 · a weak entity’s key', 'Q5 · money and floats', 'Q6 · participation', 'Q7 · 1:1 needs UNIQUE'] },
  normalization: { label: 'Set 2 · Normalization', qs: ['Q1 · part of the key', 'Q2 · a fact with no home', 'Q3 · 3NF on purpose', 'Q4 · two independent lists', 'Q5 · find the key', 'Q6 · measure first', 'Q7 · a list in a cell'] },
  dimensional: { label: 'Set 3 · Dimensional', qs: ['Q1 · two grains in one table', 'Q2 · a semi-additive balance', 'Q3 · as-was and as-is', 'Q4 · one calendar, two roles', 'Q5 · fan-out through a bridge', 'Q6 · what did not happen', 'Q7 · compare two processes'] },
  nosql: { label: 'Set 4 · NoSQL', qs: ['Q1 · newest orders first', 'Q2 · an array that grows', 'Q3 · a date as partition key', 'Q4 · across every customer', 'Q5 · a viral like count', 'Q6 · fan out on write?', 'Q7 · a sensor that never stops'] },
  graph: { label: 'Set 5 · Graph', qs: ['Q1 · four hops, fast', 'Q2 · a tree read on every page', 'Q3 · a fact about a fact', 'Q4 · matches that chain', 'Q5 · a fact nobody stored', 'Q6 · one wrong definition'] },
  evolution: { label: 'Set 6 · Evolution', qs: ['Q1 · rename with no downtime', 'Q2 · consumers upgrade first', 'Q3 · reproduce April’s report', 'Q4 · states between polls', 'Q5 · retention without DELETE', 'Q6 · a buggy projection', 'Q7 · a new dedupe rule'] },
  analytics: { label: 'Set 7 · Product analytics', qs: ['Q1 · MAU without the scan', 'Q2 · two D7 retentions', 'Q3 · a weekly funnel', 'Q4 · count the sessions', 'Q5 · logged out, then in', 'Q6 · the unit of analysis', 'Q7 · events that arrive late', 'Q8 · a top-3 that flickers'] },
  apppatterns: { label: 'Set 8 · App patterns', qs: ['Q1 · two guests, one room', 'Q2 · a retried transfer', 'Q3 · a cross-tenant pointer', 'Q4 · ids that leak volume', 'Q5 · sign up again', 'Q6 · whose yesterday?', 'Q7 · comments on anything', 'Q8 · a fired employee'] },
};

/* the right-hand question panel: a band with one chip per question */
function questionPanel(set) {
  const n = set.qs.length;
  let s = band(640, 40, 370, 520, set.label, { sub: `${n} scenario questions · scored below`, delay: 0.05 });
  const gap = n >= 8 ? 56 : n === 7 ? 62 : 68;
  set.qs.forEach((q, i) => {
    s += chip(825, 124 + i * gap, q, { icon: 'target', iconVar: '--accent', w: 320, delay: 0.25 + i * 0.07 });
  });
  return s;
}

/* a node drawn as a chip, with left/right anchors for connectors */
function node(cx, cy, text, w, delay, iconVar = '--violet') {
  return {
    svg: chip(cx, cy, text, { icon: 'app', iconVar, w, delay }),
    l: { x: cx - w / 2, y: cy, side: 'left' }, r: { x: cx + w / 2, y: cy, side: 'right' },
  };
}

export function renderModelingQuizScene(snap, opts = {}) {
  const view = SETS[snap.view] ? snap.view : 'foundations';
  const set = SETS[view];
  let body = questionPanel(set);
  const CX = 320; // centre of the left-hand picture

  if (view === 'foundations') {
    const cust = tableCard(40, 80, { name: 'customers', icon: 'app', tone: 'green', w: 250, delay: 0.1, cols: [
      { name: 'customer_id', type: 'bigint', key: true },
      { name: 'email', type: 'text · UNIQUE' },
      { name: 'name', type: 'text' },
    ] });
    const ord = tableCard(350, 210, { name: 'orders', icon: 'database', tone: 'accent', w: 250, delay: 0.3, cols: [
      { name: 'order_id', type: 'bigint', key: true },
      { name: 'customer_id', type: 'NOT NULL', fk: true },
      { name: 'total_cents', type: 'int' },
    ] });
    body += cust.svg + ord.svg;
    body += connector({ x: cust.right, y: cust.rowCy(0), side: 'right' }, { x: ord.left, y: ord.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.8 }).svg;
    body += chip(165, 300, 'NULL <> x is UNKNOWN', { icon: 'alert', iconVar: '--amber', w: 220, delay: 1.0 });
    body += chip(475, 420, 'FK on the many side', { icon: 'merge', iconVar: '--accent', w: 200, delay: 1.1 });
    body += caption(CX, 540, 'Keys, cardinality and NULLs: the floor every later model stands on.', { delay: 1.3 });
  }

  else if (view === 'normalization') {
    const wide = tableCard(40, 80, { name: 'enrollments_wide', icon: 'grid', tone: 'rose', w: 260, delay: 0.1, cols: [
      { name: 'student_id', type: 'PK', key: true },
      { name: 'course_id', type: 'PK', key: true },
      { name: 'grade', type: 'text' },
      { name: 'course_title', type: 'text', hot: true },
    ] });
    const enr = tableCard(370, 60, { name: 'enrollments', icon: 'grid', tone: 'accent', w: 230, delay: 0.4, cols: [
      { name: 'student_id', type: 'PK', key: true },
      { name: 'course_id', type: 'PK · FK', key: true },
      { name: 'grade', type: 'text' },
    ] });
    const crs = tableCard(370, 280, { name: 'courses', icon: 'folder', tone: 'green', w: 230, delay: 0.6, cols: [
      { name: 'course_id', type: 'PK', key: true },
      { name: 'course_title', type: 'text' },
    ] });
    body += wide.svg + enr.svg + crs.svg;
    body += connector({ x: wide.right, y: wide.rowCy(2), side: 'right' }, { x: enr.left, y: enr.rowCy(2), side: 'left' }, { delay: 0.9 }).svg;
    body += connector({ x: wide.right, y: wide.rowCy(3), side: 'right' }, { x: crs.left, y: crs.rowCy(1), side: 'left' }, { delay: 1.0 }).svg;
    body += chip(170, 300, 'course_id → course_title', { icon: 'merge', iconVar: '--red', w: 240, delay: 1.1 });
    body += chip(170, 350, '2NF · 3NF · BCNF · 4NF', { icon: 'layers', iconVar: '--violet', w: 220, delay: 1.2 });
    body += caption(CX, 540, 'Find the determinant, and the normal form names itself.', { delay: 1.4 });
  }

  else if (view === 'dimensional') {
    const fact = tableCard(220, 190, { name: 'fact_sales', icon: 'database', tone: 'accent', w: 190, delay: 0.1, cols: [
      { name: 'date_key', type: 'FK', fk: true },
      { name: 'product_key', type: 'FK', fk: true },
      { name: 'customer_key', type: 'FK', fk: true },
      { name: 'revenue', type: 'num' },
    ] });
    const date = tableCard(30, 50, { name: 'dim_date', icon: 'clock', tone: 'violet', w: 160, delay: 0.3, cols: [
      { name: 'date_key', type: 'PK', key: true },
      { name: 'fiscal_qtr', type: 'text' },
    ] });
    const prod = tableCard(440, 50, { name: 'dim_product', icon: 'folder', tone: 'amber', w: 170, delay: 0.4, cols: [
      { name: 'product_key', type: 'PK', key: true },
      { name: 'category', type: 'text' },
    ] });
    const cust = tableCard(30, 400, { name: 'dim_customer', icon: 'app', tone: 'green', w: 170, delay: 0.5, cols: [
      { name: 'customer_key', type: 'PK', key: true },
      { name: 'region', type: 'T2' },
    ] });
    body += fact.svg + date.svg + prod.svg + cust.svg;
    body += connector({ x: fact.left, y: fact.rowCy(0), side: 'left' }, { x: date.right, y: date.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 0.8 }).svg;
    body += connector({ x: fact.right, y: fact.rowCy(1), side: 'right' }, { x: prod.left, y: prod.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += connector({ x: fact.left, y: fact.rowCy(2), side: 'left' }, { x: cust.right, y: cust.rowCy(0), side: 'right' }, { from: 'many', to: 'one', delay: 1.0 }).svg;
    body += chip(315, 400, 'grain: one order line', { icon: 'grid', iconVar: '--violet', w: 200, delay: 1.1 });
    body += chip(500, 250, 'SCD: per attribute', { icon: 'clock', iconVar: '--amber', w: 180, delay: 1.2 });
    body += caption(CX, 540, 'Grain first; then additivity, history and every join’s fan-out.', { delay: 1.4 });
  }

  else if (view === 'nosql') {
    const coll = tableCard(40, 70, { name: 'PK = CUST#42', icon: 'database', tone: 'accent', w: 290, delay: 0.1, cols: [
      { name: 'ORDER#2024-05-28', type: 'SK' },
      { name: 'ORDER#2024-06-01', type: 'SK' },
      { name: 'ORDER#2024-06-03', type: 'SK', hot: true },
      { name: 'PROFILE', type: 'SK' },
    ] });
    const gsi = tableCard(380, 300, { name: 'GSI1 · STATUS#late', icon: 'search', tone: 'violet', w: 230, delay: 0.5, cols: [
      { name: 'ORDER#9001', type: 'CUST#42' },
      { name: 'ORDER#9017', type: 'CUST#77' },
    ] });
    body += coll.svg + gsi.svg;
    body += chip(185, 280, 'Query ↓ · Limit 20', { icon: 'search', iconVar: '--accent', w: 190, delay: 0.9 });
    body += chip(185, 330, 'hot key → shard #0–#9', { icon: 'alert', iconVar: '--red', w: 210, delay: 1.0 });
    body += chip(185, 380, 'bucket + TTL + rollups', { icon: 'clock', iconVar: '--amber', w: 210, delay: 1.1 });
    body += chip(495, 120, 'one request per pattern', { icon: 'target', iconVar: '--green', w: 220, delay: 1.2 });
    body += caption(CX, 540, 'List the access patterns, then turn each one into a key or an index.', { delay: 1.4 });
  }

  else if (view === 'graph') {
    const a = node(110, 100, 'acct:A', 130, 0.1, '--red');
    const d = node(330, 100, 'device:D7', 150, 0.25);
    const b = node(520, 200, 'acct:B', 130, 0.4);
    const c9 = node(330, 300, 'card:C9', 140, 0.55);
    const c = node(110, 300, 'acct:C', 130, 0.7);
    body += connector(a.r, d.l, { label: 'USES', delay: 0.9 }).svg;
    body += connector(d.r, b.l, { delay: 1.0 }).svg;
    body += connector(b.l, c9.r, { delay: 1.1 }).svg;
    body += connector(c9.l, c.r, { label: 'PAYS_WITH', delay: 1.2 }).svg;
    body += a.svg + d.svg + b.svg + c9.svg + c.svg;
    body += chip(320, 410, 'closure table · reify · golden record', { icon: 'layers', iconVar: '--violet', w: 340, delay: 1.3 });
    body += chip(320, 460, 'deep hops: graph · one hop: SQL', { icon: 'merge', iconVar: '--accent', w: 300, delay: 1.4 });
    body += caption(CX, 540, 'Depth decides the model: traversal cost follows the neighbourhood.', { delay: 1.5 });
  }

  else if (view === 'evolution') {
    body += band(30, 60, 180, 150, 'Expand', { sub: 'additive only', delay: 0.1 });
    body += band(225, 60, 180, 150, 'Transition', { sub: 'both shapes live', delay: 0.2 });
    body += band(420, 60, 180, 150, 'Contract', { sub: 'a later release', delay: 0.3 });
    body += chip(120, 160, 'ADD display_name', { icon: 'check', iconVar: '--green', w: 160, delay: 0.5 });
    body += chip(315, 160, 'dual-write · backfill', { icon: 'merge', iconVar: '--amber', w: 166, delay: 0.6 });
    body += chip(510, 160, 'DROP fullname', { icon: 'trash', iconVar: '--red', w: 150, delay: 0.7 });
    const users = tableCard(40, 260, { name: 'users', icon: 'app', tone: 'accent', w: 250, delay: 0.8, cols: [
      { name: 'user_id', type: 'bigint', key: true },
      { name: 'fullname', type: 'text' },
      { name: 'display_name', type: 'text', hot: true },
    ] });
    body += users.svg;
    body += chip(465, 290, 'valid + transaction time', { icon: 'clock', iconVar: '--violet', w: 230, delay: 1.0 });
    body += chip(465, 340, 'CDC from the WAL', { icon: 'listOrdered', iconVar: '--accent', w: 230, delay: 1.1 });
    body += chip(465, 390, 'DROP PARTITION, not DELETE', { icon: 'layers', iconVar: '--green', w: 230, delay: 1.2 });
    body += caption(CX, 540, 'Every state in between must work for the oldest code still running.', { delay: 1.4 });
  }

  else if (view === 'analytics') {
    body += band(30, 60, 580, 56, 'viewed · 4,000', { delay: 0.1 });
    body += band(85, 128, 470, 56, 'added to cart · 2,600', { delay: 0.25 });
    body += band(140, 196, 360, 56, 'purchased · 1,700', { delay: 0.4 });
    body += chip(175, 310, 'gap > 30 min → new session', { icon: 'clock', iconVar: '--amber', w: 260, delay: 0.7 });
    body += chip(465, 310, 'D7: exact day ≠ within 7', { icon: 'grid', iconVar: '--violet', w: 240, delay: 0.8 });
    body += chip(175, 360, 'hash(user) → analyse users', { icon: 'split', iconVar: '--accent', w: 260, delay: 0.9 });
    body += chip(465, 360, 'event time + lookback', { icon: 'listOrdered', iconVar: '--green', w: 240, delay: 1.0 });
    body += chip(175, 410, 'device_id → user_id map', { icon: 'app', iconVar: '--accent', w: 260, delay: 1.1 });
    body += chip(465, 410, 'snapshot + today = MAU', { icon: 'layers', iconVar: '--violet', w: 240, delay: 1.2 });
    body += caption(CX, 540, 'Unit, window, day boundary, denominator: write all four next to every metric.', { delay: 1.4 });
  }

  else { // apppatterns
    const post = tableCard(30, 70, { name: 'postings', icon: 'scroll', tone: 'green', w: 270, delay: 0.1, cols: [
      { name: 'T1 · ada:usd', type: '−2500' },
      { name: 'T1 · ben:usd', type: '+2500' },
      { name: 'T2 · ada:usd', type: '−2500', hot: true },
      { name: 'T2 · ben:usd', type: '+2500', hot: true },
    ] });
    const book = tableCard(340, 70, { name: 'bookings', icon: 'clock', tone: 'amber', w: 270, delay: 0.4, cols: [
      { name: 'room 12 · [14,16)', type: 'June' },
      { name: 'room 12 · [15,17)', type: 'June', hot: true },
    ] });
    body += post.svg + book.svg;
    body += chip(165, 290, 'idem key UNIQUE', { icon: 'key', iconVar: '--amber', w: 180, delay: 0.8 });
    body += chip(475, 230, 'EXCLUDE overlapping stays', { icon: 'lock', iconVar: '--green', w: 250, delay: 0.9 });
    body += chip(165, 360, 'FK (tenant_id, user_id)', { icon: 'merge', iconVar: '--accent', w: 230, delay: 1.0 });
    body += chip(465, 360, 'UNIQUE … WHERE live', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
    body += chip(165, 410, 'day boundary: Asia/Tokyo', { icon: 'globe', iconVar: '--violet', w: 230, delay: 1.2 });
    body += chip(465, 410, 'cache TTL ≤ revoke SLA', { icon: 'lock', iconVar: '--red', w: 220, delay: 1.3 });
    body += caption(CX, 540, 'Put the rule where the database can refuse to break it.', { delay: 1.5 });
  }

  return assemble({ slug: 'modeling-quiz', aria: `Question set: ${set.label}`, body, note: snap.note });
}
