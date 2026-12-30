'use strict';

/**
 * FULFIL/1.0 acceptance gate (WP-125) — hermetic test.
 * Verifies: the pure verdict logic (PASS only when every claimed gap
 * measures closed on a re-scan, PARTIAL with residuals listed, FAIL on
 * an unreachable scan / no claimed gaps / no claimed gap closed), the
 * orchestrated gate (signed POF-Δ seal + buyer email with residuals
 * disclosed on PASS/PARTIAL; team escalation queue and NO success
 * email on FAIL), recordAcceptance from pre-measured audits, and the
 * DFYWATCH wiring (verified transition stamps the gate's verdict).
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DFY_WATCHER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fulfil-'));

const fulfil = require('../src/commerce/fulfil-acceptance');
const dfy = require('../src/commerce/dfy-automation');

const beforeAudit = {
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
const claimed = ['llms_txt_present', 'security_headers'];

const allClosedAudit = {
  host: 'example.com', score: 92, scannedAt: '2026-12-24T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', pass: true },
    { id: 'security_headers', pass: true },
    { id: 'title_present', pass: true },
  ],
  detectedGaps: [],
};
const oneOpenAudit = {
  host: 'example.com', score: 50, scannedAt: '2026-12-24T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', pass: true },
    { id: 'security_headers', pass: false },
    { id: 'title_present', pass: true },
  ],
  detectedGaps: [{ id: 'security_headers', issue: 'missing HSTS security headers' }],
};

(async () => {
  // --- Pure verdict logic ---
  let v = fulfil.evaluateAcceptance({ claimedGaps: claimed, beforeAudit, afterAudit: allClosedAudit, scanOk: true });
  assert.strictEqual(v.verdict, 'PASS');
  assert.deepStrictEqual(v.closedGaps, claimed);
  assert.deepStrictEqual(v.residualGaps, []);
  assert.strictEqual(v.beforeScore, 25);
  assert.strictEqual(v.afterScore, 92);

  v = fulfil.evaluateAcceptance({ claimedGaps: claimed, beforeAudit, afterAudit: oneOpenAudit, scanOk: true });
  assert.strictEqual(v.verdict, 'PARTIAL');
  assert.deepStrictEqual(v.closedGaps, ['llms_txt_present']);
  assert.deepStrictEqual(v.residualGaps, ['security_headers'], 'residuals are listed, never hidden');

  v = fulfil.evaluateAcceptance({ claimedGaps: claimed, beforeAudit, afterAudit: null, scanOk: false, scanError: 'dns_failure' });
  assert.strictEqual(v.verdict, 'FAIL');
  assert.strictEqual(v.reason, 'scan_unreachable');
  assert.strictEqual(v.scanError, 'dns_failure');

  v = fulfil.evaluateAcceptance({ claimedGaps: [], beforeAudit, afterAudit: allClosedAudit, scanOk: true });
  assert.strictEqual(v.verdict, 'FAIL');
  assert.strictEqual(v.reason, 'no_claimed_gaps');

  v = fulfil.evaluateAcceptance({ claimedGaps: claimed, beforeAudit, afterAudit: beforeAudit, scanOk: true });
  assert.strictEqual(v.verdict, 'FAIL');
  assert.strictEqual(v.reason, 'no_claimed_gap_closed');

  // --- Orchestrated gate: PASS seals with POF-Δ and emails the verdict ---
  const sent = [];
  const deltaCalls = [];
  const passDeps = {
    getAudit: () => allClosedAudit,
    scan: async () => ({ ok: true, liveScore: 92 }),
    issueDeltaReceipt: (input) => { deltaCalls.push(input); return { payload: { receiptId: 'pofd_test_pass' } }; },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const passRec = await fulfil.runAcceptance({
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-FULFIL-1', domain: 'example.com',
    email: 'buyer@example.com', enrollmentId: 'enr_test_1',
    claimedGaps: claimed, beforeAudit, bundleManifestSha256: 'a'.repeat(64),
  }, { deps: passDeps });
  assert.strictEqual(passRec.verdict, 'PASS');
  assert.strictEqual(passRec.deltaReceiptId, 'pofd_test_pass');
  assert.strictEqual(deltaCalls.length, 1);
  assert.strictEqual(deltaCalls[0].source, 'FULFIL/1.0');
  assert.deepStrictEqual(deltaCalls[0].gapIds, claimed);
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('Verdict: PASS'), 'buyer email carries the verdict');
  assert.ok(sent[0].text.includes('pofd_test_pass'), 'buyer email carries the signed receipt');
  assert.strictEqual(passRec.clientNotified, true);
  assert.strictEqual(fulfil.listEscalations().length, 0, 'PASS never escalates');

  // --- Orchestrated gate: PARTIAL discloses residuals to the buyer ---
  sent.length = 0; deltaCalls.length = 0;
  const partialDeps = {
    getAudit: () => oneOpenAudit,
    scan: async () => ({ ok: true, liveScore: 50 }),
    issueDeltaReceipt: (input) => { deltaCalls.push(input); return { payload: { receiptId: 'pofd_test_partial' } }; },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const partialRec = await fulfil.runAcceptance({
    serviceId: 'instant-dfy-fix-starter', orderId: 'FIXTURE-FULFIL-2', domain: 'example.com',
    email: 'buyer@example.com', enrollmentId: 'enr_test_2',
    claimedGaps: claimed, beforeAudit, bundleManifestSha256: 'b'.repeat(64),
  }, { deps: partialDeps });
  assert.strictEqual(partialRec.verdict, 'PARTIAL');
  assert.deepStrictEqual(deltaCalls[0].gapIds, ['llms_txt_present'], 'delta seals only measured-closed gaps');
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('security_headers'), 'residual gap is disclosed in the buyer email');
  assert.ok(sent[0].text.includes('NOT marked fixed'), 'residual is never presented as fixed');

  // --- Orchestrated gate: FAIL escalates to the team, never delivers ---
  sent.length = 0; deltaCalls.length = 0;
  const failDeps = {
    getAudit: () => null,
    scan: async () => ({ ok: false, error: 'dns_failure' }),
    issueDeltaReceipt: (input) => { deltaCalls.push(input); return { payload: { receiptId: 'pofd_should_not_exist' } }; },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const failRec = await fulfil.runAcceptance({
    serviceId: 'instant-dfy-fix-scale', orderId: 'FIXTURE-FULFIL-3', domain: 'unreachable.example.com',
    email: 'buyer@example.com', enrollmentId: 'enr_test_3',
    claimedGaps: claimed, beforeAudit, bundleManifestSha256: 'c'.repeat(64),
  }, { deps: failDeps });
  assert.strictEqual(failRec.verdict, 'FAIL');
  assert.strictEqual(failRec.reason, 'scan_unreachable');
  assert.strictEqual(failRec.escalated, true);
  assert.strictEqual(sent.length, 0, 'FAIL sends no buyer email');
  assert.strictEqual(deltaCalls.length, 0, 'FAIL issues no receipt');
  const escalations = fulfil.listEscalations();
  assert.strictEqual(escalations.length, 1);
  assert.strictEqual(escalations[0].queue, 'team');
  assert.strictEqual(escalations[0].ownerRouted, false, 'escalation never routes to the owner');
  assert.strictEqual(escalations[0].orderId, 'FIXTURE-FULFIL-3');

  // Every settled verdict is on the acceptance record.
  const records = fulfil.listAcceptance();
  assert.deepStrictEqual(records.map((r) => r.verdict), ['PASS', 'PARTIAL', 'FAIL']);
  assert.ok(records.every((r) => r.protocol === 'FULFIL/1.0'));

  // --- recordAcceptance: verdict re-derived from pre-measured audits ---
  sent.length = 0;
  const recorded = await fulfil.recordAcceptance({
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-FULFIL-4', domain: 'example.com',
    enrollmentId: 'enr_test_4', claimedGaps: claimed,
    beforeAudit, afterAudit: allClosedAudit, scanOk: true,
  }, { deps: passDeps });
  assert.strictEqual(recorded.verdict, 'PASS');
  assert.strictEqual(sent.length, 0, 'record path leaves buyer notification to the caller');

  // --- DFYWATCH wiring: the verified transition stamps the gate verdict ---
  const audits = { 'wire.example.com': Object.assign({}, beforeAudit, { host: 'wire.example.com' }) };
  const wireDeps = {
    getAudit: (d) => audits[d] || null,
    scan: async (d) => ({ ok: true, liveScore: audits[d] ? audits[d].score : null }),
    issueReceipt: (input) => ({ payload: { jti: 'pof_test_' + input.gapId } }),
    sendMail: async () => ({ ok: true, provider: 'fake' }),
  };
  const enrolled = dfy.enroll({
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-FULFIL-5',
    email: 'buyer@example.com', domain: 'wire.example.com',
    baselineAudit: audits['wire.example.com'],
  });
  assert.ok(enrolled && enrolled.status === 'watching');
  await dfy.runDue({ force: true, deps: wireDeps });
  audits['wire.example.com'] = Object.assign({}, allClosedAudit, { host: 'wire.example.com' });
  const wireResults = await dfy.runDue({ force: true, deps: wireDeps });
  assert.strictEqual(wireResults[0].acceptance, 'PASS', 'run record carries the gate verdict');
  const after = dfy.listEnrollments().find((e) => e.enrollmentId === enrolled.enrollmentId);
  assert.strictEqual(after.status, 'verified');
  assert.strictEqual(after.acceptanceVerdict, 'PASS', 'enrollment is stamped with the gate verdict');
  assert.ok(after.acceptanceId && after.acceptanceId.startsWith('acc_'));
  assert.ok(
    fulfil.listAcceptance().some((r) => r.orderId === 'FIXTURE-FULFIL-5' && r.verdict === 'PASS'),
    'gate verdict for the wired order is on the acceptance record'
  );

  console.log('fulfil-acceptance.test.js: all assertions passed');
})().catch((err) => { console.error(err); process.exit(1); });
