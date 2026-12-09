'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const aode = require('../backend/modules/autonomous-organic-distribution');
const acre = require('../backend/modules/abandoned-checkout-recovery');
const flagship = require('../src/site/flagship-funnel-page');
const toolsHub = require('../src/site/revenue-tools-hub');
const commerce = require('../src/site/sovereign-commerce');

test('AODE/1.0 v2 distributes /flagship, Smithery manifest, llms-full.txt & multi-engine IndexNow', async () => {
  const urls = aode.collectDistributionUrls();
  assert.ok(urls.some((u) => u.endsWith('/flagship')));
  assert.ok(urls.some((u) => u.endsWith('/.well-known/smithery.json')));
  assert.ok(urls.some((u) => u.endsWith('/llms-full.txt')));
  assert.ok(urls.some((u) => u.endsWith('/tools/ai-readiness-audit')));

  const sm = aode.buildSmitheryManifest();
  assert.equal(sm.name, 'zeusai-sovereign-mcp');
  assert.ok(sm.mcpEndpoint.endsWith('/api/mcp'));
  assert.ok(!/stripe/i.test(JSON.stringify(sm)), 'Smithery manifest must not mention Stripe');

  const calledUrls = [];
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const res = await aode.pushIndexNow({
      fetchImpl: async (url) => {
        calledUrls.push(url);
        return { status: 200 };
      },
    });
    assert.equal(res.ok, true);
    assert.equal(calledUrls.length, 3, 'Expected fan-out to global, Bing/ChatGPT, and Yandex IndexNow');
    assert.ok(calledUrls.some((u) => u.includes('bing.com/indexnow')));
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test('/flagship renders Top 3 interactive conversion funnel with CSP nonce, Trusted Types & zero Stripe', () => {
  const html = flagship.renderFlagshipHtml('nonceFlag123');
  assert.ok(html.includes('nonce="nonceFlag123"'));
  assert.ok(html.includes('trustedTypes.createPolicy'));
  assert.ok(html.includes('business-profile-verification'));
  assert.ok(html.includes('flAuditForm'));
  assert.ok(html.includes('data-fl-bundle="btc"'));
  assert.ok(html.includes('data-mcp-demo="immunity"'));
  assert.ok(html.includes('flPartnerForm'));
  assert.ok(html.includes('$79'), 'Witness API must match canonical $79 price');
  assert.ok(!/stripe/i.test(html), '/flagship must focus exclusively on active BTC, PayPal, and NOWPayments rails');

  // Parse EVERY inline executable <script> block to guarantee zero browser SyntaxError
  const scriptRe = /<script(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  let count = 0;
  while ((m = scriptRe.exec(html)) !== null) {
    count += 1;
    // eslint-disable-next-line no-new-func
    new Function(m[1]);
  }
  assert.ok(count >= 2, 'Expected live-inspect + flagship inline scripts');
});

test('/tools/ai-readiness-audit includes Competitor AI-Readiness Duel, live badge snippets, Partner Kit & CSP nonce', () => {
  const html = toolsHub.renderToolPageHtml('ai-readiness-audit', 'nonceTool99');
  assert.ok(html.includes('toolCompetitorUrl'));
  assert.ok(html.includes('partnerMintForm'));
  assert.ok(html.includes('nonce="nonceTool99"'));
  assert.ok(html.includes('business-profile-verification'));
  const unnoncedScripts = html.match(/<script(?![^>]*nonce=)/g);
  assert.equal(unnoncedScripts, null, 'Every <script> tag on /tools/ai-readiness-audit must carry the CSP nonce');
});

test('SSCR/1.0 + ACRE/1.0 v2 provide Zero-SMTP Sovereign Cart Recovery, Offline Recovery Pass & Browser Beacon', () => {
  const b1 = acre.recordBrowserRecoveryBeacon({ event: 'shown', orderId: 'ord_test_1', serviceId: 'instant-website-audit' });
  const b2 = acre.recordBrowserRecoveryBeacon({ event: 'resume_click', orderId: 'ord_test_1', serviceId: 'instant-website-audit' });
  const b3 = acre.recordBrowserRecoveryBeacon({ event: 'paid_open', orderId: 'ord_test_1', serviceId: 'instant-website-audit' });
  assert.equal(b1.ok, true);
  assert.equal(b2.ok, true);
  assert.equal(b3.ok, true);
  const st = acre.getStatus();
  assert.equal(st.zeroSmtpActive, true);
  assert.ok(st.metrics.zeroSmtpBrowser.shown >= 1);
  assert.ok(st.metrics.zeroSmtpBrowser.resumeClicks >= 1);
  assert.ok(st.metrics.zeroSmtpBrowser.paidOpens >= 1);

  const invoiceHtml = commerce.checkoutHtml({
    orderId: 'ord_sscr_demo',
    serviceId: 'unicorn:ai-cfo-agent',
    serviceName: 'Autonomous AI CFO',
    subtotal_fiat: 359.1,
    currency: 'USD',
    amount_btc: 0.00707,
    amount_sats: 707000,
    receive_address: 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e',
    bip21: 'bitcoin:bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e?amount=0.00707',
    access_token: 'tok_demo_123',
    expires_at_ms: Date.now() + 3600000,
    status: 'pending',
  }, { nonce: 'nonceInv1' });
  assert.ok(invoiceHtml.includes('id="saveOfflinePassBtn"'));
  assert.ok(invoiceHtml.includes('id="notifyPaidBtn"'));
  assert.ok(invoiceHtml.includes('zeus_sscr_order_v1'));

  const clientSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'client.js'), 'utf8');
  assert.ok(clientSrc.includes('bootSovereignRecoveryBar'));
  assert.ok(clientSrc.includes('/api/recovery/beacon'));
});
