// Project Story: Weekly batch flow from the Snowflake pull to the LSU load.
// Traced from the Event schedules in the catprismbatch workspace backup.
// k = kind: pre | work | cp (FlowControl checkpoint) | gate (waits for ALL) | end
// layer = in | odm | lsu | chk | side | ctl  (colour only)
window.INT3_PROJECT_FLOW = {
  intro: 'How the Weekly batch really runs, from the Snowflake pull to the last LSU load. Nothing on any canvas links these pipelines: every arrow below is an <b>Event schedule</b> on the downstream pipeline ("start when X succeeds"). Click any box to see exactly what starts it.',
  legend: [
    ['in', 'IN (raw → validated)'], ['odm', 'ODM (business logic)'], ['lsu', 'LSU (load to tenant)'],
    ['chk', 'Checks &amp; clean-up'], ['side', 'Calendar &amp; last-run copies'], ['ctl', 'FlowControl checkpoint'], ['gate', 'Waits for ALL']
  ],
  rows: [
    { k: 'pre', layer: 'ctl', name: 'Before the pull', lvl: 'L00–L05',
      sub: 'Scheduler → polling → config-port check → batch start → signal check → IN_Queries param',
      items: ['CAT_Weekly_Batch_Scheduler', 'CAT_Weekly_Batch_Polling_Start', 'CAT_Weekly_CheckStatusOfBatches', 'CAT_Weekly_TriggerOrWaitOrAbort', 'CAT_Weekly_Config_Port_Start', 'Weekly_ConfigPort_CheckStatus_1', 'Weekly_ConfigPort_TriggerOrWaitOrAbort', 'CAT_Weekly_Batch_Start', 'CAT_Weekly_BatchInitSteps', 'CAT_Weekly_Signal_Table_Check', 'CAT_Update_Monthly_Flag', 'CAT_Weekly_Update_IN_Queries_Param'],
      trig: '<ol><li><code>CAT_Weekly_Batch_Scheduler</code> runs on cron <code>30 3 * * 6</code> (Saturday 03:30 UTC) → <code>CAT_Weekly_Batch_Polling_Start</code> → <code>CAT_Weekly_CheckStatusOfBatches</code> (is another batch running?).</li><li><code>CAT_Weekly_TriggerOrWaitOrAbort</code> either re-polls (ExecuteAPI → CheckStatusOfBatches) or, when the way is clear, calls <code>CAT_Weekly_Config_Port_Start</code>.</li><li>The config-port steps check whether a configuration refresh is in progress; <code>Weekly_ConfigPort_CheckStatus_1</code> or <code>Weekly_ConfigPort_TriggerOrWaitOrAbort</code> then calls <code>CAT_Weekly_Batch_Start</code> through ExecuteAPI (it has a Manual schedule).</li><li>After the init steps, the signal check confirms the Snowflake feeds were refreshed, and <code>CAT_Weekly_Update_IN_Queries_Param</code> (waits for ALL: signal check + monthly flag) writes the 24 view queries into <code>CAT_Weekly_Batch.IN_Queries</code>.</li></ol>' },
    { k: 'work', layer: 'in', name: 'CAT_Weekly_SNF_IN_Pull', lvl: 'L06', sub: 'Iterates over 24 Snowflake views → parquet in EKG/EKG_IN',
      trig: 'Success of <code>CAT_Weekly_Update_IN_Queries_Param</code>. One pipeline, run once per view by its iterator (<code>IN_SNF_Pull_List</code>).' },
    { k: 'cp', layer: 'ctl', name: 'CAT_FlowControl_IN_Start', lvl: 'L07',
      trig: 'Success of <code>CAT_Weekly_SNF_IN_Pull</code>. A one-line Python step that only prints Start/End: it exists so 24 IN pipelines can wait on one name.' },
    { k: 'split', lanes: [
      { title: 'Main path: dimensions first', rows: [
        { k: 'work', layer: 'in', name: '24 IN pipelines (parallel)', lvl: 'L08', sub: 'Validate raw parquet → IN Delta tables',
          items: ['IN_In_DimPart', 'IN_In_Location', 'IN_In_SalesDomain', 'IN_In_DimEquipment', 'IN_IN_FactDealerInvPICFcst', '+ 19 fact / KPI feeds'],
          trig: 'Each one: success of <code>CAT_FlowControl_IN_Start</code>.' },
        { k: 'work', layer: 'odm', name: 'Dimension ODM', lvl: 'L09', sub: 'Each starts as soon as its own IN finishes',
          items: ['ODM_ODM_DimPart', 'ODM_ODM_LOCATION', 'ODM_ODM_SalesDomain', 'ODM_ODM_DimEquipment', 'ODM_ODM_FactFacingDC'],
          trig: 'Each one: success of its own IN pipeline, e.g. <code>ODM_ODM_DimPart</code> ← <code>IN_In_DimPart</code>. Fact ODM does <b>not</b> start here; it waits for the dimensions to reach the tenant.' },
        { k: 'work', layer: 'chk', name: 'Dimension error thresholds', lvl: 'L10', sub: 'Stop if a feed rejected too many rows',
          items: ['Error_Th_PARTS_DIM', 'Error_Th_DEALER_DIM', 'Error_Th_CUSTOMER_DIM', 'Error_Th_EQUIPMENT_DIM', 'Error_Th_Dealer_Fact → WKLY_NullOutDealerSupplierAssoc'],
          trig: 'Each one: success of its ODM pipeline, e.g. <code>Error_Th_PARTS_DIM</code> ← <code>ODM_ODM_DimPart</code>. <code>Error_Th_Dealer_Fact</code> also waits for the month-first-day process.' }
      ] },
      { title: 'Side path: calendar &amp; last-run copies', rows: [
        { k: 'work', layer: 'side', name: 'Monthly branch → time rollover', lvl: 'L07–L08', sub: 'Move the planning calendar forward',
          items: ['CAT_FlowControl_Monthly_Process_End', 'WKLY_Time_Rollover'],
          trig: 'Not from the pull: it comes from the monthly branch. <code>CAT_Monthly_Process_Trigger_or_Skip</code> runs the monthly process or skips it (ExecuteAPI), then <code>CAT_FlowControl_Monthly_Process_End</code> → <code>WKLY_Time_Rollover</code>.' },
        { k: 'work', layer: 'side', name: 'Month-first-day process', lvl: 'L09–L13', sub: 'Extra steps on the first run of a month',
          items: ['WKLY_COND_Month_First_Day_Master_Month_Rollover_Standalone', 'CAT_FlowControl_Month_First_Day_Process_End'],
          trig: 'Success of <code>WKLY_Time_Rollover</code>. A conditional step decides whether the month-first-day work runs.' },
        { k: 'work', layer: 'side', name: 'LSD: last-run copies (16)', lvl: 'L14–L16', sub: 'Keep last week\'s data for net change and checks',
          items: ['CAT_FlowControl_LSD_Start', 'LSD_DIM_PARTS', 'LSD_DIM_CUSTOMER', 'LSD_FACT_DLR_INV', '+ 12 more', 'CAT_FlowControl_LSD_End'],
          trig: '<code>CAT_FlowControl_LSD_Start</code> ← Month_First_Day_Process_End. <code>CAT_FlowControl_LSD_End</code> waits for ALL 16 LSD pipelines.' }
      ] }
    ] },
    { k: 'gate', layer: 'ctl', name: 'CAT_FlowControl_Pure_Dim_LSU_Start', sub: 'waits for ALL: LSD_End + 4 dimension thresholds + WKLY_NullOutDealerSupplierAssoc',
      trig: 'Event condition <b>All</b>: <code>CAT_FlowControl_LSD_End</code>, <code>Error_Th_EQUIPMENT_DIM</code>, <code>Error_Th_PARTS_DIM</code>, <code>Error_Th_DEALER_DIM</code>, <code>Error_Th_CUSTOMER_DIM</code>, <code>WKLY_NullOutDealerSupplierAssoc</code>. This is where the two paths join, like SSIS constraints with AND.' },
    { k: 'work', layer: 'chk', name: 'WKLY_Disable_Plan_PURE_DIM_Upload', sub: 'Pause plan uploads while dimensions change',
      trig: 'Success of <code>CAT_FlowControl_Pure_Dim_LSU_Start</code>.' },
    { k: 'work', layer: 'lsu', name: 'Dimension LSU', lvl: 'L13', sub: 'Load parts, locations, equipment… into the tenant',
      items: ['LSU_LSU_DIM_PARTS_MAIN', 'LSU_LSU_Location', 'LSU_LSU_DIM_EQUIPMENT_MAIN', 'LSU_LSU_DimFacingDC', 'LSU_LSU_DIM_PARTS_REMAN_SEED', 'LSU_LSU_CustomerAccessLevel', 'CAT_From_Item_SubmittedItem'],
      trig: 'Each one: success of <code>WKLY_Disable_Plan_PURE_DIM_Upload</code>.' },
    { k: 'gate', layer: 'chk', name: 'WKLY_Enable_Plan_PURE_DIM_Upload', sub: 'waits for ALL 7 dimension loads, then turns uploads back on',
      trig: 'Event condition <b>All</b> on the 7 pipelines in the box above. Then <code>CAT_FlowControl_Pure_Dim_LSU_End</code> runs on its success.' },
    { k: 'gate', layer: 'ctl', name: 'CAT_FlowControl_Pure_Dim_End', sub: 'waits for ALL: Pure_Dim_LSU_End + IN_End (all 24 IN finished)',
      trig: '<code>CAT_FlowControl_Pure_Dim_LSU_End</code> and <code>CAT_FlowControl_IN_End</code>. IN_End itself waits for ALL 24 IN pipelines. From here on, every dimension is in the tenant, so facts can load safely.' },
    { k: 'split', lanes: [
      { title: 'Fact ODM', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_FlowControl_ODM_Start', trig: 'Success of <code>CAT_FlowControl_Pure_Dim_End</code>.' },
        { k: 'work', layer: 'odm', name: 'Fact ODM, some in 2–5 steps', lvl: 'L12–L13', sub: 'Business rules, derived facts',
          items: ['ODM_ODM_FactDealerInvPICFcst → _2', 'ODM_ODM_FactsPartPoints → _2 … _5', 'ODM_ODM_FactDealerCompFcst → _3 / _Derived', 'ODM_ODM_FactCustomerDemand', 'ODM_ODM_FactGenericBom', '+ more'],
          trig: 'First step ← <code>CAT_FlowControl_ODM_Start</code>; each later step ← the step before it (e.g. <code>_2</code> ← the base pipeline).' }
      ] },
      { title: 'LSU built only from dimensions', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_FlowControl_Dim_Fact_From_Pure_Dim_Start', trig: 'Success of <code>CAT_FlowControl_Pure_Dim_End</code>.' },
        { k: 'work', layer: 'lsu', name: 'Derived LSU loads', sub: 'Need only dimension data, so they run alongside fact ODM',
          items: ['LSU_LSU_FACT_SALES_DOMAIN_DESC', 'LSU_LSU_FactFacingDC', 'LSU_LSU_DIM_AFTER_MKT_OFFR_PARTS', 'LSU_LSU_DIM_KPI_PROD_LINE_EQUIP', 'LSU_LSU_FACT_EQUIP_MODEL_ASSOC', 'LSU_LSU_FACT_SITE_NAME_DLR_CUST_ASSOC_MAIN'],
          trig: 'Then <code>CAT_FlowControl_Dim_Fact_From_Pure_Dim_End</code> waits for ALL 6.' }
      ] }
    ] },
    { k: 'gate', layer: 'ctl', name: 'CAT_FlowControl_ODM_End', sub: 'waits for ALL 14 fact ODM pipelines + Dim_Fact_From_Pure_Dim_End',
      trig: 'Event condition <b>All</b> on 15 upstream pipelines. If one fact ODM fails, nothing after this point starts, and the batch looks "stuck" here.' },
    { k: 'split', lanes: [
      { title: 'Fact LSU: same pattern per family', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_FlowControl_ODM_till_LSU_Start', trig: 'Success of <code>CAT_FlowControl_ODM_End</code>.' },
        { k: 'pattern', layer: 'lsu', name: 'Same 5 steps for each fact family', lvl: 'L14–L23',
          steps: [['chk', 'Error_Th_&lt;fact&gt;'], ['chk', 'WKLY_Null… (clear old tenant data)'], ['lsu', 'Dim_&lt;fact&gt;_Start → LSU dims → _End'], ['lsu', 'Fact_&lt;fact&gt;_Start → LSU facts → _End']],
          items: ['CUSTOMER_DEMAND', 'DealerOpenPO', 'GENERIC_BOM', 'CUSTOMER_COMPONENT_FCST', 'DEALER_BOM', 'DEALER_COMPONENT_FCST', 'DealerInvPICFcst', 'PARTS_POINT'],
          trig: 'Each family\'s threshold ← <code>CAT_FlowControl_ODM_till_LSU_Start</code>; each later step waits for the one before. The families run in parallel.' }
      ] },
      { title: 'KPIs', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_FlowControl_KPI_ODM_Start', trig: 'Success of <code>CAT_FlowControl_ODM_End</code>.' },
        { k: 'work', layer: 'lsu', name: 'KPI chain', sub: 'KPI ODM → null old KPI data → KPI LSU dims → KPI LSU facts',
          items: ['CAT_FlowControl_KPI_LSU_DIM_Start / _End', 'CAT_FlowControl_KPI_LSU_FACT_Start / _End'],
          trig: '<code>KPI_LSU_DIM_Start</code> ← <code>WKLY_NullOutIngestedKPIData</code>; <code>KPI_LSU_FACT_Start</code> ← <code>KPI_LSU_DIM_End</code>.' }
      ] }
    ] },
    { k: 'gate', layer: 'ctl', name: 'CAT_FlowControl_ODM_till_LSU_End', sub: 'waits for ALL fact families and the remaining fact LSU loads',
      trig: 'Event condition <b>All</b> on 11 upstream pipelines: the 5 <code>Fact_&lt;family&gt;_End</code> checkpoints plus 6 single LSU loads (DLR_OPEN_PO, GENERIC_BOM, DEALER_BOM, Supersession, TransitTimeConfig, DlrCustEquipAssoc).' },
    { k: 'end', layer: 'ctl', name: 'After the load', lvl: 'L24+', sub: 'Deletion indicators → post-load procedures → batch completion',
      items: ['CAT_FlowControl_Del_Ind_Start / _End', 'CAT_Weekly_Process_Array_Post_Load_Procs_Start_Set1…5'],
      trig: '<code>CAT_FlowControl_Del_Ind_Start</code> ← <code>CAT_FlowControl_KPI_LSU_FACT_End</code>. The post-load procedures then run in the tenant (ExecuteQuery with <code>exec procedure …</code>).' }
  ],
  example: {
    title: 'One feed end to end: Dealer Inventory',
    steps: [
      ['in', 'CAT_Weekly_SNF_IN_Pull'], ['ctl', 'FlowControl_IN_Start'], ['in', 'IN_IN_FactDealerInvPICFcst'],
      ['ctl', '… Pure_Dim_End'], ['ctl', 'FlowControl_ODM_Start'], ['odm', 'ODM_ODM_FactDealerInvPICFcst'], ['odm', 'ODM_ODM_FactDealerInvPICFcst_2'],
      ['ctl', 'FlowControl_ODM_End'], ['ctl', 'ODM_till_LSU_Start'], ['chk', 'Error_Th_DlrInvPicFcst_Fact'], ['chk', 'CAT_Weekly_Null_INV_Location_List_Params'],
      ['chk', 'WKLY_NullDealerInventory + WKLY_NulloutPICForecast'], ['ctl', 'Dim_DealerInvPICFcst_Start'],
      ['lsu', 'LSU_LSU_DIM_PARTS_DEALER_INV_FCST + LSU_LSU_DIM_SUBMITTED_PART_DLR_INV'], ['ctl', 'Dim_…_End → Fact_DealerInvPICFcst_Start'],
      ['lsu', 'LSU_LSU_FACT_DLR_INV + _PIC_FCST + _PIC_DEMAND'], ['ctl', 'Fact_DealerInvPICFcst_End']
    ]
  },
  notes: [
    '<b>Why checkpoints?</b> A <code>CAT_FlowControl_*</code> pipeline is a one-line Python step. It gives many pipelines one name to wait on, and lets one <code>_End</code> wait for ALL of a group, which is how Int3 does AND constraints across pipelines.',
    '<b>Why dimensions first?</b> A fact row for a part or dealer that isn\'t in the tenant yet would be rejected. So fact ODM waits for <code>Pure_Dim_End</code>.',
    '<b>Where it usually stops:</b> at a gate. If one upstream pipeline fails, the gate never fires and the batch looks hung. Open the gate\'s Event schedule, find the upstream pipeline that didn\'t succeed, and fix or rerun that.',
    '<b>Simplified:</b> boxes show representative pipelines (24 IN, about 35 ODM, many LSU). The full level-by-level list is in the weekly chain file from the backup (SNF pull L06, IN L08, dimension ODM L09, fact ODM L12–13, dimension LSU L13, fact LSU up to L23).'
  ],
  ids: ['t12-05', 't30-07', 't04-20', 't37-25', 't23-50']
};
