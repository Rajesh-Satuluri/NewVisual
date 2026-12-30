// features.js — turn demand history + drivers into ML training rows (step 2.1).
//
// Naming follows the o9 CML convention the Product Guide shows at feature
// level: lag_1, window_3_lag_1_mean, month_of_year, plus driver columns.
//
// The one rule that keeps an ML forecast honest: a model that predicts h
// periods ahead may only see lags of h or more — at forecast time the last h−1
// months don't exist yet. So the feature set depends on the step h:
//   lags      lag_h, lag_{h+1}, lag_{h+2}, and the seasonal lag 12·⌈h/12⌉
//   windows   window_w_lag_h_mean = mean of the w months ending at lag h
//   calendar  month_of_year of the target, and a trend index
//   drivers   values AT the target month (future plans are known)
//
// Categorical drivers (holiday type) can be encoded three ways — the "ML
// Driver Lead Lag Method" of the Guide's Advanced Feature Engineering:
//   flag        one 0/1 column: every holiday treated the same
//   onehot      one column per category, plus lead/lag columns (month before /
//               after), so Christmas and Easter get separate effects
//   triangular  one column per category whose weight ramps up before the
//               event and down after it: 1 at the event, 1 − |d|/(w+1) nearby
// The onehot / triangular construction is our interpretation of the Guide's
// description (see DP-PRESERVATION.md).
import { mean } from '../util.js';

export const DEFAULT_SPEC = {
  windows: [3, 6],
  calendar: true,
  trend: true,
  drivers: ['promo', 'price', 'holiday'],   // numeric drivers used as-is (if the series has them)
  categorical: 'holidayType',               // categorical driver name, or null
  encoding: 'onehot',                       // flag | onehot | triangular
  leadLag: 1,                               // months before/after an event that get their own signal
  season: 12,
};

/** Lags a step-h model may use. */
export function lagsFor(h, season = 12) {
  return [...new Set([h, h + 1, h + 2, season * Math.ceil(h / season)])].sort((a, b) => a - b);
}

/** Categories present in a categorical driver (excluding NONE). */
export const categoriesOf = values => [...new Set(values.filter(v => v && v !== 'NONE'))].sort();

/** Encoded columns for a categorical driver at month t. */
export function encodeCategorical(values, t, { encoding, leadLag }, cats = categoriesOf(values)) {
  const at = j => (j >= 0 && j < values.length ? values[j] : 'NONE');
  const out = {};
  if (encoding === 'flag') { out.is_holiday = at(t) !== 'NONE' ? 1 : 0; return out; }
  for (const c of cats) {
    if (encoding === 'onehot') {
      out[`holiday_${c}`] = at(t) === c ? 1 : 0;
      for (let d = 1; d <= leadLag; d++) {
        out[`holiday_${c}_lead${d}`] = at(t + d) === c ? 1 : 0;   // the event is d months away
        out[`holiday_${c}_lag${d}`] = at(t - d) === c ? 1 : 0;    // the event was d months ago
      }
    } else if (encoding === 'triangular') {
      let w = 0;
      for (let d = -leadLag; d <= leadLag; d++) if (at(t + d) === c) w = Math.max(w, 1 - Math.abs(d) / (leadLag + 1));
      out[`holiday_${c}_tri`] = w;
    } else throw new Error('unknown encoding ' + encoding);
  }
  return out;
}

/**
 * Feature row for target index t, step h, over series `y` (which may already
 * contain earlier predictions when forecasting recursively). Returns null if
 * the history is too short for the required lags/windows.
 */
export function featureRow(y, t, h, drivers = {}, spec = DEFAULT_SPEC, cats) {
  const lags = lagsFor(h, spec.season);
  const need = Math.max(...lags, ...spec.windows.map(w => w + h - 1));
  if (t - need < 0) return null;
  const row = {};
  for (const k of lags) row[`lag_${k}`] = y[t - k];
  for (const w of spec.windows) row[`window_${w}_lag_${h}_mean`] = mean(y.slice(t - h - w + 1, t - h + 1));
  if (spec.calendar) row.month_of_year = (t % spec.season) + 1;
  if (spec.trend) row.trend = t;
  for (const d of spec.drivers) if (drivers[d]) row[d] = drivers[d][t];
  if (spec.categorical && drivers[spec.categorical]) Object.assign(row, encodeCategorical(drivers[spec.categorical], t, spec, cats));
  return row;
}

/**
 * Training rows for a step-h model: every t in the history with enough past.
 * Returns { names, rows: [{ t, x: number[], y }] }. Column order is stable.
 */
export function designMatrix(y, h, drivers = {}, spec = DEFAULT_SPEC, cats) {
  const rows = [];
  let names = null;
  for (let t = 0; t < y.length; t++) {
    const r = featureRow(y, t, h, drivers, spec, cats);
    if (!r) continue;
    names = names || Object.keys(r);
    rows.push({ t, x: names.map(n => r[n]), y: y[t] });
  }
  return { names: names || [], rows };
}

/** Bucket a feature name for driver importance (the Guide groups features into Seasonality, Trend, Holiday…). */
export function bucketOf(name) {
  if (name === 'month_of_year' || /^lag_(12|24|36)$/.test(name)) return 'Seasonality';
  if (name === 'trend') return 'Trend';
  if (name.startsWith('holiday') || name === 'is_holiday') return 'Holiday';
  if (name === 'promo') return 'Promo';
  if (name === 'price') return 'Price';
  if (name.startsWith('lag_') || name.startsWith('window_')) return 'Recent history';
  if (name.startsWith('slice_')) return 'Series attributes';
  return 'Other';
}
