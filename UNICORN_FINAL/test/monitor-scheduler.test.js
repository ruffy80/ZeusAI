'use strict';

/**
 * Monitor scheduler (MONSCHED/1.0) — hermetic test.
 * All external deps (scan, audit store, report render, receipts, mail) are
 * injected fakes; the enrollment store lives in a temp dir. Verifies:
 * enroll idempotency, due-run scan -> drift report -> email, Proof-of-Fix
 * issuance only on a measured FAIL -> PASS flip, failed scans recorded
 * honestly with no email, cancellation stops runs.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.MONITOR_SCHEDULER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'monsched-'));

const scheduler = require('../src/commerce/monitor-scheduler');

const audits = {
  'example.com': {
    host: 'example.com', score: 25, scannedAt: '2026-12-17T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: false },
      { id: 'title_present', pass: true },
    ],
    detectedGaps: [{ id: 'llms_txt_present', issue: 'missing llms' }],
  },
};

const sent = [];
const issued = [];
const deps = {
  getAudit: (domain) => audits[domain] || null,
  scan: async (domain) => {
    // simulate the fix landing between the two dated scans
    audits[domain] = {
      host: domain, score: 50, scannedAt: '2026-12-24T00:00:00.000Z',
      checks: [
        { id: 'llms_txt_present', pass: true },
        { id: 'title_present', pass: true },
      ],
      detectedGaps: [],
    };
    return { ok: true, liveScore: 50 };
  },
  renderReport: (serviceId, lines, receipt, opts) => {
    assert.strictEqual(serviceId, 'instant-website-audit-monitor');
    assert.ok(opts.audits['example.com'], 'current audit injected');
    assert.ok(opts.previousAudits['example.com'], 'previous audit injected');
    return 'REPORT for ' + lines.join(' ');
  },
  issueReceipt: (input) => {
    issued.push(input);
    return { payload: { jti: 'pof_test_' + input.gapId } };
  },
  sendMail: async (mail) => { sent.push(mail); return { ok: true, provider: 'fake' }; },
};

(async () => {
  const rec = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor',
    orderId: 'TEST-ORDER-1',
    email: 'buyer@example.com',
    domains: ['https://example.com/some-page'],
  });
  assert.ok(rec, 'enrollment created');
  assert.strictEqual(rec.domains[0], 'example.com');
  const again = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor',
    orderId: 'TEST-ORDER-1',
    email: 'buyer@example.com',
    domains: ['example.com'],
  });
  assert.strictEqual(again.enrollmentId, rec.enrollmentId, 'enroll is idempotent');
  assert.strictEqual(scheduler.listEnrollments().length, 1);

  const unsupported = scheduler.enroll({ serviceId: 'instant-hosted-agent-scale', orderId: 'X', domains: ['example.com'] });
  assert.strictEqual(unsupported, null, 'non-monitor SKU is not scheduler-owned');

  const results = await scheduler.runDue({ force: true, deps });
  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].ok, true);
  assert.strictEqual(results[0].prevScore, 25);
  assert.strictEqual(results[0].score, 50);
  assert.deepStrictEqual(results[0].flips, ['llms_txt_present']);
  assert.deepStrictEqual(results[0].receipts, ['pof_test_llms_txt_present']);
  assert.strictEqual(issued.length, 1);
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('Signed Proof-of-Fix issued: pof_test_llms_txt_present'));

  // Not due again immediately (weekly cadence respected).
  const none = await scheduler.runDue({ deps });
  assert.strictEqual(none.length, 0, 'weekly cadence: no immediate second run');

  // Failed scan: recorded, no email, no receipt.
  const rec2 = scheduler.enroll({
    serviceId: 'instant-agency-audit-5',
    orderId: 'TEST-ORDER-2',
    email: 'agency@example.com',
    domains: ['fail.example.com'],
  });
  assert.ok(rec2);
  const failDeps = Object.assign({}, deps, {
    scan: async () => ({ ok: false, error: 'target_unreachable' }),
    getAudit: () => null,
  });
  const failResults = await scheduler.runDue({ force: true, deps: failDeps });
  const failRun = failResults.find((r) => r.domain === 'fail.example.com');
  assert.ok(failRun && failRun.ok === false && /scan_failed/.test(failRun.error), 'failed scan recorded honestly');
  assert.strictEqual(sent.filter((m) => m.to === 'agency@example.com').length, 0, 'no email on failed scan');

  // Cancellation stops future runs.
  assert.strictEqual(scheduler.cancel(rec.enrollmentId), true);
  const afterCancel = await scheduler.runDue({ force: true, deps });
  assert.strictEqual(afterCancel.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0);

  console.log('monitor-scheduler.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
