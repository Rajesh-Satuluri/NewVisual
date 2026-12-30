/* content/supertype-subtype.js — the "Supertype / Subtype" lesson, as DATA.
   Same shape as every db-scale lesson: each step is { chapter, short, title,
   body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/supertype-subtype-scene.js and rendered through the shared
   course shell. This lesson covers generalization/specialization and the three
   standard ways to map a type hierarchy to tables. */

export const supertypeSubtypeLesson = {
  id: 'supertype-subtype',
  title: 'Supertype / Subtype',
  group: 'ER & Relational Design',
  summary: 'Generalization and specialization — a supertype holds the shared attributes, subtypes add their own — the disjoint/overlapping and total/partial constraints, the three ways to map the hierarchy to tables, and how to enforce exclusive subtypes with a composite foreign key.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['entities', 'attributes', 'tables', 'relations'],
  legend: [],
  goals: [
    { text: 'A supertype holds shared attributes; subtypes add their own', step: 0 },
    { text: 'Generalization is bottom-up; specialization is top-down', step: 1 },
    { text: 'Disjoint vs overlapping, total vs partial: two questions per hierarchy', step: 2 },
    { text: 'Map 1: one table with a type discriminator and NULLs', step: 3 },
    { text: 'Map 2: a table per subtype, each with an FK to the supertype', step: 4 },
    { text: 'Exclusive subtypes: UNIQUE (id, type) plus a composite FK', step: 5 },
    { text: 'Three mappings trade NULLs, joins and UNIONs', step: 6 },
    { text: 'Shared attributes go up, specific ones go down', step: 7 },
  ],

  check: {
    q: `Payments use table-per-type: <code>payments</code>, <code>card_payments</code> and <code>bank_transfers</code>. Payment 7 ends up with a row in both subtype tables. Which design makes the schema itself refuse that?`,
    answer: 3,
    options: [
      { text: `A foreign key from each subtype’s payment_id to payments; that alone allows only one subtype.`, why: `Both foreign keys point at a valid payment 7, so both inserts pass. A plain FK cannot see the other subtype table.` },
      { text: `Switch to table-per-concrete-class, which forbids the same id in two tables.`, why: `Per-concrete is the mapping that cannot stop the same id appearing in two subtype tables at all, since there is no shared table.` },
      { text: `A CHECK on payments that its id appears in only one of the subtype tables.`, why: `A CHECK tests a single row; it cannot look into other tables. A rule like that would need a trigger.` },
      { text: `UNIQUE (payment_id, payment_type), a CHECK-pinned type per subtype, and a composite FK.`, why: `Right. Payment 7 is stored with one type, say ‘card’. A bank_transfers row would have to reference (7, ‘bank’), which does not exist, so the insert fails.` },
    ],
  },

  steps: [
    { // 0 — HIERARCHY
      chapter: 'setup', short: 'Shared + specific',
      title: 'A type hierarchy',
      body: [
        `Some entities are kinds of a more general thing. A <code>Payment</code> has an <code>amount</code> and a <code>paid_at</code> no matter how it was made. But a card payment also has a <code>card_last4</code>, and a bank transfer has an <code>iban</code> — attributes that make no sense on the other.`,
        `This is a <span class="term">type hierarchy</span>. <code>Payment</code> is the <span class="term">supertype</span>, holding what every payment shares. <code>CardPayment</code> and <code>BankTransfer</code> are <span class="term">subtypes</span>, each adding what only it needs. Every subtype instance <em>is a</em> payment — the relationship is "is-a", not "has-a".`,
      ],
      callout: { kind: 'insight', text: 'Supertype = the shared attributes. Subtype = the shared attributes plus its own. Every subtype instance is-a supertype instance.' },
      aside: [
        { kind: 'practice', text: `This is the same hierarchy ORMs call inheritance mapping: JPA/Hibernate's <code>@Inheritance</code>, Rails' single-table inheritance, Django's model inheritance. Each takes one "is-a" tree in the object model and renders it into the three table shapes this lesson walks through.` },
        { kind: 'gotcha', text: `Reach for a hierarchy only on a true <b>is-a</b>. If a payment merely <em>has</em> a card and <em>has</em> a bank detail, that is composition — a separate related table — not a subtype. Modelling a has-a as an is-a forces every instance into one rigid tree it does not belong in.` },
      ],
      metrics: { entities: 3, attributes: 4, tables: 0, relations: 2 },
      beats: [
        { say: 'Every payment has an amount and a paid_at, however it was made.', show: ['Payment'], para: 0,
          fx: [{ sweep: ['Payment.amount', 'Payment.paid_at'] }] },
        { say: 'A card payment also has card_last4 and expires.', show: ['CardPayment'], para: 0,
          fx: [{ sweep: ['CardPayment.card_last4', 'CardPayment.expires'] }] },
        { say: 'A bank transfer has an iban and a bank_name instead.', show: ['BankTransfer'], para: 0,
          fx: [{ sweep: ['BankTransfer.iban', 'BankTransfer.bank_name'] }] },
        { say: 'Payment is the supertype, the other two are subtypes. A card payment is a payment: is-a.', show: ['Payment', 'supertype', 'is-a', 'CardPayment', 'BankTransfer'], para: 1,
          fx: [{ pulse: 'supertype' }, { pulse: 'is-a', at: 500 }] },
      ],
      scene: { view: 'hierarchy', note: 'Payment supertype over CardPayment and BankTransfer subtypes.' },
    },
    { // 1 — GENERALIZATION / SPECIALIZATION
      chapter: 'technique', short: 'Generalize/specialize',
      title: 'Generalization vs specialization',
      body: [
        `A hierarchy can be discovered from either direction. <span class="term">Generalization</span> is bottom-up: you already have <code>CardPayment</code> and <code>BankTransfer</code>, notice the attributes they share, and lift those into a new <code>Payment</code> supertype. You are factoring out what is common.`,
        `<span class="term">Specialization</span> is top-down: you start with <code>Payment</code> and realise it splits into cases that each need their own attributes, so you push those specifics down into subtypes. Same hierarchy, opposite motions — and knowing which you are doing keeps the shared attributes in the supertype and the specific ones in the subtypes.`,
      ],
      callout: { kind: 'tip', text: 'Generalization lifts shared attributes up into a new supertype; specialization pushes specific attributes down into new subtypes.' },
      aside: [
        { kind: 'practice', text: `Generalization is how you clean up a legacy schema: two tables <code>card_payments</code> and <code>bank_transfers</code> that each repeat <code>amount</code> and <code>paid_at</code> are a hierarchy waiting to be factored, so a "list all payments" report stops needing a UNION.` },
        { kind: 'gotcha', text: `A subtype that adds no attributes and no relationships of its own is usually just a value of a <code>type</code> column, not a subtype. Specialize only where the subtypes really differ in what they store or what they connect to.` },
      ],
      changes: ['~ bottom-up: factor shared attributes up', '~ top-down: push specific attributes down'],
      metrics: { entities: 3, attributes: 4, tables: 0, relations: 2 },
      beats: [
        { say: 'Generalization, bottom-up: start from the two subtypes and spot what they share.', show: ['CardPayment', 'BankTransfer', 'Payment', 'generalize ↑ (bottom-up)'], para: 0,
          fx: [{ fly: ['CardPayment', 'Payment'], kind: 'write', label: 'amount, paid_at' }, { fly: ['BankTransfer', 'Payment'], kind: 'write', at: 300 }, { pulse: 'generalize ↑ (bottom-up)', at: 900 }] },
        { say: 'The shared attributes are lifted into a new supertype, Payment.', show: ['Payment'], para: 0,
          fx: [{ grow: 'Payment' }, { sweep: ['Payment.amount', 'Payment.paid_at'], at: 400 }] },
        { say: 'Specialization, top-down: start from Payment and push the specific attributes down.', show: ['Payment', 'CardPayment', 'BankTransfer', 'specialize ↓ (top-down)'], para: 1,
          fx: [{ pulse: 'specialize ↓ (top-down)' }, { fly: ['Payment', 'CardPayment'], kind: 'write', label: 'card_last4', at: 300 }, { fly: ['Payment', 'BankTransfer'], kind: 'write', label: 'iban', at: 600 }] },
        { say: 'Opposite motions, same hierarchy: shared up, specific down.', show: ['is-a', 'Payment', 'CardPayment', 'BankTransfer'], para: 1,
          fx: [{ pulse: 'is-a', tone: 'good' }] },
      ],
      scene: { view: 'generalization', note: 'Bottom-up generalization and top-down specialization reach the same hierarchy.' },
    },
    { // 2 — CONSTRAINTS
      chapter: 'technique', short: 'Disjoint · total',
      title: 'Disjoint or overlapping, total or partial',
      body: [
        `Every specialization answers two independent questions. First, <b>disjoint or overlapping?</b> In a <span class="term">disjoint</span> specialization an instance belongs to at most one subtype: a payment is a card payment <em>or</em> a bank transfer, never both. In an <span class="term">overlapping</span> one it may belong to several: a <code>Person</code> can be staff <em>and</em> a customer at the same time.`,
        `Second, <b>total or partial?</b> With <span class="term">total</span> participation every supertype instance must be some subtype: every payment has a method. With <span class="term">partial</span> participation an instance may be none of them: a person may be neither staff nor a customer. In EER diagrams a circle marked <code>d</code> or <code>o</code> joins the subtypes, and a double line from the supertype marks total.`,
        `The answers shape the tables. Disjoint fits one discriminator value per row; overlapping needs a flag per subtype, or independent subtype rows. Total makes the discriminator <code>NOT NULL</code>; partial allows supertype rows with no subtype at all. <code>Payment</code> is <b>disjoint and total</b>, the case the rest of this lesson maps.`,
      ],
      callout: { kind: 'tip', text: 'Disjoint vs overlapping: at most one subtype, or several? Total vs partial: must it be some subtype? Answer both before you choose a mapping.' },
      aside: [
        { kind: 'practice', text: `Disjoint and total in one table: <code>payment_type text NOT NULL CHECK (payment_type IN ('card', 'bank'))</code>. Overlapping: booleans such as <code>is_staff</code> and <code>is_customer</code>, plus <code>CHECK (is_staff OR is_customer)</code> if the overlap is also total.` },
        { kind: 'gotcha', text: `Overlapping subtypes break a single discriminator column: a person who is both staff and a customer cannot be one <code>type</code> value. Forcing it ("staff_customer") multiplies values with every new subtype; use a flag or a subtype row per role.` },
      ],
      changes: ['~ disjoint vs overlapping', '~ total vs partial', '~ Payment: disjoint + total'],
      metrics: { entities: 3, attributes: 4, tables: 0, relations: 2 },
      beats: [
        { say: 'Question one: can an instance belong to more than one subtype?', show: ['disjoint (d)', 'overlapping (o)'], para: 0,
          fx: [{ sweep: ['disjoint (d)', 'overlapping (o)'] }] },
        { say: 'Disjoint: a payment is a card payment or a bank transfer, never both. One type value per row.', show: ['disjoint (d)', 'Payment: card OR bank', 'one type value per row'], para: 0,
          fx: [{ pulse: 'Payment: card OR bank' }, { pulse: 'one type value per row', tone: 'good', at: 600 }] },
        { say: 'Overlapping: one person can be staff and a customer at once, so each subtype needs its own flag or row.', show: ['overlapping (o)', 'Person: staff AND customer', 'a flag (or row) per subtype'], para: 0,
          fx: [{ pulse: 'Person: staff AND customer' }, { pulse: 'a flag (or row) per subtype', tone: 'good', at: 600 }] },
        { say: 'Question two: must every instance be some subtype? Every payment has a method, so Payment is total.', show: ['total', 'every payment has a method', 'type NOT NULL'], para: 1,
          fx: [{ pulse: 'every payment has a method' }, { pulse: 'type NOT NULL', tone: 'good', at: 600 }] },
        { say: 'A person may be neither staff nor a customer: partial.', show: ['partial', 'a person may be neither', 'no subtype row is allowed'], para: 1,
          fx: [{ pulse: 'a person may be neither' }, { pulse: 'no subtype row is allowed', at: 600 }] },
        { say: 'Payment is disjoint and total: the case the rest of this lesson maps.', show: ['disjoint (d)', 'total', 'Payment: card OR bank', 'every payment has a method'], para: 2,
          fx: [{ tint: ['Payment: card OR bank', 'green'] }, { tint: ['every payment has a method', 'green'], at: 300 }] },
      ],
      scene: { view: 'constraints', note: 'Disjoint vs overlapping × total vs partial — Payment is disjoint and total; Person is overlapping and partial.' },
    },
    { // 3 — SINGLE TABLE
      chapter: 'technique', short: 'Single-table',
      title: 'Map 1: single table + discriminator',
      body: [
        `The first mapping flattens the whole hierarchy into <b>one table</b>. <code>payments</code> holds every column from the supertype and every subtype, plus a <span class="term">discriminator</span> column — <code>type</code> — that says which kind each row is.`,
        `The cost is <b>NULLs</b>. A card-payment row fills <code>card_last4</code> but leaves <code>iban</code> empty; a transfer row does the reverse. The more subtypes, the more type-specific columns, and the sparser the table. In return you get the simplest schema possible: no joins, and every payment in one place.`,
      ],
      callout: { kind: 'warn', text: 'One wide table is simple and join-free, but every type-specific column is NULL for every row of the other types.' },
      aside: [
        { kind: 'practice', text: `This is <span class="term">single-table inheritance</span> (Fowler): Rails STI keyed on a <code>type</code> column, or JPA <code>@Inheritance(strategy = SINGLE_TABLE)</code> with a <code>@DiscriminatorColumn</code>. It is the fastest to read — one table, no joins — and the default in several ORMs for exactly that reason.` },
        { kind: 'gotcha', text: `You lose <code>NOT&nbsp;NULL</code> on the type-specific columns. A database cannot insist "every card payment has a <code>card_last4</code>" when transfer rows must leave that column null — so single-table inheritance trades away the very per-type integrity constraint the subtype was meant to capture.` },
      ],
      changes: ['+ payments table (all columns)', '+ type discriminator column', '~ type-specific columns go NULL off-type'],
      metrics: { entities: 3, attributes: 6, tables: 1, relations: 0 },
      beats: [
        { say: 'One table holds every column of the supertype and of every subtype.', show: ['payments'], para: 0,
          fx: [{ sweep: ['payments.amount', 'payments.paid_at', 'payments.card_last4', 'payments.iban'] }] },
        { say: 'A discriminator column, type, says which kind each row is.', show: ['payments.type', 'discriminator'], para: 0,
          fx: [{ pulse: 'discriminator' }, { fly: ['discriminator', 'payments.type'], kind: 'read', label: "'card'", at: 300 }] },
        { say: 'A card row fills card_last4 and leaves iban NULL. A transfer row does the reverse.', show: ['payments.card_last4', 'payments.iban', 'NULL off-type'], para: 1,
          fx: [{ sweep: ['payments.card_last4', 'payments.iban'] }, { pulse: 'NULL off-type', tone: 'bad', at: 600 }] },
        { say: 'In return: no joins, and every payment in one place.', show: ['payments'], para: 1,
          fx: [{ tint: ['payments', 'green'] }, { tag: ['payments', 'no joins'], tone: 'good', below: true }] },
      ],
      scene: { view: 'single-table', note: 'One payments table, a type column, and NULL-prone type-specific columns.' },
    },
    { // 4 — TABLE PER TYPE
      chapter: 'technique', short: 'Per-subtype',
      title: 'Map 2: a table per subtype',
      body: [
        `The second mapping keeps the hierarchy as separate tables. A <code>payments</code> supertype table holds the shared columns; <code>card_payments</code> and <code>bank_transfers</code> each hold only their own, plus a <span class="term">foreign key</span> back to <code>payments</code> that is also their primary key.`,
        `Now no column is ever wasted — every table is dense, and a type-specific attribute lives in exactly one place. The cost is <b>joins</b>: to see a full card payment you read <code>payments</code> and <code>card_payments</code> together. You have traded the NULLs of the single table for a join on every read.`,
      ],
      callout: { kind: 'tip', text: 'Table-per-type has no NULLs — each table is dense — but reading a full instance needs a join back to the supertype.' },
      aside: [
        { kind: 'practice', text: `Fowler calls this <span class="term">class-table inheritance</span>; JPA names it <code>@Inheritance(strategy = JOINED)</code>. Each subtype table's primary key <em>is</em> its foreign key to <code>payments</code> — <code>card_payments.payment_id REFERENCES payments(id)</code> — which enforces one-to-one and keeps every table dense and fully constrained.` },
        { kind: 'gotcha', text: `A polymorphic read — "show this payment, whatever its type" — is the expensive case: you must <code>LEFT JOIN</code> the supertype to <em>every</em> subtype table (or <code>UNION</code> across them) because the row's type isn't known until you look. The more subtypes, the wider that fan of joins.` },
      ],
      changes: ['+ payments supertype table', '+ card_payments · bank_transfers', '~ each subtype PK is an FK to payments'],
      metrics: { entities: 3, attributes: 6, tables: 3, relations: 2 },
      beats: [
        { say: 'payments keeps only the shared columns.', show: ['payments'], para: 0,
          fx: [{ sweep: ['payments.payment_id', 'payments.amount', 'payments.paid_at'] }] },
        { say: 'Each subtype gets its own dense table holding only its own columns.', show: ['card_payments', 'bank_transfers'], para: 0,
          fx: [{ grow: 'card_payments' }, { grow: 'bank_transfers', at: 300 }] },
        { say: 'Each subtype’s primary key is also a foreign key to payments.', show: ['card_payments.payment_id', 'payments', 'PK = FK → payments'], para: 0,
          fx: [{ fly: ['card_payments.payment_id', 'payments.payment_id'], kind: 'read', label: '7' }, { pulse: 'PK = FK → payments', tone: 'good', at: 900 }] },
        { say: 'No NULLs anywhere, but reading a whole card payment needs a join.', show: ['payments', 'card_payments'], para: 1,
          fx: [{ fly: ['payments', 'card_payments'], kind: 'read', label: 'JOIN' }, { tag: ['card_payments', 'join to read'], tone: 'warn', below: true, at: 900 }] },
      ],
      scene: { view: 'table-per-type', note: 'A payments table plus one dense table per subtype, each keyed to the supertype.' },
    },
    { // 5 — EXCLUSIVE SUBTYPES
      chapter: 'technique', short: 'Exclusive subtypes',
      title: 'Enforcing exclusive subtypes',
      body: [
        `Table-per-type has a hole. Nothing stops payment 7 from having a row in <code>card_payments</code> <em>and</em> a row in <code>bank_transfers</code>: both foreign keys point at a valid payment. For a disjoint hierarchy the schema itself should make that impossible.`,
        `The fix is the discriminator plus a <b>composite foreign key</b>. Put <code>payment_type</code> on <code>payments</code> and declare <code>UNIQUE (payment_id, payment_type)</code>. Give each subtype table its own <code>payment_type</code> column, pinned by a <code>CHECK</code> (<code>= 'card'</code> on card_payments, <code>= 'bank'</code> on bank_transfers), and make its foreign key <code>(payment_id, payment_type) REFERENCES payments (payment_id, payment_type)</code>.`,
        `Now payment 7 is stored with exactly one type, say <code>'card'</code>. A bank_transfers row for it would have to reference <code>(7, 'bank')</code>, which does not exist, so the insert fails. The <code>UNIQUE</code> looks redundant next to the primary key, but a foreign key may only reference a primary key or unique constraint, and this one makes the pair referenceable. Totality (every payment has a subtype row) is still not enforced: that takes a deferred trigger or an application check.`,
      ],
      callout: { kind: 'tip', text: 'Exclusive subtypes: UNIQUE (id, type) on the supertype, a CHECK-pinned type on each subtype, and a composite FK (id, type). A row can only join the subtype its type names.' },
      aside: [
        { kind: 'tryit', text: `<pre>CREATE TABLE payments (
  payment_id   bigint PRIMARY KEY,
  payment_type text NOT NULL
    CHECK (payment_type IN ('card','bank')),
  amount       numeric(12,2) NOT NULL,
  UNIQUE (payment_id, payment_type)
);
CREATE TABLE card_payments (
  payment_id   bigint PRIMARY KEY,
  payment_type text NOT NULL DEFAULT 'card'
    CHECK (payment_type = 'card'),
  card_last4   char(4) NOT NULL,
  FOREIGN KEY (payment_id, payment_type)
    REFERENCES payments (payment_id, payment_type)
);</pre>` },
        { kind: 'gotcha', text: `Changing a payment's type is now deliberately hard: the subtype row still references the old <code>(id, type)</code> pair, so the update is refused. Delete the old subtype row, change the type and insert the new subtype row in one transaction.` },
      ],
      changes: ['+ payments.payment_type + UNIQUE (payment_id, payment_type)', '+ subtype payment_type CHECK = fixed value', '+ composite FK (payment_id, payment_type)'],
      metrics: { entities: 3, attributes: 7, tables: 3, relations: 2 },
      beats: [
        { say: 'Table-per-type alone lets payment 7 sit in both subtype tables.', show: ['card_payments', 'bank_transfers', 'payments'], para: 0,
          fx: [{ fly: ['card_payments.payment_id', 'payments.payment_id'], kind: 'read', label: '7' }, { fly: ['bank_transfers.payment_id', 'payments.payment_id'], kind: 'bad', label: '7', at: 400 }, { tag: ['bank_transfers', 'card and bank?'], tone: 'bad', below: true, at: 1200 }] },
        { say: 'Add payment_type to payments, and make the pair (payment_id, payment_type) UNIQUE.', show: ['payments.payment_type', 'UNIQUE (payment_id, payment_type)'], para: 1,
          fx: [{ pulse: 'payments.payment_type' }, { pulse: 'UNIQUE (payment_id, payment_type)', tone: 'good', at: 500 }] },
        { say: 'Each subtype pins its own type with a CHECK: card_payments holds only card, bank_transfers only bank.', show: ['card_payments.payment_type', 'bank_transfers.payment_type'], para: 1,
          fx: [{ lock: 'card_payments.payment_type', label: "= 'card'", tone: 'good' }, { lock: 'bank_transfers.payment_type', label: "= 'bank'", tone: 'good', at: 400 }] },
        { say: 'Its foreign key is the pair: (payment_id, payment_type) must exist in payments.', show: ['card_payments', 'payments', 'FK (payment_id, payment_type)'], para: 1,
          fx: [{ fly: ['card_payments.payment_type', 'payments.payment_type'], kind: 'read', label: "(7, 'card')" }, { pulse: 'FK (payment_id, payment_type)', tone: 'good', at: 900 }] },
        { say: 'Payment 7 is a card. A transfer row would need (7, bank), which does not exist: rejected.', show: ['bank_transfers', 'payments'], para: 2,
          fx: [{ fly: ['bank_transfers.payment_type', 'payments.payment_type'], kind: 'bad', label: "(7, 'bank')" }, { tag: ['bank_transfers', 'FK violation'], tone: 'bad', below: true, at: 1000 }] },
        { say: 'Each payment can now live in exactly one subtype table.', show: ['card_payments', 'payments'], para: 2,
          fx: [{ tint: ['card_payments', 'green'] }, { tint: ['payments', 'green'], at: 300 }] },
      ],
      scene: { view: 'exclusive', note: "payments UNIQUE (payment_id, payment_type); each subtype pins payment_type with a CHECK and references the pair." },
    },
    { // 6 — WHICH MAPPING
      chapter: 'tradeoff', short: 'Which mapping',
      title: 'NULLs vs joins',
      body: [
        `The two main mappings pull in opposite directions. <b>Single-table</b> optimises reads — one row, no joins — at the price of a sparse, NULL-filled table and weaker constraints (the database cannot easily insist a card row has a <code>card_last4</code>). <b>Table-per-type</b> optimises integrity and density at the price of a join per read.`,
        `A third option, <b>table-per-concrete-class</b>, drops the supertype table entirely and copies the shared columns into each subtype table — no joins and no NULLs, but the common attributes are duplicated and a "list all payments" query must union every table. Choose by what you do most: read whole instances fast, enforce tidy per-type constraints, or query each type alone.`,
        `The constraints from earlier weigh in too. Table-per-type handles <b>overlapping</b> subtypes naturally (one payment row, several subtype rows) and can enforce <b>exclusivity</b> with the composite key. Single-table needs a flag per subtype to overlap and cannot require type-specific columns without a <code>CHECK</code> per type. Per-concrete cannot stop the same id appearing in two subtype tables at all.`,
      ],
      callout: { kind: 'insight', text: 'Single-table trades NULLs for speed; table-per-type trades a join for density; per-concrete trades a UNION for independence.' },
      aside: [
        { kind: 'practice', text: `Table-per-concrete-class is Fowler's <span class="term">concrete-table inheritance</span> and JPA's <code>@Inheritance(strategy = TABLE_PER_CLASS)</code>. With no shared table, identity keys must be unique <em>across</em> the subtype tables — per-table auto-increment collides — so this strategy usually needs a shared sequence or UUIDs.` },
        { kind: 'gotcha', text: `Dropping the supertype table also drops its referencing anchor: another table that wants a foreign key to "any payment" has no single <code>payments</code> row to point at. Table-per-concrete buys independent, join-free per-type queries at the cost of ever enforcing a FK against the supertype as a whole.` },
      ],
      changes: ['~ single-table: NULLs, no joins', '~ table-per-type: joins, no NULLs', '~ per-concrete: duplication, UNIONs'],
      metrics: { entities: 3, attributes: 6, tables: 3, relations: 2 },
      beats: [
        { say: 'Single-table: one wide table and no joins, paid for in NULLs.', show: ['Single-table', 'cost: NULLs'], para: 0,
          fx: [{ pulse: 'cost: NULLs', tone: 'bad' }] },
        { say: 'Table-per-type: dense tables and per-type constraints, paid for in a join.', show: ['Table-per-type', 'cost: joins'], para: 0,
          fx: [{ pulse: 'cost: joins', tone: 'warn' }] },
        { say: 'Per-concrete: no supertype table, shared columns copied into each, paid for in UNIONs.', show: ['Per-concrete', 'cost: UNIONs'], para: 1,
          fx: [{ pulse: 'cost: UNIONs', tone: 'warn' }] },
        { say: 'Overlap and exclusivity come easiest in table-per-type. Then pick by the query you run most.', show: ['Table-per-type', 'Pick by workload'], para: 2,
          fx: [{ tag: ['cost: joins', 'overlap + exclusive FK'], tone: 'good', below: true }, { pulse: 'Pick by workload', at: 600 }] },
      ],
      scene: { view: 'compare', note: 'Single-table (NULLs) vs table-per-type (joins) vs per-concrete (UNIONs).' },
    },
    { // 7 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Shared up, specific down',
      body: [
        `The modelling move is always the same: put <b>shared attributes up</b> in the supertype and <b>specific attributes down</b> in the subtypes, linked by an is-a relationship. Decide whether the split is disjoint or overlapping, total or partial. The physical question — one table, a table per type, or a table per concrete class — is a separate choice made per workload, and a disjoint table-per-type design can be made exclusive with a <code>UNIQUE (id, type)</code> and a composite foreign key.`,
        `Reach for the hierarchy whenever entities share a solid common core but diverge in the details: payment methods, account types, product categories, user roles. Model the commonality once, specialise where it matters, and pick the mapping that fits how the data is read and constrained.`,
      ],
      callout: { kind: 'insight', text: 'Shared attributes up, specific attributes down — then map to single-table, table-per-type, or table-per-concrete by workload.' },
      aside: [
        { kind: 'practice', text: `The three physical choices line up one-to-one with named strategies: single-table (<code>SINGLE_TABLE</code>, Rails STI) for fast reads, class-table (<code>JOINED</code>) for density and constraints, concrete-table (<code>TABLE_PER_CLASS</code>) for independent per-type queries. Pick by what you do most, not by default.` },
        { kind: 'tryit', text: `Decide from your dominant query: if it is "read one whole instance fast," lean single-table; if it is "enforce that each type has its required fields," lean class-table (<code>JOINED</code>); if it is "query one type alone, never all together," concrete-table fits. Write down which query dominates before choosing.` },
      ],
      metrics: { entities: 3, attributes: 6, tables: 3, relations: 2 },
      beats: [
        { say: 'Shared attributes up, in Payment.', show: ['Payment'], para: 0,
          fx: [{ sweep: ['Payment.amount', 'Payment.paid_at'] }] },
        { say: 'Specific attributes down, in the subtypes, linked by is-a.', show: ['CardPayment', 'BankTransfer', 'is-a'], para: 0,
          fx: [{ pulse: 'is-a' }, { sweep: ['CardPayment', 'BankTransfer'], at: 400 }] },
        { say: 'Payment is disjoint and total, and a composite FK keeps each payment in one subtype.', show: ['disjoint · total · exclusive FK', 'Payment'], para: 0,
          fx: [{ pulse: 'disjoint · total · exclusive FK', tone: 'good' }] },
        { say: 'Then map by workload: single-table, table-per-type or per-concrete.', show: ['single-table', 'table-per-type', 'per-concrete'], para: 0,
          fx: [{ sweep: ['single-table', 'table-per-type', 'per-concrete'] }] },
      ],
      scene: { view: 'recap', note: 'The hierarchy, with the two main mappings checked off.' },
    },
  ],
};
