'use strict';

/**
 * VALUE-COMPARE/1.0 (WP-152) — the permanent client-visible
 * "human programmer vs ZeusAI" comparison.
 *
 * Owner directive (2027-01-01): every current and future client must
 * SEE, for the problems measured on their own site, what a human
 * programmer would charge and how long a human would take — next to
 * what ZeusAI charges and how fast the ZeusAI machinery runs. The
 * comparison is a sales surface, but it obeys the same evidence law
 * as everything else in the companion stack:
 *
 *   - NO measured findings -> NO comparison. Rows are emitted only
 *     for findings on a dated scan of the client's own domain.
 *   - A finding whose fix class has no registered benchmark is
 *     OMITTED, never estimated.
 *   - Human figures are TYPICAL MARKET RANGES from the registered
 *     benchmark table below — every figure carries its source label
 *     and as-of date in the payload. They are not quotes.
 *   - ZeusAI prices are read LIVE from the catalog at build time
 *     (the companion's own offers first, the unified catalog second);
 *     nothing is priced from this file. A finding whose fixing
 *     service cannot be priced live is omitted, never priced from
 *     memory.
 *   - ZeusAI times come ONLY from machinery constants named in
 *     MACHINERY_TIMES: the free scan runs in the same visit; catalog
 *     `deliveryMinutes` (instant-catalog.js, surfaced by
 *     unified-catalog.byId) is the production clock of the instant
 *     SKUs; DFYWATCH/1.0 verification is the dfy-automation.js
 *     cadence (first re-scan within a day of install — enroll()
 *     sets nextRunAt to the enrollment time and the install signal
 *     prioritises the next watcher pass — then CHECK_EVERY_MS =
 *     3 days inside WINDOW_MS = 45 days). Where no constant states
 *     a time, the row says "automated production" and claims no
 *     number.
 *   - Totals are sums of the row ranges (human side) and of the
 *     DISTINCT ZeusAI services used (ZeusAI side) — nothing else.
 *   - The buyer-install caveat travels with the payload whenever a
 *     Fix Pack / DFY row is present: those packs are delivered as a
 *     ready-to-publish bundle the buyer installs on their own host;
 *     ZeusAI never asks for hosting or CMS credentials.
 *
 * Pure and deterministic, fail-soft by contract (same as the rest of
 * COMPANION/1.0): the public generator never throws; a missing data
 * source degrades to an empty comparison, never to an invented one.
 * Deps (catalog lookup) are injectable for tests.
 */

const PROTOCOL = 'VALUE-COMPARE/1.0';
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const RESEARCH_AS_OF = '2027-01-01';

/**
 * The ONLY sources of ZeusAI-side time claims. Every numeric time in
 * a generated payload traces to one of these constants (or to the
 * live catalog's deliveryMinutes field, named here) — the suite
 * asserts this.
 */
const MACHINERY_TIMES = Object.freeze({
  // ACME/1.0 free scan: runs while the visitor is on the audit page.
  FREE_SCAN_LABEL: 'in the same visit',
  FREE_SCAN_SOURCE: 'ACME/1.0 free measured scan (runs in the same visit)',
  // instant-catalog.js deliveryMinutes, surfaced by unified-catalog.byId.
  CATALOG_MINUTES_FIELD: 'deliveryMinutes',
  CATALOG_MINUTES_SOURCE: 'catalog deliveryMinutes (instant-catalog.js)',
  // Fix production starts from the payment confirmation event
  // (pay-fulfill delivery hook); no queue, no briefing round.
  FIX_PRODUCTION_BASIS: 'production starts on payment confirmation',
  // DFYWATCH/1.0 — dfy-automation.js: enroll() sets nextRunAt to the
  // enrollment time and the install signal prioritises the next
  // watcher pass (first re-scan within a day), then CHECK_EVERY_MS.
  DFYWATCH_FIRST_RESCAN_WITHIN_DAYS: 1,
  DFYWATCH_CHECK_EVERY_DAYS: 3, // CHECK_EVERY_MS = 3 * DAY_MS
  DFYWATCH_WINDOW_DAYS: 45, // WINDOW_MS = 45 * DAY_MS
  DFYWATCH_SOURCE: 'DFYWATCH/1.0 (dfy-automation.js CHECK_EVERY_MS / WINDOW_MS)',
  AUTOMATED_LABEL: 'automated production',
});

const BUYER_INSTALL_CAVEAT = 'Fix Pack and DFY packs are delivered as a ready-to-publish bundle you install on your own host (one-command deploy script included); ZeusAI never asks for your hosting or CMS credentials. After install, verification is automatic: dated re-scans check each fix and a signed Proof-of-Fix receipt is issued for what measures closed.';

const AUTONOMOUS_NOTE = 'ZeusAI is an autonomous AI system: the scan, the fix production and the verification re-scans run without a human programmer in the loop.';

/**
 * Human market rate table (researched 2027-01-01). Source label and
 * as-of date are carried in the data and rendered in the payload —
 * a figure without both is a bug, and the suite fails on it.
 */
const HUMAN_RATE_TABLE = Object.freeze([
  { id: 'shopify_dev_upwork_median', label: 'Shopify developer, global median', rateLowUsd: 15, rateHighUsd: 29, unit: 'hour', source: 'Upwork — Shopify developer cost page', asOf: 'Dec 2026' },
  { id: 'shopify_dev_upwork_expert', label: 'Shopify developer, expert tier', rateLowUsd: 95, rateHighUsd: 95, unit: 'hour', source: 'Upwork — Shopify developer cost page', asOf: 'Dec 2026' },
  { id: 'vetted_freelance_storetasker', label: 'Vetted Shopify freelancer (top tier $80–120+)', rateLowUsd: 40, rateHighUsd: 75, unit: 'hour', source: 'Storetasker — vetted freelance Shopify developer rates', asOf: 'Apr 2026' },
  { id: 'australia_local_freelancer', label: 'Australia local capable freelancer (A$70–150/hr)', rateLowUsd: 70, rateHighUsd: 150, unit: 'hour', currency: 'AUD', source: 'ecommercecircle.com.au — Australian Shopify developer rates', asOf: 'Nov 2026' },
  { id: 'schema_seo_specialist', label: 'Schema / technical-SEO specialist', rateLowUsd: 80, rateHighUsd: 150, unit: 'hour', source: 'Intelicrawl — schema & technical SEO specialist rates', asOf: 'Dec 2026' },
  { id: 'seo_freelancer_ahrefs', label: 'SEO freelancer, average', rateLowUsd: 71.59, rateHighUsd: 71.59, unit: 'hour', source: 'Ahrefs survey, 439 providers', asOf: 'Dec 2026' },
  { id: 'seo_agency_ahrefs', label: 'SEO agency, average', rateLowUsd: 98.9, rateHighUsd: 98.9, unit: 'hour', source: 'Ahrefs survey, 439 providers', asOf: 'Dec 2026' },
]);

/**
 * Registered per-fix-class human benchmarks (researched 2027-01-01,
 * on the rate table above). hoursLow/hoursHigh are null where the
 * research basis is a priced service range rather than an hourly
 * engagement — the generator never derives hours from prices.
 * elapsedDays* are the elapsed-calendar representation of
 * elapsedLabel, used only for the sequential totals row.
 */
const BENCHMARKS = Object.freeze({
  structured_data_unification: Object.freeze({
    label: 'Unify split product structured data into one complete Product entity (price + reviews + breadcrumbs)',
    human: Object.freeze({
      hoursLow: 2, hoursHigh: 4,
      priceLowUsd: 160, priceHighUsd: 600,
      elapsedLabel: '~2 weeks', elapsedDaysLow: 14, elapsedDaysHigh: 14,
    }),
    sources: Object.freeze([
      { label: 'Intelicrawl — schema/technical-SEO specialist rates ($80–150/hr)', asOf: 'Dec 2026' },
    ]),
  }),
  h1_theme_semantics: Object.freeze({
    label: 'Fix theme H1 semantics (exactly one text-bearing H1 matching buyer intent)',
    human: Object.freeze({
      hoursLow: 0.5, hoursHigh: 1,
      priceLowUsd: 20, priceHighUsd: 150,
      elapsedLabel: '2–5 days', elapsedDaysLow: 2, elapsedDaysHigh: 5,
    }),
    sources: Object.freeze([
      { label: 'Upwork — Shopify developer cost page', asOf: 'Dec 2026' },
      { label: 'Storetasker — vetted freelance Shopify developer rates', asOf: 'Apr 2026' },
    ]),
  }),
  collection_copy: Object.freeze({
    label: 'Write collection copy (300–500 words, buyer-intent aligned)',
    human: Object.freeze({
      hoursLow: null, hoursHigh: null,
      priceLowUsd: 100, priceHighUsd: 300,
      elapsedLabel: '3–7 days', elapsedDaysLow: 3, elapsedDaysHigh: 7,
    }),
    sources: Object.freeze([
      { label: 'Freelance marketplace rates for SEO collection copywriting', asOf: RESEARCH_AS_OF },
    ]),
  }),
  llms_txt_authoring: Object.freeze({
    label: 'Author an llms.txt that actually indexes the store (vetted Pro tier $100)',
    human: Object.freeze({
      hoursLow: null, hoursHigh: null,
      priceLowUsd: 10, priceHighUsd: 100,
      elapsedLabel: '2–5 days', elapsedDaysLow: 2, elapsedDaysHigh: 5,
    }),
    sources: Object.freeze([
      { label: 'Marketplace llms.txt authoring services (vetted Pro tier $100)', asOf: RESEARCH_AS_OF },
    ]),
  }),
  faq_block_schema: Object.freeze({
    label: 'Add a buyer-question FAQ block with FAQPage schema',
    human: Object.freeze({
      hoursLow: null, hoursHigh: null,
      priceLowUsd: 99, priceHighUsd: 250,
      elapsedLabel: '2–5 days', elapsedDaysLow: 2, elapsedDaysHigh: 5,
    }),
    sources: Object.freeze([
      { label: 'Marketplace FAQ block + schema implementation services', asOf: RESEARCH_AS_OF },
    ]),
  }),
  full_audit: Object.freeze({
    label: 'Full human SEO / AI-search / security audit service',
    human: Object.freeze({
      hoursLow: null, hoursHigh: null,
      priceLowUsd: 500, priceHighUsd: 3500,
      elapsedLabel: '3–7+ business days', elapsedDaysLow: 3, elapsedDaysHigh: 7,
    }),
    sources: Object.freeze([
      { label: 'Human SEO/technical audit services (freelance & agency)', asOf: RESEARCH_AS_OF },
      { label: 'Ahrefs survey, 439 providers', asOf: 'Dec 2026' },
    ]),
  }),
});

/** ACME gap id -> benchmark fix class (static classes only). */
const GAP_FIX_CLASS = Object.freeze({
  structured_jsonld: 'structured_data_unification',
  single_h1: 'h1_theme_semantics',
  llms_txt_present: 'llms_txt_authoring',
});

/** The audit SKU compared by the full_audit row. */
const AUDIT_SERVICE_ID = 'instant-website-audit';
const FIX_PACK_SERVICE_ID = 'instant-ai-fix-pack';
const DFY_SERVICE_IDS = Object.freeze([
  'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
]);

/**
 * Fallback fixing service per gap when no companion offer covers the
 * gap (e.g. the offer cap cut it, or a fix is already owned). Mirrors
 * evidence-catalog.js EVIDENCE_RULES / client-companion.js GAP_REPAIR
 * coverage: the llms.txt gap has a dedicated Express SKU, the thin
 * content gap has the one-time content pack, and every other fixable
 * ACME gap is covered by the Fix Pack. The price still comes from
 * the live catalog — this map names services, never prices.
 */
const FIX_SERVICE_BY_GAP = Object.freeze({
  llms_txt_present: 'instant-llms-express',
  thin_content_no_faq: 'instant-seo-content-pack',
});
const FIX_PACK_GAPS = Object.freeze([
  'llms_txt_present', 'robots_txt_ai_crawlers', 'sitemap_present',
  'structured_jsonld', 'canonical_present', 'meta_description',
  'title_present', 'single_h1', 'og_social_cards',
  'security_hsts', 'security_csp',
]);

/**
 * The benchmark fix class of one measured finding, or null when the
 * finding's class is not registered (row omitted, never estimated).
 * thin_content_no_faq is resolved from the detector's own measured
 * fields: hasFaq === true means the copy is thin but FAQ markup
 * exists (a copy problem); hasFaq === false means the FAQ block is
 * the missing piece. When the flag was not carried through, the
 * detector's own issue text is the fallback signal.
 */
function classForFinding(finding) {
  if (!finding) return null;
  const id = String(finding.gapId || finding.id || '');
  if (id === 'thin_content_no_faq') {
    if (typeof finding.hasFaq === 'boolean') {
      return finding.hasFaq ? 'collection_copy' : 'faq_block_schema';
    }
    return /without FAQ/i.test(String(finding.issue || '')) ? 'faq_block_schema' : 'collection_copy';
  }
  return GAP_FIX_CLASS[id] || null;
}

function fallbackServiceIdForGap(gapId) {
  if (FIX_SERVICE_BY_GAP[gapId]) return FIX_SERVICE_BY_GAP[gapId];
  if (FIX_PACK_GAPS.includes(gapId)) return FIX_PACK_SERVICE_ID;
  return null;
}

function isBuyerInstallService(serviceId) {
  return serviceId === FIX_PACK_SERVICE_ID || DFY_SERVICE_IDS.includes(serviceId);
}

function defaultCatalogById(id) {
  try {
    const catalog = require('./unified-catalog');
    const svc = catalog.byId(id);
    return svc && svc.id ? svc : null;
  } catch (_) {
    return null;
  }
}

function catalogPrice(svc) {
  if (!svc) return null;
  const price = Number(svc.priceUSD != null ? svc.priceUSD : svc.priceUsd);
  return Number.isFinite(price) && price > 0 ? price : null;
}

function catalogMinutes(svc) {
  if (!svc) return null;
  const minutes = Number(svc[MACHINERY_TIMES.CATALOG_MINUTES_FIELD]);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

/** ZeusAI time view for one fixing service, from machinery constants only. */
function zeusTimeFor(serviceId, svc) {
  const minutes = catalogMinutes(svc);
  const production = minutes != null
    ? {
      kind: 'catalog_minutes',
      minutes,
      label: 'produced in ~' + minutes + ' min (' + MACHINERY_TIMES.FIX_PRODUCTION_BASIS + ')',
      source: MACHINERY_TIMES.CATALOG_MINUTES_SOURCE,
    }
    : {
      kind: 'automated',
      minutes: null,
      label: MACHINERY_TIMES.AUTOMATED_LABEL + ' (' + MACHINERY_TIMES.FIX_PRODUCTION_BASIS + ')',
      source: null,
    };
  const verification = isBuyerInstallService(serviceId)
    ? {
      label: 'first verification re-scan within a day of install, then every '
        + MACHINERY_TIMES.DFYWATCH_CHECK_EVERY_DAYS + ' days, up to '
        + MACHINERY_TIMES.DFYWATCH_WINDOW_DAYS + ' days',
      firstWithinDays: MACHINERY_TIMES.DFYWATCH_FIRST_RESCAN_WITHIN_DAYS,
      everyDays: MACHINERY_TIMES.DFYWATCH_CHECK_EVERY_DAYS,
      windowDays: MACHINERY_TIMES.DFYWATCH_WINDOW_DAYS,
      source: MACHINERY_TIMES.DFYWATCH_SOURCE,
    }
    : null;
  return { production, verification };
}

function humanView(fixClass) {
  const bench = BENCHMARKS[fixClass];
  if (!bench) return null;
  return {
    label: bench.label,
    hoursLow: bench.human.hoursLow,
    hoursHigh: bench.human.hoursHigh,
    priceLowUsd: bench.human.priceLowUsd,
    priceHighUsd: bench.human.priceHighUsd,
    elapsedLabel: bench.human.elapsedLabel,
    elapsedDaysLow: bench.human.elapsedDaysLow,
    elapsedDaysHigh: bench.human.elapsedDaysHigh,
    sources: bench.sources.map((s) => ({ label: s.label, asOf: s.asOf })),
  };
}

function methodologyFor(rows) {
  const seen = new Set();
  const sources = [];
  const addSource = (s) => {
    const key = s.label + '|' + s.asOf;
    if (seen.has(key)) return;
    seen.add(key);
    sources.push({ label: s.label, asOf: s.asOf });
  };
  for (const entry of HUMAN_RATE_TABLE) addSource({ label: entry.source, asOf: entry.asOf });
  for (const row of rows) {
    for (const s of row.human.sources) addSource(s);
  }
  return {
    basis: 'Human figures are typical market ranges for a freelance specialist or agency, researched '
      + RESEARCH_AS_OF + ' from the sources below — not quotes. Your actual quotes vary by provider, region and queue.',
    sources,
    rateTable: HUMAN_RATE_TABLE.map((e) => Object.assign({}, e)),
    elapsedNote: 'Human elapsed ranges include provider queue, briefing and revision cycles; the totals row sums them as one provider working sequentially.',
    hoursNote: 'Hour ranges are shown only where the research basis is an hourly engagement; priced-service benchmarks carry no derived hours.',
    buyerInstallCaveat: BUYER_INSTALL_CAVEAT,
    autonomousNote: AUTONOMOUS_NOTE,
  };
}

function emptyComparison(domain) {
  return {
    protocol: PROTOCOL,
    domain: domain || null,
    generated: false,
    rows: [],
    totals: null,
    buyerInstallCaveat: null,
    methodology: methodologyFor([]),
  };
}

/**
 * Build the comparison for one domain.
 *
 * input: {
 *   domain?, audit?, findings?: [{ gapId|id, issue, hasFaq?, wordCount? }],
 *   offers?:   companion offers ([{ serviceId, title, priceUSD, url, coversGapIds }]),
 *   catalogById?: (id) => live catalog entry (defaults to unified-catalog),
 * }
 *
 * Returns the empty comparison when there are no measured findings.
 * Never throws.
 */
function buildValueComparison(input) {
  const domain = input && input.domain ? String(input.domain) : null;
  try {
    const opts = input || {};
    const findings = Array.isArray(opts.findings) ? opts.findings : [];
    if (!findings.length) return emptyComparison(domain);
    const catalogById = typeof opts.catalogById === 'function' ? opts.catalogById : defaultCatalogById;
    const offers = Array.isArray(opts.offers) ? opts.offers : [];

    const svcCache = new Map();
    const svcFor = (id) => {
      if (!id) return null;
      if (!svcCache.has(id)) {
        let svc = null;
        try { svc = catalogById(id); } catch (_) { svc = null; }
        svcCache.set(id, svc && svc.id ? svc : null);
      }
      return svcCache.get(id);
    };

    const rows = [];
    const findingRows = [];

    const seenGaps = new Set();
    for (const finding of findings) {
      const gapId = String((finding && (finding.gapId || finding.id)) || '');
      if (!gapId || seenGaps.has(gapId)) continue;
      seenGaps.add(gapId);
      const fixClass = classForFinding(finding);
      if (!fixClass || !BENCHMARKS[fixClass]) continue; // unknown class -> omitted, never estimated

      // The ZeusAI service that fixes it: the companion's own offer
      // covering this gap first (that is what the client is actually
      // offered), the registered fallback service second. The price
      // is the offer's live catalog price, or the live catalog price
      // of the fallback service — never a number from this file.
      let serviceId = null;
      let title = null;
      let price = null;
      let url = null;
      const offer = offers.find((o) => o && Array.isArray(o.coversGapIds) && o.coversGapIds.includes(gapId));
      if (offer && offer.serviceId) {
        const svc = svcFor(offer.serviceId);
        const offerPrice = Number(offer.priceUSD);
        price = Number.isFinite(offerPrice) && offerPrice > 0 ? offerPrice : catalogPrice(svc);
        if (price != null) {
          serviceId = String(offer.serviceId);
          title = String(offer.title || (svc && svc.title) || serviceId);
          url = offer.url ? String(offer.url) : null;
        }
      }
      if (!serviceId) {
        const fallbackId = fallbackServiceIdForGap(gapId);
        const svc = fallbackId ? svcFor(fallbackId) : null;
        const fallbackPrice = catalogPrice(svc);
        if (svc && fallbackPrice != null) {
          serviceId = fallbackId;
          title = String(svc.title || fallbackId);
          price = fallbackPrice;
          url = null;
        }
      }
      if (!serviceId) continue; // cannot price it live -> no row, never an invented price

      const svc = svcFor(serviceId);
      findingRows.push({
        kind: 'fix',
        gapId,
        fixClass,
        finding: String(finding.issue || gapId),
        human: humanView(fixClass),
        zeus: {
          serviceId,
          title,
          priceUsd: price,
          url: url || ('/checkout?service=' + serviceId),
          time: zeusTimeFor(serviceId, svc),
          buyerInstall: isBuyerInstallService(serviceId),
        },
      });
    }

    if (!findingRows.length) return emptyComparison(domain);

    // The audit row: a measured audit exists (the findings came from
    // one) AND at least one finding produced a comparable row, so the
    // human audit service is part of the honest comparison. It never
    // stands alone — a comparison with no comparable finding behind
    // it is not emitted.
    if (opts.audit) {
      const svc = svcFor(AUDIT_SERVICE_ID);
      const price = catalogPrice(svc);
      if (svc && price != null) {
        const minutes = catalogMinutes(svc);
        rows.push({
          kind: 'audit',
          gapId: null,
          fixClass: 'full_audit',
          finding: 'The measured audit itself (12-check SEO / AI-search / security scan)',
          human: humanView('full_audit'),
          zeus: {
            serviceId: AUDIT_SERVICE_ID,
            title: String(svc.title || AUDIT_SERVICE_ID),
            priceUsd: price,
            url: '/checkout?service=' + AUDIT_SERVICE_ID,
            time: {
              production: {
                kind: 'same_visit',
                minutes,
                label: 'free measured scan ' + MACHINERY_TIMES.FREE_SCAN_LABEL
                  + (minutes != null ? '; full audit report in ~' + minutes + ' min' : ''),
                source: MACHINERY_TIMES.FREE_SCAN_SOURCE,
              },
              verification: null,
            },
            buyerInstall: false,
          },
        });
      }
    }
    for (const row of findingRows) rows.push(row);

    // Totals: sums of the row ranges (human side) and of the
    // DISTINCT ZeusAI services used (ZeusAI side) — nothing else.
    const totals = {
      humanPriceLowUsd: 0,
      humanPriceHighUsd: 0,
      humanHoursLow: 0,
      humanHoursHigh: 0,
      humanHoursComplete: true,
      humanElapsedDaysLow: 0,
      humanElapsedDaysHigh: 0,
      zeusPriceUsd: 0,
      zeusServiceIds: [],
    };
    const zeusSeen = new Set();
    for (const row of rows) {
      totals.humanPriceLowUsd += row.human.priceLowUsd;
      totals.humanPriceHighUsd += row.human.priceHighUsd;
      if (row.human.hoursLow == null || row.human.hoursHigh == null) {
        totals.humanHoursComplete = false;
      } else {
        totals.humanHoursLow += row.human.hoursLow;
        totals.humanHoursHigh += row.human.hoursHigh;
      }
      totals.humanElapsedDaysLow += row.human.elapsedDaysLow;
      totals.humanElapsedDaysHigh += row.human.elapsedDaysHigh;
      if (!zeusSeen.has(row.zeus.serviceId)) {
        zeusSeen.add(row.zeus.serviceId);
        totals.zeusPriceUsd += row.zeus.priceUsd;
        totals.zeusServiceIds.push(row.zeus.serviceId);
      }
    }
    if (!totals.humanHoursComplete) {
      totals.humanHoursLow = null;
      totals.humanHoursHigh = null;
    }

    return {
      protocol: PROTOCOL,
      domain,
      generated: true,
      rows,
      totals,
      buyerInstallCaveat: rows.some((r) => r.zeus.buyerInstall) ? BUYER_INSTALL_CAVEAT : null,
      methodology: methodologyFor(rows),
    };
  } catch (_) {
    return emptyComparison(domain);
  }
}

module.exports = {
  PROTOCOL,
  RESEARCH_AS_OF,
  MACHINERY_TIMES,
  BUYER_INSTALL_CAVEAT,
  AUTONOMOUS_NOTE,
  HUMAN_RATE_TABLE,
  BENCHMARKS,
  GAP_FIX_CLASS,
  AUDIT_SERVICE_ID,
  FIX_PACK_SERVICE_ID,
  DFY_SERVICE_IDS,
  FIX_SERVICE_BY_GAP,
  classForFinding,
  buildValueComparison,
};
