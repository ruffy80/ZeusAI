'use strict';

/**
 * ai-orchestrator-require-isolation.test.js
 *
 * Regression guard for issue #1237 (Tier-1 criterion 5):
 * ai-orchestrator.js used to run a top-level setInterval(autoRepair, 60_000)
 * whose handle was never captured — any plain require() kept the event loop
 * alive forever and ran autoRepair every minute as a load side effect.
 * The loop now starts only from an explicit start() (wired in the backend
 * entrypoint), with a captured, unref'd handle, idempotent start() and a
 * stop() that clears it. Exported API (ask, autoDetectTaskType, getStatus,
 * getHealthReport, getPerformanceReport, autoRepair, TASK_ROUTING,
 * PROVIDER_ENV) is unchanged; start/stop/isRunning are additive.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/ai-orchestrator.js');

// ── 1. Plain require(): no interval, no timeout, clean exit ─────────────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  for (const k of ['ask', 'autoDetectTaskType', 'getStatus', 'getHealthReport', 'getPerformanceReport', 'autoRepair', 'start', 'stop', 'isRunning']) {
    if (typeof m[k] !== 'function') { console.error('missing export ' + k); process.exit(2); }
  }
  if (m.isRunning()) { console.error('must not be running after plain require'); process.exit(3); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not register setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not register setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, not running, child exits cleanly');

// ── 2. Lifecycle: start() registers exactly one unref'd 60s interval ────────
const orch = require(MODULE_PATH);
assert.strictEqual(orch.isRunning(), false);
const created = [];
const osi = global.setInterval;
global.setInterval = (fn, ms, ...a) => { created.push(ms); return osi(fn, ms, ...a); };
const r1 = orch.start();
const r2 = orch.start();
global.setInterval = osi;
assert.deepStrictEqual(created, [60_000], 'start() registers exactly one 60s interval');
assert.strictEqual(r1.started, true);
assert.strictEqual(r2.alreadyRunning, true, 'start() is idempotent');
assert.strictEqual(orch.isRunning(), true);
orch.stop();
assert.strictEqual(orch.isRunning(), false, 'stop() clears the loop');
const r3 = orch.start();
assert.strictEqual(r3.started, true, 'restart after stop works');
orch.stop();
console.log('  ✓ lifecycle: start() once (60s, idempotent), stop() clears, restart works');

// ── 3. Functional surface stays sane (no network calls) ─────────────────────
const status = orch.getStatus();
assert.ok(status && typeof status === 'object', 'getStatus() returns an object');
const detected = orch.autoDetectTaskType('hello, please write some code for me');
assert.ok(typeof detected === 'string' && detected.length > 0, 'autoDetectTaskType returns a task type');
assert.ok(orch.TASK_ROUTING && typeof orch.TASK_ROUTING === 'object', 'TASK_ROUTING exported');
assert.ok(orch.PROVIDER_ENV && typeof orch.PROVIDER_ENV === 'object', 'PROVIDER_ENV exported');
console.log('  ✓ functional surface: getStatus/autoDetectTaskType/TASK_ROUTING/PROVIDER_ENV pass');

console.log('✅ ai-orchestrator-require-isolation: all tests passed');
