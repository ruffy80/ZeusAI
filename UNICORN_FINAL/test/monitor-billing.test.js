'use strict';

/**
 * Monitor prepaid-term billing (MONBILL/1.0, WP-117) — hermetic test.
 *
 * WP-117 truth: no rail connected to this system can rebill (one-time
 * BTC / PayPal / NOWPayments invoices; Whop has no API/webhook
 * integration here), so Monitor is a prepaid 30-day term. This suite
 * walks Monitor month 2 end to end with injected fakes and a temp
 * store, and pins the state machine the sales copy now describes:
 *   payment -> term -> renewal invoice email at T-7d -> grace 7d
 *   (runs continue) -> paused_unpaid (no scans) -> renewal payment
 *   extends the SAME enrollment: every payment buys a full 30 days
 *   from max(paidThrough, payment time) — early renewal stacks with
 *   no lost days, late renewal starts at payment time and grace days
 *   are never billed retroactively.
 * Also: duplicate renewal orderIds never double-extend, repeat
 * purchase folds into one enrollment, cancellation silences billing,
 * and pre-MONBILL legacy enrollments are backfilled from their
 * recorded enrollment date — never from an invented payment.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'monbill-'));
process.env.MONITOR_SCHEDULER_DIR = DIR;

const scheduler = require('../src/commerce/monitor-scheduler');

const DAY = 24 * 3600 * 1000;
const T0 = Date.parse('2027-01-01T00:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

const sent = [];
let scanCount = 0;
const deps = {
  getAudit: (domain) => ({
    host: domain, score: 50, scannedAt: iso(T0),
    checks: [{ id: 'title_present', pass: true }], detectedGaps: [],
  }),
  scan: async () => { scanCount += 1; return { ok: true, liveScore: 50 }; },
  renderReport: () => 'REPORT',
  issueReceipt: () => null,
  sendMail: async (mail) => { sent.push(mail); return { ok: true, provider: 'fake' }; },
};
const mailsTo = (to) => sent.filter((m) => m.to === to);

(async () => {
  /* ---- initial purchase buys exactly one prepaid term ---- */
  const rec = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor',
    orderId: 'ORD-1',
    email: 'buyer@example.com',
    domains: ['example.com'],
    nowMs: T0,
  });
  assert.ok(rec, 'enrollment created');
  assert.strictEqual(rec.billing.model, 'prepaid_term');
  assert.strictEqual(rec.billing.status, 'current');
  assert.strictEqual(rec.billing.paidThrough, iso(T0 + 30 * DAY), 'first term = 30 days');
  assert.strictEqual(rec.billing.payments.length, 1);
  assert.strictEqual(rec.billing.payments[0].orderId, 'ORD-1');
  assert.ok(scheduler.renewalUrl(rec).includes('renew=' + rec.enrollmentId), 'renewal link carries the enrollment ref');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0), 'current');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0 + 24 * DAY), 'due_soon');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0 + 31 * DAY), 'grace');
  assert.strictEqual(scheduler.billingStatusAt(rec, T0 + 38 * DAY), 'paused_unpaid');

  /* ---- mid-term: no billing noise ---- */
  let events = await scheduler.runBillingCycle({ nowMs: T0 + 10 * DAY, deps });
  assert.strictEqual(events.length, 0);
  assert.strictEqual(mailsTo('buyer@example.com').length, 0);

  /* ---- T-7d window: exactly one renewal invoice email ---- */
  events = await scheduler.runBillingCycle({ nowMs: T0 + 24 * DAY, deps });
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].event, 'renewal_reminder');
  assert.strictEqual(mailsTo('buyer@example.com').length, 1);
  const reminder = mailsTo('buyer@example.com')[0];
  assert.ok(reminder.text.includes('renew=' + rec.enrollmentId), 'reminder carries the renewal invoice link');
  assert.ok(/cannot charge you automatically/.test(reminder.text), 'reminder states there is no auto-charge');
  assert.ok(/pauses/.test(reminder.text), 'reminder states the pause consequence');
  events = await scheduler.runBillingCycle({ nowMs: T0 + 25 * DAY, deps });
  assert.strictEqual(events.length, 0, 'reminder is sent once per term, not daily');
  assert.strictEqual(mailsTo('buyer@example.com').length, 1);

  /* ---- grace: scans keep running, one past-due notice ---- */
  const graceRuns = await scheduler.runDue({ force: true, nowMs: T0 + 31 * DAY, deps });
  assert.strictEqual(graceRuns.filter((r) => r.enrollmentId === rec.enrollmentId).length, 1, 'monitor still runs inside grace');
  const afterGrace = scheduler.listEnrollments().find((e) => e.enrollmentId === rec.enrollmentId);
  assert.strictEqual(afterGrace.billing.status, 'grace');
  // reminder + grace notice + the weekly report itself = 3 mails so far
  assert.strictEqual(mailsTo('buyer@example.com').length, 3, 'grace notice emailed (plus the run report)');
  assert.ok(/grace period/.test(mailsTo('buyer@example.com')[1].text), 'second mail is the grace notice');

  /* ---- past grace, unpaid: monitoring pauses, no scans ---- */
  const scansBeforePause = scanCount;
  const pausedRuns = await scheduler.runDue({ force: true, nowMs: T0 + 38 * DAY, deps });
  assert.strictEqual(pausedRuns.filter((r) => r.enrollmentId === rec.enrollmentId).length, 0, 'no runs while paused_unpaid');
  assert.strictEqual(scanCount, scansBeforePause, 'no scan executed while paused');
  const paused = scheduler.listEnrollments().find((e) => e.enrollmentId === rec.enrollmentId);
  assert.strictEqual(paused.billing.status, 'paused_unpaid');
  assert.strictEqual(mailsTo('buyer@example.com').length, 4, 'pause notice emailed once (and no report while paused)');
  assert.ok(/PAUSED/.test(mailsTo('buyer@example.com')[3].text), 'last mail is the pause notice');

  /* ---- renewal after pause: same enrollment, term restarts at payment time ---- */
  const renewed = scheduler.enroll({
    serviceId: 'instant-website-audit-monitor',
    orderId: 'ORD-2',
    email: 'buyer@example.com',
    domains: ['example.com'],
    nowMs: T0 + 40 * DAY,
  });
  assert.strictEqual(renewed.enrollmentId, rec.enrollmentId, 'repeat purchase folds into the same enrollment');
  assert.strictEqual(scheduler.listEnrollments().length, 1, 'no duplicate enrollment');
  assert.strictEqual(renewed.billing.status, 'current');
  assert.strictEqual(renewed.billing.paidThrough, iso(T0 + 70 * DAY), 'after a pause the new term starts at payment time');
  assert.strictEqual(renewed.billing.payments.length, 2);
  const resumed = await scheduler.runDue({ force: true, nowMs: T0 + 41 * DAY, deps });
  assert.strictEqual(resumed.filter((r) => r.enrollmentId === rec.enrollmentId).length, 1, 'runs resume after renewal');

  /* ---- renewal payments are idempotent per orderId ---- */
  assert.strictEqual(scheduler.recordRenewalPayment(rec.enrollmentId, { orderId: 'ORD-2', atMs: T0 + 41 * DAY }), null,
    'same orderId never double-extends');
  const extended = scheduler.recordRenewalPayment(rec.enrollmentId, { orderId: 'ORD-3', atMs: T0 + 41 * DAY });
  assert.ok(extended);
  assert.strictEqual(extended.billing.paidThrough, iso(T0 + 100 * DAY), 'new payment extends from current paidThrough');

  /* ---- renewal inside grace: fresh term from payment time, grace never billed ---- */
  const agency = scheduler.enroll({
    serviceId: 'instant-agency-audit-5',
    orderId: 'ORD-A',
    email: 'agency@example.com',
    domains: ['agency.example.com'],
    nowMs: T0,
  });
  assert.ok(agency);
  const graceRenewed = scheduler.recordRenewalPayment(agency.enrollmentId, { orderId: 'ORD-A2', atMs: T0 + 33 * DAY });
  assert.strictEqual(graceRenewed.billing.paidThrough, iso(T0 + 63 * DAY),
    'payment inside grace buys a full 30 days from payment time; the 3 grace days are not billed');
  assert.strictEqual(graceRenewed.billing.status, 'current');

  /* ---- cancellation silences billing and runs ---- */
  assert.strictEqual(scheduler.cancel(agency.enrollmentId), true);
  const agencyMailsBefore = mailsTo('agency@example.com').length;
  events = await scheduler.runBillingCycle({ nowMs: T0 + 55 * DAY, deps });
  assert.strictEqual(events.filter((e) => e.enrollmentId === agency.enrollmentId).length, 0, 'no billing events after cancel');
  assert.strictEqual(mailsTo('agency@example.com').length, agencyMailsBefore, 'no billing email after cancel');
  assert.strictEqual(scheduler.recordRenewalPayment(agency.enrollmentId, { orderId: 'ORD-A3', atMs: T0 + 55 * DAY }), null,
    'a cancelled enrollment cannot be renewed');

  /* ---- legacy enrollment (pre-MONBILL, no billing object) is backfilled honestly ---- */
  const stateFile = path.join(DIR, 'enrollments.json');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  state.enrollments.push({
    enrollmentId: 'mon_legacy000000001', serviceId: 'instant-website-audit-monitor',
    orderId: 'ORD-LEGACY', email: 'legacy@example.com', domains: ['legacy.example.com'],
    cadenceMs: scheduler.WEEK_MS, status: 'enrolled', enrolledAt: iso(T0),
    lastRunAt: null, nextRunAt: iso(T0), runs: 0,
  });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
  events = await scheduler.runBillingCycle({ nowMs: T0 + 10 * DAY, deps });
  const legacy = scheduler.listEnrollments().find((e) => e.enrollmentId === 'mon_legacy000000001');
  assert.ok(legacy.billing, 'legacy enrollment gained a billing object');
  assert.strictEqual(legacy.billing.paidThrough, iso(T0 + 30 * DAY), 'legacy term runs from the recorded enrollment date');
  assert.strictEqual(legacy.billing.payments.length, 1);
  assert.strictEqual(legacy.billing.payments[0].orderId, 'ORD-LEGACY', 'only the real recorded order is listed as a payment');
  assert.strictEqual(mailsTo('legacy@example.com').length, 0, 'no reminder mid-term for the backfilled enrollment');

  console.log('monitor-billing.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
