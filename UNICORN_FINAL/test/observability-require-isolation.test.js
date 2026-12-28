'use strict';

/**
 * observability-require-isolation.test.js
 *
 * Regression guard for #1372 (Wave 5 Cluster H FAIL-F):
 * plain require() of backend/modules/observability.js must arm zero timers.
 * The 120s checkAnomalies interval starts only from explicit start(), is
 * unref()d, and is cleared by stop().
 */

const assert = require('assert');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/observability.js');
const intervals = [];
const origSetInterval = global.setInterval;
const origLoad = Module._load;

global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};
Module._load = function (request, parent, isMain) {
  if (request === 'nodemailer') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      return { createTransport: () => ({ sendMail: (_m, cb) => cb && cb(null) }) };
    }
  }
  return origLoad.apply(this, arguments);
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.strictEqual(intervals.length, 0, 'require() must not arm setInterval');
  assert.strictEqual(mod.isRunning(), false);
  assert.deepStrictEqual(mod.start(120000), { started: true });
  assert.strictEqual(mod.isRunning(), true);
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'interval must be unref()d');
  assert.deepStrictEqual(mod.start(120000), { started: false, alreadyRunning: true });
  assert.deepStrictEqual(mod.stop(), { stopped: true });
  assert.strictEqual(mod.isRunning(), false);
  assert.deepStrictEqual(mod.stop(), { stopped: true });
} finally {
  if (mod && typeof mod.stop === 'function') mod.stop();
  global.setInterval = origSetInterval;
  Module._load = origLoad;
}

console.log('✅ observability-require-isolation: passed');
