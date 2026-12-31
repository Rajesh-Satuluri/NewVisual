// scenarios.js — deterministic "why did the forecast miss?" scenarios for the
// Explain This Forecast page (Demand Planning counterpart of sim/scenarios.js).
//
// Each scenario takes a base series from the illustrative DP dataset (or a
// small seeded series for a new product / intermittent item), injects ONE
// known cause, and runs the real engine functions so the miss is genuine:
//   models     fitModel / tunedFit          (sim/dp/models.js, backtest.js)
//   cleansing  cleanse                      (sim/dp/outliers.js)
//   metrics    scorecard                    (sim/dp/accuracy.js)
//   versions   versions                     (sim/dp/consensus.js)
//   overrides  plannerInputs, applyTimeFence(sim/dp/consensus.js)
//   hierarchy  aggregate, mix, topDown      (sim/dp/hierarchy.js)
//   profile    profile                      (sim/dp/segmentation.js)
// The answer key is the injected cause. Every scenario also carries the
// "fixed" forecast (the same pipeline with the cause removed) and is kept only
// if the fix really reduces the error on its documented metric — otherwise
// the generator draws again with the next seed.
import { DATASET, LABELS } from './series.js';
import { mulberry32, gauss, sum, mean } from './util.js';
import { fitModel, MODELS } from './models.js';
import { tunedFit, bestFit } from './backtest.js';
import { cleanse } from './outliers.js';
import { scorecard } from './accuracy.js';
import { profile } from './segmentation.js';
import { versions, plannerInputs, applyTimeFence } from './consensus.js';
import { aggregate, mix, topDown } from './hierarchy.js';

export const H = 6;                 // months scored after each forecast cut
export const COUNT = 40;
export const FENCE = { frozen: 1, slush: 3, tolerance: 0.1 };
export const SYSTEMATIC = 'Every forecast month, same direction';

// ── The causes (answer key), what fixes each, and which module teaches it ──
export const CAUSES = {
  outlier:      { label: 'Uncorrected outlier / keying error', lever: 'cleanse', module: 'dp-outliers',
                  hint: 'one bad data point in the history pulled the model' },
  promo:        { label: 'Missed promotion (driver absent)', lever: 'driver', module: 'dp-causal',
                  hint: 'a planned event the model was never told about' },
  break:        { label: 'Trend change / structural break', lever: 'restart', module: 'dp-ses',
                  hint: 'the level moved and the model is still averaging the old regime' },
  season:       { label: 'Model does not match the seasonality profile', lever: 'profile', module: 'dp-segmentation',
                  hint: 'seasonal model on flat data, or flat model on seasonal data' },
  override:     { label: 'Biased planner override', lever: 'fva', module: 'dp-fva',
                  hint: 'a human adjustment pushed every month the same way' },
  npi:          { label: 'Short history / new product', lever: 'like', module: 'dp-npi-promo',
                  hint: 'too few months for a statistical model to see the ramp' },
  intermittent: { label: 'Intermittent demand judged by monthly WMAPE', lever: 'croston', module: 'dp-accuracy',
                  hint: 'zero months make percentage errors pick the wrong model' },
  lag:          { label: 'Lag / version mix-up', lever: 'version', module: 'dp-lag-accuracy',
                  hint: 'the plan used an older forecast version than the latest one' },
  mix:          { label: 'Disaggregation with a stale mix %', lever: 'mix', module: 'dp-disaggregation',
                  hint: 'the parent was right, the split to children was not' },
  fence:        { label: 'Change blocked by the time fence', lever: 'fence', module: 'dp-time-fence',
                  hint: 'a correct adjustment was rejected or capped inside the fence' },
};
export const CAUSE_ORDER = Object.keys(CAUSES);

export const LEVERS = {
  cleanse: 'Detect and correct the outlier before fitting (rolling band, cap to the band)',
  driver:  'Attach the promotion calendar as a causal driver and forecast with it',
  restart: 'Make the model responsive to the new level: restart history at the break or raise α',
  profile: 'Re-segment the series and assign a model that matches its seasonality profile',
  fva:     'Measure the override’s Forecast Value Added and remove or limit the biased step',
  like:    'Forecast from a like item’s launch curve until enough history exists',
  croston: 'Model with Croston and judge it on cumulative error / bias, not monthly WMAPE',
  version: 'Plan from the latest published version (and measure accuracy at the right lag)',
  mix:     'Refresh the mix % on a recent window so the split follows the current pattern',
  fence:   'Get the change in before the fence closes, or push it through the frozen-zone exception process',
};

// ── Base series ─────────────────────────────────────────────────────────────
const ITEMS = Object.fromEntries(aggregate(DATASET.series, 'item').map(g => [g.key, g.history]));
const leaf = id => DATASET.series.find(s => s.id === id);
const leavesOf = item => DATASET.series.filter(s => s.item === item);
// HELMET carries the dataset's own keying error at month 20; bases used for
// OTHER causes are the cleansed copy so only the injected cause is present.
const clean = y => cleanse(y).corrected;
const BASE = {
  helmet:  { name: 'HELMET (all DCs)', y: clean(ITEMS.HELMET), model: 'ses' },
  helmetN: { name: 'HELMET@DC-NORTH/RETAIL', y: clean(leaf('HELMET@DC-NORTH/RETAIL').history), model: 'ses' },
  helmetS: { name: 'HELMET@DC-SOUTH/RETAIL', y: clean(leaf('HELMET@DC-SOUTH/RETAIL').history), model: 'ses' },
  ebike:   { name: 'E-BIKE (all DCs)', y: ITEMS['E-BIKE'], model: 'holt' },
  ebikeN:  { name: 'E-BIKE@DC-NORTH/RETAIL', y: leaf('E-BIKE@DC-NORTH/RETAIL').history, model: 'holt' },
  city:    { name: 'CITY-BIKE (all DCs)', y: ITEMS['CITY-BIKE'], model: 'holtWintersMult' },
  cityNR:  { name: 'CITY-BIKE@DC-NORTH/RETAIL', y: leaf('CITY-BIKE@DC-NORTH/RETAIL').history, model: 'holtWintersMult' },
  citySR:  { name: 'CITY-BIKE@DC-SOUTH/RETAIL', y: leaf('CITY-BIKE@DC-SOUTH/RETAIL').history, model: 'holtWintersMult' },
};
const STABLE = ['helmet', 'helmetN', 'helmetS'];
const KIDS = [
  { name: 'KIDS-BIKE (all DCs)', y: ITEMS['KIDS-BIKE'] },
  { name: 'KIDS-BIKE@DC-NORTH/RETAIL', y: leaf('KIDS-BIKE@DC-NORTH/RETAIL').history },
  { name: 'KIDS-BIKE@DC-SOUTH/RETAIL', y: leaf('KIDS-BIKE@DC-SOUTH/RETAIL').history },
];
const KDRV = leaf('KIDS-BIKE@DC-NORTH/RETAIL').drivers;

const pick = (r, a) => a[Math.floor(r() * a.length)];
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const fit = (name, y, fixed = {}) => tunedFit(name, y, fixed, H);
const L = t => LABELS[t];
const span = (a, b) => `${L(a)} – ${L(b)}`;
const modelLabel = (m, extra = '') => `${MODELS[m.name].label}${extra}${paramText(m)}`;
function paramText(m) {
  const p = m.params, keys = ['alpha', 'beta', 'gamma', 'k'].filter(k => p[k] != null && !(m.name === 'movingAverage' && k !== 'k'));
  return keys.length ? ` (${keys.map(k => `${{ alpha: 'α', beta: 'β', gamma: 'γ', k: 'k' }[k]} = ${p[k]}`).join(', ')})` : '';
}
function shuffle(a, r) {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
/** Answer plus up to n−1 distinct distractors, shuffled. */
function withDistractors(answer, pool, r, n = 4) {
  const others = shuffle([...new Set(pool)].filter(x => x !== answer), r).slice(0, n - 1);
  return shuffle([answer, ...others], r);
}
const evalMonths = cut => Array.from({ length: H }, (_, i) => L(cut + i));

// Defaults for the setup table — every scenario shows the same rows, so the
// learner has to read the evidence rather than spot the odd row out.
function setup(o) {
  return {
    level: 'Forecast made at this level',
    drivers: 'none',
    version: '',
    adjustments: 'none this cycle',
    fence: `frozen ${FENCE.frozen} month · slushy months ${FENCE.frozen + 1}–${FENCE.slush} (±${FENCE.tolerance * 100}%)`,
    ...o,
  };
}

// ── Generators: one per cause. Each returns a raw scenario or null. ─────────
// Raw shape: { series, start, cut, history (values for t in [start, cut)),
//   actual (H values from cut), forecast, stat, fixed, fixLabel, setup,
//   at: { answer, options }, mark: [t…] (history months to point at), info }

const GEN = {
  outlier(r) {
    const b = BASE[pick(r, [...STABLE, 'ebike', 'ebikeN'])];
    const cut = int(r, 26, 30), s = cut - 1 - Math.floor(r() * 2);
    const factor = pick(r, [3, 2.5, 4, 0]);
    const rec = b.y.slice(0, cut);
    const was = rec[s];
    rec[s] = Math.round(rec[s] * factor);
    const mName = r() < 0.35 ? 'movingAverage' : b.model;
    const m = fit(mName, rec);
    const cl = cleanse(rec);
    if (!cl.changes.some(c => c.t === s)) return null;
    const fx = fitModel(mName, cl.corrected, m.params, H);
    return {
      series: b.name, start: 0, cut, history: rec, actual: b.y.slice(cut, cut + H),
      forecast: m.forecast, stat: m.forecast, fixed: fx.forecast,
      fixLabel: `Same model and parameters on the cleansed history (${L(s)} ${rec[s]} → ${cl.corrected[s]})`,
      setup: setup({ model: modelLabel(m), history: `${cut} months (${span(0, cut - 1)}), raw — cleansing off`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: L(s), options: withDistractors(L(s), [L(s - 12), L(s - 5), L(cut), L(cut + 2), L(s - 2)], r) },
      mark: [s], info: { s, was, keyed: rec[s], factor },
    };
  },

  promo(r) {
    const b = pick(r, KIDS);
    const cut = pick(r, [22, 23, 24, 25, 26, 27, 28, 29, 30]);
    const p = [27, 33].find(t => t >= cut && t < cut + H);
    const y = b.y.slice(0, cut);
    const mName = r() < 0.5 ? 'ses' : 'movingAverage';
    const m = fit(mName, y);
    const drivers = { promo: KDRV.promo, holiday: KDRV.holiday };
    const cz = fitModel('causal', y, { drivers, trend: true }, H);
    return {
      series: b.name, start: 0, cut, history: y, actual: b.y.slice(cut, cut + H),
      forecast: m.forecast, stat: m.forecast, fixed: cz.forecast,
      fixLabel: 'Causal regression on the same history with the promotion calendar and Christmas as drivers',
      setup: setup({ model: modelLabel(m), history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: L(p), options: withDistractors(L(p), evalMonths(cut), r) },
      mark: [...KDRV.promo.map((v, t) => (v && t < cut ? t : -1)).filter(t => t >= 0)], info: { p, coef: cz.state.regression },
    };
  },

  break(r) {
    const b = BASE[pick(r, STABLE)];
    const cut = int(r, 26, 30), at = cut - 3 - Math.floor(r() * 4);
    const f = pick(r, [0.6, 0.65, 1.4, 1.5]);
    const full = b.y.map((v, t) => (t >= at ? Math.round(v * f) : v));
    const y = full.slice(0, cut);
    const m = r() < 0.5 ? fitModel('movingAverage', y, { k: 12 }, H) : fitModel('ses', y, { alpha: 0.1 }, H);
    const fx = fit('ses', y.slice(at));
    return {
      series: b.name, start: 0, cut, history: y, actual: full.slice(cut, cut + H),
      forecast: m.forecast, stat: m.forecast, fixed: fx.forecast,
      fixLabel: `SES re-tuned on the ${cut - at} months since ${L(at)} (α = ${fx.params.alpha})`,
      setup: setup({ model: modelLabel(m, ' — settings unchanged since set-up'), history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: L(at), options: withDistractors(L(at), [L(at - 6), L(at - 12), L(cut), L(Math.min(cut + 3, cut + H - 1)), L(at - 9)], r) },
      mark: [at], info: { at, f },
    };
  },

  season(r, i) {
    // Alternate the two directions by slot: flat model on seasonal data, or
    // seasonal model on a noisy series that has no seasonality at all.
    const flat = (Math.floor(i / CAUSE_ORDER.length) + Math.floor(i / COUNT)) % 2 === 0;
    let b;
    if (flat) b = BASE[pick(r, ['city', 'cityNR', 'citySR'])];
    else {
      const nr = mulberry32(int(r, 1, 1e6)), noise = 0.17 + 0.08 * r(), lvl = 120 + 80 * r();
      b = { name: pick(r, ['BIKE-LOCK@DC-NORTH/RETAIL', 'BIKE-LOCK@DC-SOUTH/RETAIL', 'BOTTLE-CAGE@DC-NORTH/RETAIL', 'PUMP@DC-SOUTH/RETAIL']),
        y: Array.from({ length: 36 }, () => Math.max(0, Math.round(lvl * (1 + noise * gauss(nr))))) };
    }
    const cut = int(r, 26, 30);
    const y = b.y.slice(0, cut);
    let m, fx, fixLabel;
    if (flat) {
      m = fit(r() < 0.5 ? 'ses' : 'movingAverage', y);
      fx = fit('holtWintersMult', y);
      fixLabel = `Holt–Winters multiplicative, tuned (${paramText(fx).slice(2, -1)})`;
    } else {
      if (profile(y).seasonality.flag) return null;
      m = fitModel('holtWinters', y, { alpha: 0.3, beta: 0.1, gamma: pick(r, [0.3, 0.5, 0.7]) }, H);
      fx = fit('ses', y);
      fixLabel = `Single exponential smoothing, tuned (α = ${fx.params.alpha})`;
    }
    const act = b.y.slice(cut, cut + H);
    const worst = argmaxAbs(m.forecast, act);
    return {
      series: b.name, start: 0, cut, history: y, actual: act,
      forecast: m.forecast, stat: m.forecast, fixed: fx.forecast, fixLabel,
      setup: setup({ model: modelLabel(m, flat ? '' : ' — rule copied from the BIKES family'), history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: L(cut + worst), options: withDistractors(L(cut + worst), [...evalMonths(cut), L(cut - 12)], r) },
      mark: [], info: { flat, worst },
    };
  },

  override(r) {
    const b = BASE[pick(r, [...STABLE, 'ebike', 'ebikeN', 'city', 'cityNR'])];
    const cut = int(r, 26, 30);
    const y = b.y.slice(0, cut);
    const m = fit(b.model, y);
    const sign = r() < 0.7 ? 1 : -1;
    const salesBias = sign * (0.15 + 0.15 * r());
    const { sales } = plannerInputs(m.forecast, { seed: int(r, 1, 999), salesBias });
    return {
      series: b.name, start: 0, cut, history: y, actual: b.y.slice(cut, cut + H),
      forecast: sales, stat: m.forecast, fixed: m.forecast,
      fixLabel: 'The statistical forecast without the override',
      setup: setup({ model: modelLabel(m), history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)`, adjustments: 'sales review adjusted the statistical forecast in every month' }),
      at: { answer: SYSTEMATIC, options: withDistractors(SYSTEMATIC, evalMonths(cut), r) },
      mark: [], info: { salesBias },
    };
  },

  npi(r) {
    const like = ITEMS['E-KIT'].slice(24, 36);         // a like item: E-KIT's first 12 months
    const m0 = int(r, 3, 6), launch = int(r, 28, 48 - H - m0);
    const tau = 3 + 2 * r(), scale = 60 + 140 * r();
    const nr = mulberry32(int(r, 1, 1e6));
    const full = Array.from({ length: launch + m0 + H }, (_, t) => (t < launch ? 0
      : Math.max(0, Math.round(scale * (1 - Math.exp(-(t - launch + 1) / tau)) * (1 + 0.08 * gauss(nr))))));
    const cut = launch + m0;
    const hist = full.slice(launch, cut);
    const m = m0 >= 4 ? fitModel('movingAverage', hist, { k: 3 }, H) : fitModel('naive', hist, {}, H);
    const ratio = sum(hist) / sum(like.slice(0, m0));
    const fixed = like.slice(m0, m0 + H).map(v => v * ratio);
    const name = `E-KIT PRO (new, launched ${L(launch)})`;
    return {
      series: name, start: launch, cut, history: hist, actual: full.slice(cut, cut + H),
      forecast: m.forecast, stat: m.forecast, fixed,
      fixLabel: `E-KIT’s launch curve (months ${m0 + 1}–${m0 + H}) scaled by ${ratio.toFixed(2)} — the ratio of the first ${m0} months`,
      setup: setup({ model: modelLabel(m), history: `${m0} months since launch (${span(launch, cut - 1)})`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: SYSTEMATIC, options: withDistractors(SYSTEMATIC, evalMonths(cut), r) },
      mark: [], info: { m0, ratio, launch },
    };
  },

  intermittent(r) {
    let name, full;
    if (r() < 0.35) { name = 'SPARE-WHEEL@DC-NORTH/RETAIL'; full = leaf(name).history; }
    else {
      const nr = mulberry32(int(r, 1, 1e6)), p = 0.25 + 0.15 * r(), size = 10 + 25 * r();
      name = pick(r, ['SPARE-WHEEL@DC-SOUTH/RETAIL', 'E-KIT SPARES@DC-NORTH/RETAIL', 'BRAKE-PAD@DC-SOUTH/RETAIL', 'CHAIN@DC-NORTH/RETAIL']);
      full = Array.from({ length: 36 }, () => (nr() < p ? Math.round(size * (0.4 + 1.2 * nr())) : 0));
    }
    const cut = int(r, 24, 30);
    const y = full.slice(0, cut);
    const prof = profile(y);
    if (prof.demandClass !== 'intermittent' && prof.demandClass !== 'lumpy') return null;
    // The engine's own segment rule says: score intermittent series on
    // cumulative error. The trap: best fit ranked by period WMAPE instead.
    const cands = ['croston', 'movingAverage', 'ses', 'naive'];
    const byW = bestFit(y, cands, { metric: 'wmape', h: H, horizon: H });
    const byC = bestFit(y, cands, { metric: 'cumulative', h: H, horizon: H });
    if (!byW.winner || !byC.winner || byW.winner.name === byC.winner.name) return null;
    const act = full.slice(cut, cut + H);
    const zeros = act.filter(v => v === 0).length;
    if (zeros < 2) return null;
    const ans = `The zero-demand months (${zeros} of ${H})`;
    const rank = rk => rk.ranking.filter(x => x.eligible).map(x => ({ n: x.name, w: x.wmape, c: x.cumulative }));
    return {
      series: name, start: 0, cut, history: y, actual: act,
      forecast: byW.forecast, stat: byW.forecast, fixed: byC.forecast,
      fixLabel: `Best fit ranked on cumulative error instead — ${MODELS[byC.winner.name].label}${paramText(byC.model)}`,
      setup: setup({ model: `${modelLabel(byW.model)} — best fit by lowest backtest WMAPE`, history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)` }),
      at: { answer: ans, options: withDistractors(ans, evalMonths(cut), r) },
      mark: [], info: { chosen: byW.winner.name, fixModel: byC.winner.name, ranking: rank(byW), zeros, demandClass: prof.demandClass, adi: prof.adi }, metric: 'absBias',
    };
  },

  lag(r) {
    const b = BASE[pick(r, STABLE)];
    const cut = int(r, 26, 30), d = cut - 2 - Math.floor(r() * 2);
    const s = int(r, cut - d + 1, 5);
    const f = pick(r, [1.35, 1.5, 0.65, 0.7]);
    const full = b.y.map((v, t) => (t >= d ? Math.round(v * f) : v));
    const vers = versions(full.slice(0, cut + 1), 'ses', {}, { cycles: s + 1, h: H + s });
    const old = vers.find(v => v.cycle === cut - s), now = vers.find(v => v.cycle === cut);
    if (!old || !now) return null;
    const stale = old.forecast.slice(s, s + H), latest = now.forecast.slice(0, H);
    const vLabel = j => `Version with data through ${L(cut - 1 - j)}`;
    return {
      series: b.name, start: 0, cut, history: full.slice(0, cut), actual: full.slice(cut, cut + H),
      forecast: stale, stat: stale, fixed: latest,
      fixLabel: `The latest version (data through ${L(cut - 1)}, α = ${now.params.alpha})`,
      setup: setup({ model: `Single exponential smoothing, re-tuned every cycle (α = ${old.params.alpha} in the version used)`, history: `${cut} months available (${span(0, cut - 1)})`, version: `data through ${L(cut - 1 - s)}` }),
      at: { answer: vLabel(s), options: withDistractors(vLabel(s), [0, 1, 2, 3, 4, 5, 6].filter(j => j !== s).map(vLabel), r) },
      mark: [d], info: { d, s, f, oldAlpha: old.params.alpha, newAlpha: now.params.alpha },
    };
  },

  mix(r) {
    const item = pick(r, ['CITY-BIKE', 'E-BIKE', 'HELMET']);
    const model = { 'CITY-BIKE': 'holtWintersMult', 'E-BIKE': 'holt', HELMET: 'ses' }[item];
    const lv = leavesOf(item).map(s => ({ id: s.id, history: item === 'HELMET' ? clean(s.history) : [...s.history] }));
    const cut = int(r, 27, 30), at = cut - 6 - Math.floor(r() * 4);
    const [src, dst] = shuffle(lv, r);
    const frac = 0.3 + 0.2 * r();
    for (let t = at; t < 36; t++) { const mv = Math.round(src.history[t] * frac); src.history[t] -= mv; dst.history[t] += mv; }
    const total = lv[0].history.map((_, t) => sum(lv.map(c => c.history[t])));
    const m = fit(model, total.slice(0, cut));
    const kids = lv.map(c => ({ id: c.id, history: c.history.slice(0, cut) }));
    const stale = topDown(m.forecast, mix(kids, 'all')), fresh = topDown(m.forecast, mix(kids, 6));
    const errOf = c => sum(stale[c.id].map((v, i) => Math.abs(v - c.history[cut + i])));
    const worst = lv.reduce((a, c) => (errOf(c) > errOf(a) ? c : a));
    const pool = [...lv.map(c => c.id), `${item} (all DCs)`, item.startsWith('HELMET') ? 'PARTS (family)' : 'BIKES (family)'];
    return {
      series: worst.id, start: 0, cut, history: worst.history.slice(0, cut), actual: worst.history.slice(cut, cut + H),
      forecast: stale[worst.id], stat: stale[worst.id], fixed: fresh[worst.id],
      fixLabel: `Same item forecast, split by the mix % of the last 6 months (${(mix(kids, 6)[worst.id] * 100).toFixed(1)}% instead of ${(mix(kids, 'all')[worst.id] * 100).toFixed(1)}%)`,
      setup: setup({ model: `Item level: ${modelLabel(m)}`, history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)`,
        level: `${item} forecast, split to ${lv.length} location/channel leaves by mix % over all ${cut} months` }),
      at: { answer: worst.id, options: withDistractors(worst.id, pool, r) },
      mark: [at], info: { item, at, src: src.id, dst: dst.id, frac, staleShare: mix(kids, 'all')[worst.id], freshShare: mix(kids, 6)[worst.id], itemWmape: scorecard(total.slice(cut, cut + H), m.forecast).wmape },
    };
  },

  fence(r) {
    const b = BASE[pick(r, [...STABLE, 'ebike', 'city', 'cityNR'])];
    const cut = int(r, 26, 30);
    const y = b.y.slice(0, cut);
    const m = fit(b.model, y);
    const i0 = int(r, 0, FENCE.slush - 1);
    const U = Math.round(mean(m.forecast) * (0.5 + 0.5 * r()));
    const proposed = m.forecast.map((v, i) => (i === i0 ? v + U : v));
    const fenced = applyTimeFence(m.forecast, proposed, FENCE);
    const act = b.y.slice(cut, cut + H).map((v, i) => (i === i0 ? v + U : v));
    const zone = i0 < FENCE.frozen ? 'frozen' : 'slushy';
    return {
      series: b.name, start: 0, cut, history: y, actual: act,
      forecast: fenced.plan, stat: m.forecast, fixed: proposed,
      fixLabel: `The adjustment as the planner entered it (+${U} in ${L(cut + i0)})`,
      setup: setup({ model: modelLabel(m), history: `${cut} months (${span(0, cut - 1)}), raw`, version: `data through ${L(cut - 1)} (latest)`,
        adjustments: `planner entered +${U} units in ${L(cut + i0)} for a confirmed key-account order` }),
      at: { answer: L(cut + i0), options: withDistractors(L(cut + i0), evalMonths(cut), r) },
      mark: [], info: { i0, U, zone, events: fenced.events },
    };
  },
};

function argmaxAbs(f, a) {
  let k = 0;
  f.forEach((v, i) => { if (Math.abs(v - a[i]) > Math.abs(f[k] - a[k])) k = i; });
  return k;
}

// ── Verification: the miss is real and the fix really fixes it ──────────────
export const THRESH = { minWmape: 0.1, minGain: 0.25, minAbsBias: 0.25 };
/** The value of a scenario's documented metric (lower is better). */
export function metricOf(card, metric = 'wmape') {
  return metric === 'absBias' ? Math.abs(card.bias) : card.wmape;
}
export function verify(raw) {
  const metric = raw.metric || 'wmape';
  const before = scorecard(raw.actual, raw.forecast), after = scorecard(raw.actual, raw.fixed);
  const b = metricOf(before, metric), a = metricOf(after, metric);
  const real = metric === 'absBias' ? b >= THRESH.minAbsBias : before.wmape >= THRESH.minWmape;
  const gain = b > 0 ? (b - a) / b : 0;
  return { ok: real && gain >= THRESH.minGain && raw.forecast.every(Number.isFinite) && raw.fixed.every(Number.isFinite), before, after, metric, gain };
}

// ── Scenario assembly ───────────────────────────────────────────────────────
function build(i) {
  const cause = CAUSE_ORDER[i % CAUSE_ORDER.length];
  for (let attempt = 0; attempt < 60; attempt++) {
    const r = mulberry32(5000 + i * 131 + attempt * 7919);
    let raw;
    try { raw = GEN[cause](r, i); } catch { raw = null; }
    if (!raw) continue;
    const v = verify(raw);
    if (!v.ok) continue;
    return finish(i, cause, raw, v, r);
  }
  return null;
}

function finish(i, cause, raw, v, r) {
  const errs = raw.forecast.map((f, k) => f - raw.actual[k]);
  const order = errs.map((e, k) => k).sort((a, b) => Math.abs(errs[b]) - Math.abs(errs[a]));
  const miss = order.slice(0, 2).filter(k => Math.abs(errs[k]) > 0).map(k => raw.cut + k);
  const prof = profile(raw.history);
  const finalVsStat = sum(raw.stat) ? sum(raw.forecast) / sum(raw.stat) - 1 : 0;
  return {
    id: `f${i}`, index: i, cause,
    series: raw.series, start: raw.start, cut: raw.cut, h: H,
    history: raw.history, actual: raw.actual, forecast: raw.forecast, stat: raw.stat, fixed: raw.fixed,
    fixLabel: raw.fixLabel, setup: raw.setup, mark: raw.mark, info: raw.info,
    metric: v.metric, before: v.before, after: v.after, gain: v.gain,
    errors: errs, miss, worst: order[0],
    profile: prof, finalVsStat,
    answer: { cause, where: raw.at.answer, lever: CAUSES[cause].lever },
    options: {
      cause: withDistractors(cause, CAUSE_ORDER, r, 5),
      where: raw.at.options,
      lever: withDistractors(CAUSES[cause].lever, CAUSE_ORDER.map(c => CAUSES[c].lever), r, 4),
    },
    module: CAUSES[cause].module,
  };
}

const sig = s => `${s.cause}|${s.series}|${s.cut}`;
let CACHE = null;
/** All COUNT scenarios: 4 per cause, deterministic, distinct. */
export function scenarios() {
  if (CACHE) return CACHE;
  const out = [], seen = new Set();
  for (let i = 0, slot = 0; out.length < COUNT && slot < COUNT * 4; slot++) {
    const s = build(slot);
    if (!s || seen.has(sig(s))) continue;
    // keep the cause rotation: slot k of cause c only fills that cause's quota
    if (out.filter(x => x.cause === s.cause).length >= COUNT / CAUSE_ORDER.length) continue;
    seen.add(sig(s));
    s.id = `f${i}`; s.index = i; i++;
    out.push(s);
  }
  CACHE = out;
  return out;
}
export const scenario = i => scenarios()[((i % COUNT) + COUNT) % COUNT];

// ── Grading (pure) ──────────────────────────────────────────────────────────
export const QUESTIONS = ['cause', 'where', 'lever'];
export function grade(sc, answers = {}) {
  const per = Object.fromEntries(QUESTIONS.map(q => [q, answers[q] != null && answers[q] === sc.answer[q]]));
  const right = QUESTIONS.filter(q => per[q]).length;
  return { per, right, total: QUESTIONS.length, correct: right === QUESTIONS.length };
}

// ── Explanation text (numbers from the scenario) ────────────────────────────
const P = v => `${(v * 100).toFixed(1)}%`;
const N = v => Math.round(v).toString();
export function explain(sc) {
  const i = sc.info, b = sc.before, a = sc.after;
  const tail = sc.metric === 'absBias'
    ? `Cumulative error (|bias|) falls from ${P(Math.abs(b.bias))} to ${P(Math.abs(a.bias))}; monthly WMAPE goes from ${P(b.wmape)} to ${P(a.wmape)}.`
    : `WMAPE falls from ${P(b.wmape)} to ${P(a.wmape)} and bias from ${P(b.bias)} to ${P(a.bias)}.`;
  const why = {
    outlier: () => `${L(i.s)} was recorded as ${i.keyed} against a normal ${i.was}${i.factor === 0 ? ' — a month loaded as zero' : ` — a ×${i.factor} keying error`}. With cleansing off, the model treated it as real demand, so its most recent level is ${i.factor === 0 ? 'dragged down' : 'pulled up'} and every forecast month inherits it. The rolling band flags it at once (a spike cannot widen its own band).`,
    promo: () => `${L(i.p)} is a planned promotion month. The model only sees history, so the lift is averaged into a flat level: under-forecast in the promo month, slight over-forecast elsewhere. The causal model knows the calendar in advance.`,
    break: () => `From ${L(i.at)} demand moved to about ${Math.round(i.f * 100)}% of its old level and stayed there. A ${sc.setup.model.startsWith('Moving') ? '12-month window' : 'smoothing constant of 0.1'} keeps averaging the old regime, so the forecast lags the new level in every month. Restarting at the break (or a responsive α) follows the new level.`,
    season: () => i.flat
      ? `The series is seasonal (detrended ACF at lag 12 = ${(sc.profile.seasonality.acf ?? 0).toFixed(2)}), but the model is flat: it cannot know the peak is coming, so the miss is biggest at ${L(sc.cut + i.worst)}. A seasonal model fixes the shape.`
      : `The series has no real seasonality (lag-12 ACF ${(sc.profile.seasonality.acf ?? 0).toFixed(2)}), yet a seasonal model with γ = ${sc.setup.model.match(/γ = ([\d.]+)/)?.[1]} turned last year’s noise into a “pattern” and repeats it — worst at ${L(sc.cut + i.worst)}. A level model is right for a flat series.`,
    override: () => `The final forecast is ${P(sc.finalVsStat)} ${sc.finalVsStat >= 0 ? 'above' : 'below'} the statistical one, and the error has the same sign every month: tracking signal ${b.trackingSignal.toFixed(1)} (|TS| > 4 is the usual alarm). That is bias, not noise — the override destroyed value (negative FVA).`,
    npi: () => `Only ${i.m0} months of history, all on the launch ramp. ${sc.setup.model.startsWith('Naïve') ? 'Naïve repeats the last month' : 'A 3-month average lags the ramp'}, so the forecast stays flat while demand keeps climbing. A like item’s curve, scaled to the first ${i.m0} months (×${i.ratio.toFixed(2)}), carries the shape.`,
    intermittent: () => {
      const rk = i.ranking.map(x => `${MODELS[x.n].label} ${P(x.w)} / ${P(x.c)}`).join('; ');
      return `${i.demandClass === "intermittent" ? "An" : "A"} ${i.demandClass} series (ADI ${i.adi.toFixed(2)}): ${i.zeros} of the ${H} scored months had no demand. Best fit was ranked on period WMAPE. A forecast of zero can never score worse than 100% on it, while any positive forecast on a lumpy series easily does — so the ranking favours whichever model sat at or near zero in the backtest windows: ${MODELS[i.chosen].label}. Backtest WMAPE / cumulative error: ${rk}. Ranked on cumulative error — the rule the engine’s segmentation assigns to intermittent demand — ${MODELS[i.fixModel].label} wins. Its monthly WMAPE can still look poor: for lumpy parts the question is whether the total over the lead time is covered.`;
    },
    lag: () => `Demand stepped to ~${Math.round(i.f * 100)}% of its level in ${L(i.d)}. The plan used the version with data through ${L(sc.cut - 1 - i.s)} — made before or just at the step — instead of the latest one. The newer versions had already moved (α re-tuned from ${i.oldAlpha} to ${i.newAlpha}). Same model, wrong version.`,
    mix: () => `From ${L(i.at)}, ${Math.round(i.frac * 100)}% of ${i.src}’s volume moved to ${i.dst}. The item forecast itself is fine (item WMAPE ${P(i.itemWmape)}), but the split uses the all-history mix (${P(i.staleShare)} for this leaf) instead of the current one (${P(i.freshShare)}).`,
    fence: () => `The planner’s +${i.U} in ${L(sc.cut + i.i0)} was right — the order shipped — but that month sits in the ${i.zone} zone, so the fence ${i.zone === 'frozen' ? 'rejected the change outright' : `capped it at ±${FENCE.tolerance * 100}%`}. The plan of record kept ${N(sc.forecast[i.i0])} instead of ${N(sc.fixed[i.i0])}.`,
  }[sc.cause]();
  return `${why} <strong>Fix:</strong> ${sc.fixLabel}. ${tail}`;
}

/** Numbers the page's static text quotes. */
export function FACTS() {
  const all = scenarios();
  return {
    count: all.length,
    perCause: Object.fromEntries(CAUSE_ORDER.map(c => [c, all.filter(s => s.cause === c).length])),
    minGain: Math.min(...all.map(s => s.gain)),
    meanGain: mean(all.map(s => s.gain)),
  };
}
