import { createModuleShell, createIQSection } from '../components/module-shell.js';
import { drawRoundRect } from '../components/canvas-primitives.js';

export const IQ = [
  { q: 'After a solver run, what are the three core correctness checks you use to quickly validate that the plan is sane, and what does each one mean?',
    a: `<p><strong>Three things must <em>not</em> be present: negative on hand, capacity overload, and a mismatch between the sum of peggings and the plan. The sanity-check script reports more, but those other items are context, not pass/fail checks.</strong></p>
<p><strong>The three hard checks:</strong></p>
<ol>
<li><strong>No Negative On Hand:</strong> no material node may show projected on-hand below zero — you cannot consume stock you do not have.</li>
<li><strong>No Capacity Overload:</strong> no resource bucket may be loaded beyond its available capacity.</li>
<li><strong>Σ Pegging = Plan:</strong> the peggings must add up to the planned quantity, across all of the plan.</li>
</ol>
<p><strong>What the script reports in total:</strong> Demand Supportability, Detailed Statistics of Demand, Negative on Hand, Capacity Overload, Sigma Pegging = Plan across all, and BOH and ER stats. Supportability and the demand statistics are project-specific, and BOH / ER should simply show no problems.</p>
<p><strong>Example (the tool's worked network):</strong></p>
<ul>
<li><strong>On hand:</strong> no node goes below zero on any day.</li>
<li><strong>Capacity:</strong> LINE-1 peaks at exactly its 60 per day on days 6 and 7 — full, never over.</li>
<li><strong>Pegging:</strong> for every demand, the quantity pegged at the demand equals what was delivered — D1's 30 from stock plus 50 moved in equals its 80.</li>
</ul>
<p><strong>Key takeaway:</strong> no negative on hand, no capacity overload, no Σ pegging ≠ plan mismatch; supportability and statistics are context.</p>`,
    tip: 'Name the three in one breath — Negative On Hand, Capacity Overload, Σ Pegging = Plan. Flag that supportability + stats are project-specific, not correctness gates.' },
  { q: 'Walk through the order in which the SCS solver executes internally when you invoke it.',
    a: `<p><strong>About 23 steps in four stages: setup, planning, RCA / peggings / exports, and finish. Excess clean-up is flag-based and recurs between the planning phases rather than sitting at one step.</strong></p>
<table>
<tr><th>Stage</th><th>Steps</th></tr>
<tr><td>Setup</td><td>(1) start and parameter / config validation · (2) delete or truncate output tables · (3) load demand and network data from LS into SCS memory</td></tr>
<tr><td>Planning</td><td>(4) WIP planning and WIP RCA (flag-based) · (6) demand planning / OBO plan · (8) safety stock planning · (10) re-planning of late and short demands (flag-based) · (12) push planning for no-carry resolution (flag-based) · (13) min resource utilisation</td></tr>
<tr><td>Excess clean-up</td><td>Flag-based, at steps (5), (7), (9) and (11) — between the planning phases</td></tr>
<tr><td>RCA and output</td><td>(14) OBO RCA and replan in OBO RCA · (15) peggings · (16) exports back to LS · (17) Additive demand RCA and exports · (18) SS RCA and exports · (19) RCA peggings and exports (flag-based) · (20) zero-quantity Additive RCA and exports</td></tr>
<tr><td>Finish</td><td>(21) run summary: records written and time per main stage · (22) active rule execution (LS incremental plan) · (23) plugin finished</td></tr>
</table>
<p><strong>Points worth calling out:</strong></p>
<ul>
<li><strong>Demand before safety stock:</strong> demand planning (6) runs before safety stock planning (8).</li>
<li><strong>Peggings before exports:</strong> step 15 comes before step 16.</li>
<li><strong>Run time vs overall time:</strong> "Total Solver run time" is the plugin itself; the gap to the overall time is the LS incremental plan and active-rule work after the solver.</li>
</ul>
<p><strong>Key takeaway:</strong> setup → plan (WIP, demand, SS, replan, push, min-res) → RCA, peggings, exports → finish, with excess clean-up recurring at 5, 7, 9 and 11.</p>`,
    tip: 'Group it: setup → plan (WIP, Demand/OBO, SS, Replan, Push, MinRes) → RCA/Peggings/Exports → finish. Call out that Excess cleanup is flag-based and recurs between the planning phases (5/7/9/11), and that Peggings (15) come before Exports (16).' },
  { q: 'A run looks finished but you need to read what the solver actually did and where the time went. What outputs and debug handles does SCS give you?',
    a: `<p><strong>Runtime metrics in the log tell you <em>where the time went</em>; traces tell you <em>why</em> a specific demand, node or resource was planned the way it was.</strong></p>
<p><strong>Runtime metrics (printed after a run):</strong></p>
<table>
<tr><th>Metric</th><th>Covers</th></tr>
<tr><td>Total Plan Time</td><td>WIP planning to the end of OBO RCA</td></tr>
<tr><td>Total WIP / Demand / Demand RePlan Time</td><td>Each planning stage</td></tr>
<tr><td>Total Inventory Plan Time</td><td>Safety stock planning</td></tr>
<tr><td>Total Write Time</td><td>Plan export through the end of demand peggings</td></tr>
<tr><td>Total Additive RCA / ZeroQty RCA Time</td><td>The RCA passes</td></tr>
<tr><td>Total Solver Run Time</td><td>The whole run</td></tr>
</table>
<p>If demand planning dominates, the log also prints "Planned N out of M demands", and <code>No Of Demands To Plan</code> can cap the number planned.</p>
<p><strong>Traces (follow one object):</strong></p>
<ul>
<li><strong>Demand Trace:</strong> set &gt; 0 on an order to log its full supply chain traversal for material and capacity.</li>
<li><strong>Material Node, Capacity and Safety Stock Traces:</strong> follow a node, a resource, or safety stock planning.</li>
<li><strong>WIP Trace:</strong> production, consumption and capacity for WIP.</li>
<li><strong>Workflow traces:</strong> for excess clean-up, min utilisation and push planning.</li>
</ul>
<p><strong>Caveat:</strong> traces are performance-intensive and should never be used in production.</p>
<p><strong>Example (the tool's engine, which logs every decision like a demand trace):</strong> D1's trace for steel reads: need 68 on day 4 → split 41 / 27 between the suppliers → supplier 2 fails on lead time → 18 fall back to supplier 1. That is the kind of "why" a Demand Trace answers.</p>
<p><strong>Key takeaway:</strong> runtime metrics show where time goes; traces show why a specific object went the way it did — and never trace in production.</p>`,
    tip: 'Separate the two: runtime metrics (Total Plan / Write / Solver Run Time) tell you WHERE time goes; traces (Demand Trace, Capacity Trace, WIP Trace, …) tell you WHY a specific demand went the way it did. End with the "never in production" caveat for traces.' },
  { q: 'A high-priority demand comes out short after a constrained run. How do you troubleshoot it?',
    a: `<p><strong>Start from the outputs, not the configuration: confirm what happened in the Delivery Plan, read the RCA record to see which constraint bound the demand, then check whether that constraint is real or an input or configuration problem. Only then change anything. The wiki's Debug page stresses that a short or late demand can be caused by material or by capacity, so check both, and check the Material Reallocation flags too.</strong></p>
<ol>
<li><strong>Confirm the symptom:</strong> in the Delivery Plan, how much is short and how much is late, and by how many buckets. "Short" and "late" point to different causes.</li>
<li><strong>Read the RCA record:</strong> the problem type, the constraint item or resource, the bucket, the quantity and the suggested (commit) date. This tells you <em>where</em> to look.</li>
<li><strong>Check whether the constraint is genuine:</strong> many material problem types point at inputs or settings rather than a real lack of supply: LeadTimePlanBeforeCurrent, FrozenPeriod, Effectiveness, Holiday, ProductionHoliday, NoBuild, ActivityNotAvailable. For a CapacityShort on a resource that should have room, check the capacity feed: with Varying Capacity Buckets = FALSE, empty buckets count as zero capacity.</li>
<li><strong>Check the planning order:</strong> the demand's priority (and any revised priority) and its position in the demand sort. Pegging shows which demands took the supply or capacity it needed; a demand sorted earlier gets first pick.</li>
<li><strong>Check the time inputs:</strong> BOH is read only in the plan current bucket, so stock dated earlier is ignored; demands due before plan current are shifted to it; and a zero Build-Late Limit turns "late" into "short".</li>
<li><strong>Check the flags:</strong> Material Reallocation and the optimisation passes that can replan short and late demands.</li>
<li><strong>Trace it:</strong> set a Demand Trace on the order to log how the solver traversed its supply chain for material and capacity. While debugging, <em>No Of Demands To Plan</em> can limit the run.</li>
</ol>
<p><strong>Example (the tool's worked network, demands planned in the order D1, D4, D2, D3, D5):</strong></p>
<table>
<tr><th>Demand</th><th>Outcome</th><th>RCA</th><th>What it means</th></tr>
<tr><td>D4, priority 2, 30 due day 3</td><td>30 short</td><td>LeadTimePlanBeforeCurrent at ASSY-B, day 1, in every phase tried</td><td>Not a supply shortage: its lead time would need a start before plan current. More capacity will not help; the fixes are stock nearer the customer, a shorter lead time, or a later date.</td></tr>
<tr><td>D3, priority 3, 70 due day 10</td><td>60 on time, 10 late by one day</td><td>CapacityShort at LINE-1, day 7; suggested date day 11</td><td>LINE-1 is at its 60 per day on days 6 and 7, used by demands planned earlier.</td></tr>
<tr><td>D5, priority 4, 60 due day 12</td><td>10 on time, 50 short</td><td>MaterialShort at WHEEL, day 9</td><td>A real material shortage at the most upstream node.</td></tr>
</table>
<p><strong>Why does this matter?</strong> The most common mistake is to add capacity or supply when the RCA points to a timing rule. D4 above stays 30 short even with unlimited capacity on every resource.</p>
<p><strong>Key takeaway:</strong> Delivery Plan → RCA → is the constraint real? → sort order and pegging → time inputs and flags → Demand Trace.</p>`,
    tip: 'Give a sequence, not a list of guesses: symptom (Delivery Plan), cause (RCA), is it genuine (lead time, frozen, effectivity, holiday), who took the supply (sort and pegging), then trace. Mention checking both material and capacity.' },
];

// ── validation model ─────────────────────────────────────────────────────────
const N = 6; // W1..W6 buckets

const CHECKS = {
  negonhand: {
    key: 'negonhand', label: 'Negative On-Hand', color: '#38BDF8', kind: 'onhand',
    pass: [40, 28, 16, 30, 20, 12],
    fail: [40, 28, -14, 18, 10, 5],
    meaning: 'Projected on-hand inventory per bucket must never drop below zero.',
    legend: '■ On-hand (≥0 ok · <0 violation)',
  },
  capoverload: {
    key: 'capoverload', label: 'Capacity Overload', color: '#F59E0B', kind: 'capacity', limit: 100,
    pass: [60, 82, 95, 70, 88, 55],
    fail: [60, 82, 128, 70, 112, 55],
    meaning: 'Loaded capacity per bucket must stay at or below the available limit.',
    legend: '■ Load  ─ Capacity limit (over = violation)',
  },
  sigmapeg: {
    key: 'sigmapeg', label: 'Σ Pegging = Plan', color: '#A78BFA', kind: 'pegging',
    plan:    [50, 60, 40, 55, 45, 30],
    pegPass: [50, 60, 40, 55, 45, 30],
    pegFail: [50, 60, 26, 55, 45, 30],
    meaning: 'The sum of peggings must reconcile to the plan quantity — no mismatch, across all.',
    legend: '■ Plan   ■ Σ Pegging (mismatch = violation)',
  },
};

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Outputs & Diagnostics',
    title: 'Debug a Plan',
    subtitle: 'Before you trust a solver run, three things must not exist: a Negative On-Hand, a Capacity Overload, or a Σ Pegging = Plan mismatch. Pick a check, flip it between a clean plan and a broken one, and watch the validator sweep the buckets and flag the violation — then see the full internal order the solver executes.',
    tabs: [
      { id: 'validate', label: '🩺 Validate the Plan' },
      { id: 'checks',   label: '✅ The Three Checks', content: checksTab() },
      { id: 'order',    label: '🧭 Solver Execution Order', content: orderTab() },
      { id: 'iq',       label: '🎯 Interview Q&A' },
    ],
  });

  const cleanup = buildValidator(container);
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return cleanup;
}

// ── Tab 1: the validator sweep animation ─────────────────────────────────────
function buildValidator(container) {
  const tab = container.querySelector('#tab-validate');
  tab.innerHTML = `
    <div class="canvas-wrap">
      <div class="canvas-caption">A tiny plan across <b>6 buckets (W1–W6)</b>. Choose one of the three correctness checks, then press <b>Run</b> to sweep the validator across the buckets — or <b>Step</b> one bucket at a time. A bucket that passes turns <b style="color:#10B981">green ✓</b>; a violation turns <b style="color:#EF4444">red ✗</b>. Click the <b>same check again</b> to flip it between a clean plan (<b>PASS</b>) and a broken one (<b>FAIL</b>).</div>
      <canvas id="dbg-canvas" width="800" height="300" style="width:100%;max-width:800px"></canvas>
      <div class="canvas-controls">
        <button class="ctrl-btn" id="dbg-run">▶ Run (sweep)</button>
        <button class="ctrl-btn" id="dbg-step">⏭ Step</button>
        <button class="ctrl-btn" id="dbg-reset">↺ Reset</button>
      </div>
      <div class="canvas-controls" style="margin-top:8px">
        <span class="ctrl-label">Check:</span>
        <button class="ctrl-btn" data-check="negonhand">Negative On-Hand</button>
        <button class="ctrl-btn" data-check="capoverload">Capacity Overload</button>
        <button class="ctrl-btn" data-check="sigmapeg">Σ Pegging = Plan</button>
      </div>
      <div id="dbg-ledger" class="info-grid" style="margin-top:14px"></div>
    </div>
    <div class="canvas-explainer">
      <h3>What you're watching</h3>
      <p>This is the quick <strong>plan-quality gate</strong> the wiki describes. After a run, three things must be checked across the whole plan, and none of them may be present: a <strong>Negative On-Hand</strong> (a material node consuming stock it does not have), a <strong>Capacity Overload</strong> (a resource bucket loaded beyond its available capacity), or a <strong>Σ Pegging = Plan</strong> mismatch (the peggings not reconciling to the plan quantity). In the wiki's own words: <em>"There should not be Negative on Hand, or Capacity Overload, or Sigma Pegging = Plan mismatch."</em></p>
      <p>The sanity-check script also reports <strong>Demand Supportability</strong>, <strong>detailed demand statistics</strong>, and <strong>BOH / ER stats</strong> — but those are project-specific context, not hard pass/fail gates. If any of the three checks above fails, the plan is not trustworthy and you go back to the inputs (supply/BOH/ER → WIP → demand → safety stock) and the solver stages.</p>
    </div>`;

  const canvas = tab.querySelector('#dbg-canvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');

  // geometry
  const PAD_L = 55, PAD_R = 25, TOP = 72, BOT = 242;
  const slotW = (canvas.width - PAD_L - PAD_R) / N;
  const barW = Math.min(46, slotW * 0.52);
  const cx = (i) => PAD_L + i * slotW + slotW / 2;

  let active = 'negonhand';
  let fail = true;           // start on the instructive (broken) plan
  let target = 0;            // buckets to reveal (0..N)
  let scanPos = 0;           // eased position (0..N)

  const chk = () => CHECKS[active];
  const checkedCount = () => Math.min(N, Math.max(0, Math.floor(scanPos + 0.0001)));
  const isChecked = (i) => scanPos >= i + 0.92;

  // the per-bucket values currently in play
  function values() {
    const c = chk();
    if (c.kind === 'onhand') return (fail ? c.fail : c.pass);
    if (c.kind === 'capacity') return (fail ? c.fail : c.pass);
    if (c.kind === 'pegging') return (fail ? c.pegFail : c.pegPass);
    return [];
  }
  function violated(i) {
    const c = chk();
    const v = values();
    if (c.kind === 'onhand') return v[i] < 0;
    if (c.kind === 'capacity') return v[i] > c.limit;
    if (c.kind === 'pegging') return v[i] !== c.plan[i];
    return false;
  }
  function violationCount() {
    let n = 0; for (let i = 0; i < N; i++) if (violated(i)) n++; return n;
  }

  function setLedger(cards) {
    tab.querySelector('#dbg-ledger').innerHTML = cards.map(c => `
      <div class="info-card" style="border-left:3px solid ${c.color}"><div class="info-card-title">${c.title}</div><div class="info-card-body">${c.body}</div></div>`).join('');
  }

  function idleLedger() {
    const c = chk();
    setLedger([{ color: c.color, title: `${c.label} · showing ${fail ? 'FAIL' : 'PASS'}`,
      body: `${c.meaning} Press <b>Run</b> to sweep all 6 buckets, or <b>Step</b> one at a time. (Click <b>${c.label}</b> again to flip to the ${fail ? 'clean PASS' : 'broken FAIL'} plan.)` }]);
  }

  function verdictLedger() {
    const c = chk();
    const v = violationCount();
    const cards = [{ color: c.color, title: `${c.label} · ${fail ? 'FAIL plan' : 'PASS plan'}`, body: c.meaning }];
    if (v === 0) {
      cards.push({ color: '#10B981', title: '✓ PASS — check clean', body: `All 6 buckets validated with no violation. This is one of the three gates the wiki requires: <em>there should not be ${c.label.toLowerCase()}</em>.` });
    } else {
      cards.push({ color: '#EF4444', title: `✗ FAIL — ${v} bucket${v > 1 ? 's' : ''} flagged`, body: `The validator found <b>${v}</b> violation${v > 1 ? 's' : ''}. Per the wiki, <em>"There should not be Negative on Hand, or Capacity Overload, or Sigma Pegging = Plan mismatch"</em> — so this plan does not pass and needs investigation back through the inputs and solver stages.` });
    }
    setLedger(cards);
  }

  function reset() { target = 0; scanPos = 0; idleLedger(); }
  function run() { target = N; }
  function step() { if (target < N) target += 1; }

  function selectCheck(k) {
    if (k === active) { fail = !fail; }   // re-click flips PASS/FAIL
    else { active = k; fail = true; }
    tab.querySelectorAll('[data-check]').forEach(b =>
      b.classList.toggle('active', b.dataset.check === active));
    reset();
  }

  // ── drawing helpers per check kind ─────────────────────────────────────────
  function drawOnHand() {
    const v = values();
    const zeroY = 176, ppu = 1.55;
    // zero baseline
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD_L - 6, zeroY); ctx.lineTo(canvas.width - PAD_R + 6, zeroY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748B'; ctx.font = '9px system-ui'; ctx.textAlign = 'right';
    ctx.fillText('0', PAD_L - 10, zeroY + 3);
    // connecting profile line (revealed up to scan)
    ctx.strokeStyle = '#38BDF855'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < N; i++) { const y = zeroY - v[i] * ppu; if (i === 0) ctx.moveTo(cx(i), y); else ctx.lineTo(cx(i), y); }
    ctx.stroke();
    for (let i = 0; i < N; i++) {
      const x = cx(i) - barW / 2, h = Math.abs(v[i]) * ppu;
      const yTop = v[i] >= 0 ? zeroY - h : zeroY;
      const done = isChecked(i), bad = violated(i);
      const fillCol = !done ? '#1b2436' : (bad ? '#EF4444' : '#10B981');
      const strokeCol = !done ? '#2b3650' : (bad ? '#EF4444cc' : '#10B981cc');
      drawRoundRect(ctx, x, yTop, barW, Math.max(2, h), 3, fillCol, strokeCol);
      ctx.fillStyle = done ? (bad ? '#fecaca' : '#bbf7d0') : '#94a3b8';
      ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(String(v[i]), cx(i), v[i] >= 0 ? yTop - 4 : zeroY + h + 11);
    }
  }

  function drawCapacity() {
    const c = chk(), v = values(), ppu = (BOT - TOP) / 150;
    const limY = BOT - c.limit * ppu;
    for (let i = 0; i < N; i++) {
      const x = cx(i) - barW / 2;
      const done = isChecked(i), bad = violated(i);
      const total = v[i] * ppu;
      const underH = Math.min(v[i], c.limit) * ppu;
      const overH = Math.max(0, v[i] - c.limit) * ppu;
      // under-limit segment
      const uFill = !done ? '#1b2436' : '#38BDF8';
      drawRoundRect(ctx, x, BOT - underH, barW, underH, 3, uFill, !done ? '#2b3650' : '#38BDF8aa');
      // over-limit segment (red)
      if (overH > 0.5) {
        const oFill = !done ? '#2a2030' : '#EF4444';
        drawRoundRect(ctx, x, BOT - underH - overH, barW, overH, 3, oFill, !done ? '#3a2b3a' : '#EF4444cc');
      }
      ctx.fillStyle = done ? (bad ? '#fecaca' : '#bae6fd') : '#94a3b8';
      ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(String(v[i]), cx(i), BOT - total - 5);
    }
    // limit line on top
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(PAD_L - 6, limY); ctx.lineTo(canvas.width - PAD_R + 6, limY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#F59E0B'; ctx.font = '9px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Capacity limit ' + c.limit, canvas.width - PAD_R - 108, limY - 5);
  }

  function drawPegging() {
    const c = chk(), peg = values(), ppu = (BOT - TOP) / 72;
    const sub = barW * 0.44, gap = barW * 0.1;
    for (let i = 0; i < N; i++) {
      const done = isChecked(i), bad = violated(i);
      const xPlan = cx(i) - sub - gap / 2, xPeg = cx(i) + gap / 2;
      const hPlan = c.plan[i] * ppu, hPeg = peg[i] * ppu;
      drawRoundRect(ctx, xPlan, BOT - hPlan, sub, hPlan, 3, '#64748B', '#94a3b8aa');
      const pegFill = !done ? '#241f33' : (bad ? '#EF4444' : '#A78BFA');
      drawRoundRect(ctx, xPeg, BOT - hPeg, sub, hPeg, 3, pegFill, !done ? '#332a4a' : (bad ? '#EF4444cc' : '#A78BFAaa'));
      // values
      ctx.font = '8px system-ui'; ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8'; ctx.fillText(String(c.plan[i]), xPlan + sub / 2, BOT - hPlan - 4);
      ctx.fillStyle = done ? (bad ? '#fecaca' : '#ddd6fe') : '#94a3b8';
      ctx.fillText(String(peg[i]), xPeg + sub / 2, BOT - hPeg - 4);
      if (done && bad) {
        ctx.fillStyle = '#EF4444'; ctx.font = 'bold 9px system-ui';
        ctx.fillText('Δ ' + (peg[i] - c.plan[i]), cx(i), TOP - 6);
      }
    }
  }

  function drawMarkers() {
    for (let i = 0; i < N; i++) {
      // bucket label
      ctx.textAlign = 'center'; ctx.font = '10px system-ui'; ctx.fillStyle = '#94a3b8';
      ctx.fillText('W' + (i + 1), cx(i), BOT + 16);
      // verdict glyph once checked
      if (isChecked(i)) {
        const bad = violated(i);
        ctx.fillStyle = bad ? '#EF4444' : '#10B981';
        ctx.font = 'bold 13px system-ui';
        ctx.fillText(bad ? '✗' : '✓', cx(i), BOT + 30);
      }
    }
  }

  function drawScanLine() {
    if (scanPos <= 0.01 || scanPos >= N - 0.01) return;
    const x = PAD_L + scanPos * slotW;
    const grad = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
    grad.addColorStop(0, '#6366F100'); grad.addColorStop(0.5, '#6366F140'); grad.addColorStop(1, '#6366F100');
    ctx.fillStyle = grad; ctx.fillRect(x - 14, TOP - 6, 28, BOT - TOP + 6);
    ctx.strokeStyle = '#6366F1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, TOP - 6); ctx.lineTo(x, BOT); ctx.stroke();
    ctx.fillStyle = '#6366F1'; ctx.beginPath();
    ctx.moveTo(x - 5, TOP - 10); ctx.lineTo(x + 5, TOP - 10); ctx.lineTo(x, TOP - 2); ctx.closePath(); ctx.fill();
  }

  let wasComplete = false;
  let raf = null;
  function draw() {
    // ease scan toward target
    scanPos += (target - scanPos) * 0.14;
    if (Math.abs(target - scanPos) < 0.01) scanPos = target;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0A0E1A'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    const c = chk();
    // title + legend
    ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui'; ctx.fillStyle = c.color;
    ctx.fillText('Check: ' + c.label, PAD_L, 26);
    ctx.font = '10px system-ui'; ctx.fillStyle = '#94a3b8';
    ctx.fillText(c.legend, PAD_L, 44);
    ctx.textAlign = 'right'; ctx.fillStyle = fail ? '#EF4444' : '#10B981';
    ctx.font = 'bold 10px system-ui';
    ctx.fillText('plan: ' + (fail ? 'FAIL' : 'PASS'), canvas.width - PAD_R, 26);

    if (c.kind === 'onhand') drawOnHand();
    else if (c.kind === 'capacity') drawCapacity();
    else if (c.kind === 'pegging') drawPegging();
    drawMarkers();
    drawScanLine();

    // progress readout
    ctx.textAlign = 'left'; ctx.font = '10px system-ui'; ctx.fillStyle = '#CBD5E1';
    const cc = checkedCount();
    ctx.fillText(`buckets checked ${Math.min(cc, N)} / ${N}`, PAD_L, BOT + 44);

    const complete = (target >= N && scanPos >= N - 0.02);
    if (complete && !wasComplete) verdictLedger();
    wasComplete = complete;

    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);

  tab.querySelectorAll('[data-check]').forEach(b => b.addEventListener('click', () => selectCheck(b.dataset.check)));
  tab.querySelector('#dbg-run').addEventListener('click', run);
  tab.querySelector('#dbg-step').addEventListener('click', step);
  tab.querySelector('#dbg-reset').addEventListener('click', reset);
  // initial selected state
  tab.querySelectorAll('[data-check]').forEach(b => b.classList.toggle('active', b.dataset.check === active));
  reset();

  return () => { if (raf) cancelAnimationFrame(raf); };
}

// ── Tab 2: the three validity checks ─────────────────────────────────────────
function checksTab() {
  const rows = [
    ['Negative On Hand', '#38BDF8', 'No material node may show a projected on-hand (BOH + receipts − consumption) below zero in any bucket.', 'Something is consuming stock that does not exist — a pegging, carry, or balance error. The plan is physically impossible.'],
    ['Capacity Overload', '#F59E0B', 'No resource may be loaded beyond its available capacity (Base + any opened overtime bands) in any bucket.', 'The plan assumes more throughput than the resource can deliver — a constrained run should never produce this; it signals the constraint was not respected.'],
    ['Σ Pegging = Plan', '#A78BFA', 'The sum of the peggings must reconcile to the plan quantity — matching across all, with no mismatch.', 'The demand-to-supply links (peggings) do not add up to what was planned, so the plan and its explanation disagree — RCA and peggings cannot be trusted.'],
  ];
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">The quick plan-quality gate</div><div class="section-desc">The wiki's sanity-check script reports six things, but only three are hard correctness checks. The rule: <em>"There should not be Negative on Hand, or Capacity Overload, or Sigma Pegging = Plan mismatch."</em></div></div>
      <div class="table-scroll">
        <table class="compare-table">
          <thead><tr><th>Check (must NOT exist)</th><th>What it means</th><th>Why a failure matters</th></tr></thead>
          <tbody>
            ${rows.map(([name, col, mean, why]) => `<tr><td style="font-weight:600;color:${col}">${name}</td><td style="color:var(--text2)">${mean}</td><td style="color:var(--text2)">${why}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">What the sanity-check script actually reports</div><div class="section-desc">There is a downloadable sanity-check script that generates a DDL + IBPL file; after running it you interpret six outputs.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #10B981"><div class="info-card-title">The three hard gates</div><div class="info-card-body"><strong>Negative on Hand</strong>, <strong>Capacity Overload</strong>, and <strong>Sigma Pegging = Plan across all</strong> — none may be present. These are the pass/fail correctness checks.</div></div>
        <div class="info-card" style="border-left:3px solid #64748B"><div class="info-card-title">Project-specific context</div><div class="info-card-body"><strong>Demand Supportability</strong> and the <strong>detailed statistics of demand</strong> are, per the wiki, "project specific" — judged against the project's expectations, not a universal threshold.</div></div>
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">Supply context</div><div class="info-card-body"><strong>BOH and ER stats</strong> are reported too; the wiki notes there should be "No problem on BOH and ER as well" — they frame the result rather than gate it.</div></div>
      </div>

      <div class="canvas-explainer"><h3>If a check fails, where do you look?</h3>
        <p>The wiki gives a verification order for the solver output: <strong>1)</strong> verify supply (BOH, ER), <strong>2)</strong> WIP, <strong>3)</strong> demand, <strong>4)</strong> safety-stock input, <strong>5)</strong> all input conditions, <strong>6)</strong> the solver, <strong>7)</strong> the Demand Fulfilment Report &amp; Delivery Plan, <strong>8)</strong> Flow Plans, <strong>9)</strong> Peggings, <strong>10)</strong> Inventory Profile, <strong>11)</strong> RCA. A failed gate tells you which branch to walk: a <strong>Negative On-Hand</strong> or <strong>Σ Pegging</strong> mismatch points at supply/WIP/peggings; a <strong>Capacity Overload</strong> points at the constraint inputs and the solver run.</p>
      </div>
    </div>`;
}

// ── Tab 3: the internal solver execution order ───────────────────────────────
function orderTab() {
  // Grounded 23-step internal order. cat: setup | plan | excess | rca | export | finish
  const steps = [
    [1,  'setup',  'Start of solver plugin execution &amp; parameter validation (internally, config validation).'],
    [2,  'setup',  'Delete / truncate of output tables.'],
    [3,  'setup',  'Data loading from LS into SCS memory (demand &amp; network data).'],
    [4,  'plan',   'WIP planning &amp; WIP RCA (WIP RCA is flag-based).'],
    [5,  'excess', 'Excess cleanup — flag-based (can occur at different stages).'],
    [6,  'plan',   'Demand Planning (OBO plan).'],
    [7,  'excess', 'Excess cleanup — flag-based (can occur at different stages).'],
    [8,  'plan',   'Safety Stock Planning.'],
    [9,  'excess', 'Excess cleanup — flag-based (can occur at different stages).'],
    [10, 'plan',   'RePlanning of late &amp; short demands — flag-based.'],
    [11, 'excess', 'Excess cleanup — flag-based (can occur at different stages).'],
    [12, 'plan',   'Push Planning for no-carry resolution — flag-based (can occur at different stages).'],
    [13, 'plan',   'Min Res utilization.'],
    [14, 'rca',    'OBO RCA and Replan In OBO RCA.'],
    [15, 'rca',    'Peggings.'],
    [16, 'export', 'Exports — write output back to LS from SCS.'],
    [17, 'rca',    'Additive Demand RCA &amp; exports.'],
    [18, 'rca',    'SS RCA &amp; exports.'],
    [19, 'rca',    'RCA Peggings &amp; exports — flag-based.'],
    [20, 'rca',    'Zero-qty additive RCA &amp; exports.'],
    [21, 'finish', 'Finished solver run — a summary of records written and overall time per main stage (load, plan, write, etc.).'],
    [22, 'finish', 'Active rule execution starts (LS incremental plan).'],
    [23, 'finish', '"Total Solver run time" is the actual SCS plugin time; the difference to overall time is the LS incremental / post-solver active-rule execution.'],
  ];
  const catColor = { setup: '#64748B', plan: '#6366F1', excess: '#F59E0B', rca: '#A78BFA', export: '#38BDF8', finish: '#10B981' };
  const catName  = { setup: 'Setup', plan: 'Plan', excess: 'Excess cleanup', rca: 'RCA / Peggings', export: 'Export', finish: 'Finish' };

  const legend = Object.keys(catName).map(k =>
    `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:14px;font-size:12px;color:var(--text2)"><span style="width:10px;height:10px;border-radius:2px;background:${catColor[k]};display:inline-block"></span>${catName[k]}</span>`).join('');

  const items = steps.map(([n, cat, text]) => `
    <div class="info-card" style="border-left:3px solid ${catColor[cat]};display:flex;gap:12px;align-items:flex-start;margin:0">
      <div style="font-weight:700;color:${catColor[cat]};min-width:26px;font-variant-numeric:tabular-nums">${String(n).padStart(2, '0')}</div>
      <div class="info-card-body" style="flex:1">${text}</div>
    </div>`).join('');

  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">What happens internally when you invoke the solver</div><div class="section-desc">The solver plans in this order (per the wiki). Note that <strong>Excess cleanup is flag-based and interleaved</strong> between the planning phases — it "can occur at different stages", which is why it appears at steps 5, 7, 9 and 11.</div></div>
      <div style="margin:4px 0 14px">${legend}</div>
      <div class="info-grid" style="grid-template-columns:1fr;gap:8px">${items}</div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">Reading the runtimes afterward</div><div class="section-desc">After a run the log prints these metrics — use them to find which stage dominates.</div></div>
      <div class="table-scroll">
        <table class="compare-table">
          <thead><tr><th>Metric</th><th>Definition</th></tr></thead>
          <tbody>
            <tr><td style="font-weight:600;color:var(--text)">Total Plan Time</td><td style="color:var(--text2)">WIP planning through the end of OBO RCA.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total WIP Plan Time</td><td style="color:var(--text2)">Started to finished WIP plan.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total Demand Plan Time</td><td style="color:var(--text2)">Started to finished plan generation.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total Inventory Plan Time</td><td style="color:var(--text2)">Started to finished safety-stock (inventory) planning.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total Write Time</td><td style="color:var(--text2)">Start of export plan to end of demand peggings (Pegging + Intermediate + BUP Pegging).</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total Additive RCA Time</td><td style="color:var(--text2)">Start of additive RCA to end of RCA peggings.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Total Solver Run Time</td><td style="color:var(--text2)">Total time taken for the whole solver run.</td></tr>
          </tbody>
        </table>
      </div>
      <div class="prose"><p>If one stage dominates — say Demand Planning — the log even reports progress like "Planned 10000 demands out of 13999", and you can cap the work with the <code>No Of Demands To Plan</code> parameter while debugging. To follow a single object's behaviour, the solver exposes <strong>trace debug handles</strong> (Demand Trace, Material Node Trace, Capacity Trace, Safety Stock Trace, WIP Trace, plus Excess Clean-up / Min Utilization / Push Planning traces) — but these are performance-intensive and should never be used in production.</p></div>
    </div>`;
}
