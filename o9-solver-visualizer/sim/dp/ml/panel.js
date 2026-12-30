// panel.js — the multi-store panel the ML pages train on (step 2.4).
//
// ML forecasting earns its keep when there are many related series, each with
// drivers. The Phase 1 dataset (11 series, 36 months) is the right size to
// teach statistical models by hand, but too small for a global ML model. This
// panel is: 2 regions × 3 stores × 5 items = 30 series, 48 months of history
// (Y1–Y4) and a 12-month horizon (Y5). Illustrative and seeded — no tenant data.
//
// Built-in structure the ML pages rely on:
//   • regions have DIFFERENT seasonality (North peaks in summer, South in
//     spring and autumn) → a reason to slice by region
//   • promotions lift demand, with a planned calendar known for the horizon —
//     items respond to promotions very differently (KIDS-BIKE most, SPARE-PART
//     not at all), and North shoppers somewhat more than South — a global
//     model has to learn all of that at once (a reason to consider slicing)
//   • Christmas lifts KIDS-BIKE strongly, and the month BEFORE too (gift
//     buying) → lead/lag encodings matter; Easter lifts ROAD-BIKE
//   • E-BIKE grows every year → trend
//   • SPARE-PART sells a few units with many zero months → Tweedie territory
import { mulberry32, gauss, range } from '../util.js';

export const P_HISTORY = 48, P_HORIZON = 12, P_SEASON = 12;
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const P_LABELS = range(P_HISTORY + P_HORIZON).map(t => `${MONTHS[t % 12]} Y${Math.floor(t / 12) + 1}`);

export const REGION_SEASON = {
  NORTH: [0.5, 0.55, 0.8, 1.1, 1.35, 1.55, 1.6, 1.4, 1.05, 0.8, 0.6, 0.7],
  SOUTH: [0.8, 0.95, 1.3, 1.45, 1.2, 0.85, 0.7, 0.75, 1.05, 1.3, 1.0, 0.65],
};
// How strongly each region responds to a promotion (× the item's promo lift).
export const PROMO_RESPONSE = { NORTH: 1.3, SOUTH: 0.7 };
export const STORES = [
  { store: 'N1', region: 'NORTH', size: 1.3 }, { store: 'N2', region: 'NORTH', size: 1.0 }, { store: 'N3', region: 'NORTH', size: 0.7 },
  { store: 'S1', region: 'SOUTH', size: 1.2 }, { store: 'S2', region: 'SOUTH', size: 0.9 }, { store: 'S3', region: 'SOUTH', size: 0.6 },
];
export const P_ITEMS = [
  { item: 'ROAD-BIKE',  base: 60, seasonal: 1,   trend: 0,     promoLift: 0.5,  xmas: 0,   xmasLead: 0,   easter: 0.25, price: 499 },
  { item: 'KIDS-BIKE',  base: 35, seasonal: 0,   trend: 0,     promoLift: 0.6,  xmas: 0.9, xmasLead: 0.35, easter: 0,  price: 199 },
  { item: 'HELMET',     base: 80, seasonal: 0.5, trend: 0,     promoLift: 0.3,  xmas: 0.2, xmasLead: 0,   easter: 0,    price: 49 },
  { item: 'E-BIKE',     base: 15, seasonal: 0.6, trend: 0.025, promoLift: 0.25, xmas: 0,   xmasLead: 0,   easter: 0,    price: 1899 },
  { item: 'SPARE-PART', base: 1.6, seasonal: 0,  trend: 0,     promoLift: 0,    xmas: 0,   xmasLead: 0,   easter: 0,    price: 25 },
];

/** Knuth Poisson sampler — for the low-volume spare part. */
function poisson(rng, lambda) {
  const L = Math.exp(-lambda); let k = 0, p = 1;
  do { k++; p *= rng(); } while (p > L);
  return k - 1;
}

export function makePanel(seed = 21) {
  const rng = mulberry32(seed);
  const n = P_HISTORY + P_HORIZON;
  const holidayType = range(n).map(t => (t % 12 === 11 ? 'CHRISTMAS' : t % 12 === 3 ? 'EASTER' : 'NONE'));
  const holiday = holidayType.map(h => (h === 'NONE' ? 0 : 1));
  // One promo calendar per item × region (stores in a region run the same promotions).
  const promoCal = {};
  for (const it of P_ITEMS) for (const region of Object.keys(REGION_SEASON)) {
    promoCal[`${it.item}/${region}`] = range(n).map(t => (it.promoLift > 0 && t % 12 !== 11 && rng() < 0.17 ? 1 : 0));
  }
  const series = [];
  for (const it of P_ITEMS) for (const st of STORES) {
    const promo = promoCal[`${it.item}/${st.region}`];
    const price = promo.map(p => Math.round(it.price * (p ? 0.85 : 1)));
    const season = REGION_SEASON[st.region];
    const history = range(P_HISTORY).map(t => {
      const s = 1 + it.seasonal * (season[t % 12] - 1);
      const mu = it.base * st.size * s * (1 + it.trend * t)
        * (1 + it.promoLift * PROMO_RESPONSE[st.region] * promo[t])
        * (1 + it.xmas * (t % 12 === 11 ? 1 : 0) + it.xmasLead * (t % 12 === 10 ? 1 : 0))
        * (1 + it.easter * (t % 12 === 3 ? 1 : 0));
      if (it.item === 'SPARE-PART') return poisson(rng, mu * 0.6);
      return Math.max(0, Math.round(mu * (1 + 0.09 * gauss(rng))));
    });
    series.push({
      id: `${it.item}@${st.store}`, item: it.item, store: st.store, region: st.region,
      attrs: { item: it.item, store: st.store, region: st.region },
      history, firstSale: history.findIndex(v => v > 0),
      drivers: { promo, price, holiday, holidayType },
    });
  }
  return { seed, season: P_SEASON, history: P_HISTORY, horizon: P_HORIZON, labels: P_LABELS, series };
}

export const PANEL = makePanel();
