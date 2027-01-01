'use strict';

/**
 * platform-adapters-whop.test.js — PLATFORM-INTAKE/1.0 (WP-150)
 *
 * Deterministic: webhook signatures are computed in-test with the
 * Standard Webhooks scheme against a fixture secret; the delivery
 * pipeline is an injected stub. Covers signature failure, duplicate
 * idempotency (including the payment/membership alias collapse),
 * unknown product → team queue, refund → revoke, and the
 * missing-domain claim path.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'whop-adapter-'));
process.env.COMMERCE_DATA_DIR = dataDir;

const SECRET_KEY = crypto.randomBytes(32);
process.env.WHOP_WEBHOOK_SECRET = 'whsec_' + SECRET_KEY.toString('base64');
process.env.WHOP_PRODUCT_MAP = JSON.stringify({
  prod_fixpack: 'instant-ai-fix-pack',
  prod_llms: 'instant-llms-express',
});

const core = require('../src/commerce/fulfil-orders');
const whop = require('../src/commerce/adapters/whop');
const integrationStatus = require('../src/commerce/integration-status');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log('ok -', name); }); }

let msgCounter = 0;
function sign(rawBody, timestampSec) {
  msgCounter += 1;
  const id = 'msg_' + msgCounter;
  const ts = String(timestampSec != null ? timestampSec : Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', SECRET_KEY).update(id + '.' + ts + '.' + rawBody).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig };
}

function makeDeps() {
  const calls = { deliver: 0, claim: 0 };
  return {
    calls,
    deps: {
      deliver: async () => { calls.deliver += 1; return { ok: true, detail: { stub: true } }; },
      notifyClaim: async () => { calls.claim += 1; return { ok: true }; },
      signClaimToken: (r) => 'tok_' + r,
      verifyClaimToken: (t) => (typeof t === 'string' && t.startsWith('tok_por_')) ? { orderId: t.slice(4) } : null,
    },
  };
}

function event(type, data) { return JSON.stringify({ id: 'evt_' + Math.random().toString(36).slice(2), type, data }); }

const PAYMENT = {
  id: 'pay_1',
  membership_id: 'mem_1',
  product_id: 'prod_fixpack',
  final_amount: 1900,
  currency: 'USD',
  user: { email: 'buyer@example.com' },
  metadata: { domain: 'beachshop.example.com' },
};

(async () => {
  await check('a bad signature is rejected and nothing is recorded', async () => {
    core._resetForTests();
    const { deps } = makeDeps();
    const raw = event('payment.succeeded', PAYMENT);
    const headers = sign(raw);
    headers['webhook-signature'] = 'v1,' + Buffer.from('forged').toString('base64').padEnd(44, '=');
    const out = await whop.handleWebhook(raw, headers, deps);
    assert.equal(out.status, 401);
    assert.equal(out.body.error, 'bad_signature');
    assert.equal(core.list({ platform: 'whop' }).length, 0);
  });

  await check('a stale timestamp is rejected', async () => {
    const { deps } = makeDeps();
    const raw = event('payment.succeeded', PAYMENT);
    const out = await whop.handleWebhook(raw, sign(raw, Math.floor(Date.now() / 1000) - 3600), deps);
    assert.equal(out.status, 401);
    assert.equal(out.body.error, 'timestamp_out_of_tolerance');
  });

  await check('payment.succeeded settles and delivers; replay and membership twin are duplicates', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const raw = event('payment.succeeded', PAYMENT);
    const out = await whop.handleWebhook(raw, sign(raw), deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.delivered, true);
    assert.equal(calls.deliver, 1);
    const order = core.getByExternal('whop', 'pay_1');
    assert.equal(order.sku, 'instant-ai-fix-pack');
    assert.equal(order.amount, 19);
    assert.equal(order.inputs.domain, 'beachshop.example.com');

    const replay = await whop.handleWebhook(raw, sign(raw), deps);
    assert.equal(replay.body.duplicate, true);
    assert.equal(calls.deliver, 1);

    const membershipRaw = event('membership.activated', { id: 'mem_1', product_id: 'prod_fixpack', user: { email: 'buyer@example.com' } });
    const twin = await whop.handleWebhook(membershipRaw, sign(membershipRaw), deps);
    assert.equal(twin.body.duplicate, true);
    assert.equal(twin.body.orderId, order.id);
    assert.equal(calls.deliver, 1, 'the membership twin must not deliver twice');
    assert.equal(core.list({ platform: 'whop' }).length, 1);
  });

  await check('missing domain in checkout metadata takes the claim path, no fabricated delivery', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const raw = event('payment.succeeded', { id: 'pay_2', product_id: 'prod_llms', final_amount: 900, currency: 'USD', user: { email: 'nodomain@example.com' } });
    const out = await whop.handleWebhook(raw, sign(raw), deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.awaitingInput, true);
    assert.equal(calls.deliver, 0);
    assert.equal(calls.claim, 1);
    const order = core.getByExternal('whop', 'pay_2');
    assert.equal(order.state, 'awaiting_input');
    const claimed = await core.claimOrder('tok_' + order.receiptId, 'later.example.com', deps);
    assert.equal(claimed.ok, true);
    assert.equal(claimed.order.state, 'delivered');
  });

  await check('unknown product routes to the team queue with no delivery', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const raw = event('payment.succeeded', { id: 'pay_3', product_id: 'prod_unmapped', final_amount: 500, currency: 'USD', user: { email: 'x@y.co' }, metadata: { domain: 'x.example.com' } });
    const out = await whop.handleWebhook(raw, sign(raw), deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.routed, 'team_queue');
    assert.equal(calls.deliver, 0);
    assert.equal(core.listDeadLetters()[0].reason, 'unknown_product');
  });

  await check('payment.refunded revokes the order; replay is a duplicate', async () => {
    core._resetForTests();
    const { deps } = makeDeps();
    const raw = event('payment.succeeded', PAYMENT);
    await whop.handleWebhook(raw, sign(raw), deps);
    const refundRaw = event('payment.refunded', { id: 'pay_1' });
    const out = await whop.handleWebhook(refundRaw, sign(refundRaw), deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.revoked, true);
    assert.equal(core.getByExternal('whop', 'pay_1').state, 'revoked');
    const replay = await whop.handleWebhook(refundRaw, sign(refundRaw), deps);
    assert.equal(replay.body.duplicate, true);
  });

  await check('unrelated event types are acked and ignored', async () => {
    const { deps } = makeDeps();
    const raw = event('company.updated', { id: 'co_1' });
    const out = await whop.handleWebhook(raw, sign(raw), deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.ignored, true);
  });

  await check('no webhook secret: fail closed, reported not_armed', async () => {
    const saved = process.env.WHOP_WEBHOOK_SECRET;
    delete process.env.WHOP_WEBHOOK_SECRET;
    const { deps } = makeDeps();
    const raw = event('payment.succeeded', PAYMENT);
    const out = await whop.handleWebhook(raw, {}, deps);
    assert.equal(out.status, 503);
    assert.equal(out.body.error, 'integration_not_armed');
    assert.equal(integrationStatus.platformStatus('whop').status, 'NOT CONFIGURED');
    process.env.WHOP_WEBHOOK_SECRET = saved;
  });

  console.log(`\nplatform-adapters-whop: ${passed} checks passed\n`);
})().catch((e) => { console.error(e); process.exit(1); });
