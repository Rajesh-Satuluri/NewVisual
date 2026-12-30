// Step 2.7 — driver importance, SHAP and stepwise decomposition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapley, shapByGroup, stepwise, driverImportance, neutralFor, decomposeForecast } from './explain.js';
import { prepare, trainSteps, pooledMatrix } from './strategy.js';
import { featureRow } from './features.js';
import { PANEL } from './panel.js';
import { sum } from '../util.js';

test('Shapley by hand: additive game gives each player its own value; a pure interaction is split equally', () => {
  const add = shapley(['a', 'b', 'c'], S => (S.has('a') ? 5 : 0) + (S.has('b') ? 3 : 0));
  assert.deepEqual(add, { a: 5, b: 3, c: 0 });             // c is a dummy → 0
  const both = shapley(['a', 'b'], S => (S.has('a') && S.has('b') ? 10 : 0));
  assert.deepEqual(both, { a: 5, b: 5 });                  // symmetry
});

// One trained step-3 model on the panel, explained at a KIDS-BIKE promo month.
const P = prepare(PANEL.series, 48);
const KB = P.find(x => x.id === 'KIDS-BIKE@N1');
const T = KB.drivers.promo.findIndex((v, t) => t >= 48 && v);
const H = T - 47;
const B = trainSteps(P, [H]);
const M = B.models[H];
const MAT = pooledMatrix(P, H, B.spec, B.cats, B.attrCols);
const BG = MAT.X.filter((_, i) => i % Math.ceil(MAT.X.length / 20) === 0);
const ROW = featureRow(KB.scaled, T, H, KB.drivers, B.spec, B.cats);
const X = M.names.map(n => ROW[n]);

test('SHAP efficiency: base + contributions = the prediction; unused groups get exactly zero', () => {
  const s = shapByGroup(M, X, BG, { scale: KB.scale });
  assert.ok(Math.abs(s.base + sum(s.contributions.map(c => c.value)) - s.prediction) < 1e-9);
  const used = new Set(driverImportance(M).buckets.filter(b => b.share > 0).map(b => b.bucket));
  for (const c of s.contributions) if (!used.has(c.group)) assert.equal(c.value, 0, c.group + ' is a dummy');
  assert.ok(s.contributions.find(c => c.group === 'Promo').value > 5, 'the promotion adds demand in a promo month');
});

test('stepwise: baseline + driver deltas = the prediction; promo adds demand', () => {
  const s = stepwise(M, X, neutralFor(KB.drivers), { scale: KB.scale });
  assert.ok(Math.abs(s.baseline + sum(s.steps.map(x => x.delta)) - s.prediction) < 1e-9);
  assert.ok(s.steps.find(x => x.driver === 'Promo').delta > 5);
  assert.ok(s.baseline < s.prediction);
  assert.deepEqual([...s.order].sort(), ['Holiday', 'Price', 'Promo']);
});

test('driver importance: shares sum to 1; gain and split can rank features differently', () => {
  const g = driverImportance(M, 'gain'), sp = driverImportance(M, 'split');
  for (const d of [g, sp]) {
    assert.ok(Math.abs(sum(d.features.map(f => f.share)) - 1) < 1e-9);
    assert.ok(Math.abs(sum(d.buckets.map(b => b.share)) - 1) < 1e-9);
  }
  assert.ok(g.features.length > 5);
});

test('decomposition over the horizon: one entry per step, each adding up', () => {
  const bundle = trainSteps(P, [1, 2]);
  const d = decomposeForecast(bundle, P, KB, [1, 2]);
  assert.equal(d.length, 2);
  for (const e of d) {
    assert.ok(Math.abs(e.shap.base + sum(e.shap.contributions.map(c => c.value)) - e.shap.prediction) < 1e-9);
    assert.ok(Math.abs(e.stepwise.prediction - e.shap.prediction) < 1e-9);
  }
});
