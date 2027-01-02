// dp/qualitative.js — Delphi & Sales-Force Composite (Statistical Models).
// Pure theory topic, so the canvas runs a small deterministic simulation:
// a panel of experts estimates first-year volume for a product with no
// history, round by round. In Delphi mode each round they see only the
// anonymous median and spread; in open-meeting mode they defer to the most
// senior voice. delphi(), roundsToConverge() and salesForceComposite() are
// exported and tested in sim/dp/modules-g3.test.mjs.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawBars, drawLegend, canvasPoint, linear, niceTicks, DPV, SERIES_COLORS, fmt, pct } from '../../components/dp-viz.js';
import { quantile, sum } from '../../sim/dp/util.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

// An illustrative panel for a new cargo e-bike with no sales history.
// start = first-round estimate of year-1 units; openness = share of the gap
// to the group feedback an expert closes per round (before the pull dial).
export const PANEL = [
  { role: 'Product manager', start: 5200, openness: 0.5 },
  { role: 'Sales director', start: 7500, openness: 0.15, senior: true },
  { role: 'Marketing lead', start: 6100, openness: 0.4 },
  { role: 'Demand planner', start: 4400, openness: 0.5 },
  { role: 'Supply planner', start: 3800, openness: 0.45 },
  { role: 'Finance controller', start: 4000, openness: 0.4 },
  { role: 'Web analyst', start: 4900, openness: 0.55 },
];

const median = a => quantile(a, 0.5);
const clamp01 = v => Math.max(0, Math.min(1, v));

/**
 * Simulate the rounds. mode 'delphi': every expert sees the anonymous
 * median (and quartiles) of the previous round and moves toward the median
 * by openness × pull. mode 'meeting': estimates are open and everyone moves
 * toward the most senior expert, deferring more (openness + 0.3) × pull;
 * the senior expert does not move. Returns one entry per round (round 0 =
 * the independent first estimates).
 */
export function delphi({ panel = PANEL, rounds = 4, pull = 1, mode = 'delphi' } = {}) {
  const out = [];
  let est = panel.map(p => p.start);
  const summary = (r, e) => {
    const q1 = quantile(e, 0.25), q3 = quantile(e, 0.75), md = median(e);
    return { round: r, estimates: e, median: md, q1, q3, iqr: q3 - q1, spread: (q3 - q1) / md, mean: sum(e) / e.length };
  };
  out.push(summary(0, est));
  const senior = panel.findIndex(p => p.senior);
  for (let r = 1; r <= rounds; r++) {
    const md = median(est);
    est = est.map((e, i) => {
      if (mode === 'meeting') {
        if (i === senior) return e;
        return e + clamp01((panel[i].openness + 0.3) * pull) * (est[senior] - e);
      }
      return e + clamp01(panel[i].openness * pull) * (md - e);
    });
    out.push(summary(r, est));
  }
  return out;
}

/** First round whose interquartile range is below `tol` of the median (null if never). */
export function roundsToConverge(result, tol = 0.1) {
  const r = result.find(x => x.spread < tol);
  return r ? r.round : null;
}

// Sales-force composite: each rep's territory estimate, corrected by that
// rep's track record (past forecast ÷ past actual − 1), consolidated by region.
export const REPS = [
  { rep: 'Rep A', region: 'North', territory: 'North-City', estimate: 620, pastBias: 0.18 },
  { rep: 'Rep B', region: 'North', territory: 'North-Coast', estimate: 410, pastBias: 0.05 },
  { rep: 'Rep C', region: 'North', territory: 'North-Rural', estimate: 180, pastBias: -0.1 },
  { rep: 'Rep D', region: 'South', territory: 'South-Metro', estimate: 750, pastBias: 0.25 },
  { rep: 'Rep E', region: 'South', territory: 'South-Valley', estimate: 300, pastBias: 0 },
];

/** Consolidate rep estimates, raw and bias-corrected (estimate ÷ (1 + past bias)). */
export function salesForceComposite(reps = REPS) {
  const rows = reps.map(r => ({ ...r, adjusted: r.estimate / (1 + r.pastBias) }));
  const regions = [...new Set(rows.map(r => r.region))].map(region => {
    const rs = rows.filter(r => r.region === region);
    return { region, raw: sum(rs.map(r => r.estimate)), adjusted: sum(rs.map(r => r.adjusted)) };
  });
  const raw = sum(rows.map(r => r.estimate)), adjusted = sum(rows.map(r => r.adjusted));
  return { rows, regions, raw, adjusted, correction: adjusted / raw - 1 };
}

export function FACTS() {
  const d = delphi({ rounds: 4 }), m = delphi({ rounds: 4, mode: 'meeting' });
  const sfc = salesForceComposite();
  return {
    startMedian: d[0].median, startSpread: d[0].spread,
    delphiFinalMedian: d.at(-1).median, delphiFinalSpread: d.at(-1).spread, delphiRounds: roundsToConverge(d),
    meetingFinalMedian: m.at(-1).median, meetingRounds: roundsToConverge(m),
    seniorStart: PANEL.find(p => p.senior).start,
    sfcRaw: sfc.raw, sfcAdjusted: sfc.adjusted, sfcCorrection: sfc.correction,
  };
}

export const IQ = [
  { q: 'Explain the Delphi method. Why is it anonymous and iterative?',
    a: `<p><strong>A facilitator collects independent forecasts from a panel of experts, with the reasoning behind each, feeds a summary back to the panel anonymously, and repeats for several rounds until the estimates converge. Anonymity removes the pull of senior or loud voices; iteration lets experts learn from each other's reasoning without that social pressure.</strong></p>
<ol>
<li><strong>Round 1:</strong> each expert forecasts independently, usually by questionnaire, and explains why.</li>
<li><strong>Feedback:</strong> the facilitator shares the median, the range and the key arguments, without names.</li>
<li><strong>Revision:</strong> experts revise; those far from the group explain their position.</li>
<li><strong>Repeat</strong> until the spread is small or stops changing. The final median is the forecast.</li>
</ol>
<p><strong>Example (this module's simulation):</strong></p>
<table>
<tr><th></th><th>Median</th><th>Spread</th></tr>
<tr><td>Panel at the start</td><td>4,900</td><td>30%</td></tr>
<tr><td>After the Delphi rounds</td><td>4,900</td><td>3% (below 10% from round 2)</td></tr>
<tr><td>Same people in an open meeting, deferring to the senior expert (who started at 7,500)</td><td>7,495</td><td>—</td></tr>
</table>
<p>The open meeting ends where the most senior voice started; Delphi ends where the evidence points.</p>
<p><strong>Key takeaway:</strong> independent, anonymous, iterative: designed to remove anchoring on a dominant voice.</p>`,
    tip: 'Contrast it with an open meeting: Delphi is designed to remove anchoring on a dominant voice.' },
  { q: 'What is a sales-force composite, and how do you correct its biases?',
    a: `<p><strong>Each salesperson forecasts their own territory or accounts, and the estimates are added up into region and total forecasts. It uses the people closest to customers, but they are not forecasting experts and their numbers carry bias, which is corrected by measuring each person's track record.</strong></p>
<ul>
<li><strong>Benefits (from the course):</strong> the sales force's in-depth knowledge and experience of their territories, and a large base of estimates.</li>
<li><strong>Drawbacks (from the course):</strong> salespeople are not forecasting experts and cannot use advanced methods, and the circumstances in their territory can make them more optimistic or pessimistic than justified.</li>
<li><strong>Incentive bias (general practice):</strong> optimism to secure supply, or low numbers when the forecast sets their quota.</li>
</ul>
<p><strong>How to correct it:</strong></p>
<ul>
<li><strong>Scale by past bias:</strong> past bias = historical forecast ÷ actual − 1; corrected estimate = estimate ÷ (1 + past bias).</li>
<li><strong>Separate forecast from quota:</strong> so the number is not negotiated.</li>
<li><strong>Measure it:</strong> compare with the statistical baseline using forecast value added.</li>
</ul>
<p><strong>Example (this module):</strong> Rep D has forecast 25% too high on average, so their 750 becomes 750 ÷ 1.25 = <strong>600</strong>. Across the team, the correction takes the total from <strong>2,260</strong> to <strong>2,016</strong> (<strong>−10.8%</strong>).</p>
<p><strong>Key takeaway:</strong> keep the customer knowledge, remove the measured bias, and keep the forecast separate from the quota.</p>`,
    tip: 'Name the incentive problem (sandbagging vs over-forecasting): it is the real-world issue.' },
  { q: 'When would you use qualitative forecasting instead of a statistical model?',
    a: `<p><strong>When history is missing, too short, or no longer representative. The course states the objective of qualitative forecasting as an unbiased, reasoned judgment about the factors that influence the forecast, which is exactly what the data cannot supply in those cases.</strong></p>
<ul>
<li><strong>No history:</strong> a product launch, a new market or channel.</li>
<li><strong>Too short:</strong> too few periods for a statistical model to estimate trend or season.</li>
<li><strong>Not representative:</strong> a structural break such as new regulation, a lost major customer or a market shock.</li>
<li><strong>Long range:</strong> strategic volumes beyond what history can reasonably extrapolate.</li>
</ul>
<p><strong>The methods (from the course):</strong> executive opinions, the Delphi method and sales-force estimates.</p>
<p><strong>In steady state:</strong> judgment works best as a structured overlay on a statistical baseline, added only for information the model does not have.</p>
<p><strong>What is the trade-off?</strong> Judgment can see what the data cannot, but it brings bias; statistics are unbiased about the past but blind to the new. Use judgment where the data is blind, and measure it.</p>
<p><strong>Key takeaway:</strong> qualitative for missing or broken history; measure it with FVA, and drop it when it stops beating the baseline.</p>`,
    tip: 'End with "measure it with FVA": qualitative does not mean unaccountable.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Delphi & Sales-Force Composite',
    subtitle: 'When history is missing or misleading, the forecast comes from people. Qualitative methods turn individual opinions into a structured, less biased estimate: anonymous expert rounds (Delphi), territory roll-ups from the field (sales-force composite), or a senior panel (executive opinion).',
    tabs: [
      { id: 'live', label: '👥 Run a Delphi panel' },
      { id: 'methods', label: '📋 Delphi & sales-force composite', content: methodsTab() },
      { id: 'tradeoffs', label: '⚖️ Benefits & drawbacks', content: tradeoffsTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

const MODES = [{ value: 'delphi', label: 'Delphi — anonymous median feedback' }, { value: 'meeting', label: 'Open meeting — defer to the senior voice' }];

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'dl',
    height: 500,
    caption: 'An illustrative panel of seven experts estimates first-year unit sales for a new cargo e-bike that has no history. Each line is one expert\'s estimate, round by round; the shaded band is the panel\'s <b>interquartile range</b> (middle half) and the white line its <b>median</b>. The bars below show the spread (IQR ÷ median) each round; the dashed line is the 10% convergence target. Run the rounds, change how readily experts revise, or switch to an open meeting.',
    controls: select('dl-mode', 'Process', MODES, 'delphi') + slider('dl-pull', 'Willingness to revise ×', 0.2, 1.6, 0.1, 1) + slider('dl-rounds', 'Rounds', 2, 6, 1, 4),
    controls2: button('dl-run', '▶ Run the rounds') + button('dl-reset', '↺ Show round 0 only'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Round 0 is the independent, written first estimates — wide apart. In <strong>Delphi</strong>, each expert then sees only the anonymous median and quartiles (plus, in a real study, the reasons given by those far from the middle) and revises. The band narrows round by round around the group's centre; the most confident expert moves least.</p>
    <p>Switch to an <strong>open meeting</strong>: the same people, but estimates are spoken aloud and everyone defers to the most senior person. It "converges" even faster — onto one person's number. Delphi does not make the forecast right; it stops one voice from setting it.</p>
    <p><strong>Interview angle:</strong> anonymity, iteration with controlled feedback, and a statistical summary (the median) are the three features that define Delphi.</p>`);

  const canvas = tab.querySelector('#dl-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let mode = 'delphi', pull = 1, rounds = 4, shown = 4, hover = -1, raf = null, geo = null;
  const COLORS = PANEL.map((_, i) => SERIES_COLORS[i]);

  function draw() {
    const res = delphi({ rounds, pull, mode });
    shown = Math.min(shown, rounds);
    const box = { x: 56, y: 34, w: 560, h: 300 };
    const all = res.flatMap(r => r.estimates);
    const T = niceTicks(Math.min(...all) * 0.95, Math.max(...all) * 1.02, 5);
    const xOf = linear(0, rounds, box.x + 20, box.x + box.w - 20), yOf = linear(T.lo, T.hi, box.y + box.h, box.y);
    geo = { xOf, box };
    clear(ctx);
    drawLegend(ctx, 56, 14, [{ label: 'Panel median', color: DPV.text }, { label: 'Interquartile range', color: C.teal, kind: 'box' }, { label: 'One expert', color: C.violet, kind: 'dot' }]);
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
    for (const v of T.ticks) { ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(box.x, yOf(v)); ctx.lineTo(box.x + box.w, yOf(v)); ctx.stroke(); ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.fillText(fmt(v), box.x - 6, yOf(v)); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let r = 0; r <= rounds; r++) { ctx.fillStyle = r <= shown ? DPV.text : DPV.muted; ctx.fillText(r === 0 ? 'Round 0 (independent)' : `Round ${r}`, xOf(r), box.y + box.h + 6); }
    if (hover >= 0) { ctx.strokeStyle = 'rgba(226,232,240,0.3)'; ctx.beginPath(); ctx.moveTo(xOf(hover), box.y); ctx.lineTo(xOf(hover), box.y + box.h); ctx.stroke(); }
    const vis = res.slice(0, shown + 1);
    // IQR band and median
    ctx.beginPath();
    vis.forEach((r, i) => (i ? ctx.lineTo(xOf(r.round), yOf(r.q3)) : ctx.moveTo(xOf(r.round), yOf(r.q3))));
    for (let i = vis.length - 1; i >= 0; i--) ctx.lineTo(xOf(vis[i].round), yOf(vis[i].q1));
    ctx.closePath(); ctx.fillStyle = C.teal; ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1;
    // experts
    PANEL.forEach((p, i) => {
      ctx.strokeStyle = COLORS[i]; ctx.lineWidth = p.senior ? 2.4 : 1.4; ctx.setLineDash(p.senior ? [] : []);
      ctx.beginPath(); vis.forEach((r, k) => (k ? ctx.lineTo(xOf(r.round), yOf(r.estimates[i])) : ctx.moveTo(xOf(r.round), yOf(r.estimates[i])))); ctx.stroke();
      ctx.fillStyle = COLORS[i];
      vis.forEach(r => { ctx.beginPath(); ctx.arc(xOf(r.round), yOf(r.estimates[i]), p.senior ? 4.5 : 3.2, 0, Math.PI * 2); ctx.fill(); });
    });
    ctx.strokeStyle = DPV.text; ctx.lineWidth = 2.2; ctx.setLineDash([6, 3]);
    ctx.beginPath(); vis.forEach((r, i) => (i ? ctx.lineTo(xOf(r.round), yOf(r.median)) : ctx.moveTo(xOf(r.round), yOf(r.median)))); ctx.stroke(); ctx.setLineDash([]);
    const cur = res[shown];
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`median ${fmt(cur.median)}`, Math.min(xOf(shown) + 8, box.x + box.w - 70), yOf(cur.median) - 4);
    // expert list
    const lx = 640;
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = DPV.muted; ctx.textBaseline = 'middle';
    ctx.fillText(`ESTIMATES · ROUND ${shown}`, lx, 40);
    const order = PANEL.map((p, i) => i).sort((a, b) => cur.estimates[b] - cur.estimates[a]);
    order.forEach((i, k) => {
      const y = 62 + k * 34;
      ctx.fillStyle = COLORS[i]; ctx.beginPath(); ctx.arc(lx + 5, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = DPV.text; ctx.font = `${PANEL[i].senior ? 'bold ' : ''}10px system-ui`;
      ctx.fillText(PANEL[i].role + (PANEL[i].senior ? ' (senior)' : ''), lx + 14, y - 6);
      ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui';
      ctx.fillText(`${fmt(PANEL[i].start)} → ${fmt(cur.estimates[i])}`, lx + 14, y + 8);
    });
    // spread bars
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Spread each round (IQR ÷ median)', 56, 372);
    const sb = drawBars(ctx, { x: 56, y: 386, w: 560, h: 80 }, {
      labels: res.map(r => (r.round === 0 ? 'R0' : `R${r.round}`)), values: res.map((r, i) => (i <= shown ? r.spread : null)),
      yMin: 0, yMax: Math.max(0.3, res[0].spread) * 1.2, valueFmt: v => pct(v, 0), yFmt: v => pct(v, 0), ticks: 3,
      colorOf: v => (v < 0.1 ? C.green : C.amber),
    });
    ctx.strokeStyle = C.green; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(56, sb.yOf(0.1)); ctx.lineTo(616, sb.yOf(0.1)); ctx.stroke(); ctx.setLineDash([]);

    const conv = roundsToConverge(res);
    $('#dl-pull-val').textContent = pull.toFixed(1);
    $('#dl-rounds-val').textContent = rounds;
    const h = hover >= 0 && hover <= shown ? res[hover] : null;
    $('#dl-status').textContent = h
      ? `Round ${h.round}: median ${fmt(h.median)} · quartiles ${fmt(h.q1)}–${fmt(h.q3)} · spread ${pct(h.spread, 0)}`
      : `Showing round ${shown} of ${rounds} · hover a round to read its summary`;
    $('#dl-ledger').innerHTML = cards([
      { color: C.slate, title: 'Round 0 (independent)', body: `Median <b>${fmt(res[0].median)}</b>, middle half between ${fmt(res[0].q1)} and ${fmt(res[0].q3)} — spread <b>${pct(res[0].spread, 0)}</b>.` },
      { color: C.teal, title: `Round ${shown}`, body: `Median <b>${fmt(cur.median)}</b>, spread <b>${pct(cur.spread, 0)}</b> (${pct(1 - cur.spread / res[0].spread, 0)} narrower than round 0).` },
      { color: conv == null ? C.amber : C.green, title: 'Convergence (spread < 10%)', body: conv == null ? `Not reached in ${rounds} rounds — stop when estimates stabilise, and report the remaining spread as uncertainty.` : `Reached in round <b>${conv}</b>.` },
      { color: mode === 'meeting' ? C.red : C.violet, title: mode === 'meeting' ? 'Anchored on one voice' : 'Where the senior voice ended', body: mode === 'meeting' ? `The group has moved to <b>${fmt(cur.median)}</b> — next to the senior expert's ${fmt(PANEL.find(p => p.senior).start)}, not the panel's independent median of ${fmt(res[0].median)}.` : `The senior expert started at ${fmt(PANEL.find(p => p.senior).start)} and still sits at ${fmt(cur.estimates[PANEL.findIndex(p => p.senior)])} — an outlier who would be asked to justify the number.` },
    ]);
  }

  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = null; };
  function run() {
    stop(); shown = 0; draw();
    let last = 0;
    const tick = now => {
      if (!last) last = now;
      if (now - last > 650) { last = now; shown++; draw(); if (shown >= rounds) { raf = null; return; } }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  $('#dl-mode').addEventListener('change', e => { stop(); mode = e.target.value; shown = rounds; draw(); });
  $('#dl-pull').addEventListener('input', e => { stop(); pull = +e.target.value; shown = rounds; draw(); });
  $('#dl-rounds').addEventListener('input', e => { stop(); rounds = +e.target.value; shown = rounds; draw(); });
  $('#dl-run').addEventListener('click', run);
  $('#dl-reset').addEventListener('click', () => { stop(); shown = 0; draw(); });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return;
    const p = canvasPoint(canvas, e);
    let h = -1;
    if (p.x >= geo.box.x && p.x <= geo.box.x + geo.box.w && p.y < 360) h = Math.max(0, Math.min(rounds, Math.round(geo.xOf.invert(p.x))));
    if (h !== hover) { hover = h; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = -1; draw(); });
  draw();
  return () => stop();
}

function methodsTab() {
  const f = FACTS();
  const s = salesForceComposite();
  return scroll(
    section('Objective of qualitative forecasting', '',
      prose('<p>The aim is an <b>unbiased, reasoned</b> estimate of the factors that will drive demand when the history cannot tell you — a launch, a new market, a structural break. "Unbiased" is the hard part: people are optimistic about their own products, anchor on the first number they hear, and defer to seniority. Each qualitative method is a way of structuring judgment to limit those biases.</p>')) +
    section('The Delphi mechanism', 'A facilitator runs anonymous rounds with controlled feedback.',
      table(['Step', 'What happens', 'Why'], [
        ['1 · Panel', 'Choose experts with different views of the market: product, sales, marketing, supply, finance, digital/web analytics', 'Diversity of information'],
        ['2 · Round 1', 'Each expert answers a questionnaire independently, with reasons', 'No anchoring on others'],
        ['3 · Feedback', 'The facilitator shares the anonymous median, range and key arguments', 'Learn from reasons, not rank'],
        ['4 · Revise', 'Experts revise; those far from the median explain why they stay there', 'Outliers must argue, not just insist'],
        ['5 · Repeat', 'Until estimates converge or stop moving (typically 2–4 rounds)', 'Stability, not forced unanimity'],
        ['6 · Result', 'The final median, with the remaining spread as a measure of uncertainty', 'A transparent, auditable number'],
      ]) +
      cards([
        { color: C.teal, title: 'In the simulation', body: `The panel starts with a median of <b>${fmt(f.startMedian)}</b> and a spread of ${pct(f.startSpread, 0)}. After four Delphi rounds the median is <b>${fmt(f.delphiFinalMedian)}</b> and the spread ${pct(f.delphiFinalSpread, 0)}${f.delphiRounds != null ? ` (below 10% from round ${f.delphiRounds})` : ''}.` },
        { color: C.red, title: 'The same people in an open meeting', body: `Deferring to the senior expert (who started at ${fmt(f.seniorStart)}), the group ends at <b>${fmt(f.meetingFinalMedian)}</b>. Anonymity is what keeps one voice from setting the number.` },
      ])) +
    section('Sales-force composite and consolidated responses', 'Each rep forecasts their territory; the estimates are consolidated bottom-up and corrected for each rep\'s track record.',
      table(['Rep', 'Territory', 'Estimate', 'Past bias', 'Corrected = estimate ÷ (1 + bias)'],
        s.rows.map(r => [r.rep, `${r.territory} (${r.region})`, fmt(r.estimate), (r.pastBias >= 0 ? '+' : '') + pct(r.pastBias, 0), fmt(r.adjusted)])) +
      table(['Consolidated', 'Raw', 'Corrected'], [...s.regions.map(r => [r.region, fmt(r.raw), fmt(r.adjusted)]), ['Total', fmt(s.raw), fmt(s.adjusted)]]) +
      prose(`<p>Past bias is each rep's historical forecast ÷ actual − 1: Rep D has forecast 25% too high on average, so their 750 becomes 750 ÷ 1.25 = 600. Consolidated, the correction takes the total from ${fmt(f.sfcRaw)} to ${fmt(f.sfcAdjusted)} (${pct(f.sfcCorrection)}). Bias is measured with the same metric as statistical forecasts — see <a href="#dp-accuracy">MAD · MAPE · WMAPE · Bias</a>.</p>`)) +
    section('Executive opinion', 'The third classic method.',
      prose('<p>A small group of senior managers agrees a number, often for long-range or aggregate volumes. It is fast and draws on strategic knowledge, but it is exactly the setting where seniority and optimism dominate — the open-meeting failure mode in the simulation. Use it for direction, document its assumptions, and check it against a baseline.</p>'))
  );
}

function tradeoffsTab() {
  return scroll(
    section('Benefits and drawbacks', '',
      table(['Method', 'Benefits', 'Drawbacks'], [
        ['Delphi', 'No history needed; anonymity limits anchoring and seniority bias; reasons are documented; the spread shows uncertainty', 'Slow (rounds take weeks); depends on panel quality; can converge on a shared blind spot; panel fatigue'],
        ['Sales-force composite', 'Uses the people closest to customers and territories; a large sample of opinions; reps own the number', 'Reps are not forecasting experts and lack statistical tools; swayed by recent wins or losses in their territory; incentives (quota vs supply) bias the input'],
        ['Executive opinion', 'Fast; brings strategy and market knowledge; good for long-range aggregates', 'Dominated by seniority and optimism; hard to audit; individual accountability is diffuse'],
      ])) +
    section('Making judgment accountable', 'Qualitative does not mean unmeasured.',
      cards([
        { color: C.teal, title: 'Track every input', body: 'Store each person\'s forecast as its own version and score it against actuals, exactly like a model.' },
        { color: C.violet, title: 'Correct for bias', body: 'A rep who is reliably 20% high can be scaled; a consistent under-forecaster too. The correction is only as good as the track record behind it.' },
        { color: C.amber, title: 'Forecast value added', body: 'Compare the judgment to the statistical baseline (or naïve). If it does not reduce error, it is effort without value. See <a href="#dp-fva">Forecast Value Added</a>.' },
        { color: C.pink, title: 'Separate forecast from target', body: 'When the forecast sets the quota, reps sandbag; when it secures supply, they inflate. Keep the forecast an unbiased estimate and set targets separately.' },
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Delphi forces everyone to agree.', 'It aims for convergence but reports remaining disagreement; a stable spread is a valid result.'],
        ['Convergence means the forecast is right.', 'It means the panel agrees. A panel with a shared blind spot converges confidently on the wrong number.'],
        ['The sales team knows best, so take their number.', 'They know their customers; they are also biased by incentives and recency. Consolidate, correct and measure.'],
        ['Qualitative forecasting is only for launches.', 'Also for structural breaks, new channels and long-range volumes — and as an overlay on stable items when an event is coming.'],
      ])) +
    section('In o9', '',
      prose('<p>Qualitative input enters the o9 planning process as stakeholder forecasts — sales, marketing and other inputs captured alongside the statistical forecast and blended into consensus. Good practice is to track accuracy and FVA per input; the o9 DP Product Guide lists Forecast Value Add and Consensus Forecast Creation under Collaborative Demand Planning but only by name, so this is taught at map level; see <a href="#dp-consensus">Weighted Consensus</a> and <a href="#dp-judgment">Overrides & Stakeholders</a>.</p>'))
  );
}
