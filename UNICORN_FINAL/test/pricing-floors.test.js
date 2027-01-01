#!/usr/bin/env node
'use strict';
/**
 * Pricing-floor hardening — negative tests for H1..H7 plus the legitimate
 * stacks that must keep working:
 *   bundle(-20%) + BTC(-10%) + referral(-10%) = 64.8% of list (instant)
 *   hero audit BTC + referral = $39.69 on the $49 list
 * Referral commission (20% of payable) is accounted inside the floor test
 * via netAfterReferralCommission.
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-pricing-floors-'));
process.env.REFERRAL_DB_FILE = path.join(tmp, 'referrals.sqlite');
process.env.UNICORN_COMMERCE_DIR = tmp;
delete process.env.PRICE_AUTOTUNER_ENABLED;
delete process.env.AEDO_REQUIRE_HUMAN_OTP;

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

const floors = require('../src/commerce/pricing-floors');
const referral = require('../src/commerce/referral-engine-real');
const negotiation = require('../src/commerce/negotiation-engine');
const pricing = require('../backend/modules/dynamic-pricing');
const autotuner = require('../backend/modules/price-autotuner');

// ── H4 category floors + legitimate stacks ──────────────────────────────
check('H4 category floors per category', () => {
  assert.strictEqual(floors.floorFor({ id: 'instant-website-audit' }, 49), 39);
  assert.strictEqual(floors.floorFor({ id: 'instant-logo-kit' }, 100), 60);
  assert.strictEqual(floors.floorFor({ id: 'instant-website-audit-monitor', billing: 'monthly' }, 49), 34.3);
  // Pricing-truth audit (WP-147): the citation family is LLM-backed
  // (EVIDENCE-CATALOG/1.0 marks it usesLlm), so Finch's #1469 general rule
  // puts it in the 80% bucket via the SKU capability registry — the old
  // 70 pin predates that rule and silently proved it never fired.
  assert.strictEqual(floors.floorFor({ id: 'instant-citation-monitor-starter', billing: 'monthly' }, 100), 80);
  assert.strictEqual(floors.floorFor({ id: 'instant-agency-audit-5', billing: 'monthly' }, 100), 75);
  assert.strictEqual(floors.floorFor({ id: 'instant-dfy-fix-starter' }, 100), 75);
  assert.strictEqual(floors.floorFor({ id: 'instant-hosted-agent-starter', billing: 'monthly' }, 100), 80);
  assert.strictEqual(floors.floorFor({ id: 'instant-rag-hosted-starter', billing: 'monthly' }, 100), 80);
  assert.strictEqual(floors.floorFor({ id: 'instant-mcp-credits-starter' }, 5), 5); // $5 min, capped at list
  assert.strictEqual(floors.floorFor({ id: 'instant-mcp-credits-starter' }, 10), 8);
});

check('legitimate instant stack bundle+BTC+referral = 64.8% stays uncapped', () => {
  const items = [
    { id: 'instant-logo-kit', listUsd: 100 },
    { id: 'instant-brand-voice', listUsd: 100 },
    { id: 'instant-social-media-kit', listUsd: 100 },
  ];
  const payable = 300 * 0.8 * 0.9 * 0.9; // 194.40 = 64.8%
  const out = floors.enforcePayableFloor({ items, payableUsd: payable });
  assert.strictEqual(out.capped, false);
  assert.strictEqual(out.payableUsd, 194.4);
  // Commission inside the floor test: seller nets 80% of payable.
  assert.strictEqual(floors.netAfterReferralCommission(out.payableUsd, 20), 155.52);
  assert.ok(floors.netAfterReferralCommission(out.payableUsd, 20) >= 300 * 0.6 * 0.8);
});

check('legitimate hero BTC+referral = $39.69 stays uncapped', () => {
  const payable = Math.round(49 * 0.9 * 0.9 * 100) / 100;
  assert.strictEqual(payable, 39.69);
  const out = floors.enforcePayableFloor({
    items: [{ id: 'instant-website-audit', listUsd: 49 }],
    payableUsd: payable,
  });
  assert.strictEqual(out.capped, false);
  assert.strictEqual(out.payableUsd, 39.69);
  assert.strictEqual(floors.netAfterReferralCommission(39.69, 20), 31.75);
});

check('H4 stacked discounts below floor are raised to the floor', () => {
  // Agency: bundle+BTC+referral = 64.8% < 75% agency floor.
  const agency = floors.enforcePayableFloor({
    items: [{ id: 'instant-agency-audit-5', listUsd: 149, billing: 'monthly' }],
    payableUsd: 149 * 0.648,
  });
  assert.strictEqual(agency.capped, true);
  assert.strictEqual(agency.payableUsd, 111.75);
  // Hosted: 80% floor.
  const hosted = floors.enforcePayableFloor({
    items: [{ id: 'instant-hosted-agent-growth', listUsd: 299, billing: 'monthly' }],
    payableUsd: 299 * 0.648,
  });
  assert.strictEqual(hosted.payableUsd, 239.2);
  // Hero below $39 raised to $39.
  const hero = floors.enforcePayableFloor({
    items: [{ id: 'instant-website-audit', listUsd: 49 }],
    payableUsd: 49 * 0.648,
  });
  assert.strictEqual(hero.payableUsd, 39);
  // Total discount cap 40% on a default SKU.
  const def = floors.enforcePayableFloor({
    items: [{ id: 'some-service', listUsd: 200 }],
    payableUsd: 50,
  });
  assert.strictEqual(def.payableUsd, 120);
  // Preorder deposit passes through (excluded from cap/floor).
  const pre = floors.enforcePayableFloor({
    items: [{ id: 'instant-logo-kit', listUsd: 100 }],
    payableUsd: 27,
    preorder: true,
  });
  assert.strictEqual(pre.capped, false);
  assert.strictEqual(pre.payableUsd, 27);
});

// ── H1 public referral minting ──────────────────────────────────────────
check('H1 public ?ref= minting creates tracking-only 0% code, no commission', () => {
  referral._resetForTests();
  const minted = referral.ensureTrackedCode('ANYTHING');
  assert.strictEqual(minted.issued, 0);
  assert.strictEqual(minted.discount_pct, 0);
  assert.strictEqual(minted.payout_pct, 0);
  const row = referral.lookupCode('ANYTHING');
  assert.strictEqual(row.issued, 0);
  assert.throws(
    () => referral.recordRedemption({ code: 'ANYTHING', referredEmail: 'buyer@example.com', orderId: 'ord-h1', amountUsd: 49 }),
    /referral_code_not_issued/
  );
});

check('H1 legitimately issued code discounts and earns; claim upgrades tracking', () => {
  const issued = referral.ensureTrackedCode('PARTNER1', { ownerEmail: 'partner@example.com' });
  assert.strictEqual(issued.issued, 1);
  assert.strictEqual(issued.discount_pct, 10);
  const red = referral.recordRedemption({
    code: 'PARTNER1', referredEmail: 'buyer@example.com', orderId: 'ord-h1b', amountUsd: 100,
  });
  assert.strictEqual(red.payoutUsd, 20);
  const claimed = referral.claimTrackedCode('ANYTHING', 'claimer@example.com');
  assert.strictEqual(claimed.issued, 1);
  assert.strictEqual(claimed.discount_pct, 10);
  assert.throws(() => referral.claimTrackedCode('ANYTHING', 'thief@example.com'), /already_issued/);
  const own = referral.getOrCreateCode('customer@example.com');
  assert.strictEqual(own.issued, 1);
  assert.strictEqual(own.discount_pct, 10);
});

// ── H5 self-referral ────────────────────────────────────────────────────
check('H5 self-referral earns no commission and checkout wiring blocks discount', () => {
  assert.throws(
    () => referral.recordRedemption({ code: 'PARTNER1', referredEmail: 'partner@example.com', orderId: 'ord-h5', amountUsd: 100 }),
    /self_referral_forbidden/
  );
  const sovereign = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-commerce.js'), 'utf8');
  assert.ok(sovereign.includes('previewReferral(refCode, subtotalFiat, email)'), 'checkout passes buyer email');
  assert.ok(sovereign.includes('row.issued'), 'checkout honours issued codes only');
  assert.ok(sovereign.includes('email === owner'), 'checkout blocks self-referral discount');
  const commercial = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'commercial-layer.js'), 'utf8');
  assert.ok(commercial.includes('selfReferral'), 'commercial layer blocks self-referral');
});

// ── H3 preorder / bundle ────────────────────────────────────────────────
check('H3 preorder + bundle are mutually exclusive at checkout', () => {
  const sovereign = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-commerce.js'), 'utf8');
  assert.ok(sovereign.includes('preorder_bundle_exclusive'));
  assert.ok(sovereign.includes('enforcePayableFloor'), 'checkout enforces payable floor');
});

// ── H2 negotiation lowball ──────────────────────────────────────────────
check('H2 $0.01 lowball cannot confirm autonomously; counter respects 70% floor', () => {
  negotiation._resetForTests();
  const deal = negotiation.startDeal({
    productId: 'ent-engagement-kickoff', // $2,500 list
    buyer: { email: 'buyer@example.com', legalEntity: 'Buyer Inc' },
    offerUSD: 0.01,
  });
  assert.strictEqual(deal.listPriceUSD, 2500);
  const accepted = negotiation.accept(deal.id);
  assert.strictEqual(accepted.acceptedPriceUSD, 0.01);
  assert.strictEqual(accepted.requiresHumanOtp, true);
  assert.throws(() => negotiation.confirmAutonomous(deal.id), /human_otp_required_below_floor/);
  assert.notStrictEqual(negotiation.getDeal(deal.id).state, 'confirmed');
  // Human governance OTP is the only below-floor path.
  const otp = negotiation._peekOtp(deal.id);
  assert.ok(otp);
  const confirmed = negotiation.confirmGovernance(deal.id, otp);
  assert.strictEqual(confirmed.state, 'confirmed');

  const deal2 = negotiation.startDeal({
    productId: 'ent-engagement-kickoff',
    buyer: { email: 'buyer2@example.com', legalEntity: 'Buyer2 Inc' },
    offerUSD: 1,
  });
  const countered = negotiation.counter(deal2.id, 1, 'lowball');
  assert.ok(countered.counterOfferUSD >= 2500 * 0.7, 'counter at/above 70% floor');
  negotiation.accept(deal2.id);
  const auto = negotiation.confirmAutonomous(deal2.id);
  assert.strictEqual(auto.state, 'confirmed');
  assert.ok(auto.acceptedPriceUSD >= 2500 * 0.7);
});

// ── H6 dynamic-pricing quote ────────────────────────────────────────────
check('H6 basePrice 0 / below-catalog override rejected for priced SKUs', () => {
  const zero = pricing.getPrice('pro', { basePrice: 0, fresh: true });
  assert.strictEqual(zero.basePrice, 99);
  assert.ok(zero.finalPrice >= 99 * 0.6);
  const penny = pricing.getPrice('pro', { basePrice: 0.01, fresh: true });
  assert.strictEqual(penny.basePrice, 99);
  assert.ok(penny.finalPrice > 1);
});

check('H6 loyalty/volume need server-verified context; quote clamps to floor', () => {
  const anon = pricing.getPrice('pro', { basePrice: 100, fresh: true });
  const spoofed = pricing.getPrice('pro', { basePrice: 100, userId: 'x', quantity: 50, fresh: true });
  assert.strictEqual(spoofed.finalPrice, anon.finalPrice);
  const verified = pricing.getPrice('pro', {
    basePrice: 100, userId: 'x', quantity: 50, fresh: true, verifiedContext: true,
  });
  assert.ok(verified.finalPrice < anon.finalPrice);
  assert.ok(verified.finalPrice >= 60, 'floor clamp, not 0');
  // Deep coupon stack still clamps to the 60% floor.
  process.env.ZEUS_COUPON_LAUNCH50_ENABLED = '1';
  process.env.ZEUS_COUPON_LAUNCH50_EXPIRES_AT = new Date(Date.now() + 86400000).toISOString();
  const deep = pricing.getPrice('pro', {
    basePrice: 100, coupon: 'LAUNCH50', paymentMethod: 'btc', fresh: true,
  });
  assert.strictEqual(deep.finalPrice, 60);
  delete process.env.ZEUS_COUPON_LAUNCH50_ENABLED;
  delete process.env.ZEUS_COUPON_LAUNCH50_EXPIRES_AT;
});

// ── H7 autotuner ────────────────────────────────────────────────────────
check('H7 autotuner gated off by default and floored at 0.7x pinned seed', () => {
  assert.strictEqual(autotuner.isEnabled(), false);
  assert.strictEqual(autotuner.start({ pricer: pricing }), false);
  assert.deepStrictEqual(autotuner.tuneOnce(), { adjusted: 0, total: 0, disabled: true });
  assert.strictEqual(autotuner.FLOOR_MULT, 0.7);
  // registerService refuses to reprice a priced SKU below 0.7x pinned / to 0.
  assert.strictEqual(pricing.registerService('pro', 0), false);
  assert.strictEqual(pricing.registerService('pro', 10), false);
  assert.strictEqual(pricing.BASE_PRICES.pro, 99);
  assert.strictEqual(pricing.PINNED_BASE_PRICES.pro, 99);

  // Enabled: repeated low-conversion ticks never go below 0.7x pinned.
  process.env.PRICE_AUTOTUNER_ENABLED = '1';
  const seen = [];
  const fakePricer = {
    BASE_PRICES: { svc: 100 },
    PINNED_BASE_PRICES: { svc: 100 },
    registerService(id, price) { seen.push(price); this.BASE_PRICES[id] = price; return true; },
  };
  const orderStore = {
    getRecent: () => Array.from({ length: 100 }, () => ({ serviceId: 'svc', status: 'pending' })),
  };
  assert.strictEqual(autotuner.start({ pricer: fakePricer, orderStore }), true);
  for (let i = 0; i < 30; i += 1) autotuner.tuneOnce();
  autotuner.stop();
  delete process.env.PRICE_AUTOTUNER_ENABLED;
  assert.ok(seen.length > 0);
  assert.ok(Math.min(...seen) >= 70, `autotuner floor respected, min=${Math.min(...seen)}`);
});

console.log(`pricing-floors: ${passed} checks passed`);
