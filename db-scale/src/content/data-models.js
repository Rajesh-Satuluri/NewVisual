/* content/data-models.js — the "Data Models" lesson, as DATA.
   Same shape as content/dbms.js: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/data-models-scene.js. Rendered through the shared course shell. */

export const dataModelsLesson = {
  id: 'data-models',
  title: 'Data Models',
  group: 'Foundations',
  summary: 'A data model is the shape you give your data plus the operations it allows — the very same facts look completely different depending on the model you choose.',
  minutes: 7,
  level: 'beginner',
  metrics: ['relations', 'rows', 'queries'],
  legend: ['read', 'write'],
  goals: [
    { text: 'A data model is <b>structure + operations</b>, not just storage', step: 0 },
    { text: 'The relational model: tables of rows linked by keys', step: 1 },
    { text: 'The document model: one self-contained nested record', step: 2 },
    { text: 'Key-value &amp; graph models, and what each is for', step: 3 },
    { text: 'Choose a model by your access pattern, not by fashion', step: 5 },
  ],

  check: {
    q: `Each order is stored as a document that embeds the product’s name. The product “Mug” is renamed. What does the rename cost in this design?`,
    answer: 0,
    options: [
      { text: `Rewriting the name in every order document that embeds it`, why: `Right. Embedding duplicates the name, so a change must be made in thousands of places: the update anomaly that comes with documents.` },
      { text: `One update, because the database links the copies together`, why: `The database sees each document as one self-contained tree. It has no idea the copies are related, so it cannot update them together.` },
      { text: `One update to a products table, picked up through a join`, why: `That is the relational design, where the name is stored once and joined at read time. This design embedded it instead.` },
      { text: `Nothing, because a key-value lookup always returns the latest name`, why: `Key-value stores never look inside the value, and this is a document design anyway: the old name stays in every copy.` },
    ],
  },

  steps: [
    { // 0 — WHAT IS IT
      chapter: 'technique', short: 'What is it',
      title: 'A model is a shape plus its rules',
      body: [
        `Before a database stores a single byte, it has to decide what data even <em>looks</em> like. A <span class="term">data model</span> is exactly that decision: a <b>structure</b> for your facts, the <b>operations</b> you may run over them, and the <b>constraints</b> that keep them valid.`,
        `The same real-world information — say a <code>user</code> who has placed two <code>orders</code> — can be shaped in radically different ways. Pick a model and you have quietly chosen how every query, index and join above it will work.`,
      ],
      callout: { kind: 'insight', text: 'A data model is a contract about structure and operations. Everything the database can do fast — or at all — is downstream of it.' },
      aside: [
        { kind: 'practice', text: `The split is visible in which engines you reach for: <b>PostgreSQL</b> commits to relations, <b>MongoDB</b> to documents, <b>Redis</b> to key-value, <b>Cassandra</b> to wide-column, <b>Neo4j</b> to a graph. The same <code>user</code>+<code>orders</code> facts fit any of them, but each makes a different set of queries cheap.` },
        { kind: 'gotcha', text: `"One database, one model" is softening. Postgres can store and index a whole document in a <code>jsonb</code> column, and MongoDB added multi-document transactions in version&nbsp;4.0 — so the label on the box tells you what it's <em>good</em> at, not the only thing it can do.` },
      ],
      metrics: { relations: 0, rows: 0, queries: 0 },
      scene: { view: 'intro', apps: 2, note: 'One pile of facts; the model decides its shape.' },
    },
    { // 1 — RELATIONAL
      chapter: 'technique', short: 'Relational',
      title: 'Relational: tables linked by keys',
      body: [
        `The <span class="term">relational model</span> splits the facts across <b>tables</b> of uniform rows. A <code>users</code> table holds one row per person; an <code>orders</code> table holds one row per order, each carrying the <code>user_id</code> of its owner.`,
        `Nothing is nested. Relationships are expressed by matching <b>keys</b>, and you reassemble the picture at read time with a <em>join</em>. It is the default for structured, highly-related data — and the model the rest of this course leans on.`,
      ],
      callout: { kind: 'tip', text: 'Flat tables + foreign keys + joins. No duplication, strong rules, and a general query language on top.' },
      aside: [
        { kind: 'tryit', text: `The join is one query: <code>SELECT u.name, o.total FROM users u JOIN orders o ON o.user_id = u.id;</code> reassembles the two tables at read time — no copy of the user's name was ever stored on the order.` },
        { kind: 'practice', text: `Splitting facts to avoid duplication is <span class="term">normalization</span>, the relational default. The catch: a report touching users, orders and products becomes a <b>3-table join</b>, and on huge tables those joins are exactly what teams later <em>denormalize</em> to speed up.` },
      ],
      changes: ['+ users table', '+ orders table', '~ linked by user_id (foreign key)'],
      metrics: { relations: 2, rows: 3, queries: 1 },
      scene: { view: 'relational', apps: 2, note: 'Two tables, joined by a key — the relational shape.' },
    },
    { // 2 — DOCUMENT
      chapter: 'technique', short: 'Document',
      title: 'Document: one nested record',
      body: [
        `The <span class="term">document model</span> keeps everything about one entity together in a single self-contained record — a JSON-like tree. The user document <em>embeds</em> its own orders array, so one read returns the whole aggregate.`,
        `No joins, no assembly: great when you always read an entity and its children together. The price is duplication and weaker cross-entity rules, because the database sees one opaque tree, not shared tables.`,
      ],
      callout: { kind: 'tip', text: 'One document = one aggregate read in a single hit. Fast for read-together data; awkward for data that must be shared and cross-referenced.' },
      aside: [
        { kind: 'gotcha', text: `Embedding has a hard ceiling: a single <b>MongoDB</b> document (BSON) cannot exceed <b>16&nbsp;MB</b>. An orders array that grows without bound will eventually hit it, which is why unbounded one-to-many data is usually referenced in a second collection rather than embedded.` },
        { kind: 'practice', text: `Duplication is the real tax. If a product name is embedded in every order document, renaming that product means rewriting it in thousands of places — an <em>update anomaly</em>. Embed data that's read together and rarely changes; reference data that's shared and edited.` },
      ],
      changes: ['~ orders embedded inside the user', '+ one read returns everything', '- relationships across documents are manual'],
      metrics: { relations: 1, rows: 1, queries: 1 },
      scene: { view: 'document', apps: 2, note: 'One nested document carries the user and its orders.' },
    },
    { // 3 — KEY-VALUE
      chapter: 'technique', short: 'Key-Value',
      title: 'Key-value: a giant dictionary',
      body: [
        `Strip structure away entirely and you have the <span class="term">key-value model</span>: a huge dictionary of <code>key → value</code>. Hand it a key, it hands back the blob; put a key, it stores the blob. That is the whole interface.`,
        `Because the database never looks inside the value, get and put are blisteringly fast and trivial to distribute — but you cannot query by anything except the key. Perfect for sessions, caches and counters; useless for ad-hoc questions.`,
      ],
      callout: { kind: 'insight', text: 'Fastest possible access by key, zero understanding of what is inside. You trade queryability for raw speed and scale.' },
      aside: [
        { kind: 'tryit', text: `In <b>Redis</b> the whole interface really is two commands: <code>SET session:42 "...blob..."</code> then <code>GET session:42</code>. Both are roughly O(1), which is why key-value stores are the standard home for sessions, caches and rate-limit counters.` },
        { kind: 'gotcha', text: `The flip side bites when you ask "which sessions belong to user 42?" There's no index to answer it — your only built-in option is to scan every key (<code>SCAN</code>), so you must design the key itself to carry anything you'll later need to look up by.` },
      ],
      changes: ['~ value is an opaque blob', '+ O(1) get / put by key', '- no querying inside values'],
      metrics: { relations: 1, rows: 4, queries: 1 },
      scene: { view: 'keyvalue', apps: 2, note: 'Key in, blob out — no structure the database can see.' },
    },
    { // 4 — GRAPH
      chapter: 'technique', short: 'Graph',
      title: 'Graph: relationships first',
      body: [
        `The <span class="term">graph model</span> makes connections the main event. Entities become <b>nodes</b> and the links between them become <b>edges</b> — the user node <em>placed</em> an order node, which <em>contains</em> a product node.`,
        `Walking many hops of relationships — friends-of-friends, recommendation paths, dependency chains — is cheap here and painful in flat tables. When the <em>edges</em> are the data you care about, a graph wins.`,
      ],
      callout: { kind: 'tip', text: 'Nodes + edges make relationships first-class. Ideal for highly-connected data and multi-hop traversals; overkill for simple records.' },
      aside: [
        { kind: 'tryit', text: `In <b>Neo4j</b>'s Cypher, "friends of friends of Alice" is one readable line: <code>MATCH (a:User {name:'Alice'})-[:FRIEND*2]->(f) RETURN f;</code>. The same question in SQL needs the <code>friends</code> table joined to itself, once per hop.` },
        { kind: 'practice', text: `The reason graphs win at traversal is <span class="term">index-free adjacency</span>: each node holds direct pointers to its neighbours, so one hop is a pointer-follow, not an index lookup. That makes deep multi-hop walks cheap — but a plain "list all users" scan is where a relational table is the better tool.` },
      ],
      changes: ['+ nodes (user, order, product)', '+ edges carry the relationships', '~ traversals instead of joins'],
      metrics: { relations: 3, rows: 3, queries: 2 },
      scene: { view: 'graph', apps: 2, note: 'Nodes and edges — the connections are the data.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Pick by access',
      title: 'Choose by how you read and write',
      body: [
        `There is no “best” model — only the one that fits your access pattern. Reach for <b>relational</b> when data is structured and shared; <b>document</b> when you read whole aggregates; <b>key-value</b> when you need raw speed by key; <b>graph</b> when the relationships are the point.`,
        `Real systems mix them. What matters is that “a data model” is a deliberate design choice, made for the queries you expect — not a default you inherit by accident.`,
      ],
      callout: { kind: 'insight', text: 'Relational · Document · Key-value · Graph. Match the model to your read/write pattern, and everything above it gets easier.' },
      aside: [
        { kind: 'practice', text: `Running several models side by side is called <span class="term">polyglot persistence</span>: a single product might keep orders in <b>PostgreSQL</b>, sessions in <b>Redis</b>, a product catalog in <b>MongoDB</b> and a recommendation graph in <b>Neo4j</b> — each store chosen for one access pattern.` },
        { kind: 'gotcha', text: `More models is not free: every extra store is its own backups, its own failure modes, and no cross-store transaction or join. Many teams start with one relational database — which can also do JSON and key-value lookups — and add a specialized store only once a real access pattern demands it.` },
      ],
      metrics: { relations: 2, rows: 3, queries: 2 },
      scene: { view: 'recap', apps: 2, note: 'Four shapes for the same facts — pick for your workload.' },
    },
  ],
};
