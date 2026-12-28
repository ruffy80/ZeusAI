'use strict';

/**
 * global-failover-require-isolation.test.js
 *
 * Regression guard for #1369 (Wave 5 Cluster H FAIL-F):
 * plain require() of backend/modules/global-failover.js must not call
 * instance.start() or arm the 30s health-check setInterval.
 */

const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/global-failover.js');
const intervals = [];
const origSetInterval = global.setInterval;

global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.strictEqual(intervals.length, 0, 'require() must not arm health-check setInterval');
  assert.strictEqual(mod.getStatus().active, false);
  mod.start(30000);
  assert.strictEqual(mod.getStatus().active, true);
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'health-check interval must be unref()d');
  mod.stop();
  assert.strictEqual(mod.getStatus().active, false);
  assert.strictEqual(mod._healthCheckInterval, null, 'stop() must clear handle');
} finally {
  if (mod && typeof mod.stop === 'function') mod.stop();
  global.setInterval = origSetInterval;
}

console.log('✅ global-failover-require-isolation: passed');
