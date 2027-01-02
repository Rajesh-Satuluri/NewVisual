// dp/granularity.js — Granularity & Hierarchies (Framing the Forecast).
// Canvas: the 13 leaves of the illustrative dataset as an item × location ×
// channel cube. Pick a level and the cube is sliced into that level's groups
// (sim/dp/hierarchy.js aggregate / LEVELS); every group's history is drawn
// divided by its own mean so noise is comparable; bars give each group's CoV
// (segmentation.profile) and the ladder gives the volume-weighted backtest
// error of a full engine run made at each level (runForecast forecastLevel).
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawBars, drawLegend, canvasPoint, DPV, SERIES_COLORS, fmt, pct } from '../../components/dp-viz.js';
import { aggregate, LEVELS, LEVEL_ORDER } from '../../sim/dp/hierarchy.js';
import { profile } from '../../sim/dp/segmentation.js';
import { runForecast } from '../../sim/dp-engine.js';
import { ITEMS } from '../../sim/dp/series.js';
import { getRun, getDataset, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

const LEVEL_OPTS = LEVEL_ORDER.map(l => ({ value: l, label: `${LEVELS[l].label}` }));
const SHORT = { 'CITY-BIKE': 'CITY', 'E-BIKE': 'EBIKE', 'KIDS-BIKE': 'KIDS', HELMET: 'HELM', 'SPARE-WHEEL': 'SPARE', 'E-KIT': 'EKIT', 'DC-NORTH': 'N', 'DC-SOUTH': 'S', RETAIL: 'R', ONLINE: 'O' };
const TINY = { 'CITY-BIKE': 'CB', 'E-BIKE': 'EB', 'KIDS-BIKE': 'KB', HELMET: 'HM', 'SPARE-WHEEL': 'SW', 'E-KIT': 'EK', 'DC-NORTH': 'N', 'DC-SOUTH': 'S', RETAIL: 'R', ONLINE: 'O' };
/** Axis label for a group key: full name when there is room, codes when there are many groups. */
export const shortKey = (k, n = 1) => {
  if (!k.includes('@')) return k;
  const map = n > 11 ? TINY : SHORT;
  return k.split(/[@/]/).map(p => map[p] || p).join('·');
};

const RUNS = new Map();
/** The engine run with the statistical forecast made at a given level (cached). */
export function runAt(level) {
  if (level === 'item-location') return getRun();
  if (!RUNS.has(level)) RUNS.set(level, runForecast(getDataset(), { forecastLevel: level }));
  return RUNS.get(level);
}

const sum = a => a.reduce((s, x) => s + x, 0);
/** Every group at a level with its CoV and volume. */
export function levelStats(level, ds = getDataset()) {
  const groups = aggregate(ds.series, level).map(g => {
    const p = profile(g.history, { season: ds.season });
    return { key: g.key, members: g.members, history: g.history, cov: p.cov, volume: sum(g.history) };
  });
  const vol = sum(groups.map(g => g.volume));
  return { level, groups, weightedCov: sum(groups.map(g => g.cov * g.volume)) / vol, smallest: Math.min(...groups.map(g => g.volume)) };
}

export function FACTS() {
  const ladder = Object.fromEntries(LEVEL_ORDER.map(l => [l, runAt(l).kpi.backtestWmape]));
  const cov = Object.fromEntries(LEVEL_ORDER.map(l => [l, levelStats(l).weightedCov]));
  const counts = Object.fromEntries(LEVEL_ORDER.map(l => [l, aggregate(getDataset().series, l).length]));
  const leafRun = runAt('leaf');
  const w = id => leafRun.groups.find(g => g.key === id).winner.wmape;
  return {
    ladder, cov, counts,
    southOnline: w('CITY-BIKE@DC-SOUTH/ONLINE'), southRetail: w('CITY-BIKE@DC-SOUTH/RETAIL'),
    statLevel: getRun().config.forecastLevel,
  };
}

export const IQ = [
  { q: 'What is a forecast grain, and how do you choose it?',
    a: `<p><strong>The grain is the combination of dimension levels and time bucket at which a forecast number exists, for example item × DC × channel × week. You choose it from the decision that consumes the forecast, then check whether each series at that grain still has enough signal.</strong></p>
<ul>
<li><strong>Decision first:</strong> store replenishment needs item × store × week; supplier orders need component group × plant × month; budgets need family × region × month.</li>
<li><strong>Then noise:</strong> the finer the grain, the smaller and noisier each series, with less history per bucket.</li>
<li><strong>Often two levels:</strong> the statistical forecast is made at a steadier planning level and split down to the grain each decision needs.</li>
<li><strong>Several grains at once:</strong> one company typically runs several forecasts, each at the grain and horizon of its process.</li>
</ul>
<p><strong>Example (the DP Product Guide's business case):</strong> a weekly forecast for the next 6 months at planning-item level for the USA but brand level (L2) for Canada, plus a monthly forecast for the next 2 years at category level (L3). Different horizons, different grains, same demand.</p>
<p><strong>What is the trade-off?</strong> A fine grain matches the decision exactly but is noisy to forecast directly; a coarse grain forecasts better but has to be split down, and the split adds its own error.</p>
<p><strong>Key takeaway:</strong> decision first, then noise. Pick the grain the decision needs and the level the signal supports, and connect them by aggregation and disaggregation.</p>`,
    tip: 'Lead with "decision first, then noise", and mention that one company runs several grains for several processes.' },
  { q: 'Planning level vs reporting level — what is the difference?',
    a: `<p><strong>The planning (stat) level is where the statistical forecast is generated and adjusted, chosen for signal quality and planner workload. Reporting levels are the other cuts the business looks at: family, region, channel, account. Numbers move between them by aggregation and disaggregation, so every level shows the same demand.</strong></p>
<table>
<tr><th></th><th>Planning (stat) level</th><th>Reporting levels</th></tr>
<tr><td>Purpose</td><td>Generate and adjust the statistical forecast</td><td>Show the numbers in the business's own cuts</td></tr>
<tr><td>Chosen for</td><td>Signal quality, data volume, workload</td><td>The questions people ask</td></tr>
<tr><td>In this tool</td><td>Item × location (11 series)</td><td>Total, family, item, leaf</td></tr>
<tr><td>Numbers arrive by</td><td>Forecasting</td><td>Summing up, or splitting down by mix %</td></tr>
</table>
<ul>
<li><strong>Aggregation:</strong> sum the planning-level forecast up to family, region or total.</li>
<li><strong>Disaggregation:</strong> split it down to leaves (for example item × DC × channel) by a mix % or profile.</li>
<li><strong>Consistency:</strong> finance, sales and supply all see numbers that add up to the same total.</li>
</ul>
<p><strong>In o9 (DP Product Guide):</strong> the stat level is defined through stat attributes in master data, such as Stat Item and Stat Account, with parent attributes such as Stat Item Group. The Guide also notes that driver data can only be aggregated or disaggregated between levels of the same hierarchy: week to planning month is supported, week to calendar month is not.</p>
<p><strong>Key takeaway:</strong> forecast where the signal is, report where the questions are, and keep the levels consistent.</p>`,
    tip: 'Say "aggregate up, disaggregate down by mix", and that consistency across levels is the point.' },
  { q: 'Why are leaf-level series noisier, and what do you do about it?',
    a: `<p><strong>Random ups and downs in separate series partly cancel when you add them, so a total varies less, relative to its size, than its parts. Leaves are the smallest series, so they carry the most noise relative to their volume.</strong></p>
<ul>
<li><strong>The mechanism:</strong> random fluctuations in different leaves are not perfectly correlated, so summing them smooths them out; the coefficient of variation (standard deviation ÷ mean) falls as you go up.</li>
<li><strong>Not a law:</strong> adding unlike series (seasonal bikes with flat accessories) can make the total harder, not easier, to model.</li>
</ul>
<p><strong>Example (this module: the whole engine run with the stat forecast at each level):</strong></p>
<table>
<tr><th>Level</th><th>Series</th><th>Volume-weighted CoV</th><th>Backtest WMAPE</th></tr>
<tr><td>Total</td><td>1</td><td>0.20</td><td>5.8%</td></tr>
<tr><td>Family</td><td>2</td><td>0.25</td><td>5.4%</td></tr>
<tr><td>Item</td><td>6</td><td>0.33</td><td>7.5%</td></tr>
<tr><td>Item × location</td><td>11</td><td>0.34</td><td>9.1%</td></tr>
<tr><td>Leaf</td><td>13</td><td>0.34</td><td>9.6%</td></tr>
</table>
<p>Error rises toward the leaves, but family beats total. The smallest CITY-BIKE leaf, DC-SOUTH ONLINE, scores <strong>11.4%</strong> on its own against <strong>5.9%</strong> for the RETAIL leaf at the same DC.</p>
<p><strong>What to do about it:</strong></p>
<ul>
<li><strong>Forecast higher and split down:</strong> top-down or middle-out, with mix % to reach the leaves.</li>
<li><strong>Pool across similar series:</strong> ML models trained on many series at once borrow strength from each other.</li>
<li><strong>Measure honestly:</strong> each level's error is measured at that level; a total-level forecast still has to be split, and the leaf-level error is what supply feels.</li>
</ul>
<p><strong>Key takeaway:</strong> aggregation usually reduces noise, but it is a tendency, not a law; measure it on your own data.</p>`,
    tip: 'Quote the direction with a number, and avoid claiming aggregation always wins: mixing unlike series can hide patterns.' },
  { q: 'How has forecast granularity changed, and what made it possible?',
    a: `<p><strong>Forecasting used to follow one product chain, company → brand → package → SKU. Today the same demand is also cut by country, channel, customer and location. The course credits improvements in data collection, storage and processing speed for making large-scale forecasts across complex networks and hierarchies possible.</strong></p>
<table>
<tr><th></th><th>Then</th><th>Now</th></tr>
<tr><td>Dimensions</td><td>Company, brand, package, SKU</td><td>Plus country, channel, customer, location</td></tr>
<tr><td>Number of series</td><td>A handful</td><td>Thousands, each small</td></tr>
<tr><td>How they are run</td><td>Often by hand</td><td>Automated, with exception review</td></tr>
</table>
<ul>
<li><strong>Enablers:</strong> data collection (point-of-sale, e-commerce, EDI feeds), cheap storage and fast processing.</li>
<li><strong>The cost:</strong> many more, much smaller series. Each is noisier and has less history per bucket.</li>
<li><strong>The consequence:</strong> segmentation, automation and management by exception become necessary, because no team can review every series.</li>
</ul>
<p><strong>Key takeaway:</strong> finer granularity became possible through data and computing, and manageable only through automation and exception-based planning.</p>`,
    tip: 'Name the enablers (collection, storage, processing speed) and the consequence (more series, more noise, more automation).' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Granularity & Hierarchies',
    subtitle: 'A forecast exists at a grain — item × location × channel × time bucket — and in hierarchies above it. Lower grains match decisions better but carry more noise; the art is choosing where to forecast and how to move numbers between levels.',
    tabs: [
      { id: 'live', label: '🧱 Slice the cube' },
      { id: 'grain', label: '📐 Grains & hierarchies', content: grainTab() },
      { id: 'levels', label: '⚖️ Planning vs reporting', content: levelsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const ds = getDataset();
  const run = getRun();
  const N = run.history;
  tab.innerHTML = canvasBlock({
    id: 'gr',
    height: 500,
    caption: 'Top-left: the <b>cube</b> of 6 items × 2 DCs × 2 channels; filled cells are the 13 real leaves (dim cells do not exist), coloured by the group they fall into at the chosen level. Top-right: every group\'s 36-month history <b>divided by its own mean</b>, so a value of 1.0 is "an average month" and the wiggle is the noise. Bottom-left: each group\'s CoV (sd ÷ mean). Bottom-right: the volume-weighted backtest WMAPE of a full engine run with the statistical forecast made at each level.',
    controls: select('gr-level', 'Level', LEVEL_OPTS, 'item-location') + button('gr-up', '▲ Aggregate up') + button('gr-down', '▼ Drill down'),
    controls2: button('gr-scale', 'Show raw units') + `<span class="ctrl-label">Hover a bar or a line to highlight one group</span>`,
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>At <strong>Total</strong> every leaf is summed into one series: the lines are smooth and the CoV is low. Drill down and the cube breaks into more, smaller groups — the lines get jumpier, CoV rises, and the error of a forecast made at that level climbs. Seasonality and trend are part of CoV too, so compare levels with the ladder as well as the bars.</p>
    <p>The leaf grain (item × DC × channel) is where replenishment decisions live; the default stat level in this tool is item × location — high enough for signal, low enough for supply. The forecast is made there, split to channels by mix, and rolled up for reporting.</p>
    <p><b>Interview angle:</b> "At what level do you forecast?" — the decision sets the grain it must reach; noise decides where the statistics are done; disaggregation and reconciliation connect the two.</p>`);

  const canvas = tab.querySelector('#gr-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let level = 'item-location', raw = false, hi = -1, geoBars = null, geoLine = null;
  const locs = ['DC-NORTH', 'DC-SOUTH'], chans = ['RETAIL', 'ONLINE'];

  function drawCube(stats) {
    // The cube as two slices side by side: the RETAIL face and the ONLINE face.
    const x0 = 86, y0 = 56, cw = 36, ch = 24, gap = 16;
    const colorOfLeaf = id => { const i = stats.groups.findIndex(g => g.members.includes(id)); return i < 0 ? null : { i, c: SERIES_COLORS[i % SERIES_COLORS.length] }; };
    chans.forEach((chan, layer) => {
      const ox = x0 + layer * (2 * cw + gap);
      ctx.fillStyle = DPV.text; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(chan, ox + cw, y0 - 10);
      locs.forEach((loc, c) => { ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.fillText(loc.replace('DC-', ''), ox + c * cw + cw / 2, y0 + 6 * ch + 8); });
      ITEMS.forEach((it, r) => locs.forEach((loc, c) => {
        const id = `${it.item}@${loc}/${chan}`;
        const leaf = ds.series.find(s => s.id === id);
        const x = ox + c * cw, y = y0 + r * ch;
        const col = leaf ? colorOfLeaf(id) : null;
        ctx.fillStyle = col ? col.c : '#161E2E'; ctx.globalAlpha = col ? (hi < 0 || hi === col.i ? 0.85 : 0.18) : 0.6;
        ctx.fillRect(x, y, cw - 3, ch - 3); ctx.globalAlpha = 1;
        ctx.strokeStyle = DPV.axis; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cw - 4, ch - 4);
      }));
    });
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = DPV.muted;
    ITEMS.forEach((it, r) => ctx.fillText(it.item, x0 - 6, y0 + r * ch + ch / 2 - 1));
    ctx.textAlign = 'left';
    ctx.fillText(`${stats.groups.length} group${stats.groups.length > 1 ? 's' : ''} at ${LEVELS[level].label}`, 24, y0 + 6 * ch + 26);
    ctx.fillText('dim cell = no such leaf', 24, y0 + 6 * ch + 40);
  }

  function draw() {
    const stats = levelStats(level);
    const lr = runAt(level);
    clear(ctx);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('The leaf cube: item × DC × channel', 24, 22);
    drawCube(stats);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(raw ? 'History in units' : 'History ÷ own mean (1.0 = an average month)', 300, 22);
    geoLine = drawLineChart(ctx, { x: 300, y: 34, w: 500, h: 196 }, {
      labels: run.labels.slice(0, N),
      series: stats.groups.map((g, i) => {
        const m = g.volume / N;
        return { values: raw ? g.history : g.history.map(v => (m ? v / m : 0)), color: SERIES_COLORS[i % SERIES_COLORS.length], width: hi === i ? 2.6 : (hi < 0 ? 1.3 : 0.8) };
      }),
      yMin: 0, ...(raw ? {} : { yMax: 3 }), yFmt: v => (raw ? fmt(v) : v.toFixed(1)), labelEvery: 6,
    });

    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('CoV of each group (sd ÷ mean)', 56, 282);
    geoBars = drawBars(ctx, { x: 56, y: 296, w: 470, h: 150 }, {
      labels: stats.groups.map(g => shortKey(g.key, stats.groups.length)), values: stats.groups.map(g => g.cov), yMin: 0, yMax: Math.max(0.5, ...stats.groups.map(g => g.cov)),
      valueFmt: v => v.toFixed(2), yFmt: v => v.toFixed(1), highlight: hi < 0 ? null : hi,
      colorOf: (_, i) => SERIES_COLORS[i % SERIES_COLORS.length],
    });
    if (stats.groups.length > 11) {
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('CB CITY-BIKE · EB E-BIKE · KB KIDS-BIKE · HM HELMET · SW SPARE-WHEEL · EK E-KIT · N/S DC · R/O channel', 56, 484);
    }
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Backtest WMAPE of a run made at each level', 580, 282);
    const ladder = LEVEL_ORDER.map(l => runAt(l).kpi.backtestWmape);
    drawBars(ctx, { x: 600, y: 296, w: 200, h: 150 }, {
      labels: ['Total', 'Family', 'Item', 'Item×Loc', 'Leaf'], values: ladder, yMin: 0,
      valueFmt: v => pct(v, 1), yFmt: v => pct(v, 1), barRatio: 0.7,
      colorOf: (_, i) => (LEVEL_ORDER[i] === level ? DPV.warn : C.slate),
    });

    const g = hi >= 0 ? stats.groups[hi] : null;
    const gr = g ? lr.groups.find(x => x.key === g.key) : null;
    $('#gr-scale').textContent = raw ? 'Show ÷ own mean' : 'Show raw units';
    $('#gr-status').textContent = g
      ? `${g.key} · ${g.members.length} lea${g.members.length > 1 ? 'ves' : 'f'} · ${fmt(g.volume)} units in 36 months · CoV ${g.cov.toFixed(2)}${gr?.winner ? ` · best fit ${gr.winner.label}, backtest ${gr.rule.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'} ${pct(gr.winner.score)}` : ''}`
      : `${stats.groups.length} groups at ${LEVELS[level].label} · hover to highlight one`;
    $('#gr-ledger').innerHTML = cards([
      { color: C.amber, title: 'Series to forecast', body: `<b>${stats.groups.length}</b> at ${LEVELS[level].label} (13 leaves underneath). The smallest has <b>${fmt(stats.smallest)}</b> units over 36 months — about ${fmt(stats.smallest / N, 1)} a month.` },
      { color: C.violet, title: 'Volume-weighted CoV', body: `<b>${stats.weightedCov.toFixed(3)}</b>. Total is ${levelStats('total').weightedCov.toFixed(3)}, leaf ${levelStats('leaf').weightedCov.toFixed(3)}: adding series lets independent noise cancel.` },
      { color: C.teal, title: 'Backtest error at this level', body: `<b>${pct(lr.kpi.backtestWmape)}</b> volume-weighted WMAPE of the best-fit models when the statistical forecast is made at ${LEVELS[level].label}.` },
      { color: C.blue, title: 'What the decision needs', body: level === 'leaf' ? 'This is the grain replenishment acts on — but the noisiest one to forecast directly.' : `Supply still needs leaf numbers: a forecast made here is split down by mix % to the ${ds.series.length} leaves.` },
    ]);
  }

  const setLevel = l => { level = l; hi = -1; $('#gr-level').value = l; draw(); };
  $('#gr-level').addEventListener('change', e => setLevel(e.target.value));
  $('#gr-up').addEventListener('click', () => setLevel(LEVEL_ORDER[Math.max(0, LEVEL_ORDER.indexOf(level) - 1)]));
  $('#gr-down').addEventListener('click', () => setLevel(LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, LEVEL_ORDER.indexOf(level) + 1)]));
  $('#gr-scale').addEventListener('click', () => { raw = !raw; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    let n = -1;
    if (geoBars && p.y > 290 && p.x < 530) n = geoBars.barAt(p.x);
    else if (geoLine && p.x > 300 && p.y < 240) {
      // nearest line at the hovered month
      const t = geoLine.tAt(p.x), stats = levelStats(level);
      let bd = 14;
      stats.groups.forEach((g, i) => {
        const m = g.volume / N, v = raw ? g.history[t] : (m ? g.history[t] / m : 0);
        const d = Math.abs(geoLine.yOf(v) - p.y); if (d < bd) { bd = d; n = i; }
      });
    }
    if (n !== hi) { hi = n; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hi = -1; draw(); });
  draw();
  return null;
}

function grainTab() {
  return scroll(
    section('Defining a grain', 'A grain is one choice per dimension plus a time bucket. The decision sets it.',
      table(['Decision', 'Lead time', 'Cycle', 'Grain it needs'], [
        ['Replenish stores from the DC', '1 week', 'every week', 'Item × store × week'],
        ['Order frames and motors from the supplier', '4 months', 'every month', 'Component group × plant × month'],
        ['Plan assembly labour at the plant', '3 weeks', 'every week', 'Product group × plant × week'],
        ['Annual budget and capacity', '12+ months', 'quarterly', 'Family × region × month'],
      ])) +
    section('Granularity then vs now', 'What changed is not the product chain but everything around it.',
      cards([
        { color: C.slate, title: 'Then', body: 'One chain: company → brand → package → SKU. A handful of series, forecast monthly, often by hand.' },
        { color: C.teal, title: 'Now', body: 'Company, country, channel, customer, brand, package, SKU and location — the same demand cut many ways. Better data collection (POS, e-commerce, EDI), cheaper storage and faster processing made large-scale forecasting across networks and hierarchies possible.' },
        { color: C.amber, title: 'The price', body: 'Thousands of small series. Each one is noisier and has less history per bucket, so automation, segmentation and exception-based review become necessary.' },
      ])) +
    section('The hierarchies', 'Each dimension has its own tree; a grain picks one level from each.',
      table(['Dimension', 'Typical levels (top → bottom)', 'In the illustrative data'], [
        ['Item / product', 'All items → category → family → … → SKU (often 5–6 levels)', 'Family (BIKES, PARTS) → item (6)'],
        ['Location', 'Region → country → DC / store', 'DC-NORTH, DC-SOUTH'],
        ['Channel', 'Channel L1 → channel L2', 'RETAIL, ONLINE (CITY-BIKE only)'],
        ['Account / customer', 'Account L1 → … → ship-to', '— (not modelled)'],
        ['Region (sales)', 'Region L1 → … → territory', '— (not modelled)'],
        ['Time', 'Year → quarter → month → week → day', 'Month (36 history + 12 horizon)'],
      ])) +
    section('In o9', '',
      prose('<p>The Product Guide shows hierarchies with several levels per dimension — item levels L1 to L6, location levels such as reporting location, region and country, channel L1/L2, account and region L1–L4 — used to choose the level at which models are built and data is sliced. It also notes a constraint worth remembering: driver data can only be aggregated or disaggregated between levels of the <em>same</em> hierarchy (week → planning month works; week → calendar month does not when they are separate hierarchies). The rest of the hierarchy configuration is taught here at map level.</p>'))
  );
}

function levelsTab() {
  const f = FACTS();
  const L = l => pct(f.ladder[l]);
  return scroll(
    section('Noise vs grain on the 13 leaves', 'Measured by running the whole engine with the statistical forecast made at each level.',
      table(['Level', 'Series', 'Volume-weighted CoV', 'Backtest WMAPE'], LEVEL_ORDER.map(l => [LEVELS[l].label, String(f.counts[l]), f.cov[l].toFixed(3), L(l)]))) +
    section('Reading the table', '',
      cards([
        { color: C.teal, title: 'Lower is noisier', body: `A run made at the leaf level scores <b>${L('leaf')}</b>, at item level <b>${L('item')}</b>, at total <b>${L('total')}</b>. CoV rises the same way, from ${f.cov.total.toFixed(2)} to ${f.cov.leaf.toFixed(2)}.` },
        { color: C.amber, title: 'Not strictly monotone', body: `Family scores <b>${L('family')}</b> against <b>${L('total')}</b> for total: adding unlike series (seasonal bikes with flat parts) does not always make the sum easier to model. "Aggregate = more accurate" is a tendency, not a law.` },
        { color: C.red, title: 'Small series suffer most', body: `CITY-BIKE @ DC-SOUTH ONLINE, the smallest CITY-BIKE leaf, scores <b>${pct(f.southOnline)}</b> when forecast on its own versus <b>${pct(f.southRetail)}</b> for the RETAIL leaf at the same DC.` },
        { color: C.violet, title: 'Careful comparing', body: 'Each level\'s error is measured at that level. A forecast made at total still has to be split to leaves, and its leaf-level error is what supply feels.' },
      ])) +
    section('Planning level vs reporting level', '',
      table(['', 'Planning (stat) level', 'Reporting levels'], [
        ['Purpose', 'Generate and adjust the statistical forecast', 'Show the business its numbers in its own cuts'],
        ['Chosen for', 'Signal quality, data volume, planner workload', 'The questions people ask (family, region, channel, account)'],
        ['In this tool', `${f.statLevel} (11 series)`, 'Total, family, item, leaf'],
        ['Numbers arrive by', 'Forecasting', 'Aggregation (sum up) and disaggregation (split by mix %)'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Forecast at the lowest level — it is the most detailed.', 'Detail is not accuracy: leaves are the noisiest series. Forecast where there is signal, then split.'],
        ['Forecast at the top — it is the most accurate.', 'A top-level number is easy to forecast and useless for a DC decision until it is split, and the split adds its own error.'],
        ['Reporting levels need their own forecasts.', 'They should be sums of the planning-level forecast, so every team sees one consistent number.'],
      ]))
  );
}
