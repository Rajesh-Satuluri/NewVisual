window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* translator batch D: t30-31..40 */

  't30-31': {
    s: 'In a SQL Server warehouse I loaded dimensions first, generated surrogate keys, then loaded facts by looking up those keys, with foreign keys or inferred members to catch orphans. In Int3 the target is the GraphCube model. The LSU layer shapes the data into dimension files and measure group files whose column headers must match the model names exactly, and a Push connector uploads them. There are no surrogate key lookups: facts refer to members by name, Version is always part of the fact grain, and dimensions must still go before facts, because fact rows that point at missing members are rejected.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The classic Kimball load: stage the source, load each dimension (SCD component or MERGE) and let an IDENTITY column create the surrogate key, then load the fact table by looking up every business key to get its surrogate key. A Lookup no-match output either rejects the row or creates an inferred (placeholder) member. Foreign keys, if enabled, stop orphans at insert time. The fact table has a date key, and history is held in rows or SCD Type 2.</p>
<p><b>In Int3</b></p>
<p>The target is the planning model on the GraphCube: <b>dimensions</b> (members with level attributes and properties), <b>measure groups</b> (measures at one grain) and the <b>Version</b> dimension. The LSU Delta table holds the final shape; a data lake node writes it as a file and a <b>Push</b> connector hands it to a GraphCube pipeline whose <b>GraphCubeDataNode</b> has type Dimension, Measure Group or Graph. The <b>O9UploadDsvOperator</b> loads it. Headers must match the model names exactly, case and spaces included: <code>Item.[Item]</code>, <code>Item.[Item$DisplayName]</code> for a dimension, and <code>Version.[Version Name]</code>, the grain columns and the measure names for a fact file. Load order is the same rule you know: dimensions first, then facts (the case study says so, and an initiator triggers master pipelines before fact pipelines). Check the result in Reports → System → Dimension Reports / Measure Group Reports.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>Data warehouse (SSIS)</th><th>GraphCube (Int3)</th></tr>
<tr><td>Dimension table</td><td>Dimension (levels, attributes, hierarchies)</td></tr>
<tr><td>Fact table</td><td>Measure group (grain = Version + level attributes)</td></tr>
<tr><td>Surrogate key lookup</td><td>None: members are referenced by name (Key Generation Auto or User Supplied)</td></tr>
<tr><td>Inferred member / FK error</td><td>Fact row rejected; master data check in ODM catches it earlier</td></tr>
<tr><td>Snapshot or scenario column</td><td>Version dimension (CurrentWorkingView, scenarios)</td></tr>
<tr><td>OLE DB Destination</td><td>Push connector + Upload DSV into a GraphCube node</td></tr>
</table>
<pre><code>-- T-SQL: fact load with surrogate key lookups
INSERT INTO dw.FactSales (DateKey, ItemKey, StoreKey, Qty)
SELECT d.DateKey, i.ItemKey, s.StoreKey, st.Qty
FROM stg.Sales st
JOIN dw.DimDate  d ON d.[Date]     = st.SaleDate
JOIN dw.DimItem  i ON i.ItemCode   = st.Item
JOIN dw.DimStore s ON s.StoreCode  = st.Store;

# Int3 LSU PySpark transformer: shape the fact file, no key lookups
from pyspark.sql import functions as F
output_001 = (input_001
    .filter(F.col("is_valid").isin(1, -1))
    .select(
        F.lit("CurrentWorkingView").alias("Version.[Version Name]"),
        F.col("Item").alias("Item.[Item]"),
        F.col("Store").alias("Location.[Location]"),
        F.col("Week").alias("Time.[Week]"),
        F.col("Qty").alias("Actual Sales")))</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Version is a dimension, not an audit column.</b> Every measure group has Version Name as its default grain, so a fact file without it does not match the model.</li>
<li><b>No inferred members.</b> You cannot let the load create a placeholder member; fix the dimension load or flag the row in ODM.</li>
<li><b>The grain can be above the leaf.</b> A fact file may load at Product Category or Week; how values spread down depends on the measure (spread settings) and aggregation up follows each measure's aggregation type (Sum, Avg, FirstChildNonNull).</li>
<li><b>It is a live planning model.</b> Planners edit the same cells, so a reload overwrites their numbers unless the design keeps loaded and edited measures apart.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"It is still dimensions before facts, but the keys are member names, not surrogate keys, Version is part of every fact grain, and the LSU layer's job is to make the headers match the model exactly."</p>
<p class="muted">See also: t02-13, t09-18, t21-08, t21-11, t13-12</p>`,
    tip: 'Say "there is no surrogate key lookup step" early. It shows you know the biggest change from warehouse loading.'
  },

  't30-32': {
    s: 'In SSAS the data warehouse load and the cube were separate: after the load, an Analysis Services Processing Task ran Process Full or Process Update so the cube picked up the new data and rebuilt aggregations. In Int3 there is no processing step. The Upload DSV step writes straight into the live GraphCube, values roll up by each measure\'s aggregation setting, and then the batch runs ExecuteQuery steps that call IBPL procedures, save or sync. Those post-load steps are business calculations, not cube refreshes, and their changes commit immediately with no rollback.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>An SSAS multidimensional or tabular model is a read-mostly copy of the warehouse. After the ETL, an <b>Analysis Services Processing Task</b> (or an XMLA script from a SQL Agent step) runs Process Full, Process Data, Process Update, Process Add or Process Index, often per partition. Until processing finishes, users still see the old data. Calculated measures in MDX or DAX are worked out at query time. Write-back exists but is rare.</p>
<p><b>In Int3</b></p>
<p>The GraphCube is the planning model on the live server. The batch shape from the case study and the solution decks is: SetTenantInactive (maintenance mode), upload dimensions, upload facts, then <b>ExecuteQuery</b> transformers in a GraphCube pipeline that run IBPL such as <code>save();</code>, sync external, <code>exec plugin</code> or an LS procedure (the case study runs a variance procedure after the load), then SetTenantActive, a FullTenantBackup and an email. ExecuteQuery has an Asynchronous option and an optional Response Variable. Active rules recalculate by themselves when a right-hand-side measure changes. <b>ManageGraphCubeServer</b> restarts the server, which the tutorial suggests only after big DDL changes.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSAS + SSIS</th><th>GraphCube + Int3</th></tr>
<tr><td>Load DW, then process cube</td><td>Upload DSV writes into the model directly</td></tr>
<tr><td>Aggregations built at processing</td><td>Roll-up by measure aggregation type (Sum, Avg, Null, FirstChildNonNull)</td></tr>
<tr><td>MDX/DAX calculated measures</td><td>Active rules, procedures, report calculated measures</td></tr>
<tr><td>Post-load stored procedures in the DW</td><td>ExecuteQuery: IBPL procedures, plugins, save, sync</td></tr>
<tr><td>Users see old data until processed</td><td>Tenant set inactive during the load</td></tr>
<tr><td>Restart SSAS service</td><td>ManageGraphCubeServer (stop, start, restart)</td></tr>
</table>
<pre><code>&lt;!-- SSAS: XMLA in an Agent step or Processing Task --&gt;
&lt;Process xmlns="http://schemas.microsoft.com/analysisservices/2003/engine"&gt;
  &lt;Object&gt;&lt;DatabaseID&gt;SalesDW&lt;/DatabaseID&gt;&lt;CubeID&gt;Sales&lt;/CubeID&gt;&lt;/Object&gt;
  &lt;Type&gt;ProcessFull&lt;/Type&gt;
&lt;/Process&gt;

-- Int3: ExecuteQuery transformers after the upload (IBPL)
exec procedure Calc_Forecast_Variance ;
save();</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No staging copy to fall back on.</b> Loads and scopes commit to the live server and cannot be rolled back, which is why the batch takes a full tenant backup and sets the tenant inactive.</li>
<li><b>Post-load is business logic.</b> Procedures calculate planning measures (variance, supply assignment). Skipping them leaves wrong numbers, not stale ones.</li>
<li><b>Restart is not processing.</b> A GraphCube restart is for large model changes, not a routine step after every load.</li>
<li><b>Order matters across tools.</b> A procedure must wait for all uploads it reads; chain it with event triggers on every upload (see t12-13).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"There is no cube processing step. Upload DSV writes into the live model, and what I used to do in post-load stored procedures becomes ExecuteQuery steps that call IBPL procedures, guarded by tenant inactive and a backup because nothing rolls back."</p>
<p class="muted">See also: t13-05, t03-07, t12-03, t12-13, t03-16</p>`,
    tip: 'If asked why the tenant goes inactive, link it to the lack of rollback and to planners seeing half-loaded data.'
  },

  't30-33': {
    s: 'SSIS checkpoints write a file that records which control flow tasks succeeded, so a restart skips them, but a failed data flow restarts from the beginning. In Int3 the platform does this for you: Rerun continues the latest run from the failed step with the same parameter values, while Execute starts a fresh run. When the rerun succeeds, the success event fires and downstream event-triggered pipelines carry on. What it does not give you is clean data: a step in Append mode that half-ran will add duplicates, so every step has to be safe to run twice.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>You set <code>CheckpointUsage</code> (Never, IfExists, Always), <code>SaveCheckpoints = True</code> and a <code>CheckpointFileName</code>, and mark tasks <code>FailPackageOnFailure = True</code>. On restart SSIS reads the file, skips tasks that succeeded and restores variable values. A data flow is atomic for checkpoints: it restarts from row one, and a Foreach Loop restarts the whole container. Without checkpoints you rerun the job from step 1 or from a chosen Agent step.</p>
<p><b>In Int3</b></p>
<p>Pipeline menu → <b>Rerun</b>, or Monitor Logs. Rerun continues the latest run from the last failed step, with the same parameters, and does not repeat succeeded steps. <b>Execute</b> starts a new run from the beginning with current parameters. <b>Kill Execution</b> moves a stuck run to failed so you can rerun it. If the fix was in code, publish first, then rerun. Steps that depend on a failed step fail with it (the tutorial shows the Upload DSV failing after the PySpark step). Across pipelines, a downstream event trigger only fires when the upstream reaches the right condition within the <b>Event Time Window</b> (default 360 minutes).</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Checkpoint file</td><td>Run state kept by Airflow for the DAG run</td></tr>
<tr><td>Restart skips succeeded tasks</td><td>Rerun from the last failed step</td></tr>
<tr><td>Fresh run (delete checkpoint)</td><td>Execute</td></tr>
<tr><td>Variable values restored</td><td>Same parameter values on Rerun</td></tr>
<tr><td>Data flow restarts from row 1</td><td>Failed transformer runs again in full</td></tr>
<tr><td>Next Agent job waits</td><td>Downstream event fires after the rerun succeeds</td></tr>
</table>
<pre><code>-- SSIS: make the reload idempotent before restart
DELETE FROM ods.Sales WHERE BatchId = @BatchId;
INSERT INTO ods.Sales (...) SELECT ... FROM stg.Sales;

# Int3 PySpark: replace only this batch's slice, safe to run twice
batch_id = "20260105_061430"   # in EKG: the batch_id from EKG Batch Information
(output_df.write.format("delta")
    .mode("overwrite")
    .option("replaceWhere", f"batch_id = '{batch_id}'")
    .saveAsTable("odm_sales"))</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Append mode duplicates on rerun.</b> Append is the default on the first connection; a step that wrote and then failed later writes again. Use Overwrite, replaceWhere or a delete-and-insert by key or batch.</li>
<li><b>Time window.</b> If the rerun finishes after the downstream Event Time Window has passed, the downstream pipeline may not start and nothing fails; check and trigger it by hand <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>GraphCube steps are not undone.</b> A procedure that already ran is not reversed before the rerun; make it safe to run twice or restore from the backup.</li>
<li><b>Runtime values.</b> A value written with <code>updateparam(..., True)</code> is saved, so a rerun sees the new value, not the one the run started with.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Rerun gives me checkpoint behaviour for free. My job is to make each step idempotent, so the rerun step does not double the data, and to check that downstream event triggers actually fired."</p>
<p class="muted">See also: t06-05, t08-09, t30-25, t30-06</p>`,
    tip: 'Mention the Append default when you talk about reruns. It is the most common real cause of duplicated data.'
  },

  't30-34': {
    s: 'In SSIS I deployed the same .ispac to dev, test and prod and let SSISDB environments supply the server names, paths and passwords. In Int3 each environment is a separate tenant. Values sit in runtime param sets attached to the orchestrator with an alias, and the pipelines move between tenants as a package. On import you choose Create, Replace or Upsert per pipeline group, then resolve unresolved entities, because sensitive parameters and the o9userlv workspace values do not travel.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Old style: package configurations (XML file, SQL Server table, environment variable) applied at run time. Project deployment model: project and package parameters, an SSISDB <b>environment</b> per stage (DEV, TEST, PROD) with variables, a <b>reference</b> from the project to the environment, and Sensitive variables encrypted by the catalog. The .ispac is identical everywhere; only the environment changes.</p>
<p><b>In Int3</b></p>
<p>Each environment is its own <b>tenant</b>. Configuration lives in <b>Param Sets</b>: a ParamSet Schema (names, types, required) and a Runtime ParamSet (values), attached to the orchestrator pipeline or a data store with an <b>alias</b> and used as <code>{{Alias.Param}}</code>. System parameters such as <code>{{o9.tenantname}}</code>, <code>{{o9.envname}}</code> and <code>{{o9.envbaseurl}}</code> remove hard-coding. To promote, open <b>Packages</b>: Create package (name, description, version, type Public or Organization), pick pipeline groups, then import on the target with an action per pipeline group: <b>Create</b> (forced creation adds a "(1)" suffix if the name exists), <b>Replace</b> (default when the group exists) or <b>Upsert</b> (merge changed pipelines into the existing group). Then <b>Resolve</b> unresolved entities, using Where Used.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Server / catalog per stage</td><td>Tenant per stage</td></tr>
<tr><td>SSISDB environment + reference</td><td>Runtime ParamSet attached with an alias</td></tr>
<tr><td>.ispac deploy</td><td>Package import (Create, Replace, Upsert)</td></tr>
<tr><td>Sensitive environment variable</td><td>Sensitive, non-portable parameter: re-enter per tenant</td></tr>
<tr><td>Fix broken references after deploy</td><td>Resolve unresolved entities</td></tr>
<tr><td>Server name in a config</td><td><code>{{o9.envbaseurl}}</code>, <code>{{o9.tenantname}}</code></td></tr>
</table>
<pre><code>-- SSISDB: a PROD value
EXEC catalog.create_environment_variable
     @folder_name = N'ETL', @environment_name = N'PROD',
     @variable_name = N'SftpDir', @data_type = N'String',
     @sensitive = 0, @value = N'/prod/in', @description = N'';

-- Int3: Runtime ParamSet "RawFiles" on the PROD tenant
Directory = /prod/in
-- data node directory, unchanged across tenants
{{RawFiles_SFTP.Directory}}</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Not everything travels.</b> o9userlv workspace values are not in backups or packages (only the schema is), and secrets are non-portable. Email recipients, retry counts and timeouts must be set on each tenant.</li>
<li><b>Replace is coarse.</b> It replaces the whole pipeline group; Upsert is the safer choice when the target group has tenant-only changes.</li>
<li><b>The model is promoted separately.</b> Dimensions and measures come from Config 2.0 solutions and blocks in the Designer, not from the Int3 package.</li>
<li><b>EKG pipelines</b> are usually regenerated on each Deployment tenant from the Configurator spec rather than packaged by hand.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Tenants are my environments, param sets are my SSISDB environments, and packages are my .ispac. After every import I resolve entities and re-enter secrets and o9userlv values before the first run."</p>
<p class="muted">See also: t30-08, t07-02, t07-06, t07-07, t10-09</p>`,
    tip: 'Name the three import actions and say when you would pick Upsert over Replace. Interviewers often ask exactly that.'
  },

  't30-35': {
    s: 'In SSIS, MaxConcurrentExecutables limits how many control flow tasks run at once, and EngineThreads limits threads inside a data flow. Int3 has the same two levels plus one more. Between steps, Airflow runs parallel branches and parallel pipelines, and Transformer Pools cap how many tasks of a kind run together. Inside a Spark step, parallelism comes from executors, cores and partitions, set through the Spark param set. And the GraphCube is a shared target, so the limit is often how many uploads or procedures it can take at once.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><code>MaxConcurrentExecutables</code> (default -1 = logical cores + 2) caps how many tasks run in parallel in one package. <code>EngineThreads</code> is a hint for threads in one data flow, alongside <code>DefaultBufferMaxRows</code> and <code>DefaultBufferSize</code>. More parallelism means several packages from a parent, several Agent jobs, or a balanced data distributor. Everything runs on one SSIS server.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Pipelines and branches:</b> each transformer is an Airflow task. Independent branches, fan-out from a start gate, and <b>iterator</b> parameters (one run per list entry) give parallel work. A Spark step that is running shows <b>deferred</b>: the Triggerer has released its Airflow slot while the job runs on Kubernetes.</li>
<li><b>Transformer Pools</b> (bottom-left pane): "controls the concurrency of the Int3 pipeline by attaching the Int3 pool mechanism". Use it to stop an iterator or a big batch from flooding Spark or the GraphCube.</li>
<li><b>Inside Spark:</b> the <b>Spark ParamSet Schema</b> and runtime param set hold executor instances (2), executor cores (2 = up to 2 tasks at once per executor), memory (2g), dynamic allocation min 2 / max 4, and AQE. Partitions decide how many tasks there are.</li>
<li><b>Task Merge Optimization</b> (MERGETRANSFORMERTASKS) reduces the number of Airflow tasks for short chains.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>MaxConcurrentExecutables</td><td>Parallel branches + Transformer Pools</td></tr>
<tr><td>EngineThreads</td><td>Executors × cores, partitions</td></tr>
<tr><td>DefaultBufferMaxRows / Size</td><td>Executor and driver memory, partition size</td></tr>
<tr><td>Parent runs N child packages</td><td>Iterator parameter, fan-out pipelines</td></tr>
<tr><td>One SSIS server</td><td>Shared Kubernetes Spark cluster + GraphCube</td></tr>
</table>
<pre><code>-- SSIS package properties
MaxConcurrentExecutables = 8
EngineThreads           = 10

# Int3 Spark runtime param set (FAQ default values, shown with standard Spark keys)
spark.executor.instances             = 2
spark.executor.cores                 = 2
spark.executor.memory                = 2g
spark.dynamicAllocation.enabled      = true
spark.dynamicAllocation.minExecutors = 2
spark.dynamicAllocation.maxExecutors = 4

# Inside the transformer: match partitions to the work
output_001 = input_001.repartition(16, "Item")</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Shared cluster.</b> Your parallel steps compete with other pipelines on the tenant's Spark nodes. A job stuck in "starting" usually means not enough resources, not a bug.</li>
<li><b>Pool details.</b> The tutorial only says pools control concurrency; slot counts and which task types a pool covers should be checked on your tenant <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>The GraphCube is the bottleneck.</b> Ten parallel uploads into one model can time out; raise Api_Request_Timeout_Seconds to 600 or serialise the uploads.</li>
<li><b>Key names.</b> The FAQ lists these settings by description; the exact parameter names in the Spark ParamSet Schema may differ from the standard Spark keys shown <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>More executors is not free.</b> Small data on many executors adds shuffle and start-up cost; AQE coalescing helps.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I think in three layers: Airflow and pools decide how many steps run at once, the Spark param set decides how big each step is, and the GraphCube decides how much loading it can take in parallel."</p>
<p class="muted">See also: t04-07, t03-11, t04-12, t12-06, t15-04</p>`,
    tip: 'Say "deferred is not queued". It shows you understand how Airflow and Spark share the work.'
  },

  't30-36': {
    s: 'In SSIS an incremental load reads a watermark, such as the last ModifiedDate, pulls rows changed since then, and moves the watermark only after success, or it uses CDC components. In Int3 the same ideas appear in three places. A signal table tells you which entities have new data, and a filtered source query built at run time pulls only those. ODM replaces just those entities. Then the LSU step compares its result with a copy of what is already in GraphCube and sends only new or changed rows, plus deleted keys as nulls. That last part is net change.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Watermark pattern: an Execute SQL Task reads <code>LastLoadedAt</code> from a control table into a variable, the OLE DB Source uses <code>WHERE ModifiedDate &gt; ?</code>, and a final task updates the watermark only if the load succeeded. Alternatives are rowversion columns, Change Tracking, or SQL Server CDC with the CDC Control Task, CDC Source and CDC Splitter (insert, update, delete outputs).</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Watermark parameters:</b> the system parameter <code>{{o9.pipelinelastsuccessexecdate}}</code> gives the last successful run; a Python step can store your own value with <code>RunTimeParamSet.updateparam(...)</code>.</li>
<li><b>Signal table</b> (the frequent batch in a manufacturing aftermarket planning project): read a "data ready" table, keep entities newer than the last batch, end early if there are none.</li>
<li><b>Filtered pull:</b> build the source query with <code>WHERE dealer_code IN (...)</code> and save it to a runtime parameter.</li>
<li><b>Entity-level replace in ODM:</b> delete those entities' rows and insert the new ones.</li>
<li><b>Net change to GraphCube:</b> current LSU result EXCEPT the last copy (an LSD download from GraphCube or a last-run Delta table); keys that vanished are sent with null measures so the upload clears them.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Watermark control table</td><td><code>{{o9.pipelinelastsuccessexecdate}}</code> or an updated runtime param</td></tr>
<tr><td>Parameterised source query</td><td>Query text built at run time in a runtime param</td></tr>
<tr><td>CDC Splitter (I/U/D)</td><td>EXCEPT for new/changed, left anti join for deleted</td></tr>
<tr><td>Delete in target</td><td>Null measure rows sent to GraphCube</td></tr>
<tr><td>Update watermark at the end</td><td>Refresh the last-run copy only after a successful upload</td></tr>
</table>
<pre><code>-- T-SQL watermark
DECLARE @wm datetime2 = (SELECT LastLoadedAt FROM etl.Watermark WHERE TableName = 'Sales');
SELECT * FROM src.Sales WHERE ModifiedDate &gt; @wm;

# Int3 net change (PySpark)
from pyspark.sql import functions as F
keys     = ["Version.[Version Name]", "Item.[Item]", "Time.[Week]"]
cur      = spark.table("lsu_inventory")
last     = spark.table("lsd_inventory")
changed  = cur.subtract(last)                      # EXCEPT: new or changed
deleted  = (last.join(cur, keys, "left_anti")
                .select(*keys, F.lit(None).cast("double").alias("On Hand")))
output_001 = changed.unionByName(deleted)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No source CDC in the docs.</b> Change detection is done by comparing data in the lake, not by reading a transaction log.</li>
<li><b>Deletes are nulls.</b> GraphCube does not get a DELETE; the null row clears the cell (the upload node must allow null overrides).</li>
<li><b>Refresh order.</b> If the last-run copy is refreshed before the upload succeeds, the next run misses the changes. Same rule as moving a watermark too early.</li>
<li><b>Silent entities.</b> A dealer that stops sending never appears in the signal table, so its old data stays until a full load or a planned clean-up.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I split incremental into three questions: which entities changed (signal table), which rows to pull (filtered query), and what to send to GraphCube (net change with deletes as nulls). The watermark rule stays the same: move it only after success."</p>
<p class="muted">See also: t09-10, t12-04, t14-17, t30-18, t30-49</p>`,
    tip: 'Bring up deletes as null rows yourself. Most candidates forget deletes when they explain incremental loads.'
  },

  't30-37': {
    s: 'In SQL Server I used the Send Mail Task or Database Mail for custom mails, and SQL Agent operators for job failure notifications. Int3 has both pieces. The Email transformer sends a custom mail from inside a pipeline, with To, CC, BCC, subject, body and attachments, and it can use system parameters or a response variable in the text. Trigger Alert Email in the orchestrator\'s Notification Settings sends an automatic mail on failure, success or both, with recipients from the o9userlv workspace parameters.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Three tools: the <b>Send Mail Task</b> with an SMTP connection manager inside a package; <b>Database Mail</b> via <code>msdb.dbo.sp_send_dbmail</code>, often with a query result attached; and <b>SQL Agent</b> notifications, where a job emails an operator on failure, success or completion, plus alerts on error severities. Package <b>OnError event handlers</b> send mails from inside the package.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Email transformer</b> (a GraphCube pipeline step in the tutorial): o9 SMTP, sender "o9Int3 Platform Integration Services". Fields To, CC, BCC, Subject, Body, Attachments (comma-separated paths); several recipients are comma-separated. Text can use <code>{{o9.tenantname}}</code>, <code>{{o9.envname}}</code>, <code>{{o9.currenttimestamp}}</code>, or a response variable such as <code>{{res}}</code> from an earlier ExecuteAPI or ExecuteQuery step.</li>
<li><b>Trigger Alert Email</b> (pipeline Settings → NOTIFICATION SETTINGS): on failure, success or both, set on the orchestrator. Recipients and text come from o9LocalValueUserDefined (Dag_Status_Email_Param_To, _Subject, _Body); pipeline name and status are added to the subject.</li>
<li><b>Failure listener pipelines:</b> an email pipeline with an event trigger on the failure of a set of upstream pipelines. The tutorial says multi-upstream triggers support only AND; a real project backup uses "Any" for these failure mails. Check which your tenant offers.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server / SSIS</th><th>Int3</th></tr>
<tr><td>Send Mail Task</td><td>Email transformer</td></tr>
<tr><td>Agent operator notification</td><td>Trigger Alert Email on the orchestrator</td></tr>
<tr><td>Operator e-mail address</td><td>Dag_Status_Email_Param_To in o9userlv</td></tr>
<tr><td>OnError event handler</td><td>Event-triggered failure email pipeline</td></tr>
<tr><td>@query result in the mail</td><td>Response variable in the body, or a file attachment</td></tr>
</table>
<pre><code>-- Database Mail
EXEC msdb.dbo.sp_send_dbmail
     @profile_name = 'ETL', @recipients = 'team@example.com',
     @subject = 'Batch finished', @body = 'Weekly load complete.';

-- Int3 Email transformer fields
To:      team@example.com, lead@example.com
Subject: {{o9.tenantname}} weekly batch completed
Body:    Finished at {{o9.currenttimestamp}} on {{o9.envname}}</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No operator object.</b> Recipients are parameter values on each tenant; they are not exported in packages.</li>
<li><b>Conditional mails need a Conditional step.</b> The tutorial shows no "send only if rows &gt; 0" setting on the Email transformer; put a Conditional transformer before it (see t03-14).</li>
<li><b>Alert on every pipeline is noise.</b> Set alerts on orchestrators and a few failure listeners, not on 400 pipelines.</li>
<li><b>A pipeline that never starts sends nothing.</b> A missed event window produces no failure, so no failure mail <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Email transformers are my Send Mail Tasks for start and summary mails, Trigger Alert Email is my Agent operator notification, and I keep recipients in o9userlv so each tenant mails the right people."</p>
<p class="muted">See also: t03-06, t03-14, t12-09, t30-07</p>`,
    tip: 'Mention both the AND-only tutorial rule and the Any option seen in a real project. It shows hands-on experience.'
  },

  't30-38': {
    s: 'In SSIS the .dtsx files were XML in Git or TFS, so every change had a commit, a diff and a build into an .ispac. In Int3 the pipelines live in the tenant database, not in files. Changes move as packages with a version number, or as workspace backups, while code that does live in files, such as shared Python libraries and EKG user exits, is kept in a Git repo and installed into the tenant. The model itself is versioned in the Config 2.0 Git project. So I keep code in Git, export packages for each release, and keep a change log.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The SSDT project (.dtproj, .dtsx, .params, .conmgr) sits in Git or TFS. Developers branch, commit and review diffs (painful, because .dtsx is verbose XML). A CI build makes the .ispac; a release pipeline deploys it with the deployment wizard or <code>catalog.deploy_project</code>. SSISDB keeps earlier project versions, so you can restore one.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Pipelines:</b> designed on the canvas and stored in the tenant. To track and promote them, use <b>Packages</b> (name, description, <b>version</b>, type Public or Organization) and workspace <b>Backup/Restore</b>.</li>
<li><b>Python code:</b> shared libraries such as <code>diref_lib</code> and the EKG <code>ekg_user_exits_lib</code> (functions <code>stagingQuery</code>, <code>joinQuery</code>, <code>preValidate</code>, <code>postValidate</code>) are edited and committed in a repo, then installed through Deployment → Python Environment → Repos.</li>
<li><b>Model:</b> Config 2.0 keeps solutions and config blocks as JSON in a Git project chosen in the Designer workspace.</li>
<li><b>EKG:</b> the Configurator spec is the source; pipelines are generated from it. Mark a hand-changed generated pipeline <b>Is High Code</b> so regeneration does not overwrite it.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>.dtsx in Git</td><td>Pipelines in the tenant; packages / backups as snapshots</td></tr>
<tr><td>.ispac build</td><td>Package with a version number</td></tr>
<tr><td>Script Task code in the package</td><td>Transformer code in the tenant; shared code in a Git repo</td></tr>
<tr><td>Deploy with the wizard</td><td>Package import: Create / Replace / Upsert</td></tr>
<tr><td>SSISDB project versions</td><td>Older package versions, workspace backups</td></tr>
</table>
<pre><code>-- SSIS release
git commit -m "LoadSales: add region filter" Packages/LoadSales.dtsx
msbuild SalesETL.dtproj  -&gt;  SalesETL.ispac  -&gt;  catalog.deploy_project

-- Int3 release
git commit -m "preValidate: keep USA regions" ekg_user_exits_lib/functions.py
Deployment &gt; Python Environment &gt; Repos &gt; Install
Packages &gt; Create "Sales_Batch" v1.4  -&gt;  target tenant: Import (Upsert) &gt; Resolve &gt; Publish</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No diff of pipelines.</b> The docs show no compare or merge between two pipeline versions <em class="uv">(not in the source docs, verify)</em>. A change log and small, frequent packages fill the gap.</li>
<li><b>Code pasted into a transformer is not in Git</b> unless you copy it there. Keep the master copy of long PySpark in the repo or a shared library.</li>
<li><b>Two people, one tenant.</b> Everyone edits the same live design; there are no personal branches for pipelines.</li>
<li><b>Packages leave things out.</b> Secrets, o9userlv values and libraries must be set up on the target separately.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Because there is no .dtsx to commit, I put everything that is code into Git, export a versioned package for every release, and keep a change log, so I can always say what changed and roll back."</p>
<p class="muted">See also: t07-09, t07-02, t07-05, t30-34</p>`,
    tip: 'Mention Is High Code if EKG comes up. It is the version-control trap specific to generated pipelines.'
  },

  't30-39': {
    s: 'In SSIS I debugged in Visual Studio: data viewers on a path, breakpoints on events, watch windows on variables, and running one task at a time. Int3 has no step-through debugger in the docs, so I debug by looking at data and logs. I preview files in the File Browser, check Delta tables in Data Explorer, print counts, schemas and sample rows to the Task Logs, and test changes in a copy of the pipeline or a single non-orchestrator pipeline. For GraphCube I run the IBPL in the Debugging workspace first.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>In SSDT you attach a <b>data viewer</b> (grid) to a data flow path and see each buffer, set <b>breakpoints</b> on OnPreExecute or OnPostExecute, inspect variables in the Watch window, right-click → Execute Task, and disable tasks you do not need. In production SSISDB offers data taps (<code>catalog.add_data_tap</code>) that write rows from a path to a file.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>File Browser</b> on a data lake node: File Preview up to 10 MB (Parquet, CSV, JSON, text); download one file at a time.</li>
<li><b>Data Explorer</b> (BDP 2.0): Data Preview and Table Info for Delta tables, for example <code>ekg_schema_&lt;tenant&gt;</code> IN/ODM/LSU tables.</li>
<li><b>Task Logs</b>: Python transformer output and your prints appear here; search "Traceback". The full generated code is in the File Manager <code>user_def</code> folder.</li>
<li><b>Debugging workspace</b>: Execute Query to test IBPL before it goes into an ExecuteQuery step or an IBPL Query node, and Cluster Job Details for Spark driver logs.</li>
<li><b>Test runs</b>: Copy a pipeline, Skip Pipeline, or Execute a non-orchestrator pipeline, which publishes only its own nodes.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Data viewer</td><td>File Preview, Data Explorer, sample rows in Task Logs</td></tr>
<tr><td>Breakpoint + Watch</td><td>Prints / logger lines in Task Logs</td></tr>
<tr><td>Execute Task</td><td>Execute a single pipeline or a copy</td></tr>
<tr><td>Disable task</td><td>Skip Pipeline</td></tr>
<tr><td>Data tap</td><td>Write a debug Delta table</td></tr>
<tr><td>Preview in OLE DB Source</td><td>Execute Query in the Debugging workspace</td></tr>
</table>
<pre><code>-- SSIS: check a staging table while paused at a breakpoint
SELECT TOP (20) * FROM stg.Sales WHERE Qty &lt; 0;

# Int3 PySpark: what you would see in a data viewer
print("rows in:", input_001.count())
input_001.printSchema()
input_001.filter("Qty &lt; 0").show(20, truncate=False)
# a data tap for later: keep bad rows in a debug table
(input_001.filter("Qty &lt; 0").limit(1000)
    .write.format("delta").mode("overwrite").saveAsTable("dbg_negative_qty"))</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No pause.</b> You cannot stop a running Spark job mid-step and look at the rows <em class="uv">(not in the source docs, verify)</em>; you add output and run again.</li>
<li><b>Every count() is a Spark job.</b> Lazy evaluation means debug counts and shows recompute the plan; remove them or cache before a long run.</li>
<li><b>Never collect big data.</b> <code>toPandas()</code> or <code>collect()</code> on millions of rows kills the driver.</li>
<li><b>Republish to test.</b> A code change only runs after publish; a forgotten publish looks like "my fix did nothing".</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Without a data viewer I debug by data: preview the node, query the Delta table in Data Explorer, log counts and a sample to the Task Logs, and test IBPL in Execute Query before it goes into a pipeline."</p>
<p class="muted">See also: t06-01, t06-02, t06-03, t08-04, t30-10</p>`,
    tip: 'Mention the user_def folder. It shows you know how to see the code that Int3 actually ran.'
  },

  't30-40': {
    s: 'The thinking carries over: filter early, read only the columns you need, avoid row-by-row work, cache small lookups, avoid blocking sorts, and measure before you tune. The knobs do not. There are no indexes or buffer settings. Instead you tune partitions, file sizes, broadcast joins, skew and the Spark param set, and you read Spark Logs and Cluster Job Details instead of an execution plan. Two more differences: Python transformers are not for heavy loads, and the GraphCube upload is often the slowest step, so net change matters more than Spark speed.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Typical tuning: push filters and joins into the source query so the SQL engine uses indexes, select only needed columns, prefer fast load with sensible batch and commit sizes, avoid blocking components (Sort, Aggregate) and OLE DB Command row by row, size Lookup caches, tune DefaultBufferMaxRows and DefaultBufferSize, and read actual execution plans and wait stats.</p>
<p><b>In Int3</b></p>
<p>Spark runs your code on a shared Kubernetes cluster. You tune through code and the <b>Spark param set</b>: executors, cores, memory, memoryOverheadFactor, dynamic allocation, AQE (coalescePartitions, skewJoin), <code>autoBroadcastJoinThreshold</code> (-1 disables) and <code>broadcastTimeout</code>. You diagnose with <b>Spark Logs</b> and <b>Cluster Job Details</b> (driver pod logs). Spark writes many files per output; <code>coalesce(1)</code> gives one file. Python (pandas) transformers are "not for heavy workloads". For GraphCube, raise Api_Request_Timeout_Seconds to 600 if uploads time out, and send only net change.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS skill</th><th>Int3 equivalent</th><th>Carries over?</th></tr>
<tr><td>Filter and select in the source</td><td>Filter and select early; pushdown in readers</td><td>Yes</td></tr>
<tr><td>Avoid OLE DB Command</td><td>Avoid Python UDFs and loops; use built-in functions</td><td>Yes</td></tr>
<tr><td>Lookup full cache</td><td>Broadcast join for small tables</td><td>Yes</td></tr>
<tr><td>Avoid Sort component</td><td>Avoid needless shuffles (orderBy, distinct)</td><td>Yes</td></tr>
<tr><td>Indexes, statistics</td><td>Partitioning, file sizes, AQE</td><td>No</td></tr>
<tr><td>Buffer size / rows</td><td>Executor memory, partition count</td><td>No</td></tr>
<tr><td>Execution plan</td><td>Spark Logs, Cluster Job Details, explain()</td><td>Partly</td></tr>
</table>
<pre><code>-- T-SQL: index-friendly join, only needed columns
SELECT s.Item, s.Qty, i.Category
FROM stg.Sales s JOIN dbo.Item i ON i.Item = s.Item
WHERE s.SaleDate &gt;= '2026-01-01';

# Int3 PySpark: same intent, Spark knobs
from pyspark.sql import functions as F
sales = (input_001.select("Item", "Qty", "SaleDate")
                  .filter(F.col("SaleDate") &gt;= "2026-01-01"))
items = input_002.select("Item", "Category")
output_001 = sales.join(F.broadcast(items), "Item")
output_001.explain()   # read the physical plan in the Task Logs</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Lazy evaluation.</b> Slow code is often a plan recomputed several times, not one slow statement; cache a DataFrame that is reused.</li>
<li><b>Skew, not missing indexes.</b> One hot key (one dealer, one item) makes one task run for an hour; AQE skewJoin or salting fixes it.</li>
<li><b>Small files.</b> Many tiny files from append runs slow every read; compact or overwrite.</li>
<li><b>The Spark UI.</b> The docs point to Spark Logs and Cluster Job Details rather than an interactive Spark UI <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"My SSIS instincts still apply: less data, set-based, cached lookups, no needless sorts. What changes is the toolkit: partitions, broadcast, skew and the Spark param set instead of indexes and buffers, and net change to protect the GraphCube."</p>
<p class="muted">See also: t04-12, t30-05, t30-26, t30-14, t09-10</p>`,
    tip: 'Give one concrete example of a skill that does not transfer, such as indexes. It sounds more credible than saying everything carries over.'
  },
});
