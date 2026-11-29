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
  summary: 'Generalization and specialization — a supertype holds the shared attributes, subtypes add their own — and the three ways to map the hierarchy to tables.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['entities', 'attributes', 'tables', 'relations'],
  legend: [],
  goals: [
    { text: 'A supertype holds shared attributes; subtypes add their own', step: 0 },
    { text: 'Generalization is bottom-up; specialization is top-down', step: 1 },
    { text: 'Map 1: one table with a type discriminator and NULLs', step: 2 },
    { text: 'Map 2: a table per subtype, each with an FK to the supertype', step: 3 },
    { text: 'The mappings trade NULLs against joins', step: 4 },
    { text: 'Shared attributes go up, specific ones go down', step: 5 },
  ],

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
        { kind: 'practice', text: `In EER notation a specialization also carries two constraints worth deciding explicitly: <b>disjoint vs overlapping</b> (can one instance be two subtypes at once?) and <b>total vs partial</b> (must every supertype row be some subtype?). A disjoint, total split is the clean case a <code>type</code> discriminator models directly.` },
        { kind: 'gotcha', text: `<em>Overlapping</em> subtypes break a single discriminator column — a customer who is both "staff" and "shareholder" cannot be one <code>type</code> value. Overlapping specializations usually force a boolean flag per subtype, or a separate many-to-many, rather than the single-table shape.` },
      ],
      changes: ['~ bottom-up: factor shared attributes up', '~ top-down: push specific attributes down'],
      metrics: { entities: 3, attributes: 4, tables: 0, relations: 2 },
      scene: { view: 'generalization', note: 'Bottom-up generalization and top-down specialization reach the same hierarchy.' },
    },
    { // 2 — SINGLE TABLE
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
      scene: { view: 'single-table', note: 'One payments table, a type column, and NULL-prone type-specific columns.' },
    },
    { // 3 — TABLE PER TYPE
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
      scene: { view: 'table-per-type', note: 'A payments table plus one dense table per subtype, each keyed to the supertype.' },
    },
    { // 4 — WHICH MAPPING
      chapter: 'tradeoff', short: 'Which mapping',
      title: 'NULLs vs joins',
      body: [
        `The two main mappings pull in opposite directions. <b>Single-table</b> optimises reads — one row, no joins — at the price of a sparse, NULL-filled table and weaker constraints (the database cannot easily insist a card row has a <code>card_last4</code>). <b>Table-per-type</b> optimises integrity and density at the price of a join per read.`,
        `A third option, <b>table-per-concrete-class</b>, drops the supertype table entirely and copies the shared columns into each subtype table — no joins and no NULLs, but the common attributes are duplicated and a "list all payments" query must union every table. Choose by what you do most: read whole instances fast, enforce tidy per-type constraints, or query each type alone.`,
      ],
      callout: { kind: 'insight', text: 'Single-table trades NULLs for speed; table-per-type trades a join for density; per-concrete trades a UNION for independence.' },
      aside: [
        { kind: 'practice', text: `Table-per-concrete-class is Fowler's <span class="term">concrete-table inheritance</span> and JPA's <code>@Inheritance(strategy = TABLE_PER_CLASS)</code>. With no shared table, identity keys must be unique <em>across</em> the subtype tables — per-table auto-increment collides — so this strategy usually needs a shared sequence or UUIDs.` },
        { kind: 'gotcha', text: `Dropping the supertype table also drops its referencing anchor: another table that wants a foreign key to "any payment" has no single <code>payments</code> row to point at. Table-per-concrete buys independent, join-free per-type queries at the cost of ever enforcing a FK against the supertype as a whole.` },
      ],
      changes: ['~ single-table: NULLs, no joins', '~ table-per-type: joins, no NULLs', '~ per-concrete: duplication, UNIONs'],
      metrics: { entities: 3, attributes: 6, tables: 3, relations: 2 },
      scene: { view: 'compare', note: 'Single-table (NULLs) vs table-per-type (joins) vs per-concrete (UNIONs).' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Shared up, specific down',
      body: [
        `The modelling move is always the same: put <b>shared attributes up</b> in the supertype and <b>specific attributes down</b> in the subtypes, linked by an is-a relationship. The physical question — one table, a table per type, or a table per concrete class — is a separate choice made per workload.`,
        `Reach for the hierarchy whenever entities share a solid common core but diverge in the details: payment methods, account types, product categories, user roles. Model the commonality once, specialise where it matters, and pick the mapping that fits how the data is read and constrained.`,
      ],
      callout: { kind: 'insight', text: 'Shared attributes up, specific attributes down — then map to single-table, table-per-type, or table-per-concrete by workload.' },
      aside: [
        { kind: 'practice', text: `The three physical choices line up one-to-one with named strategies: single-table (<code>SINGLE_TABLE</code>, Rails STI) for fast reads, class-table (<code>JOINED</code>) for density and constraints, concrete-table (<code>TABLE_PER_CLASS</code>) for independent per-type queries. Pick by what you do most, not by default.` },
        { kind: 'tryit', text: `Decide from your dominant query: if it is "read one whole instance fast," lean single-table; if it is "enforce that each type has its required fields," lean class-table (<code>JOINED</code>); if it is "query one type alone, never all together," concrete-table fits. Write down which query dominates before choosing.` },
      ],
      metrics: { entities: 3, attributes: 6, tables: 3, relations: 2 },
      scene: { view: 'recap', note: 'The hierarchy, with the two main mappings checked off.' },
    },
  ],
};
