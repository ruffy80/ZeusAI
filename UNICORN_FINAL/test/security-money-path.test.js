'use strict';
/** Security hardening PR-A: money-path negative tests. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.CUSTOM_INVOICE_SIGNING_SECRET = 'test-custom-secret-0123456789';
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-snm-'));
process.env.BTC_INVOICE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-inv-'));

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

test('BTC verifier: replayed output, pre-invoice tx and expired invoice are rejected', () => {
  const verifier = require('../backend/modules/btcPaymentVerifier');
  const inv = {
    id: 7,
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-01-01T01:00:00.000Z',
  };
  const txAt = (iso) => ({ txid: 'abc123', status: { confirmed: true, block_time: Math.floor(Date.parse(iso) / 1000) } });
  assert.equal(verifier.isEligibleTx(inv, txAt('2026-01-01T00:30:00Z'), 0, new Set()).ok, true);
  const seen = new Set([verifier.seenKey('abc123', 0)]);
  assert.equal(verifier.isEligibleTx(inv, txAt('2026-01-01T00:30:00Z'), 0, seen).reason, 'replayed_output');
  assert.equal(verifier.isEligibleTx(inv, txAt('2025-12-31T23:00:00Z'), 1, new Set()).reason, 'tx_before_invoice');
  assert.equal(verifier.isEligibleTx(inv, txAt('2026-01-01T02:00:00Z'), 1, new Set()).reason, 'tx_after_expiry');
});

test('handlePaid refuses unpaid and underpaid-canonical invoices, receipts paid ones', () => {
  const sales = require('../backend/modules/salesOrchestrator');
  const base = { id: 'sec-test-' + crypto.randomBytes(4).toString('hex'), service: 'instant-website-audit', metadata: { totalUsd: 49 } };
  assert.equal(sales.handlePaid({ ...base, status: 'pending', priceUsd: 44.1 }).error, 'invoice_not_paid');
  assert.equal(sales.handlePaid({ ...base, status: 'paid', priceUsd: 1 }).error, 'invoice_underpaid_canonical');
  const ok = sales.handlePaid({ ...base, status: 'paid', priceUsd: 44.1, txid: 'tx-sec-1' });
  assert.equal(ok.ok, true);
  assert.ok(ok.activation.receipt, 'signed payment receipt issued');
  const signer = require('../backend/modules/witness/signer');
  assert.equal(signer.verifyContract(ok.activation.receipt), true);
});

test('custom invoice token: owner-signed only, tamper/expiry rejected', () => {
  const upr = require('../src/commerce/universal-payment-rails');
  const tok = upr.mintCustomInvoiceToken(123.45, 600);
  assert.deepEqual(upr.verifyCustomInvoiceToken(tok).amountUsd, 123.45);
  const [body, sig] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ amountUsd: 1, exp: 9999999999 })).toString('base64url') + '.' + sig;
  assert.equal(upr.verifyCustomInvoiceToken(forged).ok, false);
  assert.equal(upr.verifyCustomInvoiceToken('').ok, false);
  assert.equal(upr.verifyCustomInvoiceToken(body + '.' + sig.slice(0, -2) + 'aa').ok, false);
});

test('sovereign checkout: preorder non-eligible, custom without token, unknown dropship rejected', async () => {
  const sov = require('../src/site/sovereign-commerce');
  const ctx = { buildSnapshot: () => ({ services: [
    { id: 'instant-website-audit', name: 'Website Audit', price: 49, preorderEligible: false },
  ] }) };
  const pre = await sov.createOrder(ctx, { serviceId: 'instant-website-audit', email: 'a@example.com', preorder: true, rail: 'paypal' });
  assert.equal(pre.error, 'preorder_not_eligible');
  const custom = await sov.createOrder({}, { serviceId: 'custom', amountUsd: 1, email: 'a@example.com' });
  assert.equal(custom.error, 'custom_token_required');
  const drop = await sov.createOrder({}, { serviceId: 'dropship:no-such-product-xyz', amountUsd: 1, email: 'a@example.com' });
  assert.equal(drop.error, 'dropship_price_unavailable');
});

test('fake referral code gets no discount and cannot redeem; clawback works', async () => {
  const sov = require('../src/site/sovereign-commerce');
  const fake = 'ZEUS-FAKE' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const res = await sov.createOrder({}, { serviceId: 'instant-website-audit', email: 'b@example.com', rail: 'paypal', ref: fake });
  if (res && res.order) {
    assert.ok(res.order.subtotal_fiat >= 48.99, 'no referral discount for unknown code, got ' + res.order.subtotal_fiat);
    assert.ok(!res.order.meta || !res.order.meta.commercialRef, 'no commercialRef for fake code');
  }
  const refEng = require('../src/commerce/referral-engine-real');
  assert.throws(() => refEng.recordRedemption({ code: fake, referredEmail: 'c@example.com', orderId: 'ord-fake-1', amountUsd: 49 }), /unknown_referral_code/);
  const owner = 'owner-' + crypto.randomBytes(4).toString('hex') + '@example.com';
  const code = refEng.getOrCreateCode(owner).code;
  const oid = 'ord-claw-' + crypto.randomBytes(4).toString('hex');
  const red = refEng.recordRedemption({ code, referredEmail: 'd@example.com', orderId: oid, amountUsd: 100 });
  assert.equal(red.ok, true);
  const claw = refEng.clawbackRedemption(oid);
  assert.equal(claw.clawedBack, true);
  assert.equal(claw.payoutStatus, 'clawed_back');
});
