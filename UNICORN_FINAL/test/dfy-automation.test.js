'use strict';

/**
 * DFY automation (DFYWATCH/1.0) — hermetic test.
 * Verifies: deploy bundle built from measured gaps only (clean file
 * contents, one-command deploy.sh, sha256 manifest, files written),
 * verify-first bundle without an audit, watcher baseline capture,
 * Proof-of-Fix only on measured FAIL -> PASS flips, completion only
 * when every baseline gap is verified closed, honest expiry.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DFY_WATCHER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dfywatch-'));

const dfy = require('../src/commerce/dfy-automation');

const baselineAudit = {
  host: 'example.com', score: 25, scannedAt: '2026-12-20T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', pass: false },
    { id: 'security_headers', pass: false },
    { id: 'title_present', pass: true },
  ],
  detectedGaps: [
    { id: 'llms_txt_present', issue: 'missing llms.txt' },
    { id: 'security_headers', issue: 'missing HSTS security headers' },
  ],
};

(async () => {
  // --- Deploy bundle from a measured audit ---
  const bundle = dfy.buildDeployBundle({
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-DFY-1',
    domain: 'https://example.com/page', audit: baselineAudit,
  });
  assert.ok(bundle && bundle.written, 'bundle written');
  const paths = bundle.manifest.files.map((f) => f.path);
  assert.ok(paths.includes('llms.txt'), 'llms file in bundle');
  assert.ok(paths.includes('config/security-headers.nginx.conf'), 'headers file in bundle');
  assert.ok(paths.includes('deploy.sh') && paths.includes('DEPLOY.md'), 'script + docs in manifest');
  assert.ok(fs.existsSync(path.join(bundle.dir, 'manifest.json')), 'manifest.json written to bundle dir');
  assert.ok(!paths.includes('sitemap.xml'), 'no file shipped for a passing/unmeasured area');
  assert.deepStrictEqual(bundle.manifest.baselineGaps, ['llms_txt_present', 'security_headers']);
  const llms = fs.readFileSync(path.join(bundle.dir, 'llms.txt'), 'utf8');
  assert.ok(llms.includes('# example.com') && !llms.includes('```'), 'llms.txt is clean deployable content');
  const script = fs.readFileSync(path.join(bundle.dir, 'deploy.sh'), 'utf8');
  assert.ok(script.startsWith('#!/bin/sh') && script.includes('curl') && script.includes('zeusai.pro/audit/example.com'), 'deploy.sh verifies live');
  for (const f of bundle.manifest.files) {
    const content = fs.readFileSync(path.join(bundle.dir, f.path), 'utf8');
    assert.strictEqual(crypto.createHash('sha256').update(content, 'utf8').digest('hex'), f.sha256, 'manifest hash matches ' + f.path);
  }

  // --- Verify-first bundle without an audit claims no gaps ---
  const noAudit = dfy.buildDeployBundle({
    serviceId: 'instant-dfy-fix-starter', orderId: 'FIXTURE-DFY-2', domain: 'unscanned.example.com', audit: null,
  });
  assert.ok(noAudit && noAudit.written);
  assert.deepStrictEqual(noAudit.manifest.baselineGaps, []);
  assert.ok(noAudit.manifest.files.length >= 6, 'full verify-first file set');

  // --- Watcher: baseline -> flips -> receipts -> completion ---
  const audits = { 'example.com': baselineAudit };
  const sent = [];
  const issued = [];
  const deps = {
    getAudit: (d) => audits[d] || null,
    scan: async (d) => ({ ok: true, liveScore: audits[d] ? audits[d].score : null }),
    issueReceipt: (input) => { issued.push(input); return { payload: { jti: 'pof_test_' + input.gapId } }; },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const rec = dfy.enroll({
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-DFY-1',
    email: 'buyer@example.com', domain: 'example.com', baselineAudit,
  });
  assert.ok(rec && rec.status === 'watching');
  assert.deepStrictEqual(rec.baselineGaps, ['llms_txt_present', 'security_headers']);
  const again = dfy.enroll({ serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-DFY-1', domain: 'example.com' });
  assert.strictEqual(again.enrollmentId, rec.enrollmentId, 'enroll idempotent');

  // First run: nothing deployed yet -> no flips, no receipts, no email.
  let results = await dfy.runDue({ force: true, deps });
  assert.strictEqual(results.length, 1);
  assert.deepStrictEqual(results[0].flips, []);
  assert.strictEqual(issued.length, 0);
  assert.strictEqual(sent.length, 0);

  // Buyer deploys llms.txt only -> one flip, one receipt, progress email.
  audits['example.com'] = {
    host: 'example.com', score: 50, scannedAt: '2026-12-24T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: true },
      { id: 'security_headers', pass: false },
      { id: 'title_present', pass: true },
    ],
    detectedGaps: [{ id: 'security_headers', issue: 'missing HSTS security headers' }],
  };
  results = await dfy.runDue({ force: true, deps });
  assert.deepStrictEqual(results[0].flips, ['llms_txt_present']);
  assert.deepStrictEqual(results[0].receipts, ['pof_test_llms_txt_present']);
  assert.strictEqual(sent.length, 1);
  assert.ok(dfy.listEnrollments()[0].status === 'watching', 'not complete while a gap remains');

  // Headers land too -> completion, final email, status verified.
  audits['example.com'] = {
    host: 'example.com', score: 92, scannedAt: '2026-12-25T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: true },
      { id: 'security_headers', pass: true },
      { id: 'title_present', pass: true },
    ],
    detectedGaps: [],
  };
  results = await dfy.runDue({ force: true, deps });
  assert.deepStrictEqual(results[0].flips, ['security_headers']);
  assert.strictEqual(dfy.listEnrollments()[0].status, 'verified');
  assert.strictEqual(sent.length, 2);
  assert.ok(/all fixes verified/i.test(sent[1].subject));

  // Failed scan: recorded honestly, nothing issued.
  const rec2 = dfy.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'FIXTURE-DFY-3', domain: 'fail.example.com', baselineAudit });
  assert.ok(rec2);
  const failResults = await dfy.runDue({
    force: true,
    deps: Object.assign({}, deps, { scan: async () => ({ ok: false, error: 'target_unreachable' }) }),
  });
  const failRun = failResults.find((r) => r.domain === 'fail.example.com');
  assert.ok(failRun && failRun.ok === false && /scan_failed/.test(failRun.error));

  // Expiry: window passes with gaps open -> expired_unverified, never verified.
  const rec3 = dfy.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'FIXTURE-DFY-4', email: 'late@example.com', domain: 'late.example.com', baselineAudit });
  assert.ok(rec3);
  const lateResults = await dfy.runDue({
    force: true, nowMs: Date.now() + dfy.WINDOW_MS + 1000,
    deps: Object.assign({}, deps, { getAudit: () => baselineAudit }),
  });
  const lateRun = lateResults.find((r) => r.enrollmentId === rec3.enrollmentId);
  assert.ok(lateRun && lateRun.expired === true);
  const rec3Now = dfy.listEnrollments().find((e) => e.enrollmentId === rec3.enrollmentId);
  assert.strictEqual(rec3Now.status, 'expired_unverified');

  console.log('dfy-automation.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
