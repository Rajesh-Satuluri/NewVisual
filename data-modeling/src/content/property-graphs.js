/* content/property-graphs.js — "Property Graphs", the gateway graph lesson, as
   DATA. Its scene lives on the graph canvas (engine/graph2d.js): circular nodes,
   directed labelled edges, property boxes, and a traversal that walks the graph. */

export const propertyGraphsLesson = {
  id: 'property-graphs',
  title: 'Property Graphs',
  group: 'Graph & Semantic Models',
  summary: 'A property graph stores data as nodes and edges that both carry a type and properties. Relationships are first-class — you traverse them hop by hop instead of rebuilding them with joins.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['vertices', 'edges', 'depth', 'joins'],
  legend: [],
  goals: [
    { text: 'A property graph is nodes and edges — both typed, both with properties', step: 0 },
    { text: 'Nodes carry a label (their type) and a bag of key/value properties', step: 1 },
    { text: 'Edges are typed, directed, first-class — and carry properties too', step: 2 },
    { text: 'A query is a pattern you traverse, not a pile of joins', step: 3 },
    { text: 'Graphs win when relationships are deep; lose on bulk aggregates', step: 4 },
    { text: 'Model the relationships explicitly; walk them at query time', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Nodes and edges',
      title: 'Data as a network of nodes and edges',
      body: [
        `A <span class="term">property graph</span> — the model behind Neo4j and TigerGraph — stores data as two things: <b>nodes</b> (the entities) and <b>edges</b> (the relationships between them). Here <code>Ada</code> and <code>Lin</code> are <code>:Person</code> nodes, <code>Graphs 101</code> is a <code>:Course</code> node, and the lines between them are relationships: Ada <code>:KNOWS</code> Lin, both <code>:ENROLLED_IN</code> the course.`,
        `Unlike a relational schema — where a relationship is an invisible foreign-key value you must join on — here the relationship is a <b>real object in the store</b>, drawn as a line you can point at, name, and walk across. The shape of the data <em>is</em> the shape of the domain.`,
      ],
      callout: { kind: 'insight', text: 'In a graph, the relationship is a thing, not a column. You can see it, type it, and traverse it directly.' },
      metrics: { vertices: 3, edges: 3, depth: 1, joins: 0 },
      scene: { view: 'nodes', note: 'Three nodes — two people and a course — joined by typed relationships drawn as directed edges.' },
    },
    { // 1 — nodes carry labels + properties
      chapter: 'technique', short: 'Labels & properties',
      title: 'A node has a label and properties',
      body: [
        `Every node carries a <span class="term">label</span> — its type, written <code>:Person</code> or <code>:Course</code> — and a bag of <b>properties</b> as key/value pairs: <code>name: "Ada"</code>, <code>since: 2019</code>, <code>credits: 4</code>. The label groups nodes of the same kind (and is what you index on); the properties describe the individual.`,
        `There is no fixed table schema. One <code>:Person</code> can have a <code>twitter</code> property that another lacks; a node can even carry <em>several</em> labels (<code>:Person:Employee</code>). The model is schema-optional, so the graph bends to the data instead of the data bending to the table.`,
      ],
      callout: { kind: 'tip', text: 'Label = the node’s type, used for indexing and grouping. Properties = the node’s attributes, schema-free per node.' },
      metrics: { vertices: 3, edges: 3, depth: 1, joins: 0 },
      scene: { view: 'labels', note: 'Each node shows its label and a property box — key/value attributes, schema-free per node.' },
    },
    { // 2 — edges are first-class
      chapter: 'technique', short: 'Edges are first-class',
      title: 'Relationships are typed, directed, and carry properties',
      body: [
        `The edge is where a property graph earns its name. Every relationship has a <b>type</b> (<code>:KNOWS</code>, <code>:ENROLLED_IN</code>), a <b>direction</b> (Ada → Lin), and its own <b>properties</b> — <code>since: 2021</code> on the <code>:KNOWS</code> edge, <code>grade: "A"</code> on the <code>:ENROLLED_IN</code> edge. The relationship is a first-class record, exactly like a node.`,
        `This is impossible to state cleanly in the relational world: an attribute <em>of a relationship</em> (how long two people have known each other) has no natural home in either person’s row and forces a join table. In a graph it simply lives on the edge, where it belongs.`,
      ],
      callout: { kind: 'insight', text: 'An edge is a record with a type, a direction and properties. Facts about a relationship live on the relationship.' },
      metrics: { vertices: 3, edges: 3, depth: 1, joins: 0 },
      scene: { view: 'edges', note: 'Edges carry their own properties — since on :KNOWS, grade on :ENROLLED_IN — the relationship as a record.' },
    },
    { // 3 — traversal, not joins
      chapter: 'technique', short: 'Traverse, not join',
      title: 'A query is a pattern you walk',
      body: [
        `Asking “which courses are Ada’s friends enrolled in?” is, in a graph, a <span class="term">traversal</span>: start at <code>Ada</code>, walk the <code>:KNOWS</code> edge to <code>Lin</code>, then walk Lin’s <code>:ENROLLED_IN</code> edge to the course. You follow relationships hop by hop — the query language (Cypher) literally draws the pattern: <code>(ada)-[:KNOWS]->()-[:ENROLLED_IN]->(c)</code>.`,
        `Each hop is a <b>pointer dereference</b>, not a search: the node holds direct references to its edges, so stepping to a neighbour is O(1) regardless of how big the graph is. The relational equivalent re-scans and re-joins tables at every hop — the cost the next lesson contrasts head-on.`,
      ],
      callout: { kind: 'tip', text: 'Traversal walks the graph by following edges — each hop is a constant-time pointer step, not a table scan.' },
      metrics: { vertices: 3, edges: 3, depth: 2, joins: 0 },
      scene: { view: 'traverse', note: 'Ada → KNOWS → Lin → ENROLLED_IN → Graphs 101 — a two-hop traversal walked along the edges.' },
    },
    { // 4 — when graphs win / lose
      chapter: 'tradeoff', short: 'When graphs win',
      title: 'Great at relationships, weak at bulk',
      body: [
        `Property graphs shine when the <b>relationships are the point</b> and the queries are deep or variable-length: social networks, fraud rings, recommendations, dependency and permission graphs, routing. A friends-of-friends-of-friends query that would be three self-joins is a three-hop walk that touches only the connected nodes.`,
        `They are a poor fit when the workload is <b>bulk and set-oriented</b> — “sum revenue by region this quarter” scans and aggregates millions of rows, which a columnar relational store or a warehouse does far better. Graphs optimize local traversal, not whole-table math. Use a graph for connectedness; keep the ledger relational.`,
      ],
      callout: { kind: 'warn', text: 'Reach for a graph when the questions are about how things connect — not when they are about totals over huge sets.' },
      metrics: { vertices: 3, edges: 3, depth: 3, joins: 0 },
      scene: { view: 'when', note: 'Graphs excel at deep, variable-length relationship queries; relational/columnar stores win on bulk aggregates.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Model the edges',
      title: 'Make the relationships explicit',
      body: [
        `A property graph models a domain as it actually is: entities as <b>nodes</b> with a label and properties, and the connections between them as <b>typed, directed, property-bearing edges</b>. Nothing is hidden in a foreign-key column; the relationships are first-class data you can see, type, and traverse.`,
        `Queries become <b>pattern traversals</b> — walk the edges hop by hop at constant cost per step — which is why graphs answer deep relationship questions that bring a relational schema to its knees. The lessons ahead sharpen this: the exact node/edge/property anatomy, RDF’s triple form, and the traversal-vs-join contrast measured directly.`,
      ],
      callout: { kind: 'insight', text: 'Nodes for things, edges for how they connect, properties on both. Then walk the edges instead of joining tables.' },
      metrics: { vertices: 3, edges: 3, depth: 2, joins: 0 },
      scene: { view: 'recap', note: 'The property graph: labelled nodes, typed property-bearing edges, queried by traversal.' },
    },
  ],
};
