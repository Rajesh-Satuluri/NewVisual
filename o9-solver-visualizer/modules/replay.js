// replay.js — Solver Replay: step through a real ScsSolver run, one decision at
// a time. Every frame is drawn from the engine's own trace (sim/scs-engine.js)
// via the shared plan visuals (components/plan-viz.js); nothing is scripted.
import { solveNetwork } from '../sim/scs-engine.js';
import NETWORKS from '../sim/networks.js';
import {
  deriveState, layoutNetwork, drawNetworkFlows, drawInventory, drawCapacity, drawPegging, drawGantt,
  describeEvent, demandColor, VIZ,
} from '../components/plan-viz.js';

const FAIL = new Set(['leadtime-fail', 'capacity-limit', 'no-source', 'component-short']);
const VIEWS = [
  { id: 'gantt', label: '📅 Planned orders' },
  { id: 'inventory', label: '📦 Inventory' },
  { id: 'capacity', label: '⚙️ Capacity' },
  { id: 'pegging', label: '🔗 Pegging' },
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mount(container) {
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND</div>
      <h1 class="module-title">Solver Replay</h1>
      <p class="module-subtitle">Watch the solver plan a whole network, one decision at a time: demand sort, order-by-order planning, JIT → Build-Ahead → Build-Late, netting, sourcing splits, lot sizing, capacity, BOM explosion, pegging and RCA. Every frame comes from a real run of the in-browser engine.</p>
    </div>
    <div class="scroll-content">
      <style>
        .rp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 10px}
        .rp-bar select,.rp-bar input[type=range]{background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:4px 8px}
        .rp-scrub{flex:1;min-width:180px}
        .rp-now{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:10px 12px;margin:6px 0 10px;font-size:14px;color:var(--text);min-height:22px}
        .rp-now small{color:var(--text3);display:block;margin-bottom:3px;font-size:11px;letter-spacing:.04em;text-transform:uppercase}
        .rp-queue{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
        .rp-chip{border:1px solid var(--border);background:var(--bg2);color:var(--text);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer}
        .rp-chip.on{outline:2px solid var(--accent)}
        .rp-chip .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle}
        .rp-chip.active{border-color:#FF6900}
        .rp-st{margin-left:6px;font-size:11px;color:var(--text3)}
        .rp-st.ok{color:var(--green)} .rp-st.late{color:var(--amber)} .rp-st.short{color:var(--red)}
        .rp-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}
        .rp-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 10px}
        .rp-kpi b{display:block;font-size:20px;color:var(--text)} .rp-kpi span{font-size:11px;color:var(--text3)}
        .rp-cols{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;align-items:start}
        @media (max-width:980px){.rp-cols{grid-template-columns:1fr}}
        .rp-log{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px;font-size:12px;max-height:340px;overflow:auto}
        .rp-log div{padding:3px 4px;border-radius:6px;color:var(--text2);cursor:pointer}
        .rp-log div.cur{background:var(--accent-lo);color:var(--text)}
        .rp-log div.fail{color:var(--red)}
        .rp-rca{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--red);border-radius:10px;padding:10px 12px;margin-top:10px;font-size:13px;color:var(--text2)}
        .rp-rca h4{margin:0 0 6px;color:var(--text);font-size:14px}
        .rp-rca li{cursor:pointer;margin:3px 0}
        .rp-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 6px}
      </style>

      <div class="rp-bar">
        <label class="ctrl-label">Network
          <select id="rp-net">${Object.values(NETWORKS).map((n) => `<option value="${n.id}">${esc(n.title)}</option>`).join('')}</select>
        </label>
        <button class="ctrl-btn" id="rp-reset" title="Back to the start">⏮</button>
        <button class="ctrl-btn" id="rp-back" title="Step back">◀</button>
        <button class="ctrl-btn" id="rp-play">▶ Play</button>
        <button class="ctrl-btn" id="rp-step" title="Step forward">▶|</button>
        <button class="ctrl-btn" id="rp-next" title="Jump to the next demand">⏭ Next demand</button>
        <button class="ctrl-btn" id="rp-end" title="Jump to the finished plan">⏭⏭ End</button>
        <label class="ctrl-label">Speed <input type="range" id="rp-speed" min="1" max="30" value="8"></label>
      </div>
      <div class="rp-bar"><input type="range" class="rp-scrub" id="rp-scrub" aria-label="Replay position" min="-1" value="-1"><span id="rp-pos" class="ctrl-label"></span></div>

      <div class="rp-now" id="rp-now"></div>

      <div class="section-desc">Demand queue, in the order the solver plans it. Click one to focus every chart on it and see its root cause.</div>
      <div class="rp-queue" id="rp-queue"></div>
      <div class="rp-kpis" id="rp-kpis"></div>

      <div class="rp-cols">
        <div>
          <div class="canvas-wrap" style="margin:0">
            <canvas id="rp-net-canvas" width="800" height="330" style="width:100%;max-width:800px"></canvas>
          </div>
          <div class="rp-tabs" id="rp-tabs">${VIEWS.map((v) => `<button class="ctrl-btn" data-view="${v.id}">${v.label}</button>`).join('')}
            <select id="rp-item" aria-label="Item" style="display:none"></select>
            <select id="rp-depth" aria-label="Pegging depth" style="display:none"><option value="0">Demand level</option><option value="1">Component level 1</option><option value="2">Component level 2</option></select>
          </div>
          <div class="canvas-wrap" style="margin:0">
            <canvas id="rp-view" width="800" height="320" style="width:100%;max-width:800px"></canvas>
          </div>
        </div>
        <div>
          <div class="section-desc" style="margin-bottom:6px">Decision log (click to jump)</div>
          <div class="rp-log" id="rp-log"></div>
          <div id="rp-rca"></div>
        </div>
      </div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>How to read it</h3>
        <p><strong>Top:</strong> the network. Arrows are lanes (move, make, buy) with lead time and split; the orange lane or node is what the solver is working on right now. Numbers show planned quantity and projected on-hand at the end of the horizon. <strong>Below:</strong> switch between the planned orders (Gantt, coloured by the demand they serve), projected inventory per item, capacity load per resource and day, and pegging ribbons (which supply met which demand).</p>
        <p>Things to watch for in the worked example: <strong>D1</strong> takes the scarce frames and line time first because it has the best priority (order-by-order). <strong>D2</strong> can only get 10 on its due path because LINE-1 is full on d6, so the rest is <strong>built ahead</strong> and carried. <strong>D4</strong> is due too soon for the 2-day transfer plus assembly, so every source fails with <strong>LeadTimePlanBeforeCurrent</strong>. <strong>D3</strong> ends 10 late (<strong>CapacityShort</strong>), and <strong>D5</strong> is short because the last 10 wheels are below assembly's minimum lot of 20 (<strong>MaterialShort</strong>).</p>
        <p style="color:var(--text3);font-size:12px">This is a teaching engine: it follows the documented heuristic but simplifies some things (one capacity number per day, a fixed default Objective Rank List, safety stock as one end-of-horizon demand). All network data is illustrative.</p>
      </div>
    </div>
  </div>`;

  const $ = (sel) => container.querySelector(sel);
  const netCanvas = $('#rp-net-canvas'), viewCanvas = $('#rp-view');
  const nctx = netCanvas.getContext('2d'), vctx = viewCanvas.getContext('2d');
  let net, plan, layout, step = -1, playing = false, raf = null, lastTick = 0, focus = null, view = 'gantt';

  function load(id) {
    net = NETWORKS[id];
    plan = solveNetwork(net);
    layout = layoutNetwork(net);
    step = -1; focus = null; stop();
    $('#rp-scrub').max = String(plan.trace.length - 1);
    $('#rp-item').innerHTML = net.nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.id)}</option>`).join('');
    $('#rp-item').value = net.demands[0]?.item || net.nodes[0].id;
    render();
  }

  const demandInfo = (id) => plan.delivery.find((d) => d.demand === id);
  function statusOf(s, id) {
    if (s.currentDemand === id) return { cls: '', label: 'planning…' };
    const e = s.delivery[id];
    if (!e) return { cls: '', label: 'queued' };
    if (e.short) return { cls: 'short', label: `${e.short} short` };
    if (e.late) return { cls: 'late', label: `${e.late} late` };
    return { cls: 'ok', label: 'on time' };
  }

  function rcaPanel(s) {
    const box = $('#rp-rca');
    if (!focus) { box.innerHTML = ''; return new Set(); }
    const d = demandInfo(focus);
    const fails = plan.trace.filter((e) => e.demand === focus && FAIL.has(e.type));
    const row = plan.rca.find((r) => r.demand === focus);
    const reached = s.delivery[focus];
    if (!row) {
      box.innerHTML = `<div class="rp-rca" style="border-left-color:var(--green)"><h4>${esc(focus)} · ${d.qty} × ${esc(d.item)}</h4>${reached ? 'Fully planned on time: no root cause to report.' : 'Not planned yet — step forward or press End.'}</div>`;
      return new Set();
    }
    const hl = new Set(row.causes.map((c) => c.at));
    // Lead with the events that match the root cause, then the rest; drop repeats.
    const MATCH = { CapacityShort: 'capacity-limit', LeadTimePlanBeforeCurrent: 'leadtime-fail', MaterialShort: 'no-source' };
    const seen = new Set();
    const why = [...fails.filter((e) => e.type === MATCH[row.problemType]), ...fails.filter((e) => e.type !== MATCH[row.problemType])]
      .map((e) => ({ e, text: describeEvent(e).replace(/^(↳ )+/, '') }))
      .filter(({ text }) => (seen.has(text) ? false : (seen.add(text), true)));
    box.innerHTML = `<div class="rp-rca">
      <h4>🚑 Root cause · ${esc(focus)}</h4>
      ${reached ? '' : '<div style="color:var(--amber);margin-bottom:6px">Preview: the solver has not reached this demand yet.</div>'}
      <div><strong style="color:var(--red)">${esc(row.problemType)}</strong> at <strong>${esc(row.at)}</strong> (d${row.day})</div>
      <div>${row.qtyShort ? `${row.qtyShort} short` : ''}${row.qtyShort && row.qtyLate ? ' · ' : ''}${row.qtyLate ? `${row.qtyLate} late` : ''}${row.suggestedDate ? ` · available d${row.suggestedDate}` : ''}</div>
      ${row.causes.length > 1 ? `<div style="margin-top:6px">Other constraints hit: ${row.causes.slice(1).map((c) => `${esc(c.type)} @ ${esc(c.at)}`).join(', ')}</div>` : ''}
      <div style="margin-top:8px;color:var(--text)">Why — the attempts that failed (click to jump):</div>
      <ol style="margin:4px 0 0 18px;padding:0">${why.slice(0, 8).map(({ e, text }) => `<li data-step="${e.step}">${esc(text)}</li>`).join('')}</ol>
      ${why.length > 8 ? `<div style="color:var(--text3)">… and ${why.length - 8} more</div>` : ''}
      <div style="margin-top:6px;color:var(--text3);font-size:12px">The causes are outlined in red on the network.</div>
    </div>`;
    box.querySelectorAll('li[data-step]').forEach((li) => li.addEventListener('click', () => { stop(); step = +li.dataset.step; render(); }));
    return hl;
  }

  function render() {
    const s = deriveState(net, plan, step);
    $('#rp-scrub').value = String(step);
    $('#rp-pos').textContent = `step ${Math.max(0, step + 1)} / ${plan.trace.length}`;
    $('#rp-now').innerHTML = `<small>${s.currentDemand ? `Planning ${esc(s.currentDemand)} · ${esc(s.phase === 'BUILD_AHEAD' ? 'Build-Ahead' : s.phase === 'BUILD_LATE' ? 'Build-Late' : 'JIT')} phase` : step >= plan.trace.length - 1 ? 'Plan complete' : 'Ready'}</small>${esc(describeEvent(s.current))}`;

    // Queue + KPIs
    $('#rp-queue').innerHTML = plan.meta.demandOrder.map((id) => {
      const d = demandInfo(id), st = statusOf(s, id);
      const src = net.demands.find((x) => x.id === id);
      return `<button class="rp-chip ${focus === id ? 'on' : ''} ${s.currentDemand === id ? 'active' : ''}" data-d="${esc(id)}" title="${esc(src?.label || 'Safety-stock demand')}"><span class="dot" style="background:${demandColor(id, plan.meta.demandOrder)}"></span>${esc(id)} · ${d.qty} due d${d.dueDay}<span class="rp-st ${st.cls}">${st.label}</span></button>`;
    }).join('');
    $('#rp-queue').querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { focus = focus === b.dataset.d ? null : b.dataset.d; render(); }));
    const done = Object.values(s.delivery).filter((e) => demandInfo(e.demand).kind === 'customer');
    const sum = (k) => done.reduce((a, e) => a + e[k], 0);
    const qty = done.reduce((a, e) => a + demandInfo(e.demand).qty, 0);
    const pct = (x) => (qty ? `${Math.round((100 * x) / qty)}%` : '—');
    $('#rp-kpis').innerHTML = [
      ['On time', pct(sum('onTime')), `${sum('onTime')} of ${qty} units planned so far`],
      ['Filled (incl. late)', pct(sum('onTime') + sum('late')), 'on time + late'],
      ['Late units', sum('late'), 'within the Build-Late Limit'],
      ['Short units', sum('short'), 'not planned at all'],
    ].map(([k, v, sub]) => `<div class="rp-kpi"><span>${k}</span><b>${v}</b><span>${sub}</span></div>`).join('');

    // Log: last 14 events up to the current step
    const from = Math.max(0, step - 13);
    $('#rp-log').innerHTML = step < 0 ? '<div>Press ▶ Play or ▶| Step.</div>' : plan.trace.slice(from, step + 1).map((e) => `<div class="${e.step === step ? 'cur' : ''} ${FAIL.has(e.type) ? 'fail' : ''}" data-step="${e.step}">${e.step + 1}. ${esc(describeEvent(e))}</div>`).join('');
    $('#rp-log').querySelectorAll('[data-step]').forEach((el) => el.addEventListener('click', () => { stop(); step = +el.dataset.step; render(); }));
    $('#rp-log').scrollTop = $('#rp-log').scrollHeight;

    const hl = rcaPanel(s);

    // Network
    nctx.fillStyle = VIZ.bg; nctx.fillRect(0, 0, netCanvas.width, netCanvas.height);
    drawNetworkFlows(nctx, { x: 10, y: 6, w: 780, h: 318 }, net, s, { layout, highlight: hl.size ? hl : null });

    // Lower view
    container.querySelectorAll('#rp-tabs [data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    $('#rp-item').style.display = view === 'inventory' ? '' : 'none';
    $('#rp-depth').style.display = view === 'pegging' ? '' : 'none';
    vctx.fillStyle = VIZ.bg; vctx.fillRect(0, 0, viewCanvas.width, viewCanvas.height);
    const box = { x: 10, y: 8, w: 780, h: 304 };
    if (view === 'gantt') drawGantt(vctx, box, s.cal, s.flows, s.order, { focus, lanes: net.lanes.map((l) => l.id).filter((id) => plan.flow.some((f) => f.source === id)) });
    else if (view === 'inventory') { const it = $('#rp-item').value; drawInventory(vctx, box, s.inv[it] || [], { title: `${it} — projected on hand at end of each day (▲ arrivals, ▼ consumed)` }); }
    else if (view === 'capacity') drawCapacity(vctx, { ...box, h: 120 }, s.cal, net.resources || [], s.capUsed, { highlight: s.current });
    else drawPegging(vctx, box, s.pegs, s.order, { depth: +$('#rp-depth').value, focus });
    if (view === 'capacity' && !(net.resources || []).length) { vctx.fillStyle = VIZ.muted; vctx.font = '13px system-ui'; vctx.textAlign = 'center'; vctx.fillText('This network has no capacity-constrained resources.', 400, 160); }
    $('#rp-play').textContent = playing ? '⏸ Pause' : '▶ Play';
  }

  function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = null; }
  function tick(t) {
    if (!playing) return;
    const rate = 1000 / +$('#rp-speed').value;
    if (t - lastTick >= rate) {
      lastTick = t;
      if (step < plan.trace.length - 1) { step++; render(); } else { stop(); render(); return; }
    }
    raf = requestAnimationFrame(tick);
  }

  $('#rp-net').addEventListener('change', (e) => load(e.target.value));
  $('#rp-play').addEventListener('click', () => {
    if (playing) { stop(); render(); return; }
    if (step >= plan.trace.length - 1) step = -1;
    playing = true; lastTick = 0; render(); raf = requestAnimationFrame(tick);
  });
  $('#rp-step').addEventListener('click', () => { stop(); step = Math.min(plan.trace.length - 1, step + 1); render(); });
  $('#rp-back').addEventListener('click', () => { stop(); step = Math.max(-1, step - 1); render(); });
  $('#rp-reset').addEventListener('click', () => { stop(); step = -1; render(); });
  $('#rp-end').addEventListener('click', () => { stop(); step = plan.trace.length - 1; render(); });
  $('#rp-next').addEventListener('click', () => {
    stop();
    const nx = plan.trace.findIndex((e, i) => i > step && e.type === 'demand-start');
    step = nx === -1 ? plan.trace.length - 1 : nx;
    render();
  });
  $('#rp-scrub').addEventListener('input', (e) => { stop(); step = +e.target.value; render(); });
  container.querySelectorAll('#rp-tabs [data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
  $('#rp-item').addEventListener('change', render);
  $('#rp-depth').addEventListener('change', render);

  load('worked');
  return () => stop();
}
