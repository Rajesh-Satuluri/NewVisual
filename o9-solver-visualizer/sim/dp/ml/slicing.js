// slicing.js — one global model vs separate models per slice, and the slice
// recommender (step 2.6).
//
// Guide: different slices of the data (Store 1 vs Store 2, shirts vs boots,
// e-commerce vs stores) can have different distributions and driver effects,
// so one model is not optimal for all of them — but every slice also has
// less data to learn from. The Slice Recommender "analyzes the dataset and
// provides a ranked list of recommended attributes, along with supporting
// statistics". Ours ranks attributes by how much of the series-to-series
// difference in seasonal shape and promo response they explain (adjusted for
// the number of slices), and flags slices too small to train on.
import { backtestStrategy } from './strategy.js';
import { wmape } from '../accuracy.js';
import { mean, median, sum } from '../util.js';

/** Seasonal profile: each calendar month's mean ÷ the series mean (12 values). */
export function seasonalProfile(y, season = 12) {
  const m = mean(y) || 1;
  return Array.from({ length: season }, (_, k) => mean(y.filter((_, t) => t % season === k)) / m);
}

/**
 * Promo response: median over promo months of demand ÷ the mean of the
 * neighbouring non-promo, non-holiday months. null if the series never ran a promo.
 */
export function promoResponse(s) {
  const { promo, holiday } = s.drivers, y = s.history, ratios = [];
  for (let t = 1; t < y.length - 1; t++) {
    if (!promo[t] || holiday[t]) continue;
    const nb = [t - 1, t + 1].filter(j => !promo[j] && !holiday[j]).map(j => y[j]);
    if (nb.length && mean(nb) > 0) ratios.push(y[t] / mean(nb));
  }
  return ratios.length ? median(ratios) : null;
}

/**
 * Adjusted η²: share of the variance of `values` explained by `groups`,
 * corrected for the number of groups (a finer split always explains a bit
 * more by chance; this removes that advantage). Can be slightly negative.
 */
export function adjustedEta2(values, groups) {
  const N = values.length, ks = [...new Set(groups)], k = ks.length;
  if (N <= k || k < 2) return 0;
  const m = mean(values);
  const sst = sum(values.map(v => (v - m) ** 2));
  if (!sst) return 0;
  const ssb = sum(ks.map(g => { const vs = values.filter((_, i) => groups[i] === g); return vs.length * (mean(vs) - m) ** 2; }));
  const eta2 = ssb / sst;
  return 1 - (1 - eta2) * (N - 1) / (N - k);
}

/** Ranked slicing attributes with supporting statistics. */
export function recommendSlices(series, attrs = ['region', 'item', 'store'], { minSeriesPerSlice = 4, cut = null } = {}) {
  const hist = s => (cut == null ? s.history : s.history.slice(0, cut));
  const profiles = series.map(s => seasonalProfile(hist(s)));
  const responses = series.map(s => promoResponse({ ...s, history: hist(s) }));
  const out = attrs.map(attr => {
    const groups = series.map(s => s.attrs[attr]);
    const sizes = Object.values(groups.reduce((a, g) => ((a[g] = (a[g] || 0) + 1), a), {}));
    // Seasonality: average over calendar months of the adjusted η² of the profile value.
    const season = mean(Array.from({ length: 12 }, (_, m) => adjustedEta2(profiles.map(p => p[m]), groups)));
    const withPromo = responses.map((r, i) => [r, groups[i]]).filter(([r]) => r != null);
    const promo = withPromo.length > 2 ? adjustedEta2(withPromo.map(x => x[0]), withPromo.map(x => x[1])) : 0;
    const minSize = Math.min(...sizes);
    const eligible = minSize >= minSeriesPerSlice;
    return {
      attr, slices: sizes.length, minSeriesPerSlice: minSize, avgSeriesPerSlice: mean(sizes),
      seasonalityExplained: season, promoResponseExplained: promo,
      score: eligible ? 0.5 * Math.max(0, season) + 0.5 * Math.max(0, promo) : -1,
      eligible, note: eligible ? '' : `a slice has only ${minSize} series — too little to train a separate model`,
    };
  });
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Backtest a global model against per-slice models over several origins
 * (averaging origins keeps one lucky month from deciding). Returns WMAPE
 * overall and per slice for both. Defaults (recursive, three origins) keep it
 * fast enough to run live; on a panel this small the verdict can change with
 * the origins and the strategy — validation, not the recommender, decides.
 */
export function globalVsSliced(series, attr, { cuts = [36, 39, 42], H = 6, strategy = 'recursive', cutoff = 3, gbm = {} } = {}) {
  const values = [...new Set(series.map(s => s.attrs[attr]))].sort();
  const pool = () => ({ A: [], F: [], bySlice: Object.fromEntries(values.map(v => [v, { A: [], F: [] }])) });
  const g = pool(), sl = pool();
  const add = (acc, r) => {
    for (const id in r.actual) {
      const v = series.find(s => s.id === id).attrs[attr];
      acc.A.push(...r.actual[id]); acc.F.push(...r.forecasts[id]);
      acc.bySlice[v].A.push(...r.actual[id]); acc.bySlice[v].F.push(...r.forecasts[id]);
    }
  };
  for (const cut of cuts) {
    add(g, backtestStrategy(series, strategy, { cut, H, cutoff, gbm }));
    for (const v of values) add(sl, backtestStrategy(series.filter(s => s.attrs[attr] === v), strategy, { cut, H, cutoff, gbm }));
  }
  const summarise = acc => ({ wmape: wmape(acc.A, acc.F), bySlice: Object.fromEntries(values.map(v => [v, wmape(acc.bySlice[v].A, acc.bySlice[v].F)])) });
  const G = summarise(g), S = summarise(sl);
  return { attr, cuts, H, global: G, sliced: S, models: { global: 1, sliced: values.length }, gain: G.wmape - S.wmape };
}
