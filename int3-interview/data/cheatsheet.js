window.INT3_CHEATSHEET = [
  { icon: '🧱', title: 'Building blocks', items: [
    '<b>Data Store</b>: a connection to one system (SFTP, S3, ADLS, GCS, o9 Data Lake, GraphCube, Snowflake).',
    '<b>Data Node</b>: a dataset in a store: flat-file folder, GraphCube entity or IBPL query, or a table.',
    '<b>Pipeline</b>: nodes and transformers inside <b>one</b> store. <b>Pipeline Group</b>: several pipelines joined into one flow.',
    '<b>Connector</b>: links nodes across pipelines. <b>Pull</b>: the receiving pipeline does the work. <b>Push</b>: the sending pipeline does.',
    '<b>Orchestrator</b>: the pipeline you publish and execute. Publishing it also publishes the pipelines connected to it.'
  ]},
  { icon: '🚀', title: 'Runtime', items: [
    'Publish → an <b>Airflow DAG</b> is generated. Execute → the DAG runs. Each transformer is one task.',
    'PySpark and Spark SQL run on <b>Spark on Kubernetes</b>, submitted through Livy. Size jobs with the o9Spark* param sets.',
    '<b>Deferred</b> = the job is running on the cluster and the Airflow slot has been released (Triggerer). It is not queued.',
    'Spark job name: <code>int3-{tenantid}-{transformer}</code>. Look it up in Debugging → Cluster Job Details.',
    '<b>Reprovision</b> syncs Airflow variables and connections for the tenant.'
  ]},
  { icon: '🎛️', title: 'Parameters & triggers', items: [
    'Runtime param set + schema, used as <code>{{alias.param}}</code>. Attach it to the orchestrator.',
    'Iterator = a list that creates <b>one DAG per item</b> (Int3’s Foreach).',
    'System: <code>{{o9.tenantname}}</code>, <code>{{o9.currentdate}}</code>… Workspace (o9userlv) values are <b>not</b> in backups or packages.',
    'Update at runtime: <code>RunTimeParamSet.updateparam(name, {k: v}, True)</code>. True saves the value.',
    'Triggers: On Demand (default), Scheduled (cron, <b>UTC</b>), Event (start, end, success or failure of upstream pipelines, within an event time window). The tutorial supports only AND for several upstreams; newer workspaces also show an All/Any dependency type.'
  ]},
  { icon: '🩺', title: 'Debugging & recovery', items: [
    'Monitor Logs → run → operator → <b>Task Logs</b> (Airflow), <b>Detailed Logs</b> (platform), <b>Spark Logs</b> (driver and executors).',
    'Search the logs for <code>Traceback</code>. User code is wrapped in generated code, so indentation errors are common.',
    '<b>Rerun</b> continues from the last failed step. <b>Kill Execution</b> stops a stuck run.',
    'Missing source file → the transfer keeps polling (up to about an hour). Fix the path or kill the run.',
    'FTB failures: add the UserManagementAdmin role to etluser; wait 30–60 s after SetTenantInactive; clean up stale schedules through the API.'
  ]},
  { icon: '📦', title: 'Migration', items: [
    'Packages → Create New (Organization or Public) → pick groups or pipelines.',
    'Import actions: <b>Create</b> (new; name clash gives a "(1)" suffix), <b>Replace</b> (overwrite the group), <b>Upsert</b> (merge pipelines).',
    'After import: resolve <b>unresolved entities</b> (secrets), re-point environment parameters, check schedules, publish, test.',
    'Not carried over: secrets, o9userlv values, Delta data, lake files, the Conda libraries, the GraphCube model.'
  ]},
  { icon: '🪜', title: 'EKG layers', items: [
    '<b>RAW</b> (files as received) → <b>IN</b> (validated copy of the raw structure) → <b>ODM</b> (standardised o9 data model) → <b>LSU</b> (GraphCube-shaped) → GraphCube. <b>LSD</b> = downloads from GraphCube.',
    'IN steps: align columns → preValidate → mandatory → data type → parser → master data → duplicates → errors to IN_Error_Info → postValidate → write table.',
    '<b>is_valid</b>: 1 valid, -1 warning (kept), -2 error. ODM reads 1 and -1.',
    'Counts go to BatchDetailsNew. Tables live in <code>ekg_schema_&lt;tenant&gt;</code>.',
    'Net change: compare the current LSU result with the last-run copy (EXCEPT). Send new and changed rows; send deleted keys as nulls.'
  ]},
  { icon: '🛠️', title: 'EKG Configurator', items: [
    'Low-code tool from the PMM team. It <b>generates</b> the Int3 pipelines and Delta tables from a spec.',
    'Two tenants: <b>Configurator</b> (spec) and <b>Deployment</b> (generates and runs).',
    'Tasks: project → tables and fields → validations → Raw-IN mapping (one file per IN table) → field mapping → batches → Publish.',
    'Field mapping: <b>Union = 2</b> adds a source, <b>Union = 1</b> overwrites.',
    'Generation: <b>Incremental Create</b> vs <b>Delete &amp; Recreate</b> (drops pipelines and tables). Mark customised pipelines <b>Is High Code</b>.',
    'User exits: stagingQuery, joinQuery, preValidate, postValidate.'
  ]},
  { icon: '🔁', title: 'Batch design patterns', items: [
    'Timer → polling (is another batch running?) → start, wait or abort. Status is kept in a batch status table.',
    'Weekly: tenant inactive + FTB → pull → IN → ODM → LSU dimensions → LSU facts → post-load procedures → FTB → tenant active → archive → summary mail.',
    'Intra-day: signal check → only the entities that changed → delete and insert for those keys → net-change load → procedures for that subset.',
    'Run heavy procedures in parallel sets with an iterator. Use gate pipelines (Start/End) to group steps.',
    'Every batch: a batch_id, failure mails on all critical pipelines, archive to Archive/&lt;batch&gt;/&lt;batch_id&gt;, reconciliation of counts.'
  ]},
  { icon: '🏗️', title: 'o9 model in one minute', items: [
    '<b>Project</b> → <b>Solution</b> → <b>Config Blocks</b> (Common = master data, Regular = a planning area). Restart the tenant after loading blocks.',
    '<b>Dimension</b> ≈ table of master data. <b>Level attribute</b> ≈ column used for grouping/keys (one <b>Leaf</b>). <b>Attribute property</b> = extra info for filtering, not aggregation.',
    '<b>Hierarchy</b> = ordered levels; a dimension can have several. Time keys are Datetime, user supplied, ordered by Key.',
    '<b>Plan</b> → <b>Measure Group</b> (same grain, Version Name always included) → <b>Measure</b> (aggregation Sum, Avg, Null, FirstChildNonNull, DistinctSum).',
    'Load <b>dimensions before facts</b>; file headers must match attribute and measure names exactly (<code>Dim.[Level]</code>, <code>$DisplayName</code>).',
    '<b>EnableConfig2</b> = True means Config 2.0 (Deployment → Tenant System Settings).'
  ]},
  { icon: '🔎', title: 'IBPL & rules quick reference', items: [
    '<code>Select ([Version].[Version Name] * [Product].[Product Name] * {Measure.[Order Quantity]}) where {Measure.[Order Quantity] &gt; 110};</code>',
    '<b>where</b> filters at the measure grain; <b>.filter()</b> after the select filters the aggregated result.',
    '<code>relatedmembers()</code>, <code>element(0)</code>, <code>between(a,b)</code>, <code>leadoffset(n)</code>, <code>@ (Time.#.LeadOffset(-1))</code>, <code>coalesce</code>, <code>safedivide</code>, <code>~IsNull</code>, <code>datediff</code>.',
    '<b>Regular scope</b> = general calculations; <b>Cartesian</b> creates new intersections (cross join, keep it small); <b>Spread</b> pushes a total down (Copy vs Distribute To Leaves, basis / null basis).',
    'Running a scope <b>commits to the live server</b>: no rollback.',
    '<b>Named sets</b> (&amp;CWV) are global and dynamic. <b>Active rules</b> recalc automatically; <b>action buttons</b> run on demand with FieldBindings and <code>{{#filter X}}</code>.'
  ]},
  { icon: '🎤', title: 'Interview reminders', items: [
    'Start with the 30-second answer, then go deeper only if they ask.',
    'Use the SSIS bridge: Data Store = connection manager, pipeline = data flow, group = package, Publish = deploy, iterator = Foreach.',
    'Talk about <b>patterns</b> from your project, never client names or configuration.',
    'For scenario questions: clarify → find the failing step → fix → rerun → prevent it happening again.'
  ]}
];
