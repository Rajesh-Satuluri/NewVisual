// forecast-lab.js — Forecast Lab (Phase 6 playground page).
//
// Pick any forecast-level series the engine plans and any statistical model
// the engine has, then watch one model live: history (raw and cleansed), the
// one-step-ahead fit on the training months, the forecast over a 6-month
// holdout against what actually sold, and the forward forecast after a refit
// on all history. Every number comes from the DP engine:
//   models      sim/dp/models.js     fitModel, MODELS, eligible
//   tuning      sim/dp/backtest.js   optimize (in-sample grid), holdout,
//                                    bestFit (rolling-origin ranking)
//   metrics     sim/dp/accuracy.js   scorecard (WMAPE, MAPE, MAD, bias, TS)
//   cleansing   the engine run's own cleansed history (sim/dp-engine.js)
// Linked views: click a ranking bar → that model; click the parameter
// surface → those parameters; hover the main chart → month read-out.
import { clear, drawLineChart, drawBars, drawHeatGrid, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fitModel, MODELS, eligible } from '../../sim/dp/models.js';
import { optimize, holdout, bestFit, GRIDS } from '../../sim/dp/backtest.js';
import { scorecard } from '../../sim/dp/accuracy.js';
import { LABELS } from '../../sim/dp/series.js';
import { getRun, C } from './shared.js';

// ── Model catalogue (only models the engine really has) ─────────────────────
export const MODEL_ORDER = ['naive', 'seasonalNaive', 'movingAverage', 'ses', 'holt', 'holtWinters', 'holtWintersMult', 'arima', 'croston', 'causal'];
export const SHORT = {
  naive: 'Naïve', seasonalNaive: 'Seas. naïve', movingAverage: 'Mov. avg', ses: 'SES', holt: 'Holt',
  holtWinters: 'HW add', holtWintersMult: 'HW mult', arima: 'ARIMA', croston: 'Croston', causal: 'Causal',
};
// Which module teaches each model (links on the page).
export const TEACH = {
  naive: 'dp-naive', seasonalNaive: 'dp-naive', movingAverage: 'dp-naive', ses: 'dp-ses', holt: 'dp-holt',
  holtWinters: 'dp-holt-winters', holtWintersMult: 'dp-holt-winters', arima: 'dp-arima', croston: 'dp-demand-types', causal: 'dp-causal',
};
// Tunable parameters each model exposes to the sliders.
export const KNOBS = {
  naive: [], seasonalNaive: [], causal: [],
  movingAverage: ['k'], ses: ['alpha'], croston: ['alpha'], arima: ['p'],
  holt: ['alpha', 'beta'], holtWinters: ['alpha', 'beta', 'gamma'], holtWintersMult: ['alpha', 'beta', 'gamma'],
};
const KNOB_KEYS = ['alpha', 'beta', 'gamma', 'k', 'p'];

// ── Pure helpers (exported for the test) ────────────────────────────────────
export const H = () => getRun().config.backtest.h;           // holdout = the engine's backtest horizon (6)
export const seriesKeys = (run = getRun()) => run.groups.map(g => g.key);
export const groupByKey = (key, run = getRun()) => run.groups.find(g => g.key === key);

/** The history fed to the model: the engine's cleansed series or the raw one, from the first sale for NPIs. */
export function historyFor(g, cleansed = true) {
  return (cleansed ? g.cleansed : g.history).slice(g.offset);
}

/** Training part of the holdout split. */
export const trainOf = (y, h = H()) => y.slice(0, y.length - h);

/** Models the engine can backtest on this history (rolling origin needs the earliest cut to be eligible). */
export function modelsFor(g, cleansed = true, run = getRun()) {
  const y = historyFor(g, cleansed);
  const { h, origins } = run.config.backtest;
  const earliest = y.slice(0, y.length - h - origins + 1);
  return MODEL_ORDER.filter(n => eligible(n, earliest, g.fixedFor[n] || {}));
}

/** Only the slider-relevant params. */
export const knobsOf = (name, params) => Object.fromEntries(KNOBS[name].map(k => [k, params[k]]));

/** In-sample tuned params on the training months — exactly backtest.optimize. */
export function tunedParams(g, name, cleansed = true) {
  const train = trainOf(historyFor(g, cleansed));
  const fixed = g.fixedFor[name] || {};
  const opt = GRIDS[name] ? optimize(name, train, fixed) : null;
  return knobsOf(name, opt ? opt.params : { ...MODELS[name].params, ...fixed });
}

/**
 * Evaluate one model with fixed params on one series: train fit, holdout
 * forecast scored against what actually sold, and a refit on all history for
 * the forward forecast. Returns null if the model cannot fit (too short).
 */
export function evaluate(g, name, knobs = {}, cleansed = true, run = getRun()) {
  const h = run.config.backtest.h;
  const y = historyFor(g, cleansed), raw = historyFor(g, false);
  const params = { ...(g.fixedFor[name] || {}), ...knobs };
  try {
    const ho = holdout(y, name, params, h, false);
    const trainFit = fitModel(name, trainOf(y, h), params, h);
    const full = fitModel(name, y, params, run.horizon);
    const actual = raw.slice(raw.length - h);
    return { name, y, raw, offset: g.offset, cut: g.offset + y.length - h, params: ho.params, trainFit, forecast: ho.forecast, actual, score: scorecard(actual, ho.forecast), full };
  } catch (e) {
    return null;
  }
}

/** Rolling-origin backtest ranking (the engine's bestFit settings) over a set of models. */
export function ranking(g, cleansed = true, names = modelsFor(g, cleansed), run = getRun()) {
  const { h, origins } = run.config.backtest;
  const bf = bestFit(historyFor(g, cleansed), names, { fixedFor: g.fixedFor, h, origins, horizon: run.horizon, metric: g.rule.metric });
  return bf.ranking.map(r => ({ name: r.name, eligible: r.eligible, score: r.score, wmape: r.wmape, inRule: g.rule.candidates.includes(r.name) }));
}

/** The page's "best fit" button: the engine's bestFit over the segment rule's candidates. */
export function pickBestFit(g, cleansed = true, run = getRun()) {
  if (!g.rule.candidates.length) return null;
  const { h, origins } = run.config.backtest;
  const bf = bestFit(historyFor(g, cleansed), g.rule.candidates, { fixedFor: g.fixedFor, h, origins, horizon: run.horizon, metric: g.rule.metric });
  return bf.winner ? { name: bf.winner.name, score: bf.winner.score } : null;
}

const grid = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v * 100) / 100); return o; };
export const SURF_ALPHA = grid(0.1, 0.9, 0.1);
export const SURF_LINE = grid(0.05, 0.95, 0.05);
export const SURF_BETA = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5];
export const SURF_GAMMA = grid(0.1, 0.9, 0.1);

/**
 * Parameter surface: holdout WMAPE over a grid of parameter values with the
 * other knobs held at `knobs`. SES / Croston → a curve over α; Holt → α × β;
 * Holt–Winters → α × γ at the current β. null for models without smoothing.
 */
export function surface(g, name, knobs, cleansed = true) {
  const score = k => { const e = evaluate(g, name, { ...knobs, ...k }, cleansed); return e ? e.score.wmape : NaN; };
  if (name === 'ses' || name === 'croston') {
    const values = SURF_LINE.map(a => score({ alpha: a }));
    return { kind: 'line', xs: SURF_LINE, values, xKey: 'alpha' };
  }
  const rowsKey = name === 'holt' ? 'beta' : (name === 'holtWinters' || name === 'holtWintersMult') ? 'gamma' : null;
  if (!rowsKey) return null;
  const rows = rowsKey === 'beta' ? SURF_BETA : SURF_GAMMA;
  const values = rows.map(r => SURF_ALPHA.map(a => score({ alpha: a, [rowsKey]: r })));
  return { kind: 'grid', cols: SURF_ALPHA, rows, rowsKey, values };
}

/** Lowest cell / point of a surface. */
export function surfaceMin(s) {
  if (!s) return null;
  if (s.kind === 'line') { let i = 0; s.values.forEach((v, j) => { if (v < s.values[i]) i = j; }); return { alpha: s.xs[i], wmape: s.values[i] }; }
  let best = null;
  s.values.forEach((row, r) => row.forEach((v, c) => { if (Number.isFinite(v) && (!best || v < best.wmape)) best = { alpha: s.cols[c], [s.rowsKey]: s.rows[r], wmape: v }; }));
  return best;
}

/** What the main chart shows at absolute month t (hover read-out). */
export function readout(ev, t, cleansed = true, g = null) {
  if (!ev) return null;
  const n = ev.offset + ev.y.length;
  const label = LABELS[t];
  const actual = t >= ev.offset && t < n ? ev.raw[t - ev.offset] : null;
  const fed = t >= ev.offset && t < n ? ev.y[t - ev.offset] : null;
  let value = null, kind = '';
  if (t >= ev.offset && t < ev.cut) { value = ev.trainFit.fitted[t - ev.offset]; kind = 'in-sample fit'; }
  else if (t >= ev.cut && t < n) { value = ev.forecast[t - ev.cut]; kind = 'holdout forecast'; }
  else if (t >= n) { value = ev.full.forecast[t - n]; kind = 'forecast'; }
  const error = actual != null && value != null ? value - actual : null;
  const changed = g ? g.changes.find(c => c.t === t) : null;
  return { t, label, actual, fed, cleansedTo: changed ? changed.to : null, value, kind, error, cleansed };
}

// ── Guided experiments (each claim is checked in page-forecast-lab.test.mjs) ─
export const MOMENTS = [
  { id: 'cleanse', label: 'Cleansing a keying error', series: 'HELMET@DC-SOUTH', model: 'ses', cleansed: true,
    why: f => `HELMET has one keyed-in ×3 spike in ${f.outlierLabel}. The engine’s rolling detector replaced it (${f.outlierFrom} → ${f.outlierTo}). With cleansing on, SES scores <b>${pct(f.helmetSesClean)}</b> holdout WMAPE; press “Cleansing: ON” to feed the raw spike instead and it rises to <b>${pct(f.helmetSesRaw)}</b> — the spike sits ${f.outlierLead} months before the holdout starts, yet it still drags the level and the tuned α.` },
  { id: 'trend-spike', label: 'A spike fools a trend model more', series: 'HELMET@DC-SOUTH', model: 'holt', cleansed: false,
    why: f => `Same series, Holt, raw history: the spike looks like a sudden trend, so the trend term over-reacts — holdout WMAPE <b>${pct(f.helmetHoltRaw)}</b> raw vs <b>${pct(f.helmetHoltClean)}</b> cleansed. Holt suffers more than SES (${pct(f.helmetSesRaw)} vs ${pct(f.helmetSesClean)}): cleansing matters most for the models that extrapolate.` },
  { id: 'season', label: 'Seasonality needs a seasonal model', series: 'CITY-BIKE@DC-SOUTH', model: 'holtWintersMult', cleansed: true,
    why: f => `CITY-BIKE peaks every summer. Multiplicative Holt–Winters scores <b>${pct(f.citySouthHw)}</b> on the holdout; seasonal naïve <b>${pct(f.citySouthSn)}</b>; plain naïve <b>${pct(f.citySouthNaive)}</b> (it carries December’s level into summer). Best-fit picks <b>${f.citySouthWinner}</b> here too.` },
  { id: 'trend', label: 'SES lags a trend (bias)', series: 'E-BIKE@DC-NORTH', model: 'ses', cleansed: true,
    why: f => `E-BIKE grows every month. SES forecasts a flat line at its last level, so it under-forecasts: bias <b>${pct(f.ebikeSesBias)}</b>, tracking signal <b>${fmt(f.ebikeSesTs, 1)}</b> (|TS| > 4 is the usual alarm). The engine’s pick, ARIMA, has bias ${pct(f.ebikeArimaBias)} and TS ${fmt(f.ebikeArimaTs, 1)}.` },
  { id: 'intermittent', label: 'Intermittent: why not WMAPE', series: 'SPARE-WHEEL@DC-NORTH', model: 'ses', cleansed: true,
    why: f => `SPARE-WHEEL sells in lumps. In this holdout ${f.spareZeros} of ${f.h} months are zero, so MAPE skips them and WMAPE is <b>${pct(f.spareWmape)}</b> — a flat rate always “misses” every month. The engine therefore ranks intermittent series on <b>cumulative</b> error (total forecast vs total actual), the score the ranking bars show here.` },
  { id: 'one-window', label: 'One holdout window is noisy', series: 'HELMET@DC-SOUTH', model: 'naive', cleansed: true,
    why: f => `On this single ${f.h}-month holdout, naïve scores <b>${pct(f.helmetNaiveHoldout)}</b> — better than every other rule candidate. But in the rolling-origin backtest (${f.origins} cuts × ${f.h} months) it ranks <b>#${f.helmetNaiveRank}</b> of ${f.helmetRuleCount}, and the engine picks <b>${f.helmetWinner}</b>. One window can flatter a model by luck; that is why best fit uses several origins.` },
  { id: 'outside-rule', label: 'A model outside the rule scores best', series: 'HELMET@DC-SOUTH', model: 'seasonalNaive', cleansed: true,
    why: f => `Counter-intuitive: across all eligible models, <b>${f.helmetTopAll}</b> tops the HELMET@DC-SOUTH backtest (${pct(f.helmetTopAllScore)}) although HELMET has no seasonality and the segment rule does not offer it. With ${f.origins * f.h} scored months a model can win by chance; the rule keeps implausible models out so the pick stays stable and explainable (the engine’s pick: ${f.helmetWinner}, ${pct(f.helmetWinnerScore)}).` },
];

/** Every engine number the page's text quotes. */
export function FACTS(run = getRun()) {
  const G = k => groupByKey(k, run);
  const score = (k, m, cl) => { const g = G(k); return evaluate(g, m, tunedParams(g, m, cl), cl, run).score; };
  const hs = G('HELMET@DC-SOUTH');
  const out = hs.changes[0];
  const rankRule = ranking(hs, true, hs.rule.candidates, run).filter(r => r.eligible && Number.isFinite(r.score));
  const rankAll = ranking(hs, true, modelsFor(hs, true, run), run).filter(r => r.eligible && Number.isFinite(r.score));
  const ruleHoldout = hs.rule.candidates.map(m => ({ m, w: score('HELMET@DC-SOUTH', m, true).wmape }));
  const spare = evaluate(G('SPARE-WHEEL@DC-NORTH'), 'ses', tunedParams(G('SPARE-WHEEL@DC-NORTH'), 'ses', true), true, run);
  const eb = m => score('E-BIKE@DC-NORTH', m, true);
  const cs = m => score('CITY-BIKE@DC-SOUTH', m, true).wmape;
  return {
    h: run.config.backtest.h, origins: run.config.backtest.origins,
    outlierLabel: LABELS[out.t], outlierT: out.t, outlierLead: hs.offset + historyFor(hs).length - run.config.backtest.h - out.t, outlierFrom: out.from, outlierTo: out.to,
    helmetSesClean: score('HELMET@DC-SOUTH', 'ses', true).wmape, helmetSesRaw: score('HELMET@DC-SOUTH', 'ses', false).wmape,
    helmetHoltClean: score('HELMET@DC-SOUTH', 'holt', true).wmape, helmetHoltRaw: score('HELMET@DC-SOUTH', 'holt', false).wmape,
    citySouthHw: cs('holtWintersMult'), citySouthSn: cs('seasonalNaive'), citySouthNaive: cs('naive'),
    citySouthWinner: SHORT[pickBestFit(G('CITY-BIKE@DC-SOUTH'), true, run).name],
    ebikeSesBias: eb('ses').bias, ebikeSesTs: eb('ses').trackingSignal, ebikeArimaBias: eb('arima').bias, ebikeArimaTs: eb('arima').trackingSignal,
    ebikeWinner: G('E-BIKE@DC-NORTH').winner.name,
    spareZeros: spare.actual.filter(v => v === 0).length, spareSkipped: spare.score.mapeSkipped, spareWmape: spare.score.wmape,
    spareMetric: G('SPARE-WHEEL@DC-NORTH').rule.metric,
    helmetNaiveHoldout: ruleHoldout.find(r => r.m === 'naive').w,
    helmetBestHoldoutModel: ruleHoldout.reduce((a, b) => (b.w < a.w ? b : a)).m,
    helmetNaiveRank: rankRule.findIndex(r => r.name === 'naive') + 1, helmetRuleCount: rankRule.length,
    helmetWinner: SHORT[hs.winner.name], helmetWinnerName: hs.winner.name, helmetWinnerScore: hs.winner.score,
    helmetTopAll: SHORT[rankAll[0].name], helmetTopAllName: rankAll[0].name, helmetTopAllScore: rankAll[0].score,
    helmetTopAllInRule: hs.rule.candidates.includes(rankAll[0].name),
  };
}

// ── Page ────────────────────────────────────────────────────────────────────
const KNOB_UI = {
  alpha: { label: 'α (level)', min: 0.05, max: 0.95, step: 0.05 },
  beta: { label: 'β (trend)', min: 0.05, max: 0.95, step: 0.05 },
  gamma: { label: 'γ (season)', min: 0.05, max: 0.95, step: 0.05 },
  k: { label: 'k (MA window)', min: 1, max: 12, step: 1 },
  p: { label: 'p (AR order)', min: 1, max: 3, step: 1 },
};
const fmtKnob = (k, v) => (v == null ? '—' : (k === 'k' || k === 'p') ? String(v) : Number(v).toFixed(2));
const knobText = (name, kn) => KNOBS[name].length ? KNOBS[name].map(k => `${k === 'alpha' ? 'α' : k === 'beta' ? 'β' : k === 'gamma' ? 'γ' : k} = ${fmtKnob(k, kn[k])}`).join(', ') : 'no tunable parameters';

export function mount(container) {
  const run = getRun();
  const keys = seriesKeys(run);
  const S = { key: 'HELMET@DC-SOUTH', model: 'ses', cleansed: true, knobs: null, custom: false, hover: null, note: '' };
  let alive = true, raf = null;
  const cache = new Map();
  const memo = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };

  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND · DEMAND PLANNING</div>
      <h1 class="module-title">Forecast Lab</h1>
      <p class="module-subtitle">Pick a series and a statistical model, turn its smoothing knobs, switch outlier cleansing on and off, and watch the error on months the model never saw. The engine’s own best-fit tournament ranks every model alongside — click a bar to try it.</p>
    </div>
    <div class="scroll-content">
      <style>
        .fl-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
        .fl-bar select{max-width:100%}
        .fl-bar .ctrl-label,.fl-knob .ctrl-label{margin-left:0}
        .fl-exp{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}
        .fl-why{background:var(--accent-lo);border-radius:10px;padding:8px 12px;font-size:13px;color:var(--text);margin-bottom:10px;min-height:18px;line-height:1.5}
        .fl-grid{display:grid;grid-template-columns:290px minmax(0,1fr);gap:14px;align-items:start}
        @media (max-width:980px){.fl-grid{grid-template-columns:minmax(0,1fr)}.fl-grid>.fl-panel{order:2}}
        .fl-panel{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:10px 12px;font-size:13px;color:var(--text2)}
        .fl-panel h4{margin:12px 0 6px;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--text3)}
        .fl-panel h4:first-child{margin-top:0}
        .fl-knob{display:grid;grid-template-columns:96px minmax(0,1fr) 40px;gap:6px;align-items:center;margin:4px 0}
        .fl-knob input{width:100%}
        .fl-knob.off{opacity:.35}
        .fl-knob b{color:var(--text);text-align:right;font-variant-numeric:tabular-nums}
        .fl-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-bottom:10px}
        @media (max-width:700px){.fl-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
        .fl-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:7px 9px;font-size:11px;color:var(--text3);min-width:0}
        .fl-kpi b{display:block;font-size:17px;color:var(--text);font-variant-numeric:tabular-nums}
        .fl-kpi span{display:block;font-size:11px;overflow-wrap:anywhere}
        .fl-up{color:var(--red)} .fl-down{color:var(--green)}
        .fl-read{font-size:12px;color:var(--text2);min-height:18px;margin:4px 2px 0;font-variant-numeric:tabular-nums}
        .fl-cap{font-size:12px;color:var(--text3);margin:0 2px 6px}
        .fl-cv{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
        .fl-cv .canvas-wrap{margin:0}
        .fl-on{border-color:var(--accent)!important;color:var(--accent-text)!important}
        .fl-panel a,.fl-why a,.fl-x a{color:var(--accent-text)}
      </style>

      <div class="fl-bar">
        <label class="ctrl-label">Series <select id="fl-series" class="ctrl-btn">${keys.map(k => `<option value="${k}" ${k === S.key ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        <label class="ctrl-label">Model <select id="fl-model" class="ctrl-btn"></select></label>
        <button class="ctrl-btn" id="fl-clean">Cleansing: ON</button>
        <button class="ctrl-btn" id="fl-best">🏆 Best fit for this series</button>
      </div>
      <div class="section-desc">Guided experiments — each sets series, model and cleansing, then explains what moved:</div>
      <div class="fl-exp" id="fl-exp">${MOMENTS.map((m, i) => `<button class="ctrl-btn" data-m="${i}">${m.label}</button>`).join('')}</div>
      <div class="fl-why" id="fl-why"></div>

      <div class="fl-grid">
        <div class="fl-panel">
          <h4>Model parameters</h4>
          ${KNOB_KEYS.map(k => `<div class="fl-knob" id="fl-k-${k}-row"><label class="ctrl-label" for="fl-k-${k}">${KNOB_UI[k].label}</label><input type="range" id="fl-k-${k}" min="${KNOB_UI[k].min}" max="${KNOB_UI[k].max}" step="${KNOB_UI[k].step}"><b id="fl-k-${k}-v">—</b></div>`).join('')}
          <div id="fl-tuned" style="margin:8px 0 6px;line-height:1.45"></div>
          <button class="ctrl-btn" id="fl-opt">🎯 Best α/β/γ (engine optimizer)</button>
          <h4>The series</h4>
          <div id="fl-info" style="line-height:1.5"></div>
          <h4>Learn each piece</h4>
          <div id="fl-links" style="line-height:1.7"></div>
        </div>
        <div>
          <div class="fl-kpis" id="fl-kpis"></div>
          <div class="fl-cv">
            <div class="canvas-wrap">
              <div class="fl-cap" id="fl-cap1"></div>
              <canvas id="fl-main" width="820" height="340" style="width:100%"></canvas>
              <div class="fl-read" id="fl-read">Hover the chart for a month-by-month read-out.</div>
            </div>
            <div class="canvas-wrap">
              <div class="fl-cap" id="fl-cap2"></div>
              <canvas id="fl-rank" width="820" height="230" style="width:100%"></canvas>
            </div>
            <div class="canvas-wrap">
              <div class="fl-cap" id="fl-cap3"></div>
              <canvas id="fl-surf" width="820" height="250" style="width:100%"></canvas>
            </div>
          </div>
        </div>
      </div>

      <div class="canvas-explainer fl-x" style="margin-top:16px">
        <h3>What you’re watching</h3>
        <p>The last ${H()} months of history are held back. The model is fitted on the months before them (the violet line is its <strong>one-step-ahead in-sample fit</strong>), then forecasts the held-back months blind; the red/green ticks are the errors against what really sold, and the cards score them with the engine’s <a href="#dp-accuracy">accuracy metrics</a>. After that the model is refitted on all history to produce the forward forecast — the same order a planning run follows.</p>
        <p><strong>Two different tunings.</strong> The knobs (α, β, γ, window, AR order) are tuned <em>in-sample</em>: the optimizer picks the grid value with the lowest one-step-ahead error on the training months. The <em>model</em> is chosen <em>out-of-sample</em>: the ranking bars come from a <a href="#dp-backtesting">rolling-origin backtest</a> (${getRun().config.backtest.origins} cut points, ${H()} months each), and <a href="#dp-best-fit">best fit</a> takes the lowest score among the segment rule’s candidates. The parameter surface shows why the two are kept apart: the holdout curve’s lowest point is often not the in-sample optimum, and tuning knobs to one test window would just memorise it.</p>
        <p><strong>Cleansing.</strong> The toggle feeds the model either the engine’s <a href="#dp-outliers">cleansed history</a> or the raw one. On HELMET a single keyed-in spike is enough to move the level, the tuned α and the error — most of all for trend models, which read a spike as a new slope.</p>
        <p><strong>Why it matters in an interview.</strong> “Which model is best?” has no global answer: it is per series, decided on data the model did not see, from candidates a rule made plausible — and only after the history has been cleaned. Being able to say which error metric you rank on (WMAPE, or cumulative error for lumpy demand) and what bias and tracking signal tell you that WMAPE does not, is the difference between running a tool and understanding it.</p>
      </div>
    </div>
  </div>`;

  const $ = s => container.querySelector(s);
  const g = () => groupByKey(S.key, run);
  const ctxM = $('#fl-main').getContext('2d'), ctxR = $('#fl-rank').getContext('2d'), ctxS = $('#fl-surf').getContext('2d');
  let geoM = null, geoR = null, geoS = null, rankRows = [], surf = null;

  const evalCur = () => memo(`ev|${S.key}|${S.model}|${S.cleansed}|${JSON.stringify(S.knobs)}`, () => evaluate(g(), S.model, S.knobs, S.cleansed, run));
  const rankCur = () => memo(`rk|${S.key}|${S.cleansed}`, () => ranking(g(), S.cleansed, modelsFor(g(), S.cleansed, run), run));
  const tunedCur = (cl = S.cleansed) => memo(`tp|${S.key}|${S.model}|${cl}`, () => tunedParams(g(), S.model, cl));

  function fillModels() {
    const names = modelsFor(g(), S.cleansed, run);
    if (!names.includes(S.model)) S.model = g().winner ? g().winner.name : names[0];
    $('#fl-model').innerHTML = names.map(n => `<option value="${n}" ${n === S.model ? 'selected' : ''}>${MODELS[n].label}${g().rule.candidates.includes(n) ? ' ★' : ''}</option>`).join('');
  }
  function setModel(name, { keepKnobs = false } = {}) {
    S.model = name;
    if (!keepKnobs) { S.knobs = tunedCur(); S.custom = false; }
    fillModels();
  }
  function setSeries(key) {
    S.key = key; $('#fl-series').value = key;
    fillModels();
  }

  function syncKnobs() {
    const live = KNOBS[S.model];
    const trainLen = trainOf(historyFor(g(), S.cleansed)).length;
    for (const k of KNOB_KEYS) {
      const row = $(`#fl-k-${k}-row`), inp = $(`#fl-k-${k}`);
      const on = live.includes(k);
      row.classList.toggle('off', !on); inp.disabled = !on;
      if (k === 'k') inp.max = String(Math.max(1, Math.min(12, trainLen - 1)));
      if (on) inp.value = S.knobs[k];
      $(`#fl-k-${k}-v`).textContent = on ? fmtKnob(k, S.knobs[k]) : '—';
    }
    const t = tunedCur();
    $('#fl-tuned').innerHTML = live.length
      ? `Optimizer (in-sample, training months): <b>${knobText(S.model, t)}</b>.<br>${S.custom ? `Yours: <b>${knobText(S.model, S.knobs)}</b>.` : 'Sliders are at the optimizer’s values.'}`
      : `${MODELS[S.model].label} has no smoothing parameters to tune${S.model === 'causal' ? ' — its coefficients are fitted by least squares' : ''}.`;
    $('#fl-opt').disabled = !live.length;
  }

  function info() {
    const G = g();
    const p = G.profile;
    const ch = G.changes.length
      ? G.changes.map(c => `${LABELS[c.t]}: ${c.from} → ${c.to}`).join('; ')
      : 'none (nothing flagged' + (G.rule.metric === 'cumulative' ? ' — cleansing is skipped for intermittent demand' : '') + ')';
    $('#fl-info').innerHTML = `Segment <b>${G.segment}</b> · demand class ${p.demandClass}.<br>Rule: ${G.rule.rule}.<br>Ranked on <b>${G.rule.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'}</b>. Engine’s pick: <b>${G.winner ? MODELS[G.winner.name].label : 'naïve fallback'}</b>.<br>Cleansing changes: ${ch}.${G.offset ? `<br>New product: modelled from its first sale (${LABELS[G.offset]}).` : ''}`;
    const links = [
      ['dp-naive', 'Naïve, seasonal naïve, moving average'], ['dp-ses', 'Single exponential smoothing'], ['dp-holt', 'Holt (trend)'],
      ['dp-holt-winters', 'Holt–Winters (season)'], ['dp-arima', 'ARIMA'], ['dp-accuracy', 'WMAPE, MAPE, MAD, bias, TS'],
      ['dp-backtesting', 'Holdout & rolling origin'], ['dp-best-fit', 'Best-fit selection'], ['dp-outliers', 'Outlier cleansing'],
    ];
    $('#fl-links').innerHTML = links.map(([id, t]) => `<a href="#${id}"${id === TEACH[S.model] ? ' style="font-weight:700"' : ''}>${t}</a>`).join('<br>');
  }

  function kpis(ev) {
    if (!ev) { $('#fl-kpis').innerHTML = `<div class="fl-kpi" style="grid-column:1/-1">This model cannot be fitted on this history with these settings.</div>`; return; }
    const sc = ev.score;
    // Cleansing counterfactual: same knobs if the user moved them, else re-tuned for the other history.
    const G = g();
    let delta = '';
    if (G.changes.length) {
      const otherKn = S.custom ? S.knobs : tunedCur(!S.cleansed);
      const other = memo(`ev|${S.key}|${S.model}|${!S.cleansed}|${JSON.stringify(otherKn)}`, () => evaluate(G, S.model, otherKn, !S.cleansed, run));
      if (other) {
        const d = sc.wmape - other.score.wmape;
        delta = `<span>${S.cleansed ? 'raw' : 'cleansed'}: ${pct(other.score.wmape)} <i class="${d > 0 ? 'fl-up' : 'fl-down'}">(${d > 0 ? '+' : ''}${(d * 100).toFixed(1)} pts here)</i></span>`;
      }
    } else delta = '<span>cleansing changes nothing here</span>';
    const r = rankCur().find(x => x.name === S.model);
    const ts = sc.trackingSignal;
    $('#fl-kpis').innerHTML = [
      `<div class="fl-kpi">Holdout WMAPE<b>${pct(sc.wmape)}</b>${delta}</div>`,
      `<div class="fl-kpi">MAPE<b>${pct(sc.mape)}</b><span>${sc.mapeSkipped ? `${sc.mapeSkipped} zero month${sc.mapeSkipped > 1 ? 's' : ''} skipped` : 'mean of |e|/A'}</span></div>`,
      `<div class="fl-kpi">MAD<b>${fmt(sc.mad, 1)}</b><span>units / month</span></div>`,
      `<div class="fl-kpi">Bias<b class="${Math.abs(sc.bias) > 0.05 ? (sc.bias > 0 ? 'fl-up' : 'fl-down') : ''}">${sc.bias > 0 ? '+' : ''}${pct(sc.bias)}</b><span>${sc.bias > 0 ? 'over-forecast' : 'under-forecast'}</span></div>`,
      `<div class="fl-kpi">Tracking signal<b class="${Math.abs(ts) > 4 ? 'fl-up' : ''}">${fmt(ts, 2)}</b><span>${Math.abs(ts) > 4 ? 'beyond ±4: alarm' : 'within ±4'}</span></div>`,
      `<div class="fl-kpi">Backtest score<b>${r && Number.isFinite(r.score) ? pct(r.score) : '—'}</b><span>rolling origin, ${G.rule.metric === 'cumulative' ? 'cumulative' : 'WMAPE'}</span></div>`,
    ].join('');
  }

  function drawMain(ev) {
    clear(ctxM);
    const G = g(), box = { x: 52, y: 30, w: 750, h: 270 };
    if (!ev) { ctxM.fillStyle = DPV.muted; ctxM.font = '12px system-ui'; ctxM.fillText('Model cannot fit this history.', 60, 60); geoM = null; return; }
    const n = ev.offset + ev.y.length;
    const fitVals = ev.trainFit.fitted.map(v => v);
    const markers = [];
    for (const c of G.changes) {
      markers.push({ t: c.t, v: c.from, color: DPV.bad, shape: 'ring', label: S.cleansed ? 'outlier' : 'fed raw' });
      markers.push({ t: c.t, v: c.to, color: DPV.cleansed, shape: 'dot', label: S.cleansed ? 'cleansed' : '' });
    }
    geoM = drawLineChart(ctxM, box, {
      labels: LABELS, labelEvery: 3,
      windows: [
        { from: ev.cut, to: n - 1, color: DPV.holdout, label: `HOLDOUT · ${H()} mo` },
        { from: n, to: LABELS.length - 1, color: DPV.forecast, alpha: 0.06, label: 'FORECAST (refit on all history)' },
      ],
      vlines: [{ t: ev.cut, between: true, color: DPV.holdout }],
      series: [
        { values: ev.raw, from: ev.offset, color: DPV.actual, width: 1.6, dots: true, dotR: 2 },
        ...(S.cleansed && G.changes.length ? [{ values: ev.y, from: ev.offset, color: DPV.cleansed, width: 1.2, dash: [3, 3] }] : []),
        { values: fitVals, from: ev.offset, color: DPV.fitted, width: 1.6, dash: [5, 3] },
        { values: ev.forecast, from: ev.cut, color: DPV.holdout, width: 2.4, dots: true, dotR: 2.6 },
        { values: [ev.y[ev.y.length - 1], ...ev.full.forecast], from: n - 1, color: DPV.forecast, width: 2.4 },
      ],
      markers, cursor: S.hover, yLabel: 'units / month',
    });
    // Error ticks in the holdout: forecast − actual.
    ctxM.save(); ctxM.lineWidth = 2.5;
    ev.forecast.forEach((f, i) => {
      const a = ev.actual[i], x = geoM.xOf(ev.cut + i) + 4;
      ctxM.strokeStyle = f >= a ? DPV.bad : DPV.good; ctxM.globalAlpha = 0.85;
      ctxM.beginPath(); ctxM.moveTo(x, geoM.yOf(a)); ctxM.lineTo(x, geoM.yOf(f)); ctxM.stroke();
    });
    ctxM.restore();
    drawLegend(ctxM, 52, 13, [
      { label: 'actual (raw)', color: DPV.actual, kind: 'dot' },
      ...(G.changes.length ? [{ label: 'cleansed', color: DPV.cleansed, kind: 'dot' }] : []),
      { label: 'in-sample fit', color: DPV.fitted, dash: [5, 3] },
      { label: 'holdout forecast', color: DPV.holdout },
      { label: 'error (red over, green under)', color: DPV.bad },
      { label: 'forecast', color: DPV.forecast },
    ], { gap: 12 });
    $('#fl-cap1').innerHTML = `<b>${S.key}</b> · ${MODELS[S.model].label} (${knobText(S.model, S.knobs)}) · fed ${S.cleansed ? 'cleansed' : 'raw'} history. Trained on ${LABELS[ev.offset]}–${LABELS[ev.cut - 1]}, tested on ${LABELS[ev.cut]}–${LABELS[n - 1]}.`;
  }

  function drawRank() {
    clear(ctxR);
    const G = g();
    rankRows = rankCur().filter(r => r.eligible && Number.isFinite(r.score));
    const bad = rankCur().filter(r => !(r.eligible && Number.isFinite(r.score)));
    const sel = rankRows.findIndex(r => r.name === S.model);
    const winnerHere = rankRows.find(r => r.inRule);
    const cap = Math.max(...rankRows.map(r => r.score)) > 1.5 ? 1.5 : null;
    geoR = drawBars(ctxR, { x: 52, y: 34, w: 750, h: 160 }, {
      labels: rankRows.map(r => (r.inRule ? '★ ' : '') + SHORT[r.name]),
      values: rankRows.map(r => (cap ? Math.min(cap, r.score) : r.score)),
      colorOf: (v, i) => (rankRows[i] === winnerHere ? C.amber : rankRows[i].inRule ? C.teal : C.slate),
      highlight: sel >= 0 ? sel : null, yFmt: v => pct(v, 0), valueFmt: (() => { let i = 0; return () => { const r = rankRows[i++]; return pct(r.score, 1) + (cap && r.score > cap ? ' ▲' : ''); }; })(),
    });
    ctxR.save(); ctxR.font = '10px system-ui'; ctxR.textBaseline = 'middle'; ctxR.fillStyle = DPV.muted; ctxR.textAlign = 'left';
    drawLegend(ctxR, 52, 13, [
      { label: 'best fit among the rule’s candidates', color: C.amber, kind: 'box' },
      { label: '★ in the segment rule', color: C.teal, kind: 'box' },
      { label: 'outside the rule', color: C.slate, kind: 'box' },
    ], { gap: 12 });
    if (cap) { ctxR.fillStyle = DPV.warn; ctxR.textAlign = 'right'; ctxR.fillText(`bars capped at ${pct(cap, 0)}`, 802, 13); }
    ctxR.restore();
    $('#fl-cap2').innerHTML = `Every model the engine can backtest on this series, ranked by the rolling-origin backtest (${run.config.backtest.origins} cuts × ${H()} months, parameters re-tuned at each cut) on <b>${G.rule.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'}</b>, with ${S.cleansed ? 'cleansed' : 'raw'} history. Click a bar to select that model.${bad.length ? ` Not scorable here: ${bad.map(r => SHORT[r.name]).join(', ')}.` : ''}`;
  }

  function heat(v, lo, hi) {
    if (!Number.isFinite(v)) return '#1F2937';
    const u = hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0;
    const a = [16, 185, 129], b = [251, 191, 36], c = [248, 113, 113];
    const mix = (p, q, s) => p.map((x, i) => Math.round(x + (q[i] - x) * s));
    const rgb = u < 0.5 ? mix(a, b, u * 2) : mix(b, c, (u - 0.5) * 2);
    return `rgba(${rgb.join(',')},0.75)`;
  }

  function drawSurf() {
    clear(ctxS);
    surf = memo(`sf|${S.key}|${S.model}|${S.cleansed}|${JSON.stringify(knobsOf(S.model, S.knobs))}|${S.model.startsWith('holtW') ? S.knobs.beta : ''}`, () => surface(g(), S.model, S.knobs, S.cleansed));
    geoS = null;
    const t = tunedCur();
    if (!surf) {
      ctxS.fillStyle = DPV.muted; ctxS.font = '12px system-ui'; ctxS.textAlign = 'center';
      ctxS.fillText(`${MODELS[S.model].label}: no smoothing parameter to map.`, 410, 110);
      ctxS.fillText('Pick SES, Holt, Holt–Winters or Croston to see the error surface.', 410, 132);
      $('#fl-cap3').innerHTML = 'Parameter surface — holdout WMAPE across parameter values (only for smoothing models).';
      return;
    }
    const mn = surfaceMin(surf);
    if (surf.kind === 'line') {
      const idx = v => surf.xs.findIndex(x => Math.abs(x - v) < 1e-9);
      geoS = drawLineChart(ctxS, { x: 62, y: 30, w: 740, h: 180 }, {
        labels: surf.xs.map(x => x.toFixed(2)), labelEvery: 2,
        series: [{ values: surf.values, color: DPV.holdout, width: 2, dots: true }],
        vlines: [{ t: idx(t.alpha), color: DPV.fitted, label: `in-sample optimum α=${t.alpha.toFixed(2)}` }],
        markers: [
          { t: idx(mn.alpha), v: mn.wmape, color: DPV.good, shape: 'dot', label: idx(mn.alpha) > surf.xs.length - 4 || idx(mn.alpha) < 2 ? '' : 'holdout min' },
          ...(idx(S.knobs.alpha) >= 0 ? [{ t: idx(S.knobs.alpha), v: surf.values[idx(S.knobs.alpha)], color: DPV.text, shape: 'ring' }] : []),
        ],
        yMin: 0, yMax: Math.max(...surf.values.filter(Number.isFinite)) * 1.15 || 1,
        yFmt: v => pct(v, 1), yLabel: 'holdout WMAPE',
      });
      ctxS.fillStyle = DPV.muted; ctxS.font = '10px system-ui'; ctxS.textAlign = 'center';
      ctxS.fillText('α →', 427, 244);
      drawLegend(ctxS, 52, 13, [{ label: 'holdout WMAPE at each α', color: DPV.holdout }, { label: 'in-sample optimum', color: DPV.fitted, dash: [4, 4] }, { label: 'holdout minimum', color: DPV.good, kind: 'dot' }, { label: 'your α', color: DPV.text, kind: 'dot' }], { gap: 12 });
      $('#fl-cap3').innerHTML = `Parameter surface — holdout WMAPE for every α (other settings fixed). The optimizer’s in-sample α is <b>${t.alpha.toFixed(2)}</b>; the holdout curve bottoms at <b>${mn.alpha.toFixed(2)}</b> (${pct(mn.wmape)}). ${Math.abs(mn.alpha - t.alpha) > 0.051 ? 'They differ: choosing α by this one test window would be fitting the test.' : 'Here they agree.'} Click a point to set α.`;
    } else {
      const flat = surf.values.flat().filter(Number.isFinite);
      const lo = Math.min(...flat), hi = Math.max(...flat);
      const rk = surf.rowsKey, rSym = rk === 'beta' ? 'β' : 'γ';
      geoS = drawHeatGrid(ctxS, { x: 30, y: 26, w: 772, h: 200 }, {
        rows: surf.rows.map(r => `${rSym}=${r.toFixed(2)}`), cols: surf.cols.map(c => `α=${c.toFixed(1)}`), values: surf.values,
        rowLabelW: 70, colLabelH: 16,
        colorOf: v => heat(v, lo, hi), textOf: v => (Number.isFinite(v) ? (v * 100).toFixed(1) : '—'),
        highlight: (r, c) => Math.abs(surf.rows[r] - S.knobs[rk]) < 1e-9 && Math.abs(surf.cols[c] - S.knobs.alpha) < 1e-9,
      });
      ctxS.save(); ctxS.font = 'bold 10px system-ui'; ctxS.fillStyle = DPV.muted; ctxS.textAlign = 'left'; ctxS.textBaseline = 'middle';
      ctxS.fillText(`Holdout WMAPE (%) — columns α, rows ${rSym}`, 30, 12); ctxS.restore();
      // Mark the in-sample optimum cell (if it sits on the grid) and the holdout minimum.
      const cellXY = (a, r) => {
        const c = surf.cols.findIndex(x => Math.abs(x - a) < 1e-9), i = surf.rows.findIndex(x => Math.abs(x - r) < 1e-9);
        return c >= 0 && i >= 0 ? { x: 30 + geoS.lw + geoS.cw * c, y: 26 + geoS.th + geoS.ch * i } : null;
      };
      ctxS.save(); ctxS.font = 'bold 10px system-ui'; ctxS.textBaseline = 'top'; ctxS.textAlign = 'left';
      const opt = cellXY(t.alpha, t[rk]);
      if (opt) { ctxS.fillStyle = DPV.fitted; ctxS.fillRect(opt.x + 2, opt.y + 2, 6, 6); }
      const m = cellXY(mn.alpha, mn[rk]);
      if (m) { ctxS.fillStyle = '#FFFFFF'; ctxS.fillText('min', m.x + 3, m.y + 2); }
      ctxS.restore();
      drawLegend(ctxS, 30, 236, [{ label: 'low error', color: DPV.good, kind: 'box' }, { label: 'high error', color: DPV.bad, kind: 'box' }, { label: 'in-sample optimum (corner square)', color: DPV.fitted, kind: 'box' }, { label: 'white frame = your setting', color: DPV.text, kind: 'box' }], { gap: 12 });
      const extra = S.model === 'holt' ? '' : ` at β = ${fmtKnob('beta', S.knobs.beta)}`;
      $('#fl-cap3').innerHTML = `Parameter surface — holdout WMAPE (%) over α × ${rSym}${extra}. In-sample optimum: <b>${knobText(S.model, t)}</b>${opt ? '' : ' (off this grid)'}; holdout minimum: α = ${mn.alpha.toFixed(1)}, ${rSym} = ${mn[rk].toFixed(2)} (${pct(mn.wmape)}). Click a cell to set those values.`;
    }
  }

  function readoutText() {
    const ev = evalCur();
    const r = S.hover == null ? null : readout(ev, S.hover, S.cleansed, g());
    if (!r) { $('#fl-read').textContent = 'Hover the chart for a month-by-month read-out.'; return; }
    const parts = [`<b>${r.label}</b>`];
    if (r.actual != null) parts.push(`actual ${fmt(r.actual)}`);
    if (r.cleansedTo != null) parts.push(`cleansed to ${fmt(r.cleansedTo)} (${S.cleansed ? 'fed to model' : 'not used — cleansing off'})`);
    if (r.value != null) parts.push(`${r.kind} ${fmt(r.value, 1)}`);
    if (r.error != null) parts.push(`error ${r.error >= 0 ? '+' : ''}${fmt(r.error, 1)} (${r.error >= 0 ? 'over' : 'under'})`);
    if (r.actual == null && r.value == null) parts.push('before the first sale');
    $('#fl-read').innerHTML = parts.join(' · ');
  }

  function render() {
    const ev = evalCur();
    $('#fl-clean').textContent = `Cleansing: ${S.cleansed ? 'ON' : 'OFF'}`;
    $('#fl-clean').classList.toggle('fl-on', S.cleansed);
    syncKnobs(); info(); kpis(ev); drawMain(ev); drawRank(); drawSurf(); readoutText();
    if (S.note) $('#fl-why').innerHTML = S.note;
  }
  const kick = () => { if (alive && raf == null) raf = requestAnimationFrame(() => { raf = null; if (alive) render(); }); };
  const hoverOnly = () => { if (!alive) return; drawMain(evalCur()); readoutText(); };

  // ── Events ──
  $('#fl-series').addEventListener('change', e => { setSeries(e.target.value); S.knobs = tunedCur(); S.custom = false; S.note = `Switched to <b>${S.key}</b>. Press “Best fit” to let the engine choose a model, or pick one.`; kick(); });
  $('#fl-model').addEventListener('change', e => { setModel(e.target.value); S.note = `${MODELS[S.model].label} with the optimizer’s parameters. <a href="#${TEACH[S.model]}">How it works →</a>`; kick(); });
  $('#fl-clean').addEventListener('click', () => {
    S.cleansed = !S.cleansed;
    if (!S.custom) S.knobs = tunedCur();
    fillModels();
    S.note = g().changes.length
      ? `Cleansing ${S.cleansed ? 'on: the model sees the corrected history' : 'off: the model sees the raw history, outliers included'}. Compare the WMAPE card’s delta${S.custom ? ' (your parameters held fixed)' : ' (parameters re-tuned on the new history)'}.`
      : `Cleansing changes nothing on ${S.key}: the engine flagged no outliers${g().rule.metric === 'cumulative' ? ' (it skips cleansing for intermittent demand, where every order would look like an outlier)' : ''}.`;
    kick();
  });
  $('#fl-best').addEventListener('click', () => {
    const w = pickBestFit(g(), S.cleansed, run);
    if (!w) { S.note = 'No candidate has enough history to backtest.'; kick(); return; }
    setModel(w.name);
    S.note = `Best fit ran the engine’s tournament over the rule’s candidates (${g().rule.candidates.map(n => SHORT[n]).join(', ')}) on ${S.cleansed ? 'cleansed' : 'raw'} history: <b>${MODELS[w.name].label}</b> wins with a backtest score of ${pct(w.score)}. Its parameters are re-tuned on the training months for the holdout view. <a href="#dp-best-fit">Best-fit selection →</a>`;
    kick();
  });
  $('#fl-opt').addEventListener('click', () => { S.knobs = tunedCur(); S.custom = false; S.note = `Parameters set by the engine’s optimizer: the grid value with the lowest one-step-ahead in-sample error on the training months (${knobText(S.model, S.knobs)}).`; kick(); });
  for (const k of KNOB_KEYS) {
    $(`#fl-k-${k}`).addEventListener('input', e => {
      if (!KNOBS[S.model].includes(k)) return;
      S.knobs = { ...S.knobs, [k]: Number(e.target.value) }; S.custom = true;
      $(`#fl-k-${k}-v`).textContent = fmtKnob(k, S.knobs[k]);
      kick();
    });
  }
  $('#fl-exp').addEventListener('click', e => {
    const b = e.target.closest('button[data-m]'); if (!b) return;
    const m = MOMENTS[+b.dataset.m];
    S.cleansed = m.cleansed; setSeries(m.series); setModel(m.model);
    const f = memo('facts', () => FACTS(run));
    S.note = `<b>${m.label}.</b> ${m.why(f)}`;
    kick();
  });
  const mainCv = $('#fl-main');
  mainCv.addEventListener('mousemove', e => { if (!geoM) return; const p = canvasPoint(mainCv, e); const t = geoM.tAt(p.x); if (t !== S.hover) { S.hover = t; hoverOnly(); } });
  mainCv.addEventListener('mouseleave', () => { S.hover = null; hoverOnly(); });
  mainCv.addEventListener('click', e => { if (!geoM) return; S.hover = geoM.tAt(canvasPoint(mainCv, e).x); hoverOnly(); });
  const rankCv = $('#fl-rank');
  rankCv.addEventListener('click', e => {
    if (!geoR) return;
    const i = geoR.barAt(canvasPoint(rankCv, e).x); if (i < 0 || !rankRows[i]) return;
    const r = rankRows[i];
    setModel(r.name);
    S.note = `Selected <b>${MODELS[r.name].label}</b> from the ranking (backtest ${pct(r.score)}${r.inRule ? '' : ' — not one of the rule’s candidates, so best fit would never pick it'}).`;
    kick();
  });
  rankCv.style.cursor = 'pointer';
  const surfCv = $('#fl-surf');
  surfCv.addEventListener('click', e => {
    if (!geoS || !surf) return;
    const p = canvasPoint(surfCv, e);
    if (surf.kind === 'line') { const i = geoS.tAt(p.x); S.knobs = { ...S.knobs, alpha: surf.xs[i] }; }
    else { const c = geoS.cellAt(p.x, p.y); if (!c) return; S.knobs = { ...S.knobs, alpha: surf.cols[c.c], [surf.rowsKey]: surf.rows[c.r] }; }
    S.custom = true; S.note = `Parameters set from the surface: ${knobText(S.model, S.knobs)}.`;
    kick();
  });

  // Initial state: the first guided experiment.
  setSeries(S.key); S.knobs = tunedCur();
  S.note = `<b>Start here:</b> ${MOMENTS[0].why(memo('facts', () => FACTS(run)))}`;
  render();

  return () => { alive = false; if (raf != null) cancelAnimationFrame(raf); raf = null; };
}
