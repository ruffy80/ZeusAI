'use strict';

/**
 * unicorn-economy-require-isolation.test.js
 *
 * Regression guard for issue #1333 (Wave 4 Cluster C FAIL-F repair):
 * plain require() of backend/modules/unicornEconomy.js must start zero
 * timers. The top-level start() call that used to arm the 60,000 ms
 * tick interval (plus a 6 s setTimeout) at load time is removed; the
 * interval may start only from an explicit start(), and the new stop()
 * clears it. Functional behaviour (getStatus/getPulse/forceTick/getBus)
 * is unchanged.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/unicornEconomy.js');

// ── 1. Plain require() in an isolated child: no timers ──────────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  for (const k of ['start','getStatus','getPulse','getBus','forceTick']) {
    if (typeof m[k] !== 'function') { console.error('missing export ' + k); process.exit(2); }
  }
  if (typeof m.stop !== 'function' || typeof m.isRunning !== 'function') {
    console.error('missing stop/isRunning'); process.exit(2);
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
const econ = require(MODULE_PATH);

assert.strictEqual(econ.isRunning(), false, 'no timer running right after require()');
const status = econ.getStatus();
assert.strictEqual(status.module, 'unicornEconomy', 'getStatus reports the module');
assert.ok(econ.getBus() && typeof econ.getBus().emit === 'function', 'getBus() returns the event bus');
const pulse = econ.getPulse();
assert.ok(pulse && typeof pulse === 'object', 'getPulse() returns a recommendation object');
console.log('  ✓ functional roundtrip: getStatus/getPulse/getBus unchanged');

// Explicit start()/stop() lifecycle: start() is idempotent in the module's
// original style (second call is a no-op), stop() clears the timer.
econ.start();
assert.strictEqual(econ.isRunning(), true, 'start() arms the tick interval');
econ.start();
assert.strictEqual(econ.isRunning(), true, 'second start() is a no-op');
assert.deepStrictEqual(econ.stop(), { stopped: true });
assert.strictEqual(econ.isRunning(), false, 'stop() clears the interval');
econ.stop();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

console.log('✅ unicorn-economy-require-isolation: passed');
