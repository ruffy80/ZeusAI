'use strict';
/**
 * Require-isolation regression test for autoViralGrowth (issue #1336).
 *
 * Defect: the AutoViralGrowth constructor called this.start(), arming a
 * 20s setInterval on plain require(). The fix defers the timer to an
 * explicit, idempotent start()/stop() pair with an unref()'d timer.
 *
 * Timers created by THIS module are observed via the exported singleton's
 * `interval` property plus a global setInterval/clearInterval interception
 * (reliable across Node versions, unlike _getActiveHandles).
 *
 * Standalone: node UNICORN_FINAL/test/autoViralGrowth-require-isolation.test.js
 */
const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.join(__dirname, '..', 'backend', 'modules', 'autoViralGrowth.js');

const realSetInterval = global.setInterval;
const realClearInterval = global.clearInterval;
const armed = []; // { timer, ms }
global.setInterval = function (fn, ms, ...rest) {
  const t = realSetInterval(fn, ms, ...rest);
  armed.push({ timer: t, ms });
  return t;
};
global.clearInterval = function (t) {
  const i = armed.findIndex((a) => a.timer === t);
  if (i >= 0) armed.splice(i, 1);
  return realClearInterval(t);
};

try {
  // 1. require() must not arm the growth-loop timer.
  delete require.cache[require.resolve(MODULE_PATH)];
  const mod = require(MODULE_PATH);
  assert.strictEqual(mod.interval, null, 'require() must not arm the growth-loop timer');

  // 2. Public surface preserved.
  for (const fn of ['start', 'stop', 'executeGrowthLoop']) {
    assert.strictEqual(typeof mod[fn], 'function', `missing public method ${fn}`);
  }
  assert.ok(mod.metrics && typeof mod.metrics === 'object', 'metrics export missing');
  assert.ok(mod.config && typeof mod.config.cycleMs === 'number', 'config export missing');

  // 3. start() arms exactly one unref'd timer; a second start() is a no-op.
  const beforeStart = armed.length;
  mod.start();
  assert.ok(mod.interval, 'start() must arm the timer');
  assert.strictEqual(mod.interval.hasRef(), false, 'timer must be unref()d');
  assert.strictEqual(armed.length, beforeStart + 1, 'start() must arm exactly one new timer');
  const first = mod.interval;
  mod.start();
  assert.strictEqual(mod.interval, first, 'start() must be idempotent');
  assert.strictEqual(armed.length, beforeStart + 1, 'second start() must not arm another timer');

  // 4. stop() clears the timer and is idempotent.
  mod.stop();
  assert.strictEqual(mod.interval, null, 'stop() must clear the timer');
  mod.stop();
  assert.strictEqual(mod.interval, null, 'stop() must be idempotent');
} finally {
  global.setInterval = realSetInterval;
  global.clearInterval = realClearInterval;
}

console.log('autoViralGrowth require-isolation: PASS');
