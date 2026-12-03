/* ============================================================
   Redshift — Scale & Performance (authentic, AWS-doc aligned)
   wlm · concurrency-scaling · resize · short-query-accel · cost-performance
   ============================================================ */
(function () {
  'use strict';
  const viz = (window.CDWH = window.CDWH || {});
  const Kit = viz.RedshiftKit;

  const SPECS = {
    wlm: {
      eyebrow: 'Scale & Performance', title: 'Workload Management (WLM)',
      subtitle: 'WLM routes queries into queues with memory and concurrency limits so heavy and light workloads don\'t starve each other. Automatic WLM lets Redshift manage this for you. Press Play.',
      doc: 'https://docs.aws.amazon.com/redshift/latest/dg/automatic-wlm.html',
      stage: { caption: 'Routing queries to the right lane',
        groups: [
          { id: 'in', label: 'Incoming queries', nodes: [{ id: 'etl', label: 'ETL load' }, { id: 'bi', label: 'Dashboards' }, { id: 'adhoc', label: 'Ad-hoc' }], connectorAfter: 'route by queue' },
          { id: 'queues', label: 'WLM queues', sub: 'memory + concurrency', nodes: [
            { id: 'q1', label: 'ETL queue' }, { id: 'q2', label: 'BI queue' }, { id: 'q3', label: 'Default queue' } ], connectorAfter: 'execute' },
          { id: 'run', label: 'Execution', nodes: [{ id: 'slots', label: 'Query slots' }] },
        ] },
      steps: [
        { label: 'Problem', title: 'Mixed workloads collide', on: { spot: ['in'] },
          body: 'A giant ETL job and a tiny dashboard query compete for the same memory and slots. Without management, dashboards wait behind ETL.',
          facts: ['Concurrency and memory are finite', 'Goal: isolate workloads by priority'] },
        { label: 'Queues', title: 'Queues isolate workloads', on: { spot: ['queues'], flow: ['q1', 'q2', 'q3'] },
          body: 'WLM defines <strong>queues</strong>, each with its own memory share and concurrency. Queries route to a queue by user group or query group.',
          facts: ['Up to 8 user-defined queues (service classes 6–13 in manual WLM; Auto WLM uses 100–107)', 'Each queue gets a memory % and concurrency', 'Route by user group / query group'] },
        { label: 'Auto WLM', title: 'Automatic WLM', on: { spot: ['run'], conn: ['queues'], flow: ['slots'] },
          body: 'With <strong>Automatic WLM</strong>, Redshift estimates each query\'s needs and sets concurrency and memory dynamically — heavy joins get more memory, light queries get more slots.',
          facts: ['Redshift manages memory & concurrency automatically', 'Recommended over manual WLM for most workloads'] },
        { label: 'QMR', title: 'Query monitoring rules & priority', on: { spot: ['queues'] },
          body: 'Assign a <strong>priority</strong> per queue and add <strong>query monitoring rules</strong> (QMR) to log, abort, or hop runaway queries (e.g. cap <code>query_execution_time</code>).',
          facts: ['Priorities order work under contention', 'QMR replaces the old WLM timeout under Auto WLM', 'Rules can log / hop / abort offending queries'] },
        { label: 'Diagnose', title: 'Queue time vs execution time', on: { spot: ['run'], flow: ['slots'] },
          body: 'The signature of a WLM problem is <strong>queue time ≫ execution time</strong>: queries are fast but wait for a slot. Compare them in <code>STL_WLM_QUERY</code> / <code>SYS_QUERY_HISTORY</code>, then isolate workloads into separate queues and turn on concurrency scaling for the bursty one — scale OUT for concurrency, not UP.',
          facts: ['Queue time ≫ exec time → a concurrency/slot problem, not slow SQL', 'STL_WLM_QUERY and SYS_QUERY_HISTORY expose queue vs exec time', 'Fix with queue isolation + concurrency scaling, not a bigger node'] },
      ],
      code: { title: 'Auto WLM + a query monitoring rule', lang: 'json', src:
`// WLM configuration (parameter group) — Automatic WLM with priorities
[
  { "query_group": ["etl"],  "auto_wlm": true, "priority": "low"    },
  { "query_group": ["bi"],   "auto_wlm": true, "priority": "high",
    "rules": [
      { "rule_name": "abort_long_bi",
        "predicate": [{ "metric_name": "query_execution_time",
                        "operator": ">", "value": 120 }],
        "action": "abort" }
    ] },
  { "auto_wlm": true, "priority": "normal" }   // default queue
]` },
      takeaways: [
        'WLM queues isolate workloads with their own memory & concurrency (up to 8 queues)',
        'Automatic WLM dynamically sets memory and concurrency per query — the recommended default',
        'Use priorities + query monitoring rules (QMR) to tame runaway queries',
        'Queue time ≫ execution time means a concurrency problem — isolate queues and scale out, not up',
      ],
    },

    concurrencyScaling: {
      eyebrow: 'Scale & Performance', title: 'Concurrency Scaling',
      subtitle: 'When concurrency spikes, Redshift adds transient clusters to run extra queries, then removes them when the burst passes. Press Play.',
      doc: 'https://docs.aws.amazon.com/redshift/latest/dg/concurrency-scaling.html',
      stage: { caption: 'Absorbing bursts of concurrent queries',
        groups: [
          { id: 'main', label: 'Main cluster', sub: 'steady state', nodes: [{ id: 'mslots', label: 'Main query slots' }], connectorAfter: 'queue overflow →' },
          { id: 'scaling', label: 'Concurrency scaling clusters', sub: 'transient, automatic', nodes: [
            { id: 'sc1', label: 'Scaling cluster 1' }, { id: 'sc2', label: 'Scaling cluster 2' } ], connectorAfter: 'results merged back' },
          { id: 'users', label: 'Many concurrent users', nodes: [{ id: 'burst', label: '9am dashboard rush' }] },
        ] },
      steps: [
        { label: 'Burst', title: 'A concurrency burst arrives', on: { spot: ['users'], flow: ['burst'] },
          body: 'At 9am everyone opens dashboards. More queries arrive than the queue\'s slots can run at once.',
          facts: ['Peaks are bursty and predictable', 'Queueing shows up as slot waits'] },
        { label: 'Overflow', title: 'Eligible queries overflow', on: { spot: ['main'], flow: ['mslots'] },
          body: 'When queries routed to a queue exceed its concurrency, <strong>eligible</strong> queries are sent to transient scaling clusters instead of waiting.',
          facts: ['Enabled per queue by setting its mode to auto', 'Scales read queries and supported writes (COPY/INSERT/UPDATE/DELETE, GA since 2022)'] },
        { label: 'Scale out', title: 'Transient clusters run the extras', on: { spot: ['scaling'], conn: ['main'], flow: ['sc1', 'sc2'] },
          body: 'Redshift spins up additional clusters automatically to run the overflow in parallel, then returns results — users never see a queue.',
          facts: ['Clusters added/removed automatically', 'AWS suggests enabling it when >15 queries need to run in parallel'] },
        { label: 'Cost', title: 'Credits, then pay-as-you-go', on: { spot: ['scaling'], dim: ['sc2'] },
          body: 'Each day of main-cluster use earns up to one hour of free concurrency-scaling credits; beyond that it\'s billed per second.',
          facts: ['Free credits accrue with normal usage', 'Billed per-second beyond credits', 'Does not support queries on temp tables'] },
        { label: 'Control', title: 'Keep the bill inside the credits', on: { spot: ['scaling'], dim: ['sc1', 'sc2'] },
          body: 'If overflow regularly exceeds the free hour, <strong>reduce the peak</strong> that triggers it (materialized views, result cache, WLM limits) and set a <strong>usage limit</strong> so most bursts fit the free tier — rather than disabling scaling (queues return) or permanently resizing (you pay for peak all day).',
          facts: ['~1 free hour of credits per active day', 'Set a usage limit to cap overflow spend', 'Cut the peak with MVs + result cache before paying for more'] },
      ],
      code: { title: 'Enable concurrency scaling + check usage', lang: 'sql', src:
`-- Enable per WLM queue (parameter group): "concurrency_scaling": "auto".
-- Cap spend with a Usage Limit (console, or the CLI below) so overflow
-- beyond the free credits stays bounded — there is no ALTER SYSTEM for it:
--   aws redshift create-usage-limit \\
--     --cluster-identifier prod --feature-type concurrency-scaling \\
--     --limit-type time --amount 60 --breach-action log

-- Which queries ran on a concurrency-scaling cluster?
SELECT query, concurrency_scaling_status   -- 1 = ran on a scaling cluster
FROM   stl_query
WHERE  concurrency_scaling_status = 1
ORDER  BY starttime DESC;` },
      takeaways: [
        'Concurrency scaling adds transient clusters to absorb query bursts automatically',
        'Enabled per WLM queue (mode = auto); scales reads and supported write operations (COPY/INSERT/UPDATE/DELETE)',
        'Free credits accrue daily (≈1 hour/active day); usage beyond that is billed per second',
        'If you overflow the credits, cut the peak (MVs, cache, WLM) and set a usage limit before resizing',
      ],
    },

    resize: {
      eyebrow: 'Scale & Performance', title: 'Elastic vs Classic Resize',
      subtitle: 'Change cluster capacity by adding/removing nodes (elastic) or changing node type/large reshapes (classic). Press Play.',
      doc: 'https://docs.aws.amazon.com/redshift/latest/mgmt/managing-cluster-operations.html',
      stage: { caption: 'Two ways to resize a provisioned cluster',
        groups: [
          { id: 'elastic', label: 'Elastic resize', sub: 'minutes', nodes: [{ id: 'addnode', label: 'Add / remove nodes' }, { id: 'redist', label: 'Fast slice remap' }] },
          { id: 'classic', label: 'Classic resize', sub: 'hours', nodes: [{ id: 'nodetype', label: 'Change node type' }, { id: 'copy', label: 'Copy to new cluster' }] },
        ] },
      steps: [
        { label: 'Elastic', title: 'Elastic resize — fast', on: { spot: ['elastic'], flow: ['addnode', 'redist'] },
          body: 'Adds or removes nodes of the <strong>same type</strong> in minutes by remapping slices. The cluster is briefly paused during the switch.',
          facts: ['Fastest option — minutes', 'Same node type, change node count', 'Brief pause while connections hold'] },
        { label: 'Classic', title: 'Classic resize — flexible', on: { spot: ['classic'], flow: ['nodetype', 'copy'] },
          body: 'Use <strong>classic resize</strong> to change node type or make large reshapes. Redshift copies data to a new cluster, which can take hours.',
          facts: ['Change node type or very large reshapes', 'Data copied/redistributed — can take hours to days', 'Brief restart (a few minutes), then read-write while data redistributes in the background'] },
        { label: 'Serverless', title: 'Or skip resize with Serverless', on: { spot: [] },
          body: 'Redshift Serverless auto-scales capacity, removing manual resize for variable workloads.',
          facts: ['Serverless scales automatically', 'No node-count decisions'] },
      ],
      takeaways: [
        'Elastic resize: add/remove same-type nodes in minutes (brief pause)',
        'Classic resize: change node type / large reshapes — brief restart, then read-write while data redistributes (hours to days)',
        'Serverless avoids manual resize entirely for variable workloads',
      ],
    },

    shortQueryAccel: {
      eyebrow: 'Scale & Performance', title: 'Short Query Acceleration (SQA)',
      subtitle: 'SQA uses machine learning to spot short queries and run them in a dedicated space so they don\'t wait behind long ones. Press Play.',
      doc: 'https://docs.aws.amazon.com/redshift/latest/dg/wlm-short-query-acceleration.html',
      stage: { caption: 'Short queries skip the long line',
        groups: [
          { id: 'incoming', label: 'Incoming queries', nodes: [{ id: 'longq', label: 'Long ETL join' }, { id: 'shortq', label: 'Quick SELECT' }], connectorAfter: 'ML predicts runtime' },
          { id: 'sqa', label: 'SQA', sub: 'ML runtime prediction', nodes: [{ id: 'predict', label: 'Predict duration' }, { id: 'fast', label: 'Dedicated short-query space' }] },
        ] },
      steps: [
        { label: 'Problem', title: 'Short queries stuck behind long', on: { spot: ['incoming'], flow: ['longq', 'shortq'] },
          body: 'A quick dashboard query can get stuck waiting behind a long ETL job sharing the queue.',
          facts: ['Head-of-line blocking hurts interactivity'] },
        { label: 'Predict', title: 'ML predicts query runtime', on: { spot: ['sqa'], flow: ['predict'] },
          body: 'SQA uses a <strong>machine learning algorithm</strong> to predict each eligible query\'s execution time.',
          facts: ['ML predicts runtime per query', 'Applies to SELECT and CTAS in user-defined queues'] },
        { label: 'Accelerate', title: 'Run short queries in a fast lane', on: { spot: ['sqa'], flow: ['fast'] },
          body: 'Queries predicted short run in a <strong>dedicated space</strong>, so they finish quickly even while long queries run.',
          facts: ['Max runtime auto-set by WLM (or fix 1–20s)', 'Works together with Automatic WLM', 'Keeps dashboards snappy under load'] },
      ],
      takeaways: [
        'SQA predicts query runtime with ML and runs short queries in a dedicated lane',
        'Applies to SELECT/CTAS in user-defined queues',
        'Complements Automatic WLM; max runtime is auto-managed or fixable at 1–20s',
      ],
    },

    costPerformance: {
      eyebrow: 'Scale & Performance', title: 'Cost & Performance',
      subtitle: 'Redshift pricing has a few levers; price-performance comes from reading less data and sizing compute to the workload. Press Play.',
      doc: 'https://aws.amazon.com/redshift/pricing/',
      stage: { caption: 'Levers that move cost and speed',
        groups: [
          { id: 'compute', label: 'Compute choices', nodes: [
            { id: 'prov', label: 'Provisioned RA3', sub: 'steady' },
            { id: 'srvless', label: 'Serverless', sub: 'variable' },
            { id: 'ri', label: 'Reserved nodes', sub: '1–3 yr discount' } ] },
          { id: 'perf', label: 'Read less data', nodes: [
            { id: 'sort', label: 'Sort keys' }, { id: 'dist', label: 'Dist keys' },
            { id: 'comp', label: 'Compression' }, { id: 'cache', label: 'Result cache' } ] },
        ] },
      steps: [
        { label: 'Compute', title: 'Match compute to the workload', on: { spot: ['compute'], flow: ['prov', 'srvless', 'ri'] },
          body: 'Steady workloads suit <strong>provisioned RA3</strong> (optionally with reserved-node discounts); spiky/variable ones suit <strong>Serverless</strong> (pay per second).',
          facts: ['RA3 separates compute & storage billing', 'Reserved nodes cut cost for predictable load', 'Serverless: no charge when idle'] },
        { label: 'Read less', title: 'The best tuning = less I/O', on: { spot: ['perf'], flow: ['sort', 'dist', 'comp'] },
          body: 'Price-performance mostly comes from <strong>scanning fewer blocks</strong>: good sort keys (zone-map skipping), good dist keys (no redistribution), and compression.',
          facts: ['Sort keys → skip blocks', 'Dist keys → avoid redistribution', 'Compression → fewer blocks to read'] },
        { label: 'Free wins', title: 'Caching & concurrency scaling', on: { spot: ['perf'], flow: ['cache'] },
          body: 'Result caching serves repeats for free; concurrency scaling\'s daily credits absorb bursts at no cost up to the credit limit.',
          facts: ['Result cache = zero compute on repeats', 'Concurrency-scaling credits accrue daily', 'Spectrum is billed by data scanned in S3'] },
      ],
      takeaways: [
        'Pick provisioned RA3 (+ reserved) for steady load, Serverless for spiky',
        'Biggest price-performance win is reading less data (sort/dist keys, compression)',
        'Result caching and concurrency-scaling credits are effectively free throughput',
      ],
    },
  };

  Kit.registerAll('redshift', SPECS);
})();
