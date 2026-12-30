// dp/model-types.js — Quantitative vs Qualitative (Statistical Models).
// Canvas: a model-family decision tree. Pick a series from the forecast
// engine and its profile (history length, drivers, demand class, season,
// trend) answers the questions; the path lights up and lands on a family.
// Click any question to flip its answer and see where you would land instead.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { MODELS } from '../../sim/dp/models.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

// ── The decision tree (pure, tested) ────────────────────────────────────────
// Each question has one "exit" answer that leaves the tree to a leaf; the
// other answer continues to the next question. The last question has a leaf
// on both sides.
export const QUESTIONS = [
  { key: 'history', text: 'Is there any sales history?', exitOn: false,
    leaf: { id: 'qualitative', short: 'Expert judgment', family: 'Qualitative', label: 'Delphi, executive opinion, sales-force composite' } },
  { key: 'long', text: 'At least two full seasons (24 months)?', exitOn: false,
    leaf: { id: 'short', short: 'Simple adaptive models + judgment', family: 'Quantitative · time series', label: 'Naïve, moving average, SES, Holt — plus judgment' } },
  { key: 'drivers', text: 'Planned drivers known ahead (promotions)?', exitOn: true,
    leaf: { id: 'causal', short: 'Causal regression', family: 'Quantitative · causal', label: 'Regression on the drivers; time series as challengers' } },
  { key: 'intermittent', text: 'Mostly zero months (intermittent / lumpy)?', exitOn: true,
    leaf: { id: 'intermittent', short: 'Intermittent methods (Croston…)', family: 'Quantitative · time series', label: 'Croston, moving average, SES (cumulative error)' } },
  { key: 'seasonal', text: 'A pattern that repeats every year?', exitOn: true,
    leaf: { id: 'seasonal', short: 'Holt–Winters / seasonal naïve', family: 'Quantitative · time series', label: 'Triple exponential (Holt–Winters), seasonal naïve' } },
  { key: 'trend', text: 'A sustained trend up or down?', exitOn: true,
    leaf: { id: 'trend', short: 'Holt / ARIMA', family: 'Quantitative · time series', label: 'Double exponential (Holt), ARIMA' },
    other: { id: 'level', short: 'Naïve / moving average / SES', family: 'Quantitative · time series', label: 'Naïve, moving average, single smoothing' } },
];

/** Walk the tree with a map of answers → { path: [question indices], leaf }. */
export function route(answers) {
  const path = [];
  for (let i = 0; i < QUESTIONS.length; i++) {
    const q = QUESTIONS[i];
    path.push(i);
    if (!!answers[q.key] === q.exitOn) return { path, leaf: q.leaf, exitAt: i };
    if (i === QUESTIONS.length - 1) return { path, leaf: q.other, exitAt: i };
  }
  return null;
}

/** Answers a series' engine profile gives (null group = a product with no sales yet). */
export function answersFor(group) {
  if (!group) return { history: false, long: false, drivers: false, intermittent: false, seasonal: false, trend: false };
  const p = group.profile;
  return {
    history: p.lifecycle !== 'no-sales',
    long: p.activeMonths >= 24,
    drivers: group.drivers.promo.some(v => v),
    intermittent: p.demandClass === 'intermittent' || p.demandClass === 'lumpy',
    seasonal: p.seasonality.flag,
    trend: p.trend.flag,
  };
}

const PRELAUNCH = 'PRELAUNCH';

export function FACTS(run = getRun()) {
  const leafOf = key => route(answersFor(run.groups.find(g => g.key === key))).leaf.id;
  return {
    groups: run.groups.length,
    leaves: Object.fromEntries(run.groups.map(g => [g.key, leafOf(g.key)])),
    prelaunch: route(answersFor(null)).leaf.id,
    winners: Object.fromEntries(run.groups.map(g => [g.key, g.chosen])),
    ekitMonths: run.groups.find(g => g.key === 'E-KIT@DC-NORTH').profile.activeMonths,
  };
}

export const IQ = [
  { q: 'What is the difference between quantitative and qualitative forecasting, and when do you use each?',
    a: '<strong>Quantitative</strong> models express the forecast as a function of numbers: either the series\' own past (<em>time-series</em> models — naïve, moving average, exponential smoothing, ARIMA) or external drivers (<em>causal</em> models — regression on price, promotions, leading indicators). <strong>Qualitative</strong> models rest on structured human judgment — executive opinion, the Delphi method, sales-force composite. Use quantitative when you have enough relevant, clean history; use qualitative when history is missing (a launch), too short, or no longer representative (a market shock, a new channel). In practice the two are combined: a statistical baseline plus judgment where the data cannot know something.',
    tip: 'Name both quantitative sub-families (time series vs causal) — interviewers listen for that split.' },
  { q: 'You are asked to forecast a product launching next quarter. Walk me through your approach.',
    a: 'There is no history, so the first forecast is qualitative: a Delphi round or a structured sales-force/marketing estimate, anchored with <strong>analogues</strong> (like-for-like predecessors and their launch curves). As soon as actuals arrive, I move to simple, fast-adapting models — naïve, moving average, single smoothing, Holt — because a seasonal model needs at least two seasons to estimate its indices. I keep the judgment overlay until the statistical forecast beats it on forecast value added, then retire it.',
    tip: 'Show the hand-off: judgment → simple models → full best-fit as history accumulates.' },
  { q: 'Why does data pre-processing come before model choice?',
    a: 'Every model learns from the history you give it. Unmarked outliers, stock-outs (sales lower than true demand), duplicate keying, and promotions mixed into the baseline all get learnt as if they were demand. So the history is cleansed first — outliers detected and corrected, known causes such as promotions kept or modelled as drivers, gaps filled, new items started from first sale. Only then do you profile the series (trend, season, intermittency) and pick candidate models. Garbage in, best-fit garbage out.',
    tip: 'Mention that promotions should be modelled, not deleted — that is a classic trap.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Statistical Models',
    title: 'Quantitative vs Qualitative',
    subtitle: 'Forecast models come in two families. Quantitative models compute the forecast from numbers — the series\' own past or the drivers behind it. Qualitative models structure expert judgment for when the numbers are missing or misleading. The data you have decides which family you start from.',
    tabs: [
      { id: 'live', label: '🌳 Pick a family from your data' },
      { id: 'families', label: '🧪 The two families', content: familiesTab() },
      { id: 'prep', label: '🧹 Pre-processing & choosing', content: prepTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function seriesOptions(run) {
  return [...run.groups.map(g => ({ value: g.key, label: `${g.key.replace('@', ' @ ')} — ${g.segment.split(' ').slice(1).join(' ')}` })),
    { value: PRELAUNCH, label: 'A product launching next quarter — no sales yet' }];
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const run = getRun();
  const OPTS = seriesOptions(run);
  tab.innerHTML = canvasBlock({
    id: 'mt',
    height: 600,
    caption: 'A decision tree for choosing a model family. The questions on the left are answered by the <b>engine\'s profile</b> of the series you pick (history length, promotion driver, demand class, seasonality and trend tests); the amber path is where those answers lead. <b>Click any question</b> to flip its answer and see where you would land instead. The chart at the bottom is the series\' cleansed monthly history.',
    controls: select('mt-series', 'Series', OPTS, 'CITY-BIKE@DC-NORTH'),
    controls2: button('mt-walk', '▶ Walk the path') + button('mt-reset', '↺ Reset to the data\'s answers'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The first question splits the two families: with no history at all, only <strong>qualitative</strong> methods are possible. With some history, the next questions narrow down which <strong>quantitative</strong> model family fits — causal when there are planned drivers, an intermittent method when most months are zero, then season and trend. The answers come from the same tests the engine's segmentation uses.</p>
    <p>The cards compare the tree with what the engine actually did: its candidate rule and the model that won the backtest. The tree picks a <em>starting family</em>; best-fit then lets the data choose among the candidates — and sometimes a simple baseline wins.</p>
    <p><strong>Interview angle:</strong> "How do you choose a model?" — start from data availability and pattern, shortlist candidates by segment, then let an out-of-sample backtest decide.</p>`);

  const canvas = tab.querySelector('#mt-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let key = 'CITY-BIKE@DC-NORTH', answers = answersFor(groupOf(key)), flipped = new Set(), boxes = [], hover = -1;
  let reveal = QUESTIONS.length, raf = null, t0 = 0;

  const NX = 24, NW = 330, NH = 34, STEP = 54, Y0 = 36, LX = 470, LW = 330;
  const rr = (x, y, w, h, r = 6) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };

  function wrap(text, maxW) {
    const words = text.split(' '), lines = [];
    let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    return lines;
  }

  function leafBox(x, y, leaf, on) {
    rr(x, y, LW, NH);
    ctx.fillStyle = on ? 'rgba(251,191,36,0.14)' : DPV.panel; ctx.fill();
    ctx.strokeStyle = on ? C.amber : DPV.axis; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = leaf.family === 'Qualitative' ? C.pink : leaf.family.includes('causal') ? C.orange : C.teal;
    ctx.font = 'bold 9px system-ui'; ctx.fillText(leaf.family.toUpperCase(), x + 8, y + 9);
    ctx.fillStyle = on ? DPV.text : DPV.muted; ctx.font = '10px system-ui';
    const lines = wrap(leaf.label, LW - 16);
    ctx.fillText(lines[0] + (lines.length > 1 ? ' …' : ''), x + 8, y + 23);
  }

  function draw() {
    const r = route(answers);
    const onPath = new Set(r.path.slice(0, reveal));
    const done = reveal >= r.path.length;
    clear(ctx);
    boxes = [];
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('QUESTIONS ABOUT YOUR DATA', NX, 16);
    ctx.fillText('WHERE YOU LAND', LX, 16);
    QUESTIONS.forEach((q, i) => {
      const y = Y0 + i * STEP, lit = onPath.has(i), ans = !!answers[q.key];
      // edge to the next question
      if (i < QUESTIONS.length - 1) {
        const cont = lit && ans !== q.exitOn && onPath.has(i + 1);
        ctx.strokeStyle = cont ? C.amber : DPV.axis; ctx.lineWidth = cont ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(NX + 40, y + NH); ctx.lineTo(NX + 40, y + STEP); ctx.stroke();
        ctx.fillStyle = cont ? C.amber : DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(q.exitOn ? 'No' : 'Yes', NX + 46, y + NH + 10);
      }
      // edge to the exit leaf
      const exitLit = lit && done && r.exitAt === i && ans === q.exitOn;
      ctx.strokeStyle = exitLit ? C.amber : DPV.axis; ctx.lineWidth = exitLit ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(NX + NW, y + NH / 2); ctx.lineTo(LX, y + NH / 2); ctx.stroke();
      ctx.fillStyle = exitLit ? C.amber : DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(q.exitOn ? 'Yes' : 'No', (NX + NW + LX) / 2, y + NH / 2 - 8);
      leafBox(LX, y, q.leaf, exitLit);
      // the question box
      rr(NX, y, NW, NH);
      ctx.fillStyle = hover === i ? '#1A2333' : DPV.panel; ctx.fill();
      ctx.strokeStyle = lit ? C.amber : DPV.axis; ctx.lineWidth = lit ? 2 : 1; ctx.stroke();
      ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}. ${q.text}`, NX + 10, y + NH / 2);
      const tag = ans ? 'YES' : 'NO';
      ctx.font = 'bold 9px system-ui';
      const tw = ctx.measureText(tag).width + 10;
      rr(NX + NW - tw - 8, y + 9, tw, 16, 4);
      ctx.fillStyle = flipped.has(q.key) ? C.pink : ans ? C.green : C.slate; ctx.fill();
      ctx.fillStyle = '#0A0E1A'; ctx.textAlign = 'center'; ctx.fillText(tag, NX + NW - tw / 2 - 8, y + 17);
      boxes.push({ i, x: NX, y, w: NW, h: NH });
    });
    // the final "no trend" leaf sits under the last question
    const last = QUESTIONS.length - 1, ly = Y0 + (last + 1) * STEP;
    const lastQ = QUESTIONS[last];
    const otherLit = done && r.leaf === lastQ.other;
    ctx.strokeStyle = otherLit ? C.amber : DPV.axis; ctx.lineWidth = otherLit ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(NX + 40, ly - STEP + NH); ctx.lineTo(NX + 40, ly + NH / 2); ctx.lineTo(LX, ly + NH / 2); ctx.stroke();
    ctx.fillStyle = otherLit ? C.amber : DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('No', NX + 46, ly - STEP + NH + 10);
    leafBox(LX, ly, lastQ.other, otherLit);

    // series history
    const g = key === PRELAUNCH ? null : groupOf(key);
    const cy = 440;
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g ? `${g.key.replace('@', ' @ ')} — cleansed monthly history (${g.profile.activeMonths} active months)` : 'No sales history: nothing for a quantitative model to learn from', 56, cy - 14);
    if (g) {
      drawLineChart(ctx, { x: 56, y: cy, w: 744, h: 120 }, {
        labels: run.labels.slice(0, run.history),
        series: [{ values: g.cleansed, color: DPV.actual, width: 1.6, dots: true, dotR: 1.6 }],
        windows: g.drivers.promo.slice(0, run.history).map((p, t) => (p ? { from: t, to: t, color: DPV.promo, alpha: 0.25 } : null)).filter(Boolean),
      });
    } else {
      rr(56, cy, 744, 120); ctx.strokeStyle = DPV.grid; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = DPV.muted; ctx.textAlign = 'center'; ctx.font = '11px system-ui';
      ctx.fillText('Use a panel of experts, the sales force, or the launch curve of an analogue product.', 428, cy + 60);
    }

    $('#mt-status').textContent = hover >= 0
      ? `Click to flip: "${QUESTIONS[hover].text}" is currently ${answers[QUESTIONS[hover].key] ? 'YES' : 'NO'}`
      : `Path: ${r.path.map(i => i + 1).join(' → ')} → ${r.leaf.family}${flipped.size ? ` · ${flipped.size} answer(s) flipped by you (pink)` : ''}`;
    ledger(g, r);
  }

  function ledger(g, r) {
    if (!g) {
      $('#mt-ledger').innerHTML = cards([
        { color: C.pink, title: 'Where you land', body: `<b>${r.leaf.family}</b>: ${r.leaf.label}.` },
        { color: C.slate, title: 'What the engine would do', body: 'A series with no sales gets no statistical candidates and a zero forecast — the engine cannot invent demand. A planner must enter the launch forecast.' },
        { color: C.teal, title: 'When to switch', body: 'Once actuals arrive, move to simple, fast-adapting models; a seasonal model needs two full seasons before it can estimate its indices.' },
      ]);
      return;
    }
    const winner = g.chosen ? (g.ranking.find(x => x.name === g.chosen)?.label || g.chosen) : 'none';
    $('#mt-ledger').innerHTML = cards([
      { color: C.amber, title: 'Where the tree lands', body: `<b>${r.leaf.family}</b>: ${r.leaf.label}.` },
      { color: C.violet, title: 'Engine profile', body: `Segment <b>${g.segment}</b> · ${g.profile.activeMonths} active months · trend t-stat ${fmt(g.profile.trend.tStat, 1)} · seasonal ACF ${g.profile.seasonality.acf == null ? 'not testable' : fmt(g.profile.seasonality.acf, 2)}.` },
      { color: C.teal, title: 'Engine rule → backtest winner', body: `Candidates: ${g.rule.candidates.join(', ') || 'none'}. Winner: <b>${winner}</b>${g.winner ? ` (backtest ${g.rule.metric === 'cumulative' ? 'cumulative error' : 'WMAPE'} ${pct(g.winner.score)})` : ''}.` },
    ]);
  }

  function walk() {
    if (raf) cancelAnimationFrame(raf);
    reveal = 0; t0 = performance.now();
    const step = now => {
      reveal = Math.min(QUESTIONS.length, Math.floor((now - t0) / 450) + 1);
      draw();
      raf = reveal < route(answers).path.length ? requestAnimationFrame(step) : null;
      if (!raf) { reveal = QUESTIONS.length; draw(); }
    };
    raf = requestAnimationFrame(step);
  }

  const reset = () => { answers = answersFor(key === PRELAUNCH ? null : groupOf(key)); flipped = new Set(); reveal = QUESTIONS.length; draw(); };
  $('#mt-series').addEventListener('change', e => { key = e.target.value; reset(); });
  $('#mt-reset').addEventListener('click', reset);
  $('#mt-walk').addEventListener('click', walk);
  const hit = e => { const p = canvasPoint(canvas, e); return boxes.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h); };
  canvas.addEventListener('click', e => {
    const b = hit(e); if (!b) return;
    const k = QUESTIONS[b.i].key;
    answers = { ...answers, [k]: !answers[k] };
    flipped.has(k) ? flipped.delete(k) : flipped.add(k);
    reveal = QUESTIONS.length; draw();
  });
  canvas.addEventListener('mousemove', e => { const b = hit(e); const h = b ? b.i : -1; canvas.style.cursor = b ? 'pointer' : 'default'; if (h !== hover) { hover = h; draw(); } });
  canvas.addEventListener('mouseleave', () => { hover = -1; draw(); });
  draw();
  return () => { if (raf) cancelAnimationFrame(raf); };
}

function familiesTab() {
  return scroll(
    section('Two families of forecast models', 'The split is about what the forecast is computed from.',
      table(['', 'Quantitative', 'Qualitative'], [
        ['Basis', 'Numbers: past demand, or measurable drivers', 'Structured judgment of people who know the market'],
        ['Sub-types', '<b>Time series</b> — naïve, moving average, exponential smoothing, ARIMA<br><b>Causal</b> — regression on price, promotions, leading indicators', 'Executive opinion · Delphi method · sales-force composite · market research'],
        ['Needs', 'Enough clean, representative history (and future driver values for causal)', 'Access to experts; a process that limits bias'],
        ['Strengths', 'Repeatable, scalable to thousands of series, measurable accuracy', 'Works with no history; captures knowledge the data cannot contain'],
        ['Weaknesses', 'Assumes the future resembles the past; blind to events not in the data', 'Slow, costly, prone to optimism, anchoring and politics'],
        ['Typical use', 'The statistical baseline for mature items', 'Launches, market shocks, long-range strategic volumes'],
      ])) +
    section('Time series vs causal', 'Both are quantitative; they differ in what explains demand.',
      cards([
        { color: C.teal, title: 'Time series', body: 'Demand is modelled as a function of its own past: <code>F<sub>t+1</sub> = f(A<sub>t</sub>, A<sub>t−1</sub>, …)</code>. It extrapolates level, trend and season. It needs nothing but history, which is why it is the default baseline. See <a href="#dp-naive">Naïve & Moving Average</a> through <a href="#dp-arima">ARIMA</a>.' },
        { color: C.orange, title: 'Causal', body: 'Demand is modelled as a function of drivers: <code>F<sub>t</sub> = b<sub>0</sub> + b<sub>1</sub>·promo<sub>t</sub> + b<sub>2</sub>·price<sub>t</sub> + …</code>. It can answer "what if we run a promotion?", but it needs the <em>future</em> values of the drivers. See <a href="#dp-causal">Causal Models</a>.' },
        { color: C.pink, title: 'Qualitative', body: 'Judgment is made systematic: anonymous rounds (Delphi), territory roll-ups (sales-force composite), or a senior panel (executive opinion). See <a href="#dp-qualitative">Delphi & Sales-Force Composite</a>.' },
      ])) +
    section('The quantitative ladder in this group', 'Each model adds one thing the previous one cannot handle.',
      table(['Model', 'Adds', 'Handles'], [
        ['Naïve / moving average', 'Nothing — last value or an average', 'A level, as a baseline every model must beat'],
        ['Single exponential smoothing', 'Exponentially decaying weights (α)', 'A noisy level'],
        ['Double exponential (Holt)', 'A trend term (β)', 'Level + trend'],
        ['Triple exponential (Holt–Winters)', 'Seasonal indices (γ)', 'Level + trend + season'],
        ['ARIMA', 'Differencing + autoregression on its own lags', 'Persistence patterns in a stationarised series'],
        ['Causal regression', 'External drivers', 'Promotions, price, leading indicators'],
      ]))
  );
}

function prepTab() {
  const f = FACTS();
  const leafName = id => [...QUESTIONS.map(q => q.leaf), QUESTIONS.at(-1).other].find(l => l.id === id).short;
  const rows = getRun().groups.map(g => [g.key.replace('@', ' @ '), g.segment, leafName(f.leaves[g.key]), g.chosen ? (MODELS[g.chosen]?.label || g.chosen) : '—']);
  return scroll(
    section('Pre-process before you model', 'Every model learns whatever is in the history — including the mistakes.',
      table(['Step', 'Why', 'Covered in'], [
        ['Collect & align', 'One grain (item × location × month), one calendar, one unit of measure', '<a href="#dp-data-exploration">Data Collection & Exploration</a>'],
        ['Detect & correct outliers', 'A keying error ×3 becomes a "peak" the model expects again', '<a href="#dp-outliers">Outliers</a>'],
        ['Keep known causes', 'Promotion and holiday months are real demand: model them as drivers, never delete them', '<a href="#dp-causal">Causal Models</a>'],
        ['Start new items at first sale', 'Leading zeros before launch are not demand', '<a href="#dp-segmentation">Segmentation</a>'],
        ['Profile the series', 'Trend, season, intermittency and history length decide the candidate models', '<a href="#dp-segmentation">Segmentation</a>'],
      ])) +
    section('Choosing a family by data availability', 'Rules of thumb behind the tree on the first tab.',
      cards([
        { color: C.pink, title: 'No history', body: `Qualitative only. The tree sends a pre-launch product to <b>${f.prelaunch === 'qualitative' ? 'expert judgment' : f.prelaunch}</b>; analogues give the judgment a numeric anchor.` },
        { color: C.blue, title: 'Short history', body: `Fewer than two seasons: simple, fast-adapting models plus judgment. E-KIT has only <b>${f.ekitMonths}</b> active months, so a seasonal model cannot estimate its indices yet.` },
        { color: C.orange, title: 'Drivers known ahead', body: 'If the promotion calendar is planned, a causal model can use it — and answer what-if questions a time-series model cannot.' },
        { color: C.teal, title: 'Long, clean history', body: 'Shortlist time-series models by pattern (level, trend, season, intermittent) and let an out-of-sample backtest choose.' },
      ])) +
    section('The tree vs the engine, series by series', 'The tree picks a starting family; the engine\'s best-fit backtest picks the model.',
      table(['Series', 'Engine segment', 'Tree lands on', 'Backtest winner'], rows) +
      prose('<p>The two agree on the family more often than on the exact model — and where they differ it is usually a simple baseline winning the backtest (for example a seasonal naïve on a seasonal series, or a moving average on a stable one). That is the point of a backtest: a more complex model has to <em>earn</em> its place.</p>')) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Qualitative forecasts are just guesses.', 'Done well they are structured: anonymous rounds, documented assumptions, bias checks against past accuracy.'],
        ['Quantitative always beats judgment.', 'Only when the history represents the future. A launch, a lost customer or a new channel breaks that assumption.'],
        ['Pick the most sophisticated model available.', 'Complex models overfit short or noisy histories. Shortlist by pattern, then let out-of-sample accuracy decide.'],
        ['Promotions are outliers to be removed.', 'They are demand with a known cause. Remove them from the baseline only if you model them as a driver.'],
      ])) +
    section('In o9', '',
      prose('<p>The o9 DP Product Guide lists Segmentation, Assigning Rules for Rules-Based Statistical Forecast, Backtesting and Best Fit among its statistical capabilities; read together, they suggest the usual pattern of a model library narrowed by rules per segment with best fit chosen on backtest accuracy, but the Guide gives only the headings, so treat that as an inference; causal drivers feed the ML-based forecasting covered later. Planner judgment enters through overrides and consensus. These capabilities are taught here at map level — see <a href="#dp-best-fit">Best-Fit Model Selection</a> and <a href="#dp-judgment">Overrides & Stakeholders</a>.</p>'))
  );
}
