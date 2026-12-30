/* ledger-money-modeling-scene.js — "Money & Ledgers" on the flat schema canvas
   (engine/schema2d.js).

   One story, amounts in cents (JPY in yen):
     E1 ext:card −10000, ada:usd +10000
     E2 ada:usd −2550, ben:usd +2500, fees:usd +50     (idem_key pay-7f3)
     E3 fees:usd −50, ada:usd +50                      (reverses E2 fee)
     E4 ada:usd −1000, fx:usd +1000, fx:jpy −1512, ada:jpy +1512  (@ 151.20)
   Ada: $74.50 after E2, $75.00 after E3, $65.00 + ¥1,512 after E4.

   Views: 'naive', 'crash', 'double', 'idem', 'reverse', 'fx', 'balances',
   'drift', 'recap'. Unknown → recap. */

import { tableCard, connector, chip, band, caption, assemble, esc, VW } from '../engine/schema2d.js';

const SLUG = 'ledger-money-modeling';
const done = (aria, body, note) => assemble({ slug: SLUG, aria, body, note });

/* give one row/label (found by its exact text) a data-key so beats can use '#key' */
function keyText(svg, text, key) {
  return svg.replace(`>${esc(text)}</text>`, ` data-key="${key}">${esc(text)}</text>`);
}

/* the three core tables, in a row across the top */
function coreTables(y, delay = 0) {
  const a = tableCard(30, y, { name: 'accounts', icon: 'app', tone: 'slate', w: 300, delay,
    cols: [
      { name: 'id', type: 'text', key: true },
      { name: 'currency', type: 'char(3)' },
      { name: 'kind', type: 'text' },
    ] });
  const j = tableCard(370, y, { name: 'journal_entries', icon: 'scroll', tone: 'violet', w: 300, delay: delay + 0.15,
    cols: [
      { name: 'id', type: 'bigint', key: true },
      { name: 'idem_key', type: 'text' },
      { name: 'created_at', type: 'timestamptz' },
    ] });
  const p = tableCard(710, y, { name: 'postings', icon: 'listOrdered', tone: 'accent', w: 300, delay: delay + 0.3,
    cols: [
      { name: 'entry_id', type: 'bigint', fk: true },
      { name: 'account_id', type: 'text', fk: true },
      { name: 'amount', type: 'bigint', hot: true },
      { name: 'currency', type: 'char(3)' },
    ] });
  const link = connector({ x: j.right, y: j.rowCy(0), side: 'right' }, { x: p.left, y: p.rowCy(0), side: 'left' }, { from: 'one', to: 'many', delay: delay + 0.6 }).svg;
  return { a, j, p, svg: a.svg + j.svg + p.svg + link };
}

export function renderLedgerMoneyModelingScene(snap) {
  const view = snap.view || 'recap';
  let body = '';

  /* ── naive: a balance column and three UPDATEs ─────────────────────────── */
  if (view === 'naive') {
    const w = tableCard(40, 50, { name: 'wallets', icon: 'database', tone: 'accent', w: 320, delay: 0,
      cols: [
        { name: 'user_id', type: 'text', key: true },
        { name: 'balance', type: 'numeric(12,2)', hot: true },
      ] });
    const r = tableCard(40, 230, { name: 'wallet rows', icon: 'listOrdered', tone: 'slate', w: 320, delay: 0.3,
      cols: [
        { name: 'ada', type: '$74.50' },
        { name: 'ben', type: '$25.00' },
        { name: 'house', type: '$0.50' },
      ] });
    body += w.svg + r.svg;
    body += chip(720, 110, '① ada: balance − 25.50', { icon: 'bolt', iconVar: '--amber', w: 300, delay: 0.6 });
    body += chip(720, 170, '② ben: balance + 25.00', { icon: 'bolt', iconVar: '--amber', w: 300, delay: 0.75 });
    body += chip(720, 230, '③ house: balance + 0.50', { icon: 'bolt', iconVar: '--amber', w: 300, delay: 0.9 });
    body += chip(720, 340, 'the row holds the result, not the story', { icon: 'alert', iconVar: '--red', w: 340, delay: 1.1 });
    body += caption(VW / 2, 530, 'Ada topped up $100 and paid Ben $25 plus a $0.50 fee. Three UPDATEs later, only the results remain.', { delay: 1.3 });
    return done('A wallets table with a balance column, changed by UPDATEs', body, snap.note);
  }

  /* ── crash: debit lands, credit is lost ────────────────────────────────── */
  if (view === 'crash') {
    body += band(30, 40, 980, 120, 'payment P-1 · ada pays ben $25 + $0.50 fee', { delay: 0 });
    body += chip(230, 115, '① ada − 25.50', { icon: 'check', iconVar: '--green', w: 180, delay: 0.3 });
    body += chip(520, 115, '② ben + 25.00', { icon: 'bolt', iconVar: '--amber', w: 180, delay: 0.45 });
    body += chip(810, 115, '③ house + 0.50', { icon: 'bolt', iconVar: '--amber', w: 180, delay: 0.6 });
    const r = tableCard(40, 210, { name: 'wallet rows', icon: 'listOrdered', tone: 'rose', w: 320, delay: 0.7,
      cols: [
        { name: 'ada', type: '$74.50', hot: true },
        { name: 'ben', type: '$0.00' },
        { name: 'house', type: '$0.00' },
      ] });
    body += r.svg;
    body += chip(720, 240, 'Σ wallets: $100.00 → $74.50', { icon: 'scale', iconVar: '--red', w: 330, delay: 0.9 });
    body += chip(720, 290, 'no row says where $25.50 went', { icon: 'alert', iconVar: '--red', w: 330, delay: 1.0 });
    body += chip(720, 370, 'ticket: “Ben never got my $25”', { icon: 'app', iconVar: '--amber', w: 330, delay: 1.1 });
    body += chip(720, 420, 'bank statement ≠ Σ wallets', { icon: 'book', iconVar: '--amber', w: 330, delay: 1.2 });
    body += caption(VW / 2, 540, 'The debit committed, the credits did not. Every row looks valid, yet $25.50 has left the system without a trace.', { delay: 1.4 });
    return done('A payment that crashes halfway through three UPDATEs', body, snap.note);
  }

  /* ── double: accounts, journal entries, postings; E1 and E2 ────────────── */
  if (view === 'double') {
    const c = coreTables(30);
    body += c.svg;
    const rows = tableCard(30, 250, { name: 'ledger rows', icon: 'scroll', tone: 'green', w: 380, delay: 0.7,
      cols: [
        { name: 'E1 · ext:card', type: '−10000' },
        { name: 'E1 · ada:usd', type: '+10000' },
        { name: 'E2 · ada:usd', type: '−2550' },
        { name: 'E2 · ben:usd', type: '+2500' },
        { name: 'E2 · fees:usd', type: '+50' },
      ] });
    body += rows.svg;
    body += chip(720, 300, 'E1: −10000 + 10000 = 0', { icon: 'scale', iconVar: '--green', w: 300, delay: 1.0 });
    body += chip(720, 380, 'E2: −2550 + 2500 + 50 = 0', { icon: 'scale', iconVar: '--green', w: 300, delay: 1.1 });
    body += chip(720, 440, 'rule: every entry’s postings sum to 0', { icon: 'check', iconVar: '--accent', w: 340, delay: 1.2 });
    body += caption(VW / 2, 545, 'Amounts are cents. Money only moves between accounts, so the total in the system never changes by accident.', { delay: 1.4 });
    return done('Double-entry ledger tables with the postings of two entries', body, snap.note);
  }

  /* ── idem: idempotency key on journal entries ──────────────────────────── */
  if (view === 'idem') {
    const j = tableCard(40, 40, { name: 'journal_entries', icon: 'scroll', tone: 'violet', w: 330, delay: 0,
      cols: [
        { name: 'id', type: 'bigint', key: true },
        { name: 'idem_key', type: 'text UNIQUE', hot: true },
        { name: 'request_hash', type: 'bytea' },
        { name: 'created_at', type: 'timestamptz' },
      ] });
    const e = tableCard(40, 270, { name: 'entry rows', icon: 'listOrdered', tone: 'slate', w: 330, delay: 0.3,
      cols: [
        { name: 'E1', type: 'topup-a1' },
        { name: 'E2', type: 'pay-7f3' },
      ] });
    body += j.svg + e.svg;
    body += chip(710, 80, 'POST /payments  Idempotency-Key: pay-7f3', { icon: 'bolt', iconVar: '--accent', w: 400, delay: 0.5 });
    body += chip(710, 150, 'response lost → app retries', { icon: 'replay', iconVar: '--amber', w: 400, delay: 0.7 });
    body += chip(710, 220, 'same key → ON CONFLICT → return E2', { icon: 'key', iconVar: '--green', w: 400, delay: 0.9 });
    body += chip(710, 290, 'same key, different amount → reject', { icon: 'alert', iconVar: '--red', w: 400, delay: 1.0 });
    body += chip(710, 400, 'without a key: E2 twice, Ada pays $51.00', { icon: 'alert', iconVar: '--red', w: 400, delay: 1.1 });
    body += caption(VW / 2, 540, 'Each entry is balanced either way. The idempotency key makes sure there is exactly one entry per payment.', { delay: 1.3 });
    return done('An idempotency key on journal entries turns a retry into a lookup', body, snap.note);
  }

  /* ── reverse: E3 reverses E2's fee ─────────────────────────────────────── */
  if (view === 'reverse') {
    const rows = tableCard(40, 40, { name: 'ledger rows', icon: 'scroll', tone: 'green', w: 380, delay: 0,
      cols: [
        { name: 'E2 · ada:usd', type: '−2550' },
        { name: 'E2 · ben:usd', type: '+2500' },
        { name: 'E2 · fees:usd', type: '+50' },
        { name: 'E3 · fees:usd', type: '−50', hot: true },
        { name: 'E3 · ada:usd', type: '+50', hot: true },
      ] });
    body += rows.svg;
    body += chip(rows.cx, 300, 'E3.reverses = E2', { icon: 'replay', iconVar: '--violet', w: 220, delay: 0.6 });
    body += chip(750, 70, 'UPDATE postings SET amount = 0 …', { icon: 'alert', iconVar: '--red', w: 360, delay: 0.5 });
    body += chip(750, 125, 'DELETE FROM postings …', { icon: 'trash', iconVar: '--red', w: 360, delay: 0.6 });
    body += chip(750, 180, 'REVOKE UPDATE, DELETE ON postings', { icon: 'lock', iconVar: '--accent', w: 360, delay: 0.7 });
    body += chip(750, 300, 'ada:usd: 10000 − 2550 + 50 = 7500', { icon: 'scale', iconVar: '--green', w: 360, delay: 0.9 });
    body += caption(VW / 2, 540, 'The fee was charged and later refunded, and the ledger shows both. Nothing is ever edited in place.', { delay: 1.2 });
    return done('A reversing entry E3 refunds the fee of E2', body, snap.note);
  }

  /* ── fx: one leg per currency through a clearing account ───────────────── */
  if (view === 'fx') {
    body += band(30, 30, 470, 290, 'USD leg', { sub: 'Σ = 0 cents', delay: 0 });
    body += band(540, 30, 470, 290, 'JPY leg', { sub: 'Σ = 0 yen', delay: 0.1 });
    const u = tableCard(55, 95, { name: 'USD postings', icon: 'listOrdered', tone: 'accent', w: 420, delay: 0.3,
      cols: [
        { name: 'E4 · ada:usd', type: '−1000' },
        { name: 'E4 · fx:usd', type: '+1000' },
      ] });
    const y = tableCard(565, 95, { name: 'JPY postings', icon: 'listOrdered', tone: 'violet', w: 420, delay: 0.5,
      cols: [
        { name: 'E4 · fx:jpy', type: '−1512' },
        { name: 'E4 · ada:jpy', type: '+1512' },
      ] });
    body += u.svg + y.svg;
    body += chip(u.cx, 270, 'ada:usd 6500 → $65.00', { icon: 'app', iconVar: '--green', w: 260, delay: 0.8 });
    body += chip(y.cx, 270, 'ada:jpy 1512 → ¥1,512', { icon: 'app', iconVar: '--green', w: 260, delay: 0.9 });
    body += chip(VW / 2, 370, '$10.00 × 151.20 = ¥1,512 · rate stored on E4', { icon: 'scale', iconVar: '--accent', w: 420, delay: 1.0 });
    body += chip(VW / 2, 420, 'fx clearing: +$10.00 and −¥1,512, settled later', { icon: 'merge', iconVar: '--amber', w: 420, delay: 1.1 });
    body += chip(VW / 2, 470, 'minor units: USD 2 · JPY 0 · BHD 3', { icon: 'grid', iconVar: '--violet', w: 420, delay: 1.2 });
    body += caption(VW / 2, 545, 'Never add cents to yen. Each currency balances on its own; the clearing account carries the conversion.', { delay: 1.4 });
    return done('A currency conversion with one balanced leg per currency', body, snap.note);
  }

  /* ── balances: derived SUM vs cached row with a version ────────────────── */
  if (view === 'balances') {
    const p = tableCard(40, 40, { name: 'ada:usd postings', icon: 'listOrdered', tone: 'accent', w: 330, delay: 0,
      cols: [
        { name: 'E1', type: '+10000' },
        { name: 'E2', type: '−2550' },
        { name: 'E3', type: '+50' },
        { name: 'E4', type: '−1000' },
      ] });
    const b = tableCard(640, 40, { name: 'account_balances', icon: 'database', tone: 'violet', w: 360, delay: 0.3,
      cols: [
        { name: 'account_id', type: 'text', key: true },
        { name: 'balance', type: 'bigint' },
        { name: 'version', type: 'bigint' },
      ] });
    let cached = tableCard(640, 200, { name: 'cached row', icon: 'grid', tone: 'slate', w: 360, delay: 0.5,
      cols: [{ name: 'ada:usd', type: '6500 · v4' }] }).svg;
    cached = keyText(cached, 'ada:usd', 'balrow');
    body += p.svg + b.svg + cached;
    body += chip(p.cx, 260, 'SUM(amount) = 6500 → $65.00', { icon: 'scale', iconVar: '--green', w: 300, delay: 0.7 });
    body += chip(VW / 2, 340, 'UPDATE … SET balance = balance − 1000, version = version + 1', { icon: 'bolt', iconVar: '--amber', w: 520, delay: 0.9 });
    body += chip(VW / 2, 385, '… WHERE account_id = ’ada:usd’ AND balance >= 1000', { icon: 'target', iconVar: '--accent', w: 520, delay: 1.0 });
    body += chip(VW / 2, 450, 'hot account: fees:usd gets a posting on every payment', { icon: 'alert', iconVar: '--red', w: 520, delay: 1.1 });
    body += caption(VW / 2, 540, 'Derived balances are always right; cached ones are fast. Write the cache in the same transaction as the postings.', { delay: 1.3 });
    return done('A balance derived by SUM, and a cached balance row with a version', body, snap.note);
  }

  /* ── drift: float32 vs float64 vs integer cents ────────────────────────── */
  if (view === 'drift') {
    body += chip(VW / 2, 50, 'add $0.10 one million times', { icon: 'replay', iconVar: '--accent', w: 300, delay: 0 });
    const cols = [
      { t: 'float32', s: 'SQL real', c: ['0.1 is stored as 0.100000001…', 'sum: $100,958.34', 'off by $958.34'], v: ['--amber', '--red', '--red'] },
      { t: 'float64', s: 'double precision, JS number', c: ['0.1 is 0.1000000000000000055…', 'sum: $100,000.0000013', 'off by $0.0000013'], v: ['--amber', '--amber', '--amber'] },
      { t: 'bigint cents', s: 'or exact numeric', c: ['10 cents is exactly 10', 'sum: 10,000,000 ¢ = $100,000.00', 'off by $0'], v: ['--green', '--green', '--green'] },
    ];
    const W = 312, G = 22, X0 = (VW - (W * 3 + G * 2)) / 2;
    cols.forEach((c, i) => {
      const x = X0 + i * (W + G);
      body += band(x, 90, W, 310, c.t, { sub: c.s, delay: 0.2 + i * 0.12 });
      c.c.forEach((t, j) => {
        const ic = j === 0 ? 'search' : j === 1 ? 'scale' : (i === 2 ? 'check' : 'alert');
        body += chip(x + W / 2, 190 + j * 70, t, { icon: ic, iconVar: c.v[j], w: 290, delay: 0.5 + i * 0.12 + j * 0.06 });
      });
    });
    body += caption(VW / 2, 470, '0.1 + 0.2 = 0.30000000000000004 in every language that uses float64.', { delay: 1.3 });
    body += caption(VW / 2, 530, 'Floats round on every addition. Integer minor units never do, so totals reconcile to the cent.', { delay: 1.4 });
    return done('Adding ten cents a million times in float32, float64 and integer cents', body, snap.note);
  }

  /* ── recap ─────────────────────────────────────────────────────────────── */
  const c = coreTables(30);
  body += c.svg;
  const b = tableCard(30, 250, { name: 'account_balances', icon: 'database', tone: 'violet', w: 300, delay: 0.6,
    cols: [
      { name: 'account_id', type: 'text', key: true },
      { name: 'balance', type: 'bigint' },
      { name: 'version', type: 'bigint' },
    ] });
  body += b.svg;
  body += chip(690, 270, 'Σ postings = 0 per entry, per currency', { icon: 'scale', iconVar: '--green', w: 420, delay: 0.9 });
  body += chip(690, 320, 'append-only: correct with a reversing entry', { icon: 'replay', iconVar: '--violet', w: 420, delay: 1.0 });
  body += chip(690, 370, 'idem_key UNIQUE on journal_entries', { icon: 'key', iconVar: '--amber', w: 420, delay: 1.1 });
  body += chip(690, 420, 'bigint minor units + currency', { icon: 'grid', iconVar: '--accent', w: 420, delay: 1.2 });
  body += chip(205, 440, 'balance = SUM(postings), cached with a version', { icon: 'database', iconVar: '--violet', w: 380, delay: 1.3 });
  body += caption(VW / 2, 540, 'Ada: E1 +$100, E2 −$25.50, E3 +$0.50, E4 −$10.00 → ¥1,512. Balances $65.00 and ¥1,512, all from postings.', { delay: 1.5 });
  return done('Recap of the double-entry wallet ledger', body, snap.note);
}
