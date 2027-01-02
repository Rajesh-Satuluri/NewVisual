// dp/dsi.js — Demand–Supply Integration (Demand–Supply Integration).
// Canvas: the engine's consensus forecast for the BIKES family over the
// 12-month horizon against a flat capacity forecast with the same annual
// volume. Month by month the two drift apart (the summer peak), and four
// balancing levers close the gap: shape demand into quiet months, add
// overtime in peak months, build ahead into stock, and allocate what is still
// short to key accounts first. The balancing arithmetic is a small,
// deterministic simulation in this file (balance, cheapest — exported and
// tested in sim/dp/modules-g8.test.mjs); the demand curve is the engine's.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawStack, drawWaterfall, drawBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

// Cost of one unit of each lever (illustrative, in "margin points"). The
// whole point of "it depends": change the profile and the cheapest mix moves.
export const PROFILES = {
  storable: { label: 'Storable product (cheap to hold)', hold: 1.5, overtime: 12, shape: 6, lost: 40 },
  costly: { label: 'Bulky / costly to hold', hold: 12, overtime: 12, shape: 6, lost: 40 },
  scarce: { label: 'Labour is scarce (overtime dear)', hold: 3, overtime: 35, shape: 6, lost: 40 },
};
export const KEY_SHARE = 0.4;
const big = v => Math.round(v).toLocaleString('en-US');   // share of demand that comes from key accounts

/** The BIKES family consensus forecast for the horizon (engine) and a flat capacity forecast. */
export function dsiInputs(run = getRun(), factor = 1) {
  const demand = run.levels.family.find(f => f.key === 'BIKES').consensus.slice();
  const mean = demand.reduce((a, b) => a + b, 0) / demand.length;
  return { demand, capacity: demand.map(() => mean * factor), labels: run.labels.slice(run.history, run.history + run.horizon) };
}

/** Units of demand above capacity, month by month, summed. */
export const gapOf = (demand, cap) => demand.reduce((a, d, t) => a + Math.max(0, d - cap[t]), 0);

/**
 * Balance demand and capacity with four levers, applied in this order:
 *   shape     0..1  share of each month's excess moved into months with slack (price, promotion)
 *   overtime  0..1  extra capacity as a share of base capacity, used only where needed
 *   buildAhead k    months a unit may be built before it is needed (stock carried meanwhile)
 *   allocate  bool  what is still short is taken from other customers before key accounts
 */
export function balance(demand0, cap, { shape = 0, overtime = 0, buildAhead = 0, allocate = false, keyShare = KEY_SHARE } = {}) {
  const n = demand0.length;
  // 1 · shape demand into the slack months, in proportion to their slack
  const excess = demand0.map((d, t) => Math.max(0, d - cap[t]));
  const slack = demand0.map((d, t) => Math.max(0, cap[t] - d));
  const S = slack.reduce((a, b) => a + b, 0), E = excess.reduce((a, b) => a + b, 0);
  const moved = Math.min(shape * E, S);
  const k = E ? moved / E : 0;
  const demand = demand0.map((d, t) => d - k * excess[t] + (S ? moved * slack[t] / S : 0));
  // 2 · overtime where demand still exceeds base capacity
  const ot = demand.map((d, t) => Math.min(overtime * cap[t], Math.max(0, d - cap[t])));
  const regular = demand.map((d, t) => Math.min(d, cap[t]));   // this month's demand built this month
  const left = cap.map((c, t) => c - regular[t]);              // unused base capacity
  const deficit = demand.map((d, t) => d - regular[t] - ot[t]);
  // 3 · build ahead: each deficit takes the latest slack within k months before it
  const ahead = Array(n).fill(0), fromStock = Array(n).fill(0), stock = Array(n).fill(0);
  let unitMonths = 0;
  for (let t = 0; t < n; t++) {
    for (let j = t - 1; j >= Math.max(0, t - buildAhead) && deficit[t] > 1e-9; j--) {
      const take = Math.min(left[j], deficit[t]);
      if (take <= 0) continue;
      left[j] -= take; deficit[t] -= take; ahead[j] += take; fromStock[t] += take; unitMonths += take * (t - j);
      for (let m = j; m < t; m++) stock[m] += take;
    }
  }
  const short = deficit.map(v => Math.max(0, v));
  const served = demand.map((d, t) => d - short[t]);
  // 4 · allocation: who absorbs the shortage
  const keyDem = demand.map(d => d * keyShare);
  const keyServed = served.map((s, t) => (allocate ? Math.min(keyDem[t], s) : s * keyShare));
  const sum = a => a.reduce((x, y) => x + y, 0);
  const D = sum(demand), K = sum(keyDem);
  return {
    demand, regular, overtime: ot, ahead, fromStock, stock, short, served,
    gap: gapOf(demand0, cap), moved, shapeShare: E ? moved / E : 0, otUnits: sum(ot), aheadUnits: sum(ahead), unitMonths, shortUnits: sum(short),
    fill: sum(served) / D, keyService: sum(keyServed) / K, otherService: (sum(served) - sum(keyServed)) / (D - K),
  };
}

/** Cost of a balanced plan under a cost profile. */
export function costOf(r, p) {
  // Shaping gets dearer the more you move: deeper discounts to shift more buyers.
  return { hold: r.unitMonths * p.hold, overtime: r.otUnits * p.overtime, shape: r.moved * p.shape * (1 + 3 * r.shapeShare), lost: r.shortUnits * p.lost,
    get total() { return this.hold + this.overtime + this.shape + this.lost; } };
}

/** Grid-search the cheapest lever mix for a profile (allocation does not change cost). */
export function cheapest(demand, cap, p) {
  let best = null;
  for (const shape of [0, 0.25, 0.5, 0.75, 1]) for (const overtime of [0, 0.1, 0.2, 0.3]) for (const buildAhead of [0, 1, 2, 3, 4, 5, 6]) {
    const r = balance(demand, cap, { shape, overtime, buildAhead });
    const c = costOf(r, p).total;
    if (!best || c < best.cost - 1e-9) best = { shape, overtime, buildAhead, cost: c, short: r.shortUnits };
  }
  return best;
}

export function FACTS(run = getRun()) {
  const { demand, capacity, labels } = dsiInputs(run, 1);
  const none = balance(demand, capacity, {});
  const peak = demand.indexOf(Math.max(...demand));
  const annualD = demand.reduce((a, b) => a + b, 0), annualC = capacity.reduce((a, b) => a + b, 0);
  const shortMonths = demand.filter((d, t) => d > capacity[t]).length;
  const ba3 = balance(demand, capacity, { buildAhead: 3 });
  const alloc = balance(demand, capacity, { allocate: true });
  const best = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, cheapest(demand, capacity, p)]));
  return {
    annualD, annualC, gap: none.gap, shortMonths, peakLabel: labels[peak], peakDemand: demand[peak], capacity: capacity[0],
    peakOver: demand[peak] / capacity[0] - 1,
    ba3Short: ba3.shortUnits, ba3UnitMonths: ba3.unitMonths,
    allocKey: alloc.keyService, allocOther: alloc.otherService, noAllocKey: none.keyService, fillNone: none.fill,
    best,
  };
}

export const IQ = [
  { q: 'What is demand–supply integration, and how is it different from S&OP as it is often practised?',
    a: `<p><strong>The course defines demand–supply integration (DSI) as balancing demand and supply market information and business intelligence through integrated management processes, to manage demand and supply strategically and create better customer value. It shares S&OP's goal; the course's point is that S&OP often ends up tactical, short-horizon and supply-led, and fails without sales, marketing and finance taking part.</strong></p>
<table>
<tr><th></th><th>S&OP as often practised (from the course)</th><th>DSI</th></tr>
<tr><td>Nature</td><td>Tactical: balancing demand and supply in the short term</td><td>Strategic and tactical</td></tr>
<tr><td>Horizon</td><td>Often limited to the current fiscal quarter</td><td>Longer, so capacity and demand-generation decisions can be made</td></tr>
<tr><td>Owner</td><td>Often started and run by the supply chain</td><td>Cross-functional, including finance and senior leadership</td></tr>
<tr><td>Failure mode</td><td>Inventory piles up and sales and marketing are blamed for the forecast</td><td>Both sides decide together</td></tr>
</table>
<ul>
<li><strong>The course's framing:</strong> DSI is an alternative label and a new opportunity to achieve what S&OP intended. Many companies use the terms interchangeably; what matters is whether both sides and finance actually decide together.</li>
<li><strong>The ideal state:</strong> an unconstrained demand forecast and a capacity forecast (including inventory) are integrated into one demand plan and operational plan.</li>
</ul>
<p><strong>Key takeaway:</strong> same objective as S&OP, but demand-driven, longer-horizon and genuinely cross-functional.</p>`,
    tip: 'Do not say "S&OP is bad". Say "same objective, but DSI is demand-driven, longer-horizon and genuinely cross-functional".' },
  { q: 'Annual demand equals annual capacity, yet you expect stock-outs in summer. What are your options?',
    a: `<p><strong>The totals match but the months do not: seasonal demand against flat capacity leaves a peak gap. The course's answer is "it depends", because both forecasts rest on assumptions that can be changed. The levers are shaping demand, increasing capacity and building inventory, plus allocation for what is still short.</strong></p>
<ul>
<li><strong>Shape (dampen) demand:</strong> the course lists price point, advertising and promotional support, sales incentives, the number of salespeople and distribution as drivers that can be adjusted.</li>
<li><strong>Increase capacity:</strong> extra shifts, additional sources of raw materials or parts, faster throughput, exporting output.</li>
<li><strong>Build inventory:</strong> let stock accumulate in months of excess production and draw it down in months of excess demand.</li>
<li><strong>Allocate:</strong> decide which customers are protected when supply is still short (general practice).</li>
</ul>
<p><strong>Example (this module, BIKES family):</strong> the year's consensus and capacity both total <strong>10,180</strong> units, yet <strong>7</strong> months exceed capacity; the July peak needs <strong>1,029</strong> against <strong>848</strong> (+21%). The cheapest mix depends on the costs (illustrative):</p>
<table>
<tr><th>Cost profile</th><th>Cheapest mix</th></tr>
<tr><td>Cheap to hold</td><td>No shaping, overtime +10%, build 6 months ahead</td></tr>
<tr><td>Costly to hold</td><td>Shape 25%, overtime +20%, no build-ahead</td></tr>
<tr><td>Labour scarce (overtime dear)</td><td>Shape 50%, no overtime, build 6 months ahead</td></tr>
</table>
<p>Allocation alone closes no gap, but protects key accounts: their service rises from <strong>92.5%</strong> to <strong>100%</strong> while other customers drop to <strong>87.5%</strong>.</p>
<p><strong>Key takeaway:</strong> name the lever families, then say the right mix depends on holding cost, the overtime premium, demand elasticity and the margin on a lost sale.</p>`,
    tip: 'Name all four lever families and say "it depends on the relative costs", then name the costs.' },
  { q: 'Which reviews make up a DSI cycle and what does each produce?',
    a: `<p><strong>The course names five essential components: portfolio and product review, demand review, supply review, reconciliation review and the executive DSI review. Together they produce one agreed plan that ties demand, supply and finance together.</strong></p>
<ol>
<li><strong>Portfolio and product review:</strong> feeds product portfolio changes (new product development, SKU proliferation, phase-outs) into the demand analysis.</li>
<li><strong>Demand review:</strong> produces an unconstrained, consensus forecast of future demand.</li>
<li><strong>Supply review:</strong> arrives at a capacity forecast: what can be made, bought and moved, including inventory.</li>
<li><strong>Reconciliation review:</strong> closes the gaps between the two with costed options, including the financial view. The course describes the shift from a design that plans the supply chain to one that plans the business.</li>
<li><strong>Executive DSI review:</strong> senior leaders with P&amp;L responsibility decide the trade-offs the teams could not.</li>
</ol>
<p><strong>Why the order matters:</strong> the demand review's forecast is unconstrained; constraining happens in reconciliation, visibly, so lost demand is never hidden inside the forecast.</p>
<p><strong>Key takeaway:</strong> five reviews, one plan; unconstrained demand in, visible trade-offs out.</p>`,
    tip: 'Stress that the demand review produces an unconstrained forecast; constraining happens in reconciliation, visibly.' },
  { q: 'What is the S&OP / DSI "sweet spot", and how do you find it?',
    a: `<p><strong>The balance point between goals that pull against each other: high customer service, low inventory and low operating cost. Each has a natural champion, and optimising one alone pushes cost onto the others. You find it by putting all three on one table, costing the options, and letting an executive with P&amp;L ownership choose. The course presents the sweet spot as a diagram; the detail below is general practice.</strong></p>
<table>
<tr><th>Goal</th><th>Natural champion</th><th>Pushed alone, it costs</th></tr>
<tr><td>Customer service</td><td>Sales</td><td>Inventory and expediting</td></tr>
<tr><td>Low inventory</td><td>Finance</td><td>Service and flexibility</td></tr>
<tr><td>Low operating cost</td><td>Operations</td><td>Long runs of the wrong items, lost sales</td></tr>
</table>
<ul>
<li><strong>Cost the options:</strong> holding, overtime or expediting, shaping spend, margin lost on missed sales.</li>
<li><strong>Segment it:</strong> high service for key accounts and A-items, leaner on the tail.</li>
<li><strong>It moves:</strong> when holding, labour or lost-sale costs change, the balance point changes, so re-evaluate it each cycle.</li>
</ul>
<p><strong>Example (this module):</strong> the same BIKES gap costs <strong>7,666</strong> to close when stock is cheap to hold, <strong>8,841</strong> when it is costly to hold, and <strong>13,359</strong> (still 116 short) when labour is scarce: three different sweet spots for one demand curve.</p>
<p><strong>Key takeaway:</strong> name the three goals and their owners, segment the trade-off, and say it moves with the relative costs.</p>`,
    tip: 'Name the three corners and their owners, then say "segment it" and "it moves with the relative costs".' },
  { q: 'What principles make DSI work in practice?',
    a: `<p><strong>The course gives three guiding principles: demand-driven, collaborative and disciplined. It adds that DSI must listen to customers, be supported by evaluation and reward schemes, and have senior management taking part.</strong></p>
<ul>
<li><strong>Demand-driven:</strong> start from what customers want, not from what the plant can make. The course contrasts "how best to satisfy each customer" with "make what we can sell".</li>
<li><strong>Collaborative:</strong> sales, marketing, supply, finance and key partners share the same, reliable information.</li>
<li><strong>Disciplined:</strong> the right people present, agendas set ahead, a fixed calendar.</li>
<li><strong>Evaluation and reward schemes:</strong> if sales is paid on volume alone and operations on cost alone, meetings become negotiations instead of decisions.</li>
<li><strong>Senior management:</strong> the course's success factors include an executive in charge who believes in the benefits, and top management taking responsibility for each process step.</li>
<li><strong>Scope:</strong> DSI is recognised as a process for managing the whole business, not just supply.</li>
</ul>
<p><strong>Key takeaway:</strong> demand-driven, collaborative, disciplined, and backed by incentives and senior leadership; misaligned rewards break DSI faster than bad tools.</p>`,
    tip: 'Incentives are the answer interviewers listen for: misaligned rewards break DSI faster than bad tools.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Demand–Supply Integration',
    title: 'Demand–Supply Integration',
    subtitle: 'Demand–supply integration balances what the market will buy with what the supply chain can deliver, inside one management process. In the ideal state the demand forecast and the capacity forecast meet; in reality they drift apart, and the business has to choose — deliberately and with costs on the table — how to close the gap.',
    tabs: [
      { id: 'live', label: '⚖️ Close the gap' },
      { id: 'ideal', label: '🧭 Ideal state & levers', content: idealTab() },
      { id: 'proc', label: '🏛️ Principles, reviews & S&OP', content: procTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'dsi',
    height: 470,
    caption: 'Top: each bar is one month of the 12-month horizon. The white line is the engine\'s <b>consensus forecast for the BIKES family</b> (dashed grey: before any demand shaping); the amber line is a flat <b>capacity forecast</b> with the same annual volume. Bar colours say how each month\'s demand is met: teal = built that month, orange = overtime, violet = drawn from stock built earlier, red = still short; the pale violet cap is stock being built ahead for later months. Bottom left: the gap, and how much each lever closes. Bottom right: service to key accounts vs other customers.',
    controls: slider('dsi-shape', 'Shape demand', 0, 1, 0.25, 0) + slider('dsi-ot', 'Overtime (+% cap.)', 0, 0.3, 0.1, 0) + slider('dsi-ba', 'Build ahead (months)', 0, 6, 1, 0),
    controls2: slider('dsi-cap', 'Capacity vs avg demand', 0.8, 1.2, 0.05, 1) + select('dsi-prof', 'Cost profile', Object.entries(PROFILES).map(([value, p]) => ({ value, label: p.label })), 'storable') +
      button('dsi-alloc', '🎯 Allocation: off') + button('dsi-best', '💡 Cheapest mix') + button('dsi-reset', '↺ No levers'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The demand curve is real engine output: the consensus forecast for city, e- and kids' bikes, summed. The capacity forecast is flat at the average month, so over the year <em>supply equals demand</em> — and yet the summer months are short. That is the everyday DSI problem: the totals agree, the timing does not.</p>
    <p>Each lever closes part of the gap at a price. <b>Shaping</b> moves demand into quiet months (a discount or a promotion). <b>Overtime</b> adds capacity where needed (a premium per unit). <b>Building ahead</b> uses slack capacity earlier and carries the stock (holding cost per unit-month). <b>Allocation</b> closes nothing: it decides who absorbs what is still short. Switch the cost profile and press <b>Cheapest mix</b> — the answer changes. That is why the course's answer to "how should we balance?" is "it depends".</p>
    <p><b>Interview angle:</b> name the four lever families, and say you would cost them and choose the cheapest mix that protects the service promise to key customers.</p>`);

  const canvas = tab.querySelector('#dsi-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const $ = s => tab.querySelector(s);
  const st = { shape: 0, overtime: 0, buildAhead: 0, factor: 1, allocate: false, prof: 'storable' };
  let hover = null, geo = null;

  function draw() {
    const { demand, capacity, labels } = dsiInputs(run, st.factor);
    const r = balance(demand, capacity, st);
    const p = PROFILES[st.prof], cost = costOf(r, p);
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Built this month', color: C.teal, kind: 'box' }, { label: 'Overtime', color: C.orange, kind: 'box' },
      { label: 'From stock', color: C.violet, kind: 'box' }, { label: 'Short', color: C.red, kind: 'box' },
      { label: 'Building ahead', color: '#C4B5FD', kind: 'box' }, { label: 'Demand', color: DPV.text }, { label: 'Capacity', color: C.amber },
    ]);
    const box = { x: 56, y: 32, w: 744, h: 210 };
    geo = drawStack(ctx, box, {
      labels,
      layers: [
        { values: r.regular, color: C.teal }, { values: r.overtime, color: C.orange }, { values: r.fromStock, color: C.violet },
        { values: r.short, color: C.red }, { values: r.ahead, color: '#C4B5FD' },
      ],
      total: r.demand, yFmt: v => fmt(v),
    });
    // original demand (dashed) and capacity
    ctx.save();
    ctx.setLineDash([4, 3]); ctx.strokeStyle = DPV.muted; ctx.lineWidth = 1.4; ctx.beginPath();
    demand.forEach((v, i) => (i ? ctx.lineTo(geo.xOf(i), geo.yOf(v)) : ctx.moveTo(geo.xOf(i), geo.yOf(v)))); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.beginPath();
    capacity.forEach((v, i) => { const x0 = geo.xOf(i) - geo.slot / 2, x1 = geo.xOf(i) + geo.slot / 2; i ? ctx.lineTo(x0, geo.yOf(v)) : ctx.moveTo(x0, geo.yOf(v)); ctx.lineTo(x1, geo.yOf(v)); }); ctx.stroke();
    if (st.overtime > 0) {
      ctx.setLineDash([2, 3]); ctx.strokeStyle = C.orange; ctx.lineWidth = 1; ctx.beginPath();
      capacity.forEach((v, i) => { const y = geo.yOf(v * (1 + st.overtime)), x0 = geo.xOf(i) - geo.slot / 2, x1 = geo.xOf(i) + geo.slot / 2; i ? ctx.lineTo(x0, y) : ctx.moveTo(x0, y); ctx.lineTo(x1, y); }); ctx.stroke(); ctx.setLineDash([]);
    }
    if (hover != null) { ctx.strokeStyle = 'rgba(226,232,240,0.5)'; ctx.strokeRect(geo.xOf(hover) - geo.slot / 2 + 1, box.y, geo.slot - 2, box.h); }
    ctx.restore();

    // waterfall: gap → levers → still short
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Units of demand above capacity, and what each lever closes', 56, 280);
    const viaShape = r.gap - gapOf(r.demand, capacity);
    drawWaterfall(ctx, { x: 56, y: 304, w: 470, h: 130 }, {
      base: { label: 'Gap', value: r.gap },
      steps: [{ label: 'Shape demand', value: -viaShape }, { label: 'Overtime', value: -r.otUnits }, { label: 'Build ahead', value: -r.aheadUnits }],
      total: { label: 'Still short', value: r.shortUnits }, goodWhen: 'down', valueFmt: v => fmt(v),
    });
    ctx.fillStyle = DPV.muted; ctx.textAlign = 'left';
    ctx.fillText(`Fill rate · allocation ${st.allocate ? 'on: key accounts first' : 'off: pro rata'}`, 600, 280);
    drawBars(ctx, { x: 600, y: 304, w: 200, h: 130 }, {
      labels: ['Key accounts', 'Other customers'], values: [r.keyService, r.otherService], yMin: 0, yMax: 1,
      colorOf: (v, i) => (i === 0 ? C.green : C.blue), valueFmt: v => pct(v, 1), yFmt: v => pct(v, 0),
    });

    $('#dsi-shape-val').textContent = pct(st.shape, 0);
    $('#dsi-ot-val').textContent = '+' + pct(st.overtime, 0);
    $('#dsi-ba-val').textContent = st.buildAhead;
    $('#dsi-cap-val').textContent = pct(st.factor, 0);
    $('#dsi-alloc').textContent = `🎯 Allocation: ${st.allocate ? 'on' : 'off'}`;
    $('#dsi-status').textContent = hover == null
      ? `Gap ${fmt(r.gap)} units · still short ${fmt(r.shortUnits)} · fill rate ${pct(r.fill)} · hover a month for its numbers`
      : `${labels[hover]} · demand ${fmt(r.demand[hover])} (before shaping ${fmt(demand[hover])}) · capacity ${fmt(capacity[hover])} · overtime ${fmt(r.overtime[hover])} · from stock ${fmt(r.fromStock[hover])} · building ahead ${fmt(r.ahead[hover])} · short ${fmt(r.short[hover])} · stock at month end ${fmt(r.stock[hover])}`;
    $('#dsi-ledger').innerHTML = cards([
      { color: C.amber, title: 'The gap', body: `Annual demand <b>${big(demand.reduce((a, b) => a + b, 0))}</b> vs annual capacity <b>${big(capacity.reduce((a, b) => a + b, 0))}</b>, but <b>${fmt(r.gap)}</b> units fall in months where demand exceeds capacity.` },
      { color: C.red, title: 'Still short', body: `<b>${fmt(r.shortUnits)}</b> units after the levers · fill rate <b>${pct(r.fill)}</b>. Key accounts <b>${pct(r.keyService)}</b>, others <b>${pct(r.otherService)}</b>.` },
      { color: C.violet, title: 'Lever usage', body: `Shaped <b>${fmt(r.moved)}</b> units · overtime <b>${fmt(r.otUnits)}</b> · built ahead <b>${fmt(r.aheadUnits)}</b> (carried <b>${fmt(r.unitMonths)}</b> unit-months).` },
      { color: C.teal, title: `Cost · ${p.label}`, body: `Holding <b>${fmt(cost.hold)}</b> + overtime <b>${fmt(cost.overtime)}</b> + shaping <b>${fmt(cost.shape)}</b> + lost margin <b>${fmt(cost.lost)}</b> = <b>${fmt(cost.total)}</b> (per-unit: hold ${p.hold}/month, overtime ${p.overtime}, discount ${p.shape}, lost sale ${p.lost}).` },
    ]);
  }

  const bind = (id, key, cast = Number) => $(id).addEventListener('input', e => { st[key] = cast(e.target.value); draw(); });
  bind('#dsi-shape', 'shape'); bind('#dsi-ot', 'overtime'); bind('#dsi-ba', 'buildAhead'); bind('#dsi-cap', 'factor');
  $('#dsi-prof').addEventListener('change', e => { st.prof = e.target.value; draw(); });
  $('#dsi-alloc').addEventListener('click', () => { st.allocate = !st.allocate; draw(); });
  const setLevers = (s, o, b) => { Object.assign(st, { shape: s, overtime: o, buildAhead: b }); $('#dsi-shape').value = s; $('#dsi-ot').value = o; $('#dsi-ba').value = b; draw(); };
  $('#dsi-best').addEventListener('click', () => {
    const { demand, capacity } = dsiInputs(run, st.factor);
    const b = cheapest(demand, capacity, PROFILES[st.prof]);
    setLevers(b.shape, b.overtime, b.buildAhead);
  });
  $('#dsi-reset').addEventListener('click', () => setLevers(0, 0, 0));
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const i = Math.floor((p.x - 56) / geo.slot); hover = p.y < 250 && i >= 0 && i < 12 ? i : null; draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function idealTab() {
  const f = FACTS();
  const b = f.best;
  const mix = x => `shape ${pct(x.shape, 0)}, overtime +${pct(x.overtime, 0)}, build ahead ${x.buildAhead} mo`;
  return scroll(
    section('The ideal state', 'Two forecasts, one plan.',
      prose(`<p>On the <b>demand</b> side, sales, marketing and channel partners — guided by the strategic direction from senior leadership — produce an unconstrained <b>demand forecast</b>. On the <b>supply</b> side, operations, logistics, procurement and suppliers produce a <b>capacity forecast</b>: what can be made, bought and moved, including inventory. Integration reconciles the two into a <b>demand plan</b> and an <b>operational plan</b> (supply and inventory) that tie to the <b>financial plan</b> finance owns. When it works, everyone plans against the same numbers.</p>`)) +
    section('What DSI asks of the demand process', 'Integration only works if the demand side delivers more than a monthly number.',
      cards([
        { color: C.teal, title: 'Sense channel demand', body: 'Read what is happening downstream — point-of-sale, distributor sell-through and inventory, orders as they arrive — rather than waiting for the monthly history. See <a href="#dp-sensing-shaping">Sensing &amp; Shaping</a>.' },
        { color: C.violet, title: 'Shape demand actively', body: 'Treat price, promotion and incentives as levers to be optimised against supply, not as events that simply happen to the forecast — the "shape demand" lever on the canvas.' },
        { color: C.blue, title: 'Respond with analytics', body: 'Use advanced analytics to turn signals into decisions: which accounts to protect, where to move stock, which promotion to pull forward or delay.' },
      ]) +
      prose('<p><b>Demand latency</b> is the delay between a consumer buying and that purchase reaching the people who plan supply. With only monthly orders from distributors, latency can be weeks, and the order signal is already distorted by the distributor\'s own stocking decisions. Synchronised downstream signals cut it — provided they are organised <b>hierarchically</b> along the same dimensions the plan uses: <b>product</b> (item → family), <b>time</b> (day → week → month), <b>geography</b> (store → region → country), <b>network</b> (store → DC → plant) and <b>attributes</b> (colour, size, channel). Then a signal seen at one level can be aggregated or disaggregated to the level where each decision is made, and forecast accuracy and quality improve because the plan reacts to fresher, cleaner information.</p>')) +
    section('Deviations from the ideal', 'What happens when one function dominates.',
      table(['Pattern', 'What it looks like', 'Consequence'], [
        ['Supply-driven', 'Operations "runs the business": plan what the plant can make, then ask sales to sell it.', 'Stock of the wrong items, missed demand on the right ones; demand-side levers unused.'],
        ['Demand-driven without supply', 'Sales books whatever customers ask for; supply finds out late.', 'Expediting, overtime, broken promises; capacity decisions made too late.'],
        ['Finance-driven', 'The plan is forced to the budget number regardless of market signals.', 'A forecast that is a target; bias that nobody measures.'],
        ['Silos', 'Each function keeps its own forecast.', 'Several "truths"; meetings argue about numbers instead of decisions.'],
      ])) +
    section('Balancing demand and supply — "it depends"', 'Both forecasts rest on assumptions. Change an assumption and the balance moves.',
      table(['Lever family', 'Examples', 'Main cost'], [
        ['Shape demand', 'Price point, advertising, promotional support, sales incentives, number of salespeople, distribution', 'Discount and promotion spend; margin'],
        ['Increase capacity', 'Extra shifts, overtime, additional raw-material sources, faster throughput, subcontracting', 'Premium labour, supplier cost'],
        ['Build inventory', 'Build in slack months, draw down in the peak', 'Holding cost, obsolescence risk, cash'],
        ['Allocate', 'Protect key accounts or high-margin channels when supply is still short', 'Lost sales and goodwill elsewhere'],
      ])) +
    section('Worked example on the engine\'s numbers', 'Canvas defaults: capacity flat at the average month.',
      prose(`<p>The BIKES consensus totals <b>${big(f.annualD)}</b> units for the year and the capacity forecast totals the same <b>${big(f.annualC)}</b>. Still, <b>${f.shortMonths}</b> months exceed capacity; the peak, <b>${f.peakLabel}</b>, needs <b>${fmt(f.peakDemand)}</b> against <b>${fmt(f.capacity)}</b> (+${pct(f.peakOver, 0)}). The months over capacity add up to a gap of <b>${fmt(f.gap)}</b> units.</p>
      <p>Building up to 3 months ahead alone leaves <b>${fmt(f.ba3Short)}</b> short and carries <b>${fmt(f.ba3UnitMonths)}</b> unit-months of stock. Allocation alone closes nothing, but moves key-account service from <b>${pct(f.noAllocKey)}</b> to <b>${pct(f.allocKey)}</b> while other customers drop to <b>${pct(f.allocOther)}</b>.</p>`) +
      cards([
        { color: C.green, title: PROFILES.storable.label, body: `Cheapest mix: <b>${mix(b.storable)}</b> — cost ${fmt(b.storable.cost)}.` },
        { color: C.orange, title: PROFILES.costly.label, body: `Cheapest mix: <b>${mix(b.costly)}</b> — cost ${fmt(b.costly.cost)}.` },
        { color: C.red, title: PROFILES.scarce.label, body: `Cheapest mix: <b>${mix(b.scarce)}</b> — cost ${fmt(b.scarce.cost)}.` },
      ])) +
    section('Why integrate — the benefits', '',
      cards([
        { color: C.teal, title: 'Adapts to demand swings', body: 'Downstream signals reach supply sooner, so the response is planned rather than expedited.' },
        { color: C.blue, title: 'Better value creation', body: '"How best to serve each customer" replaces "make what we can, then sell it".' },
        { color: C.violet, title: 'Smarter resource allocation', body: 'Leaders weigh demand and supply together and put scarce capacity where it earns most.' },
        { color: C.amber, title: 'Team empowerment', body: 'Decisions are judged by their effect on the whole company, not one department.' },
        { color: C.green, title: 'Focus on profitability', body: 'The question becomes how to meet each customer\'s needs at a profit, which pushes the business to streamline processes and keep order scheduling flexible enough to follow the market.' },
        { color: C.pink, title: 'Improved collaboration', body: 'Planners work closely with every internal function and with suppliers and customers; the relationship moves beyond buying and selling to joint planning and shared knowledge and risk — which in practice needs technology that lets partners see the same data.' },
        { color: C.orange, title: 'Increased efficiency', body: 'Short-term decisions draw on detailed demand and profitability data, so operations can flex where it protects margin most — for example serving the most profitable key customers first when capacity is tight.' },
      ]))
  );
}

function procTab() {
  return scroll(
    section('Guiding principles', 'Three words the course keeps returning to.',
      cards([
        { color: C.teal, title: 'Demand-driven', body: 'Listen to customers first; the plan starts from what the market wants, then asks what supply can do.' },
        { color: C.blue, title: 'Collaborative', body: 'Sales, marketing, supply, finance and key partners bring reliable information and share one set of numbers.' },
        { color: C.violet, title: 'Disciplined', body: 'A fixed calendar, agendas set ahead, the right people in the room, senior management present, and evaluation and reward schemes that support the process.' },
      ])) +
    section('The sweet spot', 'Three goals that pull against each other — and the place where the business sits between them.',
      table(['Goal', 'Who naturally pushes it', 'Pushed alone, it means'], [
        ['Maximise customer service', 'Sales and customer service', 'Stock of everything, everywhere, and capacity held for any order — high fill rate, high cost'],
        ['Minimise inventory', 'Finance (working capital, cash)', 'Lean stock and short runs — cash freed, but stock-outs whenever demand surprises'],
        ['Minimise operating cost', 'Operations and procurement', 'Long, level production runs and full trucks — low unit cost, but stock builds up and responsiveness falls'],
      ]) +
      cards([
        { color: C.amber, title: 'Why no single function can find it', body: 'Each goal is measured and rewarded in a different department. Left alone, each optimises its own corner and pushes cost into the others: sales\' extra service becomes finance\'s inventory, finance\'s lean stock becomes operations\' overtime and expediting.' },
        { color: C.teal, title: 'How DSI finds it', body: 'The <b>demand-driven</b>, <b>collaborative</b> and <b>disciplined</b> process puts all three costs on one table and asks the executive owner to choose the trade-off explicitly — usually differentiated by segment (protect service on key accounts and A-items, run leaner on the long tail).' },
        { color: C.violet, title: 'The canvas is the search in miniature', body: 'On the <b>Close the gap</b> tab the cost ledger adds holding (inventory), overtime (operating cost), shaping spend and lost margin (service). Press <b>Cheapest mix</b> under each cost profile: the sweet spot moves when the relative costs move, which is the whole point.' },
      ])) +
    section('The five components of a DSI cycle', 'One month, five reviews.',
      table(['Review', 'Owner', 'Output'], [
        ['1 · Portfolio & product review', 'Product management', 'Launches, phase-outs and SKU changes that alter future demand'],
        ['2 · Demand review', 'Chaired by a business executive with P&amp;L responsibility; demand planning prepares the numbers with sales &amp; marketing', 'Unconstrained consensus demand forecast — a business commitment, not just a planning output'],
        ['3 · Supply review', 'Operations, procurement, logistics', 'Capacity forecast, including inventory'],
        ['4 · Reconciliation review', 'Planning + finance', 'Gaps, costed options, the financial view'],
        ['5 · Executive DSI review', 'Leaders with P&amp;L responsibility', 'Decisions on trade-offs; one agreed plan'],
      ])) +
    section('DSI vs S&OP', 'Same aim on paper; the difference is in how it is run.',
      table(['', 'S&OP as often practised', 'DSI'], [
        ['Nature', 'Tactical; balances demand and supply in the short term', 'Strategic and tactical; demand and supply managed together'],
        ['Horizon', 'Often the current fiscal quarter', 'Long enough for capacity and demand-generation decisions'],
        ['Who drives it', 'Usually started and run by the supply chain', 'Business-wide, led by senior management'],
        ['Levers used', 'Mostly supply: flex the chain up or down', 'Demand levers and supply levers'],
        ['When it fails', 'Inventory piles up → "sales gave a bad forecast"', 'Shared accountability for one plan'],
        ['Participation', 'Marketing, finance, procurement often missing', 'All functions present by design'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['If annual demand equals annual capacity, we are balanced.', 'Timing matters: a seasonal curve against flat capacity leaves a peak gap (the canvas default).'],
        ['Balancing is supply\'s job.', 'Demand-side levers — price, promotion, distribution — are often cheaper than capacity.'],
        ['Allocation solves a shortage.', 'It decides who is short; the gap is unchanged.'],
        ['The demand review should send a constrained forecast.', 'Send it unconstrained; constrain visibly in reconciliation, so lost demand is known and costed.'],
        ['DSI is a new name for S&OP.', 'The label matters less than participation, horizon and the use of demand levers.'],
      ])) +
    section('In o9 and in this tool', '',
      prose('<p>The demand review produces the consensus forecast (see <a href="#dp-consensus">Weighted Consensus</a> and <a href="#dp-process">the DP process</a>); the supply side plans it against constraints. <a href="#dp-to-supply">From Forecast to Solver</a> sends the engine\'s forecast into the Supply solver of this tool; on the Supply side, <a href="#capacity">Capacity</a>, <a href="#demand-inputs">Demand with Attributes</a> (priorities for allocation) and the <a href="#what-if">What-If Lab</a> show the supply levers in action. The cost profiles here are illustrative, not o9 data.</p>'))
  );
}
