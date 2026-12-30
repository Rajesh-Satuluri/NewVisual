// models.js — statistical forecast models behind one interface (steps 1.4–1.5).
//
//   fitModel(name, y, params) → {
//     name, params,
//     fitted:   one-step-ahead in-sample predictions (null where undefined),
//     forecast: number[] for the requested horizon,
//     state:    model internals for the canvases (level, trend, season…)
//   }
//
// "Fitted" values are always ONE-STEP-AHEAD: fitted[t] uses only y[0..t-1].
// That makes in-sample error honest and lets parameter search minimise it.
// Forecasts are left unrounded (rounding is a presentation choice); they are
// floored at zero because demand cannot be negative.
import { mean } from './util.js';

const nonNeg = a => a.map(v => (v == null ? v : Math.max(0, v)));

// ── Baselines (step 1.4) ────────────────────────────────────────────────────

/** Naïve: next = last. */
function naive(y, _p, h) {
  const fitted = y.map((_, t) => (t === 0 ? null : y[t - 1]));
  return { fitted, forecast: Array(h).fill(y[y.length - 1]), state: { last: y[y.length - 1] } };
}

/** Seasonal naïve: next = same period last season. */
function seasonalNaive(y, { m = 12 }, h) {
  const fitted = y.map((_, t) => (t < m ? null : y[t - m]));
  const n = y.length;
  return { fitted, forecast: Array.from({ length: h }, (_, i) => y[n - m + (i % m)]), state: { m } };
}

/** Moving average of the last k periods. */
function movingAverage(y, { k = 3 }, h) {
  const fitted = y.map((_, t) => (t < k ? null : mean(y.slice(t - k, t))));
  const f = mean(y.slice(-k));
  return { fitted, forecast: Array(h).fill(f), state: { k, window: y.slice(-k) } };
}

export const MODELS = {
  naive:          { label: 'Naïve',               family: 'baseline', params: {},       minLength: 2,  fn: naive },
  seasonalNaive:  { label: 'Seasonal naïve',      family: 'baseline', params: { m: 12 }, minLength: p => (p.m || 12) + 1, fn: seasonalNaive },
  movingAverage:  { label: 'Moving average',      family: 'baseline', params: { k: 3 },  minLength: p => (p.k || 3) + 1, fn: movingAverage },
};

const minLen = (spec, p) => (typeof spec.minLength === 'function' ? spec.minLength(p) : spec.minLength);

/** Fit a model by name. Throws if the history is too short for it. */
export function fitModel(name, y, params = {}, h = 12) {
  const spec = MODELS[name];
  if (!spec) throw new Error('unknown model ' + name);
  const p = { ...spec.params, ...params };
  if (y.length < minLen(spec, p)) throw new Error(`${name} needs at least ${minLen(spec, p)} periods, got ${y.length}`);
  const r = spec.fn(y, p, h);
  return { name, label: spec.label, params: p, fitted: nonNeg(r.fitted), forecast: nonNeg(r.forecast), state: r.state };
}

/** Is the history long enough for this model? */
export const eligible = (name, y, params = {}) => y.length >= minLen(MODELS[name], { ...MODELS[name].params, ...params });
