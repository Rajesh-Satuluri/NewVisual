/* content/materialized-aggregates.js — "Materialized Aggregates", as DATA.
   NoSQL has no GROUP BY / aggregate-on-read at scale, so you PRE-COMPUTE and STORE
   aggregates and maintain them ON WRITE. Its scene lives on the NoSQL canvas: a
   partition full of raw events versus one maintained counter item, O(1) on read. */

import { fmt } from '../db/learn-cards.js';

export const materializedAggregatesLesson = {
  id: 'materialized-aggregates',
  title: 'Materialized Aggregates',
  group: 'NoSQL & Access-Pattern Modeling',
  summary: 'NoSQL has no GROUP BY you can run over a whole partition at read time, so you pre-compute totals and keep them in a counter or summary item, updated on every write. The read becomes O(1) at the price of write-time work and the risk of drift; a viral counter needs sharding, and retries need idempotent increments.',
  minutes: 10,
  level: 'intermediate',
  metrics: ['itemsRead', 'requests', 'writeAmp', 'staleness'],
  legend: [],
  goals: [
    { text: 'A common read wants a total — a count, a sum, a "top N"', step: 0 },
    { text: 'There is no aggregate-on-read at scale: COUNT(*) would scan the partition', step: 1 },
    { text: 'Pre-compute the aggregate and update it incrementally on every write', step: 2 },
    { text: 'The read is now a single O(1) lookup of the maintained counter', step: 3 },
    { text: 'The counter can drift from the truth — atomicity and reconciliation', step: 4 },
    { text: 'A viral counter is a hot key: shard it N ways, sum the shards on read', step: 5 },
    { text: 'Make increments idempotent: a conditional like item gates the +1', step: 6 },
    { text: 'Materialize the aggregate the reads need; pay the cost on write', step: 7 },
  ],

  check: {
    q: `A like is stored as a LIKE item plus <code>ADD likes_count :1</code> on <code>POST#9 / META</code>. A client times out and retries, but its first attempt had actually succeeded. Which change to the write path stops the double count?`,
    answer: 2,
    options: [
      { text: `Make the counter update an atomic ADD rather than a read-then-write.`, why: `It already is atomic. Atomicity prevents concurrent likes from clobbering each other; it can’t tell that a retry repeats the same like.` },
      { text: `Shard the counter across <code>POST#9#0</code> … <code>POST#9#9</code> to spread the writes.`, why: `Sharding spreads the write load of a viral post. A retried +1 still lands, just on a different shard.` },
      { text: `Put the like item with <code>attribute_not_exists</code>, ADD in the same transaction.`, why: `Right. The like item becomes the idempotency key: a retry finds it, the condition fails, the transaction is cancelled and the counter is untouched.` },
      { text: `Read <code>likes_count</code> first and skip the ADD if it has already gone up.`, why: `Someone else’s like may have raised it, and read-then-decide races with every concurrent writer.` },
    ],
  },

  steps: [
    { // 0 SETUP
      chapter: 'setup', short: 'The read wants a total',
      title: 'The read wants a total',
      body: [
        `Half the queries an application runs are not "fetch this record" but "how many?" — the <span class="term">like count</span> on a post, the number of items in a cart, a running total of revenue, the top-ten trending tags. Each of these is an <b>aggregate</b>: one number computed from many underlying rows.`,
        `Here the access pattern is dead simple to state — <code>show the like count for post#9</code> — and it is read constantly, on every render of the feed. The raw truth lives as one <code>LIKE</code> item per user who liked the post, piling up in the post's partition. The question is how the read gets a single number out of that pile.`,
      ],
      callout: { kind: 'insight', text: 'Many of your hottest reads are aggregates — a count or a sum over many items — not single-record lookups. Model them deliberately.' },
      aside: [
        { kind: 'practice', text: `These "how many" reads are often the hottest in the system — a like count renders on every feed card. The raw truth is one <code>LIKE</code> item per user in the post's partition; the question is how a render gets one number without touching them all.` },
        { kind: 'gotcha', text: `The instinct to compute it on read is exactly the trap at scale — a count that's cheap for a 9-like post is ruinous for a 9-million-like one, and the same code path serves both.` },
      ],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 1, staleness: 0 },
      scene: { view: 'want-total', note: 'The feed render asks for one number — the like count on post#9 — backed by one LIKE item per user.' },
    },
    { // 1 PROBLEM
      chapter: 'problem', short: 'No aggregate-on-read',
      title: 'No GROUP BY over a hot partition',
      body: [
        `In SQL you would write <code>SELECT COUNT(*) FROM likes WHERE post_id = 9</code> and let the engine scan. A document or wide-column store at scale offers <b>no aggregate-on-read operator</b> you can afford here: to answer the count it must <b>read every LIKE item in the partition</b> and tally them in the application.`,
        `For a viral post that is millions of items read, and consumed read capacity, for every single feed render — a per-request cost that grows without bound as the post gets more popular. The one thing you must never do on the hot read path is scan an unbounded partition. The aggregate-on-read does not scale, so it cannot live on the read.`,
      ],
      callout: { kind: 'warn', text: 'Counting items at read time scans the whole partition. On a viral post that is millions of reads for one number, on every render.' },
      aside: [
        { kind: 'practice', text: `SQL's <code>SELECT COUNT(*) FROM likes WHERE post_id=9</code> lets the engine scan; DynamoDB and Cassandra have no affordable read-time equivalent — a <code>Query</code> must read <b>every</b> LIKE item in the partition and tally in the app, burning read capacity per render.` },
        { kind: 'gotcha', text: `On a viral post that's millions of items read for one number, on every single render — an unbounded per-request cost. Scanning an unbounded partition on the hot read path is the one thing never to do.` },
      ],
      changes: ['~ COUNT(*) must scan every LIKE item', '! read cost grows with popularity, unbounded'],
      metrics: { itemsRead: 9, requests: 1, writeAmp: 1, staleness: 0 },
      scene: { view: 'scanproblem', note: 'Answering the count by scanning every LIKE item in the partition — unbounded read cost on every render.' },
    },
    { // 2 TECHNIQUE
      chapter: 'technique', short: 'Maintain it on write',
      title: 'Pre-compute, then update on write',
      body: [
        `Move the work to write time. Keep a single <span class="term">summary item</span> — <code>PK=POST#9, SK=META</code> with a <code>likes_count</code> attribute — and treat it as a <b>materialized aggregate</b>: the NoSQL equivalent of a materialized view. When a like arrives you do two things in the same write path: store the raw <code>LIKE</code> item <em>and</em> <b>increment the counter</b>.`,
        `The increment is incremental, not recomputed: <code>likes_count += 1</code>, never "re-scan and re-total". Each write now does a little more work — that is the <span class="term">write amplification</span> you are buying — but the number is always sitting there, finished, waiting for the read. You pay once per event instead of once per render.`,
      ],
      callout: { kind: 'tip', text: 'Maintain the aggregate incrementally on write: +1 per event. Never recompute from scratch — that just moves the scan.' },
      aside: [
        { kind: 'practice', text: `Keep a summary item — <code>PK=POST#9, SK=META</code> with a <code>likes_count</code> attribute — and on each like do two writes: store the raw <code>LIKE</code> item and <code>likes_count += 1</code>. It's a <span class="term">materialized view</span> maintained by the application, not the engine.` },
        { kind: 'gotcha', text: `Increment incrementally, never recompute — "re-scan and re-total on each like" just moves the unbounded scan from read time to write time and makes it worse, since writes now also grow with popularity.` },
      ],
      changes: ['+ summary item POST#9 / META { likes_count }', '~ each like also does likes_count += 1'],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 2, staleness: 0 },
      scene: { view: 'maintain', note: 'A new like writes the raw LIKE item and atomically increments the maintained likes_count on the summary item.' },
    },
    { // 3 TECHNIQUE
      chapter: 'technique', short: 'O(1) read',
      title: 'The read is now one lookup',
      body: [
        `With the aggregate materialized, the read collapses to a <b>single key lookup</b>: <code>GET POST#9 / META</code> returns <code>likes_count</code> directly. No scan, no tally, no partition fan-out — one item read, constant time, no matter whether the post has nine likes or nine million.`,
        `This is the same inversion single-table design makes for joins, applied to aggregation: the expensive work happens once per write, so every read is O(1). A feed rendering a thousand posts does a thousand point reads, each cheap and predictable, rather than a thousand unbounded scans.`,
      ],
      callout: { kind: 'insight', text: 'The materialized counter turns an O(n) partition scan into an O(1) point read — constant cost regardless of popularity.' },
      aside: [
        { kind: 'practice', text: `The read collapses to one point lookup — <code>GetItem POST#9 / META</code> returns <code>likes_count</code> directly. Constant time whether the post has nine likes or nine million; a feed of a thousand posts is a thousand cheap point reads, not a thousand scans.` },
        { kind: 'tryit', text: `Compare the two on paper: a scan read is O(n) in the partition's size, the materialized read is O(1). Plot both against "likes per post" and the crossover is immediate — the counter wins the instant a post is popular at all.` },
      ],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 2, staleness: 0 },
      scene: { view: 'fastread', note: 'The feed reads likes_count with one point lookup of the summary item — O(1), independent of how many likes exist.' },
    },
    { // 4 TRADEOFF
      chapter: 'tradeoff', short: 'Drift & consistency',
      title: 'The counter can drift from the truth',
      body: [
        `The maintained number is a <em>derived copy</em>, and any copy can fall out of sync. A write that stores the <code>LIKE</code> item but fails before the increment, two concurrent likes that both read-modify-write the same counter, a retry that double-counts — each leaves <code>likes_count</code> <b>drifting</b> from the real number of LIKE items.`,
        `The defences are two. First, make the increment <b>atomic</b> — a native <code>ADD</code>/counter update, not a read-then-write — so concurrent events can't clobber each other. Second, accept that drift still creeps in and run <b>periodic reconciliation</b>: a background job that re-counts the ground-truth items and heals the summary. You are trading exactness-on-read for speed, and buying back correctness in the background.`,
      ],
      callout: { kind: 'warn', text: 'A materialized aggregate is a copy that can drift. Use atomic increments against races, and reconcile periodically against the raw items.' },
      aside: [
        { kind: 'practice', text: `Use an atomic counter, not read-then-write: DynamoDB's <code>UpdateItem</code> with <code>ADD likes_count :one</code>, or Cassandra's <code>counter</code> column type, so two concurrent likes can't clobber each other into a lost update.` },
        { kind: 'gotcha', text: `Atomicity stops races but not <em>all</em> drift — a write that stores the LIKE but dies before the increment, or a retried request that double-counts, still skews the number. You need periodic <b>reconciliation</b> that re-counts the raw items and heals the counter.` },
      ],
      changes: ['! non-atomic increment → lost updates under concurrency', '~ reconcile: re-count raw items to heal the counter'],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 2, staleness: 3 },
      scene: { view: 'drift', note: 'The counter says 7 but the raw items total 9 — drift from a lost update, healed by periodic reconciliation.' },
    },
    { // 5 TRADEOFF (the counter is a hot key → sharded counters)
      chapter: 'tradeoff', short: 'Sharded counters',
      title: 'A viral counter is itself a hot key',
      body: [
        `Materializing the count fixed the read, but look at the write side of a viral post: <b>every</b> like now updates the same item, <code>POST#9 / META</code>. One item lives in one partition, and one partition has a fixed write ceiling — in <span class="term">DynamoDB</span> about <b>1,000 write units per second</b>. At 50,000 likes a second the counter is the hottest key in the system, and the extra writes are throttled.`,
        `The fix is the one from <em>Hot Keys &amp; Write Sharding</em>, applied to a counter: a <span class="term">sharded counter</span>. Split the one counter into <b>N sub-counters</b> under different partition keys, <code>POST#9#0 … POST#9#N-1</code>. Each like adds 1 to a <b>random</b> shard, so the write load is divided by N. The read pays instead: it fetches all N shards (one <code>BatchGetItem</code>) and sums them.`,
        `Choose N from the peak write rate, not by habit: just enough shards that each stays well under a partition's limit. Larger N only makes every read fetch more items. Many teams shard only the counters that are actually hot, or <b>coalesce</b> increments — buffer likes for a second and write <code>ADD likes_count :k</code> once.`,
      ],
      callout: { kind: 'warn', text: 'The aggregate you created to avoid a hot read is a hot write. Shard it N ways: writes ÷ N, reads × N.' },
      aside: [
        { kind: 'practice', text: `Write: <code>UpdateItem Key={PK:"POST#9#"+rand(N), SK:"COUNT"} UpdateExpression="ADD likes :one"</code>. Read: <code>BatchGetItem</code> on the N keys (up to 100 per call) and sum in the app. Cache the sum for a second or two and the read side stays cheap too.` },
        { kind: 'gotcha', text: `The shards must differ in the <b>partition</b> key. <code>PK=POST#9, SK=COUNT#0…#N-1</code> keeps all shards in one item collection on the same partition, which spreads nothing. DynamoDB's adaptive capacity helps uneven load across partitions, but it cannot push a single item past one partition's throughput.` },
      ],
      changes: ['! one counter item = one partition = write ceiling', '+ N sub-counters POST#9#0 … #N-1, random shard per write', '~ read = fetch N shards and sum'],
      metrics: { itemsRead: 4, requests: 1, writeAmp: 2, staleness: 0 },
      calc: {
        title: 'Sizing a sharded counter',
        intro: `Assumes each <code>ADD</code> on a small item costs 1 write unit and one partition absorbs about <b>1,000</b> of them per second (DynamoDB's per-partition limit).`,
        inputs: [
          { id: 'rate', label: 'Likes per second at peak', min: 10, max: 200000, value: 50000, log: true, step: 1 },
          { id: 'n', label: 'Shards N', min: 1, max: 200, value: 100, step: 1 },
        ],
        outputs: [
          { label: 'Writes per shard', value: v => v.rate / v.n, fmt: n => `${fmt.int(n)} /s`, tone: n => n > 1000 ? 'bad' : n > 700 ? 'warn' : 'good', hint: 'must stay under ~1,000/s' },
          { label: 'Fewest shards that fit', value: v => Math.max(1, Math.ceil(v.rate / 1000)), fmt: fmt.int, hint: 'ceil(rate ÷ 1,000)' },
          { label: 'Items read per count', value: v => v.n, fmt: fmt.int, tone: n => n > 100 ? 'warn' : null, hint: 'BatchGetItem: up to 100 keys a call' },
        ],
        bars: {
          title: 'Write load on the hottest partition',
          log: true, fmt: n => `${fmt.int(n)} /s`,
          items: v => [
            { label: 'one counter, no shards', value: v.rate, tone: v.rate > 1000 ? 'bad' : 'good' },
            { label: `each of ${fmt.int(v.n)} shards`, value: v.rate / v.n, tone: v.rate / v.n > 1000 ? 'bad' : 'good' },
            { label: 'partition write limit', value: 1000, tone: 'warn' },
          ],
        },
        note: v => {
          const per = v.rate / v.n, need = Math.max(1, Math.ceil(v.rate / 1000));
          return per > 1000
            ? `At <b>${fmt.int(v.rate)}</b> likes/s, ${fmt.int(v.n)} shards still put <b>${fmt.int(per)}/s</b> on each: throttled. You need at least <b>${fmt.int(need)}</b>.`
            : `<b>${fmt.int(v.n)}</b> shards carry <b>${fmt.int(per)}/s</b> each, within the limit (headroom matters: traffic is never perfectly even); every read of the count now fetches ${fmt.int(v.n)} items.`;
        },
      },
      beats: [
        { say: 'A viral post: 50,000 likes a second, all adding to one counter item.', show: ['viral post', 'POST#9 / META'], para: 0,
          fx: [{ fly: ['viral post', '#one-row'], kind: 'write', label: '+1', side: 'down', stay: false }, { fly: ['viral post', '#one-row'], kind: 'write', label: '+1', side: 'down', at: 350, stay: false }, { fly: ['viral post', '#one-row'], kind: 'write', label: '+1', side: 'down', at: 700, stay: false }] },
        { say: 'One item lives in one partition, capped near 1,000 writes a second. The counter is now the hot key.', show: ['POST#9 / META', 'one key = one partition'], para: 0,
          fx: [{ pulse: '#one-row', tone: 'bad' }, { tag: ['POST#9 / META', 'throttled'], tone: 'bad', below: true, at: 500 }] },
        { say: 'Split it into N sub-counters with different partition keys: POST#9#0 to POST#9#3.', show: ['POST#9 / META', 'POST#9#0', 'POST#9#1', 'POST#9#2', 'POST#9#3', 'split ×N'], para: 1,
          fx: [{ split: 'POST#9 / META' }, { sweep: ['POST#9#0', 'POST#9#1', 'POST#9#2', 'POST#9#3'], each: 300, at: 500 }] },
        { say: 'Each like adds 1 to a random shard, so the write load is divided by N.', show: ['viral post', 'POST#9#0', 'POST#9#1', 'POST#9#2', 'POST#9#3'], para: 1,
          fx: [{ fly: ['viral post', '#sh-1'], kind: 'write', label: '+1', stay: false }, { fly: ['viral post', '#sh-2'], kind: 'write', label: '+1', side: 'down', at: 400, stay: false }, { fly: ['viral post', '#sh-3'], kind: 'write', label: '+1', side: 'down', at: 800, stay: false }] },
        { say: 'The read pays instead: fetch all N shards and sum them. 3 + 2 + 2 + 2 = 9.', show: ['POST#9#0', 'POST#9#1', 'POST#9#2', 'POST#9#3', 'read: get all N'], para: 1,
          fx: [{ sweep: ['#sh-0', '#sh-1', '#sh-2', '#sh-3'], each: 320 }, { pulse: 'read: get all N', tone: 'good', at: 1300 }] },
        { say: 'Pick N from the peak write rate: enough to stay under the limit, no more, since every read fetches N.', show: [], para: 2,
          fx: [{ tag: ['read: get all N', 'reads × N'], tone: 'warn', below: true }] },
      ],
      scene: { view: 'sharded', note: 'One hot counter item split into N sub-counters under different partition keys: writes go to a random shard, reads sum all N.' },
    },
    { // 6 TECHNIQUE (idempotent increments)
      chapter: 'technique', short: 'Count once',
      title: 'A retried like must not count twice',
      body: [
        `Networks time out. A client that sent a like and never heard back will <b>retry</b>, and if the first attempt actually succeeded, a bare <code>ADD likes_count :1</code> runs twice: the count is now wrong, and atomic increments do nothing to stop it. Increments are not <span class="term">idempotent</span>; the write path has to make them so.`,
        `Use the raw like item as the <b>idempotency key</b>. Write it as <code>PK=POST#9, SK=LIKE#user#88</code> with <code>ConditionExpression attribute_not_exists(PK)</code>, and put the counter <code>ADD</code> in the <b>same</b> <code>TransactWriteItems</code>. A new like makes the condition pass and both writes apply. A retry finds the item already there, the condition fails, the whole transaction is cancelled, and the counter is untouched. Unlike is the mirror: delete the like item with <code>attribute_exists(PK)</code> and <code>ADD -1</code> together.`,
        `The alternative is to stop incrementing on the request path at all: let the like items be the only truth and <b>recompute</b> the count asynchronously — a periodic job or stream consumer that re-counts the LIKE items and writes the total. That is naturally idempotent (a recount gives the same answer twice) at the price of a count that lags by seconds.`,
      ],
      callout: { kind: 'tip', text: 'Make the fact conditional and the increment ride on it: one transaction, the like item as the idempotency key. Or recount from the facts.' },
      aside: [
        { kind: 'practice', text: `<span class="term">DynamoDB</span>: <code>TransactWriteItems [ Put {PK:"POST#9", SK:"LIKE#user#88"} ConditionExpression="attribute_not_exists(PK)", Update {PK:"POST#9", SK:"META"} UpdateExpression="ADD likes_count :one" ]</code>. A duplicate fails with <code>TransactionCanceledException</code> (reason <code>ConditionalCheckFailed</code>); treat that as "already liked", not an error. With sharded counters the <code>Update</code> simply targets a random shard.` },
        { kind: 'gotcha', text: `Streams don't remove the problem: a Lambda reading DynamoDB Streams retries a failed batch, so a stream-driven <code>+1</code> can be applied twice. Either make the stream consumer recount (idempotent) or keep the conditional like item as the gate. The transaction also costs 2× the write units of the two plain writes.` },
      ],
      changes: ['! a retried ADD :1 double-counts', '+ Put LIKE#user#88 if attribute_not_exists + ADD, one transaction', '~ or recount LIKE items asynchronously'],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 2, staleness: 0 },
      beats: [
        { say: 'User 88 likes the post. The like item and the +1 go together in one TransactWriteItems.', show: ['TransactWriteItems'], para: 1,
          fx: [{ sweep: ['#tx-put', '#tx-if', '#tx-add'], each: 380 }] },
        { say: 'No LIKE#user#88 exists yet, so the condition passes: the like item is written …', show: ['TransactWriteItems', 'PK = POST#9'], para: 1,
          fx: [{ fly: ['#tx-put', '#lk-88'], kind: 'write', label: 'Put', stay: false }, { grow: '#lk-88', at: 900 }] },
        { say: '… and in the same transaction the counter goes from 8 to 9.', show: ['TransactWriteItems', 'POST#9 / META'], para: 1,
          fx: [{ fly: ['#tx-add', '#cnt'], kind: 'write', label: '+1', stay: false }, { relabel: ['#cnt', 'likes_count = 9'], at: 900 }] },
        { say: 'The response is lost and the client retries the same like. A bare ADD would make it 10.', show: ['client retry', 'POST#9 / META'], para: 0,
          fx: [{ pulse: 'client retry', tone: 'warn' }, { fly: ['client retry', '#lk-88'], kind: 'bad', label: 'like again', side: 'down', at: 400, stay: false }] },
        { say: 'LIKE#user#88 already exists, so the condition fails and the whole transaction is cancelled. Still 9.', show: ['client retry', 'PK = POST#9', 'POST#9 / META'], para: 1,
          fx: [{ cross: 'client retry' }, { pulse: '#lk-88', tone: 'bad' }, { tag: ['PK = POST#9', 'already liked'], tone: 'bad', below: true }, { tag: ['POST#9 / META', 'still 9'], tone: 'good', below: true, at: 600 }] },
        { say: 'Or skip the +1 entirely: recount the LIKE items asynchronously. A recount is idempotent by nature.', show: ['or: recount', 'PK = POST#9'], para: 2,
          fx: [{ sweep: ['#lk-11', '#lk-27', '#lk-88'], each: 300 }, { pulse: 'or: recount', tone: 'good', at: 1000 }] },
      ],
      scene: { view: 'idempotent', note: 'The like item, written only if it does not exist, gates the counter increment in one transaction: a retry changes nothing.' },
    },
    { // 7 RECAP
      chapter: 'recap', short: 'Materialize the total',
      title: 'Materialize the aggregate the reads need',
      body: [
        `When a hot read wants a total that would otherwise scan many items, don't compute it on the read — <b>materialize it</b>. Keep a counter or summary item beside the raw data and maintain it incrementally on every write: likes, running sums, rollups, "top N", cart totals. The read becomes a single O(1) lookup.`,
        `The ledger is explicit. You pay <span class="term">write amplification</span> (each event updates both the fact and its aggregate) and you take on <span class="term">staleness</span> risk (the copy can drift), which you manage with atomic increments and background reconciliation. Two production details finish the design: a counter on a viral item is itself a <b>hot key</b>, so shard it N ways and sum on read; and a retried event must not count twice, so gate the increment on a conditional write of the event item in one transaction. In NoSQL you precompute on write what SQL would GROUP BY on read — one more place where modeling means choosing where to pay.`,
      ],
      callout: { kind: 'insight', text: 'Precompute on write what SQL would aggregate on read. Pay in write amplification and reconciliation; collect in O(1) reads.' },
      aside: [
        { kind: 'practice', text: `This is the NoSQL mirror of a SQL materialized view: precompute on write what SQL would <code>GROUP BY</code> on read. The same move serves like counts, running sums, "top N" leaderboards (a Redis sorted set), and cart totals.` },
        { kind: 'gotcha', text: `The ledger is explicit and permanent — you pay <span class="term">write amplification</span> (two writes per event) and own <span class="term">staleness</span> risk forever. It's worth it only when reads of the aggregate vastly outnumber the writes that maintain it.` },
      ],
      metrics: { itemsRead: 1, requests: 1, writeAmp: 2, staleness: 1 },
      scene: { view: 'recap', note: 'Raw events plus one maintained summary item: the aggregate computed on write, served to every read in O(1).' },
    },
  ],
};
