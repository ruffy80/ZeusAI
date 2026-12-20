'use strict';
/**
 * dynamic-pricing.test.js — Unit tests for backend/modules/dynamic-pricing.js
 *
 * Covers: getPrice, getAllPrices, registerService, registerServices, hasService,
 * activateSurge, setDiscount, getMarketConditions, getFallbackStatus, coupon
 * codes, volume discounts, loyalty discounts, and price clamping.
 */

const assert = require('assert');

// Isolate from side-effects of other modules that may auto-start servers
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const pricing = require('../backend/modules/dynamic-pricing');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('  ✓', name);
}

// ── getPrice basics ──────────────────────────────────────────────────────────
console.log('Dynamic Pricing — getPrice basics');

check('returns an object with expected fields', () => {
  const result = pricing.getPrice('pro');
  assert.strictEqual(typeof result.finalPrice, 'number');
  assert.strictEqual(typeof result.basePrice, 'number');
  assert.strictEqual(result.serviceId, 'pro');
  assert.strictEqual(result.currency, 'USD');
  assert.strictEqual(typeof result.demandFactor, 'number');
  assert.strictEqual(typeof result.surgeActive, 'boolean');
});

check('known service uses registered BASE_PRICE', () => {
  const result = pricing.getPrice('starter');
  assert.strictEqual(result.basePrice, 29);
  assert.strictEqual(result.baseSource, 'registered');
});

check('accepts explicit basePrice via options', () => {
  const result = pricing.getPrice('custom-thing', { basePrice: 50 });
  assert.strictEqual(result.basePrice, 50);
  assert.strictEqual(result.baseSource, 'override');
});

check('unknown service falls back to $99 default', () => {
  const result = pricing.getPrice('nonexistent-xyz-abc-' + Date.now());
  assert.strictEqual(result.basePrice, 99);
  assert.strictEqual(result.baseSource, 'fallback-default');
});

check('finalPrice is always non-negative', () => {
  const result = pricing.getPrice('free');
  assert.ok(result.finalPrice >= 0, `Expected >= 0, got ${result.finalPrice}`);
});

check('finalPrice is clamped to 10,000,000 max', () => {
  // Use a very high base price to test the clamp
  const result = pricing.getPrice('extreme', { basePrice: 999999999 });
  assert.ok(result.finalPrice <= 10000000, `Expected <= 10M, got ${result.finalPrice}`);
});

// ── Coupons ─────────────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — Coupons');

check('hardcoded coupons give NO discount by default (env-gated, fail-closed)', () => {
  delete process.env.ZEUS_COUPON_UNICORN2026_ENABLED;
  delete process.env.ZEUS_COUPON_UNICORN2026_EXPIRES_AT;
  delete process.env.ZEUS_COUPON_LAUNCH50_ENABLED;
  delete process.env.ZEUS_COUPON_LAUNCH50_EXPIRES_AT;
  for (const coupon of ['UNICORN2026', 'LAUNCH50']) {
    const base = pricing.getPrice('pro', { basePrice: 100, fresh: true, verifiedContext: true });
    const withCoupon = pricing.getPrice('pro', { basePrice: 100, coupon, fresh: true });
    assert.strictEqual(withCoupon.finalPrice, base.finalPrice,
      `${coupon} must not discount without env enable + expiry`);
  }
});

check('coupon discounts only when env-enabled with a future expiry', () => {
  process.env.ZEUS_COUPON_UNICORN2026_ENABLED = '1';
  process.env.ZEUS_COUPON_UNICORN2026_EXPIRES_AT = new Date(Date.now() + 86400000).toISOString();
  try {
    const base = pricing.getPrice('pro', { basePrice: 100, fresh: true, verifiedContext: true });
    const discounted = pricing.getPrice('pro', { basePrice: 100, coupon: 'UNICORN2026', fresh: true });
    assert.ok(discounted.finalPrice < base.finalPrice);
    // Expired coupon: no discount even when enabled.
    process.env.ZEUS_COUPON_UNICORN2026_EXPIRES_AT = new Date(Date.now() - 1000).toISOString();
    const expired = pricing.getPrice('pro', { basePrice: 100, coupon: 'UNICORN2026', fresh: true });
    assert.strictEqual(expired.finalPrice, base.finalPrice);
  } finally {
    delete process.env.ZEUS_COUPON_UNICORN2026_ENABLED;
    delete process.env.ZEUS_COUPON_UNICORN2026_EXPIRES_AT;
  }
});

check('BTC discount still applies (coupon gating does not break BTC)', () => {
  const usd = pricing.getPrice('pro', { basePrice: 100, fresh: true, verifiedContext: true });
  const btc = pricing.getPrice('pro', { basePrice: 100, paymentMethod: 'btc', fresh: true });
  assert.ok(btc.finalPrice < usd.finalPrice);
  assert.strictEqual(btc.discountApplied, true);
});

check('unknown coupon has no effect', () => {
  const a = pricing.getPrice('pro', { basePrice: 100, coupon: 'INVALID', fresh: true });
  const b = pricing.getPrice('pro', { basePrice: 100, fresh: true, verifiedContext: true });
  assert.strictEqual(a.finalPrice, b.finalPrice);
});

// ── Volume discounts ────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — Volume discounts');

check('quantity >= 10 gets 15% discount', () => {
  const single = pricing.getPrice('pro', { basePrice: 200, quantity: 1, fresh: true, verifiedContext: true });
  const bulk = pricing.getPrice('pro', { basePrice: 200, quantity: 10, fresh: true, verifiedContext: true });
  assert.ok(bulk.finalPrice < single.finalPrice,
    `Expected bulk (${bulk.finalPrice}) < single (${single.finalPrice})`);
});

check('quantity >= 5 gets 8% discount', () => {
  const single = pricing.getPrice('pro', { basePrice: 200, quantity: 1, fresh: true, verifiedContext: true });
  const mid = pricing.getPrice('pro', { basePrice: 200, quantity: 5, fresh: true, verifiedContext: true });
  assert.ok(mid.finalPrice < single.finalPrice,
    `Expected mid (${mid.finalPrice}) < single (${single.finalPrice})`);
});

// ── Loyalty discount ────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — Loyalty discount');

check('userId gets 5% loyalty discount', () => {
  const anon = pricing.getPrice('starter', { basePrice: 100, fresh: true, verifiedContext: true });
  const user = pricing.getPrice('starter', { basePrice: 100, userId: 'user-123', fresh: true, verifiedContext: true });
  assert.ok(user.finalPrice < anon.finalPrice,
    `Expected user (${user.finalPrice}) < anon (${anon.finalPrice})`);
});

// ── registerService / hasService ────────────────────────────────────────────
console.log('\nDynamic Pricing — registerService');

check('registerService adds new service to BASE_PRICES', () => {
  const id = 'test-svc-' + Date.now();
  assert.strictEqual(pricing.hasService(id), false);
  const ok = pricing.registerService(id, 42);
  assert.strictEqual(ok, true);
  assert.strictEqual(pricing.hasService(id), true);
  assert.strictEqual(pricing.BASE_PRICES[id], 42);
});

check('registerService rejects invalid inputs', () => {
  assert.strictEqual(pricing.registerService('', 10), false);
  assert.strictEqual(pricing.registerService(null, 10), false);
  assert.strictEqual(pricing.registerService('x', -5), false);
  assert.strictEqual(pricing.registerService('x', NaN), false);
});

check('registerService with force:false does not overwrite', () => {
  const id = 'no-overwrite-' + Date.now();
  pricing.registerService(id, 100);
  pricing.registerService(id, 999, { force: false });
  assert.strictEqual(pricing.BASE_PRICES[id], 100);
});

// ── registerServices (bulk) ─────────────────────────────────────────────────
console.log('\nDynamic Pricing — registerServices');

check('registerServices registers multiple items', () => {
  const items = [
    { id: 'bulk-a-' + Date.now(), priceUsd: 10 },
    { id: 'bulk-b-' + Date.now(), priceUsd: 20 },
    { id: 'bulk-c-' + Date.now(), price: 30 },
  ];
  const count = pricing.registerServices(items);
  assert.strictEqual(count, 3);
  items.forEach(it => assert.strictEqual(pricing.hasService(it.id), true));
});

check('registerServices skips invalid entries', () => {
  const count = pricing.registerServices([null, {}, { id: '', price: 5 }]);
  assert.strictEqual(count, 0);
});

// ── getAllPrices ─────────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — getAllPrices');

check('getAllPrices returns object with known services', () => {
  const all = pricing.getAllPrices();
  assert.strictEqual(typeof all, 'object');
  assert.ok('pro' in all);
  assert.ok('starter' in all);
  assert.strictEqual(typeof all.pro.finalPrice, 'number');
});

// ── Surge pricing ───────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — Surge');

check('activateSurge stays off without a measured demand signal', () => {
  assert.strictEqual(pricing.activateSurge('30min'), false);
  const conditions = pricing.getMarketConditions();
  assert.strictEqual(conditions.surgeActive, false);
});

check('public quotes stay at list price and BTC quotes receive the 10% discount', () => {
  pricing.setDiscount(true);
  const a = pricing.getPrice('pro', { basePrice: 100, fresh: true, verifiedContext: true });
  const b = pricing.getPrice('pro', { basePrice: 100, paymentMethod: 'btc', fresh: true });
  assert.strictEqual(a.finalPrice, 100);
  assert.strictEqual(b.finalPrice, 90);
  assert.strictEqual(a.discountApplied, false);
  assert.strictEqual(b.discountApplied, true);
  assert.strictEqual(a.serviceFactor, 1);
  assert.strictEqual(a.surgeActive, false);
});

check('cached USD and BTC quotes remain separate', () => {
  const usd = pricing.getPrice('pro', { basePrice: 100 });
  const btc = pricing.getPrice('pro', { basePrice: 100, paymentMethod: 'btc' });
  assert.strictEqual(usd.finalPrice, 100);
  assert.strictEqual(btc.finalPrice, 90);
});

// ── Discount toggle ─────────────────────────────────────────────────────────
console.log('\nDynamic Pricing — Discount toggle');

check('setDiscount(false) disables the BTC discount', () => {
  pricing.setDiscount(false);
  const conditions = pricing.getMarketConditions();
  assert.strictEqual(conditions.discountActive, false);
  const quote = pricing.getPrice('pro', { basePrice: 100, paymentMethod: 'btc', fresh: true });
  assert.strictEqual(quote.finalPrice, 100);
  assert.strictEqual(quote.discountApplied, false);
  pricing.setDiscount(true); // restore
});

// ── getMarketConditions ─────────────────────────────────────────────────────
console.log('\nDynamic Pricing — getMarketConditions');

check('returns expected shape', () => {
  const mc = pricing.getMarketConditions();
  assert.strictEqual(typeof mc.demandFactor, 'number');
  assert.strictEqual(typeof mc.peakHours, 'boolean');
  assert.strictEqual(typeof mc.surgeActive, 'boolean');
  assert.strictEqual(typeof mc.discountActive, 'boolean');
  assert.ok(Array.isArray(mc.history));
});

// ── getFallbackStatus ───────────────────────────────────────────────────────
console.log('\nDynamic Pricing — getFallbackStatus');

check('returns fallback tracking info', () => {
  const status = pricing.getFallbackStatus();
  assert.ok(Array.isArray(status.fallbackIds));
  assert.strictEqual(typeof status.fallbackCount, 'number');
  assert.strictEqual(typeof status.registeredCount, 'number');
  assert.ok(Array.isArray(status.registeredIds));
});

// ── ALLOWED_SURGE_DURATIONS_MS ──────────────────────────────────────────────
console.log('\nDynamic Pricing — ALLOWED_SURGE_DURATIONS_MS');

check('exports known duration keys', () => {
  const durations = pricing.ALLOWED_SURGE_DURATIONS_MS;
  assert.strictEqual(durations['30min'], 1800000);
  assert.strictEqual(durations['1h'], 3600000);
  assert.strictEqual(durations['24h'], 86400000);
});

// ── Autonomy guardrails (PR-A) ──────────────────────────────────────────────
console.log('\nAutonomy guardrails — leader lock / stable gating / unsubscribe HMAC');

check('autonomy-guard: non-primary worker never schedules crons', () => {
  const guard = require('../backend/modules/autonomy-guard');
  assert.strictEqual(guard.isPrimaryInstance({ NODE_APP_INSTANCE: '1' }), false);
  assert.strictEqual(guard.isPrimaryInstance({ NODE_APP_INSTANCE: '0' }), true);
  assert.strictEqual(guard.isPrimaryInstance({}), true);
  const gate = guard.shouldScheduleCron('billing', { env: { NODE_APP_INSTANCE: '2' } });
  assert.strictEqual(gate.ok, false);
  assert.strictEqual(gate.reason, 'non_primary_instance');
});

check('autonomy-guard: stable profile blocks stableBlocked crons unless forced', () => {
  const guard = require('../backend/modules/autonomy-guard');
  const stable = { UNICORN_RUNTIME_PROFILE: 'stable' };
  assert.strictEqual(
    guard.shouldScheduleCron('orchestrator-v4', { env: stable, stableBlocked: true, forceEnv: 'ORCHESTRATOR_CRON_FORCE' }).ok,
    false
  );
  assert.strictEqual(
    guard.shouldScheduleCron('orchestrator-v4', { env: { ...stable, ORCHESTRATOR_CRON_FORCE: '1' }, stableBlocked: true, forceEnv: 'ORCHESTRATOR_CRON_FORCE' }).ok,
    true
  );
  // Billing (not stableBlocked) still schedules on the primary under stable.
  assert.strictEqual(guard.shouldScheduleCron('billing', { env: stable }).ok, true);
  assert.strictEqual(
    guard.shouldScheduleCron('billing', { env: { ...stable, ZEUS_CRONS_DISABLED: '1' } }).ok, false);
});

check('autonomy-guard: leader lock is exclusive and releasable', () => {
  const guard = require('../backend/modules/autonomy-guard');
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-lock-test-'));
  const env = { ZEUS_LOCK_DIR: dir };
  const release = guard.tryAcquireLock('billing-cycle', { env });
  assert.strictEqual(typeof release, 'function');
  assert.strictEqual(guard.tryAcquireLock('billing-cycle', { env }), null);
  release();
  const release2 = guard.tryAcquireLock('billing-cycle', { env });
  assert.strictEqual(typeof release2, 'function');
  release2();
});

check('unsubscribe HMAC fails closed without a configured secret', () => {
  const saved = {
    EMAIL_UNSUB_SECRET: process.env.EMAIL_UNSUB_SECRET,
    SESSION_SECRET: process.env.SESSION_SECRET,
    ADMIN_API_KEY: process.env.ADMIN_API_KEY,
  };
  delete process.env.EMAIL_UNSUB_SECRET;
  delete process.env.SESSION_SECRET;
  delete process.env.ADMIN_API_KEY;
  try {
    const delivery = require('../src/site/audit-email-delivery');
    assert.strictEqual(delivery.computeUnsubscribeToken('w_1', 'a@b.co'), '');
    assert.strictEqual(delivery.verifyUnsubscribeToken('w_1', 'a@b.co', 'anything'), false);
    assert.strictEqual(delivery.buildUnsubscribeUrl('w_1', 'a@b.co'), '');
    process.env.EMAIL_UNSUB_SECRET = 'test-secret-at-least-16-chars';
    const tok = delivery.computeUnsubscribeToken('w_1', 'a@b.co');
    assert.ok(tok.length >= 16);
    assert.strictEqual(delivery.verifyUnsubscribeToken('w_1', 'a@b.co', tok), true);
    assert.strictEqual(delivery.verifyUnsubscribeToken('w_1', 'a@b.co', 'deadbeef'), false);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});

console.log(`\n✅ dynamic-pricing: ${passed} tests passed\n`);
process.exit(0);
