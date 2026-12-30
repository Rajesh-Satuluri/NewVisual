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

  check: {
    q: `After a change to a silver cleaning step, gold revenue doubles overnight. Source volumes did not change, and bronze looks normal. What is the most likely cause?`,
    answer: 1,
    options: [
      { text: `Bronze holds duplicate records and needs a MERGE to remove them.`, why: `Bronze is meant to keep duplicates; it is the immutable raw archive. Deduplication belongs in silver, and bronze did not change here anyway.` },
      { text: `A silver join against a dimension with a duplicate key fanned out the rows.`, why: `Right. A one-to-many join against a non-unique key silently fans out and inflates every gold aggregate. Check that each join key in silver is unique.` },
      { text: `Gold cannot be rebuilt reliably, because the raw archive changes on every load.`, why: `Bronze is append-only, and every layer can be rebuilt from the one before. The change was in silver, so the cause is there.` },
      { text: `Two gold marts compute revenue with slightly different filters.`, why: `That makes dashboards disagree with each other. It does not double one figure overnight after a change to silver.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'Raw data arrives messy',
      title: 'Source data lands raw and untrustworthy',
      body: [
        `Data lands in the lakehouse from everywhere — app events, CDC feeds, files, APIs — and it arrives <b>messy</b>: duplicate records, nulls, inconsistent types, schemas that drift without warning. You cannot point a dashboard at it, and you cannot throw it away either.`,
        `The temptation is to clean it in one big transform on the way in. But a single opaque step is hard to debug, impossible to replay, and loses the raw evidence the moment anything goes wrong. The modeling question is: <em>how do you turn raw arrivals into trusted answers without losing the trail?</em>`,
      ],
      callout: { kind: 'warn', text: 'Raw ingested data is duplicated, null-ridden and schema-unstable. Cleaning it in one hidden step loses the evidence and cannot be replayed.' },
      aside: [
        { kind: 'practice', text: `On <b>Databricks</b>, <span class="term">Auto Loader</span> (<code>cloudFiles</code>) incrementally ingests files as they land and tracks what it has already seen, so you don't re-scan a whole bucket. Point it at raw arrivals and write straight to a <b>Delta Lake</b> bronze table — ingestion, not transformation, is the whole job of this first hop.` },
        { kind: 'gotcha', text: `Collapsing ingest and cleanup into one <code>INSERT ... SELECT</code> with casts and filters means a bad source row <em>fails the whole batch</em> or silently drops — and you can't tell which. Once the raw bytes are gone you can't replay. Land first, transform second is the rule that keeps a reprocess possible.` },
      ],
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
      aside: [
        { kind: 'practice', text: `Stamp provenance onto every bronze row: an <code>_ingested_at</code> timestamp, the <code>_source_file</code> name, and the raw payload itself (often kept as a single string/JSON column). When silver later disagrees with the source, these columns are what let you trace one bad value back to the exact file it arrived in.` },
        { kind: 'gotcha', text: `<b>Append-only</b> means bronze grows forever — it is not a place to <code>MERGE</code> or dedup. If you upsert into bronze "to save space," you've destroyed the immutable archive and broken replay. Dedup belongs in silver; bronze's cost is disk, and disk is the cheap part of the trade.` },
      ],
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
      aside: [
        { kind: 'practice', text: `Dedup and upsert into silver with Delta Lake's <code>MERGE INTO … WHEN MATCHED THEN UPDATE … WHEN NOT MATCHED THEN INSERT</code> keyed on the business key. For quality gates, Delta Live Tables <span class="term">expectations</span> (<code>EXPECT … ON VIOLATION DROP ROW</code>) drop or quarantine rows that fail a rule instead of letting them leak downstream.` },
        { kind: 'gotcha', text: `Silver's conforming <b>joins</b> are where fan-out hides: a one-to-many join against a dimension with a duplicate key silently multiplies your rows, inflating every gold aggregate built on top. Validate uniqueness of each join key in silver — a count that doubled after a "cleaning" step is almost always a bad join, not real data.` },
      ],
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
      aside: [
        { kind: 'practice', text: `Gold is usually a <b>dimensional star schema</b> (Kimball) — fact tables surrounded by conformed dimensions — because BI tools and <code>GROUP BY</code> rollups read it fastest. On Delta Lake, <code>OPTIMIZE table ZORDER BY (region, day)</code> co-locates the columns dashboards filter on so a region-by-day query touches a fraction of the files.` },
        { kind: 'gotcha', text: `A metric is "agreed" only if it is defined <em>once</em>. If three gold marts each compute <em>revenue</em> with a slightly different filter, the dashboards disagree and trust evaporates. Define the measure in one place — a <b>dbt</b> model or a metrics/semantic layer — and let the marts reference it rather than re-deriving it.` },
      ],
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
      aside: [
        { kind: 'practice', text: `Declarative pipeline frameworks express the whole flow as dependencies, not a hand-ordered script: in <b>dbt</b> each model <code>ref()</code>s its upstream and the DAG decides run order; Databricks <b>Delta Live Tables</b> does the same for streaming medallion flows. You declare bronze → silver → gold and let the tool rebuild forward from any changed node.` },
        { kind: 'gotcha', text: `Three layers is the pattern, not a quota. Teams sometimes bolt on extra tiers (a "platinum," a per-team gold copy) and quietly reintroduce the opaque-multi-step problem bronze was meant to fix. Add a layer only when it is independently queryable and reproducible — otherwise it's just an un-replayable transform wearing a medal.` },
      ],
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
      aside: [
        { kind: 'tryit', text: `Delta Lake's <span class="term">time travel</span> makes reproducibility concrete: run <code>SELECT * FROM bronze VERSION AS OF 42</code> (or <code>TIMESTAMP AS OF '2024-05-01'</code>) to read the raw table exactly as it was before a bad load, then re-derive silver and gold from that snapshot. The archive isn't just immutable — past versions stay addressable until <code>VACUUM</code> removes their files after the retention window (7 days by default), so set retention to match how far back you may need to replay.` },
        { kind: 'gotcha', text: `"Reproducible from the last layer" holds only if the transforms are <em>deterministic</em>. A silver step that stamps <code>current_timestamp()</code> or reads a mutable lookup gives a different result on every rebuild. Pin the as-of inputs (and store them) so a rerun from bronze reconstructs the same gold number, not a plausible new one.` },
      ],
      metrics: { tiers: 3, freshness: 900000, rows: 42000 },
      scene: { view: 'recap', note: 'The medallion model: bronze raw, silver cleaned, gold served — one reproducible left-to-right pipeline.' },
    },
  ],
};
