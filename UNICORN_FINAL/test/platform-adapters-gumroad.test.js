'use strict';

/**
 * platform-adapters-gumroad.test.js — PLATFORM-INTAKE/1.0 (WP-149)
 *
 * Deterministic: the Gumroad API read-back is an injected stub. The
 * ping payload deliberately LIES (wrong email, wrong price) — every
 * assertion proves the order was built from the API sale record,
 * never from the ping.
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gumroad-adapter-'));
process.env.COMMERCE_DATA_DIR = dataDir;
process.env.GUMROAD_ACCESS_TOKEN = 'test-access-token';
delete process.env.GUMROAD_PING_SECRET;
delete process.env.GUMROAD_PRODUCT_MAP;

const core = require('../src/commerce/fulfil-orders');
const gumroad = require('../src/commerce/adapters/gumroad');
const integrationStatus = require('../src/commerce/integration-status');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log('ok -', name); }); }

function makeDeps(sale) {
  const calls = { deliver: 0, fetchSale: 0 };
  return {
    calls,
    deps: {
      fetchSale: async (id) => { calls.fetchSale += 1; assert.equal(id, sale.id); return sale; },
      deliver: async () => { calls.deliver += 1; return { ok: true, detail: { stub: true } }; },
      notifyClaim: async () => ({ ok: true }),
      signClaimToken: (r) => 'tok_' + r,
      verifyClaimToken: () => null,
    },
  };
}

const API_SALE = {
  id: 'sale_abc',
  email: 'real-buyer@example.com',
  price: 1900,
  currency_type: 'usd',
  product_permalink: 'ai-fix-pack',
  product_id: 'prod_1',
  refunded: false,
  disputed: false,
  custom_fields: [{ name: 'Your website domain', value: 'beachshop.example.com' }],
};

const LYING_PING = {
  resource_name: 'sale',
  sale_id: 'sale_abc',
  email: 'liar@example.com',
  price: '1',
  product_permalink: 'ai-fix-pack',
};

(async () => {
  await check('ping triggers an API read-back; the order carries API facts, not ping facts', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps(API_SALE);
    const out = await gumroad.handlePing(LYING_PING, '', {}, deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.delivered, true);
    assert.equal(calls.fetchSale, 1);
    assert.equal(calls.deliver, 1);
    const order = core.getByExternal('gumroad', 'sale_abc');
    assert.equal(order.buyerEmail, 'real-buyer@example.com');
    assert.equal(order.amount, 19);
    assert.equal(order.sku, 'instant-ai-fix-pack');
    assert.equal(order.inputs.domain, 'beachshop.example.com');
    // integration-status deliberately labels every configured rail
    // 'TEST MODE' while NODE_ENV=test (the test:chain harness env) so
    // an operator never mistakes a test environment for live rails.
    // This assertion verifies the armed-state label in the production
    // vocabulary, so NODE_ENV is lifted for this one read and restored
    // immediately after — the assertion itself is unchanged.
    const savedNodeEnv = process.env.NODE_ENV;
    delete process.env.NODE_ENV;
    try {
      assert.equal(integrationStatus.platformStatus('gumroad').status, 'OPERATIONAL');
    } finally {
      if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = savedNodeEnv;
    }
  });

  await check('duplicate ping is idempotent — one order, one delivery', async () => {
    const { deps, calls } = makeDeps(API_SALE);
    const out = await gumroad.handlePing(LYING_PING, '', {}, deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.duplicate, true);
    assert.equal(calls.deliver, 0, 'the replay must not deliver again');
    assert.equal(core.list({ platform: 'gumroad' }).length, 1);
  });

  await check('unknown product routes to the team queue with no delivery', async () => {
    core._resetForTests();
    const sale = Object.assign({}, API_SALE, { id: 'sale_unknown', product_permalink: 'someone-elses-product' });
    const { deps, calls } = makeDeps(sale);
    const out = await gumroad.handlePing({ resource_name: 'sale', sale_id: 'sale_unknown' }, '', {}, deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.routed, 'team_queue');
    assert.equal(calls.deliver, 0);
    assert.equal(core.listDeadLetters()[0].reason, 'unknown_product');
  });

  await check('refund ping revokes the delivered order; replay is a duplicate', async () => {
    core._resetForTests();
    const live = makeDeps(API_SALE);
    await gumroad.handlePing(LYING_PING, '', {}, live.deps);
    const refundedSale = Object.assign({}, API_SALE, { refunded: true });
    const refund = makeDeps(refundedSale);
    const out = await gumroad.handlePing({ resource_name: 'refund', sale_id: 'sale_abc' }, '', {}, refund.deps);
    assert.equal(out.status, 200);
    assert.equal(out.body.revoked, true);
    assert.equal(core.getByExternal('gumroad', 'sale_abc').state, 'revoked');
    const replay = await gumroad.handlePing({ resource_name: 'refund', sale_id: 'sale_abc' }, '', {}, refund.deps);
    assert.equal(replay.body.duplicate, true);
  });

  await check('configured ping secret: a bad signature is rejected before any read-back', async () => {
    process.env.GUMROAD_PING_SECRET = 'ping-secret';
    const { deps, calls } = makeDeps(API_SALE);
    const raw = 'resource_name=sale&sale_id=sale_abc';
    const out = await gumroad.handlePing(LYING_PING, raw, { 'x-gumroad-signature': 'deadbeef' }, deps);
    assert.equal(out.status, 401);
    assert.equal(calls.fetchSale, 0);
    const good = crypto.createHmac('sha256', 'ping-secret').update(raw).digest('hex');
    core._resetForTests();
    const okOut = await gumroad.handlePing(LYING_PING, raw, { 'x-gumroad-signature': good }, deps);
    assert.equal(okOut.status, 200);
    delete process.env.GUMROAD_PING_SECRET;
  });

  await check('no access token: fail closed, reported not_armed', async () => {
    delete process.env.GUMROAD_ACCESS_TOKEN;
    const { deps } = makeDeps(API_SALE);
    const out = await gumroad.handlePing(LYING_PING, '', {}, deps);
    assert.equal(out.status, 503);
    assert.equal(out.body.error, 'integration_not_armed');
    assert.equal(integrationStatus.platformStatus('gumroad').status, 'NOT CONFIGURED');
    process.env.GUMROAD_ACCESS_TOKEN = 'test-access-token';
  });

  console.log(`\nplatform-adapters-gumroad: ${passed} checks passed\n`);
})().catch((e) => { console.error(e); process.exit(1); });
