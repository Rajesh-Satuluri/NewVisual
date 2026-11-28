/* content/event-modeling.js — "Event / Append-Only Modeling" as DATA. Its scene lives
   on the evolution canvas (engine/time2d.js): state modeled as an immutable append-only
   LOG of domain events, with current state derived as a fold/projection over that log. */

export const eventModelingLesson = {
  id: 'event-modeling',
  title: 'Event / Append-Only Modeling',
  group: 'Evolution, Time & Scale',
  summary: 'Event modeling stores state as an immutable, append-only log of domain events — OrderPlaced, Paid, Shipped — instead of a mutable current-state row. Current state becomes a projection (a fold) computed from the events, so nothing is ever overwritten and the full history is the system of record.',
  minutes: 8,
  level: 'advanced',
  metrics: ['events', 'offset', 'history'],
  legend: [],
  goals: [
    { text: 'A mutable current-state row overwrites the past on every update', step: 0 },
    { text: 'Model state as an append-only log of immutable domain events instead', step: 1 },
    { text: 'New facts are appended, never updated in place — the log only grows', step: 2 },
    { text: 'Current state is a fold (projection) computed over the event log', step: 3 },
    { text: 'Replay the same log to rebuild state or build any new read-model', step: 4 },
    { text: 'The log is the source of truth; every view is a derivable projection', step: 5 },
  ],

  steps: [
    { // 0 SETUP — the mutable row
      chapter: 'setup', short: 'A row loses its past',
      title: 'A mutable row overwrites its own history',
      body: [
        `The default way to store an order is one <b>mutable row</b>: a <code>status</code> column stepping through <code>placed → paid → shipped</code>, each transition an <code>UPDATE</code> in place. After shipment the row says <code>shipped</code>, and the facts that it was placed on Monday and paid on Tuesday are <b>gone from the table</b>.`,
        `You can bolt on an audit log, a <code>history</code> table, triggers — but these are reconstructions bolted beside a model that fundamentally <em>forgets</em>. The current-state row treats "what the order is now" as the truth, and "how it got there" as something you hopefully remembered to record elsewhere.`,
      ],
      callout: { kind: 'warn', text: 'A current-state row is lossy by design. Each UPDATE discards the previous state, so the sequence of events that produced it is not stored anywhere.' },
      metrics: { events: 0, offset: 0, history: 0 },
      scene: { view: 'setup', note: 'A single mutable order row: status is UPDATEd in place through placed → paid → shipped, and every earlier state is overwritten.' },
    },
    { // 1 TECHNIQUE — the log
      chapter: 'technique', short: 'State as a log',
      title: 'Model state as an append-only event log',
      body: [
        `<span class="term">Event modeling</span> (event sourcing) inverts this. Instead of storing the <em>result</em>, you store the <b>sequence of facts that happened</b>: <code>OrderPlaced</code>, <code>ItemAdded</code>, <code>Paid</code>, <code>Shipped</code>. Each is an immutable <span class="term">domain event</span> — a thing that occurred, in the past tense, with its data — appended to a log and never changed again.`,
        `Each event gets a monotonic <code>offset</code> (its position in the log) that gives a total order. The old events are <b>locked</b>; the log is the system of record. Nothing in this model is an UPDATE — a correction is just another event appended on the end (<code>AddressCorrected</code>), so the log is a complete, ordered, append-only history by construction.`,
      ],
      callout: { kind: 'insight', text: 'Store what happened, not what is. The log of immutable, ordered domain events becomes the source of truth; the old entries are never mutated.' },
      metrics: { events: 4, offset: 4, history: 4 },
      scene: { view: 'log', note: 'The order as an append-only log of immutable domain events: OrderPlaced, ItemAdded, Paid, Shipped, each locked with its own offset.' },
    },
    { // 2 TECHNIQUE — append
      chapter: 'technique', short: 'Append, never mutate',
      title: 'A change appends a new event — nothing is touched',
      body: [
        `When the order ships, you do not UPDATE anything. You <b>append</b> a new <code>Shipped</code> event at the next offset. The <code>OrderPlaced</code>, <code>ItemAdded</code> and <code>Paid</code> events sitting above it are not read, not locked for write, not touched — they are already immutable facts. The log simply grows by one.`,
        `This is the defining property. Writes are <em>append-only</em>, so they never contend with or overwrite prior state; concurrent writers coordinate only on the single "next offset" tail. And because every past event is preserved, you have a built-in, tamper-evident audit trail for free — the history is not a side effect, it <b>is</b> the data.`,
      ],
      callout: { kind: 'tip', text: 'Every change is a new event at the tail. Prior events are immutable facts, so appends never overwrite — the log grows, it never rewrites.' },
      metrics: { events: 5, offset: 5, history: 5 },
      scene: { view: 'append', note: 'Shipping the order appends one new Shipped event at the tail; the earlier events are immutable and untouched.' },
    },
    { // 3 TECHNIQUE — projection / fold
      chapter: 'technique', short: 'State is a fold',
      title: 'Current state is a projection over the log',
      body: [
        `If you only store events, where is "the order's current status"? You <b>compute</b> it. Current state is a <span class="term">projection</span> — a left fold over the events: start from empty, apply each event in offset order (<code>Placed</code> sets status, <code>Paid</code> flips paid, <code>Shipped</code> sets shipped), and the final accumulator is the current state.`,
        `This projection is a <em>derived</em>, disposable read-model. You materialize it into a fast table for queries, but it is never the source of truth — if it is wrong or you change its shape, you throw it away and <b>re-fold the log</b>. The write side (the event log) and the read side (projections) are cleanly separated; this is the heart of CQRS.`,
      ],
      callout: { kind: 'insight', text: 'currentState = fold(events). The projection is derived from the log, not stored authoritatively — rebuild it any time by replaying the events.' },
      metrics: { events: 5, offset: 5, history: 5 },
      scene: { view: 'projection', note: 'Folding the event log left-to-right into a single current-state view — a derived projection, not the source of truth.' },
    },
    { // 4 TRADEOFF — replay / multiple read-models
      chapter: 'tradeoff', short: 'Replay for any view',
      title: 'Replay the one log into many read-models',
      body: [
        `Because state is a fold, the <b>same log feeds many projections</b>. One replay builds the order-status view; another replay of the identical events builds a revenue-by-day analytics table; a third builds a search document. Add a brand-new read-model next year and you simply <b>replay history</b> into it — the events you need were captured all along.`,
        `The cost is real, though. Reads require a fold (so you maintain materialized projections and their rebuild logic), the log grows without bound (so you <b>snapshot</b> the fold periodically and replay only the tail), events are <b>immutable</b> (so a schema change means versioning events and upcasting old ones), and eventual consistency between log and projections must be designed for. You trade query simplicity for a perfect, replayable history.`,
      ],
      callout: { kind: 'warn', text: 'One log, many derivable views — but you pay with fold-on-read, snapshots to bound replay, event versioning, and eventual consistency.' },
      metrics: { events: 5, offset: 5, history: 5 },
      scene: { view: 'replay', note: 'Replaying the single event log into two different read-models: a current-state view and an analytics projection.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Log is the truth',
      title: 'The log is the truth; every view is derived',
      body: [
        `Event modeling stores <b>what happened</b> as an immutable, append-only, ordered log of domain events, and treats <b>what is</b> as a projection folded from that log. Writes only ever append; the past is never overwritten; and current state is a derived, rebuildable view rather than the system of record.`,
        `It is the structural sibling of this section's other append-only ideas — the transaction log behind CDC, the kept versions of temporal and bitemporal tables. All three refuse to destroy the past: state becomes something you <em>derive</em> from an ordered history, so you can always replay exactly how the system reached any point, and build any view you later wish you had.`,
      ],
      callout: { kind: 'insight', text: 'Append events, fold for state. The log is the source of truth; every current-state and analytics view is a projection you can rebuild by replaying it.' },
      metrics: { events: 5, offset: 5, history: 5 },
      scene: { view: 'recap', note: 'The event-sourcing model: an append-only log of domain events as the source of truth, with current state and other views folded from it.' },
    },
  ],
};
