'use strict';

/**
 * Audit included weekly regression monitor — hermetic test.
 *
 * The one-time $49 audit (instant-website-audit) promises a "weekly
 * ASPE regression monitor". This suite pins the mechanism that makes
 * the promise true, as a BOUNDED inclusion of the one-time purchase
 * (BILLSEM/1.0: the SKU stays archetype one_time):
 *   - verified payment enrolls via enrollFromReceipt / enroll, with
 *     the purchase-time audit captured as the regression baseline;
 *   - weekly re-scans run for 30 days from purchase (~4 runs; the
 *     purchase audit is the baseline, so the first re-scan is due at
 *     +7 days, not immediately);
 *   - every run diffs against the PURCHASE audit (not just the
 *     previous scan) and emails a report — regressions first, then
 *     improvements; a no-change week still delivers an all-clear
 *     report (silence is not delivery);
 *   - the enrollment is billing.model 'included_term': no renewal
 *     invoice, no grace, no pause notice, recordRenewalPayment
 *     refuses it, and at window end it simply expires;
 *   - a repeat audit purchase supersedes the old window instead of
 *     folding into it as a "renewal";
 *   - failed scans are recorded honestly and send no email.
 * All external deps are injected fakes; the store is a temp dir.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'auditinc-'));
process.env.MONITOR_SCHEDULER_DIR = DIR;
process.env.ACME_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'auditinc-acme-'));

const scheduler = require('../src/commerce/monitor-scheduler');

const DAY = 24 * 3600 * 1000;
const T0 = Date.parse('2027-01-01T00:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

const sent = [];
let scanCount = 0;
let renderCalls = 0;
let receiptCalls = 0;
const audits = {}; // persisted audit store, keyed by domain
let liveAudit = null; // what the fake scanner measures right now

function auditFor(domain, score, gapIds, at) {
  return {
    host: domain, score, scannedAt: at,
    checks: gapIds.map((id) => ({ id, pass: false })),
    detectedGaps: gapIds.map((id) => ({ id, issue: 'gap ' + id })),
  };
}

const deps = {
  getAudit: (domain) => audits[domain] || null,
  scan: async (domain) => {
    scanCount += 1;
    if (liveAudit) audits[domain] = liveAudit;
    return { ok: true, liveScore: liveAudit ? liveAudit.score : null };
  },
  renderReport: () => { renderCalls += 1; return 'RENDERED DELIVERABLE'; },
  issueReceipt: () => { receiptCalls += 1; return null; },
  sendMail: async (mail) => { sent.push(mail); return { ok: true, provider: 'fake' }; },
};
const mailsTo = (to) => sent.filter((m) => m.to === to);
const byId = (id) => scheduler.listEnrollments().find((e) => e.enrollmentId === id);

(async () => {
  assert.strictEqual(scheduler.SUPPORTED['instant-website-audit'].included, true, 'audit SKU is scheduler-owned for its included monitor');
  assert.strictEqual(scheduler.INCLUDED_WINDOW_MS, 30 * DAY, 'included window is 30 days');

  /* ---- enrollment on verified payment, baseline = purchase audit ---- */
  audits['example.com'] = auditFor('example.com', 80, ['llms_txt_present'], iso(T0));
  const rec = scheduler.enroll({
    serviceId: 'instant-website-audit',
    orderId: 'ORD-AUDIT-1',
    email: 'buyer@example.com',
    domains: ['example.com'],
    baselineAudit: audits['example.com'],
    nowMs: T0,
  });
  assert.ok(rec, 'included enrollment created');
  assert.strictEqual(rec.kind, 'included');
  assert.strictEqual(rec.billing.model, 'included_term');
  assert.strictEqual(rec.billing.status, 'current');
  assert.strictEqual(rec.billing.paidThrough, iso(T0 + 30 * DAY), 'window ends 30 days after purchase');
  assert.strictEqual(rec.nextRunAt, iso(T0 + 7 * DAY), 'first re-scan due one week after purchase, not immediately');
  assert.strictEqual(rec.baselineByDomain['example.com'].score, 80, 'purchase audit score is the baseline');
  assert.deepStrictEqual(rec.baselineByDomain['example.com'].gapIds, ['llms_txt_present'], 'purchase audit gaps are the baseline');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0 + 29 * DAY), 'current');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0 + 31 * DAY), 'expired', 'included term has an expired phase, never grace/paused');

  /* ---- enrollment is idempotent per order ---- */
  const again = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-AUDIT-1',
    email: 'buyer@example.com', domains: ['example.com'], nowMs: T0,
  });
  assert.strictEqual(again.enrollmentId, rec.enrollmentId, 'same order never duplicates the enrollment');
  assert.strictEqual(scheduler.listEnrollments().filter((e) => e.serviceId === 'instant-website-audit').length, 1);

  /* ---- fulfillment hook: enrollFromReceipt with the scan on the receipt ---- */
  const rcpt = scheduler.enrollFromReceipt({
    id: 'ORD-RCPT-1',
    customerEmail: 'rcpt@example.com',
    inputs: { url: 'https://receipt.example.com/landing', email: 'rcpt@example.com' },
    auditScan: auditFor('receipt.example.com', 77, ['meta_description'], iso(T0)),
  }, 'instant-website-audit');
  assert.ok(rcpt, 'enrollFromReceipt enrolls the audit SKU');
  assert.deepStrictEqual(rcpt.domains, ['receipt.example.com']);
  assert.strictEqual(rcpt.baselineByDomain['receipt.example.com'].score, 77, 'baseline taken from the fulfillment scan');
  assert.deepStrictEqual(rcpt.baselineByDomain['receipt.example.com'].gapIds, ['meta_description']);

  /* ---- not due before the first week elapses ---- */
  liveAudit = audits['example.com'];
  let runs = await scheduler.runDue({ nowMs: T0 + 6 * DAY, deps });
  assert.strictEqual(runs.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0, 'no re-scan before +7 days');
  assert.strictEqual(scanCount, 0, 'scanner untouched before the first weekly run');

  /* ---- week 1: a regression — new gap + score drop, regressions first ---- */
  liveAudit = auditFor('example.com', 70, ['llms_txt_present', 'security_headers'], iso(T0 + 7 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 7 * DAY, deps });
  const run1 = runs.find((r) => r.enrollmentId === rec.enrollmentId);
  assert.ok(run1 && run1.ok === true, 'week 1 run executed');
  assert.deepStrictEqual(run1.regressions, ['security_headers'], 'gap absent at purchase is a regression');
  assert.deepStrictEqual(run1.resolved, []);
  assert.strictEqual(run1.baselineScore, 80, 'diff is against the purchase audit, not the previous scan');
  assert.strictEqual(run1.scoreDelta, -10);
  assert.strictEqual(mailsTo('buyer@example.com').length, 1, 'regression report emailed');
  const mail1 = mailsTo('buyer@example.com')[0];
  assert.ok(/regression alert/.test(mail1.subject), 'regression week uses an alert subject');
  assert.ok(mail1.text.indexOf('REGRESSIONS SINCE PURCHASE') < mail1.text.indexOf('IMPROVEMENTS SINCE PURCHASE'),
    'regressions are reported before improvements');
  assert.ok(mail1.text.includes('New open gap: security_headers'));
  assert.ok(mail1.text.includes('Score dropped 80 -> 70'), 'score drop is called out as a regression');
  assert.strictEqual(renderCalls, 0, 'the audit deliverable renderer is not used for regression reports');
  assert.strictEqual(receiptCalls, 0, 'no Proof-of-Fix receipts are issued by the included monitor');

  /* ---- weekly cadence: no second run the next day ---- */
  runs = await scheduler.runDue({ nowMs: T0 + 8 * DAY, deps });
  assert.strictEqual(runs.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0, 'weekly cadence respected');

  /* ---- week 2: no change — the all-clear report is still delivered ---- */
  liveAudit = auditFor('example.com', 70, ['llms_txt_present', 'security_headers'], iso(T0 + 14 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 14 * DAY, deps });
  const run2 = runs.find((r) => r.enrollmentId === rec.enrollmentId);
  assert.ok(run2 && run2.ok === true);
  assert.deepStrictEqual(run2.regressions, ['security_headers'], 'still diffed against purchase, so the week-1 regression is still a regression');
  assert.strictEqual(mailsTo('buyer@example.com').length, 2, 'report delivered in a no-change week too');
  assert.ok(/weekly regression report/.test(mailsTo('buyer@example.com')[1].subject), 'no new regression vs last week is not re-alerted as new');

  /* ---- week 3: improvement — gaps resolved since purchase ---- */
  liveAudit = auditFor('example.com', 95, [], iso(T0 + 21 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 21 * DAY, deps });
  const run3 = runs.find((r) => r.enrollmentId === rec.enrollmentId);
  assert.ok(run3 && run3.ok === true);
  assert.deepStrictEqual(run3.regressions, []);
  assert.deepStrictEqual(run3.resolved, ['llms_txt_present'], 'baseline gap closed since purchase is an improvement');
  assert.strictEqual(run3.scoreDelta, 15);
  const mail3 = mailsTo('buyer@example.com')[2];
  assert.ok(mail3.text.includes('Resolved gap: llms_txt_present'));
  assert.ok(mail3.text.includes('None — no regressions since purchase.'));

  /* ---- week 4: final included run says so ---- */
  liveAudit = auditFor('example.com', 95, [], iso(T0 + 28 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 28 * DAY, deps });
  assert.strictEqual(runs.filter((r) => r.enrollmentId === rec.enrollmentId).length, 1, 'fourth weekly run inside the window');
  assert.ok(mailsTo('buyer@example.com')[3].text.includes('final included weekly re-scan'), 'last report states the window is ending');
  assert.strictEqual(byId(rec.enrollmentId).runs, 4, 'exactly ~4 weekly re-scans in a 30-day window');

  /* ---- expiry: the window simply ends — no scan, no report, no notice ---- */
  const scansAtExpiry = scanCount;
  runs = await scheduler.runDue({ nowMs: T0 + 31 * DAY, deps });
  assert.strictEqual(runs.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0, 'no runs after the window');
  assert.strictEqual(scanCount, scansAtExpiry, 'no scan executed after expiry');
  assert.strictEqual(byId(rec.enrollmentId).status, 'expired');
  assert.strictEqual(byId(rec.enrollmentId).billing.status, 'expired');
  assert.strictEqual(mailsTo('buyer@example.com').length, 4, 'no expiry/pause email is sent');
  runs = await scheduler.runDue({ nowMs: T0 + 60 * DAY, deps });
  assert.strictEqual(runs.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0, 'expired stays expired');

  /* ---- no billing machinery ever touches an included term ---- */
  const bill = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-BILL-1',
    email: 'bill@example.com', domains: ['billing.example.com'],
    baselineAudit: auditFor('billing.example.com', 60, [], iso(T0)), nowMs: T0,
  });
  assert.ok(bill);
  for (const at of [T0 + 24 * DAY, T0 + 29 * DAY, T0 + 31 * DAY, T0 + 45 * DAY]) {
    const events = await scheduler.runBillingCycle({ nowMs: at, deps });
    assert.strictEqual(events.filter((e) => e.enrollmentId === bill.enrollmentId).length, 0,
      'no billing events for included terms at ' + iso(at));
  }
  assert.strictEqual(mailsTo('bill@example.com').length, 0, 'no renewal invoice, grace or pause email for included terms');
  assert.strictEqual(scheduler.recordRenewalPayment(bill.enrollmentId, { orderId: 'ORD-BILL-2', atMs: T0 + 20 * DAY }), null,
    'an included term cannot be renewed');
  assert.strictEqual(byId(bill.enrollmentId).billing.paidThrough, iso(T0 + 30 * DAY), 'window unchanged by a renewal attempt');

  /* ---- a repeat audit purchase supersedes, never folds ---- */
  const s1 = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-SHOP-1',
    email: 'shop@example.com', domains: ['shop.example.com'],
    baselineAudit: auditFor('shop.example.com', 55, ['title_present'], iso(T0)), nowMs: T0,
  });
  const s2 = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-SHOP-2',
    email: 'shop@example.com', domains: ['shop.example.com'],
    baselineAudit: auditFor('shop.example.com', 58, ['title_present'], iso(T0 + 2 * DAY)), nowMs: T0 + 2 * DAY,
  });
  assert.ok(s2 && s2.enrollmentId !== s1.enrollmentId, 'repeat purchase is a new enrollment, not a renewal fold');
  assert.strictEqual(byId(s1.enrollmentId).status, 'superseded', 'the old window stops');
  assert.strictEqual(byId(s2.enrollmentId).status, 'enrolled');
  assert.strictEqual(byId(s2.enrollmentId).billing.paidThrough, iso(T0 + 32 * DAY), 'the new window runs from the new purchase');
  liveAudit = auditFor('shop.example.com', 58, ['title_present'], iso(T0 + 9 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 9 * DAY, deps });
  const shopRuns = runs.filter((r) => r.domain === 'shop.example.com');
  assert.strictEqual(shopRuns.length, 1, 'exactly one active included window runs per domain');
  assert.strictEqual(shopRuns[0].enrollmentId, s2.enrollmentId);

  /* ---- baseline adoption fallback: no baseline at purchase ---- */
  const adopt = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-ADOPT-1',
    email: 'adopt@example.com', domains: ['adopt.example.com'], nowMs: T0,
  });
  assert.ok(adopt);
  assert.deepStrictEqual(adopt.baselineByDomain, {}, 'no baseline fabricated at enrollment');
  audits['adopt.example.com'] = auditFor('adopt.example.com', 60, ['title_present'], iso(T0 + 1 * DAY));
  liveAudit = auditFor('adopt.example.com', 60, ['title_present'], iso(T0 + 7 * DAY));
  runs = await scheduler.runDue({ nowMs: T0 + 7 * DAY, deps });
  const adoptRun = runs.find((r) => r.enrollmentId === adopt.enrollmentId);
  assert.ok(adoptRun && adoptRun.ok === true);
  assert.strictEqual(adoptRun.baselineScore, 60, 'first run adopts the latest pre-scan audit as baseline');
  assert.deepStrictEqual(adoptRun.regressions, [], 'the adopted baseline is not the fresh scan itself');
  assert.strictEqual(byId(adopt.enrollmentId).baselineByDomain['adopt.example.com'].score, 60, 'adopted baseline is persisted');

  /* ---- failed scan: recorded honestly, no email, enrollment survives ---- */
  const fail = scheduler.enroll({
    serviceId: 'instant-website-audit', orderId: 'ORD-FAIL-1',
    email: 'fail@example.com', domains: ['fail.example.com'],
    baselineAudit: auditFor('fail.example.com', 40, ['title_present'], iso(T0)), nowMs: T0,
  });
  assert.ok(fail);
  const failDeps = Object.assign({}, deps, { scan: async () => ({ ok: false, error: 'target_unreachable' }) });
  runs = await scheduler.runDue({ nowMs: T0 + 7 * DAY, deps: failDeps });
  const failRun = runs.find((r) => r.enrollmentId === fail.enrollmentId);
  assert.ok(failRun && failRun.ok === false && /scan_failed/.test(failRun.error), 'failed scan recorded honestly');
  assert.strictEqual(mailsTo('fail@example.com').length, 0, 'no report email on a failed scan');
  assert.strictEqual(byId(fail.enrollmentId).status, 'enrolled', 'a failed week does not kill the window');

  console.log('audit-included-monitor.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
