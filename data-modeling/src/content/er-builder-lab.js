/* content/er-builder-lab.js — the "ER Builder Lab" lesson, as DATA.
   Same shape as content/normalization-lab.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/er-builder-lab-scene.js. A STEPPED lab — one fixed snapshot per
   step — rendered through the shared course shell.

   One sentence of requirements for a small library is turned into an entity-
   relationship model, built up entity by entity: Member drops in, Book joins it,
   the borrow relationship is drawn with crow's-foot cardinality, the many-to-many
   resolves into an associative Loan entity, and the finished three-entity model
   is read back. */

export const erBuilderLesson = {
  id: 'er-builder-lab',
  title: 'ER Builder Lab',
  group: 'Interactive Labs',
  summary: 'Turn one sentence of library requirements into an entity-relationship model, built up entity by entity. Watch the borrow relationship resolve from a tangled many-to-many into a clean associative Loan entity.',
  minutes: 15,
  level: 'intermediate',
  metrics: ['entities', 'attributes', 'relations', 'cardinality'],
  legend: [],
  goals: [
    { text: 'Read the requirements and underline the nouns — the candidate entities', step: 0 },
    { text: 'Drop the first entity: Member, with its attributes and a primary key', step: 1 },
    { text: 'Add the Book entity — the second noun the sentence names', step: 2 },
    { text: 'Draw the borrow relationship and count both sides — it is many-to-many', step: 3 },
    { text: 'Resolve the M:N into an associative Loan entity carrying two foreign keys', step: 4 },
    { text: 'Query the model: books on loan per member, members with none included', step: 5 },
    { text: 'Read back the finished three-entity model — every link is now 1:N', step: 6 },
  ],

  check: {
    q: `A colleague suggests dropping <code>loan_id</code> and making <code>(member_id, book_id)</code> the primary key of <code>Loan</code>. What would break?`,
    answer: 2,
    options: [
      { text: `Nothing: the pair identifies each loan, so <code>loan_id</code> is redundant.`, why: `The pair identifies a member and a book, not a loan. Across the library’s lifetime the same pair can occur in many loans.` },
      { text: `The key columns could no longer be foreign keys to <code>Member</code> and <code>Book</code>.`, why: `A column can be both part of a composite key and a foreign key. Junction tables often do exactly that.` },
      { text: `The same member could not borrow the same book twice, since the pair would repeat.`, why: `Right. That is why the lab gives <code>Loan</code> its own key: each checkout is a separate event, even for the same member and book.` },
      { text: `Each book could only ever be loaned once, because <code>book_id</code> alone would have to be unique.`, why: `In a composite key only the pair must be unique. The same book could still be loaned to different members; it is the repeat by the same member that breaks.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Requirements',
      title: 'From a sentence to entities',
      body: [
        `Every ER model starts as prose. Ours is one line from the librarian: <em>"members borrow books; a loan links one member to one book, and records when it went out and when it is due."</em> The first job is to read it like a modeller — underline the <b>nouns</b>, because the nouns you will store facts about become your <span class="term">entities</span>.`,
        `Three nouns carry weight here: <code>member</code>, <code>book</code>, and <code>loan</code>. A member and a book are obvious <span class="term">things</span> the library tracks. A loan looks at first like an action — but it has its own facts (a checkout date, a due date), which is the tell that it, too, wants to be an entity. We will build all three, one card at a time.`,
      ],
      callout: { kind: 'tip', text: 'Nouns become entities, verbs become relationships, and the adjectives and dates clinging to a noun become its attributes. Underline the sentence before you draw a single box.' },
      metrics: { entities: 0, attributes: 0, relations: 0, cardinality: 0 },
      scene: { view: 'requirements', note: 'The requirements sentence, with member, book and loan underlined as candidate entities.' },
      task: {
        kind: 'sort', title: 'Underline the sentence',
        prompt: `<em>“Members borrow books; a loan links one member to one book, and records when it went out and when it is due.”</em> Sort each phrase into what it becomes in the model.`,
        buckets: ['Entity', 'Attribute', 'Relationship'],
        items: [
          { text: `member`, bucket: 0, why: `A thing the library keeps facts about (name, email), with its own identity.` },
          { text: `book`, bucket: 0, why: `Another thing with its own facts (title, author, ISBN) and identity.` },
          { text: `loan`, bucket: 0, why: `It sounds like an action, but it has its own facts (two dates), and that is the tell for an entity.` },
          { text: `borrow`, bucket: 2, why: `A verb connecting two nouns: members borrow books.` },
          { text: `links one member to one book`, bucket: 2, why: `It says how loan connects to member and to book, and counts one on each side.` },
          { text: `when it went out`, bucket: 1, why: `A fact describing one loan: <code>checkout_date</code>.` },
          { text: `when it is due`, bucket: 1, why: `Another fact of the loan: <code>due_date</code>.` },
        ],
        explain: `Nouns with their own facts become entities, verbs become relationships, and the details hanging off a noun become its attributes.`,
      },
    },
    { // 1 — PROBLEM / first entity
      chapter: 'problem', short: 'Member',
      title: 'Drop the first entity',
      body: [
        `Start with the clearest noun: <code>Member</code>. An entity is a box with a name and a set of <span class="term">attributes</span> — the facts we keep about each instance. A member has a <code>name</code>, an <code>email</code>, and a <code>joined</code> date. None of those is unique on its own, so we mint a <span class="term">primary key</span>, <code>member_id</code>, to give every member a stable identity.`,
        `The <b>key</b> is the load-bearing attribute: it is how a future relationship will point at this member, and how we tell two members with the same name apart. One box, four attributes, one of them the key — that is a complete entity. Already the prose is becoming structure the database can hold.`,
      ],
      callout: { kind: 'insight', text: 'An entity without a primary key is just a sticky note. The key is the handle every relationship will later grab to connect to this box.' },
      changes: ['+ entity Member', '+ attributes: name, email, joined', '+ PK member_id'],
      metrics: { entities: 1, attributes: 4, relations: 0, cardinality: 0 },
      scene: { view: 'member', note: 'The Member entity: member_id primary key plus name, email and joined attributes.' },
    },
    { // 2 — second entity
      chapter: 'technique', short: 'Book',
      title: 'Add the second entity',
      body: [
        `The second noun is <code>Book</code>, and it builds the same way: a box, its own attributes — <code>title</code>, <code>author</code>, <code>isbn</code> — and its own primary key <code>book_id</code>. The two entities sit side by side on the canvas, independent for now; nothing yet says a member has anything to do with a book.`,
        `Notice we resisted the urge to put a <code>borrowed_by</code> column on <code>Book</code> or a list of books on <code>Member</code>. Those shortcuts bake the relationship into an entity and break the moment a book is borrowed twice. The link between them is a first-class thing — we will draw it next, not smuggle it into a column.`,
      ],
      callout: { kind: 'tip', text: 'Resist cramming the relationship into an attribute. "One member, one book_id" collapses the instant reality needs many — model the link as a relationship, not a column.' },
      changes: ['+ entity Book', '+ attributes: title, author, isbn', '+ PK book_id'],
      metrics: { entities: 2, attributes: 8, relations: 0, cardinality: 0 },
      scene: { view: 'book', note: 'Two independent entities: Member and Book, each with its own primary key — not yet linked.' },
    },
    { // 3 — the relationship + cardinality
      chapter: 'technique', short: 'Relate',
      title: 'Draw the relationship, count both sides',
      body: [
        `Now the verb. <em>Members borrow books</em> — draw a connector between the boxes and label it <code>borrows</code>. But a relationship is only half-specified until you count <b>both sides</b>, and the counting is where the design decision lives. Over the library's lifetime, how many books can one member borrow? Many. And how many members can borrow a given book — across <em>all time</em>, not at once? Also many.`,
        `That makes <code>borrows</code> a <span class="term">many-to-many</span> relationship: <b>M:N</b>, a crow's-foot at each end. M:N relationships cannot be stored directly — there is no single side to hang a foreign key on, and no place to record the checkout date, which belongs to the <em>pairing</em>, not to the member or the book alone. The crow's-feet are a flag: this link is hiding an entity.`,
      ],
      callout: { kind: 'warn', text: 'A crow’s-foot at BOTH ends means many-to-many — and M:N cannot be physically stored as drawn. It is always a signal that a third entity is waiting to be named.' },
      changes: ['+ relationship borrows', '~ cardinality: Member M : N Book', '! M:N has nowhere to store the loan dates'],
      metrics: { entities: 2, attributes: 8, relations: 1, cardinality: 1 },
      scene: { view: 'relate', note: 'A borrows relationship with a crow’s-foot at each end — a many-to-many that cannot be stored as drawn.' },
      task: {
        kind: 'pick', title: 'Count both sides',
        prompt: `About the <code>borrows</code> relationship between Member and Book, which statements are true?`,
        options: [
          { text: `Over time, one member can borrow many books.`, ok: true, why: `Yes: the member side is “many books”.` },
          { text: `Over time, one book can be borrowed by many members.`, ok: true, why: `Yes: count across the library’s whole history, not at one instant.` },
          { text: `A book is out with at most one member at a time, so the relationship is 1:N.`, ok: false, why: `That is true at one moment, but the table must hold every loan ever made. Across time it is M:N.` },
          { text: `The checkout date belongs to the pairing, not to Member or to Book.`, ok: true, why: `It describes one particular borrowing, so it needs a home that is the pairing itself.` },
          { text: `A <code>borrowed_by</code> column on Book can record the relationship.`, ok: false, why: `It holds one member, so it forgets every earlier borrower and has no room for the dates.` },
          { text: `In a 1:N link, the foreign key goes on the “one” side.`, ok: false, why: `It goes on the “many” side: each child row points at its one parent.` },
        ],
        explain: `Counted over all time, both sides are “many”. M:N has no side for a foreign key and no place for the dates, which is why the next step turns it into an entity.`,
      },
    },
    { // 4 — resolve into associative entity
      chapter: 'technique', short: 'Resolve',
      title: 'Resolve into an associative entity',
      body: [
        `The fix is the third noun we spotted at the start: <code>Loan</code>. We promote the relationship to an <span class="term">associative entity</span> — a box that sits between Member and Book and <em>is</em> the pairing. It carries two <b>foreign keys</b>, <code>member_id</code> and <code>book_id</code>, plus its own key <code>loan_id</code> — the same member can borrow the same book twice, so the pair alone is not unique — and finally has a home for the facts the loan owns: <code>checkout_date</code> and <code>due_date</code>.`,
        `The single M:N connector splits into <b>two 1:N relationships</b>: one Member has many Loans, one Book has many Loans. Each crow's-foot now lands on <code>Loan</code>, the many side, exactly where a foreign key can live. One row of <code>Loan</code> is one checkout event — member 7 borrowed book 12 on the 3rd, due the 17th — and the same book can be loaned again next month as a brand-new row.`,
      ],
      callout: { kind: 'insight', text: 'Every M:N resolves into two 1:N links through a junction entity. The junction is also where attributes OF the relationship — dates, quantities, grades — finally have somewhere to live.' },
      changes: ['+ entity Loan (associative, PK loan_id)', '+ FK member_id → Member', '+ FK book_id → Book', '~ M:N becomes two 1:N links'],
      metrics: { entities: 3, attributes: 12, relations: 2, cardinality: 2 },
      scene: { view: 'resolve', note: 'Loan resolves the M:N: FK member_id and book_id, plus the loan dates, with two 1:N links.' },
      task: {
        kind: 'sort', title: 'Which box owns it?',
        prompt: `Place each attribute on the entity it describes.`,
        buckets: ['Member', 'Book', 'Loan'],
        items: [
          { text: `email`, bucket: 0, why: `A fact about the person, whatever they borrow.` },
          { text: `joined (date)`, bucket: 0, why: `When the person became a member: one value per member.` },
          { text: `isbn`, bucket: 1, why: `Identifies the book’s edition, independent of who borrows it.` },
          { text: `author`, bucket: 1, why: `A fact about the book.` },
          { text: `checkout_date`, bucket: 2, why: `Different every time the book goes out, so it belongs to one loan.` },
          { text: `due_date`, bucket: 2, why: `Set per checkout, so it is a loan fact.` },
          { text: `return_date (empty while the book is out)`, bucket: 2, why: `Recorded when this particular loan ends. The next step uses it.` },
        ],
        explain: `Ask “one value per what?”. Per person → Member, per title/edition → Book, per checkout → Loan. Attributes of the relationship live on the associative entity.`,
      },
    },
    { // 5 — QUERY IT
      chapter: 'tradeoff', short: 'Query it',
      title: 'Query the model: who has books out?',
      body: [
        `A model earns its keep when it answers questions. Give <code>Loan</code> one more attribute, <code>return_date</code>, left <b>NULL</b> while the book is out. “Which books are on loan?” is now <code>WHERE return_date IS NULL</code>, and because every checkout is its own row, Ada can borrow <em>Dune</em> twice (loans 1 and 2) without breaking anything.`,
        `The librarian asks: “how many books does each member have out, <b>including members with none</b>?” That is a <code>LEFT JOIN</code> from <code>member</code> to <code>loan</code>, so every member keeps a row. The <code>return_date IS NULL</code> test goes in the <b>ON</b> clause: it filters which loans join, not which members survive. Count <code>l.loan_id</code>, which is NULL when nothing matched.`,
        `Each slip has a visible symptom. Put the test in <code>WHERE</code> and Eve, whose only loan is returned, disappears. Count <code>*</code> and Dee, who never borrowed, shows 1. Use an inner join and both vanish.`,
      ],
      callout: { kind: 'tip', text: 'In a LEFT JOIN, conditions on the right-hand table go in ON. In WHERE they quietly turn the LEFT JOIN back into an inner join.' },
      changes: ['+ Loan.return_date (NULL = still out)', '+ query: member LEFT JOIN loan ON … AND return_date IS NULL', '! WHERE drops Eve · COUNT(*) gives Dee 1'],
      metrics: { entities: 3, attributes: 13, relations: 2, cardinality: 2 },
      aside: [
        { kind: 'interview', text: `“Count per parent, including parents with no children” is one of the most common SQL screen questions. Interviewers check three things: <code>LEFT JOIN</code> from the parent, filters on the child in <code>ON</code>, and <code>COUNT(child_column)</code> instead of <code>COUNT(*)</code>. Saying why each matters is what separates a strong answer.` },
      ],
      beats: [
        { say: 'Loan now records return_date. It stays NULL while the book is out: loans 2, 3, 4 and 6.', show: ['loan'], para: 0,
          fx: [{ sweep: ['#l2', '#l3', '#l4', '#l6'] }, { pulse: ['#l2', '#l3', '#l4', '#l6'], at: 1200 }] },
        { say: 'Ada borrowed Dune twice: loans 1 and 2, same pair, two rows. Only loan 2 is still out.', show: ['loan'], para: 0,
          fx: [{ pulse: ['#l1', '#l2'] }, { ghost: '#l1', at: 800 }] },
        { say: 'LEFT JOIN keeps every member. The return_date test sits in ON, so it filters loans, not members.', show: ['on-loan query', 'member'], para: 1,
          fx: [{ pulse: 'on-loan query.LEFT JOIN loan l' }, { pulse: 'on-loan query.AND l.return_date IS NULL', at: 500 }, { fly: ['#l4', '#m-ben'], kind: 'read', label: '1', at: 900 }] },
        { say: 'Dee never borrowed and Eve returned her only book: both keep a row, with 0.', show: ['member', 'loan'], para: 1,
          fx: [{ pulse: ['#m-dee', '#m-eve'] }, { tag: ['#m-dee', 'no loans'], tone: 'good', at: 600 }, { tag: ['#m-eve', 'all returned'], tone: 'good', at: 900 }] },
        { say: 'Move the test to WHERE and Eve vanishes; count * and Dee shows 1.', show: ['WHERE: Eve vanishes', 'COUNT(*): Dee shows 1'], para: 2,
          fx: [{ cross: 'WHERE: Eve vanishes' }, { cross: 'COUNT(*): Dee shows 1', at: 600 }] },
      ],
      scene: { view: 'query', note: 'member LEFT JOIN loan, with the return_date test in ON: every member keeps a row, Dee and Eve with 0.' },
      task: {
        kind: 'sql', title: 'Books out per member',
        prompt: `The model is now three tables: <code>member</code>, <code>book</code>, <code>loan</code> (<code>return_date</code> is NULL while the book is out). For <b>every</b> member, count the books they currently have out. Columns <code>name</code>, <code>on_loan</code>; members with nothing out show 0; order by <code>name</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE member (member_id INTEGER PRIMARY KEY, name TEXT, email TEXT, joined TEXT);
CREATE TABLE book (book_id INTEGER PRIMARY KEY, title TEXT, author TEXT, isbn TEXT);
CREATE TABLE loan (loan_id INTEGER PRIMARY KEY, member_id INT REFERENCES member, book_id INT REFERENCES book, checkout_date TEXT, due_date TEXT, return_date TEXT);
INSERT INTO member VALUES (1,'Ada','ada@lib.org','2025-09-01'),(2,'Ben','ben@lib.org','2025-11-12'),(3,'Cy','cy@lib.org','2026-01-08'),(4,'Dee','dee@lib.org','2026-03-20'),(5,'Eve','eve@lib.org','2024-06-30');
INSERT INTO book VALUES (10,'Dune','Frank Herbert','9780441013593'),(11,'Emma','Jane Austen','9780141439587'),(12,'Ulysses','James Joyce','9780199535675'),(13,'Beloved','Toni Morrison','9781400033416'),(14,'Kindred','Octavia E. Butler','9780807083697');
INSERT INTO loan VALUES
(1,1,10,'2026-03-01','2026-03-15','2026-03-10'),
(2,1,10,'2026-03-20','2026-04-03',NULL),
(3,1,11,'2026-03-22','2026-04-05',NULL),
(4,2,12,'2026-03-05','2026-03-19',NULL),
(5,3,13,'2026-03-02','2026-03-16','2026-03-14'),
(6,3,14,'2026-03-25','2026-04-08',NULL),
(7,5,11,'2026-02-01','2026-02-15','2026-02-12');`,
        tables: ['member', 'book', 'loan'],
        starter: `SELECT m.name, COUNT(*) AS on_loan
FROM member m
LEFT JOIN loan l ON l.member_id = m.member_id
WHERE l.return_date IS NULL
GROUP BY m.member_id, m.name
ORDER BY m.name;`,
        solution: `SELECT m.name, COUNT(l.loan_id) AS on_loan
FROM member m
LEFT JOIN loan l
  ON l.member_id = m.member_id
 AND l.return_date IS NULL
GROUP BY m.member_id, m.name
ORDER BY m.name;`,
        ordered: true,
        hints: [
          `The starter has no row for Eve: her only loan was returned, and <code>WHERE</code> throws the whole row away. Move the test into the <code>ON</code> clause.`,
          `Dee has never borrowed, but <code>COUNT(*)</code> counts her NULL-filled row as 1. Count a column from <code>loan</code>.`,
          `<code>LEFT JOIN loan l ON l.member_id = m.member_id AND l.return_date IS NULL</code>, then <code>COUNT(l.loan_id)</code>.`,
        ],
        explain: `Ada 2, Ben 1, Cy 1, Dee 0, Eve 0. The filter in <code>WHERE</code> drops Eve; <code>COUNT(*)</code> gives Dee 1; an inner join loses both. Ada’s returned loan of Dune does not count, but her second loan of the same book does: two loans, one pair.`,
      },
    },
    { // 6 — RECAP
      chapter: 'recap', short: 'The model',
      title: 'Read back the finished model',
      body: [
        `Three entities, two clean relationships, and not a single many-to-many left on the canvas. <code>Member</code> and <code>Book</code> are the real-world things; <code>Loan</code> is the event that joins them, keyed by its own identity and pointing at both parents through foreign keys. Read it back against the sentence and every clause has a home: who borrowed (member_id), what (book_id), and when (the checkout, due and return dates).`,
        `This is the whole ER workflow in miniature: nouns to entities, attributes and keys onto each box, verbs to relationships, count both sides, and resolve every M:N into a junction before it reaches a database. The result is a model that is both faithful to the requirements and directly implementable — each box becomes a table, each 1:N becomes a foreign key, with nothing left to untangle.`,
      ],
      callout: { kind: 'insight', text: 'A finished ER model has no bare M:N links: things are entities, events are junctions, and every relationship is counted on both sides so the keys fall out on their own.' },
      metrics: { entities: 3, attributes: 13, relations: 2, cardinality: 2 },
      scene: { view: 'recap', note: 'The finished three-entity model: Member and Book joined through the Loan associative entity.' },
    },
  ],
};
