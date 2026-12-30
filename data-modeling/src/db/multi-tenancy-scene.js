/* multi-tenancy-scene.js — "Multi-Tenancy" on the flat schema canvas
   (engine/schema2d.js).

   One story: Taskly, 5,000 tenants. acme (1): project 10 "Launch", tasks 101
   "Draft PR" and 102 "Book venue". bolt (2): project 20 "Payroll", task 201
   "Run payroll", and task 202 "Expense report" that a bug points at acme's
   project 10. crane (3) is a small neighbour. acme is 40% of the load.

   Views: 'models', 'leak', 'keys', 'fk', 'rls', 'lifecycle', 'cells',
   'numbers', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'multi-tenancy';
const done = (aria, body, note) => assemble({ slug: SLUG, aria, body, note });

/* give one row/label (found by its exact text) a data-key so beats can use '#key' */
function keyText(svg, text, key) {
  return svg.replace(`>${esc(text)}</text>`, ` data-key="${key}">${esc(text)}</text>`);
}

const projectsCard = (x, y, w, delay) => tableCard(x, y, { name: 'projects', icon: 'folder', tone: 'violet', w, delay,
  cols: [
    { name: 'tenant_id', type: 'bigint', key: true },
    { name: 'id', type: 'bigint', key: true },
    { name: 'name', type: 'text' },
  ] });
const tasksCard = (x, y, w, delay) => tableCard(x, y, { name: 'tasks', icon: 'listOrdered', tone: 'accent', w, delay,
  cols: [
    { name: 'tenant_id', type: 'bigint', key: true },
    { name: 'id', type: 'bigint', key: true },
    { name: 'project_id', type: 'bigint', fk: true },
    { name: 'status', type: 'text' },
    { name: 'due', type: 'date' },
  ] });

const LEAKQ = 'SELECT id, title FROM tasks WHERE status = ’open’';

export function renderMultiTenancyScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── models: shared tables vs schema per tenant vs database per tenant ── */
  if (view === 'models') {
    const cols = [
      { t: 'shared tables', s: 'tenant_id on every row', c: ['one schema, one migration', 'cheapest per tenant', 'isolation = your WHERE (+ RLS)', 'restore one tenant: hard'], ic: ['check', 'check', 'alert', 'alert'] },
      { t: 'schema per tenant', s: 'acme.tasks, bolt.tasks', c: ['N schemas, N migrations', 'catalog grows with N', 'search_path per request', 'dump one schema: easy'], ic: ['alert', 'alert', 'sliders', 'check'] },
      { t: 'database per tenant', s: 'db_acme, db_bolt', c: ['strongest isolation', 'connections & cost × N', 'restore / drop one tenant: easy', 'cross-tenant reports: hard'], ic: ['lock', 'alert', 'check', 'alert'] },
    ];
    const W = 312, G = 22, X0 = (VW - (W * 3 + G * 2)) / 2;
    cols.forEach((c, i) => {
      const x = X0 + i * (W + G);
      body += band(x, 40, W, 350, c.t, { sub: c.s, delay: i * 0.12 });
      c.c.forEach((t, j) => {
        const v = c.ic[j] === 'alert' ? '--amber' : c.ic[j] === 'check' || c.ic[j] === 'lock' ? '--green' : '--accent';
        body += chip(x + W / 2, 140 + j * 66, t, { icon: c.ic[j], iconVar: v, w: 280, delay: 0.4 + i * 0.12 + j * 0.06 });
      });
    });
    body += chip(VW / 2, 440, 'most SaaS: shared tables, big tenants on their own cell', { icon: 'layers', iconVar: '--violet', w: 470, delay: 1.3 });
    body += caption(VW / 2, 520, 'From left to right, isolation gets stronger and every tenant costs more to run.', { delay: 1.5 });
    return done('Three multi-tenancy models side by side', body, snap.note);
  }

  /* ── leak: a forgotten filter and a cross-tenant pointer ──────────────── */
  if (view === 'leak') {
    const t = tableCard(40, 50, { name: 'tasks', icon: 'listOrdered', tone: 'accent', w: 420, delay: 0,
      cols: [
        { name: '101 · Draft PR', type: 'acme · project 10' },
        { name: '102 · Book venue', type: 'acme · project 10' },
        { name: '201 · Run payroll', type: 'bolt · project 20' },
        { name: '202 · Expense report', type: 'bolt · project 10', hot: true },
      ] });
    body += t.svg;
    body += chip(760, 70, LEAKQ, { icon: 'search', iconVar: '--accent', w: 440, delay: 0.4 });
    body += chip(760, 120, 'forgot: AND tenant_id = 1', { icon: 'alert', iconVar: '--red', w: 260, delay: 0.6 });
    const r = tableCard(580, 170, { name: 'acme dashboard sees', icon: 'app', tone: 'rose', w: 400, delay: 0.8,
      cols: [
        { name: '101 · Draft PR', type: 'acme' },
        { name: '102 · Book venue', type: 'acme' },
        { name: '201 · Run payroll', type: 'bolt', hot: true },
      ] });
    body += r.svg;
    body += chip(250, 320, 'task 202 (bolt) → project 10 (acme)', { icon: 'merge', iconVar: '--red', w: 340, delay: 1.0 });
    body += caption(VW / 2, 530, 'Neither query nor foreign key complains. One missing predicate shows a tenant another tenant’s data.', { delay: 1.3 });
    return done('A shared tasks table leaking rows across tenants', body, snap.note);
  }

  /* ── keys: tenant_id leads every PK and index ─────────────────────────── */
  if (view === 'keys') {
    const tn = tableCard(30, 40, { name: 'tenants', icon: 'app', tone: 'slate', w: 220, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'name', type: 'text' },
      ] });
    const p = projectsCard(280, 40, 320, 0.15);
    const t = tasksCard(640, 40, 370, 0.3);
    body += tn.svg + p.svg + t.svg;
    body += connector({ x: tn.right, y: tn.rowCy(0), side: 'right' }, { x: p.left, y: p.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.6 }).svg;
    body += connector({ x: p.right, y: p.rowCy(1), side: 'right' }, { x: t.left, y: t.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    const ix = tableCard(30, 290, { name: 'idx tasks (tenant_id, status, due)', icon: 'layers', tone: 'green', w: 430, delay: 0.8,
      cols: [
        { name: '1 · open · Mar 03', type: '→ task 101' },
        { name: '1 · open · Mar 09', type: '→ task 102' },
        { name: '2 · open · Mar 01', type: '→ task 201' },
      ] });
    body += ix.svg;
    body += chip(760, 300, 'PRIMARY KEY (tenant_id, id)', { icon: 'key', iconVar: '--amber', w: 380, delay: 1.0 });
    body += chip(760, 350, 'every query: WHERE tenant_id = $1', { icon: 'search', iconVar: '--accent', w: 380, delay: 1.1 });
    body += chip(760, 400, 'one tenant = one contiguous index range', { icon: 'layers', iconVar: '--green', w: 380, delay: 1.2 });
    body += chip(760, 450, 'Citus: distribute by tenant_id', { icon: 'server', iconVar: '--violet', w: 380, delay: 1.3 });
    body += caption(VW / 2, 540, 'The tenant is part of every row’s identity, so each tenant’s rows sit together in every index.', { delay: 1.5 });
    return done('Tables and an index with tenant_id as the leading key column', body, snap.note);
  }

  /* ── fk: composite foreign keys ────────────────────────────────────────── */
  if (view === 'fk') {
    const p = tableCard(40, 60, { name: 'projects', icon: 'folder', tone: 'violet', w: 330, delay: 0,
      cols: [
        { name: '(1, 10) Launch', type: 'acme' },
        { name: '(2, 20) Payroll', type: 'bolt' },
      ] });
    const t = tableCard(620, 60, { name: 'tasks', icon: 'listOrdered', tone: 'accent', w: 380, delay: 0.3,
      cols: [
        { name: '(1, 101) → (1, 10)', type: 'acme' },
        { name: '(2, 201) → (2, 20)', type: 'bolt' },
        { name: '(2, 202) → (2, 10)', type: 'bolt', hot: true },
      ] });
    body += p.svg + t.svg;
    body += connector({ x: t.left, y: t.rowCy(0), side: 'left' }, { x: p.right, y: p.rowCy(0), side: 'right' }, { delay: 0.7 }).svg;
    body += connector({ x: t.left, y: t.rowCy(1), side: 'left' }, { x: p.right, y: p.rowCy(1), side: 'right' }, { delay: 0.8 }).svg;
    body += chip(VW / 2, 280, 'FOREIGN KEY (tenant_id, project_id) REFERENCES projects (tenant_id, id)', { icon: 'key', iconVar: '--amber', w: 580, delay: 1.0 });
    body += chip(VW / 2, 340, 'no row (2, 10) in projects → foreign_key_violation', { icon: 'alert', iconVar: '--red', w: 460, delay: 1.1 });
    body += chip(VW / 2, 400, 'single-column FK project_id → projects(id) accepts it', { icon: 'merge', iconVar: '--amber', w: 460, delay: 1.2 });
    body += caption(VW / 2, 530, 'Rows show (tenant_id, id) → (tenant_id, project_id). A task can only reference a project of its own tenant.', { delay: 1.4 });
    return done('A composite foreign key rejecting a cross-tenant reference', body, snap.note);
  }

  /* ── rls: row-level security policy ────────────────────────────────────── */
  if (view === 'rls') {
    body += chip(VW / 2, 45, 'request for acme → BEGIN; SET LOCAL app.tenant_id = 1', { icon: 'app', iconVar: '--accent', w: 520, delay: 0 });
    body += chip(VW / 2, 95, 'USING (tenant_id = current_setting(’app.tenant_id’)::bigint)', { icon: 'lock', iconVar: '--green', w: 520, delay: 0.2 });
    body += chip(VW / 2, 145, LEAKQ, { icon: 'search', iconVar: '--amber', w: 520, delay: 0.4 });
    const t = tableCard(40, 195, { name: 'tasks', icon: 'listOrdered', tone: 'accent', w: 420, delay: 0.5,
      cols: [
        { name: '101 · Draft PR', type: 'tenant 1' },
        { name: '102 · Book venue', type: 'tenant 1' },
        { name: '201 · Run payroll', type: 'tenant 2' },
      ] });
    const r = tableCard(600, 195, { name: 'acme sees', icon: 'app', tone: 'green', w: 400, delay: 0.8,
      cols: [
        { name: '101 · Draft PR', type: 'tenant 1' },
        { name: '102 · Book venue', type: 'tenant 1' },
      ] });
    body += t.svg + r.svg;
    body += chip(300, 420, 'owner, superuser, BYPASSRLS skip policies', { icon: 'alert', iconVar: '--amber', w: 400, delay: 1.0 });
    body += chip(740, 420, 'ALTER TABLE tasks FORCE ROW LEVEL SECURITY', { icon: 'lock', iconVar: '--accent', w: 410, delay: 1.1 });
    body += caption(VW / 2, 530, 'Postgres adds the tenant predicate to every query on tasks, even the one that forgot it.', { delay: 1.3 });
    return done('Row-level security filtering a query to one tenant', body, snap.note);
  }

  /* ── lifecycle: export, restore, delete one tenant ─────────────────────── */
  if (view === 'lifecycle') {
    body += band(30, 40, 500, 340, 'shared tables', { sub: 'a query per table, filtered by tenant', delay: 0 });
    body += band(550, 40, 460, 340, 'database per tenant', { sub: 'one command per database', delay: 0.1 });
    const L = 280, R = 780;
    body += chip(L, 120, 'export: COPY (SELECT … WHERE tenant_id = 2)', { icon: 'download', iconVar: '--accent', w: 450, delay: 0.3 });
    body += chip(L, 180, 'restore: snapshot → scratch DB → copy tenant 2 back', { icon: 'replay', iconVar: '--amber', w: 450, delay: 0.4 });
    body += chip(L, 240, 'delete: DELETE … WHERE tenant_id = 2, children first', { icon: 'trash', iconVar: '--red', w: 450, delay: 0.5 });
    body += chip(L, 300, 'in batches, so no long locks or bloat', { icon: 'layers', iconVar: '--ink-2', w: 450, delay: 0.6 });
    body += chip(R, 120, 'export: pg_dump db_bolt', { icon: 'download', iconVar: '--accent', w: 400, delay: 0.5 });
    body += chip(R, 180, 'restore: pg_restore into db_bolt', { icon: 'replay', iconVar: '--green', w: 400, delay: 0.6 });
    body += chip(R, 240, 'delete: DROP DATABASE db_bolt', { icon: 'trash', iconVar: '--green', w: 400, delay: 0.7 });
    body += chip(VW / 2, 440, 'every model: backups hold bolt until retention expires', { icon: 'clock', iconVar: '--amber', w: 470, delay: 0.9 });
    body += caption(VW / 2, 530, 'bolt (tenant 2) wants an export, then a restore of yesterday, then to be erased.', { delay: 1.1 });
    return done('Exporting, restoring and deleting one tenant in two models', body, snap.note);
  }

  /* ── cells: noisy neighbour moves to its own cell ──────────────────────── */
  if (view === 'cells') {
    body += band(30, 30, 470, 270, 'cell 1', { sub: 'shared database', delay: 0 });
    body += band(540, 30, 470, 270, 'cell 2', { sub: 'same schema, own database', delay: 0.1 });
    body += chip(265, 110, 'acme · 40% of load', { icon: 'gauge', iconVar: '--red', w: 260, delay: 0.3 });
    body += chip(265, 160, 'bolt · small', { icon: 'app', iconVar: '--ink-2', w: 260, delay: 0.4 });
    body += chip(265, 210, 'crane · small', { icon: 'app', iconVar: '--ink-2', w: 260, delay: 0.45 });
    body += chip(265, 260, '… 4,997 more', { icon: 'layers', iconVar: '--ink-2', w: 260, delay: 0.5 });
    body += chip(775, 110, 'acme · own cell', { icon: 'gauge', iconVar: '--green', w: 260, delay: 0.6 });
    let d = tableCard(30, 330, { name: 'tenant_directory', icon: 'book', tone: 'violet', w: 320, delay: 0.7,
      cols: [
        { name: 'acme', type: 'cell-1' },
        { name: 'bolt', type: 'cell-1' },
        { name: 'crane', type: 'cell-1' },
      ] }).svg;
    d = keyText(d, 'cell-1', 'acell');
    body += d;
    body += chip(700, 345, '① copy WHERE tenant_id = 1', { icon: 'download', iconVar: '--accent', w: 420, delay: 0.9 });
    body += chip(700, 390, '② catch up: logical replication, row filter', { icon: 'replay', iconVar: '--accent', w: 420, delay: 1.0 });
    body += chip(700, 435, '③ pause acme writes, flip directory', { icon: 'pause', iconVar: '--amber', w: 420, delay: 1.1 });
    body += chip(700, 480, '④ delete acme rows from cell 1', { icon: 'trash', iconVar: '--red', w: 420, delay: 1.2 });
    body += caption(VW / 2, 550, 'Because tenant_id is in every key, a tenant is a clean slice that can move between cells.', { delay: 1.4 });
    return done('A noisy tenant moved to its own cell via a tenant directory', body, snap.note);
  }

  /* ── numbers: schema per tenant at 5,000 tenants ───────────────────────── */
  if (view === 'numbers') {
    body += band(30, 50, 470, 300, 'shared tables', { sub: 'one copy of the schema', delay: 0 });
    body += band(540, 50, 470, 300, 'schema per tenant', { sub: 'one copy per tenant', delay: 0.1 });
    body += chip(265, 160, '40 tables × 3 = 120 relations', { icon: 'grid', iconVar: '--green', w: 360, delay: 0.4 });
    body += chip(265, 240, 'migration: 1 run', { icon: 'check', iconVar: '--green', w: 360, delay: 0.5 });
    body += chip(775, 160, '5,000 × 120 = 600,000 relations', { icon: 'grid', iconVar: '--red', w: 360, delay: 0.6 });
    body += chip(775, 240, 'migration: 5,000 runs × 0.5 s ≈ 42 min', { icon: 'clock', iconVar: '--amber', w: 360, delay: 0.7 });
    body += caption(VW / 2, 430, 'Each table and each index is a relation in the catalog, with at least one file on disk.', { delay: 1.0 });
    body += caption(VW / 2, 520, 'Schema per tenant multiplies every object and every migration by the number of tenants.', { delay: 1.2 });
    return done('Catalog size and migration time for shared tables vs schema per tenant', body, snap.note);
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const p = projectsCard(40, 40, 320, 0);
  const t = tasksCard(640, 40, 360, 0.2);
  body += p.svg + t.svg;
  body += connector({ x: t.left, y: t.rowCy(2), side: 'left' }, { x: p.right, y: p.rowCy(1), side: 'right' }, { from: 'many', to: 'one', delay: 0.6 }).svg;
  body += chip(p.cx, 230, 'tenant_id first in every PK and index', { icon: 'key', iconVar: '--amber', w: 320, delay: 0.8 });
  body += chip(820, 300, 'FKs include tenant_id', { icon: 'merge', iconVar: '--accent', w: 360, delay: 0.9 });
  body += chip(VW / 2, 370, 'RLS: tenant_id = current_setting(…)', { icon: 'lock', iconVar: '--green', w: 400, delay: 1.0 });
  body += chip(VW / 2, 420, 'tenant_directory → cells', { icon: 'book', iconVar: '--violet', w: 400, delay: 1.1 });
  body += chip(VW / 2, 470, 'export · restore · delete one tenant', { icon: 'download', iconVar: '--ink-2', w: 400, delay: 1.2 });
  body += caption(VW / 2, 540, 'Shared tables made safe by keys and policy; big tenants on their own cell; every tenant a clean slice.', { delay: 1.4 });
  return done('Recap of the multi-tenant data model', body, snap.note);
}
