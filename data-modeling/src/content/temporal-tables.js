/* content/temporal-tables.js — "Temporal Tables" as DATA. Its scene lives on the
   evolution canvas (engine/time2d.js): a time axis with validity bars for each row
   version, and an as-of cursor that sweeps across to pick the version in force. */

export const temporalTablesLesson = {
  id: 'temporal-tables',
  title: 'Temporal Tables',
  group: 'Evolution, Time & Scale',
  summary: 'A temporal table keeps every version of a row with a valid-from / valid-to period instead of overwriting it. You can then query the data "as of" any past instant, turning history into a first-class, queryable dimension.',
  minutes: 8,
  level: 'advanced',
  metrics: ['history', 'asOf', 'rows'],
  legend: [],
  goals: [
    { text: 'A normal UPDATE overwrites the past — the previous value is gone', step: 0 },
    { text: 'A temporal row carries a [valid_from, valid_to) period, not just a value', step: 1 },
    { text: 'An update closes the current period and opens a new one — nothing is erased', step: 2 },
    { text: 'An as-of query picks the one version whose period contains that instant', step: 3 },
    { text: 'History costs storage and makes "current" a filter, not the whole table', step: 4 },
    { text: 'Model time as a period on the row; keep every version; query as-of', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Update loses the past',
      title: 'A plain UPDATE destroys history',
      body: [
        `Consider a customer's <code>tier</code>: <code>bronze</code>, later <code>silver</code>, later <code>gold</code>. In an ordinary table, each change is an <code>UPDATE</code> that <b>overwrites the cell</b>. After the third change the row simply says <code>gold</code>, and the facts that the customer was bronze until March and silver until August are <b>gone</b>.`,
        `For a great many questions that is fine — you only care about the current state. But "what tier was this customer <em>when they placed that order</em>?" is now unanswerable. The table stores a single snapshot: the present, with no memory of how it got there.`,
      ],
      callout: { kind: 'warn', text: 'UPDATE is destructive by default. The new value replaces the old one in place, and the previous state is not recorded anywhere.' },
      aside: [
        { kind: 'practice', text: `The warehouse answer to this is a <span class="term">slowly changing dimension Type 2</span> (Kimball SCD2): instead of overwriting the tier, you close the old dimension row and insert a new one with <code>effective_date</code> / <code>end_date</code> columns and a current flag. It is temporal modeling by hand — and exactly the shape system-versioned temporal tables automate.` },
        { kind: 'gotcha', text: `A bolt-on <em>audit log</em> table isn't the same thing. A log that records "tier changed at 10:03" answers "what happened" but not "what was the tier on May&nbsp;10" without replaying every event in order. Temporal tables store the <b>state over each interval</b>, so the as-of question is a lookup, not a reconstruction — different data shape, different queries it can answer.` },
      ],
      metrics: { history: 0, asOf: 'now only', rows: 1 },
      scene: { view: 'overwrite', note: 'A plain UPDATE overwrites tier in place: after three changes only gold remains, and the earlier states are lost.' },
    },
    { // 1 TECHNIQUE — the period
      chapter: 'technique', short: 'A row has a period',
      title: 'Give each version a validity period',
      body: [
        `A <span class="term">temporal table</span> adds two columns — <code>valid_from</code> and <code>valid_to</code> — so each row is not just a value but a <b>value that was true over an interval</b>. The bronze version is valid <code>[Jan, Mar)</code>, silver <code>[Mar, Aug)</code>, gold <code>[Aug, ∞)</code>. The half-open interval <code>[from, to)</code> means the end is exclusive, so adjacent periods tile the timeline with no gap or overlap.`,
        `The current version is the one whose <code>valid_to</code> is open — here drawn running off the right of the axis to "now". The table no longer holds one row per customer; it holds <b>one row per version</b>, laid out along a time axis.`,
      ],
      callout: { kind: 'insight', text: 'Each row gains a [valid_from, valid_to) period. A value is no longer a point — it is a bar on a timeline, true over exactly that interval.' },
      aside: [
        { kind: 'practice', text: `<b>SQL Server</b> declares the period as first-class syntax: two <code>datetime2</code> columns marked <code>GENERATED ALWAYS AS ROW START</code> / <code>ROW END</code>, plus <code>PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo)</code>. The period's end is <em>exclusive</em> there too, matching the half-open <code>[from, to)</code> convention so adjacent versions abut without the one-tick overlap that <code>BETWEEN</code> would create.` },
        { kind: 'gotcha', text: `<b>Postgres</b> has no native system-versioning — you build it from parts: a <code>tstzrange</code> column (or two timestamps) and an <em>exclusion constraint</em> <code>EXCLUDE USING gist (customer_id WITH =, validity WITH &amp;&amp;)</code> to forbid overlapping periods for one key. Without that constraint nothing stops two "current" rows, and the tile-without-overlap guarantee the as-of query relies on silently fails.` },
      ],
      metrics: { history: 2, asOf: 'any time', rows: 3 },
      scene: { view: 'periods', note: 'Three versions of one customer as bars on a time axis: bronze, silver, gold, each with a half-open validity period.' },
    },
    { // 2 TECHNIQUE — the update
      chapter: 'technique', short: 'Close then open',
      title: 'An update closes one period, opens the next',
      body: [
        `Changing the value is no longer an overwrite. To move the customer to <code>gold</code>, the database <b>closes the current period</b> — sets the open <code>valid_to</code> of the silver row to the change instant — and <b>inserts a new row</b> for gold with <code>valid_from</code> at that same instant and an open <code>valid_to</code>.`,
        `Nothing is erased; the write is <em>append-and-close</em>. The silver bar simply stops where the gold bar starts, and the two meet exactly at the boundary. System-versioned temporal tables (SQL:2011, in SQL Server, MariaDB, DB2) do this automatically on every <code>UPDATE</code> and <code>DELETE</code>, moving the old version into a history table for you.`,
      ],
      callout: { kind: 'tip', text: 'A temporal update = close the open period (set its valid_to) + insert a new open period. The old version stays, bounded by its interval.' },
      aside: [
        { kind: 'practice', text: `In SQL Server you never write the close-and-insert yourself. <code>ALTER TABLE customer ADD PERIOD FOR SYSTEM_TIME (…)</code> then <code>SET (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.customer_History))</code>, and from then on an ordinary <code>UPDATE</code> or <code>DELETE</code> automatically stamps <code>ValidTo</code> and copies the superseded row into the history table — your app keeps issuing plain DML.` },
        { kind: 'gotcha', text: `Mind <em>which</em> time you're versioning. System-versioning records <b>transaction time</b> — when the database learned the fact — using the transaction's start timestamp, not when the change was true in the real world. A tier backdated to "effective last month" is wrong under system time; that's <b>application (valid) time</b>, a separate axis, and needing both is what the recap's bitemporal model is for.` },
      ],
      metrics: { history: 2, asOf: 'any time', rows: 3 },
      scene: { view: 'close', note: 'Moving to gold closes the silver period at the change instant and opens a new gold period beginning there — append, not overwrite.' },
    },
    { // 3 TECHNIQUE — as-of query
      chapter: 'technique', short: 'Query as-of',
      title: 'An as-of query picks the version in force',
      body: [
        `Because every version carries its interval, you can ask for the state at <b>any past instant</b>: <code>FOR SYSTEM_TIME AS OF '2024-05-10'</code> (or a plain <code>WHERE ts &gt;= valid_from AND ts &lt; valid_to</code>). The query returns exactly the <b>one version whose period contains that instant</b> — here, the cursor lands in May, inside the silver bar, so the answer is silver.`,
        `This is the payoff: history becomes a <b>queryable dimension</b>, not a forensic reconstruction from logs. "What did we know on that date?", "price at time of sale", "entitlements during the incident" — all become ordinary selects with a time predicate, resolved by which bar the cursor falls in.`,
      ],
      callout: { kind: 'insight', text: 'An as-of query is a point lookup on the time axis: find the single period that contains the instant. One row matches, because the periods tile without overlap.' },
      aside: [
        { kind: 'practice', text: `SQL Server's <code>FOR SYSTEM_TIME</code> clause has a whole family beyond <code>AS OF</code>: <code>FROM … TO …</code> and <code>BETWEEN … AND …</code> (all versions active in a window), <code>CONTAINED IN (…)</code> (versions that both opened and closed inside it), and <code>ALL</code> (current + history unioned). The planner transparently reads current and history tables together, so one query spans live and archived rows.` },
        { kind: 'gotcha', text: `Index the period, or as-of degrades to a scan. A predicate like <code>ts &gt;= valid_from AND ts &lt; valid_to</code> is a range match on <em>two</em> columns; without a supporting index (or a GiST index on the <code>tstzrange</code> in Postgres) the engine scans every version of every key. "History is just a filter" is only cheap when the time axis is indexed for it.` },
      ],
      metrics: { history: 2, asOf: 'May → silver', rows: 1 },
      scene: { view: 'asof', note: 'An as-of cursor at May falls inside the silver period, so the as-of query returns silver — the version in force at that instant.' },
    },
    { // 4 TRADEOFF
      chapter: 'tradeoff', short: 'History has a cost',
      title: 'Current becomes a filter, and storage grows',
      body: [
        `Keeping every version is not free. The table grows with <b>change volume, not entity count</b> — a customer who changes tier monthly is a dozen rows a year. "Give me current customers" is no longer the whole table; it is a filter (<code>valid_to IS NULL</code>), and every join against the current state must carry that predicate or quietly fan out across history.`,
        `So temporal versioning is applied <b>where the history is worth it</b>: slowly-changing reference data, prices, contracts, anything audited or regulated. High-churn, low-value attributes are often left non-temporal, or their history is rolled off after a retention window. You pay storage and query care in exchange for a perfect, built-in audit trail.`,
      ],
      callout: { kind: 'warn', text: 'A temporal table trades storage and "current = a filter" for complete history. Version what genuinely needs an audit trail; leave high-churn trivia alone.' },
      aside: [
        { kind: 'practice', text: `Keep the history table from swallowing the budget: SQL Server lets you set a <code>HISTORY_RETENTION_PERIOD</code> (e.g. <code>7 YEARS</code>) that auto-prunes old versions, and the history table can be <em>page-compressed</em> and <b>partitioned by date</b> so old slices roll off with a <code>DROP PARTITION</code> — the exact retention trick from the partitioning lesson, applied to history.` },
        { kind: 'gotcha', text: `Every join against "current" must carry the open-period predicate or it fans out across history. A convenient fix is a <code>customer_current</code> view (<code>WHERE valid_to IS NULL</code>) that app code joins to by default, reserving the full temporal table for the rare as-of query — otherwise a forgotten predicate multiplies row counts and silently double-counts in aggregates.` },
      ],
      metrics: { history: 2, asOf: 'any time', rows: 3 },
      scene: { view: 'cost', note: 'History grows with change volume; current state becomes a valid_to IS NULL filter sitting at the open end of each timeline.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Period, keep, as-of',
      title: 'Model time as a period on the row',
      body: [
        `A temporal table turns a value into a <b>value-over-time</b>: attach a <code>[valid_from, valid_to)</code> period to each version, close-and-insert instead of overwrite, and keep every version as a bar on the timeline. The current value is just the version with an open end.`,
        `Querying history is then a point lookup against the axis — the as-of cursor selects the single period that contains the instant. This is the foundation the next lesson doubles: <span class="term">bitemporal</span> modeling adds a second axis (when a fact was <em>recorded</em>, apart from when it was <em>true</em>), so you can ask not just "what was the value?" but "what did we <em>believe</em> the value was, back then?"`,
      ],
      callout: { kind: 'insight', text: 'Period on the row, every version kept, as-of to query. History stops being a reconstruction and becomes a column you can select on.' },
      aside: [
        { kind: 'practice', text: `SQL:2011 standardized both axes, and engines expose them separately: <em>application-time period tables</em> (you supply the <code>PERIOD FOR</code> business validity) for when a fact was <b>true</b>, and <em>system-versioned</em> tables for when it was <b>recorded</b>. A <span class="term">bitemporal</span> table carries both at once, which is what regulated finance uses to answer "what did we believe, and as of when."` },
        { kind: 'tryit', text: `Feel the two axes diverge: insert a row today effective-dated to last month, then run an as-of query on <em>valid</em> time (it appears last month) versus <em>system</em> time as of last week (it doesn't exist yet — you hadn't recorded it). The gap between those two answers is precisely the "what did we know, back then?" the next lesson builds on.` },
      ],
      metrics: { history: 2, asOf: 'any time', rows: 3 },
      scene: { view: 'recap', note: 'The temporal model: each version a bar with a validity period; current is the open bar; any instant resolves to exactly one version.' },
    },
  ],
};
