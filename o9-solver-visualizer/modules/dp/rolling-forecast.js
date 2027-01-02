// dp/rolling-forecast.js — Rolling Forecasts (Demand–Supply Integration).
// Canvas: a year of planning cycles (Jan Y3 … Dec Y3) on one engine series.
// The annual "budget" forecast is made once, at the end of Y2, for Jan–Dec Y3
// and never updated: as the year passes its remaining horizon shrinks to one
// month. The rolling forecast is re-made every month with the engine's
// best-fit model and always looks 12 months ahead (next twelve months, NTM),
// crossing the year end. Forecast versions come from sim/dp/consensus.js
// versions(); errors from sim/dp/accuracy.js wmape.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { versions } from '../../sim/dp/consensus.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promo-driven' },
  { value: 'E-BIKE@DC-SOUTH', label: 'E-BIKE @ DC-SOUTH — trending' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable' },
];
export const YEAR_START = 24;   // Jan Y3: the budget year
export const H = 12;            // rolling horizon (next twelve months)
const NEXT = 3;                 // "next quarter" used for the error comparison
const CACHE = new Map();

/** Budget (static annual) and rolling versions for one series, plus per-cycle visibility and next-quarter error. */
export function rollingVsStatic(key, run = getRun()) {
  if (CACHE.has(key)) return CACHE.get(key);
  const g = run.groups.find(x => x.key === key);
  const y = g.cleansed, actual = g.history;
  const vers = versions(y, g.winner.name, g.fixedFor[g.winner.name] || {}, { cycles: y.length - YEAR_START, h: H });
  const budget = vers.find(v => v.cycle === YEAR_START).forecast;          // made once, covers Jan–Dec Y3
  const cycles = vers.map(v => {
    const m = v.cycle - YEAR_START;                                         // months into the year
    const targets = []; for (let t = v.cycle; t < Math.min(v.cycle + NEXT, y.length); t++) targets.push(t);
    const A = targets.map(t => actual[t]);
    return {
      cycle: v.cycle, label: run.labels[v.cycle], rolling: v.forecast,
      visRolling: H, visStatic: H - m,                                       // months of forward view left
      errRolling: wmape(A, targets.map(t => v.forecast[t - v.cycle])),
      errStatic: wmape(A, targets.map(t => budget[t - YEAR_START])),
      n: targets.length,
    };
  });
  const out = { g, y, actual, budget, cycles, model: g.winner.name };
  CACHE.set(key, out);
  return out;
}

const avg = a => a.reduce((s, x) => s + x, 0) / a.length;

export function FACTS(run = getRun()) {
  const k = rollingVsStatic('KIDS-BIKE@DC-NORTH', run);
  const all = SERIES.map(s => { const r = rollingVsStatic(s.value, run); return { key: s.value, model: r.model, rolling: avg(r.cycles.map(c => c.errRolling)), static: avg(r.cycles.map(c => c.errStatic)) }; });
  const by = Object.fromEntries(all.map(r => [r.key, r]));
  const last = k.cycles.at(-1);
  return {
    kidsRolling: by['KIDS-BIKE@DC-NORTH'].rolling, kidsStatic: by['KIDS-BIKE@DC-NORTH'].static, kidsModel: k.model,
    ebikeRolling: by['E-BIKE@DC-SOUTH'].rolling, ebikeStatic: by['E-BIKE@DC-SOUTH'].static, ebikeModel: by['E-BIKE@DC-SOUTH'].model,
    cityRolling: by['CITY-BIKE@DC-NORTH'].rolling, cityStatic: by['CITY-BIKE@DC-NORTH'].static, cityModel: by['CITY-BIKE@DC-NORTH'].model,
    lastLabel: last.label, lastVisStatic: last.visStatic, lastVisRolling: last.visRolling, rollingEnd: run.labels[last.cycle + H - 1],
    all, rollingWins: all.filter(r => r.rolling < r.static - 1e-12).map(r => r.key),
  };
}

export const IQ = [
  { q: 'What is a rolling forecast and why do companies move to one?',
    a: `<p><strong>The course defines a rolling forecast as planning continuously for a fixed number of periods ahead: with a 12-month horizon, when a month ends another month is added, so you always see the next twelve months. A conventional static annual forecast only produces new predictions near the end of the year.</strong></p>
<table>
<tr><th></th><th>Static annual forecast</th><th>Rolling forecast</th></tr>
<tr><td>Horizon</td><td>To the end of the fiscal year; shrinks through the year</td><td>Always the same length (e.g. next 12 months)</td></tr>
<tr><td>Updated</td><td>Near year end</td><td>Every cycle</td></tr>
<tr><td>Basis</td><td>Budget</td><td>Latest actuals, drivers and market intelligence</td></tr>
</table>
<ul>
<li><strong>Why move (the course's comparison):</strong> budgeting approach, accuracy, agility and driver-based planning.</li>
<li><strong>The guaranteed benefit:</strong> a constant horizon for decisions that cross the fiscal year end, such as capacity and long-lead materials.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH):</strong> in the December cycle the budget has <strong>1</strong> month of view left, while the rolling forecast still sees <strong>12</strong>, out to Nov Y4. Averaged over twelve cycles, next-quarter WMAPE is <strong>7.3%</strong> for the rolling forecast against <strong>10.9%</strong> for the budget.</p>
<p><strong>A caution:</strong> the accuracy gain is not guaranteed. On E-BIKE @ DC-SOUTH the budget is slightly better (<strong>5.5%</strong> against <strong>6.4%</strong>), because re-tuning a smooth series every month partly fits noise; rolling wins on only <strong>1</strong> of the <strong>4</strong> series compared.</p>
<p><strong>Key takeaway:</strong> a fixed horizon that crosses the fiscal year end is guaranteed; the accuracy benefit has to be measured.</p>`,
    tip: 'Use the words "fixed horizon", "next twelve months" and "crosses the fiscal year end".' },
  { q: 'What are the challenges of moving to rolling forecasts?',
    a: `<p><strong>Culture and effort first. The course cites an EPM Channel survey in which only 42% of companies used a rolling forecast, and warns that without automation, rolling forecasts are time-consuming and expensive, with the accountant bearing the brunt. Versioning, ownership and stability need solving too.</strong></p>
<ul>
<li><strong>Culture:</strong> many organisations are anchored on the annual budget and cannot let go of conventional forecasting.</li>
<li><strong>Effort:</strong> re-forecasting every month needs an automated statistical baseline and a consensus workflow, or the planning and finance teams carry it by hand.</li>
<li><strong>Version management (general practice):</strong> to compare cycles and measure accuracy by lag.</li>
<li><strong>Ownership:</strong> who runs and signs off each cycle.</li>
<li><strong>Reconciliation with targets:</strong> the business is still measured against annual targets.</li>
<li><strong>Stability:</strong> the forecast changes every month, so near-term changes are governed with time fences to keep supply stable.</li>
</ul>
<p><strong>Key takeaway:</strong> mention automation, versioning and time fences, not just "people resist change".</p>`,
    tip: 'Mention automation, versioning and time fences, not just "people resist change".' },
  { q: 'Does a rolling forecast replace the budget?',
    a: `<p><strong>Usually not. The budget remains the target and the basis for incentives; the rolling forecast is the best current estimate of what will happen. Keeping them separate is healthy: the gap between them is the signal that triggers gap-closing actions in the demand–supply review.</strong></p>
<table>
<tr><th></th><th>Budget</th><th>Rolling forecast</th></tr>
<tr><td>What it is</td><td>A funded plan and target</td><td>The best current estimate</td></tr>
<tr><td>Changes</td><td>Once a year</td><td>Every cycle</td></tr>
<tr><td>Used for</td><td>Targets, incentives, funding</td><td>Supply, capacity and financial outlook</td></tr>
</table>
<ul>
<li><strong>The gap:</strong> forecast below budget means actions to close it (shape demand, launch, re-plan); above means opportunity or risk to prepare for.</li>
<li><strong>The failure mode:</strong> forcing the forecast to equal the budget turns it into a target and introduces bias that supply then plans against.</li>
</ul>
<p><strong>Key takeaway:</strong> forecast ≠ target; the gap between rolling forecast and budget drives decisions.</p>`,
    tip: 'Say "forecast ≠ target": the gap between rolling forecast and budget drives decisions.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Demand–Supply Integration',
    title: 'Rolling Forecasts',
    subtitle: 'A rolling forecast always looks the same distance ahead: each month one month drops off the front and a new one joins the end. A static annual forecast is made once for the fiscal year and runs out as the year goes by — exactly when supply needs to see across the year end.',
    tabs: [
      { id: 'live', label: '🎞️ Roll the window' },
      { id: 'why', label: '📆 Rolling vs annual', content: whyTab() },
      { id: 'adopt', label: '🪜 Challenges & stages', content: adoptTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'rf',
    height: 470,
    caption: 'Top: one engine series from Jan Y2 to Dec Y4. White = actual demand known at the current cycle (grey dots: actuals not yet known). <b>Amber</b> = the annual budget forecast made once at the end of Y2 for Jan–Dec Y3; the shaded amber band is the part of it still ahead. <b>Teal</b> = the rolling forecast made this cycle with the engine\'s best-fit model, always 12 months long (shaded teal). Move the cycle or press Play. Bottom left: months of forward view each forecast still gives, cycle by cycle. Bottom right: error (WMAPE) on the next 3 months, rolling vs budget.',
    controls: select('rf-series', 'Series', SERIES, SERIES[0].value) + slider('rf-month', 'Cycle (start of)', 0, 11, 1, 0),
    controls2: button('rf-play', '▶ Play the year') + button('rf-first', '⏮ Jan Y3') + button('rf-last', '⏭ Dec Y3'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>In January both forecasts look twelve months ahead. Every month the budget loses a month of view — by December it sees only December — while the rolling forecast keeps adding a month at the end, so in December it already covers November of next year. The rolling forecast is also re-made from the newest actuals each cycle. On the default KIDS-BIKE series that pays: its near-term error stays well below the budget's. Switch to E-BIKE or HELMET and it does not — a monthly refit of a smooth series partly chases noise — and on CITY-BIKE the two are identical, because a seasonal naïve forecast just repeats last year. The reliable gain is the <b>horizon</b>; the accuracy gain depends on how far demand departs from what was known when the budget was made.</p>
    <p><b>Interview angle:</b> supply decisions with long lead times (capacity, long-lead materials, contracts) cannot wait for next year's budget — a rolling 12-to-18-month horizon gives them a constant view.</p>`);

  const canvas = tab.querySelector('#rf-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const $ = s => tab.querySelector(s);
  const FROM = 12, TO = 47;   // Jan Y2 … Dec Y4
  let key = SERIES[0].value, m = 0, hover = null, geo = null, raf = null, lastTick = 0, alive = true;

  function draw() {
    const R = rollingVsStatic(key, run);
    const cy = R.cycles[Math.min(m, R.cycles.length - 1)], now = cy.cycle;
    const labels = run.labels.slice(FROM, TO + 1), at = t => t - FROM;
    const known = labels.map((_, i) => (i + FROM < now ? R.actual[i + FROM] : null));
    const unknown = labels.map((_, i) => (i + FROM >= now && i + FROM < run.history ? R.actual[i + FROM] : null));
    const budget = labels.map((_, i) => { const t = i + FROM; return t >= YEAR_START && t < YEAR_START + 12 ? R.budget[t - YEAR_START] : null; });
    const budgetAhead = budget.map((v, i) => (i + FROM >= now ? v : null));
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Actual (known)', color: DPV.actual }, { label: 'Actual (not yet known)', color: DPV.muted, kind: 'dot' },
      { label: 'Annual budget forecast (Y3)', color: C.amber }, { label: 'Rolling forecast (this cycle)', color: DPV.forecast },
    ]);
    geo = drawLineChart(ctx, { x: 56, y: 32, w: 744, h: 210 }, {
      labels,
      series: [
        { values: known, color: DPV.actual, width: 1.8 },
        { values: budget, color: C.amber, width: 1, dash: [2, 3] },
        { values: budgetAhead, color: C.amber, width: 2.2 },
        { values: cy.rolling, from: at(now), color: DPV.forecast, width: 2.4 },
      ],
      windows: [
        { from: at(now), to: at(now + H - 1), color: DPV.forecast, label: `rolling: next ${H} months`, alpha: 0.08 },
        { from: at(now), to: at(YEAR_START + 11), color: C.amber, alpha: 0.10 },
      ],
      vlines: [{ t: at(now), color: DPV.text, label: `now: ${cy.label}`, between: true }, { t: at(36), color: DPV.axis, between: true, dash: [2, 2] }],
      cursor: hover, yMin: 0,
    });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('← fiscal year end', geo.xOf(at(36)) - (geo.xOf(1) - geo.xOf(0)) / 2 + 4, 32 + 210 - 4);
    unknown.forEach((v, i) => { if (v == null) return; ctx.beginPath(); ctx.arc(geo.xOf(i), geo.yOf(v), 2.2, 0, Math.PI * 2); ctx.fill(); });
    // visibility bars and next-quarter error
    const months = R.cycles.map(c => c.label.slice(0, 3));
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Months of forward view at each cycle', 56, 284);
    drawGroupedBars(ctx, { x: 56, y: 296, w: 350, h: 136 }, {
      labels: months, groups: [{ label: 'Rolling', values: R.cycles.map(c => c.visRolling), color: DPV.forecast }, { label: 'Budget', values: R.cycles.map(c => c.visStatic), color: C.amber }],
      yMin: 0, yMax: 12, yFmt: v => fmt(v),
    });
    ctx.fillText('WMAPE on the next 3 months at each cycle', 450, 284);
    drawGroupedBars(ctx, { x: 450, y: 296, w: 350, h: 136 }, {
      labels: months, groups: [{ label: 'Rolling', values: R.cycles.map(c => c.errRolling), color: DPV.forecast }, { label: 'Budget', values: R.cycles.map(c => c.errStatic), color: C.amber }],
      yMin: 0, yFmt: v => pct(v, 0),
    });
    // current-cycle marker under both bar charts
    ctx.fillStyle = DPV.text;
    for (const bx of [56, 450]) { const slot = 350 / R.cycles.length; const x = bx + slot * m + slot / 2; ctx.beginPath(); ctx.moveTo(x, 452); ctx.lineTo(x - 5, 460); ctx.lineTo(x + 5, 460); ctx.closePath(); ctx.fill(); }

    $('#rf-month-val').textContent = cy.label;
    $('#rf-status').textContent = hover == null
      ? `Cycle ${cy.label} · model ${R.model} · rolling forecast covers ${cy.label} – ${run.labels[now + H - 1]} · budget has ${cy.visStatic} month${cy.visStatic === 1 ? '' : 's'} left · hover the chart`
      : `${labels[hover]} · actual ${hover + FROM < run.history ? fmt(R.actual[hover + FROM]) : '—'}${budget[hover] != null ? ` · budget ${fmt(budget[hover], 1)}` : ''}${hover + FROM >= now && hover + FROM < now + H ? ` · rolling ${fmt(cy.rolling[hover + FROM - now], 1)}` : ''}`;
    const aR = avg(R.cycles.map(c => c.errRolling)), aS = avg(R.cycles.map(c => c.errStatic));
    $('#rf-ledger').innerHTML = cards([
      { color: DPV.forecast, title: 'Rolling forecast', body: `Sees <b>${cy.visRolling}</b> months ahead (to ${run.labels[now + H - 1]}). Next-3-month error this cycle: <b>${pct(cy.errRolling)}</b>${cy.n < NEXT ? ` (only ${cy.n} month${cy.n === 1 ? '' : 's'} of actuals left to score)` : ''}.` },
      { color: C.amber, title: 'Annual budget forecast', body: `Sees <b>${cy.visStatic}</b> month${cy.visStatic === 1 ? '' : 's'} ahead (to Dec Y3, then nothing). Next-3-month error this cycle: <b>${pct(cy.errStatic)}</b>.` },
      { color: aR < aS ? C.green : C.red, title: 'Over the whole year', body: `Average next-quarter WMAPE: rolling <b>${pct(aR)}</b> vs budget <b>${pct(aS)}</b> on ${key}.` },
    ]);
  }

  const setM = v => { m = Math.max(0, Math.min(11, v)); $('#rf-month').value = m; draw(); };
  const stop = () => { if (raf != null) cancelAnimationFrame(raf); raf = null; $('#rf-play').textContent = '▶ Play the year'; };
  const tick = now => {
    if (!alive) return;
    if (now - lastTick > 650) { lastTick = now; if (m >= 11) { stop(); return; } setM(m + 1); }
    raf = requestAnimationFrame(tick);
  };
  $('#rf-play').addEventListener('click', () => {
    if (raf != null) { stop(); return; }
    if (m >= 11) setM(0);
    $('#rf-play').textContent = '⏸ Pause'; lastTick = performance.now(); raf = requestAnimationFrame(tick);
  });
  $('#rf-month').addEventListener('input', e => { stop(); setM(+e.target.value); });
  $('#rf-first').addEventListener('click', () => { stop(); setM(0); });
  $('#rf-last').addEventListener('click', () => { stop(); setM(11); });
  $('#rf-series').addEventListener('change', e => { key = e.target.value; draw(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y < 250 ? geo.tAt(p.x) : null; draw(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return () => { alive = false; if (raf != null) cancelAnimationFrame(raf); };
}

function whyTab() {
  const f = FACTS();
  return scroll(
    section('Rolling vs traditional — the example', 'A 12-month horizon, monthly cycle.',
      table(['Cycle (start of)', 'Annual forecast covers', 'Months ahead', 'Rolling forecast covers', 'Months ahead'], [
        ['Jan Y3', 'Jan – Dec Y3', '12', 'Jan Y3 – Dec Y3', '12'],
        ['Apr Y3', 'Apr – Dec Y3', '9', 'Apr Y3 – Mar Y4', '12'],
        ['Jul Y3', 'Jul – Dec Y3', '6', 'Jul Y3 – Jun Y4', '12'],
        ['Oct Y3', 'Oct – Dec Y3', '3', 'Oct Y3 – Sep Y4', '12'],
        ['Dec Y3', 'Dec Y3', '1', 'Dec Y3 – Nov Y4', '12'],
      ]) +
      prose(`<p>On the canvas default (KIDS-BIKE @ DC-NORTH, best-fit model <b>${f.kidsModel}</b>), the December cycle leaves the budget <b>${f.lastVisStatic}</b> month of view while the rolling forecast reaches <b>${f.rollingEnd}</b>. Averaged over the twelve cycles, next-quarter WMAPE is <b>${pct(f.kidsRolling)}</b> for the rolling forecast and <b>${pct(f.kidsStatic)}</b> for the budget.</p>
      <p>Be careful with the accuracy claim, though. On E-BIKE @ DC-SOUTH (<b>${f.ebikeModel}</b>) the budget is actually slightly better — <b>${pct(f.ebikeStatic)}</b> vs <b>${pct(f.ebikeRolling)}</b> — because re-tuning a smooth series every month partly fits noise. On CITY-BIKE @ DC-NORTH the best fit is <b>${f.cityModel}</b>, which repeats last year, so both give <b>${pct(f.cityRolling)}</b>. The guaranteed benefit of rolling is the constant horizon; the accuracy benefit has to be measured.</p>`)) +
    section('Market-intelligence-driven vs traditional forecast', 'Three differences the course draws out.',
      table(['', 'Traditional (budget) forecast', 'Rolling, intelligence-driven forecast'], [
        ['Approach', 'Budgeting: a yearly number negotiated top-down', 'Driver-based: rebuilt from demand drivers and signals each cycle'],
        ['Accuracy', 'Ages as the year goes on; misses everything learned after it was made', 'Uses the newest actuals and market intelligence every month — a gain where demand departs from the plan'],
        ['Agility', 'Re-planned near year end', 'Re-planned every cycle; reacts within a month'],
        ['Horizon', 'Shrinks to the fiscal year end', 'Fixed (e.g. 12 or 18 months), crosses the year end'],
      ])) +
    section('Across the series on the canvas', 'Average next-quarter WMAPE over the 12 cycles of Y3.',
      table(['Series', 'Rolling', 'Annual budget', 'Better'], f.all.map(r => [r.key, pct(r.rolling), pct(r.static), r.rolling < r.static ? 'rolling' : 'budget']))) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['A rolling forecast is just the budget updated more often.', 'It also keeps a fixed horizon: the window moves, it does not shrink.'],
        ['Rolling forecasts replace the budget.', 'Usually the budget remains the target; the rolling forecast is the best estimate, and the gap drives action.'],
        ['Re-forecasting every month is always more accurate.', 'Not automatically: on smooth series a monthly refit can chase noise (E-BIKE on this tool). Measure it; govern near-term changes with time fences.'],
        ['The horizon should be 12 months because the year has 12 months.', 'The horizon should cover the longest supply decision: capacity or long-lead materials may need 18 months or more.'],
      ])) +
    section('In o9 and in this tool', '',
      prose('<p>Each cycle\'s forecast is kept as a version, which is what makes accuracy by lag possible — see <a href="#dp-horizon-cycle">Horizon, Cycle &amp; Versions</a> and <a href="#dp-lag-accuracy">Lag-Based Accuracy</a>. How much a new version may change the near term is the subject of <a href="#dp-time-fence">Time Fences &amp; Capacity</a>. In general practice a rolling process re-forecasts the whole horizon each cycle, so the window always reaches the same distance ahead; in the o9 guide the phrase "full rolling horizon" appears only in its description of machine-learning forecast iterations, and how planning cycles are configured is not covered in the course material.</p>'))
  );
}

function adoptTab() {
  return scroll(
    section('Challenges with rolling forecasts', '',
      cards([
        { color: C.red, title: 'Letting go of the annual habit', body: 'Many businesses cannot abandon the conventional budget forecast; a survey cited in the course found fewer than half of companies use a rolling forecast.' },
        { color: C.amber, title: 'Effort without automation', body: 'Re-forecasting every month by hand is slow and expensive, and the load falls on planning or finance. A statistical baseline and a workflow are prerequisites.' },
        { color: C.violet, title: 'Governance', body: 'Versions to store and compare, owners for each cycle, and rules for how much the near term may change (time fences).' },
        { color: C.blue, title: 'Two numbers in the room', body: 'The rolling forecast and the annual target will differ. The process has to treat the gap as information, not as an error to be hidden.' },
      ])) +
    section('Stages towards a successful DSI', 'A maturity path; rolling forecasts arrive in the middle of it.',
      table(['Stage', 'What changes', 'Typical sign you are there'], [
        ['1 · Develop a value focus', 'The company agrees that the point is customer value and profit, not departmental targets.', 'Leaders talk about service and margin, not volume or cost alone.'],
        ['2 · Collaborate with partners', 'The company and its supply-chain partners work from the same information.', 'Shared forecasts and sell-through data with key customers and suppliers.'],
        ['3 · Allocate resources on shared information', 'With the same numbers, the company decides where capacity and inventory go.', 'A monthly reconciliation that ends in decisions, not debates about data.'],
        ['4 · Balance for the most valuable customers', 'People accountable for the whole organisation balance capacity and demand of the most valuable consumers.', 'Explicit allocation and service policies by customer segment.'],
      ]) +
      prose('<p>The course frames the path as learning to walk before running: a rolling forecast without a value focus and shared information just produces a monthly argument faster.</p>')) +
    section('A best-practice ladder for DSI', 'A second maturity view: what "good" looks like as a company climbs.',
      table(['Rung', 'What it looks like'], [
        ['1 · Business-led', 'The process is owned by the business — commercial and general management chair it — not run as a supply-chain or IT project.'],
        ['2 · Continuous-improvement culture', 'Forecast error, bias and FVA are reviewed every cycle and the process is adjusted; mistakes are studied, not hidden.'],
        ['3 · Demand-planning excellence', 'A clean demand history, a segmented statistical baseline, structured overrides measured with FVA, and an unconstrained consensus forecast delivered on time.'],
        ['4 · Digitally enabled DSI', 'One planning platform links demand, supply and finance; downstream signals flow in automatically; scenarios are costed in hours, not weeks.'],
        ['5 · Sustained DSI mastery', 'The calendar runs without heroics, incentives are aligned across functions, and the process survives changes of people and leadership.'],
      ]) +
      cards([
        { color: C.blue, title: 'Foundation · business intelligence', body: 'Reporting and analytics that everyone trusts — the same KPIs, the same definitions — so meetings decide instead of reconciling spreadsheets.' },
        { color: C.teal, title: 'Foundation · supply-planning excellence', body: 'A capacity forecast as credible as the demand forecast. Integration fails if only one side of the table brings reliable numbers.' },
        { color: C.amber, title: 'Where most companies stall', body: 'Between rung 3 and rung 4. Buying a platform is easy; feeding it clean data and keeping process discipline is not, so the tool arrives before the organisation can use it.' },
      ])) +
    section('Interview angle', '',
      prose('<p>"How would you introduce rolling forecasts?" — start with an automated statistical baseline, a fixed monthly calendar and version storage; keep the budget as the target and report the gap; protect the near term with time fences; extend the horizon to cover the longest supply lead time. See also <a href="#dp-dsi">Demand–Supply Integration</a>.</p>'))
  );
}
