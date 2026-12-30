/* content/end-to-end-model-simulator.js — the "End-to-End Model Simulator"
   lesson, as DATA. Same shape as content/normalization-lab.js: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/end-to-end-model-simulator-scene.js. A
   STEPPED lab — one fixed snapshot per step — rendered through the shared course
   shell.

   One small domain — a blog where authors write posts and posts have tags — is
   carried from idea to physical schema through the three modelling levels:
   conceptual bubbles, logical tables with keys, the M:N resolved into a join
   table and normalized, the physical schema with types and indexes, a validation
   pass, and the finished model read back. */

export const endToEndModelLesson = {
  id: 'end-to-end-model-simulator',
  title: 'End-to-End Model Simulator',
  group: 'Interactive Labs',
  summary: 'Carry one blog domain from idea to a running physical schema through the three modelling levels. Watch entities gain keys and types, the many-to-many resolve into a join table, and every foreign key check out in a final validation pass.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['entities', 'tables', 'relations', 'normalForm'],
  legend: [],
  goals: [
    { text: 'Conceptual: entities as plain bubbles, relationships named, no keys', step: 0 },
    { text: 'Logical: bubbles become tables with attributes and primary keys', step: 1 },
    { text: 'Resolve the M:N Post–Tag into a post_tags join table and normalize', step: 2 },
    { text: 'Physical: concrete types, foreign keys, and indexes for one engine', step: 3 },
    { text: 'Validate: every foreign key resolves and the model holds at 3NF', step: 4 },
    { text: 'Read back the finished physical model, faithful to the idea', step: 5 },
  ],

  check: {
    q: `At the logical level a teammate wants to store “Post tagged-with Tag” by adding a <code>tag_id</code> foreign key to <code>Post</code>. What is wrong with that?`,
    answer: 2,
    options: [
      { text: `Nothing: a relationship becomes a foreign key on the many side, and Post is the many side.`, why: `That rule is for 1:N links like Author writes Post. Tagging is M:N, so neither table is simply the many side.` },
      { text: `The foreign key should go the other way, as <code>post_id</code> on <code>Tag</code>.`, why: `Then each tag could mark only one post. Either direction holds a single value per row, and an M:N link needs many on both sides.` },
      { text: `A post has several tags, so one column can’t hold them; it needs a <code>post_tags</code> junction.`, why: `Right. An M:N has no single side for a foreign key. The junction, with <code>(post_id, tag_id)</code> as its key, splits it into two 1:N links.` },
      { text: `It is fine logically, but needs an index on <code>post.tag_id</code> at the physical level.`, why: `An index cannot fix the model’s shape. One <code>tag_id</code> per post still allows only one tag, whatever the physical tuning.` },
    ],
  },

  steps: [
    { // 0 — CONCEPTUAL
      chapter: 'setup', short: 'Conceptual',
      title: 'The idea, as entities',
      body: [
        `Start at the top. The idea is a blog: <em>authors write posts, and posts have tags.</em> At the <span class="term">conceptual</span> level we draw only the <b>entities</b> and the <b>relationships</b> between them — <code>Author</code>, <code>Post</code>, <code>Tag</code> — as plain bubbles, with the verbs <em>writes</em> and <em>tagged-with</em> on the links. No attributes, no keys, no technology.`,
        `This is the picture a non-technical stakeholder can read and sign off. It fixes the <em>shape</em> of the domain — which things exist and how they relate — before any decision about storage can distort it. Author writes Post is clearly one-to-many; Post tagged-with Tag already smells many-to-many, but at this level we just name the link and move on.`,
      ],
      callout: { kind: 'insight', text: 'The conceptual model is deliberately technology-free: entities and relationships only. Get the shape of the world right here, where changing it costs nothing.' },
      metrics: { entities: 3, tables: 0, relations: 2, normalForm: 'concept' },
      scene: { view: 'conceptual', note: 'Three conceptual bubbles — Author, Post, Tag — linked by named writes and tagged-with relationships.' },
    },
    { // 1 — LOGICAL
      chapter: 'problem', short: 'Logical',
      title: 'Entities become tables',
      body: [
        `Drop a level. At the <span class="term">logical</span> level each bubble becomes a <b>table</b> with <span class="term">attributes</span> and a <b>primary key</b>, still independent of any particular database. <code>Author</code> gains <code>author_id</code>, <code>name</code>, <code>bio</code>; <code>Post</code> gains <code>post_id</code>, <code>title</code>, <code>body</code>, and a foreign key <code>author_id</code> back to its author; <code>Tag</code> gains <code>tag_id</code> and <code>label</code>.`,
        `The <b>Author writes Post</b> relationship resolves cleanly into a <span class="term">one-to-many</span> foreign key — the <code>author_id</code> column on <code>Post</code>. But <b>Post tagged-with Tag</b> is genuinely <span class="term">many-to-many</span>: one post carries several tags, one tag marks many posts. There is no single side to put a foreign key on, so this link is left drawn as M:N — a problem we must resolve before it can be stored.`,
      ],
      callout: { kind: 'warn', text: 'A 1:N relationship becomes a foreign key on the many side. An M:N relationship has no such home — it cannot be a column, and it is the first thing the next level must resolve.' },
      changes: ['+ table Author (PK author_id)', '+ table Post (PK post_id, FK author_id)', '+ table Tag (PK tag_id)', '! Post M:N Tag — no FK home yet'],
      metrics: { entities: 3, tables: 3, relations: 2, normalForm: '2NF' },
      scene: { view: 'logical', note: 'Three tables with keys. Author–Post is a 1:N FK; Post–Tag is still an unresolved M:N.' },
    },
    { // 2 — RESOLVE M:N / normalize
      chapter: 'technique', short: 'Resolve',
      title: 'Resolve the M:N, normalize',
      body: [
        `The M:N between <code>Post</code> and <code>Tag</code> resolves exactly as every M:N does: insert a <span class="term">junction table</span>, <code>post_tags</code>, holding two foreign keys — <code>post_id</code> and <code>tag_id</code> — whose pair is the <b>composite primary key</b>. One row of <code>post_tags</code> is one (post, tag) pairing, and the single M:N splits into two clean one-to-many links.`,
        `This also brings the model to <span class="term">third normal form</span>. Each non-key attribute now depends on the whole key of its own table and nothing else: a post's <code>title</code> on <code>post_id</code>, a tag's <code>label</code> on <code>tag_id</code>, and the pairing itself on <code>(post_id, tag_id)</code>. No fact is duplicated — rename a tag once and every post that uses it follows, because the label lives in exactly one place.`,
      ],
      callout: { kind: 'insight', text: 'The junction table that resolves an M:N is also what keeps the model normalized: it gives the relationship’s own facts a single home, so nothing is repeated across rows.' },
      changes: ['+ join table post_tags(post_id, tag_id)', '+ composite PK (post_id, tag_id)', '~ M:N becomes two 1:N links', '~ model now at 3NF'],
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      scene: { view: 'resolve', note: 'post_tags junction table resolves the M:N into two 1:N links; the model reaches 3NF.' },
    },
    { // 3 — PHYSICAL
      chapter: 'technique', short: 'Physical',
      title: 'Down to the physical schema',
      body: [
        `The bottom level is <span class="term">physical</span>: the same four tables, now committed to one engine. Abstract types become concrete — <code>author_id</code> is a <code>bigint</code>, <code>title</code> a <code>varchar(200)</code>, <code>body</code> a <code>text</code>, <code>label</code> a <code>varchar(40)</code>. Every foreign key is declared as a real <b>constraint</b>, and the join table's composite key is backed by a real primary key index.`,
        `Then come the <span class="term">indexes</span> that make the access patterns fast: an index on <code>post.author_id</code> so an author's posts come back without a scan, and an index on <code>post_tags.tag_id</code> so "all posts with this tag" is a lookup, not a table sweep. This is the first and only level that mentions bytes and performance — everything above it stayed deliberately storage-free.`,
      ],
      callout: { kind: 'tip', text: 'Physical choices — types, constraints, indexes — serve the queries, not the model. Pick them to make the reads your app actually issues cheap, after the logical shape is already correct.' },
      changes: ['~ types: bigint, varchar, text', '+ FK constraints declared', '+ idx post.author_id', '+ idx post_tags.tag_id'],
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      scene: { view: 'physical', note: 'The physical schema: concrete types, declared FK constraints, and indexes on the foreign keys.' },
    },
    { // 4 — VALIDATE
      chapter: 'tradeoff', short: 'Validate',
      title: 'Validate the model',
      body: [
        `Before the schema ships, run it through a validation pass — the checks that catch a model that <em>looks</em> finished but will not hold. <b>Every foreign key resolves:</b> <code>post.author_id</code> points at a real <code>author.author_id</code>, and both columns of <code>post_tags</code> point at live primary keys. There are no dangling references and no orphan rows waiting to appear.`,
        `<b>Normal form holds:</b> every table is at 3NF — each non-key attribute depends on the key, the whole key, and nothing but the key. <b>Cardinalities match the requirements:</b> Author 1:N Post, and Post M:N Tag correctly expressed as two 1:N links through <code>post_tags</code>. The model is traced back to the original sentence and every clause still has exactly one home.`,
      ],
      callout: { kind: 'insight', text: 'Validation is not optional polish: an unresolved FK or a lingering partial dependency is a production bug. Trace every key and every normal-form clause before the schema is real.' },
      changes: ['? post.author_id → author ✔', '? post_tags FKs → post, tag ✔', '? all tables 3NF ✔', '? cardinalities match the brief ✔'],
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      scene: { view: 'validate', note: 'Validation pass: every FK resolves, every table holds at 3NF, cardinalities match the brief.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'The model',
      title: 'Idea to schema, intact',
      body: [
        `Read it back top to bottom and the through-line is clean: the conceptual <em>authors write posts, posts have tags</em> became three logical tables, the M:N became a <code>post_tags</code> junction, and the physical schema gave every column a type, every link a constraint, and the hot paths an index. One idea, carried through three levels, arriving as a schema a database can run.`,
        `That is the whole value of modelling in levels. The conceptual picture stays stable while the logical and physical details are refined beneath it; a change in storage never forces a rethink of the domain, and a change in the domain has an obvious place to land. Four tables, three relationships, 3NF throughout — faithful to the idea and ready to build.`,
      ],
      callout: { kind: 'insight', text: 'Model top-down, validate bottom-up. The levels let the idea stay fixed while the implementation is tuned — and let you prove the implementation still tells the idea’s story.' },
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      scene: { view: 'recap', note: 'The finished physical model: Author, Post, Tag and the post_tags junction, all at 3NF.' },
    },
  ],
};
