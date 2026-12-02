/* cdc-modeling-scene.js — "Change Data Capture Modeling" on the evolution canvas
   (engine/time2d.js). The transaction log as an append-only stream of I/U/D events
   that flow from a source database to downstream derived copies.

   Views: 'source', 'polling', 'log', 'stream', 'concerns', 'recap'. Unknown → recap. */

import { box, logStack, connector, chip, band, caption, assemble, VW, VH } from '../engine/time2d.js';

const LOG_EVENTS = [
  { t: '#101', label: 'orders(42)', kind: 'insert', locked: true },
  { t: '#102', label: 'orders(42) status', kind: 'update', locked: true },
  { t: '#103', label: 'orders(43)', kind: 'insert', locked: true },
  { t: '#104', label: 'orders(42)', kind: 'delete', locked: true },
  { t: '#105', label: 'orders(43) total', kind: 'update' },
];

function targets(x, delay) {
  let s = '';
  const defs = [
    { title: 'warehouse', icon: 'database', tone: 'violet', sub: 'analytics' },
    { title: 'cache', icon: 'bolt', tone: 'amber', sub: 'fast reads' },
    { title: 'search', icon: 'search', tone: 'green', sub: 'lookup' },
  ];
  defs.forEach((d, i) => {
    s += box(x, 130 + i * 130, { title: d.title, sub: d.sub, icon: d.icon, tone: d.tone, w: 200, delay: delay + i * 0.12 }).svg;
  });
  return s;
}

export function renderCdcModelingScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── source: one source, several derived copies ────────────────────────── */
  if (view === 'source') {
    const src = box(90, 250, { title: 'orders', sub: 'OLTP · system of record', icon: 'database', tone: 'accent', w: 230, delay: 0.2, rows: [{ k: 'id', v: 'pk' }, { k: 'status', v: 'text' }] });
    body += src.svg;
    body += targets(760, 0.6);
    [130, 260, 390].forEach((y, i) => {
      body += connector({ x: 320, y: 300 }, { x: 760, y: y + 30 }, { tone: 'slate', delay: 1.1 + i * 0.1, dashed: true }).svg;
    });
    body += chip(VW / 2, 110, 'every copy must track the source’s changes', { icon: 'merge', iconVar: '--accent', w: 360, delay: 1.5 });
    body += caption(VW / 2, 560, 'One OLTP source feeds a warehouse, a cache and a search index — each a derived copy that must stay faithful as orders change.', { delay: 1.7 });
    return assemble({ slug: 'cdc-modeling', aria: 'A source table feeding several derived copies', body, note: snap.note });
  }

  /* ── polling: re-scan the table on a timer ─────────────────────────────── */
  if (view === 'polling') {
    body += box(90, 230, {
      title: 'orders', sub: 'full re-scan each cycle', icon: 'database', tone: 'rose', w: 250, delay: 0.2,
      rows: [{ k: '42', v: 'A → B → C', state: 'rename' }, { k: '43', v: 'deleted', state: 'drop' }],
    }).svg;
    body += box(720, 250, { title: 'copy', sub: 'sees final state only', icon: 'file', tone: 'slate', w: 220, delay: 0.9, rows: [{ k: '42', v: 'C' }] }).svg;
    body += connector({ x: 340, y: 290 }, { x: 720, y: 300 }, { label: 'poll every 15m', tone: 'amber', delay: 1.2 }).svg;
    body += chip(430, 170, 'misses A, B', { icon: 'alert', iconVar: '--amber', w: 180, delay: 1.6 });
    body += chip(600, 430, 'delete never arrives', { icon: 'alert', iconVar: '--red', w: 240, delay: 1.8 });
    body += caption(VW / 2, 540, 'Polling reads the current state on a timer: intermediate values A and B are lost, and the deleted row 43 simply never reaches the copy.', { delay: 2.0 });
    return assemble({ slug: 'cdc-modeling', aria: 'Polling misses intermediate changes and deletes', body, note: snap.note });
  }

  /* ── log: the transaction log as an append-only feed ───────────────────── */
  if (view === 'log') {
    body += box(90, 210, { title: 'orders', sub: 'writes go to the log first', icon: 'database', tone: 'accent', w: 210, delay: 0.2 }).svg;
    const log = logStack(420, 110, { title: 'transaction log (WAL / binlog)', icon: 'wal', tone: 'violet', w: 380, delay: 0.6, events: LOG_EVENTS });
    body += log.svg;
    body += connector({ x: 300, y: 260 }, { x: 420, y: 260 }, { tone: 'accent', hot: true, delay: 1.2 }).svg;
    body += chip(VW / 2, 70, 'every change, in order, nothing missed', { icon: 'check', iconVar: '--green', w: 340, delay: 1.5 });
    body += caption(VW / 2, 560, 'The database already logs every insert, update and delete, append-only and ordered by offset — CDC reads this, it does not scan the table.', { delay: 1.8 });
    return assemble({ slug: 'cdc-modeling', aria: 'The transaction log as an ordered change feed', body, note: snap.note });
  }

  /* ── stream: events flow to each consumer ──────────────────────────────── */
  if (view === 'stream') {
    body += box(70, 250, { title: 'orders', sub: 'source', icon: 'database', tone: 'accent', w: 160, delay: 0.2 }).svg;
    const conn = box(300, 240, { title: 'CDC', sub: 'tails the log', icon: 'wal', tone: 'violet', w: 170, delay: 0.5 });
    body += conn.svg;
    body += connector({ x: 230, y: 290 }, { x: 300, y: 290 }, { tone: 'accent', hot: true, delay: 0.9 }).svg;
    body += targets(820, 1.0);
    [130, 260, 390].forEach((y, i) => {
      body += connector({ x: 470, y: 290 }, { x: 820, y: y + 30 }, {
        tone: 'accent', hot: true, delay: 1.3 + i * 0.15,
        tokens: [{ kind: 'insert' }, { kind: 'update' }, { kind: 'delete' }],
      }).svg;
    });
    body += chip(VW / 2, 110, 'one log reader → many subscribers', { icon: 'merge', iconVar: '--accent', w: 320, delay: 1.9 });
    body += caption(VW / 2, 560, 'The connector tails the log and streams I/U/D events to every consumer, each applying deltas in offset order from its own position.', { delay: 2.1 });
    return assemble({ slug: 'cdc-modeling', aria: 'Change events streaming from the log to each consumer', body, note: snap.note });
  }

  /* ── concerns: ordering, tombstones, schema drift ──────────────────────── */
  if (view === 'concerns') {
    body += band(60, 150, 300, 230, 'Ordering', { sub: 'apply per key in log order', delay: 0.3 });
    body += band(372, 150, 300, 230, 'Tombstones', { sub: 'delete is an explicit event', delay: 0.5 });
    body += band(684, 150, 300, 230, 'Schema drift', { sub: 'event shape evolves too', delay: 0.7 });
    body += chip(210, 250, 'partition by PK', { icon: 'key', iconVar: '--accent', w: 200, delay: 1.1 });
    body += chip(210, 310, 'no stale overwrite', { icon: 'check', iconVar: '--green', w: 220, delay: 1.3 });
    body += chip(522, 250, 'op = D + key', { icon: 'trash', iconVar: '--red', w: 190, delay: 1.3 });
    body += chip(522, 310, 'consumer removes row', { icon: 'check', iconVar: '--green', w: 240, delay: 1.5 });
    body += chip(834, 250, 'schema registry', { icon: 'layers', iconVar: '--violet', w: 210, delay: 1.5 });
    body += chip(834, 310, 'read old + new', { icon: 'check', iconVar: '--green', w: 200, delay: 1.7 });
    body += caption(VW / 2, 470, 'CDC trades scanning for event modeling: get per-key ordering, delete tombstones and a compatible evolving schema right, or copies corrupt subtly.', { delay: 2.0 });
    return assemble({ slug: 'cdc-modeling', aria: 'The three concerns of a CDC model', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += box(70, 230, { title: 'orders', sub: 'source', icon: 'database', tone: 'accent', w: 160, delay: 0.2 }).svg;
  const log = logStack(320, 130, { title: 'ordered change feed', icon: 'wal', tone: 'violet', w: 350, delay: 0.5, events: LOG_EVENTS.slice(0, 4) });
  body += log.svg;
  body += connector({ x: 230, y: 270 }, { x: 320, y: 270 }, { tone: 'accent', hot: true, delay: 1.0 }).svg;
  body += targets(760, 1.1);
  [130, 260, 390].forEach((y, i) => {
    body += connector({ x: 670, y: 260 }, { x: 760, y: y + 30 }, { tone: 'accent', hot: true, delay: 1.5 + i * 0.12, tokens: [{ kind: 'update' }] }).svg;
  });
  body += caption(VW / 2, 560, 'Read the log, not the table: an append-only, ordered change feed — with ordering, tombstones and schema compatibility handled — keeps every copy in sync.', { delay: 2.0 });
  return assemble({ slug: 'cdc-modeling', aria: 'Recap of the change-data-capture model', body, note: snap.note });
}
