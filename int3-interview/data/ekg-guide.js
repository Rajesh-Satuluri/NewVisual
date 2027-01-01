// How EKG works: guide page content (Configurator + Deployment tenant)
window.INT3_EKG_GUIDE = {
 "intro": "EKG is a <b>code generator with a runtime library</b>. You describe tables, fields, validations and mappings in the <b>Configurator tenant</b>; the <b>Deployment tenant</b> pulls that spec and generates Delta tables and Int3 pipelines from it. After that, Int3 moves the data and EKG is out of the picture until the next change. This page ties the 4.1 to 4.4 questions together.",
 "diagram": {
  "left": {
   "title": "EKG Configurator tenant",
   "sub": "Design time: what the data should look like",
   "nodes": [
    {
     "id": "cfg-model",
     "name": "Model Explorer",
     "sub": "Tables & fields (Tasks 1 to 2)",
     "detail": "Tables Included / Fields Included reports. Per field: Data Type, IsKey, Position, Mandatory, Lookup List, Data Validation, Input Master Data Check, LS Dim Check. Per table: Duplicate Data Handling. Custom fields need a Field ID prefix first (Task 18).",
     "ids": [
      "t10-01",
      "t10-04",
      "t10-12"
     ]
    },
    {
     "id": "cfg-val",
     "name": "Validations",
     "sub": "Task 3",
     "detail": "Duplicate Data Handling (IN and ODM only, based on IsKey), Mandatory, Master Data Check (Delta tables) or LS Dim Check (tenant dimensions; the two combine as OR), Hierarchy Check for LSU tables (soft or hard).",
     "ids": [
      "t10-05",
      "t11-01",
      "t11-03",
      "t11-04"
     ]
    },
    {
     "id": "cfg-map",
     "name": "Data Mappings",
     "sub": "Raw-IN and field-level (Tasks 4 to 5)",
     "detail": "Raw-IN: which file (type, delimiter, source, filter clause) feeds which IN table. Field level: Source Field Mapping, Source Table, Where Clause Filter, Distinct, Group By, and Union (1 = one source, 2 or more = UNION of several sources).",
     "ids": [
      "t10-06",
      "t10-07"
     ]
    },
    {
     "id": "cfg-batch",
     "name": "Dataflow Control",
     "sub": "Batches & dependencies (Task 6)",
     "detail": "Batch Types (e.g. daily, weekly), Generate Default pipeline for each table, Generate Pipeline Dependency (upstream and downstream). These become the event dependencies between IN, ODM and LSU pipelines.",
     "ids": [
      "t10-04"
     ]
    },
    {
     "id": "cfg-pub",
     "name": "Publish Project",
     "sub": "Task 7",
     "detail": "Validates the whole project (Error / Warning / Info). Errors must be fixed; warnings can be ignored. Only a published project can be deployed. Produces the project metadata the Deployment tenant pulls (the tutorial shows a \"JSON and API doc\").",
     "ids": [
      "t10-08",
      "t37-03"
     ]
    }
   ]
  },
  "mid": {
   "title": "The handover",
   "crosses": [
    "The published project spec (tables, fields, validations, mappings, batches, dependencies)",
    "Pulled by the Deployment tenant using <b>Project Name + Implementer's Key</b>",
    "Time Master settings, when you use the Time Generation utility"
   ],
   "never": [
    "Data: the Configurator holds sample data only",
    "Secrets: datastore passwords and the Tenant API key are entered in the Deployment tenant",
    "Your hand-built pipelines (the CAT_* groups), user-exit code and param set values"
   ],
   "ids": [
    "t37-02",
    "t37-03",
    "t37-12"
   ]
  },
  "right": {
   "title": "EKG Deployment tenant",
   "sub": "Build & run time: where the pipelines live",
   "nodes": [
    {
     "id": "dep-set",
     "name": "Settings & Keys",
     "sub": "Task 8",
     "detail": "Project Name, datastore names (SFTP, Error, ADLS, S3, GCS, Snowflake), Tenant URL (no trailing slash), Publish Mode (Group / Workspace / None, blank = None), Implementer Key and the Tenant API key (shown only once).",
     "ids": [
      "t37-02",
      "t37-04",
      "t37-10",
      "t37-17"
     ]
    },
    {
     "id": "dep-diag",
     "name": "Environment Diagnostics",
     "sub": "Task 9",
     "detail": "7 checks: Python environment, seed data, Tenant URL + API key, Implementer Key + Project Name, datastore connectivity, Int3 pipeline group API, Int3 pipeline API. Run again after every fix.",
     "ids": [
      "t10-10",
      "t37-07",
      "t37-17"
     ]
    },
    {
     "id": "dep-inst",
     "name": "Instantiate Delta Tables",
     "sub": "Task 10.1",
     "detail": "Creates the <code>in_*</code>, <code>odm_*</code>, <code>lsu_*</code> tables and EKG system tables (batchdetails, error tables) in <code>ekg_schema_&lt;tenant&gt;</code>. Incremental Create or Delete & Recreate. Heavy weight (unchecked) or Medium weight plugin mode.",
     "ids": [
      "t37-08",
      "t37-09",
      "t37-14"
     ]
    },
    {
     "id": "dep-gen",
     "name": "Generate Int 3.0 Pipelines",
     "sub": "Task 10.2",
     "detail": "Writes one pipeline per table per layer, with a generated PySpark transformer that calls <code>diref_lib</code> and the four user-exit hooks. Groups: EKG_IN, EKG_ODM, EKG_LSU, Initiator, DimDownload, DiffReportGen (Utilities is imported as a package).",
     "ids": [
      "t37-05",
      "t37-08",
      "t37-15"
     ]
    },
    {
     "id": "dep-run",
     "name": "Publish & run",
     "sub": "Tasks 11 to 17",
     "detail": "Check the Instantiation Logs, publish the groups (automatic with Publish Mode = Group), set the batch and folder param sets, then start the batch: GenBatchDetails → BatchInitiator → IN → ODM → LSU via event dependencies.",
     "ids": [
      "t37-06",
      "t37-11",
      "t37-18"
     ]
    }
   ]
  }
 },
 "mapIntro": "Each Configurator setting ends up as a specific line in the generated transformer. The code column is from your real <code>ODM_Validate_ODM_DimPart</code> (and other transformers where noted). The sources confirm that the <code>fields</code> list is the field metadata configured in EKG.",
 "map": [
  [
   "Fields Included: Data Type, IsKey, Mandatory, Position, Lookup List, Data Validation, master data / LS dim check, date format",
   "<code>fields = [{'name': 'PART_NUMBER', 'isKey': True, 'mandatory': True, 'datatype': 'String', 'fieldPosition': 1, ...}]</code>",
   "DimPart: 13 fields, PART_NUMBER is the only key; CPRO_TYPE is the other mandatory field.",
   [
    "t10-05",
    "t11-01"
   ]
  ],
  [
   "Field-level mapping, one source table (Union = 1)",
   "<code>SELECT CAST(u.`PART_NUMBER` AS String) AS `PART_NUMBER`, ... FROM In_DimPart AS u WHERE u.is_valid IN (1, -1)</code>",
   "The staging query reads only rows that passed (1) or warned (-1) in IN. Errors (-2) never reach ODM.",
   [
    "t10-07",
    "t09-07"
   ]
  ],
  [
   "Field-level mapping: Union, Where Clause Filter, Group By, Distinct",
   "The <code>joinQuery</code> default (<code>Select CAST(...) FROM In_DimPart_temp</code>); a UNION, WHERE or GROUP BY appears here when configured",
   "DimPart is one-to-one, so the join query is a plain select. <em class=\"uv\">(not in the source docs, verify)</em>",
   [
    "t10-07"
   ]
  ],
  [
   "Mandatory ticked",
   "<code>validate_mandatory_columns(spark, input_001, 'ODM_DimPart', fields = fields)</code>",
   "Rows with a null PART_NUMBER or CPRO_TYPE go to the error dataframe.",
   [
    "t11-01"
   ]
  ],
  [
   "Data Type (and date format)",
   "<code>validate_column_datatypes(...)</code> then the cast loop using <code>datatype_mapping</code>",
   "Your project sets <code>'yyyy-MM-dd'</code> on 26 fields. ODM_FactDealerCompFcst has <code>'yyyy-mm-dd'</code> on SUBMISSION: in Spark patterns <code>mm</code> means minutes, so that format looks wrong. <em class=\"uv\">(inferred from the backup, verify)</em>",
   [
    "t11-01"
   ]
  ],
  [
   "Data Validation (a SQL condition)",
   "<code>validation_parser(spark, o9_datatype, ...)</code>",
   "Used 4 times in your project, e.g. <code>lower(BACKORDER_FLAG) in (\"y\",\"n\")</code> in the Frequent Dealer Open PO pipelines.",
   [
    "t10-05"
   ]
  ],
  [
   "Input Master Data Check ({Table}.{Field}) / LS Dim Check ([Dim].[Attribute])",
   "<code>validate_master_data_check(spark, data = o9_parser, ...)</code>",
   "Master data checks: <code>ODM_LOCATION.DEALER_ENTERPRISE_CODE</code> (19 fields), <code>ODM_SalesDomain.Ship_To</code> (12). One LS dim check: <code>[Supplier].[Supplier Location]</code>.",
   [
    "t11-03",
    "t09-18"
   ]
  ],
  [
   "Duplicate Data Handling (IN and ODM tables)",
   "<code>validate_duplicate_data(..., action='Reject All Duplicates Except 1', ...)</code>",
   "40 transformers in your project use Reject All Duplicates Except 1. The doc lists Ignore, Ignore with Warning, Reject All Except 1 and Reject All.",
   [
    "t11-02",
    "t11-14"
   ]
  ],
  [
   "Hierarchy Check (LSU tables)",
   "<code>validate_hierarchy(spark, lsu_data = joined_table, dimension_name = 'Equipment', ..., check_type='{{batch.EKG_LSU_HierarchyCheckType}}')</code>",
   "28 LSU transformers. The type comes from the EKG Batch Information param set (Soft in your project).",
   [
    "t11-04"
   ]
  ],
  [
   "Error Datastore Name (Deployment settings) and the error tables",
   "<code>error_df.write.format('delta').mode('append').saveAsTable('ODM_Error_Info')</code>",
   "Errors are appended with <code>batch_id</code> and <code>log_timestamp</code>; the good rows overwrite <code>ODM_DimPart</code>.",
   [
    "t09-08",
    "t11-07"
   ]
  ],
  [
   "User exits (Task 16): 4 hooks from the <code>ekg_user_exits_lib</code> library",
   "<code>execute_user_exit_code('stagingQuery' | 'joinQuery' | 'preValidate' | 'postValidate', ...)</code>",
   "Your code calls preValidate and postValidate 285 times each, stagingQuery 212 and joinQuery 215. Each returns None unless a custom function is registered, so the default line runs.",
   [
    "t11-05",
    "t11-06"
   ]
  ],
  [
   "Batch settings",
   "<code>lit('{{batch.batch_id}}')</code> and the <code>INSERT INTO BatchDetailsNew ...</code> at the end",
   "Every run writes one audit row per transformer: batch ID, table, row count, start and end time.",
   [
    "t09-12",
    "t09-08"
   ]
  ]
 ],
 "timelineIntro": "The tutorial's 22 tasks in order. The first 7 happen in the Configurator, the rest in the Deployment tenant.",
 "timeline": [
  {
   "tenant": "C",
   "n": 1,
   "title": "Customer & project setup",
   "click": "Setup → Project",
   "creates": "A project, its Project Name and Implementer's Key",
   "check": "You will need both names for Task 8"
  },
  {
   "tenant": "C",
   "n": 2,
   "title": "Include / exclude tables and fields",
   "click": "Model Explorer → Table List",
   "creates": "The list of tables and fields in scope",
   "check": "Excluded fields never appear in the generated code"
  },
  {
   "tenant": "C",
   "n": 3,
   "title": "Field validations",
   "click": "Fields Included / Tables Included",
   "creates": "Mandatory, duplicate handling, master data and hierarchy checks",
   "check": "These become the diref_lib calls (see the map above)"
  },
  {
   "tenant": "C",
   "n": 4,
   "title": "Raw-IN mappings",
   "click": "Data Mappings → Raw-IN",
   "creates": "File → IN table mappings (type, delimiter, source, filter)",
   "check": "The file name and source must match what actually arrives"
  },
  {
   "tenant": "C",
   "n": 5,
   "title": "Field-level mappings",
   "click": "Data Mappings → Field Level Mappings",
   "creates": "IN → ODM and ODM → LSU column mappings, Union, filters, Group By",
   "check": "A typo in Source Field Mapping fails publishing (Mapping Validation)"
  },
  {
   "tenant": "C",
   "n": 6,
   "title": "Setup batch",
   "click": "Dataflow Control → Batches / Pipelines",
   "creates": "Batch types, one pipeline per table, and the dependencies",
   "check": "Check upstream and downstream in the Pipeline Dependency view"
  },
  {
   "tenant": "C",
   "n": 7,
   "title": "Publish project",
   "click": "Pipeline Dependency → Publish Project",
   "creates": "Validated project metadata that Deployment can pull",
   "check": "Configuration Error view: fix errors, ignore only warnings"
  },
  {
   "tenant": "D",
   "n": 8,
   "title": "Deployment settings",
   "click": "EKG Deployment → Setup → Settings",
   "creates": "Project link, datastore names, Tenant URL, Publish Mode, keys",
   "check": "No trailing slash on the URL; the API key is shown once"
  },
  {
   "tenant": "D",
   "n": 9,
   "title": "Environment diagnostics",
   "click": "Settings → Environment Diagnostics",
   "creates": "A summary of 7 checks",
   "check": "All 7 must say Success before you generate"
  },
  {
   "tenant": "D",
   "n": 10,
   "title": "Instantiate tables, then generate pipelines",
   "click": "Settings → Instantiate Delta Table → Generate Int 3.0 Pipelines",
   "creates": "Delta tables in ekg_schema_<tenant>, then the pipeline groups",
   "check": "Notifications o9EKGInstantiateModels and o9EKGGeneratePipelines"
  },
  {
   "tenant": "D",
   "n": 11,
   "title": "Inspect instantiation logs",
   "click": "Setup → Instantiation Logs",
   "creates": "Counts per layer: New, Intact, Modified, Failed",
   "check": "Failed must be 0; Modified should match what you changed"
  },
  {
   "tenant": "D",
   "n": 12,
   "title": "Scheduling view",
   "click": "Integrations → Scheduling Info",
   "creates": "Grid, Event (lineage) and Calendar views",
   "check": "Use the Event view to get the run order"
  },
  {
   "tenant": "D",
   "n": 13,
   "title": "Execute pipelines",
   "click": "Param Sets, then the Initiator group",
   "creates": "Batch ID and folder param sets, then GenBatchDetails → BatchInitiator",
   "check": "An unpublished ODM pipeline silently never runs"
  },
  {
   "tenant": "D",
   "n": 14,
   "title": "Monitor logs",
   "click": "Integrations → Monitor Logs",
   "creates": "Run history and task logs",
   "check": "See module 3.6 for reading the logs"
  },
  {
   "tenant": "D",
   "n": 15,
   "title": "Check the data",
   "click": "Data Explorer → ekg_schema_<tenant>",
   "creates": "in_ / odm_ / lsu_ tables and the dimension reports",
   "check": "Compare row counts with BatchDetailsNew"
  },
  {
   "tenant": "D",
   "n": 16,
   "title": "Customize with user exits",
   "click": "The ekg_user_exits_lib package",
   "creates": "Custom functions for the 4 hooks",
   "check": "Custom logic lives outside the generated code, so it survives regeneration"
  },
  {
   "tenant": "D",
   "n": 17,
   "title": "Inspect validation errors",
   "click": "Error tables / error files",
   "creates": "Rejected rows with the reason",
   "check": "is_valid -2 = error, -1 = warning"
  },
  {
   "tenant": "B",
   "n": 18,
   "title": "Add a custom attribute",
   "click": "Configurator, then Deployment",
   "creates": "A new field through IN, ODM and LSU",
   "check": "Needs the custom field prefix first"
  },
  {
   "tenant": "B",
   "n": 19,
   "title": "Mapping through a join",
   "click": "Field Level Mappings",
   "creates": "A many-to-one mapping",
   "check": "Check the generated join query"
  },
  {
   "tenant": "B",
   "n": 20,
   "title": "Incremental generation",
   "click": "Deployment → Incremental Create (both steps)",
   "creates": "Only the new or changed tables and pipelines",
   "check": "New pipeline appears in its group, e.g. EKG_LSU"
  },
  {
   "tenant": "B",
   "n": 21,
   "title": "Batch analytics",
   "click": "Batch Analytics dashboards",
   "creates": "Run statistics per batch",
   "check": "Source: batchdetails tables"
  },
  {
   "tenant": "B",
   "n": 22,
   "title": "Time Master utility",
   "click": "Configurator settings → Deployment pipelines",
   "creates": "The Time Generation pipelines and the calendar",
   "check": "Your project has the EKG_Time_Generation group"
  }
 ],
 "changeIntro": "Worked example: the business wants a new part attribute, <code>VELOCITY_INDICATOR</code>, in the planning model. It already exists in your DimPart code, so you can see exactly what the generator produced for it.",
 "change": [
  {
   "where": "Configurator",
   "title": "Add the field",
   "what": "Model Explorer → In_DimPart → Add Fields. Set the name, Data Type String, IsKey off, Mandatory off. Repeat for ODM_DimPart and the LSU table(s) that need it.",
   "code": "",
   "wrong": "Forgetting one layer. The field then stops at that layer and the planner never sees it."
  },
  {
   "where": "Configurator",
   "title": "Map it",
   "what": "Raw-IN: make sure the source file or Snowflake query has the column. Field Level Mappings: map In_DimPart.VELOCITY_INDICATOR → ODM_DimPart, then ODM → LSU.",
   "code": "",
   "wrong": "A typo in Source Field Mapping. Publishing fails with a Mapping Validation error, which is the good outcome."
  },
  {
   "where": "Configurator",
   "title": "Publish the project",
   "what": "Publish Project. Fix errors in the Configuration Error view; ignore warnings only if you understand them.",
   "code": "",
   "wrong": "Thinking the change is live now. Nothing in the Deployment tenant has changed yet."
  },
  {
   "where": "Deployment",
   "title": "Instantiate Delta tables (Incremental Create)",
   "what": "Adds the column to in_dimpart, odm_dimpart and the LSU table. The Instantiation Log should show Modified for those tables and Intact for the rest.",
   "code": "",
   "wrong": "Choosing Delete & Recreate on a live tenant: it drops and recreates every table and pipeline."
  },
  {
   "where": "Deployment",
   "title": "Generate pipelines (Incremental Create)",
   "what": "The generated transformers now contain the new column in three places.",
   "code": "CAST(u.`VELOCITY_INDICATOR` AS String) AS `VELOCITY_INDICATOR`      -- staging query\nCAST(VELOCITY_INDICATOR AS String) AS `VELOCITY_INDICATOR`          -- join query\n{'name': 'VELOCITY_INDICATOR', 'isKey': False, 'mandatory': False,\n 'datatype': 'String', 'fieldPosition': 13, ...}                  -- fields list",
   "wrong": "Hand edits made directly in a generated transformer are overwritten here, unless the pipeline is marked Is High Code."
  },
  {
   "where": "Deployment",
   "title": "Publish the groups and run",
   "what": "Publish Mode = Group does it automatically; otherwise publish EKG_IN, EKG_ODM and EKG_LSU by hand. Run the next batch, then check odm_dimpart in Data Explorer and the GraphCube attribute.",
   "code": "",
   "wrong": "Republishing only EKG_IN. ODM and LSU keep running the old code, so the column stops at IN."
  },
  {
   "where": "Int3 / model",
   "title": "Outside EKG",
   "what": "The attribute must also exist in the o9 model (dimension attribute), and any custom CAT_* pipeline or outbound that selects explicit columns needs editing by hand.",
   "code": "",
   "wrong": "Assuming EKG updates your custom pipelines. It only touches what it generated. <em class=\"uv\">(inferred from the backup, verify)</em>"
  }
 ],
 "genIntro": "Of the 1,242 pipelines in your catprismbatch backup, about <b>445 sit in EKG-named groups</b>; the rest are groups your team built. Saying this split with numbers is a strong answer to \"what did you customise, and why?\"",
 "gen": [
  [
   "Generated by EKG",
   "EKG_IN (30), EKG_ODM (35), EKG_LSU (244)",
   "The core layer pipelines, one per table. Their transformers follow the template above."
  ],
  [
   "Generated by EKG",
   "EKG_LSD_PipelineGroup (46), EKG_Default_Common (1: ErrorFilesGen)",
   "LSD outbound pipelines and the error file generator."
  ],
  [
   "Generated, extra batch types",
   "EKG_Frequent_DealerInventory (19), EKG_Frequent_DealerOpenPO (20), EKG_CAT_B2B_* (30), EKG_B2B_Common (1)",
   "EKG-prefixed groups for the frequent and B2B flows; likely extra batch types set up in the Configurator. <em class=\"uv\">(inferred from the backup, verify)</em>"
  ],
  [
   "Imported package",
   "EKG_Utilities_PipelineGroup (13), EKG_Time_Generation (6)",
   "Utilities (InstantiateDeltaTables, HierarchyInfoFromLS, metadata loads) and the Time Master pipelines."
  ],
  [
   "Not present",
   "No EKG_Initiator group, no GenBatchDetails",
   "The standard batch start was replaced by the team's own orchestration (or never generated). <em class=\"uv\">(inferred from the backup, verify)</em>"
  ],
  [
   "Built by the team",
   "CAT_WEEKLY_* , CAT_Frequent_*, CAT_Monthly_*, CAT_Daily_Process",
   "Orchestration: flow control, polling, start and end procedures, mails, error thresholds."
  ],
  [
   "Built by the team",
   "CAT_Custom_Outbounds, CAT_Custom_Error, CAT_Custom_Error_Threshold, CAT_LSU_Data_Reconciliation",
   "Custom outbounds to Snowflake, error reports, thresholds that stop a batch, reconciliation."
  ],
  [
   "Copies of generated code",
   "cutover group (e.g. <code>ODM_Validate_ODM_FactDealerCompFcst_copy</code>)",
   "A copied transformer where SUBMISSION is a key (isKey True) while the generated original has it False. Copies are not regenerated, so they can drift from the Configurator. <em class=\"uv\">(inferred from the backup, verify)</em>"
  ]
 ],
 "ssis": [
  [
   "Configurator project",
   "A metadata table + BIML script that generates packages",
   "BIML lives in your repo; the Configurator is a hosted app with its own validation and publish step."
  ],
  [
   "Publish Project",
   "Validating the metadata and running the BIML build",
   "Publishing does not deploy anything; Deployment still has to pull and generate."
  ],
  [
   "Deployment tenant",
   "The SSIS catalog (SSISDB) the packages are deployed to",
   "It also creates the target tables (Instantiate), which SSIS never does for you."
  ],
  [
   "Instantiate Delta Tables",
   "Running the DDL scripts for staging and target tables",
   "Incremental Create alters tables in place; Delete & Recreate drops data too."
  ],
  [
   "Generated transformer",
   "A generated package with a Data Flow: source → conversions → conditional splits → destination",
   "Validation steps are library calls (diref_lib), not visual components."
  ],
  [
   "Error tables (is_valid -2)",
   "The error output of a component redirected to an error table",
   "Warnings (-1) still flow downstream; in SSIS you would need a separate branch."
  ],
  [
   "User exits",
   "A Script Component you add to a generated package",
   "Lives in a separate library, so regeneration does not wipe it."
  ],
  [
   "Is High Code",
   "Taking a package out of BIML and maintaining it by hand",
   "The flag tells EKG not to overwrite that pipeline on regeneration."
  ],
  [
   "Param sets (batch, folder)",
   "Project parameters and environment variables in SSISDB",
   "Batch ID is updated by pipelines at run time, not only by deployment."
  ],
  [
   "Initiator group / CAT_* starts",
   "A master package that calls child packages",
   "Children run by event dependency on success, not by Execute Package tasks."
  ]
 ],
 "traps": [
  {
   "wrong": "\"EKG moves the data.\"",
   "right": "EKG generates tables and pipelines. Int3 (Airflow + Spark) runs them and moves the data.",
   "ids": [
    "t09-01",
    "t37-01"
   ]
  },
  {
   "wrong": "\"Once I publish in the Configurator, the change is live.\"",
   "right": "Publishing only creates the spec. You still instantiate, generate and publish the groups in the Deployment tenant, then run a batch.",
   "ids": [
    "t10-08",
    "t37-13"
   ]
  },
  {
   "wrong": "\"Delete & Recreate is just a clean refresh.\"",
   "right": "It drops and recreates the Delta tables and pipelines. Use it the first time; on a live tenant use Incremental Create.",
   "ids": [
    "t37-14",
    "t10-09"
   ]
  },
  {
   "wrong": "\"I fixed it directly in the generated PySpark.\"",
   "right": "That fix is lost on the next regeneration. Put it in a user exit, or mark the pipeline Is High Code and own it.",
   "ids": [
    "t10-15",
    "t37-15",
    "t10-11"
   ]
  },
  {
   "wrong": "\"Diagnostics passed, so the pipelines will run.\"",
   "right": "Diagnostics check connectivity and keys. A pipeline still will not run if its group is not published.",
   "ids": [
    "t37-07",
    "t37-18"
   ]
  },
  {
   "wrong": "\"The Configurator holds the customer data.\"",
   "right": "It holds the design and sample data. Real data only lives in the Deployment tenant's Delta tables and the o9 model.",
   "ids": [
    "t10-02",
    "t37-01"
   ]
  },
  {
   "wrong": "\"Master data check and LS dim check are the same.\"",
   "right": "Master data check looks in Delta tables; LS dim check looks at the tenant's dimension members. If both are set, a row passes if either succeeds.",
   "ids": [
    "t11-03"
   ]
  }
 ]
};
