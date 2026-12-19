'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const gate = require('../src/commerce/refund-consumption-gate');
const frontier = require('../src/frontier-engine');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('  ✓', name);
}

console.log('Refund consumption gate');

check('an empty or unpaid record can still be refunded', () => {
  for (const record of [null, {}, { status: 'pending' }, { status: 'paid' }, { entitlement_id: 'ent_1' }]) {
    const decision = gate.assessRefund(record);
    assert.strictEqual(decision.allowed, true);
    assert.strictEqual(decision.reason, 'not_issued');
    assert.deepStrictEqual(decision.signals, []);
  }
});

check('an issued file, license, download, or activation refuses change-of-mind', () => {
  const cases = [
    [{ deliveredAt: '2026-10-24T00:00:00.000Z' }, 'deliveredAt'],
    [{ delivered_at: '2026-10-24T00:00:00.000Z' }, 'deliveredAt'],
    [{ license: { key: 'lic_1' } }, 'license'],
    [{ licenseIssuedAt: '2026-10-24T00:00:00.000Z' }, 'licenseIssuedAt'],
    [{ deliverables: [{ name: 'logo.svg' }] }, 'deliverables'],
    [{ files: ['logo.svg'] }, 'deliverables'],
    [{ delivery: { status: 'delivered', items: [] } }, 'delivery'],
    [{ delivery: { status: 'failed', items: [{ id: 'file' }] } }, 'delivery'],
    [{ deliveryStatus: 'completed' }, 'deliveryStatus'],
    [{ downloadCount: 1 }, 'download'],
    [{ downloads: 2 }, 'download'],
    [{ activatedAt: '2026-10-24T00:00:00.000Z' }, 'activated'],
    [{ activated: true }, 'activated'],
  ];
  for (const [record, signal] of cases) {
    const decision = gate.assessRefund(record);
    assert.strictEqual(decision.allowed, false, JSON.stringify(record));
    assert.strictEqual(decision.reason, 'deliverable_already_issued');
    assert.ok(decision.signals.includes(signal), decision.signals.join(','));
  }
});

check('a failed delivery with no file stays refundable', () => {
  const decision = gate.assessRefund({ status: 'paid', delivery: { status: 'failed', items: [] }, downloadCount: 0 });
  assert.strictEqual(decision.allowed, true);
});

check('a voluntary refund of an issued order is refused and a provider clawback revokes access', () => {
  const used = { license: { key: 'lic_1' }, status: 'paid' };
  const voluntary = gate.decideRevoke(used, {});
  assert.strictEqual(voluntary.action, 'refuse');
  const unnamed = gate.decideRevoke(used, null);
  assert.strictEqual(unnamed.action, 'refuse');
  const paypal = gate.decideRevoke(used, { provider: 'paypal', providerRef: 'cap_1', reason: 'PAYMENT.CAPTURE.REFUNDED' });
  assert.strictEqual(paypal.action, 'revoke_access');
  assert.deepStrictEqual(paypal.decision.signals, ['license']);
  const fresh = gate.decideRevoke({ status: 'paid' }, {});
  assert.strictEqual(fresh.action, 'refund');
});

check('the admin refund and the provider revoke both consult the gate', () => {
  const site = read('src/index.js');
  const refundAt = site.indexOf("urlPath === '/api/admin/commerce/refund'");
  const block = site.slice(refundAt, refundAt + 1600);
  assert.ok(block.includes("require('./commerce/refund-consumption-gate')"));
  assert.ok(block.includes('assessRefund'));
  assert.ok(block.indexOf('assessRefund') < block.indexOf("receipt.status = 'refunded'"));
  const commerce = read('src/site/sovereign-commerce.js');
  assert.ok(commerce.includes('decideRevoke'));
  assert.ok(commerce.indexOf("verdict.action === 'refuse'") < commerce.indexOf("order.status = 'refunded'"));
});

check('exception claims are allowed after issue within 14 days, duplicate always', () => {
  const deliveredAt = '2026-12-01T00:00:00.000Z';
  const within = '2026-12-10T00:00:00.000Z';
  const after = '2026-12-20T00:00:00.000Z';
  for (const reason of ['not_delivered', 'material_mismatch', 'wrong_product']) {
    const ok = gate.assessRefund({ deliveredAt }, { reason, claimedAt: within });
    assert.strictEqual(ok.allowed, true, reason);
    assert.strictEqual(ok.reason, reason);
    assert.strictEqual(ok.revokeAccess, false);
    const late = gate.assessRefund({ deliveredAt }, { reason, claimedAt: after });
    assert.strictEqual(late.allowed, false, reason);
    assert.strictEqual(late.reason, 'claim_window_expired');
  }
  const dup = gate.assessRefund({ deliveredAt, license: { key: 'lic_1' } }, { reason: 'duplicate_charge', claimedAt: after });
  assert.strictEqual(dup.allowed, true);
  assert.strictEqual(dup.reason, 'duplicate_charge');
  const remorse = gate.assessRefund({ deliveredAt }, { reason: 'change_of_mind', claimedAt: within });
  assert.strictEqual(remorse.allowed, false);
  assert.strictEqual(remorse.reason, 'deliverable_already_issued');
  const verdict = gate.decideRevoke({ deliveredAt }, { provider: 'paypal', providerRef: 'cap_2', claimReason: 'material_mismatch', claimedAt: within });
  assert.strictEqual(verdict.action, 'refund');
  assert.strictEqual(verdict.revokeAccess, false);
});

check('no public surface still says the refund closes on issue', () => {
  const surfaces = [
    'src/seo/merchant-offer.js',
    'src/commerce/refund-consumption-gate.js',
    'src/commerce/money-catalog.js',
    'src/commerce/enterprise-proposal-pack.js',
    'src/frontier-engine.js',
    'src/site/v2/shell.js',
    'src/site/v2/discover-trust-os.js',
    'src/site/v2/authority-desk.js',
    'src/site/template.js',
    'src/index.js',
    'backend/modules/growth-engine.js',
    'backend/modules/world-standard/proof-of-outcome-protocol.js',
    'client/src/pages/Terms.jsx',
  ];
  const banned = /refund (closes|is closed) once|refund closes when|closed once the file is issued|crypto payments are non-refundable|refunds are not available after activation/i;
  for (const rel of surfaces) {
    assert.ok(!banned.test(read(rel)), rel + ' still carries the old refund copy');
  }
});

check('the public guarantee offers fix-or-refund, not a no-questions refund after use', () => {
  const guarantee = frontier.refundGuarantee();
  const text = JSON.stringify(guarantee);
  assert.ok(Array.isArray(guarantee.rules) && guarantee.rules.length >= 4);
  assert.ok(guarantee.signature);
  assert.ok(guarantee.hash);
  assert.ok(!/no questions asked/i.test(text));
  assert.ok(!/money-back/i.test(text));
  assert.ok(!/auto-issued/i.test(text));
  assert.ok(/fix it or refund in full within 14 days/i.test(text));
  assert.ok(/duplicate charges are always refunded/i.test(text));
  assert.ok(/change-of-mind after a conforming delivery is not refunded/i.test(text));
  assert.ok(/not reversed/i.test(guarantee.selfExecution));
});

console.log('✅ refund-consumption-gate: ' + passed + ' tests passed');
