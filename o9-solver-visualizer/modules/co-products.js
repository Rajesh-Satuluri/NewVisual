import { createModuleShell, createIQSection } from '../components/module-shell.js';
import { drawRoundRect, drawArrow } from '../components/canvas-primitives.js';

export const IQ = [
  { q: 'What is a co-product in the SCS, and how is it modelled?',
    a: `<p><strong>A co-product is a second item produced by the same activity that makes the main item — for example scrap produced alongside steel. It is modelled on the production graph, with each output's ratio, and is available only for manufacturing graphs.</strong></p>
<ul>
<li><strong>Modelling:</strong> the activity has production edges to several material nodes, each with its yield (ratio).</li>
<li><strong>Scope:</strong> manufacturing graphs only.</li>
<li><strong>Independent demand:</strong> the co-product can be sold or processed further, so it can have its own demand.</li>
<li><strong>Effect on planning:</strong> planning demand for the main item also creates flow plans for the co-products; their surplus is pegged to stock (Inventory Demand).</li>
</ul>
<p><strong>Example (from the documentation):</strong> for every 100 units of ore consumed by the steel-making process, 80 units of steel and 20 units of scrap are produced.</p>
<table>
<tr><th>Demand</th><th>Production pegging</th></tr>
<tr><td>80 steel</td><td>80 pegged to steel; 20 scrap pegged to stock (Inventory Demand)</td></tr>
<tr><td>80 steel + 20 scrap</td><td>80 pegged to steel, 20 to scrap</td></tr>
<tr><td>80 steel + 10 scrap</td><td>80 to steel, 10 to scrap, 10 scrap to stock</td></tr>
</table>
<p><strong>Limitation:</strong> time-varying yields are not supported for co-products; date-effective alternate activities are the workaround.</p>
<p><strong>Key takeaway:</strong> co-products are extra outputs on the same production activity, in fixed ratios, with surplus pegged to stock.</p>`,
    tip: 'One line: "co-products = several production edges from one manufacturing activity in fixed ratios (ore → 80 steel + 20 scrap); surplus goes to Inventory Demand."' },
  { q: 'Demand arrives only for the co-product. What does "No Build" control, and what happens with and without it?',
    a: `<p><strong>Making the co-product to meet its own demand also makes the main product, often in large, unwanted quantities. The <code>No Build</code> production-graph measure lets planners stop an activity from producing a co-product for orders that use it as their primary path; that demand is then met only from co-product already made for other demands.</strong></p>
<table>
<tr><th>No Build</th><th>Behaviour</th></tr>
<tr><td>TRUE</td><td>For orders using that activity–node edge as their primary path, the activity is not allowed to produce the co-product. Alternates, if configured, are used; otherwise only stock already produced can serve the demand</td></tr>
<tr><td>FALSE / NULL (default)</td><td>The activity produces the co-product in its yield ratio, whatever node the order is on</td></tr>
</table>
<p><strong>Example (from the documentation, ore → 80 steel + 20 scrap):</strong></p>
<table>
<tr><th>Demand</th><th>No Build</th><th>Result</th></tr>
<tr><td>80 scrap only</td><td>FALSE</td><td>80 pegged to scrap; <strong>320 steel</strong> produced and pegged to stock</td></tr>
<tr><td>80 scrap only, no scrap in stock</td><td>TRUE</td><td>Demand is short; the constraint report shows NoBuild</td></tr>
<tr><td>80 steel + 80 scrap, no scrap in stock</td><td>TRUE</td><td>80 to steel, 20 to scrap, 60 scrap short (NoBuild)</td></tr>
</table>
<p><strong>What is the trade-off?</strong> Without No Build, co-product demand is met but drags large amounts of main product into stock (320 steel for 80 scrap). With it, no unwanted main product is made, but co-product demand beyond what main-product production yields goes short.</p>
<p><strong>Key takeaway:</strong> No Build stops producing the co-product for its own demand; that demand then lives off what main-product production leaves over.</p>`,
    tip: 'Quote the 80-scrap case: without No Build you make 320 steel you did not need; with No Build the scrap demand is short with a NoBuild constraint.' },
  { q: 'What is the difference between a co-product and a by-product in SCS pegging, and how is it configured?',
    a: `<p><strong>By default every joint output is treated as a co-product, and supplies are pegged to it in proportion. Marking a production edge as a by-product with <code>Is Producing Byproduct</code> = 1 keeps its flow plans but excludes it from pegging.</strong></p>
<table>
<tr><th></th><th>Co-product (default)</th><th>By-product</th></tr>
<tr><td>Setting</td><td><code>Is Producing Byproduct</code> = 0 / NULL</td><td><code>Is Producing Byproduct</code> = 1</td></tr>
<tr><td>Flow plans</td><td>Created</td><td>Created (unchanged)</td></tr>
<tr><td>Pegging</td><td>Supplies pegged proportionately to it</td><td>Excluded from consumption and production pegging</td></tr>
<tr><td>Demand</td><td>Can have its own demand</td><td>Assumed to have no demand</td></tr>
</table>
<p><strong>Configuration:</strong> a Boolean measure at grain Item × Location × Activity × Version, set in the Activity tab of the SCS config UI. No extra parameter is needed.</p>
<p><strong>Example (from the documentation):</strong> a shipment activity produces FG_1 at DC_1 together with two by-products, T&amp;E1 and T&amp;E2. By default the pegging shares supplies across all three; with the by-product flag set on the T&amp;E edges, the pegging shows only FG_1, while the T&amp;E flow plans remain.</p>
<p><strong>Incremental planning:</strong> co-products are supported in incremental planning with no extra configuration — a change in main-product demand changes the co-products produced too.</p>
<p><strong>Key takeaway:</strong> co-product = pegged (default); by-product = same flow plans, excluded from pegging, assumed to have no demand.</p>`,
    tip: 'Default = co-product, pegged proportionately. Is Producing Byproduct = 1 ⇒ flow plans stay, pegging excludes it, and no demand is assumed.' },
];

// ── Grounded teaching model: one activity, three co-outputs ───────────────────
const RATIOS = { A: 60, B: 30, C: 10 };     // output per single activity run
const DEMAND = { A: 120, B: 30, C: 10 };    // demand on each co-output
const OUTPUTS = ['A', 'B', 'C'];
const COLORS = { A: '#6366F1', B: '#38BDF8', C: '#A78BFA' };

// Runs needed so a chosen driver's demand is met (ceil), then resulting outputs.
function planFor(driver) {
  const runs = Math.ceil(DEMAND[driver] / RATIOS[driver]);
  const out = {};
  OUTPUTS.forEach(k => {
    const made = runs * RATIOS[k];
    const matched = Math.min(made, DEMAND[k]);
    const excess = Math.max(0, made - DEMAND[k]);
    const short = Math.max(0, DEMAND[k] - made);
    out[k] = { made, matched, excess, short };
  });
  return { runs, out };
}

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Models Supported',
    title: 'Co-Products',
    subtitle: 'One activity, many outputs at once. When a single run produces several materials in fixed proportions, you can never make one without the rest — so satisfying one demand forces excess or shortage on the others. Pick which demand drives the run count and watch the joint-production trade-off.',
    tabs: [
      { id: 'joint',    label: '⚗️ Joint Output' },
      { id: 'ratios',   label: '📖 Ratios & Types', content: ratiosTab() },
      { id: 'concepts', label: '🧩 Why It\'s Hard', content: conceptsTab() },
      { id: 'iq',       label: '🎯 Interview Q&A' },
    ],
  });

  const cleanup = buildCanvas(container);
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return cleanup;
}

// ── Tab 1: live joint-output canvas ───────────────────────────────────────────
function buildCanvas(container) {
  const tab = container.querySelector('#tab-joint');
  tab.innerHTML = `
    <div class="canvas-wrap">
      <div class="canvas-caption">One activity produces <b style="color:var(--accent-text)">A</b>, <b style="color:#38BDF8">B</b> and <b style="color:#A78BFA">C</b> together, <b>${RATIOS.A} : ${RATIOS.B} : ${RATIOS.C}</b> per run. Demands are A ${DEMAND.A}, B ${DEMAND.B}, C ${DEMAND.C}. Choose which demand <b>drives the run count</b> and watch the others go <b style="color:#F59E0B">excess</b> or <b style="color:#EF4444">short</b>. No run count satisfies all three.</div>
      <canvas id="cop-canvas" width="860" height="360" style="width:100%;max-width:860px"></canvas>
      <div class="canvas-controls">
        <button class="ctrl-btn" id="cop-a">▶ Run to satisfy A</button>
        <button class="ctrl-btn" id="cop-b">▶ Run to satisfy B</button>
        <button class="ctrl-btn" id="cop-c">▶ Run to satisfy C</button>
        <button class="ctrl-btn" id="cop-reset">↺ Reset</button>
        <span class="ctrl-label" id="cop-status">Pick which demand should drive the run count.</span>
      </div>
    </div>
    <div class="canvas-explainer">
      <h3>What you're watching</h3>
      <p>The activity can only be run a <strong>whole number of times</strong>, and every run makes <code>${RATIOS.A} A + ${RATIOS.B} B + ${RATIOS.C} C</code> — the ratio is fixed. <strong>Run to satisfy A</strong> needs <code>ceil(120 / 60) = 2</code> runs → A = 120 ✓, but B = 60 (<strong style="color:#F59E0B">30 excess</strong>) and C = 20 (<strong style="color:#F59E0B">10 excess</strong>). <strong>Run to satisfy B</strong> needs just <code>1</code> run → B = 30 ✓, but A = 60 (<strong style="color:#EF4444">short 60</strong>) and C = 10 ✓.</p>
      <p>That is the whole difficulty of joint production: because the outputs are <strong>tied by ratio</strong>, hitting one demand exactly throws the others off. The solver has to choose whose demand sets the run count and then absorb the fallout — <strong>hold, push downstream, or scrap</strong> the excess co-outputs, or leave a lower-priority co-output <strong>short</strong>. The green portion of each bar is matched to demand, amber is overproduction, red is unmet demand.</p>
    </div>`;

  const canvas = tab.querySelector('#cop-canvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const statusEl = tab.querySelector('#cop-status');

  let driver = null;
  let plan = null;
  let anim = 0;        // 0..1 fill progress

  function run(d) {
    driver = d; plan = planFor(d); anim = 0;
    const parts = OUTPUTS.map(k => {
      const o = plan.out[k];
      if (o.short) return `${k} short ${o.short}`;
      if (o.excess) return `${k} +${o.excess} excess`;
      return `${k} met`;
    });
    statusEl.textContent = `Drive by ${d}: ${plan.runs} run(s) → ${parts.join(' · ')}.`;
  }
  function reset() { driver = null; plan = null; anim = 0; statusEl.textContent = 'Pick which demand should drive the run count.'; }

  const actX = 70, actY = 150, actW = 150, actH = 80;
  const outX = 430, outW = 360, rowH = 86, outY0 = 44;

  let raf = null;
  function draw() {
    if (plan && anim < 1) anim = Math.min(1, anim + 0.04);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0A0E1A'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    // activity node
    drawRoundRect(ctx, actX, actY, actW, actH, 12, '#111827', driver ? '#10B981' : '#334155');
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui'; ctx.fillStyle = '#E2E8F0';
    ctx.fillText('ACTIVITY', actX + actW / 2, actY + 26);
    ctx.font = '11px system-ui'; ctx.fillStyle = '#94A3B8';
    ctx.fillText(driver ? `${plan.runs} run${plan.runs > 1 ? 's' : ''}` : 'idle', actX + actW / 2, actY + 46);
    ctx.font = '9px system-ui'; ctx.fillStyle = '#64748B';
    ctx.fillText(`${RATIOS.A}:${RATIOS.B}:${RATIOS.C} per run`, actX + actW / 2, actY + 64);

    // header
    ctx.textAlign = 'left'; ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#CBD5E1';
    ctx.fillText('Co-outputs (made this plan vs demand)', outX, 28);

    // the three output bars
    OUTPUTS.forEach((k, i) => {
      const y = outY0 + i * rowH + 6;
      const o = plan ? plan.out[k] : { made: 0, matched: 0, excess: 0, short: 0 };
      const col = COLORS[k];
      const barX = outX, barY = y + 26, barH = 34;
      const scale = outW / 140;   // px per unit (140 units ≈ full width)
      const demW = DEMAND[k] * scale;

      // arrow from activity
      if (driver) drawArrow(ctx, actX + actW, actY + actH / 2, outX - 6, barY + barH / 2, col + '99', 1.6);

      // label
      ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui'; ctx.fillStyle = col;
      ctx.fillText(`Output ${k}`, barX, y + 18);
      ctx.font = '10px system-ui'; ctx.fillStyle = '#64748B';
      ctx.fillText(`ratio ${RATIOS[k]}/run · demand ${DEMAND[k]}`, barX + 70, y + 18);

      // demand outline
      drawRoundRect(ctx, barX, barY, demW, barH, 6, '#0d1322', '#1e2a3f');

      const a = anim;
      const matchedW = o.matched * scale * a;
      const excessW = o.excess * scale * a;
      const shortW = o.short * scale * a;

      // matched (green) up to demand
      if (matchedW > 0) drawRoundRect(ctx, barX, barY, matchedW, barH, 6, '#10B98155', '#10B981');
      // short (red) remainder of the demand outline
      if (shortW > 0) {
        const sx = barX + matchedW;
        drawRoundRect(ctx, sx, barY, shortW, barH, 6, '#EF444433', '#EF4444');
      }
      // excess (amber) beyond the demand outline
      if (excessW > 0) {
        const ex = barX + demW;
        drawRoundRect(ctx, ex, barY, excessW, barH, 6, '#F59E0B44', '#F59E0B');
      }

      // readout
      ctx.textAlign = 'right'; ctx.font = 'bold 11px system-ui';
      let tag = '', tc = '#94A3B8';
      if (plan) {
        if (o.short) { tag = `made ${o.made} · short ${o.short}`; tc = '#EF4444'; }
        else if (o.excess) { tag = `made ${o.made} · +${o.excess} excess`; tc = '#F59E0B'; }
        else { tag = `made ${o.made} · met`; tc = '#10B981'; }
      }
      ctx.fillStyle = tc;
      ctx.fillText(tag, outX + outW + 60, y + 18);
    });

    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);

  tab.querySelector('#cop-a').addEventListener('click', () => run('A'));
  tab.querySelector('#cop-b').addEventListener('click', () => run('B'));
  tab.querySelector('#cop-c').addEventListener('click', () => run('C'));
  tab.querySelector('#cop-reset').addEventListener('click', reset);

  return () => { if (raf) cancelAnimationFrame(raf); };
}

// ── Tab 2: ratios & types (static, grounded) ──────────────────────────────────
function ratiosTab() {
  const rows = [
    ['1', '60', '30', '10'],
    ['2', '120', '60', '20'],
    ['3', '180', '90', '30'],
  ];
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">Fixed ratios — the run multiplies every output together</div><div class="section-desc">Each co-output has its own ratio per activity run. Good output of a material = <code>run quantity × that output\'s ratio</code>. The ratios never move relative to each other.</div></div>
      <div class="table-scroll">
        <table class="compare-table">
          <thead><tr><th>Runs</th><th>Output A (×${RATIOS.A})</th><th>Output B (×${RATIOS.B})</th><th>Output C (×${RATIOS.C})</th></tr></thead>
          <tbody>${rows.map(([r, a, b, c]) => `<tr><td style="font-weight:700;color:var(--accent-text)">${r}</td><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody>
        </table>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">Primary, co-product, by-product</div><div class="section-desc">All three leave the same joint activity in fixed ratio. They differ in intent and value, not mechanics.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #6366F1"><div class="info-card-title">Primary (main) product</div><div class="info-card-body">The output the activity is normally planned <strong>for</strong> — its demand usually drives how many runs the solver makes. In the demo, A plays this role.</div></div>
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">Co-product</div><div class="info-card-body">A genuinely <strong>demanded</strong> joint output of real value that comes along with the primary. It has its own demand to satisfy and its own inventory to manage.</div></div>
        <div class="info-card" style="border-left:3px solid #F59E0B"><div class="info-card-title">By-product</div><div class="info-card-body">A <strong>low-value</strong> co-output — sometimes with no demand at all, sometimes a <strong>negative value / disposal cost</strong>. You may have to pay to remove it, so overproducing it is doubly bad.</div></div>
      </div>

      <div class="canvas-explainer" style="margin-top:18px"><h3>Real-world joint production</h3>
        <p>Co-products appear wherever one physical process yields several things at once: crude refining (one run → gasoline + diesel + naphtha), meat processing (one carcass → many cuts), chemical reactions (main product + by-products), and semiconductor fab (one wafer lot → several speed/quality bins). In every case the planner cannot order "just the diesel" — the run that makes diesel also makes everything else in the barrel, in the ratio the process dictates.</p>
      </div>
    </div>`;
}

// ── Tab 3: why it's hard (static, grounded) ───────────────────────────────────
function conceptsTab() {
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">Why joint production is hard to plan</div><div class="section-desc">Tying outputs together removes the solver\'s freedom to plan each material on its own. One decision — how many runs — sets the supply of <em>all</em> co-outputs at once.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #6366F1"><div class="info-card-title">One lever, many outputs</div><div class="info-card-body">The only real decision is the <strong>run count</strong>. Pick it to satisfy one demand and the ratio decides every other output's quantity for you — there is no independent dial per material.</div></div>
        <div class="info-card" style="border-left:3px solid #F59E0B"><div class="info-card-title">Forced overproduction</div><div class="info-card-body">Running enough for a high-demand co-output <strong>overproduces</strong> the low-demand ones. In the demo, satisfying A (2 runs) forces <strong>30 excess B</strong> and <strong>10 excess C</strong> that must be held, pushed, or scrapped.</div></div>
        <div class="info-card" style="border-left:3px solid #EF4444"><div class="info-card-title">Forced shortage</div><div class="info-card-body">Run instead to a low-demand co-output and the high-demand one goes <strong>short</strong>. Satisfying B (1 run) leaves A <strong>short 60</strong>. Someone always loses when demands don't match the ratio.</div></div>
      </div>

      <div class="section-header" style="margin-top:22px"><div class="section-title">What the solver does with the fallout</div><div class="section-desc">After the run count is set, the excess and shortages flow into the rest of the plan.</div></div>
      <div class="table-scroll">
        <table class="compare-table">
          <thead><tr><th>Outcome</th><th>Handled by</th></tr></thead>
          <tbody>
            <tr><td style="font-weight:600;color:var(--text)">Excess co-output</td><td>Held as inventory (if the node can carry), <strong>pushed</strong> downstream, or cleaned up / scrapped by <strong>excess cleanup</strong> — especially for by-products with no demand.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Short co-output</td><td>Left unmet (demand short) or covered by an <strong>alternate activity</strong> that makes that material without the joint tie, if one exists.</td></tr>
            <tr><td style="font-weight:600;color:var(--text)">Balancing</td><td>The solver weighs whose demand drives the run count using <strong>priority</strong> and the objective — the primary / highest-priority co-output usually wins.</td></tr>
          </tbody>
        </table>
      </div>

      <div class="canvas-explainer" style="margin-top:18px"><h3>Where it connects</h3>
        <p>Co-products lean on two mechanics you have already seen. <strong>Excess cleanup</strong> decides what happens to overproduced co-outputs and valueless by-products. <strong>Yield</strong> stacks on top: each output's ratio is effectively its yield from the run, and a co-output can carry its own yield loss as well. The planning skill is accepting that <em>perfect</em> matching is usually impossible, and choosing which co-output to serve exactly and which to let drift into excess or shortage.</p>
      </div>
    </div>`;
}
