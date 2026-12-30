/* content/bitemporal-modeling.js — "Bitemporal Modeling" as DATA. Its scene lives on
   the evolution canvas (engine/time2d.js): TWO independent time axes — valid time
   (when a fact was true in the world) and transaction time (when the database learned
   it) — so a fact occupies a cell in a 2-D grid, and an as-of query names both. */

export const bitemporalModelingLesson = {
  id: 'bitemporal-modeling',
  title: 'Bitemporal Modeling',
  group: 'Evolution, Time & Scale',
  summary: 'Bitemporal modeling gives each fact two independent time periods: valid time (when it was true in the real world) and transaction time (when the database recorded it). You can then ask not just "what was the value?" but "what did we believe the value was, as of some past date?" — the foundation for correct backdating, corrections and audit.',
  minutes: 8,
  level: 'advanced',
  metrics: ['timeAxes', 'history', 'asOf'],
  legend: [],
  goals: [
    { text: 'A single-time history answers "what was true?" but not "what did we know?"', step: 0 },
    { text: 'Separate valid time (true in the world) from transaction time (recorded in the DB)', step: 1 },
    { text: 'A backdated correction has an early valid-from but a late transaction-from', step: 2 },
    { text: 'Every fact is a cell in a 2-D grid: valid time on one axis, transaction time on the other', step: 3 },
    { text: 'A bitemporal query names both coordinates — AS OF valid=X, transaction=Y', step: 4 },
    { text: 'Two periods per fact, never updated in place: perfect, reproducible audit', step: 5 },
  ],

  check: {
    q: `A customer was really gold from March, but the clerk only recorded it in June; before that, the database said silver. An auditor asks what your April 30 report said about March. You run a query with a valid-time predicate for March but no <code>FOR SYSTEM_TIME</code> clause. What do you get?`,
    answer: 0,
    options: [
      { text: `Gold: today’s corrected belief, not what the April report showed.`, why: `Right. Without a transaction-time clause the engine uses current rows, which means transaction time = now. To reproduce the April report you must pin the transaction axis to April 30.` },
      { text: `Silver, because the valid-time predicate pins the whole query to March.`, why: `Valid time picks the real-world moment, but it does not pick which belief to use. With transaction time left at now, you get the corrected value.` },
      { text: `Two rows, silver and gold, because both of them describe March.`, why: `The silver row’s transaction period was closed in June. A query at the current transaction time returns only the belief that is still open.` },
      { text: `An error, because a bitemporal query must name both axes.`, why: `The engine does not insist. It silently defaults transaction time to now, which is exactly why the gap is easy to miss.` },
    ],
  },

  steps: [
    { // 0 SETUP — single-axis recap
      chapter: 'setup', short: 'One axis is not enough',
      title: 'Single-time history forgets what you believed',
      body: [
        `The previous lesson gave each row a <code>[valid_from, valid_to)</code> period, so you can ask <b>what the value was</b> at any past instant. That single <span class="term">valid-time</span> axis is powerful, but it collapses two very different questions into one. It answers "the customer was <code>silver</code> in May" — the state of the <em>world</em>.`,
        `It cannot answer "on <b>June 1st</b>, what did our database <em>believe</em> the customer's May tier was?" If someone later corrects the record, the valid-time history is rewritten to the new truth, and the old belief is gone. For audits, regulatory reporting and reproducible analytics, that lost belief is exactly what you need.`,
      ],
      callout: { kind: 'insight', text: 'A valid-time table tracks when a fact was true. It does not track when you learned it — so a correction silently erases what the database used to say.' },
      aside: [
        { kind: 'practice', text: `<span class="term">SQL:2011</span> standardized two separate flavours: <em>application-time</em> period tables (<code>PERIOD FOR</code>) for valid time, and <em>system-versioned</em> tables (<code>FOR SYSTEM_TIME</code>) for transaction time. A single-axis history declares only one of the two.` },
        { kind: 'gotcha', text: `System-versioned temporal tables (SQL Server, MariaDB, DB2, and Oracle via Flashback; Postgres only through extensions or triggers) populate <b>transaction time automatically</b>, but valid time is yours to model and fill — the engine can't infer <em>when a fact was true in the world</em>, only when a row existed in the database.` },
      ],
      metrics: { timeAxes: 1, history: 2, asOf: 'May → silver' },
      scene: { view: 'recap-temporal', note: 'The single valid-time axis from the last lesson: version bars answer "what was true", but carry no record of when each was written.' },
    },
    { // 1 TECHNIQUE — two axes
      chapter: 'technique', short: 'Two independent clocks',
      title: 'Split valid time from transaction time',
      body: [
        `Bitemporal modeling adds a <b>second, independent</b> clock. Each fact now carries <em>two</em> periods: <span class="term">valid time</span> <code>[valid_from, valid_to)</code> — when the fact was true in the real world — and <span class="term">transaction time</span> <code>[tx_from, tx_to)</code> — when the database held that belief. Four timestamps, two orthogonal dimensions.`,
        `These clocks run independently. A fact can be valid from March yet only recorded in June (a backdated entry), or recorded instantly but valid for a future period (a scheduled price change). Transaction time is <b>append-only and system-controlled</b> — you never move it backwards — while valid time is whatever the business says was true.`,
      ],
      callout: { kind: 'insight', text: 'Valid time = when it was true. Transaction time = when we recorded it. The two are independent, so every fact needs four timestamps, not two.' },
      aside: [
        { kind: 'practice', text: `SQL Server models the transaction axis as a hidden period plus a history table — <code>ADD PERIOD FOR SYSTEM_TIME (SysStart, SysEnd)</code> — and you add your own <code>valid_from</code>/<code>valid_to</code> columns for the second axis. Four columns, two independent clocks.` },
        { kind: 'gotcha', text: `The trade-off is <b>growth</b>: every change is an insert-plus-close, never an in-place update, so a bitemporal table accumulates rows far faster than a mutable one. Plan to partition or archive closed <code>tx_to</code> rows before history scans get slow.` },
      ],
      metrics: { timeAxes: 2, history: 2, asOf: 'both axes' },
      scene: { view: 'two-axes', note: 'Two orthogonal axes: a horizontal valid-time axis and a vertical transaction-time axis, each with its own [from, to) period.' },
    },
    { // 2 TECHNIQUE — correction / backdating
      chapter: 'technique', short: 'Backdated correction',
      title: 'A correction is early in valid time, late in transaction time',
      body: [
        `Here is the case single-time history gets wrong. The customer was really <code>gold</code> <b>from March</b>, but the data-entry clerk only keyed it in <b>June</b>. In valid time the gold period starts in March; in transaction time it starts in June. The two <code>from</code> timestamps <em>disagree on purpose</em> — that gap is the backdating.`,
        `Crucially, the old (wrong) row is <b>not overwritten</b>. Its transaction period is closed at June — "we believed this until June" — and the corrected row opens a new transaction period. The world's history and the database's belief history are both preserved, so you can replay exactly what the system said on any past date.`,
      ],
      callout: { kind: 'tip', text: 'Backdating: valid_from is in the past, tx_from is now. The superseded belief is closed in transaction time, never deleted — so the correction is auditable.' },
      aside: [
        { kind: 'tryit', text: `Backdated gold tier as two rows. Old (the earlier tier): <code>valid=[Mar,∞) tx=[Mar,Jun)</code> — closed at June. New (gold): <code>valid=[Mar,∞) tx=[Jun,∞)</code>. Same <code>valid_from</code>, later <code>tx_from</code>&nbsp;— that disagreement <em>is</em> the backdating.` },
        { kind: 'gotcha', text: `Never <code>UPDATE</code> the superseded row's value — only close its <code>tx_to</code>. Overwrite it and you destroy the "what we believed until June" slice, collapsing the model straight back to single-axis valid-time history.` },
      ],
      metrics: { timeAxes: 2, history: 3, asOf: 'valid=Mar · tx=Jun' },
      scene: { view: 'correction', note: 'A backdated correction: the gold fact is valid from March, but its transaction time begins in June — the moment the database learned it.' },
    },
    { // 3 TECHNIQUE — the 2-D grid
      chapter: 'technique', short: 'A 2-D grid of states',
      title: 'Every fact is a cell in the bitemporal grid',
      body: [
        `Put the two axes together and the state space becomes a <b>plane</b>: valid time runs along the x-axis, transaction time up the y-axis, and each stored fact covers a <b>rectangular region</b> of that plane — the set of (valid, transaction) coordinates for which this fact was both true and believed.`,
        `Reading the grid is the whole skill. A <b>horizontal</b> slice (fix a transaction time) is "the world as the database saw it on that date". A <b>vertical</b> slice (fix a valid time) is "everything we ever believed about that moment". The backdated correction appears as a cell that is early on x but high on y — true earlier than it was known.`,
      ],
      callout: { kind: 'insight', text: 'Facts live in a valid × transaction plane. A horizontal cut is a past snapshot of belief; a vertical cut is the belief history of one real-world instant.' },
      aside: [
        { kind: 'practice', text: `<code>FOR SYSTEM_TIME AS OF &lt;ts&gt;</code> fixes the transaction axis (a horizontal slice), while a <code>WHERE valid_from &lt;= :d AND valid_to &gt; :d</code> predicate fixes the valid axis. Combine the two to select exactly one cell of the plane.` },
        { kind: 'gotcha', text: `The grid develops gaps and overlaps unless you enforce them — a Postgres <code>EXCLUDE USING gist</code> constraint on the key plus <em>both</em> periods (<code>id WITH =, valid WITH &amp;&amp;, tx WITH &amp;&amp;</code>) stops two rows from claiming the same <code>(valid, tx)</code> point, which otherwise makes an as-of query return two "truths".` },
      ],
      metrics: { timeAxes: 2, history: 3, asOf: 'a region' },
      scene: { view: 'grid', note: 'The bitemporal grid: valid time on x, transaction time on y. Each fact is a rectangular cell; the correction sits early-x, high-y.' },
    },
    { // 4 TRADEOFF — the query
      chapter: 'tradeoff', short: 'Name both coordinates',
      title: 'A bitemporal query names both axes',
      body: [
        `The power comes at a cost: every history query must now be explicit about <b>both</b> dimensions, or the answer is ambiguous. "What tier AS OF May?" is underspecified — as the database knows it <em>today</em>, or as it knew it last April? A bitemporal query pins a point on each axis: <code>AS OF valid = May AND transaction = April</code>, and returns the single cell that contains it.</b>`,
        `Two cursors, one on each axis, cross at exactly one stored fact. Query "valid=May, tx=April" (before the June correction) and you get the <em>old</em> belief; query "valid=May, tx=today" and you get the corrected one. This is more columns, more predicates, and real care in every join — paid for a database that can faithfully reproduce any past answer.`,
      ],
      callout: { kind: 'warn', text: 'Bitemporal queries must fix both coordinates. The reward is reproducibility; the cost is four timestamps, two predicates, and discipline in every join.' },
      aside: [
        { kind: 'tryit', text: `<code>SELECT tier FROM customer FOR SYSTEM_TIME AS OF '2024-04-30' WHERE id=7 AND valid_from&lt;='2024-05-31' AND valid_to&gt;'2024-05-31';</code>&nbsp;— transaction pinned to April returns the <em>pre-correction</em> belief about May.` },
        { kind: 'gotcha', text: `Omit the <code>FOR SYSTEM_TIME</code> clause and the engine defaults to current rows — transaction = now — silently handing back today's belief. Every reproducible-audit query must name the transaction axis <b>explicitly</b>, or it isn't reproducible.` },
      ],
      metrics: { timeAxes: 2, history: 3, asOf: 'valid=May · tx=Apr' },
      scene: { view: 'query', note: 'Two cursors cross at one cell: AS OF valid=May, transaction=April returns the belief in force before the correction was recorded.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Two periods, kept',
      title: 'Two clocks, four timestamps, nothing erased',
      body: [
        `Bitemporal modeling attaches <b>two independent periods</b> to every fact — valid time for when it was true, transaction time for when it was recorded — and never updates either in place. Corrections close a transaction period and open a new one, so the database keeps a complete record of both <em>what happened</em> and <em>what it believed</em>, at every past moment.`,
        `That turns history into a 2-D plane you can slice either way: reproduce any past report exactly (fix transaction time), or trace how your belief about one instant evolved (fix valid time). It is the rigorous end of this section's thread — append-only logs and temporal periods, taken to the point where the database can answer "what did we know, and when did we know it?"`,
      ],
      callout: { kind: 'insight', text: 'Two periods per fact, both append-only. Fix transaction time to replay a past report; fix valid time to audit a changing belief. Nothing is ever overwritten.' },
      aside: [
        { kind: 'practice', text: `Some stores are bitemporal-native — <span class="term">XTDB</span> (formerly Crux) and MarkLogic treat both axes as first-class and take two as-of points per query. On SQL Server (or MariaDB, DB2) you assemble the same thing from system-versioning plus your own valid-time columns; on Postgres both axes are hand-built, with triggers or an extension maintaining the transaction period.` },
        { kind: 'gotcha', text: `Bitemporal is powerful but costly, and it earns its keep in finance, insurance, and regulatory reporting — not a simple CRUD app. Reach for plain <em>valid-time</em> history first, and add the transaction axis only when "what did we believe, and when" is a real requirement.` },
      ],
      metrics: { timeAxes: 2, history: 3, asOf: 'any (valid, tx)' },
      scene: { view: 'recap', note: 'The bitemporal model: valid × transaction grid, every fact a cell, any past answer reproducible by naming both coordinates.' },
    },
  ],
};
