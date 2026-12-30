// strategy.js — pooled ML forecasting with direct, recursive and hybrid
// strategies (steps 2.4–2.5).
//
// Like o9 CML, one model is trained across many series at once (a "global"
// model), so a short or noisy series borrows strength from the others. Each
// series is scaled by its own mean so a 300-a-month bike and a 20-a-month
// part can share a model; predictions are scaled back.
//
// Strategies (Guide: "CML Forecast Strategy"):
//   direct     a separate model per step h, each using only lags ≥ h
//   recursive  one step-1 model; each prediction is fed back as lag_1 for the next
//   hybrid     direct up to a cutoff C; beyond it, direct predictions are used
//              as inputs so the step-C model can reach further with recent lags
import { featureRow, DEFAULT_SPEC, categoriesOf } from './features.js';
import { fitGBM, predictGBM } from './gbm.js';
import { mean } from '../util.js';
import { wmape } from '../accuracy.js';

/**
 * Prepare series for ML: { id, attrs, y (history), drivers, firstSale, scale }.
 * `cut` truncates history (for backtests) without touching drivers.
 */
export function prepare(list, cut = null) {
  return list.map(s => {
    const y = cut == null ? s.history : s.history.slice(0, cut);
    const first = Math.max(0, y.findIndex(v => v > 0));
    const active = y.slice(first);
    const scale = mean(active.filter(v => v > 0)) || 1;
    return { id: s.id, attrs: s.attrs || {}, y, scaled: y.map(v => v / scale), drivers: s.drivers || {}, firstSale: first, scale };
  });
}

/**
 * Feature row for a prepared series, with optional one-hot series attributes.
 * A lag that falls before the series' first sale is not "zero demand" — the
 * product did not exist — so it is imputed with the mean of the months that
 * are known (from first sale to the forecast origin).
 */
function row(p, ys, t, h, spec, cats, attrCols) {
  const r = featureRow(ys, t, h, p.drivers, spec, cats);
  if (!r) return null;
  const known = ys.slice(p.firstSale, Math.max(p.firstSale + 1, t - h + 1));
  const fill = known.length ? mean(known) : 1;
  for (const k of Object.keys(r)) {
    if (k.startsWith('lag_') && t - +k.slice(4) < p.firstSale) r[k] = fill;
    if (k.startsWith('window_')) { const w = +k.split('_')[1]; if (t - h - w + 1 < p.firstSale) r[k] = fill; }
  }
  for (const [attr, value] of attrCols) r[`slice_${attr}_${value}`] = p.attrs[attr] === value ? 1 : 0;
  return r;
}

/**
 * Target transform. 'level' learns the scaled quantity directly. 'relative'
 * learns the ratio to the recent level (window_3 mean ending at lag h), so a
 * tree — which cannot predict outside the values it was trained on — can still
 * follow a trend: the ratio stays in range while the level keeps rising.
 */
// Floor at 0.25 of the series' typical (scaled) level: a recent window of zeros
// must not turn the ratio into a division by almost nothing.
const baseOf = (r, h) => Math.max(r[`window_3_lag_${h}_mean`] ?? 1, 0.25);

/** Shared column order for one-hot attribute features. */
export function attrColumns(prepared, attrs = []) {
  return attrs.flatMap(a => [...new Set(prepared.map(p => p.attrs[a]))].sort().map(v => [a, v]));
}

/**
 * Pooled training rows for step h. A row is used only if all its lags fall
 * on or after the series' first sale (a new product's leading zeros are not
 * history).
 */
export function pooledMatrix(prepared, h, spec, cats, attrCols, target = 'level') {
  let names = null;
  const X = [], y = [], meta = [];
  for (const p of prepared) {
    for (let t = 0; t < p.scaled.length; t++) {
      const r = row(p, p.scaled, t, h, spec, cats, attrCols);
      if (!r) continue;
      const need = Math.max(...Object.keys(r).filter(k => k.startsWith('lag_')).map(k => +k.slice(4)), ...spec.windows.map(w => w + h - 1));
      if (t - need < p.firstSale) continue;
      names = names || Object.keys(r);
      X.push(names.map(n => r[n])); y.push(target === 'relative' ? p.scaled[t] / baseOf(r, h) : p.scaled[t]); meta.push({ id: p.id, t });
    }
  }
  return { names: names || [], X, y, meta };
}

const catsOf = (prepared, spec) => (spec.categorical ? categoriesOf(prepared.flatMap(p => p.drivers[spec.categorical] || [])) : []);

/**
 * Train models for the requested steps. Returns { spec, cats, attrCols, models: { [h]: gbm } }.
 */
export function trainSteps(prepared, steps, { spec = DEFAULT_SPEC, gbm = {}, attrs = [], target = 'level' } = {}) {
  const cats = catsOf(prepared, spec), attrCols = attrColumns(prepared, attrs);
  const models = {};
  for (const h of steps) {
    const m = pooledMatrix(prepared, h, spec, cats, attrCols, target);
    if (m.X.length < 8) throw new Error(`step ${h}: only ${m.X.length} training rows`);
    models[h] = { ...fitGBM(m.X, m.y, m.names, gbm), rows: m.X.length };
  }
  return { spec, cats, attrCols, models, target };
}

const predictAt = (bundle, h, p, ys, t) => {
  const r = row(p, ys, t, h, bundle.spec, bundle.cats, bundle.attrCols);
  const m = bundle.models[h];
  const v = predictGBM(m, m.names.map(n => r[n]));
  return bundle.target === 'relative' ? v * baseOf(r, h) : v;
};

/** Direct: step h uses the step-h model at the forecast origin. */
export function forecastDirect(bundle, p, H) {
  const n = p.scaled.length;
  return Array.from({ length: H }, (_, i) => predictAt(bundle, i + 1, p, p.scaled, n + i) * p.scale);
}

/** Recursive: the step-1 model, each prediction appended as the newest lag. */
export function forecastRecursive(bundle, p, H) {
  const ext = [...p.scaled], n = ext.length, out = [];
  for (let i = 0; i < H; i++) { const v = predictAt(bundle, 1, p, ext, n + i); ext.push(v); out.push(v * p.scale); }
  return out;
}

/** Hybrid with cutoff C: direct for steps ≤ C, then the step-C model on direct predictions. */
export function forecastHybrid(bundle, p, H, C) {
  const ext = [...p.scaled], n = ext.length, out = [];
  for (let i = 0; i < H; i++) {
    const h = i + 1;
    const v = h <= C ? predictAt(bundle, h, p, p.scaled, n + i) : predictAt(bundle, C, p, ext, n + i);
    ext.push(v); out.push(v * p.scale);
  }
  return out;
}

export const STRATEGIES = ['direct', 'recursive', 'hybrid'];

/** Train what a strategy needs and forecast every series. */
export function runStrategy(prepared, strategy, H, { cutoff = 3, ...opts } = {}) {
  const steps = strategy === 'recursive' ? [1] : strategy === 'hybrid' ? Array.from({ length: Math.min(cutoff, H) }, (_, i) => i + 1) : Array.from({ length: H }, (_, i) => i + 1);
  const bundle = trainSteps(prepared, steps, opts);
  const forecasts = Object.fromEntries(prepared.map(p => [p.id,
    strategy === 'direct' ? forecastDirect(bundle, p, H) : strategy === 'recursive' ? forecastRecursive(bundle, p, H) : forecastHybrid(bundle, p, H, cutoff)]));
  return { strategy, steps, bundle, forecasts, modelsTrained: steps.length };
}

/**
 * Holdout backtest of a strategy: train on history up to `cut`, forecast H,
 * score against what happened — overall and step by step (pooled over series).
 */
export function backtestStrategy(list, strategy, { cut, H = 6, ...opts }) {
  const prepared = prepare(list, cut);
  const run = runStrategy(prepared, strategy, H, opts);
  const actual = Object.fromEntries(list.map(s => [s.id, s.history.slice(cut, cut + H)]));
  const ids = list.map(s => s.id);
  const byStep = Array.from({ length: H }, (_, i) => ({ step: i + 1, wmape: wmape(ids.map(id => actual[id][i]), ids.map(id => run.forecasts[id][i])) }));
  const all = wmape(ids.flatMap(id => actual[id]), ids.flatMap(id => run.forecasts[id]));
  return { strategy, cut, H, wmape: all, byStep, forecasts: run.forecasts, actual, modelsTrained: run.modelsTrained };
}
