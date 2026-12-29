import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readiness } from '../modules/dashboard.js';

const base = (over = {}) => ({
  mastered: 0, total: 38,
  decisions: { attempted: 0, correct: 0 }, rca: { attempted: 0, correct: 0 }, explain: { attempted: 0, correct: 0 },
  mock: { attempted: 0, got: 0 }, srs: { learned: 0, deck: 100 },
  ...over,
});

test('readiness: zero progress scores 0, full progress scores 100', () => {
  assert.equal(readiness(base()).score, 0);
  const full = readiness(base({
    mastered: 38, decisions: { attempted: 10, correct: 10 }, rca: { attempted: 10, correct: 10 }, explain: { attempted: 10, correct: 10 },
    mock: { attempted: 16, got: 16 }, srs: { learned: 100, deck: 100 },
  }));
  assert.equal(full.score, 100);
  assert.equal(full.band, 'Interview-ready');
});

test('readiness: a perfect but tiny practice sample earns only partial credit', () => {
  const r = readiness(base({ decisions: { attempted: 3, correct: 3 } }));
  assert.equal(r.parts.find((p) => p.label === 'Practice accuracy').points, 3); // 30 × 1.0 × 3/30
});

test('readiness: weights sum to 100 and mastery alone is worth 40', () => {
  const r = readiness(base({ mastered: 38 }));
  assert.equal(r.parts.reduce((a, p) => a + p.weight, 0), 100);
  assert.equal(r.score, 40);
});
