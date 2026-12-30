// dp/cml-slicing.js — Slicing & the Slice Recommender (ML Forecasting).
// Canvas: the slice recommender (sim/dp/ml/slicing.js recommendSlices) ranks
// the panel's attributes with its supporting statistics; below, a multi-origin
// backtest (globalVsSliced) compares one global model with one model per slice
// for the attribute you pick, overall and slice by slice. Backtests run after
// paint and are cached per attribute.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { recommendSlices, globalVsSliced } from '../../sim/dp/ml/slicing.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, later } from './shared.js';

export const ATTRS = ['item', 'region', 'store'];
const ATTR_LABEL = { item: 'Item', region: 'Region', store: 'Store' };
const getGvs = attr => later(`g6-slice|${attr}`, () => globalVsSliced(PANEL.series, attr));

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS(gvs = Object.fromEntries(ATTRS.map(a => [a, globalVsSliced(PANEL.series, a)]))) {
  const rec = recommendSlices(PANEL.series);
  const by = Object.fromEntries(rec.map(r => [r.attr, r]));
  const strict = recommendSlices(PANEL.series, ATTRS, { minSeriesPerSlice: 6 });
  return {
    ranking: rec.map(r => r.attr),
    itemPromo: by.item.promoResponseExplained, itemSeason: by.item.seasonalityExplained,
    regionSeason: by.region.seasonalityExplained, storeScore: by.store.score,
    strictIneligible: strict.filter(r => !r.eligible).map(r => r.attr),
    global: gvs.item.global.wmape,
    sliced: Object.fromEntries(ATTRS.map(a => [a, gvs[a].sliced.wmape])),
    gain: Object.fromEntries(ATTRS.map(a => [a, gvs[a].gain])),
    spareSliced: gvs.item.sliced.bySlice['SPARE-PART'], spareGlobal: gvs.item.global.bySlice['SPARE-PART'],
    kidsSliced: gvs.item.sliced.bySlice['KIDS-BIKE'], kidsGlobal: gvs.item.global.bySlice['KIDS-BIKE'],
    cuts: gvs.item.cuts.map(c => PANEL.labels[c]),
  };
}

export const IQ = [
  { q: 'Why would you slice the data and train separate ML models instead of one global model?',
    a: 'A global model learns one set of relationships across every series. If parts of the business behave differently — different seasonality, different promo response, different price elasticity (stores vs e-commerce, bikes vs parts) — one model has to average them, and it may fit none of them well. Training one model per <strong>slice</strong> lets each model specialise and cross-learn only among similar series (a new store\'s ramp-up transfers to other items in that store). The cost: each slice has less data, so too fine a slicing raises variance, and more models mean more runtime and maintenance. The right answer is found by backtesting global vs sliced, not by intuition.',
    tip: 'Say "cross-learning within similar series" — that is the reason global models work at all, and slicing is about choosing who learns from whom.' },
  { q: 'What does o9\'s Slice Recommender do, and what would you still check yourself?',
    a: 'It analyses master and transaction data and returns a <strong>ranked list of candidate slicing attributes</strong> (or combinations) with supporting statistics, and the top-ranked one can populate the CML slice level as a starting point. Its documented scoring rewards balanced slices and penalises skewed, fragmented or oversized slices, and its known limits include fixed weights and no awareness of seasonal or lifecycle patterns or driver data. So I would still validate the recommendation with a backtest — global vs sliced, several origins, error per slice — and check that no slice is too small to train on.',
    tip: 'Distinguish "statistically tidy slices" (what a recommender scores) from "slices that forecast better" (what a backtest proves).' },
  { q: 'Slicing by store made the forecast worse. Why might that happen?',
    a: 'Each store model only sees that store\'s handful of series, so it has far less data — and if the stores behave alike (same seasonality, same promo response), there was nothing to specialise on. The model loses the cross-learning from other stores and gains nothing, so variance goes up and accuracy goes down. Slice on the attribute that explains real differences in behaviour (here: item, where promo response varies a lot), and keep slices large enough.',
    tip: 'Name the bias–variance trade-off explicitly: slicing lowers bias only if the slices really differ, and always raises variance.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Slicing & Slice Recommender',
    subtitle: 'One ML model for every series is rarely optimal when parts of the business behave differently — but every slice you carve out has less data to learn from. The Slice Recommender proposes candidate attributes; a backtest decides.',
    tabs: [
      { id: 'live', label: '🍰 Global vs sliced' },
      { id: 'why', label: '⚖️ Why slice — and the trade-off', content: '<div id="sl-why">' + prose('<p>Backtesting global and sliced models…</p>') + '</div>' },
      { id: 'o9', label: '🧭 Slice Recommender in o9', content: o9Tab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'sl', height: 500,
    caption: 'Top: the slice recommender\'s ranked list for the 30-series panel — each attribute\'s score is the share of series-to-series differences in <span style="color:#38BDF8">seasonal shape</span> and <span style="color:#F472B6">promo response</span> it explains (adjusted for the number of slices); greyed rows have a slice too small to train on. Bottom: a backtest over three forecast origins — <b>one global model</b> vs <b>one model per slice</b> of the attribute you pick, overall and per slice (lower is better).',
    controls: select('sl-attr', 'Slice by', ATTRS.map(a => ({ value: a, label: ATTR_LABEL[a] })), 'item') + slider('sl-min', 'Min series per slice', 2, 8, 1, 4),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The recommender looks at the data, not at forecasts: items differ strongly in how they respond to promotions (KIDS-BIKE most, SPARE-PART not at all), regions differ in seasonal shape, and stores within a region behave alike. Raise <b>min series per slice</b> and attributes with small slices become ineligible.</p>
    <p>The bars are the proof. Each origin trains the models on history up to that month and forecasts six months; slicing pays only when the gain from specialising beats the loss of data. Interview angle: the recommender narrows the search; validation picks the slicing.</p>`);

  const canvas = tab.querySelector('#sl-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let attr = 'item', minS = 4, gvs = null, alive = true, hoverRow = -1, req = 0, barGeo = null, hoverBar = -1;

  function drawRanking(rec) {
    const x0 = 150, w = 380, y0 = 40, rh = 40;
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Rank · attribute', 20, 26); ctx.fillText('Score (seasonality ½ + promo response ½)', x0, 26); ctx.fillText('Supporting statistics', 560, 26);
    const max = Math.max(0.4, ...rec.map(r => r.score));
    rec.forEach((r, i) => {
      const y = y0 + i * rh, on = r.eligible;
      if (r.attr === attr || i === hoverRow) { ctx.fillStyle = 'rgba(56,189,248,0.08)'; ctx.fillRect(12, y - 4, 796, rh - 4); }
      ctx.globalAlpha = on ? 1 : 0.4;
      ctx.fillStyle = DPV.text; ctx.font = 'bold 12px system-ui';
      ctx.fillText(`${i + 1}. ${ATTR_LABEL[r.attr]}`, 20, y + 14);
      const ws = Math.max(0, r.seasonalityExplained) * 0.5 / max * w, wp = Math.max(0, r.promoResponseExplained) * 0.5 / max * w;
      ctx.fillStyle = C.blue; ctx.fillRect(x0, y + 6, ws, 16);
      ctx.fillStyle = C.pink; ctx.fillRect(x0 + ws, y + 6, wp, 16);
      ctx.fillStyle = DPV.text; ctx.font = '10px system-ui';
      ctx.fillText(on ? fmt(r.score, 3) : 'not eligible', x0 + ws + wp + 6, y + 14);
      ctx.fillStyle = DPV.muted; ctx.font = '10px system-ui';
      ctx.fillText(`${r.slices} slices · ≥ ${r.minSeriesPerSlice} series each · season ${fmt(r.seasonalityExplained, 2)} · promo ${fmt(r.promoResponseExplained, 2)}`, 560, y + 9);
      if (!on) { ctx.fillStyle = C.red; ctx.fillText(r.note, 560, y + 23); }
      ctx.globalAlpha = 1;
    });
    return { y0, rh };
  }

  let rankGeo = null;
  function draw() {
    clear(ctx);
    const rec = recommendSlices(PANEL.series, ATTRS, { minSeriesPerSlice: minS });
    rankGeo = { ...drawRanking(rec), rec };
    ctx.font = '10px system-ui'; ctx.fillStyle = DPV.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Backtest WMAPE — global model vs one model per ${ATTR_LABEL[attr].toLowerCase()} (3 origins × 6 months)`, 56, 196);
    drawLegend(ctx, 520, 192, [{ label: 'One global model', color: C.slate, kind: 'box' }, { label: `Per-${attr} models`, color: C.teal, kind: 'box' }]);
    if (!gvs) { ctx.fillStyle = DPV.text; ctx.font = '12px system-ui'; ctx.fillText(`training the global model and one model per ${attr}…`, 280, 330); barGeo = null; return; }
    const slices = Object.keys(gvs.sliced.bySlice);
    barGeo = drawGroupedBars(ctx, { x: 56, y: 214, w: 744, h: 250 }, {
      labels: ['ALL SERIES', ...slices],
      groups: [
        { label: 'Global', values: [gvs.global.wmape, ...slices.map(s => gvs.global.bySlice[s])], color: C.slate },
        { label: 'Sliced', values: [gvs.sliced.wmape, ...slices.map(s => gvs.sliced.bySlice[s])], color: C.teal },
      ],
      yMin: 0, yFmt: v => pct(v, 0),
    });
    // value labels on the overall pair
    const xs = 56 + barGeo.slot / 2;
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = DPV.text;
    ctx.fillText(`${pct(gvs.global.wmape)} → ${pct(gvs.sliced.wmape)}`, xs, Math.min(barGeo.yOf(gvs.global.wmape), barGeo.yOf(gvs.sliced.wmape)) - 6);
    if (hoverBar >= 0) {
      ctx.strokeStyle = 'rgba(226,232,240,0.35)'; ctx.strokeRect(56 + barGeo.slot * hoverBar + 2, 214, barGeo.slot - 4, 250);
    }
  }

  function ledger() {
    if (!gvs) { $('#sl-ledger').innerHTML = ''; return; }
    const better = gvs.gain > 0;
    const slices = Object.keys(gvs.sliced.bySlice);
    const won = slices.filter(s => gvs.sliced.bySlice[s] < gvs.global.bySlice[s]).length;
    $('#sl-ledger').innerHTML = cards([
      { color: C.slate, title: 'One global model', body: `<b>${pct(gvs.global.wmape)}</b> WMAPE · ${gvs.models.global} model per origin, trained on all 30 series.` },
      { color: C.teal, title: `One model per ${attr}`, body: `<b>${pct(gvs.sliced.wmape)}</b> WMAPE · ${gvs.models.sliced} models per origin, each on ${fmt(30 / gvs.models.sliced, 0)} series.` },
      { color: better ? C.green : C.red, title: better ? 'Slicing helps' : 'Slicing hurts', body: `${better ? '−' : '+'}${fmt(Math.abs(gvs.gain) * 100, 1)} WMAPE points overall; the sliced model wins in <b>${won} of ${slices.length}</b> slices.` },
    ]);
  }

  function status() {
    const st = $('#sl-status');
    if (!gvs) { st.textContent = 'training… (3 origins × (1 global + one model per slice))'; return; }
    const slices = ['ALL SERIES', ...Object.keys(gvs.sliced.bySlice)];
    if (hoverBar >= 0 && hoverBar < slices.length) {
      const s = slices[hoverBar];
      const g = hoverBar === 0 ? gvs.global.wmape : gvs.global.bySlice[s], v = hoverBar === 0 ? gvs.sliced.wmape : gvs.sliced.bySlice[s];
      st.textContent = `${s}: global ${pct(g)} · sliced ${pct(v)} · ${v < g ? 'sliced better' : 'global better'}`;
    } else st.textContent = 'Hover a bar pair for values · click a ranked attribute to backtest it';
  }

  function load() {
    const my = ++req;
    gvs = null; draw(); ledger(); status();
    getGvs(attr).then(r => { if (!alive || my !== req) return; gvs = r; draw(); ledger(); status(); });
  }

  $('#sl-attr').addEventListener('change', e => { attr = e.target.value; load(); });
  $('#sl-min').addEventListener('input', e => { minS = +e.target.value; $('#sl-min-val').textContent = minS; draw(); });
  canvas.addEventListener('mousemove', e => {
    const p = canvasPoint(canvas, e);
    hoverRow = rankGeo && p.y > rankGeo.y0 - 4 && p.y < rankGeo.y0 + 3 * rankGeo.rh ? Math.floor((p.y - rankGeo.y0 + 4) / rankGeo.rh) : -1;
    hoverBar = barGeo && p.y > 214 && p.y < 480 ? Math.floor((p.x - 56) / barGeo.slot) : -1;
    canvas.style.cursor = hoverRow >= 0 ? 'pointer' : 'default';
    draw(); status();
  });
  canvas.addEventListener('mouseleave', () => { hoverRow = -1; hoverBar = -1; draw(); status(); });
  canvas.addEventListener('click', () => {
    if (hoverRow < 0 || !rankGeo) return;
    const a = rankGeo.rec[hoverRow]?.attr;
    if (a && a !== attr) { attr = a; $('#sl-attr').value = a; load(); }
  });
  load();

  Promise.all(ATTRS.map(getGvs)).then(rs => {
    if (!alive) return;
    container.querySelector('#sl-why').innerHTML = whyTab(FACTS(Object.fromEntries(ATTRS.map((a, i) => [a, rs[i]]))));
  });
  return () => { alive = false; };
}

function whyTab(f) {
  return scroll(
    section('Why one model is not optimal for everything', 'A global model pools all series, which is its strength: short or noisy series borrow strength from the rest. It becomes a weakness when groups of series follow different rules.',
      cards([
        { color: C.blue, title: 'Different distributions', body: 'Low- and high-volume items, intermittent parts and fast movers have differently shaped demand. One loss function and one set of trees must compromise.' },
        { color: C.pink, title: 'Different driver effects', body: 'A promotion can double one product and do nothing for another; price elasticity differs between channels. A pooled model averages the effect.' },
        { color: C.amber, title: 'Different noise levels', body: 'Noisy slices can drown out the signal of clean ones — and vice versa, a model tuned on clean series under-reacts on noisy ones.' },
        { color: C.green, title: 'Better cross-learning', body: 'Within a slice of similar series, a pattern learnt on one (a new store\'s ramp-up) transfers to its neighbours (other items in that store).' },
      ])) +
    section('Measured on the panel', `Backtest at three origins (${f.cuts.join(', ')}), six months each, WMAPE over all 30 series.`,
      table(['Slicing', 'Models per origin', 'WMAPE', 'vs global', 'Why'], [
        ['None (global)', '1', pct(f.global), '—', 'Every series learns from every other.'],
        ['By item', '5', pct(f.sliced.item), `${f.gain.item > 0 ? '−' : '+'}${fmt(Math.abs(f.gain.item) * 100, 1)} pts`, `Items respond very differently to promotions (the recommender: ${fmt(f.itemPromo, 2)} of promo-response differences explained). KIDS-BIKE alone: ${pct(f.kidsGlobal)} → ${pct(f.kidsSliced)}.`],
        ['By region', '2', pct(f.sliced.region), `${f.gain.region > 0 ? '−' : '+'}${fmt(Math.abs(f.gain.region) * 100, 1)} pts`, `Regions differ in seasonal shape (${fmt(f.regionSeason, 2)} explained), but the global model already reads seasonality from each series\' own seasonal lag — so halving the data costs more than it gains.`],
        ['By store', '6', pct(f.sliced.store), `${f.gain.store > 0 ? '−' : '+'}${fmt(Math.abs(f.gain.store) * 100, 1)} pts`, `Stores within a region behave alike (score ${fmt(f.storeScore, 3)}); each model sees only 5 series.`],
      ]) + prose(`<p>Not every slice gains even when the slicing wins overall: SPARE-PART on its own model scores ${pct(f.spareSliced)} vs ${pct(f.spareGlobal)} in the global model — six intermittent series are a thin training set. That is the trade-off in one number.</p>`)) +
    section('The trade-off', '',
      table(['More slices', 'Fewer slices'], [
        ['Each model specialises (lower bias, if slices really differ)', 'Each model sees more data (lower variance)'],
        ['More models: runtime, memory, monitoring', 'One model to tune, explain and maintain'],
        ['Small slices overfit; tiny ones cannot train', 'Different behaviours averaged together'],
        ['Driver importance differs by slice (useful insight)', 'One importance profile for every series'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Finer slicing is always more accurate.', `Store slicing here: ${pct(f.sliced.store)} vs ${pct(f.global)} global. Less data per model can outweigh specialisation.`],
        ['If the recommender ranks it first, use it.', 'It is a starting point. A backtest with several origins decides — and on a small panel the verdict can depend on origin and strategy.'],
        ['Slices must be business hierarchies.', 'Any attribute that separates behaviour works: volume segment (A/B/C), demand class, channel, region.'],
        ['Slicing is a planner setting changed every cycle.', 'It is a one-time data-science configuration, reviewed occasionally (the Guide suggests every 6–12 months), not tuned in the weekly cycle.'],
      ]))
  );
}

function o9Tab() {
  return scroll(
    section('Where slicing lives in o9', 'CML trains one model per slice of the data; the slice level is a CML setup parameter per forecast iteration.',
      table(['Option family (paraphrased)', 'Examples']
        , [
          ['Unsliced', 'One model for all intersections'],
          ['Item / Location / Channel / Account / Region levels', 'Any hierarchy level, alone or combined'],
          ['Class segmentation', 'Classes from the statistical segmentation (e.g. AX, BY, NEW, DISC) — needs segmentation run first'],
          ['Volume segmentation', 'A / B / C volume segments — the Guide notes this has worked well because low- and high-volume items behave differently'],
        ]) + prose('<p>After changing the slice level the CML parameters must be refreshed (an action in the forecast-engine setup). The Guide recommends that data scientists change these settings in a test environment; they are one-time set-up with periodic review, not weekly planner levers.</p>')) +
    section('The Slice Recommender', 'Automates the manual, trial-and-error search for slicing attributes.',
      cards([
        { color: C.teal, title: 'What it does', body: 'Analyses master and transaction data and returns a <b>ranked list</b> of attributes or attribute combinations with supporting statistics. The first-ranked combination pre-fills the slice level; planners can apply it or choose another, then run the ML forecast.' },
        { color: C.blue, title: 'How it scores (documented)', body: 'A weighted composite of components that reward balanced slices and penalise skewed or peaked slice-size distributions, one dominant slice, and too many small fragments; scores are rescaled to a 1–99 range and ranked.' },
        { color: C.amber, title: 'Why it matters', body: 'Saves data-science time, avoids slicings that blow up runtime, warns before running an unsliced model on a huge scope, and makes the supporting statistics consistent across projects.' },
        { color: C.red, title: 'Known limits', body: 'Fixed scoring weights; not aware of temporal patterns (seasonality, trend, lifecycle); does not use driver data to explain slice behaviour.' },
      ])) +
    section('How this tool\'s recommender differs', '', prose('<p>The recommender on the canvas is a teaching simplification and deliberately looks at the thing o9 lists as a limitation: it ranks attributes by how much of the difference in <b>seasonal shape</b> and <b>promo response</b> between series they explain (adjusted η², penalising extra slices), and flags any slice with too few series. o9\'s exact statistics are not documented beyond the component list above, so treat our scores as an illustration of the idea, not as o9\'s numbers.</p>')) +
    section('Interview angle', '', prose('<p>Good answer shape: <b>why</b> slice (heterogeneous behaviour), <b>cost</b> (data per slice, runtime), <b>how</b> to choose (recommender to shortlist, multi-origin backtest to decide, check minimum slice size), and <b>side effect</b> (driver importance is per slice — all series in a slice share one importance profile).</p>'))
  );
}
