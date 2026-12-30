// Reference pages dp-glossary and dp-cheatsheet — the glossary contract
// (DP_TERMS shape, coverage, module links) and every worked example on the
// cheat sheet, re-derived from the engine wherever an engine function exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DP_TERMS, filterTerms, letterOf, categoryCounts, plain } from '../../modules/dp/glossary.js';
import { EX, sections, missingTerms, modelsNeeded } from '../../modules/dp/cheatsheet.js';
import { DP_MODULES, DP_GROUP_ORDER } from '../../components/dp-curriculum.js';
import { fitModel } from './models.js';
import { mad, mape, wmape, bias, rmse, trackingSignal, scorecard } from './accuracy.js';
import { holdout, rollingOrigin } from './backtest.js';
import { difference } from './regression.js';
import { intermittency, demandClass, DEMAND_CLASS_CUTS } from './segmentation.js';
import { mix, topDown, bottomUp, reconcile } from './hierarchy.js';
import { weightedConsensus, weightsFromAccuracy, atLag, fva, applyTimeFence } from './consensus.js';
import { loss, GBM_DEFAULTS } from './ml/gbm.js';
import { STRATEGIES } from './ml/strategy.js';

const close = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b}`);
const IDS = new Set(DP_MODULES.map(m => m.id));

// ── Glossary ───────────────────────────────────────────────────────────────
test('DP_TERMS: at least 75 terms, unique, well-formed', () => {
  assert.ok(DP_TERMS.length >= 75, `only ${DP_TERMS.length} terms`);
  const names = DP_TERMS.map(x => plain(x.t).toLowerCase());
  assert.equal(new Set(names).size, names.length, 'duplicate term');
  for (const x of DP_TERMS) {
    assert.deepEqual(Object.keys(x).sort(), ['c', 'd', 'm', 't'], x.t);
    assert.ok(typeof x.t === 'string' && x.t.trim().length > 1, 'term text');
    const d = plain(x.d);
    assert.ok(d.length >= 60 && d.split(/\s+/).length >= 10, `definition too short: ${x.t}`);
    assert.ok(!plain(x.t).toLowerCase().split(' ').every(w => d.toLowerCase().startsWith(w)) || d.length > 80, 'definition is not just the term');
  }
});

test('every term links to a real DP module and every category is a populated DP group', () => {
  for (const x of DP_TERMS) {
    assert.ok(IDS.has(x.m), `${x.t}: ${x.m} is not a DP module`);
    assert.ok(DP_GROUP_ORDER.includes(x.c), `${x.t}: unknown category ${x.c}`);
  }
  for (const { c, n } of categoryCounts()) assert.ok(n >= 4, `${c} has ${n} terms`);
  // the brief's ML vocabulary is present
  for (const w of ['Slicing', 'Multi-Level, Multi-Horizon', 'Tweedie', 'SHAP', 'Driver Control', 'Direct Strategy', 'Time Fence', 'Forecast Value Added'])
    assert.ok(DP_TERMS.some(x => x.t.includes(w)), `missing ${w}`);
  // and every module is taught by at least one term
  const used = new Set(DP_TERMS.map(x => x.m));
  assert.deepEqual(DP_MODULES.filter(m => !used.has(m.id)).map(m => m.id), []);
});

test('glossary helpers: letter, search, category and letter filters', () => {
  assert.equal(letterOf('Naïve Forecast'), 'N');
  assert.equal(letterOf('<em>Éclair</em>'), 'E');
  assert.equal(letterOf('3-way'), '#');
  const all = filterTerms(DP_TERMS);
  assert.equal(all.length, DP_TERMS.length);
  for (let i = 1; i < all.length; i++) assert.ok(plain(all[i - 1].t).localeCompare(plain(all[i].t)) <= 0, 'sorted A–Z');
  const tw = filterTerms(DP_TERMS, { q: 'tweedie' });
  assert.ok(tw.length >= 1 && tw.every(x => (x.t + x.d).toLowerCase().includes('tweedie')));
  const ml = filterTerms(DP_TERMS, { cat: 'ML Forecasting' });
  assert.ok(ml.length && ml.every(x => x.c === 'ML Forecasting'));
  const w = filterTerms(DP_TERMS, { letter: 'W' });
  assert.ok(w.length && w.every(x => letterOf(x.t) === 'W'));
  assert.deepEqual(filterTerms(DP_TERMS, { q: 'zzqx-no-such' }), []);
});

// ── Cheat sheet: structure and glossary integration ───────────────────────
test('cheat sheet sections link to real modules and existing glossary terms', () => {
  const secs = sections();
  assert.ok(secs.length >= 10);
  assert.deepEqual(missingTerms(), []);
  for (const s of secs) { assert.ok(IDS.has(s.m), s.m); assert.ok(s.items.length >= 1); }
  const text = JSON.stringify(secs);
  for (const w of ['MAPE', 'WMAPE', 'Tracking', 'RMSE', 'Holt', 'multiplicative', 'Rolling origin', 'FVA', 'Middle-out', 'mix', 'frozen', 'Hybrid', 'Tweedie', 'Poisson', 'ADI'])
    assert.ok(text.includes(w), `cheat sheet lacks ${w}`);
});

// ── Cheat sheet: worked examples against the engine ───────────────────────
test('baselines: naïve and moving average from the engine; weighted MA by hand', () => {
  assert.equal(fitModel('naive', EX.naive.y, {}, 1).forecast[0], EX.naive.f);
  assert.equal(fitModel('movingAverage', EX.ma.y, { k: EX.ma.k }, 1).forecast[0], EX.ma.f);
  const last = EX.wma.y.slice(-EX.wma.w.length);
  close(last.reduce((s, v, i) => s + v * EX.wma.w[i], 0), EX.wma.f, 1e-9, 'WMA');
  close(EX.wma.w.reduce((a, b) => a + b, 0), 1, 1e-12, 'weights sum');
});

test('SES and Holt updates match the engine', () => {
  const s = fitModel('ses', [EX.ses.level, EX.ses.y, 0], { alpha: EX.ses.alpha });
  close(s.state.level[1], EX.ses.next, 1e-9, 'SES');
  const h = fitModel('holt', [...EX.holt.y, 0], { alpha: EX.holt.alpha, beta: EX.holt.beta });
  close(h.state.level[1], EX.holt.level, 1e-9); close(h.state.trend[1], EX.holt.trend, 1e-9);
  close(h.state.level[2], EX.holt.newLevel, 1e-9); close(h.state.trend[2], EX.holt.newTrend, 1e-9);
  close(EX.holt.newLevel + EX.holt.newTrend, EX.holt.f1, 1e-9); close(EX.holt.newLevel + 2 * EX.holt.newTrend, EX.holt.f2, 1e-9);
  // the engine's own forecast from the three points (padded) uses the step-3 state, so check fitted[3] = ℓ₂ + b₂
  close(h.fitted[3], EX.holt.f1, 1e-9, 'Holt one-step');
});

// Build a season-2 series whose start-up state equals the example's (ℓ, b, s),
// with the example's actual as the first smoothed period (engine start-up:
// ℓ = mean(season 1), b = (mean(season 2) − mean(season 1)) / m, s_i from season 1).
function hwSeries({ level, trend, s, y }, mult) {
  const m = 2, y0 = mult ? level * s : level + s, y1 = 2 * level - y0;
  const y3 = 2 * (level + m * trend) - y;
  return [y0, y1, y, y3, level, level];
}

test('Holt–Winters additive and multiplicative updates match the engine', () => {
  for (const [key, name, mult] of [['hwAdd', 'holtWinters', false], ['hwMult', 'holtWintersMult', true]]) {
    const e = EX[key];
    const r = fitModel(name, hwSeries(e, mult), { alpha: e.alpha, beta: e.beta, gamma: e.gamma, m: 2 });
    close(r.state.level[1], e.level, 1e-9, key + ' start level'); close(r.state.trend[1], e.trend, 1e-9, key + ' start trend');
    close(r.state.season[0], e.s, 1e-9, key + ' start season');
    close(r.fitted[2], e.fitted, 1e-9, key + ' fitted');
    close(r.state.level[2], e.newLevel, 0.005, key + ' level');
    close(r.state.trend[2], e.newTrend, 0.005, key + ' trend');
    close(r.state.season[2], e.newS, mult ? 0.0005 : 1e-9, key + ' season');
  }
});

test('differencing matches the engine', () => {
  assert.deepEqual(difference(EX.diff.y, 1), EX.diff.d1);
  assert.deepEqual(difference(EX.diff.y, 2), EX.diff.d2);
});

test('accuracy metrics match the engine', () => {
  const { A, F } = EX.acc, sc = scorecard(A, F);
  close(mad(A, F), EX.acc.mad, 1e-9, 'MAD');
  close(mape(A, F).value, EX.acc.mape, 0.0005, 'MAPE');
  close(wmape(A, F), EX.acc.wmape, 1e-9, 'WMAPE');
  close(bias(A, F), EX.acc.bias, 0.0005, 'bias');
  close(rmse(A, F), EX.acc.rmse, 0.005, 'RMSE');
  close(trackingSignal(A, F), EX.acc.ts, 0.005, 'TS');
  close(sc.accuracy, EX.acc.accuracy, 1e-9, 'accuracy');
  assert.ok(sc.mape > sc.wmape, 'the prose says MAPE > WMAPE here');
});

test('holdout and rolling-origin examples match the engine', () => {
  const h = holdout(EX.holdout.y, 'naive', {}, EX.holdout.h, false);
  assert.deepEqual(h.forecast, Array(EX.holdout.h).fill(EX.holdout.f));
  close(h.score.wmape, EX.holdout.wmape, 0.00005, 'holdout WMAPE');
  const r = rollingOrigin(EX.rolling.y, 'naive', {}, { origins: EX.rolling.origins, h: EX.rolling.h, tune: false });
  assert.deepEqual(r.runs.flatMap(x => x.forecast), EX.rolling.forecasts);
  assert.deepEqual(r.runs.flatMap(x => x.actual), EX.rolling.actuals);
  close(r.score.wmape, EX.rolling.wmape, 0.00005, 'rolling WMAPE');
});

test('best-fit and ensemble arithmetic', () => {
  const [winner] = Object.entries(EX.bestFit.scores).sort((a, b) => a[1] - b[1])[0];
  assert.equal(winner, EX.bestFit.winner);
  close(EX.bestFit.top.reduce((a, b) => a + b, 0) / EX.bestFit.top.length, EX.bestFit.ensemble, 1e-9);
});

test('lag example: atLag picks the right version and the APEs are right', () => {
  const t = EX.lag.t, vers = [3, 2, 1].map(L => { const cycle = t - L + 1, fc = Array(L).fill(0); fc[L - 1] = EX.lag.byLag[L]; return { cycle, forecast: fc }; });
  for (const L of [1, 2, 3]) {
    assert.equal(atLag(vers, t, L), EX.lag.byLag[L]);
    close(Math.abs(EX.lag.byLag[L] - EX.lag.actual) / EX.lag.actual, EX.lag.ape[L], 0.0005, 'APE lag ' + L);
  }
});

test('FVA example matches the engine', () => {
  const r = fva([EX.fva.actual], EX.fva.steps.map(([name, v]) => ({ name, forecast: [v] })));
  r.forEach((s, i) => { close(s.wmape, EX.fva.wmape[i], 1e-9, s.name); close(s.fvaVsPrevious, EX.fva.fva[i], 1e-9, s.name + ' FVA'); });
  assert.equal(r[2].addsValue, false); assert.equal(r[3].addsValue, true);
});

test('mix %, top-down, bottom-up and reconciliation match the engine', () => {
  const kids = Object.entries(EX.hier.hist).map(([id, v]) => ({ id, history: [v / 2, v / 2] }));
  const sh = mix(kids);
  for (const k in EX.hier.shares) close(sh[k], EX.hier.shares[k], 1e-12, 'share ' + k);
  const td = topDown([EX.hier.family], sh);
  for (const k in EX.hier.td) close(td[k][0], EX.hier.td[k], 1e-9, 'td ' + k);
  const bu = Object.fromEntries(Object.entries(EX.hier.bu).map(([k, v]) => [k, [v]]));
  assert.equal(bottomUp(bu)[0], EX.hier.buSum);
  const rec = reconcile([EX.hier.family], bu);
  for (const k in EX.hier.rec) close(rec[k][0], EX.hier.rec[k], 0.05, 'reconciled ' + k);
});

test('weighted consensus and accuracy weights match the engine', () => {
  const streams = Object.fromEntries(Object.entries(EX.cons.streams).map(([k, v]) => [k, [v]]));
  close(weightedConsensus(streams, EX.cons.w).forecast[0], EX.cons.f, 1e-9, 'consensus');
  const track = Object.fromEntries(Object.entries(EX.cons.past).map(([k, v]) => [k, [v]]));
  const r = weightsFromAccuracy(track, [EX.cons.pastActual]);
  for (const k in EX.cons.accW) { close(r.wmape[k], EX.cons.accWmape[k], 1e-9, 'wmape ' + k); close(r.weights[k], EX.cons.accW[k], 0.0005, 'w ' + k); }
});

test('time-fence example matches the engine', () => {
  const { previous, proposed, frozen, slush, tolerance, plan } = EX.fence;
  const r = applyTimeFence(previous, proposed, { frozen, slush, tolerance });
  r.plan.forEach((v, i) => close(v, plan[i], 1e-9, 'period ' + i));
});

test('ML strategies: model counts; objectives: losses match the engine', () => {
  assert.deepEqual([...STRATEGIES].sort(), Object.keys(EX.strat.models).sort());
  for (const s of STRATEGIES) assert.equal(modelsNeeded(s, EX.strat.H, EX.strat.C), EX.strat.models[s]);
  assert.equal(EX.obj.rho, GBM_DEFAULTS.rho, 'the example uses the engine default power');
  for (const k of ['small', 'large']) {
    const { y, mu } = EX.obj[k];
    close(loss('regression', 0, [y], [mu]), EX.obj[k].se, 1e-9, k + ' squared');
    close(loss('poisson', 0, [y], [mu]), EX.obj[k].poisson, 0.0005, k + ' poisson');
    close(loss('tweedie', EX.obj.rho, [y], [mu]), EX.obj[k].tweedie, k === 'small' ? 0.0005 : 0.00005, k + ' tweedie');
  }
  assert.ok(EX.obj.small.poisson > 10 * EX.obj.large.poisson, 'log-link loss judges the small-series miss far harsher');
});

test('demand-class examples match the engine and its cut-offs', () => {
  assert.deepEqual(DEMAND_CLASS_CUTS, { adi: 1.32, cv2: 0.49 });
  for (const k of ['smooth', 'intermittent', 'lumpy']) {
    const e = EX.cls[k], i = intermittency(e.y);
    close(i.adi, e.adi, 1e-9, k + ' ADI'); close(i.cv2, e.cv2, 0.0005, k + ' CV²');
    assert.equal(demandClass(i), e.cls);
  }
});

test('coverage additions: CML parameter section in the cheat sheet; new glossary terms; corrected slice-recommender and assortment entries', () => {
  const cml = sections().find(s => s.id === 'cml');
  assert.ok(cml, 'cheat sheet has a CML parameter section');
  const text = cml.items.flat().join(' ');
  for (const w of ['CML Leaves', '150 weekly', 'CML Min Leaf Data', 'CML Estimators', 'tweedie', '1, 2, 4, 8, 13, 26, 52, 104', 'lead 3']) assert.ok(text.includes(w), `CML section lacks ${w}`);
  const T = Object.fromEntries(DP_TERMS.map(x => [x.t, x]));
  for (const t of ['Demand Assumption (DA)', 'Demand Latency', 'Model Horizon (CML)']) assert.ok(T[t], `missing ${t}`);
  assert.equal(T['Demand Latency'].m, 'dp-dsi');
  assert.ok(!/not documented/.test(T['Slice Recommender'].d) && /1–99/.test(T['Slice Recommender'].d));
  assert.ok(!/not generated or published/.test(T['Assortment'].d));
});
