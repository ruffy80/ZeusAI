'use strict';

/**
 * autonomy-spine-require-isolation.test.js
 *
 * Regression guard for issue #1241 (Tier-1 criterion 5):
 * autonomy-spine.js used to call spine.start() at module level, so a plain
 * require() started the observe+attest machinery (timers, ledger writes,
 * keypair creation) as a load-time side effect. The top-level start is
 * removed: construction is side-effect-free, the spine starts only from an
 * explicit start() (wired in the backend entrypoint), and stop() now also
 * cancels the 8s boot timer (previously an uncaptured local that survived
 * stop()). Export shape (the singleton instance, .AutonomySpine, .MODES)
 * is unchanged.
 *
 * The test runs against a hermetic copy of the module in a temp tree, so
 * the spine's data dir (../../data/autonomy relative to the module) lands
 * in the temp tree and nothing is written into the repository.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REAL_MODULE = path.resolve(__dirname, '../backend/modules/autonomy-spine.js');

// Hermetic copy: <tmp>/backend/modules/autonomy-spine.js (+ its data dir
// resolves to <tmp>/data/autonomy).
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-test-'));
const copyDir = path.join(tmpRoot, 'backend', 'modules');
fs.mkdirSync(copyDir, { recursive: true });
const COPY_PATH = path.join(copyDir, 'autonomy-spine.js');
fs.copyFileSync(REAL_MODULE, COPY_PATH);
const COPY_DATA_DIR = path.join(tmpRoot, 'data', 'autonomy');

// ── 1. Plain require() in an isolated child: nothing starts, nothing written ─
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const spine = require(${JSON.stringify(COPY_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  if (spine._running) { console.error('spine must not be running after plain require'); process.exit(3); }
  if (typeof spine.start !== 'function' || typeof spine.stop !== 'function' || typeof spine.getStatus !== 'function') {
    console.error('missing lifecycle/status methods'); process.exit(2);
  }
  if (typeof spine.AutonomySpine !== 'function' || !spine.MODES) { console.error('export shape broken'); process.exit(2); }
  const st = spine.getStatus();
  if (!st || typeof st !== 'object') { console.error('getStatus not sane'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not register setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not register setTimeout');
assert.strictEqual(fs.existsSync(COPY_DATA_DIR), false, 'require() must not create the data dir / write ledger or keypair files');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, not running, no files written, child exits cleanly');

// ── 2. Explicit start()/stop(): boot timer + tick interval, both cleaned ────
const live = new Set();
const osi = global.setInterval, ost = global.setTimeout;
const oci = global.clearInterval, oct = global.clearTimeout;
global.setInterval = (fn, ms, ...a) => { const h = osi(fn, ms, ...a); live.add(h); return h; };
global.setTimeout = (fn, ms, ...a) => { const h = ost(fn, ms, ...a); live.add(h); return h; };
global.clearInterval = (h) => { live.delete(h); return oci(h); };
global.clearTimeout = (h) => { live.delete(h); return oct(h); };

const spine = require(COPY_PATH);
assert.strictEqual(spine._running, false);
spine.start();
assert.strictEqual(spine._running, true, 'start() runs the spine');
assert.ok(spine._timer, 'start() captures the tick interval');
assert.ok(spine._bootTimer, 'start() captures the boot timer');
assert.strictEqual(live.size, 2, 'start() registers exactly the boot timeout + tick interval');
assert.strictEqual(fs.existsSync(COPY_DATA_DIR), true, 'start() (not require) creates the data dir');
spine.stop();
assert.strictEqual(spine._running, false, 'stop() halts the spine');
assert.strictEqual(spine._timer, null, 'stop() clears the tick interval');
assert.strictEqual(spine._bootTimer, null, 'stop() clears the boot timer');
assert.strictEqual(live.size, 0, 'stop() leaves no live timers behind');

global.setInterval = osi; global.setTimeout = ost;
global.clearInterval = oci; global.clearTimeout = oct;
console.log('  ✓ start(): boot timer + interval captured; stop(): both cleared, no live timers remain');

// ── 3. Export shape: class + MODES + fresh instance is inert ─────────────────
assert.strictEqual(typeof spine.AutonomySpine, 'function');
assert.deepStrictEqual(Object.keys(spine.MODES).sort(), ['EXPLOIT', 'EXPLORE', 'FREEZE', 'PROTECT']);
const fresh = new spine.AutonomySpine();
assert.strictEqual(fresh._running, false, 'a fresh instance is not running');
assert.strictEqual(fresh._timer, null);
assert.strictEqual(fresh._bootTimer, null);
const st = spine.getStatus();
assert.ok(st && typeof st === 'object', 'getStatus() answers sanely after stop');
console.log('  ✓ export shape: singleton + AutonomySpine + MODES intact; fresh instance inert');

fs.rmSync(tmpRoot, { recursive: true, force: true });
console.log('✅ autonomy-spine-require-isolation: all tests passed');
