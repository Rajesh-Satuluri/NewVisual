/* content/timezones-timestamps.js — the "Time Zones & Timestamps" lesson, as
   DATA. Two users — Lena in Europe/Berlin and Sam in America/New_York — and
   what it takes to store their times correctly: instants vs wall clocks, the
   wall-clock trap of timestamp without time zone, what timestamptz really
   stores (no zone), future local events stored as local time + IANA zone,
   the 2027 DST gaps and overlaps, local-day rollups, and how far apart the two
   cities are through the year. Drawn by db/timezones-timestamps-scene.js.

   2027 transitions (checked against tzdata and Postgres 16):
     America/New_York  Mar 14 02:00 EST → 03:00 EDT · Nov 7 02:00 EDT → 01:00 EST
     Europe/Berlin     Mar 28 02:00 CET → 03:00 CEST · Oct 31 03:00 CEST → 02:00 CET */

/* day of year (2027, not a leap year) of each change; a 06:00–12:00 New York
   meeting on a change day already falls after the switch */
const NY_ON = 73, NY_OFF = 311;   // Mar 14, Nov 7
const BE_ON = 87, BE_OFF = 304;   // Mar 28, Oct 31
const nyOff = (d) => (d >= NY_ON && d < NY_OFF) ? -4 : -5;
const beOff = (d) => (d >= BE_ON && d < BE_OFF) ? 2 : 1;
const dayLabel = (d) => new Date(Date.UTC(2027, 0, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const utc = (o) => `UTC${o >= 0 ? '+' : '−'}${Math.abs(o)}`;
const hh = (n) => `${String(n).padStart(2, '0')}:00`;

export const timezonesTimestampsLesson = {
  id: 'timezones-timestamps',
  title: 'Time Zones & Timestamps',
  group: 'Application Data Patterns',
  summary: 'An instant is one point on the global timeline; a wall-clock time is what a clock shows somewhere. Store instants as timestamptz (which keeps UTC and drops the zone), keep the zone as an IANA name in its own column, store future local events as local time plus zone because the rules can change, expect missing and repeated hours at DST changes, and cut daily reports on the reader’s local day.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['storedAs', 'zone', 'tzGap'],
  legend: [],
  goals: [
    { text: 'Instants vs wall-clock times vs time zones', step: 0 },
    { text: 'Why timestamp without time zone breaks across servers', step: 1 },
    { text: 'timestamptz: UTC in, UTC stored, session zone out', step: 2 },
    { text: 'timestamptz does not store the zone; offsets are not zones', step: 3 },
    { text: 'Future local events: local time + IANA zone', step: 4 },
    { text: 'DST: a local hour that never happens, and one that happens twice', step: 5 },
    { text: 'Daily rollups on the user’s local day', step: 6 },
    { text: 'The offset between two zones changes through the year', step: 7 },
  ],

  check: {
    q: `Lena in Berlin creates a weekly stand-up, Mondays at 09:00 her time, starting next year. How should the calendar service store it?`,
    answer: 3,
    options: [
      { text: 'A precomputed <code>timestamptz</code> for every occurrence, worked out today', why: 'Each instant is right only under today’s tzdata. If Germany changes its rules before then, the stored instants no longer mean 09:00 in Berlin.' },
      { text: 'The time with a fixed offset, <code>09:00+01:00</code>, plus the weekday', why: '+01:00 is Berlin’s winter offset only. From Mar 28 to Oct 31, 2027 Berlin is on +02:00, so the stand-up would land at 10:00 local all summer.' },
      { text: 'One <code>timestamptz</code> column, because it keeps Lena’s zone with the value', why: 'timestamptz stores only the UTC instant and drops the zone, so neither her zone nor “09:00 local” survives the insert.' },
      { text: 'Local time <code>09:00</code>, the zone <code>Europe/Berlin</code> and a weekly rule', why: 'Right. The meeting is defined in Berlin wall-clock time, so store that and the IANA zone, and compute each instant when needed with current rules.' },
    ],
  },

  steps: [
    { // 0 — SETUP / instants vs wall clocks
      chapter: 'setup', short: 'Instants',
      title: 'An instant, a wall clock and a zone',
      body: [
        `Lena lives in Berlin (<code>Europe/Berlin</code>) and Sam in New York (<code>America/New_York</code>). On Feb 10, 2027 at <b>14:30 UTC</b> they join the same call. That moment is an <span class="term">instant</span>: one point on the global timeline, the same for everyone.`,
        `What each of them sees is a <span class="term">wall-clock time</span>: <b>15:30</b> on Lena's clock (CET, UTC+1) and <b>09:30</b> on Sam's (EST, UTC−5). A wall-clock time alone does not identify an instant; you also need the place.`,
        `The <span class="term">time zone</span> is that place's set of rules — today's offset, when daylight saving starts and ends, and the history of past changes — published in the IANA tz database as names like <code>Europe/Berlin</code>. Every design question in this lesson is about which of the three you are storing.`,
      ],
      callout: { kind: 'insight', text: 'Instant = a point in time. Wall-clock time = what a clock shows. Time zone = the rules that map one to the other in a place.' },
      aside: [
        { kind: 'practice', text: `Programming languages separate the same three ideas: Java's <code>Instant</code>, <code>LocalDateTime</code> and <code>ZonedDateTime</code>; Python's aware vs naive <code>datetime</code> plus <code>zoneinfo</code>; JavaScript's <code>Temporal.Instant</code> and <code>Temporal.PlainDateTime</code>. Map your columns to these on purpose.` },
      ],
      metrics: { storedAs: '—', zone: '—', tzGap: '6 h' },
      beats: [
        { say: 'Lena is in Europe/Berlin, Sam in America/New_York.', show: ['users'], para: 0,
          fx: [{ pulse: 'users.lena' }, { pulse: 'users.sam', at: 300 }] },
        { say: 'Their call starts at one instant: 14:30 UTC on Feb 10, 2027.', show: ['#ax-utc', '14:30 UTC · Feb 10, 2027', 'an instant: one point on the timeline'], para: 0,
          fx: [{ pulse: '14:30 UTC · Feb 10, 2027' }, { pulse: 'an instant: one point on the timeline', at: 400 }] },
        { say: 'Sam’s clock shows 09:30: New York is five hours behind UTC in winter.', show: ['#ax-ny', 'New York: 09:30 EST', '14:30 UTC · Feb 10, 2027'], para: 1,
          fx: [{ fly: ['14:30 UTC · Feb 10, 2027', 'New York: 09:30 EST'], kind: 'read', label: '−5 h' }] },
        { say: 'Lena’s clock shows 15:30: Berlin is one hour ahead of UTC in winter.', show: ['#ax-be', 'Berlin: 15:30 CET', '14:30 UTC · Feb 10, 2027'], para: 1,
          fx: [{ fly: ['14:30 UTC · Feb 10, 2027', 'Berlin: 15:30 CET'], kind: 'read', label: '+1 h' }] },
        { say: 'A zone is the set of rules that turns the instant into each wall clock.', show: ['users', 'a wall clock: what a clock there shows'], para: 2,
          fx: [{ tag: ['users.lena', 'IANA name'], tone: 'info' }, { pulse: 'a wall clock: what a clock there shows', at: 400 }] },
      ],
      scene: { view: 'instant', note: '14:30 UTC on Feb 10, 2027 is 09:30 in New York (EST, UTC−5) and 15:30 in Berlin (CET, UTC+1).' },
    },
    { // 1 — PROBLEM / timestamp without time zone
      chapter: 'problem', short: 'No zone',
      title: 'A timestamp without a zone is a reading with no place',
      body: [
        `The <code>events</code> table has <code>created_at timestamp</code> — in Postgres that is <code>timestamp without time zone</code>, a wall-clock value. Two app servers write their own local time: Lena's event <code>e1</code> at 13:30 UTC is stored as <code>14:30</code> by the Berlin server; Sam's <code>e2</code> at 14:00 UTC is stored as <code>09:00</code> by the New York server.`,
        `Now the data lies. <code>ORDER BY created_at</code> puts <code>e2</code> before <code>e1</code>, though <code>e1</code> happened first. Differences between rows are off by the servers' offset. And <code>e3</code>, <code>2027-11-07 01:30</code> in New York, names two different instants, because clocks there show 01:00–01:59 twice that night.`,
        `Postgres also helps you lose information: in a value typed as <code>timestamp</code>, any zone or offset in the input is <b>silently ignored</b>, so <code>'2027-02-10 14:30+01'::timestamp</code> is just <code>14:30</code>.`,
      ],
      callout: { kind: 'warn', text: 'timestamp without time zone stores a wall-clock reading. Written by machines in different zones, the rows cannot be ordered or compared.' },
      aside: [
        { kind: 'gotcha', text: `MySQL's names are the trap here: <code>DATETIME</code> is a wall-clock value, while <code>TIMESTAMP</code> converts from the session zone to UTC and back — and only covers 1970 to 2038-01-19. Spark and BigQuery likewise separate <code>TIMESTAMP</code> (an instant) from <code>TIMESTAMP_NTZ</code> / <code>DATETIME</code> (a wall clock).` },
      ],
      changes: ['+ events.created_at timestamp (no zone)', '~ each server writes its own local time'],
      metrics: { storedAs: 'timestamp', zone: 'server local', tzGap: '6 h' },
      beats: [
        { say: 'created_at is a timestamp without a zone: a wall-clock reading.', show: ['events'], para: 0,
          fx: [{ pulse: 'events.created_at' }, { tag: ['events.created_at', 'no zone'], tone: 'warn', at: 300 }] },
        { say: 'The Berlin server writes 14:30 for e1; the New York server writes 09:00 for e2.', show: ['event rows', 'whose 14:30? whose 09:00?'], para: 0,
          fx: [{ sweep: ['event rows.e1 · lena · Berlin server', 'event rows.e2 · sam · New York server'], each: 400 }, { pulse: 'whose 14:30? whose 09:00?', tone: 'warn', at: 900 }] },
        { say: 'Really e1 came first, at 13:30 UTC, but sorting the stored values puts e2 first.', show: ['really: e1 at 13:30 UTC, e2 at 14:00 UTC', 'ORDER BY created_at → e2, e1 (wrong)'], para: 1,
          fx: [{ pulse: 'really: e1 at 13:30 UTC, e2 at 14:00 UTC', tone: 'good' }, { cross: 'ORDER BY created_at → e2, e1 (wrong)', at: 500 }] },
        { say: 'e3 at 01:30 on Nov 7 in New York could be either of two instants.', show: ['event rows', '01:30 on Nov 7 happens twice in New York'], para: 1,
          fx: [{ tag: ['event rows.e3 · sam · New York server', 'which one?'], tone: 'bad' }, { pulse: '01:30 on Nov 7 happens twice in New York', tone: 'warn', at: 400 }] },
        { say: 'Cast to timestamp, an input offset is silently dropped.', show: ["'14:30+01'::timestamp → 14:30"], para: 2,
          fx: [{ pulse: "'14:30+01'::timestamp → 14:30", tone: 'bad' }] },
      ],
      scene: { view: 'naive', note: 'e1 (13:30 UTC) stored as 14:30 by Berlin; e2 (14:00 UTC) stored as 09:00 by New York; e3 01:30 on Nov 7 is ambiguous.' },
    },
    { // 2 — SOLUTION / timestamptz
      chapter: 'solution', short: 'timestamptz',
      title: 'timestamptz: convert in, store UTC, convert out',
      body: [
        `Make the column <code>created_at timestamptz</code> (<code>timestamp with time zone</code>). On input, Postgres converts the value to UTC using the offset in the string: <code>'2027-02-10 14:30+01'</code> and <code>'2027-02-10 13:30Z'</code> are the same value. If the string has no offset, the session's <code>TimeZone</code> setting is assumed.`,
        `It stores that instant in 8 bytes — the same size as <code>timestamp</code>. Lena's <code>e1</code> is <code>13:30 UTC</code>, Sam's <code>e2</code> is <code>14:00 UTC</code>, and <code>ORDER BY created_at</code> now gives the true order.`,
        `On output it converts back into the session's <code>TimeZone</code>: with <code>SET TimeZone = 'Europe/Berlin'</code>, <code>e1</code> prints as <code>14:30:00+01</code>; with <code>'America/New_York'</code>, as <code>08:30:00-05</code>. Same stored value, different rendering. Keep servers and database sessions on UTC so nothing depends on where a machine happens to run.`,
      ],
      callout: { kind: 'tip', text: 'Record when things happened as timestamptz. It is the same 8 bytes, and every row is a comparable UTC instant.' },
      aside: [
        { kind: 'practice', text: `To show a value in a specific zone, convert explicitly: <code>created_at AT TIME ZONE 'Europe/Berlin'</code> returns a <code>timestamp</code> (Berlin wall-clock time). The reverse, <code>local_ts AT TIME ZONE 'Europe/Berlin'</code> on a <code>timestamp</code>, returns the <code>timestamptz</code> instant.` },
        { kind: 'tryit', text: `<code>SET TimeZone = 'America/New_York'; SELECT '2027-03-20 15:00+01'::timestamptz;</code> prints <code>2027-03-20 10:00:00-04</code> — only 5 hours apart, because New York switched to daylight time on Mar 14 and Berlin not until Mar 28.` },
      ],
      changes: ['~ created_at timestamp → timestamptz', '+ servers and sessions run in UTC'],
      metrics: { storedAs: 'UTC instant', zone: 'session', tzGap: '6 h' },
      beats: [
        { say: 'Inputs carry their offsets: +01 for Lena, −05 for Sam.', show: ["e1: '2027-02-10 14:30+01'", "e2: '2027-02-10 09:00-05'"], para: 0,
          fx: [{ pulse: "e1: '2027-02-10 14:30+01'" }, { pulse: "e2: '2027-02-10 09:00-05'", at: 300 }] },
        { say: 'Each is converted to UTC and stored as an 8-byte instant.', show: ["e1: '2027-02-10 14:30+01'", "e2: '2027-02-10 09:00-05'", 'stored: UTC, 8 bytes'], para: 1,
          fx: [{ fly: ["e1: '2027-02-10 14:30+01'", 'stored: UTC, 8 bytes.e1'], kind: 'write', label: '13:30Z' }, { fly: ["e2: '2027-02-10 09:00-05'", 'stored: UTC, 8 bytes.e2'], kind: 'write', label: '14:00Z', at: 500 }] },
        { say: 'Sorting instants gives the true order: e1, then e2.', show: ['stored: UTC, 8 bytes', 'ORDER BY created_at → e1, e2 (right)'], para: 1,
          fx: [{ sweep: ['stored: UTC, 8 bytes.e1', 'stored: UTC, 8 bytes.e2'], each: 400 }, { pulse: 'ORDER BY created_at → e1, e2 (right)', tone: 'good', at: 800 }] },
        { say: 'On output each session sees the instant in its own TimeZone.', show: ['stored: UTC, 8 bytes', 'TimeZone = Europe/Berlin', 'TimeZone = New_York'], para: 2,
          fx: [{ fly: ['stored: UTC, 8 bytes.e1', 'TimeZone = Europe/Berlin.e1'], kind: 'read', label: '+01' }, { fly: ['stored: UTC, 8 bytes.e1', 'TimeZone = New_York.e1'], kind: 'read', label: '−05', at: 500 }] },
        { say: 'With no offset in the input, the session zone is assumed, so keep sessions on UTC.', show: ['no offset in input → session TimeZone', 'keep servers and sessions on UTC'], para: 2,
          fx: [{ pulse: 'no offset in input → session TimeZone', tone: 'warn' }, { pulse: 'keep servers and sessions on UTC', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'tstz', note: 'e1 13:30 UTC and e2 14:00 UTC stored as instants; Berlin sees 14:30+01 / 15:00+01, New York 08:30-05 / 09:00-05.' },
    },
    { // 3 — MYTH / timestamptz stores the zone
      chapter: 'myth', short: 'Zone?',
      title: 'timestamptz does not store a time zone',
      body: [
        `The name misleads. Insert <code>'2027-02-10 14:30 Europe/Berlin'</code> into a <code>timestamptz</code> and Postgres keeps exactly one thing: the instant <code>13:30 UTC</code>. The zone you typed was used for the conversion and then discarded. Read it back and you get whatever zone your session is in.`,
        `If you need to know <em>where</em> something happened, or show it in the user's own time, store the zone yourself: <code>users.tz text NOT NULL</code> holding an IANA name such as <code>'Europe/Berlin'</code>. Validate it against <code>pg_timezone_names</code> (or your language's tz library) when it is written.`,
        `Store the name, not an offset. <code>+01:00</code> is Berlin in winter, but Berlin is <code>+02:00</code> from Mar 28 to Oct 31, 2027, and several other zones share <code>+01:00</code> in January. An offset describes one instant; a zone describes every instant.`,
      ],
      callout: { kind: 'warn', text: 'timestamptz = an instant. The zone is gone after the insert. Keep the IANA zone name in its own column when it matters.' },
      myth: {
        wrong: 'timestamptz stores the timestamp together with the time zone it was written in.',
        right: 'timestamptz stores only a UTC instant. The zone in the input is used to convert it and then thrown away.',
        why: 'Postgres documents that the stored value is always UTC and the original zone is not retained; output is rendered in the session TimeZone. Other systems differ: Snowflake TIMESTAMP_TZ keeps an offset per value, but still not the zone name.',
      },
      aside: [
        { kind: 'interview', text: `"How would you store timestamps for a global app?" Interviewers listen for the instant/zone split: <code>timestamptz</code> (or epoch UTC) for events, a separate IANA zone column for users or places, conversion only at the edges — and the follow-up that future local events need something different (next step).` },
      ],
      changes: ['+ users.tz text NOT NULL — IANA name', '- relying on timestamptz to remember the zone'],
      metrics: { storedAs: 'UTC instant', zone: 'users.tz', tzGap: '6 h' },
      beats: [
        { say: 'Insert a Berlin time with its zone name.', show: ["INSERT '2027-02-10 14:30 Europe/Berlin'"], para: 0,
          fx: [{ pulse: "INSERT '2027-02-10 14:30 Europe/Berlin'" }] },
        { say: 'Only the UTC instant is stored: 13:30 UTC.', show: ["INSERT '2027-02-10 14:30 Europe/Berlin'", 'stored timestamptz'], para: 0,
          fx: [{ fly: ["INSERT '2027-02-10 14:30 Europe/Berlin'", 'stored timestamptz.instant'], kind: 'write', label: '13:30Z' }, { pulse: 'stored timestamptz.instant', tone: 'good', at: 900 }] },
        { say: 'The zone is not kept anywhere.', show: ['stored timestamptz', 'Europe/Berlin is gone'], para: 0,
          fx: [{ cross: 'stored timestamptz.zone' }, { pulse: 'Europe/Berlin is gone', tone: 'bad', at: 400 }] },
        { say: 'If the zone matters, store its IANA name in its own column.', show: ['users', 'zone in its own column'], para: 1,
          fx: [{ grow: 'users.tz' }, { pulse: 'zone in its own column', tone: 'good', at: 400 }] },
        { say: 'An offset is not a zone: Berlin is +01 in winter and +02 in summer.', show: ['+01:00 is an offset, not a zone', 'Berlin: +01 in winter, +02 in summer'], para: 2,
          fx: [{ pulse: '+01:00 is an offset, not a zone', tone: 'warn' }, { pulse: 'Berlin: +01 in winter, +02 in summer', at: 500 }] },
      ],
      scene: { view: 'nozone', note: 'Inserting 14:30 Europe/Berlin stores 13:30 UTC and nothing else; the zone goes in users.tz.' },
    },
    { // 4 — TECHNIQUE / future local events
      chapter: 'technique', short: 'Future',
      title: 'Future local events: store the local time and the zone',
      body: [
        `Lena schedules a planning meeting for <b>09:00 Berlin time on Nov 2, 2027</b>. Under today's rules that is <code>08:00 UTC</code> (Berlin is back on UTC+1 after Oct 31). It is tempting to store that <code>timestamptz</code> and be done.`,
        `But the meeting is defined by Berlin's wall clock, and Berlin's rules can change before November. Governments do change their rules — Mexico abolished most of its daylight saving in October 2022 — and each change reaches your database as a tzdata update. Suppose Germany stayed on UTC+2: the stored <code>08:00 UTC</code> would now show as <b>10:00</b> in Berlin, an hour off, with no error anywhere.`,
        `So store what the person meant: <code>starts_local timestamp '2027-11-02 09:00'</code> plus <code>tz text 'Europe/Berlin'</code>, and compute the instant when you need it: <code>starts_local AT TIME ZONE tz</code>. Recurring events work the same way, as in iCalendar's <code>DTSTART;TZID=Europe/Berlin</code> plus an <code>RRULE</code>.`,
      ],
      callout: { kind: 'insight', text: 'Past events are instants (timestamptz). Future events set by a local clock are local time + IANA zone; compute the instant late.' },
      aside: [
        { kind: 'practice', text: `If you need an instant to index or to fire reminders, keep a derived <code>starts_at timestamptz</code> next to the local time and zone, and recompute it whenever your tzdata changes. Postgres ships tzdata updates in its minor releases unless built to use the operating system's copy.` },
        { kind: 'gotcha', text: `Do not add <code>interval '24 hours'</code> to move a local event to the next day. In a Berlin session, <code>'2027-03-27 09:00'::timestamptz + interval '1 day'</code> is <code>2027-03-28 09:00+02</code>, but <code>+ interval '24 hours'</code> is <code>10:00+02</code>, because that day has 23 hours.` },
      ],
      changes: ['+ meetings.starts_local timestamp', '+ meetings.tz text', '~ instant computed: starts_local AT TIME ZONE tz'],
      metrics: { storedAs: 'local + zone', zone: 'meetings.tz', tzGap: '5 h' },
      beats: [
        { say: 'The meeting is 09:00 in Berlin on Nov 2, 2027: stored as local time plus zone.', show: ['meetings (local + zone)'], para: 0,
          fx: [{ pulse: 'meetings (local + zone).starts_local' }, { pulse: 'meetings (local + zone).tz', at: 300 }] },
        { say: 'The alternative stores the instant computed today: 08:00 UTC.', show: ['meetings (precomputed)'], para: 0,
          fx: [{ pulse: 'meetings (precomputed).starts_at' }, { tag: ['meetings (precomputed).starts_at', 'today’s rules'], tone: 'info', at: 400 }] },
        { say: 'Then the rules change: suppose Berlin stays on UTC+2.', show: ['tzdata update: Berlin stays on UTC+2 (hypothetical)'], para: 1,
          fx: [{ pulse: 'tzdata update: Berlin stays on UTC+2 (hypothetical)', tone: 'warn' }] },
        { say: 'The precomputed instant now shows 10:00 in Berlin: an hour off, silently.', show: ['meetings (precomputed)', 'still 08:00 UTC → shows 10:00 Berlin'], para: 1,
          fx: [{ fly: ['tzdata update: Berlin stays on UTC+2 (hypothetical)', 'still 08:00 UTC → shows 10:00 Berlin'], kind: 'bad', label: '+02' }, { tint: ['meetings (precomputed)', 'rose'], at: 700 }] },
        { say: 'Local time plus zone is recomputed with the new rules: still 09:00 in Berlin.', show: ['meetings (local + zone)', 'recompute → 07:00 UTC = 09:00 Berlin', 'starts_local AT TIME ZONE tz'], para: 2,
          fx: [{ fly: ['meetings (local + zone).starts_local', 'recompute → 07:00 UTC = 09:00 Berlin'], kind: 'read', label: 'AT TIME ZONE' }, { pulse: 'starts_local AT TIME ZONE tz', tone: 'good', at: 900 }] },
        { say: 'Recurring events use the same idea: a local start, a TZID and a rule.', show: ['RRULE + TZID (iCalendar)'], para: 2,
          fx: [{ pulse: 'RRULE + TZID (iCalendar)' }] },
      ],
      scene: { view: 'future', note: '09:00 Europe/Berlin on 2027-11-02 is 08:00 UTC today; if Berlin stayed on UTC+2 it would be 07:00 UTC.' },
    },
    { // 5 — TRADEOFF / DST gaps and overlaps
      chapter: 'tradeoff', short: 'DST',
      title: 'The hour that never happens, and the hour that happens twice',
      body: [
        `Storing wall-clock times means facing daylight saving. On <b>Mar 28, 2027</b> Berlin's clocks jump from 02:00 CET to 03:00 CEST: local times 02:00–02:59 <b>do not exist</b>, and the day has 23 hours. On <b>Oct 31</b> they go from 03:00 CEST back to 02:00 CET: 02:00–02:59 <b>happens twice</b>, and the day has 25 hours. New York does the same at 02:00 local on <b>Mar 14</b> and <b>Nov 7</b>.`,
        `Something has to decide what such a time means. Postgres reads a non-existent local time with the offset in force just before the jump, so <code>'2027-03-28 02:30'</code> in Berlin becomes <code>03:30+02</code>; an ambiguous one is read as standard time, so <code>'2027-10-31 02:30'</code> becomes <code>02:30+01</code>, the second of the two. Other libraries choose differently; Python lets you pick with <code>fold</code>.`,
        `For data, decide deliberately: reject non-existent times at input, ask the user which 02:30 they meant, or document the rule you apply. For schedules, avoid local times between 01:00 and 03:00 for jobs, or schedule them in UTC — depending on the scheduler, a daily 02:30 Berlin job can be skipped on one night and run twice on another.`,
      ],
      callout: { kind: 'warn', text: 'Local times are not unique and not continuous. Every column that stores them needs a rule for the missing hour and the repeated hour.' },
      aside: [
        { kind: 'tryit', text: `<code>SELECT ('2027-03-29 00:00'::timestamp AT TIME ZONE 'Europe/Berlin') - ('2027-03-28 00:00'::timestamp AT TIME ZONE 'Europe/Berlin');</code> returns <code>23:00:00</code>; the same for Oct 31 → Nov 1 returns <code>1 day 01:00:00</code>.` },
      ],
      changes: ['~ local times 02:00–02:59 on Mar 28: do not exist', '~ local times 02:00–02:59 on Oct 31: occur twice'],
      metrics: { storedAs: 'local + zone', zone: 'Europe/Berlin', tzGap: '6 h / 5 h' },
      beats: [
        { say: 'Mar 28, 2027: Berlin’s clocks jump from 02:00 straight to 03:00.', show: ['Mar 28, 2027 · spring forward'], para: 0,
          fx: [{ sweep: ['00:00 CET', '01:00 CET', '03:00 CEST', '04:00 CEST'], each: 300 }] },
        { say: 'Local 02:00–02:59 never happens that night, so the day has 23 hours.', show: ['Mar 28, 2027 · spring forward', '02:00–02:59 never happens'], para: 0,
          fx: [{ pulse: '02:00–02:59 never happens', tone: 'bad' }, { tag: ['03:00 CEST', 'skipped 02:00'], tone: 'warn', at: 400 }] },
        { say: 'Oct 31: clocks go back from 03:00 to 02:00, so 02:00–02:59 happens twice.', show: ['Oct 31, 2027 · fall back'], para: 0,
          fx: [{ sweep: ['01:00 CEST', '02:00 CEST', '02:00 CET', '03:00 CET'], each: 300 }, { pulse: '02:00–02:59 happens twice', tone: 'warn', at: 1300 }] },
        { say: 'Postgres reads a missing 02:30 as 03:30+02, and an ambiguous 02:30 as 02:30+01.', show: ["'02:30' → read as 03:30+02", "'02:30' → read as 02:30+01"], para: 1,
          fx: [{ pulse: "'02:30' → read as 03:30+02" }, { pulse: "'02:30' → read as 02:30+01", at: 500 }] },
        { say: 'Decide the rule yourself, and keep scheduled jobs out of 01:00–03:00 local, or in UTC.', show: ['Mar 28, 2027 · spring forward', 'Oct 31, 2027 · fall back'], para: 2,
          fx: [{ tag: ['02:00 CEST', 'job runs'], tone: 'warn' }, { tag: ['02:00 CET', 'runs again'], tone: 'bad', at: 400 }] },
      ],
      scene: { view: 'dst', note: 'Berlin 2027: Mar 28 skips 02:00–02:59 (23 h day); Oct 31 repeats it (25 h day).' },
    },
    { // 6 — TECHNIQUE / daily rollups
      chapter: 'technique', short: 'Rollups',
      title: 'A daily rollup needs a local day boundary',
      body: [
        `Four orders: <code>o1</code> at 13:00 UTC on Mar 20, <code>o2</code> at 23:30, <code>o3</code> at 02:00 UTC on Mar 21, <code>o4</code> at 15:00. Grouped by UTC date that is 2 and 2. But <code>o2</code> is 00:30 on <b>Mar 21</b> for Lena in Berlin, and <code>o3</code> is 22:00 on <b>Mar 20</b> for Sam in New York.`,
        `So "orders per day" has three answers: <b>2 · 2</b> in UTC, <b>1 · 3</b> in Berlin and <b>3 · 1</b> in New York. A user's "today" is their local day, so group on it: <code>GROUP BY (created_at AT TIME ZONE 'Europe/Berlin')::date</code> in Postgres, <code>DATE(created_at, 'Europe/Berlin')</code> in BigQuery, <code>CONVERT_TIMEZONE('Europe/Berlin', created_at)::date</code> in Snowflake. Per-user reports use <code>AT TIME ZONE u.tz</code>.`,
        `Pre-aggregated tables need the same care. A table of UTC-day totals cannot be re-cut into Berlin days, because the boundary falls inside a UTC day. Roll up by UTC <b>hour</b> and sum hours into local days per zone — which works for whole-hour offsets but not for zones like India (+05:30) or Nepal (+05:45), which need 15-minute buckets or per-zone rollups.`,
      ],
      callout: { kind: 'tip', text: 'Pick the day boundary on purpose: the user’s zone for user-facing numbers, one business zone (or UTC) for company metrics — and label it.' },
      aside: [
        { kind: 'interview', text: `Product analytics interviews love "DAU for a global app". A strong answer names the boundary — UTC for a single company metric, or the user's local day for per-user streaks — explains that the choice changes the numbers (as o2 and o3 show), and stores hourly UTC aggregates so any zone's day can be rebuilt.` },
      ],
      changes: ["+ GROUP BY (created_at AT TIME ZONE 'Europe/Berlin')::date", '~ pre-aggregate by UTC hour, not UTC day'],
      metrics: { storedAs: 'UTC instant', zone: 'reader’s zone', tzGap: '5 h' },
      beats: [
        { say: 'Four orders, stored as UTC instants.', show: ['orders'], para: 0,
          fx: [{ sweep: ['orders.o1', 'orders.o2', 'orders.o3', 'orders.o4'], each: 300 }] },
        { say: 'By UTC date: two orders on Mar 20, two on Mar 21.', show: ['orders', 'orders per day'], para: 1,
          fx: [{ pulse: 'orders per day.UTC' }] },
        { say: 'In Berlin, o2 at 23:30 UTC is already 00:30 on Mar 21.', show: ['orders', 'orders per day'], para: 0,
          fx: [{ fly: ['orders.o2', 'orders per day.Europe/Berlin'], kind: 'read', label: 'Mar 21' }, { pulse: 'orders per day.Europe/Berlin', tone: 'warn', at: 800 }] },
        { say: 'In New York, o3 at 02:00 UTC is still 22:00 on Mar 20.', show: ['orders', 'orders per day'], para: 0,
          fx: [{ fly: ['orders.o3', 'orders per day.America/New_York'], kind: 'read', label: 'Mar 20' }, { pulse: 'orders per day.America/New_York', tone: 'warn', at: 800 }] },
        { say: 'Group on the local date of the zone you report for.', show: ["GROUP BY (created_at AT TIME ZONE 'Europe/Berlin')::date", "BigQuery: DATE(created_at, 'Europe/Berlin')"], para: 1,
          fx: [{ pulse: "GROUP BY (created_at AT TIME ZONE 'Europe/Berlin')::date", tone: 'good' }, { pulse: "BigQuery: DATE(created_at, 'Europe/Berlin')", at: 400 }] },
        { say: 'UTC-day totals cannot be re-cut; hourly UTC totals can be summed into any whole-hour zone’s days.', show: ['a UTC-day rollup cannot be re-cut', 'roll up hourly in UTC, then per zone'], para: 2,
          fx: [{ cross: 'a UTC-day rollup cannot be re-cut' }, { pulse: 'roll up hourly in UTC, then per zone', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'rollup', note: 'o1–o4 on Mar 20–21, 2027: 2·2 per UTC day, 1·3 per Berlin day, 3·1 per New York day.' },
    },
    { // 7 — NUMBERS / how far apart
      chapter: 'numbers', short: 'Gap',
      title: 'How far apart are New York and Berlin?',
      body: [
        `Usually 6 hours: a 09:00 call in New York is 15:00 in Berlin. But the two cities change their clocks on different dates. In 2027 New York moves to EDT on <b>Mar 14</b> and back on <b>Nov 7</b>; Berlin moves to CEST on <b>Mar 28</b> and back on <b>Oct 31</b>.`,
        `So for two weeks in March (Mar 14–27) and one week around Halloween (Oct 31–Nov 6) the cities are only <b>5 hours</b> apart, and the 09:00 New York call is at <b>14:00</b> in Berlin. A system that stored "Berlin = New York + 6 h", or a fixed offset per user, gets those weeks wrong.`,
        `Move the date and the meeting time. The offsets come from each zone's rules for that day — exactly what a stored IANA zone name gives you and a stored offset does not.`,
      ],
      callout: { kind: 'tip', text: 'The gap between two zones is a function of the date. Compute it from both zones’ rules; never store it.' },
      aside: [
        { kind: 'gotcha', text: `Cross-zone recurring meetings must be anchored in one zone. A weekly 09:00 New York meeting moves for Berlin attendees in the gap weeks; anchoring it in Berlin moves it for New York instead. Calendars handle this by storing the organiser's TZID with the rule.` },
      ],
      calc: {
        title: '09:00 in New York is when in Berlin?',
        intro: 'Offsets from each zone’s 2027 rules for the chosen day (daytime, after any switch that morning).',
        inputs: [
          { id: 'd', label: 'Date in 2027', min: 1, max: 365, step: 1, value: 80, fmt: dayLabel },
          { id: 'h', label: 'Meeting time in New York', min: 6, max: 12, step: 1, value: 9, fmt: hh },
        ],
        outputs: [
          { label: 'New York offset', value: v => utc(nyOff(v.d)), hint: 'EDT Mar 14 – Nov 6' },
          { label: 'Berlin offset', value: v => utc(beOff(v.d)), hint: 'CEST Mar 28 – Oct 30' },
          { label: 'Hours apart', value: v => beOff(v.d) - nyOff(v.d), fmt: n => `${n} h`, tone: v => (beOff(v.d) - nyOff(v.d)) === 5 ? 'warn' : null },
          { label: 'Meeting in Berlin', value: v => hh(v.h + beOff(v.d) - nyOff(v.d)), tone: v => (beOff(v.d) - nyOff(v.d)) === 5 ? 'warn' : 'good' },
        ],
        note: v => {
          const gap = beOff(v.d) - nyOff(v.d);
          return `On <b>${dayLabel(v.d)}, 2027</b> New York is <b>${utc(nyOff(v.d))}</b> and Berlin <b>${utc(beOff(v.d))}</b>, so ${hh(v.h)} in New York is <b>${hh(v.h + gap)}</b> in Berlin${gap === 5 ? ' — one of the weeks when the clocks are only 5 hours apart' : ''}.`;
        },
      },
      metrics: { storedAs: 'local + zone', zone: 'IANA rules', tzGap: '5–6 h' },
      beats: [
        { say: 'New York is on daylight time from Mar 14 to Nov 7, 2027.', show: ['New York on EDT (UTC−4)'], para: 0,
          fx: [{ pulse: 'New York on EDT (UTC−4)' }] },
        { say: 'Berlin is on summer time from Mar 28 to Oct 31: two weeks later, one week earlier.', show: ['Berlin on CEST (UTC+2)', 'New York on EDT (UTC−4)'], para: 0,
          fx: [{ pulse: 'Berlin on CEST (UTC+2)' }] },
        { say: 'Most of the year 09:00 in New York is 15:00 in Berlin.', show: ['09:00 New York = 15:00 Berlin'], para: 1,
          fx: [{ pulse: '09:00 New York = 15:00 Berlin', tone: 'good' }] },
        { say: 'In the gap weeks the cities are 5 hours apart, and the call is at 14:00 in Berlin.', show: ['Mar 14–27: 5 h apart', 'Oct 31–Nov 6: 5 h apart', 'in the gap weeks = 14:00 Berlin'], para: 1,
          fx: [{ pulse: 'Mar 14–27: 5 h apart', tone: 'warn' }, { pulse: 'Oct 31–Nov 6: 5 h apart', tone: 'warn', at: 400 }, { pulse: 'in the gap weeks = 14:00 Berlin', tone: 'warn', at: 800 }] },
        { say: 'Move the date: the offsets come from each zone’s rules for that day.', show: ['Berlin on CEST (UTC+2)', 'New York on EDT (UTC−4)'], para: 2,
          fx: [{ sweep: ['New York on EDT (UTC−4)', 'Berlin on CEST (UTC+2)'], each: 400 }] },
      ],
      scene: { view: 'gap', note: '2027: New York on EDT Mar 14–Nov 7, Berlin on CEST Mar 28–Oct 31; 5 h apart Mar 14–27 and Oct 31–Nov 6.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'Instants in UTC, zones by name, local time when it is meant',
      body: [
        `When something <b>happened</b>, store an instant: <code>timestamptz</code>, which is UTC inside and has no zone. When you need <b>where</b>, store the IANA zone name in its own column. When a person sets a <b>future local time</b>, store the local time plus the zone and compute the instant late, because the rules can change.`,
        `Expect local time to be irregular: one hour a year does not exist and one happens twice, and two zones are not a fixed number of hours apart. Report on the reader's local day, keep hourly UTC aggregates so other zones can be rebuilt, and run servers and sessions in UTC.`,
      ],
      callout: { kind: 'insight', text: 'Ask of every time column: is it an instant, a wall-clock time, or a date — and if it is local, in which zone?' },
      aside: [
        { kind: 'interview', text: `A compact answer to "how do you handle time zones?": "Events as timestamptz in UTC; user and venue zones as IANA names; future local events as local time + zone, materialised on read; reports cut on the reader's local day; DST gaps and overlaps handled by an explicit rule."` },
      ],
      metrics: { storedAs: 'instant / local + zone', zone: 'IANA name', tzGap: '5–6 h' },
      beats: [
        { say: 'Something happened: store a timestamptz instant.', show: ['what to store'], para: 0,
          fx: [{ pulse: 'what to store.something happened' }] },
        { say: 'Whose zone: an IANA name in its own column.', show: ['what to store'], para: 0,
          fx: [{ pulse: 'what to store.whose zone' }] },
        { say: 'A future local event: local timestamp plus zone, converted late.', show: ['what to store'], para: 0,
          fx: [{ pulse: 'what to store.a future local event', tone: 'good' }] },
        { say: 'Reports use the reader’s local day; servers and sessions stay on UTC.', show: ['what to store'], para: 1,
          fx: [{ sweep: ['what to store.a daily report', 'what to store.servers and sessions'], each: 400 }] },
      ],
      scene: { view: 'recap', note: 'Instants, zones, future local events, dates and daily reports: what to store for each.' },
    },
  ],
};
