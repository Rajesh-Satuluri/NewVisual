/* content/event-tracking-schema.js — the "Event & Telemetry Schemas" lesson, as DATA.
   Same shape as content/star-schema.js. `scene` is a view-snapshot consumed by
   db/event-tracking-schema-scene.js.

   Product Analytics Modeling, lesson 1. The running example is a photo-sharing
   app: user 101 on iPhone d-9f2 likes photo p77 from the feed. The lesson builds
   the event: its anatomy, naming, envelope vs properties, the physical table
   shape, the two clocks and duplicates, identity, and the cleaned, partitioned
   fact_events table every later lesson in the section queries. */

import { fmt } from '../db/learn-cards.js';

const TIB = 1024 ** 4;
const B = 200;
const scan = v => ({
  full: v.ev * B * v.ret,
  part: v.ev * B * v.win,
  clus: v.ev * B * v.win * v.share / 100,
});
const usd = bytes => bytes / TIB * 6.25;
const money = n => n < 0.01 ? '< $0.01' : `$${fmt.dec(n, n < 10 ? 2 : 0)}`;

export const eventTrackingSchemaLesson = {
  id: 'event-tracking-schema',
  title: 'Event & Telemetry Schemas',
  group: 'Product Analytics Modeling',
  summary: 'Product analytics starts with the event: an immutable record of who did what, when, where and in what context. This lesson designs it end to end: object_action names from a tracking plan, a fixed envelope with flexible properties, the trade-offs between wide, JSON and per-event tables, two clocks and duplicate-proof event ids, identity stitching, and the cleaned fact_events table partitioned by date. It ends with the interview classic: design the logging for a new feature.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['events', 'eventTypes', 'columns', 'grain'],
  legend: [],
  goals: [
    { text: 'An event records who, what, when, where and context, and is never updated', step: 0 },
    { text: 'Name events object_action from a governed tracking plan', step: 1 },
    { text: 'Separate the fixed envelope from per-event properties', step: 2 },
    { text: 'Choose between wide columns, a JSON column and per-event tables', step: 3 },
    { text: 'Keep client and server time; dedupe on a client-generated event_id', step: 4 },
    { text: 'Stitch anonymous device ids to users with an identity map', step: 5 },
    { text: 'Partition fact_events by date and cluster by event_name, user_id', step: 6 },
    { text: 'Design logging backwards from the metrics a feature must move', step: 7 },
  ],

  check: {
    q: `A release adds automatic retries when the app fails to send a batch of events. Next day <code>photo_liked</code> is up 3% in the warehouse, while the likes table in the app database is flat. What is the right fix in the event model?`,
    answer: 1,
    options: [
      { text: 'Keep only the earliest server_ts per (user_id, photo_id) for photo_liked.', why: 'That guesses at duplicates from business fields. It also deletes real repeat likes (like, unlike, like again) and needs a custom rule for every event type, when retries already carry an exact key.' },
      { text: 'Keep one row per event_id, with the id generated on the device when the event is created.', why: 'Right. A retry resends the same event with the same client-generated id, so deduplicating on event_id removes exactly the copies and nothing else, for every event type at once.' },
      { text: 'Count photo_liked by server_ts instead of client_ts, so retried copies fall on a later time.', why: 'Changing which clock you group by moves rows between minutes or days but keeps every copy. The duplicate rows are still counted.' },
      { text: 'Have the ingestion server assign each incoming row a fresh UUID as its event_id.', why: 'A retried copy would get a new id at the server, so the two copies would look like two different events and could never be deduplicated. The id must be minted where the event happens.' },
    ],
  },

  steps: [
    { // 0 — SETUP / anatomy of an event
      chapter: 'setup', short: 'An event',
      title: 'What an analytics event is',
      body: [
        `When user <b>101</b> taps the heart on photo <code>p77</code> in her feed, the app emits an <span class="term">event</span>: a small, immutable record of one thing that happened. A useful event answers five questions. <b>What</b> happened (<code>event_name = photo_liked</code>). <b>Who</b> did it (<code>user_id</code>, plus a <code>device_id</code> for when nobody is logged in). <b>When</b> (a timestamp, as we will see, two of them). <b>Where</b> and in what <b>context</b> (platform, app version, the screen it came from). And the <b>details</b> specific to this action: which photo, from which surface.`,
        `Events are facts in the strictest sense: they are appended, never updated. If the user unlikes the photo, that is a new event, <code>photo_unliked</code>, not an edit of the old one. The event log is the atomic, finest-grained record of product behaviour, one row per user action, and every product metric (daily active users, session length, funnel conversion, retention) is a query over it.`,
      ],
      callout: { kind: 'insight', text: 'An event is who + what + when + where + details, written once and never changed. Product metrics are queries over the event log.' },
      aside: [
        { kind: 'practice', text: `Treat the event log as the <em>transaction fact table</em> of product analytics: grain = one user action. Its volume dwarfs everything else in the warehouse; a mid-sized consumer app easily emits billions of events a day, so every design choice in this lesson is also a cost choice.` },
        { kind: 'gotcha', text: `Events record what the client <em>observed</em>, not the state of the system. The likes table in the app database (OLTP) says p77 has 12 likes now; the event log says 13 like taps happened, one of them later undone. Both are right. Do not reconcile them by editing events.` },
      ],
      metrics: { events: 1, eventTypes: 1, columns: 8, grain: 'one action' },
      beats: [
        { say: 'User 101 likes photo p77. The app records one event, with a unique id.', show: ['one event', 'unique id'], para: 0,
          fx: [{ grow: 'one event' }, { pulse: 'unique id', at: 500 }, { tag: ['one event.event_id', 'never reused'], tone: 'info', at: 800 }] },
        { say: 'What happened: event_name = photo_liked. Who did it: user 101 on device d-9f2.', show: ['one event', 'what happened', 'who did it'], para: 0,
          fx: [{ sweep: ['one event.event_name', 'one event.user_id', 'one event.device_id'] }, { pulse: ['what happened', 'who did it'], at: 900 }] },
        { say: 'When: a client timestamp and a server timestamp. Where: iOS, app version 8.2.0.', show: ['one event', 'when', 'where · context'], para: 0,
          fx: [{ sweep: ['one event.client_ts', 'one event.server_ts', 'one event.platform'] }, { pulse: ['when', 'where · context'], at: 900 }] },
        { say: 'The details specific to a like: which photo, and the surface it was tapped on.', show: ['one event', 'event details'], para: 0,
          fx: [{ pulse: 'one event.properties' }, { pulse: 'event details', at: 400 }] },
        { say: 'An event is appended once and never edited. An unlike is a new event, not an update.', show: ['one event', 'immutable record'], para: 1,
          fx: [{ lock: 'one event', label: 'append-only' }, { pulse: 'immutable record', at: 500 }] },
      ],
      scene: { view: 'anatomy', note: 'One photo_liked event: id, name, user and device, two timestamps, context, and properties.' },
    },

    { // 1 — PROBLEM / naming and the tracking plan
      chapter: 'problem', short: 'Naming',
      title: 'One action, four names: the tracking plan',
      body: [
        `Left alone, every engineer names events their own way. The same like ends up as <code>click</code>, <code>LikeTapped</code>, <code>photo_like</code> and <code>liked_photo_v2</code>, across iOS, Android and web. An analyst asking "how many likes yesterday?" must know all four, and will miss the fifth one added next month. A noisy, unnamed vocabulary is the most common reason product data is not trusted.`,
        `The fix is a <span class="term">tracking plan</span>: a reviewed registry of every event, its properties and their types, who owns it and exactly when it fires. Names follow one convention, usually <b>object_action</b> in the past tense and <code>snake_case</code>: <code>photo_uploaded</code>, <code>photo_liked</code>, <code>comment_posted</code>, <code>profile_viewed</code>. The object comes first so related events sort together. Where a click came from is a <em>property</em> (<code>source = feed</code>), not a new event name.`,
      ],
      callout: { kind: 'tip', text: 'Few event names, many properties. object_action, past tense, snake_case, and nothing ships without an entry in the tracking plan.' },
      aside: [
        { kind: 'practice', text: `Keep the tracking plan as code (YAML or JSON Schema in the app repo) and validate events against it at ingestion. Segment Protocols, Amplitude Data and Snowplow's schema registry all do this; events that fail validation go to a quarantine table instead of silently landing with a typo.` },
        { kind: 'gotcha', text: `Never put a version, a date or a UI detail in an event name (<code>liked_photo_v2</code>, <code>blue_button_click</code>). When the button turns green the name lies. Version the <em>schema</em> (a <code>schema_version</code> field) and describe the UI in properties.` },
      ],
      changes: ['+ tracking_plan: event · properties · owner · trigger', '- ad-hoc names: click, LikeTapped, photo_like, liked_photo_v2'],
      metrics: { events: 1, eventTypes: 5, columns: 8, grain: 'one action' },
      beats: [
        { say: 'Without rules, one like is logged under four different names across apps and releases.', show: ['ad-hoc names', 'one action, four names'], para: 0,
          fx: [{ sweep: ['ad-hoc names.click', 'ad-hoc names.LikeTapped', 'ad-hoc names.photo_like', 'ad-hoc names.liked_photo_v2'] }, { pulse: 'one action, four names', tone: 'bad', at: 1100 }] },
        { say: '"How many likes yesterday?" now needs all four names, and misses the next one.', show: ['ad-hoc names'], para: 0,
          fx: [{ cross: 'ad-hoc names.click' }, { cross: 'ad-hoc names.LikeTapped', at: 250 }, { cross: 'ad-hoc names.photo_like', at: 500 }, { cross: 'ad-hoc names.liked_photo_v2', at: 750 }] },
        { say: 'A tracking plan lists every event with its properties, owner and trigger.', show: ['tracking_plan', 'each event: owner · properties · trigger'], para: 1,
          fx: [{ grow: 'tracking_plan' }, { sweep: ['tracking_plan.app_opened', 'tracking_plan.photo_uploaded', 'tracking_plan.photo_liked', 'tracking_plan.comment_posted', 'tracking_plan.profile_viewed'], at: 400 }] },
        { say: 'Names follow one convention: object_action, past tense, snake_case.', show: ['tracking_plan', 'object_action · past tense · snake_case'], para: 1,
          fx: [{ pulse: 'object_action · past tense · snake_case', tone: 'good' }, { tag: ['tracking_plan', 'object · action'], tone: 'good', at: 400 }] },
        { say: 'Where the tap came from is a property, source = feed, not a new event name.', show: ['tracking_plan'], para: 1,
          fx: [{ pulse: 'tracking_plan.photo_liked' }, { tag: ['tracking_plan', 'source = property'], tone: 'info', below: true, at: 400 }] },
      ],
      scene: { view: 'taxonomy', note: 'A tracking plan of object_action names beside the ad-hoc names it replaces.' },
    },

    { // 2 — SOLUTION / envelope vs properties
      chapter: 'solution', short: 'Envelope',
      title: 'A fixed envelope, flexible properties',
      body: [
        `Every event, whatever it is, carries the same <span class="term">envelope</span>: <code>event_id</code>, <code>event_name</code>, <code>user_id</code>, <code>device_id</code>, <code>session_id</code>, the timestamps, <code>platform</code> and <code>app_version</code>. These fields are stable for years, every query filters or groups on them, and the ingestion pipeline can validate them strictly.`,
        `The rest are <span class="term">properties</span>, and they depend on <code>event_name</code>: a like has <code>photo_id</code> and <code>source</code>, an upload has <code>photo_id</code>, <code>filter</code> and <code>size_kb</code>, a comment has <code>comment_len</code>. Properties change as fast as the product does; a new feature adds three of them next sprint. Keeping the two apart is the core design decision of an event schema: strict and typed where things are shared, flexible where things evolve.`,
      ],
      callout: { kind: 'insight', text: 'Envelope = shared, stable, strictly typed. Properties = event-specific, evolving. Model them differently.' },
      aside: [
        { kind: 'practice', text: `Many teams also attach a snapshot of <em>user properties</em> (country, plan, signup cohort) to each event at send time. That freezes the value as it was when the event happened, which is what you want for "likes by plan at the time", but it duplicates data; the current value still belongs in <code>dim_user</code>.` },
        { kind: 'gotcha', text: `Put the property <em>types</em> in the tracking plan, not just names. If iOS sends <code>size_kb</code> as <code>"840"</code> and Android as <code>840</code>, a JSON column happily stores both, and <code>SUM</code> silently skips the strings or fails on cast.` },
      ],
      changes: ['+ envelope: 9 columns shared by every event', '+ properties: vary by event_name'],
      metrics: { events: 3, eventTypes: 5, columns: 9, grain: 'one action' },
      beats: [
        { say: 'The envelope: the same nine fields on every event, whatever it is.', show: ['envelope', 'same on every event'], para: 0,
          fx: [{ sweep: ['envelope.event_id', 'envelope.event_name', 'envelope.user_id', 'envelope.device_id', 'envelope.session_id', 'envelope.client_ts', 'envelope.server_ts', 'envelope.platform', 'envelope.app_version'], each: 140 }, { pulse: 'same on every event', at: 1400 }] },
        { say: 'Stable for years and used by every query, so the pipeline types and validates it strictly.', show: ['envelope'], para: 0,
          fx: [{ lock: 'envelope', label: 'strict' }] },
        { say: 'event_name decides which properties come with it.', show: ['envelope', 'event_name picks', 'photo_liked', 'photo_uploaded', 'comment_posted'], para: 1,
          fx: [{ fly: ['envelope.event_name', 'photo_liked'], kind: 'read', label: 'like', stay: false }, { fly: ['envelope.event_name', 'photo_uploaded'], kind: 'read', label: 'upload', stay: false, at: 350 }, { fly: ['envelope.event_name', 'comment_posted'], kind: 'read', label: 'comment', stay: false, at: 700 }] },
        { say: 'A like has photo_id and source; an upload adds filter and size_kb.', show: ['photo_liked', 'photo_uploaded'], para: 1,
          fx: [{ sweep: ['photo_liked.photo_id', 'photo_liked.source', 'photo_uploaded.filter', 'photo_uploaded.size_kb'] }] },
        { say: 'Properties change every sprint. Keep them flexible, apart from the strict envelope.', show: ['photo_liked', 'photo_uploaded', 'comment_posted'], para: 1,
          fx: [{ tag: ['photo_uploaded', 'evolves often'], tone: 'warn' }] },
      ],
      scene: { view: 'envelope', note: 'Nine envelope fields shared by every event; properties that depend on event_name.' },
    },

    { // 3 — TRADEOFF / three physical shapes
      chapter: 'tradeoff', short: 'Table shape',
      title: 'Wide columns, a JSON column, or a table per event',
      body: [
        `How do properties land in the warehouse? <b>Wide fixed columns</b> give every property its own typed column in one table. Queries are simple and fast, but the table is mostly <code>NULL</code> (an upload has no <code>comment_len</code>), and every new property is an <code>ALTER TABLE</code> plus a pipeline change, so the schema lags the product.`,
        `<b>One JSON column</b> (<code>JSON</code> in BigQuery and Postgres <code>jsonb</code>, <code>VARIANT</code> in Snowflake) takes any property with no migration. The bill comes at query time: every read is a path lookup plus a cast, a misspelled path returns <code>NULL</code> instead of an error, and types are not enforced. <b>A table per event</b> (<code>photo_liked</code>, <code>photo_uploaded</code>, …) is fully typed and lean, but any question across events, a funnel or "all activity by user 101", becomes a <code>UNION ALL</code> over many tables.`,
        `The usual answer is a <b>hybrid</b>: one events table with the typed envelope, a JSON column for the long tail of properties, and the handful of hot properties (<code>photo_id</code>) promoted to real typed columns once they are queried often.`,
      ],
      callout: { kind: 'tip', text: 'Default: one table, typed envelope, JSON for the long tail, promote hot properties to columns. Per-event tables only as typed marts derived from it.' },
      aside: [
        { kind: 'practice', text: `Reading a property: BigQuery <code>JSON_VALUE(properties, '$.source')</code>; Snowflake <code>properties:source::string</code>; Postgres <code>properties-&gt;&gt;'source'</code>. Snowflake stores common <code>VARIANT</code> paths in columnar form internally, so this is cheaper than parsing text, but it still does not check types.` },
        { kind: 'interview', text: `Asked "how would you store events with changing properties?", a strong answer names all three shapes, picks the hybrid, and says what triggers promoting a property to a column (it appears in filters, joins or GROUP BYs often). Bonus: mention that Segment's warehouse sync writes both a combined <code>tracks</code> table and one table per event, and GA4's BigQuery export uses a fourth shape, an <code>event_params</code> array of key/value structs.` },
      ],
      changes: ['~ events_wide: typed but sparse, ALTER per property', '~ events_json: flexible, parsed at query time', '~ per-event tables: typed, UNION for cross-event questions'],
      metrics: { events: 3, eventTypes: 5, columns: 4, grain: 'one action' },
      beats: [
        { say: 'Wide: every property gets its own typed column in one table.', show: ['events_wide'], para: 0,
          fx: [{ sweep: ['events_wide.photo_id', 'events_wide.source', 'events_wide.filter', 'events_wide.size_kb', 'events_wide.comment_len'] }] },
        { say: 'But most cells are NULL, and each new property is a migration.', show: ['events_wide', 'new property = ALTER'], para: 0,
          fx: [{ tag: ['events_wide', 'mostly NULL'], tone: 'warn' }, { pulse: 'new property = ALTER', tone: 'warn', at: 500 }] },
        { say: 'JSON: one column holds any properties, with no migration at all.', show: ['events_json'], para: 1,
          fx: [{ pulse: 'events_json.properties' }, { tag: ['events_json.properties', 'any keys'], tone: 'good', at: 400 }] },
        { say: 'The cost moves to every query: a path lookup and a cast, and typos return NULL.', show: ['events_json', 'parse + cast at query time'], para: 1,
          fx: [{ pulse: 'parse + cast at query time', tone: 'warn' }] },
        { say: 'Per-event tables are typed and lean, but a funnel must UNION them back together.', show: ['photo_liked', 'photo_uploaded', 'funnel = UNION of tables'], para: 1,
          fx: [{ draw: ['photo_liked', 'photo_uploaded'] }, { pulse: 'funnel = UNION of tables', tone: 'warn', at: 500 }] },
        { say: 'The hybrid: typed envelope, JSON for the long tail, hot properties promoted.', show: ['events_json', 'hybrid'], para: 2,
          fx: [{ tag: ['events_json', 'hybrid base'], tone: 'good' }] },
      ],
      scene: { view: 'shapes', note: 'events_wide (sparse, typed), events_json (flexible), and one table per event (typed, needs UNION).' },
    },

    { // 4 — PROBLEM / two clocks and duplicates
      chapter: 'problem', short: 'Time & dupes',
      title: 'Two clocks, retries and late events',
      body: [
        `Every event has two times. <code>client_ts</code> is when it happened on the phone: the right time for analysis, but phone clocks are wrong (event <code>e2</code> was stamped by a clock 64 minutes fast) and phones go offline (<code>e3</code>, a like at 08:45, reached the server the next morning). <code>server_ts</code> is when the server received it: trustworthy, but late by seconds to days. Keep both. Many pipelines also send a <code>sent_at</code> from the client and correct skew as <code>server_ts − (sent_at − client_ts)</code>, which cancels a wrong phone clock.`,
        `Mobile delivery is <b>at-least-once</b>: if the app does not get an acknowledgement it retries, and the same event arrives twice (<code>e1</code> above). The defence is an <code>event_id</code> minted <em>on the device</em> when the event is created, so every retry carries the same id, and one deduplication step: <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY server_ts) = 1</code>.`,
      ],
      callout: { kind: 'warn', text: 'Dedupe on a client-generated event_id. Partition by event time, not arrival time, and expect events to arrive late.' },
      aside: [
        { kind: 'gotcha', text: `Late events mean yesterday's numbers keep changing. Load incrementally with a lookback (reprocess the last 2 to 3 event dates every run) and <code>MERGE</code> on <code>event_id</code>, so a late or duplicate event updates the right partition exactly once. Clamp absurd client times (the year 1970, next week) to <code>server_ts</code>.` },
        { kind: 'practice', text: `<code>QUALIFY</code> filters on a window function without a subquery in BigQuery, Snowflake and Databricks. In Postgres, wrap it: <code>SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY server_ts) AS rn FROM raw_events) t WHERE rn = 1</code>.` },
      ],
      changes: ['+ client_ts and server_ts both kept', '+ dedupe: one row per event_id'],
      metrics: { events: 4, eventTypes: 5, columns: 9, grain: 'one action' },
      beats: [
        { say: 'e1 arrives twice: the app retried and resent the same event with the same id.', show: ['raw_events', 'retry → same event_id'], para: 1,
          fx: [{ pulse: 'raw_events.e1 · photo_liked', tone: 'bad' }, { pulse: 'retry → same event_id', tone: 'bad', at: 400 }] },
        { say: 'e2 says 21:20 but the server got it at 20:16: the phone clock is 64 minutes fast.', show: ['raw_events', 'phone clock 64 min fast'], para: 0,
          fx: [{ pulse: 'phone clock 64 min fast', tone: 'bad' }] },
        { say: 'e3, a like at 08:45, was made offline and reached the server the next day.', show: ['raw_events', 'offline · sent a day later'], para: 0,
          fx: [{ pulse: 'raw_events.e3 · photo_liked' }, { pulse: 'offline · sent a day later', tone: 'warn', at: 300 }] },
        { say: 'Keep both clocks: client time for analysis, server time for trust and ordering.', show: ['raw_events'], para: 0,
          fx: [{ tag: ['raw_events', 'keep both clocks'], tone: 'info' }] },
        { say: 'One rule removes the copies: keep the first row per event_id.', show: ['QUALIFY ROW_NUMBER()', 'raw_events'], para: 1,
          fx: [{ pulse: 'QUALIFY ROW_NUMBER()', tone: 'good' }, { tag: ['retry → same event_id', 'removed'], tone: 'good', at: 600 }] },
      ],
      scene: { view: 'time', note: 'A retried duplicate, a skewed phone clock and an offline event: keep both clocks, dedupe on event_id.' },
    },

    { // 5 — TECHNIQUE / identity
      chapter: 'technique', short: 'Identity',
      title: 'Anonymous devices, known users',
      body: [
        `User 101 opens the app on her iPhone and likes a photo before logging in. Those two events have a <code>device_id</code> (<code>d-9f2</code>) but no <code>user_id</code>. When she logs in to upload, the app sends her <code>user_id</code> from then on and emits an <em>identify</em> call that links <code>d-9f2</code> to user <code>101</code>. Without that link, the morning splits into an anonymous visitor who bounced and a user who uploaded without opening the app.`,
        `<span class="term">Identity stitching</span> keeps an <code>identity_map</code> (device_id → user_id) and joins every event through it, so all three events resolve to user 101 and the funnel starts at <code>app_opened</code>. The same map merges her web browser (<code>d-4c1</code>) into one person, which is what "user" means in DAU. Decide the precedence rule once (the first login wins, or the most recent) and record it.`,
      ],
      callout: { kind: 'tip', text: 'Log device_id on every event and user_id when known. Resolve to one person through an identity map at model time, not in the client.' },
      aside: [
        { kind: 'practice', text: `Stitch in the model, not in the raw data: <code>SELECT e.*, COALESCE(e.user_id, m.user_id) AS resolved_user_id FROM fact_events e LEFT JOIN identity_map m ON m.device_id = e.device_id</code>. When a device later turns out to belong to someone else, you fix the map and rebuild; the raw events never change.` },
        { kind: 'gotcha', text: `Shared devices (a family iPad) and logouts break the one-device-one-person assumption. Map with validity periods (<code>device_id, user_id, valid_from, valid_to</code>) and join on the event time, or anonymous events before a second person's login get credited to the first.` },
      ],
      changes: ['+ identity_map: device_id → user_id', '~ events resolved to user 101 before login'],
      metrics: { events: 3, eventTypes: 3, columns: 9, grain: 'one action' },
      beats: [
        { say: 'Before login, the app knows only the device: d-9f2, no user.', show: ['events', 'anonymous until login'], para: 0,
          fx: [{ sweep: ['events.08:02 app_opened', 'events.08:10 photo_liked'] }, { pulse: 'anonymous until login', at: 700 }] },
        { say: 'She logs in to upload. From now on events carry user 101, and d-9f2 is linked to her.', show: ['events', 'identity_map', 'login links'], para: 0,
          fx: [{ fly: ['events.08:21 photo_uploaded', 'identity_map.d-9f2'], kind: 'write', label: 'd-9f2 = 101' }, { tag: ['identity_map', 'd-9f2 linked'], tone: 'good', below: true, at: 1000 }] },
        { say: 'Every event joins through the map, so all three resolve to user 101.', show: ['identity_map', 'stitched'], para: 1,
          fx: [{ fly: ['identity_map.d-9f2', 'stitched.08:02 app_opened'], kind: 'read', label: '101', stay: false }, { fly: ['identity_map.d-9f2', 'stitched.08:10 photo_liked'], kind: 'read', label: '101', stay: false, at: 300 }, { grow: 'stitched', at: 900 }] },
        { say: 'Her web browser d-4c1 maps to 101 too: one person across devices.', show: ['identity_map', 'web d-4c1: same person'], para: 1,
          fx: [{ pulse: 'identity_map.d-4c1' }, { pulse: 'web d-4c1: same person', at: 400 }] },
        { say: 'Now the funnel starts at app_opened, not at the upload.', show: ['stitched'], para: 1,
          fx: [{ pulse: 'stitched.08:02 app_opened' }, { tag: ['stitched', 'funnel step 1'], tone: 'good', below: true, at: 300 }] },
      ],
      scene: { view: 'identity', note: 'Pre-login events on device d-9f2 resolve to user 101 through the identity map.' },
    },

    { // 6 — NUMBERS / raw → fact_events, partitioned and clustered
      chapter: 'numbers', short: 'Partitioning',
      title: 'From raw events to a partitioned fact_events',
      body: [
        `Land everything first, untouched: <code>raw_events</code> holds the payload as JSON plus arrival metadata, append-only, so any bug downstream can be fixed by replaying it. Then build one clean <code>fact_events</code>: deduplicated on <code>event_id</code>, properties parsed and typed, identity stitched, event time chosen. Everything in the rest of this section reads this table, never the raw one.`,
        `At billions of rows a day, its physical layout decides the bill. Nearly every product query has a date range, so <b>partition by event date</b>: the engine skips every day outside the range. Most also filter on one event type and often one user, so <b>cluster by <code>event_name</code>, then <code>user_id</code></b>, and blocks for other events are skipped too. In BigQuery: <code>CREATE TABLE fact_events (…) PARTITION BY event_date CLUSTER BY event_name, user_id</code>. Move the sliders to see what a "likes in the last 7 days" query reads.`,
      ],
      callout: { kind: 'tip', text: 'Partition by the column every query filters on a range of (event_date); cluster by the columns it filters on equality (event_name, then user_id).' },
      calc: {
        title: 'Bytes read by "likes in the last N days"',
        intro: 'A query that filters on a date range and one event_name. Assumes the columns it reads take about 200 bytes per event.',
        inputs: [
          { id: 'ev', label: 'Events per day', min: 1e6, max: 1e10, value: 2e9, log: true, step: 1e6, fmt: fmt.big },
          { id: 'ret', label: 'Days kept in the table', min: 30, max: 1095, value: 365, step: 5 },
          { id: 'win', label: 'Query window', min: 1, max: 90, value: 7, step: 1, unit: 'days' },
          { id: 'share', label: 'Share of events that are photo_liked', min: 0.5, max: 100, value: 4, step: 0.5, fmt: v => `${fmt.dec(v, 1)}%` },
        ],
        outputs: [
          { label: 'No partitioning', value: v => scan(v).full, fmt: fmt.bytes, tone: () => 'bad', hint: 'reads every day kept' },
          { label: 'Partitioned by event_date', value: v => scan(v).part, fmt: fmt.bytes, tone: () => 'warn', hint: 'reads only the window' },
          { label: '+ clustered by event_name', value: v => scan(v).clus, fmt: fmt.bytes, tone: () => 'good', hint: 'approximate: blocks, not rows' },
          { label: 'Cost per query, clustered vs none', value: v => `${money(usd(scan(v).clus))} vs ${money(usd(scan(v).full))}`, hint: 'BigQuery on-demand list price, $6.25 / TiB' },
        ],
        bars: {
          title: 'Bytes read per query',
          log: true, fmt: fmt.bytes,
          items: v => {
            const s = scan(v);
            return [
              { label: 'No partitioning', value: s.full, tone: 'bad' },
              { label: 'Partition pruning', value: s.part, tone: 'warn' },
              { label: 'Partition + cluster', value: s.clus, tone: 'good' },
            ];
          },
        },
        note: v => {
          const s = scan(v);
          return `Partitioning cuts the scan by <b>${fmt.dec(v.ret / v.win, 0)}×</b> (${v.ret} days kept, ${v.win} read). Clustering on event_name cuts it by roughly another <b>${fmt.dec(100 / v.share, 0)}×</b>, because only ${fmt.dec(v.share, 1)}% of the blocks hold photo_liked. Together: <b>${fmt.bytes(s.clus)}</b> instead of <b>${fmt.bytes(s.full)}</b>.`;
        },
      },
      aside: [
        { kind: 'practice', text: `Order clustering columns from the filter used most to least: <code>event_name</code> first (almost every query names one), then <code>user_id</code> (lookups for one user, joins). BigQuery allows up to four clustering columns; on Delta Lake the equivalent is liquid clustering or <code>ZORDER BY</code>, on Iceberg a sort order plus partition transforms such as <code>days(event_ts)</code>.` },
        { kind: 'gotcha', text: `Partition on event date, not ingestion date, or "likes on March 2" must scan every day a late event might have arrived. And never wrap the partition column in a function in the filter (<code>WHERE FORMAT_DATE('%Y-%m', event_date) = …</code>): engines generally cannot prune through an arbitrary expression on the column. Filter on a plain range.` },
      ],
      changes: ['+ raw_events: append-only landing table', '+ fact_events: PARTITION BY event_date', '+ CLUSTER BY event_name, user_id'],
      metrics: { events: '2 B / day', eventTypes: 5, columns: 8, grain: 'one action' },
      beats: [
        { say: 'raw_events lands every payload untouched, append-only, so you can always replay it.', show: ['raw_events', 'append-only · never edited'], para: 0,
          fx: [{ pulse: 'raw_events' }, { pulse: 'append-only · never edited', at: 400 }] },
        { say: 'Four steps clean it: dedupe, parse and type, stitch identity, pick event time.', show: ['dedupe on event_id', 'parse + cast types', 'stitch identity', 'pick event time'], para: 0,
          fx: [{ sweep: ['dedupe on event_id', 'parse + cast types', 'stitch identity', 'pick event time'], each: 300 }] },
        { say: 'The result is one clean fact_events table that every later query reads.', show: ['raw_events', 'fact_events'], para: 0,
          fx: [{ fly: ['raw_events.payload', 'fact_events.event_id'], kind: 'flush', label: 'clean' }, { grow: 'fact_events', at: 900 }] },
        { say: 'Partition by event_date: a 7-day query skips the other 358 days.', show: ['fact_events'], para: 1,
          fx: [{ pulse: 'fact_events.event_date' }, { tag: ['fact_events.event_date', 'prune days'], tone: 'good', at: 400 }] },
        { say: 'Cluster by event_name, then user_id: blocks of other events are skipped too.', show: ['fact_events'], para: 1,
          fx: [{ sweep: ['fact_events.event_name', 'fact_events.user_id'] }, { tag: ['fact_events.event_name', 'prune blocks'], tone: 'good', at: 700 }] },
      ],
      scene: { view: 'pipeline', note: 'raw_events cleaned into fact_events, partitioned by event_date and clustered by event_name, user_id.' },
    },

    { // 7 — INSIGHT / design the logging for feature X
      chapter: 'insight', short: 'Log a feature',
      title: 'Interview: design the logging for a feature',
      body: [
        `The classic product-company question: "We are launching <em>save to collection</em>. What would you log?" Weak answers list buttons. Strong answers work <b>backwards from the metrics</b>. Adoption: what share of daily active users save a photo? Depth: saves per saver. Return value: do people come back to their collections? And a <span class="term">guardrail</span>: does saving cannibalise likes?`,
        `Each metric then names its events. Adoption needs <code>photo_saved</code> for the numerator and an <b>exposure</b> event, <code>save_button_shown</code>, for a fair denominator (users who could have saved). Depth needs <code>collection_id</code> on the save. Return needs <code>collection_viewed</code> with how it was entered. The guardrail reuses <code>photo_liked</code>, which already exists. Then add the properties every analysis will slice by (<code>source</code>, <code>surface</code>), and state exactly when each event fires: on tap, or after the server confirms the save.`,
      ],
      callout: { kind: 'insight', text: 'Metrics first, events second: every event you propose should feed a named metric, and every metric needs a numerator, a denominator and its slicing properties.' },
      aside: [
        { kind: 'interview', text: `What interviewers probe: do you define success before logging; do you include an exposure event so conversion has a real denominator (and so an A/B test can count who was treated); do you say whether <code>photo_saved</code> fires on tap or on server success (the two differ when saves fail); do you reuse existing events instead of inventing near-duplicates; and can you write the adoption query from your own schema.` },
        { kind: 'tryit', text: `Write adoption from the events alone: <code>SELECT COUNT(DISTINCT IF(event_name = 'photo_saved', user_id, NULL)) / COUNT(DISTINCT user_id) FROM fact_events WHERE event_date = '2026-03-02'</code>. Then rewrite it with exposed users (<code>save_button_shown</code>) as the denominator and see which question each answers.` },
      ],
      changes: ['+ save_button_shown (exposure)', '+ photo_saved, collection_created, collection_viewed'],
      metrics: { events: 5, eventTypes: 8, columns: 9, grain: 'one action' },
      beats: [
        { say: 'The feature: save to collection. Start from what success means, not from buttons.', show: ['success metrics', 'feature: save to collection'], para: 0,
          fx: [{ pulse: 'feature: save to collection' }, { sweep: ['success metrics.adoption', 'success metrics.depth', 'success metrics.return'], at: 400 }] },
        { say: 'And a guardrail: saving must not eat into likes.', show: ['success metrics'], para: 0,
          fx: [{ pulse: 'success metrics.guardrail', tone: 'warn' }] },
        { say: 'Adoption needs photo_saved as the numerator...', show: ['success metrics', 'events to log'], para: 1,
          fx: [{ fly: ['success metrics.adoption', 'events to log.photo_saved'], kind: 'read', label: 'numerator' }] },
        { say: '...and an exposure event, save_button_shown, as a fair denominator.', show: ['events to log', 'exposure event = the denominator'], para: 1,
          fx: [{ pulse: 'events to log.save_button_shown' }, { pulse: 'exposure event = the denominator', at: 400 }] },
        { say: 'Return visits need collection_viewed; the guardrail reuses photo_liked.', show: ['success metrics', 'events to log'], para: 1,
          fx: [{ draw: ['success metrics.return', 'events to log.collection_viewed'] }, { draw: ['success metrics.guardrail', 'events to log.photo_liked'], at: 400 }, { tag: ['events to log.photo_liked', 'reused'], tone: 'good', at: 800 }] },
      ],
      scene: { view: 'feature', note: 'Save to collection: four metrics, and the events and properties each one needs.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'One clean event table under everything',
      body: [
        `An event is an immutable record of <b>who</b> did <b>what</b>, <b>when</b>, <b>where</b>, with details. Name events from a reviewed <span class="term">tracking plan</span> (object_action, past tense), split a strict <b>envelope</b> from flexible <b>properties</b>, and store them as one table with typed envelope columns, a JSON column for the long tail and hot properties promoted.`,
        `Keep both clocks, mint <code>event_id</code> on the device and deduplicate on it, stitch devices to users with an identity map, and build a <code>fact_events</code> table partitioned by event date and clustered by <code>event_name</code>, <code>user_id</code>. The next lessons are queries over it: <b>sessions</b> from gaps in a user's events, and <b>active users</b> counted cheaply every day.`,
      ],
      callout: { kind: 'insight', text: 'Good analytics is mostly a good event table: consistent names, a stable envelope, dedupe keys, identity, and a layout that matches the queries.' },
      aside: [
        { kind: 'interview', text: `A 60-second summary interviewers like: "Append-only events with a client-generated id; a tracking plan for names and property types; typed envelope plus JSON properties; client and server time with skew correction; identity map for anonymous to known; partition by event date, cluster by event name and user; incremental loads with a lookback and MERGE on event_id."` },
        { kind: 'practice', text: `Add data tests from day one: <code>event_id</code> unique, <code>event_name</code> in the tracking plan, <code>client_ts</code> within a sane range of <code>server_ts</code>, and a daily volume check per event, because the most common analytics incident is an event that silently stopped firing after a release.` },
      ],
      metrics: { events: '2 B / day', eventTypes: 8, columns: 8, grain: 'one action' },
      beats: [
        { say: 'fact_events: one row per action, deduped on event_id, named from the tracking plan.', show: ['fact_events', 'named from a tracking plan'], para: 0,
          fx: [{ sweep: ['fact_events.event_id', 'fact_events.event_name'] }, { pulse: 'named from a tracking plan', at: 600 }] },
        { say: 'A strict envelope with flexible properties beside it.', show: ['fact_events', 'fixed envelope + flexible properties'], para: 0,
          fx: [{ pulse: 'fact_events.properties' }, { pulse: 'fixed envelope + flexible properties', at: 400 }] },
        { say: 'Two clocks, deduplication and an identity map make the rows trustworthy.', show: ['fact_events', 'dedupe · two clocks · identity map'], para: 1,
          fx: [{ sweep: ['fact_events.user_id', 'fact_events.device_id', 'fact_events.event_ts'] }, { pulse: 'dedupe · two clocks · identity map', at: 800 }] },
        { say: 'Partitioned by date and clustered by name, it stays cheap to query.', show: ['fact_events', 'partition by date, cluster by name'], para: 1,
          fx: [{ pulse: 'fact_events.event_date' }, { pulse: 'partition by date, cluster by name', at: 400 }] },
        { say: 'Next: sessions and active users, both built on this table.', show: ['fact_events', 'Every later lesson'], para: 1,
          fx: [{ tag: ['fact_events', 'sessions · DAU next'], tone: 'info' }] },
      ],
      scene: { view: 'recap', note: 'fact_events: tracking-plan names, envelope plus properties, dedupe and identity, partitioned and clustered.' },
    },
  ],
};
