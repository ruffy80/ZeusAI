'use strict';

/**
 * AGENT-FIT/1.0 — Distribution to machines (Lane R, WP-170).
 *
 * The buyers increasingly send their own AI agents to shop. SERVICE-FIT/1.0
 * already publishes per-SKU fit profiles for directories; AGENT-FIT is the
 * agent-actionable layer on top of the SAME sources — never a second copy:
 *
 *   - resolvesGapClasses: the measured problem classes a service resolves
 *     (EVIDENCE-CATALOG rule triggers first, atlas scan triggers second),
 *   - qualification: a structured rule an agent can self-check against a
 *     free scan of its owner's site ("if the report shows gap X, this
 *     service applies"),
 *   - price + BILLSEM archetype, resolved live at build time,
 *   - deliveryMode: 'automated' vs 'assisted', mapped from the atlas
 *     readiness codes so assisted SKUs are labelled assisted,
 *   - entryPoints: the machine entry points to act (MCP scan/checkout/
 *     execute tools, the checkout path, and the platform-intake claim
 *     path for domain-bound services).
 *
 * Pure on require(): zero timers/handles, zero hardcoded prices. Every
 * value is derived from billing-semantics.js + public-shelf.js +
 * evidence-catalog.js + service-client-atlas.js, and checkAgentFitParity()
 * is the drift guard: it fails when a buyable SKU lacks a manifest entry
 * or a price/archetype disagrees across the sources.
 */

const PROTOCOL = 'AGENT-FIT/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const MANIFEST_PATH = '/.well-known/agent-fit.json';
const CHECK_PATH = '/api/agent-fit/check';
const SERVICE_FIT_PATH = '/.well-known/service-fit.json';
const MCP_ENDPOINT_PATH = '/api/mcp';
const SCAN_MCP_TOOL = 'zeus_free_ai_visibility_check';
const CHECKOUT_MCP_TOOL = 'zeus_create_live_checkout';
const EXECUTE_MCP_TOOL = 'zeus_execute_paid_service';
const CLAIM_PATH = '/api/platform-intake/claim';

/** Atlas readiness -> honest delivery mode. SUP execution is partly
 *  external, FA is founding-assisted, HUM requires human fulfillment:
 *  all three are 'assisted', never 'automated'. */
const DELIVERY_MODE_BY_READINESS = Object.freeze({
  AUTO: 'automated',
  'AUTO-R': 'automated',
  KIT: 'automated',
  SUP: 'assisted',
  FA: 'assisted',
  HUM: 'assisted',
});

const MULTI_GAP_TRIGGER = 'multi_gap_audit';
const MULTI_GAP_MIN = 3;

function _scanSelfCheck(gapClasses) {
  return 'Run the free scan of your owner\'s site first (MCP tool '
    + SCAN_MCP_TOOL + ' on ' + PUBLIC_ORIGIN + MCP_ENDPOINT_PATH
    + ', or the public report at ' + PUBLIC_ORIGIN + '/audit/<domain>). '
    + 'If the measured gap classes in that report include any of: '
    + gapClasses.join(', ') + ' — this service applies.';
}

function _qualificationFor({ serviceId, atlasRow, resolvesGapClasses }) {
  const triggerType = atlasRow ? atlasRow.triggerType : null;
  const atlasTriggers = atlasRow && Array.isArray(atlasRow.triggers) ? atlasRow.triggers.slice() : [];

  if (atlasTriggers.includes(MULTI_GAP_TRIGGER)) {
    return {
      type: 'scan_gap_count',
      minMeasuredGaps: MULTI_GAP_MIN,
      gapClasses: [],
      selfCheck: 'Run the free scan of your owner\'s site first (MCP tool '
        + SCAN_MCP_TOOL + ' on ' + PUBLIC_ORIGIN + MCP_ENDPOINT_PATH
        + ', or the public report at ' + PUBLIC_ORIGIN + '/audit/<domain>). '
        + 'If the report measures ' + MULTI_GAP_MIN + ' or more gap classes, '
        + 'this full audit applies.',
    };
  }
  if (resolvesGapClasses.length > 0) {
    return {
      type: 'scan_gaps_any',
      gapClasses: resolvesGapClasses.slice(),
      selfCheck: _scanSelfCheck(resolvesGapClasses),
    };
  }
  if (triggerType === 'lifecycle') {
    return {
      type: 'lifecycle_evidence',
      signals: atlasTriggers,
      selfCheck: 'No first-scan finding qualifies a prospect. This service '
        + 'applies inside an existing client lifecycle when the system '
        + 'measures one of: ' + atlasTriggers.join(', ') + '.',
    };
  }
  if (triggerType === 'first_party_telemetry') {
    return {
      type: 'first_party_telemetry',
      signals: atlasTriggers,
      selfCheck: 'Qualification is measured on ZeusAI first-party usage '
        + 'telemetry for your own agent/client identity ('
        + atlasTriggers.join(', ') + '); it is not offered from a site scan.',
    };
  }
  if (triggerType === 'inbound_only') {
    return {
      type: 'inbound_only',
      signals: atlasTriggers,
      selfCheck: 'Inbound only: this service is sold on the buyer\'s own '
        + 'request and is never qualified or offered from a scan or signal.',
    };
  }
  // public_signal + build_posting rows: a named public signal, never a scan.
  return {
    type: 'public_signal',
    signals: atlasTriggers,
    selfCheck: 'No scan finding qualifies a prospect for this service. It '
      + 'applies when the named public signal is observed: '
      + (atlasTriggers.join(', ') || 'a posted request naming this need') + '.',
  };
}

/**
 * Build the AGENT-FIT manifest. Accepts optional injected deps for
 * hermetic testing (same pattern as service-fit-manifest.js).
 */
function buildAgentFitManifest(opts = {}) {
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

    // Measured problem classes this service resolves: EVIDENCE-CATALOG
    // rule triggers are canonical; atlas scan triggers are the fallback
    // for scan-qualified SKUs without an evidence rule. The pseudo
    // trigger 'multi_gap_audit' is a count rule, not a gap class.
    let resolvesGapClasses = [];
    if (rule && Array.isArray(rule.triggers) && rule.triggers.length) {
      resolvesGapClasses = rule.triggers.slice();
    } else if (atlasRow && (atlasRow.triggerType === 'scan_finding' || atlasRow.triggerType === 'portfolio')) {
      resolvesGapClasses = (atlasRow.triggers || []).filter((t) => t !== MULTI_GAP_TRIGGER);
    }

    const readiness = atlasRow ? atlasRow.readiness : null;
    const deliveryMode = readiness ? (DELIVERY_MODE_BY_READINESS[readiness] || null) : null;
    const triggerType = atlasRow ? atlasRow.triggerType : null;
    const domainBound = triggerType === 'scan_finding' || triggerType === 'lifecycle' || triggerType === 'portfolio';
    const checkoutPath = raw.ctaHref || `/checkout/?plan=${encodeURIComponent(serviceId)}`;

    services.push({
      serviceId,
      title: String(raw.title || serviceId),
      resolvesGapClasses,
      qualification: _qualificationFor({ serviceId, atlasRow, resolvesGapClasses }),
      price: {
        currency: 'USD',
        listPriceUsd,
        btcPriceUsd,
        billingArchetype: bEntry.archetype,
        billingModel: (rule && rule.billingModel) || (raw.billing === 'monthly' ? 'prepaid_30d_term' : 'one-time'),
        enforcement: bEntry.enforcement || 'NONE',
        declaration: bEntry.declaration || null,
      },
      delivery: {
        mode: deliveryMode,
        readiness,
        honestyNote: (rule && rule.honestyNote) || (atlasRow && atlasRow.honestyNote) || null,
      },
      entryPoints: {
        scan: {
          mcpTool: SCAN_MCP_TOOL,
          mcpEndpoint: `${PUBLIC_ORIGIN}${MCP_ENDPOINT_PATH}`,
          reportUrlTemplate: `${PUBLIC_ORIGIN}/audit/<domain>`,
        },
        act: {
          mcpTool: CHECKOUT_MCP_TOOL,
          executeMcpTool: EXECUTE_MCP_TOOL,
          mcpEndpoint: `${PUBLIC_ORIGIN}${MCP_ENDPOINT_PATH}`,
          checkoutPath,
          checkoutUrl: `${PUBLIC_ORIGIN}${checkoutPath}`,
          claimPath: domainBound ? CLAIM_PATH : null,
          claimMethod: domainBound ? 'POST' : null,
        },
      },
      family: atlasRow ? atlasRow.family : null,
      entryOfferId: atlasRow ? atlasRow.entryOfferId : null,
    });
  }

  services.sort((a, b) => (a.price.listPriceUsd - b.price.listPriceUsd) || a.serviceId.localeCompare(b.serviceId));

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date(nowMs).toISOString(),
    sourceOfTruth: ['billing-semantics.js', 'public-shelf.js', 'evidence-catalog.js', 'service-client-atlas.js'],
    derivedFrom: {
      serviceFitManifest: SERVICE_FIT_PATH,
      note: 'AGENT-FIT/1.0 is the agent-actionable layer over SERVICE-FIT/1.0 sources: qualification rules, delivery mode and machine entry points. Fit profiles themselves live in the service-fit document; nothing here is a hand-maintained copy.',
    },
    selfCheck: {
      endpoint: `${PUBLIC_ORIGIN}${CHECK_PATH}`,
      method: 'GET',
      params: { gaps: 'comma-separated measured gap classes from a scan report', domain: 'optional domain the gaps were measured on' },
    },
    rules: {
      evidenceOnly: true,
      zeroQualificationWithoutMeasuredGaps: true,
      pricesResolvedLive: true,
      assistedLabelledAssisted: true,
    },
    serviceCount: services.length,
    services,
  };
}

/**
 * Drift guard: every buyable BILLSEM SKU must have exactly one manifest
 * entry whose price and archetype agree with the registry and the shelf.
 * Returns { ok, errors } with stable error codes (atlas-guard pattern).
 */
function checkAgentFitParity(opts = {}) {
  const billing = opts.billing || require('./billing-semantics');
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();
  const manifest = opts.manifest || buildAgentFitManifest(opts);
  const shelfById = new Map();
  for (const row of shelfRows) {
    if (row && row.id) shelfById.set(row.id, row);
  }
  const entryById = new Map();
  for (const s of manifest.services || []) entryById.set(s.serviceId, s);

  const errors = [];
  for (const [serviceId, bEntry] of Object.entries(billing.SKUS || {})) {
    const raw = shelfById.get(serviceId);
    if (!raw || raw.buyable === false) continue;
    const shelfPrice = Number(raw.priceUsd != null ? raw.priceUsd : raw.priceUSD);
    if (!Number.isFinite(shelfPrice) || shelfPrice <= 0) continue;
    const entry = entryById.get(serviceId);
    if (!entry) {
      errors.push(`missing_manifest_entry:${serviceId}`);
      continue;
    }
    if (entry.price.listPriceUsd !== shelfPrice) {
      errors.push(`price_drift:${serviceId}:manifest ${entry.price.listPriceUsd} != shelf ${shelfPrice}`);
    }
    if (Number.isFinite(Number(bEntry.priceUSD)) && entry.price.listPriceUsd !== Number(bEntry.priceUSD)) {
      errors.push(`price_drift:${serviceId}:manifest ${entry.price.listPriceUsd} != registry ${bEntry.priceUSD}`);
    }
    if (entry.price.billingArchetype !== bEntry.archetype) {
      errors.push(`archetype_drift:${serviceId}:manifest ${entry.price.billingArchetype} != registry ${bEntry.archetype}`);
    }
  }
  for (const entry of manifest.services || []) {
    if (!Object.prototype.hasOwnProperty.call(billing.SKUS || {}, entry.serviceId)) {
      errors.push(`manifest_entry_not_in_registry:${entry.serviceId}`);
    }
  }
  return { ok: errors.length === 0, errors, serviceCount: (manifest.services || []).length };
}

/**
 * Agent self-check: given a domain's public audit gap classes, return the
 * manifest entries that qualify — and nothing unqualified. Qualification
 * is pure gap matching over the manifest; the offer-grade subset is
 * cross-checked through the EXISTING evidence path (evidence-catalog
 * selectOffers over a synthetic audit built from the same gap classes),
 * which stays the one offer engine — no new offer logic lives here.
 * Prices always come from the live manifest built at call time.
 */
function qualifyByGaps(gapIds, opts = {}) {
  const gaps = Array.from(new Set(
    (Array.isArray(gapIds) ? gapIds : String(gapIds || '').split(','))
      .map((g) => String(g || '').trim())
      .filter(Boolean)
  ));
  const manifest = opts.manifest || buildAgentFitManifest(opts);
  const domain = String(opts.domain || '').trim() || null;

  const qualified = [];
  for (const entry of manifest.services || []) {
    const q = entry.qualification || {};
    if (q.type === 'scan_gaps_any') {
      const matched = (q.gapClasses || []).filter((g) => gaps.includes(g));
      if (matched.length) qualified.push({ ...entry, matchedGapClasses: matched });
    } else if (q.type === 'scan_gap_count') {
      if (gaps.length >= (q.minMeasuredGaps || MULTI_GAP_MIN)) {
        qualified.push({ ...entry, matchedGapClasses: gaps.slice() });
      }
    }
  }

  let offerReadyServiceIds = [];
  try {
    const evidence = opts.evidence || require('./evidence-catalog');
    const offers = evidence.selectOffers({
      domain: domain || '',
      audit: { domain: domain || '', host: domain || '', scannedAt: new Date().toISOString() },
      findings: gaps.map((g) => ({ gapId: g, issue: g })),
    });
    offerReadyServiceIds = (offers || []).map((o) => o.serviceId);
  } catch (_) {
    offerReadyServiceIds = [];
  }
  for (const entry of qualified) {
    entry.offerReady = offerReadyServiceIds.includes(entry.serviceId);
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    domain,
    gapClasses: gaps,
    qualifiedCount: qualified.length,
    qualified,
    offerReadyServiceIds,
    note: 'Qualification is measured-evidence only: an entry appears solely because one of its registered gap classes was measured, or the measured gap count met its registered threshold. offerReady marks the subset the evidence offer engine (selectOffers, max-3, margin/cost-cap gated) would offer today; qualification alone is not an offer.',
  };
}

/** llms.txt discovery lines (sovereign-extensions spread pattern). */
function llmsLines(domain) {
  const d = String(domain || PUBLIC_ORIGIN).replace(/\/+$/, '');
  return [
    `- Agent fit manifest (AGENT-FIT/1.0, per-SKU qualification rules an AI agent can self-check against a free scan, live prices, honest delivery mode, MCP/checkout/claim entry points): ${d}${MANIFEST_PATH}`,
    `- Agent self-check (returns exactly the SKUs qualified by a domain's measured gap classes, nothing unqualified): ${d}${CHECK_PATH}?gaps=<comma-separated gap classes>&domain=<domain>`,
  ];
}

module.exports = {
  PROTOCOL,
  MANIFEST_PATH,
  CHECK_PATH,
  SERVICE_FIT_PATH,
  DELIVERY_MODE_BY_READINESS,
  buildAgentFitManifest,
  checkAgentFitParity,
  qualifyByGaps,
  llmsLines,
};
