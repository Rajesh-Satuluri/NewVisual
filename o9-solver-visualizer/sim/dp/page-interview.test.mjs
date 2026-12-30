// Phase 7 pages dp-interview / dp-mock-interview — the DP interview bank covers
// every DP module live from its IQ export, counts are consistent, every question
// is complete, cross-module links point at real DP modules, nothing is
// duplicated, and the mock-round builder respects its length / group / mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DP_MODULES, DP_GROUP_ORDER } from '../../components/dp-curriculum.js';
import {
  DP_INTERVIEW, DP_ALL_QUESTIONS, DP_QUESTION_COUNT, DP_GROUPS, DP_IQ_BY_ID, DP_MODULE_QUESTION_COUNT,
} from '../../data/dp-interview-bank.js';
import { IQ_CROSS, CROSS_ID, CROSS_GROUP } from '../../data/dp/iq-cross.js';
import { filterQuestions } from '../../modules/dp/interview.js';
import { buildRound, roundPool, rngFrom, summarizeRound, lifetimeStats, LENGTHS } from '../../modules/dp/mock-interview.js';

const IDS = new Set(DP_MODULES.map(m => m.id));
const strip = s => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

test('bank covers all 47 DP modules, in DP_MODULES order, with the live IQ arrays', async () => {
  assert.equal(DP_MODULES.length, 47);
  const modEntries = DP_INTERVIEW.filter(e => e.moduleId !== CROSS_ID);
  assert.deepEqual(modEntries.map(e => e.moduleId), DP_MODULES.map(m => m.id));
  for (const m of DP_MODULES) {
    const mod = await import(`../../modules/dp/${m.id.slice(3)}.js`);
    assert.ok(Array.isArray(mod.IQ) && mod.IQ.length >= 3, `${m.id} IQ`);
    assert.equal(DP_IQ_BY_ID[m.id], mod.IQ, `${m.id} is imported live, not copied`);
    const e = modEntries.find(x => x.moduleId === m.id);
    assert.equal(e.group, m.group); assert.equal(e.label, m.label);
  }
  // Groups follow the curriculum order, then the cross-module group.
  assert.deepEqual(DP_GROUPS, [...DP_GROUP_ORDER, CROSS_GROUP]);
  // Entries are grouped: each group's entries are contiguous.
  const seq = DP_INTERVIEW.map(e => e.group).filter((g, i, a) => g !== a[i - 1]);
  assert.equal(new Set(seq).size, seq.length);
});

test('counts are consistent across the exports', () => {
  const sum = DP_INTERVIEW.reduce((s, e) => s + e.questions.length, 0);
  assert.equal(DP_QUESTION_COUNT, sum);
  assert.equal(DP_ALL_QUESTIONS.length, DP_QUESTION_COUNT);
  assert.equal(DP_MODULE_QUESTION_COUNT + IQ_CROSS.length, DP_QUESTION_COUNT);
  assert.equal(DP_GROUPS.reduce((s, g) => s + DP_ALL_QUESTIONS.filter(q => q.group === g).length, 0), DP_QUESTION_COUNT);
  assert.ok(IQ_CROSS.length >= 18 && IQ_CROSS.length <= 25, `about 20 cross questions, got ${IQ_CROSS.length}`);
});

test('every question has q / a / tip, unique ids, and links to real DP modules', () => {
  const ids = new Set();
  for (const x of DP_ALL_QUESTIONS) {
    for (const k of ['q', 'a', 'tip']) assert.ok(typeof x[k] === 'string' && x[k].trim().length > 10, `${x.id} ${k}`);
    assert.ok(!ids.has(x.id), `dup id ${x.id}`); ids.add(x.id);
    assert.ok(x.links.length >= 1, `${x.id} links`);
    for (const l of x.links) assert.ok(IDS.has(l), `${x.id} links to unknown ${l}`);
    if (x.moduleId !== CROSS_ID) assert.ok(IDS.has(x.moduleId));
  }
  for (const c of IQ_CROSS) {
    assert.ok(Array.isArray(c.links) && c.links.length >= 1);
    assert.equal(new Set(c.links).size, c.links.length, `duplicate link in "${c.q}"`);
    assert.match(c.a, /<(ul|ol|p)>/, 'answers are HTML');
  }
});

test('no duplicate questions anywhere in the bank', () => {
  const seen = new Map();
  for (const x of DP_ALL_QUESTIONS) {
    const k = strip(x.q);
    assert.ok(!seen.has(k), `"${x.q}" in ${x.id} and ${seen.get(k)}`);
    seen.set(k, x.id);
  }
});

test('interview filter: group, module and text combine', () => {
  assert.equal(filterQuestions(DP_ALL_QUESTIONS).length, DP_QUESTION_COUNT);
  const ml = filterQuestions(DP_ALL_QUESTIONS, { group: 'ML Forecasting' });
  assert.ok(ml.length > 0 && ml.every(q => q.group === 'ML Forecasting'));
  const ses = filterQuestions(DP_ALL_QUESTIONS, { moduleId: 'dp-ses' });
  assert.equal(ses.length, DP_IQ_BY_ID['dp-ses'].length);
  const tw = filterQuestions(DP_ALL_QUESTIONS, { text: 'TWEEDIE' });
  assert.ok(tw.length >= 2 && tw.some(q => q.moduleId === CROSS_ID));
  assert.equal(filterQuestions(DP_ALL_QUESTIONS, { group: 'DP Foundations', moduleId: 'dp-ses' }).length, 0);
  assert.equal(filterQuestions(DP_ALL_QUESTIONS, { text: 'zzqqxx-no-match' }).length, 0);
});

test('mock round builder respects length, group and mode, and is deterministic with a seed', () => {
  for (const n of LENGTHS) {
    const r = buildRound(DP_ALL_QUESTIONS, { length: n, rng: rngFrom(n) });
    assert.equal(r.length, n);
    assert.equal(new Set(r.map(q => q.id)).size, n, 'no repeats in a round');
  }
  for (const g of DP_GROUPS) {
    const avail = DP_ALL_QUESTIONS.filter(q => q.group === g).length;
    const r = buildRound(DP_ALL_QUESTIONS, { length: 12, group: g, rng: rngFrom(7) });
    assert.equal(r.length, Math.min(12, avail), g);
    assert.ok(r.every(q => q.group === g));
  }
  const big = buildRound(DP_ALL_QUESTIONS, { length: 10_000, rng: rngFrom(1) });
  assert.equal(big.length, DP_QUESTION_COUNT, 'length capped at what is available');
  assert.deepEqual(buildRound(DP_ALL_QUESTIONS, { length: 8, rng: rngFrom(42) }).map(q => q.id),
    buildRound(DP_ALL_QUESTIONS, { length: 8, rng: rngFrom(42) }).map(q => q.id));
  assert.notDeepEqual(buildRound(DP_ALL_QUESTIONS, { length: 8, rng: rngFrom(42) }).map(q => q.id),
    buildRound(DP_ALL_QUESTIONS, { length: 8, rng: rngFrom(43) }).map(q => q.id));

  const ratings = { [DP_ALL_QUESTIONS[0].id]: { rated: 'missed' }, [DP_ALL_QUESTIONS[1].id]: { rated: 'shaky' }, [DP_ALL_QUESTIONS[2].id]: { rated: 'got' } };
  const weak = buildRound(DP_ALL_QUESTIONS, { length: 8, mode: 'weak', ratings, rng: rngFrom(3) });
  assert.deepEqual(weak.map(q => q.id).sort(), [DP_ALL_QUESTIONS[0].id, DP_ALL_QUESTIONS[1].id].sort());
  assert.equal(roundPool(DP_ALL_QUESTIONS, { mode: 'unseen', ratings }).length, DP_QUESTION_COUNT - 3);
  assert.equal(buildRound(DP_ALL_QUESTIONS, { mode: 'weak', group: 'ML Forecasting', ratings }).length,
    [0, 1].filter(i => DP_ALL_QUESTIONS[i].group === 'ML Forecasting').length);
  assert.equal(buildRound(DP_ALL_QUESTIONS, { mode: 'weak', ratings: {} }).length, 0);
});

test('round summary and lifetime stats tally correctly', () => {
  const set = DP_ALL_QUESTIONS.slice(0, 4);
  const s = summarizeRound(set, { [set[0].id]: 'got', [set[1].id]: 'shaky', [set[2].id]: 'missed' }, { [set[0].id]: 200000 }, 120);
  assert.deepEqual(s.tally, { got: 1, shaky: 1, missed: 1 });
  assert.equal(s.unrated, 1); assert.equal(s.rated, 3); assert.equal(s.over, 1);
  assert.ok(Math.abs(s.score - 0.5) < 1e-12);
  const st = lifetimeStats({ [set[0].id]: { rated: 'got' }, [set[1].id]: { rated: 'missed' }, 'bogus:0': { rated: 'got' } }, DP_ALL_QUESTIONS);
  assert.equal(st.rated, 2); assert.equal(st.got, 1); assert.equal(st.missed, 1);
  assert.equal(st.groups[set[0].group].rated, set[0].group === set[1].group ? 2 : 1);
});
