/* content/graph-vs-relational.js — "Graph vs Relational Traversal", as DATA. The
   hero contrast of the module: the same deep-relationship question answered by
   self-joins (an index probe per row per hop) vs a graph traversal (a pointer step per edge). */

export const graphVsRelationalLesson = {
  id: 'graph-vs-relational',
  title: 'Graph vs Relational Traversal',
  group: 'Graph & Semantic Models',
  summary: 'The same relationship question is a pile of self-joins in a relational store and a hop-by-hop walk in a graph. Both touch the same growing frontier, but each relational hop pays an index probe and join machinery per row where the graph follows a stored pointer — index-free adjacency — so the gap compounds with depth.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['depth', 'joins', 'hops', 'latency'],
  legend: [],
  goals: [
    { text: 'Deep relationship questions stress the model’s traversal cost', step: 0 },
    { text: 'Relational: each hop is another self-join, an index probe per frontier row', step: 1 },
    { text: 'Graph: each hop follows stored pointers — cost per edge touched', step: 2 },
    { text: 'Both grow with the frontier; the per-hop cost gap compounds with depth', step: 3 },
    { text: 'Index-free adjacency is why: nodes point straight at their edges', step: 4 },
    { text: 'Match the model to the query depth, not just the data', step: 5 },
  ],

  check: {
    q: `Almost every query in your app is one hop: “list this user’s followers” or “join orders to their customer”. A teammate proposes moving to a graph database because the data is “highly relational”. What does the lesson suggest?`,
    answer: 2,
    options: [
      { text: `Move: a graph hop costs O(1), so the graph is always faster than a join.`, why: `At one or two hops a well-indexed relational store often matches or beats a graph. The cheaper hop only adds up to a large margin at depth.` },
      { text: `Move: a graph avoids the fan-out that makes multi-hop joins explode in size.`, why: `Both models fan out across the same growing frontier. The graph pays less per step, but it touches the same neighbourhood.` },
      { text: `Stay relational: one-hop queries gain little; the graph’s advantage grows with depth.`, why: `Right. All data has relationships. A graph earns its place when queries walk them to variable or deep depth, not when they make a single join.` },
      { text: `Move: with index-free adjacency, even finding the starting user needs no index lookup.`, why: `Finding the starting node still uses a label and property index. Index-free adjacency speeds the hops after that, not the first lookup.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'A deep question',
      title: 'Friends of friends of friends',
      body: [
        `Take a question that is all about relationships: “who are the friends-of-friends-of-friends of Ada?” The <em>data</em> is the same in both worlds — people and a <code>friendship</code> relationship — but the <b>cost of answering</b> depends entirely on how each model follows that relationship to depth three.`,
        `This is the question that separates the two models. A single-hop lookup (“Ada’s direct friends”) is cheap everywhere; it is the <b>depth</b> that exposes the difference. Watch what each model has to do as the hop count climbs.`,
      ],
      callout: { kind: 'insight', text: 'Shallow questions look the same in every store. Depth is the stress test that tells graph and relational apart.' },
      aside: [
        { kind: 'practice', text: `Friends-of-friends is the canonical graph benchmark — the <span class="term">LDBC Social Network Benchmark</span> exists precisely to measure deep-traversal queries, and vendors publish results against it. "Depth" here is the hop count in a Cypher pattern like <code>(a)-[:FRIEND*3]-(b)</code> versus a three-way SQL self-join.` },
        { kind: 'gotcha', text: `"Relationships" alone don't demand a graph — a star-schema join of fact-to-dimension is one hop and relational handles it beautifully. The stress test isn't whether data <em>has</em> relationships (all data does) but whether your <b>queries walk them</b> to variable, unbounded depth.` },
      ],
      metrics: { depth: 3, joins: 0, hops: 0, latency: 0 },
      scene: { view: 'question', note: 'The same question — friends-of-friends-of-friends — asked of both a relational and a graph model.' },
    },
    { // 1 — relational: self-joins
      chapter: 'problem', short: 'Self-join per hop',
      title: 'Relational: one self-join per hop',
      body: [
        `In a relational store, friendship lives in a <code>friends(a_id, b_id)</code> table. Each hop outward is <b>another self-join</b> of that table onto itself: friends ⋈ friends gives friends-of-friends, a third join gives the next ring. Three hops is a three-way self-join, and the query grows a new <code>JOIN</code> clause for every level of depth.`,
        `Worse, each hop finds its rows by <b>probing an index</b> on <code>a_id</code> — an O(log n) lookup for every row in the current frontier (or a scan of the whole table if there is no index). The intermediate result sets balloon — thousands of friends-of-friends, then millions at the next ring — and the planner must materialize, hash or sort-merge, and de-duplicate them. The frontier grows just as it would in any traversal; what hurts is that <em>every row of it</em> pays a lookup into the full table plus the join machinery.`,
      ],
      callout: { kind: 'warn', text: 'Every extra hop is another self-join, and every row of the growing frontier pays an index probe into the friends table. Depth-N relationships mean an N-way join over exploding intermediate sets.' },
      aside: [
        { kind: 'practice', text: `For unbounded depth you can't even write a fixed N-way join — you need a <span class="term">recursive CTE</span>:&nbsp;<code>WITH RECURSIVE reach AS (SELECT b_id FROM friends WHERE a_id = :ada UNION SELECT f.b_id FROM friends f JOIN reach r ON f.a_id = r.b_id) SELECT * FROM reach;</code> It works, but each iteration joins the new frontier back to <code>friends</code> and the working set grows per level.` },
        { kind: 'gotcha', text: `The real killer isn't the join count, it's <b>intermediate-set explosion</b>: with roughly 150 friends each (about Dunbar's number), depth 3 fans out to on the order of 150³ ≈ 3.4&nbsp;million candidate rows before de-duplication, most thrown away. The planner must materialize and hash those rows whether or not the final answer is small. A graph walk faces the same fan-out — it just steps through it pointer by pointer instead of building join sets.` },
      ],
      changes: ['~ friends ⋈ friends ⋈ friends ⋈ friends', '! intermediate sets explode with depth'],
      metrics: { depth: 3, joins: 3, hops: 0, latency: 420 },
      scene: { view: 'joins', note: 'Each hop adds another self-join on the friends table, probed per frontier row; intermediate result sets balloon with depth.' },
    },
    { // 2 — graph: traversal
      chapter: 'solution', short: 'A hop is a step',
      title: 'Graph: each hop is a pointer step',
      body: [
        `In a graph, Ada is a node that holds <b>direct references to her friendship edges</b>. Finding her friends is reading that list; finding <em>their</em> friends is following each of those nodes’ edge lists in turn. A traversal walks outward ring by ring, touching only the nodes actually reachable — never the whole table.`,
        `Each step along an edge is a <b>pointer dereference</b> with no index lookup, so its cost does not depend on how many people are in the database. The walk still fans out — with ~150 friends each, three hops reach millions of paths — so total cost grows with the <em>neighbourhood touched</em> (roughly branching factor to the power of depth), not with the size of the data set. That is the same frontier the joins touch; what is cheaper is every single step.`,
      ],
      callout: { kind: 'tip', text: 'A traversal follows references from node to node. Cost scales with the neighbourhood you touch, not with the table you ignore.' },
      aside: [
        { kind: 'tryit', text: `The same reach in Cypher is a <span class="term">variable-length pattern</span>:&nbsp;<code>MATCH (ada:Person {name:'Ada'})-[:FRIEND*1..3]-(fof) RETURN DISTINCT fof</code>. The <code>*1..3</code> walks one to three hops out from Ada's own edge list, touching only reachable nodes — no table scan, no growing join set.` },
        { kind: 'gotcha', text: `A variable-length pattern with no upper bound (<code>[:FRIEND*]</code>) over a cyclic, densely connected component can still visit an enormous neighbourhood — traversal is cheap <em>per hop</em>, not per query. Bound the depth (<code>*1..4</code>) and name the relationship types, or "cheap per hop" multiplies into a very large number.` },
      ],
      changes: ['+ walk edges ring by ring', '~ cost ∝ nodes reached, not table size'],
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'traverse', note: 'Ada → friends → friends-of-friends → depth 3 — a walk that touches only the reachable nodes.' },
    },
    { // 3 — the crossover
      chapter: 'tradeoff', short: 'The crossover',
      title: 'Both fan out; the per-hop gap compounds',
      body: [
        `Plot cost against depth and the two curves diverge. <b>Both</b> climb with the frontier — roughly branching factor to the power of depth — because both must touch every reachable friend. But the relational curve carries a heavier price per row at every hop: an O(log n) index probe plus materializing, hashing and de-duplicating intermediate sets. Multiply that by a frontier that grows a hundredfold per ring and by four or five hops the query is impractical on a large table, while the traversal, paying only a pointer step per edge, is still answering.`,
        `For one or two hops the difference is small, and a well-indexed relational database is perfectly fine. The gap opens at depth. If your questions routinely go three, four, five hops — social reach, dependency chains, fraud rings, access inheritance — the graph is not a different complexity class, but its cheaper hop compounds into a large practical margin — and its query language expresses a variable-depth walk that SQL needs a recursive CTE for.`,
      ],
      callout: { kind: 'insight', text: 'One hop: a tie. Deep hops: both curves rise with the frontier, but the join pays an index probe and set machinery per row, so its curve rises far faster.' },
      aside: [
        { kind: 'practice', text: `Neo4j's widely-cited benchmark (from the O'Reilly book <em>Graph Databases</em>, Robinson/Webber/Eifrem) ran friends-of-friends on about a million people: relational time stayed usable at depth 2–3 but grew to effectively intractable by depth 5, while the graph still answered depth 5 in about two seconds. The curves don't just separate — they cross into different usability.` },
        { kind: 'gotcha', text: `The crossover means "which is faster" has no single answer — at depth 1–2 a well-indexed relational store often <em>beats</em> a graph, since a hash join over a cached table is extremely fast. Benchmarks that only test deep queries flatter graphs; ones that only test shallow queries flatter relational. Match the test to your real depth.` },
      ],
      metrics: { depth: 5, joins: 5, hops: 5, latency: 18 },
      scene: { view: 'crossover', note: 'Cost vs depth: both curves rise with the frontier, but the self-join curve — an index probe per row per hop — rises far faster.' },
    },
    { // 4 — index-free adjacency
      chapter: 'technique', short: 'Index-free adjacency',
      title: 'Why: index-free adjacency',
      body: [
        `The mechanism behind the cheaper hop has a name: <span class="term">index-free adjacency</span>. In a graph store, every node holds <b>direct, physical pointers to its edges and neighbours</b> — no global index lookup is needed to find them. Stepping to a neighbour is dereferencing a pointer, which is O(1) no matter how large the graph.`,
        `A relational store has no such adjacency: a “neighbour” is found by <em>looking up a value in an index</em>, an O(log n) probe that must be repeated for every row at every hop. Index-free adjacency trades that per-hop index cost for a one-time cost of storing the connections physically — which is exactly the bet a graph model makes.`,
      ],
      callout: { kind: 'tip', text: 'Index-free adjacency: a node stores pointers straight to its edges, so a hop is a dereference — not an index probe repeated per row.' },
      aside: [
        { kind: 'practice', text: `<span class="term">Index-free adjacency</span> is Neo4j's term for storing each node with direct pointers to its relationship records, so a hop is a dereference. Not every "graph database" works this way — <code>Amazon Neptune</code> and <code>JanusGraph</code> layer a graph API over an indexed backing store (JanusGraph over Cassandra or HBase), trading pure index-free adjacency for horizontal scale.` },
        { kind: 'gotcha', text: `Index-free adjacency speeds <em>traversal</em>, but it isn't free everywhere: finding the <em>starting</em> node still needs an index lookup (<code>MATCH (a:Person {name:'Ada'})</code> uses a label+property index), and a <b>supernode</b> with millions of edges makes a single "cheap" hop expensive. The O(1) hop assumes a modest degree.` },
      ],
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'adjacency', note: 'Index-free adjacency: a node points directly at its edges, so each hop is a pointer dereference, not an index probe.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Match the depth',
      title: 'Match the model to the query depth',
      body: [
        `The same relationship, modelled two ways, answers at two very different costs. Both walk the same growing neighbourhood, but a relational hop pays an index probe and join machinery for every row in it, while a graph hop follows a stored pointer — so the per-hop gap compounds with depth. The crossover is <b>depth</b>: shallow questions favour neither, deep ones favour the graph decisively.`,
        `So the choice is not “graphs are faster” — it is <b>match the model to the shape of the query</b>. Keep set-oriented, aggregate, shallow work relational; move deep, variable-length, relationship-walking work to a graph. The remaining lessons build the graph side out: RDF triples, ontologies, entity resolution and knowledge graphs.`,
      ],
      callout: { kind: 'insight', text: 'Both fan out with depth; the join pays more per hop, and that gap compounds. Choose the model by how deep your relationship questions go.' },
      aside: [
        { kind: 'practice', text: `In practice teams go <span class="term">polyglot</span>: keep the system of record relational (<code>Postgres</code>) for transactions and aggregates, and sync the relationship-heavy slice into a graph (<code>Neo4j</code>) for deep queries. The graph is often a derived read model, not the only store — each engine matched to the query shape it wins.` },
        { kind: 'gotcha', text: `"Deep traversal" is the deciding factor, but it's narrower than it sounds — many apps never query past one or two hops, so adopting a graph for them adds an engine without the payoff. Reach for a graph when variable-depth, relationship-walking questions are <em>central and frequent</em>, not because the data merely has foreign keys.` },
      ],
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'recap', note: 'Traversal vs join: the same question, a pointer step vs an index probe per hop — a gap decided by the depth of the relationships.' },
    },
  ],
};
