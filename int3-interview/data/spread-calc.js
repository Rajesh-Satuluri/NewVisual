// Interactive spread calculator for topic 7.3 (Spreading).
// Rules follow the IBPL Quick Reference (spreading rules) and the 840 Spread Scope tutorial.
window.INT3_SPREAD_CALC = (function () {
  var PRESETS = [
    { id: 'copy', label: 'Copy To Leaves: State 8 → cities', type: 'copy', parent: 8,
      note: 'From the IBPL Quick Reference: Gujarat = 8 is copied to Valsad and Ahmedabad. With Copy, the basis (UnitSold 4 and 6) is only a flag: cells with a non-empty, non-zero basis get the value. Clear a basis to see that child skipped. Suits Min, Max and Avg aggregations, not Sum.',
      rows: [['Valsad', '4', '', ''], ['Ahmedabad', '6', '', '']] },
    { id: 'self', label: 'Distribute, self basis: 15 over 4 / 6', type: 'dist', parent: 15,
      note: 'The measure is its own basis: current values 4 and 6 (total 10). The new total 15 keeps the 40/60 split.',
      rows: [['Child A', '4', '', ''], ['Child B', '6', '', '']] },
    { id: 'ratio', label: 'Distribute, basis measure: 18 by ratio 1 / 2', type: 'dist', parent: 18,
      note: 'Basis is another measure (UnitSoldRatio 1 and 2), so the split is one third / two thirds.',
      rows: [['Child A', '1', '', ''], ['Child B', '2', '', '']] },
    { id: 'null', label: 'First spread: empty basis → null basis used', type: 'dist', parent: 2200,
      note: 'The 840 tutorial: Order Forecast is its own basis but is still empty, so the Null Basis (Demand Quantity) decides the split. Change the total to 2500 and type the results into Basis to see the second spread use its own values.',
      rows: [['Bikes', '', '500', ''], ['Accessories', '', '300', ''], ['Clothing', '', '200', '']] },
    { id: 'equal', label: 'Both bases empty → equal split', type: 'dist', parent: 900,
      note: 'Basis and Null Basis sum to zero or empty, so every child gets an equal share and new intersections are created. This mirrors the Quick Reference example where Palmolive 80 over Cinthol (empty) and Breeze (0) gives 40 / 40.',
      rows: [['P1', '', '', ''], ['P2', '0', '', ''], ['P3', '', '', '']] },
    { id: 'assort', label: 'Assortment basis: only assorted children', type: 'dist', parent: 1000,
      note: 'Values go only where the Assortment Basis is not empty and greater than 0. P3 is not assorted, so it gets nothing even though it has basis.',
      rows: [['P1', '30', '', '1'], ['P2', '10', '', '1'], ['P3', '60', '', '0']] }
  ];

  function num(v) { if (v === '' || v == null) return null; var n = Number(v); return isNaN(n) ? null : n; }
  function fmt(n) { return Math.round(n * 100) / 100; }

  function compute(type, parent, rows) {
    var anyAssort = rows.some(function (r) { return num(r[3]) !== null; });
    var elig = rows.map(function (r) { var a = num(r[3]); return !anyAssort || (a !== null && a > 0); });
    var out = rows.map(function () { return null; });
    var nE = elig.filter(Boolean).length;
    var why = [];
    if (anyAssort) why.push('Assortment Basis is set, so only ' + nE + ' of ' + rows.length + ' children are eligible (not empty and > 0).');
    if (nE === 0) { why.push('No eligible child, so nothing is written.'); return { out: out, why: why }; }
    if (type === 'copy') {
      var skipped = 0;
      rows.forEach(function (r, i) { if (!elig[i]) return; if (num(r[1])) out[i] = parent; else skipped++; });
      why.push('Copy To Leaves: each eligible child whose basis is not empty and not 0 gets the parent value ' + parent + '. The basis is only a flag; its size plays no role.');
      if (skipped) why.push(skipped + ' child(ren) skipped because the basis flag is empty or 0.');
      return { out: out, why: why };
    }
    var col = null, sum = 0;
    [1, 2].some(function (c) {
      var s = 0; rows.forEach(function (r, i) { if (elig[i]) s += num(r[c]) || 0; });
      if (s !== 0) { col = c; sum = s; return true; } return false;
    });
    if (col === 1) why.push('Basis sums to ' + fmt(sum) + ' over the eligible children, so each child gets parent × its basis ÷ ' + fmt(sum) + '.');
    else if (col === 2) why.push('Basis is empty or sums to 0, so the Null Basis is used (sum ' + fmt(sum) + ').');
    else why.push('Basis and Null Basis are both empty or zero, so the value is split equally (' + fmt(parent / nE) + ' each) and new intersections are created.');
    rows.forEach(function (r, i) {
      if (!elig[i]) return;
      out[i] = col ? parent * (num(r[col]) || 0) / sum : parent / nE;
    });
    if (col) { var zero = rows.filter(function (r, i) { return elig[i] && !(num(r[col]) || 0); }).length; if (zero) why.push(zero + ' eligible child(ren) with an empty or 0 basis get 0.'); }
    return { out: out, why: why };
  }

  function html() {
    return '<details class="sc-wrap" open><summary>🧮 Spread calculator: see exactly what a spread writes</summary>' +
      '<div class="sc-body"><div class="sc-presets">' + PRESETS.map(function (p) { return '<button class="chip" data-p="' + p.id + '">' + p.label + '</button>'; }).join('') + '</div>' +
      '<p class="sc-note"></p>' +
      '<div class="sc-ctl"><label>Spreading type <select class="select sc-type"><option value="dist">Distribute To Leaves</option><option value="copy">Copy To Leaves</option></select></label>' +
      '<label>Value at the parent <input class="sc-parent" type="number" step="any"></label>' +
      '<button class="btn small sc-add">+ Child</button></div>' +
      '<div class="sc-tablewrap"><table class="sc-table"><thead><tr><th>Child</th><th>Basis</th><th>Null basis</th><th>Assortment basis</th><th>Result</th><th></th></tr></thead><tbody></tbody></table></div>' +
      '<ul class="sc-why"></ul>' +
      '<p class="sc-foot">Rules from the IBPL Quick Reference: proportional to the basis; if the basis sums to 0 or empty, the null basis; if both are empty, an equal split that creates new intersections; the assortment basis limits which children receive values. Rounding, locks and integer measures aren\'t modelled <em class="uv">(not in the source docs, verify)</em>.</p></div></details>';
  }

  function bind(root) {
    var wrap = root.querySelector('.sc-wrap'); if (!wrap) return;
    var state = null;
    var tbody = wrap.querySelector('tbody'), typeEl = wrap.querySelector('.sc-type'), parEl = wrap.querySelector('.sc-parent');
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function draw() {
      tbody.innerHTML = state.rows.map(function (r, i) {
        return '<tr>' + [0, 1, 2, 3].map(function (c) { return '<td><input data-r="' + i + '" data-c="' + c + '" value="' + esc(r[c]) + '"' + (c ? ' type="number" step="any"' : '') + '></td>'; }).join('') +
          '<td class="sc-res"></td><td><button class="sc-del" data-r="' + i + '" title="Remove">✕</button></td></tr>';
      }).join('');
      calc();
    }
    function calc() {
      var res = compute(state.type, num(parEl.value) || 0, state.rows);
      tbody.querySelectorAll('.sc-res').forEach(function (td, i) { td.textContent = res.out[i] === null ? '—' : fmt(res.out[i]); td.className = 'sc-res' + (res.out[i] === null ? ' sc-none' : ''); });
      var tot = res.out.reduce(function (a, b) { return a + (b || 0); }, 0);
      wrap.querySelector('.sc-why').innerHTML = res.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') +
        '<li>Sum of the children: ' + fmt(tot) + (state.type === 'copy' ? ' (with Copy, children don\'t add up to the parent)' : '') + '.</li>';
    }
    function load(p) {
      state = { type: p.type, rows: p.rows.map(function (r) { return r.slice(); }) };
      typeEl.value = p.type; parEl.value = p.parent;
      wrap.querySelector('.sc-note').textContent = p.note;
      wrap.querySelectorAll('.sc-presets .chip').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-p') === p.id); });
      draw();
    }
    wrap.querySelector('.sc-presets').addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return;
      load(PRESETS.filter(function (p) { return p.id === b.getAttribute('data-p'); })[0]);
    });
    tbody.addEventListener('input', function (e) { var t = e.target; if (!t.hasAttribute('data-r')) return; state.rows[+t.getAttribute('data-r')][+t.getAttribute('data-c')] = t.value; calc(); });
    tbody.addEventListener('click', function (e) { var b = e.target.closest('.sc-del'); if (!b) return; state.rows.splice(+b.getAttribute('data-r'), 1); draw(); });
    wrap.querySelector('.sc-add').addEventListener('click', function () { state.rows.push(['Child ' + (state.rows.length + 1), '', '', '']); draw(); });
    typeEl.addEventListener('change', function () { state.type = typeEl.value; calc(); });
    parEl.addEventListener('input', calc);
    load(PRESETS[1]);
  }
  return { html: html, bind: bind, compute: compute };
})();
