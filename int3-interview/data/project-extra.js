// Project Story page, extra sections: a row's journey, design decisions,
// anatomy of an EKG transformer, and the answer ladder (pitches + follow-ups).
// Generic on purpose: no client, tenant, account, schema or object names.
// All sample rows are made-up sample data. Sources are logged privately.
window.INT3_PROJECT_X = {

  // ---------------------------------------------------------------------------
  // 1. Follow one row from the source view to GraphCube and back
  // ---------------------------------------------------------------------------
  journey: {
    intro: `Follow one dealer inventory row through the layers. The tables below are <b>sample data</b> (Dealer D001, store S01, part P-1001), not real values. At each step, ask: what changed, who checked it, and where would I look if it went wrong? If you can walk an interviewer through this one row, you can explain the whole design.`,
    steps: [
      {
        layer: 'Source',
        title: 'Warehouse view → parquet files',
        what: `A query-list step builds one SQL query per source view (24 in the weekly batch) and saves the list to a param set. One PySpark pipeline then runs as an <b>iterator</b>: one run per view, all in parallel. Each run reads its view with the Spark Snowflake connector, first setting the session time zone to GMT and fixed timestamp formats, and overwrites its IN folder with parquet files. In the intra-day batch the inventory query also gets <code>WHERE dealer IN (...)</code>, holding only the dealers whose signal says they sent new data.`,
        table: {
          cols: ['DEALER', 'STORE', 'PART_NUMBER', 'INV_QTY', 'EXTRACT_TS'],
          rows: [
            ['D001', 'S01', 'P-1001', '12', '2026-03-07 05:00:00'],
            ['D001', '', 'P-1002', '5', '2026-03-07 05:00:00'],
            ['D001', 'S99', 'P-1003', '4', '2026-03-07 05:00:00'],
            ['D002', 'S01', 'P-1001', '7', '2026-03-07 05:00:00']
          ]
        },
        note: `Look in the pull pipeline's Task Logs (one entry per iteration) and the IN folder in the File Browser. Typical failures: key decryption, a view that changed its columns, or a view that returned 0 rows.`
      },
      {
        layer: 'IN',
        title: 'Light checks, flag added',
        what: `The IN step reads the parquet as text, lines up the columns with <code>fix_column_mismatch</code>, and adds two columns: <code>record_id</code> and <code>is_valid = 1</code>. It then checks data types and formats. In our project the IN layer was light on purpose: 27 of the 29 IN feeds had no mandatory field, so a blank store still passes here. Failed checks set <code>is_valid</code> to -1 (warning) or -2 (error) and add a row to <code>IN_Error_Info</code> with the batch id. The IN table is overwritten each weekly run.`,
        table: {
          cols: ['record_id', 'DEALER', 'STORE', 'PART_NUMBER', 'INV_QTY', 'is_valid'],
          rows: [
            ['<b>1</b>', 'D001', 'S01', 'P-1001', '12', '<b>1</b>'],
            ['<b>2</b>', 'D001', '', 'P-1002', '5', '<b>1</b>'],
            ['<b>3</b>', 'D001', 'S99', 'P-1003', '4', '<b>1</b>'],
            ['<b>4</b>', 'D002', 'S01', 'P-1001', '7', '<b>1</b>']
          ]
        },
        note: `Check <code>IN_Error_Info</code> for the batch id. A source that renames a column can slip through here, because the column fix fills missing columns instead of failing.`
      },
      {
        layer: 'ODM',
        title: 'Business rules and the real checks',
        what: `ODM reads only rows with <code>is_valid IN (1, -1)</code>. The checks run in a fixed order: mandatory, data type, format rules, master data, duplicates. For dealer inventory, five fields are mandatory (including dealer and store), and the store must exist in the location master. So row 2 fails mandatory and row 3 fails master data. Both are flagged -2, and their reasons go to <code>ODM_Error_Info</code>. Intra-day only: before inserting, the step deletes the existing ODM rows of the dealer-stores being refreshed. That makes the reload safe to repeat.`,
        table: {
          cols: ['record_id', 'DEALER', 'STORE', 'PART_NUMBER', 'is_valid', 'reason (in the error table)'],
          rows: [
            ['1', 'D001', 'S01', 'P-1001', '1', ''],
            ['2', 'D001', '', 'P-1002', '<b>-2</b>', '<b>mandatory field empty</b>'],
            ['3', 'D001', 'S99', 'P-1003', '<b>-2</b>', '<b>store not in location master</b>'],
            ['4', 'D002', 'S01', 'P-1001', '1', '']
          ]
        },
        note: `Look in <code>ODM_Error_Info</code> (error_field, error_reason, error_severity, batch_id). A sudden jump in rejects usually means master data arrived late or a source format changed.`
      },
      {
        layer: 'LSU',
        title: 'Reshape for the planning model',
        what: `LSU again reads only <code>is_valid IN (1, -1)</code>, so rows 2 and 3 stop here. It renames columns to the model's format: <code>[Dimension].[Attribute]</code> for members and plain names for measures. It hard-codes the version as CurrentWorkingView and builds the location key as dealer + "_" + store. Dimension LSU tables (parts, location) load before the fact tables that use them.`,
        table: {
          cols: ['[Version].[Version Name]', '[Item].[Item]', '[Location].[Location]', '[Time].[Day]', 'Dealer Inventory Quantity'],
          rows: [
            ['<b>CurrentWorkingView</b>', 'P-1001', '<b>D001_S01</b>', '<b>03/07/2026</b>', '12'],
            ['<b>CurrentWorkingView</b>', 'P-1001', '<b>D002_S01</b>', '<b>03/07/2026</b>', '7']
          ]
        },
        note: `The LSU Delta table is overwritten each weekly run. If a fact row refers to a part that is not in any dimension load, the GraphCube upload will reject it, so check the matching part-dimension LSU table first.`
      },
      {
        layer: 'GraphCube',
        title: 'Upload into the model',
        what: `A data-lake LSU pipeline writes the file. A Push connector then hands it to its GraphCube partner pipeline, whose upload node loads it (our LSU group had 122 such pairs). The node adds the <code>Fact.</code> or <code>Dimension.</code> prefix. Rows the model refuses go to a bad-records folder named by batch id and pipeline. Net-change nodes have "override with null" switched on, so a null really clears a cell.`,
        table: {
          cols: ['Upload check', 'Sample value'],
          rows: [
            ['Rows in the upload file', '2'],
            ['Accepted into the model', '2'],
            ['Rejected (written to the bad-records folder)', '0']
          ]
        },
        note: `Most upload nodes had a 240-minute timeout with 2-minute polling. If the node succeeds but numbers look wrong, open the bad-records folder for that batch before anything else.`
      },
      {
        layer: 'Post-load',
        title: 'Save, then procedures per dealer set',
        what: `After the uploads, an ExecuteQuery step runs <code>save()</code> and <code>RELEASE MEMORY</code>. A PySpark step then spreads the run's dealers round-robin over 5 sets. Each set is one iterator pipeline that chains 13 procedures (BOM explosion, consensus forecast, supply collaboration, exceptions, KPIs, dashboards), so the 5 sets run side by side. The weekly batch then runs the deletion-indicator loads. In the intra-day batch, procedures run only for the changed dealers, or are skipped.`,
        table: {
          cols: ['Dealer', 'row_num', 'set = ((row_num - 1) % 5) + 1'],
          rows: [
            ['D001', '1', '<b>1</b>'],
            ['D002', '2', '<b>2</b>'],
            ['D006', '6', '<b>1</b>']
          ]
        },
        note: `If planners say a KPI did not update, check this stage, not the load: one failed procedure in one set leaves those dealers' numbers stale.`
      },
      {
        layer: 'LSD',
        title: 'Copy of what was loaded, used next time',
        what: `LSD steps download data from GraphCube with IBPL into Delta tables. The next net-change run compares its new LSU result with this copy: <code>new EXCEPT copy</code> gives new or changed rows, and keys in the copy but missing from the new data become null rows. In the intra-day batch this download runs at the start of the run, filtered to the dealers being refreshed. The inventory version compares without the day column, then stamps the current day on the rows it sends.`,
        table: {
          cols: ['Key (Item | Location)', 'LSD copy (last load)', 'New LSU result', 'Net change sends'],
          rows: [
            ['P-1001 | D001_S01', '12', '15', '<b>15 (changed)</b>'],
            ['P-1002 | D001_S01', '5', '(missing)', '<b>null (deleted)</b>'],
            ['P-1001 | D002_S01', '7', '7', 'nothing']
          ]
        },
        note: `If net change sends nothing although the source changed, compare the LSD table with the new LSU table directly. A stale or failed download is the usual suspect.`
      }
    ],
    badRow: `<b>Follow row 2 (blank store, sample data).</b> The IN layer lets it through, because the store is not mandatory there. ODM's mandatory check sets <code>is_valid = -2</code> and appends a row to <code>ODM_Error_Info</code> with the record_id, the field, the reason, the severity and the batch id. The generated code overwrites the ODM table with the full validated data and then counts the -2 and -1 rows in it, so the bad row is most likely <b>kept and flagged, not dropped</b> <em class="uv">(inferred, verify)</em>. Our error report also joins the error table back to the layer table on record_id, which only works if the row is still there. The row never reaches GraphCube because every LSU query reads <code>WHERE is_valid IN (1, -1)</code>. After that: the error report writes the error details back to the warehouse for the source team, and the error-threshold step saves the valid-record count. If a feed has no valid rows, the null-out of last week's data is skipped, so GraphCube keeps the last good data. A <b>duplicate</b> takes a different path: the rule "Reject All Duplicates Except 1" keeps one copy and flags the rest, and our error report labels duplicate reasons as warnings. One trap: the row count written to <code>BatchDetailsNew</code> is taken <b>before</b> validation, so it includes bad rows. Reconcile with the error counts, not that number alone.`,
    deletedDealer: `<b>Three cases, three answers.</b> (1) <b>A row disappears from a weekly full feed</b>: before the weekly loads, null-out procedures clear the old values for the dealers being reloaded, then the fresh load fills them again. Each null-out sits behind a check that the new feed has more than zero valid rows, so an empty feed can't wipe the plan. (2) <b>A row disappears between intra-day runs</b>: inventory is refreshed per dealer-store. The ODM step deletes those dealer-stores' rows and inserts the new ones. Net change then sends the missing keys as nulls, and the upload node's "override with null" clears them in GraphCube. Open POs work differently: the ODM rows for the signalled dealers are appended (no delete step was found), and the PO net-change table is cleared per dealer with <code>MERGE ... WHEN MATCHED THEN DELETE</code> before the new rows go in. (3) <b>A dealer stops sending completely</b>: the signal check never lists them, so the intra-day batch never touches them. The weekly null-out only clears dealer-stores that are in this week's valid feed. So their old inventory <b>stays in GraphCube</b> until someone clears it on purpose. For members (parts, locations), we don't delete them: deletion-indicator loads set the Deletion Indicator to false for members still in the current data. How a vanished member gets true is not in the backup <em class="uv">(not in the source docs, verify)</em>.`
  },

  // ---------------------------------------------------------------------------
  // 2. Design decisions: problem, choice, alternative, honest trade-off
  // ---------------------------------------------------------------------------
  decisions: [
    {
      title: 'Polling before every batch, not just fixed schedules',
      problem: `The weekly batch and the 4-hourly intra-day batch write to the same tables and the same model. A fixed timer alone would start the intra-day run in the middle of the weekly load, and both would fight over the same data.`,
      choice: `Each timer starts a polling chain, not the batch. A global batch-status Delta table has one column per batch type. Each batch sets its column at start and clears it at the end. The poller reads the other columns: if the tenant is free it starts the batch through the Int3 API; if not, it sleeps and polls again, then aborts with a mail after the maximum number of attempts. Only the intra-day poller also aborts when its next scheduled run is too close.`,
      alternative: `Fixed timers with big time gaps, or one huge chain that runs every batch in sequence.`,
      tradeoff: `Safe, but not free. A batch can start late or be skipped (abort mails). If a batch fails and nobody clears its status column, every later batch waits and aborts until someone resets the table. And a manual Execute skips polling completely, so a person can still cause an overlap.`,
      ids: ['t12-02', 't19-03', 't20-01']
    },
    {
      title: 'Dealer-level delete-and-insert for intra-day inventory',
      problem: `Dealers send inventory at different times of day. A full reload every 4 hours would be slow, and it would re-process thousands of dealers who sent nothing new.`,
      choice: `A signal check finds the dealers with new data. Their codes go into the warehouse query and into a per-batch dealer-store list table. The merged IN + ODM step deletes those dealer-stores' ODM rows, then inserts the new ones. Running it twice gives the same result. Open POs are filtered by dealer the same way, but appended at ODM.`,
      alternative: `A full reload of every dealer, or a row-level <code>MERGE</code> on the full business key.`,
      tradeoff: `Much less data per run, and safe to repeat. The costs: it all depends on the dealer list for the right batch id. A dealer that stops sending is never cleared. Two overlapping runs can insert the same dealer twice. And inventory and PO now behave differently, which people must remember when they debug.`,
      ids: ['t12-04', 't19-10', 't20-10']
    },
    {
      title: 'Net change instead of pushing everything',
      problem: `Uploading every row on every intra-day run is slow, and a row that disappeared at the source would stay in the model, because a full push never sends "this row is gone".`,
      choice: `Net-change LSU steps compare the new result with the LSD copy of what GraphCube holds, using a full-row <code>EXCEPT</code>. Only new or changed rows are sent. Keys that disappeared are sent with null values, and the upload node's "override with null" clears them. Used for intra-day inventory and open POs, plus some dimensions.`,
      alternative: `A full push each run, or null-out of the whole slice followed by a full reload (what the weekly batch does).`,
      tradeoff: `Smaller uploads and real deletes. But it is harder to explain and to debug. It is only as good as the LSD copy: a stale or failed download means wrong or missing changes. Column order and types must match exactly on both sides. And the full-row compare itself costs Spark time.`,
      ids: ['t09-10', 't19-11', 't20-17']
    },
    {
      title: 'Tenant inactive and a full backup around the weekly batch',
      problem: `The weekly batch reloads most of the model and then runs heavy procedures. If planners work during that time, they see half-loaded data or overwrite values the batch is computing. And a bad load needs a way back.`,
      choice: `At the start, set the tenant inactive and take a full tenant backup. At the end, take a second backup, reset access control, then set the tenant active again. Both backups are named with the batch id, wait for completion, fail on partial success and have a 600-minute timeout. The batch runs early on Saturday.`,
      alternative: `Keep the tenant open and rely on timing alone, or back up only after the batch.`,
      tradeoff: `Clean data and a restore point, paid for in time and access. Users are locked out for the whole batch. The backups add run time. The FAQ warns that a backup started right after setting inactive can fail with 403 (add a 30–60 second delay). And if the batch fails midway, the tenant <b>stays inactive</b> until someone reactivates it.`,
      ids: ['t12-03', 't20-08', 't20-14']
    },
    {
      title: 'Source queries in one list, passed by param set',
      problem: `24 weekly source views. One pull pipeline per view, each with its SQL inside, means 24 copies of the connection and write code to keep in step.`,
      choice: `One Python step holds the query list (name, SQL, output folder). It fills in the forecast date window (24 months, or 25 when the monthly flag is set) and saves the list to a param set. One generic PySpark pull reads the list and runs once per view as an iterator. To change a feed, you change one entry. A dropped column was handled there with <code>CAST(NULL ...)</code> so the later layers still found it.`,
      alternative: `One pull pipeline per view with hard-coded SQL, or the generated warehouse connectors (which we kept, switched off with Skip).`,
      tradeoff: `One place to change, and all views pull in parallel. But it isn't pure configuration: the SQL still sits as text inside a Python step, so a typo only shows at run time, and the step must be republished after a change. One wrong entry can fail its iteration, and the whole list is only as readable as that one step.`,
      ids: ['t19-07', 't15-04', 't20-29']
    },
    {
      title: 'Flag bad rows with is_valid instead of dropping them',
      problem: `In SSIS you usually redirect bad rows to an error output and they leave the flow. But support needs to see the bad row next to its reason, for every batch, without re-running anything.`,
      choice: `Every row gets <code>record_id</code> and <code>is_valid</code> (1 valid, -1 warning, -2 error). The layer table is most likely written with the flagged rows still in it <em class="uv">(inferred, verify)</em>. The reasons are appended to the error table with the batch id. Every next layer reads only <code>is_valid IN (1, -1)</code>. Error reports join the two on record_id and go back to the source team.`,
      alternative: `Drop bad rows (or move them to a separate reject table) at each layer.`,
      tradeoff: `Easy to investigate and audit. But every reader must remember the filter: a custom query that forgets <code>is_valid IN (1, -1)</code> would load error rows. Tables carry rows nobody uses. And the batch-details row count is taken before validation, so it counts bad rows too.`,
      ids: ['t09-07', 't11-10', 't19-18']
    },
    {
      title: 'Dimensions before facts, with gate pipelines',
      problem: `A fact row needs its members (part, location) to exist in the model. Load the fact first and the upload rejects it with "member not found".`,
      choice: `Each subject area runs behind gate pipelines: dimension start/end, then fact start/end, and each fact gate waits for its own dimension end gate. Pure dimensions load first, between Disable plan and Enable plan. On top of that, 11 per-feed part loads add any part a fact uses that is missing from the part master, with placeholder attributes.`,
      alternative: `Load everything in parallel and fix rejected rows afterwards, or load one big dimension once and hope every fact's parts are in it.`,
      tradeoff: `Facts don't fail on unknown members. But the chain is longer and less parallel, and one failed dimension blocks every fact in its area. Placeholder parts also sit in the model with dummy attributes until the part master catches up, which planners may notice.`,
      ids: ['t09-18', 't19-13', 't13-12']
    },
    {
      title: 'An LSD copy of the last-loaded data for comparisons',
      problem: `Net change, deletion checks and reconciliation all need to know what the model holds right now, not what we think we sent last time.`,
      choice: `LSD pipelines download data from GraphCube with IBPL into Delta tables: 15 in the weekly batch, plus dealer-filtered net-change downloads at the start of each intra-day run. Net change compares against them, and the deletion-indicator loads and outbound feeds read them too.`,
      alternative: `Keep our own "last sent" table in the data lake and update it after each upload.`,
      tradeoff: `The comparison uses the model's real state, including changes made in the UI. The costs: extra download time and IBPL load on every run. A failed or stale download gives a wrong comparison. And an empty download would make every row look new <em class="uv">(inferred, verify)</em>.`,
      ids: ['t09-06', 't19-11', 't20-17']
    }
  ],

  // ---------------------------------------------------------------------------
  // 3. Anatomy of an EKG validation transformer
  // ---------------------------------------------------------------------------
  anatomy: {
    intro: `Almost every IN, ODM and LSU step in the project is the same generated PySpark template with different table names and a different fields list. Learn the 7 blocks once, and you can read any of the close to 200 IN, ODM and LSU steps in a minute. The example below is a short generic version of a real ODM dimension load.`,
    blocks: [
      { n: 1, name: 'READ', does: `Runs the staging query: reads the IN table, but only rows with <code>is_valid IN (1, -1)</code>. The <b>stagingQuery</b> hook can replace that query.`, ssis: 'OLE DB Source with a SQL command and a WHERE filter' },
      { n: 2, name: 'JOIN', does: `Combines the IN tables (often just one), casts every column and renames it to the target names. The <b>joinQuery</b> hook can replace it.`, ssis: 'Merge Join / Lookup, then Data Conversion and Derived Column' },
      { n: 3, name: 'RULES', does: `The <b>preValidate</b> hook: project rules on the whole dataframe (cleansing, defaults, extra columns). Then every row gets <code>record_id</code> and <code>is_valid = 1</code>.`, ssis: 'Script Component or Derived Column with business logic' },
      { n: 4, name: 'VALIDATE', does: `Five library checks in a fixed order: mandatory, data type, format rules, master data, duplicates. Each one flags rows and returns its own error rows. The fields list drives all of them.`, ssis: 'Conditional Split, Lookup with a no-match output, Sort with remove duplicates' },
      { n: 5, name: 'ERRORS', does: `Unions the five error sets, stamps the batch id and time, and <b>appends</b> them to <code>ODM_Error_Info</code> (or <code>IN_Error_Info</code>).`, ssis: 'Error outputs into a Union All, then an OLE DB Destination that appends to an error table' },
      { n: 6, name: 'WRITE', does: `Casts non-text columns to their final types, adds <code>ekg_add_delete_flag</code>, runs the <b>postValidate</b> hook, then <b>overwrites</b> the target Delta table.`, ssis: 'Execute SQL Task (TRUNCATE) followed by an OLE DB Destination with fast load' },
      { n: 7, name: 'AUDIT', does: `Logs the total, warning and error counts, and inserts one row into <code>BatchDetailsNew</code>: batch id, pipeline, table, row count, task start and end.`, ssis: 'Row Count transformation plus an Execute SQL Task that inserts into an audit table' }
    ],
    code: `# ODM_Entity - generic EKG validation transformer (simplified)
# hook(...) stands for execute_user_exit_code(...): returns None unless overridden
spark.sql("use ekg_schema_{{o9.tenantname}}")
start = now()

# [1 READ] only valid and warning rows from the IN layer
q = hook("stagingQuery", source="IN_Entity", target="ODM_Entity")    # hook 1
spark.sql(q or "SELECT ... FROM IN_Entity WHERE is_valid IN (1, -1)").createOrReplaceTempView("IN_Entity_temp")

# [2 JOIN] combine IN tables, cast and rename to ODM columns
j = hook("joinQuery", sources=["IN_Entity"], target="ODM_Entity")   # hook 2
df = spark.sql(j or "SELECT CAST(KEY_1 AS String) AS KEY_1, ... FROM IN_Entity_temp")

# [3 RULES] project rules, then add the tracking columns
df = hook("preValidate", df, fields) or df                           # hook 3
df = df.withColumn("record_id", monotonically_increasing_id()).withColumn("is_valid", lit(1))

# [4 VALIDATE] each check flags rows and returns its error rows
d1, e1 = validate_mandatory_columns(df, fields)
d2, e2 = validate_column_datatypes(d1, fields)
d3, e3 = validation_parser(d2, fields)             # formats, allowed values
d4, e4 = validate_master_data_check(d3, fields)    # key exists in master table?
d5, e5 = validate_duplicate_data(d4, fields, action="Reject All Duplicates Except 1")

# [5 ERRORS] one error set per run, appended with the batch id
errs = e1.union(e2).union(e3).union(e4).union(e5).withColumn("batch_id", lit("{{batch.batch_id}}"))
errs.write.mode("append").saveAsTable("ODM_Error_Info")

# [6 WRITE] final types, last hook, replace the table
out = hook("postValidate", d5, fields) or d5                         # hook 4
out.write.mode("overwrite").saveAsTable("ODM_Entity")

# [7 AUDIT] counts to the log, one stats row (row count taken before validation)
log(total=out.count(), warn=count(is_valid == -1), error=count(is_valid == -2))
spark.sql("INSERT INTO BatchDetailsNew VALUES ('{{batch.batch_id}}', ..., 'ODM_Entity', df_row_count, ...)")`,
    checklist: [
      ['Which rows does it read, from which table?', 'The default staging query and its WHERE clause, and whether stagingQuery is overridden'],
      ['Has a hook been overridden?', 'Custom exit code at the top of the transformer, or the user-exit library for this target table (it lives in the Python environment, not in the pipeline backup)'],
      ['Which rules run on which columns?', 'The fields list: isKey, mandatory, datatype, masterDataCheckColumnName, dataValidation, dateTimeFormat'],
      ['Where do the bad rows go?', 'The error table for this batch id, and the is_valid values in the target table'],
      ['How is the target written?', 'The write mode (overwrite or append), any DELETE or MERGE before it, and the BatchDetailsNew insert'],
    ],
    fields: {
      cols: ['Key', 'Meaning'],
      rows: [
        ['name / fieldPosition', 'Column name and its position in the target table'],
        ['isKey', 'Part of the business key. Used by the duplicate check; our net-change code also takes its key columns from it'],
        ['mandatory', 'Empty value → row flagged as an error. Rare in our IN layer, common in ODM (28 of 35 ODM steps)'],
        ['datatype', 'String, Integer, Number, Datetime or Boolean. Checked in block 4, cast in block 6'],
        ['dateTimeFormat', 'Expected date pattern, e.g. yyyy-MM-dd HH:mm:ss. Watch for patterns like yyyy-mm-dd, where mm means minutes (a few of these were in the backup)'],
        ['masterDataCheckColumnName', 'Lookup target as TABLE.COLUMN, e.g. ODM_Location.STORE_CODE. A value not found there → error'],
        ['dimCheckColumnName / dimCheckDeltaTableName', 'The "LS dimension check": look the value up in a dimension downloaded from the model'],
        ['dataValidation', 'A Spark SQL condition the row must meet, e.g. lower(FLAG) in ("y","n")'],
        ['customValidation / lookupList / foreignKeyTable', 'Further rule slots. All empty in the example step; exact behaviour not described in the source docs <em class="uv">(not in the source docs, verify)</em>']
      ]
    },
    ssis: [
      ['Package', 'Pipeline'],
      ['Control flow precedence constraints', 'Event triggers between pipelines (All = wait for every upstream, Any = first one)'],
      ['Data Flow Task', 'PySpark transformer'],
      ['Connection manager', 'Data store, plus a param set for the connection options'],
      ['Project / package parameters, environments', 'Runtime param sets, updated at run time by Python steps'],
      ['SQL Agent job schedule', 'Timer trigger (cron, UTC) on the first pipeline'],
      ['Foreach Loop container', 'Iterator (one run per list entry, in parallel)'],
      ['Execute Package Task', 'ExecuteAPI step that starts another pipeline through the Int3 API'],
      ['Execute SQL Task calling a stored procedure', 'ExecuteQuery step running an IBPL procedure'],
      ['Lookup with a no-match output', 'Master data check'],
      ['Error output redirect', 'is_valid flag plus a row in the error table'],
      ['Audit table / SSISDB catalog reports', 'BatchDetailsNew, error tables and Monitor Logs']
    ]
  },

  // ---------------------------------------------------------------------------
  // 4. Answer ladder: 30 seconds → 2 minutes → follow-ups by area
  // ---------------------------------------------------------------------------
  ladder: {
    short: `I worked on an o9 Integration 3.0 project for a manufacturing aftermarket planning business. We loaded dealer inventory, open orders, bills of material, parts and demand from a cloud data warehouse into the o9 planning model, using the EKG layers: IN for checks, ODM for business rules, LSU to shape data for the model. There was a weekly full batch, an intra-day batch for changed dealers only, and twice-daily outbound feeds. My part was [your role].`,
    long: [
      `<b>Context.</b> I worked on an o9 Integration 3.0 implementation for a manufacturing aftermarket planning business. Planners use o9 to see dealer inventory, open orders and demand, spot supply risk, and collaborate with dealers. My role was [your role, team size, years].`,
      `<b>Sources.</b> The data came from a cloud data warehouse. A query list in a param set drove one PySpark pull that ran once per source view, 24 views in the weekly batch, all in parallel, written as parquet into the data lake.`,
      `<b>Layers.</b> We used the EKG framework. The IN layer did light type and format checks and flagged each row with is_valid. ODM applied the real business rules: mandatory keys, master data lookups, duplicates, date buckets. LSU reshaped the data into the model's dimension and fact format, dimensions first, and pushed it to GraphCube.`,
      `<b>Batches.</b> A weekly full batch on Saturday morning, an intra-day batch every four hours that refreshes only the dealers that sent new inventory or open orders, a monthly process, and outbound feeds twice a day. Polling on a shared status table stops two batches from overlapping.`,
      `<b>After the load.</b> We saved the model, then ran 13 post-load procedures in five parallel dealer sets: BOM explosion, forecasts, supply collaboration, exceptions, KPIs and dashboards. Intra-day loads use net change against a download of what the model already holds.`,
      `<b>Operations.</b> Error tables and error reports per batch, error-threshold steps that protect last week's data, reconciliation counts, failure mails, and a clear rerun procedure. [One thing you fixed or improved, with a result.]`
    ],
    layers: [
      {
        topic: 'Sources & pull',
        followups: [
          { q: 'How did you read from the warehouse?', a: `In PySpark, with the Spark Snowflake connector and key-pair authentication. The key and passphrase sat in protected system values, and the code decrypted the key in memory. Each run first set the session time zone to GMT and fixed timestamp formats, so the IN layer always got the same text format.`, ids: ['t19-06', 't15-01'] },
          { q: 'Why one pull pipeline for 24 views?', a: `Because the only thing that differs per view is the query and the output folder. A Python step builds that list and saves it to a param set, and one iterator pipeline runs once per entry, in parallel. Adding a feed means adding one entry, not a new pipeline.`, ids: ['t15-04', 't19-07'] },
          { q: 'How did you know a source was stale?', a: `A signal check before the pull compared each view's refresh time with the last batch, only for feeds due that day. In the weekly batch it writes a history row and mails the stale list, but does not stop the batch. In the intra-day batch the same idea picks which dealers to load.`, ids: ['t19-05', 't20-03'] }
        ]
      },
      {
        topic: 'IN / ODM validation',
        followups: [
          { q: 'What is the difference between IN and ODM checks?', a: `IN is light: data types and formats, and in our project almost no mandatory fields. ODM does the business checks in a fixed order: mandatory, data type, format rules, master data, duplicates. Both flag rows with is_valid and write reasons to their error tables.`, ids: ['t19-08', 't19-09'] },
          { q: 'What happens to a rejected row?', a: `It gets is_valid = -2 and a row in the error table with the field, reason and batch id. The next layer reads only 1 and -1, so it never reaches the model. Error reports join the error table back to the data and send the details to the source team.`, ids: ['t09-07', 't11-10'] },
          { q: 'Where did you put custom logic?', a: `In the four user-exit hooks: stagingQuery, joinQuery, preValidate and postValidate. Each receives the batch id and batch category, so one exit can behave differently for weekly and intra-day runs. The intra-day dealer delete, for example, lives in a hook.`, ids: ['t11-05', 't19-09'] }
        ]
      },
      {
        topic: 'LSU & net change',
        followups: [
          { q: 'How does your net change work?', a: `The LSU step compares the new result with an LSD download of what GraphCube holds, using a full-row EXCEPT. New and changed rows are sent. In the intra-day versions, keys that disappeared are sent as nulls, and the upload node's "override with null" clears them.`, ids: ['t19-11', 't09-10'] },
          { q: 'Why does one part master feed so many LSU pipelines?', a: `About 16 LSU loads reference it. One is the main item load. About 11 others take the parts one fact uses and add any that are missing from the master, with placeholder attributes. So a fact never fails on an unknown part.`, ids: ['t19-13', 't09-09'] }
        ]
      },
      {
        topic: 'GraphCube load & post-load',
        followups: [
          { q: 'How does a file get into GraphCube?', a: `A data-lake LSU pipeline builds the file, and a Push connector hands it to its GraphCube partner pipeline, whose upload node loads it. The node adds the Fact. or Dimension. prefix, and rejected rows go to a bad-records folder per batch and pipeline.`, ids: ['t13-06', 't20-07'] },
          { q: 'How did you run heavy procedures faster?', a: `A PySpark step spread the dealers round-robin over 5 sets. Each set is one iterator pipeline that chains 13 procedures over its dealer groups, so the 5 sets run side by side. Before that we ran save() and RELEASE MEMORY.`, ids: ['t19-15', 't12-06'] },
          { q: 'How did you clear old data before a reload?', a: `About 30 null-out and copy-last-cycle steps, each a procedure or scope that nulls measures for the current version and the dealers being reloaded. Each sits behind a check that the new feed has more than zero valid rows, so an empty feed can't wipe the plan.`, ids: ['t13-08', 't19-12'] }
        ]
      },
      {
        topic: 'Batch control & scheduling',
        followups: [
          { q: 'How did batches start?', a: `Five UTC timers: weekly on Saturday, intra-day every four hours, outbound twice a day, midnight on the 1st, and a 10-minute failure check that was switched off in pre-prod. The timers start polling. Stages then chain by events, and some by API calls.`, ids: ['t19-04', 't05-10'] },
          { q: 'How did you stop overlaps?', a: `A global batch-status table with one column per batch type. Each poller reads the others before starting. If busy, it waits and polls again, then aborts with a mail. The intra-day poller also aborts when its next run is too close.`, ids: ['t19-03', 't12-02'] },
          { q: 'How did the monthly process start?', a: `A timer at midnight on the 1st checks that it is a weekday and writes a month-first-day flag to the batch-status table. The timer's own parameter step is switched off. The next intra-day run sees the flag and runs the month-first-day rollover first.`, ids: ['t19-16', 't20-09'] }
        ]
      },
      {
        topic: 'Support & recovery',
        followups: [
          { q: 'The weekly batch failed in the middle. What do you do?', a: `Find the failed pipeline from the failure mail or Monitor Logs and read the Task Logs. Fix the cause, republish if code changed, then rerun. The batch id stays the same. If a downstream "All" trigger doesn't fire, execute the next pipeline by hand. Finally make sure the end steps run, including setting the tenant active.`, ids: ['t20-02', 't20-08'] },
          { q: 'A planner says a dealer\u2019s inventory is missing. How do you check?', a: `Was the dealer in the intra-day dealer list (signal check)? Did the pull return rows for it? Were they rejected in ODM (error table for that batch)? Did net change send them, and did the upload reject them (bad-records folder)? Each layer has a table to look at, so you narrow it down quickly.`, ids: ['t20-06', 't09-15'] }
        ]
      }
    ]
  }
};
