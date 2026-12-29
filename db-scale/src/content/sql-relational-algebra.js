/* content/sql-relational-algebra.js — the "SQL → Relational Algebra" lesson, as
   DATA. Same shape as content/dbms.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/sql-relational-algebra-scene.js. Rendered through the shared
   course shell. */

export const sqlRelationalAlgebraLesson = {
  id: 'sql-relational-algebra',
  title: 'SQL → Relational Algebra',
  group: 'Foundations',
  summary: 'SQL says what you want; the engine rewrites each clause into relational-algebra operators that say how to compute it — the same answer, a plan it can optimize.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['relations', 'rows', 'ops'],
  legend: ['read', 'write'],
  goals: [
    { text: 'SQL is declarative; algebra is the executable plan underneath', step: 0 },
    { text: 'FROM / JOIN becomes a join operator ⋈', step: 1 },
    { text: 'WHERE becomes a selection σ', step: 2 },
    { text: 'The SELECT list becomes a projection π', step: 3 },
    { text: 'Stacked, the clauses form one algebra tree', step: 4 },
  ],

  check: {
    q: `<code>SELECT total * 2 AS big FROM orders WHERE big &gt; 100</code> fails: <code>big</code> is unknown in the WHERE clause. Why?`,
    answer: 3,
    options: [
      { text: `The parser reads left to right and has not met the alias yet`, why: `The SELECT list is written before WHERE, so text order would make the alias visible. The rule comes from evaluation order, not reading order.` },
      { text: `Predicate pushdown might move the filter where big is not computed`, why: `Pushdown is only allowed when the answer is unchanged. The query is rejected even with no join, before any rewrite is considered.` },
      { text: `π removes every column except big before the WHERE can run`, why: `That gets the order backwards: the projection sits at the top of the tree and runs after the selection, not before it.` },
      { text: `WHERE becomes σ, which runs below π, where big is created`, why: `Right. Logically FROM → WHERE → … → SELECT, so σ is evaluated before π builds the alias. At that point big does not exist yet.` },
    ],
  },

  steps: [
    { // 0 — intro
      chapter: 'technique', short: 'Two languages',
      title: 'Two languages, one answer',
      body: [
        `You write <code>SELECT name FROM users JOIN orders ON users.id = orders.user_id WHERE orders.total &gt; 100</code> and the database just hands back the names. You said <em>what</em> you wanted, never <em>how</em> to get it.`,
        `Underneath, the engine turns that sentence into <span class="term">relational algebra</span>: a little tree of operators — <b>σ</b> (select rows), <b>π</b> (pick columns), <b>⋈</b> (join) — that it can actually execute. SQL is the request; algebra is the plan.`,
      ],
      callout: { kind: 'insight', text: 'SQL is declarative (the goal); relational algebra is operational (the steps). The optimizer is the translator between them.' },
      aside: [
        { kind: 'practice', text: `The translation is not hidden — every engine lets you read the plan it chose. PostgreSQL and Oracle use <code>EXPLAIN</code>; MySQL added a readable tree with <code>EXPLAIN FORMAT=TREE</code> in 8.0.16; SQL Server shows a graphical "Estimated Execution Plan". All of them render the operator tree the optimizer built.` },
        { kind: 'gotcha', text: `The order you <em>write</em> clauses is not the order they run. SQL's logical evaluation is <code>FROM</code> → <code>WHERE</code> → <code>GROUP BY</code> → <code>HAVING</code> → <code>SELECT</code> → <code>ORDER BY</code> — which is exactly why you can't reference a <code>SELECT</code> alias back in the <code>WHERE</code> clause: it doesn't exist yet.` },
      ],
      metrics: { relations: 2, rows: 0, ops: 0 },
      scene: { view: 'intro', note: 'Left: the SQL you wrote. Right: the operator tree it compiles to.' },
    },
    { // 1 — FROM/JOIN → ⋈
      chapter: 'technique', short: 'FROM → ⋈',
      title: 'FROM / JOIN becomes a join',
      body: [
        `Start at the bottom. <code>FROM users</code> and <code>JOIN orders</code> name the base relations to read, and the <code>ON users.id = orders.user_id</code> condition stitches them together.`,
        `That whole clause compiles to a single <span class="term">join</span> operator, written <b>users ⋈ orders</b>. It produces every matching (user, order) pair — the raw material the rest of the query filters down.`,
      ],
      callout: { kind: 'tip', text: 'FROM + JOIN … ON  →  the ⋈ operator. Base tables are its leaves; the join condition is its rule.' },
      aside: [
        { kind: 'practice', text: `That single ⋈ is realized by one of three physical operators, and the plan names which: <code>Nested&nbsp;Loop</code>, <code>Hash&nbsp;Join</code>, or <code>Merge&nbsp;Join</code> in PostgreSQL. The planner costs each against the table statistics and picks the cheapest for the row counts it expects.` },
        { kind: 'tryit', text: `Run <code>EXPLAIN SELECT ... FROM users JOIN orders ON users.id = orders.user_id;</code> and read the join node: the indented children are the two base-relation leaves (the <code>FROM</code>/<code>JOIN</code> tables) feeding into it.` },
      ],
      changes: ['+ read users', '+ read orders', '+ users ⋈ orders'],
      metrics: { relations: 2, rows: 480, ops: 1 },
      scene: { view: 'from', pulse: 'join', note: 'FROM + JOIN → one ⋈ over the two base relations.' },
    },
    { // 2 — WHERE → σ
      chapter: 'technique', short: 'WHERE → σ',
      title: 'WHERE becomes a selection',
      body: [
        `The <code>WHERE orders.total &gt; 100</code> clause keeps only the rows that pass a test. In algebra that is <span class="term">selection</span>, written <b>σ</b> with the predicate as a subscript: <b>σ<sub>total &gt; 100</sub></b>.`,
        `It sits <em>above</em> the join, taking the joined rows in and letting only the qualifying ones through. Same number of columns, fewer rows.`,
      ],
      callout: { kind: 'tip', text: 'WHERE predicate  →  σ (sigma). It filters rows but never changes the columns.' },
      aside: [
        { kind: 'practice', text: `Although you wrote <code>WHERE</code> after the join, the optimizer rarely runs σ there. <b>Predicate pushdown</b> moves it below the ⋈ — filtering <code>orders</code> to <code>total &gt; 100</code> <em>before</em> joining — so the join handles far fewer rows. The result relation is identical; the work is much smaller.` },
        { kind: 'gotcha', text: `Put a predicate on an outer-joined table's column in <code>WHERE</code> and you silently cancel the outer join: the NULL-extended rows from a <code>LEFT JOIN</code> fail <code>orders.total &gt; 100</code> and get filtered out, turning it into an inner join. Push such a test into the <code>ON</code> clause instead.` },
      ],
      changes: ['+ σ(total > 100)', '~ rows filtered down'],
      metrics: { relations: 2, rows: 96, ops: 2 },
      scene: { view: 'where', pulse: 'sigma', note: 'WHERE → a σ that filters the joined rows.' },
    },
    { // 3 — SELECT → π
      chapter: 'technique', short: 'SELECT → π',
      title: 'The SELECT list becomes a projection',
      body: [
        `Finally the <code>SELECT name</code> list decides which <em>columns</em> survive. That is <span class="term">projection</span>, written <b>π</b>: <b>π<sub>name</sub></b> keeps the name column and drops the rest.`,
        `It sits at the very top, trimming each surviving row down to just the fields you asked for. Fewer columns, same rows.`,
      ],
      callout: { kind: 'tip', text: 'SELECT column-list  →  π (pi). It picks columns; it does not filter rows.' },
      aside: [
        { kind: 'gotcha', text: `<code>SELECT *</code> throws π away. By naming only the columns you need you let PostgreSQL serve the query from a covering index — an <code>Index&nbsp;Only&nbsp;Scan</code> that never touches the heap — which <code>SELECT *</code> forbids, because the extra columns aren't in the index.` },
        { kind: 'practice', text: `In columnar warehouses the projection is billed. BigQuery charges by bytes scanned and Redshift reads column by column, so <code>SELECT name</code> over a wide table scans a fraction of what <code>SELECT *</code> does — π is a direct cost lever, not just tidiness.` },
      ],
      changes: ['+ π(name)', '~ columns trimmed'],
      metrics: { relations: 2, rows: 96, ops: 3 },
      scene: { view: 'select', pulse: 'pi', note: 'SELECT → a π that keeps only the chosen columns.' },
    },
    { // 4 — the tree
      chapter: 'technique', short: 'The tree',
      title: 'Stacked into one algebra tree',
      body: [
        `Read the operators from the leaves up and the whole query is one expression: <b>π<sub>name</sub>( σ<sub>total &gt; 100</sub>( users ⋈ orders ) )</b>.`,
        `Data flows bottom-to-top: scan the two tables, join them, filter the rows, project the columns, emit the answer. Every SQL query you write is a tree like this, whether you see it or not.`,
      ],
      callout: { kind: 'insight', text: 'π( σ( users ⋈ orders ) ) — leaves read, the join combines, σ filters, π trims. One tree, evaluated bottom-up.' },
      aside: [
        { kind: 'tryit', text: `The plan tree is literally indented this way: <code>EXPLAIN (ANALYZE) SELECT name FROM users JOIN orders ON ... WHERE total &gt; 100;</code> prints the most-indented nodes (the scans) first and the outermost (the projection) last — the leaves-up order drawn here.` },
        { kind: 'practice', text: `Bottom-up isn't quite how rows move at runtime: PostgreSQL executes this as a <b>demand-driven pipeline</b>, where the top node pulls one row at a time from its children (the Volcano model). The tree shape is the same; rows stream through it rather than materializing level by level.` },
      ],
      metrics: { relations: 2, rows: 96, ops: 3 },
      scene: { view: 'tree', note: 'The full tree: π over σ over users ⋈ orders.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Why it matters',
      title: 'Why the translation matters',
      body: [
        `Because the plan is <em>algebra</em>, the engine can rewrite it and prove the answer is unchanged. It can push the <b>σ</b> down below the <b>⋈</b> so the join sees far fewer rows, reorder which table it reads first, or swap in an index scan.`,
        `You keep writing plain SQL; the optimizer keeps reshaping the tree for speed. That equivalence — many plans, one answer — is the entire reason databases are built on relational algebra.`,
      ],
      callout: { kind: 'insight', text: 'Algebraic laws let the optimizer rewrite the tree (push σ down, reorder ⋈) for speed without ever changing the result.' },
      aside: [
        { kind: 'practice', text: `Picking among the equivalent trees is cost-based: PostgreSQL estimates each node's rows from column statistics gathered by <code>ANALYZE</code> (stored in <code>pg_statistic</code>). Stale stats mean bad estimates and bad plans — which is why a <code>VACUUM ANALYZE</code> often "fixes" a suddenly-slow query.` },
        { kind: 'gotcha', text: `Pushdown isn't always legal. A predicate that calls a <em>volatile</em> function, or one sitting above an outer join, may change the result if moved — so the optimizer leaves σ where it is. Equivalence is the hard constraint; speed only wins when the answer is provably unchanged.` },
      ],
      metrics: { relations: 2, rows: 96, ops: 3 },
      scene: { view: 'recap', note: 'Same answer, a cheaper tree — the optimizer pushes σ down toward the leaves.' },
    },
  ],
};
