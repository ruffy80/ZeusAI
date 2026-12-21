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

  // duplicate deferred mail does not multiply in retry queue
  const dup = await mail.sendRaw({ to: 'owner@example.com', subject: 'alert2', text: 'x', type: 'owner_alert' });
  assert.equal(dup.queued, true);
  assert.equal(JSON.parse(fs.readFileSync(queueFile, 'utf8')).length, 2, 'queue deduped');

  // backend bridge must not force every caller into transactional reserve
  const backend = fs.readFileSync(path.join(__dirname, '..', 'backend', 'email.js'), 'utf8');
  assert.ok(!backend.includes("category: 'transactional'"), 'backend does not force transactional');

  // child-process checks: parallel race + provider 429 sync
  const { execFileSync } = require('child_process');
  const child = `
    process.env.NODE_ENV='test';
    const fs=require('fs'),os=require('os'),path=require('path');
    process.env.ZEUS_STATE_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'zeus-rq-'));
    process.env.RESEND_API_KEY='fixture-resend-key';
    process.env.RESEND_DAILY_LIMIT='5'; process.env.RESEND_TRANSACTIONAL_RESERVE='2';
    for (const k of ['BREVO_API_KEY','SENDINBLUE_API_KEY','MAILERSEND_API_KEY','SMTP_HOST','SMTP_USER','SMTP_PASS']) delete process.env[k];
    const mail=require(process.argv[1]);
    let calls=0;
    mail._setDeps({ httpsJson: async () => { calls++; await new Promise(r=>setTimeout(r,20));
      return process.env.MODE==='429' ? {ok:false,status:429,body:{message:'daily quota exceeded'}} : {ok:true,status:200,body:{id:'m'+calls}}; },
      alertOwner: () => {} });
    (async () => {
      if (process.env.MODE==='429') {
        const a=await mail.sendRaw({to:'a@x.com',subject:'s',text:'x',category:'transactional'});
        const b=await mail.sendRaw({to:'a@x.com',subject:'s2',text:'x',category:'transactional'});
        console.log(JSON.stringify({calls, used: mail.resendQuotaStatus().used, a:a.reason, b:b.reason}));
      } else {
        const rs=await Promise.all(Array.from({length:20},(_,i)=>mail.sendRaw({to:'a@x.com',subject:'s'+i,text:'x',category:'transactional'})));
        console.log(JSON.stringify({calls, ok: rs.filter(r=>r.ok).length, used: mail.resendQuotaStatus().used}));
      }
    })().catch(e=>{console.error(e);process.exit(1)});
  `;
  const mod = path.join(__dirname, '..', 'src', 'commerce', 'transactional-email.js');
  const par = JSON.parse(execFileSync(process.execPath, ['-e', child, mod], { encoding: 'utf8' }).trim().split('\n').pop());
  assert.deepEqual(par, { calls: 5, ok: 5, used: 5 }, 'parallel sends cannot overshoot limit');
  const q429 = JSON.parse(execFileSync(process.execPath, ['-e', child, mod], { encoding: 'utf8', env: { ...process.env, MODE: '429' } }).trim().split('\n').pop());
  assert.equal(q429.calls, 1, 'after provider 429 no further Resend calls');
  assert.equal(q429.used, 5, 'local counter synced to exhausted');

  console.log('✅ resend-quota-guard: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
// appended checks are inside file after main IIFE via child processes below
