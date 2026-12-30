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
  minutes: 10,
  level: 'intermediate',
  metrics: ['entities', 'attributes', 'relations', 'cardinality'],
  legend: [],
  goals: [
    { text: 'Read the requirements and underline the nouns — the candidate entities', step: 0 },
    { text: 'Drop the first entity: Member, with its attributes and a primary key', step: 1 },
    { text: 'Add the Book entity — the second noun the sentence names', step: 2 },
    { text: 'Draw the borrow relationship and count both sides — it is many-to-many', step: 3 },
    { text: 'Resolve the M:N into an associative Loan entity carrying two foreign keys', step: 4 },
    { text: 'Read back the finished three-entity model — every link is now 1:N', step: 5 },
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
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The model',
      title: 'Read back the finished model',
      body: [
        `Three entities, two clean relationships, and not a single many-to-many left on the canvas. <code>Member</code> and <code>Book</code> are the real-world things; <code>Loan</code> is the event that joins them, keyed by its own identity and pointing at both parents through foreign keys. Read it back against the sentence and every clause has a home: who borrowed (member_id), what (book_id), and when (the dates).`,
        `This is the whole ER workflow in miniature: nouns to entities, attributes and keys onto each box, verbs to relationships, count both sides, and resolve every M:N into a junction before it reaches a database. The result is a model that is both faithful to the requirements and directly implementable — each box becomes a table, each 1:N becomes a foreign key, with nothing left to untangle.`,
      ],
      callout: { kind: 'insight', text: 'A finished ER model has no bare M:N links: things are entities, events are junctions, and every relationship is counted on both sides so the keys fall out on their own.' },
      metrics: { entities: 3, attributes: 12, relations: 2, cardinality: 2 },
      scene: { view: 'recap', note: 'The finished three-entity model: Member and Book joined through the Loan associative entity.' },
    },
  ],
};
