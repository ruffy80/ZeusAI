'use strict';

// WP-071: Shopify Store AI-Visibility Check Profile + WP-096 citation-runner wiring.
const assert = require('assert');
const shopify = require('../backend/lib/shopify-readiness-profile');
const cit = require('../src/commerce/citation-runner');

// 1. Detects Shopify via HTML & header
const d1 = shopify.detectShopify({ html: '<script src="https://cdn.shopify.com/s/files/a.js"></script>' });
assert.strictEqual(d1.isShopify, true);
const d2 = shopify.detectShopify({ headers: { 'X-ShopId': '12345' } });
assert.strictEqual(d2.isShopify, true);
assert.strictEqual(shopify.detectShopify({ html: '<html>plain</html>' }).isShopify, false);

// 2. Incomplete Shopify store flags Product JSON-LD & sitemap, NEVER flags missing /llms.txt
const bad = shopify.evaluateShopifyStore({
  domain: 'shop.example',
  html: '<html><script src="https://cdn.shopify.com/a.js"></script><form><input name="email" type="email"></form></html>',
});
assert.strictEqual(bad.detection.isShopify, true);
const pCheck = bad.checks.find((c) => c.id === 'shopify_product_jsonld');
assert.strictEqual(pCheck.status, 'fail');
const llmsCheck = bad.checks.find((c) => c.id === 'shopify_llms_full_optional');
assert.strictEqual(llmsCheck.status, 'info', 'missing /llms.txt must NEVER fail on Shopify');
assert.ok(bad.liquidSnippet && bad.liquidSnippet.includes('application/ld+json'));
assert.ok(!/guarantee[ds]?\s+citations/i.test(bad.honestyNote));

// 3. Complete Shopify store passes Product JSON-LD, sitemap & optional /llms-full.txt
const goodHtml = `<html><head><link rel="sitemap" href="/sitemap_products_1.xml">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Serum","sku":"SRM-1","offers":{"@type":"Offer","price":"39.00","priceCurrency":"USD","availability":"https://schema.org/InStock","shippingDetails":{"@type":"OfferShippingDetails"},"hasMerchantReturnPolicy":{"@type":"MerchantReturnPolicy"}}}</script>
</head><body><label for="em">Email</label><input id="em" type="email" autocomplete="email"></body></html>`;
const good = shopify.evaluateShopifyStore({
  domain: 'goodshop.example',
  html: goodHtml,
  headers: { 'x-shopid': '999' },
  sitemapText: '<urlset><url><loc>https://goodshop.example/products/serum</loc></url></urlset>',
  llmsFullText: '# GoodShop\nCatalog details...',
});
assert.strictEqual(good.checks.find((c) => c.id === 'shopify_product_jsonld').status, 'pass');
assert.strictEqual(good.checks.find((c) => c.id === 'shopify_product_feed_sitemap').status, 'pass');
assert.strictEqual(good.checks.find((c) => c.id === 'shopify_llms_full_optional').status, 'pass');
assert.strictEqual(good.liquidSnippet, null);

// 4. WP-096 wired into citation-runner exports
const s = cit.summarizePresenceSamples([{ hit: true }, { hit: false }, { hit: true }]);
assert.strictEqual(s.sufficient, true);
assert.strictEqual(s.distribution, '2/3');
assert.strictEqual(s.consistency, 'intermittent');

console.log('shopify-readiness-profile OK: 4/4 checks passed (WP-071 + WP-096 wiring)');
