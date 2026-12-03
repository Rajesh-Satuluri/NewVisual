/* ============================================================
   Compare — Snowflake vs Redshift vs Fabric.
   Overview matrix + six side-by-side deep-dives + an animated
   "Watch It Run" — registered into CDWH.P.compare.Modules.
   ============================================================ */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  viz.P = viz.P || {}; viz.P.compare = viz.P.compare || {};
  const B = (viz.P.compare.Modules = viz.P.compare.Modules || {});
  const Kit = viz.RedshiftKit;

  function esc(s) { return String(s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }

  const NAMES = { sf: 'Snowflake', rs: 'Amazon Redshift', fb: 'Microsoft Fabric' };

  /* ── Side-by-side concept content ───────────────────────── */
  const CONCEPTS = {
    'architecture': {
      title: 'Architecture', icon: '🏛️',
      intro: 'All three separate storage from compute — but they provision and bill that compute very differently: Snowflake\'s virtual warehouses, Redshift\'s nodes/slices (or Serverless RPUs), and Fabric\'s shared capacity.',
      takeaway: 'Compute/storage separation is universal now. The real difference is the compute unit: independent <b>virtual warehouses</b> (Snowflake), <b>MPP nodes & slices</b> or RPUs (Redshift), or one <b>shared capacity</b> in CUs across all workloads (Fabric).',
      sf: { points: ['Three layers: cloud services, virtual warehouses, storage', 'Each virtual warehouse is independent compute over shared data', 'Multi-cluster warehouses isolate workloads', 'Per-second credit billing; auto-suspend/resume'] },
      rs: { points: ['Leader node + compute nodes divided into slices (MPP)', 'RA3 separates compute from Redshift Managed Storage (S3)', 'Provisioned clusters or Serverless (RPUs)', 'Slice count fixed by node type'] },
      fb: { points: ['Unified SaaS; distributed engine over OneLake', 'Compute = one capacity (CUs) shared by every workload', 'Warehouse (T-SQL) and Lakehouse (Spark) share storage', 'Bursting + smoothing instead of cluster sizing'] },
    },
    'storage': {
      title: 'Storage & Data Skipping', icon: '🗄️',
      intro: 'Every engine is columnar and skips data using per-chunk metadata — they differ in chunk size, how skipping is tuned, and (crucially) how open the format is.',
      takeaway: 'All prune via columnar metadata. <b>Fabric is open Delta/Parquet</b> (one copy for all engines); Snowflake micro-partitions and Redshift blocks are engine-managed (Snowflake now also reads/writes Iceberg). Tuning differs: clustering keys vs sort keys vs V-Order.',
      sf: { points: ['Auto-created micro-partitions (~16 MB)', 'Per-partition min/max metadata → pruning', 'Clustering keys improve pruning on big tables', 'Proprietary storage (plus native Iceberg tables)'] },
      rs: { points: ['Columnar 1 MB blocks', 'Zone maps: per-block min/max → block skipping', 'Sort keys (compound/interleaved) drive skipping', 'Column encodings (AZ64/ZSTD…) cut I/O'] },
      fb: { points: ['Open Delta Lake (Parquet) in OneLake', 'V-Order write-time optimization speeds reads', 'Statistics + file compaction', 'One open copy read by Spark, T-SQL, Direct Lake'] },
    },
    'scaling': {
      title: 'Scaling & Concurrency', icon: '⚡',
      intro: 'Scaling-up makes one query faster; scaling-out handles many concurrent queries. Each platform has a distinct mechanism for the concurrency burst.',
      takeaway: 'Scale <b>up</b> for a single heavy query; scale <b>out</b> for concurrency. Snowflake uses <b>multi-cluster warehouses</b>, Redshift uses <b>concurrency scaling</b> (transient clusters + daily credits), Fabric uses <b>capacity bursting/smoothing</b>.',
      sf: { points: ['Resize warehouse (XS→4XL) to scale up', 'Multi-cluster warehouses auto scale-out for concurrency', 'Auto-suspend when idle, resume on demand', 'Each workload on its own warehouse = isolation'] },
      rs: { points: ['Elastic resize (minutes) or classic resize', 'Concurrency scaling: transient clusters on bursts', 'WLM queues isolate workloads; Auto WLM', 'Serverless auto-scales (RPUs) with no clusters'] },
      fb: { points: ['One capacity autoscales via bursting', 'Smoothing spreads spikes to avoid throttling', 'Pause/resume capacity to control cost', 'All workloads share the capacity (watch contention)'] },
    },
    'query-lake': {
      title: 'Querying the Data Lake', icon: '🪣',
      intro: 'Cold/historical data often lives in object storage. Each warehouse can query it without full ingestion — but the mechanism and billing differ.',
      takeaway: 'All can query the lake in place. <b>Redshift Spectrum</b> bills per data scanned in S3; <b>Fabric shortcuts</b> virtualize external storage into OneLake with no copy; <b>Snowflake external tables</b> (and Iceberg) read cloud storage directly.',
      sf: { points: ['External tables over S3 / Azure / GCS', 'Native Apache Iceberg tables', 'Materialized views can accelerate them'], code: "CREATE EXTERNAL TABLE ... \n  LOCATION = @ext_stage;" },
      rs: { points: ['Spectrum queries S3 via external tables', 'Separate elastic fleet; billed per TB scanned', 'Partition + columnar formats to cut scan'], code: "CREATE EXTERNAL SCHEMA lake\n  FROM DATA CATALOG ...;" },
      fb: { points: ['Shortcuts virtualize S3/ADLS/GCS into OneLake', 'No copy — query in place with any engine', 'Delta shortcuts appear in the SQL endpoint'], code: "-- Create a OneLake shortcut\n-- to s3://bucket/path (no copy)" },
    },
    'governance': {
      title: 'Governance & Security', icon: '🔐',
      intro: 'All three offer fine-grained security (row/column/masking) plus role-based access — they differ in the surrounding governance platform.',
      takeaway: 'RLS, CLS, and masking are table stakes everywhere. The ecosystem governance layer differs: <b>Lake Formation</b> (Redshift/AWS), <b>Microsoft Purview</b> (Fabric), and Snowflake\'s built-in policies/Horizon.',
      sf: { points: ['RBAC roles; row access & masking policies', 'Object tagging & tag-based masking', 'Horizon governance; data classification', 'Per-account, cross-cloud'] },
      rs: { points: ['AWS IAM + database RBAC roles', 'Column- & row-level security', 'Lake Formation for fine-grained lake grants', 'KMS encryption, SSL in transit'] },
      fb: { points: ['RLS, CLS, dynamic data masking', 'Microsoft Purview: catalog, lineage, labels', 'OneLake security + workspace roles/domains', 'Sensitivity labels travel with the data'] },
    },
    'ecosystem': {
      title: 'Ecosystem, Sharing & Cost', icon: '🔌',
      intro: 'The biggest practical differentiator is ecosystem fit — which cloud and BI stack you already live in — followed by the sharing model and pricing.',
      takeaway: 'Pick by ecosystem: <b>Snowflake</b> is cross-cloud with rich data sharing; <b>Redshift</b> is AWS-native (S3/Glue/SageMaker/QuickSight); <b>Fabric</b> is Microsoft/Power BI with native Direct Lake. Pricing models: credits vs node-hours/RPU-seconds vs capacity CUs.',
      sf: { points: ['Cross-cloud (AWS/Azure/GCP)', 'Secure data sharing + Marketplace', 'Snowpark for Python/ML; Cortex AI', 'Per-second credit billing'] },
      rs: { points: ['AWS-native: S3, Glue, SageMaker, QuickSight', 'Datashares (live, cross-account)', 'Redshift ML via SageMaker', 'Node-hours or RPU-seconds + RMS storage'] },
      fb: { points: ['Microsoft 365 / Power BI; native Direct Lake', 'OneLake sharing; Fabric Marketplace', 'Fabric ML + Copilot across workloads', 'Capacity (CUs) + storage; pause when idle'] },
    },
  };

  const CONCEPT_ORDER = ['architecture', 'storage', 'scaling', 'query-lake', 'governance', 'ecosystem'];

  /* ── Overview matrix ────────────────────────────────────── */
  const MATRIX = [
    ['Core model', 'Multi-cluster shared-data', 'Provisioned MPP + Serverless', 'Unified SaaS on OneLake'],
    ['Compute / storage', 'Fully separated', 'Separated on RA3 (RMS)', 'Separated (OneLake)'],
    ['Storage format', 'Micro-partitions (+ Iceberg)', 'Columnar 1 MB blocks', 'Open Delta (Parquet)'],
    ['Data skipping', 'Partition metadata + clustering', 'Zone maps + sort keys', 'V-Order + statistics'],
    ['Compute unit', 'Virtual warehouse (credits)', 'RA3 nodes / RPUs', 'Capacity / CUs (F-SKU)'],
    ['Scale-out', 'Multi-cluster warehouses', 'Concurrency scaling', 'Capacity burst/smooth'],
    ['Query the lake', 'External / Iceberg tables', 'Spectrum (S3)', 'Shortcuts (no copy)'],
    ['Replicate sources', 'Connectors / Streams', 'Federated query', 'Mirroring (CDC)'],
    ['BI integration', 'Connectors (BI tools)', 'Connectors (QuickSight…)', 'Direct Lake (native Power BI)'],
    ['In-database ML', 'Snowpark ML / Cortex', 'Redshift ML (SageMaker)', 'Fabric ML / Copilot'],
    ['Governance', 'RBAC + policies / Horizon', 'IAM/RBAC + Lake Formation', 'Purview + RLS/CLS/DDM'],
    ['Sharing', 'Secure data sharing', 'Datashares', 'OneLake sharing'],
    ['Pricing', 'Per-second credits', 'Node-hours or RPU-seconds', 'Capacity (CUs) + storage'],
    ['Ecosystem fit', 'Cross-cloud', 'AWS-native', 'Microsoft / Power BI'],
  ];

  /* ── Renderers ──────────────────────────────────────────── */
  function side(kind, data) {
    return '<div class="cmp-col cmp-col--' + kind + '">' +
      '<div class="cmp-col__head"><span class="cmp-col__dot"></span><span class="cmp-col__title">' + NAMES[kind] + '</span></div>' +
      '<div class="cmp-col__body"><ul class="cmp-points">' +
      data.points.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul>' +
      (data.code ? '<div class="cmp-code">' + esc(data.code) + '</div>' : '') +
      '</div></div>';
  }
  function jumpLinks(currentId) {
    const links = CONCEPT_ORDER.filter(id => id !== currentId)
      .map(id => '<a data-go="cmp-' + id + '">' + esc(CONCEPTS[id].title) + '</a>').join('');
    return '<div class="cmp-jump"><span class="cmp-jump__label">Compare more</span>' + links +
      '<a data-go="overview">↩ At a Glance</a></div>';
  }
  function wire(page) {
    page.querySelectorAll('.cmp-jump a[data-go]').forEach(a =>
      a.addEventListener('click', () => viz.navigate && viz.navigate(a.dataset.go)));
  }

  function conceptModule(id) {
    return { render(canvas) {
      const c = CONCEPTS[id];
      canvas.innerHTML = '';
      const page = document.createElement('div'); page.className = 'cmp-page';
      page.innerHTML =
        '<h1 class="cmp-h1">' + c.icon + ' ' + esc(c.title) + '</h1>' +
        '<p class="cmp-lead">' + esc(c.intro) + '</p>' +
        '<div class="cmp-cols">' + side('sf', c.sf) + side('rs', c.rs) + side('fb', c.fb) + '</div>' +
        '<div class="cmp-takeaway"><span class="cmp-takeaway__icon">💡</span>' +
        '<span class="cmp-takeaway__txt"><b>Bottom line —</b> ' + c.takeaway + '</span></div>' +
        jumpLinks(id);
      canvas.appendChild(page);
      wire(page);
      return { destroy() {} };
    }};
  }

  CONCEPT_ORDER.forEach(id => {
    const key = ('cmp-' + id).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
    B[key] = conceptModule(id);
  });

  /* ── Overview (matrix) ──────────────────────────────────── */
  B.overview = { render(canvas) {
    canvas.innerHTML = '';
    const page = document.createElement('div'); page.className = 'cmp-page';
    const th = '<tr><th class="rk-td-dim">Dimension</th>' +
      '<th style="color:#29b5e8">❄️ Snowflake</th><th style="color:#4da3e0">🔶 Redshift</th><th style="color:#13a884">🟢 Fabric</th></tr>';
    const rows = MATRIX.map(r => '<tr><td class="rk-td-dim">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>').join('');
    const jump = '<div class="cmp-jump"><span class="cmp-jump__label">Deep dive</span>' +
      CONCEPT_ORDER.map(id => '<a data-go="cmp-' + id + '">' + esc(CONCEPTS[id].title) + '</a>').join('') +
      '<a data-go="cmp-watch">🎬 Same Query, 3 Engines</a></div>';
    page.innerHTML =
      '<div class="cmp-hero-badge">⇄ Compare · same workload, three warehouses</div>' +
      '<h1 class="cmp-h1">Snowflake vs Redshift vs Fabric — At a Glance</h1>' +
      '<p class="cmp-lead">Three cloud data warehouses that all separate compute from storage and skip data with columnar metadata. ' +
      'They differ most in how compute is provisioned, how open the storage format is, how BI connects, and which ecosystem they fit. ' +
      'Pick a topic below to see the mechanism side by side.</p>' +
      '<div class="rk-table-wrap"><table class="rk-table"><thead>' + th + '</thead><tbody>' + rows + '</tbody></table></div>' +
      jump;
    canvas.appendChild(page);
    wire(page);
    return { destroy() {} };
  }};

  /* ── Watch It Run (animated, via the shared kit) ────────── */
  if (Kit) {
    B.cmpWatch = Kit.makeModule({
      eyebrow: '🎬 Watch It Run', title: 'Same Query, Three Engines',
      subtitle: 'A dashboard query over 2 years of Netflix watch events — see how each warehouse skips data and serves it fast. Press Play.',
      stage: { caption: 'SELECT country, SUM(minutes) WHERE watch_date >= 2024-01-01',
        groups: [
          { id: 'q', label: 'The query', nodes: [{ id: 'sql', label: 'Range filter on a huge table', sub: '2 years → last 12 months' }], connectorAfter: 'three engines, three mechanisms' },
          { id: 'engines', label: 'How each skips data', nodes: [
            { id: 'esf', label: 'Snowflake', sub: 'micro-partitions' },
            { id: 'ers', label: 'Redshift', sub: 'zone maps + sort key' },
            { id: 'efb', label: 'Fabric', sub: 'Direct Lake + V-Order' } ], connectorAfter: 'serve' },
          { id: 'serve', label: 'Serve the dashboard', nodes: [{ id: 'fast', label: 'Fast result, minimal scan' }] },
        ] },
      steps: [
        { label: 'Query', title: 'One query, a selective range filter', on: { spot: ['q'], flow: ['sql'] },
          body: 'The dashboard asks for the last 12 months from a table holding 2 years of events. The winning move on every platform is to <strong>read less data</strong>.',
          facts: ['Range-restricted predicate on a date column', 'Goal: skip everything outside the window'] },
        { label: 'Snowflake', title: 'Snowflake prunes micro-partitions', on: { spot: ['engines'], flow: ['esf'], dim: ['ers', 'efb'] },
          body: 'Cloud Services checks each micro-partition\'s min/max date and prunes those outside the range before any warehouse scans.',
          facts: ['~16 MB auto micro-partitions', 'Clustering on the date tightens pruning', 'Result cache serves exact repeats free'] },
        { label: 'Redshift', title: 'Redshift skips blocks via zone maps', on: { spot: ['engines'], flow: ['ers'], dim: ['esf', 'efb'] },
          body: 'If the table is sorted on watch_date, each 1 MB block holds a tight range, so zone maps skip blocks outside the last 12 months.',
          facts: ['1 MB blocks + per-block min/max', 'Sort key on the date is what makes skipping work', 'Result cache on the leader for repeats'] },
        { label: 'Fabric', title: 'Fabric serves it with Direct Lake', on: { spot: ['engines'], flow: ['efb'], dim: ['esf', 'ers'] },
          body: 'The Delta files are V-Ordered in OneLake; Direct Lake loads only the needed columns/segments straight into Power BI — fast and fresh, no import.',
          facts: ['Open Delta + V-Order for fast reads', 'Direct Lake: import speed, DirectQuery freshness', 'Within capacity guardrails or it falls back'] },
        { label: 'Result', title: 'Same answer, three mechanisms', on: { spot: ['serve'], conn: ['engines'], flow: ['fast'] },
          body: 'All three return the dashboard quickly by scanning a fraction of the data — micro-partition pruning, zone-map block skipping, and V-Ordered Direct Lake reads are the same idea in three forms.',
          facts: ['Columnar + metadata skipping is universal', 'Tuning differs: clustering vs sort keys vs V-Order', 'Ecosystem fit usually decides the choice'] },
      ],
      takeaways: [
        'The same selective query wins the same way everywhere: read less data',
        'Snowflake prunes micro-partitions, Redshift skips blocks via zone maps + sort keys, Fabric uses V-Ordered Direct Lake',
        'Mechanisms rhyme; pick the platform on ecosystem, openness, and BI integration',
      ],
    });
  }

  /* ============================================================
     ⚖️ Decide — decision heuristics, scenario drills, traps
     ============================================================ */
  const HEURISTICS = [
    ['Power BI is the primary consumption layer', 'Fabric', 'Direct Lake = import speed + near-live freshness, native; no import-refresh pipeline'],
    ['All-in on AWS (S3, Glue, SageMaker)', 'Redshift', 'Native integration — Spectrum, zero-ETL, datashares, Redshift ML; no new vendor or egress'],
    ['Multi-cloud, or share data across orgs/clouds', 'Snowflake', 'Truly cross-cloud with first-class secure data sharing + Marketplace (no copies)'],
    ['Hard isolation between ELT and BI, spiky concurrency', 'Snowflake', 'Separate virtual warehouses per workload; multi-cluster scale-out then auto-suspend'],
    ['One open copy for Spark + SQL + BI, no format lock-in', 'Fabric / Snowflake Iceberg', 'OneLake Delta read by every engine; Snowflake reads/writes open Iceberg'],
    ['Predictable flat monthly bill, steady usage', 'Fabric capacity / Redshift reserved RA3', 'Fixed capacity or reserved pricing is cheapest at steady high utilization'],
    ['Intermittent / bursty, pay-per-use, no admin', 'Snowflake / Redshift Serverless', 'Per-second credits or RPU-seconds; nothing to size, pay only while running'],
    ['Query cold object-store history occasionally', 'Redshift Spectrum / Snowflake external', 'Query in place, pay per TB scanned, keep only hot data in the warehouse'],
    ['Replicate operational DBs to analytics in minutes', 'Fabric Mirroring / Redshift zero-ETL', 'Managed CDC — no hand-built pipeline; pick by ecosystem (Aurora→zero-ETL)'],
    ['Heavy in-warehouse Python / ML', 'Snowflake Snowpark·Cortex / Fabric Spark', 'In-platform compute for data science without exporting data'],
  ];

  const DECISIONS = [
    { difficulty: 'intermediate',
      q: 'Microsoft 365 shop, Power BI everywhere; analysts want fresh dashboards without babysitting import refreshes. Which platform?',
      a: '**Pick: Fabric.** Direct Lake reads Delta tables in OneLake directly — you get near-import performance with near-DirectQuery freshness, and it is native to Power BI, so there is no import-refresh pipeline to maintain.\n\n**Runner-up:** Snowflake behind the Power BI connector (import or DirectQuery) if cross-cloud matters more than native freshness.\n\n**Flip if:** you are not a Microsoft shop, or you need cross-cloud external sharing → Snowflake.' },
    { difficulty: 'intermediate',
      q: 'Series-B startup already on AWS: data lands in S3, cataloged in Glue, data science on SageMaker, engineers know Postgres. Which platform?',
      a: '**Pick: Redshift.** Native AWS fit — Spectrum over S3, zero-ETL, Redshift ML via SageMaker, datashares — plus Postgres-flavored SQL your team already knows, and no new vendor or cross-cloud egress.\n\n**Runner-up:** Snowflake on AWS if you expect to go multi-cloud or do heavy external data sharing soon.\n\n**Flip if:** Power BI becomes the BI standard → Fabric.' },
    { difficulty: 'advanced',
      q: 'Global enterprise on AWS + Azure + GCP; must share governed, live datasets with external partners as data products. Which platform?',
      a: '**Pick: Snowflake.** It is the only one that is genuinely cross-cloud with first-class secure data sharing and a Marketplace — partners query live data with no copies and no egress ETL, under usage governance.\n\n**Runner-up:** Fabric OneLake sharing, but only cleanly within Microsoft tenants.\n\n**Flip if:** everything is one cloud and all consumers are internal → the cheaper native option.' },
    { difficulty: 'advanced',
      q: '9am dashboard rush spikes concurrency 10x then goes quiet; ELT must never starve BI. Which platform and design?',
      a: '**Pick: Snowflake.** Put ELT and BI on **separate virtual warehouses** (true isolation) and let the BI warehouse **multi-cluster scale out** for the burst, then auto-suspend when quiet.\n\n**Runner-up:** Redshift — concurrency scaling + WLM queues handle it well, but queues still share one cluster.\n\n**Flip if:** you are capacity-budget-bound and Microsoft-centric → Fabric, but watch shared-capacity contention (it is not isolation).' },
    { difficulty: 'advanced',
      q: 'Platform team wants ONE open copy of data queried by Spark notebooks, T-SQL, and BI, with no proprietary format lock-in. Which platform?',
      a: '**Pick: Fabric.** OneLake stores open Delta/Parquet; the Warehouse (T-SQL), Lakehouse (Spark), and Direct Lake all read the *same* copy — no duplication.\n\n**Runner-up:** Snowflake Iceberg tables — open format, but the engine is still Snowflake-centric.\n\n**Flip if:** you also need cross-cloud + external sharing → Snowflake with Iceberg.' },
    { difficulty: 'intermediate',
      q: 'Finance wants a flat, predictable monthly data-platform bill and usage is steady. Which pricing model?',
      a: '**Pick: Fabric fixed F-SKU capacity, or Redshift reserved RA3.** Capacity/reserved pricing is predictable, and steady high utilization is cheapest there rather than on per-second billing.\n\n**Runner-up:** Snowflake with resource monitors + reserved capacity.\n\n**Flip if:** usage is actually spiky/intermittent → per-second (Snowflake) or Serverless (Redshift) will beat always-on capacity.' },
    { difficulty: 'intermediate',
      q: 'Analysts occasionally query 5 years of cold events sitting in S3; you do not want to pay to store them in the warehouse. What do you do?',
      a: '**Use query-in-place:** Redshift **Spectrum** (or Snowflake external / Iceberg tables). Pay per TB scanned, keep only hot data in the DW, and partition + use columnar formats to cut the scan.\n\n**Flip if:** those queries become frequent or latency-sensitive → load the hot slice into native storage.' },
    { difficulty: 'advanced',
      q: 'Operational Aurora Postgres must feed analytics within minutes with minimal ETL to maintain. Which approach?',
      a: '**Pick managed CDC:** Redshift **zero-ETL** (from Aurora) or Fabric **Mirroring** — both replicate the source in near-real-time with no hand-built pipeline. Choose by ecosystem: AWS → zero-ETL, Microsoft → Mirroring.\n\n**Runner-up:** if already on Snowflake, a connector + Streams/Tasks.' },
    { difficulty: 'advanced',
      q: 'You must expose live, governed data to 50 external customers across different clouds, as a product. Which platform?',
      a: '**Pick: Snowflake.** Secure data sharing + Marketplace serve live data with no copies or egress, across clouds, with usage governance built in — the cleanest fit for data-as-a-product to external consumers.\n\n**Flip if:** every consumer lives in your Microsoft tenant → OneLake sharing can do it.' },
    { difficulty: 'intermediate',
      q: 'Tiny team, intermittent workload, nobody wants to manage clusters or capacity. Which platform?',
      a: '**Pick: Snowflake (auto-suspend/resume) or Redshift Serverless.** No infrastructure to size, and you pay only while queries run.\n\n**Flip if:** you need a hard budget ceiling → Fabric capacity (predictable, but always-on unless you pause it).' },
  ];

  const TRAPS = [
    { q: '"Fabric is just Power BI with extra steps."',
      a: 'Wrong. Fabric is a full lakehouse + warehouse platform — **OneLake**, a Spark **Lakehouse**, a T-SQL **Warehouse**, Data Factory pipelines, Real-Time Intelligence. Power BI is one consumption surface on top. A senior answer names OneLake and the Warehouse/Lakehouse engines, not just reports.' },
    { q: '"Redshift can\'t separate compute and storage like Snowflake."',
      a: 'Outdated. **RA3** nodes + **Redshift Managed Storage** separate compute from S3-backed storage, and **Serverless** removes clusters entirely. The separation is real; the difference is the compute *unit*, not whether it is separated.' },
    { q: '"Snowflake is always the most expensive."',
      a: 'It depends on utilization. **Auto-suspend** means you pay nothing when idle, which can beat always-on capacity for spiky workloads; a steady 24/7 load may be cheaper on reserved/capacity. Cost is a utilization question, not a sticker-price one.' },
    { q: '"Fabric\'s single capacity isolates workloads."',
      a: 'No. Every workload shares one **capacity (CUs)** — heavy ELT can throttle BI. Smoothing spreads spikes but is **not** isolation. Snowflake isolates via separate warehouses; Redshift via WLM queues + concurrency scaling.' },
    { q: '"Just pick whichever engine benchmarks fastest."',
      a: 'At this tier they are comparable and all tunable; raw speed rarely decides. **Ecosystem fit, BI integration, format openness, sharing model, and cost structure** do. Leading with a benchmark number signals junior thinking.' },
    { q: '"Open format (Iceberg/Delta) means zero lock-in."',
      a: 'The *storage* is portable, but engines, SQL dialects, security models, and proprietary features (Snowpark, Direct Lake, Spectrum, materialized views) are not. Open formats **reduce** lock-in; they do not eliminate it.' },
  ];

  function decideJump(current) {
    const items = [
      ['overview', '↩ At a Glance'],
      ['cmp-decisions', '⚖️ Decision Lab'],
      ['cmp-migration', '🔁 Migrate & Lock-in'],
      ['cmp-watch', '🎬 Same Query, 3 Engines'],
    ].filter(x => x[0] !== current);
    return '<div class="cmp-jump"><span class="cmp-jump__label">More</span>' +
      items.map(x => '<a data-go="' + x[0] + '">' + esc(x[1]) + '</a>').join('') + '</div>';
  }

  B.cmpDecisions = { render(canvas) {
    canvas.innerHTML = '';
    const page = document.createElement('div'); page.className = 'cmp-page';
    const hrows = HEURISTICS.map(r =>
      '<tr><td class="rk-td-dim">' + esc(r[0]) + '</td><td><b>' + esc(r[1]) + '</b></td><td>' + esc(r[2]) + '</td></tr>').join('');
    page.innerHTML =
      '<div class="cmp-hero-badge">⚖️ Decide · when would you pick X over Y</div>' +
      '<h1 class="cmp-h1">Decision Lab — Choosing the Right Warehouse</h1>' +
      '<p class="cmp-lead">The senior skill is not reciting features — it is mapping <b>requirements → platform</b> and defending the call, including when you would flip. Start with the heuristics, then drill the scenarios, then avoid the traps.</p>' +
      '<h2 class="cmp-h2">Fast heuristics</h2>' +
      '<div class="rk-table-wrap"><table class="rk-table"><thead><tr><th class="rk-td-dim">If you hear…</th><th>Lean toward</th><th>Because</th></tr></thead><tbody>' + hrows + '</tbody></table></div>' +
      '<h2 class="cmp-h2">Scenario drills</h2>' +
      '<p class="cmp-lead">Read the requirements, decide out loud, then reveal a strong answer with the runner-up and the flip condition.</p>' +
      '<div id="cmp-dec-acc"></div>' +
      '<h2 class="cmp-h2">Pick-the-platform traps</h2>' +
      '<p class="cmp-lead">Common instincts that sound right and get you marked down.</p>' +
      '<div id="cmp-trap-acc"></div>' +
      decideJump('cmp-decisions');
    canvas.appendChild(page);
    if (viz.QAAccordion) {
      page.querySelector('#cmp-dec-acc').appendChild(
        viz.QAAccordion.create(DECISIONS.map(d => ({ q: d.q, a: d.a, difficulty: d.difficulty })), { editPrefix: 'cmp-dec' }));
      page.querySelector('#cmp-trap-acc').appendChild(
        viz.QAAccordion.create(TRAPS.map(t => ({ q: t.q, a: t.a })), { editPrefix: 'cmp-trap' }));
    }
    wire(page);
    return { destroy() {} };
  }};

  /* ============================================================
     🔁 Migrate & Lock-in
     ============================================================ */
  const PORTABILITY = [
    ['Table data', 'High (open) / Low (proprietary)', 'Delta/Iceberg/Parquet move cleanly; micro-partitions & zone-map blocks must be re-exported'],
    ['SQL dialect', 'Partial', 'Core ANSI ports; QUALIFY, MERGE, data types, IDENTITY and semi-structured syntax differ'],
    ['Stored procs / UDFs', 'Low', 'Rewrite: Snowflake JS/Snowpark ↔ Redshift PL/pgSQL ↔ Fabric T-SQL'],
    ['Security model', 'Low', 'Remap RBAC roles ↔ IAM + DB roles ↔ Purview/workspace roles; re-author masking & RLS'],
    ['Workload management', 'Low', 'Virtual warehouses ↔ WLM queues ↔ shared capacity (CUs) are different models'],
    ['BI / semantic layer', 'Partial', 'Re-point connections; Direct Lake & semantic models are Fabric-specific'],
    ['Cost model', 'N/A — re-baseline', 'Per-second credits ↔ node-hours/RPU-seconds ↔ capacity CUs'],
  ];
  const PATHS = [
    ['Redshift → Snowflake', 'Common when multi-cloud or external data sharing becomes the driver. UNLOAD to S3 Parquet → COPY (or register as Iceberg); rewrite WLM into warehouses and PL/pgSQL into JS/Snowpark; remap IAM/Lake Formation to RBAC + policies.'],
    ['On-prem / Teradata → any cloud DW', 'Land raw extracts in object storage as Parquet, re-model into the target\'s star/medallion pattern, then rebuild transforms and security from scratch — treat SQL as a partial port, not a copy.'],
    ['Any → Fabric (Microsoft consolidation)', 'Land data as Delta in OneLake (or Mirror the operational source for CDC), then rebuild semantic models for Direct Lake. Warehouse T-SQL differs (no IDENTITY, NOT ENFORCED constraints, no QUALIFY) so re-test DDL/DML.'],
    ['Snowflake ↔ open lake', 'Use Iceberg tables so the same data stays readable by Spark/Trino/Fabric — the pragmatic hedge against engine lock-in without a full migration.'],
  ];
  const GOTCHAS = [
    'SQL dialect drift: QUALIFY exists on Snowflake & Redshift but not Fabric Warehouse; MERGE, IDENTITY, sequences and semi-structured (VARIANT vs SUPER vs OPENJSON) all differ.',
    'Generated/auto keys: IDENTITY semantics and surrogate-key patterns are not identical — validate SCD loads after moving.',
    'Performance knobs do not port: clustering keys ↔ sort keys ↔ V-Order are different tools; re-tune, do not translate.',
    'Security must be re-authored: roles, masking, RLS and catalog/lineage (Lake Formation vs Horizon vs Purview) are platform-specific.',
    'Cost re-baselining: a workload cheap on one model can be expensive on another — re-estimate before committing, not after.',
  ];

  B.cmpMigration = { render(canvas) {
    canvas.innerHTML = '';
    const page = document.createElement('div'); page.className = 'cmp-page';
    const prows = PORTABILITY.map(r =>
      '<tr><td class="rk-td-dim">' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>').join('');
    const paths = PATHS.map(p =>
      '<div class="cmp-takeaway"><span class="cmp-takeaway__icon">🔁</span><span class="cmp-takeaway__txt"><b>' + esc(p[0]) + ' — </b>' + esc(p[1]) + '</span></div>').join('');
    const gotchas = '<ul class="cmp-points">' + GOTCHAS.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul>';
    page.innerHTML =
      '<div class="cmp-hero-badge">🔁 Migrate · what moves, what gets rebuilt</div>' +
      '<h1 class="cmp-h1">Migration & Lock-in</h1>' +
      '<p class="cmp-lead">Migrations rarely fail on the data — they fail on everything around it. Know what is portable (open formats) and what you rebuild (SQL, procs, security, cost model), and you can answer the lock-in question like someone who has done it.</p>' +
      '<h2 class="cmp-h2">What actually ports?</h2>' +
      '<div class="rk-table-wrap"><table class="rk-table"><thead><tr><th class="rk-td-dim">Layer</th><th>Portable?</th><th>Notes</th></tr></thead><tbody>' + prows + '</tbody></table></div>' +
      '<h2 class="cmp-h2">Common migration paths</h2>' + paths +
      '<h2 class="cmp-h2">Gotchas that bite</h2>' + gotchas +
      '<div class="cmp-takeaway"><span class="cmp-takeaway__icon">💡</span><span class="cmp-takeaway__txt"><b>Lock-in checklist — </b> before committing, weigh: storage openness (Delta/Iceberg vs proprietary), egress cost, reliance on proprietary features (Snowpark, Direct Lake, Spectrum), SQL portability, and the security re-authoring effort. Open formats reduce lock-in; they do not remove it.</span></div>' +
      decideJump('cmp-migration');
    canvas.appendChild(page);
    wire(page);
    return { destroy() {} };
  }};
})();
