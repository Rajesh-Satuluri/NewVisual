/* content/modeling-notations.js — the "Modeling Notations" lesson, as DATA.
   Same shape as the other Data Modeling lessons: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/modeling-notations-scene.js and rendered through the shared
   course shell. One Customer–Order model, drawn three ways. */

export const modelingNotationsLesson = {
  id: 'modeling-notations',
  title: 'Modeling Notations',
  group: 'Modeling Foundations',
  summary: 'The same Customer–Order model drawn in different notations — Chen, crow’s-foot (IE) and UML class — and how to read each. The notation is the pen; the entities, relationships and cardinality are the drawing.',
  minutes: 8,
  level: 'beginner',
  metrics: ['entities', 'relations', 'attributes', 'fks'],
  legend: [],
  goals: [
    { text: 'A model is an idea; a notation is only how you draw it', step: 0 },
    { text: 'Chen notation uses boxes, diamonds and ovals', step: 1 },
    { text: 'Crow’s-foot (IE) notation uses tables with cardinality feet', step: 2 },
    { text: 'UML class notation uses classes with multiplicities', step: 3 },
    { text: 'Each notation fits a different audience', step: 4 },
    { text: 'Entities, relationships and cardinality are the substance', step: 5 },
  ],

  check: {
    q: `On a crow’s-foot diagram, the Order end of Customer–Order shows a circle and a crow’s foot. A colleague redraws it in UML with <code>1..*</code> on the Order end. What went wrong?`,
    answer: 3,
    options: [
      { text: `Nothing: a circle plus a foot and 1..* both simply mean “many”.`, why: `Both do have “many” as the maximum, but they differ on the minimum, which is the part the colleague changed.` },
      { text: `The circle means “one”, so the UML end should read 1, not 1..*.`, why: `In crow’s-foot a bar means one; a circle means zero. The foot still marks the maximum as many.` },
      { text: `The circle marks the maximum, so the UML end should read 0..1.`, why: `The outer mark, the foot, is the maximum (many); the inner mark, the circle, is the minimum.` },
      { text: `The circle is a minimum of zero, so the end is 0..*; 1..* makes orders mandatory.`, why: `Right. Each crow’s-foot end carries two facts, and the circle is the optional minimum. UML packs both into one label, and translating carelessly drops the zero.` },
    ],
  },

  steps: [
    { // 0 — WHY NOTATIONS
      chapter: 'setup', short: 'Why notations',
      title: 'A model is an idea; notation is how you draw it',
      body: [
        `A <span class="term">data model</span> is an idea: a <code>Customer</code> places many <code>Order</code>s, each order belongs to exactly one customer. That idea is independent of how you sketch it. A <span class="term">notation</span> is just the visual language — the shapes and marks — you use to put the idea on a page.`,
        `The same model can be drawn in several notations, and they all say the same thing. In this lesson we take one tiny model — Customer and Order — and redraw it in three common languages: <b>Chen</b>, <b>crow’s-foot</b> and <b>UML class</b>. Learn to read all three and you can read almost any diagram you will meet.`,
      ],
      callout: { kind: 'insight', text: 'Pick the notation for your reader, not for yourself. The underlying entities and relationships never change — only the marks you draw them with.' },
      aside: [
        { kind: 'practice', text: `One model survives the tool: a crow's-foot diagram in dbdiagram.io, a Chen sketch on a whiteboard and a UML class diagram in a repo can all describe the identical <code>Customer</code> 1:N <code>Order</code>. Mermaid even renders ER diagrams from plain text.` },
        { kind: 'gotcha', text: `Don't assume a diagram's notation — a splayed line end means "many" in crow's-foot but nothing in Chen (which writes <code>N</code> on the edge). Read the legend first; mis-reading cardinality inverts the whole relationship.` },
      ],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'overview', note: 'One model — Customer places Order — before we choose a pen.' },
    },
    { // 1 — CHEN
      chapter: 'technique', short: 'Chen',
      title: 'Chen notation',
      body: [
        `<span class="term">Chen notation</span>, the original ER notation, draws each piece as a distinct shape. <b>Entities are rectangles</b>, <b>relationships are diamonds</b>, and <b>attributes are ovals</b> hung off their owner. Cardinality is written as a number on the edge — <code>1</code> on the customer side, <code>N</code> on the order side.`,
        `Our canvas uses flat cards, so here we <em>approximate</em> Chen: two plain entity boxes with a diamond-shaped <code>places</code> chip between them standing in for the relationship, and <code>1</code> / <code>N</code> on the connecting edges. It is wordy for real databases, but its explicit shapes make it the clearest notation for <b>teaching</b> what each part of a model is.`,
      ],
      callout: { kind: 'tip', text: 'Read a Chen diagram shape by shape: box = entity, diamond = relationship, oval = attribute, number on the line = cardinality.' },
      aside: [
        { kind: 'practice', text: `Chen, from Peter Chen's 1976 paper "The Entity-Relationship Model", is the notation most textbooks teach because every element is its own shape — rectangle, diamond, oval. Verbose on paper, but unambiguous about <em>what each part is</em>.` },
        { kind: 'gotcha', text: `Chen gets unwieldy fast: every attribute is a separate oval, so a real table with 20 columns becomes 20 ovals around one box. That's why production tools dropped it for crow's-foot, which lists columns inside the entity.` },
      ],
      changes: ['Customer □ places ◇ Order □', '1 on the customer edge, N on the order edge'],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'chen', note: 'Chen: rectangles for entities, a diamond for the relationship, 1 and N on the edges.' },
    },
    { // 2 — CROW'S-FOOT
      chapter: 'technique', short: 'Crow’s-foot',
      title: 'Crow’s-foot (IE) notation',
      body: [
        `<span class="term">Crow’s-foot notation</span> — also called Information Engineering (IE) — draws each entity as a <b>table listing its columns</b>, with the primary key marked and foreign keys shown as columns. Cardinality lives at the <em>ends</em> of the line: a single bar means “one”, a splayed <b>crow’s foot</b> means “many”.`,
        `This is the notation <b>this course uses</b>. Here Customer joins to Order with a single bar on the customer end and a crow’s foot on the order end — a clean <code>1:N</code>. Because it shows columns and keys directly, it maps almost one-to-one onto a relational schema, which is exactly why database people reach for it.`,
      ],
      callout: { kind: 'insight', text: 'Crow’s-foot reads at the line ends: bar = one, foot = many. The whole relationship’s cardinality is right there where the line meets each table.' },
      aside: [
        { kind: 'practice', text: `Crow's-foot (Information Engineering) is the default in database tools — erwin, dbdiagram.io, Mermaid's ER diagrams — precisely because an entity box lists its columns and keys, mapping almost directly to <code>CREATE TABLE</code>.` },
        { kind: 'gotcha', text: `Each line end carries two facts at once: the outer mark is the maximum, the inner mark the minimum. A bar plus a foot means "one or many" (at least one — mandatory), while a circle plus a foot means "zero or many" (optional). Reading only the foot and ignoring the inner bar or circle loses the minimum cardinality.` },
      ],
      changes: ['Customer |— tables with columns —< Order', 'bar = one · crow’s foot = many'],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'crowsfoot', note: 'Crow’s-foot: tables with columns, a 1:N foot joining Customer to Order.' },
    },
    { // 3 — UML
      chapter: 'technique', short: 'UML',
      title: 'UML class notation',
      body: [
        `<span class="term">UML class notation</span> comes from software design, where an entity is a <b>class</b>: a box with its attributes (and, in code, its methods). A relationship is a plain line, and cardinality is written as a <b>multiplicity</b> at each end — <code>1</code>, <code>0..*</code>, <code>1..*</code> — where <code>*</code> means “many”.`,
        `Drawn in UML, our model is a <code>Customer</code> class and an <code>Order</code> class joined by a line carrying <code>1</code> on the customer end and <code>0..*</code> on the order end: a customer has zero or more orders. UML is the natural choice when the model will live beside application code, because developers already think in classes.`,
      ],
      callout: { kind: 'tip', text: 'A UML multiplicity like 0..* packs both bounds into one label: minimum 0, maximum many. Crow’s-foot splits the same information across two marks.' },
      aside: [
        { kind: 'practice', text: `UML class diagrams come from the OMG UML standard and dominate where the model lives with code — a Java or C# team already sees entities as classes, so an ORM like Hibernate or Entity Framework maps class ⇄ table directly.` },
        { kind: 'gotcha', text: `UML multiplicity and crow's-foot don't line up one-to-one: UML <code>0..*</code> packs minimum and maximum into one label, while crow's-foot splits them across two marks at the line end. Translate carelessly and you drop the "zero" — the optionality.` },
      ],
      changes: ['Customer class —— Order class', 'multiplicity 1 on Customer, 0..* on Order'],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'uml', note: 'UML: classes joined by a line with multiplicities 1 and 0..*.' },
    },
    { // 4 — WHICH TO USE
      chapter: 'tradeoff', short: 'Which to use',
      title: 'Choosing a notation',
      body: [
        `No notation is “correct” — each fits an audience. <b>Chen</b> is verbose but explicit, so it is best for <em>teaching</em> and for whiteboards where you want every entity, relationship and attribute to be its own obvious shape. <b>Crow’s-foot</b> is compact and shows columns and keys, so it is the default for <em>database</em> design and documentation.`,
        `<b>UML</b> speaks the language of <em>software design</em>, so it wins when the model sits inside an object-oriented codebase. The three mini-sketches here show the very same Customer–Order relationship in each notation; the marks differ, the relationship does not. Being fluent in all three means a diagram never slows you down.`,
      ],
      callout: { kind: 'warn', text: 'Mixing notations in one diagram confuses readers fast. Pick one language per diagram and use its marks consistently throughout.' },
      aside: [
        { kind: 'practice', text: `Match the notation to the audience: Chen for a lecture, crow's-foot for a schema review (it shows keys), UML when the ERD sits in a software repo beside class diagrams. The same <code>Customer</code> 1:N <code>Order</code> underlies all three.` },
        { kind: 'gotcha', text: `Mixing notations in one diagram is a real hazard — a Chen diamond next to a crow's foot leaves readers guessing which marks mean what. Pick one language per diagram; consistency matters more than which one you pick.` },
      ],
      changes: ['Chen → teaching', 'Crow’s-foot → databases', 'UML → software design'],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'compare', note: 'One relationship, three notations side by side — Chen, crow’s-foot, UML.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Same model, many pens',
      body: [
        `A notation is cosmetic. Whether you draw a diamond, a crow’s foot or a multiplicity label, you are recording the same three things: the <b>entities</b> that exist, the <b>relationships</b> between them, and the <b>cardinality</b> of each relationship. Those are the substance; the shapes are just ink.`,
        `When you read any diagram, translate it back to that substance: which boxes are entities, which marks are relationships, and what the cardinality is at each end. Do that and Chen, crow’s-foot and UML all collapse into the single model they were always describing. For the rest of this course we draw in crow’s-foot — but the ideas are notation-free.`,
      ],
      callout: { kind: 'insight', text: 'Entities, relationships, cardinality — the three things every notation encodes. Learn to see them under the marks and no diagram can confuse you.' },
      aside: [
        { kind: 'practice', text: `Whatever the pen, you can round-trip to SQL: entities become tables, relationships become foreign keys, and cardinality decides which side holds the FK plus its <code>NOT NULL</code>. Mermaid and dbdiagram.io generate that DDL straight from the diagram text.` },
        { kind: 'tryit', text: `Translate any ERD back to substance: for each line ask "which boxes are entities, which mark is the relationship, what's the cardinality at each end?" Do that on a Chen, a crow's-foot and a UML drawing of the same model and all three collapse to one <code>1:N</code>.` },
      ],
      metrics: { entities: 2, relations: 1, attributes: 6, fks: 1 },
      scene: { view: 'recap', note: 'Crow’s-foot Customer 1:N Order — one model every notation agrees on.' },
    },
  ],
};
