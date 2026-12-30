// dp/ml-basics.js — ML for Forecasting (ML Forecasting).
// Canvas: gradient-boosted trees (sim/dp/ml/gbm.js fitGBM) learn one-month-
// ahead demand for the 30-series store panel from Y1–Y3 and are tested on Y4.
// Growing the model — deeper trees, more boosting rounds — keeps lowering the
// training error while the test error bottoms out and turns back up. The
// Bayesian worked example (bayesLevel) is a small pure function, exported and
// tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { prepare, pooledMatrix } from '../../sim/dp/ml/strategy.js';
import { DEFAULT_SPEC } from '../../sim/dp/ml/features.js';
import { fitGBM } from '../../sim/dp/ml/gbm.js';
import { predictTree } from '../../sim/dp/ml/tree.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, later } from './shared.js';

export const SPLIT = 36, ROUNDS = 150, DEPTHS = [1, 2, 3, 4, 5, 6];
export const REG = { off: { minLeaf: 1, lambda: 0 }, on: { minLeaf: 20, lambda: 5 } };
const SERIES = ['KIDS-BIKE@N1', 'ROAD-BIKE@S1', 'HELMET@N2', 'E-BIKE@N1'].map(v => ({ value: v, label: v }));

let DATA = null;
/** Pooled one-month-ahead rows for the panel, split into train (Y1–Y3) and test (Y4). */
export function panelData() {
  if (DATA) return DATA;
  const P = prepare(PANEL.series), scale = Object.fromEntries(P.map(p => [p.id, p.scale]));
  const m = pooledMatrix(P, 1, DEFAULT_SPEC, ['CHRISTMAS', 'EASTER'], []);
  const rows = m.X.map((x, i) => ({ x, y: m.y[i], id: m.meta[i].id, t: m.meta[i].t, s: scale[m.meta[i].id] }));
  DATA = { names: m.names, train: rows.filter(r => r.t < SPLIT), test: rows.filter(r => r.t >= SPLIT) };
  return DATA;
}

/** Fit one model and record train/test WMAPE (in units) after every boosting round. */
export function complexityRun(depth, reg = 'off', rounds = ROUNDS) {
  const d = panelData();
  const model = fitGBM(d.train.map(r => r.x), d.train.map(r => r.y), d.names, { objective: 'regression', rounds, learningRate: 0.3, maxDepth: depth, ...REG[reg] });
  const curve = rows => {
    const F = rows.map(() => model.init), out = [];
    for (const t of model.trees) {
      rows.forEach((r, i) => { F[i] += model.learningRate * predictTree(t, r.x); });
      out.push(wmape(rows.map(r => r.y * r.s), F.map((f, i) => f * rows[i].s)));
    }
    return out;
  };
  const train = curve(d.train), test = curve(d.test);
  const best = test.indexOf(Math.min(...test));
  return { depth, reg, model, train, test, bestRound: best + 1, bestTest: test[best] };
}

/** All depths for one regularisation setting. */
export const complexityLab = (reg = 'off') => Object.fromEntries(DEPTHS.map(dp => [dp, complexityRun(dp, reg)]));

/** One-step-ahead predictions for one series using the first `r` trees. */
export function seriesFit(run, id, r) {
  const d = panelData(), m = run.model;
  return [...d.train, ...d.test].filter(x => x.id === id).map(x => {
    let f = m.init;
    for (let k = 0; k < Math.min(r, m.trees.length); k++) f += m.learningRate * predictTree(m.trees[k], x.x);
    return { t: x.t, value: f * x.s };
  });
}

/**
 * Bayesian update of a level with a normal prior and normal noise (known sd):
 * posterior precision = prior precision + n / σ², posterior mean = precision-weighted average.
 * Returns the posterior after each observation.
 */
export function bayesLevel(prior, obsSd, ys) {
  let m = prior.mean, v = prior.sd ** 2;
  return ys.map(y => {
    const vNew = 1 / (1 / v + 1 / obsSd ** 2);
    m = vNew * (m / v + y / obsSd ** 2); v = vNew;
    return { mean: m, sd: Math.sqrt(v), weightOnData: 1 - vNew / (vNew + obsSd ** 2) };
  });
}
export const BAYES_EXAMPLE = { prior: { mean: 40, sd: 15 }, obsSd: 12, ys: [62, 55, 58] };

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(off = complexityLab('off'), on = complexityLab('on')) {
  const fin = (lab, k) => DEPTHS.map(dp => lab[dp][k].at(-1));
  const testOff = fin(off, 'test'), trainOff = fin(off, 'train');
  const bestDepth = DEPTHS[testOff.indexOf(Math.min(...testOff))];
  const b = bayesLevel(BAYES_EXAMPLE.prior, BAYES_EXAMPLE.obsSd, BAYES_EXAMPLE.ys);
  const d = panelData();
  return {
    trainRows: d.train.length, testRows: d.test.length, features: d.names.length,
    trainOff, testOff, bestDepth, bestTestOff: Math.min(...testOff),
    deep: { train: off[6].train.at(-1), test: off[6].test.at(-1), bestRound: off[6].bestRound, bestTest: off[6].bestTest },
    shallow: { train: off[1].train.at(-1), test: off[1].test.at(-1) },
    deepOn: { train: on[6].train.at(-1), test: on[6].test.at(-1) },
    bayes: b.map(x => ({ mean: x.mean, sd: x.sd })),
  };
}

export const IQ = [
  { q: 'How does a machine-learning forecast differ from a classical statistical model like exponential smoothing?',
    a: 'A classical model fixes the structure in advance — level, trend, season — and estimates a handful of parameters per series from that series\' own history. An ML model is told what the inputs are (lags, rolling means, calendar, drivers, attributes) and <em>learns</em> the structure and interactions from data, usually <strong>across many series at once</strong>, so a short or noisy series borrows strength from similar ones and driver effects such as promotions or price are learned directly. The price: it needs more data and careful validation, it is less transparent (hence importance and SHAP), and it can overfit if complexity is not controlled. Classical models remain strong baselines and win on short, simple series.',
    tip: 'Say "global model across series" and "learns interactions with drivers" — those are the two reasons ML wins in demand planning.' },
  { q: 'What is overfitting and how do you detect and prevent it in a forecasting model?',
    a: 'Overfitting is when a model learns the noise of its training data rather than the signal: training error keeps falling while error on unseen data rises. Detect it by keeping a true holdout — for time series, the most recent periods, never a random shuffle — and comparing in-sample and out-of-sample error (or rolling-origin backtests). Prevent it by limiting complexity (tree depth or number of leaves, minimum samples per leaf, regularisation), stopping boosting early when validation error stops improving, using fewer, better features, and pooling more data. In o9\'s CML the corresponding knobs are the number of leaves, minimum leaf data and number of estimators.',
    tip: 'Mention that time-series validation must respect time order — random cross-validation leaks the future.' },
  { q: 'What is the Bayesian approach and why is it attractive for demand forecasting?',
    a: 'Start from a <strong>prior</strong> belief about a quantity (e.g. a new product\'s level from analogue products), and update it with the <strong>likelihood</strong> of the data observed: posterior ∝ likelihood × prior (Bayes\' theorem, with the evidence term normalising). The posterior is a full distribution, not a point. Attractive because it encodes business knowledge where data is thin (launches), shrinks noisy estimates toward sensible values — which reduces overfitting — and quantifies uncertainty directly, which feeds safety stock and scenario ranges. As data accumulates the data dominates the prior.',
    tip: 'Give the launch example: prior from analogues, then each month of actuals moves the estimate and narrows the uncertainty.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'ML for Forecasting',
    subtitle: 'Machine learning learns the forecast\'s structure from data — lags, calendar, drivers, many series at once — instead of assuming it. The same flexibility lets it memorise noise, so every ML forecast lives or dies by honest testing on data it has not seen.',
    tabs: [
      { id: 'live', label: '📈 Grow the model, watch it overfit' },
      { id: 'ml', label: '🤖 ML vs classical, train vs test', content: '<div id="mb-ml">' + prose('<p>Training gradient-boosted trees…</p>') + '</div>' },
      { id: 'bayes', label: '🎲 Probabilistic & Bayesian', content: bayesTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'mb', height: 520,
    caption: `Gradient-boosted trees learn next month's demand for all 30 store series from lags, rolling means, calendar and drivers. Training data: <b>Y1–Y3</b>; test data: <b>Y4</b>, which the model never sees. <b>Top left:</b> error (WMAPE) after each boosting round for the tree depth you choose — <span style="color:#38BDF8">training</span> vs <span style="color:#F87171">test</span>. <b>Top right:</b> the same two errors across tree depths at the number of rounds you choose. <b>Bottom:</b> one series with the model's one-month-ahead predictions.`,
    controls: slider('mb-depth', 'Tree depth', 1, 6, 1, 4) + slider('mb-rounds', 'Boosting rounds', 1, ROUNDS, 1, ROUNDS),
    controls2: select('mb-reg', 'Regularisation', [{ value: 'off', label: 'Off (min leaf 1, λ = 0)' }, { value: 'on', label: 'On (min leaf 20, λ = 5)' }], 'off') + select('mb-series', 'Series', SERIES, SERIES[0].value),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Every boosting round adds a small tree that corrects the current errors <em>on the training data</em>, so the blue line only goes down. The red line is the honest one: it falls while the model is learning real structure (seasonality, promotions), then flattens and creeps back up as the trees start fitting noise. The ring marks the round with the lowest test error — where early stopping would halt. Deeper trees memorise faster; switching <b>regularisation</b> on (bigger leaves, a penalty on leaf values) slows that down.</p>
    <p>In the bottom chart, watch the training months (left of the line) get hugged ever more tightly at high depth and many rounds, while the test months do not improve. Interview angle: in-sample fit is not accuracy; time-ordered holdouts are.</p>`);

  const canvas = tab.querySelector('#mb-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let depth = 4, rounds = ROUNDS, reg = 'off', key = SERIES[0].value, lab = null, alive = true, req = 0, hover = null, geo = null;

  function draw() {
    clear(ctx);
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text;
    ctx.fillText(`Error by boosting round — depth ${depth}`, 56, 16);
    ctx.fillText(`Error by tree depth — after ${rounds} rounds`, 500, 16);
    drawLegend(ctx, 260, 16, [{ label: 'Training (Y1–Y3)', color: C.blue }, { label: 'Test (Y4)', color: C.red }]);
    if (!lab) { ctx.font = '12px system-ui'; ctx.fillText('training 6 models (depth 1–6, 150 rounds each)…', 260, 160); return; }
    const run = lab[depth];
    const all = [...run.train, ...run.test];
    drawLineChart(ctx, { x: 56, y: 32, w: 380, h: 190 }, {
      labels: run.train.map((_, i) => String(i + 1)), labelEvery: 25, yMin: 0, yMax: Math.max(...all) * 1.05, yFmt: v => pct(v, 0),
      series: [{ values: run.train, color: C.blue, width: 2 }, { values: run.test, color: C.red, width: 2 }],
      markers: [{ t: run.bestRound - 1, v: run.bestTest, color: C.amber, shape: 'ring', label: `best test: round ${run.bestRound}` }],
      vlines: [{ t: rounds - 1, color: DPV.muted }],
    });
    const tr = DEPTHS.map(dp => lab[dp].train[rounds - 1]), te = DEPTHS.map(dp => lab[dp].test[rounds - 1]);
    const bestD = te.indexOf(Math.min(...te));
    drawLineChart(ctx, { x: 500, y: 32, w: 300, h: 190 }, {
      labels: DEPTHS.map(String), yMin: 0, yMax: Math.max(...all, ...tr, ...te) * 1.05, yFmt: v => pct(v, 0),
      series: [{ values: tr, color: C.blue, width: 2, dots: true }, { values: te, color: C.red, width: 2, dots: true }],
      markers: [{ t: bestD, v: te[bestD], color: C.amber, shape: 'ring', label: 'lowest test' }, { t: depth - 1, v: te[depth - 1], color: DPV.text, shape: 'dot' }],
    });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('boosting rounds →', 246, 250); ctx.fillText('tree depth (complexity) →', 650, 250);
    // series view
    const s = PANEL.series.find(x => x.id === key), fit = seriesFit(run, key, rounds);
    const pred = Array(48).fill(null); fit.forEach(p => { pred[p.t] = p.value; });
    drawLegend(ctx, 56, 282, [{ label: `${key} actual`, color: DPV.actual }, { label: 'One-month-ahead prediction', color: C.teal }]);
    geo = drawLineChart(ctx, { x: 56, y: 298, w: 744, h: 190 }, {
      labels: PANEL.labels.slice(0, 48), series: [{ values: s.history, color: DPV.actual, width: 1.5 }, { values: pred, color: C.teal, width: 2 }],
      windows: [{ from: 0, to: SPLIT - 1, color: C.blue, alpha: 0.05, label: 'training data — the model sees these' }, { from: SPLIT, to: 47, color: C.red, alpha: 0.08, label: 'test data — never seen' }],
      cursor: hover,
    });
  }

  function ledger() {
    if (!lab) { $('#mb-ledger').innerHTML = ''; return; }
    const run = lab[depth], tr = run.train[rounds - 1], te = run.test[rounds - 1];
    const te1 = DEPTHS.map(dp => lab[dp].test[rounds - 1]);
    $('#mb-ledger').innerHTML = cards([
      { color: C.blue, title: 'Training error', body: `<b>${pct(tr)}</b> WMAPE at depth ${depth}, ${rounds} rounds — the model has seen these months.` },
      { color: C.red, title: 'Test error', body: `<b>${pct(te)}</b> on Y4. Gap to training: <b>${fmt((te - tr) * 100, 1)}</b> points — ${te - tr > 0.08 ? 'a sign of memorising noise' : 'the model still generalises'}.` },
      { color: C.amber, title: 'Early stopping', body: `Lowest test error at depth ${depth}: <b>${pct(run.bestTest)}</b> after <b>${run.bestRound}</b> rounds. Best depth at ${rounds} rounds: <b>${DEPTHS[te1.indexOf(Math.min(...te1))]}</b>.` },
    ]);
  }

  function status() {
    const st = $('#mb-status');
    if (!lab) { st.textContent = 'training…'; return; }
    if (hover == null) { st.textContent = `Regularisation ${reg} · hover the series chart for values`; return; }
    const s = PANEL.series.find(x => x.id === key), p = seriesFit(lab[depth], key, rounds).find(x => x.t === hover);
    st.textContent = `${PANEL.labels[hover]} · actual ${fmt(s.history[hover])}${p ? ` · prediction ${fmt(p.value, 1)}` : ' · (not enough history for the lags yet)'} · ${hover < SPLIT ? 'training month' : 'test month'}`;
  }

  function load() {
    const my = ++req;
    lab = null; draw(); ledger(); status();
    later(`g6-mb|${reg}`, () => complexityLab(reg)).then(r => { if (!alive || my !== req) return; lab = r; draw(); ledger(); status(); });
  }

  $('#mb-depth').addEventListener('input', e => { depth = +e.target.value; $('#mb-depth-val').textContent = depth; draw(); ledger(); status(); });
  $('#mb-rounds').addEventListener('input', e => { rounds = +e.target.value; $('#mb-rounds-val').textContent = rounds; draw(); ledger(); status(); });
  $('#mb-reg').addEventListener('change', e => { reg = e.target.value; load(); });
  $('#mb-series').addEventListener('change', e => { key = e.target.value; draw(); status(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y > 290 ? geo.tAt(p.x) : null; draw(); status(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); status(); });
  load();

  Promise.all([later('g6-mb|off', () => complexityLab('off')), later('g6-mb|on', () => complexityLab('on'))]).then(([a, b]) => {
    if (alive) container.querySelector('#mb-ml').innerHTML = mlTab(FACTS(a, b));
  });
  return () => { alive = false; };
}

function mlTab(f) {
  return scroll(
    section('Supervised and unsupervised learning', 'Machine learning lets a system improve from data instead of being programmed rule by rule: traditional programming turns data + rules into answers; ML turns data + answers into the rules.',
      table(['', 'Supervised', 'Unsupervised'], [
        ['Training data', 'Labelled — every row has the answer (next month\'s demand)', 'Unlabelled — only inputs'],
        ['Workflow', 'Split into training and test sets → train → evaluate on test → deploy on new data', 'Train on the data → find structure (clusters) → evaluate usefulness → apply'],
        ['Demand-planning use', 'Forecasting demand from lags and drivers (this page; o9\'s CML)', 'Grouping series with similar shape — e.g. to choose slices or segments'],
      ])) +
    section('Classical models vs machine learning', '',
      table(['', 'Classical (smoothing, ARIMA)', 'Machine learning (boosted trees, networks)'], [
        ['Structure', 'Assumed (level, trend, season)', 'Learned from features'],
        ['Data scope', 'One series at a time', 'Many series pooled in one model'],
        ['Drivers', 'Few, linear (regression terms)', 'Many, with interactions and non-linear effects'],
        ['Data needed', 'Little; works on short series', 'More; benefits from many related series'],
        ['Transparency', 'High — parameters have meaning', 'Lower — needs importance / SHAP'],
        ['Main risk', 'Wrong structure (misses drivers)', 'Overfitting, leakage'],
      ])) +
    section('Training, testing and overfitting — measured', `Pooled one-month-ahead rows: ${f.trainRows} training rows (Y1–Y3), ${f.testRows} test rows (Y4), ${f.features} features. Regression objective, learning rate 0.3, ${ROUNDS} rounds.`,
      table(['Tree depth', ...DEPTHS.map(String)], [
        ['Training WMAPE', ...f.trainOff.map(v => pct(v))],
        ['Test WMAPE', ...f.testOff.map(v => pct(v))],
      ]) + cards([
        { color: C.blue, title: 'Training error only falls', body: `From <b>${pct(f.shallow.train)}</b> at depth 1 to <b>${pct(f.deep.train)}</b> at depth 6 — almost a perfect memory of the past.` },
        { color: C.red, title: 'Test error turns back up', body: `Lowest at depth <b>${f.bestDepth}</b> (${pct(f.bestTestOff)}), back up to <b>${pct(f.deep.test)}</b> at depth 6.` },
        { color: C.amber, title: 'Early stopping', body: `At depth 6 the test error is lowest after only <b>${f.deep.bestRound}</b> rounds (${pct(f.deep.bestTest)}); the other ${ROUNDS - f.deep.bestRound} rounds fit noise.` },
        { color: C.green, title: 'Regularisation', body: `Bigger leaves and a leaf penalty at depth 6: training ${pct(f.deepOn.train)} (no longer near zero), test <b>${pct(f.deepOn.test)}</b> vs ${pct(f.deep.test)} without.` },
      ])) +
    section('A true test set for time series', '', prose('<p>Shuffling rows into random train and test sets is standard elsewhere in ML but <b>leaks the future</b> in forecasting: the model trains on July to predict June. A true test set is the most recent block of time, kept out of training entirely; with several forecast origins (rolling-origin backtesting) you also see how stable the error is. Feature construction must obey the same rule — a lag or rolling mean may only use months before the forecast origin.</p>')) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Lower training error means a better model.', `Depth 6 has the lowest training error (${pct(f.deep.train)}) and one of the worst test errors.`],
        ['More boosting rounds always help.', 'Each round reduces training error; test error stops improving — hence early stopping on a validation window.'],
        ['ML replaces statistical models.', 'In o9, ML and statistical forecasts compete or combine in best-fit / ensemble; simple models remain strong on short, stable series.'],
        ['Random cross-validation is fine for demand.', 'It leaks future information; use time-ordered holdouts.'],
      ])) +
    section('In o9', '', prose('<p>The tree-complexity knobs on this canvas have direct counterparts in CML\'s setup (paraphrasing the Guide): the <b>number of leaves</b> controls tree complexity — too many overfits, too few underfits; <b>minimum leaf data</b> sets the smallest number of samples a leaf may hold, raised to generalise better; and the <b>number of estimators</b> sets how many boosted trees are fitted. These are data-science settings, tuned in a test environment, not planner levers. See <a href="#dp-cml-drivers">Drivers & Feature Engineering</a> for what the trees learn from.</p>'))
  );
}

function bayesTab() {
  const ex = BAYES_EXAMPLE, b = bayesLevel(ex.prior, ex.obsSd, ex.ys);
  return scroll(
    section('Probabilistic modelling', 'A point forecast says "120"; a probabilistic forecast says "120, and 90% of the time between 95 and 150".',
      cards([
        { color: C.teal, title: 'Why it matters', body: 'Inventory, capacity and service decisions depend on the spread, not just the middle. A distribution feeds safety stock and scenario ranges directly.' },
        { color: C.violet, title: 'How models give it', body: 'From a likelihood (Poisson, Tweedie, normal errors), from quantile objectives, or from the empirical spread of backtest errors.' },
        { color: C.amber, title: 'Link to objectives', body: 'The training objective encodes a distributional assumption — see Objective Functions (Tweedie).' },
      ])) +
    section('Bayes\' theorem', 'P(A | B) = P(B | A) · P(A) / P(B)',
      table(['Term', 'Name', 'In forecasting'], [
        ['P(A)', 'Prior', 'What we believe before the data — e.g. a launch\'s level from analogue products'],
        ['P(B | A)', 'Likelihood', 'How probable the observed sales are if the level were A'],
        ['P(B)', 'Evidence (marginal)', 'Normalising constant — the probability of the data over all possible A'],
        ['P(A | B)', 'Posterior', 'Updated belief after seeing the data, with its uncertainty'],
      ])) +
    section('Worked example — a new KIDS-BIKE variant', `Prior from analogues: level ${ex.prior.mean} ± ${ex.prior.sd} units a month (sd). Monthly sales scatter around the true level with sd ${ex.obsSd}. Actuals arrive: ${ex.ys.join(', ')}.`,
      table(['After', 'Posterior mean', 'Posterior sd', 'Reading'], [
        ['Prior only', String(ex.prior.mean), String(ex.prior.sd), 'Analogue judgment'],
        ...b.map((x, i) => [`Month ${i + 1} (actual ${ex.ys[i]})`, fmt(x.mean, 1), fmt(x.sd, 1), i === 0 ? 'Data and prior roughly share the weight' : 'Data dominates; uncertainty keeps shrinking']),
      ]) + prose(`<p>Arithmetic for month 1: prior precision 1/15² = 0.00444, data precision 1/12² = 0.00694; posterior variance = 1/(0.00444 + 0.00694) = 87.8 (sd ${fmt(b[0].sd, 1)}); posterior mean = 87.8 × (40 × 0.00444 + 62 × 0.00694) = <b>${fmt(b[0].mean, 1)}</b>. The estimate moves toward the data but not all the way — that shrinkage is what protects against over-reacting to one month.</p>`)) +
    section('Pros of the Bayesian approach', '',
      table(['Benefit', 'Why'], [
        ['Imposes prior beliefs', 'Business knowledge (analogues, market sizing) enters formally where data is thin.'],
        ['Reduces overfitting', 'The prior shrinks estimates toward plausible values instead of chasing noise.'],
        ['Quantifies uncertainty', 'The posterior is a distribution — ranges come for free.'],
      ]) + prose('<p>Implementing it follows four steps: choose a prior, define the likelihood of the data, combine them into the posterior (analytically, as above, or by sampling for complex models), and use the posterior — its mean as the forecast, its spread as the range. The course covers the Bayesian approach as a concept; the o9 ML engine described in the Product Guide is gradient-boosted trees, not a Bayesian model.</p>'))
  );
}
