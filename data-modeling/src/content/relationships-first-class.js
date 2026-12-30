/* content/relationships-first-class.js — "Relationships as First-Class", as DATA.
   The core graph idea: the relationship is itself an entity, not a derived join. A
   buried foreign key / join table becomes a named, typed, directed, property-bearing
   edge you can point at, traverse by type, and — when it goes n-ary — promote to a node. */

export const relationshipsFirstClassLesson = {
  id: 'relationships-first-class',
  title: 'Relationships as First-Class',
  group: 'Graph & Semantic Models',
  summary: 'In relational modeling a relationship is a foreign key or a join table — unnamed at query time and with no home for its own attributes. In a graph the edge has identity, a type, direction and properties. When a relationship grows beyond two parties, you promote it to a node.',
  minutes: 7,
  level: 'intermediate',
  metrics: ['edges', 'vertices', 'degree', 'joins'],
  legend: [],
  goals: [
    { text: 'Relationally, a relationship is a foreign key buried between tables', step: 0 },
    { text: 'In a graph the edge is a named, first-class entity you can point at', step: 1 },
    { text: 'Because the edge has identity, it can carry its own properties', step: 2 },
    { text: 'Traversal follows relationships by type, not by re-joining tables', step: 3 },
    { text: 'When a relationship is n-ary, promote it to a node', step: 4 },
    { text: 'Make the relationship first-class; reify it when it outgrows an edge', step: 5 },
  ],

  check: {
    q: `You record purchases as a <code>:BOUGHT</code> edge from a customer to a product. Now each purchase must also link to the store it happened in, and you need to ask “all purchases at store X”. Which model does the lesson point to?`,
    answer: 1,
    options: [
      { text: `Keep the <code>:BOUGHT</code> edge and add a <code>store_id</code> property to it.`, why: `An edge property describes only that one binary link. The store is a thing you want to walk to, and an edge cannot point at a third node.` },
      { text: `Make each purchase a <code>:Purchase</code> node linked to its customer, product and store.`, why: `Right. A purchase is an n-ary relationship, so you reify it as a node that links all its participants and can carry its own properties, such as the time.` },
      { text: `Add three edges: customer–product, customer–store and product–store.`, why: `The three edges no longer say which product was bought in which store. A purchase is one fact with several parties, and splitting it into pairs loses that.` },
      { text: `Reify every relationship in the graph as a node, so the whole model stays uniform.`, why: `Reifying costs a hop on every query. The lesson says to promote a relationship only when it has more than two parties or its own identity.` },
    ],
  },

  steps: [
    { // 0 SETUP / PROBLEM — the buried join
      chapter: 'setup', short: 'A buried join',
      title: 'Relationally, the relationship hides',
      body: [
        `“Ada follows Lin” is a <em>relationship</em>, but relational modeling has no place to put a relationship directly. It becomes a row in a <span class="term">join table</span>: <code>follows(follower_id, followee_id, since)</code>, sitting between the <code>person</code> table and itself. The connection is a <b>foreign-key pair</b> — a value, not a thing.`,
        `At query time that relationship is <b>invisible and unnamed</b>: you reconstruct it with a <code>JOIN person ON person.id = follows.followee_id</code>. The verb “follows” never appears; it has been dissolved into matching key columns. And the one attribute that is genuinely <em>about the relationship</em> — <code>since</code> — had nowhere to live but this bridge table.`,
      ],
      callout: { kind: 'warn', text: 'A relational relationship is a foreign key in a join table — unnamed at query time, reconstructed by matching columns, with no natural home for its own attributes.' },
      aside: [
        { kind: 'practice', text: `In ER terms this bridge is an <span class="term">associative entity</span> (junction table) — the standard way relational modelling represents a many-to-many link. Its primary key is usually the composite <code>(follower_id, followee_id)</code>, and any relationship attribute like <code>since</code> has to ride along as an extra column.` },
        { kind: 'gotcha', text: `Adding a fact about the relationship means an <code>ALTER TABLE</code> on the bridge, and self-referencing joins get confusing fast: <code>person</code> appears <em>twice</em> in the <code>FROM</code>, aliased, and you must track which alias is the follower and which the followee.` },
      ],
      metrics: { edges: 1, vertices: 2, degree: 1, joins: 2 },
      scene: { view: 'buried', note: 'The follows(a, b, since) join table buried between two person tables — the relationship as a foreign-key pair.' },
    },
    { // 1 SOLUTION — the first-class edge
      chapter: 'solution', short: 'A named edge',
      title: 'In a graph the edge is a thing',
      body: [
        `Model the same fact as a graph and the relationship becomes a <b>first-class entity</b>: a <code>:FOLLOWS</code> edge drawn directly from <code>Ada</code> to <code>Lin</code>. It has <b>identity</b>, a <b>type</b> you can name in the query, and a <b>direction</b> baked in. There is no bridge table and no key-matching — the relationship simply <em>is</em>, as concrete as the two nodes.`,
        `This is the difference the whole model turns on. In the relational world a relationship is <em>derived</em> at query time by joining; in a graph it is <em>stored</em> as a thing you can point at, index, and reason over. The edge stops being an implementation detail of two tables and becomes data in its own right.`,
      ],
      callout: { kind: 'insight', text: 'A graph edge is a first-class entity: it has identity, a named type and a direction — stored, not derived by a join at query time.' },
      aside: [
        { kind: 'practice', text: `In Cypher that's one statement: <code>CREATE (ada)-[:FOLLOWS]->(lin)</code>. Neo4j gives the relationship its own internal id and stores it next to both endpoints, so it exists as a record you can match, not a pair of columns you reconstruct.` },
        { kind: 'gotcha', text: `A property-graph edge is always <b>directed and binary</b> — stored Ada→Lin. If you want "does Ada follow Lin, either way?" you query direction-agnostically (<code>MATCH (ada)-[:FOLLOWS]-(lin)</code>, no arrow); the stored edge still has a direction, you just choose to ignore it.` },
      ],
      metrics: { edges: 1, vertices: 2, degree: 1, joins: 0 },
      scene: { view: 'firstclass', note: 'The same fact as a named :FOLLOWS edge from Ada to Lin — identity, type and direction, no join table.' },
    },
    { // 2 TECHNIQUE — edge properties
      chapter: 'technique', short: 'Properties on the edge',
      title: 'The edge carries its own properties',
      body: [
        `Because the edge has identity, it has a place to keep its own <b>properties</b> — <code>since: 2021</code>, <code>weight: 0.8</code>, <code>role: "mentor"</code>. These are facts about the <em>relationship itself</em>, and in a graph they live exactly where they belong: on the relationship, not smuggled into one endpoint’s row or a bridge table’s spare columns.`,
        `This matters whenever the connection is more than its existence. The <b>strength</b> of a tie, the <b>date</b> it formed, the <b>role</b> someone plays in it — a recommendation engine weights edges, a fraud model dates them, an org chart types them. First-class edges give every such fact a home and make it queryable alongside the nodes.`,
      ],
      callout: { kind: 'tip', text: 'Edge properties — weight, since, role — are facts about the relationship. A first-class edge gives them a home the join table never could.' },
      aside: [
        { kind: 'practice', text: `Neo4j can index these too — a <b>relationship property index</b> lets <code>MATCH ()-[f:FOLLOWS]->() WHERE f.weight &gt; 0.5</code> use an index instead of scanning every edge, so weighting a recommendation graph stays fast at scale.` },
        { kind: 'gotcha', text: `An edge property only describes <em>that one binary link</em>. The moment the fact needs to point at a <b>third</b> thing — who approved the follow, in what app — the edge has nowhere to put it, and you're pushed toward promoting the relationship to a node (step ahead).` },
      ],
      metrics: { edges: 1, vertices: 2, degree: 1, joins: 0 },
      scene: { view: 'edgeprops', note: 'A property box on the :FOLLOWS edge: since, weight, role — facts about the relationship itself.' },
    },
    { // 3 TECHNIQUE — traverse by type
      chapter: 'technique', short: 'Traverse by type',
      title: 'Follow relationships by type',
      body: [
        `With relationships named and typed, a query <b>follows them by type</b>. “Who does Ada follow who also mentors her?” walks <code>(ada)-[:FOLLOWS]->()</code> and <code>()-[:MENTORS]->(ada)</code> — naming the relationship kinds to walk and ignoring every other edge. The verb is back in the query, exactly where the join had erased it.`,
        `Because a node holds direct pointers to its edges, the traversal steps from relationship to relationship without re-scanning any table. Mixed edge types — <code>:FOLLOWS</code>, <code>:MENTORS</code>, <code>:BLOCKS</code> — coexist on the same nodes, and the traversal picks out just the types it wants. The relationship is both the thing stored and the thing you navigate by.`,
      ],
      callout: { kind: 'insight', text: 'Traversal navigates by relationship type — (a)-[:FOLLOWS]->() — so the verb is first-class in the query, not reconstructed by matching columns.' },
      aside: [
        { kind: 'practice', text: `You can match several types at once with Cypher's <code>|</code>: <code>MATCH (ada)-[:FOLLOWS|MENTORS]->(x)</code> walks both kinds and ignores <code>:BLOCKS</code>. The relationship type is a named filter on the walk, not a join predicate to assemble.` },
        { kind: 'gotcha', text: `Leave the type <em>off</em> a variable-length walk — <code>(ada)-[*]->(x)</code> — and the traversal follows every edge of every kind and can blow up combinatorially on a dense graph. Always constrain by type and bound the depth (<code>[:FOLLOWS*1..3]</code>).` },
      ],
      metrics: { edges: 3, vertices: 3, degree: 2, joins: 0 },
      scene: { view: 'traverse-by-type', note: 'A traversal picks the :FOLLOWS edges by type, stepping past the :MENTORS edge it does not want.' },
    },
    { // 4 TRADEOFF — when a relationship must be a node
      chapter: 'tradeoff', short: 'When it needs a node',
      title: 'When a relationship becomes a node',
      body: [
        `An edge connects <b>exactly two</b> nodes, so it fits any binary relationship. But some relationships are <span class="term">n-ary</span> — they involve more than two parties or are things in their own right. A <b>Marriage</b> ties two people <em>plus</em> a date <em>plus</em> a place; a <b>purchase</b> ties a buyer, a product, a store and a time. No single edge can hold all of that.`,
        `The fix is to <b>promote the relationship to a node</b> — a reified relationship, or hyper-edge. Create a <code>:Marriage</code> node and draw edges from it to each participant (<code>:SPOUSE</code> → Ada, <code>:SPOUSE</code> → Lin, <code>:ON</code> → a date, <code>:AT</code> → a place). The relationship is still first-class — now it is a node, free to connect to as many things and carry as many properties as it needs.`,
      ],
      callout: { kind: 'warn', text: 'An edge joins exactly two nodes. When a relationship is n-ary — a marriage, a purchase — reify it into a node that links all its participants.' },
      aside: [
        { kind: 'practice', text: `This is the graph twin of the relational <span class="term">associative entity</span>: an <em>intermediate node</em>. <code>CREATE (m:Marriage {on: date('2019-06-01')})</code>, then <code>(m)-[:SPOUSE]->(ada)</code>, <code>(m)-[:SPOUSE]->(lin)</code>, <code>(m)-[:AT]->(venue)</code> — the n-ary fact becomes one node wiring all parties together.` },
        { kind: 'gotcha', text: `Reifying costs you the single hop: "who is Ada married to?" was one edge, now it's two — <code>(ada)&lt;-[:SPOUSE]-(m)-[:SPOUSE]-&gt;(spouse)</code>. Don't promote every edge pre-emptively; do it only when the relationship genuinely has more than two participants or its own identity.` },
      ],
      metrics: { edges: 4, vertices: 5, degree: 4, joins: 0 },
      scene: { view: 'reify-node', note: 'A Marriage promoted to a node, linking two spouses plus a date and a place — an n-ary relationship as a hyper-edge.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Make it first-class',
      title: 'Make the relationship first-class',
      body: [
        `The through-line of graph modeling is this: a <b>relationship is an entity, not a derived join</b>. Relationally it is a foreign key in a bridge table — unnamed, attribute-less, rebuilt at query time. In a graph it is an edge with identity, a type, direction and properties, stored as data and traversed by name.`,
        `And when a relationship outgrows a single edge — more than two parties, or a thing worth describing in full — you <b>reify it into a node</b> without leaving the model. First-class relationships are why a graph reads like the domain: the connections are as real, as named, and as queryable as the things they connect.`,
      ],
      callout: { kind: 'insight', text: 'Relationships are entities: a named, typed, property-bearing edge you point at and traverse — promoted to a node when it goes n-ary.' },
      aside: [
        { kind: 'practice', text: `Every data model hits the same wall and reaches for the same move: relational ER promotes a many-to-many link to an <b>associative entity</b>, RDF <b>reifies</b> a triple into a resource, and a property graph promotes an edge to a node. Different names, one idea — give the relationship an identity.` },
        { kind: 'tryit', text: `Model and query a reified marriage in Neo4j: create the <code>:Marriage</code> node plus its <code>:SPOUSE</code> edges, then ask <code>MATCH (a {name:'Ada'})&lt;-[:SPOUSE]-(m:Marriage)-[:SPOUSE]-&gt;(b) RETURN b.name, m.on</code>. The relationship's own property <code>on</code> comes back alongside the spouse.` },
      ],
      metrics: { edges: 3, vertices: 3, degree: 2, joins: 0 },
      scene: { view: 'recap', note: 'The relationship as first-class data: named typed edges with properties, reified to a node when it goes n-ary.' },
    },
  ],
};
