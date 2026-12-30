/* content/single-table-lab.js — the "Single-Table Design Lab" lesson, as DATA.
   Same shape as content/scd-lab.js: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/single-table-lab-scene.js. A STEPPED lab — one fixed snapshot
   per step — rendered through the shared course shell (engine nosql2d.js).

   One running scenario: an e-commerce app that starts with many relational
   tables and N joins is remodeled, query-first, into ONE DynamoDB-style table
   where a single read returns a user and all their orders. */

export const singleTableLesson = {
  id: 'single-table-lab',
  title: 'Single-Table Design Lab',
  group: 'Interactive Labs',
  summary: 'Remodel an e-commerce app from many relational tables into one DynamoDB-style table, driven by the access patterns the app actually runs. Watch a user and all their orders come back in a single read — and feel the tradeoff that buys it.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['accessPatterns', 'items', 'itemsRead', 'tables'],
  legend: [],
  goals: [
    { text: 'A normalized relational model answers each read with several joins', step: 0 },
    { text: 'List the access patterns the app actually runs — the model serves these', step: 1 },
    { text: 'One table, composite PK/SK, holds heterogeneous item types in one key-space', step: 2 },
    { text: 'Items sharing a partition key form a collection read in a single sweep', step: 3 },
    { text: 'Query-first design is rigid: unplanned patterns need an index or migration', step: 4 },
    { text: 'Model to the queries, overload the keys, and trade flexibility for one read', step: 5 },
  ],

  check: {
    q: `The single table uses <code>PK=USER#id</code> and <code>SK=ORDER#id</code>. A new feature needs “all orders with status = new, across every user”. How does the design meet it?`,
    answer: 3,
    options: [
      { text: `A Query with <code>begins_with(SK, 'ORDER#')</code> returns every order.`, why: `A Query works inside one partition key. <code>begins_with</code> narrows the sort-key range for one user; it cannot reach across users.` },
      { text: `Join the order items to their user items on the shared <code>USER#</code> key.`, why: `The store has no join operator. That is why the keys were designed around the reads in the first place.` },
      { text: `Run a Query with a filter on <code>status</code>, and the store sweeps every partition.`, why: `A Query needs a partition key value. Reading every partition is a full table scan, which is exactly what the design was meant to avoid.` },
      { text: `It cannot as designed: it needs a secondary index or a key migration.`, why: `Right. Single-table design answers only the access patterns its keys planned for. A new pattern means a new index or a migration, not an ad-hoc query.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Many tables',
      title: 'The relational starting point',
      body: [
        `The app begins the way every relational app does: a <code>users</code> table, an <code>orders</code> table, and an <code>order_items</code> table, each <span class="term">normalized</span> so no fact is stored twice. <code>orders</code> carries a <code>user_id</code> foreign key; <code>order_items</code> carries an <code>order_id</code>. Clean, and easy to write.`,
        `But the <b>read</b> the app runs constantly — "show me this user and all their orders" — has to <b>join</b> three tables on every page load. On a single relational node that is cheap. On a distributed key-value store there is <em>no join operator at all</em>: the scatter across partitions is exactly what a scalable store refuses to do. So the model has to change shape.`,
      ],
      callout: { kind: 'insight', text: 'Relational modeling normalizes first and joins at read time. NoSQL has no join — so the shape of the data has to be decided by the reads before a single row is written.' },
      metrics: { accessPatterns: 0, items: 3, itemsRead: 3, tables: 3 },
      scene: { view: 'relational', note: 'users, orders, order_items — three normalized tables joined on every read.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'The patterns',
      title: 'List the access patterns first',
      body: [
        `In NoSQL you do not design the schema, then figure out the queries — you do it the other way around. So before touching a table, you write down every <span class="term">access pattern</span> the app actually runs: <b>get a user with all their orders</b>, <b>get one order by id</b>, <b>get a product by id</b>. That short list, not the entities, is the real specification.`,
        `This feels backwards coming from relational modeling, where one normalized schema serves <em>any</em> future query equally. Here the deal is the opposite: we will make the handful of known patterns each a <b>single read</b>, and in exchange we give up cheap ad-hoc querying. The patterns are the contract the one table must satisfy.`,
      ],
      callout: { kind: 'tip', text: 'Write the access patterns before the schema. A NoSQL table is correct only relative to the queries it was built to answer — list them, and the key design falls out.' },
      changes: ['+ get user + all their orders', '+ get one order by id', '+ get a product by id', '? how does one table serve all three?'],
      metrics: { accessPatterns: 3, items: 3, itemsRead: 3, tables: 3 },
      scene: { view: 'patterns', note: 'Three access patterns the app runs — the spec the single table must satisfy.' },
    },
    { // 2 — TECHNIQUE: one table
      chapter: 'technique', short: 'One table',
      title: 'One table, a composite key',
      body: [
        `Now collapse all three tables into <b>one</b>. Every item gets a <span class="term">composite primary key</span>: a <code>PK</code> (partition key) and an <code>SK</code> (sort key). We <em>overload</em> these keys — the same two columns mean different things for different item types. A user profile is <code>PK=USER#42, SK=PROFILE</code>; that user's orders are <code>PK=USER#42, SK=ORDER#1001</code>, <code>ORDER#1002</code>, each carrying its order lines as a nested list (a bounded one-to-few, so embedding is fine). Products, which the third pattern reads on their own, get items under their own key, <code>PK=PROD#A1</code>.`,
        `The table is now <span class="term">heterogeneous</span>: User, Order and Product items live side by side, told apart only by their key values and a <code>type</code> attribute. Crucially, a user and their orders <b>share the same PK</b> — <code>USER#42</code> — so the store places them in the same partition, physically adjacent, sorted by <code>SK</code>. The join has been pre-computed by the choice of key.`,
      ],
      callout: { kind: 'insight', text: 'Overloaded composite keys let one table hold many entity types. Sharing a partition key is how you co-locate the rows a single read must return — the model is the query, frozen into keys.' },
      changes: ['~ users + orders + order_items → one table', '+ composite key: PK (partition) · SK (sort)', '+ user and orders share PK = USER#42'],
      metrics: { accessPatterns: 3, items: 4, itemsRead: 4, tables: 1 },
      scene: { view: 'table', note: 'One heterogeneous table: User, Order, Product items share a key-space via overloaded PK/SK.' },
    },
    { // 3 — TECHNIQUE: the one-read query
      chapter: 'technique', short: 'One read',
      title: 'An item collection in one read',
      body: [
        `Here is the payoff. The items sharing <code>PK=USER#42</code> form an <span class="term">item collection</span> — stored contiguously, already sorted by <code>SK</code>. The expensive three-table join from step 0 is now a single <code>Query</code>: <em>give me every item where PK = USER#42</em>. One request <b>sweeps</b> the contiguous run and returns the profile <b>and</b> both orders together.`,
        `No join, no scatter, no second round-trip — <b>one read</b>. Because every order's sort key starts with <code>ORDER#</code> (which sorts before <code>PROFILE</code>), we can even ask for just that sub-range — <code>begins_with(SK, 'ORDER#')</code>, "orders only" — and still pay for one request. The access pattern from step 1, "get a user with all their orders," is now exactly one database operation. "Get one order by id" is a single <code>GetItem</code> on <code>PK=USER#42, SK=ORDER#1001</code> when the caller knows the user; if it has only the order id, that pattern needs a secondary index keyed on it.`,
      ],
      callout: { kind: 'insight', text: 'An item collection is the join pre-computed into physical layout. A single Query sweeps a contiguous SK run — the user and every order come back in one read, zero joins.' },
      changes: ['~ 3-table join → one Query  (PK = USER#42)', '+ sweep returns profile + both orders', '+ one read · zero joins'],
      metrics: { accessPatterns: 3, items: 3, itemsRead: 3, tables: 1 },
      scene: { view: 'query', note: 'Query PK=USER#42 sweeps the item collection — user + both orders in a single read.' },
    },
    { // 4 — TRADEOFF
      chapter: 'tradeoff', short: 'Rigidity',
      title: 'Rigid, query-first, overloaded',
      body: [
        `The one read is not free. The design is <b>rigid</b>: it answers the patterns you planned for, and <em>only</em> those. Ask something the keys never anticipated — "all orders with status = new, across every user" — and there is no partition to sweep. That pattern needs a <span class="term">secondary index</span> or an outright key migration; it cannot be improvised the way a relational <code>WHERE</code> can.`,
        `The keys are also <b>opaque</b>: <code>USER#42</code> and <code>ORDER#1001</code> are encoded strings only the application understands, so the table needs a data dictionary to be read by a human. You have traded the relational model's flexibility — any query, some joins — for the NoSQL deal: <em>planned</em> queries, each one read, at the cost of everything unplanned.`,
      ],
      callout: { kind: 'warn', text: 'Single-table design is query-first and unforgiving. A new access pattern the keys did not anticipate means a new index or a migration — there is no cheap ad-hoc query to fall back on.' },
      changes: ['! "orders by status" — no partition to sweep', '! encoded keys need a data dictionary', '~ new pattern → secondary index or migration'],
      metrics: { accessPatterns: 3, items: 2, itemsRead: 2, tables: 1 },
      scene: { view: 'tradeoff', note: 'Planned patterns are instant; an unplanned one needs a secondary index or key migration.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The deal',
      title: 'Model to the queries',
      body: [
        `The whole method inverts relational habit. You do not normalize and hope; you <b>list the access patterns</b>, then design one table whose <span class="term">overloaded keys</span> make each pattern a single read. Heterogeneous items share a key-space, a partition key co-locates the rows a query must return, and the join disappears into physical layout.`,
        `Use this where the patterns are <b>known and stable</b> and read performance at scale is the priority — the hot paths of a high-traffic app. Avoid it where queries are exploratory and ever-changing; there a relational model's flexibility is worth its joins. Single-table design is a deliberate trade: <em>maximum read speed for the queries you committed to up front.</em>`,
      ],
      callout: { kind: 'insight', text: 'One table, overloaded composite keys, item collections per partition: the queries are the model. You buy one-read speed for planned patterns by giving up cheap flexibility for everything else.' },
      metrics: { accessPatterns: 3, items: 4, itemsRead: 3, tables: 1 },
      scene: { view: 'recap', note: 'Access patterns drive one table; overloaded keys turn each planned read into a single query.' },
    },
  ],
};
