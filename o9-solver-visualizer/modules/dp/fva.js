// dp/fva.js — Forecast Value Added (Accuracy & Best Fit).
// Canvas: the error (WMAPE, lag 1, last 12 months) of each step of the
// forecasting process — naïve, the statistical forecast, the sales input, the
// marketing input and the weighted consensus — rebuilt from exactly the
// inputs the engine used (dp-engine step 8, checked in the tests). Green steps
// lower the error versus their reference, red steps raise it. The consensus
// weights are yours to change.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawBars, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { atLag, fva, plannerInputs, weightedConsensus, weightsFromAccuracy } from '../../sim/dp/consensus.js';
import { engineVersions } from './lag-accuracy.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const STEP_LABEL = { naive: 'Naïve', stat: 'Statistical', sales: 'Sales input', marketing: 'Marketing input', consensus: 'Consensus' };
// What each step is compared with. Sales and marketing each adjust the stat forecast.
export const REFERENCE = { stat: 'naive', sales: 'stat', marketing: 'stat', consensus: 'stat' };

/** The engine's FVA inputs for one group: actuals, naïve, lag-1 stat and the two planner streams. */
export function fvaInputs(g, run = getRun()) {
  const e = engineVersions(g, run);
  const targets = [];
  for (let t = e.first; t < e.y.length; t++) if (atLag(e.vers, t, 1) != null) targets.push(t);
  const actual = targets.map(t => e.actual[t]), naive = targets.map(t => e.y[t - 1]), stat = targets.map(t => atLag(e.vers, t, 1));
  const inputs = plannerInputs(stat, { promo: g.drivers.promo, offset: g.offset + targets[0], seed: 11 + run.groups.indexOf(g) });
  return { targets, labels: targets.map(t => run.labels[g.offset + t]), actual, naive, stat, ...inputs, volume: g.cleansed.reduce((a, b) => a + b, 0) };
}

/** Score the five steps for given consensus weights (or 'accuracy' = ∝ 1 / WMAPE on the same window). */
export function steps(inp, weights) {
  const streams = { stat: inp.stat, sales: inp.sales, marketing: inp.marketing };
  const w = weights === 'accuracy' ? weightsFromAccuracy(streams, inp.actual).weights : weights;
  const cons = weightedConsensus(streams, w);
  const rows = fva(inp.actual, ['naive', 'stat', 'sales', 'marketing'].map(name => ({ name, forecast: inp[name] })).concat([{ name: 'consensus', forecast: cons.forecast }]));
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  return { rows: rows.map(r => ({ ...r, ref: REFERENCE[r.name] || null, fva: REFERENCE[r.name] ? by[REFERENCE[r.name]].wmape - r.wmape : 0 })), weights: cons.weights, consensus: cons.forecast };
}

/** Volume-weighted average WMAPE per step across groups (the engine KPI's weighting). */
export function portfolio(list, weights) {
  const all = list.map(inp => ({ inp, s: steps(inp, weights) }));
  const W = all.reduce((a, x) => a + x.inp.volume, 0);
  const names = ['naive', 'stat', 'sales', 'marketing', 'consensus'];
  const wm = Object.fromEntries(names.map(n => [n, all.reduce((a, x) => a + x.s.rows.find(r => r.name === n).wmape * x.inp.volume, 0) / W]));
  return { all, rows: names.map(n => ({ name: n, wmape: wm[n], ref: REFERENCE[n] || null, fva: REFERENCE[n] ? wm[REFERENCE[n]] - wm[n] : 0 })) };
}

const DEFAULT_W = () => ({ ...getRun().config.consensusWeights });

export function FACTS(run = getRun()) {
  const G = run.groups.filter(g => g.fva);
  const list = G.map(g => ({ key: g.key, ...fvaInputs(g, run) }));
  const p = portfolio(list, run.config.consensusWeights);
  const one = key => steps(list.find(x => x.key === key), run.config.consensusWeights).rows;
  const r = key => Object.fromEntries(one(key).map(x => [x.name, x.wmape]));
  const salesWorse = list.filter(x => { const q = r(x.key); return q.sales > q.stat; }).map(x => x.key);
  const consBetter = list.filter(x => { const q = r(x.key); return q.consensus < q.stat; }).map(x => x.key);
  const statOnly = portfolio(list, { stat: 1, sales: 0, marketing: 0 });
  const noSales = portfolio(list, { stat: 0.5, sales: 0, marketing: 0.5 });
  const acc = portfolio(list, 'accuracy');
  const kids = r('KIDS-BIKE@DC-NORTH'), spare = r('SPARE-WHEEL@DC-NORTH'), cityN = r('CITY-BIKE@DC-NORTH');
  return {
    n: list.length, window: G[0].fvaWindow,
    statVsNaive: p.rows[1].fva, consVsStat: p.rows[4].fva, salesVsStat: p.rows[2].fva, mktVsStat: p.rows[3].fva,
    pStat: p.rows[1].wmape, pCons: p.rows[4].wmape, pNaive: p.rows[0].wmape,
    kpiConsVsStat: run.kpi.consensusVsStat, kpiStatVsNaive: run.kpi.statVsNaive,
    salesWorse, consBetter,
    noSalesVsStat: noSales.rows[4].fva, accVsStat: acc.rows[4].fva, statOnlyVsStat: statOnly.rows[4].fva,
    kidsStat: kids.stat, kidsMkt: kids.marketing, kidsWinner: run.groups.find(g => g.key === 'KIDS-BIKE@DC-NORTH').winner.name,
    spareNaive: spare.naive, spareStat: spare.stat,
    cityNStat: cityN.stat, cityNCons: cityN.consensus,
  };
}

export const IQ = [
  { q: 'What is Forecast Value Added and how do you calculate it?',
    a: `<p><strong>FVA asks whether each step of the forecasting process makes the forecast better or worse. Record the forecast at every step, score each against the same actuals with the same metric at the same lag, and compare each step with the one before it.</strong></p>
<ol>
<li><strong>Record every touch point:</strong> naïve baseline, statistical forecast, each override (sales, marketing), the final consensus.</li>
<li><strong>Score them the same way:</strong> same actuals, same metric (for example WMAPE), same lag.</li>
<li><strong>Compute FVA:</strong> error of the previous step − error of this step. Positive means the step added value; negative means it made the forecast worse.</li>
</ol>
<ul>
<li><strong>The naïve benchmark:</strong> it costs nothing. If the statistical forecast cannot beat it, the models are not earning their keep.</li>
<li><strong>Overrides:</strong> if an override cannot beat the statistical forecast, that step is wasted effort.</li>
</ul>
<p><strong>Example (this module: 11 series, volume-weighted, lag 1, Jan–Dec Y3):</strong></p>
<table>
<tr><th>Step</th><th>WMAPE</th><th>FVA vs previous</th></tr>
<tr><td>Naïve</td><td>17.0%</td><td>—</td></tr>
<tr><td>Statistical</td><td>8.0%</td><td>+8.9 pts vs naïve</td></tr>
<tr><td>Consensus (stat 50%, sales 25%, marketing 25%)</td><td>8.5%</td><td>−0.44 pts vs stat</td></tr>
</table>
<p><strong>Key takeaway:</strong> same actuals, same metric, same lag, with naïve as the free benchmark.</p>`,
    tip: 'Always mention the naïve baseline and "same actuals, same metric, same lag".' },
  { q: 'Your FVA report shows consensus is slightly worse than the statistical forecast. What do you do?',
    a: `<p><strong>First check that it is real, then break it down by input and by segment, and act on the inputs with negative FVA rather than on the whole process. The goal is not to remove people but to direct their effort where it pays.</strong></p>
<ol>
<li><strong>Is it real?</strong> Enough months, the right lag, the right metric for each segment.</li>
<li><strong>Break it down:</strong> by input (sales, marketing) and by segment. A small overall number can hide one input adding value on a few items and another adding bias everywhere.</li>
<li><strong>Act on the inputs:</strong> feed back each input's bias, reduce its weight, or limit it to the items and events where it has shown value (launches, promotions, known customer events).</li>
<li><strong>Keep measuring:</strong> every cycle.</li>
</ol>
<p><strong>Example (this module's engine data):</strong></p>
<ul>
<li><strong>Overall:</strong> consensus is <strong>−0.44</strong> pts against the statistical forecast, but better on <strong>5</strong> of 11 series (on CITY-BIKE @ DC-NORTH, 5.9% against 7.1%).</li>
<li><strong>Sales input:</strong> <strong>−5.5</strong> pts, worse on <strong>10 of 11</strong> series: optimistic.</li>
<li><strong>Marketing input:</strong> <strong>−1.8</strong> pts. On KIDS-BIKE @ DC-NORTH, whose causal model already includes the promotion calendar, marketing counts the promotion lift twice: 7.8% → 12.2%.</li>
<li><strong>Dropping the sales input</strong> (stat 50%, marketing 50%) still gives <strong>−0.52</strong> pts: the problem is not only one input.</li>
</ul>
<p><strong>Key takeaway:</strong> measure by step and by segment, and focus human input where its FVA is positive.</p>`,
    tip: 'Say "measure by step and by segment" and "focus overrides where FVA is positive": that is the mature answer.' },
  { q: 'How does FVA measure the value of market intelligence?',
    a: `<p><strong>Market intelligence, what sales and marketing know about promotions, competitors, customers and launches, enters the forecast as adjustments to the statistical forecast. FVA compares the forecast after those adjustments with the statistical forecast alone, over the same periods: if accuracy improves, the intelligence added value.</strong></p>
<ul>
<li><strong>Keep the layers separate:</strong> the statistical forecast and each adjustment must be stored, or there is nothing to compare.</li>
<li><strong>Compare after the actuals arrive:</strong> the course lists post-game analysis among the demand planning use cases; this is where FVA is computed.</li>
<li><strong>Negative FVA is possible:</strong> an adjustment that does not improve accuracy is noise or bias, and can be dropped or limited.</li>
<li><strong>Separate reports:</strong> the course says accuracy reports must distinguish the quality of statistical forecasts from that of judgmental inputs.</li>
</ul>
<p><strong>Example (this module):</strong> the marketing input should add value for promotions, yet on KIDS-BIKE @ DC-NORTH it worsens WMAPE from <strong>7.8%</strong> to <strong>12.2%</strong>, because the statistical model already reads the promotion calendar. FVA turns "marketing knows the promotions" into evidence about where that knowledge is already in the model.</p>
<p><strong>Key takeaway:</strong> FVA turns opinions about whose number is better into evidence, input by input.</p>`,
    tip: 'Use the phrase "post-game analysis" and point out that FVA can be negative.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Accuracy & Best Fit',
    title: 'Forecast Value Added',
    subtitle: 'Every touch on a forecast costs time. FVA checks whether it also made the forecast better: score each step against the same actuals and compare it with the step before. Green adds value, red destroys it.',
    tabs: [
      { id: 'live', label: '➕ The FVA step chart' },
      { id: 'how', label: '🧮 Computing FVA', content: howTab() },
      { id: 'use', label: '🏟️ Post-game analysis', content: useTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const G = run.groups.filter(g => g.fva);
  const list = G.map(g => ({ key: g.key, ...fvaInputs(g, run) }));
  const opts = [{ value: 'ALL', label: 'All series (volume-weighted)' }, ...list.map(x => ({ value: x.key, label: x.key.replace('@', ' @ ') }))];
  const dw = DEFAULT_W();
  tab.innerHTML = canvasBlock({
    id: 'fva',
    height: 500,
    caption: 'Top: the error (WMAPE of the lag-1 forecast over the last 12 months) of each process step. Each bar is coloured against its reference — stat against naïve; sales, marketing and consensus against stat — <b style="color:#10B981">green</b> when it lowers the error, <b style="color:#F87171">red</b> when it raises it; the label above is the FVA in points. Bottom: for one series, the monthly numbers behind it; for all series, the consensus-vs-stat FVA of each series. The sales and marketing inputs are simulated (sales is optimistic by design; marketing knows the promotion calendar).',
    controls: select('fva-series', 'Series', opts, 'ALL') + slider('fva-ws', 'Stat weight', 0, 1, 0.05, dw.stat) + slider('fva-wsa', 'Sales weight', 0, 1, 0.05, dw.sales) + slider('fva-wm', 'Marketing weight', 0, 1, 0.05, dw.marketing),
    controls2: button('fva-def', `Engine default (${dw.stat} / ${dw.sales} / ${dw.marketing})`) + button('fva-acc', 'Weights by track record') + button('fva-nosales', 'Drop the sales input') + button('fva-stat', 'Stat only'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Read the chart left to right as the forecast travels through the process. The <strong>statistical forecast</strong> is the big win over the naïve baseline almost everywhere. The <strong>sales input</strong> (optimistic by about 12%) is red on most series: it adds bias. The <strong>marketing input</strong> knows the promotion calendar — but on KIDS-BIKE, whose causal model already includes the promotions, adding the lift again double-counts and it destroys value. The <strong>consensus</strong> blends the three with the weights you set.</p>
    <p>With the engine's default weights the consensus ends up <em>slightly worse</em> than the statistical forecast overall. That is an honest result, not a bug: blending in a biased input costs accuracy unless the input carries information the model lacks. Try "Drop the sales input": on its own it does not rescue the consensus here, because marketing's double-counted promotion lift then gets more weight. "Stat only" is, by definition, zero FVA.</p>
    <p><strong>Interview angle:</strong> naïve baseline, same actuals and lag for every step, FVA by step and by segment, and act on the inputs that destroy value.</p>`);

  const canvas = tab.querySelector('#fva-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'ALL', weights = { ...dw }, mode = 'manual', hover = null, geo = null;

  function draw() {
    const W = mode === 'accuracy' ? 'accuracy' : weights;
    const one = key !== 'ALL' ? list.find(x => x.key === key) : null;
    const res = one ? steps(one, W) : portfolio(list, W);
    const rows = res.rows;
    clear(ctx);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const win = one ? G.find(g => g.key === key).fvaWindow : G[0].fvaWindow;
    ctx.fillText(`${one ? key.replace('@', ' @ ') : 'All series, volume-weighted'} · WMAPE of each step, lag 1, ${win.from} – ${win.to}${one ? '' : ' (a few series start later: their model needed more history)'}`, 56, 16);
    const statW = rows.find(r => r.name === 'stat').wmape;
    geo = drawBars(ctx, { x: 56, y: 50, w: 744, h: 180 }, {
      labels: rows.map(r => STEP_LABEL[r.name]), values: rows.map(r => r.wmape), yMin: 0, yFmt: v => pct(v, 0), valueFmt: v => pct(v, 1),
      colorOf: (_, i) => (rows[i].ref == null ? C.slate : rows[i].fva > 1e-9 ? DPV.good : rows[i].fva < -1e-9 ? DPV.bad : C.slate),
      highlight: hover, barRatio: 0.5,
    });
    // reference line at stat and FVA labels
    const ys = geo.yOf(statW);
    ctx.save(); ctx.strokeStyle = DPV.forecast; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(56 + geo.slot, ys); ctx.lineTo(800, ys); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = DPV.forecast; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.fillText('stat error', 798, ys - 4);
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
    rows.forEach((r, i) => {
      if (!r.ref) { ctx.fillStyle = DPV.muted; ctx.fillText('baseline', geo.xOf(i), 40); return; }
      ctx.fillStyle = r.fva > 1e-9 ? DPV.good : r.fva < -1e-9 ? DPV.bad : DPV.muted;
      ctx.fillText(`FVA vs ${STEP_LABEL[r.ref].toLowerCase()}: ${r.fva >= 0 ? '+' : '−'}${(Math.abs(r.fva) * 100).toFixed(1)} pts`, geo.xOf(i), 40);
    });
    ctx.restore();
    // bottom panel
    if (one) {
      const s = res;
      drawLegend(ctx, 56, 290, [
        { label: 'Actual', color: DPV.actual }, { label: 'Statistical (lag 1)', color: DPV.forecast },
        { label: 'Sales', color: C.red, dash: [4, 3] }, { label: 'Marketing', color: C.orange, dash: [2, 3] }, { label: 'Consensus', color: C.green },
      ]);
      drawLineChart(ctx, { x: 56, y: 304, w: 744, h: 160 }, {
        labels: one.labels, yMin: 0,
        series: [
          { values: one.actual, color: DPV.actual, width: 2, dots: true },
          { values: one.stat, color: DPV.forecast, width: 1.6 },
          { values: one.sales, color: C.red, dash: [4, 3], width: 1.3 },
          { values: one.marketing, color: C.orange, dash: [2, 3], width: 1.3 },
          { values: s.consensus, color: C.green, width: 2.2 },
        ],
        markers: one.targets.map((t, i) => (G.find(g => g.key === key).drivers.promo[G.find(g => g.key === key).offset + t] ? { t: i, v: one.actual[i], color: C.orange, shape: 'tri', label: 'promo' } : null)).filter(Boolean),
      });
    } else {
      ctx.fillStyle = DPV.text; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'left';
      ctx.fillText('Consensus vs stat, by series (points of WMAPE; green = consensus better)', 56, 290);
      const per = res.all.map(x => { const r = x.s.rows; return r.find(q => q.name === 'stat').wmape - r.find(q => q.name === 'consensus').wmape; });
      const lim = Math.max(0.02, ...per.map(v => Math.min(0.2, Math.abs(v))));
      drawBars(ctx, { x: 56, y: 306, w: 744, h: 150 }, {
        labels: res.all.map(x => shortKey(x.inp.key)), values: per.map(v => Math.max(-lim, Math.min(lim, v))), yMin: -lim, yMax: lim,
        yFmt: v => (v * 100).toFixed(0), valueFmt: v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1),
        colorOf: v => (v >= 0 ? DPV.good : DPV.bad),
      });
    }
    const w = res.all ? (mode === 'accuracy' ? null : weights) : res.weights;
    const norm = w ? normalised(w) : null;
    $('#fva-ws-val').textContent = weights.stat.toFixed(2);
    $('#fva-wsa-val').textContent = weights.sales.toFixed(2);
    $('#fva-wm-val').textContent = weights.marketing.toFixed(2);
    const r = Object.fromEntries(rows.map(x => [x.name, x]));
    $('#fva-status').textContent = hover != null && rows[hover]
      ? `${STEP_LABEL[rows[hover].name]}: WMAPE ${pct(rows[hover].wmape)}${rows[hover].bias != null ? ` · bias ${rows[hover].bias >= 0 ? '+' : ''}${pct(rows[hover].bias)}` : ''}${rows[hover].ref ? ` · FVA vs ${STEP_LABEL[rows[hover].ref].toLowerCase()} ${rows[hover].fva >= 0 ? '+' : ''}${(rows[hover].fva * 100).toFixed(2)} pts` : ''}`
      : `Consensus weights: ${mode === 'accuracy' ? (one ? fmtW(res.weights) + ' (by track record)' : 'each series by its own track record (∝ 1 / WMAPE)') : fmtW(norm)} · hover a bar`;
    $('#fva-ledger').innerHTML = cards([
      { color: r.stat.fva > 0 ? C.green : C.red, title: 'Stat vs naïve', body: `<b>${r.stat.fva >= 0 ? '+' : ''}${(r.stat.fva * 100).toFixed(1)} pts</b> — ${r.stat.fva > 0 ? 'the models earn their keep.' : 'the statistical forecast does not beat the free naïve forecast here.'}` },
      { color: r.sales.fva > 0 ? C.green : C.red, title: 'Sales input vs stat', body: `<b>${r.sales.fva >= 0 ? '+' : ''}${(r.sales.fva * 100).toFixed(1)} pts</b>${one ? `, bias ${r.sales.bias >= 0 ? '+' : ''}${pct(r.sales.bias)}` : ''} — ${r.sales.fva > 0 ? 'adds value.' : 'optimism costs accuracy.'}` },
      { color: r.marketing.fva > 0 ? C.green : C.red, title: 'Marketing input vs stat', body: `<b>${r.marketing.fva >= 0 ? '+' : ''}${(r.marketing.fva * 100).toFixed(1)} pts</b> — ${r.marketing.fva > 0 ? 'its promotion knowledge helps.' : 'its adjustments do not help here.'}` },
      { color: r.consensus.fva > 0 ? C.green : C.red, title: 'Consensus vs stat', body: `<b>${r.consensus.fva >= 0 ? '+' : ''}${(r.consensus.fva * 100).toFixed(2)} pts</b> (${pct(r.consensus.wmape)} vs ${pct(r.stat.wmape)}) — ${r.consensus.fva > 0 ? 'the consensus process adds value.' : 'the consensus is worse than leaving the statistical forecast alone.'}` },
    ]);
  }

  const sync = () => { $('#fva-ws').value = weights.stat; $('#fva-wsa').value = weights.sales; $('#fva-wm').value = weights.marketing; };
  const setW = w => { weights = { ...w }; mode = 'manual'; sync(); draw(); };
  $('#fva-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#fva-ws').addEventListener('input', e => { weights.stat = +e.target.value; mode = 'manual'; draw(); });
  $('#fva-wsa').addEventListener('input', e => { weights.sales = +e.target.value; mode = 'manual'; draw(); });
  $('#fva-wm').addEventListener('input', e => { weights.marketing = +e.target.value; mode = 'manual'; draw(); });
  $('#fva-def').addEventListener('click', () => setW(DEFAULT_W()));
  $('#fva-nosales').addEventListener('click', () => setW({ stat: 0.5, sales: 0, marketing: 0.5 }));
  $('#fva-stat').addEventListener('click', () => setW({ stat: 1, sales: 0, marketing: 0 }));
  $('#fva-acc').addEventListener('click', () => { mode = 'accuracy'; draw(); });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const i = p.y > 30 && p.y < 250 ? geo.barAt(p.x) : -1;
    const nh = i >= 0 ? i : null; if (nh !== hover) { hover = nh; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

const shortKey = k => { const [item, loc] = k.split('@'); return `${item.replace('-BIKE', '').replace('-WHEEL', '').replace(/^E$/, 'E-BIKE')} ${loc.replace('DC-', '')[0]}`; };
function normalised(w) { const s = w.stat + w.sales + w.marketing; return s ? { stat: w.stat / s, sales: w.sales / s, marketing: w.marketing / s } : { stat: 1 / 3, sales: 1 / 3, marketing: 1 / 3 }; }
const fmtW = w => `stat ${pct(w.stat, 0)} · sales ${pct(w.sales, 0)} · marketing ${pct(w.marketing, 0)}`;

function howTab() {
  const f = FACTS();
  const pts = v => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(2)} pts`;
  return scroll(
    section('The calculation', 'Same actuals, same metric, same lag for every step.',
      table(['Step', 'What it is', 'FVA compares it with'], [
        ['Naïve', 'Last month\'s actual as next month\'s forecast — free, no skill.', '— (the baseline)'],
        ['Statistical', 'The best-fit model\'s forecast, made one month ahead (lag 1).', 'Naïve: do the models beat doing nothing?'],
        ['Sales / marketing inputs', 'The statistical forecast after each team\'s adjustments (market intelligence).', 'Statistical: does the knowledge improve it?'],
        ['Consensus', 'The agreed number after the consensus meeting (here a weighted average).', 'Statistical — and the step before it.'],
      ]) +
      prose('<p><b>FVA of a step = error of its reference − error of the step.</b> Positive = the step reduced error (added value); negative = it made the forecast worse. Error here is WMAPE, so FVA is in percentage points.</p>')) +
    section('Worked example', 'One item, three months, lag-1 forecasts.',
      table(['Month', 'Actual', 'Naïve', 'Stat', 'After sales'], [
        ['1', '100', '90', '96', '108'], ['2', '120', '100', '114', '128'], ['3', '110', '120', '112', '121'], ['Σ|e|', '—', '10 + 20 + 10 = 40', '4 + 6 + 2 = 12', '8 + 8 + 11 = 27'],
      ]) +
      prose('<p>Σ actual = 330. WMAPE: naïve 40 ÷ 330 = 12.1%; stat 12 ÷ 330 = 3.6%; after sales 27 ÷ 330 = 8.2%. FVA of stat vs naïve = 12.1 − 3.6 = <b>+8.5 pts</b>. FVA of the sales override vs stat = 3.6 − 8.2 = <b>−4.5 pts</b>: every month was pushed up, and that bias cost accuracy.</p>')) +
    section('The engine\'s honest result', `Volume-weighted over ${f.n} series, lag 1, ${f.window.from} – ${f.window.to}, with the default weights.`,
      cards([
        { color: C.green, title: 'Stat vs naïve', body: `<b>${pts(f.statVsNaive)}</b> (naïve ${pct(f.pNaive)} → stat ${pct(f.pStat)}). The statistical forecast is the big gain.` },
        { color: C.red, title: 'Sales vs stat', body: `<b>${pts(f.salesVsStat)}</b>. The simulated sales input is optimistic by design; it is worse than stat on ${f.salesWorse.length} of ${f.n} series.` },
        { color: f.mktVsStat > 0 ? C.green : C.red, title: 'Marketing vs stat', body: `<b>${pts(f.mktVsStat)}</b>. On KIDS-BIKE @ DC-NORTH, whose winning model is the causal regression with the promo driver, marketing's promotion lift is counted twice: ${pct(f.kidsStat)} → ${pct(f.kidsMkt)}.` },
        { color: C.red, title: 'Consensus vs stat', body: `<b>${pts(f.consVsStat)}</b> (${pct(f.pStat)} → ${pct(f.pCons)}): slightly worse overall, though better on ${f.consBetter.length} series. This is the engine's KPI <code>consensusVsStat</code>.` },
      ])) +
    section('What the weights do (all series)', 'Consensus vs stat, volume-weighted, for different weightings — the buttons on the canvas.',
      table(['Weights (stat / sales / marketing)', 'Consensus vs stat'], [
        ['0.5 / 0.25 / 0.25 (engine default)', pts(f.consVsStat)],
        ['0.5 / 0 / 0.5 (drop sales)', pts(f.noSalesVsStat)],
        ['∝ 1 / WMAPE per series (track record)', `${pts(f.accVsStat)} — flattered: the weights are learned on the same 12 months they are scored on`],
        ['1 / 0 / 0 (stat only)', pts(f.statOnlyVsStat)],
      ]))
  );
}

function useTab() {
  const f = FACTS();
  return scroll(
    section('Post-game analysis', 'After the actuals arrive, replay the game: who moved the number, and did it help?',
      cards([
        { color: C.teal, title: 'Keep every version', body: 'Store the forecast at each step (stat, each override, consensus) per cycle. Without the snapshots there is nothing to compare.' },
        { color: C.violet, title: 'Score at the decision lag', body: 'Use the same lag for every step — usually the lag where supply commits (see Lag &amp; Forecast Versions).' },
        { color: C.amber, title: 'Slice it', body: 'By segment, customer, planner and event type. Overall FVA near zero hides adjustments that help a lot on promotions and hurt everywhere else.' },
        { color: C.green, title: 'Act on it', body: 'Feed back bias to the input owner, re-weight or restrict inputs to where they add value, and stop touching items where every touch is red.' },
      ])) +
    section('Measuring market intelligence', 'The course frames FVA as the way to judge market intelligence applied to the statistical forecast.',
      prose(`<p>Market intelligence — promotions, competitor moves, customer plans, launches — is only worth the effort if the forecast gets better after it is applied. Compare accuracy after the adjustments with the statistical forecast alone: if it improves, keep it; if not, the adjustment is noise or bias. In this run marketing's knowledge of the promo calendar is real information, but on a series whose model already uses the promo driver it double-counts — a good reminder to ask what the model already knows before adjusting it.</p>`)) +
    section('Special cases', '',
      table(['Case', 'What FVA shows', 'Why'], [
        ['SPARE-WHEEL (intermittent)', `Stat ${pct(f.spareStat)} vs naïve ${pct(f.spareNaive)} at lag 1`, 'Period WMAPE punishes a smooth forecast of lumpy demand; this series is chosen on cumulative error. Score intermittent items on cumulative error too.'],
        ['New e-kits', 'Stat = naïve', 'The winning model is naïve, so stat adds nothing over it — by construction, not failure.'],
        ['CITY-BIKE @ DC-NORTH', `Consensus ${pct(f.cityNCons)} vs stat ${pct(f.cityNStat)}`, 'Here the blend helps: input errors partly cancel the model\'s.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['More review steps make a better forecast.', `Only if each step has positive FVA. Here the sales step is red on ${f.salesWorse.length} of ${f.n} series.`],
        ['FVA proves planners are useless.', 'It shows where they add value and where they do not — often positive on events and launches.'],
        ['Compare each step with the final forecast.', 'Compare each step with the one before (or its reference), on the same actuals and lag.'],
        ['A tiny negative FVA can be ignored.', `A small negative overall (here ${(f.consVsStat * 100).toFixed(2)} pts) still means the meeting cost time and made the number worse; look at it by input.`],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The course introduces FVA as the metric for judging how effective market intelligence has been: the final forecast\'s accuracy is compared with the statistical forecast\'s. Such an analysis needs each stream\'s inputs and frozen forecast versions kept side by side. The o9 DP Product Guide lists Forecast Value Add (with Forecast Comparison and Post-Game Analysis) under Collaborative Demand Planning, but only by name; how a particular implementation stores and reports FVA is project configuration, not something the Guide documents. The sales and marketing streams in this tool are simulated, so the size of each effect is illustrative — the method is the point.</p>'))
  );
}
