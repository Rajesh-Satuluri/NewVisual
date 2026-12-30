/* content/three-schema-architecture.js — the "Three-Schema Architecture" lesson,
   as DATA. Same shape as the db-scale lessons: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/three-schema-architecture-scene.js and
   rendered through the shared course shell on the flat schema canvas.

   This is the ANSI-SPARC *architecture* — many external views, one conceptual
   schema, one internal schema — and the data independence it buys. It is a
   different cut from "Conceptual · Logical · Physical", which is about design
   detail; here the three levels are about isolation between users and storage. */

export const threeSchemaArchitectureLesson = {
  id: 'three-schema-architecture',
  title: 'Three-Schema Architecture',
  group: 'Modeling Foundations',
  summary: 'The ANSI-SPARC three-schema architecture — many external views, one conceptual schema, and an internal schema — and the two kinds of data independence it buys.',
  minutes: 9,
  level: 'intermediate',
  metrics: ['entities', 'relations', 'columns', 'constraints'],
  legend: [],
  goals: [
    { text: 'A database is described at three schema levels, not one', step: 0 },
    { text: 'External schemas give each user group its own tailored view', step: 1 },
    { text: 'One conceptual schema holds the whole community design', step: 2 },
    { text: 'The internal schema describes physical storage and access paths', step: 3 },
    { text: 'The split buys logical and physical data independence', step: 4 },
    { text: 'Each layer can change behind a stable interface', step: 5 },
  ],

  check: {
    q: `A reporting app reads <code>SELECT * FROM customer</code>. A developer adds a column to <code>customer</code>, and the app’s positional reads break. Which promise of the architecture was undermined?`,
    answer: 2,
    options: [
      { text: `Physical data independence, because adding a column changes the internal schema.`, why: `A new column is a change to the design, the conceptual schema. Physical independence is about storage changes such as indexes, which never change query results.` },
      { text: `None: the lesson says ADD COLUMN is always safe for existing applications.`, why: `ADD COLUMN is safe only for queries that name their columns. SELECT * passes the new column straight through to the app.` },
      { text: `Logical data independence: SELECT * lets a conceptual-schema change reach the app.`, why: `Right. Logical independence lets the design evolve without changing apps, but SELECT * quietly removes the insulation. Naming columns explicitly is what keeps it.` },
      { text: `None: only a change to the app’s own external view can ever affect an application.`, why: `The whole point of the layers is to stop lower changes leaking upward, and that can fail. Here a conceptual change reached the app because it read every column.` },
    ],
  },

  steps: [
    { // 0 — THREE SCHEMAS
      chapter: 'setup', short: 'Three schemas',
      title: 'External · Conceptual · Internal',
      body: [
        `In 1975 the ANSI-SPARC committee proposed that a database be described not at one level but at three, so that the people who use it and the machinery that stores it are never welded directly together. The three levels are the <span class="term">external</span> schemas, the single <span class="term">conceptual</span> schema, and the <span class="term">internal</span> schema.`,
        `The idea is a classic separation of concerns. Users look at the top and see only what concerns them; the system works at the bottom with files and pages; and one agreed description in the middle ties the two together. The reward for keeping them apart — <b>data independence</b> — is the whole point, and the rest of this lesson builds up to it.`,
      ],
      callout: { kind: 'insight', text: 'Three schema levels, one database. The point is not detail but insulation: users at the top, storage at the bottom, one shared design between.' },
      aside: [
        { kind: 'practice', text: `The ANSI/X3/SPARC framework dates to 1975, yet it is the direct ancestor of the <em>view / table / storage</em> split every SQL engine ships today — a <code>CREATE VIEW</code> is an external schema, <code>CREATE TABLE</code> the conceptual, <code>CREATE INDEX</code> the internal.` },
        { kind: 'gotcha', text: `Almost no system exposes three <em>literal</em> named schema documents. In Postgres or MySQL the conceptual and internal levels are blurred together inside DDL — don't go looking for three separate files; the three levels are a way to reason about change, not artifacts on disk.` },
      ],
      metrics: { entities: 3, relations: 2, columns: 9, constraints: 4 },
      scene: { view: 'overview', note: 'External, conceptual, internal — the three ANSI-SPARC levels.' },
    },
    { // 1 — EXTERNAL
      chapter: 'technique', short: 'External',
      title: 'External schemas (views)',
      body: [
        `At the top sit the <span class="term">external schemas</span>, one per user group. Each is a <b>view</b>: a tailored window onto the database that exposes just the subset of entities and columns that group needs, often renamed or recombined for its own convenience. The sales team sees a "customer" with contact details; billing sees the same customer as an account with a balance.`,
        `Crucially, every external schema is derived from the <em>one</em> schema beneath it. A view hides columns a group should not see, flattens a join into something simpler, and relabels fields in that group's own language — all without storing a single extra byte. Many views, one underlying truth.`,
      ],
      callout: { kind: 'tip', text: 'An external schema is a view: a named, possibly renamed subset of the conceptual schema for one audience. Multiple views, zero duplicated data.' },
      aside: [
        { kind: 'practice', text: `An external schema maps to SQL <code>CREATE VIEW</code>. A simple single-table view is updatable in Postgres, so apps can write through it; a view over a join needs an <code>INSTEAD OF</code> trigger to accept writes. Column-level grants on the view are how you hide what a group shouldn't see.` },
        { kind: 'gotcha', text: `A plain view is not stored — its query re-runs on every read. Put a 10-table join behind a view and each read pays for that join. When the view is expensive and read often, that's the point teams switch to a <em>materialized</em> view and take on refreshing it.` },
      ],
      changes: ['+ Sales view (subset + renames)', '+ Billing view (subset + renames)', '~ both derived from one schema'],
      metrics: { entities: 3, relations: 2, columns: 5, constraints: 4 },
      scene: { view: 'external', note: 'Several external views, each a tailored window onto one schema.' },
    },
    { // 2 — CONCEPTUAL
      chapter: 'technique', short: 'Conceptual',
      title: 'The conceptual schema',
      body: [
        `In the middle is the <span class="term">conceptual schema</span>: the single <b>community</b> description of the entire database. It names every entity, every relationship and every integrity constraint for the whole organization — the complete logical design, agreed once and shared by all the external views above it.`,
        `What it deliberately leaves out is storage. The conceptual schema says <em>what</em> data exists and the rules it must obey — a customer has exactly one billing account, an order must reference a real customer — but never how any of it is laid out on disk. It is the stable centre that external views draw from and the internal schema implements.`,
      ],
      callout: { kind: 'insight', text: 'The conceptual schema is the one community design: all entities, relationships and constraints, and no storage detail at all.' },
      aside: [
        { kind: 'practice', text: `The conceptual schema is what an ER diagram captures and what the standard <code>information_schema</code> exposes — <code>information_schema.tables</code>, <code>columns</code> and <code>table_constraints</code> list the entities, columns and rules with no mention of how any of it is stored.` },
        { kind: 'gotcha', text: `A rule you enforce only in application code is <em>not</em> part of the conceptual schema, so two apps on the same database can disagree about it. Trade-off: a DB-level <code>CHECK</code> or <code>FOREIGN KEY</code> is shared truth every client obeys; an app-level check binds only the app that runs it.` },
      ],
      changes: ['+ all entities & relationships', '+ integrity constraints', '~ no storage detail'],
      metrics: { entities: 3, relations: 2, columns: 9, constraints: 4 },
      scene: { view: 'conceptual', note: 'One community schema — every entity, relationship and constraint.' },
    },
    { // 3 — INTERNAL
      chapter: 'technique', short: 'Internal',
      title: 'The internal schema',
      body: [
        `At the bottom is the <span class="term">internal schema</span>: how the conceptual design is actually stored. It describes the <b>files</b> that hold the rows, the <b>pages</b> they are packed into, the <b>indexes</b> and other access paths that make lookups fast, and the physical record formats the storage engine uses.`,
        `This is the only level that knows about bytes. Where the conceptual schema says "a customer has an id", the internal schema says "customers live in a heap file, clustered by region, with a B-tree index on customer_id spanning so many pages". It is the engine's private business — and keeping it private is what the next step pays off.`,
      ],
      callout: { kind: 'tip', text: 'The internal schema is the storage picture: files, pages, indexes and access paths. It is the only level that mentions physical bytes.' },
      aside: [
        { kind: 'practice', text: `In Postgres the internal schema is <code>CREATE INDEX</code>, <code>CLUSTER</code>, tablespaces, a table's <code>FILLFACTOR</code>, and the heap plus TOAST layout that handles oversized values — every one of them changeable without touching a single <code>CREATE TABLE</code>.` },
        { kind: 'tryit', text: `Change storage without touching the design: <code>CREATE INDEX CONCURRENTLY idx_region ON customer(region);</code> then <code>EXPLAIN</code> a region query before and after. Same SQL, same result, a different plan — physical data independence in two commands.` },
      ],
      changes: ['+ heap file for rows', '+ B-tree index on customer_id', '+ page & record layout'],
      metrics: { entities: 3, relations: 2, columns: 9, constraints: 4 },
      scene: { view: 'internal', note: 'Physical storage — files, pages, indexes and access paths.' },
    },
    { // 4 — DATA INDEPENDENCE
      chapter: 'tradeoff', short: 'Data independence',
      title: 'Logical & physical data independence',
      body: [
        `The split pays off as <span class="term">data independence</span>, and it comes in two flavours. <b>Physical data independence</b> lets you change the internal schema — add an index, repack pages, switch storage engines — without touching the conceptual schema or any external view above it. The queries run faster or slower, but they do not change.`,
        `<b>Logical data independence</b> is the harder, higher one: you can evolve the conceptual schema — add an entity, split a table, add a column — and, where the old views can still be expressed over the new design, applications keep working unchanged. Each boundary acts as an <em>insulating layer</em>, absorbing change so it does not propagate upward.`,
      ],
      callout: { kind: 'warn', text: 'Physical independence (change storage, keep the design) is routine. Logical independence (change the design, keep the apps) holds only where old views can still be derived — so evolve the conceptual schema with care.' },
      aside: [
        { kind: 'practice', text: `Physical independence is routine: an index, a <code>VACUUM</code>, a <code>CLUSTER</code> never changes query results. Logical independence is only partial — <code>ALTER TABLE … ADD COLUMN</code> is safe for old apps, but <em>splitting</em> a table usually keeps them working only if you leave a compatibility view behind with the old shape.` },
        { kind: 'gotcha', text: `<code>SELECT *</code> quietly breaks logical independence: adding a column changes what the app receives, and reordering or dropping one can break its positional reads. Naming columns explicitly in queries is what actually preserves the insulation the architecture promises.` },
      ],
      changes: ['~ change storage → views unaffected', '~ change design → apps often unaffected', '+ two insulating boundaries'],
      metrics: { entities: 3, relations: 2, columns: 9, constraints: 4 },
      scene: { view: 'independence', note: 'Each boundary shields the layer above from change below.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The point',
      title: 'Why three levels',
      body: [
        `The three-schema architecture is really one idea wearing three hats: <b>isolation</b>. External views isolate each user group from everything it does not need; the conceptual schema isolates the shared design from any one view; the internal schema isolates physical storage from the design above it. Each layer offers a stable interface and is free to change behind it.`,
        `That is why the model has outlived the committee that named it. Modern systems rarely implement all three schemas literally, yet every production database still sells you views over tables over storage — so that storage can be re-tuned, designs can evolve, and users can keep their own familiar window, each without disturbing the others.`,
      ],
      callout: { kind: 'insight', text: 'Views over a shared design over storage — three layers, each changeable behind a stable interface. That isolation is the architecture’s whole value.' },
      aside: [
        { kind: 'practice', text: `The pattern survives as the modern stack: views (or an ORM / API layer) over normalized tables over a storage engine you can swap — heap, LSM-tree, columnar — without rewriting queries. MySQL even lets you pick the engine per table (<code>InnoDB</code> vs others) under unchanged SQL.` },
        { kind: 'gotcha', text: `The catch is leaky layers. An optimization that only pays off if the app orders columns or filters a certain way couples storage decisions back to application code, quietly undoing the physical independence the boundary was supposed to buy.` },
      ],
      metrics: { entities: 3, relations: 2, columns: 9, constraints: 4 },
      scene: { view: 'recap', note: 'Views, conceptual schema, storage — isolated layers behind stable interfaces.' },
    },
  ],
};
