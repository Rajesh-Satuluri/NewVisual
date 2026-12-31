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
    { text: 'Query it: the app’s home-page read walks the model’s links', step: 5 },
    { text: 'Read back the finished physical model, faithful to the idea', step: 6 },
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
      task: {
        kind: 'sort', title: 'Which level?',
        prompt: 'Each statement below is a modelling decision about the blog. At which level is it made?',
        buckets: ['Conceptual', 'Logical', 'Physical'],
        items: [
          { text: 'The blog is about three things: authors, posts and tags', bucket: 0, why: 'Naming the entities, with no attributes or keys, is the conceptual level.' },
          { text: 'An author <em>writes</em> posts', bucket: 0, why: 'A named relationship between entities, readable by a stakeholder: conceptual.' },
          { text: '<code>Post</code> has primary key <code>post_id</code> and an attribute <code>title</code>', bucket: 1, why: 'Attributes and primary keys arrive at the logical level, still engine-independent.' },
          { text: '<code>post.author_id</code> is a foreign key to <code>Author</code>', bucket: 1, why: 'Turning the 1:N into a foreign key column is a logical decision.' },
          { text: 'A <code>post_tags</code> table with key <code>(post_id, tag_id)</code> resolves the M:N', bucket: 1, why: 'Resolving M:N into a junction table happens in the logical model.' },
          { text: '<code>title</code> is <code>varchar(200)</code> and <code>post_id</code> is <code>bigint</code>', bucket: 2, why: 'Concrete engine types are physical.' },
          { text: 'An index on <code>post_tags.tag_id</code>', bucket: 2, why: 'Indexes exist for performance on one engine: physical.' },
        ],
        explain: 'Conceptual names things and how they relate; logical adds attributes, keys and resolved relationships; physical commits to types, constraints and indexes for one engine.',
      },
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
      task: {
        kind: 'pick', title: 'Physical choices',
        prompt: 'Reviewing the Postgres DDL for the blog. Which of these choices are right?',
        options: [
          { text: '<code>post_tags</code> gets <code>PRIMARY KEY (post_id, tag_id)</code>', ok: true, why: 'It identifies the pairing and stops the same tag being attached to a post twice.' },
          { text: '<code>tag.label</code> gets a <code>UNIQUE</code> constraint', ok: true, why: 'Two tags both labelled “sql” would split one topic across two tag pages.' },
          { text: '<code>post.author_id bigint NOT NULL REFERENCES author(author_id)</code>', ok: true, why: 'Every post has exactly one author, and the type matches the bigint key it points at.' },
          { text: 'An index on <code>post_tags(tag_id)</code>', ok: true, why: 'The primary key index leads with post_id, so “posts with this tag” needs its own index on tag_id.' },
          { text: 'A separate index on <code>post_tags(post_id)</code>', ok: false, why: 'Redundant: the primary key index on (post_id, tag_id) already serves lookups by post_id, its leading column.' },
          { text: '<code>title char(200)</code>', ok: false, why: 'char pads every title with spaces to 200 characters; varchar(200) or text stores what was typed.' },
          { text: 'A <code>published_at</code> column stored as text in <code>DD/MM/YYYY</code> form', ok: false, why: 'Text in that form sorts by day, not by date, and accepts 31/02; use timestamptz.' },
        ],
        explain: 'Keys and constraints that say what the model means (composite PK, UNIQUE label, NOT NULL FK), indexes for the reads that need them, and types that store values faithfully. Extra indexes cost writes for nothing.',
      },
      scene: { view: 'physical', note: 'The physical schema: concrete types, declared FK constraints, and indexes on the foreign keys.' },
    },
    { // 4 — VALIDATE
      chapter: 'tradeoff', short: 'Validate',
      title: 'Validate the model',
      body: [
        `Before the schema ships, run it through a validation pass — the checks that catch a model that <em>looks</em> finished but will not hold. <b>Every foreign key resolves:</b> <code>post.author_id</code> points at a real <code>author.author_id</code>, and both columns of <code>post_tags</code> point at live primary keys. There are no dangling references and no orphan rows waiting to appear. On real data the same check is one query per foreign key: an anti-join from the child rows to their parent, which must come back empty before the constraint is declared.`,
        `<b>Normal form holds:</b> every table is at 3NF — each non-key attribute depends on the key, the whole key, and nothing but the key. <b>Cardinalities match the requirements:</b> Author 1:N Post, and Post M:N Tag correctly expressed as two 1:N links through <code>post_tags</code>. The model is traced back to the original sentence and every clause still has exactly one home.`,
      ],
      callout: { kind: 'insight', text: 'Validation is not optional polish: an unresolved FK or a lingering partial dependency is a production bug. Trace every key and every normal-form clause before the schema is real.' },
      changes: ['? post.author_id → author ✔', '? post_tags FKs → post, tag ✔', '? all tables 3NF ✔', '? cardinalities match the brief ✔'],
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      task: {
        kind: 'sql', title: 'Find the orphans',
        prompt: `The blog's data comes from an old system that never enforced foreign keys (SQLite itself enforces them only after <code>PRAGMA foreign_keys = ON</code>). Before the constraints can be declared, find every <code>post_tags</code> row whose post <b>or</b> tag does not exist (SQLite dialect). Columns <code>post_id</code>, <code>tag_id</code>; any order.`,
        setup: `CREATE TABLE author (author_id INTEGER PRIMARY KEY, name TEXT);
INSERT INTO author VALUES (1, 'Ada'), (2, 'Ben');
CREATE TABLE post (post_id INTEGER PRIMARY KEY, author_id INT, title TEXT);
INSERT INTO post VALUES (1, 1, 'Modeling M:N'), (2, 2, 'Keys 101'), (3, 1, 'Why 3NF');
CREATE TABLE tag (tag_id INTEGER PRIMARY KEY, label TEXT);
INSERT INTO tag VALUES (1, 'sql'), (2, 'modeling'), (3, 'design');
CREATE TABLE post_tags (post_id INT, tag_id INT, PRIMARY KEY (post_id, tag_id));
INSERT INTO post_tags VALUES (1, 1), (1, 2), (2, 2), (3, 3), (7, 1), (2, 9), (8, 9);`,
        tables: ['post_tags', 'post', 'tag'],
        starter: `SELECT pt.post_id, pt.tag_id
FROM post_tags pt
JOIN post p ON p.post_id = pt.post_id;`,
        solution: `SELECT pt.post_id, pt.tag_id
FROM post_tags pt
LEFT JOIN post p ON p.post_id = pt.post_id
LEFT JOIN tag  t ON t.tag_id  = pt.tag_id
WHERE p.post_id IS NULL OR t.tag_id IS NULL;`,
        hints: [
          'An inner join keeps only the rows that <em>do</em> match. You want the ones that don’t: an anti-join.',
          '<code>LEFT JOIN post p …</code> then <code>WHERE p.post_id IS NULL</code> finds missing posts. Do the same for <code>tag</code>.',
          'A row is an orphan if <em>either</em> parent is missing: combine the two tests with <code>OR</code>. (<code>NOT EXISTS</code> works too.)',
        ],
        explain: 'An anti-join per foreign key: LEFT JOIN to the parent and keep the rows where the parent side is NULL. Checking only posts misses (2, 9); checking only tags misses (7, 1); row (8, 9) is orphaned on both sides.',
      },
      scene: { view: 'validate', note: 'Validation pass: every FK resolves, every table holds at 3NF, cardinalities match the brief.' },
    },
    { // 5 — QUERY IT: the home page
      chapter: 'technique', short: 'Query it',
      title: 'Query it: the home page',
      body: [
        `A model is finished when the app's reads are easy to write against it. The blog's home page shows the <b>latest three published posts</b>, each with its author's name and how many tags it carries. Two columns join <code>post</code> for this: <code>status</code> (<code>draft</code>, <code>scheduled</code> or <code>published</code>) and <code>published_at</code>, set when a post is published or scheduled.`,
        `The query walks the model's links. <code>post → author</code> is an inner join, because every post has an author. <code>post → post_tags</code> is a <code>LEFT JOIN</code>, because a post may have no tags; <code>COUNT(pt.tag_id)</code> then gives 0 for it, while <code>COUNT(*)</code> would count its one NULL-filled row as 1. And the filter is <code>status = 'published'</code>: a scheduled post already has a future <code>published_at</code> and would otherwise top the list.`,
        `This is where the physical level pays off. An index on <code>post(status, published_at)</code>, or in Postgres a partial index on <code>published_at</code> <code>WHERE status = 'published'</code>, lets the engine read the newest posts in order instead of sorting the table, and the <code>post_tags</code> primary key, which leads with <code>post_id</code>, serves each post's tag count.`,
      ],
      callout: { kind: 'insight', text: 'Write the app’s main reads against the model before you call it done. Each join follows a relationship you drew; each trap (missing rows, wrong counts, unpublished posts) is a cardinality or a state you modelled.' },
      changes: ['+ post.status · post.published_at', '+ home page: latest 3 published, author, tag count', '+ idx post(status, published_at)'],
      metrics: { entities: 3, tables: 4, relations: 3, normalForm: '3NF' },
      beats: [
        { say: 'The home page: the latest three published posts, each with its author and tag count.', show: ['home page', 'home page query'], para: 0,
          fx: [{ pulse: 'home page' }, { sweep: ['#h1', '#h2', '#h3'], at: 400 }] },
        { say: 'Launch notes is scheduled for April. Its date is the newest, so only the status filter keeps it off the page.', show: ['post', 'scheduled post'], para: 1,
          fx: [{ pulse: '#p5', tone: 'warn' }, { pulse: 'scheduled post', tone: 'warn', at: 400 }, { cross: '#p5', at: 1000 }, { ghost: '#p5', at: 1400 }] },
        { say: 'Drafts go too. The newest three published posts are Indexes that matter, Why 3NF and Keys 101.', show: ['post', 'home page'], para: 1,
          fx: [{ ghost: '#p3' }, { sweep: ['#p4', '#p6', '#p2'], at: 400 }, { fly: ['#p4', '#h1'], kind: 'read', at: 1100 }, { fly: ['#p6', '#h2'], kind: 'read', at: 1300 }, { fly: ['#p2', '#h3'], kind: 'read', at: 1500 }] },
        { say: 'Indexes that matter has no tags. The LEFT JOIN keeps it, and COUNT(tag_id) gives 0, not 1.', show: ['#h1', 'LEFT JOIN + COUNT(tag_id)'], para: 1,
          fx: [{ pulse: '#h1', tone: 'good' }, { pulse: 'LEFT JOIN + COUNT(tag_id)', at: 500 }, { tag: ['#h1', '0, not 1'], tone: 'good', at: 800 }] },
        { say: 'An index on (status, published_at) serves this read in order, without sorting the table.', show: ['index (status, published_at)'], para: 2,
          fx: [{ grow: 'index (status, published_at)' }, { tint: ['index (status, published_at)', 'green'], at: 400 }] },
      ],
      task: {
        kind: 'sql', title: 'The home-page query',
        prompt: `Write the home-page read (SQLite dialect): the <b>3 most recently published posts</b>, newest first, with columns <code>title</code>, <code>author</code> (the author's name) and <code>tag_count</code>. Only posts with <code>status = 'published'</code> count. Row order is checked.`,
        setup: `CREATE TABLE author (author_id INTEGER PRIMARY KEY, name TEXT);
INSERT INTO author VALUES (1, 'Ada'), (2, 'Ben'), (3, 'Cy');
CREATE TABLE post (post_id INTEGER PRIMARY KEY, author_id INT NOT NULL, title TEXT, status TEXT, published_at TEXT);
INSERT INTO post VALUES
 (1, 1, 'Modeling M:N',        'published', '2024-03-01 09:00:00'),
 (2, 2, 'Keys 101',            'published', '2024-03-10 08:30:00'),
 (3, 1, 'Draft ideas',         'draft',     NULL),
 (4, 1, 'Indexes that matter', 'published', '2024-03-18 17:45:00'),
 (5, 3, 'Launch notes',        'scheduled', '2024-04-15 09:00:00'),
 (6, 2, 'Why 3NF',             'published', '2024-03-14 12:00:00');
CREATE TABLE tag (tag_id INTEGER PRIMARY KEY, label TEXT UNIQUE);
INSERT INTO tag VALUES (1, 'sql'), (2, 'modeling'), (3, 'design');
CREATE TABLE post_tags (post_id INT, tag_id INT, PRIMARY KEY (post_id, tag_id));
INSERT INTO post_tags VALUES (1, 1), (1, 2), (2, 2), (2, 3), (3, 2), (5, 1), (6, 1), (6, 2), (6, 3);`,
        tables: ['post', 'author', 'post_tags', 'tag'],
        starter: `SELECT p.title, a.name AS author
FROM post p
JOIN author a ON a.author_id = p.author_id
ORDER BY p.published_at DESC
LIMIT 3;`,
        solution: `SELECT p.title, a.name AS author, COUNT(pt.tag_id) AS tag_count
FROM post p
JOIN author a ON a.author_id = p.author_id
LEFT JOIN post_tags pt ON pt.post_id = p.post_id
WHERE p.status = 'published'
GROUP BY p.post_id, p.title, a.name, p.published_at
ORDER BY p.published_at DESC
LIMIT 3;`,
        ordered: true,
        hints: [
          'Run the starter: the first row is a post that is not published yet. Filter on <code>status</code>.',
          'Join <code>post_tags</code> and <code>GROUP BY</code> the post. Should a post with no tags disappear?',
          'Use <code>LEFT JOIN post_tags</code> and <code>COUNT(pt.tag_id)</code>, which skips the NULL that the LEFT JOIN fills in.',
        ],
        explain: 'Three traps in one read: the scheduled post with a future date (filter on status, not on published_at being set), the untagged post (LEFT JOIN, or it vanishes) and its count (COUNT(pt.tag_id) is 0; COUNT(*) is 1).',
      },
      scene: { view: 'homepage', note: 'The home-page read: published posts only, newest first, author joined, tags counted with a LEFT JOIN.' },
    },
    { // 6 — RECAP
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
