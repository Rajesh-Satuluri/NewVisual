/* content/case-music-streaming.js — "Case: Music Streaming Plays", as DATA.
   An interview case study: "Design the data model for a Spotify-style
   service, then write SQL for streams per artist, top tracks per country and
   new-listener retention." Scene: db/case-music-streaming-scene.js.

   One story: Mon 1 Mar 2027. 10 raw play rows (p3 delivered twice) → 9 plays
   → 6 streams (≥ 30 s). Nova 4, Kito 2 (featured on T2), Lumen 2; Σ over
   artists 8. US top tracks: Tide 41,200, Glass and Ember tied on 38,900,
   Drift 12,050. New listeners cara and dev; cara returns Mar 4 → 50 %. */

import { fmt } from '../db/learn-cards.js';

/* decimal byte units (1 TB = 10^12 B), to match the lesson text */
const decBytes = b => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB']; let i = 0;
  while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
  return `${fmt.dec(b, b < 10 && i ? 1 : 0)} ${u[i]}`;
};

export const caseMusicStreamingLesson = {
  id: 'case-music-streaming',
  title: 'Case: Music Streaming Plays',
  group: 'Interview Case Studies',
  summary: 'A full mock of the classic round: model a Spotify-style service (artists and tracks many-to-many, albums, playlists, play events), declare a play fact and what counts as a stream, then write SQL for daily streams per artist, top tracks per country with ties and 7-day retention of new listeners, and handle the billions-of-plays and auditable-royalties curveballs.',
  minutes: 19,
  level: 'advanced',
  metrics: ['tables', 'grain', 'msStreams', 'retainedPct'],
  legend: [],
  goals: [
    { text: 'Clarify the prompt: what counts as a stream?', step: 0 },
    { text: 'Entities, cardinality and the access patterns', step: 1 },
    { text: 'OLTP catalogue: tracks and artists many-to-many', step: 2 },
    { text: 'The play fact at a declared grain', step: 3 },
    { text: 'SQL: daily streams per artist', step: 4 },
    { text: 'SQL: top tracks per country, with ties', step: 5 },
    { text: 'SQL: 7-day retention of new listeners', step: 6 },
    { text: 'Curveball: billions of plays a day', step: 7 },
    { text: 'Curveball: auditable royalties, then podcasts', step: 8 },
    { text: 'Follow-up questions', step: 9 },
    { text: 'What a strong answer shows', step: 10 },
  ],

  check: {
    q: `Product announces that from Apr 1 a stream counts only after 45 seconds, not 30. Finance needs March royalty statements to stay exactly as issued; charts must use the new rule from Apr 1. How do you change the model?`,
    answer: 3,
    options: [
      { text: 'Run a one-off backfill that recomputes an <code>is_stream</code> column on every historical row with the 45-second rule.', why: 'That rewrites March. Statements already issued would no longer match the data behind them, which is exactly what an audit catches.' },
      { text: 'Change the threshold in the shared streams view from 30 000 to 45 000 milliseconds.', why: 'A view applies its rule to every date it reads, so March charts and any rebuilt March statement silently change as well.' },
      { text: 'From Apr 1, stop loading plays shorter than 45 seconds into <code>fct_play</code>, so every row is a stream.', why: 'Dropping short plays loses skips and partial listens for good, and a later rule change could never be applied to the missing rows.' },
      { text: 'Keep <code>ms_played</code> raw and version the rule (threshold, valid from); apply the version in force on each <code>play_date</code>.', why: 'Right. The raw fact never changes; March plays still meet rule v1 (30 s) and April plays rule v2 (45 s). Allocations record the rule version, so any statement can be rebuilt.' },
    ],
  },

  steps: [
    { // 0 — PROMPT & CLARIFY
      chapter: 'setup', short: 'The prompt',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>"Design the data model for a Spotify-style music service. Then write SQL for streams per artist."</em> The first clarifying question decides everything that follows: <b>what counts as a stream?</b> Then scale, which decisions the data drives (charts, royalties, recommendations), freshness, and whether "country" means the account's country or where the play happened.`,
        `Agree and say out loud: a <b>stream</b> is 30 seconds or more of one track (the common industry rule, and the one Spotify uses for royalty-bearing streams); about <b>500 M users and 4 B plays a day</b>; a track can have <b>several artists</b>; daily metrics use the UTC date; and country is <b>where the play happened</b>.`,
        `One small sample carries the whole case: Monday 1 March 2027, three artists (Nova, Kito, Lumen), three tracks, and five listeners: ada and ben, who have listened for years, and cara, dev and eli, who are new.`,
      ],
      callout: { kind: 'tip', text: 'Every metric in this round is a count of streams. Define the stream before you draw a table, and keep the raw duration so the definition can change.' },
      aside: [
        { kind: 'interview', text: `Interviewers deliberately leave "stream" undefined to see if you notice. Saying "I'll keep <code>ms_played</code> raw and apply the 30-second rule in the metric layer, so a rule change doesn't rewrite history" earns the signal before any SQL is written.` },
        { kind: 'gotcha', text: `"Country" is ambiguous: the account's registration country, the billing country, or the country the play came from. Charts are usually per play location; payouts may follow the subscription market. Pick one per metric and say which.` },
      ],
      metrics: { tables: 0, grain: '—', msStreams: '—', retainedPct: '—' },
      beats: [
        { say: 'The prompt: a music service, then streams per artist.', show: ['Design the data model'], para: 0,
          fx: [{ pulse: 'Design the data model' }] },
        { say: 'First question: what counts as a stream?', show: ['Ask first', 'What counts as a stream?'], para: 0,
          fx: [{ pulse: 'What counts as a stream?', tone: 'warn' }, { fly: ['What counts as a stream?', 'stream = 30 s or more'], kind: 'read', label: '30 s', at: 500 }] },
        { say: 'Then scale, decisions, freshness and which country.', show: ['Scale?', 'Decisions?', 'Freshness?', 'Country: the account'], para: 0,
          fx: [{ sweep: ['Scale?', 'Decisions?', 'Freshness?', 'Country: the account'], each: 300 }] },
        { say: 'Agreed: 4 B plays a day, several artists per track, country of the play.', show: ['Agreed', '500 M users', 'several artists', 'UTC date', 'where the play happened'], para: 1,
          fx: [{ sweep: ['500 M users', 'several artists', 'UTC date', 'where the play happened'], each: 280 }] },
      ],
      scene: { view: 'prompt', note: 'Define the stream first; then scale, decisions, freshness, and which country.' },
    },

    { // 1 — ENTITIES & ACCESS PATTERNS
      chapter: 'problem', short: 'Entities',
      title: 'Entities, cardinality and access patterns',
      body: [
        `The catalogue: <b>artists</b>, <b>albums</b>, <b>tracks</b>. An album has many tracks; artists and tracks are <b>many-to-many</b> (T2 "Tide" is Nova featuring Kito). <b>Playlists</b> hold tracks in order, and a track sits on many playlists. <b>Users</b> generate <b>plays</b>: one event per playback of one track.`,
        `Access patterns: <b>play</b> appends an event and never updates it (4 B a day); <b>charts</b> count streams by track, country and day; <b>royalties</b> count streams per track per rights holder, monthly and auditable; <b>listener</b> features need each user's history and retention. The catalogue is small and changes slowly; plays are huge and append-only, so they live in different systems.`,
      ],
      callout: { kind: 'insight', text: 'Split the model by write pattern: a relational catalogue that is updated, and an event log that is only ever appended to.' },
      aside: [
        { kind: 'interview', text: `Draw the M:N between artists and tracks early and say why: features, duets and remixes. Interviewers often ask "what if a track has two artists?" later; answering it in the first five minutes is a strong signal.` },
        { kind: 'practice', text: `Clients send several events per playback (start, progress, end). The play fact is built from them: one row per playback with the final <code>ms_played</code> and an end reason. The Event Tracking Schema lesson covers the raw event envelope.` },
      ],
      metrics: { tables: 6, grain: '—', msStreams: '—', retainedPct: '—' },
      beats: [
        { say: 'Artists and tracks are many-to-many: Tide is Nova featuring Kito.', show: ['artists', 'tracks', 'M:N'], para: 0,
          fx: [{ draw: ['artists', 'tracks'] }, { tag: ['M:N', 'features'], tone: 'info', at: 500 }] },
        { say: 'An album has many tracks; playlists hold tracks in order.', show: ['albums', 'tracks', 'playlists', '1:N', 'M:N ordered'], para: 0,
          fx: [{ pulse: '1:N' }, { pulse: 'M:N ordered', at: 400 }] },
        { say: 'Users generate plays: one event per playback of one track.', show: ['users', 'plays', 'tracks', 'plays 1:N'], para: 0,
          fx: [{ fly: ['users', 'plays'], kind: 'write', label: 'play' }, { sweep: ['plays.play_id', 'plays.ms_played'], at: 700 }] },
        { say: 'Plays are append-only and enormous: 4 B a day.', show: ['plays', 'play: append an event'], para: 1,
          fx: [{ lock: 'plays', label: 'append-only' }, { pulse: 'play: append an event', at: 400 }] },
        { say: 'Charts, royalties and listener features read them in different shapes.', show: ['charts: streams by track', 'royalties: streams per track', 'listener: history'], para: 1,
          fx: [{ sweep: ['charts: streams by track', 'royalties: streams per track', 'listener: history'], each: 350 }] },
      ],
      scene: { view: 'entities', note: 'artists M:N tracks, albums 1:N tracks, playlists M:N tracks (ordered), users 1:N plays.' },
    },

    { // 2 — OLTP SCHEMA
      chapter: 'solution', short: 'OLTP',
      title: 'The OLTP catalogue: a junction with a role',
      body: [
        `<code>track_artists(track_id, artist_id, role)</code> with <code>PRIMARY KEY (track_id, artist_id)</code> resolves the many-to-many. The <code>role</code> (primary, featured, remixer) matters: the artist page lists "appears on" separately, and royalties may treat roles differently. T2 has two rows: (T2, Nova, primary) and (T2, Kito, featured).`,
        `<code>tracks</code> carries <code>album_id</code>, <code>duration_ms</code> and the <code>isrc</code>, the industry recording code, under a <code>UNIQUE</code> constraint so the same recording delivered twice by a distributor cannot become two tracks. <code>playlist_tracks(playlist_id, position, track_id, added_at)</code> keeps order; a fractional <code>position</code> (insert between 2 and 3 at 2.5) lets a drag-and-drop move update one row instead of renumbering the playlist.`,
        `Plays are <b>not</b> in this database. Writing 4 B rows a day into the catalogue's OLTP store would buy nothing: no transaction ever reads a play back. The client sends events to a log (Kafka, Kinesis) that lands in the lake, and only aggregates flow back to the product, such as play counts on the artist page.`,
      ],
      callout: { kind: 'insight', text: 'The decision interviewers look for: the artist is not a column on tracks. A junction table with a role is the only shape that survives features and remixes.' },
      aside: [
        { kind: 'interview', text: `If asked "why not <code>artist_ids ARRAY</code> on tracks?": it works for display, but you lose the foreign key, the role and an index from artist to tracks. Say that the junction is what the artist page and the royalty job both query.` },
        { kind: 'gotcha', text: `Fractional positions run out of precision after many inserts between the same two neighbours. Rebalance a playlist's positions occasionally, or use string keys that sort lexically (fractional indexing), which can always be extended.` },
      ],
      changes: ['+ track_artists PK (track_id, artist_id) + role', '+ tracks.isrc UNIQUE', '+ playlist_tracks fractional position'],
      metrics: { tables: 7, grain: '—', msStreams: '—', retainedPct: '—' },
      beats: [
        { say: 'The junction: one row per track and artist, with a role.', show: ['track_artists', 'PK (track_id, artist_id) + role'], para: 0,
          fx: [{ sweep: ['track_artists.track_id', 'track_artists.artist_id'] }, { pulse: 'track_artists.role', at: 600 }, { pulse: 'PK (track_id, artist_id) + role', at: 900 }] },
        { say: 'T2 has two rows: Nova as primary, Kito as featured.', show: ['track_artists', 'artists'], para: 0,
          fx: [{ fly: ['artists.artist_id', 'track_artists.artist_id'], kind: 'write', label: 'Nova' }, { fly: ['artists.artist_id', 'track_artists.artist_id'], kind: 'write', label: 'Kito', at: 600 }] },
        { say: 'A unique ISRC stops the same recording from becoming two tracks.', show: ['tracks', 'albums'], para: 1,
          fx: [{ pulse: 'tracks.isrc' }, { tag: ['tracks.isrc', 'one recording'], tone: 'good', at: 400 }] },
        { say: 'Playlists keep order with a fractional position.', show: ['playlists', 'playlist_tracks', 'reorder: fractional position'], para: 1,
          fx: [{ pulse: 'playlist_tracks.position' }, { pulse: 'reorder: fractional position', at: 400 }] },
        { say: 'Plays do not go here: they go to the event log.', show: ['plays are not in this database'], para: 2,
          fx: [{ pulse: 'plays are not in this database', tone: 'bad' }] },
      ],
      scene: { view: 'oltp', note: 'artists, albums, tracks (isrc UNIQUE), track_artists with role, playlists with ordered positions.' },
    },

    { // 3 — ANALYTICS MODEL
      chapter: 'solution', short: 'Play fact',
      title: 'The analytics model: a play fact at a declared grain',
      body: [
        `<b>fct_play</b> is a <span class="term">transaction fact</span> at the grain <b>one row per playback of one track by one user</b>, keyed by the client's <code>play_id</code>. It stores <code>played_at</code> in UTC, the <code>play_date</code>, the raw <code>ms_played</code>, the <code>country</code> the play came from, and the <code>source</code> (playlist, album, search). Note what it does not store: a stream flag. Whether a play is a stream is a rule applied on read.`,
        `Dimensions: <code>dim_track</code>, <code>dim_user</code>, <code>dim_date</code>, <code>dim_artist</code>, and <code>bridge_track_artist(track_id, artist_id, role, weight)</code> between track and artist. Weights add up to 1 per track, for the cases where a total must reconcile; plain artist counts ignore them.`,
        `Partition by <code>play_date</code> and cluster by <code>track_id</code>: almost every query filters on dates, and chart and artist queries group or join on track. Load with a <code>MERGE</code> on <code>play_id</code>, because mobile clients retry and the same play can arrive twice.`,
      ],
      callout: { kind: 'tip', text: 'Say the grain as a sentence: “one row per playback of one track”. Then name what is not in the fact (the stream flag) and why.' },
      aside: [
        { kind: 'interview', text: `Expect "why not one row per stream?" Because skips are data too: skip rate per track feeds recommendations, and a later rule change (45 seconds) needs the plays that are not streams today. The Fact Table Types lesson covers transaction facts.` },
        { kind: 'practice', text: `Offline listening uploads plays hours or days later. Partition by <code>play_date</code> (event time), record <code>ingested_at</code>, and rebuild the affected days' aggregates; the Late-Arriving Data lesson shows the idempotent load.` },
      ],
      changes: ['+ fct_play (one row per playback)', '+ bridge_track_artist (role, weight)', '+ PARTITION BY play_date, CLUSTER BY track_id'],
      metrics: { tables: 6, grain: 'playback', msStreams: '—', retainedPct: '—' },
      beats: [
        { say: 'fct_play: one row per playback of one track, keyed by play_id.', show: ['fct_play', 'grain: one row per playback'], para: 0,
          fx: [{ pulse: 'fct_play.play_id' }, { pulse: 'grain: one row per playback', at: 400 }, { tag: ['fct_play', 'transaction fact'], tone: 'info', at: 700 }] },
        { say: 'It keeps ms_played raw and the country of the play itself.', show: ['fct_play'], para: 0,
          fx: [{ sweep: ['fct_play.ms_played', 'fct_play.country'] }, { tag: ['fct_play.ms_played', 'no stream flag'], tone: 'warn', at: 600 }] },
        { say: 'Tracks join to artists through a bridge with role and weight.', show: ['dim_track', 'bridge_track_artist', 'dim_artist'], para: 1,
          fx: [{ draw: ['bridge_track_artist', 'dim_artist'] }, { pulse: 'bridge_track_artist.weight', at: 500 }] },
        { say: 'Users and dates are ordinary dimensions.', show: ['dim_user', 'dim_date', 'fct_play'], para: 1,
          fx: [{ fly: ['fct_play.user_id', 'dim_user.user_id'], kind: 'read' }, { fly: ['fct_play.play_date', 'dim_date.date'], kind: 'read', at: 400 }] },
        { say: 'Partition by play_date, cluster by track_id, MERGE on play_id.', show: ['partition by play_date', 'cluster by track_id', 'fct_play'], para: 2,
          fx: [{ pulse: ['partition by play_date', 'cluster by track_id'] }, { lock: 'fct_play.play_id', label: 'MERGE key', at: 500 }] },
      ],
      scene: { view: 'star', note: 'fct_play: one row per playback, raw ms_played; bridge_track_artist; partition by play_date.' },
    },

    { // 4 — METRIC SQL #1: streams per artist
      chapter: 'technique', short: 'Per artist',
      title: 'Metric 1: daily streams per artist',
      body: [
        `Definition: streams = plays with <code>ms_played ≥ 30 000</code>, deduplicated by <code>play_id</code>, credited in full to <b>every</b> artist on the track. Mar 1: 10 raw rows (p3 arrived twice) → 9 plays → <b>6 streams</b>. p2, p6 (29.5 s) and p9 are skips. Nova gets p1, p3, p4, p7 = <b>4</b>; Kito, featured on Tide, gets p3, p4 = <b>2</b>; Lumen gets p5, p8 = <b>2</b>.`,
        `<code>SELECT b.artist_id,</code><br><code>&nbsp;COUNT(*) AS streams,</code><br><code>&nbsp;COUNT(DISTINCT p.user_id) AS listeners</code><br><code>FROM fct_play p</code><br><code>JOIN bridge_track_artist b</code><br><code>&nbsp;ON b.track_id = p.track_id</code><br><code>WHERE p.play_date = DATE '2027-03-01'</code><br><code>&nbsp;AND p.ms_played &gt;= 30000</code><br><code>GROUP BY b.artist_id;</code><br>Nova: 4 streams, 3 listeners (ada, ben, dev); Kito 2 and 1; Lumen 2 and 2.`,
        `The traps. The per-artist numbers add up to 8 while the day had 6 streams: that is correct for artist credit, but a "total streams" tile must come from <code>fct_play</code>, not from summing artists. Counting raw rows for Nova gives 7 (duplicate and skips included). And listeners cannot be summed across days: Nova's weekly listeners need a distinct count over the week, or a sketch.`,
      ],
      callout: { kind: 'warn', text: 'A bridge fans rows out. Any total taken after the join counts a featured track once per artist, unless you weight it.' },
      aside: [
        { kind: 'interview', text: `The follow-up is "how do I get a total that reconciles?" Answer: <code>SUM(b.weight)</code> instead of <code>COUNT(*)</code>, with weights that add up to 1 per track (say Tide: Nova 0.5, Kito 0.5). Then artist streams add up to 6. Royalty shares are a different, versioned table (the royalties curveball).` },
        { kind: 'gotcha', text: `Dedupe at load, not in every query. If <code>fct_play</code> is appended without a <code>MERGE</code> on <code>play_id</code>, each dashboard needs <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY play_id ORDER BY ingested_at) = 1</code> (BigQuery, Snowflake), and one forgotten filter double-counts.` },
      ],
      metrics: { tables: 2, grain: 'playback', msStreams: 6, retainedPct: '—' },
      beats: [
        { say: 'Ten raw rows on Mar 1; p3 arrived twice.', show: ['plays · Mar 1', 'MERGE on play_id'], para: 0,
          fx: [{ pulse: 'plays · Mar 1.p3 · ben · T2 (again)', tone: 'bad' }, { ghost: 'plays · Mar 1.p3 · ben · T2 (again)', at: 600 }, { pulse: 'MERGE on play_id', at: 800 }] },
        { say: 'Plays under 30 seconds are skips, not streams: p2, p6 and p9.', show: ['plays · Mar 1', 'ms_played ≥ 30 000'], para: 0,
          fx: [{ pulse: 'ms_played ≥ 30 000' }, { cross: 'plays · Mar 1.p2 · ada · T2', at: 300 }, { cross: 'plays · Mar 1.p6 · cara · T1', at: 500 }, { cross: 'plays · Mar 1.p9 · eli · T3', at: 700 }] },
        { say: 'Six streams remain.', show: ['9 plays → 6 streams', 'plays · Mar 1'], para: 0,
          fx: [{ pulse: '9 plays → 6 streams', tone: 'good' }] },
        { say: 'Tide fans out to Nova and Kito: both get full credit.', show: ['track → artists', 'streams · Mar 1'], para: 1,
          fx: [{ fly: ['track → artists.T2 Tide', 'streams · Mar 1.Nova'], kind: 'read', label: '2' }, { fly: ['track → artists.T2 Tide', 'streams · Mar 1.Kito'], kind: 'read', label: '2', at: 500 }] },
        { say: 'Nova 4, Kito 2, Lumen 2: they sum to 8, not 6. Raw rows would give Nova 7.', show: ['streams · Mar 1', 'Σ over artists 8 ≠ 6', 'raw rows for Nova: 7'], para: 2,
          fx: [{ pulse: 'Σ over artists 8 ≠ 6', tone: 'warn' }, { cross: 'raw rows for Nova: 7', at: 600 }] },
      ],
      scene: { view: 'streams', note: '10 rows → 9 plays → 6 streams; Nova 4, Kito 2, Lumen 2 (Σ 8, because Tide credits both).' },
      task: { kind: 'sql', title: 'Streams and listeners per artist, 1 March',
        prompt: `A <b>stream</b> is a play with <code>ms_played ≥ 30000</code>, counted once per <code>play_id</code>, and credited in full to <b>every</b> artist on the track (<code>bridge_track_artist</code>). This <code>fct_play</code> was appended, not merged, so a retried upload can appear twice. For <b>1 March 2027</b> (<code>play_date</code>), return <b>one row per artist</b> with at least one stream, columns <code>artist</code> (the name), <code>streams</code> and <code>listeners</code> (distinct users with a stream), ordered by <code>streams</code> descending, then <code>artist</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE dim_artist (artist_id INTEGER PRIMARY KEY, name TEXT);
INSERT INTO dim_artist VALUES (1, 'Nova'), (2, 'Kito'), (3, 'Lumen');
CREATE TABLE bridge_track_artist (track_id TEXT, artist_id INTEGER, role TEXT, weight REAL);
INSERT INTO bridge_track_artist VALUES
 ('T1', 1, 'primary', 1.0), ('T2', 1, 'primary', 0.5), ('T2', 2, 'featured', 0.5), ('T3', 3, 'primary', 1.0);
CREATE TABLE fct_play (play_id TEXT, user_id TEXT, track_id TEXT, played_at TEXT, play_date TEXT,
  ms_played INTEGER, country TEXT, source TEXT);
INSERT INTO fct_play VALUES
 ('p0', 'ada',  'T3', '2027-02-28 23:50:00', '2027-02-28', 120000, 'SE', 'playlist'),
 ('p1', 'ada',  'T1', '2027-03-01 08:00:00', '2027-03-01', 200000, 'SE', 'playlist'),
 ('p2', 'ada',  'T2', '2027-03-01 08:04:00', '2027-03-01',  12000, 'SE', 'playlist'),
 ('p3', 'ben',  'T2', '2027-03-01 12:00:00', '2027-03-01',  95000, 'US', 'album'),
 ('p3', 'ben',  'T2', '2027-03-01 12:00:00', '2027-03-01',  95000, 'US', 'album'),
 ('p4', 'ben',  'T2', '2027-03-01 12:02:00', '2027-03-01',  95000, 'US', 'album'),
 ('p5', 'cara', 'T3', '2027-03-01 15:00:00', '2027-03-01',  31000, 'US', 'search'),
 ('p6', 'cara', 'T1', '2027-03-01 15:01:00', '2027-03-01',  29500, 'US', 'search'),
 ('p7', 'dev',  'T1', '2027-03-01 18:00:00', '2027-03-01', 180000, 'BR', 'playlist'),
 ('p8', 'dev',  'T3', '2027-03-01 18:04:00', '2027-03-01',  60000, 'BR', 'playlist'),
 ('p9', 'eli',  'T3', '2027-03-01 21:00:00', '2027-03-01',  20000, 'US', 'search');`,
        tables: ['fct_play', 'bridge_track_artist', 'dim_artist'],
        starter: `SELECT b.artist_id,
  COUNT(*) AS streams,
  COUNT(*) AS listeners
FROM fct_play p
JOIN bridge_track_artist b ON b.track_id = p.track_id
GROUP BY b.artist_id;`,
        solution: `SELECT a.name AS artist,
  COUNT(DISTINCT p.play_id) AS streams,
  COUNT(DISTINCT p.user_id) AS listeners
FROM fct_play p
JOIN bridge_track_artist b ON b.track_id = p.track_id
JOIN dim_artist a ON a.artist_id = b.artist_id
WHERE p.play_date = '2027-03-01'
  AND p.ms_played >= 30000
GROUP BY a.name
ORDER BY streams DESC, artist;`,
        ordered: true,
        hints: [
          'Filter first: <code>play_date = \'2027-03-01\'</code> and <code>ms_played &gt;= 30000</code>. p2, p6 (29.5 s) and p9 are skips.',
          'p3 is in the table twice. After the bridge join each row is one (play, artist) pair, so <code>COUNT(DISTINCT p.play_id)</code> removes the duplicate without losing Tide’s credit to Kito.',
          'Listeners are <code>COUNT(DISTINCT p.user_id)</code>; Ben streamed Tide twice but is one listener.',
        ],
        explain: `Nova 4 streams and 3 listeners, Kito 2 and 1, Lumen 2 and 2. Counting raw rows gives Nova 5 and Kito 3 (p3 twice); without the 30-second rule Nova has 6. <code>SUM(b.weight)</code> would give Nova 3 and Kito 1, the weighted credit that adds up to the day’s 6 streams; this metric is full credit, so the artists sum to 8.` },
    },

    { // 5 — METRIC SQL #2: top-N with ties
      chapter: 'technique', short: 'Top N',
      title: 'Metric 2: top tracks per country, with ties',
      body: [
        `"Top 2 tracks per country for Mar 1." Read from the daily aggregate <code>agg_track_country_day</code> (built from <code>fct_play</code> with the stream rule). In the US, across all listeners: Tide 41,200; Glass and Ember <b>tied</b> on 38,900; Drift 12,050.`,
        `<code>SELECT country, track_id, streams</code><br><code>FROM (</code><br><code>&nbsp;SELECT country, track_id, streams,</code><br><code>&nbsp;&nbsp;RANK() OVER (</code><br><code>&nbsp;&nbsp;&nbsp;PARTITION BY country</code><br><code>&nbsp;&nbsp;&nbsp;ORDER BY streams DESC) AS rnk</code><br><code>&nbsp;FROM agg_track_country_day</code><br><code>&nbsp;WHERE play_date = DATE '2027-03-01') t</code><br><code>WHERE rnk &lt;= 2;</code><br>The US returns three rows: Tide (1), Glass (2), Ember (2).`,
        `Ask which tie rule they want. <code>ROW_NUMBER</code> returns exactly two rows but picks Glass or Ember arbitrarily, and can change between runs. <code>RANK</code> keeps ties and leaves a gap (Drift is 4th). <code>DENSE_RANK</code> has no gap, so <code>DENSE_RANK ≤ 3</code> also returns Drift while <code>RANK ≤ 3</code> does not. And <code>country</code> comes from the play, so a US listener abroad counts where they listened.`,
      ],
      callout: { kind: 'tip', text: 'If they insist on exactly N rows, keep ROW_NUMBER but add a deterministic tie-breaker: ORDER BY streams DESC, track_id.' },
      aside: [
        { kind: 'interview', text: `"Top N per group" is the most-asked window-function question. Saying "with ties, RANK; exactly N, ROW_NUMBER with a tie-breaker" before writing SQL is the signal. BigQuery and Snowflake also accept <code>QUALIFY rnk &lt;= 2</code> in place of the subquery (see SQL Window Patterns).` },
      ],
      metrics: { tables: 1, grain: 'track × country × day', msStreams: 6, retainedPct: '—' },
      beats: [
        { say: 'The US on Mar 1: Tide leads; Glass and Ember tie at 38,900.', show: ['agg_track_country_day', '#t-0-0', '#t-1-1', '#t-2-1'], para: 0,
          fx: [{ sweep: ['#t-0-1', '#t-1-1', '#t-2-1', '#t-3-1'] }, { pulse: ['#t-1-1', '#t-2-1'], tone: 'warn', at: 900 }] },
        { say: 'ROW_NUMBER breaks the tie arbitrarily: one of them is dropped.', show: ['#h-2', '#t-1-2', '#t-2-2', 'ROW_NUMBER ≤ 2'], para: 2,
          fx: [{ pulse: ['#t-1-2', '#t-2-2'], tone: 'bad' }, { pulse: 'ROW_NUMBER ≤ 2', tone: 'bad', at: 500 }] },
        { say: 'RANK gives both rank 2, so top 2 returns three rows.', show: ['#h-3', '#t-1-3', '#t-2-3', 'RANK ≤ 2'], para: 1,
          fx: [{ pulse: ['#t-0-3', '#t-1-3', '#t-2-3'], tone: 'good' }, { pulse: 'RANK ≤ 2', tone: 'good', at: 500 }] },
        { say: 'RANK skips to 4 for Drift; DENSE_RANK gives it 3.', show: ['#t-3-3', '#t-3-4', 'DENSE_RANK ≤ 3'], para: 2,
          fx: [{ pulse: '#t-3-3' }, { pulse: '#t-3-4', at: 400 }, { pulse: 'DENSE_RANK ≤ 3', at: 800 }] },
        { say: 'Country is the play’s country, taken from fct_play.', show: ['country = where the play happened'], para: 2,
          fx: [{ pulse: 'country = where the play happened' }] },
      ],
      scene: { view: 'topn', note: 'US, Mar 1: Glass and Ember tie. RANK ≤ 2 → 3 rows; ROW_NUMBER drops one arbitrarily.' },
      task: { kind: 'sql', title: 'Top 2 tracks per country, keeping ties',
        prompt: `From the daily aggregate <code>agg_track_country_day</code>, return the <b>top 2 tracks per country for 1 March 2027</b>, keeping ties: a track is in if <b>fewer than 2 tracks</b> in its country have more streams that day. One row per country and track, columns <code>country</code>, <code>title</code> and <code>streams</code>, ordered by <code>country</code>, then <code>streams</code> descending, then <code>title</code>.`,
        setup: `CREATE TABLE dim_track (track_id TEXT PRIMARY KEY, title TEXT);
INSERT INTO dim_track VALUES ('T1', 'Glass'), ('T2', 'Tide'), ('T3', 'Ember'), ('T4', 'Drift');
CREATE TABLE agg_track_country_day (play_date TEXT, country TEXT, track_id TEXT, streams INTEGER);
INSERT INTO agg_track_country_day VALUES
 ('2027-02-28', 'US', 'T4', 50000), ('2027-02-28', 'US', 'T2', 30000), ('2027-02-28', 'GB', 'T3', 9900),
 ('2027-03-01', 'US', 'T2', 41200), ('2027-03-01', 'US', 'T1', 38900),
 ('2027-03-01', 'US', 'T3', 38900), ('2027-03-01', 'US', 'T4', 12050),
 ('2027-03-01', 'GB', 'T1',  9000), ('2027-03-01', 'GB', 'T2',  9000),
 ('2027-03-01', 'GB', 'T3',  7500), ('2027-03-01', 'GB', 'T4',  3000),
 ('2027-03-01', 'SE', 'T1',  5100), ('2027-03-01', 'SE', 'T3',  4200),
 ('2027-03-01', 'SE', 'T2',  2050), ('2027-03-01', 'SE', 'T4',  1900);`,
        tables: ['agg_track_country_day', 'dim_track'],
        starter: `SELECT a.country, t.title, a.streams,
  ROW_NUMBER() OVER (PARTITION BY a.country
                     ORDER BY a.streams DESC) AS rn
FROM agg_track_country_day a
JOIN dim_track t ON t.track_id = a.track_id
WHERE a.play_date = '2027-03-01'
ORDER BY a.country, a.streams DESC;`,
        solution: `SELECT country, title, streams
FROM (
  SELECT a.country, t.title, a.streams,
    RANK() OVER (PARTITION BY a.country
                 ORDER BY a.streams DESC) AS rnk
  FROM agg_track_country_day a
  JOIN dim_track t ON t.track_id = a.track_id
  WHERE a.play_date = '2027-03-01') r
WHERE rnk <= 2
ORDER BY country, streams DESC, title;`,
        ordered: true,
        hints: [
          'The starter numbers rows with <code>ROW_NUMBER</code>: in the US, Glass and Ember tie on 38,900, and <code>rn &lt;= 2</code> keeps only one of them.',
          '“Fewer than 2 tracks have more streams” is exactly <code>RANK() &lt;= 2</code>. Wrap the window in a subquery and filter outside it; SQLite has no <code>QUALIFY</code>.',
          'Check Great Britain: Glass and Tide tie for first. <code>DENSE_RANK() &lt;= 2</code> would also let Ember (7,500) in.',
        ],
        explain: `GB returns Glass and Tide (tied first), SE Glass and Ember, and the US three rows: Tide, then Ember and Glass tied second. <code>ROW_NUMBER</code> drops one of the US tied tracks; <code>DENSE_RANK</code> adds Ember in GB because it has no gap after a tie; leaving out the date filter ranks 28 February too, and Drift’s 50,000 that day would top the US list.` },
    },

    { // 6 — METRIC SQL #3: retention
      chapter: 'technique', short: 'Retention',
      title: 'Metric 3: 7-day retention of new listeners',
      body: [
        `Definition: a <b>new listener</b> on day D is a user whose first-ever <em>stream</em> is on D; they are <b>retained</b> if they stream again on any of D+1 … D+7. Mar 1 new listeners: cara and dev. eli opened the app on Mar 1 but only played 20 seconds, so his first stream (Mar 3) puts him in the Mar 3 cohort. cara streams again on Thu Mar 4; dev not until Fri Mar 12. <b>1 / 2 = 50%</b>.`,
        `<code>WITH firsts AS (</code><br><code>&nbsp;SELECT user_id, MIN(play_date) AS d0</code><br><code>&nbsp;FROM fct_play WHERE ms_played &gt;= 30000</code><br><code>&nbsp;GROUP BY user_id),</code><br><code>back AS (</code><br><code>&nbsp;SELECT DISTINCT p.user_id</code><br><code>&nbsp;FROM fct_play p JOIN firsts f USING (user_id)</code><br><code>&nbsp;WHERE p.ms_played &gt;= 30000</code><br><code>&nbsp;&nbsp;AND p.play_date BETWEEN f.d0 + 1</code><br><code>&nbsp;&nbsp;&nbsp;AND f.d0 + 7)</code><br><code>SELECT COUNT(*) AS new_listeners,</code><br><code>&nbsp;COUNT(b.user_id) AS retained</code><br><code>FROM firsts f LEFT JOIN back b USING (user_id)</code><br><code>WHERE f.d0 = DATE '2027-03-01';</code><br>(Postgres date arithmetic; BigQuery uses <code>DATE_ADD</code>.)`,
        `The traps. <code>firsts</code> must scan <b>all</b> history: limited to the last 30 days, ada and ben would look new. The Mar 1 cohort is final only after Mar 8. And "new" means first stream, not sign-up or first play; say which one the product means. At scale, <code>firsts</code> comes from a cumulative user table, not a scan (next step).`,
      ],
      callout: { kind: 'insight', text: 'Retention has three definitions to pin down: who enters the cohort (first stream), what counts as coming back (any stream), and the window (days 1–7, not day 7 exactly).' },
      aside: [
        { kind: 'interview', text: `Interviewers often ask "day-7 or within 7 days?" Day-7 retention counts only users active exactly on D+7; "within 7 days" counts any return in D+1 … D+7 and is always at least as high. Name yours. The Retention &amp; Cohorts lesson draws both.` },
      ],
      metrics: { tables: 1, grain: 'user', msStreams: 6, retainedPct: 50 },
      beats: [
        { say: 'cara and dev stream for the first time ever on Mar 1.', show: ['#u-cara', '#u-dev', '#c-cara-1', '#c-dev-1', 'Mar 1 new listeners'], para: 0,
          fx: [{ pulse: ['#c-cara-1', '#c-dev-1'] }, { pulse: 'Mar 1 new listeners', at: 500 }] },
        { say: 'eli played only 20 seconds on Mar 1; his first stream is Mar 3.', show: ['#u-eli', '#c-eli-1', '#c-eli-3', 'eli: first stream Mar 3'], para: 0,
          fx: [{ cross: '#c-eli-1' }, { pulse: '#c-eli-3', at: 500 }, { pulse: 'eli: first stream Mar 3', at: 800 }] },
        { say: 'The window is Mar 2 to Mar 8.', show: ['#window', 'D+1 … D+7'], para: 0,
          fx: [{ pulse: '#window' }, { sweep: ['#d-2', '#d-3', '#d-4', '#d-5', '#d-6', '#d-7', '#d-8'], at: 300 }] },
        { say: 'cara streams on Mar 4: retained. dev returns on Mar 12: too late.', show: ['#c-cara-4', '#c-dev-12', 'retained: cara', 'dev: next stream'], para: 1,
          fx: [{ pulse: '#c-cara-4', tone: 'good' }, { pulse: '#c-dev-12', tone: 'bad', at: 500 }, { pulse: 'retained: cara', tone: 'good', at: 900 }] },
        { say: 'First stream must scan all history, and the cohort is final after Mar 8.', show: ['#window', 'retained: cara'], para: 2,
          fx: [{ tag: ['#window', 'final after Mar 8'], tone: 'info' }] },
      ],
      scene: { view: 'retention', note: 'Mar 1 new listeners cara and dev; only cara streams within Mar 2–8 → 50%. eli belongs to Mar 3.' },
    },

    { // 7 — CURVEBALL: SCALE (numbers)
      chapter: 'numbers', short: 'Scale',
      title: 'Curveball: billions of plays a day',
      body: [
        `"We do 4 billion plays a day." That is about <b>1.46 trillion rows a year</b>, roughly 58 TB at an assumed 40 bytes per row after columnar compression. Partitioning by <code>play_date</code> makes a one-day query read one partition; clustering by <code>track_id</code> lets chart and artist queries skip most blocks inside it.`,
        `Then stop reading the raw fact for dashboards. A daily job reads each new partition once and writes <b>pre-aggregates</b>: <code>agg_artist_day</code> (about 2 M rows a day, 2,000× fewer than plays) and <code>agg_track_country_day</code>. Distinct listeners are not additive, so store a HyperLogLog sketch (BigQuery <code>HLL_COUNT.INIT</code> and <code>HLL_COUNT.MERGE</code>, Snowflake <code>HLL_ACCUMULATE</code> and <code>HLL_COMBINE</code>) and merge sketches for weeks.`,
        `Retention and "first stream" use a <span class="term">cumulative table</span>: <code>user_listen_cum(user_id, first_stream_date, last_stream_date, days_bits)</code>, built each day from yesterday's table full-outer-joined with today's streams (see DAU/MAU &amp; Cumulative Tables). For a viral release, one <code>track_id</code> becomes a hot key in streaming counters; salt it across partitions and sum (see Hot Key Handling).`,
      ],
      callout: { kind: 'tip', text: 'At this scale the raw fact is read once per day by jobs, never by dashboards. Every metric in this case has an aggregate or cumulative table behind it.' },
      calc: {
        title: 'Raw plays versus a daily artist aggregate',
        intro: 'Rows a dashboard would read for one year of data, raw versus pre-aggregated. Storage assumes about 40 bytes per row after columnar compression.',
        inputs: [
          { id: 'plays', label: 'Plays per day', min: 1000000, max: 100000000000, value: 4000000000, log: true, step: 1000000, fmt: v => fmt.big(v) },
          { id: 'artists', label: 'Artists streamed per day', min: 1000, max: 20000000, value: 2000000, log: true, step: 1000, fmt: v => fmt.big(v) },
          { id: 'days', label: 'Days of history', min: 7, max: 1825, value: 365, log: true, step: 1, unit: 'days' },
        ],
        outputs: [
          { label: 'fct_play rows', value: v => v.plays * v.days, fmt: n => fmt.big(n) },
          { label: 'fct_play storage', value: v => v.plays * v.days * 40, fmt: n => decBytes(n) },
          { label: 'agg_artist_day rows', value: v => Math.min(v.artists, v.plays) * v.days, fmt: n => fmt.big(n), tone: () => 'good' },
          { label: 'Reduction', value: v => v.plays / Math.min(v.artists, v.plays), fmt: n => `${fmt.int(n)}×`, tone: (v, n) => n > 100 ? 'good' : 'warn' },
        ],
        bars: {
          title: 'Rows over the whole history',
          log: true,
          fmt: n => fmt.big(n),
          items: v => [
            { label: 'fct_play (raw)', value: v.plays * v.days, tone: 'bad' },
            { label: 'agg_artist_day', value: Math.min(v.artists, v.plays) * v.days, tone: 'good' },
          ],
        },
        note: v => `${fmt.big(v.plays)} plays a day for ${v.days} days is <b>${fmt.big(v.plays * v.days)}</b> rows; the artist aggregate is <b>${fmt.big(Math.min(v.artists, v.plays) * v.days)}</b>, about <b>${fmt.int(v.plays / Math.min(v.artists, v.plays))}×</b> smaller.`,
      },
      aside: [
        { kind: 'interview', text: `The interviewer wants three words: partition, pre-aggregate, cumulative. Then one number: how much smaller each aggregate is. Mention that aggregates are rebuilt for a day when late plays land in it, so they stay idempotent.` },
        { kind: 'gotcha', text: `Clustering by <code>track_id</code> helps chart and artist queries but not "all plays of user 42". If the product needs per-user history at scale, serve it from a separate store keyed by user (a wide-column table partitioned by <code>user_id</code>), not from the warehouse fact.` },
      ],
      metrics: { tables: 4, grain: 'playback', msStreams: 6, retainedPct: 50 },
      beats: [
        { say: 'Each day is one partition of about 4 billion plays.', show: ['fct_play · partitioned by play_date', '#p-1', '#p-7'], para: 0,
          fx: [{ sweep: ['#p-1', '#p-2', '#p-3', '#p-4', '#p-5', '#p-6', '#p-7'], each: 150 }] },
        { say: 'A year is 1.46 trillion rows, about 58 TB.', show: ['4 B plays a day × 365'], para: 0,
          fx: [{ pulse: '4 B plays a day × 365', tone: 'bad' }] },
        { say: 'A daily job reads the new partition once and writes the aggregates.', show: ['#p-7', 'agg_artist_day', 'agg_track_country_day'], para: 1,
          fx: [{ fly: ['#p-7', 'agg_artist_day'], kind: 'flush', label: 'Mar 7' }, { fly: ['#p-7', 'agg_track_country_day'], kind: 'flush', label: 'Mar 7', at: 400 }, { pulse: 'agg_artist_day: ≈ 2 M rows', tone: 'good', at: 900 }] },
        { say: 'Listeners are stored as HLL sketches, because distinct counts don’t add up.', show: ['agg_artist_day'], para: 1,
          fx: [{ pulse: 'agg_artist_day.listeners' }, { tag: ['agg_artist_day.listeners', 'merge, don’t sum'], tone: 'warn', at: 400 }] },
        { say: 'First stream comes from a cumulative user table, updated daily.', show: ['#p-7', 'user_listen_cum'], para: 2,
          fx: [{ fly: ['#p-7', 'user_listen_cum'], kind: 'compact', label: 'FULL OUTER JOIN' }, { pulse: 'user_listen_cum.first_stream_date', at: 900 }] },
        { say: 'A viral release makes one track a hot key: salt it.', show: ['a viral release'], para: 2,
          fx: [{ pulse: 'a viral release', tone: 'warn' }] },
      ],
      scene: { view: 'scale', note: '4 B plays a day: partition by date, read once into aggregates and a cumulative user table.' },
    },

    { // 8 — CURVEBALL: CHANGE
      chapter: 'tradeoff', short: 'Royalties',
      title: 'Curveball: auditable royalties, then podcasts',
      body: [
        `"Royalties must be auditable per play: for any statement, show which plays paid which rights holder, and why." Two things change. Splits become a type-2 table, <code>track_rights_split(track_id, holder_id, share, valid_from, valid_to)</code>: Tide is Nova 70% / Kito 30% until Mar 15, then 60 / 40. And allocation becomes an <b>append-only fact</b>, <code>fct_play_allocation(play_id, holder_id, share, split_version, rule_version)</code>.`,
        `On Mar 1, Tide's two streams (p3, p4) produce four allocation rows at split v1: Nova 0.7 + 0.7 = <b>1.4</b> streams, Kito <b>0.6</b>. Each row names its play, its split version and the stream rule (v1: 30 s). A statement line is a sum over these rows, and an auditor can walk from the line to the rows to the plays. A correction is a new reversing row plus a new row, never an update (the Ledger lesson's rule).`,
        `The cost is real: roughly one row per stream per holder, billions a day, so it is partitioned like <code>fct_play</code> and written once per day. The second change, "add podcasts", is a new playable: episodes and shows join the catalogue, plays get a <code>content_type</code>, and the stream rule and royalty logic differ per type, so the metrics carry the type in their definition.`,
      ],
      callout: { kind: 'insight', text: 'Auditable means reproducible: immutable inputs (plays), versioned rules (split, stream threshold) and an output that records which versions it used.' },
      aside: [
        { kind: 'interview', text: `Interviewers probe "what if a split was wrong for two months?" Answer: insert reversing rows for the affected allocations and new rows at the corrected split, then issue an adjustment on the next statement. Nothing already issued is edited.` },
        { kind: 'gotcha', text: `Joining plays to the <em>current</em> split pays Kito 40% for March plays after the Mar 15 change. Join on <code>play_date</code> within <code>[valid_from, valid_to)</code>, the same as-of join used for SCD2 dimensions.` },
      ],
      changes: ['+ track_rights_split (SCD2)', '+ fct_play_allocation (append-only)', '+ rule_version on every allocation', '+ content_type for podcasts'],
      metrics: { tables: 3, grain: 'play × holder', msStreams: 6, retainedPct: 50 },
      beats: [
        { say: 'Splits are versioned: Tide is 70/30 until Mar 15, then 60/40.', show: ['track_rights_split', 'T2 splits'], para: 0,
          fx: [{ sweep: ['track_rights_split.valid_from', 'track_rights_split.valid_to'] }, { pulse: 'T2 splits.v1 · Nova 70% · Kito 30%', at: 600 }, { grow: 'T2 splits.v2 · Nova 60% · Kito 40%', at: 1000 }] },
        { say: 'Each stream gets one allocation row per holder, append-only.', show: ['fct_play_allocation', 'append-only'], para: 0,
          fx: [{ sweep: ['fct_play_allocation.play_id', 'fct_play_allocation.holder_id', 'fct_play_allocation.share'] }, { lock: 'fct_play_allocation', label: 'append-only', at: 700 }] },
        { say: 'Mar 1 plays use split v1: p3 and p4 each give Nova 0.7 and Kito 0.3.', show: ['T2 splits', 'allocations · Mar 1'], para: 1,
          fx: [{ fly: ['T2 splits.v1 · Nova 70% · Kito 30%', 'allocations · Mar 1.p3 · Nova'], kind: 'write', label: 'v1' }, { sweep: ['allocations · Mar 1.p3 · Nova', 'allocations · Mar 1.p3 · Kito', 'allocations · Mar 1.p4 · Nova', 'allocations · Mar 1.p4 · Kito'], at: 700 }] },
        { say: 'The statement sums them: Nova 1.4, Kito 0.6, traceable back to each play.', show: ['T2 statement · Mar 1', 'statement → rows → play_ids', 'allocations · Mar 1'], para: 1,
          fx: [{ fly: ['allocations · Mar 1', 'T2 statement · Mar 1'], kind: 'flush', label: 'Σ' }, { pulse: 'statement → rows → play_ids', tone: 'good', at: 800 }] },
        { say: 'Every row records its split and rule versions; podcasts arrive as a new playable.', show: ['fct_play_allocation', 'rule v1', 'podcasts'], para: 2,
          fx: [{ pulse: ['fct_play_allocation.split_version', 'fct_play_allocation.rule_version'] }, { pulse: 'podcasts', at: 600 }] },
      ],
      scene: { view: 'change', note: 'Versioned splits, an append-only per-play allocation, and a statement rebuilt from it: Nova 1.4, Kito 0.6.' },
    },

    { // 9 — QUIZ
      chapter: 'insight', short: 'Follow-ups',
      title: 'Follow-up questions the interviewer fires',
      body: [
        `Streaming follow-ups test four things: <b>credit</b> (what a bridge does to totals), <b>place</b> (whose country), <b>time</b> (plays that arrive late) and <b>ties</b> (what "top N" means).`,
        `Answer each with the rule and the row from the example: "the bridge credits Tide to both artists, so artist streams add up to 8 while the day had 6".`,
      ],
      callout: { kind: 'tip', text: 'When unsure, go back to the grain: one row per playback, with its own date and country. Most follow-ups answer themselves from that sentence.' },
      aside: [
        { kind: 'interview', text: `A good habit under pressure: restate the question as a query shape ("so this is a top-N per group with ties") before answering. It buys a few seconds and shows structure.` },
      ],
      quiz: [
        {
          q: `On a dashboard, the sum of Mar 1 streams over all artists is 8, but the "total streams" tile says 6. A stakeholder reports a bug. What do you tell them?`,
          answer: 1,
          options: [
            { text: 'It is a bug: the bridge join duplicates rows, so the per-artist numbers must be divided by two.', why: 'Per-artist credit is meant to be full: Kito did get 2 streams on Tide. Halving everyone would understate every artist with a feature.' },
            { text: 'Both are right: Tide credits Nova and Kito in full, so artist streams overlap; totals come from fct_play, or from weighted credit.', why: 'Right. The bridge fans one stream out to every artist on the track. Use COUNT(*) on fct_play for the total, or SUM(weight) when artist numbers must add up.' },
            { text: 'The total tile is wrong: it should be computed by summing the artist rows so the two always match.', why: 'Summing artist rows double-counts every featured track. The total would grow every time a track adds a featured artist.' },
            { text: 'The difference is the duplicate p3 row, which the artist query forgot to remove.', why: 'p3 is deduplicated at load by the MERGE on play_id. The gap of 2 is Tide’s two streams counted for both Nova and Kito.' },
          ],
        },
        {
          q: `ben moves from the US to Germany on Mar 20 and updates his profile. When the Mar 1 US chart is rebuilt in April, where do his two Tide streams count?`,
          answer: 2,
          options: [
            { text: 'Germany, because dim_user now says DE and charts join to it.', why: 'That restates history. Joining to the user’s current country moves past plays to wherever the user lives now.' },
            { text: 'Nowhere, because the rebuild excludes users whose country changed.', why: 'Excluding movers would make charts depend on later profile edits, which is worse than either country.' },
            { text: 'The US, because the country is stored on each play row when it happens.', why: 'Right. The play fact carries the country of the play, so rebuilding Mar 1 gives the same chart whatever ben does later.' },
            { text: 'Both the US and Germany, one stream each, to reflect the move.', why: 'Splitting a stream between countries has no basis in what happened: both plays happened in the US on Mar 1.' },
          ],
        },
        {
          q: `dev listens offline on a flight on Mar 5; his phone uploads those plays on Mar 7. How should the pipeline handle them?`,
          answer: 0,
          options: [
            { text: 'Write them to the Mar 5 play_date partition, deduplicated by play_id, and rebuild Mar 5’s aggregates.', why: 'Right. Partition by event time, record ingested_at, and make the daily aggregates idempotent so a late day can be recomputed.' },
            { text: 'Write them to the Mar 7 partition, since that is when the data arrived.', why: 'Then Mar 7 gets streams that happened on Mar 5, and Mar 5’s charts and royalties are permanently short.' },
            { text: 'Drop them: plays older than a day are too late for the daily job.', why: 'Offline listening is normal on mobile. Dropping it would underpay artists and bias charts against offline-heavy markets.' },
            { text: 'Store them in a separate late_plays table that charts never read.', why: 'Late plays are ordinary plays. Keeping them apart means every consumer must remember to union them back in.' },
          ],
        },
        {
          q: `"Give me the top 2 tracks in the US on Mar 1, including ties." Tide has 41,200 streams; Glass and Ember have 38,900 each. Which query shape is right?`,
          answer: 3,
          options: [
            { text: '<code>ROW_NUMBER()</code> ordered by streams, keep rows ≤ 2.', why: 'That returns exactly two rows and drops Glass or Ember arbitrarily, which is what “including ties” rules out.' },
            { text: '<code>ORDER BY streams DESC LIMIT 2</code> on the US rows.', why: 'LIMIT has the same problem as ROW_NUMBER: one of the tied tracks is cut, and which one can change between runs.' },
            { text: '<code>DENSE_RANK()</code> ≤ 2, because it has no gaps.', why: 'It returns the same rows here, but it ranks distinct counts, not positions: had Tide and Glass tied at the top, it would also return Ember in third place.' },
            { text: '<code>RANK()</code> partitioned by country, keep rows with rank ≤ 2.', why: 'Right. Both tied tracks get rank 2, so the query returns Tide, Glass and Ember, and the next track starts at rank 4.' },
          ],
        },
      ],
      metrics: { tables: 4, grain: 'playback', msStreams: 6, retainedPct: 50 },
      beats: [
        { say: 'Credit: a featured track counts for every artist on it.', show: ['Featured artists', 'Σ over artists 8'], para: 0,
          fx: [{ pulse: 'Σ over artists 8' }] },
        { say: 'Place: the country is on the play, not looked up from the user.', show: ['Country', 'ben moves'], para: 0,
          fx: [{ pulse: 'ben moves' }] },
        { say: 'Time: late plays land in the day they happened.', show: ['Late plays', 'land in their own play_date'], para: 0,
          fx: [{ pulse: 'land in their own play_date' }] },
        { say: 'Ties: top N with ties is RANK.', show: ['Ties', 'RANK ≤ 2 returns 3 rows'], para: 1,
          fx: [{ pulse: 'RANK ≤ 2 returns 3 rows', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Follow-ups probe credit through the bridge, the play’s country, late plays and ties.' },
    },

    { // 10 — RUBRIC / RECAP
      chapter: 'recap', short: 'Rubric',
      title: 'What a strong answer shows',
      body: [
        `A strong answer defines a stream first and keeps <code>ms_played</code> raw; separates the relational catalogue (with a <code>track_artists</code> junction and role) from the append-only play log; declares <code>fct_play</code>'s grain as one row per playback; and writes metrics that dedupe on <code>play_id</code>, fan out through the bridge knowingly, keep ties with <code>RANK</code> and define cohorts by first stream.`,
        `Three mistakes sink this prompt: summing artist streams to get total streams, taking country from the user's current profile, and rewriting history when the stream rule changes. At scale, the answer adds partitions, daily aggregates, a cumulative user table and, for royalties, versioned splits with an append-only allocation.`,
      ],
      callout: { kind: 'insight', text: 'Script: define “stream” → catalogue OLTP with a junction → play fact at a grain → dedupe, bridge, ties, cohorts → aggregates and cumulative tables → versioned rules for audit.' },
      aside: [
        { kind: 'interview', text: `The signals interviewers note: "asked what a stream is", "separated catalogue from events", "named the grain", "caught the bridge double-count", "RANK for ties", "versioned the rule". Say each one in a sentence so it is heard.` },
        { kind: 'tryit', text: `Re-run the case for a video platform: what replaces the 30-second rule (watch time? a view after N seconds?), and which tables change? Only the rule and the content dimension; the fact's grain stays one row per playback.` },
      ],
      metrics: { tables: 11, grain: 'playback', msStreams: 6, retainedPct: 50 },
      beats: [
        { say: 'Strong answers define the stream and declare one play fact.', show: ['Strong answer', 'defines a stream', 'one play fact'], para: 0,
          fx: [{ sweep: ['defines a stream', 'one play fact', 'bridge for artists', 'aggregates + cumulative'], each: 300 }] },
        { say: 'Weak answers count raw events and put artist_id on tracks.', show: ['Weak answer', 'counts raw play events', 'an artist_id column'], para: 0,
          fx: [{ cross: 'counts raw play events' }, { cross: 'an artist_id column', at: 500 }] },
        { say: 'Mistake one: summing artist streams for a total.', show: ['Three mistakes', '① summing artist streams'], para: 1,
          fx: [{ pulse: '① summing artist streams', tone: 'warn' }] },
        { say: 'Mistakes two and three: current country, and rewriting history.', show: ['② country taken', '③ rewriting history'], para: 1,
          fx: [{ pulse: '② country taken', tone: 'warn' }, { pulse: '③ rewriting history', tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'recap', note: 'Strong: define the stream, one play fact, bridge, RANK, cumulative users. Weak: the three mistakes.' },
    },
  ],
};
