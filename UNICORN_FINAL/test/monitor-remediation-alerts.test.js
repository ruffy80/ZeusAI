'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-mon-rem-'));
process.env.MONITOR_SCHEDULER_DIR = tmp;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const mon = require('../src/commerce/monitor-scheduler');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('new security_headers gap triggers alert email with live $99 kit price, BTC -10%, checkout URL & AUTOINSTALL/1.0', async () => {
    const sent = [];
    mon.enroll({
      serviceId: 'instant-website-audit-monitor',
      orderId: 'ord_rem_1',
      domain: 'shop.example',
      email: 'owner@shop.example',
    });

    const prevAudit = { domain: 'shop.example', score: 100, detectedGaps: [] };
    const curAudit = { domain: 'shop.example', score: 85, detectedGaps: [{ id: 'security_headers' }] };
    let call = 0;
    const results = await mon.runDue({
      force: true,
      nowMs: Date.parse('2026-12-30T12:00:00Z'),
      deps: {
        getAudit: () => { call += 1; return call === 1 ? prevAudit : curAudit; },
        scan: async () => ({ ok: true, ...curAudit }),
        renderReport: () => 'Base drift report',
        issueReceipt: () => null,
        sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
        shelf,
      },
    });

    assert.strictEqual(results.length, 1);
    const r = results[0];
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(r.newGaps, ['security_headers']);
    assert.ok(r.remediation);
    assert.strictEqual(r.remediation.sku, 'instant-security-headers-pqc-kit');
    assert.strictEqual(r.remediation.listPriceUsd, 99);
    assert.strictEqual(r.remediation.btcPriceUsd, 89.1);
    assert.strictEqual(r.remediation.checkoutUrl, 'https://zeusai.pro/checkout/?plan=instant-security-headers-pqc-kit');

    assert.strictEqual(sent.length, 1);
    assert.match(sent[0].subject, /^ZeusAI alert: 1 new issue\(s\) found — shop\.example/);
    assert.ok(sent[0].text.includes('ALERT: 1 NEW issue(s) detected on shop.example: security_headers'));
    assert.ok(sent[0].text.includes('$99.00 list (Bitcoin -10%: $89.10)'));
    assert.ok(sent[0].text.includes('https://zeusai.pro/checkout/?plan=instant-security-headers-pqc-kit'));
    assert.ok(sent[0].text.includes('AUTOINSTALL/1.0'));
    assert.ok(sent[0].text.includes('zero passwords'));
    assert.ok(sent[0].text.includes('do not guarantee AI citations'));
  });

  await check('clean site with 0 gaps sends no upsell quote (remediation: null)', async () => {
    const cleanAlert = mon.buildRemediationAlert({
      domain: 'clean.example',
      curGaps: [],
      newGaps: [],
      shelf,
    });
    assert.strictEqual(cleanAlert, null);
  });

  await check('never emits broken non-existent SKU URLs (falls back to real live publicShelf SKUs)', async () => {
    const alert = mon.buildRemediationAlert({
      domain: 'corp.example',
      curGaps: ['security_headers', 'form_labels', 'form_autocomplete'],
      newGaps: ['form_labels'],
      shelf,
    });
    assert.ok(alert);
    assert.ok(shelf.some((s) => s.id === alert.sku), `SKU ${alert.sku} must exist on publicShelf`);
    assert.strictEqual(alert.sku, 'instant-dfy-fix-starter');
    assert.strictEqual(alert.listPriceUsd, 299);
    assert.strictEqual(alert.btcPriceUsd, 269.1);
    assert.ok(alert.checkoutUrl.includes('/checkout/?plan=instant-dfy-fix-starter'));
    const idxLabels = alert.text.indexOf('form_labels');
    const idxAuto = alert.text.indexOf('form_autocomplete');
    assert.ok(idxLabels < idxAuto, 'topological order preserved (form_labels before form_autocomplete)');
  });

  await check('manual-only issue quotes $0 free manual action without upselling a paid SKU', async () => {
    const alert = mon.buildRemediationAlert({
      domain: 'local.example',
      curGaps: ['gbp_location_consistency'],
      newGaps: ['gbp_location_consistency'],
      shelf,
    });
    assert.ok(alert);
    assert.strictEqual(alert.sku, null);
    assert.strictEqual(alert.listPriceUsd, 0);
    assert.strictEqual(alert.checkoutUrl, null);
    assert.ok(alert.text.includes('manual owner verification only ($0'));
  });

  console.log(`✅ monitor-remediation-alerts: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
