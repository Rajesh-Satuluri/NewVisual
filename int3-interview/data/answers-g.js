window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't19-01': {
    s: 'In our project the weekly batch ran early on Saturday (UTC). It checked that no other batch was running, set the tenant inactive and took a backup, pulled about 25 feeds from Snowflake, ran them through IN, ODM and LSU into GraphCube, then ran the planning procedures, took a second backup, re-activated the tenant, archived the files and sent a summary email.',
    a: `<ol>
<li><b>Timer and polling</b>: a cron timer fires a scheduler pipeline. A polling step reads a global batch status Delta table and starts the batch only if no intra-day or ad-hoc batch is running.</li>
<li><b>Init</b>: create the <code>batch_id</code> (yyyyMMdd_HHmmss), mark the weekly batch as running, set the tenant inactive and take a full tenant backup.</li>
<li><b>Freshness check</b>: read the source signal view and email any feed not refreshed since the last batch.</li>
<li><b>Monthly work if flagged</b>: a set of monthly procedures runs first when the monthly flag is on.</li>
<li><b>Pull</b>: build the query list, then an iterator pipeline pulls every Snowflake view into parquet (one run per view).</li>
<li><b>IN → ODM</b>: about 29 IN validation pipelines, then about 35 ODM pipelines.</li>
<li><b>Prepare GraphCube</b>: time rollover, LSD downloads, error-threshold checks, null-out / copy-last-cycle procedures.</li>
<li><b>LSU</b>: dimensions first, then facts, grouped by subject area behind Start/End gate pipelines.</li>
<li><b>Post-load</b>: KPI loads, error reports, reconciliation, then the planning procedures run in 5 dealer sets.</li>
<li><b>End</b>: backup, reset access, tenant active, archive to <code>Archive/Weekly_Batch/&lt;batch_id&gt;</code>, summary email, status cleared.</li>
</ol>
<p>Failure emails are wired to the failure events of every critical pipeline.</p>`,
    tip: 'Tell it as five phases (gate, pull, layers, procedures, wrap-up) rather than reciting 400 pipelines.'
  },
  't19-02': {
    s: 'The intra-day batch ran every four hours and only handled two fast-moving feeds, dealer inventory and dealer open purchase orders, and only for dealers who had sent new data. The weekly batch was a full load of everything.',
    a: `<table>
<tr><th></th><th>Weekly</th><th>Intra-day</th></tr>
<tr><td>Cadence</td><td>Saturday, once</td><td>Every 4 hours</td></tr>
<tr><td>Scope</td><td>All ~25-29 feeds, full load</td><td>Inventory and open PO only</td></tr>
<tr><td>Filter</td><td>Whole view</td><td>Only dealers flagged in the signal table</td></tr>
<tr><td>Load style</td><td>Overwrite IN/ODM, LSU per subject area</td><td>Delete-and-insert per dealer, normal + net-change LSU</td></tr>
<tr><td>Tenant inactive + backup</td><td>Yes</td><td>No</td></tr>
<tr><td>Procedures</td><td>Full weekly set</td><td>Net-change versions for changed dealers</td></tr>
</table>
<p>The intra-day run also carried the <b>month-first-day</b> work: if a flag was set, it ran the monthly rollover steps before the dealer loads. If no dealer had new data, it ended straight away.</p>`,
    tip: 'Stress that intra-day is incremental by dealer; that is the design point interviewers care about.'
  },
  't19-03': {
    s: 'We used a global batch status Delta table. Each batch sets its own flag when it starts and clears it at the end. Before starting, the polling step checks the other batches\' flags; if one is running it waits and checks again, and aborts after a maximum number of attempts.',
    a: `<ul>
<li><b>Status table</b>: one row per tenant with a column per batch type (weekly, intra-day, ad-hoc), plus a history table for audit.</li>
<li><b>Start</b>: the batch init step sets its column to running and writes a history row.</li>
<li><b>End</b>: the batch end step clears it.</li>
<li><b>Polling loop</b>: check status → if free, start the batch through the API; if busy, sleep and call the check again. Intra-day polls every 5 minutes, up to 12 times (about an hour).</li>
<li><b>Abort rules</b>: abort if the maximum attempts are reached, or if the next scheduled run is too close (a threshold in minutes before the next start). Each outcome sends its own email (polling started, poll again, triggered, aborted).</li>
</ul>
<p>The weaknesses: a failed batch leaves its flag set, so the next batches keep aborting until someone finishes or resets it. Old history rows are purged by a maintenance pipeline after a month.</p>`,
    tip: 'Mention the stale-flag risk yourself; it shows you have run this in production.'
  },
  't19-04': {
    s: 'All three. Four timer pipelines start things (weekly, intra-day, outbound, monthly flag). Inside a batch most steps chain on success events, and some steps are started by API calls from a previous pipeline, for example the polling step starting the batch.',
    a: `<ul>
<li><b>Timers (cron, UTC)</b>: weekly on Saturday early morning, intra-day every 4 hours at ten past, outbound twice a day, and the 1st of each month at midnight to set the monthly flag.</li>
<li><b>Events</b>: most pipelines trigger on <b>PipelineSuccess</b> of their upstream. Where a step needs several upstreams, the event uses <b>All</b> within the event window. Failure mails trigger on <b>PipelineFailure</b> of any of a list of pipelines.</li>
<li><b>API calls</b>: an ExecuteAPI transformer posts to the Int3 execute endpoint with the tenant id and pipeline name. Used by the polling steps, the gate logic, and the rerun helpers (which call the rerun-latest-run endpoint).</li>
<li><b>Manual</b>: GraphCube pipelines on the receiving end of a Push connector run as part of their orchestrator, so they show as Manual.</li>
</ul>`,
    tip: 'Explain why API triggers were used: conditional starts (only if free) are easier in code than in event wiring.'
  },
  't19-05': {
    s: 'Snowflake exposes a signal view with a data-ready timestamp per feed. Before the pull, a PySpark step reads it, keeps only the feeds due for that batch from a cadence table, and compares each timestamp with the last batch start. Feeds not refreshed are logged and emailed.',
    a: `<ol>
<li>Read the signal view from Snowflake (same key-pair connection as the pull).</li>
<li>Append the raw rows to a signal history Delta table tagged RAW.</li>
<li>Inner-join with the cadence control table (for weekly: batch category WEEKLY and the Saturday flag) and log them as FULL.</li>
<li>Read the last batch id, convert it to a timestamp, and find feeds whose data-ready time is not after it. Log them as NOT REFRESHED.</li>
<li>Pass the not-refreshed list as JSON to an Email transformer.</li>
</ol>
<p>For the weekly batch it <b>warns but does not stop</b>. For the intra-day batch the same idea works at dealer level: it returns the list of dealers with new inventory or PO data, and if the list is empty the batch ends.</p>`,
    tip: 'Say you would make it a hard stop for critical feeds; it shows judgement beyond what was built.'
  },
  't19-06': {
    s: 'We did not use Int3 Snowflake data nodes for the main pull. A PySpark transformer reads Snowflake with the Spark connector using key-pair auth, runs the query, and writes parquet to the data lake. An iterator pipeline runs it once per view, in parallel.',
    a: `<ul>
<li><b>Iterator</b>: the pull pipeline iterates over a list parameter of feed names, so Int3 creates one run per view.</li>
<li><b>Lookup</b>: each run finds its entry (query and output folder) in a query-list parameter.</li>
<li><b>Auth</b>: the encrypted private key and passphrase are protected parameters. The code decrypts the key and passes it in the connector options.</li>
<li><b>Session</b>: <code>preactions</code> set the session timezone to GMT and fixed timestamp output formats so dates are consistent.</li>
<li><b>Read</b>: <code>spark.read.format("net.snowflake.spark.snowflake").options(...).option("query", sql).load()</code></li>
<li><b>Write</b>: overwrite parquet into the feed folder under the IN area, with <code>maxRecordsPerFile</code> of 2 million (2,000 for the intra-day pulls).</li>
<li><b>Check</b>: read the files back and log the row count.</li>
</ul>`,
    tip: 'Explain why: full SQL control, parallelism through the iterator, and consistent timestamps.'
  },
  't19-07': {
    s: 'The queries lived in code: a Python step builds a list of name, query and output folder for every feed, fills in date windows, and saves it to the batch param set with updateparam. To change a query you edit that step, not a data node.',
    a: `<ul>
<li>Most queries are <code>SELECT *</code> on a view. Some list columns and convert dates to text in a fixed format, and one deliberately blanks a column.</li>
<li><b>Date window</b>: four forecast-type feeds get a start and end date: from the 1st of the batch month to the end of the month 24 months later, or 25 months when the monthly flag is on.</li>
<li>The step writes two params: the full query list and the list of feed names that the iterator loops over.</li>
<li>For the intra-day batch, a similar step adds a dealer filter to the base inventory and PO queries using the dealer lists from the signal check.</li>
</ul>
<p>Risk: a query change is a code change in a pipeline, so it needs the same care as any deployment (backup, publish, test run).</p>`,
    tip: 'Mention that you would move queries to a control table if you rebuilt it, so changes need no republish.'
  },
  't19-08': {
    s: 'Each feed had an IN pipeline: read the parquet, align columns to the configured field list, run the configured validations (in our project mostly data type and format, because almost no IN fields were marked mandatory), write errors to IN_Error_Info, overwrite the In_ Delta table, and log counts in BatchDetailsNew.',
    a: `<ol>
<li>Convert all columns to string, then align to the configured field list (missing columns added, extra ones dropped).</li>
<li>Optional preValidate user exit.</li>
<li>Add <code>record_id</code> and <code>is_valid = 1</code>.</li>
<li>Mandatory → data type → parser (formats) → master data → duplicates. The framework runs every check, but each only acts on the fields configured for it. <b>In our project almost no IN fields were mandatory</b> (27 of 29 feeds had none), so IN mainly landed the data and checked types and formats. The strict rules (mandatory keys, master data, duplicates) were enforced in <b>ODM</b>.</li>
<li>Union the error frames and append to <code>IN_Error_Info</code> with the batch id.</li>
<li>Optional postValidate user exit, then overwrite <code>In_&lt;entity&gt;</code>.</li>
<li>Insert totals, warnings and errors into <code>BatchDetailsNew</code>.</li>
</ol>
<p>Why? IN stays a faithful copy of the source, and the business rules live in one place (ODM) where they can be changed without touching the landing step.</p>
<p>Rows are <b>flagged, not removed</b>: <code>is_valid</code> is 1 (valid), -1 (warning) or -2 (error). ODM reads only 1 and -1.</p>`,
    tip: 'The flag-not-delete detail is a good differentiator; mention it.'
  },
  't19-09': {
    s: 'ODM reads valid IN rows, casts to the target schema and applies business rules: defaults for blanks, time buckets, per-dealer refresh, derived tables, and the mandatory-key, master data and de-duplication checks, which in our project lived in ODM rather than IN.',
    a: `<ul>
<li><b>Defaults</b>: a blank product line becomes "Undefined".</li>
<li><b>Time buckets</b>: customer demand gets quantity for 0-12, 12-24 and 24-36 months back from the invoice date.</li>
<li><b>Batch-aware timestamps</b>: the inventory extract timestamp is formatted differently for weekly, intra-day and B2B runs.</li>
<li><b>Per-dealer refresh</b>: for intra-day and B2B, delete the affected dealers\u2019 rows, then insert the new ones.</li>
<li><b>Derived tables</b>: a second ODM pass builds supersession from-to chains and component forecast attributes such as risk severity and reman/seed flags.</li>
<li><b>Splits</b>: one feed split into several ODM targets (for example part points 1-5).</li>
<li><b>Checks</b>: master data (part, dealer, location must exist) and duplicates ("reject all except one").</li>
</ul>
<p>Errors go to <code>ODM_Error_Info</code>; counts to <code>BatchDetailsNew</code>.</p>`,
    tip: 'Pick one rule and explain why the business needed it; that beats listing all of them.'
  },
  't19-10': {
    s: 'The signal check returned the list of dealers with new data. That list filtered the Snowflake query, and in ODM we deleted those dealers\u2019 existing rows and inserted the new ones, so other dealers were untouched.',
    a: `<ol>
<li>Signal check → dealer lists for inventory and PO saved to the intra-day param set (also as IBPL filters for downloads).</li>
<li>Pull: base query + <code>WHERE dealer_code IN (...)</code> → parquet in the intra-day IN folder.</li>
<li>Merged IN+ODM pipeline: validate, then <code>DELETE FROM ODM_... WHERE dealer IN (list)</code> by joining the dealer list table for this batch, then insert.</li>
<li>LSU in two flavours: a normal load and a net-change load, then the GraphCube pipelines.</li>
<li>Post-load procedures run only for the changed dealers (net-change versions), or are skipped if nothing changed.</li>
</ol>
<p>Inventory and PO streams run in parallel; reconciliation, archive and a summary mail follow.</p>`,
    tip: 'Call it "delete-and-insert by business key" and explain why it is idempotent.'
  },
  't19-11': {
    s: 'Net-change LSU pipelines compare the full current result with the last loaded state, kept as an LSD download from GraphCube. A full-row EXCEPT gives new or changed rows; keys missing from the current run are sent as nulls to clear them.',
    a: `<ol>
<li>Build the full current LSU dataframe.</li>
<li>Keep values set in the UI where needed (for example a customer access level already in GraphCube wins).</li>
<li><code>current EXCEPT last_run</code> on all columns → new or changed.</li>
<li>Keys in last_run but not in current → rows with null values (delete signal).</li>
<li>Upload only those rows; refresh the last-run copy.</li>
</ol>
<pre>SELECT * FROM current_run
EXCEPT
SELECT * FROM last_run;</pre>
<p>Column order and types must match, and the last-run copy should only be refreshed after a successful upload.</p>`,
    tip: 'Always mention the deleted-keys part.'
  },
  't19-12': {
    s: 'Two ways: net-change pipelines send keys that disappeared as null rows, and deletion-indicator LSU pipelines flag items, locations, equipment and sales domains that no longer have data, so planners can filter them out.',
    a: `<ul>
<li><b>Null-out</b>: before some weekly loads, null-out procedures clear old dealer BOM, component forecast and association data so the fresh load fully replaces it.</li>
<li><b>Net change</b>: deleted keys go as nulls.</li>
<li><b>Deletion indicator</b>: combines downloads of BOM, inventory and open PO; members with no data get the indicator set to true.</li>
<li>Members are not physically deleted from dimensions, because history and other facts may still reference them.</li>
</ul>`,
    tip: 'Say why you do not delete dimension members: referential safety and history.'
  },
  't19-13': {
    s: 'Because each fact adds its own members to a dimension. The parts master feeds about 16 LSU pipelines, one per source (main, inventory, open PO, BOM, demand and so on), so any part used by any fact exists in the Item dimension before the fact loads.',
    a: `<ul>
<li>GraphCube rejects fact rows whose members do not exist, so every dimension member used by a fact must be loaded first.</li>
<li>One LSU per source keeps each load small and lets a fact\u2019s dimension members load in the same subject-area flow.</li>
<li>The same pattern applies to sales domain, equipment, submitted part, site and location.</li>
<li>Order: dimension LSU pipelines → fact LSU pipelines, enforced by gate pipelines.</li>
</ul>`,
    tip: 'Link it to the rule "dimensions before facts".'
  },
  't19-14': {
    s: 'After loading, ExecuteQuery transformers run GraphCube procedures and plugins: BOM explosion and final forecast, consensus forecast, supply collaboration, inventory and risk, exceptions and priority scores, KPIs and UI dashboards.',
    a: `<ul>
<li><b>Prepare</b> (before load): null-out and copy-last-cycle procedures, month rollover.</li>
<li><b>Forecast</b>: BOM explosion for the final forecast, build-plan BOM explosion, consensus forecast, lag forecasts, auto-approval of customer forecasts.</li>
<li><b>Supply</b>: populate supply collaboration data, a master graph plugin.</li>
<li><b>Risk</b>: inventory and supply-risk updates, lead-time based calculations.</li>
<li><b>Exceptions</b>: variance, exceptions and priority scores, auto-close of escalations.</li>
<li><b>Reporting</b>: KPI computation, dashboard refresh, customer access picklists.</li>
</ul>
<p>The intra-day batch runs "net change" versions of the same steps for the changed dealers.</p>`,
    tip: 'Make clear integration owns running and monitoring these, while the logic belongs to the solution team.'
  },
  't19-15': {
    s: 'The dealers were split into 5 sets. For each procedure a set of pipelines ran it per dealer set, with the dealer list passed as a parameter, so sets ran in parallel and a failure only affected one set.',
    a: `<ul>
<li>A parameter step writes the dealer sets and the procedure list by type.</li>
<li>Array-procedure pipelines run the same procedure for set 1 … set 5 (several dozen of them in each batch).</li>
<li>Common steps that must run once run before or after the sets.</li>
<li>A failure mail covers each set\u2019s pipelines; a rerun helper can re-run a failed parameter step automatically once.</li>
</ul>
<p>Benefits: shorter run time, smaller GraphCube transactions, and you can rerun one set without repeating the others.</p>`,
    tip: 'Mention that the split balances run time against GraphCube load; more sets is not always faster.'
  },
  't19-16': {
    s: 'A timer on the 1st of each month set a monthly flag. The next run read it: the intra-day batch ran the month-first-day steps (month rollover, monthly member updates) before the dealer loads, and the weekly batch ran its monthly procedures and widened the pull window to 25 months.',
    a: `<ul>
<li><b>Flag</b>: a tiny pipeline sets a daily-process status parameter to 1.</li>
<li><b>Intra-day</b>: its start checks the flag; if set it runs the month-first-day process, then clears the flag and continues. Otherwise it skips straight on.</li>
<li><b>Weekly</b>: a monthly flag triggers about nine monthly procedures and the 25-month date window.</li>
<li>There were also older daily polling pipelines that nothing triggered any more; they looked like a previous design kept on standby.</li>
</ul>`,
    tip: 'Running monthly work inside an existing batch avoids a separate schedule that could collide with it.'
  },
  't19-17': {
    s: 'Time rollover moves the planning "current" period forward. A procedure shifts the current week and month, and the weekly batch runs it before loading so new data lands in the right buckets.',
    a: `<ul>
<li>Weekly: a time-rollover step runs after the pull and before LSU.</li>
<li>Monthly: a master month rollover runs on the first relevant run of the month.</li>
<li>It must run once per period; running it twice shifts time twice, which is why it is guarded by flags.</li>
</ul>`,
    tip: 'Mention the "exactly once" risk.'
  },
  't19-18': {
    s: 'After ODM we had error-threshold pipelines per key feed. Each one counts ODM errors for the batch against total rows; above 5 percent it fails, which stops the downstream LSU for that feed and sends the failure mail.',
    a: `<pre>with a as (select count(1) total from ODM_X),
     b as (select count(1) errors from ODM_Error_Info
           where batch_id = :batch and table_name = 'ODM_X')
select errors * 100.0 / total as error_percentage from a, b</pre>
<ul>
<li>If the percentage is above the threshold (5 percent), raise an error.</li>
<li>LSU pipelines for that feed wait on the threshold step with an "All" event, so bad data never reaches GraphCube.</li>
<li>Thresholds can differ per feed.</li>
</ul>`,
    tip: 'Say who decides to override: the business owner, not integration alone.'
  },
  't19-19': {
    s: 'We produced error-detail reports for weekly and intra-day runs, per-feed error reports for KPIs, and a reconciliation that compares counts from source pull, ODM and GraphCube downloads, plus a batch runtime report.',
    a: `<ul>
<li><b>Error details</b>: from IN_Error_Info and ODM_Error_Info by batch id, written as CSV to report folders.</li>
<li><b>Reconciliation</b>: source row counts vs ODM vs LSD downloads per feed.</li>
<li><b>Runtime details</b>: pipeline start/end times per batch written to a CSV.</li>
<li><b>Summary mail</b>: sent at the end of each batch.</li>
</ul>`,
    tip: 'Show that reconciliation is how you prove the load is complete, not just successful.'
  },
  't19-20': {
    s: 'The global batch status table holds the live state, a history table keeps each batch\u2019s start and end, BatchDetailsNew holds per-pipeline counts, and emails go out at start, trigger, abort, failure and end.',
    a: `<ul>
<li>Status and history tables in the EKG schema.</li>
<li>BatchDetailsNew: rows, errors, warnings and times per pipeline and batch.</li>
<li>Param sets also record polling status and the current poll count.</li>
<li>Monitor Logs for the run-level view.</li>
</ul>`,
    tip: 'Mention you can answer "what is running right now" with one query.'
  },
  't19-21': {
    s: 'At the end: final backup, reset access control, tenant active, archive the working folders to Archive/<batch type>/<batch_id>, write runtime details, send the summary mail, and clear the batch status flag.',
    a: `<ul>
<li>Archive moves the IN, LSU, LSD and bad-record folders so the next run starts clean.</li>
<li>Aborted intra-day runs archive to a folder with an "_Aborted" suffix.</li>
<li>Clearing the status flag is what lets the next batch start.</li>
</ul>`,
    tip: 'Point out that the order matters: status cleared last.'
  },
  't19-22': {
    s: 'An outbound batch ran twice a day. It produced dealer BOM, dealer inventory, build plan and a projected-availability report from GraphCube downloads and ODM data, wrote them to outbound folders, and an end step waited for all of them.',
    a: `<ul>
<li>Timer → start → three or four file pipelines in parallel → an end step with an "All" dependency.</li>
<li>B2B inbound files had their own groups with the same IN/ODM pattern and data stats.</li>
<li>The newer setup adds a write-back to Snowflake through a separate write-enabled store.</li>
</ul>`,
    tip: 'Explain how you avoid sending partial files: the end step only fires when all complete.'
  },
  't19-23': {
    s: 'Each outbound feed had an "update processed flag" pipeline that marks the records as processed after they are written, so the next run only sends new records.',
    a: `<ul>
<li>Pattern: select records not yet processed → write the file or table → mark them processed with the run timestamp.</li>
<li>The flag must be updated only after a successful write; otherwise a failure leaves sent records unflagged and they are sent twice.</li>
<li>This was being added for BOM, inventory and build plan feeds in the latest version.</li>
</ul>`,
    tip: 'Link it to exactly-once delivery.'
  },
  't19-24': {
    s: 'The template was a Python pipeline driven by a param set: a list of pipelines to retrigger, a list never to retrigger, the ones already retriggered, the groups in scope and flags for which batch is active. It reruns failed pipelines once and emails what it did. In our tenant it was still Manual and not wired in.',
    a: `<ul>
<li><b>Params</b>: to-be-retriggered list, not-to-be-retriggered list, already-retriggered list, pipeline groups considered, batch-active flags, latest rerun, mail list and the names of three mail pipelines.</li>
<li><b>Logic</b>: find failed pipelines in scope → skip those excluded or already retried → call the rerun API → record them → email "retriggered", "skipped as not necessary" or "skipped as already triggered".</li>
<li><b>Guard</b>: a pipeline is retried only once per batch, which prevents loops.</li>
<li>It came from another solution\u2019s template, so its lists still named the other solution\u2019s pipelines.</li>
</ul>`,
    tip: 'Be honest it was not live yet; then explain what you would check before enabling it.'
  },
  't19-25': {
    s: 'We had Spark param sets from extra-small to extra-large. The default was 8 GB driver and executors with 2-6 dynamic executors; heavy pipelines picked large or extra-large and light ones small.',
    a: `<table>
<tr><th>Size</th><th>Driver</th><th>Executor</th><th>Executors</th></tr>
<tr><td>XSmall</td><td>1g / 1 core</td><td>1g x 1</td><td>1</td></tr>
<tr><td>Small</td><td>2g / 1</td><td>2g x 2</td><td>1-2</td></tr>
<tr><td>Medium</td><td>4g / 2</td><td>4g x 2</td><td>2-4</td></tr>
<tr><td>Large / default</td><td>8g / 2</td><td>8g x 2</td><td>2-6</td></tr>
<tr><td>XLarge</td><td>12g / 4</td><td>12g x 4</td><td>2-10</td></tr>
</table>
<p>One thing to check: some sizes pointed to a different Conda environment path than the default.</p>`,
    tip: 'Mention dynamic allocation and that bigger is not always faster.'
  },
  't19-26': {
    s: 'Over 100 runtime param sets drove behaviour: batch ids, dealer lists, Snowflake queries, flags, mail lists and polling limits. Steps updated them at runtime with updateparam, and later steps read them with the {{alias.param}} syntax.',
    a: `<ul>
<li>Batch sets: batch id, polling counts, status, interface lists, monthly flag, query list.</li>
<li>Intra-day set: dealer lists and IBPL filters.</li>
<li>EKG sets: batch information, folder information, user exit values, mail information.</li>
<li>Connection details set (secrets kept as protected parameters).</li>
<li>Debugging tip: always check the parameter values a run used, not just the code.</li>
</ul>`,
    tip: 'Say parameters were the "state" of the batch.'
  },
  't19-27': {
    s: 'The pre-production tenant had the same design but its own data stores, a production Snowflake store for testing outbound writes, the newer auto-retrigger and outbound-flag pipelines, and more test pipelines. Its polling limits were also set for testing.',
    a: `<ul>
<li>Same 80 groups; about 1,250 pipelines in both.</li>
<li>Newer: auto-retrigger template, outbound processed flags, an extra Snowflake store.</li>
<li>Removed: a historical-load group and a separate daily backup group.</li>
<li>Different environment values: tenant names in mail subjects, store connections, polling attempts.</li>
</ul>`,
    tip: 'Use this to show you understand environment promotion.'
  },
  't19-28': {
    s: 'The generated code imported diref_lib (the validators) and ekg_user_exits_lib (user exits and batch helpers like checking batch status). They live in the Conda environment, not in the backup, so changing a rule may mean changing the library.',
    a: `<ul>
<li>diref_lib: mandatory, data type, parser, master data, duplicate checks, column alignment.</li>
<li>ekg_user_exits_lib: preValidate, postValidate, staging and join queries, plus batch helpers.</li>
<li>Version them carefully: a library change affects every pipeline at once.</li>
</ul>`,
    tip: 'Mention the risk that a package import does not carry these libraries.'
  }
});
