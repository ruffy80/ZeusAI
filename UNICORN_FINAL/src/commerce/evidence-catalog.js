'use strict';

/**
 * EVIDENCE-CATALOG/1.0 — Unified Evidence-Only & Margin-Guarded Offer Engine (WP-134 v2).
 *
 * Single pure, deterministic, zero-LLM, zero-side-effect registry shared by:
 *   - src/commerce/client-companion.js (COMPANION/1.0)
 *   - backend/lib/audit-second-opinion.js (SECOND-OPINION/1.0)
 *
 * Aligned with Finch (#1469):
 *   - NO hardcoded prices: every price, title, URL, and floor is resolved at
 *     runtime from the live catalog (publicShelf / unified-catalog) +
 *     src/commerce/pricing-floors.js.
 *   - Absolute evidence rule: 0 measured findings -> 0 offers (final filter
 *     drops any offer whose evidence array is empty).
 *   - Hard presentation cap: max 3 offers per evaluation.
 *   - Hard margin & variable-cost gate (fail-closed):
 *       * Every offer is checked against pricing-floors.js.
 *       * Any SKU with usesLlm / variable cost must have costCapEnforced === true
 *         and estimatedVariableCostUsd <= 40% of net@floor. Until runtime
 *         ai-cost-ledger caps ship, autopilot/hosted/citation-monitor SKUs are
 *         strictly gated off (never emitted).
 *   - MONBILL/1.0 wording (WP-117): Monitor offers carry explicit prepaid
 *     30-day term semantics (no auto-charge, T-7 renewal invoice, 7-day grace,
 *     pauses if unpaid) — never "cancel any time" auto-billing.
 *   - Detector 1 (WCAG/EAA basic HTML signals): inspectWcagBasics(html) detects
 *     missing <html lang>, <img> missing alt, and unlabeled form inputs,
 *     mapping honestly to instant-eaa-wcag-fix-kit (self-serve CLI, not
 *     manual legal or EAA certification).
 *   - DEEP-SCAN/1.0 (WP-158): per-page-type deep detectors invoked by the
 *     ACME magnet over a bounded sitemap sample — inspectJsonLd (split /
 *     incomplete Product schema, missing BreadcrumbList), inspectLlmsQuality
 *     (llms.txt present but indexing nothing the store sells),
 *     inspectH1Semantics (H1 elements carrying no text), inspectDeepContent
 *     (per-page thin content, standalone faq_absent, collection_description_empty),
 *     the wcag_empty_alt_content_image extension of Detector 1, and the
 *     informational inspectLangLocale. New classes map ONLY through
 *     selectOffers: schema/H1/llms-stub -> Fix Pack / DFY, llms-stub alone
 *     -> llms Express, FAQ/collection-copy -> SEO Content Pack, empty-alt
 *     content images -> WCAG kit; lang_locale_mismatch is informational
 *     and maps to no offer.
 */

const floors = require('./pricing-floors');

const PROTOCOL = 'EVIDENCE-CATALOG/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const MAX_OFFERS = 3;
const VARIABLE_COST_CAP_RATIO = 0.4;
const REFERRAL_COMMISSION_PCT = 20;

const MONBILL_NOTE = 'Prepaid 30-day term. No auto-charge: renewal invoice emailed 7 days before term end, 7-day grace period, pauses if unpaid (MONBILL/1.0).';
const WCAG_HONESTY_NOTE = 'Basic automated HTML signals only; self-serve CLI kit, not manual legal or EAA certification.';
const AGENTIC_HONESTY_NOTE = 'Automated static safety/governance kit for detected public agent manifests — not a manual penetration test.';
const CONTENT_HONESTY_NOTE = 'Deterministic content structure signal (visible words / FAQ markup) — one-time pack, no recurring LLM charge.';

const FIXABLE_ACME_GAPS = Object.freeze([
  'llms_txt_present',
  'robots_txt_ai_crawlers',
  'sitemap_present',
  'structured_jsonld',
  'canonical_present',
  'meta_description',
  'title_present',
  'single_h1',
  'og_social_cards',
  'security_hsts',
  'security_csp',
]);

const WCAG_BASIC_GAPS = Object.freeze([
  'wcag_missing_lang',
  'wcag_missing_img_alt',
  'wcag_unlabeled_inputs',
  'wcag_empty_alt_content_image',
]);

const AGENTIC_MANIFEST_GAPS = Object.freeze(['agentic_manifest_present']);
const CONTENT_SIGNAL_GAPS = Object.freeze(['thin_content_no_faq']);
const PORTFOLIO_GAPS = Object.freeze(['multi_domain_portfolio']);

// DEEP-SCAN/1.0 (WP-158): per-page-type deep detectors. The first scan no
// longer stops at homepage presence checks — sampled collection/product/
// content pages are measured for the problems store owners do not think
// to ask about (split structured data, stub llms.txt, headline semantics,
// absent FAQ, empty collection copy, content images with empty alt).
const DEEP_SCHEMA_GAPS = Object.freeze([
  'schema_product_split',
  'schema_breadcrumb_missing',
  'schema_product_incomplete',
]);
const DEEP_FIXPACK_GAPS = Object.freeze([...DEEP_SCHEMA_GAPS, 'h1_no_text_bearing']);
const DEEP_LLMS_GAPS = Object.freeze(['llms_stub_no_product_links']);
const DEEP_CONTENT_GAPS = Object.freeze(['faq_absent', 'collection_description_empty']);
const DEEP_INFO_GAPS = Object.freeze(['lang_locale_mismatch']);

const AGENCY_TIERS = Object.freeze([
  { serviceId: 'instant-agency-audit-5', maxDomains: 5 },
  { serviceId: 'instant-agency-audit-20', maxDomains: 20 },
  { serviceId: 'instant-agency-audit-50', maxDomains: 50 },
]);

/**
 * Single declarative registry — ZERO prices stored here.
 * All prices, titles, and checkout URLs resolve live from the catalog.
 */
const EVIDENCE_RULES = Object.freeze([
  {
    serviceId: 'instant-llms-express',
    role: 'direct_fix',
    rank: 1,
    exclusiveFor: ['llms_txt_present', 'robots_txt_ai_crawlers', 'llms_stub_no_product_links'],
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers', 'llms_stub_no_product_links'],
    maxGaps: 2,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-security-headers-pqc-kit',
    role: 'direct_fix',
    rank: 1,
    exclusiveFor: ['security_hsts', 'security_csp'],
    triggers: ['security_hsts', 'security_csp'],
    maxGaps: 2,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-eaa-wcag-fix-kit',
    role: 'direct_fix',
    rank: 1,
    exclusiveFor: WCAG_BASIC_GAPS,
    triggers: WCAG_BASIC_GAPS,
    maxGaps: 3,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
    honestyNote: WCAG_HONESTY_NOTE,
  },
  {
    serviceId: 'instant-ai-skill-safety-kit',
    role: 'direct_fix',
    rank: 1,
    triggers: AGENTIC_MANIFEST_GAPS,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
    honestyNote: AGENTIC_HONESTY_NOTE,
  },
  {
    serviceId: 'instant-dgg-proof-governance-kit',
    role: 'dfy',
    rank: 2,
    triggers: AGENTIC_MANIFEST_GAPS,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
    honestyNote: AGENTIC_HONESTY_NOTE,
  },
  {
    serviceId: 'instant-seo-content-pack',
    role: 'direct_fix',
    rank: 1,
    triggers: [...CONTENT_SIGNAL_GAPS, ...DEEP_CONTENT_GAPS],
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
    honestyNote: CONTENT_HONESTY_NOTE,
  },
  {
    serviceId: 'instant-ai-fix-pack',
    role: 'direct_fix',
    rank: 1,
    exclusiveFor: null,
    triggers: [...FIXABLE_ACME_GAPS, ...DEEP_FIXPACK_GAPS, ...DEEP_LLMS_GAPS],
    maxGaps: 5,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-dfy-fix-starter',
    role: 'dfy',
    rank: 2,
    triggers: [...FIXABLE_ACME_GAPS, ...DEEP_FIXPACK_GAPS, ...DEEP_LLMS_GAPS],
    maxGaps: 5,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-dfy-fix-growth',
    role: 'dfy',
    rank: 2,
    triggers: [...FIXABLE_ACME_GAPS, ...DEEP_FIXPACK_GAPS, ...DEEP_LLMS_GAPS],
    maxGaps: 12,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-dfy-fix-scale',
    role: 'dfy',
    rank: 2,
    triggers: [...FIXABLE_ACME_GAPS, ...DEEP_FIXPACK_GAPS, ...DEEP_LLMS_GAPS],
    maxGaps: 20,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'one-time',
  },
  {
    serviceId: 'instant-website-audit-monitor',
    role: 'recurring_protection',
    rank: 3,
    triggerKinds: ['clean_scan', 'verified_fix', 'reappeared_gap'],
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  {
    serviceId: 'instant-agency-audit-5',
    role: 'recurring_protection',
    rank: 3,
    triggers: PORTFOLIO_GAPS,
    maxDomains: 5,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  {
    serviceId: 'instant-agency-audit-20',
    role: 'recurring_protection',
    rank: 3,
    triggers: PORTFOLIO_GAPS,
    maxDomains: 20,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  {
    serviceId: 'instant-agency-audit-50',
    role: 'recurring_protection',
    rank: 3,
    triggers: PORTFOLIO_GAPS,
    maxDomains: 50,
    usesLlm: false,
    manualWork: false,
    costCapEnforced: true,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  // COST-CAP/1.0 (#1498 item 1): CAPWATCH/1.0 and CITRUN/1.0 enforce fail-closed
  // per-subscriber budgets via ai-cost-ledger at runtime (<= 40% of net@floor).
  // instant-hosted-agent-starter remains strictly gated off until the external
  // ASPE admission point enforces admissionStatus() (BILLSEM/1.0 EXTERNAL_EXECUTION).
  {
    serviceId: 'instant-content-autopilot',
    role: 'recurring_growth',
    rank: 3,
    triggers: ['thin_content_no_faq'],
    usesLlm: true,
    manualWork: false,
    costCapEnforced: true,
    variableCostCapRatio: VARIABLE_COST_CAP_RATIO,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  {
    serviceId: 'instant-citation-monitor-starter',
    role: 'recurring_growth',
    rank: 3,
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers'],
    usesLlm: true,
    manualWork: false,
    costCapEnforced: true,
    variableCostCapRatio: VARIABLE_COST_CAP_RATIO,
    billingModel: 'prepaid_30d_term',
    honestyNote: MONBILL_NOTE,
  },
  {
    serviceId: 'instant-hosted-agent-starter',
    role: 'recurring_growth',
    rank: 3,
    triggers: ['agentic_manifest_present'],
    usesLlm: true,
    manualWork: false,
    costCapEnforced: false,
    variableCostCapRatio: VARIABLE_COST_CAP_RATIO,
    billingModel: 'prepaid_30d_term',
  },
]);

const FIXABLE_GAP_SET = new Set([
  ...FIXABLE_ACME_GAPS,
  ...WCAG_BASIC_GAPS,
  ...DEEP_FIXPACK_GAPS,
  ...DEEP_LLMS_GAPS,
]);

function _defaultCatalogLookup(id) {
  try {
    const shelf = require('./public-shelf').publicShelf() || [];
    const hit = shelf.find((r) => r && r.id === id);
    if (hit) return hit;
  } catch (_) { /* fall through */ }
  try {
    const catalog = require('./unified-catalog');
    return catalog.byId(id) || null;
  } catch (_) {
    return null;
  }
}

function _normalizeSku(raw, rule) {
  if (!raw || !raw.id || raw.buyable === false) return null;
  const priceUsd = Number(raw.priceUsd != null ? raw.priceUsd : raw.priceUSD);
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  const btcPriceUsd = Number.isFinite(Number(raw.priceBtcPayUsd))
    ? Number(raw.priceBtcPayUsd)
    : Math.round(priceUsd * 0.9 * 100) / 100;
  const checkoutPath = raw.checkoutPlan
    ? '/checkout/?plan=' + encodeURIComponent(raw.checkoutPlan)
    : (raw.ctaHref && String(raw.ctaHref).startsWith('/')
      ? String(raw.ctaHref)
      : '/checkout?service=' + encodeURIComponent(raw.id));
  const checkoutUrl = String(raw.ctaHref || '').startsWith('http')
    ? String(raw.ctaHref)
    : PUBLIC_ORIGIN + checkoutPath;

  const floorItem = {
    id: raw.id,
    billing: raw.billing || (rule && rule.billingModel === 'prepaid_30d_term' ? 'monthly' : null),
    tier: raw.tier,
    group: raw.group,
    usesLlm: Boolean((rule && rule.usesLlm) || raw.usesLlm),
    manualWork: Boolean((rule && rule.manualWork) || raw.manualWork),
  };
  const cap = floors.variableCostCapFor(floorItem, priceUsd, {
    payoutPct: REFERRAL_COMMISSION_PCT,
    ratio: (rule && rule.variableCostCapRatio) || VARIABLE_COST_CAP_RATIO,
  });
  const couponStackAllowed = !floors.isCouponStackBlocked(floorItem);
  const netAtBtcUsd = floors.netAfterReferralCommission(btcPriceUsd, REFERRAL_COMMISSION_PCT);
  const billingModel = (rule && rule.billingModel) || (raw.billing === 'monthly' ? 'prepaid_30d_term' : 'one-time');

  return {
    serviceId: raw.id,
    sku: raw.id,
    title: String(raw.title || raw.id),
    priceUSD: priceUsd,
    listPriceUsd: priceUsd,
    btcPriceUsd,
    floorUsd: cap.floorUsd,
    netAtBtcUsd,
    netAtFloorUsd: cap.netAtFloorUsd,
    maxVariableCostUsd: cap.maxVariableCostUsd,
    couponStackAllowed,
    billing: billingModel === 'prepaid_30d_term' ? 'prepaid_30d_term' : (raw.billing || 'one-time'),
    billingModel,
    url: checkoutPath,
    checkoutUrl,
  };
}

function _isRuleEligible(rule, sku, opts) {
  if (!rule || !sku) return false;
  // Fail-closed cost-cap gate (#1469 decision 2).
  if (rule.usesLlm && !rule.costCapEnforced) return false;
  if (rule.costCapEnforced === false) return false;
  if (sku.floorUsd <= 0 || sku.floorUsd > sku.listPriceUsd) return false;
  if (sku.btcPriceUsd < sku.floorUsd) return false;
  const estMap = (opts && opts.estimatedVariableCostBySku) || null;
  if (estMap && Object.prototype.hasOwnProperty.call(estMap, rule.serviceId)) {
    const est = Number(estMap[rule.serviceId]);
    if (!Number.isFinite(est) || est > sku.maxVariableCostUsd) return false;
  }
  return true;
}

function _makeLookup(opts) {
  if (typeof opts.catalogById === 'function') return opts.catalogById;
  if (Array.isArray(opts.shelf)) {
    const map = new Map();
    for (const r of opts.shelf) if (r && r.id) map.set(r.id, r);
    return (id) => map.get(id) || null;
  }
  return _defaultCatalogLookup;
}

/**
 * Detector 1 (#1469): pure, zero-dependency basic WCAG / EAA HTML signal inspector.
 * Flags ONLY deterministic structural HTML issues — never claims manual legal/EAA cert.
 */
function inspectWcagBasics(html) {
  const src = String(html || '');
  const gaps = [];
  if (!src.trim()) return gaps;

  // Strip script/style blocks so inline JS/CSS strings do not trigger false positives.
  const cleaned = src
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');

  // 1. Missing or empty <html lang="...">.
  const htmlTag = cleaned.match(/<html\b[^>]*>/i);
  if (htmlTag) {
    const langAttr = htmlTag[0].match(/\blang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const langVal = langAttr ? String(langAttr[1] || langAttr[2] || langAttr[3] || '').trim() : '';
    if (!langVal) {
      gaps.push({
        id: 'wcag_missing_lang',
        gapId: 'wcag_missing_lang',
        issue: 'Missing <html lang> attribute (basic WCAG 3.1.1 signal)',
        remediation: 'Add a valid language attribute such as <html lang="en"> on the root element.',
      });
    }
  }

  // 2. <img> tags missing an alt attribute altogether (alt="" is valid for decorative images).
  const imgTags = cleaned.match(/<img\b[^>]*>/gi) || [];
  let missingAlt = 0;
  for (const tag of imgTags) {
    if (!/\balt\s*=/i.test(tag)) missingAlt += 1;
  }
  if (missingAlt > 0) {
    gaps.push({
      id: 'wcag_missing_img_alt',
      gapId: 'wcag_missing_img_alt',
      issue: `${missingAlt} image tag(s) missing alt attribute (basic WCAG 1.1.1 signal)`,
      remediation: 'Add descriptive alt text for informative images or alt="" for decorative images.',
      count: missingAlt,
    });
  }

  // 2b. DEEP-SCAN/1.0 (WP-158): alt="" on MAIN-CONTENT images. An empty alt
  // is correct for decorative images, so this fires only for images that
  // carry content signals: outside header/footer/nav/aside chrome, not
  // aria-hidden or role=presentation/none, not icon/logo/decorative-named
  // files, and not tiny (both dimensions declared and <= 48px).
  const contentRegion = cleaned
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ');
  const contentImgTags = contentRegion.match(/<img\b[^>]*>/gi) || [];
  let emptyAltContent = 0;
  for (const tag of contentImgTags) {
    const altMatch = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (!altMatch) continue; // missing alt is wcag_missing_img_alt's signal
    const altVal = String(altMatch[1] != null ? altMatch[1] : (altMatch[2] || ''));
    if (altVal.trim() !== '') continue;
    if (/\baria-hidden\s*=\s*(?:"true"|'true')/i.test(tag)) continue;
    if (/\brole\s*=\s*(?:"(presentation|none)"|'(presentation|none)')/i.test(tag)) continue;
    const srcMatch = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const srcVal = srcMatch ? String(srcMatch[1] || srcMatch[2] || srcMatch[3] || '') : '';
    const baseName = srcVal.split(/[?#]/)[0].split('/').pop() || '';
    if (/(icon|logo|sprite|spacer|pixel|decor|blank|transparent|placeholder|avatar|badge|bullet)/i.test(baseName)) continue;
    const wMatch = tag.match(/\bwidth\s*=\s*(?:"(\d+)"|'(\d+)'|(\d+))/i);
    const hMatch = tag.match(/\bheight\s*=\s*(?:"(\d+)"|'(\d+)'|(\d+))/i);
    if (wMatch && hMatch) {
      const w = Number(wMatch[1] || wMatch[2] || wMatch[3]);
      const h = Number(hMatch[1] || hMatch[2] || hMatch[3]);
      if (Number.isFinite(w) && Number.isFinite(h) && w <= 48 && h <= 48) continue;
    }
    emptyAltContent += 1;
  }
  if (emptyAltContent > 0) {
    gaps.push({
      id: 'wcag_empty_alt_content_image',
      gapId: 'wcag_empty_alt_content_image',
      issue: `${emptyAltContent} main-content image(s) carry an empty alt attribute (basic WCAG 1.1.1 signal)`,
      remediation: 'Give informative content images descriptive alt text; reserve alt="" for purely decorative images.',
      count: emptyAltContent,
    });
  }

  // 3. Form <input> controls lacking aria-label, aria-labelledby, wrapping <label>, or <label for="id">.
  const forIds = new Set();
  const labelForRe = /<label\b[^>]*\bfor\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let lm;
  while ((lm = labelForRe.exec(cleaned)) !== null) {
    const id = String(lm[1] || lm[2] || lm[3] || '').trim();
    if (id) forIds.add(id.toLowerCase());
  }
  const withoutWrappedLabels = cleaned.replace(/<label\b[^>]*>[\s\S]*?<\/label>/gi, ' ');
  const inputTags = withoutWrappedLabels.match(/<input\b[^>]*>/gi) || [];
  let unlabeled = 0;
  for (const tag of inputTags) {
    const typeMatch = tag.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const inputType = typeMatch ? String(typeMatch[1] || typeMatch[2] || typeMatch[3] || '').trim().toLowerCase() : 'text';
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(inputType)) continue;
    if (/\baria-label\s*=\s*(?:"[^"]+"|'[^']+'|[^\s>]+)/i.test(tag)) continue;
    if (/\baria-labelledby\s*=\s*(?:"[^"]+"|'[^']+'|[^\s>]+)/i.test(tag)) continue;
    const idMatch = tag.match(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const inputId = idMatch ? String(idMatch[1] || idMatch[2] || idMatch[3] || '').trim().toLowerCase() : '';
    if (inputId && forIds.has(inputId)) continue;
    unlabeled += 1;
  }
  if (unlabeled > 0) {
    gaps.push({
      id: 'wcag_unlabeled_inputs',
      gapId: 'wcag_unlabeled_inputs',
      issue: `${unlabeled} form input(s) missing an accessible label (basic WCAG 1.3.1/4.1.2 signal)`,
      remediation: 'Associate every non-hidden <input> with a <label for="...">, wrapping <label>, aria-label, or aria-labelledby.',
      count: unlabeled,
    });
  }

  return gaps;
}

/**
 * Detector 2 (#1469): pure, zero-SSRF agentic manifest detector.
 * Accepts already-fetched HTML and/or probeResults ({ '/.well-known/mcp.json': 200 }).
 */
function inspectAgenticManifests(input) {
  const opts = input && typeof input === 'object' ? input : {};
  const html = String(opts.html || '');
  const probes = opts.probeResults && typeof opts.probeResults === 'object' ? opts.probeResults : {};
  const detected = [];

  const manifestPaths = [
    '/.well-known/mcp',
    '/.well-known/mcp.json',
    '/.well-known/ai-plugin.json',
    '/.well-known/agent.json',
    '/.well-known/agents.json',
  ];
  for (const p of manifestPaths) {
    const val = probes[p];
    if (val === 200 || val === true || (val && typeof val === 'object' && val.status === 200)) {
      detected.push(p);
    }
  }

  if (html) {
    const cleaned = html.replace(/<!--[\s\S]*?-->/g, ' ');
    if (/<link\b[^>]*\brel\s*=\s*(?:"mcp"|'mcp'|mcp\b)/i.test(cleaned)) {
      detected.push('<link rel="mcp">');
    }
    const wellKnownHit = cleaned.match(/\/\.well-known\/(?:mcp(?:\.json)?|ai-plugin\.json|agent\.json|agents\.json)/i);
    if (wellKnownHit && !detected.includes(wellKnownHit[0].toLowerCase())) {
      detected.push(wellKnownHit[0].toLowerCase());
    }
  }

  if (detected.length === 0) return [];
  return [{
    id: 'agentic_manifest_present',
    gapId: 'agentic_manifest_present',
    issue: `Public agentic manifest detected (${detected.slice(0, 3).join(', ')})`,
    remediation: 'Run static safety and governance checks on exposed MCP/agent tool descriptors.',
    manifests: detected,
  }];
}

/**
 * Detector 3 (#1469): pure HTML thin-content & FAQ/Q&A structure signal inspector.
 * Emits thin_content_no_faq when visible words < 250, or (< 450 and no FAQ/Q&A markup).
 */
function inspectContentSignals(html) {
  const src = String(html || '');
  if (!src.trim()) return [];
  const cleaned = src
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ');

  const text = cleaned
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = text ? text.split(' ').filter((w) => /[a-z0-9]/i.test(w)) : [];
  const wordCount = words.length;

  const hasFaqJsonLd = /"@type"\s*:\s*"FAQPage"|"@type"\s*:\s*\[[^\]]*"FAQPage"/i.test(src);
  const hasDetails = /<details\b/i.test(cleaned);
  const hasQuestionHeading = /<h[2-4]\b[^>]*>[^<]*\?\s*<\/h[2-4]>/i.test(cleaned);
  const hasFaq = hasFaqJsonLd || hasDetails || hasQuestionHeading;

  if (wordCount < 250 || (wordCount < 450 && !hasFaq)) {
    return [{
      id: 'thin_content_no_faq',
      gapId: 'thin_content_no_faq',
      issue: hasFaq
        ? `Thin visible copy (${wordCount} words; target >= 250 for clear topic coverage)`
        : `Thin visible copy without FAQ/Q&A markup (${wordCount} words, no FAQPage/<details>/question heading)`,
      remediation: 'Add concise, factual answer blocks or a structured FAQPage section addressing core buyer questions.',
      wordCount,
      hasFaq,
    }];
  }
  return [];
}

/**
 * DEEP-SCAN/1.0 (WP-158) — shared pure helpers for the per-page detectors.
 */
function _stripNonContent(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
}

function _decodeEntities(text) {
  return String(text || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function _visibleWords(fragment) {
  const text = _decodeEntities(String(fragment || '').replace(/<[^>]+>/g, ' '))
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.split(' ').filter((w) => /[a-z0-9]/i.test(w)) : [];
}

function _hasFaqMarkup(src, cleaned) {
  const hasFaqJsonLd = /"@type"\s*:\s*"FAQPage"|"@type"\s*:\s*\[[^\]]*"FAQPage"/i.test(String(src || ''));
  const hasDetails = /<details\b/i.test(String(cleaned || ''));
  const hasQuestionHeading = /<h[2-4]\b[^>]*>[^<]*\?\s*<\/h[2-4]>/i.test(String(cleaned || ''));
  return hasFaqJsonLd || hasDetails || hasQuestionHeading;
}

/**
 * DEEP-SCAN/1.0: parse a sitemap (urlset) body into a bounded URL inventory.
 * Sitemap-index bodies yield the child sitemap URLs (callers may fetch a
 * bounded number of children and merge). Fail-soft: garbage in -> [] out.
 */
function parseSitemapUrls(xml, cap) {
  const src = String(xml || '');
  const limit = Math.max(1, Math.min(20000, Number(cap) || 5000));
  const out = [];
  const seen = new Set();
  const locRe = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
  let m;
  while ((m = locRe.exec(src)) !== null) {
    const url = _decodeEntities(m[1]).trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= limit) break;
  }
  return out;
}

function isSitemapIndex(xml) {
  return /<sitemapindex[\s>]/i.test(String(xml || ''));
}

/** DEEP-SCAN/1.0: classify one URL into a storefront page type. */
function classifyPageType(rawUrl) {
  let pathname = '';
  try {
    pathname = new URL(String(rawUrl || '')).pathname.toLowerCase();
  } catch (_) {
    pathname = String(rawUrl || '').toLowerCase();
  }
  if (!pathname || pathname === '/') return 'home';
  if (/\/(products?|items?)\//.test(pathname) || /\/(products?|items?)\.html?$/.test(pathname)) return 'product';
  if (/\/(collections?|categor(y|ies)|departments?|shop)\//.test(pathname)
    || /\/(collections?|categor(y|ies))\/?$/.test(pathname)) return 'collection';
  if (/\/(pages?|blogs?|articles?|posts?|news)\//.test(pathname)) return 'content';
  return 'other';
}

/**
 * DEEP-SCAN/1.0: choose the bounded deep-scan sample from a sitemap
 * inventory — homepage + up to 2 collection + up to 2 product + 1 content
 * page (never more than 6 fetches beyond the homepage the scan already
 * has). Deterministic: inventory order is preserved within each type.
 */
function selectDeepScanSample(urls, opts) {
  const list = Array.isArray(urls) ? urls : [];
  const origin = opts && opts.origin ? String(opts.origin).replace(/\/+$/, '') : '';
  const byType = { collection: [], product: [], content: [] };
  const seen = new Set();
  for (const u of list) {
    const url = String(u || '').trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    const t = classifyPageType(url);
    if (byType[t] && byType[t].length < 8) byType[t].push(url);
  }
  const sample = [];
  if (origin) sample.push({ url: origin + '/', pageType: 'home' });
  for (const u of byType.collection.slice(0, 2)) sample.push({ url: u, pageType: 'collection' });
  for (const u of byType.product.slice(0, 2)) sample.push({ url: u, pageType: 'product' });
  for (const u of byType.content.slice(0, 1)) sample.push({ url: u, pageType: 'content' });
  return sample.slice(0, 7);
}

/** Flatten schema.org entities from parsed JSON-LD values (@graph aware). */
function _jsonLdEntities(value, out) {
  if (!value || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    for (const v of value) _jsonLdEntities(v, out);
    return out;
  }
  if (Array.isArray(value['@graph'])) {
    for (const v of value['@graph']) _jsonLdEntities(v, out);
    return out;
  }
  out.push(value);
  return out;
}

function _entityTypes(entity) {
  const t = entity && entity['@type'];
  if (Array.isArray(t)) return t.map((x) => String(x));
  return t ? [String(t)] : [];
}

function _productHasOffers(product) {
  const offers = product && product.offers;
  if (!offers) return false;
  const list = Array.isArray(offers) ? offers : [offers];
  return list.some((o) => o && typeof o === 'object'
    && (o.price != null || o.lowPrice != null || o.availability != null || _entityTypes(o).length > 0));
}

function _productHasRating(product) {
  const r = product && product.aggregateRating;
  return Boolean(r && typeof r === 'object');
}

/**
 * DEEP-SCAN/1.0: structured-data depth per page. Detects the failure
 * modes a presence check cannot see: price/availability and star-rating
 * data split across two separate Product entities (rich results are
 * assembled from ONE record), Product entities with no offers at all,
 * and product/collection pages with no BreadcrumbList.
 */
function inspectJsonLd(html, pageType) {
  const src = String(html || '');
  if (!src.trim()) return [];
  const gaps = [];
  const type = String(pageType || 'other');
  const blocks = [];
  const re = /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(src)) !== null) blocks.push(m[1]);
  const entities = [];
  for (const raw of blocks) {
    try {
      _jsonLdEntities(JSON.parse(raw.trim()), entities);
    } catch (_) { /* unparseable block: presence is the ACME check's signal */ }
  }
  const products = entities.filter((e) => _entityTypes(e).includes('Product'));
  const hasBreadcrumb = entities.some((e) => _entityTypes(e).includes('BreadcrumbList'));

  if (products.length >= 2) {
    const withOffers = products.filter(_productHasOffers);
    const withRatingNoOffers = products.filter((p) => _productHasRating(p) && !_productHasOffers(p));
    if (withOffers.length > 0 && withRatingNoOffers.length > 0) {
      gaps.push({
        id: 'schema_product_split',
        gapId: 'schema_product_split',
        issue: `Product structured data is split across ${products.length} Product entities: price/availability and aggregateRating live in separate records`,
        remediation: 'Merge price, availability and aggregateRating into a single Product entity per product page so search and AI engines assemble one complete rich result.',
        pageType: type,
        productEntities: products.length,
      });
    }
  }
  if (products.length > 0 && !products.some(_productHasOffers)) {
    gaps.push({
      id: 'schema_product_incomplete',
      gapId: 'schema_product_incomplete',
      issue: `Product structured data carries no offers (price/availability) on this ${type} page`,
      remediation: 'Add an offers block (price, priceCurrency, availability) to the Product entity so the page is eligible for rich results.',
      pageType: type,
      productEntities: products.length,
    });
  }
  if ((type === 'product' || type === 'collection') && !hasBreadcrumb) {
    gaps.push({
      id: 'schema_breadcrumb_missing',
      gapId: 'schema_breadcrumb_missing',
      issue: `No BreadcrumbList structured data on this ${type} page`,
      remediation: 'Add BreadcrumbList JSON-LD matching the visible breadcrumb trail (Home > Collection > Product).',
      pageType: type,
    });
  }
  return gaps;
}

/**
 * DEEP-SCAN/1.0: llms.txt quality. Presence is not enough — a stub that
 * indexes nothing the store sells teaches AI shopping agents nothing.
 * Fires only when the sitemap proves the store HAS collection/product
 * pages and the llms.txt links to none of them.
 */
function inspectLlmsQuality(llmsText, sitemapUrls) {
  const text = String(llmsText || '');
  if (!text.trim()) return [];
  const inventory = Array.isArray(sitemapUrls) ? sitemapUrls : [];
  const sellable = inventory.filter((u) => {
    const t = classifyPageType(u);
    return t === 'collection' || t === 'product';
  });
  if (sellable.length === 0) return [];
  const linked = new Set();
  const linkRe = /\((https?:\/\/[^)\s]+)\)|(^|[\s"'(])(https?:\/\/[^\s)"']+)/gim;
  let m;
  while ((m = linkRe.exec(text)) !== null) {
    const url = String(m[1] || m[3] || '').trim();
    if (url) linked.add(url.replace(/\/+$/, ''));
  }
  let sellableLinked = 0;
  for (const u of sellable) {
    if (linked.has(String(u).replace(/\/+$/, ''))) sellableLinked += 1;
  }
  if (sellableLinked > 0) return [];
  return [{
    id: 'llms_stub_no_product_links',
    gapId: 'llms_stub_no_product_links',
    issue: `llms.txt exists but links to 0 of the ${sellable.length} collection/product pages in the sitemap — AI agents reading it learn nothing the store sells`,
    remediation: 'Rebuild llms.txt as a real index of the store\'s collections and products (the $9 llms.txt Express does exactly this).',
    sellablePages: sellable.length,
    linkedPages: sellableLinked,
  }];
}

/**
 * DEEP-SCAN/1.0: text-bearing H1 semantics per page. Distinct from the
 * ACME single_h1 count check: a page can have exactly one <h1> that is
 * empty or wraps a logo, while the real headline sits in an <h2> —
 * search engines then read NO headline from the page's top element.
 */
function inspectH1Semantics(html, pageType) {
  const src = String(html || '');
  if (!src.trim()) return [];
  const cleaned = _stripNonContent(src);
  const h1Re = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi;
  const h1Texts = [];
  let m;
  while ((m = h1Re.exec(cleaned)) !== null) {
    h1Texts.push(_visibleWords(m[1]).join(' '));
  }
  const h1Count = h1Texts.length;
  if (h1Count === 0) return []; // absence is the ACME count check's signal
  const textBearing = h1Texts.filter((t) => t.length > 0);
  if (textBearing.length > 0) return [];
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let headlineInH2 = false;
  while ((m = h2Re.exec(cleaned)) !== null) {
    if (_visibleWords(m[1]).length >= 3) { headlineInH2 = true; break; }
  }
  return [{
    id: 'h1_no_text_bearing',
    gapId: 'h1_no_text_bearing',
    issue: headlineInH2
      ? `${h1Count} <h1> element(s) on this ${String(pageType || 'page')} page carry no text (logo wrapper / empty tag) while the visible headline is an <h2>`
      : `${h1Count} <h1> element(s) on this ${String(pageType || 'page')} page carry no text`,
    remediation: 'Make the page\'s real headline the single text-bearing <h1> (matching primary buyer intent) and demote the logo/empty tags.',
    pageType: String(pageType || 'other'),
    h1Count,
    textBearing: 0,
    headlineInH2,
  }];
}

/**
 * DEEP-SCAN/1.0: per-page content depth, tagged by page type. Runs the
 * Detector-3 signals per page and adds two standalone classes the
 * homepage aggregate cannot express: a product/collection page with NO
 * FAQ markup at all (regardless of word count), and a collection page
 * whose description region (headline -> product grid) measures ~0 words.
 */
function inspectDeepContent(html, pageType) {
  const src = String(html || '');
  if (!src.trim()) return [];
  const type = String(pageType || 'other');
  const gaps = [];
  for (const g of inspectContentSignals(src)) {
    gaps.push(Object.assign({}, g, { pageType: type }));
  }
  const cleaned = _stripNonContent(src)
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ');
  if ((type === 'product' || type === 'collection') && !_hasFaqMarkup(src, cleaned)) {
    gaps.push({
      id: 'faq_absent',
      gapId: 'faq_absent',
      issue: `No FAQ/Q&A markup on this ${type} page (no FAQPage schema, no <details>, no question heading)`,
      remediation: 'Add a concise FAQ block answering the buyers\' first questions, marked up as FAQPage structured data.',
      pageType: type,
    });
  }
  if (type === 'collection') {
    const h1Match = cleaned.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i);
    if (h1Match) {
      const afterH1 = cleaned.slice(h1Match.index + h1Match[0].length);
      const gridSignals = [
        /href\s*=\s*"[^"]*\/(products?)\//i,
        /href\s*=\s*'[^']*\/(products?)\//i,
        /class\s*=\s*"[^"]*(product-grid|collection-grid|grid--products|card-grid)[^"]*"/i,
        /id\s*=\s*"[^"]*(product-grid|collection-grid)[^"]*"/i,
      ];
      let cut = -1;
      for (const re of gridSignals) {
        const idx = afterH1.search(re);
        if (idx >= 0 && (cut < 0 || idx < cut)) cut = idx;
      }
      if (cut >= 0) {
        const words = _visibleWords(afterH1.slice(0, cut));
        if (words.length < 10) {
          gaps.push({
            id: 'collection_description_empty',
            gapId: 'collection_description_empty',
            issue: `Collection page carries ~no descriptive copy (${words.length} words between the headline and the product grid)`,
            remediation: 'Add a factual collection description (what the range is, materials, care, who it suits) above the product grid.',
            pageType: type,
            wordCount: words.length,
          });
        }
      }
    }
  }
  return gaps;
}

const CCTLD_REGION = Object.freeze({ uk: 'GB' });

/**
 * DEEP-SCAN/1.0: html lang vs the market the domain's ccTLD declares
 * (informational severity — a signal, not a defect with a price tag).
 * Fires when the lang carries a region that contradicts the ccTLD
 * market, or no region at all on a ccTLD domain.
 */
function inspectLangLocale(html, host) {
  const src = String(html || '');
  const hostname = String(host || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
  if (!src.trim() || !hostname) return [];
  const labels = hostname.split('.').filter(Boolean);
  const cc = labels.length >= 2 ? labels[labels.length - 1] : '';
  if (!/^[a-z]{2}$/.test(cc)) return [];
  const htmlTag = _stripNonContent(src).match(/<html\b[^>]*>/i);
  if (!htmlTag) return [];
  const langAttr = htmlTag[0].match(/\blang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const langVal = langAttr ? String(langAttr[1] || langAttr[2] || langAttr[3] || '').trim() : '';
  if (!langVal) return []; // missing lang is wcag_missing_lang's signal
  const market = CCTLD_REGION[cc] || cc.toUpperCase();
  const region = (langVal.split('-')[1] || '').toUpperCase();
  if (region && region === market) return [];
  return [{
    id: 'lang_locale_mismatch',
    gapId: 'lang_locale_mismatch',
    severity: 'info',
    issue: region
      ? `html lang is "${langVal}" (region ${region}) while the domain's market is ${market} (.${cc})`
      : `html lang is "${langVal}" with no region subtag while the domain's market is ${market} (.${cc})`,
    remediation: `Set the html lang to the market locale (e.g. ${langVal.split('-')[0]}-${market}) so browsers, screen readers and search engines read the page as written for the ${market} market.`,
    lang: langVal,
    market,
  }];
}


/**
 * Detector 4 (#1469): multi-domain portfolio detector (>= 3 unique valid domains).
 */
function inspectPortfolioDomains(domains) {
  const list = Array.isArray(domains) ? domains : [];
  const valid = new Set();
  for (const raw of list) {
    const s = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[/?#].*$/, '')
      .replace(/[^a-z0-9.-]/g, '');
    if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s)) {
      valid.add(s);
    }
  }
  if (valid.size < 3) return [];
  const uniqueDomains = Array.from(valid).sort();
  return [{
    id: 'multi_domain_portfolio',
    gapId: 'multi_domain_portfolio',
    issue: `Multi-domain portfolio detected (${uniqueDomains.length} scanned domains)`,
    remediation: 'Consolidate weekly monitoring and white-label reports under an agency plan.',
    domainCount: uniqueDomains.length,
    domains: uniqueDomains.slice(0, 50),
  }];
}

/**
 * Select ranked, evidence-backed, margin-guarded offers (max 3).
 *
 * input: {
 *   domain?, audit?, findings?: [{ gapId, issue, remediation? }],
 *   purchases?, memory?, ownedFixActive?, ownedMonitor?,
 *   shelf?, catalogById?, estimatedVariableCostBySku?
 * }
 */
function selectOffers(input) {
  const opts = input && typeof input === 'object' ? input : {};
  const audit = opts.audit && typeof opts.audit === 'object' ? opts.audit : null;
  if (!audit) return [];

  const domain = String(opts.domain || audit.host || audit.domain || '').trim();
  const scannedAt = audit.scannedAt || null;
  const purchases = Array.isArray(opts.purchases) ? opts.purchases : [];
  const memory = opts.memory && typeof opts.memory === 'object' ? opts.memory : null;
  const ownedFixActive = opts.ownedFixActive === true
    || purchases.some((p) => p && p.kind === 'fix' && ['awaiting_install', 'watching'].includes(p.status));
  const ownedMonitor = opts.ownedMonitor === true
    || purchases.some((p) => p && p.kind === 'monitor' && p.status === 'enrolled');

  const rawFindings = Array.isArray(opts.findings) ? opts.findings : [];
  const fixable = rawFindings.filter((f) => f && FIXABLE_GAP_SET.has(String(f.gapId || f.id || '')));
  const fixableIds = Array.from(new Set(fixable.map((f) => String(f.gapId || f.id))));
  // DEEP-SCAN/1.0: the Fix Pack / DFY class covers the ACME gaps plus the
  // deep per-page classes (split/incomplete schema, textless H1, stub
  // llms.txt) — same delivery stack, same artefact family.
  const packFixable = fixable.filter((f) => {
    const id = String(f.gapId || f.id || '');
    return FIXABLE_ACME_GAPS.includes(id) || DEEP_FIXPACK_GAPS.includes(id) || DEEP_LLMS_GAPS.includes(id);
  });
  const packFixableIds = Array.from(new Set(packFixable.map((f) => String(f.gapId || f.id))));
  const agenticFindings = rawFindings.filter((f) => f && AGENTIC_MANIFEST_GAPS.includes(String(f.gapId || f.id || '')));
  const contentFindings = rawFindings.filter((f) => f && (CONTENT_SIGNAL_GAPS.includes(String(f.gapId || f.id || '')) || DEEP_CONTENT_GAPS.includes(String(f.gapId || f.id || ''))));
  const portfolioFindings = rawFindings.filter((f) => f && PORTFOLIO_GAPS.includes(String(f.gapId || f.id || '')));

  const lookup = _makeLookup(opts);
  const offers = [];
  const seenIds = new Set();

  function pushOffer(rule, sku, coversGapIds, evidence, reason) {
    if (!rule || !sku || seenIds.has(sku.serviceId)) return;
    if (!Array.isArray(evidence) || evidence.length === 0) return;
    if (!_isRuleEligible(rule, sku, opts)) return;
    const offer = Object.assign({}, sku, {
      role: rule.role,
      coversGapIds: coversGapIds.slice(),
      evidence,
      reason,
      rank: rule.rank,
      evidenceRule: 'WP-134 v2: mapped strictly to measured findings and margin floors',
    });
    if (rule.honestyNote) offer.honestyNote = rule.honestyNote;
    if (memory && memory.gapChanges && Array.isArray(memory.gapChanges.reappeared) && coversGapIds.length) {
      const back = coversGapIds.filter((g) => memory.gapChanges.reappeared.includes(g));
      if (back.length && Array.isArray(memory.scans) && memory.scans.length > 1) {
        const prevAt = String(memory.scans[memory.scans.length - 2].scannedAt || '').slice(0, 10);
        const latestAt = String(memory.scans[memory.scans.length - 1].scannedAt || '').slice(0, 10);
        offer.historyNote = 'Includes ' + back.join(', ') + ' — measured closed on the '
          + prevAt + ' scan and open again on the ' + latestAt + ' scan.';
      }
    }
    seenIds.add(sku.serviceId);
    offers.push(offer);
  }

  // Rank 1: cheapest specialized SKU covering ALL fixable gaps, else Fix Pack (<= 5 gaps).
  if (fixableIds.length && !ownedFixActive) {
    const fixEvidence = fixable.map((f) => ({
      gapId: String(f.gapId || f.id),
      issue: String(f.issue || f.gapId || f.id),
      scannedAt,
    }));
    const dateLabel = scannedAt ? String(scannedAt).slice(0, 10) : 'latest';
    const baseReason = 'Closes ' + fixableIds.length + ' measured gap(s) from the '
      + dateLabel + ' scan' + (domain ? ' of ' + domain : '') + '.';

    let specializedMatched = null;
    for (const rule of EVIDENCE_RULES) {
      if (rule.role !== 'direct_fix' || !Array.isArray(rule.exclusiveFor)) continue;
      const excl = new Set(rule.exclusiveFor);
      if (fixableIds.length <= (rule.maxGaps || 99) && fixableIds.every((id) => excl.has(id))) {
        const sku = _normalizeSku(lookup(rule.serviceId), rule);
        if (_isRuleEligible(rule, sku, opts)) {
          if (!specializedMatched || sku.listPriceUsd < specializedMatched.sku.listPriceUsd) {
            specializedMatched = { rule, sku };
          }
        }
      }
    }

    if (specializedMatched) {
      pushOffer(specializedMatched.rule, specializedMatched.sku, fixableIds, fixEvidence, baseReason);
    } else if (packFixableIds.length > 0 && packFixableIds.length <= 5) {
      const fixPackRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-ai-fix-pack');
      const fixPackSku = fixPackRule ? _normalizeSku(lookup(fixPackRule.serviceId), fixPackRule) : null;
      const fpEvidence = packFixable.map((f) => ({
        gapId: String(f.gapId || f.id),
        issue: String(f.issue || f.gapId || f.id),
        scannedAt,
      }));
      const fpReason = 'Closes ' + packFixableIds.length + ' measured gap(s) from the '
        + dateLabel + ' scan' + (domain ? ' of ' + domain : '') + '.';
      pushOffer(fixPackRule, fixPackSku, packFixableIds, fpEvidence, fpReason);
    }

    if (!specializedMatched && fixableIds.some((id) => WCAG_BASIC_GAPS.includes(id))) {
      // Mixed WCAG + technical gaps: also surface the dedicated WCAG CLI kit if eligible.
      const wcagRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-eaa-wcag-fix-kit');
      const wcagGaps = fixable.filter((f) => WCAG_BASIC_GAPS.includes(String(f.gapId || f.id || '')));
      const wcagIds = Array.from(new Set(wcagGaps.map((f) => String(f.gapId || f.id))));
      const wcagSku = wcagRule ? _normalizeSku(lookup(wcagRule.serviceId), wcagRule) : null;
      pushOffer(
        wcagRule,
        wcagSku,
        wcagIds,
        wcagGaps.map((f) => ({ gapId: String(f.gapId || f.id), issue: String(f.issue || f.gapId || f.id), scannedAt })),
        'Addresses ' + wcagIds.length + ' basic automated HTML accessibility signal(s) from the ' + dateLabel + ' scan.',
      );
    }

    // Rank 2: DFY alternative sized to the measured pack-fixable gap count.
    if (packFixableIds.length > 0) {
      const dfyRules = EVIDENCE_RULES
        .filter((r) => r.role === 'dfy' && r.maxGaps >= packFixableIds.length)
        .sort((a, b) => a.maxGaps - b.maxGaps);
      const dfyRule = dfyRules[0] || null;
      const dfySku = dfyRule ? _normalizeSku(lookup(dfyRule.serviceId), dfyRule) : null;
      const dfyEvidence = packFixable.map((f) => ({
        gapId: String(f.gapId || f.id),
        issue: String(f.issue || f.gapId || f.id),
        scannedAt,
      }));
      const dfyReason = 'Closes ' + packFixableIds.length + ' measured gap(s) from the '
        + dateLabel + ' scan' + (domain ? ' of ' + domain : '') + '.';
      pushOffer(dfyRule, dfySku, packFixableIds, dfyEvidence, dfyReason);
    }
  }

  // Detector 2: public agentic manifest detected -> safety CLI ($99) & governance kit ($299).
  if (agenticFindings.length > 0) {
    const dateLabel = scannedAt ? String(scannedAt).slice(0, 10) : 'latest';
    const agEv = agenticFindings.map((f) => ({
      gapId: 'agentic_manifest_present',
      issue: String(f.issue || 'Public agentic manifest detected'),
      scannedAt,
    }));
    const safetyRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-ai-skill-safety-kit');
    const safetySku = safetyRule ? _normalizeSku(lookup(safetyRule.serviceId), safetyRule) : null;
    pushOffer(safetyRule, safetySku, ['agentic_manifest_present'], agEv, 'Detected public agent manifest on the ' + dateLabel + ' scan — automated static safety scan.');

    const govRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-dgg-proof-governance-kit');
    const govSku = govRule ? _normalizeSku(lookup(govRule.serviceId), govRule) : null;
    pushOffer(govRule, govSku, ['agentic_manifest_present'], agEv, 'Detected public agent manifest on the ' + dateLabel + ' scan — governance & anti-oscillation kit.');
  }

  // Detector 3 + DEEP-SCAN content classes: thin content / missing FAQ
  // markup / absent FAQ / empty collection copy -> one-time content pack
  // ($79; autopilot stays gated off). Evidence carries the REAL gap ids.
  if (contentFindings.length > 0) {
    const dateLabel = scannedAt ? String(scannedAt).slice(0, 10) : 'latest';
    const ctIds = Array.from(new Set(contentFindings.map((f) => String(f.gapId || f.id))));
    const ctEv = contentFindings.map((f) => ({
      gapId: String(f.gapId || f.id),
      issue: String(f.issue || 'Thin visible content / missing FAQ markup'),
      scannedAt,
    }));
    const packRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-seo-content-pack');
    const packSku = packRule ? _normalizeSku(lookup(packRule.serviceId), packRule) : null;
    pushOffer(packRule, packSku, ctIds, ctEv, 'Measured content/FAQ signal (' + ctIds.join(', ') + ') on the ' + dateLabel + ' scan — one-time pack.');
  }

  // Detector 4: multi-domain portfolio (>= 3 scanned domains) -> agency prepaid 30-day term.
  if (portfolioFindings.length > 0 && !ownedMonitor) {
    const pFinding = portfolioFindings[0];
    const domainCount = Math.max(3, Number(pFinding.domainCount || 3));
    const tier = AGENCY_TIERS.find((t) => t.maxDomains >= domainCount) || AGENCY_TIERS[AGENCY_TIERS.length - 1];
    const agencyRule = EVIDENCE_RULES.find((r) => r.serviceId === tier.serviceId);
    const agencySku = agencyRule ? _normalizeSku(lookup(agencyRule.serviceId), agencyRule) : null;
    pushOffer(
      agencyRule,
      agencySku,
      ['multi_domain_portfolio'],
      [{
        kind: 'multi_domain_portfolio',
        gapId: 'multi_domain_portfolio',
        issue: String(pFinding.issue || `${domainCount} scanned domains on record`),
        scannedAt,
      }],
      domainCount + ' scanned domains on record — prepaid 30-day white-label monitoring.',
    );
  }

  // Rank 3: Monitor (MONBILL/1.0 prepaid 30-day term) on clean scan OR verified fix OR reappeared gap.
  if (!ownedMonitor) {
    const monRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-website-audit-monitor');
    const monSku = monRule ? _normalizeSku(lookup(monRule.serviceId), monRule) : null;
    const dateLabel = scannedAt ? String(scannedAt).slice(0, 10) : 'latest';
    const reappeared = (memory && memory.gapChanges && Array.isArray(memory.gapChanges.reappeared))
      ? memory.gapChanges.reappeared : [];
    const verifiedFixes = (memory && Array.isArray(memory.fixes)) ? memory.fixes : [];

    if (rawFindings.length === 0) {
      pushOffer(
        monRule,
        monSku,
        [],
        [{
          kind: 'clean_scan',
          issue: 'All ' + (audit.checksTotal || 12) + ' measured checks passed on the dated scan; the monitor watches for drift.',
          scannedAt,
        }],
        'Measured clean scan on ' + dateLabel + ' — prepaid 30-day drift protection, not a fix.',
      );
    } else if (reappeared.length > 0) {
      pushOffer(
        monRule,
        monSku,
        [],
        reappeared.slice(0, 5).map((gapId) => ({
          kind: 'reappeared_gap',
          gapId,
          issue: 'Gap ' + gapId + ' measured closed previously and reappeared on the latest scan.',
          scannedAt,
        })),
        'Measured regression (' + reappeared.join(', ') + ') — prepaid 30-day drift protection.',
      );
    } else if (verifiedFixes.length > 0) {
      pushOffer(
        monRule,
        monSku,
        [],
        [{
          kind: 'verified_fix',
          issue: verifiedFixes.length + ' verified fix(es) recorded; weekly re-scans detect regressions early.',
          scannedAt,
        }],
        'Verified fix on record — prepaid 30-day drift protection.',
      );
    }
  }

  return offers
    .filter((o) => Array.isArray(o.evidence) && o.evidence.length > 0)
    .sort((a, b) => (a.rank - b.rank) || (a.listPriceUsd - b.listPriceUsd))
    .slice(0, MAX_OFFERS);
}

module.exports = {
  PROTOCOL,
  MAX_OFFERS,
  VARIABLE_COST_CAP_RATIO,
  REFERRAL_COMMISSION_PCT,
  MONBILL_NOTE,
  WCAG_HONESTY_NOTE,
  AGENTIC_HONESTY_NOTE,
  CONTENT_HONESTY_NOTE,
  FIXABLE_ACME_GAPS,
  WCAG_BASIC_GAPS,
  AGENTIC_MANIFEST_GAPS,
  CONTENT_SIGNAL_GAPS,
  PORTFOLIO_GAPS,
  DEEP_SCHEMA_GAPS,
  DEEP_FIXPACK_GAPS,
  DEEP_LLMS_GAPS,
  DEEP_CONTENT_GAPS,
  DEEP_INFO_GAPS,
  AGENCY_TIERS,
  EVIDENCE_RULES,
  inspectWcagBasics,
  inspectAgenticManifests,
  inspectContentSignals,
  inspectPortfolioDomains,
  parseSitemapUrls,
  isSitemapIndex,
  classifyPageType,
  selectDeepScanSample,
  inspectJsonLd,
  inspectLlmsQuality,
  inspectH1Semantics,
  inspectDeepContent,
  inspectLangLocale,
  selectOffers,
};
