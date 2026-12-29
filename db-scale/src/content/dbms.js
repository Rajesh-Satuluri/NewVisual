/* content/dbms.js — the "What is a DBMS?" lesson, as DATA.
   Same shape as content/lsm.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/dbms-scene.js. Rendered through the shared course shell. */

export const dbmsLesson = {
  id: 'what-is-dbms',
  title: 'What is a DBMS?',
  group: 'Foundations',
  summary: 'Why a database management system exists at all — the layer that sits between your apps and your bytes, and everything it takes off your hands.',
  minutes: 8,
  level: 'beginner',
  metrics: ['clients', 'tables', 'rows', 'queries'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why raw files break down as soon as data is shared', step: 0 },
    { text: 'The DBMS as a single manager between apps and data', step: 1 },
    { text: 'The engines inside: query, transactions, storage, buffering', step: 2 },
    { text: 'Many clients, one consistent source of truth', step: 3 },
    { text: 'Data independence: logical schema vs physical bytes', step: 4 },
  ],

  check: {
    q: `Overnight, the DBA adds an index to <code>users</code> and moves its files to a faster disk. What must the apps that query <code>users(id, name, email)</code> change?`,
    answer: 2,
    options: [
      { text: `Their file paths, so they can find the moved data`, why: `Apps never open the data files. Only the DBMS reads and writes the bytes, so where the files live is its business, not theirs.` },
      { text: `Their queries, so they tell the DBMS to use the index`, why: `Apps describe what they want; the query engine plans how to get it and picks up the new index on its own.` },
      { text: `Nothing: they only ever name the logical schema`, why: `Right. That is data independence: the schema the apps see is decoupled from the physical layout, so the DBMS can re-arrange bytes freely.` },
      { text: `Their record layouts, because the byte offsets moved`, why: `Hard-coded byte offsets are the pre-DBMS world of per-application files. Behind a DBMS, apps never see how a row is encoded.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Raw files',
      title: 'Every app wrestling raw files',
      body: [
        `Picture a small shop. The web app, the billing script and the nightly report each open the <em>same</em> data files directly — each with its own idea of the format, each reading and writing whenever it likes.`,
        `Nothing coordinates them. Two writers clobber each other, a crash leaves a half-written record, the same customer is stored three different ways, and there is no way to ask a question more interesting than “read the whole file.” Raw files simply do not <span class="term">share</span>.`,
      ],
      callout: { kind: 'warn', text: 'Flat files give you no concurrency, no integrity, no crash safety and no query language. Every app has to reinvent all four — badly.' },
      aside: [
        { kind: 'gotcha', text: `There is no portable way for three programs to lock a file: <code>flock</code>, POSIX <code>fcntl</code> locks and Windows locks all differ and are only <em>advisory</em>, so a writer that never checks the lock simply clobbers the data anyway.` },
        { kind: 'practice', text: `Early business systems really did work this way — the pre-database world of per-application <span class="term">ISAM</span> files and COBOL record layouts, where every program hard-coded the byte offset of each field, so any format change broke them all at once.` },
      ],
      metrics: { clients: 3, tables: 0, rows: 0, queries: 0 },
      scene: { view: 'files', apps: 3, note: 'Three programs, one pile of files, zero coordination.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'One manager',
      title: 'Put one manager in the middle',
      body: [
        `A <span class="term">DBMS</span> — database management system — is a dedicated program that sits between every app and the data. Apps no longer touch files; they send <b>requests</b> to the DBMS, and it is the only thing that ever reads or writes the bytes.`,
        `One gatekeeper means one place to enforce the rules: who may write, what counts as valid, and what happens on a crash. The apps get simpler and the data gets safer at the same time.`,
      ],
      callout: { kind: 'insight', text: 'A DBMS is the single process that owns the data. Apps ask; the DBMS decides and performs. That indirection is the whole idea.' },
      aside: [
        { kind: 'practice', text: `This is the classic <b>client/server</b> model: PostgreSQL and MySQL run as a daemon (<code>postgres</code>, <code>mysqld</code>) that every app connects to over a socket. The opposite is <b>embedded</b> — <code>SQLite</code> is a library linked straight into your process, with no separate server at all.` },
        { kind: 'gotcha', text: `"One process owns the data" is literal: two <code>postgres</code> instances pointed at the same data directory will corrupt it, which is why Postgres writes a <code>postmaster.pid</code> lock file in the data dir and refuses a second start.` },
      ],
      changes: ['+ DBMS owns all reads & writes', '~ apps send requests, not file I/O', '+ one shared store'],
      metrics: { clients: 3, tables: 1, rows: 24, queries: 1 },
      scene: { view: 'layer', apps: 3, dbmsSub: 'one manager', flow: 'query', note: 'Apps → DBMS → one store. The DBMS is the only writer.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Inside',
      title: 'Four engines inside the box',
      body: [
        `That “manager” is really a stack of cooperating engines. The <b>query engine</b> parses your request and plans the fastest way to answer it. The <b>transaction manager</b> makes a group of changes all-or-nothing. The <b>storage engine</b> lays records out on disk, and the <b>buffer pool</b> keeps hot pages in RAM so most reads never touch the disk.`,
        `The rest of this course is a tour of these boxes — this lesson is the map.`,
      ],
      callout: { kind: 'tip', text: 'Query engine → plans. Transaction manager → protects. Storage engine → persists. Buffer pool → caches. Together they are “the database.”' },
      aside: [
        { kind: 'practice', text: `These map to real Postgres subsystems you can name: the parser and planner in each backend, the MVCC/transaction layer, the <code>heap</code> and its access methods for storage, and <code>shared_buffers</code> as the buffer pool. Each later lesson opens one of these boxes.` },
        { kind: 'tryit', text: `Watch the query engine's work directly: <code>EXPLAIN ANALYZE SELECT ...</code> prints the plan the optimizer chose plus the actual time and row count at each step of the executor.` },
      ],
      changes: ['+ query engine', '+ transaction manager', '+ storage engine', '+ buffer pool'],
      metrics: { clients: 3, tables: 3, rows: 142, queries: 8 },
      scene: { view: 'internals', apps: 3, note: 'One request flows through four engines and down to disk.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Concurrency',
      title: 'Many clients, one source of truth',
      body: [
        `Now point a dozen clients at it at once — web requests, a mobile app, a background job. The DBMS interleaves their reads and writes so each one sees a <span class="term">consistent</span> view, as if it had the database to itself.`,
        `Locks and versions keep them from corrupting each other; the transaction manager makes sure a crash mid-way never leaves a half-finished change behind. This is the job raw files could never do.`,
      ],
      callout: { kind: 'insight', text: 'Concurrency control + transactions = many writers, no corruption, one agreed-upon truth. It is the reason databases exist.' },
      aside: [
        { kind: 'practice', text: `The DBMS multiplexes clients with a process or thread model: Postgres forks one backend <em>process</em> per connection, while MySQL/InnoDB uses one <em>thread</em> per connection — which is why Postgres leans on a pooler like <code>PgBouncer</code> once there are thousands of clients.` },
        { kind: 'gotcha', text: `"Consistent view" depends on the isolation level you ask for. The default on PostgreSQL and many engines is <code>READ COMMITTED</code>, which still permits non-repeatable reads; you must request <code>REPEATABLE READ</code> or <code>SERIALIZABLE</code> for stronger guarantees.` },
      ],
      changes: ['+ concurrent clients', '~ interleaved safely', '+ consistent reads'],
      metrics: { clients: 12, tables: 3, rows: 142, queries: 240 },
      scene: { view: 'concurrency', apps: 5, pulse: 'dbms', flow: 'query', note: 'Twelve clients, interleaved into one consistent store.' },
    },
    { // 4 — CONCEPT
      chapter: 'technique', short: 'Independence',
      title: 'You describe data; it stores bytes',
      body: [
        `Apps talk to the DBMS in terms of a <span class="term">schema</span> — tables, columns, rows: <code>users(id, name, email)</code>. They never say <em>where</em> a row lives or <em>how</em> it is encoded.`,
        `Underneath, the DBMS is free to change the page layout, add an index, or move files to a new disk — and not one line of app code changes. That separation of the <b>logical</b> model from the <b>physical</b> storage is called <span class="term">data independence</span>.`,
      ],
      callout: { kind: 'tip', text: 'Logical schema (what the data means) is decoupled from physical storage (how the bytes sit). Change one without touching the other.' },
      aside: [
        { kind: 'practice', text: `The payoff is real migrations: you can <code>CREATE INDEX CONCURRENTLY</code>, change a column's storage, or move a table to a new tablespace, and application SQL keeps working because it names only the logical schema, never the byte layout.` },
        { kind: 'tryit', text: `The logical schema lives in the catalog: <code>\\d users</code> in <code>psql</code>, or <code>SELECT * FROM information_schema.columns WHERE table_name = 'users';</code>, shows the columns an app sees — and nothing about where the bytes sit.` },
      ],
      metrics: { clients: 12, tables: 4, rows: 1680, queries: 240 },
      scene: { view: 'schema', apps: 3, dbmsSub: 'logical view', note: 'Apps see tables & rows; the DBMS owns the bytes.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'What a DBMS buys you',
      body: [
        `A DBMS is the one program that owns your data and hands apps a clean contract in return for four hard guarantees: data is <b>durable</b> (survives crashes), access is <b>concurrent</b> (many clients, safely), state stays <b>consistent</b> (rules always hold), and it is <b>queryable</b> (ask rich questions, fast).`,
        `Every lesson that follows — storage engines, indexes, transactions, replication — is a zoom-in on how one of these guarantees is actually delivered.`,
      ],
      callout: { kind: 'insight', text: 'Durable · Concurrent · Consistent · Queryable. Hold these four in mind; the rest of the course is how a database keeps each promise.' },
      aside: [
        { kind: 'practice', text: `These four are the <span class="term">ACID</span> promise plus a query language: Atomicity and Durability from the transaction and recovery managers, Consistency from constraints, and Isolation from concurrency control.` },
        { kind: 'gotcha', text: `Not every store offers all four. Many NoSQL systems deliberately relax consistency or isolation for scale — e.g. eventual consistency — so the useful question is less "is it a database?" than "which of these guarantees does it actually give me?"` },
      ],
      metrics: { clients: 12, tables: 4, rows: 1680, queries: 240 },
      scene: { view: 'recap', apps: 3, dbmsSub: 'the contract', note: 'One manager, four guarantees — the foundation for everything next.' },
    },
  ],
};
