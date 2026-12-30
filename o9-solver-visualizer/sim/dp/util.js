// util.js — small numeric helpers shared by the Demand Planning engine.
// Pure functions, no DOM. Null entries are treated as "no value" where noted.

/** Seeded PRNG (mulberry32): same seed ⇒ same sequence. Returns () => [0,1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal draw from a uniform RNG (Box–Muller). */
export function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export const sum = a => a.reduce((s, x) => s + x, 0);
export const mean = a => (a.length ? sum(a) / a.length : NaN);

/** Sample standard deviation (n − 1). */
export function sd(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

/** Quantile with linear interpolation between order statistics (R type 7). */
export function quantile(a, p) {
  const s = [...a].sort((x, y) => x - y);
  if (!s.length) return NaN;
  const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

export const median = a => quantile(a, 0.5);

/** Round to d decimals — used for stable, comparable outputs in traces/tests. */
export const round = (x, d = 4) => (x == null || !Number.isFinite(x)) ? x : Math.round(x * 10 ** d) / 10 ** d;

export const range = n => Array.from({ length: n }, (_, i) => i);
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
