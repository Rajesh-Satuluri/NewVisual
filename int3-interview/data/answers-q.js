window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ===== t20: Project scenarios (troubleshooting and change), part 2 ===== */
  't20-23': {
    s: 'Two intra-day runs never run at the same time. The new run\'s polling sees the intra-day status flag still set, waits and polls again, and aborts after the maximum attempts, or earlier if the next scheduled slot is too close. It does not move the signal last-run time, so the next run picks up those dealers. The real fix is to find which stage grew and bring the run back inside the 4-hour slot.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is this one long run or a trend? Is it every slot, or only after the weekly batch or on the 1st of the month?</li>
<li>What do the abort emails say: "previous intra-day batch still running", or "next schedule is near"?</li>
</ul>
<p><b>What happens (by design)</b></p>
<ol>
<li>The intra-day timer fires every 4 hours at :10 UTC and starts polling. The check-status step reads the global batch status table for the <b>intra-day and weekly</b> columns, so it also sees its own previous run.</li>
<li>The trigger-or-wait-or-abort pipeline first runs a <b>proximity check</b>. It builds today's slots from midnight UTC every N hours (a parameter) and aborts polling if the next slot is less than a threshold in minutes away. This check exists only in the intra-day batch, not the weekly one.</li>
<li>If another batch is running, it sleeps for the polling interval and polls again, up to the maximum attempts. In the newer backup that is a 5-minute wait, 12 attempts and a 5-minute threshold. The older backup has 1, 1 and 1.</li>
<li>On abort it checks <b>who</b> is blocking. If it is the previous intra-day run, it aborts <b>without</b> updating the signal last-run time, so no dealer's new data is skipped. If it is the weekly batch, it aborts <b>after</b> updating it, because the weekly full load covers everything.</li>
</ol>
<p>Impact: planners see older data for one or more slots and get abort emails. Nothing is loaded twice.</p>
<p><b>Diagnose</b></p>
<ul>
<li>Monitor Logs for the long run: which pipeline is still running? Task Logs print timings.</li>
<li>The runtime-details step at the end of each run pulls pipeline and task start and end times through the platform API. Compare stages across days. The batch stats table only has row totals and task times, so it is not enough on its own.</li>
<li>Usual suspects: the dealer list is much larger (many dealers sent data at once), the post-load procedure sets, the LSD download used for net change, Spark queueing, or the month-first-day branch running in the same run.</li>
</ul>
<p><b>Fix</b></p>
<ul>
<li>Tune the slow stage: rebalance dealer groups across the five sets, size the heavy Spark pipelines properly, and cut the LSD download to the dealers in the run.</li>
<li>If the run cannot fit, change the cadence. Change the timer cron <b>and</b> the interval-hours parameter together, otherwise the proximity check calculates the wrong slots.</li>
</ul>
<p><b>Prevent</b>: alert when a run passes about 75% of its slot. Note that the proximity slots are on the hour while the timer fires at :10 <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Example</b> (the proximity rule, simplified from our code):</p>
<pre><code>slots = [midnight + k*interval_hours for k in range(...)]
next_slot = first slot after now
abort = (next_slot - now).minutes &lt; threshold_mins</code></pre>`,
    tip: 'Say the two abort paths (blocked by the intra-day run vs blocked by the weekly) and what each does to the signal last-run time. That detail shows you know the design was built so no data is lost.'
  },
  't20-24': {
    s: 'By design, the weekly inventory null-out only clears dealer-stores that are in this week\'s valid inventory feed. A dealer that stops sending is not in that list, so its old inventory is never cleared. The intra-day batch only touches dealers with new signals, so it never clears it either. I null that dealer\'s inventory on purpose, with sign-off, and add a deactivation step to the offboarding process.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Deactivated where: in the source system only, or also in GraphCube master data (the dealer level of Location)?</li>
<li>Is only inventory stale, or also open PO and PIC forecast?</li>
</ul>
<p><b>Why it happens (from the project code)</b></p>
<table>
<tr><th>Step</th><th>Which dealers it clears</th><th>Effect for a deactivated dealer</th></tr>
<tr><td>Weekly inventory null-out</td><td>Distinct dealer-store locations in this week's ODM inventory with valid rows</td><td>Not in the feed, so not cleared. Old values stay.</td></tr>
<tr><td>Weekly open PO and PIC forecast null-outs</td><td>The tenant dealer list (all dealer-level Location members downloaded from GraphCube)</td><td>Cleared every week while the dealer exists in GraphCube</td></tr>
<tr><td>Intra-day inventory</td><td>Deletes and reinserts by dealer and store, only for dealers in the signal list</td><td>No new signal, so it is never touched</td></tr>
<tr><td>Net change (intra-day)</td><td>The LSD compare is filtered to the run's dealers</td><td>Never compared</td></tr>
</table>
<p>The inventory rule is deliberate. A dealer who misses one week keeps last week's inventory, so planners do not see zero stock. The side effect is that a dealer who leaves for good keeps stale stock.</p>
<p><b>Diagnose</b></p>
<ol>
<li>Check the source: does the inventory view still return rows for the dealer? If yes, it is not really deactivated in the source.</li>
<li>Check the null-out location list parameter in the last weekly run (Task Logs print it). The dealer's stores should be missing.</li>
<li>In GraphCube, query inventory for the dealer and read the inventory extract timestamp measure. It shows the last load date.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Agree with the planning lead, then run the inventory null-out procedure once for that dealer's locations, or a scoped IBPL null-out, and save.</li>
<li>Decide what happens to master data: set the deletion-indicator attribute, remove it from the post-load dealer-set mapping, and remove it from the tenant dealer list source.</li>
</ul>
<p><b>Prevent</b>: an offboarding checklist (null facts, deletion indicator, dealer-set mapping), and a weekly report of dealers whose last inventory load is older than N weeks.</p>
<p><b>Example</b> (scoped clear, measure names illustrative):</p>
<pre><code>scope: (&amp;CWV * [Location].[Location].filter(#.Name startswith "&lt;dealer&gt;_"));
  Measure.[Dealer Inventory Quantity] = null;
  Measure.[Dealer In Process Quantity] = null;
end scope;</code></pre>`,
    tip: 'Present it as a trade-off the design made on purpose (protect dealers who miss a week), not as a bug. Then give the operational fix. That is how a senior engineer talks about it.'
  },
  't20-25': {
    s: 'The pull overwrites that feed\'s IN folder with nothing, and the weekly IN and ODM tables are overwritten empty. The error threshold only looks at mandatory errors, so it passes. The valid record count is zero, so the null-out step for that feed is skipped and GraphCube keeps last week\'s data. I confirm with the source team whether zero is real, and if not, re-pull and reload only that feed.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is zero real (no business data this week) or a source failure? Did the freshness check flag the view as not refreshed?</li>
<li>Is the feed loaded fully or through a net-change LSU?</li>
</ul>
<p><b>What the batch does</b></p>
<ol>
<li><b>Pull</b>: the iterator writes the query result to the feed's IN folder in overwrite mode. The Task Log says the record count is 0. Whether Spark leaves a schema-only part file or only a _SUCCESS marker matters for the next step <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>IN and ODM</b>: if the read works, the weekly IN and ODM tables are overwritten with zero rows. If no part file exists, the IN read can fail and the batch stops at IN.</li>
<li><b>Error threshold</b>: the percentage is mandatory errors over total rows. With zero rows the division gives null, which the code treats as 0, so it passes. It saves <code>valid_records = 0</code> <em class="uv">(null on divide by zero assumes Spark ANSI mode is off, verify)</em>.</li>
<li><b>Null-out</b>: a conditional runs the null-out procedure only if valid records &gt; 0. With 0 it takes the dummy branch, so <b>last week's values stay in GraphCube</b>. That is the safety net.</li>
<li><b>LSU</b>: nothing to send for a full-load feed. For a net-change feed, an empty current run can look like "every key was deleted" and send nulls <em class="uv">(check whether that net-change step has a guard)</em>.</li>
<li><b>Reconciliation</b>: the source count is 0 for that interface, and the summary email shows it.</li>
</ol>
<p><b>Diagnose</b></p>
<ul>
<li>Pull Task Logs for that iteration, then File Manager on the IN folder.</li>
<li>The signal check email and history: was the view's data-ready timestamp newer than the last batch?</li>
<li>Run the query in the source with the same date window. The weekly queries filter by date window and drop all-zero rows, so the source team's count may differ.</li>
</ul>
<p><b>Fix</b> (if zero is wrong)</p>
<ol>
<li>Source team fixes the view.</li>
<li>Re-pull just that view: run the pull with the pull list holding only that name, then restore the list.</li>
<li>Run that feed's IN, ODM, error threshold, null-out and LSU in a quiet window, then the dependent post-load procedures.</li>
</ol>
<p><b>Prevent</b>: a row-count check against the last good run (for example, fail or warn on a drop above 50%), and a mandatory zero-row warning in the summary email.</p>`,
    tip: 'Point out the valid-records guard before the null-out. It is the reason a zero-row week does not wipe planner data, and interviewers like hearing about defensive design.'
  },
  't20-26': {
    s: 'Most of the rollover is idempotent: setting the current day from the batch date, rebuilding planning buckets and the plan-start flags give the same result twice. The risk is in procedures that move or copy data, like the master month rollover, and in month-first-day post-load variants running twice. The usual cause is that the month-first-day flag was not reset, so the next intra-day run did it again.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which chain ran twice: the intra-day month-first-day branch, the weekly one, or a manual run? On the same day or the next day?</li>
<li>Did any planner data change between the two runs?</li>
</ul>
<p><b>How it is triggered</b>: a timer at 00:00 UTC on the 1st sets the daily-process flag in the global status table, but only on weekdays. Each intra-day run reads the flag, runs the month-first-day chain, and a daily-process-end step resets it to 0. The weekly batch has its own version when Saturday is the 1st.</p>
<p><b>Diagnose</b></p>
<ol>
<li>Monitor Logs: list the runs of the month-first-day pipelines with batch ids.</li>
<li>Status table and its history: was the flag still 1 when the second run read it? Did the daily-process-end step fail or not start? It is fired by the success event of the month-first-day end step.</li>
<li>Check for manual executions of the timer pipeline.</li>
</ol>
<p><b>Impact by step</b></p>
<table>
<tr><th>Step</th><th>Second run</th></tr>
<tr><td>Set current day (updatemember, date taken from batch id)</td><td>Same value if same day. If it ran on the 2nd it sets the 2nd, which is the true date anyway.</td></tr>
<tr><td>Submitted-month rollover</td><td>Same month, same result</td></tr>
<tr><td>Planning bucket file (buckets from the batch month)</td><td>Same month, same buckets</td></tr>
<tr><td>Update member (plan start bucket, relative to current month)</td><td>Idempotent</td></tr>
<tr><td>Master month rollover procedure</td><td><b>Risk.</b> Its logic lives in GraphCube. If it shifts or copies months, a second run can shift twice or overwrite a last-cycle copy.</td></tr>
<tr><td>Lead-time and month-first-day post-load variants</td><td>Usually recalculations. Confirm with the functional team.</td></tr>
</table>
<p><b>Fix</b></p>
<ul>
<li>Ask the functional team what the master rollover does. Compare a sample of dealers against the end-of-weekly backup and the planners' expectations.</li>
<li>If data shifted twice: restore the affected measures (from backup, last-cycle measures, or a re-run of the source loads), then run the normal post-load procedures.</li>
<li>Reset the flag and confirm the next intra-day run skips the chain.</li>
</ul>
<p><b>Prevent</b>: make it idempotent with a "last rolled month" guard, and reset the flag as soon as the chain starts rather than at the very end.</p>
<p><b>Example</b> (guard as a Conditional transformer):</p>
<pre><code>from datetime import datetime
this_month = datetime.strptime("{{params.batch_id}}", "%Y%m%d_%H%M%S").strftime("%Y-%m")
if "{{params.last_rollover_month}}" == this_month:
    return False   # already rolled, skip
return True        # roll, then save this_month to last_rollover_month</code></pre>`,
    tip: 'Go step by step and say which steps are idempotent. Separating the safe steps from the risky one is what an interviewer wants to hear.'
  },
  't20-27': {
    s: 'I trace it backwards. Did the KPI source views refresh and load (KPI IN, ODM, error thresholds, KPI LSU dims and facts)? Did the post-load procedure sets run the KPI computation and dashboard procedures for that planner\'s dealers? Did the common save run? Is the dashboard looking at the right week after the time rollover? Most often a post-load set failed or the dealer is not in the set mapping.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which dashboard and which dealers? All of them or some?</li>
<li>Which numbers are stale: ingested KPIs (loaded from the source) or calculated ones (from procedures)?</li>
</ul>
<p><b>The KPI path in the weekly batch</b></p>
<ol>
<li>The source KPI views (OTIF, OTIL, DIFOT, availability, reliability, coverage, planned-event accuracy) are pulled with the other 24 weekly feeds, then go through IN and ODM.</li>
<li>KPI error-threshold pipelines, then the ingested-KPI null-out, then the KPI LSU dimension gate and fact gate load GraphCube.</li>
<li>A save after the LSU upload.</li>
<li>The post-load procedure sets: for each dealer group, a chain of procedures that ends with the UI dashboard update, escalation auto-close and the weekly KPI computation. Then a common save. The old standalone KPI-computation pipeline is skipped. It now runs inside the sets.</li>
</ol>
<p><b>Diagnose (in this order)</b></p>
<ol>
<li><b>Summary email and Monitor Logs</b>: did the weekly batch reach its end, or stop in the post-load sets? A failure email names the pipeline.</li>
<li><b>Freshness</b>: the signal check email. Were the KPI views refreshed? If not, the batch reloaded old data.</li>
<li><b>Load</b>: KPI error reports and reconciliation for the KPI interfaces. Did a KPI error threshold fail? Did the KPI LSU pipelines succeed?</li>
<li><b>Procedures</b>: in the set pipelines, did the dashboard and KPI tasks run for the group holding that dealer? Is the dealer in the dealer-set mapping table? New dealers are added to set 1 automatically.</li>
<li><b>Save</b>: the common save only runs when all five sets reach it. If one set was rerun late, the save may not have fired.</li>
<li><b>UI</b>: is the dashboard filtered to a current-week or current-month member that moved with the time rollover? Ask the planner to reload.</li>
</ol>
<p><b>Fix</b>: rerun the failed set pipeline (it keeps its current dealer group), make sure the common save runs, then ask the planner to refresh. If the KPI feed itself was stale, reload that interface once the source is fixed.</p>
<p><b>Prevent</b>: add a "procedures completed per set" line to the summary email, and an IBPL check after the batch that the dashboard measures have this week's date.</p>
<p><b>Example</b> (quick IBPL check, names illustrative):</p>
<pre><code>select ([Version].[Version Name].[CurrentWorkingView] * [Location].[LA5].[&lt;dealer&gt;])
  on row, ({Measure.[&lt;dashboard last refresh measure&gt;]}) on column;</code></pre>`,
    tip: 'Ask first whether the stale numbers are ingested or calculated. That one question splits the problem into "load" or "procedure", and the interviewer sees you think in layers.'
  },
  't20-28': {
    s: 'I open the parts error report and group rejects by reason: mandatory key or type missing, or duplicates. I compare with previous batches. A sudden spike usually means a source change: the parts view is a SELECT *, so a renamed or emptied column arrives as null and fails the mandatory check on every row. If mandatory errors pass 5%, the threshold step fails the batch. I fix it with the source team and re-run parts.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How big is the spike, and what kind: mandatory errors or duplicates?</li>
<li>Did the batch stop at the parts error threshold, or only warn?</li>
</ul>
<p><b>Rules on the parts master (from the generated ODM code)</b></p>
<ul>
<li>IN: no field is mandatory. Only data type and format checks.</li>
<li>ODM: part number is the key and mandatory, the part type code is mandatory, and duplicates use "Reject All Duplicates Except 1".</li>
<li>The threshold function computes mandatory errors for this batch over the table rows. If it is above 5% it raises an error and the pipeline fails. Duplicates and other rejects do not count toward it.</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Error report and <code>ODM_Error_Info</code> for the batch id, grouped by error reason and field. Compare with the last good batch.</li>
<li>Look at the source query: the parts query is a SELECT *. The IN step aligns columns by name, so a renamed column becomes missing (null) and a new column is dropped. A rename of the part type column would fail every row.</li>
<li>Duplicate spike: has the source started sending one row per plant or language? Same key, more rows.</li>
<li>Check the IN parquet in File Manager (preview) and run the query in the source for a few rejected part numbers.</li>
</ol>
<p><b>Impact</b>: rejected parts are not in the parts dimension upload. Facts still add their own item members through their own LSU pipelines, so the main loss is part attributes (part type, flags, seed or reman links) that procedures use.</p>
<p><b>Fix</b></p>
<ul>
<li>Source problem: the source team fixes it, then re-run parts IN, ODM, threshold and the parts LSU pipelines, then the dependent steps.</li>
<li>Rule problem (for example, a new valid case with no part type): agree a rule change with the functional team, change it in the configuration or user exit, regenerate or edit, test, promote.</li>
<li>Do not lower the threshold just to get through. If you override, get sign-off.</li>
</ul>
<p><b>Prevent</b>: use an explicit column list instead of SELECT * for key feeds, and send a trend of errors per reason per batch in the summary email.</p>
<p><b>Example</b>:</p>
<pre><code>SELECT error_reason, error_field, COUNT(*) AS n
FROM ODM_Error_Info
WHERE batch_id = '&lt;this batch&gt;' AND table_name = '&lt;ODM parts table&gt;'
GROUP BY error_reason, error_field
ORDER BY n DESC;</code></pre>`,
    tip: 'Connect the spike to SELECT * and column-name alignment. A real cause like that, which you can explain mechanically, stands out from generic "check the logs" answers.'
  },
  't20-29': {
    s: 'In our project the query list lives in code, so first I add an entry (name, query, output folder) to the query-builder step and the feed to the cadence table. The pull iterator then picks it up. Next I build the IN, ODM and LSU pipelines (Configurator or the generated pattern), wire them into the gate events, add the error threshold, error report, null-out and reconciliation, add them to the failure-email lists, then test and promote.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Grain, keys, volume, refresh cadence, and is it a full snapshot or incremental? Does it have a date window?</li>
<li>Which GraphCube dimensions and measures does it feed? Does the model need to change first?</li>
</ul>
<p><b>Steps</b></p>
<ol>
<li><b>Source and freshness</b>: confirm the view and that it appears in the signal view with a data-ready timestamp. Add the interface to the cadence control table for the weekly batch. The weekly reconciliation also loops over that table.</li>
<li><b>Query list</b>: add <code>{"name", "query", "output_path"}</code> to the query-builder step. Use an explicit column list and date placeholders if needed. The pull iterator runs once per entry in the list, so no new pull pipeline is needed. We go from 24 to 25 feeds.</li>
<li><b>Model</b>: model team adds the measures or attributes. Then the LSU mapping.</li>
<li><b>IN, ODM, LSU</b>: build them in the EKG Configurator (field lists, mandatory, master-data check, duplicates rule, LSU mapping) and generate, or follow the generated pattern. Mark any hand-edited pipeline as high code so regeneration does not overwrite it.</li>
<li><b>Orchestration</b>: the IN pipeline is triggered by the IN start gate. Add it to the IN end gate's "All" event list. Do the same for ODM, and for the LSU in its subject-area dim and fact gates. Events are AND only, so a missed entry means the gate never waits for it, or waits forever if a wrong name is listed.</li>
<li><b>Quality</b>: an error-threshold pipeline after ODM, an error-report pipeline, and if the feed is a full snapshot, a null-out procedure behind a valid-records check.</li>
<li><b>Monitoring</b>: add the new pipelines to the "Any" failure-email triggers (split over three emails because of list size), and check the summary email.</li>
<li><b>Sizing</b>: pick a Spark param set if it is heavy.</li>
<li><b>Test and promote</b>: run it end to end in the test tenant, compare counts with the source, then promote and watch the first weekly run.</li>
</ol>
<p><b>Example</b> (new list entry):</p>
<pre><code>{
  "name": "new_feed",
  "query": """SELECT "KEY1", "KEY2", "QTY", TO_VARCHAR("DT", 'YYYY-MM-DD') AS "DT"
              FROM NEW_FEED_V WHERE "DT" BETWEEN '{start_date}' AND '{end_date}'""",
  "output_path": "IN_NewFeed"
}</code></pre>
<p><b>Prevent</b>: keep a per-feed checklist. The event lists and the failure-email lists are the steps people forget most often.</p>`,
    tip: 'Mention the gate event lists and failure-email lists. Forgetting them breaks orchestration silently, so naming them shows real hands-on experience.'
  },
  't20-30': {
    s: 'The size param sets point Spark at different conda environments. Our shared libraries, the validator and the user-exit library, are installed in the environment, not in the backup. If the larger sets point to an environment without them, only pipelines using those sizes fail with ModuleNotFoundError. I compare the python path parameters across the param sets, align them to the environment that has the libraries, and add a smoke test.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which module is missing: our shared libraries, or a public package?</li>
<li>Does it fail on the driver at import time, or only inside executor code?</li>
</ul>
<p><b>What the backups show</b></p>
<table>
<tr><th>Param set</th><th>Older batch-tenant backup</th><th>Newer test-tenant backup</th></tr>
<tr><td>Default</td><td>Spark python = a <b>tenant-specific</b> env. The driver python-path key = the shared env.</td><td>Both = the shared env</td></tr>
<tr><td>Medium / Large / XLarge</td><td>Both keys = the shared env</td><td>Both = the shared env</td></tr>
<tr><td>XSmall / Small</td><td>Only memory and cores, no python path</td><td>Same</td></tr>
</table>
<p>In the older backup, default-size jobs use one environment and larger sizes use another. If the libraries are only in the tenant-specific one, you get exactly this symptom. In the newer test-tenant backup all paths match. So if the test tenant fails now, its param sets probably differ from the backup (for example, overwritten by an import), or the shared environment there lacks the libraries.</p>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs: the traceback names the module and whether it failed at import (driver) or in a task (executor).</li>
<li>Compare the param sets on the test tenant: <code>spark.pyspark.python</code> and the driver python-path key for every size.</li>
<li>Deployment, Python Environment: does each path exist, and are the libraries installed in it?</li>
<li>XSmall and Small set no path, so they take the default <em class="uv">(how param sets merge is not in the source docs, verify)</em>.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Point all sizes to the environment that has the libraries, or install the libraries in the other environment. Use the same path for driver and executors.</li>
<li>Rerun a failed pipeline to confirm.</li>
</ul>
<p><b>Prevent</b>: a promotion checklist that diffs param sets between tenants, and a small smoke-test pipeline run once per size after every environment change.</p>
<p><b>Example</b> (smoke test):</p>
<pre><code>import sys, importlib
print("driver python:", sys.executable)
print("conf:", spark.sparkContext.getConf().get("spark.pyspark.python"))
for m in ["diref_lib", "ekg_user_exits_lib"]:
    importlib.import_module(m)          # driver-side import
def probe(_):
    import ekg_user_exits_lib, sys      # executor-side import
    yield sys.executable
print(spark.sparkContext.parallelize(range(4), 4).mapPartitions(probe).collect())</code></pre>`,
    tip: 'Say you diffed the param sets of both tenants rather than guessing. Size-dependent failures almost always mean a per-size configuration difference.'
  },
  't20-31': {
    s: 'Yes, in most cases. Each set has one iterator pipeline that runs the procedure chain for the set\'s current dealer group, which is held in a parameter. If I rerun the failed set pipeline from Monitor Logs, it uses the same group, so only that group runs again. Then the loop continues to the next group. I check that the common save still fires, and that the procedures are safe to repeat for those dealers.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which set, which group, and which procedure in the chain failed? Is the batch still running or already over?</li>
<li>Are the procedures safe to run twice for the same dealers (recalculation, not accumulation)?</li>
</ul>
<p><b>How the loop works (from the project)</b></p>
<ol>
<li>At the start, a mapping table (dealer, set number, group number, save flag) is read into parameters per set: the dealer groups, the total number of groups and the current group number. New dealers are added to set 1.</li>
<li>Per set: the iteration-start step copies the current group's dealers into a current-dealer-list parameter. The set pipeline iterates over that list and runs about 12 procedures in order (forecast, BOM, inventory and risk, supply collaboration, exceptions, graph plugin, dashboard, KPI). Each procedure takes the dealer list.</li>
<li>After it, a check either waits for a <b>common save</b> (when the group's save flag is 1) or goes straight to iteration end. Iteration end moves to the next group by API, or ends the set.</li>
<li>The common save fires only when all five sets are ready ("All" event, 360-minute default event window). The end gate fires when all five sets have ended.</li>
</ol>
<p><b>Rerun only that group</b></p>
<ul>
<li>Fix the cause (data, procedure, timeout), then <b>Rerun</b> the failed set pipeline. The current group number and dealer list are unchanged, so it repeats only that group. Whether rerun repeats only failed tasks or the whole chain is not stated in the docs <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Watch the next steps. If the other sets were waiting at the common save and the rerun lands outside the event window, execute the common save yourself.</li>
<li>Do not edit the group-number parameters by hand during a running batch. The loop logic depends on them.</li>
</ul>
<p><b>After the batch has ended</b>: run the remaining procedures for just those dealers directly (IBPL <code>exec procedure</code> with the dealer list), in chain order from the failed one, then save. Executing the set pipeline would trigger the loop's next steps.</p>
<p><b>Example</b>:</p>
<pre><code>exec procedure &lt;ProcedureName&gt; {"VersionName" : "CurrentWorkingView",
                                 "Dealer" : [["D001"], ["D002"]]};
save();</code></pre>
<p><b>Prevent</b>: balance groups by volume, put timeouts on long procedures, and include per-set progress in the summary email.</p>`,
    tip: 'Explain why rerun is scoped: the group lives in a parameter that does not change until the iteration-end step. Showing you know where the state is kept is what makes the answer credible.'
  },
  't20-32': {
    s: 'Intra-day open PO is the stream that appends: it filters by the dealer list and appends to the IN, ODM and LSU tables, unlike inventory which deletes and reinserts. So I check whether the same order line now sits at two time intersections, for example after its date moved, and whether earlier rows for that dealer are still in the "current" set. I confirm it on one dealer, clean that dealer\'s data, and make the PO stream replace per dealer.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Doubled at order-line level or only in aggregates (dealer, month)? For all dealers or only those in recent intra-day runs?</li>
<li>Since when? The weekly batch overwrites the tables, so does it start after a weekly run and grow?</li>
</ul>
<p><b>Why it can happen (from the code)</b></p>
<ul>
<li>The intra-day PO stream filters the source query by dealer list and <b>appends</b> to the IN, ODM and LSU tables. There is no delete step. The weekly batch overwrites them.</li>
<li>The GraphCube key includes the day, taken from the delivery, due or ship date. If an order's date moves, the new run sends a new intersection.</li>
<li>Net change should send the old intersection as null (the key is in the last-run download but missing from the current run). But if the current set is read from a table that still holds the earlier rows for that dealer, the old key still looks current and is never cleared. The quantity then appears at both days, and totals double. This part is my reading of the code. The staging filter sits in the user-exit library, which is not in the backup.</li>
<li>Other causes: a rerun of the merged PO pipeline after a partial failure (the append runs twice), or a procedure that adds to a measure instead of setting it.</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Pick one dealer and one order line. Query GraphCube at day level: one intersection or two?</li>
<li>Query the ODM and LSU tables for that dealer: how many rows per order line, and with which extract timestamps?</li>
<li>Monitor Logs: any rerun of the PO pipelines in this period?</li>
<li>Reconciliation: target counts growing run after run for the same dealers.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Short term: null the affected dealers' open PO measures (the weekly null-out does this for all tenant dealers) and reload a clean snapshot, or wait for the weekly full reload if the business accepts it.</li>
<li>Root fix: make the PO stream idempotent per dealer: delete the run's dealers before insert (like inventory), or filter the current set by this batch id.</li>
</ul>
<p><b>Example</b>:</p>
<pre><code>-- confirm
SELECT order_number, order_line, COUNT(*) n, COUNT(DISTINCT extract_ts) extracts
FROM &lt;ODM open PO table&gt; WHERE dealer_code = '&lt;dealer&gt;'
GROUP BY order_number, order_line HAVING COUNT(*) &gt; 1;
-- fix pattern (before insert)
DELETE FROM &lt;ODM open PO table&gt;
WHERE dealer_code IN (SELECT dealer_code FROM &lt;PO dealer list&gt; WHERE batch_id = '&lt;id&gt;');</code></pre>`,
    tip: 'Contrast the two streams: inventory deletes and reinserts, open PO appends. Pointing at the asymmetry first is the fastest route to the cause and shows you know the design.'
  },
  't20-33': {
    s: 'I would not delete the step. I would tick Skip Transformer on the backup transformer, or add a precondition that returns false based on a one-off flag. The pipeline still finishes and its success event still starts the next step. The risk is that there is no restore point taken just before the load, so I keep the end-of-batch backup, get sign-off, and undo the skip right after.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which backup: the one at the start (before loading) or the one at the end? Our weekly batch takes both.</li>
<li>What is the platform issue (for example, the 403 timing problem after set-tenant-inactive, see the earlier scenario), and is the end backup also affected?</li>
</ul>
<p><b>Where it sits</b>: tenant inactive, then the start backup pipeline (one Full Tenant Backup transformer). Its success event starts the tenant-dealer-list step, which the null-out and monthly procedures need. At the end: the end backup, reset access control, tenant active.</p>
<p><b>Options, best first</b></p>
<ol>
<li><b>Skip Transformer</b> on the backup transformer (General options). The pipeline runs, has nothing to do, and should end successfully so the downstream event fires <em class="uv">(confirm a skipped transformer still gives pipeline success, verify)</em>.</li>
<li><b>Precondition checking code</b> on the backup transformer. The docs show this exact pattern (a backup that runs only on Mondays). Use a one-off parameter:
<pre><code>return "{{batch_params.skip_ftb_once}}" != "1"</code></pre>
Then set the parameter back to 0 after the run.</li>
<li><b>Skip Pipeline</b> on the whole pipeline. Riskier: if a skipped pipeline does not raise a success event, the dealer-list step never starts and the batch stalls <em class="uv">(not in the source docs, verify)</em>.</li>
</ol>
<p>Do not remove the pipeline or change the downstream event lists for a one-off. It is easy to forget to put them back.</p>
<p><b>Risks</b></p>
<ul>
<li>No restore point immediately before the load. If a load or procedure corrupts data, the latest backup is last week's end backup. Restoring it would lose the intra-day loads and planner edits made since then.</li>
<li>Audit or compliance expectations, if the backup is a promised control.</li>
<li>Forgetting to undo it, so the next week runs without a backup too.</li>
</ul>
<p><b>Mitigate</b></p>
<ul>
<li>Get written sign-off from the planning lead and platform owner.</li>
<li>Keep the end backup, or take a manual backup as soon as the platform issue clears.</li>
<li>Keep this week's IN and ODM data (the archive by batch id) so loads can be replayed.</li>
<li>Watch the run closely, and add a calendar reminder plus a summary-email line saying the backup was skipped.</li>
</ul>`,
    tip: 'Prefer the option that keeps the success event (skip the transformer, or a precondition) and explain why. Thinking about how the rest of the event chain reacts is the senior-level part.'
  },
  't20-34': {
    s: 'Weekly: add the column to the source query, the IN, ODM and LSU field lists and the GraphCube mapping, and to the null-out if it is a snapshot measure. Intra-day: the source query is a parameter, the merged IN-ODM and LSU pipelines are hand-edited, and the net-change compare reads a last-run download. That download query must also include the new measure, otherwise every row looks changed on every run. Then I plan for the first run sending a large net change.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Source column name, type and meaning. Is it on the inventory or the open PO feed (the only two intra-day feeds)?</li>
<li>Is the measure already in the GraphCube model? Should it be cleared when a dealer resends (snapshot) or kept?</li>
</ul>
<p><b>Changes</b></p>
<table>
<tr><th>Layer</th><th>Weekly batch</th><th>Intra-day batch</th></tr>
<tr><td>Source query</td><td>The entry in the query-builder step (explicit column list)</td><td>The base query parameter of the batch param set, which the query-builder step filters by dealer</td></tr>
<tr><td>IN / ODM</td><td>Configurator field lists, then regenerate (or edit, marked high code)</td><td>The merged IN-ODM pipeline is hand-edited: add the field to both field lists and to both staging SELECTs</td></tr>
<tr><td>LSU</td><td>Map the column to the measure</td><td>Merged "normal and net change" LSU: the SELECT, the field list, and the full-row EXCEPT columns</td></tr>
<tr><td>Last-run compare</td><td>Only for weekly net-change feeds</td><td>Add the measure to the LSD download IBPL query parameter</td></tr>
<tr><td>Clearing</td><td>Add it to the weekly null-out procedure if it is a snapshot</td><td>Net change sends nulls for deleted keys, so check it is in the domain columns</td></tr>
<tr><td>Downstream</td><td colspan="2">Procedures, dashboards, outbound files and error reports that should use it</td></tr>
</table>
<p><b>Traps</b></p>
<ul>
<li>If the current run has the new column but the last-run download does not, the EXCEPT marks <b>every row</b> as changed on every run. The intra-day run slows down and pushes far more rows.</li>
<li>The first run after go-live sends a large net change anyway (all rows now differ). Plan it for a quiet slot or right after a weekly run.</li>
<li>Generated weekly pipelines regenerated later will lose manual edits unless they are marked high code.</li>
</ul>
<p><b>Test</b>: one dealer in the test tenant through both batches. Compare source, ODM and GraphCube values, and check the net-change row count on the second intra-day run is small again.</p>
<p><b>Example</b> (download query, illustrative):</p>
<pre><code>select ([Version].[Version Name].[CurrentWorkingView] * [Item].[Item] * [Location].[Location]
        * [Submitted Part].[Submitted Part Number] * [Time].[Day]) on row,
       ({Measure.[Dealer Inventory Quantity], Measure.[Dealer In Process Quantity],
         Measure.[&lt;New Measure&gt;]}) on column
where {[Location].[LA5].filter(#.Name in {&lt;dealer list&gt;})};</code></pre>`,
    tip: 'Bring up the last-run download query yourself. Most candidates forget that net change compares against a download, and that is exactly what breaks.'
  },
  't20-35': {
    s: 'Outbound dealer BOM rows come from an outbound LSD table that the dealer BOM submission stream appends to by batch id. The outbound only takes the latest unprocessed successful batch per dealer, and it drops rows with any null key into an error table. So I check which batches and dealers were picked, the error table, the batch status values, and the write-to-target flag. I also found a processed-flag step in our code that filters on the wrong business object.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which dealers and which run (06:00 or 20:00 UTC)? Missing rows inside a dealer's file, or whole dealers?</li>
<li>Missing compared to what: the planner's screen, or what the dealer submitted?</li>
</ul>
<p><b>The path (from the project code)</b></p>
<ol>
<li>Each dealer BOM submission is processed as an ad-hoc batch. Its LSU step also <b>appends</b> rows, tagged with the batch id, to the outbound LSD table, and the batch gets a status row in the ad-hoc batch status table.</li>
<li>The outbound timer starts three outbound pipelines. The dealer BOM one:
<ul>
<li>keeps rows whose key fields are all not null (serial prefix, both submitted parts, exchange strategy, ship-to, from and to item). Rows with nulls go to an error table, which is overwritten each run;</li>
<li>left-joins ODM for the customer name;</li>
<li>inner-joins to the status table: <b>only the latest batch per dealer</b> (row number by request time descending, 1) that has status success and is not yet processed;</li>
<li>appends to the outbound table, then writes to the target only if the write flag parameter is TRUE;</li>
<li>marks processed batches.</li>
</ul></li>
</ol>
<p><b>Likely causes</b></p>
<ul>
<li>A dealer submitted <b>two partial batches</b> between outbound runs. Only the latest is sent, so the earlier batch's rows are missing.</li>
<li>Rows with a null key (often ship-to or exchange strategy) were moved to the error table.</li>
<li>The batch status is not success (for example, the ad-hoc error threshold set status 4), so the whole batch was skipped.</li>
<li>The write flag was off, or the write failed after the outbound table was filled.</li>
<li>In both backups, the dealer BOM processed-flag step updates the <b>build-plan</b> business object, not dealer BOM. Dealer BOM batches are then never marked processed, and build-plan batches can be marked processed by the wrong pipeline. It is a copy-paste slip to raise and fix.</li>
</ul>
<p><b>Diagnose</b>: Task Logs print the batch ids picked. Query the status table for the dealer, the error table, and the outbound table by batch id, then compare with the target.</p>
<p><b>Fix</b>: correct the processed-flag filter, decide with the business whether all unprocessed batches should be sent (drop the latest-only rule, or merge batches), and re-send the affected dealers.</p>
<p><b>Example</b>:</p>
<pre><code>SELECT batch_id, request_ts, status, is_outbound_processed
FROM &lt;ad-hoc batch status table&gt;
WHERE business_object = 'Dealer BOM' AND dealer_code = '&lt;dealer&gt;'
ORDER BY request_ts DESC;</code></pre>`,
    tip: 'Show you read the selection logic (latest batch per dealer, null-key filter) rather than only the logs. And if you spotted a real defect like the wrong business-object filter, say so calmly with the fix.'
  },
  't20-36': {
    s: 'The 1,000 to 950 gap is IN or ODM rejects: type or format errors, missing mandatory fields, master-data misses, and duplicates beyond the one kept. Those are in the error tables and our reconciliation shows them as source, error and target counts. The 950 to 900 gap happens after ODM, where our reconciliation does not look: rows collapsing to the same GraphCube intersection, rows rejected at upload (bad records), or net change sending only differences.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How was each number counted? The raw source view, or the batch's filtered query? A count of the GraphCube download, or of the rows we sent?</li>
<li>Weekly (full) or intra-day (dealer-filtered)?</li>
</ul>
<p><b>What our reconciliation measures</b>: per interface, source count = IN rows (for intra-day, only the run's dealers), error count from the error summary (duplicates counted as extra copies), and target count = valid ODM rows. GraphCube is not in it.</p>
<p><b>Gap 0: source vs IN (check it first)</b>: the batch query is not the raw view. It has date windows (24 or 25 months) and drops rows where every quantity is zero. A count on the raw view can be higher than what was pulled.</p>
<p><b>Gap 1: 1,000 to 950 (IN/ODM)</b></p>
<ul>
<li>IN: data type and format checks. Rejected rows are excluded from ODM staging, which keeps only valid and warning rows.</li>
<li>ODM: mandatory keys, master-data check (for example, the dealer store not in the location table), custom validation (for example, back-order flag must be y or n), and "Reject All Duplicates Except 1".</li>
<li>Evidence: <code>IN_Error_Info</code> and <code>ODM_Error_Info</code> for the batch id, by reason. Source minus errors should equal target.</li>
</ul>
<p><b>Gap 2: 950 to 900 (ODM to GraphCube)</b></p>
<ul>
<li><b>Grain</b>: the LSU SELECT DISTINCT maps several ODM rows to one intersection, for example if the day is derived from a coalesce of dates or two rows differ only in a column not loaded.</li>
<li><b>Null keys</b>: the LSU trims empty strings to null. A row with a null member key cannot load.</li>
<li><b>Upload rejects</b>: the GraphCube push nodes have a bad-records folder per batch and a success threshold value of 50, so a push can succeed while rejecting rows <em class="uv">(meaning of the threshold field not in the source docs, verify)</em>. Look in the bad-records folder.</li>
<li><b>Net change</b>: only new or changed rows are sent, so a sent-row count of 900 is expected to be lower than 950.</li>
<li><b>How it was counted</b>: a GraphCube query with null measures filtered out, or a different version or time filter.</li>
</ul>
<p><b>Example</b> (grain check):</p>
<pre><code>SELECT COUNT(*) odm_rows,
       COUNT(DISTINCT CONCAT_WS('|', item, location, sub_part, day)) gc_keys
FROM &lt;ODM table&gt; WHERE is_valid IN (1, -1);</code></pre>
<p><b>Prevent</b>: add an LSU-sent count and a bad-records count to the reconciliation, so all three gaps are reported automatically.</p>`,
    tip: 'Explain each gap by layer, and say plainly that your reconciliation stopped at ODM and how you would extend it. Being honest about a gap in coverage comes across as senior.'
  },

  /* ===== t18: Explaining your project (scenarios, story templates) ===== */
  't18-13': {
    s: 'A good one: the weekly batch failed in the post-load procedures early on a Saturday. The tenant stayed inactive, the status flag stayed "running", so every intra-day run aborted. I recovered it within [X hours]: fixed the cause, reran only the failed dealer-set group, made sure the end steps ran, then fixed the root cause and added alerts. Fill in your own details.',
    a: `<p><b>How to use this</b>: a first-person STAR story built on real design facts. Replace the [placeholders] with your own details, and only claim what you did.</p>
<p><b>Situation</b></p>
<p>"I was [role] on a manufacturing aftermarket planning project, about [N] months in. The weekly batch starts Saturday 03:30 UTC. It sets the tenant inactive, takes a backup, loads 24 feeds through IN, ODM and LSU, then runs post-load procedures in five parallel dealer sets before reactivating the tenant. On [date] I got a failure email at [time]: one post-load set had failed on [procedure / timeout / error]."</p>
<p><b>Why it was hard</b></p>
<ul>
<li>The tenant was inactive, so planners would be locked out on Monday if the batch did not finish.</li>
<li>The weekly status flag stayed "running", so every 4-hourly intra-day run waited, aborted and sent abort emails.</li>
<li>The common save and the end gate wait for all five sets. One failed group blocked everything.</li>
</ul>
<p><b>Actions</b></p>
<ol>
<li>Read the failure email and Task Logs. The cause was [e.g. a timeout on group [G] in set [S] after a large dealer was added to set 1 by the auto-mapping / a data issue in [feed]].</li>
<li>Fixed it [e.g. increased the timeout / corrected the data / moved the dealer to its own group], with [functional lead]'s agreement.</li>
<li>Reran only the failed set pipeline. Its current group is held in a parameter, so only that group ran again. I watched the loop continue and executed the common save by hand because [the event window had passed / not applicable].</li>
<li>Made sure the end chain ran: end backup, reset access control, tenant active, archive, summary email, batch end (which clears the flag).</li>
<li>Told the planners and the intra-day users, and confirmed the next intra-day run started normally.</li>
</ol>
<p><b>Result</b></p>
<p>"The tenant was back by [time], [N hours] before business start. No data was lost. The aborted intra-day runs had not moved the signal last-run time, so the next run picked up all dealers."</p>
<p><b>What I changed afterwards</b></p>
<ul>
<li>Rebalanced dealer groups by volume. [Set duration went from X to Y.]</li>
<li>An alert when a status flag has been "running" longer than [N] hours.</li>
<li>A recovery runbook (rerun point per stage, end-chain checklist).</li>
</ul>
<p><b>Other true-to-design stories you could use</b> (pick the one you actually lived):</p>
<ul>
<li>Open PO totals doubled after intra-day runs: the append-only PO stream vs delete-and-reinsert inventory.</li>
<li>A source view returned zero rows: the valid-records guard kept last week's data, and we added a row-drop alert.</li>
<li>A deactivated dealer kept stale inventory, because the null-out only covers dealer-stores in the feed.</li>
</ul>`,
    tip: 'Keep the story to about two minutes: one line of context, the stakes, three or four actions, a number, and one prevention. Say "I" for what you did and "we" for team decisions, and never claim something you cannot explain in follow-up questions.'
  },
  't18-14': {
    s: 'We built quality in layers. The source queries filter windows and empty rows. A freshness check flags stale views. IN checks types, ODM checks mandatory fields, master data and duplicates. An error threshold fails the batch above 5% mandatory errors, and null-outs only run when the new feed has valid rows. Then error reports and reconciliation go back to the source team every batch. Add your own numbers: [error rate], [issues caught].',
    a: `<p><b>How to use this</b>: first-person template. Use the layers as your structure and add [your numbers].</p>
<p><b>"We treated data quality as layers, each catching a different kind of problem."</b></p>
<table>
<tr><th>Layer</th><th>What it does in our project</th><th>What it catches</th></tr>
<tr><td>Freshness</td><td>Before the pull, a step reads the source signal view, keeps the feeds due that day (cadence table), and flags any not refreshed since the last batch. It emails a warning but does not stop the batch.</td><td>Stale source data</td></tr>
<tr><td>Source query</td><td>Explicit columns for key feeds, date windows (24 or 25 months), drop rows where all quantities are zero</td><td>Noise, out-of-range dates</td></tr>
<tr><td>IN</td><td>Data type and format checks, rows flagged invalid, errors to the IN error table</td><td>Bad formats</td></tr>
<tr><td>ODM</td><td>Mandatory keys, master-data checks (for example, dealer store must exist), custom checks (for example, back-order flag y or n), keep one duplicate</td><td>Business-rule violations, orphans, duplicates</td></tr>
<tr><td>Error threshold</td><td>After ODM: mandatory-error % above 5 fails the pipeline. It also saves the valid row count.</td><td>Broken feeds</td></tr>
<tr><td>Safe clearing</td><td>Null-out procedures only run if the valid count is above 0</td><td>Wiping data with an empty feed</td></tr>
<tr><td>Upload</td><td>GraphCube pushes write rejected rows to a bad-records folder per batch</td><td>Missing members</td></tr>
<tr><td>Reporting</td><td>Error-detail reports and per-interface reconciliation (source, error, target counts), written back to the source system; summary email</td><td>Silent row loss</td></tr>
</table>
<p><b>"How I used it day to day"</b></p>
<ul>
<li>Every Monday I [reviewed the reconciliation and error report / sent the top reject reasons to the source team].</li>
<li>Example: [a spike in parts rejects caused by a renamed column in a SELECT * view]. We [moved the feed to an explicit column list].</li>
<li>For the intra-day incremental loads I checked that deletes were scoped: inventory deletes and reinserts by dealer and store, while open PO filters by dealer list and appends.</li>
</ul>
<p><b>"Results"</b>: [reject rate went from X% to Y%], [N incidents caught before planners saw them], [reconciliation sign-off time].</p>
<p><b>"What I would add"</b>: the reconciliation stops at ODM. I would add LSU-sent and bad-record counts, a row-drop check against last week, and a dealer-level check (if every row for a dealer fails, skip that dealer's delete).</p>`,
    tip: 'Answer with a structure (layers) plus one concrete incident. Ending with a gap you would close shows ownership, which matters more at 4+ years than listing checks.'
  },
  't18-15': {
    s: 'First I measure. I take per-pipeline and per-task times from the runtime details, map them onto the batch chain and find the critical path. Then I go after the biggest items: the post-load procedure sets (balance groups, since the common save waits for the slowest set), Spark sizing, reloading feeds that did not change, the two full backups, and steps that do not need to be on the critical path. I agree a target per stage and change one thing at a time.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Why half? Is the goal the tenant back earlier on Saturday, or fresher data? What is today's duration [X h] and which part is fixed (backups, procedures)?</li>
<li>Can any work move to the intra-day batch, or be skipped when a feed did not change?</li>
</ul>
<p><b>Step 1: measure</b></p>
<ul>
<li>The runtime-details step already records each pipeline's and task's start and end times through the API. Put three weeks of them on the batch chain and find the critical path.</li>
<li>The batch is a chain of gates (pull, IN, pure dimensions, ODM, LSD, null-outs, subject-area dims and facts, KPIs, post-load sets, end). Parallel branches only help if they are off the critical path.</li>
</ul>
<p><b>Step 2: the usual levers</b></p>
<table>
<tr><th>Stage</th><th>Lever</th></tr>
<tr><td>Post-load sets</td><td>Balance dealer groups by volume. The common save waits for all five sets, so the slowest set sets the pace. Review save flags (fewer saves). Tune heavy procedures with the functional team.</td></tr>
<tr><td>Snowflake pull</td><td>Explicit columns instead of SELECT *. Check whether the iterator runs views in parallel <em class="uv">(iterator parallelism setting not in the source docs, verify)</em>.</td></tr>
<tr><td>Unchanged feeds</td><td>The freshness check already knows which views were not refreshed. Skip reloading those instead of reloading the same data.</td></tr>
<tr><td>Spark</td><td>Right-size per pipeline: Large or XLarge for the heavy ODM and LSU jobs, XSmall for small ones so they do not hold cluster capacity.</td></tr>
<tr><td>GraphCube upload</td><td>More net-change LSUs, so only differences are sent.</td></tr>
<tr><td>Backups</td><td>Two full backups per run. Agree with the platform owner whether both are needed every week.</td></tr>
<tr><td>Off the critical path</td><td>Error reports, reconciliation, archive and report outbound run in parallel or after the tenant is active.</td></tr>
<tr><td>Monthly work</td><td>Make sure monthly procedures only run when the monthly flag is set.</td></tr>
</table>
<p><b>Step 3: deliver safely</b></p>
<ul>
<li>A target per stage that adds up to the goal, for example [procedures X to Y h, LSU X to Y h].</li>
<li>One change per week, measured, with a rollback plan. Tested in the test tenant with production-like volume.</li>
<li>Results: "[We went from X h to Y h, the tenant was back at HH:MM]".</li>
</ul>
<p><b>Be honest about limits</b>: if most of the time is in GraphCube procedures, the integration alone cannot halve it. Say so early and bring the functional and platform teams in.</p>`,
    tip: 'Start with "measure the critical path", not with a list of tricks. Then name the project-specific bottleneck (the common save waits for the slowest set). That combination is what a senior answer sounds like.'
  },
});
