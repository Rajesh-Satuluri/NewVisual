/* content/multi-tenancy.js — the "Multi-Tenancy" lesson, as DATA.
   Same shape as content/booking-inventory.js. `scene` is a view-snapshot
   consumed by db/multi-tenancy-scene.js.

   Application data pattern: many customers (tenants) in one system. Choose
   shared tables, schema per tenant or database per tenant; in shared tables
   put tenant_id first in every key and index and in every foreign key; add
   Postgres row-level security as defence in depth; handle noisy neighbours by
   moving big tenants to their own cell; export, restore and delete one tenant.

   One story: Taskly, a project tool with 5,000 tenants. acme (tenant 1) has
   project 10 "Launch" with tasks 101 "Draft PR" and 102 "Book venue"; bolt
   (tenant 2) has project 20 "Payroll" with task 201 "Run payroll"; a bug tries
   to give bolt task 202 "Expense report" a pointer to acme's project 10. crane
   (tenant 3) is a small neighbour. acme is 40% of the load. */

import { fmt } from '../db/learn-cards.js';

const rels = v => v.tables * (1 + v.idx);

export const multiTenancyLesson = {
  id: 'multi-tenancy',
  title: 'Multi-Tenancy',
  group: 'Application Data Patterns',
  summary: 'One system, thousands of customers, and no customer may ever see another’s data. Choose shared tables, schema per tenant or database per tenant; put tenant_id first in every key, index and foreign key; add Postgres row-level security as a backstop; and plan for the big tenant who needs its own cell, and for exporting, restoring and deleting one tenant.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['mtTenants', 'mtModel', 'mtLeaks', 'guard'],
  legend: [],
  goals: [
    { text: 'Three models: shared tables, schema per tenant, database per tenant', step: 0 },
    { text: 'How shared tables leak: a missing filter, a cross-tenant pointer', step: 1 },
    { text: 'tenant_id first in every primary key and index', step: 2 },
    { text: 'Composite foreign keys keep rows inside their tenant', step: 3 },
    { text: 'Postgres row-level security as defence in depth', step: 4 },
    { text: 'Export, restore and delete one tenant', step: 5 },
    { text: 'Noisy neighbours, and moving a big tenant to its own cell', step: 6 },
    { text: 'What schema per tenant costs at 5,000 tenants', step: 7 },
    { text: 'The multi-tenant model, ready for an interview', step: 8 },
  ],

  check: {
    q: `<code>tasks</code> has row-level security enabled with the policy <code>USING (tenant_id = current_setting('app.tenant_id')::bigint)</code>. A nightly report connects as <code>taskly_owner</code>, the role that created the table, sets <code>app.tenant_id = '1'</code>, and runs <code>SELECT count(*) FROM tasks</code>. It counts every tenant's tasks. Why?`,
    answer: 3,
    options: [
      { text: 'RLS policies apply only to UPDATE and DELETE; a SELECT needs its own WHERE tenant_id clause.', why: 'A policy with only USING and no FOR clause applies to every command, SELECT included, and to INSERT too as its WITH CHECK. Ordinary roles running this query would see only tenant 1.' },
      { text: 'current_setting returns text, so the comparison with a bigint column silently fails open.', why: 'The policy casts the setting with <code>::bigint</code>, and a failed cast raises an error rather than returning every row. RLS fails closed: a policy that is false or NULL hides the row.' },
      { text: 'SET without LOCAL does not reach the policy; only SET LOCAL inside a transaction does.', why: 'Both set the parameter for the current session; LOCAL only limits it to the transaction. The difference matters with transaction pooling, not for whether a policy can read the value.' },
      { text: 'The table owner bypasses its own table’s policies unless the table has FORCE ROW LEVEL SECURITY.', why: 'Right. Owners (and superusers and BYPASSRLS roles) skip row-level security by default. Run reports as a separate role, or add <code>ALTER TABLE tasks FORCE ROW LEVEL SECURITY</code> so the owner is filtered too.' },
    ],
  },

  steps: [
    { // 0 — SETUP / three models
      chapter: 'setup', short: 'Three models',
      title: 'One app, 5,000 customers: three ways to separate them',
      body: [
        `Taskly is a project tool sold to companies; each customer is a <span class="term">tenant</span>. acme and bolt both have projects and tasks, and neither may ever see the other's. There are three classic ways to lay that out in a relational database.`,
        `<b>Shared tables</b>: one <code>tasks</code> table for everyone, with a <code>tenant_id</code> column on every row. Cheapest per tenant and one migration for all, but isolation is only as good as every query's filter. <b>Schema per tenant</b>: <code>acme.tasks</code>, <code>bolt.tasks</code>, chosen per request with <code>search_path</code>. Easy to dump one tenant, but 5,000 tenants means 5,000 copies of every table and every migration. <b>Database per tenant</b>: the strongest isolation and the easiest per-tenant restore or deletion, at the price of N databases, N connection pools and N migrations to run.`,
        `Most SaaS products start with shared tables and move only their largest or most demanding customers (regulated, or very big) onto dedicated databases. The rest of this lesson is about doing shared tables safely.`,
      ],
      callout: { kind: 'insight', text: 'The trade is isolation against cost per tenant. Shared tables are cheapest and riskiest; a database per tenant is safest and most expensive. Mixing them per tenant is normal.' },
      aside: [
        { kind: 'interview', text: `"Design a multi-tenant SaaS data model" is a staple. A strong answer names the three models and picks one with a reason (number of tenants, size skew, compliance), then shows how tenant_id appears in keys, foreign keys and indexes, and what happens when one tenant outgrows the rest.` },
      ],
      metrics: { mtTenants: '5,000', mtModel: 'choose', mtLeaks: '—', guard: '—' },
      beats: [
        { say: 'Shared tables: one tasks table, a tenant_id on every row.', show: ['shared tables'], para: 1,
          fx: [{ sweep: ['one schema, one migration', 'cheapest per tenant', 'isolation = your WHERE (+ RLS)', 'restore one tenant: hard'] }] },
        { say: 'Schema per tenant: a copy of every table for each customer.', show: ['schema per tenant'], para: 1,
          fx: [{ sweep: ['N schemas, N migrations', 'catalog grows with N', 'search_path per request', 'dump one schema: easy'] }] },
        { say: 'Database per tenant: strongest isolation, highest cost.', show: ['database per tenant'], para: 1,
          fx: [{ sweep: ['strongest isolation', 'connections & cost × N', 'restore / drop one tenant: easy', 'cross-tenant reports: hard'] }] },
        { say: 'Most products share tables and give the biggest tenants their own cell.', show: ['most SaaS: shared tables, big tenants on their own cell'], para: 2,
          fx: [{ pulse: 'most SaaS: shared tables, big tenants on their own cell', tone: 'good' }] },
      ],
      scene: { view: 'models', note: 'Shared tables, schema per tenant, database per tenant: isolation against cost.' },
    },
    { // 1 — PROBLEM / leaks
      chapter: 'problem', short: 'Leaks',
      title: 'How shared tables leak',
      body: [
        `acme's dashboard lists open tasks with <code>SELECT id, title FROM tasks WHERE status = 'open'</code>. Someone forgot <code>AND tenant_id = 1</code>. The query is valid, the tests (run with one tenant) pass, and in production acme sees bolt's task 201 "Run payroll". One missing predicate in one query is a data breach.`,
        `The second leak is quieter. A bug in the "move task" feature sets bolt's task 202 to <code>project_id = 10</code>, which is acme's project. The foreign key <code>project_id → projects(id)</code> is satisfied, because project 10 exists. Now acme's project page lists a bolt task, and bolt's task shows acme's project name.`,
      ],
      callout: { kind: 'warn', text: 'In shared tables, isolation is a property every query and every foreign key must preserve. One omission anywhere breaks it, and nothing errors.' },
      aside: [
        { kind: 'gotcha', text: `Leaks hide in the places nobody reviews as "queries": an admin search, a CSV export, a background job, a cache key without the tenant (<code>task:201</code> instead of <code>t2:task:201</code>), or a search index shared across tenants.` },
      ],
      metrics: { mtTenants: '5,000', mtModel: 'shared tables', mtLeaks: 2, guard: 'WHERE clause' },
      beats: [
        { say: 'One tasks table holds every tenant’s rows.', show: ['tasks'], para: 0,
          fx: [{ sweep: ['tasks.101 · Draft PR', 'tasks.102 · Book venue', 'tasks.201 · Run payroll', 'tasks.202 · Expense report'] }] },
        { say: 'acme’s dashboard query filters by status, and forgets the tenant.', show: ['SELECT id, title FROM tasks WHERE status = ’open’', 'forgot: AND tenant_id = 1'], para: 0,
          fx: [{ pulse: 'SELECT id, title FROM tasks WHERE status = ’open’' }, { pulse: 'forgot: AND tenant_id = 1', tone: 'bad', at: 500 }] },
        { say: 'So bolt’s payroll task lands on acme’s screen.', show: ['tasks', 'acme dashboard sees'], para: 0,
          fx: [{ fly: ['tasks.201 · Run payroll', 'acme dashboard sees.201 · Run payroll'], kind: 'bad', label: 'bolt' }, { tag: ['acme dashboard sees.201 · Run payroll', 'leak'], tone: 'bad', at: 1000 }] },
        { say: 'A bug points bolt’s task 202 at acme’s project 10. The plain foreign key accepts it.', show: ['tasks', 'task 202 (bolt) → project 10 (acme)'], para: 1,
          fx: [{ pulse: 'tasks.202 · Expense report', tone: 'bad' }, { pulse: 'task 202 (bolt) → project 10 (acme)', tone: 'bad', at: 400 }] },
      ],
      scene: { view: 'leak', note: 'A query without tenant_id shows bolt’s task to acme; a plain FK lets a bolt task point at acme’s project.' },
    },
    { // 2 — SOLUTION / tenant_id in keys
      chapter: 'solution', short: 'tenant_id keys',
      title: 'tenant_id first in every key and index',
      body: [
        `Make the tenant part of every row's identity: <code>PRIMARY KEY (tenant_id, id)</code> on projects and tasks, and <code>tenant_id</code> as the <em>first</em> column of every index, for example <code>CREATE INDEX ON tasks (tenant_id, status, due)</code>. The <code>tenants</code> table holds one row per customer, and every other table references it.`,
        `With tenant_id leading, one tenant's rows sit in one contiguous range of each index. acme's open-task query reads only the entries that start with 1, however many tenants there are, and a query that forgets the tenant gets no help from the index, so it shows up in slow-query logs instead of quietly scanning everyone.`,
        `It also prepares for scale. Distributed Postgres such as Citus shards "multi-tenant" schemas by <code>tenant_id</code> and co-locates each tenant's rows on one node, which works only if tenant_id is in every primary key and foreign key. Moving one tenant later is a copy of <code>WHERE tenant_id = 1</code> from every table.`,
      ],
      callout: { kind: 'tip', text: 'Every table, every primary key, every index, every query: tenant_id first. Treat a query without it as a bug.' },
      aside: [
        { kind: 'practice', text: `Make the tenant impossible to forget in code: the data-access layer takes the tenant from the authenticated request and adds it to every query (Rails' <code>acts_as_tenant</code>, Django's <code>django-multitenant</code>, or a repository base class). Lint raw SQL for tables that lack a tenant predicate.` },
      ],
      changes: ['~ projects PK → (tenant_id, id)', '~ tasks PK → (tenant_id, id)', '+ INDEX tasks (tenant_id, status, due)'],
      metrics: { mtTenants: '5,000', mtModel: 'shared tables', mtLeaks: 1, guard: 'PK (tenant_id, id)' },
      beats: [
        { say: 'Every table carries tenant_id, and it leads the primary key.', show: ['projects', 'tasks', 'PRIMARY KEY (tenant_id, id)'], para: 0,
          fx: [{ pulse: ['projects.tenant_id', 'tasks.tenant_id'] }, { pulse: 'PRIMARY KEY (tenant_id, id)', at: 500 }] },
        { say: 'Indexes start with tenant_id too: (tenant_id, status, due).', show: ['idx tasks (tenant_id, status, due)'], para: 0,
          fx: [{ sweep: ['idx tasks (tenant_id, status, due).1 · open · Mar 03', 'idx tasks (tenant_id, status, due).1 · open · Mar 09', 'idx tasks (tenant_id, status, due).2 · open · Mar 01'] }] },
        { say: 'acme’s query reads one contiguous range: the entries that start with 1.', show: ['idx tasks (tenant_id, status, due)', 'one tenant = one contiguous index range'], para: 1,
          fx: [{ pulse: ['idx tasks (tenant_id, status, due).1 · open · Mar 03', 'idx tasks (tenant_id, status, due).1 · open · Mar 09'], tone: 'good' }, { ghost: 'idx tasks (tenant_id, status, due).2 · open · Mar 01', at: 400 }, { pulse: 'one tenant = one contiguous index range', at: 700 }] },
        { say: 'Every query must say which tenant. The data layer adds it, never the caller.', show: ['every query: WHERE tenant_id = $1'], para: 1,
          fx: [{ pulse: 'every query: WHERE tenant_id = $1', tone: 'good' }] },
        { say: 'Citus and other sharded Postgres distribute by tenant_id, so a tenant stays on one node.', show: ['Citus: distribute by tenant_id'], para: 2,
          fx: [{ pulse: 'Citus: distribute by tenant_id' }] },
      ],
      scene: { view: 'keys', note: 'PRIMARY KEY (tenant_id, id) and indexes that start with tenant_id: one tenant, one index range.' },
    },
    { // 3 — TECHNIQUE / composite FK
      chapter: 'technique', short: 'Composite FK',
      title: 'Composite foreign keys: a row cannot point across tenants',
      body: [
        `Task 202's pointer into acme's project survived because the foreign key checked only <code>project_id</code>. Include the tenant in the reference:<br><code>ALTER TABLE tasks ADD FOREIGN KEY</code><br><code>&nbsp;(tenant_id, project_id)</code><br><code>&nbsp;REFERENCES projects (tenant_id, id);</code><br>It needs a unique key on <code>projects (tenant_id, id)</code>, which the primary key already is.`,
        `Now replay the bug. Task 202 belongs to tenant 2, so it must reference the pair (2, 10). There is no project (2, 10), only (1, 10) for acme and (2, 20) for bolt, so Postgres rejects the update with a <code>foreign_key_violation</code> (SQLSTATE 23503). The database itself guarantees that every task's project belongs to the same tenant.`,
      ],
      callout: { kind: 'insight', text: 'A single-column foreign key proves the target exists. A composite one with tenant_id proves it exists in the same tenant.' },
      aside: [
        { kind: 'gotcha', text: `Do it everywhere: comments → tasks, tasks → users (assignee), attachments → comments. A single-column FK anywhere in the graph is a path for one tenant's row to reference another's. Global lookup tables (countries, currencies) are the exception and need no tenant_id.` },
        { kind: 'interview', text: `Interviewers like this detail because it is easy to miss. Saying "every FK includes tenant_id, so a cross-tenant reference is a constraint violation, not a code-review item" signals you have run a multi-tenant system.` },
      ],
      changes: ['~ FOREIGN KEY (project_id) → FOREIGN KEY (tenant_id, project_id)'],
      metrics: { mtTenants: '5,000', mtModel: 'shared tables', mtLeaks: 0, guard: 'composite FK' },
      beats: [
        { say: 'Projects are keyed by (tenant_id, id): (1, 10) is acme’s, (2, 20) is bolt’s.', show: ['projects'], para: 1,
          fx: [{ sweep: ['projects.(1, 10) Launch', 'projects.(2, 20) Payroll'] }] },
        { say: 'Each task references its project by the pair (tenant_id, project_id).', show: ['FOREIGN KEY (tenant_id, project_id) REFERENCES projects (tenant_id, id)'], para: 0,
          fx: [{ pulse: 'FOREIGN KEY (tenant_id, project_id) REFERENCES projects (tenant_id, id)' }] },
        { say: 'acme’s task 101 finds (1, 10); bolt’s task 201 finds (2, 20).', show: ['tasks', 'projects'], para: 1,
          fx: [{ fly: ['tasks.(1, 101) → (1, 10)', 'projects.(1, 10) Launch'], kind: 'read', label: '(1, 10)' }, { fly: ['tasks.(2, 201) → (2, 20)', 'projects.(2, 20) Payroll'], kind: 'read', label: '(2, 20)', at: 500 }] },
        { say: 'Task 202 is bolt’s, so it would need (2, 10). No such project: rejected.', show: ['tasks', 'projects', 'no row (2, 10) in projects → foreign_key_violation'], para: 1,
          fx: [{ fly: ['tasks.(2, 202) → (2, 10)', 'projects'], kind: 'bad', label: '(2, 10)?', stay: false }, { cross: 'tasks.(2, 202) → (2, 10)', at: 900 }, { pulse: 'no row (2, 10) in projects → foreign_key_violation', tone: 'bad', at: 1100 }] },
        { say: 'With the old single-column key, the same update would have been accepted.', show: ['single-column FK project_id → projects(id) accepts it'], para: 0,
          fx: [{ pulse: 'single-column FK project_id → projects(id) accepts it', tone: 'warn' }] },
      ],
      scene: { view: 'fk', note: 'FOREIGN KEY (tenant_id, project_id): bolt’s task cannot reference acme’s project.' },
    },
    { // 4 — TECHNIQUE / RLS
      chapter: 'technique', short: 'Row security',
      title: 'Row-level security: a backstop for the forgotten WHERE',
      body: [
        `Postgres can add the tenant filter itself. Enable <span class="term">row-level security</span> and write one policy:<br><code>ALTER TABLE tasks</code><br><code>&nbsp;ENABLE ROW LEVEL SECURITY;</code><br><code>CREATE POLICY tenant_isolation</code><br><code>&nbsp;ON tasks USING (tenant_id =</code><br><code>&nbsp;current_setting('app.tenant_id')::bigint);</code><br>The policy applies to SELECT, UPDATE and DELETE, and, with no separate WITH CHECK, to the rows an INSERT or UPDATE writes.`,
        `Each request opens a transaction and runs <code>SET LOCAL app.tenant_id = '1'</code> (or <code>set_config('app.tenant_id', '1', true)</code>) for the authenticated tenant. Now acme's forgotten-WHERE query returns only 101 and 102: Postgres added the predicate. LOCAL matters with PgBouncer in transaction mode, where the next transaction on the same connection may belong to another tenant.`,
        `It is defence in depth, not a replacement for tenant_id in keys and queries. Superusers and roles with <code>BYPASSRLS</code> skip policies, and so does the table's <b>owner</b> unless you run <code>ALTER TABLE tasks FORCE ROW LEVEL SECURITY</code>. Connect the application as a separate, non-owner role.`,
      ],
      callout: { kind: 'tip', text: 'Keep the explicit WHERE tenant_id in queries (it is what the index uses) and let RLS catch the one you forget.' },
      aside: [
        { kind: 'gotcha', text: `If no tenant is set, <code>current_setting('app.tenant_id')</code> raises an error, which fails safely. With the <code>missing_ok</code> form <code>current_setting('app.tenant_id', true)</code> it returns NULL and the policy hides every row: also safe, but a silent empty page is harder to debug.` },
        { kind: 'practice', text: `Supabase builds its whole data API on this: every table exposed to clients has RLS policies keyed on the user or organisation from the request's JWT.` },
      ],
      changes: ['+ ENABLE ROW LEVEL SECURITY on tasks', '+ POLICY tenant_isolation USING (tenant_id = current_setting(…))', '+ SET LOCAL app.tenant_id per request'],
      metrics: { mtTenants: '5,000', mtModel: 'shared + RLS', mtLeaks: 0, guard: 'RLS policy' },
      beats: [
        { say: 'Each request starts a transaction and records its tenant: acme is 1.', show: ['request for acme → BEGIN; SET LOCAL app.tenant_id = 1'], para: 1,
          fx: [{ pulse: 'request for acme → BEGIN; SET LOCAL app.tenant_id = 1' }] },
        { say: 'The policy compares every row’s tenant_id with that setting.', show: ['USING (tenant_id = current_setting(’app.tenant_id’)::bigint)', 'tasks'], para: 0,
          fx: [{ pulse: 'USING (tenant_id = current_setting(’app.tenant_id’)::bigint)' }, { sweep: ['tasks.101 · Draft PR', 'tasks.102 · Book venue', 'tasks.201 · Run payroll'], at: 500 }] },
        { say: 'The query still forgets the tenant, but bolt’s row is filtered out by Postgres.', show: ['SELECT id, title FROM tasks WHERE status = ’open’', 'tasks'], para: 1,
          fx: [{ ghost: 'tasks.201 · Run payroll' }, { tag: ['tasks.201 · Run payroll', 'hidden'], tone: 'good', at: 300 }] },
        { say: 'acme sees exactly its own two tasks.', show: ['acme sees', 'tasks'], para: 1,
          fx: [{ fly: ['tasks.101 · Draft PR', 'acme sees.101 · Draft PR'], kind: 'read', label: '101' }, { fly: ['tasks.102 · Book venue', 'acme sees.102 · Book venue'], kind: 'read', label: '102', at: 400 }] },
        { say: 'But owners, superusers and BYPASSRLS roles skip policies. FORCE makes the owner obey too.', show: ['owner, superuser, BYPASSRLS skip policies', 'ALTER TABLE tasks FORCE ROW LEVEL SECURITY'], para: 2,
          fx: [{ pulse: 'owner, superuser, BYPASSRLS skip policies', tone: 'warn' }, { lock: 'ALTER TABLE tasks FORCE ROW LEVEL SECURITY', label: 'FORCE', at: 500 }] },
      ],
      scene: { view: 'rls', note: 'RLS adds tenant_id = current_setting(…) to every query: the forgotten WHERE no longer leaks.' },
    },
    { // 5 — TECHNIQUE / lifecycle
      chapter: 'technique', short: 'One tenant',
      title: 'Export, restore and delete one tenant',
      body: [
        `Tenants ask for things that touch only their own data. bolt wants a full export. A week later bolt deletes a project by mistake and wants yesterday's data back, without rolling back the other 4,999 tenants. Then bolt cancels and its data must be erased.`,
        `In <b>shared tables</b>, each is a per-table operation filtered by tenant. Export: <code>COPY (SELECT * FROM tasks WHERE tenant_id = 2) TO …</code> for each table (<code>pg_dump</code> cannot filter rows). Restore: recover a backup to a scratch database at the right point in time, then copy tenant 2's rows back. Delete: <code>DELETE … WHERE tenant_id = 2</code> from every table, children first or via <code>ON DELETE CASCADE</code> from <code>tenants</code>, in batches so no single statement locks or bloats for long.`,
        `With a <b>database per tenant</b> all three are one command: <code>pg_dump db_bolt</code>, <code>pg_restore</code> into a fresh <code>db_bolt</code>, <code>DROP DATABASE db_bolt</code>. Schema per tenant sits between: <code>pg_dump -n bolt</code> and <code>DROP SCHEMA bolt CASCADE</code>. In every model, existing backups still contain bolt until they age out, so state your retention period in the deletion promise.`,
      ],
      callout: { kind: 'insight', text: 'Shared tables make "one tenant" operations a query over every table. That is why tenant_id must be on every table, including the ones you think are global.' },
      aside: [
        { kind: 'practice', text: `Keep a registry of tenant-owned tables (or derive it from the schema: every table with a <code>tenant_id</code> column) and drive export and deletion from it. A test that fails when a new table lacks <code>tenant_id</code> keeps the registry honest.` },
      ],
      changes: ['+ per-tenant export (COPY … WHERE tenant_id)', '+ tenants → children ON DELETE CASCADE'],
      metrics: { mtTenants: '5,000', mtModel: 'shared + RLS', mtLeaks: 0, guard: 'RLS policy' },
      beats: [
        { say: 'bolt asks for an export, a restore, and finally deletion.', show: ['shared tables', 'database per tenant'], para: 0,
          fx: [{ pulse: ['shared tables', 'database per tenant'] }] },
        { say: 'Shared tables: export is a COPY of tenant 2’s rows from every table.', show: ['export: COPY (SELECT … WHERE tenant_id = 2)'], para: 1,
          fx: [{ pulse: 'export: COPY (SELECT … WHERE tenant_id = 2)' }, { tag: ['export: COPY (SELECT … WHERE tenant_id = 2)', 'per table'], tone: 'info', at: 500 }] },
        { say: 'Restore is a detour: recover a backup elsewhere, copy bolt’s rows back.', show: ['restore: snapshot → scratch DB → copy tenant 2 back'], para: 1,
          fx: [{ pulse: 'restore: snapshot → scratch DB → copy tenant 2 back', tone: 'warn' }] },
        { say: 'Delete runs table by table, children first, in batches.', show: ['delete: DELETE … WHERE tenant_id = 2, children first', 'in batches, so no long locks or bloat'], para: 1,
          fx: [{ pulse: 'delete: DELETE … WHERE tenant_id = 2, children first' }, { pulse: 'in batches, so no long locks or bloat', at: 400 }] },
        { say: 'Database per tenant: dump, restore and drop are single commands.', show: ['database per tenant'], para: 2,
          fx: [{ sweep: ['export: pg_dump db_bolt', 'restore: pg_restore into db_bolt', 'delete: DROP DATABASE db_bolt'] }] },
        { say: 'Either way, backups keep bolt until they expire.', show: ['every model: backups hold bolt until retention expires'], para: 2,
          fx: [{ pulse: 'every model: backups hold bolt until retention expires', tone: 'warn' }] },
      ],
      scene: { view: 'lifecycle', note: 'Per-tenant export, restore and delete: queries over every table, or one command per database.' },
    },
    { // 6 — TRADEOFF / noisy neighbours, cells
      chapter: 'tradeoff', short: 'Hot tenants',
      title: 'Noisy neighbours and the tenant who outgrows the rest',
      body: [
        `Tenants are never the same size. acme alone is 40% of Taskly's load; its month-end reports saturate the shared database and every other tenant's pages slow down. That is the <span class="term">noisy neighbour</span> problem, and shared tables make it everyone's problem.`,
        `First, contain it: per-tenant rate limits and quotas at the API, a <code>statement_timeout</code> for report queries, reports on a read replica, and the tenant id in every slow-query log line so you can see who is causing the load. When that is not enough, give acme its own <span class="term">cell</span>: a separate database (or shard) running the same schema.`,
        `Because tenant_id is in every key, the move is mechanical: ① bulk-copy <code>WHERE tenant_id = 1</code> into cell 2; ② catch up with logical replication (Postgres 15+ publications accept a row filter, <code>WHERE (tenant_id = 1)</code>); ③ pause acme's writes for seconds, wait for zero lag, and flip acme's row in a <code>tenant_directory</code> that routes requests; ④ delete acme's rows from cell 1.`,
      ],
      callout: { kind: 'tip', text: 'Route every request through a tenant → cell directory from day one, even with one cell. Then moving a tenant is a data copy and one row update, not a rewrite.' },
      aside: [
        { kind: 'interview', text: `Expect "one customer is 100× bigger than the rest, what now?". A strong answer: per-tenant limits first, then a directory-based cell architecture, the copy / catch-up / cut-over sequence, and the fact that composite keys with tenant_id made the tenant's data a clean slice.` },
        { kind: 'gotcha', text: `Global sequences and caches must survive the move: if ids come from a per-database sequence, acme's ids in cell 2 can collide with ids later issued in cell 1. Globally unique ids (UUIDv7, Snowflake-style) or keys scoped by tenant avoid this.` },
      ],
      changes: ['+ tenant_directory(tenant_id, cell)', '~ acme → cell-2'],
      metrics: { mtTenants: '5,000', mtModel: 'shared + own cell', mtLeaks: 0, guard: 'RLS + directory' },
      beats: [
        { say: 'Cell 1 holds every tenant, and acme alone is 40% of the load.', show: ['cell 1'], para: 0,
          fx: [{ ghost: 'acme · own cell' }, { pulse: 'acme · 40% of load', tone: 'bad' }, { tag: ['acme · 40% of load', 'noisy'], tone: 'bad', at: 500 }] },
        { say: 'Its neighbours slow down with it.', show: ['cell 1'], para: 0,
          fx: [{ sweep: ['bolt · small', 'crane · small', '… 4,997 more'] }, { tag: ['crane · small', 'slow'], tone: 'warn', at: 900 }] },
        { say: 'A directory routes every request: today all three point at cell-1.', show: ['tenant_directory'], para: 2,
          fx: [{ sweep: ['tenant_directory.acme', 'tenant_directory.bolt', 'tenant_directory.crane'] }] },
        { say: 'Copy acme’s rows to cell 2, then catch up with a row-filtered replication stream.', show: ['① copy WHERE tenant_id = 1', '② catch up: logical replication, row filter', 'cell 1', 'cell 2'], para: 2,
          fx: [{ fly: ['acme · 40% of load', 'acme · own cell'], kind: 'compact', label: 'tenant 1' }, { fill: 'acme · own cell', at: 1000 }, { pulse: '② catch up: logical replication, row filter', at: 1100 }] },
        { say: 'Pause acme’s writes briefly and flip its directory row to cell-2.', show: ['③ pause acme writes, flip directory', 'tenant_directory'], para: 2,
          fx: [{ pulse: '③ pause acme writes, flip directory' }, { relabel: ['#acell', 'cell-2'], at: 500 }, { pulse: 'tenant_directory.acme', tone: 'good', at: 600 }] },
        { say: 'Finally delete acme’s rows from cell 1. Its neighbours get their database back.', show: ['④ delete acme rows from cell 1', 'cell 1'], para: 2,
          fx: [{ ghost: 'acme · 40% of load' }, { pulse: '④ delete acme rows from cell 1', at: 300 }] },
      ],
      scene: { view: 'cells', note: 'acme moves to its own cell: copy, catch up, flip the directory, delete the old rows.' },
    },
    { // 7 — NUMBERS / schema per tenant cost
      chapter: 'numbers', short: 'Schema cost',
      title: 'What schema per tenant costs at scale',
      body: [
        `Schema per tenant looks tidy with ten customers. Count the objects. Every table and every index is a separate relation in Postgres's catalog, with at least one file on disk. Taskly has 40 tables with 2 indexes each: 40 × 3 = <b>120 relations</b> in shared tables. With a schema per tenant, 5,000 tenants × 120 = <b>600,000 relations</b>.`,
        `Every migration now runs 5,000 times. At half a second per schema that is 2,500 s, about <b>42 minutes</b>, during which tenants are on different schema versions and a failure halfway leaves a mix. Shared tables run each migration once. A large catalog also slows <code>pg_dump</code> and anything that lists tables, and every connection caches catalog entries for the relations it touches.`,
      ],
      callout: { kind: 'warn', text: 'Schema per tenant multiplies every table by the number of tenants. It suits hundreds of tenants, rarely tens of thousands.' },
      calc: {
        title: 'Relations and migration time: shared tables vs schema per tenant',
        intro: 'Each table and each index is one relation (more if wide columns add TOAST tables). A migration runs once per schema.',
        inputs: [
          { id: 'tenants', label: 'Tenants', min: 10, max: 100000, value: 5000, log: true, step: 10 },
          { id: 'tables', label: 'Tables in the app', min: 5, max: 200, value: 40, step: 5 },
          { id: 'idx', label: 'Indexes per table', min: 0, max: 8, value: 2, step: 1 },
          { id: 'mig', label: 'Migration time per schema', min: 0.05, max: 10, value: 0.5, log: true, step: 0.05, unit: 's', fmt: v => fmt.dec(v, 2) },
        ],
        outputs: [
          { label: 'Relations, shared tables', value: v => rels(v), fmt: n => fmt.int(n), tone: () => 'good' },
          { label: 'Relations, schema per tenant', value: v => v.tenants * rels(v), fmt: n => fmt.int(n), tone: (v, n) => n > 1e6 ? 'bad' : n > 1e5 ? 'warn' : null },
          { label: 'Migration, shared tables', value: v => v.mig * 1000, fmt: n => fmt.time(n), tone: () => 'good' },
          { label: 'Migration, schema per tenant', value: v => v.tenants * v.mig * 1000, fmt: n => fmt.time(n), tone: (v, n) => n > 3600000 ? 'bad' : n > 600000 ? 'warn' : null },
        ],
        bars: {
          title: 'Relations in the catalog',
          log: true,
          fmt: n => fmt.big(n),
          items: v => [
            { label: 'shared tables', value: rels(v), tone: 'good' },
            { label: 'schema per tenant', value: v.tenants * rels(v), tone: 'warn' },
            { label: 'database per tenant', value: v.tenants * rels(v), tone: 'bad', note: `${fmt.int(v.tenants)} databases` },
          ],
        },
        note: v => `With <b>${fmt.int(v.tenants)}</b> tenants and <b>${fmt.int(rels(v))}</b> relations per copy of the schema, schema per tenant holds <b>${fmt.int(v.tenants * rels(v))}</b> relations and each migration takes <b>${fmt.time(v.tenants * v.mig * 1000)}</b> end to end. Shared tables: <b>${fmt.int(rels(v))}</b> and one run.`,
      },
      aside: [
        { kind: 'gotcha', text: `Run per-schema migrations in batches with a version table per schema, and make the application tolerate both versions while a rollout is in flight. The same discipline applies to database per tenant, plus one connection pool per database.` },
      ],
      metrics: { mtTenants: '5,000', mtModel: 'schema / tenant?', mtLeaks: 0, guard: '—' },
      beats: [
        { say: 'Shared tables: 40 tables, each with 2 indexes, is 120 relations in total.', show: ['shared tables', '40 tables × 3 = 120 relations'], para: 0,
          fx: [{ pulse: '40 tables × 3 = 120 relations', tone: 'good' }] },
        { say: 'Schema per tenant copies all 120 for each of 5,000 tenants: 600,000 relations.', show: ['schema per tenant', '5,000 × 120 = 600,000 relations'], para: 0,
          fx: [{ pulse: '5,000 × 120 = 600,000 relations', tone: 'bad' }, { tag: ['5,000 × 120 = 600,000 relations', '×5,000'], tone: 'bad', at: 500 }] },
        { say: 'A migration runs once in shared tables …', show: ['migration: 1 run'], para: 1,
          fx: [{ pulse: 'migration: 1 run', tone: 'good' }] },
        { say: '… and 5,000 times with a schema each: about 42 minutes at half a second per schema.', show: ['migration: 5,000 runs × 0.5 s ≈ 42 min'], para: 1,
          fx: [{ pulse: 'migration: 5,000 runs × 0.5 s ≈ 42 min', tone: 'warn' }] },
      ],
      scene: { view: 'numbers', note: '5,000 tenants × 120 relations = 600,000; a migration runs 5,000 times.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The multi-tenant model, end to end',
      body: [
        `Pick the model per tenant: shared tables for the many, a dedicated cell or database for the few that are huge or regulated, and a <code>tenant_directory</code> that routes each request. In shared tables, <code>tenant_id</code> leads every primary key and index, and every foreign key includes it, so a row cannot reference another tenant.`,
        `Row-level security with <code>current_setting('app.tenant_id')</code> catches the query that forgets the filter, as long as the app connects as a non-owner role or the table has FORCE. Plan for one-tenant operations from the start: export, point-in-time restore and deletion of a single tenant, and the move of a big tenant to its own cell.`,
      ],
      callout: { kind: 'insight', text: 'Interview script: three models and why → tenant_id in every PK, index and FK → RLS as backstop → noisy neighbours, limits, cells and a directory → per-tenant export, restore and delete.' },
      aside: [
        { kind: 'tryit', text: `In Postgres: create <code>tasks</code> with RLS and the policy above, create a non-owner role <code>app</code>, insert rows for tenants 1 and 2 as the owner, then <code>SET ROLE app; SET app.tenant_id = '1'; SELECT * FROM tasks;</code>. Switch to <code>'2'</code> and watch the rows change; <code>RESET ROLE</code> and watch the owner see everything.` },
      ],
      metrics: { mtTenants: '5,000', mtModel: 'shared + cells', mtLeaks: 0, guard: 'keys + FK + RLS' },
      beats: [
        { say: 'Every table leads with tenant_id, in its primary key and its indexes.', show: ['projects', 'tasks', 'tenant_id first in every PK and index'], para: 0,
          fx: [{ pulse: ['projects.tenant_id', 'tasks.tenant_id'] }, { pulse: 'tenant_id first in every PK and index', at: 400 }] },
        { say: 'Foreign keys include the tenant, so a task’s project is always its own tenant’s.', show: ['tasks', 'projects', 'FKs include tenant_id'], para: 0,
          fx: [{ fly: ['tasks.project_id', 'projects.id'], kind: 'read', label: '(t, id)' }, { pulse: 'FKs include tenant_id', tone: 'good', at: 900 }] },
        { say: 'RLS filters by the request’s tenant as a backstop.', show: ['RLS: tenant_id = current_setting(…)'], para: 1,
          fx: [{ lock: 'RLS: tenant_id = current_setting(…)', label: 'policy' }] },
        { say: 'A directory routes tenants to cells, and each tenant can be exported, restored and deleted alone.', show: ['tenant_directory → cells', 'export · restore · delete one tenant'], para: 1,
          fx: [{ pulse: 'tenant_directory → cells' }, { pulse: 'export · restore · delete one tenant', at: 400 }] },
      ],
      scene: { view: 'recap', note: 'tenant_id in every key and FK, RLS as backstop, a directory of cells, per-tenant operations.' },
    },
  ],
};
