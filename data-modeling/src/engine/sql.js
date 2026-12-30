/* sql.js loader — in-browser SQLite (sql.js, MIT, vendored in ../vendor).
   Loaded lazily the first time a SQL task is shown, so lessons without SQL
   practice never download the 700 KB WebAssembly file.

   runSql(setup, query) → { cols, rows } | throws Error(message)
   Each run uses a fresh in-memory database built from `setup`, so a learner's
   UPDATE / DROP can never leak into the next run or the reference answer. */

let ready = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = res; s.onerror = () => rej(new Error('Could not load the SQL engine (' + src + ').'));
    document.head.appendChild(s);
  });
}

export function sqlEngine() {
  if (!ready) {
    ready = (window.initSqlJs ? Promise.resolve() : loadScript('vendor/sql-wasm.js'))
      .then(() => window.initSqlJs({ locateFile: f => 'vendor/' + f }))
      .catch(e => { ready = null; throw e; });
  }
  return ready;
}

export async function runSql(setup, query) {
  const SQL = await sqlEngine();
  const db = new SQL.Database();
  try {
    if (setup) db.exec(setup);
    const res = db.exec(query);
    if (!res.length) return { cols: [], rows: [] };
    const last = res[res.length - 1];          // a script's final SELECT is the answer
    return { cols: last.columns, rows: last.values };
  } finally { db.close(); }
}

/* Same result? Column names are ignored (aliases differ); values are compared
   as text with numbers rounded to 4 decimals; row order matters only when
   the task says `ordered: true`. */
export function sameResult(a, b, ordered) {
  if (a.cols.length !== b.cols.length || a.rows.length !== b.rows.length) return false;
  const norm = r => r.map(v => typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : v == null ? '∅' : String(v)).join('\u0001');
  const A = a.rows.map(norm), B = b.rows.map(norm);
  if (!ordered) { A.sort(); B.sort(); }
  return A.every((x, i) => x === B[i]);
}

/* Why it differs, in one sentence, for the feedback box. */
export function diffHint(got, want, ordered) {
  if (got.cols.length !== want.cols.length) return `Your query returns ${got.cols.length} column${got.cols.length === 1 ? '' : 's'}; the answer has ${want.cols.length}.`;
  if (got.rows.length !== want.rows.length) return `Your query returns ${got.rows.length} row${got.rows.length === 1 ? '' : 's'}; the answer has ${want.rows.length}.`;
  if (ordered && sameResult(got, want, false)) return 'Right rows, wrong order: check the ORDER BY.';
  return 'Same shape as the answer, but some values differ.';
}
