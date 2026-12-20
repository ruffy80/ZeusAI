'use strict';
// Resend free-tier quota guard: transactional reserve, outreach never via
// Resend, non-transactional deferred near limit, transactional queued
// (persisted) at limit instead of silently dropped, owner threshold alerts.
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-resend-quota-'));
process.env.ZEUS_STATE_DIR = tmp;
process.env.RESEND_API_KEY = 'fixture-resend-key';
process.env.RESEND_DAILY_LIMIT = '3';
process.env.RESEND_TRANSACTIONAL_RESERVE = '1';
for (const k of ['BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MAILERSEND_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) {
  delete process.env[k];
}

const mail = require('../src/commerce/transactional-email');
let httpsCalls = 0;
const alerts = [];
mail._setDeps({
  httpsJson: async () => { httpsCalls += 1; return { ok: true, status: 200, body: { id: 'msg-' + httpsCalls } }; },
  alertOwner: (m) => alerts.push(m),
});

(async () => {
  // classification
  assert.equal(mail.classifyEmail({ template: 'order_receipt' }), 'transactional');
  assert.equal(mail.classifyEmail({ type: 'surgical_audit_outreach' }), 'outreach');
  assert.equal(mail.classifyEmail({ type: 'opt_in_audit_report' }), 'transactional');
  assert.equal(mail.classifyEmail({ type: 'owner_alert' }), 'non_transactional');

  // outreach never touches Resend, even with quota available
  const out = await mail.sendRaw({ to: 'prospect@example.com', subject: 'hi', text: 'x', category: 'outreach' });
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'outreach_not_via_resend');
  assert.equal(out.route, 'gmail');
  assert.equal(httpsCalls, 0, 'no Resend call for outreach');

  // 2 non-transactional sends fill up to limit-reserve (3-1=2)
  for (let i = 0; i < 2; i++) {
    const r = await mail.sendRaw({ to: 'owner@example.com', subject: 'alert', text: 'x', type: 'owner_alert' });
    assert.equal(r.ok, true);
    assert.equal(r.provider, 'resend');
  }
  // next non-transactional is deferred to persisted queue, reserve protected
  const deferred = await mail.sendRaw({ to: 'owner@example.com', subject: 'alert2', text: 'x', type: 'owner_alert' });
  assert.equal(deferred.ok, false);
  assert.equal(deferred.queued, true);
  assert.equal(deferred.deferred, true);
  assert.equal(deferred.reason, 'resend_quota_reserved_for_transactional');
  assert.equal(httpsCalls, 2);

  // transactional still sends using the reserve
  const receipt = await mail.sendTransactional({
    to: 'buyer@example.com', template: 'order_receipt',
    data: { orderId: 'ord_q1', serviceName: 'Audit', priceUSD: 49 },
  });
  assert.equal(receipt.ok, true);
  assert.equal(httpsCalls, 3);
  assert.equal(mail.resendQuotaStatus().used, 3);
  assert.ok(alerts.some((a) => a.includes('100%')), 'owner alerted at 100% threshold');

  // at hard limit, paid client email is queued persisted, never dropped
  const queued = await mail.sendTransactional({
    to: 'buyer@example.com', template: 'delivery_artifact',
    data: { orderId: 'ord_q1', serviceName: 'Audit' },
  });
  assert.equal(queued.ok, false);
  assert.equal(queued.queued, true);
  assert.equal(queued.reason, 'resend_daily_quota_exhausted');
  const queueFile = path.join(tmp, 'email', 'resend-retry-queue.json');
  const queue = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
  assert.equal(queue.length, 2, 'deferred + transactional both persisted');
  assert.ok(queue.some((q) => q.category === 'transactional' && q.to === 'buyer@example.com'));

  // drain does not send while quota exhausted, keeps queue intact
  const drain = await mail.processEmailRetryQueue();
  assert.equal(drain.sent, 0);
  assert.equal(drain.remaining, 2);
  assert.equal(httpsCalls, 3);

  console.log('✅ resend-quota-guard: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
