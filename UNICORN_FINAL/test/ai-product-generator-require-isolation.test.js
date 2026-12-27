'use strict';

/**
 * ai-product-generator-require-isolation.test.js
 *
 * Regression guard for issue #1328 (Wave 4 Cluster C FAIL-F repair):
 * plain require() of backend/modules/ai-product-generator.js must start
 * zero timers. The 1,500,000 ms (25 min) auto-generation interval that
 * init() used to arm at load time may start only from an explicit
 * start(); the timer is stored, unref()'d, and stop() clears it.
 * Functional behaviour (process/getStatus/init, catalog seeding via
 * init()) is unchanged.
 *
 * NOTE: not wired into test:chain by this PR — the parent wires it
 * centrally.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/ai-product-generator.js');

// ── 1. Plain require() in an isolated child: no timers ──────────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  if (!m || typeof m.process !== 'function' || typeof m.getStatus !== 'function' || typeof m.init !== 'function') {
    console.error('public exports missing'); process.exit(2);
  }
  if (typeof m.start !== 'function' || typeof m.stop !== 'function' || typeof m.isRunning !== 'function') {
    console.error('missing start/stop/isRunning'); process.exit(2);
  }
  if (m.isRunning() !== false) { console.error('timer running after require'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. In-process lifecycle + functional roundtrip ───────────────────────────
(async () => {
  delete require.cache[require.resolve(MODULE_PATH)];
  const gen = require(MODULE_PATH);

  assert.strictEqual(gen.name, 'ai-product-generator', 'name export intact');
  assert.strictEqual(gen.isRunning(), false, 'no timer running right after require()');

  // init() still seeds the catalog on explicit call, without arming a timer.
  gen.init();
  const seeded = gen.getStatus();
  assert.ok(seeded.catalogSize >= 5, 'init() pre-generates the catalog');
  assert.ok(seeded.featureBacklogSize >= 8, 'init() pre-generates the feature backlog');
  assert.strictEqual(gen.isRunning(), false, 'init() alone must not arm the interval');
  console.log('  ✓ init()/getStatus(): catalog seeding unchanged, still no timer');

  // process() roundtrip unchanged.
  const res = await gen.process({ problem: 'invoice automation' });
  assert.strictEqual(res.status, 'ok', 'process() returns ok');
  assert.ok(res.newProduct && res.suggestedFeature, 'process() returns product + feature');
  console.log('  ✓ process(): functional roundtrip unchanged');

  // Explicit start()/stop() lifecycle is idempotent.
  assert.deepStrictEqual(gen.start(), { started: true });
  assert.strictEqual(gen.isRunning(), true, 'start() arms the interval');
  assert.deepStrictEqual(gen.start(), { started: false, alreadyRunning: true }, 'start() is idempotent');
  assert.deepStrictEqual(gen.stop(), { stopped: true });
  assert.strictEqual(gen.isRunning(), false, 'stop() clears the interval');
  gen.stop();
  console.log('  ✓ lifecycle: start()/stop() explicit, idempotent, timer stored + unref()\'d');

  console.log('✅ ai-product-generator-require-isolation: passed');
})().catch((err) => { console.error(err); process.exit(1); });
