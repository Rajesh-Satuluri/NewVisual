/* schema-migration-scene.js — "Schema Migration Patterns" on the evolution canvas
   (engine/time2d.js). A schema morphs version to version: added columns slide in
   green, dropped columns strike out red, and a phase track walks the safe rollout.

   Views: 'v1', 'naive', 'expand', 'phases', 'contract', 'recap'. Unknown → recap. */

import { box, track, connector, chip, band, caption, assemble, VW, VH } from '../engine/time2d.js';

const BX = 390, BW = 268;

export function renderSchemaMigrationScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── v1: the starting schema ───────────────────────────────────────────── */
  if (view === 'v1') {
    body += box(BX, 150, {
      title: 'users', sub: 'the live table', icon: 'database', tone: 'accent', w: BW, badge: 'v1', delay: 0.2,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'text' }, { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(VW / 2, 110, 'read & written by the running app', { icon: 'app', iconVar: '--accent', w: 320, delay: 0.9 });
    body += caption(VW / 2, 540, 'The users table at v1 — the shape the application currently depends on. Any change happens underneath live traffic.', { delay: 1.1 });
    return assemble({ slug: 'schema-migration', aria: 'The users table at version 1', body, note: snap.note });
  }

  /* ── naive: destructive rename in one deploy ───────────────────────────── */
  if (view === 'naive') {
    body += box(BX, 140, {
      title: 'users', sub: 'rename in one step', icon: 'database', tone: 'rose', w: BW, badge: 'v2?', badgeTone: 'rose', delay: 0.2,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'DROP', state: 'drop' },
        { k: 'full_name', v: 'ADD', state: 'add' },
        { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(185, 230, 'old app: SELECT name → error', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.0 });
    body += chip(855, 330, 'new app: writes a missing col', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.2 });
    body += caption(VW / 2, 540, 'Drop + add in one deploy: whichever of app or database switches second reads or writes a column that is not there.', { delay: 1.5 });
    return assemble({ slug: 'schema-migration', aria: 'A destructive rename done in a single deploy', body, note: snap.note });
  }

  /* ── expand: additive — both columns coexist ───────────────────────────── */
  if (view === 'expand') {
    body += box(BX, 140, {
      title: 'users', sub: 'additive change', icon: 'database', tone: 'green', w: BW, badge: 'v1+', badgeTone: 'green', delay: 0.2,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'text · kept' },
        { k: 'full_name', v: 'text NULL', state: 'add' },
        { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(185, 250, 'old app reads name ✓', { icon: 'check', iconVar: '--green', w: 240, delay: 1.0 });
    body += chip(855, 320, 'new app reads full_name ✓', { icon: 'check', iconVar: '--green', w: 260, delay: 1.2 });
    body += caption(VW / 2, 540, 'Add full_name as a nullable column and leave name in place. Both shapes exist at once, so both generations of code are correct.', { delay: 1.5 });
    return assemble({ slug: 'schema-migration', aria: 'An additive migration where both columns coexist', body, note: snap.note });
  }

  /* ── phases: the full rollout track ────────────────────────────────────── */
  if (view === 'phases') {
    body += chip(VW / 2, 110, 'one rename = five independent deploys', { icon: 'listOrdered', iconVar: '--accent', w: 340, delay: 0.3 });
    const t = track(70, 250, 900, {
      delay: 0.5,
      steps: [
        { label: 'Expand', sub: 'add col', state: 'done' },
        { label: 'Backfill', sub: 'copy rows', state: 'done' },
        { label: 'Dual-write', sub: 'write both', state: 'active' },
        { label: 'Migrate reads', sub: 'switch', state: 'todo' },
        { label: 'Contract', sub: 'drop old', state: 'todo' },
      ],
    });
    body += t.svg;
    body += caption(VW / 2, 420, 'Each phase is a separate, independently reversible release. At no single step does live code face a shape it cannot handle.', { delay: 1.6 });
    body += caption(VW / 2, 470, 'Expand and contract are deliberately pushed to opposite ends — the add and the drop never ship together.', { delay: 1.9 });
    return assemble({ slug: 'schema-migration', aria: 'The five-phase expand to contract rollout track', body, note: snap.note });
  }

  /* ── contract: reach v2 after the read cutover ─────────────────────────── */
  if (view === 'contract') {
    body += box(300, 150, {
      title: 'users', sub: 'before contract', icon: 'database', tone: 'slate', w: 230, badge: 'v1+', delay: 0.2,
      rows: [{ k: 'name', v: 'text · unread' }, { k: 'full_name', v: 'text' }],
    }).svg;
    const fin = box(640, 150, {
      title: 'users', sub: 'after contract', icon: 'database', tone: 'accent', w: 230, badge: 'v2', delay: 0.6,
      rows: [{ k: 'name', v: 'DROP', state: 'drop' }, { k: 'full_name', v: 'text' }],
    });
    body += fin.svg;
    body += connector({ x: 530, y: 215 }, { x: 640, y: 215 }, { label: 'later deploy', tone: 'accent', hot: true, delay: 1.0 }).svg;
    body += chip(VW / 2, 360, 'no reader touches name → safe to drop', { icon: 'check', iconVar: '--green', w: 340, delay: 1.5 });
    body += caption(VW / 2, 540, 'Only once reads have moved off name does a later deploy drop it — reaching v2 with zero downtime across the whole rollout.', { delay: 1.8 });
    return assemble({ slug: 'schema-migration', aria: 'The final contract step dropping the old column', body, note: snap.note });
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
      { label: 'Dual-write', state: 'done' }, { label: 'Switch', state: 'done' }, { label: 'Contract', state: 'done' },
    ],
  });
  body += t.svg;
  body += caption(VW / 2, 500, 'Expand before you contract: additive first, destructive last, backfill and a read cutover between — the rename breaks no one.', { delay: 2.0 });
  return assemble({ slug: 'schema-migration', aria: 'Recap — expand before contract', body, note: snap.note });
}
