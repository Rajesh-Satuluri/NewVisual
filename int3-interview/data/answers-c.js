window.INT3_ANSWERS = window.INT3_ANSWERS || {};
Object.assign(window.INT3_ANSWERS, {
  't09-01': {
    s: 'EKG is o9\'s standard integration framework: a layered set of Delta tables and generated Int3 pipelines that takes raw customer data, validates and standardises it, and loads it into the GraphCube. Projects use it so every implementation follows the same tested pattern instead of hand-writing PySpark for every feed.',
    a: `<p>EKG is the reference integration framework built by o9\'s PMM team on top of Int 3.0. It defines:</p>
<ul>
<li><b>A layered data model</b>: RAW → IN → ODM → LSU → GraphCube, stored as Delta tables in <code>ekg_schema_&lt;tenant&gt;</code>.</li>
<li><b>Generated pipelines</b>: one pipeline per table per layer, with PySpark code that calls a shared validation library (<code>diref_lib</code>).</li>
<li><b>Standard validations</b>: mandatory, data type, format, duplicates and master data checks, all driven by metadata.</li>
<li><b>Standard operations</b>: batch IDs, error tables, error files back to the customer, batch analytics and reconciliation.</li>
</ul>
<p><b>Why projects use it:</b></p>
<ul>
<li>Less custom code. Most pipelines are generated from configuration in the EKG Configurator.</li>
<li>Consistency across projects, so support teams know where to look.</li>
<li>A reference data model per solution (Demand Planning, Supply Planning and so on) that a project inherits and then trims.</li>
<li>Clean extension points (user exits) for project-specific logic, without forking core code.</li>
</ul>`,
    tip: 'Say "EKG gives us a standard, metadata-driven pipeline per table per layer" — it shows you understand it is a framework, not just a tool.'
  },
  't09-02': {
    s: 'RAW is the customer file as received, IN is a validated copy of that file\'s structure, ODM is the standardised o9 data model, and LSU is the load-ready shape for the GraphCube. Data moves left to right, getting cleaner and closer to the planning model at each step.',
    a: `<table>
<tr><th>Layer</th><th>What it holds</th><th>Main job</th></tr>
<tr><td><b>RAW</b></td><td>Customer files on SFTP, cloud storage or a database extract</td><td>Landing only; nothing changes</td></tr>
<tr><td><b>IN</b></td><td>Delta table with the same columns as the source file, plus <code>record_id</code> and <code>is_valid</code></td><td>Technical validation: mandatory, data type, format, duplicates, master data</td></tr>
<tr><td><b>ODM</b></td><td>o9 data model tables (for example <code>ODM_ItemMaster</code>)</td><td>Business mapping: rename, cast, derive, union or join several IN tables, more validation</td></tr>
<tr><td><b>LSU</b></td><td>Tables whose columns are GraphCube attributes, such as <code>[Item].[Item]</code></td><td>Shape data for each dimension or measure group and push it into the tenant</td></tr>
</table>
<p>A fifth group, <b>LSD</b>, goes the other way: it downloads data from the GraphCube into Delta for checks and comparisons.</p>
<p>The separation matters because each layer has one responsibility. If a load is wrong, you can query each layer\'s Delta table and see exactly where a row was dropped or changed.</p>`,
    tip: 'Draw the arrow RAW → IN → ODM → LSU → GraphCube on the whiteboard and put one verb under each layer: land, validate, model, load.'
  },
  't09-03': {
    s: 'The IN layer reads the raw file, aligns its columns to the configured schema, tags every row with a record_id and an is_valid flag, and runs the configured checks. Valid and flagged rows go to the IN Delta table and the problems go to IN_Error_Info.',
    a: `<p>A generated IN pipeline has one source node (the raw files) and one PySpark transformer, <code>IN_Validate_&lt;table&gt;</code>. The order is:</p>
<ol>
<li>Read the file(s) and cast all columns to string.</li>
<li><code>fix_column_mismatch</code>: add missing configured columns and drop unexpected ones.</li>
<li>Optional <b>preValidate</b> user exit.</li>
<li>Add <code>record_id</code> and <code>is_valid = 1</code>.</li>
<li>Mandatory check, data type check, format (parser) check, duplicate check, master data check. Each returns a valid set and an error set.</li>
<li>Union the errors and append them to <code>IN_Error_Info</code> with the batch_id.</li>
<li>Optional <b>postValidate</b> user exit.</li>
<li>Write the IN Delta table (normally overwrite for full loads) and log counts in <code>BatchDetailsNew</code>.</li>
</ol>
<p>The rules come from a <code>fields</code> list embedded in the generated code: key, mandatory, data type, date format, lookup list, master data reference. That list is produced by the EKG Configurator, so changing a rule means changing the configuration and regenerating, not hand-editing the code.</p>`,
    tip: 'Mention that the IN table keeps the source structure on purpose: it is the audit copy of what the customer sent.'
  },
  't09-04': {
    s: 'ODM takes the usable IN rows and maps them into o9\'s standard data model: renaming and casting columns, deriving values, combining several IN tables, and running further validations. It is the clean, business-ready layer that LSU builds on.',
    a: `<p>An ODM pipeline reads from one or more IN tables, normally only rows with <code>is_valid</code> 1 or -1 (good or warning), and writes an <code>ODM_*</code> Delta table.</p>
<p><b>Typical work in ODM:</b></p>
<ul>
<li>Cast every column to the target data type and rename it to the standard model name.</li>
<li>Apply defaults (for example a blank product line becomes "Undefined").</li>
<li>Derive columns, such as time buckets from a date or a key built by concatenation.</li>
<li>Combine sources: union several IN tables into one ODM table, or join a lookup.</li>
<li>Run duplicate and master data checks again at the model level, writing rejects to <code>ODM_Error_Info</code>.</li>
</ul>
<p>The mappings come from the Configurator\'s field-level mapping (source field, source table, where clause, group by). Project-specific logic that the mapping grid cannot express goes into the <b>stagingQuery</b> or <b>joinQuery</b> user exits.</p>
<p>In a manufacturing aftermarket project, ODM also did incremental refreshes for intra-day feeds: delete the affected dealers\' rows, then insert the new ones.</p>`,
    tip: 'Contrast the layers in one line: IN checks whether the data is well formed, ODM decides what it means.'
  },
  't09-05': {
    s: 'LSU turns ODM data into exactly the shape the GraphCube expects: one output per dimension or measure group, with columns named as GraphCube attributes like [Item].[Item]. The files are then pushed into the tenant.',
    a: `<p>Each LSU pipeline targets one GraphCube entity, either a dimension or a measure group. It:</p>
<ul>
<li>Selects and maps columns from ODM tables into attribute names such as <code>[Item].[Item]</code>, <code>[Location].[Location]</code> or <code>[Version].[Version Name]</code>.</li>
<li>Can hardcode values (for example the version "CurrentWorkingView"), aggregate with group by, or join several ODM tables.</li>
<li>Optionally runs a <b>hierarchy check</b> against the tenant\'s dimension hierarchy.</li>
<li>Writes the LSU Delta table and an output file, which a Push connector uploads to the GraphCube.</li>
</ul>
<p>Two common LSU patterns:</p>
<ul>
<li><b>Net change</b>: send only new, changed and deleted rows compared with the last load.</li>
<li><b>Deletion indicators</b>: flag members that no longer have data.</li>
</ul>
<p>Dimensions must load before facts, so LSU dimension pipelines run before measure group pipelines.</p>`,
    tip: 'If asked "why not load ODM directly?", answer: the GraphCube needs one file per entity in its own column naming, and LSU is where that contract is enforced.'
  },
  't09-06': {
    s: 'LSD is the download direction: pipelines that read data from the GraphCube with IBPL queries and store it as Delta tables. Projects use it for net-change comparisons, master data checks against the tenant, reconciliation and outbound files.',
    a: `<p>The EKG tutorials list an <code>EKG_LSD_PipelineGroup</code> but do not describe it in detail, so this answer is based on how projects use it.</p>
<p>An LSD pipeline starts from a GraphCube node with an IBPL query and writes the result to a Delta table (for example an <code>LSD_&lt;entity&gt;</code> table).</p>
<p><b>Common uses:</b></p>
<ul>
<li><b>Net change</b>: compare the new LSU output with what is already in the GraphCube (the LSD copy) and send only the differences.</li>
<li><b>Preserving planner edits</b>: keep a value a user set in the UI instead of overwriting it with the source value.</li>
<li><b>Deletion indicators and checks</b>: find members that exist in the tenant but no longer in the source.</li>
<li><b>Reconciliation</b>: compare row counts or totals between source, ODM and GraphCube.</li>
<li><b>Outbound</b>: export planning results to customer systems.</li>
</ul>
<p>Related: the <code>EKG_DimDownload_PipelineGroup</code> downloads dimension data from the tenant so the LS Dim Check can validate against it.</p>`,
    tip: 'Be honest that LSD is not documented in the tutorial and explain how you have seen it used — interviewers value that over guessing.'
  },
  't09-07': {
    s: 'Every IN row starts with is_valid = 1. A check that fails as a warning sets it to -1, and a check that fails as an error sets it to -2. The ODM layer reads only 1 and -1, so warnings flow on and errors stop.',
    a: `<table>
<tr><th>Value</th><th>Meaning</th><th>Effect</th></tr>
<tr><td><b>1</b></td><td>Valid</td><td>Processed downstream</td></tr>
<tr><td><b>-1</b></td><td>Warning (for example "Ignore with Warning" duplicates)</td><td>Still processed, but logged</td></tr>
<tr><td><b>-2</b></td><td>Error (for example a missing mandatory value or a bad data type)</td><td>Kept in the IN table for audit, but not picked up by ODM</td></tr>
</table>
<p>Important details:</p>
<ul>
<li>Error rows are <b>flagged, not deleted</b>. The IN table keeps every row, which makes investigation easy.</li>
<li>ODM queries filter with <code>WHERE is_valid IN (1, -1)</code>.</li>
<li>The same severities appear in Batch Analytics → Error Insights as <code>[-1]</code> and <code>[-2]</code>.</li>
</ul>
<p>The tutorials only show the default <code>1 as is_valid</code> and the -1/-2 severities in error insights. The warning-versus-error reading comes from generated project code, so confirm it on your tenant.</p>`,
    tip: 'Quote the filter "is_valid IN (1, -1)" — it proves you have read real generated code.'
  },
  't09-08': {
    s: 'Validation failures are appended to IN_Error_Info and ODM_Error_Info with the batch_id, field and reason, and every pipeline writes an audit row (batch, pipeline, table, total row count, task times) to BatchDetailsNew. Batch Analytics reports are built from these tables.',
    a: `<table>
<tr><th>Table</th><th>Content</th><th>Write mode</th></tr>
<tr><td><code>IN_Error_Info</code></td><td>record_id, table name, error field, error reason, severity, batch_id, timestamp</td><td>Append</td></tr>
<tr><td><code>ODM_Error_Info</code></td><td>Same, for ODM-level checks</td><td>Append</td></tr>
<tr><td><code>BatchDetailsNew</code> (and <code>batchdetails</code>)</td><td>batchid, batch creation time, pipeline, tenant, Delta table, total_row_count, batch type, file name and size, task name, task start and end time. In the generated code only the total count is filled, and it is taken <i>before</i> validation; file name is a fixed placeholder and file size is NULL. Warning and error counts appear only in the Task Logs.</td><td>Insert per run</td></tr>
</table>
<p>Because the error tables are append-only, old batches stay queryable. Projects usually add a housekeeping job that deletes history older than a month or so.</p>
<p><b>Typical queries:</b></p>
<pre>SELECT error_field, error_reason, COUNT(*)
FROM in_error_info
WHERE batch_id = '20250602_055106'
GROUP BY 1, 2;</pre>
<p>Errors are also written as CSV files to the customer\'s SFTP under <code>ERROR/&lt;date&gt;/&lt;batch_id&gt;/&lt;entity&gt;/</code> so the customer can fix their source.</p>`,
    tip: 'Mention both audiences: the error tables are for the support team, the SFTP error files are for the customer.'
  },
  't09-09': {
    s: 'Because each GraphCube entity needs its own load file, and one source table often contributes to several of them. A part master, for example, adds members to the Item dimension from several facts, and each needs its own LSU output.',
    a: `<p>LSU pipelines are organised by <b>target</b> (one GraphCube dimension or measure group), while ODM tables are organised by <b>source subject</b>. So the mapping is one-to-many.</p>
<p><b>Example from a manufacturing aftermarket project:</b> the part master ODM table was referenced by about 16 LSU pipelines. One was the main Item load; about 11 others took the part numbers a fact uses, kept only those missing from the part master, and added them with placeholder attributes:</p>
<ul>
<li>The main Item dimension load with all attributes.</li>
<li>Item members referenced by dealer inventory, open purchase orders, BOMs, supersessions and so on. Each fact needs its items to exist before it loads, and each has its own grain and filters.</li>
<li>Deletion-indicator loads for items no longer present.</li>
</ul>
<p><b>Why not one big load?</b></p>
<ul>
<li>Each GraphCube upload is per entity, with its own key columns.</li>
<li>Separate pipelines can run in parallel and fail independently.</li>
<li>It keeps member creation close to the fact that needs it, which avoids "member not found" rejections.</li>
</ul>
<p>The cost is more pipelines to monitor, which is why naming conventions (<code>LSU_&lt;ENTITY&gt;_&lt;SOURCE&gt;</code>) matter.</p>`,
    tip: 'Tie it to the rule "dimensions before facts" — fan-out exists to guarantee members are there before measures load.'
  },
  't09-10': {
    s: 'The LSU step compares the current full output with a copy of what was last loaded (an LSD download or a last-run table), using a full-row EXCEPT. It sends only new or changed rows, sends deleted keys as nulls, then refreshes the last-run copy.',
    a: `<p>Net change avoids reloading millions of unchanged rows into the GraphCube.</p>
<ol>
<li><b>Current run</b>: build the full LSU result as usual.</li>
<li><b>Last run</b>: read the previous state, either a Delta "last run" table or an LSD download from the GraphCube.</li>
<li><b>New or changed</b>: <code>current EXCEPT last</code> on all columns returns rows that are new or have any changed value.</li>
<li><b>Deleted</b>: keys in last but not in current. Emit them with null measure values so the GraphCube clears them.</li>
<li>Upload new + changed + deleted rows.</li>
<li>Overwrite the last-run copy with the current run.</li>
</ol>
<pre>SELECT * FROM current_run
EXCEPT
SELECT * FROM last_run;   -- new or changed

SELECT l.key_cols, NULL AS measure
FROM last_run l LEFT ANTI JOIN current_run c
ON l.key = c.key;         -- deleted</pre>
<p><b>Watch out for:</b> column order and data types must match for EXCEPT; nulls compare as equal in EXCEPT, which is what you want; and if a load fails after the last-run table is refreshed, the next run will miss changes. Refresh it only after a successful upload.</p>`,
    tip: 'Always mention the deleted-keys part — many candidates only describe inserts and updates.'
  },
  't09-11': {
    s: 'Two ways: net-change loads send deleted keys with null values so the GraphCube clears the data, and deletion-indicator pipelines set a Deletion Indicator attribute on members that no longer appear in any source.',
    a: `<p>The GraphCube does not delete data just because a row is missing from a file. You have to tell it.</p>
<p><b>1. Null out facts</b></p>
<ul>
<li>In net-change pipelines, keys that existed last time but not now are sent with null measures.</li>
<li>Alternatively, a "null out" procedure clears a slice (for example all inventory for the dealers in this batch) before the new data loads.</li>
</ul>
<p><b>2. Deletion indicators on dimensions</b></p>
<ul>
<li>Deletion-indicator LSU pipelines combine several sources (BOM, inventory, open orders) and set <code>[Item].[Deletion Indicator]</code> for members that have no remaining data.</li>
<li>Members are flagged rather than physically removed, because removing a member deletes all its history and planner inputs.</li>
</ul>
<p><b>Design choice:</b> decide with the functional team whether a missing record means "deleted" or "not sent this time". Full-snapshot feeds can infer deletes; partial or incremental feeds need an explicit delete flag (<code>ekg_add_delete_flag</code> or an operation type column).</p>`,
    tip: 'Say why you flag instead of delete: deleting a member wipes its history and planner overrides.'
  },
  't09-12': {
    s: 'The batch_id identifies one batch run, in the format yyyyMMdd_HHmmss. It is generated at the start of the batch, stored in a parameter set, and stamped on error rows, batch statistics and archive folders so everything from one run can be traced together.',
    a: `<p><b>How it is created:</b> the initiator pipeline <code>EKG_Default_GenBatchDetails</code> generates a new id (for example <code>20250602_055106</code>) and saves it in the <b>EKG Batch Information</b> param set (<code>batch_id</code>, <code>batch_creation_time</code>). It then triggers <code>EKG_Default_BatchInitiator</code>, which starts all IN pipelines.</p>
<p><b>Where it is used:</b></p>
<ul>
<li>Every row in <code>IN_Error_Info</code>, <code>ODM_Error_Info</code> and <code>BatchDetailsNew</code>.</li>
<li>SFTP error folders: <code>ERROR/&lt;date&gt;/&lt;batch_id&gt;/&lt;entity&gt;/</code>.</li>
<li>Archive folders, so each batch\'s input files can be found later.</li>
<li>Batch Analytics pages, filtered by batch.</li>
</ul>
<p><b>Rerun behaviour:</b> rerunning a failed step keeps the same batch_id (the parameter is unchanged), which keeps that run\'s records together. Starting a new batch generates a new id.</p>`,
    tip: 'Use it in a troubleshooting story: "I took the batch_id from the failure email and filtered the error table by it."'
  },
  't09-13': {
    s: 'All EKG Delta tables live in one schema per tenant, ekg_schema_<tenant name>. Table names follow the layer prefix plus the entity, like In_ItemMaster, ODM_ItemMaster and LSU_ItemMaster, and appear in lower case in Data Explorer.',
    a: `<ul>
<li><b>Schema:</b> <code>ekg_schema_&lt;TenantName&gt;</code>. Generated code starts with <code>spark.sql('use ekg_schema_{{o9.tenantname}};')</code>, so the same code works in every tenant.</li>
<li><b>Tables:</b> <code>&lt;Layer&gt;_&lt;Entity&gt;</code>, for example <code>In_RegionMaster</code>, <code>ODM_RegionMaster</code>, <code>LSU_RegionMaster</code>. Delta stores them in lower case: <code>in_regionmaster</code>.</li>
<li><b>Support tables:</b> <code>in_error_info</code>, <code>odm_error_info</code>, <code>batchdetails</code>, <code>batchdetailsnew</code>, and metadata tables such as <code>ekg_ls_dimension</code> and <code>ekg_ls_graph</code>.</li>
<li><b>Pipelines:</b> named <code>&lt;LAYER&gt;_&lt;Table&gt;</code>, for example <code>IN_In_RegionMaster</code>, in groups EKG_IN, EKG_ODM, EKG_LSU and EKG_Initiator.</li>
</ul>
<p><b>Where to look:</b> BDP 2.0 → Data Explorer → search the schema → table → Data Preview, or run SQL there.</p>`,
    tip: 'Point out that the schema uses the tenant-name system parameter — that is why EKG code is portable across dev, test and prod.'
  },
  't09-14': {
    s: 'Add the field to the IN, ODM and LSU tables in the Configurator with a custom field prefix, map it IN→ODM and ODM→LSU, publish the project, then run an Incremental Create of Delta tables and pipelines on the Deployment tenant and test one batch.',
    a: `<ol>
<li><b>Agree the target</b>: which GraphCube attribute or measure the column feeds, and make sure the model change exists in the tenant.</li>
<li><b>Source</b>: confirm the customer will send the column, and its format.</li>
<li><b>Configurator</b>: set a Custom Field Prefix (for example CFP) once per project, then use "Add Fields in Bulk" on the IN table, then the ODM and LSU tables. Set name, data type, IsKey and any validations.</li>
<li><b>Mappings</b>: IN → ODM (source field, source table) and ODM → LSU.</li>
<li><b>Publish Project</b> and fix configuration errors.</li>
<li><b>Deployment tenant</b>: Instantiate Delta Tables and Generate Pipelines with <b>Incremental Create</b>, then publish.</li>
<li><b>Custom code</b>: if any pipeline is marked "Is High Code" or uses user exits, update those by hand.</li>
<li><b>Test</b>: run one batch, check each layer\'s Delta table and the GraphCube, then promote.</li>
</ol>
<p>Without the IN field definition, <code>fix_column_mismatch</code> silently drops the new column, so a "select star" source query alone is not enough.</p>`,
    tip: 'The trap to mention: a new source column is silently dropped at IN unless it is added to the configured schema.'
  },
  't10-01': {
    s: 'The EKG Configurator is a low-code o9 product where you describe an integration project — tables, fields, validations, mappings and batches — and it generates the Delta tables and Int3 pipelines, including their PySpark code, on a deployment tenant.',
    a: `<p>It was built by o9\'s PMM team to make integration builds faster and more consistent.</p>
<p><b>Three pillars:</b></p>
<ul>
<li><b>Data requirement constructor</b>: suggests the data model for the solution scope and documents lineage.</li>
<li><b>Data model and mapping configurator</b>: trim the model, change mappings and set validation rules, with built-in functions for common mappings.</li>
<li><b>Pipeline generator</b>: creates Delta tables and Int3 pipelines from the spec, and lets you run and monitor them.</li>
</ul>
<p><b>What you configure:</b> customer and project (inheriting a PMM reference release), included tables and fields, duplicate handling, mandatory and master data checks, Raw→IN file mappings, IN→ODM→LSU field mappings, batches and pipeline dependencies.</p>
<p><b>What you get:</b> published project metadata that the Deployment tenant reads to generate the EKG_IN, EKG_ODM and EKG_LSU pipeline groups and the initiator pipelines.</p>`,
    tip: 'Frame it as "configuration instead of code" and mention that it reduces hand-written PySpark and Spark SQL.'
  },
  't10-02': {
    s: 'The Configurator tenant holds the design (the project spec), and the Deployment tenant is the actual solution tenant where pipelines are generated and run. Keeping them apart means one design tool per project and no design objects cluttering the planning tenant.',
    a: `<ul>
<li><b>EKG Configurator tenant</b>: a standalone tenant per implementation. It has the o9 EKG Configurator block, where you define customers, projects, tables, validations and mappings, then publish.</li>
<li><b>EKG Deployment tenant</b>: the planning solution tenant (Demand Planning, Supply Planning and so on). It has the o9 EKG Deployment block. It reads the published spec using the <b>Project Name</b> and <b>Implementer\'s Key</b>, then instantiates Delta tables and generates pipelines.</li>
</ul>
<p><b>Why separate:</b></p>
<ul>
<li>The spec can serve several environments (dev, test, prod deployment tenants) from one source.</li>
<li>Design work and its configuration errors stay out of the planning tenant.</li>
<li>Releases are controlled: only a published, error-free project can be deployed.</li>
</ul>
<p>The doc says the Deployment tenant must be different from the Configurator tenant.</p>`,
    tip: 'Mention the Project Name + Implementer\'s Key handshake — it shows you know how the two tenants connect.'
  },
  't10-03': {
    s: 'Both tenants need the same Int3 tenant settings, the right Config 2.0 blocks loaded, a 2023_11 Python environment and a provisioned Integration workspace. The Deployment tenant also needs the diref_lib and user-exits libraries installed, the EKG Utilities package imported and published, seed data, an API key and data stores.',
    a: `<p><b>Both tenants</b></p>
<ul>
<li>Tenant system settings for Int3 (Config 2.0 enabled, data lake and platform API settings).</li>
<li>Designer: load the solution with the o9 Common, o9 Shared, o9 EKG Configurator and o9 EKG Deployment blocks at the release tag, then restart the live server with save.</li>
<li>Python environment from the 2023_11 template (R2025.04 used 2021_10 for deployment).</li>
</ul>
<p><b>Deployment tenant extras</b></p>
<ul>
<li>Python Environment → Repos: install <code>diref_lib</code> (by release tag) and <code>ekg-user-exits-lib</code> (your project\'s branch or repo).</li>
<li>Provision the Integrations workspace.</li>
<li>Import and publish the public package <code>EKG_Utilities_PipelineGroup_&lt;release&gt;</code>.</li>
<li>Upload seed data and the Time dimension file.</li>
<li>Settings report: Project Name, data store names (SFTP, ADLS, S3, GCS, Error), Tenant URL, Publish Mode. Keys report: Implementer Key and a Platform API key.</li>
<li>Run <b>Environment Diagnostics</b>.</li>
</ul>`,
    tip: 'End with "then I run Environment Diagnostics" — it shows you validate setup before generating anything.'
  },
  't10-04': {
    s: 'Create the customer and project on a PMM reference release, include only the tables and fields you need, set validations, map raw files to IN tables, map fields IN to ODM to LSU, define batches and pipeline dependencies, then publish and fix configuration errors.',
    a: `<ol>
<li><b>Customer and project</b>: Setup → Customers. The project inherits a PMM release (for example PMM B2025.08) and sets default file format, delimiter, solution block and industry.</li>
<li><b>Include/exclude tables and fields</b>: Model Explorer → Table List. Start from the reference model and keep only what the scope needs.</li>
<li><b>Validations</b>: duplicate handling per IN/ODM table, mandatory flags, Input Master Data Check, LS Dim Check, hierarchy check on LSU tables.</li>
<li><b>Raw-IN mappings</b>: which file feeds which IN table, with file type, delimiter, source and filters. One file per IN table.</li>
<li><b>Field-level mappings</b>: IN→ODM and ODM→LSU, with source field, source table, where clause, group by, unions and joins.</li>
<li><b>Batch setup</b>: batch types (daily, weekly), "Generate Default pipeline for each table", "Generate Pipeline Dependency".</li>
<li><b>Publish Project</b>: fix errors, review or ignore warnings, and get "JSON and API doc has been generated".</li>
</ol>`,
    tip: 'Keep the order: model, validate, map, batch, publish. It is the natural build sequence and easy to remember.'
  },
  't10-05': {
    s: 'Duplicate handling on key columns (Ignore, Ignore with Warning, Reject All Except 1, Reject All), mandatory fields, Input Master Data Check against Delta tables, LS Dim Check against tenant dimensions, plus data type, format and lookup validations, and a soft or hard hierarchy check on LSU tables.',
    a: `<table>
<tr><th>Validation</th><th>Where</th><th>What it does</th></tr>
<tr><td>Duplicate Data Handling</td><td>IN and ODM tables, on IsKey columns</td><td>Ignore / Ignore with Warning / Reject All Duplicates Except 1 / Reject All Duplicates. It cannot be blank.</td></tr>
<tr><td>Mandatory</td><td>Field</td><td>Null values mark the row as an error</td></tr>
<tr><td>Data type and format</td><td>Field</td><td>Values must cast to the type, or match a date-time format or lookup list</td></tr>
<tr><td>Input Master Data Check</td><td>Field, as <code>Table.Field</code></td><td>Value must exist in another Delta table, such as <code>In_ItemMaster.Item</code> or an LSU table</td></tr>
<tr><td>LS Dim Check</td><td>Field, as <code>[Dim].[Attribute]</code></td><td>Value must exist in the tenant\'s dimension (downloaded first)</td></tr>
<tr><td>Hierarchy Check</td><td>LSU tables</td><td>Parent-child must match the tenant hierarchy. Soft by default.</td></tr>
</table>
<p>If both master data checks are set on a field, they combine as <b>OR</b>: passing either one is enough.</p>`,
    tip: 'Know the OR rule for the two master data checks — it is a favourite detail question.'
  },
  't10-06': {
    s: 'Raw-IN mapping tells EKG which raw file feeds which IN table, with its file type, delimiter, source data store, insert method, filter and decryption. The generator uses it to build the pipelines that move files from SFTP or cloud storage into the IN Delta tables.',
    a: `<p>Location: EKG Configurator → Data Mappings → <b>Raw-IN</b> view.</p>
<p><b>Per IN table you set:</b></p>
<ul>
<li>File name or wildcard pattern (default <code>&lt;IN table name&gt;.csv</code>).</li>
<li>File type (CSV, Parquet, JSON) and delimiter.</li>
<li>File source (SFTP, ADLS, S3, GCS and others).</li>
<li>Insert methodology, file options, whether the file is required, a data filter clause and a decryption method.</li>
</ul>
<p><b>Rules and tips:</b></p>
<ul>
<li>Only <b>one file mapping per IN table</b>. Adding a second gives "can\'t add another file name for the same table". Use <b>Rename File</b> instead.</li>
<li>For SAP projects, Raw-IN points at SAP extract folders, often Parquet with wildcards.</li>
<li>Getting this wrong usually shows up later as a file transfer that waits for a file that never arrives.</li>
</ul>`,
    tip: 'Remember the one-file-per-IN-table rule and the Rename File workaround.'
  },
  't10-07': {
    s: 'Union is the source "slot" number for a target table\'s mapping. Union = 1 is the first source; adding a mapping with Union = 1 again overwrites it. Union = 2 adds a second source, so two tables are unioned into one target.',
    a: `<p>In the Field Level Mappings view, every target table can have several source mappings, numbered by <b>Union</b>.</p>
<ul>
<li><b>Union = 1</b>: the primary mapping. Saving a new mapping with Union = 1 replaces the existing one (the dialog warns that data for the selected union will be overwritten).</li>
<li><b>Union = 2, 3…</b>: additional sources. The generator builds a UNION of all slots, so many IN tables can feed one ODM table.</li>
</ul>
<p><b>Example:</b> <code>ODM_SalesOrderCommit</code> already maps from <code>In_SalesOrderCommit</code> (Union 1). Adding <code>In_TrainingSalesOrderCommit</code> as Union 2 means both sources land in the same ODM table.</p>
<p>For each slot you fill source field, source table, an optional where clause and group by. All slots must provide every target column, or the union fails.</p>
<p>Use unions for "same data, several sources" (two ERPs, two regions). Use joins (in the Source Table column) for "enrich one source with another".</p>`,
    tip: 'Contrast union (stack rows from similar sources) with join (add columns from a lookup) — that is what the interviewer is checking.'
  },
  't10-08': {
    s: 'Publishing validates the whole configuration, and only if there are no errors it saves the project and generates its JSON and API document. Only a published project can be read by the Deployment tenant to generate tables and pipelines.',
    a: `<p><b>Flow:</b> Pipeline Dependency view → Publish Project → confirm.</p>
<p><b>If validation fails:</b> open Setup → Project → <b>Configuration Error</b> view. Each row has a severity (Error, Warning, Info), category, entity link and description.</p>
<ul>
<li><b>Errors</b> must be fixed; they cannot be ignored.</li>
<li><b>Warnings</b> can be moved to Ignored Warnings (and reconsidered later).</li>
</ul>
<p><b>Typical errors:</b></p>
<ul>
<li>Field with no name or an invalid data type.</li>
<li>Duplicate Data Handling left blank on an IN or ODM table.</li>
<li>Master data check pointing at a field that does not exist (<code>In_ItemMaster.Item1</code>).</li>
<li>Source field mapping typo (<code>Itme</code> instead of <code>Item</code>).</li>
</ul>
<p>Success message: "Project saved successfully. JSON and API doc has been generated." In a real project, fix warnings properly rather than ignoring them.</p>`,
    tip: 'Say you treat warnings as real issues on a client project, even though the training ignores them.'
  },
  't10-09': {
    s: 'Use Delete & Recreate for the first generation, or when you deliberately want a clean rebuild; it drops and recreates pipelines and Delta tables. Use Incremental Create for later changes like new tables or fields, because it only adds or modifies what changed.',
    a: `<table>
<tr><th></th><th>Incremental Create</th><th>Delete &amp; Recreate</th></tr>
<tr><td>What it does</td><td>Applies changes on top of existing pipelines and tables</td><td>Deletes existing pipelines and Delta tables, then recreates them</td></tr>
<tr><td>When</td><td>Adding or changing tables, fields or mappings</td><td>First deployment, or a full reset in dev</td></tr>
<tr><td>Risk</td><td>Low</td><td>Loses Delta data, history counters (like sequence ids) and any manual pipeline edits</td></tr>
</table>
<p>The same choice appears for both actions on the Deployment Settings report: <b>Instantiate Delta Table</b> and <b>Generate Int 3.0 Pipelines</b>. Check the <b>Instantiation Logs</b> view afterwards (New / Intact / Modified / Failed per layer).</p>
<p>Never run Delete &amp; Recreate in production without a backup and agreement. It also wipes custom code unless pipelines are marked "Is High Code".</p>`,
    tip: 'Mention the production risk explicitly — interviewers want to hear that you would not casually recreate a prod schema.'
  },
  't10-10': {
    s: 'They check that the Python environment, seed data, tenant URL and API key, implementer key and project name, data store connectivity, and the Int3 pipeline group and pipeline APIs all work. You run them before generating anything.',
    a: `<p>Run from EKG Deployment → Settings → <b>Environment Diagnostics</b>. The summary lists:</p>
<ol>
<li>Python Environment Check</li>
<li>Seed Data Check</li>
<li>Tenant URL and API Key Verification</li>
<li>Implementor Key and Project Name Verification</li>
<li>Data Store Connectivity Check</li>
<li>Int 3 Pipeline Group API Verification</li>
<li>Int 3 Pipeline API Verification</li>
</ol>
<p>Each must show Success. Typical fixes:</p>
<ul>
<li>Python check fails: libraries not installed, or wrong environment template.</li>
<li>Key or project fails: wrong Implementer\'s Key or the project is not published.</li>
<li>Data store fails: wrong SFTP host or credentials, or the store name in Settings does not match the Integrations workspace.</li>
<li>API checks fail: expired or wrong Platform API key, or the workspace is not provisioned.</li>
</ul>`,
    tip: 'Present diagnostics as your "pre-flight checklist" before every first generation in a new tenant.'
  },
  't10-11': {
    s: '"Is High Code" marks a generated pipeline as hand-customised, so regeneration does not overwrite its code. Without it, an Incremental Create or Delete & Recreate can silently wipe your custom logic.',
    a: `<p>Generated EKG pipelines are meant to be rebuilt from configuration. If you edit a generated transformer directly (instead of using user exits), the next regeneration replaces your code with the generated version.</p>
<p><b>Marking the pipeline "Is High Code"</b> tells the generator to leave it alone. The solution decks call this out for customised Demand Planning pipelines: mark them as high code, or repeat the customisation after every regeneration.</p>
<p><b>Good practice:</b></p>
<ul>
<li>Prefer <b>user exits</b> for custom logic; they survive regeneration by design.</li>
<li>Use "Is High Code" only when user exits cannot do the job.</li>
<li>Keep a register of high-code pipelines. They no longer pick up configuration changes automatically, so a new field must be added to them by hand.</li>
<li>Back up the workspace before any regeneration.</li>
</ul>`,
    tip: 'Pair the answer with the trade-off: high-code pipelines stop receiving configuration changes, so track them.'
  },
  't10-12': {
    s: 'Set a Custom Field Prefix on the project, add the field to the IN, ODM and LSU tables with Add Fields in Bulk, map it through IN→ODM and ODM→LSU, publish the project, then run Incremental Create on the Deployment tenant.',
    a: `<p>Example: the model team adds an "Account L5" attribute to the Account dimension.</p>
<ol>
<li>Setup → Project → Project Settings → <b>Add Custom Field Prefix</b> (for example <code>CFP</code>). It is required before adding custom fields.</li>
<li>Model Explorer → Table List → <code>In_AccountMaster</code> → <b>Add Fields in Bulk</b> (one field). The new Field ID gets the CFP prefix.</li>
<li>Name it, set data type String, leave IsKey unchecked (it is not the leaf).</li>
<li>Repeat for <code>ODM_AccountMaster</code> and <code>LSU_AccountMaster</code>. On LSU, use the GraphCube attribute name.</li>
<li>Field Level Mappings: ODM field from <code>In_AccountMaster</code>, LSU field from <code>ODM_AccountMaster</code>.</li>
<li>Publish Project, refresh Configuration Errors, fix anything listed.</li>
<li>Deployment tenant: Instantiate Delta Table and Generate Pipelines with <b>Incremental Create</b>, publish, run a test batch.</li>
</ol>`,
    tip: 'Mention that the attribute must already exist in the GraphCube model — EKG loads it, it does not create it.'
  },
  't10-13': {
    s: 'Batch Analytics are Deployment-workspace pages showing batch status, durations, layer-by-layer record counts and error metrics, fed by the EKG Utilities pipelines. Time Master is a utility that generates a project-specific calendar from settings and loads the Time dimension.',
    a: `<p><b>Batch Analytics</b> (EKG Deployment → Batch Analytics)</p>
<ul>
<li>Batch Status: list of batches and task timings.</li>
<li>Performance: batch and task durations over time.</li>
<li>Data Reconciliation: record counts per entity in IN, ODM and LSU for a batch.</li>
<li>Error Analytics: error percentage per table, errors by field and reason, and row-level error insights with severities.</li>
</ul>
<p>The data comes from <code>EKG_Utilities_PipelineGroup</code>. The Batch Analytics pipeline runs daily (12:30 AM in the tutorial). If you run an ad-hoc batch afterwards, run it manually to see that batch.</p>
<p><b>Time Master</b></p>
<ul>
<li>In the Configurator: start and end date, dynamic or absolute end, current date rule, week grouping (445, 454, 544), week start day, planning year, 53-week years, display formats and telescopic buckets.</li>
<li>In the Deployment tenant: import the time generation package, run "Generate Time Master Pipeline" to pull the settings, then run the time execution and net-change pipelines. Check with an IBPL select on the Time dimension.</li>
</ul>`,
    tip: 'Note the production advice: dynamic end date and system-determined current date in prod, fixed values in test.'
  },
  't10-14': {
    s: 'The SAP adapter project ships SAP tables (like MARC or EKPO) as the IN tables, so raw SAP extracts load straight into IN and map directly to ODM. You skip converting SAP data into the standard o9 IN file format first.',
    a: `<p><b>Standard flow:</b> customer prepares files in the o9 IN format → IN → ODM → LSU.</p>
<p><b>SAP adapter flow:</b> raw SAP table extracts → SAP IN tables → ODM → LSU.</p>
<ul>
<li>Create the project from the <b>SAP PMM</b> reference release. Its IN tables are SAP tables, in Table Group <b>SAP(IN)</b>, replacing the standard IN tables.</li>
<li>Two views carry the logic: one defines the SAP IN table schemas, the other maps SAP IN fields to ODM (for example SAP MARC fields to <code>ODM_ItemSiteMaster</code> columns such as procurement type, safety stock and lot sizes).</li>
<li>Raw-IN points at SAP extract folders, often Parquet or CSV with wildcard paths.</li>
<li>Add missing SAP tables with Add Table (group SAP(IN), type IN) and make sure no non-SAP IN tables are included.</li>
</ul>
<p>The training material does not cover how data is extracted from SAP (RFC, IDoc, ODP and so on). That is typically the customer\'s or a middleware team\'s job, delivering files to SFTP or cloud storage.</p>`,
    tip: 'Be clear about the boundary: the adapter handles SAP-shaped data once it lands, not the extraction from SAP itself.'
  },
  't11-01': {
    s: 'Mandatory, data type, format or parser rules, duplicate checks on key columns, and master data checks. They run in that order after the columns are aligned and every row gets a record_id and is_valid flag.',
    a: `<table>
<tr><th>#</th><th>Check</th><th>diref_lib function</th></tr>
<tr><td>0</td><td>Align columns to the schema</td><td><code>fix_column_mismatch</code></td></tr>
<tr><td>1</td><td>Mandatory fields not null</td><td><code>validate_mandatory_columns</code></td></tr>
<tr><td>2</td><td>Values cast to the configured data type</td><td><code>validate_column_datatypes</code></td></tr>
<tr><td>3</td><td>Formats, lookup lists, custom rules</td><td><code>validation_parser</code></td></tr>
<tr><td>4</td><td>Duplicates on key columns</td><td><code>validate_duplicate_data</code></td></tr>
<tr><td>5</td><td>Values exist in master data</td><td><code>validate_master_data_check</code></td></tr>
</table>
<p>Each function returns a pair: the data with updated <code>is_valid</code> flags, and an error DataFrame (record_id, table, field, reason, severity). The error DataFrames are unioned and appended to <code>IN_Error_Info</code>.</p>
<p>All rules come from the <code>fields</code> metadata generated by the Configurator, so the code is identical across tables; only the metadata differs.</p>`,
    tip: 'Name a couple of the diref_lib functions — it signals hands-on familiarity with generated code.'
  },
  't11-02': {
    s: 'Duplicates are detected on the table\'s key columns, and each IN or ODM table chooses one policy: Ignore, Ignore with Warning, Reject All Duplicates Except 1, or Reject All Duplicates. The policy cannot be left blank.',
    a: `<ul>
<li><b>Ignore</b>: duplicates pass silently.</li>
<li><b>Ignore with Warning</b>: duplicates pass, but are logged (is_valid -1).</li>
<li><b>Reject All Duplicates Except 1</b>: keep one row per key, reject the rest.</li>
<li><b>Reject All Duplicates</b>: reject every row of a duplicated key.</li>
</ul>
<p><b>How to choose:</b></p>
<ul>
<li>Master data where any copy is fine: Except 1.</li>
<li>Facts where duplicates mean a real source problem (you cannot know which quantity is right): Reject All, and send the errors back to the customer.</li>
<li>Staging or append-style feeds where the key is not truly unique: Ignore with Warning while you investigate.</li>
</ul>
<p>The keys come from the IsKey flags. A wrong key definition is the most common cause of unexpected duplicate rejections, so check the key first.</p>
<p>Note that "Except 1" keeps an arbitrary row unless you sort first. If you need the latest record, handle it in a user exit with a window function.</p>`,
    tip: 'Raise the "which row is kept?" point — it shows you think about determinism.'
  },
  't11-03': {
    s: 'A master data check validates a value against another Delta table in the EKG schema, such as In_ItemMaster.Item. An LS dimension check validates against the members already in the tenant\'s GraphCube dimension. If both are set, a row passes if either one succeeds.',
    a: `<table>
<tr><th></th><th>Input Master Data Check</th><th>LS Dim Check</th></tr>
<tr><td>Format</td><td><code>{Table}.{Field}</code>, e.g. <code>In_ItemMaster.Item</code></td><td><code>[Dim].[Attribute]</code>, e.g. <code>[Item].[Item]</code></td></tr>
<tr><td>Checks against</td><td>Delta tables only (IN, or LSU in newer releases)</td><td>Existing tenant dimension data, downloaded by the DimDownload pipelines</td></tr>
<tr><td>Misses</td><td>Members created directly in the tenant</td><td>Members arriving in the same batch that are not loaded yet</td></tr>
</table>
<p>Combined, they cover both cases: a member that arrives in this batch's master file, or one that already exists in the tenant. That is why the rule is OR.</p>
<p>Typical use: on fact tables, check Item, Location, Account and Channel so orphan facts are rejected early with a clear reason, instead of failing at GraphCube upload.</p>`,
    tip: 'Explain why OR makes sense: new members come from the batch, existing ones from the tenant.'
  },
  't11-04': {
    s: 'The hierarchy check compares LSU parent-child relationships with the tenant\'s dimension hierarchy. Soft (the default) still loads failing rows but reports them as errors; hard rejects them. It is controlled by the EKG_LSU_HierarchyCheckType parameter.',
    a: `<ul>
<li>Enable per LSU table with <b>Hierarchy Check Required</b> in the Configurator.</li>
<li>At generation, EKG downloads the dimension\'s hierarchy levels from tenant metadata.</li>
<li>At run time, the check verifies each member\'s parents are consistent with that hierarchy.</li>
</ul>
<p><b>Soft</b>: records still load to the GraphCube, but are written as error records and sent to the SFTP error folder. The GraphCube itself may restructure the relationship; the DiffReportGen pipelines find such rows and report them.</p>
<p><b>Hard</b>: failing records are rejected and not loaded.</p>
<p>The choice is set at run time with <code>EKG_LSU_HierarchyCheckType</code> (Soft/Hard) in the EKG Batch Information param set.</p>
<p>Use hard where a wrong parent would distort planning (for example sales domain rollups) and the business prefers missing data to wrong data. Use soft while data quality is still being improved.</p>`,
    tip: 'Give the business framing: hard means "rather missing than wrong", soft means "load and report".'
  },
  't11-05': {
    s: 'User exits are hooks in the generated EKG code that call your own functions from a separately installed library. The four hook points are stagingQuery, joinQuery, preValidate and postValidate; returning None keeps the default behaviour.',
    a: `<table>
<tr><th>Hook</th><th>Function</th><th>Use it to</th></tr>
<tr><td><code>stagingQuery</code></td><td><code>custom_staging_query</code></td><td>Replace the SQL that selects source rows</td></tr>
<tr><td><code>joinQuery</code></td><td><code>custom_join_query</code></td><td>Replace the SQL that joins source tables for the target</td></tr>
<tr><td><code>preValidate</code></td><td><code>prevalidate_dataframe</code></td><td>Change the DataFrame before validations</td></tr>
<tr><td><code>postValidate</code></td><td><code>postvalidate_dataframe</code></td><td>Change the DataFrame after validations, before the write</td></tr>
</table>
<p>The generated code calls <code>execute_user_exit_code('preValidate', spark=..., target_table_dataframe=..., target_table_name=..., fields=...)</code>. Your function checks the table name and returns a DataFrame or query to override, or <code>None</code> to keep the default.</p>
<p><b>Why it matters:</b> custom logic lives in your own library (installed through Python Environment → Repos), so it survives pipeline regeneration and keeps core product code untouched.</p>`,
    tip: 'Stress the "return None for default" contract and that user exits survive regeneration.'
  },
  't11-06': {
    s: 'In prevalidate_dataframe, check the target table name and, if it matches, return a cleaned DataFrame — for example trimmed values and a filter on a business rule. For every other table, return None.',
    a: `<p>Example: the customer only wants USA regions loaded, and values arrive with stray spaces.</p>
<pre>from pyspark.sql.functions import col, trim, upper

def prevalidate_dataframe(spark, target_table_dataframe,
                          target_table_name, fields, **kwargs):
    if target_table_name == "In_RegionMaster":
        df = target_table_dataframe
        df = df.withColumn("Planning_Region",
                           upper(trim(col("Planning_Region"))))
        return df.filter(col("Planning_Region") == "USA")
    return None   # keep default behaviour for all other tables</pre>
<p><b>Steps to deploy:</b></p>
<ol>
<li>Commit the change to your user-exit repository.</li>
<li>Reinstall the library in Python Environment → Repos.</li>
<li>Rerun the IN pipeline and check the Delta table.</li>
</ol>
<p><b>Cautions:</b> the table name must match exactly (case matters: <code>In_RegionMaster</code> vs <code>IN_RegionMaster</code>). Filtered rows are dropped silently and do not appear in the error tables, so document the rule. Keep exits small and tested.</p>`,
    tip: 'Mention the exact-name trap and that filtered rows are not logged as errors.'
  },
  't11-07': {
    s: 'EKG writes error records as CSV files to the customer\'s SFTP error folder, organised by date, batch_id and entity, so the customer can fix their source data. The same records are in the error Delta tables for the support team.',
    a: `<p><b>Path pattern:</b> <code>&lt;root&gt;/ERROR/&lt;yyyyMMdd&gt;/&lt;batch_id&gt;/&lt;entity&gt;/part-00000-...csv</code></p>
<ul>
<li>The error folder comes from <code>EKG_Error_FolderPath</code> in the EKG Folder Information param set, and the Error data store in the deployment settings.</li>
<li>Files include the original columns plus the error field and reason, so the customer can correct and resend.</li>
<li>Utility pipelines (for example single error file generation) can combine them into one file per batch.</li>
</ul>
<p><b>Good practice:</b></p>
<ul>
<li>Agree with the customer who reads the folder and how fast they respond.</li>
<li>Send a summary email with error counts per table, with a link to the folder.</li>
<li>Keep error codes readable ("Mandatory Check Error", "Duplicate Record", "Master Data Check failed for Item").</li>
</ul>`,
    tip: 'Talk about the process around the files — who reads them and how fixes get resent — not just the folder path.'
  },
  't11-08': {
    s: 'Define a maximum error percentage per critical table, compute it from the error and batch statistics tables right after validation, and have a control pipeline fail or abort the batch with a clear email if any table breaches it. Non-critical tables only warn.',
    a: `<p>The SAP adapter model even has an <b>Error Threshold %</b> column per table, which shows the idea is standard.</p>
<ol>
<li><b>Agree thresholds</b> with the business: for example 0% for the item master key, 5% for forecasts, warn-only for reference data.</li>
<li><b>Measure</b> after IN/ODM: error rows ÷ total rows per table for the batch, from <code>IN_Error_Info</code> / <code>ODM_Error_Info</code> and <code>BatchDetailsNew</code>.</li>
<li><b>Decide</b> in a PySpark or Conditional step: breach on a critical table → raise an exception or take the abort branch; otherwise continue.</li>
<li><b>Notify</b>: email listing tables, counts, percentages and the batch_id.</li>
<li><b>Recover</b>: after the customer resends, rerun from the failed step.</li>
</ol>
<p>Store the thresholds in a param set so they can be tuned without code changes.</p>
<p>A manufacturing aftermarket project used a separate "error threshold" pipeline group in the weekly batch for exactly this.</p>`,
    tip: 'Mention putting thresholds in a parameter set so the business can tune them without a deployment.'
  },
  't11-09': {
    s: 'fix_column_mismatch makes the incoming DataFrame match the configured schema: it adds missing configured columns (as nulls) and drops columns that are not configured. The risk is that a new or renamed source column is dropped silently.',
    a: `<p>It runs at the start of the IN transformer, before validations.</p>
<p><b>Benefits:</b></p>
<ul>
<li>The pipeline does not crash when the customer adds or removes a column.</li>
<li>Downstream code always sees the same schema.</li>
</ul>
<p><b>Risks:</b></p>
<ul>
<li>A <b>new column</b> is dropped unless you add it to the IN table definition.</li>
<li>A <b>renamed column</b> looks like "old column missing" (filled with nulls, which may then fail the mandatory check) plus "new column dropped".</li>
<li>A source sending columns in a different case or with spaces may not match.</li>
</ul>
<p><b>Mitigation:</b></p>
<ul>
<li>Log or alert when columns are added or dropped (compare the file header to the fields list).</li>
<li>Agree a file contract and change process with the customer.</li>
<li>Watch for sudden spikes in mandatory-check errors, which often mean a renamed column.</li>
</ul>
<p>Generated code can pass a load type, such as Full Load, which affects how operation columns are handled.</p>`,
    tip: 'Connect a sudden jump in mandatory errors to a renamed source column — that is a realistic support insight.'
  },
  't11-10': {
    s: 'Take the batch_id, query IN_Error_Info and ODM_Error_Info grouped by table, field and reason, join back to the IN table on record_id to see the actual rows, and check Batch Analytics for the error percentages. Then decide whether it is a source data issue or a configuration issue.',
    a: `<ol>
<li><b>Size it</b>: Batch Analytics → Error Metrics, or:
<pre>SELECT table_name, error_field, error_reason, COUNT(*)
FROM in_error_info
WHERE batch_id = '&lt;batch_id&gt;'
GROUP BY 1, 2, 3
ORDER BY 4 DESC;</pre></li>
<li><b>See the rows</b>: join to the IN table on <code>record_id</code>, or look at rows with <code>is_valid = -2</code>.</li>
<li><b>Classify</b>:
<ul>
<li>Source issue (blank mandatory, bad date format, unknown item): send it back to the customer through the SFTP error files.</li>
<li>Configuration issue (wrong key, wrong data type, wrong date format, master data reference to the wrong table): fix in the Configurator and regenerate.</li>
<li>Timing issue (master data arriving after facts): fix the batch order or dependencies.</li>
</ul></li>
<li><b>Compare with earlier batches</b> to spot a sudden change, which often points to a changed source file.</li>
</ol>`,
    tip: 'Use the three-way classification — source, configuration, timing — it sounds structured and experienced.'
  }
});
