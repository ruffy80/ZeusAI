'use strict';

// WP-091 — Margin-safe pricing & scope-cap contract test.
// Locks worst-case net revenue (list * 0.90 BTC * 0.80 after 20% referral = 0.72x)
// and guarantees no unbounded scope or loss-making per-unit tiers can regress.
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const instant = require('../src/commerce/instant-catalog');
const money = require('../src/commerce/money-services');
const dfy = require('../src/commerce/dfy-automation');

const WORST_CASE_NET_MULT = 0.9 * 0.8; // -10% BTC direct and -20% referral commission

function catalogPrice(id) {
  const row = instant.all().find((r) => r.id === id);
  assert.ok(row, 'missing SKU in instant-catalog: ' + id);
  return Number(row.priceUSD);
}

// 1. Agency 50 worst-case net >= $10/site/month and monotonic catalog/money parity
const a5 = catalogPrice('instant-agency-audit-5');
const a20 = catalogPrice('instant-agency-audit-20');
const a50 = catalogPrice('instant-agency-audit-50');
assert.strictEqual(a5, money.AGENCY_TIERS['instant-agency-audit-5'].priceUSD);
assert.strictEqual(a20, money.AGENCY_TIERS['instant-agency-audit-20'].priceUSD);
assert.strictEqual(a50, money.AGENCY_TIERS['instant-agency-audit-50'].priceUSD);
assert.ok(a5 < a20 && a20 < a50, 'agency tiers must increase strictly');
assert.ok(a50 * WORST_CASE_NET_MULT / 50 >= 10, `agency-50 worst-case net/site must be >= $10 (got ${(a50 * WORST_CASE_NET_MULT / 50).toFixed(2)})`);
assert.ok(a50 / 50 <= a20 / 20 && a20 / 20 <= a5 / 5, 'agency per-site list price must stay monotonically decreasing');

// 2. DFY Scale has a finite, explicit gap cap (never Infinity)
const scaleCfg = dfy.SUPPORTED && dfy.SUPPORTED['instant-dfy-fix-scale'];
if (scaleCfg) {
  assert.ok(Number.isFinite(scaleCfg.maxGaps) && scaleCfg.maxGaps <= 20, 'dfy-fix-scale maxGaps must be finite <= 20');
}
const dfyScaleDesc = instant.all().find((r) => r.id === 'instant-dfy-fix-scale').description;
assert.ok(/up to 20 audit gaps/i.test(dfyScaleDesc), 'dfy-fix-scale description must state explicit gap cap');
assert.ok(!/all audit gaps/i.test(dfyScaleDesc), 'dfy-fix-scale must not promise unbounded "all audit gaps"');
assert.ok(Number.isFinite(money.DFY_TIERS['instant-dfy-fix-scale'].priceUSD));
assert.ok(/up to 20 audit gaps/i.test(money.DFY_TIERS['instant-dfy-fix-scale'].scope));

// 3. Hosted Agent tiers: parity + bounded compute exposure per run
const hFloors = [
  ['instant-hosted-agent-starter', 1.00],
  ['instant-hosted-agent-growth', 0.25],
  ['instant-hosted-agent-scale', 0.18],
];
for (const [id, minNetPerRun] of hFloors) {
  const list = catalogPrice(id);
  const tier = money.HOSTED_AGENT_TIERS[id];
  assert.strictEqual(list, tier.priceUSD, id + ' catalog/money parity');
  const netPerRun = (list * WORST_CASE_NET_MULT) / tier.runsPerMonth;
  assert.ok(netPerRun >= minNetPerRun, `${id} worst-case net/run ${netPerRun.toFixed(3)} < ${minNetPerRun}`);
  const row = instant.all().find((r) => r.id === id);
  assert.ok(/overages quoted separately/i.test(row.description), id + ' must disclose overage cap');
}

console.log('wp091-margin-floors OK: agency-50 ($699), dfy-scale (capped 20 gaps), hosted-agent (149/399/1299) verified');
