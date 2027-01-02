// dp/multi-level.js — Multi-Level, Multi-Horizon (ML Forecasting).
// Canvas: the ML engine's multiHorizon (sim/dp/ml/horizons.js) runs three
// forecast iterations on the store panel from Dec Y3 — short term at
// item × store (direct), mid term at a coarser level (hybrid), long term
// coarser still (recursive) — splits the coarse forecasts to stores by recent
// mix and stitches them at each horizon end. Seams are marked with their jump.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { multiHorizon, PANEL_LEVELS, DEFAULT_ITERATIONS } from '../../sim/dp/ml/horizons.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button, later } from './shared.js';

export const CUT = 36;
const IT_COLOR = { short: C.teal, mid: C.violet, long: C.amber };
const SERIES = ['KIDS-BIKE@N1', 'ROAD-BIKE@S2', 'E-BIKE@N3', 'HELMET@S1', 'ROAD-BIKE@N1'].map(v => ({ value: v, label: v }));
const SHORT_LV = { store: 'item×store', region: 'item×region', item: 'item' };
const LEVELS = Object.entries(PANEL_LEVELS).map(([value, l]) => ({ value, label: l.label }));

export const iterationsFor = (mid = 'region', long = 'item') => DEFAULT_ITERATIONS.map(it => (it.name === 'mid' ? { ...it, level: mid } : it.name === 'long' ? { ...it, level: long } : it));

/** One multi-horizon run plus accuracy of the stitched line against the actuals that followed. */
export function horizonLab(mid = 'region', long = 'item', cut = CUT) {
  const r = multiHorizon(PANEL.series, { cut, iterations: iterationsFor(mid, long) });
  const ids = Object.keys(r.stitched);
  const actual = Object.fromEntries(PANEL.series.map(s => [s.id, s.history.slice(cut, cut + r.horizon)]));
  const acc = wmape(ids.flatMap(id => actual[id]), ids.flatMap(id => r.stitched[id]));
  const byIteration = Object.fromEntries(r.iterations.map(it => {
    const ms = Array.from({ length: it.end - it.start + 1 }, (_, i) => it.start - 1 + i);
    return [it.name, wmape(ids.flatMap(id => ms.map(m => actual[id][m])), ids.flatMap(id => ms.map(m => r.stitched[id][m])))];
  }));
  return { ...r, actual, wmape: acc, byIteration };
}
const getLab = (mid, long) => later(`g6-mh|${mid}|${long}`, () => horizonLab(mid, long));

/** Per-series seam jumps (stitched month at the seam minus the month before). */
export function seriesSeams(lab, id) {
  return lab.seams.map(s => ({ at: s.at, jump: lab.stitched[id][s.at - 1] - lab.stitched[id][s.at - 2] }));
}

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(lab = horizonLab()) {
  return {
    iterations: lab.iterations.map(i => ({ name: i.name, level: i.level, start: i.start, end: i.end, groups: i.groups, models: i.modelsTrained, strategy: i.strategy })),
    seams: lab.seams.map(s => ({ at: s.at, jump: s.meanJump, typical: s.typicalStep, ratio: s.ratio, disagreement: s.disagreement })),
    wmape: lab.wmape, byIteration: lab.byIteration,
    totalModels: lab.iterations.reduce((a, i) => a + i.modelsTrained, 0),
  };
}

export const IQ = [
  { q: 'What is a multi-level, multi-horizon forecast and why not forecast everything at the lowest level?',
    a: `<p><strong>Different decisions need different horizons and grains, so a multi-horizon set-up runs separate forecast iterations, each with its own level, time bucket, horizon, engine and drivers, and then combines them into one forecast. Forecasting everything at the lowest grain for the whole horizon stores detail nobody can use, costs runtime, and often forecasts worse.</strong></p>
<p><strong>How o9 structures it (DP Product Guide):</strong></p>
<ul>
<li><strong>Forecast types</strong> separate forecasts by decision: Short-Term for allocation and replenishment, Mid-Term for capacity planning, Long-Term for strategic planning.</li>
<li><strong>Forecast iterations</strong> allow several forecasts for the same type, for example a short-term weekly forecast at planning level and another at brand level. Using a dimension for this lets one set of reports serve short, mid and long term.</li>
<li><strong>Per iteration:</strong> engine (Stat, ML or both), best fit or ensemble, CML settings and drivers.</li>
</ul>
<p><strong>Why not the lowest level everywhere:</strong> a store-level forecast three years out is noise, it costs batch time and storage, and an aggregate forecast split down later is often more accurate.</p>
<p><strong>Example (this module: a 12-month line on the 30-series panel):</strong></p>
<table>
<tr><th>Iteration</th><th>Months</th><th>Level</th><th>Strategy</th><th>Models</th><th>WMAPE</th></tr>
<tr><td>Short</td><td>1–4</td><td>Store</td><td>Direct</td><td>5</td><td>15.6%</td></tr>
<tr><td>Mid</td><td>5–8</td><td>Region</td><td>Hybrid</td><td>2</td><td>17.3%</td></tr>
<tr><td>Long</td><td>9–12</td><td>Item</td><td>Recursive</td><td>1</td><td>18.9%</td></tr>
</table>
<p>The whole line needs <strong>8</strong> models and scores <strong>17.3%</strong>. Error rises with the horizon, partly from the longer lead and partly from the coarser levels being split back to stores.</p>
<p><strong>Key takeaway:</strong> tie each horizon to a decision and a lead time; the technical benefits follow.</p>`,
    tip: 'Tie each horizon to a decision and a lead time: that is the business reason, the technical benefits follow.' },
  { q: 'Why can a stitched multi-horizon forecast jump at the horizon boundaries, and what would you do about it?',
    a: `<p><strong>Each iteration is a different model, at a different level, often with a different strategy and drivers. At the handover month the combined line switches from one model's answer to another's. The DP Product Guide notes that o9 reconciles the iterations by simply stitching them at each horizon end, and that this can create odd jumps between short, mid and long term.</strong></p>
<ul>
<li><strong>Cause:</strong> two models disagree at the boundary, and the stitch takes one or the other.</li>
<li><strong>Measure:</strong> compare the jump at the seam with the normal month-to-month change, and check how far the two iterations disagree in that month.</li>
<li><strong>Reduce (general practice, not product features):</strong> align drivers and history across levels; if jumps matter downstream (for example capacity), smooth the handover with a short blended overlap, or review the seams in the consensus process.</li>
</ul>
<p><strong>Example (this module's panel):</strong></p>
<table>
<tr><th>Seam</th><th>Average jump</th><th>Typical month-to-month step</th><th>Disagreement between iterations</th></tr>
<tr><td>Month 5 (short → mid)</td><td>5.1</td><td>5.8</td><td>4.4</td></tr>
<tr><td>Month 9 (mid → long)</td><td>6.3</td><td>5.8</td><td>1.3</td></tr>
</table>
<p>Here the jumps are about the size of a normal step (0.88× and 1.09×), so the stitch is acceptable; on noisier data, or when iterations use very different drivers, they can be much larger.</p>
<p><strong>Key takeaway:</strong> name the cause, quantify the jump against normal movement, then mitigate, and say which mitigations are general practice rather than product features.</p>`,
    tip: 'Name the cause precisely (two models disagree at the boundary), quantify it, then propose mitigation, and be clear which mitigations are general practice.' },
  { q: 'What limits would you keep in mind when scoping CML?',
    a: `<p><strong>The DP Product Guide lists several: CML is recommended for fewer than about 200,000 time series, multi-level levels are configured once at implementation, driver aggregation only works within one hierarchy, and the UI does not validate CML parameters.</strong></p>
<table>
<tr><th>Limit (DP Product Guide)</th><th>What it means for scoping</th></tr>
<tr><td>Fewer than about 200,000 time series (intersections)</td><td>Beyond that, training may be slow or fail; work with an experienced data scientist or o9's product team</td></tr>
<tr><td>Multi-CML levels are a one-time configuration</td><td>Changing forecast levels after go-live needs customer success / COE and product involvement</td></tr>
<tr><td>Stat attribute members cannot be deleted; a wrong stat-parent set-up cannot be rolled back once Generate Stat Actuals has run</td><td>Get the stat hierarchy right in design; a mistake may mean deleting tenant data and redoing the iteration</td></tr>
<tr><td>Driver aggregation only within one hierarchy</td><td>Week → planning month works; week → calendar month does not</td></tr>
<tr><td>No UI validation of CML parameters</td><td>Check the logs after setting parameters</td></tr>
<tr><td>Drivers must be added in several places</td><td>Plugin inputs, plugin script and the driver control table</td></tr>
</table>
<p><strong>Runtime levers:</strong> strategy (direct needs one model per bucket and more memory), CML Model Horizon, slicing, and the memory optimisation from R2024.12.03, which the Guide says can cut memory by up to 50% for about 10% more runtime.</p>
<p><strong>Key takeaway:</strong> series count, irreversible level choices and driver wiring are where scoping goes wrong.</p>`,
    tip: 'Scope questions are where implementation experience shows: mention series count, slicing and strategy as the runtime levers.' },
  { q: 'Walk me through setting up Multi-CML for a new client. What do you check before the first run?',
    a: `<p><strong>Confirm Multi-CML is needed at all, check the prerequisites, configure each forecast iteration, then generate and review. Before the first run, flag the two traps the DP Product Guide documents: the stat-parent set-up cannot be rolled back once initialised, and the UI does not validate CML parameters.</strong></p>
<ol>
<li><strong>Route:</strong> if one planning-level ML forecast is enough, the existing planning-level CML remains available for backwards compatibility; otherwise Multi-CML.</li>
<li><strong>Prerequisites (from the Guide):</strong> compliant master data with stat attributes (Stat Item, Stat Account) and stat-parent attributes (Stat Item Group, Stat Account Group) populated; Python infrastructure configured; history uploaded and the population and daily-refresh procedures run; iteration types and reconciliation set up.</li>
<li><strong>Per iteration (Forecast Setup → Forecast Engine):</strong> forecast engine (Stat, ML or both); forecast strategy (ensemble or best fit); CML set-up parameters; driver aggregation and disaggregation, categorical flags and null handling; driver selection with lead and lag.</li>
<li><strong>Generate:</strong> through the System Stat actions (typically a batch), or the full-scope ML action.</li>
<li><strong>Review:</strong> the Details view; the ML Drivers, Outlook and Breakdown views; and the Analysis Cockpit, where CML appears in the System Best Fit.</li>
</ol>
<p><strong>The two warnings for the design workshop:</strong></p>
<ul>
<li><strong>Stat-parent set-up:</strong> effectively irreversible. If it is configured wrongly and Generate Stat Actuals has been run, it cannot be rolled back.</li>
<li><strong>No parameter validation in the UI:</strong> errors only appear in the logs.</li>
</ul>
<p><strong>Key takeaway:</strong> prerequisites, per-iteration set-up, generate, review, and the irreversibility warning up front.</p>`,
    tip: 'End with the irreversibility warning: it shows you know where implementations actually go wrong.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Multi-Level, Multi-Horizon',
    subtitle: 'Short-term decisions need detail, long-term decisions need a stable aggregate. Run a forecast iteration per horizon, each at its own level, and stitch them into one line — then check the seams, because naive stitching can make the forecast jump.',
    tabs: [
      { id: 'live', label: '🪜 Three iterations, one line' },
      { id: 'why', label: '🧩 Horizons, levels & reconciliation', content: '<div id="mh-why">' + prose('<p>Running the three iterations…</p>') + '</div>' },
      { id: 'run', label: '🛠️ Running CML in o9', content: runTab() },
      { id: 'lim', label: '⚠️ Seams & scale limits', content: limitsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'mh', height: 500,
    caption: `The ML engine forecasts the panel from <b>${PANEL.labels[CUT - 1]}</b> for 12 months in three iterations: <span style="color:#0EA5A4">short</span> (months 1–4, item × store, direct), <span style="color:#A78BFA">mid</span> (5–8, hybrid) and <span style="color:#FBBF24">long</span> (9–12, recursive). Coarser forecasts are split to stores by their last-12-month mix. Thin dashed lines are each iteration's full forecast — each runs from month 1 to one month past its own end, so you can see where they disagree; the thick green line is the <b>stitched</b> forecast; white is what actually happened. Red markers are the seams, labelled with the jump.`,
    controls: select('mh-series', 'Store series', SERIES, SERIES[0].value) + select('mh-mid', 'Mid-term level', LEVELS, 'region') + select('mh-long', 'Long-term level', LEVELS, 'item'),
    controls2: button('mh-thin', 'Hide iteration lines'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each iteration is a different model at a different level. At month 5 the line hands over from the store-level direct models to the mid-term model; at month 9 to the long-term one. o9 reconciles iterations by taking each one up to its <strong>horizon end</strong> — simple, but where two models disagree the line steps. The bars compare the average jump at each seam with the typical month-to-month change inside a segment, and show how much the two iterations disagree in the handover month.</p>
    <p>Set the mid- and long-term levels to <b>Item × Store</b> and the levels stop differing — what remains at the seams is the change of strategy (direct → hybrid → recursive). Interview angle: horizons follow decisions; reconciliation needs checking.</p>`);

  const canvas = tab.querySelector('#mh-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, mid = 'region', long = 'item', thin = true, lab = null, hover = null, geo = null, alive = true, req = 0;
  const from = CUT - 12;

  function draw() {
    clear(ctx);
    const s = PANEL.series.find(x => x.id === key);
    const labels = PANEL.labels.slice(from, CUT + 12);
    const series = [{ values: s.history.slice(from, CUT + 12), color: DPV.actual, width: 1.5 }];
    const windows = [], markers = [];
    if (lab) {
      for (const it of lab.iterations) {
        windows.push({ from: 12 + it.start - 1, to: 12 + it.end - 1, color: IT_COLOR[it.name], alpha: 0.08, label: `${it.name.toUpperCase()} · ${SHORT_LV[it.level]}` });
        if (thin) {
          const leaf = lab.leafByIteration[it.name][key];
          series.push({ values: leaf, from: 12, color: IT_COLOR[it.name], width: 1.4, dash: [4, 3] });
        }
      }
      series.push({ values: lab.stitched[key], from: 12, color: C.green, width: 2.8 });
      for (const sm of seriesSeams(lab, key)) {
        const v = lab.stitched[key][sm.at - 1];
        markers.push({ t: 12 + sm.at - 1, v, color: C.red, shape: 'ring', label: `${sm.jump >= 0 ? '+' : ''}${fmt(sm.jump, 1)}` });
      }
    }
    drawLegend(ctx, 56, 14, [{ label: 'Actual', color: DPV.actual }, { label: 'Stitched forecast', color: C.green },
      { label: 'Short', color: C.teal, dash: [3, 3] }, { label: 'Mid', color: C.violet, dash: [3, 3] }, { label: 'Long', color: C.amber, dash: [3, 3] }, { label: 'Seam (jump)', color: C.red, kind: 'dot' }]);
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 240 }, { labels, series, windows, markers, cursor: hover, vlines: [{ t: 12, between: true, color: DPV.muted }] });
    ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.muted;
    ctx.fillText('Seams across all 30 store series — average size, in units', 56, 318);
    if (!lab) { ctx.fillStyle = DPV.text; ctx.font = '12px system-ui'; ctx.fillText('training three iterations at three levels…', 300, 400); return; }
    drawLegend(ctx, 400, 314, [{ label: 'Mean jump at seam', color: C.red, kind: 'box' }, { label: 'Typical monthly step', color: C.slate, kind: 'box' }, { label: 'Iterations disagree by', color: C.violet, kind: 'box' }]);
    drawGroupedBars(ctx, { x: 56, y: 334, w: 744, h: 130 }, {
      labels: lab.seams.map(sm => `month ${sm.at - 1} → ${sm.at}: ${sm.from} → ${sm.to} (×${fmt(sm.ratio, 2)} a normal step)`),
      groups: [
        { label: 'jump', values: lab.seams.map(sm => sm.meanJump), color: C.red },
        { label: 'typical', values: lab.seams.map(sm => sm.typicalStep), color: C.slate },
        { label: 'disagreement', values: lab.seams.map(sm => sm.disagreement), color: C.violet },
      ], yMin: 0, yFmt: v => fmt(v, 0),
    });
  }

  function ledger() {
    if (!lab) { $('#mh-ledger').innerHTML = ''; return; }
    const ss = seriesSeams(lab, key);
    $('#mh-ledger').innerHTML = cards([
      ...lab.iterations.map(it => ({ color: IT_COLOR[it.name], title: `${it.name[0].toUpperCase() + it.name.slice(1)} term · months ${it.start}–${it.end}`, body: `${PANEL_LEVELS[it.level].label}, ${it.strategy}: <b>${it.groups}</b> series forecast, <b>${it.modelsTrained}</b> model${it.modelsTrained > 1 ? 's' : ''} trained. WMAPE in its months: <b>${pct(lab.byIteration[it.name])}</b>.` })),
      { color: C.green, title: 'Stitched line', body: `<b>${pct(lab.wmape)}</b> WMAPE over 12 months, all 30 store series. For ${key}: seams of ${ss.map(x => `${x.jump >= 0 ? '+' : ''}${fmt(x.jump, 1)}`).join(' and ')} units.` },
    ]);
  }

  function status() {
    const st = $('#mh-status');
    if (!lab) { st.textContent = 'training… (short-term direct models at store level are the heaviest part)'; return; }
    if (hover == null || hover < 12) { st.textContent = 'Hover a forecast month to read every iteration\'s value'; return; }
    const m = hover - 12, a = lab.actual[key][m];
    const parts = lab.iterations.map(it => { const v = lab.leafByIteration[it.name][key][m]; return v == null ? null : `${it.name} ${fmt(v, 1)}`; }).filter(Boolean);
    st.textContent = `${PANEL.labels[CUT + m]} (month ${m + 1}) · actual ${fmt(a)} · stitched ${fmt(lab.stitched[key][m], 1)} · ${parts.join(' · ')}`;
  }

  function load() {
    const my = ++req;
    lab = null; draw(); ledger(); status();
    getLab(mid, long).then(r => { if (!alive || my !== req) return; lab = r; draw(); ledger(); status(); });
  }

  $('#mh-series').addEventListener('change', e => { key = e.target.value; draw(); ledger(); status(); });
  $('#mh-mid').addEventListener('change', e => { mid = e.target.value; load(); });
  $('#mh-long').addEventListener('change', e => { long = e.target.value; load(); });
  $('#mh-thin').addEventListener('click', e => { thin = !thin; e.target.textContent = thin ? 'Hide iteration lines' : 'Show iteration lines'; draw(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 285 ? geo.tAt(p.x) : null; draw(); status(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); status(); });
  load();

  getLab('region', 'item').then(r => { if (alive) container.querySelector('#mh-why').innerHTML = whyTab(FACTS(r)); });
  return () => { alive = false; };
}

function whyTab(f) {
  return scroll(
    section('Horizons follow decisions', 'Each forecast type serves a different decision, so it can have its own grain, bucket, horizon, engine and drivers.',
      table(['Forecast type', 'Typical decision', 'Grain', 'Bucket / horizon'], [
        ['Short term', 'Allocation, replenishment, deployment', 'Item × location (planning level)', 'Weeks, next few months'],
        ['Mid term', 'Capacity, supply and production planning', 'Item family / brand × region', 'Months, 1–2 years'],
        ['Long term', 'Strategic and financial planning', 'Category / item × country', 'Months or quarters, 2+ years'],
      ]) + prose('<p>In o9 each of these is a <b>forecast iteration</b> under a forecast type, held as an extra dimension rather than separate measure groups — so one set of reports serves short, mid and long term, with no limit on the number of levels or iterations. Each iteration can run the statistical engine, the ML engine, or both, and pick its own driver set.</p>')) +
    section('Measured on the panel', `Default set-up from ${PANEL.labels[CUT - 1]}: ${f.iterations.map(i => `${i.name} = ${PANEL_LEVELS[i.level].label} (${i.strategy})`).join(', ')}.`,
      table(['Iteration', 'Months', 'Series forecast', 'Models trained', 'WMAPE in its months'], f.iterations.map(i => [
        i.name, `${i.start}–${i.end}`, String(i.groups), String(i.models), pct(f.byIteration[i.name])])) +
      prose(`<p>The whole 12-month line needs <b>${f.totalModels}</b> models and scores <b>${pct(f.wmape)}</b> WMAPE against what happened. The short-term direct models carry most of the training; the long-term iteration forecasts only five item totals with one model. Error usually rises with the horizon — partly the longer lead, partly the coarser level being split to stores by an old mix.</p>`)) +
    section('Reconciling into one common forecast', '',
      cards([
        { color: C.green, title: 'Stitch by horizon end (o9\'s method)', body: 'Each iteration owns the months up to its horizon end; the next one takes over after it. Simple and transparent, but the Guide itself warns it can create odd jumps at the transitions.' },
        { color: C.red, title: 'Seams on the panel', body: f.seams.map(s => `Month ${s.at}: average jump <b>${fmt(s.jump, 1)}</b> units vs a typical step of ${fmt(s.typical, 1)} (×${fmt(s.ratio, 2)}); the two iterations disagree by ${fmt(s.disagreement, 1)} units in that month.`).join('<br>') },
        { color: C.violet, title: 'Splitting coarse levels down', body: 'A mid- or long-term forecast at item × region has to be disaggregated to stores. Here: by each store\'s share of the last 12 months. A stale mix is a source of seam jumps of its own.' },
        { color: C.amber, title: 'General mitigations', body: 'Standard practice (not specific o9 features): blend iterations over a short overlap, align drivers and history across levels, reconcile all iterations to a common level, and review the seams in consensus.' },
      ]))
  );
}

function runTab() {
  return scroll(
    section('Two routes', 'Since R2024.09 there are two ways to run CML (paraphrased from the Guide).',
      table(['Route', 'When', 'Notes'], [
        ['Planning-level CML (legacy)', 'One ML forecast at the planning level is enough', 'Still supported for backwards compatibility; follows the earlier (R2024.06) workflow.'],
        ['Multi-level, multi-horizon CML (Multi-CML)', 'Different levels, buckets, horizons, scopes or engines per horizon', 'Iterations per forecast type, each with its own engine and set-up; the rest of this page.'],
      ])) +
    section('Prerequisites', 'Before the first Multi-CML iteration.',
      table(['Prerequisite', 'Why'], [
        ['Compliant master data', 'Stat attributes (stat item, stat account …) and stat-parent attributes (stat item group, stat account group) are populated, with the segmentation LOB attribute set to a dummy.'],
        ['Python infrastructure', 'CML runs as a Python plugin; its infrastructure configuration must be complete.'],
        ['History loaded and refreshed', 'Actuals uploaded and the history population and daily refresh procedures run.'],
        ['Iterations defined', 'Iteration types and reconciliation set up in the iteration set-up.'],
      ])) +
    section('Set-up, per iteration', 'In the Demand Analyst workspace: System Fcst → Forecast Setup.',
      table(['Step', 'What you set'], [
        ['1. Forecast Engine', 'Stat only, ML only, or Stat & ML for this iteration; and the forecast strategy across engines — best fit or ensemble.'],
        ['2. CML Setup', 'The CML parameters for this iteration and bucket — objective, leaves, min leaf data, estimators, forecast strategy, model horizon, slice level, lag list … (see the <a href="#dp-ml-basics">parameter sheet</a>). After a slice-level change, run the CML Parameter refresh action.'],
        ['3. ML Driver Agg Disagg', 'How each driver is aggregated and disaggregated to the forecast level, categorical flags, null handling; add or remove drivers.'],
        ['4. ML Driver Setup', 'Which drivers this iteration uses, and the lead/lag method with its lead and lag.'],
      ])) +
    section('Generate and review', '',
      table(['Action', 'What happens'], [
        ['System Stat (Generate Forecast)', 'The existing system statistical forecast actions now also generate CML, following the ensemble settings — normally as a batch.'],
        ['Generate system ML forecast (full scope)', 'A separate action in the forecast-engine set-up runs CML for the whole scope.'],
        ['Review: Generate Forecast → Details', 'Inspect the CML forecast (and, for data scientists, feature-level importance).'],
        ['Review Fcst', 'ML Drivers (importance), Outlook and Breakdown (decomposition).'],
        ['Analysis Cockpit', 'With engine ML or Stat & ML, CML appears as a candidate in the system best fit.'],
      ])) +
    section('Caveats to raise in a design workshop', 'From the Guide\'s known limitations.',
      cards([
        { color: C.red, title: 'Irreversible stat-parent set-up', body: 'Created stat attribute members cannot be deleted. If the stat-parent level is configured wrongly and Generate Stat Actuals is run, it cannot be rolled back — the tenant data may have to be deleted and the iteration set-up redone.' },
        { color: C.amber, title: 'Levels fixed at go-live', body: 'Multi-CML levels are a one-time implementation choice; changing forecast levels later needs the customer-success / COE and product teams.' },
        { color: C.blue, title: 'No parameter validation in the UI', body: 'Wrong CML parameter values are caught only by repository checks visible in the logs — review the logs after the first runs.' },
        { color: C.violet, title: 'Drivers wired in several places', body: 'A new driver must appear in the plugin inputs, the plugin script and the driver control table.' },
      ]))
  );
}

function limitsTab() {
  return scroll(
    section('Why stitching can jump', 'Three differences meet at every seam.',
      table(['Difference', 'Effect at the handover'], [
        ['Level', 'A store-level model sees store noise and local promotions; an item-level model sees a smooth total split by mix — their store numbers differ.'],
        ['Strategy', 'Direct, hybrid and recursive models extrapolate differently even at the same level (see Direct · Recursive · Hybrid).'],
        ['Drivers', 'Iterations can use different driver sets or know drivers for different distances ahead (see Drivers & Feature Engineering).'],
      ])) +
    section('Scale limits and memory', 'What the Product Guide says about running CML at scale (paraphrased).',
      cards([
        { color: C.red, title: 'Series count', body: 'CML is recommended for scopes under about <b>200,000</b> time series; beyond that training may be slow or fail, and experienced data scientists should be involved.' },
        { color: C.amber, title: 'Memory', body: 'Feature creation used to build lags and rolling statistics for all horizons at once in one large table. A later release refactored it: memory down by up to about half for a standard run, runtime up roughly 10%.' },
        { color: C.blue, title: 'Runtime levers', body: 'Slicing (one model per slice), strategy (recursive and hybrid train fewer models than direct), and grouping forecast buckets into fewer direct models.' },
        { color: C.green, title: 'What costs runtime', body: 'The Guide\'s benchmark on a 200,000-series scope (71 slices) shows that switching on validation and decomposition adds substantially to runtime, and that recursive runs finish well ahead of direct ones. Plan batch windows with those switches in mind.' },
        { color: C.teal, title: 'Faster engine (R2025.04)', body: 'Feature generation was refactored and slow Pandas steps replaced with Polars (which must be installed in the tenant\'s Python environment). On the Guide\'s ~220,000-series weekly benchmark this cut runtime to roughly a third and memory by about 40%.' },
        { color: C.indigo, title: 'Containers (beta)', body: 'CML can run in a Docker container on Kubernetes — for scalability, easier package upgrades, reproducible environments and lower hardware cost. It needs extra infrastructure set-up and is selected per iteration with Stat Archetype = Container; feature-level importance is not available there (it also needs platform Q4P1 or later).' },
        { color: C.slate, title: 'Positioning', body: 'The Guide calls CML the preferred ML forecasting method for capacity planning in o9\'s DP reference model; the memory and runtime work is about lowering its hardware needs.' },
        { color: C.violet, title: 'Configuration', body: 'Multi-level CML levels are set once during implementation — changing forecast levels after go-live involves the success / COE and product teams. Driver aggregation / disaggregation only works within a single hierarchy (week → planning month, not week → calendar month).' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['One forecast at the lowest level serves every horizon.', 'It stores fake detail far out, costs batch time and is often less accurate than an aggregate split later.'],
        ['The common forecast is a statistical reconciliation.', 'In o9 the iterations are stitched by horizon end — a naive method the Guide flags for possible jumps.'],
        ['More iterations are free.', 'Each iteration is a model run with its own set-up, drivers and review; add them for decisions, not for completeness.'],
        ['Levels can be changed by planners any time.', 'They are an implementation decision; later changes go through the product and success teams.'],
      ])) +
    section('Interview angle', '', prose('<p>Describe the set-up as <b>forecast types → iterations → level, bucket, horizon, engine, drivers</b>; name the benefits (storage, no fake detail, batch time, decision fit); then volunteer the risk — seams from naive stitching — and how you would monitor it.</p>'))
  );
}
