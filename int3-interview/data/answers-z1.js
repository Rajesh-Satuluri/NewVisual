window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* translator batch B: t30-11..20 */

  't30-11': {
    s: 'In SSIS the OLE DB Source runs my SQL command on the source server and streams the rows into the data flow. In Int3 the read depends on where the data sits. A file that a Pull connector landed in the Data Lake arrives in a PySpark transformer as input_001, already a DataFrame, with no read code at all. A Delta table in the lake is read with spark.sql inside the transformer. GraphCube data comes out through an IBPL Query data node pushed to the lake. An external database such as Snowflake is either a data store or a PySpark read with the Spark Snowflake connector, where I put the filter inside the query so it runs at the source, just like a good SQL command.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>An OLE DB Source with data access mode <b>SQL command</b> (or SQL command from variable) sends your SELECT to the source server. Parameters are <code>?</code> placeholders mapped to variables, so filters run at the source and only the needed columns cross the network. SSIS reads the column metadata from the query at design time.</p>
<p><b>In Int3</b></p>
<p>There is no single "source component". It depends on where the data is:</p>
<ul>
<li><b>Files in the Data Lake</b>: a data node (CSV, Parquet) connected into a PySpark transformer arrives as <code>input_001</code>, <code>input_002</code>, ... You write no read code. Files from SFTP or ADLS get there first through a Pull connector (O9DataTransferOperator).</li>
<li><b>Delta tables in the lake</b> (IN, ODM, LSU): <code>spark.sql("select ...")</code> inside a PySpark transformer, as the tutorial's Condition_False step does, or a SparkSQL transformer.</li>
<li><b>GraphCube</b>: a GraphCubeDataNode of type IBPL Query, pushed to a Data Lake node (O9DownloadDsvOperator).</li>
<li><b>Snowflake</b>: the EKG Deployment settings (R2025.08) have a Snowflake Datastore Name, and Snowflake shows up as a RAW-IN file source type. The PySpark route with the Spark Snowflake connector is the pattern on this site (t15-01). Whether that connector is installed on the o9 Spark cluster <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p>Param set values can be substituted into transformer code with <code>{{Alias.Param}}</code>, which takes the place of SSIS <code>?</code> parameters.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>OLE DB Source on a table</td><td>Input data node → <code>input_001</code></td></tr>
<tr><td>SQL command on a staging table</td><td><code>spark.sql()</code> on a Delta table</td></tr>
<tr><td>SQL command from variable</td><td>Query text with <code>{{Alias.Param}}</code></td></tr>
<tr><td>OLE DB Source on another server</td><td>Pull connector, or a connector read in PySpark</td></tr>
<tr><td>SSAS / MDX source</td><td>IBPL Query data node</td></tr>
</table>
<pre><code>-- T-SQL (OLE DB Source, SQL command)
SELECT OrderId, Item, Qty FROM stg.Orders WHERE OrderDate &gt;= ?;

# Int3 PySpark transformer
from pyspark.sql import functions as F
orders = input_001.select("OrderId", "Item", "Qty", "OrderDate") \\
                  .filter(F.col("OrderDate") &gt;= "{{Load.FromDate}}")
items = spark.sql("select Item, ItemClass from odm_itemmaster")   # Delta table
output_001 = orders.join(items, "Item", "left")

# Snowflake read: the filter runs inside Snowflake
sf = {"sfURL": "{{SF.Url}}", "sfUser": "{{SF.User}}", "sfPassword": "{{SF.Password}}",
      "sfDatabase": "{{SF.Db}}", "sfSchema": "{{SF.Schema}}", "sfWarehouse": "{{SF.Wh}}"}
df = (spark.read.format("net.snowflake.spark.snowflake").options(**sf)
      .option("query", "select Item, Qty from ORDERS where LOAD_DT &gt;= '{{Load.FromDate}}'")
      .load())</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No metadata at design time.</b> The schema is read at run time. EKG IN steps even cast every column to string first and check data types afterwards.</li>
<li><b><code>{{ }}</code> is text substitution, not parameter binding.</b> You write the quotes and the type yourself.</li>
<li><b>Spark only runs on the Data Lake store.</b> You cannot run Spark "on" the SFTP store. Land the file first.</li>
<li><b>Filters on files are pushed down</b> to Parquet and Delta reads, but a filter written after a Snowflake <code>load()</code> may pull far more data than needed. Put it in the query.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"My SQL command splits three ways: input nodes for landed files, spark.sql for Delta tables, and a connector query for databases, with the filter inside the query so the source does the work."</p>
<p class="muted">See also: t15-01, t15-09, t14-08, t30-03</p>`,
    tip: 'Say that a landed file is already a DataFrame called input_001. It shows you know the transformer frame, not just generic Spark.'
  },

  't30-12': {
    s: 'Derived Column becomes withColumn, or one select or selectExpr with SQL expressions, and Data Conversion becomes cast. The tutorial itself uses selectExpr to rename source columns into GraphCube names such as Sales Domain Ship To. The big difference is failure: an SSIS conversion error fails the component or redirects the row, but a Spark cast with ANSI mode off quietly returns null. So I always compare the cast value with the original to catch bad rows, the way the EKG data type check does.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><b>Derived Column</b> adds or replaces columns with the SSIS expression language: <code>UPPER(TRIM(Item))</code>, <code>ISNULL(x) ? 0 : x</code>, casts like <code>(DT_WSTR,50)</code>. <b>Data Conversion</b> creates a <i>new copy</i> of a column in another type (DT_I4, DT_NUMERIC, DT_DBDATE). Both have Error and Truncation settings per column: fail the component, ignore, or redirect the row. In T-SQL it is <code>CAST</code>, <code>CONVERT</code> with a style, and <code>CASE</code>.</p>
<p><b>In Int3</b></p>
<p>This happens in a PySpark transformer (or a SparkSQL transformer) in the Data Lake pipeline. The tutorial's DL_PySpark step uses <code>selectExpr</code> to map source columns to GraphCube column names, for example <code>ShipTo as \`[Sales Domain].[Ship To]\`</code>. The EKG IN steps cast every column to string, then run a data type check that sends failing rows to the error output (see t30-16).</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Spark</th></tr>
<tr><td>Derived Column (new column)</td><td><code>withColumn("x", expr)</code></td></tr>
<tr><td>Derived Column (replace)</td><td><code>withColumn</code> with the same name</td></tr>
<tr><td>Data Conversion</td><td><code>.cast("int")</code>, <code>cast(x as decimal(18,4))</code></td></tr>
<tr><td>Conditional operator <code>? :</code></td><td><code>F.when().otherwise()</code> / <code>CASE</code></td></tr>
<tr><td>CONVERT(date, x, 112)</td><td><code>to_date(x, 'yyyyMMdd')</code></td></tr>
<tr><td>Error disposition: redirect</td><td>No built-in equivalent: compare and split yourself</td></tr>
</table>
<pre><code>-- T-SQL
SELECT OrderId,
       UPPER(LTRIM(RTRIM(Item)))           AS Item,
       CAST(Qty AS int)                    AS Qty,
       CASE WHEN CAST(Qty AS int) &lt; 0 THEN 'RETURN' ELSE 'SALE' END AS TxnType,
       CONVERT(date, OrderDt, 112)         AS OrderDate
FROM stg.Orders;

# PySpark, one select (better than ten chained withColumn calls)
output_001 = input_001.selectExpr(
    "OrderId",
    "upper(trim(Item)) as Item",
    "cast(Qty as int) as Qty",
    "case when cast(Qty as int) &lt; 0 then 'RETURN' else 'SALE' end as TxnType",
    "to_date(OrderDt, 'yyyyMMdd') as OrderDate",
    "Item as \`[Item].[Item]\`")        # GraphCube column name

# catch silent cast failures
from pyspark.sql import functions as F
bad = input_001.filter(F.col("Qty").isNotNull() &amp; F.col("Qty").cast("int").isNull())</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Bad casts become null.</b> With <code>spark.sql.ansi.enabled</code> false (the Spark 3.x default) <code>cast('12a' as int)</code> is null, not an error. With ANSI on, one bad row fails the whole task. Check which setting your cluster uses.</li>
<li><b>No string length.</b> Spark <code>string</code> has no DT_WSTR(50), so nothing truncates. If GraphCube or a target needs a limit, check <code>length()</code> yourself.</li>
<li><b>Date patterns differ.</b> <code>to_date</code> uses Java patterns (<code>yyyyMMdd</code>), not CONVERT style numbers, and returns null when the pattern does not match.</li>
<li><b>Names with brackets or dots</b> need backticks in Spark expressions, which is why GraphCube column names are wrapped in them.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Derived Column is withColumn or selectExpr, Data Conversion is cast, but Spark does not fail a bad cast, so I compare the cast value with the original and route the nulls to errors myself."</p>
<p class="muted">See also: t30-16, t30-28, t14-08, t11-02</p>`,
    tip: 'Mention that a failed cast returns null. It is the first thing an interviewer with Spark experience will probe.'
  },

  't30-13': {
    s: 'A Conditional Split sends each row to the first output whose condition is true, plus a default output. In Int3 I do the same inside one PySpark transformer: a when chain computes a route column, so the first match wins, and then I filter into output_001, output_002 and an error output. EKG prefers flagging: every row gets a record_id and is_valid, the checks mark failures, valid rows go to the table and the rest go to the error table. The Int3 Conditional transformer is not a Conditional Split: it decides which branch of the pipeline runs, not where rows go.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>A <b>Conditional Split</b> evaluates its conditions in order for every row. The first condition that is true picks the output, and rows matching nothing go to the <b>default output</b>. Each row lands in exactly one output. In T-SQL the same idea is a <code>CASE</code> that computes a route, or several <code>INSERT ... SELECT ... WHERE</code> statements with conditions that do not overlap.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Row routing</b>: inside a PySpark transformer, which can have multiple outputs. Each <code>output_00N</code> connects to its own data node.</li>
<li><b>Flagging</b>: the EKG IN code adds <code>record_id</code> (row_number) and <code>is_valid = 1</code> to every row, then each check returns a valid and an error DataFrame. The GreenBasket case study writes invalid rows to an SFTP Error folder with <code>record_id</code> and <code>is_valid</code>.</li>
<li><b>Branching the pipeline</b>: the <b>Conditional transformer</b> runs Python that returns True or False. Downstream transformers set "Run only if upstream condition is" True or False, and the other branch is skipped. Its upstream and downstream must be transformers, not data nodes.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Conditional Split, case order</td><td><code>F.when(...).when(...)</code> chain, first match wins</td></tr>
<tr><td>Default output</td><td><code>.otherwise("OTHER")</code></td></tr>
<tr><td>One output per path</td><td><code>output_001</code>, <code>output_002</code>, ... to data nodes</td></tr>
<tr><td>Expression on a precedence constraint</td><td>Conditional transformer (True / False branch)</td></tr>
</table>
<pre><code>-- T-SQL: route column
SELECT *, CASE WHEN Item IS NULL OR Qty &lt; 0 THEN 'ERROR'
               WHEN OrderType = 'STOCK'      THEN 'STOCK'
               ELSE 'OTHER' END AS Route
FROM stg.Orders;

# PySpark transformer with three outputs
from pyspark.sql import functions as F
routed = input_001.withColumn("route",
    F.when(F.col("Item").isNull() | (F.col("Qty") &lt; 0), "ERROR")
     .when(F.col("OrderType") == "STOCK", "STOCK")
     .otherwise("OTHER")).cache()

output_001 = routed.filter("route = 'STOCK'").drop("route")
output_002 = routed.filter("route = 'OTHER'").drop("route")
output_003 = routed.filter("route = 'ERROR'")</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>NULL rows vanish.</b> <code>filter(OrderType == 'STOCK')</code> and <code>filter(OrderType != 'STOCK')</code> both drop rows where OrderType is null. Compute one route column with a default, as above, so every row lands somewhere.</li>
<li><b>Each output is its own query.</b> Without <code>cache()</code> Spark rebuilds the source once per output.</li>
<li><b>Flagging beats splitting for audits.</b> Keeping one DataFrame with <code>is_valid</code> and a reason lets you count valid and invalid rows per batch and report them.</li>
<li><b>Do not reach for the Conditional transformer</b> to split rows. It controls tasks, like an expression on a precedence constraint.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Conditional Split becomes a when chain plus filters into several outputs, with a default so null rows are not lost. The Conditional transformer is my precedence-constraint expression, not my split."</p>
<p class="muted">See also: t17-09, t30-07, t30-16, t09-03</p>`,
    tip: 'Bring up the NULL trap with two opposite filters. It is a real bug that people who moved from SSIS hit.'
  },

  't30-14': {
    s: 'A full-cache Lookup loads the reference table into memory and checks each row against it. In Spark that is a join with the small side broadcast to every executor. The match output is an inner or left join, and the no-match output is a left anti join. Two differences matter: a Lookup returns only the first match, while a join returns every match, so the reference key must be unique; and the comparison is exact and case-sensitive. In EKG, the Input Master Data Check and LS Dim Check are this same lookup used as a validation.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The <b>Lookup</b> transformation in <b>full cache</b> mode reads the reference query once into memory before the data flow starts (or from a Cache Connection Manager). Each row is matched on the join columns. If several reference rows match, it returns the first and warns. No-match behaviour: fail the component, ignore (nulls in the lookup columns), or <b>redirect to the no-match output</b>. Full-cache comparisons are case-sensitive and sensitive to trailing spaces, unlike the SQL Server default collation. The T-SQL equivalents are <code>LEFT JOIN</code> and <code>NOT EXISTS</code>.</p>
<p><b>In Int3</b></p>
<p>In a PySpark transformer with two inputs: <code>input_001</code> (the data) and <code>input_002</code> (the reference). <code>F.broadcast()</code> copies the small side to every executor, so the big side is not shuffled: that is the full cache. Auto-broadcast is controlled by <code>autoBroadcastJoinThreshold</code> in the Spark ParamSet (-1 turns it off), and <code>broadcastTimeout</code> is set there as well (FAQ example 1200 s). In EKG the lookup is configured as a validation: <b>Input Master Data Check</b> (against Delta tables, <code>In_ItemMaster.Item</code>) and <b>LS Dim Check</b> (against tenant dimensions, <code>[Item].[Item]</code>, downloaded by EKG_DimDownload). The two combine as OR.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS Lookup</th><th>Spark</th></tr>
<tr><td>Full cache</td><td><code>F.broadcast(ref)</code></td></tr>
<tr><td>Partial / no cache</td><td>Normal shuffle join (large reference)</td></tr>
<tr><td>Match output</td><td><code>join(..., "inner")</code> or <code>"left_semi"</code></td></tr>
<tr><td>No-match output</td><td><code>join(..., "left_anti")</code></td></tr>
<tr><td>Ignore failure (nulls)</td><td><code>join(..., "left")</code></td></tr>
<tr><td>First match only</td><td>Dedupe the reference first</td></tr>
</table>
<pre><code>-- T-SQL
SELECT s.*, d.ProductLine FROM stg.Orders s JOIN dbo.DimPart d ON d.PartNo = s.PartNo;
SELECT s.* FROM stg.Orders s
WHERE NOT EXISTS (SELECT 1 FROM dbo.DimPart d WHERE d.PartNo = s.PartNo);

# PySpark
from pyspark.sql import functions as F
key = F.upper(F.trim(F.col("PartNo")))
src = input_001.withColumn("PartNo", key)
ref = (input_002.withColumn("PartNo", key)
       .select("PartNo", "ProductLine")
       .dropDuplicates(["PartNo"]))            # Lookup returns one match; a join does not

output_001 = src.join(F.broadcast(ref), "PartNo", "inner")        # match output
output_002 = (src.join(F.broadcast(ref), "PartNo", "left_anti")   # no-match output
                 .withColumn("error_reason", F.lit("PartNo not in master")))</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Duplicates multiply rows.</b> Two reference rows for a key turn one order into two. Check <code>groupBy(key).count() &gt; 1</code> first.</li>
<li><b>Null keys never match</b> in a join, so they land in the anti-join output, the same as SSIS no-match. Decide whether that is an error or a default.</li>
<li><b>Broadcast must fit in memory.</b> Broadcasting a big table can run the driver out of memory (default driver memory 2g in the Spark ParamSet). An explicit <code>broadcast()</code> hint still applies when auto-broadcast is set to -1.</li>
<li><b>No live lookup into GraphCube.</b> The documented route is to download the dimension to the lake first, which is what EKG_DimDownload does for the LS Dim Check.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Full cache is a broadcast join and the no-match output is a left anti join. Before the join I make the key unique and normalise case and spaces, because a join returns every match."</p>
<p class="muted">See also: t17-09, t14-04, t14-10, t14-13, t11-02</p>`,
    tip: 'Say left anti join out loud as the no-match output. Many candidates only know left join and filter on null.'
  },

  't30-15': {
    s: 'Merge Join needs both inputs sorted, so in SSIS you add Sort transforms that block the flow. In Spark a join needs no sorted inputs: Spark picks broadcast or sort-merge itself. Union All becomes unionByName; plain union matches columns by position, which is a quiet bug. Aggregate becomes groupBy with agg, which is a shuffle. Sort becomes orderBy, but I rarely need it, because the order does not survive the write into several part files and GraphCube does not care about order.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<ul>
<li><b>Merge Join</b>: inner, left or full outer join of two inputs that must be sorted on the key (IsSorted, SortKeyPositions), usually by a <b>Sort</b> transform, which is fully blocking.</li>
<li><b>Union All</b>: you map input columns to output columns in the editor.</li>
<li><b>Aggregate</b>: group by plus Sum, Count, Count distinct, Min, Max. Blocking.</li>
<li><b>Sort</b>: blocking, with an option to remove rows with duplicate sort values.</li>
</ul>
<p><b>In Int3</b></p>
<p>All four happen in one PySpark (or SparkSQL) transformer with several inputs (<code>input_001</code>, <code>input_002</code>, ...). The GreenBasket case study is exactly this pattern: daily Sales Order rows are rolled up to weeks by joining to the Time dimension and aggregating, and the result is written to an LSU table before the GraphCube upload.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Spark</th></tr>
<tr><td>Sort + Merge Join</td><td><code>join()</code>, no sort needed</td></tr>
<tr><td>Union All (mapped columns)</td><td><code>unionByName(..., allowMissingColumns=True)</code></td></tr>
<tr><td>Aggregate</td><td><code>groupBy().agg()</code> (a shuffle)</td></tr>
<tr><td>Sort</td><td><code>orderBy()</code> (global sort, a shuffle)</td></tr>
<tr><td>Sort, remove duplicates</td><td><code>dropDuplicates([keys])</code></td></tr>
</table>
<pre><code>-- T-SQL
SELECT t.WeekStart, s.Item, s.Store, SUM(s.ActualSales) AS ActualSales
FROM (SELECT Item, Store, Day, ActualSales FROM stg.SalesEast
      UNION ALL
      SELECT Item, Store, Day, ActualSales FROM stg.SalesWest) s
JOIN dbo.DimTime t ON t.Day = s.Day
GROUP BY t.WeekStart, s.Item, s.Store
ORDER BY t.WeekStart;

# PySpark transformer: input_001 east, input_002 west, input_003 time
from pyspark.sql import functions as F
sales = input_001.unionByName(input_002, allowMissingColumns=True)
time  = input_003.select("Day", "WeekStart")
output_001 = (sales.join(F.broadcast(time), "Day", "inner")
                   .groupBy("WeekStart", "Item", "Store")
                   .agg(F.sum("ActualSales").alias("ActualSales")))
# no orderBy: the file order does not matter to the next step</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b><code>union()</code> is by position.</b> If the west file has Store and Item swapped, <code>union</code> silently mixes them. Use <code>unionByName</code>. Like UNION ALL, neither one removes duplicates.</li>
<li><b>Order is not kept.</b> Output is split into part files, and a later read does not promise any order. Sort only when a consumer really needs it, or when you write one file with <code>coalesce(1)</code>.</li>
<li><b>Null keys never join.</b> Same as T-SQL, but SSIS users who relied on Merge Join with sorted nulls get surprised. Use <code>eqNullSafe</code> (<code>&lt;=&gt;</code>) if nulls should match.</li>
<li><b>The cost moved.</b> In SSIS the Sort was the expensive part. In Spark the shuffles behind groupBy, joins and orderBy are, and a broadcast removes one of them.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I drop the Sorts. Spark joins without sorted inputs, I always use unionByName, and groupBy is my Aggregate. The shuffle is the cost I watch, not the sort."</p>
<p class="muted">See also: t30-05, t14-10, t14-13, t30-14</p>`,
    tip: 'Mention union by position as a silent bug. It shows you have debugged real Spark code.'
  },

  't30-16': {
    s: 'In SSIS each component has an error output, and per column I choose fail, ignore or redirect; redirected rows carry an ErrorCode and ErrorColumn into an error table. Spark has no row-level error output: an exception fails the whole task. So in Int3 the error path is designed as data: checks split each DataFrame into valid and error frames. EKG does this for you with its validators, appends the errors to IN_Error_Info and ODM_Error_Info with the batch, writes error CSV files back to SFTP under ERROR, date, batch id and entity, and shows them in Batch Analytics.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Sources, conversions, lookups and destinations have an <b>error output</b> (the red arrow). For each column you set the Error and Truncation disposition: <b>Fail component</b>, <b>Ignore failure</b> or <b>Redirect row</b>. Redirected rows carry <code>ErrorCode</code> and <code>ErrorColumn</code> and usually go to an error table, followed by an email. In T-SQL you write the check yourself: <code>TRY_CAST(...) IS NULL</code> or <code>NOT EXISTS</code> into an error table.</p>
<p><b>In Int3</b></p>
<ul>
<li>The EKG IN code adds <code>record_id</code> and <code>is_valid</code>, then calls <code>diref_lib</code> validators (mandatory, data type, duplicate, master data). <b>Each one returns a valid DataFrame and an error DataFrame.</b></li>
<li>Errors are kept in the error tables (<code>in_error_info</code> appears in <code>ekg_schema_&lt;tenant&gt;</code>; ODM_Error_Info is its ODM counterpart) and copied to SFTP at <code>ERROR/&lt;yyyyMMdd&gt;/&lt;batch_id&gt;/&lt;entity&gt;/part-*.csv</code>.</li>
<li><b>Batch Analytics → Error Analytics</b>: Detailed Errors (table, Error Field, Error Reason such as "Mandatory Check Error" or "Duplicate Record", error and warning counts) and Error Insights (row-level <code>error_severities</code> [-1]/[-2], <code>error_fields</code>, <code>error_reasons</code>).</li>
<li>Duplicate Data Handling has Ignore, Ignore with Warning, Reject All Duplicates Except 1 and Reject All Duplicates, much like choosing a disposition.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3 / EKG</th></tr>
<tr><td>Error output (red arrow)</td><td>Error DataFrame from each check</td></tr>
<tr><td>Redirect row</td><td>Row goes to the error frame, then the Error_Info table</td></tr>
<tr><td>Ignore failure</td><td>Ignore with Warning (row kept, counted as a warning)</td></tr>
<tr><td>Fail component</td><td>Raise an exception: the task and its dependents fail</td></tr>
<tr><td>ErrorCode, ErrorColumn</td><td>error_reasons, error_fields</td></tr>
<tr><td>Error table + email</td><td>Error_Info tables, SFTP ERROR files, Batch Analytics</td></tr>
</table>
<pre><code>-- T-SQL
INSERT INTO err.Orders (OrderId, ErrorReason, LoadTs)
SELECT OrderId, 'Datatype: Qty', SYSDATETIME()
FROM stg.Orders WHERE Qty IS NOT NULL AND TRY_CAST(Qty AS int) IS NULL;

# PySpark transformer (a custom step, not EKG generated code)
from pyspark.sql import functions as F
chk = input_001.withColumn("error_reason",
        F.when(F.col("Item").isNull(), F.lit("Mandatory: Item"))
         .when(F.col("Qty").isNotNull() &amp; F.expr("try_cast(Qty as int)").isNull(),
               F.lit("Datatype: Qty"))).cache()

output_001 = chk.filter(F.col("error_reason").isNull()).drop("error_reason")
(chk.filter(F.col("error_reason").isNotNull())
    .withColumn("batch_id", F.lit("{{Batch.batch_id}}"))
    .withColumn("error_ts", F.current_timestamp())
    .write.format("delta").mode("append").saveAsTable("custom_error_info"))</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No per-row catch.</b> One bad value inside a Python UDF, or a failed cast with ANSI on, fails the whole task. Test conditions with built-in functions instead.</li>
<li><b>Error tables are appended per batch.</b> Always stamp the batch_id, or a rerun mixes old and new errors. The exact Error_Info column list is not documented <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Severity is fuzzy.</b> The docs show [-1] and [-2] without defining them; reading them as warning and error is an assumption. The case study uses is_valid 1 and -1.</li>
<li><b>Redirecting is not stopping.</b> The batch carries on, so add an error threshold that fails it (t11-08).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Spark has no red arrow, so I design the error path as data: every check returns valid and error frames, errors are appended with the batch id, and a threshold decides if the batch stops."</p>
<p class="muted">See also: t09-03, t09-08, t11-08, t11-11, t30-12</p>`,
    tip: 'Say there is no row-level error output in Spark, so the error path is designed as data. It shows you understand the change in thinking.'
  },

  't30-17': {
    s: 'In SSIS a Row Count transformation fills a variable, and an Execute SQL Task inserts it into an audit table with the execution id. In Spark, count is an action that runs the whole plan again, so I cache before counting or compute all counts in one aggregate. In Int3 I write rows in, rows out and rows in error, with the batch id and pipeline name, to a Delta audit table, and print them to the Task Logs. In EKG this already exists: the batchdetails tables and the Data Reconciliation report give record counts per entity for IN, ODM and LSU in each batch.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>A <b>Row Count</b> transformation is synchronous and costs almost nothing. It writes the count into a <code>User::</code> variable, which is only filled once the data flow ends. An <b>Execute SQL Task</b> then inserts it into an audit table with <code>System::PackageName</code>, <code>System::ExecutionInstanceGUID</code> and timestamps. SSISDB also records rows per path in <code>catalog.execution_data_statistics</code> at Verbose logging.</p>
<p><b>In Int3</b></p>
<ul>
<li>Counts come from <code>count()</code> or an aggregate in the PySpark transformer. The tutorial does it as a SparkSQL step (<code>select COUNT(*) as count</code>) that feeds a Conditional transformer.</li>
<li>Audit columns come from system parameters (<code>{{o9.pipelinename}}</code>, <code>{{o9.currenttimestamp}}</code>) and from the batch id in a param set (EKG: EKG Batch Information → batch_id, format yyyyMMdd_HHmmss).</li>
<li><b>EKG</b>: the schema has <code>batchdetails</code> and <code>batchdetailsnew</code>, and Batch Analytics → <b>Data Reconciliation</b> lists Batch ID, Entity, IN table record count, ODM count and LSU count. The columns of the batchdetails tables are not documented <em class="uv">(not in the source docs, verify)</em>.</li>
<li>For the GraphCube side, check with an IBPL count, for example <code>select ([Personnel].[Email].count);</code>.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Row Count → User::RowCount</td><td><code>df.count()</code> or one <code>agg()</code></td></tr>
<tr><td>Execute SQL INSERT INTO audit</td><td>Append a row to a Delta audit table</td></tr>
<tr><td>ExecutionInstanceGUID</td><td>batch_id from the batch param set</td></tr>
<tr><td>System::PackageName</td><td><code>{{o9.pipelinename}}</code></td></tr>
<tr><td>execution_data_statistics</td><td>EKG Data Reconciliation report</td></tr>
</table>
<pre><code>-- T-SQL (Execute SQL Task after the data flow)
INSERT INTO dbo.EtlAudit (PackageName, ExecutionGuid, RowsIn, RowsOut, RowsError, LoadTs)
VALUES (?, ?, ?, ?, ?, SYSDATETIME());

# PySpark transformer
from pyspark.sql import functions as F
src = input_001.cache()
is_ok = F.col("Qty").isNotNull() &amp; (F.col("Qty") &gt;= 0)
c = src.agg(F.count(F.lit(1)).alias("rows_in"),
            F.sum(F.when(is_ok, 1).otherwise(0)).alias("rows_out")).first()
rows_in, rows_out = c["rows_in"], c["rows_out"] or 0
output_001 = src.filter(is_ok)

audit = spark.createDataFrame(
    [("{{o9.pipelinename}}", "{{Batch.batch_id}}", rows_in, rows_out, rows_in - rows_out)],
    "pipeline string, batch_id string, rows_in long, rows_out long, rows_error long"
).withColumn("load_ts", F.current_timestamp())
audit.write.format("delta").mode("append").saveAsTable("etl_audit")
print(f"rows_in={rows_in} rows_out={rows_out}")      # shows in Task Logs</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Counting is not free.</b> Row Count piggybacks on the buffers; <code>count()</code> runs the plan again. Cache, or do one aggregate for every number.</li>
<li><b>A count before the write is not proof.</b> If the output is in Append mode, a rerun doubles the target while your audit says 100. The real check is a count of the target filtered by batch_id.</li>
<li><b>Delta appends from parallel pipelines</b> do not conflict, so one shared audit table works, unlike a SQL table with locking issues.</li>
<li><b>Layer-to-layer reconciliation</b> (IN vs ODM vs LSU vs GraphCube) is the real audit in Int3, not one count per package.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"My Row Count plus audit insert becomes one aggregate on a cached DataFrame, appended to a Delta audit table with the batch id. Then I reconcile IN, ODM, LSU and the GraphCube counts per batch."</p>
<p class="muted">See also: t09-08, t09-12, t14-09, t30-10, t30-16</p>`,
    tip: 'Point out that count() reruns the plan. It ties back to lazy evaluation and shows you think about cost.'
  },

  't30-18': {
    s: 'The SCD component compares each row with the dimension and fires row-by-row updates, which is why most teams replaced it with a staging table and T-SQL MERGE. In Int3, for Delta tables, I write the same MERGE as Delta MERGE INTO through spark.sql: set-based, with matched update and not matched insert. When the feed is a full snapshot, Overwrite is simpler than a merge. Int3 transformer outputs default to Append, so I check that first. GraphCube is not a SQL table you merge into: you upload files, so to send only what changed I compare the new output with the last loaded snapshot. That is net change.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The <b>Slowly Changing Dimension</b> wizard takes a business key and marks each column as Fixed, Changing (Type 1) or Historical (Type 2), with inferred member support. It generates OLE DB Command updates that run <b>row by row</b>, which is slow, so most teams replace it with a staging table and <code>MERGE</code>: WHEN MATCHED UPDATE, WHEN NOT MATCHED BY TARGET INSERT, optionally WHEN NOT MATCHED BY SOURCE DELETE, and <code>OUTPUT $action</code> for counts. A full reload is TRUNCATE plus INSERT.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Overwrite</b>: the PySpark output mode is Append by default (a new file every run). You edit the connection to choose Overwrite, and the tutorial notes Overwrite is not available for SparkSQL transformers. In code: <code>df.write.mode("overwrite")</code>.</li>
<li><b>Delta MERGE</b>: Delta tables in the lake support <code>MERGE INTO</code>, run with <code>spark.sql</code> in a PySpark transformer.</li>
<li><b>GraphCube target</b>: data goes in as files (O9UploadDsvOperator), not as SQL statements. EKG ships a <code>Time_Generation_Netchange</code> step for the Time master; the general net change pattern of comparing LSU output with the last loaded copy is project practice <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS / T-SQL</th><th>Int3</th></tr>
<tr><td>TRUNCATE + INSERT</td><td>Output mode Overwrite</td></tr>
<tr><td>INSERT</td><td>Output mode Append (the default)</td></tr>
<tr><td>SCD Type 1 / MERGE</td><td>Delta <code>MERGE INTO</code></td></tr>
<tr><td>SCD Type 2</td><td>MERGE with a union trick (t17-09, t30-44)</td></tr>
<tr><td>Changed rows only</td><td>Net change: compare with the last snapshot</td></tr>
</table>
<pre><code>-- T-SQL
MERGE dbo.DimItem AS t
USING stg.Item AS s ON t.Item = s.Item
WHEN MATCHED AND (t.ItemClass &lt;&gt; s.ItemClass OR t.ItemClass IS NULL) THEN
  UPDATE SET t.ItemClass = s.ItemClass, t.UpdatedTs = SYSDATETIME()
WHEN NOT MATCHED BY TARGET THEN
  INSERT (Item, ItemClass, UpdatedTs) VALUES (s.Item, s.ItemClass, SYSDATETIME());

# Delta, inside a PySpark transformer
input_001.dropDuplicates(["Item"]).createOrReplaceTempView("stg_item")
spark.sql("""
MERGE INTO odm_item_custom t
USING stg_item s
ON t.Item = s.Item
WHEN MATCHED AND NOT (t.ItemClass &lt;=&gt; s.ItemClass) THEN
  UPDATE SET t.ItemClass = s.ItemClass, t.UpdatedTs = current_timestamp()
WHEN NOT MATCHED THEN
  INSERT (Item, ItemClass, UpdatedTs) VALUES (s.Item, s.ItemClass, current_timestamp())
""")

# Net change for a GraphCube file: input_002 = last loaded snapshot
cols = ["Item", "ItemClass"]
output_001 = input_001.select(cols).exceptAll(input_002.select(cols))   # new or changed</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Duplicate source keys fail the MERGE</b> in Delta, just as in T-SQL. Dedupe first, as above.</li>
<li><b><code>&lt;=&gt;</code> is your friend.</b> <code>t.x &lt;&gt; s.x</code> is not true when one side is null, the same trap as in T-SQL.</li>
<li><b>No multi-table transaction.</b> Each Delta write commits on its own, so design reruns to be safe (t30-25).</li>
<li><b>Deletes in GraphCube</b> do not come from a MERGE. A row missing from a file is not removed; projects send nulls or null out first <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"For Delta tables my T-SQL MERGE moves almost unchanged to Delta MERGE INTO. For full snapshots I use Overwrite and never the default Append. GraphCube is fed by files, so the incremental pattern there is net change, not MERGE."</p>
<p class="muted">See also: t17-09, t14-06, t16-06, t13-08, t08-09, t30-22</p>`,
    tip: 'Separate the two targets clearly: Delta tables can MERGE, GraphCube takes files. Mixing them up is the most common SSIS-to-o9 mistake.'
  },

  't30-19': {
    s: 'In SSIS I used a Script Task for control flow jobs such as file checks, API calls and setting variables, and a Script Component for row logic in the data flow. In Int3, row logic goes into a PySpark transformer written set-based, never row by row. Small control jobs go into a Python transformer, which runs Pandas on one machine, can read a response variable and can save values with updateparam. A True or False decision is a Conditional transformer. In EKG generated pipelines, custom logic goes into user exits instead of editing the generated code.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<ul>
<li><b>Script Task</b> (control flow, C# or VB): check a file, call a web service, set <code>ReadWriteVariables</code>, fail the package with a message.</li>
<li><b>Script Component</b> (data flow) as source, transformation or destination. <code>Input0_ProcessInputRow</code> runs once <b>per row</b>.</li>
<li>Shared code goes into a custom assembly in the GAC.</li>
</ul>
<p><b>In Int3</b></p>
<ul>
<li><b>PySpark transformer</b>: DataFrame code on the Kubernetes Spark cluster. Data Lake pipelines only, with multiple inputs and outputs and Append or Overwrite.</li>
<li><b>SparkSQL transformer</b>: the same engine, SQL only.</li>
<li><b>Python transformer</b>: Pandas and NumPy, in Data Lake and GraphCube pipelines. The tutorial says it is <b>not for heavy workloads</b>. Its output shows in the Task Logs, and it can use a response variable (<code>{{TotalUser}}["Result"]</code>) and <code>RunTimeParamSet.updateparam(...)</code>.</li>
<li><b>Conditional transformer</b> and <b>Precondition Checking Code</b>: Python that returns True or False, for example to run only on Mondays.</li>
<li><b>ExecuteAPI</b> and <b>Email</b> transformers replace C# HttpClient code and the Send Mail Task.</li>
<li><b>EKG user exits</b> (<code>stagingQuery</code>, <code>joinQuery</code>, <code>preValidate</code>, <code>postValidate</code> in <code>ekg_user_exits_lib</code>), or mark a customised pipeline <b>Is High Code</b> so regeneration does not overwrite it. Shared libraries such as <code>diref_lib</code> are installed into the Conda environment.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Script Component transformation</td><td>PySpark transformer (set-based)</td></tr>
<tr><td>Script Task setting a variable</td><td>Python transformer + updateparam</td></tr>
<tr><td>Script Task returning a decision</td><td>Conditional transformer</td></tr>
<tr><td>Script calling a REST API</td><td>ExecuteAPI + Response Variable</td></tr>
<tr><td>Custom assembly in the GAC</td><td>Library in the tenant Conda environment</td></tr>
<tr><td>Hook into a vendor component</td><td>EKG user exit</td></tr>
</table>
<pre><code>// C# Script Component: runs once per row
public override void Input0_ProcessInputRow(Input0Buffer Row) {
    Row.ItemClean = Row.Item.Trim().ToUpper();
    Row.TxnType   = Row.Qty &lt; 0 ? "RETURN" : "SALE";
}

# PySpark transformer: one expression for all rows
from pyspark.sql import functions as F
output_001 = (input_001
    .withColumn("ItemClean", F.upper(F.trim("Item")))
    .withColumn("TxnType", F.when(F.col("Qty") &lt; 0, "RETURN").otherwise("SALE")))

# Python transformer: small control job (tutorial pattern)
count = {{TotalUser}}["Result"]
RunTimeParamSet.updateparam("Tenant_UserCount", {"UserCount": count}, True)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Do not port the per-row loop.</b> A Python UDF that copies ProcessInputRow sends every row between the JVM and Python and is slow. Use built-in functions, and a <code>pandas_udf</code> only when you must.</li>
<li><b>The Python transformer is not a Script Component.</b> It runs on one machine, with no Spark. Moving millions of rows through it runs out of memory (t03-15).</li>
<li><b>No debugger.</b> No breakpoints: you <code>print</code>, read the Task Logs and check the generated script in the <code>user_def</code> folder. Indentation errors can come from how your code is embedded.</li>
<li><b>Editing generated EKG code</b> is lost on the next regeneration unless it is a user exit or the pipeline is High Code.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Data logic goes to PySpark, set-based. Control logic goes to Python, Conditional or ExecuteAPI transformers. In EKG pipelines I use user exits so regeneration keeps my code."</p>
<p class="muted">See also: t03-15, t04-13, t05-16, t11-13, t30-07</p>`,
    tip: 'Name the rule: data logic in PySpark, control logic in Python. A clear rule sounds like a design decision rather than a guess.'
  },

  't30-20': {
    s: 'A Foreach Loop did two jobs in SSIS: looping over files in a folder, and looping over rows of a config result set. In Int3 these split. For files with the same layout I do not loop at all: a data node can stand for a whole directory or a wildcard pattern, and Spark reads every file into one DataFrame, with input_file_name if I need the source file. For config-driven loops I use an iterator parameter: a list of dictionaries in a param set that generates one pipeline run per entry, for example one GraphCube download per dimension, with each entry filling the IBPL query and the folder path.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<ul>
<li><b>Foreach File Enumerator</b>: folder, mask such as <code>*.csv</code>, traverse subfolders. Each file name goes into a variable that drives the Flat File connection string through an expression. One data flow runs per file, one after the other.</li>
<li><b>Foreach ADO Enumerator</b>: loops over an object variable filled by an Execute SQL Task (for example a config table), mapping columns to variables used in queries and paths.</li>
</ul>
<p><b>In Int3</b></p>
<ul>
<li><b>Files</b>: a data node can represent a flat file or a collection of files in one directory. In the tutorial the ADLS raw node has directory <code>adls_demand/</code> with Files blank, and source nodes have Optional File(s) and Number of Files. The EKG RAW-IN mapping takes wildcard paths such as <code>sap_kna1/*.csv</code>. The Archival transformer moves processed folders to <code>/Archive/{{o9.currentdate}}</code>.</li>
<li><b>Config loops</b>: an <b>iterator parameter</b>. The tutorial describes it as creating pipelines dynamically: a list of dictionaries turns one pipeline into several pipelines and DAGs in the backend. Schema LS_Download_Schema has a List parameter. The pipeline gets alias <code>list</code> and Iterators = <code>list.Dimension_List</code>. Nodes use <code>{{list.dimension}}</code> and <code>{{list.path}}</code>. There is also a "Push Iteration to spark job" option, whose effect the tutorial does not explain <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Foreach File, <code>*.csv</code></td><td>Directory node, or a wildcard path; one DataFrame</td></tr>
<tr><td>Variable with the current file name</td><td><code>F.input_file_name()</code></td></tr>
<tr><td>Foreach ADO over a config table</td><td>Iterator parameter (list of dicts)</td></tr>
<tr><td>Variable mapped from a column</td><td><code>{{list.key}}</code> in nodes and queries</td></tr>
<tr><td>File System Task: move to archive</td><td>Archival transformer</td></tr>
</table>
<pre><code>-- SSIS: Foreach ADO over a config query
SELECT DimQuery, TargetPath FROM cfg.Downloads;   -- mapped to User::DimQuery, User::TargetPath

-- Int3: Runtime ParamSet LS_Download, parameter Dimension_List
[{"dimension": "select ([Demand].[All Demand] * ... );", "path": "DemandMaster"},
 {"dimension": "select ([Personnel].[Email]);",        "path": "PersonnelMaster"}]
-- pipeline: alias list, Iterators = list.Dimension_List
-- GraphCube node (IBPL Query): {{list.dimension}}
-- Data Lake node directory:    LS_Download/{{list.path}}/

# Many files, same layout: no loop
from pyspark.sql import functions as F
output_001 = input_001.withColumn("src_file", F.input_file_name())</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Iterations are separate pipelines, not loop passes.</b> There is no loop variable carried between passes and no "exit loop"; each entry is its own run.</li>
<li><b>One bad file breaks the whole read.</b> A file with a different layout misaligns columns for the whole DataFrame, where SSIS failed only that iteration. Validate the columns (EKG fixes column mismatches at IN).</li>
<li><b>Building the list at run time</b> with a Python step and updateparam is a project pattern <em class="uv">(not in the source docs, verify)</em>; the tutorial shows a static list.</li>
<li><b>Append mode plus reruns</b> means the same files are read twice. Archive processed files, or overwrite.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"The file loop disappears because Spark reads the whole folder as one table. The config loop becomes an iterator parameter, which fans one pipeline out into one run per entry."</p>
<p class="muted">See also: t05-01, t15-04, t02-16, t12-14, t30-08</p>`,
    tip: 'Split the Foreach Loop into its two jobs before answering. Interviewers like candidates who notice that one SSIS feature maps to two Int3 features.'
  },
});
