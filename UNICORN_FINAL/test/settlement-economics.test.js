'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'unicorn-settlements-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DISABLE_SELF_MUTATION: '1',
  UNICORN_RUNTIME_PROFILE: 'stable',
  ZEUS_STATE_DIR: tmp,
  SITE_SIGN_KEY_FILE: path.join(tmp, 'unused.pem'),
  ATRO_DATA_DIR: path.join(tmp, 'treasury'),
  CEGE_DATA_DIR: path.join(tmp, 'cege'),
  ATRO_COMMERCE_DIR: tmp,
  UNICORN_COMMERCE_DIR: tmp,
  ATRO_AI_COST_FILE: path.join(tmp, 'costs.json'),
  AI_COST_MAX_ENTRIES: '20000',
  AI_MONTHLY_BUDGET_USD: '100',
  MODEL_LEASE_PROFIT_FRACTION: '0.25',
  PROFIT_AUTOPILOT_MARKETING_BUDGET_USD: '500',
});

const treasury = require('../backend/modules/autonomous-treasury-reconciler');
const metrics = require('../backend/modules/reality-metrics');
const autopilot = require('../backend/modules/profit-autopilot');
const cfo = require('../backend/modules/ai-cfo-agent');
const earn = require('../backend/modules/earn-then-lease');
const costsFile = process.env.ATRO_AI_COST_FILE;
const ordersFile = path.join(tmp, 'orders.jsonl');
const receiptsFile = path.join(tmp, 'uaic-receipts.jsonl');
const now = Date.now();
const iso = new Date(now).toISOString();
const old = now - 60 * 86400000;
const oldIso = new Date(old).toISOString();
const write = (file, rows) => fs.writeFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
const costs = entries => fs.writeFileSync(costsFile, JSON.stringify(entries));
const btc = {
  status: 'paid', orderId: 'btc', serviceId: 'starter', paid_via: 'btc', subtotal_fiat: 80,
  txids: ['a'.repeat(64)], paid_at: iso, amount_sats: 80000, buyer: { email: 'buyer@example.org' },
  created_at: new Date(now - 3600000).toISOString(),
};
const paypal = {
  ...btc, orderId: 'paypal', serviceId: 'expert', paid_via: 'paypal', txids: [],
  subtotal_fiat: 50, provider_settle: { provider: 'paypal', providerRef: 'capture-1' },
  affiliate: { redemption: { payoutUsd: 5 } },
};
const mirror = {
  id: 'legacy', orderId: 'paypal', status: 'paid', amount: 50, paidAt: iso,
  confirmation: { by: 'capture', network: 'paypal', status: 'COMPLETED', captureId: 'capture-1' },
};
const history = { ...btc, orderId: 'old', subtotal_fiat: 2000, paid_at: oldIso, txids: ['b'.repeat(64)] };
let calls = 0;
const channel = { name: 'test', currency: 'USD', clicks: 20, impressions: 120, conversions: 1, spend: 10, revenue: 30 };
autopilot.configure({
  livePricingBroker: { getSnapshot: () => ({ items: [
    { id: 'enterprise', name: 'Enterprise', priceUsd: 1000 },
    { id: 'expert', name: 'Expert', priceUsd: 120 },
    { id: 'starter', name: 'Starter', priceUsd: 80 },
  ] }) },
  autoMarketing: {
    getMeasuredChannelInputs: () => ({
      generatedAt: iso, measured: true, source: 'test-fixture', windowDays: 30, channels: [channel],
    }),
    allocateBudget: ([row], budget) => {
      calls++;
      return {
        allocation: [{ channel: row.name, allocation: budget, roas: 3 }],
        projectedRevenue: budget * 3, projectedRoas: 3,
      };
    },
  },
});
// No production cost ledger should be initialized by this test. Simulate a
// smaller in-memory budget as can happen with independent site/backend processes.
earn.setProbes({ spentUsd: 0 });
let passed = 0;
async function check(name, run) {
  await run();
  passed++;
  console.log('✓', name);
}

async function main() {
  await check('missing costs leave profit unknown and measured proposals on hold', () => {
    write(ordersFile, [btc, paypal, history]);
    const totals = treasury.reconcileLedger().totals;
    assert.equal(totals.realPaidOrders, 3);
    assert.equal(totals.trueNetProfitUsd, null);
    assert.equal(totals.trailing30dProfitUsd, null);
    assert.equal(totals.economicsReady, false);
    assert.equal(cfo.getStatus().profit, null);
    assert.equal(earn.rung().lane, 'free');
    assert.equal(autopilot.refresh().marketingAllocation.reason, 'ai_cost_window_unavailable');
    assert.equal(calls, 0);
  });

  await check('one settlement per identity and proof, including completed UAIC PayPal captures', () => {
    write(ordersFile, [
      btc, btc, paypal, history,
      { ...btc, orderId: 'test', mock: true },
      { ...btc, orderId: 'eur', currency: 'EUR', txids: ['c'.repeat(64)] },
      { ...btc, orderId: 'future', paid_at: new Date(now + 600000).toISOString() },
      { ...paypal, orderId: 'blank', provider_settle: null, provider_refs: [{}] },
      { ...paypal, orderId: 'wrong', provider_settle: { provider: 'stripe', providerRef: 'other' } },
    ]);
    const standalone = { ...mirror, orderId: 'capture-order', confirmation: { ...mirror.confirmation, captureId: 'capture-2' } };
    write(receiptsFile, [
      mirror, mirror, standalone, standalone,
      { ...mirror, orderId: 'same-payment' },
      { ...mirror, orderId: 'smoke', confirmation: { ...mirror.confirmation, by: 'loopback' } },
      { ...mirror, orderId: 'not-captured', confirmation: { ...mirror.confirmation, status: 'FAILED' } },
      { ...mirror, orderId: 'reversed' }, { ...mirror, orderId: 'reversed', status: 'revoked', confirmation: {} },
    ]);
    const previous = treasury.lastReconcile;
    treasury.getTreasurySnapshot();
    assert.equal(treasury.lastReconcile, previous);
    const report = treasury.reconcileLedger();
    // Three orders were reconciled in the previous run. Reading the public
    // snapshot must leave the new capture for the scheduled reconciler.
    assert.equal(report.totals.newlyReconciled, 1);
    const sales = metrics._orderStats();
    assert.equal(report.totals.realPaidOrders, 4);
    assert.equal(report.totals.duplicateProofsExcluded, 1);
    assert.equal(report.totals.grossRevenueUsd, 2180);
    assert.equal(report.totals.trailing30dGrossUsd, 180);
    assert.equal(sales.paid, report.totals.realPaidOrders);
    assert.equal(sales.paid30d, 3);
    assert.equal(sales.revenue30dUsd, 180);
    assert.equal(treasury.reconcileLedger().totals.newlyReconciled, 0);
  });

  await check('one 30-day window, recorded costs, margin-ranked offers and bounded proposals', () => {
    write(ordersFile, [btc, paypal, history]);
    write(receiptsFile, [mirror]);
    costs([{ ts: old, costUsd: 500 }, { ts: now, costUsd: 10 }]);
    const totals = treasury.reconcileLedger().totals;
    assert.equal(totals.aiFulfillmentCostUsd, 510);
    assert.equal(totals.trailing30dAiCostUsd, 10);
    assert.equal(totals.paymentRailFeesUsd, 2.24);
    assert.equal(totals.affiliateLiabilityUsd, 5);
    assert.equal(totals.trailing30dNetUsd, 122.76);
    assert.equal(totals.trailing30dProfitUsd, 112.76);
    assert.equal(totals.trueNetProfitUsd, 1612.76);
    assert.equal(cfo.getStatus().revenue, 130);
    assert.equal(cfo.getStatus().profit, 112.76);
    const rung = earn.rung();
    assert.equal(rung.confirmedUsd, 130);
    assert.equal(rung.onchainUsd, 80);
    assert.equal(rung.providerUsd, 50);
    assert.equal(rung.earnedCapUsd, 30.69);
    assert.equal(rung.remainingUsd, 20.69);
    const result = autopilot.refresh();
    assert.equal(result.topOffers[0].id, 'starter');
    assert.equal(result.marketingAllocation.totalBudget, 112.76);
    assert.equal(result.marketingAllocation.status, 'modeled_only');
    assert.equal(result.settlementDecision.spendExecuted, false);
    assert.equal(calls, 1);
  });

  await check('refunds override stale receipts, close paid AI eligibility and stay out of recovery', async () => {
    write(ordersFile, [btc, paypal, history, { ...paypal, status: 'refunded' }, { ...btc, status: 'revoked' }]);
    write(receiptsFile, [mirror, { ...mirror, orderId: 'btc', amount: 80, confirmation: { txid: btc.txids[0] } }]);
    const totals = treasury.reconcileLedger().totals;
    assert.equal(totals.realPaidOrders, 1);
    assert.equal(totals.reversedOrders, 2);
    assert.equal(totals.trailing30dProfitUsd, -10);
    assert.equal(metrics._orderStats().paid30d, 0);
    assert.equal(treasury.runRecoverySweep().candidatesFound, 0);
    assert.equal(earn.rung().lane, 'free');
    assert.equal(cfo.getStatus().profit, -10);
    assert.equal(cfo.getStatus().forecastMonths, 0);
    const result = autopilot.refresh();
    assert.equal(result.marketingAllocation.status, 'unavailable');
    const { campaigns } = await autopilot.runAction({ action: 'campaigns' });
    assert.ok(campaigns.every(c => !c.products.includes('starter') && !c.products.includes('expert')));
    assert.equal(calls, 1);
  });

  await check('negative contribution is retained and cannot fund marketing or priced AI', () => {
    write(receiptsFile, []);
    write(ordersFile, [{ ...paypal, affiliate: { redemption: { payoutUsd: 60 } } }]);
    const totals = treasury.reconcileLedger().totals;
    assert.equal(totals.trailing30dNetUsd, -12.24);
    assert.equal(totals.trailing30dProfitUsd, -22.24);
    assert.equal(earn.rung().lane, 'free');
    assert.equal(cfo.getStatus().latestDecision.profitMargin, -44.5);
    assert.equal(autopilot.refresh().settlementDecision.action, 'review_costs');
    assert.equal(calls, 1);
  });

  await check('unknown payouts and malformed or incomplete cost windows cannot imply margin', () => {
    write(ordersFile, [{ ...paypal, affiliate: { ref: 'a' } }]);
    assert.equal(treasury.reconcileLedger().totals.affiliateLiabilityUsd, null);
    assert.equal(earn.rung().lane, 'free');
    write(ordersFile, [btc, paypal]);
    for (const invalid of [[], { totalCostUsd: 1 }, [{ ts: now, costUsd: -2 }], [{ costUsd: 1 }]]) {
      costs(invalid);
      assert.equal(treasury.reconcileLedger().totals.trailing30dProfitUsd, null);
      assert.equal(earn.rung().lane, 'free');
      assert.equal(cfo.getStatus().armed, false);
      assert.equal(autopilot.refresh().marketingAllocation.status, 'unavailable');
    }
    process.env.AI_COST_MAX_ENTRIES = '1';
    costs([{ ts: now, costUsd: 2 }]);
    assert.equal(treasury.reconcileLedger().totals.economicsReady, false);
    process.env.AI_COST_MAX_ENTRIES = '20000';
    assert.equal(calls, 1);
  });

  await check('a broken append cannot expose the previous success as current', () => {
    fs.appendFileSync(ordersFile, '{"status":"refunded"');
    assert.equal(treasury.reconcileLedger().ok, false);
    assert.equal(metrics._orderStats().paid, 0);
    assert.equal(cfo.getStatus().armed, false);
    assert.equal(earn.rung().lane, 'free');
    assert.equal(autopilot.refresh().settlementDecision.reason, 'settlement_ledger_invalid');
    assert.equal(calls, 1);
  });

  console.log('✅ settlement-economics: ' + passed + ' tests passed');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  earn.clearProbes();
  fs.rmSync(tmp, { recursive: true, force: true });
});
