/*
 * sync.js: optional backup and cross-device progress sync for the Int3 prep site.
 *
 * WHAT IS SAVED
 *   Your "I know this" / "Review later" marks (int3-prep-progress-v1) plus the
 *   time each mark was last changed (int3-prep-progress-ts), so the newest change
 *   per question wins when two devices are merged. Theme and sidebar layout stay
 *   per device.
 *
 * LOCAL BACKUP
 *   Export downloads a JSON file; Import merges a JSON file back in. Works with
 *   no network and no setup.
 *
 * CLOUD SYNC (same model as the Kafka tool in this repo)
 *   Type the same secret sync code on each device; no account. The code stays in
 *   this browser only (localStorage "int3:synccode"). It reuses the Supabase
 *   project and the kafka_get / kafka_put functions the Kafka tool already uses,
 *   but with a separate key ("int3-interview:" + your code), so the server keeps
 *   this site's progress in its own row, stored under the SHA-256 hash of that
 *   key. It never reads or writes the Kafka tool's data.
 *
 * No dependencies, no build step, ES5-safe.
 */
(function () {
  'use strict';
  var SUPABASE = {
    url: 'https://zkqbgjttjrljikeylchu.supabase.co',
    anonKey: 'sb_publishable_5vWJiCbxESEkKqLtXK_UKA_e1Bw_okx' // publishable key, safe to ship (same as kafka/supabase-config.js)
  };
  var PROG_KEY = 'int3-prep-progress-v1', TS_KEY = 'int3-prep-progress-ts';
  var CODE_KEY = 'int3:synccode', LAST_KEY = 'int3:lastsync', NS = 'int3-interview:';

  function readJson(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function getCode() { try { return localStorage.getItem(CODE_KEY) || ''; } catch (e) { return ''; } }
  function setCode(c) { try { c ? localStorage.setItem(CODE_KEY, c) : localStorage.removeItem(CODE_KEY); } catch (e) {} }

  // ---------- state bundle + merge ----------
  function collect() { return { app: 'int3-interview', v: 1, progress: readJson(PROG_KEY), ts: readJson(TS_KEY) }; }
  // Per question: the side whose mark changed most recently wins (an un-mark is a change too).
  function merge(a, b) {
    a = a || {}; b = b || {};
    var pa = a.progress || {}, pb = b.progress || {}, ta = a.ts || {}, tb = b.ts || {};
    var ids = {}, k, out = { app: 'int3-interview', v: 1, progress: {}, ts: {} };
    [pa, pb, ta, tb].forEach(function (o) { for (k in o) ids[k] = 1; });
    for (k in ids) {
      var na = ta[k] || 0, nb = tb[k] || 0, useB = nb > na || (nb === na && pa[k] == null && pb[k] != null);
      var val = useB ? pb[k] : pa[k], t = Math.max(na, nb);
      if (val === 'known' || val === 'review') out.progress[k] = val;
      if (t) out.ts[k] = t;
    }
    return out;
  }
  function same(a, b) { return JSON.stringify(a.progress) === JSON.stringify(b.progress) && JSON.stringify(a.ts) === JSON.stringify(b.ts); }
  function apply(bundle) {
    var cur = collect();
    if (same(cur, bundle)) return false;
    writeJson(PROG_KEY, bundle.progress); writeJson(TS_KEY, bundle.ts);
    if (window.INT3_APP) window.INT3_APP.reload();
    return true;
  }

  // ---------- cloud ----------
  function rpc(fn, args) {
    return fetch(SUPABASE.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE.anonKey, Authorization: 'Bearer ' + SUPABASE.anonKey },
      body: JSON.stringify(args)
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + (t ? ': ' + t.slice(0, 120) : '')); });
      return r.json();
    });
  }
  function remoteState(rows) {
    var row = Array.isArray(rows) ? rows[0] : rows;
    var st = row && row.state;
    return st && st.app === 'int3-interview' ? st : null;
  }
  var busy = false, pushTimer = null;
  function sync(reason) {
    var code = getCode();
    if (!code || busy) return Promise.resolve();
    if (navigator.onLine === false) { status('Offline: will sync when back online'); return Promise.resolve(); }
    busy = true; status(reason === 'push' ? 'Saving…' : 'Syncing…'); badge('busy');
    return rpc('kafka_get', { p_code: NS + code }).then(function (rows) {
      var merged = merge(collect(), remoteState(rows));
      apply(merged);
      var remote = remoteState(rows);
      if (remote && same(remote, merged)) return null;
      return rpc('kafka_put', { p_code: NS + code, p_state: merged });
    }).then(function () {
      try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
      status(lastLabel()); badge('ok');
    }).catch(function (e) {
      status('Sync failed: ' + e.message + '. Your progress is still saved on this device.'); badge('err');
    }).then(function () { busy = false; });
  }
  function lastLabel() {
    var t = +(localStorage.getItem(LAST_KEY) || 0);
    if (!t) return getCode() ? 'Linked. Not synced yet.' : 'Not linked. Progress is saved on this device only.';
    var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'Synced ✓ at ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' on ' + d.toLocaleDateString();
  }
  function genCode() {
    var w = 'abcdefghjkmnpqrstuvwxyz23456789', out = [], arr = new Uint32Array(12);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    for (var i = 0; i < 12; i++) { out.push(w[arr[i] % w.length]); if (i === 3 || i === 7) out.push('-'); }
    return out.join('');
  }

  // ---------- UI ----------
  var overlay, statusEl, codeIn, cloudBtn;
  function status(t) { if (statusEl) statusEl.textContent = t; }
  function badge(state) {
    if (!cloudBtn) return;
    cloudBtn.classList.remove('s-ok', 's-err', 's-busy', 's-linked');
    if (getCode()) cloudBtn.classList.add('s-linked', 's-' + (state || 'ok'));
    cloudBtn.title = getCode() ? 'Progress sync: linked (' + lastLabel() + ')' : 'Backup & sync progress';
  }
  function download(name, text) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 0);
  }
  function build() {
    overlay = document.createElement('div');
    overlay.className = 'cs-overlay'; overlay.hidden = true;
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Backup and sync');
    overlay.innerHTML =
      '<div class="cs-card">' +
      '<div class="cs-head"><h2>☁ Backup &amp; sync progress</h2><button class="icon-btn cs-x" aria-label="Close">✕</button></div>' +
      '<p class="cs-sub">Your marks (✓ I know this, 🔖 Review later) are saved in this browser. Sync them across devices with a secret code (no account), or keep a backup file.</p>' +
      '<div class="cs-sec">Sync across devices</div>' +
      '<div class="cs-row"><input class="cs-code" type="text" placeholder="your-sync-code" autocomplete="off" spellcheck="false" aria-label="Sync code" />' +
      '<button class="btn small cs-gen" type="button">Generate</button></div>' +
      '<div class="cs-actions"><button class="btn primary small cs-link" type="button">Link &amp; sync</button>' +
      '<button class="btn small cs-now" type="button">Sync now</button><span class="cs-spacer"></span>' +
      '<button class="btn small cs-unlink" type="button">Disconnect</button></div>' +
      '<div class="cs-status" aria-live="polite"></div>' +
      '<div class="cs-sec">Backup file</div>' +
      '<div class="cs-actions"><button class="btn small cs-exp" type="button">⬇ Export progress (.json)</button>' +
      '<button class="btn small cs-imp" type="button">⬆ Import &amp; merge</button><input class="cs-file" type="file" accept="application/json,.json" hidden /></div>' +
      '<p class="cs-note">Use the same code on every device. Keep it private: anyone with it can see and change these marks. The code stays on your devices; the server stores only its hash. The ⬇ Backup button in the top bar downloads the whole site as a .zip for offline use.</p>' +
      '</div>';
    document.body.appendChild(overlay);
    statusEl = overlay.querySelector('.cs-status'); codeIn = overlay.querySelector('.cs-code');
    var q = function (s) { return overlay.querySelector(s); };
    q('.cs-x').addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !overlay.hidden) close(); });
    q('.cs-gen').addEventListener('click', function () { codeIn.value = genCode(); codeIn.focus(); codeIn.select(); });
    q('.cs-link').addEventListener('click', function () {
      var c = (codeIn.value || '').trim();
      if (c.replace(/-/g, '').length < 8) { status('The code must be at least 8 characters.'); return; }
      setCode(c); try { localStorage.removeItem(LAST_KEY); } catch (e) {} refresh(); sync('link');
    });
    q('.cs-now').addEventListener('click', function () { if (!getCode()) { status('Link a code first.'); return; } sync('manual'); });
    q('.cs-unlink').addEventListener('click', function () {
      setCode(''); try { localStorage.removeItem(LAST_KEY); } catch (e) {} codeIn.value = ''; refresh();
      status('Disconnected. Your progress stays on this device.');
    });
    q('.cs-exp').addEventListener('click', function () {
      var d = new Date(), stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
      download('int3-prep-progress-' + stamp + '.json', JSON.stringify(collect(), null, 2));
      status('Backup downloaded ✓');
    });
    var file = q('.cs-file');
    q('.cs-imp').addEventListener('click', function () { file.value = ''; file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var obj; try { obj = JSON.parse(r.result); } catch (e) { status('Import failed: not a valid JSON file.'); return; }
        if (!obj || obj.app !== 'int3-interview' || typeof obj.progress !== 'object') { status('Import failed: this is not an Int3 prep backup.'); return; }
        var changed = apply(merge(collect(), obj));
        status(changed ? 'Backup imported and merged ✓' : 'Nothing new to import.');
        if (changed && getCode()) sync('push');
      };
      r.onerror = function () { status('Import failed: could not read the file.'); };
      r.readAsText(f);
    });
  }
  function refresh() {
    var linked = !!getCode();
    overlay.querySelector('.cs-now').disabled = !linked;
    overlay.querySelector('.cs-unlink').disabled = !linked;
    overlay.querySelector('.cs-link').textContent = linked ? 'Change code & sync' : 'Link & sync';
    if (linked && !codeIn.value) codeIn.value = getCode();
    status(lastLabel()); badge();
  }
  function open() { if (!overlay) build(); overlay.hidden = false; refresh(); setTimeout(function () { (getCode() ? overlay.querySelector('.cs-now') : codeIn).focus(); }, 30); }
  function close() { overlay.hidden = true; if (cloudBtn) cloudBtn.focus(); }

  function init() {
    var bar = document.querySelector('.topbar-actions');
    var theme = document.getElementById('theme-btn');
    cloudBtn = document.createElement('button');
    cloudBtn.className = 'icon-btn cs-cloud'; cloudBtn.id = 'sync-btn'; cloudBtn.type = 'button';
    cloudBtn.setAttribute('aria-label', 'Backup and sync progress'); cloudBtn.innerHTML = '☁<span class="cs-dot"></span>';
    cloudBtn.addEventListener('click', open);
    if (bar) bar.insertBefore(cloudBtn, theme || null);
    badge();
    sync('boot'); // no-op until a code is linked
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sync('focus'); });
    window.addEventListener('online', function () { sync('online'); });
    setInterval(function () { if (!document.hidden) sync('poll'); }, 60000);
  }
  window.INT3_SYNC = {
    changed: function () { if (!getCode()) return; clearTimeout(pushTimer); pushTimer = setTimeout(function () { sync('push'); }, 1500); },
    open: open, _merge: merge
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
