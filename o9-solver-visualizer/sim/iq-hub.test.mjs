// Interview Q&A hub (components/iq-hub.js) used by #interview and #dp-interview:
// every bank question becomes exactly one row, rows carry the (moduleId, index)
// key the module's own Q&A tab uses for edits, levels follow module levels, and
// the filter/sort behaves like the Kafka Study Hub's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, levelOf, LEVELS } from '../components/iq-hub.js';
import { supplyRows } from '../modules/interview.js';
import { dpRows } from '../modules/dp/interview.js';
import { INTERVIEW, QUESTION_COUNT } from '../data/interview-bank.js';
import { DP_INTERVIEW, DP_QUESTION_COUNT } from '../data/dp-interview-bank.js';
import { MODULES } from '../components/nav.js';
import { DP_MODULES } from '../components/dp-curriculum.js';
import { keyFor } from '../components/iq-overrides.js';
import { IQ_LEVELS, ratedLevel } from '../data/iq-levels.js';

const sets = [
  ['supply', supplyRows, INTERVIEW, QUESTION_COUNT, MODULES],
  ['dp', dpRows, DP_INTERVIEW, DP_QUESTION_COUNT, DP_MODULES],
];

for (const [name, rowsOf, bank, count, mods] of sets) {
  test(`${name}: one row per bank question, keyed like the module tab`, () => {
    const rows = rowsOf();
    assert.equal(rows.length, count);
    const keys = new Set(rows.map(r => keyFor(r.moduleId, r.idx)));
    assert.equal(keys.size, rows.length, 'override keys are unique');
    for (const e of bank) e.questions.forEach((qq, i) => {
      const r = rows.find(x => x.moduleId === e.moduleId && x.idx === i);
      assert.ok(r, `${e.moduleId}:${i}`);
      assert.equal(r.q, qq.q); assert.equal(r.a, qq.a);
      assert.ok(LEVELS.includes(r.level));
      assert.equal(r.level, ratedLevel(e.moduleId, i), `${e.moduleId}:${i} uses its own rating`);
    });
  });

  test(`${name}: filter by level, module, group and text; sorted easy → hard`, () => {
    const rows = rowsOf();
    assert.equal(filterRows(rows).length, rows.length);
    const sorted = filterRows(rows).map(r => LEVELS.indexOf(r.level));
    assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b));
    for (const lv of LEVELS) assert.ok(filterRows(rows, { level: lv }).every(r => r.level === lv));
    const mid = rows[0].moduleId;
    assert.equal(filterRows(rows, { scope: mid }).length, rows.filter(r => r.moduleId === mid).length);
    const g = rows[0].group;
    assert.equal(filterRows(rows, { scope: 'group:' + g }).length, rows.filter(r => r.group === g).length);
    assert.equal(filterRows(rows, { text: 'zzqqxx-no-match' }).length, 0);
    const word = rows[5].q.replace(/<[^>]+>/g, '').split(/\s+/).find(w => w.length > 6);
    assert.ok(filterRows(rows, { text: word.toUpperCase() }).length >= 1);
  });
}

test('levels map from module levels; unknown defaults to medium', () => {
  assert.equal(levelOf('Beginner'), 'easy');
  assert.equal(levelOf('Core'), 'medium');
  assert.equal(levelOf('Advanced'), 'hard');
  assert.equal(levelOf(undefined), 'medium');
});

test('every interview question has exactly one difficulty rating', () => {
  const banks = [...INTERVIEW, ...DP_INTERVIEW];
  assert.deepEqual(Object.keys(IQ_LEVELS).sort(), banks.map(e => e.moduleId).sort(), 'one rating string per module, no strays');
  for (const e of banks) {
    assert.match(IQ_LEVELS[e.moduleId], /^[emh]+$/, e.moduleId);
    assert.equal(IQ_LEVELS[e.moduleId].length, e.questions.length, `${e.moduleId}: one letter per question — re-rate after adding or removing a question`);
  }
  const all = banks.flatMap(e => [...IQ_LEVELS[e.moduleId]]);
  for (const c of 'emh') assert.ok(all.includes(c), `some questions are rated ${c}`);
});
