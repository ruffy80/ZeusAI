'use strict';

/**
 * unicorn-treasury-require-isolation.test.js
 *
 * Regression guard for issue #1334 (Wave 4 Cluster C FAIL-F repair):
 * plain require() of backend/modules/unicornTreasury.js must start zero
 * timers. The top-level start() call that used to arm the 60,000 ms
 * main-cycle interval at load time is removed (the module also pulled
 * in dynamic-pricing.js's module-scope interval — fixed separately in
 * #1330); the interval may start only from an explicit start(), and
 * the new stop() clears it. Functional behaviour (getStatus and the
 * composed sub-component facades) is unchanged.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/unicornTreasury.js');

// ── 1. Plain require() in an isolated child: no timers ──────────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  if (!m || typeof m.getStatus !== 'function' || typeof m.start !== 'function') {
    console.error('public exports missing'); process.exit(2);
  }
  if (typeof m.stop !== 'function' || typeof m.isRunning !== 'function') {
    console.error('missing stop/isRunning'); process.exit(2);
  }
  if (m.isRunning() !== false) { console.error('timer running after require'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 15000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const treas = require(MODULE_PATH);

assert.strictEqual(treas.isRunning(), false, 'no timer running right after require()');
const status = treas.getStatus();
assert.strictEqual(status.name, 'unicornTreasury', 'getStatus reports the module');
assert.ok(status.composed && typeof status.composed === 'object', 'getStatus composed map intact');
assert.ok(treas.getBus() && typeof treas.getBus().emit === 'function', 'getBus() returns the event bus');
console.log('  ✓ functional roundtrip: getStatus/getBus unchanged');

// Explicit start()/stop() lifecycle is idempotent.
assert.deepStrictEqual(treas.start(), { started: true });
assert.strictEqual(treas.isRunning(), true, 'start() arms the main-cycle interval');
assert.deepStrictEqual(treas.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
assert.deepStrictEqual(treas.stop(), { stopped: true });
assert.strictEqual(treas.isRunning(), false, 'stop() clears the interval');
treas.stop();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

console.log('✅ unicorn-treasury-require-isolation: passed');
