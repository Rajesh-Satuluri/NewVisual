/* schema-evolution-lab-scene.js — the "Schema Evolution Lab" scene, on the
   evolution canvas (engine/time2d.js). One running change: a live `users` table
   has its single `name` column split into `first_name` / `last_name`. The naive
   rename breaks traffic; expand/contract morphs the schema version to version and
   reaches v2 with zero downtime.

   Motion is CSS, keyed off a fresh mount each step: schema boxes rise in, added
   rows slide in green, dropped rows strike out red, the phase track pops stage by
   stage, connectors self-draw, chips pop. One snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'v1', 'naive', 'phases', 'dualwrite', 'contract', 'compat', 'recap'.
   Phase order: Expand → Dual-write → Backfill → Migrate reads → Contract.
   Any unknown view falls through to the 'recap' path. */

import { box, track, connector, chip, band, caption, assemble, VW } from '../engine/time2d.js';

const BX = 386, BW = 268;

export function renderSchemaEvolutionLabScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── v1: the live starting schema, a single name column ─────────────────── */
  if (view === 'v1') {
    body += box(BX, 160, {
      title: 'users', sub: 'the live table', icon: 'database', tone: 'accent', w: BW, badge: 'v1', delay: 0.2,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'text', state: 'rename' }, { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(VW / 2, 120, 'read & written by the running app', { icon: 'app', iconVar: '--accent', w: 320, delay: 0.9 });
    body += chip(VW / 2, 420, 'goal: split name → first_name / last_name', { icon: 'target', iconVar: '--accent', w: 360, delay: 1.2 });
    body += caption(VW / 2, 540, 'users at v1 — one name column the live app depends on. Any change happens underneath traffic, so every shape the table passes through must keep the app correct.', { delay: 1.5 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'The live users table at version 1 with a single name column', body, note: snap.note });
  }

  /* ── naive: destructive split in one deploy — one side breaks ───────────── */
  if (view === 'naive') {
    body += chip(VW / 2, 112, 'one deploy: drop name + add two columns', { icon: 'bolt', iconVar: '--red', w: 360, delay: 0.2 });
    body += box(BX, 164, {
      title: 'users', sub: 'rename in one step', icon: 'database', tone: 'rose', w: BW, badge: 'v2?', badgeTone: 'rose', delay: 0.4,
      rows: [
        { k: 'id', v: 'bigint' }, { k: 'email', v: 'text' },
        { k: 'name', v: 'DROP', state: 'drop' },
        { k: 'first_name', v: 'ADD', state: 'add' },
        { k: 'last_name', v: 'ADD', state: 'add' },
        { k: 'created_at', v: 'timestamp' },
      ],
    }).svg;
    body += chip(178, 270, 'old app: SELECT name → error', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.2 });
    body += chip(862, 360, 'new app: writes a missing col', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.4 });
    body += caption(VW / 2, 540, 'Drop and add in the same deploy. App and database never switch at the same instant, so whichever side goes second reads or writes a column that is not there — the app goes down.', { delay: 1.7 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'A destructive split done in a single deploy that breaks one side', body, note: snap.note });
  }

  /* ── phases: the full expand→contract rollout track ─────────────────────── */
  if (view === 'phases') {
    body += chip(VW / 2, 112, 'one split = five independent deploys', { icon: 'listOrdered', iconVar: '--accent', w: 340, delay: 0.3 });
    body += track(70, 250, 900, {
      delay: 0.5,
      steps: [
        { label: 'Expand', sub: 'add cols', state: 'done' },
        { label: 'Dual-write', sub: 'keep in sync', state: 'active' },
        { label: 'Backfill', sub: 'copy old rows', state: 'todo' },
        { label: 'Migrate reads', sub: 'switch', state: 'todo' },
        { label: 'Contract', sub: 'drop name', state: 'todo' },
      ],
    }).svg;
    body += chip(170, 400, 'additive · deploy first', { icon: 'check', iconVar: '--green', w: 240, delay: 1.6 });
    body += chip(872, 400, 'destructive · deploy last', { icon: 'trash', iconVar: '--red', w: 258, delay: 1.8 });
    body += chip(VW / 2, 360, 'dual-write before backfill: no row written in between is missed', { icon: 'alert', iconVar: '--amber', w: 470, delay: 1.4 });
    body += caption(VW / 2, 470, 'Each phase is a separate, reversible release. The add and the drop are pushed to opposite ends, so at no single step does live code meet a shape it cannot handle.', { delay: 2.0 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'The five-phase expand to contract rollout track', body, note: snap.note });
  }

  /* ── dualwrite: both shapes live, app v2 dual-writes all three columns ──── */
  if (view === 'dualwrite') {
    body += chip(VW / 2, 108, 'transition window · both shapes coexist', { icon: 'layers', iconVar: '--accent', w: 360, delay: 0.2 });
    const oldApp = box(90, 176, {
      title: 'app v1', sub: 'reads / writes name', icon: 'app', tone: 'slate', w: 212, delay: 0.5,
      rows: [{ k: 'read', v: 'name' }, { k: 'write', v: 'name' }],
    });
    const newApp = box(90, 338, {
      title: 'app v2', sub: 'dual-write all', icon: 'app', tone: 'accent', w: 212, delay: 0.7,
      rows: [{ k: 'read', v: 'name (for now)' }, { k: 'write', v: 'all three' }],
    });
    const tbl = box(638, 232, {
      title: 'users', sub: 'carries both shapes', icon: 'database', tone: 'green', w: 300, badge: 'v1+', badgeTone: 'green', delay: 0.9,
      rows: [
        { k: 'name', v: 'text · kept' },
        { k: 'first_name', v: 'dual-written', state: 'add' },
        { k: 'last_name', v: 'dual-written', state: 'add' },
      ],
    });
    body += oldApp.svg + newApp.svg + tbl.svg;
    body += connector({ x: oldApp.right, y: oldApp.cy, side: 'right' }, { x: tbl.left, y: tbl.rowCy(0), side: 'left' }, { label: 'name', tone: 'slate', delay: 1.3 }).svg;
    body += connector({ x: newApp.right, y: newApp.cy, side: 'right' }, { x: tbl.left, y: tbl.rowCy(2), side: 'left' }, { label: 'dual-write', tone: 'accent', hot: true, delay: 1.5 }).svg;
    body += chip(tbl.cx, tbl.bottom + 44, 'then backfill older rows WHERE first_name IS NULL', { icon: 'listOrdered', iconVar: '--green', w: 400, delay: 1.7 });
    body += caption(VW / 2, 540, 'Old and new instances run side by side, both still reading name. Once every instance dual-writes, a backfill fills the older rows; only then can reads move.', { delay: 1.9 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'The dual-write transition window where both shapes coexist', body, note: snap.note });
  }

  /* ── contract: drop name later, reaching v2 with zero downtime ──────────── */
  if (view === 'contract') {
    const before = box(290, 170, {
      title: 'users', sub: 'before contract', icon: 'database', tone: 'slate', w: 240, badge: 'v1+', delay: 0.3,
      rows: [
        { k: 'name', v: 'text · unread' },
        { k: 'first_name', v: 'text' }, { k: 'last_name', v: 'text' },
      ],
    });
    const after = box(640, 170, {
      title: 'users', sub: 'after contract', icon: 'database', tone: 'accent', w: 240, badge: 'v2', badgeTone: 'green', delay: 0.7,
      rows: [
        { k: 'name', v: 'DROP', state: 'drop' },
        { k: 'first_name', v: 'text' }, { k: 'last_name', v: 'text' },
      ],
    });
    body += before.svg + after.svg;
    body += connector({ x: before.right, y: before.cy, side: 'right' }, { x: after.left, y: after.cy, side: 'left' }, { label: 'later deploy', tone: 'accent', hot: true, delay: 1.1 }).svg;
    body += chip(VW / 2, 390, 'no reader or writer touches name → safe to drop', { icon: 'check', iconVar: '--green', w: 400, delay: 1.5 });
    body += caption(VW / 2, 540, 'Contract is destructive, so it ships last and alone. Because reads have already moved to first_name / last_name, dropping name breaks no one — users reaches v2 with zero downtime.', { delay: 1.8 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'The contract phase dropping name in a later deploy to reach v2', body, note: snap.note });
  }

  /* ── compat: which changes are backward compatible on their own ─────────── */
  if (view === 'compat') {
    body += chip(VW / 2, 104, 'the test: does the code running now still work?', { icon: 'target', iconVar: '--accent', w: 410, delay: 0.2 });
    body += band(60, 150, 440, 290, 'Ships on its own', { sub: 'backward compatible · additive and optional', delay: 0.4 });
    body += band(540, 150, 440, 290, 'Needs expand/contract', { sub: 'breaks a query or insert still running', delay: 0.6 });
    body += chip(280, 250, 'ADD first_name (nullable)', { icon: 'check', iconVar: '--green', w: 270, delay: 0.9 });
    body += chip(280, 310, 'ADD last_name (nullable)', { icon: 'check', iconVar: '--green', w: 270, delay: 1.0 });
    body += chip(280, 390, 'old code never mentions them', { icon: 'app', iconVar: '--ink-2', w: 270, delay: 1.1 });
    body += chip(760, 250, 'DROP name while v1 runs', { icon: 'trash', iconVar: '--red', w: 300, delay: 1.2 });
    body += chip(760, 310, 'RENAME name → first_name', { icon: 'alert', iconVar: '--red', w: 300, delay: 1.3 });
    body += chip(760, 370, 'SET first_name NOT NULL early', { icon: 'alert', iconVar: '--amber', w: 300, delay: 1.4 });
    body += caption(VW / 2, 500, 'Additive and optional ships any time. Removing, renaming, narrowing or newly requiring a value breaks some running instance.', { delay: 1.7 });
    return assemble({ slug: 'schema-evolution-lab', aria: 'Backward-compatible changes versus changes that need expand and contract', body, note: snap.note });
  }

  /* ── recap: naive vs expand/contract against the same split ─────────────── */
  body += band(70, 140, 420, 150, 'Naive rename', { sub: 'drop + add in one deploy · coordinated flip · downtime', delay: 0.3 });
  body += band(550, 140, 420, 150, 'Expand / contract', { sub: 'additive first · destructive last · zero downtime', delay: 0.5 });
  body += chip(280, 215, 'one break point', { icon: 'alert', iconVar: '--red', w: 200, delay: 0.9 });
  body += chip(760, 215, 'compatibility held', { icon: 'check', iconVar: '--green', w: 220, delay: 1.1 });
  body += track(130, 340, 780, {
    delay: 1.3,
    steps: [
      { label: 'Expand', state: 'done' }, { label: 'Dual-write', state: 'done' },
      { label: 'Backfill', state: 'done' }, { label: 'Migrate reads', state: 'done' }, { label: 'Contract', state: 'done' },
    ],
  }).svg;
  body += caption(VW / 2, 500, 'Add, rename, split, retype — each reduces to one track: expand additively, transition behind both versions, contract the old last. More deploys, a messier window, zero downtime.', { delay: 2.0 });
  return assemble({ slug: 'schema-evolution-lab', aria: 'Recap — the naive split versus expand/contract', body, note: snap.note });
}
