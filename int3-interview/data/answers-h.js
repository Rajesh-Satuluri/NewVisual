window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't20-01': {
    s: 'The intra-day polling sees another batch marked as running in the global batch status table, waits, and aborts after the maximum poll attempts. Usually the weekly batch is still running or failed without clearing its status flag. I confirm in the status table and Monitor Logs, finish or properly close the blocking batch, and only then let the intra-day runs continue.',
    a: `<p><b>Likely causes (most to least common)</b></p>
<ol>
<li>The <b>weekly batch is genuinely still running</b> (it runs Saturday morning UTC and can take many hours), so every 4-hourly intra-day poll waits and then aborts. This is by design.</li>
<li>The weekly (or an ad-hoc) batch <b>failed mid-way</b>. The status flag is set at batch init and only cleared at the batch end step, so it is stuck on "running".</li>
<li>A previous intra-day run failed and left its own status set, or a manual test run set the flag.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Data Explorer: <code>SELECT * FROM &lt;global batch status table&gt;</code> and the history table ordered by batch id, to see which batch is flagged and since when.</li>
<li>Monitor Logs: the check-status and trigger-or-wait-or-abort pipelines of the intra-day polling. Task Logs print the status they read and the poll count.</li>
<li>Monitor Logs for the weekly chain: is anything running, or is the last run red?</li>
</ul>
<p><b>Fix now</b>: if the weekly batch is running, do nothing; the aborts are expected. If it failed, recover it (rerun from the failed step) so it reaches its end step and clears the flag. Only reset the flag manually with the team's agreed procedure.</p>
<p><b>Prevent</b>: alert when a status flag has been "running" longer than the normal batch duration, and have the failure path of each batch update the status table.</p>`,
    tip: 'Say clearly that the aborts are a protection mechanism working as designed. The real question is why the other batch has not cleared its flag.'
  },
  't20-02': {
    s: 'I read the failure email to find the failed ODM pipeline, open its Task Logs, and fix the cause. If I changed code I republish. Then I rerun that pipeline from the failed step so its success event fires and the chain continues. I watch the next steps start, and make sure the batch reaches its end step so the tenant is active again and the status flag is cleared.',
    a: `<ol>
<li><b>Identify</b>: the weekly failure emails name the failed pipeline. In Monitor Logs, expand the red run and open the Task Logs of the PySpark operator. Search for <code>Traceback</code>.</li>
<li><b>Check the impact</b>: the tenant is inactive (set at the start), the batch status flag says running, and the intra-day batch will start aborting. Planners cannot work until the batch ends, so tell them.</li>
<li><b>Find the cause</b>: bad data (check <code>IN_Error_Info</code> / <code>ODM_Error_Info</code> for the batch id), a code change, Spark resources, or a missing upstream table.</li>
<li><b>Fix</b>, and <b>Publish</b> the pipeline if code changed.</li>
<li><b>Rerun</b> the failed pipeline. It keeps the same batch id and parameters, and its success event triggers the downstream steps.</li>
<li><b>Watch</b> the next pipelines start. If a downstream step waits for <b>All</b> its upstreams and you are outside the 360-minute event window, execute it manually.</li>
<li><b>Close</b>: confirm the batch reaches the end, so the tenant is active, the status is cleared, files are archived and the summary mail is sent.</li>
</ol>
<p>Restart the whole batch only if partial data must be discarded. That creates a new batch id and repeats the backup and the Snowflake pull.</p>`,
    tip: 'Mention the business impact first (tenant inactive, intra-day blocked). Interviewers like candidates who think about users, not just logs.'
  },
  't20-03': {
    s: 'In our design the freshness check warns but does not stop the batch, so it runs anyway. I look at which views are stale. If they are non-critical, the batch reloads last week\'s data for them, which is acceptable. If a critical feed is stale, I talk to the source team and the planning lead and decide whether to delay or rerun that interface later.',
    a: `<p><b>How the check works</b>: before the pull, the batch reads a signal view in Snowflake that holds a data-ready timestamp per interface. It keeps only the interfaces due for this cadence and compares each timestamp with the time in the last batch id (written by the previous batch end step). Stale ones are written to a signal history table and listed in an email.</p>
<p><b>Confirm</b></p>
<ul>
<li>The signal-check email, or Data Explorer: <code>SELECT * FROM &lt;signal history table&gt; WHERE batchid = '&lt;id&gt;' AND type = 'NOT REFRESHED'</code>.</li>
<li>Ask the source team whether their job failed or is just late.</li>
</ul>
<p><b>Decide</b></p>
<ul>
<li><b>Non-critical master data</b> (a slowly changing dimension): run. Reloading the same data is harmless because IN and ODM overwrite.</li>
<li><b>Critical facts</b> (inventory, open orders, forecasts): agree with the business. Options are to delay the batch, or let it run and re-load that interface later in a controlled re-run.</li>
</ul>
<p><b>Prevent</b>: agree an SLA with the source team, and consider making the check blocking for a short list of critical feeds.</p>`,
    tip: 'Show that you treat this as a business decision with the planners, not only a technical one.'
  },
  't20-04': {
    s: 'That is usually expected: the intra-day batch first checks which dealers have new inventory or open-order data. If no dealer has new data since the last run, it goes straight to the end step without loading anything. I confirm in the signal check task logs and the dealer list parameter.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li><b>No new dealer data</b>: the signal check found no dealers with a data-ready timestamp newer than the last run. The end-or-continue step then ends the batch. This is normal.</li>
<li>The source refresh is <b>late</b>, so the timestamps were not updated yet.</li>
<li>The <b>last-run signal snapshot</b> used for comparison is wrong (for example after a manual or aborted run). The intra-day check compares the current dealer signal rows with the snapshot saved by the previous run, so nothing looks new.</li>
<li>The cadence configuration excludes the interface for this time slot.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Task Logs of the init and signal check step: they print the raw signal rows, the filtered rows and the resulting dealer lists.</li>
<li>The batch parameter set: the inventory and open-order dealer list values written by that step.</li>
<li>The signal history table rows for that batch id.</li>
</ul>
<p><b>Fix</b>: if data really is late, the next 4-hourly run picks it up. If the last-run snapshot is wrong, correct it with the team\'s procedure.</p>
<p><b>Prevent</b>: include the dealer counts in the summary email, so "no data" is visible and not mistaken for a failure.</p>`,
    tip: 'Distinguish "batch ended early by design" from "batch failed". Many candidates assume every short run is a bug.'
  },
  't20-05': {
    s: 'The pull decrypts an encrypted private key, stored as a protected system-defined value, with a passphrase, then connects with key-pair auth. A decryption error means the key payload or the passphrase is wrong, truncated or was rotated. I check with the admin, update the protected values, and rerun the pull.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li>The <b>key or passphrase was rotated</b> in Snowflake and the protected parameters were not updated.</li>
<li>The key value was pasted <b>incomplete</b> or with extra line breaks or headers. The code adds the PEM header itself, so a value that already has a header breaks it.</li>
<li>Values were <b>not resolved</b> after a package import: secrets such as data store passwords show up as unresolved entities and must be entered again.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Task Logs of the pull iteration show the "key decryption failed" message before any Snowflake call.</li>
<li>Unresolved Entities view after any recent import.</li>
<li>If decryption works but login fails, it is a Snowflake-side issue: the public key on the user, the role or the warehouse.</li>
</ul>
<p><b>Fix now</b>: ask the person who owns the credentials to update the protected key and passphrase values (never paste them into code or emails), then rerun the failed pull iterations.</p>
<p><b>Prevent</b>: track key expiry dates, rotate with a checklist that includes updating the Int3 protected values in every tenant, and test the connection in the test tenant first.</p>`,
    tip: 'Never suggest hard-coding a key, even as a quick fix. Mention protected parameters by name.'
  },
  't20-06': {
    s: 'I follow that dealer through the layers for the run: was it in the dealer list from the signal check, did the Snowflake pull return its rows, did IN/ODM reject them, did ODM delete its old rows but insert nothing, and did the LSU and net-change step send them to GraphCube. The usual culprit is the delete-and-insert by dealer combined with rows rejected by validation.',
    a: `<p><b>Trace the dealer layer by layer</b></p>
<ol>
<li><b>Dealer list</b>: was the dealer in the run\'s inventory dealer list? If not, the source did not flag new data for it.</li>
<li><b>Pull</b>: the pull query is filtered to the dealer list. Check the row count in the pull Task Logs.</li>
<li><b>IN validation</b>: <code>SELECT * FROM IN_Error_Info WHERE batch_id = '&lt;id&gt;'</code> filtered to that dealer. Mandatory, datatype, master-data or duplicate failures?</li>
<li><b>ODM</b>: for intra-day inventory, ODM first <b>deletes all existing rows for the listed dealer-stores</b>, then inserts the new valid rows (the PO stream only appends). If every new row was rejected, the dealer ends up with nothing. That explains "missing".</li>
<li><b>LSU / net change</b>: in the inventory net-change step, keys that disappeared are sent as null rows, which clears them in GraphCube.</li>
<li><b>Post-load procedures</b>: did the procedure set for that dealer run?</li>
</ol>
<p><b>Fix</b>: correct the source or the rule and re-run for that dealer. In an emergency, re-load the previous good data.</p>
<p><b>Prevent</b>: an error threshold per dealer: if all rows for a dealer fail, skip the delete for that dealer and alert.</p>`,
    tip: 'Name the delete-and-insert risk explicitly. It shows you understand how incremental designs fail.'
  },
  't20-07': {
    s: 'An LSU failure means that entity did not reach GraphCube, and anything that depends on it, such as facts after a dimension and the post-load procedures, will not start. The tenant stays inactive. I fix the cause, rerun the LSU pipeline (its push connector then uploads the file), and check the downstream steps start.',
    a: `<p><b>Impact</b></p>
<ul>
<li>The LSU pipeline produces the load-ready file and pushes it to GraphCube through a connector. If it fails, that dimension or measure group is not updated.</li>
<li>Dimensions load before facts and the gate pipelines wait on them, so a failed dimension LSU stops its fact loads from starting.</li>
<li>Post-load procedures and the batch end wait on it, so the tenant stays inactive.</li>
</ul>
<p><b>Confirm the cause</b></p>
<ul>
<li>Which operator failed? The PySpark step (code, data, Spark) or the upload step (GraphCube rejected rows, timeout, missing members).</li>
<li>Upload errors: check the upload task log for rejected rows or member errors. For timeouts, raise the API timeout workspace parameter.</li>
<li>Net-change LSUs also depend on the last-run (LSD) copy being available.</li>
</ul>
<p><b>Fix and recover</b>: fix, republish if code changed, then <b>Rerun</b>. Confirm the GraphCube pipeline and the downstream LSUs start. If they wait on an "All" dependency outside the event window, execute them manually.</p>
<p><b>Prevent</b>: failure emails on every LSU, and a pre-check that dimension members exist before fact loads.</p>`,
    tip: 'Separate "the Spark step failed" from "the GraphCube upload failed". They have different fixes.'
  },
  't20-08': {
    s: 'The weekly batch sets the tenant inactive at the start and only reactivates it at the end, so a failure leaves planners locked out. Best fix is to recover the batch so it reaches its end step. If we decide to abandon the run, I run the set-tenant-active step manually, clear the batch status through the agreed procedure, and tell the planners.',
    a: `<p><b>Why it happens</b>: the batch sets the tenant inactive and takes a tenant backup before loading. Reactivation is one of the last steps. Any failure in between leaves it inactive.</p>
<p><b>Decide quickly</b></p>
<ul>
<li><b>Recoverable soon</b>: rerun from the failed step and let the batch finish normally. Everything is cleaned up by the end steps.</li>
<li><b>Not recoverable today</b>: run the set-tenant-active step on its own (or the pipeline that contains it), reset the batch status flag following the team\'s procedure, archive or clean the working folders, and email the planners about which data is current.</li>
</ul>
<p><b>Confirm</b>: the tenant state in the platform, the batch status table, and Monitor Logs for the end steps.</p>
<p><b>Prevent</b></p>
<ul>
<li>A failure path that always reactivates the tenant after a set time, or at least alerts loudly.</li>
<li>A runbook with exact steps for "abandon batch".</li>
<li>A 30-60 second delay between set-inactive and the backup, to avoid backup failures in the first place.</li>
</ul>`,
    tip: 'Mention that you would communicate with the planners. Leaving a tenant locked is a business outage.'
  },
  't20-09': {
    s: 'A monthly timer sets a flag at 00:00 UTC on the first of the month, but only if the 1st is a weekday, and the next intra-day batch reads it to run the month-first-day process. If it did not run, either the 1st was a weekend, the timer did not fire, the flag was not set, or the intra-day batch that should consume it did not run or failed. I check the timer run, the flag value, and the intra-day run logs, then run the process manually in a quiet window.',
    a: `<p><b>Where it can break</b></p>
<ol>
<li><b>Timer</b>: the monthly pipeline (cron on day 1, UTC) did not run, for example it was unpublished or disabled. Check Scheduling Info and Monitor Logs.</li>
<li><b>Weekday rule</b>: the timer pipeline only sets the flag when the 1st is Monday to Friday; on a weekend it ends without setting it. (The weekly batch has its own monthly flag and month-first-day steps.)</li>
<li><b>Flag</b>: it ran but did not update the daily-process status parameter, or something reset it.</li>
<li><b>Consumer</b>: the intra-day batch that checks the flag aborted (because the weekly batch was running), ended early, or failed before the daily-process step.</li>
<li><b>Branch</b>: the conditional step read the flag but took the skip branch.</li>
</ol>
<p><b>Confirm</b>: Monitor Logs of the timer pipeline, the parameter value in Param Sets, and the Task Logs of the daily check step in the intra-day run (it prints the flag it read).</p>
<p><b>Fix now</b>: set the flag again and let the next intra-day run pick it up, or execute the month-first-day process directly, outside a running batch.</p>
<p><b>Prevent</b>: alert if the flag is still set a few hours after the 1st, and log the month rollover result in the summary email. Remember UTC: "the 1st" in UTC may be the previous evening locally.</p>`,
    tip: 'Walk through it as producer (timer), message (flag) and consumer (intra-day batch). It shows structured debugging.'
  },
  't20-10': {
    s: 'Most likely the two runs overlapped or the second run used an append-mode write, so the dealer\'s rows were inserted twice instead of delete-then-insert. It can also be a source sending duplicates that the duplicate rule keeps. I check the batch ids on the rows, the run times in Monitor Logs, and the write modes and duplicate settings.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li><b>Overlapping runs</b>: a manual run started while a scheduled run was active. Both deleted the dealer, then both inserted. The polling and status flag normally prevent this, but manual executions bypass polling.</li>
<li><b>Write mode</b>: a custom step appends to a Delta table where it should replace the dealer\'s slice, or the delete step was skipped or failed silently.</li>
<li><b>Source duplicates</b>: Snowflake returns the same key twice and the duplicate rule is set to keep them, or the key definition is too narrow.</li>
<li><b>Auto-retrigger</b> re-ran an insert step without its delete step.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Group the ODM table by key for that dealer, with counts and the batch id or timestamp columns.</li>
<li>Monitor Logs: start and end times of both runs. Did they overlap?</li>
<li><code>BatchDetailsNew</code> row counts for both batch ids.</li>
</ul>
<p><b>Fix</b>: re-run the dealer cleanly (delete and insert), then re-run its LSU/net change.</p>
<p><b>Prevent</b>: always start batches through the polling entry point, make ODM writes idempotent per dealer (delete-insert or MERGE in one step), and set duplicate handling to keep one.</p>`,
    tip: 'Mention idempotency. A step that can be re-run safely is the root fix for most duplicate problems.'
  },
  't20-11': {
    s: 'After the Snowflake write, each outbound marks the inbound batches it covered as processed in a batch status table. If the file went twice, either the flag update failed after the first send, the outbound pipeline was rerun manually, or two outbound runs overlapped. I check the processed-flag step logs, the run history, and the outbound folder timestamps.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li>The <b>update-processed-flag step failed</b> or was skipped after the file was written, so the next scheduled outbound run picked the same records again.</li>
<li>Someone <b>reran</b> the outbound pipeline, or the auto-retrigger did.</li>
<li>The outbound runs at fixed times twice a day and a run <b>overlapped</b> with a slow previous one.</li>
<li>The selection logic does not filter on the flag for one feed.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Monitor Logs for the outbound start, the file pipelines and the flag-update pipelines, with timestamps.</li>
<li>File Browser: the outbound folder, and the archive, to compare the two files.</li>
<li>Query the batch status table: are the batch ids for that business object still unprocessed?</li>
</ul>
<p><b>Fix</b>: tell the receiving team which file is the duplicate, correct the flags, and confirm the next run is clean.</p>
<p><b>Prevent</b>: write the file and update the flag as one logical unit (update the flag only after a confirmed write, and make the receiver idempotent with a file id), and guard against overlapping outbound runs.</p>`,
    tip: 'Say you would inform the receiving system owner straight away. Outbound mistakes affect another team.'
  },
  't20-12': {
    s: 'For the 9 of 24 source queries that are SELECT *, the new column is pulled into the parquet. The IN step aligns columns to its defined field list, which should drop anything not defined, so nothing breaks but the column is ignored. To use it, I add it to the IN, ODM and LSU field lists (in the Configurator if generated), map it to the GraphCube attribute or measure, regenerate or update, and test.',
    a: `<p><b>What happens today</b></p>
<ul>
<li>The Snowflake pull uses <code>SELECT *</code> for 9 of the 24 views, so for those the extra column lands in the IN parquet files.</li>
<li>The IN validation calls a column-alignment library function, understood to add missing defined columns and <b>drop undefined ones</b>. <em class="uv">(not in the source docs, verify)</em> The batch keeps working and the column is silently ignored.</li>
<li>If the source <b>renamed or removed</b> a column instead, mandatory or datatype checks fail, or the column comes through as null.</li>
<li>For queries with an explicit column list, the new column is not pulled at all.</li>
</ul>
<p><b>To use the column</b></p>
<ol>
<li>Agree the meaning, data type and target in the planning model with the functional team.</li>
<li>Add the field to the IN definition (validation rules), ODM (casting or business rule) and the LSU mapping. Use the EKG Configurator if the pipelines are generated, otherwise edit and mark them as high code.</li>
<li>Add the GraphCube attribute or measure if it is new (model change).</li>
<li>Update the pull query if it lists columns.</li>
<li>Test in the test tenant, then promote with a package.</li>
</ol>`,
    tip: 'Point out the silent-drop behaviour. It is a good example of "the batch is green but the data is not what you expect".'
  },
  't20-13': {
    s: 'I look at what failed and how much: which entity, which rule, how many rows versus the threshold, and whether it is a real data problem or a rule problem. If the source sent bad data, I stop and get it fixed. If it is a known, harmless issue, I get sign-off from the planning lead before overriding, document it, and rerun.',
    a: `<p><b>Investigate first</b></p>
<ul>
<li>Task Logs of the error-threshold pipeline: entity, error count, total count and threshold.</li>
<li><code>SELECT error_field, error_reason, count(*) FROM IN_Error_Info WHERE batch_id = '&lt;id&gt;' AND table_name = '&lt;entity&gt;' GROUP BY 1, 2</code> (and the same for ODM_Error_Info).</li>
<li>Compare with previous batches in <code>BatchDetailsNew</code>. Is this a spike or a trend?</li>
</ul>
<p><b>Decide</b></p>
<table>
<tr><th>Finding</th><th>Action</th></tr>
<tr><td>Source sent broken data (empty file, wrong format, mass nulls)</td><td>Do not override. Ask the source team to fix and re-send, then rerun.</td></tr>
<tr><td>A new valid code missing from master data</td><td>Load the master data, then rerun.</td></tr>
<tr><td>Known, low-impact issue and the business needs the data today</td><td>Override with written sign-off from the planning lead, raise the threshold temporarily, document it, and restore it.</td></tr>
</table>
<p><b>Prevent</b>: tune thresholds per entity, and send error files back to the source team automatically so they fix data at source.</p>`,
    tip: 'Never present an override as your decision alone. Say who signs off.'
  },
  't20-14': {
    s: 'A 403 on the full tenant backup right after set-tenant-inactive is a known timing issue: the backup starts before the tenant has fully switched. The fix is a 30 to 60 second delay between the two steps. Other causes are a missing user-management admin role for the integration user or stale schedules.',
    a: `<p><b>Known causes and fixes</b></p>
<ol>
<li><b>Timing</b>: set-tenant-inactive is followed immediately by the backup and some components return 403. Add a 30-60 second wait between them.</li>
<li><b>Permissions</b>: the user-config part of the backup fails. Give the integration user the user-management admin role.</li>
<li><b>"Unable to get Integration Server for Backup"</b>: try a backup from the Integrations workspace, then check unresolved entities and schedules.</li>
<li><b>Stale schedules</b> ("upstream pipeline not found in downstream schedule"): list the workspace schedules through the integration API and delete the duplicates.</li>
<li><b>Staging APIs</b> option enabled where it should not be: uncheck it.</li>
</ol>
<p><b>Recover now</b>: fix the cause, then rerun the backup step. If the batch must continue and a recent good backup exists, the team may decide to proceed and take the backup later, but decide this explicitly, because the backup is your rollback point.</p>
<p><b>Prevent</b>: keep the wait step in the template, and check backup status in the summary email.</p>`,
    tip: 'Knowing the 30-60 second delay fix is a strong signal of hands-on experience.'
  },
  't20-15': {
    s: 'Post-load procedures run in five parallel sets of dealers. If one set is slow, I check whether its dealers got much more data, whether the sets are unbalanced, whether something else is running on GraphCube at the same time, and whether a procedure itself changed. I compare durations across sets and batches before changing anything.',
    a: `<p><b>Investigate</b></p>
<ol>
<li><b>Which set and which procedure</b>: Monitor Logs show each procedure task with start and end times. Compare with previous batches.</li>
<li><b>Data volume</b>: did one set get a large new dealer or a big history load? Check row counts by dealer in <code>BatchDetailsNew</code> or the ODM tables.</li>
<li><b>Imbalance</b>: dealers are mapped to five sets and to dealer groups inside each set by a mapping table, and new dealers are added to set 1 automatically. If the mapping ignores volume, one set can carry most of the data.</li>
<li><b>Contention</b>: another batch, a manual job or heavy planner activity on GraphCube at the same time.</li>
<li><b>Change</b>: a procedure or plugin was modified by the functional team, or the model grew.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Rebalance the dealer sets by data volume.</li>
<li>Move heavy dealers into their own set.</li>
<li>Ask the functional or model team to tune the procedure if it is the procedure itself.</li>
<li>Check plugin execution settings and memory with the platform team.</li>
</ul>
<p><b>Prevent</b>: record procedure durations per batch and alert on large deviations.</p>`,
    tip: 'Ask "what changed?" first: data, code, or load. It is the fastest route to the cause.'
  },
  't20-16': {
    s: 'Probably not lost. The archive step runs at the end of the batch and moves the working folders into an archive folder named by batch id. If the batch failed before the end, the files are still in the working folders, or were overwritten by the next run. I check the batch id, the working folders and whether the batch reached its archive step.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li>The batch <b>failed before archiving</b>. The files stayed in the working IN/LSU/LSD folders, and may have been <b>overwritten</b> by the next run (the pulls write in overwrite mode).</li>
<li>You are looking under the <b>wrong batch id</b>. The folder name is the batch start date and time in UTC.</li>
<li>The archive step ran but the source folders were already empty, for example a rerun.</li>
<li>Housekeeping deleted old archives.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Monitor Logs: did the archive pipeline run for that batch?</li>
<li>File Browser: the archive folder for weekly batches, listed by batch id, and the current working folders.</li>
<li>The batch status history table, to get the exact batch id.</li>
</ul>
<p><b>Recover the data</b></p>
<ul>
<li>The weekly IN and ODM Delta tables only hold the latest run, because they are overwritten.</li>
<li>Snowflake still has the source data. You can re-pull for a past period if the views keep history.</li>
<li>The full tenant backup holds the GraphCube state.</li>
</ul>`,
    tip: 'Explain that the archive is the last step, so a failed batch leaves no archive. Whether the archive step moves or copies files is not stated in the docs; check it on your tenant.'
  },
  't20-17': {
    s: 'Net change compares the current LSU result with the last-run copy and sends only differences. If nothing was sent, either the current result did not actually change (the change was filtered out or rejected earlier), or the last-run copy already equals the current data. In our design the last run is a GraphCube (LSD) download, so a stale or wrong download is the main suspect. I compare the two tables directly.',
    a: `<p><b>Likely causes</b></p>
<ol>
<li><b>The change never reached LSU</b>: the row was rejected in IN/ODM (check the error tables), filtered by a date window, or the source change was in a column that is not mapped.</li>
<li><b>Last-run copy already updated</b>: in designs that keep their own last-run table, a failed run can refresh it without uploading. Then current equals last, so EXCEPT returns nothing. In our design the last run is the LSD download, so this applies only if the download ran after a partial upload. <em class="uv">(not in the source docs, verify)</em></li>
<li><b>The comparison ignores the column</b>: the changed field was dropped from the compared column list.</li>
<li><b>The LSD download is stale or wrong</b>: the GraphCube download used as last run did not reflect the true state.</li>
</ol>
<p><b>Confirm</b></p>
<ul>
<li>Query the current LSU result and the last-run table for the key: do they differ?</li>
<li>Check the pipeline logs: the new or changed and deleted counts are usually logged.</li>
<li>Check the order of steps in the failed earlier run.</li>
</ul>
<p><b>Fix</b>: force a full (non-net-change) load for that entity, or reset the last-run copy from GraphCube, then rerun.</p>
<p><b>Prevent</b>: refresh the last-run copy only after a confirmed successful upload, and keep a full-load option.</p>`,
    tip: 'Mention the "last-run updated before upload" trap. It is the most common net-change defect.'
  },
  't20-18': {
    s: 'Mostly it is data, not code: the dealer must exist in the master data (locations, sales domain) before its facts load, it must appear in the source views and signal table, and it must be assigned to one of the dealer sets for post-load procedures. I would add it to any dealer lists or cadence configuration, test one intra-day run, then watch the first weekly run.',
    a: `<p><b>Checklist</b></p>
<ol>
<li><b>Master data first</b>: the dealer\'s locations and customer/sales-domain records must arrive in the dimension feeds, otherwise fact rows fail the master-data check.</li>
<li><b>Source side</b>: the dealer appears in the inventory, open order and BOM views, and in the signal view used by the intra-day batch.</li>
<li><b>Configuration</b>: the post-load step adds new dealers to set 1 of the dealer-group mapping automatically; move a large dealer to a better set if needed. Update any other dealer lists (mail or B2B lists).</li>
<li><b>Security</b>: customer access levels or planner access for the new dealer in the planning model.</li>
<li><b>Outbound</b>: if the dealer receives B2B files, add it to the outbound configuration.</li>
<li><b>Test</b>: in the test tenant, run the dimensions and one intra-day cycle for the dealer and check GraphCube.</li>
<li><b>Monitor</b>: the first weekly run, error tables and reconciliation for that dealer.</li>
</ol>`,
    tip: 'Lead with "dimensions before facts". It is the first thing that breaks when a new entity is onboarded.'
  },
  't20-19': {
    s: 'The auto-retrigger reruns failed pipelines from a configured list. If the root cause is not transient, it just fails again and again. I disable or empty the retrigger list for that pipeline, fix the real cause, then rerun manually. Longer term, I add a retry limit and an exclusion list, and only retry known transient failures.',
    a: `<p><b>How the template works</b>: a pipeline reads a parameter set listing pipelines that may be retriggered. It reruns their latest failed run through the rerun-latest-run API, records what it retriggered and skipped, and sends emails (retriggered, skipped because not needed, skipped because already triggered).</p>
<p><b>Stop the loop now</b></p>
<ul>
<li>Remove the pipeline from the to-be-retriggered list (the code checks only that whitelist and the already-retriggered list; the not-to-be-retriggered list in the set is not read), or set the batch-active flags to false.</li>
<li>If it is scheduled, disable its schedule temporarily (in our tenant it was Manual).</li>
</ul>
<p><b>Fix the cause</b>: open the failing pipeline\'s Task Logs. Data, code and permission errors are not transient, so retrying cannot help.</p>
<p><b>Design improvements</b></p>
<ul>
<li>A retry count per pipeline per batch (today it only checks the already-retriggered list, which is never reset by the code).</li>
<li>Retry only error types that are known to be transient: timeouts, cluster capacity, temporary API errors.</li>
<li>Never retry steps that are not idempotent (appends, outbound sends) without their preparation steps.</li>
<li>Alert a human after the first failed retry.</li>
</ul>`,
    tip: 'Say "automatic retries are for transient errors only". It shows mature operations thinking.'
  },
  't20-20': {
    s: 'Because the Delta tables only hold the latest run and the archive holds old files by batch id, I would rebuild that week either from the archived IN files or by re-pulling from Snowflake for that period. Then I run just that interface\'s IN, ODM and LSU pipelines in a quiet window, outside a scheduled batch, and verify GraphCube.',
    a: `<ol>
<li><b>Agree scope and timing</b> with the planners: which interface, which week, which version in GraphCube. Run it outside the weekly and intra-day windows, and stop polling if needed so nothing overlaps.</li>
<li><b>Get the data</b>
<ul>
<li>From the archive: copy the archived IN files for that batch id back into the interface\'s IN working folder.</li>
<li>Or re-pull from Snowflake with a date filter, if the views keep history.</li>
</ul></li>
<li><b>Set the parameters</b> the pipelines rely on (batch id, date window, dealer lists) so the run behaves like that week.</li>
<li><b>Run</b> the interface\'s IN → ODM → LSU pipelines in order. Watch for net-change logic: you may need a full load for that entity so the old week is not treated as deletions.</li>
<li><b>Run the dependent post-load procedures</b> if planners need calculated results.</li>
<li><b>Verify</b>: <code>BatchDetailsNew</code> counts, error tables, and IBPL queries on GraphCube for that week.</li>
<li><b>Restore</b> parameters and folders to their normal state, and write up what was done.</li>
</ol>`,
    tip: 'Mention restoring parameters afterwards. Forgetting that breaks the next scheduled batch.'
  },
  't20-21': {
    s: 'I package only the changed pipeline groups or pipelines from the test tenant, import into the batch tenant with Upsert or Replace, resolve the protected values, re-point any tenant-specific parameters, check schedules, publish in a quiet window, and run a controlled test. I take a workspace backup first so I can roll back.',
    a: `<ol>
<li><b>Prepare</b>: list exactly what changed (pipelines, param sets, nodes), and test it end to end in the test tenant.</li>
<li><b>Back up</b> the target Int3 workspace first: Backup/Restore is the rollback.</li>
<li><b>Package</b> in the test tenant: only the affected groups or pipelines, with a clear name and version.</li>
<li><b>Choose a window</b>: not during a weekly or intra-day run. Check the batch status table.</li>
<li><b>Import</b> in the target with <b>Upsert</b> (merge changed pipelines into the existing group) or <b>Replace</b> if the whole group is meant to match.</li>
<li><b>Resolve</b> unresolved entities: keys, passwords, and the Snowflake connection for the target environment.</li>
<li><b>Re-point parameters</b>: tenant URL, Snowflake database or schema, mail lists, Spark environment paths. These differ between tenants.</li>
<li><b>Check schedules and triggers</b>: no duplicate or stale schedules, and timers enabled only where intended.</li>
<li><b>Publish</b> the orchestrators and run a controlled test (one interface or one dealer).</li>
<li><b>Monitor</b> the next scheduled batch closely, and keep the backup until it succeeds.</li>
</ol>`,
    tip: 'Mention the workspace backup before import. Rollback planning is what interviewers listen for.'
  },
  't20-22': {
    s: 'Now: the tenant is inactive during business hours, so I first tell the planners and estimate the finish time. If the remaining steps are close to done, let it finish. If not, the team decides whether to stop after the core loads, reactivate the tenant, and run the rest later. Later: find which stage grew and fix that.',
    a: `<p><b>Right now</b></p>
<ul>
<li>Check Monitor Logs: which stage is running and how much remains (post-load procedure sets are usually the long tail).</li>
<li>Tell the planning lead the status and an estimate.</li>
<li>Options: let it finish, or, with agreement, stop after the core data loads, reactivate the tenant, and run the remaining procedures in the next quiet window.</li>
<li>Make sure the intra-day batch is not stacking up aborts, and that the status flag is cleaned up afterwards.</li>
</ul>
<p><b>Afterwards</b></p>
<ol>
<li>Compare stage durations with previous weeks (Monitor Logs, <code>BatchDetailsNew</code> times).</li>
<li>Typical culprits: a data volume jump, unbalanced procedure sets, small Spark sizing on a heavy pipeline, a wait for a late source (signal check), long retries, or a failure and recovery earlier in the run.</li>
<li>Fixes: run more in parallel where dependencies allow, rebalance sets, right-size Spark, net-change instead of full loads, move non-critical steps (reports, outbound) after tenant reactivation, start earlier.</li>
<li>Add a duration alert so an overrun is spotted on Saturday, not Monday.</li>
</ol>`,
    tip: 'Show you balance the business impact with the technical fix: communicate first, optimise second.'
  }
});
