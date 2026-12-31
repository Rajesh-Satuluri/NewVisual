// o9 Integration 3.0 interview prep: "Where the docs disagree & don't say this".
// conflicts: places where two sources (or a source and a real project configuration) disagree.
// dontSay: common wrong answers, each with the source that corrects it.
// Evidence for every item: int3_kb/review/gotchas_sources.md (not part of the site).
window.INT3_GOTCHAS = {
  conflicts: [
    {
      title: 'Event triggers with several upstream pipelines: AND only, or Any too?',
      a: { claim: 'When an event trigger has several upstream pipelines, only an <b>AND</b> condition is supported: every upstream event must match, each within its own event time window (default 360 minutes), before the downstream pipeline runs.',
           src: 'Int3 Tutorial, Task 8.4 (p. 213)' },
      b: { claim: 'A real workspace backup stores a dependency type on each schedule: 598 <code>All</code> and 57 <code>Any</code>. The 6 live event triggers that use <code>Any</code> are failure-mail pipelines that fire on Pipeline Failure of any one of 7 to 151 upstream pipelines. The other 51 <code>Any</code> settings sit on schedules whose trigger type is Manual.',
           src: 'Project backup (schedule settings)' },
      say: 'Say: "The tutorial documents AND only. In a real backup I saw an All/Any dependency setting, and Any was used for failure alerts: send the mail when any one of many pipelines fails. I would check on the tenant which options its release offers." Also note the naming: the backup stores trigger types as Manual / Timer / Event, the tutorial calls them On Demand / Scheduled / Event.',
      ids: ['t05-09', 't05-14', 't12-09', 't19-04']
    },
    {
      title: 'Can you restrict an action button to certain users or roles?',
      a: { claim: 'An action button can be global or limited to specific reports, and restricting access for specific users or roles is also possible.',
           src: 'Platform: Creating Action Buttons (840 Mod 13, p. 3)' },
      b: { claim: 'One of the general limitations: action button access cannot be controlled with user roles (UI or data security roles). Only IBPL select query validations can be enforced.',
           src: 'Action Button Guide, FAQ 14 (p. 109)' },
      say: 'Say: "The course says roles can restrict a button; the Action Button Guide says they cannot, and that you enforce checks with IBPL select validations. What I can control for sure is where the button appears: global, or bound to a pivot, view, page or workspace. I would confirm role behaviour on the tenant before promising it."',
      ids: ['t24-06', 't24-11', 't24-14', 't26-18']
    },
    {
      title: 'Can between() be used in the same query as measures?',
      a: { claim: 'between() returns the members whose keys (or element positions) lie between two members. The note says between() cannot be run together with the corresponding measures, while filter() with operators can.',
           src: 'IBPL Quick Reference, Between (p. 77-78)' },
      b: { claim: 'The tutorial crosses between() on Quarter with Product Category, Version Name and <code>Measure.[Order Quantity]</code> in one select, to show order quantity for a range of quarters (and again with leadoffset(3)).',
           src: 'Platform: IBPL Query Execution Tutorial (840 Mod 05, p. 4-5)' },
      say: 'Say: "Two o9 sources disagree here. For a measure query I would filter the time members with filter() and comparison operators, which the Quick Reference recommends, and only use between() with measures after testing it on the tenant."',
      ids: ['t22-06']
    },
    {
      title: 'What does a block scope actually do?',
      a: { claim: 'In the table of scope types, Block is "used to execute rules in sequence". The same table also lists a Procedure scope.',
           src: 'Platform: Regular Scope Tutorial (834 Mod 06, p. 3)' },
      b: { claim: 'A block scope is a regular scope whose Live Server computation method is changed for better performance: it works row by row, reading and writing all measures of one row at once. Restrictions are in the GraphCube guide. Its list of scopes has evaluatemember, recurrence and graph scopes, and no Procedure scope.',
           src: 'IBPL Quick Reference, block scope (p. 24) and contents' },
      say: 'Say: "The Quick Reference describes block scope as a faster, row-wise way to compute a regular scope, with some restrictions; its example keeps all measures in one measure group. The Essentials course sums it up as running rules in sequence. I would give the Quick Reference meaning and say I would check the restrictions before using it."',
      ids: ['t25-08', 't23-02']
    },
    {
      title: 'startswith: with or without round brackets?',
      a: { claim: 'Suppliers whose name starts with v: <code>filter(#.Name startswith [v])</code>, no round brackets (endswith written the same way).',
           src: 'Platform: IBPL (834 Mod 05, p. 6)' },
      b: { claim: 'Filter predicates are written with round brackets: <code>filter(#.Name startswith([A]))</code>, and can be combined with <code>||</code> or <code>&&</code>.',
           src: 'IBPL Quick Reference, Filter Predicate (p. 69-70)' },
      say: 'Say: "Both spellings appear in o9 training material. I write <code>startswith([A])</code> as in the Quick Reference and run the query once in the Debugging workspace to confirm."',
      ids: ['t22-05']
    },
    {
      title: 'Int3 download queries: plain select or "on row / on column"?',
      a: { claim: 'The tutorial examples for GraphCube IBPL Query nodes are plain selects, for example a dimension list such as <code>select ([Personnel].[Email]);</code> in the iterator param set.',
           src: 'Int3 Tutorial, Task 11.10 (p. 257)' },
      b: { claim: 'In a real workspace, 48 of the 73 GraphCube IBPL Query data nodes use the <code>select (...) on row, ({...}) on column</code> form; 25 are plain selects.',
           src: 'Project backup (73 IBPL Query data nodes)' },
      say: 'Say: "Both forms are valid. The Quick Reference shows them as equivalent and says UI queries are usually sent with row/column keywords. In either form a measure query needs a Version filter, or it returns 0 rows."',
      ids: ['t13-04', 't22-15', 't22-02', 't22-16']
    },
    {
      title: 'Full Tenant Backup: before the load or after it?',
      a: { claim: 'Batch requirement: take a backup of the tenant after the batch completes. The case study also asks you to decide whether to activate the tenant before or after the backup. The EKGC case study repeats "backup after the batch".',
           src: 'Int3 Case Study, Key Points (p. 35); EKGC Case Study (p. 51)' },
      b: { claim: 'Full Tenant Backup is step 1 of the DP, Retail DP and RGM batches (daily by default in DP and Retail DP). The Int3 tutorial use case also sets the tenant inactive and takes the backup before the job runs.',
           src: 'Solution Modules: DP (p. 22), Retail DP (p. 12), RGM (p. 4); Int3 Tutorial, Task 7.14 (p. 183-186)' },
      say: 'Say: "Both patterns appear in o9 material, so it is a design choice: a backup before the load, after the load, or both. In the project I studied, the weekly chain had one backup step near the start and another near the end." Do not claim one position is "the o9 standard".',
      ids: ['t03-07', 't12-03', 't12-01', 't20-33']
    },
    {
      title: 'What does is_valid = -1 mean?',
      a: { claim: '<code>record_id</code> numbers each record; <code>is_valid</code> 1 means valid and -1 means invalid. Valid rows go to ODM, invalid rows to the Error table and a CSV on SFTP.',
           src: 'Int3 Case Study, Cleaning (p. 31)' },
      b: { claim: 'The EKG-generated validation code counts <code>is_valid = -2</code> as errors and <code>-1</code> as warnings, and the next layers read <code>is_valid IN (1, -1)</code>, so -1 rows still load. The EKG Batch Analytics Error Insights view shows severities [-1] (amber) and [-2] (red), next to separate error and warning record counts.',
           src: 'Project backup (generated IN/ODM/LSU code); EKG Configurator Tutorial R2025.08, Task 21 (p. 174)' },
      say: 'Say: "In the case study -1 is simply invalid. In EKG-generated code, -2 is an error that is dropped and -1 is a warning that still flows on, with 1 as clean." Then state which convention you are talking about.',
      ids: ['t09-07', 't11-01', 't19-08', 't20-36']
    },
    {
      title: 'Which data store types does Int3 support? Is Snowflake one of them?',
      a: { claim: 'Data stores support file-based systems (SFTP, Amazon S3, ADLS, GCS) plus GraphCube. A new tenant comes with a Data Lake store and a GraphCube store.',
           src: 'Int3 Tutorial, Tutorial 1 (p. 20)' },
      b: { claim: 'The EKG Deployment settings report has a <b>Snowflake Datastore Name</b> row next to ADLS, S3, GCS, SFTP and Error. A real workspace backup has two data stores of type Snowflake.',
           src: 'EKG Configurator Tutorial R2025.08, Task 8 (p. 98, screenshot); Project backup' },
      say: 'Say: "The Int3 tutorial lists file stores plus GraphCube. Newer material and real projects also use a Snowflake store type, so it depends on the platform release. I would check the store types the tenant offers."',
      ids: ['t02-01', 't15-01', 't19-06']
    },
    {
      title: 'Failure alerts: one setting on the orchestrator, or on every pipeline?',
      a: { claim: 'Trigger Alert Email (Notification Settings) replaces the old way of building a separate pipeline triggered by another pipeline\'s success or failure. The notification must be set on the orchestrator pipeline that is executed.',
           src: 'Int3 Tutorial, Task 11.8 (p. 242)' },
      b: { claim: 'In a real workspace, 1,060 of 1,242 pipelines have Notify Me = On Failure, and there are still 6 separate failure-mail pipelines triggered on Pipeline Failure of many upstream pipelines.',
           src: 'Project backup (pipeline settings and schedules)' },
      say: 'Say: "The tutorial sets the alert on the orchestrator. In an event-driven batch each pipeline is started by its own trigger, so the project set On Failure on almost every pipeline (my reading), and kept separate failure-mail pipelines for one batch-level mail."',
      ids: ['t03-06', 't12-09', 't02-06']
    },
    {
      title: 'Which Conda (Python environment) template?',
      a: { claim: 'Create the Python environment with template <b>2023_11</b> (the latest in the list). The EKG R2025.08 tutorial uses 2023_11 on both the Configurator and the Deployment tenant.',
           src: 'Int3 Tutorial, Environment setup (p. 8); EKG Configurator Tutorial R2025.08 (p. 9, p. 17)' },
      b: { claim: 'The EKG R2025.04 tutorial uses 2023_11 on the Configurator tenant but <b>2021_10</b> on the Deployment tenant.',
           src: 'EKG Configurator Tutorial R2025.04 (p. 10, p. 19)' },
      say: 'Say: "It depends on the release. The newer docs use 2023_11 everywhere; the older EKG release used 2021_10 on the Deployment tenant. I would follow the setup guide for the release we deploy."',
      ids: ['t01-10', 't10-03']
    },
    {
      title: 'Layer names: Raw / Stage / Curate, or IN / ODM / LSU?',
      a: { claim: 'The Int3 tutorial names data lake nodes by layer: a raw layer, a stage layer and a curate layer (for example <code>IN/</code> and <code>Curate/</code> folders) before the GraphCube pipeline.',
           src: 'Int3 Tutorial, Tutorial 4 intro (p. 42)' },
      b: { claim: 'The Int3 case study and the EKG docs use Delta tables per layer: IN, ODM and LSU (EKG adds RAW before IN).',
           src: 'Int3 Case Study, Architecture (p. 10); EKG Configurator Tutorial R2025.08' },
      say: 'Say: "These are naming conventions, not product rules. In EKG projects the layers are RAW, IN, ODM and LSU; the Int3 tutorial uses Raw/Stage/Curate folders for a hand-built flow." Do not mix the two sets of names in one answer.',
      ids: ['t09-02', 't01-02', 't18-09']
    }
  ],

  dontSay: [
    {
      wrong: 'Publishing any pipeline in the group deploys the whole flow.',
      right: 'Publish the <b>orchestrator</b>: it also publishes the pipelines directly connected to it. Publishing a non-orchestrator only publishes its own node and the node it is connected to; the rest is ignored.',
      why: 'In SSIS you deploy a whole project, so people expect one publish to cover everything.',
      src: 'Int3 Tutorial, Task 5.1 (p. 60)',
      ids: ['t02-06', 't02-07', 't02-15', 't04-01']
    },
    {
      wrong: 'The pipeline that holds the source data is always the orchestrator.',
      right: 'It depends on the connector. In the tutorial flow the Data Lake pipeline is the orchestrator because it does both the pull (from ADLS) and the push (to GraphCube). In a GraphCube download the GraphCube pipeline pushes, so it is the orchestrator; with a pull, the data lake pipeline would be.',
      why: 'People think "source starts the flow", but the orchestrator is the pipeline that runs the connectors.',
      src: 'Int3 Tutorial, Task 5.1 (p. 60) and Task 6.5 (p. 94)',
      ids: ['t02-05', 't02-06', 't13-04']
    },
    {
      wrong: 'A schedule set for 8 AM runs at 8 AM local time.',
      right: 'Cron expression, start date and end date are in <b>UTC</b> (the Airflow default). Convert local time to UTC. Every timer and event schedule in the project backup also stores time zone UTC.',
      why: 'The schedule editor shows a plain time, and SQL Agent jobs run in server local time.',
      src: 'Int3 Tutorial, Task 8.1 (p. 211); Project backup',
      ids: ['t05-10', 't05-15', 't16-21']
    },
    {
      wrong: 'A workspace backup or package also carries the workspace parameters (mail lists, timeouts, version name).',
      right: 'Workspace parameters (<code>o9userlv</code>) are <b>not</b> included in backups or packages. Only the schema is kept, so you re-enter the values after a restore. In a real backup all 28 of them come back as <code>UNDEFINED</code>.',
      why: 'Other parameter sets do travel with the backup, so people assume these do too.',
      src: 'Int3 Tutorial, Task 11.7 (p. 240); Project backup',
      ids: ['t05-05', 't07-02', 't07-10', 't16-17']
    },
    {
      wrong: 'PySpark output is overwritten on each run, so a rerun is safe.',
      right: '<b>Append is the default</b>: each run writes a new file into the output node, so a rerun adds a second copy. Edit the connection afterwards to switch to Overwrite. Overwrite is not offered for the SparkSQL transformer.',
      why: 'The first connection silently defaults to Append, and SSIS destinations are often truncate-and-load.',
      src: 'Int3 Tutorial, Task 7.10 (p. 151)',
      ids: ['t03-10', 't08-09', 't08-08', 't16-10']
    },
    {
      wrong: 'If the source file is missing, the transfer task fails straight away.',
      right: 'A missing mandatory file makes the data transfer poll: by default every 10 s for up to 3600 s (360 tries). The task shows <b>deferred</b> and the log says "Retry on Failure". Only then does it fail, and its dependent tasks fail too. The polling values live in <code>Source_Remote_Polling_Config</code>.',
      why: 'A file-not-found error in SSIS is immediate, so an hour-long "running" task looks like a hang.',
      src: 'Int3 Tutorial, Task 5.5 (p. 80) and Task 11.7 (p. 241)',
      ids: ['t15-06', 't06-04', 't15-10', 't16-09']
    },
    {
      wrong: '"Deferred" means the Spark task is queued and not running yet.',
      right: 'For Spark transformers, deferred means the job has been handed to the Kubernetes Spark cluster and Airflow released its slot (the Triggerer mechanism). The job is running; check its status in Debugging &gt; Cluster Job Details.',
      why: 'In most schedulers, deferred or waiting means queued.',
      src: 'Int3 FAQ, Deferred state (p. 9)',
      ids: ['t04-03', 't06-04']
    },
    {
      wrong: 'Use a Python (pandas) transformer for the big data step.',
      right: 'Python transformers (Data Lake and GraphCube pipelines) are <b>not meant for heavy data</b>; use PySpark or Spark SQL. In a real workspace most Python steps update parameters (214 of 456 call <code>updateparam</code>) or call APIs (81).',
      why: 'pandas is familiar and quick to write.',
      src: 'Int3 Tutorial, Task 7.9 (p. 132); Project backup',
      ids: ['t03-02', 't03-15']
    },
    {
      wrong: 'One pipeline can pull from SFTP, run PySpark and load GraphCube.',
      right: 'One pipeline belongs to <b>one data store</b>. PySpark and Spark SQL need the Data Lake store. A file-to-GraphCube flow is three pipelines in one group (source store, data lake, GraphCube), linked by data connectors.',
      why: 'An SSIS data flow can read, transform and write in one task.',
      src: 'Int3 Tutorial, Tutorial 4 intro (p. 42) and data stores (p. 20)',
      ids: ['t02-03', 't02-01', 't02-10']
    },
    {
      wrong: 'Load order does not matter; facts and dimensions can load in parallel.',
      right: 'Upload <b>dimension files before fact files</b>. The case study uses an initiator pipeline that triggers the master data pipelines, which then trigger their fact pipelines. EKG seed data is also loaded dimensions first, then facts.',
      why: 'Staging tables in SQL have no member checks, so order feels optional.',
      src: 'Int3 Case Study, Key Points (p. 34); EKG Configurator Tutorial R2025.08 (p. 10)',
      ids: ['t02-13', 't09-18', 't21-10', 't13-12']
    },
    {
      wrong: 'SetTenantInactive locks every user out of the tenant.',
      right: 'Admin users can still log in and make changes. Other users can log in but get a system under-maintenance error when they try to change anything.',
      why: 'The word "inactive" sounds like the tenant is offline.',
      src: 'Int3 Tutorial, Task 7.6 (p. 119)',
      ids: ['t03-07', 't12-03', 't20-08']
    },
    {
      wrong: 'Importing a package with Replace merges it into the existing group.',
      right: 'The action is chosen per <b>pipeline group</b>. Replace (default when a group with the same name exists) replaces the group. Create adds a new group with every component suffixed "(1)". <b>Upsert</b> is the one that merges: it updates the chosen pipelines and keeps the rest of the group.',
      why: 'Replace sounds like "replace the changed parts".',
      src: 'Int3 Tutorial, Task 10.2 (p. 227)',
      ids: ['t07-03', 't07-11', 't07-13']
    },
    {
      wrong: '<code>updateparam</code> always saves the new parameter value.',
      right: 'With the flag <code>True</code> the value is saved in the DB and used in the same execution. With <code>False</code> (the default) it is not saved; the new value only reaches the next task, or the next pipeline triggered by an event.',
      why: 'The default flag is easy to miss in the example.',
      src: 'Int3 Tutorial, Task 11.9 (p. 252)',
      ids: ['t05-06', 't05-16']
    },
    {
      wrong: 'A PySpark output node gets exactly one file per run.',
      right: 'Spark runs distributed, so the output is several part files. Use <code>coalesce(1)</code> on the output dataframe when one file is needed.',
      why: 'SSIS flat-file destinations always write one file.',
      src: 'Int3 Tutorial, Task 7.12 (p. 174)',
      ids: ['t08-05', 't15-12', 't06-13']
    },
    {
      wrong: 'When the GraphCube upload keeps timing out, the file itself must be the problem.',
      right: 'The documented fix is a setting: raise the workspace parameter <code>Api_Request_Timeout_Seconds</code> to 600 when the GraphCube upload keeps timing out and retrying.',
      why: 'People jump to data volume before checking the timeout parameters.',
      src: 'Int3 Tutorial, Task 11.7 (p. 241)',
      ids: ['t06-10']
    },
    {
      wrong: 'A 403 on Full Tenant Backup means etluser is missing a permission.',
      right: 'The FAQ links a 403 with a partially completed backup to a SetTenantInactive step right before the backup: add a 30 to 60 second delay between them. The missing-role fix (add UserManagementAdmin to etluser) is for a different error, at BackupUserConfigActivity.',
      why: '403 normally means "forbidden, wrong rights".',
      src: 'Int3 FAQ, FTB failures, Problems 1 and 2 (p. 15-16)',
      ids: ['t06-08', 't20-14']
    },
    {
      wrong: 'My code runs fine in a notebook, so an IndentationError in Int3 must be a platform bug.',
      right: 'Your code is embedded inside Int3-generated code, so bad indentation in the pasted block breaks the script. Look at the complete generated code in the <code>user_def</code> folder in File Manager.',
      why: 'The error line number points into code you never wrote.',
      src: 'Int3 FAQ, Debug PySpark failure (p. 7)',
      ids: ['t06-15', 't06-03']
    },
    {
      wrong: 'If the basis measure is null or zero, the spread does nothing.',
      right: 'If the basis sums to zero or null at the leaves, the value is spread <b>equally</b> over all possible leaves and new intersections are created. If a Null Basis Measure is set, it is used instead.',
      why: 'Proportional spread by zero sounds like it should give zero.',
      src: 'IBPL Quick Reference, Basis and Null Basis Measure (p. 82-83)',
      ids: ['t23-06', 't23-05']
    },
    {
      wrong: 'A measure query without a Version filter returns every version.',
      right: 'The Version filter is mandatory. If it is skipped, <b>0 rows</b> come back. Put Version in the select or in the where clause.',
      why: 'In SQL a missing WHERE returns everything.',
      src: 'IBPL Quick Reference, select statement (p. 7-8)',
      ids: ['t22-02', 't22-16', 't21-08', 't13-02']
    },
    {
      wrong: 'A regular scope creates the intersections it writes to.',
      right: 'A regular scope does not create intersections, except when coalesce is used. To create intersections use a cartesian or evaluatemember scope (cartesian with caution).',
      why: 'An assignment looks like an INSERT-or-UPDATE.',
      src: 'IBPL Quick Reference, Modifying data (p. 5-6); Platform: Regular Scope Tutorial (834 Mod 06, p. 3)',
      ids: ['t23-03', 't23-04']
    },
    {
      wrong: 'Dividing by zero in IBPL just returns null.',
      right: 'A null operand gives null, but a <b>zero divisor causes an error</b>. Guard it with if/then/else, or use <code>safedivide(a, b, fallback)</code>, which returns the fallback instead of an error.',
      why: 'Null and zero are often treated alike.',
      src: 'IBPL Quick Reference, Division (p. 42) and Safe Divide (p. 59)',
      ids: ['t22-08']
    },
    {
      wrong: 'In EKG field mapping, Union = 1 adds a second source table.',
      right: '<b>Union = 2</b> adds another IN table to the same ODM table (many-to-one). <b>Union = 1 overwrites</b> the existing mapping.',
      why: 'People read 1 as "the first extra source".',
      src: 'EKG Configurator Tutorial R2025.08, Task 5 (p. 64)',
      ids: ['t10-07']
    },
    {
      wrong: 'EKG "Delete & Recreate" only regenerates code; the data stays.',
      right: 'Delete & Recreate deletes the existing pipelines <b>and Delta tables</b>, then recreates them; it is meant for the first instantiation. Incremental Create applies changes on top of what exists.',
      why: 'It sounds like a code-only refresh.',
      src: 'EKG Configurator Tutorial R2025.08, Task 10 (p. 107)',
      ids: ['t10-09']
    },
    {
      wrong: 'Custom edits to EKG-generated pipelines survive regeneration.',
      right: 'Regeneration overwrites them. Either redo the edits after regenerating, or mark the pipelines <b>Is High Code</b> so the custom code is kept.',
      why: 'Edits look saved and published, so they feel permanent.',
      src: 'Solution Modules: Demand Planning (p. 25)',
      ids: ['t10-11', 't10-15', 't10-17']
    },
    {
      wrong: 'Rows that fail the EKG hierarchy check are rejected.',
      right: 'The LSU hierarchy check is described as a <b>soft</b> check: failing rows are still processed and loaded to the tenant, and are also reported as error records on SFTP. The batch parameter <code>EKG_LSU_HierarchyCheckType</code> (Soft or Hard) decides whether it is a soft or a hard error.',
      why: 'Most validations drop bad rows, so people assume this one does too.',
      src: 'EKG Configurator Tutorial R2025.08, Task 3.4 (p. 51) and param sets (p. 118)',
      ids: ['t11-04', 't11-01']
    }
  ]
};
