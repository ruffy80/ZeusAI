'use strict';

/**
 * tenant-gateway-require-isolation.test.js
 *
 * Regression guard for #1368 (Wave 5 Cluster I FAIL-F):
 * plain require() of backend/modules/tenant-gateway.js must arm zero timers.
 * The 5-minute prune interval starts only from explicit start(), is unref()d,
 * and is cleared by stop().
 */

const assert = require('assert');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/tenant-gateway.js');
const intervals = [];
const origSetInterval = global.setInterval;
const origLoad = Module._load;

global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};
Module._load = function (request, parent, isMain) {
  if (request === 'jsonwebtoken') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      return { verify: () => ({}), sign: () => 'stub' };
    }
  }
  return origLoad.apply(this, arguments);
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.strictEqual(intervals.length, 0, 'require() must not arm prune setInterval');
  assert.strictEqual(mod.isRunning(), false);
  assert.deepStrictEqual(mod.start(300000), { started: true });
  assert.strictEqual(mod.isRunning(), true);
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'prune interval must be unref()d');
  assert.deepStrictEqual(mod.start(300000), { started: false, alreadyRunning: true });
  assert.deepStrictEqual(mod.stop(), { stopped: true });
  assert.strictEqual(mod.isRunning(), false);
} finally {
  if (mod && typeof mod.stop === 'function') mod.stop();
  global.setInterval = origSetInterval;
  Module._load = origLoad;
}

console.log('✅ tenant-gateway-require-isolation: passed');
