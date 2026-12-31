// dp-engine.js — the Demand Planning forecast pipeline (step 1.11).
//
//   runForecast(dataset, config) → plan
//
// Mirrors how an o9-style statistical forecast run flows, at a teaching grain:
//   1. aggregate leaves to the forecast (stat) level
//   2. cleanse history — outliers detected and corrected, known causes kept
//   3. segment — volume, variability, demand class, trend, seasonality, lifecycle
//   4. rule — candidate models and scoring metric by segment
//   5. backtest every candidate (rolling origin) and pick the best fit
//   6. forecast the horizon with the winner (or the ensemble)
//   7. disaggregate to leaves by mix % over the chosen window
//   8. versions → accuracy by lag; naïve → stat → sales → consensus → FVA
//   9. consensus forecast for the horizon
// Every decision is logged to plan.trace as { step, type, group, … } so a
// replay can step through it — the same contract as the Supply engine.
import { aggregate, mix, topDown, bottomUp, LEVELS, LEVEL_ORDER } from './dp/hierarchy.js';
import { cleanse } from './dp/outliers.js';
import { profile, abc } from './dp/segmentation.js';
import { candidatesFor, bestFit } from './dp/backtest.js';
import { fitModel } from './dp/models.js';
import { versions, atLag, lagAccuracy, fva, plannerInputs, weightedConsensus, weightsFromAccuracy } from './dp/consensus.js';
import { scorecard } from './dp/accuracy.js';
import { sum, round } from './dp/util.js';

export const DEFAULT_CONFIG = {
  forecastLevel: 'item-location',   // where the statistical forecast is made
  mixWindow: 12,                    // months used for the disaggregation mix ('all' = whole history)
  detector: 'rolling',              // outlier detector: rolling | zscore | iqr
  correction: 'expected',           // cap | expected | interpolate
  knownCauses: true,                // promo / holiday months are never "corrected"
  backtest: { h: 6, origins: 3 },   // rolling-origin backtest
  selection: 'best',                // best | ensemble | auto
  fvaMonths: 12,                    // months of lag-1 history for FVA and lag accuracy
  maxLag: 6,
  consensusWeights: { stat: 0.5, sales: 0.25, marketing: 0.25 },   // or 'accuracy'
};

export const EVENT_TYPES = ['start', 'aggregate', 'cleanse', 'cleanse-skip', 'segment', 'rule', 'backtest', 'best-fit', 'forecast', 'disaggregate', 'lag-accuracy', 'fva', 'consensus', 'rollup', 'end'];

/** Drivers of a group: promo if any member is on promo; price/holiday from the first member that has them. */
function groupDrivers(members) {
  const len = members[0].drivers.holiday.length;
  const promo = Array.from({ length: len }, (_, t) => (members.some(m => m.drivers.promo[t]) ? 1 : 0));
  const withPrice = members.find(m => m.drivers.price);
  return { promo, holiday: members[0].drivers.holiday, ...(withPrice ? { price: withPrice.drivers.price } : {}) };
}

export function runForecast(dataset, config = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...config, backtest: { ...DEFAULT_CONFIG.backtest, ...(config.backtest || {}) } };
  const H = dataset.horizon, N = dataset.history;
  const trace = [];
  let step = 0;
  const ev = (type, data = {}) => { trace.push({ ...data, step: ++step, type }); };
  ev('start', { forecastLevel: cfg.forecastLevel, leaves: dataset.series.length, history: N, horizon: H });

  // 1 · aggregate to the forecast level
  const leafById = Object.fromEntries(dataset.series.map(s => [s.id, s]));
  const raw = aggregate(dataset.series, cfg.forecastLevel);
  ev('aggregate', { level: cfg.forecastLevel, groups: raw.map(g => ({ key: g.key, members: g.members.length })) });

  // 2–3 · cleanse and profile each group
  const groups = raw.map(g => {
    const members = g.members.map(id => leafById[id]);
    const drivers = groupDrivers(members);
    const rawProfile = profile(g.history, { season: dataset.season });
    let cleansed = g.history, changes = [];
    if (rawProfile.demandClass === 'intermittent' || rawProfile.demandClass === 'lumpy' || rawProfile.lifecycle === 'no-sales') {
      ev('cleanse-skip', { group: g.key, reason: `${rawProfile.demandClass} demand — every order would look like an outlier` });
    } else {
      const skip = cfg.knownCauses ? drivers.promo.slice(0, N).map((p, t) => (p || drivers.holiday[t] ? 1 : 0)) : null;
      const r = cleanse(g.history, { detector: cfg.detector, correction: cfg.correction, ...(cfg.detector === 'rolling' ? { skip } : {}) });
      cleansed = r.corrected; changes = r.changes;
      for (const c of changes) ev('cleanse', { group: g.key, t: c.t, label: dataset.labels[c.t], from: c.from, to: c.to, method: `${cfg.detector}/${cfg.correction}` });
    }
    return { key: g.key, members: g.members, history: g.history, cleansed, changes, drivers, firstSale: g.history.findIndex(v => v > 0) };
  });
  const classes = abc(groups.map(g => ({ id: g.key, volume: sum(g.cleansed) })));
  for (const g of groups) {
    g.profile = profile(g.cleansed, { season: dataset.season });
    g.abc = classes[g.key].cls;
    const tags = [g.profile.demandClass, ...(g.profile.trend.flag ? [g.profile.trend.direction === 'up' ? 'trend↑' : 'trend↓'] : []), ...(g.profile.seasonality.flag ? ['seasonal'] : []), ...(g.profile.lifecycle === 'npi' ? ['NPI'] : [])];
    g.segment = `${g.abc}-${g.profile.variability} ${tags.join(' ')}`;
    ev('segment', { group: g.key, segment: g.segment, abc: g.abc, variability: g.profile.variability, cov: round(g.profile.cov), demandClass: g.profile.demandClass, adi: round(g.profile.adi), cv2: round(g.profile.cv2), trend: g.profile.trend.direction, seasonal: g.profile.seasonality.flag, lifecycle: g.profile.lifecycle });
  }

  // 4–6 · rule, backtest, best fit, forecast
  for (const g of groups) {
    const hasDrivers = g.drivers.promo.some(v => v);
    const rule = candidatesFor(g.profile, { hasDrivers });
    g.rule = rule;
    ev('rule', { group: g.key, rule: rule.rule, candidates: rule.candidates, metric: rule.metric });
    // A new product is modelled from its first sale (leading zeros are not demand).
    g.offset = g.profile.lifecycle === 'npi' ? g.firstSale : 0;
    const y = g.cleansed.slice(g.offset);
    const fixedFor = { causal: { drivers: Object.fromEntries(Object.entries(g.drivers).map(([k, d]) => [k, d.slice(g.offset)])) } };
    g.fixedFor = fixedFor;
    if (!rule.candidates.length) { g.forecast = Array(H).fill(0); g.chosen = null; ev('forecast', { group: g.key, model: null, values: g.forecast }); continue; }
    const bf = bestFit(y, rule.candidates, { fixedFor, h: cfg.backtest.h, origins: cfg.backtest.origins, horizon: H, metric: rule.metric, selection: cfg.selection });
    for (const r of bf.ranking) {
      ev('backtest', r.eligible
        ? { group: g.key, model: r.name, label: r.label, metric: rule.metric, score: round(r.score), wmape: round(r.wmape), cumulative: round(r.cumulative), bias: round(r.bias), origins: r.backtest.runs.map(x => x.cut) }
        : { group: g.key, model: r.name, label: r.label, eligible: false, reason: 'history too short for this model' });
    }
    g.ranking = bf.ranking.map(r => ({ name: r.name, label: r.label, eligible: r.eligible, score: r.score, wmape: r.wmape, cumulative: r.cumulative, bias: r.bias }));
    if (!bf.winner) {
      // Too little history to backtest any candidate (e.g. a product launched
      // a few months ago): fall back to a naïve forecast, flagged as such.
      const nv = y.length ? fitModel('naive', y, {}, H) : { forecast: Array(H).fill(0), fitted: [], params: {}, state: {} };
      g.winner = null; g.chosen = null; g.ensemble = null; g.fallback = 'naive';
      g.forecast = nv.forecast; g.fitted = nv.fitted; g.model = { name: 'naive', params: {}, state: {} };
      ev('best-fit', { group: g.key, winner: null, fallback: 'naive', reason: 'no candidate had enough history to backtest' });
      ev('forecast', { group: g.key, model: 'naive (fallback)', values: g.forecast.map(v => round(v, 2)) });
      continue;
    }
    g.winner = bf.winner; g.chosen = bf.chosen; g.ensemble = bf.ensemble && { members: bf.ensemble.members, score: bf.ensemble.score };
    g.forecast = bf.forecast; g.fitted = bf.fitted; g.model = { name: bf.model.name, params: bf.model.params, state: bf.model.state };
    ev('best-fit', { group: g.key, winner: bf.winner.name, label: bf.winner.label, score: round(bf.winner.score), metric: rule.metric, params: bf.winner.params.drivers ? { ...bf.winner.params, drivers: Object.keys(bf.winner.params.drivers) } : bf.winner.params, chosen: bf.chosen, ensemble: g.ensemble && { members: g.ensemble.members, score: round(g.ensemble.score) } });
    ev('forecast', { group: g.key, model: bf.chosen, values: g.forecast.map(v => round(v, 2)) });
  }

  // 7 · disaggregate to leaves
  const leaves = {};
  for (const g of groups) {
    const kids = g.members.map(id => ({ id, history: leafById[id].history }));
    const shares = kids.length === 1 ? { [kids[0].id]: 1 } : mix(kids, cfg.mixWindow);
    const split = topDown(g.forecast, shares);
    for (const id of g.members) leaves[id] = { group: g.key, share: shares[id], forecast: split[id] };
    if (kids.length > 1) ev('disaggregate', { group: g.key, window: cfg.mixWindow, shares: Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, round(v)])) });
  }

  // 8 · versions, lag accuracy and FVA (lag 1) over the last fvaMonths
  for (const g of groups) {
    if (!g.winner) continue;
    const y = g.cleansed.slice(g.offset), actualAll = g.history.slice(g.offset);
    const cycles = Math.min(cfg.fvaMonths, y.length - 2);
    if (cycles < 3) continue;
    const fixed = g.fixedFor[g.winner.name] || {};
    const vers = versions(y, g.winner.name, fixed, { cycles, h: cfg.maxLag });
    g.lagAccuracy = lagAccuracy(vers, actualAll, cfg.maxLag);
    ev('lag-accuracy', { group: g.key, byLag: g.lagAccuracy.map(l => ({ lag: l.lag, n: l.n, wmape: round(l.wmape) })) });
    // FVA window: targets whose lag-1 stat forecast exists.
    const targets = []; for (let t = y.length - cycles; t < y.length; t++) if (atLag(vers, t, 1) != null) targets.push(t);
    const actual = targets.map(t => actualAll[t]);
    const naive = targets.map(t => y[t - 1]);
    const stat = targets.map(t => atLag(vers, t, 1));
    const inputs = plannerInputs(stat, { promo: g.drivers.promo, offset: g.offset + targets[0], seed: 11 + groups.indexOf(g) });
    const weights = cfg.consensusWeights === 'accuracy' ? weightsFromAccuracy({ stat, ...inputs }, actual).weights : cfg.consensusWeights;
    const cons = weightedConsensus({ stat, ...inputs }, weights);
    g.fva = fva(actual, [
      { name: 'naive', forecast: naive }, { name: 'stat', forecast: stat },
      { name: 'sales', forecast: inputs.sales }, { name: 'consensus', forecast: cons.forecast },
    ]);
    g.fvaWindow = { from: dataset.labels[g.offset + targets[0]], to: dataset.labels[g.offset + targets[targets.length - 1]], weights: cons.weights };
    ev('fva', { group: g.key, window: g.fvaWindow, steps: g.fva.map(s => ({ name: s.name, wmape: round(s.wmape), fvaVsPrevious: round(s.fvaVsPrevious), addsValue: s.addsValue })) });
  }

  // 9 · consensus for the horizon (group level, split to leaves with the same mix)
  for (const g of groups) {
    const inputs = plannerInputs(g.forecast, { promo: g.drivers.promo, offset: N, seed: 101 + groups.indexOf(g) });
    const weights = cfg.consensusWeights === 'accuracy' && g.fvaWindow ? g.fvaWindow.weights : (cfg.consensusWeights === 'accuracy' ? DEFAULT_CONFIG.consensusWeights : cfg.consensusWeights);
    const cons = weightedConsensus({ stat: g.forecast, ...inputs }, weights);
    g.inputs = inputs; g.consensus = cons.forecast;
    for (const id of g.members) leaves[id].consensus = cons.forecast.map(v => v * leaves[id].share);
    ev('consensus', { group: g.key, weights: Object.fromEntries(Object.entries(cons.weights).map(([k, v]) => [k, round(v)])), total: round(sum(cons.forecast), 2), statTotal: round(sum(g.forecast), 2) });
  }

  // Roll leaves up to every level for reporting.
  const levels = {};
  for (const level of LEVEL_ORDER) {
    levels[level] = aggregate(dataset.series, level).map(a => {
      const f = bottomUp(Object.fromEntries(a.members.map(id => [id, leaves[id].forecast])));
      const c = bottomUp(Object.fromEntries(a.members.map(id => [id, leaves[id].consensus])));
      return { key: a.key, members: a.members, history: a.history, forecast: f, consensus: c };
    });
  }
  ev('rollup', { levels: Object.fromEntries(LEVEL_ORDER.map(l => [l, levels[l].length])), total: round(sum(levels.total[0].forecast), 2) });

  // KPIs: volume-weighted backtest error of the chosen models, and FVA of consensus over stat.
  const scored = groups.filter(g => g.winner);
  const vol = g => sum(g.cleansed);
  const kpi = {
    groups: groups.length,
    backtestWmape: sum(scored.map(g => g.winner.wmape * vol(g))) / sum(scored.map(vol)),
    statVsNaive: avgFva(groups, 'stat'),
    consensusVsStat: avgFva(groups, 'consensus', 'stat'),
    winners: Object.fromEntries(groups.map(g => [g.key, g.chosen])),
  };
  ev('end', { backtestWmape: round(kpi.backtestWmape), statVsNaive: round(kpi.statVsNaive), consensusVsStat: round(kpi.consensusVsStat) });
  return { config: cfg, labels: dataset.labels, history: N, horizon: H, groups, leaves, levels, trace, kpi };
}

/** Volume-weighted FVA of one step versus another (default: the step before it). */
function avgFva(groups, name, vs = null) {
  let num = 0, den = 0;
  for (const g of groups) {
    if (!g.fva) continue;
    const s = g.fva.find(x => x.name === name); if (!s) continue;
    const base = vs ? g.fva.find(x => x.name === vs) : g.fva[g.fva.indexOf(s) - 1];
    const w = sum(g.cleansed);
    num += (base.wmape - s.wmape) * w; den += w;
  }
  return den ? num / den : 0;
}

export { LEVELS, LEVEL_ORDER, scorecard };
