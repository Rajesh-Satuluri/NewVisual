/* content/single-table-design.js — "Single-Table Design", the DynamoDB-style
   pattern, as DATA. Its scene lives on the NoSQL canvas: heterogeneous items share
   one key-space, grouped into item collections a single query sweeps in one read. */

export const singleTableDesignLesson = {
  id: 'single-table-design',
  title: 'Single-Table Design',
  group: 'NoSQL & Access-Pattern Modeling',
  summary: 'One table holds many item types under an overloaded partition/sort key, so the items you read together share a partition and come back in a single query — the NoSQL answer to the join.',
  minutes: 9,
  level: 'advanced',
  metrics: ['collections', 'requests', 'itemsRead', 'joins'],
  legend: [],
  goals: [
    { text: 'One table stores heterogeneous item types under a generic PK/SK', step: 0 },
    { text: 'NoSQL has no join, so related data must be pre-grouped, not linked', step: 1 },
    { text: 'Items sharing a partition key form an item collection, sorted by sort key', step: 2 },
    { text: 'One query sweeps the whole collection — the join, done at write time', step: 3 },
    { text: 'The cost: opaque keys, access patterns fixed up front, hard to evolve', step: 4 },
    { text: 'Model every access pattern into the key design before you build', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'One table, many types',
      title: 'One table, many item types',
      body: [
        `In a relational schema each entity gets its own table. In <span class="term">single-table design</span> — the idiomatic DynamoDB pattern — a <b>single</b> table holds every entity type at once: users, orders, and order items all live together, told apart only by a generic <code>PK</code> (partition key) and <code>SK</code> (sort key) whose meaning is <em>overloaded</em> per item.`,
        `A user is <code>PK=USER#42, SK=PROFILE</code>; that user’s orders are <code>PK=USER#42, SK=ORDER#1001</code>. The keys carry structure as encoded strings, not as foreign keys. The schema looks almost empty — two key columns and a bag of attributes — because the design lives in the <b>key values</b>, not the columns.`,
      ],
      callout: { kind: 'insight', text: 'The table has no fixed columns beyond PK and SK. Entity type, relationships and hierarchy are all encoded into the key strings.' },
      aside: [
        { kind: 'practice', text: `The idiomatic move is to name the key attributes <b>generically</b> — literally <code>PK</code> and <code>SK</code>, not <code>userId</code> — because they hold <em>different</em> entity types per item. A common convention adds a plain <code>type</code> attribute (<code>"USER"</code>, <code>"ORDER"</code>) so code and GSIs can tell items apart without parsing the key string.` },
        { kind: 'gotcha', text: `Everything rides on key <em>format discipline</em>: <code>USER#42</code> vs <code>user#42</code> vs <code>USER-42</code> are three different partitions. With no schema to enforce it, one service writing the wrong prefix silently splits a collection in two. Teams put the key construction behind a single shared helper so the format can't drift.` },
      ],
      metrics: { collections: 1, requests: 1, itemsRead: 3, joins: 0 },
      scene: { view: 'items', note: 'One table holding user, order and order-item records, distinguished only by overloaded PK/SK values.' },
    },
    { // 1 PROBLEM (no joins)
      chapter: 'problem', short: 'There is no join',
      title: 'NoSQL has no join to lean on',
      body: [
        `The relational design is three tables and a query that joins them: <code>users ⋈ orders ⋈ order_items</code>. A document or wide-column store offers <b>no join operator at all</b> — and at scale that is deliberate, because a distributed join means fanning a query across many partitions and nodes, the exact pattern that does not scale.`,
        `So the join cannot happen at read time. If the application needs a user <em>with</em> their orders in one fast request, those items must already be <b>sitting next to each other on disk</b> before the request arrives. You pre-compute the join by where you <em>place</em> the data.`,
      ],
      callout: { kind: 'warn', text: 'A distributed join scatters a query across partitions — the one thing a scalable store refuses to do. Placement replaces the join.' },
      aside: [
        { kind: 'practice', text: `<span class="term">DynamoDB</span> has no join operator at all — not a slow one, <em>none</em>. The alternatives it does offer make the point: <code>BatchGetItem</code> fetches up to a fixed batch of items by key, and <code>TransactGetItem</code> reads a small fixed set atomically. Neither relates rows; both just fetch keys you already computed. Relating data is your job, done by placement.` },
        { kind: 'gotcha', text: `The relational instinct — store a <code>user_id</code> on the order and "join later" — is the trap: later there is no cheap join, so you'd issue one query per order to fetch its user. Single-table design co-locates them <b>at write time</b> under a shared <code>PK</code> precisely so that N+1 read pattern never exists.` },
      ],
      changes: ['~ no join operator', '! related items must be co-located at write time'],
      metrics: { collections: 3, requests: 3, itemsRead: 7, joins: 2 },
      scene: { view: 'nojoin', note: 'Three relational tables joined at read time — the access the single-table design must reproduce without a join.' },
    },
    { // 2 TECHNIQUE (item collection)
      chapter: 'technique', short: 'Item collections',
      title: 'Share a partition key, share a home',
      body: [
        `The mechanism is the <span class="term">item collection</span>: every item with the same partition key is stored together in one partition, physically contiguous, sorted by sort key. Give the user profile and all of the user’s orders the same <code>PK=USER#42</code>, and the database lays them out side by side on a single node.`,
        `The sort key then imposes order and enables range scans: <code>SK=PROFILE</code> sorts before <code>SK=ORDER#1001 &lt; ORDER#1002</code>, so the profile and the orders form one tidy, ordered run. The relationship is not a pointer to follow — it is <b>adjacency</b>.`,
      ],
      callout: { kind: 'tip', text: 'Same partition key = same partition = physically together. The sort key orders the collection and powers range reads.' },
      aside: [
        { kind: 'practice', text: `The read is one <code>Query</code>: <code>PK = "USER#42" AND begins_with(SK, "ORDER#")</code> returns just the orders, while <code>PK = "USER#42"</code> alone sweeps the profile and every order in sort-key order. The <code>SK</code> prefix is what lets one partition hold many item types yet still be sliced by type.` },
        { kind: 'gotcha', text: `Co-location has a ceiling: all items under one <code>PK</code> form an <b>item collection</b>, and in <span class="term">DynamoDB</span> a partition can't grow without bound. A key like <code>PK = "TENANT#acme"</code> for a giant customer makes one unbounded, hot collection — model so each partition stays bounded (shard the key, or bucket by time) rather than letting one grow forever.` },
      ],
      changes: ['+ PK=USER#42 shared by profile + orders', '~ sorted by SK into one contiguous run'],
      metrics: { collections: 1, requests: 1, itemsRead: 3, joins: 0 },
      scene: { view: 'collection', note: 'All USER#42 items in one partition, sorted by SK — profile first, then each order, physically adjacent.' },
    },
    { // 3 TECHNIQUE (one query sweeps it)
      chapter: 'technique', short: 'One query, one read',
      title: 'One query returns the whole collection',
      body: [
        `Because the collection is contiguous, a single query — <code>PK = USER#42</code> with an optional sort-key range — returns the user <em>and</em> every order in <b>one read</b>, no join, no second round-trip. The work a relational engine does per-query (joining three tables) was done once, at write time, by choosing the keys.`,
        `This is the trade at the heart of NoSQL modeling: you move effort from read time to write/design time. Each access pattern the app needs is satisfied by one key lookup or one range sweep, which is what lets these stores hold single-digit-millisecond latency at any scale.`,
      ],
      callout: { kind: 'insight', text: 'The join happened when you chose the partition key. The query just sweeps a run that is already sitting together.' },
      aside: [
        { kind: 'practice', text: `<span class="term">DynamoDB</span> advertises single-digit-millisecond reads precisely because this <code>Query</code> touches <em>one</em> partition and returns an already-sorted run — no planner, no join, no cross-node gather. The latency is predictable because the work was fixed when you chose the key, not computed per request.` },
        { kind: 'gotcha', text: `One <code>Query</code> is paginated, not unlimited: <span class="term">DynamoDB</span> returns at most ~1 MB per call and hands back a <code>LastEvaluatedKey</code> to continue. A huge item collection is still "one read" logically but several network round-trips in practice — bound the collection, or page deliberately, so the hot path stays a single call.` },
      ],
      metrics: { collections: 1, requests: 1, itemsRead: 3, joins: 0 },
      scene: { view: 'query', note: 'Query PK=USER#42 sweeps the whole item collection in one read — the pre-computed join.' },
    },
    { // 4 TRADEOFF
      chapter: 'tradeoff', short: 'The price',
      title: 'Keys are opaque and hard to change',
      body: [
        `Single-table design pays for its speed with <b>rigidity</b>. The key strings are cryptic (<code>USER#42 / ORDER#1001</code>), the table is unreadable without a data dictionary, and because every access pattern is baked into the key layout, a <em>new</em> query the design did not anticipate may require a secondary index or a full migration of the keys.`,
        `It also demands that you know your <b>access patterns up front</b> — the exact inversion of relational modeling, where a normalized schema answers questions you had not thought of yet via ad-hoc joins. Single-table design is fastest when the access patterns are known and stable, and most painful when they churn.`,
      ],
      callout: { kind: 'warn', text: 'You trade query flexibility for latency. Unanticipated access patterns are expensive; normalize instead when the questions keep changing.' },
      aside: [
        { kind: 'practice', text: `Teams tame the opacity by designing on paper first — a tool like <span class="term">NoSQL Workbench</span> for DynamoDB lets you lay out the overloaded keys and every GSI against the access-pattern list before writing code. The encoded keys stay cryptic, but the design is reviewed as a whole rather than discovered item by item.` },
        { kind: 'gotcha', text: `The honest counter-case: single-table design shines for known, high-scale OLTP access patterns and fights you for analytics and exploration. If your product's questions are still churning, a normalized relational schema — or spreading entities across a few DynamoDB tables — is often the saner choice. "One table" is a technique, not a commandment.` },
      ],
      changes: ['! opaque keys, no ad-hoc queries', '! a new access pattern → new index or migration'],
      metrics: { collections: 1, requests: 1, itemsRead: 3, joins: 0 },
      scene: { view: 'tradeoff', note: 'Flexibility traded for latency: known patterns are instant, but an unplanned query needs a new index or key migration.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Design the keys',
      title: 'Model the access patterns into the keys',
      body: [
        `Single-table design is the purest expression of query-first modeling. List every access pattern the application needs, then design partition and sort keys so that each pattern is one lookup or one range sweep over an item collection that is already co-located. The join is replaced by <b>placement</b>, computed once when you write.`,
        `The result is a table that looks strange to a relational eye — heterogeneous items, encoded keys, no visible relationships — but answers each known query in a single millisecond-scale read. Secondary indexes (the next lesson) add the access patterns a single key layout cannot cover on its own.`,
      ],
      callout: { kind: 'insight', text: 'One table, overloaded keys, co-located collections: the join moved to design time so every read is a single sweep.' },
      aside: [
        { kind: 'practice', text: `The complete recipe: list every access pattern, design the overloaded <code>PK</code>/<code>SK</code> so each is one <code>Query</code> or <code>GetItem</code>, then add <b>overloaded GSIs</b> (generic <code>GSI1PK</code>/<code>GSI1SK</code> attributes reused across entity types) for the patterns the base key can't serve. One table, a handful of indexes, every query a single read.` },
        { kind: 'tryit', text: `Sketch it for a blog: items <code>USER#alice | PROFILE</code>, <code>USER#alice | POST#2024-01-02</code>, <code>POST#99 | COMMENT#001</code>. Then write the <code>Query</code> for "Alice's posts newest-first" (<code>PK = "USER#alice", begins_with(SK,"POST#"), ScanIndexForward=false</code>) and confirm it's one partition read.` },
      ],
      metrics: { collections: 1, requests: 1, itemsRead: 3, joins: 0 },
      scene: { view: 'recap', note: 'The access patterns, encoded into PK/SK: each is one read over a pre-grouped item collection.' },
    },
  ],
};
