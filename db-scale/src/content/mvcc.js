/* content/mvcc.js — the "MVCC" lesson, as DATA. Same shape as content/dbms.js:
   each step is { chapter, short, title, body[], callout, changes?, metrics,
   scene }. `scene` is a view-snapshot consumed by db/mvcc-scene.js. */

export const mvccLesson = {
  id: 'mvcc',
  title: 'MVCC',
  group: 'Transactions & Concurrency',
  summary: 'Multi-Version Concurrency Control — why databases keep several timestamped copies of a row so that readers never block writers, and writers never block readers.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['versions', 'txns', 'latency', 'deadTuples'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why plain locking makes reads wait behind writes', step: 0 },
    { text: 'Updates write a new row version instead of overwriting', step: 1 },
    { text: 'Each transaction reads from its own snapshot', step: 2 },
    { text: 'Readers and writers stop blocking each other', step: 3 },
    { text: 'The price: dead versions that VACUUM must reclaim', step: 4 },
  ],

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Contention',
      title: 'Readers stuck behind a writer',
      body: [
        `With a single current copy of each row, safety comes from <span class="term">locks</span>. A transaction that updates row <code>42</code> takes an exclusive lock on it — and every reader who wants that same row now <b>waits</b> until the writer commits.`,
        `One slow <code>UPDATE</code> and a queue of innocent <code>SELECT</code>s backs up behind it. Reads and writes to the same row are forced to run one after another, and latency climbs even though the readers only wanted to <em>look</em>.`,
      ],
      callout: { kind: 'warn', text: 'Overwrite-in-place means one physical copy of a row. A writer’s lock on it freezes every reader of that row — reads and writes serialize.' },
      aside: [
        { kind: 'practice', text: `This is the world of older or lock-based engines. MySQL's original <code>MyISAM</code> used table-level locks, so a single write could stall every reader of the whole table — one reason it was replaced by <code>InnoDB</code> as the default.` },
        { kind: 'gotcha', text: `Even in an MVCC database you can fall back into this behaviour: <code>SELECT ... FOR UPDATE</code> takes real row locks on purpose, so readers using it <em>do</em> queue behind each other.` },
      ],
      metrics: { versions: 1, txns: 4, latency: 180, deadTuples: 0 },
      scene: { view: 'contention', note: 'One copy, one lock — three readers queue behind a single writer.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Versions',
      title: 'Never overwrite — append a version',
      body: [
        `MVCC changes the rule: an <code>UPDATE</code> does not touch the old row at all. It writes a <b>new version</b> of the row and leaves the old one in place.`,
        `Each version is stamped with the id of the transaction that created it (<code>xmin</code>) and, once a newer version supersedes it, the id that retired it (<code>xmax</code>). One logical row becomes a little stack of timestamped versions, newest on top.`,
      ],
      callout: { kind: 'insight', text: 'A row is a chain of versions, each tagged xmin (born) and xmax (died). “Update” means “append a new version,” never “overwrite.”' },
      aside: [
        { kind: 'practice', text: `Not every engine keeps versions in the table. PostgreSQL writes new tuples into the heap itself (the model shown here), while Oracle and MySQL's <code>InnoDB</code> overwrite the row in place and park the <em>old</em> image in a separate <b>undo log</b>, rebuilding past versions on demand.` },
        { kind: 'tryit', text: `In Postgres the stamps are real columns you can read: <code>SELECT xmin, xmax, * FROM accounts WHERE id = 42;</code> shows the transaction ids that created and retired each visible version.` },
      ],
      changes: ['+ new version per update', '~ old versions kept', '+ xmin / xmax stamps'],
      metrics: { versions: 3, txns: 5, latency: 120, deadTuples: 0 },
      scene: { view: 'versions', note: 'One logical row, three stacked versions — each stamped with its txid.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Snapshot',
      title: 'Everyone reads their own snapshot',
      body: [
        `When a transaction begins, it takes a <span class="term">snapshot</span>: the set of versions that were committed as of that instant. For the life of the transaction it only ever sees versions visible to that snapshot.`,
        `So two transactions can read the <em>same</em> logical row at the <em>same</em> moment and each correctly sees a different version — an older reader keeps seeing <code>v2</code> while a newer one sees <code>v3</code>. No waiting, no coordination.`,
      ],
      callout: { kind: 'tip', text: 'A snapshot is a visibility rule, not a copy: “show me the newest version whose xmin committed before I started and whose xmax hadn’t.”' },
      aside: [
        { kind: 'practice', text: `The snapshot's granularity is the isolation level. Under <code>READ COMMITTED</code> Postgres takes a <em>fresh</em> snapshot for every statement; under <code>REPEATABLE READ</code> it takes one snapshot at the start and reuses it for the whole transaction.` },
        { kind: 'tryit', text: `See it directly: open two <code>psql</code> sessions, <code>BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ</code> in one and read a row, then <code>UPDATE</code> and <code>COMMIT</code> it in the other — the first session keeps seeing the old value until it commits.` },
      ],
      changes: ['+ per-transaction snapshot', '~ visibility by xmin/xmax', '+ consistent point-in-time read'],
      metrics: { versions: 3, txns: 6, latency: 70, deadTuples: 0 },
      scene: { view: 'snapshot', note: 'Two live transactions, two snapshots — same row, different versions, at once.' },
    },
    { // 3 — SOLUTION
      chapter: 'solution', short: 'No blocking',
      title: 'Readers and writers stop colliding',
      body: [
        `Because a writer adds a <em>new</em> version instead of mutating the one readers are looking at, the two never contend. A reader picks the version its snapshot allows; a writer appends the next version beside it.`,
        `<b>Readers never block writers, and writers never block readers.</b> Only two writers racing for the <em>same</em> row still need to be ordered — the overwhelmingly common read/write mix now runs fully in parallel.`,
      ],
      callout: { kind: 'insight', text: 'MVCC’s headline guarantee: read/write on the same row is lock-free. Latency drops because SELECTs no longer wait in line behind UPDATEs.' },
      aside: [
        { kind: 'practice', text: `"Lock-free reads" means plain <code>SELECT</code>s take no row locks at all in Postgres and InnoDB — they read a snapshot. The two-writers case still serializes: the second <code>UPDATE</code> of the same row blocks on the first transaction's row lock until it commits or rolls back.` },
        { kind: 'gotcha', text: `Lock-free isn't conflict-free. Under <code>SERIALIZABLE</code>, two transactions that read-then-write overlapping data can both proceed and then one is aborted with a serialization failure — your app must be ready to retry it.` },
      ],
      changes: ['+ parallel read & write', '− no shared lock on the row', '~ only writer/writer still ordered'],
      metrics: { versions: 4, txns: 9, latency: 28, deadTuples: 0 },
      scene: { view: 'nolock', note: 'Read and write flow side by side — no lock between them.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Bloat',
      title: 'Old versions pile up',
      body: [
        `Nothing is free. Every superseded version stays on disk until the database is sure no snapshot can still need it. Those <span class="term">dead tuples</span> accumulate — a hot, frequently-updated row can leave a long trail of corpses.`,
        `They cost space, they slow scans that must skip over them, and they must eventually be swept up by <span class="term">VACUUM</span>. MVCC trades cheap, lock-free reads for the ongoing chore of garbage collection.`,
      ],
      callout: { kind: 'warn', text: 'Dead versions are the bill for non-blocking reads. Without regular VACUUM they bloat tables and indexes until performance sags.' },
      aside: [
        { kind: 'practice', text: `Postgres runs an <b>autovacuum</b> background process to reclaim dead tuples automatically, but a long-running transaction holds back the cleanup horizon: nothing newer than the oldest open snapshot can be removed, so one forgotten idle transaction can let bloat pile up table-wide.` },
        { kind: 'tryit', text: `Inspect the damage: <code>SELECT n_live_tup, n_dead_tup FROM pg_stat_user_tables WHERE relname = 'accounts';</code> shows live vs dead tuples, and <code>VACUUM (VERBOSE) accounts;</code> reports what it reclaimed.` },
      ],
      changes: ['+ lock-free reads', '− dead versions accumulate', '− VACUUM must reclaim them'],
      metrics: { versions: 7, txns: 9, latency: 30, deadTuples: 5 },
      scene: { view: 'tradeoff', note: 'Lock-free reads on one side; a growing heap of dead versions on the other.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Many versions, one consistent view',
      body: [
        `MVCC keeps <b>many timestamped versions</b> of each row and gives every transaction a <b>snapshot</b> that selects exactly the right one. The payoff is consistent, point-in-time reads that never take or wait for a lock.`,
        `The standing cost is cleanup: dead versions must be reclaimed. That makes <span class="term">VACUUM</span> — the next lesson — not optional housekeeping but a core part of how an MVCC database stays healthy.`,
      ],
      callout: { kind: 'insight', text: 'Versions + snapshots = non-blocking, consistent reads. The price is version cleanup — which is why VACUUM exists.' },
      aside: [
        { kind: 'practice', text: `Because Postgres stamps every version with a 32-bit transaction id, it must also VACUUM to <em>freeze</em> very old rows before the id counter wraps around — "transaction ID wraparound" is a real operational hazard that forces vacuum whether you bloat or not.` },
        { kind: 'gotcha', text: `MVCC doesn't make you safe from anomalies for free — snapshot isolation (Postgres's <code>REPEATABLE READ</code>) still permits write skew, where two transactions each read a consistent snapshot and write without conflict yet together break an invariant. Only <code>SERIALIZABLE</code> closes that gap.` },
      ],
      metrics: { versions: 7, txns: 9, latency: 30, deadTuples: 5 },
      scene: { view: 'recap', note: 'Versions give lock-free consistency; VACUUM keeps the version trail from piling up.' },
    },
  ],
};
