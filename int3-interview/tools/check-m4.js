// Structure check for Module 4 answers (run: node tools/check-m4.js). Checks structure only, never length.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.window = {};
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const s of html.match(/data\/[a-z0-9-]+\.js/g)) eval(fs.readFileSync(path.join(root, s), 'utf8'));
const S = window.INT3_STRUCTURE, A = window.INT3_ANSWERS;
const mod = (S.modules || S).find(m => m.num == 4);
const strip = x => (x || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
let fails = [], n = 0;
for (const t of mod.topics) {
  let topicHasExample = false;
  for (const sec of t.sections) for (const id of sec.ids) {
    n++; const a = A[id]; const err = [];
    if (!a || !a.s || !a.a || !a.tip) { fails.push(id + ': missing s/a/tip'); continue; }
    const sentences = strip(a.s).replace(/\b(e\.g|i\.e|etc|vs)\./g, '$1').split(/[.!?](\s|$)/).filter(x => x && x.trim().length > 3);
    if (sentences.length > 2) err.push('30-second answer has ' + sentences.length + ' sentences (max 2)');
    const labelled = (a.a.match(/<li><strong>[^<]{2,60}:<\/strong>/g) || []).length;
    if (labelled < 2 && !/<table/.test(a.a)) err.push('needs 2+ labelled points or a table');
    if (!/<strong>Key takeaway:<\/strong>/.test(a.a)) err.push('no Key takeaway');
    if (/<strong>Example/.test(a.a) || /<strong>How it works/.test(a.a) && /<pre>/.test(a.a)) topicHasExample = true;
    if (err.length) fails.push(id + ': ' + err.join('; '));
  }
  if (!topicHasExample) fails.push('topic ' + t.num + ': no Example section');
}
// Ratings: every Module 4 question has exactly one valid level.
const Q = {}; for (const t in window.INT3_QUESTIONS) for (const q of window.INT3_QUESTIONS[t]) Q[q[0]] = q;
for (const t of mod.topics) for (const sec of t.sections) for (const id of sec.ids)
  if (!Q[id] || !['easy', 'medium', 'hard'].includes(Q[id][1])) fails.push(id + ': missing or invalid difficulty');
// Must-know tags: every Top entry is a real question, no duplicates.
const top = window.INT3_TOP || [];
top.forEach((id, i) => { if (!Q[id]) fails.push('Top list: ' + id + ' is not a question'); if (top.indexOf(id) !== i) fails.push('Top list: duplicate ' + id); });
console.log('Module 4 answers checked:', n);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); } else console.log('All structure checks passed');
