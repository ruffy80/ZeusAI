'use strict';

// Run in a disposable checkout. Load the whole graph without starting the
// kernel or inheriting credentials. Health probes are a separate opt-in.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

if (process.argv[2] !== '--probe') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unicorn-fleet-'));
  const file = path.join(dir, 'inventory.json');
  const r = spawnSync(process.execPath, [__filename, '--probe', file, process.argv[2] || ''], {
    timeout: 60000,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH, HOME: dir, ZEUS_STATE_DIR: dir, DB_PATH: ':memory:',
      NODE_ENV: 'test', UNICORN_RUNTIME_PROFILE: 'stable', DISABLE_SELF_MUTATION: '1',
      AUTONOMY_KILL_SWITCH: process.argv[2] === '--continuum' ? '0' : '1', ZEUS_CRONS_DISABLED: '1',
    },
  });
  assert.equal(r.status, 0, String(r.error || r.signal || 'probe failed'));
  const audit = JSON.parse(fs.readFileSync(file, 'utf8'));
  console.log(file, audit.summary, audit.failures);
  assert.ok(audit.rows.length >= 775);
  assert.equal(new Set(audit.rows.map(row => row.file)).size, audit.rows.length);
  assert.ok(audit.summary.manifests >= 31);
  assert.ok(audit.summary.observedEdges > 0);
  assert.deepEqual(audit.missing, []);
  assert.deepEqual(audit.failures, []);
  assert.ok(audit.rows.every(row => !['not_loaded', 'unavailable'].includes(row.state)));
} else {
  const net = require('node:net');
  net.Socket.prototype.connect = () => { throw new Error('offline'); };
  global.fetch = async () => { throw new Error('offline'); };
  const coverage = require('../backend/modules/iak/module-coverage');
  const { inventory } = require('../backend/lib/module-links');
  const { IntegratedAutonomyKernel } = require('../backend/modules/integrated-autonomy-kernel');
  const kernel = new IntegratedAutonomyKernel();
  kernel._log = () => {};
  const failures = [];
  for (const row of coverage.sheet().entries) {
    try { require(row.abs); }
    catch (err) { failures.push({ file: row.file, code: err.code || err.name }); }
  }
  kernel.discoverAndRegister({ softRequireMissing: false });
  async function report() {
    const continuum = process.argv[4] === '--continuum';
    const probed = continuum || process.argv[4] === '--health';
    if (continuum) {
      const harmony = require('../backend/modules/continuum-harmony-os');
      harmony.start({ stable: true });
      await harmony.tick();
    }
    if (probed) await kernel._phaseHealth();
    const result = inventory(kernel);
    fs.writeFileSync(process.argv[3], JSON.stringify({ probed, continuum, ...result, failures }, null, 2));
    process.exit(0);
  }
  report().catch(() => process.exit(1));
}
