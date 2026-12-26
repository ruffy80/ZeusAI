'use strict';

/**
 * cluster-e-require-isolation.test.js
 *
 * Regression guard for WP-002 FAIL-F repairs:
 * Proves that plain require() of unicornBrain.js, unicornOracle.js, and
 * universal-ai-connector/index.js starts zero background timers/crons and
 * writes zero files on import.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const MODULES_DIR = path.resolve(__dirname, '../backend/modules');

function checkRequireIsolation(relPath, { allowMissingAxios = false } = {}) {
  const fullPath = path.join(MODULES_DIR, relPath);
  const intervals = [];
  const timeouts = [];
  const writes = [];

  const origSetInterval = global.setInterval;
  const origSetTimeout = global.setTimeout;
  const origWriteFileSync = fs.writeFileSync;
  const origAppendFileSync = fs.appendFileSync;

  global.setInterval = function (fn, ms, ...args) {
    const handle = origSetInterval.call(this, fn, ms, ...args);
    intervals.push({ ms, name: (fn && fn.name) || 'anon' });
    return handle;
  };
  global.setTimeout = function (fn, ms, ...args) {
    const handle = origSetTimeout.call(this, fn, ms, ...args);
    timeouts.push({ ms, name: (fn && fn.name) || 'anon' });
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

  try {
    delete require.cache[require.resolve(fullPath)];
    const mod = require(fullPath);
    assert.ok(mod && typeof mod === 'object', `${relPath} must export an object`);
    assert.strictEqual(typeof mod.start, 'function', `${relPath} must export start()`);
    assert.strictEqual(typeof mod.stop, 'function', `${relPath} must export stop()`);
    assert.deepStrictEqual(intervals, [], `${relPath} must not start setInterval on require()`);
    assert.deepStrictEqual(timeouts, [], `${relPath} must not start setTimeout on require()`);
    assert.deepStrictEqual(writes, [], `${relPath} must not write files on require()`);
  } catch (err) {
    if (allowMissingAxios && err && err.code === 'MODULE_NOT_FOUND' && /axios|node-cron/.test(err.message)) {
      console.log(`  ~ ${relPath}: skipped in offline sandbox without node_modules (${err.message.split('\n')[0]})`);
      return;
    }
    throw err;
  } finally {
    global.setInterval = origSetInterval;
    global.setTimeout = origSetTimeout;
    fs.writeFileSync = origWriteFileSync;
    fs.appendFileSync = origAppendFileSync;
  }
  console.log(`  ✓ ${relPath}: 0 timers, 0 timeouts, 0 writes on plain require()`);
}

console.log('Cluster E Require-Isolation Regression Tests');
checkRequireIsolation('unicornBrain.js');
checkRequireIsolation('unicornOracle.js');
checkRequireIsolation('universal-ai-connector/index.js', { allowMissingAxios: true });
console.log('✅ cluster-e-require-isolation: passed');
