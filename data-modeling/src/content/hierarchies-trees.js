/* content/hierarchies-trees.js — "Modeling Hierarchies & Trees", as DATA. Org
   charts, category trees, bills-of-materials, threaded comments, file systems: the
   relational pain (adjacency list + recursive CTEs, closure tables) vs the graph,
   where a hierarchy is native — parent→child edges walked as a subtree traversal.
   Its scene lives on the graph canvas (engine/graph2d.js). */

export const hierarchiesTreesLesson = {
  id: 'hierarchies-trees',
  title: 'Modeling Hierarchies & Trees',
  group: 'Graph & Semantic Models',
  summary: 'Hierarchies — org charts, category trees, bills-of-materials, threaded comments, file systems — are awkward relationally: adjacency lists need recursive CTEs, closure tables trade heavy writes for fast reads. In a graph a tree is native: parent→child edges, and descendants are a variable-length traversal.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['depth', 'vertices', 'edges', 'paths'],
  legend: [],
  goals: [
    { text: 'A hierarchy is a tree: nodes with one parent, many children', step: 0 },
    { text: 'Relational adjacency list (parent_id) needs recursive CTEs to walk', step: 1 },
    { text: 'The closure table trades heavy writes for fast ancestor/descendant reads', step: 2 },
    { text: 'In a graph a tree is native: descendants are a variable-length traversal', step: 3 },
    { text: 'Multiple parents make a DAG — trees can\'t, graphs can', step: 4 },
    { text: 'Model the hierarchy as edges; walk up for ancestors, down for descendants', step: 5 },
  ],

  check: {
    q: `Categories are stored as <code>category(id, parent_id)</code> and read with a recursive CTE. Now “Gaming Laptops” must sit under both “Laptops” and “Gaming”. Which change does the lesson point to?`,
    answer: 2,
    options: [
      { text: `Switch to nested sets, which give fast subtree reads and need no recursive query.`, why: `Nested sets encode a single path per node, so they assume exactly one parent. They cannot represent a category with two parents.` },
      { text: `Add a <code>second_parent_id</code> column next to <code>parent_id</code> and follow both in the CTE.`, why: `That handles two parents but not three, and every recursive query must now follow both columns. The lesson moves parentage into its own table instead.` },
      { text: `Store parentage in an edge table <code>(parent_id, child_id)</code>; count shared descendants once.`, why: `Right. A single <code>parent_id</code> holds one parent; an edge table can hold many. The recursive CTE still works, but shared descendants must be counted once.` },
      { text: `Nothing: a recursive CTE already handles a DAG, as long as the hierarchy has no cycles.`, why: `The CTE could walk a DAG, but the table cannot store one: a single <code>parent_id</code> column has room for only one parent per row.` },
    ],
  },

  steps: [
    { // 0 SETUP — a tree
      chapter: 'setup', short: 'A hierarchy is a tree',
      title: 'Org charts, categories, file trees',
      body: [
        `So much data is a <span class="term">hierarchy</span>: an org chart, a category tree, a bill-of-materials, threaded comments, a file system. Each has a <b>root</b>, and every other node has exactly one <b>parent</b> and any number of <b>children</b> — a <code>CEO</code> over <code>VPs</code> over <code>managers</code>, or <code>Electronics</code> over <code>Phones</code> over <code>Cases</code>.`,
        `Drawn as a graph it is obvious: nodes connected by <code>:PARENT_OF</code> edges fanning downward. The hard questions are about <em>reach</em> — "everyone under this VP", "the full path to this file", "every part in this assembly" — which means walking the tree up or down to an unknown depth.`,
      ],
      callout: { kind: 'insight', text: 'A hierarchy is a tree: one root, every node one parent and many children. The useful questions are about subtrees and paths.' },
      aside: [
        { kind: 'practice', text: `Some SQL engines offer native hierarchy types: SQL Server's <code>hierarchyid</code> stores a materialized path per row, and Postgres's <code>ltree</code> extension stores labeled paths like <code>'CEO.VP.Manager'</code> with ancestor/descendant operators (<code>@&gt;</code>, <code>&lt;@</code>). Both bake the path into the row so a subtree becomes an indexed prefix match.` },
        { kind: 'gotcha', text: `"One parent, many children" is the tree assumption, and real data breaks it constantly — a file with hard links, a category under two parents, an employee with a dotted-line manager. Model a strict tree and the first multi-parent case forces a schema change, so check up front whether you truly have a tree or a <b>DAG</b>.` },
      ],
      metrics: { depth: 2, vertices: 7, edges: 6, paths: 6 },
      scene: { view: 'tree', note: 'A three-level tree — root, children, grandchildren — connected by parent→child edges.' },
    },
    { // 1 PROBLEM — adjacency list + recursive CTE
      chapter: 'problem', short: 'Adjacency list',
      title: 'Relational: parent_id and recursive CTEs',
      body: [
        `The standard relational model is the <span class="term">adjacency list</span>: a self-referencing foreign key, <code>node(id, parent_id)</code>. It is wonderfully simple to store and to insert — one column points each row at its parent. The trouble starts when you <b>query reach</b>.`,
        `"All descendants of the CEO" cannot be written as a fixed join, because you don't know the depth. You need a <b>recursive common table expression</b> (<code>WITH RECURSIVE</code>) that re-queries the table level by level until it stops finding children. It works, but it is verbose, and each level is <em>another join back to the table</em> (an index probe per row if <code>parent_id</code> is indexed, a scan if not) — slow for deep trees or large subtrees.`,
      ],
      callout: { kind: 'warn', text: 'Adjacency list (parent_id self-FK) is trivial to write but needs a recursive CTE to read a subtree — another join per level.' },
      aside: [
        { kind: 'tryit', text: `The adjacency list's read tool is <code>WITH RECURSIVE</code>:&nbsp;<code>WITH RECURSIVE sub AS (SELECT id, parent_id FROM node WHERE id = :ceo UNION ALL SELECT n.id, n.parent_id FROM node n JOIN sub ON n.parent_id = sub.id) SELECT * FROM sub;</code> One anchor row, then repeatedly join children until none remain.` },
        { kind: 'gotcha', text: `Recursive CTEs are standard SQL but not uniform — MySQL only gained <code>WITH RECURSIVE</code> in 8.0, Oracle long used its own <code>CONNECT BY</code> syntax instead, and a missing termination condition can loop forever on cyclic data. The "simple" adjacency list pushes all its complexity into the read query.` },
      ],
      changes: ['~ node(id, parent_id) — one self-FK', '! subtree query needs WITH RECURSIVE'],
      metrics: { depth: 3, vertices: 7, edges: 6, paths: 4 },
      scene: { view: 'adjacency', note: 'Adjacency list: a parent_id self-FK; "all descendants" needs a recursive CTE that re-joins the table per level.' },
    },
    { // 2 TECHNIQUE — closure table
      chapter: 'technique', short: 'Closure table',
      title: 'The closure table workaround',
      body: [
        `The classic relational fix is the <span class="term">closure table</span>: a second table that stores <b>every ancestor–descendant pair</b>, not just direct parents — <code>(ancestor, descendant, depth)</code>. With it, "all descendants of X" is a single indexed lookup <code>WHERE ancestor = X</code>; no recursion at all. Reads become trivial and fast.`,
        `The cost is on <b>writes</b>: inserting one node under a subtree means adding a row for <em>every</em> ancestor above it, and moving a subtree rewrites many rows. It is the general shape of the relational trade — <code>materialized path</code> and <code>nested sets</code> make similar bargains — buy fast reads with expensive, denormalized writes.`,
      ],
      callout: { kind: 'tip', text: 'Closure table: store every ancestor–descendant pair. Reads are one lookup; writes cascade. Fast-read vs heavy-write, the relational trade.' },
      aside: [
        { kind: 'practice', text: `The four classic patterns trade differently: <b>adjacency list</b> (cheap writes, recursive reads), <b>materialized path</b> (store <code>'1/4/9/'</code>, read by <code>LIKE '1/4/%'</code>), <b>nested sets</b> (left/right numbering — fast subtree reads, but an insert renumbers much of the tree), and the <span class="term">closure table</span> (fast reads, write cost proportional to depth). Closure tables are usually the best all-round pick.` },
        { kind: 'gotcha', text: `A closure table's size is <em>not</em> the node count — it's one row per ancestor–descendant pair, so a balanced tree of N nodes holds on the order of N·log(N) closure rows and a deep chain holds O(N²). Moving a subtree deletes and reinserts every pair beneath it. You buy one-lookup reads with a table that can dwarf the original.` },
      ],
      changes: ['+ closure(ancestor, descendant, depth)', '~ fast reads · writes cascade up the tree'],
      metrics: { depth: 3, vertices: 7, edges: 12, paths: 12 },
      scene: { view: 'closure', note: 'A closure table stores every ancestor–descendant pair — one lookup to read a subtree, but writes cascade.' },
    },
    { // 3 SOLUTION — graph native
      chapter: 'solution', short: 'Native in a graph',
      title: 'In a graph, a tree is native',
      body: [
        `A tree <em>is</em> a graph, so a graph store needs no workaround. Model <code>:PARENT_OF</code> edges and the hierarchy is stored directly. "All descendants of the CEO" is a <span class="term">variable-length traversal</span> downward: <code>(ceo)-[:PARENT_OF*]->(d)</code> — follow child edges as far as they go, touching only the subtree.`,
        `Ancestors are the same walk <b>upward</b>; the path to a node is the trail of the traversal. Cost is <code>O(subtree)</code> — proportional to the answer, with no recursion gymnastics, no closure table to maintain, and no join per level. The structure you store is the structure you query.`,
      ],
      callout: { kind: 'insight', text: 'A tree is a graph: descendants = traverse down, ancestors = traverse up, path = the trail. O(subtree), no recursion, no closure table.' },
      aside: [
        { kind: 'tryit', text: `In Cypher the whole closure table vanishes:&nbsp;<code>MATCH (ceo:Employee {name:'Ada'})-[:PARENT_OF*]->(d) RETURN d</code> walks every descendant to any depth, and reversing the arrow (<code>&lt;-[:PARENT_OF*]-</code>) gives ancestors. The path to a node is just the matched trail — no second table to maintain.` },
        { kind: 'gotcha', text: `"Native tree" still needs guards: an unbounded <code>*</code> over data that accidentally contains a cycle (a reporting loop) can traverse forever unless the engine dedupes nodes, and a very deep or bushy subtree is still O(subtree) — which can be large. Native doesn't mean cost-free; bound the depth where the tree might be dirty.` },
      ],
      changes: ['+ (node)-[:PARENT_OF*]->(descendant)', '~ cost O(subtree), writes stay cheap'],
      metrics: { depth: 3, vertices: 7, edges: 6, paths: 3 },
      scene: { view: 'graph-native', note: 'Parent→child edges; "all descendants" is a variable-length traversal down the subtree — O(subtree), no recursion.' },
    },
    { // 4 TRADEOFF — DAGs / multiple parents
      chapter: 'tradeoff', short: 'DAGs & many parents',
      title: 'Beyond trees: DAGs and multiple parents',
      body: [
        `Real hierarchies often <b>break the one-parent rule</b>. A product category can sit under two parents (<code>Gaming Laptops</code> under both <code>Laptops</code> and <code>Gaming</code>); a part is shared by two assemblies; a permission is inherited from several roles. That is no longer a tree — it is a <span class="term">DAG</span> (directed acyclic graph).`,
        `A strict tree model <b>cannot represent this</b> — one <code>parent_id</code> column holds a single parent. Relationally the fix is to move parentage into an <b>edge table</b> <code>node_parent(parent_id, child_id)</code> (or a closure table): a recursive CTE over the edge table walks a DAG just as well, as long as you de-duplicate nodes reached by several paths. In a graph it is a non-event: just add a second <code>:PARENT_OF</code> edge. The same downward traversal still finds every descendant; nothing about the query changes.`,
      ],
      callout: { kind: 'warn', text: 'Trees allow one parent; reality often needs several (a DAG). A single parent_id can\'t — an edge or closure table can, and a graph just adds another edge.' },
      aside: [
        { kind: 'practice', text: `A <span class="term">DAG</span> (directed acyclic graph) is a hierarchy where a node may have several parents but no cycles — bills-of-materials and dependency graphs are the classic cases. Relationally a <b>closure table</b> actually handles a DAG (it's just ancestor–descendant pairs), but <code>nested sets</code> and <code>hierarchyid</code> cannot: their single-path encoding assumes exactly one parent.` },
        { kind: 'gotcha', text: `A DAG breaks subtree <em>counting</em>, not just storage: with multiple parents a descendant is reachable by several paths, so a naive "count all parts under this assembly" double-counts shared parts. Graph traversals must <code>RETURN DISTINCT</code> the nodes, and closure tables can hold duplicate ancestor paths you have to collapse.` },
      ],
      metrics: { depth: 3, vertices: 7, edges: 7, paths: 4 },
      scene: { view: 'dag', note: 'A node with two parents turns the tree into a DAG — a single parent_id can\'t model it; an edge table can, and a graph adds one more edge.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Model the edges',
      title: 'Store the hierarchy as edges, then walk',
      body: [
        `Hierarchies are everywhere, and relationally they force a choice of pain: the simple <b>adjacency list</b> needs recursive CTEs that re-join per level; <b>closure tables</b> (and materialized paths, nested sets) buy fast reads with heavy, cascading writes. Every option is working around the fact that the relational table has no native notion of a path.`,
        `A graph has one. Store <code>:PARENT_OF</code> edges; walk <b>down</b> for descendants, <b>up</b> for ancestors, and read the <b>path</b> straight off the traversal — <code>O(subtree)</code>, cheap writes, and <b>multiple parents</b> (DAGs) for free. When your data is a hierarchy and your questions are about reach, model it as edges and traverse.`,
      ],
      callout: { kind: 'insight', text: 'Relational trees trade write cost for read cost; a graph stores the hierarchy as edges and walks it — descendants down, ancestors up.' },
      aside: [
        { kind: 'practice', text: `Rule of thumb: occasional shallow hierarchy in an existing relational app → <b>adjacency list + recursive CTE</b>, or <code>ltree</code>/<code>hierarchyid</code> if your engine has them. Read-heavy, deep, or DAG-shaped → <b>closure table</b>. Hierarchy central and deep across the whole app → a real graph store. Match the pattern to read/write ratio and depth.` },
        { kind: 'gotcha', text: `Don't reach for a graph database just because you have a tree — a single org chart or category menu is fine as an adjacency list with a recursive CTE, and bolting on <code>Neo4j</code> for it is overkill. The graph wins when hierarchies are deep, multi-parent, and queried constantly, not for one <code>parent_id</code> column.` },
      ],
      metrics: { depth: 3, vertices: 7, edges: 6, paths: 3 },
      scene: { view: 'recap', note: 'A tree as parent→child edges: descendants down, ancestors up, path off the trail — native, with DAGs for free.' },
    },
  ],
};
