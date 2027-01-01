import { createModuleShell, createIQSection } from '../components/module-shell.js';
import { drawRoundRect, drawArrow } from '../components/canvas-primitives.js';

export const IQ = [
  { q: 'What does "Optimize Demand Supportability" do, and how do ReplanAtDeliveryNode and ReplanShortLateDemands differ?',
    a: `<p><strong>Because planning is order by order, some demands end up short or late even though supply appears later in the run. Optimize Demand Supportability re-plans them at the end: ReplanShortLateDemands fully re-plans the late and short part through the whole supply chain; ReplanAtDeliveryNode is a fast local version that only unplans and re-plans at the delivery node.</strong></p>
<table>
<tr><th>Value</th><th>What it does</th><th>Cost</th></tr>
<tr><td>None (default)</td><td>No re-planning at the end</td><td>—</td></tr>
<tr><td>ReplanShortLateDemands</td><td>Unplans the late and short part of those demands and re-plans it, traversing the whole supply chain like normal demand planning</td><td>Slower, more thorough</td></tr>
<tr><td>ReplanAtDeliveryNode</td><td>Unplans the delivery flow plans at the delivery node and re-plans demands there in priority order, using the supplies freed at that node</td><td>Fast; not a deep scan</td></tr>
</table>
<p><strong>Rules:</strong></p>
<ul>
<li><strong>Combinations:</strong> None is ignored when chosen with another option; when both replan options are chosen, ReplanAtDeliveryNode is ignored.</li>
<li><strong>Hard-pegged demands:</strong> their delivery flows are never unplanned.</li>
<li><strong>Intermediate delivery nodes:</strong> only flows for direct demands at the node are unplanned.</li>
<li><strong><code>Avoid Material Reallocation In Replan</code> = TRUE:</strong> a faster replan, without material reallocation.</li>
</ul>
<p><strong>Side benefit:</strong> it also fixes some cases of short or late demands with no RCA — demands that would have found supply during the RCA phase get planned in the replan instead.</p>
<p><strong>What is the trade-off?</strong> ReplanAtDeliveryNode is fast but less thorough, and can violate a demand's Build Ahead Limit: it may use stock built much earlier for safety stock. The documentation says to use it with caution.</p>
<p><strong>Key takeaway:</strong> a second chance for short and late demands — full re-plan (thorough, slow) or delivery-node re-plan (fast, local).</p>`,
    tip: 'Say why it exists (order-by-order leaves some demands short that later supply could meet), then contrast: ReplanShortLateDemands = full traversal; ReplanAtDeliveryNode = local and fast, may break BAL.' },
  { q: 'What is WIP Sweep (Iterative Deepening), and how is its depth controlled?',
    a: `<p><strong>WIP Sweep makes the solver use existing inventory — on-hand, expected receipts and WIP — on all available alternate paths, including inventory lying deeper upstream along an alternate, before it starts any fresh production. The depth setting says how many levels upstream the search goes.</strong></p>
<p><strong>Controls:</strong></p>
<table>
<tr><th>Setting</th><th>Scope</th><th>Meaning</th></tr>
<tr><td><code>Default WIP Sweep Depth</code></td><td>Global: every material node with more than one producing activity</td><td>0 (default) = no iterative deepening; n = search up to n levels deep</td></tr>
<tr><td><code>WIP Sweep Depth Measure Name</code></td><td>Local, per material node</td><td>Overrides the global depth for that node</td></tr>
<tr><td><code>Prod Graph WIP Sweep Priority Measure Name</code></td><td>Production edge</td><td>The priority in which activities are followed during the sweep; a negative value blocks traversing upstream through that activity during WIP Sweep</td></tr>
</table>
<p><strong>Notes:</strong></p>
<ul>
<li><strong>Activity markers:</strong> not recommended together with WIP Sweep; they can be counter-productive.</li>
<li><strong>No-carry nodes:</strong> a no-carry node in between counts as one of the material nodes in the depth.</li>
</ul>
<p><strong>Example (from the documentation):</strong> finished good AB needs components A and B, each with a primary and an alternate BOM (A: A1 primary, A11 alternate). Demand is 100.</p>
<table>
<tr><th>Component</th><th>Depth 0</th><th>Depth 1</th></tr>
<tr><td>A</td><td>Fresh production from A1; A11's inventory left unused</td><td>A11's inventory used first, the rest from A1</td></tr>
<tr><td>B</td><td>B1's inventory, then fresh production; B11's inventory left unused</td><td>B1 and B11 inventory used, then fresh production; no inventory left</td></tr>
</table>
<p><strong>Key takeaway:</strong> WIP Sweep uses existing stock on alternate paths before fresh starts; depth 0 = off, n = levels searched.</p>`,
    tip: 'WIP Sweep = iterative deepening over alternate paths to use existing inventory before fresh starts. Default WIP Sweep Depth (global, 0 = off) and WIP Sweep Depth Measure (per node) control it.' },
  { q: 'What is material reallocation, and what does the Multipass Solver add?',
    a: `<p><strong>Material reallocation is "stealing" a supply already planned for a later consumption to feed a new, earlier one, and creating new supply later for the one that was robbed; the net effect is less inventory build-up and more demands met. The Multipass Solver lets chosen planning steps be run again, in a specified order, to improve supportability, RCA, the safety stock plan and the capacity plan.</strong></p>
<p><strong>Material reallocation — documented example:</strong> a node has 100 units on hand and a 7-week lead time for new supply. D1 (100, due W10) is higher priority than D2 (100, due W5).</p>
<ol>
<li><strong>D1 planned first:</strong> takes the 100 on hand.</li>
<li><strong>D2 next:</strong> needs material by W5, but new supply takes 7 weeks — it looks short.</li>
<li><strong>Reallocation:</strong> give the on-hand stock to D2 and create fresh supply for D1 in W10, which is beyond the lead time. Both are met.</li>
</ol>
<p><code>Avoid Material Reallocation</code> (default false) turns it off completely.</p>
<p><strong>Multipass Solver:</strong></p>
<ul>
<li><strong>Why:</strong> order-by-order planning and post-plan steps (excess clean-up, min resource utilisation, lot-size consolidation) can leave capacity holes and short demands without a clear RCA.</li>
<li><strong><code>Use Multipass</code></strong> (default FALSE): when TRUE, the planning steps must be passed explicitly.</li>
<li><strong><code>Planning Steps</code>:</strong> default WIP, JIT, SS, EXCESS_CLEANUP, REPLAN_SHORT_LATE_DEMANDS; others include SANITY_CHECK, LOT_SIZE_CONSOLIDATION, REPLAN_AT_DELIVERY_NODE, OBO_AND_CASCADE_RCA, UNCONSTRAINED and MIN_RESOURCE_UTILIZATION.</li>
</ul>
<p><strong>Multipass example (from the documentation):</strong> D1 (90 of FG1, W1), D2 (20 of FG1, W2) and D3 (50 of FG2, W2) share plant capacity of 110 in W1 and 100 in W2, with a lot size of 100. D1's lot of 100 leaves 10 capacity in W1; D2 needs another lot of 100 in W2, using all of W2; D3 goes short. A later step, excess clean-up by lot-size consolidation, removes the 90 units of FG1 excess by consolidating FG1 production in W1 to 110 units, which still meets the minimum lot size and both FG1 demands.</p>
<p><strong>Key takeaway:</strong> reallocation = give existing stock to the demand that cannot wait and re-supply the one that can; multipass = re-run chosen steps to close gaps left by order-by-order planning.</p>`,
    tip: 'Reallocation: D1 (W10) took the on-hand; D2 (W5) is inside the 7-week lead time; swap — on-hand to D2, fresh supply to D1. Multipass: Use Multipass + an explicit list of Planning Steps.' },
];

// ── Grounded teaching scenario ────────────────────────────────────────────────
// Supply pool = 100 units; three demands by demand priority; 20 units of idle WIP.
const DEMANDS = [
  { id: 'D1', pri: 1, need: 50 },
  { id: 'D2', pri: 2, need: 40 },
  { id: 'D3', pri: 3, need: 30 },
];
const POOL = 100;
const WIP = 20;

// Plan state after each pass index (0 = nothing done).
// Returns { fill:{D1,D2,D3}, score, note, realloc }
function planAfter(pass) {
  // Pass 1 — greedy priority peg of the 100-unit pool, top-down.
  let pool = POOL;
  const fill = {};
  for (const d of DEMANDS) { const take = Math.min(d.need, pool); fill[d.id] = take; pool -= take; }
  // fill = D1 50, D2 40, D3 10  (D3 short 20)
  let score = 100;                 // objective: lower is better (illustrative)
  let realloc = false;
  if (pass >= 2) { fill.D3 = Math.min(30, fill.D3 + WIP); score = 72; }  // WIP sweep: +20 → D3 30
  if (pass >= 3) { score = 54; realloc = true; }                        // reallocation: same fill, cheaper source
  if (pass >= 4) { score = 48; realloc = true; }                        // multipass converged
  return { fill, score, realloc };
}

const PASS_NOTE = {
  0: 'Press ▶ Next Pass to run the solver one pass at a time.',
  1: 'Pass 1 · Priority greedy peg: scarce 100 units go top-down — D1 50, D2 40, D3 10. D3 short 20.',
  2: 'Pass 2 · WIP sweep: 20 idle WIP units swept into D3 → 30/30. All demand filled.',
  3: 'Pass 3 · Material reallocation: D2 re-pegged to a cheaper source. Same fill, objective 72 → 54.',
  4: 'Pass 4 · Multipass: iterated to convergence — no improving move left. Objective 54 → 48. Final.',
};

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Optimization & Ops',
    title: 'Optimization Passes',
    subtitle: 'The solver does not build a plan in one shot — it runs ordered passes, each improving the last. Step through the Priority greedy peg, a WIP sweep, a material reallocation, and multipass convergence, and watch the fill rate and the objective score move.',
    tabs: [
      { id: 'passes',  label: '🚀 Pass-by-Pass' },
      { id: 'anatomy', label: '🧩 The Four Passes', content: anatomyTab() },
      { id: 'concepts', label: '📖 How It Works', content: conceptsTab() },
      { id: 'iq',      label: '🎯 Interview Q&A' },
    ],
  });

  const cleanup = buildCanvas(container);
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return cleanup;
}

// ── Tab 1: live pass-by-pass canvas ───────────────────────────────────────────
function buildCanvas(container) {
  const tab = container.querySelector('#tab-passes');
  tab.innerHTML = `
    <div class="canvas-wrap">
      <div class="canvas-caption">One scarce supply pool of <b>100</b> against three demands — <b style="color:#F87171">D1</b> (pri 1, 50), <b style="color:#FBBF24">D2</b> (pri 2, 40), <b style="color:#38BDF8">D3</b> (pri 3, 30). Total demand is 120, so pass 1 cannot fill everyone. Step the passes and watch the plan improve: WIP sweep closes the short, reallocation lowers cost, multipass converges.</div>
      <canvas id="opt-canvas" width="860" height="360" style="width:100%;max-width:860px"></canvas>
      <div class="canvas-controls">
        <button class="ctrl-btn" id="opt-next">▶ Next Pass</button>
        <button class="ctrl-btn" id="opt-all">⏭ Run All</button>
        <button class="ctrl-btn" id="opt-reset">↺ Reset</button>
        <span class="ctrl-label" id="opt-status">Press ▶ Next Pass to run the solver one pass at a time.</span>
      </div>
    </div>
    <div class="canvas-explainer">
      <h3>What you're watching</h3>
      <p>Each bar is one demand: the dim track is what it <strong>needs</strong>, the filled part is what the plan <strong>pegs</strong> to it. The <strong>objective score</strong> (lower is better) is the cost the solver is trying to drive down.</p>
      <p><strong>Pass 1</strong> walks the sorted demand list top-down and hands the scarce 100 units to the highest priorities first — D1 and D2 fill, D3 is left short 20. <strong>Pass 2</strong> sweeps in 20 units of idle WIP before building anything new, closing D3 to 30/30. <strong>Pass 3</strong> re-pegs D2 from an expensive source to a cheaper one — the fill does not change but the score drops. <strong>Pass 4</strong> repeats until no move improves the plan: convergence, and the plan is final. No later pass is ever allowed to break a peg it already gave to a higher-priority demand.</p>
    </div>`;

  const canvas = tab.querySelector('#opt-canvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const statusEl = tab.querySelector('#opt-status');

  let pass = 0;          // 0..4
  let pop = 0;           // animation pulse after a pass
  let shownScore = 100;  // eased score readout

  function setPass(p) {
    pass = Math.max(0, Math.min(4, p));
    pop = 16;
    statusEl.textContent = PASS_NOTE[pass];
  }
  function next() { if (pass < 4) setPass(pass + 1); }
  function runAll() { setPass(4); }
  function reset() { pass = 0; pop = 10; shownScore = 100; statusEl.textContent = PASS_NOTE[0]; }

  const barX = 180, barW = 480, barH = 46, barGap = 30, topY = 70;

  let raf = null;
  function draw() {
    if (pop > 0) pop--;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0A0E1A'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    const state = planAfter(pass);
    const colors = { D1: '#F87171', D2: '#FBBF24', D3: '#38BDF8' };

    // header
    ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui'; ctx.fillStyle = '#CBD5E1';
    ctx.fillText('Demand fill — pegged vs needed', barX, 44);
    ctx.font = '10px system-ui'; ctx.fillStyle = '#64748B';
    ctx.fillText(pass === 0 ? 'no passes run yet' : `after pass ${pass} of 4`, barX, 58);

    // pass pips
    for (let i = 1; i <= 4; i++) {
      const px = barX + barW - 18 - (4 - i) * 26;
      ctx.beginPath(); ctx.arc(px, 50, 7, 0, Math.PI * 2);
      ctx.fillStyle = i <= pass ? '#A78BFA' : '#1e2a3f'; ctx.fill();
      ctx.font = 'bold 9px system-ui'; ctx.fillStyle = i <= pass ? '#0A0E1A' : '#475569';
      ctx.textAlign = 'center'; ctx.fillText(String(i), px, 53);
    }

    DEMANDS.forEach((d, i) => {
      const y = topY + i * (barH + barGap);
      const filled = state.fill[d.id];
      const frac = filled / d.need;
      const c = colors[d.id];
      const isD3grow = d.id === 'D3' && pass >= 2;
      const isD2realloc = d.id === 'D2' && state.realloc;

      // label
      ctx.textAlign = 'left'; ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#E2E8F0';
      ctx.fillText(d.id, 40, y + 22);
      ctx.font = '10px system-ui'; ctx.fillStyle = '#64748B';
      ctx.fillText(`priority ${d.pri}`, 40, y + 38);
      ctx.fillText(`need ${d.need}`, 110, y + 22);

      // track
      drawRoundRect(ctx, barX, y, barW, barH, 8, '#0d1322', '#1e2a3f');
      // fill
      const grow = (isD3grow && pop > 0) ? (pop / 16) * 6 : 0;
      const fw = Math.max(0, barW * frac);
      if (fw > 0) {
        drawRoundRect(ctx, barX, y - grow / 2, fw, barH + grow, 8, c + '44', c);
      }

      // short marker
      if (filled < d.need) {
        const sx = barX + fw;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#EF4444AA'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(sx, y - 4); ctx.lineTo(sx, y + barH + 4); ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'left'; ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#F87171';
        ctx.fillText(`short ${d.need - filled}`, barX + barW + 12, y + 28);
      } else {
        ctx.textAlign = 'left'; ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#34D399';
        ctx.fillText('filled ✓', barX + barW + 12, y + 28);
      }

      // in-bar qty
      ctx.textAlign = 'center'; ctx.font = 'bold 15px system-ui'; ctx.fillStyle = '#0A0E1A';
      if (fw > 44) ctx.fillText(`${filled} / ${d.need}`, barX + fw / 2, y + 29);

      // reallocation arrow on D2 (pass 3+)
      if (isD2realloc) {
        const ay = y + barH / 2;
        drawArrow(ctx, barX + barW + 70, ay - 18, barX + barW + 70, ay + 14, '#34D399CC', 1.8);
        ctx.textAlign = 'left'; ctx.font = '9px system-ui'; ctx.fillStyle = '#34D399';
        ctx.fillText('re-pegged', barX + barW + 84, ay - 4);
        ctx.fillText('→ cheaper src', barX + barW + 84, ay + 8);
      }
      // WIP sweep tag on D3
      if (isD3grow) {
        ctx.textAlign = 'left'; ctx.font = '9px system-ui'; ctx.fillStyle = '#38BDF8';
        ctx.fillText('+20 WIP swept in', barX + 6, y + barH + 14);
      }
    });

    // objective score panel
    const sx = 40, sy = topY + 3 * (barH + barGap) + 2, sw = barW + 120, sh = 54;
    drawRoundRect(ctx, sx, sy, sw, sh, 10, '#111827', '#6366F1');
    shownScore += (state.score - shownScore) * 0.18;
    ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui'; ctx.fillStyle = '#A5B4FC';
    ctx.fillText('Objective score  (lower = cheaper plan)', sx + 18, sy + 22);
    ctx.font = 'bold 28px system-ui';
    ctx.fillStyle = state.score <= 48 ? '#34D399' : '#E2E8F0';
    ctx.fillText(shownScore.toFixed(0), sx + 18, sy + 46);
    // mini bar for score (100 → 48)
    const gx = sx + 120, gw = sw - 150, gy = sy + 34;
    drawRoundRect(ctx, gx, gy, gw, 12, 6, '#0d1322', '#1e2a3f');
    const sfrac = Math.max(0, Math.min(1, (shownScore - 40) / (100 - 40)));
    drawRoundRect(ctx, gx, gy, gw * sfrac, 12, 6, '#6366F155', '#6366F1');
    ctx.textAlign = 'right'; ctx.font = '10px system-ui'; ctx.fillStyle = '#64748B';
    ctx.fillText(pass >= 4 ? 'converged' : 'improving…', sx + sw - 16, sy + 20);

    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);

  tab.querySelector('#opt-next').addEventListener('click', next);
  tab.querySelector('#opt-all').addEventListener('click', runAll);
  tab.querySelector('#opt-reset').addEventListener('click', reset);

  return () => { if (raf) cancelAnimationFrame(raf); };
}

// ── Tab 2: the four passes (static) ───────────────────────────────────────────
function anatomyTab() {
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">The four passes, in order</div><div class="section-desc">The solver refines one plan through a fixed sequence of passes. Each pass has a single job, and each later pass is constrained not to undo the priorities an earlier pass established.</div></div>
      <div class="table-scroll">
        <table class="compare-table">
          <thead><tr><th>Pass</th><th>What it does</th><th>Principle</th></tr></thead>
          <tbody>
            <tr><td style="font-weight:700;color:var(--accent-text)">1 · Priority greedy peg</td><td>Walk the sorted demand list top-down; peg the scarce supply to the highest-priority demands first. Here: D1 50, D2 40, D3 10 (short 20).</td><td>Priority wins scarcity — the low-priority demand is the one left short.</td></tr>
            <tr><td style="font-weight:700;color:var(--accent-text)">2 · WIP sweep</td><td>Find supply that already exists (WIP, on-hand, in-transit) and sweep it into open demand before building anything new. Here: 20 WIP → D3, now 30/30.</td><td>Consume what exists before creating new supply — it is cheaper and already in the pipeline.</td></tr>
            <tr><td style="font-weight:700;color:var(--accent-text)">3 · Material reallocation</td><td>Swap pegs among equal-fill alternatives to cut cost — re-peg D2 from an expensive source to a cheaper one. Fill unchanged; objective drops.</td><td>Full fill ≠ cheapest fill; move pegs to improve the objective without disturbing higher-priority pegs.</td></tr>
            <tr><td style="font-weight:700;color:var(--accent-text)">4 · Multipass</td><td>Repeat the passes until no improving move remains — a fixed point. Objective settles; the plan is final.</td><td>Iterate to convergence; each pass is monotonically non-worsening, so the loop terminates.</td></tr>
          </tbody>
        </table>
      </div>

      <div class="info-grid" style="margin-top:18px">
        <div class="info-card" style="border-left:3px solid #F87171"><div class="info-card-title">Priority is a guard-rail, not just an order</div><div class="info-card-body">Demand priority decides pass 1's order <em>and</em> forbids every later pass from breaking a peg already given to a higher-priority demand. That is what keeps reallocation from "robbing" D1 to make D3 cheaper.</div></div>
        <div class="info-card" style="border-left:3px solid #FBBF24"><div class="info-card-title">Sweep before build</div><div class="info-card-body">New supply is the last resort. WIP, on-hand and in-transit are swept first, so the plan only creates fresh orders for what is genuinely still short.</div></div>
        <div class="info-card" style="border-left:3px solid #34D399"><div class="info-card-title">Cost after coverage</div><div class="info-card-body">Reallocation runs once coverage is settled. It never lowers fill — it only finds a cheaper way to deliver the same fill, dropping the objective score.</div></div>
      </div>
    </div>`;
}

// ── Tab 3: concepts (static) ──────────────────────────────────────────────────
function conceptsTab() {
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">Why passes, and why ordered?</div><div class="section-desc">A single-shot optimum over a large supply network is intractable and brittle. Ordered passes make the plan both explainable and stable.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #6366F1"><div class="info-card-title">Decompose the problem</div><div class="info-card-body">Coverage (who gets the scarce supply) and cost (which source delivers it) are separated into different passes. Each pass is a smaller, well-defined problem the solver can reason about and a planner can audit.</div></div>
        <div class="info-card" style="border-left:3px solid #A78BFA"><div class="info-card-title">Monotone improvement</div><div class="info-card-body">Every pass is constrained to leave the plan no worse than it found it — fill never drops, higher-priority pegs never break, and the objective never rises. That guarantee is what makes the multipass loop safe to run to convergence.</div></div>
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">Convergence = a stopping rule</div><div class="info-card-body">The solver keeps sweeping passes until a full sweep finds <strong>nothing</strong> left to improve — a fixed point. That is the signal the plan is final; without it the solver would never know when to stop.</div></div>
      </div>

      <div class="canvas-explainer" style="margin-top:18px"><h3>Why a later pass may never break a higher-priority peg</h3>
        <p>If material reallocation were allowed to un-peg D1 to make D3's plan cheaper, the objective might fall but the <strong>business intent</strong> encoded in the demand priorities would be violated — a lower-priority order would displace a higher one. So every improving move is checked against the priority order first: it may shuffle pegs <em>within</em> what the priority order permits, but it can never move scarce supply from a higher-priority demand to a lower one. This is the difference between a planning solver and a pure cost minimiser — demand priority is a hard constraint on optimisation, not merely a tie-breaker.</p>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">Reading the objective score</div><div class="section-desc">In this module the score is illustrative (100 → 48), but the shape is real: coverage closes first, then cost falls, then it flattens at convergence.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #EF4444"><div class="info-card-title">Pass 1 → 2: coverage</div><div class="info-card-body">The biggest early gain is closing the short with existing WIP — fill goes from 100/120 to 120/120.</div></div>
        <div class="info-card" style="border-left:3px solid #FBBF24"><div class="info-card-title">Pass 3: cost</div><div class="info-card-body">With everyone filled, reallocation trims the expensive sourcing decisions that the greedy pass made under pressure.</div></div>
        <div class="info-card" style="border-left:3px solid #34D399"><div class="info-card-title">Pass 4: flatten</div><div class="info-card-body">The last pass finds only small gains, then none — the curve flattens and the solver stops.</div></div>
      </div>
    </div>`;
}
