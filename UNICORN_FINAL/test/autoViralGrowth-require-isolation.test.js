'use strict';
/**
 * Require-isolation regression test for autoViralGrowth (issue #1336).
 *
 * Defect: the AutoViralGrowth constructor called this.start(), arming a
 * 20s setInterval on plain require(). The fix defers the timer to an
 * explicit, idempotent start()/stop() pair with an unref()'d timer.
 *
 * Standalone: node UNICORN_FINAL/test/autoViralGrowth-require-isolation.test.js
 */
const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.join(__dirname, '..', 'backend', 'modules', 'autoViralGrowth.js');

function timerHandles() {
  return process._getActiveHandles().filter(
    (h) => h && h.constructor && h.constructor.name === 'Timeout'
  );
}

const before = timerHandles().length;

// 1. require() must not arm any timer.
delete require.cache[require.resolve(MODULE_PATH)];
const mod = require(MODULE_PATH);
assert.strictEqual(mod.interval, null, 'require() must not arm the growth-loop timer');
assert.strictEqual(
  timerHandles().length,
  before,
  'require() must not create any timer handle'
);

// 2. Public surface preserved.
for (const fn of ['start', 'stop', 'executeGrowthLoop']) {
  assert.strictEqual(typeof mod[fn], 'function', `missing public method ${fn}`);
}
assert.ok(mod.metrics && typeof mod.metrics === 'object', 'metrics export missing');
assert.ok(mod.config && typeof mod.config.cycleMs === 'number', 'config export missing');

// 3. start() arms exactly one unref'd timer; a second start() is a no-op.
mod.start();
assert.ok(mod.interval, 'start() must arm the timer');
assert.strictEqual(mod.interval.hasRef(), false, 'timer must be unref()d');
const first = mod.interval;
mod.start();
assert.strictEqual(mod.interval, first, 'start() must be idempotent');

// 4. stop() clears the timer and is idempotent.
mod.stop();
assert.strictEqual(mod.interval, null, 'stop() must clear the timer');
mod.stop();
assert.strictEqual(mod.interval, null, 'stop() must be idempotent');

console.log('autoViralGrowth require-isolation: PASS');
