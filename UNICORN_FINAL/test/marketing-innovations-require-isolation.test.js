'use strict';
/**
 * Require-isolation regression test for marketing-innovations (#1338):
 * self-innovation-loop.js and viral-coefficient-monitor.js (and, through
 * them, marketing-innovations/index.js).
 *
 * Defect: plain require() auto-started both modules — arming setInterval
 * timers and writing data/marketing/innovation-ledger.jsonl (the seed
 * path persists every seeded strategy).
 * Fix: no seed, no ledger write and no timer on require(). Seeding is
 * lazy (first public use / start()); timers arm only via start().
 *
 * Standalone: node UNICORN_FINAL/test/marketing-innovations-require-isolation.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MI_DIR = path.join(__dirname, '..', 'backend', 'modules', 'marketing-innovations');
const SIL_PATH = path.join(MI_DIR, 'self-innovation-loop.js');
const VCM_PATH = path.join(MI_DIR, 'viral-coefficient-monitor.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-isolation-'));
const LEDGER = path.join(tmp, 'innovation-ledger.jsonl');
process.env.MARKETING_INNOVATION_LEDGER = LEDGER;

const realSetInterval = global.setInterval;
const realClearInterval = global.clearInterval;
const armed = [];
global.setInterval = function (fn, ms, ...rest) {
  const t = realSetInterval(fn, ms, ...rest);
  armed.push({ timer: t, ms });
  return t;
};
global.clearInterval = function (t) {
  const i = armed.findIndex((a) => a.timer === t);
  if (i >= 0) armed.splice(i, 1);
  return realClearInterval(t);
};

try {
  // 1. require() of self-innovation-loop: no timer, no ledger write, no seed.
  delete require.cache[require.resolve(SIL_PATH)];
  const sil = require(SIL_PATH);
  assert.ok(!armed.some((a) => a.ms === 60000), 'require(sil) must not arm the 60s cycle timer');
  assert.ok(!fs.existsSync(LEDGER), 'require(sil) must not write the innovation ledger');

  // 2. Lazy seed on first public use; start()/stop() control the timer.
  const st = sil.getStatus();
  assert.strictEqual(st.totalStrategies, 6, 'first public use must lazily seed the 6 strategies');
  assert.strictEqual(st.autoRun, false, 'timer must stay off until start()');
  assert.strictEqual(sil.start(), true);
  assert.ok(armed.some((a) => a.ms === 60000), 'start() must arm the cycle timer');
  assert.strictEqual(sil.getStatus().autoRun, true);
  sil.stop();
  assert.ok(!armed.some((a) => a.ms === 60000), 'stop() must clear the cycle timer');
  assert.strictEqual(sil.getStatus().autoRun, false);

  // 3. require() of viral-coefficient-monitor: no auto-start timer.
  const beforeVcm = armed.length;
  delete require.cache[require.resolve(VCM_PATH)];
  const vcm = require(VCM_PATH);
  assert.strictEqual(armed.length, beforeVcm, 'require(vcm) must not arm any timer');
  assert.strictEqual(vcm.status().timerActive, false, 'vcm must not auto-start');
  vcm.start();
  assert.strictEqual(vcm.status().timerActive, true, 'vcm start() must arm the timer');
  assert.ok(armed.some((a) => a.ms === 120000), 'vcm timer must be the 120s tick');
  vcm.stop();
  assert.strictEqual(vcm.status().timerActive, false, 'vcm stop() must clear the timer');
} finally {
  global.setInterval = realSetInterval;
  global.clearInterval = realClearInterval;
  delete process.env.MARKETING_INNOVATION_LEDGER;
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('marketing-innovations require-isolation: PASS');
