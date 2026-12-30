// backtest.js — parameter search, backtesting and best-fit selection (step 1.8).
//
// Two different questions, two different data uses:
//   1. PARAMETERS (α, β, γ, k, p…) are tuned IN-SAMPLE: the grid value with the
//      lowest one-step-ahead MSE on the training history wins.
//   2. The MODEL is chosen OUT-OF-SAMPLE: each candidate is refitted on a
//      truncated history and scored on the months it never saw (rolling
//      origin). Best fit = lowest backtest WMAPE.
// Candidates come from rules by segment ("Assigning Rules for Rules-Based
// Statistical Forecast" in the Product Guide) — intermittent series never get
// Holt–Winters, seasonal ones always try it.
import { fitModel, eligible, MODELS } from './models.js';
import { scorecard, wmape } from './accuracy.js';
import { pairs } from './accuracy.js';
import { mean, sum } from './util.js';

const steps = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v * 100) / 100); return o; };
export const GRIDS = {
  movingAverage: { k: [3, 6, 12] },
  ses: { alpha: steps(0.1, 0.9, 0.1) },
  holt: { alpha: steps(0.1, 0.9, 0.1), beta: [0.05, 0.1, 0.2, 0.3] },
  holtWinters: { alpha: steps(0.1, 0.9, 0.2), beta: [0.05, 0.1, 0.2], gamma: [0.1, 0.2, 0.3, 0.5] },
  holtWintersMult: { alpha: steps(0.1, 0.9, 0.2), beta: [0.05, 0.1, 0.2], gamma: [0.1, 0.2, 0.3, 0.5] },
  croston: { alpha: [0.05, 0.1, 0.2, 0.3] },
  arima: { p: [1, 2], d: [1] },
};

function* product(grid) {
  const keys = Object.keys(grid);
  if (!keys.length) { yield {}; return; }
  const idx = keys.map(() => 0);
  while (true) {
    yield Object.fromEntries(keys.map((k, i) => [k, grid[k][idx[i]]]));
    let i = keys.length - 1;
    while (i >= 0 && ++idx[i] === grid[keys[i]].length) idx[i--] = 0;
    if (i < 0) return;
  }
}

/** In-sample one-step-ahead MSE of a fitted model. */
export function inSampleMse(y, fitted) {
  const p = pairs(y, fitted);
  return p.length ? sum(p.map(x => x.e * x.e)) / p.length : Infinity;
}

/**
 * Grid-search a model's parameters on y by in-sample MSE. Fixed params (e.g.
 * drivers, m) pass through. Returns { params, mse, tried }.
 */
export function optimize(name, y, fixed = {}, grid = GRIDS[name] || {}) {
  let best = null, tried = 0;
  for (const g of product(grid)) {
    const params = { ...fixed, ...g };
    if (!eligible(name, y, params)) continue;
    tried++;
    let m;
    try { m = fitModel(name, y, params, 1); } catch { continue; }
    const mse = inSampleMse(y, m.fitted);
    if (!best || mse < best.mse - 1e-12) best = { params: m.params, mse };
  }
  return best ? { ...best, tried } : null;
}

/** Fit with tuned parameters (or the given ones if tune = false). */
export function tunedFit(name, y, fixed = {}, h = 12, tune = true) {
  const opt = tune ? optimize(name, y, fixed) : null;
  return fitModel(name, y, opt ? opt.params : fixed, h);
}

/** Holdout: train on all but the last h, forecast h, score against them. */
export function holdout(y, name, fixed = {}, h = 6, tune = true) {
  const train = y.slice(0, y.length - h), test = y.slice(y.length - h);
  const m = tunedFit(name, train, fixed, h, tune);
  return { train: train.length, forecast: m.forecast, actual: test, params: m.params, score: scorecard(test, m.forecast) };
}

/**
 * Rolling origin: `origins` cut points ending h periods before the end. Each
 * cut trains on y[0..cut), forecasts h ahead, and records every forecast with
 * its lag (1 = one period ahead). Scored on all collected pairs.
 */
export function rollingOrigin(y, name, fixed = {}, { origins = 3, h = 6, tune = true } = {}) {
  const runs = [];
  const last = y.length - h;
  for (let cut = last - origins + 1; cut <= last; cut++) {
    if (cut < 1) continue;
    const train = y.slice(0, cut);
    if (!eligible(name, train, { ...MODELS[name].params, ...fixed })) return null;
    const m = tunedFit(name, train, fixed, h, tune);
    runs.push({ cut, params: m.params, forecast: m.forecast, actual: y.slice(cut, cut + h) });
  }
  if (!runs.length) return null;
  const A = runs.flatMap(r => r.actual), F = runs.flatMap(r => r.forecast);
  // Cumulative error: each run's total forecast vs total actual over its h
  // months — what matters for a part that sells in lumps (did we cover the
  // lead-time volume?), and immune to the "forecast zero" trap of WMAPE.
  const cumA = sum(runs.map(r => sum(r.actual))), cumE = sum(runs.map(r => Math.abs(sum(r.forecast) - sum(r.actual))));
  const cumulative = cumA ? cumE / cumA : NaN;
  const byLag = Array.from({ length: h }, (_, L) => {
    const a = runs.map(r => r.actual[L]), f = runs.map(r => r.forecast[L]);
    return { lag: L + 1, wmape: wmape(a, f) };
  });
  return { runs, score: { ...scorecard(A, F), cumulative }, byLag };
}

/**
 * Rules by segment → candidate models. `profile` comes from segmentation.js;
 * `hasDrivers` adds the causal model. Returns { rule, candidates: [names] }.
 */
export function candidatesFor(profile, { hasDrivers = false } = {}) {
  if (profile.lifecycle === 'no-sales') return { rule: 'No sales history → zero forecast', candidates: [], metric: 'wmape' };
  if (profile.demandClass === 'intermittent' || profile.demandClass === 'lumpy')
    return { rule: `${profile.demandClass} demand → Croston, moving average, single smoothing; scored on cumulative error (period WMAPE would reward forecasting zero)`, candidates: ['croston', 'movingAverage', 'ses', 'naive'], metric: 'cumulative' };
  if (profile.lifecycle === 'npi')
    return { rule: 'New product (short history) → simple, fast-adapting models', candidates: ['naive', 'movingAverage', 'ses', 'holt'], metric: 'wmape' };
  const c = ['naive', 'ses'];
  const parts = [];
  if (profile.seasonality.flag) { c.push('seasonalNaive', 'holtWinters', 'holtWintersMult'); parts.push('seasonal → Holt–Winters, seasonal naïve'); }
  if (profile.trend.flag) { c.push('holt', 'arima'); parts.push('trend → Holt, ARIMA'); }
  if (!profile.seasonality.flag && !profile.trend.flag) { c.push('movingAverage', 'arima'); parts.push('level → moving average, single smoothing'); }
  if (hasDrivers) { c.push('causal'); parts.push('drivers → causal regression'); }
  return { rule: parts.join('; ') + '; naïve always as the baseline', candidates: [...new Set(c)], metric: 'wmape' };
}

/**
 * Best fit over candidates by rolling-origin WMAPE, plus a simple ensemble
 * (average of the top `ensembleOf` candidates' backtest forecasts). The
 * winner is then refitted (tuned) on the full history to produce the
 * forecast. Returns everything the Best-Fit module and the trace need.
 */
export function bestFit(y, candidates, { fixedFor = {}, h = 6, origins = 3, horizon = 12, ensembleOf = 3, metric = 'wmape', selection = 'best' } = {}) {
  const ranking = [];
  for (const name of candidates) {
    const fixed = fixedFor[name] || {};
    const bt = rollingOrigin(y, name, fixed, { origins, h });
    if (!bt) { ranking.push({ name, label: MODELS[name].label, eligible: false }); continue; }
    ranking.push({ name, label: MODELS[name].label, eligible: true, score: bt.score[metric], wmape: bt.score.wmape, cumulative: bt.score.cumulative, bias: bt.score.bias, backtest: bt });
  }
  const ok = ranking.filter(r => r.eligible && Number.isFinite(r.score)).sort((a, b) => a.score - b.score || candidates.indexOf(a.name) - candidates.indexOf(b.name));
  if (!ok.length) return { ranking, winner: null, forecast: Array(horizon).fill(0), ensemble: null };
  const winner = ok[0];
  const final = tunedFit(winner.name, y, fixedFor[winner.name] || {}, horizon);
  // Ensemble: average the top-k backtest forecasts run by run, period by period.
  const top = ok.slice(0, Math.min(ensembleOf, ok.length));
  let ensemble = null;
  if (top.length > 1) {
    const runs = top[0].backtest.runs.map((r, i) => ({ actual: r.actual, forecast: r.forecast.map((_, j) => mean(top.map(c => c.backtest.runs[i].forecast[j]))) }));
    const sc = scorecard(runs.flatMap(r => r.actual), runs.flatMap(r => r.forecast));
    const cumA = sum(runs.map(r => sum(r.actual)));
    const cumulative = cumA ? sum(runs.map(r => Math.abs(sum(r.forecast) - sum(r.actual)))) / cumA : NaN;
    const fits = top.map(c => tunedFit(c.name, y, fixedFor[c.name] || {}, horizon).forecast);
    ensemble = { members: top.map(c => c.name), score: metric === 'cumulative' ? cumulative : sc.wmape, wmape: sc.wmape, cumulative, forecast: fits[0].map((_, j) => mean(fits.map(f => f[j]))) };
  }
  // selection: 'best' = the winning model; 'ensemble' = always the ensemble;
  // 'auto' = the ensemble only when its backtest beats the winner.
  const useEnsemble = ensemble && (selection === 'ensemble' || (selection === 'auto' && ensemble.score < winner.score));
  return {
    metric, selection,
    ranking: [...ok, ...ranking.filter(r => !ok.includes(r))],
    winner: { name: winner.name, label: winner.label, score: winner.score, wmape: winner.wmape, params: final.params },
    chosen: useEnsemble ? 'ensemble' : winner.name,
    forecast: useEnsemble ? ensemble.forecast : final.forecast,
    fitted: final.fitted, model: final, ensemble,
  };
}
