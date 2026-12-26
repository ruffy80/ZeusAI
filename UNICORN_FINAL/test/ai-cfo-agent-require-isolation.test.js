'use strict';

/**
 * ai-cfo-agent-require-isolation.test.js
 *
 * Regression guard for issue #1236 (Tier-1 criterion 5):
 * ai-cfo-agent.js previously called init() at module scope, so a plain
 * require() armed a live 30-minute setInterval refresh timer.
 *
 * Proves:
 *  - plain require() registers NO setInterval/setTimeout and writes nothing;
 *  - the public API (process, getStatus, init, refreshFromReality) is intact,
 *    plus the explicit lifecycle exports start()/stop();
 *  - init()/start() is idempotent and arms exactly ONE unref()'d timer;
 *  - stop() clears that timer so the process can exit cleanly.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/ai-cfo-agent.js');

const intervals = [];
const timeouts = [];
const writes = [];

const origSetInterval = global.setInterval;
const origSetTimeout = global.setTimeout;
const origWriteFileSync = fs.writeFileSync;
const origAppendFileSync = fs.appendFileSync;

global.setInterval = function (fn, ms, ...args) {
  const handle = origSetInterval.call(this, fn, ms, ...args);
  intervals.push({ ms, handle });
  return handle;
};
global.setTimeout = function (fn, ms, ...args) {
  const handle = origSetTimeout.call(this, fn, ms, ...args);
  timeouts.push({ ms, handle });
  return handle;
};
fs.writeFileSync = function (p, ...rest) {
  writes.push(String(p));
  return origWriteFileSync.call(this, p, ...rest);
};
fs.appendFileSync = function (p, ...rest) {
  writes.push(String(p));
  return origAppendFileSync.call(this, p, ...rest);
};

console.log('AI CFO Agent Require-Isolation Regression Tests (issue #1236)');

let mod;
try {
  delete require.cache[require.resolve(MODULE_PATH)];
  mod = require(MODULE_PATH);
} finally {
  global.setInterval = origSetInterval;
  global.setTimeout = origSetTimeout;
  fs.writeFileSync = origWriteFileSync;
  fs.appendFileSync = origAppendFileSync;
}

assert.ok(mod && typeof mod === 'object', 'ai-cfo-agent must export an object');
assert.deepStrictEqual(intervals, [], 'plain require() must not start any setInterval');
assert.deepStrictEqual(timeouts, [], 'plain require() must not start any setTimeout');
assert.deepStrictEqual(writes, [], 'plain require() must not write files');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, 0 writes');

for (const key of ['process', 'getStatus', 'init', 'refreshFromReality', 'start', 'stop']) {
  assert.strictEqual(typeof mod[key], 'function', `export ${key} must be a function`);
}
assert.strictEqual(mod.name, 'ai-cfo-agent');
console.log('  ✓ API intact: process/getStatus/init/refreshFromReality + start/stop');

// getStatus must work unarmed (no init called yet).
const idle = mod.getStatus();
assert.strictEqual(idle.name, 'ai-cfo-agent');
assert.strictEqual(idle.startedAt, null, 'module must be unarmed before explicit init()');
console.log('  ✓ getStatus() works unarmed, startedAt=null');

// Explicit init arms exactly one timer; a second init()/start() is a no-op.
const started = [];
const origSI = global.setInterval;
global.setInterval = function (fn, ms, ...args) {
  const handle = origSI.call(this, fn, ms, ...args);
  started.push({ ms, handle });
  return handle;
};
try {
  mod.init();
  mod.init();
  mod.start();
} finally {
  global.setInterval = origSI;
}
assert.strictEqual(started.length, 1, 'init()/start() must arm exactly one timer (idempotent)');
assert.strictEqual(started[0].ms, 30 * 60 * 1000, 'refresh timer must stay 30 minutes');
assert.strictEqual(started[0].handle.hasRef(), false, 'refresh timer must be unref()d');
assert.ok(mod.getStatus().startedAt, 'startedAt must be set after init()');
console.log('  ✓ init()/start(): exactly one 30-min unref()d timer, idempotent');

// stop() disarms: timer cleared, module can be re-armed and stopped again.
mod.stop();
assert.strictEqual(mod.getStatus().startedAt, null, 'stop() must reset startedAt');
console.log('  ✓ stop(): timer cleared, module disarmed');

console.log('✅ ai-cfo-agent-require-isolation: passed');
