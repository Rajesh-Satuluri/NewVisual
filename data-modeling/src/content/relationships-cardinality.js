/* content/relationships-cardinality.js — the "Relationships & Cardinality"
   lesson, as DATA. Same shape as every Modeling Foundations lesson: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/relationships-cardinality-scene.js on the
   flat schema canvas (engine/schema2d.js). The lesson covers the shapes a
   relationship can take — 1:1, 1:N and N:M — plus participation (total/partial)
   and degree (unary/binary/ternary). */

export const relationshipsCardinalityLesson = {
  id: 'relationships-cardinality',
  title: 'Relationships & Cardinality',
  group: 'Modeling Foundations',
  summary: 'The shapes a relationship can take — one-to-one, one-to-many and many-to-many — plus participation (total/partial) and degree.',
  minutes: 9,
  level: 'beginner',
  metrics: ['entities', 'relations', 'fks', 'cardinality'],
  legend: [],
  goals: [
    { text: 'A relationship’s cardinality counts how many of each side take part', step: 0 },
    { text: 'One-to-one links single instances, carried by a unique FK', step: 1 },
    { text: 'One-to-many puts the foreign key on the many side', step: 2 },
    { text: 'Many-to-many resolves into a join entity', step: 3 },
    { text: 'Participation is total or partial; degree counts the entities', step: 4 },
    { text: 'Every relationship is counted on both sides', step: 5 },
  ],

  steps: [
    { // 0 — A RELATIONSHIP HAS A SHAPE
      chapter: 'setup', short: 'A relationship',
      title: 'Relationships have a shape',
      body: [
        `Entities rarely stand alone — they connect. A <code>Customer</code> <em>places</em> an <code>Order</code>; a relationship is that named association between two entity types. But connection alone is not enough to design with; you also need to know its <em>shape</em>.`,
        `That shape is its <span class="term">cardinality</span>: how many instances of each side may take part. One customer, how many orders? One order, how many customers? Answering those two counting questions fixes the relationship as one of three shapes — <b>1:1</b>, <b>1:N</b> or <b>N:M</b> — and that choice decides where the foreign key goes and whether a new table is needed.`,
      ],
      callout: { kind: 'insight', text: 'Cardinality is just counting both ends. "How many of A per B, and how many of B per A?" — the answers pick the shape.' },
      aside: [
        { kind: 'practice', text: `Crow's-foot notation — the ring, bar and "crow's foot" symbols — encodes exactly these two counts at each end; it's what dbdiagram.io, Lucidchart and ERDPlus draw. Reading a crow's foot <em>is</em> reading cardinality straight off the diagram.` },
        { kind: 'gotcha', text: `Cardinality is a business rule, not a technical one — "can an order have two customers?" is a question for the domain, not the DBA. Guess it wrong and no amount of correct SQL saves you; the schema faithfully enforces the wrong reality.` },
      ],
      metrics: { entities: 2, relations: 1, fks: 1, cardinality: '?' },
      scene: { view: 'setup', note: 'Customer places Order — a relationship whose shape we have yet to count.' },
    },
    { // 1 — ONE-TO-ONE
      chapter: 'technique', short: '1:1',
      title: 'One-to-one',
      body: [
        `In a <span class="term">one-to-one</span> relationship, each instance on one side pairs with at most one on the other. A <code>Customer</code> holds exactly one <code>LoyaltyCard</code>, and each card belongs to exactly one customer. Both ends are "one".`,
        `Physically, a 1:1 is a foreign key with a <code>UNIQUE</code> constraint: put <code>customer_id</code> on <code>LoyaltyCard</code> and mark it unique, so no two cards can share a customer. Because 1:1 data could often live in a single table, the split is a deliberate choice — to isolate optional columns, separate sensitive data, or keep a rarely-read block out of the main row.`,
      ],
      callout: { kind: 'tip', text: '1:1 = a foreign key plus a UNIQUE constraint. If the two always coexist, ask whether they want to be one table at all.' },
      aside: [
        { kind: 'practice', text: `A real 1:1 split is vertical partitioning — moving rarely-read or sensitive columns (a user's <code>password_hash</code>, a large <code>bio</code> blob) into a side table keeps the hot row narrow and cache-friendly. The UNIQUE FK is what holds the two halves one-to-one.` },
        { kind: 'gotcha', text: `A genuine always-together 1:1 is rare — if <code>Customer</code> and <code>LoyaltyCard</code> are always created and read together, splitting them just adds a join for no gain. Ask whether the 1:1 earns its second table before you draw it.` },
      ],
      changes: ['+ Customer 1:1 LoyaltyCard', '+ FK loyaltycard.customer_id UNIQUE'],
      metrics: { entities: 2, relations: 1, fks: 1, cardinality: '1:1' },
      scene: { view: 'one-to-one', note: 'Customer 1:1 LoyaltyCard — a single bar at each end, a unique FK.' },
    },
    { // 2 — ONE-TO-MANY
      chapter: 'technique', short: '1:N',
      title: 'One-to-many',
      body: [
        `The most common shape is <span class="term">one-to-many</span>: one instance on the "one" side relates to many on the "many" side. One <code>Customer</code> places many <code>Order</code>s, but each order belongs to exactly one customer. The crow's-foot marks the many end.`,
        `The rule for placing the foreign key is simple and fixed: <b>the FK lives on the many side</b>. <code>order.customer_id</code> holds the id of the one customer that order belongs to. It cannot go the other way — a single <code>customer</code> row has no room for a list of order ids. This is why multivalued facts always push the key downhill onto the many side.`,
      ],
      callout: { kind: 'insight', text: 'In 1:N the foreign key always sits on the many side. One parent row, many children, each child pointing back to its one parent.' },
      aside: [
        { kind: 'practice', text: `"FK on the many side" is why a normalized schema never has an array of child ids on the parent. Document stores invert it — MongoDB can embed the orders array inside the customer — the core relational-vs-document fork the NoSQL lessons explore.` },
        { kind: 'gotcha', text: `The FK direction also sets delete behavior: <code>ON DELETE CASCADE</code> on <code>order.customer_id</code> wipes a customer's orders with them, <code>RESTRICT</code> blocks the delete while any remain. Pick wrong and you either orphan rows or silently lose data.` },
      ],
      changes: ['+ Customer 1:N Order', '+ FK order.customer_id → customer.customer_id'],
      metrics: { entities: 2, relations: 1, fks: 1, cardinality: '1:N' },
      scene: { view: 'one-to-many', note: 'Customer 1:N Order — crow’s-foot on the many side, FK on Order.' },
    },
    { // 3 — MANY-TO-MANY
      chapter: 'technique', short: 'N:M',
      title: 'Many-to-many needs a join entity',
      body: [
        `A <span class="term">many-to-many</span> relationship has many on both sides: a <code>Student</code> enrols in many <code>Course</code>s, and each course has many students. There is nowhere to put a foreign key — neither row can hold a list — so a raw N:M cannot be stored directly in relational tables.`,
        `The resolution is a <b>join entity</b>: a new table in the middle, <code>Enrollment</code>, holding one foreign key to each side. The single N:M becomes <em>two</em> 1:N relationships — <code>Student</code> 1:N <code>Enrollment</code> and <code>Course</code> 1:N <code>Enrollment</code>. Each enrollment row is one student in one course, and it is the natural home for relationship attributes like <code>grade</code> or <code>enrolled_at</code>.`,
      ],
      callout: { kind: 'tip', text: 'Every N:M resolves into a join entity with two foreign keys. The middle table is also where relationship attributes finally have a place to live.' },
      aside: [
        { kind: 'practice', text: `The junction's two FKs usually form a <em>composite primary key</em> (<code>PRIMARY KEY (student_id, course_id)</code>), which enforces "one enrollment per student-course pair" for free. Add <code>grade</code> and <code>enrolled_at</code> and the join table has quietly become a first-class entity.` },
        { kind: 'gotcha', text: `Forget that composite key (or a unique constraint) and the same student can enrol in the same course twice — duplicate junction rows that silently double every count and join. The join table needs its own uniqueness rule, not just two foreign keys.` },
      ],
      changes: ['+ Enrollment join entity', '+ FK student_id, FK course_id', '~ N:M → two 1:N relationships'],
      metrics: { entities: 3, relations: 2, fks: 2, cardinality: 'N:M' },
      scene: { view: 'many-to-many', note: 'Student ↔ Course resolves into an Enrollment join entity — two 1:N links.' },
    },
    { // 4 — PARTICIPATION & DEGREE
      chapter: 'tradeoff', short: 'Participation',
      title: 'Participation and degree',
      body: [
        `Cardinality counts the maximum; <span class="term">participation</span> sets the minimum. It is <b>total</b> (mandatory) when every instance must take part — an order <em>must</em> have a customer — and <b>partial</b> (optional) when it need not — a customer may have placed no orders yet. Total participation becomes a <code>NOT NULL</code> foreign key; partial allows it to be null.`,
        `A relationship also has a <span class="term">degree</span>: how many entity types it connects. Most are <b>binary</b> (two entities), but some are <b>unary</b> — a self-relationship where one entity relates to itself. <code>Employee</code> <em>manages</em> <code>Employee</code>: <code>manager_id</code> is a foreign key back into the same table. Three-way links are <b>ternary</b>, and usually resolve into a join entity too.`,
      ],
      callout: { kind: 'warn', text: 'Cardinality is the max, participation the min. Forgetting participation is how optional relationships end up wrongly mandatory — or vice versa.' },
      aside: [
        { kind: 'practice', text: `Unary self-relationships model every hierarchy — <code>manager_id</code> for an org chart, <code>parent_id</code> for a category tree. Postgres walks them with a <code>WITH RECURSIVE</code> CTE; the trees &amp; hierarchies lesson covers why that one self-FK has such deep consequences.` },
        { kind: 'gotcha', text: `A ternary relationship is rarely a true three-way link — most "supplier supplies part to project" cases decompose into binary relationships plus a junction. Genuine ternaries (where the fact only makes sense with all three) exist, but double-check before modeling one.` },
      ],
      changes: ['~ total vs partial participation', '+ unary self-relationship Employee.manager_id'],
      metrics: { entities: 2, relations: 2, fks: 2, cardinality: 'total/partial' },
      scene: { view: 'participation', note: 'Participation (total vs partial) and degree — a unary self-relationship.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Count both sides',
      body: [
        `Every relationship is pinned down by counting. Its <b>cardinality</b> is one of three shapes — <b>1:1</b> (FK + unique), <b>1:N</b> (FK on the many side), <b>N:M</b> (a join entity) — and that shape decides where keys go and whether a new table appears. Its <b>participation</b> adds the minimum: total or partial. Its <b>degree</b> counts the entities: unary, binary or ternary.`,
        `Together these answer the only questions a relationship really poses: how many on each side, must they take part, and how many entities are involved. Get the counting right and the foreign keys, constraints and join tables follow almost mechanically — which is why cardinality is the first thing to settle about any link.`,
      ],
      callout: { kind: 'insight', text: '1:1 · 1:N · N:M, total or partial, unary to ternary — count both sides and the keys, constraints and join tables fall out on their own.' },
      aside: [
        { kind: 'practice', text: `This counting discipline is why system-design and SQL interviews open with "what's the cardinality?" — it's the one question that fixes FK placement, junction tables and NOT NULL. dbdiagram.io lets you assert it in a line (<code>&gt;</code>, <code>-</code>, <code>&lt;&gt;</code>) and generates the DDL.` },
        { kind: 'tryit', text: `In Postgres the shape is visible in the constraints: a UNIQUE FK is 1:1, a plain FK is 1:N, and a two-column PK on a link table is N:M. <code>\\d+</code> on each table shows which shape the schema actually enforces.` },
      ],
      metrics: { entities: 2, relations: 1, fks: 1, cardinality: '1:N' },
      scene: { view: 'recap', note: 'Customer 1:N Order — the three shapes, participation and degree in one glance.' },
    },
  ],
};
