/* content/ledger-money-modeling.js — the "Money & Ledgers" lesson, as DATA.
   Same shape as content/booking-inventory.js. `scene` is a view-snapshot
   consumed by db/ledger-money-modeling-scene.js.

   Application data pattern: never store money as a balance you UPDATE. Record
   it as a double-entry ledger: accounts, journal entries, and postings whose
   amounts sum to zero per entry (and per currency). Balances are derived, and
   may be cached with a version. Mistakes are fixed by reversing entries; money
   is stored in integer minor units; payment requests carry idempotency keys.

   One story, amounts in cents (JPY in yen):
     E1  Ada tops up $100         ext:card −10000, ada:usd +10000
     E2  Ada pays Ben $25 + fee   ada:usd −2550, ben:usd +2500, fees:usd +50
     E3  fee refunded (reversal)  fees:usd −50, ada:usd +50
     E4  $10 → ¥1,512 @ 151.20     ada:usd −1000, fx:usd +1000, fx:jpy −1512, ada:jpy +1512
   Ada ends with $65.00 and ¥1,512. */

import { fmt } from '../db/learn-cards.js';

/* add `cents` (a whole number of cents) n times in float32, float64 and integer
   cents. Cached: every output of the calc asks for the same simulation. */
let simKey = '', simVal = null;
function sim(n, cents) {
  const k = n + ':' + cents;
  if (k === simKey) return simVal;
  const step32 = Math.fround(cents / 100), step64 = cents / 100;
  let f = 0, d = 0;
  for (let i = 0; i < n; i++) { f = Math.fround(f + step32); d += step64; }
  const exact = n * cents;            // integer cents
  simKey = k;
  simVal = { f, d, exact, ex: exact / 100, e32: Math.abs(f - exact / 100), e64: Math.abs(d - exact / 100) };
  return simVal;
}
const usd = (x, maxD = 2) => '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: maxD });
const err = n => n === 0 ? '$0 (exact)' : n < 0.01 ? '$' + n.toPrecision(2) : usd(n);

export const ledgerMoneyModelingLesson = {
  id: 'ledger-money-modeling',
  title: 'Money & Ledgers',
  group: 'Application Data Patterns',
  summary: 'Money is not a number you UPDATE. Model it as a double-entry ledger: accounts, journal entries and postings that sum to zero, so money is never created or lost. Fix mistakes with reversing entries, convert currencies through a clearing account, store integer minor units, derive balances (cache them with a version), and make every payment request idempotent.',
  minutes: 14,
  level: 'intermediate',
  metrics: ['lgEntries', 'lgPostings', 'lgNet', 'lgAda'],
  legend: [],
  goals: [
    { text: 'The naive model: a balance column you UPDATE', step: 0 },
    { text: 'Why a lone balance loses money and history', step: 1 },
    { text: 'Double entry: accounts, entries, postings that sum to zero', step: 2 },
    { text: 'Idempotency keys on payment requests', step: 3 },
    { text: 'Correct mistakes with a reversing entry, never UPDATE', step: 4 },
    { text: 'Currency conversion: one leg per currency, an FX clearing account', step: 5 },
    { text: 'Derived balances, cached with a version', step: 6 },
    { text: 'Why money is integer minor units, not float', step: 7 },
    { text: 'The wallet ledger, ready for an interview', step: 8 },
  ],

  check: {
    q: `Last week Ada was wrongly charged the $0.50 fee on payment E2 (postings: ada:usd −2550, ben:usd +2500, fees:usd +50). Support approves a refund today. How should the ledger record it?`,
    answer: 0,
    options: [
      { text: 'Post a new entry E3, fees:usd −50 and ada:usd +50, that references E2.', why: 'Right. E3 sums to zero, leaves E2 exactly as it happened, and records when and why the fee was returned. Ada’s balance is the sum of her postings, so it rises by 50 cents on its own.' },
      { text: 'UPDATE the fee posting to 0 and Ada’s E2 posting from −2550 to −2500.', why: 'E2 would still sum to zero, but last week’s history is rewritten: statements already sent, reports already closed and the audit trail now disagree with the ledger, and nothing records the refund.' },
      { text: 'DELETE the three E2 postings and insert E2 again without the fee.', why: 'Deleting postings erases the fact that the fee was charged and later refunded. An append-only ledger never deletes; a correction is always a new entry that reverses the old amounts.' },
      { text: 'Add 50 to Ada’s cached balance row and leave the postings unchanged.', why: 'The cache is derived from the postings. Its SUM now disagrees with the cached value, so the next rebuild or reconciliation silently takes the refund back, and fees:usd is never debited.' },
    ],
  },

  steps: [
    { // 0 — SETUP
      chapter: 'setup', short: 'Balance col',
      title: 'The obvious model: a balance you UPDATE',
      body: [
        `A wallet app. Ada tops up $100, then pays Ben $25 with a $0.50 fee. The obvious schema is one row per wallet, <code>wallets(user_id, balance numeric(12,2))</code>, and every payment is a few UPDATEs: Ada's balance minus 25.50, Ben's plus 25.00, the house wallet plus 0.50.`,
        `It looks finished: Ada shows $74.50, Ben $25.00, the house $0.50. But each row stores only a <em>result</em>. Nothing in the database says how Ada got from $100 to $74.50, which payment moved the money, or that the three changes belong together.`,
      ],
      callout: { kind: 'insight', text: 'A balance column records where the money is now. A ledger records how it got there, and the balance follows from that.' },
      aside: [
        { kind: 'interview', text: `"Design the data model for a wallet / payments / Venmo-style app" is a common product-company question. An interviewer waits to see whether you reach for <code>UPDATE balance</code>. A strong answer starts with an append-only, double-entry ledger and treats the balance as derived data.` },
      ],
      metrics: { lgEntries: '—', lgPostings: '—', lgNet: 'no postings', lgAda: '$74.50' },
      beats: [
        { say: 'One row per wallet, with a balance column.', show: ['wallets'], para: 0,
          fx: [{ sweep: ['wallets.user_id', 'wallets.balance'] }] },
        { say: 'The payment is three UPDATEs: Ada minus 25.50 …', show: ['① ada: balance − 25.50', 'wallet rows'], para: 0,
          fx: [{ fly: ['① ada: balance − 25.50', 'wallet rows.ada'], kind: 'write', label: '−25.50' }] },
        { say: '… Ben plus 25.00, and the house plus the 0.50 fee.', show: ['② ben: balance + 25.00', '③ house: balance + 0.50', 'wallet rows'], para: 0,
          fx: [{ fly: ['② ben: balance + 25.00', 'wallet rows.ben'], kind: 'write', label: '+25.00' }, { fly: ['③ house: balance + 0.50', 'wallet rows.house'], kind: 'write', label: '+0.50', at: 500 }] },
        { say: 'Each row holds only a result. Nothing says how Ada went from $100 to $74.50.', show: ['wallet rows', 'the row holds the result, not the story'], para: 1,
          fx: [{ pulse: 'wallet rows.ada' }, { tag: ['wallet rows.ada', 'why?'], tone: 'warn', at: 400 }, { pulse: 'the row holds the result, not the story', at: 800 }] },
      ],
      scene: { view: 'naive', note: 'wallets(user_id, balance): a payment is three UPDATEs, and only the results are kept.' },
    },
    { // 1 — PROBLEM
      chapter: 'problem', short: 'Lost money',
      title: 'Money that vanishes without a trace',
      body: [
        `Replay the payment on a bad day. The wallet service debits Ada, then the process crashes before Ben's credit and the fee are written (they were separate calls, or separate transactions). Ada has $74.50, Ben $0.00, the house $0.00. The sum of all wallets fell from $100.00 to $74.50: <b>$25.50 has left the system</b>, and no row anywhere is wrong on its own.`,
        `Even when it works, the balance cannot answer the questions a money system gets every day. Support: "Ben says he never got my $25." Finance: "Do our wallets add up to the cash in the bank?" Audit: "Show every movement on this account in March." An UPDATE overwrote the evidence each time.`,
      ],
      callout: { kind: 'warn', text: 'If money can change in one place without an equal and opposite change somewhere else, it will eventually be created or destroyed by a bug, and nothing will notice.' },
      aside: [
        { kind: 'gotcha', text: `Wrapping the three UPDATEs in one transaction fixes this crash but not the model: the next bug (a retry, a race, a double-applied webhook) still changes balances with no record of why, and you have no invariant to test that would catch it.` },
      ],
      metrics: { lgEntries: '—', lgPostings: '—', lgNet: '−$25.50 lost', lgAda: '$74.50' },
      beats: [
        { say: 'Ada pays Ben $25 plus a $0.50 fee: three separate changes.', show: ['payment P-1 · ada pays ben $25 + $0.50 fee'], para: 0,
          fx: [{ sweep: ['① ada − 25.50', '② ben + 25.00', '③ house + 0.50'] }] },
        { say: 'The first one lands: Ada is debited $25.50.', show: ['① ada − 25.50', 'wallet rows'], para: 0,
          fx: [{ fly: ['① ada − 25.50', 'wallet rows.ada'], kind: 'write', label: '−25.50' }] },
        { say: 'Then the process crashes. Ben’s credit and the fee are never written.', show: ['② ben + 25.00', '③ house + 0.50', 'wallet rows'], para: 0,
          fx: [{ crash: '② ben + 25.00' }, { cross: '② ben + 25.00', at: 300 }, { cross: '③ house + 0.50', at: 500 }] },
        { say: 'All wallets together fell from $100.00 to $74.50. Nothing records where $25.50 went.', show: ['Σ wallets: $100.00 → $74.50', 'no row says where $25.50 went'], para: 0,
          fx: [{ pulse: 'Σ wallets: $100.00 → $74.50', tone: 'bad' }, { pulse: 'no row says where $25.50 went', tone: 'bad', at: 500 }] },
        { say: 'Support, finance and audit all ask for history, and the UPDATEs destroyed it.', show: ['ticket: “Ben never got my $25”', 'bank statement ≠ Σ wallets'], para: 1,
          fx: [{ pulse: 'ticket: “Ben never got my $25”', tone: 'warn' }, { pulse: 'bank statement ≠ Σ wallets', tone: 'warn', at: 500 }] },
      ],
      scene: { view: 'crash', note: 'The debit lands, the credit is lost: $25.50 disappears and no row records it.' },
    },
    { // 2 — SOLUTION / double entry
      chapter: 'solution', short: 'Double entry',
      title: 'Double entry: postings that always sum to zero',
      body: [
        `Model three things. <b>accounts</b>: anything that can hold money (<code>ada:usd</code>, <code>ben:usd</code>, the platform's <code>fees:usd</code>, and <code>ext:card</code> for money arriving from outside). <b>journal_entries</b>: one business event (a top-up, a payment). <b>postings</b>: the lines of an entry, each moving a signed <code>amount</code> into (+) or out of (−) one account.`,
        `The one rule: <b>the postings of an entry sum to zero</b>. E1, Ada's top-up: <code>ext:card −10000</code>, <code>ada:usd +10000</code> (amounts in cents). E2, the payment: <code>ada:usd −2550</code>, <code>ben:usd +2500</code>, <code>fees:usd +50</code>. Money only moves between accounts, so the crash from the last step cannot leave half a payment: all three postings commit in one transaction, or none do.`,
        `The rule is also a test you can run at any time: <code>SELECT entry_id FROM postings GROUP BY entry_id HAVING SUM(amount) &lt;&gt; 0</code> must return nothing. Enforce it on write with a deferred constraint trigger (it runs at commit, after all of the entry's postings are in), or by inserting only through one function that checks the sum.`,
      ],
      callout: { kind: 'tip', text: 'Every movement of money is an entry with at least two postings. If the postings do not sum to zero, the entry does not commit.' },
      aside: [
        { kind: 'practice', text: `This is the accountant's debit and credit with signs instead of columns. Accounting flips the sign by account type (a user's wallet is a liability to the platform, normally a credit balance); product ledgers such as Formance or Modern Treasury often use the "money flows from account to account" sign shown here. Pick one convention and document it.` },
        { kind: 'gotcha', text: `<code>ext:card</code> goes negative as money arrives: −10000 means "$100 came in from cards". That is correct. The external account mirrors the cash held at the bank, and reconciling it against the bank statement is how finance proves the ledger is complete.` },
      ],
      changes: ['+ accounts(id, currency, kind)', '+ journal_entries(id, created_at, …)', '+ postings(entry_id, account_id, amount bigint, currency)', '- wallets.balance (now derived)'],
      metrics: { lgEntries: 2, lgPostings: 5, lgNet: 0, lgAda: '$74.50' },
      beats: [
        { say: 'Three tables: accounts hold money, an entry is one event, postings are its lines.', show: ['accounts', 'journal_entries', 'postings'], para: 0,
          fx: [{ sweep: ['accounts', 'journal_entries', 'postings'] }, { pulse: 'postings.amount', at: 900 }] },
        { say: 'E1, the top-up: $100 leaves ext:card and enters ada:usd.', show: ['ledger rows', 'E1: −10000 + 10000 = 0'], para: 1,
          fx: [{ fly: ['ledger rows.E1 · ext:card', 'ledger rows.E1 · ada:usd'], kind: 'write', label: '10000', side: 'right' }, { pulse: 'E1: −10000 + 10000 = 0', tone: 'good', at: 900 }] },
        { say: 'E2, the payment: −2550 from Ada, +2500 to Ben, +50 to fees.', show: ['ledger rows', 'E2: −2550 + 2500 + 50 = 0'], para: 1,
          fx: [{ fly: ['ledger rows.E2 · ada:usd', 'ledger rows.E2 · ben:usd'], kind: 'write', label: '2500', side: 'right' }, { fly: ['ledger rows.E2 · ada:usd', 'ledger rows.E2 · fees:usd'], kind: 'write', label: '50', side: 'right', at: 400 }, { pulse: 'E2: −2550 + 2500 + 50 = 0', tone: 'good', at: 1100 }] },
        { say: 'All of E2’s postings commit together, or none do. Half a payment cannot exist.', show: ['ledger rows', 'rule: every entry’s postings sum to 0'], para: 1,
          fx: [{ lock: 'ledger rows', label: 'one transaction' }, { pulse: 'rule: every entry’s postings sum to 0', at: 500 }] },
        { say: 'The rule is a query you can run any time: entries whose sum is not zero.', show: ['rule: every entry’s postings sum to 0', 'postings'], para: 2,
          fx: [{ pulse: 'rule: every entry’s postings sum to 0', tone: 'good' }, { tag: ['postings', '0 rows ≠ 0'], tone: 'good', at: 500 }] },
      ],
      scene: { view: 'double', note: 'accounts, journal_entries, postings: E1 and E2 each sum to zero.' },
    },
    { // 3 — TECHNIQUE / idempotency
      chapter: 'technique', short: 'Idempotency',
      title: 'A retried payment must not pay twice',
      body: [
        `Ada taps "Pay". The server writes E2 and commits, but the response is lost on a flaky network, so the app retries. Without protection the retry writes a second entry, and Ada has paid Ben $51.00 instead of $25.50. Each entry sums to zero, so the ledger rule cannot catch this: both entries are valid, there are just two of them.`,
        `The client generates an <span class="term">idempotency key</span> once per payment attempt (<code>pay-7f3</code>) and sends it on every retry. The ledger stores it on the entry under a UNIQUE constraint:<br><code>INSERT INTO journal_entries</code><br><code>&nbsp;(idem_key, request_hash, …)</code><br><code>VALUES ('pay-7f3', …)</code><br><code>ON CONFLICT (idem_key) DO NOTHING</code><br><code>RETURNING id;</code><br>No row returned means "seen before": look up E2 by its key and return the original result.`,
        `Store a hash of the request body as well. The same key with a different amount is a client bug, and should be rejected, not silently answered with the old payment.`,
      ],
      callout: { kind: 'insight', text: 'The ledger rule makes each entry correct. The idempotency key makes the number of entries correct.' },
      aside: [
        { kind: 'practice', text: `Stripe's API popularised the <code>Idempotency-Key</code> header: retries with the same key get the first response back, and reusing a key with different parameters is an error. Keep keys for at least as long as clients may retry (Stripe documents 24 hours), then purge them.` },
        { kind: 'gotcha', text: `Insert the key in the <em>same transaction</em> as the postings. Recording it before the payment (in a separate commit) means a crash in between leaves a key with no payment, and every retry is told "already done".` },
      ],
      changes: ['+ journal_entries.idem_key UNIQUE', '+ journal_entries.request_hash'],
      metrics: { lgEntries: 2, lgPostings: 5, lgNet: 0, lgAda: '$74.50' },
      beats: [
        { say: 'Ada’s payment request carries an idempotency key, pay-7f3.', show: ['POST /payments  Idempotency-Key: pay-7f3', 'journal_entries'], para: 1,
          fx: [{ fly: ['POST /payments  Idempotency-Key: pay-7f3', 'journal_entries.idem_key'], kind: 'write', label: 'pay-7f3' }] },
        { say: 'E2 commits with that key. Then the response is lost and the app retries.', show: ['entry rows', 'response lost → app retries'], para: 0,
          fx: [{ pulse: 'entry rows.E2' }, { pulse: 'response lost → app retries', tone: 'warn', at: 500 }] },
        { say: 'Without a key, the retry writes a second valid entry: Ada pays $51.00.', show: ['without a key: E2 twice, Ada pays $51.00'], para: 0,
          fx: [{ pulse: 'without a key: E2 twice, Ada pays $51.00', tone: 'bad' }, { cross: 'without a key: E2 twice, Ada pays $51.00', at: 700 }] },
        { say: 'With the key, UNIQUE turns the retry into a lookup that returns E2.', show: ['response lost → app retries', 'same key → ON CONFLICT → return E2', 'entry rows'], para: 1,
          fx: [{ fly: ['response lost → app retries', 'entry rows.E2'], kind: 'read', label: 'pay-7f3' }, { pulse: 'same key → ON CONFLICT → return E2', tone: 'good', at: 900 }] },
        { say: 'Same key with a different body is a bug: compare the stored request hash and reject.', show: ['same key, different amount → reject', 'journal_entries'], para: 2,
          fx: [{ pulse: 'journal_entries.request_hash' }, { pulse: 'same key, different amount → reject', tone: 'bad', at: 400 }] },
      ],
      scene: { view: 'idem', note: 'idem_key UNIQUE: a retried request finds E2 instead of paying twice.' },
    },
    { // 4 — TECHNIQUE / reversal
      chapter: 'technique', short: 'Reversal',
      title: 'Never edit a posting: reverse it',
      body: [
        `A week later support decides the $0.50 fee on E2 was charged by mistake. The tempting fix is <code>UPDATE postings SET amount = 0</code> on the fee line. Don't. Statements, reports and month-end totals were built from the old value, and the edit leaves no record that a refund happened.`,
        `Instead, post a new entry E3 that moves the money back: <code>fees:usd −50</code>, <code>ada:usd +50</code>, with <code>E3.reverses = E2</code> and a reason. It sums to zero like every other entry. Ada's balance is now 10000 − 2550 + 50 = <b>7500</b>, $75.00, and the history shows both the charge and the refund, each with its own date.`,
        `Make the rule physical: the application role gets <code>INSERT</code> and <code>SELECT</code> on postings and nothing else (<code>REVOKE UPDATE, DELETE ON postings FROM app</code>), and a trigger that raises on UPDATE or DELETE stops everyone else. A full reversal copies every posting of the original with the sign flipped.`,
      ],
      callout: { kind: 'tip', text: 'Postings are append-only. Corrections are new entries. "Undo" is a reversing entry that points at what it undoes.' },
      aside: [
        { kind: 'practice', text: `A ledger is a log, so it also replays: rebuild any balance as of any moment with <code>SUM(amount) … WHERE created_at &lt;= :t</code>. That is how you answer "what was Ada's balance on March 3?" months later, which a balance column never can.` },
      ],
      changes: ['+ E3 (reverses E2 fee): fees:usd −50, ada:usd +50', '+ journal_entries.reverses', '- UPDATE / DELETE on postings (revoked)'],
      metrics: { lgEntries: 3, lgPostings: 7, lgNet: 0, lgAda: '$75.00' },
      beats: [
        { say: 'E2 charged Ada a $0.50 fee by mistake.', show: ['ledger rows'], para: 0,
          fx: [{ pulse: 'ledger rows.E2 · fees:usd', tone: 'warn' }, { tag: ['ledger rows.E2 · fees:usd', 'wrong fee'], tone: 'warn', at: 300 }] },
        { say: 'Editing or deleting the posting would rewrite history. Both are refused.', show: ['UPDATE postings SET amount = 0 …', 'DELETE FROM postings …', 'REVOKE UPDATE, DELETE ON postings'], para: 0,
          fx: [{ cross: 'UPDATE postings SET amount = 0 …' }, { cross: 'DELETE FROM postings …', at: 300 }, { lock: 'REVOKE UPDATE, DELETE ON postings', label: 'append-only', at: 600 }] },
        { say: 'Instead, a new entry E3 moves 50 cents from fees back to Ada.', show: ['ledger rows', 'E3.reverses = E2'], para: 1,
          fx: [{ grow: 'ledger rows.E3 · fees:usd' }, { grow: 'ledger rows.E3 · ada:usd', at: 200 }, { fly: ['ledger rows.E3 · fees:usd', 'ledger rows.E3 · ada:usd'], kind: 'write', label: '50', side: 'right', at: 500 }, { pulse: 'E3.reverses = E2', at: 1200 }] },
        { say: 'Ada’s balance is the sum of her postings: 10000 − 2550 + 50 = 7500, $75.00.', show: ['ada:usd: 10000 − 2550 + 50 = 7500'], para: 1,
          fx: [{ pulse: 'ada:usd: 10000 − 2550 + 50 = 7500', tone: 'good' }] },
      ],
      scene: { view: 'reverse', note: 'E3 reverses the fee posting of E2; postings are never updated or deleted.' },
    },
    { // 5 — TECHNIQUE / FX
      chapter: 'technique', short: 'Currency',
      title: 'Two currencies: one leg each, through a clearing account',
      body: [
        `Ada converts $10 to yen at 151.20 per dollar: $10.00 × 151.20 = ¥1,512. You cannot write <code>ada:usd −1000, ada:jpy +1512</code>: that "sums" cents and yen. Accounts hold one currency, and the rule becomes <b>postings sum to zero per entry, per currency</b>.`,
        `So E4 has two legs through an <span class="term">FX clearing account</span> that exists in both currencies. USD leg: <code>ada:usd −1000</code>, <code>fx:usd +1000</code>. JPY leg: <code>fx:jpy −1512</code>, <code>ada:jpy +1512</code>. Each leg sums to zero on its own. Store the rate (151.20) on the entry: it explains the numbers and cannot be recomputed later.`,
        `The clearing account now holds +$10.00 and −¥1,512: the platform's open FX position, which is settled later with the FX provider in an entry of its own. Each currency also has its own minor unit: USD has 2 decimals, JPY 0, BHD 3, so ¥1,512 is stored as <code>1512</code>, never 151200.`,
      ],
      callout: { kind: 'insight', text: 'Never add amounts in different currencies. Balance each currency separately, and let a clearing account carry the conversion.' },
      aside: [
        { kind: 'gotcha', text: `Keep the currency on every posting (or on its account, enforced) and check the sum <code>GROUP BY entry_id, currency</code>. Take minor units from an ISO 4217 table, not a hard-coded 100, or the first JPY or BHD customer is off by a factor of 100 or 10.` },
        { kind: 'interview', text: `A good follow-up to "multi-currency wallet?" is "where does the FX spread go?". The rate you give the user differs from the provider's rate; the difference lands in an <code>fx_revenue</code> account when the position is settled, as one more balanced entry.` },
      ],
      changes: ['+ E4: ada:usd −1000, fx:usd +1000, fx:jpy −1512, ada:jpy +1512', '+ journal_entries.fx_rate', '~ rule: Σ = 0 per entry, per currency'],
      metrics: { lgEntries: 4, lgPostings: 11, lgNet: '0 per currency', lgAda: '$65.00 + ¥1,512' },
      beats: [
        { say: 'Ada converts $10.00 to yen at 151.20: ¥1,512.', show: ['$10.00 × 151.20 = ¥1,512 · rate stored on E4'], para: 0,
          fx: [{ pulse: '$10.00 × 151.20 = ¥1,512 · rate stored on E4' }] },
        { say: 'USD leg: 1000 cents leave ada:usd and enter the FX clearing account.', show: ['USD leg', 'USD postings'], para: 1,
          fx: [{ fly: ['USD postings.E4 · ada:usd', 'USD postings.E4 · fx:usd'], kind: 'write', label: '1000', side: 'right' }, { tag: ['USD postings', 'Σ = 0'], tone: 'good', at: 900 }] },
        { say: 'JPY leg: 1512 yen leave the clearing account and enter ada:jpy.', show: ['JPY leg', 'JPY postings'], para: 1,
          fx: [{ fly: ['JPY postings.E4 · fx:jpy', 'JPY postings.E4 · ada:jpy'], kind: 'write', label: '1512', side: 'right' }, { tag: ['JPY postings', 'Σ = 0'], tone: 'good', at: 900 }] },
        { say: 'Each currency balances on its own. Ada now has $65.00 and ¥1,512.', show: ['ada:usd 6500 → $65.00', 'ada:jpy 1512 → ¥1,512'], para: 1,
          fx: [{ pulse: 'ada:usd 6500 → $65.00', tone: 'good' }, { pulse: 'ada:jpy 1512 → ¥1,512', tone: 'good', at: 400 }] },
        { say: 'The clearing account holds the open position, settled later with the FX provider.', show: ['fx clearing: +$10.00 and −¥1,512, settled later'], para: 2,
          fx: [{ pulse: 'fx clearing: +$10.00 and −¥1,512, settled later', tone: 'warn' }] },
        { say: 'Minor units differ by currency: USD 2 decimals, JPY none, BHD three.', show: ['minor units: USD 2 · JPY 0 · BHD 3'], para: 2,
          fx: [{ pulse: 'minor units: USD 2 · JPY 0 · BHD 3' }] },
      ],
      scene: { view: 'fx', note: 'E4: a USD leg and a JPY leg, each summing to zero, joined by the FX clearing account.' },
    },
    { // 6 — TRADEOFF / balances
      chapter: 'tradeoff', short: 'Balances',
      title: 'Derive the balance, or cache it with a version',
      body: [
        `Ada's balance is <code>SELECT SUM(amount) FROM postings WHERE account_id = 'ada:usd'</code>: 10000 − 2550 + 50 − 1000 = <b>6500</b>, $65.00. Derived balances are always right, but the cost grows with the number of postings, and "can Ada afford this?" must be answered on every payment.`,
        `So most ledgers also keep <code>account_balances(account_id, balance, version)</code>, updated <em>in the same transaction</em> as the postings. The overdraft check and the update become one statement:<br><code>UPDATE account_balances</code><br><code>&nbsp;SET balance = balance - 1000,</code><br><code>&nbsp;&nbsp;version = version + 1</code><br><code>&nbsp;WHERE account_id = 'ada:usd'</code><br><code>&nbsp;&nbsp;AND balance &gt;= 1000;</code><br>Zero rows means insufficient funds. The <code>version</code> (here v4, one per posting) lets readers detect a stale cached copy and lets a nightly job prove the cache equals the SUM.`,
        `The price is contention. <code>fees:usd</code> gets a posting on every payment in the system, so its cached row becomes a hot row that every payment waits on. Common fixes: don't cache house accounts (sum them in a job), or split them into N sub-accounts (<code>fees:usd:0</code> … <code>fees:usd:15</code>) and add them up on read.`,
      ],
      callout: { kind: 'tip', text: 'Postings are the truth; the cached balance is an index on them. Rebuild it from the postings whenever you doubt it.' },
      aside: [
        { kind: 'practice', text: `For accounts with years of history, store periodic <em>checkpoints</em> (balance as of posting N or end of month) and compute the live balance as checkpoint + SUM of postings since. Reads stay fast without a hot cached row.` },
      ],
      changes: ['+ account_balances(account_id, balance, version)', '~ payment: postings + balance update in one transaction'],
      metrics: { lgEntries: 4, lgPostings: 11, lgNet: '0 per currency', lgAda: '$65.00 + ¥1,512' },
      beats: [
        { say: 'Ada’s USD postings: +10000, −2550, +50, −1000.', show: ['ada:usd postings'], para: 0,
          fx: [{ sweep: ['ada:usd postings.E1', 'ada:usd postings.E2', 'ada:usd postings.E3', 'ada:usd postings.E4'] }] },
        { say: 'Their sum is the balance: 6500 cents, $65.00. Always right, slower as history grows.', show: ['ada:usd postings', 'SUM(amount) = 6500 → $65.00'], para: 0,
          fx: [{ fly: ['ada:usd postings', 'SUM(amount) = 6500 → $65.00'], kind: 'read', label: 'Σ', side: 'down' }, { pulse: 'SUM(amount) = 6500 → $65.00', tone: 'good', at: 900 }] },
        { say: 'A cached row keeps the balance and a version, written with the postings.', show: ['account_balances', 'cached row'], para: 1,
          fx: [{ sweep: ['account_balances.balance', 'account_balances.version'] }, { pulse: '#balrow', at: 700 }, { tag: ['cached row', 'v4'], tone: 'info', at: 900 }] },
        { say: 'Overdraft check and update in one statement: zero rows means insufficient funds.', show: ['UPDATE … SET balance = balance − 1000, version = version + 1', '… WHERE account_id = ’ada:usd’ AND balance >= 1000'], para: 1,
          fx: [{ pulse: 'UPDATE … SET balance = balance − 1000, version = version + 1' }, { pulse: '… WHERE account_id = ’ada:usd’ AND balance >= 1000', at: 400 }] },
        { say: 'The catch: fees:usd is touched by every payment, so its cached row is a hot spot.', show: ['hot account: fees:usd gets a posting on every payment'], para: 2,
          fx: [{ pulse: 'hot account: fees:usd gets a posting on every payment', tone: 'bad' }, { tag: ['hot account: fees:usd gets a posting on every payment', 'split into N'], tone: 'warn', at: 600 }] },
      ],
      scene: { view: 'balances', note: 'balance = SUM(postings) = 6500; a cached row with a version answers faster.' },
    },
    { // 7 — NUMBERS / float drift
      chapter: 'numbers', short: 'Float drift',
      title: 'Why money is never a float',
      body: [
        `Binary floating point cannot store most decimal fractions. <code>0.1</code> as a float32 is 0.100000001490116…, as a float64 0.1000000000000000055…, and <code>0.1 + 0.2</code> in JavaScript is 0.30000000000000004. One error is tiny; a ledger adds millions of them.`,
        `Add $0.10 one million times. In float32 (SQL <code>real</code>) the total is <b>$100,958.34</b>, $958 too much. In float64 (<code>double precision</code>, every JavaScript number) it is $100,000.0000013: close, but not equal, so <code>=</code> comparisons and reconciliations fail. In integer cents it is exactly 10,000,000, which is <b>$100,000.00</b>.`,
        `Store money as <code>bigint</code> minor units (cents, yen) or as exact <code>numeric</code>, never <code>real</code>/<code>float</code>. Pass amounts through APIs and JSON as integers or strings. Where you must divide (a 2% fee on $25.25 is 50.5 cents), choose the rounding rule on purpose and post the remainder somewhere explicit.`,
      ],
      callout: { kind: 'warn', text: 'Floats are approximate by design. A ledger must be exact, because "off by a fraction of a cent" fails every reconciliation.' },
      calc: {
        title: 'Add the same amount many times: float32, float64, integer cents',
        intro: 'Each addition rounds to the nearest representable value. Integer cents never round.',
        inputs: [
          { id: 'n', label: 'Number of additions', min: 1, max: 1000000, value: 1000000, log: true, step: 1 },
          { id: 'amt', label: 'Amount added each time', value: 10, options: [{ label: '$0.10', value: 10 }, { label: '$0.01', value: 1 }, { label: '$0.07', value: 7 }, { label: '$19.99', value: 1999 }] },
        ],
        outputs: [
          { label: 'Integer cents (exact)', value: v => usd(sim(v.n, v.amt).ex), tone: () => 'good' },
          { label: 'float32 total', value: v => usd(sim(v.n, v.amt).f), tone: v => sim(v.n, v.amt).e32 >= 0.005 ? 'bad' : 'warn' },
          { label: 'float32 error', value: v => err(sim(v.n, v.amt).e32), tone: v => sim(v.n, v.amt).e32 >= 0.005 ? 'bad' : 'good' },
          { label: 'float64 error', value: v => err(sim(v.n, v.amt).e64), tone: v => sim(v.n, v.amt).e64 > 0 ? 'warn' : 'good' },
        ],
        bars: {
          title: 'How far each total is from the exact amount',
          log: true,
          fmt: err,
          items: v => {
            const s = sim(v.n, v.amt);
            return [
              { label: 'float32 (real)', value: s.e32, tone: 'bad' },
              { label: 'float64 (double)', value: s.e64, tone: 'warn' },
              { label: 'bigint cents', value: 0, tone: 'good' },
            ];
          },
        },
        note: v => { const s = sim(v.n, v.amt); return `Adding <b>${usd(v.amt / 100)}</b> ${fmt.int(v.n)} times should give <b>${usd(s.ex)}</b>. float32 says <b>${usd(s.f)}</b>; float64 is off by <b>${err(s.e64)}</b>; integer cents are exact.`; },
      },
      aside: [
        { kind: 'gotcha', text: `Avoid Postgres's <code>money</code> type: its output and input depend on the <code>lc_monetary</code> setting, so a dump restored on a server with another locale can misread amounts, and it carries no currency. Use <code>bigint</code> plus a currency column.` },
        { kind: 'interview', text: `"How do you store money?" Strong answer: integer minor units (or exact NUMERIC) with an ISO currency code, the exponent from a currency table, integers or strings in JSON, and an explicit rounding rule for fees and FX. Mention that JavaScript numbers are doubles, safe for integers only up to 2^53 − 1.` },
      ],
      metrics: { lgEntries: 4, lgPostings: 11, lgNet: '0 per currency', lgAda: '$65.00 + ¥1,512' },
      beats: [
        { say: 'Add ten cents one million times. The right answer is $100,000.00.', show: ['add $0.10 one million times'], para: 1,
          fx: [{ pulse: 'add $0.10 one million times' }] },
        { say: 'float32 cannot hold 0.1 exactly, and every addition rounds again: $958 too much.', show: ['float32', '0.1 is stored as 0.100000001…', 'sum: $100,958.34'], para: 1,
          fx: [{ pulse: '0.1 is stored as 0.100000001…', tone: 'warn' }, { pulse: 'sum: $100,958.34', tone: 'bad', at: 500 }, { tag: ['sum: $100,958.34', '+$958.34'], tone: 'bad', at: 900 }] },
        { say: 'float64 is much closer, but still not equal, so equality checks fail.', show: ['float64', 'sum: $100,000.0000013'], para: 1,
          fx: [{ pulse: 'sum: $100,000.0000013', tone: 'warn' }, { tag: ['sum: $100,000.0000013', '≠'], tone: 'warn', at: 500 }] },
        { say: 'Integer cents never round: 10,000,000 cents is exactly $100,000.00.', show: ['bigint cents', 'sum: 10,000,000 ¢ = $100,000.00'], para: 2,
          fx: [{ pulse: 'sum: 10,000,000 ¢ = $100,000.00', tone: 'good' }, { tag: ['sum: 10,000,000 ¢ = $100,000.00', 'exact'], tone: 'good', at: 500 }] },
      ],
      scene: { view: 'drift', note: '$0.10 added a million times: float32 $100,958.34, float64 $100,000.0000013, cents exact.' },
    },
    { // 8 — RECAP
      chapter: 'recap', short: 'Recap',
      title: 'The wallet ledger, end to end',
      body: [
        `Three tables carry the money: <b>accounts</b> (one currency each), <b>journal_entries</b> (one per business event, with an idempotency key, a rate for FX, and a pointer to what it reverses) and <b>postings</b> (signed integer minor units). Every entry's postings sum to zero per currency, and postings are never updated or deleted.`,
        `Ada's story in four entries: E1 top-up +$100, E2 payment −$25.50, E3 fee refund +$0.50, E4 conversion −$10.00 into ¥1,512. Her balances, $65.00 and ¥1,512, are sums of postings, cached in <code>account_balances</code> with a version and checked against the SUM every night.`,
      ],
      callout: { kind: 'insight', text: 'Interview script: double entry with a zero-sum rule → append-only, reversals for corrections → idempotency keys → integer minor units and currency per account → derived balances, cached with a version → reconciliation and hot accounts.' },
      aside: [
        { kind: 'tryit', text: `In Postgres, build <code>postings</code> with a deferred constraint trigger that raises when <code>SUM(amount) &lt;&gt; 0</code> for the entry. In one transaction insert E2's three postings and commit: it succeeds. Try again with only two and watch the commit fail.` },
      ],
      metrics: { lgEntries: 4, lgPostings: 11, lgNet: '0 per currency', lgAda: '$65.00 + ¥1,512' },
      beats: [
        { say: 'Accounts hold one currency; entries are events; postings are signed integer amounts.', show: ['accounts', 'journal_entries', 'postings'], para: 0,
          fx: [{ sweep: ['accounts', 'journal_entries', 'postings'] }] },
        { say: 'Every entry sums to zero per currency, and postings are append-only.', show: ['Σ postings = 0 per entry, per currency', 'append-only: correct with a reversing entry'], para: 0,
          fx: [{ pulse: 'Σ postings = 0 per entry, per currency', tone: 'good' }, { pulse: 'append-only: correct with a reversing entry', at: 500 }] },
        { say: 'Payments carry an idempotency key; money is integer minor units.', show: ['idem_key UNIQUE on journal_entries', 'bigint minor units + currency'], para: 0,
          fx: [{ pulse: 'journal_entries.idem_key' }, { pulse: 'idem_key UNIQUE on journal_entries', at: 300 }, { pulse: 'bigint minor units + currency', at: 600 }] },
        { say: 'Ada’s balances are sums of her postings, cached with a version.', show: ['account_balances', 'balance = SUM(postings), cached with a version'], para: 1,
          fx: [{ pulse: 'account_balances.version' }, { pulse: 'balance = SUM(postings), cached with a version', tone: 'good', at: 400 }] },
      ],
      scene: { view: 'recap', note: 'accounts, journal_entries, postings, account_balances: the whole wallet ledger.' },
    },
  ],
};
