/* event-modeling-scene.js — "Event / Append-Only Modeling" on the evolution canvas
   (engine/time2d.js). State as an immutable append-only logStack of domain events;
   current state as a fold/projection into a box; replay into multiple read-models.

   Views: 'setup', 'log', 'append', 'projection', 'replay', 'recap'. Unknown → recap. */

import { box, logStack, connector, chip, tag, band, caption, assemble, VW, VH } from '../engine/time2d.js';

const EVENTS = [
  { t: '#1', label: 'OrderPlaced', kind: 'event', locked: true },
  { t: '#2', label: 'ItemAdded', kind: 'event', locked: true },
  { t: '#3', label: 'Paid', kind: 'event', locked: true },
  { t: '#4', label: 'Shipped', kind: 'event', locked: true },
];

export function renderEventModelingScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── setup: a mutable current-state row loses its past ─────────────────────── */
  if (view === 'setup') {
    body += box(390, 180, {
      title: 'order', sub: 'mutable row · UPDATE in place', icon: 'database', tone: 'rose', w: 260, delay: 0.3,
      rows: [{ k: 'id', v: '42' }, { k: 'status', v: 'shipped', state: 'rename' }],
    }).svg;
    body += chip(200, 250, 'was placed', { icon: 'trash', iconVar: '--red', w: 170, delay: 0.9 });
    body += chip(200, 310, 'was paid', { icon: 'trash', iconVar: '--red', w: 150, delay: 1.1 });
    body += chip(830, 250, 'UPDATE status = shipped', { icon: 'bolt', iconVar: '--amber', w: 260, delay: 1.0 });
    body += caption(VW / 2, 470, 'Each transition overwrites status in place. After shipment only "shipped" remains — the placed and paid facts are gone from the table.', { delay: 1.4 });
    body += caption(VW / 2, 515, '"What happened to this order, and in what order?" is not answerable from the row.', { delay: 1.7 });
    return assemble({ slug: 'event-modeling', aria: 'A mutable row overwriting its own history', body, note: snap.note });
  }

  /* ── log: the append-only log of domain events ─────────────────────────────── */
  if (view === 'log') {
    body += logStack(355, 130, { title: 'order 42 · event log', icon: 'scroll', tone: 'accent', w: 330, delay: 0.5, events: EVENTS }).svg;
    body += chip(VW / 2, 110, 'store what happened, not what is', { icon: 'listOrdered', iconVar: '--accent', w: 340, delay: 0.3 });
    body += tag(260, 230, 'immutable', { tone: 'green', w: 110, delay: 1.2 });
    body += tag(260, 300, 'ordered by offset', { tone: 'violet', w: 160, delay: 1.4 });
    body += tag(780, 230, 'append-only', { tone: 'accent', w: 130, delay: 1.5 });
    body += caption(VW / 2, 560, 'Each domain event is an immutable past-tense fact with its own offset. A correction is just another appended event — the log is the system of record.', { delay: 1.8 });
    return assemble({ slug: 'event-modeling', aria: 'An append-only log of immutable domain events', body, note: snap.note });
  }

  /* ── append: a new event drops onto the tail ───────────────────────────────── */
  if (view === 'append') {
    const evs = [
      { t: '#1', label: 'OrderPlaced', kind: 'event', locked: true },
      { t: '#2', label: 'ItemAdded', kind: 'event', locked: true },
      { t: '#3', label: 'Paid', kind: 'event', locked: true },
      { t: '#4', label: 'Shipped', kind: 'event', isNew: true },
    ];
    body += logStack(355, 130, { title: 'order 42 · event log', icon: 'scroll', tone: 'accent', w: 330, delay: 0.4, events: evs }).svg;
    body += chip(VW / 2, 110, 'ship → append one event at the tail', { icon: 'bolt', iconVar: '--accent', w: 360, delay: 0.3 });
    body += chip(210, 230, 'untouched', { icon: 'key', iconVar: '--ink-2', w: 150, delay: 1.3 });
    body += chip(210, 310, 'immutable', { icon: 'check', iconVar: '--green', w: 160, delay: 1.5 });
    body += chip(820, 360, 'new: Shipped', { icon: 'bolt', iconVar: '--accent', w: 180, delay: 1.9 });
    body += caption(VW / 2, 560, 'No UPDATE: the Shipped event is appended at the next offset. The earlier events are immutable facts — not read, not locked, not changed. The log grows by one.', { delay: 2.1 });
    return assemble({ slug: 'event-modeling', aria: 'A new event appended to the tail of the log', body, note: snap.note });
  }

  /* ── projection: fold the log into current state ───────────────────────────── */
  if (view === 'projection') {
    const log = logStack(80, 130, { title: 'event log', icon: 'scroll', tone: 'accent', w: 300, delay: 0.4, events: EVENTS });
    body += log.svg;
    const state = box(680, 220, {
      title: 'current state', sub: 'projection · derived', icon: 'gauge', tone: 'green', w: 270, delay: 1.2,
      rows: [{ k: 'status', v: 'shipped' }, { k: 'paid', v: 'true' }, { k: 'items', v: '1' }],
    });
    body += state.svg;
    body += connector({ x: 380, y: 270 }, { x: 680, y: 300 }, {
      label: 'fold', tone: 'accent', hot: true, delay: 1.5,
      tokens: [{ kind: 'event' }, { kind: 'event' }, { kind: 'event' }],
    }).svg;
    body += chip(VW / 2, 110, 'currentState = fold(events)', { icon: 'merge', iconVar: '--accent', w: 300, delay: 0.3 });
    body += caption(VW / 2, 560, 'Current state is a left fold over the log: apply each event in offset order; the final accumulator is the view. It is derived and disposable — never the truth.', { delay: 1.9 });
    return assemble({ slug: 'event-modeling', aria: 'Folding the event log into current state', body, note: snap.note });
  }

  /* ── replay: one log into two read-models ──────────────────────────────────── */
  if (view === 'replay') {
    const log = logStack(80, 170, { title: 'the one event log', icon: 'scroll', tone: 'accent', w: 300, delay: 0.4, events: EVENTS });
    body += log.svg;
    const m1 = box(690, 130, { title: 'order status', sub: 'read-model A', icon: 'gauge', tone: 'green', w: 260, delay: 1.3, rows: [{ k: 'status', v: 'shipped' }] });
    const m2 = box(690, 320, { title: 'revenue / day', sub: 'read-model B', icon: 'database', tone: 'violet', w: 260, delay: 1.5, rows: [{ k: 'day', v: '$ total' }] });
    body += m1.svg;
    body += m2.svg;
    body += connector({ x: 380, y: 250 }, { x: 690, y: 175 }, { label: 'replay', tone: 'green', hot: true, delay: 1.7, tokens: [{ kind: 'event' }] }).svg;
    body += connector({ x: 380, y: 320 }, { x: 690, y: 360 }, { label: 'replay', tone: 'violet', hot: true, delay: 1.9, tokens: [{ kind: 'event' }] }).svg;
    body += chip(VW / 2, 110, 'same events → any number of views', { icon: 'merge', iconVar: '--accent', w: 360, delay: 0.3 });
    body += caption(VW / 2, 560, 'The same log folds into many projections. A new read-model next year just replays history into itself — the events it needs were captured all along.', { delay: 2.1 });
    return assemble({ slug: 'event-modeling', aria: 'Replaying one log into multiple read-models', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────────── */
  const log = logStack(80, 150, { title: 'source of truth · event log', icon: 'scroll', tone: 'accent', w: 320, delay: 0.4, events: EVENTS });
  body += log.svg;
  const state = box(700, 180, { title: 'current state', sub: 'fold(events)', icon: 'gauge', tone: 'green', w: 250, delay: 1.2, rows: [{ k: 'status', v: 'shipped' }] });
  const analytics = box(700, 340, { title: 'any new view', sub: 'replay to build', icon: 'database', tone: 'violet', w: 250, delay: 1.4, rows: [{ k: 'derived', v: 'projection' }] });
  body += state.svg;
  body += analytics.svg;
  body += connector({ x: 400, y: 250 }, { x: 700, y: 220 }, { tone: 'accent', hot: true, delay: 1.6, tokens: [{ kind: 'event' }] }).svg;
  body += connector({ x: 400, y: 310 }, { x: 700, y: 380 }, { tone: 'accent', hot: true, delay: 1.8, tokens: [{ kind: 'event' }] }).svg;
  body += chip(VW / 2, 110, 'append events · fold for state', { icon: 'check', iconVar: '--accent', w: 320, delay: 0.3 });
  body += caption(VW / 2, 560, 'The log is the source of truth; every current-state and analytics view is a projection you can rebuild by replaying it. The past is never overwritten.', { delay: 2.0 });
  return assemble({ slug: 'event-modeling', aria: 'Recap of the event-sourcing model', body, note: snap.note });
}
