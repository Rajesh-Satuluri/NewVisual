// Phase 6 page dp-ml-lab — every number and verdict the page states is checked
// against the ML engine. The heavy runs are done once (computeAll) and shared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lab from '../../modules/dp/ml-lab.js';
import { DEFAULT_SPEC } from './ml/features.js';
import { backtestStrategy } from './ml/strategy.js';
import { PANEL } from './ml/panel.js';
import { sum } from './util.js';

const t0 = Date.now();
const R = lab.computeAll();
const F = lab.FACTS(R);
const MS = Date.now() - t0;

test('config → spec: the default config is exactly the engine default; keys normalise', () => {
  assert.deepEqual(lab.specOf(lab.DEFAULT_CFG), DEFAULT_SPEC);
  const s = lab.specOf({ ...lab.DEFAULT_CFG, promo: false, holiday: false, windows: false, trend: false });
  assert.deepEqual(s.drivers, ['price']); assert.equal(s.categorical, null); assert.deepEqual(s.windows, []); assert.equal(s.trend, false);
  assert.equal(lab.cfgKey({ ...lab.DEFAULT_CFG, holiday: false, encoding: 'flag' }), lab.cfgKey({ ...lab.DEFAULT_CFG, holiday: false }), 'encoding ignored without holiday');
  assert.ok(lab.isDefault({ ...lab.DEFAULT_CFG }) && !lab.isDefault({ ...lab.DEFAULT_CFG, slice: 'item' }));
  assert.ok(!R.exp['holiday-off'].features.some(n => n.startsWith('holiday')));
  assert.ok(!R.exp['promo-off'].features.includes('promo'));
});

test('the default retrain is the engine direct backtest (same numbers the strategy module shows)', () => {
  const bt = backtestStrategy(PANEL.series, 'direct', { cut: lab.CUT, H: lab.H });
  assert.equal(R.def.wmape, bt.wmape);
  assert.deepEqual(R.def.byStep, bt.byStep.map(b => b.wmape));
  assert.equal(R.def.models, 6); assert.equal(R.sliced.item.models, 30); assert.equal(R.sliced.store.models, 36);
  assert.equal(F.from, 'Jul Y4'); assert.equal(F.to, 'Dec Y4'); assert.equal(F.cutLabel, 'Jun Y4');
});

test('part 1: ML beats statistical; direct beats recursive; step 1 identical; hybrid matches direct with half the models', () => {
  assert.ok(F.direct < F.stat - 0.02, `ML ${F.direct} vs stat ${F.stat}`);
  assert.ok(F.mlEdge > 0.02);
  assert.ok(F.direct < F.recursive, `${F.direct} vs ${F.recursive}`);
  assert.equal(F.step1Same, true, 'all three strategies use the same step-1 model');
  assert.ok(F.recWorseSteps >= 3, `recursive worse than direct at ${F.recWorseSteps} of 5 later steps`);
  assert.ok(Math.abs(F.hybVsDirect) < 0.02, 'hybrid matches direct');
  assert.deepEqual([F.modelsDirect, F.modelsRec, F.modelsHyb], [6, 1, 3]);
  // per-series error helper = WMAPE of one point
  const e = lab.seriesStepErr('KIDS-BIKE@N1', R.def.forecasts['KIDS-BIKE@N1']);
  const a = PANEL.series.find(s => s.id === 'KIDS-BIKE@N1').history.slice(42, 48);
  e.forEach((v, i) => assert.ok(Math.abs(v - Math.abs(a[i] - R.def.forecasts['KIDS-BIKE@N1'][i]) / a[i]) < 1e-12));
});

test('SHAP sums to forecast − base for the shown month, and the explained prediction is the forecast on the chart', () => {
  for (const [res, ids] of [[R.def, ['KIDS-BIKE@N1', 'SPARE-PART@S3', 'E-BIKE@N2']], [R.sliced.item, ['KIDS-BIKE@N1']], [R.exp['drivers-off'], ['HELMET@S1']]]) {
    for (const id of ids) for (let h = 1; h <= lab.H; h++) {
      const d = lab.explainMonth(res, id, h);
      assert.ok(Math.abs(sum(d.shap.contributions.map(c => c.value)) - (d.shap.prediction - d.shap.base)) < 1e-9, `${id} step ${h}`);
      assert.ok(Math.abs(d.shap.prediction - res.forecasts[id][h - 1]) < 1e-9, `${id} step ${h}: explained = charted forecast`);
      assert.ok(Math.abs(d.stepwise.baseline + sum(d.stepwise.steps.map(s => s.delta)) - d.stepwise.prediction) < 1e-9);
    }
  }
  assert.ok(Math.abs(F.focusShapSum - (F.focusPred - F.focusBase)) < 1e-9);
  assert.ok(Math.abs(F.focusPred - F.focusForecast) < 1e-9);
});

test('SHAP vs stepwise claims for the focus series', () => {
  assert.equal(F.focus, 'KIDS-BIKE@N1'); assert.equal(F.focusMonth, 'Sep Y4'); assert.equal(F.focusPromo, true, 'the default SHAP month is promoted');
  assert.ok(F.focusShapPromo > 0 && F.focusStepPromo > 0, 'both credit the promotion');
  assert.notEqual(Math.round(F.focusShapPromo * 10), Math.round(F.focusStepPromo * 10), 'but with different amounts');
  assert.notEqual(Math.round(F.focusBase), Math.round(F.focusBaseline), 'and from different starting points');
  assert.ok(F.quietShapPromo.length >= 3 && F.quietShapPromo.every(v => v < 0), 'non-promo months: SHAP Promo negative');
  assert.ok(F.quietStepPromo.every(v => v === 0), 'non-promo months: stepwise Promo zero');
  assert.equal(F.decMonth, 'Dec Y4');
  assert.ok(F.decSeason > 5 * Math.abs(F.decHoliday), `Dec lift goes to Seasonality ${F.decSeason} not Holiday ${F.decHoliday}`);
  assert.equal(F.objective, 'tweedie');
});

test('driver-toggle effects the page cites', () => {
  const d = F.delta;
  assert.ok(d['promo-off'] > 0.01, 'promo off worsens');
  const single = ['promo', 'price', 'holiday', 'windows', 'calendar', 'trend'].map(k => lab.retrain({ ...lab.DEFAULT_CFG, [k]: false }).wmape - R.def.wmape);
  assert.equal(Math.max(...single), d['promo-off'], 'promo is the largest single-driver/feature loss');
  assert.ok(d['drivers-off'] > d['promo-off'], 'all drivers off is worse still');
  assert.ok(Math.abs(F.exp['drivers-off'] - F.stat) < 0.01, `drivers off ${F.exp['drivers-off']} about level with statistical ${F.stat}`);
  assert.ok(Math.abs(d['holiday-off']) < 0.005, 'holiday off barely moves');
  assert.ok(d['trend-off'] < 0, 'trend off slightly better at this origin (counter-intuitive)');
  assert.ok(Math.abs(d['trend-off']) < 0.01, 'only slightly');
});

test('slicing claims: worse at one origin for item; validated over three origins item helps, store hurts', () => {
  assert.ok(F.sliced.item > F.direct, 'item slicing worse at this single origin (direct)');
  assert.ok(F.sliced.store > F.direct, 'store slicing worse at this origin');
  assert.ok(F.gvsSliced.item < F.gvsGlobal, 'item slicing helps over three origins');
  assert.ok(F.gvsSliced.store > F.gvsGlobal, 'store slicing hurts over three origins');
  assert.deepEqual(F.gvsCuts, ['Jan Y4', 'Apr Y4', 'Jul Y4']);
  assert.equal(R.exp['slice-item'].wmape, F.sliced.item); assert.equal(R.exp['slice-store'].wmape, F.sliced.store);
});

test('importance: gain and split shares each sum to 1', () => {
  const im = lab.importanceOf(R.def, 'KIDS-BIKE@N1', 1);
  assert.ok(Math.abs(sum(im.gain.buckets.map(b => b.share)) - 1) < 1e-9 && Math.abs(sum(im.split.buckets.map(b => b.share)) - 1) < 1e-9);
  assert.ok(im.gain.buckets.length >= 5);
});

test('page facts tolerate partial results (progressive rendering)', () => {
  const f = lab.factsFrom({});
  assert.equal(f.direct, undefined); assert.equal(f.objective, 'tweedie');
  assert.equal(lab.factsFrom({ def: R.def }).step1Same, undefined);
});

test('runtime: all page runs stay well under the test budget', () => {
  assert.ok(MS < 18000, `${MS} ms`);
});
