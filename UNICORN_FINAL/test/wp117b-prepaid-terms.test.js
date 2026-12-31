'use strict';

/**
 * WP-117b — prepaid-term truth extended to the remaining recurring SKUs.
 *
 * WP-117 (monitor-billing.test.js) made Monitor + the agency bundles an
 * honest prepaid 30-day term (MONBILL/1.0) because no connected rail can
 * rebill month 2. This suite pins the same truth for the 13 recurring
 * SKUs WP-117 left out of scope:
 *   - catalog copy for Citation Monitor x3, Content Autopilot,
 *     Hosted Agent x3, RAG Hosted x3, Brand Monitor x3: prepaid 30-day
 *     term, renewal by emailed invoice, 7-day grace, pause on unpaid —
 *     never "$X/month, cancel any time", prices unchanged;
 *   - the money-services deliverables for those families carry the same
 *     MONBILL wording (Plan lines + enrollment record), so the buyer
 *     file agrees with the shelf (delivery-integrity contract);
 *   - CITRUN/1.0 (citation-runner) and CAPWATCH/1.0
 *     (content-autopilot-service) — the two analogous enrollment
 *     schedulers that used to run forever after one payment — now run
 *     the MONBILL state machine end to end: term -> T-7 renewal
 *     invoice -> grace (runs continue) -> paused_unpaid (no runs) ->
 *     renewal payment folds into the SAME enrollment and extends it;
 *     duplicate orderIds never double-extend; cancellation silences
 *     billing; pre-MONBILL legacy enrollments are backfilled from
 *     their recorded enrollment date, never from an invented payment.
 * Hosted Agent (HAGENT supervisor = metering, not a scheduler),
 * RAG Hosted and Brand Monitor (no scheduler exists — founding-
 * assisted) are copy-only here; see the WP-117b PR body.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CIT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wp117b-citrun-'));
process.env.CITATION_RUNNER_DIR = CIT_DIR;
const CAP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wp117b-capwatch-'));
process.env.CONTENT_AUTOPILOT_SERVICE_DIR = CAP_DIR;

const catalog = require('../src/commerce/instant-catalog');
const moneyServices = require('../src/commerce/money-services');
const citrun = require('../src/commerce/citation-runner');
const capwatch = require('../src/commerce/content-autopilot-service');

const DAY = 24 * 3600 * 1000;
const T0 = Date.parse('2027-01-01T00:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

const RECURRING = {
  'instant-citation-monitor-starter': 99,
  'instant-citation-monitor-growth': 149,
  'instant-citation-monitor-scale': 249,
  'instant-content-autopilot': 99,
  'instant-hosted-agent-starter': 149,
  'instant-hosted-agent-growth': 399,
  'instant-hosted-agent-scale': 1299,
  'instant-rag-hosted-starter': 149,
  'instant-rag-hosted-growth': 299,
  'instant-rag-hosted-scale': 499,
  'instant-brand-monitor-starter': 349,
  'instant-brand-monitor-growth': 699,
  'instant-brand-monitor-scale': 1299,
};

(async () => {
  /* ---- 1) catalog copy: all 13 SKUs tell the MONBILL truth ---- */
  assert.strictEqual(Object.keys(RECURRING).length, 13, 'the WP-117b scope is exactly 13 SKUs');
  for (const [id, price] of Object.entries(RECURRING)) {
    const row = catalog.byId(id);
    assert.ok(row, id + ' exists in the catalog');
    assert.strictEqual(row.priceUSD, price, id + ' price unchanged');
    const d = row.description;
    assert.ok(d.includes('$' + price), id + ' description states its price');
    assert.ok(d.includes('prepaid 30-day term'), id + ' sold as a prepaid 30-day term');
    assert.ok(d.includes('no auto-charge'), id + ' states there is no auto-charge');
    assert.ok(d.includes('renewal is manual by emailed invoice'), id + ' renewal is a manual emailed invoice');
    assert.ok(d.includes('7-day grace period'), id + ' states the 7-day grace period');
    assert.ok(/pauses? if a term is unpaid/.test(d), id + ' states the pause consequence');
    assert.ok(!/cancel any time/i.test(d), id + ' never promises cancel-any-time');
    assert.ok(!/\$\d[\d,]*\/month/.test(d), id + ' never prices per month');
  }

  /* ---- 2) deliverables agree with the shelf ---- */
  const deliverables = {
    'instant-citation-monitor-starter': ['domain: example.com', 'trackedQueries: ai audit', 'competitors: rival.com'],
    'instant-hosted-agent-starter': ['agentName: helper', 'domain: example.com'],
    'instant-rag-hosted-starter': ['corpusSource: https://example.com/docs'],
    'instant-brand-monitor-starter': ['brandName: Example', 'brandDomains: example.com'],
    'instant-content-autopilot': ['domain: example.com'],
  };
  for (const [id, lines] of Object.entries(deliverables)) {
    const out = moneyServices.write(id, lines, { id: 'ORD-WP117B' }, {});
    assert.ok(typeof out === 'string' && out.length > 200, id + ' deliverable renders');
    assert.ok(out.includes('prepaid 30-day term'), id + ' deliverable states the prepaid term');
    assert.ok(out.includes('MONBILL/1.0'), id + ' deliverable names MONBILL/1.0');
    assert.ok(out.includes('30-day'), id + ' deliverable carries the 30-day anchor its catalog promises');
    assert.ok(!/cancel any time/i.test(out), id + ' deliverable never promises cancel-any-time');
  }
  const contentOut = moneyServices.write('instant-content-autopilot', ['domain: example.com'], { id: 'ORD-WP117B' }, {});
  assert.ok(contentOut.includes("billing: 'prepaid_30d_term'") || contentOut.includes('"billing": "prepaid_30d_term"') || contentOut.includes('prepaid_30d_term'),
    'content enrollment record carries the prepaid-term billing model');

  /* ---- 3) CITRUN/1.0: the full MONBILL walk ---- */
  const citSent = [];
  let citScans = 0;
  const citDeps = {
    getAudit: (d) => ({ host: d, score: 50, scannedAt: iso(T0), checks: [{ id: 'title_present', pass: true }], detectedGaps: [] }),
    scan: async () => { citScans += 1; return { ok: true, liveScore: 50 }; },
    fetchText: async () => ({ ok: false, reason: 'offline' }),
    renderReport: () => 'CITATION REPORT',
    sendMail: async (m) => { citSent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const citMails = () => citSent.filter((m) => m.to === 'cit@example.com');

  const cit = citrun.enroll({
    serviceId: 'instant-citation-monitor-starter', orderId: 'CIT-1',
    email: 'cit@example.com', domain: 'example.com', queries: ['ai audit'], competitors: [],
    nowMs: T0,
  });
  assert.ok(cit, 'citation enrollment created');
  assert.strictEqual(cit.billing.model, 'prepaid_term');
  assert.strictEqual(cit.billing.status, 'current');
  assert.strictEqual(cit.billing.paidThrough, iso(T0 + 30 * DAY), 'first term = 30 days');
  assert.strictEqual(cit.billing.payments.length, 1);
  assert.ok(citrun.renewalUrl(cit).includes('renew=' + cit.enrollmentId), 'renewal link carries the enrollment ref');
  assert.strictEqual(citrun.billingStatusAt(cit, T0), 'current');
  assert.strictEqual(citrun.billingStatusAt(cit, T0 + 24 * DAY), 'due_soon');
  assert.strictEqual(citrun.billingStatusAt(cit, T0 + 31 * DAY), 'grace');
  assert.strictEqual(citrun.billingStatusAt(cit, T0 + 38 * DAY), 'paused_unpaid');

  let events = await citrun.runBillingCycle({ nowMs: T0 + 10 * DAY, deps: citDeps });
  assert.strictEqual(events.length, 0, 'no billing noise mid-term');
  events = await citrun.runBillingCycle({ nowMs: T0 + 24 * DAY, deps: citDeps });
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].event, 'renewal_reminder');
  assert.strictEqual(citMails().length, 1);
  assert.ok(citMails()[0].text.includes('renew=' + cit.enrollmentId), 'reminder carries the renewal invoice link');
  assert.ok(/cannot charge you automatically/.test(citMails()[0].text), 'reminder states there is no auto-charge');
  events = await citrun.runBillingCycle({ nowMs: T0 + 25 * DAY, deps: citDeps });
  assert.strictEqual(events.length, 0, 'reminder is sent once per term');

  const graceRuns = await citrun.runDue({ force: true, nowMs: T0 + 31 * DAY, deps: citDeps });
  assert.strictEqual(graceRuns.filter((r) => r.enrollmentId === cit.enrollmentId).length, 1, 'citation runs continue inside grace');

  const scansBeforePause = citScans;
  const pausedRuns = await citrun.runDue({ force: true, nowMs: T0 + 38 * DAY, deps: citDeps });
  assert.strictEqual(pausedRuns.filter((r) => r.enrollmentId === cit.enrollmentId).length, 0, 'no runs while paused_unpaid');
  assert.strictEqual(citScans, scansBeforePause, 'no scan executed while paused');
  const citPaused = citrun.listEnrollments().find((e) => e.enrollmentId === cit.enrollmentId);
  assert.strictEqual(citPaused.billing.status, 'paused_unpaid');

  const citRenewed = citrun.enroll({
    serviceId: 'instant-citation-monitor-starter', orderId: 'CIT-2',
    email: 'cit@example.com', domain: 'example.com', nowMs: T0 + 40 * DAY,
  });
  assert.strictEqual(citRenewed.enrollmentId, cit.enrollmentId, 'repeat purchase folds into the same enrollment');
  assert.strictEqual(citrun.listEnrollments().length, 1, 'no duplicate citation enrollment');
  assert.strictEqual(citRenewed.billing.status, 'current');
  assert.strictEqual(citRenewed.billing.paidThrough, iso(T0 + 70 * DAY), 'after a pause the new term starts at payment time');
  assert.strictEqual(citRenewed.billing.payments.length, 2);
  assert.strictEqual(citrun.recordRenewalPayment(cit.enrollmentId, { orderId: 'CIT-2', atMs: T0 + 41 * DAY }), null,
    'same orderId never double-extends');
  const citExtended = citrun.recordRenewalPayment(cit.enrollmentId, { orderId: 'CIT-3', atMs: T0 + 41 * DAY });
  assert.strictEqual(citExtended.billing.paidThrough, iso(T0 + 100 * DAY), 'new payment extends from current paidThrough');

  assert.strictEqual(citrun.cancel(cit.enrollmentId), true);
  const citMailsBefore = citMails().length;
  events = await citrun.runBillingCycle({ nowMs: T0 + 95 * DAY, deps: citDeps });
  assert.strictEqual(events.filter((e) => e.enrollmentId === cit.enrollmentId).length, 0, 'no billing events after cancel');
  assert.strictEqual(citMails().length, citMailsBefore, 'no billing email after cancel');
  assert.strictEqual(citrun.recordRenewalPayment(cit.enrollmentId, { orderId: 'CIT-4', atMs: T0 + 95 * DAY }), null,
    'a cancelled enrollment cannot be renewed');

  const citStateFile = path.join(CIT_DIR, 'enrollments.json');
  const citState = JSON.parse(fs.readFileSync(citStateFile, 'utf8'));
  citState.enrollments.push({
    enrollmentId: 'cit_legacy00000001', serviceId: 'instant-citation-monitor-growth',
    orderId: 'CIT-LEGACY', email: 'legacy@example.com', domain: 'legacy.example.com',
    queries: [], competitors: [], cadenceMs: citrun.WEEK_MS, status: 'enrolled',
    enrolledAt: iso(T0), lastRunAt: null, nextRunAt: iso(T0), runs: 0,
  });
  fs.writeFileSync(citStateFile, JSON.stringify(citState, null, 2));
  await citrun.runBillingCycle({ nowMs: T0 + 10 * DAY, deps: citDeps });
  const legacy = citrun.listEnrollments().find((e) => e.enrollmentId === 'cit_legacy00000001');
  assert.ok(legacy.billing, 'legacy citation enrollment gained a billing object');
  assert.strictEqual(legacy.billing.paidThrough, iso(T0 + 30 * DAY), 'legacy term runs from the recorded enrollment date');
  assert.strictEqual(legacy.billing.payments.length, 1);
  assert.strictEqual(legacy.billing.payments[0].orderId, 'CIT-LEGACY', 'only the real recorded order is listed as a payment');

  /* ---- 4) CAPWATCH/1.0: the full MONBILL walk ---- */
  const capSent = [];
  const capDeps = {
    getAudit: () => null,
    scan: async () => null,
    fetchPage: async () => ({ status: 404, text: '' }),
    issueReceipt: () => null,
    sendMail: async (m) => { capSent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const capMails = () => capSent.filter((m) => m.to === 'cap@example.com');
  const capState = () => JSON.parse(fs.readFileSync(path.join(CAP_DIR, 'enrollments.json'), 'utf8'));

  const cap = capwatch.enroll({
    serviceId: 'instant-content-autopilot', orderId: 'CAP-1',
    domain: 'example.com', email: 'cap@example.com', nowMs: T0,
  }, { getAudit: () => null });
  assert.ok(cap, 'content enrollment created');
  assert.strictEqual(cap.billing.model, 'prepaid_term');
  assert.strictEqual(cap.billing.paidThrough, iso(T0 + 30 * DAY), 'first term = one 30-day cycle');
  assert.strictEqual(cap.billing.payments.length, 1);
  assert.ok(capwatch.renewalUrl(cap).includes('renew=' + cap.enrollmentId));
  assert.strictEqual(capwatch.billingStatusAt(cap, T0), 'current');
  assert.strictEqual(capwatch.billingStatusAt(cap, T0 + 24 * DAY), 'due_soon');
  assert.strictEqual(capwatch.billingStatusAt(cap, T0 + 31 * DAY), 'grace');
  assert.strictEqual(capwatch.billingStatusAt(cap, T0 + 38 * DAY), 'paused_unpaid');

  events = await capwatch.runBillingCycle({ nowMs: T0 + 24 * DAY, deps: { sendMail: capDeps.sendMail } });
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].event, 'renewal_reminder');
  assert.strictEqual(capMails().length, 1);
  assert.ok(capMails()[0].text.includes('renew=' + cap.enrollmentId), 'reminder carries the renewal invoice link');
  assert.ok(/cannot charge you automatically/.test(capMails()[0].text));

  const pausedPass = await capwatch.runDue({ nowMs: T0 + 38 * DAY, deps: capDeps });
  assert.strictEqual(pausedPass.ran, 0, 'watcher does not touch a paused_unpaid enrollment');
  const capPaused = capState().enrollments[cap.enrollmentId];
  assert.strictEqual(capPaused.billing.status, 'paused_unpaid');
  assert.strictEqual(capPaused.cycleIndex, 1, 'no new cycle starts while unpaid');

  const capRenewed = capwatch.enroll({
    serviceId: 'instant-content-autopilot', orderId: 'CAP-2',
    domain: 'example.com', email: 'cap@example.com', nowMs: T0 + 40 * DAY,
  }, { getAudit: () => null });
  assert.strictEqual(capRenewed.enrollmentId, cap.enrollmentId, 'repeat purchase folds into the same enrollment');
  assert.strictEqual(Object.keys(capState().enrollments).length, 1, 'no duplicate content enrollment');
  assert.strictEqual(capRenewed.billing.status, 'current');
  assert.strictEqual(capRenewed.billing.paidThrough, iso(T0 + 70 * DAY), 'after a pause the new term starts at payment time');
  assert.strictEqual(capRenewed.billing.payments.length, 2);
  assert.strictEqual(capwatch.recordRenewalPayment(cap.enrollmentId, { orderId: 'CAP-2', atMs: T0 + 41 * DAY }), null,
    'same orderId never double-extends');
  const capExtended = capwatch.recordRenewalPayment(cap.enrollmentId, { orderId: 'CAP-3', atMs: T0 + 41 * DAY });
  assert.strictEqual(capExtended.billing.paidThrough, iso(T0 + 100 * DAY), 'new payment extends from current paidThrough');

  const capStateObj = capState();
  capStateObj.enrollments.cap_legacy00000001 = {
    enrollmentId: 'cap_legacy00000001', serviceId: 'instant-content-autopilot',
    orderId: 'CAP-LEGACY', domain: 'legacy.example.com', email: 'caplegacy@example.com',
    siteName: '', publishRoute: 'bundle', status: 'awaiting_install', cycleIndex: 1,
    cycleStartedAt: T0, nextCycleAt: T0 + 30 * DAY, pages: [], heldPages: [],
    verifiedFlips: [], receipts: [], enrolledAt: T0, lastRunAt: null, nextRunAt: T0, runs: 0,
  };
  fs.writeFileSync(path.join(CAP_DIR, 'enrollments.json'), JSON.stringify(capStateObj, null, 2));
  await capwatch.runBillingCycle({ nowMs: T0 + 10 * DAY, deps: { sendMail: capDeps.sendMail } });
  const capLegacy = capState().enrollments.cap_legacy00000001;
  assert.ok(capLegacy.billing, 'legacy content enrollment gained a billing object');
  assert.strictEqual(capLegacy.billing.paidThrough, iso(T0 + 30 * DAY), 'legacy term runs from the recorded enrollment date');
  assert.strictEqual(capLegacy.billing.payments.length, 1);
  assert.strictEqual(capLegacy.billing.payments[0].orderId, 'CAP-LEGACY', 'only the real recorded order is listed as a payment');

  console.log('wp117b-prepaid-terms.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
