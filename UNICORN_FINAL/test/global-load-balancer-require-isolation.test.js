'use strict';

/**
 * global-load-balancer-require-isolation.test.js
 *
 * Regression guard for #1370 (Wave 5 Cluster H FAIL-F):
 * plain require() of backend/modules/global-load-balancer.js must not call
 * globalLB.start() or arm the 30s probe setInterval.
 */

const assert = require('assert');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/global-load-balancer.js');
const intervals = [];
const origSetInterval = global.setInterval;
const origLoad = Module._load;

global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};
Module._load = function (request, parent, isMain) {
  if (request === 'axios') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      return { get: async () => ({ status: 200, data: {} }) };
    }
  }
  return origLoad.apply(this, arguments);
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.strictEqual(intervals.length, 0, 'require() must not arm probe setInterval');
  assert.strictEqual(mod.globalLB.getStatus().status, 'stopped');
  mod.globalLB.start();
  assert.strictEqual(mod.globalLB.getStatus().status, 'active');
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'probe interval must be unref()d');
  mod.globalLB.stop();
  assert.strictEqual(mod.globalLB.getStatus().status, 'stopped');
} finally {
  if (mod && mod.globalLB && typeof mod.globalLB.stop === 'function') mod.globalLB.stop();
  global.setInterval = origSetInterval;
  Module._load = origLoad;
}

console.log('✅ global-load-balancer-require-isolation: passed');
