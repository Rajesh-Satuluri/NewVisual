/* case-payments-scene.js — "Case: Payments Platform" on the flat schema canvas
   (engine/schema2d.js).

   One story, amounts in US cents, Monday 2 March 2026 (UTC):
     merchants  m_42 Brewly (coffee, USD) · m_51 Lumen Books · m_77 TixNow (tickets)
     pi_1001 Ada → Brewly $80.00, Idempotency-Key ord-5531
       ch_1 visa declined (insufficient_funds) · ch_2 visa authorized + captured
     pi_1002 Lumen $45.00  ch_3 mastercard authorized
     pi_1003 Brewly $120.00 ch_4 visa authorized
     pi_1004 Lumen $30.00  ch_5 amex declined (do_not_honor) · ch_6 amex authorized
     pi_1005 Lumen $20.00  ch_7 mastercard blocked by risk (never sent)
     pi_1006 Brewly $60.00 ch_8 visa authorized, captured 23:58 UTC
   Auth rate 2 Mar: visa 3/4 = 75% · mastercard 1/1 = 100% · amex 1/2 = 50%.
   Fees 2.9% + 30¢: ch_2 262 · ch_4 378 · ch_8 204.
   re_1 4 Mar refunds 2000 on ch_2 · po_9 5 Mar pays Brewly 23156
   dp_1 20 Mar disputes ch_4: −12000 and a 1500 dispute fee.
   Brewly net volume by activity day: 2 Mar +26000 · 4 Mar −2000 · 20 Mar −12000;
   by payment day: 2 Mar cohort +12000. Lumen 2 Mar +7500.
   Recon 2 Mar: ours 33500 (5 captures) vs processor file 27500 (4) → ch_8 in transit.

   Views: 'prompt', 'entities', 'oltp', 'ledger', 'star', 'authsql', 'netsql',
   'hot', 'fx', 'quiz', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, VW } from '../engine/schema2d.js';

const SLUG = 'case-payments';
const done = (aria, body, note) => assemble({ slug: SLUG, aria, body, note });
const link = (a, ai, b, bi, o = {}) => connector({ x: a.right, y: a.rowCy(ai), side: 'right' }, { x: b.left, y: b.rowCy(bi), side: 'left' }, o).svg;

export function renderCasePaymentsScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── prompt: the question, clarifying questions and agreed answers ─────── */
  if (view === 'prompt') {
    body += band(30, 24, 980, 92, 'The prompt', { sub: '“Design the data model for a payments platform like Stripe. Then: auth rate per card network per day, and net volume per merchant.”', delay: 0 });
    body += band(30, 140, 480, 350, 'Clarifying questions', { delay: 0.2 });
    body += band(530, 140, 480, 350, 'Agreed assumptions', { delay: 0.3 });
    const qa = [
      ['How many payments, how spiky?', '~1,000/s average, 10,000/s peak', 'gauge'],
      ['Which payment methods?', 'cards now, more methods later', 'app'],
      ['Which currencies?', 'USD only, for now', 'scale'],
      ['Who reads the data, and why?', 'merchants · finance · risk ops', 'search'],
      ['How fresh must it be?', 'money: exact, now · analytics: < 1 h', 'clock'],
      ['How much history?', 'every state change, kept for years', 'scroll'],
    ];
    qa.forEach(([q, a, ic], i) => {
      const y = 196 + i * 48;
      body += chip(270, y, q, { icon: 'search', iconVar: '--accent', w: 440, delay: 0.4 + i * 0.08 });
      body += chip(770, y, a, { icon: ic, iconVar: '--green', w: 440, delay: 0.5 + i * 0.08 });
    });
    body += caption(VW / 2, 535, 'Merchants: m_42 Brewly, m_51 Lumen Books. Ada pays Brewly $80.00 on 2 March 2026. Amounts in cents.', { delay: 1.2 });
    return done('The interview prompt, six clarifying questions and the agreed assumptions', body, snap.note);
  }

  /* ── entities: the nouns and their cardinality ─────────────────────────── */
  if (view === 'entities') {
    const m = tableCard(30, 200, { name: 'merchants', icon: 'home', tone: 'slate', w: 200, delay: 0,
      cols: [{ name: 'id', type: 'm_42', key: true }, { name: 'name', type: 'Brewly' }] });
    const cu = tableCard(30, 30, { name: 'customers', icon: 'app', tone: 'slate', w: 200, delay: 0.1,
      cols: [{ name: 'id', type: 'cus_ada', key: true }, { name: 'merchant_id', type: 'm_42', fk: true }] });
    const pi = tableCard(290, 100, { name: 'payment_intents', icon: 'target', tone: 'accent', w: 230, delay: 0.2,
      cols: [{ name: 'id', type: 'pi_1001', key: true }, { name: 'customer_id', type: 'cus_ada', fk: true }, { name: 'merchant_id', type: 'm_42', fk: true }] });
    const ch = tableCard(570, 100, { name: 'charges', icon: 'bolt', tone: 'amber', w: 200, delay: 0.3,
      cols: [{ name: 'id', type: 'ch_2', key: true }, { name: 'intent_id', type: 'pi_1001', fk: true }] });
    const rf = tableCard(820, 30, { name: 'refunds', icon: 'replay', tone: 'violet', w: 190, delay: 0.4,
      cols: [{ name: 'id', type: 're_1', key: true }, { name: 'charge_id', type: 'ch_2', fk: true }] });
    const dp = tableCard(820, 200, { name: 'disputes', icon: 'alert', tone: 'rose', w: 190, delay: 0.45,
      cols: [{ name: 'id', type: 'dp_1', key: true }, { name: 'charge_id', type: 'ch_4', fk: true }] });
    const po = tableCard(290, 300, { name: 'payouts', icon: 'download', tone: 'green', w: 230, delay: 0.5,
      cols: [{ name: 'id', type: 'po_9', key: true }, { name: 'merchant_id', type: 'm_42', fk: true }] });
    body += m.svg + cu.svg + pi.svg + ch.svg + rf.svg + dp.svg + po.svg;
    body += link(m, 0, pi, 2, { from: 'one', to: 'many', delay: 0.7 });
    body += link(cu, 0, pi, 1, { from: 'one', to: 'many', delay: 0.75 });
    body += link(pi, 0, ch, 1, { from: 'one', to: 'many', delay: 0.8 });
    body += link(ch, 0, rf, 1, { from: 'one', to: 'many', delay: 0.85 });
    body += link(ch, 0, dp, 1, { from: 'one', to: 'one', delay: 0.9 });
    body += link(m, 0, po, 1, { from: 'one', to: 'many', delay: 0.95 });
    body += chip(800, 350, 'write: create intent (idempotent)', { icon: 'bolt', iconVar: '--amber', w: 380, delay: 1.0 });
    body += chip(800, 395, 'read: intent by id · merchant’s list by time', { icon: 'search', iconVar: '--accent', w: 380, delay: 1.05 });
    body += chip(800, 440, 'batch: balance and payout per merchant', { icon: 'download', iconVar: '--green', w: 380, delay: 1.1 });
    body += chip(800, 485, 'batch: match processor file by ref', { icon: 'merge', iconVar: '--violet', w: 380, delay: 1.15 });
    body += caption(VW / 2, 555, 'One intent (what the customer owes) can have many charge attempts. Refunds and disputes hang off the charge that moved money.', { delay: 1.3 });
    return done('Entities of a payments platform with their cardinality and access patterns', body, snap.note);
  }

  /* ── oltp: intents with a state machine, charges, idempotency keys ─────── */
  if (view === 'oltp') {
    const pi = tableCard(30, 24, { name: 'payment_intents', icon: 'target', tone: 'accent', w: 300, delay: 0,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'merchant_id', type: 'text', fk: true },
        { name: 'customer_id', type: 'text', fk: true },
        { name: 'amount', type: 'bigint' },
        { name: 'currency', type: 'char(3)' },
        { name: 'status', type: 'text', hot: true },
        { name: 'version', type: 'int' },
      ] });
    const ch = tableCard(360, 24, { name: 'charges', icon: 'bolt', tone: 'amber', w: 300, delay: 0.15,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'intent_id', type: 'text', fk: true },
        { name: 'network', type: 'text' },
        { name: 'outcome', type: 'text' },
        { name: 'decline_code', type: 'text' },
        { name: 'processor_ref', type: 'UNIQUE', hot: true },
      ] });
    const ik = tableCard(690, 24, { name: 'idempotency_keys', icon: 'key', tone: 'violet', w: 320, delay: 0.3,
      cols: [
        { name: 'merchant_id', type: 'PK part', key: true },
        { name: 'key', type: 'PK part', key: true },
        { name: 'request_hash', type: 'bytea' },
        { name: 'response', type: 'jsonb' },
      ] });
    const rf = tableCard(690, 214, { name: 'refunds', icon: 'replay', tone: 'slate', w: 320, delay: 0.45,
      cols: [
        { name: 'id', type: 'text', key: true },
        { name: 'charge_id', type: 'text', fk: true },
        { name: 'amount', type: 'bigint' },
      ] });
    body += pi.svg + ch.svg + ik.svg + rf.svg;
    body += link(pi, 0, ch, 1, { from: 'one', to: 'many', delay: 0.6 });
    body += connector({ x: ch.right, y: ch.rowCy(0), side: 'right' }, { x: rf.left, y: rf.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    const S = ['requires_payment_method', 'processing', 'requires_capture', 'succeeded'];
    const xs = [150, 390, 620, 860], ws = [230, 150, 190, 150];
    S.forEach((s, i) => { body += chip(xs[i], 400, s, { icon: i === 3 ? 'check' : 'clock', iconVar: i === 3 ? '--green' : '--accent', w: ws[i], delay: 0.9 + i * 0.1 }); });
    for (let i = 0; i < 3; i++) {
      body += connector({ x: xs[i] + ws[i] / 2 + 4, y: 400, side: 'right' }, { x: xs[i + 1] - ws[i + 1] / 2 - 4, y: 400, side: 'left' }, { to: 'one', delay: 1.0 + i * 0.1 }).svg;
    }
    body += chip(270, 460, 'declined → back to requires_payment_method', { icon: 'replay', iconVar: '--amber', w: 420, delay: 1.3 });
    body += chip(760, 460, 'any open state → canceled', { icon: 'trash', iconVar: '--ink-2', w: 300, delay: 1.35 });
    body += chip(VW / 2, 510, 'UPDATE … SET status = ’succeeded’ WHERE id = ’pi_1001’ AND status = ’requires_capture’', { icon: 'lock', iconVar: '--violet', w: 700, delay: 1.45 });
    body += caption(VW / 2, 560, 'Ada’s pi_1001: ch_1 declined, ch_2 authorized, then captured. The status may only move along the arrows.', { delay: 1.6 });
    return done('OLTP tables: payment intents with a state machine, charges, idempotency keys, refunds', body, snap.note);
  }

  /* ── ledger: balanced postings underneath, and reconciliation ──────────── */
  if (view === 'ledger') {
    const p = tableCard(30, 20, { name: 'postings · Brewly', icon: 'scroll', tone: 'green', w: 380, delay: 0,
      cols: [
        { name: 'E1 · ext:card', type: '−8000' },
        { name: 'E1 · merchant:m_42', type: '+7738' },
        { name: 'E1 · fees:usd', type: '+262' },
        { name: 'E2 · merchant:m_42', type: '−2000' },
        { name: 'E2 · ext:card', type: '+2000' },
      ] });
    body += p.svg;
    body += chip(735, 50, 'E1 capture ch_2: −8000 + 7738 + 262 = 0', { icon: 'scale', iconVar: '--green', w: 520, delay: 0.4 });
    body += chip(735, 100, 'E2 refund re_1 (4 Mar): −2000 + 2000 = 0', { icon: 'replay', iconVar: '--violet', w: 520, delay: 0.5 });
    body += chip(735, 150, 'po_9 payout (5 Mar): merchant:m_42 → bank 23156', { icon: 'download', iconVar: '--accent', w: 520, delay: 0.6 });
    const ours = tableCard(30, 260, { name: 'our captures · 2 Mar', icon: 'database', tone: 'accent', w: 300, delay: 0.7,
      cols: [
        { name: 'ch_2', type: '8000' },
        { name: 'ch_3', type: '4500' },
        { name: 'ch_4', type: '12000' },
        { name: 'ch_6', type: '3000' },
        { name: 'ch_8', type: '6000', hot: true },
      ] });
    const file = tableCard(380, 260, { name: 'processor file · 2 Mar', icon: 'file', tone: 'slate', w: 300, delay: 0.85,
      cols: [
        { name: 'ref ch_2', type: '8000' },
        { name: 'ref ch_3', type: '4500' },
        { name: 'ref ch_4', type: '12000' },
        { name: 'ref ch_6', type: '3000' },
      ] });
    body += ours.svg + file.svg;
    body += chip(855, 300, 'matched: 4', { icon: 'check', iconVar: '--green', w: 290, delay: 1.0 });
    body += chip(855, 350, 'ours only: ch_8 (23:58, after cut-off)', { icon: 'clock', iconVar: '--amber', w: 290, delay: 1.1 });
    body += chip(855, 400, 'theirs only: 0', { icon: 'alert', iconVar: '--red', w: 290, delay: 1.2 });
    body += chip(855, 450, 'Σ 33500 vs 27500: Δ 6000', { icon: 'scale', iconVar: '--accent', w: 290, delay: 1.3 });
    body += caption(VW / 2, 545, 'Every money event is a balanced ledger entry. Each day the ledger is matched, row by row, against the processor’s file.', { delay: 1.5 });
    return done('Ledger postings under the payment, and a reconciliation against the processor file', body, snap.note);
  }

  /* ── star: analytics facts and dimensions ──────────────────────────────── */
  if (view === 'star') {
    const f = tableCard(360, 120, { name: 'fact_charge_attempt', icon: 'bolt', tone: 'amber', w: 320, delay: 0,
      cols: [
        { name: 'charge_id', type: 'degenerate' },
        { name: 'date_key', type: 'int', fk: true },
        { name: 'merchant_key', type: 'int', fk: true },
        { name: 'network_key', type: 'int', fk: true },
        { name: 'decline_key', type: 'int', fk: true },
        { name: 'outcome', type: 'text' },
        { name: 'amount', type: 'bigint' },
        { name: 'attempted_at', type: 'timestamp' },
      ] });
    const dm = tableCard(30, 30, { name: 'dim_merchant', icon: 'home', tone: 'slate', w: 280, delay: 0.2,
      cols: [
        { name: 'merchant_key', type: 'surrogate', key: true },
        { name: 'merchant_id', type: 'm_42' },
        { name: 'pricing_plan', type: 'SCD 2', hot: true },
        { name: 'valid_from', type: 'date' },
        { name: 'valid_to', type: 'date' },
      ] });
    const dd = tableCard(30, 300, { name: 'dim_date', icon: 'clock', tone: 'slate', w: 280, delay: 0.3,
      cols: [{ name: 'date_key', type: '20260302', key: true }, { name: 'day', type: 'date' }] });
    const dn = tableCard(730, 30, { name: 'dim_network', icon: 'globe', tone: 'slate', w: 280, delay: 0.35,
      cols: [{ name: 'network_key', type: 'int', key: true }, { name: 'name', type: 'visa' }] });
    const dc = tableCard(730, 180, { name: 'dim_decline', icon: 'alert', tone: 'slate', w: 280, delay: 0.4,
      cols: [{ name: 'decline_key', type: 'int', key: true }, { name: 'code', type: 'insufficient_funds' }, { name: 'soft', type: 'bool' }] });
    const fb = tableCard(730, 360, { name: 'fact_balance_txn', icon: 'scale', tone: 'green', w: 280, delay: 0.5,
      cols: [{ name: 'type', type: 'capture …' }, { name: 'amount', type: 'signed' }, { name: 'charge_date', type: 'date' }] });
    body += f.svg + dm.svg + dd.svg + dn.svg + dc.svg + fb.svg;
    body += connector({ x: dm.right, y: dm.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(2), side: 'left' }, { from: 'one', to: 'many', delay: 0.7 }).svg;
    body += connector({ x: dd.right, y: dd.rowCy(0), side: 'right' }, { x: f.left, y: f.rowCy(1), side: 'left' }, { from: 'one', to: 'many', delay: 0.75 }).svg;
    body += connector({ x: dn.left, y: dn.rowCy(0), side: 'left' }, { x: f.right, y: f.rowCy(3), side: 'right' }, { from: 'one', to: 'many', delay: 0.8 }).svg;
    body += connector({ x: dc.left, y: dc.rowCy(0), side: 'left' }, { x: f.right, y: f.rowCy(4), side: 'right' }, { from: 'one', to: 'many', delay: 0.85 }).svg;
    body += chip(520, 452, 'grain: one row per authorization attempt', { icon: 'target', iconVar: '--amber', w: 330, delay: 1.0 });
    body += chip(520, 497, 'partition DATE(attempted_at) · cluster merchant', { icon: 'layers', iconVar: '--accent', w: 360, delay: 1.1 });
    body += chip(170, 475, 'fact_payment: accumulating', { icon: 'listOrdered', iconVar: '--violet', w: 270, delay: 1.2 });
    body += caption(VW / 2, 560, 'Two transaction facts (attempts, money movements) and one accumulating snapshot (one row per intent), sharing dimensions.', { delay: 1.4 });
    return done('A star schema for payments analytics', body, snap.note);
  }

  /* ── authsql: authorization rate per network per day ───────────────────── */
  if (view === 'authsql') {
    const a = tableCard(30, 24, { name: 'fact_charge_attempt · 2 Mar', icon: 'bolt', tone: 'amber', w: 380, delay: 0,
      cols: [
        { name: 'ch_1 · visa', type: 'declined' },
        { name: 'ch_2 · visa', type: 'authorized' },
        { name: 'ch_3 · mastercard', type: 'authorized' },
        { name: 'ch_4 · visa', type: 'authorized' },
        { name: 'ch_5 · amex', type: 'declined' },
        { name: 'ch_6 · amex', type: 'authorized' },
        { name: 'ch_7 · mastercard', type: 'blocked (risk)', hot: true },
        { name: 'ch_8 · visa', type: 'authorized' },
      ] });
    const r = tableCard(460, 24, { name: 'auth_rate · 2 Mar', icon: 'target', tone: 'green', w: 340, delay: 0.4,
      cols: [
        { name: 'visa', type: '3 / 4 = 75%' },
        { name: 'mastercard', type: '1 / 1 = 100%' },
        { name: 'amex', type: '1 / 2 = 50%' },
      ] });
    body += a.svg + r.svg;
    body += chip(725, 230, 'blocked counted as sent: mastercard 1 / 2 = 50%', { icon: 'alert', iconVar: '--red', w: 520, delay: 0.7 });
    body += chip(725, 280, 'per intent instead: amex 1 / 1 = 100%', { icon: 'target', iconVar: '--amber', w: 520, delay: 0.8 });
    body += chip(725, 330, 'ch_1 → ch_2: one intent, two attempts', { icon: 'replay', iconVar: '--accent', w: 520, delay: 0.9 });
    body += chip(725, 380, 'day = UTC for network ops', { icon: 'clock', iconVar: '--violet', w: 520, delay: 1.0 });
    body += caption(VW / 2, 545, 'Numerator: authorized. Denominator: attempts the network actually decided on (authorized + declined).', { delay: 1.2 });
    return done('Authorization rate per card network for 2 March', body, snap.note);
  }

  /* ── netsql: net volume per merchant per day, two date choices ─────────── */
  if (view === 'netsql') {
    const t = tableCard(30, 24, { name: 'fact_balance_txn · Brewly', icon: 'scale', tone: 'green', w: 400, delay: 0,
      cols: [
        { name: 'ch_2 · capture · 2 Mar', type: '+8000' },
        { name: 'ch_4 · capture · 2 Mar', type: '+12000' },
        { name: 'ch_8 · capture · 2 Mar', type: '+6000' },
        { name: 're_1 · refund · 4 Mar', type: '−2000' },
        { name: 'dp_1 · dispute · 20 Mar', type: '−12000' },
        { name: 'dp_1 · dispute_fee · 20 Mar', type: '−1500', ghost: true },
      ] });
    const act = tableCard(470, 24, { name: 'by activity day', icon: 'clock', tone: 'accent', w: 260, delay: 0.4,
      cols: [{ name: '2 Mar', type: '+26000' }, { name: '4 Mar', type: '−2000' }, { name: '20 Mar', type: '−12000' }] });
    const coh = tableCard(760, 24, { name: 'by payment day', icon: 'layers', tone: 'violet', w: 250, delay: 0.55,
      cols: [{ name: '2 Mar cohort', type: '+12000' }] });
    body += t.svg + act.svg + coh.svg;
    body += chip(740, 230, 'activity view: past days never change', { icon: 'lock', iconVar: '--accent', w: 520, delay: 0.8 });
    body += chip(740, 280, 'payment-day view: moves for months (disputes)', { icon: 'replay', iconVar: '--violet', w: 520, delay: 0.9 });
    body += chip(740, 330, 'dispute fee is a fee, not volume', { icon: 'alert', iconVar: '--amber', w: 520, delay: 1.0 });
    body += chip(740, 380, 'Lumen m_51 · 2 Mar: +7500', { icon: 'home', iconVar: '--ink-2', w: 520, delay: 1.1 });
    body += chip(230, 330, 'net = captures − refunds − disputes', { icon: 'scale', iconVar: '--green', w: 400, delay: 1.2 });
    body += caption(VW / 2, 545, 'Same rows, two honest answers: $260 − $20 − $120 spread over three days, or $120.00 for 2 March’s payments.', { delay: 1.4 });
    return done('Net volume for Brewly by activity day and by payment day', body, snap.note);
  }

  /* ── hot: a hot merchant's balance row, split into sub-accounts ────────── */
  if (view === 'hot') {
    body += band(30, 24, 470, 300, 'One balance row', { sub: 'TixNow m_77 · ticket drop at 10:00', delay: 0 });
    body += band(540, 24, 470, 300, 'Sixteen sub-accounts', { sub: 'merchant:m_77:00 … :15, summed on read', delay: 0.1 });
    const one = tableCard(70, 110, { name: 'account_balances', icon: 'database', tone: 'rose', w: 390, delay: 0.3,
      cols: [{ name: 'merchant:m_77', type: 'locked ~2 ms per commit', hot: true }] });
    const sub = tableCard(580, 110, { name: 'm_77 sub-accounts', icon: 'layers', tone: 'green', w: 390, delay: 0.4,
      cols: [
        { name: 'merchant:m_77:00', type: '~1/16 of writes' },
        { name: 'merchant:m_77:01', type: '~1/16 of writes' },
        { name: 'merchant:m_77:15', type: '~1/16 of writes' },
      ] });
    body += one.svg + sub.svg;
    body += chip(265, 250, '≈ 500 commits/s max', { icon: 'alert', iconVar: '--red', w: 260, delay: 0.6 });
    body += chip(775, 280, '≈ 8,000 commits/s', { icon: 'check', iconVar: '--green', w: 260, delay: 0.7 });
    body += chip(275, 380, 'peak: 3,000 payments/s for 10 min', { icon: 'gauge', iconVar: '--amber', w: 440, delay: 0.8 });
    body += chip(275, 430, 'shard OLTP by intent id, not merchant', { icon: 'split', iconVar: '--accent', w: 440, delay: 0.9 });
    body += chip(765, 380, 'list by merchant: index (merchant_id, created_at)', { icon: 'search', iconVar: '--accent', w: 440, delay: 1.0 });
    body += chip(765, 430, 'auth-rate dashboard: per-minute rollup', { icon: 'gauge', iconVar: '--violet', w: 440, delay: 1.1 });
    body += caption(VW / 2, 540, 'Postings still append freely. The cached balance is the hot row, so spread it out or compute it asynchronously.', { delay: 1.3 });
    return done('A hot merchant balance row split into sixteen sub-accounts', body, snap.note);
  }

  /* ── fx: multi-currency settlement ─────────────────────────────────────── */
  if (view === 'fx') {
    const c = tableCard(30, 24, { name: 'charges · ch_9', icon: 'bolt', tone: 'amber', w: 320, delay: 0,
      cols: [
        { name: 'amount', type: '5000' },
        { name: 'currency', type: 'eur', hot: true },
      ] });
    const b = tableCard(30, 180, { name: 'fact_balance_txn · ch_9', icon: 'scale', tone: 'green', w: 320, delay: 0.2,
      cols: [
        { name: 'amount', type: '5425' },
        { name: 'currency', type: 'usd' },
        { name: 'source_amount', type: '5000' },
        { name: 'source_currency', type: 'eur' },
        { name: 'fx_rate', type: '1.0850', hot: true },
      ] });
    body += c.svg + b.svg;
    body += connector({ x: c.right, y: c.rowCy(0), side: 'right' }, { x: b.right, y: b.rowCy(2), side: 'right' }, { bow: 60, to: 'many', delay: 0.5 }).svg;
    body += band(420, 24, 590, 120, 'EUR leg', { sub: 'ext:card:eur −5000 · fx:eur +5000 → Σ = 0', delay: 0.4 });
    body += band(420, 160, 590, 120, 'USD leg', { sub: 'fx:usd −5425 · merchant:m_42:usd +5425 → Σ = 0', delay: 0.5 });
    body += chip(715, 112, '€50.00 presented by Chloé', { icon: 'app', iconVar: '--violet', w: 300, delay: 0.7 });
    body += chip(715, 248, '€50.00 × 1.0850 = $54.25 settled', { icon: 'scale', iconVar: '--green', w: 300, delay: 0.8 });
    body += chip(715, 330, 'merchant_balances PK (merchant_id, currency)', { icon: 'key', iconVar: '--amber', w: 500, delay: 0.9 });
    body += chip(715, 380, 'net volume: GROUP BY currency, never Σ eur + usd', { icon: 'alert', iconVar: '--red', w: 500, delay: 1.0 });
    body += chip(715, 430, 'new method (SEPA debit): processing for days', { icon: 'clock', iconVar: '--accent', w: 500, delay: 1.1 });
    body += caption(VW / 2, 545, 'Presentment currency on the charge, settlement currency on the money movement, the rate stored with it.', { delay: 1.3 });
    return done('A EUR payment settled in USD: two currency legs and the rate stored', body, snap.note);
  }

  /* ── quiz: interviewer follow-ups pinned to the model ──────────────────── */
  if (view === 'quiz') {
    const cards = [
      ['idempotency_keys', 'key', 'violet', 'retry with a new body?'],
      ['payment_intents', 'target', 'accent', 'two captures at once?'],
      ['fact_charge_attempt', 'bolt', 'amber', 'which denominator?'],
      ['fact_balance_txn', 'scale', 'green', 'a dispute in May?'],
    ];
    cards.forEach(([n, ic, tone, q], i) => {
      const x = 30 + i * 250;
      body += tableCard(x, 60, { name: n, icon: ic, tone, w: 230, delay: i * 0.12, cols: [{ name: 'follow-up', type: `Q${i + 1}` }] }).svg;
      body += chip(x + 115, 200, q, { icon: 'search', iconVar: '--accent', w: 220, delay: 0.5 + i * 0.12 });
    });
    body += chip(VW / 2, 300, 'answer from the model you drew: name the table, the key, the rule', { icon: 'target', iconVar: '--green', w: 560, delay: 1.1 });
    body += caption(VW / 2, 545, 'Four follow-ups an interviewer fires once the schema is on the board. Try them below.', { delay: 1.3 });
    return done('Interviewer follow-up questions pinned to the tables of the model', body, snap.note);
  }

  /* ── recap: rubric ─────────────────────────────────────────────────────── */
  body += band(30, 24, 480, 360, 'Strong answer', { sub: 'what the interviewer writes down', delay: 0 });
  body += band(530, 24, 480, 360, 'Weak answer', { sub: 'what costs the round', delay: 0.1 });
  const strong = ['intent ≠ charge: one intent, many attempts', 'status machine with guarded UPDATEs', 'idempotency key per merchant, same txn', 'ledger underneath, balances derived', 'metric defined before SQL: denominator, day'];
  const weak = ['one payments table with a status', 'balance column UPDATEd in place', 'retries create a second charge', 'auth rate over every row, any status', 'SUM across currencies'];
  strong.forEach((t, i) => { body += chip(270, 110 + i * 54, t, { icon: 'check', iconVar: '--green', w: 440, delay: 0.3 + i * 0.08 }); });
  weak.forEach((t, i) => { body += chip(770, 110 + i * 54, t, { icon: 'alert', iconVar: '--red', w: 440, delay: 0.4 + i * 0.08 }); });
  body += chip(180, 440, 'mistake 1: money as a float', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.0 });
  body += chip(520, 440, 'mistake 2: no reconciliation', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.1 });
  body += chip(860, 440, 'mistake 3: no ’which day?’', { icon: 'alert', iconVar: '--amber', w: 290, delay: 1.2 });
  body += caption(VW / 2, 540, 'Intents, charges, refunds, disputes, payouts on a ledger; two facts and a snapshot for analytics.', { delay: 1.4 });
  return done('Rubric: strong versus weak answers and the three common mistakes', body, snap.note);
}
