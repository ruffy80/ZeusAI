'use strict';

/**
 * DEEP-SCAN/1.0 (WP-158) — per-page-type deep first scan.
 *
 * Pins: (1) a Beach-Boho-like fixture store yields the new deep gap
 * classes end-to-end (magnet _runDeepScan -> audit record -> companion
 * findingsFromAudit -> EVIDENCE-CATALOG selectOffers) inside the max-3
 * offer cap; (2) each new class maps to its named service in isolation
 * and the informational lang/locale class maps to none; (3) a clean
 * store yields none of the new classes; (4) sampled-page fetch failure
 * (and the dryRun fixture path) degrades to homepage-only behavior
 * without failing the scan. Network is stubbed at the audit-scan
 * fetchPublic seam — the suite is fully deterministic.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ACME_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'deep-scan-acme-'));

const ec = require('../src/commerce/evidence-catalog');
const companion = require('../src/commerce/client-companion');
const promissory = require('../src/commerce/promissory-claims');
const auditScan = require('../src/commerce/audit-scan');
const magnet = require('../backend/modules/autonomous-client-magnet');
const shelf = require('../src/commerce/public-shelf').publicShelf();

const ORIGIN = 'https://beachboho.example';
const HOST = 'beachboho.example.com.au';

// --- Beach-Boho-like fixtures (measured pattern of the 2027-01-01 store) ---
const HOME_HTML = `<!doctype html><html lang="en"><head><title>Beach Boho Jewellery</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Beach Boho"}</script>
</head><body>
<header><img src="/assets/logo.png" alt=""></header>
<main>
<h1><a href="/"><img src="/assets/logo-big.png" alt="Beach Boho"></a></h1>
<h1></h1>
<h2>Enjoy the Beauty of 18k Gold and Silver Waterproof Jewellery</h2>
<img src="/files/hero-banner.jpg" alt="">
<img src="/files/beach-life.jpg" alt="">
<p>Handmade waterproof jewellery in 925 sterling silver, made for the ocean.</p>
</main>
</body></html>`;

const PRODUCT_HTML = `<!doctype html><html lang="en-AU"><head><title>Hoop Earrings</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Two Stars Hoop Earrings","brand":{"@type":"Brand","name":"Beach Boho"},"sku":"BB-1","offers":{"@type":"AggregateOffer","lowPrice":"49","highPrice":"89","priceCurrency":"AUD","availability":"https://schema.org/InStock","offerCount":"3"}}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Two Stars Hoop Earrings","aggregateRating":{"@type":"AggregateRating","ratingValue":"4.9","reviewCount":"31"}}</script>
</head><body><main>
<h1>Two Stars - Waterproof Silver and Gold Piercings</h1>
<p>Waterproof cubic zirconia back piercings in silver and gold.</p>
<img src="/files/hoops.jpg" alt="Waterproof hoop earrings on a model">
</main></body></html>`;

const COLLECTION_HTML = `<!doctype html><html lang="en-AU"><head><title>925 Earrings</title></head><body><main>
<h1>Collection: 925 Earrings</h1>
<div class="filters">Filter by metal</div>
<ul class="product-grid">
<li><a href="/products/hoop-earrings">Hoop Earrings</a></li>
<li><a href="/products/stud-earrings">Stud Earrings</a></li>
</ul>
</main></body></html>`;

const CONTENT_HTML = `<!doctype html><html lang="en-AU"><head><title>Care Guide</title></head><body><main>
<h1>Waterproof Jewellery Care Guide</h1>
<p>Swim, shower and surf in your pieces. Rinse with fresh water after the ocean and pat dry.</p>
</main></body></html>`;

const SITEMAP_INDEX = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<sitemap><loc>${ORIGIN}/sitemap_products_1.xml</loc></sitemap>
</sitemapindex>`;

const SITEMAP_CHILD = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${ORIGIN}/</loc></url>
<url><loc>${ORIGIN}/collections/925-earrings</loc></url>
<url><loc>${ORIGIN}/collections/waterproof</loc></url>
<url><loc>${ORIGIN}/products/hoop-earrings</loc></url>
<url><loc>${ORIGIN}/products/stud-earrings</loc></url>
<url><loc>${ORIGIN}/pages/care-guide</loc></url>
</urlset>`;

const LLMS_STUB = `# Beach Boho
> Agent integration for the store platform.
- [Refund Policy](${ORIGIN}/policies/refund-policy)
- [Privacy Policy](${ORIGIN}/policies/privacy-policy)
- [Sitemap](${ORIGIN}/sitemap.xml)
`;

// --- Clean-store fixtures ---
const CLEAN_PRODUCT_HTML = `<!doctype html><html lang="en-AU"><head><title>Clean Hoops</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Clean Hoops","offers":{"@type":"Offer","price":"25","priceCurrency":"AUD","availability":"https://schema.org/InStock"},"aggregateRating":{"@type":"AggregateRating","ratingValue":"5","reviewCount":"2"}}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home"}]}</script>
</head><body><main>
<h1>Clean Waterproof Hoop Earrings</h1>
<p>${'Factual product copy about materials, sizing, care and shipping. '.repeat(12)}</p>
<img src="/files/clean-hoops.jpg" alt="Clean waterproof hoop earrings">
<details><summary>Can I swim in them?</summary><p>Yes — rinse after salt water.</p></details>
</main></body></html>`;

const CLEAN_COLLECTION_HTML = `<!doctype html><html lang="en-AU"><head><title>Clean Collection</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home"}]}</script>
</head><body><main>
<h1>925 Sterling Silver Earrings</h1>
<p>${'Our 925 sterling silver earring range is waterproof, tarnish resistant and handmade in Perth. '.repeat(4)}</p>
<ul class="product-grid"><li><a href="/products/clean-hoops">Clean Hoops</a></li></ul>
<details><summary>Do they tarnish?</summary><p>No, they are waterproof coated.</p></details>
</main></body></html>`;

const CLEAN_HOME_HTML = `<!doctype html><html lang="en-AU"><head><title>Clean Store</title></head><body><main>
<h1>Waterproof 925 Sterling Silver Jewellery</h1>
<img src="/files/storefront.jpg" alt="Storefront display of waterproof jewellery">
<p>${'Handmade waterproof jewellery. '.repeat(20)}</p>
</main></body></html>`;

const LLMS_FULL = `# Clean Store
## Collections
- [925 Earrings](${ORIGIN}/collections/925-earrings)
- [Waterproof](${ORIGIN}/collections/waterproof)
## Products
- [Hoop Earrings](${ORIGIN}/products/hoop-earrings)
`;

const NEW_CLASSES = [
  'schema_product_split', 'schema_breadcrumb_missing', 'schema_product_incomplete',
  'llms_stub_no_product_links', 'h1_no_text_bearing', 'faq_absent',
  'collection_description_empty', 'wcag_empty_alt_content_image', 'lang_locale_mismatch',
];

function stubFetch(map, failAll) {
  const original = auditScan.fetchPublic;
  auditScan.fetchPublic = async (url) => {
    if (failAll) return { ok: false, reason: 'stub_network_down' };
    const body = map[String(url)];
    if (body == null) return { ok: false, reason: 'stub_404', status: 404 };
    return { ok: true, status: 200, headers: {}, body };
  };
  return () => { auditScan.fetchPublic = original; };
}

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('sitemap substrate: parse, index detection, page-type classification, bounded sample', () => {
    assert.strictEqual(ec.isSitemapIndex(SITEMAP_INDEX), true);
    assert.strictEqual(ec.isSitemapIndex(SITEMAP_CHILD), false);
    const urls = ec.parseSitemapUrls(SITEMAP_CHILD);
    assert.strictEqual(urls.length, 6);
    assert.strictEqual(ec.classifyPageType(`${ORIGIN}/products/hoop-earrings`), 'product');
    assert.strictEqual(ec.classifyPageType(`${ORIGIN}/collections/925-earrings`), 'collection');
    assert.strictEqual(ec.classifyPageType(`${ORIGIN}/pages/care-guide`), 'content');
    assert.strictEqual(ec.classifyPageType(`${ORIGIN}/`), 'home');
    const sample = ec.selectDeepScanSample(urls, { origin: ORIGIN });
    assert.deepStrictEqual(sample.map((s) => s.pageType), ['home', 'collection', 'collection', 'product', 'product', 'content']);
    assert.ok(sample.length <= 7, 'sample never exceeds homepage + 6 fetches');
    assert.deepStrictEqual(ec.parseSitemapUrls('not xml at all'), []);
  });

  await check('Beach-Boho-like store: deep scan yields the new classes end-to-end into selectOffers (cap 3)', async () => {
    const restore = stubFetch({
      [`${ORIGIN}/sitemap_products_1.xml`]: SITEMAP_CHILD,
      [`${ORIGIN}/collections/925-earrings`]: COLLECTION_HTML,
      [`${ORIGIN}/collections/waterproof`]: COLLECTION_HTML,
      [`${ORIGIN}/products/hoop-earrings`]: PRODUCT_HTML,
      [`${ORIGIN}/products/stud-earrings`]: PRODUCT_HTML,
      [`${ORIGIN}/pages/care-guide`]: CONTENT_HTML,
    }, false);
    let deep;
    try {
      deep = await magnet._runDeepScan({
        ec, origin: ORIGIN, host: HOST, html: HOME_HTML,
        llmsText: LLMS_STUB, sitemapText: SITEMAP_INDEX, dryRun: false,
      });
    } finally { restore(); }
    assert.ok(deep, 'deep scan result exists');
    assert.strictEqual(deep.version, 'DEEP-SCAN/1.0');
    assert.strictEqual(deep.sitemapUrlCount, 6);
    assert.strictEqual(deep.sampledPages.length, 5);
    assert.ok(deep.sampledPages.every((p) => p.ok), 'all sampled pages fetched');
    const ids = deep.findings.map((f) => f.gapId);
    for (const expected of ['schema_product_split', 'schema_breadcrumb_missing', 'h1_no_text_bearing',
      'llms_stub_no_product_links', 'faq_absent', 'collection_description_empty',
      'wcag_empty_alt_content_image', 'lang_locale_mismatch']) {
      assert.ok(ids.includes(expected), `deep findings include ${expected} (got: ${ids.join(', ')})`);
    }
    const split = deep.findings.find((f) => f.gapId === 'schema_product_split');
    assert.ok(split.pages.some((p) => p.pageType === 'product'), 'split finding carries its measured page');

    const audit = { host: HOST, checksTotal: 12, scannedAt: '2027-01-01T00:00:00Z', deepScan: deep };
    const findings = companion.findingsFromAudit(audit);
    const findingIds = findings.map((f) => f.gapId);
    for (const expected of ['schema_product_split', 'llms_stub_no_product_links', 'faq_absent']) {
      assert.ok(findingIds.includes(expected), `companion findings include ${expected}`);
    }
    const offers = ec.selectOffers({ audit, findings, shelf });
    assert.ok(offers.length > 0 && offers.length <= 3, `offers within cap (got ${offers.length})`);
    const fixPack = offers.find((o) => o.serviceId === 'instant-ai-fix-pack');
    assert.ok(fixPack, 'Fix Pack offered');
    assert.ok(fixPack.coversGapIds.includes('schema_product_split'), 'Fix Pack covers the split schema');
    assert.ok(fixPack.coversGapIds.includes('h1_no_text_bearing'), 'Fix Pack covers the textless H1');
  });

  await check('per-class mapping: schema/H1 -> Fix Pack+DFY, llms stub alone -> llms Express, FAQ -> content pack, empty-alt -> WCAG kit, lang -> none', () => {
    const audit = { checksTotal: 12, scannedAt: '2027-01-01T00:00:00Z' };
    const only = (gapId) => ec.selectOffers({ audit, findings: [{ gapId, issue: 'measured' }], shelf });

    let offers = only('schema_product_split');
    assert.ok(offers.some((o) => o.serviceId === 'instant-ai-fix-pack'), 'schema split -> Fix Pack');
    assert.ok(offers.some((o) => o.serviceId === 'instant-dfy-fix-starter'), 'schema split -> DFY starter');

    offers = only('h1_no_text_bearing');
    assert.ok(offers.some((o) => o.serviceId === 'instant-ai-fix-pack'), 'textless H1 -> Fix Pack');

    offers = only('llms_stub_no_product_links');
    assert.ok(offers.some((o) => o.serviceId === 'instant-llms-express'), 'llms stub -> llms Express');
    assert.ok(!offers.some((o) => o.serviceId === 'instant-ai-fix-pack'), 'llms stub stays exclusive — no Fix Pack');

    offers = only('faq_absent');
    assert.deepStrictEqual(offers.map((o) => o.serviceId), ['instant-seo-content-pack'], 'faq_absent -> content pack');

    offers = only('collection_description_empty');
    assert.deepStrictEqual(offers.map((o) => o.serviceId), ['instant-seo-content-pack'], 'empty collection copy -> content pack');

    offers = only('wcag_empty_alt_content_image');
    assert.deepStrictEqual(offers.map((o) => o.serviceId), ['instant-eaa-wcag-fix-kit'], 'empty-alt content image -> WCAG kit');

    offers = only('lang_locale_mismatch');
    assert.deepStrictEqual(offers, [], 'lang/locale is informational — no offer');
  });

  await check('clean store: none of the new classes fire', async () => {
    assert.deepStrictEqual(ec.inspectJsonLd(CLEAN_PRODUCT_HTML, 'product'), []);
    assert.deepStrictEqual(ec.inspectH1Semantics(CLEAN_HOME_HTML, 'home'), []);
    assert.deepStrictEqual(ec.inspectLangLocale(CLEAN_HOME_HTML, HOST), []);
    assert.deepStrictEqual(ec.inspectLlmsQuality(LLMS_FULL, ec.parseSitemapUrls(SITEMAP_CHILD)), []);
    assert.deepStrictEqual(ec.inspectWcagBasics(CLEAN_PRODUCT_HTML).map((g) => g.gapId), []);
    const cleanDeep = ec.inspectDeepContent(CLEAN_COLLECTION_HTML, 'collection')
      .filter((g) => NEW_CLASSES.includes(g.gapId));
    assert.deepStrictEqual(cleanDeep, []);

    const restore = stubFetch({
      [`${ORIGIN}/sitemap_products_1.xml`]: SITEMAP_CHILD,
      [`${ORIGIN}/collections/925-earrings`]: CLEAN_COLLECTION_HTML,
      [`${ORIGIN}/collections/waterproof`]: CLEAN_COLLECTION_HTML,
      [`${ORIGIN}/products/hoop-earrings`]: CLEAN_PRODUCT_HTML,
      [`${ORIGIN}/products/stud-earrings`]: CLEAN_PRODUCT_HTML,
      [`${ORIGIN}/pages/care-guide`]: CONTENT_HTML,
    }, false);
    let deep;
    try {
      deep = await magnet._runDeepScan({
        ec, origin: ORIGIN, host: HOST, html: CLEAN_HOME_HTML,
        llmsText: LLMS_FULL, sitemapText: SITEMAP_INDEX, dryRun: false,
      });
    } finally { restore(); }
    const newHits = deep.findings.filter((f) => NEW_CLASSES.includes(f.gapId));
    assert.deepStrictEqual(newHits, [], `clean store yields no new classes (got ${JSON.stringify(newHits.map((f) => f.gapId))})`);
  });

  await check('degradation: sampled-page fetch failure and dryRun degrade to homepage-only, never fail', async () => {
    const restore = stubFetch({}, true);
    let deep;
    try {
      deep = await magnet._runDeepScan({
        ec, origin: ORIGIN, host: HOST, html: HOME_HTML,
        llmsText: LLMS_STUB, sitemapText: SITEMAP_CHILD, dryRun: false,
      });
    } finally { restore(); }
    assert.ok(deep, 'deep scan still returns a record');
    assert.ok(deep.sampledPages.length > 0 && deep.sampledPages.every((p) => p.ok === false), 'failed pages recorded ok:false');
    const ids = deep.findings.map((f) => f.gapId);
    assert.ok(ids.includes('h1_no_text_bearing'), 'homepage findings still measured');
    assert.ok(!ids.includes('schema_product_split'), 'no product finding without a fetched product page');
    assert.ok(!ids.includes('faq_absent'), 'no FAQ finding without a fetched page');

    const dry = await magnet._runDeepScan({
      ec, origin: ORIGIN, host: HOST, html: HOME_HTML,
      llmsText: '', sitemapText: '', dryRun: true,
    });
    assert.deepStrictEqual(dry.sampledPages, [], 'dryRun samples nothing');
    assert.strictEqual(dry.sitemapUrlCount, null);
  });

  await check('PROMISE/1.0: deep-scan claims registered against the detector + magnet mechanisms', () => {
    const fixPackClaims = promissory.claimsFor('instant-ai-fix-pack');
    assert.ok(fixPackClaims.deep_scan_findings, 'deep_scan_findings registered for the Fix Pack');
    assert.strictEqual(fixPackClaims.deep_scan_findings.backing.module, 'src/commerce/evidence-catalog.js');
    assert.strictEqual(fixPackClaims.deep_scan_findings.backing.symbol, 'inspectJsonLd');
    const auditClaims = promissory.claimsFor('instant-website-audit');
    assert.ok(auditClaims.deep_scan_sampling, 'deep_scan_sampling registered for the audit');
    assert.strictEqual(auditClaims.deep_scan_sampling.backing.symbol, '_runDeepScan');
  });

  console.log(`\ndeep-scan: ${passed} checks passed\n`);
}

main().catch((e) => { console.error(e); process.exit(1); });
