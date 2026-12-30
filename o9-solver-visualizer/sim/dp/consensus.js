// consensus.js — consensus, forecast versions, lag accuracy, FVA and time
// fences (step 1.10).
import { wmape, bias } from './accuracy.js';
import { tunedFit } from './backtest.js';
import { eligible } from './models.js';
import { mulberry32, gauss, sum } from './util.js';

/** Normalise weights to sum to 1 (negative weights are treated as 0). */
export function normalise(weights) {
  const w = Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Math.max(0, v)]));
  const s = sum(Object.values(w));
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, s ? v / s : 1 / Object.keys(w).length]));
}

/** Weighted consensus of input streams (stat, sales, marketing…). */
export function weightedConsensus(streams, weights) {
  const w = normalise(weights), names = Object.keys(streams);
  const len = streams[names[0]].length;
  const forecast = Array.from({ length: len }, (_, t) => sum(names.map(n => (w[n] || 0) * streams[n][t])));
  return { forecast, weights: w };
}

/**
 * Weights from track record: each stream's weight ∝ 1 / its WMAPE on past
 * periods ("weighted consensus by accuracy"). A perfect stream takes all.
 */
export function weightsFromAccuracy(track, actual) {
  const err = Object.fromEntries(Object.entries(track).map(([k, f]) => [k, wmape(actual, f)]));
  const perfect = Object.keys(err).filter(k => err[k] === 0);
  if (perfect.length) return { weights: normalise(Object.fromEntries(Object.keys(err).map(k => [k, perfect.includes(k) ? 1 : 0]))), wmape: err };
  return { weights: normalise(Object.fromEntries(Object.entries(err).map(([k, e]) => [k, 1 / e]))), wmape: err };
}

/**
 * Forecast versions: one forecast per planning cycle. Cycle c is made with
 * history y[0..c) and covers targets c … c+h−1. Lag of a forecast for target
 * t made in cycle c = t − c + 1 (lag 1 = made the period before).
 */
export function versions(y, model, fixed = {}, { cycles = 12, h = 6 } = {}) {
  const out = [];
  for (let c = y.length - cycles; c < y.length; c++) {
    if (c < 1 || !eligible(model, y.slice(0, c), fixed)) continue;   // too early for this model
    const m = tunedFit(model, y.slice(0, c), fixed, h);
    out.push({ cycle: c, forecast: m.forecast, params: m.params });
  }
  return out;
}

/** The forecast for target t made at a given lag, or null if none. */
export function atLag(vers, t, lag) {
  const v = vers.find(x => x.cycle === t - lag + 1);
  return v && v.forecast[lag - 1] != null ? v.forecast[lag - 1] : null;
}

/** WMAPE and bias by lag over the targets that have actuals. */
export function lagAccuracy(vers, actual, maxLag = 6) {
  return Array.from({ length: maxLag }, (_, i) => {
    const lag = i + 1, A = [], F = [];
    for (let t = 0; t < actual.length; t++) {
      const f = atLag(vers, t, lag);
      if (f != null) { A.push(actual[t]); F.push(f); }
    }
    return { lag, n: A.length, wmape: A.length ? wmape(A, F) : NaN, bias: A.length ? bias(A, F) : NaN };
  });
}

/** All forecasts ever made for one target, oldest (highest lag) first — the waterfall. */
export function waterfall(vers, t, maxLag = 6) {
  const out = [];
  for (let lag = maxLag; lag >= 1; lag--) { const f = atLag(vers, t, lag); if (f != null) out.push({ lag, forecast: f }); }
  return out;
}

/**
 * Forecast Value Added: score each process step and compare it with the step
 * before (and with the first step, normally naïve). FVA > 0 means the step
 * made the forecast better.
 */
export function fva(actual, steps) {
  const scored = steps.map(s => ({ name: s.name, wmape: wmape(actual, s.forecast), bias: bias(actual, s.forecast) }));
  return scored.map((s, i) => ({
    ...s,
    fvaVsPrevious: i ? scored[i - 1].wmape - s.wmape : 0,
    fvaVsFirst: i ? scored[0].wmape - s.wmape : 0,
    addsValue: i ? scored[i - 1].wmape - s.wmape > 0 : null,
  }));
}

/**
 * Illustrative planner inputs alongside the statistical forecast:
 *   sales     — optimistic (+12 % on average) with noise: the classic sales bias
 *   marketing — knows the promo calendar: adds a lift in promo months, else
 *               close to stat (small noise)
 * Deterministic from the seed. Used to teach consensus and FVA.
 */
export function plannerInputs(stat, { promo = null, offset = 0, seed = 11, salesBias = 0.12, promoLift = 0.45 } = {}) {
  const rng = mulberry32(seed);
  const sales = stat.map(v => Math.max(0, v * (1 + salesBias + 0.06 * gauss(rng))));
  const marketing = stat.map((v, i) => Math.max(0, v * (1 + (promo && promo[offset + i] ? promoLift : 0) + 0.03 * gauss(rng))));
  return { sales, marketing };
}

/**
 * Time fence: changes inside the frozen zone (periods < frozen) are rejected;
 * in the slushy zone (frozen ≤ t < slush) a change is capped at ±tolerance
 * of the previous plan; beyond that the new number is accepted.
 */
export function applyTimeFence(previous, proposed, { frozen = 1, slush = 3, tolerance = 0.1 } = {}) {
  const plan = [], events = [];
  proposed.forEach((p, t) => {
    const prev = previous[t];
    if (t < frozen) { plan.push(prev); if (p !== prev) events.push({ t, zone: 'frozen', from: prev, asked: p, to: prev }); }
    else if (t < slush) {
      const lo = prev - prev * tolerance, hi = prev + prev * tolerance, to = Math.min(hi, Math.max(lo, p));
      plan.push(to); if (to !== p) events.push({ t, zone: 'slush', from: prev, asked: p, to });
    } else plan.push(p);
  });
  return { plan, events };
}
