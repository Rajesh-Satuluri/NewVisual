// dp/cml-slicing.js — Slicing & the Slice Recommender (ML Forecasting).
// Canvas: the slice recommender (sim/dp/ml/slicing.js recommendSlices) ranks
// the panel's attributes with its supporting statistics; below, a multi-origin
// backtest (globalVsSliced) compares one global model with one model per slice
// for the attribute you pick, overall and slice by slice. Backtests run after
// paint and are cached per attribute.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawGroupedBars, drawLegend, canvasPoint, DPV, fmt, pct } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { recommendSlices, globalVsSliced, documentedSliceRanking, sliceScoreComponents } from '../../sim/dp/ml/slicing.js';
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
    docRanking: DOC.map(r => r.label), docTie: Math.abs(DOC_BY.item.composite - DOC_BY.store.composite) < 1e-9,
    docItem: DOC_BY.item.composite, docStore: DOC_BY.store.composite,
    example: { sizes: EX_SIZES, ...EX },
  };
}

export const IQ = [
  { q: 'Why would you slice the data and train separate ML models instead of one global model?',
    a: `<p><strong>A global model learns one set of relationships across every series. If parts of the business behave differently, one model has to average them. Slicing trains a model per group so each can specialise, while still cross-learning among similar series. The cost is less data per model, so the choice has to be backtested.</strong></p>
<ul>
<li><strong>Why slice (DP Product Guide):</strong> segments can have different buying characteristics (the Guide's examples: shirts vs boots, e-commerce vs physical stores) and different levels of noise, so a single model may not be optimal.</li>
<li><strong>Cross-learning within a slice (from the Guide):</strong> a slice of similar series learns together, for example an upward trend for a newly opened store applied to the other items in that store. Similar patterns should be grouped.</li>
<li><strong>The cost:</strong> each slice has less data, so too fine a slicing raises variance; more models also mean more runtime and maintenance.</li>
</ul>
<p><strong>Example (this module: backtest at three origins, six months each, 30 series):</strong></p>
<table>
<tr><th>Slicing</th><th>Models</th><th>WMAPE</th><th>vs global</th></tr>
<tr><td>None (global)</td><td>1</td><td>15.1%</td><td>—</td></tr>
<tr><td>By item</td><td>5</td><td>13.7%</td><td>−1.5 pts</td></tr>
<tr><td>By region</td><td>2</td><td>16.5%</td><td>+1.4 pts</td></tr>
<tr><td>By store</td><td>6</td><td>19.0%</td><td>+3.8 pts</td></tr>
</table>
<p>Items respond very differently to promotions, so slicing by item helps (KIDS-BIKE alone goes from 17.4% to 11.0%). Regions and stores do not differ enough to make up for the lost data.</p>
<p><strong>Key takeaway:</strong> slicing chooses who learns from whom; backtest global against sliced.</p>`,
    tip: 'Say "cross-learning within similar series": that is the reason global models work at all, and slicing is about choosing who learns from whom.' },
  { q: 'What does o9\'s Slice Recommender do, and what would you still check yourself?',
    a: `<p><strong>The DP Product Guide describes it as a tool that analyses master and transaction data and returns a ranked list of recommended slicing attributes, with supporting statistics, as a starting point for CML slicing. The top-ranked combination automatically populates the CML Slice Level. Because its score is about slice sizes, a backtest is still needed to prove the slicing forecasts better.</strong></p>
<ul>
<li><strong>What it scores:</strong> slice-size statistics: Median Balance, IQR Score, Shape Penalty, Imbalance Penalty and Slice Count Penalty, combined with fixed weights and rescaled to 1–99.</li>
<li><strong>Set-up:</strong> attributes that must be included are set in an Attribute Inclusion pivot; a planner can override the result in the CML Planner Slice Level before running the ML forecast.</li>
<li><strong>Documented limits:</strong> fixed scoring weights, no pattern-aware slicing (such as seasonal or trend patterns), and no use of driver data to explain slice behaviour.</li>
</ul>
<p><strong>What I would still check:</strong></p>
<ul>
<li><strong>A backtest:</strong> global against sliced, at several origins, with error per slice.</li>
<li><strong>Slice sizes:</strong> no slice too small to train on.</li>
<li><strong>Behaviour:</strong> do the slices actually differ in seasonality or driver response?</li>
</ul>
<p><strong>Example (this module):</strong> even when slicing by item wins overall, the spare part on its own model scores <strong>79.5%</strong> against <strong>73.4%</strong> in the global model: six intermittent series are a thin training set.</p>
<p><strong>Key takeaway:</strong> statistically tidy slices (what the recommender scores) are not the same as slices that forecast better (what a backtest proves).</p>`,
    tip: 'Distinguish "statistically tidy slices" (what a recommender scores) from "slices that forecast better" (what a backtest proves).' },
  { q: 'How does the Slice Recommender score a candidate slicing, and what can that score not tell you?',
    a: `<p><strong>It describes the slicing by the sizes of its slices and computes five components, each with a fixed weight. The weighted composite is rescaled to 1–99 with a MinMax scaler and ranked. It cannot tell you whether the slices behave differently, because it looks at sizes, not patterns or drivers.</strong></p>
<table>
<tr><th>Component</th><th>Formula (DP Product Guide)</th><th>Better when</th></tr>
<tr><td>Median Balance</td><td>median ÷ mean slice size</td><td>Closer to 1</td></tr>
<tr><td>IQR Score</td><td>IQR ÷ mean</td><td>Lower</td></tr>
<tr><td>Shape Penalty</td><td>0.7 × skew + 0.3 × kurtosis + max ÷ mean</td><td>Lower</td></tr>
<tr><td>Imbalance Penalty</td><td>max ÷ total + max ÷ mean, the second term doubled if the largest slice exceeds 45,000</td><td>Lower</td></tr>
<tr><td>Slice Count Penalty</td><td>slices ÷ intersections</td><td>Lower</td></tr>
</table>
<p><strong>Worked example (this module: 5 slices of 18, 6, 3, 2 and 1 series, 30 intersections, mean 6):</strong> Median Balance 3 ÷ 6 = <strong>0.5</strong>; IQR Score <strong>0.67</strong>; Shape Penalty <strong>3.84</strong>; Imbalance Penalty 18 ÷ 30 + 18 ÷ 6 = <strong>3.6</strong>; Slice Count Penalty 5 ÷ 30 = <strong>0.17</strong>.</p>
<p><strong>What the score cannot tell you (this module's panel):</strong> scored this way, slicing by item and slicing by store get exactly the same composite, because their slice sizes are alike. The backtest separates them sharply: by item improves WMAPE by 1.5 points, by store worsens it by 3.8.</p>
<p><strong>Key takeaway:</strong> use the score to shortlist healthy, runnable slicings, and a backtest to pick the accurate one.</p>`,
    tip: 'Naming even two components with their direction, plus "rescaled 1–99", shows you have read past the summary.' },
  { q: 'Slicing by store made the forecast worse. Why might that happen?',
    a: `<p><strong>Each store model sees only that store's few series, so it has much less data, and if stores behave alike there was nothing to specialise on. The model loses the cross-learning from other stores and gains nothing, so variance rises and accuracy falls.</strong></p>
<ul>
<li><strong>Less data per model:</strong> every slice is trained on a fraction of the history.</li>
<li><strong>No real difference:</strong> if stores share seasonality and promotion response, specialising adds nothing.</li>
<li><strong>Lost cross-learning:</strong> the global model learned from every store at once.</li>
<li><strong>Bias–variance:</strong> slicing lowers bias only if the slices really differ, and always raises variance.</li>
</ul>
<p><strong>Example (this module):</strong> stores within a region behave alike (this module's own behaviour-based scoring, separate from o9's size-based one, rates store at only <strong>0.037</strong>), and each store model sees only 5 series. Slicing by store scores <strong>19.0%</strong> against <strong>15.1%</strong> for the global model; slicing by item, where promotion response really varies, scores <strong>13.7%</strong>.</p>
<p><strong>Key takeaway:</strong> slice on the attribute that explains real differences in behaviour, and keep slices large enough to train on.</p>`,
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

/** Documented slice-size scoring (Guide formulas) — worked example and the panel's candidates. Tested. */
export const EX_SIZES = [18, 6, 3, 2, 1];
export const EX = sliceScoreComponents(EX_SIZES);
export const DOC = documentedSliceRanking(PANEL.series);
const DOC_BY = Object.fromEntries(DOC.map(r => [r.label, r]));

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
    section('The Slice Recommender', 'Automates the manual, trial-and-error search for slicing attributes (paraphrased from the Guide).',
      cards([
        { color: C.teal, title: 'What it does', body: 'Analyses master and transaction data and returns a <b>ranked list</b> of attributes or attribute combinations with supporting statistics, as a starting point for CML slicing.' },
        { color: C.amber, title: 'Why it matters', body: 'Saves data-science time, avoids slicings that blow up runtime, warns before running an unsliced model on a huge scope, and makes the supporting statistics consistent across projects.' },
        { color: C.red, title: 'Known limits', body: 'Fixed scoring weights (user-configurable weights are named as future scope); not aware of temporal patterns (seasonality, trend, lifecycle); does not use driver data to explain slice behaviour.' },
      ])) +
    section('How it scores — the five documented components', 'Each candidate slicing is described by the sizes of its slices. The Guide gives a formula for each component (restated here in our notation; "count" = size of a slice).',
      table(['Component', 'Formula (Guide)', 'What it measures', 'Ideal'], [
        ['Median Balance', 'median count ÷ mean count', 'How evenly the data is spread over the slices', 'Close to 1'],
        ['IQR Score', 'IQR of counts ÷ mean count', 'Spread of slice sizes', 'Lower'],
        ['Shape Penalty', '0.7 × skew + 0.3 × kurtosis + max ÷ mean', 'Skewed or peaked size distributions', 'Lower'],
        ['Imbalance Penalty', 'max ÷ total + (max ÷ mean) × (2 if max &gt; 45,000, else 1)', 'One dominant slice — globally (vs all data) and locally (vs the average slice); very large slices are penalised double', 'Lower'],
        ['Slice Count Penalty', 'number of slices ÷ number of intersections', 'Too many small or fragmented slices', 'Lower'],
      ]) + prose('<p><b>Then:</b> each component carries a weight; the weighted sum is the composite score; composite scores are rescaled with a MinMax scaler to <b>1–99</b> so that different attribute combinations and datasets can be compared; slices are ranked, highest first. The weights themselves are not published.</p>') +
      prose(`<p><b>Worked example</b> (invented sizes): an attribute that splits 30 intersections into slices of ${EX_SIZES.join(', ')}. Mean 6, median 3 → Median Balance <b>${fmt(EX.medianBalance, 2)}</b>. Q1 = 2, Q3 = 6 → IQR Score 4 ÷ 6 = <b>${fmt(EX.iqrScore, 2)}</b>. Skew ${fmt(EX.skew, 2)}, excess kurtosis ${fmt(EX.kurt, 2)} → Shape Penalty 0.7 × ${fmt(EX.skew, 2)} + 0.3 × (${fmt(EX.kurt, 2)}) + 18 ÷ 6 = <b>${fmt(EX.shapePenalty, 2)}</b>. Imbalance 18 ÷ 30 + 18 ÷ 6 = <b>${fmt(EX.imbalancePenalty, 2)}</b> (no ×2: the largest slice is far below 45,000). Slice Count 5 ÷ 30 = <b>${fmt(EX.sliceCountPenalty, 3)}</b>. The Guide does not say which skewness / kurtosis variant it uses; we use population skewness and excess kurtosis.</p>`)) +
    section('The workflow in o9', 'Paraphrased; all in the Demand Analyst system-forecast set-up.',
      table(['Step', 'What happens'], [
        ['1. Attribute Inclusion', 'In a pivot, choose the dimension attributes that must be part of every recommendation (forced attributes), and save.'],
        ['2. Generate Slice Ranking', 'The recommender scores the candidate combinations. The <b>CML Slice Level</b> is filled automatically with the first-ranked combination.'],
        ['3. Apply Slice Level', 'Apply the chosen ranking row as the slice level for the iteration.'],
        ['4. Review and run', 'A planner can overwrite the combination in the <b>CML Planner Slice Level</b>; when the ML forecast runs, the CML Slice Level is aligned to that planner value.'],
      ])) +
    section('How this tool\'s recommender differs', 'The canvas does not use o9\'s scoring — and on this panel o9\'s components would hardly help.',
      prose(`<p><b>On the canvas</b> (<code>recommendSlices</code>): attributes are ranked by how much of the series-to-series difference in <b>seasonal shape</b> and <b>promo response</b> they explain (adjusted η², penalising extra slices), with a minimum-slice-size check. That deliberately looks at behaviour — exactly what the Guide lists as a limitation of o9's recommender (not pattern-aware, no driver data).</p>
        <p><b>o9's documented components</b> look only at <em>slice sizes</em>. Our panel is perfectly balanced — every slicing gives equal-sized slices — so Median Balance is 1, IQR and skew are 0 for every candidate, and only "max ÷ total" and "slices ÷ intersections" differ. With equal weights (our assumption) the 1–99 ranking would be:</p>`) +
      table(['Candidate', 'Slices', 'Imbalance', 'Slice count', 'Composite (equal weights)', 'Rescaled 1–99'],
        DOC.map(r => [r.label, String(r.slices), fmt(r.imbalancePenalty, 3), fmt(r.sliceCountPenalty, 3), fmt(r.composite, 3), fmt(r.scaled, 0)])) +
      prose(`<p>Item and store tie (${fmt(DOC_BY.item.composite, 3)} each): a size-only score cannot see that items respond very differently to promotions while stores behave alike — yet the backtest on the first tab shows item slicing helping and store slicing hurting. That is why both views matter: size statistics guard runtime and slice health; behaviour and a backtest decide accuracy. Treat our numbers as an illustration, not as o9's output.</p>`)) +
    section('Interview angle', '', prose('<p>Good answer shape: <b>why</b> slice (heterogeneous behaviour), <b>cost</b> (data per slice, runtime), <b>how</b> to choose (recommender to shortlist, multi-origin backtest to decide, check minimum slice size), and <b>side effect</b> (driver importance is per slice — all series in a slice share one importance profile).</p>'))
  );
}
