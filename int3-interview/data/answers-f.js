window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't16-13': {
    s: 'Concurrent writers can conflict, overwrite each other\'s data or leave a mix of two runs. Prevent it by giving each table exactly one writer per batch, serialising the pipelines with events or a status flag, and partitioning or scoping deletes so writers never touch the same rows.',
    a: `<p><b>What can go wrong</b></p>
<ul>
<li><b>Overwrite races:</b> two pipelines run <code>mode("overwrite")</code>, so the second one silently replaces the first one\'s data.</li>
<li><b>Commit conflicts:</b> Delta uses optimistic concurrency. Two writes to the same files can fail with a concurrent-modification error (general knowledge, verify on your tenant).</li>
<li><b>Delete-then-insert interleaving:</b> run A deletes dealer X and run B deletes and inserts dealer X before A inserts, so you get duplicates or missing rows.</li>
<li><b>Readers see half a batch:</b> a downstream step reads while the table is being rebuilt.</li>
</ul>
<p><b>How to prevent it</b></p>
<ol>
<li><b>One owner per table.</b> Design the flow so only one pipeline writes a given table in a batch.</li>
<li><b>Serialise with triggers.</b> Make the second writer depend on the first one\'s success event, or put both behind a gate pipeline.</li>
<li><b>Global batch lock.</b> A batch status table that polling checks, so a weekly and an intra-day run never touch the same tables at once.</li>
<li><b>Scope the write.</b> Partition by entity (dealer, batch_id) and delete or merge only that scope, ideally with <code>MERGE</code> or a <code>replaceWhere</code>-style partition overwrite.</li>
<li><b>Transformer pools</b> to cap how many tasks of one kind run in parallel.</li>
</ol>`,
    tip: 'Say "one writer per table per batch" early; it shows you think about design, not just fixing errors.'
  },
  't16-14': {
    s: 'First prove the new data actually landed: check the upload task log, the LSU file row counts and the batch time. Then check the GraphCube side: the right version, the right time buckets, whether a post-load procedure or plan refresh still has to run, and whether the UI is cached or filtered.',
    a: `<ol>
<li><b>Did the right file go in?</b> Check the LSU output folder and row counts for this batch_id, and the upload task log (rows accepted vs rejected). A successful task can still upload zero rows.</li>
<li><b>Was it the right run?</b> Compare the upload timestamp with the time the planner looked. A rerun of an older run, or the wrong orchestrator, can push stale files.</li>
<li><b>Query GraphCube directly.</b> Run an IBPL select for one item and location in the Debugging workspace. If the number is new there, the issue is in the UI or the calculations, not the load.</li>
<li><b>Version and time.</b> Was the data loaded into the version the planner is viewing? Did time rollover run, so the planner is looking at the right current week?</li>
<li><b>Downstream calculations.</b> Many screens show derived measures. If the post-load procedures failed or were skipped, raw measures are new but the derived ones are old.</li>
<li><b>Net change logic.</b> If the comparison copy was refreshed wrongly, changed rows may not have been sent.</li>
<li><b>UI side.</b> Filters, saved views or a cached widget. Ask the planner to refresh and share the exact view (general knowledge, verify on your tenant).</li>
</ol>`,
    tip: 'Split the problem: "Is the number wrong in GraphCube, or only on the screen?" One IBPL query answers that.'
  },
  't16-15': {
    s: 'Set the data node\'s delimiter and options to match, or read the file in PySpark with explicit options such as sep, encoding and quote. Then validate the column count, so a format change fails loudly instead of loading garbage.',
    a: `<ul>
<li><b>Data node settings:</b> a flat-file node has a Delimiter (blank means comma) and Exclude Header. Change them to match the new format.</li>
<li><b>PySpark read with explicit options</b> when you need more control:</li>
</ul>
<pre>df = (spark.read
      .option("header", True)
      .option("sep", "|")
      .option("encoding", "ISO-8859-1")
      .option("quote", '"')
      .option("multiLine", True)
      .csv(path))</pre>
<ul>
<li><b>Fail loudly:</b> check that the column count and header names match the agreed layout. A wrong delimiter usually gives one giant column, and the mandatory checks then reject every row.</li>
<li><b>Encoding:</b> wrong encoding shows as garbled characters in names. Agree UTF-8 with the source team where possible.</li>
<li><b>Agree a contract:</b> document delimiter, encoding, header, date format and decimal separator with the customer, so changes are announced, not discovered.</li>
</ul>`,
    tip: 'Mention a file contract with the source team; prevention beats detection.'
  },
  't16-16': {
    s: 'Treat it as a new vertical slice: agree the source and layout, add the IN, ODM and LSU tables and pipelines (through the EKG Configurator if the project uses it), connect them to the right batch gate with events, add error and threshold checks, then test in the lower tenant and promote with a package.',
    a: `<ol>
<li><b>Requirements:</b> source table or file, grain, keys, frequency, the target measure group and dimensions, and any rules.</li>
<li><b>Model:</b> confirm with the functional team that the measure group and dimension members exist in GraphCube.</li>
<li><b>Source pull:</b> add the query to the pull list (or a new data node) so it lands in the IN folder.</li>
<li><b>Layers:</b>
  <ul>
  <li>IN table with field list, mandatory, data type and duplicate checks</li>
  <li>ODM table with business rules and master data checks</li>
  <li>LSU pipelines: dimension members first, then the fact</li>
  </ul>
  If the project uses the EKG Configurator, define them there and regenerate with Incremental Create. Do not hand-edit generated pipelines unless they are marked Is High Code.</li>
<li><b>Wire into the batch:</b> event triggers after the right gate (for example after the IN start gate, before the post-load procedures). Add it to any "All upstream" dependency lists and the failure-mail trigger list.</li>
<li><b>Controls:</b> error threshold, reconciliation counts, archive folder.</li>
<li><b>Test</b> in the lower tenant with real-sized data, then package with Upsert into the target tenant, fix unresolved entities, publish, and watch the first run.</li>
</ol>`,
    tip: 'Mention updating the failure notifications and "All" dependencies; that is what people forget.'
  },
  't16-17': {
    s: 'Usually it is environment differences: missing secrets or unresolved entities, parameters still pointing at dev, a missing data store or folder, a different Python environment or library version, different Spark sizing, or schedules and triggers that were not republished.',
    a: `<table>
<tr><th>Cause</th><th>How it shows</th><th>Fix</th></tr>
<tr><td>Unresolved entities (passwords, keys)</td><td>Authentication errors</td><td>Resolve them after import</td></tr>
<tr><td>Parameters still hold dev values</td><td>Wrong database, schema, URL or mail list</td><td>Re-point the runtime param sets</td></tr>
<tr><td>Workspace (o9userlv) values not migrated</td><td>Missing timeouts or email settings</td><td>Set them by hand in the target</td></tr>
<tr><td>Different Conda environment or library version</td><td>ImportError, function signature errors</td><td>Align environments, check Spark python path</td></tr>
<tr><td>Missing GraphCube model elements</td><td>Upload rejects rows or columns</td><td>Deploy the model change (Config 2.0) first</td></tr>
<tr><td>Data or folders missing</td><td>File not found, transfer polling</td><td>Create folders, seed tables</td></tr>
<tr><td>Not republished</td><td>Old DAG runs</td><td>Publish the orchestrator</td></tr>
<tr><td>Stale or duplicate schedules</td><td>Trigger errors, FTB failures</td><td>Clean schedules via the API</td></tr>
</table>
<p>Prevent it with a migration checklist, a parameter mapping sheet per tenant, and a smoke-test run straight after import.</p>`,
    tip: 'Say you keep a per-tenant parameter sheet; it signals experience with real promotions.'
  },
  't16-18': {
    s: 'Spark sizing, wide shuffles and single-file writes break first, then GraphCube upload times and the batch window. Prepare by moving to incremental loads, partitioning, right-sizing Spark param sets, avoiding collect and toPandas, parallelising independent steps and measuring each stage.',
    a: `<p><b>What breaks first</b></p>
<ul>
<li><b>Spark memory:</b> executors run out of memory on joins, distinct and window functions, and jobs get stuck in "starting" when the cluster is short of nodes.</li>
<li><b>Driver-side code:</b> <code>collect()</code>, <code>toPandas()</code> and Python loops over rows.</li>
<li><b>Full reloads:</b> reprocessing everything every run no longer fits the batch window.</li>
<li><b>GraphCube uploads and procedures</b> take longer. Upload timeouts appear.</li>
<li><b>Small or huge files:</b> thousands of tiny files, or one giant file from <code>coalesce(1)</code>.</li>
</ul>
<p><b>How to prepare</b></p>
<ol>
<li>Switch heavy interfaces to <b>incremental / net change</b>, or scope by entity (dealer, region).</li>
<li><b>Size Spark per job</b> with small, medium, large and extra-large param sets, and enable dynamic allocation.</li>
<li>Partition big Delta tables on common filters and keep file sizes sensible (records per file).</li>
<li>Use broadcast joins for small lookups, and filter early.</li>
<li>Run independent pipelines in parallel. Split heavy procedures into sets with an iterator.</li>
<li>Raise API timeouts for uploads where needed, and track runtime per pipeline in a stats table so you see the trend before it fails.</li>
</ol>`,
    tip: 'Mention that you would measure first: a runtime-per-pipeline table shows where the time goes.'
  },
  't16-19': {
    s: 'Test in a lower tenant with production-like data: unit-test the transformation logic on a sample, run the changed pipeline alone, then run the full batch path, and compare counts and key values against the old output before promoting with a package.',
    a: `<ol>
<li><b>Logic test:</b> run the PySpark or SQL on a small sample (a test pipeline that writes to your own folder) and check edge cases: nulls, duplicates, bad dates, new codes.</li>
<li><b>Component test:</b> execute just the changed pipeline in the test tenant and check its Delta output, error table and row counts.</li>
<li><b>End-to-end test:</b> run the batch path (IN → ODM → LSU → GraphCube) and confirm the measures in GraphCube with an IBPL query.</li>
<li><b>Regression check:</b> compare before and after: row counts per table, key totals, and a sample of keys. Unchanged interfaces should match exactly.</li>
<li><b>Negative test:</b> feed a bad file and check that validations, thresholds and failure mails work.</li>
<li><b>Business sign-off:</b> a planner checks a few known items in the UI.</li>
<li><b>Promote</b> with a package, then smoke-test in the target.</li>
</ol>
<p>Never test by editing production pipelines directly, and never point test outputs at production folders or tables.</p>`,
    tip: 'Mention negative testing (bad data on purpose); many candidates only test the happy path.'
  },
  't16-20': {
    s: 'Int3 is batch- and event-driven, not a streaming engine, so true real time is not its strength. For near real time I would use small, frequent incremental runs (for example every 10 to 30 minutes) scoped to changed keys, or API-based loads for small volumes, and agree the latency the business really needs.',
    a: `<ul>
<li><b>Clarify the need:</b> "real time" often means "within the hour". Ask what decision needs the data and how fresh it must be.</li>
<li><b>Micro-batches:</b> a timer every N minutes, a signal or change check, and a load of only the changed keys. Our intra-day design (every few hours, dealers that changed only) is the same pattern at a slower rate.</li>
<li><b>Keep each run small:</b> net change, scoped deletes, small Spark size, no full tenant backup per run.</li>
<li><b>Event triggers</b> from upstream pipelines, or an external system calling the Int3 execute API when its data is ready (general knowledge, verify on your tenant).</li>
<li><b>Limits:</b> each run has overhead (DAG start, Spark start, GraphCube upload, procedures), and concurrency with the main batch must be controlled. Below a few minutes of latency you need a different architecture, such as streaming into a staging store with o9 picking up from there.</li>
</ul>`,
    tip: 'Push back politely with "what latency do you actually need?" before designing anything.'
  },
  't16-21': {
    s: 'Check the trigger itself: is the pipeline published, is the schedule what you think (UTC), is it event-based and did all upstream events arrive inside the window, is the pipeline or its upstream skipped, and is there a stale schedule. Monitor Logs and Scheduling Info show which of these it is.',
    a: `<ol>
<li><b>Published?</b> An unpublished or changed-but-not-republished pipeline does not run on schedule.</li>
<li><b>Timer:</b> cron is in UTC. A wrong offset makes it run at a different local time, so check whether it ran at another hour.</li>
<li><b>Event trigger:</b> did the upstream pipeline actually succeed? With "All" dependencies, did every upstream event arrive within the event window? A late rerun can miss the window.</li>
<li><b>Skip settings:</b> the pipeline or its upstream may be marked Skip Pipeline.</li>
<li><b>Gate logic:</b> polling or conditional pipelines may have decided not to start it (for example another batch was running). Check their task logs.</li>
<li><b>Stale schedules:</b> after migration, duplicate or orphaned schedule records can break triggers. List schedules via the API and clean up.</li>
<li><b>Platform:</b> if all of that looks right, check Reprovision status, then raise a support ticket.</li>
</ol>
<p>Fix the cause, then Execute the pipeline by hand so the business does not wait.</p>`,
    tip: 'Start with "did it not start, or did it start and do nothing?"; the logs tell you in seconds.'
  },
  't16-22': {
    s: 'A small controller pipeline on a timer lists recent failures, decides which are safe to retry (only idempotent pipelines, limited attempts, not already rerun, batch still active), calls the rerun API, and emails what it did. Idempotent design (overwrite or scoped delete-insert per batch) is what makes retries safe.',
    a: `<p><b>Design</b></p>
<ol>
<li><b>Allow-list:</b> a parameter lists the pipelines that may be retried automatically, plus a deny-list for ones that must never be (uploads without net-change protection, outbound sends).</li>
<li><b>Controller pipeline</b> on a timer (for example every 10 minutes): finds failed runs in the active batch.</li>
<li><b>Guards:</b>
  <ul>
  <li>retry only if the batch is still active</li>
  <li>maximum attempts per pipeline per batch</li>
  <li>skip if a run is already in progress or was already retried</li>
  <li>skip transient-only cases if the error is clearly a code or data error</li>
  </ul></li>
<li><b>Action:</b> call the rerun-latest-run API so it restarts from the failed step with the same parameters (same batch_id).</li>
<li><b>Record and notify:</b> write what was retried and skipped, and send mails for "retried", "skipped as already triggered" and "skipped as not needed".</li>
</ol>
<p><b>No duplicates:</b> make each step idempotent: overwrite per batch, delete-then-insert by key scope, merge on keys, and net change against a last-run copy that is refreshed only after success. Outbound sends need a processed flag so a retry does not resend.</p>`,
    tip: 'Say "retries are only safe if the step is idempotent"; that is the key insight interviewers look for.'
  },
  't16-23': {
    s: 'Download from GraphCube with an IBPL query (an LSD-style step), shape it in PySpark, and push it to the customer\'s SFTP, bucket or database. Track what was sent with a batch_id, an outbound log table and a processed flag, so you can prove what went out and avoid resending.',
    a: `<ol>
<li><b>Extract:</b> a GraphCube data node with an IBPL query pushes the data into a Data Lake folder.</li>
<li><b>Shape:</b> PySpark maps o9 codes back to customer codes, formats dates and numbers, and applies the agreed file layout and naming (for example including the date and batch_id).</li>
<li><b>Deliver:</b> write to the customer\'s SFTP or cloud bucket with a Pull or Push connector, or write to their database (for example Snowflake through the Spark connector).</li>
<li><b>Track:</b>
  <ul>
  <li>log batch_id, file name, row count and time sent in an outbound log table</li>
  <li>set a <b>processed flag</b> on the records or the outbound staging table after a successful send</li>
  <li>keep a copy in an archive folder</li>
  </ul></li>
<li><b>Confirm:</b> if the customer returns an acknowledgement, record it. Alert if none arrives.</li>
</ol>
<p>The processed flag plus the log make a rerun safe: already-sent rows are not sent again, and you can always answer "what did we send on Tuesday?".</p>`,
    tip: 'Mention reconciliation with the receiving team; outbound issues are usually "you sent it" vs "we never got it".'
  },
  't16-24': {
    s: 'Capture every rejected row with the reason, field and value in an error table, turn it into a readable error file or report per source and batch, deliver it to the business automatically (SFTP error folder, email summary, dashboard), and classify errors so owners know what to fix.',
    a: `<ol>
<li><b>Capture:</b> every validation writes the record id, table, field, value, rule, severity and batch_id to error tables (for example IN_Error_Info and ODM_Error_Info).</li>
<li><b>Severity:</b> warnings (loaded but flagged) vs errors (not loaded). Keep the rule names readable: "Mandatory field PART_NUMBER missing", not "ERR_017".</li>
<li><b>Join back to the source row</b> so the report shows the full record the business recognises.</li>
<li><b>Deliver:</b>
  <ul>
  <li>error CSVs per entity in an SFTP error folder, organised by date / batch_id / entity</li>
  <li>a summary email with counts per interface and rule</li>
  <li>a dashboard or Batch Analytics page showing trends</li>
  </ul></li>
<li><b>Ownership:</b> map each interface to a business owner and send them their errors only.</li>
<li><b>Thresholds:</b> stop the batch only when errors exceed an agreed percentage; otherwise load the good rows and report the rest.</li>
<li><b>Close the loop:</b> track whether the same errors repeat week after week, and escalate.</li>
</ol>`,
    tip: 'Frame it as "the business owns data quality, we make it visible"; it shows maturity.'
  },
  't18-01': {
    s: 'I worked on the o9 integration for a global heavy-equipment manufacturer\'s aftermarket parts business. We loaded dealer, parts, inventory, open order, demand and forecast data from Snowflake into o9 through Int 3.0 and the EKG framework, with a weekly full batch, an intra-day batch every four hours and outbound feeds back to the business.',
    a: `<p><b>Ready-to-say script (about 2 minutes). Personalise the [brackets].</b></p>
<p>"In my last project I worked as [my role] on the o9 integration for a global heavy-equipment manufacturer\'s aftermarket parts business. The planning solution helps them plan parts supply and inventory across their dealer network, so it needs a lot of data: parts and supersessions, dealers and locations, equipment, dealer inventory and forecasts, open purchase orders, customer demand, BOMs and KPIs.</p>
<p>The source was Snowflake. The weekly batch pulled 24 views with PySpark, using the Spark Snowflake connector with key-pair authentication, into the o9 Data Lake. From there we used the EKG framework: an IN layer for validation, an ODM layer for business rules, and an LSU layer that shapes the data into GraphCube dimensions and measure groups, with LSD downloads used for comparisons and outbound files.</p>
<p>We ran three main batches. A weekly full batch on Saturday that deactivates the tenant, takes a backup, loads everything and runs the planning procedures. An intra-day batch every four hours that loads inventory and open orders only for dealers whose data changed. And twice-daily outbound feeds. A polling design with a batch status table made sure batches never overlapped, and every batch had freshness checks, error thresholds, archiving and summary and failure emails.</p>
<p>The solution was large, around 80 pipeline groups and over 1,200 pipelines. My work was [what you owned: monitoring and fixing batch failures, building and changing pipelines, PySpark logic, performance tuning, migrations between tenants]. A highlight was [one achievement]."</p>`,
    tip: 'Practise this out loud until it fits in two minutes; personalise the role and the highlight, and stop there and let them ask.'
  },
  't18-02': {
    s: 'Snowflake views are pulled by PySpark into the Data Lake, validated in IN, transformed in ODM, shaped in LSU and pushed into GraphCube, where planning procedures run. LSD downloads from GraphCube feed comparisons and outbound files. Timers, polling and events orchestrate the batches, with status, error and batch-statistics tables around it.',
    a: `<pre>Snowflake views
   |  PySpark + Spark Snowflake connector (key-pair auth), one iterator run per view
   v
Data Lake: IN folder (parquet)
   |  IN pipelines: column alignment, datatype and format checks (light: few mandatory fields)
   v
IN Delta tables  -- rejected rows --&gt; IN_Error_Info
   |  ODM pipelines: mandatory keys, master data, duplicates, business rules,
   |                 derived tables, dealer-scoped reloads
   v
ODM Delta tables -- rejected rows --&gt; ODM_Error_Info
   |  LSU pipelines: dimension members first, then facts; net change + deletions
   v
GraphCube (push upload) --&gt; post-load planning procedures (parallel sets)
   |
   +-- LSD downloads --&gt; net-change comparison, checks, outbound files --&gt; customer</pre>
<p><b>Around it:</b></p>
<ul>
<li><b>Orchestration:</b> timers start polling pipelines, polling checks a global batch status table, then the batch starts. Steps chain with success events and API calls, grouped by gate pipelines.</li>
<li><b>Control tables:</b> batch status and history, BatchDetailsNew (row counts and timings), error tables, freshness signal history.</li>
<li><b>Operations:</b> full tenant backup, tenant inactive and active, archive per batch_id, summary and failure emails, reconciliation.</li>
</ul>`,
    tip: 'Draw it as you talk if there is a whiteboard; five boxes and arrows beat five minutes of words.'
  },
  't18-03': {
    s: 'Personalise this: I was [my role]. Day to day I [monitored the weekly and intra-day batches, fixed failures, built and changed pipelines and PySpark logic, tuned performance, supported migrations and worked with planners on data issues].',
    a: `<p><b>Template. Keep only what you actually did, and be specific.</b></p>
<ul>
<li><b>Run and support:</b> watched the weekly and intra-day batches in Monitor Logs, triaged failure emails, reran from the failed step, cleared stuck runs, made sure the tenant came back active.</li>
<li><b>Build and change:</b> added or changed interfaces across IN, ODM and LSU, wrote PySpark and Spark SQL logic, changed Snowflake queries and parameters.</li>
<li><b>Data quality:</b> investigated rejected rows in the error tables, tuned validations and thresholds, explained issues to the source team.</li>
<li><b>Performance:</b> sized Spark for heavy jobs, split work into parallel sets, removed unnecessary full reloads.</li>
<li><b>Release:</b> moved changes from the test tenant to the batch tenant with packages, fixed unresolved entities and parameters.</li>
<li><b>Communication:</b> daily updates to the planning team, root-cause notes after incidents.</li>
</ul>
<p>Add one or two numbers if you can: [batches supported per week], [incidents resolved], [runtime saved].</p>`,
    tip: 'Personalise: interviewers probe what you personally did, so say "I", not "we", for your own work.'
  },
  't18-04': {
    s: 'The business plans aftermarket parts supply and inventory across a large dealer network. They need accurate, fresh dealer inventory, open orders, demand and forecasts in o9 so planners can see risks, shortages and exceptions and act on them, weekly for the full plan and several times a day for inventory and orders.',
    a: `<ul>
<li><b>The business:</b> a global heavy-equipment manufacturer\'s aftermarket parts business, supplying parts to dealers who serve equipment owners.</li>
<li><b>The planning need:</b>
  <ul>
  <li>forecast parts demand from dealer and customer data</li>
  <li>see dealer inventory and open purchase orders against that demand</li>
  <li>explode BOMs for component and rebuild planning</li>
  <li>flag supply risks, exceptions and priorities so planners act on the right parts first</li>
  <li>track KPIs such as fill rate and on-time delivery</li>
  </ul></li>
<li><b>Why integration matters:</b> the plan is only as good as the data. Stale inventory or missing dealers give wrong risk signals, so the integration had to be reliable, validated and fast enough for intra-day updates.</li>
<li><b>Outputs:</b> planning results and reports also flowed back out to the business and partners.</li>
</ul>`,
    tip: 'Linking the data to a business decision ("planners act on shortages") makes you sound like a consultant, not just a developer.'
  },
  't18-05': {
    s: 'The main source was the customer\'s Snowflake data platform, read through views. We also used SFTP and cloud storage for some files, and wrote outbound data back to Snowflake and to files for partners.',
    a: `<ul>
<li><b>Snowflake (main source):</b> around 30 views covering parts, dealers and locations, sales domain and customers, equipment, dealer inventory and forecasts, open purchase orders, customer demand, dealer and generic BOMs, supersessions, transit times and several KPIs.</li>
<li><b>How it arrived:</b> PySpark with the Spark Snowflake connector, key-pair authentication (encrypted private key held as a protected parameter), a session set to a fixed timezone and timestamp format, one iterator run per view, written as parquet into the IN folder.</li>
<li><b>Freshness signal:</b> a signal view in Snowflake told us when each feed was last refreshed, so we could flag feeds that were not updated since the last batch.</li>
<li><b>Dealer-level changes:</b> for the intra-day batch, the signal told us which dealers had new inventory or open order data, and the queries were filtered to those dealers.</li>
<li><b>Outbound:</b> files to SFTP or folders for B2B partners, and data written back to Snowflake, with processed flags to avoid resending.</li>
</ul>`,
    tip: 'Mention why views and a freshness signal matter: you only load what is ready, and you know when it is not.'
  },
  't18-06': {
    s: 'A weekly full batch early Saturday, an intra-day batch every four hours for dealer inventory and open orders, outbound feeds twice a day, and a monthly flag that adds the month-start process to the next run. The cadence follows how often each kind of data changes and how fresh planners need it.',
    a: `<table>
<tr><th>Batch</th><th>When (UTC)</th><th>What</th></tr>
<tr><td>Weekly</td><td>Saturday early morning</td><td>Full load of all interfaces, tenant inactive + backup, rollovers, all LSU loads, full planning procedures, reports, archive</td></tr>
<tr><td>Intra-day</td><td>Every 4 hours</td><td>Only dealers with new inventory or open orders: delete and reload those dealers, net-change upload, procedures for that subset</td></tr>
<tr><td>Outbound / B2B</td><td>Twice a day</td><td>Extract from GraphCube, build files, deliver, mark processed</td></tr>
<tr><td>Monthly flag</td><td>1st of month</td><td>Sets a flag so the next run also performs the month-start process</td></tr>
</table>
<p><b>Why:</b> master data and forecasts change weekly, so the heavy full run is placed at the weekend when planners are not working. Inventory and orders change constantly, so they get a light, frequent run. Month-end needs extra steps once a month only.</p>`,
    tip: 'Explain the "why" behind each cadence; it shows you understand the business, not just the schedule.'
  },
  't18-07': {
    s: 'It was large: around 80 pipeline groups, about 1,250 pipelines and close to 1,600 transformers, over a hundred parameter sets and several data stores. It was organised by layer (IN, ODM, LSU, LSD), by batch (weekly, intra-day, monthly, outbound) and by function (polling, flow control, procedures, error checks, utilities).',
    a: `<ul>
<li><b>Scale:</b> ~80 pipeline groups, ~1,250 pipelines, ~1,580 transformers (roughly a third PySpark, a third Python control steps, the rest IBPL procedures, conditionals, API calls, emails, uploads, backups and archives), ~100 runtime parameter sets, ~750 data nodes.</li>
<li><b>Organisation:</b>
  <ul>
  <li><b>Layer groups:</b> IN, ODM, LSU and LSD, mostly generated by the EKG framework.</li>
  <li><b>Batch groups:</b> weekly process, intra-day process, monthly process, outbound, B2B.</li>
  <li><b>Control groups:</b> polling and scheduling, flow-control gates, procedure start/end sets, custom error thresholds, error reports, reconciliation, utilities and maintenance.</li>
  </ul></li>
<li><b>Naming conventions</b> carried the layer and purpose in the name (for example In_, ODM_, LSU_ prefixes), which made a large workspace navigable.</li>
<li><b>Logic location:</b> much of the behaviour lived in parameter sets and shared Python libraries, not only in the pipelines.</li>
</ul>`,
    tip: 'Quote the scale numbers confidently; they make the project real and show you navigated a big workspace.'
  },
  't18-08': {
    s: 'Dealer inventory and open purchase orders were the most critical because they drive supply risk and run several times a day. Parts master and dealer master were critical because every fact depends on them. Customer demand, forecasts and BOMs drove the weekly plan.',
    a: `<table>
<tr><th>Interface</th><th>Why it mattered</th></tr>
<tr><td>Dealer inventory and forecast</td><td>Core of supply risk; refreshed intra-day per dealer; largest fact</td></tr>
<tr><td>Dealer open purchase orders</td><td>Shows supply in transit; intra-day per dealer</td></tr>
<tr><td>Parts master</td><td>Every fact references parts; feeds many dimension loads</td></tr>
<tr><td>Dealer / location and sales domain</td><td>Defines who and where; master data checks depend on it</td></tr>
<tr><td>Customer demand</td><td>History bucketed into periods for forecasting</td></tr>
<tr><td>Dealer and customer component forecasts</td><td>Forward-looking demand over a rolling 24-25 month window</td></tr>
<tr><td>Dealer and generic BOMs, supersessions</td><td>Component explosion and part replacement chains</td></tr>
<tr><td>KPIs (fill rate, on-time delivery etc.)</td><td>Performance reporting for planners</td></tr>
</table>
<p>Dimensions had to load before the facts, so a failure in a master feed blocked many downstream loads.</p>`,
    tip: 'Pick one interface and be ready to go deep on it from source query to GraphCube measure.'
  },
  't18-09': {
    s: 'The layers separate concerns: IN catches bad data early and reports it, ODM holds clean business data independent of the planning model, and LSU shapes it for GraphCube. That makes errors traceable, logic reusable, reruns possible from any layer, and much of the code generated and standardised.',
    a: `<ul>
<li><b>Data quality at the door:</b> every row is validated (IN checks structure, types and formats; ODM enforces mandatory keys, master data and duplicates) and the reason for each rejection is recorded. Bad rows never reach the plan, and the business gets an error report.</li>
<li><b>Decoupling:</b> ODM is a clean business model. If the GraphCube model changes, only LSU changes. If a source changes, only IN and ODM change.</li>
<li><b>Reuse:</b> one ODM table feeds many LSU outputs (for example parts members needed by several facts).</li>
<li><b>Restartability:</b> each layer persists as Delta tables, so after a failure you rerun from that layer instead of pulling from the source again.</li>
<li><b>Auditability:</b> batch_id, error tables and row counts per step answer "what did we load, when, and what did we reject?".</li>
<li><b>Standardisation:</b> the EKG framework generates the pipelines and validation code, so hundreds of pipelines follow one pattern, with user exits for custom logic.</li>
<li><b>Net change:</b> LSU can compare with what was last loaded and send only differences.</li>
</ul>
<p>The cost is more steps and storage, which is worth it at this scale.</p>`,
    tip: 'Mention the trade-off (more steps) after the benefits; balanced answers sound senior.'
  },
  't18-10': {
    s: 'The biggest challenges were keeping a 1,000-plus pipeline batch inside its window, preventing the weekly and intra-day batches from colliding, loading only changed dealers safely, handling source data that was late or not refreshed, and recovering cleanly from mid-batch failures.',
    a: `<ol>
<li><b>Batch window:</b> the weekly run had hundreds of steps plus heavy planning procedures. We parallelised independent loads, ran procedures in dealer sets, sized Spark per job and used net change.</li>
<li><b>Concurrency:</b> an intra-day run every four hours could hit the weekly run. Solved with polling against a global batch status table: wait, retry, or abort with an email.</li>
<li><b>Incremental correctness:</b> reloading only changed dealers needed a scoped delete-then-insert and careful net-change logic, otherwise duplicates or stale rows appeared.</li>
<li><b>Source readiness:</b> feeds were not always refreshed on time, so a freshness check compared each feed\'s ready time with the last batch and reported stale feeds.</li>
<li><b>Recovery:</b> failures left the tenant inactive and the status flag set. We used reruns from the failed step, runbooks, and an auto-retrigger design for safe retries.</li>
<li><b>Shared libraries:</b> validation code came from shared libraries in the Python environment, so environment mismatches between tenants had to be managed.</li>
</ol>
<p>Personalise: pick one you personally solved and tell it as a STAR story.</p>`,
    tip: 'Have one challenge ready as a full STAR story with a result; personalise it with your own numbers.'
  },
  't18-11': {
    s: 'I would reduce duplication and test or copy pipelines, move more logic into the configurator or shared code instead of one-off copies, add a proper runtime and data-quality dashboard, make retries automatic but safe, and keep the workspace under stricter naming and change control.',
    a: `<ul>
<li><b>Clean-up:</b> remove the many copy and test pipelines from production workspaces. They confuse support and risk being triggered.</li>
<li><b>Less hard-coding:</b> some queries and lists lived inside Python code. I would keep them in parameter sets or control tables, so changes do not need code edits.</li>
<li><b>Observability:</b> one dashboard of runtime per pipeline, rows in and out, rejects and freshness per batch, with trends.</li>
<li><b>Safer automation:</b> finish and wire in auto-retrigger for idempotent steps only, with clear limits and notifications.</li>
<li><b>Change control:</b> regular workspace backups, a release log, and promotion only through packages with a checklist.</li>
<li><b>Status reset tooling:</b> a documented, safe way to reset batch status after a failure, instead of manual table edits.</li>
<li><b>Testing:</b> a small regression data set and automated count comparisons before each release.</li>
</ul>`,
    tip: 'Criticise the design constructively and never blame people; frame each point as "what I would add".'
  },
  't18-12': {
    s: 'With the planning team I translated their issue ("a part looks wrong") into data checks and explained the cause in business terms. With the source-system team I shared exact rejected rows, freshness results and counts, agreed fixes and deadlines, and confirmed after the next batch.',
    a: `<ul>
<li><b>Planning (functional) team:</b>
  <ul>
  <li>Reproduce the issue on one item and one dealer, then trace it back: GraphCube → LSU → ODM → IN → source.</li>
  <li>Explain the cause without jargon: "the dealer\'s file came in late, so the 10 AM run did not include it".</li>
  <li>Agree changes to rules and thresholds with them, since they own the business meaning.</li>
  </ul></li>
<li><b>Source-system (data platform) team:</b>
  <ul>
  <li>Share evidence: error table extracts, feeds flagged as not refreshed, row counts by batch.</li>
  <li>Agree a contract: views, columns, refresh times, and notice before changes.</li>
  </ul></li>
<li><b>o9 / platform support:</b> raise tickets for cluster or platform issues with the job names and logs attached.</li>
<li><b>Rhythm:</b> batch status updates, an incident note after each failure, and a weekly review of recurring data issues.</li>
</ul>
<p>Personalise with one real example of a cross-team fix.</p>`,
    tip: 'Personalise with one real cross-team example; interviewers want proof you can talk to business users.'
  }
});
