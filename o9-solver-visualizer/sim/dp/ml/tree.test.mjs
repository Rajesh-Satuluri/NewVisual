// Step 2.2 — regression tree on gradients/hessians.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitTree, predictTree, leafCount } from './tree.js';

// Squared error from a zero start: g = 0 − y, h = 1.
const sq = y => ({ g: y.map(v => -v), h: y.map(() => 1) });

test('one split by hand: x = 1…4, y = 1, 1, 5, 5 → split at 2.5, leaves 1 and 5, gain 16 = SSE reduction', () => {
  const X = [[1], [2], [3], [4]], { g, h } = sq([1, 1, 5, 5]);
  const { root, splits } = fitTree(X, g, h, { maxDepth: 1, minLeaf: 1, lambda: 0 });
  assert.equal(root.threshold, 2.5);
  assert.equal(root.left.value, 1); assert.equal(root.right.value, 5);
  assert.equal(root.gain, 16);          // total SSE around the mean 3 is 16; both halves are pure
  assert.equal(splits.length, 1);
  assert.equal(predictTree(root, [0]), 1); assert.equal(predictTree(root, [9]), 5);
});

test('the tree picks the informative feature and ignores noise', () => {
  const X = [[0, 7], [0, 2], [0, 9], [1, 3], [1, 8], [1, 1]], { g, h } = sq([10, 10, 10, 30, 30, 30]);
  const { root } = fitTree(X, g, h, { maxDepth: 1, minLeaf: 1, lambda: 0 });
  assert.equal(root.feature, 0); assert.equal(root.threshold, 0.5);
});

test('λ shrinks leaves toward zero: leaf = −G/(H+λ)', () => {
  const { root } = fitTree([[1], [2]], [-4, -4], [1, 1], { maxDepth: 0, lambda: 2 });
  assert.equal(root.value, 2);   // 8 / (2 + 2)
});

test('minLeaf and maxDepth limit growth', () => {
  const X = Array.from({ length: 12 }, (_, i) => [i]), { g, h } = sq(X.map(([v]) => v * v));
  const t = fitTree(X, g, h, { maxDepth: 3, minLeaf: 3, lambda: 0 }).root;
  assert.ok(leafCount(t) <= 4, 'at most 12 / 3 leaves');
  const leaves = n => (n.leaf ? [n] : [...leaves(n.left), ...leaves(n.right)]);
  assert.ok(leaves(t).every(l => l.n >= 3), 'every leaf keeps at least minLeaf rows');
  assert.equal(leafCount(fitTree(X, g, h, { maxDepth: 1, minLeaf: 1, lambda: 0 }).root), 2);
});

test('a constant target gives no split', () => {
  const { root } = fitTree([[1], [2], [3], [4]], [-5, -5, -5, -5], [1, 1, 1, 1], { lambda: 0, minLeaf: 1 });
  assert.equal(root.leaf, true); assert.equal(root.value, 5);
});
