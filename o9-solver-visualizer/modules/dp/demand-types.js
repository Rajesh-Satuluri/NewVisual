// dp/demand-types.js — Independent vs Dependent demand (DP Foundations).
// Canvas: a small bill of materials for the bike company. The four sold items
// carry independent demand and take the engine's statistical forecast; every
// component's requirement is calculated by exploding those forecasts through
// the BOM. Toggle a component to "forecast" and it gets its own best-fit
// statistical forecast of its (derived) history instead — then move the
// E-BIKE marketing uplift and watch the forecast component drift away from
// what the finished goods actually need. explode() and nodeForecast() are pure.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { profile } from '../../sim/dp/segmentation.js';
import { candidatesFor, bestFit } from '../../sim/dp/backtest.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

// Bill of materials: parent → [{ child, qty }]. The four sold items are the
// independent-demand nodes; SPARE-WHEEL is the same wheel sold as a service
// part, so WHEEL has a dependent part (2 per bike) and an independent part.
export const SOLD = ['CITY-BIKE', 'SPARE-WHEEL', 'E-BIKE', 'E-KIT'];
export const BOM = {
  'CITY-BIKE': [{ child: 'FRAME-C', qty: 1 }, { child: 'WHEEL', qty: 2 }],
  'SPARE-WHEEL': [{ child: 'WHEEL', qty: 1 }],
  'E-BIKE': [{ child: 'WHEEL', qty: 2 }, { child: 'FRAME-E', qty: 1 }, { child: 'MOTOR', qty: 1 }, { child: 'BATTERY', qty: 1 }],
  'E-KIT': [{ child: 'MOTOR', qty: 1 }, { child: 'BATTERY', qty: 1 }],
  WHEEL: [{ child: 'TYRE', qty: 1 }, { child: 'RIM', qty: 1 }],
};
export const COMPONENTS = ['FRAME-C', 'WHEEL', 'FRAME-E', 'MOTOR', 'BATTERY', 'TYRE', 'RIM'];
const ORDER = [...SOLD, 'FRAME-C', 'WHEEL', 'FRAME-E', 'MOTOR', 'BATTERY', 'TYRE', 'RIM'];   // parents before children

/**
 * Explode independent demand through the BOM. `top` = { item: number[] } for
 * the sold items; `override` = { node: number[] } replaces a node's computed
 * requirement (a component that is forecast instead of calculated) — its
 * children then explode from the override. Returns { node: number[] }.
 */
export function explode(top, bom = BOM, override = {}) {
  const len = Object.values(top)[0].length;
  const req = {};
  for (const n of ORDER) req[n] = SOLD.includes(n) ? top[n].slice() : Array(len).fill(0);
  for (const parent of ORDER) {
    if (override[parent]) req[parent] = override[parent].slice();
    for (const { child, qty } of bom[parent] || []) req[parent].forEach((v, t) => { req[child][t] += qty * v; });
  }
  return req;
}

/** Item-level cleansed history and statistical forecast (sum of the item's engine groups). */
export function itemSeries(item, run = getRun()) {
  const gs = run.groups.filter(g => g.key.startsWith(item + '@'));
  const add = k => gs[0][k].map((_, t) => gs.reduce((s, g) => s + g[k][t], 0));
  return { history: add('cleansed'), forecast: add('forecast') };
}

const fcCache = new Map();
/**
 * A node's own statistical forecast — what you would get if you forecast a
 * component from its (derived) history: the engine's segment rule picks the
 * candidates and best fit picks the model, exactly as for a sold item.
 */
export function nodeForecast(node, run = getRun()) {
  if (fcCache.has(node) && run === getRun()) return fcCache.get(node);
  const top = Object.fromEntries(SOLD.map(i => [i, itemSeries(i, run).history]));
  const y = explode(top)[node];
  const first = Math.max(0, y.findIndex(v => v > 0));
  const p = profile(y);
  const rule = candidatesFor(p);
  const bf = bestFit(y.slice(first), rule.candidates, { horizon: run.horizon, metric: rule.metric });
  const out = { history: y, forecast: bf.forecast, model: bf.winner ? bf.winner.label : '—', segment: p.demandClass };
  if (run === getRun()) fcCache.set(node, out);
  return out;
}

/** The plan for every node, given the uplift on E-BIKE and which components are forecast. */
export function planFor({ uplift = 0, forecastNodes = [] } = {}, run = getRun()) {
  const top = Object.fromEntries(SOLD.map(i => [i, itemSeries(i, run).forecast.map(v => (i === 'E-BIKE' ? v * (1 + uplift) : v))]));
  const truth = explode(top);
  const override = Object.fromEntries(forecastNodes.map(n => [n, nodeForecast(n, run).forecast]));
  const used = explode(top, BOM, override);
  const gaps = Object.fromEntries(COMPONENTS.map(n => [n, wmape(truth[n], used[n])]));
  return { top, truth, used, gaps };
}

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const base = planFor({}, run);
  const tot = a => a.reduce((s, v) => s + v, 0);
  const wheelFc = nodeForecast('WHEEL', run);
  const up = planFor({ uplift: 0.3, forecastNodes: ['WHEEL'] }, run);
  const still = planFor({ uplift: 0, forecastNodes: ['WHEEL'] }, run);
  return {
    wheel12: tot(base.truth.WHEEL),
    city12: tot(base.top['CITY-BIKE']), ebike12: tot(base.top['E-BIKE']), spare12: tot(base.top['SPARE-WHEEL']),
    motor12: tot(base.truth.MOTOR), ekit12: tot(base.top['E-KIT']),
    wheelModel: wheelFc.model,
    wheelGapNoUplift: still.gaps.WHEEL,
    wheelGapUplift30: up.gaps.WHEEL,
    tyreFollowsWheel: up.used.TYRE.every((v, t) => Math.abs(v - up.used.WHEEL[t]) < 1e-9),
  };
}

export const IQ = [
  { q: 'What is the difference between independent and dependent demand? Give an example of each.',
    a: `<p><strong>Independent demand comes from outside the company, for finished products, so it has to be forecast. Dependent demand is for the components that go into those products, so it is calculated from the finished-product plan through the bill of materials (BOM).</strong></p>
<ul>
<li><strong>Independent demand:</strong> customers ordering finished goods or service parts. Nothing inside the company determines it, so it is predicted.</li>
<li><strong>Dependent demand:</strong> components and sub-assemblies. Once you know how many bikes you will build, the number of wheels follows from the BOM. This calculation is what MRP (material requirements planning) does.</li>
<li><strong>The mixed case:</strong> the same part can carry both. A wheel fitted to a bike is dependent; a wheel sold on its own as a spare is independent.</li>
</ul>
<p><strong>Example (this module's bike BOM, next 12 months):</strong> four sold items are forecast, and the components are calculated from them.</p>
<ul>
<li><strong>WHEEL</strong> = 2 × CITY-BIKE + 2 × E-BIKE + 1 × SPARE-WHEEL = 2 × 4,459 + 2 × 3,046 + 61 = <strong>15,071</strong>. The 61 spare wheels are independent demand on the same part.</li>
<li><strong>MOTOR</strong> = E-BIKE + E-KIT = 3,046 + 1,644 = <strong>4,690</strong>.</li>
</ul>
<p>None of the component numbers needed a forecast model.</p>
<p><strong>Key takeaway:</strong> forecast what customers buy; calculate everything below it.</p>`,
    tip: 'Use the BOM word, and mention the mixed case (service parts): it shows you know the edge.' },
  { q: 'Why should you not run a statistical forecast on dependent components?',
    a: `<p><strong>Because the answer already exists: component demand = parent plan × quantity per. A separate forecast breaks the link to the parent plan, so when the finished-product plan changes, the component forecast does not follow.</strong></p>
<ul>
<li><strong>Consistency:</strong> a promotion or campaign lifts the bike plan, but a wheel forecast built on wheel history cannot know that. The component and product plans then disagree.</li>
<li><strong>Extra error:</strong> the component forecast adds its own error on top of the parent's, instead of inheriting only the parent's.</li>
<li><strong>Timing:</strong> calculated demand carries the build schedule and lead-time offsets; a forecast from component history does not.</li>
<li><strong>Effort:</strong> planners would maintain and review forecasts that add nothing.</li>
</ul>
<p><strong>Example (this module's canvas):</strong> WHEEL is forecast from its own derived history (the best fit is Holt–Winters).</p>
<ul>
<li><strong>With no change to the bike plan:</strong> the WHEEL forecast is already <strong>10.3%</strong> off the BOM requirement. It looks acceptable, because the history carries the bikes' pattern.</li>
<li><strong>After a 30% E-BIKE campaign:</strong> the gap grows to <strong>20.0%</strong>. The separate wheel forecast has no way to know the bike plan moved.</li>
</ul>
<p><strong>Key takeaway:</strong> dependent demand is calculated, not forecast; the reason is consistency with the parent plan, not only efficiency.</p>`,
    tip: 'Say "dependent demand is calculated, not forecast", and give the consistency reason, not just efficiency.' },
  { q: 'Where does demand planning end and supply planning (or MRP) begin?',
    a: `<p><strong>Demand planning owns independent demand: the forecast and released consensus plan for finished goods and service parts. Supply planning takes that released plan and calculates everything below it: netting, lead-time offsets, the BOM explosion to components, and capacity and material checks.</strong></p>
<ul>
<li><strong>Demand planning:</strong> forecast, judgment, consensus and the formal release of the plan at item × location × time.</li>
<li><strong>The hand-off:</strong> the release step makes the forecast available to other processes. That released plan is what supply planning consumes.</li>
<li><strong>Supply planning / MRP:</strong> nets demand against stock and open orders, offsets by lead time, explodes through the BOM to dependent demand, and checks capacity and material.</li>
</ul>
<p><strong>Where DP still touches dependent demand:</strong> the course names three cases.</p>
<ol>
<li><strong>A key component in short supply:</strong> if one component limits how many products can be built, the forecast has to be checked against the demand it creates for that component.</li>
<li><strong>Market demand limited through a key component:</strong> in industries such as computers or automotive, every finished product contains a specific key component, and overall market demand for it is constrained.</li>
<li><strong>Product bundles:</strong> a promotional bundle has its own product number and is forecast like a normal product, but it consists of other products and so affects their demand.</li>
</ol>
<p><strong>Key takeaway:</strong> the released consensus plan is the hand-off; DP looks below it only for constrained key components and bundles.</p>`,
    tip: 'Name the hand-off: the released consensus forecast is what supply planning consumes.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'Independent vs Dependent Demand',
    subtitle: 'Customers create independent demand — it must be forecast. Components inherit dependent demand from the products they go into — it is calculated through the bill of materials. Getting that line right is where demand planning hands over to the supply solver.',
    tabs: [
      { id: 'live', label: '🔗 Explode the BOM' },
      { id: 'theory', label: '📚 Independent vs dependent', content: theoryTab() },
      { id: 'handoff', label: '🤝 Where the solver takes over', content: handoffTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

// Layout of the BOM diagram (canvas pixels).
const NW = 132, NH = 34;
const POS = {
  'CITY-BIKE': [40, 46], 'SPARE-WHEEL': [40, 96], 'E-BIKE': [40, 146], 'E-KIT': [40, 196],
  'FRAME-C': [340, 40], WHEEL: [340, 82], 'FRAME-E': [340, 124], MOTOR: [340, 166], BATTERY: [340, 208],
  TYRE: [640, 62], RIM: [640, 104],
};

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const nodeOpts = ORDER.map(n => ({ value: n, label: n + (SOLD.includes(n) ? ' (sold item)' : ' (component)') }));
  tab.innerHTML = canvasBlock({
    id: 'dt',
    height: 480,
    caption: 'Top: a small bike-company BOM. Teal boxes are <b>forecast</b> — the four sold items always are, with the engine\'s statistical forecast; violet boxes are <b>calculated</b> by exploding their parents (the number on each edge is quantity per). Each box shows its next-12-month requirement. <b>Click a component</b> to switch it to its own statistical forecast and back. Bottom: the selected node — its derived history, the requirement the BOM says it needs (violet) and the plan actually in use (teal if forecast). Drag the E-BIKE uplift to change the finished-good plan.',
    controls: select('dt-node', 'Chart node', nodeOpts, 'WHEEL') + slider('dt-uplift', 'E-BIKE marketing uplift', -30, 50, 5, 0),
    controls2: button('dt-calc', 'Calculate every component') + button('dt-fc', 'Forecast every component') + button('dt-wheel', 'Forecast only WHEEL, uplift +30%'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>With every component <strong>calculated</strong>, the plan is consistent by construction: WHEEL = 2 × CITY-BIKE + 2 × E-BIKE + SPARE-WHEEL, TYRE and RIM = WHEEL, MOTOR and BATTERY = E-BIKE + E-KIT. Move the uplift and every box under E-BIKE moves with it.</p>
    <p>Switch a component to <strong>forecast</strong> and it is planned from its own past usage. With no uplift its statistical forecast may look close — history already contains the parents' pattern. Now lift the E-BIKE plan: the forecast component does not hear about it, and its children inherit the wrong number. <b>Interview angle:</b> "independent demand is forecast; dependent demand is calculated — forecasting a component disconnects it from the plan that drives it."</p>`);

  const canvas = tab.querySelector('#dt-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history;
  const labels = run.labels.slice(N - 12, N + run.horizon);
  let node = 'WHEEL', uplift = 0, forecastNodes = [], hover = null, geo = null;
  const $ = s => tab.querySelector(s);
  const sum = a => a.reduce((s, v) => s + v, 0);

  function drawEdge(p, c, qty, active) {
    const [x1, y1] = POS[p], [x2, y2] = POS[c];
    const ax = x1 + NW, ay = y1 + NH / 2, bx = x2, by = y2 + NH / 2;
    ctx.strokeStyle = active ? C.teal : DPV.axis; ctx.lineWidth = active ? 1.8 : 1.1;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by); ctx.stroke();
    const mx = (ax + bx) / 2 + (p === 'SPARE-WHEEL' ? 30 : 0), my = p === 'SPARE-WHEEL' ? ay + (by - ay) * 0.75 : (ay + by) / 2;
    ctx.fillStyle = DPV.bg; ctx.fillRect(mx - 9, my - 6, 18, 12);
    ctx.fillStyle = DPV.warn; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`×${qty}`, mx, my);
  }

  function draw() {
    const plan = planFor({ uplift, forecastNodes });
    clear(ctx);
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = DPV.muted;
    ctx.fillText('INDEPENDENT DEMAND — sold items, forecast', 40, 22);
    ctx.fillText('LEVEL 1 — components', 340, 22);
    ctx.fillText('LEVEL 2 — wheel parts', 640, 22);
    for (const p of Object.keys(BOM)) for (const { child, qty } of BOM[p]) drawEdge(p, child, qty, p === node || child === node);
    for (const n of ORDER) {
      const [x, y] = POS[n];
      const isFc = SOLD.includes(n) || forecastNodes.includes(n);
      const col = isFc ? C.teal : C.violet;
      ctx.fillStyle = DPV.panel; ctx.strokeStyle = n === node ? DPV.text : col; ctx.lineWidth = n === node ? 2.5 : 1.5;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, NW, NH, 6) : ctx.rect(x, y, NW, NH); ctx.fill(); ctx.stroke();
      ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(n, x + 8, y + 11);
      ctx.fillStyle = col; ctx.font = '10px system-ui';
      ctx.fillText(`${fmt(sum(plan.used[n]))} / 12 mo`, x + 8, y + 25);
      ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'right';
      ctx.fillText(isFc ? 'FCST' : 'CALC', x + NW - 7, y + 11);
      if (!SOLD.includes(n) && forecastNodes.includes(n)) {
        const g = plan.gaps[n];
        ctx.fillStyle = g > 0.1 ? C.red : C.amber; ctx.fillText(`off ${pct(g, 0)}`, x + NW - 7, y + 25);
      }
    }
    // Chart of the selected node
    const nf = nodeForecast(node);
    const isSold = SOLD.includes(node);
    const hist = (isSold ? itemSeries(node).history : nf.history).slice(N - 12);
    const pad = Array(12).fill(null);
    const truth = [...pad, ...plan.truth[node]], used = [...pad, ...plan.used[node]];
    const ownFc = [...pad, ...(isSold ? plan.top[node] : nf.forecast)];
    drawLegend(ctx, 56, 262, [
      { label: 'History (derived for components)', color: DPV.actual },
      { label: 'Requirement from the BOM', color: C.violet },
      { label: isSold ? 'Statistical forecast in use' : 'Own statistical forecast', color: C.teal, dash: [5, 3] },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 278, w: 744, h: 166 }, {
      labels,
      series: [
        { values: hist, color: DPV.actual, width: 1.6 },
        ...(isSold ? [] : [{ values: truth, color: C.violet, width: 2.2 }]),
        { values: ownFc, color: C.teal, dash: [5, 3], width: forecastNodes.includes(node) || isSold ? 2.6 : 1.4 },
      ],
      windows: [{ from: 12, to: 23, label: 'next 12 months', color: DPV.forecast }],
      yMin: 0, cursor: hover,
    });

    $('#dt-uplift-val').textContent = `${uplift >= 0 ? '+' : ''}${Math.round(uplift * 100)}%`;
    const t = hover;
    $('#dt-status').textContent = t == null
      ? `${node}: ${isSold ? 'independent demand — forecast by the engine' : forecastNodes.includes(node) ? `forecast from its own history (${nf.model})` : 'calculated from its parents'} · hover the chart to read values`
      : `${labels[t]} · ${t < 12 ? `history ${fmt(hist[t])}` : `BOM requirement ${fmt(truth[t])} · own forecast ${fmt(ownFc[t])} · in use ${fmt(used[t])}`}`;
    const fcd = forecastNodes.filter(n => COMPONENTS.includes(n));
    const worst = fcd.length ? fcd.reduce((a, b) => (plan.gaps[a] >= plan.gaps[b] ? a : b)) : null;
    const w = plan.used.WHEEL, wTruth = plan.truth.WHEEL;
    $('#dt-ledger').innerHTML = cards([
      { color: C.teal, title: 'Independent demand, next 12 months', body: `CITY-BIKE <b>${fmt(sum(plan.top['CITY-BIKE']))}</b>, E-BIKE <b>${fmt(sum(plan.top['E-BIKE']))}</b>, E-KIT <b>${fmt(sum(plan.top['E-KIT']))}</b>, SPARE-WHEEL <b>${fmt(sum(plan.top['SPARE-WHEEL']))}</b> — the only numbers that are forecast.` },
      { color: C.violet, title: 'WHEEL consistency check', body: `BOM says <b>${fmt(sum(wTruth))}</b> wheels (2 × bikes + spares); the plan in use has <b>${fmt(sum(w))}</b>. ${Math.abs(sum(w) - sum(wTruth)) < 0.5 ? 'Consistent.' : `Out by <b>${fmt(sum(w) - sum(wTruth))}</b>.`}` },
      { color: worst && plan.gaps[worst] > 0.1 ? C.red : C.amber, title: 'Components forecast separately', body: fcd.length ? `${fcd.length} of ${COMPONENTS.length}. Worst: <b>${worst}</b>, off the BOM requirement by <b>${pct(plan.gaps[worst])}</b> (WMAPE over 12 months).` : 'None — every component is calculated, so the plan is consistent by construction.' },
    ]);
  }

  const toggle = n => {
    if (SOLD.includes(n)) { $('#dt-status').textContent = `${n} is a sold item — independent demand has no parent to calculate it from, so it must be forecast.`; return false; }
    forecastNodes = forecastNodes.includes(n) ? forecastNodes.filter(x => x !== n) : [...forecastNodes, n];
    return true;
  };
  $('#dt-node').addEventListener('change', e => { node = e.target.value; draw(); });
  $('#dt-uplift').addEventListener('input', e => { uplift = +e.target.value / 100; draw(); });
  $('#dt-calc').addEventListener('click', () => { forecastNodes = []; draw(); });
  $('#dt-fc').addEventListener('click', () => { forecastNodes = [...COMPONENTS]; draw(); });
  $('#dt-wheel').addEventListener('click', () => { forecastNodes = ['WHEEL']; uplift = 0.3; $('#dt-uplift').value = 30; node = 'WHEEL'; $('#dt-node').value = 'WHEEL'; draw(); });
  canvas.addEventListener('click', e => {
    const p = canvasPoint(canvas, e);
    const hit = ORDER.find(n => p.x >= POS[n][0] && p.x <= POS[n][0] + NW && p.y >= POS[n][1] && p.y <= POS[n][1] + NH);
    if (!hit) return;
    node = hit; $('#dt-node').value = hit;
    const changed = toggle(hit);
    if (changed) draw(); else { const msg = $('#dt-status').textContent; draw(); $('#dt-status').textContent = msg; }
  });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const onNode = ORDER.some(n => p.x >= POS[n][0] && p.x <= POS[n][0] + NW && p.y >= POS[n][1] && p.y <= POS[n][1] + NH);
    canvas.style.cursor = onNode ? 'pointer' : 'default';
    const h = p.y > 270 ? geo.tAt(p.x) : null;
    if (h !== hover) { hover = h; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function theoryTab() {
  const f = FACTS();
  return scroll(
    section('Two kinds of demand', 'The distinction decides which numbers a planner forecasts and which a system calculates.',
      table(['', 'Independent demand', 'Dependent demand'], [
        ['Source', 'Customers and the market — outside the company\'s control', 'The company\'s own production plan for the parent item'],
        ['Examples (our data)', 'CITY-BIKE, E-BIKE, KIDS-BIKE, HELMET, E-KIT sold to retailers; SPARE-WHEEL sold as a service part', 'Frames, wheels, motors, batteries, tyres, rims built into those products'],
        ['How it is determined', '<b>Forecast</b> — statistical baseline plus market intelligence', '<b>Calculated</b> — parent plan × quantity per, offset by lead time (MRP)'],
        ['Uncertainty', 'High: it is a prediction', 'Inherited: only as uncertain as the parent plan'],
        ['Pattern', 'Usually smooth-ish by item: trend, season, promotions', 'Lumpy: follows production batches and build schedules'],
        ['Owner', 'Demand planning', 'Supply / material planning (MRP or the supply solver)'],
      ])) +
    section('Worked example — exploding next year\'s plan', 'Engine forecasts for the next 12 months (item level, both DCs).',
      prose(`<p>Quantity per bike: 2 wheels. SPARE-WHEEL is the same wheel sold on its own. So</p>
      <p><code>WHEEL = 2 × CITY-BIKE + 2 × E-BIKE + 1 × SPARE-WHEEL = 2 × ${fmt(f.city12)} + 2 × ${fmt(f.ebike12)} + ${fmt(f.spare12)} = <b>${fmt(f.wheel12)}</b></code></p>
      <p>and <code>MOTOR = E-BIKE + E-KIT = ${fmt(f.ebike12)} + ${fmt(f.ekit12)} = <b>${fmt(f.motor12)}</b></code>. TYRE and RIM equal WHEEL, one each. Not one of these component numbers needed a forecast model — they follow from four forecasts and a BOM.</p>`)) +
    section('What goes wrong if you forecast a component', `The canvas runs this: WHEEL forecast from its own derived history (best fit picks ${f.wheelModel}).`,
      cards([
        { color: C.amber, title: 'It may look fine at first', body: `With no change to the bike plan, the WHEEL forecast is off the BOM requirement by <b>${pct(f.wheelGapNoUplift)}</b> — history already carries the bikes' pattern.` },
        { color: C.red, title: 'Then the parent plan moves', body: `Lift E-BIKE by 30% (a campaign) and the separately forecast WHEEL is off by <b>${pct(f.wheelGapUplift30)}</b>. It has no way to know the bike plan changed.` },
        { color: C.violet, title: 'The error cascades', body: 'TYRE and RIM explode from whatever WHEEL says, so they inherit the wrong number too — one forecast at the wrong level corrupts a whole branch.' },
      ])) +
    section('Mixed demand: one part, two kinds', '',
      prose('<p>A part can carry both: wheels built into bikes (dependent) and wheels sold as spares (independent). The rule still holds — <b>forecast only the independent part</b> (here SPARE-WHEEL, which is intermittent and needs its own method) and add the calculated dependent part to it. Planning the total as one forecast would mix a smooth, BOM-driven stream with a lumpy service stream and model neither well.</p>'))
  );
}

function handoffTab() {
  return scroll(
    section('Why only independent demand gets a statistical forecast', '',
      cards([
        { color: C.teal, title: 'It is the only real unknown', body: 'Everything below a sold item is determined by the plan for that item and the BOM. Forecasting it would replace an exact calculation with a guess.' },
        { color: C.violet, title: 'Consistency', body: 'Calculated requirements move automatically when the parent plan moves — promotions, launches, consensus overrides all flow down.' },
        { color: C.amber, title: 'Effort and error', body: 'One forecast per sold item instead of one per part. Every extra forecast adds error and planner workload without adding information.' },
        { color: C.blue, title: 'Timing', body: 'MRP offsets component demand by lead time and batches it into build orders; a component forecast has no notion of when the parent is built.' },
      ])) +
    section('Where the Supply solver takes over', 'The hand-off in a planning cycle.',
      table(['Step', 'Owner', 'What happens'], [
        ['Forecast independent demand', 'Demand planning', 'Statistical forecast + judgment + consensus for sold items by item × location × period'],
        ['Release the plan', 'Demand planning', 'One approved consensus forecast is published for downstream processes'],
        ['Net requirements', 'Supply planning', 'Subtract on-hand inventory and open orders; add safety stock targets'],
        ['Explode the BOM', 'Supply planning / MRP', 'Gross and net requirements for every component, offset by lead time'],
        ['Check constraints', 'Supply solver', 'Capacity and material limits; what cannot be made is flagged back to demand'],
      ])) +
    section('When demand planning still looks below the finished good', 'The course names three situations where dependent demand is computed inside the DP process.',
      table(['Situation', 'Why it matters to DP', 'Bike-company illustration'], [
        ['A constrained key component', 'The forecast is only feasible if the scarce part exists; DP checks the component demand the forecast implies.', 'Battery cells on allocation cap how many E-BIKEs and E-KITs can be promised.'],
        ['Market demand tied to a key component', 'Where every product contains one specific part, the part\'s market caps total demand.', 'Every e-bike needs one motor from a single supplier.'],
        ['Bundles and kits', 'A bundle has its own item number and forecast, but each sale consumes the items inside it — those effects must be counted.', 'A "bike + helmet" holiday bundle draws down HELMET demand.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['More forecasts at more levels means better planning.', 'Forecast where customers buy; calculate everything below it.'],
        ['A component used in many products is too complex to calculate.', 'Explosion handles shared parts exactly — WHEEL is fed by three parents in the canvas.'],
        ['Service parts are dependent demand.', 'Spares sold to customers are independent and need their own (often intermittent) forecast.'],
        ['Dependent demand has no uncertainty.', 'It inherits the uncertainty of the parent plan — which is why the parent forecast matters so much.'],
      ])) +
    section('In o9', '',
      prose('<p>Typically the released demand plan for sold items is the demand the supply plan consumes, and netting, full BOM explosion and constraint checks happen in supply planning. The o9 DP Product Guide does, however, list <b>Consensus Kit (BOM)</b> and <b>Attach Rate</b> among its Collaborative Demand Planning capabilities, so some kit and attach-rate logic sits on the demand side; the Guide only names them, so they are taught at map level here. See the Supply modules for how the solver works, and <a href="#dp-process">The Demand Planning Process</a> for where dependent-demand planning sits in the cycle.</p>'))
  );
}
