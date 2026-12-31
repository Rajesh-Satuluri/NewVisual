/* content/case-chat-messaging.js — "Case: Chat & Messaging", an interview case
   study, as DATA. Each step is { chapter, short, title, body[], callout,
   aside[], changes?, metrics, beats, scene }, drawn by
   db/case-chat-messaging-scene.js.

   The story (all times UTC, 2026):
     Group c20 "trip": Ada, Ben, Cleo join 2 Mar 09:00; Dev joins 3 Mar 12:00
     (joined_seq 4); Cleo leaves 4 Mar 18:00.
       seq 1 Ada 2 Mar 09:05 “Trip on Fri?” · 2 Ben 09:07 “Yes!” · 3 Cleo 09:20 “I’m in”
       seq 4 Ada 3 Mar 12:05 “Welcome Dev” · 5 Dev 12:06 “Hi all” · 6 Ben 18:30 “Booked the cabin”
       last_seq 6; last_read_seq Ada 6, Ben 6, Cleo 3, Dev 5 → Dev has 1 unread.
     DMs opened on 3 Mar: c10 Ada 11:00, Ada 11:01, Ben 11:12, Ben 20:00, Ada 21:30;
       c11 Cleo 09:00 → Dev 10:30; c12 Dev 14:00 → Ben 14:03; c13 Ada 16:00 (no reply).
     3 Mar totals: 13 messages (Ada 5, Ben 4, Dev 3, Cleo 1); Eve opened the app and
       sent nothing → DAU 5 → 2.6 messages per DAU (13 / 4 senders = 3.25).
     First responses: 12, 90, 3 min → median 12 min, mean 35 min; reply rate 3 of 4.
     Storage: messages_by_conv PRIMARY KEY ((conversation_id, bucket), seq),
       bucket = epoch day / 10 → 2051 = 26 Feb – 7 Mar.
     Huge group c99: 100,000 members, 200,000 messages a day × 200 B × 10 days =
       400 MB per partition; fan-out on write ≈ 2 × 10¹⁰ inbox writes a day. */

import { fmt } from '../db/learn-cards.js';

const mb = b => (b >= 1e9 ? `${fmt.dec(b / 1e9, 1)} GB` : `${fmt.dec(b / 1e6, b < 1e7 ? 1 : 0)} MB`);
const part = v => ({
  size: v.msgs * v.bytes * v.days,
  rows: v.msgs * v.days,
  fanout: v.msgs * (v.members - 1) / 86400,
  day1: v.msgs * v.bytes,
});

export const caseChatMessagingLesson = {
  id: 'case-chat-messaging',
  title: 'Case: Chat & Messaging',
  group: 'Interview Case Studies',
  summary: 'Design the data model for a WhatsApp- or Slack-style chat, then write SQL for messages per DAU and median first-response time. Order messages by a per-conversation sequence number, keep membership as join and leave history, track reads with one pointer per member, store messages partitioned by conversation and time bucket — then absorb a 100,000-member group and edits, deletes and retention.',
  minutes: 20,
  level: 'advanced',
  metrics: ['chMsgs', 'chKey', 'grain', 'anomalies'],
  legend: [],
  goals: [
    { text: 'Clarify groups, scale, ordering and the metric definitions', step: 0 },
    { text: 'Entities and access patterns: send, open, inbox, sync, badge', step: 1 },
    { text: 'Per-conversation seq, membership history, a read pointer per member', step: 2 },
    { text: 'Messages in a wide-column table keyed by (conversation, bucket), seq', step: 3 },
    { text: 'A message fact and a user-day fact', step: 4 },
    { text: 'SQL for messages per DAU: the right denominator', step: 5 },
    { text: 'SQL for median first-response time', step: 6 },
    { text: 'Huge groups: partition size and fan-out', step: 7 },
    { text: 'Edits, deletes for everyone, and retention', step: 8 },
  ],

  check: {
    q: `A community chat has <b>50,000 members</b>. Product wants an unread badge on it for every member. Which design keeps both sending a message and showing the badge cheap?`,
    answer: 3,
    options: [
      { text: 'On each message, increment an unread counter on all 50,000 members’ inbox rows', why: 'Every message becomes 50,000 writes. That is fan-out on write, and it is exactly what breaks for big groups.' },
      { text: 'Insert a receipt row per member per message, then count the unread ones', why: 'Same fan-out (50,000 rows per message) plus a count on every badge render. Receipts per message do not scale for groups.' },
      { text: 'On each open, COUNT(*) the messages with seq above the member’s last_read_seq', why: 'Sending stays cheap, but a member far behind makes every badge scan thousands of rows. The count is unnecessary, because seq has no gaps.' },
      { text: 'Subtract: the conversation’s last_seq minus the member’s last_read_seq', why: 'Right. A message updates one counter; reading updates one pointer. Because seq is gap-free within the conversation, the difference is the unread count.' },
    ],
  },

  steps: [
    { // 0 — SETUP / prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>“Design the data model for a chat app like WhatsApp or Slack. Then write SQL for messages sent per DAU and for how quickly people reply.”</em> Clarify before drawing.`,
        `<b>Conversations</b>: both 1:1 and groups, groups up to 1,000 members for now. <b>Scale</b>: 50 M DAU and about 1 B messages a day, roughly 11,600 a second on average. <b>Features</b>: read receipts, unread counts, sync across a user’s devices. <b>Ordering</b>: strict within a conversation, not across conversations. <b>Retention</b>: keep everything, for now.`,
        `Pin the metric definitions. A <span class="term">DAU</span> is a user who opened the app on that UTC day, whether or not they sent anything. A <b>message</b> is something a user sent, not a system notice such as “Dev joined”. <b>First-response time</b> is, for a 1:1 chat, the time from its first message to the first message from the other person.`,
      ],
      callout: { kind: 'tip', text: 'Group size and ordering guarantees decide the storage design. Settle them in the first two minutes.' },
      aside: [
        { kind: 'interview', text: `The interviewer wants to see you separate the messaging system (writes, ordering, sync) from the analytics (DAU, response time). Ask about group size explicitly: a design that works for 1:1 chats often fails at 100,000 members, and they will ask.` },
      ],
      metrics: { chMsgs: '1 B / day', chKey: '—', grain: '—', anomalies: 0 },
      beats: [
        { say: 'The prompt: model a chat app, then write SQL for messages per DAU and reply speed.', show: ['the prompt'], para: 0,
          fx: [{ pulse: 'the prompt' }] },
        { say: 'Both 1:1 and groups, and how big a group can get.', show: ['clarify first'], para: 1,
          fx: [{ pulse: '#q-groups' }] },
        { say: 'Scale and features: 1 B messages a day, read receipts, unread counts, multi-device sync.', show: ['clarify first'], para: 1,
          fx: [{ sweep: ['#q-scale', '#q-features'] }] },
        { say: 'Ordering is strict within a conversation; messages are kept forever, for now.', show: ['clarify first'], para: 1,
          fx: [{ sweep: ['#q-order', '#q-retention'] }] },
        { say: 'Define the metrics: a DAU opened the app; a message is user-sent, not a system notice.', show: ['clarify first', 'DAU: opened the app', 'message: sent by a user'], para: 2,
          fx: [{ pulse: '#q-metrics' }, { pulse: 'DAU: opened the app', at: 400 }, { pulse: 'message: sent by a user', at: 800 }] },
      ],
      scene: { view: 'prompt', note: 'The prompt, six clarifying questions with agreed answers, and the metric definitions.' },
    },

    { // 1 — PROBLEM / entities & access patterns
      chapter: 'problem', short: 'Entities',
      title: 'Entities and access patterns',
      body: [
        `The nouns are few: <b>users</b>, <b>conversations</b> (a 1:1 chat is a conversation of kind <code>dm</code> with two members), <b>memberships</b> linking them, and <b>messages</b>. Users and conversations are many-to-many through memberships; each message belongs to exactly one conversation and has one sender.`,
        `Membership has a history. Dev joined the group c20 on 3 March; Cleo left on 4 March. A <code>members</code> array on the conversation would lose both facts, and they matter: what Dev may see starts at his join, and analytics need group size on any past day.`,
        `The access patterns drive everything else: <b>send</b> (append to one conversation), <b>open a chat</b> (latest 50 messages in order), <b>inbox</b> (my conversations by last activity), <b>sync</b> (everything after the last message this device has), and <b>badge</b> (unread count per conversation). Every one of them is scoped to a single conversation or a single user.`,
      ],
      callout: { kind: 'insight', text: 'No chat query spans all messages. Each reads one conversation or one user’s list, which is why messages can be partitioned by conversation.' },
      aside: [
        { kind: 'interview', text: `Listing the access patterns before the tables is the strongest early signal in this round. Interviewers expect “sync after N” and “unread badge” in the list; those two shape the sequence number and the read pointer.` },
      ],
      changes: ['+ users, conversations, memberships, messages'],
      metrics: { chMsgs: '16 sample', chKey: '—', grain: 'entity', anomalies: 0 },
      beats: [
        { say: 'Users and conversations: a 1:1 chat is just a conversation of kind dm.', show: ['users', 'conversations'], para: 0,
          fx: [{ pulse: ['users', 'conversations'] }] },
        { say: 'Memberships link them, many-to-many.', show: ['users', 'memberships', 'conversations'], para: 0,
          fx: [{ draw: ['users', 'memberships'] }, { draw: ['conversations', 'memberships'], at: 400 }] },
        { say: 'Each message has one sender and belongs to one conversation.', show: ['users', 'messages', 'conversations', 'sends', 'holds'], para: 0,
          fx: [{ pulse: ['sends', 'holds'] }, { pulse: 'messages', at: 400 }] },
        { say: 'Membership is history: Dev joined on 3 March, Cleo left on 4 March.', show: ['memberships'], para: 1,
          fx: [{ sweep: ['memberships.c20 · dev · joined 3 mar', 'memberships.c20 · cleo · left 4 mar'] }, { tag: ['memberships', 'history'], tone: 'info', at: 800 }] },
        { say: 'Five access patterns, each scoped to one conversation or one user.', show: ['send ·', 'open chat ·', 'inbox ·', 'sync ·', 'badge ·'], para: 2,
          fx: [{ sweep: ['send ·', 'open chat ·', 'inbox ·', 'sync ·', 'badge ·'] }] },
      ],
      scene: { view: 'entities', note: 'Users, conversations, memberships and messages, with the five access patterns.' },
    },

    { // 2 — SOLUTION / schema: seq, memberships, read pointer
      chapter: 'solution', short: 'Schema',
      title: 'Sequence numbers, membership history and a read pointer',
      body: [
        `Each message gets a <span class="term">sequence number</span> within its conversation: <code>seq</code> = the conversation’s <code>last_seq</code> + 1, assigned in the same transaction that inserts the message. Ordering by device clocks fails, because phones disagree and two messages can carry the same millisecond. <code>seq</code> gives one order per chat and makes gaps detectable. A globally unique <code>message_id</code> (time-ordered, see the ID Generation lesson) and a <code>client_msg_id</code> generated on the phone, unique per conversation, make retries idempotent.`,
        `<code>memberships</code> has one row per stay, keyed by <code>(conversation_id, user_id, joined_at)</code>, with <code>left_at</code> and <code>joined_seq</code>. Dev joined c20 before message 4, so he sees seq 4 onward. If he leaves and rejoins, that is a second row, and his membership history stays complete.`,
        `Read state is one number per member: <code>last_read_seq</code>, a <span class="term">watermark</span>. Unread = <code>last_seq − last_read_seq</code>: Dev has 6 − 5 = 1. Read receipts in a group come from the same number: message 6 is “seen by” every member whose pointer is ≥ 6, which is Ada and Ben. No row per message per reader.`,
      ],
      callout: { kind: 'insight', text: 'Two counters carry the whole feature set: last_seq on the conversation and last_read_seq on each membership. Unread counts and receipts are subtraction and comparison.' },
      aside: [
        { kind: 'practice', text: `Postgres, inside one transaction: <code>UPDATE conversations SET last_seq = last_seq + 1, last_msg_at = now() WHERE conversation_id = 20 RETURNING last_seq;</code> then <code>INSERT INTO messages (conversation_id, seq, client_msg_id, …) VALUES (20, 6, …) ON CONFLICT (conversation_id, client_msg_id) DO NOTHING;</code>. In a wide-column store, assign seq in a single-writer service per conversation.` },
        { kind: 'interview', text: `“Why not order by timestamp?” comes up in nearly every chat round. Strong answer: client clocks drift and are user-controlled, server clocks differ across nodes, and ties are common; a per-conversation counter gives a total order and lets a device detect a missing message by a gap.` },
      ],
      changes: ['+ conversations.last_seq', '+ memberships PK (conversation_id, user_id, joined_at), left_at, joined_seq, last_read_seq', '+ messages PK (conversation_id, seq), client_msg_id UNIQUE'],
      metrics: { chMsgs: '6 in c20', chKey: '(conversation_id, seq)', grain: 'message', anomalies: 0 },
      beats: [
        { say: 'A new message takes last_seq + 1 in the same transaction: in c20 that is 6.', show: ['conversations', 'messages', 'seq = last_seq + 1'], para: 0,
          fx: [{ pulse: 'conversations.last_seq' }, { fly: ['conversations.last_seq', 'messages.seq'], kind: 'write', label: '6', at: 400 }, { pulse: 'seq = last_seq + 1', at: 1200 }] },
        { say: 'client_msg_id, unique per conversation, turns a retried send into a no-op.', show: ['messages', 'UNIQUE (conversation_id'], para: 0,
          fx: [{ pulse: 'messages.client_msg_id' }, { pulse: 'UNIQUE (conversation_id', at: 400 }] },
        { say: 'Memberships are stays: one row per join, closed by left_at.', show: ['memberships', 'c20 members'], para: 1,
          fx: [{ pulse: ['memberships.joined_at', 'memberships.left_at'] }, { pulse: '#left-cleo', tone: 'warn', at: 500 }] },
        { say: 'Dev joined before message 4, so he sees seq 4 onward.', show: ['c20 members', 'memberships'], para: 1,
          fx: [{ pulse: '#join-dev' }, { pulse: '#js-dev', tone: 'good', at: 400 }] },
        { say: 'Read state is one pointer per member. Unread is a subtraction: Dev has 6 − 5 = 1.', show: ['c20 members', 'unread = last_seq', 'Dev: 6 − 5'], para: 2,
          fx: [{ sweep: ['#lr-ada', '#lr-ben', '#lr-cleo', '#lr-dev'] }, { pulse: 'unread = last_seq', at: 900 }, { pulse: 'Dev: 6 − 5', tone: 'good', at: 1300 }] },
      ],
      scene: { view: 'oltp', note: 'conversations.last_seq, memberships with join/leave history and last_read_seq, messages keyed by (conversation_id, seq).' },
    },

    { // 3 — TECHNIQUE / storage choice
      chapter: 'technique', short: 'Storage',
      title: 'Where messages live: a partition per conversation and time bucket',
      body: [
        `At 1 B messages a day, messages outgrow one relational primary, and every access pattern reads one conversation in seq order. That is the shape a <span class="term">wide-column</span> store (Cassandra, ScyllaDB, Bigtable) is built for. Users, conversations and memberships can stay relational; messages move.`,
        `The key: <code>PRIMARY KEY ((conversation_id, bucket), seq)</code> with <code>CLUSTERING ORDER BY (seq DESC)</code>. The <span class="term">partition key</span> keeps one conversation’s messages together; the <span class="term">clustering key</span> sorts them newest first (see Partition &amp; Clustering Keys). Without <code>bucket</code>, an active chat’s partition grows forever. With a 10-day time bucket, c20’s messages from 26 February to 7 March sit in bucket 2051. (Discord’s engineering blog describes the same shape: partition key <code>(channel_id, bucket)</code> with 10-day buckets, clustering key <code>message_id</code>.)`,
        `Opening a chat reads the newest 50 rows of one partition. Dev’s phone, which has seq up to 5, asks for <code>seq &gt; 5</code> and gets message 6. A quiet chat may need to step back through several empty buckets to find 50 messages; store the last active bucket on the conversation so readers start there.`,
      ],
      callout: { kind: 'tip', text: 'Partition by what you read together, cluster by what you read in order, and bucket by time so no partition grows without bound.' },
      aside: [
        { kind: 'interview', text: `Interviewers probe the partition key: “What if one chat is very active?” and “How does a client page back?” Strong answers give the compound key, the bucket rule, the clustering order, and the exact read for “open chat” and for “sync after N”.` },
        { kind: 'gotcha', text: `Bucket by time, not by seq ranges, if retention may matter: time buckets let old data go as whole partitions. Seq-range buckets are easier for the client to compute, so either can be right. Say which you chose and why.` },
      ],
      changes: ['+ messages_by_conv PRIMARY KEY ((conversation_id, bucket), seq DESC)'],
      metrics: { chMsgs: '6 in (c20, 2051)', chKey: '((conv, bucket), seq)', grain: 'message', anomalies: 0 },
      beats: [
        { say: 'Messages move to a wide-column table keyed for the reads that matter.', show: ['messages_by_conv'], para: 0,
          fx: [{ pulse: 'messages_by_conv' }] },
        { say: 'Partition key (conversation_id, bucket); clustering key seq, newest first.', show: ['messages_by_conv'], para: 1,
          fx: [{ pulse: 'messages_by_conv.primary key ((conversation_id, bucket), seq)' }, { pulse: 'messages_by_conv.) with clustering order by (seq desc);', at: 600 }] },
        { say: 'Bucket 2051 holds c20’s messages from 26 February to 7 March, sorted by seq.', show: ['partition (c20, 2051)', 'bucket 2051', 'partition = one conversation'], para: 1,
          fx: [{ sweep: ['#p-6', '#p-5', '#p-4', '#p-3', '#p-2', '#p-1'] }, { pulse: 'bucket 2051', at: 1200 }] },
        { say: 'Opening the chat reads the newest rows of one partition.', show: ['partition (c20, 2051)', 'open chat: newest 50', 'SELECT … WHERE'], para: 2,
          fx: [{ pulse: 'SELECT … WHERE' }, { sweep: ['#p-6', '#p-5', '#p-4'], at: 500 }] },
        { say: 'Dev’s phone has seq 5, so it asks for seq > 5 and gets message 6.', show: ['partition (c20, 2051)', 'Dev’s phone syncs'], para: 2,
          fx: [{ pulse: 'Dev’s phone syncs' }, { pulse: '#p-6', tone: 'good', at: 400 }, { tag: ['#p-6', 'new'], tone: 'good', at: 600 }] },
        { say: 'A quiet chat steps back bucket by bucket to fill a page.', show: ['quiet chat?'], para: 2,
          fx: [{ pulse: 'quiet chat?', tone: 'warn' }] },
      ],
      scene: { view: 'storage', note: 'messages_by_conv: partition (conversation_id, bucket), clustering seq DESC; c20 in bucket 2051.' },
    },

    { // 4 — SOLUTION / analytics model
      chapter: 'solution', short: 'Star',
      title: 'Analytics: message facts and user-day facts',
      body: [
        `Two facts with declared grains. <code>fct_messages</code> is a <span class="term">transaction fact</span>: <b>one row per message sent</b>, with the sender, conversation, <code>seq</code>, <code>sent_at</code> and the conversation kind copied on for convenience. <code>fct_user_day</code> has <b>one row per active user per day</b>, with <code>messages_sent</code> and <code>sessions</code>: the source of DAU (see the DAU / MAU &amp; Cumulative Tables lesson).`,
        `Dimensions: <code>dim_date</code>, <code>dim_user</code> and <code>dim_conversation</code> (kind, creation date; membership size on a given day comes from the membership history). Partition both facts by date and cluster <code>fct_messages</code> by conversation, so per-chat analyses prune.`,
        `Leave message bodies out of the warehouse: they are private (and with end-to-end encryption, unreadable anyway), and no metric needs them. Add a reconciliation test: Σ <code>messages_sent</code> for a day must equal the number of <code>fct_messages</code> rows for that day.`,
      ],
      callout: { kind: 'insight', text: 'The message fact answers “what was sent”; the user-day fact answers “who was here”. Ratios like messages per DAU need both.' },
      aside: [
        { kind: 'interview', text: `A strong answer explains why a user-day table exists at all: DAU is a distinct count, and users who opened the app without sending appear only there. Mention the grain of each fact in one sentence.` },
      ],
      changes: ['+ fct_messages (grain: message, partition sent_date)', '+ fct_user_day (grain: user × day)', '+ dim_date, dim_user, dim_conversation'],
      metrics: { chMsgs: '13 on 3 Mar', chKey: 'sent_date', grain: 'message · user-day', anomalies: 0 },
      beats: [
        { say: 'fct_messages: one row per message sent.', show: ['fct_messages', 'fct_messages: one row'], para: 0,
          fx: [{ pulse: 'fct_messages: one row' }, { sweep: ['fct_messages.message_id', 'fct_messages.seq', 'fct_messages.sent_at'], at: 400 }] },
        { say: 'fct_user_day: one row per active user per day; the source of DAU.', show: ['fct_user_day', 'fct_user_day: one row'], para: 0,
          fx: [{ pulse: 'fct_user_day: one row' }, { pulse: 'fct_user_day.messages_sent', at: 400 }] },
        { say: 'Dimensions join by key: date, user and conversation.', show: ['dim_date', 'dim_user', 'dim_conversation', 'fct_messages'], para: 1,
          fx: [{ draw: ['dim_date', 'fct_messages'] }, { draw: ['dim_user', 'fct_messages'], at: 300 }, { draw: ['dim_conversation', 'fct_messages'], at: 600 }] },
        { say: 'Partition by date, cluster by conversation.', show: ['partition by date'], para: 1,
          fx: [{ pulse: 'partition by date' }] },
        { say: 'No bodies in the warehouse, and the two facts must reconcile.', show: ['no message bodies', 'Σ messages_sent'], para: 2,
          fx: [{ lock: 'no message bodies', label: 'private', tone: 'warn' }, { pulse: 'Σ messages_sent', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'star', note: 'fct_messages and fct_user_day with dim_date, dim_user and dim_conversation.' },
    },

    { // 5 — TECHNIQUE / metric SQL #1: messages per DAU
      chapter: 'technique', short: 'Per-DAU SQL',
      title: 'Metric 1: messages sent per DAU',
      body: [
        `Definition: user-sent messages on a day ÷ users active that day. On 3 March, Ada sent 5, Ben 4, Dev 3 and Cleo 1: <b>13</b> messages. Eve opened the app, read, and sent nothing. DAU is <b>5</b>, so messages per DAU = 13 ÷ 5 = <b>2.6</b>.`,
        `Because <code>fct_user_day</code> already has one row per active user per day, the query is a <code>SUM</code> over a <code>COUNT(*)</code>. Multiply by <code>1.0</code> first, or integer division in Postgres truncates 2.6 to 2.`,
        `The trap is the denominator. Computed from <code>fct_messages</code> alone, “per user” silently becomes “per <b>sender</b>”: 13 ÷ 4 = 3.25, and Eve vanishes. That number rises whenever lurkers stop opening the app, which is the opposite of what engagement should do. Also exclude system notices (“Dev joined”) from the numerator, and use one time zone for the day.`,
      ],
      callout: { kind: 'warn', text: 'Per-user ratios live or die by the denominator. “Users who did X” is not “users who were active”.' },
      aside: [
        { kind: 'interview', text: `Interviewers often accept the first query, then ask “what if a user is active but sends nothing?” If your denominator came from the message table, that question exposes it. Say up front where DAU comes from.` },
        { kind: 'practice', text: `For a trend, compute it per day and average the daily ratios, or divide weekly sums (Σ messages ÷ Σ DAU over 7 days). They differ; pick one and label the chart. Never divide by weekly actives, which counts distinct users once.` },
      ],
      metrics: { chMsgs: '13 on 3 Mar', chKey: 'activity_date', grain: 'user-day', anomalies: '÷ senders = 3.25' },
      beats: [
        { say: 'Each active user has one row for 3 March, with their messages sent.', show: ['fct_user_day · 3 Mar'], para: 0,
          fx: [{ sweep: ['#d-ada', '#d-ben', '#d-cleo', '#d-dev', '#d-eve'] }] },
        { say: 'Eve opened the app and sent nothing. She still counts as a DAU.', show: ['fct_user_day · 3 Mar'], para: 0,
          fx: [{ pulse: '#d-eve', tone: 'warn' }, { pulse: '#n-eve', tone: 'good', at: 400 }] },
        { say: 'SUM over COUNT(*): 13 messages over 5 users is 2.6.', show: ['messages per DAU', 'fct_user_day · 3 Mar', 'DAU 5'], para: 1,
          fx: [{ pulse: 'messages per dau.sum(messages_sent) * 1.0' }, { fly: ['messages per DAU', '#d-sum'], kind: 'read', label: '13 ÷ 5', at: 500 }, { pulse: 'DAU 5', tone: 'good', at: 1200 }] },
        { say: 'Divide by senders instead and Eve disappears: 3.25.', show: ['÷ senders (4)', 'fct_user_day · 3 Mar'], para: 2,
          fx: [{ cross: '#d-eve' }, { pulse: '÷ senders (4)', tone: 'bad', at: 400 }] },
        { say: 'Exclude system notices, fix the time zone, and reconcile with fct_messages.', show: ['count user messages', 'one zone for', 'reconcile: 13'], para: 2,
          fx: [{ sweep: ['count user messages', 'one zone for', 'reconcile: 13'] }] },
      ],
      scene: { view: 'perdau', note: 'Messages per DAU on 3 March: 13 messages over 5 active users = 2.6.' },
      task: { kind: 'sql', title: 'Messages per DAU on 3 March, from raw events',
        prompt: `<code>fct_user_day</code> for 3 March has not been built yet, so compute the metric from the raw tables. Numerator: messages <b>sent by users</b> on 3 March (<code>msg_kind = 'user'</code>; system notices such as “Dev joined” do not count). Denominator: <b>DAU</b>, the distinct users who opened the app on 3 March (<code>app_opens</code>). All times are UTC. Return <b>one row</b>, columns <code>day</code>, <code>messages</code>, <code>dau</code> and <code>msgs_per_dau</code> (a decimal). The starter is a first draft with bugs. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE dim_user (user_key INTEGER PRIMARY KEY, name TEXT);
INSERT INTO dim_user VALUES (1, 'Ada'), (2, 'Ben'), (3, 'Cleo'), (4, 'Dev'), (5, 'Eve'), (6, 'Fay');
CREATE TABLE fct_messages (sent_date TEXT, message_id INTEGER, conversation_key TEXT, sender_key INTEGER,
  seq INTEGER, sent_at TEXT, conv_kind TEXT, msg_kind TEXT);
INSERT INTO fct_messages VALUES
 ('2026-03-02', 101, 'c20', 1, 1, '2026-03-02 09:05:00', 'group', 'user'),
 ('2026-03-02', 102, 'c20', 2, 2, '2026-03-02 09:07:00', 'group', 'user'),
 ('2026-03-02', 103, 'c20', 3, 3, '2026-03-02 09:20:00', 'group', 'user'),
 ('2026-03-03', 104, 'c11', 3, 1, '2026-03-03 09:00:00', 'dm', 'user'),
 ('2026-03-03', 105, 'c11', 4, 2, '2026-03-03 10:30:00', 'dm', 'user'),
 ('2026-03-03', 106, 'c10', 1, 1, '2026-03-03 11:00:00', 'dm', 'user'),
 ('2026-03-03', 107, 'c10', 1, 2, '2026-03-03 11:01:00', 'dm', 'user'),
 ('2026-03-03', 108, 'c10', 2, 3, '2026-03-03 11:12:00', 'dm', 'user'),
 ('2026-03-03', 109, 'c20', NULL, NULL, '2026-03-03 12:00:00', 'group', 'system'),
 ('2026-03-03', 110, 'c20', 1, 4, '2026-03-03 12:05:00', 'group', 'user'),
 ('2026-03-03', 111, 'c20', 4, 5, '2026-03-03 12:06:00', 'group', 'user'),
 ('2026-03-03', 112, 'c12', 4, 1, '2026-03-03 14:00:00', 'dm', 'user'),
 ('2026-03-03', 113, 'c12', 2, 2, '2026-03-03 14:03:00', 'dm', 'user'),
 ('2026-03-03', 114, 'c13', 1, 1, '2026-03-03 16:00:00', 'dm', 'user'),
 ('2026-03-03', 115, 'c20', 2, 6, '2026-03-03 18:30:00', 'group', 'user'),
 ('2026-03-03', 116, 'c10', 2, 4, '2026-03-03 20:00:00', 'dm', 'user'),
 ('2026-03-03', 117, 'c10', 1, 5, '2026-03-03 21:30:00', 'dm', 'user'),
 ('2026-03-04', 118, 'c10', 2, 6, '2026-03-04 08:00:00', 'dm', 'user');
CREATE TABLE app_opens (user_key INTEGER, opened_at TEXT);
INSERT INTO app_opens VALUES
 (1, '2026-03-02 09:00:00'), (2, '2026-03-02 09:06:00'), (3, '2026-03-02 09:19:00'),
 (3, '2026-03-03 08:58:00'), (1, '2026-03-03 08:55:00'), (5, '2026-03-03 09:30:00'),
 (5, '2026-03-03 09:31:00'), (4, '2026-03-03 10:29:00'), (2, '2026-03-03 11:10:00'),
 (1, '2026-03-03 12:00:00'), (4, '2026-03-03 13:59:00'), (1, '2026-03-03 21:25:00'),
 (2, '2026-03-04 07:59:00'), (6, '2026-03-04 10:00:00');`,
        tables: ['fct_messages', 'app_opens', 'dim_user'],
        starter: `SELECT sent_date AS day,
  COUNT(*) AS messages,
  COUNT(DISTINCT sender_key) AS dau,
  COUNT(*) / COUNT(DISTINCT sender_key) AS msgs_per_dau
FROM fct_messages
WHERE sent_date = '2026-03-03'
GROUP BY sent_date;`,
        solution: `WITH m AS (
  SELECT COUNT(*) AS messages
  FROM fct_messages
  WHERE sent_date = '2026-03-03' AND msg_kind = 'user'),
a AS (
  SELECT COUNT(DISTINCT user_key) AS dau
  FROM app_opens
  WHERE date(opened_at) = '2026-03-03')
SELECT '2026-03-03' AS day, m.messages, a.dau,
  1.0 * m.messages / a.dau AS msgs_per_dau
FROM m CROSS JOIN a;`,
        hints: [
          'The draft divides by <b>senders</b>. Eve opened the app twice and sent nothing; she is active, so she belongs in the denominator. Count distinct users in <code>app_opens</code> for the day.',
          'Aggregate each table on its own (two CTEs, one row each), then put them side by side. Drop the system notice with <code>msg_kind = \'user\'</code>.',
          '<code>13 / 5</code> is 2 in SQLite: multiply by <code>1.0</code> first.',
        ],
        explain: `13 messages ÷ 5 active users = 2.6. The draft gives 14 ÷ 4: it counts the “Dev joined” notice, divides by senders (3.25 even without the notice), and truncates to 3. Counting app opens instead of users gives 13 ÷ 9, because Ada opened the app three times and Eve twice.` },
    },

    { // 6 — TECHNIQUE / metric SQL #2: median first-response time
      chapter: 'technique', short: 'Reply SQL',
      title: 'Metric 2: median first-response time',
      body: [
        `Definition: for each 1:1 chat, the time from its first message to the first message by <b>the other person</b>. Four DMs opened on 3 March: c10 Ada 11:00 → Ben 11:12 (<b>12 min</b>); c11 Cleo 09:00 → Dev 10:30 (<b>90 min</b>); c12 Dev 14:00 → Ben 14:03 (<b>3 min</b>); c13 Ada 16:00, no reply.`,
        `The query (Postgres) finds each chat’s opener with <code>DISTINCT ON</code>, then the earliest message from anyone else, then the median with <code>percentile_cont(0.5)</code>, which accepts intervals. Median of 3, 12 and 90 is <b>12 min</b>; the mean is 35 min, pulled up by one slow reply. Medians suit response times. In production, filter to the chats opened in the reporting window.`,
        `Traps: <code>LEAD(sent_at)</code> pairs Ada’s 11:00 with her own 11:01 and reports 1 minute. Filter by sender, not by position. And c13 has no reply, so it is not in the median at all. Report the reply rate (3 of 4) next to it, or a median that ignores the slowest outcome looks great.`,
      ],
      callout: { kind: 'tip', text: 'Response-time metrics need a censoring rule: what happens to chats with no reply. State it, and report the reply rate beside the median.' },
      aside: [
        { kind: 'practice', text: `BigQuery has no <code>DISTINCT ON</code> or interval median: use <code>ARRAY_AGG(STRUCT(sender_key, sent_at) ORDER BY seq LIMIT 1)[OFFSET(0)]</code> for the opener and <code>APPROX_QUANTILES(TIMESTAMP_DIFF(first_reply_at, opened_at, SECOND), 2)[OFFSET(1)]</code> for the median.` },
        { kind: 'interview', text: `The follow-up is usually “what about group chats?” Define it per message instead: for each message, time until someone else replies, ignoring messages sent within a minute of the previous one by the same person. Then show the same opener / other-sender logic (see the SQL Patterns on the Model lesson).` },
      ],
      metrics: { chMsgs: '10 in 4 DMs', chKey: 'conversation_key', grain: 'conversation', anomalies: 'c13 no reply' },
      beats: [
        { say: 'Find each DM’s opener: its first message by seq.', show: ['median first response'], para: 1,
          fx: [{ pulse: 'median first response.select distinct on (conversation_key)' }] },
        { say: 'The reply is the earliest message from anyone else: c10 Ada 11:00, Ben 11:12.', show: ['median first response', 'first replies · 3 Mar'], para: 0,
          fx: [{ pulse: 'median first response.where m.sender_key <> f.sender_key' }, { fly: ['median first response', '#rp-c10'], kind: 'read', label: '12 min', at: 500 }] },
        { say: 'Three replies: 12, 90 and 3 minutes.', show: ['first replies · 3 Mar'], para: 0,
          fx: [{ sweep: ['#frt-c10', '#frt-c11', '#frt-c12'] }] },
        { say: 'The median is 12 minutes; the mean, 35, is pulled up by one slow reply.', show: ['first replies · 3 Mar', 'median 12 min', 'median first response'], para: 1,
          fx: [{ pulse: 'median first response.select percentile_cont(0.5)' }, { pulse: 'median 12 min', tone: 'good', at: 500 }] },
        { say: 'LEAD() would pair Ada with her own follow-up: 1 minute.', show: ['LEAD() pairs Ada'], para: 2,
          fx: [{ pulse: 'LEAD() pairs Ada', tone: 'bad' }, { cross: 'LEAD() pairs Ada', at: 500 }] },
        { say: 'c13 never got a reply, so report the reply rate beside the median.', show: ['first replies · 3 Mar', 'reply rate 3 of 4'], para: 2,
          fx: [{ pulse: '#frt-c13', tone: 'warn' }, { pulse: 'reply rate 3 of 4', at: 400 }] },
      ],
      scene: { view: 'frt', note: 'Median first-response time over four DMs: 12, 90 and 3 minutes and one unanswered chat.' },
      task: { kind: 'sql', title: 'Median first-response time over 1:1 chats',
        prompt: `<code>fct_messages</code> here holds the 3 March partition. For each <b>1:1 chat</b> (<code>conv_kind = 'dm'</code>), the first-response time is the minutes from its first message to the first message by <b>the other person</b>. Return <b>one row</b>, columns <code>dm_chats</code> (DMs in the table), <code>replied</code> (DMs with a reply) and <code>median_frt_min</code> (the median over the replied DMs). SQLite has no <code>MEDIAN</code> or <code>percentile_cont</code>: number the values with a window function and take the middle one (or the mean of the middle two).`,
        setup: `CREATE TABLE fct_messages (sent_date TEXT, message_id INTEGER, conversation_key TEXT, sender_key INTEGER,
  seq INTEGER, sent_at TEXT, conv_kind TEXT, msg_kind TEXT);
INSERT INTO fct_messages VALUES
 ('2026-03-03', 104, 'c11', 3, 1, '2026-03-03 09:00:00', 'dm', 'user'),
 ('2026-03-03', 105, 'c11', 4, 2, '2026-03-03 10:30:00', 'dm', 'user'),
 ('2026-03-03', 106, 'c10', 1, 1, '2026-03-03 11:00:00', 'dm', 'user'),
 ('2026-03-03', 107, 'c10', 1, 2, '2026-03-03 11:01:00', 'dm', 'user'),
 ('2026-03-03', 108, 'c10', 2, 3, '2026-03-03 11:12:00', 'dm', 'user'),
 ('2026-03-03', 109, 'c20', NULL, NULL, '2026-03-03 12:00:00', 'group', 'system'),
 ('2026-03-03', 110, 'c20', 1, 4, '2026-03-03 12:05:00', 'group', 'user'),
 ('2026-03-03', 111, 'c20', 4, 5, '2026-03-03 12:06:00', 'group', 'user'),
 ('2026-03-03', 112, 'c12', 4, 1, '2026-03-03 14:00:00', 'dm', 'user'),
 ('2026-03-03', 113, 'c12', 2, 2, '2026-03-03 14:03:00', 'dm', 'user'),
 ('2026-03-03', 114, 'c13', 1, 1, '2026-03-03 16:00:00', 'dm', 'user'),
 ('2026-03-03', 115, 'c20', 2, 6, '2026-03-03 18:30:00', 'group', 'user'),
 ('2026-03-03', 116, 'c10', 2, 4, '2026-03-03 20:00:00', 'dm', 'user'),
 ('2026-03-03', 117, 'c10', 1, 5, '2026-03-03 21:30:00', 'dm', 'user');`,
        tables: ['fct_messages'],
        starter: `SELECT conversation_key, sender_key, sent_at,
  LEAD(sent_at) OVER (PARTITION BY conversation_key
                      ORDER BY seq) AS next_at
FROM fct_messages
WHERE conv_kind = 'dm'
ORDER BY conversation_key, seq;`,
        solution: `WITH first_msg AS (
  SELECT conversation_key, sender_key, sent_at
  FROM (SELECT m.*, ROW_NUMBER() OVER (PARTITION BY conversation_key
                                       ORDER BY seq) AS rn
        FROM fct_messages m
        WHERE conv_kind = 'dm')
  WHERE rn = 1),
frt AS (
  SELECT f.conversation_key,
    (strftime('%s', MIN(r.sent_at)) - strftime('%s', f.sent_at)) / 60.0 AS frt_min
  FROM first_msg f
  LEFT JOIN fct_messages r
    ON r.conversation_key = f.conversation_key
   AND r.sender_key <> f.sender_key
  GROUP BY f.conversation_key, f.sent_at),
ranked AS (
  SELECT frt_min,
    ROW_NUMBER() OVER (ORDER BY frt_min) AS rn,
    COUNT(*) OVER () AS n
  FROM frt
  WHERE frt_min IS NOT NULL)
SELECT (SELECT COUNT(*) FROM frt) AS dm_chats,
  (SELECT COUNT(*) FROM frt WHERE frt_min IS NOT NULL) AS replied,
  (SELECT AVG(frt_min) FROM ranked
   WHERE rn IN ((n + 1) / 2, (n + 2) / 2)) AS median_frt_min;`,
        hints: [
          'The starter’s <code>LEAD</code> pairs Ada’s 11:00 in c10 with her own 11:01. The reply is the earliest message <b>from someone else</b>: find each chat’s opener, then <code>MIN(sent_at)</code> over messages with a different <code>sender_key</code>.',
          'Use a <code>LEFT JOIN</code> so c13 (no reply) is still counted in <code>dm_chats</code>, with a NULL time; leave it out of the median.',
          'Median: <code>ROW_NUMBER() OVER (ORDER BY frt_min) AS rn</code> and <code>COUNT(*) OVER () AS n</code>, then average the rows with <code>rn IN ((n + 1) / 2, (n + 2) / 2)</code>. With integer division that picks the middle row for odd <code>n</code> and the middle two for even <code>n</code>.',
        ],
        explain: `4 DMs, 3 replied, median 12 minutes (from 3, 12 and 90). <code>LEAD</code> gives c10 1 minute and the median becomes 3. The mean is 35, pulled up by Dev’s 90-minute reply. Including the group chat c20 adds Dev’s 1-minute reply to Ada and the median falls to 7.5; so does ranking c13’s NULL as a value.` },
    },

    { // 7 — NUMBERS / curveball: scale (huge group)
      chapter: 'numbers', short: 'Huge group',
      title: 'Curveball: a 100,000-member group',
      body: [
        `<em>“We now allow communities of 100,000 members.”</em> Take c99: 200,000 messages a day of about 200 bytes. With 10-day buckets its partition holds 2 M rows and <b>400 MB</b>, far above a common Cassandra rule of thumb of keeping partitions under about 100 MB. Large partitions make reads, repairs and compaction slow, and pile load onto the few replicas that own them.`,
        `The bigger problem is <span class="term">fan-out</span>. If every message is written into each member’s inbox (fan-out on write, fine for a 1:1 chat), c99 needs 200,000 × 99,999 ≈ <b>2 × 10¹⁰</b> inbox writes a day, about 231,000 a second. Large groups flip to <b>fan-out on read</b>: members read the conversation, the inbox stores only a pointer, and the unread badge is still <code>last_seq − last_read_seq</code> with no per-member write. Push notifications go to online members first, and the rest are batched.`,
        `Bucket width becomes per conversation: store it on the conversation row, so c99 uses 1-day buckets (40 MB) while c20 keeps 10. The seq counter is fine at 2.3 writes a second. Only a livestream-style chat at thousands a second would need to give up the counter for time-ordered ids (see the Hot Keys &amp; Write Sharding lesson).`,
      ],
      callout: { kind: 'insight', text: 'Small conversations fan out on write; huge ones fan out on read. The read pointer is what makes the second cheap.' },
      calc: {
        title: 'One conversation: partition size and fan-out',
        intro: 'Size of one (conversation, bucket) partition, and the cost of copying each message to every member.',
        inputs: [
          { id: 'msgs', label: 'Messages a day in the conversation', min: 1000, max: 10000000, step: 1000, value: 200000, log: true, fmt: fmt.int },
          { id: 'bytes', label: 'Average message size', min: 50, max: 2000, step: 10, value: 200, unit: 'B' },
          { id: 'days', label: 'Bucket width', min: 1, max: 30, step: 1, value: 10, unit: 'days' },
          { id: 'members', label: 'Members', min: 2, max: 1000000, step: 1, value: 100000, log: true, fmt: fmt.int },
        ],
        outputs: [
          { label: 'Partition size per bucket', value: v => part(v).size, fmt: mb, tone: v => (part(v).size > 100e6 ? 'bad' : part(v).size > 50e6 ? 'warn' : 'good') },
          { label: 'Rows per partition', value: v => part(v).rows, fmt: fmt.big },
          { label: 'Fan-out-on-write inbox writes per second', value: v => part(v).fanout, fmt: fmt.big, tone: v => (part(v).fanout > 10000 ? 'bad' : null) },
        ],
        bars: {
          title: 'Partition size (MB)',
          fmt: n => fmt.dec(n, n < 10 ? 1 : 0),
          items: v => { const r = part(v); return [
            { label: `${v.days}-day bucket`, value: r.size / 1e6, tone: r.size > 100e6 ? 'bad' : 'good' },
            { label: '1-day bucket', value: r.day1 / 1e6, tone: r.day1 > 100e6 ? 'bad' : 'good' },
            { label: '~100 MB rule of thumb', value: 100 },
          ]; },
        },
        note: v => {
          const r = part(v);
          return r.size > 100e6
            ? `Each partition grows to <b>${mb(r.size)}</b>. Narrow the bucket: <b>${fmt.int(Math.max(1, Math.floor(100e6 / r.day1)))}</b> day${Math.floor(100e6 / r.day1) > 1 ? 's' : ''} or less keeps it under 100 MB${r.day1 > 100e6 ? ', and even one day is too big, so bucket by hour' : ''}.`
            : `Each partition stays at <b>${mb(r.size)}</b>. Fan-out on write would cost <b>${fmt.big(r.fanout)}</b> inbox writes a second.`;
        },
      },
      aside: [
        { kind: 'interview', text: `“A celebrity creates a group with a million followers” is the standard follow-up. Strong answers quantify the partition size and the fan-out, switch large groups to fan-out on read, and point out that the watermark design already makes unread counts free.` },
        { kind: 'gotcha', text: `The ~100 MB figure is a long-standing Cassandra rule of thumb, not a hard limit; newer versions cope with more, and other stores differ. The point is that partitions must be bounded by design, not by luck.` },
      ],
      changes: ['~ bucket width per conversation (stored on conversations)', '~ big groups: fan-out on read; inbox holds a pointer'],
      metrics: { chMsgs: '200,000 / day', chKey: '((conv, day), seq)', grain: 'message', anomalies: '400 MB partition' },
      beats: [
        { say: 'c99 sends 200,000 messages a day; a 10-day partition reaches 400 MB.', show: ['one huge group', 'partition (c99, 2051)'], para: 0,
          fx: [{ sweep: ['partition (c99, 2051).messages a day', 'partition (c99, 2051).× 10 days × 200 b', 'partition (c99, 2051).partition size'] }, { tag: ['partition (c99, 2051)', 'too big'], tone: 'bad', at: 1000 }] },
        { say: 'Copying each message into 100,000 inboxes is 2 × 10¹⁰ writes a day.', show: ['fan-out on write'], para: 1,
          fx: [{ pulse: 'fan-out on write', tone: 'bad' }] },
        { say: 'Big groups flip to fan-out on read; the unread badge needs no write at all.', show: ['fan-out on read', 'unread = last_seq'], para: 1,
          fx: [{ pulse: 'fan-out on read', tone: 'good' }, { pulse: 'unread = last_seq', tone: 'good', at: 500 }] },
        { say: 'Narrow the bucket for this chat: one day is 40 MB.', show: ['big chats: 1-day buckets', 'store the bucket width'], para: 2,
          fx: [{ pulse: 'big chats: 1-day buckets', tone: 'good' }, { pulse: 'store the bucket width', at: 500 }] },
        { say: 'The seq counter is fine at 2.3 writes a second; only a livestream would outgrow it.', show: ['seq counter', 'livestream at 1,000/s'], para: 2,
          fx: [{ pulse: 'seq counter' }, { pulse: 'livestream at 1,000/s', at: 500 }] },
        { say: 'Small chats write to inboxes; huge chats are read where they are.', show: ['small chats:'], para: 1,
          fx: [{ pulse: 'small chats:' }] },
      ],
      scene: { view: 'hot', note: 'A 100,000-member group: 400 MB partitions and 2 × 10¹⁰ inbox writes a day; smaller buckets and fan-out on read.' },
    },

    { // 8 — TRADEOFF / curveball: change (edits, deletes, retention)
      chapter: 'tradeoff', short: 'Edits & TTL',
      title: 'Curveball: edit, delete for everyone, retention',
      body: [
        `<em>“Users can now edit messages and delete them for everyone.”</em> On 4 March Ben edits message 6 and Dev deletes message 5. An edit <b>overwrites the row in place</b> under the same key, with new text and an <code>edited_at</code>. A delete for everyone leaves a <span class="term">tombstone</span>: the body is removed, the row and its <code>seq</code> stay, and devices show “message deleted”. Keeping seq stable keeps unread counts and read pointers correct.`,
        `But a phone that synced up to seq 6 will never re-fetch rows 5 and 6. So each change is also appended to a per-conversation <b>change log</b> with its own <code>change_seq</code>: (1, seq 6, edit) and (2, seq 5, delete). Devices sync “messages after my seq” and “changes after my change_seq”. If compliance needs edit history, keep old versions in a separate table instead of overwriting.`,
        `<em>“Workspaces can set 90-day retention.”</em> Because partitions are time buckets, expiry drops whole old partitions, which is cheap. Per-row TTLs work too, but they leave tombstones that compaction must clear. The warehouse holds no bodies, so its message facts stay; deleted messages keep counting as sent.`,
      ],
      callout: { kind: 'tip', text: 'Never renumber. Edits and deletes change content, not position; a separate change log tells devices what changed.' },
      aside: [
        { kind: 'interview', text: `Strong answers keep the message’s identity (conversation, seq) stable, explain how offline devices learn about edits, and connect retention to the bucket design. Weak answers physically delete the row and leave gaps that look like lost messages.` },
        { kind: 'gotcha', text: `Retention and legal hold conflict: a workspace under investigation must not lose data on schedule. Model holds as a flag that blocks expiry of a conversation’s buckets (see Soft Delete, Audit &amp; GDPR).` },
      ],
      changes: ['+ messages: edited_at, deleted_at', '+ changes (conversation_id, change_seq, seq, kind, at)', '~ retention: drop old buckets'],
      metrics: { chMsgs: '6 in c20 · 1 deleted', chKey: '(conv, change_seq)', grain: 'message', anomalies: 0 },
      beats: [
        { say: 'Ben edits message 6: the row is overwritten under the same key.', show: ['partition (c20, 2051)'], para: 0,
          fx: [{ relabel: ['#b-6', 'Booked the cabin (Fri–Sun)'] }, { relabel: ['#s-6', 'edited'], at: 300 }, { pulse: '#e-6', at: 500 }] },
        { say: 'Dev deletes message 5 for everyone: the body goes, the row and its seq stay.', show: ['partition (c20, 2051)', 'delete for everyone'], para: 0,
          fx: [{ relabel: ['#b-5', '(deleted)'] }, { relabel: ['#s-5', 'tombstone'], at: 300 }, { pulse: 'delete for everyone', tone: 'warn', at: 600 }] },
        { say: 'Each change is appended to the conversation’s change log.', show: ['changes (c20)', 'partition (c20, 2051)'], para: 1,
          fx: [{ fill: '#ch-1' }, { fill: '#ch-2', at: 500 }, { fly: ['partition (c20, 2051)', 'changes (c20)'], kind: 'write', label: 'edit, delete', at: 200 }] },
        { say: 'Devices sync changes after their change_seq; unread math is untouched.', show: ['devices sync changes', 'seq never moves'], para: 1,
          fx: [{ pulse: 'devices sync changes' }, { pulse: 'seq never moves', tone: 'good', at: 500 }] },
        { say: 'Retention drops whole old time buckets; per-row TTLs leave tombstones.', show: ['retention: 90 days', 'time buckets →', 'per-row TTL'], para: 2,
          fx: [{ pulse: 'time buckets →', tone: 'good' }, { pulse: 'per-row TTL', tone: 'warn', at: 500 }] },
        { say: 'The warehouse keeps metadata only, so its counts do not change.', show: ['the warehouse keeps metadata'], para: 2,
          fx: [{ pulse: 'the warehouse keeps metadata' }] },
      ],
      scene: { view: 'edits', note: 'Edits overwrite in place, deletes leave tombstones, a change log drives sync; retention drops old buckets.' },
    },

    { // 9 — INSIGHT / follow-up quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'The follow-up round',
      body: [
        `With the model on the board, the interviewer fires short follow-ups. Answer each from a table you drew: <code>seq</code>, <code>last_read_seq</code>, the change log, <code>fct_user_day</code>.`,
        `Try the practice set below before reading the recap.`,
      ],
      callout: { kind: 'tip', text: 'Point at the board when you answer: “that’s a range read on seq”, “that’s a comparison with last_read_seq”.' },
      aside: [
        { kind: 'interview', text: `These follow-ups check whether your counters and keys work together. If one exposes a hole, amend the model out loud; interviewers reward a candidate who notices and fixes a gap.` },
      ],
      quiz: [
        {
          q: `Why give each message a per-conversation <code>seq</code> instead of ordering by <code>sent_at</code>?`,
          answer: 1,
          options: [
            { text: 'Integers take less space than timestamps on disk', why: 'Storage is a minor detail; both are 8 bytes in most systems. The reason is correctness of order.' },
            { text: 'Clocks disagree and tie; seq gives one order per chat and shows gaps', why: 'Right. Device and server clocks drift and collide; a counter per conversation gives a total order, and a missing number tells a device it missed a message.' },
            { text: 'seq makes every message id unique across the whole system', why: 'seq is unique only within a conversation (c10 and c20 both have a seq 1). Global uniqueness comes from message_id.' },
            { text: 'Wide-column stores cannot sort rows by a timestamp', why: 'They can: a timestamp works as a clustering key. The problem is that timestamps from many clocks do not give a reliable order.' },
          ],
        },
        {
          q: `Dev’s phone was offline for two days. Its last synced message in c20 is seq 5. How does it catch up?`,
          answer: 3,
          options: [
            { text: 'Download the whole conversation again and dedupe on the phone', why: 'Correct but wasteful: an active group may have years of messages. The seq exists so the phone can ask for only what it lacks.' },
            { text: 'Ask for messages with sent_at after its last sync time', why: 'Clock skew and late writes can give a new message an earlier timestamp, and it would be skipped. Sync by seq, not by time.' },
            { text: 'Read every member’s last_read_seq to work out what changed', why: 'Read pointers say what others have read, not what was sent or edited. They cannot reconstruct missing messages.' },
            { text: 'Ask for seq > 5, then for changes after its last change_seq', why: 'Right. A range read on the clustering key returns the new messages; the change log returns edits and deletes to rows it already has.' },
          ],
        },
        {
          q: `A 5,000-member group wants “read by N” under each message. How do you store it?`,
          answer: 0,
          options: [
            { text: 'Per member last_read_seq; N = pointers ≥ the message’s seq', why: 'Right. One number per member covers every message: reading moves one pointer, and “read by” is a count over 5,000 pointers, cacheable per conversation.' },
            { text: 'One receipt row per member for every message', why: 'Every message creates up to 5,000 rows, and opening a chat writes a row per message read. It explodes in exactly the groups that asked for it.' },
            { text: 'A read counter on each message, incremented by every reader', why: 'Opening a chat increments dozens of hot counters at once, retries double-count, and you cannot tell who read it.' },
            { text: 'Nothing stored: derive it from app-open events in the warehouse', why: 'An app open does not say which messages were seen, and the warehouse is hours behind the live badge.' },
          ],
        },
        {
          q: `Messages per DAU fell from 2.6 to 2.1 in the week web users started counting towards DAU. What do you tell the PM?`,
          answer: 2,
          options: [
            { text: 'Engagement dropped 19%: investigate the latest app release', why: 'The release may be innocent: the denominator changed definition the same week, so the two numbers are not comparable.' },
            { text: 'Switch to messages per sender, which is more stable', why: 'Per sender ignores everyone who reads without sending, so it hides exactly the users the change added.' },
            { text: 'DAU changed definition; restate the history with web included before comparing', why: 'Right. A ratio moves when its denominator is redefined. Recompute earlier weeks under the new definition, then compare like with like.' },
            { text: 'Web messages arrive late; wait for the late data to load', why: 'Late data would lower the numerator for a few days, not add users to DAU. The new denominator explains the drop.' },
          ],
        },
      ],
      metrics: { chMsgs: '13 on 3 Mar', chKey: '(conversation_id, seq)', grain: 'message', anomalies: 0 },
      beats: [
        { say: 'The interviewer starts the follow-up round.', show: ['follow-up round'], para: 0,
          fx: [{ pulse: 'follow-up round' }] },
        { say: 'Why seq rather than timestamps?', show: ['why seq'], para: 0,
          fx: [{ pulse: 'why seq' }] },
        { say: 'How does an offline phone catch up, and how do receipts scale?', show: ['a phone offline', 'read by 37'], para: 0,
          fx: [{ pulse: 'a phone offline' }, { pulse: 'read by 37', at: 500 }] },
        { say: 'And why did messages per DAU move?', show: ['messages per DAU fell'], para: 1,
          fx: [{ pulse: 'messages per DAU fell', tone: 'warn' }] },
      ],
      scene: { view: 'drill', note: 'Four follow-up questions on the chat model.' },
    },

    { // 10 — RECAP / rubric
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer showed',
      body: [
        `The model: <b>conversations</b> with a <code>last_seq</code> counter, <b>memberships</b> as join and leave history with a <code>last_read_seq</code> watermark, and <b>messages</b> keyed by <code>(conversation_id, seq)</code>, stored in a wide-column table partitioned by <code>(conversation_id, bucket)</code> and clustered by seq. In the warehouse, a message fact and a user-day fact. 3 March: 2.6 messages per DAU, median first response 12 minutes.`,
        `The three mistakes candidates make on this prompt: (1) ordering by device timestamps, with no idempotency key for retries; (2) read receipts as a row per member per message, or unread counts as a COUNT over messages; (3) one partition per conversation forever, which fails for a busy group. Then the curveballs: fan out on read for huge groups, and keep seq stable under edits and deletes.`,
      ],
      callout: { kind: 'insight', text: 'Order within a conversation, history in memberships, one read pointer per member, partitions bounded in size.' },
      aside: [
        { kind: 'interview', text: `Interviewers score: scoping questions about group size and ordering, keys that match the access patterns, numbers for partition size and fan-out, and SQL whose denominator is right. Mention the trade-off you did not take and why.` },
        { kind: 'tryit', text: `Redo it from a blank page in 35 minutes, then change one requirement: Slack-style threads (replies inside a message). Where does the thread live: its own conversation, or a parent_seq on messages? Which access pattern decides?` },
      ],
      metrics: { chMsgs: '13 on 3 Mar', chKey: '((conv, bucket), seq)', grain: 'message', anomalies: 0 },
      beats: [
        { say: 'A strong answer: seq plus an idempotency key, membership history, a read watermark, bounded partitions.', show: ['strong answer'], para: 0,
          fx: [{ sweep: ['per-conversation seq', 'membership rows with join', 'read watermark', 'partition by (conversation'] }] },
        { say: 'A weak one orders by device clocks and stores a receipt per member per message.', show: ['weak answer'], para: 1,
          fx: [{ sweep: ['orders messages by device', 'a members array', 'a receipt row per member', 'one partition per chat'] }, { cross: 'a receipt row per member', at: 1200 }] },
        { say: 'The numbers: 2.6 messages per DAU, median first response 12 minutes.', show: ['3 Mar: 2.6 messages'], para: 0,
          fx: [{ pulse: '3 Mar: 2.6 messages', tone: 'good' }] },
        { say: 'And the curveballs: fan out on read for huge groups; a change log for edits.', show: ['huge group: smaller buckets'], para: 1,
          fx: [{ pulse: 'huge group: smaller buckets' }] },
      ],
      scene: { view: 'recap', note: 'Strong and weak signals for the chat case, the key numbers and the curveballs.' },
    },
  ],
};
