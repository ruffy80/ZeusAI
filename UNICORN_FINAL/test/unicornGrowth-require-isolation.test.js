'use strict';
/**
 * Require-isolation regression test for unicornGrowth (#1342).
 *
 * Defect: top-level start() armed a 60,000 ms setInterval (plus a 4s
 * initial setTimeout) on plain require().
 * Fix: require() arms nothing; start() (already idempotent/unref'd) is
 * explicit only, and a stop() export clears both handles.
 *
 * Timers are observed by intercepting global setInterval/setTimeout.
 *
 * Standalone: node UNICORN_FINAL/test/unicornGrowth-require-isolation.test.js
 */
const assert = require('assert');
const path = require('path');

const MODULE_PATH = path.join(__dirname, '..', 'backend', 'modules', 'unicornGrowth.js');

const realSetInterval = global.setInterval;
const realClearInterval = global.clearInterval;
const realSetTimeout = global.setTimeout;
const realClearTimeout = global.clearTimeout;
const intervals = [];
const timeouts = [];
global.setInterval = function (fn, ms, ...rest) {
  const t = realSetInterval(fn, ms, ...rest);
  intervals.push({ timer: t, ms });
  return t;
};
global.clearInterval = function (t) {
  const i = intervals.findIndex((a) => a.timer === t);
  if (i >= 0) intervals.splice(i, 1);
  return realClearInterval(t);
};
global.setTimeout = function (fn, ms, ...rest) {
  const t = realSetTimeout(fn, ms, ...rest);
  timeouts.push({ timer: t, ms });
  return t;
};
global.clearTimeout = function (t) {
  const i = timeouts.findIndex((a) => a.timer === t);
  if (i >= 0) timeouts.splice(i, 1);
  return realClearTimeout(t);
};

try {
  // 1. require() must not arm the 60s growth interval or the 4s initial tick.
  delete require.cache[require.resolve(MODULE_PATH)];
  const mod = require(MODULE_PATH);
  assert.ok(
    !intervals.some((a) => a.ms === 60000),
    'require() must not arm the 60s growth interval'
  );
  assert.ok(
    !timeouts.some((a) => a.ms === 4000),
    'require() must not schedule the 4s initial tick'
  );

  // 2. Public surface preserved (+ stop added).
  for (const fn of ['getStatus', 'start', 'stop', 'getBus']) {
    assert.strictEqual(typeof mod[fn], 'function', `missing public export ${fn}`);
  }
  assert.strictEqual(mod.getStatus().name, 'unicornGrowth');

  // 3. start() arms exactly one unref'd 60s interval; idempotent.
  const base = intervals.filter((a) => a.ms === 60000).length;
  mod.start();
  const armedNow = intervals.filter((a) => a.ms === 60000);
  assert.strictEqual(armedNow.length, base + 1, 'start() must arm exactly one 60s interval');
  assert.strictEqual(armedNow[armedNow.length - 1].timer.hasRef(), false, 'interval must be unref()d');
  mod.start();
  assert.strictEqual(
    intervals.filter((a) => a.ms === 60000).length,
    base + 1,
    'start() must be idempotent'
  );

  // 4. stop() clears the interval and is idempotent.
  mod.stop();
  assert.strictEqual(
    intervals.filter((a) => a.ms === 60000).length,
    base,
    'stop() must clear the 60s interval'
  );
  mod.stop();
} finally {
  global.setInterval = realSetInterval;
  global.clearInterval = realClearInterval;
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
}

console.log('unicornGrowth require-isolation: PASS');
