'use strict';

/**
 * ai-smart-cache-require-isolation.test.js
 *
 * Regression guard for issue #1290 (Tier-1 FAIL-F repair):
 * plain require() of backend/modules/ai-smart-cache.js must start zero
 * timers and must not hold the event loop. Periodic eviction/auto-tune
 * may start only from explicit start() (wired in backend/index.js) or
 * lazily on first set(); stop() must clear them. Functional cache API
 * (get/set/invalidate/clear/getStats) behaviour is unchanged.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/ai-smart-cache.js');

// ── 1. Plain require() in an isolated child: no timers, clean exit ──────────
// If require() started ref'd timers, the child would hang and execFileSync
// would time out. We also count timers created during the require phase.
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  if (typeof m.start !== 'function' || typeof m.stop !== 'function') {
    console.error('missing start/stop exports'); process.exit(2);
  }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly (event loop not held)');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const cache = require(MODULE_PATH);

assert.strictEqual(cache.isRunning(), false, 'timers must not be running right after require()');

// Functional roundtrip (unchanged API behaviour)
assert.strictEqual(cache.get('hello world', { taskType: 'chat' }), null, 'miss returns null');
cache.set('hello world', { taskType: 'chat' }, { reply: 'hi' }, { costUsd: 0.001, latencyMs: 42 });
const hit = cache.get('hello world', { taskType: 'chat' });
assert.deepStrictEqual(hit, { reply: 'hi' }, 'hit returns the stored value');
const stats = cache.getStats();
assert.strictEqual(stats.hits, 1, 'stats.hits counts the hit');
assert.strictEqual(stats.misses, 1, 'stats.misses counts the miss');
assert.strictEqual(cache.invalidate('hello world', { taskType: 'chat' }), true, 'invalidate removes entry');
assert.strictEqual(cache.get('hello world', { taskType: 'chat' }), null, 'get after invalidate misses');
console.log('  ✓ functional roundtrip: get/set/getStats/invalidate unchanged');

// First set() lazily started the unref’d timers; stop() must clear them.
assert.strictEqual(cache.isRunning(), true, 'first set() lazily starts the timers');
cache.stop();
assert.strictEqual(cache.isRunning(), false, 'stop() clears the timers');

// Explicit start()/stop() lifecycle is idempotent.
assert.deepStrictEqual(cache.start(), { started: true });
assert.strictEqual(cache.isRunning(), true, 'start() runs the timers');
assert.deepStrictEqual(cache.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
cache.stop();
assert.strictEqual(cache.isRunning(), false, 'stop() after start() clears the timers');
cache.clear();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, lazy start on first set()');

console.log('✅ ai-smart-cache-require-isolation: passed');
