// what-if.js — What-If Lab: change one input, re-run the real solver, and see
// exactly what moved. Base and what-if plans both come from ScsSolver.solve()
// (sim/scs-engine.js); charts reuse components/plan-viz.js.
import { solveNetwork } from '../sim/scs-engine.js';
import NETWORKS from '../sim/networks.js';
import { deriveState, drawGantt, drawCapacity, VIZ } from '../components/plan-viz.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));

// Guided experiments for the worked example. Each changes one thing.
export const EXPERIMENTS = {
  worked: [
    { label: 'LINE-1 +20 capacity/day', why: 'Clears the CapacityShort behind D3: it is now fully on time. D5 is still short, because a different constraint (wheels) binds it.', apply: (n) => { n.resources.find((r) => r.id === 'LINE-1').capacity = 80; } },
    { label: 'Raise D5 to priority 1', why: 'Order-by-order: D5 is now planned before D1 and takes the wheels and line time first. Watch who pays.', apply: (n) => { n.demands.find((d) => d.id === 'D5').priority = 1; } },
    { label: 'Wheel receipt +40', why: 'D5 is now fully on time: the binding material was wheels, not frames. D3 is still late — capacity, not material, binds it.', apply: (n) => { n.nodes.find((x) => x.id === 'WHEEL').receipts[0].qty = 80; } },
    { label: 'Build-Late Limit 0', why: 'No lateness allowed: D3’s 10 late units become short. The line time they no longer use late goes to D5, which gains 20.', apply: (n) => { n.config.bll = 0; } },
    { label: 'Build-Ahead Limit 0', why: 'D2 can no longer pre-build around the full line on d6, so 30 of it goes late — and D3, planned after it, slips further.', apply: (n) => { n.config.bal = 0; } },
    { label: 'MOVE-B lead time 1', why: 'D4 is still short: its root cause just moves upstream from ASSY-B to WELD-F. The whole path is too long for a d3 due date — fixing one lead time only exposes the next.', apply: (n) => { n.lanes.find((l) => l.id === 'MOVE-B').leadTime = 1; } },
  ],
};

export function mount(container) {
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PLAYGROUND</div>
      <h1 class="module-title">What-If Lab</h1>
      <p class="module-subtitle">Change one input — a capacity, a lead time, a priority, a limit — and the solver re-plans the whole network. Compare the base and what-if plans side by side: delivery, root causes, planned orders and capacity load.</p>
    </div>
    <div class="scroll-content">
      <style>
        .wi-grid{display:grid;grid-template-columns:300px minmax(0,1fr);gap:14px;align-items:start}
        @media (max-width:980px){.wi-grid{grid-template-columns:1fr}}
        .wi-panel{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:10px 12px}
        .wi-panel h4{margin:10px 0 6px;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--text3)}
        .wi-panel h4:first-child{margin-top:0}
        .wi-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--text2);margin:3px 0}
        .wi-row input{width:68px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:3px 6px}
        .wi-row input.changed{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
        .wi-exp{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px}
        .wi-why{background:var(--accent-lo);border-radius:10px;padding:8px 12px;font-size:13px;color:var(--text);margin-bottom:10px;min-height:18px}
        .wi-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:10px}
        .wi-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--text3)}
        .wi-kpi b{display:block;font-size:18px;color:var(--text)}
        .wi-up{color:var(--green)} .wi-down{color:var(--red)} .wi-same{color:var(--text3)}
        .wi-table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px}
        .wi-table th,.wi-table td{border-bottom:1px solid var(--border);padding:5px 6px;text-align:left;color:var(--text2)}
        .wi-table th{color:var(--text3);font-weight:600;font-size:12px}
        .wi-table tr.moved td{background:var(--accent-lo)}
        .wi-cv{display:grid;grid-template-columns:1fr;gap:8px}
      </style>

      <div class="rp-bar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
        <label class="ctrl-label">Network <select id="wi-net">${Object.values(NETWORKS).map((n) => `<option value="${n.id}">${esc(n.title)}</option>`).join('')}</select></label>
        <button class="ctrl-btn" id="wi-reset">↺ Reset to base</button>
      </div>
      <div class="section-desc" id="wi-exp-title">Try a guided experiment (each changes one input):</div>
      <div class="wi-exp" id="wi-exp"></div>
      <div class="wi-why" id="wi-why">Pick an experiment, or edit any input on the left. The plan re-solves instantly.</div>

      <div class="wi-grid">
        <div class="wi-panel" id="wi-inputs"></div>
        <div>
          <div class="wi-kpis" id="wi-kpis"></div>
          <table class="wi-table" id="wi-table"></table>
          <div id="wi-rca"></div>
          <div class="wi-cv">
            <div class="canvas-wrap" style="margin:0"><canvas id="wi-g1" width="800" height="290" style="width:100%"></canvas></div>
            <div class="canvas-wrap" style="margin:0"><canvas id="wi-g2" width="800" height="290" style="width:100%"></canvas></div>
            <div class="canvas-wrap" style="margin:0"><canvas id="wi-c" width="800" height="200" style="width:100%"></canvas></div>
          </div>
        </div>
      </div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>What to take away</h3>
        <p>Because the solver plans <strong>order by order</strong>, a change rarely stays local. Extra capacity on a bottleneck can fix one demand and leave another untouched because a <em>different</em> constraint binds it. Raising one demand’s priority helps it only by taking scarce supply from whoever used to be ahead of it. Tightening a limit (Build-Ahead or Build-Late) turns early or late supply into shortages. The root-cause column tells you which constraint to attack next — that is exactly how planners use RCA in a real tenant.</p>
      </div>
    </div>
  </div>`;

  const $ = (sel) => container.querySelector(sel);
  let netId = 'worked', base, baseNet, cur;

  function inputsHtml(n) {
    const row = (path, label, val) => `<div class="wi-row"><span>${esc(label)}</span><input type="number" min="0" step="1" aria-label="${esc(label)}" data-path="${esc(path)}" value="${val}"></div>`;
    let h = '<h4>Limits</h4>' + row('config.bal', 'Build-Ahead Limit (days)', n.config.bal ?? 0) + row('config.bll', 'Build-Late Limit (days)', n.config.bll ?? 0);
    if ((n.resources || []).length) h += '<h4>Capacity per day</h4>' + n.resources.map((r, i) => row(`resources.${i}.capacity`, r.id, r.capacity)).join('');
    h += '<h4>Lead times (working days)</h4>' + n.lanes.map((l, i) => row(`lanes.${i}.leadTime`, l.id, l.leadTime || 0)).join('');
    h += '<h4>On hand at start</h4>' + n.nodes.map((x, i) => row(`nodes.${i}.boh`, x.id, x.boh || 0)).join('');
    h += '<h4>Demands · qty / priority</h4>' + n.demands.map((d, i) => row(`demands.${i}.qty`, `${d.id} qty`, d.qty) + row(`demands.${i}.priority`, `${d.id} priority`, d.priority ?? 1)).join('');
    return h;
  }
  const getPath = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
  const setPath = (o, path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

  function load(id) {
    netId = id;
    baseNet = clone(NETWORKS[id]);
    base = solveNetwork(baseNet);
    cur = clone(baseNet);
    $('#wi-inputs').innerHTML = inputsHtml(cur);
    $('#wi-inputs').querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
      const v = Math.max(0, Math.round(+inp.value || 0));
      setPath(cur, inp.dataset.path, v);
      $('#wi-why').textContent = 'Custom change — compare the plans below.';
      run();
    }));
    const exps = EXPERIMENTS[id] || [];
    $('#wi-exp-title').style.display = exps.length ? '' : 'none';
    $('#wi-exp').innerHTML = exps.map((e, i) => `<button class="ctrl-btn" data-e="${i}">${esc(e.label)}</button>`).join('');
    $('#wi-exp').querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', () => {
      const e = exps[+b.dataset.e];
      cur = clone(baseNet); e.apply(cur);
      $('#wi-inputs').querySelectorAll('input').forEach((inp) => { inp.value = getPath(cur, inp.dataset.path) ?? 0; });
      $('#wi-why').innerHTML = `<strong>${esc(e.label)}.</strong> ${esc(e.why)}`;
      run();
    }));
    $('#wi-why').textContent = exps.length ? 'Pick an experiment, or edit any input on the left. The plan re-solves instantly.' : 'Edit any input on the left. The plan re-solves instantly.';
    run();
  }

  function delta(a, b, goodUp = true, unit = '') {
    const d = +(b - a).toFixed(1);
    if (!d) return '<span class="wi-same">no change</span>';
    const good = goodUp ? d > 0 : d < 0;
    return `<span class="${good ? 'wi-up' : 'wi-down'}">${d > 0 ? '+' : ''}${d}${unit}</span>`;
  }

  function run() {
    $('#wi-inputs').querySelectorAll('input').forEach((inp) => inp.classList.toggle('changed', getPath(cur, inp.dataset.path) !== getPath(baseNet, inp.dataset.path) && !(getPath(baseNet, inp.dataset.path) == null && +inp.value === 0)));
    const wi = solveNetwork(cur);
    const a = base.meta.kpi, b = wi.meta.kpi;
    $('#wi-kpis').innerHTML = [
      ['On time', `${a.onTimePct}% → ${b.onTimePct}%`, delta(a.onTimePct, b.onTimePct, true, ' pts')],
      ['Filled', `${a.fillPct}% → ${b.fillPct}%`, delta(a.fillPct, b.fillPct, true, ' pts')],
      ['Late units', `${a.late} → ${b.late}`, delta(a.late, b.late, false)],
      ['Short units', `${a.short} → ${b.short}`, delta(a.short, b.short, false)],
    ].map(([k, v, d]) => `<div class="wi-kpi">${k}<b>${v}</b>${d}</div>`).join('');

    const cell = (d) => d ? `${d.onTime} / ${d.late} / ${d.short}` : '—';
    const ids = [...new Set([...base.meta.demandOrder, ...wi.meta.demandOrder])];
    $('#wi-table').innerHTML = `<tr><th>Demand</th><th>Base: on time / late / short</th><th>What-if</th><th>Root cause (what-if)</th></tr>` +
      ids.map((id) => {
        const x = base.delivery.find((d) => d.demand === id), y = wi.delivery.find((d) => d.demand === id);
        const moved = !x || !y || x.onTime !== y.onTime || x.late !== y.late || x.short !== y.short;
        const r = wi.rca.find((q) => q.demand === id);
        return `<tr class="${moved ? 'moved' : ''}"><td><strong>${esc(id)}</strong>${y ? ` · ${y.qty}` : ''}</td><td>${cell(x)}</td><td>${cell(y)}</td><td>${r ? `<span style="color:var(--red)">${esc(r.problemType)}</span> @ ${esc(r.at)}` : '<span class="wi-up">none</span>'}</td></tr>`;
      }).join('');
    const orderChanged = base.meta.demandOrder.join() !== wi.meta.demandOrder.join();
    $('#wi-rca').innerHTML = orderChanged ? `<div class="wi-why">Planning order changed: <strong>${esc(base.meta.demandOrder.join(' → '))}</strong> became <strong>${esc(wi.meta.demandOrder.join(' → '))}</strong>.</div>` : '';

    const draw = (canvas, net, plan, title) => {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = VIZ.bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
      const s = deriveState(net, plan);
      drawGantt(ctx, { x: 10, y: 22, w: 780, h: canvas.height - 26 }, s.cal, s.flows, s.order, { lanes: net.lanes.map((l) => l.id).filter((id) => plan.flow.some((f) => f.source === id)) });
      ctx.fillStyle = VIZ.active; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(title, 790, 14);
      return s;
    };
    draw($('#wi-g1'), baseNet, base, 'BASE');
    const s2 = draw($('#wi-g2'), cur, wi, 'WHAT-IF');
    const c = $('#wi-c'), cctx = c.getContext('2d');
    cctx.fillStyle = VIZ.bg; cctx.fillRect(0, 0, c.width, c.height);
    if ((cur.resources || []).length) {
      const s1 = deriveState(baseNet, base);
      drawCapacity(cctx, { x: 10, y: 8, w: 780, h: 88 }, s1.cal, baseNet.resources, s1.capUsed);
      cctx.fillStyle = VIZ.active; cctx.font = '700 11px system-ui'; cctx.textAlign = 'right'; cctx.fillText('BASE', 790, 18);
      drawCapacity(cctx, { x: 10, y: 104, w: 780, h: 88 }, s2.cal, cur.resources, s2.capUsed);
      cctx.fillStyle = VIZ.active; cctx.textAlign = 'right'; cctx.fillText('WHAT-IF', 790, 114);
    } else {
      cctx.fillStyle = VIZ.muted; cctx.font = '13px system-ui'; cctx.textAlign = 'center'; cctx.fillText('This network has no capacity-constrained resources.', 400, 100);
    }
  }

  $('#wi-net').addEventListener('change', (e) => load(e.target.value));
  $('#wi-reset').addEventListener('click', () => load(netId));
  load('worked');
  return null;
}
