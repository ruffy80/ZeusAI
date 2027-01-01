'use strict';

/**
 * fulfil-orders.test.js — PLATFORM-INTAKE/1.0 core (WP-148)
 *
 * Deterministic: all pipeline deps are injected stubs; the JSONL
 * store lives in a per-run temp dir. Covers the state machine,
 * idempotency, the unknown-product team-queue route, the
 * missing-domain claim path, and idempotent revoke.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fulfil-orders-'));
process.env.COMMERCE_DATA_DIR = dataDir;

const core = require('../src/commerce/fulfil-orders');

let passed = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { passed += 1; console.log('ok -', name); }); }

function makeDeps() {
  const calls = { deliver: 0, claim: 0 };
  return {
    calls,
    deps: {
      deliver: async () => { calls.deliver += 1; return { ok: true, detail: { stub: true } }; },
      notifyClaim: async () => { calls.claim += 1; return { ok: true }; },
      signClaimToken: (receiptId) => 'tok_' + receiptId,
      verifyClaimToken: (token) => (typeof token === 'string' && token.startsWith('tok_por_'))
        ? { orderId: token.slice(4) }
        : null,
    },
  };
}

const adapter = { platform: 'testplat' };

(async () => {
  await check('sale with domain settles and delivers exactly once; replay is a duplicate', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const sale = { externalOrderId: 'sale_1', sku: 'instant-ai-fix-pack', buyerEmail: 'Buyer@Example.com', inputs: { domain: 'https://www.Shop.Example.com/' }, amount: 19, currency: 'usd' };
    const first = await core.processSale(adapter, sale, deps);
    assert.equal(first.ok, true);
    assert.equal(first.delivered, true);
    assert.equal(first.order.state, 'delivered');
    assert.equal(first.order.buyerEmail, 'buyer@example.com');
    assert.equal(first.order.inputs.domain, 'shop.example.com');
    assert.equal(first.order.currency, 'USD');
    const replay = await core.processSale(adapter, sale, deps);
    assert.equal(replay.duplicate, true);
    assert.equal(calls.deliver, 1, 'delivery must run once per platform order');
    assert.equal(core.list({ platform: 'testplat' }).length, 1);
  });

  await check('unknown product routes to the team queue with no delivery', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const out = await core.processSale(adapter, { externalOrderId: 'sale_x', sku: null, buyerEmail: 'a@b.co', inputs: {}, amount: 5, currency: 'USD' }, deps);
    assert.equal(out.ok, false);
    assert.equal(out.routed, 'team_queue');
    assert.equal(out.order.state, 'team_queue');
    assert.equal(calls.deliver, 0);
    const dead = core.listDeadLetters();
    assert.equal(dead.length, 1);
    assert.equal(dead[0].reason, 'unknown_product');
    assert.equal(dead[0].ownerRouted, false);
    assert.equal(dead[0].queue, 'team');
  });

  await check('missing domain takes the claim path; claim with token delivers', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const out = await core.processSale(adapter, { externalOrderId: 'sale_2', sku: 'instant-website-audit', buyerEmail: 'c@d.co', inputs: {}, amount: 49, currency: 'USD' }, deps);
    assert.equal(out.ok, true);
    assert.equal(out.awaitingInput, true);
    assert.equal(out.order.state, 'awaiting_input');
    assert.equal(calls.deliver, 0, 'no fabricated delivery without the domain');
    assert.equal(calls.claim, 1);
    assert.ok(out.claimUrl.includes('token=tok_por_'));
    const bad = await core.claimOrder('forged', 'shop.example.com', deps);
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'invalid_claim_token');
    const claimed = await core.claimOrder('tok_' + out.order.receiptId, 'shop.example.com', deps);
    assert.equal(claimed.ok, true);
    assert.equal(claimed.order.state, 'delivered');
    assert.equal(claimed.order.inputs.domain, 'shop.example.com');
    assert.equal(calls.deliver, 1);
  });

  await check('a non-domain SKU delivers without any domain', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const out = await core.processSale(adapter, { externalOrderId: 'sale_3', sku: 'instant-logo-kit', buyerEmail: 'e@f.co', inputs: {}, amount: 29, currency: 'USD' }, deps);
    assert.equal(out.delivered, true);
    assert.equal(calls.claim, 0);
  });

  await check('delivery failure dead-letters to the team queue, never a fake success', async () => {
    core._resetForTests();
    const deps = {
      deliver: async () => ({ ok: false, detail: { error: 'engine_down' } }),
      notifyClaim: async () => ({ ok: true }),
      signClaimToken: (r) => 'tok_' + r,
      verifyClaimToken: () => null,
    };
    const out = await core.processSale(adapter, { externalOrderId: 'sale_4', sku: 'instant-logo-kit', buyerEmail: 'g@h.co', inputs: {}, amount: 29, currency: 'USD' }, deps);
    assert.equal(out.ok, false);
    assert.equal(out.routed, 'team_queue');
    assert.equal(out.order.state, 'team_queue');
    assert.equal(core.listDeadLetters()[0].reason, 'delivery_failed:engine_down');
  });

  await check('revoke is recorded and idempotent', async () => {
    core._resetForTests();
    const { deps } = makeDeps();
    const out = await core.processSale(adapter, { externalOrderId: 'sale_5', sku: 'instant-logo-kit', buyerEmail: 'i@j.co', inputs: {}, amount: 29, currency: 'USD' }, deps);
    const first = core.processRevoke(adapter, { externalOrderId: 'sale_5', reason: 'provider_refund' });
    assert.equal(first.ok, true);
    assert.equal(first.order.state, 'revoked');
    assert.equal(first.order.refund.reason, 'provider_refund');
    const replay = core.processRevoke(adapter, { externalOrderId: 'sale_5', reason: 'provider_refund' });
    assert.equal(replay.ok, true);
    assert.equal(replay.duplicate, true);
    const missing = core.processRevoke(adapter, { externalOrderId: 'nope', reason: 'provider_refund' });
    assert.equal(missing.ok, false);
    assert.equal(out.order.id, first.order.id);
  });

  await check('alias collapse: a second platform id for the same purchase is a duplicate', async () => {
    core._resetForTests();
    const { deps, calls } = makeDeps();
    const first = await core.processSale(adapter, { externalOrderId: 'pay_1', altExternalIds: ['mem_1'], sku: 'instant-logo-kit', buyerEmail: 'k@l.co', inputs: {}, amount: 29, currency: 'USD' }, deps);
    assert.equal(first.delivered, true);
    const second = await core.processSale(adapter, { externalOrderId: 'mem_1', sku: 'instant-logo-kit', buyerEmail: 'k@l.co', inputs: {}, amount: 29, currency: 'USD' }, deps);
    assert.equal(second.duplicate, true);
    assert.equal(second.order.id, first.order.id);
    assert.equal(calls.deliver, 1);
  });

  console.log(`\nfulfil-orders: ${passed} checks passed\n`);
})().catch((e) => { console.error(e); process.exit(1); });
