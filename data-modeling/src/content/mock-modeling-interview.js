/* content/mock-modeling-interview.js — the "Mock Modeling Interview" lesson, as
   DATA. Same shape as content/normalization-lab.js: each step is { chapter,
   short, title, body[], callout, changes?, metrics, scene }. `scene` is a
   view-snapshot consumed by db/mock-modeling-interview-scene.js.

   A Mastery & Review page played as a LIVE mock interview: model "an online
   bookstore" on the whiteboard, step by step, as if answering an interviewer —
   clarify the prompt, identify entities, add keys & relationships, normalize the
   M:N, adapt for reads, then wrap up what a strong answer showed. The schema
   grows card by card; entities and tables climb, the normal form rises UNF→3NF. */

export const mockModelingInterviewLesson = {
  id: 'mock-modeling-interview',
  title: 'Mock Modeling Interview',
  group: 'Mastery & Review',
  summary: 'A live mock interview: model an online bookstore on the whiteboard, step by step, as if answering out loud. Clarify the prompt, find the entities, add keys and relationships, resolve the many-to-many, adapt for reporting, then review what a strong answer showed.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['entities', 'tables', 'normalForm'],
  legend: [],
  goals: [
    { text: 'Clarify the prompt before drawing a single table', step: 0 },
    { text: 'Name the core entities: Customer, Book, Order', step: 1 },
    { text: 'Add keys and read the cardinality — Order↔Book is M:N', step: 2 },
    { text: 'Resolve the M:N into an order_items junction table', step: 3 },
    { text: 'Adapt for reads: a reporting star or a denormalization note', step: 4 },
    { text: 'Review what a strong, structured answer demonstrated', step: 5 },
  ],

  steps: [
    { // 0 — PROMPT
      chapter: 'setup', short: 'The prompt',
      title: 'The prompt, and your first move',
      body: [
        `The interviewer says: <em>"Design the data model for an online bookstore."</em> The worst move is to start drawing. The best move is to <b>clarify scope</b>: do we sell physical and digital books? One order, many items? Do we need order history, reviews, inventory? Are we modeling for transactions, analytics, or both?`,
        `Narrowing out loud shows seniority and bounds the problem. For this mock we agree a <span class="term">transactional (OLTP)</span> model: customers place orders, each order contains one or more books, and we care about clean writes and order history — reporting comes later. Nothing on the board yet, and that is correct.`,
      ],
      callout: { kind: 'tip', text: 'Clarify before you draw. Scope questions — OLTP vs OLAP, cardinality, what we store — are the first signal of a strong modeler.' },
      metrics: { entities: 0, tables: 0, normalForm: 'UNF' },
      scene: { view: 'prompt', note: 'The prompt: “model an online bookstore.” Clarify scope first — OLTP, order history, no tables yet.' },
    },
    { // 1 — ENTITIES
      chapter: 'technique', short: 'Entities',
      title: 'Identify the entities',
      body: [
        `Now name the nouns that have independent existence. For a bookstore the core <span class="term">entities</span> are <b>Customer</b>, <b>Book</b>, and <b>Order</b> — each is a thing we store and refer to on its own. Verbs like "buys" and "contains" are <em>relationships</em> between them, not entities; we will draw those next.`,
        `Three cards go on the board, each with just a descriptive attribute or two for now. Resist adding keys or links yet — getting the entity set right first keeps the model honest. If the interviewer adds "and reviews", that is a fourth entity; we will keep the core three for the mock.`,
      ],
      callout: { kind: 'insight', text: 'Entities are the nouns with independent identity. Customer, Book, Order each exists on its own — “buys” and “contains” are relationships, not entities.' },
      changes: ['+ Customer (name, email)', '+ Book (title, author, price)', '+ Order (placed_at, status)'],
      metrics: { entities: 3, tables: 3, normalForm: '1NF' },
      scene: { view: 'entities', note: 'Three entity cards: Customer, Book, Order — descriptive attributes only, no keys yet.' },
    },
    { // 2 — KEYS & RELATE
      chapter: 'technique', short: 'Keys & links',
      title: 'Keys and relationships',
      body: [
        `Give each entity a <span class="term">primary key</span> — a surrogate <code>customer_id</code>, <code>book_id</code>, <code>order_id</code> — then read the cardinality aloud. A customer places <b>many</b> orders; an order belongs to <b>one</b> customer: that is a clean <code>1:N</code>, carried by a foreign key <code>orders.customer_id</code>.`,
        `Now the interesting one. An order contains many books, and a book appears in many orders — <code>Order ↔ Book</code> is <span class="term">many-to-many</span>. You cannot put a foreign key on either side without duplicating rows. Flag the <code>M:N</code> explicitly; the next step resolves it. Naming it before being asked is the signal they are looking for.`,
      ],
      callout: { kind: 'warn', text: 'Order–Book is M:N — a book is in many orders, an order has many books. No single foreign key can carry it. Spot it and say so before you resolve it.' },
      changes: ['+ PK customer_id · book_id · order_id', '+ FK orders.customer_id → customers (1:N)', '! Order ↔ Book is many-to-many'],
      metrics: { entities: 3, tables: 3, normalForm: '2NF' },
      scene: { view: 'relate', note: 'Keys added; Customer 1:N Order carried by an FK; Order ↔ Book flagged as M:N.' },
    },
    { // 3 — NORMALIZE
      chapter: 'technique', short: 'Normalize',
      title: 'Resolve the M:N, remove redundancy',
      body: [
        `Resolve the many-to-many with a <span class="term">junction table</span>: <code>order_items</code>, keyed by the pair <code>(order_id, book_id)</code>, each a foreign key. The single <code>M:N</code> becomes two clean <code>1:N</code> relationships, and the junction can carry its own attributes — <code>quantity</code> and the <code>unit_price</code> as sold.`,
        `Storing <code>unit_price</code> on the line also fixes a subtle redundancy: the book's current price lives on <code>books</code>, but the price <em>at time of sale</em> belongs on the order line, where it never changes. The model is now in <span class="term">third normal form</span> — four tables, every fact in one place, no anomalies.`,
      ],
      callout: { kind: 'insight', text: 'A junction table turns one M:N into two 1:N, and becomes the natural home for per-line facts like quantity and the price as sold. That is also what lifts the model to 3NF.' },
      changes: ['+ order_items(order_id, book_id, qty, unit_price)', '~ M:N → two 1:N through the junction', '~ price-as-sold stored on the line, not the book'],
      metrics: { entities: 3, tables: 4, normalForm: '3NF' },
      scene: { view: 'normalize', note: 'order_items junction resolves the M:N into two 1:N; price-as-sold lives on the line. 3NF.' },
    },
    { // 4 — REPORTING
      chapter: 'tradeoff', short: 'Read model',
      title: 'Adapt for reads',
      body: [
        `The last move shows range: the clean 3NF model is perfect for writes, but "sales by month by genre" would join four tables on every run. For analytics you would build a separate <span class="term">reporting star</span> — a <code>fact_sales</code> at order-line grain surrounded by conformed <code>dim_book</code>, <code>dim_customer</code>, <code>dim_date</code> dimensions — fed from the OLTP tables.`,
        `If a full warehouse is overkill, name the lighter option: a <em>deliberate</em> <span class="term">denormalization</span> — materialise a wide sales view, or cache the book title on the order line — owning the redundancy with eyes open. Either way, the signal is that you keep the <span class="term">OLTP and OLAP</span> models separate and choose per workload.`,
      ],
      callout: { kind: 'tip', text: 'Normalize for writes, denormalize for reads — on purpose. A reporting star or a materialised view serves analytics without corrupting the transactional model.' },
      changes: ['+ fact_sales at order-line grain (reporting)', '+ dim_book · dim_customer · dim_date', '~ OLTP stays 3NF; OLAP is its own star'],
      metrics: { entities: 4, tables: 5, normalForm: '3NF' },
      scene: { view: 'reporting', note: 'A reporting star (fact_sales + dims) fed from the OLTP tables — reads served without touching 3NF.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'What it showed',
      title: 'What a strong answer showed',
      body: [
        `Replay the arc: you <b>clarified scope</b> before drawing, named the <b>entities</b>, added <b>keys and read cardinality</b>, spotted and <b>resolved the M:N</b> with a junction table, reached <b>3NF</b>, then <b>adapted for reads</b> with a star. That structure — scope → entities → relationships → normalize → serve reads — is itself the thing being graded.`,
        `The bookstore was never the point; the <em>method</em> was. A strong modeler thinks out loud, names trade-offs instead of hiding them, and keeps the transactional and analytical models distinct. Run any new prompt through the same five moves and you will never stare at a blank whiteboard again.`,
      ],
      callout: { kind: 'insight', text: 'Scope → entities → keys & cardinality → normalize → serve reads. The method travels to any prompt — the schema is just where it lands.' },
      metrics: { entities: 4, tables: 5, normalForm: '3NF' },
      scene: { view: 'recap', note: 'The finished bookstore schema plus the reporting star — the whole arc from prompt to serving reads.' },
    },
  ],
};
