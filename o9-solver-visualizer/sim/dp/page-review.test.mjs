// Phase 7 pages dp-review, dp-dashboard, dp-master-map — the DP flashcard deck
// (ids unique, prefixed apart from Supply, size = quiz questions + glossary
// terms, works with an empty glossary), the DP readiness score (bounds,
// monotonicity, documented weights), the master map (covers every DP module,
// every prerequisite resolves to a real id or group) and the dashboard's pure
// computations driven by a fake store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDpDeck, filterDeck, deckStatus, statusByGroup, lapsesByModule, schedule,
  readDpSrs, writeDpSrs, DP_SRS_KEY, DP_CARD_PREFIX,
} from '../../data/dp-review.js';
import { buildDeck } from '../../data/review.js';
import { DP_QUIZ_BANK } from '../../data/dp-banks.js';
import { DP_TERMS } from '../../modules/dp/glossary.js';
import { DP_MODULES, DP_GROUP_ORDER, DP_PAGES } from '../../components/dp-curriculum.js';
import { intervalLabel, sessionSummary } from '../../modules/dp/review.js';
import {
  computeDp, dpReadiness, weakSpots, nextBest, DP_READINESS_WEIGHTS, DP_FULL_CREDIT, MOCK_CREDIT,
} from '../../modules/dp/dashboard.js';
import {
  resolvePrereq, prereqEdges, prereqIds, unlocks, moduleStatus, mapModel, PAGE_SECTIONS, GROUP_BLURB,
} from '../../modules/dp/master-map.js';

const NQ = Object.values(DP_QUIZ_BANK).reduce((a, qs) => a + qs.length, 0);
const DAY = 86400000, NOW = Date.UTC(2026, 0, 15);
const fakeTerms = n => Array.from({ length: n }, (_, i) => ({ t: `Term ${i}`, d: `Def ${i}`, c: 'Cat', m: DP_MODULES[i % DP_MODULES.length].id }));

// ── Deck ────────────────────────────────────────────────────────────────────
test('deck size = quiz questions + glossary terms; works with 0 and with 80 terms', () => {
  assert.equal(buildDpDeck().length, NQ + DP_TERMS.length);
  assert.equal(buildDpDeck(DP_QUIZ_BANK, []).length, NQ);
  assert.equal(buildDpDeck(DP_QUIZ_BANK, fakeTerms(80)).length, NQ + 80);
  assert.equal(buildDpDeck(DP_QUIZ_BANK, undefined).length, NQ + DP_TERMS.length);
  assert.equal(buildDpDeck({}, []).length, 0);
  assert.ok(NQ >= 3 * DP_MODULES.length, 'every DP module has at least 3 quiz questions');
});

test('card ids are unique, carry the dp prefix and never collide with Supply card ids', () => {
  const terms = [...fakeTerms(80), { t: 'Term 3', d: 'dup', c: 'Cat', m: 'dp-ses' }];   // a duplicate term
  for (const deck of [buildDpDeck(), buildDpDeck(DP_QUIZ_BANK, terms)]) {
    const ids = deck.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const c of deck) {
      assert.ok(c.id.startsWith(DP_CARD_PREFIX[c.kind]), c.id);
      assert.ok(c.id.startsWith('dp'), c.id);
      assert.ok(c.front && c.back !== undefined);
    }
    const supply = new Set(buildDeck().map(c => c.id));
    assert.ok(ids.every(id => !supply.has(id)));
  }
});

test('quiz cards carry the correct option and the module group; filters split the deck exactly', () => {
  const deck = buildDpDeck(DP_QUIZ_BANK, fakeTerms(16));
  const c = deck.find(x => x.id === 'dpq:dp-ses:0');
  const q = DP_QUIZ_BANK['dp-ses'][0];
  assert.ok(c.back.includes(q.options[q.answer]));
  assert.equal(c.group, DP_MODULES.find(m => m.id === 'dp-ses').group);
  assert.ok(deck.filter(x => x.kind === 'quiz').every(x => DP_GROUP_ORDER.includes(x.group)));
  const byGroup = DP_GROUP_ORDER.reduce((a, g) => a + filterDeck(deck, { group: g }).length, 0);
  assert.equal(byGroup, deck.length);
  assert.equal(filterDeck(deck, { kind: 'quiz' }).length, NQ);
  assert.equal(filterDeck(deck, { kind: 'glossary' }).length, 16);
});

test('deck status partitions the deck; per-group status sums to the whole; lapses by module', () => {
  const deck = buildDpDeck(DP_QUIZ_BANK, []);
  const s0 = deckStatus(deck, {}, NOW);
  assert.deepEqual([s0.deck, s0.due, s0.fresh, s0.later, s0.learned], [NQ, 0, NQ, 0, 0]);
  const states = {};
  states[deck[0].id] = schedule(undefined, 'good', NOW - 2 * DAY);   // due (1-day interval, 2 days ago)
  states[deck[1].id] = schedule(undefined, 'easy', NOW);             // later
  states[deck[2].id] = schedule(undefined, 'again', NOW - DAY);      // due, lapse
  const s = deckStatus(deck, states, NOW);
  assert.equal(s.due + s.fresh + s.later, s.deck);
  assert.deepEqual([s.due, s.later, s.learned, s.lapses], [2, 1, 2, 1]);
  assert.ok(s.nextDue);
  const g = statusByGroup(deck, states, NOW);
  assert.equal(g.length, DP_GROUP_ORDER.length);
  assert.equal(g.reduce((a, x) => a + x.deck, 0), deck.length);
  assert.equal(g.reduce((a, x) => a + x.due, 0), 2);
  assert.deepEqual(lapsesByModule(deck, states), { [deck[2].moduleId]: 1 });
});

test('the DP store uses only its own key, never the Supply key', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(DP_SRS_KEY, 'o9scs-dp-srs-v1');
  assert.deepEqual(readDpSrs(storage), {});
  writeDpSrs({ 'dpq:dp-ses:0': { reps: 1 } }, storage);
  assert.deepEqual([...mem.keys()], ['o9scs-dp-srs-v1']);
  assert.deepEqual(readDpSrs(storage), { 'dpq:dp-ses:0': { reps: 1 } });
  mem.set(DP_SRS_KEY, 'not json'); assert.deepEqual(readDpSrs(storage), {});
  mem.set(DP_SRS_KEY, '[1,2]'); assert.deepEqual(readDpSrs(storage), {});
});

test('review page helpers: interval preview follows the scheduler; session summary tallies', () => {
  assert.equal(intervalLabel(undefined, 'again', NOW), '1 min');
  assert.equal(intervalLabel(undefined, 'good', NOW), '1 d');
  assert.equal(intervalLabel(undefined, 'easy', NOW), '4 d');
  const st = schedule(schedule(undefined, 'good', NOW), 'good', NOW);
  assert.equal(intervalLabel(st, 'good', NOW), `${Math.round(3 * 2.5)} d`);
  const s = sessionSummary(['again', 'good', 'good', 'easy', 'hard']);
  assert.deepEqual([s.again, s.hard, s.good, s.easy, s.n, s.recall], [1, 1, 2, 1, 5, 80]);
  assert.equal(sessionSummary([]).recall, 0);
});

// ── Readiness ───────────────────────────────────────────────────────────────
const ids = DP_MODULES.map(m => m.id);
function fake({ done = 0, quiz = 0, quizBest = 1, mock = [], explain = [], learned = 0 } = {}) {
  const deck = buildDpDeck(DP_QUIZ_BANK, []);
  const srs = {};
  deck.slice(0, learned).forEach(c => { srs[c.id] = schedule(undefined, 'good', NOW); });
  const q = {};
  ids.slice(0, quiz).forEach(id => { q[id] = { score: quizBest * 3, total: 3, best: quizBest * 3, passed: quizBest >= 0.67 }; });
  return computeDp({
    now: NOW, deck, srs, quiz: q,
    done: [...ids.slice(0, done), 'what-is-solver', 'not-a-module'],          // Supply / junk ids ignored
    mock: Object.fromEntries(mock.map((r, i) => [`dpm${i}`, { rated: r, moduleId: ids[i % ids.length] }])),
    explain: Object.fromEntries(explain.map((e, i) => [`dpx${i}`, e])),
  });
}

test('weights are documented, sum to 100, and each part = weight × fraction', () => {
  const W = DP_READINESS_WEIGHTS;
  assert.equal(Object.values(W).reduce((a, b) => a + b, 0), 100);
  const r = dpReadiness(fake({ done: 10 }));
  assert.deepEqual(r.parts.map(p => p.key).sort(), Object.keys(W).sort());
  r.parts.forEach(p => assert.equal(p.weight, W[p.key]));
  const m = r.parts.find(p => p.key === 'mastery');
  assert.ok(Math.abs(m.frac - 10 / DP_MODULES.length) < 1e-12);
  assert.equal(r.score, Math.round(W.mastery * 10 / DP_MODULES.length));
  assert.deepEqual(MOCK_CREDIT, { got: 1, shaky: 0.5, missed: 0 });
});

test('readiness is 0 with no progress, 100 with everything maxed, always within [0,100]', () => {
  const zero = dpReadiness(fake());
  assert.equal(zero.score, 0); assert.equal(zero.band, 'Getting started');
  const full = dpReadiness(fake({
    done: ids.length, quiz: ids.length, quizBest: 1, learned: NQ,
    mock: Array(DP_FULL_CREDIT.mock).fill('got'),
    explain: Array(DP_FULL_CREDIT.explain).fill({ correct: true, right: 4, total: 4 }),
  }));
  assert.equal(full.score, 100); assert.equal(full.band, 'Interview-ready');
  full.parts.forEach(p => assert.equal(p.frac, 1));
  // out-of-range inputs are clamped
  const odd = dpReadiness(fake({ explain: [{ correct: false, right: 9, total: 3 }, { right: -2, total: 3 }] }));
  assert.ok(odd.score >= 0 && odd.score <= 100);
  odd.parts.forEach(p => assert.ok(p.frac >= 0 && p.frac <= 1));
});

test('readiness is monotone: more mastery, practice, better ratings or learned cards never lower it', () => {
  const s = o => dpReadiness(fake(o)).score;
  let prev = -1;
  for (const done of [0, 5, 12, 30, ids.length]) { const v = s({ done }); assert.ok(v >= prev); prev = v; }
  prev = -1;
  for (const learned of [0, 20, 60, NQ]) { const v = s({ learned }); assert.ok(v >= prev); prev = v; }
  prev = -1;
  for (let n = 0; n <= 20; n += 4) { const v = s({ mock: Array(n).fill('got') }); assert.ok(v >= prev); prev = v; }
  assert.ok(s({ mock: Array(16).fill('got') }) > s({ mock: Array(16).fill('shaky') }));
  assert.ok(s({ mock: Array(16).fill('shaky') }) > s({ mock: Array(16).fill('missed') }));
  assert.ok(s({ explain: Array(10).fill({ correct: true }) }) > s({ explain: Array(10).fill({ correct: false, right: 2, total: 4 }) }));
  assert.ok(s({ quiz: 12, quizBest: 1 }) > s({ quiz: 12, quizBest: 1 / 3 }));
  // volume cap: 2-of-2 perfect does not count as full marks
  const two = dpReadiness(fake({ mock: ['got', 'got'] })).parts.find(p => p.key === 'mock');
  assert.ok(Math.abs(two.frac - 2 / DP_FULL_CREDIT.mock) < 1e-12);
});

// ── Dashboard computations ──────────────────────────────────────────────────
test('computeDp counts only DP ids, groups mastery in curriculum order, tallies every store', () => {
  const d = fake({ done: 9, quiz: 12, quizBest: 1 / 3, mock: ['got', 'shaky', 'missed', 'got'], explain: [{ correct: true }, { correct: false, right: 1, total: 4 }], learned: 7 });
  assert.equal(d.mastered, 9);
  assert.equal(d.total, DP_MODULES.length);
  assert.deepEqual(d.groups.map(g => g.g), DP_GROUP_ORDER);
  assert.equal(d.groups.reduce((a, g) => a + g.got, 0), 9);
  assert.equal(d.groups.reduce((a, g) => a + g.total, 0), DP_MODULES.length);
  assert.equal(d.groups.reduce((a, g) => a + g.attempted, 0), 3);   // quizzes 10–12 attempted, not done
  assert.deepEqual([d.quiz.attempted, d.quiz.passed], [12, 0]);
  assert.ok(Math.abs(d.quiz.avg - 1 / 3) < 1e-12);
  assert.deepEqual([d.mock.answered, d.mock.got, d.mock.shaky, d.mock.missed, d.mock.credit], [4, 2, 1, 1, 2.5]);
  assert.deepEqual([d.explain.attempted, d.explain.correct, d.explain.credit], [2, 1, 1.25]);
  assert.deepEqual([d.srs.learned, d.srs.later, d.srs.fresh], [7, 7, NQ - 7]);
  // Supply quiz records are ignored
  assert.equal(computeDp({ quiz: { 'what-is-solver': { score: 3, total: 3, passed: true } }, deck: [] }).quiz.attempted, 0);
});

test('weak spots rank failed quizzes, missed mock answers and review lapses; group filter works', () => {
  const deck = buildDpDeck(DP_QUIZ_BANK, []);
  const lapsed = deck.find(c => c.moduleId === 'dp-holt');
  const d = computeDp({
    now: NOW, deck, done: [],
    quiz: { 'dp-ses': { score: 0, total: 3, best: 0, passed: false }, 'dp-naive': { score: 2, total: 3, best: 2, passed: true } },
    mock: { a: { rated: 'missed', moduleId: 'dp-fva' }, b: { rated: 'shaky', moduleId: 'dp-fva' }, c: { rated: 'got', moduleId: 'dp-naive' } },
    srs: { [lapsed.id]: { ease: 2, interval: 0, reps: 0, lapses: 2, due: NOW + 60000 } },
  });
  const ws = weakSpots(d);
  assert.deepEqual(ws.map(w => w.id), ['dp-fva', 'dp-ses', 'dp-holt']);
  assert.deepEqual(ws.map(w => w.score), [1.5, 1, 0.5]);
  assert.ok(!ws.some(w => w.id === 'dp-naive'));
  const g = DP_MODULES.find(m => m.id === 'dp-ses').group;
  assert.ok(weakSpots(d, { group: g }).every(w => w.group === g));
  assert.deepEqual(weakSpots(computeDp({ deck })), []);
});

test('next-best modules are unmastered with all prerequisites mastered; attempted ones come first', () => {
  const d0 = computeDp({ deck: [] });
  assert.deepEqual(nextBest(d0).map(n => n.id), ['dp-what-is-dp']);   // the only start module
  const d1 = computeDp({ deck: [], done: ['dp-what-is-dp'] });
  const n1 = nextBest(d1, { limit: 50 });
  assert.ok(n1.length > 1);
  n1.forEach(n => { assert.ok(!d1.done.has(n.id)); prereqIds(n.id).forEach(p => assert.ok(d1.done.has(p))); });
  const last = n1[n1.length - 1].id;
  const d2 = computeDp({ deck: [], done: ['dp-what-is-dp'], quiz: { [last]: { score: 1, total: 3, best: 1, passed: false } } });
  assert.equal(nextBest(d2)[0].id, last);
  const all = computeDp({ deck: [], done: ids });
  assert.deepEqual(nextBest(all), []);
});

// ── Master map ──────────────────────────────────────────────────────────────
test('master map covers every DP module exactly once, in 8 groups, plus all 12 pages', () => {
  const M = mapModel();
  assert.equal(M.groups.length, 8);
  assert.deepEqual(M.groups.map(g => g.g), DP_GROUP_ORDER);
  const shown = M.groups.flatMap(g => g.mods.map(m => m.id));
  assert.equal(shown.length, 47);
  assert.deepEqual([...shown].sort(), [...ids].sort());
  assert.equal(M.mastered + M.attempted + M.ready + M.locked, 47);
  DP_GROUP_ORDER.forEach(g => assert.ok(GROUP_BLURB[g], g));
  const pages = PAGE_SECTIONS.flatMap(s => s.items.map(p => p.id));
  assert.equal(pages.length, 12);
  assert.deepEqual(pages.sort(), DP_PAGES.map(p => p.id).sort());
});

test('every prerequisite resolves to a real module id or group; no free text, no self-loops, no cycles', () => {
  const real = new Set(ids);
  for (const m of DP_MODULES) {
    const refs = resolvePrereq(m);
    assert.ok(refs.length >= 1, m.id);
    for (const r of refs) {
      assert.notEqual(r.type, 'text', `${m.id}: unresolved prereq "${r.text}"`);
      if (r.type === 'module') { assert.ok(real.has(r.id)); assert.notEqual(r.id, m.id); }
      if (r.type === 'group') assert.ok(DP_GROUP_ORDER.includes(r.group));
    }
  }
  assert.deepEqual(DP_MODULES.filter(m => resolvePrereq(m)[0].type === 'start').map(m => m.id), ['dp-what-is-dp']);
  const edges = prereqEdges();
  edges.forEach(e => { assert.ok(real.has(e.from)); assert.ok(real.has(e.to)); });
  // acyclic: a topological order exists
  const indeg = new Map(ids.map(i => [i, 0])); edges.forEach(e => indeg.set(e.to, indeg.get(e.to) + 1));
  const queue = ids.filter(i => indeg.get(i) === 0); let seen = 0;
  while (queue.length) { const n = queue.shift(); seen++; edges.filter(e => e.from === n).forEach(e => { indeg.set(e.to, indeg.get(e.to) - 1); if (!indeg.get(e.to)) queue.push(e.to); }); }
  assert.equal(seen, ids.length);
  // the multi-prereq module resolves both parts; group prereqs expand to the whole group
  assert.deepEqual(prereqIds('dp-to-supply'), ['dp-consensus', 'dp-dsi']);   // a label wins over a group name
  assert.deepEqual(prereqIds('dp-dsi'), DP_MODULES.filter(m => m.group === 'DP Foundations').map(m => m.id));
  assert.ok(unlocks('dp-what-is-dp').includes('dp-demand-types'));
});

test('module status follows mastery, quiz attempts and prerequisites', () => {
  const done = new Set(['dp-what-is-dp']);
  assert.equal(moduleStatus('dp-what-is-dp', done), 'mastered');
  assert.equal(moduleStatus('dp-demand-types', done), 'ready');
  assert.equal(moduleStatus('dp-demand-types', done, { 'dp-demand-types': { passed: false } }), 'attempted');
  assert.equal(moduleStatus('dp-planning-vs-forecasting', done), 'locked');
  assert.equal(moduleStatus('dp-demand-types', new Set()), 'locked');
});
