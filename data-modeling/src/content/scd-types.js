/* content/scd-types.js — the "SCD Types 0–7" lesson, as DATA. Same shape as
   content/third-normal-form.js. `scene` is a view-snapshot consumed by
   db/scd-types-scene.js.

   The sequel to scd-overview: it turns the overwrite-or-preserve spectrum into
   concrete table designs, type by type, with Type 2 (versioned rows) as the
   workhorse hero. Also: loading Type 2 with a hash diff + MERGE, the Type 5
   and Type 7 hybrids, durable keys, and as-was vs as-is reporting. */

/* a small SQL block sized for the rail (asides render HTML) */
const sql = (code) => `<pre style="white-space:pre-wrap;margin:6px 0 0;padding:8px 10px;background:var(--surface);border-radius:6px;font:11px/1.45 var(--mono)"><code style="background:none;padding:0;font:inherit">${code}</code></pre>`;

export const scdTypesLesson = {
  id: 'scd-types',
  title: 'SCD Types 0–7',
  group: 'Dimensional Modeling',
  summary: 'The named SCD types are the standard answers to "overwrite or preserve". Type 1 overwrites, Type 2 versions a new row per change (loaded with a hash diff and a MERGE), Types 0, 3 and 4 are narrower tools, and Types 5, 6 and 7 are hybrids that report both as-was and as-is.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['scdVersions', 'dimensions', 'rows', 'redundancy'],
  legend: [],
  goals: [
    { text: 'Type 1 overwrites in place — current truth, zero history', step: 0 },
    { text: 'Type 2 adds a new versioned row per change — full history', step: 1 },
    { text: 'Type 2 needs a surrogate key, effective dates, and an is_current flag', step: 2 },
    { text: 'Load Type 2 with a hash diff and a MERGE: expire the old row, insert the new one', step: 3 },
    { text: 'Type 3 keeps one prior value in an extra column', step: 4 },
    { text: 'Type 4 splits volatile attributes into a mini-dimension; Type 6 is a 1+2+3 hybrid', step: 5 },
    { text: 'Type 5 adds a Type-1 pointer to the current mini-dimension row', step: 6 },
    { text: 'Type 7 gives facts a surrogate key (as-was) and a durable key (as-is)', step: 7 },
    { text: 'Pick a type per attribute by the history each question needs', step: 8 },
  ],

  check: {
    q: `<code>dim_customer</code> is plain Type 2, with <code>customer_sk</code> per version and a durable <code>customer_dk</code> shared by all versions. Customer 42 moved East → West in July. Finance wants all of customer 42’s sales, 2023 included, under today’s region. Which query gives that?`,
    answer: 2,
    options: [
      { text: `Join <code>fact_sales</code> to <code>dim_customer</code> on <code>customer_sk</code> and group by region.`, why: `That is as-was reporting: 2023 sales join the East-era version and stay in the East.` },
      { text: `Join on <code>customer_sk</code> and keep only rows <code>WHERE is_current</code>.`, why: `Old facts point at non-current versions, so this filter simply drops every pre-move sale.` },
      { text: `Join on <code>customer_sk</code>, then to the current row with the same <code>customer_dk</code>.`, why: `Right. The durable key links every version, so hopping from the fact’s version to the current row puts all history under today’s region: as-is reporting.` },
      { text: `Group by <code>prior_region</code>, which Type 2 keeps for exactly this.`, why: `A prior-value column is Type 3, not Type 2, and it would hold the old region anyway, not today’s.` },
    ],
  },

  steps: [
    { // 0 — Type 1 (and Type 0)
      chapter: 'setup', short: 'Type 1 overwrite',
      title: 'Type 1 — overwrite, keep only now',
      body: [
        `<span class="term">Type 1</span> is the simplest and the lossiest: when the source changes, <b>overwrite the column in place</b>. The row always shows the current value and there is exactly one row per natural key. <code>UPDATE dim_customer SET region = 'West' WHERE customer_id = 42</code> — done. Perfect when nobody will ever ask "what was it before?", like fixing a misspelt name.`,
        `Its quieter cousin is <span class="term">Type 0</span>: <b>retain the original</b> and never change it, no matter what the source says. Use it for attributes that are defined as "as-at-creation" — an account's original credit score, a customer's acquisition channel, a product's launch date. Type 0 refuses the update; Type 1 accepts it and forgets the past.`,
      ],
      callout: { kind: 'warn', text: 'Type 1 has no memory. It is the right choice only when the attribute has no analytical history worth keeping — otherwise it silently rewrites every past total.' },
      aside: [
        { kind: 'tryit', text: `Type 1 is one statement with no bookkeeping: <code>UPDATE dim_customer SET region = 'West' WHERE customer_id = 42;</code>. One row per natural key, always current, prior value discarded. Perfect for fixing a misspelt name where "what was it before?" is never asked.` },
        { kind: 'gotcha', text: `Don't confuse Type&nbsp;0 with Type&nbsp;1. Type&nbsp;0 <em>refuses</em> the update — an original acquisition channel or launch date is fixed at creation and never moves, even when the source changes. Type&nbsp;1 accepts the update and forgets the past; Type&nbsp;0 rejects it outright.` },
      ],
      changes: ['~ region: East → West (overwrite in place)', '! prior value is gone — one row per key'],
      metrics: { scdVersions: 1, dimensions: 1, rows: 1, redundancy: 0 },
      beats: [
        { say: 'One row per customer_id. Customer 42 was in the East region, and the source now says West.', show: ['dim_customer'], para: 0,
          fx: [{ pulse: 'region = West' }, { tag: ['region = West', 'was East'], tone: 'warn', at: 300 }] },
        { say: 'Type 1 overwrites the column in place: UPDATE ... SET region = \'West\'.', show: ['dim_customer', 'overwrite in place'], para: 0,
          fx: [{ fly: ['overwrite in place', 'region = West'], kind: 'write', label: 'West', side: 'left', stay: false }, { pulse: 'region = West', at: 800 }] },
        { say: 'The old value is simply gone. Still exactly one row, and no trace of East.', show: ['dim_customer', 'East discarded'], para: 0,
          fx: [{ pulse: 'East discarded', tone: 'bad' }, { tag: ['dim_customer', 'current truth only'], tone: 'info', at: 400 }] },
        { say: 'Type 0 is the opposite: it refuses the update and keeps the original forever, like an acquisition channel.', show: ['dim_customer'], para: 1,
          fx: [{ lock: 'dim_customer', label: 'Type 0' }, { fly: ['overwrite in place', 'dim_customer'], kind: 'bad', label: 'refused', side: 'left', stay: false, at: 300 }] },
      ],
      scene: { view: 'type1', note: 'Type 1: one row per customer_id, region overwritten in place. Current truth, no history.' },
    },
    { // 1 — Type 2 (the workhorse)
      chapter: 'technique', short: 'Type 2 new row',
      title: 'Type 2 — a new row per change',
      body: [
        `<span class="term">Type 2</span> is the workhorse of dimensional modeling. Instead of overwriting, you <b>insert a brand-new row</b> for the changed version and leave the old one untouched. Customer 42 now has <em>two</em> rows: one for their East era and one for their West era, both sharing the natural key <code>customer_id = 42</code>.`,
        `Because the natural key no longer identifies a single row, each version gets its own <b>surrogate key</b> (<code>customer_sk</code>) — a meaningless integer that uniquely names <em>this version</em>. Facts point at the surrogate key, not the natural key, so a sale booked in the East era joins to the East row forever. History is complete: every value the attribute ever held still exists as a row you can query.`,
      ],
      callout: { kind: 'insight', text: 'Type 2 is "append, never overwrite". The natural key groups a customer\'s versions; the surrogate key identifies exactly one of them — and that is what facts reference.' },
      aside: [
        { kind: 'practice', text: `The surrogate key is what makes history honest. A fact booked in the East era stores <code>customer_sk = 1</code>; the West-era row is <code>customer_sk = 2</code>. Both carry <code>customer_id = 42</code>, but each old fact stays joined to the version that was true when it happened — the natural key alone could never do that.` },
        { kind: 'gotcha', text: `Type 2 rewrites your join plumbing: every fact's foreign key must be the surrogate <code>customer_sk</code>, resolved by the ETL load at insert time, not the natural <code>customer_id</code>. Load a fact against the natural key and it can't tell which version to point at — the whole mechanism collapses back to Type&nbsp;1.` },
      ],
      changes: ['+ new row: customer_sk = 2, region = West', '+ surrogate key per version; facts point at it'],
      metrics: { scdVersions: 2, dimensions: 1, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Customer 42 moves from East to West. Type 2 leaves the East row exactly as it was.', show: ['dim_customer · v1'], para: 0,
          fx: [{ pulse: 'region = East' }, { tag: ['dim_customer · v1', 'untouched'], tone: 'info', at: 400 }] },
        { say: 'Instead it inserts a brand-new row for the West version.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 0,
          fx: [{ fly: ['dim_customer · v1', 'dim_customer · v2'], kind: 'write', label: 'West', stay: false }, { grow: 'dim_customer · v2', at: 800 }, { pulse: 'region = West', at: 900 }] },
        { say: 'Both rows share the natural key customer_id = 42, so it no longer identifies a single row.', show: ['dim_customer · v1', 'dim_customer · v2', 'same customer_id'], para: 0,
          fx: [{ pulse: 'customer_id = 42' }, { pulse: 'same customer_id', at: 400 }] },
        { say: 'So each version gets its own surrogate key: customer_sk 1 for East, 2 for West.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 1,
          fx: [{ sweep: ['customer_sk = 1', 'customer_sk = 2'], each: 500 }, { tag: ['dim_customer · v2', 'new SK = 2'], tone: 'good', at: 900 }] },
        { say: 'Facts point at the surrogate key, so a sale booked in the East era joins to the East row forever.', show: ['dim_customer · v1'], para: 1,
          fx: [{ tag: ['dim_customer · v1', 'East-era sales join here'], tone: 'info' }] },
      ],
      scene: { view: 'type2', note: 'Type 2: two rows for customer_id 42 — one East, one West — each with its own surrogate key.' },
    },
    { // 2 — Type 2 mechanics (versioning columns)
      chapter: 'technique', short: 'Version columns',
      title: 'Type 2 needs effective dates and a current flag',
      body: [
        `Multiple rows per key only work if you can tell <em>which version applied when</em>. Type 2 rows therefore carry versioning columns: <code>effective_from</code> and <code>effective_to</code> bound the window each version was valid, and <code>is_current</code> flags the live row. Both dates are <b>inclusive</b>: the East row runs from account-open to the day <em>before</em> the move (<code>2024-06-30</code>); the West row runs from the move date (<code>2024-07-01</code>) to <code>9999-12-31</code> with <code>is_current = true</code>. No day belongs to two versions.`,
        `This turns the dimension into a tiny temporal database. "What region was customer 42 in on 2024-03-01?" is a date-between lookup. ETL closes the old row (<code>effective_to = change_date - 1 day</code>, <code>is_current = false</code>) and opens the new one (<code>effective_from = change_date</code>) in the same load. The cost is <b>row growth</b> — a volatile attribute on a large dimension can multiply rows fast — so you reserve Type 2 for the attributes analysts genuinely slice history by.`,
      ],
      callout: { kind: 'tip', text: 'effective_from / effective_to / is_current are the Type-2 toolkit. The flag answers "give me today"; the date range answers "give me as-of any past date".' },
      aside: [
        { kind: 'tryit', text: `The as-of lookup is a date-between on the version window: <code>SELECT region FROM dim_customer WHERE customer_id = 42 AND DATE '2024-03-01' BETWEEN effective_from AND effective_to</code>. <code>BETWEEN</code> is inclusive on both ends, which is why the closed row ends the day <em>before</em> the change. The open row uses a high-date sentinel like <code>9999-12-31</code> for <code>effective_to</code> so <code>BETWEEN</code> still matches today.` },
        { kind: 'gotcha', text: `The ETL must do both halves in one load, or the timeline tears: close the old row (<code>effective_to = change_date - 1 day</code>, <code>is_current = false</code>) <em>and</em> open the new one. Skip the close and two rows claim <code>is_current = true</code>; overlap the dates and an as-of query returns two regions for one day.` },
      ],
      changes: ['+ effective_from, effective_to, is_current', '~ close old row, open new row in one load'],
      metrics: { scdVersions: 2, dimensions: 1, rows: 2, redundancy: 1 },
      beats: [
        { say: 'To tell which version applied when, each row carries effective_from and effective_to.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 0,
          fx: [{ sweep: ['dim_customer · v1.effective_from', 'dim_customer · v1.effective_to', 'dim_customer · v2.effective_from', 'dim_customer · v2.effective_to'] }] },
        { say: 'The East row ends the day before the move, 2024-06-30. The West row starts on the move date, 2024-07-01, and runs to 9999-12-31.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 0,
          fx: [{ fly: ['dim_customer · v1.effective_to', 'dim_customer · v2.effective_from'], kind: 'read', label: 'day before move', stay: false }, { tag: ['dim_customer · v2.effective_to', '9999-12-31'], tone: 'info', at: 800 }] },
        { say: 'is_current flags the live row: true on West, false on East.', show: ['dim_customer · v1', 'dim_customer · v2', 'current version'], para: 0,
          fx: [{ tag: ['dim_customer · v2.is_current', 'true'], tone: 'good' }, { tag: ['dim_customer · v1.is_current', 'false'], tone: 'bad', at: 300 }, { pulse: 'current version', at: 600 }] },
        { say: 'In one load, ETL closes the old row (effective_to = move date minus one day, is_current = false) and opens the new one.', show: ['dim_customer · v1', 'dim_customer · v2'], para: 1,
          fx: [{ lock: 'dim_customer · v1', label: 'closed' }, { tint: ['dim_customer · v1', 'slate'] }, { grow: 'dim_customer · v2', at: 500 }, { tint: ['dim_customer · v2', 'green'], at: 500 }] },
        { say: 'The cost is row growth: every change adds a row, so keep Type 2 for attributes analysts slice history by.', show: ['dim_customer · v2'], para: 1,
          fx: [{ tag: ['dim_customer · v2', '+1 row per change'], tone: 'warn' }] },
      ],
      scene: { view: 'type2', note: 'Each Type-2 version carries effective_from / effective_to / is_current — a temporal lookup per row.' },
    },
    { // 3 — Loading Type 2: hash diff + MERGE
      chapter: 'technique', short: 'Load: hash + MERGE',
      title: 'Loading Type 2: detect the change, expire, insert',
      body: [
        `Every load is a diff between today's source extract and the current dimension rows. The cheap way to find changes is a <span class="term">hash diff</span>: hash the Type-2 (tracked) columns of each staged row — <code>MD5(CONCAT_WS('|', COALESCE(region,''), COALESCE(segment,'')))</code> — keep that <code>row_hash</code> on every dimension row, and compare it with the current row's hash. Same hash: nothing to do. Different hash: a change. No current row at all: a new customer.`,
        `A change is applied as two writes in one transaction. <b>Expire</b> the current row: <code>effective_to = load_date - 1 day</code>, <code>is_current = false</code>. <b>Insert</b> the new version: <code>effective_from = load_date</code>, <code>effective_to = 9999-12-31</code>, <code>is_current = true</code>, and a new surrogate key. A single <code>MERGE</code> can do both if the source lists each changed customer twice — once with a key that matches its current row (to expire it) and once with a <code>NULL</code> key that can never match (so it is inserted).`,
      ],
      callout: { kind: 'tip', text: 'Type 2 load = hash diff + expire + insert, in one transaction. Compare hashes, not columns one by one, and the load does work only for rows that really changed.' },
      aside: [
        { kind: 'tryit', text: `The one-statement SCD2 <code>MERGE</code> (Snowflake, Databricks, SQL Server and Postgres&nbsp;15+ all have <code>MERGE</code>; date arithmetic syntax varies):` + sql(`MERGE INTO dim_customer d
USING (
  SELECT s.customer_id AS mkey, s.*
  FROM stg_customer s
  UNION ALL
  SELECT NULL, s.*      -- changed rows again
  FROM stg_customer s
  JOIN dim_customer c
    ON c.customer_id = s.customer_id
   AND c.is_current
   AND c.row_hash &lt;&gt; s.row_hash
) src
ON d.customer_id = src.mkey AND d.is_current
WHEN MATCHED AND d.row_hash &lt;&gt; src.row_hash
  THEN UPDATE SET
    effective_to = src.load_date - INTERVAL '1' DAY,
    is_current   = FALSE
WHEN NOT MATCHED THEN INSERT
  (customer_id, region, row_hash,
   effective_from, effective_to, is_current)
VALUES (src.customer_id, src.region, src.row_hash,
   src.load_date, DATE '9999-12-31', TRUE);`) + `New customers match nothing and are inserted; unchanged ones match with equal hashes and are left alone.` },
        { kind: 'gotcha', text: `Hash carefully. Without <code>COALESCE</code>, NULLs break the hash: depending on the engine, concatenation either returns <code>NULL</code> (and <code>NULL &lt;&gt; hash</code> is never true, so the change is missed) or silently skips the NULL (so <code>('a', NULL)</code> and <code>(NULL, 'a')</code> hash alike). Without a delimiter, <code>'ab'+'c'</code> and <code>'a'+'bc'</code> collide. Hash only the Type-2 columns — Type-1 columns are overwritten by a separate <code>UPDATE</code>. And because the check is hash-based, re-running the same load is a no-op, not a duplicate version.` },
      ],
      changes: ['+ row_hash of the tracked columns on every row', '~ changed: expire current row (effective_to = load_date - 1)', '+ insert new version (effective_to = 9999-12-31, is_current)'],
      metrics: { scdVersions: 2, dimensions: 1, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Today\'s load stages customer 42 with region West, plus a hash of the tracked columns.', show: ['stg_customer'], para: 0,
          fx: [{ ghost: 'dim_customer · v2' }, { sweep: ['stg_customer.customer_id = 42', 'stg_customer.region = West', 'stg_customer.row_hash = 9f2c…'], each: 400 }] },
        { say: 'Compare it with the current row\'s hash: 9f2c… is not 41ab…, so something tracked has changed.', show: ['stg_customer', 'dim_customer · v1', 'hash differs'], para: 0,
          fx: [{ fly: ['stg_customer.row_hash = 9f2c…', 'dim_customer · v1.row_hash = 41ab…'], kind: 'read', label: '≠', stay: false }, { pulse: 'hash differs', tone: 'bad', at: 900 }] },
        { say: 'Write 1 expires the current row: effective_to becomes the day before the load, is_current becomes false.', show: ['dim_customer · v1'], para: 1,
          fx: [{ relabel: ['#v1-to', 'effective_to = 2024-06-30'] }, { relabel: ['#v1-cur', 'is_current = false'], at: 400 }, { tint: ['dim_customer · v1', 'slate'], at: 400 }] },
        { say: 'Write 2 inserts the new version: new surrogate key, from 2024-07-01 to 9999-12-31, current.', show: ['stg_customer', 'dim_customer · v2', 'insert v2'], para: 1,
          fx: [{ fill: 'dim_customer · v2' }, { fly: ['stg_customer.region = West', 'dim_customer · v2.region = West'], kind: 'write', label: 'v2', stay: false }, { tint: ['dim_customer · v2', 'green'], at: 900 }] },
        { say: 'One MERGE does both: changed rows appear twice in the source, once to match and expire, once with a NULL key to insert.', show: [], para: 1,
          fx: [{ pulse: 'hash differs' }, { pulse: 'insert v2', at: 500 }] },
      ],
      scene: { view: 'merge', note: 'stg_customer vs the current row: hashes differ → expire v1 (to 2024-06-30) and insert v2 (from 2024-07-01, open to 9999-12-31).' },
    },
    { // 4 — Type 3
      chapter: 'technique', short: 'Type 3 column',
      title: 'Type 3 — a column for the previous value',
      body: [
        `<span class="term">Type 3</span> keeps history <b>horizontally</b> instead of vertically. Rather than a new row, you add a <b>column</b>: <code>current_region</code> alongside <code>prior_region</code> (sometimes with an <code>effective_date</code>). When the value changes, the old <code>current_region</code> shifts into <code>prior_region</code> and the new value takes its place — still one row per key.`,
        `This buys exactly <b>one step of history</b>. It is perfect for a planned, discrete change everyone wants to compare across — "sales under the old vs new territory alignment", "this year's vs last year's category". But it cannot hold a <em>sequence</em> of changes: a third value overwrites the first, which falls off the end. Type 3 is a deliberate, narrow tool, not a general history mechanism.`,
      ],
      callout: { kind: 'insight', text: 'Type 3 trades depth for width: no extra rows and no surrogate keys, but only the single most recent prior value survives.' },
      aside: [
        { kind: 'practice', text: `Type 3's sweet spot is a single planned realignment everyone wants to compare across — a sales-territory redraw. Keep <code>current_region</code> and <code>prior_region</code> side by side and one query reports the same fact under both the old and new scheme, with no row growth and no surrogate keys.` },
        { kind: 'gotcha', text: `Type 3 holds exactly <em>one</em> step of history. A third value shifts the second into <code>prior_region</code> and the original falls off the end — gone. It is a deliberate two-state tool, never a substitute for Type&nbsp;2 when you need the full sequence of changes.` },
      ],
      changes: ['+ prior_region column beside current_region', '! only ONE previous value is retained'],
      metrics: { scdVersions: 1, dimensions: 1, rows: 1, redundancy: 1 },
      beats: [
        { say: 'Type 3 keeps history in a column: current_region beside prior_region, still one row per key.', show: ['dim_customer'], para: 0,
          fx: [{ sweep: ['current_region = West', 'prior_region = East'], each: 500 }] },
        { say: 'When the region changed, East shifted down into prior_region and West took its place.', show: ['dim_customer', 'value shifts down'], para: 0,
          fx: [{ fly: ['current_region = West', 'prior_region = East'], kind: 'write', label: 'East', side: 'right', stay: false }, { pulse: 'value shifts down', at: 800 }] },
        { say: 'That buys exactly one step of history: perfect for comparing the old and new territory alignment.', show: ['dim_customer', 'one step of history'], para: 1,
          fx: [{ pulse: 'one step of history' }, { tag: ['prior_region = East', 'old alignment'], tone: 'info', at: 400 }] },
        { say: 'A third value would push West down and East off the end. Type 3 cannot hold a sequence of changes.', show: ['dim_customer'], para: 1,
          fx: [{ fly: ['current_region = West', 'prior_region = East'], kind: 'write', label: 'West', side: 'right', stay: false }, { tag: ['prior_region = East', 'East lost'], tone: 'bad', at: 800 }] },
      ],
      scene: { view: 'type3', note: 'Type 3: one row, two columns — current_region and prior_region. One step of history, no row growth.' },
    },
    { // 5 — Type 4 and Type 6
      chapter: 'technique', short: 'Type 4 & 6',
      title: 'Type 4 splits volatile attributes out; Type 6 hybridises',
      body: [
        `<span class="term">Type 4</span>, in Kimball's numbering, is the <span class="term">mini-dimension</span>: attributes that change too often to version inside a big dimension — age band, income band, credit tier — move into their own small <code>dim_profile</code>, and each fact row carries a <code>profile_key</code> beside its <code>customer_sk</code>. (Many teams also use "Type 4" for a current table plus a separate <code>dim_customer_history</code>; say which you mean.) Either way the main dimension stays lean.`,
        `<span class="term">Type 6</span> is the "all of the above" hybrid — <b>1 + 2 + 3</b>. Each row is a Type-2 version (surrogate key, effective dates), <em>and</em> it carries a <code>current_region</code> column that is overwritten Type-1 style on every version, <em>and</em> often a Type-3 prior-value column. So one query can ask "the region as-of the sale" (the versioned column) and another can ask "that customer's region today" (the overwritten current column) — from the same table.`,
      ],
      callout: { kind: 'tip', text: 'Type 6 = Type 1 ⊕ Type 2 ⊕ Type 3 (6 = 1+2+3, and also 1×2×3). Historical truth per row, plus an always-current column stamped on every version.' },
      aside: [
        { kind: 'practice', text: `Type 4's mini-dimension targets attributes that change <em>fast</em> — an age band or credit tier that would multiply a Type-2 customer dimension's rows with every change. Split those volatile bands into their own small dimension the fact also points at, and the main <code>dim_customer</code> stays lean.` },
        { kind: 'gotcha', text: `Type 6's payoff is answering two questions from one table: the versioned <code>region</code> gives "region as of the sale", while a <code>current_region</code> column — overwritten Type-1 style on <em>every</em> version row — gives "that customer's region today". Forget to stamp the current column across all versions and the "today" answer differs depending on which historical row you landed on.` },
      ],
      changes: ['+ Type 4: dim_profile mini-dimension (Kimball)', '+ Type 6: Type-2 row + overwritten current_* column'],
      metrics: { scdVersions: 2, dimensions: 2, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Type 4 (Kimball) moves fast-changing bands into a small mini-dimension the fact also points at, so the main dimension stays lean.', show: ['dim_customer (Type 6)'], para: 0,
          fx: [{ tag: ['dim_customer (Type 6)', 'Type 4: mini-dimension'], tone: 'info' }] },
        { say: 'Type 6 starts as a Type 2 row: its own surrogate key, effective dates and a current flag.', show: ['dim_customer (Type 6)', 'Type 2 · versioned'], para: 1,
          fx: [{ sweep: ['customer_sk', 'effective_from', 'is_current'] }, { pulse: 'Type 2 · versioned', at: 900 }] },
        { say: 'Its region (as-of) column is frozen per version: the region when the sale happened.', show: ['dim_customer (Type 6)', 'Type 2 · versioned'], para: 1,
          fx: [{ pulse: 'region (as-of)' }, { tag: ['region (as-of)', 'as of the sale'], tone: 'info', at: 300 }] },
        { say: 'Its current_region is overwritten on every version, Type 1 style: the region today.', show: ['dim_customer (Type 6)', 'Type 1 · overwritten'], para: 1,
          fx: [{ fly: ['Type 1 · overwritten', 'current_region'], kind: 'write', label: 'today', side: 'down', stay: false }, { pulse: 'current_region', at: 800 }] },
        { say: '1 + 2 + 3 in one table: one query asks for the region as of the sale, another for the region today.', show: ['dim_customer (Type 6)', '6 = 1 + 2 + 3'], para: 1,
          fx: [{ pulse: '6 = 1 + 2 + 3' }, { sweep: ['region (as-of)', 'current_region'], at: 400 }] },
      ],
      scene: { view: 'type6', note: 'Type 6: a Type-2 versioned row that also carries a Type-1 current_region, overwritten every version.' },
    },
    { // 6 — Type 5 (mini-dimension + Type-1 outrigger)
      chapter: 'technique', short: 'Type 5 outrigger',
      title: 'Type 5 — mini-dimension plus a current outrigger',
      body: [
        `Start from the Type-4 mini-dimension: every sale carries a <code>profile_key</code>, so the fact records the age band and income band that were true <em>when it happened</em>. That answers "as-was" perfectly — but "what is this customer's profile <em>today</em>?" has no answer until they buy something again.`,
        `<span class="term">Type 5</span> adds one column to the base dimension: <code>current_profile_key</code>, a key into the same <code>dim_profile</code> that is <b>overwritten Type-1 style</b> whenever the customer's profile changes (on every row of that customer, so it never creates a new version). A key on a dimension that points at another dimension is called an <span class="term">outrigger</span>. So 4 + 1 = 5: the fact gives the profile as it was, the outrigger gives it as it is.`,
      ],
      callout: { kind: 'insight', text: 'Type 5 = Type 4 mini-dimension + Type 1 outrigger. Join fact → dim_profile for as-was; join dim_customer → dim_profile on current_profile_key for as-is.' },
      aside: [
        { kind: 'practice', text: `Expose the outrigger to BI tools as a view that renames its columns — <code>current_age_band</code>, <code>current_income_band</code> — so users never confuse them with the as-was <code>age_band</code> reached through the fact. A common use: target marketing at customers' <em>current</em> segment while reporting revenue by the segment they were in at purchase time.` },
        { kind: 'gotcha', text: `The outrigger must be refreshed on every load, for every customer whose profile changed — including customers with no new facts. Updating it only when a sale arrives quietly turns "current profile" back into "profile at last purchase".` },
      ],
      changes: ['+ dim_customer.current_profile_key → dim_profile', '~ overwritten Type 1 when the profile changes'],
      metrics: { scdVersions: 2, dimensions: 2, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Start from Type 4: each sale carries a profile_key, so it records the profile that was true at the time.', show: ['fact_sales', 'dim_profile', 'as-was · via the fact'], para: 0,
          fx: [{ fly: ['fact_sales.profile_key', 'dim_profile.profile_key'], kind: 'read', label: 'as-was', stay: false }, { pulse: 'as-was · via the fact', at: 900 }] },
        { say: 'But a customer\'s current profile is only recorded when they next buy something.', show: ['dim_customer', 'dim_profile'], para: 0,
          fx: [{ pulse: 'dim_customer', tone: 'warn' }] },
        { say: 'Type 5 adds current_profile_key to dim_customer: an outrigger key into the same dim_profile.', show: ['dim_customer', 'dim_profile', 'as-is · Type 1 outrigger'], para: 1,
          fx: [{ grow: 'dim_customer.current_profile_key' }, { fly: ['dim_customer.current_profile_key', 'dim_profile.profile_key'], kind: 'read', label: 'as-is', side: 'right', stay: false, at: 500 }] },
        { say: 'When the profile changes, the key is overwritten in place, Type 1 style. No new version of the customer.', show: ['dim_customer', 'as-is · Type 1 outrigger'], para: 1,
          fx: [{ fly: ['as-is · Type 1 outrigger', 'dim_customer.current_profile_key'], kind: 'write', label: 'overwrite', side: 'up', stay: false }, { pulse: 'dim_customer.current_profile_key', at: 900 }] },
        { say: '4 + 1 = 5: the fact gives the profile as it was, the outrigger gives it as it is.', show: [], para: 1,
          fx: [{ pulse: 'as-was · via the fact' }, { pulse: 'as-is · Type 1 outrigger', at: 500 }] },
      ],
      scene: { view: 'type5', note: 'Type 5: fact → dim_profile gives the profile as-was; dim_customer.current_profile_key (Type 1) gives it as-is.' },
    },
    { // 7 — Type 7 (dual keys) + as-was vs as-is reporting
      chapter: 'technique', short: 'Type 7 dual keys',
      title: 'Type 7 — dual keys for as-was and as-is',
      body: [
        `Type 2 decides how reports roll up. A fact joined on <code>customer_sk</code> lands on the version that was true at the sale, so customer 42's 2023 sales stay in the <b>East</b>: that is <span class="term">as-was</span> reporting. To report <span class="term">as-is</span> — all of customer 42's history under today's region, <b>West</b> — you must hop from the version to the customer's current row through a key every version shares.`,
        `That shared key is the <span class="term">durable key</span> (Kimball: <em>durable supernatural key</em>): one value per real-world customer, minted and owned by the warehouse, unchanged across every version. The source's natural key can serve if it is truly stable; a durable key is safer when sources recycle IDs or two systems know one customer by different IDs. <b>Type 7</b> puts both keys on the fact: <code>customer_sk</code> joins to the full dimension for as-was, <code>customer_dk</code> joins to a current-rows view for as-is — one hop each.`,
      ],
      callout: { kind: 'insight', text: 'Surrogate key → the version (as-was). Durable key → the customer, read through WHERE is_current (as-is). Type 7 lets every report pick its join.' },
      aside: [
        { kind: 'tryit', text: `As-was vs as-is with plain Type 2 — the second query hops through the durable key:` + sql(`-- as-was: region when the sale happened
SELECT d.region, SUM(f.amount)
FROM fact_sales f
JOIN dim_customer d ON d.customer_sk = f.customer_sk
GROUP BY d.region;

-- as-is: every sale under today's region
SELECT c.region, SUM(f.amount)
FROM fact_sales f
JOIN dim_customer d ON d.customer_sk = f.customer_sk
JOIN dim_customer c ON c.customer_dk = d.customer_dk
                   AND c.is_current
GROUP BY c.region;`) + `With Type 7 the fact carries <code>customer_dk</code>, and as-is becomes one join to <code>dim_customer_current</code>.` },
        { kind: 'gotcha', text: `Type 2 also changes what "count customers" means: <code>COUNT(*) FROM dim_customer</code> counts <em>versions</em>. Use <code>COUNT(DISTINCT customer_dk)</code>, or filter <code>WHERE is_current</code>. Likewise, a "customers per region" report must say whether it means each customer's region today or at some date.` },
      ],
      changes: ['+ customer_dk: durable key shared by all versions', '+ fact carries customer_sk (as-was) AND customer_dk (as-is)', '+ dim_customer_current: view WHERE is_current'],
      metrics: { scdVersions: 2, dimensions: 1, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Plain Type 2: the fact joins on customer_sk, so customer 42\'s 2023 sales stay East. That is as-was.', show: ['fact_sales', 'dim_customer', 'as-was'], para: 0,
          fx: [{ fly: ['fact_sales.customer_sk', 'dim_customer.customer_sk'], kind: 'read', label: 'sk', stay: false }, { pulse: 'dim_customer.region (as-was)', at: 900 }] },
        { say: 'As-is means reading today\'s region instead. That needs a key every version of customer 42 shares.', show: ['dim_customer', 'dim_customer_current'], para: 0,
          fx: [{ pulse: 'dim_customer.customer_dk' }, { pulse: 'dim_customer_current.region = West', at: 500 }] },
        { say: 'That is the durable key: one per real customer, owned by the warehouse, stable across every version.', show: ['dim_customer'], para: 1,
          fx: [{ tag: ['dim_customer.customer_dk', 'durable'], tone: 'good' }] },
        { say: 'Type 7 puts the durable key on the fact too, and joins it to a view of the current rows.', show: ['fact_sales', 'dim_customer_current', 'as-is', 'view · WHERE is_current'], para: 1,
          fx: [{ fly: ['fact_sales.customer_dk', 'dim_customer_current.customer_dk'], kind: 'read', label: 'dk', stay: false }, { pulse: 'view · WHERE is_current', at: 900 }] },
        { say: 'Same sales, two answers: East as-was, West as-is. Each report picks its join.', show: [], para: 1,
          fx: [{ pulse: 'as-was' }, { pulse: 'as-is', at: 500 }] },
      ],
      scene: { view: 'type7', note: 'Type 7: the fact carries customer_sk (→ the version, as-was) and customer_dk (→ the current row, as-is).' },
    },
    { // 8 — RECAP / compare
      chapter: 'recap', short: 'Choose per column',
      title: 'Choosing a type, column by column',
      body: [
        `The types line up by how much history they keep: <b>0</b> keeps the original and refuses change; <b>1</b> keeps only the current value; <b>2</b> keeps every value as a dated row; <b>3</b> keeps the current plus one prior; <b>4</b> moves volatile attributes into a mini-dimension; <b>5</b> adds a Type-1 pointer to the current mini-dimension row; <b>6</b> keeps the as-of value and the current value on one row; <b>7</b> gives the fact a surrogate key for as-was and a durable key for as-is. A single dimension commonly mixes them — Type 1 for a corrected name, Type 2 for region, Type 3 for a one-off realignment.`,
        `The decision is driven entirely by the questions the business asks of each attribute. If "as of the transaction date" matters, you need Type 2 — loaded with a hash diff and a <code>MERGE</code> that expires the old row and inserts the new one. If reports also need "as it is today", add a current column (Type 6) or a durable key (Type 7). If only "right now" matters, Type 1 is cheaper. Get this right per column and your facts stay honestly attributed through every change the real world throws at the dimension.`,
      ],
      callout: { kind: 'insight', text: 'There is no single "SCD type" for a table — there is one per attribute. Match the type to the history each column\'s questions require.' },
      aside: [
        { kind: 'practice', text: `A real <code>dim_customer</code> commonly mixes types in one table: Type&nbsp;1 on <code>name</code> (corrections overwrite), Type&nbsp;2 on <code>region</code> (analysts slice revenue by it over time), Type&nbsp;3 on a one-off <code>territory_alignment</code>, Type&nbsp;0 on <code>acquisition_channel</code>. One dimension, four behaviours, chosen column by column.` },
        { kind: 'tryit', text: `Pressure-test a design with the deciding question, per column: "does any report need this attribute <em>as of the transaction date</em>?" Yes&nbsp;→ Type&nbsp;2 (or&nbsp;6). Only "right now"&nbsp;→ Type&nbsp;1. Fixed at creation&nbsp;→ Type&nbsp;0. The answer names the type with no guessing.` },
      ],
      metrics: { scdVersions: 2, dimensions: 1, rows: 2, redundancy: 1 },
      beats: [
        { say: 'Type 0 keeps the original and refuses change. Type 1 keeps only the current value.', show: ['Type 0 — retain original', 'Type 1 — overwrite', 'Type 0', 'Type 1'], para: 0,
          fx: [{ lock: 'Type 0 — retain original', label: 'frozen' }, { pulse: 'Type 1', at: 400 }] },
        { say: 'Type 2 keeps every value as a dated row. Type 3 keeps the current value plus one prior.', show: ['Type 2 — new row per change', 'Type 3 — previous-value column', 'Type 2', 'Type 3'], para: 0,
          fx: [{ pulse: 'Type 2' }, { pulse: 'Type 3', at: 400 }] },
        { say: 'Type 4 moves volatile attributes into a mini-dimension; Type 5 adds a pointer to the current mini-dimension row.', show: ['Type 4 — mini-dimension', 'Type 5 — mini-dim + current outrigger', 'Type 4', 'Type 5'], para: 0,
          fx: [{ pulse: 'Type 4' }, { pulse: 'Type 5', at: 400 }] },
        { say: 'Type 6 keeps the as-of value and the current value on one row. Type 7 gives the fact two keys: as-was and as-is.', show: ['Type 6 — hybrid 1 + 2 + 3', 'Type 7 — dual keys', 'Type 6', 'Type 7'], para: 0,
          fx: [{ pulse: 'Type 6' }, { pulse: 'Type 7', at: 400 }] },
        { say: 'One dimension often mixes them: Type 1 for a corrected name, Type 2 for region, Type 3 for a one-off realignment.', show: ['Type 1 — overwrite', 'Type 2 — new row per change', 'Type 3 — previous-value column'], para: 0,
          fx: [{ tag: ['Type 1 — overwrite', 'name'], tone: 'info' }, { tag: ['Type 2 — new row per change', 'region'], tone: 'info', at: 400 }, { tag: ['Type 3 — previous-value column', 'realignment'], tone: 'info', at: 800 }] },
        { say: 'The questions decide: "as of the transaction" needs Type 2; "as of today" too needs 6 or 7; "right now" only needs Type 1.', show: ['Type 1', 'Type 2', 'Type 6', 'Type 7'], para: 1,
          fx: [{ pulse: ['Type 2', 'Type 6', 'Type 7'], tone: 'good' }, { pulse: 'Type 1', at: 600 }] },
      ],
      scene: { view: 'compare', note: 'Types 0–7 side by side: a spectrum from no history to full, dated, current-and-historical together.' },
    },
  ],
};
