/* content/inmon-vs-kimball.js — "Inmon vs Kimball" as DATA. The two classic
   enterprise data-warehouse philosophies: a central normalized EDW feeding marts
   (top-down) versus conformed dimensional marts tied by a bus matrix (bottom-up). */

export const inmonVsKimballLesson = {
  id: 'inmon-vs-kimball',
  title: 'Inmon vs Kimball',
  group: 'Evolution, Time & Scale',
  summary: 'Two enterprise warehouse philosophies answer the same question differently: Inmon builds a central normalized enterprise warehouse first and derives dimensional marts from it, while Kimball builds conformed dimensional marts first and lets the warehouse emerge as their union. The choice shapes how a model grows across the whole organization.',
  minutes: 7,
  level: 'advanced',
  metrics: ['tables', 'redundancy', 'latency'],
  legend: [],
  goals: [
    { text: 'One organization, many sources — where does the integrated model live?', step: 0 },
    { text: 'Inmon: a central 3NF enterprise warehouse is the single source of truth', step: 1 },
    { text: 'Kimball: conformed dimensional marts come first, tied by a bus matrix', step: 2 },
    { text: 'Integration-first is consistent but slow; mart-first is fast but risks silos', step: 3 },
    { text: 'Modern stacks blend them — a normalized core feeding Kimball-style marts', step: 4 },
    { text: 'Pick by what you must protect: enterprise consistency or time-to-value', step: 5 },
  ],

  check: {
    q: `A company took the Kimball route. The sales team and the support team each built their own <code>dim_customer</code>, and the two marts now report different customer counts. What went wrong?`,
    answer: 0,
    options: [
      { text: `Conformance was not enforced: both marts should reuse one conformed <code>dim_customer</code> from the bus matrix.`, why: `Right. Kimball marts stay consistent only through shared, conformed dimensions. That is a discipline the teams have to keep, and skipping it produces exactly these silos.` },
      { text: `Denormalized dimensions always drift, so the only fix is an Inmon 3NF warehouse.`, why: `Inmon is one route, but Kimball has its own answer: conformed dimensions. The failure was skipping conformance, not denormalizing.` },
      { text: `The bus matrix enforces conformance automatically, so one team must have bypassed it.`, why: `The bus matrix is a discipline, not a feature. Nothing enforces it, which is why two teams could build two dimensions.` },
      { text: `Nothing: each mart should own a <code>dim_customer</code> shaped for its process, so different counts are expected.`, why: `Separate dimensions per mart are the silos Kimball is meant to prevent. The warehouse is meant to be the union of marts that agree.` },
    ],
  },

  steps: [
    { // 0 SETUP — the question
      chapter: 'setup', short: 'The central question',
      title: 'Where does the integrated model live?',
      body: [
        `An enterprise has orders in one system, customers in another, shipments in a third. Analytics needs them <b>joined and consistent</b> — one agreed definition of a customer, one revenue number. The warehouse is where that integration happens, but <em>in what order do you build it?</em>`,
        `Two schools answer differently. <span class="term">Bill Inmon</span> says build the integrated enterprise model first, then serve departments from it. <span class="term">Ralph Kimball</span> says build the departmental answers first and make them agree as you go. Same goal — one trustworthy analytical model — opposite directions of travel.`,
      ],
      callout: { kind: 'insight', text: 'Inmon and Kimball both want one integrated analytical model. They disagree on whether you build the enterprise core first or the business marts first.' },
      aside: [
        { kind: 'practice', text: `Both camps are named for real, foundational books — Inmon's <em>Building the Data Warehouse</em> and Kimball's <em>The Data Warehouse Toolkit</em>. The debate predates the cloud but still shapes how a <code>dbt</code> project is layered today.` },
        { kind: 'gotcha', text: `The choice isn't academic — it fixes <b>who integrates the data</b> (a central team vs each mart's team) and how long before the first dashboard ships. That org-and-timing trade is the real decision under the modeling one.` },
      ],
      metrics: { tables: 0, redundancy: 0, latency: 0 },
      scene: { view: 'question', note: 'The two philosophies side by side: build the integrated enterprise core first (Inmon) or the business marts first (Kimball)?' },
    },
    { // 1 TECHNIQUE — Inmon top-down
      chapter: 'technique', short: 'Inmon — top-down',
      title: 'A central normalized warehouse as the source of truth',
      body: [
        `Inmon's <b>top-down</b> approach centres his <span class="term">Corporate Information Factory</span> on a single, subject-oriented, <b>normalized (3NF)</b> enterprise data warehouse that integrates every source into one non-redundant model. Nothing is duplicated; every fact has exactly one authoritative home.`,
        `Departmental <b>data marts</b> — dimensional star schemas for finance, marketing, ops — are then <em>derived downstream</em> from that core. Because they all descend from the same integrated warehouse, they are consistent by construction. The cost is up front: you must model the whole enterprise before the first dashboard ships.`,
      ],
      callout: { kind: 'tip', text: 'Inmon: integrate first in a normalized 3NF warehouse, then spin dimensional marts off it. One source of truth, consistency by construction.' },
      aside: [
        { kind: 'practice', text: `Inmon's enterprise warehouse is normalized to <span class="term">3NF</span> — one authoritative home per fact — and marts are derived stars off it. Today that normalized core is often a <span class="term">Data Vault</span> or a <code>dbt</code> staging-plus-core layer.` },
        { kind: 'gotcha', text: `The trade-off: modeling the whole enterprise before shipping delays time-to-value by months. Inmon pays off where governance and one-definition-of-truth <b>outrank speed</b> — regulated industries with many overlapping sources.` },
      ],
      metrics: { tables: 48, redundancy: 3, latency: 900 },
      scene: { view: 'inmon', note: 'Top-down: sources integrate into one normalized EDW, which then feeds derived dimensional marts downstream.' },
    },
    { // 2 TECHNIQUE — Kimball bottom-up
      chapter: 'technique', short: 'Kimball — bottom-up',
      title: 'Dimensional marts first, tied by a bus matrix',
      body: [
        `Kimball's <b>bottom-up</b> approach builds <span class="term">dimensional marts</span> first: a star schema per business process (sales, inventory), each a fact table surrounded by dimensions. You ship a working, query-friendly mart in weeks, not years.`,
        `The marts stay coherent through <b>conformed dimensions</b> and a <span class="term">bus matrix</span>: a shared <code>customer</code>, <code>date</code> and <code>product</code> dimension reused identically across every mart. The enterprise warehouse is not built separately — it <em>is</em> the union of conformed marts. Fast value, but conformance is a discipline you must enforce or marts drift into silos.`,
      ],
      callout: { kind: 'tip', text: 'Kimball: build star-schema marts fast, keep them aligned with conformed dimensions on a bus matrix. The warehouse is the sum of the marts.' },
      aside: [
        { kind: 'tryit', text: `A Kimball mart is a star: <code>fact_sales</code> (grain = one order line) surrounded by <code>dim_customer</code>, <code>dim_date</code>, <code>dim_product</code>. <em>Conformed</em> means <code>dim_customer</code> is identical across every mart that references it.` },
        { kind: 'gotcha', text: `The bus matrix is a <b>discipline, not a feature</b> — nothing enforces conformance automatically. Let two teams build their own <code>dim_customer</code> and you get exactly the silos Kimball is meant to prevent.` },
      ],
      metrics: { tables: 22, redundancy: 35, latency: 120 },
      scene: { view: 'kimball', note: 'Bottom-up: dimensional marts are built first and tied together by conformed dimensions on a shared bus matrix.' },
    },
    { // 3 TRADEOFF
      chapter: 'tradeoff', short: 'Consistency vs speed',
      title: 'Integration-first vs value-first',
      body: [
        `The trade-off is direct. Inmon buys <b>enterprise consistency and low redundancy</b> — a normalized core means one definition of everything — at the price of a <b>slow, expensive start</b> and heavier joins for query users. Kimball buys <b>fast business value and query-friendly stars</b> at the price of <b>controlled redundancy</b> and a real <em>risk of silos</em> if conformance slips.`,
        `Neither is wrong; they protect different things. Choose Inmon when enterprise-wide consistency and governance dominate (regulated, many overlapping sources). Choose Kimball when time-to-value and analyst usability dominate. The metrics tell the story: fewer, non-redundant tables and higher latency to first value for Inmon; more denormalized tables and fast delivery for Kimball.`,
      ],
      callout: { kind: 'warn', text: 'Inmon risks a long build before any value lands; Kimball risks inconsistent silos if conformed dimensions are not enforced. Pick the risk you can manage.' },
      aside: [
        { kind: 'practice', text: `Kimball's <em>controlled redundancy</em> — denormalized dimensions — is what makes star-schema queries fast and analyst-friendly, with far fewer joins than a 3NF core. Inmon pushes that same denormalization downstream into the derived marts instead.` },
        { kind: 'gotcha', text: `Neither number is free: Inmon's low redundancy means <b>more joins per query</b>; Kimball's fast stars mean <b>duplicated dimension data</b> to keep conformed. Pick the cost your team can actually manage day to day.` },
      ],
      metrics: { tables: 35, redundancy: 20, latency: 400 },
      scene: { view: 'compare', note: 'The pros and cons side by side: consistency and low redundancy versus speed and query-friendliness.' },
    },
    { // 4 TECHNIQUE — hybrid
      chapter: 'technique', short: 'The modern blend',
      title: 'Most real stacks combine both',
      body: [
        `In practice the two converge. A common modern pattern keeps a <b>normalized, integrated core</b> — often a <span class="term">Data Vault</span> or a cleaned staging layer — as the governed source of truth, and then builds <b>Kimball-style dimensional marts</b> on top for consumption. Integration-first <em>and</em> dimensional serving.</span>`,
        `Cloud lakehouses formalize this as layered refinement (the medallion pattern in the next lesson): a raw/integrated foundation feeding conformed, business-ready marts. The Inmon-vs-Kimball debate is less "which camp" than "which layer": a normalized integrated core below, dimensional conformed marts above.`,
      ],
      callout: { kind: 'insight', text: 'The modern answer is both: a normalized integrated core as the source of truth, with conformed dimensional marts layered on top for fast, friendly queries.' },
      aside: [
        { kind: 'practice', text: `The lakehouse <span class="term">medallion</span> pattern (bronze/silver/gold) is this blend — a raw/integrated silver core (often <span class="term">Data Vault</span> or <code>dbt</code> staging) feeding gold Kimball-style marts. <code>dbt</code> makes the layering explicit in the DAG.` },
        { kind: 'gotcha', text: `"Do both" still costs both — you maintain a normalized core <em>and</em> dimensional marts. The blend wins at scale with many sources; a single-source stack rarely needs the normalized layer at all.` },
      ],
      metrics: { tables: 40, redundancy: 15, latency: 200 },
      scene: { view: 'hybrid', note: 'The hybrid: a normalized integrated core feeds dimensional conformed marts — integration-first and dimensional serving together.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Which direction',
      title: 'Two directions to the same model',
      body: [
        `Inmon and Kimball are two routes to one integrated analytical model. <b>Inmon (top-down)</b>: a central normalized 3NF warehouse is the single source of truth, with dimensional marts derived downstream — consistent, low-redundancy, slower to start. <b>Kimball (bottom-up)</b>: conformed dimensional marts come first and the warehouse is their union — fast, query-friendly, dependent on conformance.`,
        `Decide by what you must protect. Enterprise consistency and governance lean Inmon; time-to-value and analyst usability lean Kimball; and most mature stacks blend them with a normalized core beneath conformed marts. It is the same lesson this section keeps teaching — a model is shaped as much by <em>how it grows</em> as by its tables at any instant.`,
      ],
      callout: { kind: 'insight', text: 'Top-down integrates first and derives marts; bottom-up builds conformed marts and lets the warehouse emerge. Pick for consistency or for speed — or layer both.' },
      aside: [
        { kind: 'practice', text: `In a <code>dbt</code> stack the split is literal: <code>staging</code> + <code>intermediate</code> models form the integrated core (Inmon-ish), <code>marts</code> hold the dimensional stars (Kimball). The old debate becomes <b>which layer</b>, not which camp.` },
        { kind: 'gotcha', text: `Don't treat it as religion — the right answer is set by your constraints (governance vs speed, source count, team shape), and most mature stacks land on the layered hybrid rather than a pure camp.` },
      ],
      metrics: { tables: 40, redundancy: 15, latency: 200 },
      scene: { view: 'recap', note: 'The two philosophies recapped: central normalized core first, or conformed dimensional marts first.' },
    },
  ],
};
