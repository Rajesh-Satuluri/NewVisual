// series.js — the illustrative demand dataset every Demand Planning page uses.
//
// Monthly buckets: 36 months of history (Jan Y1 … Dec Y3) and a 12-month
// horizon (Jan Y4 … Dec Y4). One bike company, so the Demand side tells the
// same story as the Supply side's worked example. All numbers are generated
// from a seed; no tenant or customer data.
//
// Hierarchy (leaf = item × location × channel):
//   Family  BIKES : CITY-BIKE (seasonal), E-BIKE (trend), KIDS-BIKE (promo-driven)
//   Family  PARTS : HELMET (stable, one injected outlier), SPARE-WHEEL (intermittent),
//                   E-KIT (new product, launched Y3)
//   Locations DC-NORTH, DC-SOUTH · Channels RETAIL, ONLINE (for CITY-BIKE only)
import { mulberry32, gauss, range } from './util.js';

export const SEASON = 12;
export const HISTORY = 36;
export const HORIZON = 12;
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** Period labels for t = 0 … HISTORY + HORIZON − 1, e.g. 'Jan Y1'. */
export const LABELS = range(HISTORY + HORIZON).map(t => `${MONTHS[t % 12]} Y${Math.floor(t / 12) + 1}`);

// Seasonal shape (multiplicative index, mean 1): spring–summer peak for bikes.
export const BIKE_SEASON = [0.55, 0.6, 0.85, 1.1, 1.3, 1.45, 1.5, 1.35, 1.05, 0.85, 0.65, 0.75];
// Christmas is the one holiday driver: kids' bikes and helmets are gifted.
const isHoliday = t => t % 12 === 11 ? 1 : 0;

/**
 * Archetype specs. Each leaf has a share of its item so the hierarchy is real
 * (children sum to the parent), and the mix drifts a little over time so
 * the disaggregation window matters.
 */
export const ARCHETYPES = {
  stable:       { label: 'Stable',       note: 'Flat level with noise; one data error in month 20.' },
  trend:        { label: 'Trend',        note: 'Steady growth month on month.' },
  seasonal:     { label: 'Seasonal',     note: 'A strong spring–summer peak every year.' },
  promo:        { label: 'Promo-driven', note: 'Baseline plus lifts in promotion months, price-sensitive, Christmas gifting.' },
  intermittent: { label: 'Intermittent', note: 'Many zero months, occasional orders of varying size.' },
  npi:          { label: 'New product',  note: 'Launched in month 25 (Jan Y3) — only one year of history.' },
};

export const ITEMS = [
  { item: 'CITY-BIKE',   family: 'BIKES', archetype: 'seasonal' },
  { item: 'E-BIKE',      family: 'BIKES', archetype: 'trend' },
  { item: 'KIDS-BIKE',   family: 'BIKES', archetype: 'promo' },
  { item: 'HELMET',      family: 'PARTS', archetype: 'stable' },
  { item: 'SPARE-WHEEL', family: 'PARTS', archetype: 'intermittent' },
  { item: 'E-KIT',       family: 'PARTS', archetype: 'npi' },
];

// Leaves: [item, location, channel, share at t=0, share at t=end].
const LEAVES = [
  ['CITY-BIKE', 'DC-NORTH', 'RETAIL', 0.40, 0.32],
  ['CITY-BIKE', 'DC-NORTH', 'ONLINE', 0.15, 0.23],
  ['CITY-BIKE', 'DC-SOUTH', 'RETAIL', 0.35, 0.30],
  ['CITY-BIKE', 'DC-SOUTH', 'ONLINE', 0.10, 0.15],
  ['E-BIKE',    'DC-NORTH', 'RETAIL', 0.60, 0.55],
  ['E-BIKE',    'DC-SOUTH', 'RETAIL', 0.40, 0.45],
  ['KIDS-BIKE', 'DC-NORTH', 'RETAIL', 0.50, 0.50],
  ['KIDS-BIKE', 'DC-SOUTH', 'RETAIL', 0.50, 0.50],
  ['HELMET',    'DC-NORTH', 'RETAIL', 0.55, 0.55],
  ['HELMET',    'DC-SOUTH', 'RETAIL', 0.45, 0.45],
  ['SPARE-WHEEL','DC-NORTH','RETAIL', 1.00, 1.00],
  ['E-KIT',     'DC-NORTH', 'RETAIL', 0.70, 0.70],
  ['E-KIT',     'DC-SOUTH', 'RETAIL', 0.30, 0.30],
];

// Planned promotions (history and horizon) for KIDS-BIKE, and its list price.
// Future driver values are known plans — causal and ML models need them.
export const PROMO_MONTHS = new Set([3, 9, 15, 22, 27, 33, 39, 45]);
const priceAt = t => (t >= 30 ? 189 : 199) - (PROMO_MONTHS.has(t) ? 20 : 0);
export const OUTLIER = { item: 'HELMET', t: 20, factor: 3 };  // a keying error ×3
export const NPI_LAUNCH = 24;

/** Item-level "true" demand signal (before noise), for t over history + horizon. */
function itemSignal(archetype, t) {
  switch (archetype) {
    case 'stable':   return 240;
    case 'trend':    return 60 + 4.5 * t;
    case 'seasonal': return (300 + 2 * t) * BIKE_SEASON[t % 12];
    case 'promo':    return 150 * (1 + 0.6 * (PROMO_MONTHS.has(t) ? 1 : 0)) * (1 + 0.35 * isHoliday(t)) * Math.pow(priceAt(t) / 199, -1.5);
    case 'npi':      return t < NPI_LAUNCH ? 0 : 140 * (1 - Math.exp(-(t - NPI_LAUNCH + 1) / 4));
    default:         return 0;
  }
}

/**
 * Build the dataset. Returns leaves with full-length driver arrays
 * (history + horizon) and history-only demand. `seed` makes it reproducible.
 */
export function makeDataset(seed = 7) {
  const rng = mulberry32(seed);
  const n = HISTORY + HORIZON;
  const drivers = {
    promo: range(n).map(t => (PROMO_MONTHS.has(t) ? 1 : 0)),
    price: range(n).map(priceAt),
    holiday: range(n).map(isHoliday),
    holidayType: range(n).map(t => (isHoliday(t) ? 'CHRISTMAS' : t % 12 === 3 ? 'EASTER' : 'NONE')),
  };
  const series = LEAVES.map(([item, location, channel, s0, s1]) => {
    const spec = ITEMS.find(i => i.item === item);
    const history = range(HISTORY).map(t => {
      const share = s0 + (s1 - s0) * (t / (HISTORY - 1));
      if (spec.archetype === 'intermittent') {
        // Order occurs ~1 month in 3; sizes vary (lumpy).
        return rng() < 0.33 ? Math.round(8 + 22 * rng()) : 0;
      }
      const base = itemSignal(spec.archetype, t) * share;
      if (base === 0) return 0;
      const noise = gauss(rng) * (spec.archetype === 'stable' ? 0.06 : 0.08) * base;
      let y = Math.max(0, Math.round(base + noise));
      if (item === OUTLIER.item && t === OUTLIER.t) y = Math.round(y * OUTLIER.factor);
      return y;
    });
    return {
      id: `${item}@${location}/${channel}`,
      item, family: spec.family, location, channel, archetype: spec.archetype,
      history,
      firstSale: history.findIndex(v => v > 0),
      drivers: spec.archetype === 'promo' || spec.archetype === 'stable'
        ? { promo: item === 'KIDS-BIKE' ? drivers.promo : drivers.promo.map(() => 0), price: drivers.price, holiday: drivers.holiday, holidayType: drivers.holidayType }
        : { promo: drivers.promo.map(() => 0), holiday: drivers.holiday, holidayType: drivers.holidayType },
    };
  });
  return { seed, season: SEASON, history: HISTORY, horizon: HORIZON, labels: LABELS, series };
}

export const DATASET = makeDataset();
export const seriesById = (ds, id) => ds.series.find(s => s.id === id);
