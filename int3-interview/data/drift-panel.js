// Topic 3.4: environment drift between the two project tenants (from the two workspace backups).
window.INT3_DRIFT = {
  html: function () {
    var rows = [
      ['Pipelines', '1,242', '1,253', '12', '23', 'Structure compared through transformers and schedules below'],
      ['Pipeline groups', '80', '80', '2', '2', '<code>CAT_HISTORICAL</code>, <code>Daily_FTB</code> only in batch; <code>AutoRetriggerFailedPipelines_EOS</code>, <code>EKG_CUST_OUT_PipelineGroup</code> only in preprod'],
      ['Transformers', '1,571', '1,580', '14', '23', 'All 1,557 shared ones differ on IDs; 1,081 differ in config text; only <b>55</b> differ once tenant names and GUIDs are ignored'],
      ['Param sets', '101', '104', '2', '5', '76 of 99 shared sets hold different values, mostly <b>runtime state</b> (<code>valid_record_count</code> 27, <code>current_iteration_list</code> 21, <code>batch_id</code> 7)'],
      ['Schedules', '1,242', '1,253', '16', '27', '14 real config differences (e.g. weekly scheduler end date)'],
      ['Data nodes', '710', '739', '25', '54', '12 real config differences'],
      ['Data stores', '4', '5', '2', '3', 'Each tenant has its own GraphCube and data lake store; preprod has an extra <code>CAT_SF_PROD</code>']
    ];
    var t = '<div class="sc-tablewrap"><table class="sc-table"><tr><th>Object</th><th>catprismbatch</th><th>catprismpreprod</th><th>Only batch</th><th>Only preprod</th><th>Shared but different</th></tr>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    var buckets = '<ol class="sc-why">' +
      '<li><b>Expected environment differences:</b> IDs, the tenant name inside code, data stores, tenant params. These get re-mapped on every move, so don’t treat them as changes.</li>' +
      '<li><b>Runtime state in param sets:</b> values that pipelines write while they run (counters, batch IDs, dealer lists). Never promote these.</li>' +
      '<li><b>Real changes:</b> 55 transformers, 14 schedules, 12 data nodes. Decide for each: promote, revert or leave.</li>' +
      '<li><b>Clutter:</b> 77 test/copy/adhoc pipelines in batch and 84 in preprod (e.g. <code>Test_*</code>, <code>*_copy</code>, <code>hvuyfuy</code>).</li></ol>';
    var flags = '<ul class="sc-why">' +
      '<li><b>Leftover links to the other tenant:</b> 55 preprod schedules still name <code>catprismbatch</code> as the linked tenant and <code>catprismbatch GraphCube</code> / <code>o9DataLake</code> as the upstream store, although the upstream pipelines exist in preprod too. This looks like a leftover from copying config <em class="uv">(inferred from the backup, verify which tenant actually fires them)</em>.</li>' +
      '<li><b>Environment flag:</b> <code>Environment = PREPROD</code> in <code>CAT_Weekly_Batch</code>, <code>CAT_Frequent_Batch</code> and <code>CAT_B2BOutbound_Batch</code> in <b>both</b> tenants.</li>' +
      '<li><b>Schedules that expire:</b> <code>CAT_Weekly_Batch_Scheduler_Schedule</code> ends 2027-12-31 in preprod (2050 in batch); <code>CAT_B2B_Failure_Check_Schedule</code> ends 2027-12-31 in both.</li>' +
      '<li><b>An improvement never promoted:</b> preprod’s <code>Batch_Maintenance_SF_DL</code> reads retention months from the <code>Batch_Maintenance</code> param set and sends alert mails (7 steps). Batch still has the 3-step version with a hard-coded <code>INTERVAL 4 MONTH</code>, and no <code>Batch_Maintenance</code> param set.</li>' +
      '<li><b>Links to other tenants in both:</b> 28 schedules wait on <code>catprismpsr</code> (5209) and 2 on <code>catprismlive</code> (5205).</li>' +
      '<li><b>IDs don’t match:</b> <code>StableId</code> matches for only 1 of 1,230 shared pipelines, so the two tenants weren’t built from one package chain <em class="uv">(inferred, verify)</em>.</li></ul>';
    return '<details class="sc-wrap"><summary>🔀 Environment drift: catprismbatch vs catprismpreprod <span class="sc-note">(backups of 29 and 31 Dec 2026, click to open)</span></summary><div class="sc-body">' +
      '<p class="sc-note">Built by comparing the two workspace backup JSON files object by object, first as-is, then ignoring IDs, GUIDs and tenant names. Question 3.4 “diff two backups” shows the script.</p>' +
      t + '<h4>What the differences are</h4>' + buckets + '<h4>Red flags found</h4>' + flags +
      '<p class="sc-foot">Counts come from the two backups only. What the tenants look like today may differ.</p></div></details>';
  }
};
