'use strict';

/**
 * rollback-engine-require-isolation.test.js
 *
 * Regression guard for #1373 (Wave 5 Cluster H FAIL-F):
 * plain require() of backend/modules/rollback-engine.js must perform zero
 * fs.mkdirSync / fs.writeFileSync calls and arm zero timers. SNAP_DIR is
 * created lazily on createSnapshot(); listSnapshots() returns [] when missing.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/rollback-engine.js');

const mkdirCalls = [];
const writeCalls = [];
const intervals = [];
const origMkdirSync = fs.mkdirSync;
const origWriteFileSync = fs.writeFileSync;
const origSetInterval = global.setInterval;
const origLoad = Module._load;

fs.mkdirSync = function (...args) { mkdirCalls.push(args[0]); return origMkdirSync.apply(this, args); };
fs.writeFileSync = function (...args) { writeCalls.push(args[0]); return origWriteFileSync.apply(this, args); };
global.setInterval = function (fn, ms, ...rest) { intervals.push(ms); return origSetInterval(fn, ms, ...rest); };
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
} finally {
  fs.mkdirSync = origMkdirSync;
  fs.writeFileSync = origWriteFileSync;
  global.setInterval = origSetInterval;
  Module._load = origLoad;
}

assert.deepStrictEqual(mkdirCalls, [], 'require() must not call fs.mkdirSync');
assert.deepStrictEqual(writeCalls, [], 'require() must not call fs.writeFileSync');
assert.deepStrictEqual(intervals, [], 'require() must not arm setInterval');
assert.strictEqual(typeof mod.createSnapshot, 'function');
assert.strictEqual(typeof mod.listSnapshots, 'function');
assert.strictEqual(typeof mod.restoreSnapshot, 'function');
assert.strictEqual(mod.getStatus().name, 'rollback-engine');
assert.ok(Array.isArray(mod.listSnapshots(5)), 'listSnapshots() returns an array');
console.log('✅ rollback-engine-require-isolation: passed');
