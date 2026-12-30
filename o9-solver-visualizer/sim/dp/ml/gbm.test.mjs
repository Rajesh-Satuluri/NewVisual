// Step 2.3 — gradient boosting with regression / Poisson / Tweedie objectives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitGBM, predictGBM, importanceShares, loss } from './gbm.js';
import { mean, round, mulberry32 } from '../util.js';

test('one round, learning rate 1, squared error: init = mean, one tree fixes the residuals', () => {
  const X = [[1], [2], [3], [4]], y = [1, 1, 5, 5];
  const m = fitGBM(X, y, ['x'], { objective: 'regression', rounds: 1, learningRate: 1, maxDepth: 1, minLeaf: 1, lambda: 0 });
  assert.equal(m.init, 3);
  assert.deepEqual(X.map(x => predictGBM(m, x)), [1, 1, 5, 5]);
  assert.deepEqual(m.lossHistory, [4, 0]);       // MSE before and after
  assert.deepEqual(m.importance, { gain: { x: 16 }, split: { x: 1 } });
});

test('training loss falls round after round for every objective', () => {
  const rng = mulberry32(3);
  const X = Array.from({ length: 40 }, (_, i) => [i % 12, rng()]);
  const y = X.map(([m]) => Math.round(20 + 15 * Math.sin(m / 2) + 5 * rng()));
  for (const objective of ['regression', 'poisson', 'tweedie']) {
    const m = fitGBM(X, y, ['month', 'noise'], { objective, rounds: 30 });
    const L = m.lossHistory;
    assert.ok(L.at(-1) < 0.5 * L[0], `${objective}: ${L[0]} → ${L.at(-1)}`);
    for (let i = 1; i < L.length; i++) assert.ok(L[i] <= L[i - 1] + 1e-9, `${objective} round ${i}`);
    assert.equal(importanceShares(m)[0].name, 'month', objective + ': month matters most');
  }
});

test('Tweedie and Poisson use a log link: predictions are always positive', () => {
  const X = Array.from({ length: 30 }, (_, i) => [i]), y = X.map(([i]) => (i % 3 === 0 ? 12 : 0));
  for (const objective of ['tweedie', 'poisson']) {
    const m = fitGBM(X, y, ['t'], { objective, rounds: 50 });
    assert.ok(X.every(x => predictGBM(m, x) > 0), objective);
    assert.ok(Math.abs(mean(X.map(x => predictGBM(m, x))) - mean(y)) < 1, objective + ' is calibrated on average');
  }
  assert.throws(() => fitGBM([[1], [2]], [-1, 2], ['t'], { objective: 'tweedie' }), /non-negative/);
});

test('Tweedie deviance is zero for a perfect prediction and positive otherwise', () => {
  assert.equal(round(loss('tweedie', 1.5, [3, 0, 5], [3, 1e-30, 5]), 6), 0);
  assert.ok(loss('tweedie', 1.5, [3, 0, 5], [4, 1, 4]) > 0);
});

test('deterministic', () => {
  const X = [[1, 0], [2, 1], [3, 0], [4, 1], [5, 0], [6, 1], [7, 0]], y = [3, 5, 4, 6, 5, 7, 6];
  assert.deepEqual(fitGBM(X, y, ['a', 'b']), fitGBM(X, y, ['a', 'b']));
});
