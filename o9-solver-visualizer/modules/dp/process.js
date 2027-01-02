// dp/process.js — The Demand Planning Process (DP Foundations).
// Canvas: the six-step planning cycle as a wheel. A token travels round it
// (play / step); click a segment to see that step's owner, inputs and
// outputs, and the numbers the step produces for one engine series this cycle:
// outliers corrected, the statistical forecast, the sales and marketing
// inputs, the weighted consensus, the dependent demand it implies, and the
// released plan after the time fence. cycle() is pure and tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawBars, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { weightedConsensus, applyTimeFence } from '../../sim/dp/consensus.js';
import { tunedFit } from '../../sim/dp/backtest.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button, animate } from './shared.js';

export const STEPS = [
  { short: 'Prepare data', title: '1 · Prepare structures & history', owner: 'Central planning team (demand planners + master data)', color: C.blue,
    inputs: 'Raw orders / shipments, master data changes: new products, changed product groups, deactivated items', outputs: 'Clean, correctly structured history — stock-outs, data errors and one-off events corrected' },
  { short: 'Stat forecast', title: '2 · Compute the statistical forecast', owner: 'Demand planner (the forecast engine does the maths)', color: C.teal,
    inputs: 'Cleansed history, segment, candidate models', outputs: 'Statistical baseline forecast by item × location × month, with its backtest error' },
  { short: 'Judgment', title: '3 · Judgmental forecasting', owner: 'Sales, marketing, product management', color: C.pink,
    inputs: 'The statistical forecast; promotions, launches, customer feedback, price changes', outputs: 'Departmental forecasts and overrides, each with its reason' },
  { short: 'Consensus', title: '4 · Consensus forecasting', owner: 'Demand review meeting, chaired by demand planning', color: C.violet,
    inputs: 'Statistical and judgmental forecasts, their past accuracy', outputs: 'One agreed consensus forecast; open issues resolved' },
  { short: 'Dependent', title: '5 · Plan dependent demand', owner: 'Demand planning with supply / product planning', color: C.amber,
    inputs: 'Consensus forecast, BOM of key components, bundles', outputs: 'Implied key-component demand; feasibility and bundle effects checked' },
  { short: 'Release', title: '6 · Release the forecast', owner: 'Demand planning lead (formal approval)', color: C.green,
    inputs: 'Consensus forecast, last cycle\'s released plan, time-fence rules', outputs: 'Approved, published plan that supply, finance and sales consume' },
];

const SERIES = [
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promo-driven' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'HELMET@DC-NORTH', label: 'HELMET @ DC-NORTH — stable (one data error)' },
  { value: 'E-BIKE@DC-SOUTH', label: 'E-BIKE @ DC-SOUTH — trending' },
];
export const NEAR = 4;   // the near-term window the cards and bars sum over

/**
 * One planning cycle for a group, as numbers per step.
 *   statWeight — weight on the statistical stream in consensus; sales and
 *                marketing share the rest equally (engine default 0.5).
 * The previous plan is last cycle's statistical forecast (the winning model
 * refit on history up to the month before), shifted to this cycle's months.
 * Release applies the engine's time fence: month 1 frozen, months 2–3 capped
 * at ±10 % of the previous plan.
 */
export function cycle(key, { statWeight = 0.5 } = {}, run = getRun()) {
  const g = run.groups.find(x => x.key === key);
  const sum = a => a.slice(0, NEAR).reduce((s, v) => s + v, 0);
  const rest = (1 - statWeight) / 2;
  const cons = weightedConsensus({ stat: g.forecast, sales: g.inputs.sales, marketing: g.inputs.marketing }, { stat: statWeight, sales: rest, marketing: rest });
  const y = g.cleansed.slice(g.offset);
  const fixed = (g.fixedFor && g.fixedFor[g.winner.name]) || {};
  const previous = tunedFit(g.winner.name, y.slice(0, -1), fixed, run.horizon + 1).forecast.slice(1);
  const fence = applyTimeFence(previous, cons.forecast, { frozen: 1, slush: 3, tolerance: 0.1 });
  const isBike = key.includes('BIKE');
  return {
    key,
    history3: g.history.slice(run.history - NEAR).reduce((s, v) => s + v, 0),
    corrections: g.changes.map(c => ({ label: run.labels[c.t], from: c.from, to: c.to })),
    model: g.winner.label, backtestWmape: g.winner.wmape,
    stat: sum(g.forecast), sales: sum(g.inputs.sales), marketing: sum(g.inputs.marketing),
    consensus: sum(cons.forecast), weights: cons.weights,
    wheels: isBike ? 2 * sum(cons.forecast) : null,
    previous: sum(previous), released: sum(fence.plan), fenceEvents: fence.events,
    plan: fence.plan, consensusPlan: cons.forecast, previousPlan: previous,
  };
}

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const h = run.groups.find(g => g.key === 'HELMET@DC-NORTH');
  const k = cycle('KIDS-BIKE@DC-NORTH', {}, run);
  return {
    helmetCorrections: h.changes.length,
    helmetCorrection: h.changes[0] ? { label: run.labels[h.changes[0].t], from: h.changes[0].from, to: h.changes[0].to } : null,
    kids: k,
  };
}

export const IQ = [
  { q: 'Walk me through a demand planning cycle.',
    a: `<p><strong>The course describes six steps: prepare structures and history, compute the statistical forecast, add judgmental forecasts, agree a consensus, plan dependent demand where DP needs it, and release the forecast. Accuracy is then measured and the cycle repeats.</strong></p>
<ol>
<li><strong>Prepare structures and history:</strong> master data (new, changed and discontinued items, reorganised product groups) and history cleansing. For example, shipments during stock-outs understate demand and must be corrected, or the statistical method learns the false dip.</li>
<li><strong>Statistical forecast:</strong> computed on the updated, cleansed history.</li>
<li><strong>Judgmental forecasting:</strong> sales, marketing and product management add what history cannot know, such as promotions, customer feedback and new products.</li>
<li><strong>Consensus:</strong> a consensus meeting resolves open issues, such as differing views of a promotion's effect in a region, and agrees one number.</li>
<li><strong>Dependent demand:</strong> only where DP needs it: a constrained key component, a key component that limits market demand, or product bundles.</li>
<li><strong>Release:</strong> formal approval and technical release, which makes the forecast available to other processes.</li>
</ol>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH, next 4 months):</strong></p>
<table>
<tr><th>Stage</th><th>Units</th></tr>
<tr><td>Statistical forecast (causal regression)</td><td>385</td></tr>
<tr><td>Sales input</td><td>431 (+11.7%)</td></tr>
<tr><td>Marketing input</td><td>443</td></tr>
<tr><td>Consensus: 0.5 × stat + 0.25 × sales + 0.25 × marketing</td><td>411</td></tr>
<tr><td>Released after the time fence</td><td>409</td></tr>
</table>
<p>The released total is slightly lower because the first month sits in the frozen zone: the consensus asked for 82.7 there, and the previously released 81.0 was kept.</p>
<p><strong>Key takeaway:</strong> name the hand-offs between steps, and close the loop: measurement at the end feeds preparation at the start of the next cycle.</p>`,
    tip: 'Name the hand-offs and the owners, not just the steps, and close the loop with measurement.' },
  { q: 'Why does history need cleansing before the statistical forecast?',
    a: `<p><strong>Statistical methods treat history as a fair sample of demand, but recorded history is not always demand. Stock-outs, data errors and one-off events distort it, and a model trained on that learns the wrong level or season.</strong></p>
<ul>
<li><strong>Stock-outs:</strong> shipments fall because the shelf was empty, not because customers wanted less. The course's own example: shipment data must be corrected for past stock-outs, otherwise they influence the statistical forecast.</li>
<li><strong>Data errors:</strong> a mis-keyed quantity creates a spike that never happened.</li>
<li><strong>One-off events:</strong> a single large order that will not repeat.</li>
<li><strong>Master-data changes:</strong> a new item needs history from somewhere (often a similar item), and discontinued items must stop receiving a forecast.</li>
</ul>
<p><strong>What is not an error:</strong> a known, repeatable cause such as a promotion. That is kept and modelled as a driver, not flattened away.</p>
<p><strong>Example (the engine's data):</strong> one HELMET month, Sep Y2, was recorded as <strong>405</strong>, about three times the normal level. The engine's outlier detector corrected it to <strong>133</strong> before any model saw it.</p>
<p><strong>Key takeaway:</strong> correct what is wrong (errors, stock-outs), model what is real (promotions, holidays).</p>`,
    tip: 'Distinguish "correct it" (errors, stock-outs) from "model it" (promotions, holidays).' },
  { q: 'How should the consensus meeting weigh different departments\' forecasts?',
    a: `<p><strong>By track record. The course says each department's contribution to the consensus can be set from the average forecast accuracy it achieved in the past, which needs feedback reports that separate the quality of statistical and judgmental inputs.</strong></p>
<ul>
<li><strong>Accuracy-based weights:</strong> an input that has historically improved the forecast gets more weight; one that has added error gets less.</li>
<li><strong>Feedback to planners:</strong> each contributor should see the quality of their own inputs. Reports must distinguish statistical forecast accuracy from the accuracy of the judgmental adjustments.</li>
<li><strong>Use of meeting time:</strong> the meeting is for open issues, such as differing opinions on a promotion's effect in a region, not for re-arguing every number.</li>
</ul>
<p><strong>Ways to combine statistics and judgment (from the course):</strong></p>
<table>
<tr><th>Method</th><th>How it works</th></tr>
<tr><td>Combined forecast</td><td>Statistical and judgmental numbers combined with a predefined weighting</td></tr>
<tr><td>Revised extrapolation</td><td>The planner adjusts the statistical forecast by hand for domain knowledge</td></tr>
<tr><td>Revised judgmental</td><td>Departments build their own number, then combine it with the statistical forecast</td></tr>
<tr><td>Rule-based</td><td>Structured expert rules choose and combine methods</td></tr>
</table>
<p><strong>Example (this module):</strong> for KIDS-BIKE the weights are stat 50%, sales 25%, marketing 25%: 0.5 × 385 + 0.25 × 431 + 0.25 × 443 = <strong>411</strong>. The sales input runs 11.7% above the statistical forecast, which is exactly the kind of pattern accuracy feedback would reveal.</p>
<p><strong>Key takeaway:</strong> consensus weighting should be measured, not political, and forecast value added is the measure.</p>`,
    tip: 'Mention accuracy-based weighting and feedback reports: interviewers want to hear consensus is measured, not political.' },
  { q: 'What is re-run every cycle, and what less often?',
    a: `<p><strong>Everything that depends on new data runs every cycle; structural choices such as models, segments and hierarchies are reviewed less often, so the plan does not jump around for no business reason. The cadences below are general practice; the course does not prescribe them.</strong></p>
<table>
<tr><th>Activity</th><th>Typical frequency</th><th>Why</th></tr>
<tr><td>Load actuals, cleanse the newest periods</td><td>Every cycle</td><td>The forecast must start from the latest data</td></tr>
<tr><td>Rerun the statistical forecast</td><td>Every cycle</td><td>New data moves level, trend and season</td></tr>
<tr><td>Collect inputs, demand review, release</td><td>Every cycle</td><td>Market intelligence changes faster than history</td></tr>
<tr><td>Measure accuracy, bias, FVA</td><td>Every cycle</td><td>The released version is what gets scored</td></tr>
<tr><td>Re-segment, re-select models, retune parameters</td><td>Periodically or when accuracy drops</td><td>Changing models every cycle makes the forecast unstable</td></tr>
<tr><td>Hierarchies, time fences, roles</td><td>Rarely, or when the business changes</td><td>Changing them often breaks comparability</td></tr>
</table>
<p><strong>What is the trade-off?</strong> Re-selecting models often makes the forecast more responsive, but each switch can move the plan even when demand has not changed ("model nervousness"), and supply reacts to every move. Reviewing less often gives a stabler plan, at the risk of keeping a model after demand has changed.</p>
<p><strong>Key takeaway:</strong> data reruns every cycle; structure changes only on a schedule or an alert.</p>`,
    tip: 'The phrase "forecast stability vs responsiveness" lands well here.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'The Demand Planning Process',
    subtitle: 'Every planning cycle runs the same six steps: prepare the data, compute a statistical forecast, add judgment, agree a consensus, check dependent demand, and release one approved number. Each step has an owner, an input and an output — and the cycle repeats every period.',
    tabs: [
      { id: 'live', label: '🔄 Run the cycle' },
      { id: 'steps', label: '📋 Steps, owners & hand-offs', content: stepsTab() },
      { id: 'cadence', label: '⏱️ Cadence & best practice', content: cadenceTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function wrap(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'prc',
    height: 440,
    caption: 'Left: the six-step cycle. The white token walks the steps when you press <b>Play</b>; <b>click a segment</b> to stop on it. Right: the selected step\'s owner, inputs and outputs, and the numbers it produced this cycle for the series you pick (all from the forecast engine). The bars compare the next-4-month totals at each stage — the step you are on is highlighted.',
    controls: select('prc-series', 'Series', SERIES, SERIES[0].value) + slider('prc-w', 'Consensus weight on stat', 0, 100, 5, 50),
    controls2: button('prc-play', '▶ Play cycle') + button('prc-next', 'Next step →') + button('prc-reset', 'Back to step 1'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The cycle turns raw history into one released number. Steps 1–2 are objective (data and maths), step 3 adds human knowledge, step 4 reconciles the views, step 5 checks what the forecast implies below the sold item, and step 6 locks it in. The bars show how the near-term number changes along the way — the sales input usually runs high, marketing adds promotion lifts, the consensus lands in between, and the time fence stops the first month from moving at all.</p>
    <p>Move the <b>consensus weight</b> to see how much the agreed number depends on whose voice counts. <b>Interview angle:</b> "the consensus should be weighted by each input's track record, and every step's value measured with FVA."</p>`);

  const canvas = tab.querySelector('#prc-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  let key = SERIES[0].value, statWeight = 0.5, step = 0, playing = false, phase = 0, lastT = null;
  const $ = s => tab.querySelector(s);
  const CX = 196, CY = 220, R1 = 168, R0 = 78;
  let res = cycle(key, { statWeight });

  function stepNumbers(i, r) {
    switch (i) {
      case 0: return r.corrections.length ? r.corrections.map(c => `${c.label}: ${fmt(c.from)} → ${fmt(c.to)} corrected`).join('; ') : 'No outliers found — history used as recorded.';
      case 1: return `${r.model}; backtest WMAPE ${pct(r.backtestWmape)}. Next 4 months: ${fmt(r.stat)}.`;
      case 2: return `Sales says ${fmt(r.sales)}, marketing says ${fmt(r.marketing)} for the next 4 months.`;
      case 3: return `Weights stat ${pct(r.weights.stat, 0)} · sales ${pct(r.weights.sales, 0)} · marketing ${pct(r.weights.marketing, 0)} → consensus ${fmt(r.consensus)}.`;
      case 4: return r.wheels != null ? `2 wheels per bike → ${fmt(r.wheels)} wheels implied for the next 4 months.` : 'No key component or bundle in this illustration — nothing to explode here.';
      default: return `Last cycle planned ${fmt(r.previous)}; released ${fmt(r.released)} after the fence (${r.fenceEvents.length} change(s) held or capped).`;
    }
  }

  function draw(now) {
    if (playing && now != null) {
      if (lastT != null) phase += (now - lastT) / 1400;
      lastT = now;
      if (phase >= 1) { phase = 0; step = (step + 1) % 6; }
    }
    clear(ctx);
    const seg = (Math.PI * 2) / 6, start = -Math.PI / 2;
    STEPS.forEach((s, i) => {
      const a0 = start + i * seg + 0.02, a1 = start + (i + 1) * seg - 0.02;
      ctx.beginPath(); ctx.arc(CX, CY, R1, a0, a1); ctx.arc(CX, CY, R0, a1, a0, true); ctx.closePath();
      ctx.fillStyle = s.color; ctx.globalAlpha = i === step ? 0.9 : 0.28; ctx.fill(); ctx.globalAlpha = 1;
      if (i === step) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.stroke(); }
      const am = (a0 + a1) / 2, rm = (R0 + R1) / 2;
      ctx.fillStyle = i === step ? '#0A0E1A' : DPV.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 16px system-ui'; ctx.fillText(String(i + 1), CX + Math.cos(am) * rm, CY + Math.sin(am) * rm - 9);
      ctx.font = 'bold 10px system-ui'; ctx.fillText(s.short, CX + Math.cos(am) * rm, CY + Math.sin(am) * rm + 8);
    });
    // token
    const ta = start + (step + (playing ? phase : 0.5)) * seg, tr = R1 + 12;
    ctx.fillStyle = DPV.text; ctx.beginPath(); ctx.arc(CX + Math.cos(ta) * tr, CY + Math.sin(ta) * tr, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('one cycle', CX, CY - 8); ctx.fillText('per period', CX, CY + 8);
    // detail panel
    const s = STEPS[step], X = 404, W = 396;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = s.color; ctx.font = 'bold 14px system-ui'; ctx.fillText(s.title, X, 28);
    ctx.font = '10px system-ui';
    let y = 48;
    const field = (lab, txt, col = DPV.text) => {
      ctx.fillStyle = DPV.muted; ctx.font = 'bold 9px system-ui'; ctx.fillText(lab, X, y); y += 13;
      ctx.fillStyle = col; ctx.font = '10px system-ui'; y = wrap(ctx, txt, X, y, W, 13) + 4;
    };
    field('OWNER', s.owner);
    field('INPUTS', s.inputs);
    field('OUTPUTS', s.outputs);
    field('THIS CYCLE', stepNumbers(step, res), s.color);
    // stage bars
    const stages = ['Actual (4 mo)', 'Stat', 'Sales', 'Marketing', 'Consensus', 'Prev. plan', 'Released'];
    const vals = [res.history3, res.stat, res.sales, res.marketing, res.consensus, res.previous, res.released];
    const stepOf = [0, 1, 2, 2, 3, 5, 5];
    const top = Math.max(y + 8, 262);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.fillText('Next-4-month total at each stage (units)', X, top - 4);
    drawBars(ctx, { x: X + 34, y: top + 8, w: W - 34, h: 400 - top }, {
      labels: stages, values: vals, yMin: 0,
      colorOf: (_, i) => (stepOf[i] === step ? STEPS[step].color : '#475569'),
      valueFmt: v => fmt(v),
    });
    $('#prc-w-val').textContent = `${statWeight.toFixed(2)}`;
    $('#prc-status').textContent = `Step ${step + 1} of 6 — ${s.short}${playing ? ' · playing' : ''} · ${key}`;
    return playing;
  }

  function ledger() {
    $('#prc-ledger').innerHTML = cards([
      { color: C.blue, title: 'Step 1 — cleansing', body: res.corrections.length ? `<b>${res.corrections.length}</b> month(s) corrected: ${res.corrections.map(c => `${c.label} ${fmt(c.from)} → ${fmt(c.to)}`).join(', ')}.` : 'No outliers detected in this series.' },
      { color: C.teal, title: 'Step 2 — statistical baseline', body: `<b>${res.model}</b>, next 4 months <b>${fmt(res.stat)}</b>; backtest WMAPE <b>${pct(res.backtestWmape)}</b>.` },
      { color: C.violet, title: 'Step 4 — consensus', body: `<b>${fmt(res.consensus)}</b> for the next 4 months — ${res.consensus >= res.stat ? '+' : ''}${pct(res.consensus / res.stat - 1)} versus the statistical baseline.` },
      { color: C.green, title: 'Step 6 — released', body: `<b>${fmt(res.released)}</b> after the time fence; ${res.fenceEvents.length ? res.fenceEvents.map(e => `${run.labels[run.history + e.t]} ${e.zone === 'frozen' ? 'held' : 'capped'} at ${fmt(e.to)} (asked ${fmt(e.asked)})`).join('; ') : 'no change was blocked'}.` },
    ]);
  }

  const loop = animate(draw);
  const redraw = () => { res = cycle(key, { statWeight }); ledger(); if (!playing) draw(); };
  const setPlay = p => { playing = p; lastT = null; phase = 0; $('#prc-play').textContent = p ? '⏸ Pause' : '▶ Play cycle'; if (p) loop.kick(); else draw(); };
  $('#prc-series').addEventListener('change', e => { key = e.target.value; redraw(); });
  $('#prc-w').addEventListener('input', e => { statWeight = +e.target.value / 100; redraw(); });
  $('#prc-play').addEventListener('click', () => setPlay(!playing));
  $('#prc-next').addEventListener('click', () => { step = (step + 1) % 6; setPlay(false); });
  $('#prc-reset').addEventListener('click', () => { step = 0; setPlay(false); });
  canvas.addEventListener('click', e => {
    const p = canvasPoint(canvas, e), dx = p.x - CX, dy = p.y - CY, r = Math.hypot(dx, dy);
    if (r < R0 || r > R1 + 18) return;
    let a = Math.atan2(dy, dx) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
    step = Math.floor(a / ((Math.PI * 2) / 6)) % 6; setPlay(false);
  });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e), r = Math.hypot(p.x - CX, p.y - CY);
    canvas.style.cursor = r >= R0 && r <= R1 + 18 ? 'pointer' : 'default';
  });
  ledger(); draw();
  return () => loop.stop();
}

function stepsTab() {
  const f = FACTS(), k = f.kids;
  return scroll(
    section('The six steps', 'Owner, input and output of each — the hand-offs are where processes break.',
      table(['Step', 'Owner', 'Input', 'Output'], STEPS.map(s => [s.title, s.owner, s.inputs, s.outputs]))) +
    section('Step 1 in detail — why history must be prepared', '',
      prose(`<p>Master data changes every cycle: new products need a place in the hierarchy (and often a history borrowed from a similar item), product groups get reorganised, discontinued items must stop receiving a forecast. History itself needs correcting: if shipments fell because the shelf was empty, the record understates demand, and a statistical model would learn that false dip. In our dataset one HELMET month was keyed three times too high; the engine's rolling-band detector corrected <b>${f.helmetCorrection ? `${f.helmetCorrection.label} from ${fmt(f.helmetCorrection.from)} to ${fmt(f.helmetCorrection.to)}` : 'nothing'}</b> before any model saw it.</p>`)) +
    section('Steps 2–3 — statistics plus judgment', 'Mathematical methods are unbiased about the past; people know about the future.',
      table(['Way to combine them', 'How it works'], [
        ['Revised judgmental forecast', 'Departments build their own number from history and causal knowledge, then combine it with the statistical forecast.'],
        ['Combined forecast', 'A formal, pre-agreed weighting of statistical and judgmental numbers (what the canvas\'s weight slider does).'],
        ['Revised extrapolation', 'The planner adjusts the statistical forecast by hand to reflect domain knowledge (a promotion, a lost customer).'],
        ['Rule-based forecast', 'Structured expert rules choose and combine methods, based on experience or past research.'],
        ['Econometric forecast', 'Regression on causal drivers — strongest for longer-range forecasts.'],
      ])) +
    section('Worked example — KIDS-BIKE @ DC-NORTH this cycle', 'Next-4-month totals, engine numbers; equal weight to sales and marketing.',
      table(['Stage', 'Units', 'What happened'], [
        ['Statistical forecast', fmt(k.stat), k.model],
        ['Sales input', fmt(k.sales), `${pct(k.sales / k.stat - 1)} vs stat — the usual optimism`],
        ['Marketing input', fmt(k.marketing), 'Knows the promotion calendar, adds the lift'],
        ['Consensus (stat 50%, sales 25%, marketing 25%)', fmt(k.consensus), `0.5 × ${fmt(k.stat)} + 0.25 × ${fmt(k.sales)} + 0.25 × ${fmt(k.marketing)}`],
        ['Previous released plan', fmt(k.previous), 'Last cycle\'s plan for the same four months'],
        ['Released after the time fence', fmt(k.released), `${k.fenceEvents.length} month(s) held (frozen) or capped at ±10% (slushy)`],
      ])) +
    section('Step 5 — dependent demand inside DP', '',
      prose('<p>Most dependent demand is the supply side\'s job (see <a href="#dp-demand-types">Independent vs Dependent</a>). DP looks at it in three cases: a <b>constrained key component</b> that decides whether the forecast is feasible, a <b>key component that caps market demand</b>, and <b>bundles</b> that are forecast as their own item but consume the items inside them — and can cannibalise their standalone sales.</p>')) +
    section('Step 6 — release', '',
      prose('<p>Release is a formal approval plus a technical publish: the plan becomes the version every other process reads. A time fence protects the near term — inside the frozen zone the plan no longer changes, because supply has already acted on it.</p>'))
  );
}

function cadenceTab() {
  return scroll(
    section('Cycle cadence', 'What reruns every cycle, and what is reviewed less often.',
      table(['Activity', 'Typical frequency', 'Why'], [
        ['Load actuals, cleanse the newest periods', 'Every cycle', 'The forecast must start from the latest truth.'],
        ['Rerun the statistical forecast', 'Every cycle', 'New data moves the level, trend and season estimates.'],
        ['Collect sales / marketing inputs, demand review', 'Every cycle', 'Market intelligence changes faster than history.'],
        ['Release and measure accuracy, bias, FVA', 'Every cycle', 'Feedback for the next cycle; the released version is what gets scored.'],
        ['Re-segment, re-select best-fit models, retune', 'Quarterly or on alert', 'Changing models every cycle makes the plan jump without a business reason.'],
        ['Review hierarchies, time fences, process roles', 'Yearly or on change', 'Structural decisions; changing them often breaks comparability.'],
      ])) +
    section('Best practices for demand planning', '',
      cards([
        { color: C.teal, title: 'Balance statistics and collaboration', body: 'Use the statistical baseline as the anchor and collaboration for what it cannot know — neither alone.' },
        { color: C.pink, title: 'Use demand shaping deliberately', body: 'Promotions and pricing are plan inputs, not surprises; plan them as events with expected lift.' },
        { color: C.violet, title: 'Measure at the level decisions are made', body: 'Accuracy by item, location and customer — an aggregate number hides the errors that cause stock-outs.' },
        { color: C.amber, title: 'Feedback to every contributor', body: 'Show each department the accuracy of its own inputs; weight consensus by track record.' },
      ])) +
    section('Benefits of demand-driven forecasting', '',
      table(['Benefit', 'How the process delivers it'], [
        ['Better sales projections', 'A measured baseline plus structured market input gives a revenue forecast finance can rely on.'],
        ['Reduced risk', 'Fewer surprises: inventory, capacity and purchasing are set against an agreed number.'],
        ['Better resource allocation', 'Capacity and labour are booked to the plan, ahead of peaks.'],
        ['Opportunities for growth', 'Seeing demand early lets the business shape it — promotions, new channels, launches.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['The consensus meeting is where the forecast is made.', 'It is where disagreements are resolved. The baseline and inputs must arrive ready.'],
        ['More overrides show a more engaged team.', 'Only if they add value; FVA often shows small overrides make the forecast worse.'],
        ['Release is a formality.', 'It is the contract: the released version is what supply acts on and what accuracy is measured against.'],
        ['The cycle is linear and done once.', 'It repeats every period; measurement at the end feeds preparation at the start.'],
      ])) +
    section('In o9', '',
      prose('<p>The o9 DP Product Guide\'s capability list follows the same sequence — data preparation (for example Outlier Correction), the statistical / ML forecast run, Collaborative Demand Planning inputs, consensus (Consensus Forecast Creation) and Publish Forecast, with a forecast transfer from DP to A&amp;R — though how a tenant hands the plan to supply planning is not described; the individual o9 capabilities are taught at map level in this path. The illustrative engine here mirrors the sequence at a teaching grain; it is not o9\'s engine.</p>'))
  );
}
