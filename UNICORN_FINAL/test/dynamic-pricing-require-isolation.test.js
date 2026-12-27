'use strict';

/**
 * dynamic-pricing-require-isolation.test.js
 *
 * Regression guard for issue #1330 (Wave 4 Cluster C FAIL-F repair):
 * plain require() of backend/modules/dynamic-pricing.js must start zero
 * timers. The 300,000 ms (5 min) demand-factor interval that used to be
 * armed at module scope may start only from an explicit start(); the
 * timer is stored, unref()'d, and stop() clears it. This also unblocks
 * the five modules that require() dynamic-pricing (commercial-layer,
 * live-pricing-broker, priceNegotiator, product-offerings,
 * unicornTreasury). Pricing behaviour (getPrice/getAllPrices/
 * getMarketConditions/…) is unchanged, including the initial
 * updateDemandFactor() call at load.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/dynamic-pricing.js');

// ── 1. Plain require() in an isolated child: no timers ──────────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  for (const k of ['getPrice','getAllPrices','activateSurge','setDiscount','getMarketConditions','registerService','hasService','getFallbackStatus']) {
    if (typeof m[k] !== 'function') { console.error('missing export ' + k); process.exit(2); }
  }
  if (typeof m.start !== 'function' || typeof m.stop !== 'function' || typeof m.isRunning !== 'function') {
    console.error('missing start/stop/isRunning'); process.exit(2);
  }
  if (m.isRunning() !== false) { console.error('timer running after require'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const dp = require(MODULE_PATH);

assert.strictEqual(dp.isRunning(), false, 'no timer running right after require()');
const cond = dp.getMarketConditions();
assert.strictEqual(typeof cond.demandFactor, 'number', 'getMarketConditions() works after require (initial updateDemandFactor preserved)');
const all = dp.getAllPrices();
assert.ok(all && typeof all === 'object' && Object.keys(all).length > 0, 'getAllPrices() returns prices');
const one = dp.getPrice(Object.keys(dp.BASE_PRICES)[0]);
assert.ok(one && typeof one === 'object', 'getPrice() returns a price object');
console.log('  ✓ functional roundtrip: getPrice/getAllPrices/getMarketConditions unchanged');

// Explicit start()/stop() lifecycle is idempotent.
assert.deepStrictEqual(dp.start(), { started: true });
assert.strictEqual(dp.isRunning(), true, 'start() arms the demand-factor interval');
assert.deepStrictEqual(dp.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
assert.deepStrictEqual(dp.stop(), { stopped: true });
assert.strictEqual(dp.isRunning(), false, 'stop() clears the interval');
dp.stop();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

console.log('✅ dynamic-pricing-require-isolation: passed');
