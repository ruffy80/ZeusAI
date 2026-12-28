'use strict';

/**
 * universal-value-ledger-init-guard.test.js
 *
 * Regression guard for issue #1329 (Wave 4 Cluster C FAIL-F repair):
 * ai_future_innovations/universalValueLedger.js init(engine) used to
 * throw `TypeError: engine.registerHook is not a function` when invoked
 * with a standard fixture engine that has no hook registry. init() must
 * now guard the registry: skip registration (and report it) when
 * registerHook is unavailable, and register 'valueTransfer' exactly as
 * before when it is available. Plain require() must also start no
 * timers.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/ai_future_innovations/universalValueLedger.js');

// ── 1. Plain require() in an isolated child: no timers ──────────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  console.log(JSON.stringify({ intervals, timeouts, id: m && m.id }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
assert.strictEqual(probe.id, 'universal-value-ledger', 'module id intact');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. init() guard behaviour ────────────────────────────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const ledger = require(MODULE_PATH);

assert.strictEqual(typeof ledger.init, 'function', 'init export intact');
assert.strictEqual(typeof ledger.transfer, 'function', 'transfer export intact');

// Missing / hook-less engines must not throw (the original defect).
assert.deepStrictEqual(ledger.init(), { registered: false, reason: 'engine.registerHook unavailable' });
assert.deepStrictEqual(ledger.init(null), { registered: false, reason: 'engine.registerHook unavailable' });
assert.deepStrictEqual(ledger.init({}), { registered: false, reason: 'engine.registerHook unavailable' });
assert.deepStrictEqual(ledger.init({ registerHook: 'not-a-function' }), { registered: false, reason: 'engine.registerHook unavailable' });
console.log('  ✓ init() with missing/hook-less engine: no throw, registration skipped + reported');

// A real hook registry receives exactly the same registration as before.
const calls = [];
const engine = { registerHook(name, fn) { calls.push([name, fn]); } };
assert.deepStrictEqual(ledger.init(engine), { registered: true });
assert.strictEqual(calls.length, 1, 'registerHook called once');
assert.strictEqual(calls[0][0], 'valueTransfer', 'hook name unchanged');
assert.strictEqual(calls[0][1], ledger.transfer, 'hook handler is the module transfer function');
console.log('  ✓ init() with a real registry: valueTransfer hook registered unchanged');

console.log('✅ universal-value-ledger-init-guard: passed');
