// tree.js — a regression tree grown on gradients and hessians (step 2.2).
//
// This is the decision-tree building block of gradient boosting (the Guide:
// CML "leverages decision tree-based algorithms"). Each node is split where
// it most improves the objective:
//
//   gain  = G_L²/(H_L+λ) + G_R²/(H_R+λ) − G²/(H+λ)
//   leaf  = −G / (H+λ)
//
// G and H are the sums of first and second derivatives of the loss. For
// squared error (g = prediction − y, h = 1, λ = 0) the gain is exactly the
// reduction in squared error and the leaf is the mean residual — so the same
// tree serves squared error, Poisson and Tweedie objectives.
import { sum } from '../util.js';

export const TREE_DEFAULTS = { maxDepth: 3, minLeaf: 3, lambda: 1, minGain: 1e-9 };

const score = (G, H, lambda) => (G * G) / (H + lambda);

/** Best split of the given row indices, or null. */
function bestSplit(X, g, h, idx, { minLeaf, lambda, minGain }) {
  const G = sum(idx.map(i => g[i])), H = sum(idx.map(i => h[i]));
  const parent = score(G, H, lambda);
  let best = null;
  for (let f = 0; f < X[0].length; f++) {
    const order = [...idx].sort((a, b) => X[a][f] - X[b][f]);
    let GL = 0, HL = 0;
    for (let k = 0; k < order.length - 1; k++) {
      GL += g[order[k]]; HL += h[order[k]];
      const nL = k + 1, nR = order.length - nL;
      const v = X[order[k]][f], next = X[order[k + 1]][f];
      if (v === next || nL < minLeaf || nR < minLeaf) continue;
      const gain = score(GL, HL, lambda) + score(G - GL, H - HL, lambda) - parent;
      if (gain > minGain && (!best || gain > best.gain + 1e-12)) best = { feature: f, threshold: (v + next) / 2, gain, left: order.slice(0, nL), right: order.slice(nL) };
    }
  }
  return best;
}

/** Grow a tree. Returns the root node; splits are also listed for importance. */
export function fitTree(X, g, h, opts = {}) {
  const o = { ...TREE_DEFAULTS, ...opts };
  const splits = [];
  const grow = (idx, depth) => {
    const G = sum(idx.map(i => g[i])), H = sum(idx.map(i => h[i]));
    const leaf = { leaf: true, value: -G / (H + o.lambda), n: idx.length };
    if (depth >= o.maxDepth || idx.length < 2 * o.minLeaf) return leaf;
    const s = bestSplit(X, g, h, idx, o);
    if (!s) return leaf;
    splits.push({ feature: s.feature, threshold: s.threshold, gain: s.gain, depth });
    return { feature: s.feature, threshold: s.threshold, gain: s.gain, n: idx.length, left: grow(s.left, depth + 1), right: grow(s.right, depth + 1) };
  };
  const root = grow(X.map((_, i) => i), 0);
  return { root, splits };
}

/** Predict one row: go left when x[feature] < threshold. */
export function predictTree(node, x) {
  while (!node.leaf) node = x[node.feature] < node.threshold ? node.left : node.right;
  return node.value;
}

/** Number of leaves (for display). */
export const leafCount = node => (node.leaf ? 1 : leafCount(node.left) + leafCount(node.right));
