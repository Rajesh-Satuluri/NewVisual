window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {

  /* ---------------- t05: Parameters, Triggers & Scheduling ---------------- */

  't05-01': {
    s: 'Int3 has three kinds of parameters: runtime parameters (your own param sets), iterator parameters (a list that fans one pipeline out into many runs), and system parameters that the platform fills in, like the current date or tenant name.',
    a: `<p>Int3 groups parameters into three families:</p>
<ul>
<li><b>Runtime parameters</b>: values you define yourself. You first create a <b>ParamSet Schema</b> (parameter names, data type such as String, Integer or List, and whether each is required), then a <b>Runtime ParamSet</b> that holds the actual values. You attach it to a pipeline with an alias and reference values as <code>{{alias.param}}</code>.</li>
<li><b>Iterator parameters</b>: a list (usually a list of dictionaries) attached as the pipeline iterator. Int3 generates one run or DAG per list entry, which is like a Foreach loop.</li>
<li><b>System parameters</b>: platform values under the <code>o9</code> alias, such as <code>{{o9.currentdate}}</code>, <code>{{o9.tenantname}}</code> and <code>{{o9.dlbasepath}}</code>.</li>
</ul>
<p>There are also <b>workspace parameters</b> (the <code>o9userlv</code> local values), which hold workspace-wide settings such as alert email recipients and API timeouts. Sensitive values such as passwords and keys are stored as protected parameters automatically.</p>`,
    tip: 'Mention the schema → runtime param set → alias → {{alias.param}} chain; it shows you have actually built one.'
  },

  't05-02': {
    s: 'Create a ParamSet Schema that defines the names and types, create a Runtime ParamSet with the values, attach it to the orchestrator pipeline with an alias, and use {{alias.param}} in node paths, queries or code.',
    a: `<ol>
<li><b>Param Sets → Schema</b>: define each parameter's name, data type (String, Integer, List) and whether it is required.</li>
<li><b>Runtime ParamSet</b>: create one based on that schema and fill in the values.</li>
<li><b>Attach</b> it to the pipeline under <b>Settings → PARAMETERS</b> with an <b>alias</b>. Attach it to the <b>orchestrator</b>, because its parameters are then available to the connected pipelines too.</li>
<li><b>Reference</b> it anywhere text is accepted: a node directory such as <code>raw/{{src.Directory}}/</code>, a file name, an IBPL query, API body or PySpark code (<code>batch_id = "{{batch.batch_id}}"</code>).</li>
<li><b>Publish</b> again so the DAG picks up the new parameter mapping.</li>
</ol>
<p>The Parameters page has a <b>Where Used</b> option, which shows every pipeline that depends on a param set. Check it before you change a shared value. In the task logs you can see the resolved values and the order in which parameter sources take priority.</p>`,
    tip: 'Say "attach to the orchestrator" explicitly; attaching to a downstream pipeline is a classic mistake.'
  },

  't05-03': {
    s: 'An iterator is a list parameter that makes Int3 create one pipeline run per item. Use it when the logic is identical and only the inputs differ, such as pulling 30 source views or downloading several dimensions.',
    a: `<p>You define a List parameter, usually a list of dictionaries, and set it as the pipeline's <b>Iterator</b>. Int3 then generates one DAG or run per entry. Inside the pipeline, each entry's values are referenced the normal way, for example an IBPL query of <code>{{list.dimension}}</code> and a data lake directory of <code>LS_Download/{{list.path}}/</code>.</p>
<p><b>Typical uses</b>:</p>
<ul>
<li>Downloading several GraphCube dimensions, each to its own folder.</li>
<li>Pulling many source tables or views with the same extraction code. On a manufacturing aftermarket project, a single "pull" pipeline iterated over 24 source queries, one run per query.</li>
<li>Processing a list of business units, regions or file types.</li>
</ul>
<p><b>Points to remember</b>:</p>
<ul>
<li>The iterations run in parallel, so size Spark and transformer pools accordingly.</li>
<li>When one iteration fails, you rerun that iteration rather than the whole set.</li>
<li>The list can be rebuilt at runtime by an upstream Python step (see the updateparam question), which makes the fan-out data-driven.</li>
</ul>`,
    tip: 'Compare it to an SSIS Foreach Loop container. Interviewers coming from ETL backgrounds like the analogy.'
  },

  't05-04': {
    s: 'System parameters live under the o9 alias, for example o9.currentdate, o9.tenantname, o9.tenantid, o9.pipelinename and o9.dlbasepath. Helper functions such as o9_tocsvstring and o9_todateformat reshape values.',
    a: `<p><b>Common system parameters</b> (alias <code>o9</code>):</p>
<ul>
<li><code>{{o9.currentdate}}</code> (YYYYMMDD), <code>currenttimestamp</code>, <code>currentyear</code>, <code>currentmonth</code>, <code>currentday</code></li>
<li><code>{{o9.tenantname}}</code>, <code>{{o9.tenantid}}</code>, <code>{{o9.envname}}</code>, <code>{{o9.envbaseurl}}</code></li>
<li><code>{{o9.pipelinename}}</code>, <code>{{o9.pipelinelastsuccessexecdate}}</code></li>
<li><code>{{o9.dlbasepath}}</code>, the Data Lake base path, which is useful in PySpark when writing files</li>
</ul>
<p><b>Helper functions</b>:</p>
<ul>
<li><code>o9_tocsvstring</code> turns a list into a comma-separated string, for example to pass a picklist selection into an IBPL filter.</li>
<li><code>o9_todateformat</code> formats a date with a Python-style pattern such as <code>%Y-%m-%d</code>.</li>
</ul>
<p><b>Typical uses</b>:</p>
<ul>
<li>Date-stamped archive folders: <code>archive/{{o9.currentdate}}/</code></li>
<li>Tenant-portable schema names: <code>ekg_schema_{{o9.tenantname}}</code></li>
<li>API URLs that stay the same in every environment: <code>.../integration/{{o9.tenantname}}/...</code></li>
</ul>`,
    tip: 'Point out that using o9.tenantname and o9.dlbasepath instead of hard-coding makes a package portable between dev and prod.'
  },

  't05-05': {
    s: 'Workspace parameters are workspace-wide local values, used with the o9userlv alias, for things like alert email recipients, API retry counts and timeouts. They are not included in backups or packages, so you must set them again in every tenant.',
    a: `<p>Workspace parameters belong to the <b>o9LocalValueUserDefined</b> param set and are referenced as <code>{{o9userlv.Name}}</code>. They hold settings that apply to the whole Integration workspace, for example:</p>
<ul>
<li>alert email settings for DAG status (To, Subject, Body)</li>
<li>API retry counts and request timeouts, including the timeout used for GraphCube uploads</li>
<li>Rclone defaults, and source polling settings such as the polling interval and timeout for file transfers</li>
<li>your own values, such as a version name</li>
</ul>
<p><b>The special part</b>: their <b>values are not included in workspace backups or packages</b>; only the schema travels. After restoring or importing into another tenant, you have to re-enter them by hand.</p>
<p>This is a common reason why something "works in dev but not in prod", especially alert emails or upload timeouts.</p>`,
    tip: 'Add "values do not migrate" to your post-migration checklist answer. It is a detail most candidates miss.'
  },

  't05-06': {
    s: 'Call RunTimeParamSet.updateparam(paramSetName, {key: value}, True) from a Python transformer. With True the change is saved to the database and seen by later steps in the same run; with False it is temporary.',
    a: `<p>A common pattern is an ExecuteQuery or PySpark step that produces a value, followed by a <b>Python</b> transformer that writes it back into a runtime param set:</p>
<pre>count = {{TotalUser}}["Result"]          # response variable from an earlier step
RunTimeParamSet.updateparam("Tenant_UserCount", {"UserCount": count}, True)</pre>
<ul>
<li><b>Flag True</b>: the value is saved to the database and is visible in the same execution and to later pipelines.</li>
<li><b>Flag False</b> (the default): the value is not saved. It is still usable by the next task or by the next event-triggered pipeline.</li>
</ul>
<p><b>Real uses</b> on a manufacturing aftermarket project:</p>
<ul>
<li>Building the list of source queries at the start of a batch, including date windows, then saving it as the iterator list for the extraction pipeline.</li>
<li>Storing the list of dealers that have new data, so later steps filter on it.</li>
<li>Setting flags such as "monthly process due", which conditional steps then read.</li>
</ul>
<p>Because the values change at run time, check the param set values as well as the logs when you debug a run.</p>`,
    tip: 'Explain the True/False difference precisely; it shows you understand state between tasks.'
  },

  't05-07': {
    s: 'Sensitive values such as passwords, SAS keys, access keys, private keys and passphrases are stored as protected parameters, shown masked, and referenced by name. They do not travel in packages, so they appear as unresolved entities after import.',
    a: `<ul>
<li>When you enter a credential on a data store (SFTP password, S3 access or secret key, ADLS SAS key, GCP service account, encryption passphrase), Int3 stores it as a <b>protected system parameter</b> and the UI and backups show a masked "Protected Value".</li>
<li>Code refers to the parameter, not the literal value. For example, a PySpark step can read a private key parameter to connect to a warehouse with key-pair authentication.</li>
<li>Protected values are <b>not exported</b>. After a package import they show up as <b>unresolved entities</b>, and you re-enter them in the target tenant.</li>
<li>The default o9 Data Lake store needs no credentials, because Int3 core services authenticate to it implicitly.</li>
</ul>
<p><b>Good practice</b>:</p>
<ul>
<li>Never print secrets in logs.</li>
<li>Avoid putting credentials in plain runtime param sets. Connection settings such as URL, user and database are often plain text, so treat screenshots and backups with care.</li>
<li>Rotate keys through the parameter, not by editing code.</li>
</ul>`,
    tip: 'Mention that backups can still expose non-secret connection details, so you treat them as confidential.'
  },

  't05-08': {
    s: 'There are three: On Demand (manual, the default), Scheduled (a cron timer) and Event-based (start, success or failure of another pipeline, including one in another tenant). An API call can also start a pipeline.',
    a: `<table>
<tr><th>Trigger</th><th>How it works</th><th>Typical use</th></tr>
<tr><td>On Demand / Manual</td><td>Runs only when executed from the UI or by API</td><td>Ad hoc loads, utilities, test pipelines</td></tr>
<tr><td>Scheduled (Timer)</td><td>Cron expression in <b>UTC</b></td><td>The entry point of a weekly or intra-day batch</td></tr>
<tr><td>Event</td><td>Fires on the Start, Success, End or Failure of one or more upstream pipelines</td><td>Chaining batch steps; failure notification pipelines</td></tr>
</table>
<p>Pipelines can also be started by an <b>ExecuteAPI</b> transformer calling the Int3 execute endpoint with a pipeline name. Large batches use this for "trigger next step" or poll-and-trigger logic.</p>
<p>A trigger is set in <b>Settings → SCHEDULING OPTIONS</b>, and the <b>Scheduling Info</b> view lists schedules across the workspace.</p>`,
    tip: 'Mention the API route too; real batches rarely rely on events alone.'
  },

  't05-09': {
    s: 'An event trigger can list several upstream pipelines with a dependency rule: All means every upstream must fire within the event window, Any means one is enough. The window (for example 360 minutes) limits how old an event can be.',
    a: `<ul>
<li><b>All</b> (AND): the pipeline waits until every listed upstream pipeline has raised the chosen event (for example Success) <b>within the event window</b>. Use it for joins in a flow, such as "start ODM once all IN pipelines have succeeded".</li>
<li><b>Any</b> (OR): the first matching event starts it. A typical use is a failure-mail pipeline that listens for the Failure event of dozens of batch pipelines.</li>
<li><b>Event window</b> (for example 360 minutes): an event older than the window does not count. If you rerun a failed upstream pipeline after the window has passed, the downstream step waiting on All may never start, so you execute it manually.</li>
</ul>
<p><b>Design points</b>:</p>
<ul>
<li>When adding a pipeline to a chain, also add it to the downstream All list. Otherwise the downstream step can start before your new step finishes.</li>
<li>When deleting a pipeline, remove it from those lists. Otherwise the downstream pipeline waits forever.</li>
<li>Failure events allow automatic retries: a small "rerun" pipeline triggered on the failure of a flaky step can call the rerun API once.</li>
</ul>`,
    tip: 'Bring up the event-window pitfall when you talk about reruns. It shows real production experience.'
  },

  't05-10': {
    s: 'Cron schedules run in UTC. If you forget, the batch runs at the wrong local time, can clash with business hours or other batches, and daylight saving shifts the local time twice a year.',
    a: `<p>Int3 timer triggers use cron expressions evaluated in <b>UTC</b>. Examples:</p>
<ul>
<li><code>30 3 * * 6</code> runs Saturday 03:30 UTC (a weekly batch).</li>
<li><code>10 */4 * * *</code> runs every 4 hours at 10 minutes past (an intra-day batch).</li>
<li><code>0 0 1 * *</code> runs at midnight on the 1st of each month (a monthly flag).</li>
</ul>
<p><b>What goes wrong</b>:</p>
<ul>
<li>A batch meant for 2 AM local time runs during the planners' working day, while the tenant is set inactive.</li>
<li>Source data is not ready yet because the upstream extract finishes later than you assumed.</li>
<li>Daylight saving time changes the local run time by an hour, because UTC does not change.</li>
<li>Date logic is off by one around midnight when code uses the local date but the schedule uses UTC.</li>
</ul>
<p><b>Mitigations</b>:</p>
<ul>
<li>Document schedules in both UTC and local time.</li>
<li>Build date logic from the batch_id or a UTC timestamp.</li>
<li>Check source freshness before starting a batch.</li>
</ul>`,
    tip: 'Quote one cron example and translate it out loud; it shows comfort with cron syntax.'
  },

  't05-11': {
    s: 'Event triggers can point at a pipeline in another tenant of the same environment, so a success in tenant A can start a pipeline in tenant B. The Multi-Tenant View shows these cross-tenant dependencies.',
    a: `<ul>
<li>When you configure an <b>event trigger</b>, the upstream pipeline can belong to a <b>different tenant</b>. Int3 then starts the downstream pipeline when the upstream event (Start, Success, End or Failure) happens.</li>
<li><b>Integrations → Multi-Tenant View</b> lists dependent pipelines across tenants and the shared data nodes, so you can see who depends on whom.</li>
<li>Tenants in the same organisation can also exchange files through the <b>Shared</b> folder in the Data Lake: one tenant writes, the others read only.</li>
<li>An alternative is an <b>ExecuteAPI</b> call to the other tenant's Int3 execute endpoint (general knowledge, verify on your tenant).</li>
</ul>
<p><b>Typical scenario</b>: an EKG Configurator or master-data tenant finishes, then the deployment or planning tenant starts its load. Another example is Demand Planning handing its forecast to a Supply Planning tenant.</p>
<p><b>Watch out for</b>:</p>
<ul>
<li>Schedules and status flags in two tenants must be coordinated.</li>
<li>Stale schedules after migration can break cross-tenant links.</li>
</ul>`,
    tip: 'Mention the Multi-Tenant View by name; it is a quick credibility signal.'
  },

  't05-12': {
    s: 'A Response Variable stores the output of a transformer, such as an IBPL query result or an API response, under a name. Later steps read it with {{name}}, for example to update a parameter or drive a condition.',
    a: `<p>Transformers such as <b>ExecuteQuery</b> (IBPL) and <b>ExecuteAPI</b> have a <b>Response Variable</b> field. Whatever the step returns is stored under that name, and later transformers in the run can use it:</p>
<pre>// ExecuteQuery:  select ([Personnel].[Email].count);   Response Variable = TotalUser
count = {{TotalUser}}["Result"]      # payload includes Result and QueryGuid
RunTimeParamSet.updateparam("Tenant_UserCount", {"UserCount": count}, True)</pre>
<p><b>Uses</b>:</p>
<ul>
<li>Feed a <b>Conditional</b> transformer, for example "if the row count is 0, skip the load".</li>
<li>Pass an API result, such as a job id or status, to a polling step.</li>
<li>Persist the value into a runtime param set for later pipelines.</li>
<li>Include the value in an email body.</li>
</ul>
<p>Inside a pipeline, a PySpark step can also hand values downstream through <code>output_001</code>, which another step reads, for example as <code>{{output_001}}</code> (seen in project code; verify on your tenant).</p>`,
    tip: 'Link Response Variable → Conditional → Skip; it shows you can build branching logic.'
  },

  /* ---------------- t06: Monitoring, Debugging & Reruns ---------------- */

  't06-01': {
    s: 'In Integrations → Monitor Logs, or from a pipeline\'s menu. It shows publish and execution logs, every run and operator state, and has buttons for Task, Detailed and Spark logs, plus Rerun and Kill Execution.',
    a: `<ul>
<li><b>Monitor Logs</b> (bottom-left of the Integrations workspace, or pipeline ⋮ → Monitor Logs).
<ul>
<li><b>Show logs for</b>: Publish logs or Execution logs (all runs, or running only).</li>
<li>Expand a run to see each operator (Airflow task) and its state: success, failed, running, deferred or skipped.</li>
<li>Per task: <b>Task Logs</b>, <b>Detailed Logs</b>, <b>Spark Logs</b>.</li>
<li>Actions: <b>Rerun</b> (from the failed step) and <b>Kill Execution</b>.</li>
</ul></li>
<li><b>Scheduling Info</b>: what is scheduled and when.</li>
<li><b>Debugging → Cluster Job Details</b>: Spark applications, driver pod logs and job status.</li>
<li><b>Alert emails</b>: notification settings on the orchestrator, plus custom Email transformers.</li>
<li><b>Data checks</b>: Data Explorer for Delta tables, and the error and batch statistics tables written by the EKG framework.</li>
</ul>`,
    tip: 'Describe the path in the order you would actually click; it shows you have done it.'
  },

  't06-02': {
    s: 'Task Logs are the Airflow log for one operator. Detailed Logs come from the platform components behind the task. Spark Logs show the Spark driver and executors for PySpark or Spark SQL steps.',
    a: `<table>
<tr><th>Log</th><th>What it shows</th><th>Use it for</th></tr>
<tr><td>Task Logs</td><td>The Airflow log of the operator: the parameters used, the generated code wrapper, your print and logger output, the Python traceback</td><td>First stop for any failure. Search for "Traceback" or "Error"</td></tr>
<tr><td>Detailed Logs</td><td>Logs from the platform services the task called (upload service, transfer service and so on)</td><td>Upload or transfer failures that are not code errors</td></tr>
<tr><td>Spark Logs</td><td>Driver and executor details of the Spark application</td><td>Out-of-memory errors, executor loss, slow stages, jobs that never start</td></tr>
</table>
<p>For deeper Spark issues, take the application name (<code>int3-{tenantid}-{transformer}</code>) from the task log and open <b>Debugging → Cluster Job Details → Driver Pod → View Logs</b>.</p>
<p><b>Publish logs</b> also have a Logs button, which shows why a DAG failed to generate.</p>`,
    tip: 'If asked "where would you look first", answer Task Logs and the Traceback, then move to Spark logs.'
  },

  't06-03': {
    s: 'Open Monitor Logs, expand the run, open the PySpark operator\'s Task Logs and search for the traceback. If that isn\'t enough, take the Spark app name to Cluster Job Details and read the driver pod log. Fix, republish and rerun.',
    a: `<ol>
<li><b>Monitor Logs</b> → the failed run → the red <b>O9PySparkTransformOperator</b> task → <b>Task Logs</b>.</li>
<li>Search for <b>Traceback</b>. Usual causes: a missing import, a wrong column name, an indentation error, a bad path, a type cast failure.</li>
<li>If the log only says the job failed, search for <b>appname</b> or "submitted to Livy", copy the application name and go to <b>Debugging → Cluster Job Details</b>. Expand the job and open <b>Driver Pod → View Logs</b>.</li>
<li>If the app is not in Cluster Job Details at all, suspect a syntax error or invalid Spark parameters. If it is stuck in starting, suspect cluster capacity.</li>
<li>To see exactly what ran, open <b>File Manager → user_def folder</b>. It holds the full generated script, with your code embedded in the platform's wrapper.</li>
<li>Fix the code, <b>Publish</b>, then <b>Rerun</b> from the failed step.</li>
</ol>
<p>Dependent steps such as an upload to GraphCube also fail when the PySpark step fails, so always fix the <b>first</b> red task.</p>`,
    tip: 'Mention the user_def folder; few candidates know you can see the generated script.'
  },

  't06-04': {
    s: 'Most likely the source file is not there or the path is wrong. The transfer operator keeps polling, every 10 seconds for up to an hour by default, before it fails. Check the path and file name, or kill the run.',
    a: `<p>The <b>O9DataTransferOperator</b> (Rclone-based) does not fail immediately when a file is missing. It <b>polls</b> the source until the polling timeout. In the tutorial setup that is about every 10 seconds for up to an hour, and the task often shows as running or deferred. The task log shows lines such as "Retry on Failure".</p>
<p><b>Checklist</b>:</p>
<ul>
<li>Is the source directory and file pattern on the data node correct? The directory is appended to the data store root path.</li>
<li>Did the customer drop the file, and with the expected name, case and extension?</li>
<li>Are the credentials or connectivity broken? Check the Detailed Logs.</li>
<li>Should the file be marked <b>Optional</b> on the node, so the run continues without it?</li>
</ul>
<p><b>Actions</b>:</p>
<ul>
<li><b>Kill Execution</b> if you know the file will not arrive.</li>
<li>Fix the node path, republish and rerun.</li>
<li>The polling interval and timeout are workspace settings (source polling config) if you need them shorter or longer.</li>
</ul>`,
    tip: 'Say that polling is deliberate, so late files can still arrive. That shows you understand the design, not just the symptom.'
  },

  't06-05': {
    s: 'Rerun continues the latest run from the failed step, with the same parameter values and without repeating the successful steps. Execute starts a fresh run from the beginning with current parameters. After a code fix, republish first.',
    a: `<table>
<tr><th></th><th>Rerun</th><th>Execute</th></tr>
<tr><td>Scope</td><td>The latest run of that pipeline, from the failed step onward</td><td>A new run of the whole pipeline</td></tr>
<tr><td>Parameters</td><td>The same values as the failed run (same batch_id)</td><td>Current values</td></tr>
<tr><td>Successful steps</td><td>Not repeated</td><td>Repeated</td></tr>
<tr><td>Where</td><td>Monitor Logs → run → Rerun, or pipeline ⋮ → Rerun</td><td>Pipeline ⋮ → Execute</td></tr>
</table>
<p>There is also a <b>rerun latest run API</b>. Projects use it in small "on failure, retry once" pipelines.</p>
<p><b>Important</b>:</p>
<ul>
<li>If you changed code or nodes, <b>Publish</b> before rerunning, or the old DAG runs.</li>
<li>When the rerun succeeds, its Success event fires, so the rest of an event-chained batch continues by itself.</li>
</ul>`,
    tip: 'Stress "same batch_id"; that is why Rerun is safer than Execute in the middle of a batch.'
  },

  't06-06': {
    s: 'Find the failed pipeline from the failure email or Monitor Logs, fix the cause and republish if needed, then Rerun it. Its success restarts the event chain. If a downstream step doesn\'t start, execute it manually, then make sure the batch reaches its end steps.',
    a: `<ol>
<li><b>Identify</b> the failed pipeline and task (failure mail, Monitor Logs, traceback).</li>
<li><b>Fix the cause</b>: code, data, a parameter value or a source issue. <b>Publish</b> if you changed anything.</li>
<li>If a step is stuck, <b>Kill Execution</b> first.</li>
<li><b>Rerun</b> the failed pipeline. It keeps the same batch_id and parameter values, and its Success event lets the chain continue.</li>
<li><b>Watch the next step start.</b> If the rerun happened outside the event window, or the next step is started by an API call that has already moved on, <b>Execute</b> the next pipeline manually.</li>
<li><b>Finish the batch.</b> Make sure the end steps run: tenant set active again, the batch status flag cleared, files archived, summary mail sent.</li>
</ol>
<p><b>Why step 6 matters</b>: on a manufacturing aftermarket project, a half-finished weekly batch left the tenant inactive and a "batch running" status flag set. Planners couldn't log in, and the intra-day batch kept aborting because its polling step saw another batch running.</p>
<p>Restart the whole batch from the beginning only if data is corrupt. A full restart creates a new batch_id and repeats the backup and source pull.</p>`,
    tip: 'Always end with clean-up (tenant active, status flag, archive). Interviewers look for that operational maturity.'
  },

  't06-07': {
    s: 'Use Kill Execution on the run in Monitor Logs. It stops the DAG run, for example a transfer polling for a missing file or a hung Spark job. Then fix the cause and rerun or execute.',
    a: `<ul>
<li><b>Monitor Logs</b> → find the running execution → <b>Kill Execution</b>.</li>
<li>Typical reasons:
<ul>
<li>a data transfer polling for a file that will not arrive</li>
<li>a Spark job stuck in starting or running far longer than normal</li>
<li>a wrong parameter value you spotted after the run started</li>
<li>a run that would clash with business hours</li>
</ul></li>
<li>After killing:
<ul>
<li>check whether partial outputs were written. Overwrite-mode outputs are safe to regenerate; append-mode outputs may now hold partial data.</li>
<li>clean up any batch-level state the run had set, such as the tenant inactive flag or a batch status table.</li>
<li>then Rerun or Execute.</li>
</ul></li>
<li>If a Spark application keeps running after the kill, check <b>Cluster Job Details</b>. Ask o9 support if it will not stop (general knowledge, verify on your tenant).</li>
</ul>`,
    tip: 'Mention checking for partial appends after a kill; it shows you think about data integrity.'
  },

  't06-08': {
    s: 'The common causes are: the ETL user lacks the UserManagementAdmin role; the backup runs too soon after SetTenantInactive (403 or partial backup), so add a 30-60 second delay; stale schedules or unresolved entities; and Staging API options left enabled.',
    a: `<table>
<tr><th>Symptom</th><th>Cause and fix</th></tr>
<tr><td>BackupUserConfigActivity fails</td><td>The ETL user is missing the <b>UserManagementAdmin</b> role. Add it.</td></tr>
<tr><td>Several components fail, status PARTIALLY COMPLETED, 403 Forbidden</td><td>The backup starts too soon after <b>SetTenantInactive</b>. Add a <b>30-60 second wait</b> between the two steps.</td></tr>
<tr><td>"Unable to get Integration Server for Backup"</td><td>Try a backup from the Integration workspace. Check <b>Unresolved Entities</b> and schedules.</td></tr>
<tr><td>"Upstream Pipeline [...] not found in downstream PipelineSchedule"</td><td><b>Stale schedules</b> in the Int3 database. List them through the schedules API and delete the duplicates.</td></tr>
<tr><td>Other component failures</td><td>Uncheck <b>Staging APIs</b> in the backup component selection.</td></tr>
</table>
<p>Then rerun the backup task and confirm the backup appears in <b>Deployment → Manage Backups</b>.</p>`,
    tip: 'The 30-60 second delay after SetTenantInactive is a favourite "have you really done this" question.'
  },

  't06-09': {
    s: 'The Int3 database has a stale or duplicate schedule entry that points to an upstream pipeline that no longer exists, usually after a migration, import or deletion. List the schedules through the API and delete the bad ones.',
    a: `<p>Every event trigger is stored as a pipeline schedule record that names its upstream pipelines. When pipelines are deleted, renamed or re-imported (for example a package <b>Replace</b>), an old record can survive, and backups or publishes then fail with this message.</p>
<p><b>Fix</b> (from the FAQ pattern):</p>
<pre>GET    https://&lt;tenant-url&gt;/api/v3/integration/{tenantname}/workspaces/{workspaceid}/schedules
       -&gt; find duplicate or orphaned schedule entries for the pipeline in the error
DELETE https://&lt;tenant-url&gt;/api/v3/integration/{tenantname}/workspaces/{workspaceid}/schedules/{scheduleId}</pre>
<p>Then re-open the downstream pipeline's <b>Scheduling Options</b>, check that the trigger lists the correct upstream pipelines, publish, and retry the failed backup or publish.</p>
<p><b>Prevention</b>:</p>
<ul>
<li>Remove a pipeline from triggers before deleting it.</li>
<li>Review triggers after every package import.</li>
</ul>`,
    tip: 'Naming the schedules API endpoint shows you can go beyond the UI when needed.'
  },

  't06-10': {
    s: 'Increase the API request timeout workspace parameter (for example to 600 seconds) and the retry count. Also check the file size and the load order, and split very large loads.',
    a: `<ul>
<li>The UploadDsv step (loading into GraphCube) calls platform APIs that have a <b>request timeout</b>. In the workspace parameters (<code>o9userlv</code>), raise <b>Api_Request_Timeout_Seconds</b>, for example to <b>600</b>, and if needed the API retry count settings.</li>
<li>Check the <b>size</b> of the load-ready file. A huge measure group load may be better split by version, time range or partition.</li>
<li>Check the <b>load order</b>: dimensions before facts, so the fact load is not slowed by unknown members or failing on them.</li>
<li>Check whether the GraphCube was busy at the time: another batch, a heavy plugin, or the server being saved or restarted.</li>
<li>Use the Detailed Logs to tell a timeout apart from rejected data.</li>
</ul>
<p>Remember that workspace parameter values do not travel with packages. Set them again in each tenant.</p>`,
    tip: 'Give the concrete 600-second value; specific numbers make answers memorable.'
  },

  't06-11': {
    s: 'Usually it\'s indentation or syntax errors, missing imports, wrong column or path names, type cast problems, null handling, schema mismatches from a changed source, and out-of-memory from collecting data to the driver.',
    a: `<ul>
<li><b>Indentation and syntax</b>: your code is embedded inside generated wrapper code, so mixed tabs and spaces or a wrong indent level break the whole script.</li>
<li><b>Missing imports</b>: for example using <code>col</code> without importing <code>pyspark.sql.functions</code>. In the tutorial, removing an import fails the PySpark step and every dependent upload.</li>
<li><b>Wrong names</b>: input and output variables must match the node mapping (<code>input_001</code>, <code>output_001</code>). Column names are case-sensitive in some places.</li>
<li><b>Path issues</b>: a wrong node directory or file pattern, or reading a folder that was archived or emptied by the previous run.</li>
<li><b>Schema drift</b>: the source added, removed or renamed a column.</li>
<li><b>Data issues</b>: unparseable dates, nulls in key columns, duplicates breaking joins.</li>
<li><b>Resource issues</b>: <code>collect()</code> or <code>toPandas()</code> on big data, skewed joins, too small a Spark profile.</li>
<li><b>Write mode</b>: Append left on by mistake, which duplicates data on every rerun.</li>
</ul>`,
    tip: 'Lead with indentation inside the generated wrapper. It is specific to Int3, and interviewers love it.'
  },

  't06-12': {
    s: 'Check the upload task succeeded and the rows in its log, then look at the data in GraphCube: Reports workspace system dimension and measure group reports, or an IBPL select in the Debugging workspace. Compare counts with the source.',
    a: `<ol>
<li><b>Monitor Logs</b>: the UploadDsv task succeeded. Read its log or Detailed Logs for rows sent, accepted and rejected.</li>
<li><b>Reports workspace → System</b>: the dimension reports (members loaded) and the measure group reports.</li>
<li><b>IBPL query</b> in the Debugging workspace, for example:
<pre>select ([Version].[Version Name] * [Item].[Item] * [Time].[Week]) on row,
       ({Measure.[Actual Sales]}) on column;</pre></li>
<li><b>Reconcile counts</b>: the source file or table, the IN/ODM Delta tables, the load-ready file, and GraphCube. EKG projects record row counts per pipeline in a batch statistics table.</li>
<li><b>Check rejected rows</b> in the error tables, and check for members missing from dimensions.</li>
<li>Finally, check with a planner in the UI that the numbers make sense for one known item and location.</li>
</ol>`,
    tip: 'Mention reconciling at every layer, not just "it looks fine in the UI".'
  },

  /* ---------------- t07: Packaging, Migration & Backups ---------------- */

  't07-01': {
    s: 'Use Packages: create a package of the pipeline groups in the source tenant, import it into the target tenant with Create, Replace or Upsert, resolve unresolved entities such as credentials, set environment-specific parameters, then publish and test.',
    a: `<ol>
<li><b>Source tenant</b>: Integrations → <b>Packages → Create New</b>. Give it a name, description and version, choose the type (Organization or Public), pick the pipeline groups or pipelines, then Create.</li>
<li><b>Target tenant</b>: import the package and choose an action for <b>each pipeline group</b>: Create, Replace or Upsert.</li>
<li><b>Resolve unresolved entities</b>: passwords, keys and other protected values do not travel.</li>
<li><b>Re-point environment values</b>:
<ul>
<li>source database and schema</li>
<li>mail lists</li>
<li>tenant URLs</li>
<li>Spark and Conda environment paths</li>
<li>workspace (o9userlv) values</li>
</ul></li>
<li><b>Check schedules</b>, so that prod timers are not active in a test tenant and the reverse.</li>
<li><b>Publish</b>, run a smoke test, and check Monitor Logs.</li>
</ol>
<p>Take a <b>workspace backup</b> of the target tenant before importing, so you can roll back.</p>`,
    tip: 'Mention "backup the target before import"; rollback planning impresses reviewers.'
  },

  't07-02': {
    s: 'A package holds pipeline groups and pipelines with their data stores, data nodes, transformers, schedules and parameter definitions. Secrets, workspace parameter values, the data itself, Python libraries and the GraphCube model are not included.',
    a: `<p><b>Included</b>:</p>
<ul>
<li>pipeline groups and pipelines</li>
<li>data stores (connection definitions), data nodes, transformers and their code, connectors</li>
<li>schedules and triggers</li>
<li>parameter schemas and runtime param sets</li>
</ul>
<p><b>Not included</b>, so plan for these separately:</p>
<ul>
<li><b>Protected values</b> (passwords, keys). They become unresolved entities.</li>
<li><b>Workspace parameter values</b> (<code>o9userlv</code>). Only the schema travels.</li>
<li><b>Data</b>: Delta tables and Data Lake files.</li>
<li><b>Python libraries</b> in the Conda environment, for example shared validation or user-exit libraries installed from git.</li>
<li><b>The GraphCube model</b> (dimensions, measures, procedures). It moves with the Config 2.0 solution through the Designer workspace.</li>
<li>Tenant system settings, and Reprovision of Airflow connections.</li>
</ul>`,
    tip: 'Listing what is NOT in a package is what separates a practitioner from someone who has only read about it.'
  },

  't07-03': {
    s: 'Create adds the group as new (with a "(1)" suffix if one of the same name exists). Replace overwrites the existing group with the package version. Upsert merges, adding or updating only the pipelines in the package and leaving the rest.',
    a: `<table>
<tr><th>Action</th><th>Behaviour</th><th>Use when</th></tr>
<tr><td>Create</td><td>Creates the pipeline group as new. If a group with the same name exists and you force it, the components get a "(1)" suffix.</td><td>First deployment of a group to a tenant</td></tr>
<tr><td>Replace</td><td>Overwrites the existing group with the package content. This is the default when the name matches.</td><td>Promoting a complete, tested version of the whole group</td></tr>
<tr><td>Upsert</td><td>Merges: pipelines in the package are added or updated, other pipelines in the target group stay as they are.</td><td>Moving a few changed pipelines into a group that has others you must not touch</td></tr>
</table>
<p>The action is chosen <b>per pipeline group</b>.</p>
<p><b>Risks</b>:</p>
<ul>
<li>Replace can remove target-only pipelines or local fixes.</li>
<li>Create with a suffix leaves duplicate "(1)" objects that confuse triggers.</li>
<li>Upsert can leave old pipelines in place that should have been retired.</li>
</ul>
<p>Review triggers and schedules after any of the three.</p>`,
    tip: 'Give one example per action from real life, such as "Upsert to hotfix two pipelines in a shared group".'
  },

  't07-04': {
    s: 'Unresolved entities are references the import could not satisfy, typically protected parameters such as passwords and keys, or missing data stores or param sets. You fix them in the Unresolved Entities view, and Where Used helps you find what depends on them.',
    a: `<ul>
<li>After importing a package, some objects reference things that did not come across:
<ul>
<li>protected parameters (an SFTP password, a SAS key, a private key)</li>
<li>a data store, param set or other object that exists in the source tenant but not in the target</li>
</ul></li>
<li>Int3 lists them under <b>Unresolved Entities</b>, from the Integrations workspace.</li>
<li>Fix each one by entering the value for the target environment or mapping it to an existing object. Use <b>Where Used</b> to see which pipelines are affected.</li>
<li>Until they are resolved, the affected pipelines will not publish or run correctly. Unresolved entities can also cause backup errors.</li>
</ul>
<p><b>Good practice</b>: keep a migration checklist of every secret and environment-specific value per tenant. Fill it in right after import, before publishing.</p>`,
    tip: 'Connect unresolved entities to the backup failure FAQ; linking topics shows depth.'
  },

  't07-05': {
    s: 'Workspace Backup/Restore snapshots the whole Int3 workspace and is mainly for safety and rollback within a tenant. Packaging moves selected pipeline groups between tenants with control over Create, Replace or Upsert.',
    a: `<table>
<tr><th></th><th>Workspace Backup/Restore</th><th>Package</th></tr>
<tr><td>Scope</td><td>Whole Int3 workspace</td><td>Selected pipeline groups or pipelines</td></tr>
<tr><td>Main purpose</td><td>Safety copy and rollback; reviewing or documenting a configuration</td><td>Promotion dev → test → prod; sharing a template</td></tr>
<tr><td>Import control</td><td>Restores everything</td><td>Create, Replace or Upsert per group</td></tr>
<tr><td>Output</td><td>A backup you can download (for example a JSON config inside a zip)</td><td>A package that is imported into another tenant, not a file for analysis</td></tr>
</table>
<p>There is also the <b>Full Tenant Backup</b> (Deployment → Manage Backups), which covers the whole tenant including GraphCube data. Batches often take one before or after a load.</p>
<p>Before any risky change, take a workspace backup, because Int3 has no built-in version history of pipelines.</p>`,
    tip: 'Mention that a downloaded workspace backup is also great for reviewing a project offline.'
  },

  't07-06': {
    s: 'A Public package can be used across environments generally, while an Organization package can only be used across environments within the same organisation. Most client work uses Organization packages.',
    a: `<ul>
<li><b>Organization</b>: shared across environments and tenants that belong to the <b>same organisation (org id)</b>. This is the normal choice for promoting a client's pipelines from dev to test to prod.</li>
<li><b>Public</b>: shareable across environments more broadly. It suits reusable templates or accelerators, such as the standard EKG utilities pipeline group or published config packages (general knowledge, verify on your tenant).</li>
</ul>
<p>Choose the narrowest scope that works. Client-specific logic and connection definitions should not go into a public package.</p>
<p>The type is chosen when you create the package, along with a name, description and version. Use clear version numbers so you know which build is in which tenant.</p>`,
    tip: 'Tie the choice to confidentiality: client logic stays Organization-scoped.'
  },

  't07-07': {
    s: 'Resolve unresolved entities, re-enter secrets and workspace parameters, re-point environment-specific parameters, check schedules and triggers, make sure libraries and the Conda env exist, run Reprovision if connections look wrong, then publish and smoke test.',
    a: `<ol>
<li><b>Unresolved entities</b>: all resolved, including credentials and keys.</li>
<li><b>Workspace parameters</b> (<code>o9userlv</code>): alert recipients, API timeouts, polling configuration.</li>
<li><b>Environment values in param sets</b>:
<ul>
<li>source database and schema</li>
<li>mail lists</li>
<li>tenant URL</li>
<li>folder paths</li>
<li>Spark profiles' Python environment path</li>
</ul></li>
<li><b>Schedules</b>: are the right timers on or off for this environment? Are there duplicate or stale schedules, or "(1)" duplicates?</li>
<li><b>Triggers</b>: event chains reference the correct, non-suffixed pipelines.</li>
<li><b>Platform prerequisites</b>:
<ul>
<li>EnableConfig2</li>
<li>Data Lake and Platform API settings</li>
<li>a Conda environment with the required libraries installed</li>
<li>the GraphCube model has the dimensions and measures the loads expect</li>
</ul></li>
<li><b>Reprovision</b> if Airflow connections or variables look wrong.</li>
<li><b>Publish</b> the orchestrators, run a <b>smoke test</b> with small data, check Monitor Logs and the GraphCube data.</li>
</ol>`,
    tip: 'Present it as a checklist. Interviewers often ask "what is on your go-live checklist?"'
  },

  't07-08': {
    s: 'Back up first, then edit and test in dev and promote by package. In prod, prefer Skip Pipeline over deleting, and check triggers, API callers and Where Used before removing anything. Always republish.',
    a: `<p><b>Changing a pipeline</b>:</p>
<ol>
<li>Take a workspace backup, or copy the pipeline, for rollback.</li>
<li>Make the change in dev and test it there.</li>
<li>Promote it with a package (Upsert for a few pipelines).</li>
<li><b>Publish</b> in prod. Until you do, the old DAG keeps running.</li>
<li>Watch the next scheduled run.</li>
</ol>
<p><b>Removing a pipeline</b>, from safest to final:</p>
<ol>
<li><b>Skip Pipeline</b> (Settings → Skip Settings). It stays in place, but the batch passes over it.</li>
<li><b>Move to Unassociated</b>, which takes it out of the group.</li>
<li><b>Delete</b>, only after checking:
<ul>
<li>event triggers that list it (a downstream step waiting for All would hang)</li>
<li>API calls that use its name</li>
<li>Where Used on its param sets</li>
</ul></li>
</ol>
<p>Avoid leaving "_copy" or "test" pipelines with active triggers in a production group. They can be pulled into the batch by accident.</p>`,
    tip: 'Say "Skip before delete". It is a simple phrase that signals production caution.'
  },

  't07-09': {
    s: 'Int3 pipelines live in the tenant database, not in files, so I would keep code in git separately: export workspace backups or packages regularly, keep PySpark and user-exit code in a repo, use clear package versions, and keep a change log.',
    a: `<p>Int3 has no built-in pipeline version history, so you build discipline around it:</p>
<ul>
<li><b>Shared code in git</b>: libraries such as validation helpers and user exits are installed into the Conda environment from git repositories, which gives them proper versioning and reviews.</li>
<li><b>Regular workspace backups</b>: download the backup and commit it, or a pretty-printed JSON of it, to a private repo. Diffs then show what changed. Strip secrets first; they are masked anyway.</li>
<li><b>Transformer code extracts</b>: script the backup JSON to dump each transformer's code into a file per pipeline, so code reviews and searches are easy.</li>
<li><b>Versioned packages</b>: a version number in every package, plus release notes.</li>
<li><b>A change log or ticket</b> for every prod change, recording who, what, why and the package version.</li>
<li><b>Generated pipelines</b> (EKG): the Configurator project is the source of truth. Customised generated pipelines must be marked "Is High Code" and documented.</li>
</ul>
<p>(Git workflow details are general knowledge; follow your project's process.)</p>`,
    tip: 'Mention scripting the backup JSON into per-transformer code files; it shows initiative.'
  },

  't07-10': {
    s: 'Credentials and keys, source database and schema names, tenant URLs, mail recipients, workspace parameter values, schedules, Spark and Conda environment paths, folder paths, and anything hard-coded instead of using o9 system parameters.',
    a: `<ul>
<li><b>Credentials</b>: passwords, SAS keys, private keys and passphrases (unresolved entities).</li>
<li><b>Source and target connection values</b>: warehouse database, schema, role, warehouse; SFTP host and folders.</li>
<li><b>Tenant URLs</b> in ExecuteAPI bodies or endpoints. Use <code>{{o9.envbaseurl}}</code> or <code>{{o9.tenantname}}</code> instead of hard-coding.</li>
<li><b>Mail lists</b>: you do not want prod alerts sent from a test tenant, or the reverse.</li>
<li><b>Workspace parameters</b>: values do not migrate.</li>
<li><b>Schedules</b>: timers active where they should not be.</li>
<li><b>Spark profiles</b>: the python path pointing to a Conda env name that does not exist in the target. One project had different env names in different Spark profiles, a hidden failure waiting to happen.</li>
<li><b>Hard-coded schema or path names</b>: use <code>ekg_schema_{{o9.tenantname}}</code> and <code>{{o9.dlbasepath}}</code>.</li>
<li><b>Model dependencies</b>: a dimension, attribute or measure that exists in dev's GraphCube but not yet in prod's.</li>
</ul>`,
    tip: 'The Spark profile python-path mismatch is a great concrete example; use it.'
  },

  /* ---------------- t08: Data Lake, Delta Tables & File Browser ---------------- */

  't08-01': {
    s: 'The o9 Data Lake is the cloud object storage (ADLS, S3 or GCS depending on the host cloud) attached to each tenant. Int3 lands, transforms and archives files there, and it backs the Delta tables.',
    a: `<ul>
<li>Every tenant has a default <b>o9DataLake</b> data store. It sits on the same cloud as the tenant (Azure ADLS, AWS S3 or Google GCS) under a tenant-specific base path, available as <code>{{o9.dlbasepath}}</code>.</li>
<li>It needs <b>no credentials</b> in Int3; core services authenticate to it implicitly. Rclone moves files in and out.</li>
<li>Configuration lives in tenant system settings:
<ul>
<li><code>o9DataLakeBasePath</code></li>
<li><code>o9DataLakeCloudContext</code></li>
<li><code>o9DataLakeExplicitAuth</code> (normally false)</li>
<li><code>o9DataLakeCloudCreds</code></li>
</ul></li>
<li><b>Typical use</b>:
<ul>
<li>raw landing files from SFTP or customer buckets</li>
<li>intermediate parquet</li>
<li>load-ready files for GraphCube</li>
<li>downloads from GraphCube</li>
<li>outbound files</li>
<li>archives per batch</li>
<li>the storage behind Delta tables</li>
</ul></li>
</ul>
<p>Projects often organise it by zone (raw / stage / curated) or by layer, for example IN, LSU and LSD folders plus an Archive folder by batch id.</p>`,
    tip: 'Say "implicit authentication, no credentials needed"; it shows you know the default store setup.'
  },

  't08-02': {
    s: 'You browse the Data Lake folders, upload and download one file at a time, preview files up to 10 MB (CSV, text, JSON, parquet), create folders, delete files, create a data node from a file, and read the Shared folder.',
    a: `<p>Open it by hovering over the o9DataLake data store → <b>File Browser</b>. It opens the <b>File Manager</b>.</p>
<ul>
<li><b>Browse</b> and <b>search</b> folders.</li>
<li><b>Upload</b> and <b>download</b>, one file at a time.</li>
<li><b>Preview</b> files up to about <b>10 MB</b>: CSV, text, JSON, parquet.</li>
<li><b>Create folder</b>, <b>delete</b> files.</li>
<li><b>Create Data Node</b> from a file or folder. It fills in the directory, file pattern and type for you.</li>
<li><b>Redirect</b> from a data node to its location (o9 Data Lake store only).</li>
<li><b>Shared</b> folder: files shared with other tenants in the same org. It is read-only, so no create or delete there.</li>
<li>The <b>user_def</b> folder holds the generated PySpark scripts, useful for debugging.</li>
</ul>
<p>Typical debugging use: confirm that a source file landed, preview the output of a transformation, or look in the Archive folder at what an earlier batch loaded.</p>`,
    tip: 'Mention the 10 MB preview limit and "Create Data Node from file". Both are practical details.'
  },

  't08-03': {
    s: 'Delta tables are parquet files plus a transaction log, which gives ACID writes, schema enforcement, overwrite, merge and delete, and table history. EKG uses them as real tables for each layer (IN, ODM, LSU), plus error and batch statistics tables.',
    a: `<ul>
<li><b>What</b>: Delta Lake stores data as parquet files plus a <b>transaction log</b>. You get:
<ul>
<li><b>ACID</b> commits, so readers never see half-written data</li>
<li><b>schema enforcement</b></li>
<li><b>UPDATE, DELETE and MERGE</b></li>
<li><b>time travel</b> (table history)</li>
</ul></li>
<li><b>Why EKG uses it</b>:
<ul>
<li>Each layer is a queryable table in a tenant schema (<code>ekg_schema_&lt;tenant&gt;</code>), not just loose files.</li>
<li>Validation results stay in the table with an <code>is_valid</code> flag. Errors are appended to error tables, and row counts go to a batch statistics table.</li>
<li>Incremental logic is possible: delete the affected entities' rows, then insert the new ones, or compare against the last run.</li>
<li>You can query it in Data Explorer for debugging and reconciliation.</li>
</ul></li>
<li>Set-up depends on the Platform API configuration, which includes the Delta Lake connection string.</li>
</ul>
<p>(Delta Lake internals are general knowledge; the EKG usage is from the training docs and project code.)</p>`,
    tip: 'Explain one concrete benefit: delete-and-insert per dealer was only possible because the ODM table is Delta.'
  },

  't08-04': {
    s: 'Through Data Explorer in the Integrations workspace, which opens the BDP 2.0 data workspace. You pick the tenant\'s EKG schema and table, preview the data or run SQL. You can also query from a PySpark transformer with spark.sql.',
    a: `<ul>
<li><b>Data Explorer</b> (Integrations, bottom-left) opens the <b>BDP 2.0</b> workspace. Pick the schema (for example <code>ekg_schema_&lt;tenant&gt;</code>), then the table, then <b>Data Preview</b>, or run SQL:
<pre>SELECT batch_id, table_name, error_reason, COUNT(*)
FROM   in_error_info
WHERE  batch_id = '20260101_033000'
GROUP  BY batch_id, table_name, error_reason;</pre></li>
<li><b>From a pipeline</b>: a test PySpark transformer can run <code>spark.sql("use ekg_schema_{{o9.tenantname}}")</code> and then queries, logging results with <code>logger</code>. Keep such pipelines outside production groups and without triggers.</li>
</ul>
<p>Remember that layer tables are often <b>overwritten</b> each run, so they only show the latest batch. Older batches live in archived files, or in append-only error and statistics tables keyed by batch_id.</p>`,
    tip: 'Mention that layer tables show only the latest batch; it heads off a classic debugging trap.'
  },

  't08-05': {
    s: 'Spark writes one file per partition, so a dataset written by several tasks shows up as several part-*.parquet files. Some writers also cap rows per file. Together they make up one dataset; read the folder, not a single file.',
    a: `<ul>
<li>Spark processes data in <b>partitions</b>. On write, every task writes its own file, named <code>part-00000-&lt;uuid&gt;.snappy.parquet</code>, <code>part-00001-...</code> and so on.</li>
<li>Writers can also limit file size, for example <code>.option("maxRecordsPerFile", 2000000)</code>, which creates extra files for large tables.</li>
<li>The folder is the dataset. Data nodes therefore use a pattern such as <code>part*.parquet</code> on the folder, and you need <b>all</b> files for complete data.</li>
<li>Marker files such as <code>_SUCCESS</code> may also appear.</li>
<li>For one output file, for example a customer extract, use <code>coalesce(1)</code> before writing. That is fine for small outputs but slow for big data, because a single task does all the writing.</li>
</ul>
<p>Snappy is the default parquet compression: fast, and splittable within parquet.</p>`,
    tip: 'Mention coalesce(1) and its trade-off; it shows Spark understanding beyond Int3.'
  },

  't08-06': {
    s: 'The Shared folder is a Data Lake area visible to the other tenants of the same organisation. One tenant publishes files there and the others read them, without creating or deleting anything in it from the File Browser.',
    a: `<ul>
<li>It appears in the File Browser next to the tenant's own folders.</li>
<li>It holds files shared between tenants that have the <b>same org id</b>, for example a master-data tenant sharing item or location files with planning tenants, or one solution handing outputs to another.</li>
<li>In the File Browser it is <b>read-only</b>: no create or delete there.</li>
<li>Shared data nodes and cross-tenant dependencies are visible in the <b>Multi-Tenant View</b>.</li>
</ul>
<p><b>Design tip</b>: pair a Shared-folder handoff with a cross-tenant event trigger, so the consuming tenant starts only after the producer finishes writing. That avoids reading partial files.</p>`,
    tip: 'Pair the Shared folder with cross-tenant triggers in your answer; it shows end-to-end thinking.'
  },

  't08-07': {
    s: 'Preview the part files in the File Browser for a quick look, download them and query locally with pandas or DuckDB, or build a small test pipeline whose data node points at the archive folder and run PySpark checks.',
    a: `<p>Layer tables are usually overwritten each run, so an older batch's data often survives only as archived parquet, for example <code>Archive/Weekly_Batch/&lt;batch_id&gt;/...</code>.</p>
<ol>
<li><b>Quick look</b>: File Browser → hover over a part file → <b>Preview</b> (up to 10 MB per file).</li>
<li><b>Local analysis</b>: download every part file, then for example:
<pre>import duckdb
duckdb.sql("SELECT COUNT(*), COUNT(DISTINCT PART_NUMBER) FROM 'folder/*.parquet'")</pre>
Only do this if the client's data policy allows downloads.</li>
<li><b>In-platform</b>: a test pipeline (outside batch groups, no triggers) with a parquet node pointing at the archive directory, then a PySpark step that logs counts or filters, or writes one CSV to your own folder:
<pre>df = input_001
logger.warning(f"rows = {df.count()}")
output_001 = df.coalesce(1)</pre></li>
<li>For rejected rows, use the append-only error tables filtered by batch_id.</li>
</ol>`,
    tip: 'Mention checking the data policy before downloading. It shows client-data awareness.'
  },

  't08-08': {
    s: 'Overwrite when each run gives the complete current picture (full loads, layer tables). Append for history and logs (error tables, batch stats). Merge or delete-and-insert for incremental loads, where only some keys or entities change.',
    a: `<table>
<tr><th>Mode</th><th>Use for</th><th>Risk</th></tr>
<tr><td>Overwrite</td><td>Full-load layer tables (IN, ODM), staging, load-ready outputs</td><td>The previous run is gone, so history only lives in archives</td></tr>
<tr><td>Append</td><td>Error logs, batch statistics, signal or audit history</td><td>Reruns create duplicates unless keyed by batch_id; the table grows without limit (purge old batches)</td></tr>
<tr><td>Merge (upsert)</td><td>Incremental feeds keyed by business key</td><td>Needs reliable keys; slower on large tables; delete handling must be explicit</td></tr>
<tr><td>Delete + insert by scope</td><td>Partial refresh by entity, for example only the dealers that sent new data</td><td>The delete scope must exactly match the incoming scope, or rows are lost</td></tr>
</table>
<p><b>Rule of thumb</b>: make every write <b>idempotent</b>. Running the step twice with the same batch must give the same result. A housekeeping step that deletes history rows older than a retention period (for example one month) keeps append tables manageable.</p>`,
    tip: 'Use the word "idempotent" and explain it; it is the key design principle behind the choice.'
  }

});
