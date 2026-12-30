/* content/kimball-inmon-vault.js — the "Kimball · Inmon · Data Vault" review
   lesson, as DATA. Same shape as content/scd-lab.js: each step is
   { chapter, short, title, body[], callout, changes?, metrics, scene }. `scene`
   is a view-snapshot consumed by db/kimball-inmon-vault-scene.js.

   A Mastery & Review page: a three-way comparison of warehouse philosophies —
   Kimball (star-first, conformed dimensions), Inmon (3NF enterprise core →
   dependent marts) and Data Vault (hubs / links / satellites, insert-only) —
   walked from the shared question to a side-by-side compare and a when-to-pick
   recap. */

export const kimballInmonVaultLesson = {
  id: 'kimball-inmon-vault',
  title: 'Kimball · Inmon · Data Vault',
  group: 'Mastery & Review',
  summary: 'Three philosophies answer one question — how do you turn many source systems into one trustworthy analytical model? Compare Kimball\'s conformed stars, Inmon\'s normalized enterprise core and the Data Vault\'s insert-only hubs, links and satellites, and learn when each earns its place.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['dimensions', 'tables', 'redundancy'],
  legend: [],
  goals: [
    { text: 'All three answer one question: many sources into one trusted model', step: 0 },
    { text: 'Kimball: conformed dimensions and star schemas, built business-first', step: 1 },
    { text: 'Inmon: a 3NF enterprise core feeding dependent dimensional marts', step: 2 },
    { text: 'Data Vault: insert-only hubs, links and satellites for auditability', step: 3 },
    { text: 'Compare the three on redundancy, speed and auditability side by side', step: 4 },
    { text: 'Pick by what you must protect: time-to-value, consistency, or audit', step: 5 },
  ],

  check: {
    q: `A bank’s source systems change often, and regulators require it to show exactly what any source said on any past date. Analysts also want fast dashboards. Which architecture fits the lesson’s guidance?`,
    answer: 0,
    options: [
      { text: `A Data Vault core (hubs, links, satellites) with Kimball marts on top.`, why: `Right. Insert-only satellites make the core auditable, and new sources attach by adding nodes. The many narrow tables then need a dimensional serving layer for fast reads.` },
      { text: `Kimball conformed stars only, since they ship fastest and read fastest.`, why: `Kimball protects speed and query-friendliness, but its denormalized marts aren’t designed to keep every past state of every source.` },
      { text: `An Inmon 3NF core only, with analysts querying it directly.`, why: `Inmon protects consistency rather than a full audit trail of source changes, and a normalized core is join-heavy for dashboards.` },
      { text: `A Data Vault on its own, with analysts querying hubs and satellites directly.`, why: `The Vault meets the audit need, but its many narrow tables and joins make a poor serving layer. Marts are usually layered on top.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'The question',
      title: 'One question, three answers',
      body: [
        `Every analytical stack starts with the same problem: a dozen <span class="term">source systems</span> — orders, CRM, shipments, billing — each with its own schema, and a business that wants <em>one</em> consistent model to report from. The warehouse is the place where those feeds become a single, trustworthy account of what happened.`,
        `Three schools of thought answer differently. <b>Kimball</b> builds the business marts first and keeps them aligned. <b>Inmon</b> integrates everything into a normalized enterprise core first, then derives marts. <b>Data Vault</b> captures every key, relationship and attribute as insert-only nodes so nothing is ever lost. Same destination; three routes.`,
      ],
      callout: { kind: 'insight', text: 'All three want one integrated analytical model from many sources. They disagree on the order of build and on what the warehouse must never lose.' },
      metrics: { dimensions: 0, tables: 6, redundancy: 70 },
      scene: { view: 'question', note: 'Many source systems → one warehouse. Kimball, Inmon and Data Vault answer the same question.' },
    },
    { // 1 — KIMBALL
      chapter: 'solution', short: 'Kimball',
      title: 'Kimball: conformed stars',
      body: [
        `<span class="term">Kimball</span> is dimensional-first and bottom-up. You build a <b>star schema</b> per business process — a central <code>fact</code> table of measures surrounded by <code>dimension</code> tables — and ship it fast. The warehouse is not a monolith you design up front; it is the <em>union</em> of these marts.`,
        `What keeps the marts from drifting into silos is the <span class="term">bus architecture</span>, planned on a bus matrix: a shared set of <b>conformed dimensions</b> — one agreed definition of <code>customer</code>, <code>date</code>, <code>product</code> — reused by every fact. A report can join across marts because they all speak the same dimensional language. Denormalized on purpose, it is built for fast, query-friendly reads.`,
      ],
      callout: { kind: 'tip', text: 'Kimball optimises time-to-value: ship a star per process, keep them aligned with conformed dimensions, and let the warehouse emerge as their union.' },
      changes: ['+ fact_sales (measures) + dim_customer / dim_date / dim_product', '~ dimensions conformed — one definition, reused everywhere', '! denormalized by design — redundancy traded for read speed'],
      metrics: { dimensions: 3, tables: 4, redundancy: 55 },
      scene: { view: 'kimball', note: 'Kimball star: one fact table of measures ringed by conformed dimensions.' },
    },
    { // 2 — INMON
      chapter: 'solution', short: 'Inmon',
      title: 'Inmon: a normalized core',
      body: [
        `<span class="term">Inmon</span> is top-down and integration-first. Before any mart, you build the <b>enterprise data warehouse</b>: a fully <span class="term">normalized</span> (3NF) model that integrates every source into one non-redundant, governed source of truth. Consistency is guaranteed by construction, because each fact lives in exactly one place.`,
        `Only then do you derive <b>dependent data marts</b> — dimensional stars for finance, marketing, operations — downstream from that core. The marts cannot disagree, because they are all projections of the same normalized warehouse. The cost is a slower, heavier start and more joins at query time; the payoff is enterprise-wide consistency that holds as the business grows.`,
      ],
      callout: { kind: 'insight', text: 'Inmon optimises consistency: integrate into one normalized enterprise core first, then derive marts that cannot drift because they share a single source of truth.' },
      changes: ['+ enterprise_dw in 3NF — integrated, non-redundant', '+ dependent marts derived downstream (finance · marketing · ops)', '~ low redundancy; heavier joins and a slower first delivery'],
      metrics: { dimensions: 3, tables: 7, redundancy: 10 },
      scene: { view: 'inmon', note: 'Inmon: a 3NF enterprise core in the middle feeding derived dependent marts.' },
    },
    { // 3 — DATA VAULT
      chapter: 'technique', short: 'Data Vault',
      title: 'Data Vault: insert-only nodes',
      body: [
        `<span class="term">Data Vault</span> splits the integrated core into three node types, each insert-only. A <b>hub</b> holds nothing but a business key and its load metadata — a stable anchor. A <b>link</b> records a relationship between hubs as its own node. A <b>satellite</b> hangs descriptive, time-stamped attributes off a hub or link, and every change is a <em>new row</em>, never an update.`,
        `Because the model only ever <b>adds</b> rows, it is auditable by construction: you can reconstruct exactly what any source said on any date, and new sources attach by adding hubs, links and satellites without reshaping what exists. The trade is many narrow tables and more joins — so a Vault is usually the governed raw core, with Kimball-style marts layered on top for serving.`,
      ],
      callout: { kind: 'tip', text: 'Data Vault optimises auditability and change: keys in hubs, relationships in links, context in load-stamped satellites — add nodes, never alter them.' },
      changes: ['+ Hub (business key) + Link (relationship) + Satellite (context)', '~ insert-only — every change is a new load-stamped row', '! many narrow tables — usually the raw core beneath serving marts'],
      metrics: { dimensions: 3, tables: 9, redundancy: 15 },
      scene: { view: 'vault', note: 'Data Vault: hubs, a link and satellites as insert-only nodes around a business key.' },
    },
    { // 4 — COMPARE
      chapter: 'tradeoff', short: 'Compare',
      title: 'Side by side',
      body: [
        `Lined up, the trade-offs are clear. <b>Kimball</b> wins on <em>time-to-value</em> and query-friendliness but carries deliberate denormalization and silo risk if the conformed dimensions are not policed. <b>Inmon</b> wins on <em>consistency</em> and low redundancy but is slow and join-heavy to stand up. <b>Data Vault</b> wins on <em>auditability</em> and absorbing change but multiplies tables and needs a serving layer on top.`,
        `None is strictly best — each protects a different thing. Read the three columns as a decision aid, not a ranking: the column you reach for is the one whose strength matches the risk <em>your</em> project can least afford to get wrong.`,
      ],
      callout: { kind: 'insight', text: 'Kimball protects speed, Inmon protects consistency, Data Vault protects audit and change. Choose by the risk you must manage, not the one that sounds safest.' },
      changes: ['Kimball → fast, query-friendly, controlled redundancy', 'Inmon → integrated, low redundancy, slower to start', 'Data Vault → insert-only, auditable, many tables'],
      metrics: { dimensions: 3, tables: 7, redundancy: 25 },
      scene: { view: 'compare', note: 'Three columns: Kimball (speed), Inmon (consistency), Data Vault (audit) side by side.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'When to pick',
      title: 'When to pick each',
      body: [
        `Reach for <b>Kimball</b> when the goal is analytics that ship quickly and read fast, and you can govern conformed dimensions. Reach for <b>Inmon</b> when enterprise-wide consistency and a single governed source of truth matter more than first-delivery speed. Reach for <b>Data Vault</b> when sources change often, audit and lineage are non-negotiable, and you want the core to grow by addition.`,
        `In practice modern stacks <em>blend</em> them: a Data-Vault or 3NF integrated core as the governed source of truth, with Kimball conformed stars layered on top for serving. The philosophies are not rivals so much as roles — a core that remembers everything, and a serving layer that answers fast.`,
      ],
      callout: { kind: 'insight', text: 'Speed → Kimball. Consistency → Inmon. Audit and change → Data Vault. Most mature stacks layer a governed core beneath Kimball-style serving marts.' },
      metrics: { dimensions: 3, tables: 7, redundancy: 20 },
      scene: { view: 'recap', note: 'Recap: pick Kimball for speed, Inmon for consistency, Data Vault for audit — often layered.' },
    },
  ],
};
