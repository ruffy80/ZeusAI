'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const seo = require('../src/seo/sitemap-helpers');
const shell = require('../src/site/v2/shell');
const authority = require('../src/site/v2/authority-desk');
const geo = require('../src/site/v2/geo-desk');
const zaic = require('../src/site/ai-certification-and-xray');
const hub = require('../src/site/revenue-tools-hub');
const academyPage = require('../src/site/academy-page');
const sov = require('../src/site/sovereign-extensions');
const worldIndexPage = require('../src/site/world-index-page');

test('GSIG/1.0: Zero noindex doorway leaks across ALL 5 XML sitemaps + /sitemap-index.xml + Disallow /*?lang=', async () => {
  const health = seo.getSitemapHealthReport('https://zeusai.pro');
  assert.equal(health.ok, true);
  assert.equal(health.protocol, 'GSIG/1.0');
  assert.equal(health.noindexLeaks, 0, 'Zero noindex URLs may appear in any XML sitemap');

  const authXml = authority.urlsetXml('https://zeusai.pro');
  assert.ok(!authXml.includes('/best-ai-tool-for/'));
  assert.ok(!authXml.includes('-alternative</loc>'));
  assert.ok(!authXml.includes('-vs-zeus-ai</loc>'));

  const geoXml = geo.urlsetXml('https://zeusai.pro');
  assert.ok(!geoXml.includes('/ai-readiness-score</loc>'));
  assert.ok(!geoXml.includes('/benchmarks</loc>'));
  assert.ok(!geoXml.includes('/testimonials</loc>'));
  assert.ok(!geoXml.includes('/case-studies</loc>'));
  assert.ok(geoXml.includes('/what-is-zeus-ai</loc>'));

  const robots = seo.robotsTxt('https://zeusai.pro');
  assert.ok(robots.includes('Disallow: /*?lang='), 'robots.txt must stop ?lang= duplicate crawl waste');
  assert.ok(robots.includes('Sitemap: https://zeusai.pro/sitemap-index.xml'));

  // Serve /sitemap-index.xml & /api/seo/sitemap-health
  const call = async (url) => {
    let status = 0;
    let body = '';
    const res = { writeHead: (c) => { status = c; }, end: (b) => { body = String(b || ''); }, setHeader: () => {} };
    const handled = await sov.handle({ url, method: 'GET', headers: {} }, res, {});
    return { handled, status, body };
  };
  const idx = await call('/sitemap-index.xml');
  assert.equal(idx.handled, true);
  assert.equal(idx.status, 200);
  assert.ok(idx.body.includes('<sitemapindex'));
  assert.ok(idx.body.includes('https://zeusai.pro/sitemap-tools.xml'));

  const hRes = await call('/api/seo/sitemap-health');
  assert.equal(hRes.handled, true);
  assert.equal(hRes.status, 200);
  assert.equal(JSON.parse(hRes.body).noindexLeaks, 0);
});

test('GSC Internal PageRank & Merchant Listing Brand Fix: Footer links viral tools + Pricing cards include Brand & MPN', () => {
  const homeHtml = shell.getHtml('/', { nonce: 'nHome1040' });
  for (const href of [
    '/tools/ai-readiness-audit',
    '/index/ai-readiness',
    '/academy',
    '/install/mcp',
    '/tools/llms-txt-generator',
    '/tools/llm-cost-calculator',
    '/flagship',
    '/sitemap-index.xml',
  ]) {
    assert.ok(homeHtml.includes(`href="${href}"`), `Global footer must pass internal PageRank to ${href}`);
  }

  const pricingHtml = shell.getHtml('/pricing', { nonce: 'nPrice1040' });
  assert.ok(pricingHtml.includes('itemprop="brand"'), 'Pricing Product cards must declare Brand microdata');
  assert.ok(pricingHtml.includes('itemprop="mpn"'), 'Pricing Product cards must declare MPN microdata');
});

test('600-Page Rich JSON-LD: /cert/:host, /audit/:host & /academy emit valid BreadcrumbList, FAQPage & Course schemas', () => {
  const sample = { host: 'openai.com', score: 83, passedCount: 10, checksTotal: 12, checks: [], scannedAt: '2026-12-16T00:00:00Z' };

  const certHtml = zaic.renderCertificateHtml('openai.com', sample, 'nCert1040');
  assert.ok(certHtml.includes('"@type":"BreadcrumbList"'));
  assert.ok(certHtml.includes('"@type":"FAQPage"'));
  assert.ok(certHtml.includes('"@type":"WebPage"'));

  const audScanned = hub.renderPublicAuditReportHtml('openai.com', sample, 'nAud1040');
  assert.ok(audScanned.html.includes('content="index, follow"'));
  assert.ok(audScanned.html.includes('"@type":"BreadcrumbList"'));
  assert.ok(audScanned.html.includes('"@type":"FAQPage"'));

  const audUnscanned = hub.renderPublicAuditReportHtml('unscanned-example.test', null, 'nAudUn1040');
  assert.ok(audUnscanned.html.includes('content="noindex, follow"'), 'Unscanned /audit/:host must stay noindex');

  const acadHtml = academyPage.renderAcademyPageHtml('nAcad1040');
  assert.ok(acadHtml.includes('"@type":"EducationalOrganization"'));
  assert.ok(acadHtml.includes('"@type":"Course"'));
  assert.ok(acadHtml.includes('"@type":"BreadcrumbList"'));
  assert.ok(acadHtml.includes('"@type":"FAQPage"'));
  assert.ok(acadHtml.includes('https://www.facebook.com/zeusaiunicorn'));
});

test('GSC Dataset structured data: World Index Dataset has typed Organization creator + license', () => {
  const html = worldIndexPage.renderWorldIndexHtml('nGscDataset');
  assert.ok(html.includes('"@type":"Dataset"'), 'World Index page must carry a Dataset block');
  assert.ok(html.includes('"creator":{"@type":"Organization"'), 'Dataset creator must be a typed Organization object, not a bare @id reference');
  assert.ok(!html.includes('"creator":{"@id"'), 'Dataset creator must not be a bare @id reference');
  assert.ok(html.includes('"license":"https://creativecommons.org/licenses/by/4.0/"'), 'Dataset must carry the CC-BY-4.0 license URL');
  assert.ok(html.includes('"publisher":{"@type":"Organization"'), 'WebPage publisher must be a typed Organization object');
});

test('World Index meta description count is derived from the live tracked-domain count', () => {
  const html = worldIndexPage.renderWorldIndexHtml('nMetaCount');
  const meta = html.match(/<meta name="description" content="See how (\d+)\+ top global websites/);
  assert.ok(meta, 'meta description must carry a tracked-domain count');
  assert.ok(!html.includes('529+ top global websites'), 'stale hardcoded 529+ count must not return');
  const hero = html.match(/tracking <b>(\d+)\+ world websites<\/b>/);
  assert.ok(hero, 'hero must carry the tracked-domain count');
  assert.equal(meta[1], hero[1], 'meta description count must equal the hero tracked-domain count');
});

test('GSC structured data: no bare @id publisher objects on cert, audit, academy or tool pages', () => {
  const sample = { host: 'openai.com', score: 83, passedCount: 10, checksTotal: 12, checks: [], scannedAt: '2026-12-16T00:00:00Z' };
  const pages = {
    cert: zaic.renderCertificateHtml('openai.com', sample, 'nCertPub'),
    audit: hub.renderPublicAuditReportHtml('openai.com', sample, 'nAudPub').html,
    academy: academyPage.renderAcademyPageHtml('nAcadPub'),
    tool: hub.renderToolPageHtml('ai-readiness-audit', 'nToolPub'),
  };
  for (const [label, html] of Object.entries(pages)) {
    assert.ok(html.includes('"publisher":{"@type":"Organization"'), `${label} page publisher must be a typed Organization object`);
    assert.ok(!html.includes('"publisher":{"@id"'), `${label} page publisher must not be a bare @id reference`);
  }
});
