(function () {
  'use strict';
  var TOPICS = window.INT3_TOPICS || [];
  var QMAP = window.INT3_QUESTIONS || {};
  var ANS = window.INT3_ANSWERS || {};
  var CHEAT = window.INT3_CHEATSHEET || [];
  var PROJ = window.INT3_PROJECT || null;
  var PX = window.INT3_PROJECT_X || null;
  var TR = window.INT3_TRANSLATOR || null;
  var OPS = window.INT3_PROJECT_OPS || null;
  var PFLOW = window.INT3_PROJECT_FLOW || null;
  var FFLOW = window.INT3_FREQ_FLOW || null, OFLOW = window.INT3_OUT_FLOW || null, FPIPES = window.INT3_FLOW_PIPES || {};
  var FLOWS = [PFLOW ? { key: 'weekly', label: 'Weekly batch', icon: '📅', F: PFLOW } : null, FFLOW ? { key: 'frequent', label: 'Frequent batch', icon: '⏱️', F: FFLOW } : null, OFLOW ? { key: 'outbound', label: 'Outbound batch', icon: '📤', F: OFLOW } : null].filter(Boolean);
  var TOPSET = {}; (window.INT3_TOP || []).forEach(function (id) { TOPSET[id] = 1; });
  var TOPN = (window.INT3_TOP || []).length, TOPL = 'Top ' + TOPN;
  var PLINES = window.INT3_PROJECT_LINES || {};
  var PROJ_OPEN = false;
  var CMPN = window.INT3_CATMPN || {};
  function hasProj(id) { return !!PLINES[id] && PLINES[id].indexOf('class="np"') < 0; }
  var GOT = window.INT3_GOTCHAS || { conflicts: [], dontSay: [] };
  var EKG = window.INT3_EKG_GUIDE || null;
  var MM = window.INT3_MENTAL || null;
  if (MM) { MM.route = MM.route || 'mental'; MM.title = MM.title || 'The o9 model: one mental map'; MM.tag = MM.tag || '🧠 · Module 6 · o9 model'; MM.nav = MM.nav || 'o9 model: mental map'; MM.module = MM.module || 6; }
  var GUIDES = [MM, window.INT3_MENTAL7 || null].filter(Boolean);
  function guideFor(topicId) { return GUIDES.filter(function (g) { return g.topicMap[topicId]; })[0] || null; }
  function chapterById(cid) { for (var i = 0; i < GUIDES.length; i++) { var c = GUIDES[i].chapters.filter(function (x) { return x.id === cid; })[0]; if (c) return { g: GUIDES[i], c: c }; } return null; }
  var EKG_TOPICS = ['m04-01', 'm04-02', 'm04-03', 'm04-04'];
  var DIFF_ORDER = { easy: 0, medium: 1, hard: 2 };
  var STORE_KEY = 'int3-prep-progress-v1';

  // Site structure: modules -> topics -> sections. Question ids never change (progress is keyed by id).
  var STRUCT = window.INT3_STRUCTURE || null;
  var HIDDEN = (STRUCT && STRUCT.hidden) || {};
  var REDIRECT = (STRUCT && STRUCT.redirect) || {};
  var TR_TOPIC = (STRUCT && STRUCT.translatorTopic) || 't30';
  if (STRUCT) {
    var ROWS = {};
    Object.keys(QMAP).forEach(function (k) { QMAP[k].forEach(function (r) { ROWS[r[0]] = r; }); });
    var nt = [], nq = {};
    STRUCT.modules.forEach(function (m) {
      m.topics.forEach(function (t) {
        var rows = [];
        t.sections.forEach(function (sec) { sec.ids.forEach(function (id) { var r = ROWS[id]; if (r) rows.push([r[0], r[1], r[2], (r[3] === 'S' || t.allscen) ? 'S' : '', sec.name]); }); });
        nt.push({ id: t.id, icon: t.icon, label: t.label, group: m.num + ' · ' + m.name, num: t.num });
        nq[t.id] = rows;
      });
    });
    // Safety net: questions not yet placed in structure.js still show, in a 'More' section of their old topic's new home.
    var placed = {};
    Object.keys(nq).forEach(function (k) { nq[k].forEach(function (r) { placed[r[0]] = 1; }); });
    Object.keys(QMAP).forEach(function (old) {
      var home = nq[REDIRECT[old]] ? REDIRECT[old] : (nt[0] && nt[0].id);
      QMAP[old].forEach(function (r) { if (!placed[r[0]] && !HIDDEN[r[0]] && home) nq[home].push([r[0], r[1], r[2], r[3] === 'S' ? 'S' : '', 'More']); });
    });
    TOPICS = nt; QMAP = nq;
    TOPSET = {}; (window.INT3_TOP || []).forEach(function (id) { TOPSET[HIDDEN[id] || id] = 1; });
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  // Flatten questions
  var ALL = [];
  TOPICS.forEach(function (t) {
    (QMAP[t.id] || []).forEach(function (row, i) {
      ALL.push({ id: row[0], d: row[1], q: row[2], topic: t, n: i + 1, sec: row[4] || '',
        num: t.num ? t.num + '.' + pad2(i + 1) : row[0].replace('t', '').replace('-', '.'),
        sc: row[3] === 'S' || (!STRUCT && (t.id === 't16' || t.id === 't20')), top: !!TOPSET[row[0]] });
    });
  });
  var BY_ID = {};
  ALL.forEach(function (x) { BY_ID[x.id] = x; });

  // Progress store
  function loadProg() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; } }
  function migrateProg(p) {
    var changed = false;
    Object.keys(HIDDEN).forEach(function (h) { if (p[h] && !p[HIDDEN[h]]) { p[HIDDEN[h]] = p[h]; changed = true; } });
    if (changed) { try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (e) {} }
    return p;
  }
  var PROG = migrateProg(loadProg());
  function saveProg() { try { localStorage.setItem(STORE_KEY, JSON.stringify(PROG)); } catch (e) {} updateProgress(); refreshNavChecks(); }
  var TS_KEY = 'int3-prep-progress-ts';
  function loadTs() { try { return JSON.parse(localStorage.getItem(TS_KEY)) || {}; } catch (e) { return {}; } }
  function stampTs(id) { var ts = loadTs(); ts[id] = Date.now(); try { localStorage.setItem(TS_KEY, JSON.stringify(ts)); } catch (e) {} }
  function setMark(id, st) { PROG[id] = st; stampTs(id); saveProg(); if (window.INT3_SYNC) window.INT3_SYNC.changed(); }
  var MOCK_KEY = 'int3-prep-mock-log';
  function logMock(got) {
    var d = new Date(), k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2), log;
    try { log = JSON.parse(localStorage.getItem(MOCK_KEY)) || {}; } catch (e) { log = {}; }
    log[k] = log[k] || { got: 0, again: 0 }; log[k][got ? 'got' : 'again']++;
    try { localStorage.setItem(MOCK_KEY, JSON.stringify(log)); } catch (e) {}
  }
  function setStatus(id, st) {
    if (PROG[id] === st) delete PROG[id]; else PROG[id] = st;
    var ts = loadTs(); ts[id] = Date.now(); try { localStorage.setItem(TS_KEY, JSON.stringify(ts)); } catch (e) {}
    saveProg();
    if (window.INT3_SYNC) window.INT3_SYNC.changed();
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function plain(html) { return String(html || '').replace(/<[^>]+>/g, ' '); }
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var view = $('#view');

  // ---------- Navigation ----------
  var NAV_KEY = 'int3-nav-collapsed';
  function loadCollapsed() { try { return JSON.parse(localStorage.getItem(NAV_KEY)) || []; } catch (e) { return []; } }
  function saveCollapsed(a) { try { localStorage.setItem(NAV_KEY, JSON.stringify(a)); } catch (e) {} }
  function topicDone(t) { var qs = QMAP[t.id] || []; return qs.length && qs.every(function (r) { return PROG[r[0]] === 'known'; }); }
  function buildNav() {
    var collapsed = loadCollapsed();
    var groups = [], byGroup = {};
    TOPICS.forEach(function (t) { if (!byGroup[t.group]) { byGroup[t.group] = []; groups.push(t.group); } byGroup[t.group].push(t); });
    function section(name, inner) {
      var c = collapsed.indexOf(name) >= 0;
      return '<div class="nav-sec' + (c ? ' collapsed' : '') + '" data-group="' + esc(name) + '">' +
        '<button class="nav-group" aria-expanded="' + !c + '"><span>' + esc(name) + '</span><span class="nav-chev">▾</span></button>' +
        '<div class="nav-items"><div class="nav-inner">' + inner + '</div></div></div>';
    }
    var html = '<div class="nav-tools"><input class="nav-filter" type="text" placeholder="Filter topics…  ( / )" aria-label="Filter topics" />' +
      '<button class="icon-btn nav-collapse-all" title="Collapse / expand all sections" aria-label="Collapse or expand all sections">⇕</button></div>' +
      '<a class="nav-link nav-search-link" data-h="search" href="#search"><span class="ic">🔎</span><span class="lbl">Search everything</span><span class="n kbd-hint">Ctrl K</span></a>' +
      section('Start', link('home', '🏠', 'Home') + link('dashboard', '📊', 'Dashboard') + link('study', '📚', 'Study Hub', ALL.length) + link('top60', '★', TOPL + ' must-know', TOPN) +
        link('mock', '🎯', 'Mock Interview') + link('review', '🔖', 'Marked for Review') + link('cheatsheet', '📝', 'Cheat Sheet') + link('project', '🗺️', 'Project Story') + (FLOWS.length ? link('flows', '🔀', 'Batch flows') : '') + (EKG ? link('ekg', '🧬', 'How EKG works') : '') + GUIDES.map(function (g) { return link(g.route, '🧠', g.nav); }).join('') + link('gotchas', '⚠️', 'Docs disagree & don\'t say', (GOT.conflicts.length + GOT.dontSay.length) || ''));
    groups.forEach(function (g) {
      html += section(g, byGroup[g].map(function (t) { return link(t.id, t.icon, (t.num ? t.num + ' ' : '') + t.label, (QMAP[t.id] || []).length, topicDone(t)); }).join(''));
    });
    var nav = $('#nav');
    nav.innerHTML = html;
    function link(h, ic, label, n, done) {
      return '<a class="nav-link' + (done ? ' done' : '') + '" data-h="' + h + '" href="#' + h + '"><span class="ic">' + ic + '</span><span class="lbl">' + esc(label) + '</span>' +
        (done ? '<span class="chk">✓</span>' : (n ? '<span class="n">' + n + '</span>' : '')) + '</a>';
    }
    nav.querySelectorAll('.nav-group').forEach(function (b) {
      b.addEventListener('click', function () {
        var sec = b.parentNode, c = sec.classList.toggle('collapsed');
        b.setAttribute('aria-expanded', !c);
        var a = loadCollapsed().filter(function (x) { return x !== sec.getAttribute('data-group'); });
        if (c) a.push(sec.getAttribute('data-group'));
        saveCollapsed(a);
      });
    });
    nav.querySelector('.nav-collapse-all').addEventListener('click', function () {
      var secs = [].slice.call(nav.querySelectorAll('.nav-sec'));
      var collapse = !secs.every(function (x) { return x.classList.contains('collapsed'); });
      var a = [];
      secs.forEach(function (x) {
        x.classList.toggle('collapsed', collapse);
        x.querySelector('.nav-group').setAttribute('aria-expanded', !collapse);
        if (collapse) a.push(x.getAttribute('data-group'));
      });
      saveCollapsed(a);
    });
    var f = nav.querySelector('.nav-filter');
    f.addEventListener('input', function () {
      var q = f.value.trim().toLowerCase(), stored = loadCollapsed();
      nav.querySelectorAll('.nav-sec').forEach(function (sec) {
        var any = false;
        sec.querySelectorAll('.nav-link').forEach(function (a) {
          var m = !q || a.querySelector('.lbl').textContent.toLowerCase().indexOf(q) >= 0;
          a.hidden = !m; if (m) any = true;
        });
        sec.hidden = q && !any;
        sec.classList.toggle('collapsed', q ? false : stored.indexOf(sec.getAttribute('data-group')) >= 0);
      });
    });
    markNav(((location.hash || '#home').slice(1) || 'home').split('?')[0]);
  }
  function refreshNavChecks() {
    TOPICS.forEach(function (t) {
      var a = document.querySelector('.nav-link[data-h="' + t.id + '"]'); if (!a) return;
      var d = topicDone(t), n = (QMAP[t.id] || []).length;
      a.classList.toggle('done', !!d);
      var tail = a.querySelector('.chk, .n'); if (tail) tail.remove();
      a.insertAdjacentHTML('beforeend', d ? '<span class="chk">✓</span>' : '<span class="n">' + n + '</span>');
    });
  }
  function markNav(h) {
    document.querySelectorAll('.nav-link').forEach(function (a) {
      var on = a.getAttribute('data-h') === h; a.classList.toggle('active', on);
      if (on) { var sec = a.closest('.nav-sec'); if (sec && sec.classList.contains('collapsed')) { sec.classList.remove('collapsed'); sec.querySelector('.nav-group').setAttribute('aria-expanded', true); } }
    });
  }
  function updateProgress() {
    var known = ALL.filter(function (x) { return PROG[x.id] === 'known'; }).length;
    $('#prog-text').textContent = known + ' / ' + ALL.length;
    $('#prog-fill').style.width = (ALL.length ? (known / ALL.length * 100) : 0) + '%';
  }

  // ---------- Q&A rendering ----------
  // Old ids written in answers (t28-18, "question 21.33") are shown as the new number and link to the question.
  function refTarget(id) { id = HIDDEN[id] || id; return BY_ID[id] || null; }
  function xrefHtml(html) {
    return String(html || '').replace(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)|\bt(\d\d)-(\d\d)\b|\bquestion (\d\d)\.(\d\d)\b/g, function (m, tag, a1, b1, a2, b2) {
      if (tag) return tag.charAt(1) === 'p' || tag.charAt(1) === 'c' ? xrefText(tag) : tag;
      var y = refTarget('t' + (a1 || a2) + '-' + (b1 || b2));
      if (!y) return m;
      return '<a class="xref" href="#' + y.topic.id + '?open=' + y.id + '" title="' + esc(y.q) + '">' + (a2 ? 'question ' : '') + y.num + '</a>';
    });
  }
  function xrefText(text) {
    return String(text).replace(/\bt(\d\d)-(\d\d)\b/g, function (m, a, b) { var y = refTarget('t' + a + '-' + b); return y ? y.num : m; });
  }
  function answerHtml(x) {
    var a = ANS[x.id];
    if (!a) return '<p class="empty">Answer coming soon.</p>';
    var mma = (window.INT3_MM_ANCHOR || {})[x.id], mmf = mma ? chapterById(mma[0]) : null, mmc = mmf ? mmf.c : null;
    return (mmc ? '<a class="mm-anchor" href="#' + mmf.g.route + '?c=' + mmc.id + '"><span class="mm-a-ic">🧠</span><span><b>Where this fits:</b> ' + esc(mma[1]) + ' <span class="mm-a-ch">Mental map · ' + esc(mmc.title) + ' →</span></span></a>' : '') +
      (a.s ? '<div class="short"><b class="lbl">30-second answer</b>' + xrefHtml(a.s) + '</div>' : '') +
      '<div class="detail">' + xrefHtml(a.a || '') + '</div>' +
      (PLINES[x.id] ? '<details class="myproj' + (hasProj(x.id) ? '' : ' np') + '"' + (PROJ_OPEN ? ' open' : '') + '><summary class="lbl">🏭 In my project' + (hasProj(x.id) ? '' : ' <span class="np-tag">not used, how to answer</span>') + '</summary><div class="myproj-b">' + xrefHtml(PLINES[x.id]) + '</div></details>' : '') +
      (CMPN[x.id] ? '<details class="myproj cmpn"' + (PROJ_OPEN ? ' open' : '') + '><summary class="lbl">🧩 Example from CATMPN <span class="np-tag">other project: parts supply-chain tenant</span></summary><div class="myproj-b">' + xrefHtml(CMPN[x.id]) + '</div></details>' : '') +
      (a.tip ? '<div class="tip">💡 <b>Interview tip:</b> ' + xrefHtml(a.tip) + '</div>' : '');
  }
  function qaCard(x, showSrc) {
    var st = PROG[x.id] || '';
    return '<div class="qa ' + st + '" data-id="' + x.id + '">' +
      '<div class="qa-head" tabindex="0" role="button" aria-expanded="false">' +
      '<span class="qa-num" title="Question id ' + x.id + '">' + x.num + '</span>' +
      '<span class="qa-q">' + xrefText(esc(x.q)) + '</span>' +
      (x.top ? '<span class="badge top" title="' + TOPL + ' must-know">★ top ' + TOPN + '</span>' : '') + (x.sc ? '<span class="badge scen">scenario</span>' : '') + '<span class="badge ' + x.d + '">' + x.d + '</span><span class="caret">▾</span></div>' +
      '<div class="qa-wrap"><div class="qa-body">' +
      (showSrc ? '<div class="qa-src"><a href="#' + x.topic.id + '">' + x.topic.icon + ' ' + esc(x.topic.label) + '</a></div>' : '') +
      answerHtml(x) +
      '<div class="qa-actions">' +
      '<button class="btn small ' + (st === 'known' ? 'on-known' : '') + '" data-act="known">✓ I know this</button>' +
      '<button class="btn small ' + (st === 'review' ? 'on-review' : '') + '" data-act="review">🔖 Review later</button>' +
      '</div></div></div></div>';
  }
  function wireList(root) {
    root.addEventListener('click', function (e) {
      var head = e.target.closest('.qa-head');
      var act = e.target.closest('[data-act]');
      var card = e.target.closest('.qa');
      if (act && card) {
        setStatus(card.getAttribute('data-id'), act.getAttribute('data-act'));
        var st = PROG[card.getAttribute('data-id')] || '';
        card.className = 'qa open ' + st;
        card.querySelectorAll('[data-act]').forEach(function (b) {
          var a = b.getAttribute('data-act');
          b.classList.toggle('on-known', a === 'known' && st === 'known');
          b.classList.toggle('on-review', a === 'review' && st === 'review');
        });
        return;
      }
      if (head && card) { card.classList.toggle('open'); head.setAttribute('aria-expanded', card.classList.contains('open')); }
    });
    root.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('qa-head')) { e.preventDefault(); e.target.click(); }
    });
  }

  // ---------- Views ----------
  function viewHome() {
    var answered = ALL.filter(function (x) { return ANS[x.id]; }).length;
    var known = ALL.filter(function (x) { return PROG[x.id] === 'known'; }).length;
    var review = ALL.filter(function (x) { return PROG[x.id] === 'review'; }).length;
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">o9 Solutions · Integration 3.0 · EKG</div>' +
      '<h1>Int 3.0 Interview Prep</h1>' +
      '<p>Every question an o9 integration interview is likely to ask, from platform basics to EKG internals, batch design and production scenarios. Each answer has a short version you can say out loud, then the detail and a tip.</p></div>' +
      '<div class="stats">' + stat(ALL.length, 'Questions') + stat(answered, 'Answers ready') + stat(TOPICS.length, 'Topics') +
      stat(known, 'You know') + stat(review, 'To review') + '</div>' +
      '<div class="section-h">How to use this</div><div class="howto"><ol>' +
      '<li><b>Study Hub</b>: browse or search all questions. Filter by level, topic, your status, or <b>Scenarios only</b> for the experienced-level scenario drills.</li>' +
      '<li>Open a question and say the <b>30-second answer</b> out loud before you read the detail.</li>' +
      '<li>Mark each one <b>✓ I know this</b> or <b>🔖 Review later</b>. Progress is saved in this browser.</li>' +
      '<li><b>Mock Interview</b>: random questions against a timer. Answer first, then reveal.</li>' +
      '<li>Day before the interview: read the <b>Cheat Sheet</b> and your <b>Review</b> list.</li>' +
      '<li><b>Project Story</b>: the pitch, architecture and batch flows for explaining your own project.</li>' +
      '<li>Some answers go beyond the o9 Academy docs. Those parts are tagged <em class="uv">(not in the source docs, verify)</em> or say <i>general knowledge, verify on your tenant</i>. Confirm them on your tenant before you rely on them.</li></ol></div>' +
      '<div class="section-h">Modules</div>' + (function () {
        var gs = [], by = {};
        TOPICS.forEach(function (t) { if (!by[t.group]) { by[t.group] = []; gs.push(t.group); } by[t.group].push(t); });
        return gs.map(function (g) { return '<div class="mod-h">' + esc(g) + '</div><div class="topic-grid">' + by[g].map(topicCard).join('') + '</div>'; }).join('');
      })();
    function stat(v, l) { return '<div class="stat"><span class="v">' + v + '</span><span class="l">' + l + '</span></div>'; }
  }
  function topicCard(t) {
    var qs = QMAP[t.id] || [];
    var k = qs.filter(function (r) { return PROG[r[0]] === 'known'; }).length;
    return '<a class="topic-card" href="#' + t.id + '"><div class="t">' + t.icon + ' ' + (t.num ? '<span class="tnum">' + t.num + '</span> ' : '') + esc(t.label) + '</div>' +
      '<div class="m"><span>' + esc(t.group) + '</span><span>' + k + '/' + qs.length + '</span></div>' +
      '<div class="mini-bar"><span style="width:' + (qs.length ? k / qs.length * 100 : 0) + '%"></span></div></a>';
  }

  var topState = { d: 'all', topic: 'all', status: 'all', type: 'top', query: '' };
  function typeOk(ty, x) { return ty === 'all' || (ty === 'proj' ? hasProj(x.id) : ty === 'cmpn' ? !!CMPN[x.id] : ty === 'top' ? x.top : (ty === 'scen') === x.sc); }
  var studyState = { d: 'all', topic: 'all', status: 'all', type: 'all', query: '' };
  function trBlock() {
    var n = TR.groups.reduce(function (a, g) { return a + g.rows.length; }, 0);
    return '<details class="tr-wrap" open><summary>🔁 SSIS / SQL → Int3 translator <span class="muted tr-count">' + n + ' rows</span></summary>' +
      '<p class="px-intro">' + esc(TR.intro) + '</p><input class="search tr-filter" type="search" placeholder="Filter the table, e.g. lookup, agent, merge…" />' +
      TR.groups.map(function (g, gi) {
        return '<div class="tr-group" id="tr-g' + gi + '"><div class="px-sub">' + esc(g.name) + '</div><div class="table-wrap"><table class="tr-table"><tr><th>SSIS / SQL</th><th>Int3</th><th>Where / how</th><th>Note</th></tr>' +
          g.rows.map(function (r) { return '<tr class="tr-row"><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td class="muted">' + esc(r[3] || '') + '</td></tr>'; }).join('') + '</table></div></div>';
      }).join('') + '</details>';
  }
  function viewList(opts) {
    var fixedTopic = opts.topic || null;
    var title = opts.title, sub = opts.sub, tag = opts.tag;
    var st = opts.reviewOnly ? { d: 'all', topic: 'all', status: 'review', type: 'all', query: '' } : studyState;
    if (fixedTopic) st = { d: 'all', topic: fixedTopic.id, status: 'all', type: 'all', query: '' };
    if (opts.topOnly) st = topState;
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">' + tag + '</div><h1>' + esc(title) + '</h1><p>' + sub + '</p></div>' +
      '<div class="controls">' +
      '<input class="search" type="search" placeholder="🔍 Search questions and answers…" value="' + esc(st.query) + '" />' +
      '<div class="chips" data-f="d">' + ['all', 'easy', 'medium', 'hard'].map(function (d) {
        return '<button class="chip ' + (st.d === d ? 'active' : '') + '" data-v="' + d + '">' + (d === 'all' ? 'All levels' : d[0].toUpperCase() + d.slice(1)) + '</button>';
      }).join('') + '</div>' +
      (fixedTopic ? '' : '<select class="select" data-f="topic"><option value="all">All topics</option>' + TOPICS.map(function (t) {
        return '<option value="' + t.id + '"' + (st.topic === t.id ? ' selected' : '') + '>' + (t.num || t.id.slice(1)) + ' · ' + esc(t.label) + '</option>';
      }).join('') + '</select>') +
      '<select class="select" data-f="type">' + [['all', 'All question types'], ['top', '★ ' + TOPL + ' must-know'], ['scen', 'Scenarios only'], ['concept', 'Concepts only'], ['proj', '🏭 Has project example'], ['cmpn', '🧩 Has CATMPN example']].map(function (o) {
        return '<option value="' + o[0] + '"' + (st.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>' +
      (opts.reviewOnly ? '' : '<select class="select" data-f="status">' + [['all', 'Any status'], ['new', 'Not marked yet'], ['known', 'Known'], ['review', 'Review later']].map(function (o) {
        return '<option value="' + o[0] + '"' + (st.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>') +
      '</div>' +
      (fixedTopic && fixedTopic.id === TR_TOPIC && TR ? trBlock() : '') +
      (fixedTopic && fixedTopic.id === 'm07-02' && window.INT3_SCOPE_GUIDE ? window.INT3_SCOPE_GUIDE : '') +
      (fixedTopic && fixedTopic.id === 'm07-03' && window.INT3_SPREAD_CALC ? window.INT3_SPREAD_CALC.html() : '') +
      (fixedTopic && fixedTopic.id === 'm03-04' && window.INT3_DRIFT ? window.INT3_DRIFT.html() : '') +
      (fixedTopic && guideFor(fixedTopic.id) ? (function () { var G = guideFor(fixedTopic.id), cid = G.topicMap[fixedTopic.id], chx = G.chapters.filter(function (c) { return c.id === cid; })[0]; return '<a class="ekg-banner mm-banner" href="#' + G.route + '?c=' + cid + '"><span class="eb-ic">🧠</span><span><b>Struggling to picture this? Read the mental model first.</b><br><span class="eb-sub">Chapter: ' + esc(chx.title) + '. One picture, a CATMPN example, the usual wrong ideas and two self-checks.</span></span><span class="eb-go">→</span></a>'; })() : '') +
      (fixedTopic && window.INT3_CATMPN_GLANCE && /^m06-/.test(fixedTopic.id) ? window.INT3_CATMPN_GLANCE : '') +
      (fixedTopic && window.INT3_CATMPN_GLANCE7 && /^m07-/.test(fixedTopic.id) ? window.INT3_CATMPN_GLANCE7 : '') +
      (fixedTopic && EKG && EKG_TOPICS.indexOf(fixedTopic.id) >= 0 ? '<a class="ekg-banner" href="#ekg"><span class="eb-ic">🧬</span><span><b>New to EKG? Read "How EKG works" first.</b><br><span class="eb-sub">Both tenants in one diagram, each Configurator setting mapped to your generated code, Tasks 1 to 22, one change traced end to end, and the traps.</span></span><span class="eb-go">→</span></a>' : '') +
      '<div class="count-row"><span id="count"></span><span><button class="btn small" id="projtog">🏭 ' + (PROJ_OPEN ? 'Close' : 'Open') + ' project boxes</button> <button class="btn small" id="expand">Expand all</button> <button class="btn small" id="collapse">Collapse all</button></span></div>' +
      '<div id="list"></div>';
    var listEl = $('#list');
    if (window.INT3_SPREAD_CALC && fixedTopic && fixedTopic.id === 'm07-03') window.INT3_SPREAD_CALC.bind(view);
    var trf = view.querySelector('.tr-filter');
    if (trf) trf.addEventListener('input', function () {
      var q = trf.value.trim().toLowerCase(), shown = 0;
      view.querySelectorAll('.tr-row').forEach(function (r) { var ok = !q || r.textContent.toLowerCase().indexOf(q) >= 0; r.style.display = ok ? '' : 'none'; if (ok) shown++; });
      view.querySelectorAll('.tr-group').forEach(function (g) { g.style.display = g.querySelector('.tr-row:not([style*="none"])') ? '' : 'none'; });
      view.querySelector('.tr-count').textContent = shown + ' rows';
    });
    function render() {
      var q = st.query.trim(), qhit = q ? searchQids(q) : {};
      var rows = ALL.filter(function (x) {
        var a = ANS[x.id] || {};
        var stt = PROG[x.id] || 'new';
        return (st.d === 'all' || x.d === st.d) &&
          (st.topic === 'all' || x.topic.id === st.topic) &&
          (st.status === 'all' || stt === st.status) &&
          typeOk(st.type, x) &&
          (!q || !!qhit[x.id]);
      });
      if (q) rows.sort(function (a, b) { return qhit[a.id] - qhit[b.id]; });
      else if (!fixedTopic) rows.sort(function (a, b) { return TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic) || a.n - b.n; });
      else rows.sort(function (a, b) { return a.n - b.n; });
      $('#count').textContent = rows.length + ' question' + (rows.length === 1 ? '' : 's');
      var secCount = {}; if (fixedTopic) rows.forEach(function (x) { secCount[x.sec] = (secCount[x.sec] || 0) + 1; });
      var lastSec = null;
      listEl.innerHTML = rows.length ? rows.map(function (x) {
        var head = '';
        if (fixedTopic && x.sec && x.sec !== lastSec) { lastSec = x.sec; head = '<div class="qa-sec"><span>' + esc(x.sec) + '</span><span class="qa-sec-n">' + secCount[x.sec] + '</span></div>'; }
        return head + qaCard(x, !fixedTopic);
      }).join('') :
        '<div class="empty">' + (opts.reviewOnly ? 'Nothing marked for review yet. Use “🔖 Review later” on any question.' : 'No questions match your filters.') + '</div>';
    }
    $('.search').addEventListener('input', function (e) { st.query = e.target.value; render(); });
    var pt = $('#projtog'); if (pt) pt.addEventListener('click', function () {
      PROJ_OPEN = !PROJ_OPEN; pt.textContent = '🏭 ' + (PROJ_OPEN ? 'Close' : 'Open') + ' project boxes';
      view.querySelectorAll('details.myproj').forEach(function (d) { d.open = PROJ_OPEN; });
    });
    view.querySelectorAll('.chips .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        st.d = b.getAttribute('data-v');
        view.querySelectorAll('.chips .chip').forEach(function (c) { c.classList.toggle('active', c === b); });
        render();
      });
    });
    view.querySelectorAll('select[data-f]').forEach(function (s) {
      s.addEventListener('change', function () { st[s.getAttribute('data-f')] = s.value; render(); });
    });
    $('#expand').addEventListener('click', function () { listEl.querySelectorAll('.qa').forEach(function (c) { c.classList.add('open'); }); });
    $('#collapse').addEventListener('click', function () { listEl.querySelectorAll('.qa').forEach(function (c) { c.classList.remove('open'); }); });
    wireList(listEl);
    render();
  }

  // Mock interview
  var mock = { topics: 'all', d: 'all', type: 'all', deck: [], i: 0, revealed: false, got: 0, again: 0, t0: 0, timer: null };
  function viewMock() {
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">Practice</div><h1>Mock Interview</h1>' +
      '<p>One random question at a time. Answer out loud before you reveal, then be honest with yourself: did you get it?</p></div>' +
      '<div class="controls">' +
      '<select class="select" id="m-topic"><option value="all">All topics</option>' + TOPICS.map(function (t) {
        return '<option value="' + t.id + '"' + (mock.topics === t.id ? ' selected' : '') + '>' + (t.num ? t.num + ' · ' : '') + esc(t.label) + '</option>'; }).join('') + '</select>' +
      '<div class="chips" id="m-d">' + ['all', 'easy', 'medium', 'hard'].map(function (d) {
        return '<button class="chip ' + (mock.d === d ? 'active' : '') + '" data-v="' + d + '">' + (d === 'all' ? 'All levels' : d[0].toUpperCase() + d.slice(1)) + '</button>'; }).join('') + '</div>' +
      '<select class="select" id="m-type">' + [['all', 'All question types'], ['top', '★ ' + TOPL + ' must-know'], ['scen', 'Scenarios only'], ['concept', 'Concepts only'], ['proj', '🏭 Has project example'], ['cmpn', '🧩 Has CATMPN example']].map(function (o) {
        return '<option value="' + o[0] + '"' + (mock.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<button class="btn primary" id="m-start">Start new round</button></div>' +
      '<div id="mock-card"></div>';
    $('#m-topic').addEventListener('change', function (e) { mock.topics = e.target.value; });
    $('#m-type').addEventListener('change', function (e) { mock.type = e.target.value; });
    $('#m-d').querySelectorAll('.chip').forEach(function (b) {
      b.addEventListener('click', function () { mock.d = b.getAttribute('data-v'); $('#m-d').querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('active', c === b); }); });
    });
    $('#m-start').addEventListener('click', startRound);
    if (!mock.deck.length) startRound(); else drawMock();
  }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function startRound() {
    mock.deck = shuffle(ALL.filter(function (x) {
      return (mock.topics === 'all' || x.topic.id === mock.topics) && (mock.d === 'all' || x.d === mock.d) && typeOk(mock.type, x);
    }).map(function (x) { return x.id; }));
    mock.i = 0; mock.got = 0; mock.again = 0; mock.revealed = false; mock.t0 = Date.now();
    drawMock();
  }
  function drawMock() {
    clearInterval(mock.timer);
    var el = $('#mock-card'); if (!el) return;
    if (!mock.deck.length) { el.innerHTML = '<div class="empty">No questions for this selection.</div>'; return; }
    if (mock.i >= mock.deck.length) {
      el.innerHTML = '<div class="mock"><div class="mock-q">Round complete 🎉</div><p>You got <b>' + mock.got + '</b> and marked <b>' + mock.again +
        '</b> for review, out of ' + mock.deck.length + '.</p><div class="qa-actions"><button class="btn primary" id="m-again">Start another round</button>' +
        '<a class="btn" href="#review">Open review list</a></div></div>';
      $('#m-again').addEventListener('click', startRound); return;
    }
    var x = BY_ID[mock.deck[mock.i]];
    var started = Date.now();
    el.innerHTML = '<div class="mock">' +
      '<div class="mock-meta"><span>Question ' + (mock.i + 1) + ' of ' + mock.deck.length + ' · ' + x.topic.icon + ' ' + esc(x.topic.label) + '</span>' +
      '<span><span class="badge ' + x.d + '">' + x.d + '</span> &nbsp;<span class="timer" id="m-timer">0:00</span></span></div>' +
      '<div class="mock-q">' + esc(x.q) + '</div>' +
      '<div id="m-ans" style="display:none">' + answerHtml(x) + '</div>' +
      '<div class="qa-actions" id="m-actions"><button class="btn primary" id="m-reveal">Reveal answer</button><button class="btn" id="m-skip">Skip</button></div>' +
      '<div class="mock-score"><span>✓ Got it: ' + mock.got + '</span><span>🔖 Review: ' + mock.again + '</span></div></div>';
    mock.timer = setInterval(function () {
      var s = Math.floor((Date.now() - started) / 1000), t = $('#m-timer');
      if (t) t.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); else clearInterval(mock.timer);
    }, 500);
    $('#m-skip').addEventListener('click', function () { mock.i++; drawMock(); });
    $('#m-reveal').addEventListener('click', function () {
      clearInterval(mock.timer);
      $('#m-ans').style.display = 'block';
      $('#m-actions').innerHTML = '<button class="btn on-known" style="background:var(--easy);border-color:var(--easy);color:#fff" id="m-got">✓ I got it</button>' +
        '<button class="btn" style="background:var(--warm);border-color:var(--warm);color:#111" id="m-rev">🔖 Need review</button>';
      $('#m-got').addEventListener('click', function () { setMark(x.id, 'known'); logMock(true); mock.got++; mock.i++; drawMock(); });
      $('#m-rev').addEventListener('click', function () { setMark(x.id, 'review'); logMock(false); mock.again++; mock.i++; drawMock(); });
    });
  }

  // ---------- Search everything ----------
  // A small in-browser search engine: stemming, stop words, Int3 synonyms, joined/split words,
  // typo correction, BM25-style field-weighted ranking, "phrases", -exclusions and topic numbers.
  var SIDX = null, POST = null, DF = null, SURF = null, NDOC = 0;
  var SEARCH_STOP = Object.create(null);
  ('a an the is are was were be been am do does did doing done i me my we our us you your it its this that these those ' +
   'what why how when where which who whom whose can could should would will shall may might must to of in on at by for ' +
   'with from as and or but if so than then there here about into over under between vs versus tell explain describe ' +
   'give walk through difference mean means meaning please just also get got use using used way some any all one').split(' ').forEach(function (w) { SEARCH_STOP[w] = 1; });
  // One-way synonyms: what you might type (often SSIS words) -> what the site calls it. Multi-word targets must appear together.
  var SEARCH_SYN = {
    foreach: ['iterator'], loop: ['iterator'], package: ['pipeline'], sproc: ['procedure'], variable: ['param'], param: ['parameter'],
    parameter: ['param'], config: ['configuration'], configuration: ['config'], conf: ['configuration'], job: ['schedule'],
    agent: ['airflow', 'schedule'], ftb: ['full tenant backup'], lookup: ['join', 'broadcast'], staging: ['in layer'],
    error: ['fail', 'exception'], failure: ['fail'], crash: ['fail'], rerun: ['retrigger', 'restart', 'rerunlatestrun'],
    retrigger: ['rerun'], restart: ['rerun'], upsert: ['merge'], merge: ['upsert'], cdc: ['incremental'], incremental: ['watermark'],
    scd: ['history'], credential: ['secret', 'password'], secret: ['credential'], mdx: ['ibpl'], cube: ['graphcube'],
    snf: ['snowflake'], snowflake: ['snf'], gcs: ['gcpgcs'], deploy: ['package', 'promote', 'migrate'], migration: ['migrate', 'promote', 'package'],
    migrate: ['promote', 'package'], email: ['mail'], mail: ['email'], notification: ['mail', 'alert'], slow: ['performance', 'tune'],
    performance: ['tune'], oom: ['memory'], reject: ['bad record'], validation: ['validate', 'is_valid'], dup: ['duplicate'],
    dedupe: ['duplicate'], rollover: ['roll over'], security: ['access control', 'role'], permission: ['role', 'access'],
    rbac: ['role', 'access control'], namedset: ['named set'], tz: ['timezone'], timezone: ['time zone'], dim: ['dimension'],
    ssis: ['translator'], sql: ['query']
  };
  var SYN_BY_STEM = null;
  function decodeEnt(s) { return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&[lr]squo;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&[a-z]+;|&#\d+;/g, ' '); }
  function txt(html) { return decodeEnt(plain(html)).replace(/\s+/g, ' ').trim(); }
  function deepTxt(o) {
    if (o == null) return '';
    if (typeof o === 'string') return txt(o);
    if (typeof o === 'number') return '';
    if (Array.isArray(o)) return o.map(deepTxt).join(' · ');
    return Object.keys(o).filter(function (k) { return k !== 'ids' && k !== 'diagram'; }).map(function (k) { return deepTxt(o[k]); }).join(' · ');
  }
  function stem(w) {
    if (w.length < 4 || /\d/.test(w) || w.indexOf('_') >= 0) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ss|us|is)$/.test(w)) return w;
    if (/(sses|xes|ches|shes|zes)$/.test(w)) w = w.slice(0, -2);
    else if (/ing$/.test(w) && w.length >= 6) { w = w.slice(0, -3); if (w.length > 3 && /([^aeioulsz])\1$/.test(w)) w = w.slice(0, -1); }
    else if (/ed$/.test(w) && w.length >= 5) { w = w.slice(0, -2); if (w.length > 3 && /([^aeioulsz])\1$/.test(w)) w = w.slice(0, -1); }
    else if (/s$/.test(w)) w = w.slice(0, -1);
    if (/e$/.test(w) && w.length > 4) w = w.slice(0, -1);
    return w;
  }
  // Tokens: lowercase words split on anything not a letter/digit, plus camelCase parts and snake_case whole.
  function tokens(s, out) {
    out = out || [];
    var m = String(s).match(/[A-Za-z0-9_]+/g) || [];
    for (var i = 0; i < m.length; i++) {
      var raw = m[i], low = raw.toLowerCase();
      if (raw.indexOf('_') >= 0) { if (raw.length > 2) out.push(low.replace(/^_+|_+$/g, '')); low.split('_').forEach(function (p) { if (p) out.push(p); }); }
      else out.push(low);
      if (/[a-z][A-Z]/.test(raw)) raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_]+/).forEach(function (p) { if (p && p.toLowerCase() !== low) out.push(p.toLowerCase()); });
    }
    return out;
  }
  var FIELD_W = { t: 10, u: 3, s: 4, b: 1 }, K1 = 1.2, BB = 0.75;
  function addEntry(e) { e.short = e.short || ''; e.body = e.body || ''; e.sub = e.sub || ''; SIDX.push(e); }
  function buildIndex() {
    if (SIDX) return SIDX;
    SIDX = [];
    if (STRUCT) STRUCT.modules.forEach(function (m) {
      var first = m.topics[0];
      addEntry({ type: 'Topic', icon: '📦', title: 'Module ' + m.num + ': ' + m.name, num: 'm' + m.num,
        body: m.topics.map(function (t) { return t.num + ' ' + t.label; }).join(' · '), hash: '#' + first.id });
    });
    TOPICS.forEach(function (t) {
      var secs = {}; (QMAP[t.id] || []).forEach(function (r) { if (r[4]) secs[r[4]] = 1; });
      addEntry({ type: 'Topic', icon: t.icon, title: (t.num ? t.num + ' ' : '') + t.label, num: t.num || '', tid: t.id,
        sub: t.group + ' · ' + (QMAP[t.id] || []).length + ' questions', body: 'Sections: ' + Object.keys(secs).join(' · '), hash: '#' + t.id });
    });
    ALL.forEach(function (x) {
      var a = ANS[x.id] || {};
      addEntry({ type: x.sc ? 'Scenario' : 'Question', icon: x.topic.icon, title: x.q, qid: x.id, top: x.top,
        sub: (x.topic.num ? x.topic.num + ' ' : '') + x.topic.label + ' · ' + x.d + (x.top ? ' · top ' + TOPN : ''),
        short: txt(a.s), body: [txt(a.a), txt(a.tip), txt(PLINES[x.id] || ''), txt(CMPN[x.id] || '')].join(' '), hash: '#' + x.topic.id + '?open=' + x.id });
    });
    if (TR) TR.groups.forEach(function (g) { g.rows.forEach(function (r) {
      addEntry({ type: 'Cheat Sheet', icon: '🔁', title: r[0] + ' → ' + r[1], sub: 'SSIS translator · ' + g.name, body: txt(r[2] + ' ' + (r[3] || '')), hash: '#' + TR_TOPIC }); }); });
    CHEAT.forEach(function (c, ci) {
      c.items.forEach(function (it) { addEntry({ type: 'Cheat Sheet', icon: c.icon, title: c.title, body: txt(it), hash: '#cheatsheet?sec=' + ci }); });
    });
    GOT.conflicts.forEach(function (c, i) { addEntry({ type: 'Gotcha', icon: '⚖️', title: txt(c.title), body: txt([c.a && c.a.claim, c.b && c.b.claim, c.say].join(' · ')), hash: '#gotchas?g=c' + i }); });
    GOT.dontSay.forEach(function (d, i) { addEntry({ type: 'Gotcha', icon: '🚫', title: 'Don\'t say: ' + txt(d.wrong), body: txt([d.right, d.why].join(' · ')), hash: '#gotchas?g=d' + i }); });
    if (EKG) {
      EKG.map.forEach(function (r) { addEntry({ type: 'Project', icon: '🧬', title: 'EKG setting → code: ' + txt(r[0]).slice(0, 80), body: txt(r.slice(1, 3).join(' · ')), hash: '#ekg?at=ek-map' }); });
      EKG.timeline.forEach(function (t) { addEntry({ type: 'Project', icon: '🧬', title: 'EKG Task ' + t.n + ': ' + txt(t.title), body: txt([t.why || '', t.click, t.creates, t.check].join(' · ')), hash: '#ekg?at=ek-tasks' }); });
      EKG.traps.forEach(function (t) { addEntry({ type: 'Gotcha', icon: '🧬', title: 'EKG trap: ' + txt(t.wrong), body: txt(t.right), hash: '#ekg' }); });
      EKG.ssis.forEach(function (r) { addEntry({ type: 'Cheat Sheet', icon: '🧬', title: 'EKG in SSIS terms: ' + txt(r[0]) + ' → ' + txt(r[1]), body: txt(r[2]), hash: '#ekg?at=ek-ssis' }); });
    }
    if (PROJ) {
      var P = PROJ;
      if (P.intro) addEntry({ type: 'Project', icon: '🗺️', title: 'Project pitch', body: txt(P.intro), hash: '#project?at=px-pitch' });
      (P.layers || []).forEach(function (l) { addEntry({ type: 'Project', icon: '🗺️', title: 'Layer: ' + l.name, body: txt([l.sub, l.note].join(' · ')), hash: '#project?at=px-arch' }); });
      (P.rules || []).forEach(function (r) { addEntry({ type: 'Project', icon: '🗺️', title: 'Interface: ' + txt(r[0]), body: txt(r.slice(1).join(' · ')), hash: '#project?at=px-rules' }); });
      (P.batches || []).forEach(function (b) { addEntry({ type: 'Project', icon: '🗺️', title: 'Batch: ' + txt(b.name || b.title || ''), body: deepTxt(b), hash: '#project?at=px-batches' }); });
      (P.recovery || []).forEach(function (r, i) { addEntry({ type: 'Project', icon: '🗺️', title: 'If a batch fails, step ' + (i + 1), body: txt(r), hash: '#project?at=px-recovery' }); });
    }
    if (PX) {
      if (PX.journey) {
        (PX.journey.steps || []).forEach(function (s) { addEntry({ type: 'Project', icon: '🧭', title: 'Record journey · ' + txt(s.layer) + ': ' + txt(s.title), body: deepTxt([s.what, s.note, s.table]), hash: '#project?at=px-journey' }); });
        if (PX.journey.badRow) addEntry({ type: 'Project', icon: '🧭', title: 'Record journey: a bad row', body: txt(PX.journey.badRow), hash: '#project?at=px-journey' });
        if (PX.journey.deletedDealer) addEntry({ type: 'Project', icon: '🧭', title: 'Record journey: a deleted dealer', body: deepTxt(PX.journey.deletedDealer), hash: '#project?at=px-journey' });
      }
      (PX.decisions || []).forEach(function (d) { addEntry({ type: 'Project', icon: '⚖️', title: 'Design decision: ' + txt(d.title), short: txt(d.choice), body: deepTxt([d.problem, d.alternative, d.tradeoff]), hash: '#project?at=px-decisions' }); });
      if (PX.anatomy) {
        (PX.anatomy.blocks || []).forEach(function (b) { addEntry({ type: 'Project', icon: '🔬', title: 'EKG transformer block ' + b.n + ': ' + txt(b.name), body: deepTxt([b.does, b.ssis]), hash: '#project?at=px-anatomy' }); });
        addEntry({ type: 'Project', icon: '🔬', title: 'How to read an EKG transformer: checklist and fields', body: deepTxt([PX.anatomy.intro, PX.anatomy.checklist, PX.anatomy.fields, PX.anatomy.ssis]), hash: '#project?at=px-anatomy' });
      }
      if (PX.ladder) {
        if (PX.ladder.short) addEntry({ type: 'Project', icon: '🪜', title: 'Pitch (short and long)', body: deepTxt([PX.ladder.short, PX.ladder.long]), hash: '#project?at=px-ladder' });
        (PX.ladder.layers || []).forEach(function (l) { (l.followups || []).forEach(function (f) { addEntry({ type: 'Project', icon: '🪜', title: 'Follow-up · ' + txt(l.topic) + ': ' + txt(f.q), body: txt(f.a), hash: '#project?at=px-ladder' }); }); });
      }
    }
    if (OPS) {
      (OPS.tables || []).forEach(function (t) { addEntry({ type: 'Project', icon: '🗄️', title: 'Control table: ' + txt(t.name), body: deepTxt(t), hash: '#project?at=px-ops' }); });
      Object.keys(OPS.layers || {}).forEach(function (k) { (OPS.layers[k].failures || []).forEach(function (f) { addEntry({ type: 'Project', icon: '🗺️', title: k + ' layer failure: ' + txt(f.symptom), body: deepTxt([f.cause, f.look, f.fix]), hash: '#project?at=px-arch' }); }); });
      Object.keys(OPS.batches || {}).forEach(function (k) { addEntry({ type: 'Project', icon: '🗺️', title: k + ' batch: what to watch', body: deepTxt(OPS.batches[k]), hash: '#project?at=px-batches' }); });
    }
    FLOWS.forEach(function (f) {
      var base = '#flows?b=' + f.key, lab = f.label.replace(' batch', '');
      addEntry({ type: 'Project', icon: '🔀', title: lab + ' batch flow (diagram)', body: deepTxt([f.F.intro, f.F.notes, f.F.example]), hash: base });
      (function walk(rows) { rows.forEach(function (r) { if (r.lanes) r.lanes.forEach(function (l) { walk(l.rows); });
        else addEntry({ type: 'Project', icon: '🔀', title: lab + ' flow · ' + txt(r.name), body: deepTxt([r.sub || '', r.items || [], r.trig || '', r.steps || []]), hash: base + '&at=' + wfSlug(r.name) }); }); })(f.F.rows);
    });
    GUIDES.forEach(function (G) {
      G.chapters.forEach(function (c, i) {
        addEntry({ type: 'Guide', icon: '🧠', title: 'M' + G.module + ' map ' + i + ' · ' + txt(c.title), sub: G.nav,
          short: txt(c.picture), body: deepTxt([c.laws, c.example, c.wrong, c.check]), hash: '#' + G.route + '?c=' + c.id });
      });
      addEntry({ type: 'Guide', icon: '🧠', title: 'M' + G.module + ' map: the ' + G.laws.length + ' laws', sub: G.nav, body: deepTxt(G.laws), hash: '#' + G.route + '?c=mm-laws' });
    });
    [[window.INT3_CATMPN_GLANCE, 'm06-01', 'CATMPN model at a glance (Module 6)'], [window.INT3_CATMPN_GLANCE7, 'm07-01', 'CATMPN rules at a glance (Module 7)']].forEach(function (g) {
      if (g[0]) addEntry({ type: 'Guide', icon: '🧩', title: g[2], body: txt(g[0]), hash: '#' + g[1] + '?at=cmpn-glance' });
    });
    if (window.INT3_SCOPE_GUIDE) addEntry({ type: 'Guide', icon: '🧭', title: 'Which scope? Decision table (7.2)', body: txt(window.INT3_SCOPE_GUIDE), hash: '#m07-02?at=scope-guide' });
    if (window.INT3_DRIFT) addEntry({ type: 'Project', icon: '🔀', title: 'Environment drift: catprismbatch vs catprismpreprod', body: txt(window.INT3_DRIFT.html()), hash: '#m03-04?at=sc-wrap' });
    // Inverted index with BM25F-style normalised term weights.
    var FIELDS = ['t', 'u', 's', 'b'], lens = { t: 0, u: 0, s: 0, b: 0 }, toks = [];
    SIDX.forEach(function (e, i) {
      e.i = i;
      var f = { t: tokens(e.title), u: tokens(e.sub), s: tokens(e.short), b: tokens(e.body) };
      toks.push(f); FIELDS.forEach(function (k) { lens[k] += f[k].length; });
      e.all = (e.title + ' \n ' + e.sub + ' \n ' + e.short + ' \n ' + e.body).toLowerCase();
      e.lt = e.title.toLowerCase();
    });
    NDOC = SIDX.length;
    var avg = {}; FIELDS.forEach(function (k) { avg[k] = Math.max(1, lens[k] / NDOC); });
    POST = Object.create(null); DF = Object.create(null); SURF = Object.create(null);
    toks.forEach(function (f, i) {
      var acc = Object.create(null);
      FIELDS.forEach(function (k) {
        var norm = 1 - BB + BB * (f[k].length / avg[k]);
        f[k].forEach(function (w) {
          var s = stem(w); acc[s] = (acc[s] || 0) + FIELD_W[k] / norm;
          var sf = SURF[s] || (SURF[s] = Object.create(null)); sf[w] = (sf[w] || 0) + 1;
        });
      });
      for (var s in acc) { (POST[s] || (POST[s] = [])).push(i, acc[s]); DF[s] = (DF[s] || 0) + 1; }
    });
    SEARCH_VOCAB = Object.keys(POST);
    SURF_WORDS = [];
    SEARCH_VOCAB.forEach(function (s) { for (var w in SURF[s]) if (w.length >= 3 && !/\d/.test(w)) SURF_WORDS.push(w); });
    return SIDX;
  }
  var SEARCH_VOCAB = [], SURF_WORDS = [];
  function idf(s) { var d = DF[s] || 0; return Math.log(1 + (NDOC - d + 0.5) / (d + 0.5)); }
  function bestSurface(s) { var sf = SURF[s] || Object.create(null), b = s, n = -1; for (var w in sf) if (sf[w] > n) { n = sf[w]; b = w; } return b; }
  function editDist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], pp = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var rowMin = i;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
        cur[j] = v; if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      pp = prev; prev = cur;
    }
    return prev[b.length];
  }
  function synAlts(w) {
    if (!SYN_BY_STEM) { SYN_BY_STEM = Object.create(null); Object.keys(SEARCH_SYN).forEach(function (k) { SYN_BY_STEM[stem(k)] = SEARCH_SYN[k]; }); }
    return SEARCH_SYN[w] || SYN_BY_STEM[stem(w)] || [];
  }
  // Parse a query into concepts (one per meaningful word), each with alternative ways to match it.
  function parseQuery(q) {
    buildIndex();
    var res = { concepts: [], phrases: [], excl: [], pins: [], fixes: [], hl: [] };
    var s = q.replace(/"([^"]+)"/g, function (m, p) { var ph = p.toLowerCase().replace(/\s+/g, ' ').trim(); if (ph) res.phrases.push(ph); return ' ' + p + ' '; });
    s = s.replace(/(^|\s)-([A-Za-z0-9_]{2,})/g, function (m, a, w) { res.excl.push(stem(w.toLowerCase())); return ' '; });
    var raw = s.trim();
    // Topic numbers and ids: 6.3, m6, m06-03, t21-09
    var mt = raw.match(/^m?(\d{1,2})\.(\d{1,2})$/i), mm = raw.match(/^m(\d{1,2})$/i), mid = raw.match(/^(m\d\d-\d\d|t\d\d-\d\d|t\d\d)$/i);
    if (mt) { var num = (+mt[1]) + '.' + (+mt[2]); SIDX.forEach(function (e) { if (e.type === 'Topic' && e.num === num) res.pins.push(e); }); }
    if (mm) { var n = +mm[1]; SIDX.forEach(function (e) { if (e.num === 'm' + n || (e.type === 'Topic' && e.num && e.num.split('.')[0] === String(n)) || (e.type === 'Guide' && e.title.indexOf('M' + n + ' map') === 0)) res.pins.push(e); }); }
    if (mid) { var id = mid[1].toLowerCase(); id = HIDDEN[id] || id; SIDX.forEach(function (e) { if (e.qid === id || e.tid === id) res.pins.push(e); }); }
    if (res.pins.length) return res;
    var words = [], parts = Object.create(null);
    (raw.match(/[A-Za-z0-9_]+/g) || []).forEach(function (r) {
      var low = r.toLowerCase().replace(/^_+|_+$/g, ''); if (!low || words.indexOf(low) >= 0) return;
      words.push(low);
      var ps = r.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_]+/).map(function (x) { return x.toLowerCase(); }).filter(Boolean);
      if (ps.length > 1) parts[low] = ps;
    });
    var content = words.filter(function (w) { return !SEARCH_STOP[w]; });
    if (!content.length) content = words;
    content.forEach(function (w, wi) {
      var st = stem(w), alts = [], fix = null;
      if (POST[st]) alts.push({ toks: [st], f: 1, hl: [st] });
      if (parts[w] && (!POST[st] || DF[st] < 5)) { var pt = parts[w].map(stem); if (pt.every(function (x) { return POST[x]; })) alts.push({ toks: pt, f: 0.8, hl: pt }); }
      if (w.length >= 3) {
        var pre = [], sub = [];
        for (var i = 0; i < SEARCH_VOCAB.length; i++) {
          var v = SEARCH_VOCAB[i]; if (v === st) continue;
          var p = v.indexOf(w.length >= 4 ? st : w);
          if (p === 0) pre.push(v); else if (p > 0 && w.length >= 5 && v.indexOf(w) > 0) sub.push(v);
        }
        pre.sort(function (a, b) { return DF[b] - DF[a]; }).slice(0, 40).forEach(function (v) { alts.push({ toks: [v], f: 0.7, hl: [st] }); });
        sub.sort(function (a, b) { return DF[b] - DF[a]; }).slice(0, 40).forEach(function (v) { alts.push({ toks: [v], f: 0.45, hl: [w] }); });
      }
      // joined with the next word: "etl user" -> etluser
      var nx = content[wi + 1];
      if (nx) { var j = stem(w + nx); if (POST[j]) alts.push({ toks: [j], f: 0.95, hl: [w + nx], join: wi + 1 }); }
      var pv = content[wi - 1];
      if (pv) { var j2 = stem(pv + w); if (POST[j2]) alts.push({ toks: [j2], f: 0.95, hl: [pv + w] }); }
      // split: "badrecords" -> bad records
      if (w.length >= 6 && (!POST[st] || DF[st] < 5)) {
        var best = null;
        for (var k = 2; k <= w.length - 2; k++) {
          var a1 = stem(w.slice(0, k)), a2 = stem(w.slice(k));
          if (POST[a1] && POST[a2] && w.slice(0, k).length >= 3 && w.slice(k).length >= 3) { var sc = Math.min(DF[a1], DF[a2]); if (!best || sc > best.sc) best = { sc: sc, t: [a1, a2] }; }
        }
        if (best) alts.push({ toks: best.t, f: 0.85, hl: best.t });
      }
      synAlts(w).forEach(function (x) {
        var tt = tokens(x).map(stem).filter(function (t) { return POST[t]; });
        if (tt.length && tt.length === tokens(x).length) alts.push({ toks: tt, f: 0.55, hl: tt, syn: x });
      });
      // typo: nothing matched at all
      if (!alts.length && w.length >= 4 && !/\d/.test(w)) {
        var max = w.length >= 8 ? 2 : 1, cand = null;
        for (var c = 0; c < SURF_WORDS.length; c++) {
          var sw = SURF_WORDS[c]; if (Math.abs(sw.length - w.length) > max) continue;
          var d = editDist(w, sw, max);
          if (d <= max) { var ss = stem(sw), df = DF[ss] || 0; if (!cand || d < cand.d || (d === cand.d && df > cand.df)) cand = { d: d, df: df, w: sw, s: ss }; }
        }
        if (cand) { alts.push({ toks: [cand.s], f: 0.8, hl: [cand.s] }); fix = [w, cand.w]; res.fixes.push(fix); }
      }
      res.concepts.push({ w: w, alts: alts });
      alts.forEach(function (a) { a.hl.forEach(function (h) { if (res.hl.indexOf(h) < 0) res.hl.push(h); }); });
    });
    return res;
  }
  function postMap(s) { var P = POST[s] || [], m = Object.create(null); for (var i = 0; i < P.length; i += 2) m[P[i]] = P[i + 1]; return m; }
  function conceptScores(c) {
    var m = Object.create(null);
    c.alts.forEach(function (alt) {
      var maps = alt.toks.map(postMap), first = maps[0], w = alt.toks.map(idf);
      for (var e in first) {
        var s = 0, ok = true;
        for (var t = 0; t < maps.length; t++) { var tf = maps[t][e]; if (tf == null) { ok = false; break; } s += w[t] * tf / (K1 + tf); }
        if (!ok) continue;
        s = alt.f * s / maps.length;
        if (!(m[e] >= s)) m[e] = s;
      }
    });
    return m;
  }
  // Returns every matching entry, best first, with coverage info. type filtering is done by the caller.
  function rankSearch(q) {
    var P = parseQuery(q), out = [];
    if (P.pins.length) return { list: P.pins.map(function (e) { return { e: e, s: 999, hit: 1, of: 1 }; }), P: P };
    var n = P.concepts.length;
    if (!n && !P.phrases.length) return { list: [], P: P };
    var maps = P.concepts.map(conceptScores), union = Object.create(null);
    maps.forEach(function (m) { for (var e in m) union[e] = 1; });
    if (!n) SIDX.forEach(function (e) { union[e.i] = 1; });
    var need = n <= 2 ? n : Math.ceil(n * 0.6), rows = [];
    var titleRe = P.concepts.map(function (c) { var st = stem(c.w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return st.length >= 2 ? new RegExp('\\b' + st) : null; });
    var rawl = q.toLowerCase().replace(/"/g, '').replace(/\s+/g, ' ').trim();
    Object.keys(union).forEach(function (k) {
      var e = SIDX[k], hit = 0, sc = 0, miss = [];
      for (var c = 0; c < n; c++) { var v = maps[c][k]; if (v) { hit++; sc += v; } else miss.push(P.concepts[c].w); }
      if (P.phrases.some(function (ph) { return e.all.indexOf(ph) < 0; })) return;
      if (P.excl.length && P.excl.some(function (x) { return POST[x] && postMap(x)[k] != null; })) return;
      if (rawl.length > 3 && e.lt.indexOf(rawl) >= 0) sc *= 1.6;
      if (n) { var th = 0; for (var c2 = 0; c2 < n; c2++) if (titleRe[c2] && titleRe[c2].test(e.lt)) th++; sc *= 1 + 0.6 * th / n; }
      if (e.type === 'Topic' || e.type === 'Guide') sc *= 1.15;
      if (e.top) sc *= 1.08;
      rows.push({ e: e, s: sc, hit: hit, of: n, miss: miss });
    });
    var full = rows.filter(function (r) { return r.hit >= need; });
    if (!full.length && n > 1) { P.partial = true; full = rows.filter(function (r) { return r.hit >= Math.max(1, n - 1); }); }
    full.sort(function (a, b) { return b.hit - a.hit || b.s - a.s || a.e.title.length - b.e.title.length; });
    return { list: full, P: P };
  }
  function hlRegex(terms) {
    var parts = terms.filter(function (w) { return w && w.length >= 2; }).map(function (w) {
      var x = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return (w.length < 4 ? '\\b' + x + '[a-z0-9]*' : x + '[a-z0-9]*');
    });
    return parts.length ? new RegExp('(' + parts.sort(function (a, b) { return b.length - a.length; }).join('|') + ')', 'ig') : null;
  }
  function hl(text, re) { var t = esc(text); return re ? t.replace(re, '<mark>$1</mark>') : t; }
  function snippet(body, re) {
    if (!body) return '';
    if (!re) return body.slice(0, 170) + (body.length > 170 ? '…' : '');
    var pos = [], m; re.lastIndex = 0;
    while ((m = re.exec(body)) && pos.length < 400) { pos.push([m.index, m[0].toLowerCase()]); if (!m[0].length) re.lastIndex++; }
    re.lastIndex = 0;
    if (!pos.length) return body.slice(0, 170) + (body.length > 170 ? '…' : '');
    var best = pos[0][0], bestN = 0;
    for (var i = 0; i < pos.length; i++) {
      var seen = {}, cnt = 0;
      for (var j = i; j < pos.length && pos[j][0] < pos[i][0] + 190; j++) { var k = pos[j][1].slice(0, 5); if (!seen[k]) { seen[k] = 1; cnt++; } }
      if (cnt > bestN) { bestN = cnt; best = pos[i][0]; }
    }
    var st = Math.max(0, best - 60), en = Math.min(body.length, st + 240);
    return (st ? '…' : '') + body.slice(st, en) + (en < body.length ? '…' : '');
  }
  // Highlight words inside a rendered element (used when a search result is opened).
  function markIn(root, terms) {
    var re = hlRegex(terms); if (!root || !re) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], nd;
    while ((nd = walker.nextNode())) { if (nd.parentNode && !/^(SCRIPT|STYLE|MARK|TEXTAREA)$/.test(nd.parentNode.nodeName)) nodes.push(nd); }
    var count = 0;
    nodes.forEach(function (node) {
      if (count > 150) return;
      var s = node.nodeValue; re.lastIndex = 0; if (!re.test(s)) return; re.lastIndex = 0;
      var frag = document.createDocumentFragment(), last = 0, m;
      while ((m = re.exec(s))) { if (!m[0].length) { re.lastIndex++; continue; } frag.appendChild(document.createTextNode(s.slice(last, m.index))); var mk = document.createElement('mark'); mk.className = 'find-hl'; mk.textContent = m[0]; frag.appendChild(mk); last = m.index + m[0].length; count++; }
      frag.appendChild(document.createTextNode(s.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }
  // Used by Study Hub and topic filters so they agree with Search everything.
  function searchQids(q) {
    var r = rankSearch(q), m = {};
    r.list.forEach(function (x, i) { if (x.e.qid) m[x.e.qid] = i + 1; });
    return m;
  }
  if (window.requestIdleCallback) requestIdleCallback(function () { buildIndex(); }, { timeout: 4000 }); else setTimeout(buildIndex, 1500);

  var RECENT_KEY = 'int3-recent-searches', HIDEK_KEY = 'int3-search-hide-known';
  function getRecent() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } }
  function addRecent(q) { q = (q || '').trim(); if (q.length < 2) return; var r = getRecent().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); }); r.unshift(q); try { localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 8))); } catch (e) {} }
  var searchState = { q: '', type: 'All' };
  var SEARCH_TYPES = ['All', 'Topic', 'Question', 'Scenario', 'Guide', 'Gotcha', 'Cheat Sheet', 'Project'];
  function viewSearch(q0, t0) {
    if (q0 != null) searchState.q = q0;
    if (t0 && SEARCH_TYPES.indexOf(t0) >= 0) searchState.type = t0; else if (q0 != null) searchState.type = 'All';
    var total = buildIndex().length, hideKnown = false;
    try { hideKnown = !!localStorage.getItem(HIDEK_KEY); } catch (e) {}
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">🔎 · Search</div><h1>Search everything</h1>' +
      '<p>One box across all ' + total + ' entries: topics, every question and answer with its project boxes, scenarios, the mental maps, gotchas, the cheat sheet and the project story. Type a concept, an error message, a table name or a topic number like <b>6.3</b>.</p></div>' +
      '<div class="srch-tools"><input class="srch-input" type="search" autocomplete="off" aria-label="Search all content" placeholder="Search, e.g. orchestrator, updateparam, 403 backup, spread, 6.3, &quot;exact phrase&quot;, -exclude…" value="' + esc(searchState.q) + '" />' +
      '<div class="srch-row"><div class="chips srch-chips"></div><label class="srch-hide"><input type="checkbox" id="srch-hidek"' + (hideKnown ? ' checked' : '') + '> Hide what I know</label></div></div>' +
      '<div id="srch-results" aria-live="polite"></div>';
    var input = $('.srch-input'), res = $('#srch-results'), chipsEl = view.querySelector('.srch-chips'), sel = -1, lastHl = [];
    function syncUrl(q) {
      var h = '#search' + (q ? '?q=' + encodeURIComponent(q) + (searchState.type !== 'All' ? '&t=' + encodeURIComponent(searchState.type) : '') : '');
      try { history.replaceState(null, '', h); } catch (e) {}
      document.title = '🔍 ' + (q ? '"' + q + '"' : 'Search') + ' · Int3';
    }
    function drawChips(counts) {
      chipsEl.innerHTML = SEARCH_TYPES.map(function (t) {
        var n = counts ? counts[t] || 0 : null;
        return '<button class="chip' + (searchState.type === t ? ' active' : '') + (counts && !n && t !== 'All' ? ' dim' : '') + '" data-t="' + t + '">' + t + (counts ? ' <span class="chip-n">' + n + '</span>' : '') + '</button>';
      }).join('');
      chipsEl.querySelectorAll('.chip').forEach(function (b) { b.addEventListener('click', function () { searchState.type = b.getAttribute('data-t'); render(); input.focus(); }); });
    }
    function item(r, re) {
      var e = r.e, st = e.qid ? PROG[e.qid] : null;
      var href = e.hash + (lastHl.length ? (e.hash.indexOf('?') >= 0 ? '&' : '?') + 'hl=' + encodeURIComponent(lastHl.join(' ')) : '');
      return '<a class="srch-item" href="' + href + '"><span class="srch-ic">' + e.icon + '</span><span class="srch-body">' +
        '<span class="srch-title">' + hl(e.title, re) + (st === 'known' ? ' <span class="srch-st st-k">✓ known</span>' : st === 'review' ? ' <span class="srch-st st-r">🔖 review</span>' : '') + '</span>' +
        (e.sub ? '<span class="srch-sub">' + esc(e.sub) + '</span>' : '') +
        '<span class="srch-snip">' + hl(snippet(e.short && e.short.length > 40 ? e.short + ' ' + e.body : e.body || e.short, re), re) + '</span>' +
        (r.miss && r.miss.length && r.hit < r.of ? '<span class="srch-miss">Not matched: ' + r.miss.map(esc).join(', ') + '</span>' : '') +
        '</span><span class="srch-type t-' + e.type.replace(/\s/g, '').toLowerCase() + '">' + e.type + '</span></a>';
    }
    function renderEmpty() {
      drawChips(null);
      var rec = getRecent();
      res.innerHTML = (rec.length ? '<div class="srch-recent"><b>Recent:</b> ' + rec.map(function (r) { return '<button class="chip srch-rq" type="button">' + esc(r) + '</button>'; }).join('') + ' <button class="srch-clear" type="button">clear</button></div>' : '') +
        '<div class="srch-hint">Start typing to search. Press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> anywhere to open search, <kbd>↑</kbd> <kbd>↓</kbd> to move, <kbd>Enter</kbd> to open.<br>' +
        'Tips: plurals and typos are fine · <b>"exact phrase"</b> · <b>-word</b> excludes · <b>6.3</b> or <b>m6</b> jumps to a topic or module · SSIS words work too (foreach, package, lookup).</div>';
      res.querySelectorAll('.srch-rq').forEach(function (b) { b.addEventListener('click', function () { input.value = b.textContent; render(); input.focus(); }); });
      var cl = res.querySelector('.srch-clear'); if (cl) cl.addEventListener('click', function () { try { localStorage.removeItem(RECENT_KEY); } catch (e) {} renderEmpty(); });
    }
    function render() {
      var q = input.value.trim(); searchState.q = input.value; sel = -1;
      syncUrl(q);
      if (!q) { lastHl = []; renderEmpty(); return; }
      var R = rankSearch(q), P = R.P, list = R.list;
      if (hideKnown) list = list.filter(function (r) { return !(r.e.qid && PROG[r.e.qid] === 'known'); });
      var counts = { All: list.length }; list.forEach(function (r) { counts[r.e.type] = (counts[r.e.type] || 0) + 1; });
      drawChips(counts);
      lastHl = P.hl.slice(0, 12);
      var re = hlRegex(lastHl.concat(P.phrases));
      var shown = searchState.type === 'All' ? list : list.filter(function (r) { return r.e.type === searchState.type; });
      var note = '';
      if (P.fixes.length) note += '<div class="srch-note">Showing results for <b>' + P.fixes.map(function (f) { return esc(f[1]); }).join(', ') + '</b> (you typed ' + P.fixes.map(function (f) { return esc(f[0]); }).join(', ') + ').</div>';
      if (P.partial) note += '<div class="srch-note">No entry has all your words, so these match most of them.</div>';
      if (!shown.length) { res.innerHTML = note + '<div class="srch-hint">No matches for “' + esc(q) + '”' + (searchState.type !== 'All' ? ' in ' + searchState.type + '. Try the All chip' : '') + (hideKnown ? ', or untick Hide what I know' : '') + '. Try fewer or different words.</div>'; return; }
      var h = note + '<div class="srch-count">' + shown.length + ' result' + (shown.length === 1 ? '' : 's') + (P.pins.length ? ' for that number' : '') + '</div>';
      if (searchState.type === 'All' && shown.length > 10 && !P.pins.length) {
        var top = shown.slice(0, 8), rest = shown.slice(8), groups = {};
        h += '<div class="srch-group-h">Best matches</div>' + top.map(function (r) { return item(r, re); }).join('');
        rest.forEach(function (r) { (groups[r.e.type] = groups[r.e.type] || []).push(r); });
        SEARCH_TYPES.slice(1).forEach(function (t) {
          var g = groups[t]; if (!g) return;
          h += '<div class="srch-group-h">' + t + ' <span class="chip-n">' + g.length + ' more</span></div>' + g.slice(0, 12).map(function (r) { return item(r, re); }).join('') +
            (g.length > 12 ? '<button class="srch-more" type="button" data-t="' + t + '">Show all ' + counts[t] + ' ' + t + ' results →</button>' : '');
        });
      } else {
        h += shown.slice(0, 120).map(function (r) { return item(r, re); }).join('') + (shown.length > 120 ? '<div class="srch-hint">Showing the top 120. Add a word or pick a type to narrow it down.</div>' : '');
      }
      res.innerHTML = h;
      res.querySelectorAll('.srch-more').forEach(function (b) { b.addEventListener('click', function () { searchState.type = b.getAttribute('data-t'); render(); window.scrollTo(0, 0); input.focus(); }); });
      res.querySelectorAll('.srch-item').forEach(function (a) { a.addEventListener('click', function () { addRecent(input.value); }); });
    }
    var tmr;
    input.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(render, 90); });
    input.addEventListener('keydown', function (e) {
      var items = res.querySelectorAll('.srch-item');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return; e.preventDefault();
        sel = e.key === 'ArrowDown' ? Math.min(items.length - 1, sel + 1) : Math.max(0, sel - 1);
        items.forEach(function (it, i) { it.classList.toggle('sel', i === sel); });
        items[sel].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        var it = items[sel >= 0 ? sel : 0]; if (it) { e.preventDefault(); addRecent(input.value); location.hash = it.getAttribute('href'); }
      }
    });
    $('#srch-hidek').addEventListener('change', function (e) { hideKnown = e.target.checked; try { if (hideKnown) localStorage.setItem(HIDEK_KEY, '1'); else localStorage.removeItem(HIDEK_KEY); } catch (x) {} render(); });
    render();
    setTimeout(function () { input.focus(); var v = input.value; input.value = ''; input.value = v; }, 30);
  }

  // ---------- Dashboard ----------
  var DATE_KEY = 'int3-prep-interview-date';
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function viewDashboard() {
    var known = 0, review = 0;
    ALL.forEach(function (x) { if (PROG[x.id] === 'known') known++; else if (PROG[x.id] === 'review') review++; });
    var total = ALL.length, fresh = total - known - review, pct = total ? Math.round(known / total * 100) : 0;
    function bucket(list) { var g = 0, r = 0; list.forEach(function (x) { if (PROG[x.id] === 'known') g++; else if (PROG[x.id] === 'review') r++; }); return { got: g, rev: r, total: list.length, pct: list.length ? Math.round(g / list.length * 100) : 0 }; }
    var groups = [], gl = {};
    TOPICS.forEach(function (t) { if (!gl[t.group]) { gl[t.group] = []; groups.push(t.group); } });
    ALL.forEach(function (x) { gl[x.topic.group].push(x); });
    var top = bucket(ALL.filter(function (x) { return x.top; }));
    var pj = bucket(ALL.filter(function (x) { return hasProj(x.id); }));
    var scen = bucket(ALL.filter(function (x) { return x.sc; })), conc = bucket(ALL.filter(function (x) { return !x.sc; }));
    var diffs = ['easy', 'medium', 'hard'].map(function (d) { return { d: d, b: bucket(ALL.filter(function (x) { return x.d === d; })) }; });
    var topicStats = TOPICS.map(function (t) { return { t: t, b: bucket(ALL.filter(function (x) { return x.topic.id === t.id; })) }; });
    // activity: last 14 days from mark timestamps + mock answers
    var ts = loadTs(), mlog; try { mlog = JSON.parse(localStorage.getItem(MOCK_KEY)) || {}; } catch (e) { mlog = {}; }
    var perDay = {}; for (var id in ts) { if (BY_ID[id]) { var k = dayKey(ts[id]); perDay[k] = (perDay[k] || 0) + 1; } }
    var days = [], today = new Date(); today.setHours(12, 0, 0, 0);
    for (var i = 13; i >= 0; i--) { var dt = new Date(today.getTime() - i * 864e5), dk = dayKey(dt), m = mlog[dk] || { got: 0, again: 0 };
      days.push({ k: dk, lbl: dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2), d: dt.getDate(), marks: perDay[dk] || 0, mock: m.got + m.again }); }
    var maxDay = Math.max.apply(null, days.map(function (d) { return d.marks + d.mock; }).concat([1]));
    var streak = 0; for (var j = days.length - 1; j >= 0; j--) { if (days[j].marks + days[j].mock) streak++; else if (j === days.length - 1) continue; else break; }
    var mockGot = 0, mockAll = 0; for (var mk in mlog) { mockGot += mlog[mk].got; mockAll += mlog[mk].got + mlog[mk].again; }
    var activeDays = Object.keys(perDay).length;
    // recommendations
    var next = topicStats.filter(function (s) { return s.b.got < s.b.total; }).sort(function (a, b) { return a.b.pct - b.b.pct || TOPICS.indexOf(a.t) - TOPICS.indexOf(b.t); })[0];
    var started = topicStats.filter(function (s) { return s.b.got + s.b.rev > 0 && s.b.got < s.b.total; }).sort(function (a, b) { return b.b.pct - a.b.pct; })[0];
    var weak = topicStats.filter(function (s) { return s.b.rev > 0; }).sort(function (a, b) { return b.b.rev - a.b.rev; }).slice(0, 8);
    var untouched = topicStats.filter(function (s) { return s.b.got + s.b.rev === 0; });
    var idate = ''; try { idate = localStorage.getItem(DATE_KEY) || ''; } catch (e) {}
    var daysLeft = idate ? Math.ceil((new Date(idate + 'T09:00:00') - new Date()) / 864e5) : null;
    var perDayNeed = daysLeft && daysLeft > 0 ? Math.ceil(fresh + review > 0 ? (fresh + review) / daysLeft : 0) : null;
    var R = 52, C = 2 * Math.PI * R, off = C * (1 - pct / 100);
    function stat(v, l, sub) { return '<div class="db-stat"><div class="v">' + v + '</div><div class="l">' + l + '</div>' + (sub ? '<div class="s">' + sub + '</div>' : '') + '</div>'; }
    function bar(label, b, href) {
      var inner = '<div class="db-row-head"><span>' + label + '</span><span class="db-n">' + b.got + '/' + b.total + (b.rev ? ' · <span class="rv">' + b.rev + ' to review</span>' : '') + '</span></div>' +
        '<div class="db-bar"><div class="db-fill" style="width:' + b.pct + '%"></div><div class="db-fill rv" style="width:' + (b.total ? b.rev / b.total * 100 : 0) + '%"></div></div>';
      return href ? '<a class="db-row" href="' + href + '">' + inner + '</a>' : '<div class="db-row">' + inner + '</div>';
    }
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">📊 · Your progress</div><h1>Dashboard</h1>' +
      '<p>Where you stand: how much you know by area and level, what you practised recently, your weak spots, and what to study next. Based on your ✓ / 🔖 marks and mock interview answers.</p></div>' +
      '<div class="db-top"><div class="db-panel db-ring-wrap">' +
      '<svg class="db-ring" viewBox="0 0 120 120" width="132" height="132" role="img" aria-label="' + pct + '% known">' +
      '<circle cx="60" cy="60" r="' + R + '" class="db-ring-bg"/><circle cx="60" cy="60" r="' + R + '" class="db-ring-fg" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" data-off="' + off.toFixed(1) + '" transform="rotate(-90 60 60)"/>' +
      '<text x="60" y="58" text-anchor="middle" class="db-ring-pct">' + pct + '%</text><text x="60" y="76" text-anchor="middle" class="db-ring-sub">known</text></svg>' +
      '<div class="db-ring-cap">' + known + ' / ' + total + ' questions</div>' +
      '<div class="db-legend"><span><i class="k"></i>Known ' + known + '</span><span><i class="r"></i>Review ' + review + '</span><span><i class="n"></i>Not marked ' + fresh + '</span></div></div>' +
      '<div class="db-panel"><h3>By area</h3>' + groups.map(function (g) { var t0 = TOPICS.filter(function (t) { return t.group === g; })[0]; return bar(esc(g), bucket(gl[g]), '#' + t0.id); }).join('') + '</div></div>' +
      '<div class="section-h">At a glance</div><div class="db-stats">' +
      stat(top.got + '/' + top.total, TOPL + ' known', top.pct + '%') + stat(known, 'Known') + stat(review, 'To review') + stat(scen.got + '/' + scen.total, 'Scenarios known', scen.pct + '%') + stat(pj.got + '/' + pj.total, '🏭 Project examples known', pj.pct + '%') +
      stat(diffs[2].b.got + '/' + diffs[2].b.total, 'Hard known', diffs[2].b.pct + '%') +
      stat(mockAll, 'Mock answers', mockAll ? Math.round(mockGot / mockAll * 100) + '% got it' : 'none yet') +
      stat(streak, 'Day streak', activeDays + ' active day' + (activeDays === 1 ? '' : 's')) + '</div>' +
      '<div class="db-grid2"><div class="db-panel"><h3>📅 Last 14 days</h3><div class="db-chart">' + days.map(function (d) {
        var h1 = d.marks / maxDay * 100, h2 = d.mock / maxDay * 100;
        return '<div class="db-col" title="' + d.k + ': ' + d.marks + ' marked, ' + d.mock + ' mock answers"><div class="db-stack"><div class="db-seg m" style="height:' + h2 + '%"></div><div class="db-seg k" style="height:' + h1 + '%"></div></div><div class="db-day">' + d.lbl + '<br>' + d.d + '</div></div>';
      }).join('') + '</div><div class="db-legend"><span><i class="k"></i>Questions marked</span><span><i class="m"></i>Mock answers</span></div></div>' +
      '<div class="db-panel"><h3>🎚️ By level and type</h3>' + diffs.map(function (x) { return bar(x.d[0].toUpperCase() + x.d.slice(1), x.b); }).join('') +
      bar('Scenario questions', scen) + bar('Concept questions', conc) + '</div></div>' +
      '<div class="db-grid2"><div class="db-panel"><h3>▶ Recommended next</h3>' +
      (top.got < top.total ? '<a class="db-next" href="#top60"><span class="ic">★</span><span class="b"><span class="t">' + TOPL + ' must-know</span><span class="d">' + top.got + ' of ' + top.total + ' known. Cover these before anything else.</span></span><span class="ar">→</span></a>' : '') +
      (started ? '<a class="db-next" href="#' + started.t.id + '"><span class="ic">' + started.t.icon + '</span><span class="b"><span class="t">Finish: ' + esc(started.t.label) + '</span><span class="d">' + started.b.got + ' of ' + started.b.total + ' known. You have already started this one.</span></span><span class="ar">→</span></a>' : '') +
      (next && (!started || next.t.id !== started.t.id) ? '<a class="db-next" href="#' + next.t.id + '"><span class="ic">' + next.t.icon + '</span><span class="b"><span class="t">' + esc(next.t.label) + '</span><span class="d">Your lowest topic: ' + next.b.got + ' of ' + next.b.total + ' known.</span></span><span class="ar">→</span></a>' : '') +
      (review ? '<a class="db-next" href="#review"><span class="ic">🔖</span><span class="b"><span class="t">Go through your review list</span><span class="d">' + review + ' question' + (review === 1 ? '' : 's') + ' marked “Review later”.</span></span><span class="ar">→</span></a>' : '') +
      '<a class="db-next" href="#mock"><span class="ic">🎯</span><span class="b"><span class="t">Mock interview: scenarios</span><span class="d">Pick “Scenarios only” for the experienced-level drills.</span></span><span class="ar">→</span></a>' +
      (!next ? '<div class="db-done">🏆 Every question marked known. Keep it fresh with mock rounds.</div>' : '') + '</div>' +
      '<div class="db-panel"><h3>⚠ Weak spots</h3>' + (weak.length ? '<div class="db-weak">' + weak.map(function (s) {
        return '<a href="#' + s.t.id + '"><span>' + s.t.icon + ' ' + esc(s.t.label) + '</span><span class="tag">' + s.b.rev + ' to review</span></a>'; }).join('') + '</div>' :
        '<div class="db-done">Nothing marked for review yet. Use “🔖 Review later” on questions you are unsure about.</div>') +
      (untouched.length ? '<div class="db-sub">Not started: ' + untouched.length + ' topic' + (untouched.length === 1 ? '' : 's') + '</div><div class="db-chips">' + untouched.slice(0, 6).map(function (s) { return '<a class="chip" href="#' + s.t.id + '">' + s.t.icon + ' ' + esc(s.t.label) + '</a>'; }).join('') + (untouched.length > 6 ? '<span class="db-more">+' + (untouched.length - 6) + ' more (see All topics)</span>' : '') + '</div>' : '') + '</div></div>' +
      '<div class="db-grid2"><div class="db-panel"><h3>🗓️ Interview countdown</h3><div class="db-date"><label>Interview date <input type="date" id="db-date" value="' + esc(idate) + '" /></label></div>' +
      (daysLeft == null ? '<div class="db-sub">Set your interview date to see a daily target.</div>' : daysLeft < 0 ? '<div class="db-sub">The date has passed. Set your next interview date.</div>' :
        '<div class="db-count"><b>' + daysLeft + '</b> day' + (daysLeft === 1 ? '' : 's') + ' left</div><div class="db-sub">' + (fresh + review) + ' questions not yet known: about <b>' + (perDayNeed || 0) + ' a day</b> to cover them all.</div>') + '</div>' +
      '<div class="db-panel"><h3>🧭 All topics</h3><div class="db-topics">' + topicStats.map(function (s) {
        return '<a href="#' + s.t.id + '" title="' + esc(s.t.label) + ': ' + s.b.got + '/' + s.b.total + '"><span class="ic">' + s.t.icon + '</span><span class="nm">' + esc(s.t.label) + '</span><span class="mini"><span style="width:' + s.b.pct + '%"></span></span><span class="pc">' + s.b.pct + '%</span></a>'; }).join('') + '</div></div></div>' +
      '<div class="db-actions"><a class="btn" href="#review">🔖 Review list</a><a class="btn" href="#study">📚 Study Hub</a><a class="btn primary" href="#mock">🎯 Mock interview</a></div>';
    requestAnimationFrame(function () { setTimeout(function () {
      var fg = view.querySelector('.db-ring-fg'); if (fg) fg.style.strokeDashoffset = fg.getAttribute('data-off');
      view.querySelectorAll('.db-fill, .db-seg, .db-topics .mini span').forEach(function (e) { e.classList.add('grow'); });
    }, 40); });
    $('#db-date').addEventListener('change', function (e) { try { e.target.value ? localStorage.setItem(DATE_KEY, e.target.value) : localStorage.removeItem(DATE_KEY); } catch (er) {} viewDashboard(); });
  }

  function qLinks(ids) {
    return (ids || []).map(function (id) { return HIDDEN[id] || id; }).filter(function (id) { return BY_ID[id]; }).map(function (id) { var x = BY_ID[id];
      return '<a class="g-q" href="#' + x.topic.id + '?open=' + id + '">' + x.num + ' ' + esc(x.q.length > 70 ? x.q.slice(0, 68) + '…' : x.q) + '</a>'; }).join('');
  }
  function viewGotchas() {
    var C = GOT.conflicts, D = GOT.dontSay;
    view.innerHTML = '<div class="hero"><div class="hero-tag">⚠️ · Avoid traps</div><h1>Docs disagree &amp; don\'t say</h1>' +
      '<p>Two kinds of trap. First, places where the o9 docs contradict each other or the real project setup, with a safe way to answer. Second, common wrong answers, each with the right version and its source.</p></div>' +
      (C.length + D.length ? '' : '<div class="empty">Content coming soon.</div>') +
      (C.length ? '<div class="section-h">⚖️ Where the sources disagree (' + C.length + ')</div>' + C.map(function (c, i) {
        return '<div class="g-card" data-g="c' + i + '"><h3>' + c.title + '</h3><div class="g-sides">' +
          ['a', 'b'].map(function (k) { var s = c[k] || {}; return '<div class="g-side"><div class="g-claim">' + (s.claim || '') + '</div><div class="g-src">📄 ' + (s.src || '') + '</div></div>'; }).join('<div class="g-vs">vs</div>') +
          '</div>' + (c.say ? '<div class="g-say"><b class="lbl">🗣️ What to say</b>' + c.say + '</div>' : '') +
          (c.ids && c.ids.length ? '<div class="g-qs">' + qLinks(c.ids) + '</div>' : '') + '</div>';
      }).join('') : '') +
      (D.length ? '<div class="section-h">🚫 Don\'t say this (' + D.length + ')</div>' + D.map(function (d, i) {
        return '<div class="g-card" data-g="d' + i + '"><div class="g-wrong">✗ ' + d.wrong + '</div><div class="g-right">✓ ' + d.right + '</div>' +
          (d.why ? '<div class="g-why">' + d.why + '</div>' : '') + '<div class="g-src">📄 ' + (d.src || '') + '</div>' +
          (d.ids && d.ids.length ? '<div class="g-qs">' + qLinks(d.ids) + '</div>' : '') + '</div>';
      }).join('') : '');
  }
  function viewCheat() {
    view.innerHTML = '<div class="hero"><div class="hero-tag">Last-minute revision</div><h1>Cheat Sheet</h1>' +
      '<p>The facts worth having at your fingertips. Read this the night before.</p></div>' +
      '<div class="cheat-grid">' + CHEAT.map(function (c) {
        return '<div class="cheat"><h3>' + c.icon + ' ' + esc(c.title) + '</h3><ul>' + c.items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div>';
  }


  function pxTable(t) {
    if (!t || !t.cols) return '';
    return '<div class="table-wrap"><table><tr>' + t.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>' +
      t.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
  }
  function wfSlug(x) { return 'wf-' + String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
  function wfTrig(p) {
    var t = p.t || {};
    if (t.k === 'cron') return '⏰ Timer <code>' + esc(t.v) + '</code> UTC';
    if (t.k === 'ev') return (t.up.length > 1 ? '<b>ALL</b> of: ' : 'Success of ') + t.up.map(function (u) { return '<code>' + esc(u) + '</code>'; }).join(', ');
    return 'Manual' + (p.api && p.api.length ? ', called by ExecuteAPI from ' + p.api.map(function (u) { return '<code>' + esc(u) + '</code>'; }).join(', ') : '');
  }
  function wfPipes(n) {
    var seen = {}, names = [];
    [n.name].concat(n.items || []).forEach(function (x) { (String(x).match(/[A-Za-z0-9_]+/g) || []).forEach(function (tok) { if (FPIPES[tok] && !seen[tok]) { seen[tok] = 1; names.push(tok); } }); });
    if (!names.length) return '';
    return '<div class="wf-pl"><b class="lbl">Pipelines in this box (' + names.length + ')</b><div class="table-wrap"><table><tr><th>Pipeline</th><th>Starts when</th><th>Steps</th></tr>' +
      names.map(function (nm) {
        var p = FPIPES[nm], cnt = {};
        p.st.forEach(function (x) { cnt[x[1]] = (cnt[x[1]] || 0) + 1; });
        var types = Object.keys(cnt).map(function (k) { return '<span class="wf-ty wf-ty-' + k.toLowerCase() + '">' + esc(k) + (cnt[k] > 1 ? ' ×' + cnt[k] : '') + '</span>'; }).join('');
        return '<tr><td><code>' + esc(nm) + '</code><div class="wf-meta">' + esc(p.g || '') + ' · ' + esc(p.ds) + (p.it ? ' · 🔁 iterates <code>' + esc(p.it) + '</code>' : '') + (p.sk ? ' · <span class="wf-skip">SKIPPED</span>' : '') + '</div></td>' +
          '<td>' + wfTrig(p) + '</td><td>' + types + (p.st.length ? '<details class="wf-steps"><summary>' + p.st.length + ' step' + (p.st.length > 1 ? 's' : '') + '</summary><ol>' + p.st.map(function (x) { return '<li><code>' + esc(x[0]) + '</code> <span class="muted">' + esc(x[1]) + '</span></li>'; }).join('') + '</ol></details>' : '') + '</td></tr>';
      }).join('') + '</table></div></div>';
  }
  function wfNode(n) {
    if (n.k === 'split') {
      return '<div class="wf-split" style="--lanes:' + n.lanes.length + '">' + n.lanes.map(function (l) {
        return '<div class="wf-lane"><div class="wf-lane-h">' + l.title + '</div>' + l.rows.map(function (r, i) { return (i ? '<div class="wf-arr"></div>' : '') + wfNode(r); }).join('') + '</div>';
      }).join('') + '</div>';
    }
    var items = n.items && n.items.length ? '<div class="wf-items">' + n.items.map(function (x) { return '<span class="wf-chip">' + esc(x) + '</span>'; }).join('') + '</div>' : '';
    var steps = n.steps ? '<div class="wf-pat">' + n.steps.map(function (st, i) { return (i ? '<span class="wf-pa">→</span>' : '') + '<span class="wf-ps wf-' + st[0] + '">' + st[1] + '</span>'; }).join('') + '</div>' : '';
    return '<details class="wf-node wf-k-' + n.k + ' wf-' + n.layer + '" id="' + wfSlug(n.name) + '"><summary>' +
      (n.k === 'gate' ? '<span class="wf-all">' + esc(n.badge || 'ALL') + '</span>' : '') +
      '<span class="wf-name">' + esc(n.name) + '</span>' + (n.lvl ? '<span class="wf-lvl">' + esc(n.lvl) + '</span>' : '') +
      (n.sub ? '<span class="wf-sub">' + n.sub + '</span>' : '') + '</summary>' +
      steps + (n.steps && items ? '<div class="wf-fam-h">Shown for Set1 / per family</div>' : '') + (n.steps ? '' : items) +
      (n.trig ? '<div class="wf-trig"><b class="lbl">How it starts</b>' + n.trig + '</div>' : '') + wfPipes(n) + '</details>';
  }
  function wfDiagram(F) {
    return '<p class="px-intro">' + F.intro + '</p>' +
      '<div class="wf-legend">' + F.legend.map(function (l) { return '<span class="wf-lg wf-' + l[0] + '"><i></i>' + l[1] + '</span>'; }).join('') +
      '<button type="button" class="btn small wf-toggle">Expand all</button></div>' +
      '<div class="wf">' + F.rows.map(function (r, i) { return (i ? '<div class="wf-arr"></div>' : '') + wfNode(r); }).join('') + '</div>' +
      '<div class="px-sub">' + esc(F.example.title) + '</div><div class="wf-ex">' + F.example.steps.map(function (s, i) {
        return (i ? '<span class="wf-pa">→</span>' : '') + '<span class="wf-ps wf-' + s[0] + '">' + esc(s[1]) + '</span>'; }).join('') + '</div>' +
      '<div class="cheat"><h3>Reading this flow</h3><ul class="wf-notes">' + F.notes.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      (F.ids && F.ids.length ? '<div class="g-qs">' + qLinks(F.ids) + '</div>' : '') + '</div>';
  }
  function viewFlows(bkey) {
    var cur = FLOWS.filter(function (f) { return f.key === bkey; })[0] || FLOWS[0];
    if (!cur) { view.innerHTML = '<div class="empty">Batch flows not available.</div>'; return; }
    var cmp = [
      ['Runs', 'Saturday 03:30 UTC (<code>30 3 * * 6</code>)', 'Every 4 hours at :10 UTC (<code>10 */4 * * *</code>)', '06:00 and 20:00 UTC (<code>0 6,20 * * *</code>)'],
      ['Direction', 'Snowflake → tenant', 'Snowflake → tenant', 'Tenant data → OUT tables → Snowflake'],
      ['Scope', 'All 24 Snowflake views: dimensions, facts, KPIs', 'Dealer Inventory and Dealer Open PO only', 'B2B uploads: Dealer Inventory, Dealer BOM, CRC Build Plan'],
      ['Which data', 'All dealers', 'Only dealers in the signal table since the last run (net change)', 'Latest finished, not-yet-sent request per dealer'],
      ['Layers', 'IN → ODM → LSU, plus LSD last-run copies', 'Merged IN/ODM steps → LSU, with LSD net-change tables', 'LSD_OUT_* copy → OUT_* table → Snowflake extract'],
      ['Order enforced by', 'Event schedules + <code>CAT_FlowControl_*</code> checkpoints (ALL gates)', 'Event schedules + Conditional steps that call the next pipeline via ExecuteAPI', 'Event schedules; one Conditional per feed (write to Snowflake or not)'],
      ['Tenant procedures', 'Post-load procedure sets after the load', '5 parallel procedure sets, looped over dealer groups', 'None'],
      ['Size', '426 pipelines in the chain (L00–L36)', '94 pipelines in the chain (L00–L20)', '5 pipelines (L00–L02)'],
      ['Can end early', 'Polling abort; a failed gate stops the chain', 'Polling abort, no dealers, or no dealer list for the procedures', 'No; a feed with nothing new writes nothing']
    ];
    var h = '<div class="hero"><div class="hero-tag">My Project · Batch orchestration</div><h1>Batch flows</h1><p>How the Weekly, Frequent and Outbound batches actually run, box by box: what starts each pipeline, which ones wait for ALL of a group, and what every box contains. Traced from the Event schedules, Conditional steps and ExecuteAPI calls in the workspace backup.</p></div>' +
      '<div class="section-h">At a glance</div><div class="table-wrap"><table class="wf-cmp"><tr><th></th><th>📅 Weekly</th><th>⏱️ Frequent</th><th>📤 Outbound</th></tr>' + cmp.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>'; }).join('') + '</table></div>' +
      '<div class="cheat-grid"><div class="cheat"><h3>How to read the boxes</h3><ul class="wf-notes"><li><b>Arrow</b> = the lower pipeline has an Event schedule on the upper one ("start on success"). Nothing on a canvas links pipelines.</li><li><b>Red box, ALL</b> = waits for every upstream pipeline (SSIS: AND constraints). <b>IF</b> = a Conditional step that picks the branch, often calling the next pipeline via ExecuteAPI.</li><li><b>Dashed pill</b> = a checkpoint: a one-line Python pipeline that exists only so others can wait on one name.</li><li><b>Side-by-side panels</b> run in parallel.</li></ul></div>' +
      '<div class="cheat"><h3>Inside each box</h3><ul class="wf-notes"><li><b>How it starts</b>: the trigger in plain words.</li><li><b>Pipelines in this box</b>: folder, data store (o9DataLake = Spark, GraphCube = tenant), exact trigger, iterator, and every step with its type.</li><li>Pipelines with a Manual schedule show <b>which ExecuteAPI step calls them</b>, the link you won\'t see in Scheduling Info.</li></ul></div></div>' +
      '<nav class="wf-tabs">' + FLOWS.map(function (f) { return '<a href="#flows?b=' + f.key + '" class="wf-tab' + (f === cur ? ' on' : '') + '">' + f.icon + ' ' + f.label + '</a>'; }).join('') + '</nav>' +
      '<div class="section-h" id="wf-top">' + cur.icon + ' ' + esc(cur.label) + '</div>' + wfDiagram(cur.F);
    view.innerHTML = h;
    view.querySelectorAll('.wf-toggle').forEach(function (b) { b.addEventListener('click', function () {
      var nodes = view.querySelectorAll('.wf details.wf-node'), open = b.textContent === 'Expand all';
      nodes.forEach(function (d) { d.open = open; }); b.textContent = open ? 'Collapse all' : 'Expand all';
    }); });
  }
  function viewProject() {
    if (!PROJ) { view.innerHTML = '<div class="empty">Project story not available.</div>'; return; }
    var P = PROJ, X = PX || {}, J = X.journey, D = X.decisions, A = X.anatomy, L = X.ladder;
    var secs = [['px-pitch', 'Pitch'], ['px-arch', 'Architecture'], J ? ['px-journey', 'Follow one record'] : null, ['px-batches', 'Batches'], FLOWS.length ? ['px-wflow', 'Batch flows'] : null,
      D ? ['px-decisions', 'Design decisions'] : null, ['px-rules', 'Business rules'], A ? ['px-anatomy', 'Read a transformer'] : null,
      ['px-recovery', 'If a batch fails'], OPS ? ['px-ops', 'Production view'] : null, L ? ['px-ladder', 'Follow-up ladder'] : null].filter(Boolean);
    var h = '<div class="hero"><div class="hero-tag">My Project · How to explain it</div><h1>Project Story</h1><p>' + esc(P.intro) + '</p></div>' +
      '<div class="stats">' + P.scale.map(function (s) { return '<div class="stat"><span class="v">' + s[0] + '</span><span class="l">' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
      '<nav class="px-toc">' + secs.map(function (x) { return '<button type="button" data-jump="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</nav>';
    // pitch
    h += '<div class="section-h" id="px-pitch">Your pitch (personalise the [brackets])</div>';
    if (L) {
      h += '<div class="px-pitch"><div class="px-short"><b class="lbl">30 seconds</b><p>' + L.short + '</p></div>' +
        '<details class="px-long"><summary>2-minute version</summary>' + L.long.map(function (x) { return '<p>' + x + '</p>'; }).join('') + '</details></div>';
    } else {
      h += '<div class="howto"><ol>' + P.pitch.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>';
    }
    // architecture
    var OL = OPS ? OPS.layers : {};
    h += '<div class="section-h" id="px-arch">Architecture</div>' + (OPS ? '<p class="px-intro">Click a layer to see what usually goes wrong there and the related questions.</p>' : '') + '<div class="flow">' + P.layers.map(function (l, i) {
      var has = !!OL[l.name];
      return (i ? '<div class="flow-arrow">→</div>' : '') + '<div class="flow-box' + (has ? ' px-click' : '') + '"' + (has ? ' role="button" tabindex="0" data-layer="' + esc(l.name) + '"' : '') + '><div class="fb-name">' + esc(l.name) + (has ? ' <span class="px-more">▾</span>' : '') + '</div><div class="fb-sub">' + esc(l.sub) + '</div><div class="fb-note">' + esc(l.note) + '</div></div>';
    }).join('') + '</div><div id="px-layer-panel" class="px-layer-panel" hidden></div>';
    // journey
    if (J) {
      h += '<div class="section-h" id="px-journey">Follow one record end to end</div><p class="px-intro">' + J.intro + '</p><div class="px-steps">' +
        J.steps.map(function (st, i) {
          return '<div class="px-step"><div class="px-num">' + (i + 1) + '</div><div class="px-body"><div class="px-st-h"><span class="px-layer">' + esc(st.layer) + '</span> ' + esc(st.title) + '</div>' +
            '<div class="px-what">' + st.what + '</div>' + pxTable(st.table) + (st.note ? '<div class="px-note">🔎 ' + st.note + '</div>' : '') + '</div></div>';
        }).join('') + '</div>' +
        '<div class="cheat-grid px-edge"><div class="cheat"><h3>❌ A bad row</h3><div>' + J.badRow + '</div></div><div class="cheat"><h3>🗑️ A record that disappears</h3><div>' + J.deletedDealer + '</div></div></div>';
    }
    // batches
    h += '<div class="section-h" id="px-batches">Batches</div><div class="cheat-grid">' + P.batches.map(function (b) {
      var ob = OPS && OPS.batches[b.name];
      return '<div class="cheat batch-' + b.color + '"><h3>' + esc(b.name) + ' <span class="when">' + esc(b.when) + '</span></h3><ol>' + b.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        (ob ? (ob.watch ? '<div class="px-note">👀 ' + ob.watch + '</div>' : '') + (ob.ids && ob.ids.length ? '<div class="g-qs">' + qLinks(ob.ids) + '</div>' : '') : '') + '</div>';
    }).join('') + '</div>';
    if (FLOWS.length) {
      h += '<div class="section-h" id="px-wflow">Batch flows</div><p class="px-intro">The full box-by-box flow of each batch, with what starts every pipeline, is on its own page.</p><div class="cheat-grid">' +
        FLOWS.map(function (f) { return '<a class="cheat wf-card" href="#flows?b=' + f.key + '"><h3>' + f.icon + ' ' + esc(f.label) + ' flow →</h3><div class="muted">' + ({ weekly: 'Saturday 03:30 UTC · Snowflake pull → 24 IN → dimension ODM → dimension LSU → fact ODM → fact LSU → KPIs → procedures', frequent: 'Every 4 hours · polling → signal check → inventory + open PO pull → net-change LSU → 5 parallel procedure sets', outbound: '06:00 and 20:00 UTC · finished B2B uploads → OUT tables → optional Snowflake extract → mark processed' })[f.key] + '</div></a>'; }).join('') + '</div>';
    }
    // decisions
    if (D) {
      h += '<div class="section-h" id="px-decisions">Design decisions &amp; trade-offs</div><p class="px-intro">The question behind most experienced-level follow-ups: why was it built this way, and what did it cost?</p><div class="px-dec">' +
        D.map(function (d) {
          return '<details class="px-card"><summary><span class="px-dt">' + esc(d.title) + '</span></summary><div class="px-grid">' +
            '<div><b class="lbl">Problem</b>' + d.problem + '</div><div><b class="lbl">What we chose</b>' + d.choice + '</div>' +
            '<div><b class="lbl">Alternative</b>' + d.alternative + '</div><div><b class="lbl">Trade-off</b>' + d.tradeoff + '</div></div>' +
            (d.ids && d.ids.length ? '<div class="g-qs">' + qLinks(d.ids) + '</div>' : '') + '</details>';
        }).join('') + '</div>';
    }
    // rules
    h += '<div class="section-h" id="px-rules">Key interfaces &amp; business rules</div><div class="table-wrap"><table><tr><th>Interface</th><th>Keys &amp; validation</th><th>ODM logic</th><th>LSU / GraphCube</th></tr>' +
      P.rules.map(function (r) { return '<tr>' + r.map(function (c, i) { return i ? '<td>' + esc(c) + '</td>' : '<td><b>' + esc(c) + '</b></td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    // anatomy
    if (A) {
      h += '<div class="section-h" id="px-anatomy">How to read an EKG transformer</div><p class="px-intro">' + A.intro + '</p>' +
        '<div class="px-blocks">' + A.blocks.map(function (b) {
          return '<div class="px-block"><div class="px-bn">' + b.n + '</div><div><b>' + esc(b.name) + '</b><div>' + b.does + '</div><div class="px-ssis">SSIS: ' + esc(b.ssis) + '</div></div></div>';
        }).join('') + '</div>' +
        '<details class="px-long"><summary>Generic skeleton (code)</summary><pre><code>' + esc(A.code) + '</code></pre></details>' +
        '<div class="cheat-grid"><div class="cheat"><h3>5 questions for any transformer</h3><ol>' + A.checklist.map(function (c) { return '<li><b>' + c[0] + '</b><br><span class="muted">' + c[1] + '</span></li>'; }).join('') + '</ol></div>' +
        '<div class="cheat"><h3>SSIS → Int3 / EKG</h3>' + pxTable({ cols: ['SSIS', 'Int3 / EKG'], rows: A.ssis }) + '</div></div>' +
        '<div class="px-sub">Reading the fields list</div>' + pxTable(A.fields);
    }
    // recovery
    h += '<div class="section-h" id="px-recovery">If a batch fails</div><div class="howto"><ol>' + P.recovery.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>';
    if (OPS) {
      h += '<div class="section-h" id="px-ops">Production view: control &amp; audit tables</div><p class="px-intro">' + OPS.intro + '</p><div class="px-dec">' +
        OPS.tables.map(function (t) {
          return '<details class="px-card"><summary><span class="px-dt">' + esc(t.name) + '</span></summary><div class="px-grid">' +
            '<div><b class="lbl">What it stores</b>' + t.what + '</div><div><b class="lbl">Answers</b>' + t.answers + '</div></div>' +
            '<div class="px-sqlh"><b class="lbl">Check it (Data Explorer)</b><button type="button" class="btn small px-copy">Copy</button></div><pre><code>' + esc(t.sql) + '</code></pre>' +
            (t.caveat ? '<div class="px-note">⚠️ ' + t.caveat + '</div>' : '') + '</details>';
        }).join('') + '</div>';
    }
    // ladder
    if (L) {
      h += '<div class="section-h" id="px-ladder">Follow-up ladder</div><p class="px-intro">Interviewers dig into whatever you mention. For each area, the next two or three questions and a short answer.</p><div class="px-dec">' +
        L.layers.map(function (l) {
          return '<details class="px-card"><summary><span class="px-dt">' + esc(l.topic) + '</span> <span class="muted">' + l.followups.length + ' follow-ups</span></summary>' +
            l.followups.map(function (f) { return '<div class="px-fu"><div class="px-fq">Q: ' + esc(f.q) + '</div><div>' + f.a + '</div>' + (f.ids && f.ids.length ? '<div class="g-qs">' + qLinks(f.ids) + '</div>' : '') + '</div>'; }).join('') + '</details>';
        }).join('') + '</div>';
    }
    h += '<div class="section-h">Practise</div><div class="topic-grid">' + TOPICS.filter(function (t) { return t.group === 'My Project' || / · My Project$/.test(t.group); }).map(topicCard).join('') + '</div>';
    view.innerHTML = h;
    var panel = view.querySelector('#px-layer-panel');
    function showLayer(name, box) {
      var d = OL[name]; if (!d || !panel) return;
      var same = !panel.hidden && panel.getAttribute('data-for') === name;
      view.querySelectorAll('.px-click').forEach(function (b) { b.classList.remove('px-active'); });
      if (same) { panel.hidden = true; panel.removeAttribute('data-for'); return; }
      box.classList.add('px-active'); panel.setAttribute('data-for', name);
      panel.innerHTML = '<div class="px-lp-h">' + esc(name) + ': common failures</div>' + (d.failures || []).map(function (f) {
        return '<div class="px-fail"><div class="px-fq">❗ ' + esc(f.symptom) + '</div><div><b class="lbl">Cause</b> ' + f.cause + '</div><div><b class="lbl">Look</b> ' + f.look + '</div></div>';
      }).join('') + (d.ids && d.ids.length ? '<div class="g-qs">' + qLinks(d.ids) + '</div>' : '');
      panel.hidden = false; panel.classList.remove('fade-in'); void panel.offsetWidth; panel.classList.add('fade-in');
    }
    view.querySelectorAll('.px-click').forEach(function (b) {
      b.addEventListener('click', function () { showLayer(b.getAttribute('data-layer'), b); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showLayer(b.getAttribute('data-layer'), b); } });
    });
    view.querySelectorAll('.wf-toggle').forEach(function (b) { b.addEventListener('click', function () {
      var nodes = view.querySelectorAll('.wf details.wf-node'), open = b.textContent === 'Expand all';
      nodes.forEach(function (d) { d.open = open; }); b.textContent = open ? 'Collapse all' : 'Expand all';
    }); });
    view.querySelectorAll('.px-copy').forEach(function (b) { b.addEventListener('click', function () {
      var code = b.closest('details').querySelector('pre code').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1200); });
    }); });
    view.querySelectorAll('[data-jump]').forEach(function (b) { b.addEventListener('click', function () {
      var el = document.getElementById(b.getAttribute('data-jump')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
  }

  function viewEkg() {
    var E = EKG, D = E.diagram;
    var secs = [['ek-diagram', 'Two tenants'], ['ek-map', 'Setting → code'], ['ek-tasks', 'Tasks 1 to 22'], ['ek-change', 'One change, end to end'],
      ['ek-gen', 'Generated vs custom'], ['ek-ssis', 'SSIS lens'], ['ek-traps', 'Traps']];
    var h = '<div class="hero"><div class="hero-tag">EKG · Configurator + Deployment</div><h1>How EKG works</h1><p>' + E.intro + '</p></div>' +
      '<nav class="px-toc">' + secs.map(function (x) { return '<button type="button" data-jump="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</nav>';
    function col(side) {
      var S = D[side];
      return '<div class="ek-col ek-' + side + '"><div class="ek-col-h">' + esc(S.title) + '</div><div class="ek-col-sub">' + esc(S.sub) + '</div>' +
        S.nodes.map(function (n, i) { return (i ? '<div class="ek-down">↓</div>' : '') + '<div class="flow-box px-click ek-node" role="button" tabindex="0" data-node="' + n.id + '"><div class="fb-name">' + esc(n.name) + ' <span class="px-more">▾</span></div><div class="fb-sub">' + esc(n.sub) + '</div></div>'; }).join('') + '</div>';
    }
    var M = D.mid;
    h += '<div class="section-h" id="ek-diagram">1 · Two tenants, one flow</div><p class="px-intro">Click any box to see what happens there and the related questions.</p>' +
      '<div class="ek-diagram">' + col('left') +
      '<div class="ek-mid"><div class="ek-col-h">' + esc(M.title) + '</div><div class="ek-arrow">⟶</div>' +
      '<div class="ek-cross"><b class="lbl">✅ Crosses over</b><ul>' + M.crosses.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' +
      '<div class="ek-never"><b class="lbl">⛔ Never crosses</b><ul>' + M.never.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>' +
      '<div class="g-qs">' + qLinks(M.ids) + '</div></div>' + col('right') + '</div>' +
      '<div id="ek-panel" class="px-layer-panel" hidden></div>';
    h += '<div class="section-h" id="ek-map">2 · Configurator setting → generated code</div><p class="px-intro">' + E.mapIntro + '</p>' +
      '<div class="table-wrap"><table class="ek-map"><tr><th>Configurator setting</th><th>What it generates</th><th>In my project</th></tr>' +
      E.map.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + (r[3] && r[3].length ? '<div class="g-qs">' + qLinks(r[3]) + '</div>' : '') + '</td></tr>'; }).join('') + '</table></div>' +
      '<div class="px-note">🗣️ Interview line: "I can open any generated transformer and tell you which Configurator setting produced each line, and where a user exit can change it."</div>';
    h += '<div class="section-h" id="ek-tasks">3 · Tasks 1 to 22 as a click path</div><p class="px-intro">' + E.timelineIntro + '</p>' +
      '<div class="ek-legend"><span class="ek-tag ek-C">Configurator</span><span class="ek-tag ek-D">Deployment</span><span class="ek-tag ek-B">Use case</span></div><div class="px-steps">' +
      E.timeline.map(function (t) {
        return '<div class="px-step"><div class="px-num ek-n-' + t.tenant + '">' + t.n + '</div><div class="px-body"><div class="px-st-h">' + esc(t.title) + (t.phase ? ' <span class="ek-phase">' + esc(t.phase) + '</span>' : '') + '</div>' +
          (t.why ? '<div class="ek-why"><b class="lbl">In the big picture</b>' + esc(t.why) + '</div>' : '') +
          '<div class="px-grid ek-3"><div><b class="lbl">Where you click</b>' + esc(t.click) + '</div><div><b class="lbl">What gets created</b>' + esc(t.creates) + '</div><div><b class="lbl">Check</b>' + esc(t.check) + '</div></div></div></div>';
      }).join('') + '</div>';
    h += '<div class="section-h" id="ek-change">4 · One change through both tenants</div><p class="px-intro">' + E.changeIntro + '</p><div class="px-steps">' +
      E.change.map(function (st, i) {
        return '<div class="px-step"><div class="px-num">' + (i + 1) + '</div><div class="px-body"><div class="px-st-h"><span class="px-layer">' + esc(st.where) + '</span> ' + esc(st.title) + '</div>' +
          '<div class="px-what">' + st.what + '</div>' + (st.code ? '<pre><code>' + esc(st.code) + '</code></pre>' : '') +
          '<div class="px-note">⚠️ What goes wrong: ' + st.wrong + '</div></div></div>';
      }).join('') + '</div><div class="g-qs">' + qLinks(['t37-13', 't09-14', 't10-12', 't37-14']) + '</div>';
    h += '<div class="section-h" id="ek-gen">5 · Generated vs custom in catprismbatch</div><p class="px-intro">' + E.genIntro + '</p>' +
      '<div class="table-wrap"><table><tr><th>Kind</th><th>Groups (pipelines)</th><th>What it means</th></tr>' +
      E.gen.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table></div>' +
      '<div class="g-qs">' + qLinks(['t37-20', 't37-15', 't37-05']) + '</div>';
    h += '<div class="section-h" id="ek-ssis">6 · EKG through an SSIS lens</div><p class="px-intro">Useful for your own understanding; in the interview, use it once as a bridge and then switch to o9 terms.</p>' +
      '<div class="table-wrap"><table><tr><th>EKG</th><th>Closest SSIS / SQL idea</th><th>Where the analogy breaks</th></tr>' +
      E.ssis.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table></div>';
    h += '<div class="section-h" id="ek-traps">7 · Interview traps</div>' +
      E.traps.map(function (t) { return '<div class="g-card"><div class="g-wrong">✗ ' + t.wrong + '</div><div class="g-right">✓ ' + t.right + '</div>' + (t.ids && t.ids.length ? '<div class="g-qs">' + qLinks(t.ids) + '</div>' : '') + '</div>'; }).join('');
    h += '<div class="section-h">Practise</div><div class="topic-grid">' + TOPICS.filter(function (t) { return EKG_TOPICS.indexOf(t.id) >= 0; }).map(topicCard).join('') + '</div>';
    view.innerHTML = h;
    var NODES = {}; ['left', 'right'].forEach(function (sd) { D[sd].nodes.forEach(function (n) { NODES[n.id] = n; }); });
    var panel = view.querySelector('#ek-panel');
    function show(id, box) {
      var n = NODES[id]; if (!n) return;
      var same = !panel.hidden && panel.getAttribute('data-for') === id;
      view.querySelectorAll('.ek-node').forEach(function (b) { b.classList.remove('px-active'); });
      if (same) { panel.hidden = true; panel.removeAttribute('data-for'); return; }
      box.classList.add('px-active'); panel.setAttribute('data-for', id);
      panel.innerHTML = '<div class="px-lp-h">' + esc(n.name) + ' · ' + esc(n.sub) + '</div><div>' + n.detail + '</div>' + (n.ids && n.ids.length ? '<div class="g-qs">' + qLinks(n.ids) + '</div>' : '');
      panel.hidden = false; panel.classList.remove('fade-in'); void panel.offsetWidth; panel.classList.add('fade-in');
      if (window.innerWidth < 900) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    view.querySelectorAll('.ek-node').forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-node'), b); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(b.getAttribute('data-node'), b); } });
    });
    view.querySelectorAll('[data-jump]').forEach(function (b) { b.addEventListener('click', function () {
      var el = document.getElementById(b.getAttribute('data-jump')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
  }

  function viewMental(MG, jump) {
    var h = '<div class="hero"><div class="hero-tag">' + MG.tag + '</div><h1>' + esc(MG.title) + '</h1><p>' + MG.intro + '</p></div>' +
      '<nav class="px-toc">' + MG.chapters.map(function (c, i) { return '<button type="button" data-jump="' + c.id + '">' + i + ' · ' + esc(c.title.split(':')[0]) + '</button>'; }).join('') + '<button type="button" data-jump="mm-laws">The ' + MG.laws.length + ' laws</button></nav>';
    MG.chapters.forEach(function (c, i) {
      h += '<div class="section-h mm-ch-h" id="' + c.id + '">' + i + ' · ' + esc(c.title) + '</div>' +
        '<div class="mm-pic">' + c.picture + '</div>' + '<div class="mm-diag">' + c.diagram + '</div>';
      if (c.laws.length) h += '<div class="mm-laws"><b class="lbl">The rules</b><ol>' + c.laws.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ol></div>';
      h += '<div class="mm-ex"><b class="lbl">🧩 In CATMPN</b>' + c.example + '</div>';
      if (c.wrong.length) h += c.wrong.map(function (w) { return '<div class="g-card"><div class="g-wrong">✗ ' + w[0] + '</div><div class="g-right">✓ ' + w[1] + '</div></div>'; }).join('');
      if (c.check.length) h += '<div class="mm-check"><b class="lbl">Check yourself</b>' + c.check.map(function (q) { return '<details><summary>' + q[0] + '</summary><div>' + q[1] + '</div></details>'; }).join('') + '</div>';
      if (c.ids.length) h += '<div class="g-qs">' + qLinks(c.ids) + '</div>';
    });
    h += '<div class="section-h" id="mm-laws">The ' + MG.laws.length + ' laws (say these and you have the model)</div><div class="mm-laws mm-final"><ol>' + MG.laws.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ol></div>';
    h += '<div class="section-h">Practise</div><div class="topic-grid">' + TOPICS.filter(function (t) { return t.id.indexOf('m0' + MG.module + '-') === 0; }).map(topicCard).join('') + '</div>';
    view.innerHTML = h;
    function goTo(id, smooth) {
      var el = document.getElementById(id); if (!el) return;
      var toc = view.querySelector('.px-toc'), sticky = toc && getComputedStyle(toc).position === 'sticky';
      var off = (window.innerWidth < 721 ? 60 : 64) + (sticky ? toc.offsetHeight : 0);
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: smooth ? 'smooth' : 'instant' });
    }
    view.querySelectorAll('[data-jump]').forEach(function (b) { b.addEventListener('click', function () { goTo(b.getAttribute('data-jump'), true); }); });
    if (jump) setTimeout(function () { goTo(jump, false); }, 60);
  }

  // ---------- Tab title + favicon (tells parallel tabs apart) ----------
  var TAB_COLORS = ['#64748B','#3B82F6','#0EA5E9','#F97316','#EAB308','#22C55E','#A855F7','#14B8A6','#EC4899','#F43F5E','#6366F1','#84CC16','#EF4444'];
  var FAV_LINK = null, FAV_CACHE = {};
  function setFavicon(txt, color) {
    var key = txt + color;
    if (!FAV_CACHE[key]) {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var x = c.getContext('2d');
      x.fillStyle = color; x.beginPath();
      if (x.roundRect) x.roundRect(0, 0, 64, 64, 14); else x.rect(0, 0, 64, 64);
      x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold ' + (txt.length > 1 ? 36 : 46) + 'px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      x.fillText(txt, 32, 35);
      FAV_CACHE[key] = c.toDataURL('image/png');
    }
    if (!FAV_LINK) {
      document.querySelectorAll('link[rel~="icon"]').forEach(function (l) { l.parentNode.removeChild(l); });
      FAV_LINK = document.createElement('link'); FAV_LINK.rel = 'icon'; FAV_LINK.type = 'image/png';
      document.head.appendChild(FAV_LINK);
    }
    FAV_LINK.href = FAV_CACHE[key];
  }
  function setTab(h, t, params, guide) {
    var title, fav = '⌂', col = TAB_COLORS[0];
    if (t) {
      var num = String(t.num || ''), mod = parseInt(num, 10);
      title = (num ? num + ' ' : '') + t.label;
      if (mod) { fav = String(mod); col = TAB_COLORS[mod % TAB_COLORS.length]; }
    } else if (guide) {
      title = '🧠 M' + guide.module + ' ' + guide.nav.replace(/:\s*mental map$/i, ' map');
      fav = String(guide.module); col = TAB_COLORS[(+guide.module) % TAB_COLORS.length];
    } else {
      var names = { top60: '★ ' + TOPL, study: 'Study Hub', review: '🔖 Review list', dashboard: 'Dashboard', mock: 'Mock interview',
        cheatsheet: 'Cheat sheet', project: 'Project story', ekg: 'EKG guide', gotchas: 'Gotchas', home: 'Home',
        flows: ({ frequent: '⏱️ Frequent flow', outbound: '📤 Outbound flow' })[params.b] || '📅 Weekly flow' };
      var favs = { top60: '★', review: '🔖', search: '🔍', dashboard: '▦', mock: '🎤', project: 'P', ekg: 'E', flows: 'F' };
      title = h === 'search' ? '🔍 ' + (params.q ? '"' + params.q + '"' : 'Search') : (names[h] || 'Home');
      fav = favs[h] || '⌂';
      col = h === 'top60' ? '#F59E0B' : TAB_COLORS[0];
    }
    document.title = title + ' · Int3';
    try { setFavicon(fav, col); } catch (e) {}
  }

  // ---------- Router ----------
  function route() {
    clearInterval(mock.timer);
    var full = (location.hash || '#home').slice(1) || 'home', qi = full.indexOf('?');
    var h = qi >= 0 ? full.slice(0, qi) : full, params = {};
    if (qi >= 0) full.slice(qi + 1).split('&').forEach(function (kv) { var p = kv.split('='); params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); });
    if (params.open && HIDDEN[params.open]) params.open = HIDDEN[params.open];
    var t = TOPICS.filter(function (x) { return x.id === h; })[0];
    if (!t && /^t\d\d$/.test(h) && STRUCT) {
      var oq = params.open && BY_ID[params.open], tgt = oq ? oq.topic.id : REDIRECT[h];
      if (tgt) { location.replace('#' + tgt + (params.open ? '?open=' + params.open : '')); return; }
    }
    var titles = { dashboard: 'Dashboard', search: 'Search everything', home: 'Home', study: 'Study Hub', mock: 'Mock Interview', review: 'Marked for Review', cheatsheet: 'Cheat Sheet', project: 'Project Story', ekg: 'How EKG works', mental: 'o9 model: mental map', mental7: 'IBPL & rules: mental map', top60: TOPL + ' must-know', gotchas: 'Docs disagree & don\'t say' };
    if (t) {
      viewList({ topic: t, tag: t.group + ' · Topic ' + (t.num || t.id.slice(1)), title: t.icon + ' ' + t.label,
        sub: (QMAP[t.id] || []).length + ' questions in this topic.' });
      $('#topbar-title').textContent = t.label;
    } else if (h === 'study') {
      viewList({ tag: '★ Review · All topics', title: 'Study Hub',
        sub: 'Every interview question in one place. Filter by level, topic, your status or a keyword.' });
      $('#topbar-title').textContent = titles.study;
    } else if (h === 'top60') {
      viewList({ topOnly: true, tag: '★ Start here', title: TOPL + ' must-know',
        sub: 'The ' + TOPN + ' questions to cover before the interview: the original 60 most likely questions plus picks so that every topic you have studied is represented. Learn these first, then the scenarios in your project topics.' });
      $('#topbar-title').textContent = titles.top60;
    } else if (h === 'gotchas') { viewGotchas(); $('#topbar-title').textContent = titles.gotchas;
    } else if (h === 'review') {
      viewList({ reviewOnly: true, tag: 'Your list', title: 'Marked for Review', sub: 'Questions you flagged with “🔖 Review later”.' });
      $('#topbar-title').textContent = titles.review;
    } else if (h === 'dashboard') { viewDashboard(); $('#topbar-title').textContent = titles.dashboard;
    } else if (h === 'search') { viewSearch(params.q != null ? params.q : null, params.t); $('#topbar-title').textContent = titles.search;
    } else if (h === 'mock') { viewMock(); $('#topbar-title').textContent = titles.mock; }
    else if (h === 'cheatsheet') { viewCheat(); $('#topbar-title').textContent = titles.cheatsheet; }
    else if (h === 'project') { viewProject(); $('#topbar-title').textContent = titles.project; }
    else if (h === 'flows' && FLOWS.length) { viewFlows(params.b); $('#topbar-title').textContent = 'Batch flows'; }
    else if (h === 'ekg' && EKG) { viewEkg(); $('#topbar-title').textContent = titles.ekg; }
    else if (GUIDES.some(function (g) { return g.route === h; })) { var gg = GUIDES.filter(function (g) { return g.route === h; })[0]; viewMental(gg, params.c); $('#topbar-title').textContent = gg.nav; }
    else { viewHome(); h = 'home'; $('#topbar-title').textContent = titles.home; }
    markNav(h);
    setTab(h, t, params, GUIDES.filter(function (g) { return g.route === h; })[0]);
    closeNav();
    window.scrollTo(0, 0);
    view.classList.remove('fade-in'); void view.offsetWidth; view.classList.add('fade-in');
    if (params.open) {
      var card = view.querySelector('.qa[data-id="' + params.open + '"]');
      if (card) { card.classList.add('open', 'flash'); card.querySelector('.qa-head').setAttribute('aria-expanded', true);
        setTimeout(function () { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
        setTimeout(function () { card.classList.remove('flash'); }, 1800); }
    }
    if (params.at) {
      var at = document.getElementById(params.at) || view.querySelector('.' + params.at.replace(/[^\w-]/g, ''));
      if (at) {
        var dt = at.tagName === 'DETAILS' ? at : at.querySelector('details') || at.closest('details'); if (dt) dt.open = true;
        setTimeout(function () { window.scrollTo({ top: at.getBoundingClientRect().top + window.scrollY - (window.innerWidth < 721 ? 64 : 72), behavior: 'smooth' }); }, 80);
        at.classList.add('flash'); setTimeout(function () { at.classList.remove('flash'); }, 1800);
      }
    }
    if (params.hl) {
      var hlRoot = (params.open && view.querySelector('.qa[data-id="' + params.open + '"]')) || view;
      markIn(hlRoot, params.hl.split(' ').filter(Boolean));
    }
    if (params.g) {
      var gc = view.querySelector('[data-g="' + params.g + '"]');
      if (gc) { gc.classList.add('flash'); setTimeout(function () { gc.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); setTimeout(function () { gc.classList.remove('flash'); }, 1800); }
    }
    if (params.sec != null) {
      var cs = view.querySelectorAll('.cheat')[+params.sec];
      if (cs) { cs.classList.add('flash'); setTimeout(function () { cs.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); setTimeout(function () { cs.classList.remove('flash'); }, 1800); }
    }
  }

  // ---------- Chrome ----------
  function closeNav() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); }
  $('#open-nav').addEventListener('click', function () { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); });
  $('#close-nav').addEventListener('click', closeNav);
  $('#scrim').addEventListener('click', closeNav);
  function setThemeIcon() { $('#theme-btn').textContent = document.documentElement.getAttribute('data-theme') === 'light' ? '☾' : '☀'; }
  $('#theme-btn').addEventListener('click', function () {
    var t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('int3-theme', t); } catch (e) {}
    setThemeIcon();
  });

  $('#toggle-nav').addEventListener('click', function () {
    var c = document.body.classList.toggle('nav-hidden');
    try { localStorage.setItem('int3-nav-hidden', c ? '1' : ''); } catch (e) {}
  });
  $('#reopen-nav').addEventListener('click', function () { $('#toggle-nav').click(); });
  try { if (localStorage.getItem('int3-nav-hidden')) document.body.classList.add('nav-hidden'); } catch (e) {}
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if ((location.hash || '').indexOf('#search') === 0) { var si = $('.srch-input'); if (si) { si.focus(); si.select(); } } else location.hash = 'search';
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (e.key === 'Escape' && tag === 'input') e.target.blur();
      return;
    }
    if (e.key === '/') { var f = $('.nav-filter'); if (f) { e.preventDefault(); document.body.classList.remove('nav-hidden'); if (window.innerWidth <= 900) $('#open-nav').click(); f.focus(); } }
    else if (e.key === '[') { $('#toggle-nav').click(); }
  });
  // Called by sync.js after progress is merged from the cloud or a backup file.
  window.INT3_APP = { reload: function () {
    PROG = migrateProg(loadProg()); updateProgress(); refreshNavChecks();
    var y = window.scrollY, open = [].map.call(document.querySelectorAll('.qa.open'), function (c) { return c.getAttribute('data-id'); });
    var h = ((location.hash || '#home').slice(1) || 'home').split('?')[0];
    if (h === 'mock' || h === 'search') return;
    route();
    open.forEach(function (id) { var c = document.querySelector('.qa[data-id="' + id + '"]'); if (c) c.classList.add('open'); });
    window.scrollTo(0, y);
  } };
  buildNav(); updateProgress(); setThemeIcon();
  window.addEventListener('hashchange', route);
  route();
})();
