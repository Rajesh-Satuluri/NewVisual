/* content/relational-algebra.js — the "Relational Algebra" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/relational-algebra-scene.js. Rendered through the shared course shell. */

export const relationalAlgebraLesson = {
  id: 'relational-algebra',
  title: 'Relational Algebra',
  group: 'Foundations',
  summary: 'The handful of operators underneath SQL — each one takes relations in and gives a relation back, so they snap together into whole queries.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['relations', 'rows', 'ops'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Operators are <b>closed</b>: relation(s) in → one relation out', step: 0 },
    { text: 'Select <b>σ</b> filters rows by a condition', step: 1 },
    { text: 'Project <b>π</b> keeps chosen columns (and dedupes)', step: 2 },
    { text: 'Join <b>⋈</b> stitches two relations on a match', step: 3 },
    { text: 'Set ops <b>∪ −</b> combine union-compatible relations', step: 4 },
  ],

  check: {
    q: `Which rewrite of <code>π<sub>name</sub>(σ<sub>total &gt; 100</sub>(users ⋈ orders))</code> returns the same relation with less work?`,
    answer: 2,
    options: [
      { text: `Apply π<sub>name</sub> to both tables first, then join them`, why: `Projecting to just name throws away the id and user_id columns the join condition needs, so the join can no longer match rows.` },
      { text: `Replace ⋈ with a plain cross-product and keep the σ above it`, why: `A cross-product pairs every user with every order. Filtering afterwards gives the same rows, but builds a vastly bigger intermediate.` },
      { text: `Push σ<sub>total &gt; 100</sub> down onto orders, before the join`, why: `Right. The predicate only touches orders, so filtering first is equivalent and the join sees far fewer rows.` },
      { text: `Apply π<sub>name</sub> first, then σ<sub>total &gt; 100</sub> on its result`, why: `Once π keeps only name, the total column is gone, so the selection has nothing to test. Order matters when a column is dropped.` },
    ],
  },

  steps: [
    { // 0 — the idea
      chapter: 'technique', short: 'Algebra',
      title: 'An algebra whose values are tables',
      body: [
        `In ordinary algebra you combine <em>numbers</em> with <code>+</code> and <code>×</code>. In <span class="term">relational algebra</span> you combine <em>relations</em> — tables of rows — with a small set of operators: select <b>σ</b>, project <b>π</b>, join <b>⋈</b>, union <b>∪</b>, difference <b>−</b>.`,
        `The key property is that every operator is <span class="term">closed</span>: it takes one or two relations and returns <em>another relation</em>. So the output of one operator is a legal input to the next, and complex questions become a short chain of simple steps.`,
      ],
      callout: { kind: 'insight', text: 'relation(s) in → relation out. Because the result is itself a relation, operators compose without limit — that is the whole trick.' },
      aside: [
        { kind: 'practice', text: `This closure is exactly what you see in a query plan: <code>EXPLAIN SELECT ...</code> in PostgreSQL prints a tree of nodes — <code>Seq&nbsp;Scan</code>, <code>Hash&nbsp;Join</code>, <code>Sort</code> — where each node consumes the relation(s) below it and emits one relation upward, the physical echo of σ/π/⋈.` },
        { kind: 'gotcha', text: `Real SQL bends one rule: a true relation is a <b>set</b>, but a SQL table is a <em>multiset</em> (bag). <code>SELECT country FROM users</code> keeps duplicate rows; you only get the set-like behaviour of π back by writing <code>SELECT DISTINCT</code>.` },
      ],
      metrics: { relations: 1, rows: 8, ops: 0 },
      scene: { view: 'intro', note: 'A relation goes in, an operator runs, a relation comes out.' },
    },
    { // 1 — select
      chapter: 'technique', short: 'Select σ',
      title: 'σ — keep the rows you want',
      body: [
        `<span class="term">Selection</span> <b>σ<sub>condition</sub>(R)</b> scans relation <code>R</code> and keeps only the rows where the condition is true. Same columns, fewer rows.`,
        `<code>σ<sub>country = 'IN'</sub>(users)</code> throws away everyone outside India and hands back a narrower <em>users</em> relation. This is the algebra behind SQL's <code>WHERE</code>.`,
      ],
      callout: { kind: 'tip', text: 'σ is a row filter. It never changes the shape of a row — it only decides which rows survive.' },
      aside: [
        { kind: 'practice', text: `σ is the operator optimizers fight hardest to move early: <b>predicate pushdown</b> slides the filter below joins and into scans so fewer rows ever flow upward. In a PostgreSQL plan it shows up as a <code>Filter:</code> line on a scan node, or better, as an <code>Index&nbsp;Cond:</code> when an index can do the selection directly.` },
        { kind: 'tryit', text: `Watch σ choose its strategy: <code>EXPLAIN SELECT * FROM users WHERE country = 'IN';</code> — with no index you get a <code>Seq Scan</code> + <code>Filter</code>; add <code>CREATE INDEX ON users(country);</code> and the same σ becomes an <code>Index Scan</code> with an <code>Index Cond</code>.` },
      ],
      changes: ['~ rows filtered by condition', '+ same columns', '- non-matching rows dropped'],
      metrics: { relations: 1, rows: 3, ops: 1 },
      scene: { view: 'select', note: 'σ lets only matching rows through.' },
    },
    { // 2 — project
      chapter: 'technique', short: 'Project π',
      title: 'π — keep the columns you want',
      body: [
        `<span class="term">Projection</span> <b>π<sub>cols</sub>(R)</b> keeps only the listed columns and discards the rest. Because a relation is a <em>set</em>, any duplicate rows that result are collapsed to one.`,
        `<code>π<sub>name, email</sub>(users)</code> returns just those two columns. This is the algebra behind the <code>SELECT col, …</code> list.`,
      ],
      callout: { kind: 'tip', text: 'π is a column filter — vertical where σ is horizontal. It can shrink a row to a handful of fields and silently remove duplicates.' },
      aside: [
        { kind: 'gotcha', text: `The dedup is where algebra and SQL part ways. Pure π collapses duplicates because the result is a set; SQL's <code>SELECT name, email</code> does <em>not</em> — it returns every matching row. You must write <code>SELECT DISTINCT</code> to get the algebraic π, and that costs a sort or hash.` },
        { kind: 'practice', text: `π is why columnar stores exist. In <span class="term">Parquet</span>, Redshift or BigQuery, data is laid out by column, so projecting <code>name, email</code> reads <em>only</em> those columns off disk — on a 50-column table that can be a 10×+ I/O saving versus <code>SELECT *</code>.` },
      ],
      changes: ['~ keep listed columns', '- other columns dropped', '~ duplicate rows collapsed'],
      metrics: { relations: 1, rows: 3, ops: 2 },
      scene: { view: 'project', note: 'π slices columns away, leaving a narrower relation.' },
    },
    { // 3 — join
      chapter: 'technique', short: 'Join ⋈',
      title: '⋈ — stitch two relations together',
      body: [
        `<span class="term">Join</span> <b>R ⋈<sub>cond</sub> S</b> pairs each row of <code>R</code> with the rows of <code>S</code> that satisfy the condition, producing one <em>wider</em> relation with the columns of both.`,
        `<code>users ⋈<sub>users.id = orders.user_id</sub> orders</code> glues every order onto its customer. Joins are how the relational model follows a <span class="term">foreign key</span> without you writing a loop.`,
      ],
      callout: { kind: 'insight', text: 'A join is a filtered cross-product: match rows on a condition, concatenate the matches. It is the most expensive — and most powerful — operator.' },
      aside: [
        { kind: 'practice', text: `One ⋈ operator, three physical shapes. PostgreSQL picks by cost among <b>nested-loop</b> (great when one side is tiny or indexed), <b>hash join</b> (build a hash on the smaller side, probe with the larger), and <b>merge join</b> (sort both, zip together). <code>EXPLAIN</code> names which one it chose.` },
        { kind: 'gotcha', text: `Drop the join condition and ⋈ degrades to the raw cross-product <b>R × S</b>. A missing <code>ON</code> clause (or <code>CROSS JOIN</code>) over two 10,000-row tables produces 10,000 × 10,000 = <b>100 million</b> rows — a classic way to hang a query.` },
      ],
      changes: ['+ two relations combined', '+ wider rows (both column sets)', '~ matched on the join condition'],
      metrics: { relations: 2, rows: 5, ops: 3 },
      scene: { view: 'join', note: 'Two relations meet at ⋈ and leave as one.' },
    },
    { // 4 — set ops
      chapter: 'technique', short: 'Set ops',
      title: '∪ and − — relations are sets',
      body: [
        `Because relations are sets of rows, the classic set operators apply directly. <b>R ∪ S</b> is every row in either; <b>R − S</b> is the rows in <code>R</code> that are <em>not</em> in <code>S</code>; intersection falls out as <code>R − (R − S)</code>.`,
        `The one rule: both sides must be <span class="term">union-compatible</span> — the same columns, in the same order, with the same types. You cannot union <em>users</em> with <em>orders</em>.`,
      ],
      callout: { kind: 'tip', text: '∪ merges and de-duplicates; − subtracts. Both demand identical column shapes on the left and the right.' },
      aside: [
        { kind: 'practice', text: `SQL splits ∪ in two: <code>UNION</code> removes duplicates (the algebraic ∪) by sorting or hashing both inputs, while <code>UNION ALL</code> just concatenates and skips that work. When you know the sides can't overlap, <code>UNION ALL</code> is markedly cheaper — reach for it by default.` },
        { kind: 'gotcha', text: `The difference operator − is spelled <code>EXCEPT</code> in PostgreSQL and SQL Server but <code>MINUS</code> in Oracle — same relational-algebra −, different keyword. All of them, like ∪, require union-compatible column lists on both sides.` },
      ],
      changes: ['+ combine two union-compatible relations', '~ ∪ merges, − subtracts', '+ result is still a set'],
      metrics: { relations: 2, rows: 6, ops: 4 },
      scene: { view: 'setops', note: 'Same-shaped relations combine with ∪ and −.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Compose',
      title: 'A query is a tree of operators',
      body: [
        `Stack the operators and a real query appears. <code>π<sub>name</sub>( σ<sub>total &gt; 100</sub>( users ⋈ orders ) )</code> reads bottom-up: join the two tables, filter the big orders, keep just the name.`,
        `This tree is exactly what a database builds from your SQL — and exactly what the <b>query optimizer</b> rewrites (pushing σ below ⋈, reordering joins) to find a cheaper tree that returns the same relation.`,
      ],
      callout: { kind: 'insight', text: 'σ π ⋈ ∪ −. Every SQL statement compiles to a tree of these, and every optimization is an equivalent re-shaping of that tree.' },
      aside: [
        { kind: 'tryit', text: `See the real tree your SQL became: <code>EXPLAIN (ANALYZE, VERBOSE) SELECT name FROM users JOIN orders ON ... WHERE total &gt; 100;</code> prints the node tree with estimated <em>and</em> actual row counts, so you can tell where the planner's guess was wrong.` },
        { kind: 'practice', text: `Reordering joins is combinatorial, so planners cap the exhaustive search. PostgreSQL switches from exact dynamic-programming search to a <b>genetic</b> algorithm (GEQO) once a query joins more than <code>geqo_threshold</code> relations — 12 by default — trading a guaranteed-optimal plan for a good-enough one found fast.` },
      ],
      metrics: { relations: 2, rows: 2, ops: 3 },
      scene: { view: 'recap', note: 'Operators compose bottom-up into one query tree.' },
    },
  ],
};
