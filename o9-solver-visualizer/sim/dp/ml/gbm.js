// gbm.js — gradient-boosted trees with demand-friendly objectives (step 2.3).
//
// Boosting adds small trees one at a time; each tree is fitted to the
// gradients of the loss at the current prediction and scaled by the
// learning rate. Objectives (the Guide's "CML Objective Function"):
//
//   regression  squared error, identity link          g = F − y,  h = 1
//   poisson     log link (μ = e^F)                    g = μ − y,  h = μ
//   tweedie     log link, variance power ρ (1 < ρ < 2) — the Guide's DEFAULT,
//               built for demand with many zeros and occasional spikes
//               g = −y·e^{(1−ρ)F} + e^{(2−ρ)F}
//               h = −(1−ρ)·y·e^{(1−ρ)F} + (2−ρ)·e^{(2−ρ)F}
//
// A log link can never predict a negative quantity; squared error can.
import { fitTree, predictTree, presort, TREE_DEFAULTS } from './tree.js';
import { mean, sum } from '../util.js';

export const GBM_DEFAULTS = { objective: 'tweedie', rho: 1.5, rounds: 80, learningRate: 0.1, ...TREE_DEFAULTS };
export const OBJECTIVES = ['tweedie', 'regression', 'poisson'];

const logLink = o => o === 'tweedie' || o === 'poisson';

function grad(objective, rho, F, y) {
  if (objective === 'regression') return [F - y, 1];
  if (objective === 'poisson') { const mu = Math.exp(F); return [mu - y, mu]; }
  const a = Math.exp((1 - rho) * F), b = Math.exp((2 - rho) * F);
  return [-y * a + b, -(1 - rho) * y * a + (2 - rho) * b];
}

/** Mean loss used to show training progress (deviance for log-link objectives). */
export function loss(objective, rho, y, mu) {
  if (objective === 'regression') return mean(y.map((v, i) => (v - mu[i]) ** 2));
  if (objective === 'poisson') return mean(y.map((v, i) => 2 * ((v > 0 ? v * Math.log(v / mu[i]) : 0) - (v - mu[i]))));
  return mean(y.map((v, i) => 2 * ((v > 0 ? v ** (2 - rho) / ((1 - rho) * (2 - rho)) : 0) - v * mu[i] ** (1 - rho) / (1 - rho) + mu[i] ** (2 - rho) / (2 - rho))));
}

/**
 * Fit a boosted model. X: rows of numbers, y: targets (≥ 0 for log links),
 * names: feature names (for importance). Returns a serialisable model.
 */
export function fitGBM(X, y, names = [], opts = {}) {
  const o = { ...GBM_DEFAULTS, ...opts };
  const log = logLink(o.objective);
  if (log && y.some(v => v < 0)) throw new Error(`${o.objective} needs non-negative targets`);
  const init = log ? Math.log(Math.max(mean(y), 1e-6)) : mean(y);
  const F = y.map(() => init);
  const trees = [], lossHistory = [];
  const gainImp = Object.fromEntries(names.map(n => [n, 0])), splitImp = Object.fromEntries(names.map(n => [n, 0]));
  const toMu = f => (log ? Math.exp(f) : f);
  lossHistory.push(loss(o.objective, o.rho, y, F.map(toMu)));
  const orders = presort(X);
  for (let r = 0; r < o.rounds; r++) {
    const gh = y.map((v, i) => grad(o.objective, o.rho, F[i], v));
    const { root, splits } = fitTree(X, gh.map(p => p[0]), gh.map(p => p[1]), o, orders);
    if (root.leaf && Math.abs(root.value) < 1e-12) break;   // nothing left to learn
    trees.push(root);
    for (const s of splits) { const n = names[s.feature] ?? `f${s.feature}`; gainImp[n] = (gainImp[n] || 0) + s.gain; splitImp[n] = (splitImp[n] || 0) + 1; }
    for (let i = 0; i < X.length; i++) F[i] += o.learningRate * predictTree(root, X[i]);
    lossHistory.push(loss(o.objective, o.rho, y, F.map(toMu)));
  }
  return { objective: o.objective, rho: o.rho, learningRate: o.learningRate, init, trees, names, lossHistory, importance: { gain: gainImp, split: splitImp } };
}

/** Raw score (log scale for log-link objectives). */
export const predictRaw = (m, x) => m.init + m.learningRate * sum(m.trees.map(t => predictTree(t, x)));

/** Prediction in units. */
export const predictGBM = (m, x) => (logLink(m.objective) ? Math.exp(predictRaw(m, x)) : predictRaw(m, x));

/** Importance as shares (gain or split), sorted high → low. */
export function importanceShares(m, type = 'gain') {
  const imp = m.importance[type], total = sum(Object.values(imp));
  return Object.entries(imp).map(([name, v]) => ({ name, value: v, share: total ? v / total : 0 })).sort((a, b) => b.value - a.value);
}
