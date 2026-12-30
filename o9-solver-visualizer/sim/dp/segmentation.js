// segmentation.js — classify series so each gets the right treatment (step 1.3).
//
//   volume       ABC by cumulative share of total volume (A = the few series
//                that carry most of the volume)
//   variability  XYZ by coefficient of variation (CoV = sd / mean)
//   demand class smooth / erratic / intermittent / lumpy from ADI and CV²
//                (Syntetos–Boylan cut-offs 1.32 and 0.49 — standard practice,
//                not from the o9 sources; see DP-PRESERVATION.md)
//   trend        slope of a least-squares line, significant if |t| > 2
//   seasonality  autocorrelation of the detrended series at the season lag
//   lifecycle    NPI when fewer than `npiMonths` months since first sale
//
// The Product Guide's segmentation lists Seasonality, Trend and an ML Demand
// Class among its outputs; this module computes teaching versions of each.
import { mean, sd, sum } from './util.js';

/** Least-squares line y = a + b·t with the t-statistic of b. */
export function linearTrend(y) {
  const n = y.length, ts = y.map((_, t) => t);
  const tm = mean(ts), ym = mean(y);
  const sxx = sum(ts.map(t => (t - tm) ** 2));
  const b = sum(ts.map((t, i) => (t - tm) * (y[i] - ym))) / sxx;
  const a = ym - b * tm;
  const resid = y.map((v, t) => v - (a + b * t));
  const s2 = n > 2 ? sum(resid.map(r => r * r)) / (n - 2) : 0;
  const se = Math.sqrt(s2 / sxx);
  return { intercept: a, slope: b, tStat: se > 0 ? b / se : (b === 0 ? 0 : Infinity) };
}

/** Sample autocorrelation at a lag. */
export function acf(y, lag) {
  const m = mean(y), n = y.length;
  if (lag >= n) return 0;
  const den = sum(y.map(v => (v - m) ** 2));
  if (den === 0) return 0;
  let num = 0;
  for (let t = lag; t < n; t++) num += (y[t] - m) * (y[t - lag] - m);
  return num / den;
}

/** Intermittency statistics on the active part of the history. */
export function intermittency(y) {
  const nz = y.filter(v => v > 0);
  if (!nz.length) return { adi: Infinity, cv2: 0, nonZero: 0 };
  const adi = y.length / nz.length;
  const cv = nz.length > 1 ? sd(nz) / mean(nz) : 0;
  return { adi, cv2: cv * cv, nonZero: nz.length };
}

export const DEMAND_CLASS_CUTS = { adi: 1.32, cv2: 0.49 };
export function demandClass({ adi, cv2 }) {
  const sporadic = adi >= DEMAND_CLASS_CUTS.adi, variable = cv2 >= DEMAND_CLASS_CUTS.cv2;
  return sporadic ? (variable ? 'lumpy' : 'intermittent') : (variable ? 'erratic' : 'smooth');
}

export const SEASON_ACF_CUT = 0.4;           // detrended ACF at the season lag
export const VARIABILITY_CUTS = { x: 0.5, y: 1.0 };   // CoV ≤ 0.5 → X, ≤ 1.0 → Y, else Z
export const VOLUME_CUTS = { a: 0.8, b: 0.95 };       // cumulative share before the series

/**
 * Profile one series (history only, from its first sale so a new product's
 * leading zeros don't distort it).
 */
export function profile(history, { season = 12, npiMonths = 18 } = {}) {
  const first = history.findIndex(v => v > 0);
  const y = first < 0 ? [] : history.slice(first);
  const active = y.length;
  const m = mean(y), cov = active > 1 && m > 0 ? sd(y) / m : 0;
  const inter = intermittency(y);
  const dclass = demandClass(inter);
  const tr = active >= 6 ? linearTrend(y) : { slope: 0, tStat: 0, intercept: m };
  // Seasonality: remove the trend first so a rising line is not mistaken for a cycle.
  const detrended = y.map((v, t) => v - (tr.intercept + tr.slope * t));
  const seasonAcf = active >= 2 * season ? acf(detrended, season) : null;
  const trendFlag = Math.abs(tr.tStat) > 2 && dclass !== 'intermittent' && dclass !== 'lumpy';
  return {
    activeMonths: active,
    volume: sum(y),
    mean: m,
    cov,
    variability: cov <= VARIABILITY_CUTS.x ? 'X' : cov <= VARIABILITY_CUTS.y ? 'Y' : 'Z',
    adi: inter.adi, cv2: inter.cv2,
    demandClass: dclass,
    trend: { slope: tr.slope, tStat: tr.tStat, flag: trendFlag, direction: trendFlag ? (tr.slope > 0 ? 'up' : 'down') : 'none' },
    seasonality: { acf: seasonAcf, flag: seasonAcf != null && seasonAcf > SEASON_ACF_CUT, testable: seasonAcf != null },
    lifecycle: active === 0 ? 'no-sales' : active < npiMonths ? 'npi' : 'mature',
  };
}

/** ABC over a set of series: sorted by volume, class by cumulative share before each. */
export function abc(volumes) {
  const total = sum(volumes.map(v => v.volume));
  const order = [...volumes].sort((a, b) => b.volume - a.volume || (a.id < b.id ? -1 : 1));
  let before = 0;
  const out = {};
  for (const v of order) {
    const share = total ? before / total : 0;
    out[v.id] = { cls: share < VOLUME_CUTS.a ? 'A' : share < VOLUME_CUTS.b ? 'B' : 'C', shareBefore: share, share: total ? v.volume / total : 0 };
    before += v.volume;
  }
  return out;
}

/**
 * Segment a list of { id, history }. Returns per-id profile + ABC class and a
 * compact segment key such as 'A-X smooth seasonal'.
 */
export function segment(list, opts) {
  const profiles = list.map(s => ({ id: s.id, ...profile(s.history, opts) }));
  const classes = abc(profiles.map(p => ({ id: p.id, volume: p.volume })));
  return profiles.map(p => {
    const vol = classes[p.id];
    const tags = [p.demandClass];
    if (p.trend.flag) tags.push(p.trend.direction === 'up' ? 'trend↑' : 'trend↓');
    if (p.seasonality.flag) tags.push('seasonal');
    if (p.lifecycle === 'npi') tags.push('NPI');
    return { ...p, abc: vol.cls, volumeShare: vol.share, key: `${vol.cls}-${p.variability} ${tags.join(' ')}` };
  });
}
