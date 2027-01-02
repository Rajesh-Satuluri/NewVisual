// dp/market-intel.js — Market Intelligence (Demand–Supply Integration).
// Canvas: the engine's lag-1 statistical forecast for one series over its
// FVA window (the last 12 months of history), and the forecast after each
// market or business signal you add, in the order you add them. Below, the
// WMAPE waterfall (stat → each signal → final, scored with sim/dp/consensus
// fva) and every signal's FVA on its own across the whole portfolio.
// The promotion-calendar and sales-outlook signals are the engine's own
// planner inputs (plannerInputs, rebuilt by dp/fva.js fvaInputs). The three
// external signals are SIMULATED: in a backtest the actuals are known, so a
// signal that "carries a share of the truth plus noise" can be generated —
// that is stated in the caption and the theory tab.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawWaterfall, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { fva } from '../../sim/dp/consensus.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { mulberry32, gauss } from '../../sim/dp/util.js';
import { fvaInputs } from './fva.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

const SERIES = [
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promo-driven' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'E-KIT@DC-SOUTH', label: 'E-KIT @ DC-SOUTH — new product' },
];

// Each signal adjusts the CURRENT forecast f for month i. `kind` is the
// course's distinction: market intelligence = external data, business
// intelligence = internal data.
export const SIGNALS = [
  { id: 'customer', label: '🤝 Customer forecast', short: 'Customer', kind: 'external', color: C.green,
    what: 'A key account (35% of the volume) shares its own order plan, accurate to about ±4%.',
    share: 0.35, noise: 0.04,
    apply(f, x, i, rng) { return f * (1 - this.share) + this.share * x.actual[i] * (1 + this.noise * gauss(rng)); } },
  { id: 'pos', label: '🛒 Retail sell-through', short: 'Sell-through', kind: 'external', color: C.blue,
    what: 'Point-of-sale data from retail partners: it moves the forecast half-way toward true demand, with ±6% noise.',
    weight: 0.5, noise: 0.06,
    apply(f, x, i, rng) { return f * (1 + this.weight * (x.actual[i] / f - 1) + this.noise * gauss(rng)); } },
  { id: 'social', label: '📱 Social-media buzz', short: 'Social', kind: 'external', color: C.pink,
    what: 'A mentions-and-sentiment index: weakly related to demand (20% of the gap) and noisy (±10%).',
    weight: 0.2, noise: 0.10,
    apply(f, x, i, rng) { return f * (1 + this.weight * (x.actual[i] / f - 1) + this.noise * gauss(rng)); } },
  { id: 'promo', label: '📣 Promotion calendar', short: 'Promo', kind: 'internal', color: C.orange,
    what: 'Marketing\'s input from the engine: a lift in promotion months, otherwise close to the statistical forecast.',
    apply(f, x, i) { return f * (x.marketing[i] / x.stat[i]); } },
  { id: 'sales', label: '💼 Sales-team outlook', short: 'Sales', kind: 'internal', color: C.amber,
    what: 'The sales input from the engine: optimistic by about 12% on average, with noise.',
    apply(f, x, i) { return f * (x.sales[i] / x.stat[i]); } },
];
const byId = Object.fromEntries(SIGNALS.map(s => [s.id, s]));
const SEED = { customer: 401, pos: 503, social: 607 };

/** Apply signals in order; returns every intermediate forecast. Deterministic per series index. */
export function applySignals(x, order, idx = 0) {
  const steps = [{ name: 'stat', forecast: x.stat.slice() }];
  let cur = x.stat.slice();
  for (const id of order) {
    const s = byId[id], rng = mulberry32((SEED[id] || 1) + 97 * idx);
    cur = cur.map((f, i) => Math.max(0, f > 0 ? s.apply(f, x, i, rng) : f));
    steps.push({ name: id, forecast: cur });
  }
  return { steps, scored: fva(x.actual, steps) };
}

/** Each signal alone on top of stat, for every series: FVA and the volume-weighted portfolio FVA. */
export function portfolio(run = getRun()) {
  const G = run.groups.filter(g => g.fva);
  const rows = G.map(g => {
    const x = fvaInputs(g, run), idx = run.groups.indexOf(g);
    return { key: g.key, volume: x.volume, fva: Object.fromEntries(SIGNALS.map(s => [s.id, applySignals(x, [s.id], idx).scored[1].fvaVsPrevious])) };
  });
  const W = rows.reduce((a, r) => a + r.volume, 0);
  const total = Object.fromEntries(SIGNALS.map(s => [s.id, rows.reduce((a, r) => a + r.fva[s.id] * r.volume, 0) / W]));
  const helped = Object.fromEntries(SIGNALS.map(s => [s.id, rows.filter(r => r.fva[s.id] > 0).length]));
  return { rows, total, helped, n: rows.length };
}

const inputsFor = (key, run = getRun()) => { const g = run.groups.find(x => x.key === key); return { x: fvaInputs(g, run), idx: run.groups.indexOf(g), g }; };

export function FACTS(run = getRun()) {
  const p = portfolio(run);
  const kids = inputsFor('KIDS-BIKE@DC-NORTH', run);
  const kidsPromo = applySignals(kids.x, ['promo'], kids.idx).scored;
  const kidsAll = applySignals(kids.x, ['customer', 'pos'], kids.idx).scored;
  return {
    n: p.n, total: p.total, helped: p.helped,
    kidsWinner: kids.g.winner.name, kidsStat: kidsPromo[0].wmape, kidsPromo: kidsPromo[1].wmape,
    kidsCustomerPos: kidsAll[2].wmape, window: kids.g.fvaWindow,
    promoMonthsInWindow: kids.x.targets.filter(t => kids.g.drivers.promo[kids.g.offset + t]).map(t => run.labels[kids.g.offset + t]),
  };
}

export const IQ = [
  { q: 'What is market intelligence, and how does it differ from business intelligence?',
    a: `<p><strong>The course defines market intelligence as collecting and integrating data about a company's market trends, competitors and consumers (existing, lost and targeted), analysed to make accurate, confident decisions about market potential, penetration strategy and growth. Market intelligence is external data; business intelligence is internal data.</strong></p>
<table>
<tr><th></th><th>Business intelligence</th><th>Market intelligence</th></tr>
<tr><td>Data</td><td>Internal: orders, shipments, prices, promotions, financials</td><td>External: customers, competitors, channel sell-through, regulation</td></tr>
<tr><td>Looks at</td><td>What happened</td><td>What is about to change</td></tr>
<tr><td>In the forecast</td><td>The statistical forecast is built on it</td><td>Corrects the forecast for what history cannot know</td></tr>
</table>
<p><strong>Example signals:</strong> a customer changing its plant schedule, a competitor leaving the market, a regulation coming into force.</p>
<p><strong>Key takeaway:</strong> business intelligence looks inward at what happened; market intelligence looks outward at what is about to change.</p>`,
    tip: 'One line: "BI looks inward at what happened; MI looks outward at what is about to change."' },
  { q: 'How do you know whether a market-intelligence input is worth keeping?',
    a: `<p><strong>Measure it with forecast value added, as the course prescribes: compare the forecast accuracy after applying the intelligence with the statistical forecast's accuracy. If accuracy improves, it adds value; if it does not, remove it. Do it per signal and per segment, and watch for double counting.</strong></p>
<ul>
<li><strong>Same basis:</strong> same actuals, same metric, same lag, before and after the input.</li>
<li><strong>Per signal, per segment:</strong> an overall number can hide a signal that helps a lot on a few items and hurts everywhere else.</li>
<li><strong>Double counting:</strong> a promotion lift added on top of a model that already knows the promotion calendar makes the forecast worse.</li>
</ul>
<p><strong>Example (this module: each signal alone on top of the lag-1 statistical forecast, 11 series, Jan–Dec Y3):</strong></p>
<table>
<tr><th>Signal</th><th>Portfolio FVA</th><th>Series where it helps</th></tr>
<tr><td>Customer forecast (simulated)</td><td>+2.8 pts</td><td>11 of 11</td></tr>
<tr><td>Retail sell-through (POS)</td><td>+1.1 pts</td><td>8 of 11</td></tr>
<tr><td>Social-media buzz</td><td>−2.0 pts</td><td>4 of 11</td></tr>
<tr><td>Promotion calendar (marketing lift)</td><td>−1.8 pts</td><td>3 of 11</td></tr>
<tr><td>Sales-team outlook</td><td>−5.5 pts</td><td>1 of 11</td></tr>
</table>
<p>On KIDS-BIKE @ DC-NORTH, whose causal model already uses the promotion calendar, marketing's lift takes WMAPE from <strong>7.8%</strong> to <strong>12.2%</strong>; the customer forecast plus sell-through, which carry genuinely new information, bring it to <strong>5.6%</strong>.</p>
<p><strong>Key takeaway:</strong> keep what has positive FVA, per signal and per segment; check for double counting.</p>`,
    tip: 'Mention "per signal, per segment" and "double counting": the two traps.' },
  { q: 'A key customer offers to share its own forecast. How would you use it?',
    a: `<p><strong>Treat it as a signal, not the answer. Agree what is shared and when, map it to your items and locations, compare it with your statistical forecast, and measure its accuracy and bias before relying on it. Blend it in where it has shown value, typically the near term and events the customer knows about and you do not.</strong></p>
<ol>
<li><strong>Agree the content and cadence:</strong> what, when and at what level.</li>
<li><strong>Map and compare:</strong> to your items and locations, against your statistical forecast for that customer.</li>
<li><strong>Measure:</strong> accuracy, bias and forecast value added over time. Customer forecasts are often optimistic or lumpy.</li>
<li><strong>Blend where it helps:</strong> near term, and around events the customer knows (plant shutdowns, launches, promotions).</li>
<li><strong>Feed back:</strong> share the accuracy you measure, so both sides' forecasts improve.</li>
</ol>
<p><strong>Example (this module):</strong> the simulated customer forecast is the strongest outside signal in the portfolio: <strong>+2.8</strong> points of FVA, helping on all <strong>11</strong> series. That is an illustration; a real customer's forecast has to earn its weight the same way.</p>
<p><strong>A related course point:</strong> in sell-in versus sell-out, a customer's own forecast can run well above consumer demand when it is building stock; see Collaboration &amp; Exceptions.</p>
<p><strong>Key takeaway:</strong> measure its bias and FVA before trusting it.</p>`,
    tip: 'Say you would measure its bias and FVA before trusting it: that is the senior answer.' },
  { q: 'When is market intelligence most valuable?',
    a: `<p><strong>When history is a poor guide. The course lists the scenarios: changes in regulatory and environmental laws, changes in customer plant operations, new or discontinued products, and unplanned customer plant outages. For a stable, mature item the statistical forecast is usually hard to beat, and extra touches mostly add noise.</strong></p>
<ul>
<li><strong>Regulatory or environmental change:</strong> demand shifts that no history contains.</li>
<li><strong>Customer plant changes or outages:</strong> the customer knows first.</li>
<li><strong>New or discontinued products:</strong> no history, or history that will stop.</li>
</ul>
<p><strong>Questions the course suggests asking before applying it:</strong></p>
<ul>
<li>Are we receiving all the information we need from customers to manage their demand?</li>
<li>Is our forecast accuracy as good as we would like?</li>
<li>Do we know which SKUs to prioritise?</li>
<li>Can we consistently deliver to customers at the right time?</li>
</ul>
<p><strong>Key takeaway:</strong> use market intelligence where history is a poor guide; leave the statistical forecast alone on stable, mature items.</p>`,
    tip: 'Contrast "history is a poor guide" (use MI) with "stable mature item" (leave the stat alone).' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Demand–Supply Integration',
    title: 'Market Intelligence',
    subtitle: 'A consumer-centric supply chain plans from outside-in signals — customer forecasts, sell-through, market events — not only from its own shipment history. Every signal is a bet that it knows something the statistical forecast does not; forecast value added tells you which bets pay.',
    tabs: [
      { id: 'live', label: '🛰️ Add signals, read FVA' },
      { id: 'what', label: '🌐 Consumer-centric & MI vs BI', content: whatTab() },
      { id: 'how', label: '🧪 Applying & measuring MI', content: howTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'mi',
    height: 480,
    caption: 'Top: the last 12 months of history for one series (white = actual demand), the engine\'s <b>lag-1 statistical forecast</b> (dashed violet) and the forecast after the signals you added (teal). Orange rings mark promotion months. Bottom left: forecast error (WMAPE) — the statistical forecast, what each signal did, in the order you added them (green = error down = positive FVA), and the final error. Bottom right: each signal <b>on its own</b> on top of the statistical forecast, volume-weighted across all series. The promotion and sales signals are the engine\'s planner inputs; the three external signals are <b>simulated</b> from the known actuals with the information share and noise listed in tab 2.',
    controls: select('mi-series', 'Series', SERIES, SERIES[0].value) + button('mi-reset', '↺ Stat only') + button('mi-all', 'Add all'),
    controls2: SIGNALS.map(s => button(`mi-${s.id}`, s.label)).join(''),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each button adds one signal on top of the current forecast. The waterfall scores every step against the same actuals, so a green bar is a signal that made the forecast better and a red bar one that made it worse. Try the default series, <b>KIDS-BIKE</b>: the <b>promotion calendar</b> makes it worse, because the engine's best-fit model there is a causal model that already has the promotion as a driver — the lift is counted twice. The <b>customer forecast</b> helps on every series and <b>sell-through</b> on most, because they carry information the history cannot (the counts are in the ledger). <b>Social buzz</b> helps on some series and hurts on others: weak signal, lots of noise.</p>
    <p><b>Interview angle:</b> "How do you decide which market inputs to keep?" — measure each one's FVA, by segment, and watch for double counting with drivers the model already uses.</p>`);

  const canvas = tab.querySelector('#mi-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const $ = s => tab.querySelector(s);
  const port = portfolio(run);
  let key = SERIES[0].value, order = [], hover = null, geo = null;

  function draw() {
    const { x, idx, g } = inputsFor(key, run);
    const { steps, scored } = applySignals(x, order, idx);
    const final = steps.at(-1).forecast;
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual', color: DPV.actual }, { label: 'Statistical (lag 1)', color: DPV.fitted, dash: [4, 3] },
      { label: order.length ? 'With signals' : 'With signals (none yet)', color: DPV.forecast }, { label: 'Promotion month', color: DPV.promo, kind: 'dot' },
    ]);
    const markers = x.targets.map((t, i) => (g.drivers.promo[g.offset + t] ? { t: i, v: x.actual[i], color: DPV.promo } : null)).filter(Boolean);
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 196 }, {
      labels: x.labels,
      series: [
        { values: x.actual, color: DPV.actual, width: 1.8, dots: true },
        { values: x.stat, color: DPV.fitted, dash: [4, 3], width: 1.6 },
        ...(order.length ? [{ values: final, color: DPV.forecast, width: 2.4 }] : []),
      ],
      markers, cursor: hover, yMin: 0,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`WMAPE of each step on ${key} (lower is better)`, 56, 270);
    drawWaterfall(ctx, { x: 56, y: 282, w: 430, h: 158 }, {
      base: { label: 'Statistical', value: scored[0].wmape },
      steps: scored.slice(1).map(s => ({ label: byId[s.name].short, value: -s.fvaVsPrevious })),
      total: { label: 'Final', value: scored.at(-1).wmape }, goodWhen: 'down', valueFmt: v => pct(v, 1), yFmt: v => pct(v, 0),
    });
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left';
    ctx.fillText(`Each signal alone · FVA across ${port.n} series (pts of WMAPE)`, 520, 270);
    drawBars(ctx, { x: 540, y: 282, w: 260, h: 158 }, {
      labels: SIGNALS.map(s => s.short), values: SIGNALS.map(s => port.total[s.id] * 100),
      colorOf: v => (v >= 0 ? DPV.good : DPV.bad), valueFmt: v => (v >= 0 ? '+' : '') + v.toFixed(1), yFmt: v => v.toFixed(0),
      highlight: order.length ? SIGNALS.findIndex(s => s.id === order.at(-1)) : null,
    });

    SIGNALS.forEach(s => { $(`#mi-${s.id}`).classList.toggle('active', order.includes(s.id)); $(`#mi-${s.id}`).style.outline = order.includes(s.id) ? `2px solid ${s.color}` : ''; });
    const last = scored.at(-1), base = scored[0];
    $('#mi-status').textContent = hover == null
      ? `Signals applied: ${order.length ? order.map(id => byId[id].label.replace(/^\S+\s/, '')).join(' → ') : 'none'} · window ${g.fvaWindow.from} – ${g.fvaWindow.to} · hover the chart`
      : `${x.labels[hover]} · actual ${fmt(x.actual[hover])} · stat ${fmt(x.stat[hover], 1)} · with signals ${fmt(final[hover], 1)}`;
    $('#mi-ledger').innerHTML = cards([
      { color: C.violet, title: 'Statistical forecast', body: `WMAPE <b>${pct(base.wmape)}</b>, bias <b>${base.bias >= 0 ? '+' : ''}${pct(base.bias)}</b> (best-fit model: ${g.winner.label || g.winner.name}).` },
      { color: C.teal, title: 'After the signals', body: `WMAPE <b>${pct(last.wmape)}</b>, bias <b>${last.bias >= 0 ? '+' : ''}${pct(last.bias)}</b> · total FVA <b>${base.wmape - last.wmape >= 0 ? '+' : ''}${fmt((base.wmape - last.wmape) * 100, 1)} pts</b>.` },
      ...scored.slice(1).map(s => ({ color: s.fvaVsPrevious > 0 ? C.green : C.red, title: `${byId[s.name].label} · ${byId[s.name].kind === 'external' ? 'market intelligence' : 'business intelligence'}`,
        body: `${byId[s.name].what} FVA here <b>${s.fvaVsPrevious >= 0 ? '+' : ''}${fmt(s.fvaVsPrevious * 100, 1)} pts</b> → ${s.addsValue ? 'keep it' : 'it does not earn its place on this series'}. Alone it helps on ${port.helped[s.name]} of ${port.n} series.` })),
    ]);
  }

  $('#mi-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#mi-reset').addEventListener('click', () => { order = []; draw(); });
  $('#mi-all').addEventListener('click', () => { order = SIGNALS.map(s => s.id); draw(); });
  SIGNALS.forEach(s => $(`#mi-${s.id}`).addEventListener('click', () => { order = order.includes(s.id) ? order.filter(o => o !== s.id) : [...order, s.id]; draw(); }));
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 232 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function whatTab() {
  return scroll(
    section('Consumer-centric vs traditional supply chains', 'Where the plan starts.',
      table(['', 'Traditional (inside-out)', 'Consumer-centric (outside-in)'], [
        ['Starting point', 'Own shipment and order history', 'Real-time demand signals and consumer knowledge'],
        ['Mind-set', '"Make what we can, then sell it"', '"How best to serve each customer"'],
        ['Signals used', 'Orders, shipments, internal promotions', 'Sell-through, customer forecasts, market and competitor events, social signals'],
        ['Service aim', 'Ship to plan', 'Orders delivered on time, in full, without compromising quality'],
        ['Partners', 'Buy–sell transactions', 'Shared plans and data with customers and suppliers'],
      ]) +
      prose('<p>A consumer-centric chain embeds demand signals and consumer knowledge in every planning process, from the forecast to transport. The practical consequence for a demand planner: more inputs arrive from outside, and each one has to be judged on whether it improves the forecast.</p>')) +
    section('Customer-generated forecasts', 'When the customer tells you what it will order.',
      cards([
        { color: C.green, title: 'Ask five questions', body: '<b>What</b> will be bought, <b>when</b>, <b>where</b> (which site or channel), <b>why</b> (the event or driver behind it) and <b>how</b> (order pattern, lot sizes). A number without the "why" is hard to trust or reuse.' },
        { color: C.blue, title: 'Three laws behind demand', body: '1 · Price and quantity demanded move in opposite directions. 2 · The customer\'s <b>budget</b> caps what it can buy. 3 · <b>Diminishing marginal utility</b>: each extra unit is worth less to the buyer than the last.' },
        { color: C.amber, title: 'Treat it as a signal', body: 'Customer forecasts can be optimistic or lumpy. Measure their accuracy and bias like any other input, and blend them where they add value.' },
      ])) +
    section('Market intelligence vs business intelligence', '',
      table(['', 'Market intelligence', 'Business intelligence'], [
        ['Data', 'External: market trends, competitors, consumers (existing, lost, targeted), channel sell-through, regulation', 'Internal: orders, shipments, prices, promotions, financials'],
        ['Question', 'What is about to change outside?', 'What happened inside?'],
        ['Typical use', 'Market potential, penetration, growth; correcting the forecast for events history cannot know', 'Reporting, baselines, the statistical forecast'],
        ['Signals on the canvas', 'Customer forecast, retail sell-through, social buzz', 'Promotion calendar, sales-team outlook'],
      ])) +
    section('The signals on the canvas', 'Three are simulated: their information content is set here, not measured.',
      table(['Signal', 'Kind', 'How it is generated'], SIGNALS.map(s => [s.label, s.kind === 'external' ? 'Market (external)' : 'Business (internal)', s.what])) +
      prose('<p>For the simulated signals we know the actual demand of the backtest window, so we can build a signal that carries a stated share of the truth plus seeded noise. That makes the teaching point testable: a strong, low-noise signal adds value almost everywhere; a weak, noisy one adds value only where the statistical forecast was poor. Real signals have to earn that judgment from measured FVA.</p>'))
  );
}

function howTab() {
  const f = FACTS();
  const fv = id => `${f.total[id] >= 0 ? '+' : ''}${fmt(f.total[id] * 100, 1)} pts`;
  return scroll(
    section('Questions to ask before applying market intelligence', '',
      cards([
        { color: C.teal, title: 'Information', body: 'Are we getting the information we need from customers to manage their demand well?' },
        { color: C.blue, title: 'Accuracy', body: 'Is forecast accuracy where we want it — and where is it worst?' },
        { color: C.violet, title: 'Priority', body: 'Do we know which SKUs and customers to prioritise?' },
        { color: C.amber, title: 'Service', body: 'Are we consistently delivering on time, in full?' },
      ])) +
    section('Scenarios where it pays', 'History is a poor guide in each of these.',
      table(['Scenario', 'Example signal', 'What the forecast misses without it'], [
        ['Regulatory or environmental change', 'A new safety standard from next spring', 'A demand step (or a drop for non-compliant items)'],
        ['Change in a customer\'s plant operations', 'A customer adds a shift or moves a line', 'A level change for that customer'],
        ['New or discontinued products', 'Launch dates, cannibalised items', 'Demand with no history; demand that stops'],
        ['Unplanned customer outage', 'A customer\'s plant is down for three weeks', 'A temporary dip, then catch-up'],
      ])) +
    section('A market-intelligence process', 'Collect → judge → apply → measure → keep or drop.',
      table(['Step', 'What happens'], [
        ['1 · Collect', 'From customers, sales, partners, market data, social listening; record the source and the reason.'],
        ['2 · Judge', 'Is it new information? Does the statistical model already include it (a driver, a promotion)?'],
        ['3 · Apply', 'Adjust the forecast with a note, at the right level and for the right months.'],
        ['4 · Measure', 'FVA: final accuracy compared with the statistical forecast\'s accuracy, same actuals, same lag.'],
        ['5 · Keep or drop', 'If accuracy improves, the input adds value; if not, stop applying it (or narrow it to where it helps).'],
      ])) +
    section('Results on the engine\'s portfolio', `Each signal alone on top of the lag-1 statistical forecast, ${f.n} series, ${f.window.from} – ${f.window.to}, volume-weighted.`,
      table(['Signal', 'Portfolio FVA', 'Series where it helps'], SIGNALS.map(s => [s.label, fv(s.id), `${f.helped[s.id]} of ${f.n}`])) +
      prose(`<p><b>Double counting.</b> On KIDS-BIKE @ DC-NORTH the best-fit model is <b>${f.kidsWinner}</b>, which already uses the promotion calendar (promotions in the window: ${f.promoMonthsInWindow.join(', ')}). Adding marketing's promotion lift on top takes WMAPE from <b>${pct(f.kidsStat)}</b> to <b>${pct(f.kidsPromo)}</b>. The customer forecast plus sell-through, which carry genuinely new information, bring it to <b>${pct(f.kidsCustomerPos)}</b>. <a href="#dp-fva">Forecast Value Added</a> covers FVA for the whole process; this page is about outside-in signals.</p>`)) +
    section('Social media as a signal', '',
      prose('<p>Social listening — mentions, sentiment, search interest — can flag a product going viral or a quality complaint spreading before orders move. It is also noisy, easy to game and hard to map to items and locations. Use it as an early-warning trigger for a planner to look, and let measured FVA decide whether it ever changes the number automatically.</p>')) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['More inputs always mean a better forecast.', 'Each touch can add noise or bias; only measured FVA tells.'],
        ['A promotion should always be added to the forecast.', 'Not if the model already has the promotion as a driver — that double-counts.'],
        ['Customer forecasts are the truth.', 'They are a signal with their own bias; measure them.'],
        ['Market intelligence is the same as business intelligence.', 'MI is external; BI is internal. You need both.'],
      ])) +
    section('In o9', '',
      prose('<p>The o9 Demand Planning guide lists collaborative demand planning and demand sensing as capabilities; their internals are not covered in the course material, so they are taught here at map level. See <a href="#dp-sensing-shaping">Demand Sensing &amp; Shaping</a> and <a href="#dp-collab-exceptions">Collaboration &amp; Exceptions</a>. On the Supply side, a forecast that changes with new intelligence becomes new demand records — see <a href="#demand-inputs">Demand with Attributes</a>.</p>'))
  );
}
