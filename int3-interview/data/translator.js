// o9 Integration 3.0 interview prep: one-page SSIS / SQL Server -> Int3 translator (shown at the top of topic t30).
// Cells are plain text; the renderer escapes them. Columns: SSIS/SQL term, Int3 term, where/how, note or trap.
// " (verify)" marks o9/Int3 claims not found in the source docs.
// Evidence: int3_kb/review/translator_table_sources.md (not part of the site).
window.INT3_TRANSLATOR = {
  intro: 'Read each row left to right: the SSIS or SQL Server idea you already know, its closest Int3 equivalent, where to find it, and the trap where the analogy breaks. Related answers: t17-01, t17-02, t17-09, t17-10.',
  groups: [
    {
      name: 'Architecture & deployment',
      rows: [
        ['SSIS project', 'Int3 workspace (one per tenant)', 'Integrations workspace: data stores, data nodes, pipeline groups, pipelines, param sets', 'Workspace Backup/Restore covers it all, but o9LocalValueUserDefined values are not included'],
        ['Package (.dtsx)', 'Pipeline Group', 'Joins several pipelines into one flow, e.g. SFTP -> Data Lake -> GraphCube = 3 pipelines', 'A group is a design container; you still publish and run an orchestrator pipeline'],
        ['Data Flow Task (as a unit of work)', 'Pipeline (container) + PySpark / Spark SQL transformer (logic)', 'A pipeline holds data nodes and transformers inside ONE data store', 'Crossing to another store needs a data connector to a second pipeline'],
        ['Parent package / Execute Package Task', 'Orchestrator pipeline', 'The pipeline you publish and execute; it publishes its directly connected pipelines', 'Running a non-orchestrator runs only its own nodes'],
        ['SSISDB catalog', 'Int3 backend: generated Airflow DAGs + Int3 database', 'Publish writes an Airflow DAG; schedules and runs are stored by Int3', 'Nothing to query with T-SQL; use Monitor Logs and the Int3 REST APIs'],
        ['Deploy .ispac to SSISDB', 'Publish', 'Pipeline menu -> Publish, or the workspace Publish button', 'Edits do nothing until you publish again and the DAG is regenerated'],
        ['Promote .ispac Dev -> Prod', 'Packages (Public or Organization)', 'Packages view -> Create; on import choose Create, Replace or Upsert per pipeline group', 'After import, Resolve unresolved entities (passwords, keys); Where Used helps'],
        ['SSIS runtime on one SQL Server', 'Airflow + Kubernetes Spark cluster', 'Airflow runs operators; Spark jobs are submitted to K8s through Livy', 'Distributed: data lives in files across nodes, not in one server memory']
      ]
    },
    {
      name: 'Connections & data',
      rows: [
        ['Connection manager', 'Data Store', 'SFTP, Amazon S3, ADLS, GCS, GraphCube, o9DataLake', 'New tenants already have {tenant} GraphCube and {tenant} o9DataLake stores'],
        ['Password in a connection manager', 'Auto-generated sensitive parameter', 'SAS key or password fields turn into parameters when the store is saved', 'Not portable: re-enter them on each tenant after import'],
        ['OLE DB Source', 'Source data node', 'GraphCube node (Dimension, Measure Group, Graph) or data lake node', 'A node describes files or a model object, not a SQL command'],
        ['Flat File Source', 'FlatFileDataNode', 'Directory, Files, Type (Csv/Parquet), Exclude Header, Delimiter', 'Blank delimiter means comma; Optional File(s) and Number of Files only matter for sources'],
        ['OLE DB Destination into the model', 'GraphCube target node + Upload DSV', 'Push connector from a data lake node to a GraphCube node', 'Data reaches GraphCube as CSV files, not row-by-row inserts'],
        ['FTP Task before the data flow', 'Data connector with Pull', 'Drag the source node onto the data lake node; O9DataTransferOperator (rclone) copies', 'Missing file: polls every 10 s up to 3600 s, task shows deferred, then fails'],
        ['Export a table to file', 'GraphCube download (Push from GraphCube)', 'GraphCube node -> data lake node; O9DownloadDsvOperator; IBPL Query node for outbound', 'Here the GraphCube pipeline is the orchestrator'],
        ['Linked server / ODBC to another DB', 'Database data store or Spark connector', 'EKG Deployment lists a Snowflake datastore from the later release', 'Which databases are supported depends on the release (verify)']
      ]
    },
    {
      name: 'Control flow & scheduling',
      rows: [
        ['Control flow surface', 'Transformer edges + data connectors + event triggers', 'Order inside a pipeline = edges; across pipelines = connectors and triggers', 'No single canvas shows order across groups; read the schedules'],
        ['Precedence constraint: Success', 'Edge, or event condition Pipeline Execution Success', 'Downstream task or pipeline starts after upstream succeeds', 'A failed task also fails its dependent tasks'],
        ['Precedence constraint: Failure / Completion', 'Event condition: failure, start or end', 'Event trigger on the downstream pipeline, Execution Condition', 'Event Time Window defaults to 360 minutes'],
        ['Several constraints with AND / OR', 'Multi-upstream event trigger: All / Any', 'Downstream schedule lists the upstream pipelines', 'Tutorial: AND only. A real project backup also uses Any (failure mails). State both'],
        ['Constraint with an expression', 'Conditional transformer', 'Python returns True/False; downstream sets Run only if upstream condition is', 'Neighbours must be transformers, not data nodes; the other branch is skipped'],
        ['SQL Agent job + schedule', 'Scheduled trigger (cron)', 'Pipeline settings -> Scheduling Options: cron, start date, end date', 'Cron runs in UTC, not server local time'],
        ['Foreach Loop container', 'Iterator parameter', 'List param of dicts; pipeline Iterators = alias.List; {{list.key}} in nodes', 'Creates one pipeline/DAG per entry, not a sequential loop'],
        ['Sequence container / disable a task', 'Pipeline group, Skip Pipeline, precondition code', 'Skip Settings tab, or Python precondition (e.g. run only on Monday)', 'False precondition marks the task skipped; no container transaction']
      ]
    },
    {
      name: 'Data flow transformations',
      rows: [
        ['Data flow buffers', 'Spark DataFrames (partitions)', 'Transformations only build a plan; actions (write, count) run it', 'collect() or toPandas() pulls everything to the driver'],
        ['Derived Column', 'withColumn / selectExpr', 'PySpark code, or expressions in a Spark SQL SELECT', ''],
        ['Data Conversion', 'cast()', 'Cast in code; generated EKG code casts in its JOIN and WRITE blocks', 'A failed cast usually gives null, not a red error row'],
        ['Conditional Split', 'filter() into several outputs', 'One PySpark transformer can have output_001, output_002, ...', 'Not the Conditional transformer, which branches the whole pipeline'],
        ['Lookup (full cache)', 'Left join with broadcast()', 'Join to the master DataFrame; EKG master data check', 'Lookup returns the first match, a join returns all: make the key unique'],
        ['Merge Join', 'DataFrame join / SQL JOIN', 'join(other, keys, how) in PySpark or JOIN in Spark SQL', 'No sorted inputs needed'],
        ['Union All', 'unionByName / UNION ALL', 'Several inputs (input_001, input_002) combined in one transformer', 'union() matches columns by position; prefer unionByName'],
        ['Sort (remove duplicates)', 'dropDuplicates / orderBy', 'EKG duplicate-handling validation', 'Row order in written files is not guaranteed'],
        ['Aggregate', 'groupBy().agg() / GROUP BY', 'Case study: sales day -> week using the Time dimension', 'GraphCube also aggregates up by each measure aggregation setting'],
        ['Row Count', 'count() / audit row', 'EKG AUDIT block writes counts to BatchDetailsNew', 'Every count() is a Spark action; reuse the result'],
        ['Error output (redirect rows)', 'is_valid flag + error table', 'Invalid rows stay with a reason, appended to IN_Error_Info / ODM_Error_Info', 'Case study also sends invalid rows to an SFTP Error folder'],
        ['Script Task / Script Component', 'Python transformer / PySpark code / EKG user exits', 'Python (Pandas) for light work; exits stagingQuery, joinQuery, preValidate, postValidate', 'Python transformer is not for heavy loads; mark edited generated code Is High Code']
      ]
    },
    {
      name: 'SQL Server objects & T-SQL',
      rows: [
        ['Database / schema', 'Delta Lake schema', 'Case study int3_schema_<TenantID>_<Solution>; EKG ekg_schema_<tenant>', 'CREATE TABLE without a schema lands in the default schema'],
        ['Table', 'Delta table', 'CREATE TABLE ... USING delta in Spark SQL; check it in Data Explorer', 'Parquet files plus a transaction log on cloud storage'],
        ['Temp table / CTE', 'DataFrame, temp view or CTE inside one transformer', 'Chain DataFrames in PySpark; WITH works in Spark SQL', 'Temp views vanish when the Spark job ends; persist to a Delta table between steps'],
        ['View', 'Spark SQL view or IBPL Query node', 'Views over Delta tables; outbound reads from GraphCube via IBPL Query', 'Persistent Spark views are not covered in the docs (verify)'],
        ['Stored procedure', 'IBPL procedure run by ExecuteQuery', 'ExecuteQuery runs IBPL: save, sync external, plugins, LS procedures', 'Planning procedures run in GraphCube, not in Spark'],
        ['TRUNCATE + INSERT (full reload)', 'Overwrite mode', 'Edit the mode on the PySpark output connection to Overwrite', 'Overwrite is not available for Spark SQL transformers'],
        ['INSERT append', 'Append mode (default)', 'First connection defaults to Append: a new file each run', 'Reruns pile up duplicate rows if you forget to switch'],
        ['MERGE / SCD Type 1 and 2', 'Delta MERGE INTO (Spark SQL or PySpark)', 'Set-based update + insert on a Delta table', 'MERGE is not shown in the source docs (verify)'],
        ['IDENTITY column', 'record_id / monotonically_increasing_id()', 'Generated EKG code adds record_id to every row', 'Spark ids are unique but not consecutive'],
        ['Transactions (BEGIN / COMMIT)', 'One atomic Delta write per table', 'Each write commits on its own', 'No multi-step rollback (verify); scope rules also commit with no rollback'],
        ['Indexes', 'Partitioning, file sizing, Spark tuning', 'Broadcast joins, AQE and memory via Spark ParamSet Schema / Runtime ParamSet', 'No B-tree indexes in Delta tables'],
        ['BULK INSERT / BCP', 'Data transfer + Upload DSV', 'rclone copies files; O9UploadDsvOperator loads CSV into GraphCube', 'Upload times out? raise Api_Request_Timeout_Seconds to 600']
      ]
    },
    {
      name: 'Parameters & configuration',
      rows: [
        ['Variables', 'Runtime ParamSet values', 'Referenced as {{Alias.Param}} in nodes, code and emails', ''],
        ['Project / package parameters', 'ParamSet Schema + Runtime ParamSet', 'Schema validates names, types, required; runtime param set holds values', 'Attach to the orchestrator with an alias; connected pipelines see it'],
        ['Environments (Dev / Prod values)', 'Param set values per tenant + o9LocalValueUserDefined', 'Set values on each tenant; local values use alias o9userlv', 'o9userlv values are not carried in packages or backups'],
        ['Expressions', '{{ }} substitution', 'e.g. directory LS_Download/{{list.path}}/ or {{o9.currentdate}}', 'Priority in logs: runtime_params -> runtime_conf -> dag_params'],
        ['System variables (StartTime, PackageName)', 'System params, alias o9', 'currentdate, pipelinename, tenantname, currenttimestamp, envname, tenantid', 'currentdate is YYYYMMDD'],
        ['Set a variable in a Script Task', 'RunTimeParamSet.updateparam()', 'Python step updates a param value', 'True = saved and visible in the same run; False = next task or next event pipeline'],
        ['Execute SQL result set -> variable', 'Response Variable', 'ExecuteQuery or ExecuteAPI stores the result, used as {{res}}', 'ExecuteQuery payload holds Result and QueryGuid'],
        ['Sensitive parameters / package configs', 'Sensitive, non-portable params', 'S3 keys, ADLS SAS keys, GCP service account, passphrases', 'Resolve after import; use Where Used on the Parameters page']
      ]
    },
    {
      name: 'Logging, debugging & support',
      rows: [
        ['SSISDB catalog reports', 'Monitor Logs', 'Show logs for Publish or Execution logs; expand each operator', 'Two refresh buttons: operator state vs whole job state'],
        ['SSIS logging / log providers', 'Task Logs, Detailed Logs, Spark Logs', 'Per operator; driver pod logs in Debugging -> Cluster Job Details', 'Search "Traceback"; Spark app name int3-{tenantid}-{transformer}'],
        ['Custom audit table', 'BatchDetailsNew + error tables', 'Generated EKG code logs batch id, pipeline, table, counts, start and end', ''],
        ['Data viewer / breakpoint', 'File Preview, Data Explorer, prints in task log', 'Node File Browser preview (10 MB); Data Explorer for Delta tables', 'No step-through debugging (verify)'],
        ['Checkpoints / restart', 'Rerun from the last failed step', 'Kill Execution -> failed state -> Rerun', 'Make steps idempotent: Append mode duplicates on rerun'],
        ['Database Mail / Agent alerts', 'Email transformer + Trigger Alert Email', 'Notification Settings on the orchestrator: on failure, success or both', 'Recipients come from o9LocalValueUserDefined'],
        ['Package hanging or long-running', 'Deferred task state', 'Spark task gave back its Airflow slot; check Cluster Job Details', 'Deferred means running on K8s, not queued'],
        ['MaxConcurrentExecutables', 'Transformer Pools', 'Workspace view that controls concurrency through Int3 pools', 'Spark cluster capacity is a separate limit']
      ]
    },
    {
      name: 'Targets & planning model',
      rows: [
        ['SSAS cube', 'GraphCube (planning model)', 'Dimensions, measure groups and plans on the live server', 'Planners also edit data in it; it is not a read-only cube'],
        ['Cube processing', 'Upload DSV, then ExecuteQuery for procedures and sync', 'Load LSU files, then run IBPL procedures', 'ManageGraphCubeServer restart only after big DDL changes'],
        ['Dimension table', 'Dimension (levels, attributes, hierarchies)', 'Dimension files with headers like Item.[Item], Item.[Item$DisplayName]', 'Load dimensions before facts; headers must match names exactly'],
        ['Fact table', 'Measure group', 'Grain = Version x level attributes; one fact file per measure group', 'Version is always part of the grain'],
        ['DW staging layers', 'RAW -> IN -> ODM -> LSU -> GraphCube', 'IN = raw checks, ODM = business rules, LSU = model shape; Delta tables', 'Tutorial naming: Raw -> IN -> Curate -> LS'],
        ['Orphan fact / foreign key check', 'Master data check + LS dimension check', 'EKG validation against an ODM master or a downloaded dimension', 'The two checks combine as OR in the Configurator'],
        ['MDX calculations', 'IBPL rules, scopes, active rules', 'Regular, Cartesian and Spread scopes; active rules re-run on change', 'Executing a scope commits; no rollback'],
        ['Maintenance window', 'SetTenantInactive / SetTenantActive + FullTenantBackup', 'Inactive -> backup -> load -> active, with emails around it', 'Add a 30-60 s delay between SetTenantInactive and the backup']
      ]
    }
  ]
};
