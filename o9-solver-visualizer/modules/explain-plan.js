// explain-plan.js — Explain This Plan: read a solved plan and name the root
// cause of every late or short demand. Scenarios are seeded variations of the
// worked example (sim/scenarios.js); the engine's own RCA is the answer key.
import { scenario, whereOptions } from '../sim/scenarios.js';
import { deriveState, layoutNetwork, drawNetworkFlows, drawCapacity, drawGantt, describeEvent, VIZ } from '../components/plan-viz.js';
import { record, all, counts } from '../data/progress-store.js';

const TYPES = [
  { id: 'MaterialShort', label: 'MaterialShort', hint: 'a material ran out and could not be made or bought in time' },
  { id: 'CapacityShort', label: 'CapacityShort', hint: 'a resource was already full in the bucket it was needed' },
  { id: 'LeadTimePlanBeforeCurrent', label: 'LeadTimePlanBeforeCurrent', hint: 'the lead time would have to start before the plan’s first day' },
];
const MATCH = { CapacityShort: 'capacity-limit', LeadTimePlanBeforeCurrent: 'leadtime-fail', MaterialShort: 'no-source' };
const FAIL = new Set(['leadtime-fail', 'capacity-limit', 'no-source', 'component-short']);
const COUNT = 40;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mount(container) {
  container.innerHTML = `
  <div class="module-page">
    <div class="module-hero">
      <div class="module-tag">PRACTICE</div>
      <h1 class="module-title">Explain This Plan</h1>
      <p class="module-subtitle">The solver has planned a variation of the worked example. Some demands came out late or short. Read the plan the way a planner does — network, capacity, orders — and name the root cause and the binding constraint. The engine’s own RCA is the answer key.</p>
    </div>
    <div class="scroll-content">
      <style>
        .xp-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px}
        .xp-score{font-size:13px;color:var(--text2)}
        .xp-changes{background:var(--bg2);border:1px solid var(--border);border-left:3px solid var(--amber);border-radius:10px;padding:10px 14px;margin-bottom:10px;font-size:13px;color:var(--text2)}
        .xp-changes ul{margin:4px 0 0 18px;padding:0}
        .xp-table{width:100%;border-collapse:collapse;font-size:13px;margin:8px 0 12px}
        .xp-table th,.xp-table td{border-bottom:1px solid var(--border);padding:5px 6px;text-align:left;color:var(--text2)}
        .xp-table th{color:var(--text3);font-size:12px}
        .xp-q{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:10px 0}
        .xp-q h4{margin:0 0 8px;color:var(--text);font-size:14px}
        .xp-opts{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 10px}
        .xp-opt{border:1px solid var(--border);background:var(--bg);color:var(--text);border-radius:8px;padding:5px 10px;font-size:13px;cursor:pointer}
        .xp-opt.sel{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
        .xp-opt.right{border-color:var(--green);background:rgba(16,185,129,.15)}
        .xp-opt.wrong{border-color:var(--red);background:rgba(248,113,113,.15)}
        .xp-lbl{font-size:12px;color:var(--text3);margin-top:4px}
        .xp-fb{font-size:13px;color:var(--text2);margin-top:6px}
        .xp-fb ol{margin:4px 0 0 18px;padding:0}
        .xp-result{font-size:14px;padding:10px 14px;border-radius:10px;margin:10px 0}
      </style>

      <div class="xp-top">
        <div class="canvas-controls" style="margin:0">
          <button class="ctrl-btn" id="xp-prev">◀ Previous</button>
          <span class="ctrl-label" id="xp-label"></span>
          <button class="ctrl-btn" id="xp-next">Next ▶</button>
          <button class="ctrl-btn" id="xp-rand">🎲 Random</button>
        </div>
        <div class="xp-score" id="xp-score"></div>
      </div>

      <div class="xp-changes" id="xp-changes"></div>
      <table class="xp-table" id="xp-table"></table>

      <div class="canvas-wrap" style="margin:0 0 8px"><canvas id="xp-net" width="800" height="300" style="width:100%;max-width:800px"></canvas></div>
      <div class="canvas-wrap" style="margin:0 0 8px"><canvas id="xp-cap" width="800" height="110" style="width:100%;max-width:800px"></canvas></div>
      <div class="canvas-wrap" style="margin:0 0 8px"><canvas id="xp-gantt" width="800" height="270" style="width:100%;max-width:800px"></canvas></div>

      <div id="xp-questions"></div>
      <div class="canvas-controls"><button class="ctrl-btn" id="xp-check">✔ Check my answers</button></div>
      <div id="xp-result"></div>

      <div class="canvas-explainer" style="margin-top:16px">
        <h3>How to work it out</h3>
        <p><strong>Start from the demand and walk upstream.</strong> A demand that is late but complete usually hit a <em>capacity</em> wall on time and found room later. A demand that is short often ran out of a <em>material</em> with no way to make more — or every path to it needed a lead time that would start before the plan began. Then find <em>where</em>: a red cell in the capacity heatmap is a full resource; a node with nothing left on hand and no incoming lane is a material limit; a rush order with a long chain of lead times points at the lane that cannot fit.</p>
        <p style="color:var(--text3);font-size:12px">Root causes are the engine’s first binding constraint for that demand. Real tenants report more problem types (storage, ARC, regular capacity…); this engine models the three shown here.</p>
      </div>
    </div>
  </div>`;

  const $ = (s) => container.querySelector(s);
  let idx = 0, sc = null, answers = {}, checked = false;

  function score() {
    const c = counts('explain');
    $('#xp-score').textContent = c.attempted ? `Solved correctly: ${c.correct} of ${c.attempted} scenarios attempted` : 'No scenarios attempted yet';
  }

  function load(i) {
    idx = (i + COUNT) % COUNT;
    sc = scenario(idx);
    answers = {}; checked = false;
    const prev = all('explain')[sc.id];
    $('#xp-label').textContent = `Scenario ${idx + 1} of ${COUNT}${prev ? (prev.correct ? ' · ✅ solved' : ' · attempted') : ''}`;
    $('#xp-changes').innerHTML = `<strong style="color:var(--text)">What changed from the starting plan</strong><ul>${sc.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
    $('#xp-table').innerHTML = '<tr><th>Demand</th><th>Item</th><th>Qty</th><th>Due</th><th>On time</th><th>Late</th><th>Short</th></tr>' +
      sc.plan.delivery.map((d) => `<tr><td><strong>${esc(d.demand)}</strong></td><td>${esc(d.item)}</td><td>${d.qty}</td><td>d${d.dueDay}</td><td>${d.onTime}</td><td style="color:${d.late ? 'var(--amber)' : ''}">${d.late}</td><td style="color:${d.short ? 'var(--red)' : ''}">${d.short}</td></tr>`).join('');

    const s = deriveState(sc.network, sc.plan);
    s.current = null;
    const n = $('#xp-net').getContext('2d');
    n.fillStyle = VIZ.bg; n.fillRect(0, 0, 800, 300);
    drawNetworkFlows(n, { x: 10, y: 4, w: 780, h: 292 }, sc.network, s, { layout: layoutNetwork(sc.network) });
    const c = $('#xp-cap').getContext('2d');
    c.fillStyle = VIZ.bg; c.fillRect(0, 0, 800, 110);
    drawCapacity(c, { x: 10, y: 6, w: 780, h: 100 }, s.cal, sc.network.resources, s.capUsed);
    const g = $('#xp-gantt').getContext('2d');
    g.fillStyle = VIZ.bg; g.fillRect(0, 0, 800, 270);
    drawGantt(g, { x: 10, y: 6, w: 780, h: 260 }, s.cal, s.flows, s.order, { lanes: sc.network.lanes.map((l) => l.id).filter((id) => sc.plan.flow.some((f) => f.source === id)) });

    $('#xp-questions').innerHTML = sc.plan.rca.map((r, qi) => {
      const what = [r.qtyShort ? `${r.qtyShort} short` : '', r.qtyLate ? `${r.qtyLate} late` : ''].filter(Boolean).join(' and ');
      return `<div class="xp-q" data-q="${qi}">
        <h4>${qi + 1}. ${esc(r.demand)} ended ${what}. Why?</h4>
        <div class="xp-lbl">Root cause (problem type)</div>
        <div class="xp-opts">${TYPES.map((t) => `<button class="xp-opt" data-k="type" data-v="${t.id}" title="${esc(t.hint)}">${t.label}</button>`).join('')}</div>
        <div class="xp-lbl">Where is the binding constraint?</div>
        <div class="xp-opts">${whereOptions(sc.network, r).map((w) => `<button class="xp-opt" data-k="at" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</div>
        <div class="xp-fb"></div>
      </div>`;
    }).join('');
    $('#xp-questions').querySelectorAll('.xp-opt').forEach((b) => b.addEventListener('click', () => {
      if (checked) return;
      const q = b.closest('.xp-q').dataset.q;
      (answers[q] ||= {})[b.dataset.k] = b.dataset.v;
      b.parentElement.querySelectorAll('.xp-opt').forEach((x) => x.classList.toggle('sel', x === b));
    }));
    $('#xp-result').innerHTML = '';
    $('#xp-check').disabled = false;
    score();
  }

  function check() {
    const rows = sc.plan.rca;
    const missing = rows.some((_, qi) => !answers[qi]?.type || !answers[qi]?.at);
    if (missing && !confirm('Some questions are unanswered. Check anyway?')) return;
    checked = true;
    let right = 0;
    rows.forEach((r, qi) => {
      const box = $(`#xp-questions [data-q="${qi}"]`);
      const a = answers[qi] || {};
      box.querySelectorAll('.xp-opt').forEach((b) => {
        const truth = b.dataset.k === 'type' ? r.problemType : r.at;
        if (b.dataset.v === truth) b.classList.add('right');
        else if (a[b.dataset.k] === b.dataset.v) b.classList.add('wrong');
      });
      const ok = a.type === r.problemType && a.at === r.at;
      if (ok) right++;
      const fails = sc.plan.trace.filter((e) => e.demand === r.demand && FAIL.has(e.type));
      const seen = new Set();
      const why = [...fails.filter((e) => e.type === MATCH[r.problemType]), ...fails.filter((e) => e.type !== MATCH[r.problemType])]
        .map((e) => describeEvent(e).replace(/^(↳ )+/, '')).filter((t) => (seen.has(t) ? false : (seen.add(t), true))).slice(0, 3);
      box.querySelector('.xp-fb').innerHTML = `${ok ? '✅ Correct.' : '❌ Not quite.'} The engine reports <strong>${esc(r.problemType)}</strong> at <strong>${esc(r.at)}</strong>${r.suggestedDate ? `, available d${r.suggestedDate}` : ''}. What it hit:<ol>${why.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`;
    });
    const all = right === rows.length;
    record('explain', sc.id, { correct: all, right, total: rows.length });
    $('#xp-result').innerHTML = `<div class="xp-result" style="background:${all ? 'rgba(16,185,129,.15)' : 'rgba(251,191,36,.15)'};color:var(--text)">${all ? '🎯 All root causes correct.' : `${right} of ${rows.length} correct (both the problem type and the location must match).`} <a href="#" id="xp-go">Next scenario →</a></div>`;
    $('#xp-go').addEventListener('click', (e) => { e.preventDefault(); load(idx + 1); });
    $('#xp-check').disabled = true;
    $('#xp-label').textContent = `Scenario ${idx + 1} of ${COUNT}${all ? ' · ✅ solved' : ' · attempted'}`;
    score();
  }

  $('#xp-prev').addEventListener('click', () => load(idx - 1));
  $('#xp-next').addEventListener('click', () => load(idx + 1));
  $('#xp-rand').addEventListener('click', () => load(Math.floor(Math.random() * COUNT)));
  $('#xp-check').addEventListener('click', check);
  // Resume at the first scenario not yet solved.
  const done = all('explain');
  let start = 0;
  while (start < COUNT && done[`s${start}`]?.correct) start++;
  load(start % COUNT);
  return null;
}
