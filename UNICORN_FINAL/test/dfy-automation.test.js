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

// Hermetic ACME stub: enrollFromReceipt reads the persisted audit through
// autonomous-client-magnet. Stub it so the Fix Pack baseline provenance
// is asserted against a fixture persisted audit — never the delivery doc.
const persistedAudits = {};
const Module = require('module');
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/autonomous-client-magnet$/.test(String(request))) {
    return {
      getPersistedAudit: (d) => persistedAudits[d] || null,
      runProofBeforePayTeaser: async () => ({ ok: true }),
    };
  }
  return origLoad.apply(this, arguments);
};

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

  // --- WP-063 PR A: the $19 Fix Pack joins the loop ---
  // DFY bundles stay unchanged: the CI-gate artefact is Fix Pack only.
  assert.ok(!bundle.manifest.files.map((f) => f.path).includes('.github/workflows/zeus-ai-readiness.yml'),
    'DFY bundle unchanged: no CI gate file');
  assert.strictEqual(dfy.FILE_PATHS.ghaction, '.github/workflows/zeus-ai-readiness.yml');

  const fixAudit = {
    host: 'fixpack.example.com', score: 30, scannedAt: '2026-12-21T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: false },
      { id: 'security_headers', pass: false },
    ],
    detectedGaps: [
      { id: 'llms_txt_present', issue: 'missing llms.txt' },
      { id: 'security_headers', issue: 'missing HSTS security headers' },
    ],
  };
  persistedAudits['fixpack.example.com'] = fixAudit;

  // enrollFromReceipt admits the Fix Pack (previously dropped silently),
  // generates the deploy bundle and takes the baseline from the persisted
  // ACME audit.
  const fp = dfy.enrollFromReceipt({
    id: 'FIXTURE-FIXPACK-1', customerEmail: 'fixpack@example.com',
    inputs: { domain: 'fixpack.example.com' },
  }, 'unicorn:ai-fix-pack');
  assert.ok(fp, 'Fix Pack enrollment admitted');
  const fpRec = dfy.listEnrollments().find((e) => e.enrollmentId === fp.enrollmentId);
  assert.strictEqual(fpRec.status, 'awaiting_install', 'Fix Pack starts awaiting_install (customer action required)');
  assert.deepStrictEqual(fpRec.baselineGaps, ['llms_txt_present', 'security_headers'],
    'baseline gaps come from the persisted ACME audit');
  assert.strictEqual(fpRec.baselineScore, 30, 'baseline score comes from the persisted ACME audit');
  assert.ok(fpRec.bundleId && fpRec.bundleWritten === true, 'deploy bundle generated for the Fix Pack order');
  const fpBundleDir = path.join(process.env.DFY_WATCHER_DIR, 'bundles', fpRec.bundleId);
  const fpManifest = JSON.parse(fs.readFileSync(path.join(fpBundleDir, 'manifest.json'), 'utf8'));
  assert.deepStrictEqual(fpManifest.baselineGaps, ['llms_txt_present', 'security_headers'],
    'bundle manifest carries the ACME baseline gaps');
  const fpPaths = fpManifest.files.map((f) => f.path);
  assert.ok(fpPaths.includes('llms.txt') && fpPaths.includes('config/security-headers.nginx.conf'),
    'measured-gap files in the Fix Pack bundle');
  assert.ok(fpPaths.includes('.github/workflows/zeus-ai-readiness.yml'),
    'fifth artefact (GitHub Action CI gate) in the Fix Pack bundle');
  assert.ok(fpPaths.includes('deploy.sh') && fpPaths.includes('DEPLOY.md'), 'deploy script + docs in the Fix Pack bundle');
  const wf = fs.readFileSync(path.join(fpBundleDir, '.github/workflows/zeus-ai-readiness.yml'), 'utf8');
  assert.ok(wf.includes('zeusai-audit-action') && wf.includes('https://fixpack.example.com'),
    'CI gate workflow targets the buyer domain');
  for (const f of fpManifest.files) {
    const content = fs.readFileSync(path.join(fpBundleDir, f.path), 'utf8');
    assert.strictEqual(crypto.createHash('sha256').update(content, 'utf8').digest('hex'), f.sha256,
      'Fix Pack manifest hash matches ' + f.path);
  }
  const fpDeployDoc = fs.readFileSync(path.join(fpBundleDir, 'DEPLOY.md'), 'utf8');
  assert.ok(/awaiting_install/.test(fpDeployDoc), 'Fix Pack bundle states the awaiting_install status honestly');

  // Verify-first Fix Pack bundle (no audit): full file set incl. the CI
  // gate, and no gap is claimed.
  const fpNoAudit = dfy.buildDeployBundle({
    serviceId: 'unicorn:ai-fix-pack', orderId: 'FIXTURE-FIXPACK-2', domain: 'fresh.example.com', audit: null,
  });
  assert.ok(fpNoAudit && fpNoAudit.written);
  assert.deepStrictEqual(fpNoAudit.manifest.baselineGaps, []);
  assert.ok(fpNoAudit.manifest.files.map((f) => f.path).includes('.github/workflows/zeus-ai-readiness.yml'),
    'verify-first Fix Pack bundle includes the CI gate');

  // awaiting_install transitions: polled on schedule, no flip -> stays
  // awaiting_install with no receipt; first measured flip -> watching;
  // every gap flipped -> verified (same completion contract as DFY).
  const fpAudits = { 'fixpack.example.com': fixAudit };
  const fpDeps = {
    getAudit: (d) => fpAudits[d] || null,
    scan: async (d) => ({ ok: true, liveScore: fpAudits[d] ? fpAudits[d].score : null }),
    issueReceipt: (input) => ({ payload: { jti: 'pof_test_' + input.gapId } }),
    sendMail: async () => ({ ok: true, provider: 'fake' }),
  };
  const fpStatus = () => dfy.listEnrollments().find((e) => e.enrollmentId === fp.enrollmentId).status;
  let fpResults = await dfy.runDue({ force: true, deps: fpDeps });
  let fpRun = fpResults.find((r) => r.enrollmentId === fp.enrollmentId);
  assert.ok(fpRun, 'awaiting_install enrollments are polled by the watcher');
  assert.deepStrictEqual(fpRun.flips, []);
  assert.deepStrictEqual(fpRun.receipts, []);
  assert.strictEqual(fpStatus(), 'awaiting_install', 'no flip yet: still awaiting_install');

  fpAudits['fixpack.example.com'] = {
    host: 'fixpack.example.com', score: 55, scannedAt: '2026-12-24T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: true },
      { id: 'security_headers', pass: false },
    ],
    detectedGaps: [{ id: 'security_headers', issue: 'missing HSTS security headers' }],
  };
  fpResults = await dfy.runDue({ force: true, deps: fpDeps });
  fpRun = fpResults.find((r) => r.enrollmentId === fp.enrollmentId);
  assert.deepStrictEqual(fpRun.flips, ['llms_txt_present']);
  assert.strictEqual(fpRun.installDetected, true);
  assert.deepStrictEqual(fpRun.receipts, ['pof_test_llms_txt_present']);
  assert.strictEqual(fpStatus(), 'watching', 'first measured flip moves the Fix Pack to watching');

  fpAudits['fixpack.example.com'] = {
    host: 'fixpack.example.com', score: 95, scannedAt: '2026-12-25T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: true },
      { id: 'security_headers', pass: true },
    ],
    detectedGaps: [],
  };
  fpResults = await dfy.runDue({ force: true, deps: fpDeps });
  fpRun = fpResults.find((r) => r.enrollmentId === fp.enrollmentId);
  assert.deepStrictEqual(fpRun.flips, ['security_headers']);
  assert.strictEqual(fpStatus(), 'verified', 'all gaps flipped: Fix Pack completes like DFY');

  // DFY enrollment behaviour is unchanged: DFY SKUs still start watching.
  const dfyRec = dfy.enroll({
    serviceId: 'instant-dfy-fix-starter', orderId: 'FIXTURE-DFY-5',
    domain: 'dfy-unchanged.example.com', baselineAudit,
  });
  assert.strictEqual(dfyRec.status, 'watching', 'DFY enrollments still start watching');

  // Proof-of-Fix honesty gate (unchanged): without differing before/after
  // evidence there is no signature.
  const pof = require('../src/commerce/proof-of-fix');
  assert.strictEqual(
    pof.issueReceipt({ domain: 'fixpack.example.com', gapId: 'llms_txt_present', before: fixAudit, after: fixAudit }),
    null, 'identical before/after evidence is never signed');
  assert.strictEqual(
    pof.issueReceipt({ domain: 'fixpack.example.com', gapId: 'llms_txt_present' }),
    null, 'missing evidence is never signed');
  const realReceipt = pof.issueReceipt({
    domain: 'fixpack.example.com', gapId: 'llms_txt_present',
    before: { pass: false }, after: { pass: true },
  });
  assert.ok(realReceipt && realReceipt.payload && pof.verifyReceipt(realReceipt).ok === true,
    'differing measured evidence signs and verifies');

  console.log('dfy-automation.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
