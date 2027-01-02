// Batch flows page: Outbound batch (06:00 and 20:00 UTC), traced from the Event schedules,
// Conditional steps and PySpark code in the catprismbatch workspace backup.
window.INT3_OUT_FLOW = {
  intro: 'The Outbound batch sends <b>B2B dealer uploads</b> back out as extracts. When a dealer uploads Dealer Inventory, Dealer BOM or a CRC Build Plan in the tenant, the separate B2B process loads it and keeps a copy in an <code>LSD_OUT_*</code> table. Twice a day this batch picks up every request that finished and hasn\'t been sent yet, builds the <code>OUT_*</code> tables, optionally writes them to Snowflake, and marks the requests as sent. It is small (5 pipelines) but shows the classic outbound pattern: <b>pick up what\'s new → extract → push → mark processed</b>. Click any box for details.',
  legend: [
    ['side', 'B2B process (feeds this batch)'], ['odm', 'Build the OUT table'], ['in', 'Write to Snowflake'],
    ['chk', 'Mark processed / skip'], ['ctl', 'Control'], ['gate', 'ALL = waits for every upstream · IF = decides the branch']
  ],
  rows: [
    { k: 'pre', layer: 'side', name: 'Before: the B2B process (separate, on demand)', lvl: 'not in this chain',
      sub: 'Dealer uploads a file → B2B IN → ODM → LSU → LSD_OUT_* copy → request marked ready',
      items: ['CAT_B2B_Start', 'B2B_LSU_Fact_Dealer_Inv', 'CAT_B2B_End'],
      trig: '<code>CAT_B2B_Start</code> has a Manual schedule: it is started per upload, downloads the dealer\'s file from the tenant\'s multi-file widget and runs it through the B2B IN/ODM/LSU pipelines (folders <code>EKG_CAT_B2B_DealerInv</code>, <code>_DealerBOM</code>, <code>_CRC</code>). The LSU step also writes an <code>LSD_OUT_*</code> copy (e.g. <code>LSD_OUT_DEALER_INVENTORY</code>). <code>CAT_B2B_End</code> sets <code>Status = 2</code> for that <code>Batch_ID</code> in <code>CAT_Batch_Data_Status_Adhoc</code>. How each B2B run is started from the tenant isn\'t shown in the backup <em class="uv">(not in the source docs, verify)</em>.' },
    { k: 'pre', layer: 'ctl', name: 'CAT_Outbound_Batch_Start', lvl: 'L00 · timer', sub: '06:00 and 20:00 UTC → new batch id → start alert',
      items: ['CAT_Outbound_Batch_Start'],
      trig: 'Cron <code>0 6,20 * * *</code> UTC. Python writes <code>batch_creation_time</code> and the mail subject into <code>CAT_B2BOutbound_Batch</code>, calls <code>BatchService.start_batch(batch_id)</code> with a yyyymmdd_hhmmss id, then sends the start alert.' },
    { k: 'split', lanes: [
      { title: 'Dealer Inventory', rows: [
        { k: 'work', layer: 'odm', name: 'CUST_OUT_OUT_DEALER_INVENTORY', lvl: 'L01', sub: 'Step 1: build OUT_DEALER_INVENTORY',
          items: ['CUST_OUT_OUT_DEALER_INVENTORY'],
          trig: 'Success of <code>CAT_Outbound_Batch_Start</code>. PySpark takes, per dealer, the <b>latest</b> request in <code>cat_batch_data_status_adhoc</code> with <code>Business_Object = \'Dealer Inventory\'</code>, <code>Status = 2</code> and not yet outbound-processed (<code>ROW_NUMBER() … ORDER BY Request_Timestamp DESC</code>), joins it to <code>LSD_OUT_DEALER_INVENTORY</code> on Batch_ID and dealer, splits Location into dealer code and store, and <b>appends</b> to <code>OUT_DEALER_INVENTORY</code>. Logs a row in <code>BatchDetailsNew</code>.' },
        { k: 'gate', layer: 'chk', badge: 'IF', name: 'check_write_to_sf_out_dealerinv', sub: 'Conditional: push to Snowflake?',
          trig: 'Reads <code>CAT_B2BOutbound_Batch.write_to_sf_out_dealerinv</code>. TRUE → write to Snowflake, then mark processed. FALSE → a Python step only logs "not writing to Snowflake". In this backup the value is <code>false</code>.' },
        { k: 'work', layer: 'in', name: 'Inventory: write to Snowflake + mark processed', sub: 'DEALER_INVENTORY_EXTRACT, then Is_Outbound_Processed = 1',
          trig: '<code>PS_Write_SF_OUT_Dealer_Inventory</code> selects the rows for those batch ids and appends them to the Snowflake table <code>DEALER_INVENTORY_EXTRACT</code> (Spark Snowflake connector). <code>outbound_processed_flag_out_dealerinv</code> then runs <code>UPDATE CAT_Batch_Data_Status_Adhoc SET Is_Outbound_Processed = 1</code> for those requests, so the next run skips them.' }
      ] },
      { title: 'Dealer BOM', rows: [
        { k: 'work', layer: 'odm', name: 'CUST_OUT_OUT_DEALER_BOM', lvl: 'L01', sub: 'Step 1: build OUT_DEALER_BOM + Error_Out_Dealer_BOM',
          items: ['CUST_OUT_OUT_DEALER_BOM'],
          trig: 'Success of <code>CAT_Outbound_Batch_Start</code>. Same pick-up rule with <code>Business_Object = \'Dealer BOM\'</code>, reading <code>LSD_OUT_DEALER_BOM</code>. It also builds <code>Error_Out_Dealer_BOM</code> by left-joining the uploaded rows to <code>odm_factdealerbom_2</code> on dealer, serial-number prefix and part, so rows that don\'t match the planning data can be reported.' },
        { k: 'gate', layer: 'chk', badge: 'IF', name: 'check_write_to_sf_out_dealerbom', sub: 'Conditional: push to Snowflake?',
          trig: 'Reads <code>write_to_sf_out_dealerbom</code> (<code>false</code> in this backup).' },
        { k: 'work', layer: 'in', name: 'BOM: write to Snowflake + mark processed', sub: 'DEALER_BOM_FACT_EXTRACT, then Is_Outbound_Processed = 1',
          trig: '<code>PS_Write_SF_OUT_DEALER_BOM</code> → Snowflake <code>DEALER_BOM_FACT_EXTRACT</code>, then <code>outbound_processed_flag_out_dealerbom</code>.' }
      ] },
      { title: 'CRC Build Plan', rows: [
        { k: 'work', layer: 'odm', name: 'CUST_OUT_OUT_CRC_Build_Planv', lvl: 'L01', sub: 'Step 1: build OUT_CRC_Build_Plan',
          items: ['CUST_OUT_OUT_CRC_Build_Planv'],
          trig: 'Success of <code>CAT_Outbound_Batch_Start</code>. Same pick-up rule with <code>Business_Object = \'CRC Build Plan\'</code>, reading <code>LSD_OUT_CRC_Build_Plan</code>.' },
        { k: 'gate', layer: 'chk', badge: 'IF', name: 'check_write_to_sf_out_crcbuildplan', sub: 'Conditional: push to Snowflake?',
          trig: 'Reads <code>write_to_sf_out_crcbuildplan</code> (<code>false</code> in this backup).' },
        { k: 'work', layer: 'in', name: 'CRC: write to Snowflake + mark processed', sub: 'CRC_BUILD_PLAN_EXTRACT, then Is_Outbound_Processed = 1',
          trig: '<code>PS_Write_SF_OUT_CRC_Build_Plan</code> → Snowflake <code>CRC_BUILD_PLAN_EXTRACT</code>, then <code>outbound_processed_flag_out_crcbp</code>.' }
      ] }
    ] },
    { k: 'gate', layer: 'ctl', name: 'CAT_Outbound_Batch_End', lvl: 'L02', sub: 'waits for ALL 3 outbound pipelines → end alert',
      items: ['CAT_Outbound_Batch_End'],
      trig: 'Event condition <b>All</b>: <code>CUST_OUT_OUT_DEALER_BOM</code>, <code>CUST_OUT_OUT_CRC_Build_Planv</code>, <code>CUST_OUT_OUT_DEALER_INVENTORY</code>. A Python step and the end-alert email. If any one feed fails, no end mail is sent, which is the signal to check.' }
  ],
  example: {
    title: 'One dealer\'s inventory upload, from upload to extract',
    steps: [
      ['side', 'Dealer uploads inventory file in the tenant'], ['side', 'CAT_B2B_Start → B2B IN → ODM → LSU'], ['side', 'LSU also writes LSD_OUT_DEALER_INVENTORY'],
      ['side', 'CAT_B2B_End: Status = 2'], ['ctl', 'CAT_Outbound_Batch_Start (20:00 UTC)'], ['odm', 'Latest ready, unsent request per dealer → OUT_DEALER_INVENTORY'],
      ['chk', 'write_to_sf_out_dealerinv?'], ['in', 'TRUE: append to DEALER_INVENTORY_EXTRACT'], ['chk', 'Is_Outbound_Processed = 1'], ['ctl', 'CAT_Outbound_Batch_End mail']
    ]
  },
  notes: [
    '<b>The control table drives everything.</b> <code>CAT_Batch_Data_Status_Adhoc</code> holds one row per B2B request: <code>Business_Object</code>, <code>Request_Timestamp</code>, <code>Status</code> (2 = finished) and <code>Is_Outbound_Processed</code>. The outbound only ever sends rows with Status 2 that aren\'t processed yet, and only the latest one per dealer.',
    '<b>Switches per feed.</b> Each feed has its own <code>write_to_sf_*</code> param in <code>CAT_B2BOutbound_Batch</code>, so one extract can be turned off without touching the others (SSIS: a package variable on a precedence-constraint expression).',
    '<b>Gotcha in this backup:</b> all three switches are <code>false</code>, and the processed flag is set only on the TRUE path. So requests stay unprocessed and are picked up again, and appended to <code>OUT_*</code> again, on every run <em class="uv">(inferred from the project code, verify)</em>. Before turning a switch on, check for duplicates that would then be pushed.',
    '<b>Not in the chain:</b> the folder also has Manual pipelines (<code>LSD_Dealer_Inventory</code>, <code>GC_LSD_OUT_DEALER_BOM</code>, <code>LSD_OUT_CRC_Build_Plan</code>) that pull LSD data from flat files or the tenant by IBPL query. Nothing schedules or calls them; they look like an older or manual path <em class="uv">(inferred from the project code, verify)</em>. The Weekly and Frequent batches also have their own outbounds (error details, reconciliation, PAB report) inside those chains.'
  ],
  ids: ['t12-05', 't30-07', 't04-20']
};
