'use strict';

/**
 * Content Autopilot service (CAPWATCH/1.0, WP-074) — hermetic test.
 * Verifies the whole customer chain on real code paths:
 * catalog ($149/mo buyable SKU) -> order receipt -> enrollment with the
 * baseline from the persisted audit -> pages generated from the
 * customer's MEASURED gaps and passed through the number-traced quality
 * gate -> deploy bundle (files + deploy.sh + manifest, token never at
 * rest in plaintext) -> delivery document -> install signal (401/404
 * negatives) -> targeted re-scan with live page verification -> signed
 * hash-chained provenance per page + Proof-of-Fix receipts for measured
 * flips -> cycle report email -> monthly cycle rollover. Negatives: a
 * page that is not live earns no provenance and no verified status.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.CONTENT_AUTOPILOT_SERVICE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'capwatch-'));

// Hermetic ACME stub: enrollment baselines come from the persisted audit
// store, stubbed here with fixture audits (same pattern as DFYWATCH).
const persistedAudits = {};
const Module = require('module');
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/autonomous-client-magnet$/.test(String(request))) {
    return {
      getPersistedAudit: (d) => persistedAudits[d] || null,
      runProofBeforePayTeaser: async () => ({ ok: true }),
    };
  }
  return origLoad.apply(this, arguments);
};

const capwatch = require('../src/commerce/content-autopilot-service');
const shelf = require('../src/commerce/public-shelf');
const moneyServices = require('../src/commerce/money-services');

function checks(failedIds) {
  const all = [
    ['title_present', 'Page title present'], ['meta_description', 'Meta description present'],
    ['single_h1', 'Exactly one H1 heading'], ['og_social_cards', 'Open Graph social cards'],
    ['llms_txt_present', 'llms.txt published'], ['robots_txt_ai_crawlers', 'robots.txt allows AI crawlers'],
    ['sitemap_present', 'Sitemap published'], ['structured_jsonld', 'Schema.org JSON-LD present'],
    ['canonical_present', 'Canonical URL declared'], ['security_csp', 'Content-Security-Policy header'],
    ['security_hsts', 'HSTS header'], ['http_200', 'Homepage returns HTTP 200'],
  ];
  return all.map(([id, label]) => ({ id, label, pass: !failedIds.includes(id), fix: 'Fix ' + label }));
}

const GAP_TEXT = {
  llms_txt_present: { issue: 'missing llms.txt', remediation: 'Publish an llms.txt AI content index at the site root.' },
  structured_jsonld: { issue: 'missing Schema.org JSON-LD', remediation: 'Add Organization and WebSite JSON-LD to the homepage.' },
  canonical_present: { issue: 'missing canonical URL', remediation: 'Declare a canonical link element on the homepage.' },
};

function fixtureAudit(host, failedIds, score) {
  return {
    host, url: 'https://' + host + '/', title: 'Fixture Bakery',
    score, scannedAt: '2026-12-20T00:00:00.000Z',
    checks: checks(failedIds),
    detectedGaps: failedIds.map((id) => ({ id, issue: GAP_TEXT[id].issue, remediation: GAP_TEXT[id].remediation })),
    engines: [
      { id: 'chatgpt', name: 'ChatGPT Search', bot: 'GPTBot', status: 'degraded', summary: 'No structured data found' },
      { id: 'perplexity', name: 'Perplexity', bot: 'PerplexityBot', status: 'degraded', summary: 'No llms.txt found' },
    ],
    hasSitemap: true, hasLlmsTxt: !failedIds.includes('llms_txt_present'), hasJsonLd: !failedIds.includes('structured_jsonld'),
  };
}

const baselineAudit = fixtureAudit('fixture.example', ['llms_txt_present', 'structured_jsonld', 'canonical_present'], 58);
const afterAudit = fixtureAudit('fixture.example', [], 100);
persistedAudits['fixture.example'] = baselineAudit;
persistedAudits['other.example'] = fixtureAudit('other.example', ['llms_txt_present', 'structured_jsonld', 'canonical_present'], 58);

(async () => {
  // --- Catalog: the SKU is real, $149/mo and buyable -------------------
  const card = shelf.byId('instant-content-autopilot');
  assert.ok(card, 'shelf card exists');
  assert.strictEqual(card.priceUsd, 149);
  assert.strictEqual(card.billing, 'monthly');
  assert.strictEqual(card.buyable, true);
  assert.strictEqual(card.ctaHref, '/checkout/?plan=instant-content-autopilot');
  assert.strictEqual(moneyServices.familyOf('instant-content-autopilot'), 'content-autopilot');
  assert.strictEqual(moneyServices.CONTENT_AUTOPILOT_TIERS['instant-content-autopilot'].priceUSD, 149);

  // --- Page generation from the customer's measured gaps --------------
  const built = capwatch.buildPages(baselineAudit, { siteName: 'Fixture Bakery' });
  assert.deepStrictEqual(built.pages.map((p) => p.path), ['llms.txt', 'ai-profile.html', 'ai-faq.html', 'ai-readiness.html']);
  assert.strictEqual(built.held.length, 0, 'no page held: ' + JSON.stringify(built.held));
  for (const page of built.pages) {
    const gate = capwatch.gatePage(page, baselineAudit);
    assert.ok(gate.ok, page.path + ' passes the gate: ' + gate.reasons.join(','));
    assert.ok(page.content.includes(page.marker), page.path + ' carries its marker');
  }
  const llms = built.pages[0];
  assert.ok(llms.content.startsWith('# Fixture Bakery'), 'llms.txt opens with the site name');
  assert.ok(llms.content.includes('58'), 'llms.txt carries the measured score');
  const faq = built.pages.find((p) => p.path === 'ai-faq.html');
  assert.ok(faq.content.includes('"@type": "FAQPage"'), 'FAQ page carries FAQPage JSON-LD');
  assert.ok(faq.content.includes('missing llms.txt'), 'FAQ names a measured gap');

  // --- The gate holds fabricated content ------------------------------
  const tampered = Object.assign({}, faq, {
    content: faq.content.replace('</main>', '<p>We guarantee 500 new visitors and double your revenue.</p></main>'),
  });
  const tamperedGate = capwatch.gatePage(tampered, baselineAudit);
  assert.strictEqual(tamperedGate.ok, false);
  assert.ok(tamperedGate.reasons.some((r) => r.startsWith('banned_claim')), 'banned claim caught');
  assert.ok(tamperedGate.reasons.some((r) => r.startsWith('untraced_number')), 'untraced number caught');

  // --- Enrollment from a paid-order receipt ---------------------------
  const receipt = {
    id: 'FIXTURE-CAP-1',
    buyer: { email: 'buyer@fixture.example' },
    inputs: { domain: 'https://fixture.example', siteName: 'Fixture Bakery', publishRoute: 'bundle' },
  };
  const rec = capwatch.enrollFromReceipt(receipt, 'instant-content-autopilot');
  assert.ok(rec, 'enrollment created');
  assert.strictEqual(rec.status, 'awaiting_install');
  assert.strictEqual(rec.baselineScore, 58, 'baseline from the persisted audit, not the delivery doc');
  assert.deepStrictEqual(rec.baselineGaps, ['llms_txt_present', 'structured_jsonld', 'canonical_present']);
  assert.strictEqual(rec.pages.length, 4);
  assert.ok(rec.bundleId, 'bundle built at enrollment');

  const bundleDir = path.join(capwatch._storeDir(), 'bundles', rec.bundleId);
  const manifest = JSON.parse(fs.readFileSync(path.join(bundleDir, 'manifest.json'), 'utf8'));
  assert.deepStrictEqual(manifest.baselineGaps, rec.baselineGaps);
  for (const f of manifest.files) {
    const content = fs.readFileSync(path.join(bundleDir, f.path), 'utf8');
    assert.strictEqual(crypto.createHash('sha256').update(content, 'utf8').digest('hex'), f.sha256, 'manifest hash matches ' + f.path);
  }
  const signalUrl = capwatch.signalUrlForOrder({ serviceId: 'instant-content-autopilot', orderId: 'FIXTURE-CAP-1', domain: 'fixture.example' });
  const token = new URL(signalUrl).searchParams.get('t');
  assert.ok(token && token.length >= 32, 'signal token issued');
  const deploySh = fs.readFileSync(path.join(bundleDir, 'deploy.sh'), 'utf8');
  assert.ok(deploySh.includes('/cap/installed') && deploySh.includes(token), 'deploy.sh carries the signal call');
  const stateText = fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8');
  assert.ok(!stateText.includes(token), 'plaintext signal token is never persisted');

  // --- Delivery document (money-services) ------------------------------
  const doc = moneyServices.write('instant-content-autopilot',
    ['domain: fixture.example', 'siteName: Fixture Bakery', 'publishRoute: bundle'],
    { id: 'FIXTURE-CAP-1' }, {});
  assert.ok(doc.includes('## Content Autopilot enrollment record'), 'doc has the enrollment record');
  assert.ok(doc.includes('"priceUSD": 149'), 'doc prices the subscription at $149');
  assert.ok(doc.includes('## Your pages this cycle'), 'doc has the pages section');
  assert.ok(doc.includes('# Fixture Bakery'), 'doc ships the llms.txt content');
  assert.ok(doc.includes('## How publishing works (your one step)'), 'doc is honest about the customer step');
  assert.ok(doc.includes(signalUrl), 'doc carries the same signal link as the bundle');

  // --- Signal negatives -------------------------------------------------
  assert.strictEqual(capwatch.signalInstall({ enrollmentId: 'cap_missing', token: 'x' }).status, 404);
  assert.strictEqual(capwatch.signalInstall({ enrollmentId: rec.enrollmentId, token: 'wrong-token' }).status, 401);
  let state = JSON.parse(fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8'));
  assert.strictEqual(state.enrollments[rec.enrollmentId].status, 'awaiting_install', 'a bad signal changes nothing');

  // --- Signal success + targeted verification run -----------------------
  const signalled = capwatch.signalInstall({ enrollmentId: rec.enrollmentId, token });
  assert.strictEqual(signalled.status, 200);
  assert.strictEqual(signalled.body.status, 'watching');

  const mails = [];
  const result = await capwatch.runDue({
    enrollmentId: rec.enrollmentId,
    deps: {
      scan: async () => afterAudit,
      fetchPage: async (url) => {
        const file = path.join(bundleDir, url.split('/').pop());
        if (!fs.existsSync(file)) return { status: 404, text: '' };
        return { status: 200, text: fs.readFileSync(file, 'utf8') };
      },
      sendMail: async (m) => { mails.push(m); return { ok: true }; },
    },
  });
  assert.strictEqual(result.ok, true);
  state = JSON.parse(fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8'));
  const done = state.enrollments[rec.enrollmentId];
  assert.strictEqual(done.status, 'active', 'cycle completes when every page verifies live');
  assert.ok(done.pages.every((p) => p.status === 'verified_live'), 'all pages verified live');
  assert.deepStrictEqual(done.verifiedFlips.slice().sort(), ['canonical_present', 'llms_txt_present', 'structured_jsonld']);
  assert.strictEqual(done.receipts.length, 3, 'one Proof-of-Fix receipt per measured flip');
  assert.ok(mails.some((m) => /Content Autopilot report/.test(m.subject)), 'cycle report emailed');

  const provenance = capwatch.publicProvenance(rec.enrollmentId);
  assert.strictEqual(provenance.provenance.length, 4, 'one provenance record per verified page');
  assert.strictEqual(provenance.chain.ok, true, 'provenance chain verifies');
  assert.ok(provenance.provenance.every((r) => r.domain === 'fixture.example'), 'records are scoped to the customer domain');

  // --- Negative: signal + re-scan on a site where pages are NOT live ----
  const rec2 = capwatch.enrollFromReceipt({
    id: 'FIXTURE-CAP-2',
    buyer: { email: 'buyer@other.example' },
    inputs: { domain: 'other.example' },
  }, 'instant-content-autopilot');
  const token2 = new URL(capwatch.signalUrlForOrder({ serviceId: 'instant-content-autopilot', orderId: 'FIXTURE-CAP-2', domain: 'other.example' })).searchParams.get('t');
  assert.strictEqual(capwatch.signalInstall({ enrollmentId: rec2.enrollmentId, token: token2 }).status, 200);
  await capwatch.runDue({
    enrollmentId: rec2.enrollmentId,
    deps: {
      scan: async () => persistedAudits['other.example'],
      fetchPage: async () => ({ status: 404, text: 'not found' }),
      sendMail: async () => ({ ok: true }),
    },
  });
  state = JSON.parse(fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8'));
  const pending = state.enrollments[rec2.enrollmentId];
  assert.strictEqual(pending.status, 'watching', 'uninstalled pages keep the enrollment watching, never verified');
  assert.ok(pending.pages.every((p) => p.status === 'delivered'), 'no page marked verified without a live fetch');
  assert.strictEqual(capwatch.publicProvenance(rec2.enrollmentId).provenance.length, 0, 'no provenance without live pages');
  assert.strictEqual(pending.receipts.length, 0, 'no receipts without measured flips');

  // --- HTTP signal surface ----------------------------------------------
  const { EventEmitter } = require('events');
  function fakeExchange(method, url, body) {
    return new Promise((resolve) => {
      const req = new EventEmitter();
      req.method = method;
      req.socket = { remoteAddress: '198.51.100.7' };
      const res = {
        statusCode: 0, body: '',
        writeHead(code) { this.statusCode = code; },
        end(chunk) { this.body = chunk || ''; resolve(this); },
      };
      capwatch.handleInstallSignalHttp(req, res, new URL(url, 'https://zeusai.pro'));
      if (method === 'POST') { if (body) req.emit('data', Buffer.from(body)); req.emit('end'); }
    });
  }
  const get404 = await fakeExchange('GET', '/cap/installed?e=cap_missing&t=x');
  assert.strictEqual(get404.statusCode, 404);
  assert.ok(/Signal not accepted/.test(get404.body), 'GET unknown enrollment renders the honest page');
  const post400 = await fakeExchange('POST', '/cap/installed', '{not json');
  assert.strictEqual(post400.statusCode, 400);
  const post404 = await fakeExchange('POST', '/cap/installed', JSON.stringify({ enrollmentId: 'cap_missing', token: 'x' }));
  assert.strictEqual(post404.statusCode, 404);
  assert.strictEqual(JSON.parse(post404.body).error, 'enrollment_not_found');

  // --- Monthly cycle rollover -------------------------------------------
  state = JSON.parse(fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8'));
  state.enrollments[rec.enrollmentId].nextCycleAt = 1;
  fs.writeFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), JSON.stringify(state, null, 2));
  const cycleMails = [];
  await capwatch.runDue({
    enrollmentId: rec.enrollmentId,
    deps: {
      scan: async () => baselineAudit,
      fetchPage: async () => ({ status: 404, text: '' }),
      sendMail: async (m) => { cycleMails.push(m); return { ok: true }; },
      renderDoc: () => 'CYCLE DOC',
    },
  });
  state = JSON.parse(fs.readFileSync(path.join(capwatch._storeDir(), 'enrollments.json'), 'utf8'));
  const rolled = state.enrollments[rec.enrollmentId];
  assert.strictEqual(rolled.cycleIndex, 2, 'cycle rolls over monthly');
  assert.strictEqual(rolled.status, 'awaiting_install', 'new cycle waits for the customer install step');
  assert.strictEqual(rolled.pages.length, 4, 'new cycle regenerates pages from the freshest scan');
  assert.ok(cycleMails.some((m) => m.text.includes('CYCLE DOC')), 'new cycle bundle is emailed');

  // --- Status surface -----------------------------------------------------
  const status = capwatch.status();
  assert.strictEqual(status.ok, true);
  assert.strictEqual(status.priceUsd, 149);
  assert.strictEqual(status.measuresCitations, false);

  console.log('content-autopilot-service.test.js: all assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
