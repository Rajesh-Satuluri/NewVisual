// dp/segmentation.js — Segmentation (Framing the Forecast).
// Canvas: every engine series (the 11 item × location groups) as a dot on a
// volume × variability map — x = cumulative share of volume before the series
// (the ABC basis), y = CoV (the XYZ basis) — and on the ADI × CV² demand-class
// map. All cut lines can be dragged. Classes, demand class and the forecasting
// rule each series gets (backtest.candidatesFor) update live. Profiles, ABC
// shares and default cuts come from sim/dp/segmentation.js.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, canvasPoint, linear, DPV, fmt, pct } from '../../components/dp-viz.js';
import { abc, VOLUME_CUTS, VARIABILITY_CUTS, DEMAND_CLASS_CUTS, SEASON_ACF_CUT } from '../../sim/dp/segmentation.js';
import { candidatesFor } from '../../sim/dp/backtest.js';
import { MODELS } from '../../sim/dp/models.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const DEFAULT_CUTS = { a: VOLUME_CUTS.a, b: VOLUME_CUTS.b, x: VARIABILITY_CUTS.x, y: VARIABILITY_CUTS.y, adi: DEMAND_CLASS_CUTS.adi, cv2: DEMAND_CLASS_CUTS.cv2 };
const CLASS_COLOR = { smooth: C.teal, erratic: C.amber, intermittent: C.violet, lumpy: C.red };
const ABC_COLOR = { A: C.teal, B: C.amber, C: C.slate };
const sum = a => a.reduce((s, x) => s + x, 0);

// ── Pure classification (tested) ────────────────────────────────────────────
/** Classify every engine group under a set of cuts. Defaults reproduce the engine. */
export function classify(run = getRun(), cuts = DEFAULT_CUTS) {
  const shares = abc(run.groups.map(g => ({ id: g.key, volume: sum(g.cleansed) })));
  return run.groups.map(g => {
    const p = g.profile, s = shares[g.key];
    const cls = s.shareBefore < cuts.a ? 'A' : s.shareBefore < cuts.b ? 'B' : 'C';
    const xyz = p.cov <= cuts.x ? 'X' : p.cov <= cuts.y ? 'Y' : 'Z';
    const sporadic = p.adi >= cuts.adi, variable = p.cv2 >= cuts.cv2;
    const dclass = sporadic ? (variable ? 'lumpy' : 'intermittent') : (variable ? 'erratic' : 'smooth');
    const rule = candidatesFor({ ...p, demandClass: dclass }, { hasDrivers: g.drivers.promo.some(v => v) });
    return {
      key: g.key, volume: sum(g.cleansed), share: s.share, shareBefore: s.shareBefore,
      cov: p.cov, adi: p.adi, cv2: p.cv2, abc: cls, xyz, demandClass: dclass,
      trend: p.trend.direction, seasonal: p.seasonality.flag, seasonAcf: p.seasonality.acf, npi: p.lifecycle === 'npi',
      rule: rule.rule, candidates: rule.candidates, metric: rule.metric, engineWinner: g.winner?.label,
    };
  });
}

/** Standard-practice treatment for an ABC × XYZ cell (not an engine rule). */
export function treatment(abcCls, xyz) {
  if (abcCls === 'A' && xyz === 'X') return 'Automate the stat forecast; review exceptions only';
  if (abcCls === 'A') return 'Highest planner attention: drivers, collaboration, frequent review';
  if (xyz === 'Z') return 'Simple methods or stock policy; avoid over-engineering';
  if (abcCls === 'B') return 'Stat forecast with periodic review';
  return 'Automate fully; low-touch';
}

export function FACTS(run = getRun()) {
  const rows = classify(run);
  const count = (f) => rows.filter(f).length;
  const spare = rows.find(r => r.key === 'SPARE-WHEEL@DC-NORTH');
  return {
    matchesEngineAbc: rows.every(r => r.abc === run.groups.find(g => g.key === r.key).abc),
    matchesEngineXyz: rows.every(r => r.xyz === run.groups.find(g => g.key === r.key).profile.variability),
    matchesEngineClass: rows.every(r => r.demandClass === run.groups.find(g => g.key === r.key).profile.demandClass),
    nA: count(r => r.abc === 'A'), nB: count(r => r.abc === 'B'), nC: count(r => r.abc === 'C'),
    aShare: sum(rows.filter(r => r.abc === 'A').map(r => r.share)),
    nSeasonal: count(r => r.seasonal), nTrend: count(r => r.trend !== 'none'), nNpi: count(r => r.npi),
    nIntermittent: count(r => r.demandClass === 'intermittent' || r.demandClass === 'lumpy'),
    spareAdi: spare.adi, spareCv2: spare.cv2, spareCov: spare.cov, spareClass: spare.demandClass, spareMetric: spare.metric,
    maxOtherAdi: Math.max(...rows.filter(r => r !== spare).map(r => r.adi)),
    helmCov: rows.find(r => r.key === 'HELMET@DC-NORTH').cov,
    cityCov: rows.find(r => r.key === 'CITY-BIKE@DC-NORTH').cov,
    citySeasonAcf: rows.find(r => r.key === 'CITY-BIKE@DC-NORTH').seasonAcf,
    distinctRules: new Set(rows.map(r => r.rule)).size,
    // A planner who raised the X/Y cut to 0.3 would split the smooth set:
    xAt03: classify(run, { ...DEFAULT_CUTS, x: 0.3 }).filter(r => r.xyz === 'X').length,
  };
}

export const IQ = [
  { q: 'Why segment a demand portfolio before forecasting?',
    a: 'Because one method does not fit every series. A smooth, high-volume seasonal item, a trending new product and an intermittent spare part need different model families, different error metrics and different amounts of planner attention. Segmentation classifies each series — by <strong>volume</strong> (ABC), <strong>variability</strong> (XYZ by coefficient of variation), <strong>demand class</strong> (smooth / erratic / intermittent / lumpy from ADI and CV²), <strong>trend</strong>, <strong>seasonality</strong> and <strong>lifecycle</strong> — and then assigns rules: candidate models, scoring metric and review cadence by segment.',
    tip: 'List the dimensions, then say what each segment changes: models, metric, attention.' },
  { q: 'Explain ADI and CV² and the four demand classes.',
    a: '<strong>ADI</strong> (average demand interval) is periods ÷ periods with non-zero demand — how sporadic the series is. <strong>CV²</strong> is the squared coefficient of variation of the non-zero demand sizes — how variable the order sizes are. With the commonly used cut-offs ADI 1.32 and CV² 0.49: <em>smooth</em> (regular, stable sizes), <em>erratic</em> (regular, variable sizes), <em>intermittent</em> (sporadic, stable sizes), <em>lumpy</em> (sporadic and variable). Intermittent and lumpy series go to Croston-type methods and are scored on cumulative or interval-aware error, because period WMAPE rewards forecasting zero.',
    tip: 'Give the formulas in words and say why ordinary WMAPE misleads on intermittent demand.' },
  { q: 'What does an AX vs a CZ segment mean for the planner?',
    a: '<strong>AX</strong>: high volume, low variability — forecastable and important; automate the statistical forecast and spend time only on exceptions. <strong>AZ/AY</strong>: important but volatile — that is where planner judgment, drivers and collaboration pay. <strong>CZ</strong>: low volume and volatile — do not over-engineer; use simple methods or let inventory policy absorb the noise. The point is allocating scarce planner attention where it changes outcomes.',
    tip: 'Frame segmentation as an attention-allocation tool, not just a model selector.' },
  { q: 'How do you set segment boundaries?',
    a: 'Start with conventional cut-offs (cumulative volume 80/95% for ABC, CoV 0.5/1.0 for XYZ, ADI 1.32 / CV² 0.49 for demand class), then tune them to the portfolio and to workload — the A class should be a set planners can actually review. Re-run segmentation on a schedule, because series migrate (a launch becomes mature, a declining item becomes intermittent), and avoid cuts that make many series flip class each cycle.',
    tip: 'Mention re-segmenting periodically and avoiding class churn.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · Framing the Forecast',
    title: 'Segmentation',
    subtitle: 'Group series by volume, variability, demand class, trend and seasonality so each one gets the right treatment — the right candidate models, the right error metric and the right amount of planner attention.',
    tabs: [
      { id: 'live', label: '🗂️ Drag the boundaries' },
      { id: 'dims', label: '📏 The dimensions', content: dimsTab() },
      { id: 'rules', label: '🧭 Rules by segment', content: rulesTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'sg',
    height: 420,
    caption: 'Left: each engine series is a dot — horizontal position is the <b>share of total volume held by bigger series</b> (so the biggest series sits at 0% and ABC cuts are vertical lines), vertical position is its <b>CoV</b> (sd ÷ mean), dot size is volume. Right: the same series on the <b>ADI × CV²</b> map of demand classes. Every dashed line is a segment boundary — <b>drag it</b>. The table below re-classifies every series and shows the rule (candidate models and metric) it now gets.',
    controls: slider('sg-a', 'A/B cut (cum. volume)', 0.3, 0.95, 0.01, DEFAULT_CUTS.a) + slider('sg-x', 'X/Y cut (CoV)', 0.1, 1.0, 0.01, DEFAULT_CUTS.x) + slider('sg-adi', 'ADI cut', 0.85, 3, 0.01, DEFAULT_CUTS.adi),
    controls2: select('sg-color', 'Dot colour', [{ value: 'class', label: 'Demand class' }, { value: 'abc', label: 'ABC class' }], 'class') + button('sg-reset', '↺ Engine default cuts'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>With the default cuts, the A class is the set of biggest series that together carry about 80% of the volume, almost everything is X (CoV ≤ 0.5), and one series — SPARE-WHEEL — sits far up and to the right on both maps: Z on variability and <strong>intermittent</strong> on the ADI × CV² map, which switches its rule to Croston-type models scored on cumulative error.</p>
    <p>Drag the <strong>ADI cut</strong> below 1.0 and every regular series becomes "intermittent" — their rules change to the intermittent family, which would be a mistake. Drag the <strong>X/Y cut</strong> down and the seasonal bikes become Y: CoV counts a regular season as variability, which is why trend and seasonality flags sit beside XYZ rather than inside it.</p>
    <p><b>Interview angle:</b> segmentation is how you decide which series get automation and which get attention — and boundaries are a business choice to revisit, not constants.</p>`);

  const canvas = tab.querySelector('#sg-canvas');
  const ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let cuts = { ...DEFAULT_CUTS }, colorBy = 'class', drag = null, hover = null;
  const L = { x: 60, y: 30, w: 400, h: 330 }, R = { x: 530, y: 30, w: 270, h: 330 };
  const lx = linear(-0.02, 1.02, L.x, L.x + L.w), ly = linear(0, 1.5, L.y + L.h, L.y);
  const rx = linear(0.8, 3, R.x, R.x + R.w), ry = linear(0, 0.7, R.y + R.h, R.y);
  const short = k => k.replace('@DC-NORTH', ' N').replace('@DC-SOUTH', ' S');

  function axes(box, xs, ys, xOf, yOf, xFmt, yFmt, xLabel, yLabel) {
    ctx.save(); ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
    for (const v of ys) { const y = yOf(v); ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(yFmt(v), box.x - 5, y); }
    for (const v of xs) { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(xFmt(v), xOf(v), box.y + box.h + 5); }
    ctx.fillText(xLabel, box.x + box.w / 2, box.y + box.h + 20);
    ctx.save(); ctx.translate(box.x - 38, box.y + box.h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText(yLabel, 0, 0); ctx.restore();
    ctx.strokeStyle = DPV.axis; ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.restore();
  }
  const cutLine = (x1, y1, x2, y2, label, active, lx2, ly2, align = 'left') => {
    ctx.save(); ctx.strokeStyle = DPV.warn; ctx.lineWidth = active ? 2.5 : 1.3; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = DPV.warn; ctx.font = 'bold 9px system-ui'; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(label, lx2, ly2);
    ctx.restore();
  };

  function draw() {
    const rows = classify(getRun(), cuts);
    clear(ctx);
    ctx.fillStyle = DPV.text; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Volume × variability (ABC × XYZ)', L.x, 20);
    ctx.fillText('Demand class (ADI × CV²)', R.x, 20);
    axes(L, [0, 0.2, 0.4, 0.6, 0.8, 1], [0, 0.5, 1, 1.5], lx, ly, v => pct(v, 0), v => v.toFixed(1), 'share of volume in bigger series →', 'CoV');
    axes(R, [1, 1.5, 2, 2.5, 3], [0, 0.2, 0.4, 0.6], rx, ry, v => v.toFixed(1), v => v.toFixed(1), 'ADI (periods per order) →', 'CV² of order sizes');
    // cell labels
    ctx.save(); ctx.font = 'bold 12px system-ui'; ctx.globalAlpha = 0.28; ctx.fillStyle = DPV.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const xb = [-0.02, cuts.a, cuts.b, 1.02], yb = [0, cuts.x, cuts.y, 1.5];
    ['A', 'B', 'C'].forEach((a, i) => ['X', 'Y', 'Z'].forEach((z, j) => {
      const cx = (lx(xb[i]) + lx(xb[i + 1])) / 2, cy = (ly(yb[j]) + ly(yb[j + 1])) / 2;
      if (lx(xb[i + 1]) - lx(xb[i]) > 18 && ly(yb[j]) - ly(yb[j + 1]) > 14) ctx.fillText(a + z, cx, cy);
    }));
    const quad = [['smooth', 0.8, 0, cuts.adi, cuts.cv2], ['erratic', 0.8, cuts.cv2, cuts.adi, 0.7], ['intermittent', cuts.adi, 0, 3, cuts.cv2], ['lumpy', cuts.adi, cuts.cv2, 3, 0.7]];
    ctx.font = 'bold 10px system-ui';
    for (const [n, x0, y0, x1, y1] of quad) if (rx(x1) - rx(x0) > 50) { ctx.fillStyle = CLASS_COLOR[n]; ctx.globalAlpha = 0.55; ctx.fillText(n, (rx(x0) + rx(x1)) / 2, ry(y1) + 14); }
    ctx.restore();
    // cut lines
    cutLine(lx(cuts.a), L.y, lx(cuts.a), L.y + L.h, `A|B ${pct(cuts.a, 0)}`, drag === 'a', lx(cuts.a) + 4, L.y + 8);
    cutLine(lx(cuts.b), L.y, lx(cuts.b), L.y + L.h, `B|C ${pct(cuts.b, 0)}`, drag === 'b', lx(cuts.b) - 4, L.y + 22, 'right');
    cutLine(L.x, ly(cuts.x), L.x + L.w, ly(cuts.x), `X|Y ${cuts.x.toFixed(2)}`, drag === 'x', L.x + L.w - 4, ly(cuts.x) - 8, 'right');
    cutLine(L.x, ly(cuts.y), L.x + L.w, ly(cuts.y), `Y|Z ${cuts.y.toFixed(2)}`, drag === 'y', L.x + L.w - 4, ly(cuts.y) - 8, 'right');
    cutLine(rx(cuts.adi), R.y, rx(cuts.adi), R.y + R.h, `ADI ${cuts.adi.toFixed(2)}`, drag === 'adi', rx(cuts.adi) + 4, R.y + 8);
    cutLine(R.x, ry(cuts.cv2), R.x + R.w, ry(cuts.cv2), `CV² ${cuts.cv2.toFixed(2)}`, drag === 'cv2', R.x + R.w - 4, ry(cuts.cv2) - 8, 'right');
    // dots
    const maxV = Math.max(...rows.map(r => r.volume));
    const colOf = r => (colorBy === 'class' ? CLASS_COLOR[r.demandClass] : ABC_COLOR[r.abc]);
    let lastLabel = -1e9;
    [...rows.keys()].sort((p, q) => rows[p].shareBefore - rows[q].shareBefore).forEach(i => {
      const r = rows[i];
      const rad = 4 + 9 * Math.sqrt(r.volume / maxV);
      const px = lx(r.shareBefore), py = ly(Math.min(1.5, r.cov));
      ctx.fillStyle = colOf(r); ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      if (hover === i) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, rad + 3, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = DPV.text; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      if (hover === i || px - lastLabel > 26 || r.cov > 0.8) { ctx.save(); ctx.translate(px, py); ctx.rotate(-0.6); ctx.fillText(short(r.key), rad + 3, 0); ctx.restore(); lastLabel = px; }
      // ADI map: regular series pile up at ADI = 1; spread them a little vertically by CV² only (true values)
      const qx = rx(Math.min(3, r.adi)), qy = ry(Math.min(0.7, r.cv2));
      ctx.fillStyle = colOf(r); ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(qx, qy, 5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      if (hover === i) { ctx.strokeStyle = DPV.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(qx, qy, 8, 0, Math.PI * 2); ctx.stroke(); }
      if (r.adi > 1.2) { ctx.fillStyle = DPV.text; ctx.fillText(short(r.key), qx + 8, qy); }
    });
    const regular = rows.filter(r => r.adi < 1.2).length;
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`← ${regular} series sell every month (ADI = 1.0)`, rx(1.0) + 12, ry(0.3));

    $('#sg-a-val').textContent = pct(cuts.a, 0); $('#sg-x-val').textContent = cuts.x.toFixed(2); $('#sg-adi-val').textContent = cuts.adi.toFixed(2);
    const h = hover != null ? rows[hover] : null;
    $('#sg-status').textContent = h
      ? `${h.key} · ${pct(h.share)} of volume · CoV ${h.cov.toFixed(2)} · ADI ${h.adi.toFixed(2)} · CV² ${h.cv2.toFixed(2)} → ${h.abc}${h.xyz} ${h.demandClass}`
      : 'Drag any dashed boundary · hover a dot for its numbers';
    const cnt = k => rows.filter(r => r.abc === k).length;
    const changedRule = rows.filter(r => r.rule !== classify(getRun()).find(d => d.key === r.key).rule).length;
    $('#sg-ledger').innerHTML = cards([
      { color: C.teal, title: 'ABC split', body: `A <b>${cnt('A')}</b> · B <b>${cnt('B')}</b> · C <b>${cnt('C')}</b>. The A class holds <b>${pct(sum(rows.filter(r => r.abc === 'A').map(r => r.share)), 0)}</b> of volume.` },
      { color: C.violet, title: 'Variability split', body: `X <b>${rows.filter(r => r.xyz === 'X').length}</b> · Y <b>${rows.filter(r => r.xyz === 'Y').length}</b> · Z <b>${rows.filter(r => r.xyz === 'Z').length}</b>.` },
      { color: changedRule ? C.red : C.green, title: 'Rules changed vs engine cuts', body: changedRule ? `<b>${changedRule}</b> series now get a different forecasting rule than with the engine's default cuts.` : 'None — every series keeps the rule the engine gave it.' },
    ]) + table(['Series', 'ABC·XYZ', 'Demand class', 'Flags', 'Rule → candidate models (metric)', 'Attention'], rows.map(r => [
      r.key, `${r.abc}${r.xyz}`, `<span style="color:${CLASS_COLOR[r.demandClass]}">${r.demandClass}</span>`,
      [r.trend !== 'none' ? `trend ${r.trend === 'up' ? '↑' : '↓'}` : '', r.seasonal ? 'seasonal' : '', r.npi ? 'NPI' : ''].filter(Boolean).join(', ') || '—',
      `${r.candidates.map(c => MODELS[c].label).join(', ')} <i>(${r.metric})</i>`, treatment(r.abc, r.xyz),
    ]));
  }

  const setCut = (k, v) => {
    const lim = { a: [0.3, cuts.b - 0.01], b: [cuts.a + 0.01, 0.999], x: [0.05, cuts.y - 0.02], y: [cuts.x + 0.02, 1.45], adi: [0.85, 3], cv2: [0.02, 0.68] }[k];
    cuts[k] = Math.max(lim[0], Math.min(lim[1], Math.round(v * 100) / 100));
    if ($('#sg-' + k)) $('#sg-' + k).value = cuts[k];
    draw();
  };
  $('#sg-a').addEventListener('input', e => setCut('a', +e.target.value));
  $('#sg-x').addEventListener('input', e => setCut('x', +e.target.value));
  $('#sg-adi').addEventListener('input', e => setCut('adi', +e.target.value));
  $('#sg-color').addEventListener('change', e => { colorBy = e.target.value; draw(); });
  $('#sg-reset').addEventListener('click', () => { cuts = { ...DEFAULT_CUTS }; ['a', 'x', 'adi'].forEach(k => { $('#sg-' + k).value = cuts[k]; }); draw(); });

  const hitCut = p => {
    const near = (a, b) => Math.abs(a - b) < 7;
    if (p.x >= L.x && p.x <= L.x + L.w && p.y >= L.y && p.y <= L.y + L.h) {
      if (near(p.x, lx(cuts.a))) return 'a'; if (near(p.x, lx(cuts.b))) return 'b';
      if (near(p.y, ly(cuts.x))) return 'x'; if (near(p.y, ly(cuts.y))) return 'y';
    }
    if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h) {
      if (near(p.x, rx(cuts.adi))) return 'adi'; if (near(p.y, ry(cuts.cv2))) return 'cv2';
    }
    return null;
  };
  const hitDot = p => {
    const rows = classify(getRun(), cuts);
    let best = null, bd = 196;
    rows.forEach((r, i) => {
      for (const [x, y] of [[lx(r.shareBefore), ly(Math.min(1.5, r.cov))], [rx(Math.min(3, r.adi)), ry(Math.min(0.7, r.cv2))]]) {
        const d = (x - p.x) ** 2 + (y - p.y) ** 2; if (d < bd) { bd = d; best = i; }
      }
    });
    return best;
  };
  canvas.addEventListener('mousedown', e => { const c = hitCut(canvasPoint(canvas, e)); if (c) { drag = c; e.preventDefault(); draw(); } });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    if (drag) {
      const v = { a: () => lx.invert(p.x), b: () => lx.invert(p.x), x: () => ly.invert(p.y), y: () => ly.invert(p.y), adi: () => rx.invert(p.x), cv2: () => ry.invert(p.y) }[drag]();
      setCut(drag, v); return;
    }
    const c = hitCut(p);
    canvas.style.cursor = c ? (['a', 'b', 'adi'].includes(c) ? 'ew-resize' : 'ns-resize') : 'default';
    const d = hitDot(p);
    if (d !== hover) { hover = d; draw(); }
  });
  const end = () => { if (drag) { drag = null; draw(); } };
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', () => { end(); hover = null; draw(); });
  draw();
  return null;
}

function dimsTab() {
  const f = FACTS();
  return scroll(
    section('Why one method does not fit every series', 'The 11 engine series cover very different shapes.',
      cards([
        { color: C.teal, title: `Seasonal (${f.nSeasonal})`, body: `CITY-BIKE: a summer peak every year (detrended autocorrelation at lag 12 = ${f.citySeasonAcf.toFixed(2)}, above the ${SEASON_ACF_CUT} flag). Needs Holt–Winters or seasonal naïve.` },
        { color: C.blue, title: `Trending (${f.nTrend})`, body: 'E-BIKE and the new E-KIT grow month on month (trend t-statistic > 2). A level-only model lags them.' },
        { color: C.violet, title: `Intermittent (${f.nIntermittent})`, body: `SPARE-WHEEL orders about one month in ${f.spareAdi.toFixed(1)} (ADI ${f.spareAdi.toFixed(2)}). Smoothing drags toward zero; Croston-type methods fit.` },
        { color: C.amber, title: `New product (${f.nNpi})`, body: 'E-KIT has one year of history: too short for seasonal models; simple fast-adapting models only.' },
      ])) +
    section('The dimensions and their cuts', 'Default cut-offs used by the engine (the conventional values; tune them to the portfolio).',
      table(['Dimension', 'Measure', 'Classes and cuts', 'On this data'], [
        ['Volume (ABC)', 'Cumulative share of total volume, biggest first', `A until ${pct(DEFAULT_CUTS.a, 0)}, B until ${pct(DEFAULT_CUTS.b, 0)}, C after`, `A ${f.nA} · B ${f.nB} · C ${f.nC}; A holds ${pct(f.aShare, 0)} of volume`],
        ['Variability (XYZ)', 'CoV = sd ÷ mean', `X ≤ ${DEFAULT_CUTS.x}, Y ≤ ${DEFAULT_CUTS.y}, Z above`, `HELMET ${f.helmCov.toFixed(2)}, CITY-BIKE ${f.cityCov.toFixed(2)}, SPARE-WHEEL ${f.spareCov.toFixed(2)} (Z)`],
        ['Demand class', 'ADI (periods ÷ non-zero periods) and CV² of non-zero sizes', `ADI ${DEFAULT_CUTS.adi}, CV² ${DEFAULT_CUTS.cv2} → smooth / erratic / intermittent / lumpy`, `Only SPARE-WHEEL is sporadic (ADI ${f.spareAdi.toFixed(2)}, CV² ${f.spareCv2.toFixed(2)} → ${f.spareClass}); every other series has ADI ${f.maxOtherAdi.toFixed(2)}`],
        ['Trend', 'Slope of a least-squares line, flagged if |t| > 2', 'up / down / none', `${f.nTrend} series trend upward`],
        ['Seasonality', `Autocorrelation at lag 12 of the detrended series > ${SEASON_ACF_CUT}`, 'seasonal / not', `${f.nSeasonal} series seasonal`],
        ['Lifecycle', 'Months since first sale', 'NPI if fewer than 18, else mature', `${f.nNpi} NPI series`],
      ])) +
    section('CoV mixes signal and noise', '',
      prose(`<p>CITY-BIKE's CoV of ${f.cityCov.toFixed(2)} is mostly its season — a perfectly predictable pattern — while HELMET's ${f.helmCov.toFixed(2)} is pure noise. With the X/Y cut moved to 0.3, only <b>${f.xAt03}</b> series stay X. That is why seasonality and trend are flagged separately rather than read from CoV, and why some practitioners compute CoV on the residuals of a simple model instead.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['ABC is about value, so it needs prices.', 'Volume or value both work; pick the one that matches the decision. Here it is units.'],
        ['High CoV means unforecastable.', 'Not if the variation is seasonal or trending — check the flags.'],
        ['The cut-offs are standards to keep fixed.', 'They are conventions. The demand-class cut-offs (1.32 / 0.49) come from general practice, not from the o9 sources.'],
      ]))
  );
}

function rulesTab() {
  const f = FACTS();
  const run = getRun();
  const rows = classify(run);
  const rulesSeen = [...new Map(rows.map(r => [r.rule, r])).values()];
  return scroll(
    section('Assigning forecasting rules by segment', `The engine maps each segment to candidate models and a scoring metric (${f.distinctRules} distinct rules on this data). Best fit then chooses among the candidates by backtest.`,
      table(['Rule', 'Example series', 'Candidates', 'Metric'], rulesSeen.map(r => [r.rule, r.key, r.candidates.map(c => MODELS[c].label).join(', '), r.metric]))) +
    section('Attention by ABC × XYZ', 'Standard practice for planner workload — an attention policy, not an engine rule.',
      table(['', 'X (stable)', 'Y (variable)', 'Z (volatile)'], ['A', 'B', 'C'].map(a => [a, treatment(a, 'X'), treatment(a, 'Y'), treatment(a, 'Z')]))) +
    section('Why the metric changes too', '',
      cards([
        { color: C.violet, title: 'Intermittent → cumulative error', body: `SPARE-WHEEL is scored on <b>${f.spareMetric}</b> error. Period WMAPE on a series that is zero two months in three rewards a forecast of zero — which would never put a wheel on the shelf.` },
        { color: C.teal, title: 'Smooth → WMAPE', body: 'For regular series, volume-weighted period error is a fair comparison across models.' },
      ])) +
    section('In o9', '',
      prose('<p>The Product Guide lists a <b>Segmentation</b> step in the statistical workflow. Its ML driver table puts Item Class L1, ML Demand Class, ML Item Class and ML Item Volume Segment under Segmentation (Seasonality and Trend are separate driver groups), and the volume segments (A/B/C) and class segments AX, AY, BX, BY, NEW and DISC generated by the segmentation workflow can be used to slice machine-learning models. How o9 computes them is not described, so the measures and cut-offs on this page are this tool\'s teaching versions and are taught at map level for the product.</p>')) +
    section('Interview angle', '',
      prose('<p>A strong answer walks one series through: "SPARE-WHEEL — ADI 2.4, so intermittent; C volume; Z variability; I would give it Croston or a simple average, score it on cumulative error, and let the stock policy carry the risk rather than spend planner time on it."</p>'))
  );
}
