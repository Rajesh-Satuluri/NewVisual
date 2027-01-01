import { createModuleShell, createIQSection } from '../components/module-shell.js';
import { EventPacket, drawRoundRect } from '../components/canvas-primitives.js';

export const IQ = [
  { q: 'Name the three network types SCS supports, the SCOR operation each maps to, and one building block for each.',
    a: `<p><strong>Manufacturing maps to SCOR MAKE, Distribution to DELIVER and Procurement to SOURCE; their building blocks are the BOM and Routing, the Bill of Distribution and Transport Mode, and the Supplier.</strong></p>
<table>
<tr><th>Network type</th><th>SCOR</th><th>Does</th><th>Building blocks</th></tr>
<tr><td>Manufacturing</td><td>MAKE</td><td>Transforms components into a product</td><td>Bill of Material (BOM), Routing</td></tr>
<tr><td>Distribution</td><td>DELIVER</td><td>Moves an item between locations</td><td>Bill of Distribution (BOD), Transport Mode</td></tr>
<tr><td>Procurement</td><td>SOURCE</td><td>Buys an item from outside the network</td><td>Supplier</td></tr>
</table>
<p><strong>How they fit together:</strong></p>
<ul>
<li><strong>One model, all three:</strong> a real network chains them — buy raw material, make the product, distribute it to where customers order it.</li>
<li><strong>Same traversal:</strong> the solver walks all three the same way, backward from the demand; only the activity type and its data differ.</li>
<li><strong>Each carries its own constraints:</strong> manufacturing uses resource capacity and yield, distribution uses transit lead time and mode, procurement uses supplier lead time and lot rules.</li>
</ul>
<p><strong>Example (the tool's worked network):</strong> steel is bought from two suppliers (procurement), welded into frames and assembled with wheels into bikes at the plant (manufacturing), and moved to the DC (distribution).</p>
<p><strong>Key takeaway:</strong> MAKE, MOVE, BUY — each with a named artefact: BOM/Routing, BOD/Transport Mode, Supplier.</p>`,
    tip: 'MAKE/MOVE/BUY, each with a named artefact — BOM, BOD, Supplier — is the crisp way to answer.' },
  { q: 'What is a composite activity node, and why is it useful?',
    a: `<p><strong>A composite activity node is a single activity built from several component dimensions — typically BOM + Routing for manufacturing, or BOD + Transport Mode for distribution — so one node carries the properties of all its parts.</strong></p>
<ul>
<li><strong>Single vs composite:</strong> an activity can be modelled as one activity dimension, or as a composite of several component dimensions.</li>
<li><strong>Manufacturing composite:</strong> BOM + Routing — what is consumed and how and where it is made.</li>
<li><strong>Distribution composite:</strong> BOD + Transport Mode — what moves between which locations, and by which mode.</li>
<li><strong>Optional:</strong> you can represent activities as a single dimension throughout if you prefer.</li>
</ul>
<p><strong>Why is it useful?</strong></p>
<ul>
<li><strong>One edge, all the properties:</strong> yield, lead time, lot size and mode live on one activity the solver traverses, instead of being spread across separate objects.</li>
<li><strong>Reuses existing master data:</strong> the BOM, routing, BOD and transport modes are maintained where they already are, and the composite references them.</li>
<li><strong>Alternatives stay distinct:</strong> the same BOD shipped by truck or by air becomes two composite activities with different lead times, which the solver can choose between.</li>
</ul>
<p><strong>Example:</strong> moving bikes from plant to DC by truck (2 days) and by air (1 day) would be two composite nodes, BOD + Truck and BOD + Air, each with its own lead time and priority.</p>
<p><strong>What is the trade-off?</strong> Composites make the model richer but larger: every combination of components is another activity node for the solver to consider.</p>
<p><strong>Key takeaway:</strong> composite = one activity node assembled from BOM + Routing (or BOD + Transport Mode).</p>`,
    tip: 'Say "composite = one activity node assembled from BOM+Routing (or BOD+TransMode) component dimensions".' },
  { q: 'A material node has several production edges (alternate producers). How does the solver choose between them?',
    a: `<p><strong>It sorts the alternate producers by four attributes, in order, and only uses the next attribute when the earlier ones tie: Activity Priority, then whether proportion is enabled, then Activity key, then Activity node end date.</strong></p>
<table>
<tr><th>#</th><th>Attribute</th><th>Rule</th></tr>
<tr><td>1</td><td>Activity Priority</td><td>Lower number = higher priority. Can be static, time-varying, or set via DemandAttributeAssociationProperties</td></tr>
<tr><td>2</td><td>Proportion enabled</td><td>An edge with proportion enabled gets higher priority</td></tr>
<tr><td>3</td><td>Activity key</td><td>Lower member key first, following the configured Activity Node Components order</td></tr>
<tr><td>4</td><td>Activity node end date</td><td><strong>Later</strong> end date wins</td></tr>
</table>
<p><strong>Example:</strong> two lines can make the same bike. Line A has Activity Priority 1 and Line B has priority 2, so the solver tries Line A first and only uses Line B for what Line A cannot cover. If both had priority 1 and neither used proportions, the lower activity key would go first.</p>
<p><strong>Why does this matter?</strong></p>
<ul>
<li><strong>Debugging:</strong> when the "wrong" producer is used, check these four attributes in order before suspecting the solver.</li>
<li><strong>Time-varying priority:</strong> lets a preferred producer change over the horizon, for example while a new line ramps up.</li>
</ul>
<p><strong>Key takeaway:</strong> priority first, proportion second, key third, and — the surprise — the later end date last.</p>`,
    tip: 'Lead with Activity Priority; mention the end-date tie-break last — it surprises people.' },
];

// Combined network: Supplier →(procure)→ RM@Plant →(make)→ FG@Plant →(distribute)→ FG@DC → Customer
const NODES = [
  { id: 'sup',  x: 24,  y: 150, w: 110, h: 54, label: 'Supplier',    sub: 'procure',     color: '#F59E0B', cx: 79 },
  { id: 'rm',   x: 196, y: 150, w: 120, h: 54, label: 'RM @ Plant',  sub: 'material node',color: '#64748B', cx: 256 },
  { id: 'fgp',  x: 378, y: 150, w: 120, h: 54, label: 'FG @ Plant',  sub: 'material node',color: '#64748B', cx: 438 },
  { id: 'fgd',  x: 560, y: 150, w: 120, h: 54, label: 'FG @ DC',     sub: 'material node',color: '#64748B', cx: 620 },
  { id: 'cust', x: 718, y: 150, w: 94,  h: 54, label: 'Customer',    sub: 'demand',       color: '#10B981', cx: 765 },
];
// activity edges between consecutive material nodes
const EDGES = [
  { from: 0, to: 1, type: 'Procurement',   scor: 'SOURCE',  color: '#F59E0B', blocks: 'Supplier' },
  { from: 1, to: 2, type: 'Manufacturing', scor: 'MAKE',    color: '#A78BFA', blocks: 'BOM + Routing' },
  { from: 2, to: 3, type: 'Distribution',  scor: 'DELIVER', color: '#38BDF8', blocks: 'BOD + Transport Mode' },
  { from: 3, to: 4, type: 'Delivery',      scor: 'DELIVER', color: '#10B981', blocks: 'customer lane' },
];
const YC = 177;

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Network & Data Model',
    title: 'Manufacturing · Distribution · Procurement',
    subtitle: 'Every o9 model is assembled from three kinds of network — MAKE, DELIVER and SOURCE — each with its own building blocks. See how one product chains all three, and how the solver picks between alternate producers.',
    tabs: [
      { id: 'build', label: '🏗️ Build a Network' },
      { id: 'make',  label: '🏭 Manufacturing', content: makeTab() },
      { id: 'move',  label: '🚚 Distribution & Procurement', content: moveTab() },
      { id: 'iq',    label: '🎯 Interview Q&A' },
    ],
  });
  const cleanup = buildCanvas(container);
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return cleanup;
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-build');
  tab.innerHTML = `
    <div class="canvas-wrap">
      <div class="canvas-caption">A finished good reaches the customer across <b>three network types</b> chained end to end. Grey boxes are <b>material nodes</b> (item @ location); the coloured edges between them are <b>activity nodes</b> — procure, make, distribute. Click a segment to light it up and see its building blocks, or <b>Trace the Path</b>.</div>
      <canvas id="nt-canvas" width="820" height="300" style="width:100%;max-width:820px"></canvas>
      <div class="canvas-controls">
        <button class="ctrl-btn" data-seg="0">📦 Procurement</button>
        <button class="ctrl-btn" data-seg="1">🏭 Manufacturing</button>
        <button class="ctrl-btn" data-seg="2">🚚 Distribution</button>
        <button class="ctrl-btn" id="nt-trace">▶ Trace the Path</button>
      </div>
      <div id="nt-info" class="info-grid" style="margin-top:14px"></div>
    </div>
    <div class="canvas-explainer">
      <h3>What you're watching</h3>
      <p>The solver sees the whole chain as alternating <strong>material nodes</strong> and <strong>activity nodes</strong>. A material node is an <em>item at a location</em> (raw material at the plant, finished good at the DC). An activity node is the edge that <em>transforms or moves</em> material between two material nodes — and it is one of exactly three kinds: <strong>Procurement</strong> (buy from a supplier), <strong>Manufacturing</strong> (make via BOM + Routing), <strong>Distribution</strong> (move via BOD + Transport Mode).</p>
      <p>Specifying the distribution and manufacturing <em>composite</em> activity nodes is optional — you can model activity as a single dimension throughout — but the three network types are always what the edges mean. When the backward traversal from the next module hops upstream, each hop crosses one of these activity edges.</p>
    </div>`;

  const canvas = tab.querySelector('#nt-canvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');

  let active = -1;       // highlighted edge index
  let packets = [];
  let tracing = false;

  function showInfo(i) {
    const e = EDGES[i];
    const el = tab.querySelector('#nt-info');
    el.innerHTML = `
      <div class="info-card" style="border-left:3px solid ${e.color}">
        <div class="info-card-title">${e.type} <span class="pill" style="background:${e.color}22;color:${e.color}">SCOR · ${e.scor}</span></div>
        <div class="info-card-body">Edge from <b>${NODES[e.from].label}</b> → <b>${NODES[e.to].label}</b>. Building block${e.blocks.includes('+') ? 's' : ''}: <b>${e.blocks}</b>.</div>
      </div>`;
  }

  function trace() {
    if (tracing) return;
    tracing = true; active = -1;
    tab.querySelector('#nt-info').innerHTML = '';
    let i = 0;
    const step = () => {
      if (i >= EDGES.length) { tracing = false; return; }
      const e = EDGES[i];
      active = i;
      packets.push(new EventPacket({
        label: e.type === 'Delivery' ? 'deliver' : e.scor.toLowerCase(), color: e.color, speed: 1.8,
        path: [{ x: NODES[e.from].cx, y: YC }, { x: NODES[e.to].cx, y: YC }],
      }));
      if (i < 3) showInfo(i);
      i++;
      setTimeout(step, 1050);
    };
    step();
  }

  let raf = null, lastT = 0;
  function draw(ts) {
    const dt = Math.min((ts - lastT) / 1000, 0.05); lastT = ts;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0A0E1A'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    // edges
    EDGES.forEach((e, i) => {
      const a = NODES[e.from], b = NODES[e.to];
      const on = active === i;
      ctx.strokeStyle = on ? e.color : '#1E293B';
      ctx.lineWidth = on ? 3 : 1.5;
      ctx.setLineDash(on ? [] : [5, 4]);
      ctx.beginPath(); ctx.moveTo(a.x + a.w, YC); ctx.lineTo(b.x, YC); ctx.stroke();
      ctx.setLineDash([]);
      // edge label
      const mx = (a.x + a.w + b.x) / 2;
      ctx.textAlign = 'center'; ctx.font = (on ? 'bold ' : '') + '9px system-ui';
      ctx.fillStyle = on ? e.color : '#475569';
      ctx.fillText(e.type, mx, YC - 10);
      if (on) { ctx.font = '8px system-ui'; ctx.fillStyle = e.color + 'cc'; ctx.fillText(e.blocks, mx, YC + 18); }
    });

    // nodes
    NODES.forEach(n => {
      drawRoundRect(ctx, n.x, n.y, n.w, n.h, 9, '#111827', n.color + '99');
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px system-ui'; ctx.fillStyle = n.color === '#64748B' ? '#CBD5E1' : n.color;
      ctx.fillText(n.label, n.cx, n.y + 23);
      ctx.font = '9px system-ui'; ctx.fillStyle = '#64748B'; ctx.fillText(n.sub, n.cx, n.y + 40);
    });

    // legend
    ctx.textAlign = 'left'; ctx.font = '9px system-ui'; ctx.fillStyle = '#475569';
    ctx.fillText('◼ material node = item @ location     ▭ activity node = procure / make / distribute (the edges)', 24, 275);

    packets.forEach(p => p.update(dt));
    packets.forEach(p => p.draw(ctx));
    packets = packets.filter(p => !p.done);

    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(ts => { lastT = ts; draw(ts); });

  tab.querySelectorAll('[data-seg]').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.seg; active = i; showInfo(i);
    packets.push(new EventPacket({ label: EDGES[i].scor.toLowerCase(), color: EDGES[i].color, speed: 1.8, path: [{ x: NODES[EDGES[i].from].cx, y: YC }, { x: NODES[EDGES[i].to].cx, y: YC }] }));
  }));
  tab.querySelector('#nt-trace').addEventListener('click', trace);

  return () => { if (raf) cancelAnimationFrame(raf); };
}

function makeTab() {
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">Manufacturing — the MAKE operation</div><div class="section-desc">Parts and components are transformed into intermediates or finished goods. Built from two artefacts.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #A78BFA"><div class="info-card-title">Bill of Material (BOM)</div><div class="info-card-body">Specifies the <strong>produced part</strong> and its <strong>components</strong> — e.g. 4 legs + 1 top → a table. Supports alternate BOMs, alternate components, date-effective components, inter-site BOM.</div></div>
        <div class="info-card" style="border-left:3px solid #A78BFA"><div class="info-card-title">Routing</div><div class="info-card-body">The <strong>process lane</strong> and resources used to make the part. A part can be made on different routes with different characteristics and attached resources.</div></div>
        <div class="info-card" style="border-left:3px solid #64748B"><div class="info-card-title">Activity Node Components</div><div class="info-card-body">By default an activity node represents a manufacturing activity. Modelling it as a <strong>composite of BOM + Routing</strong> is optional — you may instead use a single activity dimension throughout the chain.</div></div>
        <div class="info-card" style="border-left:3px solid #64748B"><div class="info-card-title">BOH & Expected Receipts</div><div class="info-card-body">Mandatory for BOM/Routing: Beginning-On-Hand and Expected-Receipts activity are configured on the <strong>Inventory tab</strong> of the SCS config.</div></div>
      </div>
      <div class="canvas-explainer"><h3>Alternates = flexibility</h3><p>The richness of Manufacturing modelling — alternate BOMs, alternate components, time-varying yields — is what lets the solver find a feasible make path when the primary one is capacity- or material-constrained. Choosing between those alternate producers is exactly the producer-sort covered in the Sourcing module.</p></div>
    </div>`;
}

function moveTab() {
  return `
    <div class="scroll-content">
      <div class="section-header"><div class="section-title">Distribution — the DELIVER operation</div><div class="section-desc">Moving an item from one location to another: the connection between a source and a destination.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">Bill of Distribution (BOD)</div><div class="info-card-body">Represents the <strong>movement</strong> of an item from source to destination, and can carry properties like lot size and effectivity. A component of the distribution activity node.</div></div>
        <div class="info-card" style="border-left:3px solid #38BDF8"><div class="info-card-title">Transport Mode</div><div class="info-card-body">Truck, rail, ship, air — differing lead times and cost; some used only on exception. The producing graph represents the <strong>primary / secondary / tertiary</strong> modes for receiving at a material node.</div></div>
      </div>
      <div class="section-header" style="margin-top:20px"><div class="section-title">Procurement — the SOURCE operation</div><div class="section-desc">Buying the item (or its components) into the network.</div></div>
      <div class="info-grid">
        <div class="info-card" style="border-left:3px solid #F59E0B"><div class="info-card-title">Supplier</div><div class="info-card-body">The most-upstream node — where backward traversal <strong>terminates</strong>. Modelled with supplier activity node components, subject to supplier lead time and capacity.</div></div>
        <div class="info-card" style="border-left:3px solid #64748B"><div class="info-card-title">Optional composites</div><div class="info-card-body">Both Distribution (BOD + Transport Mode) and Procurement activity nodes are <strong>optional composites</strong> — specify them only when you need that structure; otherwise a single activity dimension suffices.</div></div>
      </div>
    </div>`;
}
