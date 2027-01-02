// dp/deep-learning.js — Neural Nets & RNNs (ML Forecasting).
// Canvas: a tiny multilayer perceptron, written in this file in plain JS
// (deterministic seed, full-batch gradient descent with backpropagation),
// learns a seasonal store series from the ML panel epoch by epoch. Inputs:
// the month as a point on a circle (sin, cos), a time index and the promo flag; one hidden
// tanh layer; one linear output. The loss curve, the fit and the weights are
// redrawn as it trains. The network and a one-unit RNN step are exported and
// tested. The o9 ML engine in this tool is gradient-boosted trees, not a
// neural network — this page teaches the course's deep-learning concepts.
import { createModuleShell, createIQSection } from '../../components/module-shell.js';
import { clear, drawLineChart, drawLegend, canvasPoint, DPV, fmt } from '../../components/dp-viz.js';
import { PANEL } from '../../sim/dp/ml/panel.js';
import { mulberry32, mean } from '../../sim/dp/util.js';
import { C, cards, table, section, prose, scroll, canvasBlock, explainer, slider, select, button } from './shared.js';

export const TRAIN = 36, MAX_EPOCHS = 4000;
const SERIES = ['ROAD-BIKE@N1', 'ROAD-BIKE@S1', 'HELMET@N2', 'E-BIKE@N1'].map(v => ({ value: v, label: v }));

/** Inputs and scaled target for one panel series: x = [sin, cos of month, t / 48, promo flag]. */
export function makeData(id = 'ROAD-BIKE@N1') {
  const s = PANEL.series.find(x => x.id === id), y = s.history, scale = mean(y.slice(0, TRAIN));
  const X = y.map((_, t) => [Math.sin(2 * Math.PI * (t % 12) / 12), Math.cos(2 * Math.PI * (t % 12) / 12), t / 48, s.drivers.promo[t]]);
  return { id, X, Y: y.map(v => v / scale), scale, raw: y };
}

/** A 4 → hidden → 1 network with small random weights from a fixed seed. */
export function createNet(hidden = 6, seed = 7) {
  const rng = mulberry32(seed), r = s => (rng() * 2 - 1) * s;
  return {
    hidden,
    W1: Array.from({ length: hidden }, () => [r(0.8), r(0.8), r(0.8), r(0.8)]), b1: Array.from({ length: hidden }, () => r(0.1)),
    W2: Array.from({ length: hidden }, () => r(0.5)), b2: 1, epoch: 0,
  };
}

/** Forward pass: hidden activations h = tanh(W1·x + b1), output ŷ = W2·h + b2. */
export function forward(net, x) {
  const h = net.W1.map((w, j) => Math.tanh(w[0] * x[0] + w[1] * x[1] + w[2] * x[2] + w[3] * x[3] + net.b1[j]));
  return { h, y: h.reduce((a, v, j) => a + v * net.W2[j], net.b2) };
}

/** One epoch of full-batch gradient descent on mean squared error; returns the loss before the update. */
export function trainEpoch(net, X, Y, lr) {
  const n = X.length, H = net.hidden;
  const gW1 = net.W1.map(() => [0, 0, 0, 0]), gb1 = Array(H).fill(0), gW2 = Array(H).fill(0);
  let gb2 = 0, loss = 0;
  for (let i = 0; i < n; i++) {
    const { h, y } = forward(net, X[i]);
    const e = y - Y[i]; loss += e * e;
    const d = 2 * e / n;                                   // ∂L/∂ŷ
    gb2 += d;
    for (let j = 0; j < H; j++) {
      gW2[j] += d * h[j];
      const dz = d * net.W2[j] * (1 - h[j] * h[j]);        // back through tanh
      gb1[j] += dz;
      for (let k = 0; k < 4; k++) gW1[j][k] += dz * X[i][k];
    }
  }
  for (let j = 0; j < H; j++) {
    net.W2[j] -= lr * gW2[j]; net.b1[j] -= lr * gb1[j];
    for (let k = 0; k < 4; k++) net.W1[j][k] -= lr * gW1[j][k];
  }
  net.b2 -= lr * gb2; net.epoch++;
  return loss / n;
}

export const mse = (net, X, Y) => X.reduce((a, x, i) => a + (forward(net, x).y - Y[i]) ** 2, 0) / X.length;

/** Train for `epochs`, recording train / test loss every `every` epochs. */
export function trainFor(net, data, lr, epochs, every = 10) {
  const Xtr = data.X.slice(0, TRAIN), Ytr = data.Y.slice(0, TRAIN), Xte = data.X.slice(TRAIN), Yte = data.Y.slice(TRAIN);
  const hist = [];
  for (let e = 0; e < epochs; e++) {
    const l = trainEpoch(net, Xtr, Ytr, lr);
    if (!Number.isFinite(l) || l > 1e6) { hist.push({ epoch: net.epoch, train: Infinity, test: Infinity }); break; }
    if (net.epoch % every === 0) hist.push({ epoch: net.epoch, train: mse(net, Xtr, Ytr), test: mse(net, Xte, Yte) });
  }
  return hist;
}

/** One-unit RNN forward pass: h_t = tanh(wx·x_t + wh·h_{t−1} + b), ŷ_t = wy·h_t. */
export function rnnForward(xs, { wx, wh, b, wy }, h0 = 0) {
  let h = h0;
  return xs.map(x => { h = Math.tanh(wx * x + wh * h + b); return { h, y: wy * h }; });
}
export const RNN_EXAMPLE = { xs: [1, 0.5, -0.5], w: { wx: 0.8, wh: 0.5, b: 0, wy: 2 } };

/** Numbers quoted in the prose (tested in sim/dp/modules-g6.test.mjs). */
export function FACTS() {
  const d = makeData('ROAD-BIKE@N1');
  const run = (lr, epochs = 3000) => { const net = createNet(6, 7); const start = mse(net, d.X.slice(0, TRAIN), d.Y.slice(0, TRAIN)); const h = trainFor(net, d, lr, epochs, 50); return { start, end: h.at(-1), hist: h }; };
  const good = run(0.1), slow = run(0.005), wild = run(3), long = run(0.1, MAX_EPOCHS);
  const okHist = long.hist.filter(x => Number.isFinite(x.test));
  const best = okHist.reduce((a, x) => (x.test < a.test ? x : a), okHist[0]);
  const rnn = rnnForward(RNN_EXAMPLE.xs, RNN_EXAMPLE.w);
  return {
    good: { start: good.start, train: good.end.train, test: good.end.test },
    long: { bestTestEpoch: best.epoch, bestTest: best.test, endTest: long.end.test, endTrain: long.end.train },
    slow: { train: slow.end.train }, wildDiverged: !Number.isFinite(wild.end.train) || wild.end.train > good.end.train * 3,
    params: 6 * 4 + 6 + 6 + 1,
    rnn: rnn.map(s => ({ h: s.h, y: s.y })),
  };
}

export const IQ = [
  { q: 'Explain how a neural network learns — perceptron, activation, backpropagation, learning rate.',
    a: `<p><strong>A network passes inputs forward through weighted sums and activation functions to a prediction, measures the error with a loss, then backpropagation sends the error backwards to work out how each weight should change, and gradient descent moves every weight a small step. The learning rate sets the size of that step.</strong></p>
<ol>
<li><strong>Perceptron:</strong> multiplies each input by a weight, adds them (with a bias), and passes the sum through an activation function. The course shows a sign function; modern networks use sigmoid, tanh or ReLU, which make the network non-linear.</li>
<li><strong>Layers:</strong> inputs → hidden layers → output. In a feed-forward network, information flows one way, with no feedback from outputs to inputs.</li>
<li><strong>Loss:</strong> compares the prediction with the actual.</li>
<li><strong>Backpropagation:</strong> applies the chain rule backwards through the layers to get the gradient of the loss for every weight. The course describes it as the network's auto-adjustment of weights, moving toward a minimum of the error function.</li>
<li><strong>Update:</strong> each weight moves a small step against its gradient.</li>
</ol>
<p><strong>Example (this module: a 4 → 6 → 1 network, 37 parameters, 3,000 epochs):</strong></p>
<table>
<tr><th>Learning rate</th><th>Result</th></tr>
<tr><td>0.1</td><td>Training loss falls from 0.414 to 0.0121; test loss 0.0131</td></tr>
<tr><td>0.005</td><td>Still at 0.021 after 3,000 epochs: steps too small</td></tr>
<tr><td>3</td><td>Overshoots: the loss diverges instead of settling</td></tr>
</table>
<p>Trained longer at 0.1, test loss is lowest near epoch <strong>2,600</strong> (0.0128) and then rises while training loss keeps falling: overfitting, in a network.</p>
<p><strong>Key takeaway:</strong> forward pass → loss → backward pass (chain rule) → update; the learning rate decides whether that converges.</p>`,
    tip: 'Walk forward pass → loss → backward pass → update in that order; interviewers listen for "chain rule" and "gradient".' },
  { q: 'What is a recurrent neural network and why is it suited to time series?',
    a: `<p><strong>A feed-forward network treats each input as independent. A recurrent neural network (RNN) carries a hidden state from one time step to the next, so it can learn dependencies between past and future values of a sequence. The course describes RNNs as networks for sequential data with a strong dependence between past and future, unlike conventional networks, which assume each data point is independent.</strong></p>
<ul>
<li><strong>Hidden state:</strong> h<sub>t</sub> = f(W<sub>x</sub>·x<sub>t</sub> + W<sub>h</sub>·h<sub>t−1</sub> + b); the output is read from h<sub>t</sub>.</li>
<li><strong>Shared weights:</strong> the same weights are used at every time step.</li>
<li><strong>Training:</strong> forward propagation through the unrolled sequence, then backpropagation through time.</li>
<li><strong>A known weakness (general practice):</strong> plain RNNs struggle with long memories (vanishing gradients), which is why gated variants such as LSTM and GRU are used.</li>
<li><strong>Other uses (from the course):</strong> sequence tasks such as sentiment analysis of text.</li>
</ul>
<p><strong>Example (this module: one hidden unit, h<sub>t</sub> = tanh(0.8·x<sub>t</sub> + 0.5·h<sub>t−1</sub>)):</strong> inputs 1, 0.5 and −0.5 give hidden states <strong>0.664</strong>, <strong>0.624</strong> and <strong>−0.088</strong>. Without the memory term, the third state would be tanh(−0.4) ≈ −0.38; the state carried from the first two steps pulls it most of the way back toward zero.</p>
<p><strong>Key takeaway:</strong> feed-forward rows are independent; in an RNN the state carries across time.</p>`,
    tip: 'Contrast "rows are independent" (feed-forward) with "state carries across time" (recurrent) in one sentence.' },
  { q: 'Deep learning promises automatic feature learning. Why do most enterprise demand engines — o9\'s CML included — use gradient-boosted trees instead?',
    a: `<p><strong>Because demand data is mostly tabular, with a few years of history per series, and on that kind of data gradient-boosted trees are typically as accurate, much faster to train, easier to tune and easier to explain. Deep learning pays off when data is very large and features are hard to engineer.</strong></p>
<table>
<tr><th></th><th>Deep learning</th><th>Gradient-boosted trees</th></tr>
<tr><td>Best on</td><td>Very large data; images, text, long sequences</td><td>Tabular data: lags, calendar, promotions, prices, attributes</td></tr>
<tr><td>Features</td><td>Learns its own</td><td>Engineered (lags, windows, dates)</td></tr>
<tr><td>Training and tuning</td><td>Slower, more tuning</td><td>Faster, less tuning</td></tr>
<tr><td>Explainability</td><td>Harder</td><td>Gain and split importance, SHAP, stepwise decomposition</td></tr>
</table>
<ul>
<li><strong>What the course says deep learning offers for time series:</strong> stationarity is no longer a concern, and there is no need to set up hypotheses about the system in advance.</li>
<li><strong>What o9 uses (DP Product Guide):</strong> CML is built on decision-tree algorithms such as LightGBM and XGBoost, with extensive automatic feature engineering (lag, lag-window and date features).</li>
</ul>
<p><strong>Key takeaway:</strong> tie the choice to the shape of the data and to explainability, not to fashion.</p>`,
    tip: 'Tie the choice to data shape (tabular, moderate history) and to explainability, not to fashion.' },
];

export function mount(container) {
  container.innerHTML = createModuleShell({
    tag: 'Demand Planning · ML Forecasting',
    title: 'Neural Nets & RNNs',
    subtitle: 'Deep learning stacks simple units — weighted sums passed through activation functions — into networks that learn their own features. Backpropagation and a learning rate do the learning; recurrent networks add memory across time.',
    tabs: [
      { id: 'live', label: '🧠 Watch a network learn' },
      { id: 'nn', label: '🔗 Perceptrons to backprop', content: '<div id="dl-nn">' + prose('<p>Training the reference network…</p>') + '</div>' },
      { id: 'rnn', label: '🔁 RNNs for time series', content: rnnTab() },
      { id: 'iq', label: '🎯 Interview Q&A' },
    ],
  });
  container.querySelector('#tab-iq').innerHTML = createIQSection(IQ);
  return buildCanvas(container);
}

function buildCanvas(container) {
  const tab = container.querySelector('#tab-live');
  tab.innerHTML = canvasBlock({
    id: 'dl', height: 500,
    caption: 'A tiny neural network (written for this page — <b>not</b> the o9 engine, which in this tool is gradient-boosted trees) learns one store series from the ML panel. Inputs: the month as a point on a circle (sin, cos), a time index and the promotion flag. <b>Left:</b> the network — line thickness is the size of a weight, teal positive, pink negative — redrawn every epoch. <b>Right:</b> the loss (mean squared error, log scale) on the training months Y1–Y3 and the unseen Y4. <b>Bottom:</b> the series and the network\'s output.',
    controls: button('dl-play', '▶ Train') + button('dl-step', '+100 epochs') + button('dl-reset', '↺ Reset weights') + slider('dl-hidden', 'Hidden units', 2, 12, 1, 6),
    controls2: select('dl-lr', 'Learning rate', [{ value: '0.005', label: '0.005 (too small)' }, { value: '0.1', label: '0.1 (good)' }, { value: '0.5', label: '0.5 (fast)' }, { value: '3', label: '3 (too large)' }], '0.1') + select('dl-series', 'Series', SERIES, SERIES[0].value),
  }) + explainer(`
    <h3>What you're watching</h3>
    <p>Each <strong>epoch</strong> the network runs every training month forward, measures its error, sends the error backwards through the layers (backpropagation, the chain rule) and nudges every weight against its gradient by the learning rate. At first its output is nearly flat; the summer peak emerges as the hidden units specialise. With a <b>tiny learning rate</b> it crawls; with a <b>huge one</b> the steps overshoot and the loss jumps or explodes.</p>
    <p>Watch the test loss too: the network never sees Y4. With the trend input, extra hidden units can bend the line through the training noise and drift on the unseen year — the same overfitting story as boosted trees. Interview angle: same learning loop as any ML model — loss, gradient, step — with layers of non-linear units.</p>`);

  const canvas = tab.querySelector('#dl-canvas'), ctx = canvas.getContext('2d');
  const $ = s => tab.querySelector(s);
  let id = SERIES[0].value, hidden = 6, lr = 0.1, data = makeData(id), net, hist, raf = null, alive = true, hover = null, geo = null;
  const Xtr = () => data.X.slice(0, TRAIN), Ytr = () => data.Y.slice(0, TRAIN);

  function reset() {
    net = createNet(hidden, 7);
    hist = [{ epoch: 0, train: mse(net, Xtr(), Ytr()), test: mse(net, data.X.slice(TRAIN), data.Y.slice(TRAIN)) }];
  }

  function step(n) {
    for (let i = 0; i < n && net.epoch < MAX_EPOCHS; i++) {
      const l = trainEpoch(net, Xtr(), Ytr(), lr);
      if (!Number.isFinite(l) || l > 1e6) { hist.push({ epoch: net.epoch, train: Infinity, test: Infinity }); return false; }
      if (net.epoch % 10 === 0) hist.push({ epoch: net.epoch, train: mse(net, Xtr(), Ytr()), test: mse(net, data.X.slice(TRAIN), data.Y.slice(TRAIN)) });
    }
    return net.epoch < MAX_EPOCHS;
  }
  const diverged = () => !Number.isFinite(hist.at(-1).train);

  function drawNet() {
    const box = { x: 20, y: 30, w: 330, h: 220 };
    const inX = box.x + 46, hX = box.x + 165, oX = box.x + 300;
    const inY = [0, 1, 2, 3].map(k => box.y + 25 + k * 57), hY = Array.from({ length: hidden }, (_, j) => box.y + 10 + (j + 0.5) * (box.h - 20) / hidden);
    const oY = box.y + box.h / 2;
    const maxW = Math.max(1e-6, ...net.W1.flat().map(Math.abs), ...net.W2.map(Math.abs));
    const edge = (x1, y1, x2, y2, w) => {
      if (!Number.isFinite(w)) return;
      ctx.strokeStyle = w >= 0 ? C.teal : C.pink; ctx.globalAlpha = 0.25 + 0.7 * Math.min(1, Math.abs(w) / maxW);
      ctx.lineWidth = 0.5 + 4 * Math.min(1, Math.abs(w) / maxW);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1;
    };
    net.W1.forEach((w, j) => w.forEach((v, k) => edge(inX, inY[k], hX, hY[j], v)));
    net.W2.forEach((v, j) => edge(hX, hY[j], oX, oY, v));
    const node = (x, y, label, col) => { ctx.fillStyle = '#0F172A'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = DPV.text; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y); };
    ['sin', 'cos', 't', 'promo'].forEach((l, k) => { node(inX, inY[k], '', C.blue); ctx.fillStyle = DPV.text; ctx.font = '10px system-ui'; ctx.textAlign = 'right'; ctx.fillText(l, inX - 15, inY[k]); });
    hY.forEach((y, j) => node(hX, y, 'tanh', C.violet));
    node(oX, oY, 'ŷ', C.amber);
    ctx.fillStyle = DPV.muted; ctx.font = '9px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('inputs', inX, box.y + box.h + 6); ctx.fillText(`hidden layer (${hidden})`, hX, box.y + box.h + 6); ctx.fillText('output', oX, box.y + box.h + 6);
  }

  function draw() {
    clear(ctx);
    ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = DPV.text; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Epoch ${net.epoch}${diverged() ? ' — diverged: the learning rate is too large' : ''}`, 20, 16);
    drawNet();
    const pts = hist.filter(h => Number.isFinite(h.train));
    const logv = v => Math.log10(Math.max(1e-4, v));
    drawLegend(ctx, 420, 16, [{ label: 'Train loss (Y1–Y3)', color: C.blue }, { label: 'Test loss (Y4, unseen)', color: C.red }]);
    drawLineChart(ctx, { x: 440, y: 32, w: 360, h: 200 }, {
      labels: pts.map(h => String(h.epoch)), yFmt: v => (10 ** v < 0.01 ? (10 ** v).toExponential(0) : fmt(10 ** v, 2)),
      series: [{ values: pts.map(h => logv(h.train)), color: C.blue, width: 2 }, { values: pts.map(h => logv(h.test)), color: C.red, width: 2 }],
      yMin: -3, yMax: 1,
    });
    const out = data.X.map(x => forward(net, x).y * data.scale).map(v => (Number.isFinite(v) ? v : null));
    drawLegend(ctx, 56, 290, [{ label: `${id} actual`, color: DPV.actual }, { label: 'Network output', color: C.amber }]);
    geo = drawLineChart(ctx, { x: 56, y: 306, w: 744, h: 160 }, {
      labels: PANEL.labels.slice(0, 48), cursor: hover, yMin: 0, yMax: Math.max(...data.raw) * 1.3,
      series: [{ values: data.raw, color: DPV.actual, width: 1.5 }, { values: out, color: C.amber, width: 2.2 }],
      windows: [{ from: 0, to: TRAIN - 1, color: C.blue, alpha: 0.05, label: 'training months' }, { from: TRAIN, to: 47, color: C.red, alpha: 0.08, label: 'unseen' }],
    });
  }

  function ledger() {
    const last = hist.at(-1), first = hist[0];
    $('#dl-ledger').innerHTML = cards([
      { color: C.blue, title: 'Training loss', body: diverged() ? '<b>Diverged</b> — each step overshoots the minimum and the weights blow up.' : `<b>${fmt(last.train, 4)}</b> (started at ${fmt(first.train, 3)}) after ${net.epoch} epochs.` },
      { color: C.red, title: 'Test loss (Y4)', body: diverged() ? '—' : `<b>${fmt(last.test, 4)}</b> on months the network never saw.` },
      { color: C.violet, title: 'Size of the network', body: `<b>${hidden * 4 + hidden + hidden + 1}</b> weights and biases (4 × ${hidden} + ${hidden} + ${hidden} + 1) learned from ${TRAIN} months.` },
    ]);
  }

  function status() {
    const st = $('#dl-status');
    if (hover != null) {
      const v = forward(net, data.X[hover]).y * data.scale;
      st.textContent = `${PANEL.labels[hover]} · actual ${fmt(data.raw[hover])} · network ${Number.isFinite(v) ? fmt(v, 1) : '—'} · ${hover < TRAIN ? 'training month' : 'unseen month'}`;
    } else st.textContent = raf != null ? `training… epoch ${net.epoch} of ${MAX_EPOCHS}` : `Paused at epoch ${net.epoch} · learning rate ${lr} · press Train`;
  }

  function loop() {
    if (!alive) return;
    const more = step(net.epoch < 150 ? 1 : net.epoch < 600 ? 4 : 12) && !diverged();   // slow early, when the shape forms
    draw(); ledger(); status();
    raf = more ? requestAnimationFrame(loop) : null;
    if (!more) $('#dl-play').textContent = '▶ Train';
  }
  const stop = () => { if (raf != null) cancelAnimationFrame(raf); raf = null; $('#dl-play').textContent = '▶ Train'; };
  const restart = () => { stop(); data = makeData(id); reset(); draw(); ledger(); status(); };

  $('#dl-play').addEventListener('click', () => {
    if (raf != null) { stop(); status(); return; }
    if (diverged() || net.epoch >= MAX_EPOCHS) reset();
    $('#dl-play').textContent = '⏸ Pause'; raf = requestAnimationFrame(loop);
  });
  $('#dl-step').addEventListener('click', () => { if (!diverged()) step(100); draw(); ledger(); status(); });
  $('#dl-reset').addEventListener('click', restart);
  $('#dl-hidden').addEventListener('input', e => { hidden = +e.target.value; $('#dl-hidden-val').textContent = hidden; restart(); });
  $('#dl-lr').addEventListener('change', e => { lr = +e.target.value; restart(); });
  $('#dl-series').addEventListener('change', e => { id = e.target.value; restart(); });
  canvas.addEventListener('mousemove', e => { if (!geo) return; const p = canvasPoint(canvas, e); hover = p.y > 300 ? geo.tAt(p.x) : null; draw(); status(); });
  canvas.addEventListener('mouseleave', () => { hover = null; draw(); status(); });
  restart();
  $('#dl-play').textContent = '⏸ Pause'; raf = requestAnimationFrame(loop);   // start learning straight away

  // The reference runs for the theory tab take a moment; do them after paint.
  setTimeout(() => { if (alive) container.querySelector('#dl-nn').innerHTML = nnTab(FACTS()); }, 60);
  return () => { alive = false; stop(); };
}

function nnTab(f) {
  return scroll(
    section('Machine learning vs deep learning', 'Both learn from data; they differ in who designs the features.',
      table(['', 'Machine learning (e.g. boosted trees)', 'Deep learning (neural networks)'], [
        ['Features', 'Engineered: lags, windows, calendar, drivers', 'Learned inside the network from rawer inputs'],
        ['Data appetite', 'Moderate', 'Large'],
        ['Typical strength', 'Tabular business data', 'Images, text, long rich sequences'],
        ['Explainability', 'Importance, SHAP, stepwise', 'Harder; post-hoc methods'],
        ['In this tool / o9', 'The ML engine here and o9\'s CML (decision-tree based)', 'Taught as a concept on this page'],
      ])) +
    section('The perceptron', 'Inputs × weights → summation → activation → output.',
      table(['Part', 'What it does', 'Formula'], [
        ['Weights and bias', 'How strongly each input pushes the unit', 'z = w₁x₁ + w₂x₂ + … + b'],
        ['Sign / step activation', 'The original perceptron: fire or not', 'f(z) = +1 if z ≥ 0 else −1'],
        ['Sigmoid', 'Smooth 0–1 output; differentiable', 'σ(z) = 1 / (1 + e^(−z))'],
        ['Tanh (used here)', 'Smooth −1 to 1, centred on 0', 'tanh(z)'],
        ['Multilayer perceptron', 'Inputs → hidden layers → output, feed-forward (no feedback loops)', 'ŷ = W₂ · tanh(W₁x + b₁) + b₂'],
      ])) +
    section('Backpropagation, worked', 'One training example, one hidden unit (tanh), squared error.',
      prose('<p>Input x = 1, weights w₁ = 0.5, w₂ = 2, biases 0, target y = 1. <b>Forward:</b> z = 0.5, h = tanh(0.5) = 0.462, ŷ = 2 × 0.462 = 0.924, loss = (0.924 − 1)² = 0.0058. <b>Backward:</b> ∂L/∂ŷ = 2(ŷ − y) = −0.152. ∂L/∂w₂ = −0.152 × h = −0.070. Through the activation: ∂L/∂z = −0.152 × w₂ × (1 − h²) = −0.152 × 2 × 0.787 = −0.239, so ∂L/∂w₁ = −0.239 × x = −0.239. <b>Update</b> with learning rate 0.1: w₂ → 2.007, w₁ → 0.524. Both move to raise ŷ toward the target. That is the whole algorithm, repeated over every example and epoch.</p>')) +
    section('The learning rate — measured', `The page's network (4 → 6 → 1, ${f.params} parameters) on ROAD-BIKE @ N1, 3,000 epochs, same starting weights.`,
      cards([
        { color: C.green, title: 'Learning rate 0.1', body: `Training loss from <b>${fmt(f.good.start, 3)}</b> to <b>${fmt(f.good.train, 4)}</b>; test loss on the unseen year ${fmt(f.good.test, 4)}. Keep going to ${MAX_EPOCHS} epochs and the test loss bottoms out near epoch <b>${f.long.bestTestEpoch}</b> (${fmt(f.long.bestTest, 4)}) and rises to ${fmt(f.long.endTest, 4)} while training loss still falls (${fmt(f.long.endTrain, 4)}) — overfitting, in a network.` },
        { color: C.amber, title: 'Learning rate 0.005', body: `Still at <b>${fmt(f.slow.train, 4)}</b> after the same 3,000 epochs — the steps are too small to reach the minimum.` },
        { color: C.red, title: 'Learning rate 3', body: f.wildDiverged ? 'The steps overshoot the minimum: the loss oscillates or explodes instead of settling.' : 'Training is unstable.' },
      ]) + prose('<p>Picture the loss as a valley: the gradient says which way is down, the learning rate how far to step. Too small and you need thousands of steps; too large and you jump across the valley and climb the other side. Practical training adds momentum, adaptive step sizes and early stopping on a validation window.</p>')) +
    section('Why deep learning for time series — and why not', '',
      table(['Advantage claimed', 'Caveat in demand planning'], [
        ['Learns its own parameters and features automatically', 'Needs a lot of data; monthly demand per series is short'],
        ['Stationarity is not a concern', 'Still needs scaling and careful validation; trends can be extrapolated badly'],
        ['No hypotheses about the system needed', 'Harder to explain to planners; harder to debug'],
      ])) +
    section('Common misconceptions', '',
      table(['Belief', 'Reality'], [
        ['Neural networks are always the most accurate.', 'On tabular demand data, boosted trees are usually as good or better and much cheaper.'],
        ['More hidden units = better forecast.', 'More units fit training data better and can generalise worse — watch the test loss.'],
        ['Backpropagation is a different learning method from gradient descent.', 'Backpropagation computes the gradients; gradient descent uses them to update the weights.'],
        ['o9\'s ML forecast is a neural network.', 'The Guide describes CML as decision-tree based (LightGBM / XGBoost-style gradient boosting).'],
      ]))
  );
}

function rnnTab() {
  const ex = RNN_EXAMPLE, r = rnnForward(ex.xs, ex.w);
  return scroll(
    section('Recurrent neural networks', 'Feed-forward networks assume every data point is independent; RNNs are built for sequences, where the past shapes the future.',
      cards([
        { color: C.violet, title: 'Intuition', body: 'At each time step the network reads the new input <em>and</em> its own hidden state from the previous step — a running memory of the sequence so far.' },
        { color: C.blue, title: 'Shared weights', body: 'The same weights are applied at every step, so the network learns a rule for "how the next state follows", not a separate rule per month.' },
        { color: C.amber, title: 'Uses beyond forecasting', body: 'Language, speech and sentiment analysis — any data that arrives as a sequence.' },
      ])) +
    section('Forward propagation, worked', `One hidden unit: h<sub>t</sub> = tanh(w<sub>x</sub>x<sub>t</sub> + w<sub>h</sub>h<sub>t−1</sub> + b), ŷ<sub>t</sub> = w<sub>y</sub>h<sub>t</sub>, with w<sub>x</sub> = ${ex.w.wx}, w<sub>h</sub> = ${ex.w.wh}, b = ${ex.w.b}, w<sub>y</sub> = ${ex.w.wy}, h<sub>0</sub> = 0. Computed by the page's rnnForward().`,
      table(['t', 'x<sub>t</sub>', 'w<sub>x</sub>x<sub>t</sub> + w<sub>h</sub>h<sub>t−1</sub>', 'h<sub>t</sub>', 'ŷ<sub>t</sub>'], r.map((s, i) => {
        const prev = i ? r[i - 1].h : 0;
        return [String(i + 1), String(ex.xs[i]), `${ex.w.wx} × ${ex.xs[i]} + ${ex.w.wh} × ${fmt(prev, 3)} = ${fmt(ex.w.wx * ex.xs[i] + ex.w.wh * prev, 3)}`, fmt(s.h, 3), fmt(s.y, 3)];
      })) + prose('<p>At t = 3 the input is negative, yet the state is still pulled up by the memory of the first two steps. That carried state is what lets an RNN learn dependence between past and future values.</p>')) +
    section('Backward propagation through time', '', prose('<p>To train, the sequence is unrolled into a chain of identical steps and the loss at every output is backpropagated through the chain — the gradient for w<sub>h</sub> collects a term from every step. Because those terms multiply through many tanh derivatives (each below 1), gradients for long-ago steps shrink toward zero (<b>vanishing gradients</b>) or, with large weights, blow up. Gated designs (LSTM, GRU) add learned gates that decide what to keep and forget, which is why they are the practical choice for long sequences.</p>')) +
    section('RNNs vs the ML engine in this tool', '',
      table(['', 'RNN', 'Gradient-boosted trees with lag features'], [
        ['Memory of the past', 'Hidden state learned from the sequence', 'Explicit lag and rolling-window columns'],
        ['Multi-step forecasts', 'Unroll forward (recursive by nature)', 'Direct, recursive or hybrid strategy'],
        ['Drivers', 'Extra inputs per step', 'Extra columns per row'],
        ['Explainability', 'Hard', 'Importance, SHAP, stepwise'],
      ]) + prose('<p>The recursive ML strategy and an RNN share an idea — each step builds on the last — which is why both can accumulate error over long horizons. See <a href="#dp-cml-strategy">Direct · Recursive · Hybrid</a>.</p>'))
  );
}
