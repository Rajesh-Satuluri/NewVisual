// Step 2.8 — driver control tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDriverControl, runByMarket, DRIVER_CONTROL } from './drivers.js';
import { PANEL, P_LABELS } from './panel.js';

const CUT = 48;

test('control rows: an unavailable driver is removed; beyond its horizon a driver goes neutral', () => {
  const south = PANEL.series.filter(s => s.region === 'SOUTH');
  const r = applyDriverControl(south, DRIVER_CONTROL.SOUTH, CUT, P_LABELS);
  assert.deepEqual(r.drivers, ['promo', 'holiday']);
  assert.ok(r.series.every(s => !('price' in s.drivers)));
  // Promotions known 3 months ahead: from month 52 (May Y5) on, no promo.
  for (const s of r.series) {
    assert.ok(s.drivers.promo.slice(CUT + 3).every(v => v === 0));
    assert.deepEqual(s.drivers.promo.slice(0, CUT + 3), PANEL.series.find(x => x.id === s.id).drivers.promo.slice(0, CUT + 3));
  }
  assert.deepEqual(r.log.map(l => [l.driver, l.action]), [['price', 'excluded'], ['promo', 'neutral-beyond']]);
  assert.equal(r.log[1].from, 'Apr Y5');
});

test('one iteration per market, each with its own driver set', () => {
  const sub = PANEL.series.filter(s => ['KIDS-BIKE', 'HELMET'].includes(s.item));
  const r = runByMarket(sub, { cut: CUT, H: 3, strategy: 'direct', labels: P_LABELS });
  assert.ok(r.markets.NORTH.features.includes('price'));
  assert.ok(!r.markets.SOUTH.features.includes('price'));
  assert.ok(r.markets.SOUTH.features.includes('promo'));
  assert.equal(Object.keys(r.forecasts).length, sub.length);
  assert.throws(() => runByMarket(sub, { cut: CUT, control: { NORTH: DRIVER_CONTROL.NORTH } }), /no driver control row/);
});

test('a promo beyond the known horizon is not forecast: neutralising it lowers that month', () => {
  // Give SOUTH a long promo horizon vs the 3-month default, and compare a promo month 4+ months out.
  const kidsS = PANEL.series.filter(s => s.item === 'KIDS-BIKE' || s.item === 'ROAD-BIKE');
  const t = kidsS.find(s => s.id === 'KIDS-BIKE@S1').drivers.promo.findIndex((v, i) => i >= CUT + 3 && i < CUT + 6 && v);
  assert.ok(t >= 0, 'the seeded panel has a KIDS-BIKE@S1 promo 4–6 months out');
  const long = { ...DRIVER_CONTROL, SOUTH: { ...DRIVER_CONTROL.SOUTH, promo: { available: true, monthsAhead: 12 } } };
  const a = runByMarket(kidsS, { cut: CUT, H: 6, strategy: 'direct' });
  const b = runByMarket(kidsS, { cut: CUT, H: 6, strategy: 'direct', control: long });
  assert.ok(b.forecasts['KIDS-BIKE@S1'][t - CUT] > a.forecasts['KIDS-BIKE@S1'][t - CUT]);
});
