// dp/what-is-dp.js — What Is Demand Planning (DP Foundations).
// Canvas: one year of real monthly demand from the illustrative dataset and the
// forecast that was actually available a month ahead (lag-1 forecasts made by
// the engine's winning model with only the history before each month). You
// bias that forecast up or down and watch the error ripple into the production
// plan, the stock on hand and the sales that are missed. The ripple itself is
// a small deterministic make-to-stock simulation exported as `ripple()`.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawStack, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { versions, atLag } from '../../sim/dp/consensus.js';
import { wmape, bias as biasOf } from '../../sim/dp/accuracy.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-SOUTH', label: 'E-BIKE @ DC-SOUTH — trending' },
  { value: 'KIDS-BIKE@DC-SOUTH', label: 'KIDS-BIKE @ DC-SOUTH — promo-driven' },
];
export const WINDOW = 12;   // the last 12 history months (Jan Y3 … Dec Y3)

const cache = new Map();
/**
 * Lag-1 forecasts for the last `cycles` months of a group: for each target
 * month t the forecast the engine's winning model made in the cycle before,
 * using only the cleansed history up to t − 1 (no look-ahead). Months the
 * model could not yet forecast (a new product) are null. Returns
 * { from, actual[], forecast[], model } aligned to absolute months from..N−1.
 */
export function lag1(key, run = getRun(), cycles = WINDOW) {
  const id = `${key}|${cycles}`;
  if (cache.has(id) && run === getRun()) return cache.get(id);
  const g = run.groups.find(x => x.key === key);
  const N = run.history, from = N - cycles;
  const name = g.winner ? g.winner.name : 'naive';
  const y = g.cleansed.slice(g.offset);
  const c = Math.min(cycles, y.length - 2);
  const vers = c >= 1 ? versions(y, name, (g.fixedFor && g.fixedFor[name]) || {}, { cycles: c, h: 1 }) : [];
  const forecast = [], actual = [];
  for (let t = from; t < N; t++) {
    const local = t - g.offset;
    forecast.push(local >= 1 ? atLag(vers, local, 1) : null);
    actual.push(g.history[t]);
  }
  const out = { from, actual, forecast, model: name };
  if (run === getRun()) cache.set(id, out);
  return out;
}

/**
 * The ripple — a make-to-stock month loop. Each month the plant produces the
 * (biased) forecast plus whatever restores the safety stock:
 *   P_t = max(0, F_t·(1 + bias) + SS − I_{t−1})
 *   available = I_{t−1} + P_t;  sales = min(A_t, available);  lost = A_t − sales
 *   I_t = available − sales;     overtime = max(0, P_t − capacity)
 * Capacity is sized at `capFactor` × mean actual demand. Opening stock = SS.
 * Null forecasts fall back to the last actual (a naïve stand-in).
 */
export function ripple(actual, forecast, { bias = 0, ssPct = 0.2, capFactor = 1.15 } = {}) {
  const meanA = actual.reduce((s, v) => s + v, 0) / actual.length;
  const ss = ssPct * meanA, cap = capFactor * meanA;
  let inv = ss;
  const rows = actual.map((a, i) => {
    const base = forecast[i] ?? (i ? actual[i - 1] : a);
    const f = Math.max(0, base * (1 + bias));
    const p = Math.max(0, f + ss - inv);
    const avail = inv + p, sales = Math.min(a, avail), lost = a - sales;
    inv = avail - sales;
    return { actual: a, forecast: f, production: p, sales, lost, stock: inv, overtime: Math.max(0, p - cap) };
  });
  const tot = k => rows.reduce((s, r) => s + r[k], 0);
  return {
    rows, ss, cap,
    demand: tot('actual'), sold: tot('sales'), lost: tot('lost'), produced: tot('production'), overtime: tot('overtime'),
    fillRate: tot('sales') / tot('actual'),
    avgStock: tot('stock') / rows.length,
    stockoutMonths: rows.filter(r => r.lost > 0.5).length,
  };
}

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const h = lag1('HELMET@DC-NORTH', run);
  const c = lag1('CITY-BIKE@DC-NORTH', run);
  const r = b => ripple(h.actual, h.forecast, { bias: b, ssPct: 0.2 });
  const rc = b => ripple(c.actual, c.forecast, { bias: b, ssPct: 0.2 });
  return {
    helmetModel: h.model,
    helmetLag1Wmape: wmape(h.actual, h.forecast),
    helmetLag1Bias: biasOf(h.actual, h.forecast),
    helmet0: r(0), helmetUp: r(0.2), helmetDown: r(-0.2),
    city0: rc(0), cityDown: rc(-0.2), cityUp: rc(0.2),
  };
}

export const IQ = [
  { q: 'Define demand planning, and explain how it differs from just producing a forecast.',
    a: `<p><strong>Demand planning is the supply chain process that predicts demand and turns that prediction into one agreed plan the business delivers against. A forecast is only one input to it: forecasting is a subset of demand planning.</strong></p>
<ul>
<li><strong>Demand forecasting:</strong> a data-driven prediction of what customers will buy in a coming week, month or year. It answers "what will happen?"</li>
<li><strong>Demand planning:</strong> takes that prediction and prepares the business to deliver the product when, where and how customers want it, at the lowest cost. It adds cleansed history, judgment from sales and marketing, a consensus step and a formal release.</li>
<li><strong>Who uses the result:</strong> inventory, production, purchasing, distribution and the financial plan all act on the released number, so an error in it spreads to every one of them.</li>
</ul>
<p><strong>How it works (the cycle the course describes):</strong> prepare structures and history → statistical forecast → judgmental forecasting → consensus → dependent demand where it matters → release. Accuracy and bias are then measured, and the next cycle starts.</p>
<table>
<tr><th></th><th>Forecast</th><th>Demand plan</th></tr>
<tr><td>Question</td><td>What will customers buy?</td><td>What number do we supply against?</td></tr>
<tr><td>Made by</td><td>A model, from history and drivers</td><td>A process: model + people + consensus</td></tr>
<tr><td>Output</td><td>An estimate with an error range</td><td>A released, approved plan</td></tr>
</table>
<p><strong>Key takeaway:</strong> forecast → plan → act. The forecast predicts; the plan is the commitment the rest of the company works from.</p>`,
    tip: 'Say "one agreed number that every downstream plan consumes", and that forecasting is a subset of demand planning.' },
  { q: 'What happens downstream when the forecast is biased high? And biased low?',
    a: `<p><strong>Production and purchasing follow the forecast, so a high bias is paid for in inventory and a low bias is paid for in lost service. Safety stock can absorb random error, but not a bias that keeps pushing the same way.</strong></p>
<ul>
<li><strong>Biased high:</strong> more is made and bought than sells. Stock builds up, cash is tied up, the risk of obsolete stock rises, and capacity (sometimes overtime) is spent making goods nobody ordered.</li>
<li><strong>Biased low:</strong> too little is made. The shelf runs empty, sales are lost or back-ordered, and expediting costs rise.</li>
<li><strong>Random error vs bias:</strong> random error goes up and down, and safety stock covers it. A bias goes one way every period: it either inflates stock permanently or keeps drawing the buffer down until it is gone. That is why bias is tracked separately from accuracy.</li>
</ul>
<p><strong>Example (this module's canvas, HELMET @ DC-NORTH, 12 months):</strong> the plant makes the month-ahead forecast plus whatever restores a safety stock of 20% of average demand.</p>
<table>
<tr><th>Forecast</th><th>Average stock</th><th>Lost sales</th><th>Months with a stock-out</th></tr>
<tr><td>As forecast</td><td>26.9</td><td>0</td><td>0</td></tr>
<tr><td>+20% bias</td><td>53.5</td><td>0</td><td>0</td></tr>
<tr><td>−20% bias</td><td>4.3</td><td>47.2 (fill rate 97.0%)</td><td>6</td></tr>
</table>
<p>A 20% high bias roughly doubles the average stock and sells nothing extra; a 20% low bias empties the shelf in half the months.</p>
<p><strong>Key takeaway:</strong> high bias costs inventory and cash, low bias costs service and revenue, and neither is fixed by safety stock: the bias has to be removed at its source.</p>`,
    tip: 'Distinguish random error (buffered by safety stock) from bias (must be removed at source).' },
  { q: 'If the business already has a good ERP, why invest in demand planning?',
    a: `<p><strong>An ERP executes against a demand number; it does not decide what that number should be. Demand planning is the process that produces the number: a statistical baseline, market intelligence added in a structured way, one agreed consensus, and measurement of whether each input helped.</strong></p>
<ul>
<li><strong>What the ERP does:</strong> records orders, stock and transactions, and runs MRP from the demand it is given.</li>
<li><strong>What is missing without demand planning:</strong> the demand it is given tends to be last year's sales or an unreviewed sales target, with no cleansing of distorted history (such as stock-outs) and no check on bias.</li>
<li><strong>What demand planning adds:</strong> a statistical forecast on cleansed history; judgmental inputs from sales, marketing and product management for what history cannot know (promotions, launches); a consensus that the functions sign up to; and accuracy feedback so each input can be judged.</li>
</ul>
<p><strong>Why does this matter?</strong> Every plan the ERP runs inherits the demand number's error. The course lists the gains of managing demand well as a competitive advantage, better supply chain operations and revenue from acting ahead of demand rather than reacting to it.</p>
<p><strong>Key takeaway:</strong> the ERP is the engine that acts; demand planning decides what it acts on.</p>`,
    tip: 'One line: ERP executes the number, demand planning decides the number.' },
  { q: 'Walk me through how you would start a demand planning implementation.',
    a: `<p><strong>The course gives five best practices, and they work as a sequence: analyse demand, build a quantitative baseline, make it collaborative, run a demand review, and measure performance.</strong></p>
<ol>
<li><strong>Start with a demand analysis:</strong> how demand behaves by item, channel and location; where history is distorted (stock-outs, data errors, one-off orders); which items are stable and which are erratic.</li>
<li><strong>Rely on a quantitative baseline:</strong> a statistical forecast on cleansed history, before anyone argues about overrides. It gives every later input something to be measured against.</li>
<li><strong>Strive for collaborative demand:</strong> sales, marketing, product management and key accounts add what the model cannot know (promotions, launches, customer news) as structured inputs.</li>
<li><strong>Hold a demand review:</strong> a recurring meeting that settles open questions and agrees one consensus number, which is then released.</li>
<li><strong>Measure performance:</strong> accuracy and bias of the statistical forecast and of each human input, so the process improves cycle by cycle.</li>
</ol>
<p><strong>Why this order?</strong> Without a baseline, judgment has nothing to improve on and nothing to be measured against; without measurement, no one learns which inputs help.</p>
<p><strong>Key takeaway:</strong> baseline before judgment, consensus before release, and measurement from the first cycle.</p>`,
    tip: 'Sequence matters: baseline before judgment, measurement from day one.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'What Is Demand Planning',
    subtitle: 'Demand planning predicts what customers will buy and turns that prediction into one agreed plan that inventory, production, purchasing and finance all act on. When the forecast is wrong, every one of those plans is wrong with it.',
    tabs: [
      { id: 'live', label: '🌊 Bias the forecast, watch the ripple' },
      { id: 'what', label: '🧭 Forecast → plan → act', content: whatTab() },
      { id: 'use', label: '🏭 Use cases & implementation', content: useTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'wdp',
    height: 470,
    caption: 'Twelve real months of demand (white) for the series you pick, and the forecast that existed <b>one month ahead</b> of each month (dashed violet — the engine\'s winning model refit every cycle on the history available then). Drag <b>bias</b> to push that forecast up or down (teal). The plant produces to the biased forecast plus whatever restores the safety stock (amber). The lower chart shows the stock left at month end (blue, above zero) and the sales missed because the shelf was empty (red, below zero). The boxes at the top are the 12-month totals of that chain.',
    controls: select('wdp-series', 'Series', SERIES, SERIES[0].value) + slider('wdp-bias', 'Bias', -40, 40, 5, 0) + slider('wdp-ss', 'Safety stock (% of avg demand)', 0, 60, 5, 20),
    controls2: button('wdp-zero', 'No bias') + button('wdp-up', 'Over-forecast +20%') + button('wdp-down', 'Under-forecast −20%'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Every month the same chain runs: <strong>forecast → production plan → stock → sales</strong>. The forecast is the only number in the chain that is a guess; everything after it is arithmetic. Push the forecast up and the plant builds stock nobody buys — the blue bars grow and so does overtime. Push it down and the plant under-builds; once the gap exceeds the safety stock, the red bars appear: customers who wanted a product and could not get one.</p>
    <p>Notice the asymmetry. Safety stock soaks up <em>random</em> misses; a <em>systematic</em> bias either inflates stock permanently or eats through the buffer month after month. <b>Interview angle:</b> "over-forecasting costs inventory and cash, under-forecasting costs service and revenue — which is why we track bias separately from accuracy."</p>`);

  const canvas = tab.querySelector('#wdp-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const labels = run.labels.slice(run.history - WINDOW, run.history);
  let key = SERIES[0].value, bias = 0, ssPct = 0.2, hover = null, geo = null;
  const $ = s => tab.querySelector(s);

  function flowBox(x, y, w, title, value, sub, color) {
    ctx.fillStyle = DPV.panel; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 50, 7) : ctx.rect(x, y, w, 50); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.fillText(title, x + w / 2, y + 11);
    ctx.fillStyle = color; ctx.font = 'bold 15px system-ui'; ctx.fillText(value, x + w / 2, y + 28);
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.fillText(sub, x + w / 2, y + 43);
  }
  function arrow(x1, x2, y) {
    ctx.strokeStyle = DPV.axis; ctx.fillStyle = DPV.axis; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2 - 6, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y); ctx.lineTo(x2 - 7, y - 4); ctx.lineTo(x2 - 7, y + 4); ctx.closePath(); ctx.fill();
  }

  function draw() {
    const d = lag1(key);
    const sim = ripple(d.actual, d.forecast, { bias, ssPct });
    const base = ripple(d.actual, d.forecast, { bias: 0, ssPct });
    clear(ctx);
    // Flow strip
    const bw = 170, gap = (744 - 4 * bw) / 3, y0 = 8;
    const xs = [0, 1, 2, 3].map(i => 56 + i * (bw + gap));
    flowBox(xs[0], y0, bw, 'Forecast (12 months)', fmt(sim.rows.reduce((s, r) => s + r.forecast, 0)), `demand was ${fmt(sim.demand)}`, C.teal);
    flowBox(xs[1], y0, bw, 'Production plan', fmt(sim.produced), `${fmt(sim.overtime)} units above capacity`, C.amber);
    flowBox(xs[2], y0, bw, 'Avg stock at month end', fmt(sim.avgStock), `safety stock target ${fmt(sim.ss)}`, C.blue);
    flowBox(xs[3], y0, bw, 'Missed sales', fmt(sim.lost), `fill rate ${pct(sim.fillRate)}`, sim.lost > 0.5 ? C.red : C.green);
    for (let i = 0; i < 3; i++) arrow(xs[i] + bw + 3, xs[i + 1] - 3, y0 + 25);

    drawLegend(ctx, 56, 78, [
      { label: 'Actual demand', color: DPV.actual }, { label: 'Lag-1 forecast (unbiased)', color: DPV.fitted, dash: [4, 3] },
      { label: `Forecast with bias ${bias >= 0 ? '+' : ''}${Math.round(bias * 100)}%`, color: DPV.forecast }, { label: 'Production', color: C.amber, dash: [2, 2] },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 94, w: 744, h: 150 }, {
      labels,
      series: [
        { values: d.actual, color: DPV.actual, width: 1.8, dots: true },
        { values: d.forecast, color: DPV.fitted, dash: [4, 3], width: 1.4 },
        { values: sim.rows.map(r => r.forecast), color: DPV.forecast, width: 2.2 },
        { values: sim.rows.map(r => r.production), color: C.amber, dash: [2, 2], width: 1.4 },
      ],
      yMin: 0, cursor: hover,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Month-end stock (above zero) and missed sales (below zero), units', 56, 284);
    drawStack(ctx, { x: 56, y: 294, w: 744, h: 150 }, {
      labels,
      layers: [
        { label: 'Stock', values: sim.rows.map(r => r.stock), color: C.blue },
        { label: 'Missed', values: sim.rows.map(r => -r.lost), color: C.red },
      ],
    });
    if (hover != null) {
      const x = 56 + (744 / WINDOW) * (hover + 0.5);
      ctx.strokeStyle = 'rgba(226,232,240,0.35)'; ctx.beginPath(); ctx.moveTo(x, 294); ctx.lineTo(x, 444); ctx.stroke();
    }

    $('#wdp-bias-val').textContent = `${bias >= 0 ? '+' : ''}${Math.round(bias * 100)}%`;
    $('#wdp-ss-val').textContent = `${Math.round(ssPct * 100)}%`;
    const r = hover != null ? sim.rows[hover] : null;
    $('#wdp-status').textContent = r
      ? `${labels[hover]} · demand ${fmt(r.actual)} · forecast ${fmt(r.forecast)} · produced ${fmt(r.production)} · stock ${fmt(r.stock)} · missed ${fmt(r.lost)}`
      : `Model behind the lag-1 forecast: ${groupOf(key).winner.label} · hover a month to read the chain`;
    const dStock = sim.avgStock - base.avgStock, dLost = sim.lost - base.lost;
    $('#wdp-ledger').innerHTML = cards([
      { color: C.violet, title: 'How good was the unbiased forecast?', body: `Lag-1 WMAPE <b>${pct(wmape(d.actual, d.forecast))}</b>, bias <b>${pct(biasOf(d.actual, d.forecast))}</b> over these 12 months — the error a real planner would have lived with.` },
      { color: C.blue, title: 'Inventory effect of your bias', body: `Average stock <b>${fmt(sim.avgStock)}</b> units, <b>${dStock >= 0 ? '+' : ''}${fmt(dStock)}</b> versus no bias. ${bias > 0 ? 'Cash tied up in product nobody asked for.' : bias < 0 ? 'Less stock — until the shelf runs empty.' : 'This is the baseline.'}` },
      { color: C.red, title: 'Service effect', body: `Fill rate <b>${pct(sim.fillRate)}</b>; <b>${fmt(sim.lost)}</b> units missed in <b>${sim.stockoutMonths}</b> month(s) (${dLost >= 0 ? '+' : ''}${fmt(dLost)} vs no bias).` },
      { color: C.amber, title: 'Capacity effect', body: `<b>${fmt(sim.overtime)}</b> units planned above a capacity of ${fmt(sim.cap)} a month (sized at 115% of average demand) — overtime or subcontracting.` },
    ]);
  }

  const setBias = b => { bias = Math.round(b * 100) / 100; $('#wdp-bias').value = Math.round(bias * 100); draw(); };
  $('#wdp-bias').addEventListener('input', e => setBias(+e.target.value / 100));
  $('#wdp-ss').addEventListener('input', e => { ssPct = +e.target.value / 100; draw(); });
  $('#wdp-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#wdp-zero').addEventListener('click', () => setBias(0));
  $('#wdp-up').addEventListener('click', () => setBias(0.2));
  $('#wdp-down').addEventListener('click', () => setBias(-0.2));
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    hover = p.y > 90 && p.y < 250 ? geo.tAt(p.x) : p.y > 290 && p.x > 56 && p.x < 800 ? Math.min(WINDOW - 1, Math.floor((p.x - 56) / (744 / WINDOW))) : null;
    draw();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function whatTab() {
  const f = FACTS();
  const h0 = f.helmet0, hu = f.helmetUp, hd = f.helmetDown;
  return scroll(
    section('Demand planning in one line', 'Predict demand, agree one plan, and let every downstream process act on it.',
      table(['Stage', 'Question it answers', 'Typical output', 'Who consumes it'], [
        ['Forecast', 'What will customers buy, where and when?', 'Statistical baseline by item × location × month', 'Demand planners'],
        ['Plan', 'What number do we commit to, after market intelligence?', 'Consensus demand plan, released once per cycle', 'Supply planning, finance, sales'],
        ['Act', 'What do we build, buy, move and stock?', 'Production, purchase and deployment plans; inventory targets', 'Plants, buyers, logistics'],
        ['Measure', 'Was the plan right, and which input helped?', 'Accuracy, bias, forecast value added by step', 'The next cycle'],
      ])) +
    section('Why a wrong forecast ripples', 'Every plan downstream copies the forecast — including its error.',
      cards([
        { color: C.blue, title: 'Inventory', body: 'Purchases and production follow the forecast. Over-forecast and stock builds; under-forecast and stock runs out. Inventory levels should follow the peaks and troughs of real demand.' },
        { color: C.amber, title: 'Capacity', body: 'Labour, machine hours and transport are booked to the plan. A high forecast books overtime for product nobody ordered; a low one leaves no room when orders arrive.' },
        { color: C.red, title: 'Service and revenue', body: 'Missed sales rarely come back — the customer buys elsewhere. A forecast that is too low caps revenue no matter how good the factory is.' },
        { color: C.violet, title: 'Finance', body: 'Revenue forecasts, budgets and cash plans are built on the demand plan. Better demand accuracy means a more reliable revenue forecast and higher profitability.' },
      ])) +
    section('Worked example — HELMET @ DC-NORTH, last 12 months', `The forecast is the engine's lag-1 forecast (${f.helmetModel}), WMAPE ${pct(f.helmetLag1Wmape)}, bias ${pct(f.helmetLag1Bias)}. Safety stock = 20% of average monthly demand. The canvas runs exactly these numbers.`,
      table(['Forecast bias', 'Units produced', 'Avg month-end stock', 'Missed sales', 'Fill rate'], [
        ['−20% (under)', fmt(hd.produced), fmt(hd.avgStock), fmt(hd.lost), pct(hd.fillRate)],
        ['0 (as forecast)', fmt(h0.produced), fmt(h0.avgStock), fmt(h0.lost), pct(h0.fillRate)],
        ['+20% (over)', fmt(hu.produced), fmt(hu.avgStock), fmt(hu.lost), pct(hu.fillRate)],
      ]) +
      prose(`<p>The month loop is <code>P<sub>t</sub> = max(0, F<sub>t</sub>(1 + b) + SS − I<sub>t−1</sub>)</code>, then <code>sales = min(A<sub>t</sub>, I<sub>t−1</sub> + P<sub>t</sub>)</code> and <code>I<sub>t</sub> = I<sub>t−1</sub> + P<sub>t</sub> − sales</code>. When there is no stock-out, month-end stock is simply <code>SS + F<sub>t</sub>(1 + b) − A<sub>t</sub></code>: every unit of over-forecast sits on the shelf, every unit of under-forecast comes out of the safety stock first and out of the customer's order after that.</p>
      <p>Over-forecasting by 20% lifts average stock from <b>${fmt(h0.avgStock)}</b> to <b>${fmt(hu.avgStock)}</b> units; under-forecasting by 20% costs <b>${fmt(hd.lost)}</b> missed units and drops the fill rate to <b>${pct(hd.fillRate)}</b>. On the seasonal CITY-BIKE @ DC-NORTH series the same −20% bias misses <b>${fmt(f.cityDown.lost)}</b> units, almost all of them in the summer peak.</p>`)) +
    section('The planner\'s job', '',
      cards([
        { color: C.teal, title: 'Build the baseline', body: 'Cleanse history (stock-outs, data errors, one-off events) and run the statistical forecast.' },
        { color: C.pink, title: 'Add intelligence', body: 'Promotions, launches, price changes, customer feedback — the things history cannot know.' },
        { color: C.green, title: 'Drive consensus', body: 'Bring sales, marketing, finance and supply to one number and release it.' },
        { color: C.slate, title: 'Measure and watch', body: 'Track accuracy and bias, manage exceptions, and keep an eye on external shocks — labour issues, natural disasters, weather and news events.' },
      ]))
  );
}

function useTab() {
  return scroll(
    section('Use cases across industries', 'The same process, different demand drivers. Neutral illustrations.',
      table(['Industry', 'What makes demand hard', 'What demand planning adds'], [
        ['Bikes and sporting goods (our dataset)', 'Strong spring–summer season; promotions on kids\' bikes; a fast-growing e-bike line', 'Seasonal baselines, promo-aware causal forecasts, capacity booked ahead of the peak'],
        ['Consumer goods', 'Thousands of SKUs, frequent promotions and trade deals, retailer stock movements', 'Baseline + promo lift split, collaboration with key accounts, sell-in vs sell-out views'],
        ['High tech and electronics', 'Short life cycles, launches that cannibalise the previous model', 'New-product forecasts from like items, phase-in / phase-out planning'],
        ['Industrial and spare parts', 'Intermittent, lumpy orders; long tails', 'Intermittent-demand methods, service-level-driven stocking rather than chasing accuracy'],
        ['Retail and omnichannel', 'Store, web and mobile channels competing for the same stock', 'Channel-level forecasts and a single view of demand across channels'],
      ])) +
    section('Three classic planning situations', 'The course groups typical use cases into these.',
      cards([
        { color: C.blue, title: 'Post-event analysis', body: 'After a season or a big event, compare plan with actuals: what drove the miss, which inputs helped, what to change next time.' },
        { color: C.violet, title: 'New product introduction', body: 'No history: forecast from similar items, launch plans and early sell-through, then hand over to the statistical forecast as data builds up (E-KIT in our dataset).' },
        { color: C.pink, title: 'Marketing and trade initiatives', body: 'Promotions, trade funds and brand campaigns change demand. They must enter the plan as explicit events so their lift can be planned and measured.' },
      ])) +
    section('Implementing demand planning — five practices', 'In order; each builds on the last.',
      table(['#', 'Practice', 'What it means in practice'], [
        ['1', 'Start with a demand analysis', 'Profile demand by item, location and channel; find data gaps and stock-out-distorted history.'],
        ['2', 'Rely on a quantitative baseline', 'A statistical forecast first, so judgment has something objective to adjust.'],
        ['3', 'Strive for a collaborative process', 'Sales, marketing and key accounts contribute in a structured way, not by e-mail.'],
        ['4', 'Hold a demand management review meeting', 'A recurring meeting that resolves open issues and agrees the consensus number.'],
        ['5', 'Measure performance', 'Accuracy and bias at item, location and customer level; forecast value added of each step.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Demand planning is the same as forecasting.', 'Forecasting is one step. Planning adds judgment, consensus, a released number and accountability.'],
        ['Over-forecasting is the safe side.', 'It moves the cost from lost sales to inventory, obsolescence and wasted capacity — the canvas shows it is never free.'],
        ['More safety stock fixes a bad forecast.', 'Safety stock buffers random error. A persistent bias needs fixing at its source.'],
        ['A perfect forecast is the goal.', 'The goal is a plan good enough that supply decisions are right — measured by service, inventory and cost, not by accuracy alone.'],
      ])) +
    section('In o9', '',
      prose('<p>In practice the released consensus forecast is what supply planning consumes. The o9 DP Product Guide names the hand-off steps — publishing forecasts (for example an opportunity forecast published to Collaborative Demand Planning) and a weekly and daily forecast transfer from DP to Allocation &amp; Replenishment (A&amp;R) — without detailing the supply-side integration. The capabilities behind each step — statistical and ML forecasting, consensus, sensing, exceptions — each have their own module in this path; the illustrative engine here is a teaching implementation, not o9\'s engine. Next: <a href="#dp-demand-types">Independent vs Dependent</a> and <a href="#dp-process">The Demand Planning Process</a>.</p>'))
  );
}
