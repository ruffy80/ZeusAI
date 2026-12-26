'use strict';

/**
 * hypermesh-lazy-init.test.js
 *
 * Regression guard for issue #1240 (Tier-1 criterion 5):
 * autonomousSynapticHyperMesh.js must have NO side effects on a plain
 * require() — no singleton instantiation, no heartbeat, no timers started
 * by the module itself. The heartbeat boots only via the explicit start()
 * lifecycle (wired in backend/index.js, the owning entrypoint), and stop()
 * halts it cleanly. Timers are attributed by stack so pre-existing
 * transitive safeLoad()s of sibling modules cannot mask a regression in
 * THIS module.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/autonomousSynapticHyperMesh.js');
const MODULE_TAG = 'autonomousSynapticHyperMesh';

let passed = 0;
function check(name, fn) {
  const res = fn();
  if (res && typeof res.then === 'function') {
    return res.then(() => { passed += 1; console.log(`✓ ${name}`); });
  }
  passed += 1;
  console.log(`✓ ${name}`);
  return null;
}

// ── Timer instrumentation with stack attribution ─────────────────────────
const intervals = [];
const timeouts = [];
const origSetInterval = global.setInterval;
const origSetTimeout = global.setTimeout;
global.setInterval = function (fn, ms, ...args) {
  const handle = origSetInterval.call(this, fn, ms, ...args);
  intervals.push({ ms, stack: new Error().stack || '' });
  return handle;
};
global.setTimeout = function (fn, ms, ...args) {
  const handle = origSetTimeout.call(this, fn, ms, ...args);
  timeouts.push({ ms, stack: new Error().stack || '' });
  return handle;
};
// Attribute a timer to the module that DIRECTLY started it: the first
// stack frame in a backend source file other than this test. (A naive
// stack.includes(MODULE_TAG) would false-positive on sibling modules the
// mesh safeLoad()s, because safeLoad appears in their require chain.)
function originFile(stack) {
  for (const line of String(stack).split('\n')) {
    const m = line.match(/\(([^()]+\.js):\d+:\d+\)/) || line.match(/at\s+(\S+\.js):\d+:\d+/);
    if (m && !m[1].includes('node:') && m[1] !== __filename) return m[1];
  }
  return '';
}
const ownTimers = () => intervals.filter(t => originFile(t.stack).includes(MODULE_TAG));
const ownTimeouts = () => timeouts.filter(t => originFile(t.stack).includes(MODULE_TAG));

async function runAll() {
  console.log('⚡ Autonomous Synaptic Hyper-Mesh lazy-init regression (issue #1240)\n');

  let mod = null;
  const t0 = Date.now();
  await check('plain require() instantiates nothing and starts no mesh timer', () => {
    delete require.cache[require.resolve(MODULE_PATH)];
    mod = require(MODULE_PATH);
    const requireMs = Date.now() - t0;
    assert.ok(mod && typeof mod === 'object', 'module must export an object');
    assert.strictEqual(typeof mod.AutonomousSynapticHyperMesh, 'function', 'class export preserved');
    assert.strictEqual(typeof mod.getInstance, 'function', 'getInstance() export present');
    assert.strictEqual(typeof mod.peekInstance, 'function', 'peekInstance() export present');
    assert.strictEqual(typeof mod.start, 'function', 'start() export present');
    assert.strictEqual(typeof mod.stop, 'function', 'stop() export present');
    assert.strictEqual(mod.peekInstance(), null, 'require() must not instantiate the singleton');
    assert.deepStrictEqual(ownTimers(), [], 'require() must not register a setInterval from the mesh module');
    assert.deepStrictEqual(ownTimeouts(), [], 'require() must not register a setTimeout from the mesh module');
    console.log(`  (require completed in ${requireMs}ms, singleton not created, 0 mesh timers)`);
  });

  await check('explicit start() boots the heartbeat (unrefd) and getStatus() answers sanely', () => {
    const inst = mod.start();
    assert.ok(inst instanceof mod.AutonomousSynapticHyperMesh, 'start() returns the shared instance');
    assert.strictEqual(mod.peekInstance(), inst, 'instance is now created');
    const st = inst.getStatus();
    assert.strictEqual(st.ok, true);
    assert.strictEqual(st.heartbeatActive, true, 'heartbeat must be active after start()');
    assert.ok(st.totalNeurons >= 700, `expected >= 700 neurons, got ${st.totalNeurons}`);
    assert.strictEqual(st.activeCorridorsCount, 8, 'expected 8 corridors');
    assert.ok(inst.heartbeatTimer, 'heartbeat timer handle exists');
    assert.strictEqual(typeof inst.heartbeatTimer.hasRef, 'function');
    assert.strictEqual(inst.heartbeatTimer.hasRef(), false, 'heartbeat timer must be unref()d so it never holds the event loop');
    assert.ok(ownTimers().length >= 1, 'start() registers the heartbeat interval from the mesh module');
    // Convenience wrappers lazily reuse the same instance.
    assert.strictEqual(mod.getStatus().heartbeatActive, true);
    assert.strictEqual(mod.hyperMesh, inst, 'hyperMesh back-compat export resolves to the shared instance');
    assert.strictEqual(typeof mod.getNeurons, 'function', 'getNeurons() wrapper present');
    assert.ok(mod.getBus() && typeof mod.getBus().emit === 'function', 'getBus() returns the synaptic bus');
  });

  await check('start() is idempotent and stop() halts the heartbeat cleanly', () => {
    const inst = mod.peekInstance();
    const timerBefore = inst.heartbeatTimer;
    mod.start();
    assert.strictEqual(inst.heartbeatTimer, timerBefore, 'second start() must not replace the heartbeat timer');
    mod.stop();
    assert.strictEqual(inst.heartbeatTimer, null, 'stop() clears the heartbeat timer');
    assert.strictEqual(inst.getStatus().heartbeatActive, false, 'heartbeat inactive after stop()');
    mod.stop(); // idempotent — must not throw
    const restarted = mod.start();
    assert.strictEqual(restarted.getStatus().heartbeatActive, true, 'restart after stop() works');
    mod.stop();
  });

  await check('backend/index.js wires explicit start()/stop() only in the server entrypoint', () => {
    const indexSrc = fs.readFileSync(path.resolve(__dirname, '../backend/index.js'), 'utf8');
    const mainIdx = indexSrc.indexOf('require.main === module');
    assert.ok(mainIdx >= 0, 'backend/index.js has a require.main entrypoint block');
    const afterMain = indexSrc.slice(mainIdx);
    assert.ok(afterMain.includes('autonomousSynapticHyperMesh'), 'entrypoint references the hyper-mesh module');
    assert.ok(/hyperMeshModule\.start\(\)/.test(afterMain), 'entrypoint calls hyperMeshModule.start() explicitly');
    assert.ok(/hyperMeshModule\.stop\(\)/.test(afterMain), 'entrypoint stops the hyper-mesh on graceful shutdown');
    const moduleSrc = fs.readFileSync(MODULE_PATH, 'utf8');
    assert.ok(!/const hyperMesh = new AutonomousSynapticHyperMesh\(\)/.test(moduleSrc),
      'module must not instantiate the singleton at module scope');
  });

  global.setInterval = origSetInterval;
  global.setTimeout = origSetTimeout;
  console.log(`\n✅ hypermesh-lazy-init: ${passed} tests passed`);
  // Explicit exit (repo norm for module tests): sibling modules loaded
  // transitively via the mesh's safeLoad()s may hold their own ref'd
  // handles — the mesh's OWN timers are proven unref()d above, and this
  // suite must not be held open by other modules' loops.
  process.exit(0);
}

runAll().catch(err => {
  global.setInterval = origSetInterval;
  global.setTimeout = origSetTimeout;
  console.error('❌ hypermesh-lazy-init FAILED');
  console.error(err);
  process.exit(1);
});
