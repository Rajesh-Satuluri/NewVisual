// dp-ml.js — the ML forecasting run the ML pages drive (step 2.9).
//
//   runML(panel, config) → result with a trace, like runForecast and the
//   Supply solver: features → train (per step) → backtest → forecast →
//   importance → decomposition of one focus series.
import { prepare, trainSteps, forecastDirect, forecastRecursive, forecastHybrid, backtestStrategy } from './dp/ml/strategy.js';
import { DEFAULT_SPEC } from './dp/ml/features.js';
import { GBM_DEFAULTS } from './dp/ml/gbm.js';
import { driverImportance, decomposeForecast } from './dp/ml/explain.js';
import { round } from './dp/util.js';

export const ML_DEFAULTS = {
  strategy: 'direct',        // direct | recursive | hybrid
  cutoff: 3,                 // hybrid: direct up to this step
  H: 6,                      // forecast horizon (months)
  backtestCut: 42,           // holdout origin for the backtest
  encoding: 'onehot',        // flag | onehot | triangular
  objective: 'tweedie',      // tweedie | regression | poisson
  rounds: GBM_DEFAULTS.rounds,
  focus: 'KIDS-BIKE@N1',     // series to decompose
};

export const ML_EVENTS = ['start', 'features', 'train', 'backtest', 'forecast', 'importance', 'decompose', 'end'];

export function runML(panel, config = {}) {
  const cfg = { ...ML_DEFAULTS, ...config };
  const trace = []; let step = 0;
  const ev = (type, data = {}) => trace.push({ ...data, step: ++step, type });
  const spec = { ...DEFAULT_SPEC, encoding: cfg.encoding };
  const gbm = { objective: cfg.objective, rounds: cfg.rounds };
  ev('start', { series: panel.series.length, history: panel.history, strategy: cfg.strategy, H: cfg.H, objective: cfg.objective, encoding: cfg.encoding });

  // Backtest first (train on history up to the cut, score the next H months).
  const bt = backtestStrategy(panel.series, cfg.strategy, { cut: cfg.backtestCut, H: cfg.H, cutoff: cfg.cutoff, spec, gbm });
  ev('backtest', { cut: panel.labels[cfg.backtestCut], wmape: round(bt.wmape), byStep: bt.byStep.map(b => ({ step: b.step, wmape: round(b.wmape) })) });

  // Train on the full history and forecast.
  const prepared = prepare(panel.series);
  const steps = cfg.strategy === 'recursive' ? [1] : cfg.strategy === 'hybrid' ? Array.from({ length: Math.min(cfg.cutoff, cfg.H) }, (_, i) => i + 1) : Array.from({ length: cfg.H }, (_, i) => i + 1);
  const bundle = trainSteps(prepared, steps, { spec, gbm });
  const first = bundle.models[steps[0]];
  ev('features', { count: first.names.length, names: first.names, encoding: cfg.encoding });
  for (const h of steps) {
    const m = bundle.models[h];
    ev('train', { modelStep: h, rows: m.rows, trees: m.trees.length, lossStart: round(m.lossHistory[0]), lossEnd: round(m.lossHistory.at(-1)) });
  }
  const forecasts = Object.fromEntries(prepared.map(p => [p.id,
    cfg.strategy === 'direct' ? forecastDirect(bundle, p, cfg.H) : cfg.strategy === 'recursive' ? forecastRecursive(bundle, p, cfg.H) : forecastHybrid(bundle, p, cfg.H, cfg.cutoff)]));
  ev('forecast', { from: panel.labels[panel.history], months: cfg.H, total: round(Object.values(forecasts).flat().reduce((a, b) => a + b, 0), 1) });

  const imp = { gain: driverImportance(first, 'gain'), split: driverImportance(first, 'split') };
  ev('importance', { modelStep: steps[0], buckets: imp.gain.buckets.map(b => ({ bucket: b.bucket, share: round(b.share) })), top: imp.gain.features.slice(0, 5).map(f => ({ name: f.name, share: round(f.share) })) });

  let decomposition = null;
  const focus = prepared.find(p => p.id === cfg.focus);
  if (focus && cfg.strategy === 'direct') {
    decomposition = decomposeForecast(bundle, prepared, focus, steps);
    ev('decompose', { series: cfg.focus, steps: decomposition.map(d => ({ step: d.step, prediction: round(d.shap.prediction, 2), base: round(d.shap.base, 2), shap: Object.fromEntries(d.shap.contributions.map(c => [c.group, round(c.value, 2)])), stepwise: { baseline: round(d.stepwise.baseline, 2), ...Object.fromEntries(d.stepwise.steps.map(s => [s.driver, round(s.delta, 2)])) } })) });
  }
  ev('end', { backtestWmape: round(bt.wmape), modelsTrained: steps.length });
  return { config: cfg, backtest: bt, bundle, forecasts, importance: imp, decomposition, trace };
}
