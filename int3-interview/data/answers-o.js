window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ===== t10: EKG Configurator (scenarios) ===== */
  't10-15': {
    s: 'EKG pipelines are generated from the Configurator spec, so regeneration writes the generated code back over manual edits, and Delete & Recreate drops the pipelines completely. I recover the code from a backup and re-apply it. Then I move custom logic into user exits, and mark the pipeline Is High Code only where a user exit cannot do the job, with a register of those pipelines.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which generation method was used: <b>Incremental Create</b> or <b>Delete &amp; Recreate</b>? Delete &amp; Recreate deletes the existing pipelines and Delta tables and builds them again.</li>
<li>Was the edit inside a generated transformer (for example an IN_Validate or LSU transformer), or in a pipeline you built yourself?</li>
<li>Is there a backup taken before the regeneration (workspace export, package, or a Full Tenant Backup that includes Integration)?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li><b>EKG Deployment → Setup → Instantiation Logs</b>: find the PipelineGenUtil run, its time and the New / Intact / Modified / Failed counts. That tells you which run replaced the code.</li>
<li>Open the transformer in the Integrations workspace and compare it with your backup copy. The generated version is back, your lines are gone.</li>
<li>Check whether the pipeline was flagged <b>Is High Code</b>. If not, the generator treated it as its own and rebuilt it.</li>
</ol>
<p><b>Why it happens:</b> the generated pipelines belong to the Configurator spec. The spec is the source of truth, the code is an output. The DP solution deck says it plainly for its customised pipelines: if the pipelines are regenerated, "perform this activity again or mark the pipelines as Is High Code" to keep the custom code.</p>
<p><b>Fix</b></p>
<ol>
<li>Restore the custom code from the backup (or from Git / your own copy), publish, and rerun the affected pipeline in a test batch.</li>
<li>Decide where the logic should live from now on (next section) before the next regeneration hits it again.</li>
</ol>
<p><b>Prevent</b></p>
<ul>
<li><b>User exits first</b>: put the logic in <code>ekg_user_exits_lib</code> (stagingQuery, joinQuery, preValidate, postValidate). That library is installed through Python Environment → Repos, so it survives regeneration by design.</li>
<li><b>Is High Code</b> only when a user exit cannot do it. Keep a register of these pipelines: they stop picking up Configurator changes, so a new field must be added by hand.</li>
<li>Keep a master copy of custom code outside the generated groups. The DP solution keeps its custom versions in a separate group (pipelines with a _Copy suffix) and pastes them into the generated transformers after generation.</li>
<li>Back up before every regeneration, and use Incremental Create, not Delete &amp; Recreate, after the first build.</li>
<li>Add "check custom code" to the release checklist. Remember that re-instantiating the Delta Lake also resets counters such as SEQ_ID (DP deck).</li>
</ul>
<p><b>Example: the same change as a user exit</b></p>
<pre><code>def postvalidate_dataframe(spark, target_table_dataframe,
                           target_table_name, fields, **kwargs):
    if target_table_name == "ODM_ItemMaster":
        return target_table_dataframe.filter("ItemStatus != 'OBSOLETE'")
    return None   # all other tables keep the generated behaviour</code></pre>
<p>See also the questions on "Is High Code" and Incremental Create vs Delete &amp; Recreate.</p>`,
    tip: 'Say "the spec is the source of truth, the code is an output". Then name the three defences in order: user exits, Is High Code with a register, and a backup before every regeneration.'
  },
  't10-16': {
    s: 'First I confirm the model exists in the tenant, the grain, keys and source file. In the Configurator I include or add the IN, ODM and LSU tables, set keys, data types, duplicate handling and master data checks, map Raw-IN and the field levels, regenerate default pipelines and dependencies, and publish with zero errors. In the Deployment tenant I run Incremental Create for Delta tables and then pipelines, check the Instantiation Logs, run a test batch and reconcile.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it a dimension or a fact? What is the grain and which columns form the key?</li>
<li>Do the dimension, attributes and measure group already exist in the tenant model (Config 2.0)? If not, the model team adds them first, because LSU column names must match the GraphCube names.</li>
<li>Is it in the PMM reference model (just include it) or truly new (Add Table, custom fields)? What file, format, delimiter, source store and frequency?</li>
</ul>
<p><b>Configurator tenant</b></p>
<ol>
<li><b>Model Explorer → Table List</b>: include the In_, ODM_ and LSU_ tables from Tables Excluded, or use <b>Add Table</b> (Table Group, Table Type) and Add Fields in Bulk. Custom fields need the Custom Field Prefix set in Project Settings.</li>
<li><b>Fields</b>: IsKey on the real key, data types, mandatory flags, date formats.</li>
<li><b>Validations</b>: Duplicate Data Handling on IN and ODM (it cannot be blank), Input Master Data Check and/or LS Dim Check on the reference columns (they combine as OR), Hierarchy Check Required on the LSU table if it is a hierarchical dimension.</li>
<li><b>Raw-IN</b>: file name or wildcard, type, delimiter, source, file requirement. One file per IN table.</li>
<li><b>Field Level Mappings</b> IN→ODM→LSU: source fields, joins, where clause, group by, built-ins such as Hardcode for the version. Use Union = 2 to add a second source; Union = 1 overwrites.</li>
<li><b>Batch Types</b>, then <b>Generate Default Pipeline for each table</b> and <b>Generate Pipeline Dependency</b>. Check the upstreams (facts must wait for their masters) and use User Override if needed.</li>
<li><b>Publish Project</b> → Configuration Errors → fix every Error, review Warnings, publish again until "JSON and API doc has been generated".</li>
</ol>
<p><b>Deployment tenant</b></p>
<ol>
<li>Settings → <b>Instantiate Delta Table</b> → Incremental Create. Check Data Explorer: in_x, odm_x, lsu_x exist in ekg_schema_&lt;tenant&gt;.</li>
<li><b>Generate Int 3.0 Pipelines</b> → Incremental Create. Check <b>Instantiation Logs</b>: the new tables are New, the rest Intact.</li>
<li><b>Scheduling Info → Event view</b>: the new IN → ODM → LSU pipelines hang off the batch initiator in the right order.</li>
<li>Drop a sample file, run EKG_Default_GenBatchDetails (or the pipelines in Event view order), then check in_error_info / odm_error_info, Batch Analytics → Data Reconciliation, and Dimension or Measure Group Reports.</li>
</ol>
<p><b>Prevent / finish properly</b></p>
<ul>
<li>Add the new pipelines to the failure-mail listeners, the error threshold check, the archive step and the reconciliation report. These custom pieces are not generated.</li>
<li>Promote the same spec dev → test → prod. Never hand-build the entity in prod.</li>
</ul>
<p><b>Example checklist row</b></p>
<table>
<tr><th>Layer</th><th>Table</th><th>Check</th></tr>
<tr><td>IN</td><td>In_DealerReturns</td><td>Key DealerID+Item+Day, duplicates Reject All Except 1</td></tr>
<tr><td>ODM</td><td>ODM_DealerReturns</td><td>Master data check Item → In_ItemMaster.Item</td></tr>
<tr><td>LSU</td><td>LSU_DealerReturns</td><td>Columns named like the measure group, version hard-coded</td></tr>
</table>`,
    tip: 'Start with "does the model exist in the tenant?". Experienced people know the Configurator cannot load into a measure group that the model team has not built yet.'
  },
  't10-17': {
    s: 'Regenerate, in almost every case. I change the mapping in Field Level Mappings or the Data Mapping Editor, publish, and run Incremental Create for the pipelines, so spec and code stay the same. I only edit code when the pipeline is already marked Is High Code, and then I update the spec too so the documentation stays true.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it only the mapping (source column or expression), or also the data type or a key? A type or key change also touches the Delta table and duplicate handling.</li>
<li>Is the pipeline generated as normal, or flagged Is High Code?</li>
<li>Is this an urgent production fix, or a normal release?</li>
</ul>
<p><b>Decision</b></p>
<table>
<tr><th>Situation</th><th>Do this</th></tr>
<tr><td>Normal generated pipeline</td><td>Change in the Configurator, publish, Incremental Create</td></tr>
<tr><td>Logic the built-ins cannot express</td><td>User exit (preValidate / postValidate / stagingQuery / joinQuery)</td></tr>
<tr><td>Pipeline is Is High Code</td><td>Edit the code by hand, and still update the spec so it documents reality</td></tr>
<tr><td>Data type or key change</td><td>Change in the Configurator, then Instantiate Delta Table and Generate Pipelines, both Incremental Create</td></tr>
</table>
<p><b>Why not edit the code?</b> The next regeneration replaces it, the spec no longer matches the code, and the next person trusts the wrong one. Lineage and the generated documentation also come from the spec.</p>
<p><b>Steps (Configurator route)</b></p>
<ol>
<li><b>Data Mappings → Field Level Mappings</b>: filter the target table and change Source Field Mapping (or the where clause or group by) on the right Union row. Careful: saving a mapping with Union = 1 overwrites that slot.</li>
<li><b>Publish Project</b> and clear Configuration Errors (a typo in the source field shows up here).</li>
<li>Deployment → <b>Generate Int 3.0 Pipelines → Incremental Create</b>.</li>
<li><b>Instantiation Logs</b>: only the expected pipeline should show as Modified, the rest Intact.</li>
<li>Run the IN → ODM → LSU chain for that entity in dev with a sample file. Compare the new column with the old values in Data Explorer.</li>
<li>Promote the same spec to test and prod.</li>
</ol>
<p><b>Urgent prod fix?</b> Even then, a hand edit is a debt. If you must do it, record it, and make the same change in the spec straight after, so the next Incremental Create gives the same code. Whether Incremental Create rewrites a hand-edited transformer that is not flagged Is High Code is not stated in the docs; assume it does. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>Prevent</b></p>
<ul>
<li>One rule for the team: generated code is never edited by hand.</li>
<li>Back up before generation; keep Is High Code pipelines in a register.</li>
</ul>
<p><b>Example mapping change</b></p>
<pre><code>Target: ODM_ItemMaster.ItemDescription  (Union 1)
Before: Source Field Mapping = ItemDesc
After : Source Field Mapping = concat(ItemDesc, ' - ', ItemCategory)</code></pre>`,
    tip: 'Answer "regenerate" quickly, then show judgement with the exceptions (high code, type change, urgent fix). That is what separates a 4-year answer from a tutorial answer.'
  },

  /* ===== t11: Validations, User Exits & Error Handling (scenarios) ===== */
  't11-11': {
    s: 'I size it from the error tables for that batch, grouped by table, field and reason, and compare with the previous batch. A jump to 30% after a source change usually means a renamed column, a new date or number format, or codes that no longer match master data. Then I decide: send it back to the source, fix the config, or normalise in a user exit. I also add an error threshold so the batch stops next time.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which tables, and are they critical (a fact the planners use today) or reference data?</li>
<li>What exactly changed at the source: new or renamed column, new format, new code list?</li>
<li>What did the planners already see? Rejected rows are not loaded, and because a GraphCube load is an upsert, the old values stay for those intersections.</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li><b>Batch Analytics → Error Analytics</b> for the batch: error percentage per table, errors by field and reason.</li>
<li>Same thing in SQL, then compare with the last good batch:
<pre><code>SELECT table_name, error_field, error_reason, COUNT(*) AS n
FROM in_error_info
WHERE batch_id = '20261230_033000'
GROUP BY table_name, error_field, error_reason
ORDER BY n DESC;</code></pre>
Run the same on odm_error_info. BatchDetailsNew gives the total, warning and error counts per pipeline.</li>
<li>Read the pattern:
<ul>
<li>One field, "mandatory" errors, all rows: a renamed column. fix_column_mismatch filled the old name with nulls and dropped the new one.</li>
<li>Data type errors on a date: a new date format.</li>
<li>Master data check errors: codes changed shape (leading zeros, padding, case) or a new code list.</li>
</ul></li>
<li>Look at a few raw rows (File Manager / Data Explorer) next to the error rows, joined on record_id.</li>
</ol>
<p><b>Decide</b></p>
<table>
<tr><th>Cause</th><th>Action</th></tr>
<tr><td>Source mistake</td><td>Send the error files back (ERROR/&lt;date&gt;/&lt;batch_id&gt;/&lt;entity&gt;), ask for a corrected file, rerun</td></tr>
<tr><td>Agreed source change</td><td>Update the Configurator (field name, type, format), publish, Incremental Create</td></tr>
<tr><td>Cosmetic difference (spaces, case)</td><td>preValidate user exit to normalise</td></tr>
</table>
<p>Then agree with the business whether to rerun the affected entity now or wait for the next batch, and tell the planners which data is stale.</p>
<p><b>Why did the batch carry on?</b> The validations flag rows; they do not stop the chain. Stopping is your design.</p>
<p><b>Prevent</b></p>
<ul>
<li>An <b>error threshold</b> step after IN/ODM: error rows / total rows per table, thresholds in a param set (for example 0% for item master keys, 5% for facts), abort branch plus email on breach. The project I worked on had a separate error threshold group in the weekly batch for this.</li>
<li>A header check: compare the file header with the field list and alert on added or missing columns.</li>
<li>A file contract and change process with the source team.</li>
</ul>
<p><b>Example threshold check (PySpark step)</b></p>
<pre><code>stats = spark.sql("""
  SELECT table_name, COUNT(DISTINCT record_id) AS err
  FROM odm_error_info WHERE batch_id = '{0}' GROUP BY table_name
""".format(batch_id))
# join with total counts, compare with thresholds from the param set,
# raise Exception("Error threshold breached: ...") to stop the chain</code></pre>`,
    tip: 'Mention that rejected rows leave old values in the plan (upsert). It shows you think about what the planner actually sees, not just the error count.'
  },
  't11-12': {
    s: 'I don\'t just switch the check off, because GraphCube would reject the fact anyway if the item member does not exist. I fix the order or the source: load the new item in the same batch so the Input Master Data Check passes, or keep the rejected rows and reprocess them automatically once the item arrives. Which one depends on who owns the master data and how fast it comes.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Does the item arrive later in the same batch, in a later batch, or never (it is created only in the planning tenant)?</li>
<li>Which check rejected it: Input Master Data Check (against a Delta table such as In_ItemMaster) or LS Dim Check (against the tenant dimension, downloaded by the DimDownload pipelines)?</li>
<li>How much data, and how urgent for the planners?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>odm_error_info / in_error_info for the batch: reason "Master Data Check failed for Item", and the list of item codes.</li>
<li>Search those codes in in_itemmaster / odm_itemmaster (same batch?) and in Dimension Reports or with an IBPL select on [Item].[Item].</li>
<li>Check the timing: did the item master pipeline run after the fact pipeline? Use Scheduling Info → Event view.</li>
</ol>
<p><b>Options</b></p>
<table>
<tr><th>Option</th><th>When</th><th>Note</th></tr>
<tr><td>Fix the order: item master before facts in the same batch</td><td>Item is in this batch's master file</td><td>Input Master Data Check on In_ItemMaster passes; the two checks combine as OR</td></tr>
<tr><td>Hold and reprocess</td><td>Item arrives a batch or two later</td><td>Custom: a step reads last batches' rejected rows and feeds them back once the item exists <em class="uv">(not in the source docs, verify)</em></td></tr>
<tr><td>Source sends the item first</td><td>Master data owner is upstream</td><td>Agree it in the interface contract</td></tr>
<tr><td>Relax the check</td><td>Almost never</td><td>The upload to GraphCube still rejects facts for missing members; you only move the failure later and lose the clear reason</td></tr>
</table>
<p><b>Fix</b></p>
<ol>
<li>Agree the option with the business and the master data owner.</li>
<li>For the immediate case: get the item into the item master feed (or load it), rerun the item master and then the fact entity for that batch.</li>
<li>Reconcile: the rejected rows are now in the tenant.</li>
</ol>
<p><b>Prevent</b></p>
<ul>
<li>Correct pipeline dependencies (Generate Pipeline Dependency, User Override) so facts wait for masters.</li>
<li>A daily report of "items rejected for missing master", sent to the master data owner.</li>
<li>Run the DimDownload pipelines before the checks, so LS Dim Check sees members created in the tenant.</li>
</ul>
<p><b>Example: reprocess query</b></p>
<pre><code>-- rows rejected in earlier batches whose item now exists
SELECT e.*
FROM held_dealer_sales e
JOIN odm_itemmaster m ON m.Item = e.Item
WHERE e.reprocessed = 0;</code></pre>`,
    tip: 'Say early that turning the check off only moves the rejection to the GraphCube upload. Interviewers like candidates who know the platform enforces members anyway.'
  },
  't11-13': {
    s: 'In the preValidate user exit for that table, because it runs before the validations and survives regeneration. If the same codes come from a source query, the stagingQuery exit or the source SQL also works. The key point is to apply the same cleaning to the master table and to every fact that references it, otherwise the master data check still fails.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which columns and which tables? Usually the key in the master (Item) and the same column in every fact.</li>
<li>Are the existing members in the tenant already upper case? If the tenant holds "abc " and you now send "ABC", you create a new member.</li>
</ul>
<p><b>Where to do it</b></p>
<table>
<tr><th>Place</th><th>Good for</th><th>Note</th></tr>
<tr><td><b>preValidate</b> user exit</td><td>File feeds, any IN/ODM table</td><td>Runs before the validations, lives in ekg_user_exits_lib, survives regeneration</td></tr>
<tr><td><b>stagingQuery</b> user exit or the source SQL</td><td>Data pulled by query</td><td>Clean at the source: TRIM(UPPER(code))</td></tr>
<tr><td>Field mapping built-ins in the Configurator</td><td>Simple ODM/LSU expressions</td><td>Too late if the master data check already ran on IN</td></tr>
<tr><td>Editing generated code</td><td>Never</td><td>Lost on regeneration</td></tr>
</table>
<p><b>Diagnose (if codes already fail)</b></p>
<ol>
<li>Master data check errors in the error tables for codes that look right.</li>
<li>In Data Explorer, compare LENGTH(code) and the raw value; trailing spaces and lower case show up quickly.</li>
</ol>
<p><b>Fix</b></p>
<ol>
<li>Write the exit and cover all tables that carry the code.</li>
<li>Commit to the user exit repo, reinstall the library in Python Environment → Repos.</li>
<li>Rerun IN → ODM, check that the master data errors are gone.</li>
</ol>
<p><b>Example</b></p>
<pre><code>from pyspark.sql.functions import col, trim, upper

CLEAN = {"In_ItemMaster": ["Item"],
         "In_DealerInventory": ["Item", "DealerCode"],
         "In_OpenPO": ["Item", "DealerCode"]}

def prevalidate_dataframe(spark, target_table_dataframe,
                          target_table_name, fields, **kwargs):
    cols = CLEAN.get(target_table_name)
    if not cols:
        return None                      # default behaviour
    df = target_table_dataframe
    for c in cols:
        df = df.withColumn(c, upper(trim(col(c))))
    return df</code></pre>
<p><b>Prevent</b></p>
<ul>
<li>Keep the table list in one place (a dict or a param set) so a new fact is not forgotten.</li>
<li>Table names are case sensitive in the exit (In_ItemMaster is not IN_ItemMaster).</li>
<li>Ask the source team to fix it at the source in the long run, and document the rule.</li>
</ul>`,
    tip: 'The trap is cleaning only one side. Say "master and facts together, and check what the tenant already holds" and you sound like someone who has hit it.'
  },
  't11-14': {
    s: 'With Reject All Duplicates Except 1, one row per key survives, but which one is not guaranteed unless you order the data. To make it predictable I agree the rule with the business, latest timestamp wins or sum the rows, and code it in a preValidate user exit with a window function. The other rows go to an audit table, and I also check the IsKey definition first.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Are they true duplicates (same values) or conflicting versions (different quantities)?</li>
<li>Is the IsKey definition right? A missing key column is the most common cause of "duplicates".</li>
<li>Business rule: latest record wins, or add the rows up (partial quantities)?</li>
</ul>
<p><b>What the platform does</b> (Duplicate Data Handling, per IN/ODM table, on the IsKey columns):</p>
<ul>
<li>Ignore: all rows pass.</li>
<li>Ignore with Warning: all pass, logged as warnings.</li>
<li>Reject All Duplicates Except 1: one row kept, the rest rejected.</li>
<li>Reject All Duplicates: every row of the duplicated key is rejected.</li>
</ul>
<p>Which row "Except 1" keeps is not documented. With Spark, a dedupe without an explicit order is not deterministic, so assume it can change from run to run. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>Diagnose</b></p>
<ol>
<li>Error tables for the batch: reason "Duplicate Record", count per table.</li>
<li>Look at the duplicated keys in the IN table: do they differ in a column that should be part of the key (for example a date or a line number)?</li>
</ol>
<p><b>Fix: make it deterministic</b></p>
<ol>
<li>If the key is wrong: fix IsKey in the Configurator, publish, Incremental Create.</li>
<li>If the rule is "latest wins": dedupe yourself in preValidate, ordered by a business timestamp, then a tie-breaker.</li>
<li>If the rule is "sum": aggregate to the key in preValidate (or with group by in the field mapping).</li>
<li>Keep the platform setting as a safety net. After your dedupe it finds nothing.</li>
</ol>
<p><b>Example (latest wins, with audit)</b></p>
<pre><code>from pyspark.sql import Window
from pyspark.sql.functions import col, row_number

def prevalidate_dataframe(spark, target_table_dataframe,
                          target_table_name, fields, **kwargs):
    if target_table_name != "In_OpenPO":
        return None
    w = Window.partitionBy("DealerCode", "Item", "PONumber") \
              .orderBy(col("LastUpdated").desc(), col("record_id").desc())
    df = target_table_dataframe.withColumn("rn", row_number().over(w))
    df.filter("rn &gt; 1").write.mode("append") \
      .saveAsTable("dedupe_audit_openpo")      # what was dropped
    return df.filter("rn = 1").drop("rn")</code></pre>
<p>Rows dropped in a user exit do not reach the error tables, so the audit table is how you can explain it later.</p>
<p><b>Prevent</b></p>
<ul>
<li>Document the rule in the interface spec and in the exit.</li>
<li>Alert when the duplicate count jumps; it often means the source changed its extract.</li>
<li>Ask the source for a reliable last-updated column if there is none.</li>
</ul>`,
    tip: 'The key word is deterministic. Say that a dedupe without an order can keep a different row each run, and show the window function with a tie-breaker.'
  },

  /* ===== t12: Batch Orchestration Design (scenarios) ===== */
  't12-13': {
    s: 'I fan out the 5 regions from a start gate, then fan in with an end gate pipeline whose event trigger depends on the success of all 5. Multi-pipeline dependency is AND only, which is what I want. The post-load procedures hang off the end gate. I add a failure listener on the 5 regions, because if one fails the gate never fires, and I keep the Event Time Window in mind for reruns.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Must the procedures wait for all 5, or can they run per region? Usually they need the full picture (for example a global KPI or a BOM roll-up).</li>
<li>What happens if one region fails: wait for a rerun, or continue with 4?</li>
<li>Are the 5 regions 5 pipelines, or one pipeline with an iterator parameter?</li>
</ul>
<p><b>Design</b></p>
<pre><code>Region_Start (gate)
   ├── Load_Region_NA   ┐
   ├── Load_Region_EU   │  each: Event trigger on Region_Start success
   ├── Load_Region_LA   │
   ├── Load_Region_AP   │
   └── Load_Region_ME   ┘
Regions_End (gate)   Event trigger: success of all 5 (AND)
   └── PostLoad_Procs_Start → procedures (in sets) → PostLoad_Procs_End</code></pre>
<ol>
<li><b>Start gate</b>: a small pipeline; the 5 region pipelines trigger on its success, so they run in parallel.</li>
<li><b>End gate</b>: Scheduling Options → Event, upstream = the 5 region pipelines, condition Pipeline Execution Success. Multi-pipeline dependency is <b>AND only</b>, so it fires when all 5 have succeeded.</li>
<li><b>Post-load</b>: the procedure chain triggers on the end gate.</li>
<li><b>Same batch</b>: pass the batch_id through the runtime param set attached to the orchestrator, so all 5 write and log under one batch_id.</li>
<li><b>Concurrency</b>: if 5 parallel loads overload Spark or GraphCube, cap them with a Transformer Pool.</li>
</ol>
<p><b>Failure paths</b></p>
<ul>
<li>A failure listener: Event trigger on PipelineFailure of any of the 5 (dependency type Any), sends an email with the region and the batch_id.</li>
<li>The <b>Event Time Window</b> defaults to 360 minutes. If a region fails and is rerun hours later, the gate may never fire. Then you execute the end gate by hand, or rerun within the window.</li>
<li>If the business accepts 4 of 5, you need a different gate: a status table that each region updates, and a gate step that checks it (see the partial load scenario).</li>
</ul>
<p><b>Alternative: iterator</b></p>
<p>One pipeline with an iterator over a region list creates one run per region. Whether the downstream event waits for all iterations is not stated in the docs, so test it before relying on it. <em class="uv">(not in the source docs, verify)</em></p>
<p><b>Diagnose when it does not fire</b></p>
<ol>
<li>Monitor Logs: are all 5 green for this batch?</li>
<li>Scheduling Info → Event view: is the gate wired to all 5, and nothing else?</li>
<li>Time between the first and the last success vs the window.</li>
</ol>
<p><b>Prevent</b>: keep gates small, name them by stage (Regions_Start / Regions_End), and add new regions to both the gate and the failure listener.</p>`,
    tip: 'Mention both traps: a failed region means the AND gate never fires, and the 360-minute event window can block a late rerun. That shows production experience.'
  },
  't12-14': {
    s: 'I make the signal check drive the batch. It writes the list of refreshed feeds to a runtime parameter, the pull runs as an iterator over that list only, and stale feeds keep their last good data. The key rules are: never null out or replace data for a feed that did not refresh, skip or adjust the procedures that depend on it, and tell the planners in the summary email which feeds are stale.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which feeds can be stale without harm (reference data) and which make the plan wrong (inventory, open POs)?</li>
<li>Is "partial" decided per feed, per dealer, or both?</li>
<li>Do post-load procedures combine feeds? A forecast that uses fresh orders with week-old inventory may be worse than no run.</li>
</ul>
<p><b>Design</b></p>
<ol>
<li><b>Signal (freshness) check</b> at the start: read the source's data-ready timestamps, keep only the interfaces due for this run (cadence table), and compare with the last batch time (parsed from the last batch_id, yyyyMMdd_HHmmss).</li>
<li><b>Write two lists</b> to a runtime param set: refreshed feeds and stale feeds. Use RunTimeParamSet.updateparam(name, value, True) so later tasks in the same run see them.</li>
<li><b>Pull only the refreshed feeds</b>: an iterator parameter over the refreshed list (one pull per feed).</li>
<li><b>Keep last good data</b> for stale feeds: do not overwrite their Delta tables and do not run their null-out step. A null-out with no new load wipes good data from the plan.</li>
<li><b>Branch the procedures</b>: a Conditional transformer (or Precondition Checking Code) checks the lists. Procedures that need a stale feed are skipped or run in a reduced mode.</li>
<li><b>Abort rule</b>: if a critical feed is stale, end the batch early with an abort email. In the project I worked on, the weekly signal check warned and continued; the intra-day batch ended early when no dealer had new data.</li>
<li><b>Communicate</b>: the summary email lists stale feeds and their last refresh time. Keep a signal history table by batch_id.</li>
</ol>
<p><b>Watch out</b></p>
<ul>
<li>Event chains: if a pipeline is skipped, check whether its downstream still triggers. It is safer to keep the pipeline running and let it do nothing for a stale feed (for example the conditional sends it to a no-op branch). Whether a skipped pipeline counts as success for an event trigger is not stated in the docs. <em class="uv">(not in the source docs, verify)</em></li>
<li>Reconciliation must expect zero rows for the stale feeds, not flag them as errors.</li>
</ul>
<p><b>Example: signal check step</b></p>
<pre><code>sig = spark.sql("""
  SELECT s.interface, s.ready_ts
  FROM signal_view s JOIN feed_cadence c ON c.interface = s.interface
  WHERE c.run_day = date_format(current_date(), 'EEEE')
""")
last_ts = to_ts(last_batch_id)          # parsed yyyyMMdd_HHmmss
fresh = [r.interface for r in sig.collect() if r.ready_ts &gt; last_ts]
stale = [r.interface for r in sig.collect() if r.ready_ts &lt;= last_ts]
RunTimeParamSet.updateparam("Weekly_Feeds",
    {"fresh_list": fresh, "stale_list": stale}, True)</code></pre>
<p><b>Prevent</b>: agree a written rule per feed (warn, skip or abort) with the business, store it in the cadence table, not in code.</p>`,
    tip: 'The point that wins: a partial load must also skip the null-out for stale feeds, or you erase good data. Say it explicitly.'
  },
  't12-15': {
    s: 'I isolate each dealer. Either each dealer runs as its own iteration so a failure stays in that iteration, or the code loops with a try/except per dealer, logs the failure to a status table and carries on. After the loop, a check step decides: continue if failures are under an agreed limit, email the failed dealers, and rerun only those. Procedures run in dealer sets, so one bad set can be rerun alone.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How many dealers, and how many failures are acceptable before the run is not useful (1 dealer, 5%)?</li>
<li>What fails: the pull for one dealer, bad data for one dealer, or a procedure for a dealer set?</li>
<li>Can a failed dealer be loaded later in the same day (intra-day batch), or must it wait a week?</li>
</ul>
<p><b>Design options</b></p>
<table>
<tr><th>Level</th><th>How</th><th>Note</th></tr>
<tr><td>Bad rows</td><td>Validations reject rows, not the run</td><td>Already isolated by the IN/ODM checks</td></tr>
<tr><td>Code per dealer</td><td>Loop with try/except, log to a status table</td><td>One task, full control, easy to report</td></tr>
<tr><td>Run per dealer</td><td>Iterator parameter, one run per dealer</td><td>Natural isolation; whether one failed iteration fails the whole pipeline is not in the docs <em class="uv">(not in the source docs, verify)</em></td></tr>
<tr><td>Procedures</td><td>Dealer sets (for example 5 sets) in a runtime parameter</td><td>A failed set can be rerun alone</td></tr>
</table>
<p><b>Steps</b></p>
<ol>
<li>Each dealer writes its own result (success, failed, error text, batch_id) to a dealer status table.</li>
<li>Write per dealer, not one big overwrite: replace only that dealer's rows in ODM (delete the dealer, insert the new rows), so a failed dealer keeps its last good data.</li>
<li>A check step after the loop: if failures are above the limit, raise an exception to stop the chain; otherwise continue and email the failed list.</li>
<li>The failed dealer list goes into a runtime parameter, so a rerun (or the next intra-day run) processes only those dealers.</li>
</ol>
<p><b>Example</b></p>
<pre><code>failed = []
for d in dealer_list:
    try:
        df = pull_dealer(d)
        replace_dealer_rows("odm_dealer_inventory", d, df)
        log_status(d, "SUCCESS")
    except Exception as e:
        failed.append(d)
        log_status(d, "FAILED", str(e)[:500])

if len(failed) &gt; max(1, int(0.05 * len(dealer_list))):
    raise Exception("Too many dealers failed: %s" % failed)
RunTimeParamSet.updateparam("Dealer_Rerun", {"failed_list": failed}, True)</code></pre>
<p><b>Diagnose when it happens</b></p>
<ol>
<li>The dealer status table (or Task Logs, searching the dealer code; every log line should carry it).</li>
<li>Error tables for that dealer's rows; Spark Logs if the job itself crashed.</li>
</ol>
<p><b>Prevent / be careful</b></p>
<ul>
<li>Do not swallow every error: an exception that hits all dealers (credentials, cluster) must still stop the run.</li>
<li>Null-out or net-change steps must cover only the dealers that loaded, or the failed dealer's data gets wiped.</li>
<li>Report the failed dealers in the summary email, so nobody thinks the run was clean.</li>
</ul>`,
    tip: 'Add the balance: isolate dealer-level problems, but let system-level errors still fail the run. A blanket try/except is a red flag to interviewers.'
  },
  't12-16': {
    s: 'I treat it as a controlled ad hoc run, not just pressing Execute. I check that no intra-day batch is running (or set the status flag so the guard blocks it), take a backup, and tell the planners the tenant will be inactive. Then I check the weekly-only steps, like copy-last-cycle, rollover and the signal cadence, because running them twice in one week can damage data. I trigger it through the normal start pipeline so it gets its own batch_id and goes through the guard.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Why: a late source file, a fix, or a business event? Do they need the full weekly run or only some entities?</li>
<li>What runs on Wednesday already (intra-day batch, outbound)? When is the quietest window?</li>
<li>Who signs off, and who tells the planners?</li>
</ul>
<p><b>Check the weekly-only logic (the real risk)</b></p>
<table>
<tr><th>Step</th><th>Risk if run mid-week</th></tr>
<tr><td>Copy last cycle data</td><td>Overwrites "last cycle" with this week's data; week-over-week comparisons break</td></tr>
<tr><td>Time / month rollover, monthly flag</td><td>Must be a no-op on a second run; check the flags</td></tr>
<tr><td>Signal check cadence</td><td>Feeds due "Saturday" may all look stale on Wednesday</td></tr>
<tr><td>Null-out before load</td><td>Fine only if the full reload follows</td></tr>
<tr><td>Outbound feeds</td><td>May send data twice unless a processed flag stops it</td></tr>
</table>
<p><b>Steps</b></p>
<ol>
<li><b>Concurrency</b>: check the global batch status table; pause or let the intra-day batch finish. The start pipeline's guard (check status, then trigger, wait or abort) should block overlaps.</li>
<li><b>Parameters</b>: set the weekly-only flags for this run (for example skip copy-last-cycle) in the runtime param set. Use a flag, not a code change, and reset it afterwards.</li>
<li><b>Start</b>: execute the normal start or polling pipeline (or GenBatchDetails in EKG), not a middle pipeline, so a new batch_id is generated and the init steps (status flag, start mail, tenant inactive, Full Tenant Backup) run.</li>
<li><b>Monitor</b>: Monitor Logs, the failure listeners, and the archive folder for this batch_id.</li>
<li><b>Close</b>: check the summary mail, reconciliation, tenant active again, status flag cleared, and the timer still set for Saturday.</li>
</ol>
<p><b>Do not</b></p>
<ul>
<li>Change the timer's cron to Wednesday and forget to set it back.</li>
<li>Run in the planners' working hours without notice: SetTenantInactive locks them out.</li>
</ul>
<p><b>Prevent / make it repeatable</b></p>
<ul>
<li>A documented ad hoc runbook, and a batch type or flag for "ad hoc weekly" that skips the cycle-based steps by itself.</li>
<li>The project I worked on had a separate ad hoc column in the global batch status table, so the weekly and intra-day pollers saw an ad hoc run and waited.</li>
</ul>
<p><b>Example: run flags</b></p>
<pre><code>Runtime param set: Weekly_Batch
  run_type            = ADHOC      (WEEKLY on Saturday)
  skip_copy_last_cycle = 1         (reset to 0 at batch end)
Conditional before copy-last-cycle:
  if "{{wk.run_type}}" == "ADHOC": return False   # go to skip branch
  return True</code></pre>`,
    tip: 'Name one concrete weekly-only step (copy last cycle, rollover) that breaks on a second run. Generic answers say "check concurrency"; experienced ones know the cycle logic.'
  },

  /* ===== t13: GraphCube & IBPL Basics (scenarios) ===== */
  't13-11': {
    s: 'I first query the leaf with IBPL to prove the data is there, then the aggregated level. The usual causes are the measure\'s aggregation type (Null aggregation is blank above the leaf by design), members whose parent was not loaded so they do not roll up, the wrong version or a filter in the view, or a measure that is a string, date or calculated measure. I fix the model setting or the dimension load, not the fact file.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Blank at which level: a parent of Item, of Location, or a higher Time bucket?</li>
<li>Is it blank for all members, or only some (new items, one region)?</li>
<li>Number, date or text measure?</li>
</ul>
<p><b>Diagnose, in order</b></p>
<ol>
<li><b>Leaf check</b> in the Debugging workspace:
<pre><code>Select (&amp;CWV * [Item].[Item] * [Location].[Location] * [Time].[Week]
        * {Measure.[Dealer Inventory]})
  where {~isnull(Measure.[Dealer Inventory])};</code></pre>
If this is empty, it is a load or version problem (go to the next question's checks).</li>
<li><b>Aggregated check</b>: the same select at [Item].[Product Line] (or the level in the report). If leaf has data and the parent is blank:</li>
<li><b>Aggregation type</b> of the measure (Configuration / measure settings): Sum, Avg, <b>Null</b>, FirstChildNonNull, DistinctSum. With Null aggregation (used for dates or a reorder point) the parent is blank by design. Text and date measures may not roll up either.</li>
<li><b>Hierarchy</b>: Dimension Reports for the new members. If the parent level attribute is empty or not loaded, the member does not sit under the parent you are looking at.</li>
<li><b>Version and filters</b>: the report may be on another version, or have a member filter or measure filter that hides the rows.</li>
<li><b>Calculated / rule measures</b>: if the blank measure is computed from others (active rule, procedure, calculated measure in the report), check its inputs at that level, and whether the procedure that fills it has run.</li>
<li><b>Time</b>: dates outside the Time dimension, or loaded at Day while the report sums Week with FirstChildNonNull (the first day may be empty).</li>
</ol>
<p><b>Fix</b></p>
<table>
<tr><th>Cause</th><th>Fix</th></tr>
<tr><td>Aggregation Null by design</td><td>Explain it, or ask the model team for another aggregation or a report-level calculated measure</td></tr>
<tr><td>Missing parent</td><td>Fix the master data (parent column) and reload the dimension, then check Dimension Reports</td></tr>
<tr><td>Wrong version / filter</td><td>Reload to the right version, or fix the view</td></tr>
<tr><td>Post-load step not run</td><td>Run the procedure; check its ExecuteQuery task log</td></tr>
</table>
<p><b>Prevent</b></p>
<ul>
<li>A post-load check: compare the leaf sum with the top-level value for key measures.</li>
<li>Hierarchy check (Soft or Hard) on the LSU dimension tables, so missing parents are reported.</li>
</ul>
<p>See also the question on where to check loaded data in the UI.</p>`,
    tip: 'Open with "prove the leaf first". Splitting the problem into load vs model vs view in one IBPL query is the senior move.'
  },
  't13-12': {
    s: 'Member not found means the fact references a key the dimension does not have. I check, in order: did the dimension load run before the fact and succeed; does the key match exactly, including case, spaces, leading zeros and number formats like 123.0; does the version member exist; is the Time key in the right format; and are the column headers named exactly like the level attributes. Then I fix the master or the key formatting and rerun the fact.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which dimension: Item, Location, Time, Version? All rows or a few?</li>
<li>New keys or keys that loaded fine last week?</li>
</ul>
<p><b>Diagnose, in order</b></p>
<ol>
<li><b>Upload log</b>: Monitor Logs → the UploadDsv task → Task Logs and Detailed Logs. Note the rejected count and sample keys. The exact error wording may differ from "member not found". <em class="uv">(not in the source docs, verify)</em></li>
<li><b>Load order</b>: did the dimension pipeline run before the fact in this batch, and succeed? Scheduling Info → Event view; Monitor Logs for the master.</li>
<li><b>Does the member exist?</b> Dimension Reports, or:
<pre><code>select ([Item].[Item].filter(#.Name in {"000123", "123"}));</code></pre></li>
<li><b>Exact match</b>: compare the fact key with the dimension key in Data Explorer. Common differences: trailing spaces, case, leading zeros dropped ("000123" vs "123"), float formatting ("123.0"), a different code system.</li>
<li><b>Version</b>: does the Version.[Version Name] value in the file exist (for example CurrentWorkingView, spelled exactly)?</li>
<li><b>Time</b>: is the date inside the Time dimension and in the expected key format? Was the Time Master generated far enough ahead?</li>
<li><b>Headers</b>: column names must match the level attribute names exactly (case and space sensitive), for example [Item].[Item], [Location].[Location].</li>
<li><b>Was the member rejected in its own load?</b> A dimension row with a missing parent or bad hierarchy may have been rejected or reported by the hierarchy check.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Missing member: get it into the master feed, load the dimension, then rerun the fact.</li>
<li>Format issue: normalise the key in the same way on master and fact (preValidate user exit, or cast with lpad / trim in the transform).</li>
<li>Order issue: fix the dependency so facts wait for masters.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Master data checks in EKG (Input Master Data Check and LS Dim Check, combined as OR) reject orphan facts early with a clear reason, before the upload.</li>
<li>Read keys as strings, never as numbers, so leading zeros survive:
<pre><code>df = spark.read.option("header", True) \
       .option("inferSchema", False).csv(path)</code></pre></li>
<li>Count rejected rows in the reconciliation report and alert above zero for facts.</li>
</ul>`,
    tip: 'Mention leading zeros and 123.0 from schema inference. It is the classic real-world cause and shows you have debugged this, not read about it.'
  },
  't13-13': {
    s: 'I run IBPL from an ExecuteQuery step before the load. If I need to clear whole rows of a measure group for that version and week, I use delete data for model with member filters for the version and the time. If I only need to blank certain measures, I use a regular scope with a null assignment. I scope it exactly, take a backup, and check counts before and after.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Clear which measures: the whole measure group (all measures, all rows) or a few measures?</li>
<li>"Last week" means which Time member, and is the reload for exactly the same scope? Clearing more than you reload wipes good data.</li>
<li>Which version: CurrentWorkingView or another? Are planner edits in that scope that must be kept?</li>
</ul>
<p><b>Two IBPL options</b> (IBPL Quick Reference)</p>
<table>
<tr><th></th><th>delete data for model</th><th>scope with null assignment</th></tr>
<tr><td>Removes</td><td>All intersections (rows) and so all measures of the measure group, for the filters</td><td>The values of the measures you name</td></tr>
<tr><td>Use when</td><td>Full snapshot reload of the measure group</td><td>Only some measures are reloaded</td></tr>
</table>
<p><b>Example 1: delete rows for one version and one week</b></p>
<pre><code>delete data for model [DealerInventory]
where {Version.[Version Name].[CurrentWorkingView],
       [Time].[Week].[{{wk.last_week}}]};</code></pre>
<p>The pattern (version plus member filters in the where list) is from the Quick Reference; the measure group name and the Time member are examples. Put the week in a runtime parameter, filled by an earlier step, rather than hard-coding it.</p>
<p><b>Example 2: blank only some measures</b></p>
<pre><code>scope: ([Version].[Version Name].[CurrentWorkingView]
        * [Time].[Week].[{{wk.last_week}}]
        * [Item].[Item] * [Location].[Location]);
    Measure.[Dealer On Hand] = null;
    Measure.[Dealer In Transit] = null;
end scope;</code></pre>
<p>The Quick Reference: erasing data is done with a null assignment; a regular scope does not create intersections. Never use a cartesian scope for this.</p>
<p><b>Steps in the batch</b></p>
<ol>
<li>Full Tenant Backup (already in most weekly batches) or at least a download of the scope.</li>
<li>Count before:
<pre><code>select (&amp;CWV * [Time].[Week].[{{wk.last_week}}] * [Item].[Item]
        * {Measure.[Dealer On Hand]}).count;</code></pre>
<em class="uv">(.count on a full select is not shown in the source docs, verify; otherwise count the downloaded rows)</em></li>
<li>ExecuteQuery transformer in the GraphCube pipeline with the delete or scope statement.</li>
<li>Load the new data (UploadDsv), then compare counts and sums with the file.</li>
</ol>
<p><b>Prevent</b></p>
<ul>
<li>Run the clear and the load in the same chain, so a failure between them is caught by the failure listener and fixed quickly.</li>
<li>For dealer-level or partial reloads, filter the clear to the same dealers, or use net change (deleted keys sent as nulls) instead.</li>
<li>Test the statement in the Debugging workspace on a copy or a scenario first.</li>
</ul>`,
    tip: 'Give both commands and the difference: delete data for model removes rows for the whole measure group, a scope null assignment blanks named measures. Then stress "clear exactly what you reload".'
  },
  't13-14': {
    s: 'I go down the pipeline in order: was it the right file and batch, were rows rejected in IN or ODM validations or dedupe, did filters or mappings change the data, did the transform aggregate or convert it, were rows rejected at the GraphCube upload, did it land in the right version and time bucket, did stale values remain because there was no null-out, and did procedures, rules or planner edits change it after the load. Last I check the planners\' view: version, filters, aggregation.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which number, at which grain (one item, one dealer, one week), and which screen?</li>
<li>Higher or lower than the file? Higher often means stale values left behind; lower means rejected or filtered rows.</li>
<li>When did they look: before the batch had finished (tenant inactive, procedures still running)?</li>
</ul>
<p><b>Possible causes, in the order I check them</b></p>
<ol>
<li><b>Wrong file or batch</b>: is the file they compare the one in Archive/&lt;batch_id&gt;? Did the batch finish (summary mail)?</li>
<li><b>Rejected rows</b>: in_error_info / odm_error_info for the batch and the keys; Batch Analytics error metrics.</li>
<li><b>Duplicates</b>: rows removed by duplicate handling, or rows summed in a group by.</li>
<li><b>Filters</b>: Raw-IN data filter clause, where clauses in the field mappings, user exits that drop rows (these do not appear in the error tables).</li>
<li><b>Transform</b>: day to week aggregation, week start day, units or currency conversion, joins that drop or multiply rows.</li>
<li><b>Upload rejections</b>: UploadDsv log for rows GraphCube did not accept (missing members).</li>
<li><b>Version and time</b>: loaded to another version, or into last week's bucket because the time rollover ran after the load.</li>
<li><b>Stale values</b>: upsert keeps intersections missing from the file. Without a null-out or net-change deletes, removed records stay in the plan.</li>
<li><b>After the load</b>: procedures, active rules or spreading changed the measure; planner edits overwrote it (net change logic may keep UI-set values on purpose).</li>
<li><b>The view</b>: different version, member or measure filters, aggregation type, calculated measure, or a different time level.</li>
</ol>
<p><b>Diagnose with one key</b></p>
<pre><code>-- 1. source file / IN
SELECT SUM(qty) FROM in_dealer_inventory
 WHERE batch_id = '20261230_033000' AND Item = '000123';
-- 2. ODM, then LSU: same query
-- 3. GraphCube (Debugging workspace)
Select (&amp;CWV * [Item].[Item].[000123] * [Time].[Week]
        * {Measure.[Dealer On Hand]});</code></pre>
<p>The layer where the number changes points to the cause. Compare at the same grain: row counts alone can mislead when facts are aggregated or split.</p>
<p><b>Fix</b>: depends on the layer: resend data, fix the mapping, add the null-out, change the order of rollover and load, or explain the planner-side logic.</p>
<p><b>Prevent</b></p>
<ul>
<li>A reconciliation step every batch: counts and key measure sums for source, IN, ODM, LSU and GraphCube, with tolerances, in the summary email.</li>
<li>Document every intended difference (filters, conversions, dedupe rules) so the business knows what "different" is expected.</li>
</ul>`,
    tip: 'Ask "higher or lower?" first: higher points to stale values, lower to rejects or filters. Then trace one key layer by layer. It sounds like a method, not a guess.'
  },
});
