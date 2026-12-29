/* content/transactions-at-scale.js — the "Transactions at Scale" lesson (DDIA
   ch.7), as DATA. Same shape as the other db-scale lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/transactions-at-scale-scene.js. */

export const transactionsAtScaleLesson = {
  id: 'transactions-at-scale',
  title: 'Transactions at Scale',
  group: 'Data-Intensive (DDIA)',
  summary: 'Single-node ACID is well understood — but concurrency corrupts data through anomalies, and sharding stretches a transaction across machines. This is the ladder from weak isolation to serializable, and why distributed transactions hurt.',
  minutes: 9,
  level: 'advanced',
  metrics: ['txns', 'latency', 'conflicts', 'aborts'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why concurrent transactions corrupt data', step: 0 },
    { text: 'Isolation levels climb a ladder of guarantees', step: 1 },
    { text: 'Snapshot isolation gives each txn its own view', step: 2 },
    { text: 'Three roads to true serializability', step: 3 },
    { text: 'Why spanning partitions multiplies the cost', step: 4 },
  ],

  check: {
    q: `Two doctors are on call. Each runs a transaction under snapshot isolation: “if at least one other doctor is on call, set me off call”. Both run at the same moment. What is the result?`,
    answer: 2,
    options: [
      { text: `The second transaction waits for the first, then sees it`, why: `Under MVCC snapshot isolation readers and writers do not block each other; each transaction reads its own frozen snapshot.` },
      { text: `The database detects the clash and aborts one of them`, why: `Each transaction updates a different row, so nothing collides. Snapshot isolation only catches conflicts on the same row.` },
      { text: `Both commit, and nobody is left on call`, why: `Right. Each saw “one other is on duty” in its snapshot and changed a different row. That is write skew, which only serializable isolation prevents.` },
      { text: `The second sees the first’s change, since it committed first`, why: `A snapshot is fixed when the transaction begins; writes committed after that instant are invisible to it.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Anomalies',
      title: 'Concurrency quietly corrupts data',
      body: [
        `A transaction on one machine is a solved problem: <span class="term">ACID</span> promises all-or-nothing writes that survive a crash. But run two transactions <b>at the same time</b> and the real hazard appears — not crashes, but <span class="term">concurrency anomalies</span>.`,
        `Two clerks read a balance of 100, each adds 50, each writes back 150 — one update is silently <b>lost</b>. Elsewhere a report reads half-way through someone else's transfer and sees money that exists in neither account. Nobody errored; the data is just wrong.`,
      ],
      callout: { kind: 'warn', text: 'Dirty reads, lost updates, read skew and write skew are not crashes — they are correct-looking results from interleaved transactions. Without isolation they slip in silently.' },
      aside: [
        { kind: 'practice', text: `The scary part is the defaults: PostgreSQL and Oracle ship at <code>READ&nbsp;COMMITTED</code>, so the lost-update and write-skew anomalies they <em>don't</em> prevent are silently your problem unless you ask for more.` },
        { kind: 'gotcha', text: `The read-modify-write "lost update" above is the classic trap. A bare <code>SELECT</code> then <code>UPDATE</code> loses one increment; <code>UPDATE accounts SET balance = balance + 50</code> (or an explicit <code>SELECT ... FOR UPDATE</code>) makes it atomic.` },
      ],
      metrics: { txns: 2, latency: 8, conflicts: 2, aborts: 0 },
      scene: { view: 'anomaly', note: 'Two transactions interleave on one row — one write is lost, no error raised.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Isolation',
      title: 'Isolation levels: a ladder of guarantees',
      body: [
        `The fix is <span class="term">isolation</span> — the I in ACID — the illusion that each transaction runs alone. It comes in grades. <b>Read Committed</b> blocks dirty reads and dirty writes. <b>Snapshot Isolation</b> adds a stable read view. <b>Serializable</b> is the top rung: the result must match <em>some</em> order of running the transactions one at a time.`,
        `Each rung prevents more anomalies — and costs more. Most databases default to a <b>weak</b> level (Read Committed), which means the anomalies it does <em>not</em> prevent are yours to worry about.`,
      ],
      callout: { kind: 'insight', text: 'Higher isolation prevents more anomalies at higher cost. Serializable is the only level that makes concurrent execution indistinguishable from serial — know which rung your database defaults to.' },
      aside: [
        { kind: 'gotcha', text: `The vendor labels lie. Oracle's <code>SERIALIZABLE</code> is really snapshot isolation (it permits write skew), and MySQL&nbsp;InnoDB's default <code>REPEATABLE&nbsp;READ</code> is not the ANSI definition either — read the engine's docs, not the level's name.` },
        { kind: 'tryit', text: `Check what you actually run before trusting a name: <code>SHOW transaction_isolation;</code> in Postgres, <code>SELECT @@transaction_isolation;</code> in MySQL.` },
      ],
      changes: ['+ read committed: no dirty reads', '+ snapshot: stable read view', '+ serializable: as if run one-at-a-time'],
      metrics: { txns: 4, latency: 14, conflicts: 1, aborts: 0 },
      scene: { view: 'ladder', note: 'Four isolation levels; each higher rung blocks more of the anomalies below.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Snapshot',
      title: 'Snapshot isolation: your own frozen view',
      body: [
        `The workhorse of modern databases is <span class="term">snapshot isolation</span>, built on <span class="term">MVCC</span> — multi-version concurrency control. When a transaction begins it is handed a <b>consistent snapshot</b>: every read sees the database as it was at that instant, ignoring any writes committed since.`,
        `Because readers never block writers and writers never block readers, a long analytics query and a stream of small writes coexist happily. It cures dirty reads and read skew for free — but <b>lost updates</b> and <b>write skew</b> can still slip through.`,
      ],
      callout: { kind: 'tip', text: 'Snapshot isolation (MVCC) gives each transaction a frozen view, so reads and writes never block each other. It kills read anomalies — but not write skew or lost updates.' },
      aside: [
        { kind: 'practice', text: `Snapshot isolation on MVCC is now the house style: PostgreSQL, Oracle, MySQL&nbsp;InnoDB and SQL&nbsp;Server (under <code>READ_COMMITTED_SNAPSHOT</code>) all build it, which is why a reporting query no longer freezes the OLTP write stream behind it.` },
        { kind: 'gotcha', text: `Write skew is the anomaly SI misses: two on-call doctors each read "one other is on duty" from the same snapshot and both go off-call. No row collides, so SI permits it — only <code>SERIALIZABLE</code> catches it.` },
      ],
      changes: ['+ MVCC keeps old row versions', '~ each txn reads its own snapshot', '− write skew still possible'],
      metrics: { txns: 6, latency: 11, conflicts: 0, aborts: 1 },
      scene: { view: 'snapshot', note: 'Two transactions, two frozen snapshots — reads never see each other’s in-flight writes.' },
    },
    { // 3 — TECHNIQUE
      chapter: 'technique', short: 'Serializable',
      title: 'Three roads to true serializability',
      body: [
        `When you truly need "as if one at a time," there are exactly three implementations. <b>Actual serial execution</b> runs every transaction on a single thread in memory (VoltDB, Redis) — simple and fast, if your working set fits in RAM. <b>Two-phase locking (2PL)</b> makes readers and writers block each other with shared and exclusive locks — correct, but slow, and prone to <span class="term">deadlocks</span>.`,
        `<b>Serializable Snapshot Isolation (SSI)</b> is the modern optimist: run on a snapshot as usual, track read/write conflicts, and <b>abort</b> at commit time if a dangerous pattern formed. No locking in the common case — you pay only when a real conflict occurs.`,
      ],
      callout: { kind: 'insight', text: 'Serializability has three shapes: serial execution (one thread), 2PL (pessimistic locking + deadlocks), and SSI (optimistic — abort on conflict). SSI is why serializable is practical today.' },
      aside: [
        { kind: 'practice', text: `Each road ships in a real system: VoltDB runs transactions serially per partition in RAM, DB2 and MySQL use 2PL, and PostgreSQL has offered <code>SERIALIZABLE</code> via SSI since version&nbsp;9.1 (2011). CockroachDB defaults every transaction to serializable using a related conflict-tracking scheme.` },
        { kind: 'gotcha', text: `SSI's cost is <em>aborts</em>, not waits: under heavy contention serialization failures climb, so any app on <code>SERIALIZABLE</code> must wrap transactions in a retry loop on SQLSTATE&nbsp;<code>40001</code>.` },
      ],
      changes: ['+ serial: one thread, in-RAM', '+ 2PL: locks, deadlock risk', '+ SSI: optimistic, abort-on-conflict'],
      metrics: { txns: 6, latency: 19, conflicts: 2, aborts: 2 },
      scene: { view: 'serializable', note: 'Serial, 2PL and SSI — three machines that all produce a one-at-a-time result.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Distributed',
      title: 'Spanning partitions multiplies the pain',
      body: [
        `Now shard the data. A transaction that touches two partitions must coordinate a commit across machines — that is <span class="term">two-phase commit</span>, and it is <b>slow and blocking</b>: every participant holds locks while waiting, and a stalled coordinator can freeze them indefinitely. Stronger isolation plus distribution means more locking, more aborts, more latency.`,
        `So real systems dodge it. Many pick <b>weaker isolation</b> for throughput. Others <b>co-locate</b> related rows so transactions stay single-partition. A few pay for global serializability with synchronized clocks and consensus — Google <b>Spanner</b>, <b>Calvin</b> — accepting the latency as the price of correctness.`,
      ],
      callout: { kind: 'warn', text: 'A transaction across partitions needs 2PC: participants hold locks and block on the coordinator. Avoid cross-partition transactions when you can — co-locate data or weaken isolation.' },
      aside: [
        { kind: 'practice', text: `Google <b>Spanner</b> pays for global serializable transactions by waiting out clock uncertainty — a <em>commit-wait</em> of a few milliseconds using TrueTime — and its earlier <b>Percolator</b> ran cross-shard 2PC over Bigtable to build the search index. CockroachDB and TiDB chase the same goal without atomic clocks.` },
        { kind: 'gotcha', text: `For long-running workflows (a multi-step order, a travel booking) people reach for the <b>saga</b> pattern instead of 2PC — a chain of local transactions with compensating undo steps. It avoids held locks but gives up isolation, so you can observe partial, half-done state.` },
      ],
      changes: ['+ cross-partition txn → 2PC', '− participants block on commit', '~ co-locate data or weaken isolation'],
      metrics: { txns: 6, latency: 46, conflicts: 3, aborts: 4 },
      scene: { view: 'distributed', note: 'A transaction spans two shards — 2PC holds locks on both while the coordinator decides.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Know your isolation, avoid the span',
      body: [
        `Concurrency, not crashes, is what quietly corrupts data — and the defence is <b>isolation</b>, chosen one rung at a time. Snapshot isolation handles most reads cheaply; serializable (via serial, 2PL or SSI) is the only airtight level, at a real cost in latency and aborts.`,
        `Across machines the bill climbs again: distributed transactions mean 2PC, locks and blocking. The scalable playbook is to <b>know the isolation level you actually run</b>, reach for serializable only where correctness demands it, and <b>keep transactions inside one partition</b> wherever you can.`,
      ],
      callout: { kind: 'insight', text: 'Pick isolation deliberately, use serializable where it matters, and keep transactions single-partition. Correctness under concurrency is a budget — spend it where the data demands.' },
      aside: [
        { kind: 'practice', text: `Modern distributed SQL engines give you a knob to keep transactions single-partition: Spanner and CockroachDB let you <em>interleave</em> child rows into the parent's partition, so an order and its line-items commit on one shard with no 2PC.` },
        { kind: 'gotcha', text: `"Serializable only where it matters" assumes you can mix levels — but choosing per-transaction means weak and strong transactions interleave, and a weak one can still observe or cause an anomaly. Lean on serializable by default when your platform (like CockroachDB) makes it the cheap path.` },
      ],
      metrics: { txns: 6, latency: 12, conflicts: 0, aborts: 0 },
      scene: { view: 'recap', note: 'Weak → serializable, single-partition → distributed: the cost rises with every step.' },
    },
  ],
};
