// dp/disaggregation.js — Mix % & Disaggregation (Hierarchy & Consensus).
// Canvas: pick a parent in the hierarchy and a history window. Top left: each
// child's share of the parent, month by month, with the window that feeds the
// mix shaded. Top right: the mix % this window gives (vs the whole history).
// Bottom left: the parent's statistical forecast (an engine run made at the
// parent's level) split into child forecasts by that mix — or the children's
// own forecasts reconciled to it. Bottom right: how wrong the split would have
// been in the past for every window length (mix error, scored on actuals with
// the parent known), so the "flexible window" is a measured choice.
// Engine: sim/dp/hierarchy.js (childrenOf, mix, topDown, reconcile) and
// runForecast at each level.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawStack, drawLegend, canvasPoint, DPV, SERIES_COLORS, fmt, pct } from '../../components/dp-viz.js';
import { mix, topDown, reconcile, childrenOf, LEVELS } from '../../sim/dp/hierarchy.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { runAt } from './granularity.js';
import { getDataset, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const PARENTS = [
  { value: 'item-location|CITY-BIKE@DC-NORTH', level: 'item-location', key: 'CITY-BIKE@DC-NORTH', child: 'leaf', label: 'CITY-BIKE @ DC-NORTH → channels (the engine\'s own split)' },
  { value: 'item|CITY-BIKE', level: 'item', key: 'CITY-BIKE', child: 'leaf', label: 'CITY-BIKE → 4 DC × channel leaves (online share rising)' },
  { value: 'item|HELMET', level: 'item', key: 'HELMET', child: 'item-location', label: 'HELMET → 2 DCs (stable shares)' },
  { value: 'item|KIDS-BIKE', level: 'item', key: 'KIDS-BIKE', child: 'item-location', label: 'KIDS-BIKE → 2 DCs (stable, promo-driven)' },
  { value: 'item|E-BIKE', level: 'item', key: 'E-BIKE', child: 'item-location', label: 'E-BIKE → 2 DCs (south gaining)' },
  { value: 'family|BIKES', level: 'family', key: 'BIKES', child: 'item', label: 'BIKES → 3 items (different seasonality)' },
  { value: 'family|PARTS', level: 'family', key: 'PARTS', child: 'item', label: 'PARTS → 3 items (a launch inside)' },
];
export const PROFILES = [
  { value: 'flat', label: 'Flat: average share over the window' },
  { value: 'seasonal-1', label: 'Seasonal: same month last year' },
  { value: 'seasonal-2', label: 'Seasonal: same month, last 2 years' },
];
/** Past origins used to score a mix: the split made at each origin is applied to the next H months. */
export const MIX_TEST = { from: 24, to: 30, h: 6 };

const parentOf = v => PARENTS.find(p => p.value === v);
const sumAt = (kids, t) => kids.reduce((s, k) => s + k.history[t], 0);

/** Children of a parent with their history: [{ id, history }]. */
export function kidsOf(p, ds = getDataset()) {
  return childrenOf(ds.series, p.level, p.key, p.child).map(k => ({ id: k.id, history: k.history }));
}

/**
 * Mix used for target month t when the split is made at origin (history < origin).
 *   flat        mix() over the last `window` months before the origin
 *   seasonal-y  mix() over the same calendar month in each of the last y years
 */
export function profileShares(kids, origin, t, profile = 'flat', window = 12) {
  if (profile === 'flat') return mix(kids.map(k => ({ id: k.id, history: k.history.slice(0, origin) })), window >= origin ? 'all' : window);
  const years = +profile.split('-')[1], idx = [];
  for (let y = 1; y <= years; y++) { const i = t - 12 * y; if (i >= 0 && i < origin) idx.push(i); }
  return mix(kids.map(k => ({ id: k.id, history: idx.map(i => k.history[i]) })), 'all');
}

/** Each child's share of the parent in every history month (null when the parent is 0). */
export function shareHistory(kids) {
  const n = kids[0].history.length;
  return kids.map(k => k.history.map((v, t) => { const s = sumAt(kids, t); return s ? v / s : null; }));
}

/**
 * Mix error: at each past origin, split the parent's ACTUAL demand over the
 * next h months by the profile, and score the children's split against their
 * actuals (WMAPE, pooled). The parent is known, so only the mix is tested.
 */
export function mixError(kids, profile, window, { from, to, h } = MIX_TEST) {
  const A = [], F = [];
  for (let c = from; c <= to; c++) for (let t = c; t < c + h; t++) {
    const sh = profileShares(kids, c, t, profile, window), P = sumAt(kids, t);
    for (const k of kids) { A.push(k.history[t]); F.push(P * sh[k.id]); }
  }
  return wmape(A, F);
}

/** Mix error for every flat window 1 … 36 plus the two seasonal profiles. */
export function errorCurve(kids, N = getDataset().history) {
  const flat = Array.from({ length: N }, (_, i) => mixError(kids, 'flat', i + 1));
  const best = flat.indexOf(Math.min(...flat)) + 1;
  return { flat, best, seasonal1: mixError(kids, 'seasonal-1', 12), seasonal2: mixError(kids, 'seasonal-2', 12) };
}

/** The parent's statistical forecast: an engine run made at the parent's level. */
export function parentForecast(p) {
  return runAt(p.level).groups.find(g => g.key === p.key).forecast;
}

/**
 * Split the parent forecast over the horizon. Flat profile: one mix for all
 * months (topDown). Seasonal: a mix per month. Returns { shares: per month
 * { id: share }, forecasts: { id: number[] }, parent }.
 */
export function split(p, profile = 'flat', window = 12, ds = getDataset()) {
  const kids = kidsOf(p, ds), N = ds.history, parent = parentForecast(p);
  if (profile === 'flat') {
    const sh = profileShares(kids, N, N, 'flat', window);
    return { parent, shares: parent.map(() => sh), forecasts: topDown(parent, sh) };
  }
  const shares = parent.map((_, i) => profileShares(kids, N, N + i, profile, window));
  const forecasts = Object.fromEntries(kids.map(k => [k.id, parent.map((v, i) => v * shares[i][k.id])]));
  return { parent, shares, forecasts };
}

/** The children's own statistical forecasts, reconciled proportionally to the parent forecast. */
export function reconciled(p, ds = getDataset()) {
  const kids = kidsOf(p, ds), parent = parentForecast(p), run = runAt(p.child);
  const own = Object.fromEntries(kids.map(k => [k.id, run.groups.find(g => g.key === k.id).forecast]));
  const rec = reconcile(parent, own);
  const shares = parent.map((v, i) => Object.fromEntries(kids.map(k => [k.id, v ? rec[k.id][i] / v : 1 / kids.length])));
  const ownSum = parent.map((_, i) => kids.reduce((s, k) => s + own[k.id][i], 0));
  return { parent, own, forecasts: rec, shares, ownSum };
}

export function FACTS() {
  const P = v => parentOf(v);
  const curves = Object.fromEntries(PARENTS.map(p => [p.value, errorCurve(kidsOf(p))]));
  const city = kidsOf(P('item|CITY-BIKE'));
  const onlineN = 'CITY-BIKE@DC-NORTH/ONLINE';
  const share = (kids, id, profile, w) => profileShares(kids, getDataset().history, getDataset().history, profile, w)[id];
  const cityRec = reconciled(P('item|CITY-BIKE'));
  const bikes = P('family|BIKES');
  const sBikes = split(bikes, 'flat', 12), seasBikes = split(bikes, 'seasonal-1', 12);
  const cityJul = seasBikes.shares[6]['CITY-BIKE'];
  return {
    curves,
    onlineShare3: share(city, onlineN, 'flat', 3), onlineShare12: share(city, onlineN, 'flat', 12), onlineShareAll: share(city, onlineN, 'flat', 36),
    cityBest: curves['item|CITY-BIKE'].best, helmetBest: curves['item|HELMET'].best, partsBest: curves['family|PARTS'].best,
    cityErr3: curves['item|CITY-BIKE'].flat[2], cityErr36: curves['item|CITY-BIKE'].flat[35],
    helmetErr1: curves['item|HELMET'].flat[0], helmetErr36: curves['item|HELMET'].flat[35],
    bikesFlat12: curves['family|BIKES'].flat[11], bikesSeas1: curves['family|BIKES'].seasonal1,
    bikesBestFlat: Math.min(...curves['family|BIKES'].flat),
    partsSeas1: curves['family|PARTS'].seasonal1, partsFlat1: curves['family|PARTS'].flat[0],
    cityJanSeas: seasBikes.shares[0]['CITY-BIKE'], cityJulSeas: cityJul, cityFlat12: sBikes.shares[0]['CITY-BIKE'],
    cityRecGap: Math.max(...cityRec.ownSum.map((s, i) => Math.abs(s - cityRec.parent[i]) / cityRec.parent[i])),
    worked: workedExample(),
  };
}

/** The worked example in the theory tab (illustrative numbers, computed with the engine's mix/topDown). */
export function workedExample() {
  const kids = [
    { id: 'A', history: [40, 42, 38, 40] },
    { id: 'B', history: [40, 38, 36, 34] },
    { id: 'C', history: [20, 20, 26, 30] },
  ];
  const all = mix(kids, 'all'), last2 = mix(kids, 2);
  return { all, last2, splitAll: topDown([120], all), split2: topDown([120], last2) };
}

export const IQ = [
  { q: 'How do you disaggregate a forecast made at a higher level?',
    a: `<p><strong>With a mix (proportional) profile: each child's share of the parent over a chosen history window, then child forecast = parent forecast × share. The shares add to 1, so the children always add back to the parent.</strong></p>
<ul>
<li><strong>Share:</strong> share<sub>i</sub> = Σ child<sub>i</sub> ÷ Σ parent over the window.</li>
<li><strong>Window:</strong> short tracks a drifting mix but is noisy; long is stable but can be stale.</li>
<li><strong>Flat or time-phased:</strong> one share for every period, or a share per period (for example the same month last year) when children have different seasonal shapes.</li>
<li><strong>Edge cases:</strong> children with no history (launches, new stores) need an assumed or analogue share; a window with no volume needs a fallback, such as a longer window or an equal split.</li>
</ul>
<p><strong>Example (the course's mix calculation):</strong> a product group's weekly consensus is 10, 11, 12 and 13, and its three SKUs had 3, 3, 3, 3 / 3, 3, 3, 3 / 4, 5, 6, 7. The averaged mix is <strong>0.252</strong>, <strong>0.252</strong> and <strong>0.496</strong>. With a week-5 consensus of 14, the SKU forecasts are 14 × 0.252 = <strong>3.528</strong>, 3.528 and 14 × 0.496 = <strong>6.944</strong>, adding back to 14.</p>
<p><strong>Key takeaway:</strong> give the formula, then the window choice, then the edge cases: launches and empty windows.</p>`,
    tip: 'Give the formula, then the window trade-off, then the edge cases: launches and zero windows.' },
  { q: 'What is the difference between disaggregation and reconciliation?',
    a: `<p><strong>Disaggregation creates lower-level numbers from a higher-level forecast: the children have no forecast of their own, so each gets parent × mix. Reconciliation starts with forecasts at both levels that do not add up, and forces them to agree, typically by scaling the children proportionally so they sum to the parent in every period.</strong></p>
<table>
<tr><th></th><th>Disaggregation</th><th>Reconciliation</th></tr>
<tr><td>Starting point</td><td>A parent forecast only</td><td>Forecasts at both levels</td></tr>
<tr><td>Children get</td><td>Parent × mix</td><td>Their own shape, scaled to the parent's level</td></tr>
<tr><td>Use when</td><td>Children are too noisy to forecast</td><td>Children have useful patterns of their own</td></tr>
</table>
<p><strong>Example (this module, CITY-BIKE):</strong> the four leaf forecasts, each made by its own best-fit model, differ from the item-level forecast by up to <strong>5.1%</strong> in a month. Reconciliation scales them so they add up exactly, while each leaf keeps its own shape.</p>
<p><strong>Key takeaway:</strong> disaggregation when the children have no forecast; reconciliation when both levels have one and must agree.</p>`,
    tip: 'Disaggregation = children have no forecast; reconciliation = both levels have one and you make them agree.' },
  { q: 'How would you choose the history window for a disaggregation profile?',
    a: `<p><strong>Measure it. For each candidate window, go back to past points in time, split the <em>actual</em> parent by the shares that window would have given, and score the children against their actuals. Splitting the actual parent isolates the mix error from the parent's forecast error.</strong></p>
<ul>
<li><strong>Drifting mix:</strong> a short window.</li>
<li><strong>Stable mix:</strong> a long window, so noise averages out.</li>
<li><strong>A launch inside the parent:</strong> a window that excludes the pre-launch months.</li>
<li><strong>Children with different seasonality:</strong> a time-phased profile.</li>
<li><strong>Per node:</strong> different parts of the hierarchy can use different windows.</li>
</ul>
<p><strong>Example (this module):</strong></p>
<table>
<tr><th>Case</th><th>What happened</th><th>Best choice</th></tr>
<tr><td>CITY-BIKE online share, drifting up</td><td>25% of CITY-BIKE over the last 3 months, 21% over 12, 19% over 36</td><td>3-month window (6.6% error vs 10.4% at 36)</td></tr>
<tr><td>HELMET DC split, stable</td><td>6.8% error with 1 month, 4.9% with 36</td><td>30-month window</td></tr>
<tr><td>PARTS, with E-KIT launched in Y3</td><td>Pre-launch months say E-KIT's share is zero</td><td>1-month window; same month last year is worst (59.6%)</td></tr>
<tr><td>BIKES, where only CITY-BIKE is seasonal</td><td>A flat mix gives CITY-BIKE 49% every month</td><td>Time-phased: 39% in January, 63% in July (11.3% error vs 17.7% flat)</td></tr>
</table>
<p><strong>Key takeaway:</strong> isolate the mix error by splitting the actual parent, and let each node have its own window.</p>`,
    tip: 'Say "isolate the mix error by splitting the actual parent": it shows you know how to test it.' },
  { q: 'What is SKU-mix or ship-to-mix forecasting?',
    a: `<p><strong>Instead of forecasting every SKU or ship-to location directly, forecast the steadier aggregate, such as a product group or an account, and forecast the mix percentages of its members. The SKU forecast is the group forecast × the mix; the course extends the same idea down to ship-to locations and across whole product groups.</strong></p>
<ul>
<li><strong>Group forecast:</strong> made where the signal is stable.</li>
<li><strong>Mix forecast:</strong> the mix is a series in its own right; it can be averaged over a window, weighted toward recent periods, or trended if it is drifting.</li>
<li><strong>Ship-to mix:</strong> the SKU forecast is split again to ship-to locations by their mix.</li>
<li><strong>Why:</strong> the course notes it lets planners forecast effectively at granular levels and improves work efficiency: a handful of group forecasts and mixes to review instead of thousands of noisy lines.</li>
</ul>
<p><strong>Example (the course):</strong> group consensus 14 in week 5 × SKU mix 0.252, 0.252, 0.496 gives SKU forecasts of 3.528, 3.528 and 6.944; each SKU forecast is then split to its ship-to locations by their mix.</p>
<p><strong>Example (this module, a mix that drifts):</strong> over four weeks item C has 96 of 404 units (<strong>23.8%</strong>); over the last two weeks 56 of 204 (<strong>27.5%</strong>). C is growing, so the short window gives it more next week; forecasting (trending) the share goes one step further.</p>
<p><strong>Key takeaway:</strong> forecast the stable aggregate and the mix separately; the mix can be forecast, not just averaged.</p>`,
    tip: 'Make the point that the mix is a series in its own right: it can be forecast, not just averaged.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Hierarchy & Consensus',
    title: 'Mix % & Disaggregation',
    subtitle: 'A forecast made at a higher level has to reach the SKU and the location. Mix percentages carry it down — and the history window behind the mix decides whether the split follows today\'s business or last year\'s.',
    tabs: [
      { id: 'live', label: '🪓 Split the forecast' },
      { id: 'mix', label: '🧮 Mix % and windows', content: mixTab() },
      { id: 'recon', label: '🔗 Disaggregation & reconciliation', content: reconTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

const short = id => id.replace('CITY-BIKE@', '').replace('HELMET@', '').replace('KIDS-BIKE@', '').replace('E-BIKE@', '').replace('DC-NORTH', 'N').replace('DC-SOUTH', 'S');

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const ds = getDataset(), N = ds.history;
  tab.innerHTML = canvasBlock({
    id: 'dg',
    height: 540,
    caption: 'Top left: each child\'s share of the parent in every history month (stacked to 100%); the <b>shaded months</b> are the ones the mix uses. Top right: the mix % this setting gives for the focus month, against the whole-history mix. Bottom left: the last 12 months of child history and, after the line, the parent\'s statistical forecast (white dashed — an engine run made at the parent\'s level) split into child forecasts. Bottom right: <b>mix error</b> for every flat window length — the WMAPE of the children if the parent\'s actual demand had been split by that window\'s mix at origins Jan–Jul Y3 for the next 6 months; dashed lines are the two seasonal profiles.',
    controls: select('dg-parent', 'Parent', PARENTS.map(p => ({ value: p.value, label: p.label })), 'item|CITY-BIKE') + slider('dg-win', 'Window (months)', 1, 36, 1, 12),
    controls2: select('dg-prof', 'Profile', PROFILES, 'flat') + select('dg-method', 'Method', [{ value: 'split', label: 'Split the parent by mix' }, { value: 'recon', label: 'Reconcile the children\'s own forecasts' }], 'split') + button('dg-best', 'Best measured window') + button('dg-def', 'Engine default (12)'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Drag the window. For <strong>CITY-BIKE</strong> the online share has been climbing, so a long window remembers an older, more retail-heavy business and under-splits online; a very short window chases one noisy month. The error curve bottoms out at a few months. For <strong>HELMET</strong> the shares are stable and the curve falls almost all the way to the full history: more months, less noise. For <strong>PARTS</strong> a launch sits inside the parent, so every month before the launch drags the new item's share down. For <strong>BIKES</strong> the three items have different seasonal shapes: no flat window can be right in both January and July, and the seasonal profile wins.</p>
    <p>Switch the method to <em>reconcile</em>: the children keep the shapes of their own statistical forecasts, scaled each month so they add up to the parent — the alternative to splitting when the children are forecastable on their own.</p>
    <p><b>Interview angle:</b> the mix is a model too. Choose the window by measuring the split against actuals, and let different parts of the hierarchy use different windows.</p>`);

  const canvas = tab.querySelector('#dg-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let pv = 'item|CITY-BIKE', win = 12, prof = 'flat', method = 'split', focus = 0, hoverKid = -1, curveCache = new Map(), lineGeo = null, curveGeo = null;
  const curveOf = p => { if (!curveCache.has(p.value)) curveCache.set(p.value, errorCurve(kidsOf(p))); return curveCache.get(p.value); };

  function draw() {
    const p = parentOf(pv), kids = kidsOf(p), curve = curveOf(p);
    const res = method === 'recon' ? reconciled(p) : split(p, prof, win);
    const sh = shareHistory(kids);
    const col = i => SERIES_COLORS[i % SERIES_COLORS.length];
    const name = id => (p.child === 'item' ? id : short(id));
    clear(ctx);

    // A · share history
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${p.key}: each child's share of the parent, by month`, 56, 18);
    const st = drawStack(ctx, { x: 56, y: 30, w: 430, h: 170 }, {
      labels: ds.labels.slice(0, N), labelEvery: 6, yFmt: v => pct(v, 0),
      layers: kids.map((k, i) => ({ label: name(k.id), values: sh[i].map(v => v ?? 0), color: col(i) })),
    });
    // used months
    const used = method === 'recon' ? [] : prof === 'flat' ? Array.from({ length: Math.min(win, N) }, (_, i) => N - 1 - i) : [1, 2].slice(0, +prof.split('-')[1]).map(y => N + focus - 12 * y).filter(t => t >= 0 && t < N);
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,26,0.55)';
    for (let t = 0; t < N; t++) if (method !== 'recon' && !used.includes(t)) ctx.fillRect(st.xOf(t) - st.slot / 2, 30, st.slot, 170);
    ctx.strokeStyle = DPV.warn; ctx.lineWidth = 1.5;
    for (const t of used) ctx.strokeRect(st.xOf(t) - st.slot / 2 + 0.5, 30.5, st.slot - 1, 169);
    ctx.restore();
    drawLegend(ctx, 56, 228, kids.map((k, i) => ({ label: name(k.id), color: col(i), kind: 'box' })), { gap: 10 });

    // B · mix % for the focus month vs whole history
    const cur = res.shares[focus], all = profileShares(kids, N, N, 'flat', N);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Mix % applied to ${ds.labels[N + focus]}`, 560, 18);
    drawLegend(ctx, 560, 34, [{ label: method === 'recon' ? 'Implied by reconciliation' : 'This setting', color: DPV.warn, kind: 'box' }, { label: 'Whole history', color: C.slate, kind: 'box' }], { gap: 10 });
    const bg = drawGroupedBars(ctx, { x: 586, y: 50, w: 214, h: 150 }, {
      labels: kids.map(k => name(k.id).replace('/', ' ').slice(0, 11)), yMin: 0, yFmt: v => pct(v, 0),
      groups: [{ label: 'now', values: kids.map(k => cur[k.id]), color: DPV.warn }, { label: 'all', values: kids.map(k => all[k.id]), color: C.slate }],
    });
    ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = DPV.text;
    kids.forEach((k, i) => ctx.fillText(pct(cur[k.id], 0), 586 + bg.slot * i + bg.slot / 2, bg.yOf(Math.max(cur[k.id], all[k.id])) - 2));

    // C · split forecast
    const back = 12;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(method === 'recon' ? 'Children\'s own forecasts, reconciled to the parent' : `Parent forecast split by ${prof === 'flat' ? `the ${win >= N ? 'whole-history' : `${win}-month`} mix` : 'the seasonal profile'}`, 56, 268);
    lineGeo = drawLineChart(ctx, { x: 56, y: 280, w: 430, h: 200 }, {
      labels: ds.labels.slice(N - back, N + ds.horizon), labelEvery: 3, yMin: 0, yFmt: v => fmt(v),
      series: [
        { values: res.parent, from: back, color: DPV.actual, dash: [5, 4], width: 1.6 },
        ...kids.flatMap((k, i) => [
          { values: k.history.slice(N - back), color: col(i), width: hoverKid === i ? 2.4 : 1.2 },
          { values: res.forecasts[k.id], from: back, color: col(i), width: hoverKid === i ? 3 : 2 },
        ]),
      ],
      vlines: [{ t: back, between: true, color: DPV.muted, label: 'forecast →' }],
      cursor: back + focus,
    });

    // D · mix error curve
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Mix error by window (parent known)', 560, 268);
    const lo = Math.min(...curve.flat, curve.seasonal1, curve.seasonal2), hi = Math.max(...curve.flat, curve.seasonal1, curve.seasonal2);
    curveGeo = drawLineChart(ctx, { x: 600, y: 280, w: 200, h: 200 }, {
      labels: curve.flat.map((_, i) => String(i + 1)), labelEvery: 6, yMin: Math.max(0, lo - (hi - lo) * 0.15), yMax: hi + (hi - lo) * 0.1, yFmt: v => pct(v, 0),
      series: [
        { values: curve.flat, color: C.teal, width: 2 },
        { values: curve.flat.map(() => curve.seasonal1), color: C.pink, dash: [5, 4], width: 1.4 },
        { values: curve.flat.map(() => curve.seasonal2), color: C.violet, dash: [2, 3], width: 1.4 },
      ],
      markers: [
        { t: curve.best - 1, v: curve.flat[curve.best - 1], color: DPV.good, shape: 'ring' },
        ...(prof === 'flat' && method === 'split' ? [{ t: win - 1, v: curve.flat[win - 1], color: DPV.warn, shape: 'dot' }] : []),
      ],
    });
    drawLegend(ctx, 560, 512, [{ label: 'flat window', color: C.teal }, { label: 'same month LY', color: C.pink, dash: [5, 4] }, { label: '2 yrs', color: C.violet, dash: [2, 3] }], { gap: 8, font: '9px system-ui' });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('window (months)', 700, 498);

    // read-outs
    $('#dg-win-val').textContent = win >= N ? `${win} (all)` : win;
    const def = split(p, 'flat', 12);
    const tot = a => a.reduce((s, x) => s + x, 0);
    const moves = kids.map(k => ({ id: k.id, d: tot(res.forecasts[k.id]) - tot(def.forecasts[k.id]) }));
    const big = moves.reduce((b, m) => (Math.abs(m.d) > Math.abs(b.d) ? m : b), moves[0]);
    const errNow = method === 'recon' ? null : prof === 'flat' ? curve.flat[win - 1] : prof === 'seasonal-1' ? curve.seasonal1 : curve.seasonal2;
    const hk = hoverKid >= 0 ? kids[hoverKid] : null;
    $('#dg-status').textContent = hk
      ? `${hk.id}: share ${pct(cur[hk.id])} in ${ds.labels[N + focus]} · forecast ${fmt(res.forecasts[hk.id][focus], 1)} · 12-month total ${fmt(tot(res.forecasts[hk.id]))}`
      : `${p.key} → ${kids.length} children (${LEVELS[p.child].label}) · focus ${ds.labels[N + focus]} — hover the forecast chart to move it`;
    $('#dg-ledger').innerHTML = cards([
      { color: C.amber, title: `Mix for ${ds.labels[N + focus]}`, body: kids.map((k, i) => `<span style="color:${col(i)}">■</span> ${name(k.id)} <b>${pct(cur[k.id])}</b>`).join(' · ') },
      { color: C.teal, title: 'vs the engine default (flat, 12 months)', body: Math.abs(big.d) < 0.5 ? 'Identical split — this is the engine\'s own setting.' : `Largest move: <b>${name(big.id)}</b> ${big.d >= 0 ? '+' : '−'}${fmt(Math.abs(big.d))} units over the 12-month horizon; the other children give up the same total, so the parent is unchanged.` },
      { color: errNow == null ? C.slate : errNow <= Math.min(curve.flat[curve.best - 1], curve.seasonal1, curve.seasonal2) + 1e-9 ? C.green : C.violet, title: 'Measured mix error', body: errNow == null ? `Reconciliation is not a window choice. For reference, the best flat window here is <b>${curve.best}</b> months (${pct(curve.flat[curve.best - 1])}).` : `<b>${pct(errNow)}</b> for this setting; best flat window <b>${curve.best}</b> month${curve.best > 1 ? 's' : ''} (${pct(curve.flat[curve.best - 1])}); same month last year ${pct(curve.seasonal1)}.` },
      { color: C.blue, title: 'Consistency', body: method === 'recon' ? `The children's own forecasts summed to between ${fmt(Math.min(...res.ownSum.map((s, i) => s / res.parent[i] * 100)))}% and ${fmt(Math.max(...res.ownSum.map((s, i) => s / res.parent[i] * 100)))}% of the parent; reconciliation scales them to 100% every month.` : 'Shares sum to 100% in every month, so the children add back to the parent exactly — disaggregation never changes the total.' },
    ]);
  }

  const setWin = w => { win = w; $('#dg-win').value = w; if (prof !== 'flat') { prof = 'flat'; $('#dg-prof').value = 'flat'; } draw(); };
  $('#dg-parent').addEventListener('change', e => { pv = e.target.value; hoverKid = -1; draw(); });
  $('#dg-win').addEventListener('input', e => { win = +e.target.value; draw(); });
  $('#dg-prof').addEventListener('change', e => { prof = e.target.value; draw(); });
  $('#dg-method').addEventListener('change', e => { method = e.target.value; draw(); });
  $('#dg-best').addEventListener('click', () => { method = 'split'; $('#dg-method').value = 'split'; setWin(curveOf(parentOf(pv)).best); });
  $('#dg-def').addEventListener('click', () => { method = 'split'; $('#dg-method').value = 'split'; setWin(12); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    let nf = focus, nk = -1;
    if (lineGeo && p.x >= 56 && p.x <= 486 && p.y >= 280 && p.y <= 480) {
      const t = lineGeo.tAt(p.x);
      if (t >= 12) nf = t - 12;
      const kids = kidsOf(parentOf(pv)), res = method === 'recon' ? reconciled(parentOf(pv)) : split(parentOf(pv), prof, win);
      let bd = 12;
      kids.forEach((k, i) => { const v = t >= 12 ? res.forecasts[k.id][t - 12] : k.history[ds.history - 12 + t]; const d = Math.abs(lineGeo.yOf(v) - p.y); if (d < bd) { bd = d; nk = i; } });
    }
    if (nf !== focus || nk !== hoverKid) { focus = nf; hoverKid = nk; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hoverKid = -1; draw(); });
  draw();
  return null;
}

function mixTab() {
  const f = FACTS(), w = f.worked;
  const c = f.curves;
  return scroll(
    section('Mix percentages', 'A child\'s share of its parent over a window of history.',
      prose('<p><code>mix<sub>i</sub> = Σ<sub>window</sub> child<sub>i</sub> ÷ Σ<sub>window</sub> parent</code> &nbsp;and&nbsp; <code>child forecast<sub>i,t</sub> = parent forecast<sub>t</sub> × mix<sub>i</sub></code>. Because the shares sum to 1, the children always add back to the parent: disaggregation moves volume between children, never in or out of the total.</p>')) +
    section('Worked example', 'Three SKUs in a group over four weeks; the group forecast for next week is 120.',
      table(['SKU', 'W1', 'W2', 'W3', 'W4', 'Mix (all 4 weeks)', 'Mix (last 2 weeks)', 'Forecast, 4-week mix', 'Forecast, 2-week mix'], ['A', 'B', 'C'].map((k, i) => {
        const h = [[40, 42, 38, 40], [40, 38, 36, 34], [20, 20, 26, 30]][i];
        return [k, ...h.map(String), pct(w.all[k]), pct(w.last2[k]), fmt(w.splitAll[k][0], 1), fmt(w.split2[k][0], 1)];
      }).concat([['Group', '100', '100', '100', '104', '100%', '100%', '120', '120']])) +
      prose(`<p>Over all four weeks C has 96 of 404 units: ${pct(w.all.C)}. Over the last two weeks it has 56 of 204: ${pct(w.last2.C)}. C is growing and B shrinking, so the short window gives C ${fmt(w.split2.C[0] - w.splitAll.C[0], 1)} more units next week. Neither is "right": the short window follows the trend, the long one resists noise. If the mix is clearly drifting, you can go one step further and <em>forecast the mix itself</em> (trend the share series) — the idea behind SKU-mix and ship-to-mix forecasting.</p>`)) +
    section('The window trade-off, measured', 'Mix error = children\'s WMAPE when the parent\'s actual demand is split by the window\'s mix (origins Jan–Jul Y3, next 6 months).',
      table(['Parent', 'What the mix does', '1 month', '3', '12', '36 (all)', 'Same month LY', 'Best flat window'], PARENTS.slice(1).map(p => {
        const k = c[p.value];
        return [p.key, p.label.split('(')[1]?.replace(')', '') || '', pct(k.flat[0]), pct(k.flat[2]), pct(k.flat[11]), pct(k.flat[35]), pct(k.seasonal1), `${k.best} (${pct(k.flat[k.best - 1])})`];
      })) +
      cards([
        { color: C.teal, title: 'Drifting mix → short window', body: `CITY-BIKE's online share has been rising: the north online leaf is <b>${pct(f.onlineShare3)}</b> of CITY-BIKE over the last 3 months, ${pct(f.onlineShare12)} over 12 and ${pct(f.onlineShareAll)} over all 36. Best window <b>${f.cityBest}</b> months; 36 months errs ${pct(f.cityErr36)} vs ${pct(f.cityErr3)} at 3.` },
        { color: C.blue, title: 'Stable mix → long window', body: `HELMET's DC split does not move, so averaging more months only removes noise: ${pct(f.helmetErr1)} with 1 month, ${pct(f.helmetErr36)} with all 36 (best ${f.helmetBest}).` },
        { color: C.amber, title: 'Launch inside → exclude the past', body: `PARTS contains E-KIT, launched in Y3. Every pre-launch month says its share is zero, so long windows under-split it badly; the best window is <b>${f.partsBest}</b> month${f.partsBest > 1 ? 's' : ''}. Same month last year is worst of all (${pct(f.partsSeas1)}): last year it did not exist.` },
        { color: C.pink, title: 'Different seasonality → time-phased profile', body: `In BIKES the city bike peaks in summer, the others do not. A flat 12-month mix gives CITY-BIKE ${pct(f.cityFlat12)} every month; the same-month-last-year profile gives ${pct(f.cityJanSeas)} in January and ${pct(f.cityJulSeas)} in July. Error: ${pct(f.bikesSeas1)} against ${pct(f.bikesBestFlat)} for the best flat window.` },
      ])) +
    section('Flexible windows', '',
      prose('<p>The table is the argument for a <strong>flexible window for disaggregation profiles</strong> — the o9 Product Guide names this capability; its configuration is not covered in the course material, so it is taught here at map level. Different parents want different windows, and the right one can be chosen by measurement rather than habit. The engine in this tool uses one window (12 months) everywhere; the canvas shows what that costs.</p>'))
  );
}

function reconTab() {
  const f = FACTS();
  return scroll(
    section('Two different operations', '',
      table(['', 'Disaggregation', 'Reconciliation'], [
        ['Starting point', 'A forecast at the parent only', 'Forecasts at parent and children that do not add up'],
        ['Child shape comes from', 'The mix profile (history)', 'Each child\'s own forecast'],
        ['Level comes from', 'The parent', 'The parent (top-down reconciliation) or the children (bottom-up)'],
        ['Use when', 'Children are too small or noisy to forecast', 'Children have patterns worth keeping'],
        ['Engine function', '<code>mix</code> + <code>topDown</code>', '<code>reconcile</code> (proportional, month by month)'],
      ])) +
    section('Proportional reconciliation', 'Scale every child by the same factor each month so they sum to the parent.',
      prose('<p><code>child<sub>i,t</sub><sup>rec</sup> = child<sub>i,t</sub> × parent<sub>t</sub> ÷ Σ<sub>j</sub> child<sub>j,t</sub></code>. If the children\'s own forecasts sum to 95 and the parent says 100, every child is scaled by 100/95. Their relative sizes — and their individual seasonal shapes — survive; only the level changes.</p>') +
      prose(`<p>On CITY-BIKE the four leaf forecasts (each made by its own best-fit model) differ from the item-level forecast by up to <b>${pct(f.cityRecGap)}</b> in a month. Choose <em>Reconcile</em> on the canvas to see them scaled.</p>`)) +
    section('From SKU to ship-to', 'The same split, one level further.',
      cards([
        { color: C.teal, title: 'Group forecast', body: 'Forecast the stable aggregate — a product group for an account.' },
        { color: C.amber, title: 'SKU mix', body: 'Forecast (or average) each SKU\'s share of the group, and multiply.' },
        { color: C.violet, title: 'Ship-to mix', body: 'Split each SKU again by its ship-to locations\' shares. Planners review a few groups and mixes instead of thousands of lines.' },
      ])) +
    section('Edge cases', '',
      table(['Case', 'What goes wrong', 'Remedy'], [
        ['New child (launch, new store)', 'No history → share 0 → never gets a forecast', 'Assumed or analogue share until it has history; exclude pre-launch months'],
        ['Discontinued child', 'History keeps giving it a share', 'Remove it from the profile; redistribute'],
        ['Window with no volume', 'Shares undefined', 'Fall back to a longer window or split equally (the engine splits equally)'],
        ['Children with different seasonality', 'A flat share is wrong in every season', 'Time-phased profile (same period last year) or reconcile children\'s own forecasts'],
        ['Very lumpy children', 'Short-window shares jump around', 'Longer window; review the split at a coarser time bucket'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Disaggregation adds error to the total.', 'Never: the shares sum to 1. It only adds error below the parent.'],
        ['The longest history gives the best mix.', 'Only if the mix is stable. A drifting mix or a launch wants a short window.'],
        ['Reconciliation and disaggregation are the same thing.', 'Disaggregation creates child numbers; reconciliation makes existing ones agree.'],
        ['One window for the whole hierarchy is fine.', 'Different parents have different mix dynamics — hence flexible windows.'],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The Product Guide names Disaggregation and Reconciliation, Flexible Window for Disaggregation Profiles, Item &amp; Location Split and Style-Colour-to-Size Disaggregation as capabilities, and describes actions that disaggregate the stat-level forecast to the planning level and then produce a reconciled forecast. Beyond those names and steps the configuration is not covered in the course material, so it is taught here at map level. The engine in this tool is an illustration, not o9\'s engine. See <a href="#dp-top-down-bottom-up">Top-Down · Bottom-Up · Hybrid</a> for how the forecast level changes accuracy.</p>'))
  );
}
