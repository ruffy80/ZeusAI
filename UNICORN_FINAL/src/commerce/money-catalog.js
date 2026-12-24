'use strict';

/**
 * Specialized Commercial Suites — Frontier Live Protocol SDKs, 18 Industry
 * Vertical Architecture & Workspace Kits, and ZACC Dropship Listing Desk.
 *
 * Every offer pairs immediate, domain-specific engineering deliverables with
 * live ASPE/1.0 workspace activation and honest scope transparency.
 */

const kits = require('./vertical-and-pro-kits');

const INDUSTRY_NOTE = 'Immediately delivers the domain-specific architecture blueprint, PostgreSQL schema, OpenAPI 3.1 contract, KPI SQL queries, 4-week rollout plan, and live ASPE/1.0 vertical workspace (deployable engineering kit; external regulatory certification and host OS setup remain under your control).';
const INDUSTRY_WHEN = 'Instant architecture kit + live ASPE vertical workspace';
const FRONTIER_NOTE = 'Immediately activates your live protocol route integration, ASPE/1.0 API workspace, verification commands, and ready-to-use Node.js/JS SDK & widget code.';
const FRONTIER_WHEN = 'Instant live protocol SDK + ASPE API workspace';
const LISTING_NOTE = 'Immediately delivers curated supplier listing sheets with landed-cost and 2.5x retail profit-margin tables, a Shopify/WooCommerce-ready import CSV, and live ZACC commerce workspace (physical parcel dispatch activates once you connect your own CJ, Printful, or Printify API key).';
const LISTING_WHEN = 'Instant curated catalog CSV + margin workbook + ZACC workspace';
const LISTING_DESK_USD = 49;
const REFUND_POLICY_LINE = 'Digital deliverables and workspace access activate immediately upon settlement. Fix-or-refund within 14 days if a deliverable is not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded. See /refund.';
const REFUND_CLOSES = REFUND_POLICY_LINE; // legacy alias; value is the current policy

const FRONTIER = [
  { id: 'frontier-refund-shield', title: 'Crypto Refund Guarantee Shield', priceUSD: 199, route: '/refund', kpi: 'refund-trust', tool: 'Records cryptographically signed refund intents on /refund with consumption-proof gating and dispute audit records (on-chain BTC settlement remains owner-controlled).' },
  { id: 'frontier-aura-feed', title: 'Live Conversion Aura Feed', priceUSD: 149, route: '/aura', kpi: 'social-proof', tool: 'Streams real verified checkout receipts from /api/aura into an embeddable social-proof widget without fabricating visitors, orders, or GMV.' },
  { id: 'frontier-outcome-pricing', title: 'Outcome-Anchored Pricing Engine', priceUSD: 399, route: '/api/outcome/list', kpi: 'value-share', tool: 'Connects your catalog to the live /api/outcome/list inspector with multi-rail BTC (-10%) and Card/PayPal pricing logic plus Proof-of-Outcome escrow architecture.' },
  { id: 'frontier-checkout-cascade', title: 'Self-Healing Checkout Cascade', priceUSD: 249, route: '/checkout/', kpi: 'conversion', tool: 'Routes global checkouts seamlessly across Bitcoin Direct (-10%), PayPal, Card, and NOWPayments with automated rail-health probing and failover code.' },
  { id: 'frontier-timelock-discounts', title: 'Time-Locked Discount Vault', priceUSD: 99, route: '/frontier#frWorkshop', kpi: 'urgency', tool: 'Mints and verifies SHA-256 order-bound, expiring discount tokens via /frontier#frWorkshop to stop coupon leakage and unauthorized code sharing.' },
  { id: 'frontier-receipt-nft', title: 'Sovereign Verifiable Receipt Issuer', priceUSD: 299, route: '/frontier#frWorkshop', kpi: 'audit-trail', tool: 'Issues tamper-evident, offline-verifiable Ed25519 delivery credentials backed by /witness and /frontier#frWorkshop with zero blockchain gas fees.' },
  { id: 'frontier-email-proof', title: 'Provable Email Delivery Manifest', priceUSD: 79, route: '/frontier#frWorkshop', kpi: 'deliverability', tool: 'Creates immutable SHA-256 cryptographic delivery manifests for critical transactional emails via /frontier#frWorkshop with audit-trail verification SDK.' },
  { id: 'frontier-gift-capability', title: 'Gift-as-Capability Token Engine', priceUSD: 49, route: '/gift', kpi: 'virality', tool: 'Mints and redeems shareable digital gift capability tokens on /gift, turning any service purchase into a viral customer-referral channel.' },
  { id: 'frontier-bandit-transparency', title: 'Pricing Bandit Transparency Console', priceUSD: 179, route: '/transparency', kpi: 'fairness', tool: 'Exposes live multi-armed bandit experiment snapshots via /transparency with a clean telemetry client and verifiable fairness reporting.' },
  { id: 'frontier-carbon-checkout', title: 'Carbon-Inclusive Checkout Estimator', priceUSD: 39, route: '/frontier#frWorkshop', kpi: 'esg', tool: 'Computes transparent per-order CO2 footprint estimates via /frontier#frWorkshop with an embeddable checkout ESG badge and calculation SDK.' },
];

const FREE_TOOLS = [
  { id: 'frontier-pledge-pack', title: 'Anti-Dark-Pattern Pledge Pack', priceUSD: 0, route: '/pledge', kpi: 'trust', description: 'Free public transparency pledge page at /pledge.' },
  { id: 'frontier-universal-cancel', title: 'Universal 1-Click Cancel', priceUSD: 0, route: '/cancel', kpi: 'retention', description: 'Free public 1-click cancellation page at /cancel.' },
];

function frontierSellable() {
  return FRONTIER.map((row) => {
    const spec = kits.frontierSpec(row.id);
    return {
      id: row.id,
      title: row.title,
      priceUSD: row.priceUSD,
      tier: 'frontier',
      group: 'frontier',
      deliveryMinutes: 5,
      kpi: row.kpi,
      route: row.route,
      reason: 'frontier_tool',
      ctaLabel: 'Activate Tool & SDK →',
      fileTitle: row.title + ' — Live SDK & Integration Suite',
      deliverableType: 'frontier-pack',
      sections: ['Tool contract', 'Live route', 'Work product & Integration SDK', 'Transparent scope boundaries'],
      when: FRONTIER_WHEN,
      note: spec ? spec.summary : FRONTIER_NOTE,
      description: (spec && spec.summary) ? spec.summary : (row.tool + ' Live route: ' + row.route + '.'),
      tool: row.tool,
    };
  });
}

function industrySellable() {
  let list = [];
  try {
    list = require('../../backend/modules/programmatic-seo-engine').listVerticals() || [];
  } catch (_) { list = []; }
  return list.filter((v) => v && v.id && Number(v.priceUsd) > 0).map((v) => {
    const spec = kits.verticalSpec(v.id);
    const desc = (spec && spec.summary)
      ? spec.summary
      : (v.title + ' engineering architecture kit focused on ' + v.kpi + ', including PostgreSQL schema, OpenAPI blueprint, KPI SQL, rollout plan, and live ASPE vertical workspace.');
    return {
      id: v.id,
      title: v.title + ' Architecture & Workspace Suite',
      priceUSD: Number(v.priceUsd),
      tier: 'industry',
      group: 'industry',
      deliveryMinutes: 5,
      kpi: v.kpi,
      reason: 'industry_pack',
      ctaLabel: 'Get Architecture Suite →',
      fileTitle: v.title + ' — Architecture, SQL & OpenAPI Suite',
      deliverableType: 'industry-pack',
      sections: ['Outcomes', 'KPI focus', 'Workflow', 'Architecture', 'Phase plan', 'Governance & Handoff'],
      when: INDUSTRY_WHEN,
      note: desc,
      description: desc,
    };
  });
}

function listingDesk() {
  return {
    id: 'dropship-listing-desk',
    title: 'Dropship Listing Desk & Margin Catalog',
    priceUSD: LISTING_DESK_USD,
    tier: 'dropship',
    group: 'dropship',
    deliveryMinutes: 5,
    kpi: 'listing-file',
    reason: 'listing_desk',
    ctaLabel: 'Get Listing Desk →',
    fileTitle: 'Curated Product Sheets, Margin Table & Store CSV',
    deliverableType: 'listing-desk',
    sections: ['Supplier status', 'Listing sheets', 'Ready-to-Import Store Catalog CSV', 'Fulfillment boundary'],
    when: LISTING_WHEN,
    note: LISTING_NOTE,
    description: 'Curated e-commerce product listing desk featuring verified unit cost, shipping cost, landed-margin pricing sheets (2.5x retail model), ready-to-import Shopify/WooCommerce CSV, and live ZACC workspace (connect your own CJ, Printful, or Printify API key to enable physical auto-ship).',
  };
}

function shelfRows() {
  return frontierSellable().concat(industrySellable(), [listingDesk()]);
}

function byId(id) {
  const key = String(id || '');
  return shelfRows().find((row) => row.id === key) || null;
}

function frontierMasterRows() {
  return frontierSellable().concat(FREE_TOOLS).map((row) => ({
    id: row.id,
    title: row.title,
    priceUsd: row.priceUSD,
    group: 'frontier',
    kpi: row.kpi || 'frontier',
    description: row.description,
  }));
}

function industryMasterRows() {
  return industrySellable().map((row) => ({
    id: row.id,
    title: row.title,
    priceUsd: row.priceUSD,
    group: 'industry',
    kpi: row.kpi,
    description: row.description,
    deliveryKind: 'architecture-pack',
  }));
}

function moneyOf(n) {
  return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function curatedProducts() {
  try {
    return require('../../backend/modules/zacc/catalog-curated').getCuratedCatalog() || [];
  } catch (_) {
    return [];
  }
}

function listingLines(products) {
  const list = Array.isArray(products) ? products : curatedProducts();
  if (!list.length) {
    return ['The curated catalog did not load. No listing was invented in its place.'];
  }
  return list.map((p) => {
    const cost = Number(p.costUsd || 0);
    const ship = Number(p.shippingUsd || 0);
    const landed = cost + ship;
    const retail = landed * 2.5;
    return [
      '- **' + String(p.name || 'untitled') + '**',
      'category: ' + String(p.category || 'general'),
      'unit cost: ' + moneyOf(cost),
      'shipping: ' + moneyOf(ship),
      'landed: ' + moneyOf(landed),
      'suggested 2.5x retail: ' + moneyOf(retail),
      'supplier: ' + String(p.supplier || 'manual'),
      'auto-ship: connect supplier API key',
    ].join(' · ');
  });
}

function sealMoney(text, row) {
  try { return require('./finished-delivery').stamp(text, row); }
  catch (_) { return text; }
}

function render(row, receipt) {
  const orderId = receipt && (receipt.id || receipt.orderId) ? String(receipt.id || receipt.orderId) : 'unknown';
  const paid = receipt && (receipt.amount || receipt.amountUsd || receipt.amount_usd);
  const head = [
    '# ' + row.fileTitle + ': ' + row.title,
    '',
    'Generated: ' + new Date().toISOString(),
    'Order ID: ' + orderId,
    'Service ID: ' + row.id,
    'Listed price: ' + moneyOf(row.priceUSD),
    'Amount settled: ' + (Number(paid) > 0 ? moneyOf(paid) : 'recorded on receipt'),
    '',
    row.note,
    REFUND_CLOSES,
    ...(row.tier === 'industry'
      ? ['', require('./scope-guardrail').scopeNoteText(['Domain-specific architecture blueprint, PostgreSQL schema, OpenAPI 3.1 contract, KPI SQL queries, 4-week rollout plan, and live ASPE/1.0 vertical workspace'])]
      : []),
    '',
  ];
  const writer = require('./shelf-delivery');
  const rawProds = row.tier === 'dropship' ? curatedProducts() : [];
  const sections = row.tier === 'frontier'
    ? writer.frontierSections(row, receipt)
    : (row.tier === 'industry'
      ? writer.industrySections(row)
      : writer.listingSections(listingLines(rawProds), rawProds));
  return sealMoney(head.concat(sections).join('\n'), row);
}

function artifact(receipt, row) {
  const item = row || null;
  if (!item) return null;
  const content = render(item, receipt || {});
  return {
    serviceId: item.id,
    recipe: item.tier,
    tier: item.tier,
    deliverableType: item.deliverableType,
    requiresHumanFulfillment: false,
    title: item.fileTitle,
    status: 'delivered',
    format: 'markdown',
    filename: item.id + '-deliverable.md',
    generatedBy: 'money-catalog',
    fulfillmentMode: 'deterministic',
    bytes: Buffer.byteLength(content, 'utf8'),
    content,
    createdAt: new Date().toISOString(),
  };
}

module.exports = {
  INDUSTRY_NOTE,
  INDUSTRY_WHEN,
  FRONTIER_NOTE,
  FRONTIER_WHEN,
  LISTING_NOTE,
  LISTING_WHEN,
  LISTING_DESK_USD,
  shelfRows,
  byId,
  frontierMasterRows,
  industryMasterRows,
  artifact,
  render,
};
