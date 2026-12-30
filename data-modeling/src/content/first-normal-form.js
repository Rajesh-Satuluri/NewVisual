/* content/first-normal-form.js — "First Normal Form (1NF)", as DATA.
   Each step is { chapter, short, title, body[], callout, changes?, metrics,
   scene }. `scene` is a view-snapshot consumed by db/first-normal-form-scene.js.

   The first rung of the normalization ladder: atomic values (one value per cell)
   and no repeating groups, with a key on every row. The hero move is the
   decomposition of a multi-valued cell into its own child table joined 1:N. */

export const firstNormalFormLesson = {
  id: 'first-normal-form',
  title: 'First Normal Form (1NF)',
  group: 'ER & Relational Design',
  summary: '1NF requires atomic values and no repeating groups: exactly one value per cell, no comma-packed lists or phone1/phone2/phone3 columns, and a key on every row. It is the floor the relational model stands on.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['normalForm', 'redundancy', 'anomalies', 'columns'],
  legend: [],
  goals: [
    { text: 'An un-normalized table packs many values into one cell', step: 0 },
    { text: 'You cannot query, constrain or index inside a cell', step: 1 },
    { text: '1NF demands exactly one atomic value per cell', step: 2 },
    { text: 'Repeating groups split out into their own rows', step: 3 },
    { text: '1NF is necessary but not sufficient', step: 4 },
    { text: 'Atomic cells and a key per row are the floor', step: 5 },
  ],

  check: {
    q: `To fix a comma-separated <code>phones</code> column, a developer replaces it with <code>phone1</code>, <code>phone2</code> and <code>phone3</code>. Is the table now in 1NF?`,
    answer: 1,
    options: [
      { text: `Yes: each cell now holds one atomic value, which is all that 1NF asks for.`, why: `Atomic cells are only half of 1NF. It also forbids repeating groups, and numbered columns are one.` },
      { text: `No: the cells are atomic, but phone1–3 is a repeating group; phones belong in a child table.`, why: `Right. A repeating group is a list turned sideways. One row per phone, keyed back to the customer, removes the cap and lets you query “any phone” directly.` },
      { text: `No: 1NF also forbids redundancy, and three phone columns are still redundant.`, why: `1NF says nothing about redundancy; a 1NF table can still repeat facts badly. Removing redundancy is the job of 2NF and 3NF.` },
      { text: `Yes, provided each of the three phone columns gets its own index.`, why: `Indexes are a physical choice and do not change a table’s normal form. The repeating group is still there.` },
    ],
  },

  steps: [
    { // 0 — UNF
      chapter: 'setup', short: 'Un-normalized',
      title: 'Many values in one cell',
      body: [
        `Here is a <code>Customer</code> table a beginner writes without thinking twice. Each customer has a <code>phones</code> column, and because people have more than one phone, the column holds a list: <code>"555-1, 555-2, 555-3"</code>. It looks compact and it reads fine to a human. It is also <span class="term">un-normalized</span> — it breaks the very first rule of the relational model.`,
        `The problem is the one tinted cell. A relational column is supposed to hold a single value drawn from a domain; this one holds a comma-packed <em>list</em>. The same mistake wears a second costume — repeating columns like <code>phone1, phone2, phone3</code> — but it is the same disease: more than one fact crammed into a place meant for one.`,
      ],
      callout: { kind: 'warn', text: 'A cell holding "555-1, 555-2, 555-3" is a tiny spreadsheet inside your database. The engine sees one opaque string, not three phones.' },
      aside: [
        { kind: 'practice', text: `Postgres does offer native <code>text[]</code> array columns and <code>jsonb</code>, so <code>phones text[]</code> is legal and occasionally pragmatic — but it's a deliberate denormalization, not 1NF. You trade away per-phone constraints and clean joins to get it.` },
        { kind: 'gotcha', text: `The comma-list hides worse bugs than it looks: a phone number that itself contains a comma, or a stray space after a delimiter, silently breaks every parse. The engine can't validate what it stores as one opaque <code>TEXT</code> value.` },
      ],
      metrics: { normalForm: 'UNF', redundancy: 60, anomalies: 3, columns: 4 },
      beats: [
        { say: 'Customer starts out ordinary: an id, a name, an email.', show: ['Customer'], para: 0, fx: [{ sweep: ['Customer.customer_id', 'Customer.name', 'Customer.email'] }] },
        { say: 'Then comes phones. One cell holds "555-1, 555-2, 555-3".', show: ['Customer.phones', 'repeating group — many values in one cell'], para: 0, fx: [{ pulse: 'Customer.phones', tone: 'bad' }, { tag: ['Customer.phones', '3 values'], tone: 'bad' }] },
        { say: 'A column should hold one value from a domain. The engine sees one opaque string here, not three phones.', show: ['Customer.phones', 'The phones cell'], para: 1, fx: [{ tag: ['Customer.phones', 'one string'], tone: 'warn' }] },
        { say: 'phone1, phone2, phone3 would be the same mistake in a second costume: many facts where one belongs.', show: ['repeating group — many values in one cell'], para: 1, fx: [{ pulse: 'repeating group — many values in one cell', tone: 'bad' }] },
      ],
      scene: { view: 'unf', note: 'A Customer table whose phones cell holds a comma-packed list — un-normalized.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Why it hurts',
      title: 'You cannot query inside a cell',
      body: [
        `The cost is not theoretical — it lands the moment you write a query. "Which customers have phone <code>555-2</code>?" cannot be a clean <code>WHERE phones = '555-2'</code>, because the cell is the string <code>"555-1, 555-2, 555-3"</code>, not the value <code>555-2</code>. You fall back to fragile <code>LIKE '%555-2%'</code> matching that also catches <code>555-20</code> and cannot use an index.`,
        `Everything the database is good at stops working on that column. You cannot put a <b>UNIQUE</b> or <b>NOT NULL</b> constraint on an individual phone, you cannot <b>index</b> it for fast lookup, you cannot <b>join</b> on it, and you cannot count phones without parsing strings in application code. The list has smuggled a second data model inside a cell, and the engine refuses to help you manage it.`,
      ],
      callout: { kind: 'warn', text: 'No index, no constraint, no clean join, no aggregate. A multi-valued cell opts that column out of everything a relational engine does well.' },
      aside: [
        { kind: 'practice', text: `Even Postgres array operators (<code>'555-2' = ANY(phones)</code>) can't use an ordinary B-tree index on the array — you'd need a <code>GIN</code> index, and you still can't put a <code>UNIQUE</code> on a single element. The relational tooling genuinely stops at the cell boundary.` },
        { kind: 'gotcha', text: `<code>LIKE '%555-2%'</code> is wrong twice over: it matches <code>555-20</code> and <code>1555-2</code>, and its leading wildcard forbids index use, forcing a full table scan. "It mostly worked in testing" is how this ships to production.` },
      ],
      metrics: { normalForm: 'UNF', redundancy: 60, anomalies: 3, columns: 4 },
      beats: [
        { say: 'Ask for customers with phone 555-2. The cell is the whole list, so an exact match never hits.', show: ['Customer.phones', 'no filter', "WHERE phone = '555-2'"], para: 0, fx: [{ fly: ["WHERE phone = '555-2'", 'Customer.phones'], kind: 'bad', label: '555-2' }, { tag: ['Customer.phones', "LIKE '%555-2%'"], tone: 'warn', at: 900 }] },
        { say: 'UNIQUE and NOT NULL cannot reach one phone inside the string.', show: ['Customer.phones', 'no constrain', 'UNIQUE / NOT NULL'], para: 1, fx: [{ fly: ['UNIQUE / NOT NULL', 'Customer.phones'], kind: 'bad' }, { pulse: 'no constrain', tone: 'bad', at: 800 }] },
        { say: 'No index either: there is no single phone value to look up fast.', show: ['Customer.phones', 'no index', 'fast lookup'], para: 1, fx: [{ fly: ['fast lookup', 'Customer.phones'], kind: 'bad' }, { pulse: 'no index', tone: 'bad', at: 800 }] },
        { say: 'And no join on a single phone. The column has opted out of everything the engine does well.', show: ['Customer', 'no join', 'on a single phone'], para: 1, fx: [{ fly: ['on a single phone', 'Customer.phones'], kind: 'bad' }, { pulse: 'no join', tone: 'bad', at: 800 }, { tint: ['Customer', 'rose'], at: 1000 }] },
      ],
      scene: { view: 'problem', note: 'You cannot filter, constrain or index a value buried inside a comma-list.' },
    },
    { // 2 — ATOMIC
      chapter: 'technique', short: 'Atomic',
      title: 'One value per cell',
      body: [
        `The first half of the fix is <span class="term">atomicity</span>: every cell holds exactly one value, indivisible for the purposes of the model. The obvious first attempt is to break the list into separate columns — <code>phone1</code>, <code>phone2</code>, <code>phone3</code>. Each cell is now atomic, and you can at last constrain and index a single phone.`,
        `But look closely: this only solves half the problem. The three columns are a <span class="term">repeating group</span> — the same kind of thing, numbered. What happens when a customer has a fourth phone? You cannot query "any phone" without naming all three columns, and most rows leave <code>phone3</code> null. Atomic values are necessary, but numbered-column repetition is the <em>other</em> thing 1NF forbids.`,
      ],
      callout: { kind: 'tip', text: 'phone1/phone2/phone3 makes each cell atomic but bakes a fixed limit into the schema. A repeating group is a list turned sideways.' },
      aside: [
        { kind: 'practice', text: `The same pattern shows up in real schemas as <code>address_line1/line2</code> or <code>email_home/email_work</code> — occasionally justified when the slots are genuinely distinct roles, but a plain numbered sequence (<code>1/2/3</code>) is almost always a repeating group in disguise.` },
        { kind: 'gotcha', text: `"Just add <code>phone4</code> when we need it" means an <code>ALTER TABLE</code>, a schema migration, and every query that unions the phone columns rewritten. A fixed column count turns an ordinary data change into a code-and-schema change.` },
      ],
      changes: ['~ split the list into atomic values', '! phone1 · phone2 · phone3 is a repeating group'],
      metrics: { normalForm: 'UNF', redundancy: 45, anomalies: 2, columns: 6 },
      beats: [
        { say: 'First attempt: break the list into separate columns phone1, phone2, phone3.', show: ['Customer.phone1', 'Customer.phone2', 'Customer.phone3'], para: 0, fx: [{ sweep: ['Customer.phone1', 'Customer.phone2', 'Customer.phone3'] }] },
        { say: 'Each cell now holds one value, so a single phone can be constrained and indexed.', show: ['Customer.phone1'], para: 0, fx: [{ tag: ['Customer.phone1', 'atomic'], tone: 'good' }] },
        { say: 'But most rows leave phone3 empty.', show: ['Customer.phone3'], para: 1, fx: [{ tag: ['Customer.phone3', 'NULL'], tone: 'warn' }] },
        { say: 'And a fourth phone has no column to go to.', show: ['a 4th phone? no column', 'Customer.phone3'], para: 1, fx: [{ fly: ['a 4th phone? no column', 'Customer.phone3'], kind: 'bad', label: '4th' }, { pulse: 'a 4th phone? no column', tone: 'bad', at: 900 }] },
        { say: 'Numbered columns are a repeating group, a list turned sideways. 1NF forbids that too.', show: ['Customer', 'atomic — but still a repeating group'], para: 1, fx: [{ pulse: 'atomic — but still a repeating group', tone: 'bad' }, { tint: ['Customer', 'amber'] }] },
      ],
      scene: { view: 'atomic', note: 'Atomic values at last — but phone1/phone2/phone3 is still a repeating group.' },
    },
    { // 3 — 1NF
      chapter: 'technique', short: 'No repeating groups',
      title: 'Split repeating groups into rows',
      body: [
        `The real fix turns the repeating group <em>sideways</em>: a list across columns becomes rows in a child table. We keep <code>customers(customer_id, name, email)</code> clean, and move phones into their own <code>phones</code> table — one row per phone, each carrying a <span class="term">foreign key</span> back to its customer. A customer with four phones is simply four rows; a customer with none is zero rows.`,
        `This is the shape of every normalization step you will ever make: a <span class="term">decomposition</span> that splits one table into two joined by a key. The relationship is <b>1:N</b> — one customer, many phones — carried by <code>phones.customer_id → customers.customer_id</code>. Now each phone is a first-class value you can constrain, index, join and count, and the schema no longer caps how many a customer may have.`,
      ],
      callout: { kind: 'insight', text: 'Repeating group → child table. One customer, many phone rows, joined by a foreign key: the canonical decomposition the whole ladder repeats.' },
      aside: [
        { kind: 'tryit', text: `The whole fix is a short decomposition: <code>CREATE TABLE phones (phone_id BIGSERIAL PRIMARY KEY, customer_id BIGINT REFERENCES customers, phone TEXT NOT NULL);</code> — now <code>SELECT customer_id FROM phones WHERE phone = '555-2'</code> is an indexable equality, not a fragile <code>LIKE</code>.` },
        { kind: 'gotcha', text: `Decomposition isn't free: the single-table read now needs a join, and "show each customer with their phones" returns one row per phone, so the application must group them. 1NF trades a string-parse problem for a join-and-group one — worth it, but still a trade.` },
      ],
      changes: ['+ phones table (phone_id, customer_id, phone)', '+ FK phones.customer_id → customers.customer_id', '~ 1:N relationship'],
      metrics: { normalForm: '1NF', redundancy: 10, anomalies: 0, columns: 6 },
      beats: [
        { say: 'customers keeps only its own facts: id, name, email.', show: ['customers'], para: 0, fx: [{ sweep: ['customers.customer_id', 'customers.name', 'customers.email'] }] },
        { say: 'Phones move into their own table, one row per phone.', show: ['phones'], para: 0, fx: [{ grow: 'phones' }, { sweep: ['phones.phone_id', 'phones.customer_id', 'phones.phone'], at: 500 }] },
        { say: 'Each phone row carries customer_id, a foreign key back to its customer.', show: ['phones.customer_id', 'customers.customer_id'], para: 1, fx: [{ fly: ['phones.customer_id', 'customers.customer_id'], kind: 'read', label: 'FK' }] },
        { say: 'One customer, many phones: 1:N. Four phones are four rows, and no phones is zero rows.', show: ['customers', 'phones', '1 : N'], para: 1, fx: [{ pulse: '1 : N' }, { tint: ['phones', 'green'], at: 500 }] },
        { say: 'This split-and-link move is the decomposition every later normal form repeats.', show: ['repeating group → child table', 'customers', 'phones'], para: 1, fx: [{ pulse: 'repeating group → child table', tone: 'good' }] },
      ],
      scene: { view: '1nf', note: 'customers 1:N phones — the repeating group split out into its own table and joined by a foreign key.' },
    },
    { // 4 — FLOOR
      chapter: 'tradeoff', short: 'The floor',
      title: '1NF is necessary, not sufficient',
      body: [
        `It is tempting to declare victory — but 1NF is only the <em>floor</em>. It guarantees atomic cells and a key on every row, which is what lets the relational operators work at all. It says nothing about <span class="term">redundancy</span>: a table can be perfectly in 1NF and still duplicate facts in every row, still suffer update, insert and delete anomalies.`,
        `A classic 1NF-but-rotten table repeats a customer's name and email on every one of their order rows. Atomic? Yes. Keyed? Yes. Redundant? Badly. That gap is exactly why the ladder keeps climbing: <b>2NF</b> removes dependencies on part of a key, <b>3NF</b> removes dependencies through a non-key. 1NF gets you a lawful relational table; the higher forms make it a <em>well-behaved</em> one.`,
      ],
      callout: { kind: 'tip', text: '1NF makes a table legal, not good. Atomic and keyed is the entry fee — redundancy and anomalies are what 2NF and 3NF go after next.' },
      aside: [
        { kind: 'practice', text: `A table can sit squarely in 1NF and still be a mess: a wide <code>orders</code> table repeating <code>customer_name</code> and <code>customer_email</code> on every row is atomic and keyed yet drowning in redundancy — exactly the 2NF/3NF target. 1NF is necessary, not the finish line.` },
        { kind: 'gotcha', text: `Don't over-correct either: splitting <em>every</em> column into its own table to feel "more normal" just manufactures joins. 1NF asks only for atomic cells and no repeating groups — not maximal fragmentation.` },
      ],
      metrics: { normalForm: '1NF', redundancy: 10, anomalies: 0, columns: 6 },
      beats: [
        { say: 'customers and phones now meet 1NF: atomic cells and a key on every row.', show: ['customers', 'phones', '1NF ✓ atomic + keyed'], para: 0, fx: [{ pulse: '1NF ✓ atomic + keyed', tone: 'good' }] },
        { say: 'But that is only the floor. 1NF says nothing about redundancy.', show: ['1NF — the floor', '1NF ✓ atomic + keyed'], para: 0, fx: [{ pulse: '1NF — the floor', tone: 'warn' }] },
        { say: 'Climb one rung: 2NF removes dependencies on part of a key.', show: ['1NF ✓ atomic + keyed', '2NF · no partial dep'], para: 1, fx: [{ fly: ['1NF ✓ atomic + keyed', '2NF · no partial dep'], kind: 'read' }, { pulse: '2NF · no partial dep', at: 800 }] },
        { say: 'Then 3NF removes dependencies through a non-key column.', show: ['2NF · no partial dep', '3NF · no transitive dep'], para: 1, fx: [{ fly: ['2NF · no partial dep', '3NF · no transitive dep'], kind: 'read' }, { pulse: '3NF · no transitive dep', at: 800 }] },
      ],
      scene: { view: 'floor', note: '1NF is the entry rung: atomic and keyed, but redundancy can still remain for the higher forms.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Atomic cells, a key per row',
      body: [
        `First normal form is two demands and nothing more: every cell holds exactly <b>one atomic value</b>, and there are <b>no repeating groups</b> — no comma-lists, no <code>phone1/phone2/phone3</code>. Meeting both usually means <span class="term">decomposing</span> a multi-valued attribute into a child table joined back by a foreign key, which is why 1NF is where you first meet the split-and-link move.`,
        `Get 1NF right and every value in the database is addressable: you can filter it, constrain it, index it, join on it and count it. That is the solid floor the rest of normalization is built on. The next rung, <b>2NF</b>, takes the keyed-and-atomic table and starts hunting the redundancy that 1NF leaves untouched.`,
      ],
      callout: { kind: 'insight', text: 'One value per cell, no repeating groups, a key on every row — the floor that makes a table a proper relation.' },
      aside: [
        { kind: 'practice', text: `The decomposition you learn here — repeating group into a child table on a foreign key — is literally the same move 2NF and 3NF repeat against different dependencies. 1NF is where you first meet split-and-link, and the ladder is that one move applied again and again.` },
        { kind: 'tryit', text: `Audit a real table for 1NF with two questions: does any cell hold a list or delimited string, and is there a <code>col1/col2/col3</code> family? Either one is a repeating group — run <code>\\d</code> on the table in <code>psql</code> and scan the column list for the pattern.` },
      ],
      metrics: { normalForm: '1NF', redundancy: 10, anomalies: 0, columns: 6 },
      beats: [
        { say: 'Atomic cells: every phone is its own value in its own row.', show: ['atomic cells', 'phones.phone'], para: 0, fx: [{ pulse: 'phones.phone' }, { pulse: 'atomic cells', tone: 'good', at: 400 }] },
        { say: 'No repeating groups: a list of phones became rows linked by a foreign key.', show: ['no repeating groups', 'phones.customer_id', 'customers.customer_id'], para: 0, fx: [{ fly: ['phones.customer_id', 'customers.customer_id'], kind: 'read', label: 'FK' }, { pulse: 'no repeating groups', tone: 'good', at: 800 }] },
        { say: 'A key per row: customer_id for customers, phone_id for phones.', show: ['a key per row', 'customers.customer_id', 'phones.phone_id'], para: 0, fx: [{ sweep: ['customers.customer_id', 'phones.phone_id'] }, { pulse: 'a key per row', tone: 'good', at: 700 }] },
        { say: 'Every value can now be filtered, constrained, indexed and joined. Next, 2NF goes after redundancy.', show: [], para: 1, fx: [{ sweep: ['atomic cells', 'no repeating groups', 'a key per row'] }] },
      ],
      scene: { view: 'recap', note: 'customers 1:N phones — atomic cells and a key per row, the 1NF floor.' },
    },
  ],
};
