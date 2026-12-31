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
    { text: 'Check every pattern against the keys: one request each, no Scan', step: 5 },
    { text: 'Model to the queries, overload the keys, and trade flexibility for one read', step: 6 },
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
      task: {
        kind: 'sort', title: 'Base keys or an index?',
        prompt: 'The table will use <code>PK=USER#&lt;id&gt;</code> for a user and their orders (<code>SK=PROFILE</code>, <code>SK=ORDER#…</code>) and <code>PK=PROD#&lt;id&gt;</code> for products. Which patterns can the base table answer in one request, and which need a secondary index (GSI)?',
        buckets: ['Base table: one Query or GetItem', 'Needs a GSI'],
        items: [
          { text: 'Get user 42 with all their orders', bucket: 0, why: 'One Query on PK = USER#42 returns the whole item collection.' },
          { text: 'Get user 42’s profile only', bucket: 0, why: 'A GetItem on PK = USER#42, SK = PROFILE.' },
          { text: 'Get user 42’s orders, without the profile', bucket: 0, why: 'A Query on PK = USER#42 with begins_with(SK, \'ORDER#\').' },
          { text: 'Get order 1001 when the caller knows it belongs to user 42', bucket: 0, why: 'Both key parts are known: GetItem on PK = USER#42, SK = ORDER#1001.' },
          { text: 'Get product A1 by id', bucket: 0, why: 'A GetItem on PK = PROD#A1.' },
          { text: 'Get order 1001 when only the order id is known', bucket: 1, why: 'The base key needs the user id first. A GSI keyed on the order id finds it in one request.' },
          { text: 'Find a user by email at login', bucket: 1, why: 'The partition key is the user id, not the email; a GSI on email makes it one Query.' },
          { text: 'All orders with status = new, across every user', bucket: 1, why: 'No partition holds them together; without a GSI on status this is a full Scan.' },
        ],
        explain: 'A Query needs the partition key value. Any pattern that starts from something other than the user id or product id needs its own index.',
      },
      scene: { view: 'patterns', note: 'Three access patterns the app runs — the spec the single table must satisfy.' },
    },
    { // 2 — TECHNIQUE: one table
      chapter: 'technique', short: 'One table',
      title: 'One table, a composite key',
      body: [
        `Now collapse all three tables into <b>one</b>. Every item gets a <span class="term">composite primary key</span>: a <code>PK</code> (partition key) and an <code>SK</code> (sort key). We <em>overload</em> these keys — the same two columns mean different things for different item types. A user profile is <code>PK=USER#42, SK=PROFILE</code>; that user's orders are <code>PK=USER#42, SK=ORDER#1001</code>, <code>ORDER#1002</code>, each carrying its order lines as a nested list (a bounded one-to-few, so embedding is fine). Products, which the third pattern reads on their own, get items under their own key, <code>PK=PROD#A1</code>.`,
        `The table is now <span class="term">heterogeneous</span>: User, Order and Product items live side by side, told apart only by their key values and a <code>type</code> attribute. Crucially, a user and their orders <b>share the same PK</b> — <code>USER#42</code> — so the store places them in the same partition, physically adjacent, sorted by <code>SK</code>. The join has been pre-computed by the choice of key.`,
        `One more decision hides in the sort key. A <code>Query</code> returns the collection in SK order, ascending by default or descending with <code>ScanIndexForward=false</code>, and string keys compare byte by byte. If the app lists a user's orders newest first, the SK must sort by time <em>as a string</em>: an ISO date ahead of the id, as in <code>ORDER#2024-03-14#1009</code>, does; a random id or a date written <code>14/03/2024</code> does not.`,
      ],
      callout: { kind: 'insight', text: 'Overloaded composite keys let one table hold many entity types. Sharing a partition key is how you co-locate the rows a single read must return — the model is the query, frozen into keys.' },
      changes: ['~ users + orders + order_items → one table', '+ composite key: PK (partition) · SK (sort)', '+ user and orders share PK = USER#42'],
      metrics: { accessPatterns: 3, items: 4, itemsRead: 4, tables: 1 },
      task: {
        kind: 'pick', title: 'Newest orders first',
        prompt: 'The app shows a user’s 10 most recent orders with one <code>Query</code>: <code>PK = USER#42</code>, <code>begins_with(SK, \'ORDER#\')</code>, <code>ScanIndexForward=false</code>, <code>Limit 10</code>. Which order sort keys make that return the right 10?',
        options: [
          { text: '<code>ORDER#2024-03-14#1009</code>: ISO-8601 date, then the order id', ok: true, why: 'Year-month-day strings sort in time order, and the id keeps two orders on the same day distinct.' },
          { text: '<code>ORDER#01HS6V…</code>: a ULID per order', ok: true, why: 'A ULID starts with its creation time, encoded so that string order is time order.' },
          { text: '<code>ORDER#5f0c2b9e-…</code>: a random UUID (v4)', ok: false, why: 'Random ids sort randomly, so the “last 10” are 10 arbitrary orders.' },
          { text: '<code>ORDER#14/03/2024#1009</code>: day/month/year', ok: false, why: 'The string sorts by day of the month first, so 31/01 comes after 14/03.' },
          { text: '<code>ORDER#999</code>, <code>ORDER#1000</code>: integer ids without padding', ok: false, why: 'Strings compare character by character: ORDER#999 sorts after ORDER#1000. Fixed-width, zero-padded ids would work.' },
          { text: 'Any id in the SK, plus a <code>created_at</code> attribute the Query sorts by', ok: false, why: 'A Query returns items only in sort-key order and Limit applies first; sorting on another attribute means reading every order and sorting in the app.' },
        ],
        explain: 'Only the sort key orders a Query. Put something in it whose string order is time order: an ISO date or timestamp, or a time-sortable id such as a ULID.',
      },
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
      task: {
        kind: 'sql', title: 'The Query, in SQL',
        prompt: `Here the single table is a SQLite table, <code>app_data</code>, and the order SKs carry the date as chosen in the previous step. Emulate the DynamoDB request <code>PK = 'USER#42' AND begins_with(SK, 'ORDER#')</code> with <code>ScanIndexForward=false</code>: return <code>sk</code>, <code>total</code>, <code>status</code> for user 42’s orders, <b>newest first</b> (SQLite dialect; row order is checked).`,
        setup: `CREATE TABLE app_data (pk TEXT, sk TEXT, type TEXT, name TEXT, total INT, status TEXT, PRIMARY KEY (pk, sk));
INSERT INTO app_data VALUES
 ('USER#42', 'ADDR#home',             'Address', '12 Elm St', NULL, NULL),
 ('USER#42', 'ORDER#2024-02-11#1001', 'Order',   NULL,  80, 'shipped'),
 ('USER#42', 'ORDER#2024-03-02#1002', 'Order',   NULL,  20, 'new'),
 ('USER#42', 'ORDER#2024-03-14#1009', 'Order',   NULL,  35, 'new'),
 ('USER#42', 'PROFILE',               'User',    'Ada', NULL, NULL),
 ('USER#7',  'ORDER#2024-03-05#1004', 'Order',   NULL,  60, 'shipped'),
 ('USER#7',  'PROFILE',               'User',    'Lin', NULL, NULL),
 ('PROD#A1', 'PROFILE',               'Product', 'Widget', 40, NULL);`,
        tables: ['app_data'],
        starter: `SELECT sk, total, status
FROM app_data
WHERE type = 'Order';`,
        solution: `SELECT sk, total, status
FROM app_data
WHERE pk = 'USER#42'
  AND sk LIKE 'ORDER#%'
ORDER BY sk DESC;`,
        ordered: true,
        hints: [
          'The partition key comes first: <code>pk = \'USER#42\'</code>. Filtering on <code>type</code> reads every user’s orders, which in DynamoDB would be a Scan.',
          '<code>begins_with(SK, \'ORDER#\')</code> is <code>sk LIKE \'ORDER#%\'</code>; <code>sk &lt;&gt; \'PROFILE\'</code> would also return the address item.',
          '<code>ScanIndexForward=false</code> is <code>ORDER BY sk DESC</code>: the date in the key makes string order time order.',
        ],
        explain: 'Partition key equality, a sort-key prefix, and the sort key’s own order: that is all a Query can do, and it is enough because the keys were designed for this read. The traps are other users’ orders, the address item in the same collection, and ascending order.',
      },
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
    { // 5 — INSIGHT: the access-pattern map
      chapter: 'insight', short: 'Pattern map',
      title: 'Check every pattern against the keys',
      body: [
        `Before any code ships, the design gets one last check: a table with every access pattern next to the <b>one request</b> that serves it and the key condition it uses. If a row needs a <code>Scan</code>, or two requests where one was promised, the keys are not finished. Write a few sample items and walk each pattern against them by hand.`,
        `For this app three patterns run on the base table: the user with their orders and the recent-orders list are <code>Query</code>s on <code>PK = USER#42</code>, and a product is a <code>GetItem</code>. The two patterns from step 4 that the base keys cannot answer get a <span class="term">global secondary index</span> each: one keyed on the order id, one on status. A status index needs care, because every new order lands under the same key value; real designs add a date or a shard suffix to spread it.`,
        `That is the working loop of single-table design. Start from the list of patterns, key the base table for the busiest one, add an index for each pattern it cannot serve, and prove every pattern on sample items. When a new pattern arrives months later, it joins the list and the loop runs again: a new index, or a key migration with a backfill.`,
      ],
      callout: { kind: 'tip', text: 'Keep the pattern map in the repo next to the table definition. Every row names one request and its key condition; a row that needs a Scan is a design bug, not a query to tune.' },
      changes: ['+ pattern → request map', '+ GSI1 on order id · GSI2 on status', '~ walk every pattern on sample items'],
      metrics: { accessPatterns: 5, items: 4, itemsRead: 3, tables: 1 },
      beats: [
        { say: 'One row per access pattern, each next to the single request that serves it.', show: ['pattern → one request'], para: 0,
          fx: [{ sweep: ['user + all orders', 'orders, newest first', 'product by id', 'order by id alone', 'orders by status'] }] },
        { say: 'Three patterns run on the base table: two Queries on USER#42 and a GetItem on PROD#A1.', show: ['user + all orders', 'orders, newest first', 'product by id', 'base table: 3 of 5'], para: 1,
          fx: [{ pulse: ['user + all orders', 'orders, newest first', 'product by id'], tone: 'good' }, { pulse: 'base table: 3 of 5', at: 700 }] },
        { say: 'The two patterns the base keys cannot answer each get a global secondary index.', show: ['order by id alone', 'orders by status', 'GSI1', 'GSI2'], para: 1,
          fx: [{ grow: 'GSI1' }, { grow: 'GSI2', at: 400 }, { tag: ['orders by status', 'spread the key'], tone: 'warn', at: 900 }] },
        { say: 'Every row is one request and none is a Scan, so the keys are done until a new pattern arrives.', show: ['pattern → one request', 'no Scan anywhere'], para: 2,
          fx: [{ pulse: 'no Scan anywhere', tone: 'good' }, { tint: ['no Scan anywhere', 'green'] }] },
      ],
      task: {
        kind: 'order', title: 'The design loop',
        prompt: 'Put the steps of single-table design in the order you do them.',
        items: [
          { text: 'List every access pattern: what the app asks, how often, and what comes back', why: 'The patterns are the specification; nothing can be keyed before they are known.' },
          { text: 'Choose PK and SK so the busiest pattern is a single Query or GetItem', why: 'The base table keys serve the most important read directly.' },
          { text: 'Add a GSI for each pattern the base table keys cannot answer', why: 'Indexes cover what the base keys could not, once those keys are fixed.' },
          { text: 'Write sample items and walk every pattern against them, one request each', why: 'Only a complete key design (base keys plus indexes) can be checked pattern by pattern.' },
          { text: 'When a new pattern arrives, add it to the list and go round again: a new GSI or a key migration with a backfill', why: 'The loop restarts from the list; a new pattern is never an ad-hoc Scan.' },
        ],
        explain: 'Patterns, base keys, indexes, verification, and back to the list when the app changes. Keying before the patterns are listed is how a table ends up needing a migration on day one.',
      },
      scene: { view: 'patternmap', note: 'Every access pattern mapped to one request: three on the base table, two on secondary indexes, none a Scan.' },
    },
    { // 6 — RECAP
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
