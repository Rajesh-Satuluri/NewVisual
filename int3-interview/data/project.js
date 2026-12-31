// Project Story page: how to explain a real Int3 + EKG project in an interview.
// Generic on purpose: no client, tenant, account or object names.
window.INT3_PROJECT = {
  intro: 'A manufacturing aftermarket planning project: dealer inventory, open orders, bills of material, parts master, customer demand and KPIs flow from a cloud data warehouse into the o9 planning model through Int 3.0 and the EKG framework. Weekly full loads, intra-day incremental loads, a monthly process and twice-daily outbound feeds.',
  scale: [
    ['~80', 'Pipeline groups'], ['~1,250', 'Pipelines'], ['~1,580', 'Transformers'],
    ['24', 'Weekly source feeds'], ['4', 'Scheduled batches'], ['~100', 'Runtime param sets']
  ],
  layers: [
    { name: 'Source', sub: 'Cloud data warehouse views', note: 'Read by PySpark with the Snowflake Spark connector, key-pair auth, one iterator run per view' },
    { name: 'IN', sub: 'Raw parquet → validated Delta', note: 'Align columns, data type and format checks (few mandatory fields here). Bad rows are flagged (is_valid -2) and most likely kept, not dropped; error details go to IN_Error_Info. The next layer reads only 1 (valid) and -1 (warning)' },
    { name: 'ODM', sub: 'Business rules', note: 'Reads is_valid 1 and -1, mandatory keys, master data, duplicates, defaults, time buckets, derived tables, dealer-level delete and insert' },
    { name: 'LSU', sub: 'GraphCube shape', note: 'Fan-out to dimensions and facts, net change, deletion indicators' },
    { name: 'GraphCube', sub: 'Planning model', note: 'Push via connectors, then post-load procedures and plugins' },
    { name: 'LSD / Outbound', sub: 'Downloads & feeds', note: 'Last-run copies for net change, checks, outbound files and processed flags' }
  ],
  batches: [
    { name: 'Weekly', when: 'Saturday early morning (UTC timer)', color: 'accent', steps: [
      'Timer → polling: is another batch running? Start, wait or abort',
      'Set tenant inactive, full tenant backup, init batch (batch_id, status table)',
      'Freshness (signal) check on source views, warn if not refreshed',
      'Build query list (date window for forecast feeds) → iterator pull from the warehouse',
      'IN validation (24 weekly feeds, 29 IN pipelines in all) → ODM business rules',
      'Time and month rollover, downloads for checks, error-threshold gates',
      'LSU dimensions first, then facts → push to GraphCube',
      'Post-load procedures in 5 parallel dealer sets, KPIs, dashboards',
      'Error reports and reconciliation → backup → tenant active → archive → summary mail'
    ]},
    { name: 'Intra-day', when: 'Every 4 hours', color: 'easy', steps: [
      'Timer → polling (waits if the weekly batch is running)',
      'Monthly flag set? Run the month-first-day process first',
      'Signal check per dealer: which dealers sent new inventory / open PO data?',
      'No dealers → end batch early. Otherwise build dealer-filtered queries',
      'Pull only those dealers → merged IN + ODM: inventory deletes and reinserts those dealers\' rows; open POs are appended and cleared later at LSU net change',
      'LSU normal + net change → GraphCube',
      'Post-load procedures for the changed dealers (or skip) → reconciliation → archive → mail'
    ]},
    { name: 'Outbound', when: 'Twice a day', color: 'warm', steps: [
      'Three outbound feeds generated in parallel (BOM, inventory, build plan)',
      'Files written to the outbound area / written back to the warehouse',
      'Processed flags updated so the same records are not sent twice',
      'End step waits for all three'
    ]},
    { name: 'Monthly', when: '1st of the month, midnight', color: 'hard', steps: [
      'Timer fires on the 1st. A weekday check decides whether to set the "month-first-day" flag, which is written to the batch-status table (the timer\'s param-update step is switched off)',
      'The next intra-day run sees the flag and runs the month-first-day process before its normal steps'
    ]}
  ],
  rules: [
    ['Dealer inventory & forecast', 'Key = dealer, branch, part, date. Extract timestamp formatted by batch type.', 'Intra-day: delete the changed dealers\u2019 rows, insert new ones. Weekly: full refresh within a 24-month window.', 'Parts and dealer dimensions + inventory facts, normal and net change'],
    ['Dealer open purchase orders', 'Key = dealer, order, line. Dates cast and validated.', 'Dealer-filtered rows are appended in ODM (no ODM delete); the dealer\'s old rows are cleared one layer later, in the LSU net-change step.', 'Document and parts dimensions + open PO facts'],
    ['Dealer BOM', 'Major component and piece-part numbers, cleaned part numbers.', 'Splits into several ODM targets; old BOM nulled out before reload.', 'From/to item, equipment, submitted part dimensions + BOM facts'],
    ['Parts master', 'Key = part number, 13 columns; part number and one type attribute mandatory; duplicate part numbers flagged.', 'Full overwrite weekly; used by about 16 LSU loads: one main item load, about 11 others add missing parts with placeholder attributes.', 'Item dimension + attributes, deletion indicator'],
    ['Customer demand', 'Invoice date, quantity, product line.', 'Blank product line → "Undefined"; 0–12, 12–24, 24–36 month demand buckets.', 'Model, document, product line dimensions + demand facts'],
    ['Supersession', 'Part replacement chains.', 'Derived table builds from/to chains, top-of-chain flag, replacement type.', 'From/to item dimensions + supersession facts']
  ],
  recovery: [
    'Read the failure mail or Monitor Logs → find the failed pipeline and the error in Task Logs',
    'Fix the cause (code, data, parameter, source). Republish if code changed',
    'Rerun the failed pipeline (Kill Execution first if stuck). Downstream continues on success',
    'If an "All" dependency is outside its event window, execute the next pipeline manually',
    'Check the batch status table, the tenant (active again?) and that archive ran',
    'Confirm the summary mail and reconcile counts'
  ],
  pitch: [
    '<b>Context</b>: I worked on an o9 Integration 3.0 implementation for a manufacturing aftermarket planning business. [My role: …]',
    '<b>What it does</b>: it loads dealer inventory, open orders, BOMs, parts and demand from a cloud data warehouse into the o9 planning model so planners can see supply risk and collaborate with dealers.',
    '<b>How</b>: the EKG framework: IN for validation, ODM for business rules, LSU to shape data for the GraphCube, with net change so only differences are loaded.',
    '<b>Batches</b>: a weekly full batch, an intra-day batch every four hours that refreshes only the dealers that sent new data, a monthly process and twice-daily outbound feeds.',
    '<b>Operations</b>: polling prevents overlapping batches, freshness checks flag stale sources, error thresholds stop bad data, and failures send mails and are recovered with reruns.',
    '<b>Scale & impact</b>: about 1,250 pipelines across 80 groups. [My contribution / result: …]'
  ]
};
