// dp/consensus.js — Weighted Consensus (Hierarchy & Consensus).
// Canvas: one series' three input streams — the statistical forecast, the
// sales input and the marketing input — over the last 12 months (lag-1
// forecasts with actuals: the track record) and over the 12-month horizon the
// consensus meeting commits to. Weight sliders blend them; the consensus line,
// its committed volume and its accuracy update. The track record shows each
// stream's bias; a scoreboard tests weightings honestly — weights (and the
// optional bias correction) learned on the first half of the track record,
// scored on the second half.
// Engine: sim/dp/consensus.js (normalise, weightedConsensus,
// weightsFromAccuracy, plannerInputs) and the run's per-group `inputs` and
// `consensus`; track-record streams rebuilt exactly as dp-engine step 8 does
// (fvaInputs from the FVA module).
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { normalise, weightedConsensus, weightsFromAccuracy } from '../../sim/dp/consensus.js';
import { wmape, bias } from '../../sim/dp/accuracy.js';
import { fvaInputs } from './fva.js';
import { getRun, later, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const STREAMS = ['stat', 'sales', 'marketing'];
const LABEL = { stat: 'Statistical', sales: 'Sales', marketing: 'Marketing', consensus: 'Consensus' };
const COLOR = { stat: DPV.forecast, sales: C.red, marketing: C.orange, consensus: C.green };
const sum = a => a.reduce((s, x) => s + x, 0);
const units = v => Math.round(v).toLocaleString('en-US');
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));

/** Weightings compared on the scoreboard ('learned' is computed from the first half of the track record). */
export const PRESETS = {
  default: { label: 'Engine default', weights: () => ({ ...getRun().config.consensusWeights }) },
  equal: { label: 'Equal thirds', weights: () => ({ stat: 1, sales: 1, marketing: 1 }) },
  learned: { label: 'Track record (∝ 1 / WMAPE)', weights: null },
  stat: { label: 'Stat only', weights: () => ({ stat: 1, sales: 0, marketing: 0 }) },
};

/** The track record of one group: lag-1 streams and actuals, as the engine built them. */
export function trackOf(g, run = getRun()) {
  return { key: g.key, ...fvaInputs(g, run) };
}

/** Split a track record into a learning half and a test half. */
export function halves(tr) {
  const h = Math.floor(tr.actual.length / 2);
  const part = (a, first) => (first ? a.slice(0, h) : a.slice(h));
  const mk = first => ({ actual: part(tr.actual, first), labels: part(tr.labels, first), ...Object.fromEntries(STREAMS.map(s => [s, part(tr[s], first)])) });
  return { h, learn: mk(true), test: mk(false) };
}

/** Bias-correction factor per stream: divide out the stream's measured bias, F × 1 / (1 + bias). */
export function debiasFactors(part) {
  return Object.fromEntries(STREAMS.map(s => { const b = bias(part.actual, part[s]); return [s, 1 / (1 + b)]; }));
}
export const applyFactors = (streams, f) => Object.fromEntries(STREAMS.map(s => [s, streams[s].map(v => v * (f ? f[s] : 1))]));

/** Each stream's WMAPE and bias on a window. */
export function streamStats(part) {
  return Object.fromEntries(STREAMS.map(s => [s, { wmape: wmape(part.actual, part[s]), bias: bias(part.actual, part[s]) }]));
}

/**
 * Honest test of a weighting: learn the weights (if 'learned') and the bias
 * factors (if debias) on the first half, score the consensus on the second.
 */
export function outOfSample(tr, weights, { debias = false } = {}) {
  const { learn, test } = halves(tr);
  const f = debias ? debiasFactors(learn) : null;
  const L = applyFactors(pick(learn, STREAMS), f), T = applyFactors(pick(test, STREAMS), f);
  const w = weights === 'learned' ? weightsFromAccuracy(L, learn.actual).weights : normalise(weights);
  const cons = weightedConsensus(T, w).forecast;
  return { weights: w, wmape: wmape(test.actual, cons), bias: bias(test.actual, cons), consensus: cons, factors: f };
}

/** The consensus for the horizon with given weights (bias factors from the full track record if debias). */
export function horizonConsensus(g, weights, { debias = false, tr = null } = {}) {
  const streams = { stat: g.forecast, sales: g.inputs.sales, marketing: g.inputs.marketing };
  const f = debias ? debiasFactors(tr || trackOf(g)) : null;
  const S = applyFactors(streams, f);
  return { streams: S, ...weightedConsensus(S, weights) };
}

/** Volume-weighted out-of-sample WMAPE across all series for one weighting. */
export function portfolioOOS(tracks, weights, opts) {
  const V = sum(tracks.map(t => t.volume));
  return sum(tracks.map(t => outOfSample(t, weights, opts).wmape * t.volume)) / V;
}

/** Worked example for 1 / WMAPE weights (illustrative errors). */
export function workedWeights(err = { stat: 0.08, sales: 0.16, marketing: 0.1 }) {
  return { err, inv: Object.fromEntries(STREAMS.map(s => [s, 1 / err[s]])), weights: normalise(Object.fromEntries(STREAMS.map(s => [s, 1 / err[s]]))) };
}

export function FACTS(run = getRun()) {
  const G = run.groups.filter(g => g.fva);
  const tracks = G.map(g => trackOf(g, run));
  const V = sum(tracks.map(t => t.volume));
  const vw = fn => sum(tracks.map(t => fn(t) * t.volume)) / V;
  const oos = {};
  for (const k of Object.keys(PRESETS)) {
    const w = k === 'learned' ? 'learned' : PRESETS[k].weights();
    oos[k] = { raw: portfolioOOS(tracks, w), debiased: portfolioOOS(tracks, w, { debias: true }) };
  }
  const streamBias = Object.fromEntries(STREAMS.map(s => [s, vw(t => bias(t.actual, t[s]))]));
  const streamErr = Object.fromEntries(STREAMS.map(s => [s, vw(t => wmape(t.actual, t[s]))]));
  const salesHigh = tracks.filter(t => bias(t.actual, t.sales) > 0).length;
  // Horizon: the engine's consensus is the weighted blend of its own inputs.
  const dw = run.config.consensusWeights;
  const reproduces = G.every(g => horizonConsensus(g, dw).forecast.every((v, i) => Math.abs(v - g.consensus[i]) < 1e-9));
  const statTot = sum(run.groups.map(g => sum(g.forecast))), consTot = sum(run.groups.map(g => sum(g.consensus)));
  const salesTot = sum(run.groups.map(g => sum(g.inputs.sales)));
  const kids = tracks.find(t => t.key === 'KIDS-BIKE@DC-NORTH');
  const statBeatsDefault = tracks.filter(t => outOfSample(t, PRESETS.stat.weights()).wmape < outOfSample(t, dw).wmape).length;
  return {
    n: tracks.length, months: tracks[0].actual.length, testMonths: tracks[0].actual.length - halves(tracks[0]).h,
    oos, streamBias, streamErr, salesHigh, reproduces, statBeatsDefault,
    horizonUplift: consTot / statTot - 1, salesUplift: salesTot / statTot - 1,
    kidsMktBias: bias(kids.actual, kids.marketing), kidsStatBias: bias(kids.actual, kids.stat),
    worked: workedWeights(),
    defaultW: normalise(dw),
  };
}

export const IQ = [
  { q: 'What is a consensus forecast and why do companies bother with it?',
    a: 'A consensus forecast is the single number that demand planning, sales, marketing, finance and supply agree to plan against for each item, location and period. Each function sees part of the picture — the statistical model sees history, sales sees customers, marketing sees promotions and launches, finance sees targets — and the consensus combines that information into one forecast everyone commits to. The value is alignment (one number instead of departmental versions) and, if done well, accuracy; whether it actually adds accuracy is measured with Forecast Value Added.',
    tip: 'Say "one number everyone commits to", then immediately "and we measure whether it adds value".' },
  { q: 'How would you weight the inputs to a consensus forecast?',
    a: 'By track record. Score each stream — stat, sales, marketing — on the same past periods at the same lag and give it a weight that falls with its error, for example proportional to 1 / WMAPE, so the most consistently accurate stream gets the most weight. Two cautions. First, learn the weights on one period and check them on a later one: weights fitted and scored on the same months flatter themselves. Second, fix bias before weighting: a stream that is reliably 12% high carries information once you divide the 12% out, while a weighted average of a biased stream simply imports part of the bias.',
    tip: 'Mention out-of-sample checking of the weights and bias correction — that is what separates a strong answer.' },
  { q: 'What goes wrong in consensus meetings, and how do you run a good one?',
    a: 'Typical failures: inputs are biased (sales optimism to secure supply, or sandbagging to beat quota), the most senior voice wins, people anchor on last cycle\'s number, value-adding inputs are ignored, and the meeting debates every SKU. A good meeting is prepared and exception-based: the statistical forecast and each input are published in advance with their track records and bias; the agenda covers only the items and periods where the inputs disagree beyond a threshold or where an event is coming; every override must state its assumption; the agreed number is recorded with its owner; and FVA is reviewed afterwards so the process learns.',
    tip: 'Use the words exception-based, assumptions, owner and post-game analysis.' },
  { q: 'Your sales team\'s forecast is consistently 12% above actuals. What do you do?',
    a: 'Do not just ignore it. Quantify the bias over a stable window, feed it back to the team, and in the meantime correct for it — divide their input by 1.12 before it enters the consensus, or reduce its weight. Then ask why: is it to secure allocation in a constrained market, a target being passed off as a forecast, or optimism about a deal pipeline? Separate the target from the forecast, and keep the sales input where it carries information the model lacks — customer events, wins and losses — measuring its value with FVA.',
    tip: 'Correct, feed back and fix the incentive — three steps, not one.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Hierarchy & Consensus',
    title: 'Weighted Consensus',
    subtitle: 'Statistics, sales and marketing each see part of the future. The consensus blends them into one number everyone commits to — weighted by who has been right, corrected for who is reliably biased, and agreed in a meeting that argues only about the exceptions.',
    tabs: [
      { id: 'live', label: '🤝 Blend the streams' },
      { id: 'weights', label: '⚖️ Weighting & bias', content: '<div id="cs-weights">' + scroll('<p class="ctrl-label">Scoring the input streams…</p>') + '</div>' },
      { id: 'meeting', label: '🗓️ The consensus meeting', content: meetingTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  let alive = true;
  later('g5-consensus-facts', () => FACTS()).then(f => {
    if (!alive) return;
    const el = container.querySelector('#cs-weights');
    if (el) el.innerHTML = weightsTab(f);
  });
  buildCanvas(container, () => alive);
  return () => { alive = false; };
}

function buildCanvas(container, isAlive) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const G = run.groups.filter(g => g.fva);
  const dw = run.config.consensusWeights;
  tab.innerHTML = canvasBlock({
    id: 'cs',
    height: 540,
    caption: 'Top: left of the line is the <b>track record</b> (the last 12 history months; 10 where the model needed more history) — actuals (white) and each stream\'s forecast made one month ahead; the 12 months right of the line are the <b>horizon</b> the meeting commits to. The green line is the consensus with your weights. Bottom left: each stream\'s WMAPE and bias over the track record as submitted (bias &gt; 0 = forecast too high), and your consensus. With bias correction on, the top chart shows each stream divided by (1 + its measured bias). Bottom right: the scoreboard — weights learned (and bias corrected, if switched on) on the first half of the track record and scored on the second half, so no weighting is graded on the months it was fitted to. The sales and marketing streams are simulated: sales is optimistic by design, marketing knows the promotion calendar.',
    controls: select('cs-series', 'Series', G.map(g => ({ value: g.key, label: g.key.replace('@', ' @ ') })), 'CITY-BIKE@DC-SOUTH') +
      slider('cs-ws', 'Stat', 0, 1, 0.05, dw.stat) + slider('cs-wsa', 'Sales', 0, 1, 0.05, dw.sales) + slider('cs-wm', 'Marketing', 0, 1, 0.05, dw.marketing),
    controls2: button('cs-def', 'Engine default') + button('cs-eq', 'Equal thirds') + button('cs-learn', 'Weights by track record') + button('cs-stat', 'Stat only') + button('cs-deb', 'Bias correction: off'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Pick CITY-BIKE @ DC-SOUTH: the sales line runs well above the actuals — its bias bar is the tallest. Give it weight and the consensus line lifts, the committed volume rises, and the scoreboard error grows. Now switch on <strong>bias correction</strong>: each stream is divided by its own measured bias first, and the same weights do far less damage. The <em>Weights by track record</em> preset gives each stream a weight proportional to 1 / its error in the first half — it rewards consistency, but on a few months of history it is a noisy estimate, which the second-half score exposes.</p>
    <p>Across most series nothing beats the statistical forecast here, and that is the honest result for these simulated inputs: they add bias and almost no information the model lacks. With real inputs the question is the same — does the blend beat stat on months it was not fitted to? Whether each step adds value is the subject of <a href="#dp-fva">Forecast Value Added</a>.</p>
    <p><b>Interview angle:</b> weight by track record, correct bias before weighting, check the weights out of sample, and spend the meeting on exceptions.</p>`);

  const canvas = tab.querySelector('#cs-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'CITY-BIKE@DC-SOUTH', w = { ...dw }, debias = false, hoverRow = -1, hoverT = null, rowsGeo = null, lineGeo = null;
  const tracks = new Map();
  const trOf = k => { if (!tracks.has(k)) tracks.set(k, trackOf(G.find(g => g.key === k), run)); return tracks.get(k); };

  function draw() {
    const g = G.find(x => x.key === key), tr = trOf(key), n = tr.actual.length, H = g.forecast.length;
    const nw = normalise(w);
    const f = debias ? debiasFactors(tr) : null;
    const trS = applyFactors(pick(tr, STREAMS), f);
    const trCons = weightedConsensus(trS, nw).forecast;
    const hz = horizonConsensus(g, nw, { debias, tr });
    clear(ctx);

    // top: track record + horizon
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${key.replace('@', ' @ ')} · track record (lag 1, ${tr.labels[0]} – ${tr.labels[n - 1]}) and horizon${debias ? ' · streams bias-corrected' : ''}`, 56, 16);
    drawLegend(ctx, 56, 32, [
      { label: 'Actual', color: DPV.actual }, { label: 'Statistical', color: COLOR.stat }, { label: 'Sales', color: COLOR.sales, dash: [4, 3] },
      { label: 'Marketing', color: COLOR.marketing, dash: [2, 3] }, { label: 'Consensus (your weights)', color: COLOR.consensus },
    ]);
    const labels = [...tr.labels, ...run.labels.slice(run.history, run.history + H)];
    const promoMarks = [];
    tr.labels.forEach((lab, i) => { const t = run.labels.indexOf(lab); if (g.drivers.promo[t]) promoMarks.push({ t: i, v: tr.actual[i], color: C.orange, shape: 'tri', label: 'promo' }); });
    for (let i = 0; i < H; i++) if (g.drivers.promo[run.history + i]) promoMarks.push({ t: n + i, v: hz.streams.marketing[i], color: C.orange, shape: 'tri', label: 'promo' });
    lineGeo = drawLineChart(ctx, { x: 56, y: 44, w: 744, h: 196 }, {
      labels, labelEvery: 2, yMin: 0, yFmt: v => fmt(v),
      series: [
        { values: tr.actual, color: DPV.actual, width: 2, dots: true },
        { values: [...trS.stat, ...hz.streams.stat], color: COLOR.stat, width: 1.6 },
        { values: [...trS.sales, ...hz.streams.sales], color: COLOR.sales, width: 1.3, dash: [4, 3] },
        { values: [...trS.marketing, ...hz.streams.marketing], color: COLOR.marketing, width: 1.3, dash: [2, 3] },
        { values: [...trCons, ...hz.forecast], color: COLOR.consensus, width: 2.6 },
      ],
      windows: [{ from: halves(tr).h, to: n - 1, color: DPV.holdout, label: 'scored half', alpha: 0.06 }],
      vlines: [{ t: n, between: true, color: DPV.muted, label: 'today → horizon' }],
      markers: promoMarks, cursor: hoverT,
    });

    // bottom left: stream WMAPE and bias over the track record
    const st = streamStats(tr);   // streams as submitted (before any correction)
    const cS = { wmape: wmape(tr.actual, trCons), bias: bias(tr.actual, trCons) };
    const cats = [...STREAMS, 'consensus'];
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Track record: streams as submitted${debias ? ', consensus corrected' : ', and the consensus'}`, 56, 290);
    drawLegend(ctx, 56, 306, [{ label: 'WMAPE', color: C.teal, kind: 'box' }, { label: 'Bias (+ = too high)', color: C.amber, kind: 'box' }], { gap: 12 });
    const vals = cats.map(c => (c === 'consensus' ? cS : st[c]));
    const gb = drawGroupedBars(ctx, { x: 56, y: 322, w: 330, h: 168 }, {
      labels: cats.map(c => LABEL[c]), yFmt: v => pct(v, 0),
      groups: [{ label: 'WMAPE', values: vals.map(v => v.wmape), color: C.teal }, { label: 'Bias', values: vals.map(v => v.bias), color: C.amber }],
    });
    ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = DPV.text;
    vals.forEach((v, i) => { ctx.textBaseline = 'bottom'; ctx.fillText(`${v.bias >= 0 ? '+' : ''}${pct(v.bias, 0)}`, 56 + gb.slot * i + gb.slot * 0.64, gb.yOf(Math.max(0, v.bias)) - 2); });

    // bottom right: scoreboard (learn on first half, score on second half)
    const { h } = halves(tr);
    const rows = [{ k: 'yours', label: 'Your weights', weights: nw }, ...Object.keys(PRESETS).map(k => ({ k, label: PRESETS[k].label, weights: k === 'learned' ? 'learned' : PRESETS[k].weights() }))]
      .map(r => ({ ...r, ...outOfSample(tr, r.weights, { debias }) }));
    const best = rows.reduce((b, r, i) => (r.wmape < rows[b].wmape ? i : b), 0);
    const x0 = 430, y0 = 282;
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Scoreboard: learn on ${tr.labels[0]}–${tr.labels[h - 1]}, score on ${tr.labels[h]}–${tr.labels[n - 1]}`, x0, y0 + 8);
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
    ctx.fillText('weights (stat · sales · marketing)', x0 + 150, y0 + 28); ctx.textAlign = 'right';
    ctx.fillText('WMAPE', x0 + 330, y0 + 28); ctx.fillText('bias', x0 + 370, y0 + 28);
    const rh = 34;
    rowsGeo = { x0, y: y0 + 38, rh, n: rows.length };
    rows.forEach((r, i) => {
      const y = y0 + 38 + i * rh;
      if (i === hoverRow) { ctx.fillStyle = 'rgba(226,232,240,0.06)'; ctx.fillRect(x0 - 4, y - 2, 378, rh - 4); }
      ctx.fillStyle = i === best ? DPV.good : DPV.text; ctx.font = `${i === 0 ? 'bold ' : ''}10px system-ui`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(r.label, x0, y + rh / 2 - 3);
      let bx = x0 + 150;
      const bw = 130;
      STREAMS.forEach(s => { const ww = r.weights[s] * bw; ctx.fillStyle = COLOR[s]; ctx.globalAlpha = 0.85; ctx.fillRect(bx, y + 6, ww, rh - 18); bx += ww; });
      ctx.globalAlpha = 1;
      ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui';
      ctx.fillText(STREAMS.map(s => pct(r.weights[s], 0)).join(' · '), x0 + 150, y + rh - 6);
      ctx.textAlign = 'right'; ctx.font = 'bold 10px system-ui'; ctx.fillStyle = i === best ? DPV.good : DPV.text;
      ctx.fillText(pct(r.wmape), x0 + 330, y + rh / 2 - 3);
      ctx.font = '10px system-ui'; ctx.fillStyle = Math.abs(r.bias) > 0.05 ? DPV.bad : DPV.muted;
      ctx.fillText(`${r.bias >= 0 ? '+' : ''}${pct(r.bias)}`, x0 + 370, y + rh / 2 - 3);
    });

    // read-outs
    $('#cs-ws-val').textContent = w.stat.toFixed(2); $('#cs-wsa-val').textContent = w.sales.toFixed(2); $('#cs-wm-val').textContent = w.marketing.toFixed(2);
    $('#cs-deb').textContent = `Bias correction: ${debias ? 'on' : 'off'}`;
    const statTot = sum(g.forecast), consTot = sum(hz.forecast);
    if (hoverRow >= 0) {
      const r = rows[hoverRow];
      $('#cs-status').textContent = `${r.label}: stat ${pct(r.weights.stat, 0)} · sales ${pct(r.weights.sales, 0)} · marketing ${pct(r.weights.marketing, 0)} → second-half WMAPE ${pct(r.wmape)}, bias ${r.bias >= 0 ? '+' : ''}${pct(r.bias)}${r.factors ? ` · factors stat ×${r.factors.stat.toFixed(3)}, sales ×${r.factors.sales.toFixed(3)}, marketing ×${r.factors.marketing.toFixed(3)}` : ''}`;
    } else if (hoverT != null && hoverT < labels.length) {
      const t = hoverT, inTr = t < n, j = inTr ? t : t - n;
      const v = s => (inTr ? trS[s][j] : hz.streams[s][j]);
      $('#cs-status').textContent = `${labels[t]}: ${inTr ? `actual ${fmt(tr.actual[j])} · ` : ''}stat ${fmt(v('stat'))} · sales ${fmt(v('sales'))} · marketing ${fmt(v('marketing'))} · consensus ${fmt(inTr ? trCons[j] : hz.forecast[j])}`;
    } else {
      $('#cs-status').textContent = `Normalised weights: stat ${pct(nw.stat, 0)} · sales ${pct(nw.sales, 0)} · marketing ${pct(nw.marketing, 0)} · hover the chart or a scoreboard row`;
    }
    const worst = STREAMS.reduce((b, s) => (Math.abs(st[s].bias) > Math.abs(st[b].bias) ? s : b), 'stat');
    $('#cs-ledger').innerHTML = cards([
      { color: C.green, title: 'Committed volume (12-month horizon)', body: `Consensus <b>${units(consTot)}</b> units vs stat ${units(statTot)}: <b>${consTot >= statTot ? '+' : '−'}${pct(Math.abs(consTot / statTot - 1))}</b>. Supply will build to this number.` },
      { color: COLOR[worst], title: 'Most biased stream', body: `<b>${LABEL[worst]}</b>, ${st[worst].bias >= 0 ? '+' : ''}${pct(st[worst].bias)} over the track record. ${debias ? `Bias correction divides it by ${(1 + st[worst].bias).toFixed(3)} before blending.` : `Weighted averaging imports ${pct(nw[worst], 0)} of it.`}` },
      { color: rows[0].wmape <= rows[4].wmape ? C.green : C.red, title: 'Your weights vs stat only', body: `Second half: <b>${pct(rows[0].wmape)}</b> vs ${pct(rows[4].wmape)}. ${rows[0].wmape < rows[4].wmape - 1e-9 ? 'The blend beats the statistical forecast on months it was not fitted to.' : rows[0].wmape > rows[4].wmape + 1e-9 ? 'The blend is worse than leaving the statistical forecast alone.' : 'No difference.'}` },
      { color: C.violet, title: 'Track-record weights', body: `Learned on the first half: stat <b>${pct(rows[3].weights.stat, 0)}</b>, sales ${pct(rows[3].weights.sales, 0)}, marketing ${pct(rows[3].weights.marketing, 0)} — the most accurate stream gets the most weight. Second-half error ${pct(rows[3].wmape)}.` },
    ]);
  }

  const sync = () => { $('#cs-ws').value = w.stat; $('#cs-wsa').value = w.sales; $('#cs-wm').value = w.marketing; };
  const setW = nwts => { w = Object.fromEntries(STREAMS.map(s => [s, Math.round(nwts[s] * 20) / 20])); sync(); draw(); };
  $('#cs-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#cs-ws').addEventListener('input', e => { w.stat = +e.target.value; draw(); });
  $('#cs-wsa').addEventListener('input', e => { w.sales = +e.target.value; draw(); });
  $('#cs-wm').addEventListener('input', e => { w.marketing = +e.target.value; draw(); });
  $('#cs-def').addEventListener('click', () => setW(dw));
  $('#cs-eq').addEventListener('click', () => setW({ stat: 1, sales: 1, marketing: 1 }));
  $('#cs-stat').addEventListener('click', () => setW({ stat: 1, sales: 0, marketing: 0 }));
  $('#cs-learn').addEventListener('click', () => setW(outOfSample(trOf(key), 'learned', { debias }).weights));
  $('#cs-deb').addEventListener('click', () => { debias = !debias; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    let hr = -1, ht = null;
    if (rowsGeo && p.x >= rowsGeo.x0 - 4 && p.y >= rowsGeo.y) { const i = Math.floor((p.y - rowsGeo.y) / rowsGeo.rh); hr = i < rowsGeo.n ? i : -1; }
    else if (lineGeo && p.y >= 44 && p.y <= 240) ht = lineGeo.tAt(p.x);
    if (hr !== hoverRow || ht !== hoverT) { hoverRow = hr; hoverT = ht; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hoverRow = -1; hoverT = null; draw(); });
  draw();
  return null;
}

function weightsTab(f) {
  const W = f.worked, pts = v => pct(v, 1);
  return scroll(
    section('Weighted consensus by track record', 'The stream that has been most consistently accurate gets the most weight.',
      prose('<p><code>consensus<sub>t</sub> = Σ<sub>s</sub> w<sub>s</sub> × F<sub>s,t</sub></code>, with weights that sum to 1. A common rule makes each weight proportional to the inverse of the stream\'s past error: <code>w<sub>s</sub> = (1 / WMAPE<sub>s</sub>) ÷ Σ<sub>j</sub> (1 / WMAPE<sub>j</sub>)</code>. A stream with half the error gets twice the weight; a stream that was perfect would take all of it.</p>') +
      table(['Stream', 'Past WMAPE', '1 / WMAPE', 'Weight'], STREAMS.map(s => [LABEL[s], pct(W.err[s], 0), W.inv[s].toFixed(2), pct(W.weights[s])]).concat([['Sum', '', STREAMS.reduce((a, s) => a + W.inv[s], 0).toFixed(2), '100%']])) +
      prose(`<p>1/0.08 = 12.5, 1/0.16 = 6.25, 1/0.10 = 10; the sum is 28.75, so stat gets 12.5 ÷ 28.75 = ${pct(W.weights.stat)}, marketing ${pct(W.weights.marketing)} and sales ${pct(W.weights.sales)}.</p>`)) +
    section('Bias before weights', `Each stream's volume-weighted bias and WMAPE over the ${f.months}-month track record, ${f.n} series.`,
      table(['Stream', 'Bias', 'WMAPE', 'Reading'], [
        ['Statistical', pts(f.streamBias.stat), pts(f.streamErr.stat), 'Close to unbiased — the model is fitted to history.'],
        ['Sales', pts(f.streamBias.sales), pts(f.streamErr.sales), `Too high on ${f.salesHigh} of ${f.n} series: optimism (simulated on purpose).`],
        ['Marketing', pts(f.streamBias.marketing), pts(f.streamErr.marketing), `Knows the promotions — but on KIDS-BIKE @ DC-NORTH, whose model already uses the promo driver, it adds the lift again (bias ${pts(f.kidsMktBias)} vs stat ${pts(f.kidsStatBias)}).`],
      ]) +
      prose('<p>A weighted average cannot remove bias; it imports a share of it. A stream that is reliably 12% high still carries information once divided by 1.12 — that is <strong>bias correction</strong>, and it should happen before the weights are set. Equally, a stream can be biased because it double-counts something the model already knows; the fix there is to agree what each input is allowed to change.</p>')) +
    section('Honest weights: learn on one period, score on the next', `Volume-weighted WMAPE of the consensus over the second half of each track record (the last ${f.testMonths} months for most series); weights and bias factors learned on the first half.`,
      table(['Weighting', 'No bias correction', 'With bias correction'], Object.keys(PRESETS).map(k => [PRESETS[k].label, pts(f.oos[k].raw), pts(f.oos[k].debiased)])) +
      cards([
        { color: C.teal, title: 'Stat only wins here', body: `<b>${pts(f.oos.stat.raw)}</b> against ${pts(f.oos.default.raw)} for the engine default. Stat only beats the default blend on ${f.statBeatsDefault} of ${f.n} series. The simulated inputs add bias and little the model does not already know, so weight on them usually costs accuracy.` },
        { color: C.violet, title: 'Track record is not magic', body: `Weights ∝ 1 / WMAPE learned on six months score <b>${pts(f.oos.learned.raw)}</b> on the next six. A few months of history make a noisy weight. Scoring weights on the months they were learned from flatters them — the track-record row in the FVA module is computed that way and is flagged as flattered.` },
        { color: C.amber, title: 'Bias correction helps the blends', body: `Engine default ${pts(f.oos.default.raw)} → <b>${pts(f.oos.default.debiased)}</b>; equal thirds ${pts(f.oos.equal.raw)} → <b>${pts(f.oos.equal.debiased)}</b>. Dividing out each stream\'s measured bias before blending improves every blend here (track record ${pts(f.oos.learned.raw)} → ${pts(f.oos.learned.debiased)}).` },
        { color: C.green, title: 'And for supply', body: `With the default weights the horizon consensus commits <b>${f.horizonUplift >= 0 ? '+' : ''}${pts(f.horizonUplift)}</b> more volume than the statistical forecast (the sales stream alone is ${f.salesUplift >= 0 ? '+' : ''}${pts(f.salesUplift)}). Bias in the inputs becomes inventory.` },
      ])) +
    section('The engine\'s consensus', '',
      prose(`<p>The engine blends the statistical forecast with the two planner streams using fixed weights — stat ${pct(f.defaultW.stat, 0)}, sales ${pct(f.defaultW.sales, 0)}, marketing ${pct(f.defaultW.marketing, 0)} by default, or ∝ 1 / WMAPE if configured — and splits the result to leaves with the same mix as the statistical forecast. ${f.reproduces ? 'The canvas uses exactly the engine\'s inputs: with the default weights it reproduces the engine\'s consensus to the unit.' : ''} The sales and marketing streams are simulated, so the size of every effect here is illustrative; the method is the point.</p>`))
  );
}

function meetingTab() {
  return scroll(
    section('What a consensus forecast is', 'Individual departmental forecasts → one more effective forecast.',
      cards([
        { color: C.teal, title: 'Demand planning', body: 'The statistical baseline, its accuracy and bias, the exceptions it flags.' },
        { color: C.red, title: 'Sales', body: 'Customer plans, wins and losses, tenders, distribution changes.' },
        { color: C.orange, title: 'Marketing', body: 'Promotions, pricing, launches, campaigns, competitor moves.' },
        { color: C.violet, title: 'Finance', body: 'Targets and the gap to them — an input to the discussion, not a forecast.' },
        { color: C.blue, title: 'Supply', body: 'Constraints and lead times the number will be judged against.' },
      ])) +
    section('Challenges', 'Why consensus often fails to beat the statistical forecast.',
      table(['Challenge', 'What it looks like', 'Counter-measure'], [
        ['Biased inputs', 'Sales inflates to secure allocation; or sandbags to beat quota', 'Measure each stream\'s bias, feed it back, correct it before weighting'],
        ['Valuable inputs neglected', 'A marketing event or customer change is dropped in the debate', 'Every input arrives in a structured form with its assumption; FVA shows what helped'],
        ['Hierarchy wins', 'The most senior voice sets the number', 'Decide on evidence: track records on screen; record who changed what'],
        ['Anchoring', 'Everyone starts from last cycle\'s number', 'Start from the fresh statistical forecast and the inputs, not the old consensus'],
        ['Target ≠ forecast', 'The budget is entered as the forecast', 'Keep target and forecast as separate measures; discuss the gap explicitly'],
        ['Double counting', 'An input adds a lift the model already includes', 'Agree what each input may change (e.g. promos only if not in the model)'],
        ['Reviewing everything', 'Two hours on SKUs that do not matter', 'Exception-based agenda: only large disagreements, big items, upcoming events'],
      ])) +
    section('Running the meeting', 'A typical monthly sequence.',
      table(['Step', 'Before / in the meeting', 'Output'], [
        ['1 · Publish', 'Statistical forecast, each input stream, and their track records and bias — days before', 'Everyone sees the same data'],
        ['2 · Exceptions', 'Items and periods where inputs disagree beyond a threshold, or with events coming', 'A short agenda'],
        ['3 · Discuss', 'Each override states its assumption (volume, timing, cause) and owner', 'Agreed numbers with reasons'],
        ['4 · Commit', 'The consensus is locked for the cycle and released to supply and finance', 'One number of record'],
        ['5 · Post-game', 'When actuals arrive, FVA by stream and by override', 'Feedback that improves the next cycle'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Consensus is always more accurate than stat.', 'Only if the inputs carry information the model lacks and their bias is controlled. Measure it.'],
        ['Equal weights are fair.', 'Fair to the departments, not to accuracy. Weight by track record.'],
        ['Weights fitted on last year prove themselves.', 'Only on a period they were not fitted to.'],
        ['A weighted average removes bias.', 'It imports a share of every stream\'s bias. Correct bias first.'],
        ['The meeting should review every item.', 'It should review exceptions; the statistical forecast handles the rest.'],
      ])) +
    section('In o9 (map level)', '',
      prose('<p>The Product Guide names Consensus Forecast Creation, Consensus Generation, rolling the consensus forecast over from the previous week to the current week, and a Consensus Kit (BOM) among the demand planning capabilities. Their configuration is not covered in the course material, so they are taught here at map level. Measuring whether consensus adds value is covered in <a href="#dp-fva">Forecast Value Added</a>, and locking near-term periods in <a href="#dp-judgment">Overrides &amp; Stakeholders</a>.</p>'))
  );
}
