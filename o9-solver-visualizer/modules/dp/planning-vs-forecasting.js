// dp/planning-vs-forecasting.js — Planning · Forecasting · Demand Management.
// Canvas: the final demand plan built up in layers for a real series — the
// engine's statistical forecast (forecasting predicts), planner adjustments
// taken from the sales input (planning commits), the marketing stream's
// promotion lifts, and a trade promotion you place yourself (demand management
// influences). Left: the layer cake of 12-month totals. Right: the same layers
// month by month. layerPlan() is pure and tested.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawStack, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { getRun, groupOf, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'KIDS-BIKE@DC-NORTH', label: 'KIDS-BIKE @ DC-NORTH — promo-driven' },
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
];
export const PULL_FORWARD = 1 / 3;   // share of a trade promotion's lift "borrowed" from the next month

/**
 * Build the plan in layers (all arrays over the horizon):
 *   stat       the statistical forecast
 *   planner    adopt × (sales − stat): the share of the sales team's view the planner accepts
 *   marketing  (marketing − stat) when on: the marketing stream's promotion lifts
 *   trade      a trade promotion in month m: +lift × stat[m], and −PULL_FORWARD of that in m + 1
 *   final      sum of the layers
 */
export function layerPlan(stat, sales, marketing, { adopt = 0.5, useMarketing = true, trade = null } = {}) {
  const planner = stat.map((v, t) => adopt * (sales[t] - v));
  const mkt = stat.map((v, t) => (useMarketing ? marketing[t] - v : 0));
  const tr = stat.map(() => 0);
  if (trade && trade.month != null && trade.month >= 0 && trade.month < stat.length) {
    const up = trade.lift * stat[trade.month];
    tr[trade.month] += up;
    if (trade.month + 1 < stat.length) tr[trade.month + 1] -= up * PULL_FORWARD;
  }
  const final = stat.map((v, t) => v + planner[t] + mkt[t] + tr[t]);
  const sum = a => a.reduce((s, v) => s + v, 0);
  return { stat, planner, marketing: mkt, trade: tr, final, totals: { stat: sum(stat), planner: sum(planner), marketing: sum(mkt), trade: sum(tr), final: sum(final) } };
}

const streams = (key, run = getRun()) => { const g = run.groups.find(x => x.key === key); return [g.forecast, g.inputs.sales, g.inputs.marketing]; };

// Numbers quoted in the prose (tested in sim/dp/modules-g1.test.mjs).
export function FACTS(run = getRun()) {
  const [s, sa, m] = streams('KIDS-BIKE@DC-NORTH', run);
  const N = run.history;
  const promoIdx = s.map((_, t) => t).filter(t => run.groups.find(x => x.key === 'KIDS-BIKE@DC-NORTH').drivers.promo[N + t]);
  const base = layerPlan(s, sa, m, { adopt: 0.5, useMarketing: true });
  const full = layerPlan(s, sa, m, { adopt: 1, useMarketing: false });
  const trade = layerPlan(s, sa, m, { adopt: 0, useMarketing: false, trade: { month: 5, lift: 0.3 } });
  return {
    promoIdx, promoLabels: promoIdx.map(t => run.labels[N + t]),
    statTotal: base.totals.stat, plannerHalf: base.totals.planner, plannerFull: full.totals.planner,
    marketingTotal: base.totals.marketing, finalTotal: base.totals.final,
    promoLift: promoIdx.map(t => base.marketing[t] / s[t]),
    nonPromoLiftMax: Math.max(...s.map((_, t) => (promoIdx.includes(t) ? 0 : Math.abs(base.marketing[t] / s[t])))),
    tradeJun: { stat: s[5], up: trade.trade[5], dip: trade.trade[6], net: trade.totals.trade },
  };
}

export const IQ = [
  { q: 'What is the difference between demand forecasting, demand planning and demand management?',
    a: `<p><strong>Forecasting predicts demand, planning commits to a number, and demand management influences demand. Forecasting is a subset of planning; demand management goes further and changes the demand itself.</strong></p>
<ul>
<li><strong>Demand forecasting:</strong> a data-driven prediction of what customers will buy over a week, month or year. It should be as unbiased as possible.</li>
<li><strong>Demand planning:</strong> takes the forecast, adds market intelligence and business decisions, reaches consensus and releases the number the company supplies against, so the product is available when, where and how customers want it, at low cost.</li>
<li><strong>Demand management:</strong> the course defines it as using marketing or supply chain techniques to address demand or control its level, fitting demand to capacity and strategy through pricing, promotions and channel decisions.</li>
</ul>
<table>
<tr><th></th><th>Forecasting</th><th>Planning</th><th>Management</th></tr>
<tr><td>Verb</td><td>Predicts</td><td>Commits</td><td>Influences</td></tr>
<tr><td>Output</td><td>A forecast with an error range</td><td>A released consensus plan</td><td>Changed demand: level, timing or mix</td></tr>
<tr><td>Judged by</td><td>Accuracy and bias</td><td>Service, inventory and cost</td><td>Incremental volume and margin</td></tr>
</table>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH, next 12 months):</strong> statistical forecast <strong>1,126</strong> (forecasting) + planner adjustment <strong>+61</strong> (planning judgment: half of the gap to the sales view) + marketing initiatives <strong>+137</strong> (demand management) = final plan <strong>1,324</strong>.</p>
<p><strong>Key takeaway:</strong> one predicts, one commits, one changes the outcome.</p>`,
    tip: 'Three verbs: predict, commit, influence. They make the answer crisp.' },
  { q: 'Should the statistical forecast already include planned promotions?',
    a: `<p><strong>Keep the layers separate. The statistical baseline describes demand from history and the drivers it can model; planned promotions and campaigns are added as explicit, named events with an expected lift, so each one can be measured afterwards.</strong></p>
<ul>
<li><strong>The baseline:</strong> history-based demand. A causal model can include a known promotion calendar as a driver; that is modelling, not an override.</li>
<li><strong>Named events:</strong> each promotion, trade deal or campaign carries dates, depth and an expected lift.</li>
<li><strong>Why separate:</strong> after the event you can compare actual lift with planned lift, reuse the result for the next event, and measure whether the people who added it improved the forecast (forecast value added).</li>
<li><strong>What goes wrong otherwise:</strong> a lift buried in a manual override cannot be measured or reused, and it is easy to count twice (once in the baseline, once by marketing).</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE):</strong> the marketing layer lifts the baseline by <strong>42%</strong> and <strong>47%</strong> in the two promotion months (Apr Y4 and Oct Y4). Outside them it never moves the forecast by more than <strong>6%</strong>. Kept as its own layer, each event's effect is visible and checkable.</p>
<p><strong>Key takeaway:</strong> layers exist so they can be measured: baseline, planner input and marketing events each stay visible.</p>`,
    tip: 'Mention post-event analysis and FVA: layers exist so they can be measured.' },
  { q: 'A trade promotion lifted sales 30% in June. Is that 30% incremental demand?',
    a: `<p><strong>Not necessarily. Part of the lift is usually pulled forward from later months, and part may be taken from other items or channels. Only what is left after those is incremental.</strong></p>
<ul>
<li><strong>Pull-forward:</strong> customers buy in June what they would have bought in July, so July dips.</li>
<li><strong>Cannibalisation:</strong> the promoted item takes volume from other items or channels.</li>
<li><strong>Incremental volume:</strong> lift − post-promotion dip − cannibalised volume.</li>
</ul>
<p><strong>Example (this module, KIDS-BIKE @ DC-NORTH):</strong></p>
<ol>
<li><strong>June statistical forecast:</strong> 81.5.</li>
<li><strong>Lift:</strong> 0.30 × 81.5 = <strong>+24.4</strong>.</li>
<li><strong>Pull-forward:</strong> a third of the lift comes out of July: <strong>−8.1</strong>.</li>
<li><strong>Net incremental:</strong> 24.4 − 8.1 = <strong>16.3</strong> units, about two-thirds of the headline lift.</li>
</ol>
<p>The one-third pull-forward is an illustrative assumption; in practice it is estimated from past events in post-event analysis.</p>
<p><strong>Why does this matter?</strong> If the plan carries the lift but not the dip, the month after the promotion is over-forecast and stock builds. And a promotion judged on gross lift looks more profitable than it is.</p>
<p><strong>Key takeaway:</strong> separate incremental from shifted volume, and plan the dip.</p>`,
    tip: 'Say "incremental" vs "shifted" volume, and plan the dip.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · DP Foundations',
    title: 'Planning · Forecasting · Demand Management',
    subtitle: 'Three terms people mix up. Forecasting predicts what demand will be. Planning commits to a number the business will supply against. Demand management influences demand itself — with promotions, pricing and marketing — so it fits the plan.',
    tabs: [
      { id: 'live', label: '⚖️ Build the plan in layers' },
      { id: 'terms', label: '📚 Three terms, one process', content: termsTab() },
      { id: 'mkt', label: '📣 Marketing & trade initiatives', content: marketingTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const run = getRun();
  const N = run.history, H = run.horizon;
  const months = run.labels.slice(N, N + H);
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'pvf',
    height: 420,
    caption: 'Left: the 12-month demand plan as a layer cake — the engine\'s <b>statistical forecast</b> at the bottom, then the <b>planner adjustment</b> (the share of the sales team\'s view you accept), the <b>marketing initiatives</b> (promotion lifts from the marketing input) and the <b>trade promotion</b> you place, with the <b>final demand plan</b> on top. Right: the same layers month by month; the white line is the final plan. Hover a month to read it.',
    controls: select('pvf-series', 'Series', SERIES, SERIES[0].value) + slider('pvf-adopt', 'Accept sales view', 0, 100, 10, 50) + slider('pvf-lift', 'Trade promo lift', 0, 60, 5, 0),
    controls2: select('pvf-month', 'Trade promo month', [{ value: '-1', label: 'none' }, ...months.map((m, i) => ({ value: String(i), label: m }))], '-1') + button('pvf-mkt', 'Marketing initiatives: on') + button('pvf-stat', 'Statistical forecast only'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The bottom layer is pure <strong>forecasting</strong> — a model's prediction from history. Everything above it is <strong>planning</strong> or <strong>demand management</strong>. The planner adjustment is a judgment about the forecast (the sales team usually runs high). The marketing layer and the trade promotion are different in kind: they are not opinions about demand, they are <em>actions that change it</em>.</p>
    <p>Place a trade promotion and notice the small negative bar the month after: some of the lift is demand pulled forward, not new demand. <b>Interview angle:</b> "keep baseline, adjustments and initiatives as separate layers so each one can be measured after the fact."</p>`);

  const canvas = tab.querySelector('#pvf-canvas');
  const ctx = canvas.getContext('2d');
  let key = SERIES[0].value, adopt = 0.5, useMarketing = true, tradeMonth = -1, lift = 0, hover = null, geo = null;
  const $ = s => tab.querySelector(s);
  const LAYERS = [
    { k: 'stat', label: 'Statistical forecast', verb: 'FORECASTING · predicts', color: C.teal },
    { k: 'planner', label: 'Planner adjustment', verb: 'PLANNING · commits', color: C.pink },
    { k: 'marketing', label: 'Marketing initiatives', verb: 'DEMAND MGMT · influences', color: C.amber },
    { k: 'trade', label: 'Trade promotion', verb: 'DEMAND MGMT · influences', color: C.orange },
  ];

  function draw() {
    const [s, sa, m] = streams(key);
    const p = layerPlan(s, sa, m, { adopt, useMarketing, trade: tradeMonth >= 0 ? { month: tradeMonth, lift } : null });
    clear(ctx);
    // Layer cake (left)
    const X = 20, W = 250, base = 386, statH = 150;
    const k = statH / Math.max(1, p.totals.stat);
    let y = base;
    ctx.textBaseline = 'middle';
    LAYERS.forEach((L, i) => {
      const v = p.totals[L.k];
      const h = i === 0 ? statH : Math.max(22, Math.abs(v) * k * 4);   // deltas drawn ×4 so small layers stay visible
      y -= h + (i ? 4 : 0);
      ctx.fillStyle = L.color; ctx.globalAlpha = i === 0 || Math.abs(v) > 0.5 ? 0.8 : 0.18;
      ctx.fillRect(X + i * 10, y, W - i * 20, h); ctx.globalAlpha = 1;
      ctx.fillStyle = '#0A0E1A'; ctx.textAlign = 'left'; ctx.font = 'bold 10px system-ui';
      ctx.fillText(L.label, X + i * 10 + 8, y + Math.min(h / 2, 12) - (i === 0 ? 0 : 0));
      ctx.textAlign = 'right';
      ctx.fillText(i === 0 ? fmt(v) : `${v >= 0 ? '+' : ''}${fmt(v)}`, X + W - i * 10 - 8, y + Math.min(h / 2, 12));
      if (i === 0) { ctx.textAlign = 'left'; ctx.font = '9px system-ui'; ctx.fillText(L.verb, X + 8, y + 30); }
      else if (h >= 22) { ctx.textAlign = 'left'; ctx.font = '9px system-ui'; if (h > 26) ctx.fillText(L.verb, X + i * 10 + 8, y + 22); }
    });
    y -= 40;
    ctx.fillStyle = DPV.panel; ctx.strokeStyle = DPV.text; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X + 40, y, W - 80, 32, 6) : ctx.rect(X + 40, y, W - 80, 32); ctx.fill(); ctx.stroke();
    ctx.fillStyle = DPV.text; ctx.textAlign = 'center'; ctx.font = 'bold 11px system-ui';
    ctx.fillText(`Final demand plan ${fmt(p.totals.final)}`, X + W / 2, y + 11);
    ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
    ctx.fillText(`${p.totals.final >= p.totals.stat ? '+' : ''}${pct(p.totals.final / p.totals.stat - 1)} vs statistical`, X + W / 2, y + 24);
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('12-month totals · layer heights above the base ×4', X, 408);

    // Monthly stack (right)
    drawLegend(ctx, 340, 16, ['Statistical', 'Planner adj.', 'Marketing', 'Trade promo'].map((label, i) => ({ label, color: LAYERS[i].color, kind: 'box' })).concat([{ label: 'Final plan', color: DPV.text }]), { gap: 14 });
    geo = drawStack(ctx, { x: 340, y: 36, w: 460, h: 340 }, {
      labels: months.map(mm => mm.slice(0, 3)),
      layers: LAYERS.map(L => ({ label: L.label, values: p[L.k], color: L.color })),
      total: p.final,
    });
    if (hover != null) {
      const x = geo.xOf(hover);
      ctx.strokeStyle = 'rgba(226,232,240,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(x - geo.slot / 2, 36, geo.slot, 340);
    }
    $('#pvf-adopt-val').textContent = `${Math.round(adopt * 100)}%`;
    $('#pvf-lift-val').textContent = `${Math.round(lift * 100)}%`;
    $('#pvf-mkt').textContent = `Marketing initiatives: ${useMarketing ? 'on' : 'off'}`;
    $('#pvf-status').textContent = hover == null
      ? `${key} · ${groupOf(key).winner.label} baseline · hover a month`
      : `${months[hover]} · stat ${fmt(p.stat[hover])} · planner ${fmt(p.planner[hover])} · marketing ${fmt(p.marketing[hover])} · trade ${fmt(p.trade[hover])} → final ${fmt(p.final[hover])}`;
    const promoMonths = p.marketing.map((v, t) => (v / p.stat[t] > 0.2 ? months[t] : null)).filter(Boolean);
    $('#pvf-ledger').innerHTML = cards([
      { color: C.teal, title: 'Forecasting — the prediction', body: `<b>${fmt(p.totals.stat)}</b> units over 12 months from ${groupOf(key).winner.label}. No opinions in it.` },
      { color: C.pink, title: 'Planning — the commitment', body: `Accepting ${Math.round(adopt * 100)}% of the sales view adds <b>${p.totals.planner >= 0 ? '+' : ''}${fmt(p.totals.planner)}</b> (${pct(p.totals.planner / p.totals.stat)}). Whether that helps is an FVA question.` },
      { color: C.amber, title: 'Demand management — the influence', body: useMarketing ? `Marketing initiatives add <b>${fmt(p.totals.marketing)}</b>${promoMonths.length ? `, concentrated in ${promoMonths.join(', ')} (planned promotions)` : ' — no promotions planned for this item, so only small noise'}.` : 'Marketing initiatives switched off.' },
      { color: C.orange, title: 'Your trade promotion', body: tradeMonth >= 0 && lift > 0 ? `+${fmt(p.trade[tradeMonth])} in ${months[tradeMonth]}${tradeMonth + 1 < H ? `, ${fmt(p.trade[tradeMonth + 1])} in ${months[tradeMonth + 1]} (pull-forward)` : ''} — net <b>${fmt(p.totals.trade)}</b> incremental.` : 'Pick a month and a lift to add one.' },
    ]);
  }

  $('#pvf-series').addEventListener('change', e => { key = e.target.value; draw(); });
  $('#pvf-adopt').addEventListener('input', e => { adopt = +e.target.value / 100; draw(); });
  $('#pvf-lift').addEventListener('input', e => { lift = +e.target.value / 100; if (tradeMonth < 0 && lift > 0) { tradeMonth = 5; $('#pvf-month').value = '5'; } draw(); });
  $('#pvf-month').addEventListener('change', e => { tradeMonth = +e.target.value; if (tradeMonth >= 0 && lift === 0) { lift = 0.3; $('#pvf-lift').value = 30; } draw(); });
  $('#pvf-mkt').addEventListener('click', () => { useMarketing = !useMarketing; draw(); });
  $('#pvf-stat').addEventListener('click', () => {
    adopt = 0; useMarketing = false; tradeMonth = -1; lift = 0;
    $('#pvf-adopt').value = 0; $('#pvf-lift').value = 0; $('#pvf-month').value = '-1'; draw();
  });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    const i = Math.floor((p.x - 340) / geo.slot);
    const h = p.x >= 340 && i >= 0 && i < H ? i : null;
    if (h !== hover) { hover = h; draw(); }
  });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); });
  draw();
  return null;
}

function termsTab() {
  const f = FACTS();
  return scroll(
    section('Three terms, side by side', '',
      table(['', 'Demand forecasting', 'Demand planning', 'Demand management'], [
        ['Verb', 'Predicts', 'Commits', 'Influences'],
        ['Question', 'What will customers buy?', 'What number do we supply against?', 'How do we move demand to where we want it?'],
        ['Inputs', 'History, drivers, statistical / ML models', 'The forecast + market intelligence + business decisions', 'Pricing, promotions, marketing, channel and supply levers'],
        ['Output', 'A forecast with an error range', 'A released consensus demand plan', 'Changed demand — level, timing or mix'],
        ['Scope', 'A subset of planning; very data-driven', 'Wider: forecasting, collaboration, consensus, release', 'Wider still: balances demand with capacity and strategy'],
        ['Judged by', 'Accuracy and bias', 'Service, inventory and cost outcomes', 'Incremental volume, margin, balance with supply'],
      ])) +
    section('Worked example — KIDS-BIKE @ DC-NORTH, next 12 months', 'Engine numbers. Planner accepts half of the sales view; marketing initiatives on.',
      table(['Layer', 'Units', 'Kind'], [
        ['Statistical forecast', fmt(f.statTotal), 'Forecasting'],
        ['Planner adjustment (50% of sales − stat)', `${f.plannerHalf >= 0 ? '+' : ''}${fmt(f.plannerHalf)}`, 'Planning — judgment'],
        ['Marketing initiatives', `${f.marketingTotal >= 0 ? '+' : ''}${fmt(f.marketingTotal)}`, 'Demand management — promotions'],
        ['Final demand plan', fmt(f.finalTotal), 'The committed number'],
      ]) +
      prose(`<p>The marketing layer is concentrated in the promotion months <b>${f.promoLabels.join(' and ')}</b>, where it lifts the baseline by <b>${f.promoLift.map(v => pct(v, 0)).join(' and ')}</b>; outside them it never moves the forecast by more than <b>${pct(f.nonPromoLiftMax, 0)}</b>. Accepting the full sales view would add <b>${fmt(f.plannerFull)}</b> instead of ${fmt(f.plannerHalf)} — the sales input runs systematically high, which is exactly what FVA is designed to catch.</p>`)) +
    section('Demand management — what the course covers', '',
      cards([
        { color: C.blue, title: 'Trends', body: 'Demand volatility and growing portfolios; cost pressure; launches needing tighter product-development/supply coordination; trading partners sharing data openly; big data shared across partners, and <b>complex event processing</b> — combining streams of real-time events (orders, shipments, point-of-sale, weather alerts) to detect a pattern worth acting on as it happens.' },
        { color: C.green, title: 'Best practices', body: 'Clear process ownership; involve every function the plan affects; define the aggregation points the organisation plans at; fix the frequency and timing of forecast reviews; consistent methods across the business.' },
        { color: C.red, title: 'Challenges', body: 'Weak understanding of automated algorithms and their parameters; balancing sales and retailer views of promotion timing and depth; "elusive signals" when point-of-sale data is not collected or used.' },
        { color: C.violet, title: 'Advantages', body: 'Anticipating demand is a competitive advantage; better supply chain operations; lower inventory and better stock control for new, unavailable or discontinued items; revenue from acting proactively.' },
      ])) +
    section('What a demand management system contains', '',
      table(['Component', 'Role'], [
        ['Statistical forecast engine', 'Quantitative and rule-based methods for the baseline.'],
        ['Demand management process', 'Qualitative inputs, collaboration and consensus.'],
        ['Continuous improvement loop', 'Feedback, publication of results and accountability for each input.'],
        ['Information and insight', 'Graphs and data that let people see demand, error and drivers.'],
      ]))
  );
}

function marketingTab() {
  const f = FACTS(), t = f.tradeJun;
  return scroll(
    section('Marketing and trade initiatives as demand inputs', 'Each initiative changes demand — so each must reach the plan as an explicit event.',
      table(['Initiative', 'What it means', 'What the demand plan needs from it'], [
        ['Consistent brand', 'The same message and positioning across channels', 'A stable baseline; fewer self-inflicted swings'],
        ['Strong brand strategy', 'A deliberate plan for how the brand grows', 'Long-range volume assumptions for the plan'],
        ['Plan in advance', 'Campaigns agreed well before they run', 'Lead time for supply to react — the event must arrive before the frozen zone'],
        ['Promotion schedule', 'A calendar of promotions by item, channel and month', 'Dates, depth and expected lift per event'],
        ['Effective trade fund', 'Money paid to retailers to promote the product', 'Which accounts, when, and the expected sell-through'],
        ['Pay on scan', 'The retailer is paid per unit actually sold to consumers', 'Sell-out data, which also makes the lift measurable'],
      ])) +
    section('A trade-marketing example (neutral)', 'Launching the E-KIT conversion kit.',
      prose('<p>One product video is made for the launch and then reused everywhere: e-mail to past bike buyers, a blog post on converting a city bike, short clips for social media, and as training material for retail sales teams so they can demonstrate the kit in store. For the demand plan, each channel is an <b>input with a date</b>: when the e-mail goes out, when stores are trained, when the trade fund starts. The planner turns those dates into expected lift and, after the event, compares lift against plan.</p>')) +
    section('Worked example — a 30% trade promotion in June', 'KIDS-BIKE @ DC-NORTH, statistical forecast only, as the canvas computes it.',
      prose(`<p>June statistical forecast = <b>${fmt(t.stat, 1)}</b>. Lift = 0.30 × ${fmt(t.stat, 1)} = <b>+${fmt(t.up, 1)}</b>. A third of that is pulled forward from July: July gets <b>${fmt(t.dip, 1)}</b>. Net incremental volume = ${fmt(t.up, 1)} − ${fmt(-t.dip, 1)} = <b>${fmt(t.net, 1)}</b> units. The one-third pull-forward is an illustrative assumption; in practice it is estimated from past events in post-event analysis.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Demand planning and demand forecasting are the same thing.', 'Forecasting is a subset: planning adds judgment, consensus and a commitment.'],
        ['Demand management means reacting to demand.', 'It means influencing it — promotions, pricing and channel decisions that change level and timing.'],
        ['A promotion\'s lift is all incremental.', 'Part is pulled forward or cannibalised; plan the dip.'],
        ['Put promotions into the statistical forecast by override.', 'Keep them as named events so their effect can be measured and reused.'],
      ])) +
    section('In o9', '',
      prose('<p>The design principle carries straight into a planning platform such as o9: keep the statistical forecast, planner and sales inputs, marketing events and the consensus plan as separate streams, so forecast value added can be measured step by step. The specific o9 screens are taught at map level here. See <a href="#dp-judgment">Overrides & Stakeholders</a> and <a href="#dp-fva">Forecast Value Added</a>. The illustrative engine\'s sales and marketing streams are simulated.</p>'))
  );
}
