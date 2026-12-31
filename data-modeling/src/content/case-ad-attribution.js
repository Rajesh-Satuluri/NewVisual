/* content/case-ad-attribution.js — "Case: Ad Clicks & Attribution", an
   interview case study as DATA. Drawn by db/case-ad-attribution-scene.js.

   The classic round: "Design the data model for an ads platform, then write
   SQL for CTR and cost per acquisition per campaign per day, using last-click
   attribution within 7 days."

   One story. Advertiser adv_3 Trailhead Gear reports in America/Los_Angeles
   (UTC−7 on 10 March 2026: DST began 8 March). c_10 Spring Boots (CPC $0.80),
   c_11 Rain Jackets (CPC $1.20). Users ada, ben, cy, dee, eve.
     impressions (UTC, 10 Mar): imp_1 ada c_10 09:00 · imp_2 ben c_10 09:05 ·
       imp_3 cy c_10 09:10 · imp_4 dee c_10 09:20 · imp_5 ada c_11 10:00 ·
       imp_6 ben c_11 10:02 · imp_7 ada c_10 16:00 · imp_8 eve c_10 06:30 (9 Mar PDT)
     clicks: clk_1 ada imp_1 09:01 · clk_2 duplicate of clk_1 · clk_3 ben imp_2 ·
       clk_4 no impression (invalid) · clk_5 ada imp_5 c_11 10:01 · clk_6 dee imp_4 09:21
     conversions: cv_1 ada 12 Mar → clk_5 c_11 · cv_2 dee 13 Mar (arrives 16 Mar)
       → clk_6 c_10 · cv_3 ben 20 Mar → none · cv_4 cy 11 Mar → none
   c_10 on 10 Mar (LA): 5 imps, 3 valid clicks, CTR 60%, $2.40, 1 conv, CPA $2.40. */

import { fmt } from '../db/learn-cards.js';

const perSec = v => v.imps / 86400;
const aggRows = v => v.camps * 24;
const hllErr = v => 1.04 / Math.sqrt(Math.pow(2, v.p));

export const caseAdAttributionLesson = {
  id: 'case-ad-attribution',
  title: 'Case: Ad Clicks & Attribution',
  group: 'Interview Case Studies',
  summary: 'A full mock of the “design an ads platform’s data model” round: clarify billing and attribution, keep campaign config in OLTP and events in a log, model impression, click and conversion facts at declared grains, flag duplicate and invalid clicks, attribute conversions to the last click within 7 days in SQL, and compute CTR and CPA per campaign per day without fan-out, in the advertiser’s time zone, with late conversions. Curveballs: 100× impressions, and privacy rules that remove user-level ids.',
  minutes: 22,
  level: 'advanced',
  metrics: ['adStage', 'adGrain', 'adCtr', 'adCpa'],
  legend: [],
  goals: [
    { text: 'Clarify volume, billing, attribution rule and time zone', step: 0 },
    { text: 'Entities: the campaign hierarchy and the event chain', step: 1 },
    { text: 'OLTP for config, a log for events', step: 2 },
    { text: 'Facts at declared grains; exact vs sampled', step: 3 },
    { text: 'Click dedup and invalid-traffic filtering', step: 4 },
    { text: 'SQL: last-click attribution within 7 days', step: 5 },
    { text: 'SQL: CTR and CPA per campaign per day', step: 6 },
    { text: 'Curveball: 100× impressions, sketches', step: 7 },
    { text: 'Curveball: no user-level ids', step: 8 },
    { text: 'Follow-up questions', step: 9 },
    { text: 'Rubric: strong vs weak answers', step: 10 },
  ],

  check: {
    q: `Ada clicked c_10’s ad on 10 March at 09:01 and c_11’s ad at 10:01, then bought on 12 March at 15:00. How is her conversion cv_1 credited under last-click (7-day window), and under linear multi-touch?`,
    answer: 0,
    options: [
      { text: 'Last-click: c_11 gets 1. Linear: c_10 and c_11 get 0.5 each.', why: 'Right. Both clicks are inside the 7-day window, and clk_5 on c_11 is the later one, so last-click gives c_11 the whole conversion. Linear splits it evenly across both qualifying clicks.' },
      { text: 'Last-click: c_10 gets 1, as the first click started the journey.', why: 'That is first-click attribution, a different rule. Last-click orders the candidate clicks by time descending and keeps the newest, which is clk_5 on c_11.' },
      { text: 'Last-click: c_11 gets 1. Linear: c_11 also gets 1, as it was last.', why: 'Linear does not favour the last touch: it gives every qualifying click an equal share, so each of Ada’s two clicks gets 0.5 and the weights still sum to 1.' },
      { text: 'Neither: the purchase came more than 24 hours after both clicks.', why: 'The window agreed in the clarifying questions is 7 days, not 24 hours. 12 March 15:00 is about two days after both clicks, well inside it.' },
    ],
  },

  steps: [
    { // 0 — SETUP: prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>“Design the data model for an ads platform: advertisers run campaigns, we serve ads, users click and later buy. Then write SQL for click-through rate and cost per acquisition per campaign per day, using last-click attribution.”</em> Before any table, ask.`,
        `<b>Volume</b>: we agree on 200 M impressions and 2 M clicks a day (1% CTR). <b>Billing</b>: per click (CPC), so clicks must be exact and fraud-filtered. <b>Attribution</b>: last click within 7 days. <b>Conversions</b>: sent by the advertiser’s pixel or server, sometimes days late. <b>Day boundaries</b>: each advertiser reports in its own time zone. <b>Freshness</b>: budget pacing needs spend within seconds; reports can be hourly.`,
        `Our data, used in every step: advertiser <b>Trailhead Gear</b> (<code>adv_3</code>, Los Angeles) runs <code>c_10</code> Spring Boots ($0.80 per click) and <code>c_11</code> Rain Jackets ($1.20). On 10 March 2026, users Ada, Ben, Cy, Dee and Eve see eight impressions and make six click events.`,
      ],
      callout: { kind: 'insight', text: 'Billing model, attribution rule, window and time zone are all definitions, not implementation details. Pin them down first: every number later depends on them.' },
      aside: [
        { kind: 'interview', text: `The interviewer is checking that you know which numbers are money (billed clicks: exact, auditable) and which are estimates (reach, attribution). Saying so early earns you the right to sample or approximate later without sounding careless.` },
        { kind: 'practice', text: `Also ask what “conversion” means for this advertiser (purchase? sign-up?) and whether view-through conversions count. We agree: purchases only, clicks only.` },
      ],
      metrics: { adStage: 'clarify', adGrain: '—', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'The prompt: an ads data model, then CTR and CPA per campaign per day.', show: ['The prompt'], para: 0,
          fx: [{ pulse: 'The prompt' }] },
        { say: 'Volume: 200 million impressions and 2 million clicks a day.', show: ['How many impressions and clicks?', '200 M impressions, 2 M clicks / day'], para: 1,
          fx: [{ fly: ['How many impressions and clicks?', '200 M impressions, 2 M clicks / day'], kind: 'read', label: '?' }] },
        { say: 'Billing per click means clicks must be exact. Attribution: last click within 7 days.', show: ['How are advertisers billed?', 'per click (CPC), exact to the micro', 'Which attribution rule?', 'last click within 7 days'], para: 1,
          fx: [{ fly: ['How are advertisers billed?', 'per click (CPC), exact to the micro'], kind: 'read' }, { fly: ['Which attribution rule?', 'last click within 7 days'], kind: 'read', at: 400 }] },
        { say: 'Conversions arrive late, and days are in the advertiser’s zone.', show: ['How do conversions reach us?', 'advertiser pixel / server call, late', 'Which day, which time zone?', 'the advertiser’s reporting zone'], para: 1,
          fx: [{ fly: ['How do conversions reach us?', 'advertiser pixel / server call, late'], kind: 'read' }, { fly: ['Which day, which time zone?', 'the advertiser’s reporting zone'], kind: 'read', at: 400 }, { tag: ['advertiser pixel / server call, late', 'late data'], tone: 'warn', at: 1000 }] },
        { say: 'Freshness: pacing in seconds, reports hourly.', show: ['How fresh must reports be?', 'budgets: seconds · reports: hourly'], para: 1,
          fx: [{ fly: ['How fresh must reports be?', 'budgets: seconds · reports: hourly'], kind: 'read' }, { pulse: 'Agreed assumptions', at: 700 }] },
        { say: 'The example: Trailhead Gear’s two campaigns on 10 March 2026.', show: ['Advertiser adv_3 Trailhead Gear'], para: 2,
          fx: [{ pulse: 'Advertiser adv_3 Trailhead Gear' }] },
      ],
      scene: { view: 'prompt', note: 'Scope: 200 M impressions/day, CPC billing, last click in 7 days, late conversions, advertiser time zone.' },
    },

    { // 1 — SETUP: entities & access patterns
      chapter: 'setup', short: 'Entities',
      title: 'Entities and access patterns: a hierarchy and a firehose',
      body: [
        `Configuration is a strict hierarchy: an <b>advertiser</b> has many <b>campaigns</b> (budget, objective), a campaign many <b>ad groups</b> (bid, targeting), an ad group many <b>ads</b> (the creative). Thousands of rows, edited by people.`,
        `Events are a chain: an <b>impression</b> (an ad was shown) can lead to <b>clicks</b>, and a click carries its <code>impression_id</code>. A <b>conversion</b> (a purchase on the advertiser’s site) does not point at any click: it arrives with a user id and a time, and attribution has to <em>find</em> the click. That missing foreign key is the heart of the problem.`,
        `Access patterns: the ad server reads active ads and bids on every request (microseconds, from memory); budget pacing reads spend-so-far per campaign within seconds; the advertiser UI makes rare writes; reports read metrics per campaign per day.`,
      ],
      callout: { kind: 'tip', text: 'Impression → click is a real key. Click → conversion is a match on user and time. Treat them differently from the first diagram.' },
      aside: [
        { kind: 'interview', text: `Draw the two halves separately and say why: config is small, relational and edited; events are huge, append-only and never updated. Interviewers want to see that you won’t put 200 M rows a day in the same Postgres as the campaign settings.` },
      ],
      metrics: { adStage: 'entities', adGrain: '—', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'Config: advertiser → campaigns → ad groups → ads, each one-to-many.', show: ['advertisers', 'campaigns', 'ad_groups', 'ads'], para: 0,
          fx: [{ fly: ['advertisers.id', 'campaigns.advertiser_id'], kind: 'read', label: 'adv_3' }, { fly: ['campaigns.id', 'ad_groups.campaign_id'], kind: 'read', label: 'c_10', at: 400 }, { fly: ['ad_groups.id', 'ads.ad_group_id'], kind: 'read', label: 'ag_100', at: 800 }] },
        { say: 'Events: a click carries the id of the impression it came from.', show: ['impressions', 'clicks'], para: 1,
          fx: [{ fly: ['impressions.impression_id', 'clicks.impression_id'], kind: 'write', label: 'imp_1' }] },
        { say: 'A conversion has no click id: only a user and a time.', show: ['clicks', 'conversions', 'joined by user + time'], para: 1,
          fx: [{ pulse: 'conversions.user_id' }, { pulse: 'joined by user + time', tone: 'warn', at: 400 }, { tag: ['conversions', 'no FK'], tone: 'warn', at: 800 }] },
        { say: 'Access patterns: the ad server and pacing are hot; the UI is rare; reports are per campaign per day.', show: ['ad server: active ads + bids, every request', 'pacing: spend so far, within seconds', 'advertiser UI: edit campaigns (rare writes)', 'reports: metrics per campaign per day'], para: 2,
          fx: [{ sweep: ['ad server: active ads + bids, every request', 'pacing: spend so far, within seconds', 'advertiser UI: edit campaigns (rare writes)', 'reports: metrics per campaign per day'] }] },
      ],
      scene: { view: 'entities', note: 'advertisers → campaigns → ad_groups → ads; impressions → clicks by id; conversions only by user and time.' },
    },

    { // 2 — SOLUTION: OLTP
      chapter: 'solution', short: 'OLTP',
      title: 'OLTP for configuration, a log for events',
      body: [
        `The OLTP schema holds configuration: <code>advertisers(id, time_zone, currency)</code>, <code>campaigns(id, advertiser_id, status, daily_budget_micros)</code>, <code>ad_groups(id, campaign_id, bid_micros, targeting jsonb)</code>, <code>ads(id, ad_group_id, creative_url)</code>. Money is integer <span class="term">micros</span> (millionths of the currency unit, as Google Ads uses): $0.80 is <code>800000</code>.`,
        `Events never become OLTP rows. The ad server writes each impression and click to a stream (a Kafka topic, keyed by event id), which lands in the lake partitioned by hour; a streaming job keeps a <b>pacing counter</b> of spend per campaign so the ad server can stop a campaign at its budget. The ad server itself reads a cached snapshot of active ads, refreshed every few seconds, never these tables per request.`,
        `One decision to say out loud: the click event stores <code>cost_micros</code> <b>at the moment of the click</b>. Bids change all day; re-deriving cost from today’s <code>bid_micros</code> would rewrite yesterday’s bill.`,
      ],
      callout: { kind: 'insight', text: 'Facts store the values that were true when they happened: price, bid, ad, campaign. Configuration tables only know the present.' },
      aside: [
        { kind: 'interview', text: `Expect “why not store clicks in Postgres?”. Answer with the numbers: 2 M clicks a day is fine for Postgres, but 200 M impressions a day, append-only, read in bulk by day, is a log-and-lake workload. Then mention that config changes still need history for reporting (next step: SCD type 2).` },
        { kind: 'practice', text: `Keep <code>advertisers.time_zone</code> as an IANA name (<code>America/Los_Angeles</code>), not an offset: the offset changes with daylight saving (−8 before 8 March 2026, −7 after). See the Time Zones &amp; Timestamps lesson.` },
      ],
      changes: ['+ advertisers, campaigns, ad_groups, ads (OLTP)', '+ event stream → lake (hourly)', '+ pacing counter per campaign', '+ cost_micros captured on each click'],
      metrics: { adStage: 'OLTP', adGrain: 'config rows', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'Config tables: advertisers with a time zone, campaigns with a budget.', show: ['advertisers', 'campaigns'], para: 0,
          fx: [{ pulse: 'advertisers.time_zone' }, { pulse: 'campaigns.daily_budget_micros', at: 400 }] },
        { say: 'Ad groups hold the bid in micros; ads hold the creative.', show: ['ad_groups', 'ads'], para: 0,
          fx: [{ pulse: 'ad_groups.bid_micros' }, { tag: ['ad_groups', '800000 = $0.80'], tone: 'info', at: 400 }] },
        { say: 'Events take another path: ad server → stream → lake, by hour.', show: ['Event path', 'ad server logs event', 'stream (Kafka topic)', 'lake: raw events, by hour'], para: 1,
          fx: [{ fly: ['ad server logs event', 'stream (Kafka topic)'], kind: 'write', side: 'right' }, { fly: ['stream (Kafka topic)', 'lake: raw events, by hour'], kind: 'flush', side: 'right', at: 500 }] },
        { say: 'A streaming counter keeps spend per campaign for pacing.', show: ['pacing counter per campaign', 'campaigns'], para: 1,
          fx: [{ fly: ['stream (Kafka topic)', 'pacing counter per campaign'], kind: 'write', side: 'right' }, { pulse: 'pacing counter per campaign', tone: 'good', at: 700 }] },
        { say: 'Each click stores its cost when it happens, never re-derived from today’s bid.', show: ['click row stores cost_micros at click time', 'ad_groups'], para: 2,
          fx: [{ pulse: 'click row stores cost_micros at click time', tone: 'good' }, { lock: 'click row stores cost_micros at click time', label: 'frozen', at: 500 }] },
      ],
      scene: { view: 'oltp', note: 'Campaign config in OLTP (money in micros); impressions and clicks through a stream into the lake.' },
    },

    { // 3 — SOLUTION: analytics model
      chapter: 'solution', short: 'Facts',
      title: 'Analytics model: three facts at declared grains',
      body: [
        `<b>fact_impression</b>: one row per served impression. <b>fact_click</b>: one row per click event, with its <code>impression_id</code>, <code>cost_micros</code>, <code>is_valid</code> and the same <code>user_id</code>, advertiser, campaign and ad keys as its impression. <b>fact_conversion</b>: one row per conversion, with the advertiser key, <code>user_id</code>, <code>conv_ts</code> (when it happened) and <code>received_at</code> (when we learned of it). All three are <span class="term">transaction facts</span>. <code>impression_id</code>, <code>click_id</code> and <code>conv_id</code> stay on the rows as degenerate dimensions.`,
        `Dimensions: <code>dim_campaign</code> as <b>SCD type 2</b> on name and objective (a report for March shows the campaign as it was in March), <code>dim_advertiser</code> carrying <code>time_zone</code>, plus ad, date and hour. Partition every fact by <b>hour in UTC</b> and cluster by advertiser and campaign; one campaign’s day then reads 24 partitions, pruned to its own blocks.`,
        `<b>Exact or sampled?</b> Anything billed or reported to advertisers (clicks, cost, impressions for CTR) is computed on all rows. Exploration (frequency curves, audience overlap) can run on a 1% sample, taken by <code>hash(user_id)</code> rather than by random row, so each sampled user keeps all of their events.`,
      ],
      callout: { kind: 'tip', text: 'Say the grain of each fact in one sentence. “One row per impression served”, “one row per click event, valid or not”, “one row per conversion reported”.' },
      aside: [
        { kind: 'interview', text: `“Why not one wide events table with an event_type column?” It works for exploration, but impressions, clicks and conversions have different columns, keys and arrival patterns; separate facts keep each grain clean and let clicks be audited on their own (see Fact Table Types).` },
        { kind: 'gotcha', text: `Partition by UTC hour, not by the advertiser’s local date: one table serves advertisers in every zone, and any local day maps to 24 whole UTC hours, except in zones with 30- or 45-minute offsets (India, Nepal), which need finer buckets.` },
      ],
      changes: ['+ fact_impression (grain: impression)', '+ fact_click (grain: click event, valid or not)', '+ fact_conversion (conv_ts + received_at)', '+ dim_campaign SCD 2 · dim_advertiser(time_zone)'],
      metrics: { adStage: 'analytics', adGrain: 'impression · click · conv', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'Three transaction facts: impressions, clicks, conversions.', show: ['fact_impression', 'fact_click', 'fact_conversion', 'transaction facts, one row per event'], para: 0,
          fx: [{ sweep: ['fact_impression', 'fact_click', 'fact_conversion'] }, { pulse: 'transaction facts, one row per event', at: 900 }] },
        { say: 'A click row points at its impression, and carries cost and a validity flag.', show: ['fact_impression', 'fact_click'], para: 0,
          fx: [{ fly: ['fact_impression.impression_id', 'fact_click.impression_id'], kind: 'read', label: 'imp_1' }, { pulse: 'fact_click.is_valid', at: 800 }] },
        { say: 'A conversion keeps two times: when it happened and when we received it.', show: ['fact_conversion'], para: 0,
          fx: [{ pulse: 'fact_conversion.conv_ts' }, { pulse: 'fact_conversion.received_at', tone: 'warn', at: 400 }] },
        { say: 'Dimensions: campaign history as SCD 2; the advertiser carries its time zone.', show: ['dim_campaign', 'dim_advertiser'], para: 1,
          fx: [{ pulse: 'dim_campaign.name, objective' }, { pulse: 'dim_advertiser.time_zone', at: 400 }] },
        { say: 'Partition by UTC hour, cluster by advertiser and campaign.', show: ['partition by hour (UTC)', 'cluster by advertiser, campaign'], para: 1,
          fx: [{ pulse: 'partition by hour (UTC)' }, { pulse: 'cluster by advertiser, campaign', at: 400 }] },
        { say: 'Billing and CTR use every row; exploration may use a 1% sample by user.', show: ['billing and CTR: exact counts, never sampled', 'exploration: 1% sample by hash(user_id)'], para: 2,
          fx: [{ pulse: 'billing and CTR: exact counts, never sampled', tone: 'good' }, { pulse: 'exploration: 1% sample by hash(user_id)', at: 500 }] },
      ],
      scene: { view: 'star', note: 'fact_impression, fact_click, fact_conversion at one row per event; campaign SCD 2; partition by UTC hour.' },
    },

    { // 4 — TECHNIQUE: dedup & invalid traffic
      chapter: 'technique', short: 'Dedup',
      title: 'Click dedup and invalid-traffic filtering',
      body: [
        `Six click events reached us for 10 March. <code>clk_2</code> is Ada’s double-click: the same impression, one second after <code>clk_1</code>. <code>clk_4</code> claims to be a click on <code>c_10</code> but matches no served impression: a bot, or a replayed URL. Billing all six would charge Trailhead 5 × $0.80 + $1.20 for c_10 and c_11, $4.00 for c_10 alone.`,
        `Rules, applied in the pipeline before anything is billed: <b>one billable click per impression</b> (later clicks on <code>imp_1</code> are duplicates); <b>a click needs a served impression</b>; plus rate and reputation rules (data-centre IPs, too many clicks per minute from one device). Ingestion is idempotent on <code>click_id</code>, so a replayed stream partition doesn’t double-count (see Late-Arriving Data &amp; Idempotent Loads).`,
        `Crucially, invalid clicks are <b>flagged, not deleted</b>: <code>is_valid = false</code>, <code>invalid_reason</code>, cost 0. c_10 goes from 5 raw clicks to <b>3 valid</b>, $2.40. If fraud is detected days later, post a credit row (negative cost, its own date) and leave the original click as it was; the advertiser’s invoice shows both.`,
      ],
      callout: { kind: 'warn', text: 'Never DELETE filtered clicks. Advertisers dispute bills, and you need every click, its verdict and its reason to answer them.' },
      aside: [
        { kind: 'interview', text: `Interviewers ask “where does fraud filtering sit in your model?”. Strong answer: a flag and reason on the click fact, written by the pipeline; metrics filter on <code>is_valid</code>; late verdicts become adjustment rows. Weak answer: “we drop bot clicks” with no audit trail.` },
        { kind: 'practice', text: `In SQL, first-click-per-impression is <code>ROW_NUMBER() OVER (PARTITION BY impression_id ORDER BY click_ts, click_id) = 1</code>; the others get <code>invalid_reason = 'duplicate'</code>. The no-impression rule is a <code>LEFT JOIN</code> to the impression fact with a NULL check, over a bounded time range.` },
      ],
      changes: ['+ fact_click.is_valid, invalid_reason', '~ clk_2 duplicate · clk_4 no impression → cost 0', '+ credit rows for late fraud verdicts'],
      metrics: { adStage: 'dedup', adGrain: 'click event', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'Six raw click events for 10 March.', show: ['raw clicks · 10 Mar'], para: 0,
          fx: [{ sweep: ['raw clicks · 10 Mar.clk_1 · ada · imp_1', 'raw clicks · 10 Mar.clk_2 · ada · imp_1', 'raw clicks · 10 Mar.clk_3 · ben · imp_2', 'raw clicks · 10 Mar.clk_4 · ? · no impression', 'raw clicks · 10 Mar.clk_5 · ada · imp_5', 'raw clicks · 10 Mar.clk_6 · dee · imp_4'] }] },
        { say: 'clk_2 is a second click on imp_1, one second later: a duplicate.', show: ['raw clicks · 10 Mar', 'rule: one billable click per impression', 'fact_click flags'], para: 1,
          fx: [{ pulse: 'raw clicks · 10 Mar.clk_2 · ada · imp_1', tone: 'bad' }, { fly: ['raw clicks · 10 Mar.clk_2 · ada · imp_1', 'fact_click flags.clk_2'], kind: 'bad', label: 'dup', at: 400 }] },
        { say: 'clk_4 matches no served impression: invalid.', show: ['raw clicks · 10 Mar', 'rule: a click needs a served impression', 'fact_click flags'], para: 1,
          fx: [{ pulse: 'raw clicks · 10 Mar.clk_4 · ? · no impression', tone: 'bad' }, { fly: ['raw clicks · 10 Mar.clk_4 · ? · no impression', 'fact_click flags.clk_4'], kind: 'bad', label: 'bot', at: 400 }] },
        { say: 'Replays are harmless: ingestion is idempotent on click_id.', show: ['ingest is idempotent on click_id'], para: 1,
          fx: [{ pulse: 'ingest is idempotent on click_id', tone: 'good' }] },
        { say: 'Flagged, not deleted: c_10 drops from 5 raw clicks to 3 valid, $4.00 to $2.40.', show: ['fact_click flags', 'c_10: 5 raw → 3 valid · $4.00 → $2.40', 'flag, don’t delete: keep is_valid + reason'], para: 2,
          fx: [{ sweep: ['fact_click flags.clk_1', 'fact_click flags.clk_3', 'fact_click flags.clk_6'] }, { pulse: 'c_10: 5 raw → 3 valid · $4.00 → $2.40', tone: 'good', at: 900 }] },
        { say: 'Fraud found later becomes a credit row; the click itself is never edited.', show: ['found later? post a credit row, never edit'], para: 2,
          fx: [{ pulse: 'found later? post a credit row, never edit', tone: 'warn' }] },
      ],
      scene: { view: 'dedup', note: 'clk_2 (duplicate) and clk_4 (no impression) are flagged invalid at cost 0; c_10 bills 3 valid clicks, $2.40.' },
    },

    { // 5 — TECHNIQUE: metric SQL #1 attribution
      chapter: 'technique', short: 'Attribution',
      title: 'Metric 1: last-click attribution within 7 days',
      body: [
        `Definition: a conversion is credited to the <b>latest valid click</b> by the same user on the same advertiser’s ads in the <b>7 days before</b> it (click time in <code>(conv_ts − 7 days, conv_ts]</code>). Ties on time break by <code>click_id</code>, so reruns give the same answer. Result: <code>attributed_conversion(conv_id, click_id, campaign_key, click_ts)</code>.`,
        `<code>WITH cand AS (</code><br><code>&nbsp;SELECT v.conv_id, c.click_id,</code><br><code>&nbsp;&nbsp;c.campaign_key, c.click_ts,</code><br><code>&nbsp;&nbsp;ROW_NUMBER() OVER (</code><br><code>&nbsp;&nbsp;&nbsp;PARTITION BY v.conv_id</code><br><code>&nbsp;&nbsp;&nbsp;ORDER BY c.click_ts DESC,</code><br><code>&nbsp;&nbsp;&nbsp;&nbsp;c.click_id DESC) AS rn</code><br><code>&nbsp;FROM fact_conversion v</code><br><code>&nbsp;JOIN fact_click c</code><br><code>&nbsp;&nbsp;ON c.user_id = v.user_id</code><br><code>&nbsp;&nbsp;AND c.advertiser_key = v.advertiser_key</code><br><code>&nbsp;&nbsp;AND c.is_valid</code><br><code>&nbsp;&nbsp;AND c.click_ts &lt;= v.conv_ts</code><br><code>&nbsp;&nbsp;AND c.click_ts &gt; TIMESTAMP_SUB(</code><br><code>&nbsp;&nbsp;&nbsp;v.conv_ts, INTERVAL 7 DAY))</code><br><code>SELECT conv_id, click_id,</code><br><code>&nbsp;campaign_key, click_ts</code><br><code>FROM cand WHERE rn = 1;</code>`,
        `On our data: Ada’s <code>cv_1</code> (12 Mar 15:00) has two candidates, <code>clk_1</code> on c_10 and <code>clk_5</code> on c_11; the later one wins, so <b>c_11</b>. Dee’s <code>cv_2</code> goes to <code>clk_6</code>, <b>c_10</b>. Ben’s <code>cv_3</code> is 9 days 22 hours after his click: outside the window. Cy never clicked (<code>cv_4</code>). <b>Multi-touch</b> models keep a different table, <code>credit(conv_id, click_id, model, weight)</code> with weights summing to 1 per conversion: linear gives Ada’s purchase 0.5 to each campaign; time-decay and position-based weight differently.`,
      ],
      callout: { kind: 'insight', text: 'Attribution is a derived table, not a column on the conversion. It depends on a rule and a window, so store which model produced each row and rebuild it when the rule changes.' },
      aside: [
        { kind: 'interview', text: `Interviewers probe the boundaries: is a click exactly 7 days earlier in or out (we said out: strictly greater than <code>conv_ts − 7 d</code>)? Can a click after the conversion count (no)? Which clicks are candidates (valid ones, same advertiser)? Say each condition as you write its line.` },
        { kind: 'gotcha', text: `The join is user × time, so bound it: partition-prune both facts to the window (conversions in the batch, clicks from 7 days before the earliest of them). An unbounded user-id join across months of clicks is the query that times out.` },
      ],
      changes: ['+ attributed_conversion(conv_id, click_id, campaign_key, click_ts)', '+ credit(conv_id, click_id, model, weight) for multi-touch'],
      metrics: { adStage: 'metric 1', adGrain: 'conversion', adCtr: '?', adCpa: '?' },
      beats: [
        { say: 'Four valid clicks and four conversions; no key links them.', show: ['valid_clicks', 'conversions'], para: 0,
          fx: [{ sweep: ['valid_clicks', 'conversions'] }] },
        { say: 'Candidates: same advertiser, same user, click in the 7 days before the conversion.', show: ['candidates: same advertiser, same user, click in (conv_ts − 7 d, conv_ts]'], para: 0,
          fx: [{ pulse: 'candidates: same advertiser, same user, click in (conv_ts − 7 d, conv_ts]' }] },
        { say: 'Ada’s cv_1 has two candidates; the later click, clk_5 on c_11, wins.', show: ['valid_clicks', 'conversions', 'attributed', 'Ada: clk_1 (c_10) and clk_5 (c_11) both qualify; clk_5 is later'], para: 2,
          fx: [{ fly: ['valid_clicks.clk_1 · ada · c_10', 'conversions.cv_1 · ada'], kind: 'read', stay: false }, { fly: ['valid_clicks.clk_5 · ada · c_11', 'conversions.cv_1 · ada'], kind: 'read', at: 400 }, { fly: ['conversions.cv_1 · ada', 'attributed.cv_1'], kind: 'write', label: 'c_11', at: 900 }] },
        { say: 'Dee’s cv_2 goes to clk_6 on c_10.', show: ['valid_clicks', 'conversions', 'attributed'], para: 2,
          fx: [{ fly: ['valid_clicks.clk_6 · dee · c_10', 'conversions.cv_2 · dee'], kind: 'read' }, { fly: ['conversions.cv_2 · dee', 'attributed.cv_2'], kind: 'write', label: 'c_10', at: 600 }] },
        { say: 'Ben bought 9 days 22 hours after his click, and Cy never clicked: no credit.', show: ['conversions', 'attributed'], para: 2,
          fx: [{ cross: 'attributed.cv_3' }, { cross: 'attributed.cv_4', at: 400 }] },
        { say: 'Multi-touch keeps weights per click: linear splits Ada’s purchase 0.5 and 0.5.', show: ['Multi-touch, for comparison', 'last click: c_11 = 1.0', 'linear: c_10 = 0.5 · c_11 = 0.5'], para: 2,
          fx: [{ pulse: 'last click: c_11 = 1.0' }, { pulse: 'linear: c_10 = 0.5 · c_11 = 0.5', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'attrib', note: 'cv_1 → clk_5 (c_11), cv_2 → clk_6 (c_10); cv_3 outside 7 days; cv_4 had no click.' },
      task: { kind: 'sql', title: 'Last valid click within 7 days',
        prompt: `Credit each conversion to the <b>latest valid click</b> (<code>is_valid = 1</code>) by the same <code>user_id</code> on the same advertiser’s ads (<code>advertiser_key</code>) with <code>conv_ts − 7 days &lt; click_ts ≤ conv_ts</code>; break ties on time by the larger <code>click_id</code>. Timestamps are UTC text. Return <b>one row per conversion</b>, all four of them, columns <code>conv_id</code>, <code>click_id</code> and <code>campaign_key</code>, with NULLs when no click qualifies, ordered by <code>conv_id</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE fact_click (click_id TEXT, impression_id TEXT, user_id TEXT, advertiser_key INTEGER, campaign_key INTEGER,
  click_ts TEXT, cost_micros INTEGER, is_valid INTEGER);
INSERT INTO fact_click VALUES
 ('clk_1', 'imp_1',  'ada', 3, 10, '2026-03-10 09:01:00',  800000, 1),
 ('clk_2', 'imp_1',  'ada', 3, 10, '2026-03-10 09:01:01',       0, 0),
 ('clk_3', 'imp_2',  'ben', 3, 10, '2026-03-10 09:06:00',  800000, 1),
 ('clk_6', 'imp_4',  'dee', 3, 10, '2026-03-10 09:21:00',  800000, 1),
 ('clk_4', NULL,     'dee', 3, 10, '2026-03-10 09:30:00',       0, 0),
 ('clk_5', 'imp_5',  'ada', 3, 11, '2026-03-10 10:01:00', 1200000, 1),
 ('clk_8', 'imp_20', 'dee', 5, 50, '2026-03-12 20:00:00',  500000, 1),
 ('clk_7', 'imp_9',  'ada', 3, 10, '2026-03-13 09:00:00',  800000, 1);
CREATE TABLE fact_conversion (conv_id TEXT, advertiser_key INTEGER, user_id TEXT, conv_ts TEXT, received_at TEXT, value_micros INTEGER);
INSERT INTO fact_conversion VALUES
 ('cv_1', 3, 'ada', '2026-03-12 15:00:00', '2026-03-12 15:01:00', 64000000),
 ('cv_2', 3, 'dee', '2026-03-13 18:00:00', '2026-03-16 09:00:00', 89000000),
 ('cv_3', 3, 'ben', '2026-03-20 08:00:00', '2026-03-20 08:02:00', 55000000),
 ('cv_4', 3, 'cy',  '2026-03-11 12:00:00', '2026-03-11 12:00:30', 30000000);`,
        tables: ['fact_click', 'fact_conversion'],
        starter: `SELECT v.conv_id, c.click_id, c.campaign_key
FROM fact_conversion v
JOIN fact_click c ON c.user_id = v.user_id
ORDER BY v.conv_id, c.click_ts;`,
        solution: `WITH cand AS (
  SELECT v.conv_id, c.click_id, c.campaign_key,
    ROW_NUMBER() OVER (PARTITION BY v.conv_id
                       ORDER BY c.click_ts DESC, c.click_id DESC) AS rn
  FROM fact_conversion v
  JOIN fact_click c
    ON c.user_id = v.user_id
   AND c.advertiser_key = v.advertiser_key
   AND c.is_valid = 1
   AND c.click_ts <= v.conv_ts
   AND c.click_ts > datetime(v.conv_ts, '-7 days'))
SELECT v.conv_id, c.click_id, c.campaign_key
FROM fact_conversion v
LEFT JOIN cand c ON c.conv_id = v.conv_id AND c.rn = 1
ORDER BY v.conv_id;`,
        ordered: true,
        hints: [
          'Every rule goes in the join: same user, same advertiser, <code>is_valid = 1</code>, <code>click_ts &lt;= conv_ts</code> and <code>click_ts &gt; datetime(conv_ts, \'-7 days\')</code>. Run the starter to see which clicks each rule removes.',
          'Rank the candidates per conversion with <code>ROW_NUMBER() OVER (PARTITION BY conv_id ORDER BY click_ts DESC, click_id DESC)</code> and keep <code>rn = 1</code>.',
          'Start from <code>fact_conversion</code> and <code>LEFT JOIN</code> the winners, so cv_3 and cv_4 come back with NULLs.',
        ],
        explain: `cv_1 → clk_5 (campaign 11), cv_2 → clk_6 (10), cv_3 and cv_4 → nothing. Ada clicked again on 13 March (clk_7), after she converted; without <code>click_ts &lt;= conv_ts</code> it would steal the credit. Dee’s bot click clk_4 is later than clk_6 but invalid, and clk_8 is on another advertiser’s ad. First-click would give cv_1 to clk_1. Ben’s only click is 9 days 22 hours before cv_3, and Cy never clicked.` },
    },

    { // 6 — TECHNIQUE: metric SQL #2 CTR & CPA
      chapter: 'technique', short: 'CTR & CPA',
      title: 'Metric 2: CTR and CPA per campaign per day',
      body: [
        `Definitions: <b>CTR</b> = valid clicks ÷ impressions; <b>CPA</b> = cost ÷ attributed conversions, with conversions counted on the day of the click they are credited to; days in the advertiser’s time zone. For c_10 on 10 March (Los Angeles): 5 impressions, 3 valid clicks, CTR <b>60%</b> (real campaigns sit near 1%; our sample is tiny), spend $2.40, 1 conversion, CPA <b>$2.40</b>. c_11: 2 impressions, 1 click, $1.20, CPA $1.20.`,
        `<code>WITH imp AS (</code><br><code>&nbsp;SELECT campaign_key, DATE(imp_ts,</code><br><code>&nbsp;&nbsp;'America/Los_Angeles') AS day,</code><br><code>&nbsp;&nbsp;COUNT(*) AS imps</code><br><code>&nbsp;FROM fact_impression GROUP BY 1, 2),</code><br><code>clk AS (</code><br><code>&nbsp;SELECT campaign_key, DATE(click_ts,</code><br><code>&nbsp;&nbsp;'America/Los_Angeles') AS day,</code><br><code>&nbsp;&nbsp;COUNT(*) AS clicks,</code><br><code>&nbsp;&nbsp;SUM(cost_micros) AS cost</code><br><code>&nbsp;FROM fact_click WHERE is_valid</code><br><code>&nbsp;GROUP BY 1, 2),</code><br><code>cv AS (</code><br><code>&nbsp;SELECT campaign_key, DATE(click_ts,</code><br><code>&nbsp;&nbsp;'America/Los_Angeles') AS day,</code><br><code>&nbsp;&nbsp;COUNT(*) AS convs</code><br><code>&nbsp;FROM attributed_conversion</code><br><code>&nbsp;GROUP BY 1, 2)</code><br><code>SELECT campaign_key, day, imps, clicks,</code><br><code>&nbsp;SAFE_DIVIDE(clicks, imps) AS ctr,</code><br><code>&nbsp;SAFE_DIVIDE(cost / 1e6, convs) AS cpa</code><br><code>FROM imp</code><br><code>LEFT JOIN clk USING (campaign_key, day)</code><br><code>LEFT JOIN cv USING (campaign_key, day);</code>`,
        `Three traps. <b>Fan-out</b>: join impressions to clicks first and every impression row pairs with every click row: 5 × 3 = 15 rows, so <code>COUNT(*)</code> says 15 impressions and <code>SUM(cost)</code> says $12.00. Aggregate each fact to (campaign, day), then join. <b>Time zone</b>: Eve’s <code>imp_8</code> at 06:30 UTC is 23:30 on 9 March in Los Angeles; by UTC date c_10 has 6 impressions and CTR 50%. <b>Late data</b>: Dee’s conversion reached us on 16 March, so until then c_10’s 10 March CPA was undefined (0 conversions). Each run re-computes the last 7 days of click dates, plus a margin for late arrivals, and overwrites those partitions (see Late-Arriving Data &amp; Idempotent Loads).`,
      ],
      callout: { kind: 'warn', text: 'Aggregate each fact to the report grain before joining. Joining two event facts on a shared dimension multiplies rows; COUNT and SUM then lie.' },
      aside: [
        { kind: 'interview', text: `Say the fan-out out loud before the interviewer sets the trap: “I’ll aggregate impressions, clicks and conversions separately to campaign-day and join the aggregates” — Kimball calls this drilling across. Then mention the zone (in production, read it from <code>dim_advertiser</code>, not a literal) and the 7-day restatement.` },
        { kind: 'gotcha', text: `Choosing conversion date instead of click date for CPA is also legitimate (Google Ads lets advertisers pick), but then today’s spend is divided by conversions from last week’s clicks. Whichever you choose, label it and keep spend and conversions on the same day rule.` },
      ],
      metrics: { adStage: 'metric 2', adGrain: 'campaign · day', adCtr: '60%', adCpa: '$2.40' },
      beats: [
        { say: 'c_10’s impressions, with their UTC times and Los Angeles dates.', show: ['impressions · c_10'], para: 0,
          fx: [{ sweep: ['impressions · c_10.imp_1 · 09:00 UTC', 'impressions · c_10.imp_2 · 09:05 UTC', 'impressions · c_10.imp_3 · 09:10 UTC', 'impressions · c_10.imp_4 · 09:20 UTC', 'impressions · c_10.imp_7 · 16:00 UTC'] }] },
        { say: 'Eve’s 06:30 UTC impression is still 9 March in Los Angeles: it belongs to the day before.', show: ['impressions · c_10', 'UTC day: 6 impressions, CTR 50%'], para: 2,
          fx: [{ pulse: 'impressions · c_10.imp_8 · 06:30 UTC', tone: 'warn' }, { pulse: 'UTC day: 6 impressions, CTR 50%', tone: 'warn', at: 500 }] },
        { say: 'Aggregate each fact first, then join on campaign and day: 5 impressions, 3 clicks, CTR 60%.', show: ['aggregate each fact', 'then join on (campaign, day)', 'c_10 · 10 Mar (LA)'], para: 1,
          fx: [{ fly: ['aggregate each fact', 'c_10 · 10 Mar (LA).impressions'], kind: 'read', label: '5' }, { pulse: 'c_10 · 10 Mar (LA).CTR', tone: 'good', at: 800 }] },
        { say: 'Join the raw facts first and 5 × 3 = 15 rows: COUNT(*) says 15 and cost says $12.00.', show: ['join first: 5 × 3 = 15 rows', 'COUNT(*) 15 · cost $12.00'], para: 2,
          fx: [{ pulse: 'join first: 5 × 3 = 15 rows', tone: 'bad' }, { cross: 'COUNT(*) 15 · cost $12.00', at: 500 }] },
        { say: 'Spend $2.40 over one conversion, Dee’s cv_2: CPA $2.40.', show: ['c_10 · 10 Mar (LA)'], para: 0,
          fx: [{ pulse: 'c_10 · 10 Mar (LA).spend' }, { pulse: 'c_10 · 10 Mar (LA).conversions', at: 300 }, { pulse: 'c_10 · 10 Mar (LA).CPA', tone: 'good', at: 600 }] },
        { say: 'Before cv_2 arrived on 16 March, the same day showed no conversions and no CPA.', show: ['before 16 Mar: 0 conversions, CPA —', 'c_10 · 10 Mar (LA)'], para: 2,
          fx: [{ pulse: 'before 16 Mar: 0 conversions, CPA —', tone: 'warn' }, { tag: ['c_10 · 10 Mar (LA).CPA', 'restated'], tone: 'info', at: 500 }] },
      ],
      scene: { view: 'ctr', note: 'c_10 on 10 March (Los Angeles): 5 impressions, 3 clicks, CTR 60%, $2.40, 1 conversion, CPA $2.40.' },
      task: { kind: 'sql', title: 'CTR and CPA per campaign, Los Angeles day',
        prompt: `Trailhead reports in Los Angeles time, which is <b>UTC−7</b> on these dates, so a timestamp’s local day is <code>date(ts, '-7 hours')</code>. For <b>10 March 2026 (Los Angeles)</b>, return one row per campaign with impressions that day, columns <code>campaign_key</code>, <code>imps</code>, <code>clicks</code> (valid only), <code>ctr</code> = clicks ÷ imps (a fraction), <code>spend_usd</code> (valid clicks’ <code>cost_micros</code> ÷ 1,000,000) and <code>cpa_usd</code> = spend ÷ attributed conversions, where a conversion counts on the local day of the <b>click</b> it is credited to (<code>attributed_conversion</code>). Order by <code>campaign_key</code>.`,
        setup: `CREATE TABLE fact_impression (impression_id TEXT, imp_ts TEXT, campaign_key INTEGER, ad_key INTEGER, user_id TEXT);
INSERT INTO fact_impression VALUES
 ('imp_8', '2026-03-10 06:30:00', 10, 1001, 'eve'),
 ('imp_1', '2026-03-10 09:00:00', 10, 1001, 'ada'),
 ('imp_2', '2026-03-10 09:05:00', 10, 1001, 'ben'),
 ('imp_3', '2026-03-10 09:10:00', 10, 1001, 'cy'),
 ('imp_4', '2026-03-10 09:20:00', 10, 1001, 'dee'),
 ('imp_5', '2026-03-10 10:00:00', 11, 1101, 'ada'),
 ('imp_6', '2026-03-10 10:02:00', 11, 1101, 'ben'),
 ('imp_7', '2026-03-10 16:00:00', 10, 1001, 'ada'),
 ('imp_9', '2026-03-13 08:59:00', 10, 1001, 'ada');
CREATE TABLE fact_click (click_id TEXT, impression_id TEXT, user_id TEXT, advertiser_key INTEGER, campaign_key INTEGER,
  click_ts TEXT, cost_micros INTEGER, is_valid INTEGER);
INSERT INTO fact_click VALUES
 ('clk_1', 'imp_1', 'ada', 3, 10, '2026-03-10 09:01:00',  800000, 1),
 ('clk_2', 'imp_1', 'ada', 3, 10, '2026-03-10 09:01:01',       0, 0),
 ('clk_3', 'imp_2', 'ben', 3, 10, '2026-03-10 09:06:00',  800000, 1),
 ('clk_6', 'imp_4', 'dee', 3, 10, '2026-03-10 09:21:00',  800000, 1),
 ('clk_4', NULL,    'dee', 3, 10, '2026-03-10 09:30:00',       0, 0),
 ('clk_5', 'imp_5', 'ada', 3, 11, '2026-03-10 10:01:00', 1200000, 1),
 ('clk_7', 'imp_9', 'ada', 3, 10, '2026-03-13 09:00:00',  800000, 1);
CREATE TABLE attributed_conversion (conv_id TEXT, click_id TEXT, campaign_key INTEGER, click_ts TEXT);
INSERT INTO attributed_conversion VALUES
 ('cv_1', 'clk_5', 11, '2026-03-10 10:01:00'),
 ('cv_2', 'clk_6', 10, '2026-03-10 09:21:00');`,
        tables: ['fact_impression', 'fact_click', 'attributed_conversion'],
        starter: `WITH imp AS (
  SELECT campaign_key, COUNT(*) AS imps
  FROM fact_impression
  WHERE date(imp_ts, '-7 hours') = '2026-03-10'
  GROUP BY campaign_key)
SELECT * FROM imp
ORDER BY campaign_key;`,
        solution: `WITH imp AS (
  SELECT campaign_key, COUNT(*) AS imps
  FROM fact_impression
  WHERE date(imp_ts, '-7 hours') = '2026-03-10'
  GROUP BY campaign_key),
clk AS (
  SELECT campaign_key, COUNT(*) AS clicks, SUM(cost_micros) AS cost
  FROM fact_click
  WHERE is_valid = 1 AND date(click_ts, '-7 hours') = '2026-03-10'
  GROUP BY campaign_key),
cv AS (
  SELECT campaign_key, COUNT(*) AS convs
  FROM attributed_conversion
  WHERE date(click_ts, '-7 hours') = '2026-03-10'
  GROUP BY campaign_key)
SELECT imp.campaign_key, imp.imps,
  COALESCE(clk.clicks, 0) AS clicks,
  1.0 * COALESCE(clk.clicks, 0) / imp.imps AS ctr,
  COALESCE(clk.cost, 0) / 1e6 AS spend_usd,
  clk.cost / 1e6 / NULLIF(cv.convs, 0) AS cpa_usd
FROM imp
LEFT JOIN clk ON clk.campaign_key = imp.campaign_key
LEFT JOIN cv ON cv.campaign_key = imp.campaign_key
ORDER BY imp.campaign_key;`,
        ordered: true,
        hints: [
          'Aggregate each fact to one row per campaign <b>before</b> joining. Joining impressions to clicks on <code>campaign_key</code> pairs every impression with every click: 5 × 3 = 15 rows for campaign 10.',
          'Use the local day everywhere: <code>date(ts, \'-7 hours\')</code>. Eve’s impression at 06:30 UTC was 23:30 on 9 March in Los Angeles.',
          'Only valid clicks count (<code>is_valid = 1</code>), and SQLite divides integers: <code>1.0 * clicks / imps</code>.',
        ],
        explain: `Campaign 10: 5 impressions, 3 clicks, CTR 0.6, $2.40 spend, 1 conversion, CPA $2.40. Campaign 11: 2, 1, 0.5, $1.20, CPA $1.20. By UTC date campaign 10 has 6 impressions and a CTR of 0.5; counting the invalid clicks gives it 5 clicks; and the impression-to-click join reports 15 impressions.` },
    },

    { // 7 — TRADEOFF: curveball scale
      chapter: 'tradeoff', short: '100×',
      title: 'Curveball: 100× the impressions',
      body: [
        `<em>“Traffic grows 100×: 20 billion impressions a day.”</em> That is about 231,000 a second on average. Nothing about the facts’ grain changes, but no report can scan them any more. The raw facts become an archive (kept 30–90 days, then only a sample), and reports read <b>pre-aggregates</b>: a stream job folds events into per-minute buckets, rolled up into <code>agg_campaign_hour(campaign_id, hour_utc, impressions, clicks, cost_micros)</code>. With 200,000 active campaigns that is at most 4.8 million rows a day instead of 20 billion.`,
        `Sums and counts aggregate cleanly; <b>distinct counts don’t</b>. Daily unique users (reach) for c_10 can’t be added across days, because Ada seen on Monday and Tuesday is one person. Store a <span class="term">HyperLogLog</span> sketch per campaign-day instead: kilobytes, not gigabytes, that estimate distinct count with about 1.04 ÷ √m relative error (m = 2^14 registers → ≈ 0.8%). Sketches <b>merge</b>: weekly reach is the merge of seven daily sketches. In BigQuery: <code>HLL_COUNT.INIT(user_id)</code> per day, <code>HLL_COUNT.MERGE(sketch)</code> per week.`,
        `Late events still matter: the stream job re-opens the bucket an event belongs to (by event time, with a watermark for how late it accepts), and the nightly batch over the archive corrects anything later. Billing keeps reading exact click counts, never sketches.`,
      ],
      callout: { kind: 'insight', text: 'At scale, pre-aggregate what adds up (counts, sums) and sketch what doesn’t (distinct users). Keep exact paths for anything billed.' },
      calc: {
        title: 'Raw events vs hourly aggregates, and sketch error',
        intro: 'Hourly aggregates have at most one row per active campaign per hour; a HyperLogLog sketch with 2^p registers estimates distinct users with relative error ≈ 1.04 ÷ √(2^p).',
        inputs: [
          { id: 'imps', label: 'Impressions per day', min: 1e8, max: 1e12, value: 2e10, log: true, step: 1 },
          { id: 'camps', label: 'Active campaigns', min: 1000, max: 1000000, value: 200000, log: true, step: 1 },
          { id: 'p', label: 'HLL precision p', value: 14, options: [{ label: '10', value: 10 }, { label: '12', value: 12 }, { label: '14', value: 14 }, { label: '16', value: 16 }] },
        ],
        outputs: [
          { label: 'Impressions per second (avg)', value: v => fmt.int(perSec(v)) },
          { label: 'Hourly aggregate rows / day (max)', value: v => fmt.big(aggRows(v)) },
          { label: 'Rows a report no longer scans', value: v => `${fmt.int(Math.max(1, v.imps / aggRows(v)))}× fewer`, tone: () => 'good' },
          { label: 'HLL relative error', value: v => fmt.pct(hllErr(v), 2), tone: v => hllErr(v) > 0.02 ? 'warn' : 'good' },
        ],
        bars: {
          title: 'Rows per day',
          log: true,
          fmt: n => fmt.big(n),
          items: v => [
            { label: 'raw impressions', value: v.imps, tone: 'bad' },
            { label: 'agg_campaign_hour', value: aggRows(v), tone: 'good' },
          ],
        },
        note: v => `<b>${fmt.big(v.imps)}</b> impressions a day is about <b>${fmt.int(perSec(v))}</b> per second. Hourly rollups for <b>${fmt.big(v.camps)}</b> campaigns are at most <b>${fmt.big(aggRows(v))}</b> rows. A sketch with p = ${v.p} estimates reach within about <b>${fmt.pct(hllErr(v), 2)}</b>.`,
      },
      aside: [
        { kind: 'interview', text: `The signal interviewers look for: you know which metrics are additive (impressions, clicks, cost), semi-additive, or non-additive (distinct users, CTR as a ratio), and you pre-aggregate the parts of a ratio (clicks and impressions), never the ratio itself.` },
        { kind: 'gotcha', text: `Store the rollup by UTC hour so it can serve every advertiser zone, and remember that averaging hourly CTRs is wrong: sum clicks and impressions over the day, then divide.` },
      ],
      changes: ['+ agg_campaign_hour (stream + nightly batch)', '+ reach_sketch per campaign-day (HLL)', '~ raw facts: archive, 30–90 days'],
      metrics: { adStage: 'scale', adGrain: 'campaign · hour', adCtr: '60%', adCpa: '$2.40' },
      beats: [
        { say: '100× traffic: 20 billion impressions a day, about 231,000 a second.', show: ['Raw events', '≈ 231,000 / s average'], para: 0,
          fx: [{ pulse: '≈ 231,000 / s average', tone: 'bad' }] },
        { say: 'Raw events become an archive; exploration uses a sample.', show: ['Raw events', 'kept 30–90 days, cold', '1% sample for exploration'], para: 0,
          fx: [{ pulse: 'kept 30–90 days, cold' }, { pulse: '1% sample for exploration', at: 400 }] },
        { say: 'Counts and cost roll up into one row per campaign per hour.', show: ['Pre-aggregated', 'agg_campaign_hour', '≤ 4.8 M rows / day', 'impressions, clicks, cost'], para: 0,
          fx: [{ fly: ['≈ 231,000 / s average', 'agg_campaign_hour'], kind: 'compact', label: 'Σ' }, { pulse: '≤ 4.8 M rows / day', tone: 'good', at: 900 }] },
        { say: 'Distinct users don’t add up across days, so each campaign-day keeps an HLL sketch.', show: ['Sketches', 'reach_sketch per campaign-day', 'HLL p = 14: ≈ 0.8% error'], para: 1,
          fx: [{ pulse: 'reach_sketch per campaign-day' }, { pulse: 'HLL p = 14: ≈ 0.8% error', at: 500 }] },
        { say: 'Weekly reach is the merge of seven daily sketches.', show: ['week = merge 7 sketches'], para: 1,
          fx: [{ pulse: 'week = merge 7 sketches', tone: 'good' }] },
        { say: 'Late events re-open their bucket; reports never touch the raw firehose.', show: ['stream job folds events into minute buckets; late events re-open their bucket', 'reports read aggregates and sketches, never the raw firehose'], para: 2,
          fx: [{ pulse: 'stream job folds events into minute buckets; late events re-open their bucket' }, { pulse: 'reports read aggregates and sketches, never the raw firehose', tone: 'good', at: 500 }] },
      ],
      scene: { view: 'scale', note: '20 B impressions/day: raw facts archived, hourly rollups (≤ 4.8 M rows/day), HLL sketches for reach.' },
    },

    { // 8 — TRADEOFF: curveball change
      chapter: 'tradeoff', short: 'Privacy',
      title: 'Curveball: privacy rules remove user-level ids',
      body: [
        `<em>“New privacy rules: we may no longer collect a cross-site user id.”</em> Our attribution joined clicks to conversions on <code>user_id</code>; that join is gone. The model changes in three places. <code>fact_click.user_id</code> is no longer collected. The landing URL carries the <b>click id</b> instead (<code>?click_id=clk_5</code>), the advertiser stores it first-party and sends it back with the conversion, and <code>fact_conversion</code> gains <code>click_id</code> and <code>attribution_source</code>.`,
        `Ada’s <code>cv_1</code> still attributes deterministically: it arrives carrying <code>clk_5</code>, and the attribution query becomes a key join instead of a user-and-time search. What we lose: view-through credit (Cy’s <code>cv_4</code> never had a click), journeys across devices, and per-user reach. For those, platforms receive <b>aggregate conversion reports</b> (delayed, coarse, sometimes with added noise), modeled as a separate periodic fact <code>agg_conversions_api(campaign_id, day, conversions)</code>, never joined to individual clicks.`,
        `Reach moves to sketches built inside the privacy boundary before ids are dropped, or to modeled estimates. Any raw ids still allowed are hashed and deleted after a fixed retention period.`,
      ],
      callout: { kind: 'tip', text: 'When the join key disappears, add the key the business can still pass (a click id), and model what remains as aggregates, labelled by source.' },
      aside: [
        { kind: 'interview', text: `This curveball checks you can separate what the model needs from what it was given. Strong answers keep the same facts and metrics, change the join key, add <code>attribution_source</code> so reports can show deterministic and modeled conversions separately, and say clearly which numbers become estimates.` },
        { kind: 'gotcha', text: `Don’t sum aggregate-API conversions with click-id conversions for the same campaign-day without a dedup rule: the same purchase may be reported through both channels.` },
      ],
      changes: ['- fact_click.user_id', '+ fact_conversion.click_id, attribution_source', '+ agg_conversions_api (periodic, aggregate)', '~ attribution: key join on click_id'],
      metrics: { adStage: 'change', adGrain: 'click_id join', adCtr: '60%', adCpa: '$2.40' },
      beats: [
        { say: 'The user id is no longer collected on clicks.', show: ['fact_click (after)'], para: 0,
          fx: [{ cross: 'fact_click (after).user_id' }] },
        { say: 'The landing URL carries the click id, and the advertiser sends it back.', show: ['landing URL carries click_id=clk_5', 'advertiser returns it with the conversion'], para: 0,
          fx: [{ pulse: 'landing URL carries click_id=clk_5' }, { pulse: 'advertiser returns it with the conversion', at: 500 }] },
        { say: 'Ada’s cv_1 arrives with clk_5: attribution is now a key join.', show: ['fact_click (after)', 'fact_conversion (after)'], para: 1,
          fx: [{ fly: ['fact_click (after).click_id', 'fact_conversion (after).click_id'], kind: 'read', label: 'clk_5' }, { pulse: 'fact_conversion (after).attribution_source', at: 800 }] },
        { say: 'Lost: view-through credit and journeys across devices.', show: ['cv_4 (view-through) is gone', 'cross-device journeys are gone'], para: 1,
          fx: [{ pulse: 'cv_4 (view-through) is gone', tone: 'bad' }, { pulse: 'cross-device journeys are gone', tone: 'bad', at: 400 }] },
        { say: 'Aggregate reports land in their own periodic fact, never joined to clicks.', show: ['agg_conversions_api'], para: 1,
          fx: [{ pulse: 'agg_conversions_api.conversions', tone: 'warn' }, { tag: ['agg_conversions_api', 'aggregate only'], tone: 'info', at: 500 }] },
        { say: 'Reach comes from sketches or models; remaining raw ids expire.', show: ['reach: sketches built before ids are dropped, or modeled', 'raw ids, if any: hashed, deleted after N days'], para: 2,
          fx: [{ pulse: 'reach: sketches built before ids are dropped, or modeled' }, { pulse: 'raw ids, if any: hashed, deleted after N days', at: 500 }] },
      ],
      scene: { view: 'privacy', note: 'No user id: attribution joins on a returned click id; aggregate conversion reports get their own fact.' },
    },

    { // 9 — INSIGHT: quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'Follow-up questions the interviewer will fire',
      body: [
        `With the facts on the board, the interviewer tests them: a join that fans out, a conversion that arrives late, reach over a week, and a time-zone edge. Each is answered by a table you already drew.`,
        `Answer by naming the table and its grain, the rule, and the row from our data that shows it. Then take the quiz.`,
      ],
      callout: { kind: 'tip', text: 'For every metric follow-up, name the grain first. Most ads mistakes are grain mistakes.' },
      aside: [
        { kind: 'interview', text: `Seniors answer follow-ups with “that’s already handled, here’s where”, or “that’s a real gap; the smallest change is…”. Re-drawing the whole model under pressure is the weak signal.` },
      ],
      quiz: [
        {
          q: `An analyst joins <code>fact_impression</code> to valid <code>fact_click</code> rows on campaign and Los Angeles day, then reports <code>COUNT(*)</code> as impressions and <code>SUM(cost)</code> as spend for c_10 on 10 March. What do they get?`,
          answer: 1,
          options: [
            { text: '5 impressions and $2.40: the join adds no rows.', why: 'Those are the right numbers, but only from aggregating each fact first. A join on campaign and day pairs every impression with every click.' },
            { text: '15 impressions and $12.00: every impression pairs with every click.', why: 'Right. 5 impressions × 3 valid clicks = 15 rows. COUNT(*) counts the pairs and each click’s $0.80 is summed five times. Aggregate each fact, then join the aggregates.' },
            { text: '8 impressions and $4.00: the join brings back the invalid clicks.', why: 'The join only sees the valid clicks it was given. The problem is multiplication of rows, not which clicks are included.' },
            { text: '3 impressions and $2.40: only impressions with a click survive.', why: 'That would be an inner join on impression_id. A join on campaign and day matches every impression of the day to every click of the day.' },
          ],
        },
        {
          q: `Dee’s conversion <code>cv_2</code> (13 March) reaches the warehouse on 16 March. The 10 March report for c_10 was published on 11 March. What should the pipeline do?`,
          answer: 3,
          options: [
            { text: 'Count cv_2 on 16 March, the day it arrived, so old reports stay frozen.', why: 'Then CPA divides 16 March’s spend by a conversion that came from a 10 March click. Conversions are credited to their click’s day; arrival day is only for monitoring lateness.' },
            { text: 'Drop it: conversions that arrive after the report is published are lost.', why: 'Late conversions are normal (offline sales, server batches). Dropping them understates every campaign’s performance and makes CPA depend on pipeline timing.' },
            { text: 'Append a second row for 10 March with the extra conversion.', why: 'Appending to an aggregate creates two rows for (c_10, 10 March) and double counts on the next rerun. Rebuilding the partition is idempotent; appending is not.' },
            { text: 'Re-attribute it and rebuild the recent click-day partitions; c_10’s 10 March CPA becomes $2.40.', why: 'Right. Each run recomputes the last 7 days of click dates plus a lateness margin and overwrites them. The report for 10 March is restated from “no conversions” to CPA $2.40.' },
          ],
        },
        {
          q: `Daily reach per campaign is stored as HyperLogLog sketches. How do you report c_10’s reach for the week of 9 March?`,
          answer: 2,
          options: [
            { text: 'Sum the seven daily reach estimates.', why: 'Ada seen on Monday and Tuesday is one user, not two. Distinct counts are not additive across days, so the sum overstates reach.' },
            { text: 'Take the largest of the seven daily estimates.', why: 'That assumes every user on the other days was also seen on the biggest day, which understates reach whenever audiences differ.' },
            { text: 'Merge the seven daily sketches and read the estimate.', why: 'Right. HLL sketches are mergeable: merging gives the sketch of the union of the users, so its estimate is the week’s reach, with the same relative error.' },
            { text: 'Average the daily estimates and multiply by seven.', why: 'That is the sum again, with extra steps. It still counts repeat users once per day they were seen.' },
          ],
        },
        {
          q: `Trailhead reports in America/Los_Angeles. Eve’s impression <code>imp_8</code> was served at 06:30 UTC on 10 March 2026. Which day does it count on in Trailhead’s report?`,
          answer: 0,
          options: [
            { text: '9 March: it was 23:30 PDT (UTC−7) in Los Angeles.', why: 'Right. DST began on 8 March, so Los Angeles is UTC−7, and 06:30 UTC is 23:30 the previous evening. The advertiser’s day is 07:00 UTC on 10 March to 07:00 UTC on 11 March.' },
            { text: '10 March: the warehouse partitions by UTC date.', why: 'Storage is UTC so one table serves every zone, but reports convert to the advertiser’s zone. Otherwise every US advertiser’s evening falls into the wrong day.' },
            { text: 'It depends on the viewer’s browser time zone.', why: 'A report that changes with whoever opens it cannot be billed or reconciled. The reporting zone is a property of the advertiser account, stored on dim_advertiser.' },
            { text: '10 March: Los Angeles is UTC−8, so it was 22:30 the same day.', why: 'Subtracting 8 hours from 06:30 gives 22:30 on the previous day, 9 March, and the offset is −7 after 8 March anyway. Use the IANA zone, not a fixed offset.' },
          ],
        },
      ],
      metrics: { adStage: 'follow-ups', adGrain: 'campaign · day', adCtr: '60%', adCpa: '$2.40' },
      beats: [
        { say: 'Four parts of the model, four follow-ups.', show: ['fact_impression', 'fact_conversion', 'reach_sketch', 'dim_advertiser'], para: 0,
          fx: [{ sweep: ['fact_impression', 'fact_conversion', 'reach_sketch', 'dim_advertiser'] }] },
        { say: 'A fan-out join and a late conversion land on the facts.', show: ['fact_impression', 'join imps to clicks?', 'fact_conversion', 'a conversion 3 days late?'], para: 0,
          fx: [{ fly: ['join imps to clicks?', 'fact_impression'], kind: 'read', side: 'up' }, { fly: ['a conversion 3 days late?', 'fact_conversion'], kind: 'read', side: 'up', at: 400 }] },
        { say: 'Weekly reach lands on the sketch; the day boundary on the advertiser’s zone.', show: ['reach_sketch', 'weekly reach?', 'dim_advertiser', 'which day is imp_8?'], para: 0,
          fx: [{ fly: ['weekly reach?', 'reach_sketch'], kind: 'read', side: 'up' }, { fly: ['which day is imp_8?', 'dim_advertiser'], kind: 'read', side: 'up', at: 400 }] },
        { say: 'Answer with the table, the grain and the rule.', show: ['answer from the model you drew'], para: 1,
          fx: [{ pulse: 'answer from the model you drew', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Follow-ups: fan-out, a late conversion, weekly reach from sketches, and a time-zone edge.' },
    },

    { // 10 — RECAP: rubric
      chapter: 'recap', short: 'Rubric',
      title: 'Rubric: what a strong answer showed',
      body: [
        `A strong answer kept <b>config in OLTP and events in a log</b>, gave each event its <b>own fact at a stated grain</b>, <b>flagged</b> duplicate and invalid clicks instead of deleting them, built <b>attribution as a derived table</b> with an explicit window and tie-break, computed metrics by <b>aggregating each fact before joining</b>, in the <b>advertiser’s time zone</b>, with a <b>restatement window</b> for late conversions.`,
        `Weak answers put everything in one wide events table, bill raw clicks, <code>COUNT(*)</code> after joining impressions to clicks, count conversions on the day they arrive, and run exact <code>COUNT(DISTINCT user_id)</code> over billions of rows every night.`,
        `The three mistakes that cost most candidates this round: fan-out joins between event facts; UTC days for every advertiser; and no plan for data that arrives late.`,
      ],
      callout: { kind: 'insight', text: 'Interview script: clarify billing, window, zone → config vs events → three facts → flag invalid clicks → attribution table → aggregate, then join → pre-aggregates and sketches → click-id attribution without user ids.' },
      aside: [
        { kind: 'interview', text: `Close with one breath: “Campaign config in OLTP; impression, click and conversion facts by UTC hour; invalid clicks flagged; last-click attribution as a rebuilt table; metrics aggregated per fact then joined in the advertiser’s zone; rollups and HLL at scale.”` },
      ],
      metrics: { adStage: 'rubric', adGrain: 'facts + aggregates', adCtr: '60%', adCpa: '$2.40' },
      beats: [
        { say: 'Strong: config vs events, one fact per event, invalid clicks flagged.', show: ['Strong answer', 'config in OLTP, events in a log', 'one fact per event, grain stated', 'invalid clicks flagged, not deleted'], para: 0,
          fx: [{ sweep: ['config in OLTP, events in a log', 'one fact per event, grain stated', 'invalid clicks flagged, not deleted'] }] },
        { say: 'Strong: attribution as a table; aggregate first, then join, in the advertiser’s zone.', show: ['Strong answer', 'attribution as its own derived table', 'aggregate first, then join; advertiser zone'], para: 0,
          fx: [{ pulse: 'attribution as its own derived table', tone: 'good' }, { pulse: 'aggregate first, then join; advertiser zone', tone: 'good', at: 400 }] },
        { say: 'Weak: one table, raw clicks billed, fan-out, arrival-day conversions, nightly exact distincts.', show: ['Weak answer'], para: 1,
          fx: [{ sweep: ['one wide events table for everything', 'clicks counted raw, bots billed', 'COUNT(*) after joining imps to clicks', 'conversions counted on arrival day', 'COUNT(DISTINCT) over 20 B rows daily'] }, { cross: 'COUNT(*) after joining imps to clicks', at: 1300 }] },
        { say: 'The three classic mistakes: fan-out, UTC days for everyone, no plan for late data.', show: ['mistake 1: fan-out joins', 'mistake 2: UTC days for everyone', 'mistake 3: no plan for late data'], para: 2,
          fx: [{ pulse: 'mistake 1: fan-out joins', tone: 'warn' }, { pulse: 'mistake 2: UTC days for everyone', tone: 'warn', at: 400 }, { pulse: 'mistake 3: no plan for late data', tone: 'warn', at: 800 }] },
      ],
      scene: { view: 'recap', note: 'Strong vs weak answers, and the three mistakes that cost the ads round.' },
    },
  ],
};
