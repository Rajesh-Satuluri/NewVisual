/* content/isolation-levels.js — the "Isolation Levels" lesson, as DATA.
   Same shape as content/dbms.js. Rendered through db/isolation-levels-scene.js. */

import { fmt } from '../db/learn-cards.js';

/* chance that at least one committed update (Poisson, rate per second) lands
   in a gap of gapMs between two reads */
const pChange = (rate, gapMs) => 1 - Math.exp(-rate * gapMs / 1000);
const pct = p => p >= 0.999 ? '> 99.9%' : p < 0.001 ? '< 0.1%' : fmt.pct(p, p < 0.1 ? 1 : 0);

export const isolationLevelsLesson = {
  id: 'isolation-levels',
  title: 'Isolation Levels',
  group: 'Transactions & Concurrency',
  summary: 'The dial between correctness and concurrency — four standard levels, each forbidding one more read anomaly at the cost of throughput.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['anomalies', 'txns', 'throughput', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'The three classic read anomalies: dirty, non-repeatable, phantom', step: 0 },
    { text: 'Read Committed — never read uncommitted data', step: 1 },
    { text: 'Repeatable Read — a stable snapshot per transaction', step: 2 },
    { text: 'Serializable — as if transactions ran one at a time', step: 3 },
    { text: 'The ladder: more isolation, less concurrency', step: 4 },
    { text: 'How often a row changes between two reads', step: 5 },
  ],

  check: {
    q: `Two doctors are on call. Each transaction, under snapshot isolation (PostgreSQL’s Repeatable Read), checks that at least two are on call and then sets its own doctor off call. Alice and Bob do this at the same moment. What happens?`,
    answer: 2,
    options: [
      { text: 'Bob’s transaction blocks until Alice commits, then sees one doctor and stops', why: 'Snapshot reads take no locks and never wait for writers, so Bob does not block; he keeps reading his own snapshot with two doctors.' },
      { text: 'One is aborted with a serialization error for touching the same data', why: 'Snapshot isolation only aborts when two transactions write the same row. Alice and Bob each update a different row.' },
      { text: 'Both commit, and nobody is left on call', why: 'Right. Each snapshot still shows two doctors and the writes hit different rows, so nothing conflicts: this is write skew.' },
      { text: 'Bob sees one doctor, because snapshots refresh before every write', why: 'A Repeatable Read snapshot is fixed for the whole transaction; it is never refreshed before a write.' },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Anomalies',
      title: 'Three ways a read can lie',
      body: [
        `Run two transactions at once with no guardrails and a read can return something that was never really true. There are three classic ways this bites.`,
        `A <span class="term">dirty read</span> sees another transaction's uncommitted write — which may roll back. A <span class="term">non-repeatable read</span> reads the same row twice in one transaction and gets two different committed values. A <span class="term">phantom</span> runs the same range query twice and the second run gains rows that appeared in between.`,
      ],
      callout: { kind: 'warn', text: 'Dirty read · non-repeatable read · phantom. Isolation levels are defined entirely by which of these three they promise to prevent.' },
      aside: [
        { kind: 'practice', text: `The SQL standard defines the levels by exactly these phenomena. It's phenomena-based, not implementation-based — which is why "Repeatable Read" means different things in the standard, in PostgreSQL, and in MySQL InnoDB.` },
        { kind: 'gotcha', text: `These three aren't the whole story: <em>write skew</em> and <em>lost update</em> aren't in the classic list, and snapshot-based engines can still allow them — which is why they later needed separate study beyond the SQL-92 anomalies.` },
      ],
      metrics: { anomalies: 3, txns: 9000, throughput: 120, latency: 4 },
      beats: [
        { say: 'Dirty read. T1 changes the balance from 100 to 250 but has not committed.', show: ['Dirty read', '#d1'], para: 1,
          fx: [{ pulse: '#d1' }, { tag: ['#d1', 'uncommitted'], tone: 'warn' }] },
        { say: 'T2 reads the row and sees 250, a value nobody has committed.', show: ['#d1', '#d2'], para: 1,
          fx: [{ fly: ['#d1', '#d2'], kind: 'bad', label: '250' }] },
        { say: 'T1 rolls back. The 250 that T2 read never really existed.', show: ['#d2', '#d3', 'reads uncommitted'], para: 1,
          fx: [{ pulse: '#d3', tone: 'warn' }, { tag: ['#d2', 'never existed'], tone: 'bad', below: true }] },
        { say: 'Non-repeatable read. T2 reads the row: 100. T1 then sets it to 250 and commits.', show: ['Non-repeatable', '#n1', '#n2'], para: 1,
          fx: [{ sweep: ['#n1', '#n2'], each: 600 }] },
        { say: 'T2 reads the same row again in the same transaction and now gets 250.', show: ['#n1', '#n2', '#n3', 'row changes mid-txn'], para: 1,
          fx: [{ fly: ['#n2', '#n3'], kind: 'write', label: '250' }, { tag: ['#n3', '100 ≠ 250'], tone: 'bad', below: true }] },
        { say: 'Phantom. T2 counts a range: 3 rows. T1 inserts a row and commits. The same count now returns 4.', show: ['Phantom', '#p1', '#p2', '#p3', 'range gains rows'], para: 1,
          fx: [{ sweep: ['#p1', '#p2', '#p3'], each: 600 }, { tag: ['#p3', '+1 phantom'], tone: 'bad', below: true }] },
      ],
      scene: { view: 'anomalies', note: 'Three transactions, three ways a read goes wrong.' },
    },
    { // 1 — TECHNIQUE
      chapter: 'technique', short: 'Read Committed',
      title: 'Read Committed: only committed data',
      body: [
        `The first rung up. Every read returns only data that has already <b>committed</b> — an in-flight write from another transaction is invisible until it commits. Dirty reads are gone.`,
        `But each statement reads the <em>latest</em> committed value independently, so reading the same row twice can still see two values, and a range can still grow. Non-repeatable reads and phantoms remain possible. This is the default in many databases, including PostgreSQL.`,
      ],
      callout: { kind: 'insight', text: 'Read Committed is a per-statement snapshot: no dirty reads, but no stability across statements within the transaction.' },
      aside: [
        { kind: 'practice', text: `Read Committed is the default in PostgreSQL, Oracle, and SQL Server — but MySQL InnoDB defaults to Repeatable Read instead, so the same application code can behave differently when you port it.` },
        { kind: 'gotcha', text: `A plain <code>SELECT</code> here reads a value that another transaction can change before your later <code>UPDATE</code> runs. To decide-then-write safely, lock the row first with <code>SELECT ... FOR UPDATE</code>.` },
      ],
      changes: ['+ dirty reads blocked', '~ reads see only committed data', '− non-repeatable & phantoms remain'],
      metrics: { anomalies: 2, txns: 9000, throughput: 112, latency: 5 },
      beats: [
        { say: 'T1 changes the balance from 100 to 250. It has not committed yet.', show: ['T1 (writer)', 'WRITE'], para: 0,
          fx: [{ pulse: 'WRITE' }, { tag: ['WRITE', 'uncommitted'], tone: 'warn' }] },
        { say: 'T2 reads now. The uncommitted 250 is invisible, so it gets the last committed value: 100.', show: ['T2 (reader)', '#r1', 'WRITE', '✓ dirty read blocked'], para: 0,
          fx: [{ tag: ['#r1', '= 100'], tone: 'good', below: true }, { pulse: '✓ dirty read blocked', tone: 'good' }] },
        { say: 'T1 commits. 250 is now the committed value.', show: ['WRITE', 'COMMIT'], para: 0,
          fx: [{ fly: ['WRITE', 'COMMIT'], kind: 'write', label: '250' }, { tag: ['COMMIT', 'committed'], tone: 'good' }] },
        { say: 'T2 reads the same row again. Each statement sees the latest committed value, so this time it gets 250.', show: ['COMMIT', '#r2'], para: 1,
          fx: [{ fly: ['COMMIT', '#r2'], kind: 'read', label: '250' }] },
        { say: 'Two reads, two values, one transaction: non-repeatable reads are still possible, and so are phantoms.', show: ['#r1', '#r2', '✗ non-repeatable open', '✗ phantom open'], para: 1,
          fx: [{ tag: ['#r2', '100 ≠ 250'], tone: 'bad', below: true }, { pulse: ['✗ non-repeatable open', '✗ phantom open'], tone: 'bad' }] },
      ],
      scene: { view: 'readcommitted', note: 'Uncommitted writes stay hidden — no more dirty reads.' },
    },
    { // 2 — TECHNIQUE
      chapter: 'technique', short: 'Repeatable Read',
      title: 'Repeatable Read: one stable snapshot',
      body: [
        `Freeze a <span class="term">snapshot</span> at the transaction's first read and serve every later read from it. Re-read any row and you get the same value you saw before, no matter who committed in between. Non-repeatable reads are gone.`,
        `In the textbook definition phantoms can still slip in — a range query might see new rows — though snapshot-based engines (PostgreSQL's Repeatable Read, MVCC) prevent most of them in practice.`,
      ],
      callout: { kind: 'insight', text: 'Repeatable Read pins a single snapshot for the whole transaction. Rows you have seen never change under you.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's Repeatable Read is really Snapshot Isolation and blocks phantoms too, exceeding the standard; MySQL InnoDB reaches the same bar for locking reads with next-key locks that lock the gaps between index entries.` },
        { kind: 'gotcha', text: `Snapshot isolation still allows <em>write skew</em>: two transactions each read a shared invariant, both see it satisfied, and each writes a change that alone is fine but together breaks it. Only Serializable catches that.` },
      ],
      changes: ['+ non-repeatable reads blocked', '+ stable per-transaction snapshot', '− phantoms may remain'],
      metrics: { anomalies: 1, txns: 9000, throughput: 95, latency: 7 },
      beats: [
        { say: 'T1 changes the balance from 100 to 250. It has not committed yet.', show: ['T1 (writer)', 'WRITE'], para: 0,
          fx: [{ pulse: 'WRITE' }, { tag: ['WRITE', 'uncommitted'], tone: 'warn' }] },
        { say: 'T2’s first read freezes a snapshot. It sees 100; T1’s uncommitted write is not in it.', show: ['T2 (reader)', '#r1', 'FROZEN SNAPSHOT'], para: 0,
          fx: [{ pulse: '#r1' }, { tag: ['#r1', '= 100'], tone: 'good', below: true }] },
        { say: 'T1 commits 250.', show: ['WRITE', 'COMMIT'], para: 0,
          fx: [{ fly: ['WRITE', 'COMMIT'], kind: 'write', label: '250' }, { tag: ['COMMIT', 'committed'], tone: 'good' }] },
        { say: 'T2 reads again. The read is served from the same snapshot, so it still sees 100.', show: ['#r1', '#r2', 'FROZEN SNAPSHOT'], para: 0,
          fx: [{ fly: ['#r1', '#r2'], kind: 'read', label: '100' }, { tag: ['#r2', '= 100'], tone: 'good', below: true }] },
        { say: 'Same row, same value: non-repeatable reads are gone. In the textbook definition, phantoms can still slip in.', show: ['✓ non-repeatable blocked', '✗ phantom open', '#r1', '#r2'], para: 1,
          fx: [{ pulse: '✓ non-repeatable blocked', tone: 'good' }, { pulse: '✗ phantom open', tone: 'warn' }] },
      ],
      scene: { view: 'repeatable', note: 'One frozen snapshot — the same row reads the same twice.' },
    },
    { // 3 — SOLUTION
      chapter: 'solution', short: 'Serializable',
      title: 'Serializable: as if one at a time',
      body: [
        `The top rung. The database guarantees the concurrent schedule is <span class="term">equivalent</span> to <em>some</em> serial order — running the transactions one after another. Every anomaly, including phantoms, is impossible.`,
        `It is not free: the engine must detect conflicting schedules and <b>abort</b> one of the transactions to preserve the illusion, so applications must be ready to retry. Throughput is the lowest of the four levels.`,
      ],
      callout: { kind: 'tip', text: 'Serializable is the gold standard for correctness. Pay for it in aborts and retries, not in subtle data bugs.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL delivers this with Serializable Snapshot Isolation (SSI): it runs at snapshot speed and aborts a transaction only when it detects a dangerous cycle of read/write dependencies, raising a serialization failure (SQLSTATE&nbsp;<code>40001</code>).` },
        { kind: 'gotcha', text: `Because a Serializable transaction can fail at <code>COMMIT</code> with <code>40001</code>, the application <em>must</em> wrap it in a retry loop. Code that assumes a commit always succeeds will surface these as random errors under load.` },
      ],
      changes: ['+ phantoms blocked', '+ all anomalies impossible', '− conflicting txns abort & retry'],
      metrics: { anomalies: 0, txns: 9000, throughput: 61, latency: 14 },
      beats: [
        { say: 'T1 changes the balance to 250 and commits while T2 is still running.', show: ['WRITE', 'COMMIT'], para: 0,
          fx: [{ fly: ['WRITE', 'COMMIT'], kind: 'write', label: '250' }] },
        { say: 'T2 reads 100 before and after that commit, so there is no dirty or non-repeatable read.', show: ['#r1', '#r2', 'FROZEN SNAPSHOT'], para: 0,
          fx: [{ fly: ['#r1', '#r2'], kind: 'read', label: '100' }] },
        { say: 'Then T2 writes using the 100 it read. Run one after the other, neither serial order would produce this.', show: ['#r2', '#w2', 'COMMIT'], para: 0,
          fx: [{ fly: ['#r2', '#w2'], kind: 'write', label: '100' }, { tag: ['#w2', 'conflict'], tone: 'bad' }] },
        { say: 'The engine detects the conflict and aborts T2. The application retries it.', show: ['#w2', 'schedule ≡ some serial order'], para: 1,
          fx: [{ cross: '#w2' }, { tag: ['#w2', 'abort · retry'], tone: 'bad' }] },
        { say: 'Every anomaly is impossible, phantoms included. The price: aborts, retries and the lowest throughput.', show: ['✓ dirty read blocked', '✓ non-repeatable blocked', '✓ phantom blocked', 'Serializable'], para: 1,
          fx: [{ sweep: ['✓ dirty read blocked', '✓ non-repeatable blocked', '✓ phantom blocked'], each: 400 }] },
      ],
      scene: { view: 'serializable', note: 'Concurrent, but equivalent to a single-file order.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'The ladder',
      title: 'A ladder of four rungs',
      body: [
        `Line the levels up and the pattern is clear. <b>Read Uncommitted</b> forbids nothing, <b>Read Committed</b> forbids dirty reads, <b>Repeatable Read</b> adds non-repeatable reads, and <b>Serializable</b> forbids phantoms too.`,
        `Each rung you climb removes one more anomaly — and costs concurrency, because the engine holds more state, keeps snapshots longer, or aborts more often. Higher is safer and slower.`,
      ],
      callout: { kind: 'insight', text: 'The four levels are a total order: each forbids a strict superset of the anomalies below it. Safety up, concurrency down.' },
      aside: [
        { kind: 'practice', text: `The bottom rung is often absent in practice: ask PostgreSQL for Read Uncommitted and it silently gives you Read Committed — it never actually exposes dirty reads. SQL Server and MySQL do permit genuine Read Uncommitted.` },
        { kind: 'gotcha', text: `At the top the cost often isn't slower reads but <em>more aborts</em>: Serializable throughput drops because conflicting transactions retry, not because queries sit waiting on locks.` },
      ],
      metrics: { anomalies: 0, txns: 9000, throughput: 61, latency: 14 },
      beats: [
        { say: 'Bottom rung: Read Uncommitted forbids nothing. All three anomalies can happen.', show: ['R. Uncommitted', '#m00', '#m01', '#m02', 'dirty', 'non-rep', 'phantom'], para: 0,
          fx: [{ pulse: ['#m00', '#m01', '#m02'], tone: 'bad' }] },
        { say: 'One rung up, Read Committed forbids dirty reads.', show: ['R. Committed', '#m10', '#m11', '#m12'], para: 0,
          fx: [{ pulse: '#m10', tone: 'good' }] },
        { say: 'Repeatable Read also forbids non-repeatable reads.', show: ['Repeatable Read', '#m20', '#m21', '#m22'], para: 0,
          fx: [{ pulse: '#m21', tone: 'good' }] },
        { say: 'Serializable forbids phantoms too. Nothing gets through.', show: ['Serializable', '#m30', '#m31', '#m32'], para: 0,
          fx: [{ pulse: '#m32', tone: 'good' }, { sweep: ['#m30', '#m31', '#m32'], each: 300 }] },
        { say: 'Each rung forbids everything the one below does, plus one more. Climbing costs concurrency.', show: ['R. Uncommitted', 'R. Committed', 'Repeatable Read', 'Serializable', 'more isolation → less concurrency'], para: 1,
          fx: [{ sweep: ['R. Uncommitted', 'R. Committed', 'Repeatable Read', 'Serializable'], each: 350 }, { pulse: 'more isolation → less concurrency', tone: 'warn' }] },
      ],
      scene: { view: 'ladder', note: 'Climb the ladder: each rung forbids one more anomaly.' },
    },
    { // 5 — IN NUMBERS
      chapter: 'numbers', short: 'In numbers',
      title: 'How often does the row move under you?',
      body: [
        `Suppose other transactions commit changes to a row at an average rate <b>λ</b> per second, at random moments. If you read it twice, <b>Δt</b> apart, the chance at least one commit lands in between is <b>P&nbsp;=&nbsp;1&nbsp;−&nbsp;e<sup>−λ·Δt</sup></b>. For small values that is roughly λ·Δt: a hot row read in a long transaction changes under you almost every time.`,
        `Whether that change <em>matters</em> is the isolation level’s job. Under Read Committed every one of those changes is a non-repeatable read; a snapshot hides them, and only Serializable also stops the write skew a snapshot still allows. Push the gap from milliseconds to seconds, then switch levels.`,
      ],
      callout: { kind: 'insight', text: 'Exposure ≈ update rate × transaction length. Short transactions shrink the window; the isolation level decides what happens to whatever still falls into it.' },
      calc: {
        title: 'Two reads of one row, Δt apart',
        intro: `Updates to the row are modelled as random arrivals (a Poisson process) at the rate you choose. Phantom and write-skew rows follow the textbook definitions used in this lesson.`,
        inputs: [
          { id: 'rate', label: 'Committed updates to the row (λ)', min: 0.01, max: 1000, value: 2, log: true, step: 0.01, unit: '/s' },
          { id: 'gap', label: 'Gap between the two reads (Δt)', min: 1, max: 60000, value: 200, log: true, step: 1, fmt: fmt.time },
          { id: 'lvl', label: 'Isolation level', value: 'rc', options: [
            { label: 'Read Committed', value: 'rc' }, { label: 'Repeatable Read', value: 'rr' },
            { label: 'Snapshot', value: 'si' }, { label: 'Serializable', value: 'ser' } ] },
        ],
        outputs: [
          { label: 'Row changes between the reads', value: v => pChange(v.rate, v.gap), fmt: pct, tone: v => pChange(v.rate, v.gap) > 0.1 ? 'bad' : 'warn', hint: 'P = 1 − e^(−λ·Δt)' },
          { label: 'Non-repeatable read', value: v => v.lvl === 'rc' ? `${pct(pChange(v.rate, v.gap))} of txns` : 'prevented', tone: v => v.lvl === 'rc' ? 'bad' : 'good', hint: 'second read differs' },
          { label: 'Phantom', value: v => v.lvl === 'rc' || v.lvl === 'rr' ? 'possible' : 'prevented', tone: v => v.lvl === 'rc' || v.lvl === 'rr' ? 'bad' : 'good', hint: 'a range gains rows' },
          { label: 'Write skew', value: v => v.lvl === 'ser' ? 'prevented' : 'possible', tone: v => v.lvl === 'ser' ? 'good' : 'bad', hint: 'act on a stale premise' },
        ],
        bars: {
          title: 'Chance the row changes between reads, by gap (at this update rate)',
          fmt: pct,
          items: v => [[1, '1 ms'], [10, '10 ms'], [100, '100 ms'], [1000, '1 s'], [10000, '10 s'], [60000, '1 min']].map(([g, label]) => ({
            label, value: pChange(v.rate, g), tone: pChange(v.rate, g) > 0.5 ? 'bad' : pChange(v.rate, g) > 0.05 ? 'warn' : 'good',
          })),
        },
        note: v => {
          const p = pct(pChange(v.rate, v.gap)), gap = fmt.time(v.gap);
          if (v.lvl === 'rc') return `With the row changing <b>${fmt.dec(v.rate, 2)}</b> times a second and reads <b>${gap}</b> apart, about <b>${p}</b> of transactions see a different value the second time. Under <b>Read Committed</b> each one is a non-repeatable read.`;
          if (v.lvl === 'ser') return `The row still changes between the reads <b>${p}</b> of the time, but <b>Serializable</b> reads from one snapshot and aborts any transaction whose reads and writes could not fit a serial order, so nothing stale is acted on. The cost is retries.`;
          return `The row still changes between the reads <b>${p}</b> of the time, but <b>${v.lvl === 'rr' ? 'Repeatable Read' : 'Snapshot isolation'}</b> serves both reads from one snapshot, so they agree. A decision written from that snapshot can still be stale: write skew remains possible.`;
        },
      },
      beats: [
        { say: 'T2 reads the balance: 100.', show: ['T2 (reader)', '#r1', 'sees 100'], para: 0,
          fx: [{ pulse: '#r1' }, { tag: ['#r1', 'read 1'], tone: 'info', below: true }] },
        { say: 'Between its two reads is a gap Δt. A commit landing in that gap, at rate λ, changes the value.', show: ['#r1', '#r2', 'WRITE', 'COMMIT'], para: 0,
          fx: [{ fly: ['WRITE', 'COMMIT'], kind: 'write', label: '250' }, { tag: ['COMMIT', 'lands in Δt'], tone: 'warn' }] },
        { say: 'Under Read Committed the second read sees it. That happens with probability 1 − e^(−λ·Δt): try the sliders below.', show: ['COMMIT', '#r2', 'sees 250', '✗ non-repeatable open'], para: 1,
          fx: [{ fly: ['COMMIT', '#r2'], kind: 'read', label: '250' }, { pulse: '✗ non-repeatable open', tone: 'bad' }] },
      ],
      metrics: { anomalies: 0, txns: 9000, throughput: 61, latency: 14 },
      scene: { view: 'readcommitted', note: 'A commit that lands between two reads changes the second one.' },
    },
    { // 6 — MISCONCEPTION
      chapter: 'myth', short: 'Misconception',
      title: '“Snapshot isolation makes read-then-write safe”',
      myth: {
        wrong: 'Under snapshot isolation every read is consistent, so a transaction that reads, checks a rule and then writes cannot break that rule.',
        right: 'Snapshot isolation only stops two transactions from writing the same row. If they read overlapping data and write different rows, both commit, and the rule each one checked can end up broken: write skew.',
        why: 'Each transaction validates against its own snapshot, which cannot show the other’s uncommitted write. The engine only compares write sets at commit; read-write dependencies are invisible to it unless you run Serializable or lock what you read.',
      },
      body: [
        `The classic case: at least one doctor must stay on call. Alice and Bob both open a transaction, both count two doctors on call, and each takes themselves off. Their writes touch different rows, so snapshot isolation sees no conflict. Both commit, and nobody is on call.`,
        `A stable snapshot guarantees your reads agree with each other, not that they are still true when you write. To make read-then-write safe, use <code>SERIALIZABLE</code> (and retry on <code>40001</code>), or lock the rows the decision depends on with <code>SELECT ... FOR UPDATE</code>.`,
      ],
      callout: { kind: 'warn', text: 'Snapshot isolation checks write–write conflicts only. Any invariant that spans rows (“at least one”, “no overlap”, “sum ≤ limit”) needs Serializable or explicit locks.' },
      beats: [
        { say: 'T2 reads from its snapshot, and the value is perfectly stable: 100 both times.', show: ['#r1', '#r2', 'FROZEN SNAPSHOT'], para: 0,
          fx: [{ fly: ['#r1', '#r2'], kind: 'read', label: '100' }] },
        { say: 'Then T2 decides and writes based on that 100. The myth says a stable read makes this safe.', show: ['#r2', '#w2'], para: 0,
          fx: [{ fly: ['#r2', '#w2'], kind: 'write', label: 'decide' }, { tag: ['#w2', 'premise: 100'], tone: 'warn' }] },
        { say: 'But T1 already committed a change. If it touched a different row, snapshot isolation sees no write conflict and lets both commit: write skew.', show: ['COMMIT', '#w2', 'FROZEN SNAPSHOT'], para: 0,
          fx: [{ cross: 'FROZEN SNAPSHOT' }, { tag: ['#w2', 'commits on stale data'], tone: 'bad', below: true }] },
        { say: 'Serializable tracks the read-write dependency and aborts one transaction, which the application retries.', show: ['#w2', 'schedule ≡ some serial order'], para: 1,
          fx: [{ cross: '#w2' }, { tag: ['#w2', 'abort · retry'], tone: 'good' }] },
      ],
      metrics: { anomalies: 0, txns: 9000, throughput: 61, latency: 14 },
      scene: { view: 'serializable', note: 'A stable snapshot is not a current one: decisions based on it can be stale.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Pick the weakest level that is safe',
      body: [
        `Isolation is a dial, not a switch. Choose the <em>lowest</em> level that forbids the anomalies your application genuinely cannot tolerate, and keep the concurrency the higher rungs would throw away.`,
        `A reporting dashboard may be fine on Read Committed; a money transfer wants Serializable. Most workloads live comfortably at Repeatable Read. The next lessons show how MVCC and locking actually deliver these guarantees.`,
      ],
      callout: { kind: 'tip', text: 'Match the level to the cost of being wrong. Weakest-that-is-safe keeps both correctness and throughput.' },
      aside: [
        { kind: 'practice', text: `Set it per transaction: <code>SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;</code> on the money path and leave reporting at the default. PostgreSQL also takes a session-wide <code>default_transaction_isolation</code>.` },
        { kind: 'tryit', text: `In <code>psql</code> run <code>SHOW transaction_isolation;</code> to see the level your current session is actually using — it's easy to assume you're higher than you are.` },
      ],
      metrics: { anomalies: 0, txns: 9000, throughput: 61, latency: 14 },
      beats: [
        { say: 'Isolation is a dial. Safety climbs from left to right, and throughput falls.', show: ['R. Uncommitted', 'R. Committed', 'Repeatable Read', 'Serializable', 'safety climbs'], para: 0,
          fx: [{ sweep: ['R. Uncommitted', 'R. Committed', 'Repeatable Read', 'Serializable'], each: 350 }] },
        { say: 'Choose the lowest level that still forbids the anomalies your application cannot tolerate.', show: ['pick the weakest level'], para: 0,
          fx: [{ pulse: 'pick the weakest level', tone: 'good' }] },
        { say: 'A reporting dashboard may be fine on Read Committed.', show: ['R. Committed'], para: 1,
          fx: [{ tag: ['R. Committed', 'dashboard'], tone: 'info' }] },
        { say: 'A money transfer wants Serializable.', show: ['Serializable'], para: 1,
          fx: [{ tag: ['Serializable', 'money transfer'], tone: 'info' }] },
        { say: 'Most workloads live comfortably at Repeatable Read.', show: ['Repeatable Read'], para: 1,
          fx: [{ pulse: 'Repeatable Read', tone: 'good' }, { tag: ['Repeatable Read', 'most workloads'], tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'The right rung is the lowest one your data can survive.' },
    },
  ],
};
