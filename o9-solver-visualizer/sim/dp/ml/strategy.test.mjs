// Step 2.4 — the ML panel and the direct / recursive / hybrid strategies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PANEL, makePanel, P_HISTORY, REGION_SEASON } from './panel.js';
import { prepare, runStrategy, backtestStrategy } from './strategy.js';
import { bestFit, candidatesFor } from '../backtest.js';
import { profile } from '../segmentation.js';
import { wmape } from '../accuracy.js';
import { mean } from '../util.js';

const of = (item, region) => PANEL.series.filter(s => s.item === item && (!region || s.region === region));
const monthMean = (list, m) => mean(list.flatMap(s => s.history.filter((_, t) => t % 12 === m)));

test('panel: 30 series × 48 months, deterministic, with the intended structure', () => {
  assert.equal(PANEL.series.length, 30);
  assert.ok(PANEL.series.every(s => s.history.length === P_HISTORY && s.drivers.promo.length === 60));
  assert.deepEqual(makePanel(21), PANEL);
  // Regions peak in different months.
  const north = of('ROAD-BIKE', 'NORTH'), south = of('ROAD-BIKE', 'SOUTH');
  assert.ok(monthMean(north, 6) > 2 * monthMean(north, 1), 'North: July far above February');
  assert.ok(monthMean(south, 3) > 1.4 * monthMean(south, 6), 'South peaks in April');
  assert.notDeepEqual(REGION_SEASON.NORTH, REGION_SEASON.SOUTH);
  // Christmas and the month before lift KIDS-BIKE.
  const kids = of('KIDS-BIKE');
  const base = mean([0, 1, 2].map(m => monthMean(kids, m)));   // Jan–Mar
  assert.ok(monthMean(kids, 11) > 1.6 * base && monthMean(kids, 10) > 1.15 * base, 'December and November lifted');
  // The spare part is intermittent.
  const zeros = of('SPARE-PART').flatMap(s => s.history).filter(v => v === 0).length;
  assert.ok(zeros > 0.25 * 6 * P_HISTORY, String(zeros));
});

test('models trained per strategy: direct one per step, recursive one, hybrid up to the cutoff', () => {
  const p = prepare(PANEL.series.slice(0, 12), 42);
  assert.equal(runStrategy(p, 'direct', 4).modelsTrained, 4);
  assert.equal(runStrategy(p, 'recursive', 4).modelsTrained, 1);
  assert.equal(runStrategy(p, 'hybrid', 4, { cutoff: 2 }).modelsTrained, 2);
});

test('no look-ahead: changing what happens after the cut does not change the forecast', () => {
  const list = PANEL.series.slice(0, 10);
  const changed = list.map(s => ({ ...s, history: s.history.map((v, t) => (t >= 42 ? v * 5 + 99 : v)) }));
  for (const st of ['direct', 'recursive', 'hybrid']) {
    assert.deepEqual(backtestStrategy(list, st, { cut: 42, H: 3 }).forecasts, backtestStrategy(changed, st, { cut: 42, H: 3 }).forecasts, st);
  }
});

test('a lag before a product existed is imputed, not read as zero demand', () => {
  const base = PANEL.series.find(s => s.id === 'HELMET@N1');
  const npi = { ...base, id: 'NEW@N1', history: base.history.map((v, t) => (t < 30 ? 0 : v)) };
  const run = runStrategy(prepare([...PANEL.series.slice(0, 12), npi], 42), 'direct', 3);
  const f = run.forecasts['NEW@N1'], recent = mean(base.history.slice(36, 42));
  assert.ok(f.every(v => v > 0.5 * recent), `forecast ${f.map(Math.round)} vs recent level ${Math.round(recent)}`);
});

const BT = Object.fromEntries(['direct', 'recursive', 'hybrid'].map(st => [st, backtestStrategy(PANEL.series, st, { cut: 42, H: 6, cutoff: 3 })]));

test('backtest on the panel: direct beats recursive; hybrid matches direct with half the models', () => {
  assert.ok(BT.direct.wmape < BT.recursive.wmape, `${BT.direct.wmape} vs ${BT.recursive.wmape}`);
  assert.ok(Math.abs(BT.hybrid.wmape - BT.direct.wmape) < 0.02);
  assert.equal(BT.hybrid.modelsTrained, 3); assert.equal(BT.direct.modelsTrained, 6);
});

test('on a many-series panel with drivers, the global ML model beats per-series statistical best fit', () => {
  const A = [], F = [];
  for (const s of PANEL.series) {
    const y = s.history.slice(0, 42), rule = candidatesFor(profile(y), { hasDrivers: s.drivers.promo.some(v => v) });
    const r = bestFit(y, rule.candidates, { metric: rule.metric, horizon: 6, fixedFor: { causal: { drivers: { promo: s.drivers.promo, price: s.drivers.price, holiday: s.drivers.holiday } } } });
    A.push(...s.history.slice(42, 48)); F.push(...r.forecast);
  }
  const stat = wmape(A, F);
  assert.ok(BT.direct.wmape < stat - 0.02, `ML ${BT.direct.wmape} vs stat ${stat}`);
});
