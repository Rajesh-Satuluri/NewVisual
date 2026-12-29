/* content/query-analysis.js — the "Query Analysis" lesson (semantic analysis /
   binding), as DATA. Same shape as content/dbms.js; rendered through the shared
   course shell, scene drawn by db/query-analysis-scene.js. */

export const queryAnalysisLesson = {
  id: 'query-analysis',
  title: 'Query Analysis',
  group: 'Query Engine',
  summary: 'Semantic analysis — binding every name in the parsed query to a real object in the catalog, type-checking it, and rejecting nonsense, before a single plan is considered.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['tables', 'columns', 'constraints'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Binding: turning names into real catalog objects', step: 0 },
    { text: 'How the catalog resolves tables, columns and types', step: 1 },
    { text: 'Type-checking a query before it ever runs', step: 2 },
    { text: 'The errors analysis catches cheaply', step: 3 },
    { text: 'Rewrites: expanding <code>*</code> and inlining views', step: 4 },
  ],

  check: {
    q: `Both <code>users</code> and <code>orders</code> have an <code>id</code> column. When does <code>SELECT id FROM users JOIN orders ON users.id = orders.user_id</code> fail?`,
    answer: 2,
    options: [
      { text: `It does not fail: id binds to the first table in FROM`, why: `The analyzer does not guess. Two columns with the same name in scope make the reference ambiguous, and it says so.` },
      { text: `In the parser, which rejects the unqualified id`, why: `The grammar happily accepts a bare identifier. Whether it names one column or two is only known once names are bound.` },
      { text: `In semantic analysis, with an “ambiguous column” error`, why: `Right. Binding looks up id in the catalog, finds it in both relations, and rejects the query before any plan exists.` },
      { text: `In execution, when the first joined row reaches the projection`, why: `Name errors never reach the executor. Analysis catches them before a plan is built or a page is read.` },
    ],
  },

  steps: [
    { // 0 — bind
      chapter: 'technique', short: 'Names → things',
      title: 'From names to real objects',
      body: [
        `The parser gave us a tree, but it is still just <em>text</em>: the token <code>users</code> is a string, not a table. <span class="term">Semantic analysis</span> — also called <span class="term">binding</span> — walks the tree and attaches every name to the actual object it refers to.`,
        `<code>users</code> becomes a pointer to the users relation; <code>name</code> becomes a reference to a specific column with a known type and position. After binding, no name in the tree is ambiguous.`,
      ],
      callout: { kind: 'insight', text: 'Parsing proves the query is well-formed. Analysis proves it is meaningful — that the things it names actually exist.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL binding resolves a table to its <code>pg_class.oid</code> and each column to a <code>(attrelid, attnum)</code> pair in <code>pg_attribute</code> — the output is a parse tree whose <code>Var</code> nodes carry those catalog OIDs, not the original text.` },
        { kind: 'gotcha', text: `Resolution depends on <code>search_path</code>: a bare <code>users</code> binds to the first schema on the path that has it, so the same SQL can bind to <code>public.users</code> for one role and a different <code>users</code> for another — a classic source of "works for me" bugs.` },
      ],
      metrics: { tables: 2, columns: 2, constraints: 0 },
      scene: { view: 'bind', note: 'Each table and column name is bound to a real catalog object.' },
    },
    { // 1 — catalog
      chapter: 'technique', short: 'Catalog',
      title: 'The catalog is the source of truth',
      body: [
        `To resolve a name, the analyzer consults the <span class="term">catalog</span> (also called the system catalog or data dictionary): the database's own record of every table, column, type, index and constraint.`,
        `When it sees <code>FROM users</code>, it looks <code>users</code> up in the catalog, finds its columns and their types, and uses that to check everything the query does with them. The catalog is why the engine knows <code>email</code> is text and <code>total</code> is a number.`,
      ],
      callout: { kind: 'tip', text: 'The catalog is itself stored as tables. The database describes its own schema in the same relational model it serves to you.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's catalog is the <code>pg_catalog</code> schema — <code>pg_class</code> (tables), <code>pg_attribute</code> (columns), <code>pg_type</code>, <code>pg_constraint</code> — and the SQL-standard <code>information_schema</code> views are just portable wrappers over them.` },
        { kind: 'tryit', text: `See a table through the catalog the analyzer uses: <code>SELECT attname, atttypid::regtype FROM pg_attribute WHERE attrelid = 'orders'::regclass AND attnum &gt; 0;</code> lists every column and its type.` },
      ],
      metrics: { tables: 2, columns: 6, constraints: 0 },
      scene: { view: 'catalog', note: 'The analyzer reads schemas and types straight from the catalog.' },
    },
    { // 2 — types
      chapter: 'technique', short: 'Type check',
      title: 'Does this even make sense?',
      body: [
        `With every reference bound, the analyzer <span class="term">type-checks</span> the query. <code>orders.total &gt; 100</code> is only valid because <code>total</code> is numeric; comparing a date to a string, or summing a text column, is caught here.`,
        `Join conditions are checked too: <code>users.id = orders.user_id</code> needs two compatible key types. The result is a guarantee that the operations the query asks for are actually defined on the data it names.`,
      ],
      callout: { kind: 'insight', text: 'Type errors are found once, at analysis time — not row by row during execution. Catching them early is both correctness and speed.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL resolves <code>&gt;</code> by looking up an operator in <code>pg_operator</code> whose argument types match, applying implicit casts from <code>pg_cast</code> if needed — which is why <code>total &gt; 100</code> works even though <code>100</code> parses as <code>integer</code> and <code>total</code> may be <code>numeric</code>.` },
        { kind: 'gotcha', text: `Implicit casting cuts both ways: comparing an indexed <code>bigint</code> column to a bare numeric literal can force a cast on the <em>column</em> side, which quietly makes the predicate non-sargable and skips the index — a type match that passes analysis but hurts the plan.` },
      ],
      metrics: { tables: 2, columns: 6, constraints: 1 },
      scene: { view: 'types', note: '`total > 100` type-checks: total is numeric.' },
    },
    { // 3 — error
      chapter: 'tradeoff', short: 'Errors',
      title: 'Where bad queries die cheaply',
      body: [
        `If a name does not resolve — a misspelled column <code>emial</code>, a table that was dropped, a column that is ambiguous across two joined tables — analysis <b>rejects the query immediately</b>, with a precise error.`,
        `This is the cheapest possible place to fail: no plan has been built, no page has been read, no lock has been taken. The whole phase exists to turn a class of mistakes into instant, free errors.`,
      ],
      callout: { kind: 'warn', text: '“column does not exist”, “ambiguous column”, “operator does not exist for these types” — all semantic-analysis errors, raised before execution begins.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL even helps you fix it: on a misspelled <code>emial</code> it answers <code>ERROR: column "emial" does not exist / HINT: Perhaps you meant to reference the column "orders.email"</code>, computed by edit-distance against the bound relation's columns.` },
        { kind: 'gotcha', text: `A subtler one: <code>GROUP BY</code> and aggregate rules are enforced here too — <code>SELECT name, count(*) FROM ... </code> without grouping <code>name</code> fails analysis with "must appear in the GROUP BY clause," not at runtime.` },
      ],
      metrics: { tables: 2, columns: 6, constraints: 1 },
      scene: { view: 'error', note: 'An unknown column fails analysis — before any work is done.' },
    },
    { // 4 — expand
      chapter: 'technique', short: 'Rewrite',
      title: 'Expanding and normalising',
      body: [
        `Analysis also <span class="term">rewrites</span> the tree into a canonical form. <code>SELECT *</code> is expanded into the real list of columns, so later phases never have to think about <code>*</code>. References to views are inlined to the queries that define them.`,
        `Qualified names are filled in, default schemas applied, implicit casts inserted. Downstream, the planner sees one clean, fully-specified tree — never the shorthand you typed.`,
      ],
      callout: { kind: 'tip', text: 'By the end of analysis the query is bound, type-checked and normalised. Everything after this works on real objects, not strings.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL this is the <span class="term">rewriter</span> stage: views are expanded by applying the rules in <code>pg_rewrite</code>, inlining a view's defining query into the one that referenced it, so the planner never sees the view name at all.` },
        { kind: 'gotcha', text: `<code>SELECT *</code> is frozen to the column list <em>at analysis time</em>, which is why a view defined with <code>*</code> does not pick up a column you <code>ALTER TABLE ... ADD</code> later — the expansion was baked in when the view was created.` },
      ],
      metrics: { tables: 2, columns: 3, constraints: 1 },
      scene: { view: 'expand', note: '`SELECT *` becomes an explicit column list; views are inlined.' },
    },
    { // 5 — recap
      chapter: 'recap', short: 'Recap',
      title: 'A bound, validated tree',
      body: [
        `Semantic analysis takes the parser's purely-syntactic tree and makes it <b>mean something</b>: every table and column bound to a catalog object, every operation type-checked, every shorthand expanded, every impossible query already rejected.`,
        `What comes out is the input the planner has been waiting for — a tree it can trust completely. Next we turn that trusted tree into a <span class="term">logical plan</span>.`,
      ],
      callout: { kind: 'insight', text: 'Parse → analyse → plan. Analysis is the bridge: it is where a well-formed query becomes a correct, fully-resolved one.' },
      aside: [
        { kind: 'practice', text: `This is why a prepared statement caches its plan but still re-checks object versions: PostgreSQL tracks the catalog <span class="term">OIDs</span> the plan depends on and invalidates it if you <code>ALTER</code> or <code>DROP</code> one, so a bound plan never runs against a schema that moved underneath it.` },
        { kind: 'gotcha', text: `Analysis guarantees the query is <em>valid</em>, not <em>fast</em>. A query that binds and type-checks perfectly can still be catastrophically slow — correctness and cost are separate phases, which is why the next lessons are about statistics and cost.` },
      ],
      metrics: { tables: 2, columns: 3, constraints: 1 },
      scene: { view: 'recap', note: 'Bound and type-checked — ready to be planned.' },
    },
  ],
};
