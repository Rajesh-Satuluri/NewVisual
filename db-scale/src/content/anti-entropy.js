/* content/anti-entropy.js — the "Anti-Entropy" lesson, as DATA. Same shape as
   the other db-scale lessons: each step is { chapter, short, title, body[],
   callout, changes?, metrics, scene }. `scene` is a view-snapshot consumed by
   db/anti-entropy-scene.js. */

export const antiEntropyLesson = {
  id: 'anti-entropy',
  title: 'Anti-Entropy',
  group: 'Distributed Systems',
  summary: 'A background process that constantly compares replicas and reconciles their differences — so every key converges, not just the ones that happen to get read.',
  minutes: 8,
  level: 'intermediate',
  metrics: ['replicas', 'divergence', 'messages', 'conflicts'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why read-repair alone leaves cold data diverged', step: 0 },
    { text: 'Anti-entropy proactively syncs the whole dataset', step: 1 },
    { text: 'Merkle trees find differences cheaply', step: 2 },
    { text: 'Only the differing keys are shipped', step: 3 },
    { text: 'Background cost buys guaranteed convergence', step: 4 },
  ],

  check: {
    q: `Two replicas each hold 1 TB that is 99% identical, and their Merkle root hashes differ. What does the anti-entropy sync actually send over the network?`,
    answer: 0,
    options: [
      { text: `Hashes down the mismatched branches, then the keys under differing leaves`, why: `Right. Replicas descend only into subtrees whose hashes disagree, then exchange the keys beneath those leaves, so transfer scales with divergence, not dataset size.` },
      { text: `The full 1 TB, since unequal roots mean the datasets differ`, why: `Unequal roots only say “something differs somewhere”. The point of the tree is to locate where, instead of shipping everything.` },
      { text: `A hash for every key, compared one by one across the wire`, why: `That is the key-by-key comparison Merkle trees exist to avoid. Matching subtrees are skipped with a single hash.` },
      { text: `Exactly the changed rows and nothing else, pinpointed by hash`, why: `Resolution stops at the leaf: one changed key marks its whole leaf range as different, so every key in that range is compared.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'Cold data',
      title: 'Read-repair never touches cold data',
      body: [
        `Read-repair is <em>reactive</em>: it fixes a key only when a client reads it and the replicas disagree. That works beautifully for hot keys. But most of a database is <b>cold</b> — rarely or never read.`,
        `A replica that missed a write while it was down can stay <span class="term">diverged</span> for months, because nothing ever reads that key to trigger a repair. The longer it sits, the more a lost replica or a second failure turns stale data into <b>permanent</b> data loss.`,
      ],
      callout: { kind: 'warn', text: 'Read-repair only heals keys that get read. Cold, rarely-read data can stay inconsistent indefinitely — and a later failure can make that divergence permanent.' },
      aside: [
        { kind: 'practice', text: `Cassandra makes this operational: deletes are stored as <span class="term">tombstones</span> that are purged after <code>gc_grace_seconds</code> (default 864000, i.e. 10 days). If a down replica misses a delete and you don&apos;t repair before that window closes, the tombstone is gone and the <b>deleted data resurrects</b>.` },
        { kind: 'gotcha', text: `The danger compounds with time: every day a cold key stays diverged is another day a second failure can turn "one stale replica" into real data loss. Silence here isn&apos;t safety — it&apos;s an un-noticed liability accumulating.` },
      ],
      metrics: { replicas: 3, divergence: 34, messages: 0, conflicts: 6 },
      scene: { view: 'cold', note: 'Hot keys get repaired on read; cold keys drift and stay drifted.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'Background sync',
      title: 'Sweep every key in the background',
      body: [
        `<span class="term">Anti-entropy</span> is the <em>proactive</em> counterpart. A background task periodically walks <b>all</b> the data on a pair of replicas, compares it, and reconciles any differences — no client read required.`,
        `Now convergence no longer depends on traffic. Cold keys, hot keys, keys nobody has touched in a year — all of them get checked and healed on a schedule, driving the whole dataset toward a single agreed state.`,
      ],
      callout: { kind: 'insight', text: 'Anti-entropy proactively compares and reconciles entire datasets on a schedule, so every key converges — independent of whether anyone reads it.' },
      aside: [
        { kind: 'practice', text: `This is <code>nodetool repair</code> in Cassandra and <b>Active Anti-Entropy (AAE)</b> in Riak — a scheduled sweep that compares replicas and streams the differences, with no client read required. Convergence stops depending on whether traffic happens to touch a key.` },
        { kind: 'gotcha', text: `Because the sweep runs continuously in the background, it competes with live reads and writes for CPU, disk and network. Run it too hard and it starves real work — which is why teams schedule and throttle repairs rather than letting them run flat out.` },
      ],
      changes: ['+ background compare of all keys', '~ convergence no longer needs reads', '− divergence trends to zero'],
      metrics: { replicas: 3, divergence: 12, messages: 40, conflicts: 2 },
      scene: { view: 'sweep', note: 'A background sweep compares the full keyspace across replicas.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Merkle tree',
      title: 'Merkle trees make comparison cheap',
      body: [
        `Comparing two full datasets key-by-key would be ruinously expensive. Instead each replica builds a <span class="term">Merkle tree</span>: leaves hash ranges of keys, and every parent hashes its children. The single <b>root hash</b> summarises the entire dataset.`,
        `Two replicas first exchange just their root hashes. If the roots <b>match</b>, the datasets are identical — one comparison, done. If they differ, the replicas descend only into the child subtrees whose hashes disagree.`,
      ],
      callout: { kind: 'insight', text: 'A Merkle tree hashes the data into a tree. Equal roots mean equal data; unequal roots let replicas walk down only the branches that actually differ.' },
      aside: [
        { kind: 'practice', text: `This is straight from Amazon&apos;s Dynamo paper, and both Cassandra&apos;s repair and Riak&apos;s AAE build Merkle (hash) trees to find differences. It&apos;s the same structure Git and blockchains use to compare large states by exchanging only a handful of hashes.` },
        { kind: 'gotcha', text: `Resolution is bounded by leaf granularity: each leaf covers a <em>range</em> of keys, so a single changed key marks its whole leaf as different and forces that entire range to be compared. Finer trees localise the diff better but cost more memory to hold.` },
      ],
      metrics: { replicas: 3, divergence: 12, messages: 8, conflicts: 2 },
      scene: { view: 'merkle', note: 'Root hashes differ → descend only into the subtree that mismatches.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Ship the diff',
      title: 'Transfer only the keys that differ',
      body: [
        `Descending the tree isolates the mismatch to a handful of leaf ranges. Only the keys under those leaves are actually exchanged and reconciled — typically with the same last-writer-wins or version rules used elsewhere.`,
        `So comparing a terabyte that is <b>99% identical</b> costs a few hash exchanges plus the transfer of the tiny differing slice. The bandwidth is proportional to how much has <em>changed</em>, not to how much data exists.`,
      ],
      callout: { kind: 'tip', text: 'Only the keys beneath mismatching leaves are shipped. Sync cost scales with the amount of divergence, not the total dataset size.' },
      aside: [
        { kind: 'practice', text: `The win is on the wire: comparing a terabyte that&apos;s 99% identical costs a few hash exchanges plus the tiny differing slice. Network transfer is proportional to how much <em>changed</em>, which is why Merkle comparison scales to large datasets.` },
        { kind: 'gotcha', text: `Cheap to compare is not cheap to build. Constructing the tree means reading and hashing the data on each replica, so a full Cassandra repair is heavy on disk I/O and CPU even when almost nothing turns out to differ.` },
      ],
      changes: ['+ walk down to mismatching leaves', '+ ship only the differing keys', '✓ replicas now identical'],
      metrics: { replicas: 3, divergence: 0, messages: 14, conflicts: 0 },
      scene: { view: 'diff', note: 'Only the differing leaf range crosses the wire; replicas converge.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'Cost vs safety',
      title: 'Steady background cost, guaranteed convergence',
      body: [
        `Anti-entropy is not free: building Merkle trees burns CPU, and the sweeps use network and disk bandwidth continuously in the background, competing with live traffic. Run it too aggressively and it steals capacity from real work.`,
        `But the payoff is a <b>guarantee</b> that read-repair cannot give: every key converges within one sweep interval, whether or not it is ever read. Real systems <span class="term">combine</span> both — read-repair for instant healing of hot keys, anti-entropy for complete coverage of everything else.`,
      ],
      callout: { kind: 'warn', text: 'The background sweeps cost CPU and bandwidth. You spend steady resources to buy a hard guarantee: the whole dataset converges within a bounded interval.' },
      aside: [
        { kind: 'practice', text: `Repair is heavy enough that it&apos;s usually orchestrated rather than ad-hoc — Cassandra operators often run <b>Cassandra Reaper</b> to schedule and throttle repairs across the cluster so a full cycle completes inside the <code>gc_grace_seconds</code> window without overwhelming live traffic.` },
        { kind: 'gotcha', text: `The guarantee is a <em>bound</em>, not immediacy: anti-entropy converges every key within one sweep interval, which may be hours or days. For instant freshness on a key you still rely on read-repair riding the read path — the two cover different timescales.` },
      ],
      metrics: { replicas: 3, divergence: 2, messages: 30, conflicts: 0 },
      scene: { view: 'tradeoff', note: 'Pay steady background cost; get bounded, dataset-wide convergence.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Reactive repair plus proactive sweep',
      body: [
        `Two mechanisms, one goal. <b>Read-repair</b> is reactive and rides the read path — instant, but only for keys that get read. <b>Anti-entropy</b> is proactive and runs in the background — slower, but covers every key, cold ones included.`,
        `Merkle trees are what make the proactive sweep affordable, turning a whole-dataset comparison into a cheap tree walk. Together they let an eventually-consistent store promise that divergence is always <em>temporary</em>.`,
      ],
      callout: { kind: 'insight', text: 'Read-repair heals on the read path; anti-entropy sweeps everything in the background via Merkle trees. Together they bound divergence for the entire dataset.' },
      aside: [
        { kind: 'practice', text: `Dynamo-style stores ship both: Cassandra combines inline read repair with scheduled <code>nodetool repair</code>, and Riak pairs read repair with Active Anti-Entropy. Hot keys stay crisp on traffic; cold keys are swept proactively — neither mechanism alone is enough.` },
        { kind: 'gotcha', text: `Running anti-entropy isn&apos;t optional hygiene you can skip. On Cassandra, letting a repair cycle lapse past <code>gc_grace_seconds</code> is how deleted rows come back from the dead — the sweep is load-bearing for correctness, not just tidiness.` },
      ],
      metrics: { replicas: 3, divergence: 0, messages: 10, conflicts: 0 },
      scene: { view: 'recap', note: 'Reactive + proactive → every key converges, hot or cold.' },
    },
  ],
};
