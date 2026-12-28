'use strict';
/**
 * Require-isolation regression test for growth-engine (#1337).
 *
 * Defect: growth-engine eagerly required unicornSovereignty,
 * quantumIntegrityShield and resource-monitor at module load; those
 * subsystems arm setInterval timers and write
 * data/sovereignty/sovereignty-keypair.json on their own require().
 * Fix: the soft deps are lazy-loaded once, on first actual use
 * (_ensureDeps), never at growth-engine require() time.
 *
 * The test plants side-effecting stub subsystems next to the module:
 * each stub records its load (marker file + armed interval). Requiring
 * growth-engine must load none of them; calling buildProofPayload()
 * (a real consumer) must resolve them lazily.
 *
 * Standalone: node UNICORN_FINAL/test/growth-engine-require-isolation.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const MOD_DIR = path.join(__dirname, '..', 'backend', 'modules');
const MODULE_PATH = path.join(MOD_DIR, 'growth-engine.js');
const STUBS = ['unicornSovereignty', 'quantumIntegrityShield', 'resource-monitor', 'revenue-autopilot'];
const MARKERS = STUBS.map((n) => path.join(MOD_DIR, `.stub-loaded-${n}`));

function writeStubs() {
  for (const name of STUBS) {
    const marker = path.join(MOD_DIR, `.stub-loaded-${name}`);
    fs.writeFileSync(
      path.join(MOD_DIR, `${name}.js`),
      `'use strict';\nrequire('fs').writeFileSync(${JSON.stringify(marker)}, 'loaded');\nsetInterval(() => {}, 60000);\nmodule.exports = { getStatus: () => ({ active: true }), snapshot: () => ({ ok: true }) };\n`
    );
  }
}

function clearStubs() {
  for (const name of STUBS) {
    try { fs.unlinkSync(path.join(MOD_DIR, `${name}.js`)); } catch (_) {}
    delete require.cache[path.join(MOD_DIR, `${name}.js`)];
  }
  for (const m of MARKERS) { try { fs.unlinkSync(m); } catch (_) {} }
}

// Only run the stub scenario when the real subsystem files are absent
// (isolated checkout/mirror); in the full repo the real modules exist
// and this test verifies the cache-level isolation instead.
const stubsAbsent = STUBS.every((n) => !fs.existsSync(path.join(MOD_DIR, `${n}.js`)));

const realSetInterval = global.setInterval;
const armed = [];
global.setInterval = function (fn, ms, ...rest) {
  const t = realSetInterval(fn, ms, ...rest);
  armed.push({ timer: t, ms });
  return t;
};

try {
  if (stubsAbsent) writeStubs();
  for (const m of MARKERS) { try { fs.unlinkSync(m); } catch (_) {} }

  // 1. require() must not load any subsystem (no markers, not in cache).
  delete require.cache[require.resolve(MODULE_PATH)];
  const ge = require(MODULE_PATH);
  for (const name of STUBS) {
    assert.ok(
      !require.cache[path.join(MOD_DIR, `${name}.js`)],
      `require() must not load subsystem ${name}`
    );
  }
  for (const m of MARKERS) {
    assert.ok(!fs.existsSync(m), `require() must not trigger subsystem side effects (${path.basename(m)})`);
  }
  assert.strictEqual(typeof ge.buildProofPayload, 'function');
  assert.strictEqual(typeof ge.getPaymentLinks, 'function');
  assert.strictEqual(ge.getPaymentLinks().ok, true, 'pure functions must work without subsystems');

  // 2. First real use resolves the subsystems lazily.
  const proof = ge.buildProofPayload();
  assert.strictEqual(proof.ok, true);
  if (stubsAbsent) {
    for (const name of ['unicornSovereignty', 'quantumIntegrityShield', 'resource-monitor']) {
      assert.ok(
        require.cache[path.join(MOD_DIR, `${name}.js`)],
        `buildProofPayload() must lazy-load ${name}`
      );
    }
  }
} finally {
  global.setInterval = realSetInterval;
  for (const a of armed) { try { clearInterval(a.timer); } catch (_) {} }
  if (stubsAbsent) clearStubs();
}

console.log('growth-engine require-isolation: PASS');
