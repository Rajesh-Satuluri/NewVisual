/* content/modeling-roadmap.js — the "Modeling Roadmap" review page, as DATA.
   Same shape as every lesson: each step is { chapter, short, title, body[],
   callout, aside?, changes?, metrics, beats, scene }. `scene` is a view-snapshot
   consumed by db/modeling-roadmap-scene.js, drawn on the evolution canvas
   (engine/time2d.js).

   A Mastery & Review page: the learning journey as a left→right phase track —
   Foundations → ER & Relational → Normalization → Dimensional → NoSQL & Graph →
   Evolution & Scale → Product Analytics → Application Data Patterns — each step
   lighting the next stage; then an interview-prep track (Interview Center →
   targeted lessons → case studies → mock interview → quiz) in a suggested order. */

export const modelingRoadmapLesson = {
  id: 'modeling-roadmap',
  title: 'Modeling Roadmap',
  group: 'Mastery & Review',
  summary: 'Trace the whole course as one left-to-right journey: eight phases from first principles to product analytics and application data patterns, each naming what you can do once you reach it, then an interview-prep track that orders the lessons, the eight case studies, the mock interview and the quiz.',
  minutes: 12,
  level: 'intermediate',
  metrics: ['phases', 'entities', 'tables'],
  legend: [],
  goals: [
    { text: 'Foundations: data vs information, entities, attributes, abstraction', step: 0 },
    { text: 'ER & Relational, then Normalization up to BCNF and minimal covers', step: 1 },
    { text: 'Dimensional: facts at a grain, SCD types 0–7, OBTs and bridges', step: 3 },
    { text: 'NoSQL & Graph, then Evolution & Scale', step: 4 },
    { text: 'Product Analytics: events → sessions → active users → retention → funnels', step: 6 },
    { text: 'Application Data Patterns: ledgers, tenants, IDs, deletes, access, bookings, time', step: 7 },
    { text: 'Interview track: targeted lessons in three passes', step: 8 },
    { text: 'Then the case studies in order, a mock round and the quiz', step: 9 },
  ],

  check: {
    q: `You have a product-company data-modeling interview in two weeks and have finished the core path. You are rusty on window functions. Following the roadmap, what should you do <em>before</em> attempting the Music Streaming Plays case study?`,
    answer: 3,
    options: [
      { text: `Go straight to the mock interview, then use the cases to fix what went wrong.`, why: `The interview track puts the mock after the case studies: the mock is a rehearsal of what the cases practise, not a diagnostic to start from.` },
      { text: `Review Kimball · Inmon · Data Vault, since streaming plays need an enterprise core.`, why: `Architecture philosophy is not the gap here. A plays case is event data first; what it leans on is the analytics pass of the lesson review.` },
      { text: `Work through Application Data Patterns first, starting with Money & Ledgers.`, why: `Ledgers are the prep for the payments case. For a plays case the analytics lessons, and the window functions under them, matter more.` },
      { text: `Do the metric-SQL pass: SQL Patterns on the Model, then sessions, DAU/MAU and retention.`, why: `Right. The second review pass is metric SQL, and a plays case is event data first. Windows underpin sessionization, and DAU and retention build on the same user × day table.` },
    ],
  },

  steps: [
    { // 0 — FOUNDATIONS
      chapter: 'setup', short: 'Foundations',
      title: 'Phase 1 — Foundations',
      body: [
        `The journey starts before any table. <span class="term">Foundations</span> is learning to see <b>entities</b> (the things worth recording), their <b>attributes</b>, and the relationships between them, and to tell raw <em>data</em> from the <em>information</em> a model is meant to serve.`,
        `This is the abstraction phase: deciding what to represent and what to ignore. Get it wrong here and no later cleverness saves you. Everything downstream (tables, normal forms, stars, documents, event schemas, ledgers) is a way of writing down the entities you name now.`,
      ],
      callout: { kind: 'insight', text: 'A data model is a deliberate simplification. The first skill is not SQL; it is choosing which entities and attributes matter for the question at hand.' },
      aside: [
        { kind: 'practice', text: `The roadmap has eight phases and one interview track. Phases 1–6 are the core path; 7 and 8 apply it to product analytics and application data; the interview track at the end reuses all of them.` },
      ],
      metrics: { phases: 1, entities: 2, tables: 1 },
      beats: [
        { say: 'The roadmap is a track of eight phases; we start at the first.', show: ['Foundations'], para: 0,
          fx: [{ pulse: 'Foundations' }] },
        { say: 'Foundations: entities, their attributes, and what to leave out.', show: ['Foundations', 'First principles'], para: 0,
          fx: [{ fly: ['Foundations', 'First principles'], kind: 'read', label: 'entity' }] },
        { say: 'Abstraction decides what everything later writes down.', show: ['First principles'], para: 1,
          fx: [{ tag: ['First principles', 'what to ignore'], tone: 'info' }] },
      ],
      scene: { view: 'foundations', note: 'Stage 1 of 8 lit: Foundations, the entities, attributes and abstraction every later phase writes down.' },
    },
    { // 1 — ER & RELATIONAL
      chapter: 'solution', short: 'Relational',
      title: 'Phase 2 — ER & Relational',
      body: [
        `Next the entities become a <span class="term">relational schema</span>. Each entity is a table of typed columns; each relationship is carried by a <b>key</b>: a primary key to identify a row, a <b>foreign key</b> to point at another. Crow's-foot cardinality (1:1, 1:N, M:N) names how many relate to how many.`,
        `This is where a sketch becomes something a database can enforce. Referential integrity, nullability and uniqueness constraints turn your ER diagram into rules the engine keeps for you. Phase 8 comes back to exactly these tools: a ledger, a tenant boundary and a booking are all constraints.`,
      ],
      callout: { kind: 'tip', text: 'An ER diagram and a relational schema are the same picture at two altitudes. Keys are the whole trick: they are how rows in different tables find each other.' },
      metrics: { phases: 2, entities: 4, tables: 4 },
      beats: [
        { say: 'Phase 1 is done; phase 2 turns entities into tables.', show: ['Foundations', 'Relational'], para: 0,
          fx: [{ fly: ['Foundations', 'Relational'], kind: 'flush', label: 'tables' }] },
        { say: 'Primary keys identify rows; foreign keys point at other tables.', show: ['Relational', 'ER & Relational'], para: 0,
          fx: [{ pulse: 'ER & Relational' }, { tag: ['ER & Relational', 'PK · FK'], tone: 'info', at: 400 }] },
        { say: 'Constraints make the model enforceable, and phase 8 reuses them.', show: ['ER & Relational', 'App data'], para: 1,
          fx: [{ draw: ['Relational', 'App data'], tone: 'good' }] },
      ],
      scene: { view: 'relational', note: 'Stage 2 lit: ER & Relational, entities become tables joined by primary and foreign keys.' },
    },
    { // 2 — NORMALIZATION
      chapter: 'technique', short: 'Normalize',
      title: 'Phase 3 — Normalization',
      body: [
        `With tables in place, <span class="term">normalization</span> cleans them. Walking 1NF → 2NF → 3NF → BCNF, you split out every column that depends on something other than the whole key, until each fact is stored in <b>exactly one place</b>; BCNF adds that every determinant must be a candidate key.`,
        `The theory underneath is functional dependencies. A <b>minimal cover</b> (split right sides, strip extraneous left attributes, drop implied FDs) is the input to 3NF synthesis, which is always lossless and dependency-preserving; BCNF decomposition is always lossless but can lose an FD. The payoff is correctness; the cost is joins, and knowing when that cost is worth paying is what the next phases are about.`,
      ],
      callout: { kind: 'insight', text: 'Normalize for correct writes: the key, the whole key, and nothing but the key. More tables, fewer ways to be wrong.' },
      aside: [
        { kind: 'interview', text: `The BCNF lesson's interview line: “Decompose to BCNF; if that loses a dependency I must enforce, synthesize 3NF from a minimal cover instead.”` },
      ],
      metrics: { phases: 3, entities: 5, tables: 7 },
      beats: [
        { say: 'Phase 3: normalize until each fact lives in one place.', show: ['Normalize', 'Normalization'], para: 0,
          fx: [{ pulse: 'Normalize' }, { fly: ['Normalize', 'Normalization'], kind: 'flush', label: 'split', at: 400 }] },
        { say: 'BCNF: every determinant is a candidate key.', show: ['Normalization'], para: 0,
          fx: [{ tag: ['Normalization', 'BCNF'], tone: 'good' }] },
        { say: 'A minimal cover feeds 3NF synthesis: lossless and dependency-preserving.', show: ['Normalization'], para: 1,
          fx: [{ pulse: 'Normalization' }] },
        { say: 'The cost is joins, which is why the next phase exists.', show: ['Normalize', 'Dimensional'], para: 1,
          fx: [{ draw: ['Normalize', 'Dimensional'], tone: 'warn' }] },
      ],
      scene: { view: 'normalize', note: 'Stage 3 lit: Normalization, redundancy split out so each fact lives once; minimal covers feed 3NF synthesis.' },
    },
    { // 3 — DIMENSIONAL
      chapter: 'technique', short: 'Dimensional',
      title: 'Phase 4 — Dimensional',
      body: [
        `When reads dominate (analytics, dashboards, "sum this by that"), a fully normalized schema joins too much. <span class="term">Dimensional</span> modeling reshapes it: a central <b>fact</b> table of measurements at a declared <span class="term">grain</span>, surrounded by wide <b>dimension</b> tables you slice by. A star schema.`,
        `History is managed per attribute with <b>SCD types 0–7</b>, from Type 0 (retain the original) through Type 2 (a new versioned row) to Type 7 (a surrogate key for as-was and a durable key for as-is on the same fact). Late-arriving facts join the version effective on their event date. Around the star sit <b>One Big Tables</b>, pre-joined marts rebuilt from it, and <b>bridge tables</b> for many-to-many and ragged hierarchies.`,
      ],
      callout: { kind: 'tip', text: 'Dimensional is normalization run in reverse, on purpose. Facts and dimensions, chosen by grain, make the questions a warehouse must answer cheap to ask.' },
      aside: [
        { kind: 'practice', text: `Phase 7 depends on this phase more than any other: the event log is a transaction fact, a stored funnel is an accumulating snapshot, and a late user row becomes an inferred member. Revisit Fact Tables and Dimension Tables before starting it.` },
      ],
      metrics: { phases: 4, entities: 6, tables: 10 },
      beats: [
        { say: 'Phase 4 reshapes the model for reads: a star.', show: ['Dimensional', 'Dimensional modeling'], para: 0,
          fx: [{ fly: ['Dimensional', 'Dimensional modeling'], kind: 'read', label: 'star' }] },
        { say: 'Declare the grain, then the facts and dimensions around it.', show: ['Dimensional modeling'], para: 0,
          fx: [{ tag: ['Dimensional modeling', 'one row = ?'], tone: 'warn' }] },
        { say: 'History per attribute: SCD types 0 to 7, as-was and as-is.', show: ['Dimensional modeling'], para: 1,
          fx: [{ pulse: 'Dimensional modeling' }] },
        { say: 'This phase is the foundation for the analytics phase later on.', show: ['Dimensional', 'Analytics'], para: 1,
          fx: [{ draw: ['Dimensional', 'Analytics'], tone: 'good' }] },
      ],
      scene: { view: 'dimensional', note: 'Stage 4 lit: Dimensional, facts at a grain, SCD types 0–7, OBTs and bridges.' },
    },
    { // 4 — NOSQL & GRAPH
      chapter: 'technique', short: 'NoSQL',
      title: 'Phase 5 — NoSQL & Graph',
      body: [
        `Some workloads leave the relational model behind. <span class="term">NoSQL</span> stores model around the <b>access patterns</b> you know up front: documents nest related data in one record, wide-column stores key everything on a <b>partition key</b>, single-table design denormalizes toward the read.`,
        `With no joins to lean on, invariants move into writes: a condition expression makes a put create-once, a transaction writes a uniqueness item alongside the real one, a version attribute gives optimistic locking. <b>Graph</b> models go the other direction and make the relationship first-class: typed <b>edges</b> between <b>nodes</b> you traverse rather than join.`,
      ],
      callout: { kind: 'insight', text: 'NoSQL asks the queries first. You give up ad-hoc joins and general flexibility to buy scale and predictable, pattern-shaped reads.' },
      metrics: { phases: 5, entities: 7, tables: 12 },
      beats: [
        { say: 'Phase 5 models around the queries you know up front.', show: ['NoSQL', 'NoSQL & Graph'], para: 0,
          fx: [{ fly: ['NoSQL', 'NoSQL & Graph'], kind: 'read', label: 'query' }] },
        { say: 'Without joins, invariants live in conditional writes.', show: ['NoSQL & Graph'], para: 1,
          fx: [{ lock: 'NoSQL & Graph', label: 'condition' }] },
        { say: 'Graphs make relationships first-class edges.', show: ['NoSQL & Graph'], para: 1,
          fx: [{ pulse: 'NoSQL & Graph' }] },
      ],
      scene: { view: 'nosql', note: 'Stage 5 lit: NoSQL & Graph, access patterns, partition keys, conditional writes and first-class relationships.' },
    },
    { // 5 — EVOLUTION & SCALE
      chapter: 'technique', short: 'Evolution',
      title: 'Phase 6 — Evolution & Scale',
      body: [
        `No model stays still. <span class="term">Evolution &amp; Scale</span> is the phase that never ends: <b>expand/contract</b> migrations change shape without downtime, <b>temporal</b> and bitemporal designs keep history, CDC streams changes out, and partitioning carries data past one machine.`,
        `It is also the bridge to the product track. Append-only events, partitioning by date and change streams are exactly what the analytics phase builds on, and CDC reappears in phase 8 as one way to write an audit trail.`,
      ],
      callout: { kind: 'insight', text: 'The core path ends here, but the roadmap is a loop, not a line: a real system lives in several phases at once.' },
      metrics: { phases: 6, entities: 8, tables: 14 },
      beats: [
        { say: 'Phase 6 changes models safely and carries them past one machine.', show: ['Evolution', 'Evolution & Scale'], para: 0,
          fx: [{ fly: ['Evolution', 'Evolution & Scale'], kind: 'write', label: 'migrate' }] },
        { say: 'Expand/contract, temporal history, CDC and partitioning.', show: ['Evolution & Scale'], para: 0,
          fx: [{ pulse: 'Evolution & Scale' }] },
        { say: 'The core path is complete; two applied phases follow.', show: ['Foundations', 'Relational', 'Normalize', 'Dimensional', 'NoSQL', 'Evolution'], para: 1,
          fx: [{ sweep: ['Foundations', 'Relational', 'Normalize', 'Dimensional', 'NoSQL', 'Evolution'] }] },
      ],
      scene: { view: 'evolution', note: 'Stage 6 lit: Evolution & Scale, migrations, history, CDC and partitioning; the core path is complete.' },
    },
    { // 6 — PRODUCT ANALYTICS (phase 7)
      chapter: 'technique', short: 'Analytics',
      title: 'Phase 7 — Product Analytics',
      body: [
        `Phase 7 applies dimensional modeling to product events. Take it in this order. <b>Event &amp; Telemetry Schemas</b> first: one immutable event table, named from a tracking plan, partitioned by event date. Then the metrics built on it: <b>Sessionization</b> (the gap rule), <b>DAU / MAU &amp; Cumulative Tables</b> (a user × day table folded into an activity bitmap), <b>Retention &amp; Cohorts</b> (cohort ⋈ the same activity), <b>Funnel Analysis</b> and <b>A/B Experiment Data</b>.`,
        `Keep <b>SQL Patterns on the Model</b> open beside them: ROW_NUMBER, LAG, running sums and gaps-and-islands appear in every metric lesson. Finish with the operational trio that keeps the tables right: <b>Late Data &amp; Idempotent Loads</b>, <b>Lakehouse Table Formats</b> and <b>Data Contracts &amp; Quality</b>.`,
      ],
      callout: { kind: 'tip', text: 'Prerequisites from earlier phases: grain and fact-table types (phase 4), inferred members (phase 4), partitioning (phase 6). Everything in phase 7 is a query or a derived table over one event fact.' },
      aside: [
        { kind: 'interview', text: `Most product-company SQL screens come from this phase: sessionize an event table, compute DAU/MAU without rescanning 28 days, D7 retention with its definition stated first, a funnel where each step is a subset of the last, deduplicate events on event_id.` },
      ],
      changes: ['+ phase 7: Product Analytics (section 07)'],
      metrics: { phases: 7, entities: 9, tables: 17 },
      beats: [
        { say: 'Phase 7 applies the dimensional phase to product events.', show: ['Dimensional', 'Analytics'], para: 0,
          fx: [{ fly: ['Dimensional', 'Analytics'], kind: 'flush', label: 'facts' }] },
        { say: 'Start with the event table, then sessions, active users and retention.', show: ['Analytics', 'Product Analytics'], para: 0,
          fx: [{ fly: ['Analytics', 'Product Analytics'], kind: 'read', label: 'events' }, { pulse: 'Product Analytics', at: 700 }] },
        { say: 'Funnels and experiments are queries over the same event table.', show: ['Product Analytics'], para: 0,
          fx: [{ tag: ['Product Analytics', 'one event fact'], tone: 'info' }] },
        { say: 'SQL Patterns runs alongside; late data, lakehouse and contracts finish the phase.', show: ['Product Analytics', 'Analytics'], para: 1,
          fx: [{ pulse: 'Analytics' }] },
      ],
      scene: { view: 'analytics', note: 'Stage 7 lit: Product Analytics, from the event table through sessions, active users, retention, funnels and experiments to loads and tests.' },
    },
    { // 7 — APPLICATION DATA PATTERNS (phase 8)
      chapter: 'technique', short: 'App data',
      title: 'Phase 8 — Application Data Patterns',
      body: [
        `Phase 8 goes back to the transactional side with the constraints from phase 2. In catalog order: <b>Money &amp; Ledgers</b> (double entry, postings that sum to zero, idempotency keys), <b>Multi-Tenancy</b> (tenant_id first in every key), <b>ID Generation</b> (sequence, UUIDv4, UUIDv7/ULID, Snowflake), <b>Soft Delete, Audit &amp; GDPR</b>, <b>Polymorphism, EAV &amp; JSON</b>, <b>Permissions &amp; RBAC</b>, <b>Bookings &amp; Inventory</b> and <b>Time Zones &amp; Timestamps</b>.`,
        `The lessons stand alone, so the order is flexible, but two pairs reward being read together: Money &amp; Ledgers with Bookings &amp; Inventory (both use an idempotency key under a UNIQUE constraint), and Multi-Tenancy with ID Generation (moving a tenant to its own cell needs ids that cannot collide across databases, an ID-generation question).`,
      ],
      callout: { kind: 'tip', text: 'Prerequisites: Constraints & Triggers, Keys & Identifiers, Associative Entities and Supertype / Subtype from phases 1–2, and Partitioning and Hot Keys from phases 5–6.' },
      aside: [
        { kind: 'interview', text: `Backend-flavoured design rounds live here: “design a wallet”, “design hotel booking”, “design a multi-tenant SaaS model”, “model Google Docs sharing”, “store timestamps for a global app”. Most of these lessons close with an interview script or a model answer for their prompt.` },
      ],
      changes: ['+ phase 8: Application Data Patterns (section 08)'],
      metrics: { phases: 8, entities: 10, tables: 20 },
      beats: [
        { say: 'Phase 8 returns to transactional tables with the constraints from phase 2.', show: ['Relational', 'App data'], para: 0,
          fx: [{ fly: ['Relational', 'App data'], kind: 'write', label: 'constraints' }] },
        { say: 'Eight patterns: money, tenancy, IDs, deletes, shapes, access, bookings, time.', show: ['App data', 'App Data Patterns'], para: 0,
          fx: [{ fly: ['App data', 'App Data Patterns'], kind: 'read', label: 'patterns' }, { pulse: 'App Data Patterns', at: 700 }] },
        { say: 'Ledgers and bookings share one tool: an idempotency key under UNIQUE.', show: ['App Data Patterns'], para: 1,
          fx: [{ lock: 'App Data Patterns', label: 'UNIQUE key' }] },
        { say: 'All eight phases are lit; the interview track comes next.', show: [], para: 1,
          fx: [{ sweep: ['Foundations', 'Relational', 'Normalize', 'Dimensional', 'NoSQL', 'Evolution', 'Analytics', 'App data'] }] },
      ],
      scene: { view: 'apppatterns', note: 'Stage 8 lit: Application Data Patterns, ledgers, tenancy, IDs, deletes, flexible shapes, access, bookings and time.' },
    },
    { // 8 — INTERVIEW TRACK: TARGETED LESSONS
      chapter: 'solution', short: 'Interview prep',
      title: 'Interview track — review in three passes',
      body: [
        `Preparing for a product-company modeling round is a second walk through the same map, in a different order. Start at the <b>Interview Center</b>, which works one answer framework (clarify, entities and grain, OLTP, the star, the metric SQL, scale and change) on one prompt and shows how answers are scored. Then review in three passes.`,
        `<b>Model core</b>: Declaring the Grain, Surrogate vs Natural Keys, 3NF and BCNF, SCD Types 0–7, and the three fact-table types. <b>Metric SQL</b>: SQL Patterns on the Model, Sessionization, DAU / MAU &amp; Cumulative Tables, Retention &amp; Cohorts, Funnel Analysis. <b>App invariants</b>: Money &amp; Ledgers, Multi-Tenancy, Bookings &amp; Inventory, ID Generation, Time Zones &amp; Timestamps.`,
      ],
      callout: { kind: 'tip', text: 'Review by question type, not by section: what the model is (core), what you compute on it (metric SQL), what it must never allow (invariants).' },
      aside: [
        { kind: 'interview', text: `Every pass has the same opening move the lessons teach: state the grain or the unit, define the terms (what counts as active, which D7, which funnel window), then write the shape. Jumping straight to SQL is the most common miss the Retention lesson names.` },
      ],
      changes: ['+ interview track: Interview Center → lessons → cases → mock → quiz'],
      metrics: { phases: 8, entities: 10, tables: 20 },
      beats: [
        { say: 'With the eight phases done, a second track begins: interview prep.', show: ['Interview Center', 'Lessons', 'Case studies', 'Mock interview', 'Quiz'], para: 0,
          fx: [{ sweep: ['Interview Center', 'Lessons', 'Case studies', 'Mock interview', 'Quiz'] }] },
        { say: 'Start at the Interview Center: one framework, and how answers are scored.', show: ['Interview Center'], para: 0,
          fx: [{ pulse: 'Interview Center' }] },
        { say: 'Pass one: the model core, grain, keys, normal forms, SCD, fact types.', show: ['Lessons', 'Model core'], para: 1,
          fx: [{ fly: ['Lessons', 'Model core'], kind: 'read', label: 'pass 1' }] },
        { say: 'Pass two: the metric SQL, windows, sessions, DAU, retention, funnels.', show: ['Lessons', 'Metric SQL'], para: 1,
          fx: [{ fly: ['Lessons', 'Metric SQL'], kind: 'read', label: 'pass 2' }] },
        { say: 'Pass three: the invariants, money, tenancy, bookings, IDs, time.', show: ['Lessons', 'App invariants'], para: 1,
          fx: [{ fly: ['Lessons', 'App invariants'], kind: 'read', label: 'pass 3' }] },
      ],
      scene: { view: 'prep-lessons', note: 'The interview track: Interview Center done, the lesson review active in three passes.' },
    },
    { // 9 — INTERVIEW TRACK: CASES, MOCK, QUIZ
      chapter: 'insight', short: 'Cases & mock',
      title: 'Interview track — cases, mock, quiz',
      body: [
        `Then the eight <b>case studies</b>, in a suggested order. <b>E-commerce Orders</b> first, the most classic prompt; then the event-heavy products, <b>Music Streaming Plays</b>, <b>Social Feed &amp; Likes</b> and <b>Ad Clicks &amp; Attribution</b>; then the transactional ones, <b>Home-Rental Marketplace</b>, <b>Ride-Sharing Trips</b>, <b>Chat &amp; Messaging</b> and <b>Payments Platform</b>.`,
        `Finish with the <b>Mock Modeling Interview</b>, four rounds on one food-delivery app worked out loud, and the <b>Modeling Quiz</b>, 57 scenario questions in eight scored sets across the course. Whatever the mock or the quiz shows you are weak on, go back to that lesson and loop.`,
      ],
      callout: { kind: 'insight', text: 'Order matters less than doing each case before reading its answer. Attempt the design yourself first, then compare.' },
      aside: [
        { kind: 'practice', text: `The order is a suggestion, not a dependency: each case stands alone. If your interview is for an analytics-engineering role, weight the first four; for a backend role, the last four.` },
      ],
      metrics: { phases: 8, entities: 10, tables: 20 },
      beats: [
        { say: 'Lesson review done; the case studies come next.', show: ['Lessons', 'Case studies'], para: 0,
          fx: [{ fly: ['Lessons', 'Case studies'], kind: 'flush', label: 'practise' }] },
        { say: 'Cases 1–4: the classic orders prompt, then event-heavy products.', show: ['Case studies', 'Cases 1–4'], para: 0,
          fx: [{ pulse: 'Cases 1–4' }] },
        { say: 'Cases 5–8: transactional products, rentals, trips, messages, payments.', show: ['Case studies', 'Cases 5–8'], para: 0,
          fx: [{ pulse: 'Cases 5–8' }, { tag: ['Cases 5–8', 'phases 2 + 8'], tone: 'info', at: 400 }] },
        { say: 'Then rehearse: the mock interview out loud, then the quiz.', show: ['Mock interview', 'Quiz', 'Then rehearse'], para: 1,
          fx: [{ sweep: ['Mock interview', 'Quiz'] }, { pulse: 'Then rehearse', at: 600 }] },
        { say: 'Weak spots send you back to the lessons: a loop, not a line.', show: ['Quiz', 'Lessons'], para: 1,
          fx: [{ draw: ['Quiz', 'Lessons'], tone: 'warn' }] },
      ],
      scene: { view: 'prep-cases', note: 'The interview track: case studies active, in a suggested order, then the mock interview and the quiz.' },
    },
    { // 10 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The whole roadmap',
      body: [
        `Look back along the tracks and the whole roadmap is visible at once. The core path (foundations, relational, normalization, dimensional, NoSQL, evolution) teaches the shapes. The product track (analytics and application patterns) applies them to the events and invariants real products run on. The interview track rehearses all of it against prompts.`,
        `You do not walk it once. A mature system lives in several phases at the same time, and you revisit stages as its needs change: a ledger is phase 2 and phase 8, a cumulative table is phase 4 and phase 7. That fluent back-and-forth across the phases is mastery.`,
      ],
      callout: { kind: 'insight', text: 'Eight phases, one interview track, and a loop back whenever a weak spot shows up.' },
      metrics: { phases: 8, entities: 10, tables: 20 },
      beats: [
        { say: 'The core path: six phases that teach the shapes.', show: ['Foundations', 'Relational', 'Normalize', 'Dimensional', 'NoSQL', 'Evolution', 'Core path'], para: 0,
          fx: [{ sweep: ['Foundations', 'Relational', 'Normalize', 'Dimensional', 'NoSQL', 'Evolution'] }] },
        { say: 'The product track applies them: analytics and app data.', show: ['Analytics', 'App data', 'Product track'], para: 0,
          fx: [{ sweep: ['Analytics', 'App data'] }, { pulse: 'Product track', at: 500 }] },
        { say: 'The interview track rehearses it all against prompts.', show: ['Interview Center', 'Lessons', 'Case studies', 'Mock interview', 'Quiz', 'Interview track'], para: 0,
          fx: [{ sweep: ['Interview Center', 'Lessons', 'Case studies', 'Mock interview', 'Quiz'] }] },
        { say: 'A ledger is phase 2 and phase 8: you revisit phases, not finish them.', show: ['Relational', 'App data'], para: 1,
          fx: [{ draw: ['App data', 'Relational'], tone: 'good' }] },
      ],
      scene: { view: 'recap', note: 'All eight phases and the interview track complete: the full roadmap, walked end to end.' },
    },
  ],
};
