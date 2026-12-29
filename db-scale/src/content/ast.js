/* content/ast.js — the "AST" lesson (Query Engine), as DATA. Same shape as
   content/dbms.js: each step is { chapter, short, title, body[], callout,
   changes?, metrics, scene }. `scene` is consumed by db/ast-scene.js. */

export const astLesson = {
  id: 'ast',
  title: 'AST',
  group: 'Query Engine',
  summary: 'The Abstract Syntax Tree — the parse tree distilled to pure meaning, with every keyword and comma thrown away so the rest of the engine has one clean shape to work on.',
  minutes: 7,
  level: 'beginner',
  metrics: ['nodes', 'ops', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why the verbose parse tree is distilled into an AST', step: 0 },
    { text: 'What gets dropped: keywords, punctuation, pure noise', step: 1 },
    { text: 'AST nodes as operations and operands', step: 2 },
    { text: 'Why a compact tree is cheaper to analyze and transform', step: 3 },
    { text: 'One canonical AST feeds every later stage', step: 4 },
  ],

  check: {
    q: `The AST for <code>WHERE (a + b) * c &gt; 10</code> drops the ( and ) tokens. How does it still compute (a + b) first?`,
    answer: 0,
    options: [
      { text: `Grouping becomes shape: + is a child of the * node`, why: `Right. The parentheses change the result, so the AST keeps that grouping as tree structure even though the literal tokens are gone.` },
      { text: `It keeps the parentheses as leaves, like the parse tree does`, why: `The AST throws away punctuation tokens. What survives is structure, not the ( and ) characters themselves.` },
      { text: `It does not need to: arithmetic is evaluated left to right`, why: `Left to right would compute a + (b * c) here because * binds tighter. Without the grouping the meaning would change.` },
      { text: `A flag on the + node tells the executor to evaluate it first`, why: `There is no such flag. Evaluation order falls out of the tree itself: a child is computed before its parent uses it.` },
    ],
  },

  steps: [
    { // 0 — DISTILL
      chapter: 'technique', short: 'Distill',
      title: 'From parse tree to AST',
      body: [
        `The parser hands back a <span class="term">parse tree</span> that mirrors the grammar exactly — every rule and every token is a node, keywords and commas included. It is faithful, but far too bulky to work with.`,
        `So the engine distills it into an <span class="term">Abstract Syntax Tree</span>: the same query, stripped down to the handful of nodes that actually carry meaning. The verbose tree on the left collapses into the compact tree on the right.`,
      ],
      callout: { kind: 'insight', text: 'The AST is the parse tree with the syntactic noise boiled off. Same meaning, a fraction of the nodes.' },
      aside: [
        { kind: 'practice', text: `Spark's <b>Catalyst</b> optimizer is built on exactly this idea: queries become a tree of case-class nodes (a <code>LogicalPlan</code>), and every analysis and optimization rule is a tree-to-tree transform over that one immutable structure.` },
        { kind: 'gotcha', text: `"Abstract" does not mean "lossy for meaning" — a well-built AST keeps source positions on its nodes so errors can still point at line and column, even though the comma and keyword tokens are gone.` },
      ],
      metrics: { nodes: 22, ops: 3, latency: 6 },
      scene: { view: 'distill', note: 'A ~20-node parse tree distils into a ~5-node AST.' },
    },
    { // 1 — DROP THE NOISE
      chapter: 'technique', short: 'Drop noise',
      title: 'Throw away the syntax',
      body: [
        `What disappears? Everything that was only there to <em>spell</em> the query: the words <code>SELECT</code>, <code>FROM</code>, <code>WHERE</code>, the commas, the parentheses. They told the parser how to read the text; they carry no information once the structure is known.`,
        `What survives is the <b>shape</b> — which operation sits above which, and what each one refers to.`,
      ],
      callout: { kind: 'tip', text: 'Keywords and punctuation are scaffolding. Once the tree is built, the scaffolding comes down.' },
      aside: [
        { kind: 'practice', text: `Dropping the <code>SELECT</code>/<code>FROM</code>/<code>WHERE</code> words is safe because the node's <em>type</em> now carries that information: a projection node is a projection whether or not the keyword survives, so the token is pure redundancy.` },
        { kind: 'gotcha', text: `Not every parenthesis is noise. The pair in <code>(a + b) * c</code> changes the result, so the AST must preserve that grouping as tree <em>shape</em> even though the literal <code>(</code> and <code>)</code> tokens are thrown away.` },
      ],
      changes: ['- SELECT / FROM / WHERE tokens', '- commas & parentheses', '~ keep only structure'],
      metrics: { nodes: 12, ops: 3, latency: 5 },
      scene: { view: 'noise', note: 'Keyword and punctuation nodes are dropped; structure remains.' },
    },
    { // 2 — SEMANTIC NODES
      chapter: 'technique', short: 'Semantic',
      title: 'Nodes are operations and operands',
      body: [
        `Each AST node now means something concrete. A <b>Select</b> (projection) node sits on top, holding the column list. Below it a <b>Filter</b> node carries the <code>WHERE</code> predicate, and under that a <b>Join</b> node ties the two tables together on their key.`,
        `The leaves are the operands — the base tables <code>users</code> and <code>orders</code>. Read top-to-bottom, the tree already describes <em>what</em> the query means.`,
      ],
      callout: { kind: 'insight', text: 'Interior nodes = operations (project, filter, join). Leaves = operands (tables, columns, literals).' },
      aside: [
        { kind: 'practice', text: `This operation/operand shape is what makes the AST straightforward to lower into relational algebra next: a Select node becomes <code>π</code>, a Filter becomes <code>σ</code>, a Join becomes <code>⋈</code> — close to a one-to-one mapping.` },
        { kind: 'gotcha', text: `The SQL <code>SELECT</code> keyword maps to a <em>projection</em> (<code>π</code>), not a selection — in relational algebra <span class="term">selection</span> (<code>σ</code>) is the row filter, the opposite of what the English word suggests. The mismatch trips up almost everyone once.` },
      ],
      metrics: { nodes: 5, ops: 3, latency: 4 },
      scene: { view: 'semantic', note: 'Select → Filter → Join over the two base tables.' },
    },
    { // 3 — COMPACT
      chapter: 'technique', short: 'Compact',
      title: 'Small is cheap to work with',
      body: [
        `The payoff is size. A parse tree for this one query is roughly twenty nodes; its AST is about five. Every later stage — name resolution, type checking, planning, optimization — has to <em>walk</em> this tree, often many times.`,
        `A tree that is four times smaller is four times cheaper to traverse and transform. Compactness here pays off through the whole rest of the pipeline.`,
      ],
      callout: { kind: 'tip', text: 'The AST is walked again and again downstream. Shrinking it once makes every later pass faster.' },
      aside: [
        { kind: 'practice', text: `The walks add up: name resolution, type checking, and each optimizer rule is its own traversal, so an optimizer may visit the tree dozens of times for one query — every node you removed is multiplied across all of them.` },
        { kind: 'gotcha', text: `Node <em>count</em> is the lever, not raw text length. A tidy-looking query with a deeply nested subquery or a long <code>CASE</code> can produce a far bigger AST than a visually longer but flat one.` },
      ],
      metrics: { nodes: 5, ops: 3, latency: 3 },
      scene: { view: 'compact', note: 'About five meaningful nodes instead of twenty.' },
    },
    { // 4 — UNIFORM INPUT
      chapter: 'technique', short: 'Uniform',
      title: 'One shape everything downstream speaks',
      body: [
        `Crucially, the AST is a <span class="term">canonical</span> form. The analyzer, the logical planner and the optimizer are all written against this one data structure — they don't care whether the query came from a REPL, a prepared statement, or an ORM.`,
        `Define the AST once, and every stage after parsing shares a single, well-understood input.`,
      ],
      callout: { kind: 'insight', text: 'The AST is the contract between the front-end (parsing) and the back-end (planning). One shape, many consumers.' },
      aside: [
        { kind: 'practice', text: `Apache <b>Calcite</b> leans on this contract to serve dozens of query frontends: SQL, and other dialects, all parse into one relational tree, so a single optimizer and many execution backends can be reused across systems like Flink, Beam and Druid.` },
        { kind: 'gotcha', text: `One canonical shape only holds if every frontend normalizes to it. A dialect-specific construct that sneaks a non-canonical node into the tree forces every downstream pass to special-case it — the usual way a clean IR rots.` },
      ],
      changes: ['+ analyzer reads the AST', '+ planner reads the AST', '+ optimizer reads the AST'],
      metrics: { nodes: 5, ops: 3, latency: 3 },
      scene: { view: 'uniform', note: 'Analyzer, planner and optimizer all consume the same AST.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The query’s working form',
      body: [
        `The AST is the query as the database actually thinks about it: a small tree of operations over operands, free of the text it was written in. Parsing produced it; everything interesting happens to it next.`,
        `From here the engine resolves names against the catalog, turns the tree into a logical plan, and lets the optimizer reshape that plan for speed — all on top of this one canonical structure.`,
      ],
      callout: { kind: 'insight', text: 'Text → tokens → parse tree → AST. The AST is where parsing ends and query planning begins.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL the analogue of this handoff is the resolved <code>Query</code> node that parse analysis produces; the rewriter (view and rule expansion) and then the planner both consume it, exactly as the logical planner consumes the AST here.` },
        { kind: 'gotcha', text: `Name resolution happens <em>after</em> the AST exists, against the catalog — so the same AST shape can be valid in one database and fail in another where a referenced table or column doesn't exist. Structure is portable; binding is not.` },
      ],
      metrics: { nodes: 5, ops: 3, latency: 3 },
      scene: { view: 'recap', note: 'The canonical AST — the handoff from parsing to planning.' },
    },
  ],
};
