window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  /* translator batch A: t30-01..10 */

  't30-01': {
    s: 'In SSIS I built a project in SSDT, made up of .dtsx packages, and deployed it to the SSISDB catalog, which stored it, ran it and logged it. In Int3 the Integration 3.0 workspace does all three jobs. A Pipeline Group is the closest thing to a package, the pipelines inside it are like data flows, each one tied to a single data store, and Publish turns the orchestrator pipeline into an Airflow DAG that actually runs it. One naming trap: a Package in Int3 is an export bundle used to move work between tenants, not an executable unit.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>You open a project (.dtproj) in SSDT/Visual Studio. It holds packages (.dtsx), project parameters and project-level connection managers. You build it into an .ispac and deploy it to the SSISDB catalog on a SQL Server instance. The catalog groups work into folders, projects and environments, keeps deployed versions, runs packages (ISServerExec) and writes execution history to catalog views.</p>
<p><b>In Int3</b></p>
<p>Everything sits in one place: the <b>Integrations workspace</b> (Integration 3.0). The top-left pane lists Data Stores, Data Nodes, Pipeline Groups and Pipelines. The bottom-left pane holds Scheduling Info, Packages, Param Sets, Monitor Logs, Transformer Pools and Data Explorer. Top right has Reprovision, Publish and Backup/Restore. A <b>Pipeline Group</b> ties several pipelines from different stores into one flow, for example SFTP → Data Lake → GraphCube (3 pipelines, 2 connectors). There is no separate catalog server: Publish generates an <b>Airflow DAG</b> in the backend, and the DAG is the thing that executes.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Project (.dtproj) in SSDT</td><td>Integration 3.0 workspace on the tenant</td></tr>
<tr><td>Package (.dtsx)</td><td>Pipeline Group (end-to-end flow)</td></tr>
<tr><td>Data flow task</td><td>Pipeline (one data store)</td></tr>
<tr><td>Parent package</td><td>Orchestrator pipeline</td></tr>
<tr><td>SSISDB catalog (store + run + log)</td><td>Workspace (design) + Airflow (run) + Monitor Logs (history)</td></tr>
<tr><td>.ispac between servers</td><td>Packages pane (Public / Organization) or Backup/Restore</td></tr>
<tr><td>Catalog folder</td><td>Tenant, and Pipeline Groups within it</td></tr>
</table>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>"Package" means something else.</b> An Int3 Package is an export of pipeline groups with their stores, nodes, transformers, schedules and parameters, imported with Create, Replace or Upsert. You never execute it.</li>
<li><b>No project-level deploy.</b> You publish pipelines (the orchestrator publishes its directly connected pipelines), not a whole project in one go.</li>
<li><b>No file on disk.</b> The design lives in the tenant, not in a .dtproj you commit to Git. Backup/Restore and Packages are the export routes.</li>
<li><b>One store per pipeline.</b> An SSIS data flow can read from OLE DB and write to a flat file in one task. An Int3 pipeline cannot cross stores; connectors do that.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"In SSIS the project, the package and the catalog were three separate things. In Int3 I think of the workspace as all three, with the Pipeline Group as my package and Airflow doing what SSISDB execution did."</p>
<p class="muted">See also: t17-01, t02-03, t02-04, t07-02</p>`,
    tip: 'Mention the Package naming trap yourself before the interviewer does. It shows you have used the tool, not just read a mapping table.'
  },

  't30-02': {
    s: 'A connection manager and a data store both hold where to connect and how to authenticate. In SSIS the secrets were protected by the package ProtectionLevel or by sensitive parameters in SSISDB environments. In Int3 a data store is an SFTP, S3, ADLS, GCS or GraphCube connection, and when you save a SAS key or password the platform automatically turns it into a parameter. The default o9 Data Lake store has no credentials at all, because Int3 core services use implicit authentication. Also, the file format sits on the data node, not on the store.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Connection managers (OLE DB, ADO.NET, Flat File, FTP, SMTP) live at package or project level. Secrets are protected by the package <code>ProtectionLevel</code> (EncryptSensitiveWithUserKey, EncryptSensitiveWithPassword, DontSaveSensitive, ServerStorage). In production you usually mark a password parameter as Sensitive and bind it to an SSISDB environment variable, which the catalog encrypts. A Flat File connection manager also holds the file layout: columns, delimiter, header row.</p>
<p><b>In Int3</b></p>
<p>Integrations workspace → top-left <b>Data Stores</b>. A store can be SFTP, Amazon S3, ADLS, GCS or GraphCube. Every new tenant has two by default: <code>{tenantname} GraphCube</code> and <code>{tenantname} o9DataLake</code>. The edit dialog has tabs such as GENERAL, PARAMETERS, FILESTORESETTINGS and a store-specific tab (AZURE SETTINGS, SFTP SETTINGS), plus Validate Connection. Root path, host, port and user are typed in; once you save, the <b>SAS key or password is converted into a parameter</b> automatically. The tutorial calls these sensitive, non-portable parameters: S3 access and secret keys, ADLS SAS keys, GCP service accounts, Base64 key, passphrase.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>OLE DB / FTP connection manager</td><td>Data Store (SFTP, S3, ADLS, GCS, GraphCube)</td></tr>
<tr><td>Flat File CM (layout)</td><td>Data Node (directory, file, type, delimiter, header)</td></tr>
<tr><td>Sensitive parameter + SSISDB environment</td><td>Auto-generated sensitive parameter on the store</td></tr>
<tr><td>Integrated security</td><td>o9DataLake store: implicit auth, no credentials</td></tr>
<tr><td>Test Connection</td><td>Validate Connection</td></tr>
<tr><td>Fix connections after deploy</td><td>Resolve unresolved entities after package import</td></tr>
</table>
<pre><code>-- SSIS: connection string bound to an environment
$Project::SftpPassword  -&gt;  SSISDB env variable (Sensitive = True)

-- Int3: what the store shows after save
Password: {{o9sysiv.Password_...}}   (generated parameter)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Spark needs the Data Lake.</b> PySpark and Spark SQL transformers only run in a pipeline on the o9 Data Lake store. You cannot run Spark "on" the SFTP store; you Pull the file into the lake first.</li>
<li><b>Secrets do not travel.</b> Sensitive parameters are non-portable, so after a package import the store shows unresolved entities. You re-enter them on the target tenant, like rebinding environments.</li>
<li><b>No SQL Server-style database store</b> appears in the tutorial's store list. Reading a database is done differently (see t15-01).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"A data store is my connection manager, but I never type the secret into code: the platform turns it into a parameter, and I expect to resolve it again in every tenant I promote to."</p>
<p class="muted">See also: t02-01, t01-08, t05-07, t07-04</p>`,
    tip: 'Say "the file layout moved from the connection manager to the data node". It shows you understand how Int3 splits the work.'
  },

  't30-03': {
    s: 'An SSIS source is a component inside one data flow, with a fixed column list and metadata baked in at design time. An Int3 data node is a named, reusable object in the workspace: for files it describes a directory, file names, the file type such as CSV or Parquet, the delimiter, whether there is a header, and whether the file is optional and how many files to expect. For GraphCube it says whether it is a Dimension, Measure Group or Graph inbound, or an IBPL Query outbound. The same node is both the output of one step and the input of the next.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>An OLE DB Source or Flat File Source sits inside one data flow task. It points at a connection manager, and at design time SSIS captures the external metadata: column names, data types and lengths. If the file changes shape, validation fails (VS_NEEDSNEWMETADATA). The destination is a separate component with its own mapping.</p>
<p><b>In Int3</b></p>
<p>Integrations workspace → top-left <b>Data Nodes</b>, or added on the pipeline canvas. A <b>FlatFileDataNode</b> has Name, Directory, Files, Type (Csv, Parquet, ...), Exclude Header, Optional File(s), Number of Files and Delimiter (blank means comma). The directory and file are appended to the store root path. Optional File(s) and Number of Files only matter when the node is a source. A <b>GraphCubeDataNode</b> has Optional Type: Dimension, Measure Group or Graph (inbound), or IBPL Query (outbound), plus Use Transition, Mode and a polling interval. In the File Browser you can create a node straight from an uploaded file.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Source or destination component</td><td>Data node, used as either</td></tr>
<tr><td>Flat File CM path + format</td><td>Directory, Files, Type, Delimiter, Exclude Header</td></tr>
<tr><td>Foreach File enumerator / wildcard</td><td>Files blank or a pattern, Number of Files</td></tr>
<tr><td>"File missing" = task fails</td><td>Optional File(s), or polling with Retry on Failure</td></tr>
<tr><td>OLE DB Destination to a dimension table</td><td>GraphCube node, Type = Dimension</td></tr>
<tr><td>OLE DB Source with a SQL command</td><td>GraphCube node, Type = IBPL Query</td></tr>
</table>
<pre><code>Directory: IN/IN_DemandMaster/
Files:     Dimension.DimDemand.csv
Type:      Csv     Exclude Header: false     Delimiter: (blank = ,)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No column metadata.</b> I have not seen a column list on a flat-file node in the tutorial; Spark reads the schema at run time <em class="uv">(not in the source docs, verify)</em>. A new column does not break validation, it flows on silently.</li>
<li><b>A node is a folder, not a file.</b> Spark writes several <code>part-*</code> files into the directory, and Append mode adds new files each run.</li>
<li><b>Missing files wait.</b> A missing source polls every 10 s for up to 3600 s (task shows deferred) before failing, unlike an immediate SSIS error.</li>
<li><b>GraphCube columns</b> must use the model naming, such as <code>[Demand].[All Demand]</code>.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"In SSIS the metadata lived in the source component. In Int3 the data node describes the location and format, and I handle schema checks myself in the IN layer."</p>
<p class="muted">See also: t02-02, t02-08, t02-09, t02-18, t08-05</p>`,
    tip: 'Point out that there is no VS_NEEDSNEWMETADATA safety net: schema drift must be caught by your own validation.'
  },

  't30-04': {
    s: 'In SSIS the control flow orders tasks with precedence constraints, and a data flow task moves rows through buffers. Int3 splits it differently. Connectors move data between stores, Pull into the lake and Push to GraphCube. Pipelines hold the work inside one store, as data nodes linked by transformers. Transformers cover both sides: PySpark, Spark SQL and Python do the data-flow work, while Email, ExecuteAPI, ExecuteQuery, tenant active or inactive, backup and Conditional do the control-flow work. The orchestrator pipeline and triggers decide the order.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The <b>control flow</b> holds tasks (Execute SQL, FTP, File System, Send Mail, Script, Execute Package) and containers, linked by precedence constraints. A <b>data flow task</b> is one task in that flow; inside it, sources, transformations and destinations stream rows through in-memory buffers on one server.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Pipeline Group</b>: the container for one end-to-end flow.</li>
<li><b>Pipeline</b>: everything inside one data store, as data nodes linked by transformer edges.</li>
<li><b>Data Connector</b> (Connection Mode: drag a node of one pipeline onto a node of another): Pull (customer system → data lake) or Push (data lake ⇄ GraphCube). The orchestrator pipeline is the one you publish and execute.</li>
<li><b>Transformers</b>: "transform and move" data within one store. PySpark, Spark SQL and Python (data lake) do data work. ExecuteQuery, ExecuteAPI, Email, FullTenantBackup, SetTenantInactive/Active, ManageGraphCubeServer (GraphCube pipelines) have no inputs or outputs but can be chained, so they act like control-flow tasks. The Conditional transformer adds True/False branching.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>FTP Task / File System Task</td><td>Pull connector (O9DataTransferOperator)</td></tr>
<tr><td>Data flow: source → transforms → destination</td><td>Data node → PySpark / Spark SQL → data node</td></tr>
<tr><td>OLE DB Destination into the warehouse</td><td>Push connector to GraphCube (O9UploadDsvOperator)</td></tr>
<tr><td>Execute SQL Task (stored procedure)</td><td>ExecuteQuery (IBPL) on GraphCube; Spark SQL on Delta</td></tr>
<tr><td>Send Mail Task</td><td>Email transformer</td></tr>
<tr><td>Script Task calling a web service</td><td>ExecuteAPI (with Response Variable)</td></tr>
<tr><td>Execute Package Task</td><td>Orchestrator pipeline; event triggers between pipelines</td></tr>
</table>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>No buffer streaming between steps.</b> Each transformer runs as its own Airflow task, and data is handed over through data nodes in the lake, not through memory. (Task Merge Optimization in MERGETRANSFORMERTASKS can combine tasks; see t03-11.)</li>
<li><b>One store per pipeline.</b> You cannot put the SFTP read and the Spark transform in the same pipeline. That is why one simple flow is three pipelines.</li>
<li><b>Publish the right pipeline.</b> Publishing a non-orchestrator publishes only its own nodes, not the whole chain.</li>
<li><b>Conditional ≠ Conditional Split.</b> It branches tasks, not rows (t17-09).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I map SSIS control-flow tasks to the GraphCube-side transformers and the data flow to PySpark and Spark SQL in the data lake pipeline, with connectors replacing my FTP and destination steps."</p>
<p class="muted">See also: t02-03, t02-05, t02-06, t03-01, t03-11</p>`,
    tip: 'Draw the three-pipeline SFTP → Data Lake → GraphCube picture if there is a whiteboard. It makes the one-store rule obvious.'
  },

  't30-05': {
    s: 'An SSIS data flow pushes rows through fixed-size buffers on one machine, and every transform runs as soon as a buffer arrives. A Spark DataFrame is a plan, not data. Transformations like select, filter and join only add steps to the plan; nothing runs until an action such as write, count or collect. Then Spark splits the data into partitions and runs them in parallel on executors across a cluster. In Int3 the action usually happens when the platform writes your output_001 to the output data node.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>The data flow engine reads rows into buffers (DefaultBufferMaxRows 10,000, DefaultBufferSize about 10 MB by default) and passes each buffer through the components on one server. Synchronous transforms (Derived Column) work in place; blocking ones (Sort, Aggregate) hold everything in memory. You tune with buffer size, EngineThreads and by avoiding blocking transforms.</p>
<p><b>In Int3</b></p>
<p>Your PySpark code runs on a Kubernetes Spark cluster, submitted through Livy by O9PySparkTransformOperator. Inputs arrive as DataFrames named <code>input_001</code>, <code>input_002</code>, ... and you assign <code>output_001</code> and so on. Driver and executor sizes, dynamic allocation and AQE are set in the <b>Spark ParamSet Schema</b> / Spark ParamSet runtime param set (defaults such as driver memory 2g, executor memory 2g, 2 cores, min 2 and max 4 executors).</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS data flow</th><th>Spark</th></tr>
<tr><td>Buffer of rows</td><td>Partition of a DataFrame</td></tr>
<tr><td>Runs as rows arrive</td><td>Lazy: builds a plan until an action</td></tr>
<tr><td>Synchronous transform</td><td>Narrow transformation (select, filter, withColumn)</td></tr>
<tr><td>Blocking transform (Sort, Aggregate)</td><td>Wide transformation: shuffle across executors</td></tr>
<tr><td>Destination component</td><td>Action (write); in Int3, the output node write</td></tr>
<tr><td>EngineThreads</td><td>Executors × cores</td></tr>
<tr><td>Lookup full cache</td><td>Broadcast join</td></tr>
</table>
<pre><code>from pyspark.sql import functions as F
df = input_001.filter(F.col("qty") &gt; 0)          # plan only
wk = df.groupBy("item", "week").agg(F.sum("qty").alias("qty"))  # shuffle planned
output_001 = wk                                   # Int3 writes it: the action

# avoid in a transformer:
rows = wk.collect()        # pulls everything to the driver, like a Sort on 1 box
pdf  = wk.toPandas()       # same problem</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Errors appear late.</b> A wrong column in a filter may only fail at the write, so the Traceback points at the end, not at the bad line.</li>
<li><b>Each action reruns the plan.</b> Calling <code>count()</code> for logging and then writing reads the source twice unless you cache it.</li>
<li><b>Partitions become files.</b> Output is several part files; use <code>coalesce(1)</code> only when one file is really needed.</li>
<li><b>Python loops are row-by-row thinking.</b> Python transformers (Pandas) are not for heavy work; use PySpark or Spark SQL.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I think of partitions as SSIS buffers spread over many machines, and of shuffles as my old blocking transforms. I keep work in DataFrames and let the output write be the only action."</p>
<p class="muted">See also: t04-02, t04-06, t04-09, t14-07, t14-10, t08-05</p>`,
    tip: 'Say "blocking transform equals shuffle". Interviewers with Spark experience recognise that you understand where the cost is.'
  },

  't30-06': {
    s: 'In SQL Server I scheduled a job in SQL Server Agent with one or more steps, each calling a package, and the step flow decided what ran next. In Int3 the schedule is a property of the pipeline: in Settings, Scheduling Options, the trigger type is On Demand, Scheduled or Event. Scheduled is a cron expression in UTC with start and end dates. Event starts the pipeline when an upstream pipeline starts, ends, succeeds or fails, even in another tenant, within an event time window that defaults to 360 minutes. Steps inside a job become transformers chained inside the pipeline.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>A SQL Server Agent job has steps (SSIS package, T-SQL, PowerShell). Each step has "on success go to next step" and "on failure quit with failure", plus retry attempts. Schedules run in the server's local time. Jobs chain through extra steps, <code>sp_start_job</code>, or a parent package.</p>
<p><b>In Int3</b></p>
<p>Pipeline ⋮ → Settings → <b>SCHEDULING OPTIONS</b> → Trigger Type:</p>
<ul>
<li><b>On Demand</b> (default): run with Execute.</li>
<li><b>Scheduled</b>: cron expression "Time in UTC", Start Date and End Date (UTC). The tutorial says Airflow uses UTC as its default time zone.</li>
<li><b>Event</b>: Upstream Pipelines → Tenant Name, Tenant Pipeline, Execution Condition (start, end, success or failure, for example Pipeline Execution Success) and Event Time Window in minutes (default 360). The upstream pipeline can belong to another tenant.</li>
</ul>
<p>The bottom-left <b>Scheduling Info</b> pane lists the schedules. A real project backup names the same types Manual / Timer / Event.</p>
<p><b>Side by side</b></p>
<table>
<tr><th>SQL Server Agent</th><th>Int3</th></tr>
<tr><td>Job</td><td>Orchestrator pipeline with a trigger</td></tr>
<tr><td>Job steps in order</td><td>Transformers chained in the pipeline</td></tr>
<tr><td>Schedule (local time)</td><td>Scheduled trigger, cron in UTC</td></tr>
<tr><td>Job B started by job A</td><td>Event trigger on A's Pipeline Execution Success</td></tr>
<tr><td>Run on job failure</td><td>Event trigger on failure</td></tr>
<tr><td>Start Job manually</td><td>Execute (On Demand)</td></tr>
<tr><td>Retry attempts on a step</td><td>Retry on Failure for file polling; Api_Retry_Count for API calls</td></tr>
</table>
<pre><code>-- Agent: every Wednesday 08:00 server time
-- Int3 Scheduled trigger (UTC!):
0 8 * * 3        -- 08:00 UTC = 13:30 in India (IST), 03:00 in New York (EST)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>UTC, always.</b> A "6 AM" schedule copied from Agent will run at the wrong local time and shifts with daylight saving.</li>
<li><b>Event time window.</b> The upstream event only counts if it happened within the window (default 360 minutes). A late upstream run means the downstream pipeline never starts, and nothing fails.</li>
<li><b>Several upstream pipelines.</b> The tutorial says only AND is supported; a real backup also shows "Any" (see t30-07).</li>
<li><b>No general step retry</b> like Agent's retry attempts appears in the tutorial <em class="uv">(not in the source docs, verify)</em>; reruns start from the last failed step.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"My Agent jobs become timer triggers on orchestrator pipelines, written in UTC, and my job-to-job chains become event triggers, with the time window in mind."</p>
<p class="muted">See also: t05-08, t05-09, t05-10, t05-11, t05-15, t16-21</p>`,
    tip: 'Mention the event time window unprompted. A pipeline that silently never starts is the trap that catches ex-Agent developers.'
  },

  't30-07': {
    s: 'SSIS precedence constraints run the next task on success, failure or completion, optionally with an expression, and combine several inputs with logical AND or OR. In Int3, between pipelines, an event trigger fires on the start, end, success or failure of upstream pipelines. The tutorial says several upstream events combine with AND only, but a real project backup also stores All and Any, with Any used for failure emails. Inside a pipeline, a Conditional transformer returns True or False and the next transformers are set to run only if the condition is True or False; the other branch shows as skipped.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>Each precedence constraint has an evaluation operation (Constraint, Expression, Expression and Constraint, Expression or Constraint) and a value: Success (green), Failure (red) or Completion (blue). When several constraints point at one task, "Logical AND" waits for all of them and "Logical OR" (dashed lines) runs on the first.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Between pipelines</b>: Settings → SCHEDULING OPTIONS → Trigger Type Event → Upstream Pipelines, each with an Execution Condition (start, end, success, failure) and an Event Time Window.</li>
<li><b>Several upstream events</b>: the tutorial (Task 8.4) says only an AND condition is supported. A real workspace backup stores a dependency type of <code>All</code> or <code>Any</code>, and its live <code>Any</code> triggers are failure-mail pipelines that fire when any one of many pipelines fails. Check which options your tenant's release offers.</li>
<li><b>Inside a pipeline</b>: a <b>Conditional</b> transformer runs Python returning True or False. On each downstream transformer you set "Run only if upstream condition is" True or False (default None). The branch not taken is marked skipped. Upstream and downstream of a Conditional must be transformers, not data nodes.</li>
<li><b>Precondition Checking Code</b> on a transformer: if it returns false, that task is skipped.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Success constraint</td><td>Normal transformer edge; event on Pipeline Execution Success</td></tr>
<tr><td>Failure constraint</td><td>Event trigger on failure; Trigger Alert Email on failure</td></tr>
<tr><td>Completion constraint</td><td>Event on pipeline end <em class="uv">(not in the source docs, verify: that "end" covers both outcomes)</em></td></tr>
<tr><td>Logical AND</td><td>Multi-upstream event (tutorial: AND only) / All</td></tr>
<tr><td>Logical OR</td><td>Any (seen in a backup, not in the tutorial)</td></tr>
<tr><td>Expression constraint</td><td>Conditional transformer or Precondition Checking Code</td></tr>
</table>
<pre><code>-- SSIS expression constraint
@[User::RowCount] &gt;= 10

# Int3 Conditional transformer (input_001 from a Spark SQL count)
if input_001['count'] &gt;= 10:
    return True
return False</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Two different mechanisms.</b> Constraints inside a pipeline and event triggers between pipelines are configured in different places, unlike one constraint type in SSIS.</li>
<li><b>Skipped is not failed.</b> A skipped branch does not raise an alert, so check that the expected branch ran.</li>
<li><b>AND waits silently.</b> If one upstream misses its time window, the downstream simply does not run.</li>
<li><b>Conditional routes tasks, not rows.</b> Row splits are DataFrame filters (t17-09).</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Success and failure constraints become event conditions between pipelines, and my expression constraints become Conditional transformers. I know the docs say AND only, and I have seen Any used for failure alerts, so I verify on the tenant."</p>
<p class="muted">See also: t03-05, t03-16, t05-09, t05-14, t12-09</p>`,
    tip: 'State the AND vs Any conflict openly and say you would check the release. Honesty about source conflicts scores well.'
  },

  't30-08': {
    s: 'In SSIS I had variables for values that change during a run, project and package parameters for inputs, and SSISDB environments to swap values per server. In Int3 I define a ParamSet Schema, which is the list of names and types, and a Runtime ParamSet with the values, attach it to the orchestrator pipeline or a data store under an alias, and reference it as double curly braces alias dot name. System parameters like o9.currentdate come built in, and a Python transformer can update a value at runtime with updateparam.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p><code>User::</code> variables hold run-time values (row counts, file names) and can be set by Script Tasks or Execute SQL result sets. <code>$Project::</code> and <code>$Package::</code> parameters are inputs. In SSISDB an <b>environment</b> holds per-server values and a project <b>reference</b> binds them at execution. Expressions build strings from them.</p>
<p><b>In Int3</b></p>
<p>Integrations workspace → bottom-left <b>Param Sets</b>.</p>
<ul>
<li><b>ParamSet Schema</b>: names, type (String, Integer, List), required. <b>Runtime ParamSet</b>: the values.</li>
<li>Attach it on the pipeline (Settings → PARAMETERS) or data store with an <b>Alias</b>, then use <code>{{Alias.Param}}</code>. Attach to the orchestrator; connected pipelines see it.</li>
<li><b>System</b> parameters (alias <code>o9</code>): currentdate (YYYYMMDD), tenantname, pipelinename, currenttimestamp, envname, pipelinelastsuccessexecdate and more.</li>
<li><b>Workspace</b> parameters: o9 Local Value User Defined, alias <code>o9userlv</code>; values are not in backups or packages.</li>
<li><b>Iterator</b> parameters generate one pipeline per list entry; <b>Response Variables</b> pass an API or query result, e.g. <code>{{res}}</code>.</li>
<li>Logs show the priority runtime_params → runtime_conf → dag_params.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Project parameter</td><td>Param in a Runtime ParamSet</td></tr>
<tr><td>Parameter definition</td><td>ParamSet Schema</td></tr>
<tr><td>SSISDB environment + reference</td><td>Runtime ParamSet attached with an alias</td></tr>
<tr><td>System::StartTime, PackageName</td><td><code>{{o9.currenttimestamp}}</code>, <code>{{o9.pipelinename}}</code></td></tr>
<tr><td>User variable set by a Script Task</td><td><code>RunTimeParamSet.updateparam(...)</code> or a Response Variable</td></tr>
<tr><td>Foreach Loop over a list</td><td>Iterator parameter</td></tr>
<tr><td>Sensitive parameter</td><td>Sensitive, non-portable parameter</td></tr>
</table>
<pre><code>-- SSIS expression on a file path
"\\\\fileshare\\in\\Demand_" + @[User::FileDate] + ".csv"

-- Int3 data node directory
IN/Demand/{{o9.currentdate}}/
-- custom param attached with alias RawFiles_SFTP
{{RawFiles_SFTP.Directory}}

# Python transformer: set a value at run time
RunTimeParamSet.updateparam("Tenant_UserCount", {"UserCount": count}, True)</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>updateparam flag.</b> True saves the value and makes it visible in the same execution; False (default) is not saved and is only usable in the next task or next event-based pipeline.</li>
<li><b>No expression language.</b> <code>{{ }}</code> is substitution plus a few helpers (<code>o9_tocsvstring</code>, <code>o9_todateformat</code>), not a full SSIS expression engine.</li>
<li><b>Workspace values stay behind.</b> o9userlv values are not exported, so set them on each tenant.</li>
<li><b>Attach to the wrong pipeline</b> and the value is missing; the orchestrator is the safe place.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"I use the ParamSet Schema like my SSIS parameter definitions and runtime param sets like environments, so the same pipeline runs in dev and prod with no code change."</p>
<p class="muted">See also: t05-01, t05-02, t05-04, t05-05, t05-06, t05-17</p>`,
    tip: 'Explain the updateparam True/False flag. It is the detail that proves hands-on use rather than slide knowledge.'
  },

  't30-09': {
    s: 'Deploying an .ispac copies the whole compiled project into SSISDB as a new version, which I can roll back, and then I bind environments. Publish in Int3 regenerates the Airflow DAG from the pipeline definition. You publish from the pipeline menu or the up-arrow icon, and publishing the orchestrator also publishes the pipelines directly connected to it. The workspace Publish button publishes all pipelines. Until you republish, Airflow keeps running the old logic. Moving work to another tenant is a separate step, done with Packages or Backup and Restore.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>You build the project into an .ispac and deploy it with the Integration Services Deployment Wizard (or from SSDT or PowerShell) to a folder in SSISDB. The catalog stores it as a new version (you can restore earlier versions), validates it, and you configure parameters and environment references afterwards. All packages in the project are deployed together.</p>
<p><b>In Int3</b></p>
<ul>
<li>Pipeline ⋮ → <b>Publish</b>, or the up-arrow icon on the pipeline (green when published, grey otherwise). A confirmation pop-up, then a success message.</li>
<li>Publishing the <b>orchestrator</b> also publishes the pipelines directly connected to it. Publishing a non-orchestrator publishes only its own nodes.</li>
<li>Top-right <b>Publish</b> publishes all pipelines of the workspace.</li>
<li>Behind it, an <b>Airflow DAG</b> is generated, including <code>o9AF_paramsets_map</code> with the parameters. Execute then runs the DAG.</li>
<li>Monitor Logs → "Show logs for" → <b>Publish logs</b> shows the result.</li>
<li><b>Reprovision</b> (top right) refreshes the backend Airflow variables and connection details; it is not a deploy.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>Build .ispac</td><td>Nothing to build: the definition is already on the tenant</td></tr>
<tr><td>Deploy project to SSISDB</td><td>Publish (generates the DAG)</td></tr>
<tr><td>Whole project at once</td><td>Orchestrator + direct dependents, or workspace Publish</td></tr>
<tr><td>Deploy to another server</td><td>Packages: Create / Replace / Upsert, then Resolve</td></tr>
<tr><td>Restore previous version</td><td>Backup/Restore of the workspace; no version history on Publish <em class="uv">(not in the source docs, verify)</em></td></tr>
<tr><td>Configure environment references</td><td>Attach runtime param sets; re-enter sensitive params</td></tr>
</table>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>Editing is not deploying.</b> Saving a transformer changes the design, but the DAG still runs the old code until you publish again. "I fixed it but the same error came back" is usually this.</li>
<li><b>Publish the right pipeline.</b> Publishing a downstream pipeline leaves the rest of the chain on its old DAG.</li>
<li><b>Packages are not .ispac files.</b> They carry groups, stores, nodes, transformers, schedules and parameters between tenants, but sensitive values and o9userlv values stay behind.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"In SSIS deploy meant copying a build to the catalog. In Int3 Publish means regenerating the DAG, so after every change I republish the orchestrator and check the publish log before I execute."</p>
<p class="muted">See also: t04-01, t02-07, t02-15, t06-14, t07-01, t07-03</p>`,
    tip: 'Tie it to a real symptom: same error after a fix means you forgot to republish. Interviewers like failure stories.'
  },

  't30-10': {
    s: 'In SSIS I opened the All Executions report in SSMS or queried catalog.event_messages, and checked Agent job history. In Int3 I open Monitor Logs from the pipeline menu or the bottom-left pane, pick Execution logs, expand the run and open the failed operator. Each operator has Task Logs, which are the Airflow log, Detailed Logs from platform components, and Spark Logs for Spark jobs. For PySpark I search for Traceback. If that is not enough, I take the app name to the Debugging workspace, Cluster Job Details, and read the driver pod log.',
    a: `<p><b>In SSIS / SQL Server</b></p>
<p>SSMS → Integration Services Catalogs → right-click → Reports → All Executions → Overview / Messages. Or query <code>catalog.executions</code>, <code>catalog.event_messages</code> and <code>catalog.executable_statistics</code>, with the logging level (Basic, Verbose) set per execution. SQL Server Agent → View History shows the job step that failed.</p>
<p><b>In Int3</b></p>
<ul>
<li><b>Monitor Logs</b> (pipeline ⋮, or the bottom-left pane). "Show logs for" → Publish logs or Execution logs (All, Running, ...). Expand a run to see each operator.</li>
<li>Per operator: <b>Task Logs</b> (Airflow), <b>Detailed Logs</b> (platform components), <b>Spark Logs</b> (driver and executor details). Two refresh buttons: one for operator state, one for the whole job.</li>
<li><b>Kill Execution</b> marks a stuck run failed so you can rerun from the last failed step.</li>
<li>Spark job: find "appname" or "submitted to Livy" in the task log (prefix <code>int3-{tenantid}-{transformername}</code>) → Debugging workspace → <b>Cluster Job Details</b> → Driver POD → View Logs.</li>
<li>Full generated code: File Manager, <code>user_def</code> folder.</li>
<li><b>Trigger Alert Email</b> (Notification Settings on the orchestrator) for success, failure or both.</li>
</ul>
<p><b>Side by side</b></p>
<table>
<tr><th>SSIS</th><th>Int3</th></tr>
<tr><td>All Executions report</td><td>Monitor Logs → Execution logs</td></tr>
<tr><td>catalog.event_messages (OnError)</td><td>Task Logs, search "Traceback"</td></tr>
<tr><td>Verbose logging</td><td>Detailed Logs, Spark Logs</td></tr>
<tr><td>Agent job history</td><td>Monitor Logs run list</td></tr>
<tr><td>Validation errors at deploy</td><td>Publish logs</td></tr>
<tr><td>Custom audit table</td><td>EKG BatchDetailsNew, IN_Error_Info, ODM_Error_Info</td></tr>
</table>
<pre><code>Search terms that save time in Task Logs:
Traceback            -- Python/PySpark error
Retry on Failure     -- data transfer polling for a missing file
submitted to Livy    -- find the Spark app name</code></pre>
<p><b>Where the analogy breaks</b></p>
<ul>
<li><b>"Deferred" is not stuck.</b> A Spark task is deferred while it runs on Kubernetes without an Airflow slot, and a file transfer is deferred while it polls (10 s interval, 3600 s timeout). Check Cluster Job Details before killing anything.</li>
<li><b>The line number is off.</b> Your code is embedded in generated code, so an IndentationError can come from how it was pasted; the <code>user_def</code> file shows the real script.</li>
<li><b>No SQL to query.</b> I have not seen a catalog-view equivalent you can query with SQL in the sources <em class="uv">(not in the source docs, verify)</em>; batch-level reporting comes from your own Delta tables (EKG batch and error tables).</li>
<li><b>Dependents fail too.</b> When one operator fails, its downstream tasks fail; start from the first failure, not the last.</li>
</ul>
<p><b>Say this in the interview</b></p>
<p>"Where I used to read catalog.event_messages, I now go Monitor Logs, failed operator, Task Logs, search Traceback, and for Spark the driver pod log in Cluster Job Details."</p>
<p class="muted">See also: t06-01, t06-02, t06-03, t06-04, t04-03, t04-04, t06-15</p>`,
    tip: 'Recite the exact path: Monitor Logs, operator, Task Logs, Traceback, then Cluster Job Details. A precise path sounds like experience.'
  }
});
