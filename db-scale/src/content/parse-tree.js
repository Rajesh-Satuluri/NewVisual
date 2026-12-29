/* content/parse-tree.js — the "Parse Tree" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/parse-tree-scene.js. Rendered through the shared course shell. */

export const parseTreeLesson = {
  id: 'parse-tree',
  title: 'Parse Tree',
  group: 'Query Engine',
  summary: 'The tree the parser hands back — a faithful, verbose mirror of the grammar, where every rule and every token becomes a node.',
  minutes: 7,
  level: 'beginner',
  metrics: ['tokens', 'nodes', 'latency'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why the parse tree mirrors the grammar one-to-one', step: 0 },
    { text: 'Interior nodes are rules; leaves are tokens', step: 1 },
    { text: 'Keywords and punctuation are leaves too', step: 2 },
    { text: 'It is precise but verbose — full of noise', step: 3 },
    { text: 'The engine walks it to read the query’s shape', step: 4 },
  ],

  check: {
    q: `You are building a SQL formatter that re-indents a query but must print every keyword and comma exactly as written. Which tree should it work from?`,
    answer: 3,
    options: [
      { text: `The AST, because it is smaller and faster to walk`, why: `The AST is smaller precisely because the keywords and commas were thrown away, so the formatter would have nothing to print them from.` },
      { text: `The logical plan, because it is the query’s true meaning`, why: `A plan of σ, π and ⋈ keeps meaning and drops spelling. It could not reproduce what the user actually typed.` },
      { text: `Either tree, since both keep a node for every token`, why: `Only the parse tree keeps every token. The AST distils it down to the nodes that carry meaning.` },
      { text: `The parse tree, because every token is one of its leaves`, why: `Right. The concrete parse tree is a lossless record of the tokens, keywords and punctuation included, so it can be printed back out.` },
    ],
  },

  steps: [
    { // 0
      chapter: 'technique', short: 'Concrete tree',
      title: 'A tree shaped like the grammar',
      body: [
        `Once the parser has matched your query against the SQL grammar, it hands back a <span class="term">parse tree</span> — also called the <em>concrete syntax tree</em>. Its shape is the grammar’s shape: every rule the parser applied becomes a branch, every token it consumed becomes a leaf.`,
        `Read top-down, the root is the whole <code>query</code>; under it sit the clauses — <code>selectList</code>, <code>fromClause</code>, <code>whereClause</code> — and under those, the actual words you typed.`,
      ],
      callout: { kind: 'insight', text: 'The parse tree is a structural record of exactly how the grammar derived your query. Nothing is interpreted yet — it is pure shape.' },
      aside: [
        { kind: 'practice', text: `In PostgreSQL this raw tree is a list of <code>RawStmt</code> / <code>SelectStmt</code> C structs whose fields mirror the <code>gram.y</code> productions one-for-one — the bison actions do nothing but allocate a node per rule they reduce.` },
        { kind: 'gotcha', text: `"Parse tree" and "AST" are often used loosely as synonyms, but the concrete tree keeps <em>every</em> token while the AST drops the syntactic ones — a distinction that matters the moment you try to walk either.` },
      ],
      metrics: { tokens: 14, nodes: 28, latency: 2 },
      scene: { view: 'concrete', note: 'One query, derived by the grammar into a tree.' },
    },
    { // 1
      chapter: 'technique', short: 'Rules = nodes',
      title: 'Interior nodes are grammar rules',
      body: [
        `Every <b>interior node</b> is a <span class="term">rule application</span>: the parser decided “here a <code>selectList</code> begins,” or “this is a <code>predicate</code>,” and recorded that choice as a node with children.`,
        `Walk from any interior node to its children and you are reading the grammar production that built it. The tree is, quite literally, the derivation written down.`,
      ],
      callout: { kind: 'tip', text: 'Interior node ⇄ grammar rule. The branching structure IS the sequence of parsing decisions.' },
      aside: [
        { kind: 'practice', text: `This is why the tree is called the <em>derivation</em>: reading the interior nodes top-down replays the exact sequence of grammar productions a bison or ANTLR parser reduced to accept your input.` },
        { kind: 'gotcha', text: `Grammar-shaped nesting can be deeper than the query "feels": an arithmetic expression like <code>a + b * c</code> grows a chain of <code>expr</code>&nbsp;→&nbsp;<code>term</code>&nbsp;→&nbsp;<code>factor</code> nodes purely to encode precedence, long before any value is computed.` },
      ],
      metrics: { tokens: 14, nodes: 28, latency: 2 },
      scene: { view: 'rules', note: 'Each interior node records one grammar rule.' },
    },
    { // 2
      chapter: 'technique', short: 'Tokens = leaves',
      title: 'Leaves are the literal tokens',
      body: [
        `The <b>leaves</b> are the tokens the lexer produced — and <em>all</em> of them survive, not just the interesting ones. Identifiers like <code>name</code> and <code>users</code> are leaves, but so are the keywords <code>SELECT</code>, <code>FROM</code>, <code>WHERE</code> and every stray comma and parenthesis.`,
        `Nothing has been thrown away. The parse tree is a complete, lossless record of the input.`,
      ],
      callout: { kind: 'insight', text: 'A leaf for every token — keywords and punctuation included. The tree can be printed back out as the original query, verbatim.' },
      aside: [
        { kind: 'practice', text: `Lossless token retention is exactly what source-formatting and linting tools need: a <code>pgFormatter</code>-style pretty-printer works off a tree that still holds the commas and keywords, because it has to re-emit them.` },
        { kind: 'gotcha', text: `What a lossless tree does <em>not</em> keep by default is comments and exact whitespace — those are usually dropped by the lexer, so a tree that preserves tokens still cannot round-trip a <code>-- note</code> unless the lexer was told to retain it.` },
      ],
      metrics: { tokens: 14, nodes: 28, latency: 2 },
      scene: { view: 'leaves', note: 'Every token — keyword, name, symbol — is a leaf.' },
    },
    { // 3
      chapter: 'tradeoff', short: 'Verbose',
      title: 'Faithful means bulky',
      body: [
        `That faithfulness is also the problem. The later stages — analysis, planning, optimization — don’t care that you wrote the word <code>SELECT</code> or where the commas fell. They care about <em>meaning</em>: which columns, which tables, which condition.`,
        `A parse tree drags all that syntactic noise along. It is precise, but far too detailed to plan a query against directly.`,
      ],
      callout: { kind: 'warn', text: 'Keywords, separators and nesting that only existed to satisfy the grammar are dead weight downstream. The next step strips them out.' },
      aside: [
        { kind: 'practice', text: `The size gap is real: a concrete tree routinely carries three to five times the nodes of its AST, which is why compilers and query engines almost never optimize against the concrete tree directly — they lower to an AST or IR first.` },
        { kind: 'gotcha', text: `"Verbose" is not "useless": IDEs, autocompletion and refactoring tools deliberately keep the concrete tree <em>because</em> it retains syntax and source positions. Bulk is a cost for the planner but an asset for tooling.` },
      ],
      changes: ['~ keeps every keyword & symbol', '- no meaning extracted yet', '+ 100% faithful to the input'],
      metrics: { tokens: 14, nodes: 28, latency: 2 },
      scene: { view: 'verbose', note: 'Greyed leaves are pure syntax — noise the AST will drop.' },
    },
    { // 4
      chapter: 'technique', short: 'Walk it',
      title: 'The engine walks the tree',
      body: [
        `To make sense of the query, the engine <span class="term">traverses</span> the parse tree — descending from the root into each clause, visiting nodes in order to discover the query’s structure.`,
        `This walk is where the raw tree starts turning into something useful: as it visits nodes, the engine builds the leaner <b>abstract syntax tree</b> you’ll meet next.`,
      ],
      callout: { kind: 'tip', text: 'A tree is only useful if you can walk it. Traversal order is how the engine reads structure out of shape.' },
      aside: [
        { kind: 'practice', text: `PostgreSQL's transform pass (<code>transformStmt</code> and friends) is this walk: it recurses the raw tree clause by clause, and its output is the resolved <code>Query</code> node — the engine's working form, built during traversal, not after.` },
        { kind: 'gotcha', text: `Order matters when you walk for meaning: a <code>FROM</code> clause must be visited before the <code>WHERE</code> that references its columns, or name resolution has nothing to resolve against — which is why engines don't just visit nodes left to right.` },
      ],
      metrics: { tokens: 14, nodes: 28, latency: 3 },
      scene: { view: 'walk', note: 'A traversal threads the whole tree, root to leaves.' },
    },
    { // 5
      chapter: 'recap', short: 'Recap',
      title: 'Precise, but not the working form',
      body: [
        `The parse tree is the parser’s honest output: a complete, grammar-shaped record of your query, with a node for every rule and a leaf for every token.`,
        `Its strength — total fidelity — is also why nothing plans against it directly. In the next lesson we distill it into the <span class="term">abstract syntax tree</span>: same meaning, a fraction of the nodes.`,
      ],
      callout: { kind: 'insight', text: 'Parse tree = faithful & verbose. AST = compact & semantic. The walk from one to the other is where syntax becomes meaning.' },
      aside: [
        { kind: 'practice', text: `Some stacks skip the separate concrete tree entirely: a hand-written recursive-descent parser can emit AST nodes directly as it matches, never materializing the full grammar-shaped tree — a trade of tooling fidelity for speed and simplicity.` },
        { kind: 'gotcha', text: `Don't expect a textbook "parse tree then AST" split in every engine. PostgreSQL's raw parse tree is already fairly abstract, and the clean two-tree picture is more a teaching model than a universal implementation.` },
      ],
      metrics: { tokens: 14, nodes: 28, latency: 2 },
      scene: { view: 'recap', note: 'A faithful tree — ready to be distilled into an AST.' },
    },
  ],
};
