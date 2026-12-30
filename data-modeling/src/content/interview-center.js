/* content/interview-center.js — the "Interview Center" lesson, as DATA.
   Same shape as content/normalization-lab.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/interview-center-scene.js.

   A Mastery & Review page: a map of what data-modeling interviews actually test,
   one area per step — normalization & anomalies, keys & identity, relationships
   & cardinality, dimensional / warehouse, NoSQL / access patterns, evolution &
   scale. Each step lists a few sample questions and names the signal the
   interviewer is really checking for. No stat tiles. */

export const interviewCenterLesson = {
  id: 'interview-center',
  title: 'Interview Center',
  group: 'Mastery & Review',
  summary: 'A map of what data-modeling interviews actually test, by area — normalization, keys, cardinality, warehouse design, NoSQL access patterns, and schema evolution. Each area lists the questions you will hear and the signal behind them.',
  minutes: 8,
  level: 'intermediate',
  metrics: [],
  legend: [],
  goals: [
    { text: 'Normalization & anomalies — show you reason about dependencies', step: 0 },
    { text: 'Keys & identity — natural vs surrogate, and why', step: 1 },
    { text: 'Relationships & cardinality — resolve an M:N cleanly', step: 2 },
    { text: 'Dimensional / warehouse — facts, dimensions, grain', step: 3 },
    { text: 'NoSQL / access patterns — design from the queries', step: 4 },
    { text: 'Evolution & scale — change a live schema safely', step: 5 },
  ],

  steps: [
    { // 0 — normalization
      chapter: 'setup', short: 'Normalization',
      title: 'Normalization & anomalies',
      body: [
        `The most common opener is a <em>redundant table</em> and the words "what's wrong with this?". Expect: <b>walk me through 1NF→3NF</b>; <b>what is a transitive dependency?</b>; <b>which anomaly does this column cause?</b>; <b>when would you denormalize?</b> They want to see you name <span class="term">update, insert and delete anomalies</span> on a concrete table, not recite definitions.`,
        `The signal underneath is whether you reason about <span class="term">functional dependencies</span> — which column determines which — rather than memorising rules. A strong answer decomposes the table out loud, then volunteers the cost (joins) and when denormalization earns it back.`,
      ],
      callout: { kind: 'tip', text: 'What they’re really checking: can you spot a fact stored in two places and name the anomaly it causes — then undo it by decomposition?' },
      metrics: {},
      scene: { view: 'normalization', note: 'Area: normalization & anomalies — reason about dependencies, name the anomaly, decompose.' },
    },
    { // 1 — keys & identity
      chapter: 'technique', short: 'Keys',
      title: 'Keys & identity',
      body: [
        `Identity questions test whether you know <em>what makes a row a row</em>. Expect: <b>natural vs surrogate key — which and why?</b>; <b>what is a composite key?</b>; <b>can a primary key change?</b>; <b>what does a foreign key guarantee?</b> The trap is answering "surrogate, always" — the signal is knowing the trade-off.`,
        `A strong answer ties the choice to stability and <span class="term">referential integrity</span>: a surrogate stays constant through business change and keeps foreign keys from churning, while a natural key carries meaning and needs no extra join. Bonus points for connecting surrogates to dimension <span class="term">versioning</span>.`,
      ],
      callout: { kind: 'tip', text: 'What they’re really checking: do you understand identity as a design choice — stability, uniqueness, and what a foreign key enforces — not a default?' },
      metrics: {},
      scene: { view: 'keys', note: 'Area: keys & identity — natural vs surrogate, composite keys, referential integrity.' },
    },
    { // 2 — relationships & cardinality
      chapter: 'technique', short: 'Relationships',
      title: 'Relationships & cardinality',
      body: [
        `Here they hand you two entities and ask you to connect them. Expect: <b>is this 1:1, 1:N, or M:N?</b>; <b>how do you model a many-to-many?</b>; <b>where does the foreign key go?</b>; <b>draw the crow's foot.</b> The classic is a students↔courses or orders↔products pair that is secretly <span class="term">many-to-many</span>.`,
        `The signal is whether you reach for a <span class="term">junction table</span> without being told — resolving <code>M:N</code> into two <code>1:N</code> relationships through a new table that can also carry its own attributes (a grade, a quantity). Putting the FK on the "many" side and reading cardinality off a diagram should be automatic.`,
      ],
      callout: { kind: 'tip', text: 'What they’re really checking: do you recognise an M:N on sight and resolve it into a junction table — and know which side holds the foreign key?' },
      metrics: {},
      scene: { view: 'relationships', note: 'Area: relationships & cardinality — read 1:1 / 1:N / M:N, resolve M:N with a junction table.' },
    },
    { // 3 — dimensional / warehouse
      chapter: 'technique', short: 'Dimensional',
      title: 'Dimensional / warehouse',
      body: [
        `Analytics-leaning roles probe <span class="term">dimensional modeling</span>. Expect: <b>fact vs dimension?</b>; <b>what is the grain of this fact table?</b>; <b>star vs snowflake?</b>; <b>handle a changing attribute — which SCD type?</b> The question behind all of them is whether you design for <em>reads</em> differently than for writes.`,
        `A strong answer fixes the <span class="term">grain</span> first — what one fact row means — then surrounds it with conformed dimensions and chooses an <span class="term">SCD</span> type per attribute by the history a report must tell. Knowing when a star beats a normalized model (and why) is the headline signal.`,
      ],
      callout: { kind: 'tip', text: 'What they’re really checking: can you state the grain of a fact table in one sentence and pick an SCD type by the history a report needs?' },
      metrics: {},
      scene: { view: 'dimensional', note: 'Area: dimensional / warehouse — fact vs dimension, grain, star vs snowflake, SCD type.' },
    },
    { // 4 — NoSQL / access patterns
      chapter: 'technique', short: 'NoSQL',
      title: 'NoSQL / access patterns',
      body: [
        `NoSQL questions flip the relational instinct. Expect: <b>how would you model this in DynamoDB?</b>; <b>what are your access patterns?</b>; <b>single-table or many?</b>; <b>partition key and sort key — what goes where?</b> Anyone who starts by normalizing has already missed the point.`,
        `The signal is <span class="term">access-pattern-first</span> thinking: list the queries the app must serve, then shape partition and sort keys so each is a single lookup — co-locating related items into one <span class="term">item collection</span>. Naming the hot-partition risk and when duplication is the right call seals it.`,
      ],
      callout: { kind: 'tip', text: 'What they’re really checking: do you start from the queries, not the entities — shaping keys so each access pattern is one request?' },
      metrics: {},
      scene: { view: 'nosql', note: 'Area: NoSQL / access patterns — list the queries first, shape keys so each is one lookup.' },
    },
    { // 5 — evolution & scale / recap
      chapter: 'recap', short: 'Evolution',
      title: 'Evolution & scale',
      body: [
        `The senior-leaning close is change under load. Expect: <b>how do you add a NOT NULL column with zero downtime?</b>; <b>rename a column safely?</b>; <b>what is expand/contract?</b>; <b>how do you shard — and what breaks?</b> They are testing whether you can change a schema that is <em>already serving traffic</em>.`,
        `The signal is <span class="term">backward compatibility</span>: every intermediate state must be readable and writable by both old and new code. A strong answer walks the <span class="term">expand/contract</span> sequence, mentions backfills and dual-writes, and names the scaling trade-off — a shard key that spreads load but makes cross-shard joins and transactions expensive.`,
      ],
      callout: { kind: 'insight', text: 'What they’re really checking: can you evolve a live schema in backward-compatible steps — expand, backfill, contract — and reason about the limits of scale?' },
      metrics: {},
      scene: { view: 'recap', note: 'Area: evolution & scale — expand/contract, backfills, sharding trade-offs. The six areas together.' },
    },
  ],
};
