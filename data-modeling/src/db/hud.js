/* hud.js — the metrics HUD (Designed-to-Scale's "numbers move" device) and the
   particle legend, in database vocabulary. */

import { h } from '../engine/h.js';
import { icon } from '../engine/icons.js';

/* metric display config: key -> { label, fmt, good: 'low'|'high'|null, ic } */
export const METRICS = {
  // ── DM3-A ──
  eventTypes:  { label: 'Event types', fmt: v => v, ic: 'listOrdered' },
  sessions:    { label: 'Sessions', fmt: v => v, ic: 'clock' },
  gapRule:     { label: 'Gap rule', fmt: v => v, ic: 'clock' },
  activeUsers: { label: 'Active users', fmt: v => v, ic: 'app' },
  lookback:    { label: 'Window', fmt: v => v, ic: 'clock' },
  // ── /DM3-A ──
  // ── DM3-B ──
  cohorts:       { label: 'Cohorts', fmt: v => v, ic: 'layers' },
  cohortSize:    { label: 'Cohort size', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'grid' },
  retainedPct:   { label: 'Retention', fmt: v => typeof v === 'number' ? v + '%' : v, good: 'high', ic: 'check' },
  funnelSteps:   { label: 'Funnel steps', fmt: v => v, ic: 'listOrdered' },
  convRate:      { label: 'Conversion', fmt: v => typeof v === 'number' ? v + '%' : v, good: 'high', ic: 'target' },
  expUnits:      { label: 'Units', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'app' },
  expArms:       { label: 'Variants', fmt: v => v, ic: 'split' },
  // ── /DM3-B ──
  // ── DM3-C ──
  winFrame:   { label: 'Window frame', fmt: v => v, ic: 'grid' },
  outRows:    { label: 'Rows out', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'listOrdered' },
  lateEvents: { label: 'Late events', fmt: v => v, good: 'low', ic: 'clock' },
  dupRows:    { label: 'Duplicate rows', fmt: v => v, good: 'low', ic: 'alert' },
  rewritten:  { label: 'Partitions rewritten', fmt: v => v, ic: 'layers' },
  snapshots:  { label: 'Snapshots', fmt: v => v, ic: 'layers' },
  dataFiles:  { label: 'Data files', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'file' },
  filesRewritten: { label: 'Files rewritten', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, good: 'low', ic: 'file' },
  deleteFiles: { label: 'Delete files', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'trash' },
  // ── /DM3-C ──
  // ── DM3-D ──
  dqTests:       { label: 'Quality tests', fmt: v => v, ic: 'check' },
  dqFails:       { label: 'Failing checks', fmt: v => v, good: 'low', ic: 'alert' },
  dqCaught:      { label: 'Caught before BI', fmt: v => v, ic: 'target' },
  lgEntries:     { label: 'Journal entries', fmt: v => v, ic: 'scroll' },
  lgPostings:    { label: 'Postings', fmt: v => v, ic: 'listOrdered' },
  lgNet:         { label: 'Σ postings', fmt: v => v, ic: 'scale' },
  lgAda:         { label: "Ada's balance", fmt: v => v, ic: 'app' },
  mtTenants:     { label: 'Tenants', fmt: v => v, ic: 'app' },
  mtModel:       { label: 'Isolation', fmt: v => v, ic: 'layers' },
  mtLeaks:       { label: 'Cross-tenant rows', fmt: v => v, good: 'low', ic: 'alert' },
  // ── /DM3-D ──
  // ── DM3-E ──
  idBits:     { label: 'ID size', fmt: v => v + ' bits', ic: 'key' },
  idSortable: { label: 'Time-sortable', fmt: v => v, ic: 'clock' },
  idCoord:    { label: 'Coordination', fmt: v => v, ic: 'server' },
  idLocality: { label: 'Insert locality', fmt: v => v, ic: 'layers' },
  piiCopies:  { label: 'PII copies', fmt: v => v, good: 'low', ic: 'alert' },
  erasure:    { label: 'Erasure', fmt: v => v, ic: 'trash' },
  typeSafety: { label: 'Type safety', fmt: v => v, ic: 'check' },
  // ── /DM3-E ──
  // ── DM3-F ──
  grants:      { label: 'Grant rows', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'key' },
  authz:       { label: 'Access model', fmt: v => v, ic: 'lock' },
  doubleBooked:{ label: 'Double bookings', fmt: v => v, good: 'low', ic: 'alert' },
  guard:       { label: 'Guard', fmt: v => v, ic: 'lock' },
  storedAs:    { label: 'Stored as', fmt: v => v, ic: 'database' },
  zone:        { label: 'Zone', fmt: v => v, ic: 'globe' },
  tzGap:       { label: 'Berlin − New York', fmt: v => v, ic: 'clock' },
  // ── /DM3-F ──
  // ── DM4-A ──
  sfrStage:  { label: 'Interview stage', fmt: v => v, ic: 'target' },
  sfrResult: { label: 'Answer so far', fmt: v => v, ic: 'gauge' },
  // ── /DM4-A ──
  // ── DM4-B ──
  hrOccupancy: { label: 'L10 occupancy', fmt: v => typeof v === 'number' ? v + '%' : v, good: 'high', ic: 'gauge' },
  msStreams:   { label: 'Streams (sample)', fmt: v => v, ic: 'play' },
  // ── /DM4-B ──
  // ── DM4-C ──
  ecOrders:   { label: 'Orders', fmt: v => v, ic: 'scroll' },
  ecGmv:      { label: 'GMV', fmt: v => v, ic: 'scale' },
  chMsgs:     { label: 'Messages', fmt: v => v, ic: 'listOrdered' },
  chKey:      { label: 'Message key', fmt: v => v, ic: 'key' },
  // ── /DM4-C ──
  // ── DM4-D ──
  pyStage:  { label: 'Interview stage', fmt: v => v, ic: 'target' },
  pyModel:  { label: 'Model', fmt: v => v, ic: 'layers' },
  pyAuth:   { label: 'Visa auth rate', fmt: v => v, good: 'high', ic: 'check' },
  pyNet:    { label: 'Brewly net, 2 Mar', fmt: v => v, ic: 'scale' },
  adStage:  { label: 'Interview stage', fmt: v => v, ic: 'target' },
  adGrain:  { label: 'Fact grain', fmt: v => v, ic: 'grid' },
  adCtr:    { label: 'CTR c_10', fmt: v => v, good: 'high', ic: 'search' },
  adCpa:    { label: 'CPA c_10', fmt: v => v, good: 'low', ic: 'scale' },
  // ── /DM4-D ──
  // ── DM4-E ──
  qzSet:   { label: 'Question set', fmt: v => v, ic: 'listOrdered' },
  qzQs:    { label: 'Questions here', fmt: v => v, ic: 'target' },
  qzBank:  { label: 'Bank so far', fmt: v => v, ic: 'layers' },
  mkRound: { label: 'Round', fmt: v => v, ic: 'target' },
  mkMin:   { label: 'Clock', fmt: v => typeof v === 'number' ? v + ' / 60 min' : v, ic: 'clock' },
  icStep:  { label: 'Framework step', fmt: v => v, ic: 'listOrdered' },
  icRound: { label: 'Round type', fmt: v => v, ic: 'target' },
  // ── /DM4-E ──
  // ── DM5-C ──
  pjTrap:    { label: 'Trap', fmt: v => v, ic: 'alert' },
  pjPattern: { label: 'Pattern', fmt: v => v, ic: 'search' },
  // ── /DM5-C ──
  // ── DM5-D ──
  pwPattern: { label: 'Pattern', fmt: v => v, ic: 'layers' },
  pwTrap:    { label: 'Trap', fmt: v => v, ic: 'alert' },
  pwTasks:   { label: 'Tasks here', fmt: v => v, ic: 'target' },
  // ── /DM5-D ──
  // ── DM5-E ──
  pmQuestion: { label: 'Question', fmt: v => v, ic: 'search' },
  pmAnswer:   { label: 'Answer', fmt: v => v, ic: 'check' },
  pmTrap:     { label: 'Trap', fmt: v => v, ic: 'alert' },
  // ── /DM5-E ──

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
  // ── data modeling ──
  entities:      { label: 'Entities', fmt: v => v, ic: 'grid' },
  attributes:    { label: 'Attributes', fmt: v => v, ic: 'listOrdered' },
  fks:           { label: 'Foreign keys', fmt: v => v, ic: 'key' },
  normalForm:    { label: 'Normal form', fmt: v => v, good: 'high', ic: 'layers' },
  redundancy:    { label: 'Redundancy', fmt: v => v + '%', good: 'low', ic: 'merge' },
  dimensions:    { label: 'Dimensions', fmt: v => v, ic: 'folder' },
  facts:         { label: 'Fact rows', fmt: v => v.toLocaleString(), ic: 'listOrdered' },
  grain:         { label: 'Grain', fmt: v => v, ic: 'target' },
  joins:         { label: 'Joins / query', fmt: v => v, good: 'low', ic: 'merge' },
  cardinality:   { label: 'Cardinality', fmt: v => v, ic: 'scale' },
  accessPatterns:{ label: 'Access patterns', fmt: v => v, ic: 'target' },
  scdVersions:   { label: 'Dim versions', fmt: v => v, ic: 'layers' },
  duplication:   { label: 'Duplicated cells', fmt: v => v, good: 'low', ic: 'alert' },
  scanRows:      { label: 'Rows scanned', fmt: v => v.toLocaleString(), good: 'low', ic: 'search' },
  // ── NoSQL & access-pattern modeling ──
  items:         { label: 'Items', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'listOrdered' },
  itemsRead:     { label: 'Items / read', fmt: v => v, good: 'low', ic: 'search' },
  collections:   { label: 'Item collections', fmt: v => v, ic: 'folder' },
  copies:        { label: 'Copies / write', fmt: v => v, good: 'low', ic: 'merge' },
  requests:      { label: 'Round-trips', fmt: v => v, good: 'low', ic: 'bolt' },
  nesting:       { label: 'Nesting depth', fmt: v => v, ic: 'layers' },
  // ── graph & semantic models ──
  vertices:      { label: 'Nodes', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'target' },
  edges:         { label: 'Relationships', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'merge' },
  triples:       { label: 'Triples', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'layers' },
  depth:         { label: 'Traversal depth', fmt: v => v, good: 'low', ic: 'layers' },
  degree:        { label: 'Degree', fmt: v => v, ic: 'merge' },
  paths:         { label: 'Paths', fmt: v => v, ic: 'target' },
  classes:       { label: 'Classes', fmt: v => v, ic: 'folder' },
  matches:       { label: 'Matches', fmt: v => v, ic: 'check' },
  // ── evolution, time & scale ──
  schemaVer:     { label: 'Schema version', fmt: v => v, ic: 'layers' },
  compat:        { label: 'Compatibility', fmt: v => v, ic: 'check' },
  phases:        { label: 'Rollout phases', fmt: v => v, ic: 'listOrdered' },
  downtime:      { label: 'Downtime', fmt: v => typeof v === 'number' ? v + ' s' : v, good: 'low', ic: 'clock' },
  breaking:      { label: 'Breaking changes', fmt: v => v, good: 'low', ic: 'alert' },
  asOf:          { label: 'As-of', fmt: v => v, ic: 'clock' },
  history:       { label: 'History rows', fmt: v => typeof v === 'number' ? v.toLocaleString() : v, ic: 'layers' },
  timeAxes:      { label: 'Time axes', fmt: v => v, ic: 'grid' },
  hubs:          { label: 'Hubs', fmt: v => v, ic: 'target' },
  linksV:        { label: 'Links', fmt: v => v, ic: 'merge' },
  satellites:    { label: 'Satellites', fmt: v => v, ic: 'layers' },
};

export function renderHud(metrics, show, prev) {
  const keys = show || Object.keys(metrics);
  return h('div.hud', keys.map(k => {
    const cfg = METRICS[k]; if (!cfg) return null;
    const val = metrics[k];
    const was = prev ? prev[k] : undefined;
    let dir = '';
    if (was != null && typeof val === 'number' && val !== was) {
      const better = cfg.good === 'low' ? val < was : cfg.good === 'high' ? val > was : null;
      dir = better == null ? 'is-changed' : better ? 'is-good' : 'is-bad';
    }
    return h('div.hud__tile.' + (dir || 'is-flat'), [
      h('div.hud__label', [h('span.hud__ic', { html: icon(cfg.ic || 'gauge') }), h('span', { text: cfg.label })]),
      h('div.hud__val', { text: cfg.fmt(val) }),
    ]);
  }).filter(Boolean));
}

const LEGEND = {
  write:   ['Write', 'PUT/DELETE → WAL + MemTable'],
  flush:   ['Flush', 'MemTable → SSTable (L0)'],
  compact: ['Compaction', 'merge SSTables downward'],
  read:    ['Read', 'probe MemTable → L0 → Ln'],
};
export function renderLegend(kinds) {
  return h('div.legend', (kinds || Object.keys(LEGEND)).map(k => {
    const [name, desc] = LEGEND[k] || [k, ''];
    return h('div.legend__item', { title: desc }, [
      h('span.legend__swatch.flow--' + k), h('span.legend__name', { text: name }),
    ]);
  }));
}
