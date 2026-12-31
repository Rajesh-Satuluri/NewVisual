window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ================= t12: Batch Orchestration Design ================= */
  't12-01': {
    s: 'I break the weekly batch into stages chained by success events: pre-checks and a tenant backup, pull and validate sources, transform, load dimensions then facts, run post-load calculations, then archive, reactivate the tenant and send a summary.',
    a: `<p>A weekly batch is a chain of pipelines, each started by the success event of the one before it, or by an API call. A typical design:</p>
<ol>
<li><b>Start and guard:</b> a timer (cron, UTC) starts a polling pipeline. It checks that no other batch is running, generates a <code>batch_id</code> and marks the batch as running in a status table.</li>
<li><b>Protect the tenant:</b> SetTenantInactive, wait 30–60 seconds, take a Full Tenant Backup.</li>
<li><b>Freshness check:</b> confirm that each source was refreshed since the last batch, and warn or stop if not.</li>
<li><b>Ingest:</b> pull every source into the Data Lake (iterator, in parallel), then IN validation.</li>
<li><b>Transform:</b> ODM business rules, then the error threshold check.</li>
<li><b>Load:</b> LSU pure dimensions first, then dimensions grouped by subject area, then facts, pushed to GraphCube.</li>
<li><b>Post-load:</b> procedures and plugins (forecast, supply, KPIs, dashboards), often split into entity sets.</li>
<li><b>Close:</b> reconciliation and error reports, SetTenantActive, archive the files to <code>Archive/&lt;batch_id&gt;</code>, clear the status flag, send the summary email.</li>
</ol>
<p>Failure email pipelines listen for <b>PipelineFailure</b> events on the key steps.</p>`,
    tip: 'Draw the stages on a whiteboard as boxes with arrows. Interviewers like to see that you think in stages and gates, not in individual pipelines.'
  },
  't12-02': {
    s: 'Keep a global batch status table in Delta. Each batch\'s polling step reads it before starting and either waits, aborts or proceeds. The batch sets its own flag at the start and clears it at the end.',
    a: `<p>Int3 doesn't stop two different pipeline chains from running against the same tenant at once, so you build the guard yourself:</p>
<ul>
<li>A <b>global batch status</b> Delta table with one column per batch type (weekly, frequent, ad hoc), plus a history table.</li>
<li>A <b>polling pipeline</b> before each batch runs a <b>CheckStatus</b> step, which reads the flags of the <i>other</i> batches.</li>
<li>A <b>TriggerOrWaitOrAbort</b> step: if the tenant is free, it calls the execute API to start the batch. If it's busy, it sleeps and calls CheckStatus again, up to a maximum number of attempts. After that it aborts and emails the team.</li>
<li>The batch's <b>init step</b> sets its own flag to "running". Its <b>end step</b> resets it.</li>
</ul>
<p>The weak point is a batch that fails halfway: its flag stays "running" and blocks the batches after it. You need a documented reset procedure, and alerts for aborted polls.</p>`,
    tip: 'Mention the failure case where a stale flag blocks the next runs. It shows you have supported a real system.'
  },
  't12-03': {
    s: 'Setting the tenant inactive stops planners changing data while the batch loads and recalculates. The Full Tenant Backup gives a restore point if the load corrupts data.',
    a: `<ul>
<li><b>SetTenantInactive:</b> users can't work in the tenant during the load, so they don't see half-loaded data and can't overwrite values the batch is computing.</li>
<li><b>FullTenantBackup (FTB):</b> a full snapshot of the configuration and data, so you can roll back if a bad file or bug corrupts the plan.</li>
<li><b>SetTenantActive</b> at the end, followed by an optional second backup of the good state.</li>
</ul>
<p>Lessons from the FAQ:</p>
<ul>
<li>Add a <b>30–60 second delay</b> between SetTenantInactive and FTB, or the backup can fail with 403 or partially complete.</li>
<li>The ETL user needs the <b>UserManagementAdmin</b> role.</li>
<li>Stale schedules or unresolved entities can also make the FTB fail.</li>
<li>If the batch fails before the end, the tenant <b>stays inactive</b>. Make sure the failure runbook includes reactivating it.</li>
</ul>`,
    tip: 'Quote the 30–60 second delay. It is a specific, practical detail that shows hands-on experience.'
  },
  't12-04': {
    s: 'Only process what changed: use a signal table to find which entities, such as dealers, have new data, pull only those, delete and re-insert their rows in ODM, and push only net changes to GraphCube.',
    a: `<p>The frequent batch pattern from a manufacturing aftermarket project:</p>
<ol>
<li><b>Signal check:</b> read a source "data ready" table and keep the dealers whose data-ready timestamp is later than the last batch. If there are none, end the batch early.</li>
<li><b>Filtered pull:</b> build the source query dynamically by adding <code>WHERE dealer_code IN (...)</code>, and save it to a runtime parameter.</li>
<li><b>Entity-level replace in ODM:</b> delete those dealers' rows from the ODM table, then insert the newly validated rows. Other dealers stay as they are.</li>
<li><b>Net change to GraphCube:</b> compare the LSU output with the last LSD download, send new or changed rows, and send deleted keys as null rows.</li>
<li><b>Targeted post-load:</b> run the net-change versions of the procedures for the affected dealers only.</li>
</ol>
<p>The result is that an every-few-hours batch runs in minutes instead of reloading everything.</p>`,
    tip: 'Say "entity-level delete-and-insert plus net change". That phrase sums up the design in one line.'
  },
  't12-05': {
    s: 'A gate is a light pipeline, often an empty Python step, that marks the start or end of a stage. Downstream pipelines trigger on its success event, so a stage can fan out to many pipelines and come back together at one point.',
    a: `<p>Large batches have hundreds of pipelines. Wiring every pipeline to every other one is impossible to maintain, so you add <b>gate (flow-control) pipelines</b>:</p>
<ul>
<li><b>Start gate:</b> for example "IN_Start". All IN pipelines trigger on its success, so they fan out.</li>
<li><b>End gate:</b> an event trigger with dependency type <b>All</b> on every pipeline in the stage, so they come back together. The next stage triggers on this one gate.</li>
<li>In EKG, a <b>Batch Initiator</b> plays the same role: it generates the batch details and the batch_id, and starts the generated pipelines.</li>
</ul>
<p>Benefits:</p>
<ul>
<li>The batch can be read as stages.</li>
<li>Adding a pipeline only means wiring it to two gates.</li>
<li>You can restart a stage by executing its gate.</li>
</ul>
<p>Watch out for the "All" event window (360 minutes by default). If one upstream pipeline is rerun much later, the end gate may never fire.</p>`,
    tip: 'Compare gates to sequence containers in SSIS. That makes the idea easy to follow.'
  },
  't12-06': {
    s: 'Use an iterator parameter, or split the entities into a fixed number of sets and run one parallel run per set, so you get parallelism without overloading the cluster or GraphCube.',
    a: `<ul>
<li><b>Iterator parameter:</b> a list of dicts or values. Int3 creates <b>one DAG run per item</b>, for example one Snowflake pull per source view. It's ideal for independent work.</li>
<li><b>Sets or arrays:</b> for GraphCube procedures, running per dealer is too fine-grained and running everything at once is too heavy. Split the dealers into, say, 5 sets in a runtime parameter, and run each procedure once per set, sequentially or in parallel.</li>
<li>A <b>Python step</b> computes the sets at runtime and saves them with <code>RunTimeParamSet.updateparam(..., True)</code>.</li>
<li>Use <b>Transformer Pools</b> to cap concurrency so Spark and GraphCube aren't overwhelmed.</li>
</ul>
<p>Things to watch:</p>
<ul>
<li>Failure handling per item: the failed iteration has to be rerunnable on its own.</li>
<li>Logging the item name in every message.</li>
<li>Uneven set sizes: balance them by data volume, not by count.</li>
</ul>`,
    tip: 'Mention balancing the sets by data volume. It is the detail that separates someone who has run this from someone who has only read about it.'
  },
  't12-07': {
    s: 'Use a flag parameter set by a monthly timer. The regular batch checks the flag with a Conditional step, runs the extra monthly steps only when it is set, then resets it.',
    a: `<p>A pattern that works well:</p>
<ol>
<li>A <b>timer pipeline</b> on the 1st of the month (cron <code>0 0 1 * *</code>, UTC) sets a flag, for example <code>monthly_process_status = 1</code>, in a runtime param set.</li>
<li>The next regular batch (weekly or frequent) reads the flag at the start. A <b>Conditional</b> transformer sends it to the monthly branch (month rollover, monthly procedures, extended date window) or to a skip branch.</li>
<li>After the monthly work succeeds, the flag is reset to 0 with <code>updateparam</code>.</li>
</ol>
<p>Why not just schedule a separate monthly batch?</p>
<ul>
<li>It would collide with the regular batch (concurrency).</li>
<li>The monthly steps usually have to run in a fixed place in the regular flow: after the data pull, before the loads.</li>
</ul>
<p>The flag approach keeps one ordered pipeline chain.</p>`,
    tip: 'Explain why a flag beats a separate schedule: ordering and concurrency.'
  },
  't12-08': {
    s: 'Write reconciliation and error reports, reactivate the tenant, archive the working files under the batch_id, update the batch status and history tables, and email a summary with counts.',
    a: `<ul>
<li><b>Reports:</b> error-detail files per entity (optionally pushed to the customer's SFTP error folder), a reconciliation of source vs Delta vs GraphCube counts, and runtime details per pipeline from BatchDetailsNew.</li>
<li><b>Tenant:</b> SetTenantActive, then an optional closing FTB.</li>
<li><b>Archive:</b> the Archival transformer moves the IN, LSU and LSD working folders and bad records to <code>Archive/&lt;batch_type&gt;/&lt;batch_id&gt;/</code>. The next run starts clean, and you keep an audit trail of exactly what was loaded.</li>
<li><b>Status:</b> clear the running flag in the global status table and append to the history table.</li>
<li><b>Communication:</b> a summary email to the team and business users, with the batch_id, duration, row and error counts, and a link to the reports.</li>
<li><b>Housekeeping:</b> purge history older than N months (for example a monthly DELETE on the history tables) and partition large Delta tables.</li>
</ul>`,
    tip: 'Point out that archiving by batch_id gives you replay and audit: you can always see exactly what each run loaded.'
  },
  't12-09': {
    s: 'Don\'t attach an alert to every pipeline. Use a few failure email pipelines, each listening with "Any" for failures in a group of critical pipelines, plus success and abort emails for the batch as a whole.',
    a: `<ul>
<li><b>Failure listeners:</b> email pipelines whose event trigger is <b>PipelineFailure</b> with dependency type <b>Any</b> over a list of key pipelines. Because the lists get long, split them into 2 or 3 listener pipelines. The email includes the batch_id and the failed pipeline name, which you can get from a Response Variable or parameters.</li>
<li><b>Polling failures:</b> a separate listener for the polling and guard pipelines, so an aborted start is reported too.</li>
<li><b>Abort email:</b> sent when a batch is skipped on purpose (no new data, or a lock timeout).</li>
<li><b>Start and summary emails:</b> the absence of a summary email is itself a signal.</li>
<li>Pipeline <b>Notification Settings</b> (on failure or success) for one-off alerts on the orchestrator.</li>
<li>Keep the <b>mail lists in a param set</b> so different environments can use different recipients.</li>
</ul>
<p>Also: when you add a new critical pipeline, add it to a listener. That's an easy step to forget.</p>`,
    tip: 'Say that a missing success email should also trigger investigation. Silent failures are the worst kind.'
  },
  't12-10': {
    s: 'After the load, ExecuteQuery steps run IBPL procedures and plugins that recalculate the plan: copy or null-out logic, BOM explosion, forecast consensus, supply collaboration, inventory risk, exceptions, KPIs and UI dashboards.',
    a: `<p>Loading data only fills the base measures. The planning logic runs as <b>procedures and plugins inside GraphCube</b>, started by <b>ExecuteQuery</b> transformers. Typical stages in a manufacturing aftermarket project:</p>
<ol>
<li><b>Prepare:</b> null out stale data (old BOMs or associations), copy last-cycle data, time and month rollover.</li>
<li><b>Calculate:</b> BOM explosion, final and consensus forecast, lag forecasts, auto-approval rules.</li>
<li><b>Supply:</b> populate supply collaboration data, then inventory and supply-risk calculations.</li>
<li><b>Exceptions:</b> variance, exception and priority scores, auto-close escalations.</li>
<li><b>Reporting:</b> KPI computation, dashboard refresh, access or picklist measures.</li>
</ol>
<p>They often run per <b>entity set</b> to keep each call a manageable size. The order matters, because each step reads measures written by the step before.</p>`,
    tip: 'Make clear that Int3 orchestrates the procedures but the business logic lives in GraphCube. Interviewers check that you know where each piece belongs.'
  },
  't12-11': {
    s: 'Read a source "signal" or control table that gives a data-ready timestamp per interface, compare it with the last batch time, log the result to a history table, and warn or skip interfaces that are stale.',
    a: `<ol>
<li>At the start of the batch, query the source's signal view (interface and data-ready timestamp).</li>
<li>Join it to a <b>cadence table</b> (which interfaces are expected for this batch and on which day) so you only check what's due.</li>
<li>Read the <b>last batch_id</b> from a control table and parse it to a timestamp (the batch_id has the format <code>yyyyMMdd_HHmmss</code>).</li>
<li>Interfaces with <code>ready_ts &lt;= last_batch_ts</code> are <b>not refreshed</b>. Append the raw, full and not-refreshed rows to a signal history table, tagged with the batch_id.</li>
<li>Decide what to do with stale interfaces, based on business rules:
  <ul>
  <li><b>warn</b>: send an email and continue with the old data;</li>
  <li><b>skip</b> that interface;</li>
  <li><b>abort</b> the batch.</li>
  </ul></li>
</ol>
<p>For a frequent batch, the same check becomes the <b>driver</b>: the list of refreshed dealers decides what gets pulled.</p>`,
    tip: 'Mention that the choice between warn, skip and abort is a business decision you would agree with the client.'
  },
  't12-12': {
    s: 'Capture counts at each step (source pull, IN, ODM valid and rejected, LSU rows uploaded, and GraphCube from an IBPL count or LSD download), store them by batch_id and report the differences.',
    a: `<ul>
<li><b>Source:</b> the row count logged after the pull, or <code>SELECT COUNT(*)</code> on the source view.</li>
<li><b>IN / ODM:</b> BatchDetailsNew has the total, warning and error counts per pipeline. Rejected rows are in the error tables, by batch_id.</li>
<li><b>LSU:</b> the rows written to the upload files, plus the UploadDsv operator's log (rows accepted or rejected by GraphCube).</li>
<li><b>GraphCube:</b> an LSD download or IBPL query of the loaded measures, aggregated at the same grain.</li>
</ul>
<p>Write a reconciliation PySpark step that joins these counts by interface and flags any difference beyond an expected tolerance. Expected differences include rejected rows, dedupe and filters. Output a report file and include a summary in the batch email.</p>
<p>Compare at the <b>same grain</b>. Facts can be aggregated (day to week) or split (one ODM row to several measure groups), so row counts alone can mislead. Compare sums of key measures as well.</p>`,
    tip: 'Mention comparing sums of key measures, not only row counts. Aggregations make count-only reconciliation misleading.'
  },

  /* ================= t13: GraphCube & IBPL Basics ================= */
  't13-01': {
    s: 'Dimensions are the axes of the plan (Item, Location, Time, Version), with hierarchical levels and attributes. Measures are the numbers. A measure group is a set of measures stored at one grain, the intersection of specific dimension levels.',
    a: `<ul>
<li><b>Dimension:</b> master data, for example Item, Location, Time, Customer, Version. Think of it as a table. Each has <b>level attributes</b> (like columns used for grouping and keys, one of them the <b>leaf</b>) arranged into one or more <b>hierarchies</b>, such as Item → Product Line → Category.</li>
<li><b>Attribute property:</b> extra information about a member, used for filtering and reporting but not for aggregation, for example Item Color or Description.</li>
<li><b>Measure:</b> a numeric (or text, date) value such as Forecast Qty or On Hand.</li>
<li><b>Measure group:</b> measures that share the same grain, for example Version × Item × Location × Week. Loading a measure group means supplying rows at that grain.</li>
<li><b>Plan:</b> groups the measure groups of one business process, for example an Inventory Plan.</li>
<li><b>Graph / edge:</b> relationships between members, for example BOM or supersession links (general knowledge, verify on your tenant).</li>
</ul>
<p>Load order matters. Dimension members must exist before facts that refer to them, otherwise the fact rows are rejected.</p>`,
    tip: 'Link this straight to loading: dimension members first, then measure groups at their exact grain.'
  },
  't13-02': {
    s: 'Version holds parallel copies of the plan, such as CurrentWorkingView and saved scenarios. Most measure groups include Version, so a load must say which version it writes to.',
    a: `<ul>
<li>The <b>Version</b> dimension lets planners keep the live plan (often <code>CurrentWorkingView</code>) alongside snapshots or scenarios.</li>
<li><b>Version Name is the default grain of every measure group</b>, so every fact file carries a <code>Version.[Version Name]</code> column, usually fixed to the live version.</li>
<li>A common named set, <code>&amp;CWV</code>, points to the CurrentWorkingView, and queries and rules use it to stay on the live plan.</li>
<li>In Int3 it's common to keep the version name in a parameter, for example a workspace parameter such as <code>{{o9userlv.Versionname}}</code>, so environments and scenarios can differ without code changes.</li>
<li>Downloads (IBPL queries) also filter on a version.</li>
</ul>
<p>Mistakes to avoid: loading to the wrong version, or hard-coding a version name that differs between dev and prod.</p>`,
    tip: 'Mention parameterising the version name. It shows you think about portability between environments.'
  },
  't13-03': {
    s: 'IBPL is o9\'s query and calculation language for the GraphCube. A select crosses dimension levels with *, lists the measures in braces, and can filter with where.',
    a: `<p>IBPL (o9's planning language) reads, writes and calculates measures in the GraphCube. A simple read:</p>
<pre><code>Select ([Version].[Version Name].[CurrentWorkingView]
      * [Item].[Item]
      * [Location].[Location]
      * [Time].[Week]
      * {Measure.[Forecast Qty], Measure.[Actual Qty]})
  where {Measure.[Forecast Qty] &gt; 0};</code></pre>
<ul>
<li>The <b>cross product</b> (*) of dimension levels defines the grain, and the measures go in <code>{ }</code> at the end.</li>
<li><code>where</code> filters at the measure grain; a <code>.filter()</code> after the select filters the aggregated result. See the <b>IBPL Queries</b> topic for more.</li>
<li>A second form puts levels and measures on axes: <code>Select (...) on row, ({Measure.[X]}) on column;</code>. EKG and solution download queries often use it, sometimes with <code>include memberproperties</code> to return attribute properties too.</li>
<li>A <b>member filter</b> such as <code>[Version].[Version Name].[CurrentWorkingView]</code> restricts the version.</li>
<li>In Int3, an IBPL query is used in a <b>GraphCube data node</b> (Optional Type = IBPL Query) to download data, or in an <b>ExecuteQuery</b> transformer to run statements and procedures.</li>
</ul>
<p>In the Debugging workspace you can run a select interactively to check loaded data.</p>`,
    tip: 'Be honest about how much IBPL you know. Say you can read it and write selects and simple procedure calls, and that you check syntax in the Debugging workspace.'
  },
  't13-04': {
    s: 'Create a GraphCube data node with an IBPL query as the source, connect it with a Push connector to a Data Lake node, and the download operator writes the result as a file.',
    a: `<ol>
<li>In the GraphCube pipeline, create a <b>GraphCube data node</b> with Optional Type = <b>IBPL Query</b>, and paste the select statement.</li>
<li>In the Data Lake pipeline, create a <b>flat-file node</b> (directory, file name, CSV or Parquet).</li>
<li>Join them with a <b>data connector</b>. In the tutorial it's a <b>Push</b> from the GraphCube pipeline, which makes the GraphCube pipeline the orchestrator.</li>
<li>Publish and execute the orchestrator. The logs show <b>O9DownloadDsvOperator</b>.</li>
</ol>
<p>In EKG projects these downloads are the <b>LSD</b> layer. They're used for net-change comparisons, validations against what's already in the plan, and outbound files. To make them incremental, build the query dynamically (for example by putting the affected dealers into a placeholder) and save it in a runtime parameter.</p>`,
    tip: 'Name the operator (O9DownloadDsvOperator) and the LSD layer. Specifics make the answer credible.'
  },
  't13-05': {
    s: 'Procedures and plugins are server-side calculation logic in GraphCube (IBPL procedures, Python or R plugins). Int3 runs them with ExecuteQuery transformers, usually after the data load.',
    a: `<p><i>(Partly general knowledge, verify on your tenant.)</i></p>
<ul>
<li><b>Procedures:</b> named sets of IBPL statements, such as copy, null-out, rollover and calculations, defined in the solution configuration.</li>
<li><b>Plugins:</b> heavier logic in Python or R that runs inside the platform, for example forecasting or complex allocation. Deployment settings include a plugin execution mode (Heavy vs Medium).</li>
<li><b>From Int3:</b> an <b>ExecuteQuery</b> transformer runs an IBPL statement that calls the procedure or plugin, optionally with parameters such as the version or an entity list.</li>
<li>Steps run in a strict order, and are often split into entity sets for size. A failure appears as a failed ExecuteQuery task. Check its Task Logs, then debug the procedure in the GraphCube debugging tools.</li>
</ul>
<p>The procedure bodies aren't stored in Int3, so changes go through the Config 2.0 solution, not the pipeline.</p>`,
    tip: 'Clarify that you own the orchestration and parameters, while the functional or model team owns the procedure logic.'
  },
  't13-06': {
    s: 'Load files use GraphCube column names in the form [Dimension].[Level] for keys and the measure or attribute names for values, for example [Item].[Item], [Time].[Week], plus the measure columns.',
    a: `<p>The LSU layer renames ODM columns to the <b>GraphCube naming format</b>, so the upload maps them directly:</p>
<ul>
<li>Dimension keys: <code>[Item].[Item]</code>, <code>[Location].[Location]</code>, <code>[Sales Domain].[Ship To]</code>, <code>[Time].[Day]</code>, <code>[Version].[Version Name]</code>.</li>
<li>Attributes in dimension loads: <code>[Item].[Description]</code>, <code>[Item].[Deletion Indicator]</code>.</li>
<li>Measures in fact loads: the measure names of the target measure group.</li>
</ul>
<p>In PySpark these names contain brackets, dots and spaces, so wrap them in backquotes in Spark SQL, or use <code>col("...")</code> carefully. The node's field list must match what the measure group expects at its grain. Missing keys or members that don't exist lead to rejected rows.</p>`,
    tip: 'Mention that brackets and dots in these column names need quoting in Spark SQL. It is a common bug.'
  },
  't13-07': {
    s: 'Time rollover moves the plan\'s "current" period forward (the current week or month, and the forecast and history windows) so calculations and screens use the right horizon. Batches run it before loading time-based facts.',
    a: `<p><i>(Partly general knowledge, verify on your tenant.)</i></p>
<ul>
<li>Plans are relative to "today": current week, frozen periods, forecast horizon, history window. As time passes these have to <b>roll forward</b>.</li>
<li>Batches run a <b>time rollover</b> step (and a separate <b>month rollover</b> on the first day of the month) before loading facts and running calculations, so data lands in the right relative buckets.</li>
<li>The <b>Time dimension</b> itself must contain the dates, which is what the EKG <b>Time Master utility</b> generates (formats, telescopic settings, then an IBPL check).</li>
<li>Rollover flags or cadence parameters decide whether it runs on a given day.</li>
</ul>
<p>Getting the order wrong (loading before rollover) puts data in last week's buckets.</p>`,
    tip: 'Tie rollover to the order of the batch. That shows you understand why it sits where it does.'
  },
  't13-08': {
    s: 'Null-out clears the existing values of a measure or association before a full reload, so records that disappeared from the source don\'t linger in the plan.',
    a: `<ul>
<li>Loading into GraphCube is usually an <b>upsert</b>: new values overwrite existing ones at the same intersection, but intersections <b>missing from the file stay as they were</b>.</li>
<li>For full-snapshot data, such as a dealer BOM, the current inventory snapshot or customer-equipment associations, a removed record in the source would otherwise stay in the plan forever.</li>
<li>So before loading, run a <b>null-out procedure</b> that sets the measure to null for the scope you're about to reload (all of it, or only the dealers in this batch), then load the new snapshot.</li>
<li>Alternatives:
  <ul>
  <li><b>Net change</b>, sending deleted keys as null rows;</li>
  <li>a <b>deletion indicator</b> attribute.</li>
  </ul></li>
</ul>
<p>Get the scope exactly right. Nulling everything and then loading a partial file wipes good data.</p>`,
    tip: 'Contrast null-out with net change. Knowing both, and when to use each, is a strong signal.'
  },
  't13-09': {
    s: 'Disable Plan stops plan calculations and screens from reacting while a bulk load runs, and Enable Plan turns them back on. External and local sync steps then refresh measure groups that depend on the loaded data.',
    a: `<p><i>(Based on the solution orchestration decks; details vary by solution.)</i></p>
<ul>
<li><b>Disable Plan:</b> pauses plan-level processing during heavy loads, to avoid recalculation storms and partial results.</li>
<li><b>Enable Plan:</b> resumes processing after the loads and calculations finish.</li>
<li><b>Sync External / Sync Local:</b> refresh or synchronise measure groups after loading, for example passing the demand forecast to supply planning, or syncing named measure groups locally.</li>
<li>Typical solution batches (Demand Planning, Retail DP, RGM, MFP, AP) chain these with Full Tenant Backup, time rollover and the solution-specific procedures, started by an <b>EKG Batch Initiator</b>.</li>
</ul>
<p>As the integration person, you place these steps correctly in the chain and make sure Enable Plan always runs, even on the failure path.</p>`,
    tip: 'Mention that Enable Plan must also run on failure paths, otherwise users are left with a frozen plan.'
  },
  't13-10': {
    s: 'Use the Reports workspace (System tab, Dimension and Measure Group reports) for members and loaded values, or run an IBPL select in the Debugging workspace.',
    a: `<ul>
<li><b>Reports workspace → System tab → Dimension Reports:</b> check members and attributes, for example whether new items were created. The tutorial checks the Demand dimension here.</li>
<li><b>Measure Group reports:</b> check loaded values at the grain.</li>
<li><b>Debugging workspace:</b> run an IBPL <code>select</code> for targeted checks, such as one item across weeks.</li>
<li><b>Planner screens:</b> a final check in the business UI, after the procedures and dashboards have refreshed.</li>
<li>Upload logs (UploadDsv operator) show rows accepted and rejected, and the reasons.</li>
</ul>
<p>Check from both sides: the counts you sent, and what is actually in the cube.</p>`,
    tip: 'Say "verify from both sides": what you sent and what landed.'
  },

  /* ================= t14: PySpark, Spark SQL & Python ================= */
  't14-01': {
    s: 'Inputs connected to the transformer arrive as DataFrames named input_001, input_002 and so on, in connection order. You assign results to output_001, output_002, which are written to the connected output nodes.',
    a: `<ul>
<li>Each connected source node becomes a Spark DataFrame: <code>input_001</code>, <code>input_002</code>, ...</li>
<li>Assign results to <code>output_001</code>, <code>output_002</code>, ... and Int3 writes them to the connected target nodes (path, format and mode come from the node).</li>
<li><code>spark</code> (the SparkSession) and <code>logger</code> are available. Your code is <b>embedded inside generated code</b>, so indentation must be consistent. That's the classic failure in the FAQ.</li>
<li>Parameters are text-substituted before running: <code>{{alias.param}}</code>, <code>{{o9.tenantname}}</code>.</li>
<li>If there are no output nodes (for example, a step that writes Delta tables directly), you write with <code>saveAsTable</code> yourself.</li>
</ul>
<pre>df = input_001
df = df.filter("qty is not null")
output_001 = df</pre>`,
    tip: 'Mention the indentation issue from the FAQ. Your code is wrapped inside generated code.'
  },
  't14-02': {
    s: 'Use a window partitioned by the business key, ordered by the timestamp descending, add row_number and keep row 1.',
    a: `<pre>from pyspark.sql import Window
from pyspark.sql.functions import row_number, col

w = Window.partitionBy("item", "location", "date") \\
          .orderBy(col("extract_ts").desc())

df = input_001.withColumn("rn", row_number().over(w))
output_001 = df.filter(col("rn") == 1).drop("rn")</pre>
<p>Spark SQL version:</p>
<pre>SELECT * FROM (
  SELECT *, ROW_NUMBER() OVER (
           PARTITION BY item, location, date
           ORDER BY extract_ts DESC) AS rn
  FROM input_001) t
WHERE rn = 1</pre>
<ul>
<li>Use <code>row_number</code>, not <code>rank</code>: rank keeps ties.</li>
<li><code>dropDuplicates()</code> works for exact duplicates, but gives no control over which row survives.</li>
<li>Log or write the discarded rows to an error table if the business wants to see them. This matches the EKG option "reject all duplicates except 1".</li>
</ul>`,
    tip: 'Explain why you used row_number rather than rank or dropDuplicates. The reasoning matters as much as the code.'
  },
  't14-03': {
    s: 'Truncate the date to the week start (date_trunc(\'week\', date)) and group by the keys and the week, summing the quantities.',
    a: `<pre>SELECT item,
       location,
       DATE_TRUNC('week', CAST(sales_date AS DATE)) AS week_start,
       SUM(qty)  AS weekly_qty,
       COUNT(*)  AS day_count
FROM   input_001
WHERE  qty IS NOT NULL
GROUP  BY item, location,
          DATE_TRUNC('week', CAST(sales_date AS DATE))</pre>
<ul>
<li><code>date_trunc('week', ...)</code> returns the <b>Monday</b>. If the client's week starts on Sunday or another day, shift it, for example <code>date_sub(next_day(d,'SUN'),7)</code>, or join to a calendar table.</li>
<li>Better still, join to the <b>o9 Time dimension</b> (downloaded through LSD) so the week keys match exactly what GraphCube expects.</li>
<li>Decide how to treat nulls and negative quantities (returns) before aggregating.</li>
</ul>`,
    tip: 'Mention the week-start convention. Getting it wrong shifts every value by a bucket.'
  },
  't14-04': {
    s: 'Left-join the data to the mapping table on the customer code, take the o9 code when a match exists, and send unmapped rows to an error output rather than dropping them silently.',
    a: `<pre>from pyspark.sql.functions import col, coalesce, lit

data = input_001      # customer records
mp   = input_002      # mapping: cust_item -&gt; o9_item

j = data.join(mp, data.cust_item == mp.cust_item, "left") \\
        .drop(mp.cust_item)

mapped   = j.filter(col("o9_item").isNotNull())
unmapped = j.filter(col("o9_item").isNull()) \\
            .withColumn("error_reason", lit("No item mapping"))

output_001 = mapped.withColumnRenamed("o9_item", "item")
output_002 = unmapped    # error file for the business</pre>
<ul>
<li>Make sure the mapping has <b>unique keys</b> first, or the join multiplies rows. Dedupe it or validate it.</li>
<li>Trim and upper-case both sides before joining.</li>
<li>If the mapping is small, <code>broadcast(mp)</code> avoids a shuffle.</li>
</ul>`,
    tip: 'Say that unmatched rows go to an error output, never silently dropped. That is the integration mindset interviewers look for.'
  },
  't14-05': {
    s: 'Apply trim, upper or lower case, and coalesce or when-otherwise to every relevant column, ideally in a loop over the string columns, and default blanks to an agreed value such as \'Undefined\'.',
    a: `<pre>from pyspark.sql.functions import col, trim, upper, when, lit

df = input_001
str_cols = [c for c, t in df.dtypes if t == "string"]

for c in str_cols:
    df = df.withColumn(c, trim(col(c)))
    df = df.withColumn(c, when(col(c) == "", None).otherwise(col(c)))

df = df.withColumn("item", upper(col("item")))
df = df.withColumn("product_line",
        when(col("product_line").isNull(), lit("Undefined"))
        .otherwise(col("product_line")))
df = df.withColumn("qty", col("qty").cast("double"))

output_001 = df</pre>
<ul>
<li>Turn empty strings into null <b>first</b>, so null checks catch them.</li>
<li>Agree the defaults with the business. A real ODM rule maps a blank product line to <code>'Undefined'</code>.</li>
<li>Cast explicitly. A failed cast gives null, which a later validation should catch.</li>
</ul>`,
    tip: 'Stress that defaults are a business decision. Don\'t invent them silently.'
  },
  't14-06': {
    s: 'Compare the current snapshot with the last-run snapshot: current EXCEPT last gives new and changed rows, a left-anti join on the keys gives deleted keys, then overwrite the last-run table.',
    a: `<pre>cur  = input_001.select(*cols)       # current full load
last = spark.table("lsd_last_run").select(*cols)

# 1. new or changed rows (full-row compare)
changed = cur.exceptAll(last)

# 2. deleted keys: in last run, missing now
deleted_keys = last.select(*keys).join(cur.select(*keys),
                                       keys, "left_anti")
from pyspark.sql.functions import lit
deleted = deleted_keys
for c in non_keys:
    deleted = deleted.withColumn(c, lit(None).cast(dtype[c]))

output_001 = changed.unionByName(deleted)

# 3. refresh the baseline
cur.write.mode("overwrite").saveAsTable("lsd_last_run")</pre>
<ul>
<li>Deleted keys are sent as <b>null-valued rows</b>, so GraphCube clears them. That's how the net-change LSU pipelines work.</li>
<li>Cast the nulls to the right types (take them from the table schema) or the union fails.</li>
<li>Only refresh the baseline <b>after</b> a successful upload, or a failed run loses changes.</li>
</ul>`,
    tip: 'Point out refreshing the baseline only after a successful upload. It is the subtle bug most people miss.'
  },
  't14-07': {
    s: 'Usual causes are skew, too many or too few partitions, large shuffles from joins, repeated recomputation and tiny files. Fix them with broadcast joins, repartitioning, caching what is reused, filtering early and sizing executors.',
    a: `<table>
<tr><th>Symptom</th><th>Fix</th></tr>
<tr><td>One task runs much longer (skew)</td><td>Salt the key, turn on AQE skew join, or broadcast the small side</td></tr>
<tr><td>Huge shuffle on join</td><td>Broadcast small tables, filter and select columns before joining</td></tr>
<tr><td>Same DataFrame used many times</td><td><code>cache()</code> it once, then <code>unpersist</code></td></tr>
<tr><td>Thousands of tiny files</td><td><code>coalesce</code> / <code>repartition</code> before writing, OPTIMIZE Delta</td></tr>
<tr><td>Out of memory, executor lost</td><td>Bigger Spark param set (memory, cores, executors), fewer wide rows</td></tr>
<tr><td>Many <code>count()</code> calls in logs</td><td>Each one is a full job; remove the ones you don't need</td></tr>
</table>
<p>In Int3 you choose a bigger <b>Spark param set</b> (for example small, medium or large sizes), and use Cluster Job Details and the Spark logs to see stages. Also check Transformer Pools: jobs might be queuing rather than running slowly.</p>`,
    tip: 'Start with "I would first look at the Spark logs to find the slow stage" before listing fixes. Diagnose before you tune.'
  },
  't14-08': {
    s: 'Select the EKG schema with spark.sql(\'use ...\'), read with spark.table or spark.sql, and write with df.write.format(\'delta\').mode(\'overwrite\' or \'append\').saveAsTable(name).',
    a: `<pre>spark.sql("use ekg_schema_{{o9.tenantname}}")

src = spark.sql("SELECT * FROM odm_dimpart WHERE is_valid IN (1,-1)")

# overwrite a full-load table
src.write.format("delta").mode("overwrite").saveAsTable("my_target")

# append errors, tagged with the batch
err.write.format("delta").mode("append").saveAsTable("in_error_info")

# entity-level replace
spark.sql("""DELETE FROM odm_fact
             WHERE dealer IN (SELECT dealer FROM batch_dealers)""")
new_rows.write.format("delta").mode("append").saveAsTable("odm_fact")</pre>
<ul>
<li>The schema name comes from a system parameter, so the same code works in every tenant.</li>
<li>Delta also supports <code>MERGE INTO</code> for upserts.</li>
<li>Look at the data in Data Explorer (BDP), under the tenant's EKG schema.</li>
</ul>`,
    tip: 'Mention using the tenantname system parameter in the schema name. It is what keeps code portable.'
  },
  't14-09': {
    s: 'Use logger.info and logger.warning (or print) with the batch_id and the entity name in every message, log the final SQL and the row counts, and avoid logging secrets or huge DataFrames.',
    a: `<pre>batch_id = "{{batch.batch_id}}"
logger.warning(f"{batch_id} | load_parts | START")
logger.info(f"{batch_id} | load_parts | query: {sql_query}")

df = spark.sql(sql_query)
cnt = df.count()
logger.warning(f"{batch_id} | load_parts | rows={cnt:,}")
logger.info(df.limit(20).toPandas().to_string())</pre>
<ul>
<li>Logs appear in <b>Monitor Logs → Task Logs</b> for the operator.</li>
<li>Prefix messages with the batch_id and interface so you can search for them, especially in iterator runs.</li>
<li>Log the <b>resolved</b> query: parameters are substituted before the code runs, so the log shows the real values.</li>
<li>Never log keys, passphrases or connection options with credentials.</li>
<li>Each <code>count()</code> is a Spark job, so use them deliberately.</li>
</ul>`,
    tip: 'Mention never logging credentials. Security awareness scores points.'
  },
  't14-10': {
    s: 'Broadcast the small side of a join (a mapping or dimension table) to every executor, so the large table isn\'t shuffled. It is fast as long as the small table fits comfortably in memory.',
    a: `<pre>from pyspark.sql.functions import broadcast

facts = input_001          # millions of rows
items = input_002          # a few thousand rows

out = facts.join(broadcast(items), "item", "left")
output_001 = out</pre>
<ul>
<li>Spark broadcasts automatically below <code>spark.sql.autoBroadcastJoinThreshold</code>. Some Int3 Spark param sets set it to <b>-1 (disabled)</b>, so an explicit hint can matter.</li>
<li>Good for mappings, master-data checks and small dimensions.</li>
<li>Bad when the "small" side is actually large: it can cause driver or executor out-of-memory errors. There's also a broadcast timeout setting.</li>
<li>In SQL: <code>SELECT /*+ BROADCAST(i) */ ...</code></li>
</ul>`,
    tip: 'Mention that the auto-broadcast threshold may be disabled in the Spark param set. It shows you read the configuration.'
  },
  't14-11': {
    s: 'Window functions compute across related rows without collapsing them, for example the latest record per key, running totals, the previous value (lag) for change detection, or a 4-week moving average.',
    a: `<pre>from pyspark.sql import Window
from pyspark.sql.functions import lag, avg, col, sum as fsum

w  = Window.partitionBy("item", "location").orderBy("week")
w4 = w.rowsBetween(-3, 0)

df = (input_001
      .withColumn("prev_qty",  lag("qty").over(w))
      .withColumn("qty_change", col("qty") - col("prev_qty"))
      .withColumn("ma_4wk",    avg("qty").over(w4))
      .withColumn("cum_qty",   fsum("qty").over(
            w.rowsBetween(Window.unboundedPreceding, 0))))
output_001 = df</pre>
<p>Int3-relevant uses:</p>
<ul>
<li>Dedupe by latest extract (<code>row_number</code>).</li>
<li>Detecting changes between snapshots (<code>lag</code>).</li>
<li>Smoothing history before load.</li>
<li>Assigning sequence IDs per group.</li>
</ul>
<p>Partitioning determines the shuffle, so partition by the business key.</p>`,
    tip: 'Pick one example and explain the business reason. Don\'t just list the functions.'
  },
  't14-12': {
    s: 'Mixed or wrong indentation (the code is embedded), missing imports, unescaped quotes in substituted parameters, calling .collect() or toPandas() on big data, and type mismatches in unionByName.',
    a: `<ul>
<li><b>Indentation:</b> tabs and spaces mixed, or a stray indent. The code is wrapped in generated code, so it fails with an IndentationError.</li>
<li><b>Missing imports:</b> the tutorial deliberately removes an import to show the failure (NameError), and the dependent upload then fails too.</li>
<li><b>Parameter substitution:</b> <code>{{param}}</code> is pasted in as text. A value with quotes breaks the string, and a list parameter needs to be valid Python (for example <code>{{p.list}}</code> without surrounding quotes).</li>
<li><b>Driver overload:</b> <code>collect()</code> or <code>toPandas()</code> on millions of rows.</li>
<li><b>Schema issues:</b> unionByName with different types, or case-sensitive column names.</li>
<li><b>Swallowed exceptions:</b> catching an exception and not re-raising it marks a failed step as success. Always <code>raise</code>.</li>
<li><b>Raising a string:</b> <code>raise("msg")</code> is a TypeError in Python 3. Use <code>raise RuntimeError("msg")</code>.</li>
</ul>`,
    tip: 'The raise-a-string bug is a nice detail. It shows you read code carefully.'
  }
});
