'use strict';

/**
 * module-performance-ranker-require-isolation.test.js
 *
 * Regression guard for #1371 (Wave 5 Cluster H FAIL-F):
 * plain require() of backend/modules/module-performance-ranker.js must not
 * call fs.mkdirSync(DATA_DIR) or arm the 5-minute snapshot setInterval.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/module-performance-ranker.js');
const mkdirCalls = [];
const intervals = [];
const origMkdirSync = fs.mkdirSync;
const origSetInterval = global.setInterval;
const origLoad = Module._load;

fs.mkdirSync = function (...args) { mkdirCalls.push(args[0]); return origMkdirSync.apply(this, args); };
global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};
Module._load = function (request, parent, isMain) {
  if (request === 'express') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      return { Router: () => ({ get() {}, post() {} }), json: () => (_q, _r, n) => n && n() };
    }
  }
  return origLoad.apply(this, arguments);
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.deepStrictEqual(mkdirCalls, [], 'require() must not call fs.mkdirSync');
  assert.strictEqual(intervals.length, 0, 'require() must not arm setInterval');
  assert.strictEqual(mod.isRunning(), false);
  assert.strictEqual(mod.getStatus().name, 'module-performance-ranker');
  assert.strictEqual(mod.getStatus().running, false);
  assert.deepStrictEqual(mod.start(300000), { started: true });
  assert.strictEqual(mod.isRunning(), true);
  assert.strictEqual(intervals[0].timer.hasRef(), false, 'interval must be unref()d');
  assert.deepStrictEqual(mod.start(300000), { started: false, alreadyRunning: true });
  assert.deepStrictEqual(mod.stop(), { stopped: true });
  assert.strictEqual(mod.isRunning(), false);
} finally {
  if (mod && typeof mod.stop === 'function') mod.stop();
  fs.mkdirSync = origMkdirSync;
  global.setInterval = origSetInterval;
  Module._load = origLoad;
}

console.log('✅ module-performance-ranker-require-isolation: passed');
