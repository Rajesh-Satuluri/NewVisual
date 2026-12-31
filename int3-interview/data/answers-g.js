window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't19-01': {
    s: 'In our project the weekly batch started on Saturday at 03:30 UTC. It checked that no other batch was running and that no configuration refresh was planned, set the tenant inactive and took a backup, pulled 24 views from Snowflake, ran them through IN, ODM and LSU into GraphCube, ran the planning procedures, took a second backup, re-activated the tenant, archived the files and sent a summary email.',
    a: `<ol>
<li><b>Timer and polling</b>: a cron timer (<code>30 3 * * 6</code>, UTC) fires a scheduler pipeline. A polling step reads a global batch status Delta table and goes on only if no intra-day or ad-hoc batch is running.</li>
<li><b>Configuration check</b>: next it reads two GraphCube measures (configuration refresh planned / completed). If a refresh is planned it emails, takes a tenant backup and polls until it is completed. Then it starts the batch through the API.</li>
<li><b>Init</b>: create the <code>batch_id</code> (yyyyMMdd_HHmmss), mark the weekly batch as running, set the tenant inactive and take a tenant backup.</li>
<li><b>Freshness check</b>: read the source signal view and email any feed not refreshed since the last batch.</li>
<li><b>Monthly work if flagged</b>: a set of monthly procedures runs alongside the pull when the monthly flag is on, and finishes before the time rollover.</li>
<li><b>Pull</b>: build the query list, then an iterator pipeline pulls every Snowflake view into parquet (one run per view, 24 views).</li>
<li><b>IN → ODM</b>: 24 IN validation pipelines run in the weekly chain (the IN group holds 29), then 35 ODM pipelines.</li>
<li><b>Prepare GraphCube</b>: time rollover, LSD downloads, error-threshold checks, null-out / copy-last-cycle procedures.</li>
<li><b>LSU</b>: dimensions first, then facts, grouped by subject area behind Start/End gate pipelines.</li>
<li><b>Post-load</b>: KPI loads, error reports, reconciliation, then the planning procedures run in 5 dealer sets.</li>
<li><b>End</b>: backup, reset access control, then tenant active and archive to <code>Archive/Weekly_Batch/&lt;batch_id&gt;</code> in parallel, summary email, batch end (status cleared), runtime details.</li>
</ol>
<p>Failure emails are wired to the failure events of the critical pipelines (three mail pipelines with an "Any" dependency).</p>`,
    tip: 'Tell it as five phases (gate, pull, layers, procedures, wrap-up) rather than reciting 400 pipelines.'
  },
  't19-02': {
    s: 'The intra-day batch ran every four hours and only handled two fast-moving feeds, dealer inventory and dealer open purchase orders, and only for dealers who had sent new data. The weekly batch was a full load of everything.',
    a: `<table>
<tr><th></th><th>Weekly</th><th>Intra-day</th></tr>
<tr><td>Cadence</td><td>Saturday 03:30 UTC</td><td>Every 4 hours, at 10 past (UTC)</td></tr>
<tr><td>Scope</td><td>24 Snowflake views, full load</td><td>Inventory and open PO only</td></tr>
<tr><td>Filter</td><td>Whole view (date window on forecast, inventory and PO feeds)</td><td>Only dealers flagged in the dealer signal view</td></tr>
<tr><td>Load style</td><td>Overwrite IN and ODM, LSU per subject area</td><td>Inventory: delete the changed dealer-stores, then insert. PO: filter to the changed dealers and append. Normal + net-change LSU</td></tr>
<tr><td>Tenant inactive + backup</td><td>Yes</td><td>No</td></tr>
<tr><td>Procedures</td><td>Full weekly set</td><td>Net-change versions for changed dealers</td></tr>
</table>
<p>The intra-day run also carried the <b>month-first-day</b> work: if a flag was set, it ran the monthly rollover steps before the dealer loads. If no dealer had new data, it ended straight away.</p>`,
    tip: 'Stress that intra-day is incremental by dealer; that is the design point interviewers care about.'
  },
  't19-03': {
    s: 'We used a global batch status Delta table with a column per batch type. Each batch marks its own column when it starts and clears it at the end. Before starting, the polling step checks the other batches\' columns; if one is running it waits and checks again, and aborts after a maximum number of attempts.',
    a: `<ul>
<li><b>Status table</b>: a column per batch type (weekly, intra-day, ad-hoc), plus a history table for audit. Weekly checks the intra-day and ad-hoc columns; intra-day checks the intra-day and weekly columns.</li>
<li><b>Start</b>: the polling step writes a history row; the batch init step marks its column as running.</li>
<li><b>End</b>: the batch end step clears it.</li>
<li><b>Polling loop</b>: check status → if free, start the batch through the API; if busy, sleep and call the check again. In the preprod backup intra-day polls every 5 minutes, up to 12 times (about an hour). The values differ by backup and by batch (for example weekly 1 minute x 10 in the batch-tenant backup).</li>
<li><b>Abort rules</b>: abort if the maximum attempts are reached. The intra-day batch also aborts if its next scheduled slot is too close (a threshold in minutes). Each outcome sends its own email (polling started, poll again, triggered, aborted).</li>
</ul>
<p>The weakness: a failed batch leaves its flag set, so the next batches keep aborting until someone finishes or resets it. A manual maintenance pipeline purges old history and control-table rows (6 months in the preprod settings).</p>`,
    tip: 'Mention the stale-flag risk yourself; it shows you have run this in production.'
  },
  't19-04': {
    s: 'All three. Five timer pipelines start things (weekly, intra-day, outbound, the monthly flag, and a B2B failure check that is skipped in preprod). Inside a batch most steps chain on success events, and some steps are started by API calls from a previous pipeline, for example the polling step starting the batch.',
    a: `<ul>
<li><b>Timers (cron, UTC)</b>: weekly Saturday 03:30 (<code>30 3 * * 6</code>), intra-day every 4 hours at ten past (<code>10 */4 * * *</code>), outbound at 06:00 and 20:00 (<code>0 6,20 * * *</code>), 00:00 on the 1st of each month for the month-first-day flag (<code>0 0 1 */1 *</code>), and a B2B failure check every 10 minutes (skipped in the preprod backup).</li>
<li><b>Events</b>: most pipelines trigger on <b>PipelineSuccess</b> of their upstream. Where a step needs several upstreams, the event uses <b>All</b> within the event window (360 minutes in our config). Failure mails trigger on <b>PipelineFailure</b> with <b>Any</b> over a list of pipelines.</li>
<li><b>API calls</b>: an ExecuteAPI transformer posts to the Int3 execute endpoint with the tenant id and pipeline name. Used by the polling steps, the gate logic, and the rerun helpers (which call the rerun-latest-run endpoint).</li>
<li><b>Manual</b>: GraphCube pipelines on the receiving end of a Push connector run as part of their orchestrator, so they show as Manual.</li>
</ul>`,
    tip: 'Explain why API triggers were used: conditional starts (only if free) are easier in code than in event wiring.'
  },
  't19-05': {
    s: 'Snowflake exposes a signal view with a data-ready timestamp per feed. Before the pull, a PySpark step reads it, keeps only the feeds due for that batch from a cadence table, and compares each timestamp with the last batch id. Feeds not refreshed are logged and emailed.',
    a: `<ol>
<li>Read the signal view from Snowflake (same key-pair connection as the pull).</li>
<li>Append the raw rows to a signal history Delta table tagged RAW.</li>
<li>Inner-join with the cadence control table (for weekly: batch category WEEKLY and the Saturday flag) and log them as FULL.</li>
<li>Read the last batch id (written by the previous batch end step), convert it to a timestamp, and find feeds whose data-ready time is not after it. Log them as NOT REFRESHED.</li>
<li>Pass the not-refreshed list as JSON to an Email transformer.</li>
</ol>
<p>For the weekly batch it <b>warns but does not stop</b>. For the intra-day batch the same idea works at dealer level: a dealer signal view gives the dealers with new inventory or PO data, and if the list is empty the batch ends.</p>`,
    tip: 'Say you would make it a hard stop for critical feeds; it shows judgement beyond what was built.'
  },
  't19-06': {
    s: 'We did not use Int3 Snowflake data nodes for the main pull. A PySpark transformer reads Snowflake with the Spark connector using key-pair auth, runs the query, and writes parquet to the data lake. An iterator pipeline runs it once per view.',
    a: `<ul>
<li><b>Iterator</b>: the pull pipeline iterates over a list parameter of feed names, so Int3 creates one run per view.</li>
<li><b>Lookup</b>: each run finds its entry (query and output folder) in a query-list parameter.</li>
<li><b>Auth</b>: the encrypted private key and passphrase are protected system-defined local values. The code decrypts the key and passes it in the connector options.</li>
<li><b>Session</b>: <code>preactions</code> set the session timezone to GMT and fixed timestamp output formats so dates are consistent.</li>
<li><b>Read</b>: <code>spark.read.format("net.snowflake.spark.snowflake").options(...).option("query", sql).load()</code></li>
<li><b>Write</b>: overwrite parquet into the feed folder under the IN area, with <code>maxRecordsPerFile</code> of 2,000,000 (the intra-day inventory pull uses 2,000; the intra-day PO pull uses 2,000,000).</li>
<li><b>Check</b>: read the files back and log the row count.</li>
</ul>
<p>Older Snowflake-to-IN Pull connectors are still in the workspace, but each is set to skip.</p>`,
    tip: 'Explain why: full SQL control, parallelism through the iterator, and consistent timestamps.'
  },
  't19-07': {
    s: 'The queries lived in code: a Python step builds a list of name, query and output folder for every feed, fills in date windows, and saves it to the batch param set with updateparam. To change a query you edit that step, not a data node.',
    a: `<ul>
<li>9 of the 24 queries are <code>SELECT *</code> on a view. The rest list columns and convert dates to text in a fixed format, and one deliberately blanks a column that was removed from the view.</li>
<li><b>Date window</b>: two forecast feeds get a start and end date: from the 1st of the batch month to the end of a 24-month window that includes the current month, or 25 months when the monthly flag is on. The inventory and PO feeds use only the end date.</li>
<li>The step writes two params: the full query list and the list of feed names that the iterator loops over.</li>
<li>For the intra-day batch, a similar step adds a dealer filter to the base inventory and PO queries using the dealer lists from the signal check.</li>
</ul>
<p>Risk: a query change is a code change in a pipeline, so it needs the same care as any deployment (backup, publish, test run).</p>`,
    tip: 'Mention that you would move queries to a control table if you rebuilt it, so changes need no republish.'
  },
  't19-08': {
    s: 'Each feed had an IN pipeline: read the parquet, align columns to the configured field list, run the configured validations (in our project mostly data type and format, because no business-feed IN field was marked mandatory), write errors to IN_Error_Info, overwrite the In_ Delta table, and log the row count in BatchDetailsNew.',
    a: `<ol>
<li>Convert all columns to string, then align to the configured field list with a library function (it is understood to add missing columns and drop extra ones; the function code is not in the backup). <em class="uv">(not in the source docs, verify)</em></li>
<li>Optional preValidate user exit.</li>
<li>Add <code>record_id</code> and <code>is_valid = 1</code>.</li>
<li>Mandatory → data type → parser (formats) → master data. Each check only acts on the fields configured for it. <b>In our project 27 of the 29 IN pipelines had no mandatory field</b> (the two that did are control tables), and the business feeds had no master data or duplicate check at IN. So IN mainly landed the data and checked types and formats. The strict rules (mandatory keys, master data, duplicates) were enforced in <b>ODM</b>.</li>
<li>Union the error frames and append to <code>IN_Error_Info</code> with the batch id.</li>
<li>Optional postValidate user exit, then overwrite <code>In_&lt;entity&gt;</code>.</li>
<li>Insert the total row count and task times into <code>BatchDetailsNew</code>. Error and warning counts are only written to the log.</li>
</ol>
<p>Why? [Your explanation: for example, keeping IN close to the source and the business rules in one place (ODM).] <em class="uv">(not in the source docs, verify)</em></p>
<p>Rows are <b>flagged, not removed</b>: <code>is_valid</code> is 1 (valid), -1 (warning) or -2 (error). ODM reads only 1 and -1.</p>`,
    tip: 'The flag-not-delete detail is a good differentiator; mention it.'
  },
  't19-09': {
    s: 'ODM reads valid IN rows, casts to the target schema and applies business rules: defaults for blanks, time buckets, per-dealer refresh for inventory, derived tables, and the mandatory-key, master data and de-duplication checks, which in our project lived in ODM rather than IN.',
    a: `<ul>
<li><b>Defaults</b>: in customer demand a blank model becomes "Undefined".</li>
<li><b>Time buckets</b>: customer demand gets quantity columns for invoices 0-12, 13-24 and 25-36 months before the run date.</li>
<li><b>Batch-aware timestamps</b>: the inventory extract timestamp is cut to a date for weekly and intra-day runs; B2B runs use the batch date instead.</li>
<li><b>Per-dealer refresh</b>: for intra-day and B2B inventory, delete the affected dealer-store rows, then insert the new ones.</li>
<li><b>Derived tables</b>: a second ODM pass builds supersession from-to chains and component forecast attributes such as risk severity and reman/seed flags.</li>
<li><b>Splits</b>: one feed split into several ODM targets (for example part points 1-5).</li>
<li><b>Checks</b>: master data (part, dealer, location must exist) and duplicates ("Reject All Duplicates Except 1").</li>
</ul>
<p>Errors go to <code>ODM_Error_Info</code>; row counts to <code>BatchDetailsNew</code>.</p>`,
    tip: 'Pick one rule and explain why the business needed it; that beats listing all of them.'
  },
  't19-10': {
    s: 'The signal check returned the list of dealers with new data. That list filtered the Snowflake query. For inventory we deleted those dealer-stores\u2019 existing ODM rows and inserted the new ones; for PO the rows for those dealers were appended. Other dealers were untouched.',
    a: `<ol>
<li>Signal check → dealer lists for inventory and PO saved to the intra-day param set; separate steps build IBPL filters for the downloads.</li>
<li>Pull: base query + <code>WHERE DEALER_ENTERPRISE_CODE IN (...)</code> → parquet in the intra-day IN folder.</li>
<li>Merged IN+ODM pipeline: validate, then for inventory <code>DELETE FROM ODM_... WHERE Location IN (...)</code> using the dealer-store list table for this batch, then insert. The PO pipeline joins to the dealer list and appends; no delete step was found in the backup.</li>
<li>LSU in two flavours: a normal load and a net-change load, then the GraphCube pipelines.</li>
<li>Post-load procedures run only for the changed dealers (net-change versions), or are skipped if nothing changed.</li>
</ol>
<p>Inventory and PO streams run in parallel; reconciliation, archive and a summary mail follow.</p>`,
    tip: 'Call it "delete-and-insert by business key" and explain why it is idempotent.'
  },
  't19-11': {
    s: 'Net-change LSU pipelines compare the current result with the last loaded state, read from an LSD download of GraphCube. A full-row EXCEPT gives new or changed rows; in the intra-day inventory version, keys missing from the current run are also sent as nulls to clear them.',
    a: `<ol>
<li>Build the full current LSU dataframe.</li>
<li>Keep values set in the UI where needed (for example a customer access level already in GraphCube wins).</li>
<li><code>current EXCEPT last_run</code> on all columns → new or changed.</li>
<li>Intra-day inventory: keys in last_run but not in current → rows with null values (delete signal). The weekly sales-domain version only sends new or changed rows.</li>
<li>Upload only those rows. The "last run" is the LSD download, so it is refreshed from GraphCube by the download step, not by the LSU step.</li>
</ol>
<pre>SELECT * FROM current_run
EXCEPT
SELECT * FROM last_run;</pre>
<p>Column order and types must match on both sides.</p>`,
    tip: 'Always mention the deleted-keys part.'
  },
  't19-12': {
    s: 'Three ways: null-out procedures before the weekly load, net-change pipelines that send disappeared keys as null rows, and deletion-indicator LSU pipelines that set a Deletion Indicator attribute on dimension members.',
    a: `<ul>
<li><b>Null-out</b>: before the weekly loads, null-out procedures clear old data (dealer BOM, component forecast, associations, inventory, PO and more) so the fresh load fully replaces it. Each one first checks the valid-record count saved by the threshold step for that feed.</li>
<li><b>Net change</b>: deleted keys go as nulls (intra-day inventory).</li>
<li><b>Deletion indicator</b>: 7 pipelines (parts, submitted part, location, sales domain, equipment, facing DC, component code). They send Deletion Indicator = false for every member still found in the current LSU tables or in the BOM, inventory and PO downloads. How the other members get true is not in the backup. <em class="uv">(not in the source docs, verify)</em></li>
<li>Members are flagged rather than deleted from dimensions. [Your explanation of why.]</li>
</ul>`,
    tip: 'Say why you do not delete dimension members: referential safety and history.'
  },
  't19-13': {
    s: 'Because each fact source brings its own members. The Item dimension is loaded by 12 per-source LSU pipelines (main parts, inventory, open PO, dealer BOM, demand and so on), plus a net-change and a deletion-indicator pipeline, so any part used by a fact is in the dimension before the fact loads.',
    a: `<ul>
<li>The case study rule is to upload dimension files before fact files, so every dimension member a fact uses is loaded first.</li>
<li>One LSU per source keeps each load small and lets a fact\u2019s dimension members load in the same subject-area flow.</li>
<li>The same pattern applies to sales domain, equipment, submitted part, site and location.</li>
<li>Order: dimension LSU pipelines → fact LSU pipelines, enforced by gate pipelines.</li>
</ul>`,
    tip: 'Link it to the rule "dimensions before facts".'
  },
  't19-14': {
    s: 'After loading, ExecuteQuery transformers run GraphCube procedures and plugins: BOM explosion and final forecast, consensus forecast, supply collaboration, inventory and risk, exceptions and priority scores, KPIs and UI dashboards.',
    a: `<ul>
<li><b>Prepare</b> (before load): null-out and copy-last-cycle procedures, time rollover.</li>
<li><b>Forecast</b>: BOM calculation for the final forecast, build-plan BOM explosion, consensus forecast, lag forecasts (monthly), auto-approval of customer piece-part forecasts.</li>
<li><b>Supply</b>: populate supply collaboration data, a master graph plugin.</li>
<li><b>Risk</b>: inventory and supply-risk updates, lead-time based calculations.</li>
<li><b>Exceptions</b>: variance, exceptions and priority scores, auto-close of escalations.</li>
<li><b>Reporting</b>: KPI computation, dashboard refresh, customer access picklists.</li>
</ul>
<p>The intra-day batch runs "net change" versions of the same steps for the changed dealers.</p>`,
    tip: 'Make clear integration owns running and monitoring these, while the logic belongs to the solution team.'
  },
  't19-15': {
    s: 'Dealers were mapped into 5 sets, and each set into dealer groups. Each set had one iterator pipeline that ran the chain of post-load procedures for one dealer group at a time, so the 5 sets ran in parallel and a failure only affected one set.',
    a: `<ul>
<li>A parameter step reads a dealer-group mapping table (set number, group number, save flag) and writes each set\u2019s groups to a param set. New dealers are added to set 1 as new groups.</li>
<li>Per set: start → iteration start (pick the current group) → the procedure pipeline (13 ExecuteQuery procedures in a chain, iterating over the group\u2019s dealers) → check whether this group needs a save → next group or end.</li>
<li>Common steps that must run once run before or after the sets.</li>
<li>Failure mails cover these pipelines. Separate rerun helpers listen for the failure of some parameter steps and call the rerun-latest-run API.</li>
</ul>
<p>Benefits: shorter run time, smaller GraphCube transactions, and you can rerun one set without repeating the others.</p>`,
    tip: 'Mention that the split balances run time against GraphCube load; more sets is not always faster.'
  },
  't19-16': {
    s: 'Two different flags. A timer at 00:00 UTC on the 1st set a month-first-day flag for the intra-day batch, but only when the 1st is a weekday. The weekly batch set its own monthly flag on the last Saturday of the month (or when Saturday is the last day of the month), which runs about nine monthly procedures and widens the pull window to 25 months.',
    a: `<ul>
<li><b>Month-first-day flag</b>: the timer pipeline checks that the date is the 1st and Monday to Friday, then sets a daily-process status parameter to 1 and updates the global status table.</li>
<li><b>Intra-day</b>: its start checks the flag; if set it runs the month-first-day process (time rollover, master month rollover, member update), then continues. Otherwise it skips straight on.</li>
<li><b>Weekly</b>: a step computes the monthly flag from the batch id. When it is on, the monthly procedures run and the date window becomes 25 months. A similar step sets a quarterly flag.</li>
<li>There were also older daily polling pipelines that only call each other and that no timer or event starts; they looked like a previous design kept on standby.</li>
</ul>`,
    tip: 'Running monthly work inside an existing batch avoids a separate schedule that could collide with it.'
  },
  't19-17': {
    s: 'Time rollover moves the planning "current" period forward. In the weekly batch an IBPL updatemember statement marks the new current day, and it runs before the downloads and loads so new data lands in the right buckets.',
    a: `<ul>
<li>Weekly: the time-rollover step runs after the monthly step and before the LSD downloads and LSU.</li>
<li>Monthly: a master month rollover runs in the month-first-day process, which is guarded by a flag.</li>
<li>Running it twice in one period would move time twice, which is why the monthly part is guarded by flags.</li>
</ul>`,
    tip: 'Mention the "exactly once" risk.'
  },
  't19-18': {
    s: 'After ODM we had error-threshold pipelines per key feed. Each calls a shared library function with the ODM table and batch id and saves the number of valid records to a parameter. Later null-out steps check that count, so old data is only cleared when the new feed has valid rows.',
    a: `<ul>
<li>The live threshold logic is inside the shared library, not in the backup. A test version in the workspace shows the idea: ODM errors for the batch / total rows, and fail above 5 percent.</li>
<li>The downstream chain (copy last cycle → null-out → gate → LSU) starts only on the threshold step\u2019s success, so a failed check stops that feed\u2019s load.</li>
<li>Null-out conditions such as "valid parts &gt; 0 and valid demand &gt; 0" use the saved counts.</li>
</ul>
<pre>with a as (select count(1) total from ODM_X),
     b as (select count(1) errors from ODM_Error_Info
           where batch_id = :batch and table_name = 'ODM_X')
select round(errors * 100 / total, 2) as error_percentage from a, b
-- test pipeline: raise an error if error_percentage &gt; 5</pre>`,
    tip: 'Say who decides to override: the business owner, not integration alone.'
  },
  't19-19': {
    s: 'We produced error-detail reports per feed, a reconciliation per interface (source rows in IN, errors, valid rows in ODM), and a runtime table per batch. Error details and reconciliation were also written back to Snowflake.',
    a: `<ul>
<li><b>Error details</b>: built from IN_Error_Info and ODM_Error_Info by batch id into an error-details Delta table, then written to a Snowflake table.</li>
<li><b>Reconciliation</b>: per interface, source count (IN rows for the batch), error count and target count (valid ODM rows) into a reconciliation Delta table, then appended to a Snowflake table.</li>
<li><b>Runtime details</b>: pipeline times per batch saved to a runtime Delta table.</li>
<li><b>Summary mail</b>: sent at the end of each batch.</li>
</ul>`,
    tip: 'Show that reconciliation is how you prove the load is complete, not just successful.'
  },
  't19-20': {
    s: 'The global batch status table holds the live state, a history table keeps each batch\u2019s events, BatchDetailsNew holds row counts per pipeline, and emails go out at start, trigger, abort, failure and end.',
    a: `<ul>
<li>Status and history tables in the EKG Delta schema.</li>
<li>BatchDetailsNew: row count and task times per pipeline and batch.</li>
<li>Param sets also record polling status and the current poll count.</li>
<li>Monitor Logs for the run-level view.</li>
</ul>`,
    tip: 'Mention you can answer "what is running right now" with one query.'
  },
  't19-21': {
    s: 'At the end: final backup, reset access control, then tenant active and archive in parallel (to Archive/Weekly_Batch/<batch_id>), the summary mail, the batch end step that clears the status flag and records this batch id, and finally the runtime details.',
    a: `<ul>
<li>The archive step takes the IN, LSU, LSD and LSU bad-record folders (plus a few batch folders) into the batch archive folder. Whether the files are moved or copied is not stated in the docs. <em class="uv">(not in the source docs, verify)</em></li>
<li>Aborted intra-day runs archive to a folder with an "_Aborted" suffix.</li>
<li>Clearing the status flag is what lets the next batch start; the recorded batch id is the baseline for the next freshness check.</li>
</ul>`,
    tip: 'Point out that the order matters: the status is cleared only after archive and tenant activation.'
  },
  't19-22': {
    s: 'An outbound batch ran twice a day (06:00 and 20:00 UTC). It produced dealer BOM, dealer inventory and build plan files from GraphCube downloads, and an end step waited for all three. A separate PAB report ran at the end of the weekly batch.',
    a: `<ul>
<li>Timer → start → three outbound pipelines in parallel → an end step with an "All" dependency on the three.</li>
<li>Each outbound can also write to Snowflake through a write-enabled store, controlled by a true/false parameter (all false in both backups).</li>
<li>B2B inbound files had their own groups with the same IN/ODM pattern and data stats.</li>
<li>The newer preprod backup adds one more Snowflake store and test pipelines for writing back.</li>
</ul>`,
    tip: 'Explain how you avoid sending partial files: the end step only fires when all complete.'
  },
  't19-23': {
    s: 'Each outbound feed has an "update processed flag" step that runs after the Snowflake write. It marks the processed inbound batches in an ad-hoc batch status table, so the next run only picks up new ones.',
    a: `<ul>
<li>Pattern: find batch ids for that business object that are complete and not yet processed → write the outbound → set <code>Is_Outbound_Processed = 1</code> for those batch ids.</li>
<li>The flag must be updated only after a successful write; otherwise a failure leaves sent batches unflagged and they are sent twice.</li>
<li>The step is inside the outbound pipelines in both backups; the preprod backup also has standalone Manual versions for BOM, inventory and build plan.</li>
</ul>`,
    tip: 'Link it to exactly-once delivery.'
  },
  't19-24': {
    s: 'The template was a Python pipeline driven by a param set: a whitelist of pipelines to retrigger, the ones already retriggered, batch-active flags, a mail list and the names of three mail pipelines. It reruns failed pipelines once and emails what it did. In our tenant it was Manual, its flags were off, and it was not wired in.',
    a: `<ul>
<li><b>Params</b>: to-be-retriggered list, already-retriggered list, batch-active flags, latest rerun, mail list and three mail pipeline names. The set also has not-to-be-retriggered and pipeline-group lists that the code does not use.</li>
<li><b>Logic</b>: read the execution view → failed pipelines in default batches that ended in the last 30 minutes → skip if already retriggered or not on the whitelist → call the rerun-latest-run API → record it → email "retriggered", "skipped as not necessary" or "skipped as already triggered".</li>
<li><b>Guard</b>: a pipeline is retried only once while it stays in the already-retriggered list, which prevents loops.</li>
<li>It came from another project\u2019s template, so its whitelist still named that project\u2019s pipelines.</li>
</ul>`,
    tip: 'Be honest it was not live yet; then explain what you would check before enabling it.'
  },
  't19-25': {
    s: 'We had Spark param sets from extra-small to extra-large. The default was 8 GB driver and executors with 2-6 dynamic executors; about 30 heavy or light pipelines picked a specific size, the rest used the default.',
    a: `<table>
<tr><th>Size</th><th>Driver</th><th>Executor</th><th>Executors</th></tr>
<tr><td>XSmall</td><td>1g / 1 core</td><td>1g x 1</td><td>1 (no dynamic allocation)</td></tr>
<tr><td>Small</td><td>2g / 1</td><td>2g x 2</td><td>1-2</td></tr>
<tr><td>Medium</td><td>4g / 2</td><td>4g x 2</td><td>2-4</td></tr>
<tr><td>Large / default</td><td>8g / 2</td><td>8g x 2</td><td>2-6</td></tr>
<tr><td>XLarge</td><td>12g / 4</td><td>12g x 4</td><td>2-10</td></tr>
</table>
<p>One thing to check: in the batch-tenant backup the default set pointed to a different Conda environment path than the medium, large and extra-large sets.</p>`,
    tip: 'Mention dynamic allocation and that bigger is not always faster.'
  },
  't19-26': {
    s: 'Over 100 runtime param sets drove behaviour: batch ids, dealer lists, Snowflake queries, flags, mail lists and polling limits. Steps updated them at runtime with updateparam, and later steps read them with the {{alias.param}} syntax.',
    a: `<ul>
<li>Batch sets: batch id, polling counts, status, interface lists, monthly flag, query list.</li>
<li>Intra-day set: dealer lists and IBPL filters.</li>
<li>EKG sets: batch information, folder information, user exit values, mail information.</li>
<li>Connection details set (Snowflake options); the key and passphrase are protected system-defined values.</li>
<li>Debugging tip: always check the parameter values a run used, not just the code.</li>
</ul>`,
    tip: 'Say parameters were the "state" of the batch.'
  },
  't19-27': {
    s: 'The newer pre-production backup has the same design but its own data stores, an extra Snowflake store for testing outbound writes, the auto-retrigger template, standalone outbound-flag pipelines, and more test pipelines. Its polling values also differ from the older backup.',
    a: `<ul>
<li>Same 80 groups; 1,242 pipelines in the older backup, 1,253 in the newer one.</li>
<li>Newer: auto-retrigger template, standalone outbound processed-flag pipelines, an extra Snowflake store.</li>
<li>Removed: a historical-load group and a separate daily backup group.</li>
<li>Different values: tenant names in mail subjects, store connections, polling attempts (for example intra-day 5 minutes x 12 in the newer backup, 1 x 1 in the older one).</li>
</ul>`,
    tip: 'Use this to show you understand environment promotion.'
  },
  't19-28': {
    s: 'The generated code imported diref_lib (the validators) and ekg_user_exits_lib (user exits and batch helpers like checking batch status). They are installed packages, not part of the backup, so changing a rule may mean changing the library.',
    a: `<ul>
<li>diref_lib: mandatory, data type, parser, master data, duplicate checks, column alignment.</li>
<li>ekg_user_exits_lib: preValidate, postValidate, staging and join queries, plus batch helpers (batch status, error threshold).</li>
<li>Where they are installed (for example the Conda environment) is not shown in the backup. <em class="uv">(not in the source docs, verify)</em></li>
<li>Version them carefully: a library change affects every pipeline at once.</li>
</ul>`,
    tip: 'Mention the risk that a package import does not carry these libraries.'
  }
});
