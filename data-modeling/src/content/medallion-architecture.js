/* content/medallion-architecture.js — "Medallion Architecture" as DATA. The
   bronze → silver → gold layered lakehouse pattern: raw data refined hop by hop
   into business-ready marts, each layer a durable, queryable table set. */

export const medallionArchitectureLesson = {
  id: 'medallion-architecture',
  title: 'Medallion Architecture',
  group: 'Evolution, Time & Scale',
  summary: 'Medallion architecture organizes a lakehouse into three refinement layers — bronze for raw ingested data, silver for cleaned and conformed data, gold for business-level aggregates. Data flows left to right, getting more trustworthy and more useful at every hop, and each layer is a durable, queryable table set.',
  minutes: 7,
  level: 'advanced',
  metrics: ['tiers', 'freshness', 'rows'],
  legend: [],
  goals: [
    { text: 'Raw source data arrives messy, duplicated, and schema-unstable', step: 0 },
    { text: 'Bronze captures it as-is: append-only, immutable, schema-on-read', step: 1 },
    { text: 'Silver cleans, deduplicates, validates and conforms it', step: 2 },
    { text: 'Gold aggregates it into business-ready marts for consumption', step: 3 },
    { text: 'The three lanes form one left-to-right refining pipeline', step: 4 },
    { text: 'Refine in durable layers, each queryable and reproducible from the last', step: 5 },
  ],

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Raw data arrives messy',
      title: 'Source data lands raw and untrustworthy',
      body: [
        `Data lands in the lakehouse from everywhere — app events, CDC feeds, files, APIs — and it arrives <b>messy</b>: duplicate records, nulls, inconsistent types, schemas that drift without warning. You cannot point a dashboard at it, and you cannot throw it away either.`,
        `The temptation is to clean it in one big transform on the way in. But a single opaque step is hard to debug, impossible to replay, and loses the raw evidence the moment anything goes wrong. The modeling question is: <em>how do you turn raw arrivals into trusted answers without losing the trail?</em>`,
      ],
      callout: { kind: 'warn', text: 'Raw ingested data is duplicated, null-ridden and schema-unstable. Cleaning it in one hidden step loses the evidence and cannot be replayed.' },
      metrics: { tiers: 0, freshness: 0, rows: 8000000 },
      scene: { view: 'setup', note: 'Raw source data arrives messy — duplicates, nulls, drifting schema — and cannot be trusted or discarded.' },
    },
    { // 1 TECHNIQUE — bronze
      chapter: 'technique', short: 'Bronze — raw',
      title: 'Bronze: capture raw data exactly as it arrives',
      body: [
        `The first layer, <span class="term">bronze</span>, captures source data <b>as-is</b>. It is <b>append-only</b> and <b>immutable</b>: you land every record with its ingestion metadata and never edit in place, so bronze is a faithful, replayable archive of exactly what arrived.`,
        `Bronze is deliberately <b>schema-on-read</b> — it tolerates drift, keeps bad rows, holds duplicates. Its job is not to be correct, only to be <em>complete and durable</em>. Because the raw evidence is preserved, any downstream mistake can be fixed by reprocessing from bronze rather than re-ingesting from the source.`,
      ],
      callout: { kind: 'tip', text: 'Bronze is the immutable raw landing zone: append-only, schema-on-read, nothing dropped. It is the replay point for everything downstream.' },
      metrics: { tiers: 1, freshness: 60000, rows: 8000000 },
      scene: { view: 'bronze', note: 'Bronze: raw data landed append-only and immutable, schema-on-read, nothing cleaned yet.' },
    },
    { // 2 TECHNIQUE — silver
      chapter: 'technique', short: 'Silver — cleaned',
      title: 'Silver: clean, conform, deduplicate, validate',
      body: [
        `The <span class="term">silver</span> layer reads bronze and produces a <b>cleaned, conformed</b> version: deduplicated, type-cast, validated against expectations, with keys standardized and related sources <b>joined</b>. Silver is where the data becomes <em>correct and consistent</em>.`,
        `Silver tables are the trustworthy, query-ready detail layer — the single conformed version of each entity that analysts and downstream jobs build on. Because silver is derived purely from bronze, it is fully reproducible: change a cleaning rule and rebuild silver without touching the raw archive.`,
      ],
      callout: { kind: 'insight', text: 'Silver turns raw bronze into a clean, deduplicated, conformed detail layer — correct, consistent, and reproducible by rerunning from bronze.' },
      metrics: { tiers: 2, freshness: 300000, rows: 5200000 },
      scene: { view: 'silver', note: 'Silver: bronze cleaned and conformed — deduplicated, validated, joined — into a trustworthy detail layer.' },
    },
    { // 3 TECHNIQUE — gold
      chapter: 'technique', short: 'Gold — aggregates',
      title: 'Gold: business-level aggregates and marts',
      body: [
        `The <span class="term">gold</span> layer shapes silver into <b>business-ready marts</b>: aggregated metrics, dimensional models, feature tables — the exact shapes that dashboards, reports and ML consume. Gold is optimized for <em>consumption</em>, not for completeness.`,
        `A gold table answers a question directly — daily revenue by region, customer lifetime value — so queries are fast and semantics are agreed. Gold is small relative to bronze and silver because it is pre-aggregated, and it, too, is reproducible: it is just another transform, this time from the conformed silver layer.`,
      ],
      callout: { kind: 'tip', text: 'Gold is the consumption layer: pre-aggregated, business-ready marts shaped for dashboards and ML. Fast, agreed, and rebuilt from silver.' },
      metrics: { tiers: 3, freshness: 900000, rows: 42000 },
      scene: { view: 'gold', note: 'Gold: silver aggregated into business-ready marts — the fast, agreed shapes dashboards and ML consume.' },
    },
    { // 4 TECHNIQUE — the flow
      chapter: 'technique', short: 'The full pipeline',
      title: 'Three lanes, one refining pipeline',
      body: [
        `Put the three together and you have one <b>left-to-right refining pipeline</b>: bronze → silver → gold. Data flows through, getting <b>more trustworthy and more useful</b> at every hop, and each layer is a <b>durable, queryable table set</b> you can inspect, test and serve independently.`,
        `The power is that every layer is reproducible from the one before. A bug in a metric? Fix the gold transform and rebuild from silver. A cleaning error? Fix silver and rebuild from bronze. The raw archive never moves, so the whole pipeline is replayable end to end — the same append-only, derive-don't-mutate discipline this whole section teaches.`,
      ],
      callout: { kind: 'insight', text: 'Bronze → silver → gold is one pipeline of durable layers, each reproducible from the last. Fix any hop and rebuild forward; the raw archive never moves.' },
      metrics: { tiers: 3, freshness: 900000, rows: 42000 },
      scene: { view: 'flow', note: 'The full pipeline: bronze, silver and gold as three lanes, data refining left to right between them.' },
    },
    { // 5 RECAP
      chapter: 'recap', short: 'Refine in layers',
      title: 'Refine in durable, reproducible layers',
      body: [
        `Medallion architecture is a refinement pipeline in three durable layers. <b>Bronze</b>: raw, append-only, immutable — the complete replay point. <b>Silver</b>: cleaned, deduplicated, conformed, joined — the trustworthy detail layer. <b>Gold</b>: aggregated business marts — the fast, agreed consumption layer. Data flows left to right, getting more useful at every hop.`,
        `Each layer is a queryable table set derived purely from the one before, so the whole pipeline is reproducible: fix a transform and rebuild forward without re-ingesting. It ties the section together — append-only raw capture, derive-don't-mutate refinement, layered serving — into the pattern most modern lakehouses are built on.`,
      ],
      callout: { kind: 'insight', text: 'Bronze preserves, silver cleans, gold serves. Three durable layers, each reproducible from the last — refine forward, never mutate the raw archive.' },
      metrics: { tiers: 3, freshness: 900000, rows: 42000 },
      scene: { view: 'recap', note: 'The medallion model: bronze raw, silver cleaned, gold served — one reproducible left-to-right pipeline.' },
    },
  ],
};
