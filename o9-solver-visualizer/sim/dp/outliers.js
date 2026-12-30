// outliers.js — detect and correct demand outliers (step 1.2).
//
// Three detectors, each returning the same shape so pages can compare them:
//   { method, flags: boolean[], lower: number[], upper: number[], center: number[] }
// lower/upper/center are per-period so a band can be drawn.
//
// The teaching point the canvases rely on: a GLOBAL method (z-score, IQR) uses
// one band for the whole history, so on a seasonal series it flags every
// genuine summer peak; a ROLLING band follows the local level and only flags
// real anomalies. Correction then replaces flagged points.
import { mean, sd, quantile } from './util.js';

/** Global z-score: flag |y − mean| > k·sd (sample sd). */
export function zScore(y, k = 3) {
  const m = mean(y), s = sd(y);
  const lo = m - k * s, hi = m + k * s;
  return {
    method: 'zscore', k,
    flags: y.map(v => v < lo || v > hi),
    lower: y.map(() => lo), upper: y.map(() => hi), center: y.map(() => m),
  };
}

/** Global IQR fence: flag outside [Q1 − k·IQR, Q3 + k·IQR] (Tukey, k = 1.5). */
export function iqr(y, k = 1.5) {
  const q1 = quantile(y, 0.25), q3 = quantile(y, 0.75), r = q3 - q1;
  const lo = q1 - k * r, hi = q3 + k * r;
  return {
    method: 'iqr', k, q1, q3,
    flags: y.map(v => v < lo || v > hi),
    lower: y.map(() => lo), upper: y.map(() => hi), center: y.map(() => (q1 + q3) / 2),
  };
}

/**
 * Rolling band: for each t, the mean and sd of its neighbours within ±half
 * periods (the point itself excluded, so a spike cannot inflate its own band).
 * Flag |y − local mean| > k·local sd.
 *
 * `skip` (boolean[] over the same periods, e.g. the promo driver) marks months
 * with a KNOWN cause: they are never flagged and are left out of their
 * neighbours' bands. Without it, real promotion lifts are "corrected" away —
 * the classic cleansing mistake the Outliers module demonstrates.
 */
export function rolling(y, { half = 6, k = 3.5, skip = null } = {}) {
  const center = [], lower = [], upper = [], flags = [];
  const known = t => !!(skip && skip[t]);
  for (let t = 0; t < y.length; t++) {
    const nb = [];
    for (let j = t - half; j <= t + half; j++) if (j !== t && j >= 0 && j < y.length && !known(j)) nb.push(y[j]);
    const m = mean(nb), s = Math.max(sd(nb), 1e-9);
    center.push(m); lower.push(m - k * s); upper.push(m + k * s);
    flags.push(!known(t) && (y[t] < m - k * s || y[t] > m + k * s));
  }
  return { method: 'rolling', half, k, flags, lower, upper, center };
}

export const DETECTORS = { zscore: zScore, iqr, rolling };

/**
 * Correct flagged points. Methods:
 *   'cap'         clip to the nearest band limit (keeps the direction of the spike)
 *   'expected'    replace with the band centre (the detector's expected value)
 *   'interpolate' average of the nearest unflagged neighbours on each side
 * Values are rounded to integers (demand is in units) and never negative.
 * Returns { corrected, changes: [{ t, from, to }] }.
 */
export function correct(y, det, method = 'cap') {
  const corrected = [...y], changes = [];
  y.forEach((v, t) => {
    if (!det.flags[t]) return;
    let to;
    if (method === 'cap') to = Math.min(Math.max(v, det.lower[t]), det.upper[t]);
    else if (method === 'expected') to = det.center[t];
    else if (method === 'interpolate') {
      let a = t - 1, b = t + 1;
      while (a >= 0 && det.flags[a]) a--;
      while (b < y.length && det.flags[b]) b++;
      const nb = [a >= 0 ? y[a] : null, b < y.length ? y[b] : null].filter(x => x != null);
      to = nb.length ? mean(nb) : v;
    } else throw new Error('unknown correction method ' + method);
    to = Math.max(0, Math.round(to));
    if (to !== v) { corrected[t] = to; changes.push({ t, from: v, to }); }
  });
  return { corrected, changes };
}

/** Detect + correct in one call: cleanse(y, { detector, correction, ...params }). */
export function cleanse(y, { detector = 'rolling', correction = 'cap', ...params } = {}) {
  const det = DETECTORS[detector](y, ...(detector === 'rolling' ? [params] : [params.k]));
  return { detection: det, ...correct(y, det, correction) };
}
