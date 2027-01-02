// dp/cml-strategy.js — Direct · Recursive · Hybrid (ML Forecasting).
// Canvas: the ML engine (sim/dp/ml/strategy.js) trains the three strategies on
// the 30-series store panel up to Jun Y4 and forecasts Jul–Dec Y4. One series
// is drawn with all three forecasts and the "fed actuals" line (the same
// recursive model given the true lags); below, the pooled error by step and
// the part of the recursive forecast that comes from feeding its own
// predictions back. Training runs after paint and is cached.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { prepare, runStrategy, forecastRecursive } from '../../sim/dp/ml/strategy.js';
import { DEFAULT_SPEC, lagsFor } from '../../sim/dp/ml/features.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { sum } from '../../sim/dp/util.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, later } from './shared.js';

export const CUT = 42, H = 6;
const STRATS = [
  { key: 'direct', label: 'Direct', color: C.teal },
  { key: 'recursive', label: 'Recursive', color: C.pink },
  { key: 'hybrid', label: 'Hybrid', color: C.amber },
];
const SERIES = ['KIDS-BIKE@N1', 'ROAD-BIKE@S1', 'E-BIKE@N1', 'HELMET@S2', 'SPARE-PART@N1'].map(v => ({ value: v, label: v }));

/**
 * Train all three strategies on the panel up to `cut` and score the next H
 * months. "fed" is the recursive model given the TRUE lags at every step (what
 * it would forecast if it never had to use its own predictions); the gap
 * between recursive and fed is error that came purely from feeding back.
 */
export function strategyLab(series = PANEL.series, { cut = CUT, horizon = H, cutoff = 3, windows = [3, 6] } = {}) {
  const spec = { ...DEFAULT_SPEC, windows };
  const P = prepare(series, cut);
  const runs = {
    direct: runStrategy(P, 'direct', horizon, { spec }),
    recursive: runStrategy(P, 'recursive', horizon, { spec }),
    hybrid: runStrategy(P, 'hybrid', horizon, { spec, cutoff }),
  };
  const actual = {}, fed = {};
  for (const p of P) {
    const s = series.find(x => x.id === p.id);
    actual[p.id] = s.history.slice(cut, cut + horizon);
    fed[p.id] = Array.from({ length: horizon }, (_, i) => {
      const y = s.history.slice(0, cut + i);
      return forecastRecursive(runs.recursive.bundle, { ...p, y, scaled: y.map(v => v / p.scale) }, 1)[0];
    });
  }
  const ids = P.map(p => p.id);
  const forecasts = { ...Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, r.forecasts])), fed };
  const byStep = Object.fromEntries(Object.entries(forecasts).map(([k, F]) => [k,
    Array.from({ length: horizon }, (_, i) => wmape(ids.map(id => actual[id][i]), ids.map(id => F[id][i])))]));
  const overall = Object.fromEntries(Object.entries(forecasts).map(([k, F]) => [k, wmape(ids.flatMap(id => actual[id]), ids.flatMap(id => F[id]))]));
  const drift = Array.from({ length: horizon }, (_, i) =>
    sum(ids.map(id => Math.abs(forecasts.recursive[id][i] - fed[id][i]))) / sum(ids.map(id => actual[id][i])));
  return { cut, horizon, cutoff, windows, actual, forecasts, byStep, overall, drift, models: Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, r.modelsTrained])) };
}

const labKey = (cutoff, windows) => `g6-strategy|${cutoff}|${windows.join(',')}`;
const getLab = (cutoff = 3, windows = [3, 6]) => later(labKey(cutoff, windows), () => strategyLab(PANEL.series, { cutoff, windows }));

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(lab = strategyLab(), lagsOnly = null) {
  const f = {
    direct: lab.overall.direct, recursive: lab.overall.recursive, hybrid: lab.overall.hybrid, fed: lab.overall.fed,
    models: lab.models,
    step1Same: lab.byStep.direct[0] === lab.byStep.recursive[0] && lab.byStep.hybrid[0] === lab.byStep.direct[0],
    recStepLast: lab.byStep.recursive[lab.horizon - 1], dirStepLast: lab.byStep.direct[lab.horizon - 1],
    recWorseSteps: lab.byStep.recursive.filter((v, i) => i > 0 && v > lab.byStep.direct[i]).length,
    driftMax: Math.max(...lab.drift), driftFirst: lab.drift[0],
    lags1: lagsFor(1), lags6: lagsFor(6), lags13: lagsFor(13),
  };
  if (lagsOnly) { f.recursiveLagsOnly = lagsOnly.overall.recursive; f.directLagsOnly = lagsOnly.overall.direct; }
  return f;
}

export const IQ = [
  { q: 'Explain direct, recursive and hybrid multi-step ML forecasting. When would you pick each?',
    a: `<p><strong>Direct trains one model per forecast step; recursive trains one next-step model and feeds its predictions back as inputs; hybrid runs direct up to a cutoff and then uses the direct predictions recursively. Direct is usually the most accurate near term but the most expensive; recursive is cheap but errors build up; hybrid balances the two for long horizons.</strong></p>
<table>
<tr><th></th><th>Direct</th><th>Recursive</th><th>Hybrid</th></tr>
<tr><td>Models</td><td>One per step</td><td>One</td><td>One per step up to the cutoff</td></tr>
<tr><td>Inputs for step h</td><td>Only lags ≥ h</td><td>Its own earlier predictions as the newest lags</td><td>Direct, then predicted lags after the cutoff</td></tr>
<tr><td>Strength</td><td>Accuracy, horizon-specific patterns</td><td>Cheap, less memory</td><td>Long horizons with fewer models</td></tr>
<tr><td>Weakness</td><td>Compute and memory, especially for many buckets (e.g. >52)</td><td>Errors accumulate over the horizon</td><td>Some propagation beyond the cutoff</td></tr>
</table>
<p><strong>When to pick each (DP Product Guide):</strong></p>
<ul>
<li><strong>Direct:</strong> typically more accurate, especially near term; most effective with continuous history of 3+ years.</li>
<li><strong>Recursive:</strong> for limited history, such as new product launches, or to stabilise forecasts when direct ones are volatile.</li>
<li><strong>Hybrid:</strong> for accurate short-term forecasts plus scalable long-term ones.</li>
</ul>
<p><strong>Example (this module: 6-month horizon, 30-series panel):</strong> direct <strong>13.8%</strong> WMAPE with <strong>6</strong> models; recursive <strong>15.1%</strong> with <strong>1</strong>; hybrid with a 3-month cutoff <strong>13.4%</strong> with <strong>3</strong>: direct's accuracy for half the training.</p>
<p><strong>Key takeaway:</strong> say what each model is allowed to see: a step-h direct model may only use lags of h or more.</p>`,
    tip: 'Say what each model is allowed to see: a step-h direct model may only use lags ≥ h. That one sentence shows you understand leakage.' },
  { q: 'Why do recursive forecasts degrade with horizon, and how do you limit it?',
    a: `<p><strong>From step 2 on, the model's inputs include its own earlier predictions instead of actuals, so each error becomes part of the next input: error propagation. The DP Product Guide notes this risk grows with the horizon, and recommends rolling statistics rather than the most recent lags for stability.</strong></p>
<ul>
<li><strong>Why it degrades:</strong> an error at step 1 sits in the lag features used at step 2, and so on.</li>
<li><strong>Rolling means over recent lags (from the Guide):</strong> using the latest lags as features intensifies propagation; window means average out a single bad prediction.</li>
<li><strong>Directional accuracy (from the Guide):</strong> tends to be lower for recursive than for direct, especially short term.</li>
<li><strong>Other levers (general practice):</strong> keep strong drivers that are known in advance (calendar, planned promotions), and use hybrid so the first periods come from direct models.</li>
<li><strong>How to measure it:</strong> run the same model with the true lags filled in and compare.</li>
</ul>
<p><strong>Example (this module):</strong> recursive is worse than direct at <strong>5</strong> of steps 2–6, and at step 6 scores <strong>18.5%</strong> against <strong>17.4%</strong>. The propagated moves reach up to <strong>6.1%</strong> of volume, but on this smooth panel they partly cancel: given the true lags, the same model scores 15.3% against 15.1%. On noisier, shorter or trending data propagation matters more.</p>
<p><strong>Key takeaway:</strong> propagation is the cost of recursion; rolling means, known drivers and hybrid limit it.</p>`,
    tip: 'The o9 guidance explicitly recommends rolling means over recent lags for stability: quoting that shows product awareness.' },
  { q: 'A data scientist switched CML from direct to recursive to cut runtime and accuracy dropped. What do you check?',
    a: `<p><strong>First, whether the parameters were re-tuned: the DP Product Guide says switching from direct to recursive requires manual adjustment of the CML parameters. Then compare error step by step, not one overall number, and consider hybrid or grouped buckets as cheaper alternatives that keep direct's near-term accuracy.</strong></p>
<ol>
<li><strong>Re-tuning:</strong> the lag list, windows and tree size tuned for direct are not automatically right for recursive.</li>
<li><strong>Error by step:</strong> recursive often matches direct at step 1 (the same first model) and loses further out.</li>
<li><strong>History length:</strong> direct needs long continuous history (3+ years, per the Guide); recursive tolerates short series better, so the right answer can differ by segment.</li>
<li><strong>Cheaper alternatives:</strong> hybrid with a short cutoff, or CML Model Horizon, which groups several buckets into one direct model (it must divide the ML forecast period).</li>
</ol>
<p><strong>Example (this module):</strong> step 1 is identical for both strategies, but recursive is worse at 5 of steps 2–6, reaching 18.5% against 17.4% at step 6. Hybrid with a 3-month cutoff scores 13.4% against direct's 13.8% with half the models.</p>
<p><strong>Key takeaway:</strong> strategy effects depend on the horizon; re-tune after switching and compare error by step.</p>`,
    tip: 'Quote error by step, not a single WMAPE: interviewers want to hear that strategy effects are horizon-dependent.' },
  { q: 'Why would you switch a long-horizon CML iteration to the hybrid strategy, and what set-up rule comes with it?',
    a: `<p><strong>The DP Product Guide gives two reasons: better capture of recurring patterns at long horizons, and runtime (up to 40% faster than direct, by reusing the short-term models). The set-up rule: monthly and planning-month forecast horizons must be a multiple of the CML Hybrid Direct Horizon.</strong></p>
<ul>
<li><strong>Seasonality at long horizons:</strong> to forecast week + 104, direct can only use lag_104; hybrid can also use a predicted lag_52. The Guide's example shows a direct forecast dipping after the first 52 weeks in a way that is hard to explain, while hybrid stays stable with recurring patterns.</li>
<li><strong>Runtime:</strong> short-term models are reused for long-term horizons instead of training one model per bucket.</li>
<li><strong>The cutoff:</strong> the CML Hybrid Direct Horizon is fully configurable.</li>
<li><strong>The rule:</strong> with a 104-week short-term iteration and a cutoff of 52, the Guide's example allows 24 months mid term and 36 planning months long term.</li>
<li><strong>Before go-live:</strong> like any strategy switch, re-tune the parameters and compare error by step against the old setting.</li>
</ul>
<p><strong>Key takeaway:</strong> quote the evidence (the direct dip after week 52, up to 40% faster) and the horizon-multiple rule.</p>`,
    tip: 'Quote the evidence (direct dips after week 52; up to 40% faster) and the horizon-multiple rule: specifics beat "hybrid is the best of both worlds".' },
  { q: 'In a hybrid strategy with a 12-month cutoff, how is month 24 forecast?',
    a: `<p><strong>Months 1–12 come from twelve direct models. For month 24, the step-12 model is applied again, with its lag_12 filled by the hybrid's own forecast for month 12 (a predicted value) plus any older actual lags. A pure direct model for month 24 could only use lag_24 and older.</strong></p>
<ol>
<li><strong>Months 1–12:</strong> one direct model per month; the step-h model uses lags of h or more.</li>
<li><strong>Month 24:</strong> reuse the step-12 model. Its lag_12 input is month 12's hybrid forecast.</li>
<li><strong>Compare with direct:</strong> a month-24 direct model only sees lag_24 and older, so its nearest seasonal information is two years old.</li>
</ol>
<p><strong>Example (this module's lag lists):</strong> the step-1 model uses lags 1, 2, 3 and 12; step 6 uses 6, 7, 8 and 12; a step-13 direct model could only use 13, 14, 15 and 24.</p>
<p><strong>What is the trade-off?</strong> Hybrid reaches further with nearer seasonal information and only twelve models, at the price of some error propagation beyond the cutoff.</p>
<p><strong>Key takeaway:</strong> this is the Guide's week-104 example (predicted lag_52 vs lag_104) in monthly terms.</p>`,
    tip: 'This mirrors the Guide\'s week-104 example (lag_52 predicted vs lag_104) in monthly terms.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Direct · Recursive · Hybrid',
    subtitle: 'An ML model forecasts one step at a time. Direct trains a separate model for every step, recursive trains one and feeds its own predictions back, hybrid does direct up to a cutoff and recursive beyond it. The choice trades accuracy, runtime and how far errors travel.',
    tabs: [
      { id: 'live', label: '🛤️ Three strategies, one panel' },
      { id: 'how', label: '⚙️ What each model may see', content: '<div id="st-how">' + prose('<p>Training the strategies on the panel…</p>') + '</div>' },
      { id: 'o9', label: '🧭 Choosing in o9', content: '<div id="st-o9">' + prose('<p>Training the strategies on the panel…</p>') + '</div>' },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'st', height: 500,
    caption: `The ML engine trains all three strategies on the 30-series store panel with history up to <b>${PANEL.labels[CUT - 1]}</b> and forecasts the next ${H} months, which we already know. <b>Top:</b> one series — actuals in white, the three forecasts, and a grey dashed line: the recursive model given the <em>true</em> lags each month. <b>Bottom left:</b> error (WMAPE) by forecast step, pooled over all 30 series. <b>Bottom right:</b> how far the recursive forecast drifts from the fed-true-lags line — the part of the forecast that comes only from the model eating its own predictions.`,
    controls: select('st-series', 'Series', SERIES, SERIES[0].value) + slider('st-cutoff', 'Hybrid cutoff C =', 1, 5, 1, 3),
    controls2: select('st-feat', 'Features', [{ value: 'win', label: 'Recent lags + rolling means' }, { value: 'lags', label: 'Recent lags only' }], 'win'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>At <strong>step 1</strong> all three strategies use the same step-1 model, so their first bars are identical. From step 2 the recursive model is fed its own month-1 guess as <code>lag_1</code>; direct switches to a model trained specifically for that step; hybrid uses direct models up to the cutoff C and then rolls the step-C model forward. Drag <b>C</b>: C = 1 is pure recursive, C = ${H} is pure direct.</p>
    <p>The right-hand bars isolate <strong>propagation</strong>: same model, same month, only the inputs differ (its own predictions vs the truth). It is zero at step 1 by construction and appears from step 2. Propagated deviations can compound or partly cancel; on this smooth panel they stay at a few percent of volume, while error grows with horizon for every strategy. The <b>Features</b> switch tests the Guide's advice to prefer rolling means over raw recent lags — measure it, don't assume it.</p>`);

  const canvas = tab.querySelector('#st-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = SERIES[0].value, cutoff = 3, feat = 'win', lab = null, hover = null, geo = null, alive = true, req = 0;
  const windows = () => (feat === 'win' ? [3, 6] : []);
  const from = CUT - 12;

  function draw() {
    clear(ctx);
    const s = PANEL.series.find(x => x.id === key);
    const hist = s.history.slice(from, CUT + H);
    const series = [{ values: hist, color: DPV.actual, width: 1.6 }];
    if (lab) {
      series.push({ values: lab.forecasts.fed[key], from: 12, color: C.slate, dash: [4, 3], width: 1.6 });
      for (const st of STRATS) series.push({ values: lab.forecasts[st.key][key], from: 12, color: st.color, width: 2.2, dots: true });
    }
    drawLegend(ctx, 56, 14, [{ label: 'Actual', color: DPV.actual }, ...STRATS.map(st => ({ label: st.label, color: st.color })), { label: 'Recursive fed true lags', color: C.slate, dash: [4, 3] }]);
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 196 }, {
      labels: PANEL.labels.slice(from, CUT + H), series, cursor: hover,
      windows: [{ from: 12, to: 12 + H - 1, label: 'backtest window (actuals known)', color: DPV.forecast }],
      vlines: lab && cutoff < H ? [{ t: 12 + cutoff, between: true, color: C.amber, label: 'hybrid: recursive →' }] : [],
    });
    ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.muted;
    ctx.fillText('WMAPE by forecast step — all 30 series', 56, 272);
    ctx.fillText('Recursive drift from fed-true-lags (% of volume)', 590, 272);
    if (!lab) {
      ctx.fillStyle = DPV.text; ctx.font = '12px system-ui';
      ctx.fillText('training 3 strategies on 30 series…', 300, 380);
      return;
    }
    drawGroupedBars(ctx, { x: 56, y: 286, w: 480, h: 180 }, {
      labels: Array.from({ length: H }, (_, i) => `step ${i + 1}`),
      groups: STRATS.map(st => ({ label: st.label, values: lab.byStep[st.key], color: st.color })),
      yMin: 0, yFmt: v => pct(v, 0),
    });
    drawBars(ctx, { x: 600, y: 286, w: 200, h: 180 }, {
      labels: lab.drift.map((_, i) => `${i + 1}`), values: lab.drift, yMin: 0, yMax: Math.max(0.05, ...lab.drift),
      valueFmt: v => pct(v, 1), yFmt: v => pct(v, 0), colorOf: () => C.pink,
    });
  }

  function ledger() {
    if (!lab) { $('#st-ledger').innerHTML = ''; return; }
    const s = lab.byStep;
    $('#st-ledger').innerHTML = cards([
      { color: C.teal, title: 'Direct', body: `<b>${pct(lab.overall.direct)}</b> WMAPE over the ${H} months · <b>${lab.models.direct}</b> models (one per step). Step ${H}: ${pct(s.direct[H - 1])}.` },
      { color: C.pink, title: 'Recursive', body: `<b>${pct(lab.overall.recursive)}</b> WMAPE · <b>${lab.models.recursive}</b> model. Worse than direct at <b>${s.recursive.filter((v, i) => i > 0 && v > s.direct[i]).length}</b> of steps 2–${H}. Step ${H}: ${pct(s.recursive[H - 1])}.` },
      { color: C.amber, title: `Hybrid (C = ${cutoff})`, body: `<b>${pct(lab.overall.hybrid)}</b> WMAPE · <b>${lab.models.hybrid}</b> models — direct for steps 1–${cutoff}, then recursive on direct predictions.` },
      { color: C.slate, title: 'Propagation', body: `Fed the true lags, the recursive model scores <b>${pct(lab.overall.fed)}</b>. Feeding back its own predictions moves its forecast by up to <b>${pct(Math.max(...lab.drift), 1)}</b> of volume at a step.` },
    ]);
  }

  function status() {
    const st = $('#st-status');
    if (!lab) { st.textContent = 'training… (direct trains one model per step — the slowest of the three)'; return; }
    if (hover == null || hover < 12) { st.textContent = `Hover the top chart for values · features: ${feat === 'win' ? 'lags + window means' : 'recent lags only'}`; return; }
    const i = hover - 12, a = lab.actual[key][i];
    st.textContent = `${PANEL.labels[from + hover]} (step ${i + 1}) · actual ${fmt(a)} · direct ${fmt(lab.forecasts.direct[key][i], 1)} · recursive ${fmt(lab.forecasts.recursive[key][i], 1)} · hybrid ${fmt(lab.forecasts.hybrid[key][i], 1)} · fed true lags ${fmt(lab.forecasts.fed[key][i], 1)}`;
  }

  function refresh() {
    const my = ++req;
    lab = null; draw(); ledger(); status();
    getLab(cutoff, windows()).then(r => {
      if (!alive || my !== req) return;
      lab = r; draw(); ledger(); status();
    });
  }

  $('#st-series').addEventListener('change', e => { key = e.target.value; draw(); status(); });
  $('#st-cutoff').addEventListener('input', e => { cutoff = +e.target.value; $('#st-cutoff-val').textContent = cutoff; refresh(); });
  $('#st-feat').addEventListener('change', e => { feat = e.target.value; refresh(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 240 ? geo.tAt(p.x) : null; draw(); status(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); status(); });
  refresh();

  // Theory tabs need engine numbers: fill them once the default lab and the lags-only lab are trained.
  Promise.all([getLab(3, [3, 6]), getLab(3, [])]).then(([a, b]) => {
    if (!alive) return;
    const f = FACTS(a, b);
    container.querySelector('#st-how').innerHTML = howTab(f);
    container.querySelector('#st-o9').innerHTML = o9Tab(f);
  });
  return () => { alive = false; };
}

function howTab(f) {
  const lagRow = h => `<code>${lagsFor(h).map(k => `lag_${k}`).join(', ')}</code>`;
  return scroll(
    section('One model per step, or one model reused', 'Every ML forecast is a stack of one-step questions. The strategies differ in which model answers each step and what it is allowed to see.',
      table(['Strategy', 'Models trained (H steps)', 'Inputs at step h', 'Strength', 'Weakness'], [
        ['Direct', 'H — one per step', 'Only actual lags ≥ h (the last h − 1 months do not exist yet)', 'Each horizon optimised for itself; no error feedback', 'Many models; far steps see only old lags; long horizons can look unstable'],
        ['Recursive', '1 — the step-1 model', 'lag_1, lag_2… filled with its own earlier predictions', 'Cheap; always uses "recent" lags; works with short history', 'Errors propagate; weaker directional accuracy short term'],
        ['Hybrid (cutoff C)', 'C', 'Direct for h ≤ C; beyond C the step-C model with predicted lags', 'Direct accuracy early, long reach with few models', 'Propagation beyond C; C must be tuned'],
      ])) +
    section('The no-look-ahead rule, by step', 'Lags a step-h model may use in this engine (recent lags plus the seasonal lag 12 · ⌈h/12⌉). Computed by the engine\'s lagsFor().',
      table(['Step h', 'Lag columns', 'Rolling means'], [
        ['1', lagRow(1), '<code>window_3_lag_1_mean</code>, <code>window_6_lag_1_mean</code>'],
        ['6', lagRow(6), '<code>window_3_lag_6_mean</code>, <code>window_6_lag_6_mean</code>'],
        ['13', lagRow(13), 'windows ending 13 months back — the seasonal lag jumps to 24'],
      ]) + prose(`<p>That last row is the hybrid argument in miniature: a direct model for month 13 can only use <code>lag_24</code> as its seasonal anchor, while a hybrid can feed in its own month-1 forecast as <code>lag_12</code>. The Guide makes the same point in weekly terms (week + 104 reaching for lag_52 instead of lag_104).</p>`)) +
    section('Measured on the panel', `Backtest from ${PANEL.labels[CUT - 1]}, ${H} months, pooled over 30 series.`,
      cards([
        { color: C.teal, title: 'Direct', body: `<b>${pct(f.direct)}</b> WMAPE with <b>${f.models.direct}</b> models.` },
        { color: C.pink, title: 'Recursive', body: `<b>${pct(f.recursive)}</b> WMAPE with <b>${f.models.recursive}</b> model; worse than direct at ${f.recWorseSteps} of steps 2–${H}.` },
        { color: C.amber, title: 'Hybrid, C = 3', body: `<b>${pct(f.hybrid)}</b> WMAPE with <b>${f.models.hybrid}</b> models — about direct's accuracy for half the training.` },
        { color: C.slate, title: 'Propagation', body: `Zero at step 1 (${pct(f.driftFirst, 1)}), up to <b>${pct(f.driftMax, 1)}</b> of volume at later steps. On this smooth panel the moves are small and partly cancel — given the true lags the same model scores ${pct(f.fed)} vs ${pct(f.recursive)}. On noisier, shorter or trending data propagation matters more.` },
      ])) +
    section('Worked example — how propagation starts', '', prose(`<p>A recursive model forecasts month 1 as 100 when the truth will be 90 (+10). For month 2 its <code>lag_1</code> input is 100, not 90. If the model has learnt that demand follows roughly 0.6 × last month + 0.4 × the window mean, month 2 inherits 0.6 × 10 = <b>+6</b> of the first error before making any error of its own. With a 3-month mean as the input instead, the bad month is diluted to 10 / 3 ≈ <b>+3.3</b> — the reason rolling statistics are steadier than raw recent lags.</p>`))
  );
}

function o9Tab(f) {
  return scroll(
    section('Guidance from the Product Guide (paraphrased)', 'How o9 frames the CML forecast strategy parameter.',
      cards([
        { color: C.teal, title: 'Direct', body: 'Usually the more accurate choice, especially near term, but it needs continuous history of roughly <b>three years or more</b>, costs one model per bucket (heavy when there are dozens of weekly buckets) and can struggle to give a sensible long-range shape.' },
        { color: C.pink, title: 'Recursive', body: 'One model, less memory, better suited to short histories such as launches, and it can steady a volatile direct forecast. Risks: error propagation over long horizons and lower directional accuracy short term.' },
        { color: C.amber, title: 'Hybrid', body: 'Direct up to a configurable cutoff, then direct predictions are fed recursively. o9 positions it for long horizons — better recurring seasonality than long-range direct models, and the Guide quotes runtimes <b>up to 40% faster</b> than direct because trained short-term models are reused for the long range. Available from R2024.12.03.' },
        { color: C.violet, title: 'Model Horizon', body: 'A related lever: group several forecast buckets into one direct model instead of one model per bucket, to cut runtime when there are many buckets. One model per bucket is usually most accurate. The value must divide the ML Forecast Period — for 104 weeks: 1, 2, 4, 8, 13, 26, 52 or 104 (see the <a href="#dp-ml-basics">CML parameter sheet</a>).' },
      ])) +
    section('Hybrid in o9 — the specifics', 'What the Guide adds beyond the concept (paraphrased).',
      table(['Topic', 'What the Guide says'], [
        ['Why more lags help', 'Forecasting week + 104, a direct model can only use lag_104; the hybrid can also use a <em>predicted</em> lag_52, so it has more seasonal information for the long range. (Our monthly analogue: month + 24 with lag_24 only vs a predicted lag_12 as well.)'],
        ['Cutoff', 'The point where direct predictions start to be fed back is fully configurable — the <b>CML Hybrid Direct Horizon</b>.'],
        ['Evidence shown', 'On the Generate Forecast details chart in its example, the direct forecast dips after the first 52 weeks in a way that is hard to explain, while the hybrid stays stable and keeps the recurring pattern across the whole horizon.'],
        ['Horizon rule', 'Month and planning-month forecast periods must be a multiple of the hybrid direct horizon. Its example: a 104-week short-term iteration with a hybrid direct horizon of 52 allows a 24-month mid-term and a 36-planning-month long-term period — both whole multiples of the one-year cutoff (2 × 12, 3 × 12).'],
        ['Set-up', 'Set CML Forecast Strategy to hybrid for the iteration, generate the ML forecast, and compare in the Generate Forecast details view.'],
        ['Before hybrid', 'The Multi-CML limitations (R2024.09) state that direct and recursive could not be mixed in a single run, and that one model for all forecast steps is harder to fine-tune. The hybrid strategy, which combines both by design, arrived in R2024.12.03.'],
      ])) +
    section('Rolling statistics vs recent lags', '', prose(`<p>The Guide warns that leaning on the most recent lags intensifies error propagation and recommends rolling means over chosen windows for stability. That is advice for noisy data, and worth testing rather than assuming: on this smooth panel the switch changes little — recursive <b>${pct(f.recursive)}</b> with rolling means vs <b>${pct(f.recursiveLagsOnly)}</b> with recent lags only; direct ${pct(f.direct)} vs ${pct(f.directLagsOnly)}. The panel's noise is mild, so one bad prediction barely moves the next input. Try the <em>Features</em> switch on the canvas.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Direct is always better.', `Usually near term, but it needs long history and many models. Here hybrid (${pct(f.hybrid)}) is on a par with direct (${pct(f.direct)}) using ${f.models.hybrid} of ${f.models.direct} models.`],
        ['Recursive is wrong from step 1.', 'At step 1 every strategy uses the same one-step model — the gap only opens once predictions are fed back.'],
        ['You can switch strategy and keep the parameters.', 'The Guide notes switching between direct and recursive needs manual re-tuning of CML parameters.'],
        ['A long direct horizon is just more of the same.', 'The Guide\'s own example shows a direct forecast dipping implausibly after week 52 while the hybrid stays stable — far-out direct models have little recent information to work with.'],
        ['One overall WMAPE settles it.', 'Strategy effects are horizon-dependent: compare error by step, at the lags your decisions use.'],
      ])) +
    section('Interview angle', '', prose('<p>Frame it as a three-way trade: <b>accuracy per step</b>, <b>runtime / memory</b> (models trained), and <b>stability over long horizons</b>. Name the leakage rule (step-h models only see lags ≥ h), name propagation and how you would measure it (teacher-forced comparison), and mention hybrid as the pragmatic default for long horizons.</p>'))
  );
}
