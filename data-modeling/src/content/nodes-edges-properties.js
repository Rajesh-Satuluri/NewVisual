/* content/nodes-edges-properties.js — "Nodes · Edges · Properties", the anatomy
   lesson, as DATA. Dissects each element of the property graph precisely: the node
   and its labels, properties on nodes and edges, the typed directed relationship,
   degree. Its scene lives on the graph canvas (engine/graph2d.js). */

export const nodesEdgesPropertiesLesson = {
  id: 'nodes-edges-properties',
  title: 'Nodes · Edges · Properties',
  group: 'Graph & Semantic Models',
  summary: 'The three building blocks of a property graph, dissected one at a time: a node with its labels, properties on both nodes and edges, and the typed directed relationship. Build one element up from a bare node to a fully annotated record.',
  minutes: 7,
  level: 'intermediate',
  metrics: ['vertices', 'edges', 'degree', 'depth'],
  legend: [],
  goals: [
    { text: 'A node is an entity with its own identity in the store', step: 0 },
    { text: 'Labels type a node — one or more — and are what you index on', step: 1 },
    { text: 'Properties are typed key/value pairs, schema-optional per element', step: 2 },
    { text: 'An edge always has a type and a direction between two nodes', step: 3 },
    { text: 'Edges carry their own properties, and degree counts them', step: 4 },
    { text: 'Nodes, labels, properties, typed edges — the whole annotated element', step: 5 },
  ],

  check: {
    q: `You store both friendships and work ties as <code>:KNOWS {kind: 'friend'}</code> or <code>:KNOWS {kind: 'colleague'}</code>. The hottest query walks only friendships, two to three hops deep. What does the lesson recommend?`,
    answer: 0,
    options: [
      { text: `Use separate relationship types, <code>:FRIEND</code> and <code>:COLLEAGUE</code>, and walk <code>-[:FRIEND]-&gt;</code>.`, why: `Right. Traversals filter on relationship type quickly and on properties more slowly. Model the real distinction as the type, and keep properties for genuine attributes of the relationship.` },
      { text: `Keep the <code>kind</code> property, and add an index on it so the friendship filter is fast.`, why: `The lesson warns against overloading one type with a <code>kind</code> property. The distinction belongs in the relationship type, which the walk can filter on directly.` },
      { text: `Store each friendship as two directed edges so the walk can follow either way.`, why: `Direction does not trap a traversal: one stored edge can be walked either way. Two edges per friendship double the edge count and invite the two copies to disagree.` },
      { text: `Add a <code>:Friend</code> label to people who have friends and match on that label.`, why: `Friendship belongs to a pair of people, not to one person. Someone can be a friend of one person and a colleague of another, so a node label cannot hold it.` },
    ],
  },

  steps: [
    { // 0 SETUP — a bare node
      chapter: 'setup', short: 'A node is an entity',
      title: 'Start with a bare node',
      body: [
        `The smallest thing in a property graph is a <span class="term">node</span>: a single <b>entity</b> with its own identity in the store. Before it has any type or attributes it is just that — an addressable vertex the graph can point at and connect. Here is one node, standing alone, representing the person Ada.`,
        `Identity is the key idea. The node exists independently of what we know about it; the store hands it an internal id the moment it is created. Everything else — its type, its attributes, its relationships — is annotation layered onto that identity. We will add each layer in turn.`,
      ],
      callout: { kind: 'insight', text: 'A node is an entity with its own identity — an addressable vertex — before it carries a single label or property.' },
      aside: [
        { kind: 'practice', text: `Node identity is concrete: Neo4j assigns an internal id (and you add a stable business key via a uniqueness constraint), while RDF instead gives every node a global <span class="term">IRI</span> like <code>&lt;http://example.org/person/ada&gt;</code>. A property-graph node carries identity <em>plus</em> internal structure; an RDF resource is identity by URI alone.` },
        { kind: 'gotcha', text: `Don't lean on the store's internal node id as a business key — Neo4j's internal ids can be <em>reused</em> after a node is deleted, so an external reference can silently point at a different entity later. Give nodes your own unique property with a uniqueness constraint for anything that leaves the database.` },
      ],
      metrics: { vertices: 1, edges: 0, degree: 0, depth: 0 },
      scene: { view: 'node', note: 'One bare node — an entity with identity, before any label or property is attached.' },
    },
    { // 1 TECHNIQUE — labels
      chapter: 'technique', short: 'Labels type the node',
      title: 'Labels type a node — one or more',
      body: [
        `A <span class="term">label</span> gives the node a <b>type</b>, written with a leading colon: <code>:Person</code>. The label is how the store groups nodes of the same kind and what it builds indexes on, so <code>MATCH (:Person)</code> can find every person without scanning the whole graph.`,
        `A node may carry <b>more than one</b> label at once — <code>:Person:Employee</code> — stacking types rather than forcing a single category. Labels are set-membership, not a rigid class: a node joins or leaves a label freely, and querying by any of its labels finds it.`,
      ],
      callout: { kind: 'tip', text: 'A label is the node’s type and its index key. A node can wear several at once — :Person:Employee — not just one.' },
      aside: [
        { kind: 'tryit', text: `A label is where indexing attaches:&nbsp;<code>CREATE INDEX FOR (p:Person) ON (p.name)</code> builds an index scoped to the <code>:Person</code> label, so <code>MATCH (:Person {name:'Ada'})</code> becomes a lookup, not a scan. Labels stack — <code>:Person:Employee</code> — and a query can match on any one of them.` },
        { kind: 'gotcha', text: `Labels are cheap to add, but a query matching a bare <code>:Person</code> with no indexed property still scans every person — the label groups nodes, it doesn't by itself make an arbitrary filter fast. Index the <em>property</em> you filter on; stacking more labels is no substitute for that.` },
      ],
      metrics: { vertices: 1, edges: 0, degree: 0, depth: 0 },
      scene: { view: 'labels', note: 'The node gains labels — :Person:Employee — the types the store groups and indexes it by.' },
    },
    { // 2 TECHNIQUE — properties
      chapter: 'technique', short: 'Properties describe it',
      title: 'Properties are typed key/value pairs',
      body: [
        `<span class="term">Properties</span> are the node’s attributes: <b>key/value pairs</b> with typed values — <code>name: "Ada"</code> (string), <code>since: 2019</code> (integer), <code>active: true</code> (boolean). The label says what kind of thing it is; the properties say which particular thing and describe it.`,
        `Crucially the property set is <b>schema-optional per element</b>: one <code>:Person</code> may carry a <code>twitter</code> property that another lacks, and no table definition forces every node to agree. Values are typed individually, so the graph bends to the data instead of the data bending to a column layout.`,
      ],
      callout: { kind: 'insight', text: 'Properties are typed key/value pairs attached per element — schema-optional, so two nodes of the same label need not share the same keys.' },
      aside: [
        { kind: 'practice', text: `Property-graph properties live <em>inside</em> the node as typed key/values; RDF has no such inline bag — every attribute is its own triple (<code>:ada :name "Ada"</code>). That's the core property-graph vs RDF split: a <code>:Person</code> with ten properties is one record in Neo4j and ten separate triples in an RDF store.` },
        { kind: 'gotcha', text: `"Schema-optional" cuts both ways — because nothing forces a property to exist, a typo'd key (<code>birthdate</code> vs <code>birthDate</code>) creates a silent second attribute rather than an error, and a query filtering the correct spelling quietly misses rows. The flexibility that avoids migrations also removes the guardrail a column definition gave you.` },
      ],
      metrics: { vertices: 1, edges: 0, degree: 0, depth: 0 },
      scene: { view: 'props', note: 'A property box hangs off the node — typed key/value pairs, schema-optional per element.' },
    },
    { // 3 TECHNIQUE — the edge
      chapter: 'technique', short: 'A typed directed edge',
      title: 'An edge has a type and a direction',
      body: [
        `Bring in a second node, <code>Lin</code>, and connect them with an <span class="term">edge</span> — a relationship. Every edge has a <b>type</b> (<code>:KNOWS</code>) and a <b>direction</b> (Ada → Lin), and it connects <b>exactly two nodes</b>. The arrow is part of the data, not decoration.`,
        `Direction is stored, but it does not trap you: an edge can be <b>traversed either way</b> — follow <code>:KNOWS</code> outward from Ada, or inward to find who knows Lin. The type lets a traversal name which relationships to follow, so <code>-[:KNOWS]-></code> walks only friendships and ignores every other edge.`,
      ],
      callout: { kind: 'tip', text: 'An edge has a type and a direction and joins exactly two nodes — stored directed, yet walkable either way.' },
      aside: [
        { kind: 'tryit', text: `Creating a typed directed edge in Cypher:&nbsp;<code>MATCH (a:Person {name:'Ada'}), (b:Person {name:'Lin'}) CREATE (a)-[:KNOWS]->(b)</code>. The type <code>:KNOWS</code> and the arrow are stored, yet a traversal can read it either way with the undirected pattern <code>(a)-[:KNOWS]-(b)</code>.` },
        { kind: 'gotcha', text: `Direction is stored even when the relationship is logically symmetric — "Ada knows Lin" and "Lin knows Ada" are one friendship, so store a <em>single</em> directed edge and query it undirected rather than inserting two. Storing both directions doubles your edges and invites them to disagree; pick a convention and traverse without direction.` },
      ],
      metrics: { vertices: 2, edges: 1, degree: 1, depth: 1 },
      scene: { view: 'edge', note: 'A second node and a typed directed edge — :KNOWS from Ada to Lin, connecting exactly two nodes.' },
    },
    { // 4 TECHNIQUE — edge properties + degree
      chapter: 'technique', short: 'Edge properties & degree',
      title: 'Edges carry properties; degree counts them',
      body: [
        `An edge is a <b>first-class record</b>, so it carries its own <span class="term">properties</span> exactly as a node does: <code>since: 2021</code>, <code>weight: 0.9</code> on the <code>:KNOWS</code> edge. A fact <em>about the relationship</em> — how long two people have known each other — lives on the relationship, with no join table to invent a home for it.`,
        `Count the edges touching a node and you have its <span class="term">degree</span>: give Ada a second relationship, an <code>:ENROLLED_IN</code> edge to a course, and her degree is 2. Degree is the local measure of connectedness — the thing index-free adjacency makes cheap to read and traversals fan out across.`,
      ],
      callout: { kind: 'insight', text: 'Properties live on edges too — facts about the relationship. A node’s degree is simply how many edges touch it.' },
      aside: [
        { kind: 'practice', text: `Properties on edges are what a relational model needs a join table for — <code>since</code> and <code>weight</code> live on the <code>:KNOWS</code> edge itself. <span class="term">Degree</span> (the edge count on a node) is cheap to read under index-free adjacency, but a <b>supernode</b> with millions of edges, like a celebrity account, turns "fan out across its edges" into an expensive operation.` },
        { kind: 'gotcha', text: `Edge properties tempt you to overload one relationship type — stuffing a <code>kind: 'friend'|'colleague'</code> property onto a generic <code>:KNOWS</code> edge instead of using distinct types. But traversals filter on <em>relationship type</em> fast (<code>-[:FRIEND]-&gt;</code>) and on properties more slowly; model the real distinction as the type, and keep properties for genuine attributes of the relationship.` },
      ],
      metrics: { vertices: 3, edges: 2, degree: 2, depth: 1 },
      scene: { view: 'edgeprops', note: 'The :KNOWS edge carries since/weight; a second edge raises Ada’s degree to 2.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'The whole element',
      title: 'The fully annotated element',
      body: [
        `Put the layers back together and you have the full anatomy: <b>nodes</b> are entities with identity, <b>labels</b> type and index them (one or many), <b>properties</b> are typed key/value pairs on nodes <em>and</em> edges, and an <b>edge</b> is a typed, directed, property-bearing relationship between exactly two nodes — with a node’s <b>degree</b> counting those edges.`,
        `That is the whole property-graph vocabulary, and every later lesson is built from it. RDF reshapes the same facts into triples; first-class relationships make the edge the star; knowledge graphs stack labels into ontologies. Learn these five words precisely and the rest is composition.`,
      ],
      callout: { kind: 'insight', text: 'Node = entity with identity; labels type it; properties describe node and edge alike; an edge is a typed directed relationship. Degree counts the edges.' },
      aside: [
        { kind: 'practice', text: `These five words now map onto a standard: the property-graph model is formalized as <span class="term">GQL</span> (ISO/IEC 39075, published 2024) — the first new ISO database query language since SQL — so <code>MATCH</code>, labels and typed edges are no longer one vendor's dialect. RDF reshapes the very same facts into subject–predicate–object triples instead.` },
        { kind: 'gotcha', text: `The vocabulary is small but the modeling choices aren't — whether a fact is a <em>node</em>, a <em>property</em>, or an <em>edge</em> decides what's cheap to query. Make it a node when you traverse <em>to</em> it, a property when you only read it, an edge when it <em>connects</em> — getting that wrong is the most common property-graph design mistake.` },
      ],
      metrics: { vertices: 3, edges: 2, degree: 2, depth: 1 },
      scene: { view: 'recap', note: 'The full annotated element: labelled nodes, typed directed edges, properties on both.' },
    },
  ],
};
