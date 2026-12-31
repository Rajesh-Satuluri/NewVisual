window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  // ───────── t01: o9 Platform & Int 3.0 Overview ─────────
  't01-01': {
    s: 'Int 3.0 is the integration layer built into the o9 platform. It moves data between customer systems and the o9 planning model (GraphCube), using a cloud data lake and Spark to transform data along the way, and Airflow to run and schedule the flows.',
    a: `<p><b>Int 3.0</b> lets you build, schedule and monitor ETL flows inside the o9 tenant itself, in the <b>Integrations</b> workspace. You don't need a separate ETL tool.</p>
<ul>
<li><b>Connect</b> to source and target systems through data stores: SFTP, ADLS, S3, GCS, the o9 Data Lake and GraphCube.</li>
<li><b>Land</b> raw files in the o9 Data Lake, then <b>transform</b> them with PySpark or Spark SQL into Delta tables or load-ready files.</li>
<li><b>Load</b> the results into GraphCube as dimensions and measure groups, or <b>download</b> GraphCube data back out for outbound feeds.</li>
<li><b>Orchestrate</b> with triggers (manual, timer or event), parameters, conditional branching, emails, tenant backups and tenant active/inactive steps.</li>
</ul>
<p>The problem it solves: planners need clean, timely data in the planning model every cycle. Int3 gives one governed, low-code-plus-code way to do that, with logs, reruns and packaging between environments.</p>`,
    tip: 'Open with one sentence ("source → data lake → GraphCube, run by Airflow and Spark"), then offer to go deeper. Interviewers like structure.'
  },
  't01-02': {
    s: 'Typically: source system (SFTP, cloud storage or a database) → pull into the o9 Data Lake → validate and transform in Spark (IN → ODM → LSU in EKG) → push load-ready files into GraphCube → run post-load procedures.',
    a: `<ol>
<li><b>Extract / land:</b> a <b>Pull</b> connector (or Spark code) copies raw files from SFTP or ADLS, or a database such as Snowflake, into the Data Lake.</li>
<li><b>Validate:</b> the IN layer checks mandatory fields, data types, formats, duplicates and master data, and flags bad rows.</li>
<li><b>Transform:</b> the ODM layer applies business rules, mappings and derivations.</li>
<li><b>Shape:</b> the LSU layer reshapes data into GraphCube format, for example <code>[Item].[Item]</code> columns, with dimensions first and then facts.</li>
<li><b>Load:</b> a <b>Push</b> connector uploads to GraphCube (UploadDsv).</li>
<li><b>Post-load:</b> IBPL procedures and plugins compute plans, KPIs and exceptions. Errors are reported back, and files are archived.</li>
</ol>
<p>Downloads go the other way: GraphCube → Data Lake (LSD) → outbound file or system.</p>`,
    tip: 'Draw it on the whiteboard as boxes. Mention that error records and counts are captured at every layer.'
  },
  't01-03': {
    s: 'Earlier approaches relied more on separate tools and tenant-side loaders. Int 3.0 brings integration inside the platform on a modern stack (Airflow, Spark on Kubernetes, a cloud data lake, Delta tables), with built-in monitoring, parameters and packaging.',
    a: `<p>Main differences (general knowledge, verify on your tenant):</p>
<ul>
<li><b>Engine:</b> Airflow DAGs generated on Publish, with Spark on Kubernetes for heavy transforms. Scaling is horizontal instead of a single ETL server.</li>
<li><b>Storage:</b> the o9 Data Lake (cloud object storage) plus Delta tables, rather than staging on servers.</li>
<li><b>Configuration:</b> everything is defined in the tenant UI (stores, nodes, pipelines, groups, connectors), so it can be packaged and moved between tenants.</li>
<li><b>Operations:</b> Monitor Logs, Rerun from the failed step, Kill Execution, email alerts and Spark logs, all in one place.</li>
<li><b>Frameworks:</b> EKG and the EKG Configurator generate standard validated pipelines, which cuts down hand-written code.</li>
</ul>
<p>Why: faster implementations, consistent quality checks, cloud scale, and fewer moving parts outside the tenant.</p>`,
    tip: 'If you don\'t know the older versions in detail, say so honestly and focus on what Int3 gives you. That reads better than guessing.'
  },
  't01-04': {
    s: 'GraphCube is o9\'s in-memory planning model: dimensions, hierarchies, measures and versions in a graph or cube structure. It isn\'t a relational database, so you load it through its own upload operators and query it with IBPL, not SQL.',
    a: `<p>The <b>GraphCube</b> (Live Server) holds the planning data model:</p>
<ul>
<li><b>Dimensions</b> with attributes and hierarchies (Item, Location, Time, Version...).</li>
<li><b>Measure groups</b>: facts at a grain defined by dimension intersections.</li>
<li><b>Graphs</b>: relationships between members, for example BOMs.</li>
</ul>
<p>Why not SQL:</p>
<ul>
<li>Data is keyed by dimension members, not table rows. Members must exist before facts can reference them, so you <b>load dimensions before facts</b>.</li>
<li>Loads go through the platform's upload path (UploadDsv / GraphCube data nodes with type Dimension, Measure Group or Graph). That path checks members and applies the model rules.</li>
<li>Reads use <b>IBPL</b> queries (select ... on row / on column), either from the Debugging workspace or from an Int3 GraphCube source node of type IBPL Query.</li>
</ul>`,
    tip: 'The phrase "dimensions before facts" signals you understand GraphCube loading. Say it.'
  },
  't01-05': {
    s: 'Mainly Integrations (building and monitoring pipelines), Deployment (tenant settings, Python environment, backups), Debugging (Spark cluster jobs, IBPL queries), Data Explorer / BDP for Delta tables, and Reports for checking loaded data.',
    a: `<table>
<tr><th>Workspace</th><th>Use</th></tr>
<tr><td>Integrations</td><td>Data stores, nodes, pipelines, groups, param sets, scheduling info, packages, Monitor Logs, Transformer Pools, Reprovision, backup/restore</td></tr>
<tr><td>Deployment</td><td>Tenant System Settings (EnableConfig2, Data Lake, PlatformAPI), Python (Conda) environment, full tenant backups</td></tr>
<tr><td>Debugging</td><td>Cluster Job Details (Spark driver logs), running IBPL queries</td></tr>
<tr><td>Data Explorer (BDP)</td><td>Browsing and querying Delta tables in the EKG schema</td></tr>
<tr><td>Reports / System</td><td>Dimension and measure group reports to confirm what loaded</td></tr>
<tr><td>Designer</td><td>Config 2.0 solution and config blocks (model setup)</td></tr>
</table>`,
    tip: 'Mention the workspace you\'d go to for each kind of problem. It shows you\'ve actually worked in a tenant.'
  },
  't01-06': {
    s: 'Config 2.0 must be on (EnableConfig2 = True), the Data Lake settings (base path, cloud context, auth) and the PlatformAPI settings must be populated, a Conda environment must exist, and the Integrations workspace must be provisioned or reprovisioned.',
    a: `<ul>
<li><b>Deployment → Tenant System Settings</b>:
<ul><li><code>EnableConfig2 = True</code> (Config 2.0).</li>
<li><code>o9DataLakeBasePath</code>, <code>o9DataLakeCloudContext</code> (same cloud as the host), <code>o9DataLakeExplicitAuth = false</code> (implicit auth, used by rclone). Credentials only if explicit auth is on.</li>
<li><code>PlatformApiEnabled = true</code> and <code>PlatformApiConfig</code> populated (integration services plus the Delta Lake connection).</li></ul></li>
<li><b>Python environment</b> (Deployment → Python Environment): create from a template such as 2023_11 → Apply Changes → Reset Env.</li>
<li><b>Integrations → Reprovision</b>, or "Provision New Workspace" on first use.</li>
<li>Load the model / config blocks the solution needs, then restart GraphCube with Save if required.</li>
</ul>`,
    tip: 'Group the answer into settings, environment, provisioning and model. A structured checklist answer scores well.'
  },
  't01-07': {
    s: 'Reprovision refreshes the backend Airflow variables and connection details for the Integrations workspace. Run it on first setup, after changing tenant or Data Lake settings, or when connections behave oddly.',
    a: `<p>The <b>Reprovision</b> button sits top right in the Integrations workspace. What it does:</p>
<ul>
<li>Syncs the tenant's integration configuration to the backend: Airflow variables and connections for each data store.</li>
<li>Shows "Provision New Workspace" if the workspace has never been provisioned.</li>
</ul>
<p>When to run it:</p>
<ul>
<li>When setting up a new tenant or environment.</li>
<li>After changing Data Lake, PlatformAPI or other tenant settings.</li>
<li>After a restore or migration, if pipelines fail with connection or credential errors that look environmental.</li>
</ul>
<p>It doesn't change your pipeline definitions. After it reports success, republish the affected pipelines if needed.</p>`,
    tip: 'Mention it as an early troubleshooting step for "everything fails with connection errors after a refresh".'
  },
  't01-08': {
    s: 'Two: "<tenant> GraphCube" for loading into and reading from the planning model, and "<tenant> o9DataLake", the cloud storage where files and Delta tables live. The Data Lake store needs no credentials; the platform authenticates it.',
    a: `<ul>
<li><b>&lt;tenant&gt; GraphCube</b>: the planning model. Its nodes are Dimension, Measure Group, Graph (inbound) or IBPL Query (outbound).</li>
<li><b>&lt;tenant&gt; o9DataLake</b>: cloud object storage (ADLS, S3 or GCS depending on hosting) for raw, stage and curated files and Delta tables. It uses implicit auth through Int3 core services.</li>
</ul>
<p>Important rule: <b>PySpark and Spark SQL transformers run only in Data Lake pipelines</b>, so heavy transformation always happens there.</p>
<p>You add your own stores for customer systems: SFTP, ADLS, S3, GCS, and database stores such as Snowflake where supported. Sensitive fields (passwords, SAS keys) are turned into protected parameters automatically when you save.</p>`,
    tip: 'Add the rule that Spark transformers need the Data Lake store. It\'s a classic follow-up.'
  },
  't01-09': {
    s: 'Config 2.0 is o9\'s Git-backed configuration framework for the tenant model and solutions (config blocks, the Designer workspace). Int3 requires it to be enabled, and the GraphCube model your pipelines load into comes from it.',
    a: `<ul>
<li>Config 2.0 manages the solution configuration (model, dimensions, measures, procedures) as <b>config blocks</b> in a Git-backed project. You work with it in the <b>Designer</b> workspace and can add published packages, for example common or solution blocks.</li>
<li>Int3 needs <code>EnableConfig2 = True</code>. With False, the tenant is on Config 1.0.</li>
<li>Integration work depends on it because the dimensions and measure groups you load must exist in the model. A new attribute or dimension, such as a new property on Item, is a model change in Config 2.0 <b>and</b> a mapping change in Int3 / EKG.</li>
<li>Int3 pipelines themselves are moved with Int3 packages or backups, not with config blocks.</li>
</ul>`,
    tip: 'Make the distinction clear: model changes go through Config 2.0, data flows through Int3.'
  },
  't01-10': {
    s: 'The Conda environment provides the Python interpreter and libraries that PySpark and Python transformers use. Shared frameworks such as the EKG validation and user-exit libraries are installed there, and the Spark settings point at its Python path.',
    a: `<ul>
<li>You set it up in <b>Deployment → Python Environment</b>: create from a template (for example 2023_11) or a custom one, then Apply Changes and Reset Env.</li>
<li>PySpark transformers use it through the Spark setting <code>spark.pyspark.python = /opt/conda/envs/&lt;env&gt;/bin/python</code>.</li>
<li>EKG projects install shared libraries into it: <b>diref_lib</b> (validation functions) and <b>ekg_user_exits_lib</b> (user exits). Generated code imports these.</li>
<li><b>Risk:</b> if different Spark param sets point to different environment paths, or a library version changes, the same code can behave differently or fail on import. Keep environments consistent across tenants.</li>
</ul>`,
    tip: 'Mention that library code is not inside Int3 packages. It lives in the environment, so you migrate it separately.'
  },

  // ───────── t02: Building Blocks ─────────
  't02-01': {
    s: 'A data store is a connection to one system. Int3 supports file and cloud stores (SFTP, ADLS, Amazon S3, GCS), the o9 Data Lake and GraphCube, and database stores such as Snowflake on newer releases.',
    a: `<p>A <b>Data Store</b> holds the connection details for one system: host, path, credentials and root directory. Every data node and pipeline belongs to exactly one store.</p>
<ul>
<li><b>File / cloud:</b> SFTP, Azure ADLS, Amazon S3, Google GCS.</li>
<li><b>o9 Data Lake:</b> the tenant's own storage. Spark runs here.</li>
<li><b>GraphCube:</b> the planning model.</li>
<li><b>Database:</b> Snowflake on newer releases (general knowledge, verify on your tenant).</li>
</ul>
<p>Good to know:</p>
<ul>
<li>Sensitive fields become protected parameters when you save the store.</li>
<li>Each store gets a backend Airflow connection ID.</li>
<li>A store can be marked <b>IsShared</b> so other tenants can see it in the Multi-Tenant View.</li>
<li>Stores have a File Browser for browsing files.</li>
</ul>`,
    tip: 'Compare it to an SSIS connection manager in one phrase, then move on.'
  },
  't02-02': {
    s: 'A data node is a dataset inside a store: a set of files in a folder, a GraphCube entity or IBPL query, or a database table. The main types are flat file, GraphCube (live server entity) and database nodes.',
    a: `<ul>
<li><b>Flat file node:</b> directory, file name or pattern (for example <code>part*.parquet</code>), type (CSV, Parquet...), exclude header, delimiter, optional files, number of files.</li>
<li><b>GraphCube node:</b> type Dimension, Measure Group or Graph (to load), or IBPL Query (to read). Also Use Transition, mode, and polling interval.</li>
<li><b>SFTP node:</b> a file or a set of files in one directory that together represent a table.</li>
<li><b>Database node:</b> a table or query (for example Snowflake).</li>
</ul>
<p>Nodes are joined by transformers inside a pipeline, and by connectors across pipelines. You can create a node straight from a file in the File Browser, which fills in the path and type for you.</p>`,
    tip: 'Mention creating a node from the File Browser. It\'s a practical detail that shows hands-on use.'
  },
  't02-03': {
    s: 'A pipeline is a set of data nodes joined by transformers. It belongs to one data store because each store has its own engine and allowed operations, for example Spark in the Data Lake and IBPL in GraphCube.',
    a: `<p>A <b>pipeline</b> is the unit you publish, execute, schedule and monitor. It contains nodes and transformers that all belong to <b>one data store</b>.</p>
<p>Why one store:</p>
<ul>
<li>The store type decides which transformers are allowed. PySpark and Spark SQL only run in Data Lake pipelines. ExecuteQuery (IBPL) and Upload work against GraphCube.</li>
<li>To move data <b>between</b> stores you join pipelines with <b>data connectors</b> inside a pipeline group.</li>
</ul>
<p>So an SFTP → Data Lake → GraphCube flow is <b>three pipelines</b> (one per store) and <b>two connectors</b>.</p>
<p>A pipeline also has triggers, parameters, notifications, skip settings and attributes in its Settings.</p>`,
    tip: 'Use the "3 stores = 3 pipelines + 2 connectors" example. It answers the follow-up before it\'s asked.'
  },
  't02-04': {
    s: 'A pipeline group is a container that links several pipelines from different stores into one end-to-end flow, using data connectors. It\'s roughly an SSIS package.',
    a: `<ul>
<li>It holds pipelines from different stores and the <b>data connectors</b> between them.</li>
<li>You draw connectors in Connection Mode inside the group.</li>
<li>One pipeline in the group acts as the <b>orchestrator</b>. Publishing and executing it runs the connected flow.</li>
<li>Groups are also the unit you choose when packaging, with a Create, Replace or Upsert action per group on import.</li>
<li>Large projects use groups to organise by layer or process, for example a group for IN pipelines, one for ODM, one for LSU, one for polling and one for post-load procedures.</li>
</ul>`,
    tip: 'Mention that packaging import actions are decided per pipeline group.'
  },
  't02-05': {
    s: 'With Pull, the receiving pipeline does the work: for example, the Data Lake pipeline pulls a file from SFTP. With Push, the sending pipeline does the work: for example, the Data Lake pipeline pushes curated data into GraphCube.',
    a: `<table>
<tr><th></th><th>Pull</th><th>Push</th></tr>
<tr><td>Who does the work</td><td>Target (downstream) pipeline</td><td>Source (upstream) pipeline</td></tr>
<tr><td>Orchestrator</td><td>Target pipeline</td><td>Source pipeline</td></tr>
<tr><td>Typical use</td><td>SFTP or ADLS → Data Lake</td><td>Data Lake → GraphCube, or GraphCube → Data Lake</td></tr>
<tr><td>Operator in logs</td><td>DataTransfer</td><td>UploadDsv / DownloadDsv</td></tr>
</table>
<p>Example: <code>SFTP raw --PULL--&gt; Data Lake curate --PUSH--&gt; GraphCube</code>. The Data Lake pipeline is the orchestrator of both connectors, so you publish and execute only that pipeline.</p>
<p>For a GraphCube download with Push, the GraphCube pipeline is the orchestrator. With Pull, the Data Lake pipeline would be.</p>`,
    tip: 'Tie the answer to "which pipeline is the orchestrator". That\'s what the interviewer is really testing.'
  },
  't02-06': {
    s: 'The orchestrator is the pipeline that drives a connected flow. You publish and execute it, and it publishes and runs the pipelines connected to it. Parameters and alert notifications should be attached to it.',
    a: `<ul>
<li>It's determined by the connectors: the target for Pull, the source for Push.</li>
<li><b>Publishing the orchestrator</b> also publishes the pipelines directly connected to it, and creates one DAG for the flow.</li>
<li><b>Parameters</b> attached to the orchestrator are available to its connected pipelines.</li>
<li><b>Notifications</b> such as failure emails belong on the orchestrator, so the whole flow is covered.</li>
</ul>
<p>Common mistakes: executing a non-orchestrator pipeline and wondering why upstream data didn't arrive, or attaching parameters to the wrong pipeline.</p>`,
    tip: 'Give the "publish the wrong pipeline" mistake as an example. It shows practical experience.'
  },
  't02-07': {
    s: 'Only that pipeline\'s own nodes and transformers get published. The connected pipelines and the end-to-end flow aren\'t refreshed, so a later run may use stale definitions.',
    a: `<ul>
<li>Publishing an orchestrator publishes the pipelines directly connected to it.</li>
<li>Publishing a <b>non-orchestrator</b> publishes only that pipeline's nodes. The flow DAG owned by the orchestrator may still use the older definition.</li>
</ul>
<p>Rule of thumb: after any change, <b>publish the orchestrator</b>. Use the workspace-level Publish to republish everything after big changes or migrations. Check the publish arrow (green = published) and the Publish logs in Monitor Logs.</p>`,
    tip: 'Say "edit, then publish the orchestrator, then execute". Forgetting to republish is the number one beginner bug.'
  },
  't02-08': {
    s: 'Name, directory, files (name or wildcard), type (CSV or Parquet), exclude header, delimiter, optional files and number of files. Optional files and number of files only matter when the node is a source.',
    a: `<ul>
<li><b>Directory</b> and <b>Files</b> are appended to the store's root path. Files can be a pattern such as <code>part*.parquet</code>, or left blank to mean all files.</li>
<li><b>Type:</b> CSV, Parquet and others. <b>Delimiter</b> defaults to a comma if blank. <b>Exclude Header</b> applies to CSV.</li>
<li><b>Optional File(s)</b> and <b>Number of Files</b> apply only to source nodes. They control whether a missing file fails the run and how many files are expected.</li>
</ul>
<p>Paths can use parameters, for example <code>Weekly/{{batch.batch_id}}/</code>, to create a folder per run.</p>`,
    tip: 'Mention that the source-only options decide whether a missing file fails the batch. It\'s a common design question.'
  },
  't02-09': {
    s: 'For inbound you set the node type to Dimension, Measure Group or Graph and point it at the model entity. For outbound you use the IBPL Query type and write the select query that extracts the data.',
    a: `<ul>
<li><b>Inbound (load):</b> type <b>Dimension</b>, <b>Measure Group</b> or <b>Graph</b>. Choose the entity, for example a dimension or measure group, and decide on Use Transition. Load-ready files must use the model's column names, such as <code>[Item].[Item]</code>.</li>
<li><b>Outbound (download):</b> type <b>IBPL Query</b>. Write a select over dimensions and measures. Combined with a Push to the Data Lake, this gives a file or Delta input for reports, comparisons or outbound feeds.</li>
<li><b>Mode</b> applies only when the node is a source. A polling interval is available.</li>
</ul>`,
    tip: 'Mention that downloads (LSD) are often used to compare against the next load for net-change logic.'
  },
  't02-10': {
    s: 'Create the stores and nodes, create one group with three pipelines (SFTP, Data Lake, GraphCube), add the transformers, connect SFTP to the Data Lake with Pull and the Data Lake to GraphCube with Push, then publish and execute the Data Lake orchestrator and check the logs and data.',
    a: `<ol>
<li><b>Stores:</b> an SFTP store (host, port, credentials). The Data Lake and GraphCube stores already exist.</li>
<li><b>Nodes:</b> SFTP raw file node, Data Lake input node, curated output node, and a GraphCube Dimension or Measure Group node.</li>
<li><b>Group</b> with three pipelines. In the Data Lake pipeline, add a PySpark transformer from input to curated (cleanse, map, aggregate).</li>
<li><b>Connection Mode:</b> SFTP raw → Data Lake input as <b>Pull</b>, curated → GraphCube as <b>Push</b>.</li>
<li>The Data Lake pipeline is the orchestrator. Attach parameters and failure emails to it.</li>
<li><b>Publish</b> it, then <b>Execute</b> it, and check <b>Monitor Logs</b>: DataTransfer → PySpark → UploadDsv.</li>
<li><b>Verify:</b> File Browser preview of the curated output, plus the dimension or measure group report in GraphCube.</li>
</ol>`,
    tip: 'Finish with verification. Many candidates stop at "execute".'
  },
  't02-11': {
    s: 'General (name, store, shared flag, batch settings), Scheduling Options (trigger), Parameters, Notification Settings, Task Merge Optimization, Skip Settings and Pipeline Attributes.',
    a: `<table>
<tr><th>Tab</th><th>What it holds</th></tr>
<tr><td>GENERAL</td><td>Name, display name, description, IsShared, batch type, data store instance, inherit upstream batch, public pipeline</td></tr>
<tr><td>SCHEDULING OPTIONS</td><td>Manual, timer (cron, UTC) or event trigger, with the upstream pipelines and dependency type</td></tr>
<tr><td>PARAMETERS</td><td>Attached param sets and their aliases</td></tr>
<tr><td>NOTIFICATION SETTINGS</td><td>Alert emails on failure or success</td></tr>
<tr><td>MERGETRANSFORMERTASKS</td><td>Task Merge Optimization (run several transformers as one task)</td></tr>
<tr><td>SKIP SETTINGS</td><td>Skip Pipeline</td></tr>
<tr><td>PIPELINE ATTRIBUTES</td><td>Extra attributes, for example the Spark settings or pool</td></tr>
</table>`,
    tip: 'You don\'t need every field. Know where triggers, parameters and notifications live.'
  },
  't02-12': {
    s: 'Publish, Execute, Rerun, Monitor Logs, Copy, Settings, Move to Unassociated and Skip Pipeline.',
    a: `<ul>
<li><b>Publish:</b> generate or refresh the DAG after a change.</li>
<li><b>Execute:</b> start a new run.</li>
<li><b>Rerun:</b> rerun the latest run from the failed step, with the same parameter values.</li>
<li><b>Monitor Logs:</b> runs and task logs for this pipeline.</li>
<li><b>Copy:</b> duplicate the pipeline, for a safe experiment or as a template.</li>
<li><b>Settings:</b> triggers, parameters, notifications, skip and attributes.</li>
<li><b>Move to Unassociated:</b> take it out of its group, a step before retiring it.</li>
<li><b>Skip Pipeline:</b> keep it in place but have the flow pass over it. This is the safe way to disable it.</li>
</ul>`,
    tip: 'Point out that copies left in production with active triggers are a risk. Clean them up or skip them.'
  },
  't02-13': {
    s: 'Fact (measure group) rows reference dimension members. If the members don\'t exist yet, those rows are rejected or lost, so you load and refresh dimensions first, then facts.',
    a: `<ul>
<li>Every measure group row is keyed by members of several dimensions (Item × Location × Time × Version...). GraphCube can only store a value at an intersection whose members exist.</li>
<li>A new item that arrives in the forecast file before the item master has been loaded makes the fact rows fail or drop.</li>
<li>So batches order things as: <b>time and master dimensions → derived or association dimensions → measure groups → post-load procedures</b>.</li>
<li>In EKG this shows up as many LSU dimension pipelines (adding the members each fact needs) running before the fact LSU pipelines, often controlled by Start/End gate pipelines.</li>
</ul>
<p>Also check attributes and hierarchy parents, for example that a parent exists for a child level.</p>`,
    tip: 'Mention that master data checks in ODM catch unknown members before the load, which is better than silent drops in GraphCube.'
  },
  't02-14': {
    s: 'Connection Mode is a toggle in the pipeline group canvas. You drag a node from one pipeline onto a node in another to create a connector, then click the line to set Pull or Push.',
    a: `<ol>
<li>Open the pipeline group and click <b>Enable Connection Mode</b> (top right).</li>
<li>Drag from the source node of one pipeline to the target node of another.</li>
<li>Click the connector line and choose <b>Pull</b> or <b>Push</b>.</li>
<li>Exit Connection Mode, then publish the orchestrator.</li>
</ol>
<p>Connection Mode is also how you <b>inspect</b> an existing flow: click each line to see its direction and work out which pipeline is the orchestrator.</p>`,
    tip: 'Say you use Connection Mode to understand someone else\'s flow. It shows a debugging mindset.'
  },

  // ───────── t03: Transformers & Operators ─────────
  't03-01': {
    s: 'PySpark, Spark SQL, Python, ExecuteQuery (IBPL), ExecuteAPI, Conditional, Email/alert, UploadData, Archival, FullTenantBackup, and SetTenantActive / SetTenantInactive, plus data transfer through connectors.',
    a: `<table>
<tr><th>Transformer</th><th>Purpose</th></tr>
<tr><td>PySpark / Spark SQL</td><td>Heavy data transformation (Data Lake only)</td></tr>
<tr><td>Python</td><td>Light logic: control flow, building parameters, calling helpers</td></tr>
<tr><td>ExecuteQuery</td><td>Run IBPL (procedures, plugins, updates) in GraphCube</td></tr>
<tr><td>ExecuteAPI</td><td>Call REST APIs, including the Int3 execute-pipeline API</td></tr>
<tr><td>Conditional</td><td>Branch based on an upstream result</td></tr>
<tr><td>Email</td><td>Notifications</td></tr>
<tr><td>UploadData</td><td>Load into GraphCube</td></tr>
<tr><td>Archival</td><td>Move or archive files</td></tr>
<tr><td>FullTenantBackup</td><td>Back up the tenant</td></tr>
<tr><td>SetTenantActive / Inactive</td><td>Lock the tenant for users during a batch, then unlock it</td></tr>
</table>
<p>In a real manufacturing aftermarket project, the biggest groups were PySpark (validation and transforms), Python (control flow), ExecuteQuery (post-load procedures) and Conditional.</p>`,
    tip: 'Group them as data, control, GraphCube and admin transformers. It\'s easier to remember and to explain.'
  },
  't03-02': {
    s: 'Use PySpark for complex or programmatic transforms, Spark SQL for set-based logic that reads naturally as SQL, and Python only for light control logic such as building parameters or deciding what to run, never for heavy data work.',
    a: `<ul>
<li><b>PySpark:</b> multi-step logic, reusable functions, validations, dynamic columns, calling shared libraries (as EKG does), writing Delta tables.</li>
<li><b>Spark SQL:</b> joins, aggregations and mappings that are easier to read and review as SQL. Good for straightforward curate steps.</li>
<li><b>Python transformer:</b> runs without Spark parallelism. Use it for orchestration tasks: computing dates, building query lists, updating runtime parameters, deciding between branches.</li>
</ul>
<p>Rule: anything that scales with data volume belongs in Spark. A Python transformer that loops over millions of rows becomes a bottleneck.</p>`,
    tip: 'Give one example of each from a real flow, for example "Python built the list of queries, PySpark pulled and validated them".'
  },
  't03-03': {
    s: 'ExecuteQuery runs an IBPL statement against GraphCube, typically a procedure or plugin call, an update, or a null-out. Batches use it for post-load calculations, time rollover and clean-up steps.',
    a: `<ul>
<li>It lives in a GraphCube pipeline and has no data inputs or outputs, but it can be chained in order with other transformers.</li>
<li>Typical uses:
<ul><li><b>Post-load procedures and plugins:</b> BOM explosion, consensus forecast, inventory and risk, exceptions, KPI and dashboard refresh.</li>
<li><b>Prepare steps:</b> null out old data, copy the last cycle, master or time rollover.</li>
<li><b>Variance or derived measure</b> calculations, as in the case study.</li></ul></li>
<li>The query text can use parameters, for example a version name or a dealer set, so one transformer can serve many runs.</li>
</ul>`,
    tip: 'Say that procedure logic lives in GraphCube, so Int3 only orchestrates it. That separation matters when you debug.'
  },
  't03-04': {
    s: 'Use an ExecuteAPI transformer. To start another pipeline, call the platform\'s integration execute API with the tenant ID and pipeline name. Event triggers are the declarative alternative.',
    a: `<ul>
<li><b>ExecuteAPI</b> settings: method (GET or POST), endpoint URL, request body, authentication, sync or async, timeout and polling, and a response variable.</li>
<li>Starting a pipeline by API: POST to the tenant's integration "execute" endpoint with a body like <code>{"TenantId": {{o9.tenantid}}, "PipelineName": "My_Pipeline"}</code>. A "rerun latest run" endpoint also exists.</li>
<li>When to use it rather than an event trigger:
<ul><li>dynamic or conditional starts, for example polling loops that decide to trigger, wait or abort;</li>
<li>starting pipelines in other groups without wiring events;</li>
<li>automatic retries of a known flaky step.</li></ul></li>
</ul>
<p>Event triggers are easier to see in the UI. API calls are more flexible but harder to trace, so document them.</p>`,
    tip: 'Mention the trade-off: event triggers are visible, API calls are flexible.'
  },
  't03-05': {
    s: 'A Conditional transformer evaluates a condition, often on an upstream result or parameter, and lets only the matching downstream branch run. It\'s used for things like "run the monthly process only on the first day" or "skip if there\'s no new data".',
    a: `<ul>
<li>Downstream transformers can be tied to a conditional outcome (true or false). Branches that don't match are skipped, not failed.</li>
<li>Typical uses:
<ul><li>Run the monthly or first-day-of-month process only when a flag is set.</li>
<li>End the batch early when the signal check finds no new data.</li>
<li>Choose a full or net-change path.</li>
<li>Skip post-load procedures when nothing changed.</li></ul></li>
<li>Combine it with runtime parameters that earlier steps update, for example a status flag written by a Python transformer.</li>
</ul>`,
    tip: 'Mention that skipped is a state you\'ll see in Monitor Logs. Don\'t mistake it for a failure.'
  },
  't03-06': {
    s: 'Two ways: Email transformers inside the flow for start, end or summary mails, and pipeline Notification Settings for automatic failure or success alerts. Recipients and text are usually parameterised.',
    a: `<ul>
<li><b>Email transformer:</b> an explicit step, for example "batch started" or "batch completed" with a summary, or a mail sent only on certain branches.</li>
<li><b>Notification Settings / Trigger Alert Email:</b> automatic emails when the pipeline fails or succeeds. Configure them on the <b>orchestrator</b>.</li>
<li>Recipients, subjects and bodies often come from parameters, for example a mail list in a param set or workspace parameters, so environments can differ.</li>
<li>Large batches often use dedicated "failure mail" pipelines triggered by the failure of any of many pipelines, through an event trigger with "Any" dependency.</li>
</ul>`,
    tip: 'Mention the "Any" failure trigger pattern for batches with hundreds of pipelines.'
  },
  't03-07': {
    s: 'SetTenantInactive locks the tenant so users can\'t change data during the batch. SetTenantActive unlocks it. FullTenantBackup takes a full tenant backup, usually after the load, so the result can be restored.',
    a: `<ul>
<li><b>SetTenantInactive</b> at the start of a heavy batch, so planners aren't editing while data and plans change.</li>
<li><b>FullTenantBackup</b>, usually after loading and calculating, sometimes before too.</li>
<li><b>SetTenantActive</b> at the end.</li>
</ul>
<p>Known gotchas:</p>
<ul>
<li>Add a <b>30-60 second delay</b> between SetTenantInactive and FullTenantBackup, or the backup can fail with 403 / partially completed.</li>
<li>The integration user needs the <b>UserManagementAdmin</b> role, or the user-config part of the backup fails.</li>
<li>If a batch fails midway, the tenant <b>stays inactive</b>. Your runbook must reactivate it.</li>
</ul>`,
    tip: 'The "tenant stays inactive after a failure" point is a strong operational insight. Use it.'
  },
  't03-08': {
    s: 'The Archival transformer moves files from working folders to an archive location, usually a folder per batch, so the next run starts clean and you keep a history for audits and debugging.',
    a: `<ul>
<li>Typical setup: source folders (raw, IN, LSU, LSD, bad records) → <code>Archive/&lt;batch type&gt;/&lt;batch_id&gt;/</code>, with the path built from parameters.</li>
<li>It runs near the end of the batch, after a successful load.</li>
<li>Benefits:
<ul><li>prevents old files being picked up again;</li>
<li>gives you an exact copy of each run's inputs and outputs to debug;</li>
<li>gives you an audit trail.</li></ul></li>
<li>If a batch fails before archiving, files stay in the working folders. Clean them up or finish the batch before the next run.</li>
<li>Add a retention policy so the archive doesn't grow forever (general knowledge, verify on your tenant).</li>
</ul>`,
    tip: 'Mention that you\'d look in the archive folder for a past batch\'s exact data. It shows you\'ve debugged real runs.'
  },
  't03-09': {
    s: 'Each transformer maps to an Airflow operator: DagInit and Teardown around every run, DataTransfer for copying files, PySparkTransform and SparkSQLTransform for Spark, UploadDsv and DownloadDsv for GraphCube, plus ExecuteQuery, ExecuteApi, Python, Conditional, AlertNotificationEmail, the backup and tenant operators, and Archival.',
    a: `<table>
<tr><th>Operator</th><th>Does</th></tr>
<tr><td>o9DagInit / o9Teardown</td><td>Set up and clean up for every run</td></tr>
<tr><td>O9DataTransferOperator</td><td>Copy files between stores (rclone)</td></tr>
<tr><td>O9PySparkTransformOperator</td><td>Submit PySpark to the Spark cluster through Livy</td></tr>
<tr><td>O9SparkSQLTransformOperator</td><td>Spark SQL</td></tr>
<tr><td>O9UploadDsvOperator / O9DownloadDsvOperator</td><td>Load into, or read from, GraphCube</td></tr>
<tr><td>O9ExecuteQueryOperator</td><td>IBPL</td></tr>
<tr><td>O9ExecuteApiOperator</td><td>REST calls</td></tr>
<tr><td>O9PythonTransformerOperator / O9ConditionalTransformerOperator</td><td>Python logic and branching</td></tr>
<tr><td>Alert email, FullTenantBackup, SetTenantActive / Inactive, Archival</td><td>Admin steps</td></tr>
</table>
<p>Knowing the operator names helps you read Monitor Logs quickly and pinpoint the failing step.</p>`,
    tip: 'You don\'t need exact spellings. Knowing "DataTransfer → PySpark → UploadDsv" is enough to show you read logs.'
  },
  't03-10': {
    s: 'Append adds new files or rows on every run, so re-runs create duplicates. Overwrite replaces the output each run, which is safe to rerun but loses history. For working outputs you usually want overwrite.',
    a: `<ul>
<li><b>Append</b> fits only logs and history tables, for example error tables, batch statistics and audit history. On working data, a rerun doubles the rows.</li>
<li><b>Overwrite</b> is the default for working layers (IN and ODM tables, LSU files). Each run fully refreshes them, so reruns are idempotent.</li>
<li><b>Merge / delete-insert by key</b> is the incremental option, for example replacing only the dealers or partitions that changed. You need it for frequent partial loads.</li>
</ul>
<p>Watch out: in the tutorial the PySpark output mode can be left at Append by mistake, and files then pile up on every execution.</p>`,
    tip: 'Use the word "idempotent". It\'s exactly what interviewers want to hear about reruns.'
  },
  't03-11': {
    s: 'Task Merge Optimization runs several consecutive transformers as one Airflow task instead of one task each, which cuts scheduling and start-up overhead for chains of small steps.',
    a: `<ul>
<li>You set it in the pipeline Settings under <b>MERGETRANSFORMERTASKS</b>.</li>
<li>By default each transformer is a separate Airflow task, with its own start-up, logging and state. For long chains of small steps, that overhead adds up.</li>
<li>Merging reduces the number of tasks and the latency between them.</li>
<li>Trade-off: you get coarser control. A failure or rerun covers the merged unit, and per-step logs are grouped together (general knowledge, verify on your tenant).</li>
</ul>
<p>Use it for lightweight chains, not for long Spark jobs, where the start-up cost is small relative to the run time.</p>`,
    tip: 'Mention the trade-off, not just the benefit. That\'s what makes it sound senior.'
  },
  't03-12': {
    s: 'Skip Transformer and Skip Pipeline leave the object in place while the flow passes over it. It\'s the safe way to switch a step off temporarily without deleting it or breaking the triggers that depend on it.',
    a: `<ul>
<li><b>Skip Pipeline</b> (Settings → Skip Settings) and <b>Skip Transformer</b> (on the transformer).</li>
<li>The skipped step shows as <i>skipped</i> and downstream processing continues.</li>
<li>Uses:
<ul><li>temporarily switching off a failing or unneeded step;</li>
<li>parking test or copy pipelines;</li>
<li>switching off a feature for one environment.</li></ul></li>
<li>It's better than deleting because event triggers and API calls that reference the pipeline keep working, and you can turn it back on easily.</li>
</ul>
<p>Document why something is skipped. Skipped steps nobody remembers are a classic source of "missing data" incidents.</p>`,
    tip: 'Compare it to disabling a task in SSIS. Interviewers coming from that background relate to it.'
  },

  // ───────── t04: Runtime ─────────
  't04-01': {
    s: 'Publish turns the pipeline definition into an Airflow DAG in the backend, with its parameters mapped. Execute triggers a DAG run: Airflow runs each transformer as a task, sending Spark work to the Kubernetes Spark cluster and file moves through the transfer service.',
    a: `<ol>
<li><b>Publish:</b> Int3 validates the pipeline and generates the <b>Airflow DAG</b> for the orchestrator and its connected pipelines. Parameters are mapped into it (you can see the paramset map in task logs).</li>
<li><b>Execute / trigger:</b> Airflow creates a DAG run.</li>
<li>Each transformer becomes a <b>task</b> with an operator: DagInit, then the steps, then Teardown.</li>
<li>Spark steps are submitted through <b>Livy</b> to the <b>Spark-on-Kubernetes</b> cluster. File moves use the transfer service. GraphCube steps call the Live Server.</li>
<li>States and logs appear in <b>Monitor Logs</b>.</li>
</ol>
<p>If you edit without republishing, the old DAG runs.</p>`,
    tip: 'End with "edit without republishing means the old DAG runs". It shows real experience.'
  },
  't04-02': {
    s: 'Your PySpark code is wrapped in platform-generated code and submitted through Livy as a Spark application on a Kubernetes cluster. Inputs arrive as DataFrames named input_001 and so on, and you assign output_001 and so on for the outputs.',
    a: `<ul>
<li>Int3 puts your code inside a generated script that reads the input nodes into DataFrames and writes the outputs. You can see the full generated script in the File Manager <code>user_def</code> folder.</li>
<li>The application runs on the K8s Spark cluster. Its name looks like <code>int3-&lt;tenantid&gt;-&lt;transformer&gt;</code>.</li>
<li>The size comes from Spark param sets: driver and executor memory and cores, dynamic allocation, node selector, and the Python environment path.</li>
<li>A <code>spark</code> session and <code>logger</code> are available. Parameters are substituted into the code text with <code>{{alias.param}}</code> before it runs.</li>
</ul>
<p>Because your code is embedded, <b>indentation errors</b> and bad imports are common causes of failure.</p>`,
    tip: 'Mention the user_def folder. Few candidates know where the full generated script is.'
  },
  't04-03': {
    s: 'Deferred means the Spark job (or the polling transfer) is running or waiting outside Airflow. Airflow\'s triggerer has released the worker slot and is watching for completion, so it isn\'t stuck in a queue.',
    a: `<ul>
<li>Int3 uses Airflow's <b>deferrable operators / Triggerer</b>. After submitting the Spark job to Kubernetes, the task gives up its worker slot and waits asynchronously.</li>
<li>So <b>deferred</b> means "running on the cluster, no Airflow slot used". That's normal for long Spark steps.</li>
<li>File transfers waiting for a missing source file also show deferred while they retry (every 10 seconds for up to an hour by default).</li>
<li>To check what's really happening, use <b>Debugging → Cluster Job Details</b>. Look for the job name and its state (running, starting, failed) and open the driver pod logs.</li>
</ul>`,
    tip: 'Clarify "deferred is not queued". It\'s a common misunderstanding and a good differentiator.'
  },
  't04-04': {
    s: 'Open the task log of the PySpark operator in Monitor Logs and find the app name (or the "submitted to Livy" line). Then go to Debugging → Cluster Job Details, search for that app, expand it and open the driver pod logs.',
    a: `<ol>
<li>Monitor Logs → the run → expand → <b>Task Logs</b> of the PySpark operator. Search for <code>Traceback</code> first.</li>
<li>If it's unclear, find the <b>app name</b> (<code>int3-&lt;tenantid&gt;-&lt;transformer&gt;</code>) or "submitted to Livy".</li>
<li><b>Debugging → Cluster Job Details</b> → search for the app → expand → <b>Driver POD → View Logs</b>.</li>
<li>If the app isn't listed at all, it's probably a syntax error or bad Spark parameters (submission failed). Otherwise raise a support ticket.</li>
</ol>
<p>The <b>Spark Logs</b> button in Monitor Logs also shows driver and executor details.</p>`,
    tip: 'Say "search for Traceback". Simple and practical.'
  },
  't04-05': {
    s: 'Usually the cluster doesn\'t have enough resources for the driver or executors. Check the driver pod events in Cluster Job Details, check the requested sizes and the node selector in the Spark param set, reduce the size if you can, and otherwise raise a ticket to add Spark nodes.',
    a: `<ul>
<li>Check <b>Cluster Job Details</b>: is the driver pod pending? Look at its events (for example insufficient CPU or memory, no matching node).</li>
<li>Check the <b>Spark param set</b> the pipeline uses: driver and executor memory and cores, executor instances, and min/max for dynamic allocation. Over-sized requests never get scheduled.</li>
<li>Check the <b>node selector</b> (org or app group). A wrong label means no node matches.</li>
<li>Check concurrency. Many parallel jobs (for example iterator runs) compete for the same nodes. Use Transformer Pools or stagger them.</li>
<li>If the cluster really is full, raise an <b>o9 support ticket</b> to add Spark capacity.</li>
</ul>`,
    tip: 'Mention that tenant users can\'t see the Kubernetes capacity. Knowing when to escalate is part of the answer.'
  },
  't04-06': {
    s: 'Attach a larger Spark param set to that pipeline, for example a Large or XLarge set with more driver and executor memory and more executors. Also tune the code: partitions, broadcast joins, and avoiding collect().',
    a: `<ul>
<li>Projects usually define size tiers as runtime param sets, for example XSmall, Small, Medium, Large and XLarge, with driver memory and cores, executor memory and cores, executor instances, and dynamic allocation min/max.</li>
<li>Attach the right tier to the heavy pipeline (Settings → Parameters). The default set covers everything else.</li>
<li>Keep the <b>Python environment path</b> consistent across tiers, or a big job can fail on imports.</li>
<li>Tune the code before adding memory: filter early, avoid wide shuffles, broadcast small lookups, repartition sensibly, cache only what you reuse, never <code>collect()</code> big DataFrames.</li>
</ul>
<p>Sizing up costs shared cluster capacity, so right-size it.</p>`,
    tip: 'Say "tune the code first, then size up". It shows you care about shared resources.'
  },
  't04-07': {
    s: 'Transformer Pools control how many transformer tasks of a given kind can run at the same time. They protect the cluster and the target systems when many pipelines run in parallel.',
    a: `<ul>
<li>You manage them in Integrations (bottom left → <b>Transformer Pools</b>).</li>
<li>A pool has a number of slots. Tasks assigned to the pool wait if all slots are busy.</li>
<li>Uses:
<ul><li>limiting parallel Spark jobs so the cluster isn't overloaded;</li>
<li>limiting concurrent GraphCube uploads or API calls;</li>
<li>keeping an iterator pipeline that starts dozens of runs from swamping resources.</li></ul></li>
<li>It works like Airflow pools.</li>
</ul>`,
    tip: 'Link it to the "stuck in starting" problem: pools are one way to stop too many jobs competing.'
  },
  't04-08': {
    s: 'Normally no. o9 manages Airflow and tenant users don\'t get its UI. You see DAGs through Int3: each published pipeline is a DAG, each run in Monitor Logs is a DAG run, and each operator row is a task with its Airflow task log.',
    a: `<table>
<tr><th>Airflow</th><th>Where in Int3</th></tr>
<tr><td>DAG</td><td>Published pipeline (publish arrow, Publish logs)</td></tr>
<tr><td>DAG run</td><td>A run in Monitor Logs</td></tr>
<tr><td>Task / task log</td><td>Operator row / Task Logs</td></tr>
<tr><td>Clear / retry</td><td>Rerun</td></tr>
<tr><td>Mark failed</td><td>Kill Execution</td></tr>
<tr><td>Schedule</td><td>Settings → Scheduling Options, Scheduling Info</td></tr>
<tr><td>Pools</td><td>Transformer Pools</td></tr>
<tr><td>Connections / variables</td><td>Synced by Reprovision</td></tr>
</table>
<p>Direct Airflow UI access, if it's ever needed, is a request to o9 support (general knowledge, verify on your tenant).</p>`,
    tip: 'A mapping table like this shows you understand what sits underneath, not just the UI.'
  },
  't04-09': {
    s: 'Driver and executor memory and cores, executor instances or dynamic allocation min/max, memory overhead, adaptive query execution and skew-join settings, the broadcast threshold and timeout, network and heartbeat timeouts, and keeping executors after termination when debugging.',
    a: `<p>These go in the <b>Spark ParamSet Schema</b> and the runtime param set:</p>
<ul>
<li><b>Resources:</b> <code>spark.driver.memory/cores</code>, <code>spark.executor.memory/cores</code>, <code>spark.executor.instances</code>, memoryOverheadFactor.</li>
<li><b>Elasticity:</b> <code>spark.dynamicAllocation.enabled</code>, min and max executors, shuffle tracking.</li>
<li><b>Query optimisation:</b> AQE (<code>spark.sql.adaptive.enabled</code>, coalescePartitions, skewJoin), <code>autoBroadcastJoinThreshold</code> (-1 turns it off), broadcastTimeout.</li>
<li><b>Stability:</b> network timeout and heartbeat interval for long jobs.</li>
<li><b>Placement / environment:</b> Kubernetes node selector, <code>spark.pyspark.python</code>.</li>
<li><b>Debugging:</b> set executor deleteOnTermination to false so the pods stay and you can inspect them.</li>
</ul>`,
    tip: 'Pick two or three you have actually used and explain why. That beats listing all of them.'
  },
  't04-10': {
    s: 'It runs as a Spark driver and executors on the platform\'s Kubernetes Spark cluster. The full generated script, with your code embedded, is in the File Manager under the user_def folder.',
    a: `<ul>
<li>Execution: Airflow task → Livy → Spark application (driver pod plus executor pods) on the K8s cluster, using the Conda environment for Python.</li>
<li>The script: Int3 generates the wrapper code (reading inputs, substituting parameters, writing outputs) around your code. The whole file is stored in the Data Lake <b>user_def</b> folder, which you can see in the File Browser.</li>
<li>Why it matters:
<ul><li>line numbers in a traceback refer to the generated file;</li>
<li>indentation errors come from how your code sits inside the wrapper;</li>
<li>you can see exactly what values were substituted for the parameters.</li></ul></li>
</ul>`,
    tip: 'Say you open user_def when a traceback line number doesn\'t match your code. That\'s a real debugging habit.'
  }
});
