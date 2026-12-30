// horizons.js — multi-level, multi-horizon forecasting (step 2.5).
//
// The Guide's Multi-Level / Multi-Horizon framework: separate forecast
// iterations for the short, mid and long term, each at its own level and with
// its own strategy, then reconciled into one common forecast "based on the
// Horizon End value". That naive stitching can create jumps where one
// iteration hands over to the next — this module measures them.
//
// Default set-up on the panel (12-month horizon):
//   short  months 1–4   item × store   direct     (detail where execution needs it)
//   mid    months 5–8   item × region  hybrid     (split to stores by mix)
//   long   months 9–12  item           recursive  (split to stores by mix)
import { prepare, runStrategy } from './strategy.js';
import { mean, sum } from '../util.js';

export const PANEL_LEVELS = {
  store:  { label: 'Item × Store',  key: s => s.id },
  region: { label: 'Item × Region', key: s => `${s.item}@${s.region}` },
  item:   { label: 'Item',          key: s => s.item },
};

export const DEFAULT_ITERATIONS = [
  { name: 'short', level: 'store',  end: 4,  strategy: 'direct' },
  { name: 'mid',   level: 'region', end: 8,  strategy: 'hybrid', cutoff: 2 },
  { name: 'long',  level: 'item',   end: 12, strategy: 'recursive' },
];

/** Sum panel series into groups at a level (drivers: promo if any member is on promo). */
export function panelGroups(series, level, cut = null) {
  const key = PANEL_LEVELS[level].key, map = new Map();
  for (const s of series) {
    const k = key(s);
    if (!map.has(k)) map.set(k, { id: k, attrs: { item: s.item, ...(level !== 'item' ? { region: s.region } : {}) }, members: [], history: s.history.map(() => 0), drivers: { ...s.drivers, promo: s.drivers.promo.map(() => 0) } });
    const g = map.get(k);
    g.members.push(s.id);
    s.history.forEach((v, t) => { g.history[t] += v; });
    g.drivers.promo = g.drivers.promo.map((p, t) => (p || s.drivers.promo[t] ? 1 : 0));
  }
  const groups = [...map.values()];
  return cut == null ? groups : groups.map(g => ({ ...g, history: g.history.slice(0, cut) }));
}

/**
 * Run the iterations and stitch. `cut` = forecast origin (history length).
 * Each iteration forecasts one month past its own end so the seam can be
 * measured. Returns per-iteration leaf forecasts, the stitched forecast per
 * leaf, and seam statistics.
 */
export function multiHorizon(series, { cut = series[0].history.length, iterations = DEFAULT_ITERATIONS, mixWindow = 12, gbm = {} } = {}) {
  const H = iterations.at(-1).end;
  const leafIds = series.map(s => s.id);
  const hist = Object.fromEntries(series.map(s => [s.id, s.history.slice(0, cut)]));
  const runs = iterations.map((it, i) => {
    const h = Math.min(H, it.end + (i < iterations.length - 1 ? 1 : 0));
    const groups = panelGroups(series, it.level, cut);
    const run = runStrategy(prepare(groups), it.strategy, h, { cutoff: it.cutoff, gbm });
    // Split each group forecast to its leaves by recent mix.
    const leaf = {};
    for (const g of groups) {
      const vols = g.members.map(id => sum(hist[id].slice(-mixWindow)));
      const tot = sum(vols);
      g.members.forEach((id, j) => { const w = tot ? vols[j] / tot : 1 / g.members.length; leaf[id] = run.forecasts[g.id].map(v => v * w); });
    }
    return { ...it, start: i ? iterations[i - 1].end + 1 : 1, horizon: h, groups: groups.length, modelsTrained: run.modelsTrained, leaf };
  });
  const stitched = Object.fromEntries(leafIds.map(id => [id, Array.from({ length: H }, (_, m) => {
    const r = runs.find(x => m + 1 <= x.end);
    return r.leaf[id][m];
  })]));
  // Seams: at the first month of each later iteration, compare the handover
  // jump with the typical month-to-month change inside the segments.
  const seams = runs.slice(1).map(r => {
    const at = r.start;                      // 1-based month where the new iteration takes over
    const prev = runs[runs.indexOf(r) - 1];
    const jump = mean(leafIds.map(id => Math.abs(stitched[id][at - 1] - stitched[id][at - 2])));
    const disagreement = mean(leafIds.map(id => Math.abs(r.leaf[id][at - 1] - prev.leaf[id][at - 1])));
    return { at, from: prev.name, to: r.name, meanJump: jump, disagreement };
  });
  const seamMonths = new Set(seams.map(s => s.at));
  const steps = [];
  for (const id of leafIds) for (let m = 1; m < H; m++) if (!seamMonths.has(m + 1)) steps.push(Math.abs(stitched[id][m] - stitched[id][m - 1]));
  const typicalStep = mean(steps);
  return { cut, horizon: H, iterations: runs.map(({ leaf, ...r }) => r), leafByIteration: Object.fromEntries(runs.map(r => [r.name, r.leaf])), stitched, seams: seams.map(s => ({ ...s, typicalStep, ratio: typicalStep ? s.meanJump / typicalStep : 0 })) };
}
