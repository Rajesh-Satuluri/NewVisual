// Step 2.9 — the ML run: trace, determinism and speed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runML, ML_EVENTS } from './dp-ml.js';
import { PANEL } from './dp/ml/panel.js';
import { sum } from './dp/util.js';

const t0 = Date.now();
const R = runML(PANEL);
const MS = Date.now() - t0;

test('trace: known event types in order, numbered 1…n', () => {
  assert.deepEqual(R.trace.map(e => e.step), R.trace.map((_, i) => i + 1));
  assert.ok(R.trace.every(e => ML_EVENTS.includes(e.type)));
  assert.deepEqual([...new Set(R.trace.map(e => e.type))], ['start', 'backtest', 'features', 'train', 'forecast', 'importance', 'decompose', 'end']);
  assert.equal(R.trace.filter(e => e.type === 'train').length, 6);
});

test('outputs: a non-negative forecast for every series; the decomposition adds up', () => {
  assert.equal(Object.keys(R.forecasts).length, 30);
  assert.ok(Object.values(R.forecasts).every(f => f.length === 6 && f.every(v => v >= 0)));
  for (const d of R.decomposition) assert.ok(Math.abs(d.shap.base + sum(d.shap.contributions.map(c => c.value)) - d.shap.prediction) < 1e-9);
  const e = R.trace.find(x => x.type === 'decompose');
  assert.equal(e.steps.length, 6);
});

test('deterministic: the same config gives the same trace', () => {
  assert.deepEqual(runML(PANEL).trace, R.trace);
});

test('fast enough to run live: the default run finishes in a few seconds', () => {
  assert.ok(MS < 6000, `${MS} ms`);
  const t = Date.now(); runML(PANEL, { strategy: 'recursive' });
  assert.ok(Date.now() - t < 2000, 'recursive trains one model per step-set and is quicker');
});

test('config: objective and encoding flow into the trained models', () => {
  const r = runML(PANEL, { strategy: 'recursive', objective: 'regression', encoding: 'triangular' });
  assert.equal(r.bundle.models[1].objective, 'regression');
  assert.ok(r.trace.find(e => e.type === 'features').names.some(n => n.endsWith('_tri')));
  assert.equal(r.decomposition, null, 'decomposition is shown for the direct strategy');
});
