'use strict';

/**
 * payment-gateway-get-stats.test.js
 *
 * Regression guard for issue #1331 (Wave 4 Cluster C FAIL-F repair):
 * paymentGateway.js getStats() used to throw
 * `TypeError: Cannot convert object to primitive value` when a stored
 * payment row carried a non-primitive total/method (e.g. a
 * null-prototype object coming back from a fixture/store), because it
 * did a bare `sum + p.total` and used `p.method` directly as an object
 * key. getStats() must coerce safely: non-numeric totals count as 0,
 * string totals count at face value, non-primitive methods group under
 * 'unknown'. Normal rows behave exactly as before.
 *
 * The test stubs the module's `../db`, `axios` and `qrcode`
 * dependencies via Module._load so it runs in full isolation with
 * adversarial rows — the exact rows that reproduced the defect.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/paymentGateway.js');

// ── Adversarial fixture rows ─────────────────────────────────────────────────
// Row 1 reproduces the defect exactly: total and method are
// null-prototype objects — `0 + total` and `acc[method]` both throw
// "Cannot convert object to primitive value" on the original code.
const nullProto = () => Object.create(null);
const rows = [
  { txId: 'tx-poison', status: 'completed', total: nullProto(), method: nullProto() },
  { txId: 'tx-string', status: 'completed', total: '49.50', method: 'card' },
  { txId: 'tx-plain', status: 'pending', total: 10, method: 'card' },
  { txId: 'tx-num', status: 'completed', total: 0.5, method: 'crypto_btc' },
];

const fakeDb = {
  payments: {
    list: () => rows.slice(),
    save: () => {},
    findByTxId: () => null,
  },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'axios') return { get: async () => ({ data: {} }), post: async () => ({ data: {} }) };
  if (request === 'qrcode') return { toDataURL: async () => '', toString: async () => '' };
  if (request === '../db' || /backend[/\\]db$/.test(request)) return fakeDb;
  return originalLoad.apply(this, arguments);
};
let gateway;
try {
  delete require.cache[MODULE_PATH];
  gateway = require(MODULE_PATH);
} finally {
  Module._load = originalLoad;
}

assert.ok(gateway && typeof gateway.getStats === 'function', 'getStats export intact');

// ── getStats() must not throw on the adversarial rows ────────────────────────
const stats = gateway.getStats();
assert.strictEqual(stats.totalPayments, 4, 'all rows counted');
assert.strictEqual(stats.completedPayments, 3, 'completed rows counted');
assert.strictEqual(stats.pendingPayments, 1, 'pending rows counted');
assert.strictEqual(stats.revenue, 50, 'revenue = 0 (poisoned) + 49.50 (string) + 0.5 (number)');
assert.deepStrictEqual(stats.byMethod, { unknown: 1, card: 2, crypto_btc: 1 }, 'byMethod groups non-primitive methods under unknown');
assert.strictEqual(typeof stats.activeMethods, 'number', 'activeMethods is a number');
assert.ok(Array.isArray(stats.supportedStatuses), 'supportedStatuses intact');
console.log('  ✓ getStats(): no throw on non-primitive total/method; totals and byMethod coerced safely');

// ── Normal behaviour unchanged ───────────────────────────────────────────────
rows.length = 0;
rows.push(
  { txId: 'tx-a', status: 'completed', total: 100, method: 'card' },
  { txId: 'tx-b', status: 'completed', total: 250.25, method: 'paypal' },
  { txId: 'tx-c', status: 'processing', total: 75, method: 'card' },
);
const clean = gateway.getStats();
assert.strictEqual(clean.totalPayments, 3);
assert.strictEqual(clean.completedPayments, 2);
assert.strictEqual(clean.pendingPayments, 1);
assert.strictEqual(clean.revenue, 350.25, 'revenue sums completed totals exactly as before');
assert.deepStrictEqual(clean.byMethod, { card: 2, paypal: 1 }, 'byMethod unchanged for normal rows');
console.log('  ✓ getStats(): normal rows behave exactly as before');

console.log('✅ payment-gateway-get-stats: passed');
