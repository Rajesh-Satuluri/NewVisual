// dp/top-down-bottom-up.js — Top-Down · Bottom-Up · Hybrid (Hierarchy & Consensus).
// Canvas: the product × location hierarchy (Total → family → item → item ×
// location) forecast three ways — top-down from the total, bottom-up from the
// leaves, and a hybrid that keeps the bottom-up shape but takes its level from
// the top — plus the engine's own middle-out default. Every forecast is a real
// engine run (runForecast with forecastLevel) on history cut at a hold-out
// origin; the hold-out months are then scored at every level of the tree.
// A check-and-balance panel compares the top-down and bottom-up totals.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawTree, drawGroupedBars, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { runForecast } from '../../sim/dp-engine.js';
import { aggregate, reconcile, bottomUp, LEVELS, LEVEL_ORDER } from '../../sim/dp/hierarchy.js';
import { wmape, bias } from '../../sim/dp/accuracy.js';
import { getDataset, later, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select } from './shared.js';

/** Hold-out origins: history is cut after month `cut` and months cut … 35 are scored. */
export const ORIGINS = [31, 32, 33];
/** The hold-out runs have only 31–33 months, so the best-fit backtest inside them is shortened. */
export const HOLDOUT_BACKTEST = { h: 3, origins: 2 };

export const APPROACHES = {
  topdown:  { label: 'Top-down (from Total)',       short: 'Top-down',   level: 'total',         color: C.amber },
  middle:   { label: 'Middle-out (Item × Location)', short: 'Middle-out', level: 'item-location', color: C.teal },
  bottomup: { label: 'Bottom-up (from Leaf)',       short: 'Bottom-up',  level: 'leaf',          color: C.violet },
  hybrid:   { label: 'Hybrid (bottom-up shape, top-down level)', short: 'Hybrid', level: null, color: C.pink },
};
export const APPROACH_ORDER = ['topdown', 'middle', 'bottomup', 'hybrid'];

/** The dataset as it looked at the end of month `cut` (history only up to then). */
export function truncate(ds, cut) {
  return { ...ds, history: cut, horizon: ds.history - cut, labels: ds.labels.slice(0, ds.history), series: ds.series.map(s => ({ ...s, history: s.history.slice(0, cut) })) };
}

const RUNS = new Map();
/** Engine run with the statistical forecast made at `level`, on history cut at `cut` (cached). */
export function holdoutRun(level, cut, ds = getDataset()) {
  const k = `${level}|${cut}`;
  if (!RUNS.has(k)) RUNS.set(k, runForecast(truncate(ds, cut), { forecastLevel: level, backtest: HOLDOUT_BACKTEST }));
  return RUNS.get(k);
}

/** Leaf forecasts over the hold-out months for one approach: { leafId: number[] }. */
export function leafForecasts(approach, cut, ds = getDataset()) {
  if (approach === 'hybrid') {
    const total = holdoutRun('total', cut, ds).groups[0].forecast;
    return reconcile(total, leafForecasts('bottomup', cut, ds));
  }
  const run = holdoutRun(APPROACHES[approach].level, cut, ds);
  return Object.fromEntries(Object.entries(run.leaves).map(([id, l]) => [id, l.forecast]));
}

/** Any forecast level as an approach (used for the full ladder in the theory tab). */
export function leafForecastsAt(level, cut, ds = getDataset()) {
  const run = holdoutRun(level, cut, ds);
  return Object.fromEntries(Object.entries(run.leaves).map(([id, l]) => [id, l.forecast]));
}

/**
 * Score leaf forecasts at every level of the hierarchy over the given
 * origins (pooled). Returns { byLevel: { level: { wmape, bias } },
 * byNode: { 'level|key': { wmape, bias, actual, forecast } } }.
 */
export function evaluate(getLeaves, cuts = ORIGINS, ds = getDataset()) {
  const pool = new Map();
  const add = (k, a, f) => { if (!pool.has(k)) pool.set(k, { A: [], F: [] }); const p = pool.get(k); p.A.push(...a); p.F.push(...f); };
  for (const cut of cuts) {
    const lf = getLeaves(cut);
    for (const level of LEVEL_ORDER) for (const g of aggregate(ds.series, level)) {
      const a = g.history.slice(cut), f = bottomUp(Object.fromEntries(g.members.map(id => [id, lf[id]])));
      add(`L|${level}`, a, f); add(`${level}|${g.key}`, a, f);
    }
  }
  const byLevel = {}, byNode = {};
  for (const [k, { A, F }] of pool) {
    const s = { wmape: wmape(A, F), bias: bias(A, F), actual: A, forecast: F };
    if (k.startsWith('L|')) byLevel[k.slice(2)] = s; else byNode[k] = s;
  }
  return { byLevel, byNode };
}

/** Check and balance: top-down total vs bottom-up total, month by month, at one origin. */
export function checkBalance(cut, tol = 0.05, ds = getDataset()) {
  const td = holdoutRun('total', cut, ds).groups[0].forecast;
  const bu = bottomUp(leafForecasts('bottomup', cut, ds));
  const actual = aggregate(ds.series, 'total')[0].history.slice(cut);
  const gap = td.map((v, i) => (v ? (bu[i] - v) / v : 0));
  return { td, bu, actual, gap, flagged: gap.map((g, i) => (Math.abs(g) > tol ? i : -1)).filter(i => i >= 0) };
}

/** Every approach scored over the given origins. */
export function scoreAll(cuts = ORIGINS) {
  return Object.fromEntries(APPROACH_ORDER.map(a => [a, evaluate(cut => leafForecasts(a, cut), cuts)]));
}

export function FACTS() {
  const all = scoreAll(ORIGINS);
  const lv = (a, l) => all[a].byLevel[l].wmape;
  const bestAt = l => APPROACH_ORDER.reduce((b, a) => (lv(a, l) < lv(b, l) ? a : b), APPROACH_ORDER[0]);
  const ladder = Object.fromEntries(LEVEL_ORDER.map(f => [f, evaluate(cut => leafForecastsAt(f, cut))]));
  const perCut = ORIGINS.map(cut => {
    const s = scoreAll([cut]);
    return { cut, bestTotal: APPROACH_ORDER.reduce((b, a) => (s[a].byLevel.total.wmape < s[b].byLevel.total.wmape ? a : b), 'topdown'),
      bestItemLoc: APPROACH_ORDER.reduce((b, a) => (s[a].byLevel['item-location'].wmape < s[b].byLevel['item-location'].wmape ? a : b), 'topdown') };
  });
  const cb = ORIGINS.map(cut => checkBalance(cut));
  const maxGap = Math.max(...cb.flatMap(c => c.gap.map(Math.abs)));
  const ds = getDataset();
  const months = ORIGINS.reduce((s, c) => s + (ds.history - c), 0);
  return {
    months, all: Object.fromEntries(APPROACH_ORDER.map(a => [a, Object.fromEntries(LEVEL_ORDER.map(l => [l, { wmape: lv(a, l), bias: all[a].byLevel[l].bias }]))])),
    ladder: Object.fromEntries(LEVEL_ORDER.map(f => [f, Object.fromEntries(LEVEL_ORDER.map(l => [l, ladder[f].byLevel[l].wmape]))])),
    bestTotal: bestAt('total'), bestItem: bestAt('item'), bestItemLoc: bestAt('item-location'), bestLeaf: bestAt('leaf'),
    tdItemRatio: lv('topdown', 'item') / lv('bottomup', 'item'),
    hybridTotalEqualsTopdown: Math.abs(lv('hybrid', 'total') - lv('topdown', 'total')) < 1e-12,
    perCut, maxGap,
    cityTD: all.topdown.byNode['item|CITY-BIKE'].wmape, cityBU: all.bottomup.byNode['item|CITY-BIKE'].wmape,
    helmetTD: all.topdown.byNode['item|HELMET'].wmape, helmetBU: all.bottomup.byNode['item|HELMET'].wmape,
  };
}

export const IQ = [
  { q: 'Compare top-down and bottom-up forecasting. When would you use each?',
    a: `<p><strong>Top-down forecasts an aggregate, such as the total market or a product family, and splits it down by mix percentages. Bottom-up forecasts every SKU (or SKU × location) and adds them up. Top-down is fast and stable at the top but weak below it; bottom-up captures local patterns but takes more effort and its small series are noisy.</strong></p>
<table>
<tr><th></th><th>Top-down</th><th>Bottom-up</th></tr>
<tr><td>How</td><td>Forecast the aggregate, split by mix</td><td>Forecast each SKU, sum up</td></tr>
<tr><td>Course example</td><td>A launch: start with market size, estimate market share, adjust for strengths and weaknesses</td><td>Departments forecast their own SKUs</td></tr>
<tr><td>Strength</td><td>Fast; uses the steadiest series</td><td>Captures trends and seasonal swings at a granular level</td></tr>
<tr><td>Weakness</td><td>A static split cannot carry SKU-specific patterns</td><td>Takes longer; needs forecasts, systems and resources for every item</td></tr>
</table>
<p><strong>When to use it:</strong> top-down for new markets and launches where you size the opportunity, and for long-range totals; bottom-up where SKUs have their own seasonality or large swings, which the course notes it suits.</p>
<p><strong>Example (this module: hold-out WMAPE, 12 months over three origins, each approach a full engine run):</strong> at item level, top-down scores <strong>27.0%</strong> against <strong>10.3%</strong> bottom-up, <strong>2.6×</strong> the error. On CITY-BIKE it is 27.1% against 9.7%, because a static split cannot carry the city bike's summer peak.</p>
<p><strong>Key takeaway:</strong> top-down's weak point is the split, bottom-up's is noise and effort; choose by measuring accuracy at the level where decisions are made.</p>`,
    tip: 'Name the split as top-down\'s weak point and noise/effort as bottom-up\'s, then say "measure at the decision level".' },
  { q: 'What is middle-out, and why do many companies forecast there?',
    a: `<p><strong>Middle-out makes the statistical forecast at a level in the middle of the hierarchy, often item × location, then adds up for reporting and splits down by mix for execution. It keeps enough volume per series for the models to find signal, while each series is still uniform enough that its own season and trend are modelled rather than averaged away.</strong></p>
<ul>
<li><strong>Enough volume:</strong> unlike the leaves, each series is large enough to be stable.</li>
<li><strong>Still uniform:</strong> unlike the total, each series has one seasonal shape and one trend.</li>
<li><strong>Up and down:</strong> summed for reporting levels, split by mix to leaves such as channel.</li>
</ul>
<p><strong>Example (this module's hold-out):</strong></p>
<table>
<tr><th>Approach</th><th>Total</th><th>Item</th><th>Item × DC</th><th>Leaf</th></tr>
<tr><td>Top-down (from total)</td><td>5.1%</td><td>27.0%</td><td>27.3%</td><td>27.6%</td></tr>
<tr><td>Middle-out (item × location)</td><td>2.5%</td><td>9.7%</td><td>11.4%</td><td>13.2%</td></tr>
<tr><td>Bottom-up (from leaf)</td><td>3.5%</td><td>10.3%</td><td>12.1%</td><td>13.3%</td></tr>
</table>
<p>Middle-out is best at every level here. That is a result on this data, not a law: on one of the three origins bottom-up gives the best total.</p>
<p><strong>Key takeaway:</strong> middle-out means sum up and split down from a planning level chosen for both volume and uniformity.</p>`,
    tip: 'Middle-out = "sum up and split down from a planning level". Mention uniformity, not just volume.' },
  { q: 'What does "check and balance" between top-down and bottom-up mean in practice?',
    a: `<p><strong>Run both views and compare them at an agreed level. The course presents the hybrid of top-down and bottom-up as a check-and-balance process: where the two totals differ by more than a tolerance, the gap is a question to investigate before the number is committed, and the agreed number is then pushed through the hierarchy.</strong></p>
<ol>
<li><strong>Top-down view:</strong> leadership, finance or a market model, such as market size × share or a growth target.</li>
<li><strong>Bottom-up view:</strong> the sum of SKU × location forecasts after planner review.</li>
<li><strong>Gap beyond tolerance:</strong> is the top-down view missing a launch or a lost customer? Is the bottom-up view carrying optimism or sandbagging? Owners explain it.</li>
<li><strong>Reconcile:</strong> push the agreed number through the hierarchy so every level adds up, usually keeping the bottom-up mix and scaling it to the agreed total.</li>
</ol>
<p><strong>Example (this module):</strong> the "hybrid" approach keeps the bottom-up shape and the top-down level, so its total equals the top-down total (<strong>5.1%</strong>) while its item-level error (<strong>10.8%</strong>) is close to bottom-up's. On the hold-out, the top-down and bottom-up totals were never more than <strong>9.1%</strong> apart in any month. Agreement does not prove both right, since they can share a blind spot, but a large gap reliably signals that one view is missing something.</p>
<p><strong>Key takeaway:</strong> compare, investigate the gap, then reconcile proportionally.</p>`,
    tip: 'Say what happens to the gap (investigate, then reconcile proportionally), not just "compare them".' },
  { q: 'Is a forecast made at a higher level always more accurate?',
    a: `<p><strong>At its own level a higher-level series is smoother, so its own error is usually lower. But that is the wrong comparison: a total forecast has to be split before anyone can act on it, and the split adds error; and adding up well-modelled lower-level forecasts can even give a better total than forecasting the total directly.</strong></p>
<ul>
<li><strong>At its own level:</strong> aggregation smooths noise, so error tends to fall.</li>
<li><strong>At the decision level:</strong> the aggregate forecast must be split, and the split cannot know each item's own seasonality or trend.</li>
<li><strong>Not monotone:</strong> summing pieces that each carry their own pattern can beat one model of the mixed total.</li>
</ul>
<p><strong>Example (this module: every run scored at every level):</strong></p>
<ul>
<li><strong>At the total:</strong> the direct total forecast scores <strong>5.1%</strong>; middle-out summed up scores <strong>2.5%</strong> and bottom-up <strong>3.5%</strong>. Both beat forecasting the total directly.</li>
<li><strong>At item level:</strong> the total forecast split down scores <strong>27.0%</strong>; on HELMET it is 23.2% against 5.1% bottom-up.</li>
</ul>
<p><strong>Key takeaway:</strong> avoid "aggregate is always better"; compare approaches at the level where the decision is made.</p>`,
    tip: 'Avoid "aggregate is always better". Quote the direction from data and the level at which it was measured.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Hierarchy & Consensus',
    title: 'Top-Down · Bottom-Up · Hybrid',
    subtitle: 'Forecast the top and split it, forecast the bottom and sum it, or do both and make them check each other. The answer is not a belief but a measurement: score every approach at every level of the hierarchy.',
    tabs: [
      { id: 'live', label: '🔺 Three ways through the tree' },
      { id: 'approaches', label: '🧭 The three approaches', content: '<div id="tdbu-approaches">' + scroll('<p class="ctrl-label">Running the hold-out forecasts…</p>') + '</div>' },
      { id: 'check', label: '⚖️ Check & balance', content: '<div id="tdbu-check">' + scroll('<p class="ctrl-label">Running the hold-out forecasts…</p>') + '</div>' },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  let alive = true;
  later('g5-tdbu-facts', () => FACTS()).then(f => {
    if (!alive) return;
    const a = container.querySelector('#tdbu-approaches'), c = container.querySelector('#tdbu-check');
    if (a) a.innerHTML = approachesTab(f);
    if (c) c.innerHTML = checkTab(f);
  });
  const stop = buildCanvas(container, () => alive);
  return () => { alive = false; if (stop) stop(); };
}

const SHORT = { 'CITY-BIKE': 'CITY', 'E-BIKE': 'E-BIKE', 'KIDS-BIKE': 'KIDS', HELMET: 'HELMET', 'SPARE-WHEEL': 'SPARE', 'E-KIT': 'E-KIT' };
const nodeLabel = (level, key) => {
  if (level === 'total') return 'TOTAL';
  if (key === 'SPARE-WHEEL') return 'SPARE-WHL';
  if (level === 'item-location') { const [it, loc] = key.split('@'); return `${SHORT[it] || it} ${loc.replace('DC-', '')[0]}`; }
  return key;
};
const errColor = e => (!Number.isFinite(e) ? C.slate : e < 0.1 ? DPV.good : e < 0.2 ? DPV.warn : DPV.bad);

function buildCanvas(container, isAlive) {
  const tab = container.querySelector('#tab-live');
  const ds = getDataset();
  tab.innerHTML = canvasBlock({
    id: 'tb',
    height: 540,
    caption: 'Top: the hierarchy Total → family → item → item × DC (the channel level under CITY-BIKE is scored in the bars but not drawn). Each node shows the <b>hold-out WMAPE</b> of the chosen approach at that node, border green &lt; 10%, amber &lt; 20%, red ≥ 20%. Each approach is a full engine run with the statistical forecast made at its level on history cut at the origin, then split down by 12-month mix and summed up. Bottom left: WMAPE at each level for all four approaches. Bottom right: the check and balance — the top-down total against the bottom-up total over the hold-out months, months beyond the tolerance ringed.',
    controls: select('tb-app', 'Colour the tree by', APPROACH_ORDER.map(a => ({ value: a, label: APPROACHES[a].label })), 'topdown') +
      select('tb-cut', 'Hold-out origin', [{ value: 'pooled', label: 'All 3 origins pooled' }, ...ORIGINS.map(c => ({ value: String(c), label: `Cut after ${ds.labels[c - 1]} (${ds.history - c} months)` }))], 'pooled'),
    controls2: slider('tb-tol', 'Check tolerance ±%', 1, 15, 1, 5) + '<span class="ctrl-label">Hover a node or a bar for its numbers</span>',
    status: 'Running hold-out forecasts…',
  }) + explainer(`
    <h3>What you're watching</h3>
    <p><strong>Top-down</strong> forecasts one smooth series — the total — and splits it to leaves by each leaf's share of the last 12 months. At the top it does well; one level down it falls apart, because a flat share cannot turn one seasonal-looking total into a flat helmet line, a rising e-bike line and a launching e-kit. <strong>Bottom-up</strong> forecasts every leaf with its own model and sums; <strong>middle-out</strong> (this engine's default) does the same from item × location. <strong>Hybrid</strong> keeps the bottom-up shape and rescales it to the top-down total, so at the total it inherits top-down's error and below it sits close to bottom-up.</p>
    <p>Switch origins: the winner at each level can change from one cut-off to the next — a few months of hold-out is one draw, which is why the pooled view is the default. The check panel shows why companies run both: where the two totals disagree by more than the tolerance, somebody has to explain the gap before the number is committed.</p>
    <p><b>Interview angle:</b> "Top-down or bottom-up?" — neither by belief. Score each at the level where the decision is taken, and use the other as a check.</p>`);

  const canvas = tab.querySelector('#tb-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let app = 'topdown', cutSel = 'pooled', tol = 0.05, hoverNode = null, hoverBar = -1, treeGeo = null, nodes = [], barGeo = null;
  let scores = null;   // { pooled: {...}, 31: {...}, ... } — filled asynchronously

  const tree = () => {
    const s = scores[cutSel].topdown && scores[cutSel][app];
    const node = (level, key, children) => {
      const n = s.byNode[`${level}|${key}`];
      const o = { label: nodeLabel(level, key), value: n.wmape, color: errColor(n.wmape), level, key, children, highlight: hoverNode === `${level}|${key}` };
      nodes.push(o); return o;
    };
    nodes = [];
    const items = level => aggregate(ds.series, level);
    return node('total', 'ALL', items('family').map(f => node('family', f.key,
      items('item').filter(i => ds.series.find(x => x.item === i.key).family === f.key).map(i => node('item', i.key,
        items('item-location').filter(il => il.key.startsWith(i.key + '@')).map(il => node('item-location', il.key, [])))))));
  };

  function draw() {
    clear(ctx);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (!scores) {
      ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui';
      ctx.fillText('Running 12 engine forecasts on cut-off histories…', 24, 40);
      return;
    }
    const S = scores[cutSel];
    const originTxt = cutSel === 'pooled' ? `all three origins pooled (${ORIGINS.map(c => ds.labels[c]).join(', ')} starts)` : `hold-out ${ds.labels[+cutSel]} – ${ds.labels[ds.history - 1]}`;
    ctx.fillText(`${APPROACHES[app].label} · hold-out WMAPE at each node · ${originTxt}`, 24, 16);
    treeGeo = drawTree(ctx, { x: 18, y: 28, w: 784, h: 216 }, tree(), { valueFmt: v => (Number.isFinite(v) ? pct(v, 1) : 'no orders'), nodeW: 96, nodeH: 32 });

    // grouped bars: WMAPE at each level for every approach
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Hold-out WMAPE at each level of the hierarchy', 56, 276);
    drawLegend(ctx, 56, 292, APPROACH_ORDER.map(a => ({ label: APPROACHES[a].short, color: APPROACHES[a].color, kind: 'box' })), { gap: 12 });
    const levelLabels = ['Total', 'Family', 'Item', 'Item×DC', 'Leaf'];
    const vals = APPROACH_ORDER.map(a => LEVEL_ORDER.map(l => S[a].byLevel[l].wmape));
    barGeo = drawGroupedBars(ctx, { x: 56, y: 328, w: 444, h: 162 }, {
      labels: levelLabels, yMin: 0, yFmt: v => pct(v, 0),
      groups: APPROACH_ORDER.map((a, j) => ({ label: APPROACHES[a].short, values: vals[j], color: APPROACHES[a].color })),
    });
    // mark the winner per level
    ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    LEVEL_ORDER.forEach((l, i) => {
      const best = APPROACH_ORDER.reduce((b, a) => (S[a].byLevel[l].wmape < S[b].byLevel[l].wmape ? a : b), 'topdown');
      ctx.fillStyle = APPROACHES[best].color;
      ctx.fillText(`best: ${APPROACHES[best].short}`, 56 + barGeo.slot * i + barGeo.slot / 2, 318);
    });
    if (hoverBar >= 0) {
      ctx.strokeStyle = 'rgba(226,232,240,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(56 + barGeo.slot * hoverBar + 2, 306, barGeo.slot - 4, 186);
    }

    // check and balance
    const cut = cutSel === 'pooled' ? ORIGINS[0] : +cutSel;
    const cb = checkBalance(cut, tol);
    const back = 8, hist = aggregate(ds.series, 'total')[0].history;
    const labels = ds.labels.slice(cut - back, ds.history);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Check & balance: total, cut after ${ds.labels[cut - 1]}${cutSel === 'pooled' ? ' (first origin)' : ''}`, 560, 282);
    drawLegend(ctx, 560, 298, [{ label: 'Actual', color: DPV.actual }, { label: 'Top-down', color: C.amber }, { label: 'Bottom-up', color: C.violet }], { gap: 10 });
    const lc = drawLineChart(ctx, { x: 600, y: 314, w: 200, h: 176 }, {
      labels, labelEvery: 4, yFmt: v => fmt(v),
      series: [
        { values: hist.slice(cut - back), color: DPV.actual, width: 1.8, dots: true },
        { values: cb.td, from: back, color: C.amber, width: 2 },
        { values: cb.bu, from: back, color: C.violet, width: 2 },
      ],
      windows: [{ from: back, to: labels.length - 1, color: DPV.holdout, label: 'hold-out' }],
      markers: cb.flagged.map(i => ({ t: back + i, v: (cb.td[i] + cb.bu[i]) / 2, color: DPV.bad })),
    });

    // read-outs
    const hn = hoverNode && nodes.find(n => `${n.level}|${n.key}` === hoverNode);
    if (hn) {
      $('#tb-status').textContent = `${LEVELS[hn.level].label} ${hn.key}: ` + (Number.isFinite(S.topdown.byNode[hoverNode].wmape) ? APPROACH_ORDER.map(a => `${APPROACHES[a].short} ${pct(S[a].byNode[hoverNode].wmape)}`).join(' · ') : 'no orders in the hold-out months, so WMAPE is undefined here (its forecast still counts as error at the levels above)');
    } else if (hoverBar >= 0) {
      const l = LEVEL_ORDER[hoverBar];
      $('#tb-status').textContent = `${LEVELS[l].label}: ` + APPROACH_ORDER.map(a => `${APPROACHES[a].short} WMAPE ${pct(S[a].byLevel[l].wmape)}, bias ${S[a].byLevel[l].bias >= 0 ? '+' : ''}${pct(S[a].byLevel[l].bias)}`).join(' · ');
    } else {
      $('#tb-status').textContent = `Check: ${cb.flagged.length} of ${cb.gap.length} months outside ±${Math.round(tol * 100)}% · largest gap ${pct(Math.max(...cb.gap.map(Math.abs)))} · hover a node or a bar`;
    }
    $('#tb-tol-val').textContent = Math.round(tol * 100);
    const me = S[app].byLevel;
    const bestTot = APPROACH_ORDER.reduce((b, a) => (S[a].byLevel.total.wmape < S[b].byLevel.total.wmape ? a : b), 'topdown');
    const bestIL = APPROACH_ORDER.reduce((b, a) => (S[a].byLevel['item-location'].wmape < S[b].byLevel['item-location'].wmape ? a : b), 'topdown');
    $('#tb-ledger').innerHTML = cards([
      { color: APPROACHES[app].color, title: `${APPROACHES[app].short}: top vs bottom`, body: `WMAPE <b>${pct(me.total.wmape)}</b> at the total, <b>${pct(me.item.wmape)}</b> at item, <b>${pct(me['item-location'].wmape)}</b> at item × DC. Bias at the total ${me.total.bias >= 0 ? '+' : ''}${pct(me.total.bias)}.` },
      { color: C.teal, title: 'Best at the total', body: `<b>${APPROACHES[bestTot].short}</b> (${pct(S[bestTot].byLevel.total.wmape)}). ${bestTot === 'topdown' || bestTot === 'hybrid' ? 'Forecasting the smooth total directly pays off at that level.' : 'Summing well-modelled pieces beat forecasting the total directly.'}` },
      { color: C.violet, title: 'Best at item × DC (where supply acts)', body: `<b>${APPROACHES[bestIL].short}</b> (${pct(S[bestIL].byLevel['item-location'].wmape)}) vs top-down ${pct(S.topdown.byLevel['item-location'].wmape)}: a flat 12-month share cannot carry each item's own pattern.` },
      { color: cb.flagged.length ? C.red : C.green, title: 'Check and balance', body: `Top-down and bottom-up totals over ${cb.gap.length} hold-out months: ${cb.flagged.length ? `<b>${cb.flagged.length}</b> month${cb.flagged.length > 1 ? 's' : ''} differ by more than ±${Math.round(tol * 100)}% — review before committing.` : `all within ±${Math.round(tol * 100)}% — the two views agree.`}` },
    ]);
  }

  $('#tb-app').addEventListener('change', e => { app = e.target.value; draw(); });
  $('#tb-cut').addEventListener('change', e => { cutSel = e.target.value; draw(); });
  $('#tb-tol').addEventListener('input', e => { tol = +e.target.value / 100; draw(); });
  canvas.addEventListener('mousemove', e => {
    if (!scores || !treeGeo) return;
    const p = canvasPoint(canvas, e);
    let hn = null, hb = -1;
    if (p.y < 260) {
      for (const n of nodes) {
        const x = treeGeo.pos.get(n), y = treeGeo.yAt(['total', 'family', 'item', 'item-location'].indexOf(n.level));
        if (Math.abs(p.x - x) <= treeGeo.w / 2 && p.y >= y && p.y <= y + treeGeo.nodeH) { hn = `${n.level}|${n.key}`; break; }
      }
    } else if (barGeo && p.x >= 56 && p.x <= 500 && p.y > 300) {
      const i = Math.floor((p.x - 56) / barGeo.slot); hb = i >= 0 && i < LEVEL_ORDER.length ? i : -1;
    }
    if (hn !== hoverNode || hb !== hoverBar) { hoverNode = hn; hoverBar = hb; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hoverNode = null; hoverBar = -1; if (scores) draw(); });
  draw();
  later('g5-tdbu-scores', () => ({ pooled: scoreAll(ORIGINS), ...Object.fromEntries(ORIGINS.map(c => [String(c), scoreAll([c])])) })).then(s => {
    if (!isAlive()) return;
    scores = s; draw();
  });
  return null;
}

function approachesTab(f) {
  const A = f.all;
  return scroll(
    section('Top-down', 'Start from the aggregate and split it.',
      cards([
        { color: C.amber, title: '1 · Size the market', body: 'Estimate the total demand in the market you serve — population, installed base, category volume, industry reports.' },
        { color: C.amber, title: '2 · Estimate your share', body: 'Apply the share you expect to win, from history in similar regions or products, or from analogues.' },
        { color: C.amber, title: '3 · Adjust for strengths and weaknesses', body: 'Distribution reach, price position, brand, capacity. The result is a total that is then split to items and locations by mix %.' },
      ]) +
      table(['Strengths', 'Weaknesses'], [
        ['Fast; one forecast instead of thousands', 'The split is only as good as the mix — static shares cannot carry item-level seasonality, trend or launches'],
        ['Uses the most stable, least noisy series', 'Local signals (a lost customer, a regional event) are invisible at the top'],
        ['Natural for new markets, launches and long-range strategy', 'Easily becomes a target dressed up as a forecast'],
        ['Aligns with financial plans and budgets', 'Weak base for revenue, staffing and supply decisions made at a granular level'],
      ])) +
    section('Bottom-up', 'Forecast every leaf and add them up.',
      cards([
        { color: C.violet, title: 'Ground-level forecast', body: 'Each department, region or planner forecasts its own SKUs and locations — the people nearest the customer.' },
        { color: C.violet, title: 'Requirements and costs', body: 'From the granular forecast, derive workforce, network and supply needs and what they cost.' },
        { color: C.violet, title: 'Roll up the benefits', body: 'Sum to the total and compare the financial outcome with the plan.' },
      ]) +
      table(['Pros', 'Cons'], [
        ['Captures trends and seasonal swings where they happen; decisions can be made at a granular level', 'Slower: a plan and forecast for every individual item'],
        ['Departments own their numbers, often at SKU level', 'Needs the systems, data and people to support it'],
        ['Suits seasonal businesses and companies with large swings', 'Small series are noisy; optimism or sandbagging adds up across many hands'],
      ])) +
    section('Hybrid and middle-out', 'Use both directions on purpose.',
      prose('<p>A <strong>hybrid</strong> runs both approaches and lets each check the other: the top-down view sets or challenges the level, the bottom-up view supplies the distribution. In this module the hybrid keeps the bottom-up leaf forecasts and rescales them proportionally so they sum to the top-down total (<code>reconcile</code>). <strong>Middle-out</strong> forecasts at a level in between — here item × DC, the engine\'s default — and sums up and splits down from there.</p>')) +
    section('Measured on the illustrative data', `Hold-out WMAPE, ${f.months} months over three origins pooled, each approach a full engine run.`,
      table(['Approach', 'Total', 'Family', 'Item', 'Item × DC', 'Leaf'], APPROACH_ORDER.map(a => [APPROACHES[a].label, ...LEVEL_ORDER.map(l => pct(A[a][l].wmape))])) +
      cards([
        { color: C.amber, title: 'Top-down collapses below the top', body: `At item level top-down scores <b>${pct(A.topdown.item.wmape)}</b> against <b>${pct(A.bottomup.item.wmape)}</b> bottom-up — ${f.tdItemRatio.toFixed(1)}× the error. CITY-BIKE: ${pct(f.cityTD)} vs ${pct(f.cityBU)}; HELMET: ${pct(f.helmetTD)} vs ${pct(f.helmetBU)}.` },
        { color: C.teal, title: 'Not monotone', body: `Best at the total: <b>${APPROACHES[f.bestTotal].short}</b> (${pct(A[f.bestTotal].total.wmape)} vs top-down ${pct(A.topdown.total.wmape)}). Summing well-modelled pieces can give a better total than forecasting the total.` },
        { color: C.violet, title: 'Where supply acts', body: `Best at item × DC: <b>${APPROACHES[f.bestItemLoc].short}</b>; at leaf: <b>${APPROACHES[f.bestLeaf].short}</b>.` },
        { color: C.pink, title: 'Hybrid inherits the top', body: `At the total the hybrid is the top-down forecast by construction (${pct(A.hybrid.total.wmape)}); below, it keeps the bottom-up shape (item ${pct(A.hybrid.item.wmape)}).` },
      ])) +
    section('The full ladder', 'Hold-out WMAPE (rows: level where the statistical forecast is made; columns: level where it is scored).',
      table(['Made at ↓ / scored at →', 'Total', 'Family', 'Item', 'Item × DC', 'Leaf'], LEVEL_ORDER.map(m => [LEVELS[m].label, ...LEVEL_ORDER.map(l => pct(f.ladder[m][l]))])) +
      prose('<p>Read down a column to choose where to forecast for a given decision level. The <a href="#dp-granularity">Granularity &amp; Hierarchies</a> module measures each run at its own level only; here every run is scored at every level, which is the comparison that matters.</p>'))
  );
}

function checkTab(f) {
  return scroll(
    section('Check and balance', 'Two independent views of the same number are a control.',
      cards([
        { color: C.amber, title: 'Top-down view', body: 'Leadership, finance or a market model: market size × share, growth targets.' },
        { color: C.violet, title: 'Bottom-up view', body: 'The sum of SKU × location forecasts after planner review.' },
        { color: C.red, title: 'Gap beyond tolerance', body: 'A question, not an error: a launch the top-down missed? optimism in the bottom-up? a customer lost? Owners explain it before the number is committed.' },
        { color: C.green, title: 'Reconcile', body: 'Push the agreed number through the hierarchy so every level adds up — proportionally to the bottom-up mix, or by adjusting the split.' },
      ]) +
      prose(`<p>On the hold-out the two totals were never more than <b>${pct(f.maxGap)}</b> apart in any month. That they are close does not make either right — both can share a blind spot — but a large gap is a reliable signal that one view is missing information.</p>`)) +
    section('Worked example: proportional reconciliation', 'Bottom-up leaves 60, 30 and 10 (sum 100); the agreed total is 110.',
      table(['Leaf', 'Bottom-up', 'Share', 'Reconciled = 110 × share'], [
        ['A', '60', '60%', '66'], ['B', '30', '30%', '33'], ['C', '10', '10%', '11'], ['Total', '100', '100%', '110'],
      ]) +
      prose('<p>The leaf shares come from the bottom-up forecast (its shape), the level from the agreed top. That is exactly the hybrid on the canvas. The alternative — keep each leaf and push the whole gap onto one of them — is simpler but dumps the disagreement where it may not belong.</p>')) +
    section('Choosing the approach', '',
      table(['Situation', 'Lean towards', 'Why'], [
        ['New market or launch, little history', 'Top-down', 'Market size × share is the only data you have.'],
        ['Many items with their own seasonality and trend', 'Bottom-up or middle-out', 'A flat split averages their patterns away.'],
        ['Thousands of tiny, noisy series', 'Middle-out', 'Enough volume per series for signal; split down by mix.'],
        ['Budget and long-range capacity', 'Top-down with a bottom-up check', 'Decisions are made on aggregates; the check keeps them honest.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Top-down is always more accurate because the top is smoother.', `Only at the top. On this data top-down is ${f.tdItemRatio.toFixed(1)}× worse than bottom-up at item level.`],
        ['Bottom-up is always more accurate because it is more detailed.', 'Detail adds noise; very small series often do better from a middle level split down.'],
        ['Hybrid means averaging the two forecasts.', 'It means using each where it is strong — typically the level from one and the distribution from the other — after investigating gaps.'],
        ['If top-down and bottom-up agree, the forecast is right.', 'They can share a blind spot. Agreement removes one kind of error, not all of them.'],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The Product Guide distinguishes a <em>stat level</em>, where the statistical forecast is generated, from the <em>planning level</em>, and names Disaggregation and Reconciliation as capabilities, with actions to disaggregate the stat forecast to the planning level and to produce a reconciled forecast. It also stitches forecasts from separate short-, mid- and long-term horizons into one common line. The configuration details are not covered in the course material, so they are taught here at map level. The engine in this tool is an illustration, not o9\'s engine. See <a href="#dp-disaggregation">Mix % &amp; Disaggregation</a> for how the split itself works.</p>'))
  );
}
