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

  // --- WP-063 PR B: install signal (token + route + callback) ---
  // A bundle built without an enrollment signal carries no callback.
  assert.ok(!script.includes('/dfy/installed'), 'bundle without signal opts: deploy.sh has no callback');
  // Every enrollment carries a signal token — as a sha256 hash only.
  assert.ok(/^[0-9a-f]{64}$/.test(dfyRec.signalTokenHash || ''), 'enroll() stores the signal token hash');

  const sigAudit = {
    host: 'signal.example.com', score: 30, scannedAt: '2026-12-21T00:00:00.000Z',
    checks: [
      { id: 'llms_txt_present', pass: false },
      { id: 'security_headers', pass: false },
    ],
    detectedGaps: [
      { id: 'llms_txt_present', issue: 'missing llms.txt' },
      { id: 'security_headers', issue: 'missing HSTS security headers' },
    ],
  };
  persistedAudits['signal.example.com'] = sigAudit;
  const sig = dfy.enrollFromReceipt({
    id: 'FIXTURE-SIGNAL-1', customerEmail: 'sig@example.com',
    inputs: { domain: 'signal.example.com' },
  }, 'unicorn:ai-fix-pack');
  assert.ok(sig && sig.status === 'awaiting_install', 'signal fixture enrollment admitted as awaiting_install');
  const sigRec = () => dfy.listEnrollments().find((e) => e.enrollmentId === sig.enrollmentId);
  assert.ok(/^[0-9a-f]{64}$/.test(sigRec().signalTokenHash || ''), 'Fix Pack enrollment stores the token hash');
  const sigBundleDir = path.join(process.env.DFY_WATCHER_DIR, 'bundles', sigRec().bundleId);
  const sigScript = fs.readFileSync(path.join(sigBundleDir, 'deploy.sh'), 'utf8');
  assert.ok(sigScript.includes('/dfy/installed'), 'Fix Pack deploy.sh calls the install-signal endpoint');
  assert.ok(sigScript.includes('verify_fail'), 'deploy.sh signals only after a fully successful local verification');
  const sigTokenMatch = sigScript.match(/token\\":\\"([0-9a-f]{64})/);
  assert.ok(sigTokenMatch, 'deploy.sh carries the per-enrollment token');
  const sigToken = sigTokenMatch[1];
  const sigDeployDoc = fs.readFileSync(path.join(sigBundleDir, 'DEPLOY.md'), 'utf8');
  assert.ok(sigDeployDoc.includes('https://zeusai.pro/dfy/installed?e=' + sig.enrollmentId + '&t=' + sigToken),
    'DEPLOY.md carries the Verify-my-install link with the same token');
  // The delivery-document derivation (fulfillment-engine) matches the enrolled token.
  const docUrl = dfy.signalUrlForOrder({
    serviceId: 'unicorn:ai-fix-pack', orderId: 'FIXTURE-SIGNAL-1', domain: 'signal.example.com',
  });
  assert.ok(docUrl && docUrl.includes('&t=' + sigToken), 'signalUrlForOrder matches the enrolled token');
  // The plaintext token is never persisted — only its hash.
  const stateRaw = fs.readFileSync(path.join(process.env.DFY_WATCHER_DIR, 'enrollments.json'), 'utf8');
  assert.ok(!stateRaw.includes(sigToken), 'plaintext token is never written to the enrollment store');
  assert.ok(stateRaw.includes(sigRec().signalTokenHash), 'only the token hash is persisted');

  // Unknown enrollment -> honest 404; missing/wrong token -> 401, no state change.
  let sr = dfy.signalInstall('dfy_doesnotexist', sigToken);
  assert.strictEqual(sr.ok, false); assert.strictEqual(sr.status, 404);
  sr = dfy.signalInstall(sig.enrollmentId, '');
  assert.strictEqual(sr.status, 401, 'missing token rejected');
  sr = dfy.signalInstall(sig.enrollmentId, 'f'.repeat(64));
  assert.strictEqual(sr.status, 401, 'wrong token rejected');
  assert.strictEqual(sigRec().status, 'awaiting_install', 'rejected signals change nothing');
  assert.ok(!sigRec().installSignalledAt, 'rejected signals stamp nothing');

  // Valid token -> installDetected + timestamp, awaiting_install ->
  // watching immediately, next re-scan pulled forward to now.
  sr = dfy.signalInstall(sig.enrollmentId, sigToken);
  assert.strictEqual(sr.ok, true);
  assert.strictEqual(sr.alreadySignalled, false);
  assert.strictEqual(sigRec().status, 'watching', 'signal moves awaiting_install -> watching immediately');
  assert.strictEqual(sigRec().installDetected, true, 'installDetected recorded');
  assert.ok(sigRec().installSignalledAt, 'installSignalledAt recorded');
  assert.ok(Date.parse(sigRec().nextRunAt) <= Date.now() + 5000, 'next re-scan prioritised to now');
  assert.ok(!JSON.stringify(sr).includes(sigToken), 'signal response never echoes the token');

  // Idempotent: a second valid signal is a no-op success.
  const stamp = sigRec().installSignalledAt;
  sr = dfy.signalInstall(sig.enrollmentId, sigToken);
  assert.strictEqual(sr.ok, true);
  assert.strictEqual(sr.alreadySignalled, true);
  assert.strictEqual(sigRec().installSignalledAt, stamp, 'idempotent: original timestamp kept');

  // The run log never contains the token either.
  const runsRaw = fs.readFileSync(path.join(process.env.DFY_WATCHER_DIR, 'runs.jsonl'), 'utf8');
  assert.ok(!runsRaw.includes(sigToken), 'token never written to the run log');
  assert.ok(runsRaw.includes('"type":"install_signal"'), 'signal recorded in the run log without the token');

  // Targeted runDue (the route's immediate re-scan) touches only the
  // signalled enrollment.
  const sigAudits = { 'signal.example.com': sigAudit };
  const sigDeps = {
    getAudit: (d) => sigAudits[d] || null,
    scan: async (d) => ({ ok: true, liveScore: sigAudits[d] ? sigAudits[d].score : null }),
    issueReceipt: (input) => ({ payload: { jti: 'pof_test_' + input.gapId } }),
    sendMail: async () => ({ ok: true, provider: 'fake' }),
  };
  const targeted = await dfy.runDue({ enrollmentId: sig.enrollmentId, deps: sigDeps });
  assert.strictEqual(targeted.length, 1, 'targeted runDue runs exactly the signalled enrollment');
  assert.strictEqual(targeted[0].enrollmentId, sig.enrollmentId);
  const targetedNone = await dfy.runDue({ enrollmentId: 'dfy_nope', deps: sigDeps });
  assert.strictEqual(targetedNone.length, 0, 'targeted runDue with an unknown id runs nothing');

  // A closed (verified) enrollment refuses a late signal honestly.
  const fpScript = fs.readFileSync(path.join(fpBundleDir, 'deploy.sh'), 'utf8');
  const fpTokenMatch = fpScript.match(/token\\":\\"([0-9a-f]{64})/);
  assert.ok(fpTokenMatch, 'the completed Fix Pack bundle also carried its signal token');
  const closed = dfy.signalInstall(fp.enrollmentId, fpTokenMatch[1]);
  assert.strictEqual(closed.ok, false);
  assert.strictEqual(closed.status, 409, 'verified enrollment refuses late signals');

  // Rotation: re-issue invalidates the previous token.
  const rot = dfy.rotateSignalToken(sig.enrollmentId);
  assert.ok(rot && rot.signalUrl.includes('/dfy/installed?e=' + sig.enrollmentId), 'rotation returns a fresh link');
  assert.strictEqual(dfy.signalInstall(sig.enrollmentId, sigToken).status, 401, 'rotated-out token no longer verifies');

  // --- HTTP surface (handleInstallSignalHttp) ---
  const { EventEmitter } = require('events');
  function fakeRes() {
    return {
      statusCode: null, headers: {}, body: '', writableEnded: false,
      writeHead(status, headers) { this.statusCode = status; this.headers = headers || {}; return this; },
      end(chunk) { if (chunk) this.body += chunk; this.writableEnded = true; return this; },
    };
  }
  function fakePostReq(payload, ip) {
    const req = new EventEmitter();
    req.method = 'POST';
    req.headers = { 'content-type': 'application/json' };
    req.socket = { remoteAddress: ip || '203.0.113.10' };
    process.nextTick(() => { req.emit('data', Buffer.from(JSON.stringify(payload))); req.emit('end'); });
    return req;
  }
  persistedAudits['httpsig.example.com'] = sigAudit;
  const hs = dfy.enrollFromReceipt({
    id: 'FIXTURE-SIGNAL-2', customerEmail: 'hs@example.com',
    inputs: { domain: 'httpsig.example.com' },
  }, 'unicorn:ai-fix-pack');
  assert.ok(hs && hs.status === 'awaiting_install');
  const hsRec = () => dfy.listEnrollments().find((e) => e.enrollmentId === hs.enrollmentId);
  const hsScript = fs.readFileSync(path.join(process.env.DFY_WATCHER_DIR, 'bundles', hsRec().bundleId, 'deploy.sh'), 'utf8');
  const hsToken = hsScript.match(/token\\":\\"([0-9a-f]{64})/)[1];
  const signalEndpoint = new URL('https://zeusai.pro/dfy/installed');

  // POST with a bad token -> 401 JSON, nothing recorded, no token echo.
  let res = fakeRes();
  await dfy.handleInstallSignalHttp(fakePostReq({ enrollmentId: hs.enrollmentId, token: 'e'.repeat(64) }), res, signalEndpoint, { triggerRescan: false });
  assert.strictEqual(res.statusCode, 401);
  assert.strictEqual(JSON.parse(res.body).error, 'invalid_signal_token');
  assert.strictEqual(hsRec().status, 'awaiting_install');

  // POST for an unknown enrollment -> honest 404.
  res = fakeRes();
  await dfy.handleInstallSignalHttp(fakePostReq({ enrollmentId: 'dfy_missing', token: hsToken }), res, signalEndpoint, { triggerRescan: false });
  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(JSON.parse(res.body).error, 'enrollment_not_found');

  // POST with the real token (what deploy.sh sends) -> 200 + transition.
  res = fakeRes();
  await dfy.handleInstallSignalHttp(fakePostReq({ enrollmentId: hs.enrollmentId, token: hsToken }), res, signalEndpoint, { triggerRescan: false });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(JSON.parse(res.body).ok, true);
  assert.ok(!res.body.includes(hsToken), 'HTTP response never echoes the token');
  assert.strictEqual(hsRec().status, 'watching', 'HTTP signal transitions the enrollment');
  assert.ok(hsRec().installSignalledAt, 'HTTP signal stamps the enrollment');

  // GET link (the DEPLOY.md "Verify my install" URL) -> idempotent 200 page.
  res = fakeRes();
  await dfy.handleInstallSignalHttp(
    { method: 'GET', headers: {}, socket: { remoteAddress: '203.0.113.11' } },
    res,
    new URL('https://zeusai.pro/dfy/installed?e=' + hs.enrollmentId + '&t=' + hsToken),
    { triggerRescan: false });
  assert.strictEqual(res.statusCode, 200);
  assert.ok(/already signalled/i.test(res.body), 'GET link reports the earlier signal honestly');
  assert.ok(!res.body.includes(hsToken), 'GET page never echoes the token');

  // DFY flow unchanged through the new surface: a DFY enrollment still
  // starts watching and its record carries only the token hash.
  assert.strictEqual(dfyRec.status, 'watching', 'DFY enrollments still start watching (PR B)');
  assert.ok(!JSON.stringify(dfyRec).includes('signalTokenHash":null'), 'DFY record carries a token hash');

  // Rate limit: hammering one enrollment with bad tokens -> 429.
  let lastStatus = null;
  for (let i = 0; i < 12; i++) {
    res = fakeRes();
    await dfy.handleInstallSignalHttp(fakePostReq({ enrollmentId: hs.enrollmentId, token: 'a'.repeat(64) }), res, signalEndpoint, { triggerRescan: false });
    lastStatus = res.statusCode;
  }
  assert.strictEqual(lastStatus, 429, 'per-enrollment attempt budget enforced');

  console.log('dfy-automation.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
