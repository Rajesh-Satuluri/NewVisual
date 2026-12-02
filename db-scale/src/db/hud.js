/* hud.js — the metrics HUD (Designed-to-Scale's "numbers move" device) and the
   particle legend, in database vocabulary. */

import { h } from '../engine/h.js';
import { icon } from '../engine/icons.js';
import { countUp } from '../engine/motion.js';

/* metric display config: key -> { label, fmt, good: 'low'|'high'|null, ic } */
export const METRICS = {
  memtable:  { label: 'MemTable keys', fmt: v => v, ic: 'listOrdered' },
  sstables:  { label: 'SSTables', fmt: v => v, ic: 'file' },
  levels:    { label: 'Levels w/ data', fmt: v => v, ic: 'layers' },
  liveKeys:  { label: 'Live keys', fmt: v => v, ic: 'key' },
  writeAmp:  { label: 'Write amp', fmt: v => v.toFixed(2) + '×', good: 'low', ic: 'scale' },
  readAmp:   { label: 'Read amp', fmt: v => v + ' tbl', good: 'low', ic: 'search' },
  spaceAmp:  { label: 'Space amp', fmt: v => v.toFixed(2) + '×', good: 'low', ic: 'database' },
  flushes:   { label: 'Flushes', fmt: v => v, ic: 'flush' },
  compactions: { label: 'Compactions', fmt: v => v, ic: 'merge' },
  // ── DBMS foundations ──
  clients:   { label: 'Clients', fmt: v => v, ic: 'server' },
  tables:    { label: 'Tables', fmt: v => v, ic: 'grid' },
  rows:      { label: 'Rows', fmt: v => v.toLocaleString(), ic: 'listOrdered' },
  queries:   { label: 'Queries/s', fmt: v => v, ic: 'search' },
  latency:    { label: 'p99 latency', fmt: v => v + ' ms', good: 'low', ic: 'clock' },
  integrity:  { label: 'Integrity', fmt: v => v + '%', good: 'high', ic: 'check' },
  relations:  { label: 'Relations', fmt: v => v, ic: 'layers' },
  columns:    { label: 'Columns', fmt: v => v, ic: 'grid' },
  constraints:{ label: 'Constraints', fmt: v => v, ic: 'key' },
  ops:        { label: 'Operators', fmt: v => v, ic: 'merge' },
  tiers:      { label: 'Tiers', fmt: v => v, ic: 'layers' },
  // ── query engine ──
  tokens:     { label: 'Tokens', fmt: v => v, ic: 'listOrdered' },
  nodes:      { label: 'Plan nodes', fmt: v => v, ic: 'layers' },
  cost:       { label: 'Est. cost', fmt: v => v.toLocaleString(), good: 'low', ic: 'gauge' },
  plans:      { label: 'Plans tried', fmt: v => v, ic: 'target' },
  pages:      { label: 'Pages read', fmt: v => v.toLocaleString(), good: 'low', ic: 'file' },
  workers:    { label: 'Workers', fmt: v => v, ic: 'server' },
  groups:     { label: 'Groups', fmt: v => v, ic: 'layers' },
  memory:     { label: 'Memory', fmt: v => v + ' MB', good: 'low', ic: 'database' },
  // ── storage engine ──
  pageSize:   { label: 'Page size', fmt: v => v + ' KB', ic: 'file' },
  slots:      { label: 'Slots used', fmt: v => v, ic: 'grid' },
  fillFactor: { label: 'Fill factor', fmt: v => v + '%', good: 'high', ic: 'gauge' },
  hitRate:    { label: 'Cache hit rate', fmt: v => v + '%', good: 'high', ic: 'check' },
  evictions:  { label: 'Evictions', fmt: v => v, good: 'low', ic: 'trash' },
  ioOps:      { label: 'Disk I/O ops', fmt: v => v.toLocaleString(), good: 'low', ic: 'database' },
  seeks:      { label: 'Seeks', fmt: v => v.toLocaleString(), good: 'low', ic: 'search' },
  throughput: { label: 'Throughput', fmt: v => v + ' MB/s', good: 'high', ic: 'bolt' },
  height:     { label: 'Tree height', fmt: v => v, good: 'low', ic: 'layers' },
  fanout:     { label: 'Fan-out', fmt: v => v, good: 'high', ic: 'merge' },
  splits:     { label: 'Node splits', fmt: v => v, ic: 'scale' },
  indexes:    { label: 'Indexes', fmt: v => v, ic: 'search' },
  blocks:     { label: 'Blocks', fmt: v => v, ic: 'file' },
  fpr:        { label: 'False positives', fmt: v => v + '%', good: 'low', ic: 'alert' },
  bits:       { label: 'Bits / key', fmt: v => v, ic: 'listOrdered' },
  // ── transactions & concurrency ──
  txns:       { label: 'Transactions', fmt: v => v, ic: 'merge' },
  commits:    { label: 'Commits', fmt: v => v, good: 'high', ic: 'check' },
  aborts:     { label: 'Aborts', fmt: v => v, good: 'low', ic: 'trash' },
  conns:      { label: 'Connections', fmt: v => v, ic: 'server' },
  waiting:    { label: 'Waiting', fmt: v => v, good: 'low', ic: 'clock' },
  locks:      { label: 'Locks held', fmt: v => v, ic: 'key' },
  deadlocks:  { label: 'Deadlocks', fmt: v => v, good: 'low', ic: 'alert' },
  versions:   { label: 'Row versions', fmt: v => v, ic: 'layers' },
  deadTuples: { label: 'Dead tuples', fmt: v => v, good: 'low', ic: 'trash' },
  lsn:        { label: 'Log position', fmt: v => v.toLocaleString(), ic: 'listOrdered' },
  anomalies:  { label: 'Anomalies', fmt: v => v, good: 'low', ic: 'alert' },
  recoveryT:  { label: 'Recovery time', fmt: v => v + ' s', good: 'low', ic: 'clock' },
  ckpts:      { label: 'Checkpoints', fmt: v => v, ic: 'target' },
  // ── distributed systems ──
  nodes2:     { label: 'Nodes', fmt: v => v, ic: 'server' },
  replicas:   { label: 'Replicas', fmt: v => v, ic: 'layers' },
  rf:         { label: 'Replication factor', fmt: v => v + '×', ic: 'merge' },
  lag:        { label: 'Replica lag', fmt: v => v + ' ms', good: 'low', ic: 'clock' },
  availability:{ label: 'Availability', fmt: v => v + '%', good: 'high', ic: 'check' },
  partitions: { label: 'Partitions', fmt: v => v, ic: 'grid' },
  shards:     { label: 'Shards', fmt: v => v, ic: 'grid' },
  votes:      { label: 'Votes', fmt: v => v, ic: 'check' },
  term:       { label: 'Term', fmt: v => v, ic: 'target' },
  skew:       { label: 'Load skew', fmt: v => v + '%', good: 'low', ic: 'gauge' },
  hops:       { label: 'Hops', fmt: v => v, good: 'low', ic: 'merge' },
  keyspace:   { label: 'Keyspace moved', fmt: v => v + '%', good: 'low', ic: 'merge' },
  messages:   { label: 'Messages', fmt: v => v, ic: 'merge' },
  rtt:        { label: 'Round-trip', fmt: v => v + ' ms', good: 'low', ic: 'clock' },
  suspected:  { label: 'Suspected', fmt: v => v, good: 'low', ic: 'alert' },
  conflicts:  { label: 'Conflicts', fmt: v => v, good: 'low', ic: 'alert' },
  staleness:  { label: 'Staleness', fmt: v => v + ' ms', good: 'low', ic: 'clock' },
  repairs:    { label: 'Repairs', fmt: v => v, ic: 'check' },
  divergence: { label: 'Divergence', fmt: v => v + '%', good: 'low', ic: 'alert' },
  rps:        { label: 'Requests', fmt: v => v + '/s', good: 'high', ic: 'bolt' },
  // ── data-intensive / streaming ──
  events:     { label: 'Events', fmt: v => v, ic: 'listOrdered' },
  offset:     { label: 'Log offset', fmt: v => v.toLocaleString(), ic: 'listOrdered' },
  freshness:  { label: 'Freshness', fmt: v => v + ' ms', good: 'low', ic: 'clock' },
  backlog:    { label: 'Backlog', fmt: v => v, good: 'low', ic: 'layers' },
};

export function renderHud(metrics, show, prev) {
  const keys = show || Object.keys(metrics);
  return h('div.hud', keys.map(k => {
    const cfg = METRICS[k]; if (!cfg) return null;
    const val = metrics[k];
    const was = prev ? prev[k] : undefined;
    let dir = '';
    const animate = was != null && typeof val === 'number' && typeof was === 'number' && val !== was;
    if (animate) {
      const better = cfg.good === 'low' ? val < was : cfg.good === 'high' ? val > was : null;
      dir = better == null ? 'is-changed' : better ? 'is-good' : 'is-bad';
    }
    // when a value moved between steps, roll it from the previous number and
    // flash the tile; the tween honours reduced-motion inside motion.js.
    const valEl = h('div.hud__val', { text: cfg.fmt(animate ? was : val) });
    if (animate) countUp(valEl, was, val, cfg.fmt);
    return h('div.hud__tile.' + (dir || 'is-flat') + (animate ? '.is-flash' : ''), [
      h('div.hud__label', [h('span.hud__ic', { html: icon(cfg.ic || 'gauge') }), h('span', { text: cfg.label })]),
      valEl,
    ]);
  }).filter(Boolean));
}

/* a compact "What changed" row: the metric deltas between the previous step
   and this one (prev → current), coloured good/bad/neutral like the HUD. */
export function renderWhatChanged(metrics, show, prev) {
  if (!prev) return null;
  const keys = (show || Object.keys(metrics)).filter(k =>
    METRICS[k] && typeof metrics[k] === 'number' && typeof prev[k] === 'number' && metrics[k] !== prev[k]);
  if (!keys.length) return null;
  return h('div.whatchanged', [
    h('span.whatchanged__lbl', 'What changed'),
    ...keys.map(k => {
      const c = METRICS[k];
      const better = c.good === 'low' ? metrics[k] < prev[k] : c.good === 'high' ? metrics[k] > prev[k] : null;
      const dir = better == null ? 'mod' : better ? 'good' : 'bad';
      return h('span.whatchanged__chip.is-' + dir, [
        h('span.whatchanged__k', { text: c.label }),
        h('span.whatchanged__was', { text: c.fmt(prev[k]) }),
        h('span.whatchanged__arr', { text: '→' }),
        h('b.whatchanged__now', { text: c.fmt(metrics[k]) }),
      ]);
    }),
  ]);
}

const LEGEND = {
  read:    ['Read', 'a read / lookup moving through'],
  write:   ['Write', 'a write / insert being applied'],
  flush:   ['Flush', 'buffered data written to disk'],
  compact: ['Compaction', 'data merged and reorganized'],
};
export function renderLegend(kinds) {
  return h('div.legend', (kinds || Object.keys(LEGEND)).map(k => {
    const [name, desc] = LEGEND[k] || [k, ''];
    return h('div.legend__item', { title: desc }, [
      h('span.legend__swatch.flow--' + k), h('span.legend__name', { text: name }),
    ]);
  }));
}
