// dp/explainability.js — Feature Importance & SHAP (ML Forecasting).
// Canvas: one ML engine run (sim/dp-ml.js, direct strategy, 6 months from
// Jan Y5) for a focus series. For the month you pick: a SHAP waterfall from
// the average prediction to the forecast by driver group, the stepwise
// decomposition from the no-driver baseline, and the model's gain vs split
// importance. Everything comes from runML's importance and decomposition.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawWaterfall, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { sum } from '../../sim/dp/util.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, getML } from './shared.js';

const FOCUS = [
  { value: 'KIDS-BIKE@N1', label: 'KIDS-BIKE @ N1 — promo in Mar Y5' },
  { value: 'ROAD-BIKE@N1', label: 'ROAD-BIKE @ N1 — several promos' },
  { value: 'HELMET@S1', label: 'HELMET @ S1 — no promotions' },
];
const GROUP_COLOR = { Seasonality: C.blue, 'Recent history': C.violet, Trend: C.indigo, Promo: C.pink, Price: C.amber, Holiday: C.green, Other: C.slate };
const H0 = PANEL.history;
const SHORT = { 'Recent history': 'Recent', Seasonality: 'Season' };

/** Numbers quoted in the prose, from one runML result (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(r) {
  const d = r.decomposition, focus = PANEL.series.find(s => s.id === r.config.focus);
  const promoSteps = d.filter(x => focus.drivers.promo[H0 + x.step - 1]).map(x => x.step);
  const quiet = d.filter(x => !focus.drivers.promo[H0 + x.step - 1]);
  const shapOf = (x, g) => x.shap.contributions.find(c => c.group === g)?.value ?? 0;
  const swOf = (x, g) => x.stepwise.steps.find(s => s.driver === g)?.delta ?? 0;
  const p = d.find(x => x.step === promoSteps[0]);
  const gainRank = r.importance.gain.buckets.map(b => b.bucket), splitRank = r.importance.split.buckets.map(b => b.bucket);
  return {
    focus: r.config.focus, objective: r.config.objective,
    shapAddsUp: d.every(x => Math.abs(x.shap.base + sum(x.shap.contributions.map(c => c.value)) - x.shap.prediction) < 1e-6),
    stepwiseAddsUp: d.every(x => Math.abs(x.stepwise.baseline + sum(x.stepwise.steps.map(s => s.delta)) - x.stepwise.prediction) < 1e-6),
    promoStep: promoSteps[0] ?? null, promoMonth: promoSteps.length ? PANEL.labels[H0 + promoSteps[0] - 1] : null,
    promoPred: p?.shap.prediction, promoShap: p && shapOf(p, 'Promo'), promoStepwise: p && swOf(p, 'Promo'), promoBase: p?.shap.base, promoBaseline: p?.stepwise.baseline,
    quietShapPromo: quiet.map(x => shapOf(x, 'Promo')), quietStepwisePromo: quiet.map(x => swOf(x, 'Promo')),
    gainTop: gainRank[0], splitTop: splitRank[0], gainRank, splitRank,
    priceGain: r.importance.gain.buckets.find(b => b.bucket === 'Price')?.share ?? 0,
    promoGain: r.importance.gain.buckets.find(b => b.bucket === 'Promo')?.share ?? 0,
    topFeatureGain: r.importance.gain.features[0].name, topFeatureSplit: r.importance.split.features[0].name,
    order: d[0].stepwise.order,
  };
}

export const IQ = [
  { q: 'A planner asks why the decomposition at her planning level shows a promo contribution on a store that never ran the promotion. What do you tell her?',
    a: `<p><strong>That is a documented limit of decomposing a global model. The DP Product Guide says that because CML is a global model, a contribution learned on one intersection may appear on another where it does not reflect reality, and spurious correlations can be picked up as contributions. Then check the data and the set-up that could cause it.</strong></p>
<ol>
<li><strong>Check the driver data:</strong> is the promotion flag for that store really zero? The Guide stresses that driver data must be high quality and well correlated with actuals.</li>
<li><strong>Check the slice:</strong> does the store share a slice with heavily promoted stores? Slicing or better driver features can separate them.</li>
<li><strong>Check double counting:</strong> the Guide highlights comparing driver contributions with demand assumptions (DAs), so a promotion is not counted in both.</li>
</ol>
<p><strong>Other documented limits to mention:</strong></p>
<ul>
<li><strong>No backtests:</strong> decomposition is not available for backtests.</li>
<li><strong>CML only:</strong> it is not available for the other forecasting methods.</li>
<li><strong>Baseline not split:</strong> the forecast splits into baseline and driver contributions only, not into trend and seasonality.</li>
<li><strong>Tweedie:</strong> SHAP components come out on a log scale; stepwise decomposition is the safer method there.</li>
</ul>
<p><strong>How it reaches her planning level (from the Guide):</strong> set CML Decomposition to True, run System Stat, then Disaggregate Stat and Reconciled Fcst, and review in Review Forecast.</p>
<p><strong>Key takeaway:</strong> a global model lets contributions spill between intersections; turn that into checks on driver data, slicing and double counting.</p>`,
    tip: 'Say "global model: contributions can spill over between intersections", then turn it into an action: check the driver data, the slice, and double counting against DAs.' },
  { q: 'Feature importance by gain vs by split — what is the difference, and what does neither tell you?',
    a: `<p><strong>Gain measures how much a feature improved the model: the total reduction in the loss across every split that used it. Split counts how often a feature was used, ignoring how useful each split was. Neither tells you how much a driver contributed to a particular forecast, or in which direction.</strong></p>
<table>
<tr><th></th><th>Gain</th><th>Split</th></tr>
<tr><td>Measures</td><td>Total loss reduction from the feature's splits</td><td>How many splits used the feature (normalised)</td></tr>
<tr><td>Emphasises</td><td>How valuable the feature's splits are</td><td>How often it is used</td></tr>
<tr><td>o9 default</td><td>Yes (DP Product Guide)</td><td>Optional</td></tr>
</table>
<ul>
<li><strong>Buckets:</strong> o9 groups individual features into buckets such as seasonality, trend and holidays, with a feature-level view underneath.</li>
<li><strong>What neither tells you:</strong> importance is predictive power across the training data, not the contribution to one prediction. For per-forecast attribution you need a decomposition (SHAP or stepwise).</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE panel model):</strong> by gain the top bucket is <strong>Seasonality</strong> (top feature lag_12); by split it is <strong>Recent history</strong> (top feature lag_1). Price carries <strong>17.8%</strong> of the gain and promotion <strong>8.3%</strong>, yet in a promoted month promotion is the largest driver contribution.</p>
<p><strong>Key takeaway:</strong> importance is predictive power, not contribution to the prediction.</p>`,
    tip: 'Importance is predictive power, not contribution to the prediction: interviewers like that distinction.' },
  { q: 'Explain SHAP to a planner, and name its limitations in o9.',
    a: `<p><strong>SHAP splits one forecast into a base value (the model's average prediction) plus a contribution for each driver, so that base + contributions = the forecast. Each driver's share is its average marginal effect over every order in which drivers could be added: the Shapley value from game theory.</strong></p>
<ul>
<li><strong>Adds up:</strong> base + contributions = forecast.</li>
<li><strong>Fair split (general theory):</strong> Shapley values are the unique split with efficiency (shares add up), symmetry (equal drivers get equal credit), dummy (an unused driver gets zero) and additivity.</li>
</ul>
<p><strong>Limitations the DP Product Guide documents:</strong></p>
<ul>
<li><strong>Baseline:</strong> SHAP's base is a global average, not the business baseline planners expect (volume without drivers).</li>
<li><strong>Accuracy trade-off:</strong> a sensible SHAP decomposition often needs compromises in the model, such as changing recent lags, lag lists or the objective.</li>
<li><strong>Tweedie:</strong> SHAP works best with the regression objective; with Tweedie its components are on a log scale, and the Guide states SHAP does not work with Tweedie.</li>
<li><strong>Data:</strong> spurious correlations and poor driver data make any decomposition unreliable.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ N1):</strong> in the promoted month the forecast is <strong>63.0</strong>: SHAP base <strong>47.1</strong> with promotion <strong>+12.5</strong>. In the months without a promotion, SHAP gives promotion a <em>negative</em> share of about −2.2 to −2.8, because the global-average base already includes some promotion; stepwise gives it exactly zero.</p>
<p><strong>Key takeaway:</strong> "base + contributions = forecast" first, then the baseline problem, which is the one that confuses planners.</p>`,
    tip: 'Say "base + contributions = forecast" first; then the baseline problem: it is the one that confuses planners in practice.' },
  { q: 'What is stepwise decomposition and when would you prefer it to SHAP?',
    a: `<p><strong>The DP Product Guide describes stepwise decomposition as a sequential, model-agnostic method: predict with the real drivers, switch every external driver to a neutral value to get the baseline, then add the drivers back one at a time in importance order and credit each with the change in prediction. Baseline + deltas = forecast.</strong></p>
<ol>
<li><strong>Train as usual</strong> on real driver data.</li>
<li><strong>Predict with real drivers:</strong> in-sample and future.</li>
<li><strong>Baseline:</strong> turn off all external drivers (zero, mean or a business-defined neutral value) and predict again.</li>
<li><strong>Order the drivers</strong> by a feature-importance method.</li>
<li><strong>Add them back one by one,</strong> crediting each with the change in prediction, until all are back.</li>
</ol>
<table>
<tr><th></th><th>Stepwise</th><th>SHAP</th></tr>
<tr><td>Baseline</td><td>Business-interpretable: volume without drivers</td><td>Global average</td></tr>
<tr><td>Tweedie</td><td>Works</td><td>Does not work in o9</td></tr>
<tr><td>Model accuracy</td><td>No compromise needed</td><td>May need compromises</td></tr>
<tr><td>Weakness</td><td>Order of drivers matters</td><td>Confusing baseline</td></tr>
</table>
<p><strong>The documented weakness:</strong> the order of drivers matters, which can create disconnects when planners use CML for scenarios (changing promotion weeks or discount %). Each step also needs another prediction run (our inference).</p>
<p><strong>Example (this module, KIDS-BIKE @ N1, promoted month):</strong> stepwise baseline <strong>46.6</strong>, promotion credited <strong>+16.4</strong> (SHAP credits +12.5). Drivers are added in the order Price, Promo, Holiday.</p>
<p><strong>Key takeaway:</strong> prefer stepwise when the objective is Tweedie or when planners will read the baseline; remember it depends on driver order.</p>`,
    tip: 'Mention the order dependence: it shows you know stepwise is not "free" Shapley.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Feature Importance & SHAP',
    subtitle: 'Planners trust what they can explain. Feature importance says which inputs the model relies on overall; SHAP and stepwise decomposition say how much each driver added to one specific forecast — and they do not always agree.',
    tabs: [
      { id: 'live', label: '🔬 Explain one forecast' },
      { id: 'imp', label: '📊 Importance, SHAP & stepwise', content: '<div id="ex-theory">' + prose('<p>Training the ML model…</p>') + '</div>' },
      { id: 'o9', label: '🧭 Decomposition in o9', content: o9Tab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'ex', height: 540,
    caption: `The ML engine (direct strategy, history to ${PANEL.labels[H0 - 1]}) forecasts the next six months for the focus series. <b>Top strip:</b> pick a month — promotions and holidays in that month are tagged. <b>Left waterfall:</b> SHAP — from the model's average prediction (base) to this forecast, one bar per driver group. <b>Right waterfall:</b> stepwise — from the forecast with every external driver switched off, adding drivers back in importance order. <b>Bottom:</b> which feature buckets the model relies on, by gain and by split.`,
    controls: select('ex-focus', 'Series', FOCUS, FOCUS[0].value) + slider('ex-step', 'Month', 1, 6, 1, 3) + select('ex-obj', 'Objective', [{ value: 'tweedie', label: 'Tweedie (o9 default)' }, { value: 'regression', label: 'Regression (squared error)' }], 'tweedie'),
    controls2: select('ex-imp', 'Importance view', [{ value: 'bucket', label: 'Driver buckets' }, { value: 'feature', label: 'Top features' }], 'bucket'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Both waterfalls end at the same forecast but start from different places. SHAP's base is the average prediction over training rows — which include promotion months — so in a month <em>without</em> a promotion SHAP gives Promo a <strong>negative</strong> share ("less than an average month"). Stepwise starts from the business baseline (no promotion, regular price, no holiday), so Promo is zero in quiet months and positive in promoted ones. Move the month slider across Mar Y5 on KIDS-BIKE to see it.</p>
    <p>Importance is a different question: Price ranks high by gain because price levels tell items apart, yet its stepwise contribution is near zero. Importance means predictive power across the data, not effect on this forecast. Note: o9's own SHAP does not work with the Tweedie objective; this teaching engine explains predictions in units, so both objectives decompose here.</p>`);

  const canvas = tab.querySelector('#ex-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let focus = FOCUS[0].value, step = 3, objective = 'tweedie', impView = 'bucket', r = null, alive = true, req = 0, hoverChip = -1;
  const series = () => PANEL.series.find(s => s.id === focus);
  const chipX = i => 56 + i * 124;

  function drawStrip() {
    const s = series();
    for (let i = 0; i < 6; i++) {
      const t = H0 + i, x = chipX(i), on = i + 1 === step;
      ctx.fillStyle = on ? 'rgba(56,189,248,0.22)' : (i === hoverChip ? 'rgba(148,163,184,0.15)' : 'rgba(148,163,184,0.07)');
      ctx.fillRect(x, 8, 116, 44);
      if (on) { ctx.strokeStyle = C.blue; ctx.lineWidth = 1.5; ctx.strokeRect(x, 8, 116, 44); }
      ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}. ${PANEL.labels[t]}`, x + 7, 20);
      ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
      const f = r ? r.forecasts[focus][i] : null;
      ctx.fillText(f == null ? '…' : `forecast ${fmt(f, 1)}`, x + 7, 34);
      const tags = [];
      if (s.drivers.promo[t]) tags.push(['PROMO', C.pink]);
      if (s.drivers.holidayType[t] !== 'NONE') tags.push([s.drivers.holidayType[t], C.green]);
      let tx = x + 7;
      ctx.font = 'bold 9px system-ui';
      for (const [txt, col] of tags) { ctx.fillStyle = col; ctx.fillText(txt, tx, 46); tx += ctx.measureText(txt).width + 8; }
    }
  }

  function draw() {
    clear(ctx);
    drawStrip();
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = DPV.text;
    ctx.fillText('SHAP — base (average prediction) → forecast', 56, 78);
    ctx.fillText('Stepwise — no-driver baseline → forecast', 470, 78);
    if (!r) { ctx.font = '12px system-ui'; ctx.fillText(`training… (one direct model per month, ${objective} objective)`, 270, 220); return; }
    const d = r.decomposition[step - 1];
    drawWaterfall(ctx, { x: 70, y: 96, w: 360, h: 180 }, {
      base: { label: 'base', value: d.shap.base },
      steps: d.shap.contributions.map(c => ({ label: SHORT[c.group] || c.group, value: c.value, color: GROUP_COLOR[c.group] || C.slate })),
      total: { label: 'forecast', value: d.shap.prediction }, valueFmt: v => fmt(v, 1),
    });
    drawWaterfall(ctx, { x: 490, y: 96, w: 310, h: 180 }, {
      base: { label: 'baseline', value: d.stepwise.baseline },
      steps: d.stepwise.steps.map(s => ({ label: `+${s.driver}`, value: s.delta, color: GROUP_COLOR[s.driver] || C.slate })),
      total: { label: 'forecast', value: d.stepwise.prediction }, valueFmt: v => fmt(v, 1),
    });
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = DPV.text; ctx.textAlign = 'left';
    ctx.fillText(impView === 'bucket' ? 'Importance by driver bucket (step-1 model) — share of total' : 'Top 8 features by gain (step-1 model) — share of total', 56, 330);
    drawLegend(ctx, 520, 326, [{ label: 'Gain (loss reduction)', color: C.teal, kind: 'box' }, { label: 'Split (times used)', color: C.orange, kind: 'box' }]);
    const g = r.importance.gain, sp = r.importance.split;
    const names = impView === 'bucket' ? g.buckets.map(b => b.bucket) : g.features.slice(0, 8).map(f => f.name);
    const shareOf = (list, n, k) => list.find(x => x[k] === n)?.share ?? 0;
    const k = impView === 'bucket' ? 'bucket' : 'name';
    drawGroupedBars(ctx, { x: 56, y: 346, w: 744, h: 150 }, {
      labels: names.map(n => (n.length > 18 ? n.replace('window_', 'win_').replace('_mean', '') : n)),
      groups: [
        { label: 'gain', values: names.map(n => shareOf(impView === 'bucket' ? g.buckets : g.features, n, k)), color: C.teal },
        { label: 'split', values: names.map(n => shareOf(impView === 'bucket' ? sp.buckets : sp.features, n, k)), color: C.orange },
      ], yMin: 0, yFmt: v => pct(v, 0),
    });
  }

  function ledger() {
    if (!r) { $('#ex-ledger').innerHTML = ''; return; }
    const d = r.decomposition[step - 1], s = series(), t = H0 + step - 1;
    const sp = d.shap.contributions.find(c => c.group === 'Promo')?.value ?? 0, sw = d.stepwise.steps.find(x => x.driver === 'Promo')?.delta ?? 0;
    $('#ex-ledger').innerHTML = cards([
      { color: C.blue, title: `SHAP · ${PANEL.labels[t]}`, body: `base <b>${fmt(d.shap.base, 1)}</b> + contributions (${d.shap.contributions.map(c => `${c.group} ${c.value >= 0 ? '+' : ''}${fmt(c.value, 1)}`).join(', ')}) = <b>${fmt(d.shap.prediction, 1)}</b>.` },
      { color: C.green, title: 'Stepwise', body: `baseline <b>${fmt(d.stepwise.baseline, 1)}</b> (${d.stepwise.order.join(' → ')} added back) = <b>${fmt(d.stepwise.prediction, 1)}</b>.` },
      { color: C.pink, title: 'Promo, two ways', body: `${s.drivers.promo[t] ? 'Promotion this month.' : 'No promotion this month.'} SHAP credits Promo with <b>${sp >= 0 ? '+' : ''}${fmt(sp, 1)}</b>, stepwise with <b>${sw >= 0 ? '+' : ''}${fmt(sw, 1)}</b>.` },
      { color: C.teal, title: 'Top by gain vs split', body: `Gain: <b>${r.importance.gain.features[0].name}</b> (${pct(r.importance.gain.features[0].share, 0)}). Split: <b>${r.importance.split.features[0].name}</b> (${pct(r.importance.split.features[0].share, 0)}).` },
    ]);
  }

  function status(msg) {
    $('#ex-status').textContent = msg || (r ? `Click a month in the strip or drag the slider · backtest WMAPE of this model set-up: ${pct(r.backtest.wmape)}` : 'training… (six direct models, then SHAP over a background sample)');
  }

  function load() {
    const my = ++req;
    r = null; draw(); ledger(); status();
    getML({ focus, objective }).then(res => { if (!alive || my !== req) return; r = res; draw(); ledger(); status(); });
  }
  const setStep = v => { step = v; $('#ex-step').value = v; $('#ex-step-val').textContent = v; draw(); ledger(); };

  $('#ex-focus').addEventListener('change', e => { focus = e.target.value; load(); });
  $('#ex-obj').addEventListener('change', e => { objective = e.target.value; load(); });
  $('#ex-imp').addEventListener('change', e => { impView = e.target.value; draw(); });
  $('#ex-step').addEventListener('input', e => setStep(+e.target.value));
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    const i = p.y >= 8 && p.y <= 52 ? Math.floor((p.x - 56) / 124) : -1;
    hoverChip = i >= 0 && i < 6 && p.x - chipX(i) <= 116 ? i : -1;
    canvas.style.cursor = hoverChip >= 0 ? 'pointer' : 'default';
    draw();
    if (hoverChip >= 0 && r) status(`${PANEL.labels[H0 + hoverChip]}: forecast ${fmt(r.forecasts[focus][hoverChip], 1)} — click to explain this month`);
    else status();
  });
  canvas.addEventListener('mouseleave', () => { hoverChip = -1; draw(); status(); });
  canvas.addEventListener('click', () => { if (hoverChip >= 0) setStep(hoverChip + 1); });
  load();

  getML({ focus: 'KIDS-BIKE@N1', objective: 'tweedie' }).then(res => { if (alive) container.querySelector('#ex-theory').innerHTML = impTab(FACTS(res)); });
  return () => { alive = false; };
}

function impTab(f) {
  return scroll(
    section('Three questions, three tools', '',
      table(['Tool', 'Question it answers', 'Scope', 'Adds up to the forecast?'], [
        ['Feature importance (gain)', 'Which inputs reduced the training loss most?', 'Whole model (per slice, per step model)', 'No — shares of total gain'],
        ['Feature importance (split)', 'Which inputs did the trees use most often?', 'Whole model', 'No — shares of split count'],
        ['SHAP', 'How much did each driver move <em>this</em> forecast away from the average prediction?', 'One forecast', 'Yes: base + contributions'],
        ['Stepwise decomposition', 'How much does each driver add on top of a no-driver baseline?', 'One forecast (history and future)', 'Yes: baseline + deltas'],
      ])) +
    section('Measured on the panel', `KIDS-BIKE @ N1, ${f.objective} objective, six direct models.`,
      cards([
        { color: C.teal, title: 'Gain vs split', body: `By gain the top bucket is <b>${f.gainTop}</b> and the top feature <code>${f.topFeatureGain}</code>; by split the top bucket is <b>${f.splitTop}</b> and the top feature <code>${f.topFeatureSplit}</code>. Recent-history features are used in many small splits; the seasonal lag delivers the big loss reductions.` },
        { color: C.amber, title: 'Price: important, not causal here', body: `Price carries <b>${pct(f.priceGain, 0)}</b> of gain — more than Promo (${pct(f.promoGain, 0)}) — because price levels (49, 199, 499, 1,899) tell items apart in a pooled model. Stepwise credits price with almost nothing: importance is predictive power, not effect.` },
        { color: C.pink, title: `The promo month (${f.promoMonth})`, body: `Forecast <b>${fmt(f.promoPred, 1)}</b>. SHAP: base ${fmt(f.promoBase, 1)}, Promo <b>+${fmt(f.promoShap, 1)}</b>. Stepwise: baseline ${fmt(f.promoBaseline, 1)}, Promo <b>+${fmt(f.promoStepwise, 1)}</b>.` },
        { color: C.blue, title: 'The quiet months', body: `With no promotion, SHAP still gives Promo <b>${f.quietShapPromo.map(v => fmt(v, 1)).join(', ')}</b> — negative, because its base is an average over months that include promotions. Stepwise gives <b>${f.quietStepwisePromo.map(v => fmt(v, 1)).join(', ')}</b>.` },
      ])) +
    section('SHAP — the fair-share idea', 'Shapley values come from cooperative game theory: share a payout among players according to their average marginal contribution.',
      table(['Property', 'Meaning for a forecast'], [
        ['Efficiency', 'Base + all contributions = the forecast exactly (checked here for every month).'],
        ['Symmetry', 'Two drivers that change the prediction identically in every combination get equal credit.'],
        ['Dummy', 'A driver the model never uses gets exactly zero.'],
        ['Additivity', 'For a combined model, contributions are the sum of each part\'s contributions.'],
      ]) + prose('<p><b>Worked example.</b> Two drivers: with neither the model predicts 40, with only Promo 52, with only Holiday 44, with both 58. Promo\'s marginal effect is 12 (added first) or 14 (added after Holiday): average <b>13</b>. Holiday: 4 or 6, average <b>5</b>. Check: 40 + 13 + 5 = 58. The engine does exactly this over every order of the driver groups (Seasonality, Recent history, Trend, Promo, Price, Holiday), using a background sample of training rows as "driver absent".</p>')) +
    section('Stepwise — the business baseline', '', prose(`<p>Switch every external driver to neutral (no promotion, regular price, no holiday) and predict: the <b>baseline</b>. Then add drivers back in descending importance (here: ${f.order.join(' → ')}) and credit each with the change. Baseline + deltas = forecast, exactly. The order matters: a driver added later is credited with any interaction it has with drivers already added.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['High importance means a big effect on the forecast.', 'Importance is predictive power over the training data; price here is important but has almost no stepwise effect.'],
        ['A negative SHAP for Promo means the promotion hurts.', 'It means "below the average prediction" — the base includes promoted months.'],
        ['SHAP and stepwise should agree.', 'They answer different questions from different baselines; both add up, to the same forecast.'],
        ['The baseline is trend + seasonality.', 'In o9 decomposition the baseline is everything not attributed to a driver; it cannot yet be split into trend, seasonality and residual.'],
      ]))
  );
}

function o9Tab() {
  return scroll(
    section('Driver and feature importance in o9', 'Paraphrased from the Product Guide.',
      cards([
        { color: C.teal, title: 'Importance type', body: 'CML offers gain (total loss improvement from a feature\'s splits) and split (how often a feature is used, normalised). Gain is the default.' },
        { color: C.blue, title: 'Buckets and feature level', body: 'Features roll up into buckets such as Seasonality, Trend, Holiday, Promo, Price, Weather and attribute groups; a later release added feature-level detail (columns like lag_1, week_of_year, window_7_lag_1_mean) for data scientists.' },
        { color: C.amber, title: 'Limits', body: 'All intersections in a slice share one importance profile (one model per slice); importance is averaged across the per-horizon models and across features in the same bucket.' },
      ])) +
    section('Forecast decomposition', 'Breaks a CML forecast into a baseline and driver contributions — shown as coloured areas under the forecast line.',
      table(['Method', 'Strengths', 'Limits (documented)'], [
        ['SHAP (introduced first)', 'Fair-share attribution with formal properties; drivers with several inputs (temperature, sunshine…) can be grouped into one component', 'Baseline is a global average, not the business baseline; best with the regression objective — under Tweedie components come out on a log scale and o9 states SHAP does not work with Tweedie; sensible output may need accuracy compromises'],
        ['Stepwise (later release)', 'Business-interpretable baseline; works with any model and objective, including Tweedie; no accuracy compromise', 'Higher runtime; driver order matters and can confuse scenario runs'],
      ]) + prose('<p>Both depend on driver data that is accurate and well correlated with demand, and on good feature engineering; spurious correlations can show up as contributions. Decomposition was later extended to history and, in the multi-level ML workflow, disaggregated from the statistical level down to planning level (baseline, holiday, promo, price, marketing, weather and residual components) so planners can overlay drivers and components in one chart.</p>')) +
    section('Why o9 decomposes — and how', 'Paraphrased from the Guide.',
      cards([
        { color: C.teal, title: 'Open the black box', body: 'An ML forecast has many inputs and complex maths, so it can feel like a black box. Explaining <em>why</em> the system forecast a number builds trust; trust drives adoption; adoption lets the business automate more of the planning process. Data scientists use the same view to see how well driver effects were modelled and where to improve.' },
        { color: C.blue, title: 'Choice of method', body: 'The Guide names LIME and SHAP as two common ways to explain complex models and says o9 relied on SHAP for its first decomposition, later adding stepwise (set <b>CML Decomposition Strategy</b> to stepwise, then compare the two in Review Forecast). It does not give a reason for preferring SHAP over LIME. (General background: LIME fits a simple local surrogate model around one prediction; SHAP distributes the prediction by Shapley values.)' },
        { color: C.amber, title: 'Review views', body: '<b>Outlook</b> shows the components as a stacked area chart that adds up to the forecast; <b>Breakdown</b> shows them as a table next to the forecast values.' },
      ])) +
    section('More documented limits', 'Beyond the SHAP/Tweedie issue in the table above.',
      table(['Limit', 'What it means for a planner'], [
        ['Not enabled for backtesting', 'You cannot decompose the backtest forecasts — the components exist for the live forecast (and, later, history), not for the validation runs.'],
        ['CML only', 'Decomposition is available for the CML algorithms, not for the statistical models.'],
        ['Global-model spill-over', 'CML is a global model, so a correlation learnt on one intersection can show up as a contribution on another where it does not reflect reality — e.g. a promo effect learnt on E-BIKE appearing on a store that never ran the promotion.'],
        ['Baseline not split further', 'o9 groups seasonality, trend, lags and leads (and the attribute drivers) into one <b>Baseline</b> component; trend, seasonality and the unexplained part cannot be separated.'],
      ])) +
    section('Decomposition at planning level (R2025.04)', 'In the multi-level ML workflow, components computed at the statistical level are disaggregated to planning level.',
      table(['Step', 'Where / what'], [
        ['1. Switch it on', 'In the CML setup, set <b>CML Decomposition</b> to True — decomposition is then populated for future forecasts and history at stat level.'],
        ['2. System Stat', 'Run the System Stat action for the version and forecast iteration — this generates the components.'],
        ['3. Disaggregate Stat', 'Split the components from stat level down to planning level.'],
        ['4. Reconciled Fcst', 'Run the Reconciled Fcst action to reconcile the disaggregated components.'],
        ['5. Review', 'Review forecast and history decomposition in Review Forecast — in the Guide\'s example, forecast spikes line up with spikes in the promo driver.'],
      ]) +
      prose('<p><b>The measures:</b> each stat-level component <code>ML Fcst L1 CML &lt;X&gt;</code> becomes a planning-level <code>Stat Fcst CML &lt;X&gt;</code>, for X = Baseline, Holiday, Promo, Price, Marketing, Weather and <b>Residual</b>.</p>') +
      cards([
        { color: C.pink, title: 'Drivers vs demand assumptions', body: 'Planners can compare what the model attributes to drivers with their <b>demand assumptions (DA)</b> — documented, quantified adjustments with a reason and an owner (e.g. "+150 E-BIKE in May for a dealer launch"). If the model already credits the promo with +150, adding the same DA on top double-counts it. (DA is used, not defined, in the Guide; this definition is general practice.)' },
        { color: C.green, title: 'Which component changed', body: 'When this cycle\'s forecast differs from the last, the components show whether promo, price, weather or the baseline moved.' },
        { color: C.violet, title: 'Overlay', body: 'Drivers, forecast and components in one chart — not possible at stat level.' },
      ])) +
    section('This tool vs o9', '', prose('<p>The engine here computes exact Shapley values over driver groups against a background sample of training rows, on predictions in units — so it works for Tweedie too. That is a teaching choice; in o9, choose stepwise when the objective is Tweedie.</p><p>Grouping also differs: the canvas shows <b>Seasonality</b>, <b>Recent history</b> (lags and rolling means) and <b>Trend</b> as separate groups so you can see what the model leans on. In o9 all of these roll into a single <b>Baseline</b> component, next to Holiday, Promo, Price, Marketing and Weather — so do not expect a "recent history" component in the product.</p>')) +
    section('Interview angle', '', prose('<p>Separate the three questions (what the model relies on, why this number, what the business baseline is), name gain vs split, explain SHAP\'s base + contributions with its fairness properties, then give o9\'s practical guidance: stepwise for Tweedie and for planner-facing baselines.</p>'))
  );
}
