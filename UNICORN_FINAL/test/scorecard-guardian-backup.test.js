'use strict';

// Scorecard PR-3: public redacted guardian endpoint (alias), honest
// backup-marker wiring, insufficient_data only when truly missing
// with reason fields.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-guardian-'));
process.env.ZEUS_STATE_DIR = tmp;
delete process.env.ZEUS_BACKUP_MARKER_FILE;

const ai = require('../backend/modules/autonomy-innovations');

let passed = 0;
const queue = [];
function check(name, fn) { queue.push([name, fn]); }

function callRoute(urlPath) {
  return new Promise((resolve) => {
    let status = 0; let body = '';
    const res = {
      writeHead: (c) => { status = c; },
      end: (b) => { body = String(b || ''); },
      setHeader: () => {},
    };
    const handled = ai.handleSite({ url: urlPath, method: 'GET', headers: {} }, res, urlPath);
    resolve({ handled, status, json: body ? JSON.parse(body) : null });
  });
}

check('public guardian alias + status endpoint, redacted, honest insufficient_data', async () => {
  for (const p of ['/api/autonomy/guardian', '/api/autonomy/guardian/status']) {
    const r = await callRoute(p);
    assert.equal(r.handled, true, p);
    assert.equal(r.status, 200, p);
    assert.equal(r.json.service, 'zeus.revenue_guardian');
    assert.equal(r.json.status, 'insufficient_data', 'no attestation yet in isolated state');
    assert.deepEqual(r.json.reasons, ['no_guardian_attestation_yet']);
    assert.ok(r.json.remediation, 'remediation present');
    assert.ok(!('metrics' in r.json), 'redacted: no metrics');
    assert.ok(r.json.backupMarker, 'backup marker block present');
    if (r.json.backupMarker.present) {
      // A real marker may exist in the checkout (app backups dir): age must
      // be a real number, never fabricated.
      assert.equal(typeof r.json.backupMarker.ageHours, 'number');
    } else {
      assert.equal(r.json.backupMarker.ageHours, null, 'never fabricate backup age');
      assert.equal(r.json.backupMarker.status, 'missing');
      assert.ok(r.json.backupMarker.remediation.includes('create-backup.sh'));
    }
  }
});

check('evaluateGuardian insufficient_data only when truly missing, with reasons', () => {
  const empty = ai.evaluateGuardian({});
  assert.equal(empty.status, 'insufficient_data');
  assert.ok(empty.reasons.includes('sessions_not_measured'));
  assert.ok(empty.reasons.includes('no_order_ledger_rows'));

  const smallSample = ai.evaluateGuardian({ sessions: 5, ordersPaid: 1 });
  assert.equal(smallSample.status, 'insufficient_data');
  assert.ok(smallSample.reasons.includes('sessions_sample_below_minimum'));

  const withOrders = ai.evaluateGuardian({
    orders: [{ id: 'o1', status: 'delivered', paidAt: new Date().toISOString(), deliveredAt: new Date().toISOString() }],
  });
  assert.equal(withOrders.status, 'ok', 'real order rows are a real sample');
  assert.deepEqual(withOrders.reasons, []);

  const alert = ai.evaluateGuardian({
    orders: [{ id: 'o2', status: 'paid', paidAt: new Date(Date.now() - 200 * 3600e3).toISOString() }],
  });
  assert.equal(alert.status, 'alert');
  assert.ok(alert.findings.some((f) => f.rule === 'paid_undelivered'));
});

check('backup marker: missing -> null+remediation; real marker -> age; stale -> stale', () => {
  const missing = ai.backupMarkerStatus({ ZEUS_STATE_DIR: tmp });
  if (!missing.present) {
    assert.equal(missing.ageHours, null);
    assert.equal(missing.reason, 'backup_marker_not_configured');
  } else {
    assert.equal(missing.source, 'app_backups', 'only a real checkout marker may be present');
    assert.equal(typeof missing.ageHours, 'number');
  }

  const marker = path.join(tmp, 'marker');
  fs.writeFileSync(marker, 'test');
  const fresh = ai.backupMarkerStatus({ ZEUS_STATE_DIR: tmp, ZEUS_BACKUP_MARKER_FILE: marker });
  assert.equal(fresh.present, true);
  assert.equal(fresh.status, 'ok');
  assert.ok(fresh.ageHours >= 0 && fresh.ageHours < 1);
  assert.ok(Math.abs(ai.backupMarkerAgeHours({ ZEUS_BACKUP_MARKER_FILE: marker }) - fresh.ageHours) <= 0.01);

  const old = new Date(Date.now() - 100 * 3600e3);
  fs.utimesSync(marker, old, old);
  const stale = ai.backupMarkerStatus({ ZEUS_BACKUP_MARKER_FILE: marker });
  assert.equal(stale.status, 'stale');
  assert.equal(stale.reason, 'backup_marker_older_than_48h');
  assert.ok(stale.remediation);

  const ghost = ai.backupMarkerStatus({ ZEUS_BACKUP_MARKER_FILE: path.join(tmp, 'nope') });
  // falls through to state_dir/app candidates; in isolated tmp none exist
  // unless the repo backups dir has a marker — either way never fabricated:
  if (!ghost.present) assert.equal(ghost.ageHours, null);
});

check('guardian attestation flips public status with reasons persisted', async () => {
  const run = await ai.runGuardian({}, { env: { ...process.env, ZEUS_STATE_DIR: tmp } });
  assert.equal(run.evaluation.status, 'insufficient_data');
  const pub = ai.guardianPublicStatus({ ...process.env, ZEUS_STATE_DIR: tmp });
  assert.equal(pub.status, 'insufficient_data');
  assert.ok(pub.reasons.includes('sessions_not_measured'));
  assert.equal(pub.chainEntries, 1);
  assert.ok(pub.attestedAt);
});

check('zeus-db-backup.sh writes the guardian marker only on full success (rc=0)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'zeus-db-backup.sh'), 'utf8');
  // Same block as the production patch (2026-12-23): marker is the dead-man /
  // Revenue Guardian evidence of the last good DB backup.
  assert.ok(src.includes('ZEUS_BACKUP_MARKER_FILE'), 'marker env override present');
  assert.ok(src.includes('/opt/zeusai/state/autonomy/backup-marker'), 'default marker path = guardian state dir');
  assert.ok(src.includes('if [ "$rc" -eq 0 ]'), 'marker written only when every snapshot succeeded');
  assert.ok(src.indexOf('for prefix in unicorn tenants') < src.indexOf('Backup marker'),
    'marker block after backup + rotation, before exit');
  assert.ok(src.indexOf('Backup marker') < src.indexOf('exit "$rc"'), 'marker before exit');
});

check('create-backup.sh writes marker only after archive', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'create-backup.sh'), 'utf8');
  assert.ok(src.includes('.last-backup-marker'));
  assert.ok(src.indexOf('tar -czf') < src.indexOf('MARKER_FILE='), 'marker after archive creation');
});

check('stuck_payment: abandoned unpaid ages out, paid evidence never does', () => {
  const now = Date.now();
  const old = new Date(now - 30 * 24 * 3600e3).toISOString();
  const recent = new Date(now - 12 * 3600e3).toISOString();
  const abandonedOnly = ai.evaluateGuardian({
    orders: [{ id: 'a1', status: 'awaiting_payment', createdAt: old }],
  });
  assert.ok(!abandonedOnly.findings.some((f) => f.rule === 'stuck_payment'),
    'one abandoned unpaid checkout must not pin alert forever');
  assert.equal(abandonedOnly.metrics.abandonedUnpaidCount, 1);
  const actionable = ai.evaluateGuardian({
    orders: [
      { id: 'a2', status: 'awaiting_payment', createdAt: recent },
      { id: 'a3', status: 'awaiting_payment', createdAt: old, paidAt: old },
    ],
  });
  const stuck = actionable.findings.find((f) => f.rule === 'stuck_payment');
  assert.ok(stuck, 'recent unpaid + old paid-evidence both stuck');
  assert.equal(stuck.evidence.count, 2);
});

check('guardian loop attests shortly after start, not after first interval', async () => {
  ai._setDeps({ autonomyGuard: { shouldScheduleCron: () => ({ ok: true, reason: 'primary' }) } });
  try {
    let collected = 0;
    const loop = ai.startGuardianLoop({
      env: { ...process.env, ZEUS_STATE_DIR: tmp },
      intervalMs: 3600e3,
      firstTickDelayMs: 0,
      collect: () => { collected += 1; return {}; },
    });
    assert.equal(loop.started, true);
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(collected, 1, 'first tick runs shortly after startup');
    loop.stop();
  } finally { ai._setDeps({}); }
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); console.log('  ✅ ' + name); passed += 1; }
    catch (e) { console.error('  ❌ ' + name + ': ' + (e && e.stack || e)); process.exit(1); }
  }
  console.log('\n✅ scorecard-guardian-backup:', passed, 'tests passed');
  process.exit(0);
})();
