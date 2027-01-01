#!/usr/bin/env node
'use strict';
/**
 * PRICING-TRUTH/1.0 — the permanent pricing-truth contract (WP-147,
 * owner directive 2027-01-01: the price must be right, we must not
 * deceive ourselves).
 *
 * For EVERY SKU in the BILLSEM/1.0 registry this suite simulates the
 * real checkout stack from src/site/sovereign-commerce.js —
 *   list -> BTC rail -10% -> deepest referral coupon the SKU allows
 *   (50%, skipped entirely when the SKU is coupon-stack-blocked)
 *   -> enforcePayableFloor clamp -> 20% referral commission
 * and fails when the resulting worst-case seller net falls below the
 * net at the SKU's own floor. It also pins the Finch #1469 margin
 * decisions (llms-express 80% floor + no stacking, Fix Pack $10 net
 * floor when stacked, 80% bucket + no stacking for every LLM- or
 * manual-work SKU) so a lost capability flag can never silently
 * reopen a loss path, and keeps the declared-but-unlisted annual
 * variants at exactly 10x their monthly SKU.
 */
const assert = require('node:assert/strict');

const floors = require('../src/commerce/pricing-floors');
const bs = require('../src/commerce/billing-semantics');

const REFERRAL_PCT = 20;
const BTC_FACTOR = 0.9;      // sovereign-commerce BTC rail discount
const MAX_COUPON_FACTOR = 0.5; // referral discount_pct is clamped to <= 50 at checkout

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok -', name); }

function itemFor(id, entry) {
  return {
    id,
    billing: entry.archetype === 'subscription_monthly' ? 'monthly' : undefined,
  };
}

// Mirror of the sovereign-commerce stack for one unit of one SKU.
function worstCase(id, entry) {
  const list = entry.priceUSD;
  const item = itemFor(id, entry);
  const blocked = floors.isCouponStackBlocked(item);
  const floor = floors.floorFor(item, list);
  const stacked = Math.round(list * BTC_FACTOR * (blocked ? 1 : MAX_COUPON_FACTOR) * 100) / 100;
  const enforced = floors.enforcePayableFloor({
    items: [{ ...item, listUsd: list }],
    payableUsd: stacked,
    couponStacked: !blocked,
  });
  return {
    list,
    blocked,
    floor,
    payable: enforced.payableUsd,
    net: floors.netAfterReferralCommission(enforced.payableUsd, REFERRAL_PCT),
    netAtFloor: floors.netAfterReferralCommission(floor, REFERRAL_PCT),
  };
}

const ids = Object.keys(bs.SKUS);

check(`registry covers the whole shelf (${ids.length} SKUs, each with a sane floor)`, () => {
  assert.ok(ids.length >= 87, `expected at least the 87 audited SKUs, got ${ids.length}`);
  for (const id of ids) {
    const entry = bs.SKUS[id];
    assert.ok(Number.isFinite(entry.priceUSD) && entry.priceUSD > 0, `${id}: list price must be positive`);
    const floor = floors.floorFor(itemFor(id, entry), entry.priceUSD);
    assert.ok(floor > 0 && floor <= entry.priceUSD, `${id}: floor ${floor} outside (0, ${entry.priceUSD}]`);
  }
});

check('worst-case stack never nets below the floor net, for every SKU', () => {
  for (const id of ids) {
    const w = worstCase(id, bs.SKUS[id]);
    assert.ok(w.payable >= w.floor - 1e-9,
      `${id}: worst-case payable ${w.payable} below floor ${w.floor}`);
    assert.ok(w.net >= w.netAtFloor - 0.01,
      `${id}: worst-case net ${w.net} below net@floor ${w.netAtFloor} (list $${w.list})`);
    assert.ok(w.payable >= Math.round(w.list * 0.6 * 100) / 100 - 0.01,
      `${id}: worst-case payable ${w.payable} below the 40% total-discount cap on $${w.list}`);
  }
});

check('#1469 wedge: $9 llms-express keeps its 80% floor and can never coupon-stack', () => {
  const item = { id: 'instant-llms-express' };
  assert.strictEqual(floors.floorFor(item, 9), 7.2);
  assert.strictEqual(floors.isCouponStackBlocked(item), true);
  const w = worstCase('instant-llms-express', bs.SKUS['instant-llms-express']);
  assert.strictEqual(w.payable, 8.1);  // BTC -10% only; no coupon can apply
  assert.strictEqual(w.net, 6.48);
});

check('#1469 wedge: $19 Fix Pack nets at least $10 whenever anything stacks', () => {
  const item = { id: 'instant-ai-fix-pack' };
  assert.strictEqual(floors.couponStackFloorFor(item, 19, REFERRAL_PCT), 12.5);
  const w = worstCase('instant-ai-fix-pack', bs.SKUS['instant-ai-fix-pack']);
  assert.ok(w.net >= 10, `fix-pack worst-case net ${w.net} < $10`);
});

check('hero audit floor stays $39 absolute on the $49 list', () => {
  assert.strictEqual(floors.floorFor({ id: 'instant-website-audit' }, 49), 39);
});

check('every LLM/manual SKU in the capability registry sits in the 80% bucket, stack-blocked', () => {
  const flagged = Object.keys(floors.SKU_CAPABILITY_FLAGS);
  assert.ok(flagged.length >= 19, `capability registry shrank unexpectedly (${flagged.length})`);
  for (const id of flagged) {
    assert.strictEqual(floors.categoryFor({ id }), 'hosted_rag_credits', `${id}: category`);
    assert.strictEqual(floors.floorFor({ id }, 100), 80, `${id}: floor at $100 list`);
    assert.strictEqual(floors.isCouponStackBlocked({ id }), true, `${id}: coupon stacking must be blocked`);
    const cap = floors.capabilityFor({ id });
    assert.ok(cap.usesLlm === true || cap.manualWork === true, `${id}: capability flags lost`);
  }
});

check('LLM-run subscription families resolve to the 80% bucket from the shelf registry', () => {
  for (const id of ids) {
    const entry = bs.SKUS[id];
    if (entry.archetype !== 'subscription_monthly') continue;
    if (!['CITRUN_TERM', 'CAPWATCH_TERM', 'HAGENT_BILLING'].includes(entry.enforcement)) continue;
    const floor = floors.floorFor(itemFor(id, entry), entry.priceUSD);
    assert.ok(floor >= Math.round(entry.priceUSD * 0.8 * 100) / 100 - 0.01,
      `${id}: floor ${floor} below 80% of $${entry.priceUSD}`);
  }
});

check('human-fulfilled professional builds resolve to the 80% bucket', () => {
  for (const id of ids) {
    if (!id.startsWith('professional-')) continue;
    assert.strictEqual(floors.categoryFor({ id }), 'hosted_rag_credits', `${id}: category`);
    assert.strictEqual(floors.isCouponStackBlocked({ id }), true, `${id}: stack-blocked`);
  }
});

check('variable-cost cap never exceeds 40% of net@floor, for every SKU', () => {
  for (const id of ids) {
    const entry = bs.SKUS[id];
    const cap = floors.variableCostCapFor(itemFor(id, entry), entry.priceUSD, { payoutPct: REFERRAL_PCT });
    assert.ok(cap.maxVariableCostUsd >= 0, `${id}: negative cost cap`);
    assert.ok(cap.maxVariableCostUsd <= Math.round(cap.netAtFloorUsd * 0.4 * 100) / 100 + 0.01,
      `${id}: cost cap ${cap.maxVariableCostUsd} exceeds 40% of net@floor ${cap.netAtFloorUsd}`);
    assert.strictEqual(cap.floorUsd, floors.floorFor(itemFor(id, entry), entry.priceUSD),
      `${id}: cap floor disagrees with floorFor`);
  }
});

check('declared-but-unlisted annual variants stay at exactly 10x monthly, unlisted', () => {
  const variants = Object.entries(bs.ANNUAL_VARIANTS);
  assert.ok(variants.length >= 17, `expected at least 17 annual variants, got ${variants.length}`);
  for (const [vid, v] of variants) {
    assert.strictEqual(v.listed, false, `${vid}: annual variant must stay unlisted until its checkout ships whole`);
    assert.strictEqual(v.priceUSD, bs.SKUS[v.monthlyId].priceUSD * bs.ANNUAL_PRICE_MULTIPLE,
      `${vid}: annual price must be exactly ${bs.ANNUAL_PRICE_MULTIPLE}x ${v.monthlyId}`);
  }
});

check('SUBSCRIPTION-REPRICE/1.0 (WP-151): benchmarked subscription list prices are pinned', () => {
  // Owner directive 2027-01-01: every subscription price correct per
  // service vs delivered scope + worldwide market (benchmark in the
  // PRICING_TRUTH_AUDIT addendum). These pins fail CI if a repriced
  // subscription drifts back without a new benchmark.
  const expected = {
    'instant-website-audit-monitor': 49,   // benchmark verdict: CORRECT, unchanged
    'instant-agency-audit-5': 149,         // unchanged
    'instant-agency-audit-20': 299,        // unchanged
    'instant-agency-audit-50': 745,        // was 699 — per-site price below agency resale band; $799 first chosen broke the WP-091 per-site monotonicity contract ($15.98/site > $14.95 for the 20-tier), $745 = $14.90/site is the highest round price preserving it
    'instant-citation-monitor-starter': 59,  // was 99 — readiness (not measured citations) vs Peec/Otterly per-prompt
    'instant-citation-monitor-growth': 99,   // was 149
    'instant-citation-monitor-scale': 179,   // was 249
    'instant-content-autopilot': 149,      // was 99 — $24.75/page vs $90-110 market per page
    'instant-hosted-agent-starter': 99,    // was 149 — price corrected AND Starter cap cut 100 -> 70 runs at landing so worst-case net/run $1.02 keeps the WP-091 $1.00/run floor
    'instant-hosted-agent-growth': 399,    // unchanged
    'instant-hosted-agent-scale': 1299,    // unchanged
    'instant-rag-hosted-starter': 99,      // was 149 — founding-assisted until RAGREFRESH #1483; re-benchmark then
    'instant-rag-hosted-growth': 199,      // was 299
    'instant-rag-hosted-scale': 349,       // was 499
    'instant-brand-monitor-starter': 199,  // was 349 — detection-only vs DRP self-serve band
    'instant-brand-monitor-growth': 449,   // was 699
    'instant-brand-monitor-scale': 999,    // was 1299 — no takedown path included
  };
  for (const [id, price] of Object.entries(expected)) {
    assert.ok(bs.SKUS[id], `${id}: missing from the registry`);
    assert.strictEqual(bs.SKUS[id].priceUSD, price,
      `${id}: list price drifted from the WP-151 benchmark pin ($${price})`);
  }
});

console.log(`\npricing-truth-contract: ${passed} checks passed over ${ids.length} SKUs\n`);
