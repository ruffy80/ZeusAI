'use strict';

/**
 * tenant-manager-require-isolation.test.js
 *
 * Regression guard for issue #1332 (Wave 4 Cluster C FAIL-F repair):
 * plain require() of backend/modules/tenant-manager.js — and plain
 * `new TenantManager()` — must start zero timers. The 86,400,000 ms
 * (24 h) daily usage-reset interval that the constructor used to arm
 * may start only from an explicit start(); the timer is stored on the
 * instance, unref()'d, and stop() clears it. This also unblocks
 * tenant-billing.js, which require()s this module. Tenant behaviour
 * (createTenant/getStatus/getPlans/…) is unchanged.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/tenant-manager.js');

// ── 1. Plain require() + construction in an isolated child: no timers ───────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  if (typeof m.TenantManager !== 'function') { console.error('TenantManager class export missing'); process.exit(2); }
  const fresh = new m.TenantManager();
  global.setInterval = osi; global.setTimeout = ost;
  if (typeof fresh.start !== 'function' || typeof fresh.stop !== 'function' || typeof fresh.isRunning !== 'function') {
    console.error('missing start/stop/isRunning'); process.exit(2);
  }
  if (fresh.isRunning() !== false) { console.error('timer running after construction'); process.exit(2); }
  if (m.isRunning() !== false) { console.error('singleton timer running after require'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require()/construction must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require()/construction must not start setTimeout');
console.log('  ✓ plain require() + new TenantManager(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const tm = require(MODULE_PATH);
const { TenantManager } = tm;

assert.ok(tm instanceof TenantManager, 'default export is a TenantManager instance');
assert.strictEqual(tm.isRunning(), false, 'no timer running right after require()');

const fresh = new TenantManager();
const tenant = fresh.createTenant({ name: 'Isolation Probe Co', ownerId: 'owner-1', plan: 'pro' });
assert.ok(tenant && tenant.id && tenant.apiKey, 'createTenant() works without start()');
const status = fresh.getStatus();
assert.strictEqual(status.module, 'TenantManager', 'getStatus reports the module');
assert.strictEqual(status.total, 1, 'getStatus counts the created tenant');
assert.ok(fresh.getPlans() && fresh.getPlans().pro, 'getPlans() intact');
console.log('  ✓ functional roundtrip: createTenant/getStatus/getPlans unchanged');

// Explicit start()/stop() lifecycle is idempotent; timer stored + unref()'d.
assert.strictEqual(fresh.isRunning(), false, 'fresh instance starts stopped');
assert.deepStrictEqual(fresh.start(), { started: true });
assert.strictEqual(fresh.isRunning(), true, 'start() arms the usage-reset timer');
assert.ok(fresh._usageResetTimer && typeof fresh._usageResetTimer.hasRef === 'function' && fresh._usageResetTimer.hasRef() === false, 'usage-reset timer is unref()\'d');
assert.deepStrictEqual(fresh.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
assert.deepStrictEqual(fresh.stop(), { stopped: true });
assert.strictEqual(fresh.isRunning(), false, 'stop() clears the timer');
assert.strictEqual(fresh._usageResetTimer, null, 'stop() nulls the stored timer');
fresh.stop();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

console.log('✅ tenant-manager-require-isolation: passed');
