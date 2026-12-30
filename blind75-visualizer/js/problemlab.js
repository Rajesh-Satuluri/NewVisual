/*
 * problemlab.js — a generic "Practice" (coding problems) renderer that powers
 * any problem stack that shares the register()/all()/byCategory() registry shape:
 * currently SQL (window.SQLLAB) and PySpark (window.PYSPARK).
 *
 * It fills the shared shell (#nav sidebar, #main pane, #pyProgress box) on demand
 * and reuses the DSA app's CSS component classes so every stack looks native. It
 * renders the SUPERSET of problem fields, showing a section only when the current
 * problem actually has it (SQL schema/sample-data/expected-output/setup/walkthrough;
 * PySpark spark-internals/spark-SQL; shared examples/approaches/recall/notes/SRS).
 *
 * Progress is stored through the shared store with stack-namespaced ids
 * ("sql:<id>", "spark:<id>") so no two stacks can collide.
 */
(function () {
  var store = window.BLIND75.store;
  var md = window.BLIND75.md;

  // ---- per-stack configuration ------------------------------------------------
  var STACKS = {
    sql: {
      reg: function () { return window.SQLLAB; },
      lang: "sql",
      langLabel: "SQL",
      focusSolution: true,                         // open straight to Problem + Solution
      codePrimary: { key: "tsql", label: "T-SQL" },
      codeSecondary: { key: "clean", label: "Clean SQL" },
      importanceOf: function (p) { var m = (window.SQLLAB && window.SQLLAB.IMPORTANCE) || {}; return m[p.id] || "common"; },
      numberOf: function (p) { return p.number || ""; }
    },
    spark: {
      reg: function () { return window.PYSPARK; },
      lang: "python",
      langLabel: "PySpark",
      focusSolution: true,                         // open straight to Problem + Solution
      codePrimary: { key: "rcs", label: "Commented" },
      codeSecondary: { key: "plain", label: "Clean" },
      importanceOf: function (p) { var m = (window.PYSPARK && window.PYSPARK.IMPORTANCE) || {}; return m[p.lc] || "common"; },
      numberOf: function (p) { return p.lc != null ? "Q" + p.lc : ""; }
    },
    numpy: {
      reg: function () { return window.NUMPY; },
      lang: "python",
      langLabel: "NumPy",
      runnable: true,                              // Pyodide can execute NumPy in-browser
      codePrimary: { key: "rcs", label: "Commented" },
      codeSecondary: { key: "plain", label: "Clean" },
      importanceOf: function (p) { return p.importance || "common"; },
      numberOf: function (p) { return p.num != null ? "Q" + p.num : ""; }
    },
    pandas: {
      reg: function () { return window.PANDAS; },
      lang: "python",
      langLabel: "Pandas",
      runnable: true,                              // Pyodide can execute pandas in-browser
      codePrimary: { key: "rcs", label: "Commented" },
      codeSecondary: { key: "plain", label: "Clean" },
      importanceOf: function (p) { return p.importance || "common"; },
      numberOf: function (p) { return p.num != null ? "Q" + p.num : ""; }
    }
  };

  var IMP_META = {
    essential:  { label: "Essential",  stars: "★★★", cls: "imp-essential" },
    common:     { label: "Common",     stars: "★★",  cls: "imp-common" },
    occasional: { label: "Occasional", stars: "★",   cls: "imp-occasional" }
  };
  var STATUS_GLYPH = { "not-started": "○", "learning": "◐", "solved": "✓" };
  var STATUS_LABEL = { "not-started": "Not Started", "learning": "Learning", "solved": "Solved" };

  // ---- state ----
  var cur = { stack: null, id: null };
  var query = "";
  var groupMode = "pattern";   // "pattern" (byCategory) | "domain" (business subject) | "patterns35" (PDF 35-pattern taxonomy)
  var warmed = false;   // Pyodide preloaded once for runnable stacks
  var approachIndex = {};   // nsId -> selected approach index
  var fuseCache = {};       // stack -> Fuse

  // ---- dom helpers ----
  function el(id) { return document.getElementById(id); }
  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  function cfg() { return STACKS[cur.stack]; }
  function reg() { return cfg().reg(); }
  function nsId(id) { return cur.stack + ":" + id; }

  function all() { var r = reg(); return (r && r.all && r.all()) || []; }
  function groups() { var r = reg(); return (r && r.byCategory && r.byCategory()) || []; }
  function byId(id) { var found = null; all().forEach(function (p) { if (p.id === id) found = p; }); return found; }

  // ---- grouping lens: Pattern (byCategory) vs Domain (business subject) --------
  // A stack "supports domains" when its registry ships a DOMAINS map (lc -> domain)
  // plus a DOMAIN_ORDER. Only PySpark does today; every other stack silently keeps
  // the single Pattern lens and never shows the Group toggle.
  function supportsDomains() { var r = reg(); return !!(r && r.DOMAINS && r.DOMAIN_ORDER); }
  function groupsByDomain() {
    var r = reg(), map = r.DOMAINS || {}, order = r.DOMAIN_ORDER || [];
    var buckets = {}; order.forEach(function (d) { buckets[d] = []; });
    var extra = [];
    all().forEach(function (p) {
      // PySpark keys its domain map by question number (lc); SQL has no lc, so it
      // keys by the problem id. Pick whichever this stack ships.
      var key = map[p.lc != null ? p.lc : p.id];
      if (key && buckets[key]) buckets[key].push(p);
      else extra.push(p);   // safety net — should never fire (coverage is 100%)
    });
    var out = [];
    order.forEach(function (d) { if (buckets[d].length) out.push({ category: d, problems: buckets[d] }); });
    if (extra.length) out.push({ category: "Other", problems: extra });
    return out;
  }
  // ---- third lens: the PDF's 35 interview patterns (grouped by lc) -----------
  // A stack "supports patterns35" when its registry ships a PATTERNS35 map
  // (lc -> pattern label) plus a PATTERN35_ORDER. Only PySpark does today.
  function supportsPatterns35() { var r = reg(); return !!(r && r.PATTERNS35 && r.PATTERN35_ORDER); }
  function groupsByPatterns35() {
    var r = reg(), map = r.PATTERNS35 || {}, order = r.PATTERN35_ORDER || [], fam = r.PATTERN35_FAMILY || {};
    var buckets = {}; order.forEach(function (d) { buckets[d] = []; });
    var extra = [];
    all().forEach(function (p) {
      var key = map[p.lc != null ? p.lc : p.id];
      if (key && buckets[key]) buckets[key].push(p);
      else extra.push(p);   // any lc the PDF doesn't map -> "Other"
    });
    // Within each pattern, order by lc (the PDF's Q-order).
    order.forEach(function (d) { buckets[d].sort(function (a, b) { return (a.lc || 0) - (b.lc || 0); }); });
    var out = [];
    order.forEach(function (d) { if (buckets[d].length) out.push({ category: d, problems: buckets[d], family: fam[d] }); });
    if (extra.length) out.push({ category: "Other", problems: extra, family: "Other" });
    return out;
  }
  // The group set actually shown, honoring the current lens.
  function activeGroups() {
    if (groupMode === "patterns35" && supportsPatterns35()) return groupsByPatterns35();
    if (groupMode === "domain" && supportsDomains()) return groupsByDomain();
    return groups();
  }
  function groupIcon(name) {
    var r = reg();
    if (groupMode === "patterns35" && r.PATTERN35_ICON) return r.PATTERN35_ICON[name] || "•";
    if (groupMode === "domain" && r.DOMAIN_ICON) return r.DOMAIN_ICON[name] || "•";
    return (r.CATEGORY_ICON && r.CATEGORY_ICON[name]) || "•";
  }

  // ---- 35-pattern overview pseudo-entries ------------------------------------
  // Each pattern that ships theory gets a "__p35__NN" pseudo-record shown atop
  // its sidebar group in the "35 Patterns" lens. It is NOT a real problem (not in
  // all(), not counted, not in search / prev-next) — just a readable explainer
  // page rendered in the main panel (mirrors app.js's pattern-intro mechanism).
  function isP35Id(id) { return typeof id === "string" && id.indexOf("__p35__") === 0; }
  function patternIntroId(label) { var m = /^(\d+)/.exec(label); return "__p35__" + (m ? m[1] : label); }
  function patternTheory() { var r = reg(); return (r && r.PATTERN35_THEORY) || {}; }
  function patternIntroRec(label) {
    var t = patternTheory()[label];
    if (!t) return null;
    return { id: patternIntroId(label), isPatternIntro: true, patternLabel: label, theory: t };
  }
  function patternIntroById(id) {
    if (!supportsPatterns35()) return null;
    var order = (reg().PATTERN35_ORDER) || [];
    for (var i = 0; i < order.length; i++) if (patternIntroId(order[i]) === id) return patternIntroRec(order[i]);
    return null;
  }
  function problemsInPattern(label) {
    var gs = groupsByPatterns35();
    for (var i = 0; i < gs.length; i++) if (gs[i].category === label) return gs[i].problems;
    return [];
  }
  // Backlink: the 35-pattern explainer that teaches a given problem (or null).
  function patternIntroForProblem(p) {
    if (!p || !supportsPatterns35()) return null;
    var label = (reg().PATTERNS35 || {})[p.lc != null ? p.lc : p.id];
    if (!label) return null;
    var rec = patternIntroRec(label);   // null when that pattern ships no theory
    return rec ? { id: rec.id, label: label } : null;
  }

  // ---- cross-link a practice problem back to the Learn concepts that teach it ----
  // Same stack key drives both workspaces (sql/spark/numpy/pandas), so we match the
  // problem's descriptive fields against each concept topic's matchTags.
  function relatedConcepts(p) {
    var LEARN = window.LEARN;
    if (!LEARN || !LEARN.hasContent || !LEARN.hasContent(cur.stack)) return [];
    var m = p.meta || {};
    var hay = [p.category, p.title, m.pattern, m.technique, m.functions, m.transformation, m.sqlConcept]
      .join(" ").toLowerCase();
    var out = [], seen = {};
    LEARN.all(cur.stack).forEach(function (t) {
      var tags = t.matchTags || [];
      for (var i = 0; i < tags.length; i++) {
        var tag = String(tags[i]).toLowerCase();
        if (tag && hay.indexOf(tag) !== -1) { if (!seen[t.id]) { out.push(t); seen[t.id] = true; } break; }
      }
    });
    return out.slice(0, 4);
  }

  // ---- search (Fuse per stack) ----
  function fuseFor(stack) {
    if (fuseCache[stack]) return fuseCache[stack];
    var list = (STACKS[stack].reg().all && STACKS[stack].reg().all()) || [];
    fuseCache[stack] = new Fuse(list, {
      includeScore: true, threshold: 0.38, ignoreLocation: true,
      keys: [
        { name: "title", weight: 0.4 }, { name: "category", weight: 0.2 },
        { name: "meta.pattern", weight: 0.2 }, { name: "meta.sqlConcept", weight: 0.15 },
        { name: "meta.functions", weight: 0.15 }, { name: "meta.transformation", weight: 0.15 },
        { name: "difficulty", weight: 0.1 }
      ]
    });
    return fuseCache[stack];
  }
  // Value-getters so the shared LABFILTERS model can filter this stack's problems
  // (status lives under the stack-namespaced id).
  var PL_GETTERS = {
    difficulty: function (p) { return p.difficulty; },
    status: function (p) { return store.getStatus(nsId(p.id)); },
    importance: function (p) { return cfg().importanceOf(p); },
    isReview: function (p) { return store.isReview(nsId(p.id)); },
    isDue: function (p) { return store.isDue(nsId(p.id)); }
  };
  function visibleList() {
    var base = query.trim() ? fuseFor(cur.stack).search(query.trim()).map(function (r) { return r.item; }) : all();
    if (window.LABFILTERS) base = base.filter(function (p) { return window.LABFILTERS.passes(p, PL_GETTERS); });
    return base;
  }
  // The visible problems in the exact order the sidebar lays them out (current
  // grouping lens + search + filters). Prev/Next walk THIS so stepping through
  // problems follows the Group-by / filtered list the user is looking at. Falls
  // back to the full list if the current problem is filtered out of view.
  function orderedVisibleList() {
    var vis = {}; visibleList().forEach(function (p) { vis[p.id] = true; });
    var out = [];
    activeGroups().forEach(function (g) {
      g.problems.forEach(function (p) { if (vis[p.id]) out.push(p); });
    });
    for (var i = 0; i < out.length; i++) if (out[i].id === cur.id) return out;
    return all();
  }
  function capDiff(d) { return d ? (String(d).charAt(0).toUpperCase() + String(d).slice(1).toLowerCase()) : ""; }
  function updateFilterCounts() {
    // Cross-filtered counts: each chip reflects the other active facets, so the
    // numbers always match the list you see when filters are combined.
    if (window.LABFILTERS) window.LABFILTERS.setCountsFrom(all(), PL_GETTERS);
  }

  // ---- indent guides (mirrors app.js) ----
  function addIndentGuides(codeEl) {
    var TAB = 4, lines = codeEl.innerHTML.split("\n");
    for (var i = 0; i < lines.length; i++) {
      var m = /^( +)/.exec(lines[i]);
      if (!m) continue;
      var n = m[1].length, rest = lines[i].slice(n), out = "";
      for (var c = 0; c < n; c += TAB) { var w = Math.min(TAB, n - c); out += '<span class="ind-g">' + new Array(w + 1).join(" ") + "</span>"; }
      lines[i] = out + rest;
    }
    codeEl.innerHTML = lines.join("\n");
  }
  // `ident` (optional) = { id, ai, mode } identifies a solution block so edits can
  // be locked/unlocked and persisted per problem+approach+mode (id is already
  // stack-namespaced via nsId). Blocks without an ident render read-only.
  function codeBlock(src, lang, ident) {
    lang = lang || cfg().lang;
    var wrap = h("div", { class: "code-wrap" });
    var bar = h("div", { class: "code-bar" });
    bar.appendChild(h("span", { class: "code-lang" }, cfg().langLabel));
    var actions = h("div", { class: "code-actions" });
    bar.appendChild(actions);
    var body = h("div", { class: "code-body" });
    wrap.appendChild(bar); wrap.appendChild(body);

    var editing = false;   // lock state is per-block, starts LOCKED every render
    function savedEdit() { return ident ? store.getCodeEdit(ident.id, ident.ai, ident.mode) : null; }
    function currentSource() { var e = savedEdit(); return e != null ? e : src; }

    function render() {
      body.innerHTML = ""; actions.innerHTML = "";
      var edited = savedEdit() != null;
      if (edited) {
        actions.appendChild(h("span", { class: "code-edited", title: "This code was edited locally" }, "edited"));
      }
      var ta;
      if (ident) {
        var lock = h("button", { class: "code-mini lock" + (editing ? " on" : "") }, editing ? "🔓 Editing" : "🔒 Locked");
        lock.title = editing ? "Lock to stop editing (changes are saved)" : "Unlock to edit this code";
        lock.addEventListener("click", function () { editing = !editing; render(); });
        actions.appendChild(lock);
      }
      var copy = h("button", { class: "copy-btn" }, "Copy");
      copy.addEventListener("click", function () {
        var text = editing && ta ? ta.value : currentSource();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(flash, flash);
        else flash();
        function flash() { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy"; }, 1200); }
      });
      actions.appendChild(copy);

      if (editing) {
        ta = h("textarea", { class: "code-edit", spellcheck: "false", wrap: "off", autocomplete: "off" });
        ta.value = currentSource();
        var fit = function () { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };
        ta.addEventListener("input", function () {
          fit();
          if (ta.value === src) store.clearCodeEdit(ident.id, ident.ai, ident.mode);
          else store.setCodeEdit(ident.id, ident.ai, ident.mode, ta.value);
        });
        ta.addEventListener("keydown", function (e) {
          if (e.key === "Tab") { e.preventDefault(); var s = ta.selectionStart, en = ta.selectionEnd; ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + 4; ta.dispatchEvent(new Event("input")); }
        });
        body.appendChild(ta);
        setTimeout(function () { fit(); ta.focus({ preventScroll: true }); }, 0);
      } else {
        var pre = h("pre", { class: "code-pre" });
        var code = h("code", { class: "language-" + lang });
        code.textContent = currentSource();
        pre.appendChild(code); body.appendChild(pre);
        if (window.Prism) { try { window.Prism.highlightElement(code); } catch (e) {} }
        if (lang === "python") addIndentGuides(code);
      }
    }
    render();
    return wrap;
  }

  // ---- editable logic block (mirrors codeBlock) ------------------------------
  // The "Complete Logic" write-up renders as Markdown, but the reader can unlock
  // it and rewrite it in their own words for active recall. Edits are saved per
  // problem + approach (id is already stack-namespaced via nsId) and can be
  // reset back to the original at any time. `ident` = { id, ai }.
  function logicBlock(srcMd, ident) {
    var wrap = h("div", { class: "logic-wrap" });
    var bar = h("div", { class: "logic-bar" });
    bar.appendChild(h("span", { class: "logic-tag" }, "Logic"));
    var actions = h("div", { class: "code-actions" });
    bar.appendChild(actions);
    var body = h("div", { class: "logic-body" });
    wrap.appendChild(bar); wrap.appendChild(body);

    var editing = false;   // starts LOCKED every render
    function savedEdit() { return store.getLogicEdit(ident.id, ident.ai); }
    function currentSource() { var e = savedEdit(); return e != null ? e : srcMd; }

    function render() {
      body.innerHTML = ""; actions.innerHTML = "";
      // Mark the wrap while editing so a capped logic section moves its scroll
      // onto the textarea (native caret-follow) instead of the prose container.
      wrap.classList.toggle("editing", editing);
      var edited = savedEdit() != null;
      if (edited) {
        actions.appendChild(h("span", { class: "code-edited", title: "This logic was edited locally" }, "edited"));
      }
      // Copy the logic (its Markdown source) to the clipboard. Hidden while
      // editing — the textarea already supports native select/copy.
      if (!editing) {
        var copyBtn = h("button", { class: "code-mini copy-logic", title: "Copy this logic to the clipboard" }, "⧉ Copy");
        var copyTimer = null;
        copyBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          var text = currentSource();
          function flash() {
            copyBtn.textContent = "✓ Copied"; copyBtn.classList.add("on");
            if (copyTimer) clearTimeout(copyTimer);
            copyTimer = setTimeout(function () { copyBtn.textContent = "⧉ Copy"; copyBtn.classList.remove("on"); }, 1300);
          }
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(flash, flash);
          else {
            var tmp = document.createElement("textarea");
            tmp.value = text; document.body.appendChild(tmp); tmp.select();
            try { document.execCommand("copy"); } catch (e2) {}
            document.body.removeChild(tmp); flash();
          }
        });
        actions.appendChild(copyBtn);
      }
      var lock = h("button", { class: "code-mini lock" + (editing ? " on" : "") }, editing ? "🔓 Editing" : "✏️ Edit");
      lock.title = editing ? "Lock to stop editing (changes are saved)" : "Unlock to rewrite this logic in Markdown";
      lock.addEventListener("click", function () {
        // Carry the reading position across the read<->edit swap so a mid-logic
        // Edit opens where you were, not scrolled back to the top. The read
        // scroller is .logic-body (capped); the edit scroller is the textarea.
        var curEl = editing ? body.querySelector(".logic-edit") : body;
        var denom = curEl ? curEl.scrollHeight - curEl.clientHeight : 0;
        var frac = denom > 0 ? curEl.scrollTop / denom : 0;
        editing = !editing;
        render();
        // Defer past render()'s own focus/fit (both on setTimeout 0) so our
        // restore wins. When entering edit, also place the caret near the same
        // spot so the first keystroke doesn't snap the view back to the top.
        setTimeout(function () {
          var next = editing ? body.querySelector(".logic-edit") : body;
          if (!next) return;
          if (editing && next.value) {
            var pos = Math.round(frac * next.value.length);
            try { next.setSelectionRange(pos, pos); } catch (e) {}
          }
          var d = next.scrollHeight - next.clientHeight;
          next.scrollTop = d > 0 ? Math.round(frac * d) : 0;
        }, 0);
      });
      actions.appendChild(lock);

      if (editing) {
        var ta = h("textarea", { class: "logic-edit", spellcheck: "false", autocomplete: "off" });
        ta.value = currentSource();
        var fit = function () { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };
        ta.addEventListener("input", function () {
          fit();
          if (ta.value === srcMd) store.clearLogicEdit(ident.id, ident.ai);
          else store.setLogicEdit(ident.id, ident.ai, ta.value);
        });
        ta.addEventListener("keydown", function (e) {
          if (e.key === "Tab") { e.preventDefault(); var s = ta.selectionStart, en = ta.selectionEnd; ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + 2; ta.dispatchEvent(new Event("input")); }
        });
        body.appendChild(ta);
        setTimeout(function () { fit(); ta.focus({ preventScroll: true }); }, 0);
      } else {
        var node = h("div", { class: "md logic" });
        node.innerHTML = md(currentSource());
        body.appendChild(node);
      }
    }
    render();
    return wrap;
  }

  // ---- runnable editor (Pyodide) — used by python-family practice stacks ----
  function runnableEditor(initial) {
    var box = h("div", { class: "pyplay" });
    var ta = h("textarea", { class: "pyplay-code", spellcheck: "false" });
    ta.value = initial || "";
    ta.rows = Math.min(Math.max((initial || "").split("\n").length + 1, 4), 22);
    var bar = h("div", { class: "run-bar" });
    var btn = h("button", { class: "chip-btn run-btn" }, "▶ Run");
    var hint = h("span", { class: "run-hint muted" }, "runs in your browser · edit & re-run freely");
    var out = h("pre", { class: "run-out", hidden: "hidden" });
    btn.addEventListener("click", function () {
      if (window.PYRUN) window.PYRUN.run(ta.value, out, btn);
      else { out.hidden = false; out.textContent = "Python runtime unavailable."; }
    });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Tab") { e.preventDefault(); var s = ta.selectionStart, en = ta.selectionEnd; ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + 4; }
    });
    bar.appendChild(btn); bar.appendChild(hint);
    box.appendChild(ta); box.appendChild(bar); box.appendChild(out);
    return box;
  }

  // ---- collapsible section (matches DSA/py, smooth px-height) ----
  // Sections that stay open on a "focus-solution" stack (SQL / PySpark): the
  // problem statement and the solution. Everything else opens collapsed so the
  // page lands on description + code, which is what SQL/Spark users want.
  var FOCUS_KEEP = { description: 1, code: 1 };
  function section(key, title, bodyNode, opts) {
    opts = opts || {};
    var collapsed = !!opts.collapsed || (cfg().focusSolution && !FOCUS_KEEP[key]);
    var sec = h("section", { class: "prob-section" + (collapsed ? " collapsed" : ""), "data-key": key });
    var head = h("button", { class: "sec-head" });
    head.innerHTML = '<span class="sec-caret">▾</span><span class="sec-title">' + esc(title) + "</span>" +
      (opts.badge ? '<span class="sec-badge">' + esc(opts.badge) + "</span>" : "");
    var outer = h("div", { class: "sec-body-outer" });
    if (collapsed) outer.style.height = "0px";
    var body = h("div", { class: "sec-body" });
    body.appendChild(bodyNode);
    outer.appendChild(body);
    head.addEventListener("click", function () {
      var willOpen = sec.classList.contains("collapsed");
      var startH = outer.getBoundingClientRect().height;
      outer.style.height = startH + "px";
      outer.getBoundingClientRect();
      sec.classList.toggle("collapsed", !willOpen);
      outer.style.height = (willOpen ? body.getBoundingClientRect().height : 0) + "px";
      var done = function (e) { if (e.propertyName !== "height") return; outer.removeEventListener("transitionend", done); if (willOpen) outer.style.height = "auto"; };
      outer.addEventListener("transitionend", done);
    });
    sec.appendChild(head); sec.appendChild(outer);
    return sec;
  }

  // ---- a simple data table (columns + rows of scalars) ----
  function dataTable(columns, rows) {
    var scroller = h("div", { class: "lab-table-scroll" });
    var t = h("table", { class: "lab-table" });
    var thead = "<thead><tr>";
    (columns || []).forEach(function (c) { thead += "<th>" + esc(c) + "</th>"; });
    thead += "</tr></thead>";
    var tb = "<tbody>";
    (rows || []).forEach(function (r) {
      tb += "<tr>";
      r.forEach(function (v) { tb += "<td>" + (v === null ? "<span class='lab-null'>NULL</span>" : esc(v)) + "</td>"; });
      tb += "</tr>";
    });
    tb += "</tbody>";
    t.innerHTML = thead + tb;
    scroller.appendChild(t);
    return scroller;
  }
  function schemaTable(tbl) {
    var wrap = h("div", { class: "lab-schema" });
    wrap.appendChild(h("div", { class: "lab-schema-name" }, esc(tbl.name)));
    var rows = (tbl.columns || []).map(function (c) {
      return [c.name, c.type + (c.note ? "  · " + c.note : "")];
    });
    wrap.appendChild(dataTable(["Column", "Type"], rows));
    return wrap;
  }

  // ---- LeetCode-style schema + sample-data layout ----
  // Pair each table's schema (Column/Type) with its sample rows in one compact
  // card, then lay the cards out in a responsive grid so narrow SQL tables sit
  // side by side instead of each stretching full width with a dead right gutter.
  // Tables are matched by name (schema[].name <-> sampleData[].table); a table
  // present in only one of the two still renders what it has.
  function schemaDataGrid(p) {
    var grid = h("div", { class: "lab-schema-grid" });
    var schema = p.schema || [], sample = p.sampleData || [];
    var order = [], seen = {};
    schema.forEach(function (t) { if (!seen[t.name]) { seen[t.name] = true; order.push(t.name); } });
    sample.forEach(function (t) { if (!seen[t.table]) { seen[t.table] = true; order.push(t.table); } });
    function findSchema(n) { for (var i = 0; i < schema.length; i++) if (schema[i].name === n) return schema[i]; return null; }
    function findSample(n) { for (var i = 0; i < sample.length; i++) if (sample[i].table === n) return sample[i]; return null; }
    order.forEach(function (name) {
      var card = h("div", { class: "lab-tbl-card" });
      card.appendChild(h("div", { class: "lab-tbl-card-name" }, esc(name)));
      // schema definition (Column/Type) and sample rows sit side by side so each
      // narrow table fills the card's width instead of stacking into a tall column;
      // wraps back to stacked when the card is too narrow.
      var cols = h("div", { class: "lab-tbl-cols" });
      var sc = findSchema(name);
      if (sc) {
        var defRows = (sc.columns || []).map(function (c) { return [c.name, c.type + (c.note ? "  · " + c.note : "")]; });
        var def = h("div", { class: "lab-tbl-def" });
        def.appendChild(h("div", { class: "lab-tbl-sub" }, "Schema"));
        def.appendChild(dataTable(["Column", "Type"], defRows));
        cols.appendChild(def);
      }
      var sm = findSample(name);
      if (sm) {
        var smp = h("div", { class: "lab-tbl-smp" });
        smp.appendChild(h("div", { class: "lab-tbl-sub" }, sc ? "Sample rows" : "Sample data"));
        var box = h("div", { class: "lab-sample-box" });
        box.appendChild(dataTable(sm.columns, sm.rows));
        smp.appendChild(box);
        cols.appendChild(smp);
      }
      card.appendChild(cols);
      grid.appendChild(card);
    });
    return grid;
  }

  // ============================================================ SIDEBAR
  // Collapse state is namespaced by lens so Pattern and Domain remember their own
  // open/closed sections independently (and "Other" can never clash across lenses).
  function catCollapseKey(cat) {
    var pre = groupMode === "domain" ? "dom::" : (groupMode === "patterns35" ? "p35::" : "");
    return cur.stack + "::" + pre + cat;
  }
  function renderSidebar() {
    var nav = el("nav");
    if (!nav) return;
    updateFilterCounts();
    nav.innerHTML = "";

    // Group-by lens toggle. Pattern is always available; Domain and the PDF's
    // "35 Patterns" lens appear only when the stack ships their maps. With 3+
    // buttons the control wraps to a full-width row (gb-wrap) so nothing overflows.
    var modes = [["pattern", "Pattern"]];
    if (supportsDomains()) modes.push(["domain", "Domain"]);
    if (supportsPatterns35()) modes.push(["patterns35", "35 Patterns"]);
    if (modes.length > 1) {
      var gb = h("div", { class: "nav-groupby" + (modes.length >= 3 ? " gb-wrap" : "") });
      gb.appendChild(h("span", { class: "ngb-label" }, "Group by"));
      var seg = h("div", { class: "ngb-seg" });
      modes.forEach(function (m) {
        var b = h("button", { class: "ngb-btn" + (groupMode === m[0] ? " on" : ""), "data-mode": m[0] }, m[1]);
        b.addEventListener("click", function () {
          if (groupMode === m[0]) return;
          groupMode = m[0];
          store.setPref("labGroupMode_" + cur.stack, groupMode);
          renderSidebar();
          if (window.BLIND75 && window.BLIND75.updateToggleAllIcon) window.BLIND75.updateToggleAllIcon();
        });
        seg.appendChild(b);
      });
      gb.appendChild(seg);
      nav.appendChild(gb);
    }

    var vis = {}; visibleList().forEach(function (p) { vis[p.id] = true; });
    var lastFamily = null;
    activeGroups().forEach(function (g) {
      var matching = g.problems.filter(function (p) { return vis[p.id]; });
      if (!matching.length) return;
      // In the "35 Patterns" lens, print a thin family divider above the first
      // visible pattern of each of the PDF's 7 families.
      if (groupMode === "patterns35" && g.family && g.family !== lastFamily) {
        nav.appendChild(h("div", { class: "cat-family-divider" },
          '<span class="cfd-label">' + esc(g.family) + "</span>"));
        lastFamily = g.family;
      }
      var collapsed = store.isCatCollapsed(catCollapseKey(g.category));
      var solved = matching.filter(function (p) { return store.getStatus(nsId(p.id)) === "solved"; }).length;
      var block = h("div", { class: "cat-block" + (collapsed ? " collapsed" : ""), "data-cat": g.category });
      var header = h("button", { class: "cat-header" });
      var icon = groupIcon(g.category);
      header.innerHTML =
        '<span class="cat-caret">▾</span><span class="cat-icon">' + icon + "</span>" +
        '<span class="cat-name">' + esc(g.category) + "</span>" +
        '<span class="cat-count">' + solved + "/" + matching.length + "</span>";
      block.appendChild(header);
      var pctc = matching.length ? Math.round((solved / matching.length) * 100) : 0;
      block.appendChild(h("div", { class: "cat-prog" }, '<i style="width:' + pctc + '%"></i>'));
      var outer = h("div", { class: "cat-list-outer" });
      if (collapsed) outer.style.height = "0px";
      var list = h("div", { class: "cat-list" });
      // In the "35 Patterns" lens, a 📖 overview entry sits atop each pattern's
      // problems (only when that pattern ships an explainer).
      if (groupMode === "patterns35") {
        var introRec = patternIntroRec(g.category);
        if (introRec) {
          var introItem = h("a", { class: "nav-item nav-intro" + (cur.id === introRec.id ? " active" : ""), href: "#", "data-id": introRec.id });
          introItem.innerHTML =
            '<span class="st ni-intro-ic" title="Pattern explainer">📖</span>' +
            '<span class="ni-title ni-intro-t">Overview — how this pattern works</span>';
          introItem.addEventListener("click", (function (rid) {
            return function (e) { e.preventDefault(); window.BLIND75.goTo("practice", cur.stack, rid); };
          })(introRec.id));
          list.appendChild(introItem);
        }
      }
      matching.forEach(function (p) {
        var st = store.getStatus(nsId(p.id));
        var item = h("a", { class: "nav-item" + (p.id === cur.id ? " active" : ""), href: "#", "data-id": p.id });
        var imp = cfg().importanceOf(p);
        var impDot = imp === "occasional" ? "" : '<span class="ni-imp ' + IMP_META[imp].cls + '">●</span>';
        item.innerHTML =
          '<span class="st st-' + st + '">' + STATUS_GLYPH[st] + "</span>" +
          '<span class="ni-title">' + esc(p.title) + "</span>" +
          (store.isReview(nsId(p.id)) ? '<span class="ni-review">★</span>' : "") + impDot +
          '<span class="ni-diff d-' + String(p.difficulty).toLowerCase() + '">' + String(p.difficulty).charAt(0) + "</span>";
        item.addEventListener("click", function (e) { e.preventDefault(); window.BLIND75.goTo("practice", cur.stack, p.id); });
        list.appendChild(item);
      });
      outer.appendChild(list);
      block.appendChild(outer);
      header.addEventListener("click", function () {
        var willOpen = block.classList.contains("collapsed");
        var startH = outer.getBoundingClientRect().height;
        outer.style.height = startH + "px"; outer.getBoundingClientRect();
        block.classList.toggle("collapsed", !willOpen);
        outer.style.height = (willOpen ? list.getBoundingClientRect().height : 0) + "px";
        var done = function (ev) { if (ev.propertyName !== "height") return; outer.removeEventListener("transitionend", done); if (willOpen) outer.style.height = "auto"; };
        outer.addEventListener("transitionend", done);
        store.setCatCollapsed(catCollapseKey(g.category), !willOpen);
      });
      nav.appendChild(block);
    });
    if (!nav.querySelector(".cat-block")) nav.appendChild(h("div", { class: "nav-empty" }, "No problems match your search / filters."));
  }

  // ============================================================ PROGRESS
  function renderProgress() {
    var box = el("pyProgress");
    if (!box) return;
    // OVERALL bar — the master goal; always the whole stack, never moves.
    var list = all();
    var ids = list.map(function (p) { return nsId(p.id); });
    var solved = list.filter(function (p) { return store.getStatus(nsId(p.id)) === "solved"; }).length;
    var learning = list.filter(function (p) { return store.getStatus(nsId(p.id)) === "learning"; }).length;
    var pct = list.length ? Math.round((solved / list.length) * 100) : 0;
    var due = store.countDue(ids);
    var html =
      '<div class="py-prog-head"><span class="py-prog-title">' + esc(cfg().langLabel) + ' · Practice</span>' +
      '<span class="py-prog-pct">' + pct + '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="py-prog-foot muted">' + solved + ' solved · ' + learning + ' learning · ' + list.length + ' total' +
      (due ? ' · <b>' + due + ' due</b>' : '') + '</div>';

    // IN-VIEW bar — appears only when a filter or search narrows the list, so it
    // never duplicates the overall bar. Shows how far you are through THIS slice.
    var filtered = (query && query.trim()) || (window.LABFILTERS && window.LABFILTERS.anyActive());
    if (filtered) {
      var view = visibleList();
      var vSolved = view.filter(function (p) { return store.getStatus(nsId(p.id)) === "solved"; }).length;
      var vPct = view.length ? Math.round((vSolved / view.length) * 100) : 0;
      html +=
        '<div class="py-inview">' +
        '<div class="py-inview-head"><span class="py-inview-title">◐ In view</span>' +
        '<span class="py-inview-pct">' + vPct + '%</span></div>' +
        '<div class="progress-track inview-track"><div class="progress-fill inview-fill" style="width:' + vPct + '%"></div></div>' +
        '<div class="py-inview-foot">' + vSolved + ' / ' + view.length + ' solved in this filter</div>' +
        '</div>';
    }
    box.innerHTML = html;
    box.hidden = false;
  }

  // ============================================================ PROBLEM PAGE
  var GRADES = [
    { key: "again", label: "Again", hint: "Blanked / wrong", cls: "g-again" },
    { key: "hard", label: "Hard", hint: "Right, but a struggle", cls: "g-hard" },
    { key: "good", label: "Good", hint: "Recalled with effort", cls: "g-good" },
    { key: "easy", label: "Easy", hint: "Instant / trivial", cls: "g-easy" }
  ];

  // (Re)build the switcher + logic + code sections into `apWrap`, in place.
  // Preserves the reader's scroll position across the rebuild so switching
  // approach or code dialect never nudges the viewport.
  function fillApproaches(apWrap, p, nid, approaches) {
    var mainEl = el("main"), y = mainEl ? mainEl.scrollTop : null;
    apWrap.innerHTML = "";
    var ai = Math.min(approachIndex[nid], approaches.length - 1); if (ai < 0) ai = 0;
    if (approaches.length > 1) {
      var switcher = h("div", { class: "approach-switch" });
      approaches.forEach(function (a, i) {
        var b = h("button", { class: "app-tab" + (i === ai ? " active" : "") }, esc(a.name));
        b.addEventListener("click", function () { approachIndex[nid] = i; fillApproaches(apWrap, p, nid, approaches); });
        switcher.appendChild(b);
      });
      apWrap.appendChild(switcher);
    }
    var a = approaches[ai] || {};
    if (a.logic) {
      var logicSec = section("logic", "Complete Logic — " + (a.name || "Approach"), logicBlock(a.logic, { id: nid, ai: ai }));
      // Cap the expanded logic (fixed height + internal scroll, pinned bar) on
      // the SQL and PySpark practice tabs, matching the DSA app.
      if (cur.stack === "sql" || cur.stack === "spark") logicSec.classList.add("logic-capped");
      apWrap.appendChild(logicSec);
    }
    var codeArea = h("div", { class: "code-area" });
    var pk = cfg().codePrimary, sk = cfg().codeSecondary;
    var hasSecondary = sk && a[sk.key] && a[sk.key] !== a[pk.key];
    var mode = store.getPref("labCodeMode_" + cur.stack) || "primary";
    if (mode === "secondary" && !hasSecondary) mode = "primary";
    if (hasSecondary) {
      var toggle = h("div", { class: "code-toggle" });
      var pb = h("button", { class: "ct-btn" + (mode === "primary" ? " active" : "") }, pk.label);
      var sb = h("button", { class: "ct-btn" + (mode === "secondary" ? " active" : "") }, sk.label);
      // swap only the code area — no full re-render, so the viewport stays put
      pb.addEventListener("click", function () { store.setPref("labCodeMode_" + cur.stack, "primary"); fillApproaches(apWrap, p, nid, approaches); });
      sb.addEventListener("click", function () { store.setPref("labCodeMode_" + cur.stack, "secondary"); fillApproaches(apWrap, p, nid, approaches); });
      toggle.appendChild(pb); toggle.appendChild(sb);
      codeArea.appendChild(toggle);
    }
    var source = mode === "secondary" ? a[sk.key] : (a[pk.key] || a[sk.key] || "");
    codeArea.appendChild(codeBlock(source, cfg().lang, { id: nid, ai: ai, mode: mode }));
    if (cfg().runnable) {
      var tryBox = h("div", { class: "prob-try" });
      tryBox.appendChild(h("div", { class: "prob-try-h" }, "▶ Try it — run and edit this solution in your browser"));
      tryBox.appendChild(runnableEditor(a.plain || a[pk.key] || source));
      codeArea.appendChild(tryBox);
    }
    if (a.whenToUse) codeArea.appendChild(h("div", { class: "when-use" }, "<strong>When to use:</strong> " + esc(a.whenToUse)));
    if (a.perfNote) codeArea.appendChild(h("div", { class: "when-use" }, "<strong>Performance:</strong> " + esc(a.perfNote)));
    if (a.dialectNote) codeArea.appendChild(h("div", { class: "when-use dialect" }, "<strong>Dialect note:</strong> " + esc(a.dialectNote)));
    apWrap.appendChild(section("code", cfg().langLabel + " Solution — " + (a.name || "Approach"), codeArea));
    if (mainEl && y != null) mainEl.scrollTop = y;   // Prism re-highlight can shift layout by a px or two
  }

  // ---- 35-pattern explainer page (the PDF's blueprint + under-the-hood) ------
  function p35Table(headers, rows, firstColClass) {
    var tbl = h("table", { class: "p35-table" });
    var thead = h("thead"), htr = h("tr");
    headers.forEach(function (hd) { htr.appendChild(h("th", {}, esc(hd))); });
    thead.appendChild(htr); tbl.appendChild(thead);
    var tb = h("tbody");
    rows.forEach(function (r) {
      var tr = h("tr");
      r.forEach(function (c, i) { tr.appendChild(h("td", { class: (i === 0 && firstColClass) ? "k" : "" }, esc(String(c)))); });
      tb.appendChild(tr);
    });
    tbl.appendChild(tb); return tbl;
  }
  function p35Bullets(items, ordered) {
    var ul = h(ordered ? "ol" : "ul", { class: "p35-list" });
    items.forEach(function (it) { ul.appendChild(h("li", {}, esc(it))); });
    return ul;
  }
  // Visual-mechanics DataFrame flow: mini input/output tables with operator
  // arrows between them (mirrors the PDF's "visual mechanics" diagram). Rows in
  // `drop` are greyed/struck (filtered out); rows in `warn` are tinted (bad
  // records); `hi` maps a column index to a highlight class; a "null" cell is
  // auto-muted.
  function p35Frame(fr) {
    var wrap = h("div", { class: "p35-fr" });
    if (fr.df) wrap.appendChild(h("div", { class: "p35-fr-name" }, esc(fr.df)));
    var tbl = h("table", { class: "p35-fr-tbl" });
    var thead = h("thead"), htr = h("tr");
    (fr.cols || []).forEach(function (c) { htr.appendChild(h("th", {}, esc(c))); });
    thead.appendChild(htr); tbl.appendChild(thead);
    var tb = h("tbody");
    (fr.rows || []).forEach(function (r, ri) {
      var cls = "";
      if (fr.drop && fr.drop.indexOf(ri) !== -1) cls = "drop";
      else if (fr.warn && fr.warn.indexOf(ri) !== -1) cls = "warn";
      var tr = h("tr", { class: cls });
      r.forEach(function (cell, ci) {
        var cc = "";
        if (String(cell).toLowerCase() === "null") cc = "nul";
        if (fr.hi && fr.hi[ci] != null) cc += " hi-" + fr.hi[ci];
        tr.appendChild(h("td", { class: cc }, esc(String(cell))));
      });
      tb.appendChild(tr);
    });
    tbl.appendChild(tb); wrap.appendChild(tbl);
    return wrap;
  }
  function renderVisualFlow(v) {
    var box = h("div", {});
    var flow = h("div", { class: "p35-flow" });
    (v.flow || []).forEach(function (fr) {
      if (fr.op) flow.appendChild(h("div", { class: "p35-op" }, esc(fr.op).replace(/\n/g, "<br>")));
      else flow.appendChild(p35Frame(fr));
    });
    box.appendChild(flow);
    if (v.note) box.appendChild(h("div", { class: "p35-flow-note" }, esc(v.note)));
    return box;
  }
  function renderPatternExplainer(rec, main) {
    var t = rec.theory;
    main.innerHTML = "";
    function sec(title, node) {
      var s = h("div", { class: "p35-sec" });
      s.appendChild(h("h2", { class: "p35-h" }, esc(title)));
      if (typeof node === "string") s.appendChild(h("div", { class: "p35-body" }, node));
      else s.appendChild(node);
      main.appendChild(s);
    }

    var header = h("div", { class: "prob-header intro-header p35-header" });
    header.innerHTML =
      '<div class="ph-top">' +
        '<span class="ph-lc">Pattern ' + esc(t.number) + '</span>' +
        '<span class="ph-cat">' + esc(t.family) + '</span>' +
        '<span class="ph-imp imp-common">📖 Pattern explainer</span>' +
      '</div>' +
      '<h1 class="ph-title">' + esc(rec.patternLabel) + '</h1>' +
      '<p class="p35-grain">' + esc(t.grain) + '</p>';
    main.appendChild(header);

    var badges = h("div", { class: "p35-badges" });
    badges.innerHTML =
      '<span class="p35-badge"><b>Shuffles</b> ' + esc(String(t.shuffles)) + '</span>' +
      '<span class="p35-badge"><b>Broadcasts</b> ' + esc(String(t.broadcasts)) + '</span>' +
      (t.keyApi ? '<span class="p35-badge api"><b>Key API</b> ' + esc(t.keyApi) + '</span>' : '') +
      (t.verified ? '<span class="p35-badge ok">✓ ' + esc(t.verified) + '</span>' : '');
    main.appendChild(badges);

    if (t.visualMechanics || t.visual) {
      var vm = h("div", {});
      if (t.visualMechanics) vm.appendChild(h("p", { class: "p35-vm-text" }, esc(t.visualMechanics)));
      if (t.visual) vm.appendChild(renderVisualFlow(t.visual));
      sec("Visual mechanics", vm);
    }
    if (t.vizType && window.PYVIZ) {
      try { var v = window.PYVIZ.build({ type: t.vizType, data: t.vizData || {} }); if (v) { var vw = h("div", { class: "p35-viz" + (t.vizType === "joinExecLab" ? " wide" : "") }); vw.appendChild(v); sec("Visualization", vw); } } catch (e) {}
    }
    if (t.template) {
      var tw = h("div", {});
      tw.appendChild(codeBlock(t.template, "python"));
      if (t.templateNotes && t.templateNotes.length) {
        var tn = h("div", { class: "p35-tnotes" });
        t.templateNotes.forEach(function (n) {
          tn.appendChild(h("div", { class: "p35-tnote" },
            '<code class="p35-tn-code">' + esc(n.code) + '</code>' +
            '<span class="p35-tn-note">' + esc(n.note) + '</span>'));
        });
        tw.appendChild(tn);
      }
      sec("PySpark template", tw);
    }
    if (t.dataTrace && t.dataTrace.length) {
      var rows = t.dataTrace.map(function (d) { return [d.line, d.df, d.step, d.rows, d.note]; });
      var wrap = h("div", {});
      wrap.appendChild(p35Table(["Line", "DataFrame", "Step", "Rows", "What Spark does"], rows, true));
      if (t.returns) wrap.appendChild(h("div", { class: "p35-returns" }, "Returns " + esc(t.returns)));
      sec("Data trace", wrap);
    }
    if (t.workedExample && t.workedExample.cols && t.workedExample.rows) {
      var we = h("div", {});
      we.appendChild(p35Table(t.workedExample.cols, t.workedExample.rows, true));
      if (t.workedExample.note) we.appendChild(h("div", { class: "p35-we-note" }, esc(t.workedExample.note)));
      sec("Worked example — real values", we);
    }
    if (t.whyOptimal) sec("Why it's optimal", "<p>" + esc(t.whyOptimal) + "</p>");
    if (t.likelyFollowup) sec("Likely follow-up", "<p><b>" + esc(t.likelyFollowup.q) + "</b> " + esc(t.likelyFollowup.a) + "</p>");

    if ((t.triggerSignals && t.triggerSignals.length) || (t.commonTraps && t.commonTraps.length)) {
      var cols = h("div", { class: "p35-cols" });
      if (t.triggerSignals) { var c1 = h("div", { class: "p35-col" }); c1.appendChild(h("h3", { class: "p35-h3 sig" }, "Trigger signals")); c1.appendChild(p35Bullets(t.triggerSignals)); cols.appendChild(c1); }
      if (t.commonTraps) { var c2 = h("div", { class: "p35-col" }); c2.appendChild(h("h3", { class: "p35-h3 trap" }, "Common traps")); c2.appendChild(p35Bullets(t.commonTraps)); cols.appendChild(c2); }
      var s = h("div", { class: "p35-sec" }); s.appendChild(cols); main.appendChild(s);
    }

    if (t.pitfall && (t.pitfall.bad || t.pitfall.fix)) {
      var pf = h("div", { class: "p35-pitfall" });
      var bad = h("div", { class: "p35-pf bad" });
      bad.appendChild(h("div", { class: "p35-pf-lbl" }, "✗ Common mistake"));
      if (t.pitfall.bad) bad.appendChild(codeBlock(t.pitfall.bad, "python"));
      if (t.pitfall.badNote) bad.appendChild(h("div", { class: "p35-pf-note" }, esc(t.pitfall.badNote)));
      var good = h("div", { class: "p35-pf good" });
      good.appendChild(h("div", { class: "p35-pf-lbl" }, "✓ Correct"));
      if (t.pitfall.fix) good.appendChild(codeBlock(t.pitfall.fix, "python"));
      if (t.pitfall.fixNote) good.appendChild(h("div", { class: "p35-pf-note" }, esc(t.pitfall.fixNote)));
      pf.appendChild(bad); pf.appendChild(good);
      sec("Watch out — wrong vs right", pf);
    }

    main.appendChild(h("div", { class: "p35-hood-divider" }, "<span>Under the hood</span>"));

    if (t.physicalPlan) sec("Executed physical plan — read bottom-up", codeBlock(t.physicalPlan, "text"));
    if (t.planNotes && t.planNotes.length) sec("Plan, step by step", p35Bullets(t.planNotes, true));
    if (t.sql) sec("Spark SQL equivalent", codeBlock(t.sql, "sql"));
    if (t.costModel && t.costModel.length) sec("Cost model", p35Table(["Factor", "What it costs"], t.costModel.map(function (c) { return [c.factor, c.detail]; }), true));
    if (t.atScale && t.atScale.length) sec("At scale — symptom → cause → fix", p35Table(["Symptom", "Cause", "Fix"], t.atScale.map(function (a) { return [a.symptom, a.cause, a.fix]; }), true));
    if (t.edgeCases && t.edgeCases.length) sec("Semantics & edge cases", p35Bullets(t.edgeCases));

    if (t.sayIt) {
      var say = h("div", { class: "p35-sayit" });
      say.innerHTML = '<span class="p35-sayit-lbl">Say it in the interview</span><p>“' + esc(t.sayIt) + '”</p>';
      main.appendChild(say);
    }
    if (t.followUps && t.followUps.length) {
      var fu = h("div", {});
      t.followUps.forEach(function (f) { fu.appendChild(h("div", { class: "p35-qa" }, "<b>" + esc(f.q) + "</b><span>" + esc(f.a) + "</span>")); });
      sec("Deeper follow-ups", fu);
    }

    var plist = problemsInPattern(rec.patternLabel);
    if (plist.length) {
      var cta = h("div", { class: "intro-cta" });
      var btn = h("button", { class: "chip-btn cta-next" }, "Start the problems (" + plist.length + ") →");
      btn.addEventListener("click", function () { window.BLIND75.goTo("practice", cur.stack, plist[0].id); });
      cta.appendChild(btn);
      main.appendChild(cta);
    }
    main.scrollTop = 0;
  }

  function renderProblem() {
    var main = el("main");
    if (isP35Id(cur.id)) {
      var rec = patternIntroById(cur.id);
      if (rec) { renderPatternExplainer(rec, main); return; }
    }
    var p = byId(cur.id);
    main.innerHTML = "";
    if (!p) {
      main.appendChild(h("div", { class: "empty-state" },
        '<div class="empty-ic">💻</div><div class="empty-h">Pick a problem to begin</div>' +
        '<div class="empty-sub">Choose one from the sidebar, or press <kbd>⌘K</kbd> to jump to any problem.</div>'));
      return;
    }
    var nid = nsId(p.id);
    var st = store.getStatus(nid);
    var imp = cfg().importanceOf(p);

    // header
    var header = h("div", { class: "prob-header" });
    var linkHtml = p.link ? '<a class="ph-link" href="' + esc(p.link) + '" target="_blank" rel="noopener">' + esc(p.platform || "Source") + ' ↗</a>' : "";
    header.innerHTML =
      '<div class="ph-top">' +
        (cfg().numberOf(p) ? '<span class="ph-lc">' + esc(cfg().numberOf(p)) + "</span>" : "") +
        '<span class="ph-diff d-' + String(p.difficulty).toLowerCase() + '">' + esc(p.difficulty) + "</span>" +
        '<span class="ph-imp ' + IMP_META[imp].cls + '">' + IMP_META[imp].stars + " " + IMP_META[imp].label + "</span>" +
        '<span class="ph-cat">' + esc(p.category) + "</span>" + linkHtml +
      "</div>" +
      '<h1 class="ph-title">' + esc(p.title) + "</h1>";

    // Backlink to the pattern explainer that teaches this problem.
    var pIntro = patternIntroForProblem(p);
    if (pIntro) {
      var plWrap = h("div", { class: "prob-pattern-link" });
      var plBtn = h("button", { class: "ppl-btn", title: "Open the pattern explainer" },
        '<span class="ppl-ic">📖</span><span class="ppl-tx">Learn the pattern · <b>' + esc(pIntro.label) + '</b></span><span class="ppl-go">→</span>');
      plBtn.addEventListener("click", function () { window.BLIND75.goTo("practice", cur.stack, pIntro.id); });
      plWrap.appendChild(plBtn);
      header.appendChild(plWrap);
    }

    var actions = h("div", { class: "ph-actions" });
    var grp = h("div", { class: "status-group" });
    ["not-started", "learning", "solved"].forEach(function (s) {
      var b = h("button", { class: "status-btn st-" + s + (st === s ? " sel" : "") }, STATUS_GLYPH[s] + " " + STATUS_LABEL[s]);
      b.addEventListener("click", function () {
        store.setStatus(nid, s);
        if (s === "solved") store.logSolve();
        reRenderKeepScroll(); renderSidebar(); renderProgress();
      });
      grp.appendChild(b);
    });
    actions.appendChild(grp);
    var reviewBtn = h("button", { class: "chip-btn" + (store.isReview(nid) ? " on" : "") }, store.isReview(nid) ? "★ In review queue" : "☆ Mark for review");
    reviewBtn.addEventListener("click", function () { store.toggleReview(nid); reRenderKeepScroll(); renderSidebar(); });
    actions.appendChild(reviewBtn);
    header.appendChild(actions);
    main.appendChild(header);

    // meta row
    var m = p.meta || {};
    var metaBox = h("div", { class: "meta-box" });
    [["Pattern", m.pattern], ["Concept", m.sqlConcept], ["Transformation", m.transformation],
     ["Technique", m.technique], ["Functions", m.functions], ["Difficulty", p.difficulty]].forEach(function (it) {
      if (!it[1]) return;
      var cell = h("div", { class: "meta-cell" });
      cell.innerHTML = '<div class="meta-k">' + esc(it[0]) + '</div><div class="meta-v">' + esc(it[1]) + "</div>";
      metaBox.appendChild(cell);
    });
    main.appendChild(metaBox);

    // description
    var descNode = h("div", { class: "md" });
    descNode.innerHTML = md(p.descriptionBrief || p.description || "");
    if (p.constraints && p.constraints.length) {
      var cwrap = h("div", { class: "constraints" });
      cwrap.appendChild(h("div", { class: "subhead" }, "Constraints"));
      var ul = h("ul"); p.constraints.forEach(function (c) { ul.appendChild(h("li", null, md(c).replace(/^<p>|<\/p>$/g, ""))); });
      cwrap.appendChild(ul); descNode.appendChild(cwrap);
    }
    if (p.notes && p.notes.length) {
      var nwrap = h("div", { class: "notes-block" });
      nwrap.appendChild(h("div", { class: "subhead" }, "Notes"));
      var ul2 = h("ul"); p.notes.forEach(function (c) { ul2.appendChild(h("li", null, md(c).replace(/^<p>|<\/p>$/g, ""))); });
      nwrap.appendChild(ul2); descNode.appendChild(nwrap);
    }
    main.appendChild(section("description", "Problem", descNode));

    // cross-links to the Learn concepts behind this problem
    var rc = relatedConcepts(p);
    if (rc.length) {
      var rcBody = h("div", {});
      rcBody.appendChild(h("p", { class: "py-para muted" }, "New to this? Study the concept first, then come back and solve:"));
      var rcChips = h("div", { class: "prob-chips" });
      rc.forEach(function (t) {
        var c = h("button", { class: "chip-btn prob-chip" }, "📘 " + esc(t.title));
        c.addEventListener("click", function () { window.BLIND75.goTo("learn", cur.stack, t.id); });
        rcChips.appendChild(c);
      });
      rcBody.appendChild(rcChips);
      main.appendChild(section("learnlink", "📚 Learn the concepts behind this", rcBody));
    }

    // schema + sample data (SQL) — paired side-by-side with the expected output
    // so a SQL problem shows "here's the input / here's what you must produce"
    // in one glance. Falls back to a standalone section when only one is present.
    var _hasSchema = (p.schema && p.schema.length) || (p.sampleData && p.sampleData.length);
    var _hasExpected = p.expectedOutput && p.expectedOutput.columns;
    var _expRows = _hasExpected ? (p.expectedOutput.rows || []).length : 0;
    if (_hasSchema && _hasExpected) {
      var ioWrap = h("div", { class: "lab-io-split" });
      var inPanel = h("div", { class: "lab-io-panel lab-io-in" });
      inPanel.appendChild(h("div", { class: "lab-io-head" }, "Sample Input"));
      inPanel.appendChild(schemaDataGrid(p));
      var outPanel = h("div", { class: "lab-io-panel lab-io-out" });
      var outHead = h("div", { class: "lab-io-head" }, "Expected Output");
      outHead.appendChild(h("span", { class: "lab-io-badge" }, _expRows + " row" + (_expRows === 1 ? "" : "s")));
      outPanel.appendChild(outHead);
      outPanel.appendChild(dataTable(p.expectedOutput.columns, p.expectedOutput.rows));
      ioWrap.appendChild(inPanel); ioWrap.appendChild(outPanel);
      main.appendChild(section("schema", "Sample Input & Expected Output", ioWrap));
    } else if (_hasSchema) {
      main.appendChild(section("schema", "Schema & Sample Data", schemaDataGrid(p)));
    }

    // examples (PySpark / generic) — render DataFrame tables when the example is
    // structured ({name,columns,rows}), fall back to a <code> line for prose/scalar.
    if (p.examples && p.examples.length) {
      var exWrap = h("div", { class: "examples" });
      // one Input/Output column (label on top): table(s) when structured, else code
      function exCol(label, tables, str) {
        var tbls = tables && tables.length ? tables : null;
        var col = h("div", { class: "ex-col" });
        col.appendChild(h("span", { class: "ex-label" }, label));
        var body = h("div", { class: "ex-body" });
        if (tbls) {
          tbls.forEach(function (t) {
            if (t.name) body.appendChild(h("div", { class: "lab-table-cap" }, esc(t.name)));
            body.appendChild(dataTable(t.columns, t.rows));
          });
        } else {
          body.innerHTML = "<code>" + esc(str) + "</code>";
        }
        col.appendChild(body);
        return col;
      }
      p.examples.forEach(function (ex, i) {
        var card = h("div", { class: "example-card" });
        card.appendChild(h("div", { class: "ex-num" }, "Example " + (i + 1)));
        // Input | Output side by side (wraps to stacked when the row is too narrow).
        var io = h("div", { class: "ex-io ex-io-split" });
        // input: ex.inputs = [{name,columns,rows}, ...]  OR  ex.input = string
        io.appendChild(exCol("Input", ex.inputs, ex.input));
        // output: ex.output = {name?,columns,rows}  OR  ex.output = string
        var outTbls = (ex.output && typeof ex.output === "object" && ex.output.columns) ? [ex.output] : null;
        io.appendChild(exCol("Output", outTbls, ex.output));
        card.appendChild(io);
        if (ex.reasoning) { var r = h("div", { class: "ex-reason md" }); r.innerHTML = md(ex.reasoning); card.appendChild(r); }
        exWrap.appendChild(card);
      });
      main.appendChild(section("examples", "Examples", exWrap, { badge: p.examples.length + "" }));
    }

    // expected output (SQL) — only standalone when it wasn't paired with the
    // sample input above (i.e. a problem that has expected output but no schema).
    if (_hasExpected && !_hasSchema) {
      main.appendChild(section("expected", "Expected Output",
        dataTable(p.expectedOutput.columns, p.expectedOutput.rows),
        { badge: _expRows + " row" + (_expRows === 1 ? "" : "s") }));
    }

    // approaches: logic + code toggle.  Both the approach switcher and the
    // primary/secondary code toggle re-fill this container IN PLACE — never a
    // full renderProblem() — so the page never rebuilds or jumps to the top.
    var approaches = p.approaches || [];
    if (approachIndex[nid] == null) approachIndex[nid] = approaches.length - 1;
    var apWrap = h("div", { class: "approach-area" });
    fillApproaches(apWrap, p, nid, approaches);
    main.appendChild(apWrap);

    // walkthrough (SQL step tables)
    if (p.walkthrough && p.walkthrough.length) {
      var wt = h("div", {});
      p.walkthrough.forEach(function (s, i) {
        var stepBox = h("div", { class: "lab-step" });
        stepBox.appendChild(h("div", { class: "lab-step-h" }, (i + 1) + ". " + esc(s.step)));
        if (s.note) stepBox.appendChild(h("div", { class: "lab-step-note muted" }, esc(s.note)));
        if (s.table) stepBox.appendChild(dataTable(s.table.columns, s.table.rows));
        wt.appendChild(stepBox);
      });
      main.appendChild(section("walkthrough", "Walkthrough", wt, { badge: p.walkthrough.length + " step" + (p.walkthrough.length === 1 ? "" : "s") }));
    }

    // Spark internals + Spark SQL (PySpark)
    if (p.sparkInternals) {
      var siNode = h("div", { class: "md" }); siNode.innerHTML = md(p.sparkInternals);
      main.appendChild(section("neutral", "⚡ Spark Internals & Performance", siNode));
    }
    if (p.sparkSql) {
      main.appendChild(section("sparksql", "Spark SQL Equivalent", codeBlock(p.sparkSql, "sql")));
    }

    // setup script (SQL)
    if (p.setupSql) {
      main.appendChild(section("setup", "Setup Script (paste into your SQL client)", codeBlock(p.setupSql, "sql"), { collapsed: true }));
    }

    // recognition / recall cues
    var recogList = p.patternRecognition || [];
    if (recogList.length) {
      var pr = h("ul", { class: "cue-list" });
      recogList.forEach(function (t) { pr.appendChild(h("li", null, md(t).replace(/^<p>|<\/p>$/g, ""))); });
      main.appendChild(section("recognize", "How to Recognize This Problem", pr));
    }
    var recallList = p.interviewRecall || p.recognizeRecall || [];
    if (recallList.length) {
      var ir = h("ul", { class: "cue-list recall" });
      recallList.forEach(function (t) { ir.appendChild(h("li", null, md(t).replace(/^<p>|<\/p>$/g, ""))); });
      main.appendChild(section("recall", "Interview Recall", ir));
    }
    if (p.commonMistakes && p.commonMistakes.length) {
      var cm = h("ul", { class: "cue-list" });
      p.commonMistakes.forEach(function (t) { cm.appendChild(h("li", null, md(t).replace(/^<p>|<\/p>$/g, ""))); });
      main.appendChild(section("mistakes", "Common Mistakes", cm));
    }

    // spaced repetition
    main.appendChild(buildSrs(p, nid));

    // notes
    var noteWrap = h("div", { class: "note-wrap" });
    var ta = h("textarea", { class: "note-area", placeholder: "Your own notes… (saved automatically)" });
    ta.value = store.getNote(nid);
    var saveHint = h("span", { class: "note-hint" }, "");
    var timer;
    ta.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { store.setNote(nid, ta.value); saveHint.textContent = "Saved ✓"; setTimeout(function () { saveHint.textContent = ""; }, 1000); }, 350);
    });
    noteWrap.appendChild(ta); noteWrap.appendChild(saveHint);
    var cloud = window.BLIND75 && window.BLIND75.cloud;
    noteWrap.appendChild(h("span", { class: "note-sync-time" }, cloud && cloud.syncLabel ? cloud.syncLabel() : ""));
    main.appendChild(section("notes", "My Notes", noteWrap, { collapsed: true }));

    // prev / next stepper (also driven by [ and ] keys) — follows the sidebar's
    // current grouping + filters, not the raw full list.
    var list = orderedVisibleList(), idx = -1;
    for (var li = 0; li < list.length; li++) if (list[li].id === cur.id) idx = li;
    var prevP = idx > 0 ? list[idx - 1] : null;
    var nextP = (idx >= 0 && idx < list.length - 1) ? list[idx + 1] : null;
    var navRow = h("div", { class: "prob-nav" });
    var pb = h("button", { class: "prob-nav-btn prev" },
      '<span class="prob-nav-k">← Previous</span><span class="prob-nav-t">' + (prevP ? esc(prevP.title) : "—") + "</span>");
    pb.disabled = !prevP;
    if (prevP) pb.addEventListener("click", function () { window.BLIND75.goTo("practice", cur.stack, prevP.id); });
    var nb = h("button", { class: "prob-nav-btn next" },
      '<span class="prob-nav-k">Next →</span><span class="prob-nav-t">' + (nextP ? esc(nextP.title) : "—") + "</span>");
    nb.disabled = !nextP;
    if (nextP) nb.addEventListener("click", function () { window.BLIND75.goTo("practice", cur.stack, nextP.id); });
    navRow.appendChild(pb); navRow.appendChild(nb);
    main.appendChild(navRow);
    // NOTE: scroll position is set by the caller (mount/reRenderKeepScroll), never
    // here — so in-page re-renders (status, review, code toggle) don't jump to top.
  }

  // Re-render the current problem but keep the reader where they were (used by
  // status / review / SRS buttons, which change the header but not the position).
  function reRenderKeepScroll() {
    var main = el("main"), y = main ? main.scrollTop : 0;
    renderProblem();
    if (main) main.scrollTop = y;
  }

  // Land the page on Problem + Solution for focus-solution stacks (SQL / PySpark):
  // scroll the problem statement to the top instead of sitting above the meta row.
  function applyInitialScroll() {
    var main = el("main"); if (!main) return;
    if (cfg() && cfg().focusSolution) {
      var sec = main.querySelector('.prob-section[data-key="description"]');
      if (sec) {
        var hdr = main.querySelector(".prob-header");
        var pad = (hdr ? hdr.getBoundingClientRect().height : 0) + 8;   // clear the sticky header
        // rect-based delta works regardless of offsetParent/positioning
        var delta = sec.getBoundingClientRect().top - main.getBoundingClientRect().top;
        main.scrollTop = Math.max(0, main.scrollTop + delta - pad);
        return;
      }
    }
    main.scrollTop = 0;
  }

  // step to the previous/next problem in the full list (keyboard [ / ])
  function step(delta) {
    var list = orderedVisibleList(), idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === cur.id) idx = i;
    var t = list[idx + delta];
    if (t) window.BLIND75.goTo("practice", cur.stack, t.id);
  }

  function humanWhen(dueMs) {
    var day = 86400000;
    if (dueMs <= Date.now()) return "today";
    var start = new Date(); start.setHours(0, 0, 0, 0);
    var diff = Math.round((dueMs - start.getTime()) / day);
    if (diff <= 0) return "today"; if (diff === 1) return "tomorrow";
    if (diff < 7) return "in " + diff + " days";
    if (diff < 30) return "in " + Math.round(diff / 7) + " week" + (diff < 14 ? "" : "s");
    return "in " + Math.round(diff / 30) + " month" + (diff < 60 ? "" : "s");
  }
  function buildSrs(p, nid) {
    var wrap = h("div", { class: "srs-wrap" });
    var rec = store.getSrs(nid);
    var statusLine = h("div", { class: "srs-status" });
    if (!rec) statusLine.innerHTML = '<span class="srs-badge srs-new">New</span> <span class="muted">Grade your recall to start spaced repetition.</span>';
    else {
      var due = store.isDue(nid);
      statusLine.innerHTML = '<span class="srs-badge ' + (due ? "srs-due" : "srs-ok") + '">' + (due ? "Due now" : "Scheduled") + "</span> " +
        '<span class="muted">Next review <b>' + humanWhen(rec.due) + "</b> · " + rec.reps + " review" + (rec.reps === 1 ? "" : "s") + "</span>";
    }
    wrap.appendChild(statusLine);
    var row = h("div", { class: "srs-grades" });
    GRADES.forEach(function (g) {
      var btn = h("button", { class: "srs-grade " + g.cls, title: g.hint });
      btn.innerHTML = '<span class="sg-label">' + g.label + '</span><span class="sg-hint">' + g.hint + "</span>";
      btn.addEventListener("click", function () {
        var nrec = store.reviewCard(nid, g.key);
        if (store.getStatus(nid) === "not-started") store.setStatus(nid, "learning");
        reRenderKeepScroll(); renderSidebar(); renderProgress();
      });
      row.appendChild(btn);
    });
    wrap.appendChild(row);
    return section("srs", "Spaced Repetition Review", wrap, { badge: rec ? (store.isDue(nid) ? "Due" : humanWhen(rec.due)) : "New" });
  }

  // Animate one already-rendered category block open/closed (mirrors the DSA app),
  // so expand/collapse-all glides instead of re-rendering the whole sidebar.
  function animateBlock(block, open) {
    var outer = block.querySelector(".cat-list-outer");
    if (!outer) return;
    var startH = outer.getBoundingClientRect().height;
    block.classList.toggle("collapsed", !open);
    outer.style.height = startH + "px";
    void outer.offsetHeight;
    if (open) {
      outer.style.height = outer.scrollHeight + "px";
      var done = function (e) { if (e.propertyName !== "height") return; outer.removeEventListener("transitionend", done); if (!block.classList.contains("collapsed")) outer.style.height = "auto"; };
      outer.addEventListener("transitionend", done);
    } else {
      outer.style.height = "0px";
    }
  }

  // ============================================================ PUBLIC API
  // ============================================================ REVISION GRID
  // A sortable "all problems" grid for the SQL & PySpark practice tabs, mirroring
  // the DSA revision grid. Reuses the shared #gridModal + its CSS.
  var GRID_DIFF_ORDER = { "Easy": 0, "Medium": 1, "Hard": 2 };
  var GRID_IMP_RANK = { essential: 0, common: 1, occasional: 2 };
  var gridSort = { key: null, dir: 1 };

  // Numeric key for the "#" column: PySpark uses the numeric lc; SQL stores a
  // "LC 570"-style string, so pull the first number out of it.
  function gridNum(p) {
    if (typeof p.lc === "number") return p.lc;
    var m = String(p.number || "").match(/\d+/);
    return m ? parseInt(m[0], 10) : Number.MAX_SAFE_INTEGER;
  }
  var GRID_SORTS = {
    num:        { getVal: function (p) { return gridNum(p); } },
    category:   { getVal: function (p) { return String(p.category || "").toLowerCase(); } },
    difficulty: { getVal: function (p) { var d = GRID_DIFF_ORDER[p.difficulty]; return d == null ? 99 : d; } },
    importance: { getVal: function (p) { return GRID_IMP_RANK[cfg().importanceOf(p)]; } },
    pattern:    { getVal: function (p) { return String((p.meta && p.meta.pattern) || "").toLowerCase(); } }
  };

  function openGrid() {
    var c = cfg();
    var body = el("gridBody");
    if (!c || !body) return;
    body.innerHTML = "";
    var h2 = document.querySelector("#gridModal h2");
    if (h2) h2.textContent = c.langLabel + " — Revision Grid";
    var table = h("table", { class: "grid-table" });

    // [label, sortKey|null]. Only keyed columns are clickable/sortable.
    // "S.No." is a running row counter in display order — never sortable.
    var cols = [
      ["S.No.", null], ["#", "num"], ["Problem", null], ["Category", "category"],
      ["Difficulty", "difficulty"], ["Importance", "importance"],
      ["Pattern", "pattern"], ["Status", null]
    ];
    var thead = h("thead");
    var htr = h("tr");
    cols.forEach(function (col) {
      var key = col[1];
      var sortable = !!key;
      var arrow = sortable && gridSort.key === key ? (gridSort.dir === 1 ? " ▲" : " ▼") : "";
      var th = h("th", sortable ? { class: "g-sortable", role: "button", tabindex: "0",
        "aria-sort": gridSort.key === key ? (gridSort.dir === 1 ? "ascending" : "descending") : "none" } : null,
        esc(col[0]) + '<span class="g-arrow">' + arrow + "</span>");
      if (sortable) {
        th.addEventListener("click", function () { sortGrid(key); });
        th.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sortGrid(key); }
        });
      }
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    table.appendChild(thead);

    var rows = all().slice();
    if (gridSort.key && GRID_SORTS[gridSort.key]) {
      var getVal = GRID_SORTS[gridSort.key].getVal;
      // Stable sort; ties fall back to problem number then title.
      rows = rows.map(function (p, i) { return { p: p, i: i }; });
      rows.sort(function (x, y) {
        var av = getVal(x.p), bv = getVal(y.p);
        var cmp = av < bv ? -1 : av > bv ? 1 : 0;
        if (cmp === 0) cmp = gridNum(x.p) - gridNum(y.p) || String(x.p.title).localeCompare(String(y.p.title)) || (x.i - y.i);
        return cmp * gridSort.dir;
      });
      rows = rows.map(function (o) { return o.p; });
    }

    var tbody = h("tbody");
    rows.forEach(function (p, idx) {
      var stt = store.getStatus(nsId(p.id));
      var imp = c.importanceOf(p);
      var tr = h("tr", { class: "grid-row" });
      tr.innerHTML =
        '<td class="g-sno">' + (idx + 1) + "</td>" +
        "<td>" + esc(c.numberOf(p) || "—") + "</td>" +
        '<td class="g-title">' + esc(p.title) + "</td>" +
        "<td>" + esc(p.category || "") + "</td>" +
        '<td class="d-' + String(p.difficulty).toLowerCase() + '">' + esc(p.difficulty) + "</td>" +
        '<td class="' + IMP_META[imp].cls + '" title="' + IMP_META[imp].label + '">' + IMP_META[imp].stars + "</td>" +
        "<td>" + esc((p.meta && p.meta.pattern) || "") + "</td>" +
        '<td class="st st-' + stt + '">' + STATUS_GLYPH[stt] + "</td>";
      tr.addEventListener("click", function () {
        window.BLIND75.closeModal("gridModal");
        window.BLIND75.goTo("practice", cur.stack, p.id);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    body.appendChild(table);
    window.BLIND75.openModal("gridModal");
  }

  // Toggle sort on a column: ascending -> descending -> natural order.
  function sortGrid(key) {
    if (gridSort.key !== key) { gridSort.key = key; gridSort.dir = 1; }
    else if (gridSort.dir === 1) { gridSort.dir = -1; }
    else { gridSort.key = null; gridSort.dir = 1; }
    var sc = el("gridBody").scrollTop;
    openGrid();
    el("gridBody").scrollTop = sc;
  }

  window.ProblemLab = {
    // Render the given stack's practice view; id null => first problem.
    mount: function (stack, id) {
      if (!STACKS[stack]) return;
      cur.stack = stack;
      // Restore this stack's saved grouping lens; stacks without domains stay on Pattern.
      var savedLens = store.getPref("labGroupMode_" + stack);
      if (savedLens === "patterns35" && supportsPatterns35()) groupMode = "patterns35";
      else if (savedLens === "domain" && supportsDomains()) groupMode = "domain";
      else groupMode = "pattern";
      // Opening a pattern-explainer link directly forces the 35 Patterns lens so
      // the sidebar shows (and highlights) the matching overview entry.
      if (isP35Id(id) && supportsPatterns35()) { groupMode = "patterns35"; store.setPref("labGroupMode_" + stack, groupMode); }
      var list = all();
      if (!list.length) {
        cur.id = null;
        el("nav").innerHTML = "";
        el("main").innerHTML = "";
        el("main").appendChild(h("div", { class: "empty-state" }, "This stack has no problems yet."));
        return;
      }
      cur.id = (id && (byId(id) || patternIntroById(id))) ? id : list[0].id;
      store.setPref("lastProblem_" + stack, cur.id);
      renderSidebar(); renderProblem(); renderProgress();
      applyInitialScroll();
      // warm the Python runtime once, on idle, for runnable stacks (numpy/pandas)
      if (cfg().runnable && window.PYRUN && !warmed) {
        warmed = true;
        (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(function () {
          try { var p = window.PYRUN.preload(); if (p && p.catch) p.catch(function () {}); } catch (e) {}  // ignore offline/CDN-blocked
        });
      }
    },
    lastId: function (stack) { return store.getPref("lastProblem_" + stack); },
    next: function () { step(1); },
    prev: function () { step(-1); },
    onSearch: function (q) { query = q; renderSidebar(); renderProgress(); },
    onFilter: function () { renderSidebar(); renderProgress(); },
    toggleAll: function () {
      var gs = activeGroups();
      var willOpen = gs.every(function (g) { return store.isCatCollapsed(catCollapseKey(g.category)); }); // all collapsed → open all
      gs.forEach(function (g) { store.setCatCollapsed(catCollapseKey(g.category), !willOpen); });
      var blocks = el("nav").querySelectorAll(".cat-block");
      for (var i = 0; i < blocks.length; i++) animateBlock(blocks[i], willOpen);
    },
    // Are all categories currently collapsed? (drives the shared toggle icon.)
    allCollapsed: function () {
      var gs = activeGroups();
      return gs.length > 0 && gs.every(function (g) { return store.isCatCollapsed(catCollapseKey(g.category)); });
    },
    // Open the sortable revision grid for the current (SQL / PySpark) stack.
    openGrid: openGrid
  };
})();
