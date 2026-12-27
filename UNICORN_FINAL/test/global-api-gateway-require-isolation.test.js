'use strict';

/**
 * global-api-gateway-require-isolation.test.js
 *
 * Regression guard for issue #1343 (Wave 4 Cluster K FAIL-F repair):
 * plain require() of backend/modules/global-api-gateway.js — and plain
 * `new GlobalApiGateway()` — must start zero timers and must not hold
 * the event loop. The 300,000 ms cleanup interval for expired rate-limit
 * windows may start only from an explicit start(); the timer is stored
 * on the instance, unref()'d, and stop() clears it. Functional gateway
 * behaviour (default routes, registerRoute/getRoutes, getStatus,
 * middleware export) is unchanged.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/global-api-gateway.js');

// ── 1. Plain require() + construction in an isolated child: no timers ───────
// If require() or the constructor started ref'd timers, the child would
// hang and execFileSync would time out. We also count timers created
// during the require and construction phases.
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  if (!m || typeof m !== 'object') { console.error('default export missing'); process.exit(2); }
  if (typeof m.GlobalApiGateway !== 'function') { console.error('GlobalApiGateway class export missing'); process.exit(2); }
  const fresh = new m.GlobalApiGateway();
  global.setInterval = osi; global.setTimeout = ost;
  if (typeof fresh.start !== 'function' || typeof fresh.stop !== 'function' || typeof fresh.isRunning !== 'function') {
    console.error('missing start/stop/isRunning'); process.exit(2);
  }
  if (fresh.isRunning() !== false) { console.error('timer running after construction'); process.exit(2); }
  if (m.isRunning() !== false) { console.error('singleton timer running after require'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require()/construction must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require()/construction must not start setTimeout');
console.log('  ✓ plain require() + new GlobalApiGateway(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
delete require.cache[require.resolve(MODULE_PATH)];
const gateway = require(MODULE_PATH);
const { GlobalApiGateway } = gateway;

assert.ok(gateway instanceof GlobalApiGateway, 'default export is a GlobalApiGateway instance');
assert.strictEqual(typeof GlobalApiGateway, 'function', 'named class export intact');
assert.strictEqual(gateway.isRunning(), false, 'no timer running right after require()');

// Functional behaviour (unchanged API)
const status = gateway.getStatus();
assert.strictEqual(status.module, 'GlobalApiGateway', 'getStatus reports the module');
assert.ok(status.registeredRoutes >= 5, 'default routes are registered');
assert.strictEqual(typeof gateway.middleware, 'function', 'middleware() factory present');
assert.strictEqual(typeof gateway.middleware(), 'function', 'middleware() returns a handler');
const routesBefore = gateway.getRoutes().length;
gateway.registerRoute('/api/isolation-probe/*', { rateLimit: { requestsPerMin: 10 }, tags: ['probe'] });
assert.strictEqual(gateway.getRoutes().length, routesBefore + 1, 'registerRoute adds a route');
console.log('  ✓ functional roundtrip: getStatus/getRoutes/registerRoute/middleware unchanged');

// Explicit start()/stop() lifecycle is idempotent; a fresh instance is independent.
const fresh = new GlobalApiGateway();
assert.strictEqual(fresh.isRunning(), false, 'fresh instance starts stopped');
assert.deepStrictEqual(fresh.start(), { started: true });
assert.strictEqual(fresh.isRunning(), true, 'start() arms the cleanup timer');
assert.ok(fresh._cleanTimer && typeof fresh._cleanTimer.hasRef === 'function' && fresh._cleanTimer.hasRef() === false, 'cleanup timer is unref()\'d');
assert.deepStrictEqual(fresh.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
assert.deepStrictEqual(fresh.stop(), { stopped: true });
assert.strictEqual(fresh.isRunning(), false, 'stop() clears the cleanup timer');
assert.strictEqual(fresh._cleanTimer, null, 'stop() nulls the stored timer');
fresh.stop();
console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

console.log('✅ global-api-gateway-require-isolation: passed');
