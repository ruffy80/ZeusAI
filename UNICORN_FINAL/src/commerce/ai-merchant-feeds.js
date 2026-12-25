'use strict';

/**
 * AI Commerce & Merchant Discovery Feeds — AMF/1.0
 *
 * Exposes ZeusAI Unicorn's live product catalog across every official
 * AI & Search commerce ingestion standard:
 *  1. ChatGPT Product Discovery / Business Hub JSONL (/feeds/chatgpt-products.jsonl)
 *  2. ChatGPT Business Hub 1-Click Upload CSV (/feeds/chatgpt-products.csv)
 *  3. Google Merchant Center / Google Business Shopping XML 2.0 (/feeds/google-merchant.xml)
 *  4. ChatGPT Business Hub Brand Agent Blueprint (/.well-known/chatgpt-business-agent.json)
 *  5. Canonical Verified Entity Graph `sameAs` across 18 high-DR properties
 */

const zlib = require('zlib');

const PROTOCOL = 'AMF/1.2';
const GOOGLE_SHIPPING_REGIONS = Object.freeze([
  // Americas (9)
  { country: 'US', price: '0.00 USD' },
  { country: 'CA', price: '0.00 USD' },
  { country: 'MX', price: '0.00 USD' },
  { country: 'BR', price: '0.00 USD' },
  { country: 'AR', price: '0.00 USD' },
  { country: 'CL', price: '0.00 USD' },
  { country: 'CO', price: '0.00 USD' },
  { country: 'PE', price: '0.00 USD' },
  { country: 'UY', price: '0.00 USD' },
  // Europe (24)
  { country: 'GB', price: '0.00 USD' },
  { country: 'IE', price: '0.00 USD' },
  { country: 'FR', price: '0.00 USD' },
  { country: 'DE', price: '0.00 USD' },
  { country: 'NL', price: '0.00 USD' },
  { country: 'BE', price: '0.00 USD' },
  { country: 'AT', price: '0.00 USD' },
  { country: 'CH', price: '0.00 USD' },
  { country: 'IT', price: '0.00 USD' },
  { country: 'ES', price: '0.00 USD' },
  { country: 'PT', price: '0.00 USD' },
  { country: 'SE', price: '0.00 USD' },
  { country: 'NO', price: '0.00 USD' },
  { country: 'DK', price: '0.00 USD' },
  { country: 'FI', price: '0.00 USD' },
  { country: 'PL', price: '0.00 USD' },
  { country: 'CZ', price: '0.00 USD' },
  { country: 'RO', price: '0.00 USD' },
  { country: 'HU', price: '0.00 USD' },
  { country: 'GR', price: '0.00 USD' },
  { country: 'SK', price: '0.00 USD' },
  { country: 'BG', price: '0.00 USD' }, // Single USD shipping everywhere: local-currency shipping (incl. BGN) is rejected/mismatched,
  { country: 'HR', price: '0.00 USD' },
  { country: 'UA', price: '0.00 USD' },
  // Asia-Pacific (11)
  { country: 'AU', price: '0.00 USD' },
  { country: 'NZ', price: '0.00 USD' },
  { country: 'JP', price: '0.00 USD' },
  { country: 'LU', price: '0.00 USD' }, // Replaces KR: Google Merchant Center rejects USD prices in South Korea (Monedă neacceptată).
  { country: 'SG', price: '0.00 USD' },
  { country: 'IN', price: '0.00 USD' },
  { country: 'HK', price: '0.00 USD' },
  { country: 'TW', price: '0.00 USD' },
  { country: 'MY', price: '0.00 USD' },
  { country: 'PH', price: '0.00 USD' },
  { country: 'TH', price: '0.00 USD' },
  // Middle East & Africa (4) — Total: 48 worldwide markets across all 6 continents
  { country: 'AE', price: '0.00 USD' },
  { country: 'SA', price: '0.00 USD' },
  { country: 'IL', price: '0.00 USD' },
  { country: 'ZA', price: '0.00 USD' },
]);
const TARGET_COUNTRIES = Object.freeze(GOOGLE_SHIPPING_REGIONS.map((r) => r.country));
const STORE_COUNTRY = 'US';
const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const BRAND = 'ZeusAI Unicorn';
const SELLER_EMAIL = 'vladoii44@gmail.com';
const IMAGE_URL = `${DOMAIN}/og/default.png`;

const ENTITY_SAME_AS = Object.freeze([
  'https://www.facebook.com/zeusaiunicorn',
  'https://x.com/Webby09262107',
  'https://bsky.app/profile/zeusai80.bsky.social',
  'https://zeusaiunicorn.blogspot.com/',
  'https://www.saashub.com/zeusai-unicorn',
  'https://alternativeto.net/software/zeusai-unicorn/about/',
  'https://whop.com/curious-minds-hub-15e8/',
  'https://discord.gg/rqK7UJVm9H',
  'https://www.producthunt.com/@zeusai',
  'https://www.skool.com/@vladoi-ionut-5899',
  'https://github.com/ruffy80',
  'https://github.com/ruffy80/ZeusAI',
  'https://github.com/ruffy80/ai-readiness-open-dataset',
  'https://ruffy80.github.io/ai-readiness-open-dataset/',
  'https://registry.modelcontextprotocol.io',
  'https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp',
  'https://pypi.org/project/zeusai/',
  'https://www.npmjs.com/package/zeusai-audit',
  'https://www.trustpilot.com/review/zeusai.pro',
]);

function _cleanText(v, maxLen = 500) {
  return String(v == null ? '' : v)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function _cleanDescription(v, title) {
  let d = _cleanText(String(v || '').replace(/[#>*_`]+/g, ' '), 1000);
  if (d.length >= 1000) {
    const cut = d.lastIndexOf('. ', 1000);
    d = (cut > 200 ? d.slice(0, cut + 1) : d.slice(0, d.lastIndexOf(' ', 1000))).trim();
  }
  if (d.length < 80) d = `${title}. Digital service delivered online by ZeusAI Unicorn with a signed delivery receipt. Fix-or-refund within 14 days if not delivered or materially not as described.`;
  if (!/[.!?]$/.test(d)) d += '.';
  return d;
}

function merchantSlug(id) { return String(id).replace(/:/g, '-'); }
function _xmlEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function _csvCell(v) {
  const s = String(v == null ? '' : v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function _extractPriceUsd(item) {
  const candidates = [
    item && item.priceUSD,
    item && item.priceUsd,
    item && item.price_usd,
    item && item.price,
    item && item.priceFiat,
    item && item.unit_price,
    item && item.listUsd,
    item && item.monthlyUsd,
  ];
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return Number(n.toFixed(2));
  }
  return null;
}

/**
 * Collect and normalize all live buyable ZeusAI products across the public shelf
 * (core/security/frontier/industry/professional/enterprise-kickoff SKUs, count derived from the shelf) plus
 * the 29 Unicorn & Modular Academy expansion SKUs — excluding non-checkout contract figures.
 */
function collectMerchantProducts(ctx = null) {
  const raw = [];
  let isContractFigure = () => false;
  try {
    const rp = require('./real-price');
    if (rp && typeof rp.isContractFigure === 'function') isContractFigure = rp.isContractFigure;
  } catch (_) {}

  try {
    const shelf = require('./public-shelf');
    if (shelf && typeof shelf.publicShelf === 'function') {
      const items = shelf.publicShelf();
      if (Array.isArray(items)) raw.push(...items.filter((it) => it && it.buyable === true));
    }
  } catch (_) {}

  try {
    const usc = require('../../backend/modules/unicorn-sovereign-catalog');
    if (usc && typeof usc.listExpansionProducts === 'function') {
      const items = usc.listExpansionProducts();
      if (Array.isArray(items)) raw.push(...items);
    }
  } catch (_) {}

  try {
    if (ctx && typeof ctx.buildSnapshot === 'function') {
      const snap = ctx.buildSnapshot();
      if (snap && Array.isArray(snap.marketplace)) raw.push(...snap.marketplace);
      if (snap && Array.isArray(snap.services)) raw.push(...snap.services);
    }
  } catch (_) {}

  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (!item || !item.id) continue;
    const id = String(item.id).trim();
    if (!id || seen.has(id) || isContractFigure(id)) continue;
    if (item.buyable === false || item.demoOnly === true || item.synthetic === true) continue;
    const priceUsd = _extractPriceUsd(item);
    if (priceUsd == null || priceUsd <= 0) continue;
    seen.add(id);

    const title = _cleanText(item.name || item.title || id, 140);
    const rawDesc = item.description || item.summary || item.deliverable || `${title} — Complete end-to-end digital deliverable with live ASPE workspace and Ed25519 receipt by ZeusAI Unicorn.`;
    const description = _cleanDescription(rawDesc, title);
    const btcPriceUsd = Number((priceUsd * 0.9).toFixed(2));
    const category = _cleanText(item.category || item.vertical || item.group || item.tier || 'AI Software & Digital Services', 90);

    out.push({
      id,
      title,
      description,
      serviceUrl: id.includes(':') ? `${DOMAIN}/product-offer/${merchantSlug(id)}` : `${DOMAIN}/services/${encodeURIComponent(id)}`,
      checkoutUrl: `${DOMAIN}/checkout/?plan=${encodeURIComponent(id)}`,
      imageLink: `${DOMAIN}/og/service/${encodeURIComponent(id)}.png`,
      availability: 'in_stock',
      condition: 'new',
      brand: BRAND,
      category,
      googleProductCategory: 'Software > Business & Productivity Software',
      priceUsd,
      btcPriceUsd,
      priceFormatted: `${priceUsd.toFixed(2)} USD`,
      salePriceFormatted: `${btcPriceUsd.toFixed(2)} USD`,
      currency: 'USD',
    });
  }

  for (const p of out) p.link = p.serviceUrl;
  return out;
}

/**
 * OpenAI ChatGPT Agentic Commerce / Business Hub JSONL Product Feed.
 */
function buildChatGptProductsJsonl(ctx = null) {
  const products = collectMerchantProducts(ctx);
  return products.map((p) => JSON.stringify({
    is_eligible_search: true,
    is_eligible_checkout: false,
    enable_search: true,
    enable_checkout: false,
    id: p.id,
    mpn: p.id,
    title: p.title,
    description: p.description,
    link: p.link,
    image_link: p.imageLink,
    availability: p.availability,
    condition: p.condition,
    price: p.priceFormatted,
    brand: p.brand,
    product_category: p.category,
    item_group_id: p.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'zeusai-services',
    target_countries: TARGET_COUNTRIES,
    store_country: STORE_COUNTRY,
    shipping: GOOGLE_SHIPPING_REGIONS.map((s) => `${s.country}:::0.00 USD`).join(','),
    seller_name: BRAND,
    seller_url: DOMAIN,
    seller_privacy_policy: `${DOMAIN}/privacy`,
    seller_tos: `${DOMAIN}/terms`,
    return_policy: `${DOMAIN}/terms`,
    return_window: 14,
    custom_label_0: 'Card / PayPal / NOWPayments / Bitcoin (-10%)',
    custom_label_1: 'Instant Ed25519 Verified Digital Delivery',
  })).join('\n') + (products.length ? '\n' : '');
}

/**
 * Gzip-compressed OpenAI ChatGPT JSONL Feed (.jsonl.gz) required by ChatGPT Business Hub URL ingestion.
 */
function buildChatGptProductsJsonlGz(ctx = null) {
  return zlib.gzipSync(Buffer.from(buildChatGptProductsJsonl(ctx), 'utf8'));
}

/**
 * ChatGPT Business Hub 1-click uploadable Product Catalog CSV (RFC 4180).
 */
function buildChatGptProductsCsv(ctx = null) {
  const products = collectMerchantProducts(ctx);
  const cols = [
    'id',
    'mpn',
    'title',
    'description',
    'link',
    'image_link',
    'availability',
    'condition',
    'price',
    'brand',
    'product_category',
    'target_countries',
    'store_country',
    'shipping',
    'is_eligible_search',
    'is_eligible_checkout',
    'enable_search',
    'enable_checkout',
    'seller_name',
    'seller_url',
    'seller_privacy_policy',
    'seller_tos',
    'return_policy',
    'return_window',
  ];
  const lines = [cols.join(',')];
  for (const p of products) {
    lines.push([
      p.id,
      p.id,
      p.title,
      p.description,
      p.link,
      p.imageLink,
      p.availability,
      p.condition,
      p.priceFormatted,
      p.brand,
      p.category,
      TARGET_COUNTRIES.join(','),
      STORE_COUNTRY,
      GOOGLE_SHIPPING_REGIONS.map((s) => `${s.country}:::0.00 USD`).join(','),
      'true',
      'false',
      'true',
      'false',
      BRAND,
      DOMAIN,
      `${DOMAIN}/privacy`,
      `${DOMAIN}/terms`,
      `${DOMAIN}/terms`,
      '14',
    ].map(_csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

/**
 * Google Merchant Center / Google Business Shopping RSS 2.0 XML (xmlns:g).
 * Includes explicit <g:shipping> blocks across all 48 global target countries
 * (Americas, Europe, Asia-Pacific, Middle East & Africa) for worldwide free listings.
 */
function buildGoogleMerchantXml(ctx = null) {
  const products = collectMerchantProducts(ctx);
  const shippingXml = GOOGLE_SHIPPING_REGIONS.map((s) => [
    '      <g:shipping>',
    `        <g:country>${s.country}</g:country>`,
    '        <g:service>Instant Digital Delivery</g:service>',
    `        <g:price>${s.price}</g:price>`,
    '      </g:shipping>',
  ].join('\n')).join('\n');
  const itemsXml = products.map((p) => [
    '    <item>',
    `      <g:id>${_xmlEsc(p.id)}</g:id>`,
    `      <g:title>${_xmlEsc(p.title)}</g:title>`,
    `      <g:description>${_xmlEsc(p.description)}</g:description>`,
    `      <g:link>${_xmlEsc(p.serviceUrl)}</g:link>`,
    `      <g:image_link>${_xmlEsc(p.imageLink)}</g:image_link>`,
    `      <g:availability>${_xmlEsc(p.availability)}</g:availability>`,
    `      <g:condition>${_xmlEsc(p.condition)}</g:condition>`,
    `      <g:price>${_xmlEsc(p.priceFormatted)}</g:price>`,
    // No g:sale_price: the -10% is Bitcoin-only, landing page shows the single USD price.
    `      <g:brand>${_xmlEsc(p.brand)}</g:brand>`,
    `      <g:product_type>${_xmlEsc(p.category)}</g:product_type>`,
    `      <g:google_product_category>${_xmlEsc(p.googleProductCategory)}</g:google_product_category>`,
    shippingXml,
    '    </item>',
  ].join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '  <channel>',
    `    <title>${_xmlEsc(BRAND)} — Official Product &amp; Digital Services Feed</title>`,
    `    <link>${_xmlEsc(DOMAIN)}/</link>`,
    `    <description>Live buyable catalog of ${products.length} autonomous AI-Search Readiness, MCP Developer Tools, Verifiable Academy &amp; Digital Services by ZeusAI Unicorn.</description>`,
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

/**
 * Ready-to-deploy ChatGPT Business Hub Brand Agent Blueprint.
 */
function buildChatGptBusinessAgentBlueprint(ctx = null) {
  const products = collectMerchantProducts(ctx);
  return {
    ok: true,
    protocol: PROTOCOL,
    brand: BRAND,
    domain: DOMAIN,
    verificationMetaTag: '<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">',
    contactEmail: SELLER_EMAIL,
    productCount: products.length,
    feeds: {
      chatgptJsonl: `${DOMAIN}/feeds/chatgpt-products.jsonl`,
      chatgptJsonlGz: `${DOMAIN}/feeds/chatgpt-products.jsonl.gz`,
      chatgptCsv: `${DOMAIN}/feeds/chatgpt-products.csv`,
      googleMerchantXml: `${DOMAIN}/feeds/google-merchant.xml`,
      signedCatalogJson: `${DOMAIN}/catalog.json`,
      mcpManifest: `${DOMAIN}/.well-known/mcp.json`,
      openApiSpec: `${DOMAIN}/openapi.json`,
      llmsTxt: `${DOMAIN}/llms.txt`,
    },
    agentName: 'ZeusAI Unicorn Official Assistant',
    shortDescription: 'AI-Search Readiness Audits (/llms.txt, AI crawlers, JSON-LD), 28 Live MCP Tools, Verifiable 6-Campus AI Academy & 77 Automated Digital Services.',
    systemInstructions: [
      'You are the official customer & developer assistant for ZeusAI Unicorn (https://zeusai.pro).',
      'Be accurate, concise, and strictly grounded in live ZeusAI capabilities:',
      '1. Free Instant Tools (zero signup): 12-point AI-Search Readiness Audit (https://zeusai.pro/), /llms.txt Generator (https://zeusai.pro/tools/llms-txt-generator), 314-domain 2026 State of AI-Search Readiness Study (https://zeusai.pro/research/state-of-ai-search), Verified Platinum Hall of Fame (https://zeusai.pro/hall-of-fame), Free 1-line Shadow-DOM Trust Badge (https://zeusai.pro/badges), and 28 Live MCP Tools + npx zeusai-audit CLI (https://zeusai.pro/install/mcp).',
      '2. Paid Digital Services & Instant Delivery: 77 buyable shelf services with automated or founding-assisted delivery as labelled, including Instant AI-Readiness Drop-In Fix Pack ($19 USD / $17.10 with Bitcoin -10%), security & AEO audits, and autonomous workflows at https://zeusai.pro/marketplace/unicorn.',
      '3. Verifiable 6-Campus AI Academy: Free Lesson 1 + Ed25519 cryptographically verifiable completion certificates at https://zeusai.pro/academy.',
      '4. Accepted Payments: Card (Visa/Mastercard via PayPal Guest), PayPal Live, NOWPayments (300+ crypto), and direct Self-Custody Bitcoin with an automatic 10% instant discount.',
      '5. Never invent prices, fake testimonials, or unverified claims. Always share the direct zeusai.pro URL matching the customer need.',
    ].join('\n'),
    faqs: [
      { q: 'How can I check if my website is visible to ChatGPT, Claude, and Perplexity?', a: 'Run a free instant 12-point AI-search readiness audit (no signup) at https://zeusai.pro/ or explore our 314-domain 2026 live benchmark at https://zeusai.pro/research/state-of-ai-search.' },
      { q: 'What payment methods does ZeusAI Unicorn accept?', a: 'All live services support Card (Visa/Mastercard), PayPal, NOWPayments (multi-crypto), and direct self-custody Bitcoin with an instant 10% discount.' },
      { q: 'How do developers integrate ZeusAI MCP tools?', a: 'Connect via https://zeusai.pro/.well-known/mcp.json, test all 28 live MCP tools in-browser at https://zeusai.pro/install/mcp, or run `npx zeusai-audit <domain>` from npm.' },
      { q: 'How are ZeusAI deliveries and academy certificates verified?', a: 'Every delivery receipt and Academy certificate is cryptographically signed with Ed25519 and publicly verifiable at https://zeusai.pro/witness.' },
    ],
    sameAs: ENTITY_SAME_AS,
    generatedAt: new Date().toISOString(),
  };
}

function renderMerchantProductHtml(slug, ctx = null) {
  const p = collectMerchantProducts(ctx).find((x) => merchantSlug(x.id) === slug);
  if (!p) return null;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.description, image: p.imageLink, brand: { '@type': 'Brand', name: p.brand }, offers: { '@type': 'Offer', url: p.serviceUrl, priceCurrency: 'USD', price: p.priceUsd.toFixed(2), availability: 'https://schema.org/InStock' } }).replace(/</g, '\\u003c');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + _xmlEsc(p.title) + ' — ZEUSAI</title>'
    + '<meta name="description" content="' + _xmlEsc(p.description) + '"><link rel="canonical" href="' + _xmlEsc(p.serviceUrl) + '">'
    + '<script type="application/ld+json">' + ld + '</script></head><body><main>'
    + '<h1>' + _xmlEsc(p.title) + '</h1><p>' + _xmlEsc(p.description) + '</p>'
    + '<p><strong>Price: ' + p.priceUsd.toFixed(2) + ' USD</strong> · In stock · Instant digital delivery, free shipping (0.00 USD).</p>'
    + '<p><a href="' + _xmlEsc(p.checkoutUrl) + '">Buy now</a> · <a href="/refund">Fix-or-refund within 14 days</a></p>'
    + '</main></body></html>';
}

module.exports = {
  PROTOCOL,
  TARGET_COUNTRIES,
  ENTITY_SAME_AS,
  collectMerchantProducts,
  buildChatGptProductsJsonl,
  buildChatGptProductsJsonlGz,
  buildChatGptProductsCsv,
  buildGoogleMerchantXml,
  buildChatGptBusinessAgentBlueprint,
  merchantSlug,
  renderMerchantProductHtml,
  GOOGLE_SHIPPING_REGIONS,
};

