// dp/time-fence.js — Time Fences & Capacity (Demand–Supply Integration).
// Canvas: last cycle's published plan (the engine's consensus forecast for one
// series over the 12-month horizon) as bars, split into frozen, slushy and
// liquid zones by the demand and planning time fences. Drag a bar up or down
// (or use the sliders) to propose a change; sim/dp/consensus.js
// applyTimeFence decides what survives: rejected inside the frozen zone,
// capped at ±tolerance in the slushy zone, accepted beyond the planning fence.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawGroupedBars, drawLegend, canvasPoint, niceTicks, linear, DPV, fmt, pct } from '../../components/dp-viz.js';
import { applyTimeFence } from '../../sim/dp/consensus.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

const SERIES = [
  { value: 'CITY-BIKE@DC-NORTH', label: 'CITY-BIKE @ DC-NORTH — seasonal' },
  { value: 'E-BIKE@DC-NORTH', label: 'E-BIKE @ DC-NORTH — trending' },
  { value: 'KIDS-BIKE@DC-SOUTH', label: 'KIDS-BIKE @ DC-SOUTH — promo-driven' },
  { value: 'HELMET@DC-SOUTH', label: 'HELMET @ DC-SOUTH — stable' },
];
export const POLICY = { frozen: 2, slush: 5, tolerance: 0.1 };   // canvas default
export const ZONES = ['frozen', 'slush', 'liquid'];
const ZONE = { frozen: { label: 'FROZEN', color: '#F87171' }, slush: { label: 'SLUSHY', color: '#FBBF24' }, liquid: { label: 'LIQUID', color: '#10B981' } };
export const zoneOf = (t, p) => (t < p.frozen ? 'frozen' : t < p.slush ? 'slush' : 'liquid');

/** A proposed plan: the previous plan with months [t, t+span) changed by pct. */
export function propose(prev, t, change, span = 1) {
  return prev.map((v, i) => (i >= t && i < t + span ? v * (1 + change) : v));
}

/** Units asked, accepted and blocked per zone. */
export function summary(prev, proposed, plan, p) {
  const out = Object.fromEntries(ZONES.map(z => [z, { asked: 0, accepted: 0, blocked: 0 }]));
  prev.forEach((v, t) => {
    const z = out[zoneOf(t, p)], asked = proposed[t] - v, got = plan[t] - v;
    z.asked += Math.abs(asked); z.accepted += Math.abs(got); z.blocked += Math.abs(asked - got);
  });
  return out;
}

const planOf = (key, run = getRun()) => run.groups.find(g => g.key === key).consensus.slice();

export function FACTS(run = getRun()) {
  const prev = planOf('CITY-BIKE@DC-NORTH', run);
  const at = t => applyTimeFence(prev, propose(prev, t, 0.3), POLICY);
  const f0 = at(0), f3 = at(3), f7 = at(7);
  const engineDefault = applyTimeFence(prev, propose(prev, 1, 0.3));   // engine default policy {1, 3, 10%}
  return {
    prev0: prev[0], prev3: prev[3], prev7: prev[7],
    frozenPlan: f0.plan[0], frozenEvent: f0.events[0],
    slushPlan: f3.plan[3], slushEvent: f3.events[0],
    liquidPlan: f7.plan[7], liquidEvents: f7.events.length,
    engineDefaultMonth1: engineDefault.plan[1], engineDefaultZone: engineDefault.events[0]?.zone,
    // capacity worked example (pure arithmetic, see the theory tab)
    utilisation: 765 / 1000, efficiency: 765 / 850,
  };
}

export const IQ = [
  { q: 'What are time fences and why do you need them?',
    a: `<p><strong>The course describes time fences as rules that allow educated, realistic changes to the master production schedule after it has been released. They divide the horizon by how much the plan may still change: frozen inside the demand time fence, changeable within limits up to the planning time fence, and open beyond it.</strong></p>
<table>
<tr><th>Zone</th><th>Where</th><th>Rule</th></tr>
<tr><td>Frozen</td><td>Inside the demand time fence (DTF)</td><td>Plan fixed: materials bought, capacity booked; changes rejected or need senior approval</td></tr>
<tr><td>Slushy</td><td>Between the DTF and the planning time fence (PTF)</td><td>Changes allowed within limits: a tolerance, available capacity, a planner's sign-off</td></tr>
<tr><td>Liquid</td><td>Beyond the PTF</td><td>The new forecast flows straight in</td></tr>
</table>
<ul>
<li><strong>Why:</strong> without fences, every forecast revision ripples into production and purchasing: nervousness, expediting and cost.</li>
<li><strong>Policy:</strong> the course stresses that rules inside the demand time fence must be enforced and that everyone, including the master scheduler, knows about changes made there.</li>
</ul>
<p><strong>Example (this module: frozen for 2 months, slushy until month 5, ±10% tolerance; the forecast asks for +30% everywhere):</strong></p>
<table>
<tr><th>Month</th><th>Previous plan</th><th>Asked</th><th>New plan</th></tr>
<tr><td>M1 (frozen)</td><td>104.7</td><td>136.2</td><td>104.7 (rejected)</td></tr>
<tr><td>M4 (slushy)</td><td>225.8</td><td>293.5</td><td>248.3 (capped at +10%)</td></tr>
<tr><td>M8 (liquid)</td><td>277.0</td><td>360.1</td><td>360.1 (accepted)</td></tr>
</table>
<p><strong>Key takeaway:</strong> three zones, two fences, and the forecast keeps improving where supply can still react.</p>`,
    tip: 'Use the three zone names plus DTF/PTF, and tie fence length to lead times.' },
  { q: 'How would you decide where to set the fences?',
    a: `<p><strong>From lead times and the cost of change. The frozen zone covers the horizon where changes are physically impossible or very expensive; the planning fence covers the cumulative lead time of the critical path, where materials and capacity can still be adjusted at a cost. Then tune with data. This is general practice; the course describes the fences, not how to size them.</strong></p>
<ul>
<li><strong>Demand time fence:</strong> final assembly and committed purchase orders; changes here cost the most.</li>
<li><strong>Planning time fence:</strong> the cumulative lead time of the critical path.</li>
<li><strong>Tune with data:</strong> how often near-term changes happened, what they cost, and how accurate the forecast is at each lag.</li>
<li><strong>By product:</strong> flexible, short-lead-time supply can live with short fences; long-lead, capacity-constrained items need longer ones.</li>
</ul>
<p><strong>Example (this module):</strong> with the canvas policy (2 frozen months, slushy until month 5) a +30% request in month 2 is rejected. The engine's own default is tighter in time (1 frozen month, slushy until month 3), so the same request in month 2 falls in the slushy zone and is capped at +10%, to <strong>120.2</strong>.</p>
<p><strong>What is the trade-off?</strong> Longer fences mean a stabler plan but a forecast that cannot react to real changes; shorter fences mean responsiveness at the cost of nervousness and expediting.</p>
<p><strong>Key takeaway:</strong> fences are an economic choice based on cumulative lead time and the cost of change, not a convention.</p>`,
    tip: 'Mention cumulative lead time and "cost of change": fences are an economic choice, not a convention.' },
  { q: 'Explain design capacity, effective capacity, utilisation and efficiency.',
    a: `<p><strong>The course defines design capacity as the maximum amount of work an entity can do in a given time, and effective capacity as the maximum it can realistically do given limits such as quality issues, delays and material handling. Utilisation divides actual output by design capacity; efficiency divides it by effective capacity.</strong></p>
<ul>
<li><strong>Design capacity:</strong> the ideal maximum.</li>
<li><strong>Effective capacity:</strong> the realistic maximum after quality losses, changeovers, maintenance, delays and material handling.</li>
<li><strong>Utilisation:</strong> actual output ÷ design capacity.</li>
<li><strong>Efficiency:</strong> actual output ÷ effective capacity.</li>
</ul>
<p><strong>Example (this module):</strong> design 1,000 bikes a month, effective 850, actual 765.</p>
<ul>
<li><strong>Utilisation:</strong> 765 ÷ 1,000 = <strong>76.5%</strong>.</li>
<li><strong>Efficiency:</strong> 765 ÷ 850 = <strong>90%</strong>.</li>
</ul>
<p><strong>Why does this matter?</strong> In DSI the supply review should plan against effective capacity, not design capacity; otherwise the capacity forecast is optimistic by construction.</p>
<p><strong>Key takeaway:</strong> two denominators: design for utilisation, effective for efficiency.</p>`,
    tip: 'Give the two ratios with a numeric example; interviewers often check which denominator you use.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Demand–Supply Integration',
    title: 'Time Fences & Capacity',
    subtitle: 'A forecast keeps improving every cycle, but the supply chain cannot react to every change. Time fences say how much the plan may move at each distance from today: frozen close in, flexible within limits in the middle, free further out.',
    tabs: [
      { id: 'live', label: '🚧 Push a change through the fences' },
      { id: 'fence', label: '📏 Time-fence policy', content: fenceTab() },
      { id: 'cap', label: '🏭 Capacity & implementation', content: capTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'tf',
    height: 470,
    caption: 'Top: last cycle\'s published plan for the next 12 months (grey bars = the engine\'s consensus forecast for the series). The background shows the zones set by the <b>demand time fence</b> (end of frozen) and the <b>planning time fence</b> (end of slushy). <b>Drag any bar up or down</b> — or use the sliders — to propose a new number. The dashed pink box is what you asked for; the coloured bar is what <code>applyTimeFence</code> lets through: red ✕ = rejected (frozen), amber = capped at the tolerance (slushy), teal = accepted (liquid). Bottom: units of change asked, accepted and blocked in each zone.',
    controls: select('tf-series', 'Series', SERIES, SERIES[0].value) + slider('tf-month', 'Change month', 1, 12, 1, 4) + slider('tf-pct', 'Change', -0.5, 0.5, 0.05, 0.3) + select('tf-span', 'Applies to', [{ value: '1', label: 'that month' }, { value: '3', label: '3 months from it' }, { value: '12', label: 'rest of horizon' }], '1'),
    controls2: slider('tf-frozen', 'Frozen months (DTF)', 0, 4, 1, POLICY.frozen) + slider('tf-slush', 'Slushy ends at month (PTF)', 0, 8, 1, POLICY.slush) + slider('tf-tol', 'Slushy tolerance ±', 0, 0.3, 0.05, POLICY.tolerance) +
      button('tf-d1', 'Demo: +30% in month 1') + button('tf-d4', 'Demo: +30% in month 4') + button('tf-d8', 'Demo: +30% in month 8'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The rule is the engine's <code>applyTimeFence(previous, proposed, { frozen, slush, tolerance })</code>. For a month before the demand fence, the previous number stays whatever you ask. Between the fences, the new number is clamped to the previous one ± the tolerance. After the planning fence, your number goes through as asked. Try "+30% in month 1, 4 and 8": the same request is rejected, capped to +${pct(POLICY.tolerance, 0)}, and accepted.</p>
    <p>Make the change apply to the rest of the horizon and the zones split it: the far months move fully, the middle ones partially, the near ones not at all. That is how a big forecast revision lands in supply without whipsawing the factory.</p>
    <p><b>Interview angle:</b> fence lengths come from lead times and the cost of change; changes that must cross a fence go through an approval path (master scheduler, then senior management), and everybody is told.</p>`);

  const canvas = tab.querySelector('#tf-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const $ = s => tab.querySelector(s);
  const labels = run.labels.slice(run.history, run.history + run.horizon);
  const st = { key: SERIES[0].value, t: 3, change: 0.3, span: 1, ...POLICY };
  let geo = null, drag = null, hover = null;
  const BOX = { x: 56, y: 40, w: 744, h: 230 };

  function compute() {
    const prev = planOf(st.key, run);
    const policy = { frozen: st.frozen, slush: Math.max(st.slush, st.frozen), tolerance: st.tolerance };
    const proposed = propose(prev, st.t, st.change, st.span);
    const res = applyTimeFence(prev, proposed, policy);
    return { prev, policy, proposed, res };
  }

  function draw() {
    const { prev, policy, proposed, res } = compute();
    clear(ctx);
    drawLegend(ctx, 56, 14, [
      { label: 'Previous plan', color: '#64748B', kind: 'box' }, { label: 'Asked', color: C.pink, dash: [3, 3] },
      { label: 'Accepted', color: C.teal, kind: 'box' }, { label: 'Capped', color: C.amber, kind: 'box' }, { label: 'Rejected', color: C.red, kind: 'dot' },
    ]);
    const all = [...prev, ...proposed, ...res.plan];
    const { lo, hi, ticks } = niceTicks(0, Math.max(...all) * 1.08, 5);
    const yOf = linear(lo, hi, BOX.y + BOX.h, BOX.y);
    const slot = BOX.w / prev.length, bw = slot * 0.56, xOf = i => BOX.x + slot * i + slot / 2;
    geo = { yOf, slot, xOf, lo, hi };
    // zones
    for (const z of ZONES) {
      const from = z === 'frozen' ? 0 : z === 'slush' ? policy.frozen : policy.slush;
      const to = z === 'frozen' ? policy.frozen : z === 'slush' ? policy.slush : prev.length;
      if (to <= from) continue;
      ctx.fillStyle = ZONE[z].color; ctx.globalAlpha = 0.08; ctx.fillRect(BOX.x + slot * from, BOX.y, slot * (to - from), BOX.h); ctx.globalAlpha = 1;
      ctx.fillStyle = ZONE[z].color; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const sub = z === 'frozen' ? 'changes rejected' : z === 'slush' ? `±${pct(policy.tolerance, 0)} of previous` : 'changes accepted';
      ctx.fillText(ZONE[z].label, BOX.x + slot * from + 5, BOX.y + 4);
      ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted; ctx.fillText(sub, BOX.x + slot * from + 5, BOX.y + 17);
    }
    // grid
    ctx.font = '9px system-ui'; ctx.textBaseline = 'middle';
    for (const v of ticks) { const y = yOf(v); ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(BOX.x, y); ctx.lineTo(BOX.x + BOX.w, y); ctx.stroke(); ctx.fillStyle = DPV.muted; ctx.textAlign = 'right'; ctx.fillText(fmt(v), BOX.x - 6, y); }
    // fences
    const fence = (t, label, color) => { const x = BOX.x + slot * t; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(x, BOX.y - 6); ctx.lineTo(x, BOX.y + BOX.h); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = color; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(label, x, BOX.y - 7); ctx.lineWidth = 1; };
    if (policy.frozen > 0) fence(policy.frozen, 'DTF', ZONE.frozen.color);
    if (policy.slush > policy.frozen) fence(policy.slush, 'PTF', ZONE.slush.color);
    // bars
    const ev = Object.fromEntries(res.events.map(e => [e.t, e]));
    prev.forEach((v, i) => {
      const x = xOf(i), y0 = yOf(0);
      ctx.fillStyle = '#64748B'; ctx.globalAlpha = 0.55; ctx.fillRect(x - bw / 2, yOf(v), bw, y0 - yOf(v)); ctx.globalAlpha = 1;
      const changed = Math.abs(res.plan[i] - v) > 1e-9;
      if (changed) {
        const col = ev[i] ? C.amber : C.teal;
        ctx.fillStyle = col; ctx.globalAlpha = 0.85;
        ctx.fillRect(x - bw / 2 + 4, Math.min(yOf(res.plan[i]), yOf(v)), bw - 8, Math.abs(yOf(res.plan[i]) - yOf(v))); ctx.globalAlpha = 1;
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - bw / 2, yOf(res.plan[i])); ctx.lineTo(x + bw / 2, yOf(res.plan[i])); ctx.stroke(); ctx.lineWidth = 1;
      }
      if (Math.abs(proposed[i] - v) > 1e-9) {
        ctx.strokeStyle = C.pink; ctx.setLineDash([3, 3]); ctx.strokeRect(x - bw / 2 - 2, Math.min(yOf(proposed[i]), yOf(v)), bw + 4, Math.abs(yOf(proposed[i]) - yOf(v))); ctx.setLineDash([]);
        if (ev[i]?.zone === 'frozen') { ctx.strokeStyle = C.red; ctx.lineWidth = 2.5; const yc = yOf(proposed[i]); ctx.beginPath(); ctx.moveTo(x - 7, yc - 7); ctx.lineTo(x + 7, yc + 7); ctx.moveTo(x + 7, yc - 7); ctx.lineTo(x - 7, yc + 7); ctx.stroke(); ctx.lineWidth = 1; }
      }
      ctx.fillStyle = i === hover ? DPV.text : DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(labels[i], x, BOX.y + BOX.h + 5);
      ctx.fillText(`M${i + 1}`, x, BOX.y + BOX.h + 16);
    });
    // per-zone summary
    const sm = summary(prev, proposed, res.plan, policy);
    ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Units of change per zone: asked, accepted, blocked by the fence', 56, 330);
    drawGroupedBars(ctx, { x: 56, y: 342, w: 520, h: 100 }, {
      labels: ZONES.map(z => ZONE[z].label), groups: [
        { label: 'Asked', values: ZONES.map(z => sm[z].asked), color: C.pink },
        { label: 'Accepted', values: ZONES.map(z => sm[z].accepted), color: C.teal },
        { label: 'Blocked', values: ZONES.map(z => sm[z].blocked), color: C.red },
      ], yMin: 0, yFmt: v => fmt(v),
    });
    drawLegend(ctx, 600, 360, [{ label: 'Asked', color: C.pink, kind: 'box' }]);
    drawLegend(ctx, 600, 380, [{ label: 'Accepted', color: C.teal, kind: 'box' }]);
    drawLegend(ctx, 600, 400, [{ label: 'Blocked', color: C.red, kind: 'box' }]);
    const tot = k => ZONES.reduce((a, z) => a + sm[z][k], 0);
    ctx.fillStyle = DPV.text; ctx.font = '11px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Accepted ${fmt(tot('accepted'))} of ${fmt(tot('asked'))} units asked`, 600, 430);

    $('#tf-month-val').textContent = `M${st.t + 1} (${labels[st.t]})`;
    $('#tf-pct-val').textContent = `${st.change >= 0 ? '+' : ''}${pct(st.change, 0)}`;
    $('#tf-frozen-val').textContent = st.frozen;
    $('#tf-slush-val').textContent = policy.slush;
    $('#tf-tol-val').textContent = pct(st.tolerance, 0);
    const show = hover ?? st.t;
    const e = ev[show];
    $('#tf-status').textContent = `M${show + 1} ${labels[show]} · ${ZONE[zoneOf(show, policy)].label.toLowerCase()} zone · previous ${fmt(prev[show])} · asked ${fmt(proposed[show])} · plan ${fmt(res.plan[show])}${e ? (e.zone === 'frozen' ? ' — rejected: inside the demand time fence' : ` — capped at ${e.to > e.from ? '+' : '−'}${pct(policy.tolerance, 0)}`) : ''} · drag a bar to propose`;
    $('#tf-ledger').innerHTML = cards([
      { color: ZONE.frozen.color, title: `Frozen · M1–M${policy.frozen}`, body: policy.frozen ? `<b>${fmt(sm.frozen.blocked)}</b> units of change rejected. Here materials are bought and capacity is booked; a change needs senior approval outside the system.` : 'No frozen zone: every month can still change — maximum responsiveness, maximum nervousness.' },
      { color: ZONE.slush.color, title: `Slushy · M${policy.frozen + 1}–M${policy.slush}`, body: policy.slush > policy.frozen ? `Changes clamped to ±<b>${pct(policy.tolerance, 0)}</b> of the previous plan: <b>${fmt(sm.slush.accepted)}</b> accepted, <b>${fmt(sm.slush.blocked)}</b> blocked.` : 'No slushy zone: the plan jumps from frozen straight to free.' },
      { color: ZONE.liquid.color, title: `Liquid · M${policy.slush + 1}–M12`, body: `The new forecast flows straight in: <b>${fmt(sm.liquid.accepted)}</b> units of change accepted.` },
      { color: C.violet, title: 'Fence events', body: res.events.length ? res.events.map(x => `M${x.t + 1}: ${x.zone === 'frozen' ? 'rejected' : 'capped'} ${fmt(x.asked)} → ${fmt(x.to)}`).join(' · ') : 'None — every change you asked for went through.' },
    ]);
  }

  const sync = () => { $('#tf-month').value = st.t + 1; $('#tf-pct').value = st.change; };
  const bind = (id, fn) => $(id).addEventListener('input', e => { fn(+e.target.value); draw(); });
  bind('#tf-month', v => { st.t = v - 1; });
  bind('#tf-pct', v => { st.change = v; });
  bind('#tf-frozen', v => { st.frozen = v; });
  bind('#tf-slush', v => { st.slush = v; });
  bind('#tf-tol', v => { st.tolerance = v; });
  $('#tf-span').addEventListener('change', e => { st.span = +e.target.value; draw(); });
  $('#tf-series').addEventListener('change', e => { st.key = e.target.value; draw(); });
  const demo = t => () => { Object.assign(st, { t, change: 0.3, span: 1, ...POLICY }); $('#tf-span').value = '1'; $('#tf-frozen').value = POLICY.frozen; $('#tf-slush').value = POLICY.slush; $('#tf-tol').value = POLICY.tolerance; sync(); draw(); };
  $('#tf-d1').addEventListener('click', demo(0));
  $('#tf-d4').addEventListener('click', demo(3));
  $('#tf-d8').addEventListener('click', demo(7));
  const barAt = p => { const i = Math.floor((p.x - BOX.x) / geo.slot); return i >= 0 && i < 12 && p.y >= BOX.y - 10 && p.y <= BOX.y + BOX.h + 26 ? i : null; };
  canvas.style.cursor = 'ns-resize';
  canvas.addEventListener('mousedown', e => { if (!geo) return; const p = canvasPoint(canvas, e); const i = barAt(p); if (i == null) return; drag = i; st.t = i; e.preventDefault(); });
  canvas.addEventListener('mousemove', e => {
    if (!geo) return; const p = canvasPoint(canvas, e);
    if (drag != null) {
      const prev = planOf(st.key, run)[drag];
      const v = geo.yOf.invert ? geo.yOf.invert(p.y) : prev;
      st.change = Math.max(-0.5, Math.min(0.5, Math.round((v / prev - 1) * 20) / 20)); sync();
    } else hover = barAt(p);
    draw();
  });
  const end = () => { drag = null; };
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', () => { drag = null; hover = null; draw(); });
  draw();
  return null;
}

function fenceTab() {
  const f = FACTS();
  return scroll(
    section('Time-fence policy', 'Rules that allow educated, realistic changes to a plan after it has been released.',
      table(['Zone', 'Bounded by', 'What may change', 'Typical approver'], [
        ['Frozen', 'Today → demand time fence (DTF)', 'Nothing, except emergencies', 'Senior management / master scheduler, outside normal workflow'],
        ['Slushy', 'DTF → planning time fence (PTF)', 'Limited changes: within a tolerance or available capacity and material', 'Master scheduler / planner'],
        ['Liquid', 'Beyond the PTF', 'Anything: the new forecast flows in', 'System (automatic)'],
      ]) +
      prose('<p>The <b>demand time fence</b> is usually set around the final-assembly or shipping lead time: inside it, customer orders rather than the forecast drive the plan. The <b>planning time fence</b> is usually set around the cumulative lead time: inside it, the system will not create or move supply orders on its own, a planner decides. The names vary by company and system; the three-zone logic does not.</p>')) +
    section('The engine\'s rule on the canvas', 'applyTimeFence(previous, proposed, { frozen, slush, tolerance })',
      table(['Month index t', 'Rule', 'Example (CITY-BIKE @ DC-NORTH, +30% asked, canvas policy)'], [
        ['t &lt; frozen', 'keep the previous value; log a "frozen" event', `M1: previous ${fmt(f.prev0)} → asked ${fmt(f.prev0 * 1.3)} → plan <b>${fmt(f.frozenPlan)}</b> (rejected)`],
        ['frozen ≤ t &lt; slush', 'clamp to previous × (1 ± tolerance); log a "slush" event if clamped', `M4: previous ${fmt(f.prev3)} → asked ${fmt(f.prev3 * 1.3)} → plan <b>${fmt(f.slushPlan)}</b> (+${pct(POLICY.tolerance, 0)} cap)`],
        ['t ≥ slush', 'take the new value', `M8: previous ${fmt(f.prev7)} → asked ${fmt(f.prev7 * 1.3)} → plan <b>${fmt(f.liquidPlan)}</b> (accepted)`],
      ]) +
      prose(`<p>The canvas uses frozen = ${POLICY.frozen}, slushy until month ${POLICY.slush}, tolerance ±${pct(POLICY.tolerance, 0)}. The engine's own default is tighter in time (1 frozen month, slushy until month 3): with it, the same +30% in M2 is <b>${f.engineDefaultZone === 'slush' ? 'capped' : 'handled'}</b> to ${fmt(f.engineDefaultMonth1)}.</p>`)) +
    section('Policies that govern the fences', '',
      cards([
        { color: C.red, title: 'Written and enforced', body: 'Fences are a policy, not a system setting: who may change what, inside which fence, with what approval. Enforced consistently, or they are ignored.' },
        { color: C.amber, title: 'Everyone informed', body: 'A change inside a fence is broadcast: sales, supply, finance and affected customers know what moved and why.' },
        { color: C.blue, title: 'An owner', body: 'A master scheduler (or supply planner) owns the slushy zone; senior management owns exceptions to the frozen zone.' },
        { color: C.green, title: 'Reviewed', body: 'Fence lengths are reviewed as lead times and flexibility change — after a supplier change or a new line, for instance.' },
      ])) +
    section('Frozen vs flexible horizons', 'A trade-off, not a right answer.',
      table(['Longer frozen zone', 'Shorter frozen zone'], [
        ['Stable schedules, efficient production, fewer expedites', 'Responsive to demand changes and new intelligence'],
        ['Forecast improvements cannot help the near term', 'Plan nervousness: frequent re-sequencing, changeovers, expediting'],
        ['Risk of lost sales or excess when demand moves', 'Needs flexible capacity and short lead times'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Time fences stop the forecast from changing.', 'The forecast keeps changing; fences limit how much of the change reaches the supply plan in each zone.'],
        ['A frozen zone means demand cannot change.', 'Demand changes anyway; inside the fence the difference is absorbed by inventory, allocation or lost sales.'],
        ['One fence length fits every product.', 'It depends on each product\'s lead times and flexibility.'],
        ['The tolerance applies to the original forecast.', 'In the engine it applies to the previous plan, cycle by cycle.'],
      ]))
  );
}

function capTab() {
  const f = FACTS();
  return scroll(
    section('Capacity planning in DSI', 'Capacity planning evaluates whether the organisation can produce what changing demand will require.',
      table(['Measure', 'Definition', 'Example (bikes / month)'], [
        ['Design capacity', 'The most a resource could produce in a period under ideal conditions', '1,000'],
        ['Effective capacity', 'The most it can realistically produce, given quality losses, changeovers, maintenance, delays and material handling', '850'],
        ['Actual output', 'What it produced', '765'],
        ['Utilisation', 'Actual ÷ design capacity', `${pct(f.utilisation, 1)}`],
        ['Efficiency', 'Actual ÷ effective capacity', `${pct(f.efficiency, 1)}`],
      ]) +
      prose('<p>The supply review should bring a capacity forecast built on <em>effective</em> capacity. Planning on design capacity promises output the plant cannot deliver, and the gap shows up in the frozen zone as missed orders.</p>')) +
    section('How capacity and fences interact', '',
      cards([
        { color: C.teal, title: 'Fences protect capacity commitments', body: 'Inside the frozen zone, line time is sequenced and materials are on order; the fence stops the forecast from un-doing that work.' },
        { color: C.amber, title: 'The slushy zone flexes within capacity', body: 'A tolerance is a simple proxy for "what spare capacity and material can absorb". In practice the cap is often the available capacity itself.' },
        { color: C.green, title: 'Beyond the planning fence', body: 'Capacity itself can still change — shifts, sourcing, outsourcing — so demand changes are planned, not blocked.' },
      ])) +
    section('Successful DSI implementation', 'What the course lists as conditions for success.',
      table(['Condition', 'Why it matters'], [
        ['DSI is recognised as the process for managing the whole business', 'Not a supply-chain project; it sets the plan everyone executes.'],
        ['Top management takes responsibility for each process step', 'Decisions that cross functions need an owner with authority.'],
        ['Top and middle management are informed and committed', 'They must believe in the benefits for behaviour to change.'],
        ['Organisational culture and incentives are addressed', 'Rewards that pull sales and operations apart break the process.'],
        ['An executive is in charge', 'Someone owns the calendar, the agenda and the follow-through.'],
      ])) +
    section('In o9 and in this tool', '',
      prose('<p>The course material does not describe o9\'s time-fence configuration, so it is taught here as a concept. On the Supply side of this tool, the solver\'s <a href="#demand-inputs">Build-Ahead and Build-Late limits</a> and <a href="#capacity">Capacity</a> are the supply-side counterparts; the <a href="#what-if">What-If Lab</a> shows a plan reacting to a capacity change. See <a href="#dp-rolling-forecast">Rolling Forecasts</a> for why the forecast keeps changing in the first place.</p>'))
  );
}
