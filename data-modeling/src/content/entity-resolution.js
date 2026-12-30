/* content/entity-resolution.js — "Entity Resolution", as DATA. The same real-world
   entity shows up as many records across sources; resolution decides which refer to
   the same thing and MERGES them into one canonical node that inherits all of the
   duplicates' edges. Its scene lives on the graph canvas (engine/graph2d.js). */

export const entityResolutionLesson = {
  id: 'entity-resolution',
  title: 'Entity Resolution',
  group: 'Graph & Semantic Models',
  summary: 'The same real-world entity appears as many records — J. Smith, John Smith, jsmith@… — across sources. Entity resolution scores which records match, merges them into one canonical golden node, and in a graph that merged node inherits every edge of its duplicates.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['entities', 'duplication', 'matches', 'edges'],
  legend: [],
  goals: [
    { text: 'One real entity appears as many records across sources', step: 0 },
    { text: 'Blocking groups likely-matching candidates cheaply before scoring', step: 1 },
    { text: 'Similarity scoring compares records against a match threshold', step: 2 },
    { text: 'Matches merge into one canonical golden record', step: 3 },
    { text: 'The merged node inherits all of its duplicates’ edges', step: 4 },
    { text: 'Resolve to one node so relationships converge and counts are true', step: 5 },
  ],

  check: {
    q: `Your pipeline blocks on exact ZIP code, then scores pairs against a 0.9 threshold. A known duplicate is missed because one copy has a mistyped ZIP. You lower the threshold to 0.7. What happens to that pair?`,
    answer: 1,
    options: [
      { text: `It is now merged, because a lower threshold accepts weaker matches.`, why: `The threshold only applies to pairs that are scored. These two records sit in different blocks, so they are never compared at all.` },
      { text: `It is still missed: blocking kept the two records apart before scoring.`, why: `Right. Blocking sets the ceiling on recall. The fix is a looser or additional blocking rule (for example on surname), not a different threshold.` },
      { text: `It lands in the review band between the two thresholds.`, why: `Only pairs that are scored can land in the review band. The pair never reaches the scorer because blocking separated it.` },
      { text: `It is still missed, because fuzzy scoring cannot tolerate a typo in the ZIP.`, why: `Scoring compares fields fuzzily and could handle a small typo. The pair is lost earlier, at the blocking step, which uses the exact ZIP.` },
    ],
  },

  steps: [
    { // 0 PROBLEM — duplicates
      chapter: 'problem', short: 'Many records, one person',
      title: 'The same entity, many records',
      body: [
        `Pull customers from three systems and the same person arrives three times: <code>J. Smith</code> from billing, <code>John Smith</code> from support, <code>jsmith@acme.co</code> from the mailing list. They are <b>one real entity</b> wearing three records — different spellings, missing fields, a typo in the ZIP — and nothing links them.`,
        `<span class="term">Entity resolution</span> (also record linkage, or dedup) is the task of deciding <em>which records refer to the same real-world thing</em> and collapsing them. Left unresolved, you double-count customers, split a person's history, and send the same email twice.`,
      ],
      callout: { kind: 'warn', text: 'Duplicates are not bad data — they are the same entity seen through different sources. Until you resolve them, every count and relationship is split.' },
      aside: [
        { kind: 'practice', text: `Record linkage is a formal discipline — the <span class="term">Fellegi–Sunter</span> model (1969) formalized probabilistic matching, and open-source tools implement it: <code>Splink</code> (built at the UK Ministry of Justice) scales it across Spark or DuckDB, and Python's <code>Dedupe</code> learns match weights from labeled example pairs. You rarely hand-code the scorer anymore.` },
        { kind: 'gotcha', text: `A deterministic <code>JOIN ON email</code> looks like dedup but silently misses every typo, nickname and stale address — exactly the cases that <em>create</em> duplicates. An exact key catches the easy matches and leaves the hard ones, so a "deduped" table joined that way is still full of split entities.` },
      ],
      metrics: { entities: 2, duplication: 3, matches: 0, edges: 4 },
      scene: { view: 'duplicates', note: 'J. Smith, John Smith and jsmith@acme.co — three records that are really one person, with differing fields.' },
    },
    { // 1 TECHNIQUE — blocking
      chapter: 'technique', short: 'Blocking',
      title: 'Blocking narrows the candidates',
      body: [
        `Comparing every record to every other is <code>O(n²)</code> — impossible at scale. <span class="term">Blocking</span> cuts it down first: group records by a cheap key — same last name, same email domain, same ZIP prefix — and only compare records that land in the <b>same block</b>. Two records that share no block are assumed not to match and are never scored.`,
        `Blocking trades a little recall for an enormous speedup: it turns a quadratic comparison into many tiny ones. The art is choosing a block key loose enough to keep true matches together (<code>Smith</code>) but tight enough to shrink the candidate set.`,
      ],
      callout: { kind: 'tip', text: 'Blocking groups candidates by a cheap key and only compares within a group — turning an O(n²) all-pairs scan into a handful of small ones.' },
      aside: [
        { kind: 'practice', text: `Blocking has named strategies: a <b>standard blocking key</b> (first few letters of surname + ZIP), the <em>sorted-neighborhood</em> method (sort by a key, slide a fixed window), and <span class="term">locality-sensitive hashing</span> for fuzzy keys. Splink calls these "blocking rules" and you combine several, so a true match survives if <em>any one</em> key agrees.` },
        { kind: 'gotcha', text: `A single tight blocking key is a silent recall killer — block on exact ZIP and every record with a mistyped ZIP is never compared, so its duplicate is lost before scoring runs. Blocking sets the <em>ceiling</em> on recall; no threshold tuning downstream can recover a pair the blocks kept apart.` },
      ],
      metrics: { entities: 2, duplication: 3, matches: 0, edges: 4 },
      scene: { view: 'blocking', note: 'Records grouped into a block by last name "Smith"; only records inside the same block are compared.' },
    },
    { // 2 TECHNIQUE — scoring
      chapter: 'technique', short: 'Similarity score',
      title: 'Score the pair against a threshold',
      body: [
        `Within a block, each candidate pair gets a <span class="term">similarity score</span>. Fields are compared fuzzily — edit distance on names (<code>J. Smith</code> ≈ <code>John Smith</code>), exact match on normalised email, token overlap on address — and the per-field similarities combine into one number, say <code>0.94</code>.`,
        `Compare that to a <b>match threshold</b>: above it, the pair is a match; below a lower bound, a non-match; in between, a "maybe" flagged for human review. The threshold is the dial between <em>false merges</em> (collapsing two different people) and <em>missed merges</em> (leaving a duplicate), and you tune it to the cost of each mistake.`,
      ],
      callout: { kind: 'insight', text: 'Similarity scoring fuzzy-matches fields into one score, compared to a threshold: above = match, below = not, the band between = review.' },
      aside: [
        { kind: 'tryit', text: `Try the scorer in Postgres with the <code>pg_trgm</code> extension: <code>SELECT similarity('John Smith', 'J. Smith');</code> returns a trigram-overlap score between 0 and 1 you can threshold, and the <code>%</code> operator (<code>WHERE name % 'jon smith'</code>) gives an indexable fuzzy match — a blocking-plus-scoring primitive in one operator.` },
        { kind: 'gotcha', text: `One global threshold hides that fields carry very different evidence — a shared email is near-certain, a shared "Smith" is almost none. The Fellegi–Sunter answer is per-field <em>match weights</em> (from how often a value agrees by chance) summed into one score; a flat "average the similarities" rule over-trusts common values like frequent surnames.` },
      ],
      metrics: { entities: 2, duplication: 3, matches: 1, edges: 4 },
      scene: { view: 'score', note: 'The pair (J. Smith, John Smith) scores 0.94 against a 0.85 threshold — above the line, so it is a match.' },
    },
    { // 3 SOLUTION — merge / golden record
      chapter: 'solution', short: 'Merge to golden',
      title: 'Merge matches into a golden record',
      body: [
        `Records that match are <b>merged</b> into one <span class="term">canonical</span> node — the <em>golden record</em>. Merging is also <b>transitive</b>: if A matches B and B matches C, all three collapse into a single entity, even if A and C were never directly compared. The golden record keeps the best value per field (the most complete name, the verified email) with provenance back to each source.`,
        `The result is <b>one node per real-world entity</b>. Three customer rows become one <code>Customer</code> with a stable id; the duplicates are retired but remembered. Downstream, a "customer count" is finally the count of <em>people</em>, not of rows.`,
      ],
      callout: { kind: 'insight', text: 'A match merges records into one golden record; matches chain transitively. Keep the best field values plus provenance to every source.' },
      aside: [
        { kind: 'practice', text: `Choosing the golden value per field is <span class="term">survivorship</span>, and it has explicit rules: most-recent-wins (by source timestamp), most-trusted-source-wins, or longest/most-complete value. Master-data tools like <code>Informatica MDM</code> and <code>Reltio</code> make these survivorship rules configuration rather than ad-hoc code.` },
        { kind: 'gotcha', text: `Transitive merging is double-edged: if A≈B and B≈C both just squeak over the threshold, A and C collapse together even if they are genuinely different people — one weak link chains two distinct entities into one. A single over-merge is often far costlier than a missed match, because untangling a merged node is painful.` },
      ],
      metrics: { entities: 1, duplication: 0, matches: 1, edges: 4 },
      scene: { view: 'merge', note: 'J. Smith and John Smith pull together into one canonical golden record with the best value kept per field.' },
    },
    { // 4 TECHNIQUE — edges converge
      chapter: 'technique', short: 'Edges converge',
      title: 'The merged node inherits all edges',
      body: [
        `In a graph, merging does something a flat table cannot: the canonical node <b>inherits every edge of its duplicates</b>. Billing's <code>J. Smith</code> had a <code>:PLACED</code> order; support's <code>John Smith</code> had an <code>:OPENED</code> ticket; the mailing-list record was <code>:SUBSCRIBED</code>. After the merge, all three edges hang off the <em>one</em> golden node.`,
        `The relationships <b>converge</b>. Suddenly you can see that the person who filed the angry ticket is also your biggest order — a connection that was invisible while their history was shattered across three nodes. Resolution does not just dedupe records; it <em>reconnects</em> the graph.`,
      ],
      callout: { kind: 'tip', text: 'When duplicates merge, their edges move to the golden node — so relationships that were split across copies finally converge on one entity.' },
      aside: [
        { kind: 'tryit', text: `In Neo4j this edge-inheritance is one call: <code>apoc.refactor.mergeNodes([a, b], {properties: 'combine'})</code> moves every relationship of the duplicates onto one surviving node and combines their properties — the graph-native version of survivorship plus edge union, instead of hand-rewriting foreign keys.` },
        { kind: 'gotcha', text: `Edge inheritance can manufacture false relationships: merge two people wrongly and the golden node now <code>:PLACED</code> orders and <code>:OPENED</code> tickets that belong to different humans — a confidently wrong, well-connected entity. A bad merge in a graph doesn't just duplicate a row, it cross-wires histories that are very hard to split back apart.` },
      ],
      metrics: { entities: 1, duplication: 0, matches: 1, edges: 3 },
      scene: { view: 'golden', note: 'The golden node carries the union of the duplicates’ edges — :PLACED, :OPENED and :SUBSCRIBED all converge.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'One node per entity',
      title: 'Resolve to one node, reconnect the graph',
      body: [
        `Entity resolution turns many records of the same thing into <b>one canonical node</b>. The pipeline is a chain: <em>block</em> to shrink the candidates, <em>score</em> each pair's similarity against a <em>threshold</em>, <em>merge</em> matches transitively into a golden record, and let that record <em>inherit the union of every duplicate's edges</em>.`,
        `The payoff is twofold: counts become true (one customer, not three) and the graph <b>reconnects</b> — relationships scattered across copies converge on a single entity, revealing links that were hidden. This is the cleanup step that makes a knowledge graph trustworthy: one node per real-world thing, with all of its history attached.`,
      ],
      callout: { kind: 'insight', text: 'Block, score, merge, inherit edges. One node per real entity makes counts honest and pulls split relationships back together.' },
      aside: [
        { kind: 'practice', text: `The full pipeline is a standard stack: block → compare (string-similarity features) → classify the pair (Fellegi–Sunter or a trained model) → cluster by <span class="term">connected components</span> → apply survivorship. <code>Splink</code> runs exactly this at scale on DuckDB or Spark; <code>AWS Entity Resolution</code> packages a managed version of it.` },
        { kind: 'gotcha', text: `Entity resolution is never "done" — it is probabilistic, so every threshold ships some false merges and some missed ones, and new data reopens old decisions. Treat golden records as a maintained, revisable layer with provenance back to each source, not a one-time cleanup you run and forget.` },
      ],
      metrics: { entities: 1, duplication: 0, matches: 1, edges: 3 },
      scene: { view: 'recap', note: 'Block → score → merge → inherit: duplicates resolve to one golden node whose edges are the union of theirs.' },
    },
  ],
};
