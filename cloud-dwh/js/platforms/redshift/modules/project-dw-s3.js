/* =====================================================================
   Redshift · Project — Build a Data Warehouse from S3 Raw Files
   A full, interview-grade end-to-end project rendered by CDWH.ProjectKit.
   Narrative: you are the first data engineer at "Streamly", a DTC
   streaming service on AWS. Daily extracts land in S3; you build a
   layered warehouse — COPY into staging, model a star schema with the
   right distribution + sort keys, serve a revenue mart, and automate it
   with idempotent incremental reloads (native MERGE). Along the way you
   fix the exact bugs interviewers love to probe (fan-out, mixed-grain,
   and a silent COPY under-load caught via STL_LOAD_ERRORS).
   ===================================================================== */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  viz.P = viz.P || {}; viz.P.redshift = viz.P.redshift || {};
  const P = viz.P.redshift;
  P.Modules = P.Modules || {};

  /* ── Sample data — the single source of truth (previews, CSVs, seed) ── */
  const DATASETS = [
    {
      name: 'stg_customers', filename: 'customers.csv',
      caption: 'Who subscribed — one row per customer. Note Sara Lind has never ordered.',
      columns: [
        { name: 'customer_id', type: 'INTEGER' },
        { name: 'full_name', type: 'TEXT' },
        { name: 'email', type: 'TEXT' },
        { name: 'country', type: 'TEXT' },
        { name: 'signup_date', type: 'TEXT' },
        { name: 'segment', type: 'TEXT' },
      ],
      rows: [
        [1, 'Ava Chen', 'ava.chen@example.com', 'US', '2025-01-12', 'consumer'],
        [2, 'Liam Patel', 'liam.patel@example.com', 'GB', '2025-02-03', 'consumer'],
        [3, 'Noah Kim', 'noah.kim@example.com', 'US', '2025-02-20', 'business'],
        [4, 'Mia Garcia', 'mia.garcia@example.com', 'CA', '2025-03-15', 'consumer'],
        [5, 'Ethan Novak', 'ethan.novak@example.com', 'US', '2025-04-01', 'business'],
        [6, 'Zoe Muller', 'zoe.muller@example.com', 'DE', '2025-05-10', 'consumer'],
        [7, 'Omar Haddad', 'omar.haddad@example.com', 'AE', '2025-06-22', 'business'],
        [8, 'Sara Lind', 'sara.lind@example.com', 'SE', '2025-07-05', 'consumer'],
      ],
    },
    {
      name: 'stg_products', filename: 'products.csv',
      caption: 'The catalog of add-on devices/merch. Water Bottle (110) has never been ordered.',
      columns: [
        { name: 'product_id', type: 'INTEGER' },
        { name: 'product_name', type: 'TEXT' },
        { name: 'category', type: 'TEXT' },
        { name: 'list_price', type: 'REAL' },
      ],
      rows: [
        [101, 'Wireless Earbuds', 'Electronics', 79.00],
        [102, 'Smart Thermostat', 'Home', 129.00],
        [103, 'USB-C Hub', 'Electronics', 39.00],
        [104, 'Down Jacket', 'Apparel', 189.00],
        [105, 'Yoga Mat', 'Outdoors', 45.00],
        [106, 'Desk Lamp', 'Home', 59.00],
        [107, 'Trail Backpack', 'Outdoors', 119.00],
        [108, 'Running Shoes', 'Apparel', 139.00],
        [109, 'Mechanical Keyboard', 'Electronics', 99.00],
        [110, 'Water Bottle', 'Outdoors', 24.00],
      ],
    },
    {
      name: 'stg_orders', filename: 'orders.csv',
      caption: 'Order headers. status is one of completed / cancelled / refunded; shipping_fee is charged once per order.',
      columns: [
        { name: 'order_id', type: 'INTEGER' },
        { name: 'customer_id', type: 'INTEGER' },
        { name: 'order_ts', type: 'TEXT' },
        { name: 'status', type: 'TEXT' },
        { name: 'channel', type: 'TEXT' },
        { name: 'shipping_fee', type: 'REAL' },
      ],
      rows: [
        [5001, 1, '2025-03-02 10:14:00', 'completed', 'web', 5.00],
        [5002, 1, '2025-03-20 18:02:00', 'completed', 'mobile', 0.00],
        [5003, 2, '2025-04-05 09:41:00', 'completed', 'web', 7.50],
        [5004, 3, '2025-04-18 14:55:00', 'completed', 'store', 0.00],
        [5005, 3, '2025-05-02 11:30:00', 'cancelled', 'web', 5.00],
        [5006, 4, '2025-05-15 20:12:00', 'completed', 'mobile', 5.00],
        [5007, 2, '2025-06-01 08:05:00', 'refunded', 'web', 7.50],
        [5008, 5, '2025-06-10 13:22:00', 'completed', 'web', 0.00],
        [5009, 6, '2025-06-25 17:48:00', 'completed', 'mobile', 9.00],
        [5010, 1, '2025-07-03 12:00:00', 'completed', 'web', 5.00],
        [5011, 7, '2025-07-19 16:30:00', 'completed', 'store', 0.00],
        [5012, 4, '2025-08-02 19:15:00', 'completed', 'mobile', 5.00],
        [5013, 3, '2025-08-14 10:40:00', 'completed', 'web', 0.00],
        [5014, 6, '2025-09-01 15:05:00', 'completed', 'web', 9.00],
      ],
    },
    {
      name: 'stg_order_items', filename: 'order_items.csv',
      caption: 'Line items — the many side. unit_price is captured at sale time (it can differ from list_price).',
      columns: [
        { name: 'order_id', type: 'INTEGER' },
        { name: 'product_id', type: 'INTEGER' },
        { name: 'quantity', type: 'INTEGER' },
        { name: 'unit_price', type: 'REAL' },
      ],
      rows: [
        [5001, 101, 1, 79.00], [5001, 103, 2, 39.00],
        [5002, 105, 1, 45.00],
        [5003, 102, 1, 129.00], [5003, 106, 1, 59.00],
        [5004, 109, 3, 99.00], [5004, 103, 3, 39.00],
        [5005, 104, 1, 189.00],
        [5006, 108, 1, 139.00], [5006, 105, 2, 45.00],
        [5007, 107, 1, 119.00],
        [5008, 101, 1, 79.00],
        [5009, 104, 1, 189.00], [5009, 108, 1, 139.00],
        [5010, 103, 1, 39.00],
        [5011, 109, 2, 99.00], [5011, 102, 1, 129.00], [5011, 106, 2, 59.00],
        [5012, 105, 1, 45.00],
        [5013, 107, 1, 119.00], [5013, 105, 1, 45.00],
        [5014, 101, 2, 79.00],
      ],
    },
  ];

  /* ── Architecture diagram (theme-aware inline SVG) ──────────────────── */
  const DIAGRAM_SVG = [
    '<svg viewBox="0 0 880 300" role="img" aria-label="Pipeline: raw files in S3 load via COPY into staging, transform into a star-schema marts layer, then serve BI; incremental reloads use MERGE" class="pk-svg">',
    '<defs><marker id="rsarrow" markerWidth="9" markerHeight="9" refX="7" refY="3" orient="auto">',
    '<path d="M0,0 L7,3 L0,6 Z" fill="var(--text-muted,#888)"/></marker></defs>',
    '<text x="12" y="24" class="pk-svg-lane">INGEST (COPY)</text>',
    '<text x="330" y="24" class="pk-svg-lane">TRANSFORM (ELT)</text>',
    '<text x="690" y="24" class="pk-svg-lane">SERVE</text>',
    _box(12, 44, 150, 70, '🪣 S3 raw files', 'customers / products\norders / items (gzip CSV)'),
    _box(12, 150, 150, 64, '🔁 COPY', 'parallel by file\n→ staging tables'),
    _arrow(87, 114, 87, 150),
    _box(196, 92, 150, 78, '🧹 STAGING', 'typed + cleaned\nstg_orders, stg_items…\nauto-compressed'),
    _arrow(162, 131, 196, 131),
    _box(380, 92, 160, 78, '⭐ MARTS (star)', 'dim_customer ALL\nfact_sales DISTKEY\nSORTKEY order_date'),
    _arrow(346, 131, 380, 131),
    _box(574, 44, 190, 150, '⭐ MARTS detail', ''),
    '<text x="669" y="92" text-anchor="middle" class="pk-svg-star">dim_customer (ALL)</text>',
    '<text x="669" y="120" text-anchor="middle" class="pk-svg-star pk-svg-fact">fact_sales (DISTKEY)</text>',
    '<text x="669" y="148" text-anchor="middle" class="pk-svg-star">dim_product (ALL)</text>',
    '<text x="669" y="176" text-anchor="middle" class="pk-svg-star">+ rev_by_category</text>',
    _arrow(540, 131, 574, 131),
    _box(800, 92, 70, 78, '📊 BI', 'QuickSight\n& analysts'),
    _arrow(764, 131, 800, 131),
    '<text x="440" y="230" text-anchor="middle" class="pk-svg-note">↻ Incremental reload: COPY the delta to staging, then MERGE into fact_sales — idempotent, no full reloads</text>',
    '<text x="440" y="252" text-anchor="middle" class="pk-svg-note pk-svg-note-dim">Split files to a multiple of the slice count so every slice loads in parallel</text>',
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
      '" class="pk-svg-arrow" marker-end="url(#rsarrow)"/>';
  }

  /* ── Build steps ────────────────────────────────────────────────────── */
  const BUILD = [
    {
      title: 'Create the database layout and the staging DDL',
      explain: 'Separate RAW/STAGING (landing, typed) from MARTS (star schema) into their own schemas. ' +
        'Staging tables are the COPY targets; let Redshift pick encodings automatically on the first COPY ' +
        'into an empty table.',
      code:
        "CREATE SCHEMA IF NOT EXISTS staging;   -- typed landing tables\n" +
        "CREATE SCHEMA IF NOT EXISTS marts;     -- star schema for BI\n\n" +
        "-- Staging target for the orders extract. EVEN distribution is fine for a\n" +
        "-- transient landing table; encodings are chosen automatically by COPY.\n" +
        "CREATE TABLE staging.stg_orders (\n" +
        "  order_id      BIGINT,\n" +
        "  customer_id   BIGINT,\n" +
        "  order_ts      TIMESTAMP,\n" +
        "  status        VARCHAR(16),\n" +
        "  channel       VARCHAR(16),\n" +
        "  shipping_fee  DECIMAL(10,2)\n" +
        ")\n" +
        "DISTSTYLE EVEN;\n" +
        "-- repeat for stg_customers, stg_products, stg_order_items",
      codeTitle: 'Step 1 — schemas + staging DDL (Redshift)',
    },
    {
      title: 'Land the raw files from S3 with COPY',
      explain: 'COPY is the fast, parallel bulk loader. It authorizes S3 with an IAM role (never embedded keys), ' +
        'parallelizes by file across slices, and — into an empty table — applies automatic compression. ' +
        'Run with MAXERROR 0 in production so a bad file fails loudly instead of silently under-loading.',
      code:
        "COPY staging.stg_orders\n" +
        "FROM 's3://streamly-exports/daily/orders/'\n" +
        "IAM_ROLE 'arn:aws:iam::123456789012:role/RedshiftLoadRole'\n" +
        "FORMAT AS CSV\n" +
        "IGNOREHEADER 1\n" +
        "GZIP                 -- source files are gzip-compressed\n" +
        "TIMEFORMAT 'auto'\n" +
        "MAXERROR 0;          -- fail the load on the first bad row (don't skip silently)\n\n" +
        "-- Split the source into many evenly sized files (a multiple of the total\n" +
        "-- slice count) so every slice loads in parallel — one giant file pins the\n" +
        "-- load to a single slice.",
      codeTitle: 'Step 2 — COPY from S3 (Redshift)',
      dialectNote: 'COPY, IAM roles and S3 are Redshift-native and can\'t run in the in-browser engine — ' +
        'so Steps 1–2 are read-only. From Step 4 on, the staging tables above are already seeded for you and ' +
        'your SQL runs for real against SQLite.',
    },
    {
      title: 'Verify the load: reconcile counts and read STL_LOAD_ERRORS',
      explain: 'A COPY can "succeed" and still drop rows if MAXERROR was non-zero. Always reconcile source vs. ' +
        'loaded counts and inspect the error view. STL_LOAD_ERRORS gives the file, line, column, raw value and ' +
        'reason for every rejected row; SYS_LOAD_HISTORY (and the older STL_LOAD_COMMITS) show loaded vs. error ' +
        'counts per load.',
      code:
        "-- Did the most recent load reject anything?\n" +
        "SELECT starttime, filename, line_number, colname,\n" +
        "       err_reason, raw_field_value\n" +
        "FROM   stl_load_errors\n" +
        "ORDER  BY starttime DESC\n" +
        "LIMIT  50;\n\n" +
        "-- Loaded vs. error counts per load (newer unified view)\n" +
        "SELECT table_name, loaded_rows, error_count, status\n" +
        "FROM   sys_load_history\n" +
        "ORDER  BY start_time DESC;",
      codeTitle: 'Step 3 — load verification (Redshift)',
      dialectNote: 'The system views are Redshift-specific. The interview point: treat error_count > 0 (or a ' +
        'source-vs-target row mismatch) as a pipeline failure so format drift can never hide.',
    },
    {
      title: 'Build dim_customer with a surrogate key (DISTSTYLE ALL)',
      explain: 'A dimension gets a stable, meaningless surrogate key (customer_sk) so facts don\'t depend on the ' +
        'source\'s natural key. Small dimensions use DISTSTYLE ALL so they\'re replicated to every node and never ' +
        'redistributed during joins. Include every customer — even Sara Lind, who has never ordered.',
      code:
        "CREATE TABLE marts.dim_customer\n" +
        "DISTSTYLE ALL                 -- replicate this small dim to every node\n" +
        "SORTKEY (customer_id)\n" +
        "AS\n" +
        "SELECT\n" +
        "  ROW_NUMBER() OVER (ORDER BY customer_id) AS customer_sk,\n" +
        "  customer_id,                 -- natural / business key\n" +
        "  full_name, country, segment\n" +
        "FROM staging.stg_customers;",
      codeTitle: 'Step 4 — dim_customer',
      run: {
        task: 'Build the customer dimension. Return customer_sk, customer_id, full_name, country, segment — ' +
          'with customer_sk as a surrogate key numbered 1, 2, 3… ordered by customer_id. Include ALL customers.',
        starter:
          'SELECT\n' +
          '  /* surrogate key here */ AS customer_sk,\n' +
          '  customer_id, full_name, country, segment\n' +
          'FROM stg_customers;',
        solution:
          'SELECT\n' +
          '  ROW_NUMBER() OVER (ORDER BY customer_id) AS customer_sk,\n' +
          '  customer_id, full_name, country, segment\n' +
          'FROM stg_customers;',
        hint: 'ROW_NUMBER() OVER (ORDER BY customer_id) generates 1..N in a stable order.',
        note: 'DISTSTYLE ALL and SORTKEY are Redshift physical-design clauses; the SELECT itself is identical ' +
          'in the browser engine.',
      },
    },
    {
      title: 'Build fact_sales at line-item grain (DISTKEY + SORTKEY)',
      explain: 'Decide the grain first: one row per order line. Join items (the many side) to orders for the ' +
        'header attributes, keep only completed orders, and store an additive measure (line_revenue). Distribute ' +
        'the fact on customer_id (the dominant join to dim_customer) and sort on order_date (the dominant range ' +
        'filter) so zone maps prune by date.',
      code:
        "CREATE TABLE marts.fact_sales\n" +
        "DISTKEY (customer_id)          -- co-locate the fact-to-customer join\n" +
        "SORTKEY (order_date)           -- zone-map pruning on the date range filter\n" +
        "AS\n" +
        "SELECT\n" +
        "  i.order_id,\n" +
        "  CAST(o.order_ts AS DATE) AS order_date,\n" +
        "  o.customer_id,\n" +
        "  i.product_id, i.quantity, i.unit_price,\n" +
        "  i.quantity * i.unit_price AS line_revenue\n" +
        "FROM staging.stg_order_items i\n" +
        "JOIN staging.stg_orders o ON o.order_id = i.order_id\n" +
        "WHERE o.status = 'completed';",
      codeTitle: 'Step 5 — fact_sales',
      dialectNote: 'Redshift casts with CAST(order_ts AS DATE); the browser engine (SQLite) has no DATE type, ' +
        'so the runnable version uses substr(order_ts, 1, 10) to take the date part — same result.',
      run: {
        task: 'Build the sales fact at order-line grain for COMPLETED orders only. Columns: order_id, ' +
          'order_date (the date part of order_ts), customer_id, product_id, quantity, unit_price, ' +
          'line_revenue (quantity × unit_price). Exclude cancelled and refunded orders.',
        starter:
          'SELECT\n' +
          '  i.order_id,\n' +
          '  substr(o.order_ts, 1, 10) AS order_date,\n' +
          '  o.customer_id, i.product_id, i.quantity, i.unit_price,\n' +
          '  /* additive measure */ AS line_revenue\n' +
          'FROM stg_order_items i\n' +
          'JOIN stg_orders o ON o.order_id = i.order_id\n' +
          "-- filter to completed orders\n;",
        solution:
          "SELECT\n" +
          "  i.order_id, substr(o.order_ts, 1, 10) AS order_date, o.customer_id,\n" +
          "  i.product_id, i.quantity, i.unit_price,\n" +
          "  i.quantity * i.unit_price AS line_revenue\n" +
          "FROM stg_order_items i\n" +
          "JOIN stg_orders o ON o.order_id = i.order_id\n" +
          "WHERE o.status = 'completed';",
        hint: 'line_revenue = i.quantity * i.unit_price. Add WHERE o.status = \'completed\'.',
      },
    },
    {
      title: 'Serve a revenue mart: monthly revenue by category',
      explain: 'The classic star-schema query — join the fact to a dimension and aggregate. This is the table a ' +
        'BI tool or analyst would actually read; materialize it (or an MV) so dashboards never re-scan the fact.',
      code:
        "CREATE TABLE marts.rev_by_category\n" +
        "DISTSTYLE ALL\n" +
        "AS\n" +
        "SELECT\n" +
        "  p.category,\n" +
        "  TO_CHAR(o.order_ts, 'YYYY-MM') AS order_month,\n" +
        "  SUM(i.quantity * i.unit_price) AS revenue\n" +
        "FROM staging.stg_order_items i\n" +
        "JOIN staging.stg_orders o   ON o.order_id = i.order_id\n" +
        "JOIN staging.stg_products p ON p.product_id = i.product_id\n" +
        "WHERE o.status = 'completed'\n" +
        "GROUP BY p.category, TO_CHAR(o.order_ts, 'YYYY-MM')\n" +
        "ORDER BY p.category, order_month;",
      codeTitle: 'Step 6 — revenue mart',
      run: {
        task: 'Monthly revenue by product category for completed orders. Columns: category, order_month ' +
          '(YYYY-MM), revenue (sum of quantity × unit_price). Order by category, then order_month.',
        ordered: true,
        starter:
          'SELECT\n' +
          '  p.category,\n' +
          '  substr(o.order_ts, 1, 7) AS order_month,\n' +
          '  /* aggregate measure */ AS revenue\n' +
          'FROM stg_order_items i\n' +
          'JOIN stg_orders o ON o.order_id = i.order_id\n' +
          'JOIN stg_products p ON p.product_id = i.product_id\n' +
          "WHERE o.status = 'completed'\n" +
          '-- GROUP BY + ORDER BY\n;',
        solution:
          "SELECT\n" +
          "  p.category,\n" +
          "  substr(o.order_ts, 1, 7) AS order_month,\n" +
          "  SUM(i.quantity * i.unit_price) AS revenue\n" +
          "FROM stg_order_items i\n" +
          "JOIN stg_orders o ON o.order_id = i.order_id\n" +
          "JOIN stg_products p ON p.product_id = i.product_id\n" +
          "WHERE o.status = 'completed'\n" +
          "GROUP BY p.category, substr(o.order_ts, 1, 7)\n" +
          "ORDER BY p.category, order_month;",
        hint: 'GROUP BY category and the YYYY-MM month string; SUM(quantity * unit_price); then ORDER BY both.',
        note: 'Redshift formats the month with TO_CHAR(order_ts, \'YYYY-MM\'); SQLite uses substr(order_ts, 1, 7).',
      },
    },
    {
      title: 'Automate it: idempotent incremental reload with MERGE',
      explain: 'Full reloads don\'t scale. COPY just the new/changed rows into a staging table, then MERGE the ' +
        'delta into the fact on the business key. Native MERGE (GA 2023) makes the apply idempotent: re-running ' +
        'updates matched rows in place and inserts the rest, so a retry never double-counts.',
      code:
        "-- 1) COPY only today's files into a staging delta table (as in Step 2)\n" +
        "-- 2) MERGE the delta into the fact, keyed on (order_id, product_id)\n" +
        "MERGE INTO marts.fact_sales f\n" +
        "USING (\n" +
        "  SELECT i.order_id, CAST(o.order_ts AS DATE) AS order_date, o.customer_id,\n" +
        "         i.product_id, i.quantity, i.unit_price,\n" +
        "         i.quantity * i.unit_price AS line_revenue\n" +
        "  FROM   staging.stg_order_items_delta i\n" +
        "  JOIN   staging.stg_orders_delta o ON o.order_id = i.order_id\n" +
        "  WHERE  o.status = 'completed'\n" +
        ") d\n" +
        "ON  f.order_id = d.order_id AND f.product_id = d.product_id\n" +
        "WHEN MATCHED THEN UPDATE SET\n" +
        "     quantity = d.quantity, unit_price = d.unit_price,\n" +
        "     line_revenue = d.line_revenue, order_date = d.order_date\n" +
        "WHEN NOT MATCHED THEN INSERT\n" +
        "     (order_id, order_date, customer_id, product_id, quantity, unit_price, line_revenue)\n" +
        "     VALUES (d.order_id, d.order_date, d.customer_id, d.product_id,\n" +
        "             d.quantity, d.unit_price, d.line_revenue);",
      codeTitle: 'Step 7 — incremental MERGE (Redshift)',
      dialectNote: 'MERGE is Redshift-native (GA 2023) and read-only here. The equivalent pre-MERGE pattern is a ' +
        'transactional DELETE-using-staging then INSERT — both converge to the same state on every run. Key idea ' +
        'to explain: the apply is idempotent, so re-running the load never duplicates or double-counts.',
    },
  ];

  /* ── Debug the pipeline — real bugs / interviewer traps ─────────────── */
  const DEBUG = [
    {
      kind: 'fix',
      title: 'Orders-by-channel is wildly inflated',
      brief: 'A teammate\'s "orders by channel" numbers look about 50% too high. Their query joins ' +
        'stg_order_items to count orders. Fix it so each completed order is counted exactly once.',
      spec: {
        task: 'Return each channel and the number of DISTINCT completed orders as `orders`.',
        starter:
          "-- BUG: joining the many-side (items) multiplies the count\n" +
          "SELECT o.channel, COUNT(*) AS orders\n" +
          "FROM stg_orders o\n" +
          "JOIN stg_order_items i ON i.order_id = o.order_id\n" +
          "WHERE o.status = 'completed'\n" +
          "GROUP BY o.channel;",
        solution:
          "SELECT o.channel, COUNT(DISTINCT o.order_id) AS orders\n" +
          "FROM stg_orders o\n" +
          "JOIN stg_order_items i ON i.order_id = o.order_id\n" +
          "WHERE o.status = 'completed'\n" +
          "GROUP BY o.channel;",
        hint: 'After a one-to-many join, COUNT(*) counts item rows, not orders. Count DISTINCT order_id — ' +
          'or don\'t join items at all for an order-level count.',
      },
      lesson:
        '<p><strong>Fan-out.</strong> Joining <code>orders</code> (one) to <code>order_items</code> (many) ' +
        'multiplies each order row by its number of lines. <code>COUNT(*)</code> then counts lines, not orders. ' +
        'The fix is <code>COUNT(DISTINCT order_id)</code>, or simply not joining the item table when you only ' +
        'need an order-level metric.</p>' +
        '<p><strong>Interview framing:</strong> "Any time I aggregate across a join, I ask: what is the grain of ' +
        'each table, and did the join change it? A header metric computed after joining the line table is a ' +
        'classic fan-out bug — I count distinct at the header grain, or pre-aggregate the lines to the header ' +
        'grain before joining."</p>',
    },
    {
      kind: 'fix',
      title: 'Net revenue double-charges shipping',
      brief: 'Finance wants net revenue by channel = item revenue + shipping. This query adds shipping_fee ' +
        'inside the item join, so an order with 3 lines is charged shipping 3×. Fix it so shipping is added ' +
        'once per order. (Order the result by channel.)',
      spec: {
        task: 'Return channel and net_revenue = (sum of line revenue) + (sum of shipping, once per order), ' +
          'for completed orders. Order by channel.',
        ordered: true,
        starter:
          "-- BUG: shipping_fee is added once PER LINE because of the item join\n" +
          "SELECT o.channel,\n" +
          "       SUM(i.quantity * i.unit_price + o.shipping_fee) AS net_revenue\n" +
          "FROM stg_orders o\n" +
          "JOIN stg_order_items i ON i.order_id = o.order_id\n" +
          "WHERE o.status = 'completed'\n" +
          "GROUP BY o.channel\n" +
          "ORDER BY o.channel;",
        solution:
          "WITH items AS (\n" +
          "  SELECT o.channel, SUM(i.quantity * i.unit_price) AS item_rev\n" +
          "  FROM stg_orders o\n" +
          "  JOIN stg_order_items i ON i.order_id = o.order_id\n" +
          "  WHERE o.status = 'completed'\n" +
          "  GROUP BY o.channel\n" +
          "),\n" +
          "ship AS (\n" +
          "  SELECT channel, SUM(shipping_fee) AS ship_rev\n" +
          "  FROM stg_orders\n" +
          "  WHERE status = 'completed'\n" +
          "  GROUP BY channel\n" +
          ")\n" +
          "SELECT items.channel, items.item_rev + ship.ship_rev AS net_revenue\n" +
          "FROM items JOIN ship ON ship.channel = items.channel\n" +
          "ORDER BY items.channel;",
        hint: 'Aggregate the two measures at their own grain first: item revenue from the item join, and ' +
          'shipping from the orders table alone, then add them per channel.',
      },
      lesson:
        '<p><strong>Mixed-grain measures.</strong> <code>shipping_fee</code> lives at order grain, but the item ' +
        'join is at line grain. Summing an order-level value across joined lines multiplies it by the line ' +
        'count. The robust pattern is to aggregate each measure at its native grain — here with two CTEs — then ' +
        'combine.</p>' +
        '<p><strong>Interview framing:</strong> "An order-level fee should never be summed through a line-level ' +
        'join. I compute item revenue and shipping separately at their own grains and join the aggregates. In a ' +
        'star schema I\'d keep shipping as an order-grain fact (or an allocated measure), not repeat it on every ' +
        'line."</p>',
    },
    {
      kind: 'investigate',
      title: 'COPY "succeeded" but revenue is too low',
      scenario: {
        id: 'rs-proj-copy-rowloss',
        area: 'project-dw-s3',
        symptom: 'The nightly COPY reported success and the job is green — but analysts say yesterday\'s ' +
          'revenue is noticeably low. The source files had 1,205 order rows; staging.stg_orders only has 1,180.',
        steps: [
          {
            prompt: 'Twenty-five rows are missing and nobody got an error. Where do you look first?',
            evidence: 'COPY records per-row rejects in STL_LOAD_ERRORS and loaded/error counts in SYS_LOAD_HISTORY.',
            insight: 'Diagnose before you act — the load views tell you immediately whether rows were rejected.',
            choices: [
              { text: 'Query STL_LOAD_ERRORS (and SYS_LOAD_HISTORY) for the rejected rows and error reason.', correct: true,
                why: 'The load views show exactly how many rows loaded vs. were rejected, with the file/line/reason — the fastest path to the cause.' },
              { text: 'Re-run the whole pipeline from scratch and hope it resolves.', correct: false,
                why: 'Blind re-runs can double-load or hide the real cause; you still won\'t know why rows went missing.' },
              { text: 'Resize the cluster up — it\'s probably a resource problem.', correct: false,
                why: 'Missing rows are a data/parse problem, not a compute one. More nodes change nothing.' },
            ],
          },
          {
            prompt: 'SYS_LOAD_HISTORY shows loaded_rows = 1,180, error_count = 25, and the COPY ran with ' +
              'MAXERROR 100. What does that mean?',
            evidence: 'A non-zero MAXERROR tolerates up to that many bad rows and still returns success.',
            insight: 'A "successful" COPY can silently drop rows when MAXERROR tolerates parse failures.',
            choices: [
              { text: '25 rows failed to parse and were skipped; the load still succeeded because MAXERROR allowed it.', correct: true,
                why: 'Exactly — MAXERROR 100 tolerates up to 100 rejects, so 25 bad rows were skipped and the statement still succeeded.' },
              { text: 'Redshift removed 25 duplicate rows automatically.', correct: false,
                why: 'COPY does not dedupe; error_count is rejected rows, not duplicates.' },
              { text: 'error_count is informational only; nothing was actually skipped.', correct: false,
                why: 'With MAXERROR > 0, error_count counts rows that were rejected and not loaded.' },
            ],
          },
          {
            prompt: 'STL_LOAD_ERRORS shows the rejects have order_ts like "2025/09/01 10:14" (slashes), while ' +
              'the load expects a dash format. What\'s the right fix?',
            evidence: 'The rejects are a format drift, not random corruption — they can be reloaded once parsed correctly.',
            insight: 'Fix the format and reload the delta; don\'t leave MAXERROR silently discarding real data.',
            choices: [
              { text: 'Fix the TIMEFORMAT / cast, set MAXERROR 0, reload the rejected rows, and alert when ' +
                  'error_count > 0 so drift fails loudly next time.', correct: true,
                why: 'Fixes the root cause, recovers the lost revenue, and prevents a silent recurrence.' },
              { text: 'Raise MAXERROR so the load never complains about bad rows.', correct: false,
                why: 'That hides more data loss, not less — the opposite of the fix.' },
              { text: 'Lower-case all the column names and retry.', correct: false,
                why: 'Column casing has nothing to do with a timestamp-format parse failure.' },
            ],
          },
        ],
        rootCause: 'A non-zero MAXERROR combined with a timestamp-format drift (slashes vs. dashes) silently ' +
          'rejected 25 rows. The COPY reported success, so monitoring never flagged it.',
        resolution: 'Fix the TIMEFORMAT (or cast on the way in), set MAXERROR 0, and reload just the rejected ' +
          'rows idempotently (staging + MERGE). Because the fix is set-based, the corrected reload converges.',
        prevention: 'Treat error_count > 0 as a pipeline failure in orchestration; validate new files (NOLOAD ' +
          'mode) before loading; add a source-vs-staging row-count reconciliation as a test.',
        interviewAnswer: 'I\'d read the load views first — SYS_LOAD_HISTORY showed loaded 1,180 with error_count ' +
          '25 under MAXERROR 100, and STL_LOAD_ERRORS pointed at a timestamp-format drift that was silently ' +
          'skipped. I\'d fix the TIMEFORMAT, set MAXERROR 0, reload the delta idempotently, and make error_count ' +
          '> 0 fail the load so format drift can never hide again.',
      },
    },
  ];

  /* ── Interview discussion ───────────────────────────────────────────── */
  const QA = [
    { difficulty: 'medium',
      q: 'Why land raw files into staging first (ELT) instead of transforming them during the load (ETL)?',
      a: 'Landing raw first decouples ingestion from transformation. You keep an auditable copy of exactly what ' +
         'the source sent, so you can replay or fix transforms without re-pulling source data, and let the ' +
         'MPP engine do the heavy "T" in SQL. It also makes schema/format drift visible at a single boundary ' +
         '(staging) rather than scattered through load scripts.' },
    { difficulty: 'medium',
      q: 'A nightly COPY of one big gzip file is slow and only uses part of the cluster. Why, and how do you fix it?',
      a: 'COPY parallelizes by file across slices, so a single file is loaded by one slice while the rest sit ' +
         'idle. Split the input into many evenly sized files — ideally a multiple of the total slice count — and ' +
         'COPY the prefix so every slice loads in parallel. Keep files compressed (gzip/zstd) or columnar ' +
         '(Parquet).' },
    { difficulty: 'hard',
      q: 'How do you choose the distribution and sort keys for fact_sales?',
      a: 'Distribute on the column used in the dominant/largest join so partners co-locate (DS_DIST_NONE) — here ' +
         'customer_id for the fact-to-dim_customer join — picking a high-cardinality, evenly spread key to avoid ' +
         'skew. Replicate small dimensions with DISTSTYLE ALL. Sort on the dominant range filter (order_date) so ' +
         'zone maps skip blocks outside the queried window. A table has one DISTKEY, so optimize it for the ' +
         'biggest join.' },
    { difficulty: 'hard',
      q: 'How do you make the load idempotent so a re-run after a partial failure never duplicates rows?',
      a: 'A plain COPY/INSERT into the target appends, so it is not idempotent. Load the delta into a staging ' +
         'table, dedup to the latest row per key, and MERGE into the target on the business key (matched rows ' +
         'update, unmatched insert) — or the pre-MERGE equivalent: a transactional DELETE-using-staging then ' +
         'INSERT. Either converges to the same state on every run.' },
    { difficulty: 'hard',
      q: 'A colleague computed order totals by joining the item table and the numbers were inflated. What happened, and how do you prevent it generally?',
      a: 'Fan-out: joining the one-side (orders) to the many-side (items) multiplies header rows by the line ' +
         'count, so any aggregate of order-level values (or COUNT(*)) is inflated. Prevent it by aggregating each ' +
         'measure at its native grain before combining — pre-aggregate lines to the order grain, use ' +
         'COUNT(DISTINCT), or separate CTEs — and by being explicit about the grain of every table in a join.' },
    { difficulty: 'medium',
      q: 'A COPY reported success but revenue came in low. How do you catch and prevent silent under-loads?',
      a: 'A non-zero MAXERROR tolerates bad rows and still succeeds, so rows can be silently skipped. Read ' +
         'STL_LOAD_ERRORS for the rejected file/line/reason and SYS_LOAD_HISTORY for loaded vs. error counts. ' +
         'Prevent it by running MAXERROR 0 in production, validating files with NOLOAD first, and reconciling ' +
         'source vs. staging row counts — alerting when error_count > 0.' },
    { difficulty: 'hard',
      q: 'Why give dimensions a surrogate key instead of using the natural customer_id?',
      a: 'A surrogate key is a stable, system-generated integer that insulates the warehouse from the source. It ' +
         'lets you handle SCD Type 2 history (one customer_id maps to several versioned rows, each with its own ' +
         'sk), survive source re-keying, integrate multiple sources that may reuse ids, and keep fact joins on ' +
         'compact integers. You still keep customer_id as the business key.' },
    { difficulty: 'medium',
      q: 'When would you leave data in S3 and query it with Spectrum instead of COPYing it into Redshift?',
      a: 'When data is cold/rarely queried and already in S3 (ideally partitioned Parquet). Spectrum queries it ' +
         'in place via external tables — no loading or duplicate storage, billed per TB scanned, and it joins ' +
         'with hot local tables. Keep hot, frequently joined data local in RA3 for speed; move a dataset into ' +
         'Redshift once it becomes hot.' },
    { difficulty: 'medium',
      q: 'Why model the serving layer as a star schema instead of keeping the normalized source shape?',
      a: 'A star (central fact + denormalized dimensions) minimizes joins for analytical queries, is intuitive ' +
         'for BI tools, and makes aggregations fast and predictable — and it pairs naturally with Redshift ' +
         'physical design (DISTKEY on the fact\'s dominant join, ALL for small dims). Normalized 3NF is great for ' +
         'OLTP write integrity but forces many joins and is hard to query.' },
    { difficulty: 'hard',
      q: 'How would you test and monitor this pipeline so a bad load is caught before analysts see it?',
      a: 'Reconcile row counts (source vs. staging vs. fact) and fail on mismatch; treat COPY error_count > 0 as ' +
         'a failure; validate new files with NOLOAD in CI; add not-null/uniqueness tests on keys and referential ' +
         'checks (every fact product_id exists in dim_product); assert measure sanity (no negative revenue). ' +
         'Isolate loads on their own WLM queue and alert on load failures and freshness lag.' },
  ];

  /* ── Assemble the project spec ──────────────────────────────────────── */
  const SPEC = {
    id: 'project-dw-s3',
    eyebrow: '🏗️ Project · End-to-end',
    title: 'Build a Redshift Data Warehouse from S3 Raw Files',
    lead: 'You\'re the first data engineer at <strong>Streamly</strong>, a direct-to-consumer streaming service ' +
      'on AWS. Daily extracts land in Amazon S3. Your job: turn them into a trustworthy star schema that finance ' +
      'and analysts can query — COPY the raw files into staging, model dimensions and a sales fact with the right ' +
      'distribution and sort keys, serve a revenue mart, and automate it with idempotent incremental reloads. ' +
      'Along the way you\'ll fix the exact bugs interviewers love to probe.',
    meta: {
      role: 'Data Engineer', difficulty: 'Intermediate', duration: '45–60 min',
      skills: ['COPY from S3', 'STL_LOAD_ERRORS', 'Distribution & sort keys', 'Star schema', 'Surrogate keys', 'MERGE', 'Idempotent loads'],
    },
    goals: [
      'Lay out staging and marts schemas and the COPY target DDL',
      'Load raw files from S3 with COPY (IAM role, GZIP, MAXERROR) and verify with STL_LOAD_ERRORS',
      'Model <code>dim_customer</code> / <code>dim_product</code> (ALL) and a line-grain <code>fact_sales</code> (DISTKEY + SORTKEY)',
      'Serve a monthly <code>revenue-by-category</code> mart from the star',
      'Automate idempotent incremental reloads with native <code>MERGE</code>',
      'Diagnose and fix fan-out, mixed-grain and silent-COPY-failure bugs',
    ],
    diagram: { caption: 'The shape you\'re building — a layered ELT pipeline from S3 feeding a star schema.', svg: DIAGRAM_SVG },
    seedNote: 'Four raw extracts. Download them to load into your own Redshift cluster, or just read the ' +
      'previews — the very same rows are loaded into the in-browser engine, so every runnable step below checks ' +
      'your SQL against real results.',
    datasets: DATASETS,
    build: BUILD,
    debug: DEBUG,
    qa: QA,
  };

  P.Modules.projectDwS3 = {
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
