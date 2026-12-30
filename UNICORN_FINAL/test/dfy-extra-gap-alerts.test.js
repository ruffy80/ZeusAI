'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-dfy-extra-'));
process.env.DFY_WATCHER_DIR = tmp;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const dfy = require('../src/commerce/dfy-automation');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('DFYWATCH notifies buyer of extra discovered gap right inside the verification receipt email with live price', async () => {
    const sent = [];
    const enr = dfy.enroll({
      serviceId: 'instant-dfy-fix-starter',
      orderId: 'ord_extra_1',
      domain: 'extra.example',
      email: 'buyer@extra.example',
      baselineGaps: ['llms_txt_present'],
    });
    assert.ok(enr);
    // Simulate original baseline already recorded so runDue executes verification branch.
    const state = dfy._loadState();
    const rec = state.enrollments.find((e) => e.enrollmentId === enr.enrollmentId);
    rec.baselineScore = 90;
    rec.baselineAt = '2026-12-29T10:00:00Z';
    rec.baselineGaps = ['llms_txt_present'];
    const statePath = path.join(tmp, 'enrollments.json');
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');

    const curAudit = { domain: 'extra.example', score: 82, detectedGaps: [{ id: 'security_headers' }] };
    const results = await dfy.runDue({
      force: true,
      nowMs: Date.parse('2026-12-30T12:00:00Z'),
      deps: {
        getAudit: () => curAudit,
        scan: async () => ({ ok: true, ...curAudit }),
        issueReceipt: ({ gapId }) => ({ payload: { jti: 'pof_' + gapId } }),
        sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
        shelf,
      },
    });

    assert.strictEqual(results.length, 1);
    const r = results[0];
    assert.deepStrictEqual(r.flips, ['llms_txt_present']);
    assert.deepStrictEqual(r.remainingGaps, []);
    assert.deepStrictEqual(r.newlyDiscoveredGaps, ['security_headers']);
    assert.ok(r.upsellRemediation);
    assert.strictEqual(r.upsellRemediation.sku, 'instant-security-headers-pqc-kit');
    assert.strictEqual(r.upsellRemediation.listPriceUsd, 99);
    assert.strictEqual(r.upsellRemediation.btcPriceUsd, 89.1);
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].subject, 'ZeusAI DFY — all fixes verified + 1 additional issue(s) found for extra.example');
    assert.ok(sent[0].text.includes('Signed Proof-of-Fix receipts: pof_llms_txt_present'));
    assert.ok(sent[0].text.includes('ALERT: 1 NEW issue(s) detected on extra.example: security_headers'));
    assert.ok(sent[0].text.includes('$99.00 list (Bitcoin -10%: $89.10)'));
    assert.ok(sent[0].text.includes('AUTOINSTALL/1.0'));
  });

  await check('DFYWATCH sends NO upsell when all paid fixes close cleanly with zero extra gaps', async () => {
    const sent = [];
    const enr = dfy.enroll({
      serviceId: 'instant-dfy-fix-starter',
      orderId: 'ord_clean_2',
      domain: 'cleanfix.example',
      email: 'buyer@cleanfix.example',
      baselineGaps: ['llms_txt_present'],
    });
    const state = dfy._loadState();
    const rec = state.enrollments.find((e) => e.enrollmentId === enr.enrollmentId);
    rec.baselineScore = 90;
    rec.baselineAt = '2026-12-29T10:00:00Z';
    rec.baselineGaps = ['llms_txt_present'];
    fs.writeFileSync(path.join(tmp, 'enrollments.json'), JSON.stringify(state, null, 2), 'utf8');

    const curAudit = { domain: 'cleanfix.example', score: 100, detectedGaps: [] };
    const results = await dfy.runDue({
      force: true,
      nowMs: Date.parse('2026-12-30T13:00:00Z'),
      deps: {
        getAudit: () => curAudit,
        scan: async () => ({ ok: true, ...curAudit }),
        issueReceipt: ({ gapId }) => ({ payload: { jti: 'pof_' + gapId } }),
        sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
        shelf,
      },
    });
    const r = results.find((x) => x.domain === 'cleanfix.example');
    assert.ok(r);
    assert.strictEqual(r.upsellRemediation, null);
    assert.deepStrictEqual(r.newlyDiscoveredGaps, []);
    assert.strictEqual(sent[0].subject, 'ZeusAI DFY — all fixes verified for cleanfix.example');
    assert.ok(!sent[0].text.includes('Cheapest sufficient automated solution'));
  });

  await check('DFYWATCH sends exactly one deduplicated extra-gap alert when no baseline flip happened yet', async () => {
    const sent = [];
    const enr = dfy.enroll({
      serviceId: 'instant-dfy-fix-starter',
      orderId: 'ord_dedup_3',
      domain: 'dedup.example',
      email: 'buyer@dedup.example',
      baselineGaps: ['llms_txt_present'],
    });
    const state = dfy._loadState();
    const rec = state.enrollments.find((e) => e.enrollmentId === enr.enrollmentId);
    rec.baselineScore = 85;
    rec.baselineAt = '2026-12-29T10:00:00Z';
    rec.baselineGaps = ['llms_txt_present'];
    fs.writeFileSync(path.join(tmp, 'enrollments.json'), JSON.stringify(state, null, 2), 'utf8');

    const curAudit = { domain: 'dedup.example', score: 70, detectedGaps: [{ id: 'llms_txt_present' }, { id: 'security_headers' }] };
    const runOnce = () => dfy.runDue({
      force: true,
      nowMs: Date.parse('2026-12-30T14:00:00Z'),
      deps: {
        getAudit: () => curAudit,
        scan: async () => ({ ok: true, ...curAudit }),
        issueReceipt: () => null,
        sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
        shelf,
      },
    });
    await runOnce();
    assert.strictEqual(sent.length, 1);
    assert.match(sent[0].subject, /^ZeusAI alert: 1 additional issue\(s\) found — dedup\.example$/);

    await runOnce();
    assert.strictEqual(sent.length, 1, 'second identical scan must NOT re-send duplicate extra-gap email');
  });

  console.log(`✅ dfy-extra-gap-alerts: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
