/* expand-contract-scene.js — "Expand / Contract Migration" on the evolution canvas
   (engine/time2d.js). The named, reusable pattern for any schema change: an expand
   phase that only adds, a transition window where old and new shapes coexist and the
   app dual-writes, and a contract phase that drops the old shape later.

   Views: 'problem', 'expand', 'transition', 'contract', 'track', 'recap'.
   Unknown view → recap. */

import { box, track, connector, chip, band, caption, assemble, VW, VH } from '../engine/time2d.js';

export function renderExpandContractScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── problem: a single destructive deploy ──────────────────────────────── */
  if (view === 'problem') {
    body += chip(VW / 2, 108, 'one deploy: drop old + add new + flip reads', { icon: 'bolt', iconVar: '--red', w: 360, delay: 0.2 });
    body += box(386, 160, {
      title: 'users', sub: 'destructive in one step', icon: 'database', tone: 'rose', w: 268, badge: 'v2?', badgeTone: 'rose', delay: 0.4,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'DROP', state: 'drop' },
        { k: 'full_name', v: 'ADD', state: 'add' },
        { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(180, 250, 'old app: SELECT name → error', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.1 });
    body += chip(858, 350, 'new app: writes a missing col', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.3 });
    body += caption(VW / 2, 534, 'Add and drop in the same deploy. Because app and database never switch at the same instant, the side that goes second hits a shape that is not there.', { delay: 1.6 });
    return assemble({ slug: 'expand-contract', aria: 'A single destructive deploy that breaks one side', body, note: snap.note });
  }

  /* ── expand: additive change only ──────────────────────────────────────── */
  if (view === 'expand') {
    body += box(386, 150, {
      title: 'users', sub: 'EXPAND · additive only', icon: 'database', tone: 'green', w: 268, badge: 'v1+', badgeTone: 'green', delay: 0.3,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'text · kept' },
        { k: 'full_name', v: 'text NULL', state: 'add' },
        { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(178, 250, 'old reader: name ✓', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
    body += chip(862, 320, 'new reader: full_name ✓', { icon: 'check', iconVar: '--green', w: 250, delay: 1.3 });
    body += caption(VW / 2, 534, 'Expand adds full_name as a nullable column and touches nothing else. An additive change is backward-compatible by construction, so it ships first, alone, with zero downtime.', { delay: 1.6 });
    return assemble({ slug: 'expand-contract', aria: 'The expand phase adding a column additively', body, note: snap.note });
  }

  /* ── transition: both shapes live, app dual-writes ─────────────────────── */
  if (view === 'transition') {
    body += chip(VW / 2, 104, 'transition window · both shapes coexist', { icon: 'layers', iconVar: '--accent', w: 340, delay: 0.2 });
    const oldApp = box(90, 170, {
      title: 'app v1', sub: 'reads / writes name', icon: 'app', tone: 'slate', w: 210, delay: 0.5,
      rows: [{ k: 'read', v: 'name' }, { k: 'write', v: 'name' }],
    });
    const newApp = box(90, 330, {
      title: 'app v2', sub: 'dual-write both', icon: 'app', tone: 'accent', w: 210, delay: 0.7,
      rows: [{ k: 'read', v: 'full_name' }, { k: 'write', v: 'both' }],
    });
    const tbl = box(640, 236, {
      title: 'users', sub: 'carries both', icon: 'database', tone: 'green', w: 268, badge: 'v1+', badgeTone: 'green', delay: 0.9,
      rows: [{ k: 'name', v: 'text · kept' }, { k: 'full_name', v: 'text · backfilled', state: 'add' }],
    });
    body += oldApp.svg + newApp.svg + tbl.svg;
    body += connector({ x: oldApp.right, y: oldApp.cy }, { x: tbl.left, y: tbl.top + 40 }, { label: 'name', tone: 'slate', delay: 1.3 }).svg;
    body += connector({ x: newApp.right, y: newApp.cy }, { x: tbl.left, y: tbl.bottom - 36 }, { label: 'dual-write', tone: 'accent', hot: true, delay: 1.5 }).svg;
    body += caption(VW / 2, 540, 'Old and new instances run side by side. Dual-write keeps name and full_name in sync and a backfill fills old rows — the window stays open until every reader has moved on.', { delay: 1.9 });
    return assemble({ slug: 'expand-contract', aria: 'The transition window where both shapes coexist and the app dual-writes', body, note: snap.note });
  }

  /* ── contract: drop the old shape, later ───────────────────────────────── */
  if (view === 'contract') {
    const before = box(300, 160, {
      title: 'users', sub: 'before contract', icon: 'database', tone: 'slate', w: 230, badge: 'v1+', delay: 0.3,
      rows: [{ k: 'name', v: 'text · unread' }, { k: 'full_name', v: 'text' }],
    });
    const after = box(640, 160, {
      title: 'users', sub: 'CONTRACT · drop old', icon: 'database', tone: 'accent', w: 230, badge: 'v2', delay: 0.7,
      rows: [{ k: 'name', v: 'DROP', state: 'drop' }, { k: 'full_name', v: 'text' }],
    });
    body += before.svg + after.svg;
    body += connector({ x: before.right, y: before.cy }, { x: after.left, y: after.cy }, { label: 'later deploy', tone: 'accent', hot: true, delay: 1.1 }).svg;
    body += chip(VW / 2, 370, 'no reader or writer touches name → safe to drop', { icon: 'check', iconVar: '--green', w: 380, delay: 1.5 });
    body += caption(VW / 2, 534, 'Contract is destructive, so it is isolated in its own later release. The drop cannot break anyone because nothing uses the old shape any more — v2 arrives with no coordinated flip.', { delay: 1.8 });
    return assemble({ slug: 'expand-contract', aria: 'The contract phase dropping the old column in a later deploy', body, note: snap.note });
  }

  /* ── track: the named three-stage pattern ──────────────────────────────── */
  if (view === 'track') {
    body += chip(VW / 2, 108, 'one named track for any change', { icon: 'listOrdered', iconVar: '--accent', w: 300, delay: 0.3 });
    const t = track(70, 220, 900, {
      delay: 0.5,
      steps: [
        { label: 'Expand', sub: 'add new', state: 'done' },
        { label: 'Backfill', sub: 'copy rows', state: 'done' },
        { label: 'Dual-write', sub: 'both shapes', state: 'active' },
        { label: 'Migrate reads', sub: 'cut over', state: 'todo' },
        { label: 'Contract', sub: 'drop old', state: 'todo' },
      ],
    });
    body += t.svg;
    body += band(70, 330, 300, 110, 'Expand', { sub: 'additive · deploy first', delay: 1.4 });
    body += band(390, 330, 260, 110, 'Transition', { sub: 'backfill · dual-write', delay: 1.6 });
    body += band(670, 330, 300, 110, 'Contract', { sub: 'destructive · deploy last', delay: 1.8 });
    body += caption(VW / 2, 500, 'Every safe evolution walks Expand → Transition → Contract. Each arrow is an independent, reversible deploy; the add and the drop are deliberately pushed to opposite ends.', { delay: 2.1 });
    return assemble({ slug: 'expand-contract', aria: 'The expand, transition, contract track', body, note: snap.note });
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  body += band(70, 150, 420, 150, 'Expand', { sub: 'additive · backward-compatible · deploy first', delay: 0.3 });
  body += band(550, 150, 420, 150, 'Contract', { sub: 'destructive · deploy last · later release', delay: 0.5 });
  body += chip(280, 225, 'add new shape', { icon: 'check', iconVar: '--green', w: 200, delay: 0.9 });
  body += chip(760, 225, 'drop old shape', { icon: 'trash', iconVar: '--red', w: 200, delay: 1.1 });
  const t = track(130, 350, 780, {
    delay: 1.3,
    steps: [
      { label: 'Expand', state: 'done' }, { label: 'Backfill', state: 'done' },
      { label: 'Dual-write', state: 'done' }, { label: 'Migrate reads', state: 'done' }, { label: 'Contract', state: 'done' },
    ],
  });
  body += t.svg;
  body += caption(VW / 2, 500, 'Add, rename, split, retype — all reduce to one shape: expand additively, transition behind both versions, contract the old last. More deploys, zero downtime.', { delay: 2.0 });
  return assemble({ slug: 'expand-contract', aria: 'Recap — expand before contract for any change', body, note: snap.note });
}
