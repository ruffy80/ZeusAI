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
]);

const AGENTIC_MANIFEST_GAPS = Object.freeze(['agentic_manifest_present']);
const CONTENT_SIGNAL_GAPS = Object.freeze(['thin_content_no_faq']);
const PORTFOLIO_GAPS = Object.freeze(['multi_domain_portfolio']);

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
    exclusiveFor: ['llms_txt_present', 'robots_txt_ai_crawlers'],
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers'],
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
    triggers: CONTENT_SIGNAL_GAPS,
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
    triggers: FIXABLE_ACME_GAPS,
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
    triggers: FIXABLE_ACME_GAPS,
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
    triggers: FIXABLE_ACME_GAPS,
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
    triggers: FIXABLE_ACME_GAPS,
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
  // Fail-closed gated SKUs (#1469 decision 2): do NOT emit until per-subscriber
  // runtime ai-cost-ledger caps (<= 40% of net@floor) are implemented and tested.
  {
    serviceId: 'instant-content-autopilot',
    role: 'recurring_growth',
    rank: 3,
    triggers: ['thin_content_no_faq'],
    usesLlm: true,
    manualWork: false,
    costCapEnforced: false,
    variableCostCapRatio: VARIABLE_COST_CAP_RATIO,
    billingModel: 'prepaid_30d_term',
  },
  {
    serviceId: 'instant-citation-monitor-starter',
    role: 'recurring_growth',
    rank: 3,
    triggers: ['llms_txt_present', 'robots_txt_ai_crawlers'],
    usesLlm: true,
    manualWork: false,
    costCapEnforced: false,
    variableCostCapRatio: VARIABLE_COST_CAP_RATIO,
    billingModel: 'prepaid_30d_term',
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

const FIXABLE_GAP_SET = new Set([...FIXABLE_ACME_GAPS, ...WCAG_BASIC_GAPS]);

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
  const acmeFixable = fixable.filter((f) => FIXABLE_ACME_GAPS.includes(String(f.gapId || f.id || '')));
  const acmeFixableIds = Array.from(new Set(acmeFixable.map((f) => String(f.gapId || f.id))));
  const agenticFindings = rawFindings.filter((f) => f && AGENTIC_MANIFEST_GAPS.includes(String(f.gapId || f.id || '')));
  const contentFindings = rawFindings.filter((f) => f && CONTENT_SIGNAL_GAPS.includes(String(f.gapId || f.id || '')));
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
    } else if (acmeFixableIds.length > 0 && acmeFixableIds.length <= 5) {
      const fixPackRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-ai-fix-pack');
      const fixPackSku = fixPackRule ? _normalizeSku(lookup(fixPackRule.serviceId), fixPackRule) : null;
      const fpEvidence = acmeFixable.map((f) => ({
        gapId: String(f.gapId || f.id),
        issue: String(f.issue || f.gapId || f.id),
        scannedAt,
      }));
      const fpReason = 'Closes ' + acmeFixableIds.length + ' measured gap(s) from the '
        + dateLabel + ' scan' + (domain ? ' of ' + domain : '') + '.';
      pushOffer(fixPackRule, fixPackSku, acmeFixableIds, fpEvidence, fpReason);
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

    // Rank 2: DFY alternative sized to the measured ACME gap count.
    if (acmeFixableIds.length > 0) {
      const dfyRules = EVIDENCE_RULES
        .filter((r) => r.role === 'dfy' && r.maxGaps >= acmeFixableIds.length)
        .sort((a, b) => a.maxGaps - b.maxGaps);
      const dfyRule = dfyRules[0] || null;
      const dfySku = dfyRule ? _normalizeSku(lookup(dfyRule.serviceId), dfyRule) : null;
      const dfyEvidence = acmeFixable.map((f) => ({
        gapId: String(f.gapId || f.id),
        issue: String(f.issue || f.gapId || f.id),
        scannedAt,
      }));
      const dfyReason = 'Closes ' + acmeFixableIds.length + ' measured gap(s) from the '
        + dateLabel + ' scan' + (domain ? ' of ' + domain : '') + '.';
      pushOffer(dfyRule, dfySku, acmeFixableIds, dfyEvidence, dfyReason);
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

  // Detector 3: thin content / missing FAQ markup -> one-time content pack ($79; autopilot stays gated off).
  if (contentFindings.length > 0) {
    const dateLabel = scannedAt ? String(scannedAt).slice(0, 10) : 'latest';
    const ctEv = contentFindings.map((f) => ({
      gapId: 'thin_content_no_faq',
      issue: String(f.issue || 'Thin visible content / missing FAQ markup'),
      scannedAt,
    }));
    const packRule = EVIDENCE_RULES.find((r) => r.serviceId === 'instant-seo-content-pack');
    const packSku = packRule ? _normalizeSku(lookup(packRule.serviceId), packRule) : null;
    pushOffer(packRule, packSku, ['thin_content_no_faq'], ctEv, 'Measured thin content/FAQ signal on the ' + dateLabel + ' scan — one-time pack.');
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
  AGENCY_TIERS,
  EVIDENCE_RULES,
  inspectWcagBasics,
  inspectAgenticManifests,
  inspectContentSignals,
  inspectPortfolioDomains,
  selectOffers,
};
