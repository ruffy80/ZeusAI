'use strict';

/**
 * Brand runner (BRANDRUN/1.0) — hermetic test.
 * Verifies: enrollment capped by tier (brand domains, variant budget),
 * idempotent enroll + renewal fold (MONBILL/1.0), a due run checks the
 * generated variant set through the injectable presence dep and emails
 * the money-services report with the presence map injected, the first
 * run establishes the baseline (nothing labelled new), a later run
 * flags only variants that newly resolve, cadence is respected
 * (weekly starter / daily scale), and a paused_unpaid enrollment is
 * skipped entirely. No network: presence is a fake dep.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.BRAND_RUNNER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'brandrun-'));

const runner = require('../src/commerce/brand-runner');
const brand = require('../src/commerce/brand-impersonation');

(async () => {
  // --- enrollment caps by tier (starter: 1 brand domain) ---
  const rec = runner.enroll({
    serviceId: 'instant-brand-monitor-starter', orderId: 'FIXTURE-BRM-1',
    email: 'buyer@example.com', brandName: 'Example',
    domains: ['https://example.com/', 'second.com'],
    keywords: ['login', 'secure'],
  });
  assert.ok(rec);
  assert.deepStrictEqual(rec.domains, ['example.com'], 'starter caps at 1 brand domain');
  assert.strictEqual(rec.cadenceMs, runner.WEEK_MS, 'starter cadence is weekly');
  assert.ok(rec.billing && rec.billing.paidThrough, 'MONBILL billing recorded');
  const again = runner.enroll({
    serviceId: 'instant-brand-monitor-starter', orderId: 'FIXTURE-BRM-1', domains: ['example.com'],
  });
  assert.strictEqual(again.enrollmentId, rec.enrollmentId, 'enroll idempotent');
  assert.strictEqual(runner.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'X', domains: ['example.com'] }), null);
  assert.strictEqual(runner.enroll({ serviceId: 'instant-brand-monitor-starter', orderId: 'X', domains: [] }), null);

  // --- scale cadence is daily ---
  const scale = runner.enroll({
    serviceId: 'instant-brand-monitor-scale', orderId: 'FIXTURE-BRM-2',
    email: 'scale@example.com', domains: ['scalebrand.com'],
  });
  assert.strictEqual(scale.cadenceMs, runner.DAY_MS, 'scale cadence is daily');
  runner.cancel(scale.enrollmentId);

  // --- first run: baseline established, report emailed with presence ---
  const resolving = new Set();
  const sent = [];
  const deps = {
    checkPresence: async (domain) => ({
      domain,
      present: resolving.has(domain),
      addresses: resolving.has(domain) ? ['203.0.113.7'] : [],
      httpStatus: resolving.has(domain) ? 200 : null,
      checkedAt: '2027-01-01T00:00:00.000Z',
    }),
    renderReport: (serviceId, lines, receipt, opts) => {
      assert.ok(opts && opts.presence, 'presence map injected into the report renderer');
      const presentCount = Object.values(opts.presence).filter((h) => h.present).length;
      return 'BRAND REPORT present=' + presentCount + ' lines=' + lines.join(' | ');
    },
    sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
  };
  const variants = brand.variantsFor('example.com', { max: 200, keywords: ['login', 'secure'] });
  assert.ok(variants.length > 20, 'variant set generated');
  resolving.add(variants[0].domain); // one variant already resolves at baseline

  const first = await runner.runDue({ force: true, deps });
  assert.strictEqual(first.length, 1);
  assert.strictEqual(first[0].ok, true);
  assert.strictEqual(first[0].variantsChecked, variants.length, 'every generated variant checked');
  assert.strictEqual(first[0].presentCount, 1);
  assert.deepStrictEqual(first[0].newAlerts, [], 'first run is the baseline: nothing labelled new');
  assert.strictEqual(sent.length, 1);
  assert.ok(sent[0].text.includes('BRAND REPORT present=1'));
  assert.ok(!sent[0].subject.includes('new resolving'), 'baseline email makes no new-alert claim');

  // --- cadence: not due again immediately ---
  assert.strictEqual((await runner.runDue({ deps })).length, 0);

  // --- second run: only the newly resolving variant is flagged ---
  resolving.add(variants[1].domain);
  const second = await runner.runDue({ force: true, deps });
  assert.strictEqual(second.length, 1);
  assert.deepStrictEqual(second[0].newAlerts, [variants[1].domain], 'diff flags only the newly resolving variant');
  assert.strictEqual(sent.length, 2);
  assert.ok(sent[1].subject.includes('1 new resolving variant'), 'alert count in subject');
  assert.ok(sent[1].text.includes('New presence alerts since the previous dated run'), 'alert section appended');

  // --- renewal fold: repeat purchase extends the same enrollment ---
  const before = runner.listEnrollments().find((e) => e.enrollmentId === rec.enrollmentId);
  const paidThroughBefore = before.billing.paidThrough;
  const renewed = runner.enroll({
    serviceId: 'instant-brand-monitor-starter', orderId: 'FIXTURE-BRM-1-RENEW',
    domains: ['example.com'], nowMs: Date.now(),
  });
  assert.strictEqual(renewed.enrollmentId, rec.enrollmentId, 'renewal folds into the same enrollment');
  assert.ok(renewed.billing.paidThrough > paidThroughBefore, 'renewal extends paidThrough');
  assert.strictEqual(runner.listEnrollments().filter((e) => e.serviceId === 'instant-brand-monitor-starter').length, 1, 'no duplicate enrollment');

  // --- paused_unpaid: no checks, no reports ---
  const state = runner._loadState();
  const target = state.enrollments.find((e) => e.enrollmentId === rec.enrollmentId);
  target.billing.paidThrough = new Date(Date.now() - 40 * runner.DAY_MS).toISOString();
  target.billing.status = 'current';
  target.nextRunAt = new Date(Date.now() - 1000).toISOString();
  fs.writeFileSync(path.join(process.env.BRAND_RUNNER_DIR, 'enrollments.json'), JSON.stringify(state, null, 2));
  const sentBefore = sent.length;
  const paused = await runner.runDue({ force: true, deps });
  assert.strictEqual(paused.length, 0, 'paused_unpaid enrollment is skipped');
  assert.strictEqual(sent.length, sentBefore + 1, 'only the paused billing notice is emailed, no report');

  console.log('\n✅ brand-runner: all tests passed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
