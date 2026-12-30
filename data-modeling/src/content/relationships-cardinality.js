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
  summary: 'The shapes a relationship can take — one-to-one, one-to-many and many-to-many — plus participation (total/partial) and degree, why a ternary relationship is not three binaries, and the recursive many-to-many behind a bill of materials.',
  minutes: 12,
  level: 'beginner',
  metrics: ['entities', 'relations', 'fks', 'cardinality'],
  legend: [],
  goals: [
    { text: 'A relationship’s cardinality counts how many of each side take part', step: 0 },
    { text: 'One-to-one links single instances, carried by a unique FK', step: 1 },
    { text: 'One-to-many puts the foreign key on the many side', step: 2 },
    { text: 'Many-to-many resolves into a join entity', step: 3 },
    { text: 'Participation is total or partial; degree counts the entities', step: 4 },
    { text: 'A ternary is not three binaries: the connection trap', step: 5 },
    { text: 'A recursive N:M (bill of materials) is a link table with two FKs to one table', step: 6 },
    { text: 'Every relationship is counted on both sides', step: 7 },
  ],

  check: {
    q: `“Supplier supplies part to project” is stored as three pair tables: SupplierPart, PartProject and SupplierProject. Acme supplies bolts (to Bridge), Acme supplies Tower (with nuts), and Tower uses bolts (from Zenith). Joining the pairs back, what about (Acme, bolts, Tower)?`,
    answer: 0,
    options: [
      { text: `It appears although it never happened: the connection trap. Keep one three-key table.`, why: `Right. Every pair in it is true, so the join produces it, but no one recorded that triple. Without a business rule that pairs imply the triple, the ternary must stay one table.` },
      { text: `It is correctly left out, because the join only combines pairs from the same original fact.`, why: `The pair tables have no memory of which fact each pair came from. The join matches on shared values, so any combination whose pairs are all true comes back.` },
      { text: `It appears, and that is fine: if every pair in it is true, the triple must be true as well.`, why: `That is exactly the faulty reasoning the lesson calls the connection trap. Acme never supplied bolts to Tower, even though each pair test passes.` },
      { text: `It cannot be answered at all, because three-way questions need a WITH RECURSIVE query.`, why: `WITH RECURSIVE walks hierarchies such as a bill of materials. A plain join of the three pair tables answers the question, and answers it wrongly.` },
    ],
  },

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
      beats: [
        { say: 'A Customer places an Order: a named association between two entity types.', show: ['Customer', 'Order', 'places'], para: 0,
          fx: [{ draw: ['Customer', 'Order'] }, { pulse: 'places', at: 500 }] },
        { say: 'The link exists, but connection alone is not enough to design with. We also need its shape.', show: ['places'], para: 0,
          fx: [{ tag: ['places', 'what shape?'], tone: 'warn' }] },
        { say: 'Counting question one: for one customer, how many orders?', show: ['Customer', 'Order'], para: 1,
          fx: [{ fly: ['Customer', 'Order'], kind: 'read', label: '1 → ?', side: 'up', stay: false }, { tag: ['Order', 'how many?'], tone: 'info', at: 900 }] },
        { say: 'Counting question two: for one order, how many customers?', show: ['Customer', 'Order'], para: 1,
          fx: [{ fly: ['Order', 'Customer'], kind: 'read', label: '1 → ?', side: 'down', stay: false }, { tag: ['Customer', 'how many?'], tone: 'info', at: 900 }] },
        { say: 'The two answers pick one of three shapes — 1:1, 1:N or N:M — and that decides where the foreign key goes.', show: ['places', 'cardinality'], para: 1,
          fx: [{ pulse: 'places', tone: 'good' }] },
      ],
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
      beats: [
        { say: 'Each customer holds exactly one loyalty card.', show: ['Customer', 'LoyaltyCard'], para: 0,
          fx: [{ fly: ['Customer', 'LoyaltyCard'], kind: 'read', label: 'one card', side: 'up', stay: false }] },
        { say: 'And each card belongs to exactly one customer. Both ends are one.', show: ['Customer', 'LoyaltyCard', '1 : 1'], para: 0,
          fx: [{ fly: ['LoyaltyCard', 'Customer'], kind: 'read', label: 'one owner', side: 'down', stay: false }, { pulse: '1 : 1', at: 900 }] },
        { say: 'Physically, LoyaltyCard.customer_id is a foreign key to the customer.', show: ['LoyaltyCard.customer_id', 'Customer.customer_id'], para: 1,
          fx: [{ fly: ['LoyaltyCard.customer_id', 'Customer.customer_id'], kind: 'read', label: '42', stay: false }, { tag: ['LoyaltyCard.customer_id', 'FK'], tone: 'info', at: 900 }] },
        { say: 'Marked UNIQUE, it refuses a second card for customer 42.', show: ['LoyaltyCard.customer_id', 'LoyaltyCard'], para: 1,
          fx: [{ lock: 'LoyaltyCard.customer_id', label: 'UNIQUE', tone: 'good' }, { fly: ['Customer', 'LoyaltyCard.customer_id'], kind: 'bad', label: '42 again', side: 'down', stay: false, at: 400 }, { tag: ['LoyaltyCard', 'second card refused'], tone: 'bad', at: 1300 }] },
        { say: 'Keeping 1:1 data in two tables is a deliberate choice, for example to set optional columns apart.', show: ['LoyaltyCard'], para: 1,
          fx: [{ sweep: ['card_id', 'points'] }, { tag: ['points', 'optional block'], tone: 'info' }] },
      ],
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
      beats: [
        { say: 'One customer places many orders.', show: ['Customer', 'Order'], para: 0,
          fx: [{ fly: ['Customer', 'Order'], kind: 'read', side: 'up', stay: false }, { fly: ['Customer', 'Order'], kind: 'read', side: 'down', stay: false, at: 300 }, { tag: ['Order', 'many'], tone: 'info', at: 900 }] },
        { say: 'But each order belongs to exactly one customer. The crow’s foot marks the many end.', show: ['Customer', 'Order', '1 : N'], para: 0,
          fx: [{ tag: ['Customer', 'one'], tone: 'info' }, { pulse: '1 : N' }] },
        { say: 'The rule is fixed: the foreign key lives on the many side, order.customer_id.', show: ['Order.customer_id'], para: 1,
          fx: [{ pulse: 'Order.customer_id' }, { tag: ['Order.customer_id', 'FK'], tone: 'good' }] },
        { say: 'Each order points back to its one customer.', show: ['Order.customer_id', 'Customer.customer_id'], para: 1,
          fx: [{ fly: ['Order.customer_id', 'Customer.customer_id'], kind: 'read', label: '42', stay: false }, { pulse: 'Customer.customer_id', tone: 'good', at: 900 }] },
        { say: 'The other way cannot work: a single customer row has no room for a list of order ids.', show: ['Customer', 'order_id'], para: 1,
          fx: [{ fly: ['order_id', 'Customer'], kind: 'bad', label: '[7, 9, 12]', side: 'up', stay: false }, { tag: ['Customer', 'no room for a list'], tone: 'bad', at: 1000 }] },
      ],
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
      beats: [
        { say: 'A student enrols in many courses, and each course has many students.', show: ['Student', 'Course'], para: 0,
          fx: [{ tag: ['Student', 'many courses'], tone: 'info' }, { tag: ['Course', 'many students'], tone: 'info' }] },
        { say: 'Neither row can hold a list, so there is nowhere to put a foreign key.', show: ['Student', 'Course'], para: 0,
          fx: [{ fly: ['Course', 'Student'], kind: 'bad', label: '[c1, c2, …]', side: 'up', stay: false }, { tag: ['Student', 'no room'], tone: 'bad', at: 1000 }] },
        { say: 'The resolution is a join entity in the middle: Enrollment.', show: ['Enrollment'], para: 1,
          fx: [{ grow: 'Enrollment' }, { pulse: 'Enrollment', tone: 'good' }] },
        { say: 'It holds one foreign key to each side.', show: ['Enrollment', 'Student', 'Course'], para: 1,
          fx: [{ fly: ['Enrollment.student_id', 'Student.student_id'], kind: 'read', stay: false }, { fly: ['Enrollment.course_id', 'Course.course_id'], kind: 'read', stay: false, at: 500 }] },
        { say: 'The single N:M becomes two 1:N links. Each Enrollment row is one student in one course.', show: ['Enrollment', 'Student', 'Course', '1 : N'], para: 1,
          fx: [{ pulse: '1 : N' }, { tag: ['Enrollment', 'one student · one course'], tone: 'good' }] },
        { say: 'And grade finally has a home: it belongs to the enrollment, not to the student or the course.', show: ['grade'], para: 1,
          fx: [{ pulse: 'grade', tone: 'good' }, { tag: ['grade', 'relationship attribute'], tone: 'good' }] },
      ],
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
        { kind: 'gotcha', text: `Check whether a three-way link is really three-way. Often it is just two or three independent binary relationships. But a genuine ternary like "supplier supplies part to project" only splits into binary tables without loss under a special cyclic business rule (see 4NF &amp; 5NF); without that rule it must stay one three-key junction table.` },
      ],
      changes: ['~ total vs partial participation', '+ unary self-relationship Employee.manager_id'],
      metrics: { entities: 2, relations: 2, fks: 2, cardinality: 'total/partial' },
      beats: [
        { say: 'Cardinality counts the maximum. Participation sets the minimum: must an instance take part?', show: ['total — must', 'partial — may'], para: 0,
          fx: [{ sweep: ['total — must', 'partial — may'] }] },
        { say: 'Total participation means every instance must take part. It becomes a NOT NULL foreign key.', show: ['total — must'], para: 0,
          fx: [{ pulse: 'total — must' }, { tag: ['total — must', 'NOT NULL'], tone: 'good' }] },
        { say: 'Partial participation means an instance may stay out, so the foreign key may be null.', show: ['partial — may', 'manager_id'], para: 0,
          fx: [{ pulse: 'partial — may' }, { tag: ['manager_id', 'NULL allowed'], tone: 'info' }] },
        { say: 'Degree counts the entity types involved. Employee manages Employee: a unary self-relationship.', show: ['Employee', 'manages', 'unary'], para: 1,
          fx: [{ pulse: 'unary' }, { pulse: 'manages', at: 400 }] },
        { say: 'manager_id is a foreign key back into the same table, holding another employee’s id.', show: ['manager_id', 'employee_id'], para: 1,
          fx: [{ fly: ['manager_id', 'employee_id'], kind: 'read', label: '7', side: 'left', stay: false }, { pulse: 'employee_id', tone: 'good', at: 900 }] },
      ],
      scene: { view: 'participation', note: 'Participation (total vs partial) and degree — a unary self-relationship.' },
    },
    { // 5 — MYTH: TERNARY = THREE BINARIES
      chapter: 'myth', short: 'Ternary ≠ 3 binaries',
      title: '“A ternary is just three binaries”',
      myth: {
        wrong: 'A three-way relationship can be stored as three two-way tables: supplier–part, part–project and supplier–project.',
        right: 'The pairs lose which triples actually happened. Joining them back can produce facts that never occurred, so a true ternary needs one table holding all three keys.',
        why: 'Each binary table records that two things are linked somewhere, not that all three were linked together. Reading a triple off a path of pairs is what Codd called the connection trap.',
      },
      body: [
        `Take three true facts: Acme supplies bolts to Bridge, Acme supplies nuts to Tower, and Zenith supplies bolts to Tower. Now store them as three pairs instead: <code>SupplierPart</code>, <code>PartProject</code> and <code>SupplierProject</code>. Every pair in them is true.`,
        `Ask who supplies bolts to Tower. Joining the three tables back returns four triples, not three: <code>(Acme, bolts, Tower)</code> passes every pair test (Acme supplies bolts, bolts go to Tower, Acme supplies Tower) yet it never happened. That spurious row is the <span class="term">connection trap</span>: reading a fact into a path of pairs that never recorded it.`,
        `So a real ternary stays one table, <code>Supplies(supplier_id, part_id, project_id)</code>. It can be split into pairs without loss only when a business rule guarantees that the pairs imply the triple, a join dependency (the 4NF &amp; 5NF lesson); without that rule, the split loses information.`,
      ],
      callout: { kind: 'warn', text: 'Three binaries record three kinds of pair, not the triples. Join them back and you can get facts that never happened.' },
      aside: [
        { kind: 'practice', text: `Settle it with one question to the domain: "If Acme supplies bolts, Acme supplies Tower, and Tower uses bolts, must Acme be supplying bolts to Tower?" Only a firm yes makes the three-pair design safe; anything else means one three-key table.` },
        { kind: 'gotcha', text: `The opposite mistake exists too: forcing two independent facts into one ternary table. If which supplier can supply a part has nothing to do with which project uses it, the ternary table repeats every combination. Check which facts are really three-way.` },
      ],
      changes: ['+ 3 facts stored as 3 pair tables', '! join back: 4 rows, 1 spurious', '~ keep one 3-key table'],
      metrics: { entities: 3, relations: 1, fks: 3, cardinality: 'N:M:P' },
      beats: [
        { say: 'Three true facts, each linking a supplier, a part and a project.', show: ['Supplies'], para: 0,
          fx: [{ sweep: ['Supplies.Acme · bolts · Bridge', 'Supplies.Acme · nuts · Tower', 'Supplies.Zenith · bolts · Tower'] }] },
        { say: 'Store them as three pairs instead. Every pair is true.', show: ['Supplies', 'SupplierPart', 'PartProject', 'SupplierProject'], para: 0,
          fx: [{ fly: ['Supplies', 'SupplierPart'], kind: 'write' }, { fly: ['Supplies', 'PartProject'], kind: 'write', at: 300 }, { fly: ['Supplies', 'SupplierProject'], kind: 'write', at: 600 }] },
        { say: 'Join the pairs back: four triples come out, not three.', show: ['SupplierPart', 'PartProject', 'SupplierProject', 'Joined back'], para: 1,
          fx: [{ fly: ['SupplierPart', 'Joined back'], kind: 'read' }, { fly: ['SupplierProject', 'Joined back'], kind: 'read', at: 300 }, { sweep: ['Joined back.Acme · bolts · Bridge', 'Acme · bolts · Tower', 'Joined back.Acme · nuts · Tower', 'Joined back.Zenith · bolts · Tower'], at: 900 }] },
        { say: 'Acme, bolts, Tower passes every pair test: Acme supplies bolts, bolts go to Tower, Acme supplies Tower.', show: ['Acme · bolts', 'bolts · Tower', 'Acme · Tower', 'Acme · bolts · Tower'], para: 1,
          fx: [{ sweep: ['Acme · bolts', 'bolts · Tower', 'Acme · Tower'] }, { pulse: 'Acme · bolts · Tower', tone: 'bad', at: 1000 }] },
        { say: 'But it never happened. That is the connection trap.', show: ['Acme · bolts · Tower', 'spurious: never happened'], para: 1,
          fx: [{ pulse: 'spurious: never happened', tone: 'bad' }, { tint: ['Joined back', 'rose'], at: 400 }] },
        { say: 'A true ternary stays one table holding all three keys.', show: ['Supplies', 'keep it as one 3-key table'], para: 2,
          fx: [{ pulse: 'keep it as one 3-key table', tone: 'good' }, { tint: ['Supplies', 'green'], at: 300 }] },
      ],
      scene: { view: 'ternary-trap', note: 'Three facts stored as pairs join back into four: (Acme, bolts, Tower) never happened.' },
    },
    { // 6 — RECURSIVE N:M (BILL OF MATERIALS)
      chapter: 'technique', short: 'Recursive N:M',
      title: 'Recursive many-to-many: a bill of materials',
      body: [
        `A <span class="term">recursive many-to-many</span> relationship links an entity type to itself with "many" at both ends. The classic case is the <b>bill of materials</b>: a part contains other parts, and a part can be used in many assemblies. A bike contains wheels and a frame, a wheel contains spokes, and the same wheel can go into several bike models.`,
        `It resolves like any N:M, into an associative table, except that both foreign keys point at the <b>same</b> table: <code>PartComponent(assembly_id, component_id, quantity)</code>, each column referencing <code>Part.part_id</code> and named by its role. The pair is the primary key, and <code>quantity</code> belongs to the link: a bike needs 2 wheels, a wheel needs 32 spokes.`,
        `Questions about the whole tree walk this table recursively and multiply quantities along the path: 2 wheels × 32 spokes = 64 spokes per bike. That is a <code>WITH RECURSIVE</code> query, the same tool the Hierarchies &amp; Trees lesson uses for parent pointers.`,
      ],
      callout: { kind: 'tip', text: 'Recursive N:M = an associative table with two FKs into the same table, named by role. Attributes of the link, like quantity, live on it.' },
      aside: [
        { kind: 'tryit', text: `<pre>WITH RECURSIVE bom AS (
  SELECT component_id, quantity
  FROM part_component
  WHERE assembly_id = 1      -- Bike
  UNION ALL
  SELECT pc.component_id,
         bom.quantity * pc.quantity
  FROM bom
  JOIN part_component pc
    ON pc.assembly_id = bom.component_id
)
SELECT component_id, SUM(quantity)
FROM bom GROUP BY component_id;</pre>` },
        { kind: 'gotcha', text: `<code>CHECK (assembly_id &lt;&gt; component_id)</code> stops a part containing itself directly, not a longer cycle. A cycle makes the recursive query above run forever, so track the path (or cap the depth) and reject the edge that would close a loop.` },
      ],
      changes: ['+ PartComponent(assembly_id, component_id, quantity)', '+ two FKs → Part.part_id', '~ quantity lives on the link'],
      metrics: { entities: 1, relations: 1, fks: 2, cardinality: 'N:M' },
      beats: [
        { say: 'A part contains other parts, and the same part can sit in many assemblies. Many on both ends, one entity.', show: ['Part'], para: 0,
          fx: [{ pulse: 'Part' }, { tag: ['Part', 'contains · used in'], tone: 'info', at: 400 }] },
        { say: 'Resolve it like any N:M: an associative table, PartComponent.', show: ['PartComponent'], para: 1,
          fx: [{ grow: 'PartComponent' }, { pulse: 'PartComponent', tone: 'good' }] },
        { say: 'Both foreign keys point at the same table, Part, each named by its role.', show: ['PartComponent', 'Part', 'assembly', 'component', 'two FKs, same table'], para: 1,
          fx: [{ fly: ['PartComponent.assembly_id', 'Part.part_id'], kind: 'read', label: 'Bike', side: 'left' }, { fly: ['PartComponent.component_id', 'Part.part_id'], kind: 'read', label: 'Wheel', side: 'right', at: 500 }, { pulse: 'two FKs, same table', at: 1100 }] },
        { say: 'quantity belongs to the link itself: a bike needs 2 wheels.', show: ['PartComponent.quantity'], para: 1,
          fx: [{ pulse: 'PartComponent.quantity' }, { tag: ['PartComponent', 'quantity = 2'], tone: 'info', below: true }] },
        { say: 'Walking the tree multiplies along the path: 2 wheels × 32 spokes = 64 spokes per bike.', show: ['Bike', '2 × Wheel', '32 × Spoke', '= 64 spokes per bike'], para: 2,
          fx: [{ sweep: ['Bike', '2 × Wheel', '32 × Spoke'] }, { pulse: '= 64 spokes per bike', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'bom', note: 'Part contains Part: PartComponent(assembly_id, component_id, quantity), both FKs into Part.' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Count both sides',
      body: [
        `Every relationship is pinned down by counting. Its <b>cardinality</b> is one of three shapes — <b>1:1</b> (FK + unique), <b>1:N</b> (FK on the many side), <b>N:M</b> (a join entity) — and that shape decides where keys go and whether a new table appears. Its <b>participation</b> adds the minimum: total or partial. Its <b>degree</b> counts the entities: unary, binary or ternary. A <b>ternary</b> stays one three-key table, because three binaries fall into the connection trap, and a <b>recursive N:M</b> such as a bill of materials is a link table with two foreign keys into the same table.`,
        `Together these answer the only questions a relationship really poses: how many on each side, must they take part, and how many entities are involved. Get the counting right and the foreign keys, constraints and join tables follow almost mechanically — which is why cardinality is the first thing to settle about any link.`,
      ],
      callout: { kind: 'insight', text: '1:1 · 1:N · N:M, total or partial, unary to ternary — count both sides and the keys, constraints and join tables fall out on their own.' },
      aside: [
        { kind: 'practice', text: `This counting discipline is why system-design and SQL interviews open with "what's the cardinality?" — it's the one question that fixes FK placement, junction tables and NOT NULL. dbdiagram.io lets you assert it in a line (<code>&gt;</code>, <code>-</code>, <code>&lt;&gt;</code>) and generates the DDL.` },
        { kind: 'tryit', text: `In Postgres the shape is visible in the constraints: a UNIQUE FK is 1:1, a plain FK is 1:N, and a two-column PK on a link table is N:M. <code>\\d+</code> on each table shows which shape the schema actually enforces.` },
      ],
      metrics: { entities: 2, relations: 1, fks: 1, cardinality: '1:N' },
      beats: [
        { say: '1:1 is a foreign key plus a UNIQUE constraint.', show: ['1:1'], para: 0,
          fx: [{ pulse: '1:1' }, { tag: ['1:1', 'FK + UNIQUE'], tone: 'info' }] },
        { say: '1:N puts the foreign key on the many side, like order.customer_id.', show: ['1:N', 'Order.customer_id', 'Customer.customer_id'], para: 0,
          fx: [{ pulse: '1:N' }, { fly: ['Order.customer_id', 'Customer.customer_id'], kind: 'read', label: 'FK', stay: false }] },
        { say: 'N:M has nowhere for a foreign key, so it gets a join entity with two.', show: ['N:M'], para: 0,
          fx: [{ pulse: 'N:M' }, { tag: ['N:M', 'join entity'], tone: 'info' }] },
        { say: 'Participation adds the minimum: an order must have a customer, so its FK is NOT NULL.', show: ['Order.customer_id'], para: 0,
          fx: [{ lock: 'Order.customer_id', label: 'NOT NULL', tone: 'good' }] },
        { say: 'Ternary stays one three-key table; recursive N:M is a link table with two FKs into one table.', show: ['ternary', 'recursive'], para: 0,
          fx: [{ pulse: 'ternary' }, { pulse: 'recursive', at: 400 }] },
        { say: 'Count both sides and the foreign keys, constraints and join tables follow almost mechanically.', show: [], para: 1,
          fx: [{ sweep: ['1:1', '1:N', 'N:M', 'ternary', 'recursive'] }] },
      ],
      scene: { view: 'recap', note: 'Customer 1:N Order — the three shapes, participation and degree in one glance.' },
    },
  ],
};
