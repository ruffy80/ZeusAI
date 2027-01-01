'use strict';

/**
 * VIRAL-LOOP/1.0 (WP-155) — ARP/1.0 wired into the delivery surfaces.
 *
 * Verifies, deterministically and hermetically:
 *   - the ONE referral block renders on the FULFIL/1.0 verdict email
 *     and on the order_receipt / delivery_artifact templates when a
 *     code is passed, and is absent-but-harmless when none is (the
 *     email is then identical in shape to the pre-viral-loop one);
 *   - minting is fail-soft: a throwing or empty referral dep never
 *     blocks the verdict email;
 *   - the referral engine mints-or-reuses one stable code per buyer;
 *   - the witness POF card and single-proof rendering carry the
 *     "Check your own site free" CTA, and the POF verifyDocs JSON
 *     carries the next-step free-scan link;
 *   - the audit page's share intents and "Run Live Scan Now" CTA
 *     carry ?ref=<code> when a code is in the page context and are
 *     unchanged when none is;
 *   - the companion card carries the share/referral element;
 *   - the 20% referral claim is registered in PROMISE/1.0 against
 *     referral-engine-real.js#getOrCreateCode.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DFY_WATCHER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'viral-loop-fulfil-'));
process.env.REFERRAL_DB_FILE = path.join(
  fs.mkdtempSync(path.join(os.tmpdir(), 'viral-loop-ref-')), 'referrals.sqlite');

const CODE = 'ZEUS-TEST1234';
const LINK = 'https://zeusai.pro/?ref=' + CODE;

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log('ok -', name);
}

(async () => {
  const tx = require('../src/commerce/transactional-email');

  await check('order_receipt renders the referral block with a code', () => {
    const out = tx.TEMPLATES.order_receipt({
      orderId: 'ord_vl_1', serviceId: 'instant-ai-fix-pack', priceUSD: 19,
      referralCode: CODE, referralLink: LINK,
    });
    assert.ok(out.text.includes(CODE), 'text carries the code');
    assert.ok(out.text.includes(LINK), 'text carries the share link');
    assert.ok(out.text.includes('earn 20% referral commission'), 'text carries the 20% line');
    assert.ok(out.text.includes('buyer gets 10% off'), 'text carries the truthful ARP terms');
    assert.ok(out.html.includes(CODE), 'html carries the code');
    assert.ok(out.html.includes('referral commission'), 'html carries the block');
  });

  await check('order_receipt without a code renders no referral block', () => {
    const out = tx.TEMPLATES.order_receipt({ orderId: 'ord_vl_2', serviceId: 'instant-ai-fix-pack', priceUSD: 19 });
    assert.ok(out.text.includes('ord_vl_2'), 'receipt still renders');
    assert.ok(!out.text.includes('referral commission'), 'no block in text');
    assert.ok(!out.html.includes('referral commission'), 'no block in html');
  });

  await check('delivery_artifact renders the referral block with a code', () => {
    const out = tx.TEMPLATES.delivery_artifact({
      orderId: 'ord_vl_3', serviceId: 'instant-ai-fix-pack', artifactCount: 5,
      referralCode: CODE, referralLink: LINK,
    });
    assert.ok(out.text.includes(CODE) && out.text.includes(LINK), 'text carries code + link');
    assert.ok(out.html.includes(CODE), 'html carries the code');
  });

  await check('delivery_artifact without a code renders no referral block', () => {
    const out = tx.TEMPLATES.delivery_artifact({ orderId: 'ord_vl_4', artifactCount: 1 });
    assert.ok(out.text.includes('ord_vl_4'), 'delivery still renders');
    assert.ok(!out.text.includes('referral commission'), 'no block in text');
    assert.ok(!out.html.includes('referral commission'), 'no block in html');
  });

  const fulfil = require('../src/commerce/fulfil-acceptance');
  const beforeAudit = {
    host: 'example.com', score: 25, scannedAt: '2026-12-20T00:00:00.000Z',
    checks: [{ id: 'llms_txt_present', pass: false }],
    detectedGaps: [{ id: 'llms_txt_present', issue: 'missing llms.txt' }],
  };
  const closedAudit = {
    host: 'example.com', score: 92, scannedAt: '2026-12-24T00:00:00.000Z',
    checks: [{ id: 'llms_txt_present', pass: true }],
    detectedGaps: [],
  };
  function gateDeps(sent, referralFor) {
    return {
      getAudit: () => closedAudit,
      scan: async () => ({ ok: true, liveScore: 92 }),
      issueDeltaReceipt: () => ({ payload: { receiptId: 'pofd_viral_loop' } }),
      sendMail: async (m) => { sent.push(m); return { ok: true, provider: 'fake' }; },
      referralFor,
    };
  }
  const gateInput = {
    serviceId: 'instant-dfy-fix-growth', orderId: 'FIXTURE-VIRAL-1', domain: 'example.com',
    email: 'buyer@example.com', claimedGaps: ['llms_txt_present'], beforeAudit,
    bundleManifestSha256: 'a'.repeat(64),
  };

  await check('verdict email carries the referral block when a code is minted', async () => {
    const sent = [];
    const rec = await fulfil.runAcceptance(gateInput, {
      deps: gateDeps(sent, () => ({ code: CODE, link: LINK })),
    });
    assert.equal(rec.verdict, 'PASS');
    assert.equal(rec.referralCode, CODE, 'record carries the code');
    assert.equal(sent.length, 1);
    assert.ok(sent[0].text.includes(CODE), 'email carries the code');
    assert.ok(sent[0].text.includes(LINK), 'email carries the share link');
    assert.ok(sent[0].text.includes('20% referral commission'), 'email carries the 20% line');
  });

  await check('verdict email sends without the block when minting returns nothing', async () => {
    const sent = [];
    const rec = await fulfil.runAcceptance(
      Object.assign({}, gateInput, { orderId: 'FIXTURE-VIRAL-2' }),
      { deps: gateDeps(sent, () => null) });
    assert.equal(rec.clientNotified, true, 'email still sent');
    assert.equal(sent.length, 1);
    assert.ok(!sent[0].text.includes('referral commission'), 'no block rendered');
  });

  await check('verdict email sends when the referral dep throws (fail-soft)', async () => {
    const sent = [];
    const rec = await fulfil.runAcceptance(
      Object.assign({}, gateInput, { orderId: 'FIXTURE-VIRAL-3' }),
      { deps: gateDeps(sent, () => { throw new Error('mint_down'); }) });
    assert.equal(rec.clientNotified, true, 'email still sent');
    assert.equal(sent.length, 1);
    assert.ok(sent[0].text.includes('Verdict: PASS'), 'verdict email intact');
  });

  await check('referral engine mints-or-reuses one stable code per buyer', () => {
    const eng = require('../src/commerce/referral-engine-real');
    const a = eng.getOrCreateCode('buyer@example.com');
    const b = eng.getOrCreateCode('buyer@example.com');
    assert.ok(a && a.code && a.code.startsWith('ZEUS-'), 'code minted');
    assert.equal(a.code, b.code, 'same buyer -> same code (reused)');
    assert.equal(a.payout_pct, eng.DEFAULT_PAYOUT_PCT, 'payout pct is the engine constant');
    assert.equal(eng.DEFAULT_PAYOUT_PCT, 20, 'ARP commission is 20%');
    assert.equal(eng.DEFAULT_DISCOUNT_PCT, 10, 'ARP buyer discount is 10%');
  });

  const witnessRender = require('../modules/witness/render');

  await check('witness POF card carries the free-scan CTA', () => {
    const html = witnessRender.renderHTML([]);
    assert.ok(html.includes('Check Your Own Site Free'), 'CTA label present');
    assert.ok(html.includes('href="/tools/ai-readiness-audit"'), 'CTA links the free scan entry');
  });

  await check('witness single-proof rendering carries the free-scan CTA', () => {
    const html = witnessRender.renderOne({
      id: 'wtest_viral_1', signature: 'c2ln', signed_at: '2027-01-01T00:00:00.000Z', pubkey: 'pk',
      payload: { type: 'business_score', domain: 'example.com', score_total: 90 },
    });
    assert.ok(html.includes('Check Your Own Site Free'), 'CTA label present');
    assert.ok(html.includes('href="/tools/ai-readiness-audit"'), 'CTA links the free scan entry');
  });

  await check('POF verifyDocs JSON carries the next-step free-scan link', () => {
    const docs = require('../src/commerce/proof-of-fix').verifyDocs();
    assert.ok(docs.nextStep, 'nextStep present');
    assert.equal(docs.nextStep.url, 'https://zeusai.pro/tools/ai-readiness-audit');
    assert.ok(/free/i.test(docs.nextStep.label), 'label says free');
  });

  const zaic = require('../src/site/ai-certification-and-xray');

  await check('share strip carries ?ref= on every share intent when a code is set', () => {
    const html = zaic.renderViralShareStripHtml({ host: 'example.com', score: 82, passedCount: 10, checksTotal: 12, pageType: 'audit', ref: CODE });
    assert.ok(html.includes('%3Fref%3D' + CODE), 'encoded target URL carries the ref');
    assert.ok(!html.includes('ref%3DZEUS-OTHER'), 'no foreign code leaks in');
  });

  await check('share strip is unchanged when no code is set', () => {
    const html = zaic.renderViralShareStripHtml({ host: 'example.com', score: 82, passedCount: 10, checksTotal: 12, pageType: 'audit' });
    assert.ok(html.length > 0, 'strip renders');
    assert.ok(!html.includes('ref%3D'), 'no ref parameter anywhere');
  });

  const hub = require('../src/site/revenue-tools-hub');
  const sampleAudit = {
    host: 'example.com', url: 'https://example.com', score: 82, passedCount: 10, checksTotal: 12,
    scannedAt: '2027-01-01T00:00:00.000Z', stale: false, detectedGaps: [], checks: [],
  };

  await check('audit page: Run Live Scan Now CTA preserves ?ref=', () => {
    const out = hub.renderPublicAuditReportHtml('unscanned-viral.test', null, '', { ref: CODE });
    assert.ok(out && out.html.includes('href="/tools/ai-readiness-audit?ref=' + CODE + '"'), 'CTA carries the code');
    const plain = hub.renderPublicAuditReportHtml('unscanned-viral.test', null, '');
    assert.ok(plain.html.includes('href="/tools/ai-readiness-audit"'), 'CTA unchanged without a code');
    assert.ok(!plain.html.includes('ai-readiness-audit?ref='), 'no ref invented');
  });

  await check('audit page: share intents carry ?ref= when a code is in context', () => {
    const out = hub.renderPublicAuditReportHtml('example.com', sampleAudit, '', { ref: CODE });
    assert.ok(out && out.html.includes('%3Fref%3D' + CODE), 'share intents carry the code');
    const plain = hub.renderPublicAuditReportHtml('example.com', sampleAudit, '');
    assert.ok(plain && !plain.html.includes('%3Fref%3D'), 'no ref without a code in context');
  });

  await check('companion card carries the share/referral element', () => {
    const companion = require('../src/commerce/client-companion');
    const deps = {
      getAudit: () => null,
      getAuditHistory: () => [],
      listDfyEnrollments: () => [],
      listMonitorEnrollments: () => [],
      listAcceptance: () => [],
      catalogById: () => null,
      signalUrlFor: () => null,
    };
    const ctx = companion.buildContext({ domain: 'example.com' }, deps);
    assert.ok(ctx, 'context builds');
    assert.ok(ctx.share, 'share section present');
    assert.equal(ctx.share.reportUrl, 'https://zeusai.pro/audit/example.com', 'share-this-report link');
    assert.equal(ctx.card.share.reportUrl, ctx.share.reportUrl, 'card carries the report link');
    assert.equal(ctx.card.share.referralUrl, 'https://zeusai.pro/referral', 'card carries the referral mint link');
    assert.ok(ctx.card.share.terms && ctx.card.share.terms.includes('20%'), 'card carries the truthful ARP terms');
  });

  await check('the 20% referral claim is registered in PROMISE/1.0 against the engine', () => {
    const registry = require('../src/commerce/promissory-claims');
    const hits = registry.scanCopy('Share and earn 20% referral commission on referred orders.');
    assert.ok(hits.some((h) => h.claim === 'referral_commission'), 'claim pattern detects the copy');
    const covered = registry.claimsFor('instant-ai-fix-pack');
    assert.ok(covered.referral_commission, 'claim covered for a shelf SKU');
    assert.equal(covered.referral_commission.backing.module, 'src/commerce/referral-engine-real.js');
    assert.equal(covered.referral_commission.backing.symbol, 'getOrCreateCode');
    const engineText = fs.readFileSync(path.join(__dirname, '..', 'src/commerce/referral-engine-real.js'), 'utf8');
    assert.ok(engineText.includes('getOrCreateCode'), 'backing symbol exists in the engine');
  });

  console.log('\nviral-loop: ' + passed + ' checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
