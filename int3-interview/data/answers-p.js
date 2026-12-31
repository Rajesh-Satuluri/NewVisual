window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ===== t14: PySpark, Spark SQL & Python (scenarios) ===== */
  't14-13': {
    s: 'A join multiplies rows when the right side has more than one row per join key, so each input row matches several mapping rows. I prove it by grouping the mapping on the join key with count greater than 1, then fix the cause: dedupe the mapping by an agreed rule, add the missing key column, or filter to the current effective row. Then I add a uniqueness check so the job fails loudly next time.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is the mapping meant to be one-to-one (customer code to o9 code), or can one code legitimately map to several targets (for example per location or per source system)?</li>
<li>Does the mapping keep history (valid-from / valid-to rows) or several versions per code?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Compare counts before and after the join in the Task Logs (log both). Output count bigger than input on a left join always means duplicate keys on the right side.</li>
<li>In Data Explorer, find the offending keys: <code>SELECT cust_item, COUNT(*) FROM mapping GROUP BY cust_item HAVING COUNT(*) &gt; 1</code>.</li>
<li>Look at why they repeat. Common causes:
  <ul>
  <li>true duplicate rows (the file was appended twice, or the mapping table was loaded in Append mode)</li>
  <li>keys that differ only by spaces or case, which become equal after you trim and upper-case them</li>
  <li>a partial join key: the mapping is per location or per source, but you joined on the item only</li>
  <li>history rows: you joined without filtering to the current version</li>
  </ul></li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Join on the full business key, or filter the mapping to the active row.</li>
<li>If duplicates are just noise, dedupe the mapping with a clear rule (latest updated wins), not with a blind <code>dropDuplicates()</code>.</li>
<li>If the duplicates conflict (same code, two different targets), don't guess. Send those keys to an error output and ask the mapping owner to fix the master.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Add a guard that fails the step if the mapping key is not unique.</li>
<li>If the mapping is an EKG IN/ODM table, set its key columns and a Duplicate Data Handling option (for example Reject All Duplicates, so conflicting rows are reported instead of loaded).</li>
<li>Load mapping tables with Overwrite, not Append.</li>
</ul>
<p><b>Example</b></p>
<pre><code>from pyspark.sql import functions as F
from pyspark.sql import Window

data = input_001
mp = (input_002
      .withColumn("cust_item", F.upper(F.trim("cust_item")))
      .filter(F.col("is_active") == 1))

dups = mp.groupBy("cust_item").agg(F.countDistinct("o9_item").alias("n")).filter("n &gt; 1")
if dups.limit(1).count() &gt; 0:
    logger.warning(dups.limit(20).toPandas().to_string())
    raise RuntimeError("Mapping has conflicting targets for some keys")

w = Window.partitionBy("cust_item").orderBy(F.col("updated_ts").desc())
mp1 = mp.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

out = data.withColumn("cust_item", F.upper(F.trim("cust_item"))).join(F.broadcast(mp1), "cust_item", "left")
assert out.count() == data.count(), "join changed the row count"
output_001 = out</code></pre>
<p>See also the basic mapping answer in this topic; this one is about the row explosion itself.</p>`,
    tip: 'Say the rule out loud: a left join can only grow when the right side has duplicate keys. Then show you would ask the business which duplicate is right instead of silently picking one.'
  },
  't14-14': {
    s: 'I first confirm it is skew: in the Spark logs or UI one task in a stage runs far longer and reads far more shuffle data than the rest. Then I try the cheap fixes in order: broadcast the small side, make sure AQE skew join is on in the Spark param set, filter out null or junk keys, and only if that is not enough, salt the hot dealer key or process the big dealer separately.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it slow in a join, an aggregation, a window or the write?</li>
<li>Is the big dealer real data, or is it a null / default key (blank dealer, "UNKNOWN") collecting junk rows?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs: add timestamps around each step to find the slow step.</li>
<li>Spark logs / Cluster Job Details: in the slow stage, look for one or two tasks that take minutes while the rest take seconds, or a large shuffle read on one task. That is skew. Even slowness everywhere is a sizing problem, not skew.</li>
<li>Check the key distribution: <code>df.groupBy("dealer").count().orderBy(F.desc("count")).show(10)</code>.</li>
</ol>
<p><b>Fix, cheapest first</b></p>
<ol>
<li><b>Broadcast</b> the other side if it is small (dealer or part master). No shuffle, no skew. The auto-broadcast threshold can be set to -1 in a Spark param set, so give an explicit hint.</li>
<li><b>AQE skew join</b>: the Spark param set can enable adaptive query execution and skewJoin. Spark then splits oversized partitions in sort-merge joins by itself.</li>
<li><b>Remove junk keys</b>: filter or route null and default dealers before the join.</li>
<li><b>Salt</b> the hot key: spread the big dealer over N sub-keys and copy the small side N times.</li>
<li><b>Split the work</b>: process the hot dealer in its own branch (or its own iterator run) and union the results.</li>
<li>For skewed <b>writes</b>, repartition by more than the dealer column, or set maxRecordsPerFile.</li>
</ol>
<p><b>Prevent</b></p>
<ul>
<li>Use a bigger Spark param set only after fixing the skew. More executors don't help a single slow task.</li>
<li>Log the top keys per run, so growth of one dealer is visible early.</li>
</ul>
<p><b>Example: salted join</b></p>
<pre><code>from pyspark.sql import functions as F

N = 16                       # number of salt buckets
facts = input_001            # big, skewed on dealer
dlr   = input_002            # medium-sized, one row per dealer + part

facts_s = facts.withColumn("salt", (F.rand() * N).cast("int"))
dlr_s = dlr.withColumn("salt", F.explode(F.array(*[F.lit(i) for i in range(N)])))

joined = facts_s.join(dlr_s, ["dealer", "part", "salt"], "left").drop("salt")
output_001 = joined</code></pre>
<p><b>Salted aggregation</b> (two steps):</p>
<pre><code>part = (facts.withColumn("salt", (F.rand() * N).cast("int"))
        .groupBy("dealer", "part", "salt").agg(F.sum("qty").alias("q")))
total = part.groupBy("dealer", "part").agg(F.sum("q").alias("qty"))</code></pre>
<p>Typical AQE settings (general Spark): <code>spark.sql.adaptive.enabled=true</code>, <code>spark.sql.adaptive.skewJoin.enabled=true</code>.</p>`,
    tip: 'Start with how you would prove it is skew (one long task), then go from the cheapest fix to salting. Jumping straight to "increase executors" is the answer interviewers want to hear you reject.'
  },
  't14-15': {
    s: 'I use row_number over a window partitioned by the business key and ordered by the event timestamp descending, with a tie-breaker such as the file name or sequence number, and keep row 1. If the latest record is a delete flag I drop the key. If late records can arrive in later runs, I MERGE into the target only when the incoming timestamp is newer.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What is the key (item + location, order + line) and which column decides "latest": the business event time or the extract time?</li>
<li>Can two rows have the same timestamp? Is there a delete or status flag?</li>
<li>Is this a one-off dedupe within the file, or must the target keep the latest across many runs (late-arriving records)?</li>
</ul>
<p><b>Diagnose (data checks before coding)</b></p>
<ul>
<li>Count rows per key and rows with a null or unparsable timestamp.</li>
<li>Check ties: <code>GROUP BY key, ts HAVING COUNT(*) &gt; 1</code>. Without a tie-breaker, the "latest" row can change between runs.</li>
</ul>
<p><b>Fix: the code</b></p>
<pre><code>from pyspark.sql import functions as F
from pyspark.sql import Window

keys = ["item", "location"]
df = (input_001
      .withColumn("event_ts", F.to_timestamp("event_ts", "yyyy-MM-dd HH:mm:ss"))
      .filter(F.col("event_ts").isNotNull()))

w = Window.partitionBy(*keys).orderBy(
        F.col("event_ts").desc(),
        F.col("source_file").desc(),      # tie-breaker 1
        F.col("seq_no").desc())           # tie-breaker 2

ranked = df.withColumn("rn", F.row_number().over(w))
latest = ranked.filter("rn = 1").drop("rn")
latest = latest.filter(F.col("record_status") != "D")   # latest is a delete: drop key
output_001 = latest</code></pre>
<p><b>Across runs (late data):</b> merge into a Delta table and only overwrite when the incoming row is newer.</p>
<pre><code>latest.createOrReplaceTempView("latest_v")
spark.sql("""
MERGE INTO odm_item_loc_latest t
USING latest_v s
ON t.item = s.item AND t.location = s.location
WHEN MATCHED AND s.event_ts &gt; t.event_ts THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *
""")</code></pre>
<p>Alternative without a window (Spark 3.3+): <code>groupBy(keys).agg(F.max_by("qty", "event_ts"))</code>. Fine for one or two columns; the window is clearer for whole rows.</p>
<p><b>Prevent</b></p>
<ul>
<li>Write rows that lost the ranking, or had no timestamp, to an error table when the business wants to see them. EKG has the same idea in Duplicate Data Handling ("Reject All Duplicates Except 1").</li>
<li>Log counts: input rows, keys, rows dropped as older, rows dropped as deletes.</li>
</ul>
<p>See also the simpler dedupe answer in this topic; the extras here are the tie-breaker, the delete flag and late data.</p>`,
    tip: 'The tie-breaker is what separates a senior answer: without it the result is not deterministic, and reruns can load a different row.'
  },
  't14-16': {
    s: 'I first find out which formats really occur and whether any are ambiguous, like 03/04/2024. Then I parse with a list of explicit patterns and take the first that works with coalesce, under the strict Spark 3 parser. Rows that still fail go to an error output, never silently to null. The real fix is to agree one format with the source, for example by fixing it in the source query.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which formats occur, and from which source or country? Profile a sample.</li>
<li>Is anything ambiguous? 03/04/2024 can be 3 April or 4 March. Code cannot decide that per row; the source must tell you, per feed or per region.</li>
<li>Is the source a database (fix it in the query) or a file you cannot change?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Profile: group by the "shape" of the value to see each format and its count.</li>
<li>In EKG, IN-layer datatype check errors show up in the error tables and in Error Analytics (field and reason). A spike there after a source change usually means a new date format.</li>
</ol>
<pre><code>df.groupBy(F.regexp_replace("order_date", "[0-9]", "9").alias("shape")).count().show()</code></pre>
<p><b>Fix</b></p>
<pre><code>from pyspark.sql import functions as F

spark.conf.set("spark.sql.legacy.timeParserPolicy", "CORRECTED")

raw = F.trim(F.col("order_date"))
fmts = ["yyyy-MM-dd", "yyyyMMdd", "dd-MMM-yyyy", "M/d/yyyy", "yyyy-MM-dd HH:mm:ss"]

parsed = F.coalesce(*[F.to_date(raw, f) for f in fmts])

# Excel serial numbers (5 digits, for example 45351)
excel = F.when(raw.rlike("^[0-9]{5}$"),
               F.expr("date_add(DATE'1899-12-30', cast(trim(order_date) as int))"))

df = input_001.withColumn("order_dt", F.coalesce(parsed, excel))

bad = df.filter(F.col("order_dt").isNull() &amp; raw.isNotNull() &amp; (raw != ""))
output_001 = df.filter(F.col("order_dt").isNotNull() | raw.isNull() | (raw == ""))
output_002 = bad.withColumn("error_reason", F.lit("Unparsable date"))</code></pre>
<p>Notes on the code (general Spark behaviour):</p>
<ul>
<li>With the CORRECTED parser and ANSI mode off, <code>to_date</code> returns null when a pattern doesn't match, so coalesce tries the next one. With ANSI mode on, a failed parse raises an error instead.</li>
<li>Order the patterns from most to least specific. Put only one of dd/MM and MM/dd in the list for a given feed.</li>
<li>Use <code>M/d/yyyy</code>, not <code>MM/dd/yyyy</code>, to accept both 3/5/2024 and 03/05/2024.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>For Snowflake sources, set the session timezone and output format in a preaction, or <code>TO_VARCHAR(col, 'YYYY-MM-DD')</code> in the query, so the format is fixed at the source.</li>
<li>In EKG, the field metadata includes a date-time format per field; keep it in step with the agreed format.</li>
<li>Document the format in the interface contract and alert when the bad-date count goes above a threshold.</li>
</ul>`,
    tip: 'Mention the ambiguous dd/MM vs MM/dd case yourself. It shows you know some problems are solved by agreement with the source, not by clever code.'
  },
  't14-17': {
    s: 'I keep last week\'s result as a snapshot Delta table, not just a file in the archive. I full-outer-join this week and last week on the business key and compare a hash of the non-key columns. That gives inserts, updates and deletes with a change-type column. I output only those rows, and refresh the snapshot only after the downstream load has succeeded.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What is the key, and which columns count as a change? Audit columns like extract timestamp must be left out, or every row looks changed.</li>
<li>How must deletes be sent: a D flag, or (for GraphCube) a row with null values so the value is cleared?</li>
<li>Where is "last week": an archived file, or a snapshot of what was actually loaded? The snapshot of what was loaded is the safer baseline.</li>
</ul>
<p><b>Diagnose (before trusting the output)</b></p>
<ul>
<li>Both sides must be unique on the key. Check it first, or the join multiplies rows.</li>
<li>Normalise both sides the same way: trim, case, number scale, date format. Otherwise "1.0" vs "1" shows up as a change.</li>
</ul>
<p><b>Fix: the code</b></p>
<pre><code>from pyspark.sql import functions as F

keys = ["dealer", "part"]
vals = ["qty", "status", "uom"]

def prep(df):
    norm = [F.coalesce(F.trim(F.col(c).cast("string")), F.lit("~null~")) for c in vals]
    return df.select(*keys, *vals).withColumn("h", F.sha2(F.concat_ws("||", *norm), 256))

cur  = prep(input_001)                          # this week
prev = prep(spark.table("snap_dealer_part"))    # last loaded week

j = cur.alias("c").join(prev.alias("p"), keys, "full_outer")

change = (F.when(F.col("p.h").isNull(), "I")
           .when(F.col("c.h").isNull(), "D")
           .when(F.col("c.h") != F.col("p.h"), "U"))

out = (j.withColumn("change_type", change)
        .filter(F.col("change_type").isNotNull())
        .select(*keys, *[F.col("c." + v).alias(v) for v in vals], "change_type"))

output_001 = out</code></pre>
<ul>
<li>The coalesce to a marker matters: <code>concat_ws</code> skips nulls, so without it a value going from "A" to null might not change the hash.</li>
<li>For deletes the value columns come out null (the current side is missing). That is exactly the null row GraphCube needs to clear the cell, as the net-change LSU pipelines in a real project do.</li>
<li>Quick alternative when you only need new or changed rows: <code>cur.exceptAll(prev)</code> (see the full-row change-set answer in this topic).</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Overwrite the snapshot only after the load succeeded. If the load fails and the snapshot was already replaced, the next run sees no change and the update is lost.</li>
<li>Log counts per change type. A sudden flood of updates usually means a format change, not real changes.</li>
<li>Delta time travel (<code>VERSION AS OF</code>) can help to rebuild a lost baseline, if retention allows.</li>
</ul>`,
    tip: 'Name the two classic bugs yourself: audit columns making every row look changed, and refreshing the baseline before the load succeeded.'
  },

  /* ===== t15: Source systems (scenarios) ===== */
  't15-09': {
    s: 'I first find where the 40 minutes go: the Snowflake query, the transfer, or the Spark write, using timestamps in the Task Logs and the Snowflake query history. Most wins come from pulling less data (push filters and only needed columns into the query, or an incremental window), running views in parallel with an iterator, not re-running the query with extra count calls, and right-sizing the Snowflake warehouse and the Spark param set.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it one big view, or many views pulled one after another?</li>
<li>Has it always taken 40 minutes, or did it grow suddenly (data growth, a changed view, a busy warehouse)?</li>
<li>What is the time budget, and do we really need a full pull every run?</li>
</ul>
<p><b>Diagnose, in order</b></p>
<ol>
<li><b>Monitor Logs</b>: task durations. Is it one task, or many iterations queuing one after the other?</li>
<li><b>Task Logs</b>: log timestamps before the read, after the read, after the write, and the row count. That splits Snowflake time from Spark time.</li>
<li><b>Snowflake query history</b> (with the source team): query duration, queued time, bytes scanned. A complex view or a small busy warehouse shows up here.</li>
<li><b>Transformer Pools</b>: are iterations waiting for a slot? That looks like slowness but is queuing.</li>
<li><b>Spark logs / Cluster Job Details</b>: is the write stage slow, or executors short of memory?</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li><b>Pull less</b>: select only needed columns, push date windows into the query, and pull only changed entities. One real intra-day batch pulls only the dealers that the freshness signal says have new data.</li>
<li><b>Parallelise</b>: one iterator run per view (a list of query definitions in a parameter), with pool limits so Snowflake and Spark are not overloaded.</li>
<li><b>Don't re-run the query</b>: every action on a Snowflake-backed DataFrame (each <code>count()</code>, <code>show()</code>) can run the query again in Snowflake. Write first, then count the landed parquet.</li>
<li><b>Size</b>: a larger Snowflake warehouse for the pull window (customer cost, agree it), and a larger Spark param set for wide or large views.</li>
<li><b>Write efficiently</b>: no repartition before the write; cap file size with <code>maxRecordsPerFile</code>.</li>
</ul>
<p><b>Example</b></p>
<pre><code>q = """SELECT dealer, part, qty, extract_ts
       FROM inventory_v
       WHERE extract_ts &gt;= '{start_ts}' AND dealer IN ({dealer_list})"""

df = (spark.read.format("net.snowflake.spark.snowflake")
      .options(**sf_options)
      .option("query", q)
      .load())

df.write.mode("overwrite").option("maxRecordsPerFile", 2000000).parquet(out_path)
cnt = spark.read.parquet(out_path).count()     # count the files, not Snowflake
logger.warning(f"rows landed: {cnt}")</code></pre>
<p><b>Prevent</b>: log duration and row count per view every run, and alert when a view takes much longer than its usual time.</p>`,
    tip: 'Say "I measure before I tune" and split the time into Snowflake, transfer and Spark. The repeated count() re-running the query is a detail that shows real hands-on experience.'
  },
  't15-10': {
    s: 'I schedule the transfer at the normal arrival time and let the mandatory SFTP source node poll. I set the remote polling timeout to cover the 2-hour window, so the task waits and only fails after that. On failure, the alert email on the orchestrator fires, plus an event-triggered email pipeline that tells the business which file is missing. I also add a done-file check so we never read a half-written file.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What happens when the file never comes: skip the feed and keep last cycle's data, or stop the batch? That decides whether the node is mandatory or optional.</li>
<li>Does the sender write a trigger or done file, or rename the file when it is complete?</li>
<li>Who gets the alert, and is there a "warn at 1 hour" requirement as well as "fail at 2 hours"?</li>
</ul>
<p><b>Design</b></p>
<ol>
<li><b>Schedule</b>: a timer trigger (cron in UTC) at the usual arrival time.</li>
<li><b>Wait</b>: keep the SFTP source node <b>mandatory</b>. When the file is missing, the data transfer polls; the task shows as deferred and the logs show "Retry on Failure". The default is a 10-second interval for 3600 seconds (about an hour).</li>
<li><b>Extend the wait</b>: the polling interval and timeout come from the Source_Remote_Polling_Config workspace parameter. Set the timeout above 7200 seconds (with a buffer) and the interval to something like 60 seconds. It is a workspace parameter, so check the effect on other transfers in the same workspace <em class="uv">(a per-node override is not in the source docs, verify)</em>.</li>
<li><b>Read only complete files</b>: point the node at the done file, or check it first, then pull the data file.</li>
<li><b>Alert on failure</b>:
  <ul>
  <li>Trigger Alert Email on the orchestrator (Notification Settings, on failure). Recipients come from the workspace user-defined parameters.</li>
  <li>A small email pipeline with an <b>event trigger</b> on the upstream pipeline's failure, with a clear subject: "Inventory file not received by 08:00 UTC".</li>
  </ul></li>
<li><b>Optional early warning</b>: a second timer at +1 hour that checks whether the file has landed and sends a heads-up email.</li>
</ol>
<p><b>If it must not block the batch</b></p>
<ul>
<li>Mark the file as optional so the batch carries on, make downstream steps handle empty input, and log and email "feed skipped".</li>
</ul>
<p><b>Prevent / operate</b></p>
<ul>
<li>Archive or move processed files, so the next run doesn't pick up last week's file and "succeed".</li>
<li>Remember that a long-deferred task can be stopped with Kill Execution if you need to abort manually.</li>
<li>Write the rule (wait time, skip or stop, who to call) into the runbook.</li>
</ul>
<p><b>Example settings</b></p>
<table>
<tr><th>Item</th><th>Value</th></tr>
<tr><td>Timer cron (UTC)</td><td><code>0 6 * * *</code></td></tr>
<tr><td>Polling interval / timeout</td><td>60 s / 7800 s (2 h + 10 min buffer)</td></tr>
<tr><td>Source node</td><td>Mandatory, done-file pattern</td></tr>
<tr><td>Alert</td><td>Orchestrator alert on failure + event-triggered email pipeline</td></tr>
</table>`,
    tip: 'Show you know the built-in polling behaviour (10 s, one hour, deferred) and that the timeout is a workspace setting, then ask the business whether a missing file should skip the feed or stop the batch.'
  },
  't15-11': {
    s: 'SAP stores numeric material numbers padded with leading zeros, so 000000000000123456 never matches item 123456 in o9. I agree one canonical form with the business, usually the unpadded number users know. Then I normalise it in one shared place for every feed that carries a material: strip leading zeros only from all-digit values and leave alphanumeric materials alone. For outbound to SAP I pad them back.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What does the item key look like in o9 today, and in the other sources? The canonical form must be the same for every feed.</li>
<li>Are there alphanumeric materials (for example "AB-1001")? Those must not be changed.</li>
<li>Does anything flow back to SAP? Then you need the padded form again.</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Master data check errors: in EKG, facts whose item has no match in the item master are rejected by the Input Master Data Check or LS Dim Check. Error Analytics (field = Item) and the error tables show them.</li>
<li>Compare samples in Data Explorer: the SAP value next to the o9 item. Leading zeros are easy to spot.</li>
<li>Check every SAP feed: material master, plant data, BOM components, purchase orders. Fixing only one creates new mismatches. The same issue affects other padded SAP keys such as customer and vendor numbers (general SAP behaviour).</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Normalise in one place that every feed uses: an EKG user exit (for example preValidate) holding a shared function, or a mapping expression in the Configurator.</li>
<li>Strip zeros only when the whole value is digits. Never cast to an integer: alphanumeric values would become null, and long values can overflow.</li>
<li>Keep the original value in a column for traceability if the model needs it.</li>
</ul>
<p><b>Example</b></p>
<pre><code>from pyspark.sql import functions as F

def sap_matnr_to_o9(c):
    v = F.trim(F.col(c))
    return (F.when(v.rlike("^[0-9]+$"), F.regexp_replace(v, "^0+(?=.)", ""))
             .otherwise(F.upper(v)))

df = input_001.withColumn("item", sap_matnr_to_o9("MATNR"))
output_001 = df

# outbound back to SAP: pad numeric items to 18 characters
out = items.withColumn("MATNR",
        F.when(F.col("item").rlike("^[0-9]+$"), F.lpad("item", 18, "0"))
         .otherwise(F.col("item")))</code></pre>
<ul>
<li><code>(?=.)</code> keeps a single "0" when the value is all zeros.</li>
<li>18 characters is the classic SAP material length; S/4HANA can use longer material numbers, so confirm the length with the SAP team (general SAP knowledge).</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Write the rule into the interface contract, and keep it in the shared user-exit library so new feeds reuse it.</li>
<li>Watch the master data check error count after each change. A drop to near zero confirms the fix; a new spike means a feed was missed.</li>
</ul>
<p>Note: the EKG SAP adapter maps SAP tables and fields (for example MARC.MATNR to the item) to ODM tables, but the zero-stripping rule is a project decision.</p>`,
    tip: 'Mention "only strip when all digits, never cast to int" and "pad back for outbound". Those two details show you have dealt with SAP keys before.'
  },
  't15-12': {
    s: 'Spark writes many part files with no order, so I build the file myself: turn each data row into one delimited text line, make a header line and a trailer line with the record count, union them with a sort column, sort, coalesce to one partition and write as text. Then I give the file the agreed name, push it to the target store, and make reruns safe with the batch id in the name.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>The exact layout: record type codes (H / D / T), delimiter or fixed width, date formats, quoting, line endings, encoding.</li>
<li>What goes in the trailer: record count only, or also a control total (sum of quantity)? Does the count include header and trailer?</li>
<li>File name pattern, target (SFTP, cloud storage) and how often. Many customers also want a done file.</li>
</ul>
<p><b>Design</b></p>
<ol>
<li><b>Extract</b>: IBPL query on a GraphCube node, pushed to the Data Lake (or read the Delta table that holds the outbound data).</li>
<li><b>Shape</b>: in PySpark, build a single "line" column per row, plus header and trailer lines.</li>
<li><b>Write</b>: one file, in order, as plain text.</li>
<li><b>Deliver</b>: push the folder to the SFTP or cloud data store; rename to the agreed name if needed.</li>
<li><b>Control</b>: email with the record count, archive the file, and mark the batch as sent so a rerun does not send it twice.</li>
</ol>
<p><b>Example</b></p>
<pre><code>from pyspark.sql import functions as F

batch_id = "{{batch.batch_id}}"
cols = ["dealer", "part", "qty", "as_of_date"]
data = input_001

body = data.select(
    F.lit(1).alias("seq"),
    F.concat_ws("|", F.lit("D"),
        *[F.coalesce(F.col(c).cast("string"), F.lit("")) for c in cols]).alias("line"),
    F.concat_ws("|", "dealer", "part").alias("k"))

cnt = data.count()
hdr = spark.createDataFrame([(0, "H|INVENTORY|" + batch_id, "")], ["seq", "line", "k"])
trl = spark.createDataFrame([(2, "T|" + str(cnt), "")], ["seq", "line", "k"])

out = (hdr.unionByName(body).unionByName(trl)
          .orderBy("seq", "k")
          .coalesce(1)
          .select("line"))

out.write.mode("overwrite").text(out_path)</code></pre>
<ul>
<li><code>orderBy</code> then <code>coalesce(1)</code> keeps the sorted order; <code>repartition(1)</code> would shuffle and lose it (general Spark behaviour).</li>
<li>Writing as text avoids the CSV writer adding quotes around a line that contains the delimiter.</li>
<li>Spark names the file <code>part-00000-...txt</code>. To get a fixed name, rename it after the write (for example with the Hadoop FileSystem API from PySpark), or let the push step handle naming <em class="uv">(not in the source docs, verify)</em>.</li>
<li>One partition means one task. Fine for typical outbound sizes; for very large files, check the time.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Validate before sending: trailer count equals the body line count.</li>
<li>Use Overwrite and a batch-id-based name, so a rerun replaces the file instead of creating duplicates.</li>
<li>In one real project, outbound data goes to a Snowflake table instead, and a processed flag per batch stops the same batch being sent twice. The same idea works for files.</li>
</ul>`,
    tip: 'Explain why you sort and then coalesce rather than repartition, and mention idempotency: a rerun must replace the file, not send a second copy.'
  },

  /* ===== t17: SSIS to Int3 and behavioural (scenarios) ===== */
  't17-09': {
    s: 'The Lookup becomes a left join, with a broadcast hint as the equivalent of full cache, and rows with no match go to an error output, just like a no-match output. The Conditional Split becomes DataFrame filters into separate outputs, not the Int3 Conditional transformer, which branches the whole pipeline. The SCD becomes a set-based Delta MERGE: Type 1 updates in place, Type 2 closes the current row and inserts a new one.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What does the package feed? If the target is an o9 dimension in GraphCube, find out whether the business really needs history, or only the current attributes.</li>
<li>Which SCD columns are Type 1 (changing) and which are Type 2 (historical)? Are there inferred members?</li>
<li>What did the Lookup do on no match: fail, ignore, or redirect rows?</li>
</ul>
<p><b>Mapping</b></p>
<table>
<tr><th>SSIS</th><th>Int3 / Spark</th><th>Watch out</th></tr>
<tr><td>Lookup (full cache)</td><td>Left join with <code>broadcast()</code></td><td>Lookup returns the first match; a join returns all matches, so make the lookup key unique</td></tr>
<tr><td>Lookup no-match output</td><td>Rows where the joined key is null, written to an error output</td><td>Never drop them silently</td></tr>
<tr><td>Lookup as a validation</td><td>EKG Input Master Data Check / LS Dim Check</td><td>Input check looks only at Delta tables; the two combine as OR</td></tr>
<tr><td>Conditional Split</td><td>Filters into <code>output_001</code>, <code>output_002</code>, ...</td><td>Each row should land in exactly one output; use a default case</td></tr>
<tr><td>(no equivalent)</td><td>Int3 Conditional transformer</td><td>Branches the pipeline (True / False path), it does not route rows</td></tr>
<tr><td>SCD component</td><td>Delta <code>MERGE INTO</code></td><td>Set-based and much faster than the row-by-row SSIS SCD</td></tr>
</table>
<p><b>Example: lookup and split</b></p>
<pre><code>from pyspark.sql import functions as F

src = input_001
parts = input_002.dropDuplicates(["part_no"])      # lookup key must be unique

j = src.join(F.broadcast(parts.select("part_no", "product_line")), "part_no", "left")

nomatch = j.filter(F.col("product_line").isNull())
matched = j.filter(F.col("product_line").isNotNull())

output_001 = matched.filter(F.col("order_type") == "STOCK")        # split case 1
output_002 = matched.filter(F.col("order_type") != "STOCK")        # default case
output_003 = nomatch.withColumn("error_reason", F.lit("Unknown part"))</code></pre>
<p><b>Example: SCD Type 2 with one MERGE</b></p>
<pre><code>spark.sql("""
MERGE INTO dim_part_hist t
USING (
  SELECT s.part_no AS merge_key, s.* FROM stg_part s
  UNION ALL
  SELECT NULL AS merge_key, s.* FROM stg_part s
  JOIN dim_part_hist d ON s.part_no = d.part_no AND d.is_current = true
  WHERE s.row_hash &lt;&gt; d.row_hash
) u
ON t.part_no = u.merge_key AND t.is_current = true
WHEN MATCHED AND t.row_hash &lt;&gt; u.row_hash THEN
  UPDATE SET is_current = false, end_ts = current_timestamp()
WHEN NOT MATCHED THEN
  INSERT (part_no, description, product_line, row_hash, start_ts, end_ts, is_current)
  VALUES (u.part_no, u.description, u.product_line, u.row_hash,
          current_timestamp(), NULL, true)
""")</code></pre>
<p>The second half of the union (null merge key) never matches, so it inserts the new version of changed rows, while the first half closes the old version. Type 1 is just <code>WHEN MATCHED THEN UPDATE SET</code> the changing columns.</p>
<p><b>Where it lives</b>: keep SCD history in Delta (ODM layer). GraphCube dimensions are loaded with the current attribute values; history needed for planning is usually handled in the model, not by SCD rows <em class="uv">(not in the source docs, verify)</em>.</p>`,
    tip: 'The key insight is that the Int3 Conditional transformer is not a Conditional Split. Saying that, plus "Lookup takes the first match but a join takes all", shows you really understand both tools.'
  },
  't17-10': {
    s: 'I start with an inventory of all 30 packages: sources, targets, logic, schedules, dependencies and volumes, and group them by pattern. Some disappear because EKG generated layers or o9 procedures replace them. I set standards and templates first, build a pilot of one simple and one complex package end to end, then migrate in waves. Each wave runs in parallel with SSIS and is reconciled before cutover, with a rollback plan.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is this a straight lift, or are we also moving the target to o9? Packages that load SQL Server tables only for reports may not be needed at all.</li>
<li>Deadlines, the batch window, and who signs off the data.</li>
<li>Where will the SQL Server stored procedures and staging tables live: Spark SQL on Delta, the source database, or IBPL procedures in o9?</li>
</ul>
<p><b>Plan</b></p>
<ol>
<li><b>Inventory</b> (a spreadsheet): per package the sources, targets, transformations, Script Tasks (C#), Execute SQL calls, configurations, SQL Agent schedule, dependencies, volume, run time and owner.</li>
<li><b>Classify</b>:
  <table>
  <tr><th>Type</th><th>Int3 approach</th></tr>
  <tr><td>Standard master or fact load into o9</td><td>EKG Configurator (IN, ODM, LSU), custom rules in user exits</td></tr>
  <tr><td>Complex business logic</td><td>Custom PySpark / Spark SQL transformers</td></tr>
  <tr><td>File movement</td><td>SFTP / cloud data stores with Pull and Push connectors</td></tr>
  <tr><td>Control flow, parent packages</td><td>Orchestrator pipelines, event triggers</td></tr>
  <tr><td>Not needed in the new design</td><td>Retire (with sign-off)</td></tr>
  </table></li>
<li><b>Standards before building</b>: naming, Pipeline Group per domain, parameter sets instead of SSIS configs (credentials in protected parameters), batch id and logging, error tables, alert emails, Overwrite vs Append rules.</li>
<li><b>Pilot</b>: one simple and one complex package end to end, including schedule, alerts and reconciliation. Use it to correct the estimates and the templates.</li>
<li><b>Waves</b>: dimensions before facts, and by dependency chain, five to eight packages per wave.</li>
<li><b>Orchestration</b>: SQL Agent jobs become timer triggers (cron in UTC) and event triggers. Event dependencies on several pipelines are AND only, and an event only fires within its time window (360 minutes by default), so design the chain with that in mind.</li>
<li><b>Parallel run and reconcile</b>: run SSIS and Int3 on the same inputs and compare row counts, sums of key measures, and full rows with EXCEPT. Explain every difference.</li>
<li><b>Promote and cut over</b>: move code between tenants with Packages (Create / Replace / Upsert), switch off the SSIS job, keep it ready for rollback for an agreed period.</li>
<li><b>Hypercare and handover</b>: runbook per batch, known errors, who to call.</li>
</ol>
<p><b>Risks to call out</b></p>
<ul>
<li>Row-by-row logic (cursors, OLE DB Command, Script Components) must be redesigned as set-based Spark code.</li>
<li>Hidden dependencies: packages reading tables that another package fills.</li>
<li>Time zones: SQL Agent ran in local time; Int3 schedules are UTC.</li>
<li>Implicit SSIS behaviour such as data type conversions and the Lookup's first-match rule.</li>
</ul>
<p><b>Example reconciliation query</b></p>
<pre><code>SELECT 'only_in_ssis' AS side, * FROM (SELECT * FROM ssis_out EXCEPT SELECT * FROM int3_out)
UNION ALL
SELECT 'only_in_int3', * FROM (SELECT * FROM int3_out EXCEPT SELECT * FROM ssis_out)</code></pre>`,
    tip: 'Interviewers want to hear inventory, pilot, waves, parallel run with reconciliation, and rollback. Also say some packages should be retired rather than migrated; it shows design judgement, not just conversion.'
  },
});
