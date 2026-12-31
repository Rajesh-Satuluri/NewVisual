// Group 6 (ML Forecasting) — every number a module quotes is checked against
// the ML engine, so a change to the engine that breaks a caption fails here.
// The heavy runs are done once at the top and shared by the tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as basics from '../../modules/dp/ml-basics.js';
import * as deep from '../../modules/dp/deep-learning.js';
import * as drivers from '../../modules/dp/cml-drivers.js';
import * as objective from '../../modules/dp/cml-objective.js';
import * as strategy from '../../modules/dp/cml-strategy.js';
import * as slicing from '../../modules/dp/cml-slicing.js';
import * as multi from '../../modules/dp/multi-level.js';
import * as explain from '../../modules/dp/explainability.js';
import { QUIZ, SELF_EXPLAIN } from '../../data/dp/g6.js';
import { runML } from '../dp-ml.js';
import { PANEL } from './ml/panel.js';
import { globalVsSliced } from './ml/slicing.js';
import { sum } from './util.js';

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('dp-ml-basics: training error only falls with depth; test error turns back up; regularisation and early stopping help', () => {
  const f = basics.FACTS();
  for (let i = 1; i < f.trainOff.length; i++) assert.ok(f.trainOff[i] < f.trainOff[i - 1], 'training WMAPE falls with depth');
  assert.ok(f.deep.train < 0.01, 'depth 6 nearly memorises the training data');
  assert.ok([2, 3].includes(f.bestDepth), `best depth ${f.bestDepth}`);
  assert.ok(f.deep.test > f.bestTestOff + 0.01, 'test error at depth 6 is clearly above the best');
  assert.ok(f.deep.bestRound < 50, 'early stopping point well before 150 rounds');
  assert.ok(f.deepOn.test < f.deep.test && f.deepOn.train > f.deep.train, 'regularisation: worse train, better test');
  // Bayesian worked example (and the quiz: "about 53, sd about 9")
  assert.ok(near(f.bayes[0].mean, 53.4, 0.1) && near(f.bayes[0].sd, 9.37, 0.01));
  assert.ok(f.bayes[2].sd < f.bayes[1].sd && f.bayes[1].sd < f.bayes[0].sd, 'uncertainty shrinks');
  const b = basics.bayesLevel({ mean: 0, sd: 1 }, 1, [2]);
  assert.ok(near(b[0].mean, 1, 1e-12) && near(b[0].sd, Math.SQRT1_2, 1e-12), 'equal precisions → halfway');
});

test('dp-deep-learning: the network learns, the learning rate matters, overfitting appears; RNN step by hand', () => {
  const f = deep.FACTS();
  assert.ok(f.good.train < f.good.start / 10, 'loss falls by more than 10×');
  assert.ok(f.slow.train > f.good.train * 1.5, 'tiny learning rate is slower');
  assert.equal(f.wildDiverged, true);
  assert.equal(f.params, 37);
  assert.ok(f.long.bestTestEpoch < deep.MAX_EPOCHS && f.long.endTest > f.long.bestTest, 'test loss bottoms out then rises');
  // deterministic
  const a = deep.createNet(6, 7), b = deep.createNet(6, 7);
  assert.deepEqual(a, b);
  // backprop gradient matches a finite difference
  const d = deep.makeData(), X = d.X.slice(0, 36), Y = d.Y.slice(0, 36);
  const net = deep.createNet(4, 3), eps = 1e-6;
  const before = deep.mse(net, X, Y);
  const copy = JSON.parse(JSON.stringify(net)); copy.W2[1] += eps;
  const numeric = (deep.mse(copy, X, Y) - before) / eps;
  const probe = JSON.parse(JSON.stringify(net)); const w = probe.W2[1];
  deep.trainEpoch(probe, X, Y, 1);       // one step with lr 1 moves W2[1] by −gradient
  assert.ok(near(w - probe.W2[1], numeric, 1e-4), `analytic ${w - probe.W2[1]} vs numeric ${numeric}`);
  // RNN worked example
  const r = f.rnn;
  assert.ok(near(r[0].h, Math.tanh(0.8), 1e-12));
  assert.ok(near(r[1].h, Math.tanh(0.4 + 0.5 * Math.tanh(0.8)), 1e-12));
  assert.ok(r[2].h < 0 && r[2].h > -0.2, 'memory keeps step 3 near zero despite a negative input');
});

test('dp-cml-drivers: promotion is the driver that pays; encodings change little on fixed-date holidays; driver control by market', () => {
  const f = drivers.FACTS();
  assert.ok(f.noPromo > f.all + 0.01, `without promo ${f.noPromo} vs ${f.all}`);
  assert.ok(f.none > f.noPromo, 'no business drivers is worst');
  assert.ok(Math.abs(f.flag - f.all) < 0.01 && Math.abs(f.tri - f.all) < 0.01, 'encodings nearly identical here');
  assert.equal(f.promoMonth, 'Sep Y4');
  assert.ok(f.promoWith > f.promoWithout + 5, 'the promo column lifts the promoted month');
  assert.deepEqual(f.encCols, { flag: 1, onehot: 6, triangular: 2 });
  assert.equal(f.decOnehot.holiday_CHRISTMAS, 1);
  assert.equal(f.novTri.holiday_CHRISTMAS_tri, 0.5);
  assert.ok(!f.southFeatures.includes('price') && f.northFeatures.includes('price'));
  assert.deepEqual(f.southLog.map(l => [l.driver, l.action]), [['price', 'excluded'], ['promo', 'neutral-beyond']]);
  assert.equal(f.southPromoMonth, 'May Y5'); assert.equal(f.southStep, 5);
  assert.ok(f.southLong > f.southShort + 5, 'a 12-month promo plan shows the promoted month');
  // the feature table follows the switches
  const t = drivers.featureTable('KIDS-BIKE@N1', { ...drivers.ALL_ON, promo: false, windows: false });
  assert.ok(!t.names.includes('promo') && !t.names.some(n => n.startsWith('window_')) && t.names.includes('price'));
  assert.equal(drivers.featureTable('KIDS-BIKE@N1', { ...drivers.ALL_ON, encoding: 'flag' }).names.filter(n => n === 'is_holiday').length, 1);
});

const OBJ_RUNS = Object.fromEntries(objective.OBJ.map(o => [o.key, runML(PANEL, objective.ML_CFG(o.key))]));

test('dp-cml-objective: distribution maths, the spare part, and the three trained objectives', () => {
  // Tweedie: zero mass + density integrate to 1 with mean μ
  const mu = 1.5, phi = 1.2, rho = 1.5;
  let tot = objective.tweedieZero(mu, phi, rho), m = 0;
  for (let y = 0.0005; y < 40; y += 0.001) { const p = objective.tweedieDensity(y, mu, phi, rho) * 0.001; tot += p; m += y * p; }
  assert.ok(near(tot, 1, 2e-3) && near(m, mu, 2e-3), `${tot} ${m}`);
  // worked example: P(0) 13% → 44% when φ goes 1.2 → 3
  assert.ok(near(objective.tweedieZero(1.5, 1.2, 1.5), 0.13, 0.005) && near(objective.tweedieZero(1.5, 3, 1.5), 0.442, 0.005));
  for (const it of ['SPARE-PART', 'HELMET']) {
    const d = objective.distributionLab(it);
    assert.ok(near(sum(d.obs), 1, 1e-9) && near(sum(d.poisson), 1, 0.01) && near(sum(d.tweedie), 1, 0.01) && near(sum(d.normal) + d.normalNegative, 1, 0.01));
  }
  const s = objective.objectiveSummary(OBJ_RUNS), f = objective.FACTS(s);
  assert.ok(f.spareZeros > 0.4 && f.spareMean < 1, 'the spare part is intermittent');
  assert.ok(f.spareNormalNeg > 0.05 && f.helmetNormalNeg < 0.01, 'normal spills below zero only near zero');
  assert.ok(f.spareTweedieZero11 > f.spareTweedieZero, 'lower ρ → more zero mass');
  assert.ok(f.spare.tweedie < f.spare.regression, 'Tweedie beats squared error on the spare part');
  assert.equal(f.bestOverall, 'poisson');   // "here Poisson edges it overall"
  assert.ok(f.overall.poisson < f.overall.tweedie);
  assert.equal(f.negatives.regression, 0);
  for (const o of objective.OBJ) assert.ok(s[o.key].lossRel.at(-1) < 0.7, 'every objective trains');
});

test('dp-cml-strategy: models per strategy, identical step 1, recursive behind direct beyond step 1, propagation zero at step 1', () => {
  const a = strategy.strategyLab(), b = strategy.strategyLab(PANEL.series, { windows: [] });
  const f = strategy.FACTS(a, b);
  assert.deepEqual(f.models, { direct: 6, recursive: 1, hybrid: 3 });
  assert.equal(f.step1Same, true);
  assert.ok(f.direct < f.recursive, 'direct beats recursive');
  assert.ok(Math.abs(f.hybrid - f.direct) < 0.02, 'hybrid on a par with direct');
  assert.ok(f.recWorseSteps >= 4, `recursive worse at ${f.recWorseSteps} of steps 2–6`);
  assert.ok(f.recStepLast > a.byStep.recursive[0], 'recursive error grows to the last step');
  assert.equal(f.driftFirst, 0);
  assert.ok(f.driftMax > 0.01 && f.driftMax < 0.15, 'propagation present but modest');
  assert.ok(Math.abs(f.recursiveLagsOnly - f.recursive) < 0.02 && Math.abs(f.directLagsOnly - f.direct) < 0.02, '"the switch changes little"');
  assert.deepEqual(f.lags1, [1, 2, 3, 12]); assert.deepEqual(f.lags13, [13, 14, 15, 24]);
  // cutoff 1 is pure recursive
  const c1 = strategy.strategyLab(PANEL.series.slice(0, 10), { cutoff: 1 });
  for (const id in c1.forecasts.hybrid) c1.forecasts.hybrid[id].forEach((v, i) => assert.ok(near(v, c1.forecasts.recursive[id][i], 1e-9)));
});

test('dp-cml-slicing: recommender ranks item first; item slicing helps, region and store slicing hurt', () => {
  const gvs = Object.fromEntries(slicing.ATTRS.map(a => [a, globalVsSliced(PANEL.series, a)]));
  const f = slicing.FACTS(gvs);
  assert.deepEqual(f.ranking, ['item', 'region', 'store']);
  assert.ok(f.itemPromo > 0.3 && f.regionSeason > 0 && f.storeScore < 0.1);
  assert.deepEqual(f.strictIneligible, ['store']);
  assert.ok(f.gain.item > 0 && f.gain.region < 0 && f.gain.store < 0, JSON.stringify(f.gain));
  assert.ok(f.sliced.store > f.sliced.region, 'store slicing is the worst');
  assert.ok(f.kidsSliced < f.kidsGlobal, 'KIDS-BIKE gains from its own model');
  assert.ok(f.spareSliced > f.spareGlobal, 'SPARE-PART loses on its own model');
  assert.deepEqual(f.cuts, ['Jan Y4', 'Apr Y4', 'Jul Y4']);
});

test('dp-multi-level: three iterations, stitched by horizon end, seams measured', () => {
  const lab = multi.horizonLab(), f = multi.FACTS(lab);
  assert.deepEqual(f.iterations.map(i => [i.name, i.level, i.start, i.end, i.groups, i.models]),
    [['short', 'store', 1, 4, 30, 5], ['mid', 'region', 5, 8, 10, 2], ['long', 'item', 9, 12, 5, 1]]);
  assert.equal(f.totalModels, 8);
  assert.deepEqual(f.seams.map(s => s.at), [5, 9]);
  for (const s of f.seams) assert.ok(s.disagreement > 0 && s.jump > 0);
  assert.ok(f.wmape > 0.05 && f.wmape < 0.3);
  const ss = multi.seriesSeams(lab, 'KIDS-BIKE@N1');
  assert.ok(near(ss[0].jump, lab.stitched['KIDS-BIKE@N1'][4] - lab.stitched['KIDS-BIKE@N1'][3], 1e-12));
  // all iterations at store level: the stitched line still has seams (strategy changes)
  const flat = multi.horizonLab('store', 'store');
  assert.deepEqual(flat.iterations.map(i => i.groups), [30, 30, 30]);
});

const EX = runML(PANEL, { focus: 'KIDS-BIKE@N1' });

test('dp-explainability: decompositions add up; SHAP vs stepwise on the promo month and quiet months; gain vs split', () => {
  const f = explain.FACTS(EX);
  assert.equal(f.shapAddsUp, true); assert.equal(f.stepwiseAddsUp, true);
  assert.equal(f.promoStep, 3); assert.equal(f.promoMonth, 'Mar Y5');
  assert.ok(f.promoShap > 5 && f.promoStepwise > 5);
  assert.ok(f.promoStepwise > f.promoShap, 'stepwise credits the promo more than SHAP here');
  assert.ok(f.quietShapPromo.every(v => v < 0), 'SHAP: promo negative in quiet months');
  assert.ok(f.quietStepwisePromo.every(v => v === 0), 'stepwise: promo zero in quiet months');
  assert.equal(f.gainTop, 'Seasonality'); assert.equal(f.splitTop, 'Recent history');
  assert.equal(f.topFeatureGain, 'lag_12'); assert.equal(f.topFeatureSplit, 'lag_1');
  assert.ok(f.priceGain > f.promoGain, 'price important by gain');
  for (const d of EX.decomposition) assert.ok(Math.abs(d.stepwise.steps.find(s => s.driver === 'Price').delta) < 1, 'price has ~no stepwise effect');
  // self-explain numbers ("63 vs 46; baseline about 47, promo about +16; SHAP base ~47, promo +12.5")
  assert.ok(near(f.promoPred, 63, 0.5) && near(EX.decomposition[1].shap.prediction, 46, 0.5));
  assert.ok(near(f.promoBaseline, 47, 0.6) && near(f.promoStepwise, 16, 0.6) && near(f.promoBase, 47, 0.6) && near(f.promoShap, 12.5, 0.1));
  assert.deepEqual(f.order, ['Price', 'Promo', 'Holiday']);
});

test('quiz and self-explain banks: shape for every group-6 module', () => {
  const ids = ['dp-ml-basics', 'dp-deep-learning', 'dp-cml-drivers', 'dp-cml-objective', 'dp-cml-strategy', 'dp-cml-slicing', 'dp-multi-level', 'dp-explainability'];
  for (const id of ids) {
    assert.ok(QUIZ[id]?.length >= 3, id);
    for (const q of QUIZ[id]) { assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4 && q.explanation && q.q); }
    assert.ok(SELF_EXPLAIN[id]?.length >= 1 && SELF_EXPLAIN[id].every(s => s.prompt && s.answer), id);
  }
  for (const m of [basics, deep, drivers, objective, strategy, slicing, multi, explain]) {
    assert.equal(typeof m.mount, 'function');
    assert.ok(m.IQ.length >= 3 && m.IQ.every(x => x.q && x.a && x.tip));
  }
});

// ── Coverage additions: o9 parameter sheet, documented slice scoring, hybrid / decomposition specifics ──
test('dp-ml-basics: CML parameter sheet carries the Guide defaults; Model Horizon must divide the period', () => {
  const by = Object.fromEntries(basics.CML_PARAMS.map(x => [x.name, x]));
  assert.equal(by['CML Objective Function'].def, 'tweedie');
  assert.match(by['CML Leaves'].def, /150 weekly.*64 monthly/);
  assert.match(by['CML Min Leaf Data'].def, /50 weekly.*20 monthly/);
  assert.equal(by['CML Estimators'].def, '100');
  assert.equal(by['CML Feature Importance Type'].def, 'gain');
  assert.match(by['ML Driver Lead / Lag'].def, /lead 3.*lag 2/);
  assert.match(by['Tweedie Variance Power'].def, /none stated/, 'the Guide gives a range, not a default power');
  assert.deepEqual(basics.modelHorizonOptions(104), [1, 2, 4, 8, 13, 26, 52, 104]);
  assert.ok(basics.GUIDE_MH_EXAMPLE.listed.every(d => 104 % d === 0), 'every value the Guide lists divides 104');
  assert.deepEqual(basics.modelHorizonOptions(104).filter(d => !basics.GUIDE_MH_EXAMPLE.listed.includes(d)), [8], 'the Guide list omits only 8');
  assert.equal(basics.directModels(104, 4), 26); assert.equal(basics.directModels(104, 13), 8);
  assert.throws(() => basics.directModels(104, 5));
  assert.ok(basics.IQ.length >= 4);
});

test('dp-cml-slicing: documented components on the worked example and the balanced panel', () => {
  const e = slicing.EX;
  assert.deepEqual(slicing.EX_SIZES, [18, 6, 3, 2, 1]);
  assert.equal(e.medianBalance, 0.5);
  assert.equal(Math.round(e.iqrScore * 100) / 100, 0.67);
  assert.equal(Math.round(e.imbalancePenalty * 100) / 100, 3.6);
  assert.equal(Math.round(e.sliceCountPenalty * 1000) / 1000, 0.167);
  assert.ok(e.maxSize < 45000, 'no ×2 boost in the example');
  const by = Object.fromEntries(slicing.DOC.map(r => [r.label, r]));
  assert.ok(Math.abs(by.item.composite - by.store.composite) < 1e-9, 'item and store tie on size-only scoring');
  assert.equal(slicing.DOC[0].scaled, 99); assert.equal(slicing.DOC.at(-1).scaled, 1);
  assert.equal(slicing.DOC.at(-1).label, 'store × item');
  assert.ok(slicing.IQ.some(x => /Median Balance/.test(x.a) && /1–99/.test(x.a)));
});

test('coverage text: hybrid specifics, decomposition limits, driver catalogue, Multi-CML workflow; triangular labelled as interpretation', () => {
  const drvIQ = drivers.IQ.find(x => /triangular/i.test(x.a));
  assert.match(drvIQ.a, /our interpretation/);
  assert.ok(strategy.IQ.some(x => /40%/.test(x.a) && /multiple/.test(x.a)));
  assert.ok(explain.IQ.some(x => /global/.test(x.a) && /not available for backtests/.test(x.a)));
  assert.ok(multi.IQ.some(x => /irreversible/.test(x.a) && /Python infrastructure/.test(x.a)));
});
