/* content/graph-vs-relational.js — "Graph vs Relational Traversal", as DATA. The
   hero contrast of the module: the same deep-relationship question answered by
   self-joins (cost explodes with depth) vs a graph traversal (constant per hop). */

export const graphVsRelationalLesson = {
  id: 'graph-vs-relational',
  title: 'Graph vs Relational Traversal',
  group: 'Graph & Semantic Models',
  summary: 'The same relationship question is a pile of self-joins in a relational store and a hop-by-hop walk in a graph. As depth grows, joins explode while traversal stays linear — because of index-free adjacency.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['depth', 'joins', 'hops', 'latency'],
  legend: [],
  goals: [
    { text: 'Deep relationship questions stress the model’s traversal cost', step: 0 },
    { text: 'Relational: each hop is another self-join over the whole table', step: 1 },
    { text: 'Graph: each hop is a constant-time step to a neighbour', step: 2 },
    { text: 'As depth grows, joins explode while traversal stays linear', step: 3 },
    { text: 'Index-free adjacency is why: nodes point straight at their edges', step: 4 },
    { text: 'Match the model to the query depth, not just the data', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'A deep question',
      title: 'Friends of friends of friends',
      body: [
        `Take a question that is all about relationships: “who are the friends-of-friends-of-friends of Ada?” The <em>data</em> is the same in both worlds — people and a <code>friendship</code> relationship — but the <b>cost of answering</b> depends entirely on how each model follows that relationship to depth three.`,
        `This is the question that separates the two models. A single-hop lookup (“Ada’s direct friends”) is cheap everywhere; it is the <b>depth</b> that exposes the difference. Watch what each model has to do as the hop count climbs.`,
      ],
      callout: { kind: 'insight', text: 'Shallow questions look the same in every store. Depth is the stress test that tells graph and relational apart.' },
      metrics: { depth: 3, joins: 0, hops: 0, latency: 0 },
      scene: { view: 'question', note: 'The same question — friends-of-friends-of-friends — asked of both a relational and a graph model.' },
    },
    { // 1 — relational: self-joins
      chapter: 'problem', short: 'Self-join per hop',
      title: 'Relational: one self-join per hop',
      body: [
        `In a relational store, friendship lives in a <code>friends(a_id, b_id)</code> table. Each hop outward is <b>another self-join</b> of that table onto itself: friends ⋈ friends gives friends-of-friends, a third join gives the next ring. Three hops is a three-way self-join, and the query grows a new <code>JOIN</code> clause for every level of depth.`,
        `Worse, each join is a <b>set operation over the whole table</b>, matched through an index. The intermediate result sets balloon — thousands of friends-of-friends, then millions at the next ring — and the planner must hash or sort-merge them. The work scales with the <em>size of the table</em> at each hop, not with the handful of answers you actually want.`,
      ],
      callout: { kind: 'warn', text: 'Every extra hop is another self-join over the entire friends table. Depth-N relationships mean an N-way join and exploding intermediate sets.' },
      changes: ['~ friends ⋈ friends ⋈ friends ⋈ friends', '! intermediate sets explode with depth'],
      metrics: { depth: 3, joins: 3, hops: 0, latency: 420 },
      scene: { view: 'joins', note: 'Each hop adds a self-join over the whole friends table; intermediate result sets balloon with depth.' },
    },
    { // 2 — graph: traversal
      chapter: 'solution', short: 'A hop is a step',
      title: 'Graph: each hop is a pointer step',
      body: [
        `In a graph, Ada is a node that holds <b>direct references to her friendship edges</b>. Finding her friends is reading that list; finding <em>their</em> friends is following each of those nodes’ edge lists in turn. A traversal walks outward ring by ring, touching only the nodes actually reachable — never the whole table.`,
        `Each hop is a <b>constant-time pointer dereference</b>, independent of how many people are in the database. The three-hop walk costs roughly three times a one-hop walk, scaled by how many neighbours it fans into — it is proportional to the <em>result</em>, not to the data set. Depth stops being scary.`,
      ],
      callout: { kind: 'tip', text: 'A traversal follows references from node to node. Cost scales with the neighbourhood you touch, not with the table you ignore.' },
      changes: ['+ walk edges ring by ring', '~ cost ∝ nodes reached, not table size'],
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'traverse', note: 'Ada → friends → friends-of-friends → depth 3 — a walk that touches only the reachable nodes.' },
    },
    { // 3 — the crossover
      chapter: 'tradeoff', short: 'The crossover',
      title: 'Joins explode, traversal stays linear',
      body: [
        `Plot cost against depth and the two curves diverge. The relational self-join cost climbs <b>super-linearly</b> — each hop multiplies the intermediate set, and by four or five hops the query is effectively intractable on a large table. The graph traversal climbs <b>linearly</b> with depth: each ring is just more pointer-following.`,
        `For one or two hops the difference is small, and a well-indexed relational database is perfectly fine. The gap opens at depth. If your questions routinely go three, four, five hops — social reach, dependency chains, fraud rings, access inheritance — the graph is not a little faster, it is a different complexity class.`,
      ],
      callout: { kind: 'insight', text: 'One hop: a tie. Deep hops: the relational curve bends up and the traversal curve stays a straight line.' },
      metrics: { depth: 5, joins: 5, hops: 5, latency: 18 },
      scene: { view: 'crossover', note: 'Cost vs depth: the self-join curve bends sharply upward; the traversal curve stays linear.' },
    },
    { // 4 — index-free adjacency
      chapter: 'technique', short: 'Index-free adjacency',
      title: 'Why: index-free adjacency',
      body: [
        `The mechanism behind the linear curve has a name: <span class="term">index-free adjacency</span>. In a graph store, every node holds <b>direct, physical pointers to its edges and neighbours</b> — no global index lookup is needed to find them. Stepping to a neighbour is dereferencing a pointer, which is O(1) no matter how large the graph.`,
        `A relational store has no such adjacency: a “neighbour” is found by <em>looking up a value in an index</em>, an O(log n) probe that must be repeated for every row at every hop. Index-free adjacency trades that per-hop index cost for a one-time cost of storing the connections physically — which is exactly the bet a graph model makes.`,
      ],
      callout: { kind: 'tip', text: 'Index-free adjacency: a node stores pointers straight to its edges, so a hop is a dereference — not an index probe repeated per row.' },
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'adjacency', note: 'Index-free adjacency: a node points directly at its edges, so each hop is a pointer dereference, not an index probe.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Match the depth',
      title: 'Match the model to the query depth',
      body: [
        `The same relationship, modelled two ways, answers at two very different costs. Relational joins are set operations over whole tables, so each hop compounds; graph traversal is pointer-following over the reachable neighbourhood, so each hop just adds. The crossover is <b>depth</b>: shallow questions favour neither, deep ones favour the graph decisively.`,
        `So the choice is not “graphs are faster” — it is <b>match the model to the shape of the query</b>. Keep set-oriented, aggregate, shallow work relational; move deep, variable-length, relationship-walking work to a graph. The remaining lessons build the graph side out: RDF triples, ontologies, entity resolution and knowledge graphs.`,
      ],
      callout: { kind: 'insight', text: 'Joins compound with depth; traversal adds. Choose the model by how deep your relationship questions go.' },
      metrics: { depth: 3, joins: 0, hops: 3, latency: 12 },
      scene: { view: 'recap', note: 'Traversal vs join: the same question, linear vs exploding cost — decided by the depth of the relationships.' },
    },
  ],
};
