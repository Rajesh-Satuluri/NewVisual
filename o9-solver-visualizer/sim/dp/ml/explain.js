// explain.js — why did the ML model forecast that? (step 2.7)
//
// Three views, all from the Product Guide's CML section:
//   driver importance   gain (total loss reduction a feature delivered) and
//                       split (how often it was used), at feature level and
//                       grouped into buckets (Seasonality, Trend, Holiday…)
//   SHAP                each driver group's fair share of (prediction −
//                       average prediction): exact Shapley values over groups,
//                       with the background rows as the "average"
//   stepwise            the Guide's alternative: switch every external driver
//                       off for a business baseline, then add drivers back one
//                       at a time in importance order; each delta is that
//                       driver's contribution. Baseline + deltas = forecast.
// The Guide notes o9's SHAP does not work with the Tweedie objective; this
// teaching engine computes SHAP on predictions in units, so it works for any
// objective (see DP-PRESERVATION.md).
import { predictGBM, importanceShares } from './gbm.js';
import { bucketOf, featureRow } from './features.js';
import { pooledMatrix } from './strategy.js';
import { mean, sum } from '../util.js';

/** Feature-level and bucket-level importance (shares of total). */
export function driverImportance(model, type = 'gain') {
  const features = importanceShares(model, type);
  const buckets = {};
  for (const f of features) buckets[bucketOf(f.name)] = (buckets[bucketOf(f.name)] || 0) + f.share;
  return { type, features, buckets: Object.entries(buckets).map(([bucket, share]) => ({ bucket, share })).sort((a, b) => b.share - a.share) };
}

/** Exact Shapley values for a set of players and a value function v(Set). */
export function shapley(players, v) {
  const n = players.length, phi = Object.fromEntries(players.map(p => [p, 0]));
  const fact = k => (k <= 1 ? 1 : k * fact(k - 1));
  const cache = new Map();
  const val = mask => { if (!cache.has(mask)) cache.set(mask, v(new Set(players.filter((_, i) => mask & (1 << i))))); return cache.get(mask); };
  for (let i = 0; i < n; i++) {
    for (let mask = 0; mask < 1 << n; mask++) {
      if (mask & (1 << i)) continue;
      const k = players.filter((_, j) => mask & (1 << j)).length;
      const w = (fact(k) * fact(n - k - 1)) / fact(n);
      phi[players[i]] += w * (val(mask | (1 << i)) - val(mask));
    }
  }
  return phi;
}

/** Group feature columns by bucket: { bucket: [column indexes] }. */
export function groupsOf(names) {
  const g = {};
  names.forEach((n, i) => { (g[bucketOf(n)] = g[bucketOf(n)] || []).push(i); });
  return g;
}

/**
 * SHAP by driver group for one row x. Coalition S keeps x's values for the
 * groups in S and takes the background row's values for the rest; v(S) is the
 * average prediction over the background. φ sums to f(x) − E[f(background)].
 */
export function shapByGroup(model, x, background, { scale = 1 } = {}) {
  const groups = groupsOf(model.names), players = Object.keys(groups);
  const v = S => mean(background.map(b => {
    const z = [...b];
    for (const p of S) for (const i of groups[p]) z[i] = x[i];
    return predictGBM(model, z);
  })) * scale;
  const phi = shapley(players, v);
  const base = v(new Set()), full = predictGBM(model, x) * scale;
  return { base, prediction: full, contributions: players.map(p => ({ group: p, value: phi[p] })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) };
}

export const EXTERNAL_DRIVERS = ['Holiday', 'Promo', 'Price'];

/**
 * Stepwise decomposition for one row x. `neutral(name, value)` returns the
 * "driver off" value of a feature (promo 0, no holiday, regular price).
 * Drivers are re-added in descending gain importance.
 */
export function stepwise(model, x, neutral, { scale = 1, drivers = EXTERNAL_DRIVERS } = {}) {
  const groups = groupsOf(model.names);
  const present = drivers.filter(d => groups[d]);
  const imp = Object.fromEntries(driverImportance(model).buckets.map(b => [b.bucket, b.share]));
  const order = [...present].sort((a, b) => (imp[b] || 0) - (imp[a] || 0) || a.localeCompare(b));
  const z = [...x];
  for (const d of present) for (const i of groups[d]) z[i] = neutral(model.names[i], x[i]);
  const baseline = predictGBM(model, z) * scale;
  let prev = baseline;
  const steps = order.map(d => {
    for (const i of groups[d]) z[i] = x[i];
    const now = predictGBM(model, z) * scale, delta = now - prev;
    prev = now;
    return { driver: d, delta };
  });
  return { baseline, steps, prediction: predictGBM(model, x) * scale, order };
}

/** Default "driver off" values: no promo, no holiday, the regular (highest) price seen. */
export function neutralFor(drivers) {
  const regular = drivers.price ? Math.max(...drivers.price) : null;
  return (name, value) => (name === 'promo' || name.startsWith('holiday') || name === 'is_holiday' ? 0 : name === 'price' ? regular ?? value : value);
}

/**
 * Decompose a direct-strategy forecast for one prepared series, step by step.
 * Returns one entry per step with SHAP contributions and the stepwise view.
 * `bundle` comes from trainSteps on `prepared`; the SHAP background is every
 * k-th row of the pooled training matrix for that step (deterministic).
 */
export function decomposeForecast(bundle, prepared, p, steps, { backgroundSize = 20 } = {}) {
  const n = p.scaled.length, neutral = neutralFor(p.drivers);
  return steps.map(h => {
    const m = bundle.models[h];
    const all = pooledMatrix(prepared, h, bundle.spec, bundle.cats, bundle.attrCols).X;
    const k = Math.max(1, Math.ceil(all.length / backgroundSize));
    const bg = all.filter((_, i) => i % k === 0);
    const r = featureRow(p.scaled, n + h - 1, h, p.drivers, bundle.spec, bundle.cats);
    const x = m.names.map(nm => r[nm] ?? 0);
    return { step: h, shap: shapByGroup(m, x, bg, { scale: p.scale }), stepwise: stepwise(m, x, neutral, { scale: p.scale }) };
  });
}
