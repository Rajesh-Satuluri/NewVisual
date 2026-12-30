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
import { causalModel, arima } from './regression.js';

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

// ── Exponential smoothing (step 1.5) ────────────────────────────────────────
// Start-up conventions are the simple textbook ones so every number can be
// checked by hand (see models.test.mjs and DP-PRESERVATION.md).

/** Single exponential smoothing: l_t = α·y_t + (1−α)·l_{t−1}, l_0 = y_0. */
function ses(y, { alpha = 0.3 }, h) {
  let l = y[0];
  const fitted = [null], level = [l];
  for (let t = 1; t < y.length; t++) {
    fitted.push(l);
    l = alpha * y[t] + (1 - alpha) * l;
    level.push(l);
  }
  // Weight each past observation gets in the current level (newest first) —
  // the exponentially decaying weights the SES module draws.
  const weights = Array.from({ length: Math.min(12, y.length) }, (_, i) => alpha * (1 - alpha) ** i);
  return { fitted, forecast: Array(h).fill(l), state: { level, weights } };
}

/** Holt (double): level + trend. l_0 = y_0, b_0 = y_1 − y_0. */
function holt(y, { alpha = 0.3, beta = 0.1 }, h) {
  let l = y[0], b = y[1] - y[0];
  const fitted = [null], level = [l], trend = [b];
  for (let t = 1; t < y.length; t++) {
    fitted.push(l + b);
    const lPrev = l;
    l = alpha * y[t] + (1 - alpha) * (l + b);
    b = beta * (l - lPrev) + (1 - beta) * b;
    level.push(l); trend.push(b);
  }
  return { fitted, forecast: Array.from({ length: h }, (_, i) => l + (i + 1) * b), state: { level, trend } };
}

/**
 * Holt–Winters (triple), additive or multiplicative seasonality, season m.
 * Start-up from the first two seasons: l = mean(season 1),
 * b = (mean(season 2) − mean(season 1)) / m, s_i = y_i − l (or y_i / l).
 * That state belongs to period m−1; smoothing runs from t = m.
 */
function holtWinters(y, { alpha = 0.3, beta = 0.1, gamma = 0.2, m = 12, seasonal = 'additive' }, h) {
  const mult = seasonal === 'multiplicative';
  const s1 = mean(y.slice(0, m)), s2 = mean(y.slice(m, 2 * m));
  let l = s1, b = (s2 - s1) / m;
  if (mult && l <= 0) throw new Error('multiplicative seasonality needs a positive level');
  const s = y.slice(0, m).map(v => (mult ? v / l : v - l));
  const fitted = Array(m).fill(null), level = Array(m).fill(null), trend = Array(m).fill(null);
  level[m - 1] = l; trend[m - 1] = b;
  for (let t = m; t < y.length; t++) {
    const st = s[t - m];
    fitted.push(mult ? (l + b) * st : l + b + st);
    const lPrev = l;
    l = mult ? alpha * (y[t] / st) + (1 - alpha) * (l + b) : alpha * (y[t] - st) + (1 - alpha) * (l + b);
    b = beta * (l - lPrev) + (1 - beta) * b;
    s.push(mult ? gamma * (y[t] / l) + (1 - gamma) * st : gamma * (y[t] - l) + (1 - gamma) * st);
    level.push(l); trend.push(b);
  }
  const n = y.length;
  const forecast = Array.from({ length: h }, (_, i) => {
    const si = s[n - m + (i % m)];
    return mult ? (l + (i + 1) * b) * si : l + (i + 1) * b + si;
  });
  return { fitted, forecast, state: { level, trend, season: s, m, seasonal } };
}

/**
 * Croston for intermittent demand: smooth the non-zero sizes (z) and the
 * intervals between them (p) separately; forecast rate = z / p.
 * Start-up: z = first non-zero size, p = its 1-based position.
 * Standard practice for intermittent series — not from the o9 sources.
 */
function croston(y, { alpha = 0.1 }, h) {
  const first = y.findIndex(v => v > 0);
  if (first < 0) return { fitted: y.map(() => null), forecast: Array(h).fill(0), state: { z: 0, p: Infinity } };
  let z = y[first], p = first + 1, last = first;
  const fitted = y.map(() => null), sizes = [z], intervals = [p];
  for (let t = first + 1; t < y.length; t++) {
    fitted[t] = z / p;
    if (y[t] > 0) {
      const q = t - last;
      z = z + alpha * (y[t] - z);
      p = p + alpha * (q - p);
      last = t; sizes.push(z); intervals.push(p);
    }
  }
  return { fitted, forecast: Array(h).fill(z / p), state: { z, p, sizes, intervals } };
}

export const MODELS = {
  naive:          { label: 'Naïve',               family: 'baseline', params: {},       minLength: 2,  fn: naive },
  seasonalNaive:  { label: 'Seasonal naïve',      family: 'baseline', params: { m: 12 }, minLength: p => (p.m || 12) + 1, fn: seasonalNaive },
  movingAverage:  { label: 'Moving average',      family: 'baseline', params: { k: 3 },  minLength: p => (p.k || 3) + 1, fn: movingAverage },
  ses:            { label: 'Single exponential',  family: 'smoothing', params: { alpha: 0.3 }, minLength: 3, fn: ses },
  holt:           { label: 'Double exponential (Holt)', family: 'smoothing', params: { alpha: 0.3, beta: 0.1 }, minLength: 4, fn: holt },
  holtWinters:    { label: 'Triple exponential (Holt–Winters, additive)', family: 'smoothing', params: { alpha: 0.3, beta: 0.1, gamma: 0.2, m: 12, seasonal: 'additive' }, minLength: p => 2 * (p.m || 12) + 2, fn: holtWinters },
  holtWintersMult:{ label: 'Triple exponential (Holt–Winters, multiplicative)', family: 'smoothing', params: { alpha: 0.3, beta: 0.1, gamma: 0.2, m: 12, seasonal: 'multiplicative' }, minLength: p => 2 * (p.m || 12) + 2, fn: holtWinters },
  arima:          { label: 'ARIMA(p, d, 0)', family: 'arima', params: { p: 1, d: 1 }, minLength: p => (p.d || 0) + (p.p || 1) + 4, fn: arima },
  causal:         { label: 'Causal regression', family: 'causal', params: { drivers: {}, trend: true, seasonDummies: false, m: 12 }, minLength: 8, fn: causalModel },
  croston:        { label: 'Croston (intermittent)', family: 'intermittent', params: { alpha: 0.1 }, minLength: 6, fn: croston },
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
