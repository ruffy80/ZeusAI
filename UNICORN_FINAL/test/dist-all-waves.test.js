'use strict';

/**
 * dist-all-waves.test.js — Verifies Waves 1, 2, 3 + DIST-INNOV/1.0:
 *   - Wave 1: POF-GALLERY/1.0 (honest empty state, verified Ed25519 grouping,
 *             static 0-JS SVG badge, IndexNow URL inventory)
 *   - Wave 2: SIGNAL-ROUTER/1.0 (HTTPS primary-source routing + RSS 2.0 XML) &
 *             atlas-autoloop-tick.js (WP-164 + WP-162 + SIGNAL-ROUTER + DA-QUEUE)
 *   - Wave 3: SKU-SURFACE/1.0 (all 87 SKUs + localized HTML + /sitemap-skus.xml)
 *             & COMP-MIRROR/1.0 (measured diff + CN PIPL guard)
 *   - DIST-INNOV/1.0: Agent-Procurement Card, Reverse-RFP triage, 0-JS Scan Diff SVG
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const pofGallery = require('../src/commerce/pof-gallery');
const signalRouter = require('../backend/lib/signal-trigger-router');
const autoloop = require('../scripts/atlas-autoloop-tick');
const skuSurfaces = require('../src/commerce/sku-surfaces');
const compMirror = require('../src/commerce/competitor-mirror');
const distInnov = require('../src/commerce/dist-innovations');
const atlas = require('../src/commerce/service-client-atlas');

console.log('DIST-ALL-WAVES (Wave 1 + Wave 2 + Wave 3 + DIST-INNOV/1.0)');

check('Wave 1: POF-GALLERY renders honest empty state and accepts only verified receipts', () => {
  const empty = pofGallery.buildGalleryJson([]);
  assert.strictEqual(empty.ok, true);
  assert.strictEqual(empty.verifiedCount, 0);
  assert.strictEqual(empty.gapClassCount, 0);
  const emptyHtml = pofGallery.renderGalleryHtml([]);
  assert.ok(emptyHtml.includes('No signed Proof-of-Fix receipts'));
  assert.ok(!emptyHtml.includes('innerHTML'));

  // Fake POF verifier stub to test accepted vs rejected paths hermetically
  const fakePof = {
    verifyReceipt: (r) => (r && r._valid ? { ok: true } : { ok: false }),
  };
  const gallery = pofGallery.buildGalleryJson([
    { _valid: false, payload: { domain: 'fake.test', gapId: 'llms_txt_present' } },
    {
      _valid: true,
      payload: {
        jti: 'pof_1',
        domain: 'real.example',
        gapId: 'wcag_missing_img_alt',
        beforeHash: 'aaaa111122223333',
        afterHash: 'bbbb444455556666',
        rescanScore: 95,
        issuedAt: '2027-01-01T12:00:00Z',
      },
    },
  ], { pof: fakePof });
  assert.strictEqual(gallery.verifiedCount, 1);
  assert.strictEqual(gallery.rejectedCount, 1);
  assert.strictEqual(gallery.gapClasses[0].matchedServiceId, 'instant-eaa-wcag-fix-kit');

  const unverifiedSvg = pofGallery.renderPofBadgeSvg({ verified: false, gapId: 'wcag_missing_img_alt' });
  assert.ok(unverifiedSvg.includes('UNVERIFIED'));
  const verifiedSvg = pofGallery.renderPofBadgeSvg({ verified: true, gapId: 'wcag_missing_img_alt', issuedAt: '2027-01-01T00:00:00Z' });
  assert.ok(verifiedSvg.includes('VERIFIED wcag_missing_img_alt'));
  assert.ok(!verifiedSvg.includes('<script'));

  const snippets = pofGallery.buildBadgeSnippets({ gapId: 'llms_txt_present', refCode: 'ARP_TEST1' });
  assert.ok(snippets.targetUrl.includes('ref=ARP_TEST1'));

  const urls = pofGallery.collectIndexNowUrls();
  assert.ok(urls.length >= 90, 'includes base discovery URLs + all 87 SKU intent surfaces');
  assert.ok(urls.some((u) => u.endsWith('/.well-known/agent-procurement.json')));
  assert.ok(urls.some((u) => u.endsWith('/services/fit/instant-eaa-wcag-fix-kit')));
});

check('Wave 2: SIGNAL-ROUTER drops non-HTTPS/stale items and routes real signals to exact SKUs + RSS', () => {
  const nowMs = Date.parse('2027-01-01T12:00:00Z');
  const feed = signalRouter.routeSignalsToServices([
    { id: 'bad-http', title: 'EAA update', sourceUrl: 'http://insecure.example/x', publishedAt: '2027-01-01T10:00:00Z' },
    { id: 'old-sig', title: 'EAA old', sourceUrl: 'https://eur-lex.europa.eu/old', publishedAt: '2025-01-01T10:00:00Z' },
    { id: 'eaa-de', title: 'BFSG EAA HTML accessibility update', summary: 'missing alt text guidance', sourceUrl: 'https://eur-lex.europa.eu/new', publishedAt: '2027-01-01T10:00:00Z' },
    { id: 'mcp-1', title: 'MCP tool manifest safety spec', summary: 'agentic manifest validation', sourceUrl: 'https://modelcontextprotocol.io/spec', publishedAt: '2027-01-01T11:00:00Z' },
  ], { nowMs });

  assert.strictEqual(feed.routedCount, 2);
  assert.strictEqual(feed.droppedCount, 2);
  assert.strictEqual(feed.items[0].matchedServiceId, 'instant-eaa-wcag-fix-kit');
  assert.strictEqual(feed.items[0].geo, 'EU');
  assert.strictEqual(feed.items[1].matchedServiceId, 'instant-ai-skill-safety-kit');

  const rss = signalRouter.renderSignalRssXml(feed, { nowMs });
  assert.ok(rss.includes('<rss version="2.0">'));
  assert.ok(rss.includes('instant-eaa-wcag-fix-kit'));
  assert.ok(!rss.includes('insecure.example'));
});

check('Wave 2: atlas-autoloop-tick runs end-to-end safely in dry-run', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoloop-'));
  try {
    const out = autoloop.runAutoloop({
      now: '2027-01-06T12:00:00Z',
      dryRun: true,
      dataDir: tmpDir,
      ledgerEvents: [],
      experiments: [],
      actionRows: [],
      packItems: [],
      signals: [
        { id: 's1', title: 'EU EAA accessibility notice', sourceUrl: 'https://eur-lex.europa.eu/eaa', publishedAt: '2027-01-05T12:00:00Z' },
      ],
    });
    assert.strictEqual(out.ok, true);
    assert.strictEqual(out.coverageOk, true);
    assert.strictEqual(out.skuCount, 87);
    assert.strictEqual(out.rankedPlanCount, 87);
    assert.strictEqual(out.routedSignalCount, 1);
    assert.ok(out.indexNowUrlCount >= 90);
    assert.strictEqual(out.queue.executed, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

check('Wave 3: SKU-SURFACE renders all 87 SKUs with live prices and separate /sitemap-skus.xml', () => {
  const roSurface = skuSurfaces.buildSkuSurface('instant-eaa-wcag-fix-kit', { lang: 'ro' });
  assert.ok(roSurface);
  assert.strictEqual(roSurface.lang, 'ro');
  const html = skuSurfaces.renderSkuSurfaceHtml(roSurface);
  assert.ok(html.includes('Pagină dedicată pe problemă reală'));
  assert.ok(html.includes('/checkout/?plan=instant-eaa-wcag-fix-kit'));
  assert.ok(!html.includes('application/json'));
  assert.ok(!html.includes('returnMethod'));

  const missing = skuSurfaces.buildSkuSurface('does-not-exist');
  assert.strictEqual(missing, null);

  const xml = skuSurfaces.buildSkuSitemapXml({ nowMs: Date.parse('2027-01-01T12:00:00Z') });
  assert.ok(xml.includes('<urlset'));
  assert.strictEqual((xml.match(/<url>/g) || []).length, 87);
});

check('Wave 3: COMP-MIRROR computes real gap deltas and respects CN PIPL block', () => {
  const res = compMirror.compareMeasuredAudits({
    clientDomain: 'winner.example',
    competitorDomain: 'rival.example',
    clientOpenFindings: ['security_hsts'],
    competitorOpenFindings: ['llms_txt_present', 'wcag_missing_img_alt'],
    competitorGeo: 'DE',
  });
  assert.strictEqual(res.ok, true);
  assert.deepStrictEqual(res.clientAdvantage, ['llms_txt_present', 'wcag_missing_img_alt']);
  assert.deepStrictEqual(res.clientOpportunities, ['security_hsts']);
  assert.strictEqual(res.clientUpgradeMatches[0].serviceId, 'instant-ai-fix-pack');
  assert.ok(res.clientUpgradeMatches.some((m) => m.serviceId === 'instant-security-headers-pqc-kit'));
  assert.strictEqual(res.competitorProspecting.eligible, true);

  const cnRes = compMirror.compareMeasuredAudits({
    clientDomain: 'winner.example',
    competitorDomain: 'cn-rival.example',
    clientOpenFindings: [],
    competitorOpenFindings: ['llms_txt_present'],
    competitorGeo: 'CN',
  });
  assert.strictEqual(cnRes.competitorProspecting.eligible, false);
  assert.strictEqual(cnRes.competitorProspecting.reason, 'cn_pipl_no_cold_outreach');
  assert.strictEqual(cnRes.competitorProspecting.matchedOffers.length, 0);
});

check('DIST-INNOV/1.0: Agent-Procurement Card, Reverse-RFP triage, and 0-JS Scan Diff SVG', () => {
  // A. Agent-Procurement Card
  const card = distInnov.buildAgentProcurementCard();
  assert.strictEqual(card.ok, true);
  assert.strictEqual(card.sku_count, atlas.ATLAS_ROWS.length);
  assert.strictEqual(card.sku_count, 87);
  assert.ok(Array.isArray(card.problem_index.llms_txt_present));
  assert.strictEqual(card.merchant.btc_discount_pct, 10);
  assert.strictEqual(card.merchant.digital_delivery_fee_usd, 0);

  // B. Reverse-RFP Spec Card
  const fitRfp = distInnov.triageRfpSpec({ text: 'Need an SEO audit and llms.txt setup for our Shopify store' });
  assert.strictEqual(fitRfp.verdict, 'FIT');
  assert.ok(fitRfp.matches.length >= 1);
  assert.ok(fitRfp.replyFrame.includes('free scan'));

  const excludedRfp = distInnov.triageRfpSpec({ text: 'Looking for paid mentions, fake reviews, and a signed VPAT certificate' });
  assert.ok(excludedRfp.exclusions.some((e) => e.code === 'paid_mentions_or_fake_proof'));
  assert.ok(excludedRfp.exclusions.some((e) => e.code === 'manual_legal_vpat_certification'));

  const emptyRfp = distInnov.triageRfpSpec({ text: '' });
  assert.strictEqual(emptyRfp.ok, false);

  // C. Zero-JS Scan Diff SVG
  const improved = distInnov.renderScanDiffBadgeSvg({ host: 'demo.example', beforeGaps: 6, afterGaps: 1 });
  assert.ok(improved.includes('6 → 1 gaps (5 fixed)'));
  assert.ok(!improved.includes('<script'));

  const pending = distInnov.renderScanDiffBadgeSvg({ host: 'demo.example', beforeGaps: 4 });
  assert.ok(pending.includes('pending rescan'));

  const worse = distInnov.renderScanDiffBadgeSvg({ host: 'demo.example', beforeGaps: 2, afterGaps: 5 });
  assert.ok(worse.includes('(+3 open)'));
});

check('src/index.js exposes all Wave 1-3 and DIST-INNOV/1.0 routes', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  for (const needle of [
    "app.get('/api/proof-gallery'",
    "app.get('/proof-gallery'",
    "app.get('/api/pof/badge.svg'",
    "app.get('/api/sku-surface/:serviceId'",
    "app.get('/services/fit/:serviceId'",
    "app.get('/sitemap-skus.xml'",
    "'/api/dist/signal-feed'",
    "'/feeds/dist-radar.xml'",
    "app.get('/.well-known/agent-procurement.json'",
    "app.get('/api/dist/rfp-match'",
    "app.get('/api/dist/diff-badge.svg'",
    "app.get('/api/dist/competitor-mirror'",
  ]) {
    assert.ok(src.includes(needle), `missing route: ${needle}`);
  }
});

console.log(`✅ dist-all-waves: ${passed} tests passed`);
