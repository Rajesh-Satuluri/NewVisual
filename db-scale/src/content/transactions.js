/* content/transactions.js — the "ACID Transactions" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/transactions-scene.js. Rendered through the shared course shell. */

export const transactionsLesson = {
  id: 'transactions',
  title: 'ACID Transactions',
  group: 'Transactions & Concurrency',
  summary: 'The unit of safety inside a database: a group of reads and writes that either all happen or none do — and that leaves the data correct no matter what breaks.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['txns', 'commits', 'aborts', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a half-finished change corrupts the data', step: 0 },
    { text: 'BEGIN … COMMIT wraps many writes into one unit', step: 1 },
    { text: 'The four guarantees: Atomicity, Consistency, Isolation, Durability', step: 2 },
    { text: 'COMMIT makes every change durable at once', step: 3 },
    { text: 'ROLLBACK undoes the whole unit — and what it costs', step: 4 },
  ],

  check: {
    q: `A transfer runs <code>BEGIN</code>, debits A, credits B, and the server loses power before the client sends <code>COMMIT</code>. After the restart, what do the balances show?`,
    answer: 0,
    options: [
      { text: `Both as they were before BEGIN`, why: `Right. Nothing was committed, so the whole unit is discarded: atomicity means both writes take effect or neither does.` },
      { text: `A debited, but B not credited`, why: `That half-state is exactly what a transaction prevents. The debit was tentative until COMMIT, so it is thrown away too.` },
      { text: `Both changes, since both statements finished`, why: `Finishing a statement is not committing it. Until the commit record is durable, the work can still disappear.` },
      { text: `It depends on whether autocommit was on`, why: `Autocommit only splits statements that are not inside an explicit transaction. BEGIN opened one unit for both writes.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Partial',
      title: 'A crash halfway leaves money gone',
      body: [
        `Move $100 from account A to account B. It takes <em>two</em> writes: debit A, then credit B. Run them as two ordinary, independent writes and you have opened a window.`,
        `If the machine dies <span class="term">between</span> the two — power cut, crash, killed process — A has lost $100 and B never gained it. The database is now wrong, and no single write was itself invalid. Partial work is the enemy.`,
      ],
      callout: { kind: 'warn', text: 'Any operation that spans more than one write can be interrupted in the middle. Without a transaction, that middle state is a permanent corruption.' },
      aside: [
        { kind: 'practice', text: `This is exactly why a transfer must be one unit, not two <code>UPDATE</code> statements with the application in between: a process kill or dropped connection after the debit but before the credit leaves the money gone with no invalid row to point at.` },
        { kind: 'gotcha', text: `Autocommit — the default in <code>psql</code> and in MySQL — wraps <em>each</em> statement in its own transaction, so two separate <code>UPDATE</code>s are two separate atomic units, not one. You have to open the unit yourself with <code>BEGIN</code>.` },
      ],
      metrics: { txns: 0, commits: 0, aborts: 0, latency: 2 },
      scene: { view: 'partial', note: 'Debit lands, crash hits, credit never runs — $100 destroyed.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'BEGIN/COMMIT',
      title: 'Wrap the writes in one transaction',
      body: [
        `Bracket the pair with <code>BEGIN</code> and <code>COMMIT</code>. Everything between them is one <span class="term">transaction</span> — a single logical unit the database treats as indivisible.`,
        `Now there is no "between." Either both writes take effect, or neither does. The debit and the credit rise and fall together, and the window where money could vanish is closed.`,
      ],
      callout: { kind: 'insight', text: 'A transaction turns many physical writes into one all-or-nothing logical change. That boundary is the whole point of BEGIN/COMMIT.' },
      aside: [
        { kind: 'tryit', text: `In one <code>psql</code> session run <code>BEGIN;</code> then the debit <code>UPDATE</code>; in a second session <code>SELECT</code> the balance — the change stays invisible until the first session runs <code>COMMIT</code>.` },
        { kind: 'practice', text: `Not every engine needs an explicit <code>BEGIN</code>: Oracle starts a transaction implicitly on the first DML statement and ends it only at <code>COMMIT</code> or <code>ROLLBACK</code>.` },
      ],
      changes: ['+ BEGIN opens the unit', '~ both writes grouped', '+ COMMIT or nothing'],
      metrics: { txns: 1, commits: 0, aborts: 0, latency: 3 },
      scene: { view: 'txn', note: 'Two writes enclosed in one transaction — they live or die together.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'ACID',
      title: 'Four guarantees, spelled ACID',
      body: [
        `A real transaction promises four things. <b>Atomicity</b>: all of it or none. <b>Consistency</b>: it moves the database from one valid state to another, every rule still holding. <b>Isolation</b>: concurrent transactions behave as if run one at a time. <b>Durability</b>: once committed, it survives any later crash.`,
        `These are the <span class="term">ACID</span> properties — the contract every committed transaction keeps.`,
      ],
      callout: { kind: 'tip', text: 'Atomicity · Consistency · Isolation · Durability. Atomicity protects the write; durability protects the commit; isolation protects you from everyone else.' },
      aside: [
        { kind: 'practice', text: `The <b>C</b> is the odd one out: "consistency" here means the transaction doesn't violate <em>declared</em> rules (constraints, triggers, foreign keys), not that your business logic is correct. That part is still on you.` },
        { kind: 'gotcha', text: `Isolation is the property databases relax by default — most run at Read Committed, not full serializable isolation, so the <b>I</b> you actually get is weaker than "as if run one at a time" unless you ask for more.` },
      ],
      changes: ['+ Atomicity', '+ Consistency', '+ Isolation', '+ Durability'],
      metrics: { txns: 8, commits: 7, aborts: 1, latency: 3 },
      scene: { view: 'acid', note: 'Four pillars — every committed transaction keeps all four.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Commit',
      title: 'COMMIT makes it all durable at once',
      body: [
        `<code>COMMIT</code> is the moment of truth. The database writes a commit record, flushes the transaction's changes so they will survive a crash, and only then reports success.`,
        `Before the commit, the work is tentative and can disappear. After it, every change in the unit is <span class="term">durable</span> — permanently part of the database, together, as one.`,
      ],
      callout: { kind: 'insight', text: 'COMMIT is atomic: the transaction flips from "none of it is real" to "all of it is durable" in a single step. There is no partially-committed.' },
      aside: [
        { kind: 'practice', text: `Durability means the commit record reaches stable storage, usually by <code>fsync</code> of the write-ahead log. PostgreSQL's <code>synchronous_commit</code> controls this; set it <code>off</code> and you trade the last few&nbsp;ms of committed work for a large throughput gain.` },
        { kind: 'gotcha', text: `A <code>COMMIT</code> that returns success but whose flush was deferred — <code>synchronous_commit=off</code>, or a disk that lies about its write cache — can still be lost on power failure. The <b>D</b> is only as strong as the flush underneath it.` },
      ],
      changes: ['+ commit record written', '+ changes flushed to disk', '~ success reported'],
      metrics: { txns: 9, commits: 8, aborts: 1, latency: 4 },
      scene: { view: 'commit', note: 'COMMIT flushes both writes down to one store — durable together.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Rollback',
      title: 'ROLLBACK undoes the whole unit',
      body: [
        `If anything inside the transaction fails — a constraint violation, a deadlock, an explicit <code>ROLLBACK</code> — the database throws the <em>entire</em> unit away. The data returns to exactly the state it had before <code>BEGIN</code>, as if the transaction never ran.`,
        `That safety is not free. To make atomicity and isolation possible the database keeps locks and an undo log, and commits must reach durable storage. You trade a little raw speed for a correctness guarantee no application-level code can match.`,
      ],
      callout: { kind: 'tip', text: 'Rollback is just "replay the undo log backwards." The cost of transactions — locks, undo, durable commits — is the price of never seeing a corrupt half-state.' },
      aside: [
        { kind: 'practice', text: `Not every engine "replays undo backwards" the same way: PostgreSQL's MVCC just marks the aborted transaction's new row versions dead and leaves them for <code>VACUUM</code>, while InnoDB walks an explicit undo log to physically revert each change.` },
        { kind: 'gotcha', text: `<code>ROLLBACK</code> doesn't undo everything: sequence and <code>AUTO_INCREMENT</code> values consumed during the transaction are <em>not</em> returned, so your IDs can show gaps after an abort.` },
      ],
      metrics: { txns: 10, commits: 8, aborts: 2, latency: 4 },
      scene: { view: 'rollback', note: 'A failed write rolls the whole unit back — and the bookkeeping it costs.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The transaction is the unit of safety',
      body: [
        `A transaction is the smallest group of work the database will let you treat as one. It is <b>atomic</b> (all or nothing), keeps the data <b>consistent</b>, runs in <b>isolation</b> from others, and once <b>committed</b> is <b>durable</b> forever.`,
        `Everything in this section — the write-ahead log, MVCC, locking, isolation levels, crash recovery — is a mechanism for delivering one of these four ACID promises. This lesson is the contract; the rest is how it is kept.`,
      ],
      callout: { kind: 'insight', text: 'Atomic · Consistent · Isolated · Durable. Hold these four; every transaction mechanism that follows exists to honour one of them.' },
      aside: [
        { kind: 'practice', text: `The four map onto concrete subsystems: the write-ahead log delivers atomicity and durability, MVCC and locking deliver isolation, and declared constraints deliver consistency. The rest of this section is those mechanisms.` },
        { kind: 'tryit', text: `Run <code>SELECT * FROM pg_stat_activity WHERE state = 'idle in transaction';</code> — each row is a transaction someone opened but never committed, still holding locks and blocking <code>VACUUM</code>.` },
      ],
      metrics: { txns: 10, commits: 8, aborts: 2, latency: 4 },
      scene: { view: 'acid', note: 'One unit, four guarantees — the foundation for everything in this section.' },
    },
  ],
};
