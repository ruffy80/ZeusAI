'use strict';

const assert = require('assert');
process.env.ZK_REVENUE_PROOF_SECRET = process.env.ZK_REVENUE_PROOF_SECRET || 'test-secret-with-at-least-thirty-two-characters';
const zk = require('../backend/modules/zk-revenue-proof');

zk.configure({
  realityMetrics: {
    snapshot: () => ({
      ok: true,
      source: 'test verified receipt ledger',
      revenue: { paidUsd: 60000, paid30dUsd: 60000, windowDays: 30, currency: 'USD' },
      orders: { paid: 3, paid30d: 3 },
    }),
  },
});

const status = zk.getStatus();
assert.equal(status.ok, true);
assert.equal(status.verifiedPaidUsdAllTime, 60000);

Promise.resolve(zk.process({ action: 'generate', minimumMonthlyRevenueUsd: 50000 })).then((issued) => {
  assert.equal(issued.ok, true);
  assert.ok(issued.proof && issued.proof.signature);
  return zk.process({ action: 'verify', proof: issued.proof, minimumMonthlyRevenueUsd: 50000 });
}).then((verified) => {
  assert.equal(verified.ok, true);
  assert.equal(verified.verified, true);
  assert.equal(verified.satisfiesMinimumRevenue, true);
  console.log('✅ zk-revenue-proof.test.js: passed');
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
