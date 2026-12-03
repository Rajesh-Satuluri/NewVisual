/* =====================================================================
   Microsoft Fabric · Project — Build a Medallion Lakehouse on OneLake
   An interview-grade, end-to-end project rendered by CDWH.ProjectKit.
   Narrative (illustrative): a streaming-media company lands raw playback
   events in a Fabric LAKEHOUSE, refines them Bronze → Silver → Gold as
   Delta tables in OneLake, and serves a DirectLake semantic model to
   Power BI. Along the way you make the Warehouse-vs-Lakehouse choice,
   rely on V-Order for fast reads, and keep the model inside its capacity
   guardrails. (Netflix-style framing is illustrative — Netflix is not a
   Microsoft Fabric customer; the architecture lessons are real.)

   Runnable steps execute in the in-browser engine (sql.js / SQLite), so
   the SQL in the ▶ runnable blocks is portable ANSI/SQLite; each step's
   CodeViewer shows the authentic Fabric dialect (Spark / T-SQL).
   ===================================================================== */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  viz.P = viz.P || {}; viz.P.fabric = viz.P.fabric || {};
  const P = viz.P.fabric;
  P.Modules = P.Modules || {};

  /* ── Sample data — raw Bronze tables (single source of truth) ───────── */
  const DATASETS = [
    {
      name: 'bronze_play_events', filename: 'bronze_play_events.csv',
      caption: 'Raw playback events exactly as ingested — including a duplicate (event_id 3 landed twice), a ' +
        'non-play "pause" event, a corrupt negative duration, and a NULL. Silver has to clean all of this.',
      columns: [
        { name: 'event_id', type: 'INTEGER' },
        { name: 'user_id', type: 'INTEGER' },
        { name: 'title_id', type: 'INTEGER' },
        { name: 'event_ts', type: 'TEXT' },
        { name: 'event_type', type: 'TEXT' },
        { name: 'ms_watched', type: 'INTEGER' },
      ],
      rows: [
        [1, 10, 100, '2025-03-01 20:00:00', 'play', 2400000],
        [2, 10, 101, '2025-03-01 21:00:00', 'play', 1200000],
        [3, 11, 100, '2025-03-02 19:30:00', 'play', 3000000],
        [3, 11, 100, '2025-03-02 19:30:00', 'play', 3000000],  // duplicate ingest of event_id 3
        [4, 11, 102, '2025-03-02 22:00:00', 'pause', 0],         // not a play
        [5, 12, 101, '2025-03-03 18:00:00', 'play', 600000],
        [6, 12, 103, '2025-03-03 18:30:00', 'play', -1],         // corrupt negative
        [7, 13, 100, '2025-03-03 20:00:00', 'play', 1800000],
        [8, 13, 102, '2025-03-04 20:00:00', 'play', 2700000],
        [9, 10, 100, '2025-03-04 21:00:00', 'play', null],       // NULL duration
      ],
    },
    {
      name: 'bronze_titles', filename: 'bronze_titles.csv',
      caption: 'Title catalog. One row per title.',
      columns: [
        { name: 'title_id', type: 'INTEGER' },
        { name: 'title', type: 'TEXT' },
        { name: 'category', type: 'TEXT' },
        { name: 'release_year', type: 'INTEGER' },
      ],
      rows: [
        [100, 'Aurora Nights', 'Drama', 2022],
        [101, 'Quantum Run', 'Sci-Fi', 2023],
        [102, 'Harbor Lights', 'Drama', 2021],
        [103, 'Deep Field', 'Documentary', 2020],
      ],
    },
    {
      name: 'bronze_title_genres', filename: 'bronze_title_genres.csv',
      caption: 'A title→genre bridge: a title can have several genres (Aurora Nights is Drama AND Mystery). ' +
        'Joining through this multiplies rows — a classic fan-out trap.',
      columns: [
        { name: 'title_id', type: 'INTEGER' },
        { name: 'genre', type: 'TEXT' },
      ],
      rows: [
        [100, 'Drama'], [100, 'Mystery'],
        [101, 'Sci-Fi'],
        [102, 'Drama'],
        [103, 'Documentary'],
      ],
    },
    {
      name: 'bronze_users', filename: 'bronze_users.csv',
      caption: 'Subscriber lookup. One row per user.',
      columns: [
        { name: 'user_id', type: 'INTEGER' },
        { name: 'country', type: 'TEXT' },
        { name: 'plan', type: 'TEXT' },
        { name: 'signup_date', type: 'TEXT' },
      ],
      rows: [
        [10, 'US', 'premium', '2024-11-02'],
        [11, 'US', 'standard', '2024-12-15'],
        [12, 'GB', 'basic', '2025-01-20'],
        [13, 'CA', 'premium', '2025-02-05'],
      ],
    },
  ];

  /* Reusable Silver CTE (portable SQLite): dedup by event_id, keep real
     play events with a positive duration, project watch_date + minutes.
     ms_watched is a whole number of minutes in this dataset, so integer
     division is exact and deterministic. */
  const SILVER_CTE =
    'WITH silver AS (\n' +
    '  SELECT event_id, user_id, title_id,\n' +
    '         substr(event_ts, 1, 10) AS watch_date,\n' +
    '         ms_watched / 60000 AS watch_minutes\n' +
    '  FROM (\n' +
    '    SELECT *,\n' +
    '           ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) AS rn\n' +
    '    FROM bronze_play_events\n' +
    '  ) d\n' +
    "  WHERE rn = 1 AND event_type = 'play' AND ms_watched > 0\n" +
    ')';

  /* ── Architecture diagram (theme-aware inline SVG) ──────────────────── */
  const DIAGRAM_SVG = [
    '<svg viewBox="0 0 880 300" role="img" aria-label="Medallion pipeline on OneLake: ingest raw events to Bronze, refine to Silver and Gold Delta tables, serve a DirectLake semantic model to Power BI" class="pk-svg">',
    '<defs><marker id="fbmedarrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">',
    '<path d="M0,0 L7,3 L0,6 Z" fill="var(--text-muted,#888)"/></marker></defs>',
    '<text x="12" y="24" class="pk-svg-lane">INGEST</text>',
    '<text x="300" y="24" class="pk-svg-lane">REFINE (Delta in OneLake)</text>',
    '<text x="700" y="24" class="pk-svg-lane">SERVE</text>',
    _box(12, 44, 160, 92, '📥 Ingest', 'Pipeline / Dataflow Gen2\nshortcut (S3, no copy)\nmirroring (CDC replica)'),
    _box(196, 92, 118, 70, '🥉 Bronze', 'raw events\nas-ingested'),
    _arrow(172, 110, 196, 110),
    _box(330, 92, 118, 70, '🥈 Silver', 'dedup · typed\nvalidated'),
    _arrow(314, 127, 330, 127),
    _box(464, 60, 150, 140, '🥇 Gold (star)', ''),
    '<text x="539" y="104" text-anchor="middle" class="pk-svg-star">dim_title</text>',
    '<text x="539" y="130" text-anchor="middle" class="pk-svg-star pk-svg-fact">fact_watch</text>',
    '<text x="539" y="156" text-anchor="middle" class="pk-svg-star">dim_user</text>',
    '<text x="539" y="182" text-anchor="middle" class="pk-svg-star">+ watch_by_category</text>',
    _arrow(448, 127, 464, 127),
    _box(648, 76, 118, 72, '📐 Semantic model', 'DirectLake\nV-Ordered Delta'),
    _arrow(614, 127, 648, 112),
    _box(786, 86, 80, 54, '📊 Power BI', 'fast + fresh'),
    _arrow(766, 112, 786, 112),
    '<text x="440" y="232" text-anchor="middle" class="pk-svg-note">One copy of data in OneLake — Spark, T-SQL, and DirectLake all read the same Delta files.</text>',
    '<text x="440" y="254" text-anchor="middle" class="pk-svg-note pk-svg-note-dim">V-Order + compaction keep reads fast and the model inside its capacity (F-SKU) guardrails.</text>',
    '</svg>',
  ].join('');

  function _box(x, y, w, h, title, body) {
    let s = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" rx="10" class="pk-svg-box"/>';
    s += '<text x="' + (x + 12) + '" y="' + (y + 24) + '" class="pk-svg-title">' + title + '</text>';
    (body || '').split('\n').forEach(function (line, i) {
      if (!line) return;
      s += '<text x="' + (x + 12) + '" y="' + (y + 44 + i * 16) + '" class="pk-svg-sub">' + line + '</text>';
    });
    return s;
  }
  function _arrow(x1, y1, x2, y2) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" class="pk-svg-arrow" marker-end="url(#fbmedarrow)"/>';
  }

  /* ── Build steps ────────────────────────────────────────────────────── */
  const BUILD = [
    {
      title: 'Choose where data lands: Lakehouse vs Warehouse, and how to ingest',
      explain: 'Two decisions up front. <strong>Lakehouse vs Warehouse:</strong> both store Delta in OneLake and ' +
        'share the SQL engine, so it is one copy either way. Raw, messy, high-volume event data with Spark/Python ' +
        'transforms points to a <strong>Lakehouse</strong> (notebooks, structured + unstructured, a read-only SQL ' +
        'analytics endpoint); a SQL-centric team needing full T-SQL read/write with multi-table transactions ' +
        'points to a <strong>Warehouse</strong>. Here we engineer in a Lakehouse and can still serve through a ' +
        'Warehouse or straight to DirectLake. <strong>How to ingest:</strong> a Data Factory <em>pipeline</em> or ' +
        '<em>Dataflow Gen2</em> to pull/transform batches and streams; a <em>shortcut</em> to reference data that ' +
        'already sits in S3/ADLS/GCS with no copy; or <em>mirroring</em> to land an operational database as a ' +
        'near-real-time CDC Delta replica. Match the mechanism to the source — don\'t copy what you can reference.',
      html: true,
      code:
        "-- Ingestion is configured in the Fabric UI / pipelines, not a single SQL statement.\n" +
        "-- The decision in words:\n" +
        "--   batch + streaming files      -> Data Factory pipeline / Dataflow Gen2  (land in Bronze)\n" +
        "--   data already in S3/ADLS/GCS  -> OneLake shortcut                       (reference, no copy)\n" +
        "--   operational Azure SQL / PG   -> Mirroring                              (near-real-time CDC replica)\n" +
        "-- All of them surface as Delta tables/files in OneLake, queryable by every engine.",
      codeTitle: 'Step 1 — ingestion & item choice (decision)',
      dialectNote: 'Ingestion is pipeline/shortcut/mirroring configuration, not runnable SQL — so this step is ' +
        'read-only. From Step 3 on, the Bronze tables are seeded for you and your SQL runs for real.',
    },
    {
      title: 'Land Bronze as Delta (raw, as-ingested)',
      explain: 'Bronze keeps the raw events <strong>exactly as they arrived</strong> (append-only) so you can ' +
        'always reprocess. In a Lakehouse you typically write Bronze with a Spark notebook; the table is open ' +
        'Delta in OneLake, instantly visible to the SQL analytics endpoint and DirectLake. One ordering gotcha: ' +
        'the read-only SQL endpoint keeps its own metadata, so brand-new tables/columns from Spark can lag until ' +
        'it syncs — sequence downstream T-SQL after the sync.',
      html: true,
      code:
        "# Spark notebook (PySpark) — land raw events as a Delta table in the Lakehouse\n" +
        "df = spark.read.json('Files/landing/play_events/*.json')\n" +
        "(df.write\n" +
        "   .format('delta')\n" +
        "   .mode('append')          # Bronze is append-only\n" +
        "   .saveAsTable('bronze_play_events'))",
      codeTitle: 'Step 2 — write Bronze Delta (Spark)',
      dialectNote: 'Writing Delta from Spark is Lakehouse-native and can\'t run in the in-browser engine — so ' +
        'Steps 1–2 are read-only. The raw rows above are already loaded for the runnable steps below.',
    },
    {
      title: 'Silver: dedup, filter, and type the events',
      explain: 'Silver turns raw into trustworthy. Here that means: <strong>deduplicate</strong> on the natural ' +
        'event key (event_id landed twice), keep only real <strong>play</strong> events with a <strong>positive ' +
        'duration</strong> (drop the pause, the negative, and the NULL), and project a clean <code>watch_date</code> ' +
        'and <code>watch_minutes</code>. This is the reliable base every Gold mart is built on.',
      html: true,
      code:
        "-- Lakehouse Spark SQL (or notebook) writing the Silver Delta table\n" +
        "CREATE OR REPLACE TABLE silver_play_events AS\n" +
        "SELECT event_id, user_id, title_id,\n" +
        "       CAST(event_ts AS DATE)        AS watch_date,\n" +
        "       ms_watched / 60000            AS watch_minutes\n" +
        "FROM (\n" +
        "  SELECT *,\n" +
        "         ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) AS rn\n" +
        "  FROM bronze_play_events\n" +
        ") d\n" +
        "WHERE rn = 1 AND event_type = 'play' AND ms_watched > 0;",
      codeTitle: 'Step 3 — Silver cleaning (Spark SQL)',
      dialectNote: 'Spark SQL casts with CAST(event_ts AS DATE); the runnable engine (SQLite) uses ' +
        'substr(event_ts, 1, 10) for the date part — same result. There is no QUALIFY, so the dedup uses a ' +
        'derived table with ROW_NUMBER.',
      run: {
        task: 'Build the Silver set from bronze_play_events: deduplicate on event_id (keep one row), keep only ' +
          "event_type = 'play' with ms_watched > 0, and return event_id, user_id, title_id, watch_date (date part " +
          'of event_ts), watch_minutes (ms_watched / 60000). Order by event_id.',
        ordered: true,
        starter:
          '-- Dedup event_id with ROW_NUMBER, then filter to real plays with positive duration\n' +
          'SELECT event_id, user_id, title_id,\n' +
          '       substr(event_ts, 1, 10) AS watch_date,\n' +
          '       ms_watched / 60000 AS watch_minutes\n' +
          'FROM (\n' +
          '  SELECT *, /* row number per event_id */ AS rn\n' +
          '  FROM bronze_play_events\n' +
          ') d\n' +
          '-- WHERE keep one row per event_id, only plays, positive duration\n' +
          'ORDER BY event_id;',
        solution:
          'SELECT event_id, user_id, title_id,\n' +
          '       substr(event_ts, 1, 10) AS watch_date,\n' +
          '       ms_watched / 60000 AS watch_minutes\n' +
          'FROM (\n' +
          '  SELECT *,\n' +
          '         ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY event_ts) AS rn\n' +
          '  FROM bronze_play_events\n' +
          ') d\n' +
          "WHERE rn = 1 AND event_type = 'play' AND ms_watched > 0\n" +
          'ORDER BY event_id;',
        hint: 'Partition by event_id for ROW_NUMBER, keep rn = 1, and add event_type = \'play\' AND ms_watched > 0 ' +
          '(which also drops the NULL duration).',
        note: 'Expected 6 rows (events 1, 2, 3, 5, 7, 8). The duplicate of event 3, the pause, the negative, and ' +
          'the NULL are all removed.',
      },
    },
    {
      title: 'Gold: daily watch-minutes by category',
      explain: 'Gold is the curated, business-ready layer. Join the clean Silver events to the title catalog and ' +
        'aggregate to the grain the dashboard needs — here, total watch-minutes per day per category.',
      code:
        "CREATE OR REPLACE TABLE gold_watch_by_category AS\n" +
        "SELECT s.watch_date, t.category,\n" +
        "       SUM(s.watch_minutes) AS watch_minutes\n" +
        "FROM   silver_play_events s\n" +
        "JOIN   bronze_titles t ON t.title_id = s.title_id\n" +
        "GROUP BY s.watch_date, t.category\n" +
        "ORDER BY s.watch_date, t.category;",
      codeTitle: 'Step 4 — Gold category mart',
      run: {
        task: 'From the Silver events joined to bronze_titles, return watch_date, category, and total watch_minutes ' +
          'per day per category. Order by watch_date, then category.',
        ordered: true,
        starter:
          SILVER_CTE + '\n' +
          'SELECT s.watch_date, t.category,\n' +
          '       /* total minutes */ AS watch_minutes\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          '-- GROUP BY + ORDER BY\n;',
        solution:
          SILVER_CTE + '\n' +
          'SELECT s.watch_date, t.category,\n' +
          '       SUM(s.watch_minutes) AS watch_minutes\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          'GROUP BY s.watch_date, t.category\n' +
          'ORDER BY s.watch_date, t.category;',
        hint: 'GROUP BY watch_date and category; SUM(watch_minutes); then ORDER BY both.',
        note: 'Expected 6 rows, e.g. 2025-03-01 Drama 40, 2025-03-01 Sci-Fi 20, 2025-03-02 Drama 50, …',
      },
    },
    {
      title: 'Gold: most-watched titles mart',
      explain: 'A second Gold mart the BI team asks for: total watch-minutes and play count per title, ranked. ' +
        'Because Silver is already deduped and filtered, this is a clean aggregate — no fan-out, no double counting.',
      code:
        "CREATE OR REPLACE TABLE gold_title_watch AS\n" +
        "SELECT t.title, t.category,\n" +
        "       SUM(s.watch_minutes) AS watch_minutes,\n" +
        "       COUNT(*)             AS plays\n" +
        "FROM   silver_play_events s\n" +
        "JOIN   bronze_titles t ON t.title_id = s.title_id\n" +
        "GROUP BY t.title, t.category\n" +
        "ORDER BY watch_minutes DESC;",
      codeTitle: 'Step 5 — Gold most-watched mart',
      run: {
        task: 'From the Silver events joined to bronze_titles, return title, category, total watch_minutes, and ' +
          'plays (number of play events) per title. Order by watch_minutes DESC.',
        ordered: true,
        starter:
          SILVER_CTE + '\n' +
          'SELECT t.title, t.category,\n' +
          '       /* total minutes */ AS watch_minutes,\n' +
          '       /* play count */ AS plays\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          '-- GROUP BY + ORDER BY watch_minutes DESC\n;',
        solution:
          SILVER_CTE + '\n' +
          'SELECT t.title, t.category,\n' +
          '       SUM(s.watch_minutes) AS watch_minutes,\n' +
          '       COUNT(*) AS plays\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          'GROUP BY t.title, t.category\n' +
          'ORDER BY watch_minutes DESC;',
        hint: 'GROUP BY title and category; SUM(watch_minutes) and COUNT(*); ORDER BY watch_minutes DESC.',
        note: 'Expected: Aurora Nights 120/3, Harbor Lights 45/1, Quantum Run 30/2.',
      },
    },
    {
      title: 'Serve it: a DirectLake semantic model to Power BI',
      explain: 'Build a semantic model on the Gold layer and bind it with <strong>DirectLake</strong> — Power BI ' +
        'reads the Delta columns from OneLake directly: import-like speed, DirectQuery-like freshness, no copy and ' +
        'no scheduled refresh. Two things keep it fast and safe: keep the Gold Delta <strong>V-Ordered and ' +
        'compacted</strong> (V-Order is a write-time Parquet optimization the Fabric engines read fastest, and ' +
        'compaction avoids the small-file problem), and watch the <strong>capacity</strong>. DirectLake needs a ' +
        'Fabric capacity; its guardrails (row counts, Parquet file counts, model size) scale with the F-SKU, and ' +
        'if a growing model exceeds them it silently <strong>falls back to DirectQuery</strong> (slower). Because ' +
        'all workloads share one capacity with smoothing/bursting, a heavy batch can throttle BI — so schedule ' +
        'heavy jobs off-peak, right-size or isolate the capacity, and keep Gold compacted to stay within ' +
        'guardrails.',
      html: true,
      code:
        "-- Keep Gold read-optimized for DirectLake.\n" +
        "-- Lakehouse (Spark) maintenance on the Delta tables:\n" +
        "OPTIMIZE gold_title_watch;              -- compact small files (V-Order on write in Fabric)\n" +
        "VACUUM  gold_title_watch RETAIN 168 HOURS;  -- remove files outside the retention window\n" +
        "-- Then: create a semantic model over Gold, set storage mode = Direct Lake,\n" +
        "-- and build Power BI reports on it. No import, no refresh schedule.",
      codeTitle: 'Step 6 — DirectLake serving + maintenance',
      dialectNote: 'OPTIMIZE / VACUUM are Delta maintenance commands you run in the Lakehouse via Spark. (The ' +
        'Fabric Warehouse compacts its Delta automatically in the background and does not expose user OPTIMIZE/' +
        'VACUUM.) Building the semantic model and setting DirectLake is UI configuration — so this step is read-only.',
    },
  ];

  /* ── Debug the pipeline — real medallion traps ──────────────────────── */
  const DEBUG = [
    {
      kind: 'fix',
      title: 'Watch-minutes are inflated — Bronze duplicates weren\'t removed',
      brief: 'A teammate built the Gold title mart straight off Bronze and the numbers look too high. Bronze has a ' +
        'duplicate ingest of event_id 3, so that play is counted twice. Fix the query so each event counts once ' +
        '(dedup on event_id, keep real plays with positive duration). Return title and watch_minutes, ordered by ' +
        'watch_minutes DESC.',
      spec: {
        task: 'Return title and total watch_minutes per title, counting each event exactly once (dedup event_id, ' +
          "only event_type = 'play' with ms_watched > 0). Order by watch_minutes DESC.",
        ordered: true,
        starter:
          '-- BUG: aggregates Bronze directly, so the duplicate event_id 3 is double-counted\n' +
          'SELECT t.title, SUM(b.ms_watched / 60000) AS watch_minutes\n' +
          'FROM bronze_play_events b\n' +
          'JOIN bronze_titles t ON t.title_id = b.title_id\n' +
          "WHERE b.event_type = 'play' AND b.ms_watched > 0\n" +
          'GROUP BY t.title\n' +
          'ORDER BY watch_minutes DESC;',
        solution:
          SILVER_CTE + '\n' +
          'SELECT t.title, SUM(s.watch_minutes) AS watch_minutes\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          'GROUP BY t.title\n' +
          'ORDER BY watch_minutes DESC;',
        hint: 'Deduplicate on event_id first (ROW_NUMBER in a derived table, keep rn = 1), then aggregate. The ' +
          'duplicate of event 3 should be collapsed to one row.',
        note: 'Correct: Aurora Nights 120, Harbor Lights 45, Quantum Run 30. The buggy query reports Aurora ' +
          'Nights 170 because event 3 is counted twice.',
      },
      lesson:
        '<p><strong>Clean at Silver, aggregate at Gold.</strong> Bronze is raw and append-only, so it legitimately ' +
        'contains duplicates, late re-sends, and corrupt rows. Aggregating straight off Bronze bakes those defects ' +
        'into every metric. The medallion discipline is: dedup/validate once in Silver, then build Gold on the ' +
        'clean layer.</p>' +
        '<p><strong>Interview framing:</strong> "I never aggregate off the raw Bronze layer. Dedup on the natural ' +
        'event key and filter invalid rows in Silver, then Gold is a clean aggregate. If a metric looks inflated, ' +
        'the first thing I check is whether the grain was deduplicated."</p>',
    },
    {
      kind: 'fix',
      title: 'Totals double after joining the genre bridge',
      brief: 'To add genre to the mart, a teammate joined the clean Silver events through bronze_title_genres — ' +
        'but Aurora Nights has two genres, so its watch-minutes doubled. Fix it so each title\'s minutes are ' +
        'correct (don\'t fan out through the multi-row bridge for a minutes total). Return title and watch_minutes, ' +
        'ordered by watch_minutes DESC.',
      spec: {
        task: 'Return title and total watch_minutes per title WITHOUT fan-out from the genre bridge. Order by ' +
          'watch_minutes DESC.',
        ordered: true,
        starter:
          SILVER_CTE + '\n' +
          '-- BUG: joining the title→genre bridge multiplies rows for multi-genre titles\n' +
          'SELECT t.title, SUM(s.watch_minutes) AS watch_minutes\n' +
          'FROM silver s\n' +
          'JOIN bronze_title_genres g ON g.title_id = s.title_id\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          'GROUP BY t.title\n' +
          'ORDER BY watch_minutes DESC;',
        solution:
          SILVER_CTE + '\n' +
          'SELECT t.title, SUM(s.watch_minutes) AS watch_minutes\n' +
          'FROM silver s\n' +
          'JOIN bronze_titles t ON t.title_id = s.title_id\n' +
          'GROUP BY t.title\n' +
          'ORDER BY watch_minutes DESC;',
        hint: 'A measure lives at the event grain. Don\'t join a one-to-many bridge (title→genre) before summing — ' +
          'it multiplies the measure. Join only the 1:1 title lookup, or pre-aggregate minutes before attaching genres.',
        note: 'Correct: Aurora Nights 120, Harbor Lights 45, Quantum Run 30. The buggy query doubles Aurora ' +
          'Nights to 240 because it has two genres.',
      },
      lesson:
        '<p><strong>Fan-out through a bridge.</strong> Joining a fact/measure to a one-to-many table multiplies ' +
        'each measure row by the number of matches, so any SUM is inflated. Aggregate the measure at its native ' +
        'grain first, or only join dimensions that are 1:1 with the grain; attach many-valued attributes (genres) ' +
        'with a separate aggregation or COUNT(DISTINCT).</p>' +
        '<p><strong>Interview framing:</strong> "Before I SUM across a join I ask what the grain of each table is ' +
        'and whether the join changed it. A many-valued attribute like genre goes through a bridge, so I never sum ' +
        'a measure through it — I pre-aggregate at the event grain and attach genre separately."</p>',
    },
    {
      kind: 'investigate',
      title: 'The DirectLake dashboard got slow after the Gold table grew',
      scenario: {
        id: 'fb-proj-med-directlake',
        area: 'project-medallion',
        symptom: 'A DirectLake report on the Gold layer was fast, but after months of streaming micro-batches it ' +
          'is slow, and diagnostics show some visuals running in DirectQuery instead of DirectLake.',
        steps: [
          {
            prompt: 'A DirectLake model is suddenly answering in DirectQuery. What usually causes that?',
            evidence: 'Capacity/Performance diagnostics label the slow visuals as DirectQuery; the Gold table grew well past its earlier size and file count.',
            insight: 'DirectLake falls back to DirectQuery, per query and silently, when a model exceeds its per-SKU guardrails.',
            choices: [
              { text: 'The model exceeded a DirectLake guardrail (rows, Parquet file count, or model size) for its F-SKU and fell back.', correct: true,
                why: 'DirectLake has per-SKU guardrails; crossing them triggers transparent DirectQuery fallback, which is slower.' },
              { text: 'OneLake deleted the Gold table.', correct: false,
                why: 'The report still works, just slower — consistent with fallback, not data loss.' },
              { text: 'DirectLake only works for the first month and then expires.', correct: false,
                why: 'There is no such expiry; behavior tracks data growth and guardrails.' },
            ],
          },
          {
            prompt: 'The Gold table has thousands of tiny Parquet files from constant micro-batch writes. How does that make it worse?',
            evidence: 'The table directory holds a very large number of small Parquet files relative to its size.',
            insight: 'The small-file problem adds metadata/I-O per scan and pushes a model toward the file-count guardrail.',
            choices: [
              { text: 'Many small files inflate the Parquet file count (toward the guardrail) and slow every scan — the small-file problem.', correct: true,
                why: 'Fewer, larger, columnar files read faster and keep the model under the file-count guardrail.' },
              { text: 'Small files are always faster because they parallelize better.', correct: false,
                why: 'Thousands of tiny files add metadata and I/O overhead; analytics engines prefer fewer, larger files.' },
              { text: 'File count has no effect on DirectLake.', correct: false,
                why: 'Parquet file count is one of the DirectLake guardrails.' },
            ],
          },
          {
            prompt: 'What is the right fix to get back to DirectLake?',
            evidence: 'The data is fine; the problem is file layout and size relative to the SKU.',
            insight: 'Compact + V-Order to shrink the footprint, and/or move to a larger SKU where guardrails lift — not switch to Import.',
            choices: [
              { text: 'OPTIMIZE/compact the Gold Delta with V-Order (and trim/partition the model); if still over, move to a larger F-SKU.', correct: true,
                why: 'Compaction + V-Order shrink file count and speed scans; a larger SKU lifts guardrails — both restore DirectLake.' },
              { text: 'Convert the semantic model to Import mode on an hourly refresh.', correct: false,
                why: 'That abandons freshness and duplicates data — a workaround, not a fix for the layout/guardrail issue.' },
              { text: 'Delete old rows until the table is small again.', correct: false,
                why: 'Loses data and does not fix the file layout; the small-file problem returns on the next writes.' },
            ],
          },
        ],
        rootCause: 'Constant micro-batch writes created the small-file problem and grew the Gold table past a ' +
          'DirectLake guardrail for its F-SKU, so DirectLake fell back to DirectQuery for affected visuals.',
        resolution: 'Compact the Gold Delta with V-Order (and trim/partition the model) to shrink the footprint; ' +
          'if it is still over the guardrail, move to a larger F-SKU. Verify in diagnostics that visuals return to ' +
          'DirectLake.',
        prevention: 'Schedule regular table maintenance (compaction + V-Order), batch writes where possible, ' +
          'monitor for fallback in the Capacity Metrics app, and size the SKU to the model.',
        interviewAnswer: 'DirectLake falls back to DirectQuery, silently and per query, when a model crosses its ' +
          'per-SKU guardrails — here the Gold table grew and micro-batches created thousands of small Parquet ' +
          'files (the small-file problem), inflating the file count. I\'d compact and V-Order the Delta, trim/' +
          'partition the model, and if still over, move to a larger F-SKU — rather than switching to Import and ' +
          'losing freshness.',
      },
    },
  ];

  /* ── Interview discussion ───────────────────────────────────────────── */
  const QA = [
    { difficulty: 'easy',
      q: 'What is the medallion architecture and what does each layer do?',
      a: 'A layered refinement pattern on the lakehouse: Bronze keeps raw data as-ingested (append-only, full ' +
         'history, minimal transformation); Silver is cleaned, deduplicated, typed and conformed — the reliable ' +
         'analytics base; Gold is curated, aggregated, business-ready marts (often star schemas) that reports and ' +
         'semantic models consume. In Fabric every layer is Delta in OneLake, so it is one copy readable by Spark, ' +
         'T-SQL, and DirectLake.' },
    { difficulty: 'medium',
      q: 'Lakehouse or Warehouse for this pipeline — how do you decide?',
      a: 'Both store Delta in OneLake and share the SQL engine, so it is one copy either way; the choice is about ' +
         'how you work. Raw, high-volume event data with Spark/Python transforms fits a Lakehouse (notebooks, ' +
         'structured + unstructured, read-only SQL endpoint). A SQL-centric team needing full T-SQL read/write and ' +
         'multi-table transactions fits a Warehouse. A common pattern is to engineer Bronze/Silver in a Lakehouse ' +
         'and serve Gold through a Warehouse or straight to a DirectLake model.' },
    { difficulty: 'medium',
      q: 'What is DirectLake and why use it to serve the Gold layer?',
      a: 'DirectLake lets Power BI read the Gold Delta columns in OneLake directly into the engine — import-like ' +
         'speed with DirectQuery-like freshness, and no duplicate copy or scheduled refresh. It is ideal for Gold ' +
         'because the marts are already curated and V-Ordered, so reports are fast and always current without an ' +
         'ETL hop into an imported model.' },
    { difficulty: 'hard',
      q: 'What are DirectLake\'s guardrails and what happens when you exceed them?',
      a: 'DirectLake needs a Fabric capacity, and it has guardrails — row counts, Parquet file counts, and model ' +
         'size — that scale with the F-SKU. If a growing model exceeds a guardrail (or hits an unsupported ' +
         'construct), queries silently fall back to DirectQuery, which is slower. You fix it by shrinking the ' +
         'footprint (compaction, V-Order, fewer columns, partitioning) or moving to a larger SKU where the ' +
         'guardrails lift.' },
    { difficulty: 'medium',
      q: 'What is V-Order and why does it matter for DirectLake?',
      a: 'V-Order is a Fabric write-time optimization of the Parquet files (sorting/encoding) that the Fabric ' +
         'engines read especially fast — it is still standard, open Delta/Parquet. Combined with compaction (fewer, ' +
         'larger files), it makes DirectLake column loads and scans materially faster and helps keep the model ' +
         'within the file-count and size guardrails.' },
    { difficulty: 'hard',
      q: 'How do capacities and throttling affect a shared Fabric pipeline like this?',
      a: 'All workloads — the Spark Silver/Gold jobs, pipeline runs, and DirectLake queries — draw on one shared ' +
         'capacity (an F-SKU measured in CUs). Fabric smooths usage over time and bursts for short spikes, but ' +
         'sustained overload accumulates carryforward and then throttles in stages (interactive delay → interactive ' +
         'rejection → background rejection). So a heavy batch can slow BI. Mitigate by scheduling heavy jobs ' +
         'off-peak, right-sizing the SKU, or isolating noisy workloads on a separate capacity, and watch the ' +
         'Capacity Metrics app.' },
    { difficulty: 'medium',
      q: 'Shortcut vs mirroring vs pipeline — when do you use each to ingest?',
      a: 'A shortcut references data that already lives elsewhere (S3/ADLS/GCS/another OneLake item) with no copy — ' +
         'query it in place. Mirroring replicates an operational database (Azure SQL, PostgreSQL, Snowflake, Cosmos ' +
         'DB) into OneLake as a near-real-time CDC Delta replica, with no ETL to author and sync compute that does ' +
         'not consume your CUs. Pipelines / Dataflows Gen2 pull and transform batch and streaming data into Bronze. ' +
         'Rule of thumb: don\'t copy what you can reference (shortcut); don\'t ETL what you can mirror; use pipelines ' +
         'for everything else.' },
    { difficulty: 'medium',
      q: 'Why dedup and validate in Silver rather than in Gold or in Power BI?',
      a: 'Bronze is raw and legitimately contains duplicates, re-sends and corrupt rows. If you clean only in Gold ' +
         'you repeat the work per mart; if you clean in Power BI you push heavy transforms into BI and recompute per ' +
         'report. Cleaning once in Silver gives every Gold mart and semantic model a single trustworthy base, and ' +
         'keeps metrics consistent across reports.' },
    { difficulty: 'hard',
      q: 'New Silver tables written by Spark aren\'t visible to a T-SQL step yet. Why, and how do you handle it?',
      a: 'The Lakehouse SQL analytics endpoint is a read-only projection with its own metadata, so tables/columns ' +
         'Spark writes can lag until the endpoint syncs. Only Delta tables (not loose files) ever appear there. ' +
         'Handle it by refreshing the endpoint metadata and sequencing downstream T-SQL after the sync in your ' +
         'orchestration — don\'t assume writes are instantly visible to every surface.' },
    { difficulty: 'hard',
      q: 'How would you make this pipeline incremental and idempotent?',
      a: 'Land Bronze append-only (or via mirroring/shortcut), then process only new data in Silver — e.g. a ' +
         'high-water-mark on event timestamp or Spark Structured Streaming / Delta change feed — and dedup on the ' +
         'natural event key so re-processing a batch is a no-op. Build Gold with MERGE/overwrite-by-partition so ' +
         're-runs converge, run regular OPTIMIZE/V-Order maintenance, and add row-count and uniqueness tests so a ' +
         'bad load is caught before it reaches the DirectLake model.' },
  ];

  /* ── Assemble the project spec ──────────────────────────────────────── */
  const SPEC = {
    id: 'fb-project-medallion',
    eyebrow: '🥇 Project · End-to-end · Fabric Lakehouse',
    title: 'Build a Medallion Lakehouse on OneLake',
    lead: 'You\'re building analytics for an illustrative streaming-media company on <strong>Microsoft Fabric</strong>. ' +
      'Raw playback events land in a <strong>Lakehouse</strong>; you refine them <strong>Bronze → Silver → Gold</strong> ' +
      'as Delta tables in <strong>OneLake</strong>, then serve a <strong>DirectLake</strong> semantic model to Power ' +
      'BI — fast and always fresh, no copy. Along the way you make the Warehouse-vs-Lakehouse choice, lean on ' +
      '<strong>V-Order</strong> for fast reads, and keep the model inside its <strong>capacity</strong> guardrails. ' +
      '(Netflix-style framing is illustrative — Netflix is not a Fabric customer; the lessons are real.)',
    meta: {
      role: 'Data Engineer', difficulty: 'Intermediate', duration: '45–60 min',
      skills: ['Medallion (Bronze/Silver/Gold)', 'Lakehouse vs Warehouse', 'OneLake / Delta', 'Shortcuts & mirroring',
        'Dedup & windowing', 'DirectLake', 'V-Order', 'Capacity & throttling'],
    },
    goals: [
      'Choose Lakehouse vs Warehouse and the right ingestion mechanism (pipeline / shortcut / mirroring)',
      'Land Bronze raw events as Delta in OneLake (append-only)',
      'Build a clean Silver layer: dedup on the event key, drop invalid rows, type the data',
      'Serve curated Gold marts (watch-by-category, most-watched titles) from the star',
      'Bind a DirectLake semantic model and keep it fast with V-Order + compaction',
      'Diagnose medallion traps: Bronze-duplicate inflation, bridge fan-out, DirectLake fallback',
    ],
    diagram: { caption: 'The shape you\'re building — a medallion lakehouse on OneLake serving DirectLake BI.', svg: DIAGRAM_SVG },
    seedNote: 'Four raw Bronze extracts. Download them to load into your own Fabric Lakehouse, or just read the ' +
      'previews — the very same rows seed the in-browser engine, so every runnable step checks your SQL against ' +
      'real results. Runnable blocks are generic SQLite; each step shows the authentic Fabric dialect (Spark / T-SQL).',
    datasets: DATASETS,
    build: BUILD,
    debug: DEBUG,
    qa: QA,
  };

  P.Modules.projectMedallion = {
    render(canvas) {
      if (!viz.ProjectKit) {
        canvas.appendChild(Object.assign(document.createElement('p'),
          { textContent: 'Project renderer unavailable.' }));
        return { destroy() {} };
      }
      return viz.ProjectKit.render(canvas, SPEC);
    },
  };
})();
