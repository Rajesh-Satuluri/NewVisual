/* case-chat-messaging-scene.js — "Case: Chat & Messaging", on the flat schema
   canvas (engine/schema2d.js), reusing the result GRID and SQL card from
   sql-window-patterns-scene.js.

   One story (all times UTC, 2026; bucket 2051 = epoch days 20510–20519,
   26 Feb – 7 Mar):
     c20 group "trip": Ada, Ben, Cleo joined 2 Mar 09:00 (joined_seq 1);
       Dev joined 3 Mar 12:00 (joined_seq 4); Cleo left 4 Mar 18:00.
       seq 1 Ada 2 Mar 09:05 · 2 Ben 09:07 · 3 Cleo 09:20 ·
       4 Ada 3 Mar 12:05 · 5 Dev 12:06 · 6 Ben 18:30.  last_seq 6.
       last_read_seq: Ada 6, Ben 6, Cleo 3, Dev 5 → Dev unread 1.
     DMs on 3 Mar: c10 Ada→Ben 11:00, Ada 11:01, Ben 11:12, Ben 20:00, Ada 21:30;
       c11 Cleo 09:00 → Dev 10:30; c12 Dev 14:00 → Ben 14:03; c13 Ada 16:00, no reply.
     3 Mar: 13 messages (Ada 5, Ben 4, Dev 3, Cleo 1, Eve 0), DAU 5 → 2.6 per
       DAU (3.25 per sender). First responses 12, 90, 3 min → median 12, mean 35.
     Huge group c99: 100,000 members, 200,000 messages a day, 200 B each.

   Views: 'prompt', 'entities', 'oltp', 'storage', 'star', 'perdau', 'frt',
   'hot', 'edits', 'drill', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';
import { grid, sqlCard } from './sql-window-patterns-scene.js';

const SLUG = 'case-chat-messaging';

export function renderCaseChatMessagingScene(snap) {
  const view = snap.view || 'recap';
  let body = '';
  const done = (aria) => assemble({ slug: SLUG, aria, body, note: snap.note });

  /* ── prompt: the question and the clarifying round ───────────────────── */
  if (view === 'prompt') {
    body += band(30, 22, 980, 92, 'the prompt', { sub: '“Design the data model for a chat app like WhatsApp or Slack. Then write SQL for messages per DAU and response time.”', delay: 0 });
    body += grid(59, 134, { name: 'clarify first', icon: 'search', tone: 'accent', delay: 0.3,
      cols: [{ h: 'you ask', w: 330 }, { h: 'we agree', w: 570 }],
      rows: [
        { c: ['1:1 or groups?', 'both; groups up to 1,000 members for now'], key: 'q-groups' },
        { c: ['Scale?', '50 M DAU, about 1 B messages a day'], key: 'q-scale' },
        { c: ['Features?', 'read receipts, unread counts, sync across devices'], key: 'q-features' },
        { c: ['Ordering?', 'strict within a conversation, not across them'], key: 'q-order' },
        { c: ['Retention?', 'keep messages forever, for now'], key: 'q-retention' },
        { c: ['Which metrics?', 'messages per DAU · median first-response time'], key: 'q-metrics' },
      ] }).svg;
    body += chip(290, 440, 'DAU: opened the app that UTC day', { icon: 'app', iconVar: '--accent', w: 400, delay: 1.0 });
    body += chip(750, 440, 'message: sent by a user, not a system notice', { icon: 'sliders', iconVar: '--amber', w: 400, delay: 1.1 });
    body += caption(VW / 2, 545, 'Group size, ordering and retention decide the storage; the metric definitions decide the analytics model.', { delay: 1.3 });
    return done('The chat interview prompt and the clarifying questions with agreed assumptions');
  }

  /* ── entities: nouns, cardinality, access patterns ───────────────────── */
  if (view === 'entities') {
    const us = tableCard(40, 60, { name: 'users', icon: 'app', tone: 'slate', w: 240, delay: 0,
      cols: [{ name: 'Ada, Ben, Cleo, Dev, Eve' }, { name: '5 users' }] });
    const me = tableCard(410, 60, { name: 'memberships', icon: 'merge', tone: 'violet', w: 240, delay: 0.2,
      cols: [{ name: 'c20 · Dev · joined 3 Mar' }, { name: 'c20 · Cleo · left 4 Mar' }] });
    const co = tableCard(780, 60, { name: 'conversations', icon: 'folder', tone: 'accent', w: 230, delay: 0.4,
      cols: [{ name: 'c10 · dm · Ada–Ben' }, { name: 'c20 · group · trip' }] });
    const ms = tableCard(410, 280, { name: 'messages', icon: 'listOrdered', tone: 'green', w: 240, delay: 0.6,
      cols: [{ name: 'c20 · seq 5 · Dev' }, { name: 'c10 · seq 1 · Ada' }] });
    body += us.svg + me.svg + co.svg + ms.svg;
    body += connector({ x: us.right, y: us.headCy, side: 'right' }, { x: me.left, y: me.headCy, side: 'left' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: co.left, y: co.headCy, side: 'left' }, { x: me.right, y: me.headCy, side: 'right' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: us.right, y: us.rowCy(1), side: 'right' }, { x: ms.left, y: ms.rowCy(0), side: 'left' }, { from: 'one', to: 'many', label: 'sends', delay: 1.0 }).svg;
    body += connector({ x: co.left, y: co.rowCy(1), side: 'left' }, { x: ms.right, y: ms.rowCy(0), side: 'right' }, { from: 'one', to: 'many', label: 'holds', delay: 1.1 }).svg;
    body += chip(185, 450, 'send · append to a conversation', { icon: 'bolt', iconVar: '--amber', w: 310, delay: 1.3 });
    body += chip(520, 450, 'open chat · latest 50 by seq', { icon: 'search', iconVar: '--accent', w: 310, delay: 1.4 });
    body += chip(855, 450, 'inbox · my chats by last activity', { icon: 'listOrdered', iconVar: '--accent', w: 310, delay: 1.5 });
    body += chip(350, 494, 'sync · everything after seq N', { icon: 'replay', iconVar: '--violet', w: 310, delay: 1.6 });
    body += chip(690, 494, 'badge · unread per conversation', { icon: 'target', iconVar: '--red', w: 310, delay: 1.7 });
    body += caption(VW / 2, 555, 'Users and conversations are many-to-many through memberships; every message belongs to one conversation.', { delay: 1.9 });
    return done('Chat entities with cardinalities and the five access patterns');
  }

  /* ── oltp: conversations, memberships, messages ──────────────────────── */
  if (view === 'oltp') {
    const co = tableCard(30, 40, { name: 'conversations', icon: 'folder', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'conversation_id', type: 'bigint', key: true },
        { name: 'kind', type: 'dm | group' },
        { name: 'title', type: 'text' },
        { name: 'last_seq', type: 'bigint', hot: true },
        { name: 'last_msg_at', type: 'timestamptz' },
      ] });
    const me = tableCard(370, 40, { name: 'memberships', icon: 'merge', tone: 'violet', w: 310, delay: 0.2,
      cols: [
        { name: 'conversation_id', type: 'bigint', key: true },
        { name: 'user_id', type: 'bigint', key: true },
        { name: 'joined_at', type: 'timestamptz', key: true },
        { name: 'left_at', type: 'timestamptz' },
        { name: 'joined_seq', type: 'bigint' },
        { name: 'last_read_seq', type: 'bigint', hot: true },
      ] });
    const ms = tableCard(720, 40, { name: 'messages', icon: 'listOrdered', tone: 'green', w: 290, delay: 0.4,
      cols: [
        { name: 'conversation_id', type: 'bigint', key: true },
        { name: 'seq', type: 'bigint', key: true },
        { name: 'message_id', type: 'bigint' },
        { name: 'client_msg_id', type: 'uuid' },
        { name: 'sender_id', type: 'bigint', fk: true },
        { name: 'sent_at', type: 'timestamptz' },
        { name: 'body', type: 'text' },
      ] });
    body += co.svg + me.svg + ms.svg;
    body += connector({ x: co.right, y: co.rowCy(0), side: 'right' }, { x: me.left, y: me.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += grid(30, 300, { name: 'c20 members', icon: 'app', tone: 'violet', delay: 0.8,
      cols: [{ h: 'user', w: 80 }, { h: 'joined_at', w: 130 }, { h: 'left_at', w: 120 }, { h: 'joined_seq', w: 100, end: true }, { h: 'last_read', w: 100, end: true }],
      rows: [
        { c: ['Ada', '2 Mar 09:00', '—', '1', { t: '6', key: 'lr-ada' }], key: 'm-ada' },
        { c: ['Ben', '2 Mar 09:00', '—', '1', { t: '6', key: 'lr-ben' }], key: 'm-ben' },
        { c: ['Cleo', '2 Mar 09:00', { t: '4 Mar 18:00', key: 'left-cleo' }, '1', { t: '3', key: 'lr-cleo' }], key: 'm-cleo' },
        { c: ['Dev', { t: '3 Mar 12:00', key: 'join-dev' }, '—', { t: '4', key: 'js-dev' }, { t: '5', key: 'lr-dev' }], key: 'm-dev' },
      ] }).svg;
    body += chip(800, 350, 'seq = last_seq + 1, in the same transaction', { icon: 'listOrdered', iconVar: '--accent', w: 390, delay: 1.1 });
    body += chip(800, 395, 'UNIQUE (conversation_id, client_msg_id)', { icon: 'key', iconVar: '--amber', w: 390, delay: 1.2 });
    body += chip(800, 440, 'unread = last_seq − last_read_seq', { icon: 'target', iconVar: '--violet', w: 390, delay: 1.3 });
    body += chip(800, 485, 'Dev: 6 − 5 = 1 unread', { icon: 'app', iconVar: '--green', w: 390, delay: 1.4 });
    body += caption(VW / 2, 548, 'Membership is history: a row per stay, with when it started and ended. Read state is one number per member.', { delay: 1.6 });
    return done('Conversations, memberships with join and leave history, and messages with per-conversation seq');
  }

  /* ── storage: wide-column partition per conversation and bucket ──────── */
  if (view === 'storage') {
    body += sqlCard(30, 40, { name: 'messages_by_conv', w: 470, delay: 0, tone: 'green', lines: [
      'CREATE TABLE messages_by_conv (',
      '  conversation_id bigint,',
      '  bucket int,',
      '  seq bigint,',
      '  sender_id bigint,',
      '  sent_at timestamp,',
      '  body text,',
      '  PRIMARY KEY ((conversation_id, bucket), seq)',
      ') WITH CLUSTERING ORDER BY (seq DESC);',
    ] }).svg;
    body += grid(540, 40, { name: 'partition (c20, 2051)', icon: 'layers', tone: 'green', delay: 0.5,
      cols: [{ h: 'seq', w: 60 }, { h: 'sender', w: 80 }, { h: 'sent_at', w: 120 }, { h: 'body', w: 160 }],
      rows: [
        { c: ['6', 'Ben', '3 Mar 18:30', 'Booked the cabin'], key: 'p-6' },
        { c: ['5', 'Dev', '3 Mar 12:06', 'Hi all'], key: 'p-5' },
        { c: ['4', 'Ada', '3 Mar 12:05', 'Welcome Dev'], key: 'p-4' },
        { c: ['3', 'Cleo', '2 Mar 09:20', 'I’m in'], key: 'p-3' },
        { c: ['2', 'Ben', '2 Mar 09:07', 'Yes!'], key: 'p-2' },
        { c: ['1', 'Ada', '2 Mar 09:05', 'Trip on Fri?'], key: 'p-1' },
      ] }).svg;
    body += chip(265, 352, 'bucket 2051 = 26 Feb – 7 Mar (10 days)', { icon: 'clock', iconVar: '--accent', w: 440, delay: 0.9 });
    body += chip(265, 397, 'partition = one conversation × 10 days', { icon: 'layers', iconVar: '--violet', w: 440, delay: 1.0 });
    body += chip(775, 340, 'open chat: newest 50, one partition', { icon: 'search', iconVar: '--accent', w: 420, delay: 1.1 });
    body += chip(775, 385, 'Dev’s phone syncs: seq > 5 → 6', { icon: 'replay', iconVar: '--green', w: 420, delay: 1.2 });
    body += chip(775, 430, 'quiet chat? walk back bucket by bucket', { icon: 'clock', iconVar: '--amber', w: 420, delay: 1.3 });
    body += chip(VW / 2, 478, 'SELECT … WHERE conversation_id = 20 AND bucket = 2051 ORDER BY seq DESC LIMIT 50', { icon: 'search', iconVar: '--accent', w: 680, delay: 1.4 });
    body += caption(VW / 2, 548, 'Messages of one chat and one 10-day window live together, sorted by seq: opening a chat is one partition read.', { delay: 1.6 });
    return done('Messages in a wide-column table partitioned by conversation and time bucket, clustered by seq');
  }

  /* ── star: message facts, user-day facts, dimensions ─────────────────── */
  if (view === 'star') {
    const dd = tableCard(30, 40, { name: 'dim_date', icon: 'clock', tone: 'slate', w: 290, delay: 0,
      cols: [
        { name: 'date', type: 'date', key: true },
        { name: 'iso_week', type: 'int' },
        { name: 'day_of_week', type: 'int' },
      ] });
    const du = tableCard(30, 250, { name: 'dim_user', icon: 'app', tone: 'slate', w: 290, delay: 0.1,
      cols: [
        { name: 'user_key', type: 'bigint', key: true },
        { name: 'user_id', type: 'bigint' },
        { name: 'country', type: 'text' },
        { name: 'signup_date', type: 'date' },
      ] });
    const f = tableCard(370, 40, { name: 'fct_messages', icon: 'listOrdered', tone: 'green', w: 300, delay: 0.3,
      cols: [
        { name: 'sent_date', type: 'date', fk: true },
        { name: 'message_id', type: 'bigint' },
        { name: 'conversation_key', type: 'bigint', fk: true },
        { name: 'sender_key', type: 'bigint', fk: true },
        { name: 'seq', type: 'bigint' },
        { name: 'sent_at', type: 'timestamp' },
        { name: 'conv_kind', type: 'dm | group' },
      ] });
    const dc = tableCard(720, 40, { name: 'dim_conversation', icon: 'folder', tone: 'violet', w: 290, delay: 0.5,
      cols: [
        { name: 'conversation_key', type: 'bigint', key: true },
        { name: 'conversation_id', type: 'bigint' },
        { name: 'kind', type: 'text' },
        { name: 'created_date', type: 'date' },
      ] });
    const ud = tableCard(720, 270, { name: 'fct_user_day', icon: 'grid', tone: 'accent', w: 290, delay: 0.7,
      cols: [
        { name: 'activity_date', type: 'date', fk: true },
        { name: 'user_key', type: 'bigint', fk: true },
        { name: 'messages_sent', type: 'int', hot: true },
        { name: 'sessions', type: 'int' },
      ] });
    body += dd.svg + du.svg + f.svg + dc.svg + ud.svg;
    body += connector({ x: dd.right, y: dd.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: 0.9 }).svg;
    body += connector({ x: du.right, y: du.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(3), side: 'left' }, { from: 'one', to: 'many', delay: 1.0 }).svg;
    body += connector({ x: dc.left, y: dc.rowCy(0), side: 'left' }, { x: f.right, y: f.rowCy(2), side: 'right' }, { from: 'one', to: 'many', delay: 1.1 }).svg;
    body += chip(520, 345, 'fct_messages: one row per message sent', { icon: 'target', iconVar: '--green', w: 330, delay: 1.3 });
    body += chip(520, 390, 'fct_user_day: one row per active user-day', { icon: 'target', iconVar: '--accent', w: 330, delay: 1.4 });
    body += chip(520, 435, 'partition by date, cluster by conversation', { icon: 'layers', iconVar: '--violet', w: 330, delay: 1.5 });
    body += chip(520, 480, 'no message bodies in the warehouse', { icon: 'lock', iconVar: '--red', w: 330, delay: 1.6 });
    body += chip(865, 480, 'Σ messages_sent = rows in fct_messages', { icon: 'scale', iconVar: '--green', w: 300, delay: 1.7 });
    body += caption(VW / 2, 548, 'A transaction fact for messages and a user-day fact for activity, sharing date, user and conversation dimensions.', { delay: 1.9 });
    return done('A star schema: fct_messages and fct_user_day with date, user and conversation dimensions');
  }

  /* ── perdau: messages per DAU ────────────────────────────────────────── */
  if (view === 'perdau') {
    body += sqlCard(30, 40, { name: 'messages per DAU', w: 440, delay: 0, lines: [
      'SELECT activity_date,',
      '  SUM(messages_sent) * 1.0',
      '    / COUNT(*) AS msgs_per_dau',
      'FROM fct_user_day',
      "WHERE activity_date = '2026-03-03'",
      'GROUP BY activity_date;',
    ] }).svg;
    body += grid(560, 40, { name: 'fct_user_day · 3 Mar', icon: 'grid', tone: 'accent', delay: 0.5,
      cols: [{ h: 'user', w: 140 }, { h: 'messages_sent', w: 170, end: true }],
      rows: [
        { c: ['Ada', '5'], key: 'd-ada' },
        { c: ['Ben', '4'], key: 'd-ben' },
        { c: ['Cleo', '1'], key: 'd-cleo' },
        { c: ['Dev', '3'], key: 'd-dev' },
        { c: ['Eve', { t: '0', key: 'n-eve' }], key: 'd-eve' },
        { c: ['5 users', { t: '13', key: 'd-sum' }], key: 'd-tot', sep: true, em: [1] },
      ] }).svg;
    body += chip(250, 290, 'DAU 5 · 13 messages · 2.6 per DAU', { icon: 'check', iconVar: '--green', w: 420, delay: 0.9 });
    body += chip(250, 335, '÷ senders (4) → 3.25: Eve disappears', { icon: 'alert', iconVar: '--red', w: 420, delay: 1.0 });
    body += chip(250, 380, 'count user messages, not “Dev joined”', { icon: 'sliders', iconVar: '--amber', w: 420, delay: 1.1 });
    body += chip(250, 425, 'one zone for “3 Mar”: UTC here', { icon: 'clock', iconVar: '--violet', w: 420, delay: 1.2 });
    body += chip(735, 345, 'reconcile: 13 = rows in fct_messages', { icon: 'scale', iconVar: '--green', w: 360, delay: 1.3 });
    body += caption(VW / 2, 545, 'The denominator is everyone active, including Eve, who read and sent nothing. Dividing by senders hides her.', { delay: 1.5 });
    return done('Messages per DAU from the user-day table: 13 messages over 5 active users');
  }

  /* ── frt: median first-response time ─────────────────────────────────── */
  if (view === 'frt') {
    body += sqlCard(24, 30, { name: 'median first response', w: 470, delay: 0, lines: [
      'WITH first_msg AS (',
      '  SELECT DISTINCT ON (conversation_key)',
      '    conversation_key, sender_key, sent_at',
      '  FROM fct_messages',
      "  WHERE conv_kind = 'dm'",
      '  ORDER BY conversation_key, seq',
      '), reply AS (',
      '  SELECT f.conversation_key,',
      '    MIN(m.sent_at) - f.sent_at AS frt',
      '  FROM first_msg f',
      '  JOIN fct_messages m USING (conversation_key)',
      '  WHERE m.sender_key <> f.sender_key',
      '  GROUP BY f.conversation_key, f.sent_at',
      ')',
      'SELECT percentile_cont(0.5)',
      '  WITHIN GROUP (ORDER BY frt) AS median_frt',
      'FROM reply;',
    ] }).svg;
    body += grid(530, 30, { name: 'first replies · 3 Mar', icon: 'clock', tone: 'accent', delay: 0.6,
      cols: [{ h: 'chat', w: 60 }, { h: 'opener', w: 80 }, { h: 'opened', w: 80 }, { h: 'reply', w: 80 }, { h: 'frt', w: 90, end: true }],
      rows: [
        { c: ['c10', 'Ada', '11:00', { t: 'Ben 11:12', key: 'rp-c10' }, { t: '12 min', key: 'frt-c10' }], key: 'f-c10' },
        { c: ['c11', 'Cleo', '09:00', 'Dev 10:30', { t: '90 min', key: 'frt-c11' }], key: 'f-c11' },
        { c: ['c12', 'Dev', '14:00', 'Ben 14:03', { t: '3 min', key: 'frt-c12' }], key: 'f-c12' },
        { c: ['c13', 'Ada', '16:00', '—', { t: 'no reply', key: 'frt-c13' }], key: 'f-c13' },
      ] }).svg;
    body += chip(736, 270, 'median 12 min · mean 35 min', { icon: 'check', iconVar: '--green', w: 410, delay: 1.0 });
    body += chip(736, 315, 'LEAD() pairs Ada 11:00 with Ada 11:01', { icon: 'alert', iconVar: '--red', w: 410, delay: 1.1 });
    body += chip(736, 360, 'reply rate 3 of 4: report it alongside', { icon: 'target', iconVar: '--amber', w: 410, delay: 1.2 });
    body += chip(736, 405, 'BigQuery: APPROX_QUANTILES(frt_s, 2)[OFFSET(1)]', { icon: 'search', iconVar: '--violet', w: 410, delay: 1.3 });
    body += caption(VW / 2, 548, 'The first reply is the first message from someone other than the opener. Unanswered chats drop out of the median.', { delay: 1.5 });
    return done('Median first-response time over 1:1 chats: 12, 90 and 3 minutes, median 12');
  }

  /* ── hot: a huge group ───────────────────────────────────────────────── */
  if (view === 'hot') {
    body += band(30, 26, 470, 330, 'one huge group', { sub: 'c99 · 100,000 members', delay: 0 });
    body += band(540, 26, 470, 330, 'what changes', { sub: 'size decides the write path', delay: 0.1 });
    body += tableCard(60, 96, { name: 'partition (c99, 2051)', icon: 'layers', tone: 'rose', w: 410, delay: 0.3,
      cols: [
        { name: 'messages a day', type: '200,000' },
        { name: '× 10 days × 200 B', type: '' },
        { name: 'partition size', type: '400 MB', hot: true },
      ] }).svg;
    body += chip(265, 260, 'fan-out on write: 2 × 10¹⁰ inbox writes a day', { icon: 'alert', iconVar: '--red', w: 410, delay: 0.6 });
    body += chip(265, 305, 'seq counter: about 2.3 a second, still fine', { icon: 'check', iconVar: '--green', w: 410, delay: 0.7 });
    body += chip(775, 110, 'big chats: 1-day buckets → 40 MB', { icon: 'clock', iconVar: '--green', w: 430, delay: 0.9 });
    body += chip(775, 160, 'fan-out on read: members pull the chat', { icon: 'download', iconVar: '--green', w: 430, delay: 1.0 });
    body += chip(775, 210, 'unread = last_seq − last_read_seq: no writes', { icon: 'target', iconVar: '--green', w: 430, delay: 1.1 });
    body += chip(775, 260, 'push to online members, batch the rest', { icon: 'bolt', iconVar: '--accent', w: 430, delay: 1.2 });
    body += chip(775, 305, 'livestream at 1,000/s: time-ordered ids', { icon: 'key', iconVar: '--violet', w: 430, delay: 1.3 });
    body += chip(VW / 2, 410, 'small chats: write to each member’s inbox · huge chats: members read the conversation', { icon: 'split', iconVar: '--accent', w: 720, delay: 1.5 });
    body += chip(VW / 2, 455, 'store the bucket width on the conversation row', { icon: 'folder', iconVar: '--violet', w: 720, delay: 1.6 });
    body += caption(VW / 2, 545, 'A 100,000-member group writes 400 MB per 10-day partition and would need 2 × 10¹⁰ inbox writes a day.', { delay: 1.8 });
    return done('A huge group: oversized partitions and fan-out, and what changes');
  }

  /* ── edits: edit / delete for everyone, and retention ────────────────── */
  if (view === 'edits') {
    body += grid(30, 40, { name: 'partition (c20, 2051)', icon: 'layers', tone: 'green', delay: 0,
      cols: [{ h: 'seq', w: 50 }, { h: 'sender', w: 70 }, { h: 'body', w: 230 }, { h: 'state', w: 120 }],
      rows: [
        { c: ['6', 'Ben', { t: 'Booked the cabin', key: 'b-6' }, { t: '—', key: 's-6' }], key: 'e-6' },
        { c: ['5', 'Dev', { t: 'Hi all', key: 'b-5' }, { t: '—', key: 's-5' }], key: 'e-5' },
        { c: ['4', 'Ada', 'Welcome Dev', '—'], key: 'e-4' },
      ] }).svg;
    body += grid(560, 40, { name: 'changes (c20)', icon: 'replay', tone: 'violet', delay: 0.3,
      cols: [{ h: 'change_seq', w: 110 }, { h: 'seq', w: 60 }, { h: 'kind', w: 100 }, { h: 'at', w: 110 }],
      rows: [
        { c: ['1', '6', 'edit', '4 Mar 08:00'], key: 'ch-1', ghost: true },
        { c: ['2', '5', 'delete', '4 Mar 08:02'], key: 'ch-2', ghost: true },
      ] }).svg;
    body += chip(276, 252, 'edit = overwrite the row, same seq', { icon: 'replay', iconVar: '--accent', w: 460, delay: 0.6 });
    body += chip(276, 296, 'delete for everyone = tombstone: body gone, row stays', { icon: 'trash', iconVar: '--red', w: 460, delay: 0.7 });
    body += chip(781, 222, 'devices sync changes after their change_seq', { icon: 'download', iconVar: '--violet', w: 420, delay: 0.8 });
    body += chip(781, 266, 'seq never moves: unread math still holds', { icon: 'check', iconVar: '--green', w: 420, delay: 0.9 });
    body += band(30, 340, 980, 150, 'retention: 90 days', { sub: 'a per-workspace policy', delay: 1.0 });
    body += chip(280, 425, 'time buckets → drop whole old partitions', { icon: 'layers', iconVar: '--green', w: 440, delay: 1.2 });
    body += chip(760, 425, 'per-row TTL → tombstones to compact', { icon: 'alert', iconVar: '--amber', w: 440, delay: 1.3 });
    body += chip(VW / 2, 466, 'the warehouse keeps metadata only, never bodies', { icon: 'lock', iconVar: '--violet', w: 440, delay: 1.4 });
    body += caption(VW / 2, 548, 'Edits and deletes change rows in place and append to a change log; retention drops whole time buckets.', { delay: 1.6 });
    return done('Edits and deletes for everyone, a change log for sync, and a retention policy');
  }

  /* ── drill: the follow-up round (quiz step) ──────────────────────────── */
  if (view === 'drill') {
    body += band(30, 26, 980, 92, 'follow-up round', { sub: 'the interviewer pushes on the model you drew', delay: 0 });
    const probes = [
      ['why seq, and not just sent_at?', 'listOrdered', '--accent'],
      ['a phone offline for two days catches up', 'replay', '--green'],
      ['“read by 37” under each message in a big group', 'target', '--violet'],
      ['messages per DAU fell after web joined DAU', 'alert', '--red'],
    ];
    probes.forEach(([t, ic, v], i) => {
      body += chip(VW / 2, 170 + i * 56, t, { icon: ic, iconVar: v, w: 520, delay: 0.3 + i * 0.12 });
    });
    body += caption(VW / 2, 460, 'Each answer points back at a table you drew: seq, last_read_seq, the change log, fct_user_day.', { delay: 1.0 });
    return done('Interviewer follow-up questions on the chat model');
  }

  /* ── recap: rubric ───────────────────────────────────────────────────── */
  body += band(30, 26, 475, 300, 'strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(535, 26, 475, 300, 'weak answer', { sub: 'what costs the round', delay: 0.1 });
  const good = ['per-conversation seq + client_msg_id', 'membership rows with join and leave', 'read watermark, unread by subtraction', 'partition by (conversation, bucket)'];
  const bad = ['orders messages by device clocks', 'a members array on the conversation', 'a receipt row per member per message', 'one partition per chat, forever'];
  good.forEach((t, i) => { body += chip(267, 120 + i * 50, t, { icon: 'check', iconVar: '--green', w: 420, delay: 0.3 + i * 0.1 }); });
  bad.forEach((t, i) => { body += chip(772, 120 + i * 50, t, { icon: 'alert', iconVar: '--red', w: 420, delay: 0.4 + i * 0.1 }); });
  body += chip(VW / 2, 380, '3 Mar: 2.6 messages per DAU · median first response 12 min', { icon: 'scale', iconVar: '--accent', w: 560, delay: 1.0 });
  body += chip(VW / 2, 425, 'huge group: smaller buckets, fan-out on read · edits: change log', { icon: 'layers', iconVar: '--violet', w: 560, delay: 1.1 });
  body += caption(VW / 2, 520, 'Order within a conversation, history in memberships, one read pointer per member, partitions bounded in size.', { delay: 1.3 });
  return done('Rubric: strong and weak signals for the chat case');
}
