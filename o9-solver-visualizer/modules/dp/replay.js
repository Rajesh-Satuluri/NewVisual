// dp/replay.js — Forecast Replay (Phase 6 playground page).
//
// Step through one real run of the Demand Planning engine (sim/dp-engine.js
// runForecast) one trace event at a time: load → cleanse → profile/segment →
// rule → backtest → best fit → forecast → split to children → lag accuracy →
// FVA → consensus → roll-up. Every frame is one event of plan.trace, in the
// engine's order; what the canvases draw at a frame is derived from the trace
// up to that event (deriveState) plus the per-group results the event refers
// to (history, fitted values, planner inputs). Nothing is scripted.
//
// Two things on this page are not in the engine's trace and are labelled as
// such: (1) the backtest overlay re-runs sim/dp/backtest.js rollingOrigin with
// the event's own settings to draw the forecasts behind the score (the test
// checks it reproduces every traced score), and (2) the time fence at the
// consensus stage applies sim/dp/consensus.js applyTimeFence to the engine's
// stat and consensus horizons — the engine itself does not run a fence.
import { clear, drawLineChart, drawBars, drawGroupedBars, drawScatter, drawWaterfall, drawTree, drawLegend, canvasPoint, DPV, SERIES_COLORS, fmt, pct } from '../../components/dp-viz.js';
import { runForecast } from '../../sim/dp-engine.js';
import { DATASET, OUTLIER } from '../../sim/dp/series.js';
import { rollingOrigin } from '../../sim/dp/backtest.js';
import { applyTimeFence } from '../../sim/dp/consensus.js';
import { DEMAND_CLASS_CUTS, VARIABILITY_CUTS, VOLUME_CUTS } from '../../sim/dp/segmentation.js';
import { getRun, C } from './shared.js';
import { describe } from './data-foundation.js';
import { POLICY } from './time-fence.js';

// ── Runs ────────────────────────────────────────────────────────────────────
export const RUNS = [
  { value: 'default', label: 'Default data · 36 months of history' },
  { value: 'short', label: 'History cut at 28 months · E-KIT 4 months after launch' },
];
export const SHORT_MONTHS = 28;

/** The dataset behind a run: the default, or every series cut to SHORT_MONTHS months. */
export function datasetFor(kind = 'default') {
  if (kind !== 'short') return DATASET;
  return { ...DATASET, history: SHORT_MONTHS, series: DATASET.series.map(s => ({ ...s, history: s.history.slice(0, SHORT_MONTHS), firstSale: s.history.slice(0, SHORT_MONTHS).findIndex(v => v > 0) })) };
}
const RUN_CACHE = new Map();
/** { run, ds } for a run kind. The default is the shared engine run every DP module uses. */
export function replayRun(kind = 'default') {
  if (!RUN_CACHE.has(kind)) {
    const ds = datasetFor(kind);
    RUN_CACHE.set(kind, { kind, ds, run: kind === 'default' ? getRun() : runForecast(ds) });
  }
  return RUN_CACHE.get(kind);
}

// ── Stages ──────────────────────────────────────────────────────────────────
export const STAGES = [
  { id: 'setup', label: 'Load', types: ['start', 'aggregate'], href: 'dp-data-foundation', learn: 'Data foundation' },
  { id: 'cleanse', label: 'Cleanse', types: ['cleanse', 'cleanse-skip'], href: 'dp-outliers', learn: 'Outliers & cleansing' },
  { id: 'segment', label: 'Profile', types: ['segment'], href: 'dp-segmentation', learn: 'Segmentation' },
  { id: 'rule', label: 'Rule', types: ['rule'], href: 'dp-model-types', learn: 'Model types' },
  { id: 'backtest', label: 'Backtest', types: ['backtest'], href: 'dp-backtesting', learn: 'Backtesting' },
  { id: 'bestfit', label: 'Best fit', types: ['best-fit'], href: 'dp-best-fit', learn: 'Best-fit selection' },
  { id: 'forecast', label: 'Forecast', types: ['forecast'], href: 'dp-best-fit', learn: 'Best-fit selection' },
  { id: 'split', label: 'Split', types: ['disaggregate'], href: 'dp-disaggregation', learn: 'Disaggregation' },
  { id: 'lag', label: 'Lag acc.', types: ['lag-accuracy'], href: 'dp-lag-accuracy', learn: 'Lag accuracy' },
  { id: 'fva', label: 'FVA', types: ['fva'], href: 'dp-fva', learn: 'Forecast value added' },
  { id: 'consensus', label: 'Consensus', types: ['consensus'], href: 'dp-consensus', learn: 'Consensus' },
  { id: 'rollup', label: 'Roll-up', types: ['rollup', 'end'], href: 'dp-top-down-bottom-up', learn: 'Top-down / bottom-up' },
];
const STAGE_OF = Object.fromEntries(STAGES.flatMap(s => s.types.map(t => [t, s.id])));
export const stageOf = e => (e ? STAGE_OF[e.type] : null);
export const stageIndex = id => STAGES.findIndex(s => s.id === id);

export const SHORT = { naive: 'Naïve', seasonalNaive: 'Seas. naïve', ses: 'SES', holt: 'Holt', holtWinters: 'HW add.', holtWintersMult: 'HW mult.', movingAverage: 'Mov. avg', arima: 'ARIMA', croston: 'Croston', causal: 'Causal', ensemble: 'Ensemble' };
const SIMPLE = new Set(['naive', 'seasonalNaive', 'movingAverage', 'ses']);
const COMPLEX = new Set(['holtWinters', 'holtWintersMult', 'arima', 'causal', 'holt']);
const short = name => SHORT[name] || name;
const nice = key => String(key).replace('@', ' @ ');

// ── Frames and state ───────────────────────────────────────────────────────
/** Frames = indices into run.trace, in engine order. A series filter keeps that series' events plus the global ones. */
export function framesFor(run, filter = 'all') {
  const out = [];
  run.trace.forEach((e, i) => { if (filter === 'all' || !e.group || e.group === filter) out.push(i); });
  return out;
}

const emptyGroup = () => ({ cleanse: [], skipped: null, segment: null, rule: null, backtests: [], bestFit: null, forecast: null, disaggregate: null, lag: null, fva: null, consensus: null });

/** Everything the replay knows after trace event `idx` (0-based), folded from the trace alone. */
export function deriveState(run, idx) {
  const tr = run.trace, upto = Math.max(0, Math.min(idx, tr.length - 1));
  const st = { idx: upto, event: tr[upto], stage: stageOf(tr[upto]), groups: {}, start: null, aggregate: null, rollup: null, end: null, lastGroup: null };
  const G = k => (st.groups[k] ||= emptyGroup());
  for (let i = 0; i <= upto; i++) {
    const e = tr[i];
    if (e.group) st.lastGroup = e.group;
    switch (e.type) {
      case 'start': st.start = e; break;
      case 'aggregate': st.aggregate = e; break;
      case 'cleanse': G(e.group).cleanse.push(e); break;
      case 'cleanse-skip': G(e.group).skipped = e; break;
      case 'segment': G(e.group).segment = e; break;
      case 'rule': G(e.group).rule = e; break;
      case 'backtest': G(e.group).backtests.push(e); break;
      case 'best-fit': G(e.group).bestFit = e; break;
      case 'forecast': G(e.group).forecast = e; break;
      case 'disaggregate': G(e.group).disaggregate = e; break;
      case 'lag-accuracy': G(e.group).lag = e; break;
      case 'fva': G(e.group).fva = e; break;
      case 'consensus': G(e.group).consensus = e; break;
      case 'rollup': st.rollup = e; break;
      case 'end': st.end = e; break;
      default: break;
    }
  }
  return st;
}
export const groupState = (st, key) => st.groups[key] || emptyGroup();

/** The series the canvases follow at a frame: the event's own, else the filter's, else the last one seen, else the first. */
export function focusOf(run, st, filter = 'all') {
  if (st.event?.group) return st.event.group;
  if (filter !== 'all') return filter;
  return st.lastGroup || run.groups[0].key;
}

/** History with the traced corrections applied (equals the engine's cleansed series once all cleanse events are in). */
export function cleansedFromTrace(g, gs) {
  const y = [...g.history];
  for (const c of gs.cleanse) y[c.t] = c.to;
  return y;
}

// ── Engine re-runs shown alongside the trace ───────────────────────────────
const BT_CACHE = new Map();
/** The rolling-origin backtest behind a traced score (same series, model, fixed params, origins and h). */
export function backtestRuns(run, key, model) {
  const ck = `${run.trace.length}|${run.history}|${key}|${model}|${run.groups.length}|${run.groups[0].history.length}`;
  if (!BT_CACHE.has(ck)) {
    const g = run.groups.find(x => x.key === key);
    const y = g.cleansed.slice(g.offset);
    BT_CACHE.set(ck, rollingOrigin(y, model, g.fixedFor[model] || {}, { origins: run.config.backtest.origins, h: run.config.backtest.h }));
  }
  return BT_CACHE.get(ck);
}

/** The page's illustrative time fence: the stat horizon as the plan already sent to supply, the consensus as the proposed change. */
export function timeFence(g, policy = POLICY) {
  return applyTimeFence(g.forecast, g.consensus, policy);
}

// ── Plain-English narration ────────────────────────────────────────────────
const p1 = v => pct(v, 1);
const pts = v => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)} pts`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** { head, html } describing one trace event in plain English, with the reason behind it. */
export function explain(e, R) {
  const { run, ds } = R;
  const g = e.group ? run.groups.find(x => x.key === e.group) : null;
  const st = e.group ? deriveState(run, run.trace.indexOf(e)) : null;
  const gs = st ? groupState(st, e.group) : null;
  switch (e.type) {
    case 'start':
      return { head: 'Run starts', html: `The engine starts one statistical forecast run on <b>${e.leaves}</b> leaf series (item × location × channel) with <b>${e.history}</b> months of history and a <b>${e.horizon}</b>-month horizon. It will model at the <b>${esc(e.forecastLevel)}</b> level and log every decision to a trace — the frames you are stepping through.` };
    case 'aggregate': {
      const multi = e.groups.filter(x => x.members > 1);
      return { head: 'Aggregate to the forecast level', html: `Leaves are summed to <b>${esc(e.level)}</b>: <b>${e.groups.length}</b> series to forecast. ${multi.length ? `${multi.map(x => esc(nice(x.key))).join(' and ')} each sum ${multi[0].members} channel leaves — the model sees the smoother total and the forecast is split back to the channels later.` : 'Every series has a single leaf.'}` };
    }
    case 'cleanse': {
      const known = g && (g.drivers.promo[e.t] || g.drivers.holiday[e.t]);
      return { head: `Outlier corrected · ${nice(e.group)}`, html: `<b>${esc(e.label)}</b> was <b>${e.from}</b>, outside the rolling band (mean of the ±6 neighbouring months ± 3.5 standard deviations). It is ${known ? 'a known-cause month' : 'not a promo or holiday month'}, so the engine replaces it with the expected value <b>${e.to}</b> (${esc(e.method)}). Raw history is kept; the models train on the cleansed series.` };
    }
    case 'cleanse-skip':
      return { head: `Cleansing skipped · ${nice(e.group)}`, html: `No outlier correction here: ${esc(e.reason)}. Correcting the zeros or the order spikes of a sporadic part would invent a smooth demand that never existed.` };
    case 'segment':
      return { head: `Profile & segment · ${nice(e.group)}`, html: `Segment <b>${esc(e.segment)}</b>. ABC class <b>${e.abc}</b> (by volume share; A = the first ${VOLUME_CUTS.a * 100}%), variability <b>${e.variability}</b> (CoV ${fmt(e.cov, 2)}; X ≤ ${VARIABILITY_CUTS.x}), demand class <b>${esc(e.demandClass)}</b> (ADI ${fmt(e.adi, 2)} vs cut ${DEMAND_CLASS_CUTS.adi}, CV² ${fmt(e.cv2, 2)} vs cut ${DEMAND_CLASS_CUTS.cv2}), trend ${esc(e.trend)}, ${e.seasonal ? 'seasonal' : 'not seasonal'}, lifecycle <b>${esc(e.lifecycle)}</b>. The segment decides which models are even allowed to compete.` };
    case 'rule':
      return { head: `Rule → candidates · ${nice(e.group)}`, html: `${esc(e.rule)}. Candidates: <b>${e.candidates.map(short).join(', ')}</b>, scored on <b>${e.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'}</b>${e.metric === 'cumulative' ? ' — for a sporadic part, period WMAPE would reward forecasting zero' : ''}.` };
    case 'backtest': {
      if (e.eligible === false) return { head: `Backtest · ${short(e.model)} · ${nice(e.group)}`, html: `<b>${esc(e.label)}</b> cannot be backtested: ${esc(e.reason)}. It drops out of the tournament.` };
      const off = g ? g.offset : 0;
      const cuts = e.origins.map(c => ds.labels[off + c]).join(', ');
      return { head: `Backtest · ${short(e.model)} · ${nice(e.group)}`, html: `<b>${esc(e.label)}</b> is refitted on history ending before ${cuts} (${e.origins.length} origins), forecasts ${run.config.backtest.h} months ahead each time, and is compared with what actually happened: ${e.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'} <b>${p1(e.score)}</b>, bias ${pts(e.bias)} (${e.bias > 0 ? 'over' : 'under'}-forecast). The dashed lines on the chart are those backtest forecasts.` };
    }
    case 'best-fit': {
      if (e.fallback) return { head: `Fallback · ${nice(e.group)}`, html: `<b>No candidate could be backtested</b> (${esc(e.reason)}), so there is no tournament. The engine falls back to a <b>naïve</b> forecast and flags it. A real tool would reach for like-item or attribute-based NPI methods here; naïve is the honest minimum.` };
      const ok = gs.backtests.filter(b => b.eligible !== false);
      const ru = ok.find(b => b.model !== e.winner);
      const ens = e.ensemble ? ` The top-3 ensemble (${e.ensemble.members.map(short).join(' + ')}) scored ${p1(e.ensemble.score)} — ${e.ensemble.score < e.score ? 'better, but selection is set to “best”, so the single winner is kept' : 'worse than the winner'}.` : '';
      return { head: `Best fit · ${nice(e.group)}`, html: `Lowest ${e.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'} wins: <b>${esc(e.label)}</b> at <b>${p1(e.score)}</b>${ru ? `, ahead of ${esc(short(ru.model))} at ${p1(ru.score)}` : ''}. Its parameters are re-tuned on the full history (${esc(Object.entries(e.params).map(([k, v]) => `${k} ${Array.isArray(v) ? v.join('/') : v}`).join(', ') || 'none')}); the purple line is its in-sample fit.${ens}` };
    }
    case 'forecast': {
      const tot = e.values.reduce((a, b) => a + b, 0);
      return { head: `Forecast · ${nice(e.group)}`, html: `${e.model ? `<b>${esc(short(e.model))}</b>` : 'No model'} projects the next ${e.values.length} months: first month <b>${fmt(e.values[0], 1)}</b>, horizon total <b>${fmt(tot, 0)}</b>.${g && g.drivers.promo.some(v => v) ? ' Orange triangles mark planned promotions — the causal model lifts those months.' : ''}` };
    }
    case 'disaggregate':
      return { head: `Split to children · ${nice(e.group)}`, html: `The forecast is made on the ${nice(e.group)} total and split to its leaves by the last ${e.window} months’ mix: ${Object.entries(e.shares).map(([k, v]) => `<b>${esc(k.split('/')[1] || k)} ${pct(v, 1)}</b>`).join(', ')}. The children add back exactly to the parent (top-down, proportional).` };
    case 'lag-accuracy':
      return { head: `Accuracy by lag · ${nice(e.group)}`, html: `How accurate the winning model has been, cycle after cycle, at each lag: ${e.byLag.map(l => `L${l.lag} ${pct(l.wmape, 1)}`).join(' · ')}. Lag 1 is the forecast made one month before; supply usually cares about the lag of its lead time.` };
    case 'fva': {
      const by = Object.fromEntries(e.steps.map(s => [s.name, s]));
      const cs = by.stat.wmape - by.consensus.wmape;
      return { head: `Forecast value added · ${nice(e.group)}`, html: `Lag-1 WMAPE over ${esc(e.window.from)}–${esc(e.window.to)}: naïve <b>${p1(by.naive.wmape)}</b> → stat <b>${p1(by.stat.wmape)}</b> (${by.stat.fvaVsPrevious > 0 ? 'adds' : by.stat.fvaVsPrevious < 0 ? '<b>destroys</b>' : 'adds no'} value, ${pts(by.stat.fvaVsPrevious)}) → sales input ${p1(by.sales.wmape)} → consensus <b>${p1(by.consensus.wmape)}</b>. Consensus vs stat: ${pts(cs)} — ${cs > 0 ? 'the planners’ inputs helped' : 'the planners’ inputs made it worse than the statistical forecast'}.` };
    }
    case 'consensus': {
      const tf = g ? timeFence(g) : { events: [] };
      const w = e.weights;
      return { head: `Consensus · ${nice(e.group)}`, html: `Horizon consensus = ${Math.round(w.stat * 100)}% stat + ${Math.round(w.sales * 100)}% sales + ${Math.round(w.marketing * 100)}% marketing: <b>${fmt(e.total, 0)}</b> units vs stat <b>${fmt(e.statTotal, 0)}</b> (${pts(e.total / e.statTotal - 1).replace(' pts', '%')}). <i>Time fence (applied by this page, not the engine):</i> if the stat plan were already with supply, months 1–${POLICY.frozen} are frozen and months ${POLICY.frozen + 1}–${POLICY.slush} may move ±${POLICY.tolerance * 100}% — ${tf.events.length ? `${tf.events.length} month${tf.events.length > 1 ? 's' : ''} of the consensus change would be blocked or capped` : 'every change fits inside the fence'}.` };
    }
    case 'rollup':
      return { head: 'Roll-up', html: `Leaf forecasts are added up to every level of the hierarchy (${Object.entries(e.levels).map(([k, v]) => `${k} ${v}`).join(', ')}). Total statistical forecast for the horizon: <b>${fmt(e.total, 0)}</b> units — the same number whichever level you read it from.` };
    case 'end':
      return { head: 'Run complete', html: `Volume-weighted backtest WMAPE of the chosen models <b>${p1(e.backtestWmape)}</b>; stat vs naïve ${pts(e.statVsNaive)}; consensus vs stat ${pts(e.consensusVsStat)}${e.consensusVsStat < 0 ? ' — on balance the planners’ adjustments cost accuracy on this data' : ''}.` };
    default:
      return { head: e.type, html: esc(describe(e)) };
  }
}

// ── Key moments, found in the trace ────────────────────────────────────────
const L = (id, label) => ({ href: `#${id}`, label });
/** Notable frames found from the trace, each with the claim it makes and the module that teaches it. */
export function keyMoments(R) {
  const { run } = R, tr = run.trace, M = [];
  const at = (e, extra) => ({ idx: tr.indexOf(e), step: e.step, group: e.group || null, type: e.type, ...extra });
  const cl = tr.filter(e => e.type === 'cleanse');
  if (cl.length) {
    const big = cl.reduce((a, b) => (b.from / b.to > a.from / a.to ? b : a));
    M.push(at(big, { id: 'outlier-big', title: `Spike fixed: ${big.group.split('@')[0]} ${big.label}`, text: `${nice(big.group)} ${big.label}: ${big.from} → ${big.to}, a ×${(big.from / big.to).toFixed(1)} spike replaced by the expected value.`, links: [L('dp-outliers', 'Outliers')], claim: { from: big.from, to: big.to, t: big.t } }));
    const other = cl.find(e => e.group.split('@')[0] !== big.group.split('@')[0]);
    if (other) {
      const n = run.groups.find(g => g.key === other.group).history.length;
      const injected = other.group.startsWith(OUTLIER.item + '@') && other.t === OUTLIER.t;
      const where = other.t < 6 ? 'near the start of history, where the band only has later months to compare with' : other.t >= n - 6 ? 'near the end of history, where the band only has earlier months to compare with' : 'inside history';
      M.push(at(other, { id: 'outlier-edge', title: `${other.t < 6 || other.t >= n - 6 ? 'Edge flag' : 'Flag'}: ${other.group.split('@')[0]} ${other.label}`, text: `${nice(other.group)} ${other.label}: ${other.from} → ${other.to}. ${injected ? 'The injected data error.' : 'Not an injected error'} — month ${other.t + 1} of ${n}, ${where}. A flag to review, not to accept blindly.`, links: [L('dp-outliers', 'Outliers')], claim: { from: other.from, to: other.to, t: other.t, injected, months: n } }));
    }
  }
  const skip = tr.find(e => e.type === 'cleanse-skip');
  if (skip) {
    const seg = tr.find(e => e.type === 'segment' && e.group === skip.group), rule = tr.find(e => e.type === 'rule' && e.group === skip.group);
    M.push(at(skip, { id: 'intermittent', title: `Intermittent: ${skip.group.split('@')[0]}`, text: `${nice(skip.group)} sells in lumps (ADI ${fmt(seg.adi, 2)} > ${DEMAND_CLASS_CUTS.adi}): cleansing is skipped, Croston joins the candidates and the score switches to ${rule.metric} error.`, links: [L('dp-segmentation', 'Segmentation'), L('dp-demand-types', 'Demand types')], claim: { adi: seg.adi, metric: rule.metric, candidates: rule.candidates } }));
  }
  const bfs = tr.filter(e => e.type === 'best-fit' && !e.fallback);
  const ranked = e => tr.filter(b => b.type === 'backtest' && b.group === e.group && b.eligible !== false);
  const simple = bfs.find(e => SIMPLE.has(e.winner) && ranked(e).some(b => COMPLEX.has(b.model)));
  if (simple) {
    const cx = ranked(simple).find(b => COMPLEX.has(b.model));
    M.push(at(simple, { id: 'simple-wins', title: `Simple beats complex: ${simple.group.split('@')[0]}`, text: `${nice(simple.group)}: ${simple.label} (${p1(simple.score)}) beats ${cx.label} (${p1(cx.score)}) in the backtest. More parameters do not guarantee a better forecast.`, links: [L('dp-best-fit', 'Best fit'), L('dp-backtesting', 'Backtesting')], claim: { winner: simple.winner, score: simple.score, loser: cx.model, loserScore: cx.score } }));
  }
  if (bfs.length) {
    const margin = e => { const ru = ranked(e).find(b => b.model !== e.winner); return ru ? ru.score - e.score : -Infinity; };
    const wm = bfs.filter(e => e.metric === 'wmape');   // margins are only comparable on the same metric
    const wide = (wm.length ? wm : bfs).reduce((a, b) => (margin(b) > margin(a) ? b : a));
    const ru = ranked(wide).find(b => b.model !== wide.winner);
    M.push(at(wide, { id: 'clear-winner', title: `Clear winner: ${short(wide.winner)} on ${wide.group.split('@')[0]}`, text: `${nice(wide.group)}: ${wide.label} wins at ${p1(wide.score)} vs ${ru.label} at ${p1(ru.score)} — the widest WMAPE margin in the run.`, links: [L('dp-best-fit', 'Best fit'), ...(wide.winner === 'causal' ? [L('dp-causal', 'Causal models')] : [])], claim: { winner: wide.winner, score: wide.score, runnerUp: ru.model, runnerScore: ru.score } }));
  }
  const npiGroups = new Set(tr.filter(e => e.type === 'segment' && e.lifecycle === 'npi').map(e => e.group));
  const npiBt = tr.find(e => e.type === 'backtest' && npiGroups.has(e.group) && e.eligible !== false);
  if (npiBt) M.push(at(npiBt, { id: 'npi-backtest', title: `Short backtest: ${npiBt.group.split('@')[0]}`, text: `${nice(npiBt.group)} is a new product: modelled from its first sale, so the backtest origins sit at months ${npiBt.origins.join(', ')} of its own life.`, links: [L('dp-backtesting', 'Backtesting'), L('dp-npi-promo', 'NPI & promotions')], claim: { origins: npiBt.origins } }));
  const fb = tr.find(e => e.type === 'best-fit' && e.fallback);
  if (fb) M.push(at(fb, { id: 'fallback', title: `Naïve fallback: ${fb.group.split('@')[0]}`, text: `${nice(fb.group)}: no candidate had enough history to backtest, so the engine falls back to naïve and flags it.`, links: [L('dp-npi-promo', 'NPI & promotions'), L('dp-naive', 'Naïve')], claim: { fallback: fb.fallback } }));
  const dis = tr.find(e => e.type === 'disaggregate');
  if (dis) M.push(at(dis, { id: 'split', title: `Split to channels: ${dis.group.split('@')[0]}`, text: `${nice(dis.group)} is forecast on the total and split ${Object.entries(dis.shares).map(([k, v]) => `${k.split('/')[1]} ${pct(v, 0)}`).join(' / ')} by the last ${dis.window} months’ mix.`, links: [L('dp-disaggregation', 'Disaggregation'), L('dp-top-down-bottom-up', 'Top-down / bottom-up')], claim: { shares: dis.shares } }));
  const fv = tr.filter(e => e.type === 'fva');
  const step = (e, n) => e.steps.find(s => s.name === n);
  const statBad = fv.filter(e => step(e, 'stat').fvaVsPrevious < 0).sort((a, b) => step(a, 'stat').fvaVsPrevious - step(b, 'stat').fvaVsPrevious)[0];
  if (statBad) M.push(at(statBad, { id: 'stat-destroys', title: `Stat worse than naïve: ${statBad.group.split('@')[0]}`, text: `${nice(statBad.group)}: lag-1 WMAPE naïve ${p1(step(statBad, 'naive').wmape)} vs stat ${p1(step(statBad, 'stat').wmape)}. Counter-intuitive but honest: the model was picked on cumulative error, and month-by-month a sporadic part punishes any smooth forecast.`, links: [L('dp-fva', 'FVA'), L('dp-accuracy', 'Accuracy metrics')], claim: { naive: step(statBad, 'naive').wmape, stat: step(statBad, 'stat').wmape } }));
  if (fv.length) {
    const sales = fv.reduce((a, b) => (step(b, 'sales').fvaVsPrevious < step(a, 'sales').fvaVsPrevious ? b : a));
    M.push(at(sales, { id: 'sales-destroys', title: `Sales override hurts: ${sales.group.split('@')[0]}`, text: `${nice(sales.group)}: the sales input moves lag-1 WMAPE from ${p1(step(sales, 'stat').wmape)} (stat) to ${p1(step(sales, 'sales').wmape)} — ${pts(step(sales, 'sales').fvaVsPrevious)}, the worst touch in the run. Optimism bias in action.`, links: [L('dp-fva', 'FVA'), L('dp-judgment', 'Judgment & bias')], claim: { stat: step(sales, 'stat').wmape, sales: step(sales, 'sales').wmape } }));
    const cvs = e => step(e, 'stat').wmape - step(e, 'consensus').wmape;
    const best = fv.reduce((a, b) => (cvs(b) > cvs(a) ? b : a)), worst = fv.reduce((a, b) => (cvs(b) < cvs(a) ? b : a));
    if (cvs(best) > 0) M.push(at(best, { id: 'consensus-adds', title: `Consensus adds value: ${best.group.split('@')[0]}`, text: `${nice(best.group)}: consensus ${p1(step(best, 'consensus').wmape)} vs stat ${p1(step(best, 'stat').wmape)} (${pts(cvs(best))}).${run.groups.find(g => g.key === best.group).drivers.promo.some(v => v) ? ' Here the marketing input knew the promo calendar.' : ' The two planner streams, averaged in, pulled the forecast toward what happened.'}`, links: [L('dp-consensus', 'Consensus'), L('dp-fva', 'FVA')], claim: { stat: step(best, 'stat').wmape, consensus: step(best, 'consensus').wmape } }));
    if (cvs(worst) < 0) M.push(at(worst, { id: 'consensus-destroys', title: `Consensus destroys value: ${worst.group.split('@')[0]}`, text: `${nice(worst.group)}: consensus ${p1(step(worst, 'consensus').wmape)} vs stat ${p1(step(worst, 'stat').wmape)} (${pts(cvs(worst))}).${step(worst, 'sales').wmape > step(worst, 'stat').wmape ? ` A fixed ${Math.round(worst.window.weights.sales * 100)}% weight on a sales stream that scored ${p1(step(worst, 'sales').wmape)} drags a good statistical forecast down.` : ''}`, links: [L('dp-consensus', 'Consensus'), L('dp-fva', 'FVA')], claim: { stat: step(worst, 'stat').wmape, consensus: step(worst, 'consensus').wmape } }));
  }
  const fenced = tr.find(e => e.type === 'consensus' && timeFence(run.groups.find(g => g.key === e.group)).events.length);
  if (fenced) {
    const f = timeFence(run.groups.find(g => g.key === fenced.group));
    M.push(at(fenced, { id: 'time-fence', title: `Time fence bites: ${fenced.group.split('@')[0]}`, text: `${nice(fenced.group)}: ${f.events.length} month${f.events.length > 1 ? 's' : ''} of the consensus change fall inside the fence (${f.events.map(x => `M${x.t + 1} ${x.zone}`).join(', ')}) and would be held at, or capped near, the plan already with supply.`, links: [L('dp-time-fence', 'Time fences')], claim: { events: f.events } }));
  }
  return M;
}

// ── FACTS: every engine number the static text quotes ──────────────────────
export function FACTS(R = replayRun('default')) {
  const { run, ds } = R;
  const count = t => run.trace.filter(e => e.type === t).length;
  const kit = run.groups.filter(g => g.key.startsWith('E-KIT'));
  const S = replayRun('short');
  return {
    events: run.trace.length, groups: run.groups.length, leaves: ds.series.length,
    cleanses: count('cleanse'), backtests: count('backtest'),
    fallbacks: run.trace.filter(e => e.type === 'best-fit' && e.fallback).length,
    kitActiveMonths: Math.min(...kit.map(g => g.profile.activeMonths)),
    shortFallbacks: S.run.trace.filter(e => e.type === 'best-fit' && e.fallback).map(e => e.group),
    shortKitMonths: Math.min(...S.run.groups.filter(g => g.key.startsWith('E-KIT')).map(g => g.profile.activeMonths)),
    consensusVsStat: run.kpi.consensusVsStat,
    moments: keyMoments(R).length,
  };
}

// ── Drawing ────────────────────────────────────────────────────────────────
const idxOfLabel = (labels, l) => labels.indexOf(l);

/** First month shown on the main chart: everything early on, the last months + horizon from lag accuracy on. */
export function zoomStart(stage, N) {
  const si = stageIndex(stage);
  if (stage === 'rollup' || si < stageIndex('lag')) return 0;
  return Math.max(0, N - (stage === 'consensus' ? 12 : 15));
}
/** Shift chart data so month t0 becomes the first x position (series, windows and markers before it are clipped). */
export function zoomed(data, t0) {
  if (!t0) return data;
  return {
    labels: data.labels.slice(t0),
    series: data.series.map(s => { const f = s.from || 0, cut = Math.max(0, t0 - f); return { ...s, values: s.values.slice(cut), from: Math.max(0, f - t0) }; }).filter(s => s.values.length),
    windows: data.windows.filter(w => w.to >= t0).map(w => ({ ...w, from: Math.max(0, w.from - t0), to: w.to - t0 })),
    markers: data.markers.filter(m => m.t >= t0).map(m => ({ ...m, t: m.t - t0 })),
  };
}

function drawMain(ctx, R, st, key, ui) {
  const { run, ds } = R;
  clear(ctx);
  const W = ctx.canvas.width, Hc = ctx.canvas.height;
  const box = { x: 50, y: 40, w: W - 50 - 16, h: Hc - 40 - 28 };
  const H = run.horizon;
  ctx.font = 'bold 11px system-ui'; ctx.fillStyle = DPV.text; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  if (st.stage === 'rollup') {
    const tot = run.levels.total[0], N = tot.history.length;
    const res = drawLineChart(ctx, box, {
      labels: run.labels.slice(0, N + H), yLabel: 'units / month',
      windows: [{ from: N, to: N + H - 1, color: DPV.forecast, alpha: 0.05, label: 'horizon' }],
      series: [
        { values: tot.history, color: DPV.actual, width: 1.5 },
        { values: tot.forecast, from: N, color: DPV.forecast, width: 2.5 },
        { values: tot.consensus, from: N, color: DPV.good, width: 2, dash: [5, 3] },
      ],
      cursor: ui.hoverT,
    });
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('TOTAL — every leaf rolled up (bottom-up from the leaf forecasts)', 12, 16);
    drawLegend(ctx, 12, 30, [{ label: 'history', color: DPV.actual }, { label: 'stat forecast', color: DPV.forecast }, { label: 'consensus', color: DPV.good, dash: [5, 3] }]);
    return { res, key: 'TOTAL', g: null, N };
  }
  const g = run.groups.find(x => x.key === key), gs = groupState(st, key);
  const N = g.history.length, si = stageIndex(st.stage);
  const labels = run.labels.slice(0, N + H);
  const series = [], windows = [{ from: N, to: N + H - 1, color: DPV.forecast, alpha: 0.05, label: 'horizon' }], markers = [], legend = [];
  const showChildren = gs.disaggregate && si >= stageIndex('split');
  // children (history + split forecast)
  if (showChildren) {
    g.members.forEach((id, i) => {
      const leaf = ds.series.find(s => s.id === id), lf = run.leaves[id];
      const col = ['#60A5FA', '#FB923C', '#E879F9'][i % 3];
      const sel = ui.child == null || ui.child === id;
      series.push({ values: leaf.history, color: col, width: sel ? 1.4 : 0.8 });
      series.push({ values: gs.forecast ? gs.forecast.values.map(v => v * gs.disaggregate.shares[id]) : lf.forecast, from: N, color: col, width: sel ? 2 : 1, dash: [4, 3] });
      legend.push({ label: `${id.split('/')[1]} ${pct(gs.disaggregate.shares[id], 0)}`, color: col });
    });
  }
  series.push({ values: g.history, color: DPV.actual, width: 1.5, dots: true, dotR: 1.8 });
  legend.unshift({ label: 'raw history', color: DPV.actual });
  if (gs.cleanse.length) {
    series.push({ values: cleansedFromTrace(g, gs), color: DPV.cleansed, width: 1.8 });
    legend.push({ label: 'cleansed', color: DPV.cleansed });
    for (const c of gs.cleanse) { markers.push({ t: c.t, v: c.from, color: DPV.bad, label: `${c.label} ${c.from}` }); markers.push({ t: c.t, v: c.to, color: DPV.good, shape: 'dot' }); }
  }
  if (g.drivers.promo.some(v => v)) {
    g.drivers.promo.slice(0, N + H).forEach((p, t) => { if (p) markers.push({ t, v: 0, color: DPV.promo, shape: 'tri' }); });
    legend.push({ label: 'promo', color: DPV.promo, kind: 'dot' });
  }
  // backtest overlay
  const curBt = st.event.type === 'backtest' && st.event.group === key && st.event.eligible !== false ? st.event.model : null;
  const overlay = ui.model && gs.backtests.some(b => b.model === ui.model && b.eligible !== false) ? ui.model
    : curBt || (st.stage === 'bestfit' && gs.bestFit && !gs.bestFit.fallback && st.event.group === key ? gs.bestFit.winner : null);
  const okBt = gs.backtests.filter(b => b.eligible !== false);
  if (okBt.length && (si === stageIndex('backtest') || si === stageIndex('bestfit') || overlay)) {
    const cuts = okBt[0].origins;
    windows.push({ from: g.offset + cuts[0], to: N - 1, color: DPV.holdout, alpha: 0.1, label: `backtest · ${cuts.length} origins × ${run.config.backtest.h} mo` });
  }
  if (overlay) {
    const bt = backtestRuns(run, key, overlay);
    (bt?.runs || []).forEach((r, i) => series.push({ values: r.forecast, from: g.offset + r.cut, color: ['#FBBF24', '#FB923C', '#F472B6'][i % 3], width: 1.6, dash: [3, 3] }));
    legend.push({ label: `${short(overlay)} backtest forecasts`, color: DPV.holdout, dash: [3, 3] });
  }
  if (gs.bestFit && !gs.bestFit.fallback && g.fitted) {
    series.push({ values: g.fitted, from: g.offset, color: DPV.fitted, width: 1.3, dash: [6, 3] });
    legend.push({ label: `${short(gs.bestFit.winner)} fit`, color: DPV.fitted, dash: [6, 3] });
  }
  if (gs.forecast) {
    series.push({ values: gs.forecast.values, from: N, color: DPV.forecast, width: 2.6 });
    legend.push({ label: `stat forecast (${short(String(gs.forecast.model).replace(' (fallback)', ''))})`, color: DPV.forecast });
  }
  if (gs.fva && si >= stageIndex('fva')) {
    const a = idxOfLabel(run.labels, gs.fva.window.from), b = idxOfLabel(run.labels, gs.fva.window.to);
    if (a >= 0 && b >= 0) windows.push({ from: a, to: b, color: DPV.accent, alpha: 0.07, label: 'FVA window (lag 1)' });
  }
  let tf = null;
  if (gs.consensus) {
    series.push({ values: g.inputs.sales, from: N, color: DPV.warn, width: 1.2, dash: [2, 3] });
    series.push({ values: g.inputs.marketing, from: N, color: DPV.accent, width: 1.2, dash: [2, 3] });
    series.push({ values: g.consensus, from: N, color: DPV.good, width: 2.2 });
    legend.push({ label: 'sales', color: DPV.warn, dash: [2, 3] }, { label: 'marketing', color: DPV.accent, dash: [2, 3] }, { label: 'consensus', color: DPV.good });
    tf = timeFence(g);
    windows[0] = { ...windows[0], label: null };
    windows.push({ from: N, to: N + POLICY.frozen - 1, color: DPV.bad, alpha: 0.12, label: 'frozen' });
    windows.push({ from: N + POLICY.frozen, to: N + POLICY.slush - 1, color: DPV.warn, alpha: 0.08, label: 'slushy' });
    for (const ev of tf.events) markers.push({ t: N + ev.t, v: ev.to, color: DPV.bad, shape: 'ring' });
  }
  // From lag accuracy on, zoom to the recent months and the horizon so the forecast detail is readable.
  const t0 = zoomStart(st.stage, N);
  const z = zoomed({ labels, series, windows, markers }, t0);
  const res = drawLineChart(ctx, box, { ...z, cursor: ui.hoverT == null ? null : ui.hoverT - t0, yLabel: 'units / month', vlines: [{ t: N - t0, between: true, color: DPV.muted }] });
  ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const tag = gs.segment ? ` · ${gs.segment.segment}` : '';
  ctx.fillText(`${nice(key)}${tag}${gs.skipped ? ' · cleansing skipped' : ''}`, 12, 16);
  if (gs.bestFit) {
    ctx.textAlign = 'right'; ctx.fillStyle = gs.bestFit.fallback ? DPV.warn : DPV.forecast;
    ctx.fillText(gs.bestFit.fallback ? 'naïve FALLBACK' : `winner: ${short(gs.bestFit.winner)} · ${p1(gs.bestFit.score)}`, W - 14, 16);
  }
  drawLegend(ctx, 12, 30, legend.slice(0, 9), { gap: 12 });
  if (t0) { ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.fillText(`zoomed: ${run.labels[t0]} onwards`, W - 14, 30); }
  return { res, key, g, N, tf, t0 };
}

function sectionTitle(ctx, text, sub) {
  ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 12, 16);
  if (sub) { ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.fillText(sub, 12, 30); }
}

function hierarchyTree(run, st) {
  const groups = st.aggregate ? st.aggregate.groups : run.groups.map(g => ({ key: g.key, members: g.members.length }));
  const items = [...new Set(groups.map(x => x.key.split('@')[0]))];
  const vol = k => run.groups.find(g => g.key === k).history.reduce((a, b) => a + b, 0);
  return {
    label: 'TOTAL', value: groups.reduce((a, x) => a + vol(x.key), 0),
    children: items.map(it => ({
      label: it, value: groups.filter(x => x.key.startsWith(it + '@')).reduce((a, x) => a + vol(x.key), 0),
      children: groups.filter(x => x.key.startsWith(it + '@')).map(x => ({ label: x.key.split('@')[1].replace('DC-', ''), value: vol(x.key), highlight: x.members > 1 })),
    })),
  };
}

function drawStage(ctx, R, st, key, ui) {
  const { run } = R;
  clear(ctx);
  const W = ctx.canvas.width, Hc = ctx.canvas.height;
  const box = { x: 50, y: 44, w: W - 66, h: Hc - 44 - 26 };
  const gs = groupState(st, key), g = run.groups.find(x => x.key === key);
  const hit = { kind: null };
  switch (st.stage) {
    case 'setup': {
      sectionTitle(ctx, 'Hierarchy the engine forecasts on', 'total → item → item-location; value = history volume (36 or fewer months). Outlined nodes carry more than one channel leaf.');
      drawTree(ctx, { x: 14, y: 44, w: W - 28, h: Hc - 54 }, hierarchyTree(run, st), { nodeW: 92, nodeH: 32 });
      break;
    }
    case 'cleanse': {
      const all = Object.entries(st.groups).flatMap(([k, s]) => s.cleanse.map(c => ({ k, c })));
      sectionTitle(ctx, 'Every correction so far: raw vs corrected', all.length ? 'click a pair to jump to it' : 'no correction yet');
      if (all.length) {
        const r = drawGroupedBars(ctx, box, { labels: all.map(x => `${x.k.split('@')[0].replace('-BIKE', '')} ${x.k.split('@')[1].replace('DC-', '')} ${x.c.label}`), groups: [{ label: 'raw', values: all.map(x => x.c.from), color: DPV.bad }, { label: 'corrected', values: all.map(x => x.c.to), color: DPV.good }] });
        drawLegend(ctx, W - 190, 16, [{ label: 'raw', color: DPV.bad, kind: 'box' }, { label: 'corrected', color: DPV.good, kind: 'box' }]);
        Object.assign(hit, { kind: 'cleanse', slot: r.slot, x0: box.x, items: all });
      }
      if (gs.skipped) { ctx.fillStyle = DPV.warn; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'right'; ctx.fillText(`${nice(key)}: skipped (intermittent)`, W - 14, 30); }
      break;
    }
    case 'segment': {
      const pts2 = Object.entries(st.groups).filter(([, s]) => s.segment).map(([k, s]) => ({ x: s.segment.adi, y: s.segment.cv2, label: k === key || s.segment.adi > 1.15 || s.segment.cv2 > 0.3 ? k.replace('@DC-', ' ') : '', color: k === key ? DPV.accent : SERIES_COLORS[0], ring: k === key, key: k }));
      sectionTitle(ctx, 'Demand classification so far: ADI vs CV²', `dashed lines = the cuts (ADI ${DEMAND_CLASS_CUTS.adi}, CV² ${DEMAND_CLASS_CUTS.cv2}); pink = this series; click a point to jump to that series`);
      const r = drawScatter(ctx, { x: 50, y: 40, w: W - 160, h: Hc - 78 }, { points: pts2, xMin: 0.8, xMax: Math.max(3, ...pts2.map(p => p.x)), yMin: 0, yMax: 0.8, cutsX: [DEMAND_CLASS_CUTS.adi], cutsY: [DEMAND_CLASS_CUTS.cv2], xLabel: 'ADI (months between orders)', yLabel: 'CV²', xFmt: v => v.toFixed(1), yFmt: v => v.toFixed(1),
        quadrants: [{ x: 1.0, y: 0.32, text: 'smooth', color: DPV.good }, { x: 2.4, y: 0.32, text: 'intermittent', color: DPV.warn }, { x: 1.0, y: 0.7, text: 'erratic', color: DPV.muted }, { x: 2.4, y: 0.7, text: 'lumpy', color: DPV.bad }] });
      Object.assign(hit, { kind: 'scatter', r, pts: pts2 });
      break;
    }
    case 'rule': {
      sectionTitle(ctx, `Candidates for ${nice(key)}`, gs.rule ? gs.rule.rule : '');
      if (gs.rule) {
        const n = gs.rule.candidates.length, w = Math.min(130, (W - 40) / n - 10);
        gs.rule.candidates.forEach((c, i) => {
          const x = 20 + i * (w + 10), y = 70;
          ctx.fillStyle = DPV.panel; ctx.strokeStyle = SERIES_COLORS[i % SERIES_COLORS.length]; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 48, 8) : ctx.rect(x, y, w, 48); ctx.fill(); ctx.stroke();
          ctx.fillStyle = DPV.text; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(short(c), x + w / 2, y + 18);
          ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.fillText(c === 'naive' ? 'baseline' : 'candidate', x + w / 2, y + 34);
        });
        ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(`Scoring metric: ${gs.rule.metric === 'cumulative' ? 'cumulative error (sum of forecast vs sum of actual per origin)' : 'WMAPE over all backtest months'}`, 20, 150);
        ctx.fillText(`Backtest: ${run.config.backtest.origins} rolling origins × ${run.config.backtest.h} months ahead; parameters tuned in-sample at each origin.`, 20, 168);
      }
      break;
    }
    case 'backtest': case 'bestfit': case 'forecast': {
      const bts = gs.backtests;
      sectionTitle(ctx, `Backtest tournament · ${nice(key)}`, bts.length ? `${gs.rule?.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'} per candidate (lower wins) — click a bar to overlay its backtest forecasts` : 'waiting for the first backtest');
      if (bts.length) {
        const vals = bts.map(b => (b.eligible === false ? 0 : b.score));
        const sel = ui.model || (st.event.type === 'backtest' ? st.event.model : gs.bestFit?.winner);
        const r = drawBars(ctx, box, { labels: bts.map(b => short(b.model) + (b.eligible === false ? ' (n/a)' : '')), values: vals, yFmt: v => pct(v, 1), valueFmt: v => pct(v, 1),
          colorOf: (v, i) => (gs.bestFit && !gs.bestFit.fallback && bts[i].model === gs.bestFit.winner ? DPV.good : bts[i].eligible === false ? DPV.muted : SERIES_COLORS[1]),
          highlight: Math.max(-1, bts.findIndex(b => b.model === sel)) });
        Object.assign(hit, { kind: 'bars', r, models: bts.map(b => (b.eligible === false ? null : b.model)) });
        if (gs.bestFit?.ensemble) { ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'right'; ctx.fillText(`top-3 ensemble: ${p1(gs.bestFit.ensemble.score)}`, W - 14, 16); }
        if (gs.bestFit?.fallback) { ctx.fillStyle = DPV.warn; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('No candidate eligible → naïve fallback', W / 2, box.y + box.h / 2); }
      }
      break;
    }
    case 'split': {
      sectionTitle(ctx, `Top-down split · ${nice(key)}`, gs.disaggregate ? `horizon totals; edge % = ${gs.disaggregate.window}-month mix — click a child to highlight it` : '');
      if (gs.disaggregate && gs.forecast) {
        const tot = gs.forecast.values.reduce((a, b) => a + b, 0);
        const root = { label: nice(key), value: tot, children: Object.entries(gs.disaggregate.shares).map(([id, s]) => ({ label: id.split('/')[1], value: tot * s, share: s, highlight: ui.child === id, id })) };
        const r = drawTree(ctx, { x: 160, y: 50, w: W - 320, h: Hc - 64 }, root, { nodeW: 150, nodeH: 36 });
        Object.assign(hit, { kind: 'tree', r, nodes: root.children });
      }
      break;
    }
    case 'lag': {
      sectionTitle(ctx, `WMAPE by lag · ${nice(key)}`, 'error of the forecast made L months before each month, over the last cycles');
      if (gs.lag) drawBars(ctx, box, { labels: gs.lag.byLag.map(l => `lag ${l.lag} (n=${l.n})`), values: gs.lag.byLag.map(l => l.wmape), yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1), colorOf: (v, i) => (i === 0 ? DPV.forecast : SERIES_COLORS[2]) });
      break;
    }
    case 'fva': {
      sectionTitle(ctx, `Forecast value added · ${nice(key)}`, gs.fva ? `lag-1 WMAPE ${gs.fva.window.from}–${gs.fva.window.to}; green = step lowered the error, red = raised it` : '');
      if (gs.fva) {
        const s = gs.fva.steps;
        drawWaterfall(ctx, { ...box, w: box.w - 10 }, { mode: 'level', goodWhen: 'down', base: { label: 'Naïve', value: s[0].wmape }, steps: s.slice(1).map(x => ({ label: x.name === 'stat' ? 'Statistical' : x.name === 'sales' ? 'Sales input' : 'Consensus', value: x.wmape })), valueFmt: v => pct(v, 1), yFmt: v => pct(v, 0) });
      }
      break;
    }
    case 'consensus': {
      if (gs.consensus) {
        const tf = timeFence(g);
        sectionTitle(ctx, `Time fence on the consensus change · ${nice(key)}`, `change vs the stat plan already with supply, per month: asked by the consensus vs let through — frozen M1–M${POLICY.frozen}, ±${POLICY.tolerance * 100}% to M${POLICY.slush}`);
        const asked = g.consensus.map((v, i) => v - g.forecast[i]), allowed = tf.plan.map((v, i) => v - g.forecast[i]);
        const r = drawGroupedBars(ctx, box, { labels: g.forecast.map((_, i) => `M${i + 1}`), groups: [{ label: 'asked', values: asked, color: DPV.good }, { label: 'let through', values: allowed, color: DPV.warn }], yFmt: v => fmt(v, Math.abs(v) < 10 ? 1 : 0) });
        const slot = r.slot;
        [['FROZEN', 0, POLICY.frozen, DPV.bad], ['SLUSHY', POLICY.frozen, POLICY.slush, DPV.warn], ['LIQUID', POLICY.slush, 12, DPV.good]].forEach(([lab, a, b, col]) => {
          ctx.fillStyle = col; ctx.globalAlpha = 0.08; ctx.fillRect(box.x + a * slot, box.y, (b - a) * slot, box.h); ctx.globalAlpha = 1;
          ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'left'; ctx.fillText(lab, box.x + a * slot + 4, box.y + 10);
        });
        drawLegend(ctx, W - 230, 16, [{ label: 'asked', color: DPV.good, kind: 'box' }, { label: 'let through', color: DPV.warn, kind: 'box' }]);
      }
      break;
    }
    case 'rollup': {
      const lv = run.levels;
      const it = k => lv.item.find(x => x.key === k);
      const sumF = a => a.reduce((s, v) => s + v, 0);
      sectionTitle(ctx, 'Roll-up: horizon stat forecast by level', 'total → family → item (bottom-up sums of the leaf forecasts)');
      const root = { label: 'TOTAL', value: sumF(lv.total[0].forecast), children: lv.family.map(f => ({ label: f.key, value: sumF(f.forecast), children: lv.item.filter(i => i.members.every(m => f.members.includes(m))).map(i => ({ label: i.key, value: sumF(it(i.key).forecast) })) })) };
      drawTree(ctx, { x: 14, y: 46, w: W - 28, h: Hc - 58 }, root, { nodeW: 110, nodeH: 34 });
      break;
    }
    default: break;
  }
  return hit;
}

// ── Page ───────────────────────────────────────────────────────────────────
export function mount(container) {
  const F = FACTS();
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND · DEMAND PLANNING</div>
      <h1 class="module-title">Forecast Replay</h1>
      <p class="module-subtitle">Watch the statistical forecast engine work through the whole pipeline, one decision at a time: cleanse, profile and segment, pick candidates, backtest, choose the best fit, forecast, split to children, measure accuracy and FVA, build the consensus. Every frame is one event from a real run of the in-browser engine.</p>
    </div>
    <div class="scroll-content">
      <style>
        .fr-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 10px}
        .fr-bar select,.fr-bar input[type=range]{background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:4px 8px;max-width:100%}
        .fr-scrub{flex:1;min-width:160px}
        .fr-bar .ctrl-label{margin-left:0}
        .fr-stages{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}
        .fr-stage{border:1px solid var(--border);background:var(--bg2);color:var(--text3);border-radius:999px;padding:3px 9px;font-size:11px;cursor:pointer}
        .fr-stage.done{color:var(--text2)} .fr-stage.cur{background:var(--accent);border-color:var(--accent);color:#fff}
        .fr-now{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:10px 12px;margin:6px 0 10px;font-size:14px;line-height:1.5;color:var(--text);min-height:64px}
        .fr-now small{color:var(--text3);display:block;margin-bottom:3px;font-size:11px;letter-spacing:.04em;text-transform:uppercase}
        .fr-now a{color:var(--accent-text)}
        .fr-km{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:8px 0 12px}
        .fr-chips{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:0 0 10px}
        .fr-chips .ctrl-label{margin:0 4px 0 0}
        .fr-kchip{border:1px solid var(--border);background:var(--bg2);color:var(--text2);border-radius:8px;padding:3px 8px;font-size:11px;cursor:pointer;margin:2px}
        .fr-kchip:hover,.fr-kchip.on{border-color:var(--accent);color:var(--text)}
        .fr-kc{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--text2)}
        .fr-kc.on{border-color:var(--accent)}
        .fr-kc button{all:unset;cursor:pointer;color:var(--text);font-weight:600;font-size:13px;display:block;margin-bottom:3px}
        .fr-kc button:hover{color:var(--accent-text)}
        .fr-kc a{color:var(--accent-text);margin-right:8px;font-size:11px}
        .fr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}
        @media (max-width:600px){.fr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .fr-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 10px;min-width:0}
        .fr-kpi b{display:block;font-size:19px;color:var(--text)} .fr-kpi span{font-size:11px;color:var(--text3)}
        .fr-cols{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;align-items:start}
        @media (max-width:980px){.fr-cols{grid-template-columns:minmax(0,1fr)}}
        .fr-log{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:6px;font-size:12px;max-height:600px;overflow:auto}
        .fr-log div{padding:3px 5px;border-radius:6px;color:var(--text2);cursor:pointer;overflow-wrap:anywhere}
        .fr-log div.future{color:var(--text3)}
        .fr-log div.cur{background:var(--accent-lo);color:var(--text)}
        .fr-log div.km{border-left:3px solid var(--accent)}
        .fr-cap{font-size:12px;color:var(--text3);margin:4px 0 8px}
        .fr-read{font-size:12px;color:var(--text2);min-height:18px;margin:4px 0 10px}
      </style>

      <div class="fr-bar">
        <span class="ctrl-label">Run</span><select id="fr-run" aria-label="Run">${RUNS.map(r => `<option value="${r.value}">${r.label}</option>`).join('')}</select>
        <span class="ctrl-label">Series</span><select id="fr-filter" aria-label="Series filter"></select>
      </div>
      <div class="fr-bar">
        <button class="ctrl-btn" id="fr-reset" title="Back to the start">⏮</button>
        <button class="ctrl-btn" id="fr-back" title="Step back">◀</button>
        <button class="ctrl-btn" id="fr-play">▶ Play</button>
        <button class="ctrl-btn" id="fr-step" title="Step forward">▶|</button>
        <button class="ctrl-btn" id="fr-end" title="Jump to the finished run">⏭ End</button>
        <span class="ctrl-label">Speed</span><input type="range" id="fr-speed" aria-label="Speed, events per second" min="1" max="15" value="4" style="width:120px"><span class="ctrl-label"><b id="fr-speed-val">4</b> events/s</span>
      </div>
      <div class="fr-bar"><input type="range" class="fr-scrub" id="fr-scrub" aria-label="Replay position" min="0" value="0"><span id="fr-pos" class="ctrl-label"></span></div>
      <div class="fr-stages" id="fr-stages"></div>
      <div class="fr-now" id="fr-now"></div>

      <div class="fr-chips"><span class="ctrl-label">★ Key moments</span><span id="fr-kchips"></span></div>

      <div class="fr-cols">
        <div>
          <div class="canvas-wrap" style="margin:0">
            <canvas id="fr-main" width="820" height="330" style="width:100%;max-width:820px"></canvas>
          </div>
          <div class="fr-read" id="fr-read">Hover the chart for a month-by-month read-out.</div>
          <div class="fr-cap">Main chart: the series the current event is about, as the engine knows it at this frame — raw history (white), corrected months (red ring → green dot) and the cleansed line (blue), the backtest window and the forecasts behind each score (dashed amber), the winner’s in-sample fit (purple) and horizon forecast (teal), the channel split (thin coloured), the FVA window, and at the consensus stage the sales, marketing and consensus lines with the frozen/slushy zones. From the lag-accuracy stage on, the chart zooms to the last months and the horizon.</div>
          <div class="canvas-wrap" style="margin:0">
            <canvas id="fr-stage" width="820" height="240" style="width:100%;max-width:820px"></canvas>
          </div>
          <div class="fr-cap">Stage view: changes with the pipeline step — hierarchy, corrections, ADI/CV² classification, candidates, the backtest tournament, the split tree, accuracy by lag, the FVA waterfall, the time-fenced horizon and the roll-up. Bars, points and tree nodes are clickable.</div>
        </div>
        <div>
          <div class="section-desc" style="margin-bottom:6px">Decision log (click to jump; ▌ = key moment)</div>
          <div class="fr-log" id="fr-log" tabindex="0" role="region" aria-label="Decision log"></div>
        </div>
      </div>

      <div class="fr-kpis" id="fr-kpis"></div>
      <div class="section-desc" style="margin-top:8px">Key moments — found in this run’s trace, with the claim each one makes. Click a title to jump there; the links open the module that teaches it.</div>
      <div class="fr-km" id="fr-km"></div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>What you’re watching</h3>
        <p>One statistical forecast run of this tool’s engine on the illustrative bike data: ${F.leaves} leaf series aggregated to ${F.groups} item-location series, ${F.events} trace events. The order of the frames is the engine’s own order, and it is the logic of a forecast run: history must be cleansed before it is profiled, the profile decides which models may compete (<a href="#dp-segmentation">segmentation</a>), every candidate is scored out of sample (<a href="#dp-backtesting">backtesting</a>, ${F.backtests} backtests here) before one is chosen (<a href="#dp-best-fit">best fit</a>), and only then is the forecast split to the planning grain (<a href="#dp-disaggregation">disaggregation</a>), measured (<a href="#dp-lag-accuracy">lag accuracy</a>, <a href="#dp-fva">FVA</a>) and handed to people (<a href="#dp-consensus">consensus</a>).</p>
        <h3>Why it matters</h3>
        <p>In an interview, “how does a stat forecast get made?” is answered best as a sequence of decisions with a reason each. The replay gives you the reasons on real numbers: ${F.cleanses} outlier corrections and one cleansing skip for an intermittent part; simple models beating complex ones; a statistical forecast that loses to naïve month by month; planner inputs that add value on one series and destroy it on another. Across the whole run the consensus is ${F.consensusVsStat < 0 ? `slightly <b>worse</b> than the statistical forecast (${(F.consensusVsStat * 100).toFixed(2)} WMAPE points, volume-weighted)` : `better than the statistical forecast (+${(F.consensusVsStat * 100).toFixed(2)} pts)`} — which is exactly why FVA is measured.</p>
        <h3>Honest notes</h3>
        <p><b>Short-history fallback.</b> When no candidate has enough history to backtest, the engine forecasts naïve and flags it. On the default data this is <b>not triggered</b> (${F.fallbacks} fallbacks): even E-KIT, the newest product, has ${F.kitActiveMonths} months of sales, enough for the short backtest. Switch <b>Run</b> to “history cut at ${SHORT_MONTHS} months” and E-KIT has only ${F.shortKitMonths} months — both E-KIT series fall back (${F.shortFallbacks.length} fallback events), with their own key moment.</p>
        <p><b>Not in the engine’s trace, added by this page:</b> the dashed backtest forecasts are re-run with the same function and settings that produced each score, and the time fence at the consensus stage applies the <a href="#dp-time-fence">time-fence</a> rule (${POLICY.frozen} frozen months, ±${POLICY.tolerance * 100}% to month ${POLICY.slush}) as if the stat forecast were the plan already with supply. The engine is a teaching engine that follows standard demand-planning practice; it is not o9’s engine, and the data is invented.</p>
      </div>
    </div>
  </div>`;

  const $ = s => container.querySelector(s);
  const mainC = $('#fr-main'), stageC = $('#fr-stage');
  const mctx = mainC.getContext('2d'), sctx = stageC.getContext('2d');
  let R, frames, pos = 0, filter = 'all', playing = false, raf = null, lastTick = 0, alive = true;
  let ui = { hoverT: null, model: null, child: null }, moments = [], mainGeom = null, stageHit = { kind: null }, curState = null, curKey = null;

  function load(kind) {
    stop();
    R = replayRun(kind);
    moments = keyMoments(R);
    $('#fr-filter').innerHTML = `<option value="all">All series (${R.run.groups.length})</option>` + R.run.groups.map(g => `<option value="${g.key}">${nice(g.key)}</option>`).join('');
    filter = 'all'; $('#fr-filter').value = 'all';
    setFrames(0);
    $('#fr-km').innerHTML = moments.map((m, i) => `<div class="fr-kc" data-km="${i}"><button data-kmgo="${i}">${esc(m.title)}</button>${esc(m.text)}<div style="margin-top:4px">${m.links.map(l => `<a href="${l.href}">Learn: ${esc(l.label)} →</a>`).join('')}</div></div>`).join('');
    $('#fr-kchips').innerHTML = moments.map((m, i) => `<button class="fr-kchip" data-kmchip="${i}" title="${esc(m.text)}">${esc(m.title)}</button>`).join('');
    container.querySelectorAll('[data-kmgo],[data-kmchip]').forEach(b => b.addEventListener('click', () => jumpMoment(moments[+(b.dataset.kmgo ?? b.dataset.kmchip)])));
    render();
  }

  function setFrames(traceIdx) {
    frames = framesFor(R.run, filter);
    let p = frames.findIndex(i => i >= traceIdx);
    pos = p < 0 ? frames.length - 1 : p;
    $('#fr-scrub').max = String(frames.length - 1);
    const kmIdx = new Set(moments.map(m => m.idx));
    $('#fr-log').innerHTML = frames.map((i, k) => `<div data-pos="${k}" class="${kmIdx.has(i) ? 'km' : ''}">${R.run.trace[i].step}. ${esc(describe(R.run.trace[i]))}</div>`).join('');
    $('#fr-log').querySelectorAll('[data-pos]').forEach(el => el.addEventListener('click', () => { stop(); go(+el.dataset.pos); }));
  }

  function jumpMoment(m) {
    stop();
    if (!framesFor(R.run, filter).includes(m.idx)) { filter = 'all'; $('#fr-filter').value = 'all'; setFrames(m.idx); }
    go(frames.indexOf(m.idx));
  }

  function go(p) { pos = Math.max(0, Math.min(frames.length - 1, p)); ui.model = null; ui.child = null; render(); }

  function render() {
    if (!alive) return;
    const idx = frames[pos], run = R.run;
    const st = deriveState(run, idx), e = st.event, key = focusOf(run, st, filter);
    curState = st; curKey = key;
    $('#fr-scrub').value = String(pos);
    $('#fr-pos').textContent = `frame ${pos + 1} / ${frames.length} · trace step ${e.step} of ${run.trace.length}`;
    const stage = STAGES[stageIndex(st.stage)];
    const x = explain(e, R);
    const km = moments.find(m => m.idx === idx);
    $('#fr-now').innerHTML = `<small>${esc(stage.label)} · ${esc(e.type)}${km ? ' · ★ key moment' : ''}</small><b>${esc(x.head)}.</b> ${x.html}${km ? `<div style="margin-top:6px;color:var(--text2)">★ <b>${esc(km.title)}</b> — ${esc(km.text)} ${km.links.map(l => `<a href="${l.href}">${esc(l.label)} →</a>`).join(' ')}</div>` : ''} <a href="#${stage.href}">Learn: ${esc(stage.learn)} →</a>`;
    // stage chips
    const si = stageIndex(st.stage);
    $('#fr-stages').innerHTML = STAGES.map((s, i) => `<button class="fr-stage ${i < si ? 'done' : ''} ${i === si ? 'cur' : ''}" data-stage="${s.id}">${i + 1}. ${s.label}</button>`).join('');
    $('#fr-stages').querySelectorAll('[data-stage]').forEach(b => b.addEventListener('click', () => {
      stop();
      const s = STAGES[stageIndex(b.dataset.stage)];
      let p = frames.findIndex(i => s.types.includes(run.trace[i].type) && (!run.trace[i].group || run.trace[i].group === curKey));
      if (p < 0) p = frames.findIndex(i => s.types.includes(run.trace[i].type));
      if (p >= 0) go(p);
    }));
    // key moments highlight
    container.querySelectorAll('[data-km]').forEach(el => el.classList.toggle('on', moments[+el.dataset.km].idx === idx));
    container.querySelectorAll('[data-kmchip]').forEach(el => el.classList.toggle('on', moments[+el.dataset.kmchip].idx === idx));
    // KPIs
    const gsAll = Object.values(st.groups);
    const forecasted = gsAll.filter(s => s.forecast).length;
    const fixes = gsAll.reduce((a, s) => a + s.cleanse.length, 0);
    const cons = gsAll.filter(s => s.consensus);
    const cT = cons.reduce((a, s) => a + s.consensus.total, 0), sT = cons.reduce((a, s) => a + s.consensus.statTotal, 0);
    const fb = gsAll.filter(s => s.bestFit?.fallback).length;
    $('#fr-kpis').innerHTML = [
      ['Series forecast', `${forecasted} / ${run.groups.length}`, fb ? `${fb} on naïve fallback` : 'best fit chosen by backtest'],
      ['Outliers corrected', fixes, `${gsAll.filter(s => s.skipped).length} series skipped (intermittent)`],
      ['Backtests run', gsAll.reduce((a, s) => a + s.backtests.length, 0), `of ${run.trace.filter(t => t.type === 'backtest').length} in the run`],
      ['Consensus vs stat', cons.length ? `${cT >= sT ? '+' : ''}${fmt((cT / sT - 1) * 100, 1)}%` : '—', cons.length ? `${fmt(cT, 0)} vs ${fmt(sT, 0)} units, ${cons.length} series` : 'not reached yet'],
    ].map(([k, v, sub]) => `<div class="fr-kpi"><span>${k}</span><b>${v}</b><span>${sub}</span></div>`).join('');
    // log
    const log = $('#fr-log');
    log.querySelectorAll('[data-pos]').forEach(el => { const k = +el.dataset.pos; el.classList.toggle('cur', k === pos); el.classList.toggle('future', k > pos); });
    const cur = log.querySelector('.cur');
    if (cur) { const top = cur.offsetTop - log.offsetTop; if (top < log.scrollTop || top > log.scrollTop + log.clientHeight - 30) log.scrollTop = Math.max(0, top - log.clientHeight / 2); }
    drawAll();
    $('#fr-play').textContent = playing ? '⏸ Pause' : '▶ Play';
  }

  function drawAll() {
    mainGeom = drawMain(mctx, R, curState, curKey, ui);
    stageHit = drawStage(sctx, R, curState, curKey, ui);
  }

  function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = null; }
  function tick(t) {
    if (!playing || !alive) return;
    const rate = 1000 / +$('#fr-speed').value;
    if (t - lastTick >= rate) {
      lastTick = t;
      if (pos < frames.length - 1) { pos++; ui.model = null; ui.child = null; render(); } else { stop(); render(); return; }
    }
    raf = requestAnimationFrame(tick);
  }

  $('#fr-run').addEventListener('change', ev => load(ev.target.value));
  $('#fr-filter').addEventListener('change', ev => { stop(); const idx = frames[pos]; filter = ev.target.value; setFrames(idx); render(); });
  $('#fr-play').addEventListener('click', () => {
    if (playing) { stop(); render(); return; }
    if (pos >= frames.length - 1) pos = 0;
    playing = true; lastTick = 0; render(); raf = requestAnimationFrame(tick);
  });
  $('#fr-step').addEventListener('click', () => { stop(); go(pos + 1); });
  $('#fr-back').addEventListener('click', () => { stop(); go(pos - 1); });
  $('#fr-reset').addEventListener('click', () => { stop(); go(0); });
  $('#fr-end').addEventListener('click', () => { stop(); go(frames.length - 1); });
  $('#fr-scrub').addEventListener('input', ev => { stop(); go(+ev.target.value); });
  $('#fr-speed').addEventListener('input', ev => { $('#fr-speed-val').textContent = ev.target.value; });

  mainC.addEventListener('mousemove', ev => {
    if (!mainGeom?.res) return;
    const p = canvasPoint(mainC, ev);
    const t = mainGeom.res.tAt(p.x) + (mainGeom.t0 || 0);
    ui.hoverT = t;
    const run = R.run, N = mainGeom.N, lab = run.labels[t];
    let txt;
    if (!mainGeom.g) {
      const tot = run.levels.total[0];
      txt = t < N ? `${lab}: total history ${fmt(tot.history[t], 0)}` : `${lab}: stat ${fmt(tot.forecast[t - N], 0)} · consensus ${fmt(tot.consensus[t - N], 0)}`;
    } else {
      const g = mainGeom.g, gs = groupState(curState, curKey);
      if (t < N) {
        const cl = cleansedFromTrace(g, gs)[t];
        const fit = gs.bestFit && !gs.bestFit.fallback && g.fitted ? g.fitted[t - g.offset] : null;
        txt = `${lab}: raw ${fmt(g.history[t], 0)}${cl !== g.history[t] ? ` → cleansed ${fmt(cl, 0)}` : ''}${fit != null && Number.isFinite(fit) ? ` · fit ${fmt(fit, 1)}` : ''}${g.drivers.promo[t] ? ' · promo month' : ''}`;
      } else {
        const h = t - N;
        txt = `${lab} (M${h + 1}): ${gs.forecast ? `stat ${fmt(gs.forecast.values[h], 1)}` : 'no forecast yet'}${gs.consensus ? ` · sales ${fmt(g.inputs.sales[h], 1)} · marketing ${fmt(g.inputs.marketing[h], 1)} · consensus ${fmt(g.consensus[h], 1)}` : ''}${g.drivers.promo[t] ? ' · promo planned' : ''}`;
      }
    }
    $('#fr-read').textContent = txt;
    drawAll();
  });
  mainC.addEventListener('mouseleave', () => { ui.hoverT = null; drawAll(); });

  stageC.addEventListener('click', ev => {
    const p = canvasPoint(stageC, ev), h = stageHit;
    if (h.kind === 'bars') { const i = h.r.barAt(p.x); if (i >= 0 && h.models[i]) { ui.model = ui.model === h.models[i] ? null : h.models[i]; drawAll(); } }
    else if (h.kind === 'tree') {
      const n = h.nodes.find(nd => Math.abs(h.r.pos.get(nd) - p.x) < h.r.w / 2 && p.y > h.r.yAt(1) && p.y < h.r.yAt(1) + h.r.nodeH);
      if (n) { ui.child = ui.child === n.id ? null : n.id; drawAll(); }
    } else if (h.kind === 'scatter') {
      const i = h.r.nearest(p.x, p.y, 18);
      if (i >= 0) { const k = h.pts[i].key; const ti = R.run.trace.findIndex(e => e.type === 'segment' && e.group === k); const fp = frames.indexOf(ti); if (fp >= 0) { stop(); go(fp); } }
    } else if (h.kind === 'cleanse') {
      const i = Math.floor((p.x - h.x0) / h.slot);
      if (i >= 0 && i < h.items.length) { const ti = R.run.trace.indexOf(h.items[i].c); const fp = frames.indexOf(ti); if (fp >= 0) { stop(); go(fp); } }
    }
  });

  load('default');
  return () => { alive = false; stop(); };
}
