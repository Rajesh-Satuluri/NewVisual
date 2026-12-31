window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* ===== t02: Building blocks (scenarios) ===== */
  't02-15': {
    s: 'Most often I published the wrong pipeline: a non-orchestrator publishes only its own nodes, so the flow DAG owned by the orchestrator still has the old definition. Other causes are a failed publish, editing a copy of the pipeline, logic that really lives in a parameter or a shared library, or a run that was already in flight. I check the Publish logs and the generated script in the user_def folder, then publish the orchestrator and run again.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which pipeline did I publish: the orchestrator or the one I edited? With a Pull connector the orchestrator is the data lake pipeline. With a Push it is the sending pipeline.</li>
<li>Did the run I am looking at start before or after the publish?</li>
<li>Is the changed logic in the transformer code, in a parameter value, or in a shared library function?</li>
</ul>
<p><b>Diagnose (in this order)</b></p>
<ol>
<li><b>Publish arrow and Publish logs</b>: Monitor Logs, "Show logs for" = Publish logs. A red or partial publish keeps the old DAG.</li>
<li><b>Which pipeline was published</b>: publishing a non-orchestrator publishes only its own nodes. The DAG that runs the flow belongs to the orchestrator, so it can still carry the old definition.</li>
<li><b>Generated script</b>: open File Manager on the data lake store, <code>user_def</code> folder. The full generated code shows what really ran. If my change is not there, the publish did not reach this DAG.</li>
<li><b>Am I editing a copy?</b> Copies made with the pipeline menu (Copy) look the same in the canvas. Check the pipeline name in the Monitor Logs run against the one I edited.</li>
<li><b>Parameters</b>: if the logic is driven by a runtime param set, the code is new but the value is old. Task Logs print the resolved parameters (priority runtime_params, then runtime_conf, then dag_params). A run started by API can pass its own values.</li>
<li><b>Shared library</b>: if the function lives in a library installed in the Conda environment, publishing the pipeline changes nothing. The library must be reinstalled from the Python Environment REPOS tab with the new tag or branch.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li>Publish the orchestrator (or use workspace Publish after many changes), check the Publish logs are green, then execute.</li>
<li>For a library change: reinstall the repo, and reset the environment if needed <em class="uv">(not in the source docs, verify)</em>.</li>
<li>For a parameter: update the param set value, not the code.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Team rule: "always publish the orchestrator", and check the publish logs before testing.</li>
<li>Delete or clearly rename old copies. Keep pipeline names unique.</li>
<li>Print a version string at the top of important transformer code so the Task Logs prove which code ran.</li>
<li>For EKG-generated pipelines, mark customised ones as "Is High Code", or the next regeneration replaces your code.</li>
</ul>
<p><b>Example</b></p>
<pre><code>print("ODM dealer inventory - code version 2026-12-30 v3")</code></pre>`,
    tip: 'Start with "which pipeline is the orchestrator". It shows you understand how publish works, not just where the button is.'
  },
  't02-16': {
    s: 'If the five folders are on the same SFTP server I use one store and either five source nodes or one node with a parameterised directory driven by an iterator. They land in the data lake under one feed folder per region, and one PySpark step unions them and adds a region column. If they are five different servers, I need five stores and five raw pipelines, because a pipeline can only use one store, all pulling into one data lake pipeline.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Same SFTP server with five folders, or five different servers (different hosts or credentials)?</li>
<li>Is the list of regions fixed, or will it grow?</li>
<li>Do all five files arrive together? Must one late region block the others?</li>
</ul>
<p><b>Design rules that decide it</b></p>
<ul>
<li>One pipeline uses one data store. One store per server, so different servers mean different raw pipelines.</li>
<li>Directory and Files on a node are appended to the store root path, and can use parameters, for example <code>{{RawFiles_SFTP.Directory}}</code> from the tutorial.</li>
<li>PySpark only runs in the data lake pipeline. All the logic stays there, once.</li>
</ul>
<p><b>Options</b></p>
<table>
<tr><th>Option</th><th>When</th><th>Shape</th></tr>
<tr><td>A. Five nodes</td><td>Same server, fixed regions</td><td>1 SFTP pipeline with 5 nodes, 5 Pull connectors to 5 IN nodes, 1 PySpark with input_001 to input_005</td></tr>
<tr><td>B. Iterator</td><td>Same server, list may grow</td><td>1 node with directory <code>{{reg.folder}}/</code>, list param of regions as the Iterator, landing in <code>IN/Sales/{{reg.code}}/</code></td></tr>
<tr><td>C. Five stores</td><td>Different servers</td><td>5 stores, 5 raw pipelines, all pulling into one data lake pipeline (the orchestrator)</td></tr>
</table>
<p>I would pick A for five stable regions: it is easy to see and debug. B suits a growing list, but iterations run in parallel, so attach a transformer pool. Check that iterator values work in an SFTP node directory on your release <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Region failures</b></p>
<ul>
<li>Set Optional File(s) on each source node to match the business rule. Not optional: a missing file waits (deferred, polling) and then fails the run. Optional: the batch continues without that region.</li>
<li>Write the region and source file name into the IN data, so errors and counts can be reported per region.</li>
</ul>
<p><b>Example (option A, one PySpark step)</b></p>
<pre><code>from pyspark.sql import functions as F
regions = [("NA", input_001), ("EU", input_002), ("APAC", input_003),
           ("LATAM", input_004), ("MEA", input_005)]
dfs = [df.withColumn("Region", F.lit(r)) for r, df in regions]
out = dfs[0]
for d in dfs[1:]:
    out = out.unionByName(d)
output_001 = out</code></pre>
<p><b>Prevent</b>: keep the column list explicit (unionByName fails fast if one region changes its layout), and add a row count per region to the batch stats table.</p>`,
    tip: 'Say the rule "one pipeline, one data store" out loud before you draw. It decides the number of stores and pipelines.'
  },
  't02-17': {
    s: 'I create an ADLS data store, build a new raw pipeline with ADLS source nodes, and rewire the Pull connectors into the same data lake nodes. Everything from the data lake onward stays: PySpark code, Delta tables, GraphCube loads, triggers and parameters, because the data lake pipeline is the orchestrator. I also move anything else that used SFTP, like error files and source archiving, and run both feeds in parallel for one cycle to compare counts.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Same file names, formats and delimiter on ADLS, or a new layout?</li>
<li>Do error files and outbound files also move to ADLS, or stay on SFTP?</li>
<li>Cut-over date, and can we run both sources for one cycle?</li>
</ul>
<p><b>What changes</b></p>
<ol>
<li><b>New data store</b>: ADLS type, root path like <code>abfss://&lt;container&gt;@&lt;account&gt;.dfs.core.windows.net/</code>, account name and SAS key. The SAS key becomes a protected parameter when you save. Use Validate Connection, then open the File Browser to see the files.</li>
<li><b>New raw pipeline</b>: a pipeline belongs to one store, so I build a new pipeline on the ADLS store with source nodes (Directory, Files pattern, Type, Delimiter, Optional File(s)). The General tab has a DataStore Instance field, but I would not rely on switching an existing pipeline to another store type <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Connectors</b>: connect each ADLS node to the existing IN node with Pull. Remove the old SFTP connectors, or set Skip Pipeline on the old pipeline during the parallel run.</li>
<li><b>Other SFTP uses</b>: error file export, outbound files, and any cleanup or archive of source files.</li>
<li><b>Packages</b>: when this moves to the next environment, the SAS key arrives as an unresolved entity. Resolve it there with that environment's key.</li>
</ol>
<p><b>What stays the same</b></p>
<ul>
<li>The data lake pipeline (the orchestrator for Pull), so its schedule, event triggers, parameters and alert emails.</li>
<li>All PySpark and Spark SQL code, Delta tables (IN, ODM, LSU), validations and GraphCube uploads.</li>
<li>The transfer operator: O9DataTransferOperator moves files with rclone for SFTP and ADLS alike. Polling settings (10 s interval, 3600 s timeout by default) still apply.</li>
</ul>
<p><b>Diagnose after cut-over</b></p>
<ul>
<li>Task Logs of O9DataTransferOperator: authentication errors (wrong or expired SAS) or "Retry on Failure" (wrong directory or file pattern).</li>
<li>File Manager on the IN folder: did the files land with the same names and sizes?</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Track the SAS expiry date and who renews it. SAS tokens usually have an expiry set by the customer's Azure team (general Azure behaviour).</li>
<li>Compare row counts per file between the SFTP run and the ADLS run for one cycle before turning SFTP off.</li>
</ul>`,
    tip: 'Make the point that a good layered design isolates the source: only the raw layer changes. That is exactly what interviewers want to hear from a senior.'
  },
  't02-18': {
    s: 'A wildcard or a blank Files value reads everything in the folder, so an old file left there gets loaded again. I fix it at the source of the problem: archive or move processed files after each batch, write each run to its own folder using batch_id or the date, use Overwrite instead of Append for data lake outputs, and tighten the file pattern. As a safety net I keep only the latest file in code using the file name.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is the folder on the source (SFTP or ADLS) or in the data lake (for example an IN or Curate folder written by an earlier step)?</li>
<li>Do file names contain a date or timestamp?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Open the node's folder in File Manager. List the files and their dates.</li>
<li>Check the node settings: Files pattern (for example <code>part*.parquet</code> or blank for all files), Number of Files, Optional File(s).</li>
<li>For data lake folders, check the writing transformer's mode. <b>Append</b> (the default on first connection) writes a new file each run, so the folder grows. Spark also writes several part files per run.</li>
<li>Check whether the archive step ran at the end of the last batch (Monitor Logs, Archival transformer).</li>
</ol>
<p><b>Fix (pick what fits)</b></p>
<ul>
<li><b>Archive after processing</b>: an Archival transformer moves the input folders to <code>/Archive/{{o9.currentdate}}</code>, or to a per-batch folder, at the end of the batch.</li>
<li><b>Folder per run</b>: Directory = <code>IN/Sales/{{batch.batch_id}}/</code>, so each run reads only its own files.</li>
<li><b>Overwrite mode</b> on the PySpark output when the folder should hold only the latest data. Spark SQL has no Overwrite option, so handle it in the SQL itself.</li>
<li><b>Tighter pattern</b>: <code>Sales_{{o9.currentdate}}*.csv</code> instead of <code>*.csv</code>.</li>
<li><b>Number of Files</b>: set the expected count, so an extra file is noticed. Whether it fails or only waits depends on the release <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Safety net in code</b></p>
<pre><code>from pyspark.sql import functions as F
df = input_001.withColumn("src_file", F.input_file_name())
latest = df.agg(F.max("src_file")).first()[0]   # names carry yyyyMMdd
output_001 = df.filter(F.col("src_file") == latest).drop("src_file")</code></pre>
<p>This only works if file names sort by date. Otherwise use an extract timestamp column.</p>
<p><b>Prevent</b></p>
<ul>
<li>Agree with the source team who deletes or moves files on their side after pickup.</li>
<li>Add the source file name and row count to the batch stats table, so a double load shows up as a jump in counts.</li>
<li>Duplicate checks in the IN or ODM validation catch re-loaded records.</li>
</ul>`,
    tip: 'Mention the Append default. Many people do not know that the first connection defaults to Append and quietly builds up old files.'
  },

  /* ===== t03: Transformers (scenarios) ===== */
  't03-13': {
    s: 'For an o9 API, ExecuteAPI with Default Authorization is enough. For an external REST API with a token, I keep it in one PySpark step in the data lake pipeline: it reads the client secret from a protected parameter, posts to the token endpoint, pages through the data with the token, and writes the result to an IN node. Then the normal validate and load steps follow. I avoid putting the token into a response variable or a param set, because those show up in logs.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it an o9 platform API or an external one? What auth: API key, OAuth client credentials, user login?</li>
<li>Data volume and paging (page size, next link, rate limits)?</li>
<li>Token lifetime: does it expire during a long pull?</li>
</ul>
<p><b>What the tools give you</b></p>
<ul>
<li><b>ExecuteAPI</b>: Authorization Type (the docs show Default Authorization), Request Type GET/POST/PUT, Endpoint Url, Request Body, async, timeout and polling, Response Variable. Good for o9 APIs and simple calls. A custom header field for a bearer token is not shown in the docs <em class="uv">(not in the source docs, verify)</em>.</li>
<li><b>Python transformer</b>: Pandas and NumPy, not for heavy workloads. Fine for small JSON.</li>
<li><b>PySpark</b>: runs in the data lake pipeline and can write a DataFrame to a data node.</li>
</ul>
<p><b>Order I would use</b></p>
<ol>
<li>(Optional) Conditional or precondition check: skip if the source has nothing new.</li>
<li><b>PySpark "pull"</b>: get the token, call the API page by page, build a DataFrame, write <code>output_001</code> to <code>IN/&lt;feed&gt;/{{batch.batch_id}}/</code>.</li>
<li>PySpark or Spark SQL validation into ODM, then LSU and the GraphCube upload, as for any feed.</li>
<li>Email or alert on failure (Notification Settings on the orchestrator).</li>
</ol>
<p><b>Example</b></p>
<pre><code>import requests
secret = "{{o9syslv.ExtApi_Client_Secret}}"   # protected parameter
tok = requests.post("https://auth.example.com/oauth/token",
        data={"grant_type": "client_credentials",
              "client_id": "{{ExtApi.client_id}}", "client_secret": secret},
        timeout=60).json()["access_token"]
hdr = {"Authorization": "Bearer " + tok}
rows, url = [], "https://api.example.com/v1/orders?page=1"
while url:
    r = requests.get(url, headers=hdr, timeout=120)
    r.raise_for_status()
    body = r.json()
    rows += body["items"]
    url = body.get("next")
output_001 = spark.createDataFrame(rows)</code></pre>
<p>The calls run on the driver, so this suits thousands to low millions of rows. For more, land the raw JSON pages as files and parse them with Spark.</p>
<p><b>Diagnose when it fails</b>: Task Logs (401 means token or secret, 429 means rate limit), then Spark Logs or the driver pod in Cluster Job Details.</p>
<p><b>Prevent</b></p>
<ul>
<li>Never print the token. Keep secrets in protected parameters, not in a plain runtime param set that anyone can open.</li>
<li>Refresh the token when it is close to expiry, and retry with back-off on 429 and 5xx.</li>
<li>On a manufacturing aftermarket project, internal Int3 API calls in Python used a login helper and an API key from a parameter. The same idea applies.</li>
</ul>`,
    tip: 'Interviewers like it when you raise token security and paging without being asked. Those are the two things that break in production.'
  },
  't03-14': {
    s: 'At the end of the batch a PySpark step counts loaded and error rows per entity from the error tables and the batch stats table. A Python step builds the HTML table and saves it, plus the error total, into a param set with updateparam. A Conditional transformer checks if errors are above zero, and the Email transformer runs only on the True branch with the HTML parameter in its body.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which counts: per entity, per layer (IN, ODM, LSU), per dealer or region?</li>
<li>Errors only, or warnings too? Attach the error file, or just give the path?</li>
</ul>
<p><b>Design</b></p>
<ol>
<li><b>Count (PySpark)</b>: read the error tables (for example IN and ODM error info) and the batch stats table for the current batch_id. Return a small summary.</li>
<li><b>Format (Python)</b>: build an HTML table and the error total. Save both:<br><code>RunTimeParamSet.updateparam("Batch_Stats", {"Html": html, "ErrorCount": n}, True)</code></li>
<li><b>Decide (Conditional)</b>: <code>return {{Batch_Stats.ErrorCount}} &gt; 0</code></li>
<li><b>Send (Email)</b>: "Run only if upstream condition is" = True. Body: <code>&lt;html&gt;{{Batch_Stats.Html}}&lt;/html&gt;</code>. Subject with <code>{{o9.envname}}</code> and <code>{{o9.currentdate}}</code>. To and CC from parameters, so each environment has its own list.</li>
</ol>
<p>The False branch is skipped, not failed, so the pipeline still ends green.</p>
<p><b>Example (PySpark count)</b></p>
<pre><code>err = spark.sql("""
  SELECT entity, COUNT(*) AS errors
  FROM odm_error_info
  WHERE batch_id = '{{batch.batch_id}}'
  GROUP BY entity""")
output_001 = err</code></pre>
<p><b>Things that bite</b></p>
<ul>
<li>Upstream and downstream of a Conditional must be transformers, not data nodes.</li>
<li>Handing data between steps with <code>{{output_001}}</code> is plain text substitution. Keep it small (a few rows), and write that placeholder only once in the code. On a project, a second copy inside a comment was also replaced and broke the script.</li>
<li>Write the update with flag True if a later pipeline (not only the next task) reads it.</li>
<li>Email has no "if" of its own. Alternatively use the Precondition Checking Code tab on the Email step if your release shows it there <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Diagnose if no mail arrives</b>: Monitor Logs, is the Email task "skipped" (the condition was False) or "failed" (SMTP or recipient problem)? Check the param set value after the run.</p>
<p><b>Prevent</b>: keep the summary mail for every run and this error mail separate, so business gets a clear "action needed" signal.</p>`,
    tip: 'Explain why you use a Conditional and not an if inside the email code: the skipped branch is visible in Monitor Logs, so support can see the decision.'
  },
  't03-15': {
    s: 'The Python transformer is meant for light work with Pandas; the docs say not to use it for heavy loads. So the real fix is to move the logic to a PySpark or Spark SQL transformer in the data lake pipeline, where it runs on the Spark cluster. If it must stay Python for now, I read only the needed columns, use smaller data types, and process in chunks. I also check I am not passing big data through a templated parameter.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>What does the step do: aggregation, join, row-by-row API calls?</li>
<li>Where does the data come from: an input node, a query, or a value handed from the previous step?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs of O9PythonTransformerOperator: <code>MemoryError</code>, a killed process, or a timeout. Note the line.</li>
<li>Check how the data enters. If 5 million rows come in through <code>{{output_001}}</code> or a parameter, that is text substitution into the script, which multiplies memory use.</li>
<li>Look for Pandas patterns that copy data: many intermediate DataFrames, <code>apply</code> on rows, object dtypes, merges that blow up because of duplicate keys.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li><b>Best</b>: rewrite as PySpark or Spark SQL. Spark spreads the rows across executors, and you size it with the Spark param sets (for example a Medium or Large tier).</li>
<li><b>Short term</b>: select only needed columns, cast to <code>category</code>, <code>int32</code> or <code>float32</code>, process in chunks, free intermediate frames.</li>
<li>Keep the Python step for orchestration: decisions, small lists, emails, API calls, updateparam.</li>
</ul>
<p><b>Example: Pandas group-by rewritten in PySpark</b></p>
<pre><code># before (Python, all rows in memory)
# out = df.groupby(["Item","Week"])["Qty"].sum().reset_index()

# after (PySpark in the data lake pipeline)
from pyspark.sql import functions as F
output_001 = (input_001
    .select("Item", "Week", "Qty")
    .groupBy("Item", "Week")
    .agg(F.sum("Qty").alias("Qty")))</code></pre>
<p><b>Prevent</b></p>
<ul>
<li>Team rule: Python transformers move control values, not data sets.</li>
<li>Test with production-size volumes before go-live, not just a sample file.</li>
<li>On a manufacturing aftermarket project, Python transformers (several hundred) handled flags, dealer lists, API calls and email HTML. All the data work was in PySpark.</li>
</ul>`,
    tip: 'Quote the doc line "not for heavy workloads" and then explain the split: Spark for data, Python for control. That shows design judgement.'
  },
  't03-16': {
    s: 'I put the procedure in a GraphCube pipeline with an event trigger on the load pipeline\'s Success, so a failed load never starts it. Inside, a Conditional reads the flag from a param set: True runs the ExecuteQuery with the IBPL procedure, False goes to the end step. If there are several loads I use an All event on all of them. On our project this was a "trigger or skip" pipeline that started either the procedure chain or the end pipeline by API.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Who sets the flag, and when? (A business setting, a date rule like month start, or an earlier step.)</li>
<li>One load or several? Must later steps (backup, tenant active, end mail) run even when the procedure is skipped?</li>
</ul>
<p><b>Design</b></p>
<ol>
<li><b>Gate 1, load succeeded</b>: the post-load pipeline has an Event trigger, Execution Condition = Pipeline Execution Success, on the load pipeline(s), within the event window (default 360 minutes). A failed load raises no success event, so nothing starts.</li>
<li><b>Gate 2, flag</b>: a Conditional transformer reads the flag. Fail loudly on unexpected values.</li>
<li><b>True branch</b>: ExecuteQuery with the IBPL procedure ("Run only if upstream condition is" True).</li>
<li><b>False branch</b>: an ExecuteAPI that starts the end pipeline, or an email saying it was skipped.</li>
</ol>
<p><b>Example</b></p>
<pre><code># Conditional
flag = {{Batch_Info.monthly_flag}}
if flag == 1:
    return True
if flag == 0:
    return False
raise ValueError("monthly_flag is neither 1 nor 0")</code></pre>
<pre><code>// ExecuteQuery, True branch
EXEC PROCEDURE MonthlyRecalc {"VersionName" : "CurrentWorkingView"};</code></pre>
<p><b>Simpler alternative</b>: the Precondition Checking Code tab on the ExecuteQuery. If it returns False, the task is skipped (the tutorial uses this to take a backup only on Mondays). Good for one step. The Conditional is better when two branches do different things.</p>
<p><b>Project pattern</b>: on a manufacturing aftermarket project, an earlier Python step set the flag with <code>updateparam(..., True)</code>. A "trigger or skip" pipeline's Conditional then called the execute API to start either the procedure start pipeline or the end pipeline. This kept the chain moving to its end steps either way.</p>
<p><b>Diagnose if it does not run</b></p>
<ul>
<li>Scheduling Info: is the event on the right upstream pipeline(s) and condition?</li>
<li>Monitor Logs: did the post-load pipeline start at all? If yes, was the True branch "skipped"? Then check the flag value in the param set.</li>
<li>Was the load rerun after the event window? Then execute the post-load pipeline by hand.</li>
</ul>
<p><b>Prevent</b>: write the flag with flag True so it survives to later pipelines, and reset it after use so a stale value does not trigger the procedure next time.</p>`,
    tip: 'Name both gates separately: the event handles "succeeded", the Conditional handles "flag". Mixing them into one code check is a common junior answer.'
  },

  /* ===== t04: Runtime (Airflow/Spark) (scenarios) ===== */
  't04-11': {
    s: 'Deferred is not queued: the Airflow task has handed the Spark job to Kubernetes and freed its slot. So 30 minutes deferred means either the job is really running long, the driver is stuck starting because the cluster has no room, or a file transfer is waiting for a missing file. I check which operator it is, then Cluster Job Details for the job state, and fix with fewer parallel jobs, right-sized Spark settings, or more capacity.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Which operators are deferred: O9PySparkTransformOperator or O9DataTransferOperator?</li>
<li>Is this new (a volume change, a new iterator, a new pipeline in the batch) or always like this?</li>
</ul>
<p><b>Diagnose (in order)</b></p>
<ol>
<li><b>Transfer tasks</b>: search the Task Logs for "Retry on Failure". The file is missing, and the task polls every 10 s for up to 3600 s by default, then fails.</li>
<li><b>Spark tasks</b>: find the job name in the Task Logs ("submitted to Livy", or the prefix <code>int3-{tenantid}-{transformer}</code>). Open Debugging, Cluster Job Details.
<ul>
<li><b>Starting</b>: the driver pod cannot be scheduled. Look at the pod events (insufficient CPU or memory, no node matches the node selector).</li>
<li><b>Running</b>: the job is slow. Open Spark Logs to see the stages.</li>
<li><b>Not listed</b>: a syntax error or bad Spark params. Otherwise raise a support ticket.</li>
</ul></li>
<li><b>Concurrency</b>: count how many Spark jobs start at the same moment. Iterator fan-outs and parallel subject areas often launch dozens at once.</li>
</ol>
<p><b>Fix</b></p>
<ul>
<li><b>Limit parallel jobs</b> with Transformer Pools (a pool has slots; extra tasks wait). Each transformer has a pool setting in its configuration.</li>
<li><b>Right-size</b>: oversized driver or executor requests may never fit on a node. Use the smaller tier for light steps and keep Large for the few heavy ones.</li>
<li><b>Fewer jobs</b>: Task Merge Optimization (MERGETRANSFORMERTASKS) runs chained transformers as one task, which saves job start-up time.</li>
<li><b>Stagger</b> heavy groups with event dependencies instead of starting everything together.</li>
<li><b>Capacity</b>: if the cluster is simply full, raise a ticket to add Spark nodes. One project backup also showed a node pool scaling transformer <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Example: settings to compare for a "starting" job</b></p>
<table>
<tr><th>Setting</th><th>Check</th></tr>
<tr><td>spark.driver.memory / cores</td><td>Fits on one node with overhead</td></tr>
<tr><td>executor instances, dynamicAllocation max</td><td>Times parallel jobs, below cluster size</td></tr>
<tr><td>node selector (orgid / app_group)</td><td>Matches a real node label</td></tr>
</table>
<p><b>Prevent</b>: chart batch start times per step, keep pools for iterator pipelines, and review Spark tiers whenever a new heavy pipeline joins the batch.</p>`,
    tip: 'The key sentence is "deferred is not queued". Then show you separate the three cases: transfer waiting, Spark starting, Spark running.'
  },
  't04-12': {
    s: 'First I find out who died: the driver or the executors, and at which stage, from the Spark Logs and the driver pod logs. Driver out-of-memory usually means collect, toPandas or a big broadcast. Executor lost usually means a skewed key, too few partitions, or memory overhead. I fix the code first: filter early, handle skew, repartition, stop broadcasting big tables. Then I attach a larger Spark param set tier to that one pipeline, with more overhead and dynamic allocation.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How much bigger is month-end: 2 times or 20 times? Is it one key (one dealer, one item) that grows?</li>
<li>Which step fails: read, join, aggregate, or write?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Task Logs for the Traceback, then the app name. Debugging, Cluster Job Details, open the driver pod logs.</li>
<li>Spark Logs: which stage failed, and are a few tasks much slower or bigger than the rest (skew)?</li>
<li>Driver or executor?
<ul>
<li><b>Driver OOM</b>: <code>collect()</code>, <code>toPandas()</code>, a big Python list, a broadcast of a large table, many small files to list.</li>
<li><b>Executor lost / container killed</b>: skewed join keys, huge partitions, not enough memory overhead, long garbage collection that misses heartbeats.</li>
</ul></li>
</ol>
<p><b>Fix the code first</b></p>
<ul>
<li>Filter rows and select columns before joins.</li>
<li>Skew: let AQE split skewed partitions (skewJoin), or salt the hot key.</li>
<li>If a "small" lookup grew, set autoBroadcastJoinThreshold to -1 for this job.</li>
<li>Repartition on the join key before a wide join. Avoid <code>coalesce(1)</code> on large outputs, because it puts all the rows through one task.</li>
<li>Replace driver-side loops and <code>collect()</code> with joins.</li>
</ul>
<p><b>Then the resources</b> (Spark ParamSet Schema plus a runtime param set attached only to this pipeline):</p>
<pre><code>spark.executor.memory                 8g
spark.executor.cores                  2
spark.kubernetes.memoryOverheadFactor 0.3
spark.dynamicAllocation.enabled       true
spark.dynamicAllocation.maxExecutors  8
spark.sql.adaptive.enabled            true
spark.sql.adaptive.skewJoin.enabled   true
spark.network.timeout                 400s</code></pre>
<p>The docs list these keys with defaults like 2g memory, overhead factor 0.3 and 2 to 4 executors. The bigger values above are only an example. Exact key names vary by Spark version <em class="uv">(not in the source docs, verify)</em>.</p>
<p><b>Example: salting a hot key</b></p>
<pre><code>from pyspark.sql import functions as F
N = 16
big = input_001.withColumn("salt", (F.rand() * N).cast("int"))
small = input_002.crossJoin(spark.range(N).withColumnRenamed("id", "salt"))
output_001 = big.join(small, ["DealerCode", "salt"]).drop("salt")</code></pre>
<p><b>Prevent</b></p>
<ul>
<li>Run a volume test with a month-end copy of the data before go-live.</li>
<li>Keep size tiers (XSmall to XLarge) and record which pipelines need which.</li>
<li>Track row counts per run in the batch stats table to see growth before it breaks.</li>
</ul>`,
    tip: 'Say "driver or executor?" as your first question. Answering "just add memory" without that is the classic weak answer.'
  },
  't04-13': {
    s: 'Shared libraries are installed into the tenant\'s Conda environment from the Python Environment REPOS tab, not shipped with the pipeline. So I check three things: that the library is installed at the right tag in that environment, that the Spark param set my pipeline uses points spark.pyspark.python at that same environment, and that the import name is right, for example underscores instead of the hyphens in the repo name. Then I print sys.executable and sys.path in a test step to prove it.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Does it fail in a PySpark transformer, a Python transformer, or both?</li>
<li>Did it ever work? What changed: a new library tag, a new Spark tier, an environment reset, a new module file?</li>
</ul>
<p><b>Diagnose (in order)</b></p>
<ol>
<li><b>Traceback</b> in the Task Logs (or the driver pod logs in Cluster Job Details): which module name is missing, and is it the top package or a sub-module?</li>
<li><b>Installed?</b> Deployment, Python Environment, REPOS tab: is the repo listed with the expected tag or branch, and was Install run successfully? The EKG setup installs its libraries this way (for example a validator library and a user exits library).</li>
<li><b>Which environment does the job use?</b> Open the Spark param set attached to the pipeline. <code>spark.pyspark.python</code> should be <code>/opt/conda/envs/&lt;env&gt;/bin/python</code> for the environment that has the library. On a real project, the default set and the larger tiers pointed to different environments, so a job failed only after it was moved to a bigger tier.</li>
<li><b>Import name</b>: a repo called <code>my-utils-lib</code> is imported as <code>my_utils_lib</code>. A new file added in the repo is only there after reinstalling the new tag.</li>
<li><b>Prove it</b> with a small test step:</li>
</ol>
<pre><code>import sys, subprocess
print(sys.executable)
print(sys.path)
print(subprocess.run([sys.executable, "-m", "pip", "list"],
      capture_output=True, text=True).stdout)</code></pre>
<p><b>Fix</b></p>
<ul>
<li>Reinstall the library at the correct tag, then apply changes and reset the environment if needed. A reset can take running jobs down, so do it outside the batch window <em class="uv">(not in the source docs, verify)</em>.</li>
<li>Correct <code>spark.pyspark.python</code> in every Spark tier, so all of them use the same environment.</li>
<li>Fix the import statement.</li>
</ul>
<p><b>Prevent</b></p>
<ul>
<li>Pin libraries to tags, not branches, in production.</li>
<li>Keep the same environment path in all Spark param sets, and check it in each environment after a restore or package import.</li>
<li>Remember that backups and packages carry pipelines and parameters, not the Conda environment. A new tenant needs the repos installed first. The EKG Environment Diagnostics action includes a Python Environment Check for this.</li>
</ul>`,
    tip: 'The Spark tier pointing to a different Conda environment is a real, non-obvious cause. Telling it as a story from your project makes the answer stand out.'
  },

  /* ===== t05: Parameters and triggers (scenarios) ===== */
  't05-13': {
    s: 'If only the filter value changes, I would not use either: one set-based PySpark job that joins to a dealer list is fastest and simplest. I use an iterator when each dealer needs its own run, its own target folder or query, or independent reruns, and then I limit parallelism with a transformer pool. A Python loop inside one job is the worst of both: serial and one failure stops all dealers.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Is it the same logic with a different filter value, or different logic or queries per dealer?</li>
<li>Must one dealer's failure not block the other 39? Must outputs be separate (folder, file, mail per dealer)?</li>
<li>Volume per dealer: tiny or large?</li>
</ul>
<p><b>Compare</b></p>
<table>
<tr><th></th><th>Set-based (join to list)</th><th>Iterator parameter</th><th>Loop in code</th></tr>
<tr><td>Spark jobs</td><td>1</td><td>40 (one per entry)</td><td>1</td></tr>
<tr><td>Speed</td><td>Best: one scan</td><td>Parallel, but 40 start-ups</td><td>Serial</td></tr>
<tr><td>Failure isolation</td><td>None</td><td>Rerun one iteration</td><td>None</td></tr>
<tr><td>Visibility</td><td>One run</td><td>One run per dealer in Monitor Logs</td><td>Only in logs</td></tr>
<tr><td>Cluster load</td><td>Low</td><td>High: needs a pool</td><td>Low</td></tr>
</table>
<p><b>Set-based example</b> (the dealer list comes from a param set or a config table):</p>
<pre><code>from pyspark.sql import functions as F
dealers = {{Batch_Info.dealer_list}}          # e.g. ["D01","D02",...]
output_001 = input_001.filter(F.col("DealerCode").isin(dealers))
# or, with per-dealer filter rules held in a config table:
# output_001 = input_001.join(dealer_cfg, "DealerCode")</code></pre>
<p><b>Iterator setup</b> (when it is the right tool):</p>
<ul>
<li>Schema with a List parameter, runtime value like <code>[{"dealer":"D01","where":"Region='NA'"}, ...]</code>.</li>
<li>Attach it to the pipeline with an alias, for example <code>d</code>, and set Iterators = <code>d.Dealer_List</code>.</li>
<li>Use <code>{{d.dealer}}</code> in queries or node directories.</li>
<li>Assign a Transformer Pool so 40 jobs do not start at once.</li>
<li>The list can be rebuilt at runtime by an upstream Python step with updateparam.</li>
</ul>
<p><b>Middle way from a project</b>: on a manufacturing aftermarket project, the intra-day batch built the list of dealers with new data, pulled and loaded them set-based, and ran the post-load IBPL procedures in five dealer sets. That limited GraphCube load without 40 separate runs.</p>
<p><b>Prevent</b>: whichever you pick, log counts per dealer, so a dealer with zero rows is visible.</p>`,
    tip: 'Give the "neither" answer first, then explain when an iterator wins. It shows you think about cost and failure, not just features.'
  },
  't05-14': {
    s: 'I give the pipeline an event trigger on all three upstream pipelines with the Success condition. It starts only when all three success events arrive within the event time window, 360 minutes by default. If one is late beyond the window, or fails, the downstream pipeline simply never starts and nothing fails, so the risk is silence. I cover that with failure mails, an SLA check, and by executing it manually after fixing the late one.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How far apart do the three usually finish? Is a gap longer than the window possible?</li>
<li>Should the downstream run with partial data if one upstream is skipped, or wait?</li>
</ul>
<p><b>How it works</b></p>
<ul>
<li>Event trigger, Execution Condition = Pipeline Execution Success, three upstream pipelines. The tutorial says multi-pipeline dependency supports only AND. The project backup also shows a dependency type of All or Any, where Any is used for failure-mail pipelines. So check what your release offers.</li>
<li>Each upstream event has an Event Time Window (minutes, default 360). An event only counts if it falls inside that window.</li>
</ul>
<p><b>What happens if one is late</b></p>
<table>
<tr><th>Case</th><th>Result</th></tr>
<tr><td>Late, but inside the window</td><td>Downstream starts when the third succeeds</td></tr>
<tr><td>Later than the window</td><td>The early events have expired; downstream does not start</td></tr>
<tr><td>Upstream fails</td><td>No success event; downstream does not start</td></tr>
<tr><td>Failed upstream rerun inside the window</td><td>Its success event counts; downstream starts</td></tr>
</table>
<p><b>Diagnose</b></p>
<ol>
<li>Scheduling Info (event view): are all three listed with the right condition and window?</li>
<li>Monitor Logs: the finish times of the three upstream runs versus the window.</li>
<li>If the trigger seems broken after pipelines were renamed or deleted, check for stale schedules (the FAQ shows an "upstream pipeline not found in downstream schedule" error, fixed through the schedules API).</li>
</ol>
<p><b>Fix now</b>: once the late upstream has succeeded, execute the downstream pipeline manually.</p>
<p><b>Prevent</b></p>
<ul>
<li>Set the window from real run history, with a margin.</li>
<li>Failure-mail pipeline triggered on Failure of any batch pipeline, so a failed upstream is never silent.</li>
<li>A batch status table plus an alert when the batch has run longer than normal.</li>
<li>When adding a pipeline to the chain, add it to the downstream list; when removing one, take it out, or the downstream waits forever.</li>
<li>For flexible logic (wait, retry, abort), a polling pipeline that checks status and starts the next step by API is an alternative.</li>
</ul>`,
    tip: 'The point interviewers look for is "it fails silently". Say it, then give your monitoring answer.'
  },
  't05-15': {
    s: 'Int3 schedules are cron expressions in UTC, so a 6 AM local time needs converting, and daylight saving shifts it by an hour twice a year. Other causes are a cron typo with the minute and hour fields swapped, 6 PM entered as 6, a start or end date outside the range, or the trigger type not actually saved as Scheduled. I check the cron in Settings, Scheduling Options and Scheduling Info against UTC.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>6 AM in which timezone? Wrong by exactly a few hours (timezone), exactly one hour (daylight saving), or totally different (cron)?</li>
<li>Did it run too early, too late, or not at all?</li>
</ul>
<p><b>Diagnose</b></p>
<ol>
<li>Settings, Scheduling Options: Trigger Type = Scheduled, "Cron Expression (Time in UTC)", Start Date and End Date (UTC).</li>
<li>Read the cron field by field: minute, hour, day of month, month, day of week.</li>
<li>Scheduling Info view: does the pipeline show the schedule you expect?</li>
<li>Monitor Logs: the actual start times of recent runs.</li>
</ol>
<p><b>Common causes</b></p>
<table>
<tr><th>Cron</th><th>Meaning</th><th>Problem</th></tr>
<tr><td><code>0 6 * * *</code></td><td>06:00 UTC daily</td><td>Not 6 AM local time</td></tr>
<tr><td><code>6 * * * *</code></td><td>Minute 6 of every hour</td><td>Fields swapped</td></tr>
<tr><td><code>0 6 * * 1</code></td><td>Mondays only</td><td>Day of week set by mistake</td></tr>
<tr><td><code>0 18 * * *</code></td><td>18:00 UTC</td><td>What "6 PM" needs</td></tr>
</table>
<ul>
<li><b>Daylight saving</b>: UTC does not move, so the local run time shifts by an hour when clocks change.</li>
<li><b>Dates</b>: a start date in the future or an end date in the past means no runs. On a project backup, a monthly pipeline set back to Manual still kept its cron and an expired end date, which is confusing when you read the settings.</li>
<li><b>Not saved or not published</b>: check the trigger type really is Scheduled, and publish after changing it <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Fix</b>: convert the local time to UTC, for example 6 AM US Central = 12:00 UTC in winter, 11:00 UTC in summer. Pick which one the business wants, or adjust twice a year.</p>
<p><b>Prevent</b></p>
<ul>
<li>Write both times in the description: "11:00 UTC = 06:00 CDT".</li>
<li>Build date logic in code from UTC or the batch_id, not the local date, to avoid off-by-one-day errors around midnight.</li>
<li>The backup shows a TimeZone field (always UTC there) and a calendar option. Check whether your release lets you change them <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>`,
    tip: 'Give the exact conversion with daylight saving. Being concrete with an example scores better than just saying "it is UTC".'
  },
  't05-16': {
    s: 'The first step of the batch creates the batch_id, for example yyyyMMdd_HHmmss, and a Python transformer saves it with RunTimeParamSet.updateparam into a batch param set with the flag True, so it is stored in the database. Every later pipeline has that param set attached and uses {{Batch_Info.batch_id}} in paths, queries and table writes. I also write it to a batch status table for history. The EKG framework does the same with GenBatchDetails and the EKG Batch Information param set.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>Within one pipeline, or across pipelines and groups?</li>
<li>Can two batches overlap (for example weekly and intra-day)?</li>
<li>What should a rerun use: the same batch_id or a new one?</li>
</ul>
<p><b>Options by scope</b></p>
<table>
<tr><th>Scope</th><th>Mechanism</th></tr>
<tr><td>Next task in the same run</td><td>Response Variable (ExecuteQuery, ExecuteAPI), or a small <code>{{output_001}}</code> hand-off</td></tr>
<tr><td>Next task or next event-triggered pipeline</td><td><code>updateparam(..., False)</code>: not saved to the database</td></tr>
<tr><td>Any later pipeline, reruns, audit</td><td><code>updateparam(..., True)</code> plus a row in a Delta batch table</td></tr>
</table>
<p><b>Example</b></p>
<pre><code># Python transformer, first step of the batch
from datetime import datetime, timezone
batch_id = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
RunTimeParamSet.updateparam("Batch_Info", {"batch_id": batch_id}, True)
print("batch_id =", batch_id)</code></pre>
<p>Later pipelines (Batch_Info attached to their orchestrator, alias <code>batch</code>):</p>
<pre><code>Directory:   IN/DealerInv/{{batch.batch_id}}/
Spark SQL:   ... WHERE batch_id = '{{batch.batch_id}}'
Archive:     /Archive/Weekly/{{batch.batch_id}}</code></pre>
<p><b>Points an experienced engineer adds</b></p>
<ul>
<li><b>Separate param sets per batch type</b>, so the intra-day batch does not overwrite the weekly batch_id while it is running. On a manufacturing aftermarket project, the weekly and intra-day batches each had their own batch param set.</li>
<li><b>Reruns keep the same batch_id</b>, because the parameter has not changed. That is what you want for recovery. A full restart creates a new one.</li>
<li><b>Danger</b>: running a mid-chain pipeline by hand days later uses the last stored batch_id. Check it first.</li>
<li>In the project, updateparam was only called from Python transformers. PySpark steps returned values that a following Python step saved.</li>
<li>The General tab has an "Inherit Upstream Batch" setting (default None). It may be a built-in way to pass batch context, but the docs do not explain it <em class="uv">(not in the source docs, verify)</em>.</li>
</ul>
<p><b>Diagnose when a later step uses the wrong id</b>: Task Logs show the resolved values. Compare with the param set value and the batch table. Check whether another batch wrote the same param in between.</p>`,
    tip: 'Mention the flag True versus False difference and the overlapping-batches risk. Those two details separate real experience from tutorial knowledge.'
  },
  't05-17': {
    s: 'Code only references parameters, never literal values. Snowflake connection options such as database, schema, warehouse and role sit in a runtime param set, the private key in a protected system parameter, and mail lists in workspace parameters or a param set. Each tenant holds its own values. Workspace parameter values are not carried in backups or packages, which is useful here, and sensitive parameters come in unresolved, so prod values are never overwritten by dev.',
    a: `<p><b>Clarify first</b></p>
<ul>
<li>How is code promoted: packages (Create, Replace, Upsert) or workspace backup and restore?</li>
<li>Which values really differ: schema, warehouse, role, user, key, mail lists, file paths?</li>
</ul>
<p><b>Where each value lives</b></p>
<table>
<tr><th>Value</th><th>Where</th><th>Travels with package?</th></tr>
<tr><td>Snowflake database, schema, warehouse, role</td><td>Runtime param set, e.g. <code>SF_Conn.sf_options</code></td><td>Yes: check after import</td></tr>
<tr><td>Private key or password</td><td>Protected system parameter (o9syslv)</td><td>Arrives as an unresolved entity</td></tr>
<tr><td>Mail lists</td><td>Workspace parameters (o9userlv) or a param set</td><td>o9userlv values: no, schema only</td></tr>
<tr><td>Delta schema, tenant name, env name</td><td>System parameters, e.g. <code>{{o9.tenantname}}</code>, <code>{{o9.envname}}</code></td><td>Resolved per tenant automatically</td></tr>
</table>
<p><b>Example (PySpark read)</b></p>
<pre><code>sf_options = {{SF_Conn.sf_options}}     # sfURL, sfUser, sfDatabase,
                                        # sfSchema, sfWarehouse, sfRole
sf_options["pem_private_key"] = load_key("{{o9syslv.SF_Private_Key}}")
df = (spark.read.format("net.snowflake.spark.snowflake")
      .options(**sf_options)
      .option("query", "SELECT * FROM PART_MASTER_VIEW")
      .load())</code></pre>
<p>Email transformer: To = <code>{{o9userlv.Batch_Mail_To}}</code>, Subject = <code>[{{o9.envname}}] Weekly batch {{batch.batch_id}}</code>. (<code>load_key</code> stands for your own key-decoding helper.)</p>
<p><b>The trap</b>: a package import with Replace or Upsert can bring dev's runtime param set values into prod. So:</p>
<ul>
<li>Keep env-specific values in workspace parameters or protected parameters, which do not travel, or</li>
<li>keep environment param sets out of the package, or re-check them after every import.</li>
</ul>
<p>Whether a runtime param set's values are overwritten on Replace or Upsert depends on the release <em class="uv">(not in the source docs, verify)</em>. Test on a lower environment first.</p>
<p><b>Diagnose "prod is writing to the dev schema"</b>: the Task Logs show the resolved options (mask the key). Compare the param set value in prod, and check the last package import date.</p>
<p><b>Prevent</b></p>
<ul>
<li>A short post-import checklist: resolve Unresolved Entities, check environment param sets, check o9userlv mail lists, then run a small test pipeline.</li>
<li>Add <code>{{o9.envname}}</code> to every email subject, so a dev mail is never mistaken for prod.</li>
<li>Avoid <code>if env == "prod"</code> branches in code; let the values differ, not the code.</li>
</ul>`,
    tip: 'Use the fact that workspace parameter values do not travel with packages. Turning a "gotcha" into a design choice is a strong senior signal.'
  },
});
