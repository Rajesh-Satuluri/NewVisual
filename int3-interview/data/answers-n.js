window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ===== t06: Monitoring & Debugging (scenarios) ===== */
  't06-13': {
    s: 'Green only means no task failed, not that rows were written. I first confirm I am looking at the right folder with the resolved parameter values, then check whether a step was skipped (conditional branch, precondition, Skip settings), whether the input was empty or filtered to zero rows, and whether a later archival step moved the files away.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which folder am I looking at, and is it really the directory of the output data node (store root + node directory, after parameters are resolved)?</li>
<li>Did every operator succeed, or did some show <i>skipped</i>? Is this a one-off or every run?</li>
</ul>
<p><b>Diagnose (in this order)</b></p>
<ol>
<li><b>Monitor Logs</b>: expand the run and look at each operator's state. A Conditional branch that was not taken, a transformer whose <b>Precondition Checking Code</b> returned False, or a pipeline with <b>Skip Pipeline</b> / Skip Transformer set all show as skipped, and the run still ends green.</li>
<li><b>Task Logs</b> of the writing step: read the resolved runtime parameters and the target path. A parameter like <code>{{Alias.Directory}}</code> with a wrong value writes to a different folder. Check that folder in <b>File Manager</b>.</li>
<li><b>Input</b>: was the source file there? A source node with <i>Optional File(s)</i> set does not fail when the file is missing, so the transform runs on nothing. Log the input count.</li>
<li><b>Code</b>: a filter or inner join that removes every row, or the result assigned to <code>output_002</code> while you look at the node of <code>output_001</code>. In Overwrite mode, an empty result replaces yesterday's files with an empty output.</li>
<li><b>Later steps</b>: an Archival transformer at the end of the chain sends files from the working folders to <code>/Archive/{{o9.currentdate}}</code>. Look there before you assume nothing was written.</li>
<li>For Delta outputs, the data is in a table, not a file folder: check it in <b>Data Explorer</b>.</li>
</ol>
<p><b>Fix</b>: correct the parameter, path, branch condition or code; publish; then Execute (a Rerun keeps the old parameter values).</p>
<p><b>Prevent</b>: log input and output counts in every PySpark step and fail on purpose when a mandatory output is empty, so "green but empty" becomes a red run with a clear message.</p>
<p><b>Example</b></p>
<pre><code>n_in = input_001.count()
output_001 = input_001.filter("qty &gt;= 0")
n_out = output_001.count()
print(f"rows in={n_in} out={n_out}")
if n_out == 0:
    raise Exception("Output is empty: check the source file and filters")</code></pre>`,
    tip: 'Say early that "success" is an Airflow state, not a data check. Interviewers want to hear that you verify counts, not just colours.'
  },
  't06-14': {
    s: 'Usually the fix never reached the DAG: I did not publish, I published a different pipeline or copy, or I used Rerun, which keeps the old parameter values. The other common case is that the error comes from the data or a shared library, not from the code I changed. I check the code shown in the new run\'s log and compare the timestamps.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is the new error log really from the new run (time stamp, run id), or am I reading the old one? Monitor Logs has one refresh for the operator state and one for the whole job.</li>
<li>Did I edit the pipeline that actually runs, in the right tenant?</li>
</ul>
<p><b>Diagnose: the usual misses</b></p>
<table>
<tr><th>Miss</th><th>How to check</th></tr>
<tr><td><b>Not published</b>. Publish generates the Airflow DAG; saving the transformer is not enough.</td><td>Publish logs in Monitor Logs ("Show logs for" → Publish).</td></tr>
<tr><td>Published a <b>copy</b> or a non-orchestrator, or edited the dev tenant but ran prod.</td><td>Pipeline name in the run, tenant URL.</td></tr>
<tr><td><b>Rerun</b> instead of Execute. Rerun continues the latest run with the same parameter values. If the cause was a parameter value, the error repeats.</td><td>Resolved runtime parameters at the top of the Task Log.</td></tr>
<tr><td>The error comes from <b>data</b>: same bad file, same bad row.</td><td>Source file in File Manager, error tables for the batch id.</td></tr>
<tr><td>The failing code is in a <b>shared library</b> (for example a user-exit or validator library in the Conda environment), not in the transformer.</td><td>Read the traceback: which file and line?</td></tr>
<tr><td>The same code exists in <b>another transformer</b> or pipeline and that one failed this time.</td><td>Operator name in Monitor Logs.</td></tr>
</table>
<p><b>Fix</b>: publish the right pipeline, check that the publish log is clean, then Execute (or Rerun if parameters are fine and you only want the failed step). For a library fix, update the library in the Python environment <em class="uv">(not in the source docs, verify)</em> before rerunning.</p>
<p><b>Prevent</b>: a simple habit list: edit → publish → check publish log → run → read the <i>new</i> log. Keep code in git so you can diff what is deployed with what you think is deployed. The full generated code for a Spark step is in the <code>user_def</code> folder in File Manager, which shows what actually ran.</p>`,
    tip: 'Answer with the "publish, rerun vs execute, wrong log" trio quickly. It shows you have made these mistakes before and learned from them, which is what a 4-year candidate should sound like.'
  },
  't06-15': {
    s: 'Int3 embeds my transformer code inside its own generated code, so the indentation I see in the editor is not the whole picture. Mixed tabs and spaces, a first line indented by a paste, or invisible characters break it. The o9 FAQ says to open the full generated code in the user_def folder in File Manager, find the line, fix the indentation, publish and rerun.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which line number does the error give, and is it a line of my code or of the generated wrapper?</li>
<li>Was the code pasted from a notebook, an IDE, a chat or an email?</li>
</ul>
<p><b>Why it happens</b></p>
<p>The FAQ is explicit: user code is embedded within the Int3 auto-generated code, so improper indentation leads to syntax errors. The wrapper reads the inputs (<code>input_001</code>), runs your block, then writes <code>output_001</code>. The line number in the log refers to the combined file, not to your editor.</p>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs of the Spark operator: search for <code>Traceback</code> and read a few lines around it.</li>
<li>File Manager → <code>user_def</code> folder → open the generated code with File Preview and go to the line number. Now you see your code in context.</li>
<li>Look for:
<ul>
<li>tabs mixed with spaces (the editor shows them the same);</li>
<li>the first line indented by one space after a paste;</li>
<li>a long statement split over lines without brackets;</li>
<li>non-breaking spaces or smart quotes copied from a document or chat;</li>
<li>an <code>if</code> or <code>def</code> with an empty body after you commented code out.</li>
</ul></li>
<li>If the code never reached Spark (no application in Cluster Job Details), the FAQ says the cause is usually a syntax error or wrong Spark parameters.</li>
</ol>
<p><b>Fix</b>: retype the indentation with 4 spaces, start top-level statements in column 1, put long statements inside brackets, publish, then rerun.</p>
<p><b>Example</b></p>
<pre><code># breaks: one leading space and a split line
 output_001 = input_001.select(col("Item"),
col("Qty"))

# works
from pyspark.sql.functions import col
output_001 = input_001.select(
    col("Item"),
    col("Qty"),
)</code></pre>
<p><b>Prevent</b>: write and lint the code in an IDE first (spaces only, Python 3), keep it in git, and paste plain text. A quick local check with <code>python -m py_compile</code> on a file that wraps your block catches most of these.</p>`,
    tip: 'Mention the user_def folder by name. It is the detail from the official FAQ that proves you have debugged real Int3 Spark code, not just generic Python.'
  },
  't06-16': {
    s: 'I get the Spark application name from the Task Log (search "appname" or "submitted to Livy", or use the int3-tenantid-transformername prefix), then open Debugging, Cluster Job Details, search it, expand it and read the driver pod logs. If the app is not there, it is usually a syntax error or bad Spark parameters. If it is stuck starting, it is resources, so I read the driver pod events and raise a ticket.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Did it fail fast (seconds) or after a long time? Fast usually means submit or syntax problems; slow means data volume, memory or timeouts.</li>
<li>Did it run fine before? What changed: data volume, code, Spark param set, Python environment?</li>
</ul>
<p><b>Diagnose (where to look next, in order)</b></p>
<ol>
<li><b>Spark Logs</b> and <b>Detailed Logs</b> buttons on the operator in Monitor Logs (driver and executor details, platform component logs).</li>
<li><b>Find the application</b>: in the Task Log search <code>appname</code> or <code>submitted to Livy</code>. Int3 Spark apps always start with <code>int3-{tenantid}-{transformername}</code>.</li>
<li><b>Debugging workspace → Cluster Job Details</b> (platform 2024Q4P3+): paste the app name, expand the row, click <b>View Logs</b> on the Driver POD. The real Python or Java error is usually here.</li>
<li><b>App not listed</b>: per the FAQ, the code has syntax errors or the Spark parameter set is wrong (for example a bad memory value or a Python path to an environment that does not exist).</li>
<li><b>App stuck in "starting"</b>: review the Spark events of the driver pod. Usually not enough resources; raise a ticket to add Spark nodes.</li>
<li><b>App ran and died</b>: look for out-of-memory, lost executors, heartbeat or network timeouts, broadcast timeouts. These point to data volume or skew.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Code errors: fix, publish, rerun.</li>
<li>Memory or timeouts: use a bigger Spark param set, or tune values in the Spark ParamSet (driver and executor memory, executors, heartbeat interval, network timeout, broadcast timeout, AQE skew join). Remove <code>collect()</code> / <code>toPandas()</code> on big data.</li>
<li>For a hard case, set delete-on-termination to false in the Spark ParamSet so the pods stay for inspection, then switch it back.</li>
</ul>
<p><b>Prevent</b>: print row counts and stage markers in the code, size Spark param sets per pipeline (small for masters, large for big facts), and keep a note of normal run times so slow runs stand out.</p>
<p><b>Example</b> (Spark ParamSet values from the FAQ list)</p>
<pre><code>driver memory           4g    (default 2g)
executor memory         4g
dynamic allocation      true, min 2 / max 4 executors
heartbeat interval      300s
network timeout         400s
autoBroadcastJoinThreshold  -1   (turns off broadcast joins)</code></pre>`,
    tip: 'Recite the path "appname, Cluster Job Details, Driver POD, View Logs" in one breath. Then add the two FAQ diagnoses (not listed means syntax or params; stuck starting means resources).'
  },

  /* ===== t07: Packaging & Migration (scenarios) ===== */
  't07-11': {
    s: 'First I stop further imports and tell the colleague. Then I recover their version from the best copy I have: their source tenant or an earlier package (re-imported with Upsert for just their pipelines), or a workspace backup taken before the import. After that I re-resolve entities, republish and test. To prevent it, I back up before every import, use Upsert or a narrow package instead of a group-level Replace, and keep one promotion path.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which pipelines did the colleague change, and where does a good copy of their work exist: their dev tenant, a package version, a workspace backup?</li>
<li>Is the target tenant production? Is a batch about to run on the overwritten pipelines?</li>
</ul>
<p><b>Why it happened</b>: Replace works on the whole pipeline group. If the group exists in the target, Replace is even the default action. Everything in that group in the target is replaced by the package version, including changes made directly in the target.</p>
<p><b>Recover</b></p>
<ol>
<li><b>Freeze</b>: no more imports into that tenant; pause or skip affected pipelines if a batch is due.</li>
<li><b>Find the good version</b>, best option first:
<ul>
<li>the colleague's changes exist in another tenant: package <i>only their pipelines</i> there and import with <b>Upsert</b>, so the rest of the group stays as it is now;</li>
<li>a <b>workspace Backup</b> from before the import: Restore brings back the whole workspace, so it also undoes your own good changes and anything else done since. Use it only if that is acceptable, and redo your change afterwards;</li>
<li>no copy at all: rebuild their changes by hand from the backup file or their notes <em class="uv">(reading pipeline content from a backup file is not in the source docs, verify)</em>.</li>
</ul></li>
<li><b>Re-resolve</b> unresolved entities (secrets come in as parameters), re-check workspace parameter values, then <b>publish</b>.</li>
<li><b>Check schedules</b>: imports can leave stale schedule entries ("Upstream Pipeline not found in downstream PipelineSchedule"). List and delete duplicates through the schedules API if you see that error.</li>
<li><b>Test</b> one run of the affected chain and compare with the colleague.</li>
</ol>
<p><b>Prevent</b></p>
<ul>
<li>Take a workspace Backup before every import, named with the date and change.</li>
<li>One-way flow: changes are made in dev and promoted. No direct edits in test or prod, or if a hotfix is unavoidable, it is back-ported to dev the same day.</li>
<li>Prefer a package of the changed pipelines with <b>Upsert</b>. Use Replace only when you really want the target group to match the package exactly.</li>
<li>Version the package names (for example group_v1.4) and keep a change log of who imported what and when.</li>
<li>Agree a short "import window" with the team, so two people do not promote into the same group at once.</li>
</ul>`,
    tip: 'Own the mistake calmly and lead with containment, then recovery, then the process fix. Interviewers care more about the prevention list than the recovery steps.'
  },
  't07-12': {
    s: 'Unresolved entities are references the import could not fill, mostly protected values like passwords and keys, plus missing parameter values or stores. I open Unresolved Entities (or click Resolve right after import), use Where Used to see what depends on each one, enter the target environment\'s values, validate the data store connections, then publish and test a run.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How many entities, and of what kind: secrets, parameter values, data stores?</li>
<li>Do I have the target environment's credentials, or do I need the client's admin?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Right after import, the dialog offers <b>Resolve</b>. If you closed it, use <b>Unresolved Entities</b> in the bottom-left menu (it shows a progress percentage).</li>
<li>For each entity, use <b>Where Used</b> (Parameters page) to see which stores, pipelines or transformers depend on it.</li>
<li>Typical entries:
<ul>
<li>secret fields that became parameters on save: SFTP passwords, ADLS SAS keys, S3 keys, GCP service accounts, encryption keys;</li>
<li>runtime param sets whose values differ per environment;</li>
<li>workspace parameters (<code>o9LocalValueUserDefined</code>): the schema travels but the values do not, so mail recipients, retry and timeout settings are blank.</li>
</ul></li>
</ol>
<p><b>Fix</b></p>
<ol>
<li>Enter the target values in the Resolve screen, as in the tutorial (the SFTP password parameter).</li>
<li>Open each data store and run <b>Validate Connection</b>.</li>
<li>Re-point environment-specific values: tenant names, folder paths, source schema, recipients. Use system parameters like <code>{{o9.tenantname}}</code> where possible.</li>
<li>If connections still fail, use <b>Reprovision</b> (it refreshes the backend Airflow variables and connections).</li>
<li>Check that libraries and the Python environment the code expects exist in the target (Deployment → Python Environment). They are not in the package.</li>
<li><b>Publish</b> the orchestrator pipelines, then run a small test.</li>
</ol>
<p><b>Why it matters beyond the import</b>: the FAQ lists unresolved entities as a cause of "Unable to get Integration Server for Backup", so a forgotten entity can later break the full tenant backup step of the batch.</p>
<p><b>Prevent</b>: keep a per-environment checklist of every secret and parameter value, keep secrets out of code, and parameterise anything environment-specific so the list stays short.</p>`,
    tip: 'Mention the less obvious link: leftover unresolved entities can fail the FTB step later. It shows you think about the batch, not just the import screen.'
  },
  't07-13': {
    s: 'I build a package with only those two pipelines, not the whole group, and import it into the target with Upsert. Upsert updates the two pipelines inside the existing group and leaves the other 48 alone. Before that I back up the target workspace, and after it I resolve entities, check triggers, publish and test those two.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Do the two pipelines depend on anything new: a new data store, data node, parameter set, or a new upstream or downstream pipeline?</li>
<li>Are the target's versions of those two pipelines the same as dev's old versions, or did someone hotfix them in the target?</li>
</ul>
<p><b>Steps</b></p>
<ol>
<li><b>Back up</b> the target workspace (Backup/Restore).</li>
<li>In the source tenant: <b>Packages</b> → create a package (name, description, version, type Organization). In the selection tree pick <b>only the two pipelines</b>, not the group. Selecting the group name would select all 50.</li>
<li>In the target: Packages → Import → select the package. The group exists, so the default action is <b>Replace</b>. Change it to <b>Upsert</b>, which "allows modifying or merging pipelines within an existing Pipeline Group without replacing the entire Pipeline Group".</li>
<li><b>Resolve</b> unresolved entities if any.</li>
<li><b>Check connections and triggers</b>: data connectors to the other pipelines, event triggers that point to them or from them, schedules.</li>
<li><b>Publish</b> the orchestrator that owns them (publishing an orchestrator also publishes directly connected pipelines), then run or wait for the next batch and watch these steps.</li>
</ol>
<p><b>Watch-outs</b></p>
<table>
<tr><th>Risk</th><th>Mitigation</th></tr>
<tr><td>Data stores and nodes come with the package and may overwrite target settings.</td><td>Review the import list; re-validate store connections after import.</td></tr>
<tr><td>A changed output schema breaks the 48 unchanged downstream pipelines.</td><td>Check the readers of the changed output before promoting.</td></tr>
<tr><td>Target had a hotfix on one of the two.</td><td>Back-port it to dev first, or it is lost.</td></tr>
</table>
<p><b>Prevent</b>: keep a change list per release so you know exactly which pipelines changed; small, frequent packages are easier to review than full-group drops.</p>`,
    tip: 'The key words are "select only the pipelines" and "Upsert instead of the default Replace". Add the backup and the downstream-schema check to sound senior.'
  },

  /* ===== t08: Data Lake & Delta (scenarios) ===== */
  't08-09': {
    s: 'Append mode writes a new file every run, so the rerun added a second copy next to the first and the next step read both. I switch that output to Overwrite (or make the code replace its own slice), remove the duplicate files or rows, then rerun the downstream steps so the doubled data does not reach the GraphCube.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is the output a file data node (folder of part files) or a Delta table written in code?</li>
<li>Has the doubled data already gone further: ODM, LSU, GraphCube, an outbound file?</li>
</ul>
<p><b>Why</b>: in a PySpark transformer, Append is the default mode (the first connection is always Append) and "every time the transformer runs, it generates a new file". The downstream node reads the whole folder, so two runs mean double rows. Overwrite replaces the files. Overwrite is not offered for Spark SQL transformers.</p>
<p><b>Diagnose</b></p>
<ol>
<li>File Manager on the output folder: two sets of part files with different times.</li>
<li>For Delta: count by batch id or load time in Data Explorer.</li>
<li>Follow the data: did a later step aggregate the doubled rows (sums doubled) or load them?</li>
</ol>
<p><b>Fix and clean up</b></p>
<ol>
<li><b>File node</b>: edit the connection or transformer and set Mode to <b>Overwrite</b>, publish, and rerun. The rerun rewrites the folder. Or delete the older files in File Manager first.</li>
<li><b>Delta table written in code</b>: remove the duplicate load, then make the write idempotent.</li>
<li><b>Downstream</b>: rerun the steps that consumed the doubled data. If the GraphCube already got doubled sums, reload the corrected values for that slice; a net-change load only sends changed rows, so the corrected rows go out on the next run.</li>
</ol>
<p><b>Example</b> (Delta clean-up and an idempotent write, generic Delta Lake SQL)</p>
<pre><code>-- see the duplicate loads
SELECT batch_id, COUNT(*) FROM my_schema.fact_x GROUP BY batch_id;

-- remove the extra copy of one batch
DELETE FROM my_schema.fact_x WHERE batch_id = '20261231_101500';

# idempotent pattern in PySpark: delete this batch's slice, then append
spark.sql(f"DELETE FROM my_schema.fact_x WHERE batch_id = '{batch_id}'")
df.write.format("delta").mode("append").saveAsTable("my_schema.fact_x")</code></pre>
<p>If two loads carry the same batch id, deduplicate on the business key with <code>ROW_NUMBER()</code> and overwrite the table instead.</p>
<p><b>Prevent</b>: decide the mode for every output on purpose. Use Overwrite for layer tables and working folders, and Append only for history (error tables, batch statistics). Make each rerun safe: same input, same result.</p>`,
    tip: 'Say the phrase "every rerun must be idempotent". Then mention that Append is the default for the first connection, which is how this bug usually sneaks in.'
  },
  't08-10': {
    s: 'The Delta transaction log still points at parquet files that are gone, so reads fail with file-not-found. I stop the writers, find out what was deleted, and then rebuild: for layer tables that are fully reloaded each batch I recreate the table and rerun the pipeline; for history or baseline tables I restore from storage backups or the archive, and re-download baselines from the GraphCube. Then I lock down manual deletes.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which table, and which files: data files, the <code>_delta_log</code> folder, or the whole folder? Who deleted them and when?</li>
<li>Is the table rebuilt every batch (IN, ODM, LSU working tables), or does it hold history you cannot regenerate (error tables, batch statistics, a last-loaded baseline)?</li>
</ul>
<p><b>Why it fails</b> (general Delta Lake behaviour): a Delta table is parquet files plus a transaction log. The log lists which files make up the current version. If files the log points to are deleted outside Delta, every read of that version fails. Deleting files by hand is never the same as <code>DELETE</code> or <code>VACUUM</code>.</p>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs or Spark driver logs of the failing step: the missing file path.</li>
<li>Data Explorer: does the table still open? Table Info shows its details.</li>
<li>Pause the pipelines that write to it so nothing makes it worse.</li>
</ol>
<p><b>Fix, by type of table</b></p>
<table>
<tr><th>Table</th><th>Recovery</th></tr>
<tr><td>Rebuilt every batch (IN, ODM, LSU)</td><td>Drop and recreate the table (Spark SQL <code>DROP TABLE</code> / <code>CREATE TABLE ... USING delta</code>), then rerun the pipeline from its source. In an EKG setup, Instantiate Delta Table with <b>Incremental Create</b> may recreate a missing table <em class="uv">(not in the source docs, verify)</em>. Do not use Delete &amp; Recreate: it drops all EKG pipelines and tables.</td></tr>
<tr><td>Baseline for net change (LSD download)</td><td>Rerun the LSD download from the GraphCube; it rebuilds the "what was last loaded" copy.</td></tr>
<tr><td>History (error info, batch stats)</td><td>Ask o9 support whether storage versioning or backups can restore the files <em class="uv">(not in the source docs, verify)</em>. Otherwise accept the gap and recreate the table empty.</td></tr>
<tr><td>Raw inputs lost too</td><td>Reload from the <code>/Archive/...</code> copies of earlier batches.</td></tr>
</table>
<p>If only files of <i>older</i> versions were removed, reading the latest version may still work; time travel to those versions will not. Delta's <code>RESTORE</code> only helps if the files of the target version still exist.</p>
<p><b>Example</b></p>
<pre><code>DROP TABLE IF EXISTS my_schema.odm_x;
CREATE TABLE my_schema.odm_x (item STRING, qty DOUBLE, batch_id STRING) USING delta;
-- then rerun the ODM pipeline that fills it</code></pre>
<p><b>Prevent</b>: nobody deletes inside table folders from File Manager; clean-ups go through SQL (<code>DELETE</code>, <code>VACUUM</code>) in a reviewed pipeline; keep the archive step running; document which tables are rebuildable and which are not.</p>`,
    tip: 'Split the answer into "rebuildable" vs "history" tables. It shows you understand the EKG layers, not just Delta internals.'
  },
  't08-11': {
    s: 'File Preview only works up to 10 MB, so for a bigger file I use other routes: download it and check it locally, read it in a small PySpark or Spark SQL test step that logs counts and a sample, or write a small sample file I can preview. If the data lands in a Delta table, I just query it in Data Explorer.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What do I need to know: the header and layout, the row count, one specific record, or a data quality check?</li>
<li>Is it CSV or parquet? Is the same data already in a Delta table?</li>
</ul>
<p><b>Options</b></p>
<table>
<tr><th>Option</th><th>Good for</th></tr>
<tr><td><b>Data Explorer</b> (BDP 2.0): query the IN or ODM Delta table the file was loaded into</td><td>Counts, filters, finding one record. Fastest if the pipeline already ran.</td></tr>
<tr><td><b>Download</b> from File Manager (one file at a time), open locally with pandas or DuckDB</td><td>Full detail on one file. Check the client's data rules before downloading.</td></tr>
<tr><td><b>Test PySpark step</b> reading the file through a data node (File Manager can create the data node from the file)</td><td>Counts, schema, nulls, duplicates on the real size, printed to Task Logs.</td></tr>
<tr><td><b>Write a sample</b> (<code>limit</code> + <code>coalesce(1)</code>) to a scratch folder</td><td>A file under 10 MB you can open in File Preview.</td></tr>
<tr><td>Python transformer</td><td>Small checks only; the tutorial says it is not for heavy workloads.</td></tr>
</table>
<p><b>Example</b> (test step on the big file)</p>
<pre><code>df = input_001
print("rows:", df.count())
df.printSchema()
df.show(20, truncate=False)
# duplicates on the key
df.groupBy("item", "location").count().filter("count &gt; 1").show(10)
# small sample to preview
output_001 = df.limit(1000).coalesce(1)</code></pre>
<p><b>Watch-outs</b>: set the sample output to Overwrite so test runs do not pile up files; do the test in a scratch pipeline, not in the batch chain; delete the scratch output when done.</p>
<p><b>Prevent</b>: keep a reusable "profile a file" pipeline with a parameterised directory, so anyone can check a large file in a minute.</p>`,
    tip: 'Name the 10 MB limit, then give three routes in order of speed: Data Explorer, a profiling step, download. Interviewers like a reusable profiling pipeline.'
  },

  /* ===== t09: EKG Layers (scenarios) ===== */
  't09-15': {
    s: 'I follow the row through every hop and stop where it disappears: the source query and its filters, the landed IN file, the IN table and IN_Error_Info, the ODM table and ODM_Error_Info, the LSU table and its joins or net-change logic, the upload task log, and finally an IBPL query on the right version. BatchDetailsNew gives me the counts per step for the batch id.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>The exact keys of the row, the batch id that should have carried it, and when it was added to the source.</li>
<li>Which GraphCube entity and version should hold it?</li>
</ul>
<p><b>Trace, layer by layer</b></p>
<ol>
<li><b>Source pull</b>: did the batch query select it? Check the built query in the Task Log: the date window, the dealer or entity filter set by the signal (freshness) check, and whether that interface was due in this batch. A row added after the pull ran waits for the next batch.</li>
<li><b>RAW / IN file</b>: File Manager on the IN landing folder for that batch (or the archive folder): is the key in the parquet files?</li>
<li><b>IN table</b>: query it. If it is there with <code>is_valid = -2</code>, an error check stopped it. Look in <code>IN_Error_Info</code> for the batch id.</li>
<li><b>ODM table</b>: missing here means mandatory, master data or duplicate rules dropped it (for example "Reject All Duplicates Except 1" kept another row). Check <code>ODM_Error_Info</code>. In a delete-then-insert ODM, also check that the row's entity was in the refresh list.</li>
<li><b>LSU table</b>: an inner join (for example to a mapping or a dimension), a where clause, or a group-by can remove or merge it. In net-change pipelines, an unchanged row is not sent, which is correct if the GraphCube already had it.</li>
<li><b>Upload</b>: the upload task log shows rows sent and rejected. Facts are rejected when a dimension member does not exist yet, or a time or version member is wrong.</li>
<li><b>GraphCube</b>: query with the right version and members. A later post-load procedure or null-out step may have cleared it.</li>
</ol>
<p><b>Example</b></p>
<pre><code>-- counts per step for the batch
SELECT * FROM ekg_schema_x.batchdetailsnew WHERE batch_id = '20261231_031500';
-- is the row in IN, and how was it flagged?
SELECT record_id, is_valid FROM ekg_schema_x.in_factx WHERE item = 'P123' AND location = 'L9';
SELECT * FROM ekg_schema_x.odm_error_info WHERE batch_id = '20261231_031500';

// GraphCube check (IBPL)
Select ([Version].[Version Name].[CurrentWorkingView] * [Item].[Item].[P123]
  * [Location].[Location].[L9]) on row, ({Measure.[Qty]}) on column;</code></pre>
<p>Column and table names here are illustrative; the error tables and <code>batchdetailsnew</code> are the standard EKG ones.</p>
<p><b>Fix</b>: depends on the hop: fix the master data or rule, rerun from that layer; or load the missing dimension member first.</p>
<p><b>Prevent</b>: the reconciliation report (source vs IN vs ODM vs LSU counts per interface) and error reports sent after every batch catch these before the business does.</p>`,
    tip: 'Use the words "binary search across layers" and quote is_valid, the two error tables and BatchDetailsNew. In the project, mention that the reconciliation report was built for exactly this question.'
  },
  't09-16': {
    s: 'I load the mapping file as its own interface into IN and ODM, so it is validated like any other data, and I derive the attribute in ODM by joining the business table to the mapping table. ODM is the business-ready layer that every LSU output reads, so the attribute is the same everywhere. LSU only shapes the result for the GraphCube.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Who maintains the mapping file, how often does it change, and what happens to rows with no match (default value, reject, warn)?</li>
<li>Is the attribute needed only in the GraphCube, or also in reports, outbound files or other LSU tables?</li>
</ul>
<p><b>Where each layer stands</b></p>
<table>
<tr><th>Layer</th><th>Fit for the derived attribute?</th></tr>
<tr><td>IN</td><td>No. IN mirrors one source file and validates it. The Configurator allows one file per IN table, so the mapping file gets its own IN table.</td></tr>
<tr><td><b>ODM</b></td><td><b>Yes.</b> ODM standardises and combines IN tables into the o9 data model. A join here makes the value available to every LSU pipeline that reads the table.</td></tr>
<tr><td>LSU</td><td>Only if the value is purely a GraphCube formatting concern for one entity. Deriving here means repeating the join in each LSU that needs it.</td></tr>
<tr><td>GraphCube procedure</td><td>Only if planners maintain the mapping in the UI. Otherwise it hides integration logic in the model.</td></tr>
</table>
<p><b>Steps (EKG Configurator)</b></p>
<ol>
<li>Add the mapping table (RAW → IN mapping, validations: mandatory key, duplicate handling).</li>
<li>Add the new attribute as a custom field (a Custom Field Prefix such as <code>CFP</code> is needed first) on the ODM and LSU tables.</li>
<li>In Field Level Mappings, write a join in the Source Table column. A left join takes a default for no match, for example <code>{'Undefined'}</code>.</li>
<li>Map ODM → LSU, publish the project, fix errors, then <b>Incremental Create</b> of tables and pipelines.</li>
<li>Make sure the mapping pipeline runs before the ODM pipeline that joins it (Generate Pipeline Dependency).</li>
</ol>
<p><b>Example</b> (generic Spark SQL of the ODM logic)</p>
<pre><code>SELECT p.*, COALESCE(m.product_family, 'Undefined') AS product_family
FROM in_partmaster p
LEFT JOIN odm_family_map m ON p.part_group = m.part_group
WHERE p.is_valid IN (1, -1)</code></pre>
<p><b>Alternatives</b>: the <code>joinQuery</code> user exit when the generated join cannot express the logic; if you edit generated code by hand, mark it <b>Is High Code</b> so regeneration does not overwrite it.</p>
<p><b>Prevent problems</b>: alert on unmapped values (count of 'Undefined') so the business keeps the file complete.</p>`,
    tip: 'Give the one-line rule: "IN mirrors the file, ODM holds business logic, LSU shapes for the GraphCube." Then say you would treat the mapping file as a proper interface with its own validation.'
  },
  't09-17': {
    s: 'I stop the whole chain for that interface, not just the pull, so an empty input cannot flow on and look like deletions. I use Skip Pipeline (or a parameter flag the chain already checks) on its pull, IN, ODM and LSU steps, confirm in dev that the gates downstream still fire, keep the GraphCube data as it is, tell the business, and set a reminder to switch it back.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Should the GraphCube keep last week's values for this interface, or be cleared?</li>
<li>Do other interfaces depend on it (for example its LSU adds dimension members that facts need)?</li>
<li>Which downstream steps wait for it with an "All" condition?</li>
</ul>
<p><b>The trap</b>: if you only stop the source pull, the IN step may read an empty or missing input. A full-overwrite ODM then becomes empty, and a net-change LSU compares empty against the last load and sends every key as a delete (nulls). Deletion-indicator steps may also flag members that "no longer appear". So stopping one step can wipe the interface's data.</p>
<p><b>Options</b></p>
<table>
<tr><th>Option</th><th>Notes</th></tr>
<tr><td><b>Skip Pipeline</b> (Settings → Skip Settings) on each pipeline of that interface</td><td>Object stays, shows <i>skipped</i>, easy to undo. Check in dev that the downstream gate or "All" event still fires after a skipped upstream <em class="uv">(behaviour of events after a skip is not in the source docs, verify)</em>.</td></tr>
<tr><td>Parameter flag checked by <b>Precondition Checking Code</b> on the transformers</td><td>Pipeline still runs, transformers are skipped when the flag is off. One switch in a param set, no republish.</td></tr>
<tr><td>Remove it from the batch's pull list or query parameter</td><td>Only safe together with stopping IN/ODM/LSU for that interface.</td></tr>
<tr><td>Delete or disconnect the pipelines</td><td>No. It breaks triggers and is hard to undo.</td></tr>
</table>
<p><b>Steps</b></p>
<ol>
<li>List the interface chain from <b>Scheduling Info → Event view</b>: pull, IN, ODM, its LSU dims and facts, error threshold and report steps.</li>
<li>Apply the skip or flag; publish if you changed settings.</li>
<li>Run it in dev or watch the first batch closely: the gates continue, other interfaces load, nothing is sent for this one.</li>
<li>Exclude it from the signal (freshness) check and reconciliation alerts for the week so nobody chases false alarms.</li>
<li>Tell the business that the data is frozen at last week's values. Put an end date and owner in the change log and a reminder to undo it.</li>
</ol>
<p><b>Example</b> (precondition code on the interface's transformers)</p>
<pre><code>return "{{Batch_Flags.DealerBOM_Enabled}}" == "1"</code></pre>
<p>When the flag is 0, the transformer is skipped instead of failing the batch <em class="uv">(param name is illustrative; verify how your platform version evaluates the precondition return)</em>.</p>`,
    tip: 'The senior point is the net-change trap: an empty input looks like "delete everything". Say it before the interviewer asks.'
  },
  't09-18': {
    s: 'The fact ran before its dimension members were loaded. The immediate fix is to load the dimension LSU, then rerun the fact. The real fix is the dependency: dimensions before facts, so the fact LSU is triggered only after the dimension LSU succeeds (an AND event on all of them, or a dim-end gate before the fact-start gate). I also add a master data check in ODM so orphan rows become errors instead of a failed load.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which members are missing: new members that come in this batch, or members that do not exist in any master?</li>
<li>Did the order change recently (new pipeline, edited trigger, a rerun of only the fact)?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Upload task log of the fact: which members were rejected.</li>
<li><b>Scheduling Info → Event view</b>: does the fact LSU depend on the dimension LSU, or do both start from the same ODM event in parallel?</li>
<li>Monitor Logs time stamps: did the dimension upload finish before the fact started?</li>
</ol>
<p><b>Fix now</b>: run the dimension LSU (and its upload) for the batch, then rerun the failed fact.</p>
<p><b>Fix the order</b></p>
<ul>
<li>Rule from the case study: load <b>dimensions before facts</b>. An initiator triggers master pipelines, and the fact pipelines depend on them.</li>
<li>Set the fact LSU's event trigger on <b>success of all</b> the dimension LSUs it needs. Multi-pipeline dependency is AND only, which fits.</li>
<li>In EKG, run <b>Generate Pipeline Dependency</b> after adding tables, and check the upstream and downstream it shows.</li>
<li>In a large batch, use gate pipelines per subject area: dimension start → dimension LSUs → dimension end → fact start → fact LSUs → fact end. In our project each subject area (dealer inventory, open PO, BOM and so on) had its own dimension gate before its fact gate, because each fact also adds its own item members through its own dimension LSU.</li>
</ul>
<p><b>Make orphans visible instead of fatal</b></p>
<ul>
<li>Configure a <b>master data check</b> on the fact's key fields: Input Master Data Check against Delta tables (<code>In_ItemMaster.Item</code>) and/or LS Dim Check against tenant dimensions (<code>[Item].[Item]</code>); together they act as OR. Rows with unknown members go to the error table.</li>
<li>Watch the error threshold so a big gap still stops the batch.</li>
</ul>
<p><b>Watch-out</b>: event triggers have an Event Time Window (default 360 minutes). If a long dimension load ends outside the window, the fact does not start and you have to execute it by hand.</p>
<p><b>Example</b> (event trigger on the fact LSU)</p>
<pre><code>Trigger: Event
Upstream pipelines: LSU dim Item, LSU dim Location   (AND)
Execution condition: Pipeline Execution Success
Event time window: 360 minutes</code></pre>`,
    tip: 'Give both fixes: rerun now, then fix the dependency. Mention the AND-only rule and the 360-minute event window; they are the details that separate a user from a builder.'
  },
});
