/* content/case-payments.js — "Case: Payments Platform", an interview case
   study as DATA. Drawn by db/case-payments-scene.js.

   The classic round: "Design the data model for a Stripe-style payments
   platform, then write SQL for authorization rate per card network per day
   and net volume per merchant."

   One story, amounts in US cents, Monday 2 March 2026 (UTC):
     m_42 Brewly · m_51 Lumen Books · m_77 TixNow (the hot merchant)
     pi_1001 Ada → Brewly $80.00 (Idempotency-Key ord-5531)
       ch_1 visa declined (insufficient_funds), ch_2 visa authorized + captured
     pi_1002 Lumen $45.00  ch_3 mastercard authorized
     pi_1003 Brewly $120.00 ch_4 visa authorized
     pi_1004 Lumen $30.00  ch_5 amex declined, ch_6 amex authorized
     pi_1005 Lumen $20.00  ch_7 mastercard blocked by risk (never sent)
     pi_1006 Brewly $60.00 ch_8 visa authorized (captured 23:58)
   Auth rate: visa 3/4 = 75%, mastercard 1/1 = 100%, amex 1/2 = 50%.
   Fees 2.9% + 30¢: 262 · 378 · 204. re_1 (4 Mar) refunds 2000 of ch_2;
   po_9 (5 Mar) pays Brewly 23156; dp_1 (20 Mar) disputes ch_4: −12000, fee 1500.
   Brewly net volume: by day +26000 / −2000 / −12000; 2 Mar cohort +12000. */

import { fmt } from '../db/learn-cards.js';

const cap = v => 1000 / v.ms;              // commits per second one row can take
const total = v => v.n * cap(v);

export const casePaymentsLesson = {
  id: 'case-payments',
  title: 'Case: Payments Platform',
  group: 'Interview Case Studies',
  summary: 'A full mock of the “design Stripe’s data model” round: clarify scope, separate payment intents from charge attempts, guard the status machine, make requests idempotent, keep a ledger underneath and reconcile it, then model attempts and money movements for analytics and write the two metrics interviewers ask for: authorization rate per network per day and net volume per merchant. Curveballs: a hot merchant at peak, and multi-currency settlement.',
  minutes: 22,
  level: 'advanced',
  metrics: ['pyStage', 'pyModel', 'pyAuth', 'pyNet'],
  legend: [],
  goals: [
    { text: 'Clarify scale, methods, currencies, readers and freshness', step: 0 },
    { text: 'Entities and access patterns: intent vs charge', step: 1 },
    { text: 'OLTP: a guarded status machine and idempotency keys', step: 2 },
    { text: 'The ledger underneath and daily reconciliation', step: 3 },
    { text: 'Analytics: attempt fact, money-movement fact, payment snapshot', step: 4 },
    { text: 'SQL: authorization rate per network per day', step: 5 },
    { text: 'SQL: net volume after refunds and disputes', step: 6 },
    { text: 'Curveball: a hot merchant at peak traffic', step: 7 },
    { text: 'Curveball: multi-currency settlement and new methods', step: 8 },
    { text: 'Follow-up questions', step: 9 },
    { text: 'Rubric: strong vs weak answers', step: 10 },
  ],

  check: {
    q: `On 2 March, Visa saw four attempts for Brewly (ch_1 declined, ch_2, ch_4, ch_8 authorized), belonging to three payment intents that all ended up paid. Risk asks for Visa’s authorization rate; product asks what share of Brewly’s Visa checkouts succeeded. Which pair is right?`,
    answer: 2,
    options: [
      { text: 'Both are 75%: 3 authorized out of 4 attempts.', why: 'That answers risk, not product. Ada’s pi_1001 failed once and then succeeded, so from the customer’s side all three checkouts succeeded. Checkout success is counted per intent.' },
      { text: 'Both are 100%: every intent was paid in the end.', why: 'The network did decline ch_1. Risk and the card networks look at attempts, because each attempt is a decision the issuer made; hiding the decline hides a real authorization problem.' },
      { text: 'Visa authorization 75% (3 of 4 attempts); checkout success 100% (3 of 3 intents).', why: 'Right. The two questions have different units. Authorization rate is per attempt sent to the network; checkout success is per payment intent, which a retry can rescue. Same data, two denominators.' },
      { text: 'Visa authorization 60% (3 of 5 rows, counting the refund); checkout 75%.', why: 'A refund is a later money movement on ch_2, not an authorization attempt. It belongs in fact_balance_txn, and mixing it into the attempt fact breaks both the grain and the metric.' },
    ],
  },

  steps: [
    { // 0 — SETUP: prompt & clarify
      chapter: 'setup', short: 'Clarify',
      title: 'The prompt, and the questions to ask first',
      body: [
        `The interviewer says: <em>“Design the data model for a payments platform like Stripe. Merchants accept card payments from their customers. Then write SQL for the authorization success rate per card network per day, and net volume per merchant after refunds and disputes.”</em> Resist drawing tables. The first five minutes are questions.`,
        `Ask about <b>scale</b> (we agree on ~1,000 payments per second on average and 10× that at peak), <b>methods</b> (cards now, others later), <b>currencies</b> (USD only, for now), <b>readers</b> (merchants see their payments and balance, finance reconciles and pays out, risk ops watches authorization rates), <b>freshness</b> (money must be exact and immediate; analytics can lag up to an hour) and <b>history</b> (every state change is kept for years: auditors and disputes need it).`,
        `Our example data, used in every step: on Monday 2 March 2026, Ada pays the coffee shop <b>Brewly</b> (<code>m_42</code>) $80.00, and five other payments hit Brewly and <b>Lumen Books</b> (<code>m_51</code>). All amounts are integer cents: $80.00 is <code>8000</code>.`,
      ],
      callout: { kind: 'insight', text: 'Every answer you get here becomes a design decision later: scale picks the sharding key, readers pick the facts, “USD only for now” tells you a currency curveball is coming.' },
      aside: [
        { kind: 'interview', text: `The interviewer is probing whether you scope before you build. Say the assumptions out loud and write them in a corner of the board (“cards, USD, ~1k/s avg, 10k/s peak, analytics ≤ 1 h stale”); you will point back at them when the curveballs arrive.` },
        { kind: 'practice', text: `Also ask what is out of scope. Storing card numbers means PCI DSS scope; say you will keep only a token and the last four digits from the card vault, and leave fraud models to another team’s service.` },
      ],
      metrics: { pyStage: 'clarify', pyModel: '—', pyAuth: '?', pyNet: '?' },
      beats: [
        { say: 'The prompt: a Stripe-style data model, then two metrics.', show: ['The prompt'], para: 0,
          fx: [{ pulse: 'The prompt' }] },
        { say: 'Scale first: about 1,000 payments a second, ten times that at peak.', show: ['How many payments, how spiky?', '~1,000/s average, 10,000/s peak'], para: 1,
          fx: [{ fly: ['How many payments, how spiky?', '~1,000/s average, 10,000/s peak'], kind: 'read', label: '?' }] },
        { say: 'Methods and currencies: cards and USD only, for now.', show: ['Which payment methods?', 'cards now, more methods later', 'Which currencies?', 'USD only, for now'], para: 1,
          fx: [{ fly: ['Which payment methods?', 'cards now, more methods later'], kind: 'read' }, { fly: ['Which currencies?', 'USD only, for now'], kind: 'read', at: 400 }, { tag: ['USD only, for now', 'curveball later'], tone: 'warn', at: 1000 }] },
        { say: 'Readers and freshness: money exact now, analytics within the hour.', show: ['Who reads the data, and why?', 'merchants · finance · risk ops', 'How fresh must it be?', 'money: exact, now · analytics: < 1 h'], para: 1,
          fx: [{ fly: ['Who reads the data, and why?', 'merchants · finance · risk ops'], kind: 'read' }, { fly: ['How fresh must it be?', 'money: exact, now · analytics: < 1 h'], kind: 'read', at: 400 }] },
        { say: 'History: every state change kept for years.', show: ['How much history?', 'every state change, kept for years'], para: 1,
          fx: [{ fly: ['How much history?', 'every state change, kept for years'], kind: 'read' }, { pulse: 'Agreed assumptions', at: 700 }] },
        { say: 'The example: Ada pays Brewly $80.00 on 2 March. Amounts are cents.', show: ['Merchants: m_42 Brewly'], para: 2,
          fx: [{ pulse: 'Merchants: m_42 Brewly' }] },
      ],
      scene: { view: 'prompt', note: 'Scope first: cards, USD, ~1k/s average and 10k/s peak, money exact now, analytics within the hour, full history.' },
    },

    { // 1 — SETUP: entities & access patterns
      chapter: 'setup', short: 'Entities',
      title: 'Entities and access patterns: an intent is not a charge',
      body: [
        `The nouns: <b>merchants</b>, their <b>customers</b>, <b>payment_intents</b> (what the customer owes: “Ada owes Brewly $80.00 for order 5531”), <b>charges</b> (one attempt to move that money through a card network), <b>refunds</b> and <b>disputes</b> (both hang off the charge that actually moved money) and <b>payouts</b> (money sent from a merchant’s balance to its bank).`,
        `The key relationship is <b>intent 1 → many charges</b>. Ada’s first attempt <code>ch_1</code> is declined for insufficient funds; she retries and <code>ch_2</code> is authorized. One payment, two attempts. A charge has many partial refunds and at most one dispute; a merchant has many payouts.`,
        `Then name the access patterns, because they drive keys and indexes. <b>Write</b>: create and confirm an intent, safely retried. <b>Read</b>: an intent by id; a merchant’s payments newest first. <b>Batch</b>: a merchant’s balance and payout; matching the processor’s settlement file by reference.`,
      ],
      callout: { kind: 'tip', text: 'Separate the customer’s obligation (intent) from each attempt to fulfil it (charge). Most of the metrics questions later depend on that split.' },
      aside: [
        { kind: 'interview', text: `Interviewers listen for the intent/attempt split. Candidates who draw a single <code>payments</code> table with a status get stuck when asked “the first try was declined and the second succeeded: how many rows, and what is the auth rate?”.` },
        { kind: 'gotcha', text: `Customers usually belong to a merchant (Ada at Brewly and Ada at Lumen are two customer records), because each merchant owns its customer data. A platform-wide person is a separate, deliberate entity-resolution problem.` },
      ],
      metrics: { pyStage: 'entities', pyModel: '7 entities', pyAuth: '?', pyNet: '?' },
      beats: [
        { say: 'Merchants and their customers.', show: ['merchants', 'customers'], para: 0,
          fx: [{ sweep: ['merchants', 'customers'] }] },
        { say: 'A payment intent is what Ada owes Brewly: pi_1001, $80.00.', show: ['merchants', 'customers', 'payment_intents'], para: 0,
          fx: [{ fly: ['merchants.id', 'payment_intents.merchant_id'], kind: 'read', label: 'm_42' }, { fly: ['customers.id', 'payment_intents.customer_id'], kind: 'read', label: 'cus_ada', at: 400 }] },
        { say: 'One intent, many charge attempts: ch_1 declined, ch_2 authorized.', show: ['payment_intents', 'charges'], para: 1,
          fx: [{ fly: ['payment_intents.id', 'charges.intent_id'], kind: 'write', label: 'pi_1001' }, { tag: ['charges', '1 → many'], tone: 'info', at: 800 }] },
        { say: 'Refunds and disputes hang off the charge that moved money; payouts off the merchant.', show: ['charges', 'refunds', 'disputes', 'payouts', 'merchants'], para: 1,
          fx: [{ draw: ['charges', 'refunds'] }, { draw: ['charges', 'disputes'], at: 300 }, { draw: ['merchants', 'payouts'], at: 600 }] },
        { say: 'Access patterns: an idempotent write, two reads, two batch jobs.', show: ['write: create intent (idempotent)', 'read: intent by id · merchant’s list by time', 'batch: balance and payout per merchant', 'batch: match processor file by ref'], para: 2,
          fx: [{ sweep: ['write: create intent (idempotent)', 'read: intent by id · merchant’s list by time', 'batch: balance and payout per merchant', 'batch: match processor file by ref'] }] },
      ],
      scene: { view: 'entities', note: 'merchants, customers, payment_intents 1 → many charges, refunds and disputes per charge, payouts per merchant.' },
    },

    { // 2 — SOLUTION: OLTP schema
      chapter: 'solution', short: 'OLTP',
      title: 'OLTP schema: a guarded status machine and idempotency keys',
      body: [
        `<code>payment_intents(id, merchant_id, customer_id, amount bigint, currency, status, version, created_at)</code> carries a <span class="term">state machine</span>: <code>requires_payment_method → processing → requires_capture → succeeded</code>, a decline returns it to <code>requires_payment_method</code>, and any open state may go to <code>canceled</code>. <code>charges(id, intent_id, network, outcome, decline_code, processor_ref UNIQUE, amount)</code> records each attempt, and <code>refunds(id, charge_id, amount)</code> each partial refund.`,
        `Enforce the machine in the write itself, not in application ifs:<br><code>UPDATE payment_intents</code><br><code>&nbsp;SET status = 'succeeded',</code><br><code>&nbsp;&nbsp;version = version + 1</code><br><code>WHERE id = 'pi_1001'</code><br><code>&nbsp;AND status = 'requires_capture';</code><br>Zero rows updated means the move was illegal or another request got there first, so two concurrent captures cannot both win. Every transition is also appended to <code>payment_intent_events(intent_id, seq, from_status, to_status, at)</code>: that is the history we promised to keep.`,
        `Brewly’s server sends <code>Idempotency-Key: ord-5531</code> when creating Ada’s intent. <code>idempotency_keys</code> has the primary key <b>(merchant_id, key)</b> (two merchants may both use <code>order-1</code>), a hash of the request and the stored response. A retry with the same key and body returns the stored response; the same key with a different body is rejected.`,
      ],
      callout: { kind: 'insight', text: 'Two constraints do most of the work: the status guard in the WHERE clause, and the (merchant_id, key) primary key. Both turn races into “0 rows” instead of double charges.' },
      aside: [
        { kind: 'interview', text: `Say why <code>processor_ref</code> is UNIQUE: the processor’s webhook for a capture may arrive twice, and reconciliation joins on it. Then name the indexes that serve the access patterns: PK on <code>id</code>, <code>(merchant_id, created_at DESC)</code> for the merchant’s list, <code>(intent_id)</code> on charges.` },
        { kind: 'practice', text: `Write the idempotency row in the same transaction as the intent, and keep keys at least as long as clients retry (Stripe documents 24 hours). The ledger behind it is covered in the Money &amp; Ledgers lesson; here the key lives at the API edge, per merchant.` },
      ],
      changes: ['+ payment_intents(… status, version)', '+ charges(… outcome, processor_ref UNIQUE)', '+ idempotency_keys PK (merchant_id, key)', '+ refunds(id, charge_id, amount)', '+ payment_intent_events (history)'],
      metrics: { pyStage: 'OLTP', pyModel: '9 tables', pyAuth: '?', pyNet: '?' },
      beats: [
        { say: 'payment_intents carries a status and a version.', show: ['payment_intents'], para: 0,
          fx: [{ pulse: 'payment_intents.status' }, { tag: ['payment_intents.status', 'state machine'], tone: 'info', at: 400 }] },
        { say: 'The status moves only along the arrows, from requires_payment_method to succeeded.', show: ['requires_payment_method', 'processing', 'requires_capture', 'succeeded'], para: 0,
          fx: [{ sweep: ['requires_payment_method', 'processing', 'requires_capture', 'succeeded'] }] },
        { say: 'Ada’s ch_1 is declined: the intent goes back to requires_payment_method.', show: ['charges', 'declined → back to requires_payment_method', 'requires_payment_method'], para: 0,
          fx: [{ pulse: 'charges.decline_code', tone: 'bad' }, { fly: ['declined → back to requires_payment_method', 'requires_payment_method'], kind: 'bad', label: 'ch_1', at: 400 }] },
        { say: 'The guarded UPDATE: only a row still in requires_capture can become succeeded.', show: ['UPDATE … SET status = ’succeeded’', 'requires_capture', 'succeeded', 'payment_intents'], para: 1,
          fx: [{ lock: 'UPDATE … SET status = ’succeeded’', label: '1 row or 0' }, { fly: ['requires_capture', 'succeeded'], kind: 'write', label: 'ch_2', at: 500 }] },
        { say: 'Idempotency keys: primary key (merchant_id, key), with the request hash and response.', show: ['idempotency_keys'], para: 2,
          fx: [{ sweep: ['idempotency_keys.merchant_id', 'idempotency_keys.key'] }, { tag: ['idempotency_keys', 'ord-5531'], tone: 'info', at: 700 }] },
        { say: 'Charges point at their intent; refunds point at the charge they return.', show: ['payment_intents', 'charges', 'refunds'], para: 0,
          fx: [{ draw: ['payment_intents', 'charges'] }, { draw: ['charges', 'refunds'], at: 400 }, { pulse: 'charges.processor_ref', at: 800 }] },
      ],
      scene: { view: 'oltp', note: 'payment_intents with a guarded status machine, charges per attempt, idempotency_keys per merchant, refunds per charge.' },
    },

    { // 3 — TECHNIQUE: ledger + reconciliation
      chapter: 'technique', short: 'Ledger',
      title: 'The ledger underneath, and daily reconciliation',
      body: [
        `The tables above describe <em>payments</em>; the money itself lives in a double-entry ledger (accounts, journal entries, postings that sum to zero — see the Money &amp; Ledgers lesson, we won’t re-teach it). Each money event posts one entry. Capture of <code>ch_2</code> is E1: <code>ext:card −8000</code>, <code>merchant:m_42 +7738</code>, <code>fees:usd +262</code> (2.9% of 8000 is 232, plus 30). Ada’s partial refund <code>re_1</code> on 4 March is E2: <code>merchant:m_42 −2000</code>, <code>ext:card +2000</code>.`,
        `Brewly’s balance is the sum of its postings. Captures net of fees, 7738 + 11622 + 5796 = 25156, minus the refund, is <b>23156</b>, paid out as <code>po_9</code> on 5 March in one more balanced entry. Disputes and dispute fees post the same way when they arrive.`,
        `Every morning, finance <span class="term">reconciles</span> the ledger with the processor’s settlement file: a <code>FULL OUTER JOIN</code> on <code>processor_ref</code>. For 2 March our captures total 33500 across five charges; the file has four rows totalling 27500. Four match. <code>ch_8</code> is ours-only: captured at 23:58, after the processor’s cut-off, so it is expected in the 3 March file. Rows that are <em>theirs-only</em> are the dangerous kind: the processor moved money we think failed, usually after a timeout.`,
      ],
      callout: { kind: 'tip', text: 'Payments tables say what happened to a payment; the ledger says where the money is. Reconciliation proves the two agree with the outside world.' },
      aside: [
        { kind: 'practice', text: `Model reconciliation as data: <code>recon_matches(processor_ref, ledger_entry_id, file_row_id, status)</code> with statuses <code>matched</code>, <code>amount_mismatch</code>, <code>ours_only</code>, <code>theirs_only</code>. Ours-only rows that stay unmatched after the next file become tickets.` },
        { kind: 'interview', text: `When asked “how do you know the numbers are right?”, the strong answer is the zero-sum ledger invariant plus a daily external reconciliation, with timing differences (cut-offs) separated from true breaks.` },
      ],
      changes: ['+ ledger: accounts, journal_entries, postings (see Money & Ledgers)', '+ E1 capture ch_2, E2 refund re_1, payout po_9', '+ daily reconciliation on processor_ref'],
      metrics: { pyStage: 'ledger', pyModel: '9 tables + ledger', pyAuth: '?', pyNet: '?' },
      beats: [
        { say: 'Capturing ch_2 posts E1: 8000 in from cards, 7738 to Brewly, 262 in fees.', show: ['postings · Brewly', 'E1 capture ch_2: −8000 + 7738 + 262 = 0'], para: 0,
          fx: [{ fly: ['postings · Brewly.E1 · ext:card', 'postings · Brewly.E1 · merchant:m_42'], kind: 'write', label: '7738', side: 'right' }, { fly: ['postings · Brewly.E1 · ext:card', 'postings · Brewly.E1 · fees:usd'], kind: 'write', label: '262', side: 'right', at: 400 }, { pulse: 'E1 capture ch_2: −8000 + 7738 + 262 = 0', tone: 'good', at: 1000 }] },
        { say: 'The 4 March refund is E2: 2000 back from Brewly to the card.', show: ['postings · Brewly', 'E2 refund re_1 (4 Mar): −2000 + 2000 = 0'], para: 0,
          fx: [{ fly: ['postings · Brewly.E2 · merchant:m_42', 'postings · Brewly.E2 · ext:card'], kind: 'write', label: '2000', side: 'right' }, { pulse: 'E2 refund re_1 (4 Mar): −2000 + 2000 = 0', tone: 'good', at: 800 }] },
        { say: 'Brewly’s balance, 25156 net of fees minus 2000, is paid out as po_9: 23156.', show: ['po_9 payout (5 Mar): merchant:m_42 → bank 23156'], para: 1,
          fx: [{ pulse: 'po_9 payout (5 Mar): merchant:m_42 → bank 23156', tone: 'good' }] },
        { say: 'Reconciliation: our five captures against the processor’s four rows, joined on the reference.', show: ['our captures · 2 Mar', 'processor file · 2 Mar'], para: 2,
          fx: [{ fly: ['our captures · 2 Mar.ch_2', 'processor file · 2 Mar.ref ch_2'], kind: 'read', stay: false }, { fly: ['our captures · 2 Mar.ch_4', 'processor file · 2 Mar.ref ch_4'], kind: 'read', stay: false, at: 400 }, { pulse: 'matched: 4', tone: 'good', at: 900 }] },
        { say: 'ch_8 is ours only: captured at 23:58, after the cut-off. A timing difference, not a break.', show: ['our captures · 2 Mar', 'ours only: ch_8 (23:58, after cut-off)', 'Σ 33500 vs 27500: Δ 6000'], para: 2,
          fx: [{ pulse: 'our captures · 2 Mar.ch_8', tone: 'warn' }, { tag: ['our captures · 2 Mar.ch_8', 'next file'], tone: 'warn', at: 300 }, { pulse: 'Σ 33500 vs 27500: Δ 6000', at: 800 }] },
        { say: 'Theirs-only rows would be the real alarm: money moved that we think failed.', show: ['theirs only: 0'], para: 2,
          fx: [{ pulse: 'theirs only: 0', tone: 'bad' }] },
      ],
      scene: { view: 'ledger', note: 'Capture and refund as balanced entries; the 2 March reconciliation: 4 matched, ch_8 in the next file.' },
    },

    { // 4 — SOLUTION: analytics model
      chapter: 'solution', short: 'Analytics',
      title: 'Analytics model: two transaction facts and a snapshot',
      body: [
        `Declare grains first. <b>fact_charge_attempt</b>: one row per authorization attempt, a <span class="term">transaction fact</span> with <code>outcome</code> (authorized / declined / blocked), amount, <code>attempted_at</code> and keys to merchant, network, decline reason and date. <code>charge_id</code> stays on the row as a degenerate dimension. <b>fact_balance_txn</b>: one row per money movement (capture, refund, dispute, fee, payout), signed amounts and a merchant key, loaded from the ledger, with the original <code>charge_date</code> kept alongside the movement’s own <code>occurred_at</code>.`,
        `<b>fact_payment</b> is an <span class="term">accumulating snapshot</span>: one row per intent with milestone timestamps (created, first attempt, authorized, captured, first refund, disputed, paid out), updated as the payment advances. It answers “how long from authorization to payout?” without self-joins.`,
        `Dimensions: <code>dim_merchant</code> as <b>SCD type 2</b> on <code>pricing_plan</code> and risk tier (fees must be explained with the plan in force that day), <code>dim_network</code>, <code>dim_decline</code> (code, soft or hard), <code>dim_date</code>. Partition the facts by UTC date of the event and cluster by merchant, so a merchant’s month scans a handful of blocks.`,
      ],
      callout: { kind: 'insight', text: 'Attempts and money movements are different processes with different grains. Putting refunds into the attempt fact (or attempts into the money fact) is how auth rates and volumes both go wrong.' },
      aside: [
        { kind: 'interview', text: `Name each fact type out loud: “transaction fact at attempt grain, transaction fact at money-movement grain, accumulating snapshot per intent”. Then say which questions each answers. That vocabulary is what a data-modeling interviewer is scoring here (see the Fact Table Types lesson).` },
        { kind: 'gotcha', text: `Don’t build <code>fact_balance_txn</code> from the payments tables: build it from ledger postings, so analytics volume ties out to the money that actually moved and to the reconciliation.` },
      ],
      changes: ['+ fact_charge_attempt (grain: attempt)', '+ fact_balance_txn (grain: money movement)', '+ fact_payment (accumulating snapshot)', '+ dim_merchant SCD 2 · dim_network · dim_decline · dim_date'],
      metrics: { pyStage: 'analytics', pyModel: '3 facts · 4 dims', pyAuth: '?', pyNet: '?' },
      beats: [
        { say: 'The attempt fact: one row per authorization attempt.', show: ['fact_charge_attempt', 'grain: one row per authorization attempt'], para: 0,
          fx: [{ pulse: 'fact_charge_attempt' }, { pulse: 'grain: one row per authorization attempt', at: 400 }, { pulse: 'fact_charge_attempt.outcome', at: 800 }] },
        { say: 'Its keys point at merchant, date, network and decline reason.', show: ['fact_charge_attempt', 'dim_merchant', 'dim_date', 'dim_network', 'dim_decline'], para: 0,
          fx: [{ draw: ['dim_merchant', 'fact_charge_attempt'] }, { draw: ['dim_date', 'fact_charge_attempt'], at: 250 }, { draw: ['dim_network', 'fact_charge_attempt'], at: 500 }, { draw: ['dim_decline', 'fact_charge_attempt'], at: 750 }] },
        { say: 'Money movements get their own fact, loaded from the ledger, with the original charge date.', show: ['fact_balance_txn'], para: 0,
          fx: [{ sweep: ['fact_balance_txn.type', 'fact_balance_txn.amount', 'fact_balance_txn.charge_date'] }] },
        { say: 'fact_payment: one row per intent, its milestones filled in as it advances.', show: ['fact_payment: accumulating'], para: 1,
          fx: [{ pulse: 'fact_payment: accumulating' }] },
        { say: 'dim_merchant keeps pricing-plan history as SCD type 2.', show: ['dim_merchant'], para: 2,
          fx: [{ pulse: 'dim_merchant.pricing_plan' }, { sweep: ['dim_merchant.valid_from', 'dim_merchant.valid_to'], at: 400 }] },
        { say: 'Partition by event date, cluster by merchant.', show: ['partition DATE(attempted_at) · cluster merchant', 'fact_charge_attempt'], para: 2,
          fx: [{ pulse: 'fact_charge_attempt.attempted_at' }, { pulse: 'partition DATE(attempted_at) · cluster merchant', at: 400 }] },
      ],
      scene: { view: 'star', note: 'fact_charge_attempt and fact_balance_txn (transaction facts), fact_payment (accumulating), dimensions shared.' },
    },

    { // 5 — TECHNIQUE: metric SQL #1 auth rate
      chapter: 'technique', short: 'Auth rate',
      title: 'Metric 1: authorization rate per network per day',
      body: [
        `Define it before writing it: <b>authorized attempts ÷ attempts the network decided on</b>, per card network, per UTC day. Attempts blocked by our own risk engine never reached the network, so they are in neither number. On 2 March: Visa 3 of 4 (75%), Mastercard 1 of 1 (100%), Amex 1 of 2 (50%).`,
        `<code>SELECT DATE(f.attempted_at) AS day,</code><br><code>&nbsp;n.name AS network,</code><br><code>&nbsp;COUNTIF(f.outcome = 'authorized')</code><br><code>&nbsp;&nbsp;AS approved,</code><br><code>&nbsp;COUNTIF(f.outcome IN</code><br><code>&nbsp;&nbsp;('authorized', 'declined')) AS sent,</code><br><code>&nbsp;SAFE_DIVIDE(</code><br><code>&nbsp;&nbsp;COUNTIF(f.outcome = 'authorized'),</code><br><code>&nbsp;&nbsp;COUNTIF(f.outcome IN</code><br><code>&nbsp;&nbsp;&nbsp;('authorized', 'declined')))</code><br><code>&nbsp;&nbsp;AS auth_rate</code><br><code>FROM fact_charge_attempt f</code><br><code>JOIN dim_network n USING (network_key)</code><br><code>WHERE f.attempted_at &gt;= '2026-03-02'</code><br><code>&nbsp;AND f.attempted_at &lt; '2026-03-03'</code><br><code>GROUP BY day, network;</code>`,
        `The traps. Count <code>blocked</code> as sent and Mastercard falls to 1 of 2, 50%: a “network problem” that is really our risk rule. Count per intent and Amex is 1 of 1, 100%: right for checkout success, wrong for the network. And retries matter: <code>ch_1 → ch_2</code> is one payment but two network decisions, so a merchant that hammers retries on hard declines drags its own rate down.`,
      ],
      callout: { kind: 'warn', text: 'Denominator first: per attempt or per intent, and which outcomes count as “sent”. The SQL is easy once that sentence is written down.' },
      aside: [
        { kind: 'interview', text: `Interviewers push on the denominator (“what about fraud blocks? retries? 3-D Secure challenges abandoned by the customer?”) and on the day boundary. Say UTC for network operations and the merchant’s time zone for merchant dashboards, and filter on the partition column so the query prunes.` },
        { kind: 'gotcha', text: `<code>SAFE_DIVIDE</code> (BigQuery) returns NULL instead of failing when a network had no sent attempts that day; in Postgres write <code>approved::numeric / NULLIF(sent, 0)</code>. Integer division (<code>3 / 4 = 0</code> in Postgres) is the other classic slip.` },
      ],
      metrics: { pyStage: 'metric 1', pyModel: 'fact_charge_attempt', pyAuth: '75%', pyNet: '?' },
      beats: [
        { say: 'Eight attempts on 2 March, one row each.', show: ['fact_charge_attempt · 2 Mar'], para: 0,
          fx: [{ sweep: ['fact_charge_attempt · 2 Mar.ch_1 · visa', 'fact_charge_attempt · 2 Mar.ch_2 · visa', 'fact_charge_attempt · 2 Mar.ch_4 · visa', 'fact_charge_attempt · 2 Mar.ch_8 · visa'] }] },
        { say: 'Visa: three authorized out of four decided. 75%.', show: ['fact_charge_attempt · 2 Mar', 'auth_rate · 2 Mar'], para: 0,
          fx: [{ fly: ['fact_charge_attempt · 2 Mar.ch_1 · visa', 'auth_rate · 2 Mar.visa'], kind: 'read', label: '3 / 4' }, { pulse: 'auth_rate · 2 Mar.visa', tone: 'good', at: 900 }] },
        { say: 'Mastercard: ch_7 was blocked by risk and never sent, so it is out. 1 of 1.', show: ['fact_charge_attempt · 2 Mar', 'auth_rate · 2 Mar'], para: 0,
          fx: [{ cross: 'fact_charge_attempt · 2 Mar.ch_7 · mastercard' }, { fly: ['fact_charge_attempt · 2 Mar.ch_3 · mastercard', 'auth_rate · 2 Mar.mastercard'], kind: 'read', label: '1 / 1', at: 500 }] },
        { say: 'Amex: ch_5 declined, ch_6 authorized. 1 of 2, 50%.', show: ['fact_charge_attempt · 2 Mar', 'auth_rate · 2 Mar'], para: 0,
          fx: [{ fly: ['fact_charge_attempt · 2 Mar.ch_5 · amex', 'auth_rate · 2 Mar.amex'], kind: 'read', label: '1 / 2' }] },
        { say: 'Trap: counting blocked attempts as sent makes Mastercard look like 50%.', show: ['blocked counted as sent: mastercard 1 / 2 = 50%'], para: 2,
          fx: [{ pulse: 'blocked counted as sent: mastercard 1 / 2 = 50%', tone: 'bad' }] },
        { say: 'Per intent, Amex is 100%: right for checkouts, wrong for the network. Retries are two decisions.', show: ['per intent instead: amex 1 / 1 = 100%', 'ch_1 → ch_2: one intent, two attempts'], para: 2,
          fx: [{ pulse: 'per intent instead: amex 1 / 1 = 100%', tone: 'warn' }, { pulse: 'ch_1 → ch_2: one intent, two attempts', at: 500 }] },
      ],
      scene: { view: 'authsql', note: 'Auth rate 2 March: Visa 3/4 = 75%, Mastercard 1/1 = 100% (ch_7 blocked, not sent), Amex 1/2 = 50%.' },
      task: { kind: 'sql', title: 'Authorization rate per network, 2 March',
        prompt: `<code>fact_charge_attempt</code> has one row per authorization attempt, with an <code>outcome</code> of <code>authorized</code>, <code>declined</code> (by the card network) or <code>blocked</code> (by our own risk engine, never sent). Auth rate = authorized attempts ÷ attempts the network decided on, <b>per attempt</b> (not per payment intent). For the UTC day <b>2 March 2026</b> (<code>attempted_at</code> is UTC text), return one row per network, columns <code>network</code> (the name), <code>approved</code>, <code>sent</code> and <code>auth_rate</code> (a fraction), ordered by <code>network</code>. Queries run on SQLite in your browser (SQLite dialect).`,
        setup: `CREATE TABLE dim_network (network_key INTEGER PRIMARY KEY, name TEXT);
INSERT INTO dim_network VALUES (1, 'visa'), (2, 'mastercard'), (3, 'amex');
CREATE TABLE fact_charge_attempt (charge_id TEXT, payment_intent_id TEXT, merchant_key INTEGER, network_key INTEGER,
  outcome TEXT, amount INTEGER, attempted_at TEXT);
INSERT INTO fact_charge_attempt VALUES
 ('ch_0',  'pi_0999', 3, 2, 'declined',   4000, '2026-03-01 23:50:00'),
 ('ch_1',  'pi_1001', 1, 1, 'declined',   8000, '2026-03-02 09:14:00'),
 ('ch_2',  'pi_1001', 1, 1, 'authorized', 8000, '2026-03-02 09:15:30'),
 ('ch_3',  'pi_1002', 2, 2, 'authorized', 4500, '2026-03-02 10:02:00'),
 ('ch_4',  'pi_1003', 1, 1, 'authorized', 12000, '2026-03-02 11:40:00'),
 ('ch_5',  'pi_1004', 2, 3, 'declined',   3000, '2026-03-02 13:05:00'),
 ('ch_6',  'pi_1004', 2, 3, 'authorized', 3000, '2026-03-02 13:07:00'),
 ('ch_7',  'pi_1005', 2, 2, 'blocked',    2000, '2026-03-02 15:30:00'),
 ('ch_8',  'pi_1006', 1, 1, 'authorized', 6000, '2026-03-02 23:57:00'),
 ('ch_10', 'pi_1007', 3, 1, 'declined',   5000, '2026-03-03 00:04:00');`,
        tables: ['fact_charge_attempt', 'dim_network'],
        starter: `SELECT n.name AS network,
  COUNT(*) AS approved,
  COUNT(*) AS sent,
  NULL AS auth_rate
FROM fact_charge_attempt f
JOIN dim_network n ON n.network_key = f.network_key
GROUP BY n.name
ORDER BY n.name;`,
        solution: `SELECT n.name AS network,
  SUM(f.outcome = 'authorized') AS approved,
  SUM(f.outcome IN ('authorized', 'declined')) AS sent,
  1.0 * SUM(f.outcome = 'authorized')
    / NULLIF(SUM(f.outcome IN ('authorized', 'declined')), 0) AS auth_rate
FROM fact_charge_attempt f
JOIN dim_network n ON n.network_key = f.network_key
WHERE f.attempted_at >= '2026-03-02'
  AND f.attempted_at < '2026-03-03'
GROUP BY n.name
ORDER BY n.name;`,
        ordered: true,
        hints: [
          'A half-open range keeps the day exact: <code>attempted_at &gt;= \'2026-03-02\' AND attempted_at &lt; \'2026-03-03\'</code>. ch_0 and ch_10 sit just either side of it.',
          '“Sent” means the network decided: <code>outcome IN (\'authorized\', \'declined\')</code>. ch_7 was blocked by our risk rule and never reached Mastercard.',
          'Count attempts, not intents: ch_1 and ch_2 are one Visa payment but two network decisions. Multiply by <code>1.0</code> before dividing.',
        ],
        explain: `Amex 1 of 2 (0.5), Mastercard 1 of 1 (1.0), Visa 3 of 4 (0.75). Counting ch_7 as sent drops Mastercard to 0.5, an outage that is really our risk rule. Per intent, Amex and Visa both read 1.0, which is checkout success, not the network’s approval rate. Integer division gives 0 for Visa and Amex, and including ch_10 (00:04 on 3 March) gives Visa 3 of 5.` },
    },

    { // 6 — TECHNIQUE: metric SQL #2 net volume
      chapter: 'technique', short: 'Net volume',
      title: 'Metric 2: net volume after refunds and disputes',
      body: [
        `<b>Net volume = captures − refunds − disputes</b>, in cents, per merchant per day. Fees and dispute fees are costs, not volume, and are excluded. The question hiding in “per day” is <em>which</em> day: the day each movement happened, or the day of the payment it belongs to?`,
        `By activity day:<br><code>SELECT m.merchant_id,</code><br><code>&nbsp;DATE(t.occurred_at) AS day,</code><br><code>&nbsp;SUM(t.amount) AS net_volume</code><br><code>FROM fact_balance_txn t</code><br><code>JOIN dim_merchant m USING (merchant_key)</code><br><code>WHERE t.type IN</code><br><code>&nbsp;('capture', 'refund', 'dispute')</code><br><code>GROUP BY 1, 2;</code><br>Brewly: 2 Mar <b>+26000</b>, 4 Mar −2000, 20 Mar −12000. Lumen: 2 Mar +7500. Swap <code>DATE(t.occurred_at)</code> for <code>t.charge_date</code> and you get the payment-day view: Brewly’s 2 March payments are worth 26000 − 2000 − 12000 = <b>12000</b>, $120.00.`,
        `Both are legitimate; they answer different questions. The activity view matches cash and the ledger, and a closed day never changes. The payment-day view tells you what a day’s sales were really worth, but it keeps moving for months, because disputes can arrive long after the sale (often up to 120 days for cards). Label which one a dashboard shows.`,
      ],
      callout: { kind: 'tip', text: 'For any “net” metric, say which date the adjustments land on. Activity date for finance; original payment date for product and merchant quality.' },
      aside: [
        { kind: 'interview', text: `A strong candidate asks “net of what?” (refunds, disputes, fees?) and “which date do refunds land on?” before writing SQL. A follow-up is often “the merchant wins the dispute”: post a <code>dispute_reversal</code> of +12000 on its own date; never edit the old row.` },
        { kind: 'gotcha', text: `Summing <code>charges.amount</code> for succeeded charges and subtracting <code>refunds.amount</code> joined on <code>charge_id</code> fans out when a charge has two partial refunds: the charge amount is counted twice. Movements in one signed fact avoid the join entirely.` },
      ],
      metrics: { pyStage: 'metric 2', pyModel: 'fact_balance_txn', pyAuth: '75%', pyNet: '$260 / $120' },
      beats: [
        { say: 'Brewly’s movements: three captures on 2 March, a refund, a dispute and a dispute fee.', show: ['fact_balance_txn · Brewly'], para: 0,
          fx: [{ sweep: ['fact_balance_txn · Brewly.ch_2 · capture · 2 Mar', 'fact_balance_txn · Brewly.ch_4 · capture · 2 Mar', 'fact_balance_txn · Brewly.ch_8 · capture · 2 Mar', 'fact_balance_txn · Brewly.re_1 · refund · 4 Mar', 'fact_balance_txn · Brewly.dp_1 · dispute · 20 Mar'] }] },
        { say: 'Net = captures − refunds − disputes. The dispute fee is a cost, so it is left out.', show: ['net = captures − refunds − disputes', 'dispute fee is a fee, not volume', 'fact_balance_txn · Brewly'], para: 0,
          fx: [{ pulse: 'net = captures − refunds − disputes' }, { cross: 'fact_balance_txn · Brewly.dp_1 · dispute_fee · 20 Mar', at: 500 }] },
        { say: 'By activity day: +26000 on 2 March, −2000 on 4 March, −12000 on 20 March.', show: ['fact_balance_txn · Brewly', 'by activity day'], para: 1,
          fx: [{ fly: ['fact_balance_txn · Brewly.ch_4 · capture · 2 Mar', 'by activity day.2 Mar'], kind: 'read', label: '26000' }, { fly: ['fact_balance_txn · Brewly.re_1 · refund · 4 Mar', 'by activity day.4 Mar'], kind: 'read', label: '−2000', at: 400 }, { fly: ['fact_balance_txn · Brewly.dp_1 · dispute · 20 Mar', 'by activity day.20 Mar'], kind: 'read', label: '−12000', at: 800 }] },
        { say: 'By payment day, everything lands on 2 March: 26000 − 2000 − 12000 = 12000.', show: ['fact_balance_txn · Brewly', 'by payment day'], para: 1,
          fx: [{ fly: ['fact_balance_txn · Brewly.dp_1 · dispute · 20 Mar', 'by payment day.2 Mar cohort'], kind: 'read', label: '−12000', side: 'up' }, { tag: ['by payment day.2 Mar cohort', '$120.00'], tone: 'good', at: 900 }] },
        { say: 'Activity days never change; the payment-day view moves for months as disputes arrive.', show: ['activity view: past days never change', 'payment-day view: moves for months (disputes)'], para: 2,
          fx: [{ pulse: 'activity view: past days never change', tone: 'good' }, { pulse: 'payment-day view: moves for months (disputes)', tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'netsql', note: 'Brewly net volume: by activity day +26000 / −2000 / −12000; 2 March payments worth 12000 after refund and dispute.' },
      task: { kind: 'sql', title: 'Net volume per merchant per activity day',
        prompt: `<code>fact_balance_txn</code> has one signed row per money movement in cents: <code>capture</code>, <code>refund</code>, <code>dispute</code>, <code>fee</code>, <code>dispute_fee</code> and <code>payout</code>. Net volume = captures − refunds − disputes; fees, dispute fees and payouts are <b>not</b> volume. <code>dim_merchant</code> is SCD type 2, so one merchant can have several <code>merchant_key</code>s. Return one row per merchant per <b>activity day</b> (the UTC date of <code>occurred_at</code>) with any volume movement, columns <code>merchant_id</code>, <code>day</code> and <code>net_volume</code>, ordered by <code>merchant_id</code>, <code>day</code>.`,
        setup: `CREATE TABLE dim_merchant (merchant_key INTEGER PRIMARY KEY, merchant_id TEXT, name TEXT, pricing_plan TEXT,
  valid_from TEXT, valid_to TEXT);
INSERT INTO dim_merchant VALUES
 (1, 'm_42', 'Brewly',      'standard', '2025-06-01', '2026-03-10'),
 (2, 'm_51', 'Lumen Books', 'standard', '2025-01-15', '9999-12-31'),
 (3, 'm_77', 'TixNow',      'volume',   '2025-09-01', '9999-12-31'),
 (4, 'm_42', 'Brewly',      'volume',   '2026-03-10', '9999-12-31');
CREATE TABLE fact_balance_txn (txn_id TEXT, merchant_key INTEGER, charge_id TEXT, type TEXT, amount INTEGER,
  occurred_at TEXT, charge_date TEXT);
INSERT INTO fact_balance_txn VALUES
 ('bt_1',  1, 'ch_2', 'capture',      8000, '2026-03-02 09:16:00', '2026-03-02'),
 ('bt_2',  1, 'ch_2', 'fee',          -262, '2026-03-02 09:16:00', '2026-03-02'),
 ('bt_3',  2, 'ch_3', 'capture',      4500, '2026-03-02 10:03:00', '2026-03-02'),
 ('bt_4',  2, 'ch_3', 'fee',          -161, '2026-03-02 10:03:00', '2026-03-02'),
 ('bt_5',  1, 'ch_4', 'capture',     12000, '2026-03-02 11:41:00', '2026-03-02'),
 ('bt_6',  1, 'ch_4', 'fee',          -378, '2026-03-02 11:41:00', '2026-03-02'),
 ('bt_7',  2, 'ch_6', 'capture',      3000, '2026-03-02 13:08:00', '2026-03-02'),
 ('bt_8',  2, 'ch_6', 'fee',          -117, '2026-03-02 13:08:00', '2026-03-02'),
 ('bt_9',  1, 'ch_8', 'capture',      6000, '2026-03-02 23:58:00', '2026-03-02'),
 ('bt_10', 1, 'ch_8', 'fee',          -204, '2026-03-02 23:58:00', '2026-03-02'),
 ('bt_11', 1, 'ch_2', 'refund',      -2000, '2026-03-04 10:00:00', '2026-03-02'),
 ('bt_12', 1, NULL,   'payout',     -23156, '2026-03-05 06:00:00', NULL),
 ('bt_13', 2, NULL,   'payout',      -7222, '2026-03-05 06:00:00', NULL),
 ('bt_14', 4, 'ch_4', 'dispute',    -12000, '2026-03-20 14:00:00', '2026-03-02'),
 ('bt_15', 4, 'ch_4', 'dispute_fee', -1500, '2026-03-20 14:00:00', '2026-03-02');`,
        tables: ['fact_balance_txn', 'dim_merchant'],
        starter: `SELECT t.merchant_key,
  date(t.occurred_at) AS day,
  SUM(t.amount) AS net_volume
FROM fact_balance_txn t
GROUP BY t.merchant_key, day
ORDER BY t.merchant_key, day;`,
        solution: `SELECT m.merchant_id,
  date(t.occurred_at) AS day,
  SUM(t.amount) AS net_volume
FROM fact_balance_txn t
JOIN dim_merchant m ON m.merchant_key = t.merchant_key
WHERE t.type IN ('capture', 'refund', 'dispute')
GROUP BY m.merchant_id, day
ORDER BY m.merchant_id, day;`,
        ordered: true,
        hints: [
          'Keep only volume: <code>t.type IN (\'capture\', \'refund\', \'dispute\')</code>. The starter adds fees and payouts, so Brewly’s 2 March is 844 cents short and a payout day appears.',
          'Report the durable <code>merchant_id</code>: join <code>dim_merchant</code> on <code>merchant_key</code>. Brewly’s dispute arrived after its pricing plan changed, under key 4.',
        ],
        explain: `Brewly (m_42): +26000 on 2 March, −2000 on 4 March, −12000 on 20 March; Lumen (m_51): +7500 on 2 March. With fees Brewly’s 2 March reads 25156, the dispute fee would make 20 March −13500, and payouts add a 5 March row that is not volume at all. Grouping by <code>charge_date</code> instead gives the payment-day view: Brewly’s 2 March payments are worth 12000.` },
    },

    { // 7 — TRADEOFF: curveball scale
      chapter: 'tradeoff', short: 'Hot merchant',
      title: 'Curveball: peak traffic and a hot merchant',
      body: [
        `<em>“TixNow (<code>m_77</code>) opens ticket sales at 10:00: 3,000 payments a second for ten minutes, 1.8 million payments. What breaks?”</em> Postings and charges are inserts, which spread well. The problem is any single row that every payment updates: TixNow’s cached balance. If each transaction holds that row’s lock for about 2 ms, one row tops out near <b>500 commits a second</b>, six times too slow.`,
        `Fixes, in the order to say them. <b>Spread the hot row</b>: post to 16 sub-accounts <code>merchant:m_77:00 … :15</code> chosen by hash of the intent id, and sum them when reading the balance (≈ 8,000 commits/s at the same lock time; see the Hot-Key Handling lesson). <b>Or stop updating it synchronously</b>: append postings only, and compute TixNow’s balance in a job every few seconds; payouts don’t need it to the millisecond.`,
        `Elsewhere: shard OLTP by <b>intent id</b>, not merchant id, or TixNow lands on one shard; serve “TixNow’s payments, newest first” from the <code>(merchant_id, created_at)</code> index or a read replica. For analytics, the 10:00 burst is just a larger cluster in one daily partition; the live auth-rate dashboard reads a per-minute rollup fed from the stream, not the raw fact.`,
      ],
      callout: { kind: 'insight', text: 'At peak, inserts scale and shared counters don’t. Find the one row every request updates, then split it or make it asynchronous.' },
      calc: {
        title: 'How many commits can one hot balance row take?',
        intro: 'A row that every payment updates is locked for the length of each transaction. Split it into N sub-accounts to multiply the ceiling.',
        inputs: [
          { id: 'peak', label: 'Peak payments per second for one merchant', min: 100, max: 20000, value: 3000, log: true, step: 1 },
          { id: 'ms', label: 'Lock held per transaction (ms)', min: 0.5, max: 20, value: 2, step: 0.5 },
          { id: 'n', label: 'Sub-accounts', value: 16, options: [{ label: '1', value: 1 }, { label: '4', value: 4 }, { label: '16', value: 16 }, { label: '64', value: 64 }] },
        ],
        outputs: [
          { label: 'One row’s ceiling', value: v => `${fmt.int(cap(v))} /s` },
          { label: 'Ceiling with sub-accounts', value: v => `${fmt.int(total(v))} /s`, tone: v => total(v) >= v.peak ? 'good' : 'bad' },
          { label: 'Utilisation at peak', value: v => fmt.pct(v.peak / total(v), 0), tone: v => v.peak / total(v) > 1 ? 'bad' : v.peak / total(v) > 0.7 ? 'warn' : 'good' },
          { label: 'Payments in a 10-minute drop', value: v => fmt.big(v.peak * 600) },
        ],
        bars: {
          title: 'Commits per second: needed vs available',
          fmt: n => `${fmt.int(n)} /s`,
          items: v => [
            { label: 'needed at peak', value: v.peak, tone: 'warn' },
            { label: 'one row', value: cap(v), tone: cap(v) >= v.peak ? 'good' : 'bad' },
            { label: `${v.n} sub-accounts`, value: total(v), tone: total(v) >= v.peak ? 'good' : 'bad' },
          ],
        },
        note: v => `At <b>${fmt.dec(v.ms, 1)} ms</b> per lock, one row takes about <b>${fmt.int(cap(v))}</b> commits/s. With <b>${v.n}</b> sub-account${v.n > 1 ? 's' : ''} the ceiling is <b>${fmt.int(total(v))}</b>/s against a peak of <b>${fmt.int(v.peak)}</b>/s${total(v) >= v.peak ? ': it holds.' : ': payments queue behind the lock.'}`,
      },
      aside: [
        { kind: 'interview', text: `The interviewer wants you to find the contention point yourself. Say the arithmetic (“2 ms lock → ~500/s per row”) and label the 2 ms as an assumption you would measure. Then offer two fixes and their costs: sub-accounts make balance reads a SUM of 16 rows; async balances mean the overdraft check moves elsewhere.` },
        { kind: 'practice', text: `Idempotency lookups stay cheap at peak because the key is <code>(merchant_id, key)</code>: point reads by primary key. A hot merchant only becomes a problem for keys if you range-scan them by merchant.` },
      ],
      changes: ['~ merchant:m_77 → 16 sub-accounts (or async balance)', '~ shard OLTP by intent id', '+ per-minute auth-rate rollup'],
      metrics: { pyStage: 'scale', pyModel: '16 sub-accounts', pyAuth: '75%', pyNet: '$260 / $120' },
      beats: [
        { say: 'TixNow’s ticket drop: 3,000 payments a second for ten minutes.', show: ['One balance row', 'peak: 3,000 payments/s for 10 min'], para: 0,
          fx: [{ pulse: 'peak: 3,000 payments/s for 10 min', tone: 'warn' }] },
        { say: 'Every payment updates the same balance row, and waits for its lock.', show: ['account_balances', 'peak: 3,000 payments/s for 10 min'], para: 0,
          fx: [{ fly: ['peak: 3,000 payments/s for 10 min', 'account_balances.merchant:m_77'], kind: 'write', label: '+1', side: 'up' }, { lock: 'account_balances', label: '2 ms', at: 700 }] },
        { say: 'At 2 ms a lock, one row takes about 500 commits a second: six times too few.', show: ['account_balances', '≈ 500 commits/s max'], para: 0,
          fx: [{ pulse: '≈ 500 commits/s max', tone: 'bad' }, { crash: 'account_balances', at: 500 }] },
        { say: 'Spread it: sixteen sub-accounts chosen by hash of the intent id.', show: ['Sixteen sub-accounts', 'm_77 sub-accounts'], para: 1,
          fx: [{ sweep: ['m_77 sub-accounts.merchant:m_77:00', 'm_77 sub-accounts.merchant:m_77:01', 'm_77 sub-accounts.merchant:m_77:15'] }, { pulse: '≈ 8,000 commits/s', tone: 'good', at: 900 }] },
        { say: 'Shard OLTP by intent id; list a merchant’s payments from an index.', show: ['shard OLTP by intent id, not merchant', 'list by merchant: index (merchant_id, created_at)'], para: 2,
          fx: [{ pulse: 'shard OLTP by intent id, not merchant' }, { pulse: 'list by merchant: index (merchant_id, created_at)', at: 500 }] },
        { say: 'The live dashboard reads a per-minute rollup, not the raw fact.', show: ['auth-rate dashboard: per-minute rollup'], para: 2,
          fx: [{ pulse: 'auth-rate dashboard: per-minute rollup', tone: 'good' }] },
      ],
      scene: { view: 'hot', note: 'One balance row for TixNow caps out near 500 commits/s; sixteen sub-accounts raise the ceiling to about 8,000/s.' },
    },

    { // 8 — TRADEOFF: curveball change
      chapter: 'tradeoff', short: 'Currencies',
      title: 'Curveball: multi-currency settlement (and a new method)',
      body: [
        `<em>“Brewly starts selling in Europe. Customers pay in euros; Brewly is paid out in dollars.”</em> Two currencies now matter per payment. The <b>presentment</b> currency is what the customer pays: Chloé’s charge <code>ch_9</code> is <code>5000 eur</code>. The <b>settlement</b> currency is what lands in Brewly’s balance: at 1.0850 USD per EUR, €50.00 becomes <b>$54.25</b>, <code>5425 usd</code> (fees left out to keep the numbers small).`,
        `The model absorbs it with columns, not new tables: <code>fact_balance_txn</code> gets <code>amount</code> + <code>currency</code> (settlement) and <code>source_amount</code> + <code>source_currency</code> + <code>fx_rate</code> (presentment and the rate used). The ledger posts one leg per currency through an FX clearing account, exactly as in the Money &amp; Ledgers lesson. Balances become <code>merchant_balances</code> keyed by <b>(merchant_id, currency)</b> for merchants who keep several. Net volume must <code>GROUP BY currency</code>, or be converted at a stated rate; never add euros to dollars.`,
        `A <b>new payment method</b> lands the same way. SEPA Direct Debit has no instant authorization: the intent sits in <code>processing</code> for days, and can fail after that. Add <code>payment_method_type</code> beside <code>network</code> (as a dimension) and the auth-rate metric becomes “by method”, with its own definition of “decided” for methods that settle late.`,
      ],
      callout: { kind: 'tip', text: 'Store both currencies and the rate on the money movement. Converted numbers you cannot trace back to a rate are the ones finance cannot reconcile.' },
      aside: [
        { kind: 'interview', text: `This curveball tests whether the earlier design bends or breaks. Point back at the assumptions corner (“USD only, for now”) and show the change is additive: new columns, a currency in two keys, one more GROUP BY. Then ask which rate and which date the business wants for converted reporting.` },
        { kind: 'gotcha', text: `Minor units differ by currency: JPY has none, so ¥1,500 is stored as <code>1500</code>. Take the exponent from an ISO 4217 table; a hard-coded 100 is wrong for the first yen merchant.` },
      ],
      changes: ['+ fact_balance_txn.source_amount, source_currency, fx_rate', '~ balances keyed by (merchant_id, currency)', '~ net volume GROUP BY currency', '+ dim payment_method_type'],
      metrics: { pyStage: 'change', pyModel: '+ currency columns', pyAuth: '75%', pyNet: 'per currency' },
      beats: [
        { say: 'Chloé pays Brewly €50.00: the charge is in euros.', show: ['charges · ch_9', '€50.00 presented by Chloé'], para: 0,
          fx: [{ pulse: 'charges · ch_9.currency' }, { pulse: '€50.00 presented by Chloé', at: 400 }] },
        { say: 'At 1.0850, Brewly’s balance receives $54.25: settlement currency, with the rate stored.', show: ['fact_balance_txn · ch_9', '€50.00 × 1.0850 = $54.25 settled'], para: 0,
          fx: [{ fly: ['charges · ch_9.amount', 'fact_balance_txn · ch_9.source_amount'], kind: 'read', label: '5000 eur' }, { pulse: 'fact_balance_txn · ch_9.fx_rate', at: 800 }, { pulse: '€50.00 × 1.0850 = $54.25 settled', tone: 'good', at: 1100 }] },
        { say: 'The ledger posts one leg per currency, each summing to zero.', show: ['EUR leg', 'USD leg'], para: 1,
          fx: [{ tag: ['EUR leg', 'Σ = 0'], tone: 'good' }, { tag: ['USD leg', 'Σ = 0'], tone: 'good', at: 500 }] },
        { say: 'Balances are keyed by merchant and currency; volume is grouped by currency.', show: ['merchant_balances PK (merchant_id, currency)', 'net volume: GROUP BY currency, never Σ eur + usd'], para: 1,
          fx: [{ pulse: 'merchant_balances PK (merchant_id, currency)' }, { pulse: 'net volume: GROUP BY currency, never Σ eur + usd', tone: 'bad', at: 500 }] },
        { say: 'A new method like SEPA debit stays in processing for days: a method dimension absorbs it.', show: ['new method (SEPA debit): processing for days'], para: 2,
          fx: [{ pulse: 'new method (SEPA debit): processing for days', tone: 'warn' }] },
      ],
      scene: { view: 'fx', note: 'ch_9: €50.00 presented, $54.25 settled at 1.0850; one ledger leg per currency; volume grouped by currency.' },
    },

    { // 9 — INSIGHT: quiz
      chapter: 'insight', short: 'Follow-ups',
      title: 'Follow-up questions the interviewer will fire',
      body: [
        `Once the schema is on the board, the interviewer pokes at it. Each question below is answered by pointing at a table you already drew: the idempotency key, the status guard, the attempt fact, the money-movement fact.`,
        `Answer in the same order every time: name the table and key, state the rule, give the example from our data. Then take the quiz.`,
      ],
      callout: { kind: 'tip', text: 'A good follow-up answer names a table, a key or constraint, and the row in your example that proves it.' },
      aside: [
        { kind: 'interview', text: `Follow-ups are where seniority shows. Juniors re-design; seniors say “that’s already handled by <code>X</code>, here’s the row”, or “that’s a real gap, here’s the smallest change”.` },
      ],
      quiz: [
        {
          q: `Brewly’s server retries the create-intent call with <code>Idempotency-Key: ord-5531</code>, but this time the amount is 9000 instead of 8000. What should the API do?`,
          answer: 2,
          options: [
            { text: 'Return the stored pi_1001 response for 8000, as with any retry.', why: 'That silently hides a client bug: Brewly believes it asked for $90.00 and gets back an $80.00 intent. The stored request hash exists to catch exactly this.' },
            { text: 'Create a second intent, since the request body is different.', why: 'Then the key no longer protects anything: a retry that happens to change one field doubles the charge. The key, not the body, identifies the operation.' },
            { text: 'Reject it: same key, different request hash, so it is a client error.', why: 'Right. The (merchant_id, key) row stores a hash of the first request. A matching hash replays the stored response; a different hash means the client reused a key for a different operation.' },
            { text: 'Update pi_1001 to 9000 so the latest request wins.', why: 'An idempotent create must not mutate the earlier result, and the intent may already be charged. Changing an amount is a separate, explicit operation with its own rules.' },
          ],
        },
        {
          q: `Two capture requests for <code>pi_1001</code> arrive at the same moment on two different servers, with different idempotency keys. What stops a double capture?`,
          answer: 0,
          options: [
            { text: 'The guarded UPDATE … WHERE status = ’requires_capture’: only one gets a row.', why: 'Right. The status check and the change are one atomic statement. The first request moves the row to succeeded; the second matches zero rows and is told the intent was already captured.' },
            { text: 'The idempotency key, because both requests are for the same intent.', why: 'Idempotency keys only collapse retries of the same request. Two requests with different keys are, to the key table, two different operations.' },
            { text: 'Reading the status first and capturing only if it is requires_capture.', why: 'Read-then-write is the race: both servers read requires_capture before either writes. The check has to be part of the write.' },
            { text: 'The UNIQUE constraint on charges.processor_ref.', why: 'Each capture call to the processor gets its own reference, so two captures produce two different refs. The constraint catches duplicate webhooks, not duplicate captures.' },
          ],
        },
        {
          q: `Risk ops sees a dashboard saying Mastercard’s auth rate on 2 March was 50%. The rows are <code>ch_3</code> authorized and <code>ch_7</code> blocked (risk). What do you tell them?`,
          answer: 3,
          options: [
            { text: 'Mastercard is declining half our traffic; raise it with the network.', why: 'The network only saw one attempt and approved it. Escalating would chase a problem that our own risk rule created.' },
            { text: 'The rate should be per intent: two intents, one paid, so 50% is right.', why: 'Per intent is the checkout-success metric, not authorization rate, and it still counts a payment the network never saw against the network.' },
            { text: 'The sample is too small; wait for more data before reading it.', why: 'Small samples are noisy, but the definition is wrong whatever the volume: every risk block would keep lowering the network’s rate.' },
            { text: 'ch_7 never reached the network. Excluding blocked attempts gives 1 of 1, 100%.', why: 'Right. Authorization rate is authorized ÷ attempts the network decided on. A risk block is our decision, measured separately as a block rate.' },
          ],
        },
        {
          q: `Another 2 March payment, <code>ch_8</code> ($60.00), is disputed on 20 May. Which net-volume numbers for Brewly change?`,
          answer: 1,
          options: [
            { text: 'Both: 2 March and 20 May are each reduced by 6000.', why: 'That would count the dispute twice. Each view puts the −6000 movement on exactly one date; they differ only in which.' },
            { text: 'Payment-day view: 2 March drops by 6000. Activity view: only 20 May changes.', why: 'Right. The movement happens on 20 May, so the activity view adds it there and leaves 2 March closed. The payment-day view attributes it to the payment’s date and restates 2 March.' },
            { text: 'Neither: disputes are fees and are not part of net volume.', why: 'The dispute fee is excluded, but the disputed amount itself leaves the merchant’s balance and is part of net volume.' },
            { text: 'Only the activity view, and it restates 2 March to keep days comparable.', why: 'The activity view never restates a past day; that is its whole point. Restating 2 March is what the payment-day view does.' },
          ],
        },
      ],
      metrics: { pyStage: 'follow-ups', pyModel: '3 facts · ledger', pyAuth: '75%', pyNet: '$260 / $120' },
      beats: [
        { say: 'Four tables on the board, four follow-ups.', show: ['idempotency_keys', 'payment_intents', 'fact_charge_attempt', 'fact_balance_txn'], para: 0,
          fx: [{ sweep: ['idempotency_keys', 'payment_intents', 'fact_charge_attempt', 'fact_balance_txn'] }] },
        { say: 'Retries and concurrency land on the key table and the status guard.', show: ['idempotency_keys', 'retry with a new body?', 'payment_intents', 'two captures at once?'], para: 0,
          fx: [{ fly: ['retry with a new body?', 'idempotency_keys'], kind: 'read', side: 'up' }, { fly: ['two captures at once?', 'payment_intents'], kind: 'read', side: 'up', at: 400 }] },
        { say: 'Metric questions land on the two facts.', show: ['fact_charge_attempt', 'which denominator?', 'fact_balance_txn', 'a dispute in May?'], para: 0,
          fx: [{ fly: ['which denominator?', 'fact_charge_attempt'], kind: 'read', side: 'up' }, { fly: ['a dispute in May?', 'fact_balance_txn'], kind: 'read', side: 'up', at: 400 }] },
        { say: 'Answer with the table, the rule and the example row.', show: ['answer from the model you drew'], para: 1,
          fx: [{ pulse: 'answer from the model you drew', tone: 'good' }] },
      ],
      scene: { view: 'quiz', note: 'Follow-ups: a retry with a new body, concurrent captures, the auth-rate denominator, a late dispute.' },
    },

    { // 10 — RECAP: rubric
      chapter: 'recap', short: 'Rubric',
      title: 'Rubric: what a strong answer showed',
      body: [
        `A strong answer separated <b>intents from charge attempts</b>, enforced the <b>status machine</b> in guarded UPDATEs, scoped <b>idempotency keys</b> per merchant in the same transaction, put a <b>ledger</b> underneath with balances derived and reconciled daily, modeled <b>two transaction facts and a snapshot</b> at declared grains, and wrote each metric’s <b>definition before its SQL</b>.`,
        `Weak answers draw one <code>payments</code> table with a status, UPDATE a balance column, let retries create second charges, compute auth rate over every row whatever its outcome, and sum across currencies when the curveball arrives.`,
        `The three mistakes that cost most candidates this round: money stored as a float; no plan for reconciliation (“how do you know the numbers are right?”); and never asking “which day?” for refunds, disputes and time zones.`,
      ],
      callout: { kind: 'insight', text: 'Interview script: clarify → intent vs charge → guarded states + idempotency → ledger + recon → attempt fact, money fact, snapshot → define, then SQL → hot rows → currencies.' },
      aside: [
        { kind: 'interview', text: `Leave time to summarise in one breath at the end: “Intents and attempts in OLTP with guarded transitions and per-merchant idempotency; a ledger for money, reconciled daily; analytics on an attempt fact and a money-movement fact; metrics defined by unit and date.” Interviewers remember the summary.` },
      ],
      metrics: { pyStage: 'rubric', pyModel: 'OLTP + ledger + star', pyAuth: '75%', pyNet: '$260 / $120' },
      beats: [
        { say: 'Strong: intent vs charge, guarded states, idempotency keys.', show: ['Strong answer', 'intent ≠ charge: one intent, many attempts', 'status machine with guarded UPDATEs', 'idempotency key per merchant, same txn'], para: 0,
          fx: [{ sweep: ['intent ≠ charge: one intent, many attempts', 'status machine with guarded UPDATEs', 'idempotency key per merchant, same txn'] }] },
        { say: 'Strong: a ledger underneath, and metrics defined before SQL.', show: ['Strong answer', 'ledger underneath, balances derived', 'metric defined before SQL: denominator, day'], para: 0,
          fx: [{ pulse: 'ledger underneath, balances derived', tone: 'good' }, { pulse: 'metric defined before SQL: denominator, day', tone: 'good', at: 400 }] },
        { say: 'Weak: one table, a mutable balance, duplicate charges, any-status auth rates, mixed currencies.', show: ['Weak answer'], para: 1,
          fx: [{ sweep: ['one payments table with a status', 'balance column UPDATEd in place', 'retries create a second charge', 'auth rate over every row, any status', 'SUM across currencies'] }, { cross: 'balance column UPDATEd in place', at: 1300 }] },
        { say: 'The three classic mistakes: floats, no reconciliation, no “which day?”.', show: ['mistake 1: money as a float', 'mistake 2: no reconciliation', 'mistake 3: no ’which day?’'], para: 2,
          fx: [{ pulse: 'mistake 1: money as a float', tone: 'warn' }, { pulse: 'mistake 2: no reconciliation', tone: 'warn', at: 400 }, { pulse: 'mistake 3: no ’which day?’', tone: 'warn', at: 800 }] },
      ],
      scene: { view: 'recap', note: 'Strong vs weak answers, and the three mistakes that cost the payments round.' },
    },
  ],
};
