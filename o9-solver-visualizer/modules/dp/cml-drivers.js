// dp/cml-drivers.js — Drivers & Feature Engineering (ML Forecasting).
// Canvas, view 1: switch drivers and feature families on and off and pick the
// categorical encoding; the feature table for one series is rebuilt by the
// engine's featureRow and the ML engine (backtestStrategy, direct) retrains
// on the 30-series panel. View 2: ML driver control tables — one iteration
// per market (runByMarket), each with its own drivers and known horizon.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { DEFAULT_SPEC, featureRow, encodeCategorical, bucketOf } from '../../sim/dp/ml/features.js';
import { backtestStrategy } from '../../sim/dp/ml/strategy.js';
import { runByMarket, DRIVER_CONTROL } from '../../sim/dp/ml/drivers.js';
import { wmape } from '../../sim/dp/accuracy.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button, later } from './shared.js';

export const CUT = 42, H = 6;
const SERIES = ['KIDS-BIKE@N1', 'ROAD-BIKE@S1', 'HELMET@N1', 'E-BIKE@N2'].map(v => ({ value: v, label: v }));
const TOGGLES = [
  { key: 'promo', label: 'Promotion' }, { key: 'price', label: 'Price' }, { key: 'holiday', label: 'Holiday' },
  { key: 'windows', label: 'Rolling windows' }, { key: 'calendar', label: 'Calendar & trend' },
];
export const ALL_ON = { promo: true, price: true, holiday: true, windows: true, calendar: true, encoding: 'onehot' };
const KIND_COLOR = { 'Recent history': C.violet, Seasonality: C.blue, Trend: C.indigo, Promo: C.pink, Price: C.amber, Holiday: C.green, Other: C.slate };
const MARKET_SUB = () => PANEL.series.filter(s => ['KIDS-BIKE', 'ROAD-BIKE'].includes(s.item));
export const LONG_SOUTH = { ...DRIVER_CONTROL, SOUTH: { ...DRIVER_CONTROL.SOUTH, promo: { available: true, monthsAhead: 12 } } };

/** Feature spec for a set of switches. With holiday on, the categorical holiday type is encoded (flag / one-hot with lead-lag / triangular). */
export function specFor(o) {
  return { ...DEFAULT_SPEC, drivers: ['promo', 'price'].filter(d => o[d]), categorical: o.holiday ? 'holidayType' : null, encoding: o.encoding || 'onehot', windows: o.windows ? [3, 6] : [], calendar: !!o.calendar, trend: !!o.calendar };
}
const keyOf = o => `g6-drv|${TOGGLES.map(t => (o[t.key] ? 1 : 0)).join('')}|${o.holiday ? o.encoding : '-'}`;

/** Backtest the direct strategy with a spec; WMAPE overall and for KIDS-BIKE. */
export function driverLab(o) {
  const r = backtestStrategy(PANEL.series, 'direct', { cut: CUT, H, spec: specFor(o) });
  const kids = PANEL.series.filter(s => s.item === 'KIDS-BIKE').map(s => s.id);
  return { ...r, kidsWmape: wmape(kids.flatMap(i => r.actual[i]), kids.flatMap(i => r.forecasts[i])) };
}
const getLab = o => later(keyOf(o), () => driverLab(o));
const getMarket = long => later(`g6-mkt|${long}`, () => runByMarket(MARKET_SUB(), { cut: PANEL.history, H, strategy: 'direct', labels: PANEL.labels, control: long ? LONG_SOUTH : DRIVER_CONTROL }));

/** The step-1 feature table for one series at the backtest months (values in units). */
export function featureTable(id, o) {
  const s = PANEL.series.find(x => x.id === id), spec = specFor(o);
  const rows = Array.from({ length: H }, (_, i) => featureRow(s.history.concat(Array(H).fill(null)), CUT + i, 1, s.drivers, spec, ['CHRISTMAS', 'EASTER']));
  return { names: Object.keys(rows[0]), rows };
}

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(labs = {
  all: driverLab(ALL_ON), noPromo: driverLab({ ...ALL_ON, promo: false }), none: driverLab({ ...ALL_ON, promo: false, price: false, holiday: false }),
  flag: driverLab({ ...ALL_ON, encoding: 'flag' }), tri: driverLab({ ...ALL_ON, encoding: 'triangular' }),
}, mk = { base: getMarketSync(false), long: getMarketSync(true) }) {
  const kn1 = PANEL.series.find(s => s.id === 'KIDS-BIKE@N1');
  const promoT = kn1.drivers.promo.findIndex((v, t) => t >= CUT && t < CUT + H && v);
  const ks1 = PANEL.series.find(s => s.id === 'KIDS-BIKE@S1');
  const sT = ks1.drivers.promo.findIndex((v, t) => t >= PANEL.history + 3 && t < PANEL.history + H && v);
  const enc = e => encodeCategorical(kn1.drivers.holidayType, 47, { encoding: e, leadLag: 1 }, ['CHRISTMAS', 'EASTER']);
  return {
    all: labs.all.wmape, noPromo: labs.noPromo.wmape, none: labs.none.wmape, flag: labs.flag.wmape, tri: labs.tri.wmape,
    promoMonth: PANEL.labels[promoT], promoActual: kn1.history[promoT],
    promoWith: labs.all.forecasts['KIDS-BIKE@N1'][promoT - CUT], promoWithout: labs.noPromo.forecasts['KIDS-BIKE@N1'][promoT - CUT],
    encCols: { flag: Object.keys(enc('flag')).length, onehot: Object.keys(enc('onehot')).length, triangular: Object.keys(enc('triangular')).length },
    decOnehot: enc('onehot'), novTri: encodeCategorical(kn1.drivers.holidayType, 46, { encoding: 'triangular', leadLag: 1 }, ['CHRISTMAS', 'EASTER']),
    southFeatures: mk.base.markets.SOUTH.features, northFeatures: mk.base.markets.NORTH.features, southLog: mk.base.markets.SOUTH.log,
    southPromoMonth: PANEL.labels[sT], southStep: sT - PANEL.history + 1,
    southShort: mk.base.forecasts['KIDS-BIKE@S1'][sT - PANEL.history], southLong: mk.long.forecasts['KIDS-BIKE@S1'][sT - PANEL.history],
  };
}
function getMarketSync(long) { return runByMarket(MARKET_SUB(), { cut: PANEL.history, H, strategy: 'direct', labels: PANEL.labels, control: long ? LONG_SOUTH : DRIVER_CONTROL }); }

export const IQ = [
  { q: 'What features does an ML demand model like o9\'s CML learn from?',
    a: `<p><strong>Four families: lags of the target, rolling-window statistics, date features, and drivers with series attributes. The DP Product Guide says CML's pre-processing adds the lag, lag-window and date features automatically, and handles driver nulls, encoding and categorical casting.</strong></p>
<ul>
<li><strong>Lags:</strong> past values of demand, such as lag_1, lag_2 or the seasonal lag_12 (monthly) / lag_52 (weekly).</li>
<li><strong>Rolling windows:</strong> for example window_7_lag_1_mean, the mean of the last seven buckets ending at lag 1. Steadier than a single lag.</li>
<li><strong>Date features:</strong> week or month of year, and similar calendar fields.</li>
<li><strong>Drivers and attributes:</strong> holidays, promotions, price and other external drivers, plus item, location and channel attributes.</li>
</ul>
<p><strong>Two rules that matter:</strong></p>
<ul>
<li><strong>No leakage:</strong> a model forecasting h buckets ahead may only use lags of h or more. In this module, the step-1 model uses lags 1, 2, 3 and 12; the step-6 model uses lags 6, 7, 8 and 12.</li>
<li><strong>Drivers must be known for the future:</strong> a driver enters at its value in the target period, so its future values must be planned or forecast.</li>
</ul>
<p><strong>Example (this module, 30-series panel, backtest WMAPE):</strong> all drivers <strong>14.0%</strong>; without the promotion driver <strong>15.5%</strong>; with no business drivers at all (lags, windows and calendar only) <strong>18.1%</strong>. In one promoted month for KIDS-BIKE (actual 86), the forecast is <strong>59.1</strong> with the promotion column and <strong>46.7</strong> without.</p>
<p><strong>Key takeaway:</strong> lags, windows, dates and drivers, with the leakage rule and the known-future rule.</p>`,
    tip: 'State the leakage rule and the "driver must be known in the future" rule: those separate someone who has built ML forecasts from someone who has read about them.' },
  { q: 'Why encode a categorical driver like holiday type with one-hot or triangular encoding instead of a single holiday flag?',
    a: `<p><strong>A single 0/1 flag forces every holiday to have the same effect. One-hot or triangular encoding lets the model learn a separate effect per category. The DP Product Guide's example: Easter may lift chocolate sales strongly while Christmas does not, and a front-of-store promotion can outperform an in-shelf one.</strong></p>
<ul>
<li><strong>Single flag:</strong> one column, is_holiday = 1. Every holiday is treated alike.</li>
<li><strong>One-hot:</strong> one column per category, optionally with lead and lag columns, so the model can learn an effect per holiday and in the periods before or after it.</li>
<li><strong>Triangular:</strong> the Guide names it but does not publish its formula. The version in this tool is our interpretation: one column per category whose value ramps up toward the event and down after it.</li>
</ul>
<p><strong>In o9 (DP Product Guide):</strong> the choice is the ML Driver Lead Lag Method in the driver setup. Triangular came first; one-hot and triangular encoding support is documented from release R2024.12.03. ML Driver Lead defaults to 3 and ML Driver Lag to 2.</p>
<p><strong>Example (this module):</strong> holiday encoded as a single flag scores <strong>13.6%</strong>, one-hot <strong>14.0%</strong>, triangular <strong>13.7%</strong>: almost identical, because the fixed-date Christmas peak is already in lag_12. Encoding pays when events move in the calendar or differ in effect.</p>
<p><strong>Key takeaway:</strong> encode categories separately when their effects differ; test whether it helps on your data.</p>`,
    tip: 'Give one business example per encoding; the Guide\'s own (Easter vs Christmas, front-of-store vs in-shelf) is the safest.' },
  { q: 'Two markets know their promotion plans for different distances ahead and one has no price data. How do you set up the ML forecast?',
    a: `<p><strong>Give each market its own driver set. The DP Product Guide's ML Driver Control Tables let you choose which drivers each forecast iteration uses. Exclude a driver where it does not exist, and treat a driver as neutral beyond the horizon where its plan is known, rather than guessing it.</strong></p>
<ol>
<li><strong>Per-market driver set:</strong> price is included where it exists and excluded where it does not.</li>
<li><strong>Known horizon:</strong> beyond the months where promotions are planned, set the driver to neutral (no promotion).</li>
<li><strong>Level mismatch:</strong> set aggregation and disaggregation rules when the driver's level differs from the forecast level. The Guide notes this only works within one hierarchy (week to planning month, not week to calendar month).</li>
<li><strong>Categorical flags and null handling:</strong> defined per driver in the same setup.</li>
</ol>
<p><strong>Example (this module):</strong> SOUTH has no price data, so price is excluded there, and its promotion plan is known only 3 months ahead. KIDS-BIKE @ S1 has a promotion planned in month 5: with the 3-month horizon the model sees no promotion and forecasts <strong>42.2</strong>; with a 12-month plan it forecasts <strong>54.7</strong>.</p>
<p><strong>What is the trade-off?</strong> Neutral is the honest choice when the plan is unknown, but the forecast will jump once the promotion enters the known window.</p>
<p><strong>Key takeaway:</strong> driver availability differs by market and by horizon, which is exactly why driver control tables exist.</p>`,
    tip: 'The key phrase is "driver availability differs by market and by horizon": it is exactly why driver control tables exist.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Drivers & Feature Engineering',
    subtitle: 'An ML model only knows what its features tell it. o9\'s CML builds lag, rolling-window and date features automatically and adds business drivers — holidays, promotions, price — encoded so each event can have its own effect, with driver availability controlled per market.',
    tabs: [
      { id: 'live', label: '🧩 Switch drivers, rebuild features' },
      { id: 'feat', label: '🧱 Feature families & encodings', content: '<div id="dr-feat">' + prose('<p>Training the ML engine with and without drivers…</p>') + '</div>' },
      { id: 'o9', label: '🧭 Driver set-up in o9', content: o9Tab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'dr', height: 560,
    caption: `<b>Feature view:</b> the table is the step-1 feature row the engine builds for one series for each backtest month (${PANEL.labels[CUT]}–${PANEL.labels[CUT + H - 1]}; values in units — the engine also divides each series by its mean). Colour = driver bucket. Below, the ML engine retrains on all 30 series with your feature set (direct strategy) and forecasts those months: teal with your features, grey dashed with no business drivers at all. <b>Market view:</b> the driver control table for the two regions and the resulting future forecasts.`,
    controls: TOGGLES.map(t => button(`dr-t-${t.key}`, t.label)).join('') + select('dr-enc', 'Holiday encoding', [{ value: 'flag', label: 'Single flag' }, { value: 'onehot', label: 'One-hot + lead/lag' }, { value: 'triangular', label: 'Triangular' }], 'onehot'),
    controls2: select('dr-series', 'Series', SERIES, SERIES[0].value) + select('dr-view', 'View', [{ value: 'features', label: 'Feature table & forecast' }, { value: 'market', label: 'Driver control by market' }], 'features') + button('dr-south', 'SOUTH promo plan: 3 months'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Turn <b>Promotion</b> off and the promo column disappears from the table; the model retrains and can no longer anticipate the promoted month — the forecast falls back toward normal demand. Switch the <b>holiday encoding</b>: a single flag adds one column, one-hot adds a column per holiday plus a lead and a lag column, triangular adds one ramped column per holiday. On this panel Christmas is always in December, so the seasonal <code>lag_12</code> already carries much of it and the encoding changes little — encodings earn their keep when events move or differ in effect.</p>
    <p><b>Market view:</b> NORTH plans promotions six months ahead and has prices; SOUTH plans three months ahead and has no price data. Each market gets its own iteration and feature set; beyond its known horizon a driver is set to neutral. Extend SOUTH's promo plan and watch the promoted month appear in its forecast.</p>`);

  const canvas = tab.querySelector('#dr-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  const o = { ...ALL_ON };
  let key = SERIES[0].value, view = 'features', longSouth = false, lab = null, base = null, mkt = null, alive = true, req = 0, hover = null, geo = null, hoverRow = -1, tableGeo = null;

  function syncButtons() {
    for (const t of TOGGLES) $(`#dr-t-${t.key}`).classList.toggle('active', !!o[t.key]);
    $('#dr-enc').style.opacity = o.holiday && view === 'features' ? '1' : '0.5';   // only matters with Holiday on
    $('#dr-south').classList.toggle('active', longSouth);
    $('#dr-south').textContent = `SOUTH promo plan: ${longSouth ? 12 : 3} months`;
  }

  function drawTable() {
    const ft = featureTable(key, o), x0 = 20, y0 = 26, rh = 13, cw = 78, nameW = 190;
    ctx.font = 'bold 10px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text;
    ctx.fillText(`Feature row for ${key} — ${ft.names.length} columns (step-1 model)`, x0, 12);
    for (let i = 0; i < H; i++) { ctx.textAlign = 'right'; ctx.fillStyle = DPV.muted; ctx.fillText(PANEL.labels[CUT + i], x0 + nameW + (i + 1) * cw - 8, y0 + 4); }
    ft.names.forEach((n, r) => {
      const y = y0 + 14 + r * rh, b = bucketOf(n);
      if (r === hoverRow) { ctx.fillStyle = 'rgba(148,163,184,0.12)'; ctx.fillRect(x0 - 4, y - rh / 2, nameW + H * cw + 8, rh); }
      ctx.fillStyle = KIND_COLOR[b] || C.slate; ctx.fillRect(x0, y - 4, 8, 8);
      ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text; ctx.fillText(n, x0 + 14, y);
      ft.rows.forEach((row, i) => {
        const v = row[n];
        ctx.textAlign = 'right'; ctx.fillStyle = (n.startsWith('holiday') || n === 'is_holiday' || n === 'promo') && v > 0 ? KIND_COLOR[b] : DPV.muted;
        ctx.fillText(v == null ? '—' : Number.isInteger(v) ? String(v) : fmt(v, 2), x0 + nameW + (i + 1) * cw - 8, y);
      });
    });
    // legend of buckets on the right
    let ly = y0 + 10;
    ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    for (const [b, col] of Object.entries(KIND_COLOR)) { if (b === 'Other') continue; ctx.fillStyle = col; ctx.fillRect(x0 + nameW + H * cw + 20, ly - 4, 8, 8); ctx.fillStyle = DPV.muted; ctx.fillText(b, x0 + nameW + H * cw + 32, ly); ly += 15; }
    tableGeo = { y0: y0 + 14, rh, n: ft.names.length, ft };
    return y0 + 14 + ft.names.length * rh;
  }

  function drawFeatures() {
    const bottom = drawTable();
    const top = Math.max(bottom + 34, 290);
    const s = PANEL.series.find(x => x.id === key), from = CUT - 18;
    const series = [{ values: s.history.slice(from, CUT + H), color: DPV.actual, width: 1.5 }];
    if (base) series.push({ values: base.forecasts[key], from: 18, color: C.slate, dash: [4, 3], width: 1.6 });
    if (lab) series.push({ values: lab.forecasts[key], from: 18, color: C.teal, width: 2.4, dots: true });
    const markers = [];
    for (let t = from; t < CUT + H; t++) {
      if (s.drivers.promo[t]) markers.push({ t: t - from, v: s.history[t], color: C.pink, shape: 'tri', label: 'promo' });
      if (s.drivers.holidayType[t] !== 'NONE') markers.push({ t: t - from, v: s.history[t], color: C.green, shape: 'dot' });
    }
    drawLegend(ctx, 56, top - 16, [{ label: 'Actual', color: DPV.actual }, { label: 'ML forecast, your features', color: C.teal }, { label: 'No business drivers', color: C.slate, dash: [4, 3] }, { label: 'Promo month', color: C.pink, kind: 'dot' }, { label: 'Holiday', color: C.green, kind: 'dot' }]);
    geo = drawLineChart(ctx, { x: 56, y: top, w: 744, h: 530 - top }, {
      labels: PANEL.labels.slice(from, CUT + H), series, markers, cursor: hover,
      windows: [{ from: 18, to: 18 + H - 1, color: DPV.forecast, label: 'backtest' }],
    });
    geo.top = top;
    if (!lab) { ctx.fillStyle = DPV.text; ctx.font = '12px system-ui'; ctx.textAlign = 'left'; ctx.fillText('retraining on 30 series…', 340, top + 60); }
  }

  function drawMarket() {
    const x0 = 20;
    ctx.font = 'bold 10px system-ui'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text;
    ctx.fillText('ML driver control table — one forecast iteration per market', x0, 12);
    const ctl = longSouth ? LONG_SOUTH : DRIVER_CONTROL;
    const cols = ['Driver', 'NORTH', 'SOUTH'], cx = [x0, x0 + 110, x0 + 370];
    cols.forEach((c, i) => { ctx.fillStyle = DPV.muted; ctx.fillText(c, cx[i], 32); });
    ['holiday', 'promo', 'price'].forEach((d, r) => {
      const y = 52 + r * 20;
      ctx.fillStyle = DPV.text; ctx.font = '11px system-ui'; ctx.fillText(d, cx[0], y);
      ['NORTH', 'SOUTH'].forEach((m, i) => {
        const c = ctl[m][d];
        ctx.fillStyle = c && c.available ? C.green : C.red;
        ctx.fillText(c && c.available ? `available · known ${c.monthsAhead} months ahead` : 'not available', cx[i + 1], y);
      });
    });
    if (mkt) {
      ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted;
      ['NORTH', 'SOUTH'].forEach((m, i) => {
        const mk = mkt.markets[m];
        const drv = mk.features.filter(f => ['promo', 'price', 'holiday'].includes(f) || f.startsWith('holiday_')).length;
        ctx.fillText(`${m}: ${mk.features.length} features (${drv} from drivers) · ${mk.log.map(l => l.action === 'excluded' ? `${l.driver} excluded` : `${l.driver} neutral from ${l.from}`).join(' · ') || 'nothing excluded'}`, x0 + 520 * 0, 126 + i * 15);
      });
    }
    const from = PANEL.history - 12, ids = ['KIDS-BIKE@N1', 'KIDS-BIKE@S1'], cols2 = [C.blue, C.amber];
    const series = [], markers = [], vlines = [];
    ids.forEach((id, j) => {
      const s = PANEL.series.find(x => x.id === id);
      series.push({ values: s.history.slice(from, PANEL.history), color: cols2[j], width: 1.3 });
      if (mkt) series.push({ values: mkt.forecasts[id], from: 12, color: cols2[j], width: 2.4, dots: true });
      for (let t = PANEL.history; t < PANEL.history + H; t++) if (s.drivers.promo[t]) markers.push({ t: t - from, v: mkt ? mkt.forecasts[id][t - PANEL.history] : 0, color: C.pink, shape: 'tri', label: `${s.store} promo planned` });
    });
    const sm = (longSouth ? LONG_SOUTH : DRIVER_CONTROL).SOUTH.promo.monthsAhead;
    if (sm < H) vlines.push({ t: 12 + sm, between: true, color: C.amber, label: `SOUTH plan unknown →` });
    drawLegend(ctx, 56, 178, [{ label: 'KIDS-BIKE @ N1 (NORTH)', color: C.blue }, { label: 'KIDS-BIKE @ S1 (SOUTH)', color: C.amber }, { label: 'Planned promotion', color: C.pink, kind: 'dot' }]);
    geo = drawLineChart(ctx, { x: 56, y: 196, w: 744, h: 330 }, { labels: PANEL.labels.slice(from, PANEL.history + H), series, markers, vlines, cursor: hover, windows: [{ from: 12, to: 12 + H - 1, color: DPV.forecast, label: 'future forecast (one model per market)' }] });
    geo.top = 196;
    if (!mkt) { ctx.fillStyle = DPV.text; ctx.font = '12px system-ui'; ctx.fillText('training one iteration per market…', 330, 330); }
  }

  function draw() { clear(ctx); tableGeo = null; view === 'features' ? drawFeatures() : drawMarket(); }

  function ledger() {
    const el = $('#dr-ledger');
    if (view === 'market') {
      if (!mkt) { el.innerHTML = ''; return; }
      const s = PANEL.series.find(x => x.id === 'KIDS-BIKE@S1');
      const t = s.drivers.promo.findIndex((v, i) => i >= PANEL.history && i < PANEL.history + H && v);
      el.innerHTML = cards([
        { color: C.blue, title: 'NORTH iteration', body: `Drivers: <b>${mkt.markets.NORTH.drivers.join(', ')}</b>. Promotions known 6 months ahead, prices 12.` },
        { color: C.amber, title: 'SOUTH iteration', body: `Drivers: <b>${mkt.markets.SOUTH.drivers.join(', ')}</b> — no price column in its model. Promotions known ${longSouth ? 12 : 3} months ahead.` },
        { color: C.pink, title: `KIDS-BIKE @ S1, ${PANEL.labels[t]}`, body: `A promotion is planned in month ${t - PANEL.history + 1}. Forecast: <b>${fmt(mkt.forecasts['KIDS-BIKE@S1'][t - PANEL.history], 1)}</b> — ${t - PANEL.history < (longSouth ? 12 : 3) ? 'the plan is inside the known horizon, so the model sees it' : 'beyond SOUTH\'s 3-month horizon the driver is neutral, so the model forecasts a normal month'}.` },
      ]);
      return;
    }
    if (!lab) { el.innerHTML = ''; return; }
    const ft = featureTable(key, o);
    el.innerHTML = cards([
      { color: C.teal, title: 'Your feature set', body: `<b>${ft.names.length}</b> columns · backtest WMAPE <b>${pct(lab.wmape)}</b> over all 30 series (KIDS-BIKE: ${pct(lab.kidsWmape)}).` },
      { color: C.slate, title: 'No business drivers', body: base ? `Lags, windows and calendar only: <b>${pct(base.wmape)}</b> (KIDS-BIKE: ${pct(base.kidsWmape)}).` : '…' },
      { color: C.pink, title: `${key}, backtest months`, body: lab.forecasts[key].map((v, i) => `${PANEL.labels[CUT + i].split(' ')[0]} ${fmt(v, 0)}/${fmt(lab.actual[key][i])}`).join(' · ') + ' <span style="color:var(--text3)">(forecast/actual)</span>' },
    ]);
  }

  function status() {
    const st = $('#dr-status');
    if (view === 'features' && hoverRow >= 0 && tableGeo && hoverRow < tableGeo.n) {
      const n = tableGeo.ft.names[hoverRow];
      st.textContent = `${n} — bucket: ${bucketOf(n)} · ${describe(n)}`; return;
    }
    if (view === 'features' ? !lab : !mkt) { st.textContent = 'training… (six direct models on 30 series)'; return; }
    st.textContent = 'Hover a feature name for what it means · hover the chart for values';
    if (hover != null && geo) {
      if (view === 'features') {
        const from = CUT - 18, t = from + hover, s = PANEL.series.find(x => x.id === key);
        st.textContent = `${PANEL.labels[t]} · actual ${fmt(s.history[t])}${hover >= 18 ? ` · forecast ${fmt(lab.forecasts[key][hover - 18], 1)}${base ? ` · no drivers ${fmt(base.forecasts[key][hover - 18], 1)}` : ''}` : ''}${s.drivers.promo[t] ? ' · PROMO' : ''}`;
      } else if (hover >= 12) {
        const m = hover - 12;
        st.textContent = `${PANEL.labels[PANEL.history + m]} · N1 ${fmt(mkt.forecasts['KIDS-BIKE@N1'][m], 1)} · S1 ${fmt(mkt.forecasts['KIDS-BIKE@S1'][m], 1)}`;
      }
    }
  }

  function load() {
    const my = ++req;
    syncButtons();
    if (view === 'features') {
      lab = null; draw(); ledger(); status();
      const none = { ...o, promo: false, price: false, holiday: false };
      Promise.all([getLab(o), getLab(none)]).then(([a, b]) => { if (!alive || my !== req) return; lab = a; base = b; draw(); ledger(); status(); });
    } else {
      mkt = null; draw(); ledger(); status();
      getMarket(longSouth).then(r => { if (!alive || my !== req) return; mkt = r; draw(); ledger(); status(); });
    }
  }

  for (const t of TOGGLES) $(`#dr-t-${t.key}`).addEventListener('click', () => { o[t.key] = !o[t.key]; if (view !== 'features') { view = 'features'; $('#dr-view').value = 'features'; } load(); });
  $('#dr-enc').addEventListener('change', e => { o.encoding = e.target.value; load(); });
  $('#dr-series').addEventListener('change', e => { key = e.target.value; draw(); ledger(); status(); });
  $('#dr-view').addEventListener('change', e => { view = e.target.value; hover = null; load(); });
  $('#dr-south').addEventListener('click', () => { longSouth = !longSouth; view = 'market'; $('#dr-view').value = 'market'; load(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    hoverRow = tableGeo && p.y >= tableGeo.y0 - tableGeo.rh / 2 && p.y < tableGeo.y0 + tableGeo.n * tableGeo.rh - tableGeo.rh / 2 ? Math.round((p.y - tableGeo.y0) / tableGeo.rh) : -1;
    hover = geo && p.y > geo.top ? geo.tAt(p.x) : null;
    draw(); status();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; hoverRow = -1; draw(); status(); });
  load();

  const labs = { all: ALL_ON, noPromo: { ...ALL_ON, promo: false }, none: { ...ALL_ON, promo: false, price: false, holiday: false }, flag: { ...ALL_ON, encoding: 'flag' }, tri: { ...ALL_ON, encoding: 'triangular' } };
  Promise.all([...Object.values(labs).map(getLab), getMarket(false), getMarket(true)]).then(rs => {
    if (!alive) return;
    const L = Object.fromEntries(Object.keys(labs).map((k, i) => [k, rs[i]]));
    container.querySelector('#dr-feat').innerHTML = featTab(FACTS(L, { base: rs[5], long: rs[6] }));
  });
  return () => { alive = false; };
}

function describe(n) {
  if (/^lag_\d+$/.test(n)) return `demand ${n.slice(4)} month(s) before the target month`;
  if (n.startsWith('window_')) { const [, w, , h] = n.split('_'); return `mean of the ${w} months ending ${h} month(s) before the target`; }
  if (n === 'month_of_year') return 'calendar month of the target (1–12)';
  if (n === 'trend') return 'time index — lets the model follow growth';
  if (n === 'promo') return '1 if a promotion is planned in the target month';
  if (n === 'price') return 'selling price in the target month (discounted during promotions)';
  if (n === 'is_holiday') return 'single flag: any holiday in the target month';
  if (n.endsWith('_tri')) return 'triangular weight: 1 in the event month, ½ one month before or after';
  if (n.includes('_lead')) return 'the event is one month after the target month (run-up effect)';
  if (n.includes('_lag')) return 'the event was one month before the target month (after-effect)';
  if (n.startsWith('holiday_')) return 'one-hot: this holiday falls in the target month';
  return '';
}

function featTab(f) {
  const row = obj => Object.entries(obj).map(([k, v]) => `${k} = ${fmt(v, 2)}`).join(', ');
  return scroll(
    section('The four feature families', 'CML\'s pre-processing generates the first three automatically; drivers come from your data.',
      table(['Family', 'Examples (o9-style names)', 'What it captures', 'Rule'], [
        ['Lags', '<code>lag_1</code>, <code>lag_2</code>, <code>lag_12</code> (monthly) / <code>lag_52</code> (weekly)', 'Recent level, momentum, last year\'s same period', 'A step-h model may only use lags ≥ h'],
        ['Rolling windows', '<code>window_3_lag_1_mean</code>, <code>window_7_lag_1_mean</code>', 'A steadier recent level; less sensitive to one odd period', 'Window ends at lag h for a step-h model'],
        ['Date features', '<code>month_of_year</code>, <code>week_of_year</code>, week of month, trend index', 'Calendar seasonality and growth', 'Always known for the future'],
        ['Drivers', 'promo, discount %, price, holiday type, marketing spend, weather, attributes', 'Causes of demand beyond its own history', 'Needs a value for every future period — planned or neutral'],
      ])) +
    section('Measured on the panel', `Direct strategy, backtest ${PANEL.labels[CUT]}–${PANEL.labels[CUT + H - 1]}, WMAPE over 30 series.`,
      cards([
        { color: C.teal, title: 'All drivers', body: `<b>${pct(f.all)}</b> with promotion, price and holiday (one-hot) on.` },
        { color: C.pink, title: 'Without promotion', body: `<b>${pct(f.noPromo)}</b>. KIDS-BIKE @ N1 in ${f.promoMonth} (a promoted month, actual ${fmt(f.promoActual)}): forecast <b>${fmt(f.promoWith, 1)}</b> with the promo column, ${fmt(f.promoWithout, 1)} without.` },
        { color: C.slate, title: 'No business drivers', body: `<b>${pct(f.none)}</b> from lags, windows and calendar alone.` },
        { color: C.green, title: 'Holiday encoding', body: `Single flag ${pct(f.flag)}, one-hot ${pct(f.all)}, triangular ${pct(f.tri)} — nearly identical here, because the fixed-date Christmas peak is already in <code>lag_12</code>. Promotions move every year; they are where the driver pays.` },
      ])) +
    section('Encoding a categorical driver', `Holiday type for KIDS-BIKE @ N1, computed by the engine's encodeCategorical (lead/lag of one month).`,
      table(['Encoding', 'Columns', 'December Y4', 'Effect the model can learn'], [
        ['Single flag', String(f.encCols.flag), '<code>is_holiday = 1</code>', 'Every holiday the same'],
        ['One-hot + lead/lag', String(f.encCols.onehot), `<code>${row(f.decOnehot)}</code>`, 'A separate effect per holiday, and before / after it'],
        ['Triangular', String(f.encCols.triangular), `November: <code>${row(f.novTri)}</code>`, 'A run-up and after-effect ramp, one column per holiday'],
      ]) + prose('<p>The construction above is this tool\'s interpretation: the Guide names one-hot and triangular encoding for categorical drivers (the "ML Driver Lead Lag Method", with configurable lead and lag) but gives no formula. The point it makes is the important one: without encoding, a model treats every category of a driver as equivalent, although events differ widely in impact.</p>')) +
    section('Driver control by market', 'One iteration per region, each with the drivers it can trust.',
      table(['Market', 'Model features from drivers', 'Excluded / neutralised'], [
        ['NORTH', f.northFeatures.filter(n => ['promo', 'price'].includes(n) || n.startsWith('holiday')).join(', '), 'nothing excluded'],
        ['SOUTH', f.southFeatures.filter(n => ['promo', 'price'].includes(n) || n.startsWith('holiday')).join(', '), f.southLog.map(l => (l.action === 'excluded' ? `${l.driver}: excluded (${l.reason})` : `${l.driver}: neutral from ${l.from}`)).join('; ')],
      ]) + prose(`<p>KIDS-BIKE @ S1 has a promotion planned for ${f.southPromoMonth} (month ${f.southStep}). With SOUTH's 3-month promo horizon the model sees no promotion there and forecasts <b>${fmt(f.southShort, 1)}</b>; with a 12-month plan it forecasts <b>${fmt(f.southLong, 1)}</b>. Neutral is the honest choice when the plan is unknown — but it also means the forecast will jump once the promotion enters the known window.</p>`)) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['More features are always better.', 'Features without signal add noise and runtime; drivers without reliable future values add risk.'],
        ['A driver can be used if it is in the history.', 'It also needs values for every future period the model forecasts — planned, or set to neutral.'],
        ['Recent lags are the most valuable features.', 'They are, for step 1; far horizons can only use old lags, so windows, calendar and drivers carry them.'],
        ['Holiday flags handle every event.', 'A single flag gives every event the same effect; encode categories (one-hot / triangular) to separate them.'],
      ]))
  );
}

function o9Tab() {
  return scroll(
    section('How drivers are configured (paraphrased from the Guide)', 'All per forecast iteration, in the forecast-engine setup.',
      table(['Setting', 'What it does'], [
        ['Driver aggregation / disaggregation', 'How a driver is brought from its own level to the forecast level, grain by grain — e.g. a daily, regional holiday aggregated over time to weeks and disaggregated over locations. Works only within one hierarchy.'],
        ['Categorical flag and null handling', 'Mark a driver as categorical so it is encoded; choose how missing values are treated.'],
        ['Add / remove driver details', 'Drivers are grouped under a driver type (external, holiday, weather, promo, marketing, price, or a custom type) and can be added or removed from the UI — they must still be wired into the plugin inputs and script.'],
        ['ML driver setup', 'Which drivers each iteration uses, and the lead/lag method (triangular in the documented release) with a lead (default 3) and lag (default 2) in buckets.'],
        ['ML driver control tables', 'Different driver sets per iteration — e.g. per market, when markets know drivers for different horizons or lack some drivers entirely.'],
      ])) +
    section('The driver-availability problem', 'A pattern the Guide describes with two markets; here with our regions.',
      cards([
        { color: C.green, title: 'Holidays', body: 'Known for years ahead in every market — always usable.' },
        { color: C.pink, title: 'Promotions', body: 'Planned six months ahead in one market, three in the other. Beyond that, the honest value is "no promotion".' },
        { color: C.amber, title: 'Price / marketing spend', body: 'Available in one market only — the other market\'s model must not expect it.' },
        { color: C.blue, title: 'The fix', body: 'One iteration per market, each with its own driver set and horizon, configured in the driver control tables.' },
      ])) +
    section('The ML driver hierarchy and default catalogue', 'Every driver sits in a three-level hierarchy: ML Driver → ML Driver L1 (its group, used for importance buckets) → ML Driver L2 (the decomposition component). Paraphrased from the Guide\'s default list.',
      table(['L2 (component)', 'L1 (group)', 'Default drivers'], [
        ['Baseline', 'Item / location / channel / account / region / demand-domain / PnL attributes', 'Hierarchy levels such as Item L1–L6, reporting location, location region and country, channel L1–L2, account and region L1–L4'],
        ['Baseline', 'Segmentation', 'Item class, ML demand class, ML item class, ML item volume segment, volume segment; also <b>history length</b> and <b>zero count</b>'],
        ['Baseline', 'Seasonality · Trend', 'Seasonality; trend'],
        ['Promo', 'Promo', '<b>Discount %</b>, <b>standard price</b>, <b>promotional price</b>, <b>promo days</b>, <b>promo distribution coverage</b>, <b>display</b>, <b>feature</b>, <b>bundle</b>, <b>TPR</b> (temporary price reduction)'],
        ['Marketing', 'Marketing', 'Marketing spend, reach, medium'],
        ['Holiday', 'Holiday', 'Holiday type; is-holiday flag'],
        ['Weather', 'Weather', 'Temperature; precipitation'],
        ['Price', 'Price', 'Unit price by day'],
      ]) +
      cards([
        { color: C.teal, title: 'Catalogue upload', body: 'Driver importance needs the <b>DimMLDriver</b> dimension file loaded into the tenant (it ships with the starter / training datasets). If you add a driver category other than holiday, promo or external drivers, its name must be added to that base file and the file re-uploaded.' },
        { color: C.pink, title: 'Promo mechanics CML can ingest', body: 'The default promo group separates <em>depth</em> (discount %, promo vs standard price, TPR), <em>duration</em> (promo days), <em>reach</em> (distribution coverage) and <em>in-store support</em> (display, feature, bundle) — so a front-of-store display and a plain price cut can carry different effects.' },
        { color: C.amber, title: 'Why it matters for reporting', body: 'Importance is averaged within an L1 group (planners see "Holiday 20%" rather than two holiday columns); decomposition is reported by L2, which is why attributes, seasonality and trend all land in Baseline. See <a href="#dp-explainability">Feature Importance & SHAP</a>.' },
      ])) +
    section('Interview angle', '', prose('<p>Walk through the families (lags, windows, dates, drivers), state the two rules (lags ≥ h; drivers known in the future), explain encoding with a concrete example, and finish with driver control tables for markets with different driver availability.</p>'))
  );
}
