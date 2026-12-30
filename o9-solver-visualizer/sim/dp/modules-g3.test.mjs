// Group 3 (Statistical Models) — every number a module quotes is checked
// against the engine, so a change to the engine that breaks a caption fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ses from '../../modules/dp/ses.js';
import * as types from '../../modules/dp/model-types.js';
import * as naive from '../../modules/dp/naive.js';
import * as holt from '../../modules/dp/holt.js';
import * as hw from '../../modules/dp/holt-winters.js';
import * as arima from '../../modules/dp/arima.js';
import * as causal from '../../modules/dp/causal.js';
import * as qual from '../../modules/dp/qualitative.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g3.js';
import { crossCorrelation } from './regression.js';

test('dp-ses: quoted facts match the engine', () => {
  const f = ses.FACTS();
  assert.equal(f.helmetBestAlpha, 0.1);              // stable series → heavy smoothing
  assert.ok(f.helmetLow < f.helmetHigh);             // "α = 0.9 scores worse on HELMET"
  assert.ok(f.ebikeBestAlpha >= 0.5);                // "best α is high — missing trend"
  assert.ok(f.ebikeHigh < f.ebikeLow);               // "a high α wins on E-BIKE"
  assert.ok(f.ebikeForecast01 < f.ebikeLast * 0.9);  // "SES under-forecasts rising demand"
});

test('dp-model-types: the tree routes every engine series to the family its prose claims', () => {
  const f = types.FACTS();
  assert.equal(f.prelaunch, 'qualitative');                          // no history → judgment
  assert.equal(f.leaves['E-KIT@DC-NORTH'], 'short');                 // "only 12 active months"
  assert.equal(f.ekitMonths, 12);
  assert.equal(f.leaves['KIDS-BIKE@DC-NORTH'], 'causal');
  assert.equal(f.leaves['SPARE-WHEEL@DC-NORTH'], 'intermittent');
  assert.equal(f.leaves['CITY-BIKE@DC-NORTH'], 'seasonal');
  assert.equal(f.leaves['E-BIKE@DC-NORTH'], 'trend');
  assert.equal(f.leaves['HELMET@DC-NORTH'], 'level');
  // "where they differ it is a simple baseline winning"
  assert.equal(f.winners['CITY-BIKE@DC-NORTH'], 'seasonalNaive');
  assert.equal(f.winners['HELMET@DC-NORTH'], 'movingAverage');
  // route(): first exit wins; last question has a leaf on both sides
  assert.equal(types.route({ history: true, long: true }).leaf.id, 'level');
  assert.equal(types.route({ history: true, long: true, seasonal: true, trend: true }).leaf.id, 'seasonal');
  assert.deepEqual(types.route({ history: false }).path, [0]);
});

test('dp-naive: baselines and the bar to beat', () => {
  const f = naive.FACTS();
  assert.ok(f.ebikeNaiveBias < 0);                       // naïve under-forecasts a trend
  assert.ok(f.ebikeMa3Bias < f.ebikeNaiveBias);          // "an MA-3 is worse"
  assert.ok(f.helmetMa12Mad < f.helmetNaiveMad12);       // long window wins on stable data
  assert.equal(f.wmaExample, 117);                       // worked example
  assert.equal(f.scored, 11);
  assert.ok(f.beatNaive >= 8);
  assert.deepEqual(f.naiveWins, ['E-KIT@DC-NORTH', 'E-KIT@DC-SOUTH']);   // "new products with one year"
  assert.equal(f.helmetWinner, 'movingAverage');
  assert.ok(f.helmetWinnerBacktest < f.helmetNaiveBacktest);
  // weightedMA is one-step-ahead and its weights sum to 1
  const w = naive.weightedMA([10, 20, 30, 40], naive.WMA_WEIGHTS, 2);
  assert.deepEqual(w.fitted.slice(0, 3), [null, null, null]);
  assert.ok(Math.abs(w.fitted[3] - (0.2 * 10 + 0.35 * 20 + 0.45 * 30)) < 1e-9);
  assert.ok(Math.abs(naive.WMA_WEIGHTS.reduce((a, b) => a + b, 0) - 1) < 1e-12);
});

test('dp-holt: trend term fixes the SES bias on E-BIKE, not on HELMET', () => {
  const f = holt.FACTS();
  assert.ok(f.ebikeHolt.wmape < f.ebikeSes.wmape);
  assert.ok(f.ebikeSes.bias < -0.05);                    // "systematic under-forecast"
  assert.ok(Math.abs(f.ebikeHolt.bias) < 0.02);          // "bias all but disappears"
  assert.ok(f.helmetHolt.wmape >= f.helmetSes.wmape);    // trend adds nothing on stable data
  assert.ok(f.helmetHolt08.wmape > f.helmetHolt.wmape);
  assert.ok(Math.abs(f.ebikeF12 - (f.ebikeLevel + 12 * f.ebikeTrend)) < 1e-9);
  assert.ok(Math.abs(f.ebikeTrend - f.ebikeSlope) < 0.5); // "same story" as the regression slope
  const s = holt.holtStep({ level: 100, trend: 5, actual: 112, alpha: 0.3, beta: 0.2 });
  assert.equal(s.forecast, 105);
  assert.ok(Math.abs(s.level - 107.1) < 1e-9 && Math.abs(s.trend - 5.42) < 1e-9);
});

test('dp-holt-winters: season matters, multiplicative beats additive on CITY-BIKE', () => {
  const f = hw.FACTS();
  for (const loc of ['north', 'south']) {
    assert.ok(f[loc].mult < f[loc].add);
    assert.ok(f[loc].holt > 2.5 * f[loc].mult);          // "several times"
  }
  assert.ok(f.north.snaive < f.north.mult);              // seasonal naïve wins DC-NORTH holdout
  assert.ok(Math.abs(f.southJulMult - f.trueJul) < 0.1); // indices recover the true shape
  assert.ok(Math.abs(f.southJanMult - f.trueJan) < 0.1);
  assert.ok(f.southJulAdd > 0 && f.southJanAdd < 0);
  assert.equal(f.minLength, 26);
});

test('dp-arima: differencing makes E-BIKE stationary; over-differencing hurts', () => {
  const f = arima.FACTS();
  assert.equal(f.ebike[0].likelyStationary, false);
  assert.equal(f.ebike[1].likelyStationary, true);
  assert.ok(f.ebike[2].acf1 < f.ebike[1].acf1);          // second difference pushes lag 1 down
  assert.equal(f.helmet[0].likelyStationary, true);
  assert.ok(f.helmet[1].acf1 < f.helmet[0].acf1);
  assert.ok(f.cityAcf12[1] > 0.4);                       // season survives a first difference
  assert.equal(f.city[1].likelyStationary, true);        // ...though the lag-1 check passes
  assert.ok(f.ebikeHo.d2 > f.ebikeHo.d1 && f.helmetHo.d2 > f.helmetHo.d0);
  assert.ok(f.helmetHo.d0 < f.helmetHo.d1);
  assert.equal(f.ebikeWinner, 'arima');
  assert.ok(Math.abs(f.ebikeDiffMean - f.ebikeSlope) < 0.3);
  assert.equal(arima.acfBars([1, 2, 3, 4, 5, 6], 3).length, 3);
});

test('dp-causal: the indicator peaks at its lead, promo at lag 0, price dropped before the cut', () => {
  const f = causal.FACTS();
  assert.equal(f.indicatorBestLag, causal.TRUE_LEAD);
  assert.ok(f.indicatorBestR > 0.9 && f.indicatorR0 < 0.6);
  assert.ok(f.indicatorR2Best > f.indicatorR2Zero);
  assert.equal(f.promoBestLag, 0);
  assert.ok(f.promoR6 > 0.3);                            // spurious calendar-rhythm bump
  assert.deepEqual(f.preDropped, ['price']);             // collinear with promo in 30 months
  assert.deepEqual(f.fullDropped, []);
  assert.ok(f.promoLift > 20);
  assert.equal(f.kidsWinner, 'causal');
  assert.ok(f.kidsCausal < f.kidsSes);
  // the indicator is deterministic and laggedFit forecasts exactly L months ahead
  assert.deepEqual(causal.leadingIndicator(), causal.leadingIndicator());
  const x = causal.leadingIndicator(), y = x.slice(0, 36).map((_, t) => (t >= 3 ? 2 * x[t - 3] + 5 : 0));
  assert.equal(crossCorrelation(x.slice(0, 36), y, 6).bestLag, 3);
  const fit = causal.laggedFit(x, y, 3);
  assert.equal(fit.ahead.length, 3);
  assert.ok(Math.abs(fit.b - 2) < 1e-6 && fit.r2 > 0.999);
});

test('dp-qualitative: Delphi converges on the median, a meeting on the senior voice', () => {
  const f = qual.FACTS();
  assert.ok(f.delphiFinalSpread < f.startSpread / 3);
  assert.ok(Math.abs(f.delphiFinalMedian - f.startMedian) < 300);
  assert.ok(f.delphiRounds != null && f.delphiRounds <= 4);
  assert.ok(Math.abs(f.meetingFinalMedian - f.seniorStart) < 100);
  const d = qual.delphi({ rounds: 5 });
  assert.equal(d.length, 6);
  for (let r = 1; r < d.length; r++) assert.ok(d[r].spread <= d[r - 1].spread + 1e-12);   // never widens
  assert.deepEqual(qual.delphi({ rounds: 3, pull: 0.5 }), qual.delphi({ rounds: 3, pull: 0.5 }));
  assert.deepEqual(qual.delphi({ pull: 0 }).at(-1).estimates, qual.PANEL.map(p => p.start));  // no revision → no change
  const s = qual.salesForceComposite();
  assert.ok(Math.abs(s.rows.find(r => r.rep === 'Rep D').adjusted - 600) < 1e-9);
  assert.ok(Math.abs(s.regions.reduce((a, r) => a + r.adjusted, 0) - s.adjusted) < 1e-9);
  assert.ok(s.adjusted < s.raw);
});

test('group 3: every module has 3 quiz questions and self-explain prompts', () => {
  for (const id of ['dp-ses', 'dp-model-types', 'dp-naive', 'dp-holt', 'dp-holt-winters', 'dp-arima', 'dp-causal', 'dp-qualitative']) {
    assert.ok(QUIZ[id]?.length >= 3, id);
    assert.ok(SELF_EXPLAIN[id]?.length >= 1, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4); }
  }
  for (const m of [types, naive, holt, hw, arima, causal, qual]) assert.ok(m.IQ.length >= 3);
});
