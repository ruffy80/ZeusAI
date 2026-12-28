'use strict';

/**
 * global-energy-carbon-trader-require-isolation.test.js
 *
 * Regression guard for #1374 (Wave 5 Cluster J FAIL-F):
 * plain require() of backend/modules/globalEnergyCarbonTrader.js must not
 * arm the 30s price-volatility setInterval. The interval starts only from
 * explicit start(), is unref()d, and is cleared by stop().
 */

const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/globalEnergyCarbonTrader.js');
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
  assert.strictEqual(intervals.length, 0, 'require() must not arm setInterval');
  assert.strictEqual(mod.isRunning(), false);
  const price = mod.getCurrentPrice('EU');
  assert.strictEqual(price.region, 'EU');
  assert.ok(Number.isFinite(price.basePrice));
  assert.strictEqual(mod.getStatus().module, 'globalEnergyCarbonTrader');
  assert.deepStrictEqual(mod.start(30000), { started: true });
  assert.strictEqual(mod.isRunning(), true);
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'interval must be unref()d');
  assert.deepStrictEqual(mod.start(30000), { started: false, alreadyRunning: true });
  assert.deepStrictEqual(mod.stop(), { stopped: true });
  assert.strictEqual(mod.isRunning(), false);
} finally {
  if (mod && typeof mod.stop === 'function') mod.stop();
  global.setInterval = origSetInterval;
}

console.log('✅ global-energy-carbon-trader-require-isolation: passed');
