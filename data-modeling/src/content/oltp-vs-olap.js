/* content/oltp-vs-olap.js — the "OLTP vs OLAP" lesson, as DATA.
   Same shape as content/third-normal-form.js: each step is { chapter, short,
   title, body[], callout, changes?, metrics, scene }. `scene` is a view-snapshot
   consumed by db/oltp-vs-olap-scene.js and rendered through the shared course
   shell.

   The framing lesson for dimensional modeling: the same business supports two
   workloads with opposite shapes. OLTP wants a normalized store for many small
   concurrent writes; OLAP wants a denormalized star for a few huge scans. */

export const oltpVsOlapLesson = {
  id: 'oltp-vs-olap',
  title: 'OLTP vs OLAP',
  group: 'Dimensional Modeling',
  summary: 'OLTP is the transactional store — normalized, write-heavy, latency-critical. OLAP is the analytical store — denormalized, scan-heavy, throughput-oriented. The same business needs both shapes, bridged by ETL.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['joins', 'scanRows', 'latency', 'throughput'],
  legend: [],
  goals: [
    { text: 'The same business data serves two opposite workloads', step: 0 },
    { text: 'OLTP is normalized for many small, concurrent writes', step: 1 },
    { text: 'OLAP is denormalized for a few huge scans and aggregations', step: 2 },
    { text: 'Running reports on your OLTP store starves the writes', step: 3 },
    { text: 'ETL/ELT copies and reshapes OLTP into the analytical store', step: 4 },
    { text: 'Two systems, two shapes, tuned for opposite goals', step: 5 },
  ],

  check: {
    q: `Quarterly dashboards are slowing checkout on the production Postgres. The team points the dashboards at a streaming read replica. What have they gained?`,
    answer: 3,
    options: [
      { text: `OLAP speed: the replica stores its data in a columnar layout for scans.`, why: `A streaming replica is a copy of the same row-oriented, normalized store. It does not become a column store.` },
      { text: `Nothing: a replica shares the primary’s cache and disk, so contention stays.`, why: `A replica is a separate server; the lesson’s point is that scans on it never touch the primary.` },
      { text: `A star schema kept up to date with no ETL pipeline to maintain.`, why: `The replica has the same normalized tables as the primary. Reshaping into a star is still the job of ETL/ELT.` },
      { text: `Isolation: scans no longer hit the primary, but they stay slow on row storage.`, why: `Right. A read replica is the cheap middle ground: it protects the write path, but the scans are still over a normalized row store.` },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'One business, two jobs',
      title: 'Writing it down vs making sense of it',
      body: [
        `Every data-driven business does two very different things with the same facts. It <b>records</b> them — a customer places an order, a payment clears, inventory drops — thousands of tiny changes a second, each one needing to be correct <em>right now</em>. And it <b>analyzes</b> them — revenue by region by quarter, cohort retention, the ten slowest-moving products — a handful of enormous questions asked over months of history.`,
        `These are the two faces of a data platform: <span class="term">OLTP</span> (online transaction processing) and <span class="term">OLAP</span> (online analytical processing). They touch the same business, but a schema tuned for one is actively hostile to the other. The whole of dimensional modeling exists because of this split.`,
      ],
      callout: { kind: 'insight', text: 'OLTP answers "what is true right now, and change it"; OLAP answers "what has been true, aggregated across millions of rows". Same data, opposite questions.' },
      aside: [
        { kind: 'practice', text: `The split shows up in the product names you reach for: <span class="term">Postgres</span> and <span class="term">MySQL</span> on the recording side, <span class="term">Snowflake</span>, <span class="term">BigQuery</span> and <span class="term">Redshift</span> on the analysis side. They are different engines because the two jobs want opposite physical layouts.` },
        { kind: 'gotcha', text: `The failure mode is one team running quarterly dashboards straight off the production Postgres because "it's all the same data." It is the same data — in a layout tuned for 2&nbsp;ms writes, which is exactly wrong for a scan over a year of history.` },
      ],
      metrics: { joins: 0, scanRows: 1, latency: '2ms', throughput: 'writes' },
      beats: [
        { say: 'A business records every order, payment and stock change the moment it happens: thousands of tiny writes a second.', show: ['OLTP — record it', 'point lookups', 'latency-critical'], para: 0,
          fx: [{ pulse: 'OLTP — record it' }, { sweep: ['point lookups', 'latency-critical'], at: 400 }, { tag: ['latency-critical', 'correct right now'], tone: 'warn', at: 900 }] },
        { say: 'The same business also asks a handful of enormous questions over months of history.', show: ['OLAP — make sense of it', 'full scans', 'throughput'], para: 0,
          fx: [{ pulse: 'OLAP — make sense of it' }, { sweep: ['full scans', 'throughput'], at: 400 }, { tag: ['full scans', 'months of rows'], tone: 'info', at: 900 }] },
        { say: 'Both jobs work on the same facts: an order recorded on the left is what gets analyzed on the right.', show: ['OLTP — record it', 'OLAP — make sense of it'], para: 1,
          fx: [{ fly: ['OLTP — record it', 'OLAP — make sense of it'], kind: 'read', label: 'same facts', stay: false }] },
        { say: 'OLTP is the recording side, OLAP the analyzing side, and a schema tuned for one is hostile to the other.', show: ['OLTP — record it', 'OLAP — make sense of it'], para: 1,
          fx: [{ tag: ['point lookups', 'OLTP'], tone: 'info' }, { tag: ['full scans', 'OLAP'], tone: 'info', at: 300 }] },
      ],
      scene: { view: 'contrast', note: 'One business, two workloads: record transactions (OLTP) vs analyze history (OLAP).' },
    },
    { // 1 — PROBLEM / the OLTP shape
      chapter: 'problem', short: 'The OLTP shape',
      title: 'OLTP: normalized, write-optimized, point lookups',
      body: [
        `The transactional store is <span class="term">normalized</span> — usually to 3NF — into many small, single-purpose tables: <code>orders</code>, <code>customers</code>, <code>order_items</code>, <code>products</code>. Each fact lives in exactly one place, so a write touches one short row and never has to be copied. That is what keeps concurrent writes fast and consistent: a thousand customers checking out at once each lock a tiny slice.`,
        `The access pattern is the <span class="term">point lookup</span> — "give me order 90210 and its items" — reaching a few rows through indexes in a millisecond or two. Storage is <b>row-oriented</b>, so an entire record is read and written together. OLTP is latency-critical: the user is waiting, so every millisecond counts.`,
      ],
      callout: { kind: 'tip', text: 'Normalization is a write optimization: store each fact once and no update ever has to find-and-rewrite copies. That is exactly what you want when writes dominate.' },
      aside: [
        { kind: 'practice', text: `Row stores keep a whole record contiguous on a page — <span class="term">Postgres</span> uses 8&nbsp;KB pages, InnoDB 16&nbsp;KB — so a primary-key lookup is a short B-tree descent of a few I/Os that returns the entire row. That contiguity is exactly why "order 90210 and its items" comes back in a millisecond or two.` },
        { kind: 'gotcha', text: `Every index you add to speed an analytical query on the OLTP store slows every write, because each <code>INSERT</code> and <code>UPDATE</code> must maintain all of them. Piling reporting indexes onto the transactional database quietly taxes the checkout path you were trying to protect.` },
      ],
      changes: ['+ many small normalized tables', '+ row-oriented storage, indexed point lookups'],
      metrics: { joins: 4, scanRows: 6, latency: '2ms', throughput: 'writes' },
      beats: [
        { say: 'The transactional store is split into small single-purpose tables, each fact stored exactly once.', show: ['orders', 'customers', 'order_items', 'products', 'normalized (3NF)'], para: 0,
          fx: [{ sweep: ['orders', 'customers', 'order_items', 'products'] }, { pulse: 'normalized (3NF)', at: 1200 }] },
        { say: 'A customer checks out: one short row goes into orders, pointing at the customer by key.', show: ['orders', 'customers'], para: 0,
          fx: [{ fly: ['customers.customer_id', 'orders.customer_id'], kind: 'write', label: 'customer 42', side: 'left', stay: false }, { grow: 'orders.order_id', at: 700 }, { lock: 'orders', label: 'one row', at: 900 }] },
        { say: 'Its line items land in order_items, again short rows that reference the order instead of copying it.', show: ['order_items', 'orders', 'products'], para: 0,
          fx: [{ draw: ['order_items.order_id', 'orders.order_id'] }, { draw: ['order_items.product_id', 'products.product_id'], at: 400 }, { grow: 'order_items.item_id', at: 800 }] },
        { say: 'Reading it back is a point lookup: "order 90210 and its items", reached through indexes in a millisecond or two.', show: ['point lookup', 'orders', 'order_items'], para: 1,
          fx: [{ fly: ['point lookup', 'orders.order_id'], kind: 'read', label: '90210', stay: false }, { fly: ['orders.order_id', 'order_items.order_id'], kind: 'read', at: 700, stay: false }, { tag: ['point lookup', '~2 ms'], tone: 'good', at: 1300 }] },
        { say: 'Storage is row-oriented: the whole record is read and written together.', show: ['orders', 'row-oriented'], para: 1,
          fx: [{ sweep: ['orders.order_id', 'orders.customer_id', 'orders.placed_at'] }, { pulse: 'row-oriented', at: 900 }] },
      ],
      scene: { view: 'oltp', note: 'A normalized OLTP cluster: small tables, foreign keys, point lookups — tuned for writes.' },
    },
    { // 2 — SOLUTION / the OLAP shape
      chapter: 'solution', short: 'The OLAP shape',
      title: 'OLAP: denormalized, scan-optimized, aggregations',
      body: [
        `The analytical store makes the opposite bet. It <span class="term">denormalizes</span> those small tables into a wide <span class="term">star schema</span>: one central <code>fact_sales</code> table of measures, surrounded by a few fat dimension tables (<code>dim_customer</code>, <code>dim_product</code>, <code>dim_date</code>). Redundancy is deliberate — the customer's city is copied onto the dimension so a report never has to chase it.`,
        `The access pattern is the <span class="term">full scan</span> with aggregation: "sum revenue over every sale this year, grouped by region". That reads millions of rows but only a couple of columns, which is why OLAP stores are <b>column-oriented</b> — a column scan skips the data it doesn't need. Nobody is waiting on a single query; the goal is <span class="term">throughput</span> over huge volumes.`,
      ],
      callout: { kind: 'insight', text: 'OLAP optimizes for reads you make rarely but at enormous scale. Denormalization trades write cost (which you no longer pay here) for join-free, column-oriented scans.' },
      aside: [
        { kind: 'tryit', text: `This is the shape of query the layout is built for: <code>SELECT region, SUM(revenue) FROM fact_sales JOIN dim_customer USING (customer_sk) GROUP&nbsp;BY region</code>. It reads millions of rows but only two columns — on a column store, the other 200 columns are never touched.` },
        { kind: 'gotcha', text: `Columnar engines — <span class="term">Redshift</span>, <span class="term">BigQuery</span> (Capacitor), <span class="term">Snowflake</span> micro-partitions, <span class="term">ClickHouse</span> — are miserable at single-row writes: each new row touches every column file. A great scan engine is a terrible place to post one order at a time.` },
      ],
      changes: ['+ wide denormalized star schema', '+ column-oriented storage for big scans'],
      metrics: { joins: 1, scanRows: 9000000, latency: '4s', throughput: 'scans' },
      beats: [
        { say: 'The analytical copy flattens those tables into a star around one central fact_sales table.', show: ['fact_sales'], para: 0,
          fx: [{ pulse: 'fact_sales' }, { sweep: ['fact_sales.quantity', 'fact_sales.revenue'], at: 500 }] },
        { say: 'Fat dimensions surround it, and the customer\'s city is copied right onto dim_customer.', show: ['fact_sales', 'dim_customer', 'dim_product'], para: 0,
          fx: [{ draw: ['fact_sales.customer_key', 'dim_customer.customer_key'] }, { draw: ['fact_sales.product_key', 'dim_product.product_key'], at: 300 }, { tag: ['dim_customer.city', 'copied here'], tone: 'info', at: 800 }] },
        { say: 'Revenue by region needs only two columns: revenue from the fact and region from the dimension.', show: ['fact_sales', 'dim_customer'], para: 1,
          fx: [{ pulse: ['fact_sales.revenue', 'dim_customer.region'] }, { fly: ['fact_sales.customer_key', 'dim_customer.customer_key'], kind: 'read', label: '1 hop', at: 500, stay: false }] },
        { say: 'A column store reads just those columns and skips the rest, over millions of rows.', show: ['fact_sales', 'dim_customer', 'column-oriented · one join hop · scan-optimized'], para: 1,
          fx: [{ ghost: ['fact_sales.date_key', 'fact_sales.product_key', 'fact_sales.quantity', 'dim_customer.name', 'dim_customer.city'] }, { tag: ['fact_sales.revenue', 'scanned'], tone: 'good', at: 500 }, { pulse: 'column-oriented', at: 900 }] },
        { say: 'Nobody waits on one query here: the goal is throughput over huge volumes.', show: ['column-oriented · one join hop · scan-optimized'], para: 1,
          fx: [{ pulse: 'column-oriented' }] },
      ],
      scene: { view: 'olap', note: 'A wide OLAP star: one fact table, fat dimensions, one join hop — tuned for scans.' },
    },
    { // 3 — PROBLEM / why not one store
      chapter: 'problem', short: 'Don\'t mix them',
      title: 'Why you don\'t report off your OLTP store',
      body: [
        `The tempting shortcut is to skip the second system and just run your dashboards against the transactional database. It works — until it doesn't. An analytical query scans millions of rows and joins half a dozen normalized tables; while it runs it burns CPU, floods the buffer cache — evicting the hot pages checkout relies on — and saturates the disk the checkout path depends on. On MVCC engines (Postgres, InnoDB, Oracle) readers don't block writers, so the damage is resource contention rather than lock waits; on an engine that takes shared read locks (e.g. SQL Server without snapshot isolation/RCSI) the scan can block writes outright. Either way the report is slow <b>and</b> every customer's write slows with it.`,
        `This is <span class="term">resource starvation</span> (plus lock contention on locking engines): two workloads with opposite needs fighting over one machine. The analyst's 30-second scan and the shopper's 2-millisecond write cannot share a server without one ruining the other. Isolating them is not a nicety — it is the reason the two stores exist.`,
      ],
      callout: { kind: 'warn', text: 'A heavy report on your OLTP database doesn\'t just run slowly — it steals CPU, cache and I/O from the transactions users are waiting on. Keep analytics off the system of record.' },
      aside: [
        { kind: 'practice', text: `The cheap middle ground is a read replica: point reports at a streaming <span class="term">Postgres</span> replica so scans never touch the primary. It isolates the I/O, but the replica is still row-oriented — the scans stay slow; it buys isolation, not OLAP speed.` },
        { kind: 'gotcha', text: `On <span class="term">Postgres</span>, a long-running analytical transaction holds back the <code>xmin</code> horizon, so <code>VACUUM</code> can't reclaim dead tuples while it runs — the report doesn't just steal I/O, it bloats the transactional tables for everyone until it finishes.` },
      ],
      changes: ['! analytical scan hogs CPU + cache the writes need', '! buffer cache + disk starved — checkout slows'],
      metrics: { joins: 6, scanRows: 9000000, latency: '30s', throughput: 'blocked' },
      beats: [
        { say: 'Live checkouts write short rows into orders and order_items, a couple of milliseconds each.', show: ['orders', 'order_items'], para: 0,
          fx: [{ grow: 'orders.order_id' }, { draw: ['order_items.order_id', 'orders.order_id'], at: 300 }, { tag: ['orders', '2 ms write'], tone: 'good', at: 700 }] },
        { say: 'Then a dashboard runs its analytical scan straight against the same tables.', show: ['analytical SCAN', 'orders', 'customers', 'order_items', 'products'], para: 0,
          fx: [{ pulse: 'analytical SCAN', tone: 'bad' }, { sweep: ['order_items', 'products', 'orders', 'customers'], at: 400 }] },
        { say: 'Under MVCC the scan does not block the writes, but it burns CPU and evicts the hot pages checkout needs. Engines with read locks can block them outright.', show: ['orders', 'order_items', 'CPU + cache pressure'], para: 0,
          fx: [{ pulse: 'CPU + cache pressure', tone: 'bad' }, { tag: ['orders', 'pages evicted'], tone: 'bad', at: 200 }, { fly: ['customers', 'orders'], kind: 'bad', label: 'slower', side: 'left', stay: false, at: 700 }] },
        { say: 'It floods the buffer cache and saturates the disk, so every customer\'s write slows with it.', show: ['orders', 'customers', 'order_items', 'products', 'I/O starved'], para: 0,
          fx: [{ pulse: 'I/O starved', tone: 'bad' }, { tint: ['orders', 'rose'] }, { tint: ['customers', 'rose'] }, { tint: ['order_items', 'rose'] }, { tint: ['products', 'rose'] }, { tag: ['I/O starved', 'checkout slows'], tone: 'bad', at: 600 }] },
        { say: 'A 30-second scan and a 2-millisecond write cannot share one server. Isolating them is why there are two stores.', show: ['analytical SCAN'], para: 1,
          fx: [{ cross: 'analytical SCAN' }] },
      ],
      scene: { view: 'workload', note: 'A huge analytical scan on the OLTP store contends for CPU, cache and I/O with live writes.' },
    },
    { // 4 — TECHNIQUE / the bridge
      chapter: 'technique', short: 'ETL / ELT',
      title: 'The bridge: ETL/ELT between the two',
      body: [
        `The two stores are connected by a pipeline. <span class="term">ETL</span> — extract, transform, load — pulls rows out of the OLTP source, reshapes the normalized tables into the denormalized star, and loads them into the warehouse on a schedule. <span class="term">ELT</span> flips the last two steps: load the raw data first, then transform it inside the warehouse with SQL — the modern default when compute is cheap and elastic.`,
        `Either way the warehouse is a <em>copy</em>, refreshed periodically, so it is allowed to be slightly stale — yesterday's numbers are fine for a quarterly trend. That staleness is the price of isolation, and it is almost always worth paying: the writes stay fast on one side, the scans stay fast on the other, and the ETL job carries facts from one shape to the other.`,
      ],
      callout: { kind: 'tip', text: 'ETL transforms before loading; ELT loads then transforms in the warehouse. Both exist to reshape normalized OLTP data into the denormalized star that analytics wants.' },
      aside: [
        { kind: 'practice', text: `The modern ELT stack is concrete tools: <span class="term">Fivetran</span> or <span class="term">Airbyte</span> for extract-load, <span class="term">dbt</span> for the in-warehouse transform, <span class="term">Airflow</span> to schedule it, landing in <span class="term">Snowflake</span> or <span class="term">BigQuery</span>. "Load raw, then transform in SQL" is just those boxes wired in order.` },
        { kind: 'gotcha', text: `A nightly batch means the warehouse is up to a day stale — fine for a quarterly trend, wrong for "is this order fraud right now". When freshness matters, teams add change-data-capture (e.g. <span class="term">Debezium</span>) to stream OLTP changes, trading simplicity for lower lag.` },
      ],
      changes: ['+ scheduled ETL/ELT extract → transform → load', '~ warehouse is a refreshed copy (bounded staleness)'],
      metrics: { joins: 1, scanRows: 9000000, latency: '4s', throughput: 'scans' },
      beats: [
        { say: 'Extract: the pipeline pulls new rows out of the OLTP orders table.', show: ['orders (OLTP)', 'ETL / ELT'], para: 0,
          fx: [{ pulse: 'orders (OLTP)' }, { fly: ['orders (OLTP)', 'ETL / ELT'], kind: 'read', label: 'extract', at: 300, stay: false }] },
        { say: 'Transform: normalized rows are reshaped into star-shaped fact rows with dimension keys.', show: ['ETL / ELT'], para: 0,
          fx: [{ pulse: 'ETL / ELT' }, { tag: ['ETL / ELT', 'reshape'], tone: 'info', at: 400 }] },
        { say: 'Load: the reshaped rows land in fact_sales in the warehouse.', show: ['ETL / ELT', 'fact_sales (OLAP)'], para: 0,
          fx: [{ fly: ['ETL / ELT', 'fact_sales (OLAP)'], kind: 'write', label: 'load', stay: false }, { grow: 'fact_sales (OLAP)', at: 800 }] },
        { say: 'ELT swaps the last two steps: load the raw rows first, then transform them inside the warehouse with SQL.', show: ['orders (OLTP)', 'fact_sales (OLAP)'], para: 0,
          fx: [{ fly: ['orders (OLTP)', 'fact_sales (OLAP)'], kind: 'write', label: 'raw', side: 'up', stay: false }, { tag: ['fact_sales (OLAP)', 'transform in SQL'], tone: 'info', at: 900 }] },
        { say: 'Either way the warehouse is a periodic copy: slightly stale, which is the price of isolation.', show: ['refreshed copy · bounded staleness', 'fact_sales (OLAP)'], para: 1,
          fx: [{ pulse: 'refreshed copy' }, { tag: ['fact_sales (OLAP)', 'as of last load'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'bridge', note: 'ETL/ELT extracts from OLTP, reshapes normalized tables into the star, loads the warehouse.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Two shapes for two jobs',
      body: [
        `OLTP and OLAP are the same business seen through opposite lenses. OLTP: normalized to 3NF, row-oriented, many small concurrent writes, point lookups, latency-critical — the <b>system of record</b>. OLAP: denormalized into a star, column-oriented, few huge read-mostly scans and aggregations, throughput-oriented — the <b>analytical copy</b>.`,
        `You don't choose one; you run both, and let an ETL/ELT pipeline bridge them. The rest of this group is about the OLAP side of that bridge: the <b>star schema</b>, its <b>fact</b> and <b>dimension</b> tables, and the <b>snowflake</b> variation — the shapes you reach for the moment you stop recording data and start making sense of it.`,
      ],
      callout: { kind: 'insight', text: 'Normalize the system of record for writes; denormalize a copy into a star for reads. Two stores, two shapes, one ETL bridge between them.' },
      aside: [
        { kind: 'practice', text: `Some engines try to collapse the split — <span class="term">HTAP</span> systems like <span class="term">SingleStore</span> and <span class="term">TiDB</span> keep a row store and a column store in one product, serving writes from one and scans from the other. Useful, but most stacks still run two stores and a pipeline because the tradeoffs rarely line up.` },
        { kind: 'gotcha', text: `Don't read "ELT is modern" as "ETL is obsolete". Transforming before load still wins when you must mask PII or drop rows before they ever land in the warehouse — compliance sometimes forbids loading the raw OLTP data at all.` },
      ],
      metrics: { joins: 1, scanRows: 9000000, latency: '4s', throughput: 'scans' },
      beats: [
        { say: 'OLTP: normalized, row-oriented, the system of record for many small writes and point lookups.', show: ['OLTP', 'system of record', 'point lookups'], para: 0,
          fx: [{ sweep: ['system of record', 'point lookups'] }] },
        { say: 'OLAP: denormalized into a star, column-oriented, the analytical copy for huge scans.', show: ['OLAP', 'analytical copy', 'huge scans'], para: 0,
          fx: [{ sweep: ['analytical copy', 'huge scans'] }] },
        { say: 'You run both, and an ETL/ELT pipeline carries the facts from one shape to the other.', show: ['OLTP', 'ETL', 'OLAP'], para: 1,
          fx: [{ fly: ['OLTP', 'OLAP'], kind: 'flush', label: 'ETL', stay: false }, { pulse: 'ETL', at: 300 }] },
        { say: 'The rest of this group builds the OLAP side: the star schema, its facts and its dimensions.', show: ['OLAP'], para: 1,
          fx: [{ tag: ['OLAP', 'next: star schema'], tone: 'info' }] },
      ],
      scene: { view: 'recap', note: 'OLTP normalized for writes · OLAP denormalized for scans · ETL bridges the two.' },
    },
  ],
};
