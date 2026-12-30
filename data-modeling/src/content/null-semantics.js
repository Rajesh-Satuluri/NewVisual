/* content/null-semantics.js — the "Null Semantics" lesson, as DATA.
   Same shape as the other Modeling Foundations lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }.
   `scene` is a view-snapshot consumed by db/null-semantics-scene.js and
   rendered through the shared course shell on the flat schema canvas. */

export const nullSemanticsLesson = {
  id: 'null-semantics',
  title: 'Null Semantics',
  group: 'Modeling Foundations',
  summary: 'NULL means "unknown or not applicable", not zero. It drives three-valued logic and has sharp edges in keys, comparisons and aggregates — so every column needs a deliberate decision about whether absence is allowed.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['attributes', 'columns', 'constraints', 'integrity'],
  legend: [],
  goals: [
    { text: 'NULL marks a value that is unknown or not applicable', step: 0 },
    { text: 'Comparisons with NULL yield UNKNOWN, not true or false', step: 1 },
    { text: 'A primary key can never be NULL; a NULL foreign key means no link', step: 2 },
    { text: 'NULL has sharp edges in =, NOT IN and aggregates', step: 3 },
    { text: 'IS NULL, COALESCE and NOT NULL are how you handle it', step: 4 },
    { text: 'Decide per column whether NULL is allowed and what it means', step: 5 },
  ],

  check: {
    q: `<code>SELECT * FROM orders WHERE customer_id NOT IN (SELECT customer_id FROM blocked)</code>, and <code>blocked</code> contains one row whose <code>customer_id</code> is NULL. What comes back?`,
    answer: 1,
    options: [
      { text: `Every order except the blocked customers’, because NULLs are simply ignored.`, why: `Aggregates skip NULLs, but comparisons do not. The NULL in the list makes every “not equal” test UNKNOWN.` },
      { text: `No rows at all, because x &lt;&gt; NULL is UNKNOWN; NOT EXISTS avoids the trap.`, why: `Right. NOT IN needs every comparison to be TRUE, and the NULL one never is, so WHERE keeps nothing. NOT EXISTS is NULL-safe.` },
      { text: `Only the orders whose own customer_id is NULL, since NULL matches NULL.`, why: `NULL = NULL is UNKNOWN, not TRUE. Those rows are dropped too, like every other row.` },
      { text: `An error, because a NULL is not allowed inside an IN or NOT IN list.`, why: `SQL accepts the query without complaint. That is what makes it dangerous: it quietly returns an empty result.` },
    ],
  },

  steps: [
    { // 0 — WHAT NULL IS
      chapter: 'setup', short: 'What NULL is',
      title: 'NULL is absence, not zero',
      body: [
        `A cell can hold a value — or it can hold <span class="term">NULL</span>, the marker for a value that is <b>unknown</b> or <b>not applicable</b>. A customer who gave no phone number has <code>phone = NULL</code>: we are not recording that their phone is blank, we are recording that we do not know it.`,
        `The crucial point is what NULL is <em>not</em>. It is not <code>0</code>, which is a known quantity. It is not the empty string <code>''</code>, which is a known, present value of length zero. NULL is the absence of any value at all — and treating it as if it were zero or empty is the root of most null-related bugs.`,
      ],
      callout: { kind: 'insight', text: 'NULL is not a value; it is the absence of one. "Unknown" and "not applicable" are both NULL, and neither equals zero or the empty string.' },
      aside: [
        { kind: 'practice', text: `NULL is one marker regardless of column type. Postgres stores it in a per-row <em>null bitmap</em> in the tuple header rather than as bytes in the column, so a nullable column a row never fills costs about a bit of header, not a stored sentinel value.` },
        { kind: 'gotcha', text: `<b>Oracle</b> treats the empty string <code>''</code> as NULL on insert, so <code>name = ''</code> never matches and a <code>NOT NULL</code> column rejects it. In Postgres, MySQL and SQL&nbsp;Server <code>''</code> is a real zero-length value distinct from NULL — the same schema behaves differently across engines.` },
      ],
      metrics: { attributes: 5, columns: 5, constraints: 0, integrity: 70 },
      scene: { view: 'null', note: 'phone is NULL — unknown, not blank and not zero.' },
    },
    { // 1 — THREE-VALUED LOGIC
      chapter: 'technique', short: 'Three-valued logic',
      title: 'Three-valued logic',
      body: [
        `Ordinary logic has two outcomes: a condition is <b>TRUE</b> or <b>FALSE</b>. Introduce NULL and a third appears — <b>UNKNOWN</b>. Any comparison involving NULL returns UNKNOWN, because you cannot judge a condition about a value you do not have. Even <code>NULL = NULL</code> is UNKNOWN: two unknowns might or might not be equal.`,
        `This <span class="term">three-valued logic</span> ripples through every query. A <code>WHERE</code> clause keeps only rows where the condition is TRUE, so rows that evaluate to UNKNOWN are silently dropped — just as if they had been FALSE. The row is not wrong; the logic simply could not confirm it, and "could not confirm" is treated as "do not include".`,
      ],
      callout: { kind: 'tip', text: 'TRUE, FALSE, UNKNOWN. A WHERE clause returns a row only when its condition is TRUE — UNKNOWN is excluded exactly like FALSE, which is why NULLs quietly vanish from results.' },
      aside: [
        { kind: 'tryit', text: `See it directly in Postgres: <code>SELECT NULL = NULL;</code> returns NULL (not true), while <code>SELECT NULL IS NULL;</code> returns true. The first is a comparison and yields UNKNOWN; the second is the operator built for absence.` },
        { kind: 'gotcha', text: `The quiet trap is <em>negation</em>: <code>WHERE status &lt;&gt; 'closed'</code> silently drops every row where <code>status</code> is NULL, because <code>NULL &lt;&gt; 'closed'</code> is UNKNOWN, not TRUE. Rows you meant to keep vanish unless you add <code>OR status IS NULL</code>.` },
      ],
      changes: ['~ comparisons → TRUE / FALSE / UNKNOWN', '~ NULL = NULL is UNKNOWN', '~ WHERE keeps only TRUE'],
      metrics: { attributes: 5, columns: 5, constraints: 0, integrity: 70 },
      scene: { view: 'three-valued', note: 'A comparison with NULL yields UNKNOWN — the third truth value.' },
    },
    { // 2 — NULL & KEYS
      chapter: 'technique', short: 'NULL & keys',
      title: 'NULL in keys',
      body: [
        `Keys and NULL have a strict relationship. A primary key can <b>never</b> be NULL — this is <span class="term">entity integrity</span>: an identifier that might be unknown could not reliably name a row, so <code>customer_id</code> must always be present. The primary key is the one place absence is forbidden outright.`,
        `A foreign key is the opposite — it <em>may</em> be NULL, and when it is, it means "no relationship". An <code>order.customer_id</code> of NULL is an order not yet attached to any customer, a draft in the cart. The modeler decides per foreign key whether that is meaningful: make it <code>NOT NULL</code> to demand a link, leave it nullable to model an <em>optional</em> relationship. (That is not an orphan: an orphan is a non-NULL foreign key pointing at a parent that does not exist — exactly what the FK constraint prevents.)`,
      ],
      callout: { kind: 'insight', text: 'Entity integrity: a primary key is never NULL. A nullable foreign key is a deliberate "optional relationship" — a NULL there means "related to nothing, on purpose".' },
      aside: [
        { kind: 'practice', text: `A <code>UNIQUE</code> constraint does <em>not</em> imply <code>NOT NULL</code>: standard SQL and Postgres treat two NULLs as distinct, so a unique column can hold many NULL rows. Postgres 15 added <code>UNIQUE NULLS NOT DISTINCT</code> to opt out of that and allow only one.` },
        { kind: 'gotcha', text: `<b>SQL&nbsp;Server</b> goes the other way: its unique constraint treats NULLs as equal and permits only a <em>single</em> NULL row. The identical schema accepts many NULLs in Postgres but rejects the second insert in SQL&nbsp;Server — a real portability edge.` },
      ],
      changes: ['~ PK customer_id → NOT NULL (entity integrity)', '~ FK order.customer_id → nullable = optional link'],
      metrics: { attributes: 6, columns: 6, constraints: 1, integrity: 75 },
      scene: { view: 'keys', note: 'A primary key is never NULL; a NULL foreign key means no relationship yet.' },
    },
    { // 3 — PITFALLS
      chapter: 'tradeoff', short: 'Pitfalls',
      title: 'The sharp edges',
      body: [
        `Three-valued logic produces results that surprise everyone at least once. Writing <code>WHERE phone = NULL</code> matches <b>nothing</b> — the comparison is UNKNOWN for every row, including the NULL ones you meant to find. <code>NOT IN (1, 2, NULL)</code> returns no rows at all, because "not equal to NULL" is itself UNKNOWN and poisons the whole list.`,
        `Aggregates have their own rule: <code>COUNT(col)</code> skips NULLs, so it can be smaller than <code>COUNT(*)</code>, and <code>AVG</code>, <code>SUM</code> and <code>MIN</code> all ignore them too. None of these are bugs in the database — they are the consistent, documented behaviour of NULL — but each is a trap if you assume NULL behaves like an ordinary value.`,
      ],
      callout: { kind: 'warn', text: '= NULL never matches, NOT IN (…NULL…) returns nothing, and COUNT(col) skips NULLs. Each follows from "a comparison with NULL is UNKNOWN".' },
      aside: [
        { kind: 'tryit', text: `Reproduce the worst one: <code>SELECT * FROM t WHERE col NOT IN (1, 2, NULL);</code> returns <b>zero rows</b> for every table, because <code>col &lt;&gt; NULL</code> is UNKNOWN. Rewrite as <code>col NOT IN (1, 2) AND col IS NOT NULL</code>, or use <code>NOT EXISTS</code>, which is NULL-safe.` },
        { kind: 'gotcha', text: `<code>COUNT(col)</code> skips NULLs while <code>COUNT(*)</code> counts rows, and <code>AVG(col)</code> divides by the <em>non-NULL</em> count — so an average over a column with NULLs is not the average you would get treating them as 0. Choose <code>COALESCE(col, 0)</code> first if zero is what you mean.` },
      ],
      changes: ['✗ WHERE x = NULL — matches nothing', '✗ NOT IN (…, NULL) — returns nothing', '✗ COUNT(col) — silently skips NULLs'],
      metrics: { attributes: 6, columns: 6, constraints: 1, integrity: 68 },
      scene: { view: 'pitfalls', note: 'Three classic NULL traps: = NULL, NOT IN, and COUNT(col).' },
    },
    { // 4 — HANDLING
      chapter: 'technique', short: 'Handling',
      title: 'Handling NULLs',
      body: [
        `The tools are small and precise. To test for absence you use <code>IS NULL</code> and <code>IS NOT NULL</code>, the operators built for three-valued logic — never <code>=</code>. To substitute a fallback you use <code>COALESCE(col, default)</code>, which returns the first non-NULL argument, turning an unknown into a concrete value exactly where you want one.`,
        `The strongest tool is prevention. A <code>NOT NULL</code> constraint forbids absence in a column where it would be meaningless, and a sensible <b>DEFAULT</b> fills a value at insert time so the NULL never appears. Deciding, column by column, between "absence is allowed and means X" and "absence is forbidden" is the real work of modelling with NULL.`,
      ],
      callout: { kind: 'tip', text: 'IS NULL to test, COALESCE to substitute, NOT NULL + DEFAULT to prevent. Reach for a constraint before a workaround — the cleanest NULL is the one that can never occur.' },
      aside: [
        { kind: 'practice', text: `<code>COALESCE(col, default)</code> is SQL-standard and portable. Engines also ship their own: <code>ISNULL</code> (SQL&nbsp;Server), <code>NVL</code> (Oracle), <code>IFNULL</code> (MySQL) — reach for <code>COALESCE</code> unless you need the vendor one, so the query survives a migration.` },
        { kind: 'gotcha', text: `Adding a <code>NOT NULL</code> column with a constant <code>DEFAULT</code> to a huge table once rewrote every row. Postgres 11+ records a constant default as metadata, making it near-instant — but a <em>volatile</em> default (like <code>now()</code>) still forces the full rewrite.` },
      ],
      changes: ['+ NOT NULL on required columns', '+ DEFAULT for insert-time values', '~ IS NULL / COALESCE in queries'],
      metrics: { attributes: 6, columns: 6, constraints: 3, integrity: 88 },
      scene: { view: 'handling', note: 'NOT NULL and DEFAULT constraints keep absence out where it has no meaning.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Model absence deliberately',
      body: [
        `NULL is the model’s word for <b>unknown or not applicable</b>. It brings a third truth value — <b>UNKNOWN</b> — so comparisons against it never match, keys treat it strictly, and aggregates quietly pass it by. None of this is avoidable; all of it is predictable once you stop reading NULL as zero.`,
        `So the modeller decides, for every column, two things: is NULL <em>allowed</em> here, and if so, what does it <em>mean</em>? Forbid it with <code>NOT NULL</code> where absence is nonsense; allow it deliberately where "we don’t know yet" is a real state; and query it with <code>IS NULL</code> and <code>COALESCE</code> rather than operators that will silently lie.`,
      ],
      callout: { kind: 'insight', text: 'Decide per column: is absence allowed, and what does it mean? NULL handled deliberately is a feature; NULL by accident is a bug waiting in every query.' },
      aside: [
        { kind: 'practice', text: `Where NULL is legitimately common, a <em>partial index</em> keeps the index small: <code>CREATE INDEX ON t (col) WHERE col IS NOT NULL;</code> in Postgres indexes only the present values, so a mostly-empty column does not carry a mostly-empty index.` },
        { kind: 'gotcha', text: `A <code>CHECK</code> constraint passes when its condition is UNKNOWN, so <code>CHECK (age &gt; 0)</code> silently accepts a NULL <code>age</code> — the check only rejects rows that evaluate to FALSE. If absence is not allowed, add <code>NOT NULL</code> as well; the CHECK alone will not stop it.` },
      ],
      metrics: { attributes: 6, columns: 6, constraints: 3, integrity: 92 },
      scene: { view: 'recap', note: 'Unknown values, three-valued logic, and IS NULL — absence, modelled on purpose.' },
    },
  ],
};
