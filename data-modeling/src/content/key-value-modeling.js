/* content/key-value-modeling.js — "Key-Value Modeling", the simplest NoSQL model
   (Redis, DynamoDB basic, Memcached), as DATA. A pure dictionary: an opaque value
   addressed by one key, O(1) GET/PUT, no query over the value. Modeling is designing
   the KEY (composite keys encode access) and the VALUE shape. Its scene is a kvStore. */

export const keyValueModelingLesson = {
  id: 'key-value-modeling',
  title: 'Key-Value Modeling',
  group: 'NoSQL & Access-Pattern Modeling',
  summary: 'A key-value store is a pure dictionary: one opaque value addressed by one key, read and written in O(1) with no query over the value. Modeling is designing the key to encode the access pattern (exact keys in a hash store, prefixes and ranges in an ordered one), serializing the whole aggregate as the value, and using conditional writes and TTLs to keep it correct.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['latency', 'requests', 'hitRate', 'accessPatterns'],
  legend: [],
  goals: [
    { text: 'A key-value store is a dictionary: one opaque value per key, nothing more', step: 0 },
    { text: 'GET and PUT by exact key are O(1) — a single hash lookup, one hot slot', step: 1 },
    { text: 'Modeling is key design: a composite key encodes the access pattern', step: 2 },
    { text: 'Hash stores give exact keys only; ordered stores turn a key prefix into a range scan', step: 3 },
    { text: 'The value is opaque — the store cannot query, filter or scan inside it', step: 4 },
    { text: 'Compare-and-set stops lost updates; TTL expires sessions, locks, idempotency keys', step: 5 },
    { text: 'Perfect for caches, sessions, counters, flags; wrong when you must query', step: 6 },
    { text: 'Design the key to the access pattern, serialize the aggregate as the value', step: 7 },
  ],

  check: {
    q: `Two checkout servers both <code>GET stock:A1</code> from Redis and see 5, subtract one, and <code>SET</code> it to 4. One sale has vanished. What fixes it?`,
    answer: 3,
    options: [
      { text: `Give <code>stock:A1</code> a TTL so stale values expire before the next read.`, why: `A TTL deletes a key after a time. It does nothing about two clients overwriting each other’s update.` },
      { text: `Store stock inside a larger JSON value with the product, read and written whole.`, why: `Serializing the aggregate doesn’t help: a read-then-write of a bigger value races in exactly the same way.` },
      { text: `Move to an ordered key-value store, so writes to the key are applied in key order.`, why: `Ordered stores sort keys to support range scans. They don’t serialize concurrent writes to one key.` },
      { text: `Make the write conditional, e.g. <code>WATCH</code> … <code>MULTI</code> … <code>EXEC</code>, so the loser retries.`, why: `Right. A compare-and-set applies only if the key is unchanged since it was read. The losing client re-reads 4 and writes 3.` },
    ],
  },

  steps: [
    { // 0 SETUP — the dictionary
      chapter: 'setup', short: 'A dictionary',
      title: 'The simplest model: a dictionary',
      body: [
        `A <span class="term">key-value store</span> — Redis, Memcached, DynamoDB in its basic form — is the simplest data model there is: a giant distributed <b>dictionary</b>. You put a value in under a key, and you get it back by that exact key. That is the entire interface. There are no columns, no rows, no relationships — just <code>key → value</code> pairs.`,
        `The value is <span class="term">opaque</span> to the store: a blob of bytes, a JSON string, a number — the database neither knows nor cares what is inside. All it guarantees is that whatever you <code>PUT</code> under <code>session:abc</code> is exactly what you <code>GET</code> back. This radical simplicity is what makes a key-value store astonishingly fast and easy to scale.`,
      ],
      callout: { kind: 'insight', text: 'A key-value store is a hash map with a network in front of it. One key, one value, and the store never looks inside the value.' },
      aside: [
        { kind: 'practice', text: `Redis is the canonical example: <code>SET session:abc "..."</code> then <code>GET session:abc</code>, the value an opaque string the server never parses. Memcached and DynamoDB (key + item) expose the same <code>key → value</code> contract.` },
        { kind: 'gotcha', text: `Opaque means the store can't help you find data any other way — no "list all sessions", no filter by a field inside the value. If you expect to need that, a pure key-value store is already the wrong choice.` },
      ],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 1 },
      scene: { view: 'dict', note: 'A key-value store as a dictionary: opaque values addressed by exact keys, with no structure the store understands.' },
    },
    { // 1 TECHNIQUE — GET/PUT by key, O(1), hot slot
      chapter: 'technique', short: 'GET/PUT O(1)',
      title: 'Every access is O(1) by exact key',
      body: [
        `Access is a single <b>hash lookup</b>. <code>GET user:42:cart</code> hashes the key, jumps straight to the one slot that holds the value, and returns it — <span class="term">O(1)</span>, independent of how many billions of keys the store holds. <code>PUT</code> is the same: hash, write the slot. No scan, no index traversal, no comparison against other keys.`,
        `This is why key-value stores anchor the latency floor of a system: a GET is a dictionary lookup plus a network hop, measured in a handful of microseconds to a low millisecond. But the power is also the limit — you can reach a value <em>only</em> by its exact key. There is no "find all carts over $100"; there is only "give me <code>user:42:cart</code>."`,
      ],
      callout: { kind: 'tip', text: 'GET and PUT hash the key and land on one slot. O(1) at any scale — but only the exact key gets you there.' },
      aside: [
        { kind: 'practice', text: `<code>GET user:42:cart</code> is one hash lookup plus a network hop — microseconds to low-milliseconds, flat whether the store holds a thousand keys or a billion. Redis benchmarks routinely show six-figure ops/sec per node on exactly this.` },
        { kind: 'gotcha', text: `O(1) is per-key; it says nothing about operations touching many keys. Redis <code>KEYS *</code> scans the entire keyspace and blocks the single-threaded server — use <code>SCAN</code>, and better, never rely on finding keys by pattern at all.` },
      ],
      changes: ['+ GET user:42:cart → one hash lookup', '~ O(1), independent of store size', '! reachable only by the exact key'],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 1 },
      scene: { view: 'get', note: 'GET user:42:cart hashes straight to one slot — an O(1) hit — with no scan over the other keys.' },
    },
    { // 2 TECHNIQUE — designing the key (composite key encodes access)
      chapter: 'technique', short: 'Design the key',
      title: 'The key is the whole design',
      body: [
        `Since the only way in is the key, <b>key design is the entire data model</b>. A well-chosen <span class="term">composite key</span> encodes the access pattern directly in its structure: <code>user:42:cart</code> says "the cart belonging to user 42"; <code>session:abc123</code>, <code>feature_flag:dark_mode</code>, <code>counter:page:home:views</code>. The colon-delimited namespace turns the flat key-space into a readable, collision-free scheme.`,
        `You design the key so that at the moment the app needs a value, it can <b>construct the exact key</b> from what it already has in hand — a user id, a session token, a flag name. If the app knows the user id and wants their cart, <code>user:{id}:cart</code> is reachable with zero lookups. The key <em>is</em> the query, pre-answered by naming convention.`,
      ],
      callout: { kind: 'insight', text: 'A composite key encodes the access pattern. Design keys the app can construct from data it already holds, and every read is a direct hit.' },
      aside: [
        { kind: 'practice', text: `The colon-namespace convention is a Redis idiom: <code>user:42:cart</code>, <code>session:abc123</code>, <code>counter:page:home:views</code>. The app constructs the exact key from data it already holds, so the read is a direct hit with zero lookups.` },
        { kind: 'tryit', text: `Write the key for your access pattern before anything else — <code>order:{orderId}:lines</code> for "the lines of an order". If you can build the key from what the request already carries, the design works; if you can't, you need a different key.` },
      ],
      changes: ['+ composite key: user:{id}:cart', '+ namespaces: session:, flag:, counter:', '~ the key is the query, pre-answered'],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 4 },
      scene: { view: 'keydesign', note: 'Composite keys encode the access pattern — user:42:cart, session:abc, counter:views — constructed from data the app holds.' },
    },
    { // 3 TECHNIQUE — hash vs ordered key-space
      chapter: 'technique', short: 'Hash or ordered',
      title: 'Hash or ordered: can you range over keys?',
      body: [
        `"Only the exact key" is true of a <b>hash</b> key-value store — Redis Cluster (keys hashed into 16,384 slots), Memcached, a DynamoDB partition key. Hashing scatters neighbouring keys on purpose, so <code>order:42:2024-05-28</code> and <code>order:42:2024-06-03</code> land in unrelated places and there is no way to ask for "everything between them".`,
        `An <b>ordered</b> key-value store keeps keys sorted by their bytes — etcd, FoundationDB, RocksDB/LevelDB, and the row keys of Bigtable and HBase. A lookup costs a tree or LSM search rather than one hash, but you gain <span class="term">range scans</span>: every key with the prefix <code>order:42:</code> sits in one contiguous run, in key order. Now the key design can encode a <em>range</em> access pattern: "user 42's orders, newest first" is a prefix scan, read in reverse.`,
        `Because ordering is by bytes, make it match the order you mean: <b>zero-pad</b> numbers (<code>00042</code>, or <code>10</code> sorts before <code>9</code>) and use ISO-8601 dates (<code>2024-06-03</code>). And remember the cost from <em>Hot Keys</em>: in a range-partitioned store a key that <b>starts</b> with a timestamp or sequence sends every new write to the last range. Lead with something that spreads (<code>order:42:</code>), put the time after it.`,
      ],
      callout: { kind: 'insight', text: 'Hash KV: exact key, O(1), neighbours scattered. Ordered KV: sorted keys, so a key prefix is a range query. Design keys for whichever you have.' },
      aside: [
        { kind: 'practice', text: `Range reads by store: <code>etcdctl get order:42: --prefix</code>; FoundationDB <code>getRange</code>; a RocksDB iterator <code>Seek("order:42:")</code>; an HBase/Bigtable scan with start and stop row. In a hash store you get ordering only <em>inside</em> one key: a Redis sorted set (<code>ZADD orders:42 &lt;ts&gt; o1001</code>, then <code>ZRANGE orders:42 … BYSCORE</code>) or a DynamoDB sort key within one partition.` },
        { kind: 'gotcha', text: `Lexicographic order is byte order: a scan for the prefix <code>order:42</code> (no trailing delimiter) also returns <code>order:420:…</code> and <code>order:4217:…</code>. Always end the prefix with the delimiter (<code>order:42:</code>), and use fixed-width ids (<code>order:00042:</code>) if you also want users to sort numerically.` },
      ],
      changes: ['~ hash KV: exact key only, neighbours scattered', '+ ordered KV: prefix order:42: = one range scan', '! zero-pad numbers, ISO dates; no leading timestamp'],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 5 },
      beats: [
        { say: 'In a hash store each key is placed by hash(key): user 42\'s two orders land far apart.', show: ['HASH KV', 'placed by hash(key)'], para: 0,
          fx: [{ pulse: ['#h-0', '#h-2'] }, { draw: ['#h-0', '#h-2'], tone: 'bad', at: 600 }] },
        { say: 'So "user 42\'s orders between two dates" cannot be asked. Only an exact key gets in.', show: ['placed by hash(key)', 'exact key only'], para: 0,
          fx: [{ tag: ['placed by hash(key)', 'no range'], tone: 'bad' }, { pulse: 'exact key only', at: 400 }] },
        { say: 'An ordered store keeps keys sorted by their bytes: all order:42: keys are adjacent.', show: ['ORDERED KV', 'sorted by key bytes'], para: 1,
          fx: [{ sweep: ['#o-0', '#o-1', '#o-2', '#o-3'], each: 320 }] },
        { say: 'A prefix becomes a range scan: one contiguous run, already in date order.', show: ['sorted by key bytes', 'range scan'], para: 1,
          fx: [{ fly: ['range scan', '#o-0'], kind: 'read', label: 'order:42:', side: 'up', stay: false }, { sweep: ['#o-0', '#o-1', '#o-2'], each: 300, at: 800 }, { pulse: '#o-3', tone: 'warn', at: 1800 }, { tag: ['range scan', 'stops at order:43'], tone: 'info', below: true, at: 1800 }] },
        { say: 'Sorting is by bytes, so zero-pad numbers and use ISO dates to make byte order the order you mean.', show: ['zero-pad numbers', 'sorted by key bytes'], para: 2,
          fx: [{ pulse: 'zero-pad numbers' }] },
      ],
      scene: { view: 'ordered', note: 'A hash store scatters user 42\'s orders by hash(key); an ordered store keeps order:42: keys adjacent, so a prefix is a range scan.' },
    },
    { // 4 TRADEOFF — the value is opaque
      chapter: 'tradeoff', short: 'Opaque value',
      title: 'You cannot query inside the value',
      body: [
        `The hard limit is the mirror of the strength: the value is <b>opaque</b>, so the store offers <span class="term">no secondary access</span>. You cannot filter by a field inside the value, you cannot range-scan, you cannot join, you cannot ask "which sessions belong to user 42" unless you designed a key that answers it. Every question the value's contents could support is invisible to the database.`,
        `This forces two disciplines. First, <b>serialize the whole aggregate</b> as the value — if the app reads a cart, store the entire cart as one value, because you cannot fetch just one line. Second, if you need a second way to find data — by a field, not the key — you must <em>build it yourself</em>: maintain a second key (an index key) that maps the alternate lookup to the primary key, updated on every write.`,
      ],
      callout: { kind: 'warn', text: 'No server-side filtering, scanning or joining. A second access path is a second key you maintain by hand — or it does not exist.' },
      aside: [
        { kind: 'practice', text: `A secondary lookup is a second key you maintain by hand: to find "sessions for user 42", keep <code>user:42:sessions</code> → a Redis <span class="term">Set</span> of session ids, updated on every session write. The store won't build that index for you.` },
        { kind: 'gotcha', text: `Every hand-built index key is a consistency burden — forget to update it on one write path and it silently diverges from the primary data. It is exactly the drift problem denormalization warns about, now on the read path.` },
      ],
      changes: ['! no filter / scan / join over the value', '~ serialize the whole aggregate as the value', '! alternate lookups need a hand-built index key'],
      metrics: { latency: 1, requests: 2, hitRate: 100, accessPatterns: 1 },
      scene: { view: 'opaque', note: 'The value is an opaque blob: the store cannot filter, scan or join inside it — only the exact key reaches it.' },
    },
    { // 5 TECHNIQUE — conditional writes and TTL
      chapter: 'technique', short: 'CAS & TTL',
      title: 'Conditional writes and keys that expire',
      body: [
        `A plain <code>GET</code> then <code>PUT</code> is a race: two clients read <code>stock:A1 = 5</code>, both write <code>4</code>, and one sale vanishes. Key-value stores answer with <span class="term">compare-and-set</span>: a write that applies only if the key is in the state you expect. Redis has <code>SET key val NX</code> (only if absent) and optimistic <code>WATCH key</code> … <code>MULTI</code> … <code>EXEC</code>, which aborts (returns nil) if the watched key changed; DynamoDB has <code>ConditionExpression</code>; etcd compares a key's <code>mod_revision</code> inside a <code>Txn</code>. The loser fails cleanly, re-reads and retries.`,
        `The other key-value modeling tool is <span class="term">TTL</span>: a key that deletes itself. Sessions are <code>SET session:abc123 … EX 1800</code>, gone 30 minutes after the last write unless the app extends it (<code>EXPIRE</code>). An <b>idempotency key</b> combines both: <code>SET idem:req-7f3 &lt;result&gt; NX EX 86400</code> claims the request id once; a retry finds the key, returns the stored result and does not repeat the work; a day later the key expires on its own. Same for locks: <code>SET lock:job7 &lt;owner&gt; NX PX 30000</code> frees itself if the holder dies.`,
      ],
      callout: { kind: 'tip', text: 'Conditional writes (absent / unchanged) stop lost updates; TTL lets sessions, locks and idempotency keys clean themselves up.' },
      aside: [
        { kind: 'practice', text: `Expiry is engine-specific. Redis never returns an expired key (it checks on access and also samples keys in the background). <span class="term">DynamoDB</span> TTL is an epoch-seconds attribute; deletion is a background process that can lag (AWS says typically within a few days), and until then the item still appears in reads, so filter <code>expires_at &gt; :now</code> on read.` },
        { kind: 'gotcha', text: `A lock with a TTL can expire while its holder is still working (a long GC pause), and a second client then takes it. If the protected write matters, make the write itself conditional — on a fencing token or a version — rather than trusting the lock alone.` },
      ],
      changes: ['+ SET NX · WATCH/MULTI/EXEC · ConditionExpression · etcd mod_revision', '+ TTL: sessions EX 1800, idempotency keys NX EX 86400', '! a lock\'s TTL can lapse mid-work'],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 4 },
      beats: [
        { say: 'Two clients both read stock:A1 = 5 at revision 41 and both want to write 4.', show: ['compare-and-set', 'A: set 4', 'B: set 4'], para: 0,
          fx: [{ fly: ['#stock', 'A: set 4'], kind: 'read', label: '5', side: 'down', stay: false }, { fly: ['#stock', 'B: set 4'], kind: 'read', label: '5', side: 'down', at: 300, stay: false }] },
        { say: 'A writes first, conditioned on revision 41. It matches: stock is 4, revision 42.', show: ['compare-and-set', 'A: set 4'], para: 0,
          fx: [{ fly: ['A: set 4', '#stock'], kind: 'write', label: 'if 41', side: 'up', stay: false }, { relabel: ['#stock', 'stock:A1 = 4 · rev 42'], at: 900 }] },
        { say: 'B\'s write also says "if revision 41". It no longer matches, so it fails instead of overwriting.', show: ['compare-and-set', 'B: set 4'], para: 0,
          fx: [{ fly: ['B: set 4', '#stock'], kind: 'bad', label: 'if 41', side: 'up', stay: false }, { cross: 'B: set 4', at: 900 }, { tag: ['B: set 4', 're-read, retry'], tone: 'warn', below: true, at: 1000 }] },
        { say: 'Every store spells it differently: SET NX, WATCH/MULTI/EXEC, ConditionExpression, an etcd Txn.', show: ['conditional writes'], para: 0,
          fx: [{ sweep: ['#cw-nx', '#cw-watch', '#cw-ddb', '#cw-etcd'], each: 380 }] },
        { say: 'A session key carries a TTL: EX 1800 deletes it after 30 minutes unless it is refreshed.', show: ['expiring keys (TTL)', 'Redis: an expired key'], para: 1,
          fx: [{ pulse: '#ttl-s' }, { ghost: '#ttl-s', at: 900 }] },
        { say: 'An idempotency key is NX plus a TTL: claimed once, retries see it, and it expires after a day.', show: ['expiring keys (TTL)', 'DynamoDB TTL'], para: 1,
          fx: [{ pulse: '#ttl-i', tone: 'good' }, { tag: ['expiring keys (TTL)', 'retry → stored result'], tone: 'good', below: true, at: 500 }] },
      ],
      scene: { view: 'cas', note: 'Compare-and-set across Redis, DynamoDB and etcd, plus TTL keys for sessions and idempotency: write only if unchanged, expire on your own.' },
    },
    { // 6 TRADEOFF — use cases + limits
      chapter: 'tradeoff', short: 'Where it fits',
      title: 'Caches, sessions, counters, flags',
      body: [
        `Key-value modeling shines wherever access is naturally <b>by a single known key</b> and the value is a self-contained blob. The canonical fits: a <span class="term">cache</span> (<code>page:home → rendered HTML</code>), a <span class="term">session</span> store (<code>session:{token} → user state</code>), <b>counters</b> (<code>INCR counter:views</code>), and <b>feature flags</b> (<code>flag:dark_mode → on</code>). Each is read and written by an exact key, needs microsecond latency, and never needs a query over the contents.`,
        `It is the <em>wrong</em> tool the moment you need to ask questions the key cannot answer — "all orders placed last week", "users sorted by spend", anything ad-hoc or analytical. That is a job for a document, wide-column, or relational store. Key-value is a scalpel: unbeatable for direct-key access, useless for exploration.`,
      ],
      callout: { kind: 'tip', text: 'Reach for key-value when access is by one known key and you need raw speed. Reach past it the moment you need to query the contents.' },
      aside: [
        { kind: 'practice', text: `Each canonical fit has a native Redis feature: caches with <code>SET key val EX 3600</code> (TTL expiry), sessions, atomic counters via <code>INCR counter:views</code>, and feature flags. All are exact-key access needing raw speed and no query over contents.` },
        { kind: 'gotcha', text: `The moment you need "all orders last week" or "users by spend", key-value is the wrong tool — there's no index to answer it. Reach for a document, wide-column, or relational store for anything ad-hoc or analytical.` },
      ],
      changes: ['+ caches, sessions, counters, feature flags', '! unfit for ad-hoc or analytical queries'],
      metrics: { latency: 1, requests: 1, hitRate: 98, accessPatterns: 4 },
      scene: { view: 'usecases', note: 'The canonical key-value fits: cache, session, counter and feature-flag keys — each read by one exact key at microsecond latency.' },
    },
    { // 7 RECAP
      chapter: 'recap', short: 'Key is the model',
      title: 'Design the key, serialize the value',
      body: [
        `Key-value modeling strips NoSQL to its core: a dictionary of opaque values, reached in <b>O(1)</b> by exact key and nothing else. There is no query over the value, no secondary access, no join — only <code>GET</code> and <code>PUT</code> by a key you must be able to construct (or, in an ordered store, a range over a key prefix). Correctness comes from <b>conditional writes</b> (<code>SET NX</code>, <code>WATCH</code>, condition expressions, revisions) and lifecycle from <b>TTLs</b>. The entire data model lives in two decisions: the shape of the <b>key</b> and the shape of the <b>value</b>.`,
        `Design the <span class="term">key</span> to encode the access pattern as a composite namespace the app can build from data it holds; serialize the whole <span class="term">aggregate</span> as the value so every read is a single hit. It is query-first design in its purest form — the access pattern is literally the key — and it is why key-value stores sit at the fast, simple foundation of nearly every large system.`,
      ],
      callout: { kind: 'insight', text: 'Key-value is query-first stripped bare: the key is the query. Design the key to the access pattern, store the aggregate as the value.' },
      aside: [
        { kind: 'practice', text: `Even large systems lean on this: DynamoDB single-table design is key-value modeling with a composite key, and Redis fronts countless databases as the fast path. The access pattern <em>is</em> the key — query-first design stripped bare.` },
        { kind: 'tryit', text: `Reduce any cache design to two lines: the key template the app can construct, and the serialized aggregate stored under it. If both fit on a line and need no scan, key-value is the right foundation.` },
      ],
      metrics: { latency: 1, requests: 1, hitRate: 100, accessPatterns: 4 },
      scene: { view: 'recap', note: 'Composite keys encoding the access pattern, each returning a whole serialized aggregate in one O(1) hit.' },
    },
  ],
};
