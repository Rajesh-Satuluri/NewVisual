// hierarchy.js — forecasting across levels (step 1.9).
//
// Leaves are item × location × channel. Higher levels are sums of leaves.
// Three ways to get a consistent forecast across levels:
//   top-down   forecast the parent, split to children by mix %
//   bottom-up  forecast every leaf, sum up
//   middle-out forecast a middle level, sum up AND split down
// plus reconciliation: scale independently-made child forecasts so they add
// up to the parent. The mix window (how many recent months the split uses)
// is the "flexible window for disaggregation profiles".
import { sum } from './util.js';

export const LEVELS = {
  total:           { label: 'Total',                key: () => 'ALL' },
  family:          { label: 'Family',               key: s => s.family },
  item:            { label: 'Item',                 key: s => s.item },
  'item-location': { label: 'Item × Location',      key: s => `${s.item}@${s.location}` },
  leaf:            { label: 'Item × Location × Channel', key: s => s.id },
};
export const LEVEL_ORDER = ['total', 'family', 'item', 'item-location', 'leaf'];

/** Sum leaves into groups at a level. Returns [{ key, level, members, history }]. */
export function aggregate(leaves, level) {
  const keyOf = LEVELS[level].key, groups = new Map();
  for (const s of leaves) {
    const k = keyOf(s);
    if (!groups.has(k)) groups.set(k, { key: k, level, members: [], history: Array(s.history.length).fill(0) });
    const g = groups.get(k);
    g.members.push(s.id);
    s.history.forEach((v, t) => { g.history[t] += v; });
  }
  return [...groups.values()];
}

/**
 * Mix %: each child's share of the group's volume over the last `window`
 * periods ('all' = whole history). If the window holds no volume, split
 * equally. Returns { [childId]: share } with shares summing to 1.
 */
export function mix(children, window = 'all') {
  const slice = h => (window === 'all' ? h : h.slice(-window));
  const vols = children.map(c => sum(slice(c.history)));
  const total = sum(vols);
  return Object.fromEntries(children.map((c, i) => [c.id, total ? vols[i] / total : 1 / children.length]));
}

/** Split a parent forecast by shares. Returns { [childId]: number[] }. */
export function topDown(parentForecast, shares) {
  return Object.fromEntries(Object.entries(shares).map(([id, w]) => [id, parentForecast.map(v => v * w)]));
}

/** Sum child forecasts. */
export function bottomUp(childForecasts) {
  const arrs = Object.values(childForecasts);
  return arrs[0].map((_, t) => sum(arrs.map(a => a[t])));
}

/**
 * Proportional reconciliation: scale each child so, period by period, the
 * children sum to the parent. If the children sum to zero in a period, the
 * parent is split equally.
 */
export function reconcile(parentForecast, childForecasts) {
  const ids = Object.keys(childForecasts);
  const out = Object.fromEntries(ids.map(id => [id, []]));
  parentForecast.forEach((p, t) => {
    const s = sum(ids.map(id => childForecasts[id][t]));
    ids.forEach(id => out[id].push(s ? childForecasts[id][t] * p / s : p / ids.length));
  });
  return out;
}

/** Children of a group at the next level down (or at a given lower level). */
export function childrenOf(leaves, level, key, childLevel) {
  const inGroup = leaves.filter(s => LEVELS[level].key(s) === key);
  return aggregate(inGroup, childLevel).map(g => ({ id: g.key, history: g.history, members: g.members }));
}
