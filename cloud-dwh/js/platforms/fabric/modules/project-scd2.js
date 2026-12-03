/* =====================================================================
   Microsoft Fabric · Project — SCD Type 2 in a Fabric Warehouse
   An interview-grade, end-to-end project rendered by CDWH.ProjectKit.
   Narrative (illustrative): a streaming-media company keeps a SUBSCRIBER
   dimension that must retain history — plan upgrades, country moves,
   pause/resume. You build an SCD Type 2 dimension in the Fabric
   WAREHOUSE (full T-SQL, multi-table transactions) from a change feed:
   version every change with a validity window + current flag, answer
   point-in-time questions, and apply changes the Fabric way — hash-detect,
   expire-and-insert, idempotent re-runs — while respecting the Warehouse's
   real T-SQL limits (no IDENTITY, NOT ENFORCED constraints, no QUALIFY).

   Runnable steps execute in the in-browser engine (sql.js / SQLite), so
   the SQL in the ▶ runnable blocks is portable ANSI/SQLite; each step's
   CodeViewer shows the idiomatic Fabric Warehouse T-SQL.
   ===================================================================== */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  viz.P = viz.P || {}; viz.P.fabric = viz.P.fabric || {};
  const P = viz.P.fabric;
  P.Modules = P.Modules || {};

  /* ── Sample data — a subscriber change feed (single source of truth) ── */
  const DATASETS = [
    {
      name: 'src_subscriber_feed', filename: 'subscriber_feed.csv',
      caption: 'Each row is a new known state of a subscriber, effective from a date. ' +
        'Ava and Noah change several times; Mia never changes (one version). ' +
        '(Illustrative streaming-media data — not a real company.)',
      columns: [
        { name: 'subscriber_id', type: 'INTEGER' },
        { name: 'effective_date', type: 'TEXT' },
        { name: 'full_name', type: 'TEXT' },
        { name: 'country', type: 'TEXT' },
        { name: 'plan', type: 'TEXT' },
        { name: 'status', type: 'TEXT' },
      ],
      rows: [
        [1, '2024-01-10', 'Ava Chen', 'US', 'basic', 'active'],
        [1, '2024-07-01', 'Ava Chen', 'US', 'standard', 'active'],
        [1, '2025-02-15', 'Ava Chen', 'US', 'premium', 'active'],
        [2, '2024-03-05', 'Liam Patel', 'GB', 'standard', 'active'],
        [2, '2025-01-20', 'Liam Patel', 'IE', 'standard', 'active'],
        [3, '2024-02-20', 'Noah Kim', 'US', 'premium', 'active'],
        [3, '2024-11-11', 'Noah Kim', 'US', 'premium', 'paused'],
        [3, '2025-06-01', 'Noah Kim', 'US', 'premium', 'active'],
        [4, '2024-05-15', 'Mia Garcia', 'CA', 'basic', 'active'],
      ],
    },
  ];

  /* Reusable reconstruction CTE (shared by several runnable steps).
     Portable SQLite form: ROW_NUMBER for the surrogate key, LEAD to close
     each window the day before the next change, 9999-12-31 while current. */
  const SCD2_CTE =
    'WITH scd2 AS (\n' +
    '  SELECT\n' +
    '    ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n' +
    '    subscriber_id, full_name, country, plan, status,\n' +
    '    effective_date AS valid_from,\n' +
    "    COALESCE(\n" +
    "      date(LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date), '-1 day'),\n" +
    "      '9999-12-31'\n" +
    '    ) AS valid_to,\n' +
    '    CASE WHEN LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date)\n' +
    '         IS NULL THEN 1 ELSE 0 END AS is_current\n' +
    '  FROM src_subscriber_feed\n' +
    ')';

  /* ── Architecture / timeline diagram (theme-aware inline SVG) ───────── */
  const DIAGRAM_SVG = [
    '<svg viewBox="0 0 880 320" role="img" aria-label="SCD2 flow in a Fabric Warehouse: a change feed is hash-compared, the current row is expired and a new version inserted, producing a versioned dimension timeline" class="pk-svg">',
    '<defs><marker id="fbscdarrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">',
    '<path d="M0,0 L7,3 L0,6 Z" fill="var(--text-muted,#888)"/></marker></defs>',
    '<text x="12" y="22" class="pk-svg-lane">CHANGE FEED (staging)</text>',
    '<text x="250" y="22" class="pk-svg-lane">T-SQL DETECT &amp; APPLY</text>',
    '<text x="560" y="22" class="pk-svg-lane">dim_subscriber (Ava Chen, subscriber_id = 1)</text>',
    _box(12, 40, 160, 96, '🔁 New state', 'subscriber_id=1\nplan: premium\nstatus: active\neffective 2025-02-15'),
    _box(206, 40, 150, 96, '🧮 Hash compare', 'HASHBYTES over\ntracked cols\n≠ current? → change'),
    _arrow(172, 88, 206, 88),
    _box(206, 160, 150, 70, '✂️ Expire + insert', 'MERGE expires old\n(valid_to, is_current=0)\nINSERT new version'),
    _arrow(281, 136, 281, 160),
    _arrow(356, 88, 400, 88),
    '<text x="400" y="56" class="pk-svg-sub">v1  basic</text>',
    '<rect x="480" y="46" width="110" height="16" rx="3" class="pk-svg-bar"/>',
    '<text x="596" y="58" class="pk-svg-tiny">2024-01-10 → 2024-06-30 · is_current=0</text>',
    '<text x="400" y="86" class="pk-svg-sub">v2  standard</text>',
    '<rect x="480" y="76" width="110" height="16" rx="3" class="pk-svg-bar"/>',
    '<text x="596" y="88" class="pk-svg-tiny">2024-07-01 → 2025-02-14 · is_current=0</text>',
    '<text x="400" y="116" class="pk-svg-sub">v3  premium</text>',
    '<rect x="480" y="106" width="110" height="16" rx="3" class="pk-svg-bar pk-svg-bar-cur"/>',
    '<text x="596" y="118" class="pk-svg-tiny">2025-02-15 → 9999-12-31 · is_current=1</text>',
    '<text x="480" y="150" class="pk-svg-note">Every version is its own surrogate key; facts point at the version current at event time.</text>',
    '<text x="206" y="262" class="pk-svg-note">↻ A Data Factory pipeline / Dataflow Gen2 runs a stored proc on a schedule — only changed keys are touched.</text>',
    '<text x="206" y="284" class="pk-svg-note pk-svg-note-dim">as-of query: WHERE @as_of BETWEEN valid_from AND valid_to · all Delta in OneLake</text>',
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
      '" class="pk-svg-arrow" marker-end="url(#fbscdarrow)"/>';
  }

  /* ── Build steps ────────────────────────────────────────────────────── */
  const BUILD = [
    {
      title: 'Model the SCD2 dimension in the Warehouse (mind the T-SQL limits)',
      explain: 'An SCD Type 2 dimension keeps a new row for every version of a subscriber. The <strong>surrogate ' +
        'key</strong> identifies the version; the <strong>business key</strong> (subscriber_id) ties versions ' +
        'together; the validity window and is_current flag say which version applied when. Two Fabric-Warehouse ' +
        'specifics bite here: there is <strong>no IDENTITY / auto-increment</strong>, so you generate the ' +
        'surrogate key yourself (ROW_NUMBER on load, or a key table); and PRIMARY KEY / UNIQUE constraints can ' +
        'only be created as <code>NOT ENFORCED</code>, so they document intent but never block a duplicate — you ' +
        'enforce uniqueness in your load logic and with data tests.',
      html: true,
      code:
        "-- Fabric Warehouse DDL. No IDENTITY column type; constraints are NOT ENFORCED.\n" +
        "CREATE TABLE dbo.dim_subscriber (\n" +
        "  subscriber_sk  BIGINT      NOT NULL,   -- version surrogate key (you populate it)\n" +
        "  subscriber_id  INT         NOT NULL,   -- business / natural key\n" +
        "  full_name      VARCHAR(100),\n" +
        "  country        VARCHAR(2),\n" +
        "  plan           VARCHAR(20),\n" +
        "  status         VARCHAR(20),\n" +
        "  valid_from     DATE        NOT NULL,\n" +
        "  valid_to       DATE        NOT NULL,   -- 9999-12-31 while current\n" +
        "  is_current     BIT         NOT NULL,\n" +
        "  row_hash       BINARY(32)              -- HASHBYTES of tracked cols, for change detection\n" +
        ");\n" +
        "-- Optional: declare intent, but Fabric does not enforce it.\n" +
        "ALTER TABLE dbo.dim_subscriber\n" +
        "  ADD CONSTRAINT PK_dim_subscriber PRIMARY KEY NONCLUSTERED (subscriber_sk) NOT ENFORCED;",
      codeTitle: 'Step 1 — dimension DDL (Fabric Warehouse T-SQL)',
      dialectNote: 'Fabric Warehouse has no IDENTITY and no ENFORCED keys — so a surrogate key is generated on ' +
        'load (ROW_NUMBER) and uniqueness is your responsibility. It is still full T-SQL with multi-table ' +
        'transactions, storing the table as Delta in OneLake.',
    },
    {
      title: 'Backfill the full history from the change feed',
      explain: 'Before applying daily changes, reconstruct history from the feed. Each subscriber\'s rows become ' +
        'versions: valid_from is the effective date, valid_to is the day before the next change (or 9999-12-31 ' +
        'if none), and the last version is current.',
      code:
        "INSERT INTO dbo.dim_subscriber\n" +
        "  (subscriber_sk, subscriber_id, full_name, country, plan, status,\n" +
        "   valid_from, valid_to, is_current)\n" +
        "SELECT\n" +
        "  ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n" +
        "  subscriber_id, full_name, country, plan, status,\n" +
        "  effective_date AS valid_from,\n" +
        "  COALESCE(\n" +
        "    DATEADD(day, -1, LEAD(effective_date) OVER (\n" +
        "      PARTITION BY subscriber_id ORDER BY effective_date)),\n" +
        "    CAST('9999-12-31' AS DATE)\n" +
        "  ) AS valid_to,\n" +
        "  CASE WHEN LEAD(effective_date) OVER (\n" +
        "         PARTITION BY subscriber_id ORDER BY effective_date) IS NULL\n" +
        "       THEN 1 ELSE 0 END AS is_current\n" +
        "FROM dbo.stg_subscriber_feed;",
      codeTitle: 'Step 2 — backfill history (Fabric Warehouse T-SQL)',
      dialectNote: 'Fabric uses DATEADD(day, -1, …) and a BIT flag; the runnable engine (SQLite) uses ' +
        "date(…, '-1 day') and 1/0 — same logic, same result.",
      run: {
        task: 'Rebuild the full SCD2 dimension from src_subscriber_feed. Return subscriber_sk (ROW_NUMBER ordered ' +
          'by subscriber_id, effective_date), subscriber_id, full_name, country, plan, status, valid_from ' +
          '(= effective_date), valid_to (day before the next change for that subscriber, else 9999-12-31), and ' +
          'is_current (1 for the latest version per subscriber, else 0). Order by subscriber_sk.',
        ordered: true,
        starter:
          '-- Fill in valid_to and is_current using LEAD(effective_date)\n' +
          'SELECT\n' +
          '  ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n' +
          '  subscriber_id, full_name, country, plan, status,\n' +
          '  effective_date AS valid_from,\n' +
          '  /* valid_to */ AS valid_to,\n' +
          '  /* is_current */ AS is_current\n' +
          'FROM src_subscriber_feed\n' +
          'ORDER BY subscriber_sk;',
        solution:
          'SELECT\n' +
          '  ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n' +
          '  subscriber_id, full_name, country, plan, status,\n' +
          '  effective_date AS valid_from,\n' +
          "  COALESCE(\n" +
          "    date(LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date), '-1 day'),\n" +
          "    '9999-12-31'\n" +
          '  ) AS valid_to,\n' +
          '  CASE WHEN LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date)\n' +
          '       IS NULL THEN 1 ELSE 0 END AS is_current\n' +
          'FROM src_subscriber_feed\n' +
          'ORDER BY subscriber_sk;',
        hint: 'valid_to = date(LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date), ' +
          "'-1 day'), defaulted to '9999-12-31'. is_current = 1 when that LEAD is NULL.",
        note: 'Runnable form is generic SQLite; the Fabric Warehouse T-SQL above uses DATEADD and a BIT flag.',
      },
    },
    {
      title: 'Answer a point-in-time (as-of) question',
      explain: 'The whole point of SCD2 is historically-correct answers: "what plan and status was each ' +
        'subscriber on 2024-12-31?" You filter to the version whose window contains that date.',
      code:
        "SELECT subscriber_id, country, plan, status\n" +
        "FROM dbo.dim_subscriber\n" +
        "WHERE CAST('2024-12-31' AS DATE) BETWEEN valid_from AND valid_to\n" +
        "ORDER BY subscriber_id;",
      codeTitle: 'Step 3 — as-of query (Fabric Warehouse T-SQL)',
      run: {
        task: 'Using the rebuilt dimension, return each subscriber\'s country, plan and status AS OF 2024-12-31 ' +
          '(one row per subscriber). Columns: subscriber_id, country, plan, status. Order by subscriber_id.',
        ordered: true,
        starter:
          SCD2_CTE + '\n' +
          'SELECT subscriber_id, country, plan, status\n' +
          'FROM scd2\n' +
          "-- keep only the version whose window contains 2024-12-31\n" +
          'ORDER BY subscriber_id;',
        solution:
          SCD2_CTE + '\n' +
          'SELECT subscriber_id, country, plan, status\n' +
          'FROM scd2\n' +
          "WHERE '2024-12-31' BETWEEN valid_from AND valid_to\n" +
          'ORDER BY subscriber_id;',
        hint: "Add WHERE '2024-12-31' BETWEEN valid_from AND valid_to — each subscriber has exactly one version " +
          'covering that date.',
        note: 'Expected: Ava → US/standard/active, Liam → GB/standard/active, Noah → US/premium/paused, Mia → CA/basic/active.',
      },
    },
    {
      title: 'Detect real changes with a hash (skip no-op versions)',
      explain: 'On each load you only want to version subscribers whose tracked attributes actually changed. ' +
        'Hashing the tracked columns turns "did anything change?" into a single equality check. In the Fabric ' +
        'Warehouse use <code>HASHBYTES(\'SHA2_256\', …)</code>; store it on the dimension so the next load is one ' +
        'cheap comparison per key.',
      html: true,
      code:
        "-- Compare an incoming batch to the current version by hash\n" +
        "WITH incoming AS (\n" +
        "  SELECT subscriber_id, full_name, country, plan, status,\n" +
        "         HASHBYTES('SHA2_256',\n" +
        "           CONCAT(country, '|', plan, '|', status)) AS row_hash\n" +
        "  FROM dbo.stg_subscriber_feed_today\n" +
        ")\n" +
        "SELECT i.*\n" +
        "FROM incoming i\n" +
        "LEFT JOIN dbo.dim_subscriber d\n" +
        "  ON d.subscriber_id = i.subscriber_id AND d.is_current = 1\n" +
        "WHERE d.subscriber_id IS NULL          -- brand-new subscriber\n" +
        "   OR d.row_hash <> i.row_hash;        -- a tracked column changed",
      codeTitle: 'Step 4 — change detection (Fabric Warehouse T-SQL)',
      dialectNote: 'HASHBYTES(\'SHA2_256\', …) is the Fabric-supported hash; the idea (hash the tracked columns ' +
        'and compare to the current version) is what stops the load creating no-op versions when nothing ' +
        'meaningful changed.',
    },
    {
      title: 'Apply changes: expire the old version, insert the new one',
      explain: 'This is the step interviewers probe hardest. Fabric Warehouse supports <strong>T-SQL MERGE</strong>, ' +
        'but a single MERGE pass still acts <em>once</em> per matched target row — and SCD2 needs <em>two</em> ' +
        'actions for a changed key: <strong>expire</strong> the current row AND <strong>insert</strong> a new ' +
        'version. The clean, idempotent pattern is a MERGE that expires matched current rows, then an INSERT of ' +
        'the new current versions — all inside one multi-table transaction so the two steps commit together.',
      html: true,
      code:
        "BEGIN TRAN;\n\n" +
        "-- 1) expire the current rows whose tracked attributes changed\n" +
        "MERGE dbo.dim_subscriber AS d\n" +
        "USING dbo.changed_rows AS c\n" +
        "  ON d.subscriber_id = c.subscriber_id AND d.is_current = 1\n" +
        "WHEN MATCHED AND d.row_hash <> c.row_hash THEN\n" +
        "  UPDATE SET valid_to = DATEADD(day, -1, c.effective_date), is_current = 0;\n\n" +
        "-- 2) insert the new current version for new + changed keys\n" +
        "INSERT INTO dbo.dim_subscriber\n" +
        "  (subscriber_sk, subscriber_id, full_name, country, plan, status,\n" +
        "   valid_from, valid_to, is_current, row_hash)\n" +
        "SELECT\n" +
        "  (SELECT COALESCE(MAX(subscriber_sk),0) FROM dbo.dim_subscriber)\n" +
        "     + ROW_NUMBER() OVER (ORDER BY c.subscriber_id),\n" +
        "  c.subscriber_id, c.full_name, c.country, c.plan, c.status,\n" +
        "  c.effective_date, CAST('9999-12-31' AS DATE), 1, c.row_hash\n" +
        "FROM dbo.changed_rows c;\n\n" +
        "COMMIT;",
      codeTitle: 'Step 5 — expire + insert (Fabric Warehouse T-SQL)',
      dialectNote: 'Fabric supports MERGE and multi-table transactions, but one MERGE pass matches a target row ' +
        'once — so expire (MERGE/UPDATE the current row) and insert (the new version) are two actions wrapped in ' +
        'BEGIN TRAN…COMMIT. The surrogate key is advanced from MAX(subscriber_sk) since there is no IDENTITY.',
    },
    {
      title: 'Make it idempotent and orchestrate it',
      explain: 'Wrap the detect → expire → insert logic in a stored procedure and schedule it with a Data Factory ' +
        'pipeline (or a Dataflow Gen2 + Notebook). Because the apply is keyed on the row hash and only touches ' +
        'changed keys, re-running the same batch is a no-op — the load converges. Add a data test asserting ' +
        '<em>exactly one is_current row per subscriber_id</em>; if it ever fails, the apply has a bug.',
      html: true,
      code:
        "CREATE PROCEDURE dbo.sp_apply_scd2 AS\n" +
        "BEGIN\n" +
        "  -- 1) stage today's batch, 2) HASHBYTES compare vs current,\n" +
        "  -- 3) MERGE-expire changed current rows, 4) INSERT new versions.\n" +
        "  -- Re-running with the same batch changes nothing (hash match).\n" +
        "END;\n\n" +
        "-- Orchestrate: a Data Factory pipeline runs the proc on a schedule/trigger.\n" +
        "-- Data test (fail the load if it ever returns rows):\n" +
        "SELECT subscriber_id, COUNT(*) AS current_rows\n" +
        "FROM dbo.dim_subscriber\n" +
        "WHERE is_current = 1\n" +
        "GROUP BY subscriber_id\n" +
        "HAVING COUNT(*) > 1;",
      codeTitle: 'Step 6 — orchestration + idempotency (Fabric)',
      dialectNote: 'Fabric Warehouse supports stored procedures; Data Factory pipelines (or Dataflows Gen2 / ' +
        'Notebooks) schedule them. Idempotency comes from hashing + touching only changed keys, not from a ' +
        'built-in change stream.',
      run: {
        task: 'Write the data test: from the rebuilt dimension, return each subscriber_id that has MORE THAN ONE ' +
          'current version (is_current = 1) and the count. A correct SCD2 build returns zero rows. Columns: ' +
          'subscriber_id, current_rows. Order by subscriber_id.',
        ordered: true,
        starter:
          SCD2_CTE + '\n' +
          'SELECT subscriber_id, COUNT(*) AS current_rows\n' +
          'FROM scd2\n' +
          '-- keep only current versions, group, and keep keys with > 1\n' +
          'GROUP BY subscriber_id;',
        solution:
          SCD2_CTE + '\n' +
          'SELECT subscriber_id, COUNT(*) AS current_rows\n' +
          'FROM scd2\n' +
          'WHERE is_current = 1\n' +
          'GROUP BY subscriber_id\n' +
          'HAVING COUNT(*) > 1\n' +
          'ORDER BY subscriber_id;',
        hint: 'Filter is_current = 1, GROUP BY subscriber_id, and keep HAVING COUNT(*) > 1. A healthy build has ' +
          'exactly one current row per key, so the test returns no rows.',
        note: 'Expected: no rows — the reconstruction yields exactly one current version per subscriber.',
      },
    },
  ];

  /* ── Debug — real SCD2 traps (Fabric-flavoured) ─────────────────────── */
  const DEBUG = [
    {
      kind: 'fix',
      title: 'Overlapping validity windows',
      brief: 'This build set valid_to to the NEXT change date itself (inclusive), so on a change date TWO ' +
        'versions satisfy BETWEEN valid_from AND valid_to — an as-of query would return duplicates. Fix the ' +
        'build so windows never overlap (use the day before the next change). Return the full dimension ordered ' +
        'by subscriber_sk.',
      spec: {
        task: 'Return the full SCD2 dimension (subscriber_sk, subscriber_id, full_name, country, plan, status, ' +
          'valid_from, valid_to, is_current) with NON-overlapping windows. Order by subscriber_sk.',
        ordered: true,
        starter:
          '-- BUG: valid_to = the next effective_date (inclusive) => windows touch/overlap\n' +
          'SELECT\n' +
          '  ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n' +
          '  subscriber_id, full_name, country, plan, status,\n' +
          '  effective_date AS valid_from,\n' +
          "  COALESCE(\n" +
          '    LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date),\n' +
          "    '9999-12-31'\n" +
          '  ) AS valid_to,\n' +
          '  CASE WHEN LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date)\n' +
          '       IS NULL THEN 1 ELSE 0 END AS is_current\n' +
          'FROM src_subscriber_feed\n' +
          'ORDER BY subscriber_sk;',
        solution:
          'SELECT\n' +
          '  ROW_NUMBER() OVER (ORDER BY subscriber_id, effective_date) AS subscriber_sk,\n' +
          '  subscriber_id, full_name, country, plan, status,\n' +
          '  effective_date AS valid_from,\n' +
          "  COALESCE(\n" +
          "    date(LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date), '-1 day'),\n" +
          "    '9999-12-31'\n" +
          '  ) AS valid_to,\n' +
          '  CASE WHEN LEAD(effective_date) OVER (PARTITION BY subscriber_id ORDER BY effective_date)\n' +
          '       IS NULL THEN 1 ELSE 0 END AS is_current\n' +
          'FROM src_subscriber_feed\n' +
          'ORDER BY subscriber_sk;',
        hint: "Wrap the LEAD in date(…, '-1 day') (DATEADD(day,-1,…) in Fabric) so each version ends the day " +
          'before the next one begins.',
      },
      lesson:
        '<p><strong>Closed vs half-open intervals.</strong> If valid_to equals the next version\'s valid_from, ' +
        'the change date belongs to both versions and <code>BETWEEN valid_from AND valid_to</code> returns two ' +
        'rows. Two safe conventions: end the window the day before the next change (closed interval, what we do ' +
        'here), or store an exclusive valid_to and query <code>valid_from &lt;= d AND d &lt; valid_to</code> ' +
        '(half-open).</p>' +
        '<p><strong>Interview framing:</strong> "I pick one interval convention and keep it everywhere. Half-open ' +
        '[valid_from, valid_to) never overlaps and needs no date arithmetic; with a closed interval I set valid_to ' +
        'to the day before the next change. Then an as-of query returns exactly one version per key."</p>',
    },
    {
      kind: 'fix',
      title: 'Don\'t trust a NOT ENFORCED key to dedupe for you',
      brief: 'A teammate declared a UNIQUE constraint on (subscriber_id, is_current) expecting Fabric to block a ' +
        'second current row — but Fabric constraints are NOT ENFORCED, so duplicates slipped in. Until the apply ' +
        'is fixed, write the query that still returns exactly one current row per subscriber (the latest version) ' +
        'so the dashboard is correct. Return subscriber_id, plan, status, valid_from for current rows; order by subscriber_id.',
      spec: {
        task: 'From the reconstructed dimension, return exactly one CURRENT row per subscriber (their latest ' +
          'version): subscriber_id, plan, status, valid_from. Order by subscriber_id.',
        ordered: true,
        starter:
          SCD2_CTE + '\n' +
          '-- BUG assumption: a UNIQUE constraint guarantees one current row. It does not in Fabric.\n' +
          '-- Defensively keep the latest version per subscriber.\n' +
          'SELECT subscriber_id, plan, status, valid_from\n' +
          'FROM scd2\n' +
          'ORDER BY subscriber_id;',
        solution:
          SCD2_CTE + '\n' +
          'SELECT subscriber_id, plan, status, valid_from\n' +
          'FROM (\n' +
          '  SELECT subscriber_id, plan, status, valid_from,\n' +
          '         ROW_NUMBER() OVER (PARTITION BY subscriber_id ORDER BY valid_from DESC) AS rn\n' +
          '  FROM scd2\n' +
          ') t\n' +
          'WHERE rn = 1\n' +
          'ORDER BY subscriber_id;',
        hint: 'Rank versions per subscriber by valid_from DESC and keep rn = 1 (no QUALIFY in Fabric — use a ' +
          'derived table). This is correct even if duplicate "current" rows exist.',
        note: 'Fabric PRIMARY KEY / UNIQUE constraints are NOT ENFORCED — uniqueness must come from your load ' +
          'logic and data tests, never from the constraint.',
      },
      lesson:
        '<p><strong>Constraints are metadata, not guards.</strong> In the Fabric Warehouse, PRIMARY KEY, UNIQUE ' +
        'and FOREIGN KEY can only be created <code>NOT ENFORCED</code>. They help the optimizer and document ' +
        'intent, but the engine will happily insert a duplicate. Deduplication and one-current-row-per-key must ' +
        'be guaranteed by your MERGE/INSERT logic and verified by data tests.</p>' +
        '<p><strong>Interview framing:</strong> "I never rely on a Fabric constraint to enforce uniqueness — they ' +
        'are NOT ENFORCED. I dedupe in the load (ROW_NUMBER, derived table — there is no QUALIFY) and add a test ' +
        'asserting one is_current row per business key."</p>',
    },
    {
      kind: 'investigate',
      title: 'Two "current" rows appear after the nightly SCD2 load',
      scenario: {
        id: 'fb-proj-scd2-twocurrent',
        area: 'project-scd2',
        symptom: 'A dashboard that filters WHERE is_current = 1 suddenly shows some subscribers twice. The nightly ' +
          'SCD2 stored proc "succeeded". Each duplicated subscriber has two rows with is_current = 1 and ' +
          'overlapping windows.',
        steps: [
          {
            prompt: 'Two current rows per key — where do you look first?',
            evidence: 'A quick GROUP BY subscriber_id HAVING COUNT(*) > 1 (filtered to is_current = 1) pinpoints the broken keys.',
            insight: 'Confirm the invariant break (one current row per key) before theorising about causes.',
            choices: [
              { text: 'Query the dimension for subscriber_ids with more than one is_current row and inspect their windows.', correct: true,
                why: 'Confirms exactly which keys broke and whether old versions failed to expire — the fastest lead.' },
              { text: 'Add a UNIQUE constraint on (subscriber_id, is_current) and assume Fabric will block it.', correct: false,
                why: 'Fabric constraints are NOT ENFORCED — a UNIQUE constraint will not stop the duplicate.' },
              { text: 'Tell BI to add SELECT DISTINCT and move on.', correct: false,
                why: 'That hides a real data-integrity bug; totals and joins are still wrong underneath.' },
            ],
          },
          {
            prompt: 'The apply is a SINGLE MERGE keyed on subscriber_id that, WHEN MATCHED, UPDATEs the row to the ' +
              'new attributes (Type-1 style) and WHEN NOT MATCHED inserts. Old rows are never expired. Why does ' +
              'that fall short for SCD2?',
            evidence: 'A MERGE matches each target row at most once and takes one action per matched row.',
            insight: 'SCD2 needs two actions on the same key — expire the old row AND insert a new version — which one MERGE pass cannot do.',
            choices: [
              { text: 'SCD2 needs two actions for one key (expire the old row AND insert a new version); one MERGE ' +
                  'pass acts once per matched row, so it either overwrites history (Type 1) or leaves the old row current.', correct: true,
                why: 'Exactly — a WHEN MATCHED UPDATE of attributes is Type 1; it never closes the old version, so you get overlaps/duplicates.' },
              { text: 'MERGE is unsupported in Fabric, so it silently did nothing.', correct: false,
                why: 'Fabric supports T-SQL MERGE; the problem is the logic, not availability.' },
              { text: 'The capacity was too small, so half the MERGE was skipped.', correct: false,
                why: 'Capacity never silently skips part of a statement; the logic simply never expired old rows.' },
            ],
          },
          {
            prompt: 'What\'s the correct, idempotent fix?',
            evidence: 'The expire and the insert are distinct actions and must both run for a changed key.',
            insight: 'Expire matched current rows (MERGE/UPDATE valid_to + is_current = 0) and THEN insert the new versions, in one transaction, driven by a hash so re-runs are no-ops.',
            choices: [
              { text: 'MERGE to expire matched current rows (set valid_to + is_current = 0) and then INSERT the new ' +
                  'versions, wrapped in BEGIN TRAN…COMMIT; key the apply on HASHBYTES so re-runs are idempotent.', correct: true,
                why: 'Restores exactly one current row per key, commits both actions together, and makes the load safe to re-run.' },
              { text: 'Switch all dimension loads to full truncate-and-reload every night.', correct: false,
                why: 'A nightly full rebuild is costly and abandons incremental loading instead of fixing the apply.' },
              { text: 'Delete the older version whenever a new one arrives.', correct: false,
                why: 'Deleting history defeats the purpose of SCD2 — you lose the point-in-time record.' },
            ],
          },
        ],
        rootCause: 'The apply used a single MERGE that updated attributes in place (Type-1 behaviour) and never ' +
          'expired the old current row, so two is_current rows accumulated per changed key — and the NOT ENFORCED ' +
          'UNIQUE constraint did nothing to stop it.',
        resolution: 'Split the apply into expire (MERGE/UPDATE the matched current row: set valid_to and ' +
          'is_current = 0) and insert (the new current version), inside one transaction. Backfill-fix the ' +
          'duplicated keys by closing the older of each pair.',
        prevention: 'Drive the apply from a HASHBYTES comparison so it processes only changed keys and re-runs ' +
          'idempotently; add a data test asserting exactly one is_current row per business key (Fabric will not ' +
          'enforce that for you).',
        interviewAnswer: 'SCD2 is two actions on one key — expire plus insert — and a single MERGE pass acts once ' +
          'per matched row, so the one-MERGE version overwrote attributes Type-1 style and never closed the old ' +
          'row, leaving two current rows. Fabric\'s UNIQUE constraint is NOT ENFORCED, so nothing blocked it. I\'d ' +
          'expire matched current rows then insert the new versions in one transaction, drive it from HASHBYTES ' +
          'for idempotency, and add a one-current-row-per-key test.',
      },
    },
  ];

  /* ── Interview discussion ───────────────────────────────────────────── */
  const QA = [
    { difficulty: 'easy',
      q: 'What is a slowly changing dimension, and how do Type 1, Type 2 and Type 3 differ?',
      a: 'A dimension whose attributes change over time. Type 1 overwrites the old value (no history). Type 2 keeps ' +
         'history by adding a new versioned row (valid_from/valid_to/is_current), so facts can join to the value ' +
         'that was true at event time. Type 3 keeps a limited history in extra columns (e.g. previous_value). ' +
         'Type 2 is the default when you need full point-in-time truth.' },
    { difficulty: 'medium',
      q: 'Why build SCD2 in a Fabric Warehouse rather than a Lakehouse SQL endpoint?',
      a: 'The Warehouse is the T-SQL read/write experience with multi-table transactions, so you can expire and ' +
         'insert inside one BEGIN TRAN…COMMIT. The Lakehouse SQL analytics endpoint is read-only — it can SELECT ' +
         'but cannot UPDATE/INSERT/MERGE — so the apply would have to run in Spark instead. Both store Delta in ' +
         'OneLake, so the resulting dimension is one copy either way.' },
    { difficulty: 'hard',
      q: 'The Fabric Warehouse has no IDENTITY column. How do you generate surrogate keys for SCD2?',
      a: 'Generate them on load: ROW_NUMBER() over the batch for the initial backfill, and ' +
         'MAX(subscriber_sk) + ROW_NUMBER() (or a dedicated key/sequence table you increment transactionally) for ' +
         'incremental inserts. The key just has to be unique and stable per version — it does not have to be ' +
         'engine-generated. Do the increment inside the same transaction as the insert to avoid races.' },
    { difficulty: 'hard',
      q: 'Fabric lets you declare PRIMARY KEY / UNIQUE constraints. Can you rely on them to prevent duplicate current rows?',
      a: 'No. In the Fabric Warehouse those constraints can only be NOT ENFORCED — they inform the optimizer and ' +
         'document intent but never block an insert. Uniqueness and one-current-row-per-key must come from your ' +
         'load logic (dedupe with ROW_NUMBER, expire-then-insert) and be verified with a data test that fails the ' +
         'load if the invariant breaks.' },
    { difficulty: 'hard',
      q: 'Why can\'t a single MERGE implement SCD2, even though Fabric supports MERGE?',
      a: 'A MERGE matches each target row at most once and performs one action for it, but SCD2 needs two actions ' +
         'for a changed key: expire the old current row and insert a new version. A WHEN MATCHED UPDATE of the ' +
         'attributes is just Type 1 (it overwrites history); it never closes the old row. The standard fix is a ' +
         'MERGE/UPDATE that expires the matched current row, then a separate INSERT of the new version, wrapped ' +
         'in one transaction.' },
    { difficulty: 'medium',
      q: 'How do you write a historically-correct "as of" query?',
      a: 'Filter to the version whose window contains the date: WHERE as_of BETWEEN valid_from AND valid_to (closed ' +
         'interval) or valid_from <= as_of AND as_of < valid_to (half-open). With non-overlapping windows that ' +
         'returns exactly one version per business key. To join a fact to history, join on business key AND the ' +
         'fact\'s event date falling inside the window.' },
    { difficulty: 'medium',
      q: 'How do you avoid creating no-op versions when the source resends an unchanged row?',
      a: 'Hash the tracked columns with HASHBYTES(\'SHA2_256\', …) and store the hash on the current version. On ' +
         'each load, create a new version only when the incoming hash differs from the current one (or the key is ' +
         'new). That keeps the dimension from churning versions when untracked columns move or the source resends ' +
         'identical rows.' },
    { difficulty: 'hard',
      q: 'How do you keep the SCD2 load idempotent without a change stream like Snowflake Streams?',
      a: 'Fabric has no built-in exactly-once change stream for this, so idempotency comes from the apply itself: ' +
         'key it on the row hash so an already-applied change is a no-op, guard the insert with a "not already ' +
         'current with this hash" check, wrap expire+insert in one transaction, and assert one is_current row per ' +
         'key after the load. A replay or retry then converges to the same state.' },
    { difficulty: 'medium',
      q: 'Where would you run the SCD2 apply on a schedule in Fabric?',
      a: 'Wrap the detect → expire → insert in a stored procedure and invoke it from a Data Factory pipeline on a ' +
         'schedule or trigger (optionally after a Dataflow Gen2 / Notebook stages the batch). The pipeline gives ' +
         'scheduling, monitoring and retries; the proc keeps the apply transactional and idempotent.' },
    { difficulty: 'hard',
      q: 'A change arrives out of order (an older effective_date after a newer one). What breaks and how do you handle it?',
      a: 'A naive "expire current, insert new" would wrongly supersede the newer version. Handle it by rebuilding ' +
         'the affected key\'s timeline from all its changes ordered by effective_date (recomputing valid_from/' +
         'valid_to/is_current with the windowed reconstruction), rather than only appending. That is why the ' +
         'LEAD-based reconstruction is a robust repair tool, not just an initial load.' },
  ];

  /* ── Assemble the spec ──────────────────────────────────────────────── */
  const SPEC = {
    id: 'fb-project-scd2',
    eyebrow: '🕰️ Project · End-to-end · Fabric Warehouse',
    title: 'Slowly-Changing Dimensions (Type 2) in a Fabric Warehouse',
    lead: 'An illustrative streaming service\'s subscribers change over time — they upgrade plans, move countries, ' +
      'pause and resume. The warehouse has to answer "<em>what was true then?</em>", not just "what\'s true now". ' +
      'You\'ll build an <strong>SCD Type 2</strong> subscriber dimension in the <strong>Fabric Warehouse</strong> ' +
      'from a change feed: version every change with a validity window and current flag, answer point-in-time ' +
      'questions, and apply changes the Fabric way — HASHBYTES change detection, MERGE-expire plus INSERT in one ' +
      'transaction, idempotent re-runs — while respecting the Warehouse\'s real T-SQL limits (no IDENTITY, ' +
      'NOT ENFORCED constraints, no QUALIFY).',
    meta: {
      role: 'Analytics Engineer', difficulty: 'Intermediate–Advanced', duration: '45–60 min',
      skills: ['SCD Type 2', 'Fabric Warehouse T-SQL', 'Surrogate keys (no IDENTITY)', 'Validity windows',
        'LEAD / windowing', 'HASHBYTES change detection', 'MERGE + transactions', 'NOT ENFORCED constraints'],
    },
    goals: [
      'Model an SCD2 dimension in the Warehouse (surrogate key without IDENTITY, NOT ENFORCED constraints)',
      'Backfill full history from a change feed with window functions',
      'Write historically-correct point-in-time (as-of) queries',
      'Detect real changes with HASHBYTES and apply them with MERGE-expire + INSERT in one transaction',
      'Make the apply idempotent and orchestrate it with a stored proc + Data Factory pipeline',
      'Fix the classic SCD2 bugs: overlapping windows, unenforced keys, two current rows',
    ],
    diagram: { caption: 'How a change becomes a new version in the Warehouse — and the versioned timeline it produces.', svg: DIAGRAM_SVG },
    seedNote: 'One file: a subscriber change feed (illustrative). Download it to follow along, or just read the ' +
      'preview — the same rows seed every runnable step, so your SCD2 reconstruction is checked against real ' +
      'results. The runnable blocks are generic SQLite; each step shows the idiomatic Fabric Warehouse T-SQL.',
    datasets: DATASETS,
    build: BUILD,
    debug: DEBUG,
    qa: QA,
  };

  P.Modules.projectScd2 = {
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
