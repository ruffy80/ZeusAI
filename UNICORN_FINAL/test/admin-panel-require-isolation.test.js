'use strict';

/**
 * admin-panel-require-isolation.test.js
 *
 * Regression guard for #1367 (Wave 5 Cluster I FAIL-F):
 * plain require() of backend/modules/admin-panel.js must NOT eagerly require
 * ./billing-engine, ./orchestrator-v4, or ./self-evolving-engine, and must
 * arm zero intervals/timeouts.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/admin-panel.js');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-panel-iso-'));
const prevDbPath = process.env.TENANT_DB_PATH;
process.env.TENANT_DB_PATH = path.join(tmpDir, 'tenants.db');

const intervals = [];
const timeouts = [];
const loaded = [];
const origSetInterval = global.setInterval;
const origSetTimeout = global.setTimeout;
const origLoad = Module._load;

global.setInterval = function (fn, ms, ...rest) {
  const t = origSetInterval(fn, ms, ...rest);
  intervals.push({ ms, timer: t });
  return t;
};
global.setTimeout = function (fn, ms, ...rest) {
  const t = origSetTimeout(fn, ms, ...rest);
  timeouts.push({ ms, timer: t });
  return t;
};
Module._load = function (request, parent, isMain) {
  loaded.push(request);
  if (request === 'express') {
    try { return origLoad.apply(this, arguments); } catch (_) {
      return {
        Router: () => ({ use() {}, get() {}, post() {}, put() {}, patch() {}, delete() {} }),
        json: () => (_q, _r, n) => n && n(),
      };
    }
  }
  return origLoad.apply(this, arguments);
};

let mod;
try {
  delete require.cache[MODULE_PATH];
  mod = require(MODULE_PATH);
  assert.ok(!loaded.includes('./billing-engine'), 'must not eagerly require ./billing-engine');
  assert.ok(!loaded.includes('./orchestrator-v4'), 'must not eagerly require ./orchestrator-v4');
  assert.ok(!loaded.includes('./self-evolving-engine'), 'must not eagerly require ./self-evolving-engine');
  assert.strictEqual(intervals.length, 0, 'require() must not arm setInterval');
  assert.strictEqual(timeouts.length, 0, 'require() must not arm setTimeout');
  assert.strictEqual(typeof mod.createExpressRouter, 'function');
  assert.strictEqual(typeof mod.createProvisioningRouter, 'function');
  // Building routers must also keep heavy sub-engines unloaded until a request hits them.
  mod.createExpressRouter((_q, _r, n) => n && n());
  mod.createProvisioningRouter();
  assert.ok(!loaded.includes('./billing-engine'), 'router creation must not eagerly require ./billing-engine');
  assert.ok(!loaded.includes('./orchestrator-v4'), 'router creation must not eagerly require ./orchestrator-v4');
  assert.ok(!loaded.includes('./self-evolving-engine'), 'router creation must not eagerly require ./self-evolving-engine');
} finally {
  global.setInterval = origSetInterval;
  global.setTimeout = origSetTimeout;
  Module._load = origLoad;
  if (prevDbPath === undefined) delete process.env.TENANT_DB_PATH;
  else process.env.TENANT_DB_PATH = prevDbPath;
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}

console.log('✅ admin-panel-require-isolation: passed');
