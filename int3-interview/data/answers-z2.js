window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* translator batch C: t30-21..30 */

  't30-21': {
    s: 'In SQL Server I had an instance, databases, schemas like dbo, and tables whose files the engine managed for me. In Int3 the o9 Data Lake store holds two kinds of things: plain folders of files that data nodes point at, such as IN/IN_SalesDomainMaster/, and Delta tables registered in a schema. A Spark SQL table created without a schema lands in the default schema. EKG puts all its tables in one schema per tenant, ekg_schema_ followed by the tenant name, with In_, ODM_ and LSU_ prefixes, and you browse them in Data Explorer. GraphCube is the planning model, not a SQL database.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>An instance hosts databases. Each database has schemas (dbo, stg, dw) and tables, addressed as <code>Database.Schema.Table</code>. The engine owns the .mdf and .ldf files; you never touch them. SSMS Object Explorer and <code>sys.tables</code> show what exists, and a staging database plus a warehouse database is a typical SSIS layout.</p>
<p><b>In Int3</b></p>
<p>Storage on the <b>o9 Data Lake</b> store comes in two forms:</p>
<ul>
<li><b>Folders of files.</b> A flat-file data node names a directory and file pattern under the store root, for example <code>IN/IN_SalesDomainMaster/</code> or <code>Curate/Curate_SalesDomainMaster/</code>, as CSV or Parquet. You inspect them in the File Browser (File Manager on the store).</li>
<li><b>Delta tables</b> in a schema. The tutorial's SparkSQL step runs <code>CREATE TABLE ... USING delta</code> with no schema, so the table lands in the <b>default schema</b>. The case study names its database <code>int3_schema_&lt;TenantID&gt;_GreenBasket</code>. EKG uses one schema per tenant, <code>ekg_schema_&lt;TenantName&gt;</code>, holding In_, ODM_ and LSU_ tables plus <code>batchdetails</code>, <code>batchdetailsnew</code> and the error tables. Generated code starts with <code>spark.sql('use ekg_schema_{{o9.tenantname}};')</code>.</li>
</ul>
<p>You browse tables in <b>Data Explorer</b> (it opens the BDP 2.0 workspace): expand the schema, then Data Preview or Table Info. Names show in lower case there (<code>in_regionmaster</code>).</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server</th><th>Int3</th></tr>
<tr><td>Instance</td><td>Tenant (its Data Lake store)</td></tr>
<tr><td>Staging database / schema</td><td>Delta schema (default, or <code>ekg_schema_&lt;tenant&gt;</code>)</td></tr>
<tr><td>Table</td><td>Delta table, or a folder of CSV/Parquet files behind a data node</td></tr>
<tr><td>Stg / dw schemas</td><td>Layer prefixes In_ / ODM_ / LSU_</td></tr>
<tr><td>Object Explorer, sys.tables</td><td>Data Explorer, File Browser</td></tr>
<tr><td>Warehouse / SSAS cube</td><td>GraphCube (loaded by file, queried with IBPL)</td></tr>
</table>
<pre><code>-- T-SQL
USE PlanningStage;
SELECT TOP 10 * FROM dbo.In_ItemMaster;

# Int3 PySpark transformer
spark.sql("USE ekg_schema_{{o9.tenantname}}")
spark.sql("SHOW TABLES").show()
items = spark.table("In_ItemMaster").limit(10)
raw = input_001          # a folder-based data node arrives as a DataFrame</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>A Delta table is files plus a log.</b> It is a folder of Parquet files and a <code>_delta_log</code>. Deleting files by hand breaks the table (see t08-10). No engine hides the files from you.</li>
<li><b>A file node is not a table.</b> It has no enforced schema, and in Append mode each run adds a new file to the folder (see t30-22).</li>
<li><b>No cross-database joins to GraphCube.</b> You cannot write SQL against the planning model. Data reaches it by file upload and leaves it through an IBPL Query node.</li>
<li><b>Parameterised names.</b> Schema names carry the tenant, so code uses <code>{{o9.tenantname}}</code> rather than a hard-coded database name.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I map the EKG schema to my staging database and the In, ODM and LSU prefixes to my stg and dw schemas. The difference is that a Delta table is files plus a transaction log, and GraphCube is not something I query with SQL."</p>
<p class="muted">See also: t08-03, t08-04, t09-13, t08-10</p>`,
    tip: 'Mention that Data Explorer shows table names in lower case. It is a small detail that shows you have actually browsed the EKG schema.'
  },

  't30-22': {
    s: 'In SSIS a reload was TRUNCATE in an Execute SQL Task, then the data flow. If I forgot the truncate, a primary key usually stopped the duplicate insert. In Int3 a PySpark output has a Mode: Append, which is the default and writes a new file every run, or Overwrite, which replaces the output. The first connection always defaults to Append, so you must edit it. Delta tables and file folders have no primary key, so a rerun in Append mode silently doubles the data. Use Overwrite, or a scoped delete or MERGE, for anything that is not a log.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The classic full load is an Execute SQL Task with <code>TRUNCATE TABLE stg.Item</code>, then a data flow into an OLE DB Destination. Incremental loads use plain INSERT, MERGE or a Lookup to skip existing keys. A rerun after a failure is mostly safe because the truncate runs again, and if it does not, a primary key or unique index fails the insert loudly.</p>
<p><b>In Int3</b></p>
<p>A PySpark transformer's output connection has a <b>Mode</b>:</p>
<ul>
<li><b>Append (default)</b>: every run generates a <b>new file</b> in the output data node.</li>
<li><b>Overwrite</b>: every run overwrites the output.</li>
</ul>
<p>The first time you connect a transformer to a node it is set to Append, and you have to edit the connection again to change it. The tutorial also notes that Overwrite is <b>not offered for the SparkSQL transformer</b>. Inside code you choose the mode yourself on the Delta write. In the generated EKG IN code of a manufacturing aftermarket planning project, the IN table is written with <code>mode('overwrite')</code> and the error table <code>IN_Error_Info</code> with <code>mode('append')</code> plus a <code>batch_id</code> column.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS / T-SQL</th><th>Int3 / Spark</th></tr>
<tr><td>TRUNCATE + INSERT</td><td>Mode Overwrite, or <code>mode("overwrite")</code></td></tr>
<tr><td>INSERT</td><td>Mode Append (default), or <code>mode("append")</code></td></tr>
<tr><td>DELETE WHERE slice + INSERT</td><td><code>replaceWhere</code> overwrite, or DELETE then append</td></tr>
<tr><td>PK violation stops a duplicate</td><td>Nothing stops it</td></tr>
</table>
<pre><code>-- T-SQL
TRUNCATE TABLE stg.Item;
INSERT INTO stg.Item SELECT * FROM src.Item;

# PySpark (Delta)
df.write.format("delta").mode("overwrite").saveAsTable("IN_ItemMaster")
err.write.format("delta").mode("append").saveAsTable("IN_Error_Info")

# overwrite one slice only
(df.write.format("delta").mode("overwrite")
   .option("replaceWhere", "load_week = '2026-12-28'")
   .saveAsTable("ODM_SalesHistory"))

-- Spark SQL: the tutorial pattern for a clean reload
DROP TABLE IF EXISTS ItemMaster;
CREATE TABLE ItemMaster (Item STRING, Quantity INT) USING delta;</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>The duplicate trap.</b> No primary key exists on a Delta table or a file folder. A rerun of an Append step, or two quick runs, quietly doubles every row, and the downstream node reads all files in the folder. Nothing fails.</li>
<li><b>The overwrite trap.</b> Overwrite replaces the whole table. If the run only carries one region or one week, the rest is gone. Scope it with <code>replaceWhere</code>, DELETE + append, or MERGE.</li>
<li><b>Schema on overwrite.</b> Delta rejects a write whose columns differ from the table unless you set <code>overwriteSchema</code> (or <code>mergeSchema</code> on append). A truncate never changed columns.</li>
<li><b>Append is right for history:</b> error tables, batch details, audit logs, always stamped with batch_id so a rerun can be cleaned up.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Append is the default in Int3 and there is no primary key to save me, so the first thing I check on any output is its mode. Layer tables are overwrite or scoped overwrite; only logs and error tables append, with a batch_id."</p>
<p class="muted">See also: t03-10, t08-08, t08-09, t16-10, t20-10</p>`,
    tip: 'Say both traps: Append doubles data on a rerun, and Overwrite wipes rows the run did not carry. Interviewers like to hear the second one.'
  },

  't30-23': {
    s: 'A #temp table in SQL Server is real data in tempdb, with statistics and indexes, visible for the whole session. A CTE is just a named subquery for one statement. In an Int3 PySpark transformer, createOrReplaceTempView gives a DataFrame a name so spark.sql can use it, but it stores nothing: it is a named plan, like a CTE. It also only lives for that one transformer run, because each Spark transformer is its own job. To materialise like a temp table you cache it, or write a staging Delta table or an output data node for the next step.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<ul>
<li><b>#temp table</b>: physically stored in tempdb, has statistics, can be indexed, and lives for the session or procedure. In SSIS, sharing one across tasks needs <code>RetainSameConnection = True</code> on the connection manager.</li>
<li><b>Table variable</b>: similar, with fewer statistics.</li>
<li><b>CTE</b>: a named subquery for one statement. It is inlined into the plan, not materialised, so referencing it twice can compute it twice.</li>
</ul>
<p><b>In Int3</b></p>
<p>Inside a PySpark transformer, <code>df.createOrReplaceTempView("name")</code> registers the DataFrame so <code>spark.sql()</code> can query it. Generated and hand-written code in real projects uses this heavily: build DataFrames, register views, then write the business logic in Spark SQL. A chain of DataFrame operations is the same idea in Python. Spark SQL also supports <code>WITH</code> CTEs.</p>
<p>Each Spark transformer runs as its own Airflow task and its own Spark job (job names start <code>int3-{tenantid}-{transformername}</code>), so a temp view dies when the transformer ends. To hand data to the next step, write it to the transformer's output data node or to a Delta table.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server</th><th>Spark in Int3</th></tr>
<tr><td>CTE</td><td>Temp view or DataFrame variable (lazy plan)</td></tr>
<tr><td>#temp (materialised)</td><td><code>.cache()</code> + an action, or a staging Delta table</td></tr>
<tr><td>Session scope</td><td>One transformer run</td></tr>
<tr><td>#temp shared across SSIS tasks</td><td>Output data node or Delta table between transformers</td></tr>
<tr><td>Index on #temp</td><td>None; partitioning, caching, broadcast</td></tr>
</table>
<pre><code>-- T-SQL
SELECT Item, SUM(Qty) AS Qty INTO #wk FROM stg.Sales GROUP BY Item;
SELECT w.*, i.Brand FROM #wk w JOIN dbo.Item i ON i.Item = w.Item;

# PySpark transformer
input_001.createOrReplaceTempView("sales")
wk = spark.sql("SELECT Item, SUM(Qty) AS Qty FROM sales GROUP BY Item").cache()
wk.count()                                  # action: materialises the cache
wk.createOrReplaceTempView("wk")
output_001 = spark.sql("""
  WITH it AS (SELECT Item, Brand FROM ODM_ItemMaster)
  SELECT w.*, it.Brand FROM wk w JOIN it ON it.Item = w.Item""")</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>A view is recomputed every time it is used.</b> Three queries over one view read the source three times unless you cache it. The generated EKG IN code caches its input before running several validations for this reason.</li>
<li><b>Recomputation can change values.</b> Non-deterministic columns such as <code>monotonically_increasing_id()</code> can differ between two evaluations of the same view (see t30-27). Cache before you rely on them.</li>
<li><b>No cross-step session.</b> There is no RetainSameConnection. Global temp views only live inside one Spark application, so they do not help between transformers either.</li>
<li><b>No statistics or indexes</b> on a view. Performance comes from partitions and joins (see t30-26).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"A temp view is my CTE, not my temp table. If I need temp-table behaviour I cache and trigger an action, and if the next transformer needs the data I write it to a node or a Delta table, because the Spark session ends with the transformer."</p>
<p class="muted">See also: t30-05, t14-08, t30-27</p>`,
    tip: 'Say "each Spark transformer is its own job, so views do not survive between steps". It answers the follow-up before it is asked.'
  },

  't30-24': {
    s: 'In SQL Server, reusable logic lived in stored procedures called from an Execute SQL Task. In o9 that splits three ways. Planning logic lives in GraphCube as IBPL procedures and plugins, and Int3 calls them from an ExecuteQuery transformer, for example exec procedure with a version parameter after the load. Data lake logic cannot live in Delta, so shared code goes into Python libraries installed from Git repos into the Python environment, such as diref_lib for the EKG validators. Project-specific changes go into user exits: stagingQuery, joinQuery, preValidate and postValidate functions in the user exit library, which return None to keep the default.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Stored procedures hold set-based T-SQL on the server. SSIS calls them with an Execute SQL Task, passes parameters, and reads OUTPUT parameters or a result set into variables. Shared code across packages is awkward: you copy Script Tasks or build custom components. Packaged ERPs often expose "hook" procedures, an empty custom procedure the vendor code calls so you can add logic without changing the product.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>GraphCube procedures and plugins.</b> An <b>ExecuteQuery</b> transformer runs IBPL: <code>save</code>, sync external, exec plugin and LS procedures. It has an Asynchronous option and an optional Response Variable. The case study adds a step after the load to run a variance procedure that already exists on the tenant. The solution decks show PMM pipelines whose whole job is running IBPL procedures and action buttons. The procedure body lives in the tenant configuration, not in Int3.</li>
<li><b>Shared Python libraries.</b> Delta has no stored procedures. Reusable Spark code is a Python package added under Deployment → Python Environment → <b>REPOS</b>. EKG needs <code>diref_lib</code>; generated IN code imports its validators (<code>validate_mandatory_columns</code>, <code>validate_column_datatypes</code>, <code>validate_master_data_check</code>, ...).</li>
<li><b>User exits.</b> Hooks in the generated code that call <code>ekg_user_exits_lib/functions.py</code>: <code>stagingQuery</code> → <code>custom_staging_query</code>, <code>joinQuery</code> → <code>custom_join_query</code>, <code>preValidate</code> → <code>prevalidate_dataframe</code>, <code>postValidate</code> → <code>postvalidate_dataframe</code>. Returning <code>None</code> keeps the default.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server / SSIS</th><th>o9 / Int3</th></tr>
<tr><td>Stored procedure on the warehouse</td><td>IBPL procedure or plugin in GraphCube</td></tr>
<tr><td>Execute SQL Task</td><td>ExecuteQuery transformer</td></tr>
<tr><td>OUTPUT parameter</td><td>Response Variable</td></tr>
<tr><td>Shared utility procs / CLR</td><td>Python library from a repo (<code>diref_lib</code>)</td></tr>
<tr><td>Vendor hook procedure</td><td>User exit function</td></tr>
</table>
<pre><code>-- T-SQL, called from an Execute SQL Task
EXEC dbo.usp_CalcVariance @Version = 'CurrentWorkingView';

-- Int3 ExecuteQuery transformer (IBPL)
exec procedure CalcVariance {"VersionName" : "CurrentWorkingView", "Region" : "{{Batch.region_list}}"};

# ekg_user_exits_lib/functions.py
def prevalidate_dataframe(spark, target_table_dataframe, target_table_name, fields):
    if target_table_name == "In_RegionMaster":
        return target_table_dataframe.filter(col("Planning_Region") == "USA")
    return None          # None = keep the default behaviour</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>IBPL is not T-SQL.</b> Procedures work on measures at a grain in the planning model, not on table rows. You cannot SELECT from a Delta table inside one.</li>
<li><b>Code is not in the pipeline.</b> Procedure bodies sit in the tenant configuration and libraries in Git repos. A library change reaches pipelines through the Python environment, not through Publish.</li>
<li><b>Do not edit generated code</b> for project logic. Use a user exit, or mark a customised pipeline "Is High Code" so regeneration does not overwrite it.</li>
<li><b>No transaction around the call.</b> A procedure that fails halfway does not roll back an earlier upload (see t30-25).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Stored procedures became three things: IBPL procedures I call from ExecuteQuery, a shared Python library for data lake logic, and user exits for project-specific rules, so the generated code stays clean."</p>
<p class="muted">See also: t13-05, t11-05, t11-06, t04-13, t23-11</p>`,
    tip: 'Make clear that you own the orchestration and parameters of a procedure call, and the model team owns its logic.'
  },

  't30-25': {
    s: 'In SQL Server I wrapped a load in BEGIN TRAN and COMMIT, and SSIS could even enlist several tasks in one distributed transaction. Int3 has nothing like that. A single Delta write is atomic for that one table, but each transformer is a separate task, so if step five fails, steps one to four stay written and the GraphCube upload is a separate system again. Rerun restarts from the failed step. So I design every step to be safe to repeat: overwrite the scope I own, delete by batch_id before appending, MERGE on keys, validate before uploading, and in the batch take a full tenant backup first as the real rollback.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><code>BEGIN TRAN ... COMMIT</code>, <code>ROLLBACK</code> in a CATCH block, <code>SET XACT_ABORT ON</code>. In SSIS, <code>TransactionOption = Required</code> on a container enlists its tasks in one MSDTC transaction, so a failing data flow undoes the earlier Execute SQL Tasks. Checkpoints let a package restart at the failed task.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>One table, one commit.</b> A Delta write either fully commits a new table version or does not; readers never see half a write. That is a Delta Lake property, per table.</li>
<li><b>No multi-step transaction.</b> Each transformer is its own Airflow task and Spark job. A failure leaves earlier outputs written. The GraphCube upload (O9UploadDsvOperator) and ExecuteQuery procedures act on the tenant, outside the data lake.</li>
<li><b>Recovery = rerun.</b> Monitor Logs lets you rerun from the last failed step, and Kill Execution puts a stuck run into a failed state first. The failed task runs again, so it must be safe to repeat.</li>
<li><b>Tenant-level safety.</b> The case study batch sets the tenant inactive, takes a Full Tenant Backup, loads, then sets it active again. The backup is the only true rollback of tenant data.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server / SSIS</th><th>Int3 design</th></tr>
<tr><td>BEGIN TRAN around the load</td><td>Idempotent steps, each one atomic per table</td></tr>
<tr><td>ROLLBACK</td><td>Rerun the failed step; restore a backup only if needed</td></tr>
<tr><td>MSDTC across tasks</td><td>Not available</td></tr>
<tr><td>Checkpoint restart</td><td>Rerun from last failed step</td></tr>
<tr><td>Constraint stops bad data</td><td>Validate, and gate the upload with a conditional transformer</td></tr>
</table>
<pre><code>-- T-SQL
BEGIN TRAN;
  DELETE FROM dw.Sales WHERE LoadWeek = @Week;
  INSERT INTO dw.Sales SELECT ... FROM stg.Sales;
COMMIT;

# PySpark: rerun-safe without a transaction
batch = "{{batch.batch_id}}"
spark.sql(f"DELETE FROM IN_Error_Info WHERE batch_id = '{batch}'")
(err.withColumn("batch_id", lit(batch))
    .write.format("delta").mode("append").saveAsTable("IN_Error_Info"))

# or MERGE on business keys: running it twice gives the same table
from delta.tables import DeltaTable
(DeltaTable.forName(spark, "ODM_SalesHistory").alias("t")
   .merge(stg.alias("s"), "t.Item = s.Item AND t.Week = s.Week")
   .whenMatchedUpdateAll().whenNotMatchedInsertAll().execute())</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Nothing undoes the upload.</b> Once facts reach GraphCube, an earlier Delta step cannot roll them back. Validate and reconcile <i>before</i> the upload step.</li>
<li><b>Order matters</b>: dimensions before facts, and procedures only after a successful load. Event triggers and conditional transformers replace transaction boundaries.</li>
<li><b>Delta time travel</b> (<code>RESTORE TABLE ... TO VERSION AS OF</code>) is standard Delta Lake and can repair one table. Whether history retention and RESTORE are available on your tenant is <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Concurrent writers</b> to one table can conflict. Keep one writer per table per batch (see t16-13).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Without transactions I make each step idempotent: scoped overwrite, delete by batch_id then append, or MERGE. I validate before the GraphCube upload, and the full tenant backup at the start of the batch is my rollback."</p>
<p class="muted">See also: t16-10, t16-13, t16-22, t06-05, t30-22</p>`,
    tip: 'Do not claim a Delta write spans tables. Say "atomic per table, not per pipeline", then explain your idempotency pattern.'
  },

  't30-26': {
    s: 'SQL Server performance is indexes, statistics and reading the execution plan. Spark has no indexes. Speed comes from reading less data, through partitioned Delta tables and filters on the partition column; from sensible file sizes, so not thousands of tiny files and not coalesce to one file unless you need it; from caching DataFrames you reuse; from broadcasting small lookup tables; and from executor sizing. In Int3 those Spark settings, including the broadcast threshold and adaptive query execution, go in the Spark ParamSet. The query plan is df.explain, and for runtime detail you use Spark Logs, Cluster Job Details and the driver pod logs.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>You add clustered and nonclustered indexes, keep statistics fresh, read the actual execution plan in SSMS (seeks, scans, key lookups, spills) and tune SSIS buffers (<code>DefaultBufferMaxRows</code>, <code>DefaultBufferSize</code>). The optimizer picks join types from statistics.</p>
<p><b>In Int3</b></p>
<p>Spark reads files in parallel, so tuning is about how much data is read, how it is spread and how much is shuffled:</p>
<ul>
<li><b>Partitions.</b> Writing a Delta table with <code>partitionBy("Week")</code> lets a filter on Week skip whole folders. That is the nearest thing to a clustered index.</li>
<li><b>File sizes.</b> Many tiny files slow every read. <code>repartition(n)</code> or <code>coalesce(n)</code> before the write controls file count. The tutorial uses <code>coalesce(1)</code> only when one output file is needed.</li>
<li><b>Caching.</b> <code>.cache()</code> a DataFrame that several steps reuse, as generated EKG code does before its validations.</li>
<li><b>Broadcast.</b> Send a small table to every executor instead of shuffling both sides.</li>
<li><b>Spark config.</b> The FAQ lists Spark ParamSet settings: executor memory and cores, dynamic allocation min/max executors, AQE (enabled, coalescePartitions, skewJoin), <code>autoBroadcastJoinThreshold</code> (-1 disables) and <code>broadcastTimeout</code>.</li>
<li><b>Seeing the run.</b> Task Logs, Spark Logs (driver and executor), Debugging → Cluster Job Details → driver pod logs, and a RUNSPARKPROFILER tab on the transformer. Direct access to the Spark web UI is <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server</th><th>Spark in Int3</th></tr>
<tr><td>Clustered index on date</td><td><code>partitionBy</code> on a low-cardinality column</td></tr>
<tr><td>Index seek</td><td>Partition pruning and filter pushdown</td></tr>
<tr><td>Small lookup joined with a hash join</td><td><code>broadcast()</code> join</td></tr>
<tr><td>Estimated plan</td><td><code>df.explain(True)</code> / <code>EXPLAIN</code></td></tr>
<tr><td>Buffer tuning</td><td>Executor memory, cores, partitions (Spark ParamSet)</td></tr>
<tr><td>Fragmented index</td><td>Small files</td></tr>
</table>
<pre><code>-- T-SQL
CREATE CLUSTERED INDEX ix_sales_week ON dw.Sales(Week);

# PySpark
from pyspark.sql.functions import broadcast
(sales.repartition("Week")
      .write.format("delta").mode("overwrite")
      .partitionBy("Week").saveAsTable("ODM_SalesHistory"))

wk = spark.table("ODM_SalesHistory").filter("Week = '2026-W52'")   # prunes folders
out = wk.join(broadcast(items), "Item", "left")
out.explain(True)                                                 # read the plan</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No seeks.</b> A filter on a non-partition column still scans every file in the table (Parquet statistics can skip some row groups).</li>
<li><b>Over-partitioning hurts.</b> Partitioning by a high-cardinality key such as Item creates tiny files. Choose a date or region.</li>
<li><b>coalesce(1) serialises the write</b> onto one task. Fine for a small export, bad for a large layer table.</li>
<li><b>Skew</b>, one key holding most rows, has no SQL Server equivalent worth mentioning. AQE skewJoin or salting fixes it (see t14-14). Delta <code>OPTIMIZE</code> / <code>ZORDER</code> availability on your tenant is <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"In Spark I stop thinking about indexes and think about bytes read and bytes shuffled: partition pruning, file sizes, caching, broadcast joins and executor sizing in the Spark ParamSet, then I confirm with explain and the Spark logs."</p>
<p class="muted">See also: t14-07, t14-14, t30-05, t30-14, t15-09</p>`,
    tip: 'Name a concrete fix with a number, for example broadcasting a 50 MB item master or cutting 4,000 small files to 40. Specifics beat lists.'
  },

  't30-27': {
    s: 'IDENTITY in SQL Server gives a stable, increasing surrogate key managed by the engine. Spark has two common replacements. monotonically_increasing_id is unique and increasing but not consecutive, because the partition number is in the high bits, and it can change if the DataFrame is recomputed, so you cache after adding it. row_number over a window is consecutive, but with no partitionBy it pulls everything into one partition. EKG uses either one for record_id, the row number that links a row to its errors inside one batch. It is not a durable key, so never join across runs on it.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><code>IDENTITY(1,1)</code> assigns a key at insert time. It survives forever, can have gaps after rollbacks or restarts, and dimension tables use it as the surrogate key that fact tables reference. <code>SEQUENCE</code> and <code>ROW_NUMBER() OVER (ORDER BY ...)</code> number rows on the fly.</p>
<p><b>In Int3</b></p>
<p>Delta tables written from PySpark have no engine-assigned identity in the sources. Two functions are used instead, and both appear in EKG-generated IN validation code for the <code>record_id</code> column:</p>
<ul>
<li>The R2025.08 tutorial code: <code>selectExpr('row_number() over (order by 1) as record_id', '1 as is_valid', '*')</code>.</li>
<li>Generated code in a manufacturing aftermarket planning project: <code>withColumn("record_id", monotonically_increasing_id())</code>, then <code>.cache()</code> before the checks run.</li>
</ul>
<p><code>record_id</code> ties a row to its entries in the error table within one batch. The DP solution deck also warns that a SEQ_ID resets if the Delta Lake is re-instantiated, so keys built in the lake are not permanent.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server</th><th>Spark</th></tr>
<tr><td>IDENTITY: stable, engine-managed</td><td>No equivalent assumed; derive keys yourself</td></tr>
<tr><td>Small gaps</td><td><code>monotonically_increasing_id</code>: huge gaps between partitions</td></tr>
<tr><td>ROW_NUMBER() OVER (ORDER BY x)</td><td><code>row_number().over(Window.orderBy(x))</code>: single partition</td></tr>
<tr><td>ROW_NUMBER() OVER (PARTITION BY k ORDER BY x)</td><td>Same, parallel by k (dedupe pattern)</td></tr>
</table>
<pre><code>-- T-SQL
CREATE TABLE stg.Item (RecordId INT IDENTITY(1,1), Item VARCHAR(50));
SELECT ROW_NUMBER() OVER (ORDER BY Item) AS rn, Item FROM stg.Item;

# PySpark
from pyspark.sql import Window
from pyspark.sql.functions import monotonically_increasing_id, row_number, lit

a = input_001.withColumn("record_id", monotonically_increasing_id()).cache()
# values look like 0, 1, 2, 8589934592, 8589934593 ... (partition id in high bits)

b = input_001.withColumn("record_id", row_number().over(Window.orderBy("Item")))
# 1, 2, 3 ... but all rows go through one partition

c = input_001.withColumn("rn", row_number().over(
        Window.partitionBy("Item").orderBy(input_001.LoadTs.desc())))   # parallel</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Not stable across runs.</b> The same row gets a different id next batch. Never store it as a foreign key or join history on it; use business keys. GraphCube identifies members by their names, not surrogate ids.</li>
<li><b>Not stable within a run unless cached.</b> If Spark recomputes the DataFrame, <code>monotonically_increasing_id</code> can assign new values, so error rows may no longer match. That is why generated code caches straight after adding it.</li>
<li><b>row_number without partitionBy</b> pulls every row onto one executor and Spark logs a warning. Fine for small IN files, slow for large facts.</li>
<li>Delta Lake has <code>GENERATED ALWAYS AS IDENTITY</code> columns in newer versions; whether your tenant's Delta version supports them is <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"record_id is a row number for one batch, not an IDENTITY key. I cache after monotonically_increasing_id, I use row_number with partitionBy for dedupe, and I join across runs only on business keys."</p>
<p class="muted">See also: t11-01, t14-02, t30-42, t30-23</p>`,
    tip: 'Quote the big jump in monotonically_increasing_id values. It proves you have looked at real output, not just the docs.'
  },

  't30-28': {
    s: 'Three things catch SQL Server people. Strings: SQL Server usually compares case-insensitively and ignores trailing spaces, Spark compares exactly, so ABC and abc with a trailing space never match. Casts: CAST of a bad string to int fails in SQL Server, but in Spark 3 with ANSI mode off it quietly returns NULL, so bad data disappears. Dates and nulls: Spark date patterns are Java style, datediff takes end then start, integer division returns a decimal, and concat returns NULL if any input is NULL. EKG-generated code helps by reading everything as string and running an explicit data type check, so bad values become error rows.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Most databases use a case-insensitive collation such as <code>SQL_Latin1_General_CP1_CI_AS</code>, and <code>=</code> ignores trailing spaces. A bad conversion fails the statement (TRY_CAST returns NULL). <code>7/2</code> is <code>3</code>. <code>CONCAT</code> treats NULL as empty, while <code>+</code> returns NULL. Dates use CONVERT style numbers and <code>DATEDIFF(day, start, end)</code>. SSIS data flows add their own strict types (DT_WSTR, DT_I4) and fail on truncation.</p>
<p><b>In Int3</b></p>
<p>PySpark and Spark SQL transformers follow Spark SQL rules. In EKG-generated IN code, input columns are first converted to string (<code>convert_non_string_cols_to_string</code>). Then <code>validate_column_datatypes</code> checks each field against the Data Type in the fields list, which also carries a <code>dateTimeFormat</code>. Bad values become error rows with a reason instead of silent NULLs. Hand-written code needs the same discipline.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>Behaviour</th><th>T-SQL (typical)</th><th>Spark SQL 3.x default</th></tr>
<tr><td><code>'ABC' = 'abc '</code></td><td>true (CI, trailing spaces ignored)</td><td>false</td></tr>
<tr><td><code>CAST('x1' AS INT)</code></td><td>error</td><td>NULL (ANSI off)</td></tr>
<tr><td><code>7/2</code></td><td>3</td><td>3.5 (use <code>7 div 2</code>)</td></tr>
<tr><td><code>CONCAT('a', NULL)</code></td><td>'a'</td><td>NULL (<code>concat_ws</code> skips NULLs)</td></tr>
<tr><td>Days between</td><td>DATEDIFF(day, s, e)</td><td><code>datediff(e, s)</code></td></tr>
<tr><td>Null-safe equal</td><td>IS NOT DISTINCT FROM (2022)</td><td><code>&lt;=&gt;</code> / <code>eqNullSafe</code></td></tr>
<tr><td>Empty CSV field</td><td>'' via BULK INSERT</td><td>read as NULL by default</td></tr>
</table>
<pre><code>-- T-SQL
SELECT * FROM stg.Sales s JOIN dbo.Item i ON s.Item = i.Item;   -- matches 'abc ' to 'ABC'
SELECT CONVERT(date, '28/12/2026', 103);

# PySpark: make it explicit
from pyspark.sql.functions import upper, trim, col, to_date, expr
s = sales.withColumn("ItemKey", upper(trim(col("Item"))))
i = items.withColumn("ItemKey", upper(trim(col("Item"))))
j = s.join(i, "ItemKey")

d = s.withColumn("OrderDate", to_date(col("OrderDateTxt"), "dd/MM/yyyy"))  # MM = month, mm = minute
bad = d.filter(col("OrderDateTxt").isNotNull() &amp; col("OrderDate").isNull())  # silent cast failures

q = s.withColumn("QtyNum", expr("try_cast(Qty AS INT)"))   # Spark 3.2+</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Silent NULLs are the big one.</b> A wrong date pattern or a comma in a number turns a whole column into NULL with no error. Always count rows where the source is not null and the cast is null.</li>
<li><b>ANSI mode changes the rules.</b> With <code>spark.sql.ansi.enabled = true</code> (the default from Spark 4) bad casts and overflows raise errors. Know which mode your environment uses.</li>
<li><b>NOT IN with a NULL</b> in the subquery returns no rows in both engines. Use <code>NOT EXISTS</code> or a left anti join.</li>
<li><b>Time zones.</b> Timestamps follow the Spark session time zone, Int3 schedules run in UTC, and Snowflake session settings matter on read (see t15-03).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I trim and upper-case keys before joins, I never trust a cast without counting the NULLs it created, and I remember that Spark's datediff and division behave differently from T-SQL. EKG helps by validating data types into error rows."</p>
<p class="muted">See also: t30-12, t30-47, t15-03, t11-13</p>`,
    tip: 'Lead with the silent NULL on a failed cast. It is the difference most likely to have caused a real production bug.'
  },

  't30-29': {
    s: 'In SQL Server the engine enforces constraints: a PK, FK or NOT NULL violation fails the whole insert. Delta tables in the lake do not enforce primary or foreign keys, so EKG moves those rules into the fields list. IsKey plus the table Duplicate Data Handling option plays the primary key. Mandatory plays NOT NULL. Input Master Data Check against Delta tables, or LS Dim Check against tenant dimensions, plays the foreign key, combined as OR when both are set. Data Type, Lookup List and Data Validation play CHECK constraints. The big difference: failing rows are flagged and written to the error table while the good rows carry on, which is closer to an SSIS error output.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><code>PRIMARY KEY</code>, <code>FOREIGN KEY</code>, <code>NOT NULL</code>, <code>UNIQUE</code> and <code>CHECK</code> are enforced by the engine. One bad row fails the statement, or the batch with fast load. In SSIS you redirect bad rows with the destination's error output, or pre-check with Lookups (FK) and Conditional Splits (NOT NULL).</p>
<p><b>In Int3</b></p>
<p>In the EKG Configurator, <b>Model Explorer → Fields Included</b> shows per field: Data Type, <b>IsKey</b>, Position, Lookup List, <b>Mandatory</b>, Data Validation, <b>Input Master Data Check</b> and <b>LS Dim Check</b>. Each table has <b>Duplicate Data Handling</b> (IN and ODM only, based on the IsKey columns): Ignore, Ignore with Warning, Reject All Duplicates Except 1, Reject All Duplicates. LSU tables can have a <b>Hierarchy Check</b>, soft by default or hard via <code>EKG_LSU_HierarchyCheckType</code>. These settings are embedded as a <code>fields</code> list in the generated IN code and checked by the <code>diref_lib</code> validators. Failing rows get an error reason and field, go to the error table, and are copied to SFTP under <code>ERROR/&lt;yyyyMMdd&gt;/&lt;batch_id&gt;/&lt;entity&gt;/</code>.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server constraint</th><th>EKG rule</th></tr>
<tr><td>PRIMARY KEY / UNIQUE</td><td>IsKey + Duplicate Data Handling</td></tr>
<tr><td>NOT NULL</td><td>Mandatory</td></tr>
<tr><td>FOREIGN KEY</td><td>Input Master Data Check <code>In_ItemMaster.Item</code>, or LS Dim Check <code>[Item].[Item]</code> (OR if both)</td></tr>
<tr><td>CHECK / data type</td><td>Data Type, Lookup List, Data Validation</td></tr>
<tr><td>Statement fails</td><td>Row flagged, written to error table, rest continues</td></tr>
</table>
<pre><code>-- T-SQL
CREATE TABLE dbo.SalesOrder (
  OrderId INT NOT NULL PRIMARY KEY,
  Item    VARCHAR(50) NOT NULL REFERENCES dbo.Item(Item),
  Qty     INT CHECK (Qty &gt;= 0));

# EKG generated code (shape): rules travel as metadata
fields = [{'name': 'Item', 'isKey': True, 'mandatory': True, 'datatype': 'String',
           'masterDataCheckColumnName': 'In_ItemMaster.Item', ...}]

# the FK idea in plain PySpark
items  = spark.table("In_ItemMaster").select("Item").distinct()
good   = orders.join(items, "Item", "left_semi")
orphan = orders.join(items, "Item", "left_anti")   # -&gt; error rows</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Rules run only in the pipeline.</b> Anyone writing straight to the Delta table bypasses them. Delta can enforce NOT NULL and CHECK constraints at table level, but EKG relies on the validators.</li>
<li><b>"Reject All Duplicates Except 1" does not say which one survives</b> unless the order is deterministic (see t11-14).</li>
<li><b>Input Master Data Check only sees Delta tables.</b> Members created directly in the tenant are ignored; use LS Dim Check for those.</li>
<li><b>A soft hierarchy check still loads the row</b> and only reports it, which no SQL constraint does.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"In the lake nothing enforces keys, so EKG turns my constraints into field metadata: IsKey and duplicate handling for the PK, Mandatory for NOT NULL, master data checks for the FK. Bad rows go to the error table with a reason instead of failing the load."</p>
<p class="muted">See also: t11-01, t11-02, t10-05, t11-14, t30-16</p>`,
    tip: 'Say "row-level rejection, not statement failure". That one phrase captures the whole mindset change.'
  },

  't30-30': {
    s: 'In SQL Server I moved data with linked servers and OPENQUERY for live queries, BCP to export and import files, BULK INSERT from a file, and the SSIS FTP task. Int3 never queries another system live: data is always landed first. A Data Connector between two pipelines does the moving, Pull from a customer system into the data lake and Push from the lake into GraphCube or back out. At runtime the data transfer operator copies files with rclone and the upload operator loads GraphCube. For Snowflake, a PySpark transformer can read with the Spark Snowflake connector and a pushed-down query, and EKG has a Snowflake data store setting in newer releases.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<ul>
<li><b>Linked server</b>: <code>SELECT ... FROM OPENQUERY(SRC, '...')</code> or four-part names, a live query against another server.</li>
<li><b>BCP</b>: command-line bulk export (<code>queryout</code>) and import of files.</li>
<li><b>BULK INSERT / OPENROWSET(BULK)</b>: load a file straight into a table.</li>
<li><b>SSIS FTP Task</b> to fetch files, then a Flat File Source.</li>
</ul>
<p><b>In Int3</b></p>
<ul>
<li><b>Data Connector</b> (Connection Mode): drag a node of one pipeline onto a node of another and choose <b>Pull</b> (customer system → data lake) or <b>Push</b> (data lake → GraphCube, or GraphCube → data lake for a download).</li>
<li><b>Runtime operators</b>: <code>O9DataTransferOperator</code> moves files between stores (rclone), with polling for a missing file (10 s interval, 3600 s timeout, "Retry on Failure"). <code>O9UploadDsvOperator</code> loads files into GraphCube and <code>O9DownloadDsvOperator</code> brings an IBPL Query result back to the lake.</li>
<li><b>Snowflake</b>: EKG R2025.08 deployment settings list a Snowflake Datastore Name, and Raw-IN mappings show Snowflake as a file source type. The site's t15-01 covers both routes: a Snowflake data store with nodes, or a PySpark transformer with the Spark Snowflake connector. The native Snowflake store screens are <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server / SSIS</th><th>Int3</th></tr>
<tr><td>Linked server, OPENQUERY</td><td>Spark Snowflake connector with a <code>query</code> option, landed in the lake</td></tr>
<tr><td>FTP Task</td><td>SFTP store + Pull connector (DataTransfer)</td></tr>
<tr><td>BULK INSERT from file</td><td>File node read as a DataFrame, or Push to GraphCube (UploadDsv)</td></tr>
<tr><td>BCP queryout</td><td>GraphCube IBPL Query node + Push to the lake (DownloadDsv)</td></tr>
<tr><td>Password in a linked server login</td><td>Sensitive parameter or key pair (t15-02)</td></tr>
</table>
<pre><code>-- T-SQL
INSERT INTO stg.Sales
SELECT * FROM OPENQUERY(SNOW, 'SELECT ITEM, WEEK, QTY FROM SALES_V WHERE WEEK &gt;= ''2026-W40''');

# PySpark transformer in Int3
opts = {
  "sfURL": "{{SrcDB.account_url}}", "sfUser": "{{SrcDB.user}}",
  "sfDatabase": "{{SrcDB.database}}", "sfSchema": "{{SrcDB.schema}}",
  "sfWarehouse": "{{SrcDB.warehouse}}", "sfRole": "{{SrcDB.role}}",
  # plus key-pair auth options, from sensitive parameters
}
df = (spark.read.format("net.snowflake.spark.snowflake").options(**opts)
        .option("query", "SELECT ITEM, WEEK, QTY FROM SALES_V WHERE WEEK &gt;= '2026-W40'")
        .load())
df.write.mode("overwrite").parquet("{{o9.dlbasepath}}/IN/Sales/")   # land first</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No federated query.</b> Spark runs only on the Data Lake store, so you always land data before joining it. You cannot join GraphCube to Snowflake live.</li>
<li><b>Connectors move files, not columns.</b> Column mapping happens in data nodes and transformers. The GraphCube upload expects GraphCube column names and dimensions before facts.</li>
<li><b>A missing file waits.</b> The transfer polls and shows deferred for up to an hour by default before it fails, where an FTP Task failed at once.</li>
<li><b>Path variable.</b> The exact data lake path syntax for a direct write (here <code>{{o9.dlbasepath}}</code>) is <em class="uv">(not in the source docs, verify)</em>; writing to the transformer's output node is the safer route.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"There are no linked servers in Int3: everything lands in the data lake first. Pull connectors bring files in, Push connectors load or download GraphCube, and Snowflake is read with the Spark connector using a pushed-down query, with credentials held as sensitive parameters."</p>
<p class="muted">See also: t15-01, t15-02, t15-04, t30-02, t30-11</p>`,
    tip: 'Say "land first, then transform". It is the one-line answer to every live-query habit an SQL Server developer brings.'
  },
});
