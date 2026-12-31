window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* translator batch E: t30-41..50 (code translation) */

  't30-41': {
    s: 'The T-SQL is an INSERT INTO a staging table from a SELECT that joins raw sales to the customer master. In an Int3 PySpark transformer I switch to the tenant schema, read both tables with spark.table, do the join, filter and select as DataFrame steps, and either assign the result to output_001 so it lands on the output data node, or write it to a Delta table with saveAsTable in append mode. Two things change on the way: Spark string equality is case and trailing-space sensitive, and a rerun in append mode loads the rows twice.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>INSERT INTO dbo.Stg_Sales (OrderId, OrderDate, CustomerCode, Region, Qty, Amount)
SELECT s.OrderId,
       CAST(s.OrderDate AS date),
       c.CustomerCode,
       c.Region,
       s.Qty,
       s.Qty * s.UnitPrice
FROM   dbo.In_Sales    AS s
JOIN   dbo.In_Customer AS c ON c.CustomerCode = s.CustomerCode
WHERE  s.Qty &gt; 0;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import functions as F

spark.sql("USE ekg_schema_{{o9.tenantname}}")

s = spark.table("In_Sales").alias("s")
c = spark.table("In_Customer").alias("c")

stg = (s.join(c, F.upper(F.trim(F.col("s.CustomerCode"))) == F.upper(F.trim(F.col("c.CustomerCode"))), "inner")
        .where(F.col("s.Qty") &gt; 0)
        .select(F.col("s.OrderId"),
                F.to_date(F.col("s.OrderDate"), "yyyy-MM-dd").alias("OrderDate"),
                F.col("c.CustomerCode"),
                F.col("c.Region"),
                F.col("s.Qty"),
                (F.col("s.Qty") * F.col("s.UnitPrice")).alias("Amount")))

# Option 1: Delta table (the INSERT INTO)
stg.write.format("delta").mode("append").saveAsTable("Stg_Sales")

# Option 2: hand it to the output data node instead
output_001 = stg

# Same thing in Spark SQL:
# spark.sql("""INSERT INTO Stg_Sales
#   SELECT s.OrderId, to_date(s.OrderDate), c.CustomerCode, c.Region, s.Qty, s.Qty * s.UnitPrice
#   FROM In_Sales s JOIN In_Customer c ON c.CustomerCode = s.CustomerCode WHERE s.Qty &gt; 0""")</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>USE ekg_schema_{{o9.tenantname}}</code> is your <code>USE [database]</code>. The system parameter is substituted before the code runs, so the same code works in every tenant (see t14-08).</li>
<li><code>.alias("s")</code> plays the role of <code>AS s</code>; you then qualify columns as <code>s.Col</code>.</li>
<li>The join condition adds <code>upper(trim())</code> on purpose. SQL Server with a default collation ignores case and trailing spaces; Spark does not (see below).</li>
<li><code>where</code> is the WHERE clause; <code>select</code> with <code>alias</code> is the column list.</li>
<li><code>saveAsTable</code> in append mode is INSERT INTO. Assigning <code>output_001</code> writes to whatever data node is connected to the transformer output, which is Append by default (new file each run) unless you edit the connection to Overwrite.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>In_Sales (sample data)</th><th>In_Customer (sample data)</th><th>Stg_Sales result</th></tr>
<tr><td>1001, C01, Qty 5, Price 2.0</td><td>C01, NA</td><td>1001, C01, NA, 5, 10.0</td></tr>
<tr><td>1002, 'c02 ', Qty 3, Price 4.0</td><td>C02, EU</td><td>1002, C02, EU, 3, 12.0 (only because of upper/trim)</td></tr>
<tr><td>1003, C09, Qty 7, Price 1.0</td><td>(no C09)</td><td>dropped by the inner join</td></tr>
<tr><td>1004, C01, Qty -2, Price 2.0</td><td></td><td>dropped by Qty &gt; 0</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Collation.</b> In SQL Server, <code>'c02 ' = 'C02'</code> is usually true. In Spark it is false. Without trim/upper, row 1002 silently disappears.</li>
<li><b>Name vs position.</b> <code>saveAsTable</code> in append mode matches columns by name; <code>insertInto</code> and <code>INSERT INTO ... SELECT</code> match by position, like T-SQL without a column list. Delta schema enforcement rejects extra columns or incompatible types unless you cast them.</li>
<li><b>Reruns.</b> A rerun appends again. If a batch task can be rerun, write in overwrite mode, or delete the batch's rows first (see t30-22).</li>
<li><b>Orphans.</b> An inner join drops C09 without a word. In Int3 you would normally send unmatched rows to an error table with a left anti join (see t30-14).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"The SELECT translates almost line for line. What I watch is the behaviour around it: Spark compares strings strictly, append reruns duplicate, and unmatched rows should go to the error table instead of vanishing."</p>
<p class="muted">See also: t14-08, t30-22, t30-14</p>`,
    tip: 'Point out the collation difference unprompted. Most SSIS developers only find it when row counts stop matching.'
  },

  't30-42': {
    s: 'In T-SQL I put ROW_NUMBER over a partition by the key, ordered by the update time descending, in a CTE and either delete or skip everything with rn above one. In Spark it is the same idea with a Window spec: Window.partitionBy the key, orderBy the timestamp descending, add row_number, keep rn equals one and drop the helper column. I always add a tie-breaker to the order, and I send the losing duplicates to an error table instead of throwing them away. In EKG the same choice is a table setting called Duplicate Data Handling.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>WITH r AS (
  SELECT *,
         ROW_NUMBER() OVER (PARTITION BY CustomerCode
                            ORDER BY UpdatedAt DESC, FileSeq DESC) AS rn
  FROM dbo.In_Customer
)
DELETE FROM r WHERE rn &gt; 1;      -- or: SELECT ... FROM r WHERE rn = 1</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import Window, functions as F

w = (Window.partitionBy("CustomerCode")
           .orderBy(F.col("UpdatedAt").desc_nulls_last(), F.col("FileSeq").desc()))

ranked = input_001.withColumn("rn", F.row_number().over(w))

latest = ranked.where("rn = 1").drop("rn")
dups   = (ranked.where("rn &gt; 1")
                .withColumn("error_message", F.lit("Duplicate CustomerCode, older version"))
                .withColumn("batch_id", F.lit("{{batch.batch_id}}")))

dups.write.format("delta").mode("append").saveAsTable("IN_Error_Info_Customer")
output_001 = latest

# Spark SQL version (SparkSQL transformer or spark.sql):
# SELECT CustomerCode, Name, Region, UpdatedAt FROM (   -- list columns: * EXCEPT is not in open-source Spark 3.x
#   SELECT *, ROW_NUMBER() OVER (PARTITION BY CustomerCode ORDER BY UpdatedAt DESC, FileSeq DESC) rn
#   FROM In_Customer) WHERE rn = 1</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>Window.partitionBy(...).orderBy(...)</code> is the <code>OVER (PARTITION BY ... ORDER BY ...)</code> clause, stored in a variable so it can be reused.</li>
<li><code>desc_nulls_last()</code> makes NULL handling explicit. Both engines put NULLs last in a descending sort by default, but writing it down stops a reviewer from guessing.</li>
<li><code>withColumn("rn", F.row_number().over(w))</code> is the ROW_NUMBER column.</li>
<li>There is no "delete from the CTE". You keep the rows you want with <code>where</code>; the old DataFrame is not changed.</li>
<li>The losing rows are written with a reason and the batch id. The error table name and columns here are illustrative <em class="uv">(not in the source docs, verify)</em>. <code>SELECT * EXCEPT</code> needs Spark 3.4 or later; on older versions, list the columns.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>CustomerCode</th><th>UpdatedAt</th><th>FileSeq</th><th>Region</th><th>Result</th></tr>
<tr><td>C01</td><td>2026-03-01</td><td>1</td><td>NA</td><td>dropped, to error table</td></tr>
<tr><td>C01</td><td>2026-03-05</td><td>2</td><td>EU</td><td>kept (rn = 1)</td></tr>
<tr><td>C02</td><td>2026-03-02</td><td>1</td><td>APAC</td><td>kept</td></tr>
<tr><td>C02</td><td>2026-03-02</td><td>2</td><td>LATAM</td><td>kept, FileSeq breaks the tie (sample data)</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Ties are less stable.</b> Without a unique tie-breaker, both engines pick an arbitrary row. In Spark the pick can change from run to run because partitioning changes, so a rerun may load a different version.</li>
<li><b>dropDuplicates is not this.</b> <code>dropDuplicates(["CustomerCode"])</code> keeps an arbitrary row, not the latest one.</li>
<li><b>Key hygiene.</b> 'C01' and 'c01 ' are two keys in Spark. Trim and upper-case the key before you partition.</li>
<li><b>EKG already does it.</b> EKG tables have a Duplicate Data Handling setting on their key columns (Ignore, Ignore with Warning, Reject All Duplicates Except 1, Reject All Duplicates). Do not hand-code dedupe on a generated pipeline that already has it.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Same window function, different habits: I always add a tie-breaker, I keep the latest instead of deleting the rest, and the duplicates go to the error table so the customer can see them."</p>
<p class="muted">See also: t14-02, t14-15, t30-27</p>`,
    tip: 'Mention that dropDuplicates keeps an arbitrary row. It is a common wrong answer and interviewers listen for it.'
  },

  't30-43': {
    s: 'A T-SQL MERGE has a target, a source, an ON key and WHEN MATCHED, WHEN NOT MATCHED BY TARGET and WHEN NOT MATCHED BY SOURCE branches. Delta Lake MERGE INTO has the same shape: WHEN MATCHED THEN UPDATE, WHEN NOT MATCHED THEN INSERT, and in newer Delta versions WHEN NOT MATCHED BY SOURCE THEN DELETE. In a PySpark transformer I register the staged DataFrame as a temp view and run it through spark.sql, or use the DeltaTable merge API. I dedupe the source first, compare columns with the null-safe operator, and remember it only applies to Delta layers, not to GraphCube.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>MERGE dbo.ODM_Customer AS t
USING dbo.Stg_Customer AS s
   ON t.CustomerCode = s.CustomerCode
WHEN MATCHED AND (t.Name &lt;&gt; s.Name OR t.Region &lt;&gt; s.Region) THEN
     UPDATE SET t.Name = s.Name, t.Region = s.Region, t.UpdatedAt = SYSUTCDATETIME()
WHEN NOT MATCHED BY TARGET THEN
     INSERT (CustomerCode, Name, Region, UpdatedAt)
     VALUES (s.CustomerCode, s.Name, s.Region, SYSUTCDATETIME())
WHEN NOT MATCHED BY SOURCE THEN
     DELETE
OUTPUT $action, inserted.CustomerCode;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>spark.sql("USE ekg_schema_{{o9.tenantname}}")

# staged source: already deduplicated on CustomerCode (t30-42)
input_001.createOrReplaceTempView("stg_customer_v")

spark.sql("""
MERGE INTO ODM_Customer AS t
USING stg_customer_v AS s
   ON t.CustomerCode = s.CustomerCode
WHEN MATCHED AND NOT (t.Name &lt;=&gt; s.Name AND t.Region &lt;=&gt; s.Region) THEN
     UPDATE SET t.Name = s.Name, t.Region = s.Region, t.UpdatedAt = current_timestamp()
WHEN NOT MATCHED THEN
     INSERT (CustomerCode, Name, Region, UpdatedAt)
     VALUES (s.CustomerCode, s.Name, s.Region, current_timestamp())
WHEN NOT MATCHED BY SOURCE THEN
     DELETE
""")

# Python API alternative (no delete branch here)
from delta.tables import DeltaTable
tgt = DeltaTable.forName(spark, "ODM_Customer")
(tgt.alias("t")
    .merge(input_001.alias("s"), "t.CustomerCode = s.CustomerCode")
    .whenMatchedUpdate(condition="NOT (t.Name &lt;=&gt; s.Name AND t.Region &lt;=&gt; s.Region)",
                       set={"Name": "s.Name", "Region": "s.Region", "UpdatedAt": "current_timestamp()"})
    .whenNotMatchedInsert(values={"CustomerCode": "s.CustomerCode", "Name": "s.Name",
                                  "Region": "s.Region", "UpdatedAt": "current_timestamp()"})
    .execute())

print(spark.sql("DESCRIBE HISTORY ODM_Customer LIMIT 1").select("operationMetrics").first()[0])</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>createOrReplaceTempView</code> gives the DataFrame a name that SQL can see, like a temp table that lives only for this Spark session.</li>
<li><code>&lt;=&gt;</code> is null-safe equality. <code>NOT (a &lt;=&gt; b ...)</code> replaces the T-SQL <code>ISNULL(t.Name,'') &lt;&gt; ISNULL(s.Name,'')</code> trick.</li>
<li><code>WHEN NOT MATCHED</code> means "not matched by target". <code>WHEN NOT MATCHED BY SOURCE</code> needs Delta Lake 2.3 or later; which Delta version a tenant runs is <em class="uv">(not in the source docs, verify)</em>.</li>
<li><code>whenNotMatchedInsert(values=…)</code> lists each column, because the staged source has no UpdatedAt. <code>whenNotMatchedInsertAll()</code> is shorter, but it inserts every column by name, so the source must have all the target's columns.</li>
<li><code>DESCRIBE HISTORY</code> returns operationMetrics (rows inserted, updated, deleted). That is your replacement for <code>OUTPUT $action</code>.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>ODM_Customer before</th><th>stg_customer_v (sample data)</th><th>After MERGE</th></tr>
<tr><td>C01, Acme, NA</td><td>C01, Acme, EU</td><td>C01 updated to EU</td></tr>
<tr><td>C02, Beta, NULL</td><td>C02, Beta, NULL</td><td>unchanged (null-safe compare)</td></tr>
<tr><td>C03, Gamma, EU</td><td>(missing)</td><td>deleted</td></tr>
<tr><td>(none)</td><td>C04, Delta Co, APAC</td><td>inserted</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Duplicate source keys fail.</b> Delta raises an error when several source rows match one target row (SQL Server fails the same way). Dedupe first.</li>
<li><b>Delete only on a full snapshot.</b> The BY SOURCE delete is right only when the staged data is the complete master. On a delta file it wipes everything not in the file.</li>
<li><b>Concurrency is optimistic.</b> No HOLDLOCK. Two pipelines merging into the same table at once can fail with a concurrent-modification error; chain them instead of running them in parallel.</li>
<li><b>GraphCube is not Delta.</b> MERGE works on the IN/ODM/LSU Delta tables. The GraphCube load itself is a separate upload step, and deletes there need their own handling (see t30-18).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"The syntax is nearly the same. The rules I bring: a deduplicated source, null-safe comparison, delete-by-source only on full snapshots, and one writer per Delta table at a time."</p>
<p class="muted">See also: t30-18, t14-06, t14-08</p>`,
    tip: 'Say how you check what a MERGE did (DESCRIBE HISTORY operationMetrics). It shows you have debugged one, not just written one.'
  },

  't30-44': {
    s: 'In T-SQL an SCD Type 2 load is usually two statements in a transaction: an UPDATE that closes the current row by setting valid-to and the current flag to zero for changed keys, then an INSERT of new and changed keys as current rows. In Delta I do it in one atomic MERGE using the staged-union trick: changed rows appear twice in the source, once with the real key to expire the old version and once with a null merge key so they fall into the insert branch. The batch date comes from a system parameter so every task uses the same date, and the history lives in Delta, not in GraphCube.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>BEGIN TRAN;
UPDATE d SET d.ValidTo = @LoadDate, d.IsCurrent = 0
FROM   dbo.Dim_Customer d
JOIN   dbo.Stg_Customer s ON s.CustomerCode = d.CustomerCode
WHERE  d.IsCurrent = 1
  AND (d.Region &lt;&gt; s.Region OR d.Segment &lt;&gt; s.Segment);

INSERT dbo.Dim_Customer (CustomerCode, Region, Segment, ValidFrom, ValidTo, IsCurrent)
SELECT s.CustomerCode, s.Region, s.Segment, @LoadDate, '9999-12-31', 1
FROM   dbo.Stg_Customer s
LEFT JOIN dbo.Dim_Customer d ON d.CustomerCode = s.CustomerCode AND d.IsCurrent = 1
WHERE  d.CustomerCode IS NULL;      -- new keys + keys just expired
COMMIT;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import functions as F

spark.sql("USE ekg_schema_{{o9.tenantname}}")
load_date = "{{o9.currentdate}}"                 # YYYYMMDD

stg = spark.table("Stg_Customer")
cur = spark.table("ODM_Customer_Hist").where("IsCurrent = true")

changed = (stg.alias("s")
              .join(cur.alias("d"), F.col("s.CustomerCode") == F.col("d.CustomerCode"))
              .where("NOT (s.Region &lt;=&gt; d.Region AND s.Segment &lt;=&gt; d.Segment)")
              .select("s.*"))

staged = (changed.withColumn("merge_key", F.lit(None).cast("string"))       # will INSERT new version
          .unionByName(stg.withColumn("merge_key", F.col("CustomerCode"))))  # will EXPIRE or skip
staged.createOrReplaceTempView("staged_v")

spark.sql(f"""
MERGE INTO ODM_Customer_Hist AS t
USING staged_v AS s
   ON t.CustomerCode = s.merge_key AND t.IsCurrent = true
WHEN MATCHED AND NOT (t.Region &lt;=&gt; s.Region AND t.Segment &lt;=&gt; s.Segment) THEN
     UPDATE SET t.IsCurrent = false, t.ValidTo = to_date('{load_date}', 'yyyyMMdd')
WHEN NOT MATCHED THEN
     INSERT (CustomerCode, Region, Segment, ValidFrom, ValidTo, IsCurrent)
     VALUES (s.CustomerCode, s.Region, s.Segment,
             to_date('{load_date}', 'yyyyMMdd'), DATE'9999-12-31', true)
""")</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>load_date</code> takes the system parameter <code>{{o9.currentdate}}</code> once, into a plain variable, and the f-string uses that variable. Keep the o9 placeholder out of the f-string itself.</li>
<li><code>changed</code> is the T-SQL WHERE in the UPDATE: keys whose tracked columns differ, compared null-safely.</li>
<li><code>staged</code> unions two copies. With <code>merge_key</code> = key, a changed row matches its current version and expires it; an unchanged row matches but fails the condition, so nothing happens. With <code>merge_key</code> NULL, the changed row never matches and is inserted as the new current version. Brand-new keys also do not match and are inserted.</li>
<li>One MERGE is one Delta commit, so both halves succeed or fail together: the transaction you had with BEGIN TRAN.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>Hist before</th><th>Stg (sample data)</th><th>Hist after, load 20260315</th></tr>
<tr><td>C01, NA, Gold, 2025-01-01..9999-12-31, current</td><td>C01, EU, Gold</td><td>C01 NA row closed (ValidTo 2026-03-15); new C01 EU row current from 2026-03-15</td></tr>
<tr><td>C02, EU, Silver, current</td><td>C02, EU, Silver</td><td>unchanged</td></tr>
<tr><td>(none)</td><td>C03, APAC, Bronze</td><td>C03 inserted as current</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>No IDENTITY surrogate key</b> in this pattern. Use the natural key plus ValidFrom, or generate keys as in t30-27.</li>
<li><b>Rerun the same day</b> finds no changes, so it is safe. But two changes on one day give ValidFrom = ValidTo rows; decide whether that is allowed.</li>
<li><b>GraphCube keeps current values.</b> Planning attributes on a dimension member are overwritten by the next load; the history belongs in the Delta table <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Deletes</b> (key missing from the source) are not handled here. Add a soft-close branch only if the source is a full snapshot.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I replace the UPDATE plus INSERT transaction with one Delta MERGE over a staged union, so expiring and inserting happen in a single commit and the job is safe to rerun."</p>
<p class="muted">See also: t30-43, t30-18, t17-09</p>`,
    tip: 'Explain the null merge_key trick in one sentence. Being able to say why changed rows appear twice is what convinces an interviewer.'
  },

  't30-45': {
    s: 'Window functions translate almost one for one. SUM over a partition ordered by week with ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW becomes F.sum over a Window with rowsBetween unboundedPreceding and currentRow, and LAG and LEAD become F.lag and F.lead with the same offset and default arguments. The differences are elsewhere: Spark division returns a double, not a truncated integer, LAG gives the previous row and not the previous week if weeks are missing, and an incremental Int3 batch only sees its own rows, so cumulative totals must be computed over the full history in Delta.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>SELECT Item, WeekStart, Qty,
       SUM(Qty) OVER (PARTITION BY Item ORDER BY WeekStart
                      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS CumQty,
       LAG(Qty, 1, 0)  OVER (PARTITION BY Item ORDER BY WeekStart) AS PrevQty,
       LEAD(WeekStart) OVER (PARTITION BY Item ORDER BY WeekStart) AS NextWeek,
       AVG(Qty * 1.0)  OVER (PARTITION BY Item ORDER BY WeekStart
                      ROWS BETWEEN 3 PRECEDING AND CURRENT ROW)    AS Avg4Wk
FROM dbo.Stg_WeeklySales;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import Window, functions as F

w   = Window.partitionBy("Item").orderBy("WeekStart")
run = w.rowsBetween(Window.unboundedPreceding, Window.currentRow)
r4  = w.rowsBetween(-3, Window.currentRow)

out = (input_001
       .withColumn("CumQty",   F.sum("Qty").over(run))
       .withColumn("PrevQty",  F.lag("Qty", 1, 0).over(w))
       .withColumn("NextWeek", F.lead("WeekStart").over(w))
       .withColumn("Avg4Wk",   F.avg("Qty").over(r4))
       .withColumn("ChangePct",
                   F.when(F.col("PrevQty") != 0,
                          (F.col("Qty") - F.col("PrevQty")) / F.col("PrevQty"))))

output_001 = out

# Spark SQL: the T-SQL above runs unchanged, minus dbo. and the * 1.0</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>w</code> is the shared <code>OVER (PARTITION BY Item ORDER BY WeekStart)</code>. LAG and LEAD use it as is; they do not take a frame.</li>
<li><code>run</code> adds the frame. <code>Window.unboundedPreceding</code> and <code>Window.currentRow</code> are the constants for UNBOUNDED PRECEDING and CURRENT ROW.</li>
<li><code>rowsBetween(-3, 0)</code> is ROWS BETWEEN 3 PRECEDING AND CURRENT ROW, a 4-week moving average.</li>
<li><code>F.lag("Qty", 1, 0)</code>: column, offset, default, the same three arguments as T-SQL.</li>
<li><code>F.when(...)</code> without <code>otherwise</code> returns NULL, which avoids divide-by-zero, like <code>NULLIF(PrevQty, 0)</code>.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>Item</th><th>WeekStart</th><th>Qty</th><th>CumQty</th><th>PrevQty</th><th>ChangePct</th></tr>
<tr><td>A</td><td>2026-01-05</td><td>10</td><td>10</td><td>0</td><td>NULL</td></tr>
<tr><td>A</td><td>2026-01-12</td><td>15</td><td>25</td><td>10</td><td>0.5</td></tr>
<tr><td>A</td><td>2026-01-26</td><td>5</td><td>30</td><td>15</td><td>-0.667 (week 19 is missing, sample data)</td></tr>
<tr><td>B</td><td>2026-01-05</td><td>8</td><td>8</td><td>0</td><td>NULL</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Division.</b> In T-SQL, int / int truncates and AVG of an int column returns an int, which is why the <code>* 1.0</code> is there. In Spark, <code>/</code> and <code>avg</code> return a double. Drop the workaround, but round explicitly where the output must match old reports.</li>
<li><b>Default frame.</b> With ORDER BY and no frame, both engines use RANGE UNBOUNDED PRECEDING, so rows that tie on WeekStart are summed together. Always write ROWS.</li>
<li><b>Gaps.</b> Item A has no row for 2026-01-19, so PrevQty for 01-26 is week 12, not week 19. Densify with a calendar first (t30-50) if "previous week" must mean the calendar week.</li>
<li><b>Batch scope.</b> If the transformer only reads this batch's delta, CumQty restarts every batch. Read the history from the Delta table, compute, then keep the rows you need.</li>
<li><b>No partitionBy</b> moves every row to one task and Spark logs a warning. Always partition.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"The window syntax is a straight swap. My checks are: ROWS not RANGE, decimal versus double results, gaps in the time series, and whether the job sees the full history or only today's batch."</p>
<p class="muted">See also: t14-11, t14-03, t30-50</p>`,
    tip: 'Bring up the integer-division difference. It is a real source of mismatches when an old SQL report is rebuilt in Spark.'
  },

  't30-46': {
    s: 'T-SQL PIVOT becomes groupBy on the row keys, then pivot on the column that holds the future column names, ideally with an explicit list of values, then agg. UNPIVOT has no DataFrame method before Spark 3.4, so I use the stack expression in selectExpr, or unpivot and the SQL UNPIVOT clause on 3.4 and later. The Int3 reason to care: customer files often arrive wide, with one column per week or month, while the GraphCube upload wants the long format, one row per item and week. One trap: T-SQL UNPIVOT drops NULLs and stack keeps them.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>-- long to wide
SELECT Item, [W01], [W02], [W03]
FROM  (SELECT Item, WeekCode, Qty FROM dbo.Stg_Forecast) AS src
PIVOT (SUM(Qty) FOR WeekCode IN ([W01], [W02], [W03])) AS p;

-- wide to long
SELECT Item, WeekCode, Qty
FROM   dbo.In_ForecastWide
UNPIVOT (Qty FOR WeekCode IN ([W01], [W02], [W03])) AS u;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import functions as F

# PIVOT: input_001 = long forecast
wide = (input_001.groupBy("Item")
                 .pivot("WeekCode", ["W01", "W02", "W03"])
                 .agg(F.sum("Qty")))

# UNPIVOT: input_002 = wide file, week columns found at runtime
week_cols = [c for c in input_002.columns if c.startswith("W")]
pairs = ", ".join("'{0}', CAST({0} AS DOUBLE)".format(c) for c in week_cols)
long = (input_002
        .selectExpr("Item", "stack({0}, {1}) AS (WeekCode, Qty)".format(len(week_cols), pairs))
        .where("Qty IS NOT NULL"))

# Spark 3.4+ alternative:
# long = input_002.unpivot(["Item"], week_cols, "WeekCode", "Qty")

output_001 = long</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>groupBy("Item")</code> is the set of columns that stay as rows (in T-SQL, whatever is left in the derived table).</li>
<li><code>pivot("WeekCode", [...])</code> is <code>FOR WeekCode IN (...)</code>. Passing the list saves Spark an extra job to find the distinct values and fixes the column order.</li>
<li><code>agg(F.sum("Qty"))</code> is the aggregate inside PIVOT.</li>
<li><code>week_cols</code> is read from the DataFrame, so a file with 52 week columns needs no code change. In T-SQL that took dynamic SQL.</li>
<li><code>stack(n, 'W01', W01, ...)</code> emits n rows per input row from label/value pairs. The CAST makes every value the same type, which stack requires.</li>
<li><code>where("Qty IS NOT NULL")</code> restores the T-SQL UNPIVOT behaviour.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>In_ForecastWide (sample data)</th><th>Long result</th></tr>
<tr><td>Item A, W01 = 10, W02 = 12, W03 = NULL</td><td>(A, W01, 10), (A, W02, 12)</td></tr>
<tr><td>Item B, W01 = 0, W02 = NULL, W03 = 7</td><td>(B, W01, 0), (B, W03, 7)</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>NULLs.</b> T-SQL UNPIVOT drops NULL values; <code>stack</code> and <code>DataFrame.unpivot</code> keep them. Filter, or you load empty cells as rows. Note that 0 is a real value and must stay.</li>
<li><b>Column names.</b> Week codes with dashes or spaces (2026-W01) need back-quoting inside selectExpr, and pivoted column names with dots clash with GraphCube-style names. Rename to safe names first, then rename at the end.</li>
<li><b>Types.</b> T-SQL UNPIVOT also requires matching types, but fails at compile time; stack fails at analysis time with a data type mismatch. Cast first.</li>
<li><b>Which way GraphCube wants it.</b> Uploads are keyed by dimension members, so a week is a row value, not a column. Pivot to wide mostly for error reports or files going back to the customer.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Pivot is groupBy, pivot, agg with the value list given. Unpivot is stack, or unpivot on newer Spark, and I filter NULLs because T-SQL did that for me. Most planning loads go wide to long."</p>
<p class="muted">See also: t14-03, t30-48</p>`,
    tip: 'Mention that building the stack list from df.columns replaces the dynamic SQL you needed for a variable number of week columns.'
  },

  't30-47': {
    s: 'In T-SQL I used TRY_CAST or TRY_CONVERT, which return NULL when a value will not convert, wrote the rows that failed into an error table, and inserted the rest. In Spark 3 with ANSI mode off, a plain CAST already returns NULL on failure, and try_cast exists in Spark SQL for when ANSI mode is on. I flag every row once with an error message and an is_valid value, split on that flag, append the bad rows with the batch id to the error Delta table, and pass the good rows on. Watch empty strings: T-SQL turns them into zero or 1900-01-01, Spark into NULL.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>INSERT INTO dbo.Err_Sales (RecordId, ErrorMsg, RawQty, RawDate, LoadTime)
SELECT RecordId,
       CONCAT_WS('; ',
         CASE WHEN Qty IS NOT NULL AND TRY_CAST(Qty AS decimal(18,4)) IS NULL THEN 'Qty not numeric' END,
         CASE WHEN TRY_CONVERT(date, OrderDate, 112) IS NULL THEN 'OrderDate not yyyyMMdd' END),
       Qty, OrderDate, SYSUTCDATETIME()
FROM dbo.In_Sales
WHERE (Qty IS NOT NULL AND TRY_CAST(Qty AS decimal(18,4)) IS NULL)
   OR TRY_CONVERT(date, OrderDate, 112) IS NULL;

INSERT INTO dbo.Stg_Sales (RecordId, Qty, OrderDate)
SELECT RecordId, TRY_CAST(Qty AS decimal(18,4)), TRY_CONVERT(date, OrderDate, 112)
FROM dbo.In_Sales
WHERE RecordId NOT IN (SELECT RecordId FROM dbo.Err_Sales);</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import functions as F

batch_id = "{{batch.batch_id}}"

typed = (input_001
         .withColumn("Qty_n", F.expr("try_cast(Qty AS DECIMAL(18,4))"))
         .withColumn("OrderDate_d", F.to_date(F.col("OrderDate"), "yyyyMMdd")))

bad_qty  = F.col("Qty").isNotNull() &amp; (F.trim(F.col("Qty")) != "") &amp; F.col("Qty_n").isNull()
bad_date = F.col("OrderDate_d").isNull()

checked = (typed
           .withColumn("error_message",
                       F.concat_ws("; ",
                                   F.when(bad_qty,  F.lit("Qty not numeric")),
                                   F.when(bad_date, F.lit("OrderDate not yyyyMMdd"))))
           .withColumn("is_valid", F.when(F.col("error_message") == "", 1).otherwise(-2))
           .persist())

errors = (checked.where("is_valid = -2")
                 .select("Qty", "OrderDate", "error_message")
                 .withColumn("batch_id", F.lit(batch_id))
                 .withColumn("log_timestamp", F.current_timestamp()))
errors.write.format("delta").mode("append").saveAsTable("IN_Error_Info_Sales")

output_001 = (checked.where("is_valid = 1")
                     .select(F.col("Qty_n").alias("Qty"), F.col("OrderDate_d").alias("OrderDate")))</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>try_cast(... AS DECIMAL(18,4))</code> is TRY_CAST. Inside <code>F.expr</code> it works from Spark 3.2; with ANSI mode off a plain <code>.cast()</code> behaves the same.</li>
<li><code>to_date(col, "yyyyMMdd")</code> is TRY_CONVERT style 112. With ANSI off it returns NULL on a bad string; with ANSI on it raises, so use <code>try_to_timestamp</code> (Spark 3.5+) there.</li>
<li><code>concat_ws</code> skips NULLs, so a clean row gets an empty string. That gives one message listing every problem, the same as the CONCAT_WS above.</li>
<li><code>is_valid</code> 1 / -2 follows the EKG habit (-1 warning, -2 error). Flagging once and splitting with two filters avoids the NOT IN subquery.</li>
<li><code>persist()</code> stops Spark from recomputing the checks for each of the two writes.</li>
<li>The error table name and columns are illustrative; generated EKG pipelines write to IN_Error_Info / ODM_Error_Info with their own columns <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>Qty (raw, sample data)</th><th>OrderDate (raw)</th><th>Result</th></tr>
<tr><td>'12.5'</td><td>'20260310'</td><td>valid: 12.5000, 2026-03-10</td></tr>
<tr><td>'1,200'</td><td>'20260311'</td><td>error: Qty not numeric</td></tr>
<tr><td>'7'</td><td>'2026-13-01'</td><td>error: OrderDate not yyyyMMdd</td></tr>
<tr><td>''</td><td>'20260312'</td><td>valid, Qty NULL (T-SQL TRY_CAST to int would give 0)</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Empty strings.</b> In T-SQL, <code>TRY_CAST('' AS int)</code> is 0 and <code>TRY_CAST('' AS date)</code> is 1900-01-01. Spark gives NULL. Old reports that showed zeros will now show blanks.</li>
<li><b>ANSI mode.</b> Spark 3 defaults to non-ANSI (silent NULLs); Spark 4 defaults to ANSI (errors). Write <code>try_cast</code> explicitly so the code means the same on both.</li>
<li><b>NULL vs failed.</b> A NULL source and a failed cast both end up NULL. Test the raw column too, as <code>bad_qty</code> does.</li>
<li><b>The customer sees errors as files.</b> In EKG, rejected rows also go back to SFTP under <code>ERROR/&lt;yyyyMMdd&gt;/&lt;batch_id&gt;/&lt;entity&gt;/</code>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I flag every row once with is_valid and an error message, split on the flag, and append the bad rows with the batch id. And I warn the team that empty strings become NULL, not zero."</p>
<p class="muted">See also: t30-16, t14-16, t30-28</p>`,
    tip: 'The empty string becoming 0 in T-SQL but NULL in Spark is a concrete, memorable difference. Use it.'
  },

  't30-48': {
    s: 'In SQL Server I read a config table in a cursor, concatenated a statement per row with QUOTENAME and ran it with sp_executesql. In Int3 most of that moves into parameters: values from a Runtime ParamSet are substituted into the code as double curly braces alias dot name before it runs, a list parameter can feed an IN filter, and an iterator parameter runs the same pipeline once per dictionary, like a Foreach loop over the config rows. When the config really is a table, I read it inside PySpark, loop in Python, validate identifiers with a regex as my QUOTENAME, and build DataFrame calls rather than SQL strings.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>DECLARE @tbl sysname, @cols nvarchar(max), @sql nvarchar(max);
DECLARE c CURSOR FOR
  SELECT SourceTable, ColumnList FROM dbo.Etl_Config WHERE IsActive = 1;
OPEN c; FETCH NEXT FROM c INTO @tbl, @cols;
WHILE @@FETCH_STATUS = 0
BEGIN
  SET @sql = N'INSERT INTO stg.' + QUOTENAME(@tbl) +
             N' SELECT ' + @cols + N' FROM src.' + QUOTENAME(@tbl) +
             N' WHERE LoadDate = @d AND Region IN (SELECT value FROM STRING_SPLIT(@r, '',''))';
  EXEC sp_executesql @sql, N'@d date, @r nvarchar(200)', @d = @LoadDate, @r = @Regions;
  FETCH NEXT FROM c INTO @tbl, @cols;
END
CLOSE c; DEALLOCATE c;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>import re
from pyspark.sql import functions as F

spark.sql("USE ekg_schema_{{o9.tenantname}}")
load_date = "{{o9.currentdate}}"          # YYYYMMDD, system parameter
regions   = "{{Load.RegionList}}"         # Runtime ParamSet, alias Load, e.g. NA,EU

ident = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
region_list = [x.strip() for x in regions.split(",") if x.strip()]

cfg = spark.table("Etl_Config").where("IsActive = true").collect()   # small table only

for r in cfg:
    cols = [c.strip() for c in r.ColumnList.split(",")]
    if not ident.match(r.SourceTable) or not all(ident.match(c) for c in cols):
        raise ValueError("Bad identifier in Etl_Config for " + str(r.SourceTable))
    df = (spark.table("In_" + r.SourceTable)
               .where(F.col("LoadDate") == F.to_date(F.lit(load_date), "yyyyMMdd"))
               .where(F.col("Region").isin(region_list))
               .select(*cols))
    df.write.format("delta").mode("overwrite").saveAsTable("Stg_" + r.SourceTable)
    print("Loaded Stg_" + r.SourceTable, df.count())</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>{{o9.currentdate}}</code> and <code>{{Load.RegionList}}</code> are replaced as text before Python starts, the way an SSIS expression is evaluated before a task runs. You attach the Runtime ParamSet to the orchestrator with an alias (here Load) and it is available to connected pipelines.</li>
<li>The cursor becomes <code>collect()</code> plus a Python <code>for</code> loop. That is fine for a config table of tens of rows; never collect real data.</li>
<li><code>ident</code> is your QUOTENAME: identifiers that do not match are rejected, so a bad config row cannot inject SQL.</li>
<li>Values (date, regions) never go into a SQL string. <code>isin</code> and <code>F.lit</code> are the parameter markers of sp_executesql. On Spark 3.4+ you can also call <code>spark.sql(query, args={...})</code> with named markers; the tenant Spark version is <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>Etl_Config (sample data)</th><th>Runtime params</th><th>Result</th></tr>
<tr><td>Customer, "CustomerCode,Name,Region", active</td><td rowspan="3">currentdate 20260315, RegionList NA,EU</td><td>Stg_Customer: NA and EU rows of 2026-03-15</td></tr>
<tr><td>Item, "ItemCode,Family,Region", active</td><td>Stg_Item loaded the same way</td></tr>
<tr><td>Price, "ItemCode;DROP TABLE x", active</td><td>run fails with "Bad identifier", nothing executed</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>Substitution is text, not binding.</b> A parameter value lands in the code as typed. Quote it as a Python string and parse it; do not paste it into SQL.</li>
<li><b>Curly braces.</b> Python f-strings use <code>{{</code> too. Read the o9 placeholder into a plain variable first and keep it out of f-strings, as here <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Iterator vs loop.</b> An iterator parameter (a list of dictionaries) makes Int3 run the same flow once per entry, as separate DAGs, with separate logs and reruns. A Python loop is one task: one failure stops the rest. Use iterators when each entity should succeed or fail alone.</li>
<li><b>List to string.</b> For list parameters (for example from an action button) the helper <code>o9_tocsvstring</code> turns the list into a string you can parse or put into an IBPL filter.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Dynamic SQL becomes parameters plus DataFrame code. Values come from param sets and are used as values, identifiers are whitelisted, and when each entity should fail on its own I use an iterator instead of a loop."</p>
<p class="muted">See also: t30-08, t30-20, t05-03</p>`,
    tip: 'Say the words SQL injection and whitelist. Interviewers expect someone with dynamic SQL experience to bring it up.'
  },

  't30-49': {
    s: 'In T-SQL I read the last loaded timestamp from a watermark table, loaded rows with ModifiedAt greater than it and up to the new maximum, and updated the watermark in the same transaction. In Int3 there is no multi-table transaction, so I write the data first with an idempotent MERGE, then append the new watermark row with the batch id. If the run dies in between, the rerun just processes the same window again. The platform also has a system parameter for the last successful execution date of the pipeline, but that is a run time, not a data time, so I prefer a watermark stored in Delta.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>DECLARE @from datetime2 = (SELECT LastLoadedAt FROM dbo.Etl_Watermark WHERE TableName = 'Sales');
DECLARE @to   datetime2 = (SELECT MAX(ModifiedAt) FROM src.Sales);

BEGIN TRAN;
  INSERT INTO stg.Sales
  SELECT * FROM src.Sales WHERE ModifiedAt &gt; @from AND ModifiedAt &lt;= @to;

  UPDATE dbo.Etl_Watermark SET LastLoadedAt = @to WHERE TableName = 'Sales';
COMMIT;</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from datetime import timedelta
from pyspark.sql import Window, functions as F

spark.sql("USE ekg_schema_{{o9.tenantname}}")
batch_id = "{{batch.batch_id}}"

wm = spark.sql("""SELECT COALESCE(MAX(LastLoadedAt), TIMESTAMP'1900-01-01 00:00:00') AS wm
                  FROM Etl_Watermark WHERE TableName = 'Sales'""").first()["wm"]
lookback = wm - timedelta(hours=2)          # re-read a small overlap for late rows

new_rows = spark.table("IN_Sales").where(F.col("ModifiedAt") &gt; F.lit(lookback)).persist()
hi = new_rows.agg(F.max("ModifiedAt")).first()[0]

if hi is None:
    print("No new Sales rows after", wm)
else:
    w = Window.partitionBy("OrderId", "LineNo").orderBy(F.col("ModifiedAt").desc())
    (new_rows.withColumn("rn", F.row_number().over(w))
             .where("rn = 1").drop("rn")
             .createOrReplaceTempView("sales_new_v"))
    spark.sql("""
      MERGE INTO ODM_Sales t
      USING sales_new_v s
      ON t.OrderId = s.OrderId AND t.LineNo = s.LineNo
      WHEN MATCHED AND s.ModifiedAt &gt; t.ModifiedAt THEN UPDATE SET *
      WHEN NOT MATCHED THEN INSERT *""")

    (spark.createDataFrame([("Sales", hi, batch_id)], "TableName string, LastLoadedAt timestamp, batch_id string")
          .withColumn("written_at", F.current_timestamp())
          .write.format("delta").mode("append").saveAsTable("Etl_Watermark"))</code></pre>
<p><b>Line by line</b></p>
<ul>
<li>The first query is <code>@from</code>. <code>COALESCE</code> with an old date makes the first run a full load.</li>
<li><code>lookback</code> re-reads a small overlap. Because the write is a MERGE, rows read twice do not duplicate.</li>
<li><code>hi</code> is <code>@to</code>, taken from the rows actually read, not from the source at a different moment.</li>
<li>The ROW_NUMBER step keeps one row per key, because MERGE fails if two source rows match the same target row. <code>UPDATE SET *</code> and <code>INSERT *</code> map columns by name, so the view must carry the target columns, which is why <code>rn</code> is dropped first.</li>
<li>The watermark is appended, not updated: MAX picks the latest, and the table doubles as an audit trail, similar to the BatchDetailsNew inserts in generated EKG code.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>IN_Sales row (sample data)</th><th>ModifiedAt</th><th>Watermark 2026-03-14 22:00</th></tr>
<tr><td>Order 1, line 1</td><td>2026-03-14 21:30</td><td>re-read by the 2 h overlap, MERGE skips it (not newer)</td></tr>
<tr><td>Order 2, line 1</td><td>2026-03-15 01:10</td><td>inserted</td></tr>
<tr><td>Order 1, line 2</td><td>2026-03-15 03:45</td><td>inserted; new watermark = 2026-03-15 03:45</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>No shared transaction.</b> Delta commits per table. Order the writes (data, then watermark) and make the data write idempotent so a rerun is safe (see t30-25).</li>
<li><b>Run time is not data time.</b> <code>{{o9.pipelinelastsuccessexecdate}}</code> gives the last successful run of the pipeline. Source rows stamped by a different clock, or arriving late, can fall before it. Its exact format is <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Time zones.</b> Spark compares timestamps in the session time zone; make sure the source ModifiedAt and the watermark use the same one.</li>
<li><b>Files are often already deltas.</b> Many Int3 feeds arrive as delta files on SFTP, with no timestamp to filter. Then incremental means net change against a snapshot (t14-17), not a watermark.</li>
<li><b>Deletes are invisible</b> to a ModifiedAt watermark, the same as in SQL Server without CDC.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I keep the watermark in a Delta control table, write the data with a MERGE first and the watermark second, and read a small overlap. Without a transaction, idempotency is what makes the rerun safe."</p>
<p class="muted">See also: t30-36, t16-06, t16-10</p>`,
    tip: 'Explain why the order of the two writes matters when there is no transaction. That is the part an interviewer wants to hear.'
  },

  't30-50': {
    s: 'In SQL Server I built a date table with a recursive CTE or a numbers table and DATEADD, then DATEPART and DATENAME for the attributes, and had to watch DATEFIRST for week starts. In Spark one line does the rows: explode over sequence of a start and end date. Then withColumn adds the key, year, month, ISO week with weekofyear, and a Monday week start with date_trunc week. But in o9 the planning calendar already exists as the Time dimension in the tenant, so for anything that touches GraphCube I take weeks from that dimension and build my own calendar only as a helper, for example to fill gaps.',
    a: `<p><b>The T-SQL</b></p>
<pre><code>SET DATEFIRST 1;   -- Monday
DECLARE @start date = '2024-01-01', @end date = '2026-12-31';
WITH d AS (
  SELECT @start AS dt
  UNION ALL
  SELECT DATEADD(day, 1, dt) FROM d WHERE dt &lt; @end
)
INSERT INTO dbo.Dim_Date (DateKey, [Date], [Year], [Month], WeekStart, IsoWeek, DayName)
SELECT CONVERT(int, FORMAT(dt, 'yyyyMMdd')), dt, YEAR(dt), MONTH(dt),
       DATEADD(day, 1 - DATEPART(weekday, dt), dt),
       DATEPART(iso_week, dt), DATENAME(weekday, dt)
FROM d
OPTION (MAXRECURSION 0);</code></pre>
<p><b>In Int3 (PySpark / Spark SQL)</b></p>
<pre><code>from pyspark.sql import functions as F

spark.sql("USE ekg_schema_{{o9.tenantname}}")

cal = (spark.sql("""SELECT explode(sequence(DATE'2024-01-01', DATE'2026-12-31', INTERVAL 1 DAY)) AS Date""")
       .withColumn("DateKey",   F.date_format("Date", "yyyyMMdd").cast("int"))
       .withColumn("Year",      F.year("Date"))
       .withColumn("Month",     F.month("Date"))
       .withColumn("WeekStart", F.date_trunc("week", F.col("Date")).cast("date"))   # Monday
       .withColumn("IsoWeek",   F.weekofyear("Date"))
       .withColumn("IsoYear",   F.year(F.date_add(F.col("WeekStart"), 3)))
       .withColumn("WeekStartSun", F.date_sub(F.next_day(F.col("Date"), "Sun"), 7))
       .withColumn("DayName",   F.date_format("Date", "EEEE")))

cal.write.format("delta").mode("overwrite").saveAsTable("Util_Calendar")

# Densify: every Item x every week, so LAG means "previous calendar week" (t30-45)
weeks = cal.select("WeekStart").distinct()
grid  = input_001.select("Item").distinct().crossJoin(weeks)
dense = (grid.join(input_001, ["Item", "WeekStart"], "left")
             .fillna(0, subset=["Qty"]))
output_001 = dense</code></pre>
<p><b>Line by line</b></p>
<ul>
<li><code>sequence(start, end, INTERVAL 1 DAY)</code> builds an array of dates and <code>explode</code> turns it into rows: the recursive CTE in one expression, with no MAXRECURSION.</li>
<li><code>date_format(..., "yyyyMMdd").cast("int")</code> is the CONVERT/FORMAT smart key.</li>
<li><code>date_trunc("week", ...)</code> always goes back to Monday. No DATEFIRST setting can change it.</li>
<li><code>weekofyear</code> is the ISO-8601 week, like <code>DATEPART(iso_week)</code>. The ISO year is the year of that week's Thursday, hence <code>date_add(WeekStart, 3)</code>.</li>
<li><code>date_sub(next_day(Date, "Sun"), 7)</code> gives the Sunday on or before the date, for Sunday-start weeks.</li>
<li><code>EEEE</code> is the full day name, like DATENAME(weekday).</li>
<li>The crossJoin builds the full Item x week grid. Keep it to the items and weeks you need; it grows fast.</li>
</ul>
<p><b>Sample data</b></p>
<table>
<tr><th>Date (sample data)</th><th>DateKey</th><th>WeekStart</th><th>IsoWeek / IsoYear</th><th>WeekStartSun</th></tr>
<tr><td>2026-01-01 (Thu)</td><td>20260101</td><td>2025-12-29</td><td>1 / 2026</td><td>2025-12-28</td></tr>
<tr><td>2026-01-04 (Sun)</td><td>20260104</td><td>2025-12-29</td><td>1 / 2026</td><td>2026-01-04</td></tr>
<tr><td>2024-12-30 (Mon)</td><td>20241230</td><td>2024-12-30</td><td>1 / 2025</td><td>2024-12-29</td></tr>
</table>
<p><b>Where the translation breaks</b></p>
<ul>
<li><b>DATEFIRST is gone.</b> T-SQL weekday numbers depend on a session setting. Spark <code>dayofweek</code> is fixed (1 = Sunday) and <code>date_trunc</code> is fixed to Monday. Port week logic explicitly.</li>
<li><b>Year vs ISO year.</b> 2024-12-30 is ISO week 1 of 2025. Grouping by <code>Year</code> with <code>IsoWeek</code> splits that week in two.</li>
<li><b>The tenant already has a calendar.</b> In o9 the Time dimension (Day, Week, Month and so on) is part of the planning model; the case study loads it as Dimension.Time.csv and uses it to roll day data up to week. Use it for anything loaded to GraphCube, because the planning week or a fiscal calendar may not be ISO.</li>
<li><b>current_date()</b> follows the Spark session time zone. For "today" in a batch, prefer the <code>{{o9.currentdate}}</code> parameter so every task uses the same date.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"sequence plus explode replaces the recursive CTE, and date_trunc week replaces the DATEFIRST arithmetic. But I join to the tenant Time dimension for planning weeks, and only build my own calendar for helpers like filling gaps."</p>
<p class="muted">See also: t14-03, t30-45, t16-08</p>`,
    tip: 'Say that you would reuse the tenant Time dimension instead of inventing weeks. It shows you think about the planning model, not just the SQL.'
  }
});
