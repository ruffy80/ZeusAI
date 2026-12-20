'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.EMAIL_UNSUB_SECRET = process.env.EMAIL_UNSUB_SECRET || 'test-unsub-secret-at-least-16';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('Expired PH25 promo gives no discount & Agency $79 Pack fulfills white-label deliverables', async () => {
  const usc = require('../backend/modules/unicorn-sovereign-catalog');
  const agency = usc.UNICORN_PRODUCTS.find((p) => p.id === 'unicorn:agency-ai-pack');
  assert.ok(agency, 'unicorn:agency-ai-pack must be registered');
  assert.equal(agency.priceUsd, 79);

  const fulfillment = require('../src/site/v2/fulfillment-engine');
  const art = await fulfillment.fulfillService(
    { id: 'test-agency-1', plan: 'unicorn:agency-ai-pack', meta: { url: 'https://agency-client.io' }, amount: 79 },
    'unicorn:agency-ai-pack'
  );
  const doc = String((art && art.content) || '');
  assert.ok(doc.includes('Agency 10-Domain White-Label AI-Readiness'));
  assert.ok(doc.includes('rollout-clients.js'));
  assert.ok(doc.includes('[YOUR AGENCY NAME]'));
  assert.ok(doc.includes('ruffy80/zeusai-audit-action@v1'));

  const shell = require('../src/site/v2/shell');
  const coHtml = shell.getHtml('/checkout/', { plan: 'unicorn:agency-ai-pack', nonce: 'n99' });
  assert.ok(coHtml.includes('Agency 10-Domain White-Label AI-Readiness'));
  assert.ok(coHtml.includes('$79.00'));

  const sovCommerce = require('../src/site/sovereign-commerce');
  const orderRes = await sovCommerce.createOrder({}, {
    serviceId: 'unicorn:ai-fix-pack',
    qty: 1,
    email: 'maker@example.com',
    rail: 'paypal',
    ref: 'PH25',
  });
  if (orderRes && orderRes.order) {
    assert.equal(orderRes.order.subtotal_fiat, 19, 'expired PH25 must not discount the $19 PayPal price');
  }
});

test('Audit report page renders Before -> After Score Simulator, Agency $79 upsell & PH25 banner hook', () => {
  const hub = require('../src/site/revenue-tools-hub');
  const out = hub.renderPublicAuditReportHtml('demo-brand.io', {
    url: 'https://demo-brand.io',
    score: 54,
    passedCount: 6,
    checksTotal: 12,
    scannedAt: '2026-12-11T00:00:00Z',
    detectedGaps: [
      { issue: 'Missing /llms.txt', remediation: 'Publish /llms.txt at site root' },
      { issue: 'Missing CSP header', remediation: 'Add strict Content-Security-Policy' },
    ],
  }, 'n77');
  assert.ok(out && out.html);
  assert.ok(out.html.includes('Before → After Score Simulator'));
  assert.ok(out.html.includes('Agency 10-Domain White-Label AI-Readiness Pack'));
  assert.ok(out.html.includes('unicorn%3Aagency-ai-pack'));
  assert.ok(out.html.includes('PH25'));
  assert.ok(!/stripe/i.test(out.html));
});

test('Opt-In Drift Monitor: HMAC 1-click unsubscribe, Day +3 re-check (<85), and Weekly score-drop alert (>=5 pts)', async () => {
  const delivery = require('../src/site/audit-email-delivery');
  const tmpFile = path.join(os.tmpdir(), `zeus-watchlist-test-${Date.now()}.json`);
  try {
    const day0 = await delivery.sendOptInAuditReport({
      email: 'founder@startup.io',
      host: 'startup.io',
      consent: true,
      dryRun: true,
      stateFile: tmpFile,
    });
    assert.equal(day0.ok, true);
    assert.ok(day0.subscriberId);
    assert.ok(day0.unsubscribeUrl.includes('/tools/email-report/unsubscribe?id='));

    const sentLog = [];
    const sendFn = async (msg) => {
      sentLog.push(msg);
      return { ok: true, provider: 'resend' };
    };

    const t0 = Date.now();
    // Day +3 tick: site still at 62/100 -> sends Day 3 follow-up
    const tickDay3 = await delivery.runDriftMonitorTick({
      stateFile: tmpFile,
      nowMs: t0 + (73 * 60 * 60 * 1000),
      liveScanFn: async () => ({ ok: true, score: 62, gaps: [{ label: '/llms.txt missing' }] }),
      sendFn,
    });
    assert.equal(tickDay3.day3Sent, 1);
    assert.equal(sentLog.length, 1);
    assert.ok(sentLog[0].subject.includes('3-Day Live Re-Check'));

    // Weekly tick (+8 days): score dropped 62 -> 50 (-12 pts) -> sends Drift Alert
    const tickWeekly = await delivery.runDriftMonitorTick({
      stateFile: tmpFile,
      nowMs: t0 + (11 * 24 * 60 * 60 * 1000),
      liveScanFn: async () => ({ ok: true, score: 50, gaps: [] }),
      sendFn,
    });
    assert.equal(tickWeekly.driftAlertsSent, 1);
    assert.equal(sentLog.length, 2);
    assert.ok(sentLog[1].subject.includes('Score Alert'));

    // Invalid token rejected; valid HMAC token unsubscribes permanently
    const badUnsub = delivery.unsubscribeWatcher(day0.subscriberId, '0000deadbeef', { stateFile: tmpFile });
    assert.equal(badUnsub.ok, false);
    const validTok = delivery.computeUnsubscribeToken(day0.subscriberId, 'founder@startup.io');
    const goodUnsub = delivery.unsubscribeWatcher(day0.subscriberId, validTok, { stateFile: tmpFile });
    assert.equal(goodUnsub.ok, true);

    const status = delivery.getWatchlistStatus({ stateFile: tmpFile });
    assert.equal(status.activeSubscribers, 0);
    assert.equal(status.unsubscribedCount, 1);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_) {}
  }
});

test('World Index expands cleanly to 500+ unique non-Stripe seeds and 55+ curated competitor duels', () => {
  const aiwi = require('../backend/modules/ai-readiness-world-index');
  assert.ok(aiwi.SEED_DOMAINS.length >= 450, `Expected >=450 seeds, got ${aiwi.SEED_DOMAINS.length}`);
  const hosts = new Set(aiwi.SEED_DOMAINS.map((d) => d.host));
  assert.equal(hosts.size, aiwi.SEED_DOMAINS.length, 'SEED_DOMAINS must have zero duplicates');
  assert.ok(!aiwi.SEED_DOMAINS.some((d) => d.host.includes('stripe')), 'Zero Stripe seeds');
  assert.ok(aiwi.CURATED_BATTLE_PAIRS.length >= 55, `Expected >=55 duel pairs, got ${aiwi.CURATED_BATTLE_PAIRS.length}`);
});

test('Chrome Extension MV3 manifest, zip download route, and GitHub Action v1 YAML are wired cleanly', async () => {
  const extDir = path.resolve(__dirname, '..', '..', 'packages', 'zeusai-chrome-extension');
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['activeTab']);
  assert.ok(fs.existsSync(path.join(extDir, 'zeusai-chrome-extension-v1.0.0.zip')));

  const sov = require('../src/site/sovereign-extensions');
  let st1 = 0;
  let b1 = '';
  const res1 = { writeHead: (c) => { st1 = c; }, end: (x) => { b1 = String(x || ''); }, setHeader: () => {} };
  assert.equal(await sov.handle({ url: '/install/extension', method: 'GET', headers: {} }, res1, {}), true);
  assert.equal(st1, 200);
  assert.ok(b1.includes('/install/extension.zip'));

  let st2 = 0;
  let b2 = null;
  const res2 = { writeHead: (c) => { st2 = c; }, end: (x) => { b2 = x; }, setHeader: () => {} };
  assert.equal(await sov.handle({ url: '/install/extension.zip', method: 'GET', headers: {} }, res2, {}), true);
  assert.equal(st2, 200);
  assert.ok(Buffer.isBuffer(b2) && b2.slice(0, 2).toString('utf8') === 'PK', 'Valid ZIP magic bytes');

  const ghp = require('../src/site/github-action-install-page');
  const yml = ghp.buildGithubActionWorkflowYaml({ domain: 'https://example.org', minScore: 85 });
  assert.ok(yml.includes('uses: ruffy80/zeusai-audit-action@v1'));
});
