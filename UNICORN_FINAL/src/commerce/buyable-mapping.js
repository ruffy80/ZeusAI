'use strict';

/**
 * BUYABLE MAPPING — BUYMAP/1.0
 *
 * The buyable layer over the canonical public shelf. This module invents
 * no SKU, no price, and no checkout: every buyable row is derived from
 * public-shelf.js (the one commercial contract), its price floor comes
 * from pricing-floors.js, its sample link from public-samples.js (with
 * the /samples index as the honest fallback for cheaper offers), and its
 * checkout link is the shelf card's own ctaHref.
 *
 * Completed customer/support modules (module-duty.js) are not sold as
 * separate products: each maps to the shelf bundle path it delivers.
 * Prototypes, dormant/shim/alias/virtual/absent census rows, unfinished
 * placeholders, and quantum-named modules get NO fake SKU and NO
 * checkout — waitlist/quote only, via the enterprise contact path.
 * Contract figures (real-price.js) and free tools are quote/free only.
 *
 * Nothing here writes an order or touches checkout/pricing behaviour.
 * A server route can publish sheet() as-is (see routeHandler); wiring
 * that route belongs to the registry-page front, so this file stays a
 * separate data/API extension that cannot overwrite it.
 */

const PROTOCOL = 'BUYMAP/1.0';
const QUOTE_HREF = '/enterprise#enterprise-contact';
const SAMPLE_INDEX_HREF = '/samples';
const SHELF_HREF = '/services';
const ENTRY_SKU = 'instant-website-audit';

const FOUNDING_LABEL = 'Founding-assisted — operator-reviewed; not claimed fully automated.';
const AUTOMATED_LABEL = 'File/workspace delivery as described on the shelf card.';

// Cluster rules are ordered; the first match wins. entrySku is the
// bundle path a completed module/cluster is bought through when it is
// present on the shelf, otherwise the cheapest SKU in the cluster.
const CLUSTERS = Object.freeze([
  { id: 'audit-monitor', label: 'Website audit + monthly monitor', entrySku: 'instant-website-audit', foundingAssisted: true, match: (id) => id === 'instant-website-audit' || id === 'instant-website-audit-monitor' },
  { id: 'agency-white-label', label: 'Agency white-label audit + monitor', entrySku: 'instant-agency-audit-5', foundingAssisted: true, match: (id) => id.startsWith('instant-agency-audit-') },
  { id: 'dfy-fix', label: 'Done-for-you fix implementation', entrySku: 'instant-dfy-fix-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-dfy-fix-') },
  { id: 'citation-monitor', label: 'AI citation & competitor monitor', entrySku: 'instant-citation-monitor-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-citation-monitor-') },
  { id: 'hosted-agent', label: 'Hosted agent runtime', entrySku: 'instant-hosted-agent-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-hosted-agent-') },
  { id: 'rag-hosted', label: 'Hosted recurring RAG', entrySku: 'instant-rag-hosted-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-rag-hosted-') },
  { id: 'brand-monitor', label: 'Brand impersonation / phishing monitor', entrySku: 'instant-brand-monitor-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-brand-monitor-') },
  { id: 'mcp-credits', label: 'MCP API paid credits', entrySku: 'instant-mcp-credits-starter', foundingAssisted: true, match: (id) => id.startsWith('instant-mcp-credits-') },
  { id: 'content-autopilot', label: 'Content Autopilot subscription — automated pages from your own dated scan; you publish the files', entrySku: 'instant-content-autopilot', foundingAssisted: false, match: (id) => id === 'instant-content-autopilot' },
  { id: 'instant-security', label: 'Instant security engineering packs', entrySku: 'instant-security-program', foundingAssisted: false, match: (id) => /^instant-(endpoint-ledger|control-evidence|network-partition|security-test-brief|operations-watch|incident-clock|security-program|security-headers-pqc-kit|hybrid-pq-attest-kit|dgg-proof-governance-kit|security-pqc-governance-bundle|ai-skill-safety-kit|scam-clone-shield-kit|eaa-wcag-fix-kit)$/.test(id) },
  { id: 'instant-content-brand', label: 'Instant content, brand & career packs', entrySku: 'instant-logo-kit', foundingAssisted: false, match: (id) => id.startsWith('instant-') },
  { id: 'professional-build', label: 'Professional build kickoffs (human-built)', entrySku: 'professional-ai-chatbot', foundingAssisted: true, match: (id) => id.startsWith('professional-') },
  { id: 'enterprise-kickoff', label: 'Enterprise engagement kickoff (proposal + SOW)', entrySku: 'ent-engagement-kickoff', foundingAssisted: true, match: (id) => id === 'ent-engagement-kickoff' },
  { id: 'frontier-protocol', label: 'Frontier protocol SDKs', entrySku: 'frontier-refund-shield', foundingAssisted: false, match: (id) => id.startsWith('frontier-') },
  { id: 'dropship-desk', label: 'Dropship listing desk (connect your own supplier)', entrySku: 'dropship-listing-desk', foundingAssisted: true, match: (id) => id === 'dropship-listing-desk' },
  { id: 'industry-os', label: 'Industry OS architecture kits', entrySku: 'fintech-os', foundingAssisted: false, match: (id, item) => (item && item.tier === 'industry') || /-os$/.test(id) },
]);

function clusterFor(item) {
  const id = String((item && item.id) || '');
  return CLUSTERS.find((c) => c.match(id, item)) || null;
}

function checkoutHrefFor(id) {
  return '/checkout/?plan=' + encodeURIComponent(String(id || ''));
}

function skuRow(item) {
  const floors = require('./pricing-floors');
  const id = String(item.id);
  const cluster = clusterFor(item);
  // priceFloorUsd on the shelf record is the seed list price; the
  // payable floor is pricing-floors.floorFor over that list price.
  const listPriceUsd = Number(item.priceFloorUsd) > 0 ? Number(item.priceFloorUsd) : Number(item.priceUsd) || 0;
  const priceUsd = Number(item.priceUsd) || 0;
  const floorUsd = floors.floorFor(
    { id, billing: item.billing, tier: item.tier },
    listPriceUsd
  );
  const buyable = item.buyable === true && item.mode !== 'contact' && item.mode !== 'unavailable';
  const foundingAssisted = cluster ? cluster.foundingAssisted === true : false;
  return {
    sku: id,
    checkoutPlan: item.checkoutPlan ? String(item.checkoutPlan) : null,
    title: String(item.title || id),
    cluster: cluster ? cluster.id : null,
    tier: String(item.tier || ''),
    mode: String(item.mode || ''),
    buyable,
    listPriceUsd,
    priceUsd,
    priceFloorUsd: floorUsd,
    floorCategory: floors.categoryFor({ id, billing: item.billing, tier: item.tier }),
    priceBtcPayUsd: Number(item.priceBtcPayUsd) || null,
    // Checkout enforces the payable floor over any discount stack
    // (pricing-floors.enforcePayableFloor), so the amount actually
    // payable in BTC never lands below the floor even if a live quote
    // sits at the floor before the BTC discount is applied.
    btcPayableAfterFloorUsd: Math.max(Number(item.priceBtcPayUsd) || 0, floorUsd),
    billing: item.billing || null,
    sampleHref: item.sampleUrl || SAMPLE_INDEX_HREF,
    sampleKind: item.sampleUrl ? 'category' : 'index',
    sampleCategory: item.sampleCategory || null,
    serviceHref: SHELF_HREF + '/' + encodeURIComponent(id),
    checkoutHref: buyable ? (item.ctaHref || checkoutHrefFor(id)) : null,
    quoteHref: buyable ? null : QUOTE_HREF,
    foundingAssisted,
    deliveryLabel: foundingAssisted ? FOUNDING_LABEL : AUTOMATED_LABEL,
  };
}

function shelfRows() {
  return require('./public-shelf').publicShelf().map(skuRow);
}

function clusterRows(skus) {
  return CLUSTERS.map((cluster) => {
    const rows = skus.filter((row) => row.cluster === cluster.id);
    const entry = rows.find((row) => row.sku === cluster.entrySku)
      || rows.slice().sort((a, b) => a.priceUsd - b.priceUsd)[0]
      || null;
    return {
      id: cluster.id,
      label: cluster.label,
      skuCount: rows.length,
      skuIds: rows.map((row) => row.sku),
      entrySku: entry ? entry.sku : null,
      bundleCheckoutHref: entry && entry.buyable ? entry.checkoutHref : null,
      sampleHref: entry ? entry.sampleHref : SAMPLE_INDEX_HREF,
      foundingAssisted: cluster.foundingAssisted === true,
      deliveryLabel: cluster.foundingAssisted ? FOUNDING_LABEL : AUTOMATED_LABEL,
    };
  }).filter((row) => row.skuCount > 0);
}

function completedModuleRows(skus) {
  const duty = require('./module-duty');
  const entry = skus.find((row) => row.sku === ENTRY_SKU) || null;
  const bundle = {
    type: 'shelf-bundle',
    href: SHELF_HREF,
    entrySku: entry ? entry.sku : null,
    checkoutHref: entry && entry.buyable ? entry.checkoutHref : null,
    sampleHref: entry ? entry.sampleHref : SAMPLE_INDEX_HREF,
    note: 'The module delivers the public shelf; it is not sold as a separate SKU.',
  };
  const rows = [];
  for (const row of duty.CUSTOMER) {
    rows.push({ path: row.path, duty: 'customer', role: row.role, work: row.work, status: 'completed', buyableVia: bundle, checkoutHref: null, quoteHref: null });
  }
  for (const row of duty.SUPPORT) {
    rows.push({ path: row.path, duty: 'support', role: row.role, work: row.work, status: 'completed', buyableVia: bundle, checkoutHref: null, quoteHref: null });
  }
  return rows;
}

function quoteOnlyRows() {
  const realPrice = require('./real-price');
  const rows = [];
  for (const id of realPrice.CONTRACT_FIGURE_IDS) {
    rows.push({
      id,
      status: 'quote_only',
      reason: 'contract_figure_not_a_product_price',
      buyableVia: { type: 'bundle', entrySku: 'ent-engagement-kickoff', checkoutHref: checkoutHrefFor('ent-engagement-kickoff') },
      checkoutHref: null,
      quoteHref: QUOTE_HREF,
      sampleHref: '/samples/enterprise-sandbox',
    });
  }
  for (const id of ['frontier-pledge-pack', 'frontier-universal-cancel']) {
    rows.push({
      id,
      status: 'free_tool',
      reason: 'free_public_tool_not_a_sku',
      buyableVia: null,
      checkoutHref: null,
      quoteHref: null,
      sampleHref: SAMPLE_INDEX_HREF,
    });
  }
  return rows;
}

/**
 * Classify one module-census row. Prototypes/dormant/shims/quantum
 * never receive a checkout; only named customer/support duty files are
 * completed modules, and they buy through the shelf bundle path.
 */
function classifyModule(row) {
  const input = row || {};
  const id = String(input.id || '');
  const path = String(input.path || '');
  const kind = String(input.kind || 'file');
  const base = { id: id || null, path: path || null, kind, checkoutHref: null };
  if (/quantum/i.test(id) || /quantum/i.test(path)) {
    return { ...base, status: 'waitlist_quote', reason: 'quantum_named_no_hardware_capability_claimed', quoteHref: QUOTE_HREF, buyableVia: null };
  }
  if (kind === 'alias' || kind === 'virtual' || kind === 'absent' || kind === 'refused') {
    return { ...base, status: 'waitlist_quote', reason: 'shim_or_virtual_not_a_completed_module', quoteHref: QUOTE_HREF, buyableVia: null };
  }
  if (input.placeholder === true) {
    return { ...base, status: 'waitlist_quote', reason: 'unfinished_placeholder', quoteHref: QUOTE_HREF, buyableVia: null };
  }
  const duty = require('./module-duty');
  const judged = path ? duty.judge(path.startsWith('backend/') || path.startsWith('src/') ? path : 'backend/modules/' + path) : { duty: input.duty, role: input.customerRole || null };
  if (judged.duty === 'customer' || judged.role === 'support' || input.duty === 'customer') {
    return {
      ...base,
      status: 'completed',
      reason: 'named_customer_or_support_duty',
      quoteHref: null,
      buyableVia: { type: 'shelf-bundle', href: SHELF_HREF, entrySku: ENTRY_SKU, checkoutHref: checkoutHrefFor(ENTRY_SKU), sampleHref: SAMPLE_INDEX_HREF },
    };
  }
  if (input.registered === false) {
    return { ...base, status: 'waitlist_quote', reason: 'unregistered_not_a_visible_completed_module', quoteHref: QUOTE_HREF, buyableVia: null };
  }
  return { ...base, status: 'internal_organ_not_sold', reason: 'keeps_unicorn_running_not_a_customer_product', quoteHref: QUOTE_HREF, buyableVia: null };
}

function sheet() {
  const skus = shelfRows();
  const clusters = clusterRows(skus);
  return {
    ok: true,
    protocol: PROTOCOL,
    inventsSkus: false,
    inventsPrices: false,
    shelfCount: skus.length,
    buyableCount: skus.filter((row) => row.buyable).length,
    clusterCount: clusters.length,
    clusters,
    skus,
    completedModules: completedModuleRows(skus),
    quoteOnly: quoteOnlyRows(),
    prototypePolicy: {
      status: 'waitlist_quote',
      checkoutHref: null,
      quoteHref: QUOTE_HREF,
      appliesTo: ['prototype', 'dormant', 'shim/alias', 'virtual pool', 'absent registry name', 'unfinished placeholder', 'quantum-named'],
      note: 'No fake SKU is minted for unfinished work; a quote/waitlist conversation is the only path.',
    },
    generatedAt: new Date().toISOString(),
  };
}

function audit() {
  const data = sheet();
  const failures = [];
  const seen = new Set();
  const sampleIds = new Set(require('./public-samples').SAMPLES.map((s) => s.id));
  for (const row of data.skus) {
    if (seen.has(row.sku)) failures.push(row.sku + ':duplicate_sku');
    seen.add(row.sku);
    if (!row.cluster) failures.push(row.sku + ':unmapped_cluster');
    if (!(row.priceUsd > 0)) failures.push(row.sku + ':no_price');
    if (row.priceUsd + 0.001 < row.priceFloorUsd) failures.push(row.sku + ':price_below_floor');
    if (row.btcPayableAfterFloorUsd + 0.001 < row.priceFloorUsd) {
      failures.push(row.sku + ':btc_payable_below_floor');
    }
    if (!row.sampleHref || !/^\/samples(\/[a-z0-9-]+)?$/.test(row.sampleHref)) {
      failures.push(row.sku + ':sample_link_pattern');
    }
    if (row.sampleKind === 'category' && !sampleIds.has(row.sampleCategory)) {
      failures.push(row.sku + ':sample_category_unknown');
    }
    if (row.buyable) {
      // WP-113: a SKU fulfilled behind an existing checkout plan buys
      // through that plan; every other SKU through the plan named
      // after the SKU itself.
      if (row.checkoutHref !== checkoutHrefFor(row.checkoutPlan || row.sku)) failures.push(row.sku + ':checkout_link_pattern');
    } else if (row.checkoutHref) {
      failures.push(row.sku + ':unbuyable_opened_a_cart');
    }
    if (!row.deliveryLabel) failures.push(row.sku + ':missing_delivery_label');
    if (row.foundingAssisted && !/founding-assisted/i.test(row.deliveryLabel)) {
      failures.push(row.sku + ':missing_founding_assisted_label');
    }
  }
  for (const cluster of data.clusters) {
    if (!cluster.entrySku || !cluster.bundleCheckoutHref) failures.push(cluster.id + ':cluster_without_bundle_path');
  }
  for (const row of data.completedModules) {
    if (!row.buyableVia || !row.buyableVia.checkoutHref) failures.push(row.path + ':completed_module_without_bundle_path');
    if (row.checkoutHref) failures.push(row.path + ':module_minted_own_checkout');
  }
  for (const row of data.quoteOnly) {
    if (row.checkoutHref) failures.push(row.id + ':quote_only_opened_a_cart');
  }
  const prototype = classifyModule({ id: 'quantum-prototype', path: 'quantumPrototype.js', kind: 'file', registered: true });
  if (prototype.checkoutHref || prototype.status !== 'waitlist_quote') failures.push('prototype_policy:checkout_leaked');
  return {
    ok: failures.length === 0,
    protocol: PROTOCOL,
    shelfCount: data.shelfCount,
    buyableCount: data.buyableCount,
    clusterCount: data.clusterCount,
    completedModules: data.completedModules.length,
    quoteOnly: data.quoteOnly.length,
    failures,
  };
}

function forSku(id) {
  const key = String(id || '');
  return shelfRows().find((row) => row.sku === key) || null;
}

/** Ready-to-wire JSON handler; the registry front owns the route. */
function routeHandler(req, res) {
  const body = JSON.stringify(sheet());
  if (res && typeof res.writeHead === 'function') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(body);
    return;
  }
  if (res && typeof res.json === 'function') res.json(sheet());
}

module.exports = {
  PROTOCOL,
  QUOTE_HREF,
  SAMPLE_INDEX_HREF,
  CLUSTERS,
  clusterFor,
  classifyModule,
  sheet,
  audit,
  forSku,
  routeHandler,
};
