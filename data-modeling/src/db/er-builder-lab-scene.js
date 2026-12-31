/* er-builder-lab-scene.js — the "ER Builder Lab" scene, on the flat schema
   CANVAS (engine/schema2d.js). One sentence of library requirements is built
   into an entity-relationship model: Member drops in, Book joins it, the borrows
   relationship is drawn with crow's-foot cardinality, the many-to-many resolves
   into an associative Loan entity, and the finished three-entity model is read
   back. Motion is CSS, keyed off a fresh mount each step: cards rise in, rows
   slide in, connectors self-draw, chips pop. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'requirements', 'member', 'book', 'relate', 'resolve', 'query', 'recap'.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

/* the two real-world entities, built once and reused across the later views */
const MEMBER_COLS = [
  { name: 'member_id', type: 'int', key: true },
  { name: 'name', type: 'text' },
  { name: 'email', type: 'text' },
  { name: 'joined', type: 'date' },
];
const BOOK_COLS = [
  { name: 'book_id', type: 'int', key: true },
  { name: 'title', type: 'text' },
  { name: 'author', type: 'text' },
  { name: 'isbn', type: 'char(13)' },
];
/* the associative entity that resolves the M:N */
const LOAN_COLS = [
  { name: 'loan_id', type: 'int', key: true },
  { name: 'member_id', type: 'int', fk: true },
  { name: 'book_id', type: 'int', fk: true },
  { name: 'checkout_date', type: 'date' },
  { name: 'due_date', type: 'date' },
];
/* from the 'query' step on, Loan also records when the book came back */
const LOAN_COLS_R = [...LOAN_COLS, { name: 'return_date', type: 'date?' }];

/* sample rows for the 'query' view — the same data as the SQL task */
const MEMBERS = [['Ada', '2'], ['Ben', '1'], ['Cy', '1'], ['Dee', '0'], ['Eve', '0']];
const LOANS = [
  ['1', 'Ada', 'Dune', '03-15', '03-10'], ['2', 'Ada', 'Dune', '04-03', 'NULL'], ['3', 'Ada', 'Emma', '04-05', 'NULL'],
  ['4', 'Ben', 'Ulysses', '03-19', 'NULL'], ['5', 'Cy', 'Beloved', '03-16', '03-14'], ['6', 'Cy', 'Kindred', '04-08', 'NULL'],
  ['7', 'Eve', 'Emma', '02-15', '02-12'],
];

export function renderErBuilderLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── requirements: the sentence, nouns flagged as candidate entities ────── */
  if (view === 'requirements') {
    body += band(120, 150, VW - 240, 150, 'Requirements', { sub: 'members borrow books · a loan links one member to one book · records checkout & due dates', delay: 0 });
    const nouns = [
      { t: 'member', ic: 'app', iv: '--accent' },
      { t: 'book', ic: 'book', iv: '--violet' },
      { t: 'loan', ic: 'merge', iv: '--amber' },
    ];
    const gap = 230, startX = VW / 2 - (nouns.length - 1) * gap / 2;
    nouns.forEach((n, i) => { body += chip(startX + i * gap, 370, n.t, { icon: n.ic, iconVar: n.iv, w: 160, delay: 0.5 + i * 0.14 }); });
    body += caption(VW / 2, 450, 'Underline the nouns: member, book and loan are the things the library keeps facts about — the candidate entities.', { delay: 1.1 });
    return assemble({ slug: 'er-builder-lab', aria: 'The requirements sentence with its nouns flagged as entities', body, note: snap.note });
  }

  /* ── member: the first entity dropped in with its attributes and key ────── */
  if (view === 'member') {
    const member = tableCard(395, 150, { name: 'Member', icon: 'app', tone: 'accent', cols: MEMBER_COLS, w: 260 });
    body += member.svg;
    body += chip(member.cx, member.top - 28, 'entity 1', { icon: 'grid', iconVar: '--accent', w: 130, delay: 0.7 });
    body += chip(member.right + 130, member.rowCy(0), 'primary key', { icon: 'key', iconVar: '--amber', w: 164, delay: 0.95 });
    body += connector(
      { x: member.right, y: member.rowCy(0), side: 'right' },
      { x: member.right + 24, y: member.rowCy(0), side: 'left' },
      { delay: 0.9, ghost: true }).svg;
    body += caption(VW / 2, member.bottom + 54, 'Member: a box, three attributes, and member_id as the primary key — the stable handle a relationship will later grab.', { delay: 1.2 });
    return assemble({ slug: 'er-builder-lab', aria: 'The Member entity with its attributes and primary key', body, note: snap.note });
  }

  /* ── book: two independent entities, not yet linked ────────────────────── */
  if (view === 'book') {
    const member = tableCard(110, 170, { name: 'Member', icon: 'app', tone: 'accent', cols: MEMBER_COLS, w: 260 });
    const book = tableCard(670, 170, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_COLS, w: 260, delay: 0.3 });
    body += member.svg + book.svg;
    body += chip(member.cx, member.top - 28, 'entity 1', { icon: 'grid', iconVar: '--accent', w: 130, delay: 0.7 });
    body += chip(book.cx, book.top - 28, 'entity 2', { icon: 'grid', iconVar: '--violet', w: 130, delay: 0.9 });
    body += caption(VW / 2, 540, 'Book is built the same way, with its own primary key. The two boxes sit independent — nothing yet connects a member to a book.', { delay: 1.2 });
    return assemble({ slug: 'er-builder-lab', aria: 'Member and Book as two independent entities', body, note: snap.note });
  }

  /* ── relate: the borrows relationship, crow's-foot at both ends (M:N) ───── */
  if (view === 'relate') {
    const member = tableCard(110, 190, { name: 'Member', icon: 'app', tone: 'accent', cols: MEMBER_COLS, w: 250 });
    const book = tableCard(680, 190, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_COLS, w: 250 });
    body += member.svg + book.svg;
    body += connector(
      { x: member.right, y: member.rowCy(0), side: 'right' },
      { x: book.left, y: book.rowCy(0), side: 'left' },
      { from: 'many', to: 'many', label: 'borrows', delay: 0.8 }).svg;
    body += chip(VW / 2, member.top - 30, 'M : N', { icon: 'alert', iconVar: '--red', w: 110, delay: 1.3 });
    body += caption(VW / 2, member.bottom + 54, 'A crow’s-foot at each end: one member borrows many books, one book is borrowed by many members. M:N has nowhere to store the loan dates.', { delay: 1.5 });
    return assemble({ slug: 'er-builder-lab', aria: 'A many-to-many borrows relationship between Member and Book', body, note: snap.note });
  }

  /* ── resolve: the Loan associative entity splits M:N into two 1:N links ── */
  if (view === 'resolve') {
    const member = tableCard(70, 150, { name: 'Member', icon: 'app', tone: 'accent', cols: MEMBER_COLS, w: 240 });
    const book = tableCard(730, 150, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_COLS, w: 240 });
    const loan = tableCard(390, 300, { name: 'Loan', icon: 'merge', tone: 'amber', cols: LOAN_COLS, w: 260, delay: 0.5 });
    body += member.svg + book.svg + loan.svg;
    // one Member has many Loans
    body += connector(
      { x: member.right, y: member.rowCy(0), side: 'right' },
      { x: loan.left, y: loan.rowCy(1), side: 'left' },
      { from: 'one', to: 'many', label: '1 : N', delay: 0.95 }).svg;
    // one Book has many Loans
    body += connector(
      { x: book.left, y: book.rowCy(0), side: 'left' },
      { x: loan.right, y: loan.rowCy(2), side: 'right' },
      { from: 'one', to: 'many', label: '1 : N', delay: 1.1 }).svg;
    body += chip(loan.cx, loan.top - 28, 'associative entity', { icon: 'merge', iconVar: '--amber', w: 216, delay: 1.5 });
    body += caption(VW / 2, loan.bottom + 44, 'Loan is the pairing: two foreign keys, plus checkout_date and due_date. The M:N becomes two 1:N links, each crow’s-foot on Loan.', { delay: 1.7 });
    return assemble({ slug: 'er-builder-lab', aria: 'The Loan associative entity resolving the many-to-many into two one-to-many links', body, note: snap.note });
  }

  /* ── query: member LEFT JOIN loan, the return_date test in ON ─────────── */
  if (view === 'query') {
    const mg = grid(24, 84, {
      name: 'member', icon: 'app', tone: 'accent',
      cols: [{ h: 'name', w: 70 }, { h: 'on loan', w: 76, end: true }],
      rows: MEMBERS.map(r => ({ key: 'm-' + r[0].toLowerCase(), c: [r[0], { t: r[1], bg: r[1] === '0' ? 'amber' : 'green' }] })),
    });
    const lg = grid(222, 84, {
      name: 'loan', icon: 'merge', tone: 'amber', delay: 0.3,
      cols: [{ h: 'loan', w: 46 }, { h: 'member', w: 70 }, { h: 'book', w: 84 }, { h: 'due', w: 62 }, { h: 'return_date', w: 104 }],
      rows: LOANS.map(r => ({ key: 'l' + r[0], c: r.map((v, j) => j === 4 && v === 'NULL' ? { t: v, bg: 'accent' } : v) })),
    });
    body += mg.svg + lg.svg;
    const q = sqlCard(632, 84, { name: 'on-loan query', w: 384, delay: 0.6, lines: [
      'SELECT m.name, COUNT(l.loan_id)',
      'FROM member m',
      'LEFT JOIN loan l',
      '  ON l.member_id = m.member_id',
      ' AND l.return_date IS NULL',
      'GROUP BY m.member_id, m.name',
    ] });
    body += q.svg;
    body += chip(q.cx, q.bottom + 44, 'WHERE: Eve vanishes', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.2 });
    body += chip(q.cx, q.bottom + 90, 'COUNT(*): Dee shows 1', { icon: 'alert', iconVar: '--red', w: 250, delay: 1.35 });
    body += caption(VW / 2, 566, 'Every member keeps a row: the return_date test filters loans in ON, and COUNT(l.loan_id) is 0 when nothing matched.', { delay: 1.6 });
    return assemble({ slug: 'er-builder-lab', aria: 'Members left-joined to their open loans, with zero counts kept', body, note: snap.note });
  }

  /* ── recap: the finished three-entity model ────────────────────────────── */
  const member = tableCard(70, 120, { name: 'Member', icon: 'app', tone: 'accent', cols: MEMBER_COLS, w: 240 });
  const book = tableCard(730, 120, { name: 'Book', icon: 'book', tone: 'violet', cols: BOOK_COLS, w: 240 });
  const loan = tableCard(390, 250, { name: 'Loan', icon: 'merge', tone: 'green', cols: LOAN_COLS_R, w: 260, delay: 0.5 });
  body += member.svg + book.svg + loan.svg;
  body += connector(
    { x: member.right, y: member.rowCy(0), side: 'right' },
    { x: loan.left, y: loan.rowCy(1), side: 'left' },
    { from: 'one', to: 'many', label: '1 : N', delay: 0.95 }).svg;
  body += connector(
    { x: book.left, y: book.rowCy(0), side: 'left' },
    { x: loan.right, y: loan.rowCy(2), side: 'right' },
    { from: 'one', to: 'many', label: '1 : N', delay: 1.1 }).svg;
  const checks = ['3 entities', '2 relations', 'no M:N left'];
  const gap = 210, startX = VW / 2 - (checks.length - 1) * gap / 2;
  checks.forEach((t, i) => { body += chip(startX + i * gap, loan.bottom + 40, t, { icon: 'check', iconVar: '--green', w: 180, delay: 1.5 + i * 0.14 }); });
  body += caption(VW / 2, loan.bottom + 86, 'Things are entities, the event is a junction, and every link is counted — each box becomes a table, each 1:N a foreign key.', { delay: 2.0 });
  return assemble({ slug: 'er-builder-lab', aria: 'The finished three-entity library model: Member and Book joined through Loan', body, note: snap.note });
}
