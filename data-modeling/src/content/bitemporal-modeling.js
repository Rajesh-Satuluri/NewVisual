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

  steps: [
    { // 0 SETUP — single-axis recap
      chapter: 'setup', short: 'One axis is not enough',
      title: 'Single-time history forgets what you believed',
      body: [
        `The previous lesson gave each row a <code>[valid_from, valid_to)</code> period, so you can ask <b>what the value was</b> at any past instant. That single <span class="term">valid-time</span> axis is powerful, but it collapses two very different questions into one. It answers "the customer was <code>silver</code> in May" — the state of the <em>world</em>.`,
        `It cannot answer "on <b>June 1st</b>, what did our database <em>believe</em> the customer's May tier was?" If someone later corrects the record, the valid-time history is rewritten to the new truth, and the old belief is gone. For audits, regulatory reporting and reproducible analytics, that lost belief is exactly what you need.`,
      ],
      callout: { kind: 'insight', text: 'A valid-time table tracks when a fact was true. It does not track when you learned it — so a correction silently erases what the database used to say.' },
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
      metrics: { timeAxes: 2, history: 3, asOf: 'any (valid, tx)' },
      scene: { view: 'recap', note: 'The bitemporal model: valid × transaction grid, every fact a cell, any past answer reproducible by naming both coordinates.' },
    },
  ],
};
