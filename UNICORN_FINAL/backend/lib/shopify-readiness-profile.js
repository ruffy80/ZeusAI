'use strict';

/**
 * WP-071: Shopify Store AI-Visibility Check Profile (pure, zero side effects).
 *
 * Unlike generic site checks, Shopify has served /llms.txt by default since
 * May 2026 — so missing /llms.txt is NOT flagged as a defect here (WP-081
 * aligned). Focuses strictly on the measurable Shopify deltas:
 *   1. Product JSON-LD completeness (price, currency, availability, sku/gtin,
 *      shippingDetails, hasMerchantReturnPolicy).
 *   2. Product sitemap / feed discovery reference.
 *   3. Optional /llms-full.txt richness indicator (informational only).
 *   4. Checkout/form readiness delegated to WP-094 evaluateAgentReadinessV2.
 *   5. Ready-to-paste Liquid snippet (no Shopify passwords ever requested).
 */
const { evaluateAgentReadinessV2 } = require('./agent-readiness-v2');

const PROTOCOL = 'SHOPIFY-READINESS/1.0';

const LIQUID_JSONLD_SNIPPET = `{% comment %} ZeusAI Shopify Product JSON-LD snippet (WP-071) — paste into snippets/zeusai-product-jsonld.liquid {% endcomment %}
{% if product %}
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": {{ product.title | json }},
  "description": {{ product.description | strip_html | truncate: 320 | json }},
  "sku": {{ product.selected_or_first_available_variant.sku | default: product.id | json }},
  "url": {{ shop.url | append: product.url | json }},
  "offers": {
    "@type": "Offer",
    "priceCurrency": {{ cart.currency.iso_code | json }},
    "price": {{ product.selected_or_first_available_variant.price | money_without_currency | remove: ',' | json }},
    "availability": "https://schema.org/{% if product.available %}InStock{% else %}OutOfStock{% endif %}"
  }
}
</script>
{% endif %}`;

function extractJsonLdNodes(html) {
  const nodes = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      if (Array.isArray(parsed)) nodes.push(...parsed);
      else if (parsed && Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
      else if (parsed && typeof parsed === 'object') nodes.push(parsed);
    } catch (_) { /* ignore malformed JSON-LD */ }
  }
  return nodes;
}

function detectShopify({ html = '', headers = {} } = {}) {
  const h = String(html || '');
  const hdrKeys = Object.keys(headers || {}).map((k) => k.toLowerCase());
  const hasHeader = hdrKeys.some((k) => k === 'x-shopid' || k === 'x-shopify-stage' || k === 'x-shardid');
  const hasMarkup = /cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(h);
  return {
    isShopify: hasHeader || hasMarkup,
    signals: [
      hasHeader ? 'shopify_response_header' : null,
      hasMarkup ? 'shopify_html_assets' : null,
    ].filter(Boolean),
  };
}

function checkProductJsonLd(nodes) {
  const products = nodes.filter((n) => n && /Product/i.test(String(n['@type'] || '')));
  if (products.length === 0) {
    return {
      id: 'shopify_product_jsonld',
      status: 'fail',
      missingFields: ['Product'],
      evidence: 'No Product JSON-LD block found.',
      fix: 'Render a Product JSON-LD snippet with price, priceCurrency, availability, sku/gtin, shippingDetails, and return policy.',
    };
  }
  const p = products[0];
  const offer = Array.isArray(p.offers) ? p.offers[0] : (p.offers && typeof p.offers === 'object' ? p.offers : {});
  const missing = [];
  if (offer.price === undefined || offer.price === null || offer.price === '') missing.push('offers.price');
  if (!offer.priceCurrency) missing.push('offers.priceCurrency');
  if (!offer.availability) missing.push('offers.availability');
  if (!p.sku && !p.gtin && !p.gtin13 && !p.gtin12 && !offer.sku) missing.push('sku_or_gtin');
  if (!offer.shippingDetails) missing.push('offers.shippingDetails');
  if (!offer.hasMerchantReturnPolicy) missing.push('offers.hasMerchantReturnPolicy');

  const ok = missing.length === 0;
  return {
    id: 'shopify_product_jsonld',
    status: ok ? 'pass' : 'fail',
    missingFields: missing,
    evidence: ok
      ? 'Product JSON-LD includes price, currency, availability, identifier, shippingDetails, and return policy.'
      : `Product JSON-LD missing: ${missing.join(', ')}.`,
    fix: ok ? null : `Extend Product JSON-LD with ${missing.join(', ')} matching visible storefront terms.`,
  };
}

function evaluateShopifyStore({ domain = null, html = '', headers = {}, sitemapText = '', llmsFullText = null } = {}) {
  const detection = detectShopify({ html, headers });
  const nodes = extractJsonLdNodes(html);
  const productCheck = checkProductJsonLd(nodes);

  const hasProductSitemap = /sitemap_products_|\/products\/|xmlns:image|<loc>[^<]*products/i.test(String(sitemapText || ''))
    || /sitemap_products_|\/sitemap\.xml/i.test(String(html || ''));
  const sitemapCheck = {
    id: 'shopify_product_feed_sitemap',
    status: hasProductSitemap ? 'pass' : 'fail',
    evidence: hasProductSitemap
      ? 'Product sitemap/feed reference detected.'
      : 'No product sitemap reference found in supplied HTML or sitemap text.',
    fix: hasProductSitemap ? null : 'Ensure /sitemap.xml links /sitemap_products_1.xml and is linked from robots.txt.',
  };

  const llmsFullPresent = typeof llmsFullText === 'string' && llmsFullText.trim().length > 0;
  const llmsFullCheck = {
    id: 'shopify_llms_full_optional',
    status: llmsFullPresent ? 'pass' : 'info',
    evidence: llmsFullPresent
      ? `Optional /llms-full.txt supplied (${llmsFullText.trim().length} chars).`
      : 'Optional /llms-full.txt not supplied. Default Shopify /llms.txt is NOT flagged as missing (since May 2026) and is not a search-engine requirement.',
    fix: null,
  };

  const v2 = evaluateAgentReadinessV2({ html });
  const checks = [productCheck, sitemapCheck, llmsFullCheck, ...v2.checks];
  const scored = checks.filter((c) => c.status === 'pass' || c.status === 'fail');
  const passed = scored.filter((c) => c.status === 'pass').length;
  const score = scored.length > 0 ? Math.round((passed / scored.length) * 100) : null;

  return {
    protocol: PROTOCOL,
    domain: domain ? String(domain).trim().toLowerCase() : null,
    detection,
    score,
    passed,
    totalScored: scored.length,
    checks,
    recommendedOffer: {
      sku: 'shopify-store-fix',
      auditUsd: 49,
      storeFixUsd: 149,
      monitorUsdMonthly: 49,
      installPath: 'Theme snippet upload (no Shopify passwords requested).',
    },
    liquidSnippet: productCheck.status === 'fail' ? LIQUID_JSONLD_SNIPPET : null,
    honestyNote: 'Checks technical product/feed readiness only. Missing /llms.txt is never penalized on Shopify, and no AI citation or ranking uplift is guaranteed.',
  };
}

module.exports = {
  PROTOCOL,
  LIQUID_JSONLD_SNIPPET,
  detectShopify,
  evaluateShopifyStore,
};
