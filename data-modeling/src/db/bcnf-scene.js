/* bcnf-scene.js — the "Boyce–Codd Normal Form" scene, on the flat schema CANVAS
   (engine/schema2d.js). Hero visual is DECOMPOSITION: a teaching table with
   overlapping candidate keys where instructor → course (a non-key determinant,
   tinted rose + an alert chip), split into teaches(instructor → course) and
   enrolment(student, instructor) joined by a foreign-key connector.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'table', 'problem', 'rule', 'bcnf', 'lossless', 'tradeoff',
   'synthesis', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* the all-key teaching table — every column is part of some candidate key. */
const TEACHING = [
  { name: 'student', type: 'text', key: true },
  { name: 'course', type: 'text', key: true },
  { name: 'instructor', type: 'text' },
];
/* decomposed: the determinant gets its own table and becomes the key. */
const TEACHES = [
  { name: 'instructor', type: 'text', key: true },
  { name: 'course', type: 'text' },
];
const ENROLMENT = [
  { name: 'student', type: 'text', key: true },
  { name: 'instructor', type: 'text', fk: true },
];

export function renderBcnfScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── single-table views: table / problem ───────────────────────────────── */
  if (view === 'table' || view === 'problem') {
    const problem = view === 'problem';
    // in problem view, tint the instructor row (the non-key determinant's target
    // of trouble) and the course it determines.
    const cols = TEACHING.map((c, i) => ({ ...c, hot: problem && (i === 1 || i === 2) }));
    const x = 330, y = 170, w = 300;
    const card = tableCard(x, y, { name: 'teaching', icon: 'book', tone: problem ? 'rose' : 'accent', cols, w });
    body += card.svg;

    if (problem) {
      body += chip(card.right + 158, card.rowCy(2), 'determinant, not a key', { icon: 'alert', iconVar: '--red', w: 236, delay: 0.7 });
      // show the offending dependency as a ghost arrow instructor → course
      body += connector(
        { x: card.right, y: card.rowCy(2), side: 'right' },
        { x: card.right, y: card.rowCy(1), side: 'right' },
        { delay: 0.5, ghost: true, label: 'instructor → course' }).svg;
      body += caption(card.cx, card.bottom + 44, 'instructor → course, yet instructor is not a candidate key — so the pair repeats on every student row.', { delay: 0.95 });
    } else {
      body += chip(card.left - 150, card.rowCy(0), '(student, course)', { icon: 'key', iconVar: '--amber', w: 184, delay: 0.6 });
      body += chip(card.left - 150, card.rowCy(2), '(student, instructor)', { icon: 'key', iconVar: '--amber', w: 204, delay: 0.75 });
      body += caption(card.cx, card.bottom + 44, 'Two overlapping candidate keys share student — so every column is prime, and the table is already in 3NF.', { delay: 0.95 });
    }
    return assemble({ slug: 'bcnf', aria: 'A teaching table with overlapping candidate keys', body, note: snap.note });
  }

  /* ── lossless: the binary test, a good split beside a lossy one ─────────── */
  if (view === 'lossless') {
    body += band(24, 40, 486, 330, 'Split on instructor', { sub: 'R1 ∩ R2 = {instructor}, and instructor → course', delay: 0 });
    body += band(530, 40, 486, 470, 'Split on student', { sub: 'R1 ∩ R2 = {student}, which determines neither side', delay: 0.15 });
    const en = tableCard(42, 120, { name: 'enrolment', icon: 'listOrdered', tone: 'accent', w: 214, delay: 0.2, cols: [
      { name: 'student', type: 'text', key: true }, { name: 'instructor', type: 'text', fk: true }] });
    const te = tableCard(278, 120, { name: 'teaches', icon: 'book', tone: 'green', w: 214, delay: 0.3, cols: [
      { name: 'instructor', type: 'text', key: true }, { name: 'course', type: 'text' }] });
    const tk = tableCard(548, 120, { name: 'takes', icon: 'listOrdered', tone: 'slate', w: 214, delay: 0.4, cols: [
      { name: 'student', type: 'text', key: true }, { name: 'course', type: 'text', key: true }] });
    const tb = tableCard(784, 120, { name: 'taught_by', icon: 'app', tone: 'slate', w: 214, delay: 0.5, cols: [
      { name: 'student', type: 'text', key: true }, { name: 'instructor', type: 'text', key: true }] });
    body += en.svg + te.svg + tk.svg + tb.svg;
    body += connector({ x: en.right, y: en.rowCy(1), side: 'right' }, { x: te.left, y: te.rowCy(0), side: 'left' }, { from: 'many', to: 'one', delay: 0.7 }).svg;
    body += chip(267, 310, 'lossless: the key of teaches', { icon: 'check', iconVar: '--green', w: 270, delay: 1.0 });
    const jn = tableCard(613, 290, { name: 'joined on student', icon: 'merge', tone: 'rose', w: 320, delay: 0.9, cols: [
      { name: 'Ana · Databases · Lang' },
      { name: 'Ana · Databases · Okoye', hot: true },
      { name: 'Ana · Math · Lang', hot: true },
      { name: 'Ana · Math · Okoye' }] });
    body += jn.svg;
    body += chip(267, 420, 'R1 ∩ R2 → R1 or R1 ∩ R2 → R2', { icon: 'key', iconVar: '--amber', w: 300, delay: 1.2 });
    body += caption(VW / 2, 556, 'A binary split is lossless exactly when the shared columns are a key of one side. Split on student and the join invents rows.', { delay: 1.4 });
    return assemble({ slug: 'bcnf', aria: 'Lossless versus lossy decomposition of the teaching table', body, note: snap.note });
  }

  /* ── synthesis: BCNF decomposition vs 3NF synthesis, two lanes ─────────── */
  if (view === 'synthesis') {
    body += band(50, 40, 940, 210, 'BCNF decomposition', { sub: 'pick a violating X → Y, split into (X ∪ Y) and (R − Y), repeat', delay: 0 });
    body += band(50, 280, 940, 210, '3NF synthesis', { sub: 'from a minimal cover: one table per FD, add a key table if none holds a key, drop contained tables', delay: 0.2 });
    body += chip(190, 140, 'teaching(S, C, I)', { icon: 'grid', w: 190, delay: 0.3 });
    body += chip(470, 140, 'violator: I → C', { icon: 'alert', iconVar: '--red', w: 180, delay: 0.45 });
    body += chip(790, 140, 'teaches(I, C) + enrolment(S, I)', { icon: 'layers', w: 300, delay: 0.6 });
    body += chip(390, 205, 'always lossless', { icon: 'check', iconVar: '--green', w: 180, delay: 0.8 });
    body += chip(650, 205, 'may lose an FD', { icon: 'alert', iconVar: '--red', w: 180, delay: 0.9 });
    body += chip(205, 380, 'cover: SC → I, I → C', { icon: 'merge', w: 220, delay: 0.5 });
    body += chip(480, 380, '(S, C, I) + (I, C)', { icon: 'layers', w: 190, delay: 0.65 });
    body += chip(780, 380, '(I, C) inside (S, C, I): drop it', { icon: 'chevron', w: 300, delay: 0.8 });
    body += chip(390, 445, 'lossless', { icon: 'check', iconVar: '--green', w: 140, delay: 1.0 });
    body += chip(650, 445, 'preserves every FD', { icon: 'check', iconVar: '--green', w: 200, delay: 1.1 });
    body += caption(VW / 2, 540, 'S = student, C = course, I = instructor. BCNF splits teaching and loses SC → I; synthesis keeps teaching whole, in 3NF.', { delay: 1.3 });
    return assemble({ slug: 'bcnf', aria: 'BCNF decomposition compared with 3NF synthesis', body, note: snap.note });
  }

  /* ── decomposition views: bcnf / tradeoff / recap ──────────────────────── */
  if (view === 'bcnf' || view === 'tradeoff' || view === 'recap') {
    const enrol = tableCard(150, 200, { name: 'enrolment', icon: 'listOrdered', tone: 'accent', cols: ENROLMENT, w: 250 });
    const teaches = tableCard(630, 200, { name: 'teaches', icon: 'book', tone: 'green', cols: TEACHES, w: 250 });
    body += enrol.svg + teaches.svg;

    // many enrolments → one instructor, carried by the FK on instructor
    body += connector(
      { x: enrol.right, y: enrol.rowCy(1), side: 'right' },
      { x: teaches.left, y: teaches.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', label: 'N : 1', delay: 0.7 }).svg;

    if (view === 'recap') {
      body += chip(enrol.cx, 420, 'every determinant a key', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
      body += chip(teaches.cx, 420, 'instructor → course', { icon: 'check', iconVar: '--green', w: 200, delay: 1.2 });
      body += caption(VW / 2, 500, 'teaches keys on instructor, enrolment keys on student — no non-key determinant remains. BCNF reached.', { delay: 1.5 });
    } else if (view === 'tradeoff') {
      body += chip(VW / 2, 420, '(student, course) → instructor now spans both tables', { icon: 'alert', iconVar: '--amber', w: 404, delay: 1.0 });
      body += caption(VW / 2, 500, 'BCNF removes the last redundancy — but this dependency is no longer checkable in one table. Sometimes 3NF is kept.', { delay: 1.3 });
    } else {
      body += caption(VW / 2, 480, 'instructor → course gets its own table, so the determinant becomes the key. The join on instructor is lossless.', { delay: 1.2 });
    }
    return assemble({ slug: 'bcnf', aria: 'teaching decomposed into enrolment and teaches by a foreign key', body, note: snap.note });
  }

  /* ── rule view: every determinant must be a candidate key ──────────────── */
  const TESTS = [
    { y: 110, x: '(student, course)', arrow: '→  instructor, …', verdict: 'is a candidate key', ok: true },
    { y: 290, x: 'instructor', arrow: '→  course', verdict: 'is NOT a candidate key', ok: false },
  ];
  body += band(90, 40, VW - 180, 56, 'BCNF — for every X → Y, X must be a candidate key', { sub: 'the stricter clause 3NF almost reaches', delay: 0 });
  TESTS.forEach((t, k) => {
    const d = 0.3 + k * 0.3;
    body += band(90, t.y, VW - 180, 150, `${t.x}   ${t.arrow}`, { sub: t.ok ? 'determinant identifies the row' : 'determinant cannot identify the row — the defect', delay: d });
    body += chip(VW - 200, t.y + 75, t.verdict, {
      icon: t.ok ? 'check' : 'alert',
      iconVar: t.ok ? '--green' : '--red',
      w: t.ok ? 192 : 224, delay: d + 0.25,
    });
  });
  body += caption(VW / 2, 540, 'One failing dependency is enough: instructor → course with instructor no key means the table fails BCNF.', { delay: 1.1 });
  return assemble({ slug: 'bcnf', aria: 'The BCNF determinant test', body, note: snap.note });
}
