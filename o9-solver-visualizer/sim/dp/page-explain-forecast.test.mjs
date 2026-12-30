// Phase 7 page dp-explain-forecast — the scenario engine is deterministic,
// every scenario's miss is real and its fix really reduces the error on the
// documented metric (re-checked here from the raw arrays with the engine's
// own metric functions), answers/options are valid, grading is a pure
// function, and every link points at a real DP module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as S from './scenarios.js';
import * as pg from '../../modules/dp/explain-forecast.js';
import { wmape, bias, scorecard } from './accuracy.js';
import { cleanse } from './outliers.js';
import { applyTimeFence } from './consensus.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';
import { LABELS, PROMO_MONTHS } from './series.js';

const ALL = S.scenarios();
const DP_IDS = new Set(DP_MODULES.map(m => m.id));

test('about 40 scenarios, generated deterministically, unique ids, every cause represented equally', () => {
  assert.equal(ALL.length, S.COUNT);
  assert.equal(S.COUNT, 40);
  assert.equal(new Set(ALL.map(s => s.id)).size, ALL.length);
  ALL.forEach((s, i) => { assert.equal(s.id, `f${i}`); assert.equal(S.scenario(i), s); });
  // a fresh module instance regenerates exactly the same set
  return import('./scenarios.js?fresh=1').then(F => {
    const again = F.scenarios();
    assert.deepEqual(again.map(s => [s.id, s.cause, s.series, s.cut, s.forecast, s.fixed, s.answer, s.options]),
      ALL.map(s => [s.id, s.cause, s.series, s.cut, s.forecast, s.fixed, s.answer, s.options]));
    for (const c of S.CAUSE_ORDER) assert.equal(ALL.filter(s => s.cause === c).length, S.COUNT / S.CAUSE_ORDER.length, c);
    assert.equal(new Set(ALL.map(s => `${s.cause}|${s.series}|${s.cut}`)).size, ALL.length, 'no two scenarios share cause, series and cut');
  });
});

test('each miss is real and the fix reduces the error on its documented metric', () => {
  for (const s of ALL) {
    assert.equal(s.actual.length, S.H); assert.equal(s.forecast.length, S.H); assert.equal(s.fixed.length, S.H);
    const metric = a => (s.metric === 'absBias' ? Math.abs(bias(s.actual, a)) : wmape(s.actual, a));
    const before = metric(s.forecast), after = metric(s.fixed);
    if (s.metric === 'absBias') assert.ok(before >= S.THRESH.minAbsBias, `${s.id} cumulative miss ${before}`);
    else assert.ok(wmape(s.actual, s.forecast) >= S.THRESH.minWmape, `${s.id} miss ${before}`);
    assert.ok(after < before, `${s.id} fix must reduce error`);
    assert.ok((before - after) / before >= S.THRESH.minGain - 1e-12, `${s.id} gain ${(before - after) / before}`);
    assert.deepEqual(s.before, scorecard(s.actual, s.forecast));
    assert.deepEqual(s.after, scorecard(s.actual, s.fixed));
    s.errors.forEach((e, i) => assert.ok(Math.abs(e - (s.forecast[i] - s.actual[i])) < 1e-9));
  }
  // intermittent scenarios use cumulative error; every other cause uses WMAPE
  for (const s of ALL) assert.equal(s.metric, s.cause === 'intermittent' ? 'absBias' : 'wmape', s.id);
});

test('the injected cause is really present in the evidence', () => {
  for (const s of ALL) {
    const i = s.info;
    if (s.cause === 'outlier') {
      assert.equal(s.history[i.s], i.keyed);
      assert.ok(cleanse(s.history).changes.some(c => c.t === i.s), `${s.id} rolling band flags the keyed month`);
      assert.equal(s.answer.where, LABELS[i.s]);
    }
    if (s.cause === 'promo') { assert.ok(PROMO_MONTHS.has(i.p) && i.p >= s.cut && i.p < s.cut + S.H); assert.ok(s.forecast[i.p - s.cut] < s.actual[i.p - s.cut], `${s.id} promo month under-forecast`); }
    if (s.cause === 'override') { assert.ok(Math.abs(s.finalVsStat) > 0.08); assert.deepEqual(s.fixed, s.stat); assert.equal(s.answer.where, S.SYSTEMATIC); }
    if (s.cause === 'fence') {
      const f = applyTimeFence(s.stat, s.fixed, S.FENCE);
      assert.deepEqual(f.plan, s.forecast);
      assert.ok(f.events.some(e => e.t === i.i0), `${s.id} the fence acted on the adjusted month`);
      assert.equal(s.answer.where, LABELS[s.cut + i.i0]);
    }
    if (s.cause === 'mix') { assert.notEqual(i.staleShare.toFixed(4), i.freshShare.toFixed(4)); }
    if (s.cause === 'intermittent') { assert.ok(['intermittent', 'lumpy'].includes(i.demandClass)); assert.notEqual(i.chosen, i.fixModel); assert.ok(i.zeros >= 2); }
    if (s.cause === 'npi') { assert.ok(s.history.length <= 6 && s.start > 0); assert.ok(s.before.bias < 0, `${s.id} flat forecast under the ramp`); }
    if (s.cause === 'season') assert.equal(s.answer.where, LABELS[s.cut + i.worst]);
    if (s.cause === 'lag') assert.match(s.setup.version, new RegExp(LABELS[s.cut - 1 - i.s]));
  }
  // both directions of the seasonality mismatch appear
  const dirs = new Set(ALL.filter(s => s.cause === 'season').map(s => s.info.flat));
  assert.equal(dirs.size, 2);
});

test('answers and options are valid', () => {
  for (const s of ALL) {
    assert.equal(s.answer.cause, s.cause);
    assert.equal(s.answer.lever, S.CAUSES[s.cause].lever);
    for (const q of S.QUESTIONS) {
      const o = s.options[q];
      assert.ok(o.length >= 3, `${s.id} ${q} has ≥3 options`);
      assert.equal(new Set(o).size, o.length, `${s.id} ${q} distinct`);
      assert.equal(o.filter(x => x === s.answer[q]).length, 1, `${s.id} ${q} answer exactly once`);
    }
    assert.equal(s.options.cause.length, 5);
    s.options.cause.forEach(c => assert.ok(S.CAUSES[c]));
    s.options.lever.forEach(l => assert.ok(S.LEVERS[l]));
    assert.ok(s.miss.length >= 1 && s.miss.every(t => t >= s.cut && t < s.cut + S.H));
    assert.ok(s.cut + S.H <= LABELS.length);
    assert.ok(S.explain(s).length > 80 && !/undefined|NaN/.test(S.explain(s)), `${s.id} explanation`);
  }
});

test('grading is a pure function of the scenario and the answers', () => {
  const s = ALL[0];
  const right = { ...s.answer };
  const wrongCause = s.options.cause.find(c => c !== s.answer.cause);
  assert.deepEqual(S.grade(s, right), { per: { cause: true, where: true, lever: true }, right: 3, total: 3, correct: true });
  const g = S.grade(s, { ...right, cause: wrongCause });
  assert.equal(g.right, 2); assert.equal(g.correct, false); assert.equal(g.per.cause, false);
  assert.deepEqual(S.grade(s, {}), { per: { cause: false, where: false, lever: false }, right: 0, total: 3, correct: false });
  const ans = { cause: s.answer.cause };
  S.grade(s, ans);
  assert.deepEqual(ans, { cause: s.answer.cause }, 'grade does not mutate answers');
  for (const x of ALL) assert.equal(S.grade(x, x.answer).correct, true);
});

test('links point at real DP modules and their files exist', () => {
  for (const c of S.CAUSE_ORDER) {
    const id = S.CAUSES[c].module;
    assert.ok(DP_IDS.has(id), id);
    assert.ok(pg.MODULE_TITLES[id], id);
    assert.ok(existsSync(new URL(`../../modules/dp/${id.slice(3)}.js`, import.meta.url)), id);
  }
  for (const id of Object.keys(pg.MODULE_TITLES)) assert.ok(DP_IDS.has(id), id);
  for (const c of S.CAUSE_ORDER) assert.ok(pg.SIGNATURES[c], c);
});

test('page helpers: chart window, series alignment, resume, score line, FACTS', () => {
  for (const s of ALL) {
    const cs = pg.chartSeries(s);
    assert.equal(cs.to, s.cut + S.H - 1);
    assert.equal(cs.labels.length, cs.n);
    for (let i = 0; i < S.H; i++) { assert.equal(cs.act[s.cut + i - cs.from], s.actual[i]); assert.equal(cs.fc[s.cut + i - cs.from], s.forecast[i]); }
    assert.ok(cs.hist.slice(0, s.cut - cs.from).every(v => v != null));
  }
  assert.equal(pg.resumeIndex({}), 0);
  assert.equal(pg.resumeIndex({ f0: { correct: true }, f1: { correct: true } }), 2);
  assert.equal(pg.resumeIndex({ f0: { correct: false } }), 0);
  assert.match(pg.scoreLine({ attempted: 3, correct: 2 }), /2 of 3/);
  assert.match(pg.scoreLine({ attempted: 0, correct: 0 }), /No scenarios/);
  const F = pg.FACTS();
  assert.equal(F.count, 40);
  assert.ok(F.minGain >= S.THRESH.minGain);
  assert.ok(Math.abs(F.meanGain - ALL.reduce((a, s) => a + s.gain, 0) / ALL.length) < 1e-12);
  assert.equal(pg.CATEGORY, 'dp-explain');
});
