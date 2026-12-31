// Project Story page: "Production view". How to check what happened in a batch.
// Generic on purpose: no client, tenant, account, schema or project-specific object names.
// Project-specific control tables use placeholder names (global_batch_status, ...): the real name differs per project.
// Sources kept privately (review/project_ops_sources.md).
window.INT3_PROJECT_OPS = {
  intro: `Every batch leaves a trail keyed by its <b>batch_id</b> (<code>yyyyMMdd_HHmmss</code>, the batch start time). To check a batch I look at the batch-status table first (is it still running?), then Monitor Logs, then the control tables below in <code>ekg_schema_&lt;tenant&gt;</code>, always filtered on that batch id. I run the checks in Data Explorer or in a test PySpark step with <code>spark.sql</code> <em class="uv">(a SQL editor in Data Explorer is not in the source docs, verify; the docs show Data Preview and Table Info)</em>.`,

  tables: [
    {
      name: 'Batch details audit table (BatchDetailsNew)',
      what: `One row per generated IN, ODM and LSU validate step. The last block of each transformer inserts it: <code>batchid</code>, <code>pipeline_name</code>, <code>delta_table_name</code>, <code>total_row_count</code>, <code>task_name</code>, <code>task_start_time</code>, <code>task_end_time</code>, tenant and batch type. Append only.`,
      answers: `Did this step run for this batch? How many rows did each layer table get? Which validate task was slow? Which steps are missing compared with last week?`,
      sql: `SELECT pipeline_name, delta_table_name, total_row_count,
       task_start_time, task_end_time
FROM   batchdetailsnew
WHERE  batchid = '20260103_033000'
ORDER  BY task_start_time;`,
      caveat: `The row count is taken <b>before</b> validation, so it includes rejected rows. The column is <code>batchid</code>, not <code>batch_id</code>. The generated code writes NULL for pipeline start and end and a fixed batch type, so use the task times. A rerun inserts a second row for the same batch id. Error and warning counts are only logged, not stored here.`
    },
    {
      name: 'IN error table (IN_Error_Info)',
      what: `Rows appended by every IN step for rows that fail a data type or format check: <code>record_id</code>, <code>table_name</code>, <code>error_field</code>, <code>error_reason</code>, <code>error_severity</code> (-1 warning, -2 error), <code>batch_id</code>, <code>log_timestamp</code>.`,
      answers: `Why were rows flagged at IN? Which field and which rule? How many per feed? Did a source change (new format, new column) cause a spike?`,
      sql: `SELECT table_name, error_field, error_reason, error_severity,
       COUNT(*) AS rows_hit
FROM   in_error_info
WHERE  batch_id = '20260103_033000'
GROUP  BY table_name, error_field, error_reason, error_severity
ORDER  BY rows_hit DESC;`,
      caveat: `<code>record_id</code> joins back to the IN table, but IN tables are overwritten every run, so the join only shows the bad values while the IN table still holds that batch (our error report does this join). A rerun appends the errors again: check <code>log_timestamp</code> before you add counts up. <code>error_field</code> can hold several fields separated by <code>|</code>.`
    },
    {
      name: 'ODM error table (ODM_Error_Info)',
      what: `Same columns as the IN error table. Appended by each ODM step after its checks: mandatory, data type, parser, master data, duplicates (one kept). The error-threshold steps read it: if mandatory errors are more than 5% of the ODM table's rows, the step fails on purpose and the chain stops.`,
      answers: `Why are rows missing in ODM? Master-data miss or missing key? Why did the threshold step stop the batch? Which feed had a reject spike this week?`,
      sql: `SELECT table_name, error_reason, error_severity, COUNT(*) AS rows_hit
FROM   odm_error_info
WHERE  batch_id = '20260103_033000'
  AND  table_name = 'ODM_<your_table>'   -- placeholder
GROUP  BY table_name, error_reason, error_severity
ORDER  BY rows_hit DESC;`,
      caveat: `The threshold counts only reasons that contain "mandatory", so a big master-data miss does not stop the batch. Our error report labels duplicate reasons as warnings. Bad rows are most likely kept in the ODM table with <code>is_valid = -2</code> <em class="uv">(inferred, verify)</em>: the recon and threshold code filter <code>is_valid &lt;&gt; -2</code>, so do the same when you count.`
    },
    {
      name: 'Global batch-status table (+ its history table)',
      what: `One row with one column per batch type (weekly, intra-day, ad hoc) plus a month-first-day flag. Polling start logs the batch as initiated (-1), the init step sets it running, the end step clears it. A history table appends one row per event with the batch id. Every poller reads the other batches' columns before it starts. Name differs per project.`,
      answers: `What is running right now? Why does the intra-day batch keep aborting? Did the last batch close cleanly? Is the month-first-day flag set?`,
      sql: `-- table names differ per project
SELECT * FROM global_batch_status;

SELECT * FROM global_batch_status_history
ORDER  BY batch_id DESC
LIMIT  20;`,
      caveat: `A failed or abandoned batch leaves its column set until someone resets it, so the other poller waits, then aborts. A manual Execute skips polling, so a step can run while the table says idle. The reset value is written by a shared library that is not in the backup <em class="uv">(inferred: 0, verify)</em>. A maintenance job deletes history older than a month.`
    },
    {
      name: 'Signal (freshness) history table',
      what: `Appended by the signal check at the start of the weekly batch: every signal row as <code>RAW</code>, the feeds due that day (per a cadence table) as <code>FULL</code>, and the due feeds whose data-ready time is not after the last batch id as <code>NOT REFRESHED</code>. Columns include <code>INTERFACE</code>, <code>DATAREADYTIMESTAMP</code>, <code>BATCHID</code>, <code>TYPE</code>, <code>UPDATETIMESTAMP</code>. The intra-day batch keeps its own history with a dealer column. Name differs per project.`,
      answers: `Did we load stale data this week? Which feeds were late? Which dealers triggered this intra-day run?`,
      sql: `-- table name differs per project
SELECT INTERFACE, DATAREADYTIMESTAMP, UPDATETIMESTAMP
FROM   weekly_signal_history
WHERE  BATCHID = '20260103_033000'
  AND  TYPE = 'NOT REFRESHED'
ORDER  BY INTERFACE;`,
      caveat: `The check only warns. The batch still loads whatever the source holds. "Last batch id" is written by the batch end step, so the compare is against the last batch that reached its end. The weekly and intra-day tables name the batch column differently (<code>BATCHID</code> vs <code>Batch_ID</code>): check the columns with DESCRIBE.`
    },
    {
      name: 'Batch runtime details table (batch statistics)',
      what: `Written near the end of each batch (weekly: after the batch end step; intra-day: after the post-load procedures). A step calls the Int3 execution-view API for the batch's pipelines and tasks and appends <code>BatchID</code>, <code>PipelineName</code>, pipeline and task start, end and duration in minutes, <code>task_name</code> and <code>ProcParameterValue</code>. Name differs per project.`,
      answers: `Where did the time go? Which procedure set ran long? Is this week slower than last week? What parameters did a procedure run with?`,
      sql: `-- table name differs per project
SELECT PipelineName, task_name,
       CAST(task_duration_mins AS DOUBLE) AS mins
FROM   batch_runtime_details
WHERE  BatchID = '20260103_033000'
ORDER  BY mins DESC
LIMIT  20;`,
      caveat: `Durations are stored as strings, so cast them. A batch that failed early has no rows here, because the step runs at the end. The table's create pipeline has drop-and-create switched on: running it again wipes the history.`
    },
    {
      name: 'Data reconciliation table',
      what: `One row per interface per batch: <code>Interface</code>, <code>o9BatchID</code>, <code>SourceCount</code> (IN rows; intra-day: only the run's dealers), <code>ErrorCount</code> (from the error summary, duplicates as extra copies), <code>TargetCount</code> (ODM rows with <code>is_valid &lt;&gt; -2</code>). It deletes the old row for the same interface and batch, then inserts. A second table compares LSU row counts with IBPL counts from GraphCube. Names differ per project.`,
      answers: `Where were rows lost, source to ODM? Does source = errors + target? Did a feed load zero rows?`,
      sql: `-- table name differs per project
SELECT Interface, SourceCount, ErrorCount, TargetCount,
       SourceCount - ErrorCount - TargetCount AS gap
FROM   data_reconciliation
WHERE  o9BatchID = '20260103_033000'
ORDER  BY gap DESC;`,
      caveat: `It stops at ODM. Gaps after ODM (rows merging into one intersection, upload rejects, net change) need the LSU-versus-GraphCube table, which in one tenant was still run on demand. This table is rerun-safe; the error tables and BatchDetailsNew are not.`
    }
  ],

  layers: {
    'Source': {
      ids: ['t19-05', 't19-06', 't20-03', 't20-05', 't20-25'],
      failures: [
        { symptom: 'The freshness mail lists feeds as not refreshed.',
          cause: `The source view's data-ready time is not after the last batch id. The check only warns, so the batch goes on with old data.`,
          look: `Signal history table, <code>TYPE = 'NOT REFRESHED'</code> for the batch id. Ask the source team before deciding to rerun that feed later.` },
        { symptom: 'The warehouse pull fails with a key or decryption error.',
          cause: `Key-pair auth: the private key sits in a protected system value and is decrypted in memory. A rotated key, wrong passphrase or changed user breaks it.`,
          look: `Task Logs of the pull step (search <code>Traceback</code>), then the connection param set and the protected value.` },
        { symptom: 'One iteration of the weekly pull keeps running for hours.',
          cause: `A single view hangs inside the iterator pull.`,
          look: `Monitor Logs: find the stuck iteration, <b>Kill Execution</b>, fix, then Rerun. Rerun keeps the same batch id.` }
      ]
    },
    'IN': {
      ids: ['t09-03', 't09-07', 't11-01', 't11-09', 't20-12'],
      failures: [
        { symptom: 'Many rows flagged -2 at IN after a source change.',
          cause: `A data type or format check fails, for example a new date format. Some date patterns in the field specs use <code>mm</code> (minutes) where months were meant.`,
          look: `IN error table grouped by <code>error_field</code> and <code>error_reason</code> for the batch, then the field spec of that IN step.` },
        { symptom: 'A new source column never reaches ODM.',
          cause: `The IN step aligns columns to its defined field list, so an undefined column is ignored, not an error.`,
          look: `The IN step's field list, then ODM and LSU. Add the field in each layer and map it.` },
        { symptom: 'You need last week\u2019s rows, but the IN table shows only today\u2019s data.',
          cause: `IN tables are overwritten every run. Only the error table keeps history.`,
          look: `The batch archive folder named by batch id (files are moved there at batch end).` }
      ]
    },
    'ODM': {
      ids: ['t09-04', 't11-10', 't19-18', 't20-13', 't20-28'],
      failures: [
        { symptom: 'The error-threshold step fails and the chain stops.',
          cause: `Mandatory errors are more than 5% of the ODM table's rows. The step raises an error on purpose.`,
          look: `ODM error table for the batch and table, reasons with "mandatory". Fix the source or decide with the business before you rerun or skip.` },
        { symptom: 'Valid-looking rows are missing in ODM for one dealer.',
          cause: `Master-data check: the dealer location is not in the location master yet (new dealer or new store).`,
          look: `ODM error table, master-data reason, then the location master table for that code.` },
        { symptom: 'Open PO rows doubled after two quick intra-day runs.',
          cause: `Intra-day open POs are <b>appended</b> in ODM (no delete). The old rows are cleared later, in the LSU net-change step. If that step did not run, both copies stay.`,
          look: `Count ODM rows per dealer per batch, then check that the LSU net-change step ran for both batches (BatchDetailsNew, Monitor Logs).` }
      ]
    },
    'LSU': {
      ids: ['t09-05', 't19-11', 't20-07', 't20-17', 't09-18'],
      failures: [
        { symptom: 'An LSU pipeline fails mid-batch and nothing downstream starts.',
          cause: `Downstream steps wait on an "All" success event. One failed upstream blocks them.`,
          look: `Task Logs, fix, republish if code changed, Rerun. If the event window has passed, Execute the next pipeline yourself (use the run-order list).` },
        { symptom: 'The LSU table has fewer rows than ODM.',
          cause: `LSU reads only <code>is_valid IN (1, -1)</code>, so -2 rows stop here. Rows can also merge to one GraphCube key.`,
          look: `Count ODM rows by <code>is_valid</code>, then the recon table's TargetCount.` },
        { symptom: 'Net change sent nothing, but the source changed.',
          cause: `Net change compares the new result with the LSD download of GraphCube using EXCEPT. If that download is stale or the change is in a column not compared, nothing differs <em class="uv">(inferred, verify)</em>.`,
          look: `The LSD table's row count and when it was written, then the LSU net-change output for that batch.` }
      ]
    },
    'GraphCube': {
      ids: ['t06-12', 't06-10', 't13-12', 't20-27', 't20-36'],
      failures: [
        { symptom: 'The upload step is still running after an hour.',
          cause: `Large file or a busy model. Our upload nodes wait up to 240 minutes with 2-minute polling.`,
          look: `Monitor Logs for the upload task, then Detailed Logs. Do not kill it too early.` },
        { symptom: 'Upload succeeded but some rows are not in the model.',
          cause: `Rows refused by GraphCube, for example "member not found" because the dimension load had not run first.`,
          look: `The bad-records folder for that batch and pipeline, then the dimension load order.` },
        { symptom: 'Planners say the dashboard did not update after the batch.',
          cause: `A post-load procedure set failed or was skipped. Null-out steps also skip when the feed had zero valid rows.`,
          look: `Runtime details table for the procedure tasks of that batch, then Task Logs. An IBPL check in the model confirms the data.` }
      ]
    },
    'LSD / Outbound': {
      ids: ['t09-06', 't19-22', 't19-23', 't20-11', 't20-35'],
      failures: [
        { symptom: 'An outbound file was sent twice.',
          cause: `The outbound picks the latest finished batch whose processed flag is 0 or empty. The steps that set the flag are Manual in our backup, so the flag may not be set <em class="uv">(inferred, verify)</em>.`,
          look: `The outbound batch-data status table: status and processed flag per business object and batch id.` },
        { symptom: 'The outbound end mail never arrives.',
          cause: `The end step waits for all three outbound pipelines to succeed. One failed.`,
          look: `Monitor Logs for the three outbound pipelines and their LSD download steps.` },
        { symptom: 'Outbound file is missing rows.',
          cause: `Outbound reads the LSD download of GraphCube, so it can only send what the model held when the download ran.`,
          look: `Row count of the LSD table vs an IBPL count in the model, then the outbound filters.` }
      ]
    }
  },

  batches: {
    'Weekly': {
      ids: ['t19-01', 't19-21', 't20-02', 't20-08', 't20-22'],
      watch: `The end steps. After a failure, make sure the tenant is set active again, the batch-status column is cleared and archive ran. If the status stays set, the intra-day polling keeps waiting and aborting all week.`
    },
    'Intra-day': {
      ids: ['t19-02', 't20-01', 't20-04', 't20-06', 't20-23'],
      watch: `The dealer list per run. No dealers means the batch ends early, which is normal. The "last run" signal snapshot is only replaced at batch end, so after a failed run the next run picks up the same dealers again <em class="uv">(inferred, verify)</em>.`
    },
    'Outbound': {
      ids: ['t19-22', 't19-23', 't20-11', 't20-35'],
      watch: `The processed flag. If it is not set after a send, the next run sends the same batch again.`
    },
    'Monthly': {
      ids: ['t12-07', 't19-16', 't20-09', 't20-26'],
      watch: `The month-first-day flag in the batch-status table. The timer on the 1st writes it after a weekday check; the next intra-day run reads it and runs the rollover. If the rollover did not run, check that flag first, then the intra-day run after midnight.`
    }
  }
};
