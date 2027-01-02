// dp/capability-map.js — Capability Map (o9 DP Platform).
// Canvas: every block and capability that the o9 DP Product Guide (R2025.04)
// lists in its contents, "Capability List by Forecasting Process Block",
// arranged in process lanes. Click a block to list its capabilities; click a
// capability to open the module of this tool that teaches the concept. The
// Guide's body documents only ML Advanced Forecasting (CML) in depth; every
// other block appears by name in the contents, and the map says so. The lane
// arrangement is ours: the Guide lists the blocks, it does not draw arrows
// between them. Where this tool's own engine implements the concept, the
// read-out quotes the live engine run (getRun()).
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, canvasPoint, DPV, pct } from '../../components/dp-viz.js';
import { DP_MODULES } from '../../components/dp-curriculum.js';
import { getRun, C, cards, table, section, prose, scroll, canvasBlock, explainer, select, button } from './shared.js';

export const LANES = [
  { id: 'data', label: 'Data & platform', color: C.blue },
  { id: 'forecast', label: 'System forecast', color: C.teal },
  { id: 'streams', label: 'Special demand streams', color: C.amber },
  { id: 'consensus', label: 'Consensus & execution', color: C.violet },
  { id: 'ref', label: 'Reference sections (not process blocks)', color: C.slate },
];

// The Guide's contents, block by block, in the Guide's own order. `teach` is
// the module of this tool that teaches the underlying concept (null where no
// module does); `engine` keys a live read-out from this tool's engine.
const cap = (n, teach = null, extra = {}) => ({ n, teach, ...extra });
export const BLOCKS = [
  { id: 'common', name: 'o9 Common', lane: 'data', doc: 'toc',
    note: 'Shared master data that every planning application reads.',
    caps: [cap('Master Data', 'dp-data-foundation', { engine: 'master' })] },
  { id: 'shared', name: 'o9 Shared', lane: 'data', doc: 'toc',
    note: 'Cross-application services: publishing scenarios, the status of incoming data, and orchestration of the batch process.',
    caps: [cap('Scenario Publishing', 'dp-data-foundation'), cap('Data Status', 'dp-data-foundation', { engine: 'status' }), cap('Process Orchestration', 'dp-data-foundation', { engine: 'trace' })] },
  { id: 'foundation', name: 'DP Foundation', lane: 'data', doc: 'toc',
    note: 'The demand-planning input data model and the realignment of history and forecast when the business changes.',
    caps: [cap('DP Input Data Model', 'dp-data-foundation', { engine: 'master' }), cap('History Realignment Fixed Level', 'dp-data-foundation', { short: 'History Realignment (fixed level)' }),
      cap('History Realignment Flexible Level', 'dp-data-foundation', { short: 'History Realignment (flexible level)' }), cap('Forecast Realignment', 'dp-data-foundation'),
      cap('Active Assortment', 'dp-data-foundation'), cap('Product Plan Changes', 'dp-data-foundation'), cap('Support of Delta Lake and Integration 3.0', null, { short: 'Delta Lake & Integration 3.0' })] },
  { id: 'stat', name: 'Basic ML / Stat Forecasting', lane: 'forecast', doc: 'toc',
    note: 'The statistical forecast pipeline: data review, cleansing, segmentation, rules, best fit, disaggregation and its diagnostics.',
    caps: [cap('History Start Date Selection', 'dp-data-exploration'), cap('Multi-Level and Multi-Horizon Forecasting', 'dp-multi-level', { short: 'Multi-Level & Multi-Horizon Forecasting', engine: 'levels' }),
      cap('Best Fit Frequency', 'dp-best-fit'), cap('Data Overview', 'dp-data-exploration'), cap('Exploratory Data Analysis', 'dp-data-exploration'), cap('Reason for Data Anomalies', 'dp-outliers'),
      cap('Offsetting of Input Stream in Iteration Framework', null, { short: 'Offsetting of Input Stream (iterations)' }), cap('Segmentation', 'dp-segmentation', { engine: 'segment' }), cap('Outlier Correction', 'dp-outliers', { engine: 'cleanse' }),
      cap('Assigning Rules for Rules-Based Statistical Forecast', 'dp-best-fit', { short: 'Rules for Rules-Based Stat Forecast', engine: 'rule' }), cap('Statistical Forecasting', 'dp-model-types', { engine: 'winners' }),
      cap('Disaggregation and Reconciliation', 'dp-disaggregation', { engine: 'disagg' }), cap('Flexible Window for Disaggregation Profiles', 'dp-disaggregation', { short: 'Flexible Window for Disagg. Profiles' }),
      cap('Analysis Cockpit'), cap('Stat Rule Evaluation', 'dp-best-fit'), cap('Violations Percentage by Volume'), cap('CoCC KPIs', 'dp-lag-accuracy'), cap('Forecast Reasonability', 'dp-collab-exceptions'),
      cap('Stat Process Summary Dashboard'), cap('Backtesting', 'dp-backtesting', { engine: 'backtest' }), cap('Interactive Statistical Forecasting'),
      cap('Integration of Active Assortments with Stat Forecast Workflows', 'dp-data-foundation', { short: 'Active Assortments in Stat Workflows' }), cap('Stat MG History Cleanup'),
      cap('Planning Cycle Dimension in Lag Model', 'dp-lag-accuracy', { engine: 'lag' }), cap('Single Action Button for Stat Workflow', 'dp-data-foundation', { short: 'Single Action Button for Stat Workflow' })] },
  { id: 'ml', name: 'ML Advanced Forecasting', lane: 'forecast', doc: 'body',
    note: 'Gradient-boosted-tree forecasting (CML) with drivers, decomposition and slicing — the one block the Guide documents in depth.',
    caps: [cap('ML Forecast using CML', 'dp-ml-basics'), cap('CML Driver Importance', 'dp-explainability'), cap('CML Forecast Decomposition', 'dp-explainability'), cap('Stepwise Decomposition', 'dp-explainability'),
      cap('Decomposition at Planning Level', 'dp-explainability'), cap('CML Hybrid Direct-Recursive', 'dp-cml-strategy'), cap('CML Feature Importance', 'dp-explainability'), cap('Slice Recommender', 'dp-cml-slicing'),
      cap('CML Memory Optimization'), cap('Advanced Feature Engineering (One-hot triangular)', 'dp-cml-drivers', { short: 'Advanced Feature Eng. (one-hot triangular)' }),
      cap('Other CML Enhancements', null, { sub: ['CML Performance Improvements', 'Tooltips for CML configuration'] })] },
  { id: 'retail', name: 'Retail Forecasting', lane: 'forecast', doc: 'toc',
    note: 'A retail flow from data input to publishing, with hierarchical ML (HML), size curves and daily forecasts for allocation and replenishment.',
    caps: [cap('Data Input'), cap('Generate Forecast', 'dp-ml-basics', { sub: ['Hierarchical Machine Learning (HML)', 'Statistical Forecasting', 'Separation of Training & Prediction Modes in HML', 'Forecast Decomposition and Explainability in HML', 'NPI Forecasting using Like-Item in HML', 'Promo Lift Insights in HML'] }),
      cap('Forecast Exceptions', 'dp-collab-exceptions', { sub: ['Retail Forecast Exceptions Enhancement'] }), cap('Review Forecast'), cap('Enrich Forecast', 'dp-judgment'), cap('Consensus Generation', 'dp-consensus'),
      cap('Style Colour to Size Disaggregation', 'dp-disaggregation'), cap('Publish Forecast', 'dp-data-foundation'), cap('Weekly and Daily Forecast Transfer from DP to A&R', 'dp-to-supply', { short: 'Weekly/Daily Forecast Transfer to A&R' }),
      cap('Daily Forecast for Effective Allocation and Replenishment', 'dp-to-supply', { short: 'Daily Forecast for Allocation & Replen.' }), cap('Post-Game Analysis', 'dp-fva'), cap('System Forecast for Merchandise Financial Planning (MFP)', null, { short: 'System Forecast for MFP' })] },
  { id: 'npi', name: 'NPI Forecasting', lane: 'streams', doc: 'toc',
    note: 'Forecasting items with little or no history, and the hand-over between old and new items.',
    caps: [cap('New Product Forecasting', 'dp-npi-promo', { sub: ['NPI V1', 'NPI V2'], engine: 'npi' }), cap('Product Transition', 'dp-npi-promo'), cap('Product Discontinuation', 'dp-npi-promo')] },
  { id: 'deal', name: 'Deal Forecasting', lane: 'streams', doc: 'toc',
    note: 'Forecasting from sales opportunities (deals) weighted by win probability, for configure-to-order and other products.',
    caps: [cap('Deal-Based Forecasting for CTO Products', 'dp-npi-promo'), cap('Deal / Opportunity-Based Forecasting for Non CTO Products', 'dp-npi-promo', { short: 'Deal / Opportunity Fcst (non-CTO)' }),
      cap('Cycle over Cycle (CoC) Change for Opportunities', 'dp-npi-promo', { short: 'Cycle over Cycle Change for Opportunities' }), cap('Ability to Update Opportunity Win Probability', 'dp-npi-promo', { short: 'Update Opportunity Win Probability' }),
      cap('Ability to Publish Opportunity Fcst to CDP via Action Button', null, { short: 'Publish Opportunity Fcst to CDP' }), cap('Ability to Enrich Risks/Upsides in Deal Planning', 'dp-judgment', { short: 'Enrich Risks / Upsides in Deal Planning' }),
      cap('Detailed Open Order Data Model for CDP', null, { short: 'Open Order Data Model for CDP' }), cap('Deal Forecast Accuracy', 'dp-accuracy')] },
  { id: 'keyacct', name: 'Key Account Forecasting', lane: 'streams', doc: 'toc',
    note: 'Named in the contents as a block with no listed sub-capabilities.', caps: [cap('Key Account Forecasting', 'dp-npi-promo')] },
  { id: 'promo', name: 'Promotional & Marketing Events', lane: 'streams', doc: 'toc',
    note: 'Named in the contents as a block with no listed sub-capabilities.', caps: [cap('Promotional & Marketing Events', 'dp-npi-promo', { engine: 'promo' })] },
  { id: 'sellout', name: 'Sell Out Planning', lane: 'streams', doc: 'toc',
    note: 'Planning on downstream (sell-out) demand, with EDI triangulation listed under it.', caps: [cap('Sell Out Planning', 'dp-collab-exceptions'), cap('EDI Triangulation', 'dp-collab-exceptions')] },
  { id: 'cdp', name: 'Collaborative Demand Planning', lane: 'consensus', doc: 'toc',
    note: 'Where streams are compared, judged and combined into the consensus forecast, with the KPIs and exceptions that steer the review.',
    caps: [cap('Forecast Comparison', 'dp-collab-exceptions', { engine: 'compare' }), cap('Common Lag Modeling', 'dp-lag-accuracy', { engine: 'lag' }), cap('Post-Game Analysis', 'dp-fva'), cap('Forecast Value Add', 'dp-fva', { engine: 'fva' }),
      cap('Intelligent Exceptions with System Recommended Actions', 'dp-collab-exceptions', { short: 'Intelligent Exceptions + Recommended Actions' }), cap('Over/Under', 'dp-collab-exceptions'), cap('Consensus Forecast Creation', 'dp-consensus', { engine: 'consensus' }),
      cap('UOM Capabilities in Demand Planning', null, { short: 'UOM Capabilities in DP' }), cap('Upgradability Actions by Customer Segments', null, { short: 'Upgradability Actions by Customer Segment' }), cap('Attach Rate', 'dp-demand-types'),
      cap('Consensus Kit (BOM)', 'dp-demand-types'), cap('Item & Location Split', 'dp-disaggregation'), cap('Regrain DP Accuracy and KPI Lag with Planning Location and Planning Cycle', 'dp-lag-accuracy', { short: 'Regrain DP Accuracy & KPI Lag' }),
      cap('Rollover Consensus Forecast from the previous week to the current week', 'dp-horizon-cycle', { short: 'Rollover Consensus Fcst (week to week)' }), cap('Bulk DA Creation via File Upload', null, { short: 'Bulk DA Creation via File Upload' }),
      cap('Integrating Business Segmentation in Collaborative Demand Planning', 'dp-segmentation', { short: 'Business Segmentation in CDP' })] },
  { id: 'sensing', name: 'Demand Sensing', lane: 'consensus', doc: 'toc',
    note: 'Short-term correction of the near horizon from the latest signals.', caps: [cap('Demand Sensing', 'dp-sensing-shaping'), cap('Rollover Behavior', 'dp-sensing-shaping')] },
  { id: 'infra', name: 'Infrastructure', lane: 'ref', doc: 'toc', ref: true,
    note: 'How building blocks are combined and connected.', caps: [cap('Multiple Building Blocks'), cap('Connections between Building Blocks using Measure Alias', null, { short: 'Block connections via Measure Alias' })] },
  { id: 'settings', name: 'System Settings & Plugin Parameters', lane: 'ref', doc: 'toc', ref: true, note: 'Configuration reference.', caps: [cap('System Settings'), cap('Plugin Parameters')] },
  { id: 'psr', name: 'Batch PSR Benchmarks', lane: 'ref', doc: 'toc', ref: true, note: 'Run-time benchmarks for the batch process.', caps: [cap('Overview'), cap('Benchmarks'), cap('Summary'), cap('Breakdown')] },
  { id: 'old', name: 'Old Methods', lane: 'ref', doc: 'toc', ref: true, note: 'A superseded ML method kept for reference.', caps: [cap('ML Forecast using o9Predict.ai', null, { short: 'ML Forecast using o9Predict.ai' })] },
];

const MOD = Object.fromEntries(DP_MODULES.map(m => [m.id, m]));
export const processBlocks = () => BLOCKS.filter(b => !b.ref);

/** Live read-outs: what this tool's illustrative engine does for a concept. */
export function engineNote(key, run = getRun()) {
  const ev = t => run.trace.filter(e => e.type === t);
  const groups = run.groups;
  switch (key) {
    case 'master': return `the engine reads ${run.trace[0].leaves} leaf series (item × location × channel), ${run.history} months of history and a ${run.horizon}-month horizon`;
    case 'status': return `${groups.filter(g => g.profile.lifecycle === 'npi').length} series flagged as new products and ${groups.filter(g => ['intermittent', 'lumpy'].includes(g.profile.demandClass)).length} as intermittent before modelling`;
    case 'trace': return `one run logs ${run.trace.length} events of ${new Set(run.trace.map(e => e.type)).size} types, in a fixed order`;
    case 'levels': return `forecast at ${run.config.forecastLevel}, rolled up to ${Object.keys(run.levels).length} levels`;
    case 'segment': return `${groups.length} series segmented into ${new Set(groups.map(g => g.segment)).size} distinct segments`;
    case 'cleanse': return `${ev('cleanse').length} months corrected, ${ev('cleanse-skip').length} intermittent series left uncleansed`;
    case 'rule': return `${new Set(groups.map(g => g.rule.rule)).size} distinct rules assign candidate models by segment`;
    case 'winners': return `${new Set(groups.map(g => g.chosen)).size} different winning models across ${groups.length} series`;
    case 'disagg': return `${ev('disaggregate').length} groups split to leaves by a ${run.config.mixWindow}-month mix`;
    case 'backtest': return `${ev('backtest').length} candidate backtests (${run.config.backtest.origins} origins × ${run.config.backtest.h} months)`;
    case 'lag': return `accuracy by lag 1–${run.config.maxLag} for ${ev('lag-accuracy').length} series`;
    case 'fva': return `consensus vs statistical FVA, volume-weighted: ${(run.kpi.consensusVsStat >= 0 ? '+' : '') + pct(run.kpi.consensusVsStat)}`;
    case 'consensus': return `consensus = stat ${pct(run.config.consensusWeights.stat, 0)} · sales ${pct(run.config.consensusWeights.sales, 0)} · marketing ${pct(run.config.consensusWeights.marketing, 0)}`;
    case 'compare': return `stat, sales, marketing and consensus streams kept side by side for every series`;
    case 'npi': { const g = groups.find(x => x.profile.lifecycle === 'npi'); return `E-KIT launched ${run.labels[g.firstSale]}; with one year of history the engine's best fit is ${g.chosen}`; }
    case 'promo': return `KIDS-BIKE is forecast with a ${groups.find(g => g.key === 'KIDS-BIKE@DC-NORTH').chosen} model on the promo calendar`;
    default: return '';
  }
}

export function FACTS(run = getRun()) {
  const proc = processBlocks();
  const all = proc.flatMap(b => b.caps);
  const taught = all.filter(c => c.teach);
  const byBlock = Object.fromEntries(BLOCKS.map(b => [b.id, b.caps.length]));
  const links = [...new Set(BLOCKS.flatMap(b => b.caps.map(c => c.teach)).filter(Boolean))];
  return {
    blocks: proc.length, refSections: BLOCKS.length - proc.length,
    capabilities: all.length, documented: proc.filter(b => b.doc === 'body').flatMap(b => b.caps).length,
    documentedBlocks: proc.filter(b => b.doc === 'body').map(b => b.name),
    taught: taught.length, links, byBlock,
    largest: proc.reduce((a, b) => (b.caps.length > a.caps.length ? b : a)).name,
    cleanse: run.trace.filter(e => e.type === 'cleanse').length,
    backtests: run.trace.filter(e => e.type === 'backtest').length,
    npiWinner: run.groups.find(g => g.profile.lifecycle === 'npi').chosen,
  };
}

export const IQ = [
  { q: 'Walk me through the o9 Demand Planning capability landscape.',
    a: `<p><strong>The DP Product Guide organises Demand Planning as a list of capabilities grouped into blocks. Read them in flow order: platform and data foundation, the system forecast, enrichment streams that add what statistics cannot see, and collaborative planning that produces the consensus.</strong></p>
<table>
<tr><th>Layer</th><th>Blocks (DP Product Guide)</th><th>Example capabilities</th></tr>
<tr><td>Platform and data</td><td>o9 Common, o9 Shared, DP Foundation</td><td>Master data; scenario publishing, data status, process orchestration; history realignment, forecast realignment, active assortment</td></tr>
<tr><td>System forecast</td><td>Basic ML / Stat Forecasting, ML Advanced Forecasting, Retail Forecasting</td><td>Segmentation, best fit, backtesting, forecast reasonability, stat rule evaluation; CML with driver importance and decomposition</td></tr>
<tr><td>Enrichment streams</td><td>NPI Forecasting, Deal Forecasting, Key Account Forecasting, Promotional & Marketing Events, Sell Out Planning</td><td>New product forecasting, product transition and discontinuation; deal-based forecasting and win probability</td></tr>
<tr><td>Consensus</td><td>Collaborative Demand Planning</td><td>Forecast comparison, FVA, common lag modelling, post-game analysis, over/under, intelligent exceptions with system recommended actions, consensus forecast creation</td></tr>
<tr><td>Near term</td><td>Demand Sensing</td><td>Short-term correction of the forecast</td></tr>
</table>
<p><strong>A caution:</strong> most capabilities appear in the Guide by name only; ML Advanced Forecasting is the block it documents in detail. This tool teaches the named ones at map level.</p>
<p><strong>Example (this module's map):</strong> <strong>92</strong> capabilities across the blocks, the largest being Basic ML / Stat Forecasting with <strong>25</strong>; <strong>11</strong> are documented in detail, all in ML Advanced Forecasting.</p>
<p><strong>Key takeaway:</strong> name the layers in flow order (data, system forecast, enrichment, consensus), then two or three capabilities per layer.</p>`,
    tip: 'Name the layers in flow order (data, system forecast, enrichment streams, consensus), then two or three capability names per layer. Structure beats a list.' },
  { q: 'Which part of o9 DP would you use for a product launching next quarter, and why not the statistical forecast?',
    a: `<p><strong>The NPI Forecasting block: the DP Product Guide lists New Product Forecasting (in two versions, NPI V1 and V2), Product Transition and Product Discontinuation, and the retail flow lists NPI forecasting using a like item. A statistical model needs history to fit, and a new item has none, or only a few ramp-up months that naïve or smoothing mistakes for the level.</strong></p>
<ul>
<li><strong>Why not stat:</strong> no history to fit; a few ramp-up months give a flat, biased forecast.</li>
<li><strong>Shape from an analog:</strong> borrow the launch curve of a like item or attribute group.</li>
<li><strong>Level from the plan:</strong> the launch plan or an attribute-based estimate.</li>
<li><strong>Re-anchor:</strong> rescale to actuals as they arrive, keeping the shape.</li>
<li><strong>Hand over:</strong> to the system forecast once enough history exists.</li>
</ul>
<p><strong>Example (this tool's engine):</strong> with its first year of history, E-KIT @ DC-SOUTH can only be forecast by naïve, flat at its last month (42), while it is still ramping. The launch-curve approach in the NPI module does much better on the months still to come.</p>
<p><strong>Key takeaway:</strong> shape from the analog, level from the plan, re-anchor with actuals, then hand over to the system forecast.</p>`,
    tip: 'Say "shape from the analog, level from the plan, re-anchor with actuals", and mention the hand-over to the system forecast.' },
  { q: 'Where do exceptions and FVA sit in the o9 DP process, and what do they feed?',
    a: `<p><strong>Both sit in the Collaborative Demand Planning block of the DP Product Guide, next to Forecast Comparison, Common Lag Modeling, Post-Game Analysis, Over/Under and Consensus Forecast Creation. That placement is the point: the consensus review is run by exception, and FVA tells planners whether their changes helped.</strong></p>
<ul>
<li><strong>Exceptions:</strong> the Guide names them "Intelligent Exceptions with System Recommended Actions". They direct planners to the few series with persistent bias, accuracy drops or unreasonable forecasts.</li>
<li><strong>FVA:</strong> shows whether each override or input improved the forecast, so planners stop changes that do not add value.</li>
<li><strong>On the stat side:</strong> Forecast Reasonability and Stat Rule Evaluation (in the stat block) play the same role for the system forecast.</li>
</ul>
<p><strong>What they feed:</strong> the consensus meeting's agenda (only the exceptions), and the weights and focus of human inputs (where FVA is positive).</p>
<p><strong>Example (this tool's exception rules on the engine data):</strong> the Collaboration &amp; Exceptions module raises 20 exceptions on 11 series at default thresholds, and ranking them by units at stake puts E-BIKE @ DC-SOUTH's reasonability breach at the top.</p>
<p><strong>Key takeaway:</strong> connect the capability to the behaviour it drives: management by exception, and stopping overrides that do not add value.</p>`,
    tip: 'Connect the capability to the behaviour it drives: management by exception, and stopping overrides that do not add value.' },
  { q: 'An interviewer asks how CML differs from the stat forecast in o9. What can you say with confidence?',
    a: `<p><strong>What the DP Product Guide documents: CML is a low-code ML forecasting method built on decision-tree algorithms such as LightGBM and XGBoost. Its main features are independent per-bucket models, group modelling (slicing), extensive feature engineering and flexible objective functions. It sits in the System Forecast step, accessed from the Demand Analyst workspace.</strong></p>
<ul>
<li><strong>Stat forecast:</strong> the Basic ML / Stat Forecasting block: segmentation, outlier correction, rules, best fit, disaggregation, backtesting and reasonability.</li>
<li><strong>CML:</strong> gradient-boosted trees trained across series, with drivers set per iteration (lead/lag, encoding) and explained by driver importance and SHAP or stepwise decomposition.</li>
<li><strong>How they meet:</strong> when ML is switched on for an iteration, CML becomes one of the candidates in the System Best Fit.</li>
</ul>
<ul>
<li><strong>Framework:</strong> o9 introduced the multi-level, multi-horizon framework for statistical forecasting in R2024.03 and extended it to ML in R2024.09, so iterations can use different drivers and combine stat and ML forecasts by best fit or ensemble.</li>
<li><strong>Structure:</strong> a Slice Recommender proposes how to slice the data for separate models.</li>
</ul>
<p><strong>Key takeaway:</strong> claim only what the Guide documents; for blocks that appear only by name, say where they sit and what concept they implement, not how their screens work.</p>`,
    tip: 'Only claim what the Guide documents; for blocks that appear only by name, say you know where they sit and what concept they implement, not their screens.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · o9 DP Platform',
    title: 'Capability Map',
    subtitle: 'Every block and capability the o9 DP Product Guide lists, laid out by where it sits in the forecasting process. Click a block for its capabilities; click a capability to open the module that teaches the concept behind it.',
    tabs: [
      { id: 'live', label: '🗺️ Interactive capability map' },
      { id: 'blocks', label: '📚 Block by block', content: blocksTab() },
      { id: 'flow', label: '🧭 Process flow & how to talk about it', content: flowTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

// ── canvas ──────────────────────────────────────────────────────────────────
const MAP = { x: 14, w: 512, laneH: 92, top: 30 };
const PANEL = { x: 542, w: 266 };

/** Box geometry for every block: { id, x, y, w, h }. Pure; used for hit-testing. */
export function layout() {
  const out = [];
  LANES.forEach((lane, li) => {
    const list = BLOCKS.filter(b => b.lane === lane.id);
    const gap = 8, x0 = MAP.x + 10, W = MAP.w - 20;
    const w = (W - gap * (list.length - 1)) / list.length;
    list.forEach((b, i) => out.push({ id: b.id, x: x0 + i * (w + gap), y: MAP.top + li * MAP.laneH + 20, w, h: 60 }));
  });
  return out;
}

function wrap(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  const LENSES = [
    { value: 'depth', label: 'Colour by Guide depth' },
    { value: 'coverage', label: 'Colour by coverage in this tool' },
    { value: 'lane', label: 'Colour by process lane' },
  ];
  const blockOpts = BLOCKS.map(b => ({ value: b.id, label: b.name }));
  tab.innerHTML = canvasBlock({
    id: 'cmap',
    height: 540,
    caption: 'Left: the blocks the o9 DP Product Guide lists under <b>“Capability List by Forecasting Process Block”</b>, placed in process lanes (the lanes and arrows are our arrangement — the Guide lists the blocks without a flow diagram). Each box shows how many capabilities the Guide lists in it; the bar along its foot is the share this tool teaches. Right: the selected block’s capabilities in the Guide’s order. <b>Click</b> a block to select it, <b>click</b> a capability with ↗ to open the module that teaches it; hover for the live engine read-out.',
    controls: select('cmap-block', 'Block', blockOpts, 'stat') + select('cmap-lens', 'Lens', LENSES, 'depth'),
    controls2: button('cmap-prev', '◀ Previous block') + button('cmap-next', 'Next block ▶') + button('cmap-tour', '▶ Tour the process lanes'),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>The Guide is a <strong>capability catalogue</strong>. Its body documents one block in depth — <strong>ML Advanced Forecasting</strong> (CML) — and lists every other capability by name only. So this map is honest about depth: a teal dot means the Guide's body explains it; a grey dot means the Guide names it and we teach the <em>planning concept</em> behind it, not o9's screens or parameters.</p>
    <p>Read the lanes top to bottom as the forecasting process: data comes in and is governed, the system produces a statistical or ML forecast, special streams add what history cannot know (launches, deals, promotions, sell-out), and the consensus review — run by exception — turns it into the number that is published.</p>
    <p><strong>Interview angle:</strong> being able to place a capability in this flow ("Forecast Reasonability is a stat-side check; Intelligent Exceptions drive the collaborative review") signals you understand the product as a process, not a menu.</p>`);

  const canvas = tab.querySelector('#cmap-canvas');
  const ctx = canvas.getContext('2d');
  const run = getRun();
  const boxes = layout();
  const $ = s => tab.querySelector(s);
  let sel = 'stat', lens = 'depth', hoverBox = null, hoverLine = null, lines = [];
  let raf = null, tourAt = null, alive = true;

  const block = id => BLOCKS.find(b => b.id === id);
  const laneOf = b => LANES.find(l => l.id === b.lane);
  const coverage = b => b.caps.filter(c => c.teach).length / b.caps.length;
  const colorOf = b => (lens === 'lane' ? laneOf(b).color : lens === 'coverage' ? (coverage(b) >= 0.75 ? C.green : coverage(b) >= 0.4 ? C.amber : C.red) : (b.doc === 'body' ? C.teal : C.slate));

  function draw(now = 0) {
    clear(ctx);
    // lanes
    LANES.forEach((lane, li) => {
      const y = MAP.top + li * MAP.laneH;
      ctx.fillStyle = lane.color; ctx.globalAlpha = 0.07; ctx.fillRect(MAP.x, y, MAP.w, MAP.laneH - 8); ctx.globalAlpha = 1;
      ctx.fillStyle = lane.color; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(lane.label.toUpperCase(), MAP.x + 8, y + 5);
      if (li < LANES.length - 2) {   // flow chevrons between process lanes
        const cx = MAP.x + MAP.w / 2, cy = y + MAP.laneH - 6;
        ctx.strokeStyle = DPV.muted; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx - 7, cy - 4); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx + 7, cy - 4); ctx.stroke();
      }
    });
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('o9 DP Product Guide R2025.04 — contents, by forecasting process block', MAP.x, 10);
    // boxes
    for (const g of boxes) {
      const b = block(g.id), col = colorOf(b), on = g.id === sel, hov = g.id === hoverBox;
      const pulse = tourAt != null && on ? 0.5 + 0.5 * Math.sin(now / 160) : 0;
      ctx.fillStyle = DPV.panel; ctx.strokeStyle = on ? DPV.text : col; ctx.lineWidth = on ? 2.4 + pulse * 1.5 : hov ? 2 : 1.2;
      if (b.ref) ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(g.x, g.y, g.w, g.h, 7) : ctx.rect(g.x, g.y, g.w, g.h); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(g.x + 9, g.y + 10, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = DPV.text;
      const ls = wrap(ctx, b.name, g.w - 22).slice(0, 2);
      ls.forEach((l, i) => ctx.fillText(fit(ctx, l, g.w - 22), g.x + 17, g.y + 5 + i * 12));
      ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
      ctx.fillText(`${b.caps.length} ${b.caps.length === 1 ? 'entry' : 'entries'}`, g.x + 17, g.y + 33);
      // coverage bar
      const cw = g.w - 16;
      ctx.fillStyle = DPV.grid; ctx.fillRect(g.x + 8, g.y + g.h - 10, cw, 4);
      ctx.fillStyle = b.ref ? C.slate : C.green; ctx.fillRect(g.x + 8, g.y + g.h - 10, cw * coverage(b), 4);
    }
    drawPanel();
    return tourAt != null;
  }

  function drawPanel() {
    const b = block(sel), x = PANEL.x, w = PANEL.w;
    ctx.fillStyle = DPV.panel; ctx.fillRect(x - 8, 6, w + 14, canvas.height - 12);
    ctx.strokeStyle = laneOf(b).color; ctx.lineWidth = 1; ctx.strokeRect(x - 8, 6, w + 14, canvas.height - 12);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = DPV.text; ctx.font = 'bold 12px system-ui'; ctx.fillText(fit(ctx, b.name, w), x, 14);
    ctx.font = '9px system-ui'; ctx.fillStyle = laneOf(b).color; ctx.fillText(laneOf(b).label, x, 31);
    ctx.fillStyle = b.doc === 'body' ? C.teal : DPV.muted;
    ctx.fillText(b.doc === 'body' ? 'Guide body: documented in depth' : 'Guide: named in the contents only', x, 44);
    ctx.fillStyle = DPV.muted;
    const noteLines = wrap(ctx, b.note, w).slice(0, 3);
    noteLines.forEach((l, i) => ctx.fillText(l, x, 58 + i * 11));
    let y = 64 + noteLines.length * 11;
    ctx.strokeStyle = DPV.grid; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
    y += 6;
    lines = [];
    for (const c of b.caps) {
      const hov = hoverLine && hoverLine.cap === c && !hoverLine.sub;
      if (hov) { ctx.fillStyle = 'rgba(226,232,240,0.08)'; ctx.fillRect(x - 4, y - 2, w + 6, 15); }
      ctx.fillStyle = c.teach ? C.teal : C.slate; ctx.beginPath(); ctx.arc(x + 3, y + 5.5, 3, 0, Math.PI * 2); ctx.fill();
      ctx.font = '10px system-ui'; ctx.fillStyle = c.teach ? DPV.text : DPV.muted;
      ctx.fillText(fit(ctx, c.short || c.n, w - 26), x + 11, y);
      if (c.teach) { ctx.fillStyle = C.teal; ctx.textAlign = 'right'; ctx.fillText('↗', x + w, y); ctx.textAlign = 'left'; }
      lines.push({ y0: y - 2, y1: y + 13, cap: c });
      y += 15;
      for (const s of c.sub || []) {
        ctx.font = '9px system-ui'; ctx.fillStyle = DPV.muted;
        ctx.fillText('– ' + fit(ctx, s, w - 34), x + 20, y);
        lines.push({ y0: y - 2, y1: y + 11, cap: c, sub: s });
        y += 13;
      }
    }
  }

  function status() {
    const b = block(sel);
    if (hoverLine) {
      const c = hoverLine.cap, m = c.teach && MOD[c.teach];
      const eng = c.engine ? ` · this tool's engine: ${engineNote(c.engine, run)}` : '';
      return `${hoverLine.sub || c.n} — ${m ? `concept taught in “${m.label}” (click to open)` : 'not taught as a separate module here'}${hoverLine.sub ? '' : eng}`;
    }
    if (hoverBox) { const h = block(hoverBox); return `${h.name}: ${h.caps.length} entries · click to select`; }
    return `${b.name} — ${b.caps.length} entries, ${b.caps.filter(c => c.teach).length} taught in this tool · hover a capability for details`;
  }

  function ledger() {
    const b = block(sel), f = FACTS(run);
    const mods = [...new Set(b.caps.map(c => c.teach).filter(Boolean))];
    const eng = b.caps.filter(c => c.engine).map(c => `<li><b>${c.short || c.n}</b>: ${engineNote(c.engine, run)}</li>`).join('');
    $('#cmap-ledger').innerHTML = cards([
      { color: laneOf(b).color, title: `${b.name} — where to learn it`, body: mods.length ? mods.map(id => `<a href="#${id}">${MOD[id] ? MOD[id].icon + ' ' + MOD[id].label : id}</a>`).join(' · ') : 'No module of this tool teaches this block; it is reference material in the Guide.' },
      { color: C.teal, title: 'In this tool’s engine (live)', body: eng ? `<ul style="margin:0;padding-left:16px">${eng}</ul>` : 'This block’s concepts are not executed by the illustrative engine; they are taught at map level.' },
      { color: C.slate, title: 'The whole map', body: `<b>${f.blocks}</b> process blocks with <b>${f.capabilities}</b> listed entries, plus ${f.refSections} reference sections. Documented in the Guide’s body: <b>${f.documented}</b> (${f.documentedBlocks.join(', ')}). Taught as a concept in this tool: <b>${f.taught}</b> (${pct(f.taught / f.capabilities, 0)}).` },
    ]);
  }

  function refresh() { draw(performance.now()); $('#cmap-status').textContent = status(); }
  function select_(id) { sel = id; $('#cmap-block').value = id; hoverLine = null; ledger(); refresh(); }
  const order = LANES.flatMap(l => BLOCKS.filter(b => b.lane === l.id && !b.ref).map(b => b.id));
  const step = d => { const all = boxes.map(g => g.id); select_(all[(all.indexOf(sel) + d + all.length) % all.length]); };

  function stopTour() { tourAt = null; if (raf != null) cancelAnimationFrame(raf); raf = null; $('#cmap-tour').textContent = '▶ Tour the process lanes'; }
  function tick(now) {
    if (!alive || tourAt == null) return;
    const i = Math.floor((now - tourAt) / 1600);
    if (i >= order.length) { stopTour(); refresh(); return; }
    if (order[i] !== sel) select_(order[i]);
    draw(now);
    raf = requestAnimationFrame(tick);
  }

  $('#cmap-block').addEventListener('change', e => { stopTour(); select_(e.target.value); });
  $('#cmap-lens').addEventListener('change', e => { lens = e.target.value; refresh(); });
  $('#cmap-prev').addEventListener('click', () => { stopTour(); step(-1); });
  $('#cmap-next').addEventListener('click', () => { stopTour(); step(1); });
  $('#cmap-tour').addEventListener('click', () => {
    if (tourAt != null) { stopTour(); refresh(); return; }
    tourAt = performance.now(); $('#cmap-tour').textContent = '⏸ Stop the tour'; raf = requestAnimationFrame(tick);
  });
  const hit = p => {
    const g = boxes.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    const l = p.x >= PANEL.x - 6 ? lines.find(r => p.y >= r.y0 && p.y < r.y1) : null;
    return { g, l };
  };
  canvas.addEventListener('mousemove', e => {
    const { g, l } = hit(canvasPoint(canvas, e));
    hoverBox = g ? g.id : null; hoverLine = l || null;
    canvas.style.cursor = g || (l && l.cap.teach) ? 'pointer' : 'default';
    refresh();
  });
  canvas.addEventListener('mouseleave', () => { hoverBox = null; hoverLine = null; refresh(); });
  canvas.addEventListener('click', e => {
    const { g, l } = hit(canvasPoint(canvas, e));
    if (g) { stopTour(); select_(g.id); return; }
    if (l && l.cap.teach && l.cap.teach !== 'dp-capability-map') location.hash = '#' + l.cap.teach;
  });
  ledger(); refresh();
  return () => { alive = false; stopTour(); };
}

// ── theory tabs ─────────────────────────────────────────────────────────────
function blocksTab() {
  const f = FACTS();
  const link = id => (id && MOD[id] ? `<a href="#${id}">${MOD[id].label}</a>` : '—');
  const rows = processBlocks().map(b => {
    const mods = [...new Set(b.caps.map(c => c.teach).filter(Boolean))];
    return [b.name, LANES.find(l => l.id === b.lane).label, String(b.caps.length), b.doc === 'body' ? '<b>Documented in depth</b>' : 'Named only', mods.map(link).join(', ') || '—'];
  });
  return scroll(
    section('What the Guide actually gives us', 'Read this before quoting any o9 capability in an interview.',
      prose(`<p>The Product Guide opens with a <strong>capability list by forecasting process block</strong>. It lists <b>${f.blocks}</b> process blocks containing <b>${f.capabilities}</b> entries, then reference sections (infrastructure, system settings and plugin parameters, batch benchmarks, an old ML method). Its body text covers <strong>ML Advanced Forecasting</strong> — CML, driver importance, decomposition, the hybrid direct–recursive strategy, feature importance, the slice recommender, memory and feature-engineering enhancements. Everything else appears as a heading only: <em>the Guide names the capability but does not document its internals</em>.</p>
      <p>So this tool treats the other blocks at <strong>map level</strong>: where a block sits, what planning problem it solves, and which module here teaches that planning concept with the illustrative engine. It never shows invented o9 screens, parameters or algorithms.</p>`)) +
    section('Every process block', 'Lane = our reading of where the block sits in the forecasting process. Entries = what the Guide lists under the block.',
      table(['Block', 'Lane', 'Entries', 'Guide depth', 'Concept taught in'], rows)) +
    section('Building blocks and config blocks', 'Vocabulary the Guide uses, and what it tells you.',
      cards([
        { color: C.blue, title: 'Building blocks', body: 'The Guide calls ML Advanced Forecasting a <em>Building Block</em> and has an Infrastructure section on <em>Multiple Building Blocks</em> and <em>Connections between Building Blocks using Measure Alias</em> — capabilities are packaged as blocks that are combined per implementation.' },
        { color: C.teal, title: 'Config blocks', body: 'The Retail Forecasting section tags its steps with config blocks named <b>o9 Common</b>, <b>o9 DP Foundation</b>, <b>o9 DP Stat ML Forecasting</b> and <b>o9 DP Collaborative Planning</b> — the same layering as the map: data, system forecast, collaboration.' },
        { color: C.violet, title: 'Process step', body: 'The Guide places ML Advanced Forecasting in the <b>System Forecast</b> step of its forecasting process and says it is used from the <b>Demand Analyst</b> workspace. That is the anchor for the “system forecast” lane.' },
        { color: C.amber, title: 'Versions inside a block', body: 'Some entries carry versions or variants — NPI V1 and V2, history realignment at a fixed or a flexible level. The Guide names them; it does not say how they differ.' },
      ])) +
    section('Where the engine of this tool fits', 'This tool runs an illustrative engine, not o9’s. It implements the concepts of a subset of the map.',
      table(['Map block', 'What the illustrative engine does (live)'], [
        ['Basic ML / Stat Forecasting', `${engineNote('cleanse')}; ${engineNote('segment')}; ${engineNote('backtest')}; ${engineNote('winners')}.`],
        ['DP Foundation / o9 Shared', `${engineNote('master')}; ${engineNote('trace')}.`],
        ['NPI Forecasting', `${engineNote('npi')} — see <a href="#dp-npi-promo">NPI, Promotions & Events</a> for a like-item curve instead.`],
        ['Collaborative Demand Planning', `${engineNote('consensus')}; ${engineNote('fva')}.`],
        ['ML Advanced Forecasting', 'A separate ML engine trains gradient-boosted trees on a 30-series store panel — see the ML Forecasting modules.'],
      ]))
  );
}

function flowTab() {
  return scroll(
    section('The process, lane by lane', 'How the blocks hand over to one another in a planning cycle (our arrangement of the Guide’s list).',
      table(['Lane', 'Blocks', 'Hand-off to the next lane'], [
        ['Data & platform', 'o9 Common, o9 Shared, DP Foundation', 'Clean, realigned history at the right grain, for the active assortment, with its data status known.'],
        ['System forecast', 'Basic ML / Stat Forecasting, ML Advanced Forecasting, Retail Forecasting', 'A statistical / ML baseline per series, with best-fit diagnostics, reasonability checks and lag-based accuracy.'],
        ['Special demand streams', 'NPI, Deal, Key Account, Promotional & Marketing Events, Sell Out Planning', 'Demand the baseline cannot know: launches, opportunities, account plans, event lifts, downstream signals.'],
        ['Consensus & execution', 'Collaborative Demand Planning, Demand Sensing', 'One consensus number per series, reviewed by exception, published to supply; the near term corrected by sensing.'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['“The Guide documents how o9 forecasts new products / promotions.”', 'It lists the capabilities (NPI V1, V2, transition, discontinuation; promotional & marketing events) but does not describe them. Teach the concept; do not invent the mechanics.'],
        ['“ML Advanced Forecasting replaces the stat block.”', 'They sit side by side in the system-forecast lane; the Guide describes combining stat and ML forecasts by best fit or ensemble within the multi-level, multi-horizon framework.'],
        ['“Exceptions are a reporting feature.”', 'They are listed in Collaborative Demand Planning: they decide which series a planner reviews in the consensus cycle — management by exception.'],
        ['“Data foundation is IT plumbing, not planning.”', 'History realignment, active assortment and data status change what the model sees. A forecast on unrealigned history is wrong before any model runs.'],
        ['“Sell-out planning is the same as the demand forecast.”', 'Sell-out is downstream consumer demand; shipments (sell-in) differ by the channel’s inventory build or drawdown. The Guide lists EDI triangulation under sell-out planning.'],
      ])) +
    section('Interview angle — talking about a product you only know from its catalogue', '',
      cards([
        { color: C.green, title: 'Do', body: 'Place the capability in the flow, explain the planning problem it solves, give a worked example with numbers, and say which inputs it needs (e.g. like-item mapping and launch date for NPI; promo calendar and lift history for events).' },
        { color: C.red, title: 'Don’t', body: 'Describe screens, parameter names or algorithms you have not seen. “The Guide lists it; I’d expect it to …, and I would confirm the configuration in the implementation” is a strong answer.' },
        { color: C.blue, title: 'Use the documented block as proof of depth', body: 'For CML you can be specific: per-bucket models, Tweedie objective by default for sparse demand, driver importance, SHAP and stepwise decomposition, the hybrid direct–recursive strategy, slice recommender.' },
      ]))
  );
}
