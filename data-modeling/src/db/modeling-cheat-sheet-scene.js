/* modeling-cheat-sheet-scene.js — the "Data Modeling Cheat Sheet" review scene,
   on the flat schema CANVAS (engine/schema2d.js). A Mastery & Review reference:
   six themed cards, one per step — keys, normalization, relationships,
   dimensional, NoSQL and pick-the-model — each a dense band framed with chips
   (and a small tableCard where a shape helps the reading).

   Motion is CSS, keyed off a fresh mount each step: bands fade in, chips pop,
   cards rise in, connectors self-draw. One fixed snapshot per step.

   Input: a view-snapshot { view, note }.
   Output: { svg, layer, rail, flows, note } (shell contract).

   Views: 'keys', 'normalize', 'relationships', 'dimensional', 'nosql',
   'windows', 'cohorts', 'funnels', 'loads', 'money', 'integrity', 'recap'.
   The six later cards are SQL cards: two tableCards whose rows read
   "what it is" (left) → "the exact shape" (right, mono), plus two gotcha chips.
   Any unknown view falls through to the 'recap' path. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

/* a titled reference card: a band frame with a stack of one-liner chips */
function refCard(x, y, w, title, sub, rows, delay, iv) {
  const h = 70 + rows.length * 56;
  let s = band(x, y, w, h, title, { sub, delay });
  rows.forEach((r, i) => {
    s += chip(x + w / 2, y + 74 + i * 56, r, { icon: iv[i] ? iv[i].ic : 'chevron', iconVar: iv[i] ? iv[i].v : '--accent', w: w - 44, delay: delay + 0.3 + i * 0.12 });
  });
  return s;
}

/* a SQL card: a tableCard whose rows are "meaning → exact shape" */
function sqlCard(x, y, w, name, tone, icon, rows, delay) {
  return tableCard(x, y, { name, icon, tone, w, delay, cols: rows.map(([n, t, hot]) => ({ name: n, type: t, hot: !!hot })) });
}

/* the six SQL views: two cards side by side, two gotcha chips, a caption */
const SQL_VIEWS = {
  windows: {
    aria: 'Sessions and window-function reference card',
    left: ['sessionize', 'green', 'clock', [
      ['previous event', 'LAG(event_ts) OVER w'],
      ['new-session flag', 'NULL or gap > 30 min → 1', true],
      ['session number', 'running SUM(is_new) OVER w', true],
      ['window w', 'PARTITION BY user ORDER BY ts, id'],
      ['session rows', 'GROUP BY user_id, session_seq'],
    ]],
    right: ['window patterns', 'accent', 'layers', [
      ['latest / dedupe', 'ROW_NUMBER() OVER (…) = 1', true],
      ['top-N with ties', 'RANK 1,2,2,4 · DENSE 1,2,2,3'],
      ['running total', 'SUM … ROWS UNBOUNDED PRECEDING'],
      ['last N days', 'RANGE frame, or a date spine'],
      ['day over day', 'LAG(x), check day − LAG(day)'],
      ['streaks', 'day − ROW_NUMBER() = island id'],
    ]],
    chips: [['timeout from the gap distribution, then frozen', 'clock', '--green'], ['ORDER BY with no frame = RANGE: write ROWS', 'alert', '--amber']],
    cap: 'Sessions are LAG, a flag and a running SUM. Every other pattern is a choice of PARTITION BY, ORDER BY and frame.',
  },
  cohorts: {
    aria: 'Active users, cumulative tables and retention reference card',
    left: ['users_cumulated', 'green', 'app', [
      ['grain', 'user × snapshot_date'],
      ['build', 'yesterday FULL OUTER JOIN today', true],
      ['shift + set', 'bits >> 1 | IF(active, 1 << 27, 0)', true],
      ['DAU', 'bits >> 27 = 1'],
      ['WAU · L7', 'BIT_COUNT(bits >> 21) > 0'],
      ['MAU · L28', 'BIT_COUNT(bits) > 0'],
    ]],
    right: ['retention', 'accent', 'grid', [
      ['day_n', 'DATE_DIFF(activity, cohort, DAY)'],
      ['numerator', 'COUNT(DISTINCT user_id)'],
      ['denominator', 'size from the cohort table', true],
      ['classic D7', 'day_n = 7'],
      ['bracket D7', 'day_n BETWEEN 7 AND 13'],
      ['unbounded D7', 'day_n >= 7'],
    ]],
    chips: [['Σ DAU = user-days, not users', 'alert', '--amber'], ['average mature cohorts: SUM(retained) / SUM(size)', 'check', '--green']],
    cap: 'Fold activity into one bitmap per user per day; read DAU, WAU and MAU from one partition. Retention: cohort ⋈ activity ÷ cohort size.',
  },
  funnels: {
    aria: 'Funnel and experiment SQL reference card',
    left: ['funnel', 'green', 'chevron', [
      ['anchor', 'first view → viewed_at'],
      ['next step', 'LEFT JOIN … AND e.ts > prev_ts', true],
      ['window', 'AND e.ts <= viewed_at + 7 DAY'],
      ['first time', 'MIN(e.ts) AS carted_at'],
      ['counts', 'COUNT(viewed_at), COUNT(carted_at)'],
      ['overall', 'product of the step rates'],
    ]],
    right: ['experiment', 'violet', 'scale', [
      ['bucket', 'hash(salt, unit_id) mod 100'],
      ['outcome join', 'o.ts >= first_exposed_at in ON', true],
      ['zero units', 'LEFT JOIN from exposures'],
      ['ITT', 'all assigned · unbiased, diluted'],
      ['triggered', 'reached the change · symmetric'],
      ['SRM check', 'χ² = Σ (n − expected)² / expected', true],
    ]],
    chips: [['each funnel step a subset of the one before', 'check', '--green'], ['SRM test before reading any metric', 'alert', '--amber']],
    cap: 'A funnel counts journeys in order and in a window. An experiment counts units from exposure, at the unit you randomized.',
  },
  loads: {
    aria: 'Late data, idempotent loads, lakehouse and data-quality reference card',
    left: ['late data loads', 'amber', 'clock', [
      ['partition by', 'event_date (event time)'],
      ['lookback', 'rebuild the last N event dates', true],
      ['aggregates', 'overwrite whole partitions'],
      ['events', 'MERGE ON t.event_id = s.event_id', true],
      ['insert rule', 'WHEN NOT MATCHED THEN INSERT'],
      ['source dedupe', 'ROW_NUMBER() … = 1 first'],
      ['late dim row', 'point at an inferred member'],
    ]],
    right: ['lakehouse + quality', 'accent', 'database', [
      ['commit', 'pointer swap or log entry'],
      ['time travel', 'VERSION AS OF <n>'],
      ['copy-on-write', 'rewrite files · plain reads'],
      ['merge-on-read', 'delete files · compact later'],
      ['upkeep', 'compaction + snapshot expiry'],
      ['row tests', 'unique · not_null · relationships'],
      ['publish', 'write → audit → atomic swap', true],
    ]],
    chips: [['INSERT … SELECT is not idempotent', 'alert', '--red'], ['MERGE matches source to target, not to itself', 'alert', '--amber']],
    cap: 'Report by event time, rebuild a lookback window, and make every load safe to run twice. Table formats and tests keep it honest.',
  },
  money: {
    aria: 'Ledger, multi-tenancy and ID generation reference card',
    left: ['ledger', 'amber', 'listOrdered', [
      ['entry rule', 'Σ amount = 0 per entry, currency', true],
      ['audit query', 'GROUP BY entry_id HAVING SUM <> 0'],
      ['enforce', 'deferred constraint trigger'],
      ['amounts', 'bigint minor units + currency'],
      ['retries', 'UNIQUE idem_key · ON CONFLICT', true],
      ['corrections', 'reversing entry, never UPDATE'],
      ['balance', 'SUM(postings), cache + version'],
    ]],
    right: ['tenancy + ids', 'accent', 'key', [
      ['primary key', 'PRIMARY KEY (tenant_id, id)', true],
      ['index', '(tenant_id, status, due)'],
      ['foreign key', '(tenant_id, project_id) → projects'],
      ['backstop', 'RLS: tenant_id = app.tenant_id'],
      ['one database', 'bigint identity, 8 bytes'],
      ['many writers', 'UUIDv7 · ULID · Snowflake'],
      ['in URLs', 'opaque public_id + authz'],
    ]],
    chips: [['postings sum to zero, per entry, per currency', 'check', '--green'], ['tenant_id leads every key, index and FK', 'key', '--accent']],
    cap: 'Money: append-only double entry in integer minor units, idempotent by key. Tenants: tenant_id first. IDs: pick by who mints them.',
  },
  integrity: {
    aria: 'Time zones, JSON, polymorphic shapes, bookings and deletes reference card',
    left: ['time + json', 'violet', 'clock', [
      ['past events', 'timestamptz = a UTC instant', true],
      ['where / who', 'tz text: an IANA name'],
      ['future local', 'local timestamp + tz'],
      ['local day', '(ts AT TIME ZONE tz)::date'],
      ['JSON search', 'attrs @> \'{"size": "M"}\''],
      ['JSON index', 'GIN (attrs jsonb_path_ops)'],
      ['hot key', 'GENERATED ALWAYS AS (…) STORED'],
    ]],
    right: ['shapes + bookings', 'amber', 'grid', [
      ['exclusive arc', 'CHECK (num_nonnulls(a, b) = 1)', true],
      ['supertype', 'one FK → commentables(id)'],
      ['no overlap', 'EXCLUDE … (room_id WITH =, stay WITH &&)', true],
      ['counter', 'UPDATE … WHERE booked < total'],
      ['soft delete', 'partial UNIQUE on live rows'],
      ['RBAC check', 'EXISTS user_roles ⋈ role_perms'],
    ]],
    chips: [['timestamptz stores no zone: keep the name', 'clock', '--violet'], ['->> = skips GIN: search with @>', 'alert', '--amber']],
    cap: 'Instants in UTC, zones by name; JSONB searched by containment; references and bookings guarded by constraints, not app checks.',
  },
};

export function renderModelingCheatSheetScene(snap, opts = {}) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── the six SQL cards (product analytics + application patterns) ──────── */
  if (SQL_VIEWS[view]) {
    const v = SQL_VIEWS[view];
    const L = sqlCard(45, 118, 465, v.left[0], v.left[1], v.left[2], v.left[3], 0.2);
    const R = sqlCard(530, 118, 465, v.right[0], v.right[1], v.right[2], v.right[3], 0.45);
    body += L.svg + R.svg;
    const cy = Math.max(L.bottom, R.bottom) + 38;
    body += chip(L.cx, cy, v.chips[0][0], { icon: v.chips[0][1], iconVar: v.chips[0][2], delay: 1.2 });
    body += chip(R.cx, cy, v.chips[1][0], { icon: v.chips[1][1], iconVar: v.chips[1][2], delay: 1.35 });
    body += caption(VW / 2, 562, v.cap, { delay: 1.6 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: v.aria, body, note: snap.note });
  }

  /* ── keys: natural vs surrogate vs composite ───────────────────────────── */
  if (view === 'keys') {
    body += refCard(100, 120, 500, 'Keys', 'identify a row uniquely', [
      'natural — real-world id (email, ISBN)',
      'surrogate — minted, stable, meaningless',
      'composite — unique only together',
    ], 0.2, [{ ic: 'globe', v: '--amber' }, { ic: 'key', v: '--accent' }, { ic: 'merge', v: '--violet' }]);
    const junc = tableCard(660, 150, {
      name: 'order_items', icon: 'grid', tone: 'violet', w: 290,
      cols: [
        { name: 'order_id', type: 'int', key: true },
        { name: 'product_id', type: 'int', key: true },
        { name: 'qty', type: 'int' },
      ],
    });
    body += junc.svg;
    body += chip(junc.cx, junc.bottom + 40, 'composite PK = both keys', { icon: 'key', iconVar: '--amber', w: 250, delay: 1.3 });
    body += caption(VW / 2, 560, 'Surrogate for a stable primary key, natural as a unique constraint beside it, composite where a row exists only as the pairing of two others.', { delay: 1.6 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Keys reference card: natural, surrogate and composite', body, note: snap.note });
  }

  /* ── normalize: the normal-form rungs, one line each ───────────────────── */
  if (view === 'normalize') {
    const rungs = [
      { t: '1NF', s: 'atomic cells · no repeating groups · a key' },
      { t: '2NF', s: 'no partial dependency on a composite key' },
      { t: '3NF', s: 'no transitive dependency (non-key → non-key)' },
      { t: 'BCNF', s: 'every determinant is a candidate key' },
      { t: 'Min cover', s: 'split RHS · strip extraneous LHS · drop implied FDs' },
    ];
    rungs.forEach((r, i) => {
      const y = 112 + i * 78;
      body += band(120, y, 620, 64, r.t, { sub: r.s, delay: 0.2 + i * 0.15 });
      body += chip(840, y + 32, i < 4 ? r.t : '→ 3NF synthesis', { icon: i < 4 ? 'check' : 'chevron', iconVar: '--green', w: i < 4 ? 110 : 170, delay: 0.5 + i * 0.15 });
    });
    body += caption(VW / 2, 562, 'The key, the whole key, and nothing but the key. A minimal cover is the input to 3NF synthesis: lossless and dependency-preserving.', { delay: 1.1 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Normalization reference card: 1NF through BCNF', body, note: snap.note });
  }

  /* ── relationships: 1:1 / 1:N / M:N with crow's-foot connectors ────────── */
  if (view === 'relationships') {
    const defs = [
      { y: 130, label: '1 : 1', sub: 'split table · FK + unique', from: 'one', to: 'one', iv: '--accent' },
      { y: 250, label: '1 : N', sub: 'child holds the FK', from: 'one', to: 'many', iv: '--green' },
      { y: 370, label: 'M : N', sub: 'junction table, FK each side', from: 'many', to: 'many', iv: '--violet' },
    ];
    defs.forEach((d, i) => {
      const a = tableCard(130, d.y, { name: 'A', icon: 'app', tone: 'slate', w: 120, delay: 0.2 + i * 0.12, cols: [{ name: 'id', type: 'pk', key: true }] });
      const b = tableCard(500, d.y, { name: 'B', icon: 'app', tone: 'slate', w: 120, delay: 0.25 + i * 0.12, cols: [{ name: 'id', type: 'pk', key: true }] });
      body += a.svg + b.svg;
      body += connector(
        { x: a.right, y: a.rowCy(0), side: 'right' },
        { x: b.left, y: b.rowCy(0), side: 'left' },
        { from: d.from, to: d.to, delay: 0.7 + i * 0.12 }).svg;
      body += chip(700, d.y + 37, d.label, { icon: 'merge', iconVar: d.iv, w: 100, delay: 0.9 + i * 0.12 });
      const subW = d.sub.length * 7.2 + 40;   // chip()'s auto width: text + icon + padding
      body += chip(766 + subW / 2, d.y + 37, d.sub, { icon: 'chevron', iconVar: '--ink-2', w: subW, delay: 1.0 + i * 0.12 });
    });
    body += caption(VW / 2, 560, 'A bar reads "one", the splayed foot reads "many". Every M:N is two 1:N relationships through a junction table that owns the pairing.', { delay: 1.5 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Relationships reference card: 1:1, 1:N and M:N with crow\'s feet', body, note: snap.note });
  }

  /* ── dimensional: fact / dim / grain + the SCD types ───────────────────── */
  if (view === 'dimensional') {
    const fact = tableCard(90, 160, {
      name: 'fact_sales', icon: 'listOrdered', tone: 'amber', w: 250,
      cols: [
        { name: 'date_key', type: 'fk', fk: true },
        { name: 'customer_key', type: 'fk', fk: true },
        { name: 'amount', type: 'measure', hot: true },
      ],
    });
    const dim = tableCard(430, 170, {
      name: 'dim_customer', icon: 'app', tone: 'accent', w: 230, delay: 0.3,
      cols: [{ name: 'customer_key', type: 'pk', key: true }, { name: 'region', type: 'text' }],
    });
    body += fact.svg + dim.svg;
    body += connector(
      { x: fact.right, y: fact.rowCy(1), side: 'right' },
      { x: dim.left, y: dim.rowCy(0), side: 'left' },
      { from: 'many', to: 'one', delay: 0.9 }).svg;
    body += chip(fact.cx, fact.top - 26, 'grain = one row per sale', { icon: 'target', iconVar: '--amber', w: 250, delay: 1.1 });
    body += band(725, 112, 270, 410, 'SCD types', { sub: 'when a dim attribute changes', delay: 0.6 });
    [
      { t: 'Type 0 · retain original', iv: '--ink-2' },
      { t: 'Type 1 · overwrite', iv: '--red' },
      { t: 'Type 2 · new versioned row', iv: '--green' },
      { t: 'Type 3 · prior-value column', iv: '--violet' },
      { t: 'Type 4 · mini-dimension', iv: '--accent' },
      { t: 'Type 5 · 4 + current outrigger', iv: '--accent' },
      { t: 'Type 6 · 1 + 2 + 3 hybrid', iv: '--amber' },
      { t: 'Type 7 · surrogate + durable key', iv: '--amber' },
    ].forEach((r, i) => {
      body += chip(860, 186 + i * 42, r.t, { icon: 'layers', iconVar: r.iv, w: 246, delay: 1.2 + i * 0.08 });
    });
    body += caption(VW / 2, 562, 'Fact = measures plus keys, dimension = context, grain = what one fact row means. The SCD type is chosen per attribute.', { delay: 1.7 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'Dimensional reference card: fact, dimension, grain and SCD types', body, note: snap.note });
  }

  /* ── nosql: access-pattern-first + single-table design ─────────────────── */
  if (view === 'nosql') {
    body += refCard(90, 120, 470, 'NoSQL', 'access-pattern-first', [
      'list the queries first',
      'embed what you read together',
      'reference what you read apart',
      'guard writes: attribute_not_exists',
    ], 0.2, [{ ic: 'search', v: '--accent' }, { ic: 'merge', v: '--green' }, { ic: 'file', v: '--violet' }, { ic: 'check', v: '--amber' }]);
    const tbl = tableCard(620, 160, {
      name: 'single-table', icon: 'database', tone: 'violet', w: 340,
      cols: [
        { name: 'PK (partition key)', type: 'CUST#42', key: true },
        { name: 'SK (sort key)', type: 'ORDER#1', hot: true },
        { name: 'SK (sort key)', type: 'ORDER#2', hot: true },
        { name: 'type', type: 'Order' },
      ],
    });
    body += tbl.svg;
    body += chip(tbl.cx, tbl.bottom + 40, 'one item collection, one query', { icon: 'bolt', iconVar: '--violet', w: 290, delay: 1.3 });
    body += caption(VW / 2, 560, 'The queries come first; the schema is their shadow. Single-table packs entities under a partition key, sorted by a sort key, so related items fetch in one read.', { delay: 1.6 });
    return assemble({ slug: 'modeling-cheat-sheet', aria: 'NoSQL reference card: access-pattern-first and single-table design', body, note: snap.note });
  }

  /* ── recap / pick: OLTP vs OLAP, normalize vs denormalize ──────────────── */
  body += band(70, 140, 420, 320, 'OLTP', { sub: 'run the business · writes', delay: 0.2 });
  body += band(550, 140, 420, 320, 'OLAP', { sub: 'report on it · reads', delay: 0.4 });
  [
    { x: 280, y: 215, t: 'normalized schema', ic: 'check', iv: '--green' },
    { x: 280, y: 275, t: 'integrity by keys', ic: 'key', iv: '--amber' },
    { x: 280, y: 335, t: 'write-safe', ic: 'check', iv: '--green' },
    { x: 280, y: 395, t: 'constraints guard invariants', ic: 'key', iv: '--amber' },
  ].forEach(c => { body += chip(c.x, c.y, c.t, { icon: c.ic, iconVar: c.iv, w: 290, delay: 0.8 }); });
  [
    { x: 760, y: 215, t: 'denormalized shapes', ic: 'check', iv: '--green' },
    { x: 760, y: 275, t: 'star · document · view', ic: 'grid', iv: '--accent' },
    { x: 760, y: 335, t: 'read-fast', ic: 'bolt', iv: '--violet' },
    { x: 760, y: 395, t: 'events as transaction facts', ic: 'listOrdered', iv: '--green' },
  ].forEach(c => { body += chip(c.x, c.y, c.t, { icon: c.ic, iconVar: c.iv, w: 290, delay: 1.0 }); });
  body += caption(VW / 2, 530, 'Normalize for correctness in the system of record; denormalize deliberately where reads dominate. Name the workload, then open the card.', { delay: 1.5 });
  return assemble({ slug: 'modeling-cheat-sheet', aria: 'Pick-the-model reference card: OLTP versus OLAP', body, note: snap.note });
}
