'use strict';

/**
 * SERVICE-FIT/1.0 — Machine-readable client-fit profiles (Atlas I-3) +
 * matched-service shelf helper for public audit reports (Atlas I-2).
 *
 * Pure on require(): zero timers/handles, zero hardcoded prices.
 * Always derives live prices/floors from public-shelf.js + billing-semantics.js
 * + evidence-catalog.js so AI agents and directories stay in exact parity.
 */

const PROTOCOL = 'SERVICE-FIT/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function _cleanRef(code) {
  const s = String(code || '').trim();
  return /^[A-Za-z0-9_-]{3,40}$/.test(s) ? s : '';
}

function _appendRef(href, refCode) {
  const clean = _cleanRef(refCode);
  if (!clean || !href) return href;
  const sep = href.includes('?') ? '&' : '?';
  return `${href}${sep}ref=${encodeURIComponent(clean)}`;
}

/**
 * Build the machine-readable service-fit catalog for AI agents & directories.
 * Accepts optional injected deps for hermetic testing.
 */
function buildServiceFitManifest(opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const billing = opts.billing || require('./billing-semantics');
  const evidence = opts.evidence || require('./evidence-catalog');
  const atlas = opts.atlas !== undefined ? opts.atlas : require('./service-client-atlas');
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();

  const shelfById = new Map();
  for (const row of shelfRows) {
    if (row && row.id) shelfById.set(row.id, row);
  }
  const ruleById = new Map();
  for (const rule of (evidence.EVIDENCE_RULES || [])) {
    if (rule && rule.serviceId) ruleById.set(rule.serviceId, rule);
  }

  const services = [];
  for (const [serviceId, bEntry] of Object.entries(billing.SKUS || {})) {
    const raw = shelfById.get(serviceId);
    if (!raw || raw.buyable === false) continue;
    const listPriceUsd = Number(raw.priceUsd != null ? raw.priceUsd : raw.priceUSD);
    if (!Number.isFinite(listPriceUsd) || listPriceUsd <= 0) continue;
    const btcPriceUsd = Number.isFinite(Number(raw.priceBtcPayUsd))
      ? Number(raw.priceBtcPayUsd)
      : Math.round(listPriceUsd * 0.9 * 100) / 100;
    const rule = ruleById.get(serviceId) || null;
    const atlasRow = atlas ? atlas.getAtlasRow(serviceId) : null;
    const triggers = rule && Array.isArray(rule.triggers)
      ? rule.triggers.slice()
      : (rule && Array.isArray(rule.triggerKinds) ? rule.triggerKinds.slice() : []);

    services.push({
      serviceId,
      title: String(raw.title || serviceId),
      archetype: bEntry.archetype,
      enforcement: bEntry.enforcement || 'NONE',
      declaration: bEntry.declaration || null,
      listPriceUsd,
      btcPriceUsd,
      billingModel: (rule && rule.billingModel) || (raw.billing === 'monthly' ? 'prepaid_30d_term' : 'one-time'),
      triggers,
      role: rule ? rule.role : null,
      costCapEnforced: rule ? rule.costCapEnforced !== false : null,
      honestyNote: (rule && rule.honestyNote) || (atlasRow && atlasRow.honestyNote) || null,
      family: atlasRow ? atlasRow.family : null,
      readiness: atlasRow ? atlasRow.readiness : null,
      idealClient: atlasRow ? atlasRow.idealClient : null,
      need: atlasRow ? atlasRow.need : null,
      triggerType: atlasRow ? atlasRow.triggerType : null,
      atlasTriggers: atlasRow ? atlasRow.triggers.slice() : [],
      entryOfferId: atlasRow ? atlasRow.entryOfferId : null,
      channels: atlasRow ? atlasRow.channels.slice() : [],
      primaryMllChannel: atlasRow ? atlasRow.primaryMllChannel : null,
      geoPriority: atlasRow ? atlasRow.geoPriority : null,
      coldOutreachAllowed: atlasRow ? atlasRow.coldOutreachAllowed : null,
      checkoutPath: raw.ctaHref || `/checkout/?plan=${encodeURIComponent(serviceId)}`,
      checkoutUrl: `${PUBLIC_ORIGIN}${raw.ctaHref || `/checkout/?plan=${encodeURIComponent(serviceId)}`}`,
      sampleUrl: raw.sampleUrl ? `${PUBLIC_ORIGIN}${raw.sampleUrl}` : null,
    });
  }

  services.sort((a, b) => (a.listPriceUsd - b.listPriceUsd) || a.serviceId.localeCompare(b.serviceId));

  return {
    ok: true,
    protocol: PROTOCOL,
    atlasVersion: atlas ? atlas.ATLAS_VERSION : null,
    agentFit: {
      protocol: 'AGENT-FIT/1.0',
      manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-fit.json`,
      selfCheckUrl: `${PUBLIC_ORIGIN}/api/agent-fit/check`,
      note: 'Agent-actionable layer over the same sources: per-SKU qualification rules an agent can self-check against a free scan, honest delivery mode, and machine entry points (MCP tools, checkout, claim). Cross-reference only — no fit data is duplicated there.',
    },
    generatedAt: new Date(nowMs).toISOString(),
    sourceOfTruth: ['billing-semantics.js', 'public-shelf.js', 'evidence-catalog.js', 'service-client-atlas.js'],
    rules: {
      evidenceOnly: true,
      maxOffersPerAudit: evidence.MAX_OFFERS || 3,
      zeroOffersWithoutFindings: true,
      btcDiscountPctDefault: 10,
      merchantNote: 'List price on card; Bitcoin pays 10% under list. Digital file delivery is $0.',
    },
    serviceCount: services.length,
    services,
  };
}

/**
 * ATLAS-CORE/1.0: match a buyer/prospect need profile to exact live SKUs.
 */
function matchClientNeeds(query = {}, opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  return atlas.matchServicesToClient(query, opts);
}

/**
 * Atlas I-2: attach the evidence-only matched-service shelf (max 3 offers)
 * to a public audit report, optionally forwarding a validated ARP referral code.
 */
function attachMatchedShelf(input = {}) {
  const evidence = input.evidence || require('./evidence-catalog');
  const offers = evidence.selectOffers({
    domain: input.domain,
    audit: input.audit,
    findings: input.findings,
    memory: input.memory,
    purchases: input.purchases,
    ownedFixActive: input.ownedFixActive,
    ownedMonitor: input.ownedMonitor,
    shelf: input.shelf,
  });

  const refCode = _cleanRef(input.refCode);
  return {
    protocol: PROTOCOL,
    surface: 'public_audit_matched_shelf',
    domain: String(input.domain || '').trim() || null,
    referralApplied: Boolean(refCode),
    offerCount: offers.length,
    offers: offers.map((o) => {
      const basePath = o.checkoutPath || o.url || `/checkout/?plan=${encodeURIComponent(o.serviceId)}`;
      const withRef = _appendRef(basePath, refCode);
      return {
        serviceId: o.serviceId,
        title: o.title,
        listPriceUsd: o.listPriceUsd,
        btcPriceUsd: o.btcPriceUsd,
        billingModel: o.billingModel,
        reason: o.reason,
        evidence: o.evidence,
        honestyNote: o.honestyNote || null,
        checkoutPath: withRef,
        checkoutUrl: `${PUBLIC_ORIGIN}${withRef}`,
      };
    }),
  };
}

module.exports = {
  PROTOCOL,
  buildServiceFitManifest,
  matchClientNeeds,
  attachMatchedShelf,
};
