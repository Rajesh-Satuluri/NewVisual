/* content/why-databases.js — the "Why Databases?" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/why-databases-scene.js. Rendered through the shared course shell. */

export const whyDatabasesLesson = {
  id: 'why-databases',
  title: 'Why Databases?',
  group: 'Foundations',
  summary: 'The moment data is shared by more than one person and has to be trusted, a shared file or spreadsheet quietly falls apart — and a database is what you reach for instead.',
  minutes: 7,
  level: 'beginner',
  metrics: ['clients', 'rows', 'latency', 'integrity'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why a shared spreadsheet breaks once several people edit it', step: 0 },
    { text: 'Persistence: data that survives crashes and restarts', step: 1 },
    { text: 'Concurrency: many writers at once, with no lost updates', step: 2 },
    { text: 'Querying: ask precise questions fast instead of scrolling', step: 3 },
    { text: 'Integrity: constraints keep every row valid', step: 4 },
  ],

  check: {
    q: `Two clerks both run <code>UPDATE accounts SET balance = balance + 10 WHERE id = 1</code> at the same moment on a balance of 100. What does the database end up storing?`,
    answer: 3,
    options: [
      { text: `110, because both updates read 100 and the last save wins`, why: `That is the spreadsheet’s lost update. A database serialises the conflicting changes so neither one is silently discarded.` },
      { text: `110, because the database rejects the second update as a conflict`, why: `Nothing is rejected here: the second update is made to wait, not thrown away, and then it applies normally.` },
      { text: `A half-applied value until both transactions have committed`, why: `Readers never see a half-finished update. Each one sees a consistent snapshot while the writers work.` },
      { text: `120: the second waits for the first, then applies on top`, why: `Right. The two updates serialise on a row lock: the second blocks until the first commits, then adds its 10 to 110.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Shared sheet',
      title: 'The spreadsheet that outgrew itself',
      body: [
        `It starts innocently: one shared spreadsheet, a few columns, a handful of rows. Then four people open it at once. Two of them edit the same cell, hit save, and one change silently <em>vanishes</em> — a <span class="term">lost update</span>.`,
        `There is no record of who changed what, no way to undo last Tuesday, and once it crosses a few thousand rows every scroll and formula starts to crawl. A file was never built to be <b>shared</b>, <b>trusted</b>, or <b>large</b> all at once.`,
      ],
      callout: { kind: 'warn', text: 'A shared file gives you no safe concurrency, no history, no validation and no fast lookup. Past a certain point, every one of those gaps turns into a bug.' },
      aside: [
        { kind: 'gotcha', text: `Microsoft deprecated Excel's old <b>Shared Workbook</b> feature for exactly this reason — simultaneous edits corrupt or lose data. Its replacement, co-authoring, pushes the file onto a server that serialises the edits — quietly becoming a tiny database.` },
        { kind: 'practice', text: `A <span class="term">lost update</span> is a race: two clients both read <code>100</code>, each add <code>10</code>, each write back <code>110</code> — the correct <code>120</code> is gone. A database closes the race with a row lock or an atomic <code>UPDATE accounts SET balance = balance + 10</code>.` },
      ],
      metrics: { clients: 4, rows: 2000, latency: 400, integrity: 60 },
      scene: { view: 'sheet', note: 'Four people, one shared sheet, and no one coordinating the writes.' },
    },
    { // 1 — PERSISTENCE
      chapter: 'technique', short: 'Persistence',
      title: 'Data that survives the power going out',
      body: [
        `The first promise a database makes is <span class="term">persistence</span>: what you commit is written to durable storage and stays there. Close the app, reboot the machine, pull the plug mid-write — the committed data is still there when you come back.`,
        `No more “I hope someone has a recent copy.” There is <b>one</b> authoritative store, and it is designed from the ground up to not lose what it promised to keep.`,
      ],
      callout: { kind: 'insight', text: 'Durability means a committed write is a promise the database will honour even across a crash. That single guarantee is why ledgers, orders and accounts live in databases.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL makes a commit durable by flushing a <span class="term">write-ahead log</span> record with <code>fsync</code> before it returns success. The table pages can be written lazily afterwards, because the log alone is enough to replay the change after a crash.` },
        { kind: 'gotcha', text: `"Durable" is a knob you can weaken. Postgres <code>synchronous_commit = off</code> and MySQL/InnoDB <code>innodb_flush_log_at_trx_commit = 2</code> both return <em>before</em> the log is safely on disk — faster, but a crash can lose the last fraction of a second of commits.` },
      ],
      changes: ['+ one durable store', '~ committed data survives crashes', '- no more scattered copies'],
      metrics: { clients: 4, rows: 2400, latency: 180, integrity: 80 },
      scene: { view: 'persist', dbmsSub: 'durable store', note: 'Apps commit once, to one store that is built to never lose it.' },
    },
    { // 2 — CONCURRENCY
      chapter: 'technique', short: 'Concurrency',
      title: 'Many writers, zero lost updates',
      body: [
        `Now let everyone write at the same time. A database serialises conflicting changes with <b>locks</b> and <b>versions</b>, so two people editing the same record no longer clobber each other — each change is applied in a well-defined order and none disappears.`,
        `Readers see a <span class="term">consistent</span> snapshot while writers work, so nobody ever reads a half-finished update. This is the exact failure that broke the spreadsheet, solved.`,
      ],
      callout: { kind: 'insight', text: 'Concurrency control turns “whoever saved last wins” into “every change is accounted for.” It is the reason a database can back a busy website.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL and MySQL's <code>InnoDB</code> both use <span class="term">MVCC</span>, so readers see a consistent snapshot without blocking writers. Two transactions updating the <em>same</em> row still serialise on a row lock — so neither update is silently lost.` },
        { kind: 'tryit', text: `Watch a lost update get prevented: in two <code>psql</code> sessions <code>BEGIN</code>, then run <code>UPDATE accounts SET balance = balance + 10 WHERE id = 1;</code> in both. The second blocks until the first commits, then applies on top — the total is correct.` },
      ],
      changes: ['+ concurrent writers', '~ changes serialised safely', '+ consistent reads'],
      metrics: { clients: 24, rows: 2400, latency: 120, integrity: 90 },
      scene: { view: 'concurrent', dbmsSub: 'one writer', note: 'Two dozen clients, interleaved into one coherent store — no lost updates.' },
    },
    { // 3 — QUERYING
      chapter: 'technique', short: 'Querying',
      title: 'Ask a question, get an answer — fast',
      body: [
        `With a file you can only really do one thing: read the whole thing and sift. A database lets you <em>describe</em> what you want — <code>orders WHERE total &gt; 100 AND status = 'paid'</code> — and it finds those rows using an <span class="term">index</span> instead of scanning everything.`,
        `The difference is not small. A lookup that was linear in the size of the data becomes near-instant, even as the table grows into the millions.`,
      ],
      callout: { kind: 'tip', text: 'A query language + indexes means answers scale with the size of the result, not the size of the data. Scrolling does not.' },
      aside: [
        { kind: 'practice', text: `A B-tree index turns a lookup from an O(n) full scan into roughly O(log n) seeks. On a million-row table that is the difference between reading every page and following three or four pointers down the tree.` },
        { kind: 'tryit', text: `Run <code>EXPLAIN SELECT * FROM orders WHERE total &gt; 100;</code> before and after <code>CREATE INDEX ON orders(total);</code> — the plan flips from <code>Seq Scan</code> to <code>Index Scan</code>.` },
      ],
      changes: ['+ query language', '+ indexes', '~ lookups go from scan to seek'],
      metrics: { clients: 24, rows: 48000, latency: 18, integrity: 92 },
      scene: { view: 'query', dbmsSub: 'indexed', note: 'Describe the rows you want; the index jumps straight to them.' },
    },
    { // 4 — INTEGRITY
      chapter: 'technique', short: 'Integrity',
      title: 'Bad data never gets in',
      body: [
        `A spreadsheet will happily accept “banana” in the price column. A database won't. You declare the rules once — this column is a number, this one can't be empty, this id must be unique — and the database <b>rejects</b> anything that breaks them, every time, no matter which app is writing.`,
        `That turns “we <em>hope</em> the data is clean” into “the data <em>cannot</em> be dirty.” Integrity stops being a convention and becomes a guarantee.`,
      ],
      callout: { kind: 'insight', text: 'Constraints live with the data, not in the app. So the rule holds even when a new script, a migration or a 2 a.m. hotfix forgets about it.' },
      aside: [
        { kind: 'practice', text: `Constraints are declared once in DDL and enforced on every write: <code>price NUMERIC NOT NULL CHECK (price &gt;= 0)</code>, <code>email TEXT UNIQUE</code>, and a <code>FOREIGN KEY</code> that refuses to point at a row that does not exist.` },
        { kind: 'gotcha', text: `Enforcement is not uniform across engines. MySQL parsed but silently <em>ignored</em> <code>CHECK</code> constraints until version 8.0.16 — before that a row violating a CHECK was accepted without complaint, so the guarantee you thought you had did not exist.` },
      ],
      changes: ['+ typed columns', '+ required & unique rules', '~ invalid writes bounced'],
      metrics: { clients: 24, rows: 48000, latency: 18, integrity: 100 },
      scene: { view: 'integrity', dbmsSub: 'rules enforced', note: 'A write that breaks a rule is refused at the door.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'When you need one',
      title: 'When a file is fine — and when it isn\'t',
      body: [
        `A file or a sheet is perfectly good for something small, private and disposable. You reach for a <span class="term">database</span> the moment data is <b>shared</b> by several writers, has to <b>persist</b> reliably, must stay <b>correct</b> under rules, and needs to be <b>queried</b> quickly.`,
        `Those four needs — persistent, concurrent, correct, queryable — are exactly what the rest of this course builds, one mechanism at a time.`,
      ],
      callout: { kind: 'insight', text: 'Persistent · Concurrent · Correct · Queryable. If your data needs even two of these, you have outgrown the spreadsheet.' },
      aside: [
        { kind: 'practice', text: `The line is not "file vs database." <code>SQLite</code> is a single ordinary file yet still gives transactions, SQL and constraints — which is why it ships inside nearly every phone, browser and app. What a spreadsheet lacks is the <em>coordination</em>, not the file.` },
        { kind: 'gotcha', text: `Reaching for a database too early costs too: a server like Postgres needs provisioning, connection management and backups. For small, single-writer, local data an embedded store like <code>SQLite</code> — or even a flat file — can be the right call.` },
      ],
      metrics: { clients: 24, rows: 48000, latency: 18, integrity: 100 },
      scene: { view: 'recap', dbmsSub: 'the contract', note: 'Four needs a file can\'t meet, and the one thing that meets all four.' },
    },
  ],
};
