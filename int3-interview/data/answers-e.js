window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't15-01': {
    s: 'Two ways: a Snowflake data store with Snowflake data nodes, or PySpark code that uses the Spark Snowflake connector to run a query and land the result as parquet in the Data Lake. Large EKG projects often use the PySpark route for flexibility.',
    a: `<p><b>Option 1: native Snowflake data store and data nodes.</b> Create a Snowflake data store (account URL, user, warehouse, database, schema, role, auth). Add Snowflake data nodes that point at tables or queries. Connect them to Data Lake nodes with a Pull connector.</p>
<p><b>Option 2: PySpark with the Spark Snowflake connector.</b> A PySpark transformer reads with <code>spark.read.format("net.snowflake.spark.snowflake")</code>, passing connection options and a <code>query</code>, then writes parquet to an IN folder in the Data Lake. The standard IN pipeline then picks it up.</p>
<pre>df = (spark.read.format("net.snowflake.spark.snowflake")
      .options(**sf_options)
      .option("query", sql_query)
      .load())
df.write.mode("overwrite").parquet(output_path)</pre>
<p><b>Why choose code?</b></p>
<ul>
<li>Queries can be built dynamically, with date windows and dealer filters.</li>
<li>Connection options and queries can be held in parameter sets.</li>
<li>One iterator pipeline can pull many views in parallel.</li>
<li>The code can log row counts and enforce consistent timestamp formats.</li>
</ul>
<p>Either way, keep credentials in protected parameters, never in code.</p>`,
    tip: 'Mention both options and say why a project might pick the code route. It shows you have seen a real implementation.'
  },
  't15-02': {
    s: 'Snowflake holds the public key against the service user, and the integration signs in with the matching private key instead of a password. In Int3 the private key and its passphrase are stored as protected parameters and passed to the connector at run time.',
    a: `<p><b>How it works</b></p>
<ol>
<li>Generate an RSA key pair. The public key is registered on the Snowflake service user (<code>ALTER USER ... SET RSA_PUBLIC_KEY</code>).</li>
<li>The private key, usually encrypted with a passphrase, is stored as a <b>protected/system parameter</b> in Int3, so it never appears in code or logs.</li>
<li>At run time the PySpark code loads the key with the <code>cryptography</code> library, decrypts it with the passphrase, and converts it to an unencrypted PKCS8 string without PEM headers.</li>
<li>That string is passed to the connector as <code>pem_private_key</code> in the options.</li>
</ol>
<p><b>Why key-pair</b></p>
<ul>
<li>No passwords to rotate in code.</li>
<li>Works with MFA policies on human accounts.</li>
<li>It's the recommended method for service users.</li>
</ul>
<p><b>Failure mode:</b> "key decryption failed" means the passphrase is wrong, the key was pasted incompletely, or it was rotated on one side only. The fix is a coordinated key rotation with the Snowflake admin.</p>`,
    tip: 'Never paste or log the key while debugging. Saying that unprompted signals security awareness.'
  },
  't15-03': {
    s: 'So that dates come through exactly the same way on every run. Setting the session timezone to GMT and fixing the timestamp output formats in a preaction removes surprises from user or account defaults and keeps the IN layer\'s datatype and parser checks stable.',
    a: `<p>Snowflake renders timestamps using session parameters: TIMEZONE and TIMESTAMP_NTZ/LTZ/TZ_OUTPUT_FORMAT. If you don't set them, the values depend on the account or user defaults, which can change or differ between environments.</p>
<p>The connector's <code>preactions</code> option runs SQL before the read:</p>
<pre>alter session set timezone = 'GMT',
  timestamp_ntz_output_format = 'YYYY-MM-DD HH24:MI:SS.FF3'</pre>
<p><b>Benefits</b></p>
<ul>
<li>Consistent UTC/GMT times. o9 schedules are UTC too.</li>
<li>Strings match the format the IN validations expect, so datatype and parser checks don't reject good rows.</li>
<li>No day-boundary shifts when data is bucketed by day or week.</li>
</ul>
<p>Some queries also wrap date columns in <code>TO_VARCHAR(col, 'YYYY-MM-DD HH24:MI:SS')</code> for the same reason.</p>`,
    tip: 'Tie it to a real symptom, for example records shifting a day or failing datatype checks, to show practical experience.'
  },
  't15-04': {
    s: 'Use an iterator pipeline. A preceding Python step builds a list of query definitions and saves it to a parameter, and the iterator creates one run per entry, so each view is pulled in parallel by the same PySpark code.',
    a: `<ol>
<li><b>Build the list.</b> A Python transformer holds entries like <code>{name, query, output_path}</code>. It can inject runtime values, such as replacing <code>{start_date}</code>/<code>{end_date}</code> for forecast feeds. It saves the full list and a list of names with <code>RunTimeParamSet.updateparam(..., True)</code>.</li>
<li><b>Iterate.</b> The pull pipeline uses that names list as its <b>iterator parameter</b>. Int3 creates one DAG per item, and they run in parallel within pool limits.</li>
<li><b>Generic code.</b> Each run looks up its entry by name, reads Snowflake with that query, and writes parquet to <code>EKG_IN/&lt;output_path&gt;</code>.</li>
<li><b>Continue.</b> When all iterations succeed, an event trigger starts the IN validation pipelines.</li>
</ol>
<p><b>Benefits</b></p>
<ul>
<li>Adding a feed means adding a list entry, not a new pipeline.</li>
<li>Failures are isolated per feed, and you rerun just that iteration.</li>
</ul>
<p>Control concurrency with transformer pools so Snowflake and Spark aren't overloaded.</p>`,
    tip: 'Compare it to an SSIS Foreach Loop with parallel execution. Interviewers like the analogy.'
  },
  't15-05': {
    s: 'You create an SFTP data store and a source data node for the folder and files, then Pull them into a Data Lake node. Int3 runs it as a data-transfer operator that uses rclone to copy the files.',
    a: `<ol>
<li><b>SFTP data store:</b> host, port, user, and password or key (sensitive values become parameters).</li>
<li><b>Source flat-file node:</b> directory, file pattern, type (CSV, Parquet...), delimiter, header option, optional files, and number of files.</li>
<li><b>Data Lake node</b> in the receiving pipeline, then a <b>Pull</b> connector from the SFTP node to it. The Data Lake pipeline is the orchestrator.</li>
<li>At run time the <b>O9DataTransferOperator</b> copies the files with rclone.</li>
</ol>
<p><b>Behaviour to know</b></p>
<ul>
<li>If a non-optional file is missing, the transfer <b>polls</b>, by default every 10 seconds for up to about an hour, and the task can show as deferred. Use Kill Execution if it's stuck.</li>
<li>A wrong path shows up as "Retry on Failure" messages in the task logs.</li>
<li>Polling behaviour can be tuned with workspace parameters (Source Remote Polling Config).</li>
</ul>
<p>After landing, PySpark transforms or EKG IN pipelines process the files.</p>`,
    tip: 'Mention the polling behaviour. Not knowing why a transfer "hangs" is a classic beginner gap.'
  },
  't15-06': {
    s: 'Mark the file as optional on the source data node so a missing file doesn\'t block the pipeline, and make downstream logic tolerate empty input. For files that must be there, keep them mandatory and alert when they\'re late instead of loading partial data.',
    a: `<ul>
<li><b>Optional File(s)</b> and <b>Number of Files</b> on source nodes tell Int3 not to wait for, or fail on, absent files. These settings only matter on source nodes.</li>
<li>Downstream code should handle an empty DataFrame: skip the write, or write an empty dataset deliberately, and log it.</li>
<li>For mandatory feeds, use the default polling but put a time limit in the batch design. Send a clear email listing the missing files.</li>
<li>Use a <b>signal or control file</b>, or a freshness table, so the batch knows a feed is complete before reading it. This avoids reading half-written files.</li>
<li>Decide the business rule per feed: <b>skip</b> (keep last cycle's data), <b>null out</b>, or <b>abort the batch</b>.</li>
</ul>
<p>Document which feeds are optional. Planners need to know whether "no file" means "no change" or "no data".</p>`,
    tip: 'Always ask the business which rule applies. It shows you think beyond the tool.'
  },
  't15-07': {
    s: 'With the EKG SAP adapter, raw SAP tables such as MARC are defined as the IN tables and mapped field by field to the ODM tables in the EKG Configurator. You skip converting SAP data into the standard o9 IN format first.',
    a: `<p><b>Standard EKG:</b> the customer sends files in o9\'s IN format, then IN, ODM and LSU.</p>
<p><b>SAP adapter:</b></p>
<ul>
<li>Create the Configurator project from the SAP flavour of the PMM dataspec.</li>
<li>In the <b>Table List</b>, add SAP tables with table group SAP(IN) and table type IN.</li>
<li>In <b>Field Level Mapping</b>, map SAP fields to the ODM columns, for example plant/material fields into an item-site ODM table.</li>
<li>In <b>RAW-IN</b>, configure the extracted files (CSV or Parquet, wildcard path, delimiter).</li>
<li>Publish, then generate the pipelines on the Deployment tenant.</li>
</ul>
<p><b>What it doesn't cover:</b> how data leaves SAP (extractors, ODP, IDoc, RFC). That's the customer's or middleware team\'s job, landing files on SFTP or cloud storage.</p>
<p><b>Benefit:</b> less custom transformation, and reuse of standard SAP-to-o9 mappings.</p>`,
    tip: 'Be honest that SAP extraction itself sits outside Int3, then explain where the adapter starts.'
  },
  't15-08': {
    s: 'Download data from GraphCube with an IBPL query on a GraphCube node, push it into the Data Lake, shape it with PySpark, then push or write it to the target: files to SFTP or cloud storage, a Snowflake table, or an API.',
    a: `<ol>
<li><b>Extract:</b> a GraphCube data node with the IBPL Query type, so the GraphCube pipeline <b>pushes</b> into a Data Lake node (O9DownloadDsvOperator).</li>
<li><b>Transform:</b> PySpark renames columns to the customer format, filters, and applies number and date formats.</li>
<li><b>Deliver:</b>
  <ul>
  <li><b>Files:</b> write CSV to an outbound folder, then push to an SFTP or ADLS/S3 data store.</li>
  <li><b>Database:</b> write with the Spark Snowflake connector, usually with a separate write user and schema.</li>
  <li><b>API:</b> an ExecuteAPI or Python transformer posts the payload.</li>
  </ul></li>
<li><b>Control:</b> name files with batch_id and date, send a completion email, and archive what was sent.</li>
</ol>
<p>Schedule outbound runs after the planning procedures finish, so you export final numbers, not intermediate ones.</p>`,
    tip: 'Mention idempotency for outbound: a rerun must not send duplicates to the customer.'
  },

  't16-01': {
    s: 'I start with requirements and data contracts, then design the layers: land raw files, validate in IN, apply business rules in ODM, shape for GraphCube in LSU, load dimensions before facts, then add orchestration, error handling and monitoring.',
    a: `<ol>
<li><b>Discover:</b>
  <ul>
  <li>source system, format, frequency, volume, full or delta</li>
  <li>keys and grain</li>
  <li>which o9 dimensions and measures the data feeds</li>
  <li>the owner of every rule</li>
  </ul>
  Agree a data contract (columns, types, mandatory fields).</li>
<li><b>Connect:</b> data store (SFTP, Snowflake, ADLS), source nodes, and a Pull into the Data Lake.</li>
<li><b>IN:</b> mandatory, datatype, format and duplicate checks. Error records go to the error tables and back to the customer.</li>
<li><b>ODM:</b>
  <ul>
  <li>cleansing (trim, defaults)</li>
  <li>code mapping</li>
  <li>derivations and aggregation (daily to weekly)</li>
  <li>master data checks</li>
  </ul></li>
<li><b>LSU:</b> rename to GraphCube columns, split per entity, net-change if needed.</li>
<li><b>Load:</b> <b>dimensions first</b>, then facts. Push to GraphCube.</li>
<li><b>Post-load:</b> procedures and plugins, such as the variance calculation.</li>
<li><b>Orchestrate:</b> triggers, batch_id, set the tenant inactive and active again, full tenant backup, start/end/failure emails.</li>
<li><b>Operate:</b> logging, row counts, reconciliation, archiving, runbook.</li>
</ol>
<p>Where possible I use the EKG Configurator to generate the layers and keep custom code to user exits.</p>`,
    tip: 'Structure beats detail here. Say the steps in order, then offer to go deeper on any one.'
  },
  't16-02': {
    s: 'First I check whether o9 needs the column. If it does, I add it through every layer: source query or node, the IN fields, the ODM mapping, the LSU output and the GraphCube attribute. Then I regenerate or update the pipelines, test in dev and promote. If it doesn\'t, I confirm it\'s safely ignored.',
    a: `<ol>
<li><b>Impact:</b> is it needed in planning? Does it change the grain or key? Is it mandatory?</li>
<li><b>Model:</b> if it\'s new to o9, the functional or model team adds the attribute or measure in GraphCube via Config 2.0.</li>
<li><b>Pipelines:</b>
  <ul>
  <li>The source query: <code>SELECT *</code> picks it up automatically, an explicit column list does not.</li>
  <li>The IN field list. Otherwise column-mismatch handling silently drops it.</li>
  <li>ODM mapping, LSU mapping and the GraphCube column name.</li>
  <li>With EKG Configurator: add the field and its mapping, publish, then use <b>Incremental Create</b>. Watch out for "Is High Code" pipelines whose custom code you must protect.</li>
  </ul></li>
<li><b>Test:</b> run in dev with sample data, check the Delta tables and GraphCube.</li>
<li><b>Promote:</b> package with Upsert, fix unresolved entities, publish.</li>
</ol>
<p>Also confirm the column won\'t break existing validations, such as datatype or duplicate keys.</p>`,
    tip: 'Mention that silent column drops are a real risk. It shows you know the framework.'
  },
  't16-03': {
    s: 'Acknowledge and assess impact, find the failed step in the failure email or Monitor Logs, fix the root cause, rerun from the failure point, confirm the batch completes and the tenant is active again, then communicate and write up the root cause.',
    a: `<ol>
<li><b>Triage (first 10 minutes):</b> which batch and step failed? Is the tenant left inactive? Are planners blocked? Will the next batch be blocked by the "batch running" status?</li>
<li><b>Diagnose:</b> Monitor Logs, the failed run, the failed operator, Task Logs. Search for Traceback or Error. Check Spark Logs or Cluster Job Details for Spark issues.</li>
<li><b>Classify the cause:</b>
  <ul>
  <li><b>Data:</b> a bad file, or too many errors.</li>
  <li><b>Code:</b> a recent change.</li>
  <li><b>Platform:</b> Spark resources, timeouts.</li>
  <li><b>Upstream:</b> source not refreshed, credentials expired.</li>
  </ul></li>
<li><b>Fix and resume:</b> correct, publish if code changed, then <b>Rerun</b> from the failed step. Execute the next pipeline manually if an event window was missed.</li>
<li><b>Verify:</b> the batch reaches its end step, the tenant is active, status flags are cleared, files are archived, counts are reconciled.</li>
<li><b>Communicate:</b> tell stakeholders the impact and expected time. Follow with a root-cause note and a preventive action (alert, validation, retry).</li>
</ol>`,
    tip: 'Mention the cleanup items: tenant state, the status flag, and blocked next runs. That separates experienced people from beginners.'
  },
  't16-04': {
    s: 'Trace the record backwards layer by layer: GraphCube, then the LSU file, the ODM table, the IN table and the source. Find the layer where the value first goes wrong, then check that layer\'s rules, filters, mappings and the post-load procedures.',
    a: `<ol>
<li><b>Pin it down:</b> exact item, location, time, measure, version, the expected value and the source of truth.</li>
<li><b>GraphCube:</b> run an IBPL select for that intersection. Check whether a procedure later overwrote the value.</li>
<li><b>LSU file:</b> was the value sent? With net change, was the row skipped because the system thought it unchanged?</li>
<li><b>ODM:</b> was the row filtered out (is_valid -2, a master data check), aggregated wrongly, or mapped to another code?</li>
<li><b>IN:</b> did the row arrive? Check the error table for that key and batch_id.</li>
<li><b>Source:</b> was the data refreshed before the batch? Check freshness or signal tables.</li>
<li><b>Fix the layer at fault</b>, reload, and add a reconciliation check so it\'s caught next time.</li>
</ol>
<p>Common causes:</p>
<ul>
<li>stale source data</li>
<li>duplicate handling keeping the wrong row</li>
<li>a unit or date bucketing mismatch</li>
<li>a missing dimension member, so the fact is rejected</li>
<li>a post-load procedure overwriting the value</li>
<li>the wrong version</li>
</ul>`,
    tip: 'Say "I trace backwards layer by layer". It\'s the single phrase interviewers want to hear.'
  },
  't16-05': {
    s: 'Measure first: find the critical path from run times. Then parallelise independent steps, right-size Spark, cut data volume with incremental loads and filters, merge small tasks, and fix slow transformations such as skew, wide joins and too many small files.',
    a: `<ol>
<li><b>Measure:</b> pull per-pipeline start and end times (batch statistics tables, Monitor Logs). Draw the critical path.</li>
<li><b>Parallelise:</b> remove unnecessary serial dependencies, use iterators for repeated work, and check transformer pool limits aren\'t starving parallel tasks.</li>
<li><b>Reduce data:</b>
  <ul>
  <li>incremental or net-change loads instead of full</li>
  <li>pull only the date windows and dealers needed</li>
  <li>skip feeds the signal check says didn\'t change</li>
  </ul></li>
<li><b>Spark tuning:</b>
  <ul>
  <li>right-size the Spark param sets (avoid XL for small jobs)</li>
  <li>adaptive query execution</li>
  <li>broadcast small dimensions</li>
  <li>fix skew</li>
  <li>avoid repeated <code>count()</code> and <code>toPandas()</code></li>
  <li>cache only when data is reused</li>
  </ul></li>
<li><b>Task overhead:</b> use Task Merge Optimization so tiny transformers don\'t each pay start-up cost.</li>
<li><b>GraphCube side:</b> post-load procedures are often the long pole. Run them per set in parallel and only for changed scope.</li>
</ol>
<p>Agree a target time and re-measure after each change.</p>`,
    tip: 'Lead with "measure the critical path". Optimising without data is a red flag.'
  },
  't16-06': {
    s: 'Keep a snapshot of what was last loaded, compare the new full extract against it with a key-based, full-row comparison, and send only inserts, updates and deletes (deletes as nulls). If the source can provide changes directly, filter at the source instead.',
    a: `<p><b>Approach A: source-side delta.</b> If the source has a reliable change timestamp or CDC, pull only rows changed since the last successful batch, using a watermark stored in a control table or parameter. Handle deletes separately with soft-delete flags.</p>
<p><b>Approach B: compare snapshots (net change).</b></p>
<ol>
<li>Keep a last-run table: the previous load, or an LSD download of GraphCube.</li>
<li><b>New or changed:</b> <code>current EXCEPT last_run</code>, a full-row comparison.</li>
<li><b>Deleted:</b> keys in last_run but not in current. Emit them with null measures so GraphCube clears them.</li>
<li>Load only that change set. After success, overwrite last_run with current.</li>
</ol>
<p><b>Approach C: partition-level replace.</b> Delete and reload only the affected slice, for example the dealers that sent new data.</p>
<p><b>Safeguards</b></p>
<ul>
<li>Update the snapshot only after a successful load.</li>
<li>Run a periodic full refresh to correct drift.</li>
<li>Reconcile counts.</li>
</ul>`,
    tip: 'Always mention deletes. Most candidates forget that incremental loads must handle removed records.'
  },
  't16-07': {
    s: 'Usually data or rules, not the UI: the item may be missing from the latest master feed, flagged by a deletion indicator, rejected by validation, filtered by a hierarchy or access rule, or the planner may be on a different version or filter.',
    a: `<p>Check these in order:</p>
<ol>
<li><b>UI context:</b> version, filters, time window, the planner\'s access rights and security. Can an admin see it?</li>
<li><b>Dimension:</b> does the member exist in GraphCube? Was a deletion indicator set because no fact data references it any more?</li>
<li><b>Master feed:</b> was the item in the latest extract? Was it rejected (missing mandatory attribute, duplicate, failed hierarchy check)? Look in the error tables for that batch.</li>
<li><b>Facts:</b> data was nulled out or net-change sent nulls because the source stopped sending the item.</li>
<li><b>Mapping:</b> a code change or supersession mapped it to a new item.</li>
</ol>
<p>Then explain the cause to the planner and fix the source or the rule. Don\'t patch GraphCube by hand.</p>`,
    tip: 'Start with the planner\'s context (version, filters, access) before diving into pipelines. Quick wins earn trust.'
  },
  't16-08': {
    s: 'Pull the forecast file into the Data Lake, cleanse and validate it, aggregate daily to weekly, map customer codes to o9 codes, load dimensions then facts into GraphCube, run the variance procedure, and wrap it all in a batch with the tenant inactive/active, a full tenant backup and emails.',
    a: `<ol>
<li><b>Ingest:</b> SFTP data store, then a Pull into a Data Lake raw node (the Data Lake pipeline is the orchestrator).</li>
<li><b>Cleanse (PySpark):</b>
  <ul>
  <li>trim strings</li>
  <li>default blanks (for example to "Undefined")</li>
  <li>cast types</li>
  <li>drop or flag rows missing mandatory keys</li>
  <li>dedupe</li>
  </ul></li>
<li><b>Aggregate:</b> join to the time master to get the week, then <code>groupBy(item, location, week).sum(qty)</code>.</li>
<li><b>Map:</b> join to the mapping file (customer code to o9 code). Unmapped rows go to an error output.</li>
<li><b>Load:</b> push dimension files first, then the forecast measure group (Push connector to GraphCube).</li>
<li><b>Variance:</b> an ExecuteQuery runs the procedure computing <code>(Forecast - Actual) / Actual</code>, guarding against division by zero.</li>
<li><b>Batch wrapper:</b>
  <ol>
  <li>start email</li>
  <li>SetTenantInactive</li>
  <li>wait 30-60 seconds</li>
  <li>loads and procedures</li>
  <li>SetTenantActive</li>
  <li>full tenant backup</li>
  <li>completion email</li>
  </ol>
  A failure alert goes on the orchestrator.</li>
</ol>
<p>Parameterise paths, versions and email lists. Schedule with cron in UTC.</p>`,
    tip: 'Draw it as boxes and arrows if there is a whiteboard. Structure wins case questions.'
  },
  't16-09': {
    s: 'Don\'t load until the feed is complete. Use signal or control files, freshness timestamps or expected file counts, wait for a bounded time, then either skip the feed (keep last cycle\'s data) or abort with a clear alert. Late data is picked up in the next run.',
    a: `<ul>
<li><b>Completeness signals:</b> a trigger or control file written last, a freshness table (data-ready timestamp per interface), or the expected number of files on the source node.</li>
<li><b>Bounded wait:</b> polling with a timeout. Never wait forever.</li>
<li><b>Per-feed policy:</b> mandatory feeds abort or alert. Optional feeds are skipped and keep last cycle\'s data, with a warning email listing them.</li>
<li><b>Partial files:</b> validate the row count against a trailer or control total. Reject the file rather than load half of it.</li>
<li><b>Late-arriving data:</b> design incremental loads so the next run picks it up, using upserts and net change keyed on business keys so nothing is duplicated.</li>
<li><b>Audit:</b> log what was loaded per batch_id, so you can answer which data a plan was built on.</li>
</ul>`,
    tip: 'Name the business decision: skip, use last cycle\'s data, or abort. It\'s a stakeholder conversation, not just code.'
  },
  't16-10': {
    s: 'Every step should give the same result if run twice: overwrite or replace the scope you own instead of appending blindly, key everything on batch_id and business keys, update watermarks and snapshots only after success, and make outbound sends deduplicated.',
    a: `<ul>
<li><b>Write modes:</b> use <code>overwrite</code> for staging and IN tables, and delete-then-insert or merge for the affected slice (for example per dealer). Append only to logs and error history.</li>
<li><b>Keys:</b> dedupe on business keys. Carry a batch_id on every record and log.</li>
<li><b>State updates last:</b> watermarks, last-run snapshots and "batch complete" flags change only after the step succeeds.</li>
<li><b>Restart from failure:</b> Rerun resumes from the failed task with the same parameters (same batch_id), so earlier steps aren\'t duplicated.</li>
<li><b>GraphCube loads:</b> loading the same values again is harmless. Avoid procedures that increment values, or guard them.</li>
<li><b>Files:</b> archive by batch_id and don\'t reprocess archived files. Outbound filenames include batch_id so a resend can be detected.</li>
</ul>
<p>Test it: run a batch twice in dev and compare the results.</p>`,
    tip: 'Use the word "idempotent" and give a concrete example, such as the Append-mode duplicate-file trap.'
  },
  't16-11': {
    s: 'Treat it as a mapping problem: keep an old-to-new key mapping (supersession) so history and open data move to the new key, decide with planners whether the old member is retired or kept, and avoid creating duplicates under both keys.',
    a: `<ol>
<li><b>Clarify the rule:</b> is it a pure rename (same thing) or a replacement or supersession (a new item takes over demand)?</li>
<li><b>Mapping table:</b> from-key, to-key and effective date, supplied by the source or maintained in o9.</li>
<li><b>ODM:</b> apply the mapping so facts arrive under the new key. Keep the old key\'s history if planners need it.</li>
<li><b>GraphCube:</b> create the new member. Retire the old one through deletion indicators or attributes. Planning procedures may need to copy history to the new member.</li>
<li><b>Validate:</b> no double counting between the old and new keys, and reconcile totals.</li>
</ol>
<p>Agree the approach with the functional consultant. It affects forecasting history, not just integration.</p>`,
    tip: 'Mention supersession chains. Real supply chain data is full of them.'
  },
  't16-12': {
    s: 'A data flow diagram, the interface specs (source, format, frequency, columns, keys, rules), the pipeline and batch structure with triggers, parameters and schedules, error handling and alerts, a runbook for failures and reruns, and the known issues and contacts.',
    a: `<ul>
<li><b>Architecture:</b> source to Data Lake to layers to GraphCube, plus outbound.</li>
<li><b>Interface catalogue:</b> per feed: source object, frequency, full or delta, grain and key, column mapping, validations, business rules, owner.</li>
<li><b>Orchestration:</b> batch sequence, triggers (timer, event, API), dependencies, pools, schedules in UTC.</li>
<li><b>Configuration:</b> parameter sets and what each value controls, environment differences, Spark sizes.</li>
<li><b>Operations runbook:</b> how to monitor, common failures and fixes, how to rerun or restart, how to reset status flags and the tenant state, who to call.</li>
<li><b>Data quality:</b> error tables, thresholds, reconciliation queries.</li>
<li><b>Change process:</b> packaging, promotion steps, "Is High Code" pipelines, custom code locations (user exits).</li>
</ul>`,
    tip: 'Offer to show a runbook you have written. Concrete artefacts impress.'
  },

  't17-01': {
    s: 'A Pipeline Group is like an SSIS package, a pipeline like a data flow, a data store like a connection manager, transformers like tasks and transformations, parameter sets like project parameters and environments, Publish like deployment, and triggers like SQL Agent schedules.',
    a: `<table>
<tr><th>SSIS / SSMS</th><th>Int3</th></tr>
<tr><td>Connection manager</td><td>Data Store</td></tr>
<tr><td>Source / destination component</td><td>Data Node</td></tr>
<tr><td>Data flow task</td><td>Pipeline (one data store)</td></tr>
<tr><td>Package</td><td>Pipeline Group</td></tr>
<tr><td>Precedence constraint</td><td>Data connector / event trigger</td></tr>
<tr><td>Parent package (Execute Package)</td><td>Orchestrator pipeline / ExecuteAPI</td></tr>
<tr><td>Script task, derived column, lookup</td><td>Python, PySpark, Spark SQL transformers</td></tr>
<tr><td>Execute SQL Task</td><td>ExecuteQuery (IBPL), Spark SQL</td></tr>
<tr><td>Project parameters, environments</td><td>Runtime parameter sets</td></tr>
<tr><td>Foreach Loop</td><td>Iterator parameter</td></tr>
<tr><td>Deploy to SSISDB</td><td>Publish (generates an Airflow DAG)</td></tr>
<tr><td>SQL Agent job</td><td>Timer or event trigger</td></tr>
<tr><td>SSISDB execution reports</td><td>Monitor Logs</td></tr>
<tr><td>.ispac deployment</td><td>Packages (Create / Replace / Upsert)</td></tr>
<tr><td>Staging tables in SQL Server</td><td>Delta tables in the Data Lake</td></tr>
</table>`,
    tip: 'Use this mapping to show you ramp up fast, but also say where the analogy breaks: distributed Spark, Airflow, GraphCube.'
  },
  't17-02': {
    s: 'Thinking in row-by-row, single-server terms: forgetting to republish, publishing the wrong pipeline, appending instead of overwriting, collecting big data to the driver, assuming local time, and treating GraphCube like a SQL table.',
    a: `<ul>
<li><b>Forgetting to Publish:</b> edits don\'t run until the DAG is regenerated.</li>
<li><b>Running a non-orchestrator pipeline:</b> only its own part publishes or runs.</li>
<li><b>Append mode by default:</b> reruns pile up duplicate files and rows.</li>
<li><b>Driver-side thinking:</b> <code>toPandas()</code> or <code>collect()</code> on big data, Python loops instead of Spark operations.</li>
<li><b>Local time:</b> schedules are UTC.</li>
<li><b>Relational thinking about GraphCube:</b> no UPDATE statements. You load dimensions before facts, in GraphCube\'s column format.</li>
<li><b>Hard-coding values:</b> SSIS configs become parameter sets. Never hard-code paths or credentials.</li>
<li><b>Expecting immediate failures:</b> missing files poll and Spark tasks defer. Learn the states.</li>
<li><b>Editing generated code freely:</b> in EKG, put custom logic in user exits, or mark the pipeline High Code.</li>
</ul>`,
    tip: 'Admitting the pitfalls you have already learned makes you sound self-aware, not inexperienced.'
  },
  't17-03': {
    s: 'TEMPLATE, personalise it: "I\'m a data integration developer with [X] years in SQL Server and SSIS, building ETL for [domain]. Recently I moved into o9 Integration 3.0 on a manufacturing aftermarket planning project with weekly and intra-day batches from Snowflake, and I want to grow as an o9 integration consultant."',
    a: `<p><b>Structure (about 90 seconds): Present, Past, Future.</b></p>
<ol>
<li><b>Present:</b> "I currently work on [role] in o9 Int3 on a manufacturing aftermarket project: pipelines across the IN, ODM and LSU layers, batch monitoring and fixes, and Snowflake ingestion."</li>
<li><b>Past:</b> "Before that I spent [X] years with SSIS and SSMS: [N] packages, [volume], performance tuning, [achievement with a number]."</li>
<li><b>Why o9:</b> "I like that integration directly drives planning decisions. A data issue shows up as a wrong plan, so quality matters. Moving from SSIS to Spark and Airflow has been a natural step up."</li>
<li><b>Future:</b> "I want to own end-to-end integration design for o9 implementations."</li>
</ol>
<p><b>Example line:</b> "In my SSIS work I cut a nightly load from [4h] to [1h] by [change]. I bring the same mindset to Spark tuning in Int3."</p>`,
    tip: 'Practise it aloud with a timer, and end on why this role, so the interviewer has a hook for the next question.'
  },
  't17-04': {
    s: 'TEMPLATE: "On a manufacturing aftermarket planning project, data came from Snowflake into o9 through EKG layers. A weekly full batch and intra-day dealer-level batches fed demand, inventory and open-order data into GraphCube, followed by planning procedures. I worked on [your part]."',
    a: `<p><b>Use this outline. Describe patterns, not client names.</b></p>
<ul>
<li><b>Context:</b> an aftermarket parts planning solution. Dealers\' inventory, open orders, demand and forecasts are integrated into o9.</li>
<li><b>Architecture:</b>
  <ul>
  <li>Snowflake views are pulled via the Spark connector by an iterator pipeline.</li>
  <li>IN validation, then ODM business rules, then LSU shaping, then GraphCube.</li>
  <li>LSD downloads support net-change and outbound files.</li>
  </ul></li>
<li><b>Batches:</b>
  <ul>
  <li><b>Weekly full refresh:</b> tenant inactive, backup, loads, about 70 planning procedures run in parallel dealer sets, tenant active, archive.</li>
  <li><b>Intra-day:</b> only dealers with new data, reloaded per dealer.</li>
  </ul></li>
<li><b>Controls:</b>
  <ul>
  <li>polling, so batches never overlap</li>
  <li>a source freshness check</li>
  <li>error tables and thresholds</li>
  <li>reconciliation</li>
  <li>failure and summary emails</li>
  </ul></li>
<li><b>My role:</b> [built / supported / monitored X], [fixed Y], [improved Z by N%].</li>
<li><b>Challenge and learning:</b> [one specific issue and what you changed].</li>
</ul>
<p>Keep numbers approximate and never share client names, credentials or screenshots.</p>`,
    tip: 'Say "I can\'t share client specifics, but the design was..." Interviewers respect confidentiality.'
  },
  't17-05': {
    s: 'TEMPLATE (STAR): Situation, a batch failed or data was wrong. Task, restore it by a deadline. Action, how you diagnosed and fixed it. Result, the outcome, plus what you changed to prevent it happening again.',
    a: `<p><b>STAR template, personalise it:</b></p>
<ul>
<li><b>Situation:</b> "The weekly planning batch failed midway on [day]. The tenant was left inactive and planners had a review that morning."</li>
<li><b>Task:</b> "I had to restore the batch and make the tenant available within [N] hours."</li>
<li><b>Action:</b> "I traced the failure in Monitor Logs to [a PySpark step / a Snowflake pull]. The root cause was [an unexpected null key / an expired credential / a resource limit]. I [fixed the data or the code], republished, reran from the failed step, and checked that downstream steps started. I confirmed the tenant was active again and reconciled counts."</li>
<li><b>Result:</b> "The batch completed by [time], planners were unaffected or only briefly affected, and I added [a validation, alert or retry] so it hasn\'t recurred."</li>
</ul>
<p><b>Good example themes:</b></p>
<ul>
<li>duplicate rows from an Append mode</li>
<li>a source not refreshed before the batch</li>
<li>a slow job fixed by right-sizing Spark</li>
<li>a missed event window, so the next step was triggered manually</li>
</ul>`,
    tip: 'Spend most of the time on Action, and always end with the preventive fix.'
  },
  't17-06': {
    s: 'I treat planners and functional consultants as the owners of business rules. I clarify how data is used in planning, agree rules and the meaning of each field with them, show sample outputs early, and explain data issues in business terms, not pipeline terms.',
    a: `<ul>
<li><b>Understand usage:</b> which screens and measures a feed drives, and what "wrong" looks like to a planner.</li>
<li><b>Agree rules in writing:</b> defaults, mappings, how to treat missing data, cut-off times.</li>
<li><b>Show early:</b> sample loads in dev and a quick review with the functional consultant before building everything.</li>
<li><b>Communicate incidents:</b> impact first ("Inventory for 20 dealers is one day old"), then the time to fix, then the root cause later.</li>
<li><b>Bridge roles:</b> the model team owns GraphCube changes, the integration team owns pipelines. I coordinate dependencies such as new attributes.</li>
</ul>`,
    tip: 'Give a short example of translating a technical issue into business impact.'
  },
  't17-07': {
    s: 'I clarify by asking concrete questions with sample data, write down assumptions and get them confirmed, build in small steps that are easy to change (parameters, user exits), and manage scope changes openly with the effort and impact.',
    a: `<ul>
<li><b>Clarify with examples:</b> "For this row, what should happen?" Sample data settles debates fast.</li>
<li><b>Document assumptions:</b> share them and ask for confirmation, so silence isn\'t treated as agreement.</li>
<li><b>Design for change:</b>
  <ul>
  <li>rules in parameter sets or mapping tables, not hard-coded</li>
  <li>custom logic in user exits</li>
  <li>configurator-generated layers where possible</li>
  </ul></li>
<li><b>Iterate:</b> deliver a thin end-to-end slice first, then enrich it.</li>
<li><b>Change control:</b> new asks get an impact estimate (layers touched, testing, batch time) and a priority decision from the lead.</li>
</ul>`,
    tip: 'Mention a time sample data resolved a disagreement. It\'s a memorable story.'
  },
  't17-08': {
    s: 'Ask about the role and the environment: which solutions and source systems they integrate, how much is EKG Configurator versus custom code, how they handle production support, and what success looks like in the first 90 days.',
    a: `<ul>
<li>Which o9 solutions and industries will I work on? Demand planning, supply planning, retail?</li>
<li>What are the typical source systems: SAP, Snowflake, files over SFTP, APIs?</li>
<li>How much of the integration is generated by the EKG Configurator versus custom PySpark?</li>
<li>How are environments, promotion (packages) and code review handled?</li>
<li>What does production support look like: on-call, batch windows, SLAs?</li>
<li>What does success look like in the first 3 months?</li>
<li>What is the hardest integration challenge the team faces right now?</li>
<li>Is there o9 Academy or certification support for new joiners?</li>
</ul>`,
    tip: 'Pick two or three questions, and listen. A good follow-up on their answer beats a long list.'
  }
});
