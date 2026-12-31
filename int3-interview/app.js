(function () {
  'use strict';
  var TOPICS = window.INT3_TOPICS || [];
  var QMAP = window.INT3_QUESTIONS || {};
  var ANS = window.INT3_ANSWERS || {};
  var CHEAT = window.INT3_CHEATSHEET || [];
  var PROJ = window.INT3_PROJECT || null;
  var DIFF_ORDER = { easy: 0, medium: 1, hard: 2 };
  var STORE_KEY = 'int3-prep-progress-v1';

  // Flatten questions
  var ALL = [];
  TOPICS.forEach(function (t) {
    (QMAP[t.id] || []).forEach(function (row, i) {
      ALL.push({ id: row[0], d: row[1], q: row[2], topic: t, n: i + 1, sc: row[3] === 'S' || t.id === 't16' || t.id === 't20' });
    });
  });
  var BY_ID = {};
  ALL.forEach(function (x) { BY_ID[x.id] = x; });

  // Progress store
  function loadProg() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; } }
  var PROG = loadProg();
  function saveProg() { try { localStorage.setItem(STORE_KEY, JSON.stringify(PROG)); } catch (e) {} updateProgress(); refreshNavChecks(); }
  function setStatus(id, st) { if (PROG[id] === st) delete PROG[id]; else PROG[id] = st; saveProg(); }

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
      section('Start', link('home', '🏠', 'Home') + link('study', '📚', 'Study Hub', ALL.length) +
        link('mock', '🎯', 'Mock Interview') + link('review', '🔖', 'Marked for Review') + link('cheatsheet', '📝', 'Cheat Sheet') + link('project', '🗺️', 'Project Story'));
    groups.forEach(function (g) {
      html += section(g, byGroup[g].map(function (t) { return link(t.id, t.icon, t.label, (QMAP[t.id] || []).length, topicDone(t)); }).join(''));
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
    markNav((location.hash || '#home').slice(1) || 'home');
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
  function answerHtml(x) {
    var a = ANS[x.id];
    if (!a) return '<p class="empty">Answer coming soon.</p>';
    return (a.s ? '<div class="short"><b class="lbl">30-second answer</b>' + a.s + '</div>' : '') +
      '<div class="detail">' + (a.a || '') + '</div>' +
      (a.tip ? '<div class="tip">💡 <b>Interview tip:</b> ' + a.tip + '</div>' : '');
  }
  function qaCard(x, showSrc) {
    var st = PROG[x.id] || '';
    return '<div class="qa ' + st + '" data-id="' + x.id + '">' +
      '<div class="qa-head" tabindex="0" role="button" aria-expanded="false">' +
      '<span class="qa-num">' + x.id.replace('t', '').replace('-', '.') + '</span>' +
      '<span class="qa-q">' + esc(x.q) + '</span>' +
      (x.sc ? '<span class="badge scen">scenario</span>' : '') + '<span class="badge ' + x.d + '">' + x.d + '</span><span class="caret">▾</span></div>' +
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
      '<div class="section-h">Topics</div><div class="topic-grid">' + TOPICS.map(topicCard).join('') + '</div>';
    function stat(v, l) { return '<div class="stat"><span class="v">' + v + '</span><span class="l">' + l + '</span></div>'; }
  }
  function topicCard(t) {
    var qs = QMAP[t.id] || [];
    var k = qs.filter(function (r) { return PROG[r[0]] === 'known'; }).length;
    return '<a class="topic-card" href="#' + t.id + '"><div class="t">' + t.icon + ' ' + esc(t.label) + '</div>' +
      '<div class="m"><span>' + esc(t.group) + '</span><span>' + k + '/' + qs.length + '</span></div>' +
      '<div class="mini-bar"><span style="width:' + (qs.length ? k / qs.length * 100 : 0) + '%"></span></div></a>';
  }

  var studyState = { d: 'all', topic: 'all', status: 'all', type: 'all', query: '' };
  function viewList(opts) {
    var fixedTopic = opts.topic || null;
    var title = opts.title, sub = opts.sub, tag = opts.tag;
    var st = opts.reviewOnly ? { d: 'all', topic: 'all', status: 'review', type: 'all', query: '' } : studyState;
    if (fixedTopic) st = { d: 'all', topic: fixedTopic.id, status: 'all', type: 'all', query: '' };
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">' + tag + '</div><h1>' + esc(title) + '</h1><p>' + sub + '</p></div>' +
      '<div class="controls">' +
      '<input class="search" type="search" placeholder="🔍 Search questions and answers…" value="' + esc(st.query) + '" />' +
      '<div class="chips" data-f="d">' + ['all', 'easy', 'medium', 'hard'].map(function (d) {
        return '<button class="chip ' + (st.d === d ? 'active' : '') + '" data-v="' + d + '">' + (d === 'all' ? 'All levels' : d[0].toUpperCase() + d.slice(1)) + '</button>';
      }).join('') + '</div>' +
      (fixedTopic ? '' : '<select class="select" data-f="topic"><option value="all">All topics</option>' + TOPICS.map(function (t) {
        return '<option value="' + t.id + '"' + (st.topic === t.id ? ' selected' : '') + '>' + t.id.slice(1) + ' · ' + esc(t.label) + '</option>';
      }).join('') + '</select>') +
      '<select class="select" data-f="type">' + [['all', 'All question types'], ['scen', 'Scenarios only'], ['concept', 'Concepts only']].map(function (o) {
        return '<option value="' + o[0] + '"' + (st.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>' +
      (opts.reviewOnly ? '' : '<select class="select" data-f="status">' + [['all', 'Any status'], ['new', 'Not marked yet'], ['known', 'Known'], ['review', 'Review later']].map(function (o) {
        return '<option value="' + o[0] + '"' + (st.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>') +
      '</div>' +
      '<div class="count-row"><span id="count"></span><span><button class="btn small" id="expand">Expand all</button> <button class="btn small" id="collapse">Collapse all</button></span></div>' +
      '<div id="list"></div>';
    var listEl = $('#list');
    function render() {
      var q = st.query.toLowerCase();
      var rows = ALL.filter(function (x) {
        var a = ANS[x.id] || {};
        var stt = PROG[x.id] || 'new';
        return (st.d === 'all' || x.d === st.d) &&
          (st.topic === 'all' || x.topic.id === st.topic) &&
          (st.status === 'all' || stt === st.status) &&
          (st.type === 'all' || (st.type === 'scen') === x.sc) &&
          (!q || (x.q + ' ' + plain(a.s) + ' ' + plain(a.a) + ' ' + plain(a.tip)).toLowerCase().indexOf(q) >= 0);
      });
      if (!fixedTopic) rows.sort(function (a, b) { return a.topic.id.localeCompare(b.topic.id) || a.n - b.n; });
      else rows.sort(function (a, b) { return a.n - b.n; });
      $('#count').textContent = rows.length + ' question' + (rows.length === 1 ? '' : 's');
      listEl.innerHTML = rows.length ? rows.map(function (x) { return qaCard(x, !fixedTopic); }).join('') :
        '<div class="empty">' + (opts.reviewOnly ? 'Nothing marked for review yet. Use “🔖 Review later” on any question.' : 'No questions match your filters.') + '</div>';
    }
    $('.search').addEventListener('input', function (e) { st.query = e.target.value; render(); });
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
        return '<option value="' + t.id + '"' + (mock.topics === t.id ? ' selected' : '') + '>' + esc(t.label) + '</option>'; }).join('') + '</select>' +
      '<div class="chips" id="m-d">' + ['all', 'easy', 'medium', 'hard'].map(function (d) {
        return '<button class="chip ' + (mock.d === d ? 'active' : '') + '" data-v="' + d + '">' + (d === 'all' ? 'All levels' : d[0].toUpperCase() + d.slice(1)) + '</button>'; }).join('') + '</div>' +
      '<select class="select" id="m-type">' + [['all', 'All question types'], ['scen', 'Scenarios only'], ['concept', 'Concepts only']].map(function (o) {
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
      return (mock.topics === 'all' || x.topic.id === mock.topics) && (mock.d === 'all' || x.d === mock.d) && (mock.type === 'all' || (mock.type === 'scen') === x.sc);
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
      $('#m-got').addEventListener('click', function () { PROG[x.id] = 'known'; saveProg(); mock.got++; mock.i++; drawMock(); });
      $('#m-rev').addEventListener('click', function () { PROG[x.id] = 'review'; saveProg(); mock.again++; mock.i++; drawMock(); });
    });
  }

  function viewCheat() {
    view.innerHTML = '<div class="hero"><div class="hero-tag">Last-minute revision</div><h1>Cheat Sheet</h1>' +
      '<p>The facts worth having at your fingertips. Read this the night before.</p></div>' +
      '<div class="cheat-grid">' + CHEAT.map(function (c) {
        return '<div class="cheat"><h3>' + c.icon + ' ' + esc(c.title) + '</h3><ul>' + c.items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div>';
  }


  function viewProject() {
    if (!PROJ) { view.innerHTML = '<div class="empty">Project story not available.</div>'; return; }
    var P = PROJ;
    view.innerHTML =
      '<div class="hero"><div class="hero-tag">My Project · How to explain it</div><h1>Project Story</h1><p>' + esc(P.intro) + '</p></div>' +
      '<div class="stats">' + P.scale.map(function (s) { return '<div class="stat"><span class="v">' + s[0] + '</span><span class="l">' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
      '<div class="section-h">2-minute pitch (personalise the [brackets])</div><div class="howto"><ol>' + P.pitch.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>' +
      '<div class="section-h">Architecture</div><div class="flow">' + P.layers.map(function (l, i) {
        return (i ? '<div class="flow-arrow">→</div>' : '') + '<div class="flow-box"><div class="fb-name">' + esc(l.name) + '</div><div class="fb-sub">' + esc(l.sub) + '</div><div class="fb-note">' + esc(l.note) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="section-h">Batches</div><div class="cheat-grid">' + P.batches.map(function (b) {
        return '<div class="cheat batch-' + b.color + '"><h3>' + esc(b.name) + ' <span class="when">' + esc(b.when) + '</span></h3><ol>' + b.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
      }).join('') + '</div>' +
      '<div class="section-h">Key interfaces & business rules</div><div class="table-wrap"><table><tr><th>Interface</th><th>Keys &amp; validation</th><th>ODM logic</th><th>LSU / GraphCube</th></tr>' +
      P.rules.map(function (r) { return '<tr>' + r.map(function (c, i) { return i ? '<td>' + esc(c) + '</td>' : '<td><b>' + esc(c) + '</b></td>'; }).join('') + '</tr>'; }).join('') + '</table></div>' +
      '<div class="section-h">If a batch fails</div><div class="howto"><ol>' + P.recovery.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' +
      '<div class="section-h">Practise</div><div class="topic-grid">' + TOPICS.filter(function (t) { return t.group === 'My Project'; }).map(topicCard).join('') + '</div>';
  }

  // ---------- Router ----------
  function route() {
    clearInterval(mock.timer);
    var h = (location.hash || '#home').slice(1) || 'home';
    var t = TOPICS.filter(function (x) { return x.id === h; })[0];
    var titles = { home: 'Home', study: 'Study Hub', mock: 'Mock Interview', review: 'Marked for Review', cheatsheet: 'Cheat Sheet', project: 'Project Story' };
    if (t) {
      viewList({ topic: t, tag: t.group + ' · Topic ' + t.id.slice(1), title: t.icon + ' ' + t.label,
        sub: (QMAP[t.id] || []).length + ' questions in this topic.' });
      $('#topbar-title').textContent = t.label;
    } else if (h === 'study') {
      viewList({ tag: '★ Review · All topics', title: 'Study Hub',
        sub: 'Every interview question in one place. Filter by level, topic, your status or a keyword.' });
      $('#topbar-title').textContent = titles.study;
    } else if (h === 'review') {
      viewList({ reviewOnly: true, tag: 'Your list', title: 'Marked for Review', sub: 'Questions you flagged with “🔖 Review later”.' });
      $('#topbar-title').textContent = titles.review;
    } else if (h === 'mock') { viewMock(); $('#topbar-title').textContent = titles.mock; }
    else if (h === 'cheatsheet') { viewCheat(); $('#topbar-title').textContent = titles.cheatsheet; }
    else if (h === 'project') { viewProject(); $('#topbar-title').textContent = titles.project; }
    else { viewHome(); h = 'home'; $('#topbar-title').textContent = titles.home; }
    markNav(h);
    closeNav();
    window.scrollTo(0, 0);
    view.classList.remove('fade-in'); void view.offsetWidth; view.classList.add('fade-in');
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
    if (e.ctrlKey || e.metaKey || e.altKey || tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (e.key === 'Escape' && tag === 'input') e.target.blur();
      return;
    }
    if (e.key === '/') { var f = $('.nav-filter'); if (f) { e.preventDefault(); document.body.classList.remove('nav-hidden'); if (window.innerWidth <= 900) $('#open-nav').click(); f.focus(); } }
    else if (e.key === '[') { $('#toggle-nav').click(); }
  });
  buildNav(); updateProgress(); setThemeIcon();
  window.addEventListener('hashchange', route);
  route();
})();
