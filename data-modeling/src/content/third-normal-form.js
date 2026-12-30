/* content/third-normal-form.js — the "Third Normal Form (3NF)" lesson, as DATA.
   Same shape as content/data-model-basics.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/third-normal-form-scene.js and rendered through the shared
   course shell.

   This is a CONCEPTUAL lesson — the second rung after 2NF on the normalization
   ladder (…2NF → 3NF → BCNF → 4NF/5NF). It is distinct from the interactive
   'normalization-lab': here one idea, transitive dependency, is drawn out in a
   fixed snapshot per step. */

export const thirdNormalFormLesson = {
  id: 'third-normal-form',
  title: 'Third Normal Form (3NF)',
  group: 'ER & Relational Design',
  summary: '3NF removes transitive dependencies — a non-key attribute must not depend on another non-key attribute. It is the normal form most operational schemas are designed to.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['normalForm', 'redundancy', 'anomalies', 'duplication'],
  legend: [],
  goals: [
    { text: 'A transitive dependency hides a second entity inside one table', step: 0 },
    { text: 'Redundant, derived facts breed update anomalies', step: 1 },
    { text: '3NF decomposes the chain into one table per determinant', step: 2 },
    { text: 'The rule: depend on the key, the whole key, and nothing but the key', step: 3 },
    { text: '3NF is the default target for transactional (OLTP) schemas', step: 4 },
    { text: 'No non-key attribute depends on another non-key attribute', step: 5 },
  ],

  check: {
    q: `<code>orders(order_id, customer_id, customer_city, customer_zip)</code>. Customer 42 moves, and the UPDATE misses two of their 50 order rows. What is the underlying problem and the fix?`,
    answer: 3,
    options: [
      { text: `A partial dependency; split the composite key, which is the 2NF fix.`, why: `The key is order_id alone, a single column with no parts, so a partial dependency is impossible here.` },
      { text: `The schema is fine; running the UPDATE in a transaction would have fixed it.`, why: `A transaction can keep the 50-row rewrite consistent, but it is still 50 writes for one fact. The redundancy is the real defect.` },
      { text: `Index customer_id so that the UPDATE reliably finds every row.`, why: `An index makes the rows quicker to find. It does nothing about the same fact being stored 50 times.` },
      { text: `order_id → customer_id → city is transitive; move city and zip into customers.`, why: `Right. City and zip describe the customer, not the order. Stored once in customers, keyed on customer_id, the move is a one-row update.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'A transitive chain',
      title: 'A non-key depends on a non-key',
      body: [
        `By the time a table reaches <span class="term">second normal form</span>, every non-key attribute depends on the <em>whole</em> key. 3NF asks a subtler question: do any of those non-key attributes depend on <em>each other</em>? Here is an <code>orders</code> table keyed on <code>order_id</code> that also carries <code>customer_id</code>, <code>customer_city</code> and <code>customer_zip</code>.`,
        `Look at the chain. <code>order_id</code> determines <code>customer_id</code>, and <code>customer_id</code> in turn determines <code>customer_city</code> and <code>customer_zip</code>. The city and zip do not describe the <em>order</em> at all — they describe the <b>customer</b>. That indirect link, <code>key → non-key → non-key</code>, is a <span class="term">transitive dependency</span>.`,
      ],
      callout: { kind: 'insight', text: 'A transitive dependency is a second entity hiding in plain sight: customer facts, stored in an orders row because an order happens to name a customer.' },
      aside: [
        { kind: 'practice', text: `This <code>order → customer → city</code> chain is the textbook case because it's everywhere — a denormalized "wide" orders table from a CSV import, or an ORM that eagerly flattened a join. Spotting <code>key → non-key → non-key</code> is the single most common 3NF fix in practice.` },
        { kind: 'gotcha', text: `<code>city</code> and <code>zip</code> are themselves a famous trap — <code>zip → city</code> usually holds, so a table carrying both can violate 3NF (or BCNF) in a second, hidden way. Real addresses are messier than they look; "obvious" columns often carry extra FDs.` },
      ],
      metrics: { normalForm: '2NF', redundancy: 64, anomalies: 3, duplication: 9 },
      beats: [
        { say: 'orders is keyed on order_id. Each row is one order.', show: ['orders.order_id'], para: 0, fx: [{ pulse: 'orders.order_id' }] },
        { say: 'order_id determines customer_id: each order belongs to one customer.', show: ['orders.order_id', 'orders.customer_id'], para: 1, fx: [{ fly: ['orders.order_id', 'orders.customer_id'], kind: 'read', side: 'left' }] },
        { say: 'customer_id in turn determines customer_city and customer_zip.', show: ['orders.customer_id', 'orders.customer_city', 'orders.customer_zip'], para: 1, fx: [{ fly: ['orders.customer_id', 'orders.customer_city'], kind: 'read', side: 'left' }, { fly: ['orders.customer_id', 'orders.customer_zip'], kind: 'read', side: 'left', at: 350 }] },
        { say: 'City and zip describe the customer, not the order. key → non-key → non-key is a transitive dependency.', show: ['orders.customer_city', 'orders.customer_zip', 'describe the customer'], para: 1, fx: [{ pulse: 'describe the customer', tone: 'bad' }, { tint: ['orders', 'amber'] }] },
      ],
      scene: { view: 'table', note: 'orders keyed on order_id — but customer_city and customer_zip depend on customer_id, not order_id.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Update anomaly',
      title: 'Change one fact, update many rows',
      body: [
        `Because a customer places many orders, that customer’s city and zip are <b>copied onto every one of their order rows</b>. The same fact — “customer 42 lives in Denver, 80202” — is re-typed again and again. The table is in 2NF and still drowning in redundancy.`,
        `Now the customer moves. To keep the data honest you must find and rewrite <em>every</em> order row that mentions them; miss one and the table flatly contradicts itself. That is an <span class="term">update anomaly</span>, and its siblings follow: you cannot record a customer’s address until they place an order (<em>insert anomaly</em>), and deleting their last order erases the address entirely (<em>delete anomaly</em>).`,
      ],
      callout: { kind: 'warn', text: 'The city and zip are not facts about the order. Storing them there means one real-world change demands many row-level writes — and any missed row is silent corruption.' },
      aside: [
        { kind: 'practice', text: `This isn't hypothetical — it's why "we changed the address in one place but reports still show the old one" happens. Denormalized operational tables accumulate exactly this drift, usually discovered as a data-quality bug long after the schema decision was made.` },
        { kind: 'gotcha', text: `A transaction hides the symptom, not the cost — wrapping the N-row rewrite in a transaction keeps it consistent, but you're still doing N writes and holding locks for a change that should have touched one row. Correctness and efficiency are separate problems here.` },
      ],
      changes: ['~ customer_city / customer_zip repeated per order', '! one move → N rows to rewrite'],
      metrics: { normalForm: '2NF', redundancy: 78, anomalies: 3, duplication: 14 },
      beats: [
        { say: 'Customer 42 places many orders, and every order row carries its own copy of Denver 80202.', show: ['order rows'], para: 0, fx: [{ sweep: ['#r1001', '#r1002', '#r1003'] }, { tag: ['order rows', 'same fact ×3'], tone: 'bad', at: 900 }] },
        { say: 'They are copies because city and zip hang off customer_id, not off the order.', show: ['orders.customer_id', 'orders.customer_city', 'orders.customer_zip', 'transitive dependency'], para: 0, fx: [{ fly: ['orders.customer_id', 'orders.customer_city'], kind: 'bad', side: 'left' }, { pulse: 'transitive dependency', tone: 'bad', at: 700 }] },
        { say: 'Now customer 42 moves. Every order row must be found and rewritten: 1001, then 1002…', show: ['order rows'], para: 1, fx: [{ relabel: ['#r1001', '1001 · new address'] }, { relabel: ['#r1002', '1002 · new address'], at: 600 }] },
        { say: 'Miss one and the table contradicts itself: 1003 still says Denver. That is an update anomaly.', show: ['order rows'], para: 1, fx: [{ pulse: '#r1003', tone: 'bad' }, { tag: ['#r1003', 'stale'], tone: 'bad' }] },
        { say: 'Its siblings: no address until a first order (insert), and deleting the last order erases it (delete).', show: ['orders'], para: 1, fx: [{ tag: ['orders', 'insert + delete anomalies'], tone: 'warn' }] },
      ],
      scene: { view: 'problem', note: 'customer_city and customer_zip depend on customer_id — the transitive attributes repeat and drift.' },
    },
    { // 2 — TECHNIQUE (decompose)
      chapter: 'technique', short: 'Split it out',
      title: 'Move the transitive attributes to their own table',
      body: [
        `The fix is <span class="term">decomposition</span>. Pull the transitively-dependent columns out into a new <code>customers</code> table keyed on <code>customer_id</code>, where <code>customer_city</code> and <code>customer_zip</code> finally sit beside the thing they actually describe. In <code>orders</code>, <code>customer_id</code> stays behind as a <b>foreign key</b>.`,
        `Each customer fact now lives in exactly <em>one</em> place. The move becomes a single-row update in <code>customers</code>; a new customer can be recorded before any order exists; deleting an order touches no customer data. The join that reunites them — <code>orders.customer_id → customers.customer_id</code> — is cheap and indexed. The chain is broken, and the table is in <span class="term">third normal form</span>.`,
      ],
      callout: { kind: 'tip', text: 'Decomposition is lossless: the foreign-key join rebuilds the original row on demand, so nothing is lost except the redundancy.' },
      aside: [
        { kind: 'practice', text: `"Lossless" is precise: the decomposition is lossless-join when the shared column (<code>customer_id</code>) is a key of at least one resulting table, so the join can't invent spurious rows. That condition is exactly what attribute closure checks — which is why you split on the determinant.` },
        { kind: 'gotcha', text: `Splitting on the wrong column can be <em>lossy</em> — if the join column is a key of neither side, rejoining produces rows that never existed. Not every decomposition is safe; the determinant is the right seam precisely because it guarantees losslessness.` },
      ],
      changes: ['+ customers(customer_id PK, customer_city, customer_zip)', '~ orders.customer_id → customers.customer_id (FK)'],
      metrics: { normalForm: '3NF', redundancy: 9, anomalies: 0, duplication: 1 },
      beats: [
        { say: 'Pull customer_city and customer_zip into a new customers table, keyed on customer_id.', show: ['customers'], para: 0, fx: [{ grow: 'customers' }, { sweep: ['customers.customer_id', 'customers.customer_city', 'customers.customer_zip'], at: 500 }] },
        { say: 'In orders, customer_id stays behind as a foreign key.', show: ['orders.customer_id'], para: 0, fx: [{ pulse: 'orders.customer_id' }, { tag: ['orders.customer_id', 'FK'], tone: 'info' }] },
        { say: 'Many orders point at one customer: N:1.', show: ['orders.customer_id', 'customers.customer_id', 'N : 1'], para: 1, fx: [{ fly: ['orders.customer_id', 'customers.customer_id'], kind: 'read' }, { pulse: 'N : 1', at: 800 }] },
        { say: 'A move is now a single-row update in customers. Every order sees it through the join.', show: ['customers.customer_city', 'customers.customer_zip'], para: 1, fx: [{ pulse: 'customers.customer_city', tone: 'good' }, { tag: ['customers', '1 row to update'], tone: 'good' }] },
        { say: 'Joining on customer_id rebuilds the wide row, so nothing is lost. The chain is broken: 3NF.', show: ['orders', 'customers', 'N : 1'], para: 1, fx: [{ fly: ['customers.customer_id', 'orders.customer_id'], kind: 'read', label: 'join' }, { tint: ['orders', 'green'], at: 900 }] },
      ],
      scene: { view: '3nf', note: 'orders and customers, split on customer_id — each customer fact stored exactly once.' },
    },
    { // 3 — TECHNIQUE (the rule)
      chapter: 'technique', short: 'The rule',
      title: 'The key, the whole key, and nothing but the key',
      body: [
        `The three normal forms compress into one mnemonic about what every non-key attribute must depend on. <b>1NF</b> — depend on <span class="term">the key</span> (atomic values, one per cell). <b>2NF</b> — depend on <span class="term">the whole key</span> (no dependence on just part of a composite key). <b>3NF</b> — depend on <span class="term">nothing but the key</span> (no dependence on another non-key attribute).`,
        `3NF owns that last clause. Formally: for every functional dependency <code>X → A</code> where <code>A</code> is non-key, <code>X</code> must contain a key — no non-key determinant allowed. If an attribute can be derived from another non-key column, it does not belong in this table; it belongs in the table keyed by that determinant.`,
      ],
      callout: { kind: 'insight', text: '“Depend on the key, the whole key, and nothing but the key, so help me Codd.” 3NF is the clause about nothing but the key.' },
      aside: [
        { kind: 'practice', text: `This is Bill Kent's 1983 phrasing of Codd's forms, and it's asked for by name in interviews. Each clause is a mechanical check: atomic cells (1NF), no partial FDs (2NF), no transitive FDs (3NF) — a three-line audit you can run on any table.` },
        { kind: 'gotcha', text: `The "whole key" clause only bites when the key is <em>composite</em> — a single-column key is automatically in 2NF. So for a surrogate-keyed table the only real question is 3NF; don't spend time proving 2NF on a table keyed by one id column.` },
      ],
      metrics: { normalForm: '3NF', redundancy: 9, anomalies: 0, duplication: 1 },
      beats: [
        { say: '1NF: every non-key attribute depends on the key. Atomic values, a key per row.', show: ['1NF — depend on the key', '1NF'], para: 0, fx: [{ pulse: '1NF', tone: 'good' }] },
        { say: '2NF: on the whole key, never on part of a composite key.', show: ['2NF — depend on the whole key', '2NF'], para: 0, fx: [{ pulse: '2NF', tone: 'good' }] },
        { say: '3NF: on nothing but the key, never on another non-key attribute.', show: ['3NF — depend on nothing but the key', '3NF'], para: 0, fx: [{ pulse: '3NF' }] },
        { say: 'Formally: for every FD X → A with A non-key, X must contain a key. A non-key determinant is not allowed.', show: ['3NF — depend on nothing but the key', '3NF'], para: 1, fx: [{ tag: ['3NF', 'X must hold a key'], tone: 'info' }] },
        { say: 'The key, the whole key, and nothing but the key. 3NF owns the last clause.', show: [], para: 0, fx: [{ sweep: ['1NF', '2NF', '3NF'] }] },
      ],
      scene: { view: 'rule', note: 'The key · the whole key · nothing but the key — 1NF, 2NF, 3NF in one line.' },
    },
    { // 4 — TRADEOFF
      chapter: 'tradeoff', short: 'The usual target',
      title: '3NF is the default for OLTP',
      body: [
        `For transactional systems — the <span class="term">OLTP</span> workloads that take orders, move money and update records all day — 3NF is the pragmatic stopping point. It eliminates the redundancy that causes anomalies while keeping the schema natural to write against, and in practice a 3NF design is almost always <b>BCNF</b> too, so the stricter form rarely adds work.`,
        `The cost is joins: a query that wants the customer’s city alongside the order must now reunite the two tables. On indexed foreign keys that cost is small and predictable, and it is the right trade for data you write far more carefully than you read. <em>Analytical</em> stores make the opposite bet — deliberately de-normalizing into star schemas so reads need no joins — but that is a reporting decision, not a licence to let your source-of-truth tables rot.`,
      ],
      callout: { kind: 'tip', text: 'Normalize your system of record to 3NF; de-normalize copies downstream for reporting. Never confuse the two.' },
      aside: [
        { kind: 'practice', text: `"3NF for the system of record, denormalize downstream" is the OLTP↔OLAP split: Postgres/MySQL normalized to 3NF, then an ETL/ELT job reshapes it into a star schema in Snowflake or BigQuery. The normalized source and the denormalized warehouse are two copies with two jobs.` },
        { kind: 'gotcha', text: `Over-normalizing hurts too — shattering a schema into dozens of tiny tables makes every read a 6-way join. 3NF is a <em>floor</em> for integrity, not a trophy; past it, a deliberate cached column (with a trigger to keep it true) can be right for a hot read path.` },
      ],
      metrics: { normalForm: '3NF', redundancy: 9, anomalies: 0, duplication: 1 },
      beats: [
        { say: 'For OLTP systems that write all day, 3NF is the pragmatic stopping point.', show: ['OLTP default', 'orders', 'customers'], para: 0, fx: [{ pulse: 'OLTP default', tone: 'good' }] },
        { say: 'No redundancy: each fact is written in one place, so writes stay clean.', show: ['customers'], para: 0, fx: [{ tag: ['customers', 'one copy per fact'], tone: 'good' }] },
        { say: 'The cost is a join: to show an order with its city, reunite the two tables.', show: ['orders.customer_id', 'customers.customer_id', 'customers.customer_city'], para: 1, fx: [{ fly: ['orders.customer_id', 'customers.customer_id'], kind: 'read', label: 'join' }, { fly: ['customers.customer_city', 'orders.order_id'], kind: 'read', label: 'city', side: 'down', at: 1000 }] },
        { say: 'On an indexed foreign key that join is small and predictable: the right trade for carefully written data.', show: ['N : 1', 'orders.customer_id', 'customers.customer_id'], para: 1, fx: [{ pulse: 'N : 1', tone: 'good' }, { tag: ['N : 1', 'indexed'], tone: 'good' }] },
      ],
      scene: { view: 'target', note: '3NF: the operational default — redundancy gone, writes clean, one indexed join to rejoin.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'No transitive dependencies',
      body: [
        `Third normal form closes the gap 2NF leaves open: a non-key attribute may not depend on another non-key attribute. Spot the <code>key → non-key → non-key</code> chain, decompose on the middle determinant, and leave a foreign key behind. Every fact then lives in exactly one row, and the update, insert and delete anomalies that plagued the wide table are gone by construction.`,
        `<code>orders</code> now holds only order facts and points at <code>customers</code>, which holds only customer facts — a clean <b>N:1</b> relationship carried by a foreign key. This is the shape most operational schemas settle at. The next lesson, <b>BCNF</b>, sharpens the rule for the one awkward case 3NF still permits: when candidate keys overlap.`,
      ],
      callout: { kind: 'insight', text: 'Depend on nothing but the key. One determinant, one table, one copy of every fact — 3NF in a sentence.' },
      aside: [
        { kind: 'practice', text: `Most production OLTP schemas live at 3NF/BCNF, but two philosophies push past it: Data Vault normalizes <em>further</em> (hubs, links, satellites) for auditability, while dimensional modeling denormalizes into stars for speed. 3NF is the center of gravity both react against.` },
        { kind: 'tryit', text: `Audit a real table for the chain: <code>SELECT customer_id, COUNT(DISTINCT customer_city) FROM orders GROUP BY customer_id HAVING COUNT(DISTINCT customer_city) &gt; 1</code> returns the customers whose city "drifted" across order rows — live proof of the anomaly 3NF prevents.` },
      ],
      metrics: { normalForm: '3NF', redundancy: 9, anomalies: 0, duplication: 1 },
      beats: [
        { say: 'orders now holds only order facts.', show: ['orders'], para: 1, fx: [{ sweep: ['orders.order_id', 'orders.placed_at', 'orders.customer_id'] }] },
        { say: 'customers holds only customer facts, each stored once.', show: ['customers'], para: 1, fx: [{ sweep: ['customers.customer_id', 'customers.customer_city', 'customers.customer_zip'] }] },
        { say: 'A foreign key carries the N:1 link from orders to customers.', show: ['orders.customer_id', 'customers.customer_id', 'N : 1'], para: 1, fx: [{ fly: ['orders.customer_id', 'customers.customer_id'], kind: 'read', label: 'FK' }] },
        { say: 'The transitive chain is decomposed, so 1NF, 2NF and 3NF all hold and the anomalies are gone.', show: ['1NF', '2NF', '3NF'], para: 0, fx: [{ sweep: ['1NF', '2NF', '3NF'] }] },
      ],
      scene: { view: 'recap', note: 'orders N:1 customers — the transitive chain decomposed, 1NF · 2NF · 3NF all satisfied.' },
    },
  ],
};
