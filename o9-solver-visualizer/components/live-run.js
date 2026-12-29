// live-run.js — "See it in the engine": a compact replay of a real ScsSolver
// run, appended under a concept module (configured in data/live-runs.js).
// The "Next key moment" button jumps between the trace events the module is
// about, so the learner lands straight on the behaviour the page teaches.
import { solveNetwork } from '../sim/scs-engine.js';
import NETWORKS from '../sim/networks.js';
import { deriveState, layoutNetwork, drawNetworkFlows, drawInventory, drawCapacity, drawPegging, drawGantt, describeEvent, VIZ } from './plan-viz.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountLiveRun(page, cfg) {
  const net = NETWORKS[cfg.network];
  if (!page || !net) return () => {};
  const plan = solveNetwork(net);
  const layout = layoutNetwork(net);
  const keyIdx = plan.trace.filter((e) => cfg.types.includes(e.type) && (!cfg.focus || e.demand === cfg.focus || e.type === 'sort') && (!cfg.item || !e.item || e.item === cfg.item)).map((e) => e.step);

  const sec = document.createElement('section');
  sec.className = 'lr-wrap';
  sec.innerHTML = `
    <style>
      .lr-wrap{margin:26px 0 8px;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:14px 16px}
      .lr-wrap h3{margin:0 0 4px;font-size:16px;color:var(--text)}
      .lr-cap{font-size:13px;color:var(--text2);margin:0 0 10px;line-height:1.5}
      .lr-now{font-size:13px;color:var(--text);background:var(--accent-lo);border-radius:8px;padding:7px 10px;margin:8px 0;min-height:18px}
      .lr-log{font-size:12px;color:var(--text2);background:#0A0E1A;border-radius:10px;padding:8px 10px;height:220px;overflow:auto}
      .lr-log div{padding:2px 0} .lr-log div.cur{color:#FF6900;font-weight:600}
      .lr-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;color:var(--text3)}
    </style>
    <h3>▶ See it in the engine</h3>
    <p class="lr-cap">${cfg.caption}</p>
    <div class="canvas-controls" style="margin:0">
      <button class="ctrl-btn" data-a="reset">⏮</button>
      <button class="ctrl-btn" data-a="back">◀</button>
      <button class="ctrl-btn" data-a="play">▶ Play</button>
      <button class="ctrl-btn" data-a="step">▶|</button>
      <button class="ctrl-btn" data-a="key" ${keyIdx.length ? '' : 'disabled'}>⏭ Next key moment</button>
      <button class="ctrl-btn" data-a="end">End</button>
    </div>
    <div class="lr-now"></div>
    <canvas class="lr-net" width="800" height="280" style="width:100%;max-width:800px;display:block"></canvas>
    ${cfg.view === 'log' ? '<div class="lr-log"></div>' : '<canvas class="lr-view" width="800" height="240" style="width:100%;max-width:800px;display:block;margin-top:8px"></canvas>'}
    <div class="lr-foot"><span class="lr-pos"></span><a href="#replay">Open the full Solver Replay →</a></div>`;
  // Insert above the self-explain / quiz blocks if they are already there.
  const anchor = page.querySelector('.selfx-section, .quiz-section');
  anchor ? page.insertBefore(sec, anchor) : page.appendChild(sec);

  const q = (s) => sec.querySelector(s);
  const nctx = q('.lr-net').getContext('2d');
  const vc = q('.lr-view'), vctx = vc ? vc.getContext('2d') : null;
  let step = -1, playing = false, raf = null, last = 0;

  function render() {
    const s = deriveState(net, plan, step);
    q('.lr-now').textContent = describeEvent(s.current);
    q('.lr-pos').textContent = `${net.title} · step ${Math.max(0, step + 1)} of ${plan.trace.length}`;
    nctx.fillStyle = VIZ.bg; nctx.fillRect(0, 0, 800, 280);
    drawNetworkFlows(nctx, { x: 10, y: 4, w: 780, h: 272 }, net, s, { layout });
    if (cfg.view === 'log') {
      const from = Math.max(0, step - 11);
      q('.lr-log').innerHTML = step < 0 ? 'Press ▶ Play, ▶| or Next key moment.' : plan.trace.slice(from, step + 1).map((e) => `<div class="${e.step === step ? 'cur' : ''}">${e.step + 1}. ${esc(describeEvent(e))}</div>`).join('');
      q('.lr-log').scrollTop = 1e6;
    } else {
      vctx.fillStyle = VIZ.bg; vctx.fillRect(0, 0, 800, 240);
      const box = { x: 10, y: 8, w: 780, h: 226 };
      if (cfg.view === 'inventory') drawInventory(vctx, box, s.inv[cfg.item] || [], { title: `${cfg.item} — projected on hand (▲ arrivals, ▼ consumed)` });
      else if (cfg.view === 'capacity') drawCapacity(vctx, { ...box, h: 110 }, s.cal, net.resources || [], s.capUsed, { highlight: s.current });
      else if (cfg.view === 'pegging') drawPegging(vctx, box, s.pegs, s.order, { focus: cfg.focus || null });
      else drawGantt(vctx, box, s.cal, s.flows, s.order, { focus: cfg.focus || null, lanes: net.lanes.map((l) => l.id).filter((id) => plan.flow.some((f) => f.source === id)) });
    }
    q('[data-a="play"]').textContent = playing ? '⏸ Pause' : '▶ Play';
  }
  function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = null; }
  function tick(t) {
    if (!playing) return;
    if (t - last > 140) { last = t; if (step < plan.trace.length - 1) step++; else { stop(); render(); return; } render(); }
    raf = requestAnimationFrame(tick);
  }
  sec.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.a;
    if (a === 'play') { if (playing) stop(); else { if (step >= plan.trace.length - 1) step = -1; playing = true; raf = requestAnimationFrame(tick); } render(); return; }
    stop();
    if (a === 'reset') step = -1;
    else if (a === 'back') step = Math.max(-1, step - 1);
    else if (a === 'step') step = Math.min(plan.trace.length - 1, step + 1);
    else if (a === 'end') step = plan.trace.length - 1;
    else if (a === 'key') { const nx = keyIdx.find((i) => i > step); step = nx ?? keyIdx[0]; }
    render();
  }));
  render();
  return stop;
}
