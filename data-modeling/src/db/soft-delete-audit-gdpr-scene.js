/* soft-delete-audit-gdpr-scene.js — the "Soft Delete, Audit & GDPR" scene, on
   the flat schema canvas (engine/schema2d.js). One user — Ada, id 42 — is
   deleted, soft-deleted, archived, audited and finally erased everywhere her
   personal data was copied.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'hard', 'soft', 'costs', 'archive', 'audit', 'datamap', 'shred',
   'hash', 'recap'. Unknown views fall through to 'recap'. */

import { tableCard, connector, chip, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'soft-delete-audit-gdpr';

/* mark rows of a card as ghosts (placeholders a beat can `fill`) */
function ghostRows(card, idxs) {
  let i = -1;
  card.svg = card.svg.replace(/<g class="sc-row"/g, m => { i++; return idxs.includes(i) ? '<g class="sc-row is-ghost"' : m; });
  return card;
}

export function renderSoftDeleteAuditGdprScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── hard: DELETE, and what the foreign key does about it ─────────────── */
  if (view === 'hard') {
    const users = tableCard(70, 130, { name: 'users', icon: 'app', tone: 'green', w: 360, delay: 0,
      cols: [
        { name: '42', type: 'Ada · ada@mail.com', key: true },
        { name: '43', type: 'Ben · ben@mail.com', key: true },
        { name: '44', type: 'Cy · cy@mail.com', key: true },
      ] });
    const orders = tableCard(620, 130, { name: 'orders', icon: 'database', tone: 'accent', w: 340, delay: 0.15,
      cols: [
        { name: '1001', type: 'user 42 · $40.00', key: true },
        { name: '1002', type: 'user 43 · $15.00', key: true },
        { name: '1005', type: 'user 42 · $18.00', key: true },
      ] });
    body += users.svg + orders.svg;
    body += connector({ x: orders.left, y: orders.rowCy(0), side: 'left' }, { x: users.right, y: users.rowCy(0), side: 'right' },
      { from: 'many', to: 'one', label: 'user_id FK', delay: 0.6 }).svg;
    body += chip(users.cx, users.bottom + 44, 'DELETE FROM users WHERE id = 42', { icon: 'trash', iconVar: '--red', w: 310, delay: 0.8 });
    body += chip(users.cx, users.bottom + 100, 'undo? only from a backup', { icon: 'alert', iconVar: '--amber', w: 240, delay: 0.9 });
    body += chip(orders.cx, orders.bottom + 44, 'RESTRICT: delete refused', { icon: 'lock', iconVar: '--amber', w: 240, delay: 1.0 });
    body += chip(orders.cx, orders.bottom + 100, 'CASCADE: her orders vanish', { icon: 'trash', iconVar: '--red', w: 260, delay: 1.1 });
    body += caption(VW / 2, 480, 'A hard delete is final, and the foreign key forces a choice: refuse it, or take the orders too.', { delay: 1.3 });
    return done('A hard delete of user 42 and the orders that reference her');
  }

  /* ── soft: a deleted_at column instead of DELETE ──────────────────────── */
  if (view === 'soft') {
    const schema = tableCard(60, 120, { name: 'users', icon: 'app', tone: 'green', w: 300, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
        { name: 'email', type: 'text' },
        { name: 'deleted_at', type: 'timestamptz', hot: true },
      ] });
    const rows = tableCard(560, 120, { name: 'user rows', icon: 'listOrdered', tone: 'green', w: 410, delay: 0.2,
      cols: [
        { name: '42 · Ada', type: '2026-03-14 10:02' },
        { name: '43 · Ben', type: 'NULL' },
        { name: '44 · Cy', type: 'NULL' },
      ] });
    body += schema.svg + rows.svg;
    body += chip(rows.cx, rows.bottom + 30, 'deleted_at', { icon: 'clock', iconVar: '--amber', w: 140, delay: 0.5 });
    body += chip(VW / 2, 352, 'UPDATE users SET deleted_at = now() WHERE id = 42', { icon: 'bolt', iconVar: '--amber', w: 450, delay: 0.7 });
    body += chip(290, 420, 'undo: SET deleted_at = NULL', { icon: 'replay', iconVar: '--green', w: 280, delay: 0.9 });
    body += chip(750, 420, 'orders still point at 42', { icon: 'merge', iconVar: '--accent', w: 250, delay: 1.0 });
    body += caption(VW / 2, 490, 'The row stays; a timestamp says it is gone. Undo is one UPDATE and foreign keys stay valid.', { delay: 1.2 });
    return done('Soft delete: a deleted_at timestamp instead of removing the row');
  }

  /* ── costs: the bill for soft delete ──────────────────────────────────── */
  if (view === 'costs') {
    const users = ghostRows(tableCard(50, 110, { name: 'users', icon: 'app', tone: 'green', w: 400, delay: 0,
      cols: [
        { name: '42 · ada@mail.com', type: 'deleted', hot: true },
        { name: '43 · ben@mail.com', type: 'live' },
        { name: '44 · cy@mail.com', type: 'live' },
        { name: '46 · ada@mail.com', type: 'new sign-up' },
      ] }), [3]);
    body += users.svg;
    body += chip(250, 340, 'active_users view', { icon: 'search', iconVar: '--green', w: 200, delay: 0.5 });
    body += chip(250, 400, 'dead rows pile up', { icon: 'layers', iconVar: '--ink-2', w: 200, delay: 0.6 });
    body += chip(760, 130, 'every query: WHERE deleted_at IS NULL', { icon: 'search', iconVar: '--amber', w: 360, delay: 0.3 });
    body += chip(760, 190, 'forget it once → Ada is back', { icon: 'alert', iconVar: '--red', w: 290, delay: 0.4 });
    body += chip(760, 270, 'UNIQUE (email) rejects the sign-up', { icon: 'lock', iconVar: '--red', w: 330, delay: 0.5 });
    body += chip(760, 330, 'partial unique index WHERE deleted_at IS NULL', { icon: 'key', iconVar: '--green', w: 390, delay: 0.6 });
    body += chip(760, 410, 'orders FK still points at 42', { icon: 'merge', iconVar: '--accent', w: 290, delay: 0.7 });
    body += caption(VW / 2, 490, 'Soft delete moves the work into every query, every unique constraint and every foreign key.', { delay: 0.9 });
    return done('The costs of soft delete: filters, unique constraints and foreign keys');
  }

  /* ── archive: hard delete + move to an archive table ──────────────────── */
  if (view === 'archive') {
    const users = tableCard(60, 130, { name: 'users', icon: 'app', tone: 'green', w: 330, delay: 0,
      cols: [
        { name: '42 · Ada', type: 'live' },
        { name: '43 · Ben', type: 'live' },
        { name: '44 · Cy', type: 'live' },
      ] });
    const arch = ghostRows(tableCard(650, 130, { name: 'users_archive', icon: 'folder', tone: 'slate', w: 330, delay: 0.2,
      cols: [
        { name: '17 · Zoe', type: 'archived 2025-11-02' },
        { name: '42 · Ada', type: 'archived 2026-03-14' },
      ] }), [1]);
    body += users.svg + arch.svg;
    body += connector({ x: users.right, y: users.rowCy(0), side: 'right' }, { x: arch.left, y: arch.rowCy(1), side: 'left' },
      { label: 'one transaction', delay: 0.6 }).svg;
    body += chip(VW / 2, 320, 'WITH d AS (DELETE FROM users WHERE id = 42 RETURNING *)', { icon: 'trash', iconVar: '--red', w: 480, delay: 0.8 });
    body += chip(VW / 2, 365, 'INSERT INTO users_archive SELECT *, now() FROM d', { icon: 'download', iconVar: '--green', w: 430, delay: 0.9 });
    body += chip(240, 440, 'live table: plain constraints', { icon: 'check', iconVar: '--green', w: 280, delay: 1.0 });
    body += chip(800, 440, 'archive: no FKs, own retention', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.1 });
    body += caption(VW / 2, 510, 'Move the row out in the same transaction: the live table stays clean, the row is still recoverable.', { delay: 1.3 });
    return done('Hard delete plus an archive table, moved in one transaction');
  }

  /* ── audit: a history table written by a trigger, or CDC ──────────────── */
  if (view === 'audit') {
    const users = tableCard(50, 120, { name: 'users', icon: 'app', tone: 'green', w: 300, delay: 0,
      cols: [
        { name: '42 · Ada', type: 'ada@mail.com' },
        { name: '43 · Ben', type: 'ben@mail.com' },
        { name: '44 · Cy', type: 'cy@mail.com' },
      ] });
    body += users.svg;
    body += chip(470, 150, 'AFTER UPDATE trigger', { icon: 'bolt', iconVar: '--amber', w: 210, delay: 0.4 });
    const audit = tableCard(620, 100, { name: 'users_audit', icon: 'scroll', tone: 'violet', w: 380, delay: 0.3,
      cols: [
        { name: 'user_id', type: '42', fk: true },
        { name: 'op', type: 'UPDATE' },
        { name: 'changed_at', type: '2026-02-02 09:14' },
        { name: 'changed_by', type: 'support_7' },
        { name: 'old_row', type: '{email: ada@old.com}' },
        { name: 'new_row', type: '{email: ada@mail.com}' },
        { name: 'reason', type: 'ticket #5521' },
      ] });
    body += audit.svg;
    body += chip(users.cx, users.bottom + 40, 'who · when · what · why', { icon: 'listOrdered', iconVar: '--violet', w: 240, delay: 0.8 });
    body += chip(130, 450, 'WAL / binlog', { icon: 'wal', iconVar: '--ink-2', w: 150, delay: 1.0 });
    body += chip(350, 450, 'CDC: Debezium', { icon: 'flush', iconVar: '--accent', w: 170, delay: 1.1 });
    body += chip(600, 450, 'audit log in the lake', { icon: 'database', iconVar: '--violet', w: 220, delay: 1.2 });
    body += caption(VW / 2, 520, 'A trigger writes history in the same transaction; CDC streams it from the log without touching the write path.', { delay: 1.4 });
    return done('An audit history table written by a trigger, and the CDC alternative');
  }

  /* ── datamap: every place Ada's personal data lives ───────────────────── */
  if (view === 'datamap') {
    const req = tableCard(390, 70, { name: 'erasure request', icon: 'trash', tone: 'rose', w: 260, delay: 0,
      cols: [
        { name: 'user', type: '42 · Ada' },
        { name: 'received', type: '2026-03-14' },
        { name: 'answer within', type: '1 month' },
      ] });
    body += req.svg;
    const spots = [
      ['users row', 150, 280], ['orders.ship_address', 390, 280], ['users_audit.old_row', 630, 280], ['search index', 870, 280],
      ['events in the lake', 150, 350], ['Kafka topics', 390, 350], ['warehouse dims', 630, 350], ['nightly backups', 870, 350],
    ];
    spots.forEach(([t, x, y], i) => { body += chip(x, y, t, { icon: 'database', iconVar: '--red', w: 210, delay: 0.3 + i * 0.07 }); });
    body += chip(VW / 2, 440, 'soft delete ≠ erasure', { icon: 'alert', iconVar: '--amber', w: 220, delay: 1.0 });
    body += caption(VW / 2, 510, 'You cannot erase what you cannot find: the data map lists every copy of a person’s data.', { delay: 1.2 });
    return done('A data map of every copy of user 42’s personal data');
  }

  /* ── shred: per-user keys make immutable copies unreadable ────────────── */
  if (view === 'shred') {
    const keys = tableCard(50, 110, { name: 'user_keys', icon: 'key', tone: 'amber', w: 300, delay: 0,
      cols: [
        { name: '42', type: 'data key k42', key: true },
        { name: '43', type: 'data key k43', key: true },
        { name: '44', type: 'data key k44', key: true },
      ] });
    const log = tableCard(450, 110, { name: 'event log (append-only)', icon: 'scroll', tone: 'violet', w: 540, delay: 0.2,
      cols: [
        { name: 'OrderPlaced · user 42', type: 'enc(k42): 8f3a…' },
        { name: 'AddressChanged · user 42', type: 'enc(k42): c19e…' },
        { name: 'OrderPlaced · user 43', type: 'enc(k43): 77b0…' },
      ] });
    body += keys.svg + log.svg;
    body += chip(keys.cx, keys.bottom + 44, 'DELETE FROM user_keys WHERE user_id = 42', { icon: 'trash', iconVar: '--red', w: 330, delay: 0.6 });
    body += chip(log.cx, log.bottom + 44, 'backups hold only ciphertext', { icon: 'lock', iconVar: '--green', w: 280, delay: 0.7 });
    body += chip(150, 390, 'DynamoDB TTL', { icon: 'clock', iconVar: '--accent', w: 160, delay: 0.9 });
    body += chip(380, 390, 'BigQuery partition expiry', { icon: 'clock', iconVar: '--accent', w: 250, delay: 1.0 });
    body += chip(640, 390, 'Kafka retention.ms', { icon: 'clock', iconVar: '--accent', w: 200, delay: 1.1 });
    body += chip(870, 390, 'backups: 35 days', { icon: 'clock', iconVar: '--accent', w: 190, delay: 1.2 });
    body += caption(VW / 2, 470, 'Delete one key and every copy of the ciphertext is unreadable; retention ages the rest out.', { delay: 1.4 });
    return done('Crypto-shredding with per-user keys, plus retention limits');
  }

  /* ── hash: a hashed email is still personal data ──────────────────────── */
  if (view === 'hash') {
    const users = tableCard(70, 130, { name: 'users', icon: 'app', tone: 'green', w: 380, delay: 0,
      cols: [
        { name: 'id', type: '42', key: true },
        { name: 'email_hash', type: 'sha256 → 5e8f…c2', hot: true },
        { name: 'name', type: 'Deleted user' },
        { name: 'orders', type: '1001, 1005' },
      ] });
    body += users.svg;
    body += chip(770, 150, 'someone has ada@mail.com', { icon: 'search', iconVar: '--red', w: 260, delay: 0.4 });
    body += chip(770, 220, 'sha256(ada@mail.com) = 5e8f…c2', { icon: 'key', iconVar: '--amber', w: 320, delay: 0.5 });
    body += chip(770, 290, 'match → it is Ada', { icon: 'alert', iconVar: '--red', w: 200, delay: 0.6 });
    body += chip(290, 400, 'pseudonymised: still personal data', { icon: 'alert', iconVar: '--amber', w: 320, delay: 0.8 });
    body += chip(750, 400, 'anonymised: no way back', { icon: 'check', iconVar: '--green', w: 240, delay: 0.9 });
    body += caption(VW / 2, 480, 'A hash of a known identifier can be recomputed and matched. It hides the email; it does not hide the person.', { delay: 1.1 });
    return done('A hashed email is pseudonymous, not anonymous');
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const card = tableCard(210, 90, { name: 'deleting, remembering, forgetting', icon: 'layers', tone: 'accent', w: 620, delay: 0,
    cols: [
      { name: 'soft delete', type: 'undo + valid FKs · filter everywhere' },
      { name: 'archive table', type: 'clean live table · restore by move' },
      { name: 'audit trail', type: 'who · when · what · why' },
      { name: 'erasure', type: 'delete or anonymise every copy' },
      { name: 'crypto-shredding', type: 'immutable logs and backups' },
      { name: 'retention / TTL', type: 'data ages out by default' },
    ] });
  body += card.svg;
  body += caption(VW / 2, card.bottom + 60, 'Decide per table: how a row is deleted, how its history is kept, and how it is forgotten.', { delay: 0.9 });
  return done('Soft delete, archive, audit, erasure, crypto-shredding and retention');
}
