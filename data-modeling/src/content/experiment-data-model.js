/* content/experiment-data-model.js — the "A/B Experiment Data" lesson, as
   DATA. Each step is { chapter, short, title, body[], callout, aside[],
   changes?, metrics, beats, scene }, drawn by db/experiment-data-model-scene.js.

   The story: experiment checkout_v2 (unit user_id, salt "ckv2", 50/50) starts
   Mon 2 Mar 2026. Users 201 (control) and 202 (treatment) reach checkout and
   order; 203 (treatment) is assigned but never reaches checkout; 204
   (control) ordered on 1 Mar, before the experiment, and was exposed on 4 Mar.
   At scale 400,000 users are assigned (200,180 / 199,820) and 100,000 exposed
   (49,400 control / 50,600 treatment → χ² 14.4, p ≈ 1.5e-4: SRM). */

import { fmt } from '../db/learn-cards.js';

/* χ² goodness-of-fit with 1 degree of freedom → p = erfc(√(χ²/2)).
   erfc: Numerical Recipes erfcc, fractional error < 1.2e-7. */
const erfc = x => {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
};
const srm = v => {
  const n = v.c + v.t, s = v.share / 100;
  const et = n * s, ec = n * (1 - s);
  const chi = (v.t - et) ** 2 / et + (v.c - ec) ** 2 / ec;
  return { n, et, ec, chi, p: erfc(Math.sqrt(chi / 2)) };
};
const fmtP = p => (p < 1e-6 ? '< 0.000001' : p < 0.001 ? p.toExponential(1) : fmt.dec(p, 3));

export const experimentDataModelLesson = {
  id: 'experiment-data-model',
  title: 'A/B Experiment Data',
  group: 'Product Analytics Modeling',
  summary: 'An experiment is judged from data, so model it on purpose: config tables for experiments and variants, logs of assignments and exposures, ordinary metric events, and a per-unit-day metric table. Choose intent-to-treat or triggered analysis, count outcomes only after exposure, analyse at the unit you randomized, and check the sample ratio before believing any result.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['expUnits', 'expArms', 'grain', 'anomalies'],
  legend: [],
  goals: [
    { text: 'The five tables: experiments, variants, assignments, exposures, metric events', step: 0 },
    { text: 'Intent-to-treat vs triggered analysis', step: 1 },
    { text: 'Count metrics only after first exposure', step: 2 },
    { text: 'Deterministic hash assignment and the unit of randomization', step: 3 },
    { text: 'A per-unit-day metric table, analysed at the unit you randomized', step: 4 },
    { text: 'Log the variant; don’t re-derive it', step: 5 },
    { text: 'Detect a sample ratio mismatch with a χ² test', step: 6 },
    { text: 'Why peeking and novelty mislead early reads', step: 7 },
  ],

  check: {
    q: `In <code>checkout_v2</code>, assignments split 200,180 / 199,820 (p = 0.57), but the triggered population in <code>exposures</code> splits 49,400 control / 50,600 treatment (p ≈ 0.00015). The treatment shows +3% orders per exposed user. What should you do?`,
    answer: 2,
    options: [
      { text: 'Ship it: a 50.6 / 49.4 split is close enough to 50 / 50 to ignore', why: 'At 100,000 units a 600-unit gap is a χ² of 14.4: chance almost never produces it. Something is adding or removing units from one arm, and that same thing can create the +3%.' },
      { text: 'Down-weight treatment to 50,000 units so the arms match, then analyse', why: 'Reweighting fixes the counts, not the cause. If the extra treatment exposures are a different kind of user (or duplicates), the arms are still not comparable.' },
      { text: 'Distrust the triggered result, find why exposure logging differs by arm, and read ITT meanwhile', why: 'Right. Assignment is balanced, so the hash works; the mismatch appears at the trigger, so exposure logging treats the arms differently. Until that is fixed only the intent-to-treat comparison is clean.' },
      { text: 'Restart the experiment with a new salt so the hash splits evenly', why: 'The hash is not the problem: assignments are balanced (p = 0.57). A new salt reshuffles users but keeps the asymmetric exposure logging.' },
    ],
  },

  steps: [
    { // 0 — SETUP / the five tables
      chapter: 'setup', short: 'The tables',
      title: 'Five tables behind every experiment',
      body: [
        `Experiment <code>checkout_v2</code> tests a redesigned checkout page on 50% of users from Monday 2 March 2026. Its data falls into three kinds. <b>Config</b>: <code>experiments</code> (id, the <span class="term">unit</span> it randomizes — here <code>user_id</code> — a hash salt, dates) and <code>variants</code> (control and treatment, 50 / 50).`,
        `<b>Logs</b>, written by the experimentation SDK: <code>assignments</code> — which variant each unit was put in, and when — and <code>exposures</code> — the first time a unit actually <em>saw</em> its variant, here when the checkout page rendered. Assignment happens for everyone the flag is evaluated for; exposure only for those who reach the change.`,
        `<b>Outcomes</b>: ordinary product tables such as <code>orders</code>, which know nothing about experiments. They join to the logs by <code>user_id</code> — the unit — and time.`,
      ],
      callout: { kind: 'insight', text: 'Config says what was planned, logs say what each unit got and saw, metric events say what happened. Keep all three; the analysis joins them.' },
      aside: [
        { kind: 'practice', text: `Key the logs by <code>(exp_id, user_id)</code> and keep one row per unit: dedupe exposures to the <b>first</b> one (<code>MIN(exposed_at)</code>). The raw SDK stream fires on every page view; the analysis needs the first.` },
        { kind: 'interview', text: `“Design the data model for an A/B testing platform” is a classic product-company question. Strong answers separate config from logs from metrics, say what the unit is and where it is recorded, distinguish assignment from exposure, and mention a precomputed per-unit-day metric table for scale.` },
      ],
      metrics: { expUnits: 'user_id', expArms: '2 · 50 / 50', grain: 'unit', anomalies: 0 },
      beats: [
        { say: 'Config: the experiment, with its unit (user_id) and hash salt…', show: ['experiments'], para: 0,
          fx: [{ pulse: ['experiments.unit_type', 'experiments.salt'] }] },
        { say: '…and its variants, control and treatment, 50 / 50.', show: ['experiments', 'variants'], para: 0,
          fx: [{ pulse: 'variants.weight' }, { tag: ['variants', '50 / 50'], tone: 'info', at: 400 }] },
        { say: 'assignments logs which variant each user was put in, and when.', show: ['assignments', 'experiments', 'variants'], para: 1,
          fx: [{ fly: ['variants', 'assignments.variant'], kind: 'write', label: 'treatment' }, { pulse: 'assignments.assigned_at', at: 700 }] },
        { say: 'exposures logs the first time the user actually saw it: zero or one row per assigned user.', show: ['assignments', 'exposures', '0 or 1 per unit'], para: 1,
          fx: [{ pulse: '0 or 1 per unit' }, { pulse: 'exposures.first_exposed_at', at: 400 }] },
        { say: 'Outcomes are plain product data, joined by user_id and time.', show: ['orders', 'exposures', 'by user_id'], para: 2,
          fx: [{ draw: ['exposures', 'orders'] }, { pulse: 'orders.ts', at: 500 }] },
      ],
      scene: { view: 'schema', note: 'Config (experiments, variants), logs (assignments, exposures) and metric events (orders).' },
    },

    { // 1 — PROBLEM / ITT vs triggered
      chapter: 'problem', short: 'ITT vs trigger',
      title: 'Who is in the analysis?',
      body: [
        `Four users were assigned. <code>201</code> and <code>204</code> got control, <code>202</code> and <code>203</code> treatment. But <code>203</code> never reached checkout, so it never saw anything different. Who should the comparison include?`,
        `<span class="term">Intent-to-treat</span> (ITT) includes <b>every assigned unit</b>, exposed or not. It is always unbiased, because randomization made the arms comparable. But if only 1 in 4 assigned users reaches checkout, three quarters of each arm add noise and no effect: a +2-point change among those who checkout becomes +0.5 points across everyone, and needs far more users to detect.`,
        `A <span class="term">triggered</span> analysis keeps only units that reached the point where the variants differ — here <code>201</code>, <code>202</code>, <code>204</code>. Much more sensitive, but only fair if the trigger is <b>logged identically in both arms</b>: control must record “would have seen the new page” at the same moment treatment records “saw it”.`,
      ],
      callout: { kind: 'warn', text: 'Trigger on something that happens before the variants differ, logged the same way in both arms. Otherwise the triggered populations are not comparable.' },
      aside: [
        { kind: 'gotcha', text: `Never trigger on an outcome of the change. “Users who clicked the new Buy button” exists only in treatment; “users who reached checkout” exists in both. A trigger that the treatment itself influences breaks randomization.` },
        { kind: 'interview', text: `Expect “Only 5% of users see the feature — how do you analyse it?” Strong answers: triggered analysis on counterfactual exposure logging, an SRM check on the triggered population, and ITT as the robust cross-check (the triggered effect × trigger rate should roughly equal the ITT effect).` },
      ],
      changes: ['+ population: ITT = all assigned · triggered = exposed'],
      metrics: { expUnits: '4 assigned · 3 exposed', expArms: 2, grain: 'unit', anomalies: '203 never exposed' },
      beats: [
        { say: 'Four users assigned: 201 and 204 to control, 202 and 203 to treatment.', show: ['#v-201', '#v-202', '#v-204', '#v-203', '#u-201', '#u-202', '#u-204', '#u-203'], para: 0,
          fx: [{ sweep: ['#v-201', '#v-202', '#v-204', '#v-203'] }] },
        { say: '203 never reached checkout: never exposed, nothing different to react to.', show: ['#u-203', '#ex-203', '#out-203'], para: 0,
          fx: [{ pulse: '#ex-203', tone: 'warn' }, { tag: ['#u-203', 'not exposed'], tone: 'warn', at: 400 }] },
        { say: 'Intent-to-treat analyses all four assigned users. Always unbiased.', show: ['#pop-itt', 'ITT: all 4 assigned'], para: 1,
          fx: [{ pulse: 'ITT: all 4 assigned', tone: 'good' }] },
        { say: 'But unexposed users dilute the effect: at 1 in 4 reaching checkout, +2 points becomes +0.5.', show: ['ITT: 1 in 4 reach checkout', '#pop-itt'], para: 1,
          fx: [{ pulse: 'ITT: 1 in 4 reach checkout', tone: 'warn' }] },
        { say: 'Triggered keeps only the three exposed users: 201, 202 and 204.', show: ['#pop-trig', 'triggered: 3 exposed', '#ex-201', '#ex-202', '#ex-204'], para: 2,
          fx: [{ sweep: ['#ex-201', '#ex-202', '#ex-204'] }, { pulse: 'triggered: 3 exposed', at: 900 }] },
        { say: 'Fair only if control logs “would have seen it” exactly where treatment logs “saw it”.', show: ['triggered: control must log', '#ex-201', '#ex-204'], para: 2,
          fx: [{ pulse: 'triggered: control must log', tone: 'warn' }, { pulse: ['#ex-201', '#ex-204'], at: 400 }] },
      ],
      scene: { view: 'itt', note: 'Four assigned users; three exposed. ITT analyses all four, a triggered analysis the three exposed.' },
    },

    { // 2 — SOLUTION / after exposure
      chapter: 'solution', short: 'After exposure',
      title: 'Count metrics only after exposure',
      body: [
        `Outcomes join to the experiment by user <em>and time</em>. <code>201</code> was exposed on 3 March at 10:02 and ordered at 10:05 for $40; <code>202</code> was exposed at 11:00 and ordered at 11:04 for $55. Both orders happened after exposure: they count.`,
        `<code>204</code> ordered $30 on <b>1 March</b> — the day before the experiment started — and was exposed on 4 March, with no order since. A naive join, “all orders of assigned users”, credits that $30 to control. It is pre-experiment noise at best, and if the arms differ in who had earlier orders, bias.`,
        `So the metric window starts at <code>first_exposed_at</code> (for ITT, at <code>assigned_at</code>) and ends at the analysis cut-off. Use a <b>LEFT JOIN</b> from the exposures, so exposed users with no orders stay in the denominator with 0.`,
      ],
      callout: { kind: 'tip', text: 'Outcome joins carry a time condition: ts ≥ first_exposed_at (or assigned_at for ITT). Zero-outcome units stay in, via a LEFT JOIN.' },
      aside: [
        { kind: 'practice', text: `BigQuery: <code>SELECT e.variant, e.user_id, COUNT(o.order_id) AS orders FROM exposures e LEFT JOIN orders o ON o.user_id = e.user_id AND o.ts &gt;= e.first_exposed_at AND o.ts &lt; TIMESTAMP '2026-03-16' WHERE e.exp_id = 'checkout_v2' GROUP BY 1, 2</code>. The time filter belongs in the <code>ON</code> clause: in <code>WHERE</code> it would drop the zero-order users.` },
        { kind: 'gotcha', text: `Pre-exposure data is still useful — as a <b>covariate</b>. Variance-reduction methods such as CUPED use each unit’s pre-period metric to shrink noise. Keep it in its own column, never mixed into the outcome.` },
      ],
      changes: ['~ outcome join: + AND o.ts >= e.first_exposed_at'],
      metrics: { expUnits: '3 exposed', expArms: 2, grain: 'unit', anomalies: '$30 pre-exposure' },
      beats: [
        { say: 'Each exposed user’s metric window starts at their first exposure.', show: ['#win-201', '#win-202', '#win-204', '#x-201', '#x-202', '#x-204', '#legend'], para: 0,
          fx: [{ pulse: ['#x-201', '#x-202', '#x-204'] }] },
        { say: '201 is exposed at 10:02 and orders at 10:05: inside the window, $40 counts.', show: ['#row-201', '#x-201', '#o-201', '#amt-201', '#win-201'], para: 0,
          fx: [{ pulse: '#o-201', tone: 'good' }, { tag: ['#win-201', 'counts'], tone: 'good', at: 400 }] },
        { say: '202 likewise: exposed at 11:00, $55 order at 11:04.', show: ['#row-202', '#x-202', '#o-202', '#amt-202', '#win-202'], para: 0,
          fx: [{ pulse: '#o-202', tone: 'good' }] },
        { say: '204’s $30 order is on 1 March, before the experiment even started. A naive join counts it.', show: ['#row-204', '#o-204', '#amt-204', '#start', 'naive: every order'], para: 1,
          fx: [{ pulse: '#o-204', tone: 'bad' }, { cross: '#o-204', at: 500 }, { cross: 'naive: every order', at: 900 }] },
        { say: 'The fix is a time condition in the join: o.ts ≥ e.first_exposed_at.', show: ['AND o.ts >= e.first_exposed_at', '#win-204', '#x-204'], para: 2,
          fx: [{ pulse: 'AND o.ts >= e.first_exposed_at', tone: 'good' }, { tag: ['#win-204', '0 orders'], tone: 'info', at: 500 }] },
        { say: '203 has no exposure, so it is outside a triggered analysis altogether.', show: ['#row-203', '#as-203', '#never-203'], para: 2,
          fx: [{ pulse: '#as-203', tone: 'warn' }] },
      ],
      scene: { view: 'after', note: 'Per-user timeline, 1–6 March: orders count only inside the window that starts at first exposure.' },
    },

    { // 3 — TECHNIQUE / hash assignment
      chapter: 'technique', short: 'Hashing',
      title: 'Deterministic hash assignment',
      body: [
        `How does the SDK choose a variant? Not with a coin flip stored in a lookup table, but with a <span class="term">deterministic hash</span>: hash the experiment’s salt with the unit id, take it modulo 100 to get a <b>bucket</b>, and map buckets 0–49 to control and 50–99 to treatment. Suppose <code>ckv2:201</code> lands in bucket 17 (control), <code>204</code> in 42 (control), <code>202</code> in 63 and <code>203</code> in 88 (treatment).`,
        `The same unit and salt always give the same bucket — on every device, every server, every day — with no state to look up. A <b>new salt per experiment</b> makes each experiment’s split independent of the others, so the users in treatment here are not the same users who were in treatment last month.`,
        `The hash input <em>is</em> the <span class="term">unit of randomization</span>. Hash <code>user_id</code> and a user sees one variant everywhere; hash a session id and the same person flips between variants. Pick the unit to match the change (user for a checkout redesign; sometimes device, team, or region when users interfere with each other).`,
      ],
      callout: { kind: 'insight', text: 'bucket = hash(salt, unit_id) mod 100. Stateless, reproducible, independent across experiments — and it fixes the unit of randomization.' },
      aside: [
        { kind: 'practice', text: `BigQuery, to audit or simulate: <code>MOD(ABS(FARM_FINGERPRINT(CONCAT('ckv2:', CAST(user_id AS STRING)))), 100) AS bucket</code>. Production SDKs typically use a stable cross-language hash (MurmurHash3, SHA-1/MD5 prefixes) — the SQL must use the <em>same</em> function to reproduce them.` },
        { kind: 'interview', text: `“Why not just random() at request time?” A strong answer: you would need to store and look up every decision to stay consistent; the hash is consistent for free. Then name the unit question: logged-out users have no <code>user_id</code>, so their bucket follows a device or cookie id and changes when they log in.` },
      ],
      changes: ['+ bucket = MOD(hash(salt ‖ user_id), 100)'],
      metrics: { expUnits: 'user_id', expArms: '0–49 · 50–99', grain: 'unit', anomalies: 0 },
      beats: [
        { say: 'Concatenate the experiment’s salt with the unit id…', show: ["CONCAT('ckv2:'"], para: 0,
          fx: [{ pulse: "CONCAT('ckv2:'" }] },
        { say: '…hash it, and take the result modulo 100: user 201 lands in bucket 17.', show: ["CONCAT('ckv2:'", 'FARM_FINGERPRINT', 'MOD(ABS(h), 100)'], para: 0,
          fx: [{ fly: ["CONCAT('ckv2:'", 'FARM_FINGERPRINT'], kind: 'read' }, { fly: ['FARM_FINGERPRINT', 'MOD(ABS(h), 100)'], kind: 'read', at: 600 }, { fly: ['MOD(ABS(h), 100)', '#pin-201'], kind: 'write', label: '17', at: 1200 }] },
        { say: 'Buckets 0–49 are control: 201 (17) and 204 (42).', show: ['#half-control', '#pin-201', '#pin-204', '#bk-201', '#bk-204'], para: 0,
          fx: [{ pulse: '#half-control' }, { pulse: ['#pin-201', '#pin-204'], at: 300 }] },
        { say: 'Buckets 50–99 are treatment: 202 (63) and 203 (88).', show: ['#half-treatment', '#pin-202', '#pin-203', '#bk-202', '#bk-203'], para: 0,
          fx: [{ pulse: '#half-treatment' }, { pulse: ['#pin-202', '#pin-203'], at: 300 }] },
        { say: 'Same user, same salt, same bucket: on every device and every day, with nothing stored.', show: ['same user + same salt', '#pin-201'], para: 1,
          fx: [{ lock: '#pin-201', label: 'stable' }, { pulse: 'same user + same salt', at: 400 }] },
        { say: 'The hash input is the unit of randomization: hash user_id and each person sees one variant.', show: ['hash input = unit', 'new salt per experiment'], para: 2,
          fx: [{ pulse: 'hash input = unit', tone: 'good' }, { pulse: 'new salt per experiment', at: 500 }] },
      ],
      scene: { view: 'hash', note: 'salt ‖ user_id → hash → bucket 0–99; buckets 0–49 control, 50–99 treatment.' },
    },

    { // 4 — TECHNIQUE / per-unit-day table, unit of analysis, guardrails
      chapter: 'technique', short: 'Unit-day table',
      title: 'A per-unit-day metric table',
      body: [
        `Recomputing every metric from raw events for every experiment does not scale. Platforms precompute <code>fct_exp_user_day</code>: <b>one row per experiment, exposed user and day</b>, carrying the variant (from the log), <code>days_since_exposure</code>, and additive metric columns such as <code>orders</code> and <code>revenue</code>. Every analysis is then a <code>SUM</code> per user followed by a comparison across variants.`,
        `Aggregate to the <span class="term">unit of analysis</span> first, and make it the <b>unit of randomization</b>. In the triggered population control has 2 users and 1 order (0.5 per user), treatment 1 user and 1 order (1.0; under ITT, with <code>203</code>’s zero, also 0.5). Compare per-user means. A ratio metric such as “orders per session” has sessions as its denominator, and sessions from one user are not independent — treat it with the delta method (or bootstrap by user), not a naive per-session t-test.`,
        `The same table carries <span class="term">guardrail metrics</span> — things the change must not harm, such as <code>checkout_errors</code>, refunds or page latency — so every scorecard shows the goal metric and the guardrails side by side.`,
      ],
      callout: { kind: 'tip', text: 'Store additive metrics at experiment × unit × day; sum to the unit; compare units across variants. Guardrails live in the same table.' },
      aside: [
        { kind: 'practice', text: `Partition <code>fct_exp_user_day</code> by <code>date</code> and cluster by <code>exp_id</code>. Because metrics are additive, “first 7 days after exposure” is <code>WHERE days_since_exposure &lt; 7</code>, and novelty checks are a <code>GROUP BY days_since_exposure</code>.` },
        { kind: 'interview', text: `A frequent probe: “You randomized by user but your metric is click-through rate per page view — what’s wrong?” The page views of one user are correlated, so the per-page-view variance is too small and p-values too optimistic. Strong answers mention the delta method or aggregating to the user.` },
      ],
      changes: ['+ fct_exp_user_day (exp_id, user_id, date, variant, days_since_exposure, orders, revenue, checkout_errors)'],
      metrics: { expUnits: '3 exposed users', expArms: 2, grain: 'exp × user × day', anomalies: 0 },
      beats: [
        { say: 'fct_exp_user_day: one row per experiment, exposed user and day.', show: ['fct_exp_user_day'], para: 0,
          fx: [{ pulse: ['fct_exp_user_day.exp_id', 'fct_exp_user_day.user_id', 'fct_exp_user_day.date'] }] },
        { say: 'Additive metric columns ride along, with the days since first exposure.', show: ['fct_exp_user_day'], para: 0,
          fx: [{ sweep: ['fct_exp_user_day.days_since_exposure', 'fct_exp_user_day.orders', 'fct_exp_user_day.revenue'] }] },
        { say: 'Sum to the user first: 201 has 1 order, 202 has 1, 204 has 0.', show: ['fct_exp_user_day', 'per user', 'SUM per user'], para: 1,
          fx: [{ fly: ['fct_exp_user_day', 'per user'], kind: 'flush', label: 'SUM' }, { sweep: ['per user.201', 'per user.202', 'per user.204'], at: 700 }] },
        { say: 'Then compare users across variants: control 0.5 orders per user, treatment 1.0.', show: ['per user', 'per variant', 'mean, var'], para: 1,
          fx: [{ fly: ['per user', 'per variant'], kind: 'read', label: 'mean' }, { pulse: ['per variant.control', 'per variant.treatment'], at: 700 }] },
        { say: 'Analyse at the unit you randomized. Per-session ratios need the delta method.', show: ['analysis unit = randomization unit', 'orders per session'], para: 1,
          fx: [{ pulse: 'analysis unit = randomization unit', tone: 'good' }, { pulse: 'orders per session', tone: 'warn', at: 500 }] },
        { say: 'Guardrails such as checkout_errors sit in the same table and the same scorecard.', show: ['fct_exp_user_day.checkout_errors', 'per variant.guardrail', 'guardrails ride'], para: 2,
          fx: [{ fly: ['fct_exp_user_day.checkout_errors', 'per variant.guardrail'], kind: 'read' }, { pulse: 'guardrails ride', at: 700 }] },
      ],
      scene: { view: 'unitday', note: 'fct_exp_user_day summed to the user (the randomization unit), then compared across variants; guardrails alongside.' },
    },

    { // 5 — TRADE-OFF / log vs derive
      chapter: 'tradeoff', short: 'Log or derive',
      title: 'Log the variant; don’t derive it',
      body: [
        `Since assignment is a pure hash, it is tempting to skip the logs and <b>derive</b> the variant in SQL: re-run <code>MOD(hash, 100)</code> over every user. It works on the whiteboard and fails in production, because the hash is only one input to the decision.`,
        `A <b>ramp</b> from 10% to 50% moves the bucket cut-off mid-experiment. A <b>QA allowlist</b> forces testers into treatment. <b>Targeting</b> excludes users on old app versions. And the SDK may hash a <code>device_id</code> while the warehouse hashes <code>user_id</code>. Each makes the derived variant disagree with what users actually got.`,
        `So <b>log</b> the decision — <code>assignments</code> with the variant as served, <code>exposures</code> when it rendered — and analyse the log. Keep the derivation as an <b>audit</b>: compute it too, and alert when the two disagree for more than a handful of units.`,
      ],
      callout: { kind: 'warn', text: 'The hash says how a variant would be chosen; the log says what each unit got. Analyse what happened.' },
      aside: [
        { kind: 'practice', text: `Log assignment events with the experiment <b>version</b> (or ramp id) as well as the variant. When the ramp changes, analyse each version separately, or only the period after the last change — units that moved between arms contaminate both.` },
        { kind: 'gotcha', text: `Logged events can be lost too (ad blockers, app crashes before flush). Losses that differ by variant show up as a sample ratio mismatch — the next step.` },
      ],
      metrics: { expUnits: 'as served', expArms: 2, grain: 'unit', anomalies: '4 ways to drift' },
      beats: [
        { say: 'Deriving re-runs the hash over every user in SQL. Logging records what the SDK actually served.', show: ['Derive in SQL', 'Log the decision'], para: 0,
          fx: [{ pulse: 'Derive in SQL' }, { pulse: 'Log the decision', at: 400 }] },
        { say: 'A ramp from 10% to 50% moves the cut-off: the derived arm is wrong for early users.', show: ['#d-ramp'], para: 1,
          fx: [{ cross: '#d-ramp' }] },
        { say: 'Allowlists, targeting and a different hashed id each break the derivation too.', show: ['#d-allow', '#d-target', '#d-id'], para: 1,
          fx: [{ cross: '#d-allow' }, { cross: '#d-target', at: 300 }, { cross: '#d-id', at: 600 }] },
        { say: 'Log the assignment as served and the first exposure, and join on (exp_id, user_id).', show: ['#l-assign', '#l-expose', '#l-join'], para: 2,
          fx: [{ sweep: ['#l-assign', '#l-expose', '#l-join'] }] },
        { say: 'Keep the derivation as an audit: alert when it disagrees with the log.', show: ['#l-audit', '#d-ramp'], para: 2,
          fx: [{ pulse: '#l-audit', tone: 'good' }, { draw: ['#d-ramp', '#l-audit'], tone: 'warn', at: 400 }] },
      ],
      scene: { view: 'logderive', note: 'Deriving the variant in SQL breaks with ramps, allowlists, targeting and id mismatches; log it and audit instead.' },
    },

    { // 6 — NUMBERS / SRM
      chapter: 'numbers', short: 'SRM check',
      title: 'Sample ratio mismatch: check the split first',
      body: [
        `At scale, <code>checkout_v2</code> assigned 400,000 users — 200,180 control, 199,820 treatment, a χ² of 0.32 and p = 0.57: fine. About 1 in 4 reached checkout, and the exposures split <b>49,400 control / 50,600 treatment</b>. To the eye, 49.4% / 50.6% looks balanced.`,
        `It is not. Expected is 50,000 each, so χ² = 600² ÷ 50,000 + 600² ÷ 50,000 = <b>14.4</b>, with one degree of freedom: <b>p ≈ 0.00015</b>. A <span class="term">sample ratio mismatch</span> (SRM) means something added or removed units in one arm — and whatever did it can also create the “effect”. Common thresholds flag SRM at p &lt; 0.001.`,
        `Here assignment is balanced but exposure is not, so the bug lives in the trigger: perhaps treatment’s new page logs an exposure on every reload, or control’s old page loses events on slow devices. Until it is fixed, trust only the ITT comparison.`,
      ],
      callout: { kind: 'warn', text: 'Run the SRM test before looking at any metric. A significant mismatch invalidates the comparison, however good the lift looks.' },
      calc: {
        title: 'Sample ratio mismatch (χ², 1 d.f.)',
        intro: 'Observed units per arm against the designed split.',
        inputs: [
          { id: 'c', label: 'Control units', min: 40000, max: 60000, step: 100, value: 49400, fmt: fmt.int },
          { id: 't', label: 'Treatment units', min: 40000, max: 60000, step: 100, value: 50600, fmt: fmt.int },
          { id: 'share', label: 'Designed treatment share', min: 10, max: 90, step: 5, value: 50, fmt: v => `${v}%` },
        ],
        outputs: [
          { label: 'Expected treatment units', value: v => srm(v).et, fmt: fmt.int },
          { label: 'χ² statistic', value: v => srm(v).chi, fmt: n => fmt.dec(n, 2) },
          { label: 'p-value', value: v => srm(v).p, fmt: fmtP, tone: v => (srm(v).p < 0.001 ? 'bad' : srm(v).p < 0.05 ? 'warn' : 'good') },
        ],
        bars: {
          title: 'Observed vs expected units',
          fmt: fmt.int,
          items: v => { const r = srm(v); return [
            { label: 'Control observed', value: v.c, tone: v.c < r.ec ? 'warn' : null },
            { label: 'Control expected', value: r.ec },
            { label: 'Treatment observed', value: v.t, tone: v.t > r.et ? 'warn' : null },
            { label: 'Treatment expected', value: r.et },
          ]; },
        },
        note: v => {
          const r = srm(v);
          return r.p < 0.001
            ? `χ² = <b>${fmt.dec(r.chi, 1)}</b>, p = <b>${fmtP(r.p)}</b>: a sample ratio mismatch. Find the cause before reading any metric.`
            : `χ² = <b>${fmt.dec(r.chi, 2)}</b>, p = <b>${fmtP(r.p)}</b>: consistent with the designed ${v.share} / ${100 - v.share} split.`;
        },
      },
      aside: [
        { kind: 'practice', text: `In SQL it is one query: <code>SELECT variant, COUNT(*) AS n FROM exposures WHERE exp_id = 'checkout_v2' GROUP BY variant</code>, then χ² = Σ (n − expected)² ÷ expected. Run it per day and per segment (platform, browser) too: an SRM confined to one app version points straight at the bug.` },
        { kind: 'interview', text: `“Your test shows a big win but the split is 50.6 / 49.4 on 100,000 users — ship?” Strong candidates compute or estimate the χ² (≈ 14), call it an SRM, and refuse to read the lift until the cause is found.` },
      ],
      metrics: { expUnits: '100,000', expArms: '50 / 50', grain: 'variant', anomalies: 'SRM' },
      beats: [
        { say: 'Exposed units: 49,400 in control, 50,600 in treatment. It looks balanced.', show: ['#bar-c', '#bar-t', '#lab-bar-c', '#lab-bar-t', '#val-bar-c', '#val-bar-t'], para: 0,
          fx: [{ grow: '#bar-c' }, { grow: '#bar-t', at: 300 }] },
        { say: 'The design says 50,000 each: both arms miss by 600.', show: ['#expected', '#exp-lab', '#val-bar-c', '#val-bar-t'], para: 1,
          fx: [{ pulse: '#expected' }, { tag: ['#val-bar-t', '+600'], tone: 'warn', at: 400 }, { tag: ['#val-bar-c', '−600'], tone: 'warn', at: 600 }] },
        { say: 'χ² = 600² ÷ 50,000, twice: 14.4. With one degree of freedom, p ≈ 0.00015.', show: ['χ² = 2 × 600²', 'p ≈ 0.00015'], para: 1,
          fx: [{ pulse: 'χ² = 2 × 600²' }, { pulse: 'p ≈ 0.00015', tone: 'bad', at: 500 }] },
        { say: 'Assignments are balanced (p = 0.57), so the hash is fine…', show: ['assignments 200,180'], para: 2,
          fx: [{ pulse: 'assignments 200,180', tone: 'good' }] },
        { say: '…and the mismatch comes from exposure logging. Debug the trigger; meanwhile trust ITT only.', show: ['the exposure logging is asymmetric', '#bar-t'], para: 2,
          fx: [{ pulse: 'the exposure logging is asymmetric', tone: 'warn' }, { tag: ['#bar-t', 'extra?'], tone: 'bad', at: 400 }] },
      ],
      scene: { view: 'srm', note: 'Exposures 49,400 / 50,600 against an expected 50,000 / 50,000: χ² 14.4, p ≈ 0.00015.' },
    },

    { // 7 — MYTH / peeking and novelty
      chapter: 'myth', short: 'Misconception',
      title: '“It hit p < 0.05 on day 3 — ship it”',
      myth: {
        wrong: 'Watch the dashboard daily and stop the test the first day it reaches p < 0.05; the early lift is the effect.',
        right: 'Stopping at the first significant peek inflates false positives (about 21% with 14 daily looks at α = 0.05), and early lift often includes novelty that fades.',
        why: 'A p-value is valid for one look at a sample size fixed in advance. Each extra look is another chance for noise to cross the line. And users react to anything new at first, so the first days overstate the lasting effect.',
      },
      body: [
        `Plot the lift by <code>days_since_exposure</code> — a <code>GROUP BY</code> on the per-unit-day table — and a common shape appears: <b>+8%</b> on the first day, falling to about <b>+2%</b> after a week and a half. Users click on what is new. A test stopped on day 3 would have reported several times the lasting effect.`,
        `Stopping early is also a statistics problem. Checking every day and stopping the first time p &lt; 0.05 is <span class="term">peeking</span>: with 14 daily looks the chance of a false “win” on a change that does nothing rises from 5% to about <b>21%</b>. Fix the sample size and duration in advance (whole weeks, to cover weekday cycles), or use a method built for continuous monitoring, such as sequential tests.`,
      ],
      callout: { kind: 'warn', text: 'Decide the duration before you start, run whole weeks, and read the lift by days since exposure before believing it.' },
      aside: [
        { kind: 'interview', text: `“The PM wants to stop as soon as it’s significant” is a classic. A strong answer explains the inflated false-positive rate, offers a sequential method or a fixed horizon, and suggests checking novelty by plotting the effect against days since first exposure — which the unit-day table makes a one-line query.` },
      ],
      metrics: { expUnits: '14 days', expArms: 2, grain: 'days since exposure', anomalies: 'novelty · peeking' },
      beats: [
        { say: 'The myth: the day-3 peek shows p < 0.05, so ship.', show: ['day 3 peek', '#lift-3', '#d-3'], para: 0,
          fx: [{ pulse: '#lift-3' }, { cross: 'day 3 peek', at: 600 }] },
        { say: 'The lift by days since exposure starts at +8%…', show: ['#lift-0', '#lift-1', '#lift-2', '#lift-3', '#lab-8', '#chart-title'], para: 0,
          fx: [{ sweep: ['#lift-0', '#lift-1', '#lift-2', '#lift-3'] }] },
        { say: '…and settles near +2%: early users react to novelty, not lasting value.', show: ['#lift-9', '#lift-10', '#lift-11', '#lift-12', '#lift-13', '#lab-2'], para: 0,
          fx: [{ sweep: ['#lift-9', '#lift-10', '#lift-11', '#lift-12', '#lift-13'] }, { pulse: '#lab-2', tone: 'good', at: 800 }] },
        { say: 'And peeking every day for 14 days makes a false win about 21% likely, not 5%.', show: ['14 daily peeks'], para: 1,
          fx: [{ pulse: '14 daily peeks', tone: 'bad' }] },
      ],
      scene: { view: 'myth', note: 'Lift by days since first exposure: a novelty spike of +8% settling near +2%.' },
    },

    { // 8 — RECAP
      chapter: 'recap', short: 'Summary',
      title: 'Log it, window it, check it',
      body: [
        `Model experiments as <b>config</b> (experiments, variants), <b>logs</b> (assignments as served, first exposures) and <b>outcomes</b> (ordinary metric events). Choose <b>ITT</b> (all assigned, unbiased, diluted) or <b>triggered</b> (exposed only, sensitive, needs symmetric logging), and count outcomes only from first exposure, with a LEFT JOIN that keeps zeros.`,
        `Assign with a <b>salted hash</b> of the unit id, analyse at that same unit, and precompute a per-unit-day table with goal and guardrail metrics. Log the variant rather than deriving it. Run the <b>SRM</b> check before anything else, and fix the duration up front — no peeking, and an eye on novelty.`,
      ],
      callout: { kind: 'insight', text: 'Assignment and exposure are data you log; outcomes are windowed from exposure; the unit you hash is the unit you analyse; the split is checked first.' },
      aside: [
        { kind: 'tryit', text: `Take any feature-flag log you have. Count assigned and exposed units per variant, run the χ² test on both, and compute one metric twice: joined on user only, and joined on user with <code>ts &gt;= first_exposed_at</code>. How different are the answers?` },
      ],
      metrics: { expUnits: 'user_id', expArms: 2, grain: 'exp × user × day', anomalies: 'checked first' },
      beats: [
        { say: 'Assignments and exposures are logged as served.', show: ['assignments', 'exposures'], para: 0,
          fx: [{ pulse: ['assignments', 'exposures'] }] },
        { say: 'Orders join in only from first exposure onward.', show: ['orders', 'fct_exp_user_day', 'ts ≥ exposure'], para: 0,
          fx: [{ fly: ['orders', 'fct_exp_user_day'], kind: 'write' }, { pulse: 'ts ≥ exposure', at: 600 }] },
        { say: 'One row per experiment, user and day, with goal and guardrail metrics.', show: ['fct_exp_user_day'], para: 1,
          fx: [{ sweep: ['fct_exp_user_day.variant', 'fct_exp_user_day.orders · revenue', 'fct_exp_user_day.checkout_errors'] }] },
        { say: 'The scorecard: SRM check first, then the goal metric, then the guardrails.', show: ['scorecard', 'per user'], para: 1,
          fx: [{ fly: ['fct_exp_user_day', 'scorecard'], kind: 'flush', label: 'per user' }, { sweep: ['scorecard.SRM check', 'scorecard.goal metric', 'scorecard.guardrails'], at: 700 }] },
      ],
      scene: { view: 'recap', note: 'assignments + exposures + orders → fct_exp_user_day → scorecard (SRM, goal, guardrails).' },
    },
  ],
};
