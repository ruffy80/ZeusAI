'use strict';

/**
 * CI load & lifecycle tests for backend/modules/unicornGuardian.js (#1242).
 *
 * Proves:
 *  - Plain require() (without NODE_ENV=test) completes fast, starts zero
 *    intervals/timeouts, writes no ledger, does not eagerly require heavy
 *    sub-modules, and exits cleanly with zero ref'd handles.
 *  - Explicit start() writes the ledger, marks guardian active/running,
 *    schedules unref'd timers (process exits cleanly even without stop()),
 *    is idempotent, and emits guardian:tick events.
 *  - Explicit stop() clears timers, flips active/running to false, halts
 *    further ticks, is idempotent, and allows clean restart.
 *  - Sub-components and lazy re-exports stay API-compatible in isolation.
 *  - backend/index.js starts unicornGuardian only inside the
 *    `if (require.main === module)` entrypoint block.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '..', 'backend', 'modules', 'unicornGuardian.js');
const BACKEND_INDEX_PATH = path.resolve(__dirname, '..', 'backend', 'index.js');

const tempDirs = [];
function mkTempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

async function run() {
  try {
    await check('plain require() starts no timers, writes no ledger, loads no eager sub-modules, and exits cleanly', () => {
      const tmpBase = mkTempDir('unicorn-guardian-req-');
      const dataDir = path.join(tmpBase, 'guardian-data');
      const probeScript = `
        'use strict';
        const fs = require('fs');
        let intervals = 0;
        let timeouts = 0;
        let writes = 0;
        let mkdirs = 0;
        const origSetInterval = global.setInterval;
        const origSetTimeout = global.setTimeout;
        const origWriteFileSync = fs.writeFileSync;
        const origMkdirSync = fs.mkdirSync;
        global.setInterval = function (...args) { intervals += 1; return origSetInterval.apply(this, args); };
        global.setTimeout = function (...args) { timeouts += 1; return origSetTimeout.apply(this, args); };
        fs.writeFileSync = function (...args) { writes += 1; return origWriteFileSync.apply(this, args); };
        fs.mkdirSync = function (...args) { mkdirs += 1; return origMkdirSync.apply(this, args); };

        const t0 = Date.now();
        const mod = require(${JSON.stringify(MODULE_PATH)});
        const loadMs = Date.now() - t0;
        const status = mod.getStatus();
        const cached = Object.keys(require.cache);
        const eagerLoaded = [
          'ai-product-generator.js',
          'predictive-market-intelligence.js',
          'quantumVault.js',
          'quantumIntegrityShield.js',
        ].filter((f) => cached.some((p) => p.endsWith(f)));

        console.log(JSON.stringify({
          loadMs,
          intervals,
          timeouts,
          writes,
          mkdirs,
          status,
          eagerLoaded,
          keysCount: Object.keys(mod).length,
          hasStop: typeof mod.stop === 'function',
          hasStart: typeof mod.start === 'function',
        }));
      `;

      const env = { ...process.env };
      delete env.NODE_ENV;
      env.DISABLE_SELF_MUTATION = '1';
      env.SELF_CONSTRUCTION_APPLY = '0';
      env.ZEUS_CRONS_DISABLED = '1';
      env.UNICORN_GUARDIAN_DATA_DIR = dataDir;

      const res = spawnSync(process.execPath, ['-e', probeScript], {
        env,
        encoding: 'utf8',
        timeout: 4500,
      });

      assert.strictEqual(res.error, undefined, `child failed or timed out: ${res.error && res.error.message}`);
      assert.strictEqual(res.status, 0, `expected exit 0, got ${res.status}; stderr=${res.stderr}`);
      const payload = JSON.parse(String(res.stdout || '').trim().split('\n').pop());
      assert.ok(payload.loadMs < 1500, `expected fast require (<1500ms), got ${payload.loadMs}ms`);
      assert.strictEqual(payload.intervals, 0, 'require() must register 0 setInterval timers');
      assert.strictEqual(payload.timeouts, 0, 'require() must register 0 setTimeout timers');
      assert.strictEqual(payload.writes, 0, 'require() must perform 0 fs.writeFileSync calls');
      assert.strictEqual(payload.mkdirs, 0, 'require() must perform 0 fs.mkdirSync calls');
      assert.strictEqual(fs.existsSync(dataDir), false, 'require() must not create guardian data dir or ledger');
      assert.deepStrictEqual(payload.eagerLoaded, [], `expected no eager sub-module loads, found: ${payload.eagerLoaded.join(', ')}`);
      assert.strictEqual(payload.status.name, 'unicornGuardian');
      assert.strictEqual(payload.status.active, false);
      assert.strictEqual(payload.status.running, false);
      assert.strictEqual(payload.status.startedAt, null);
      assert.strictEqual(payload.status.cycles, 0);
      assert.strictEqual(payload.hasStart, true);
      assert.strictEqual(payload.hasStop, true);
      assert.ok(payload.keysCount >= 35, 'exported API keys must remain intact');
    });

    await check('explicit start() creates ledger, activates guardian, and keeps timers unrefd so process exits cleanly', () => {
      const tmpBase = mkTempDir('unicorn-guardian-unref-');
      const dataDir = path.join(tmpBase, 'guardian-data');
      const script = `
        'use strict';
        const mod = require(${JSON.stringify(MODULE_PATH)});
        const started = mod.start();
        console.log(JSON.stringify({ started, status: mod.getStatus() }));
      `;

      const env = {
        ...process.env,
        DISABLE_SELF_MUTATION: '1',
        SELF_CONSTRUCTION_APPLY: '0',
        ZEUS_CRONS_DISABLED: '1',
        UNICORN_GUARDIAN_DATA_DIR: dataDir,
      };

      const res = spawnSync(process.execPath, ['-e', script], {
        env,
        encoding: 'utf8',
        timeout: 4500,
      });

      assert.strictEqual(res.error, undefined, `start() hung event loop: ${res.error && res.error.message}`);
      assert.strictEqual(res.status, 0, `expected exit 0, got ${res.status}; stderr=${res.stderr}`);
      const payload = JSON.parse(String(res.stdout || '').trim().split('\n').pop());
      assert.strictEqual(payload.started.active, true);
      assert.strictEqual(payload.started.running, true);
      assert.ok(typeof payload.started.startedAt === 'string' && !Number.isNaN(Date.parse(payload.started.startedAt)));
      const ledgerFile = path.join(dataDir, 'guardian-ledger.json');
      assert.strictEqual(fs.existsSync(ledgerFile), true, 'explicit start() must initialize guardian-ledger.json');
      const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
      assert.ok(Array.isArray(ledger.events), 'ledger must contain an events array');
    });

    await check('start() is idempotent, ticks fire on bus, stop() halts timers cleanly, and restart works', async () => {
      const tmpBase = mkTempDir('unicorn-guardian-lifecycle-');
      const dataDir = path.join(tmpBase, 'guardian-data');
      const prevDir = process.env.UNICORN_GUARDIAN_DATA_DIR;
      process.env.UNICORN_GUARDIAN_DATA_DIR = dataDir;

      delete require.cache[MODULE_PATH];
      const guardian = require(MODULE_PATH);

      try {
        const before = guardian.getStatus();
        assert.strictEqual(before.active, false);
        assert.strictEqual(before.running, false);
        assert.strictEqual(before.startedAt, null);

        const ticks = [];
        const onTick = (ev) => ticks.push(ev);
        guardian.getBus().on('guardian:tick', onTick);

        const firstStart = guardian.start({ intervalMs: 35, bootDelayMs: 10 });
        assert.strictEqual(firstStart.active, true);
        assert.strictEqual(firstStart.running, true);
        const firstStartedAt = firstStart.startedAt;

        const secondStart = guardian.start({ intervalMs: 35, bootDelayMs: 10 });
        assert.strictEqual(secondStart.startedAt, firstStartedAt, 'second start() must be idempotent');

        await sleep(80);
        assert.ok(ticks.length >= 1, `expected >=1 guardian:tick event, got ${ticks.length}`);
        assert.ok(guardian.getStatus().cycles >= 1, 'cycles must advance after start()');

        const stopRes = guardian.stop();
        assert.deepStrictEqual(stopRes, { ok: true, stopped: true, active: false });
        assert.strictEqual(guardian.getStatus().active, false);
        assert.strictEqual(guardian.getStatus().running, false);

        const cyclesAfterStop = guardian.getStatus().cycles;
        await sleep(90);
        assert.strictEqual(guardian.getStatus().cycles, cyclesAfterStop, 'no further ticks may run after stop()');

        const stopAgain = guardian.stop();
        assert.deepStrictEqual(stopAgain, { ok: true, stopped: false, active: false });

        // Restart works cleanly
        const restarted = guardian.start({ intervalMs: 35, bootDelayMs: 10 });
        assert.strictEqual(restarted.active, true);
        assert.strictEqual(restarted.running, true);
        guardian.stop();
        guardian.getBus().off('guardian:tick', onTick);
      } finally {
        guardian.stop();
        if (prevDir === undefined) delete process.env.UNICORN_GUARDIAN_DATA_DIR;
        else process.env.UNICORN_GUARDIAN_DATA_DIR = prevDir;
      }
    });

    await check('sub-components and lazy re-exports work cleanly in isolation', () => {
      const tmpBase = mkTempDir('unicorn-guardian-sub-');
      const dataDir = path.join(tmpBase, 'guardian-data');
      const prevDir = process.env.UNICORN_GUARDIAN_DATA_DIR;
      process.env.UNICORN_GUARDIAN_DATA_DIR = dataDir;

      delete require.cache[MODULE_PATH];
      const guardian = require(MODULE_PATH);

      try {
        const decision = guardian.intelligenceHub.decide({ probe: 'tier1' });
        assert.strictEqual(decision.ok, true);
        assert.strictEqual(guardian.getStatus().decisions, 1);

        const ethics = guardian.ethicsGate.evaluate({ action: 'inspect' });
        assert.ok(ethics && typeof ethics === 'object');

        const crisis = guardian.crisisManager.scan();
        assert.ok(crisis && typeof crisis === 'object');
        assert.strictEqual(guardian.getStatus().threats, 1);

        const sec = guardian.securityMesh.scan();
        assert.ok(sec && typeof sec === 'object');

        const audit = guardian.legalMesh.audit({ entity: 'fixture' });
        assert.ok(audit && typeof audit === 'object');
        assert.strictEqual(guardian.getStatus().audits, 1);

        assert.strictEqual(typeof guardian.flagManager.isEnabled('nonexistent-flag-xyz'), 'boolean');
        assert.ok('featureFlagManager' in guardian, 're-export keys must remain defined');
        assert.ok(guardian.featureFlagManager && typeof guardian.featureFlagManager.isEnabled === 'function');
        assert.strictEqual(guardian.flagManager.getStatus().composed, true);

        const ledger = JSON.parse(fs.readFileSync(path.join(dataDir, 'guardian-ledger.json'), 'utf8'));
        assert.strictEqual(ledger.events.length, 1);
        assert.strictEqual(ledger.events[0].type, 'intelligence_decision');
      } finally {
        guardian.stop();
        if (prevDir === undefined) delete process.env.UNICORN_GUARDIAN_DATA_DIR;
        else process.env.UNICORN_GUARDIAN_DATA_DIR = prevDir;
      }
    });

    await check('backend/index.js invokes unicornGuardian.start() only inside require.main === module', () => {
      const src = fs.readFileSync(BACKEND_INDEX_PATH, 'utf8');
      const mainIdx = src.indexOf('if (require.main === module)');
      assert.ok(mainIdx > 0, 'backend/index.js must contain require.main === module guard');
      const startCallIdx = src.indexOf('unicornGuardian.start()');
      assert.ok(startCallIdx > mainIdx, 'unicornGuardian.start() must be called inside require.main === module');
    });

    console.log(`✅ unicorn-guardian-lazy-init: ${passed} tests passed`);
  } finally {
    for (const dir of tempDirs) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
    }
  }
}

run().catch((err) => {
  console.error('❌ unicorn-guardian-lazy-init failed:', err);
  process.exit(1);
});
