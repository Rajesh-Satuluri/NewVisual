/* content/embedding-vs-referencing.js — "Embedding vs Referencing", the central
   document-modeling decision, as DATA. Embed what is owned, bounded and read
   together; reference what is shared, unbounded or large. Its scene lives on the
   NoSQL canvas: an embedded sub-doc vs a ref pointer with an arrow to a second doc. */

export const embeddingVsReferencingLesson = {
  id: 'embedding-vs-referencing',
  title: 'Embedding vs Referencing',
  group: 'NoSQL & Access-Pattern Modeling',
  summary: 'Every document model faces one choice per relationship: embed the related entity inside the document, or reference it by id. Embed what is owned, bounded and read-together; reference what is shared, unbounded or large; bound growing arrays (bucket, subset, outlier) and embed only frozen fields beside the id (extended reference).',
  minutes: 11,
  level: 'intermediate',
  metrics: ['requests', 'duplication', 'collections', 'nesting'],
  legend: [],
  goals: [
    { text: 'Every relationship in a document model is either embedded or referenced', step: 0 },
    { text: 'Embedding nests the related entity: one read, but it duplicates shared data', step: 1 },
    { text: 'Referencing stores a pointer id: no duplication, but an extra round-trip', step: 2 },
    { text: 'The rule: embed owned+bounded+read-together, reference shared/unbounded/large', step: 3 },
    { text: 'Unbounded arrays hit the 16 MB limit: bucket, subset and outlier patterns', step: 4 },
    { text: 'Embedded live fields go stale: the update anomaly of copies', step: 5 },
    { text: 'Extended reference: embed frozen summary fields plus the id', step: 6 },
    { text: 'Pick embed or reference per relationship from ownership and access', step: 7 },
  ],

  check: {
    q: `Every order document embeds the customer’s name, email and ship-to address. Ada changes her email, and her old orders still show <code>ada@old.io</code>. Following the lesson, what is the better shape?`,
    answer: 1,
    options: [
      { text: `Keep everything embedded and run <code>updateMany</code> on every email change.`, why: `That makes you own a fan-out update that isn’t atomic across documents unless wrapped in a transaction; a failure halfway leaves some orders old and some new.` },
      { text: `Embed the id plus fields frozen at order time; read the email via the id.`, why: `Right. This is the extended reference: snapshot only what should not change (name and ship-to at the time of the order) and read live fields like the current email via the reference.` },
      { text: `Reference everything, ship-to address included, so no field can ever go stale.`, why: `The ship-to address on an order is meant to keep its old value; it records where that order went. Referencing it would rewrite history.` },
      { text: `Move the orders into the customer document so the email is stored once.`, why: `A customer’s orders grow with usage, so embedding them is unbounded. You swap a stale copy for a document marching toward 16 MB.` },
    ],
  },

  steps: [
    { // 0 SETUP — the choice
      chapter: 'setup', short: 'One choice',
      title: 'Embed it, or point to it',
      body: [
        `Once you store an aggregate as a document, every relationship it has forces one decision: do you <span class="term">embed</span> the related entity — nest it as a sub-object or array right inside the document — or <span class="term">reference</span> it, storing only its id and fetching it separately? This single choice, made per relationship, is the heart of document modeling.`,
        `Consider an <code>order</code> that has a <code>customer</code> and a list of <code>items</code>. Embedding puts the customer and items <b>inside</b> the order document; referencing stores <code>customer_id</code> and <code>item_ids</code> and leaves the real records elsewhere. Both are valid — they trade off differently, and the data's shape and access pattern decide which wins.`,
      ],
      callout: { kind: 'insight', text: 'Embed vs reference is decided per relationship, not per database. The same app embeds some relationships and references others.' },
      aside: [
        { kind: 'practice', text: `In MongoDB this is literally two shapes for the same data: an <code>orders</code> doc with <code>items: [...]</code> embedded, versus one holding <code>customer_id</code> and resolving it with <code>$lookup</code> or a second <code>findOne</code>. Same split in DynamoDB between one item and a reference.` },
        { kind: 'gotcha', text: `There is no global right answer — the <em>same</em> order can embed its line items (owned, read together) while referencing its customer (shared across thousands of orders). Deciding once for the whole database is the mistake.` },
      ],
      metrics: { requests: 1, duplication: 0, collections: 1, nesting: 2 },
      scene: { view: 'choice', note: 'One order with a customer and items: embed them inside the document, or reference them by id and fetch separately.' },
    },
    { // 1 TECHNIQUE — embed
      chapter: 'technique', short: 'Embed: one read',
      title: 'Embedding: everything in one read',
      body: [
        `<b>Embedding</b> nests the related data directly inside the parent. The order carries its <code>items</code> array and its <code>shipping_address</code> sub-object in the same document, so loading the order returns everything it needs in a <b>single read</b> — no join, no second round-trip. When the app always reads the order <em>with</em> these parts, embedding matches the access pattern exactly.`,
        `The cost is <span class="term">duplication</span>. If a product's name and price are embedded in every order that bought it, that product is copied into a thousand documents. The data is fast to read but redundant to store, and a change to the shared fact — a price correction — must now rewrite every copy. Embedding duplicates whatever it nests.`,
      ],
      callout: { kind: 'tip', text: 'Embed when the parts are read together and owned by the parent. One read is the payoff; duplication of shared facts is the price.' },
      aside: [
        { kind: 'practice', text: `Embedding shines on the receipt read: <code>{ _id, items: [...], shipping_address: {...} }</code> comes back in one <code>findOne</code>, no join pipeline. This is the document store's headline win over a relational multi-join.` },
        { kind: 'gotcha', text: `The product embedded in a thousand orders means a price correction is a thousand-document update — a multi-document write with no transaction guarantee unless you wrap it, and it can partially fail halfway through.` },
      ],
      changes: ['+ items & address embedded in the order', '~ one read, zero joins', '! shared product data duplicated per order'],
      metrics: { requests: 1, duplication: 3, collections: 1, nesting: 3 },
      scene: { view: 'embed', note: 'The order with items and address embedded — one read returns the whole document, but shared product data is duplicated.' },
    },
    { // 2 TECHNIQUE — reference
      chapter: 'technique', short: 'Reference: a pointer',
      title: 'Referencing: a pointer, fetched later',
      body: [
        `<b>Referencing</b> stores only a pointer — the id of the related entity — and keeps the real record in its own collection. The order holds <code>customer_id: "u#42"</code>; the customer lives once in the <code>users</code> collection. Nothing is duplicated, so the shared fact has exactly one home and a change is written in exactly one place. References are also <b>unbounded-safe</b>: a list of ids never blows past a document size limit.`,
        `The price is an <b>extra round-trip</b>. To show the order <em>with</em> the customer's name, the app does a second read — follow the id, fetch the user — or performs an application-side join. You pay one more request per reference to keep the data normalized and bounded.`,
      ],
      callout: { kind: 'insight', text: 'A reference is a foreign key you dereference in the app. One copy of the shared fact, unbounded-safe — at the cost of a second read.' },
      aside: [
        { kind: 'practice', text: `A reference is a foreign key you resolve yourself: store <code>customer_id: "u#42"</code>, then <code>db.users.findOne({ _id: "u#42" })</code> or a <code>$lookup</code> stage. The customer lives once, so an email change is a single write.` },
        { kind: 'gotcha', text: `References are <b>unbounded-safe</b> — an array of ids can't blow the 16&nbsp;MB limit the way an array of full sub-documents can — but a list of thousands of ids still has to be paged, and resolving them one-by-one is the <span class="term">N+1</span> round-trip trap.` },
      ],
      changes: ['+ customer_id stored as a pointer', '~ customer lives once in its own collection', '! an extra read to resolve the reference'],
      metrics: { requests: 2, duplication: 0, collections: 2, nesting: 1 },
      scene: { view: 'reference', note: 'The order stores customer_id and points to a separate user document — no duplication, but a second read resolves it.' },
    },
    { // 3 TECHNIQUE — the decision rule
      chapter: 'technique', short: 'The rule',
      title: 'Owned & bounded, or shared & large',
      body: [
        `The decision follows three questions about the related data. <b>Ownership:</b> is it owned by this parent (an order's line items) or shared across many (a product in many orders)? <b>Boundedness:</b> is the collection bounded (a handful of addresses) or unbounded (every event ever)? <b>Access:</b> is it always read <em>with</em> the parent, or often on its own?`,
        `The rule falls out: <span class="term">embed</span> what is <b>owned, bounded, and read-together</b>; <span class="term">reference</span> what is <b>shared, unbounded, or large</b>. An order's line items — owned, bounded, read with the order — embed. A customer shared across thousands of orders, or an unbounded activity log — reference. Apply it per relationship and the model almost designs itself.`,
      ],
      callout: { kind: 'tip', text: 'Embed owned + bounded + read-together. Reference shared, unbounded, or large. Three questions settle every relationship.' },
      aside: [
        { kind: 'practice', text: `The rule maps straight onto real schemas: an order's line items (owned, bounded, read with the order) embed; a product in many orders, or an unbounded activity log, reference. Run the three questions per relationship and the model falls out.` },
        { kind: 'gotcha', text: `"Bounded" is the one people misjudge — a list that looks small in testing (a user's addresses) is fine, but anything that grows with usage (comments, events, followers) is unbounded and must be referenced, even if today it holds three rows.` },
      ],
      changes: ['~ owned + bounded + read-together → embed', '~ shared / unbounded / large → reference'],
      metrics: { requests: 1, duplication: 0, collections: 2, nesting: 2 },
      scene: { view: 'rule', note: 'The decision rule: embed owned, bounded, read-together data; reference shared, unbounded, or large data.' },
    },
    { // 4 PROBLEM — unbounded arrays and the 16 MB limit
      chapter: 'problem', short: 'Unbounded arrays',
      title: 'Unbounded arrays hit the 16 MB wall',
      body: [
        `"Bounded" has a hard number behind it. A MongoDB document can be at most <b>16&nbsp;MB</b> (the BSON document limit). Embed a post's <code>comments</code> as an array and a viral post keeps <code>$push</code>-ing into one document until a write is rejected. Long before that it hurts: every read of the post drags every comment over the wire, every push rewrites a bigger document, and an index on the array grows with it.`,
        `Three patterns keep the embedding while bounding the document. <span class="term">Bucket</span>: put children in fixed-size documents — <code>{ post_id, bucket: 8, count: 37, comments: [...] }</code> — and push into the current bucket until it is full. <span class="term">Subset</span>: embed only the hot few (the last 10 reviews, for the product page) and keep the full list in its own collection. <span class="term">Outlier</span>: when almost every document is small but a rare one is huge (a celebrity's followers), keep the normal shape and set <code>has_overflow: true</code> on the giant, spilling the excess into overflow documents only it needs.`,
      ],
      callout: { kind: 'warn', text: 'Anything that grows with usage is unbounded. Bucket it, embed a capped subset, or flag the outliers — never let one array grow forever.' },
      aside: [
        { kind: 'practice', text: `Bucket write in one call: <code>updateOne({ post_id: "p#9", count: { $lt: 100 } }, { $push: { comments: c }, $inc: { count: 1 } }, { upsert: true })</code> fills the open bucket or starts a new one (add a bucket number for ordering). Subset: <code>$push: { recent_reviews: { $each: [r], $slice: -10 } }</code> keeps only the newest 10.` },
        { kind: 'gotcha', text: `16&nbsp;MB is the ceiling, not the target. Working sets are measured in documents, so a 2&nbsp;MB "bounded" document still costs 2&nbsp;MB of cache and network on every read that only wanted the title. Size documents to what the common read needs.` },
      ],
      changes: ['! comments[] grows with usage → 16 MB limit', '+ bucket: fixed-size child documents', '+ subset: embed the last 10, rest in a collection', '+ outlier: has_overflow on the rare giant'],
      metrics: { requests: 1, duplication: 1, collections: 2, nesting: 2 },
      beats: [
        { say: 'The post embeds its comments in one array, read with the post. Fine at ten comments.', show: ['post'], para: 0,
          fx: [{ sweep: ['#p-arr', '#p-c0', '#p-c1'], each: 360 }] },
        { say: 'But comments grow with usage. A viral post pushes 480,000 of them into the same document.', show: ['post'], para: 0,
          fx: [{ pulse: '#p-more', tone: 'bad' }, { tag: ['post', 'unbounded'], tone: 'bad', at: 500 }] },
        { say: 'MongoDB caps a document at 16 MB. The array grows until a write is rejected.', show: ['post', '16 MB BSON'], para: 0,
          fx: [{ pulse: '16 MB BSON', tone: 'bad' }, { cross: '#p-more', at: 600 }] },
        { say: 'Bucket: children go in fixed-size documents. New comments land in the open bucket.', show: ['bucket · fixed-size docs'], para: 1,
          fx: [{ sweep: ['#pt0-a', '#pt0-b'], each: 400 }, { pulse: '#pt0-b', tone: 'good', at: 900 }] },
        { say: 'Subset: embed only the 10 reviews the page shows; the full list lives in its own collection.', show: ['subset · embed the hot few'], para: 1,
          fx: [{ pulse: '#pt1-a', tone: 'good' }, { draw: ['#pt1-a', '#pt1-b'], at: 600 }] },
        { say: 'Outlier: most users stay small; the rare giant is flagged has_overflow and spills the rest.', show: ['outlier · flag the rare giant'], para: 1,
          fx: [{ sweep: ['#pt2-a', '#pt2-b'], each: 400 }, { pulse: '#pt2-b', tone: 'warn', at: 900 }] },
      ],
      scene: { view: 'bounded', note: 'A post whose embedded comments grow toward the 16 MB document limit, and the bucket, subset and outlier patterns that bound it.' },
    },
    { // 5 PROBLEM — update anomalies of embedded copies
      chapter: 'problem', short: 'Stale copies',
      title: 'Embedded copies go stale',
      body: [
        `Embedding a field that keeps changing is denormalization, with its classic <span class="term">update anomaly</span>. Put the customer's <code>email</code> inside every order and it now exists once per order. When Ada changes her email, the <code>user</code> document is right and every order still says <code>ada@old.io</code> — until something rewrites them all.`,
        `That rewrite is <code>updateMany({ "customer._id": "u#42" }, { $set: { "customer.email": … } })</code>: each document is updated atomically, but the set as a whole is not unless you wrap it in a multi-document transaction, so a failure halfway leaves some orders new and some old. The way out is to <b>split the fields by how they change</b>: embed only what is frozen by meaning (the name and ship-to address <em>at the time of the order</em>) plus the reference id, and read live fields (current email) through the id. That is the <span class="term">extended reference</span> pattern, next.`,
      ],
      callout: { kind: 'warn', text: 'Embed a live field and you own its fan-out update. Embed only frozen fields, and reference the live ones by id.' },
      aside: [
        { kind: 'practice', text: `MongoDB writes to a single document are atomic; across documents they need a transaction (replica sets since 4.0, sharded clusters since 4.2) to be all-or-nothing. When an embedded copy truly must track its source, teams often propagate the change asynchronously from a <span class="term">change stream</span> on the source collection and accept a short window of stale copies.` },
        { kind: 'gotcha', text: `Not every copy is an anomaly. <code>product_name</code> and <code>price_at_purchase</code> on an order are <em>supposed</em> to keep the old value — they record what was sold. The test is intent: if the copy should change when the source does, it is a live field and should not be embedded without a plan to update it.` },
      ],
      changes: ['! live email embedded in N orders → N stale copies', '~ updateMany is atomic per document, not across them', '+ embed frozen fields + id; read live fields via the id'],
      metrics: { requests: 1, duplication: 3, collections: 2, nesting: 2 },
      beats: [
        { say: 'Each order embeds a copy of the customer, email included: ada@old.io, three times over.', show: ['order o#1001', 'order o#1002', 'order o#1003'], para: 0,
          fx: [{ sweep: ['#o0-e', '#o1-e', '#o2-e'], each: 360 }] },
        { say: 'Ada changes her email. The user document now says ada@new.io …', show: ['user'], para: 0,
          fx: [{ pulse: '#u-email', tone: 'good' }, { tag: ['user', 'source of truth'], tone: 'good', at: 400 }] },
        { say: '… and every embedded copy is stale. That is the update anomaly.', show: ['user', 'order o#1001', 'order o#1002', 'order o#1003', 'copies?'], para: 0,
          fx: [{ tint: ['order o#1001', 'rose'] }, { tint: ['order o#1002', 'rose'], at: 200 }, { tint: ['order o#1003', 'rose'], at: 400 }, { tag: ['order o#1003', 'stale'], tone: 'bad', below: true, at: 600 }] },
        { say: 'Fixing it is updateMany over every order: atomic per document, not across them. A failure leaves a mix.', show: ['updateMany', 'order o#1001', 'order o#1002'], para: 1,
          fx: [{ fly: ['updateMany', '#o0-e'], kind: 'write', label: 'new', stay: false }, { fly: ['updateMany', '#o1-e'], kind: 'bad', label: 'fail', at: 500, stay: false }] },
        { say: 'Better: embed only frozen fields plus the id, and read the live email through the id.', show: ['fix: extended reference', 'user'], para: 1,
          fx: [{ ghost: '#o0-e' }, { ghost: '#o1-e', at: 150 }, { ghost: '#o2-e', at: 300 }, { pulse: 'fix: extended reference', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'anomaly', note: 'A live email copied into every order goes stale when the user changes it — the update anomaly that extended references avoid.' },
    },
    { // 6 TRADEOFF / HYBRID
      chapter: 'tradeoff', short: 'The hybrid',
      title: 'Embed a summary, reference the rest',
      body: [
        `The two are not exclusive — the <b>hybrid</b>, MongoDB's <span class="term">extended reference</span> pattern, captures most of the benefit of both and avoids the stale-copy anomaly. Embed a small, stable <em>summary</em> of the related entity for the common read, and keep a reference to the full document for when more is needed. An order embeds <code>product_name</code> and <code>price_at_purchase</code> (enough to render the receipt in one read) and also stores <code>product_id</code> to fetch live stock or reviews.`,
        `This deliberately duplicates a <em>little</em> stable data to avoid the extra read on the hot path, while the reference keeps the full, changing record in one place. The embedded snapshot is often exactly what you want anyway — <code>price_at_purchase</code> should <b>not</b> change when the product's price later does. Pick what to snapshot carefully: duplicate only fields that are stable or meant to be frozen.`,
      ],
      callout: { kind: 'warn', text: 'The hybrid duplicates a small, stable summary on purpose. It is wrong only if you snapshot volatile fields and let them drift from the source of truth.' },
      aside: [
        { kind: 'practice', text: `The hybrid embeds a frozen snapshot plus a live pointer: <code>{ product_id, product_name, price_at_purchase, ... }</code>. The snapshot renders the receipt in one read; the <code>product_id</code> fetches live stock or reviews when needed. This is MongoDB's <span class="term">extended reference</span> pattern.` },
        { kind: 'gotcha', text: `Snapshot only stable or deliberately-frozen fields. <code>price_at_purchase</code> and the <code>product_name</code> printed on the receipt <em>should</em> stay fixed — but embed a field you expect to stay live (current price, stock, rating) and it silently drifts from the source of truth, giving you the worst of both choices.` },
      ],
      changes: ['+ embed a stable summary (name, price_at_purchase)', '+ reference the full product by id', '! snapshot only stable or frozen fields'],
      metrics: { requests: 1, duplication: 1, collections: 2, nesting: 2 },
      scene: { view: 'hybrid', note: 'A hybrid: a small stable summary embedded for the one-read path, plus a reference to the full product document.' },
    },
    { // 7 RECAP
      chapter: 'recap', short: 'Per relationship',
      title: 'Decide each relationship on its merits',
      body: [
        `Embedding and referencing are the two moves of document modeling, chosen <b>per relationship</b> from ownership, boundedness, and access pattern. Embedding gives one read but duplicates shared data and risks unbounded growth. Referencing avoids duplication and stays unbounded-safe but costs an extra round-trip. Neither is the default; the data decides.`,
        `The rule — embed owned + bounded + read-together, reference shared + unbounded + large, hybridize with a stable embedded summary — turns the choice from guesswork into a checklist. Two guard rails finish it: an array that grows with usage is unbounded, so <b>bucket</b> it, embed a capped <b>subset</b>, or flag the <b>outliers</b> before it nears 16&nbsp;MB; and an embedded <em>live</em> field is an update anomaly waiting to happen, so embed only frozen fields beside the id (<b>extended reference</b>). It is query-first design applied inside a single document: shape each relationship around how it is read, and the extra reads disappear where they matter most.`,
      ],
      callout: { kind: 'insight', text: 'One read vs no duplication is the trade. Embed what is owned and bounded; reference what is shared and large; snapshot the stable middle.' },
      aside: [
        { kind: 'practice', text: `This is query-first design applied inside one document, and it recurs at larger scale: DynamoDB single-table modeling and Cassandra denormalized query tables are both "shape each relationship around how it is read".` },
        { kind: 'tryit', text: `For each relationship write one line: who owns it, is it bounded, is it read with the parent. Three yeses &rarr; embed. Any no &rarr; reference, or snapshot the stable part and reference the rest.` },
      ],
      metrics: { requests: 1, duplication: 1, collections: 2, nesting: 2 },
      scene: { view: 'recap', note: 'The hybrid order: owned items embedded, shared product referenced, a stable summary snapshotted for the one-read path.' },
    },
  ],
};
