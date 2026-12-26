'use strict';

/**
 * multi-model-router-require-isolation.test.js
 *
 * Regression guard for issue #1292 (Tier-1 FAIL-F repair):
 * plain require() of backend/modules/multi-model-router.js must start zero
 * timers and must not hold the event loop. The router used to require
 * ai-smart-cache eagerly at import time, which started that module's
 * eviction/auto-tune intervals transitively. The cache is now lazy-loaded
 * on first use (_getSmartCache), so a future cache regression cannot
 * re-arm timers at import time. Functional routing API behaviour
 * (chooseProvider/getStatus/getPerformanceReport/recordOutcome/resetStats)
 * is unchanged.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/multi-model-router.js');

// ── 1. Plain require() in an isolated child: no timers, clean exit ──────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  for (const k of ['ask', 'chooseProvider', 'getStatus', 'getPerformanceReport', 'recordOutcome', 'resetStats']) {
    if (typeof m[k] !== 'function') { console.error('missing export ' + k); process.exit(2); }
  }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval (transitively or directly)');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout (transitively or directly)');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly (event loop not held)');

// ── 2. Functional routing roundtrip (no network) ────────────────────────────
const router = require(MODULE_PATH);
const status = router.getStatus();
assert.ok(status && typeof status === 'object', 'getStatus() returns an object');
const choice = router.chooseProvider('chat');
assert.ok(choice && typeof choice.provider === 'string' && choice.provider.length > 0, 'chooseProvider returns a provider');
const report = router.getPerformanceReport();
assert.ok(report && typeof report === 'object', 'getPerformanceReport() returns an object');
router.recordOutcome(choice.provider, 'chat', 'monetized');
router.resetStats();
console.log('  ✓ routing roundtrip: getStatus/chooseProvider/getPerformanceReport/recordOutcome/resetStats pass');

console.log('✅ multi-model-router-require-isolation: all tests passed');
