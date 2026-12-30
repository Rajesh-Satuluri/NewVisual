// Forecast Lab page (dp-forecast-lab) — every number its text quotes and every
// guided-experiment claim is checked against the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lab from '../../modules/dp/forecast-lab.js';
import { getRun } from '../../modules/dp/shared.js';
import { optimize, holdout, GRIDS } from './backtest.js';
import { scorecard } from './accuracy.js';
import { fitModel, MODELS } from './models.js';
import { LABELS, OUTLIER } from './series.js';

const run = getRun();
const F = lab.FACTS();
const G = k => lab.groupByKey(k);

test('catalogue: only models the engine has; knobs match the engine’s parameters', () => {
  for (const n of lab.MODEL_ORDER) {
    assert.ok(MODELS[n], n);
    for (const k of lab.KNOBS[n]) assert.ok(k in MODELS[n].params, `${n}.${k}`);
    assert.ok(lab.SHORT[n] && lab.TEACH[n]);
  }
  assert.equal(lab.H(), run.config.backtest.h);
  assert.equal(F.h, run.config.backtest.h); assert.equal(F.origins, run.config.backtest.origins);
  assert.deepEqual(lab.seriesKeys(), run.groups.map(g => g.key));
});

test('historyFor / modelsFor follow the engine (NPI offset, eligible candidates)', () => {
  const ek = G('E-KIT@DC-NORTH');
  assert.equal(lab.historyFor(ek).length, run.history - ek.offset);
  assert.deepEqual(lab.historyFor(G('HELMET@DC-SOUTH'), true), G('HELMET@DC-SOUTH').cleansed);
  assert.deepEqual(lab.historyFor(G('HELMET@DC-SOUTH'), false), G('HELMET@DC-SOUTH').history);
  // Every engine series: the rule's eligible candidates are all in the page's model list.
  for (const g of run.groups) {
    const names = lab.modelsFor(g);
    for (const r of g.ranking || []) if (r.eligible) assert.ok(names.includes(r.name), `${g.key} ${r.name}`);
  }
  assert.deepEqual(lab.modelsFor(ek), ['naive', 'movingAverage', 'ses', 'holt']);
});

test('best-fit button picks exactly the engine’s runForecast winner for every series', () => {
  let compared = 0;
  for (const g of run.groups) {
    if (!g.winner) continue;
    assert.equal(lab.pickBestFit(g, true).name, g.winner.name, g.key);
    assert.ok(Math.abs(lab.pickBestFit(g, true).score - g.winner.score) < 1e-12, g.key);
    compared++;
  }
  assert.equal(compared, run.groups.length);
});

test('ranking bars reuse the engine’s rolling-origin scores', () => {
  for (const g of run.groups) {
    const rk = lab.ranking(g, true, g.rule.candidates);
    for (const r of g.ranking) {
      const p = rk.find(x => x.name === r.name);
      if (r.eligible) assert.ok(Math.abs(p.score - r.score) < 1e-12, `${g.key} ${r.name}`);
    }
  }
});

test('“best α/β/γ” equals backtest.optimize on the training months', () => {
  for (const key of ['HELMET@DC-SOUTH', 'CITY-BIKE@DC-SOUTH', 'E-BIKE@DC-NORTH', 'SPARE-WHEEL@DC-NORTH']) {
    const g = G(key);
    for (const n of ['ses', 'holt', 'holtWinters', 'movingAverage', 'arima', 'croston']) {
      const train = lab.historyFor(g).slice(0, -lab.H());
      const opt = optimize(n, train, g.fixedFor[n] || {});
      const kn = lab.tunedParams(g, n, true);
      for (const k of lab.KNOBS[n]) assert.equal(kn[k], opt.params[k], `${key} ${n}.${k}`);
      // and with tuned knobs the page's holdout equals the engine's tuned holdout
      const ev = lab.evaluate(g, n, kn, true);
      const ho = holdout(lab.historyFor(g), n, g.fixedFor[n] || {}, lab.H(), true);
      assert.deepEqual(ev.forecast, ho.forecast, `${key} ${n}`);
    }
  }
  assert.ok(GRIDS.ses && !GRIDS.naive);
});

test('evaluate: scores with the engine scorecard against raw actuals; fit / forecast from fitModel', () => {
  const g = G('HELMET@DC-SOUTH');
  const ev = lab.evaluate(g, 'holt', { alpha: 0.4, beta: 0.2 }, true);
  const y = g.cleansed, h = lab.H();
  assert.deepEqual(ev.actual, g.history.slice(-h));
  assert.deepEqual(ev.score, scorecard(g.history.slice(-h), ev.forecast));
  assert.deepEqual(ev.forecast, fitModel('holt', y.slice(0, -h), { alpha: 0.4, beta: 0.2 }, h).forecast);
  assert.deepEqual(ev.full.forecast, fitModel('holt', y, { alpha: 0.4, beta: 0.2 }, run.horizon).forecast);
  assert.equal(ev.cut, run.history - h);
  assert.equal(lab.evaluate(G('E-KIT@DC-NORTH'), 'movingAverage', { k: 12 }, true), null);   // too short → null, no throw
});

test('readout: fit before the cut, holdout forecast inside it, forecast after history', () => {
  const g = G('HELMET@DC-SOUTH');
  const ev = lab.evaluate(g, 'ses', { alpha: 0.3 }, true);
  const a = lab.readout(ev, 10, true, g);
  assert.equal(a.kind, 'in-sample fit'); assert.equal(a.value, ev.trainFit.fitted[10]); assert.equal(a.error, a.value - g.history[10]);
  const b = lab.readout(ev, ev.cut + 1, true, g);
  assert.equal(b.kind, 'holdout forecast'); assert.equal(b.value, ev.forecast[1]);
  const c = lab.readout(ev, run.history + 2, true, g);
  assert.equal(c.kind, 'forecast'); assert.equal(c.actual, null); assert.equal(c.error, null);
  const o = lab.readout(ev, OUTLIER.t, true, g);
  assert.equal(o.actual, g.history[OUTLIER.t]); assert.equal(o.cleansedTo, g.cleansed[OUTLIER.t]);
  assert.equal(o.label, LABELS[OUTLIER.t]);
});

test('parameter surface and its minimum', () => {
  const g = G('HELMET@DC-SOUTH');
  const s = lab.surface(g, 'ses', { alpha: 0.2 }, true);
  assert.equal(s.kind, 'line'); assert.equal(s.values.length, lab.SURF_LINE.length);
  s.values.forEach((v, i) => assert.equal(v, lab.evaluate(g, 'ses', { alpha: lab.SURF_LINE[i] }, true).score.wmape));
  const m = lab.surfaceMin(s);
  assert.equal(m.wmape, Math.min(...s.values));
  // The caption's point: in-sample optimum α differs from the holdout minimum here.
  assert.notEqual(lab.tunedParams(g, 'ses', true).alpha, m.alpha);
  const hw = lab.surface(G('CITY-BIKE@DC-SOUTH'), 'holtWintersMult', { alpha: 0.1, beta: 0.05, gamma: 0.1 }, true);
  assert.equal(hw.kind, 'grid'); assert.equal(hw.rowsKey, 'gamma');
  assert.equal(hw.values.length, lab.SURF_GAMMA.length); assert.equal(hw.values[0].length, lab.SURF_ALPHA.length);
  assert.equal(lab.surface(g, 'holt', { alpha: 0.3, beta: 0.1 }, true).rowsKey, 'beta');
  assert.equal(lab.surface(g, 'naive', {}, true), null);
  assert.equal(lab.surfaceMin(null), null);
});

test('experiment “cleansing”: the outlier the text names, and cleansing lowers error', () => {
  const g = G('HELMET@DC-SOUTH');
  assert.equal(F.outlierT, OUTLIER.t); assert.equal(F.outlierLabel, LABELS[OUTLIER.t]);
  assert.equal(F.outlierFrom, g.history[OUTLIER.t]); assert.equal(F.outlierTo, g.cleansed[OUTLIER.t]);
  assert.ok(F.outlierLead > 0);                                // spike is in training, before the holdout
  assert.ok(F.helmetSesClean < F.helmetSesRaw);                // "with cleansing off ... it rises"
  // "drags ... the tuned α": raw and cleansed optimizers disagree
  assert.notEqual(lab.tunedParams(g, 'ses', true).alpha, lab.tunedParams(g, 'ses', false).alpha);
  // the rolling-origin backtest points the same way
  const sc = cl => lab.ranking(g, cl, ['ses'])[0].score;
  assert.ok(sc(true) < sc(false));
});

test('experiment “spike fools a trend model”: Holt suffers more than SES', () => {
  assert.ok(F.helmetHoltClean < F.helmetHoltRaw);
  assert.ok(F.helmetHoltRaw - F.helmetHoltClean > F.helmetSesRaw - F.helmetSesClean);
  assert.ok(F.helmetHoltRaw / F.helmetHoltClean > F.helmetSesRaw / F.helmetSesClean);
});

test('experiment “seasonality”: HW mult < seasonal naïve < naïve; best fit = HW mult', () => {
  assert.ok(F.citySouthHw < F.citySouthSn && F.citySouthSn < F.citySouthNaive);
  assert.equal(F.citySouthWinner, lab.SHORT.holtWintersMult);
  assert.equal(G('CITY-BIKE@DC-SOUTH').winner.name, 'holtWintersMult');
});

test('experiment “SES lags a trend”: negative bias, |TS| below the alarm but well above ARIMA’s', () => {
  assert.ok(F.ebikeSesBias < 0);
  assert.ok(F.ebikeSesTs < 0 && Math.abs(F.ebikeSesTs) < 4);
  assert.ok(Math.abs(F.ebikeArimaTs) < Math.abs(F.ebikeSesTs));
  assert.ok(Math.abs(F.ebikeArimaBias) < Math.abs(F.ebikeSesBias));
  assert.equal(F.ebikeWinner, 'arima');
});

test('experiment “intermittent”: zero months skipped by MAPE, WMAPE explodes, engine ranks on cumulative', () => {
  assert.equal(F.spareSkipped, F.spareZeros);
  assert.ok(F.spareZeros >= 4);
  assert.ok(F.spareWmape > 1);
  assert.equal(F.spareMetric, 'cumulative');
});

test('experiment “one window is noisy”: naïve best on the holdout, not the backtest winner', () => {
  assert.equal(F.helmetBestHoldoutModel, 'naive');
  assert.ok(F.helmetNaiveRank > 1);
  assert.notEqual(F.helmetWinnerName, 'naive');
  assert.equal(F.helmetRuleCount, G('HELMET@DC-SOUTH').rule.candidates.length);
});

test('experiment “outside the rule”: top model over all eligible is not a rule candidate', () => {
  assert.equal(F.helmetTopAllName, 'seasonalNaive');
  assert.equal(F.helmetTopAllInRule, false);
  assert.ok(F.helmetTopAllScore < F.helmetWinnerScore);
  assert.equal(G('HELMET@DC-SOUTH').profile.seasonality.flag, false);   // "HELMET has no seasonality"
});

test('every guided experiment renders text without undefined/NaN and names a real series + model', () => {
  for (const m of lab.MOMENTS) {
    assert.ok(G(m.series), m.id);
    assert.ok(lab.modelsFor(G(m.series), m.cleansed).includes(m.model), m.id);
    const t = m.why(F);
    assert.ok(!/undefined|NaN/.test(t), m.id);
  }
});
