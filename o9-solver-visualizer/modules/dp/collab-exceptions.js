// dp/collab-exceptions.js — Collaboration & Exceptions (o9 DP Platform, map level).
// Canvas: an exception inbox built from the forecast engine's real results.
// For every forecast-level series it checks persistent bias (tracking signal
// of the lag-1 forecasts the planner actually saw over the last 12 months),
// an accuracy drop (last 3 months vs the 9 before), forecast reasonability
// (next 12 months vs last 12), negative FVA of the consensus versus the
// statistical forecast, and the consensus-vs-stat gap for the horizon. Every
// exception carries a volume impact in units per month, the inbox is ranked
// by it, and each has a recommended action derived from the series' segment.
// The o9 Guide lists "Intelligent Exceptions with System Recommended Actions",
// Forecast Comparison, Over/Under, Sell Out Planning and EDI Triangulation
// without documenting them; the rules here are standard practice and ours.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { wmape, trackingSignal, pairs } from '../../sim/dp/accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';
import { lag1 } from './what-is-dp.js';

export const TYPES = {
  bias: { label: 'Persistent bias', color: C.red },
  accuracy: { label: 'Accuracy drop', color: C.amber },
  reasonability: { label: 'Reasonability', color: C.violet },
  fva: { label: 'Negative FVA', color: C.pink },
  compare: { label: 'Consensus vs stat', color: C.blue },
};
export const DEFAULTS = { tsLimit: 4, dropPts: 0.03, band: 0.25, fvaPts: 0.01, gapPct: 0.05 };
const sum = a => a.reduce((s, v) => s + (v || 0), 0);

/** The checks for one series: the raw numbers every rule reads. */
export function seriesChecks(g, run = getRun()) {
  const L = lag1(g.key, run);
  const A = L.actual, F = L.forecast, N = run.history;
  const p = pairs(A, F);
  const avg = sum(A) / A.length;
  const last12 = sum(g.history.slice(N - 12, N)), next12 = sum(g.forecast), cons12 = sum(g.consensus);
  const stat = g.fva && g.fva.find(s => s.name === 'stat'), cns = g.fva && g.fva.find(s => s.name === 'consensus');
  return {
    key: g.key, avg, A, F, model: L.model,
    ts: trackingSignal(A, F), meanErr: p.length ? sum(p.map(x => x.e)) / p.length : 0,
    w9: wmape(A.slice(0, 9), F.slice(0, 9)), w3: wmape(A.slice(9), F.slice(9)),
    last12, next12, cons12, reason: next12 / last12 - 1, gap: cons12 / next12 - 1,
    fvaDelta: stat && cns ? cns.wmape - stat.wmape : NaN,
    npi: g.profile.lifecycle === 'npi', intermittent: ['intermittent', 'lumpy'].includes(g.profile.demandClass),
    trend: g.profile.trend.flag, seasonal: g.profile.seasonality.flag, promo: g.drivers.promo.some(v => v),
  };
}

/** Recommended action for an exception, from its type, sign and the series' segment. */
export function recommend(type, c) {
  switch (type) {
    case 'bias':
      if (c.ts < 0) {
        if (c.npi) return 'Still ramping: the flat model trails adoption. Use a like-item launch curve (or a trend model) until the ramp flattens, then hand back to best fit.';
        if (c.trend) return 'The model lags a trend: allow trend models (Holt, ARIMA) in this segment’s rule or re-tune the trend constant.';
        if (c.seasonal) return 'Peaks are under-called: test multiplicative seasonality and check the season length.';
        if (c.promo) return 'Promotion months under-forecast: confirm the promo calendar drives the model and the lift is current.';
        return 'Forecast runs low: re-run best fit and look for an unmodelled driver.';
      }
      if (c.intermittent) return 'Intermittent demand: judge it on cumulative error, not monthly bias; consider Croston and plan stock, not a monthly number.';
      return 'Forecast runs high: re-run best fit and check that no stale override or past event is inflating the level.';
    case 'accuracy': return `Error rose from ${pct(c.w9)} to ${pct(c.w3)} in the last 3 months. Look for a demand shift (listing change, competitor, channel move) before re-tuning; then re-run best fit on recent origins.`;
    case 'reasonability':
      if (c.reason > 0) return c.npi ? `The engine carries the latest launch month into next year (+${pct(c.reason, 0)} vs last year’s ramp). Confirm against the launch plan and capacity.` : `Next year is +${pct(c.reason, 0)} on last year: validate the trend with sales and supply, consider damping it.`;
      return `Next year is ${pct(c.reason, 0)} below last year: confirm a real decline (lost listing, phase-out) or treat it as a model artefact.`;
    case 'fva': return `Consensus scored ${(c.fvaDelta * 100).toFixed(1)} pts worse than the statistical forecast. Lower the weight of the input that hurts (the sales stream runs optimistic) or require a reason code for overrides.`;
    case 'compare': return `Consensus is ${c.gap >= 0 ? '+' : ''}${pct(c.gap)} vs stat for the horizon${c.promo ? ' — the marketing input adds promo lift on top of a model that already has the promo calendar: check it is not counted twice' : ''}. Review before publishing.`;
    default: return '';
  }
}

/** All exceptions under the thresholds, ranked by impact (units per month). */
export function buildExceptions(run = getRun(), th = {}) {
  const t = { ...DEFAULTS, ...th };
  const out = [];
  for (const g of run.groups) {
    if (!g.winner) continue;
    const c = seriesChecks(g, run);
    const add = (type, metric, impact) => out.push({ key: g.key, type, metric, impact, checks: c, action: recommend(type, c) });
    if (Math.abs(c.ts) > t.tsLimit) add('bias', `TS ${c.ts.toFixed(1)}`, Math.abs(c.meanErr));
    if (Number.isFinite(c.w3) && Number.isFinite(c.w9) && c.w3 - c.w9 > t.dropPts) add('accuracy', `${pct(c.w9, 0)} → ${pct(c.w3, 0)}`, (c.w3 - c.w9) * c.avg);
    if (Math.abs(c.reason) > t.band) add('reasonability', `${c.reason >= 0 ? '+' : ''}${pct(c.reason, 0)} y/y`, Math.abs(c.next12 - c.last12) / 12);
    if (c.fvaDelta > t.fvaPts) add('fva', `−${(c.fvaDelta * 100).toFixed(1)} pts`, c.fvaDelta * c.avg);
    if (Math.abs(c.gap) > t.gapPct) add('compare', `${c.gap >= 0 ? '+' : ''}${pct(c.gap)}`, Math.abs(c.cons12 - c.next12) / 12);
  }
  return out.sort((a, b) => b.impact - a.impact);
}

/** Share of total impact held by the top `share` of exceptions (Pareto read-out). */
export function paretoShare(list, share = 0.2) {
  if (!list.length) return 0;
  const n = Math.max(1, Math.round(list.length * share));
  return sum(list.slice(0, n).map(e => e.impact)) / sum(list.map(e => e.impact));
}

/**
 * EDI triangulation, illustrative: compare sell-in (our shipments), sell-out
 * (the customer's sales to consumers, e.g. from POS) and the customer's own
 * forecast. Channel inventory moves by sell-in − sell-out each period.
 */
export function triangulate({ sellIn, sellOut, customerFcst, startInv }) {
  const inv = []; let i = startInv;
  sellIn.forEach((v, t) => { i += v - sellOut[t]; inv.push(i); });
  const avgOut = sum(sellOut.slice(-4)) / 4;
  return { inv, cover: inv.map(v => v / avgOut), avgOut, buildUp: sum(sellIn) - sum(sellOut), fcstVsOut: sum(customerFcst) / customerFcst.length / avgOut - 1 };
}
export const EDI_EXAMPLE = {
  sellIn: [130, 135, 128, 140, 132, 136], sellOut: [102, 98, 105, 100, 97, 103],
  customerFcst: [135, 135, 140, 140], startInv: 300,
};

export function FACTS(run = getRun()) {
  const list = buildExceptions(run);
  const byType = Object.fromEntries(Object.keys(TYPES).map(k => [k, list.filter(e => e.type === k).map(e => e.key)]));
  const checks = Object.fromEntries(run.groups.map(g => [g.key, seriesChecks(g, run)]));
  const tri = triangulate(EDI_EXAMPLE);
  return {
    total: list.length, byType, top: list[0] && { key: list[0].key, type: list[0].type, impact: list[0].impact },
    pareto: paretoShare(list), seriesWith: new Set(list.map(e => e.key)).size, series: run.groups.length,
    strict: buildExceptions(run, { tsLimit: 8, dropPts: 0.1, band: 0.6, fvaPts: 0.05, gapPct: 0.1 }).length,
    loose: buildExceptions(run, { tsLimit: 2 }).length,
    ekitTs: checks['E-KIT@DC-SOUTH'].ts, cityTs: checks['CITY-BIKE@DC-NORTH'].ts, helmetTs: checks['HELMET@DC-NORTH'].ts,
    ebikeReason: checks['E-BIKE@DC-SOUTH'].reason, kidsGap: checks['KIDS-BIKE@DC-NORTH'].gap,
    tri: { buildUp: tri.buildUp, lastInv: tri.inv.at(-1), lastCover: tri.cover.at(-1), avgOut: tri.avgOut, fcstVsOut: tri.fcstVsOut },
  };
}

export const IQ = [
  { q: 'How would you design forecast exceptions so planners work only on what matters?',
    a: `<p><strong>A handful of rules that each catch a different failure, every exception scored by the volume at stake and ranked by it, a recommended action attached to each, and thresholds tuned until the inbox can be cleared every cycle.</strong></p>
<table>
<tr><th>Rule</th><th>Catches</th><th>Typical action</th></tr>
<tr><td>Persistent bias (tracking signal beyond about ±4)</td><td>Errors always on one side</td><td>Allow a trend model, use a launch curve, check inputs</td></tr>
<tr><td>Accuracy drop vs the series' own recent history</td><td>A model that stopped fitting</td><td>Re-run best fit</td></tr>
<tr><td>Reasonability (next year vs last year outside a band)</td><td>Implausible growth or decline</td><td>Human check; damp the trend or confirm with supply</td></tr>
<tr><td>Negative FVA of an input or override</td><td>Human steps that make it worse</td><td>Lower that input's weight</td></tr>
<tr><td>Large gap between streams (consensus vs stat)</td><td>Double counting or disagreement</td><td>Resolve in the consensus review</td></tr>
</table>
<ul>
<li><strong>Rank by impact:</strong> units or revenue at stake, so a 30% miss on a spare part does not outrank a 5% miss on the top seller.</li>
<li><strong>Tune to capacity:</strong> thresholds set so the inbox is small enough to clear.</li>
<li><strong>In o9:</strong> the DP Product Guide names "Intelligent Exceptions with System Recommended Actions" in Collaborative Demand Planning; the rules above are this tool's illustration, not o9's engine.</li>
</ul>
<p><strong>Example (this module, engine results):</strong> at default thresholds the five rules raise <strong>20</strong> exceptions on all <strong>11</strong> series; strict thresholds raise <strong>0</strong>, a loose tracking-signal threshold of 2 raises <strong>23</strong>. Ranked by impact, the top 20% of the inbox carries <strong>61%</strong> of the units at stake, led by E-BIKE @ DC-SOUTH's reasonability breach (next year <strong>+41%</strong> on last year).</p>
<p><strong>Key takeaway:</strong> few rules, volume-weighted ranking, a recommended action each, thresholds tuned to inbox size.</p>`,
    tip: 'Say "volume-weighted impact" and "recommended action", then mention tuning thresholds to inbox size.' },
  { q: 'What is a tracking signal and what threshold do you use?',
    a: `<p><strong>The running sum of forecast errors divided by the MAD: TS = Σ(F − A) ÷ MAD. It measures bias in units of typical error, so it is comparable across items. Random error keeps it near zero; a persistent over- or under-forecast makes it drift. A common alarm is |TS| > 4 (general practice; some teams use 3 to 6 depending on how many alerts they can handle).</strong></p>
<ul>
<li><strong>Sign:</strong> with error = F − A, a negative TS means under-forecasting, a positive one over-forecasting.</li>
<li><strong>Consistency, not size:</strong> a small error that is always on the same side produces a high TS.</li>
<li><strong>Threshold choice:</strong> lower flags more series; set it to what the team can review, and rank flagged series by volume impact.</li>
</ul>
<p><strong>Example (this module):</strong></p>
<table>
<tr><th>Series</th><th>Tracking signal</th><th>Reading</th></tr>
<tr><td>CITY-BIKE @ DC-NORTH</td><td>−7.6</td><td>Small errors, but almost always under</td></tr>
<tr><td>E-KIT @ DC-SOUTH</td><td>−7.2</td><td>A flat model trailing a launch ramp</td></tr>
<tr><td>HELMET @ DC-NORTH</td><td>0.6</td><td>Noise, no bias</td></tr>
</table>
<p><strong>Key takeaway:</strong> TS flags consistency, not size, which is why flagged series are then ranked by volume impact.</p>`,
    tip: 'Point out that TS flags consistency, not size, which is why you rank by volume impact.' },
  { q: 'What is collaborative demand planning, and what is sell-out data used for?',
    a: `<p><strong>Working the forecast with partners (key customers, distributors, retailers) and internal functions, sharing forecasts and signals rather than only orders. Sell-out data, the customer's sales to end consumers such as point-of-sale, is the closest signal to true demand; comparing it with sell-in and the customer's own forecast shows channel stock building up or running down before it hits orders.</strong></p>
<ul>
<li><strong>Sell-in:</strong> our shipments to the customer.</li>
<li><strong>Sell-out:</strong> the customer's sales to consumers.</li>
<li><strong>The identity:</strong> sell-in − sell-out = change in channel inventory.</li>
<li><strong>Triangulation:</strong> compare sell-in, sell-out and the customer's forecast (often received by EDI).</li>
<li><strong>In o9 (DP Product Guide):</strong> Collaborative Demand Planning, Sell Out Planning and EDI Triangulation are listed as capabilities, without their mechanics.</li>
</ul>
<p><strong>Example (this module):</strong> the retailer took <strong>196</strong> more units than it sold, so its stock rose to <strong>496</strong>, about <strong>4.9</strong> weeks of cover at a recent sell-out of <strong>101</strong> a week. Its own forecast for the next four weeks runs <strong>36%</strong> above consumer demand. Triangulation says: expect orders to fall while the stock is worked off, whatever the customer's forecast says. Forecast sell-out, then derive sell-in from it and the target stock.</p>
<p><strong>Key takeaway:</strong> sell-in − sell-out = change in channel inventory; that identity is the core of any sell-out argument.</p>`,
    tip: 'Give the identity: sell-in − sell-out = change in channel inventory. It is the core of any sell-out argument.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · o9 DP Platform',
    title: 'Collaboration & Exceptions',
    subtitle: 'The consensus review is run by exception. Build an exception inbox from the engine’s real results — bias, accuracy drops, unreasonable forecasts, overrides that destroy value — rank it by volume impact and work it with recommended actions.',
    tabs: [
      { id: 'live', label: '🚨 Exception inbox' },
      { id: 'rules', label: '📐 Exception rules & actions', content: rulesTab() },
      { id: 'collab', label: '🤝 Collaboration, sell-out & EDI', content: collabTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

const LIST = { x: 14, y: 44, w: 420, rowH: 26, rows: 14 };

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const FILTERS = [{ value: 'all', label: 'All exception types' }, ...Object.entries(TYPES).map(([k, v]) => ({ value: k, label: v.label }))];
  tab.innerHTML = canvasBlock({
    id: 'exc',
    height: 560,
    caption: 'Left: the exception inbox — one row per exception the rules raise on the engine’s 11 forecast-level series, ranked by <b>volume impact</b> (units per month at stake; the bar). Right: the selected exception — the last 12 months of actuals (white) against the lag-1 forecasts the planner saw (violet dashed), the engine’s statistical forecast (teal) and consensus (blue) for next year, the numbers behind the rule and the recommended action. Bottom: impact by exception type. <b>Click</b> a row to select it.',
    controls: slider('exc-ts', 'Tracking-signal limit ±', 2, 8, 0.5, 4) + slider('exc-drop', 'Accuracy drop (pts) >', 1, 10, 1, 3) + slider('exc-band', 'Reasonability band ±%', 10, 60, 5, 25),
    controls2: select('exc-filter', '', FILTERS, 'all') + button('exc-prev', '▲ Previous') + button('exc-next', 'Next ▼') + button('exc-resolve', '✔ Resolve selected') + button('exc-reset', '⟲ Reopen all'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each rule reads real engine output. <strong>Bias</strong> uses the lag-1 forecasts the engine's winning model would have produced each month (refit on the history before it) against what happened. <strong>Accuracy drop</strong> compares the last 3 months' WMAPE with the 9 before. <strong>Reasonability</strong> compares next year's statistical forecast with last year's actuals. <strong>Negative FVA</strong> flags a consensus that scored worse than the statistical forecast. <strong>Consensus vs stat</strong> flags a large gap between the two numbers for next year.</p>
    <p>Impact puts every rule in the same currency — units per month — so the inbox ranks a small spare part below a big bike even when its percentage error is huge. Loosen a threshold and the inbox floods; tighten it and real problems slip through. Resolve exceptions to watch the remaining impact fall.</p>
    <p><strong>Interview angle:</strong> management by exception is the only way a planning team covers thousands of series. The skill is choosing rules that catch different failures, ranking by impact, and attaching an action.</p>`);

  const canvas = tab.querySelector('#exc-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const N = run.history;
  const $ = s => tab.querySelector(s);
  let th = { ...DEFAULTS }, filter = 'all', resolved = new Set(), sel = 0, scrollAt = 0, hover = null, all = [], list = [];
  const id = e => `${e.key}|${e.type}`;

  function rebuild() {
    all = buildExceptions(run, th);
    list = all.filter(e => (filter === 'all' || e.type === filter) && !resolved.has(id(e)));
    sel = Math.min(sel, Math.max(0, list.length - 1));
    if (sel < scrollAt) scrollAt = sel;
    if (sel >= scrollAt + LIST.rows) scrollAt = sel - LIST.rows + 1;
    scrollAt = Math.max(0, Math.min(scrollAt, Math.max(0, list.length - LIST.rows)));
  }

  function wrap(text, maxW) {
    const words = text.split(' '), out = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
    if (cur) out.push(cur);
    return out;
  }

  function draw() {
    clear(ctx);
    const maxImp = Math.max(1, ...all.map(e => e.impact));
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui';
    ctx.fillText(`Inbox — ${list.length} open${resolved.size ? `, ${resolved.size} resolved` : ''}`, LIST.x, 14);
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
    ['#', 'Series', 'Exception', 'Signal', 'Impact (units / mo)'].forEach((h, i) => ctx.fillText(h, LIST.x + [4, 22, 160, 254, 318][i], 34));
    if (!list.length) { ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui'; ctx.fillText('No open exceptions under these thresholds.', LIST.x + 10, LIST.y + 30); }
    list.slice(scrollAt, scrollAt + LIST.rows).forEach((e, j) => {
      const i = scrollAt + j, y = LIST.y + j * LIST.rowH, ty = TYPES[e.type];
      ctx.fillStyle = i === sel ? 'rgba(226,232,240,0.10)' : i === hover ? 'rgba(226,232,240,0.05)' : (j % 2 ? 'rgba(255,255,255,0.015)' : 'transparent');
      ctx.fillRect(LIST.x, y, LIST.w, LIST.rowH - 2);
      ctx.fillStyle = ty.color; ctx.fillRect(LIST.x, y, 3, LIST.rowH - 2);
      const cy = y + (LIST.rowH - 2) / 2;
      ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted; ctx.fillText(String(i + 1), LIST.x + 6, cy);
      ctx.font = (i === sel ? 'bold ' : '') + '10px system-ui'; ctx.fillStyle = DPV.text; ctx.fillText(e.key, LIST.x + 22, cy);
      ctx.font = '10px system-ui'; ctx.fillStyle = ty.color; ctx.fillText(ty.label, LIST.x + 160, cy);
      ctx.fillStyle = DPV.text; ctx.fillText(e.metric, LIST.x + 254, cy);
      const bw = 70 * e.impact / maxImp;
      ctx.fillStyle = ty.color; ctx.globalAlpha = 0.7; ctx.fillRect(LIST.x + 318, cy - 4, bw, 8); ctx.globalAlpha = 1;
      ctx.fillStyle = DPV.text; ctx.font = '9px system-ui'; ctx.fillText(fmt(e.impact, 1), LIST.x + 322 + bw, cy);
    });
    if (list.length > LIST.rows) {
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui';
      ctx.fillText(`rows ${scrollAt + 1}–${Math.min(list.length, scrollAt + LIST.rows)} of ${list.length} · ▲ ▼ to move`, LIST.x + 4, LIST.y + LIST.rows * LIST.rowH + 6);
    }
    drawTypeBars();
    drawDetail();
  }

  function drawTypeBars() {
    const y = 448, x = LIST.x, w = LIST.w;
    const open = all.filter(e => !resolved.has(id(e)));
    const tot = sum(all.map(e => e.impact)) || 1;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Open impact by exception type (bar = all raised)', x, y);
    Object.entries(TYPES).forEach(([k, ty], i) => {
      const yy = y + 16 + i * 17;
      const raised = sum(all.filter(e => e.type === k).map(e => e.impact)), op = sum(open.filter(e => e.type === k).map(e => e.impact));
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.fillText(`${ty.label} (${all.filter(e => e.type === k).length})`, x, yy);
      ctx.fillStyle = DPV.grid; ctx.fillRect(x + 130, yy - 5, (w - 190) * raised / tot, 10);
      ctx.fillStyle = ty.color; ctx.globalAlpha = 0.8; ctx.fillRect(x + 130, yy - 5, (w - 190) * op / tot, 10); ctx.globalAlpha = 1;
      ctx.fillStyle = DPV.text; ctx.fillText(fmt(op, 1), x + 134 + (w - 190) * raised / tot, yy);
    });
  }

  function drawDetail() {
    const x = 452, w = 354;
    ctx.fillStyle = DPV.panel; ctx.fillRect(x - 8, 6, w + 14, canvas.height - 12);
    const e = list[sel];
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (!e) { ctx.fillStyle = DPV.muted; ctx.font = '11px system-ui'; ctx.fillText('Select an exception', x, 30); return; }
    const c = e.checks, g = run.groups.find(q => q.key === e.key), ty = TYPES[e.type];
    ctx.fillStyle = DPV.text; ctx.font = 'bold 12px system-ui'; ctx.fillText(e.key, x, 22);
    ctx.fillStyle = ty.color; ctx.font = 'bold 10px system-ui'; ctx.fillText(`${ty.label} · ${e.metric} · impact ${fmt(e.impact, 1)} units/mo`, x, 37);
    drawLegend(ctx, x, 52, [{ label: 'Actual', color: DPV.actual }, { label: 'Lag-1 fcst', color: DPV.fitted, dash: [4, 3] }, { label: 'Stat', color: DPV.forecast }, { label: 'Consensus', color: DPV.cleansed }], { gap: 10, font: '9px system-ui' });
    const from = N - 12;
    drawLineChart(ctx, { x: x + 30, y: 64, w: w - 34, h: 170 }, {
      labels: run.labels.slice(from, N + run.horizon), yMin: 0, ticks: 4, labelEvery: 4,
      series: [
        { values: c.A, color: DPV.actual, width: 1.6, dots: true },
        { values: c.F, color: DPV.fitted, dash: [4, 3], width: 1.6 },
        { values: g.forecast, from: 12, color: DPV.forecast, width: 2 },
        { values: g.consensus, from: 12, color: DPV.cleansed, width: 1.6 },
      ],
      windows: [{ from: 12, to: 23, color: DPV.forecast, alpha: 0.06, label: 'next year' }, ...(e.type === 'accuracy' ? [{ from: 9, to: 11, color: DPV.warn, alpha: 0.12, label: 'last 3' }] : [])],
    });
    const rows = [
      ['Segment', `${g.segment} · model ${c.model}`],
      ['Tracking signal (12 mo, lag 1)', `${c.ts.toFixed(2)}  ·  mean error ${c.meanErr >= 0 ? '+' : ''}${fmt(c.meanErr, 1)} /mo`],
      ['WMAPE prior 9 → last 3 months', `${pct(c.w9)} → ${pct(c.w3)}`],
      ['Next 12 vs last 12 months', `${fmt(c.next12, 0)} vs ${fmt(c.last12, 0)}  (${c.reason >= 0 ? '+' : ''}${pct(c.reason)})`],
      ['Consensus vs stat, next 12', `${fmt(c.cons12, 0)} vs ${fmt(c.next12, 0)}  (${c.gap >= 0 ? '+' : ''}${pct(c.gap)})`],
      ['FVA consensus − stat (WMAPE)', Number.isFinite(c.fvaDelta) ? `${c.fvaDelta >= 0 ? '+' : ''}${(c.fvaDelta * 100).toFixed(1)} pts ${c.fvaDelta > 0 ? '(worse)' : '(better)'}` : '—'],
    ];
    let y = 270;
    ctx.font = '9.5px system-ui';
    for (const [k, v] of rows) { ctx.fillStyle = DPV.muted; ctx.fillText(k, x, y); ctx.fillStyle = DPV.text; ctx.fillText(v, x + 160, y); y += 15; }
    y += 10;
    ctx.fillStyle = C.green; ctx.font = 'bold 10px system-ui'; ctx.fillText('Recommended action', x, y); y += 15;
    ctx.fillStyle = DPV.text; ctx.font = '10px system-ui';
    for (const l of wrap(e.action, w - 4).slice(0, 7)) { ctx.fillText(l, x, y); y += 14; }
  }

  function status() {
    const h = hover != null ? list[hover] : list[sel];
    $('#exc-status').textContent = h ? `#${(hover ?? sel) + 1} ${h.key} — ${TYPES[h.type].label}: ${h.metric}, ${fmt(h.impact, 1)} units/month at stake` : 'Inbox empty';
    $('#exc-ts-val').textContent = th.tsLimit.toFixed(1); $('#exc-drop-val').textContent = Math.round(th.dropPts * 100); $('#exc-band-val').textContent = Math.round(th.band * 100);
  }
  function ledger() {
    const open = all.filter(e => !resolved.has(id(e)));
    const seriesHit = new Set(open.map(e => e.key)).size;
    $('#exc-ledger').innerHTML = cards([
      { color: C.red, title: 'Inbox size', body: `<b>${all.length}</b> exceptions raised on <b>${new Set(all.map(e => e.key)).size}</b> of ${run.groups.length} series; <b>${open.length}</b> still open on ${seriesHit} series.` },
      { color: C.amber, title: 'Pareto', body: `The top 20% of exceptions hold <b>${pct(paretoShare(all), 0)}</b> of the total impact — work the inbox from the top.` },
      { color: C.green, title: 'Resolved so far', body: `${resolved.size} exception${resolved.size === 1 ? '' : 's'}, <b>${fmt(sum(all.filter(e => resolved.has(id(e))).map(e => e.impact)), 1)}</b> of ${fmt(sum(all.map(e => e.impact)), 1)} units/month of impact.` },
    ]);
  }
  function refresh() { rebuild(); draw(); status(); ledger(); }

  $('#exc-ts').addEventListener('input', e => { th.tsLimit = +e.target.value; refresh(); });
  $('#exc-drop').addEventListener('input', e => { th.dropPts = +e.target.value / 100; refresh(); });
  $('#exc-band').addEventListener('input', e => { th.band = +e.target.value / 100; refresh(); });
  $('#exc-filter').addEventListener('change', e => { filter = e.target.value; sel = 0; scrollAt = 0; refresh(); });
  $('#exc-prev').addEventListener('click', () => { sel = Math.max(0, sel - 1); refresh(); });
  $('#exc-next').addEventListener('click', () => { sel = Math.min(list.length - 1, sel + 1); refresh(); });
  $('#exc-resolve').addEventListener('click', () => { if (list[sel]) resolved.add(id(list[sel])); refresh(); });
  $('#exc-reset').addEventListener('click', () => { resolved = new Set(); refresh(); });
  const rowAt = p => {
    if (p.x < LIST.x || p.x > LIST.x + LIST.w) return null;
    const j = Math.floor((p.y - LIST.y) / LIST.rowH);
    return j >= 0 && j < LIST.rows && scrollAt + j < list.length ? scrollAt + j : null;
  };
  canvas.addEventListener('mousemove', e => { const i = rowAt(canvasPoint(canvas, e)); if (i !== hover) { hover = i; draw(); status(); } });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); status(); });
  canvas.addEventListener('click', e => { const i = rowAt(canvasPoint(canvas, e)); if (i != null) { sel = i; refresh(); } });
  refresh();
  return null;
}

// ── theory ──────────────────────────────────────────────────────────────────
function rulesTab() {
  const f = FACTS();
  const names = k => (f.byType[k].length ? f.byType[k].join(', ') : 'none');
  return scroll(
    section('The five rules, and what each catches', `At the default thresholds the engine’s results raise ${f.total} exceptions on ${f.seriesWith} of ${f.series} series.`,
      table(['Rule', 'Test (default)', 'Impact, units / month', 'Raised on'], [
        ['Persistent bias', '|tracking signal| of the last 12 lag-1 forecasts > 4', '|mean error|', names('bias')],
        ['Accuracy drop', 'WMAPE of the last 3 months − WMAPE of the 9 before > 3 pts', 'Δ WMAPE × average monthly volume', names('accuracy')],
        ['Reasonability', '|next 12 months stat ÷ last 12 months actual − 1| > 25%', '|next 12 − last 12| ÷ 12', names('reasonability')],
        ['Negative FVA', 'consensus WMAPE − stat WMAPE > 1 pt (FVA window)', 'Δ WMAPE × average monthly volume', names('fva')],
        ['Consensus vs stat', '|consensus ÷ stat − 1| over the horizon > 5%', '|consensus − stat| ÷ 12', names('compare')],
      ])) +
    section('Reading the results', 'Computed from the engine now.',
      cards([
        { color: C.red, title: 'Consistency, not size', body: `CITY-BIKE @ DC-NORTH has a tracking signal of <b>${f.cityTs.toFixed(1)}</b>: its errors are small but almost always on the same side. HELMET @ DC-NORTH sits at ${f.helmetTs.toFixed(1)} — noise, no bias.` },
        { color: C.amber, title: 'The new product', body: `E-KIT @ DC-SOUTH: TS <b>${f.ekitTs.toFixed(1)}</b>. A flat model on a launch ramp under-forecasts every month — the action is a launch curve, not re-tuning (see <a href="#dp-npi-promo">NPI, Promotions & Events</a>).` },
        { color: C.violet, title: 'Reasonability', body: `E-BIKE @ DC-SOUTH: next year is <b>${f.ebikeReason >= 0 ? '+' : ''}${pct(f.ebikeReason, 0)}</b> on last year. A trend extrapolated a year ahead deserves a human check — growth may be real, but supply has to agree.` },
        { color: C.blue, title: 'Double counting', body: `KIDS-BIKE @ DC-NORTH consensus is <b>${f.kidsGap >= 0 ? '+' : ''}${pct(f.kidsGap)}</b> vs stat: the marketing stream adds a promo lift to a causal model that already knows the promo calendar.` },
      ])) +
    section('Thresholds set the workload', 'Same engine results, different rules.',
      table(['Setting', 'Exceptions raised'], [
        ['Strict (TS 8, drop 10 pts, band 60%, FVA 5 pts, gap 10%)', String(f.strict)],
        ['Default', String(f.total)],
        ['Loose tracking signal (TS 2)', String(f.loose)],
      ]) + prose(`<p>Rank by impact and the top 20% of the default inbox carries <b>${pct(f.pareto, 0)}</b> of the total units at stake. Top of the list: <b>${f.top ? `${f.top.key} — ${TYPES[f.top.type].label}, ${fmt(f.top.impact, 1)} units/month` : '—'}</b>.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['“Flag every series with MAPE above 30%.”', 'Percentage rules flood the inbox with small, noisy items. Rank by volume impact.'],
        ['“A high tracking signal means a big error.”', 'It means a consistent one. Small consistent bias is worth fixing because it is easy to fix.'],
        ['“Exceptions are for the statistical forecast.”', 'Overrides and inputs need them too — negative FVA is an exception on people, not models.'],
        ['“Resolve = override the number.”', 'Often the right action is structural: change a rule, a model family, an input weight, a master-data mapping.'],
      ])) +
    section('In o9 — map level', 'What the Guide lists; not how it works.',
      prose('<p>Collaborative Demand Planning lists <b>Intelligent Exceptions with System Recommended Actions</b>, <b>Forecast Comparison</b>, <b>Over/Under</b>, <b>Common Lag Modeling</b>, <b>Post-Game Analysis</b> and <b>Forecast Value Add</b>; the stat block lists <b>Forecast Reasonability</b>, <b>Stat Rule Evaluation</b> and <b>Violations Percentage by Volume</b>; the Retail flow lists <b>Forecast Exceptions</b>. The Guide names them but does not document their rules, thresholds or screens — the rules above are ours, built to teach the concept on this tool’s engine.</p>'))
  );
}

function collabTab() {
  const f = FACTS();
  const ex = EDI_EXAMPLE;
  const tri = triangulate(ex);
  return scroll(
    section('Collaborative demand planning', 'Working one number with the people who know things the history does not.',
      table(['Partner', 'What they contribute', 'Watch out for'], [
        ['Sales / key accounts', 'Customer plans, deals, listings and delistings', 'Optimism bias — measure their FVA'],
        ['Marketing', 'Promotion calendar, campaigns, launches', 'Lift counted twice if the model already has the driver'],
        ['Customers (retailers, distributors)', 'Their sell-out, stock and own forecast, often by EDI', 'Their forecast is of their orders, shaped by their stock policy'],
        ['Finance', 'Budget and price plans', 'Targets dressed up as forecasts'],
      ])) +
    section('Sell-in, sell-out and EDI triangulation (illustrative)', 'A retailer of CITY-BIKE over six weeks — invented numbers.',
      table(['Week', ...ex.sellIn.map((_, i) => String(i + 1))], [
        ['Sell-in (our shipments)', ...ex.sellIn.map(String)],
        ['Sell-out (retailer POS)', ...ex.sellOut.map(String)],
        ['Channel inventory (start ' + ex.startInv + ')', ...tri.inv.map(String)],
        ['Weeks of cover', ...tri.cover.map(v => v.toFixed(1))],
      ]) +
      prose(`<p>Sell-in − sell-out = change in channel stock. Here the retailer took <b>${f.tri.buildUp}</b> more units than it sold, so its stock rose to <b>${f.tri.lastInv}</b> — <b>${f.tri.lastCover.toFixed(1)}</b> weeks of cover at the recent sell-out of ${fmt(f.tri.avgOut, 1)} a week. Its own forecast for the next four weeks (${ex.customerFcst.join(', ')}) runs <b>${pct(f.tri.fcstVsOut, 0)}</b> above consumer demand. Triangulating the three signals says: expect orders to <em>fall</em> while the stock is worked off, whatever the customer forecast says. Forecast sell-out, then derive sell-in from it and the stock target.</p>`)) +
    section('In o9 — map level', 'Named in the Guide, not documented.',
      cards([
        { color: C.amber, title: 'Sell Out Planning', body: 'A block of its own, with <b>EDI Triangulation</b> listed under it. The concept above is the standard reading of the term.' },
        { color: C.violet, title: 'Collaborative Demand Planning', body: 'Lists forecast comparison, common lag modelling, post-game analysis, FVA, intelligent exceptions, over/under, consensus creation, UOM capabilities, attach rate, consensus kit (BOM), item & location split, week-to-week consensus rollover, bulk upload and business segmentation in CDP.' },
        { color: C.blue, title: 'Where this tool teaches the rest', body: '<a href="#dp-consensus">Weighted Consensus</a>, <a href="#dp-fva">Forecast Value Added</a>, <a href="#dp-lag-accuracy">Lag & Forecast Versions</a>, <a href="#dp-judgment">Overrides & Stakeholders</a>.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['“The customer’s forecast is their demand.”', 'It is their order plan, including their stock decisions. Sell-out is closer to demand.'],
        ['“More collaboration inputs = better forecast.”', 'Only inputs with positive FVA. Measure each stream and weight it by its track record.'],
        ['“Over/under is just bias.”', 'The Guide lists Over/Under separately from FVA and exceptions without defining it; in planning practice over/under compares one number against another (forecast vs actual, consensus vs stat) by direction — say what you compare.'],
      ]))
  );
}
