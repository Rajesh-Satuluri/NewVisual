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

export const TREE_DEFAULTS = { maxDepth: 3, minLeaf: 3, lambda: 1, minGain: 1e-9 };

const score = (G, H, lambda) => (G * G) / (H + lambda);

/**
 * Best split of the rows in `inNode` (a boolean mask), scanning each feature
 * in a pre-sorted order — sorting once per tree instead of once per node keeps
 * training fast enough to run live in the browser.
 */
function bestSplit(X, g, h, idx, inNode, orders, { minLeaf, lambda, minGain }) {
  let G = 0, H = 0;
  for (const i of idx) { G += g[i]; H += h[i]; }
  const parent = score(G, H, lambda), n = idx.length;
  let best = null;
  for (let f = 0; f < orders.length; f++) {
    let GL = 0, HL = 0, nL = 0, prev = -1;
    for (const i of orders[f]) {
      if (!inNode[i]) continue;
      if (prev >= 0 && X[prev][f] !== X[i][f] && nL >= minLeaf && n - nL >= minLeaf) {
        const gain = score(GL, HL, lambda) + score(G - GL, H - HL, lambda) - parent;
        if (gain > minGain && (!best || gain > best.gain + 1e-12)) best = { feature: f, threshold: (X[prev][f] + X[i][f]) / 2, gain };
      }
      GL += g[i]; HL += h[i]; nL++; prev = i;
    }
  }
  if (best) {
    best.left = idx.filter(i => X[i][best.feature] < best.threshold);
    best.right = idx.filter(i => X[i][best.feature] >= best.threshold);
  }
  return best;
}

/** Row indices sorted by each feature (ties keep row order). */
export const presort = X => (X.length ? X[0].map((_, f) => X.map((_, i) => i).sort((a, b) => X[a][f] - X[b][f] || a - b)) : []);

/** Grow a tree. Returns the root node; splits are also listed for importance. */
export function fitTree(X, g, h, opts = {}, orders = presort(X)) {
  const o = { ...TREE_DEFAULTS, ...opts };
  const splits = [];
  const inNode = new Uint8Array(X.length);
  const grow = (idx, depth) => {
    let G = 0, H = 0;
    for (const i of idx) { G += g[i]; H += h[i]; }
    const leaf = { leaf: true, value: -G / (H + o.lambda), n: idx.length };
    if (depth >= o.maxDepth || idx.length < 2 * o.minLeaf) return leaf;
    for (const i of idx) inNode[i] = 1;
    const s = bestSplit(X, g, h, idx, inNode, orders, o);
    for (const i of idx) inNode[i] = 0;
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
