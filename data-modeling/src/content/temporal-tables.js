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
      metrics: { history: 2, asOf: 'any time', rows: 3 },
      scene: { view: 'recap', note: 'The temporal model: each version a bar with a validity period; current is the open bar; any instant resolves to exactly one version.' },
    },
  ],
};
