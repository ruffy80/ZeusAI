'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-rgl-'));
process.env.DFY_WATCHER_DIR = tmp;
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

const rgl = require('../src/commerce/retention-growth-loop');
const dfy = require('../src/commerce/dfy-automation');
const shelf = require('../src/commerce/public-shelf').publicShelf();

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zero timers/handles on plain import', () => {
    const modPath = path.resolve(__dirname, '../src/commerce/retention-growth-loop.js');
    const out = execFileSync(process.execPath, ['-e', `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('buildVerifiedRetentionBlock attaches live $49/mo Monitor, XSS-safe badge, referral code, FIX-DIFF-SHARE/1.0, DEPLOY-GUARD-LINK/1.0 & SELF-HEAL-WORTH/1.0', () => {
    const block = rgl.buildVerifiedRetentionBlock({
      domain: 'acme.example',
      email: 'buyer@acme.example',
      baselineScore: 76,
      rescanScore: 100,
      verifiedFlips: ['llms_txt_present', 'security_headers'],
      receiptIds: ['pof_abc123'],
      shelf,
      getOrCreateCode: () => ({ code: 'zeus_test20', discount_pct: 10, payout_pct: 20 }),
    });
    assert.ok(block);
    assert.strictEqual(block.protocol, 'RGL/1.0');
    assert.strictEqual(block.monitor.sku, 'instant-website-audit-monitor');
    assert.strictEqual(block.monitor.listPriceUsd, 49);
    assert.strictEqual(block.monitor.btcPriceUsd, 44.1);
    assert.strictEqual(block.badge.passportUrl, 'https://zeusai.pro/audit/acme.example');
    assert.ok(block.badge.html.includes('Verified by ZeusAI · 100/100 · acme.example'));
    assert.strictEqual(block.referral.code, 'zeus_test20');
    assert.strictEqual(block.referral.referralUrl, 'https://zeusai.pro/?ref=zeus_test20');
    assert.ok(block.referral.termsNote.includes('manual BTC payout'));
    assert.ok(block.shareCard);
    assert.strictEqual(block.shareCard.deltaPts, 24);
    assert.ok(block.shareCard.postText.includes('76 -> 100/100, +24 pts'));
    assert.ok(block.shareCard.postText.includes('pof_abc123'));
    assert.ok(block.deployGuard.curlCmd.includes('https://acme.example'));
    assert.ok(block.worth.monthsCoveredByOneDfy > 5);
    assert.ok(!/world[- ]first/i.test(block.text));
    assert.ok(block.text.includes('do not guarantee AI citations'));
  });

  await check('FIX-DIFF-SHARE/1.0 refuses to emit share cards when score did not improve or flips are empty', () => {
    assert.strictEqual(rgl.buildFixDiffShareCard({
      domain: 'acme.example', baselineScore: 90, rescanScore: 90, verifiedFlips: ['llms_txt_present'],
    }), null);
    assert.strictEqual(rgl.buildFixDiffShareCard({
      domain: 'acme.example', baselineScore: 90, rescanScore: 80, verifiedFlips: ['llms_txt_present'],
    }), null);
    assert.strictEqual(rgl.buildFixDiffShareCard({
      domain: 'acme.example', baselineScore: 70, rescanScore: 95, verifiedFlips: [],
    }), null);
    // Receipt object normalization (CAPWATCH rec.receipts stores { gapId, jti, verifyUrl }).
    const card = rgl.buildFixDiffShareCard({
      domain: 'acme.example',
      baselineScore: 70,
      rescanScore: 95,
      verifiedFlips: ['llms_txt_present'],
      receiptIds: [{ gapId: 'llms_txt_present', jti: 'pof_obj_99' }],
    });
    assert.ok(card && card.postText.includes('pof_obj_99') && !card.postText.includes('[object Object]'));
    // XSS escaping check.
    assert.strictEqual(rgl.escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  });

  await check('DFYWATCH attaches RGL/1.0 strictly once when all baseline fixes verify closed (and never on incomplete orders)', async () => {
    const sent = [];
    const enrPartial = dfy.enroll({
      serviceId: 'instant-dfy-fix-starter',
      orderId: 'ord_rgl_partial',
      domain: 'partial.example',
      email: 'buyer@partial.example',
      baselineGaps: ['llms_txt_present', 'security_headers'],
    });
    const enrDone = dfy.enroll({
      serviceId: 'instant-dfy-fix-starter',
      orderId: 'ord_rgl_done',
      domain: 'done.example',
      email: 'buyer@done.example',
      baselineGaps: ['llms_txt_present'],
    });
    const state = dfy._loadState();
    for (const [id, score, gaps] of [
      [enrPartial.enrollmentId, 70, ['llms_txt_present', 'security_headers']],
      [enrDone.enrollmentId, 82, ['llms_txt_present']],
    ]) {
      const rec = state.enrollments.find((e) => e.enrollmentId === id);
      rec.baselineScore = score;
      rec.baselineAt = '2026-12-29T10:00:00Z';
      rec.baselineGaps = gaps;
    }
    fs.writeFileSync(path.join(tmp, 'enrollments.json'), JSON.stringify(state, null, 2), 'utf8');

    const results = await dfy.runDue({
      force: true,
      nowMs: Date.parse('2026-12-30T15:00:00Z'),
      deps: {
        getAudit: (d) => (d === 'partial.example'
          ? { domain: d, score: 80, detectedGaps: [{ id: 'security_headers' }] }
          : { domain: d, score: 100, detectedGaps: [] }),
        scan: async (d) => (d === 'partial.example'
          ? { ok: true, domain: d, score: 80, detectedGaps: [{ id: 'security_headers' }] }
          : { ok: true, domain: d, score: 100, detectedGaps: [] }),
        issueReceipt: ({ gapId }) => ({ payload: { jti: 'pof_' + gapId } }),
        sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
        shelf,
        getOrCreateCode: () => ({ code: 'zeus_happy20', discount_pct: 10, payout_pct: 20 }),
      },
    });

    const partialRun = results.find((r) => r.domain === 'partial.example');
    const doneRun = results.find((r) => r.domain === 'done.example');
    assert.strictEqual(partialRun.retentionLoopAttached, false);
    assert.strictEqual(doneRun.retentionLoopAttached, true);

    const partialMail = sent.find((m) => m.subject.includes('partial.example'));
    const doneMail = sent.find((m) => m.subject.includes('done.example'));
    assert.ok(!partialMail.text.includes('RGL/1.0'));
    assert.ok(doneMail.text.includes('RGL/1.0'));
    assert.ok(doneMail.text.includes('zeus_happy20'));
    assert.ok(doneMail.text.includes('82 -> 100/100, +18 pts'));
    assert.ok(doneMail.text.includes('$49.00/mo (Bitcoin -10%: $44.10/mo)'));

    const persisted = dfy._loadState().enrollments.find((e) => e.enrollmentId === enrDone.enrollmentId);
    assert.ok(persisted.retentionBlockSentAt, 'retentionBlockSentAt stamped so RGL/1.0 never repeats');
  });

  console.log(`✅ retention-growth-loop: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
