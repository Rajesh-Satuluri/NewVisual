// Batch flows page: Frequent batch (every 4 hours), traced from the Event schedules,
// Conditional steps and ExecuteAPI calls in the catprismbatch workspace backup.
// Same node format as project-flow.js (k, layer, name, lvl, sub, items, trig, steps).
window.INT3_FREQ_FLOW = {
  intro: 'The Frequent batch refreshes only <b>Dealer Inventory</b> and <b>Dealer Open PO</b>, and only for the dealers whose data changed since the last run. It runs every 4 hours. It follows the same IN → ODM → LSU idea as the Weekly batch, but everything is <b>net change</b>: an LSD step works out what changed, and the post-load procedures run only for those dealers. Click any box to see what starts it and the pipelines inside.',
  legend: [
    ['in', 'Pull &amp; IN'], ['odm', 'ODM'], ['lsu', 'LSU (load to tenant)'], ['chk', 'Checks, reports &amp; clean-up'],
    ['side', 'Daily / month-first-day process'], ['ctl', 'Control &amp; checkpoints'], ['gate', 'ALL = waits for every upstream · IF = decides the branch']
  ],
  rows: [
    { k: 'pre', layer: 'ctl', name: 'CAT_Frequent_Batch_Scheduler', lvl: 'timer',
      sub: 'Every 4 hours at :10 UTC → new batch id → polling starts',
      items: ['CAT_Frequent_Batch_Scheduler', 'CAT_Frequent_Batch_Polling_Start'],
      trig: 'Cron <code>10 */4 * * *</code> (00:10, 04:10, 08:10 … UTC). Its Python step writes a new <code>polling_batch_id</code> (yyyymmdd_hhmmss), resets the poll count and sets the mail subject in <code>CAT_Frequent_Batch</code>, then calls <code>BatchService.start_batch(polling_batch_id)</code>. <code>CAT_Frequent_Batch_Polling_Start</code> runs on the scheduler\'s success.' },
    { k: 'work', layer: 'ctl', name: 'CAT_Frequent_CheckStatusOfBatches', sub: 'Is another Frequent or Weekly batch still running?',
      items: ['CAT_Frequent_CheckStatusOfBatches'],
      trig: 'Success of <code>CAT_Frequent_Batch_Polling_Start</code>, and again via ExecuteAPI on every re-poll. PySpark reads <code>Freq_Batch_Status</code> and <code>Weekly_Batch_Status</code> from <code>CAT_Global_Batch_Status</code> and stores the result in <code>CAT_Frequent_Batch.other_batches_status</code>.' },
    { k: 'gate', layer: 'ctl', badge: 'IF', name: 'CAT_Frequent_TriggerOrWaitOrAbort', sub: 'decides: start the batch, wait and poll again, or abort',
      items: ['CAT_Frequent_TriggerOrWaitOrAbort'],
      trig: 'Success of <code>CAT_Frequent_CheckStatusOfBatches</code>. Conditional steps in order: <ol><li><b>Too close to the next slot?</b> If the next 4-hour start is nearer than the threshold, polling is aborted (this run is dropped so runs don\'t pile up).</li><li><b>Nothing else running</b> (<code>other_batches_status = 0</code>) → ExecuteAPI starts <code>CAT_Frequent_BatchStart</code> and sends the "triggered" mail.</li><li><b>Something running, polls left</b> → sleep <code>polling_interval</code>, then ExecuteAPI calls <code>CAT_Frequent_CheckStatusOfBatches</code> again ("poll again" mail).</li><li><b>No polls left</b> → abort mail; if the blocker is a Frequent batch, the signal table is updated so this run\'s dealers are picked up next time.</li></ol>This is the same wait-and-retry pattern as the Weekly polling, built from Conditional + ExecuteAPI steps.' },
    { k: 'cp', layer: 'ctl', name: 'CAT_Frequent_BatchStart', lvl: 'L00',
      trig: 'Manual schedule; started by the ExecuteAPI step in <code>CAT_Frequent_TriggerOrWaitOrAbort</code>. Python step plus the batch-start mail. Everything below runs on its success.' },
    { k: 'split', lanes: [
      { title: 'Daily process check', rows: [
        { k: 'work', layer: 'side', name: 'CAT_Daily_Check_Daily_Process_Status', lvl: 'L01', sub: 'Is a daily / month-first-day run due?',
          items: ['CAT_Daily_Check_Daily_Process_Status'],
          trig: 'Success of <code>CAT_Frequent_BatchStart</code>. Reads <code>Daily_Process_Status</code> from the <code>CAT_Global_Batch_Status</code> table and stores it in <code>CAT_Daily_Process.daily_process_status</code>. The flag is set on the 1st of every month by <code>Set_Daily_Process_Flag_for_Monthly_First_Day</code> (cron <code>0 0 1 */1 *</code>).' },
        { k: 'gate', layer: 'side', badge: 'IF', name: 'CAT_Month_First_Day_Process_Trigger_or_Skip', lvl: 'L02', sub: 'Conditional: status 1 → run the month-first-day process, 0 → skip',
          items: ['CAT_Month_First_Day_Process_Trigger_or_Skip'],
          trig: 'Success of <code>CAT_Daily_Check_Daily_Process_Status</code>. A Conditional step returns True when <code>daily_process_status == 1</code>; the True path calls the month-first-day process through ExecuteAPI, the False path goes straight to the end of the daily process.' },
        { k: 'work', layer: 'side', name: 'Month-first-day process', lvl: 'L03–L09', sub: 'Calendar rollover and month-start procedures in the tenant',
          items: ['CAT_Month_First_Day_Process_Start', 'CAT_Month_First_Day_TimeRollOver', 'CAT_Month_First_Day_Submitted_Time_Rollover', 'Time_Customization_Batch', 'CAT_Month_First_Day_Update_Member', 'CAT_Month_First_Day_PROC_CalculateConsumedDaysFromCPROLeadtime', 'CAT_Month_First_Day_Process_End'],
          trig: 'Start is Manual and called by ExecuteAPI; each later step waits for the one before. Most steps are ExecuteQuery steps on GraphCube (time rollover queries, a member update, a procedure); <code>Time_Customization_Batch</code> is PySpark.' },
        { k: 'cp', layer: 'side', name: 'CAT_Daily_Process_End', lvl: 'L03/L10',
          trig: 'Success of <code>CAT_Month_First_Day_Process_End</code>, or called directly by ExecuteAPI when the process is skipped. Its Conditional step checks the daily-process param and sends the "daily process end, frequent data processing starts" mail.' }
      ] },
      { title: 'Signal check &amp; queries', rows: [
        { k: 'work', layer: 'chk', name: 'CAT_Frequent_Init_and_Signal_Table_Check', lvl: 'L01', sub: 'Which dealers have new inventory / PO data?',
          items: ['CAT_Frequent_Init_and_Signal_Table_Check'],
          trig: 'Success of <code>CAT_Frequent_BatchStart</code>. PySpark appends the Snowflake signal rows to <code>CAT_Freq_Signal_Table</code>, keeps the interfaces scheduled for today in <code>CAT_Ctrl_Data_Feed_Cadence</code> (<code>Batch_Category = "FREQ"</code>), and builds the dealer lists. If there is no signal data it writes a dummy row with dealer <code>#</code>.' },
        { k: 'work', layer: 'ctl', name: 'CAT_Frequent_Update_IN_LSD_Queries_Param', lvl: 'L02', sub: 'Write the pull and LSD queries for those dealers',
          items: ['CAT_Frequent_Update_IN_LSD_Queries_Param', 'CAT_Frequent_Batch_Dealer_List_Mail'],
          trig: 'Success of <code>CAT_Frequent_Init_and_Signal_Table_Check</code>. Two Python steps update the IN and LSD query params. In parallel, the dealer-list mail goes out (or an "abort" version when there are no dealers).' }
      ] }
    ] },
    { k: 'gate', layer: 'ctl', badge: 'ALL · IF', name: 'CAT_Frequent_End_or_Continue_Batch', lvl: 'L03', sub: 'waits for ALL: Daily_Process_End + queries param · then decides: any dealers?',
      trig: 'Event condition <b>All</b>: <code>CAT_Daily_Process_End</code> and <code>CAT_Frequent_Update_IN_LSD_Queries_Param</code>. Conditional <code>check_combined_dealer_list</code>: if <code>combined_dealer_list</code> is only <code>["#"]</code> there is nothing to load, so ExecuteAPI calls <code>CAT_Frequent_BatchEnd</code> and the batch stops early. Otherwise ExecuteAPI calls <code>CAT_Frequent_Update_Month_First_Day_Post_Proc_Flag</code> and the load continues.' },
    { k: 'work', layer: 'ctl', name: 'Month-first-day flag + master month rollover', lvl: 'L04–L05', sub: 'Remember whether the monthly procedures must run later',
      items: ['CAT_Frequent_Update_Month_First_Day_Post_Proc_Flag', 'CAT_Month_First_Day_Master_Month_Rollover'],
      trig: 'The flag pipeline is Manual (called by ExecuteAPI). <code>CAT_Month_First_Day_Master_Month_Rollover</code> runs on its success; a Conditional step runs the rollover query only when the flag says so.' },
    { k: 'split', lanes: [
      { title: 'Dealer Inventory', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_Frequent_Start_INV', lvl: 'L06', trig: 'Success of <code>CAT_Month_First_Day_Master_Month_Rollover</code>. Sends the inventory-start mail.' },
        { k: 'work', layer: 'in', name: 'Inventory pull + last-run copy', lvl: 'L07', sub: 'Snowflake pull, and LSD net-change table (parallel)',
          items: ['CAT_Frequent_Pull_INV_SNF', 'CAT_Frequent_LSD_FACT_DLR_INV_NetChange'],
          trig: 'Both: success of <code>CAT_Frequent_Start_INV</code>. The LSD step deletes the rows for this run\'s dealer/store keys and rewrites <code>LSD_FACT_DLR_INV_NetChange</code>, so the load can compare with the last run.' },
        { k: 'work', layer: 'in', name: 'Merged_IN_ODM_FactDealerInvPICFcst_Frequent', lvl: 'L08', sub: 'IN validation for the pulled inventory',
          items: ['Merged_IN_ODM_FactDealerInvPICFcst_Frequent'],
          trig: 'Success of <code>CAT_Frequent_Pull_INV_SNF</code>.' },
        { k: 'work', layer: 'odm', name: 'Inventory ODM + checks', lvl: 'L09', sub: 'ODM step 2, error threshold, error report',
          items: ['ODM_FactDealerInvPICFcst_2_Frequent', 'FREQ_Error_Th_DlrInvPicFcst_Fact', 'FREQ_Err_Report_DlrInv_Fact'],
          trig: 'All three: success of <code>Merged_IN_ODM_FactDealerInvPICFcst_Frequent</code>.' },
        { k: 'work', layer: 'lsu', name: 'Inventory LSU dimensions', lvl: 'L09', sub: 'Parts and submitted parts seen in inventory',
          items: ['LSU_DIM_PARTS_DEALER_INV_FCST_Frequent', 'LSU_DIM_SUBMITTED_PART_DLR_INV_Frequent'],
          trig: 'Each: ALL of <code>Merged_IN_ODM_FactDealerInvPICFcst_Frequent</code> and <code>FREQ_Error_Th_DlrInvPicFcst_Fact</code>, so nothing loads if the threshold check fails.' },
        { k: 'gate', layer: 'lsu', name: 'Merged_LSU_FACT_DLR_INV_Normal_and_NetChange_Frequent', sub: 'waits for ALL 4 → loads the inventory fact',
          trig: 'Event condition <b>All</b>: <code>CAT_Frequent_LSD_FACT_DLR_INV_NetChange</code>, <code>ODM_FactDealerInvPICFcst_2_Frequent</code>, and the 2 LSU dimension loads. One PySpark step loads the normal and net-change rows.' },
        { k: 'gate', layer: 'ctl', name: 'CAT_Frequent_End_INV', sub: 'waits for ALL: fact load + 2 outbound reports',
          trig: '<code>Merged_LSU_FACT_DLR_INV_Normal_and_NetChange_Frequent</code>, <code>FREQ_OUT_CAT_REPORT_ERROR_DETAILS</code>, <code>OUT_CAT_REPORT_DATA_RECONCILIATION_Freq</code>. Sends the inventory-end mail.' }
      ] },
      { title: 'Dealer Open PO', rows: [
        { k: 'cp', layer: 'ctl', name: 'CAT_Frequent_Start_PO', lvl: 'L06', trig: 'Success of <code>CAT_Month_First_Day_Master_Month_Rollover</code>. Sends the PO-start mail.' },
        { k: 'work', layer: 'in', name: 'Open PO pull + last-run copy', lvl: 'L07', sub: 'Snowflake pull, and LSD net-change table (parallel)',
          items: ['CAT_Frequent_Pull_PO_SNF', 'CAT_Frequent_LSD_FACT_DLR_OPEN_PO_NetChange'],
          trig: 'Both: success of <code>CAT_Frequent_Start_PO</code>.' },
        { k: 'work', layer: 'in', name: 'Merged_IN_ODM_FactDealerOpenPO_Frequent', lvl: 'L08', sub: 'IN validation for the pulled POs',
          items: ['Merged_IN_ODM_FactDealerOpenPO_Frequent'],
          trig: 'Success of <code>CAT_Frequent_Pull_PO_SNF</code>.' },
        { k: 'work', layer: 'chk', name: 'Open PO checks', lvl: 'L09', sub: 'Error threshold and error report',
          items: ['FREQ_Error_Th_DlrOpnPO_Fact', 'FREQ_Err_Report_DlrOpenPO_Fact'],
          trig: 'Both: success of <code>Merged_IN_ODM_FactDealerOpenPO_Frequent</code>.' },
        { k: 'work', layer: 'lsu', name: 'Open PO LSU dimensions', lvl: 'L09', sub: 'PO documents, parts, submitted parts',
          items: ['LSU_DIM_DOCUMENT_DLR_OPEN_PO_Frequent', 'LSU_DIM_PARTS_DEALER_OPEN_PO_Frequent', 'LSU_DIM_SUBMITTED_PART_DLR_OPEN_PO_Frequent'],
          trig: 'Each: ALL of <code>Merged_IN_ODM_FactDealerOpenPO_Frequent</code> and <code>FREQ_Error_Th_DlrOpnPO_Fact</code>.' },
        { k: 'gate', layer: 'lsu', name: 'Merged_LSU_FACT_DLR_OPEN_PO_Normal_and_NetChange_Frequent', sub: 'waits for ALL 5 → loads the open PO fact',
          trig: 'Event condition <b>All</b>: the IN step, <code>CAT_Frequent_LSD_FACT_DLR_OPEN_PO_NetChange</code> and the 3 LSU dimension loads.' },
        { k: 'gate', layer: 'ctl', name: 'CAT_Frequent_End_PO', sub: 'waits for ALL: fact load + 2 outbound reports',
          trig: '<code>Merged_LSU_FACT_DLR_OPEN_PO_Normal_and_NetChange_Frequent</code>, <code>OUT_CAT_REPORT_DATA_RECONCILIATION_Freq</code>, <code>FREQ_OUT_CAT_REPORT_ERROR_DETAILS</code>. Sends the PO-end mail.' }
      ] },
      { title: 'Shared reports', rows: [
        { k: 'gate', layer: 'chk', name: 'Reconciliation + error details', lvl: 'L10', sub: 'wait for BOTH error reports',
          items: ['CAT_Frequent_Data_Reconciliation', 'FREQ_OUT_CAT_REPORT_ERROR_DETAILS'],
          trig: 'Both: ALL of <code>FREQ_Err_Report_DlrInv_Fact</code> and <code>FREQ_Err_Report_DlrOpenPO_Fact</code>.' },
        { k: 'work', layer: 'chk', name: 'OUT_CAT_REPORT_DATA_RECONCILIATION_Freq', lvl: 'L11', sub: 'Outbound reconciliation report',
          items: ['OUT_CAT_REPORT_DATA_RECONCILIATION_Freq'],
          trig: 'Success of <code>CAT_Frequent_Data_Reconciliation</code>. Both End_INV and End_PO wait for this and for the error-details outbound.' }
      ] }
    ] },
    { k: 'gate', layer: 'lsu', name: 'LSU_DIM_PARTS_NetChange_TRUE_Frequent', lvl: 'L10', sub: 'waits for ALL: End_INV + End_PO · flags the parts that changed',
      trig: 'Event condition <b>All</b>: <code>CAT_Frequent_End_INV</code>, <code>CAT_Frequent_End_PO</code>. Loads <code>[Item].[Item Net Change] = true</code> for every part in this run\'s inventory or PO net change, so the procedures that follow work only on those parts.' },
    { k: 'gate', layer: 'ctl', badge: 'ALL · IF', name: 'CAT_Frequent_Post_Load_Procs_Trigger_or_Skip', lvl: 'L10', sub: 'waits for ALL 3 · then decides: run the procedures or skip',
      trig: 'Event condition <b>All</b>: <code>LSU_DIM_PARTS_NetChange_TRUE_Frequent</code>, <code>CAT_Frequent_End_INV</code>, <code>CAT_Frequent_End_PO</code>. A Conditional checks this run\'s dealer list, writes it to the post-proc params, and calls <code>FREQ_Post_Proc_FlowControl_Start</code> or <code>FREQ_Post_Proc_FlowControl_End</code> through ExecuteAPI.' },
    { k: 'pattern', layer: 'lsu', name: 'Post-load procedures: 5 parallel sets, looped over dealer groups', lvl: 'L11–L20',
      steps: [['ctl', 'set_initial_parameter (create sets &amp; groups)'], ['ctl', 'SetN_Start → SetN_Iteration_Start (next dealer group)'], ['lsu', 'SetN_Month_First_Day (weekly procs, only on month start)'], ['lsu', 'SetN (daily net-change procs)'], ['gate', 'Iteration_Check_Save → Common_Save (ALL 5 sets)'], ['ctl', 'Iteration_End: loop again or SetN_End']],
      items: ['FREQ_Post_Proc_FlowControl_Start', 'set_initial_parameter_freq_post_load_procs', 'FREQ_Post_Proc_Set1_Start', 'FREQ_Post_Proc_Set1_Iteration_Start', 'FREQ_Post_Proc_Set1_Month_First_Day', 'FREQ_Post_Proc_Set1', 'FREQ_Post_Proc_Set1_Iteration_Check_Save', 'FREQ_Post_Proc_Common_Save', 'FREQ_Post_Proc_Set1_Iteration_End', 'FREQ_Post_Proc_Set1_End', 'FREQ_Post_Proc_RunDailyRulesForActionsAndEscalations', 'FREQ_Post_Proc_FlowControl_End'],
      trig: 'Set1 shown; Set2–Set5 are identical and run in parallel. <code>SetN_Month_First_Day</code> and <code>SetN</code> iterate over <code>freq_post_load_procs.current_dealer_list_setN</code> and run ExecuteQuery <code>exec procedure …</code> steps (e.g. DailyCalculateInventoryandSupplyRiskUpdates, DailyPopulateSupplyCollabData, a Python-plugin procedure for supply exceptions at LA5). <code>FREQ_Post_Proc_Common_Save</code> waits for ALL 5 sets to be save-ready and saves once. <code>Iteration_End</code> either calls <code>Iteration_Start</code> again (next dealer group) or <code>SetN_End</code>. When ALL 5 <code>SetN_End</code> have run, <code>RunDailyRulesForActionsAndEscalations</code> runs, then <code>FREQ_Post_Proc_FlowControl_End</code>.' },
    { k: 'end', layer: 'ctl', name: 'Wrap-up', lvl: 'L12–L13', sub: 'Runtime details → reset net-change flag → archive → batch end + summary mail',
      items: ['CAT_Frequent_Batch_Runtime_Details', 'LSU_DIM_PARTS_NetChange_FALSE_Frequent', 'CAT_Frequent_Batch_Archive', 'CAT_Frequent_Batch_Summary_Mail', 'CAT_Frequent_BatchEnd'],
      trig: 'Runtime details and <code>LSU_DIM_PARTS_NetChange_FALSE_Frequent</code> (sets the part flags back to false) both start on <code>FREQ_Post_Proc_FlowControl_End</code>. <code>CAT_Frequent_Batch_Archive</code> (an Archival step) waits for ALL of them; the summary mail follows runtime details. <code>CAT_Frequent_BatchEnd</code> runs on the archive\'s success: end mail and control-table updates.' }
  ],
  example: {
    title: 'One inventory change end to end (dealer with new stock data)',
    steps: [
      ['ctl', 'Scheduler 08:10 UTC'], ['ctl', 'CheckStatusOfBatches: nothing running'], ['gate', 'TriggerOrWaitOrAbort → start'], ['ctl', 'CAT_Frequent_BatchStart'], ['chk', 'Signal check: dealer in FREQ list'], ['ctl', 'Update_IN_LSD_Queries_Param'],
      ['gate', 'End_or_Continue: dealers found'], ['ctl', 'Start_INV'], ['in', 'CAT_Frequent_Pull_INV_SNF'], ['side', 'LSD_FACT_DLR_INV_NetChange'],
      ['in', 'Merged_IN_ODM_FactDealerInvPICFcst_Frequent'], ['odm', 'ODM_FactDealerInvPICFcst_2_Frequent'], ['chk', 'FREQ_Error_Th_DlrInvPicFcst_Fact'],
      ['lsu', 'LSU_DIM_PARTS_DEALER_INV_FCST + _SUBMITTED_PART_DLR_INV'], ['lsu', 'Merged_LSU_FACT_DLR_INV_Normal_and_NetChange'], ['ctl', 'End_INV'],
      ['lsu', 'Parts flagged Net Change = true'], ['lsu', 'Post-load procedures for this dealer group'], ['lsu', 'Flags reset to false'], ['ctl', 'Archive → BatchEnd']
    ]
  },
  notes: [
    '<b>Net change, not full reload.</b> Only dealers in the signal table are pulled, the LSD step keeps their last-run rows, and the parts they touch are flagged so the procedures skip everything else. That is what lets it run every 4 hours.',
    '<b>Three early exits.</b> Another batch still running after the last poll, or the next slot too close → <code>TriggerOrWaitOrAbort</code> aborts before anything loads. No dealers → <code>End_or_Continue_Batch</code> jumps straight to <code>CAT_Frequent_BatchEnd</code>. No dealer list for the procedures → <code>Post_Load_Procs_Trigger_or_Skip</code> jumps to <code>FREQ_Post_Proc_FlowControl_End</code>. A short run with no load is normal, not a failure.',
    '<b>Decisions are Conditional + ExecuteAPI.</b> Unlike plain event chains, the branches (month-first-day or skip, continue or end, loop again or stop) are Conditional steps that call the next pipeline through the API. Those target pipelines have a Manual schedule, so you won\'t find their "previous box" in Scheduling Info; search for the ExecuteAPI step that calls them.',
    '<b>Where it usually stops:</b> a gate whose upstream failed (e.g. the threshold check stops the LSU dimension loads), or one post-proc set that never reaches save-ready, which holds <code>Common_Save</code> and all 5 sets.',
    '<b>Simplified:</b> the post-proc loop shows Set1 only; Set2–Set5 are identical. Full list by level: the Frequent chain file from the backup (94 pipelines from L00 to L20).'
  ],
  ids: ['t12-05', 't30-07', 't04-20', 't23-50']
};
