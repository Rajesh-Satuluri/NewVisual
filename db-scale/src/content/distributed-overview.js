/* content/distributed-overview.js — "Distributed DB", the section-05 overview,
   as DATA. Same shape as content/dbms.js. Rendered through the shared course
   shell; the scene snapshots are consumed by db/distributed-overview-scene.js. */

export const distributedOverviewLesson = {
  id: 'distributed-overview',
  title: 'Distributed DB',
  group: 'Distributed Systems',
  summary: 'The big picture of this section: one logical database spread across many machines — partitioned for scale, replicated for survival, and paid for in coordination.',
  minutes: 7,
  level: 'intermediate',
  metrics: ['nodes2', 'replicas', 'partitions', 'availability'],
  legend: ['read', 'write'],
  goals: [
    { text: 'Why one machine eventually becomes the ceiling', step: 0 },
    { text: 'A cluster as one logical DB: partitioned + replicated', step: 1 },
    { text: 'Scaling out horizontally instead of up', step: 2 },
    { text: 'Surviving node failure with replicas', step: 3 },
    { text: 'The bargain: scale & availability vs coordination', step: 4 },
  ],

  check: {
    q: `A team runs every partition with three replicas. An engineer accidentally runs <code>DELETE FROM orders</code> with no WHERE clause. What happens to the orders?`,
    answer: 3,
    options: [
      { text: `Only the leader’s copy loses them; the replicas keep the rows`, why: `Replicas apply the same changes as the leader. A valid write, even a mistaken one, reaches every copy.` },
      { text: `The cluster rejects the delete, because all replicas must agree`, why: `Replicas agree on what was written and in what order, not on whether it was a good idea. The delete is a valid write.` },
      { text: `Two of the three copies outvote the delete as an outlier`, why: `Replication does not vote on content. Every copy receives the same delete, so there is no outlier to outvote.` },
      { text: `The delete reaches every copy; only a backup can bring them back`, why: `Right. Replicas protect against a node failing, not against bad data, so you still need point-in-time recovery.` },
    ],
  },

  steps: [
    { // 0 — PROBLEM
      chapter: 'problem', short: 'One node',
      title: 'One machine is a ceiling',
      body: [
        `Everything so far — storage, indexes, transactions — has lived on a <span class="term">single node</span>. That is wonderfully simple: one clock, one memory, one source of truth. But it has a hard edge.`,
        `A single machine has a fixed amount of CPU, RAM and disk. When your data or traffic outgrows it, there is nothing left to turn up — and if that one box dies, the <em>entire</em> database goes with it. Simplicity bought with a single point of failure.`,
      ],
      callout: { kind: 'warn', text: 'Scale-up has a wall and a single point of failure: one machine can only get so big, and when it falls, everything stops.' },
      aside: [
        { kind: 'practice', text: `The "wall" is real but high: cloud vendors sell single instances with dozens of TB of RAM, so many workloads never need to distribute — the jump to a cluster is usually driven by availability or write throughput, not raw storage.` },
        { kind: 'gotcha', text: `99.0% availability sounds fine until you do the math: it's about <b>3.65 days</b> of downtime a year. Each added nine (99.9% → 99.99%) cuts that by 10×, and reaching it is precisely what replication buys.` },
      ],
      metrics: { nodes2: 1, replicas: 1, partitions: 1, availability: 99.0 },
      scene: { view: 'single', note: 'One node holds the whole database — bounded by one machine, and fragile.' },
    },
    { // 1 — SOLUTION
      chapter: 'solution', short: 'A cluster',
      title: 'Many machines, one database',
      body: [
        `A <span class="term">distributed database</span> spreads the data across a <b>cluster</b> of nodes, yet still presents <em>one</em> logical database to the client. Two moves make that work.`,
        `<b>Partitioning</b> splits the dataset into slices so no single node holds it all — that buys capacity. <b>Replication</b> keeps copies of each slice on more than one node — that buys durability and availability. Every later lesson in this section is a zoom-in on one of these two ideas, or on keeping the copies in agreement.`,
      ],
      callout: { kind: 'insight', text: 'Partition for capacity, replicate for survival. A distributed DB is those two ideas, plus the coordination that keeps them honest.' },
      aside: [
        { kind: 'practice', text: `Cassandra combines both in one knob: data is partitioned across the ring by token, and a per-keyspace <b>replication factor</b> (commonly 3) decides how many nodes keep a copy of each partition — so RF=3 means any two nodes can fail and the data survives.` },
        { kind: 'gotcha', text: `"Clients still see one DB" is a leaky abstraction: a partitioned, replicated store can't give you the same cross-key transactions and consistency a single node did for free — those become choices you configure, not guarantees you inherit.` },
      ],
      changes: ['+ data partitioned across nodes', '+ each slice replicated', '~ clients still see one DB'],
      metrics: { nodes2: 5, replicas: 3, partitions: 5, availability: 99.9 },
      scene: { view: 'cluster', note: 'Five nodes present one logical DB — partitioned for capacity, replicated for durability.' },
    },
    { // 2 — HOW IT WORKS
      chapter: 'technique', short: 'Scale out',
      title: 'Scale out, not up',
      body: [
        `Because the work is already split across nodes, growth is a matter of <span class="term">adding machines</span> rather than buying a bigger one. Need more capacity or throughput? Add nodes, rebalance the partitions onto them, and the ceiling moves.`,
        `This <b>horizontal scaling</b> grows roughly in step with the node count — commodity machines instead of one ever-more-expensive giant, and no hard wall to slam into.`,
      ],
      callout: { kind: 'tip', text: 'Horizontal scale: capacity and throughput track the number of nodes. You grow by adding cheap machines, not by replacing one with a bigger box.' },
      aside: [
        { kind: 'practice', text: `This is the headline operational feature of systems like Cassandra and CockroachDB: you add a node, it joins the cluster, and the system streams a share of partitions onto it automatically — no downtime, no manual data migration.` },
        { kind: 'gotcha', text: `Throughput tracks node count only when load is evenly spread. A skewed partition key means the new machines sit idle while one hot node stays pinned — the extra capacity is real but unreachable.` },
      ],
      changes: ['+ 2 nodes added', '~ partitions rebalanced', '+ throughput rises'],
      metrics: { nodes2: 7, replicas: 3, partitions: 7, availability: 99.95 },
      scene: { view: 'scale', note: 'Add nodes → more capacity and throughput; the cluster grows sideways.' },
    },
    { // 3 — HOW IT WORKS
      chapter: 'technique', short: 'Fault tolerance',
      title: 'A node dies; the DB does not',
      body: [
        `Replication is what turns many fragile machines into one resilient service. When a node fails, the partitions it held are still alive on their <span class="term">replicas</span>, so the cluster simply routes around the gap and keeps answering.`,
        `There is no longer a single point of failure: any one machine can crash, reboot, or be replaced while the database as a whole stays up. Availability becomes a property of the <em>cluster</em>, not of any one box.`,
      ],
      callout: { kind: 'insight', text: 'Replicas remove the single point of failure. A node can die mid-request and the cluster serves the same data from a copy.' },
      aside: [
        { kind: 'practice', text: `Routing around a dead node needs fast, agreed-upon failure detection and leader election — this is the job of consensus protocols like <b>Raft</b> (used by CockroachDB, etcd and Consul), which promote a replica to leader within seconds of a node going quiet.` },
        { kind: 'gotcha', text: `Replicas protect against a node <em>crashing</em>, not against bad data: a buggy write or an errant <code>DELETE</code> replicates to every copy just as fast, so replication is not a backup — you still need point-in-time recovery.` },
      ],
      changes: ['~ one node down', '+ replica serves its partitions', '+ cluster stays available'],
      metrics: { nodes2: 6, replicas: 3, partitions: 7, availability: 99.95 },
      scene: { view: 'fault', note: 'A node fails; its partitions are served from replicas — the cluster keeps answering.' },
    },
    { // 4 — TRADE-OFF
      chapter: 'tradeoff', short: 'The bargain',
      title: 'Nothing is free',
      body: [
        `Distribution buys real things: scale beyond one machine, availability through failures, and the option to put data near users. But it is a bargain, not a gift.`,
        `Nodes now talk over an unreliable <b>network</b>; keeping replicas in agreement makes <span class="term">consistency</span> something you must actively choose; <b>partial failure</b> — some nodes up, some down, some merely slow — becomes the normal case; and the whole thing is far harder to reason about and operate. The rest of this section is really about managing that bill.`,
      ],
      callout: { kind: 'warn', text: 'You trade a simple, consistent single box for a scalable, available cluster — and inherit the network, consistency choices, and partial failure that come with it.' },
      aside: [
        { kind: 'practice', text: `The <b>CAP theorem</b> names the core bargain: when a network partition splits the cluster, you must choose consistency or availability — DynamoDB and Cassandra lean AP (stay available, reconcile later), while systems like etcd and Spanner lean CP (refuse writes rather than diverge).` },
        { kind: 'gotcha', text: `Partial failure is the trap single-node code never had to handle: a request that hangs might have succeeded, failed, or still be in flight, so distributed clients need timeouts, retries and <b>idempotent</b> operations to stay correct.` },
      ],
      metrics: { nodes2: 6, replicas: 3, partitions: 7, availability: 99.95 },
      scene: { view: 'tradeoff', note: 'What a distributed DB gives you, and what it charges in return.' },
    },
    { // 5 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The map for this section',
      body: [
        `A distributed database is one logical system running on many machines: <b>partition</b> the data for scale, <b>replicate</b> it for availability, and <b>coordinate</b> the copies for as much consistency as you need — paying in complexity for all of it.`,
        `From here the section drills into each piece: replication and quorums, partitioning and sharding, consistent hashing, the CAP trade-off, and the consensus protocols (two-phase commit, Raft) that keep distributed nodes agreeing on one truth.`,
      ],
      callout: { kind: 'insight', text: 'Partition · Replicate · Coordinate. Hold these three in mind — every lesson ahead is a deep dive into one of them.' },
      aside: [
        { kind: 'practice', text: `Real systems pick a different point on this spectrum: Cassandra favours availability with tunable per-query consistency, Spanner favours strong consistency using synchronized clocks and Paxos, and Vitess keeps MySQL semantics per shard — same three ingredients, different recipes.` },
        { kind: 'gotcha', text: `The coordination tax is permanent, not a one-time setup cost: consensus rounds add latency to every write that needs them, which is why even distributed databases keep the common path on a single partition wherever they can.` },
      ],
      metrics: { nodes2: 6, replicas: 3, partitions: 7, availability: 99.99 },
      scene: { view: 'recap', note: 'One logical DB across many machines — partition, replicate, coordinate.' },
    },
  ],
};
