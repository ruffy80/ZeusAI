'use strict';
/**
 * Require-isolation regression test for predictive-market-intelligence (#1339).
 *
 * Defect: top-level init() armed a 900,000 ms setInterval on plain require().
 * Fix: require() is side-effect free; the refresh timer is armed only via
 * explicit, idempotent start()/stop() with an unref()'d timer. init() is
 * kept as a seed-only, idempotent export.
 *
 * Timers are observed by intercepting global setInterval/clearInterval,
 * which is reliable across Node versions (unlike _getActiveHandles).
 *
 * Standalone: node UNICORN_FINAL/test/predictive-market-intelligence-require-isolation.test.js
 */
const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.join(__dirname, '..', 'backend', 'modules', 'predictive-market-intelligence.js');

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
  // 1. require() must not arm any timer or seed state.
  delete require.cache[require.resolve(MODULE_PATH)];
  const mod = require(MODULE_PATH);
  assert.strictEqual(armed.length, 0, 'require() must not arm any timer');
  assert.strictEqual(mod.getStatus().startedAt, null, 'require() must not run init()');
  assert.strictEqual(mod.getPredictions().length, 0, 'require() must not seed predictions');

  // 2. Public surface preserved (+ start/stop added).
  for (const fn of ['process', 'getStatus', 'init', 'start', 'stop', 'getPredictions']) {
    assert.strictEqual(typeof mod[fn], 'function', `missing public export ${fn}`);
  }
  assert.strictEqual(mod.name, 'predictive-market-intelligence');

  // 3. start() seeds and arms exactly one unref'd 900s timer; idempotent.
  mod.start();
  assert.ok(mod.getStatus().startedAt, 'start() must run init() seeding');
  assert.strictEqual(mod.getPredictions().length, 5, 'start() must seed 5 predictions');
  assert.strictEqual(armed.length, 1, 'start() must arm exactly one timer');
  assert.strictEqual(armed[0].ms, 15 * 60 * 1000, 'timer must be the 900s refresh');
  assert.strictEqual(armed[0].timer.hasRef(), false, 'timer must be unref()d');
  mod.start();
  assert.strictEqual(armed.length, 1, 'start() must be idempotent');
  assert.strictEqual(mod.getPredictions().length, 5, 'second start() must not re-seed');

  // 4. stop() clears the timer and is idempotent.
  mod.stop();
  assert.strictEqual(armed.length, 0, 'stop() must clear the timer');
  mod.stop();
  assert.strictEqual(armed.length, 0, 'stop() must be idempotent');
} finally {
  global.setInterval = realSetInterval;
  global.clearInterval = realClearInterval;
}

console.log('predictive-market-intelligence require-isolation: PASS');
