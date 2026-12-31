'use strict';

/**
 * SECOND-OPINION/1.0 — Independent Competitor-Audit Referee (WP-144).
 *
 * Pure, deterministic, zero-dependency module (zero timers, zero network I/O,
 * zero disk writes, zero LLM hallucination cost on require()).
 *
 * What it solves:
 *   Agencies, freelancers, and monitoring tools routinely hand prospects scary
 *   audit PDFs ("missing llms.txt", "AI crawlers blocked", "missing HSTS").
 *   Buyers cannot tell which claims are real, already fixed (stale), or false
 *   upsell bait. SECOND-OPINION/1.0 extracts verifiable technical claims from
 *   pasted audit text, cross-checks every claim strictly against a measured
 *   ZeusAI scan of the same domain, and labels each claim:
 *     - confirmed    : claimed problem AND still failing on fresh measurement
 *     - contradicted : claimed problem AND already passing on fresh measurement
 *     - stale        : passes now AND (failed in priorAudit OR auditDate > 30d)
 *     - unverifiable : subjective opinion / unverifiable guarantee (never guessed)
 *
 * Evidence-rule offer mapping (WP-134):
 *   Recommends ONLY the cheapest sufficient live publicShelf() SKU covering
 *   CONFIRMED issues (instant-llms-express $9 -> instant-ai-fix-pack $19 ->
 *   instant-security-headers-pqc-kit $99 -> instant-dfy-fix-starter $299).
 *   When 0 issues are confirmed, emits offer: null (pay $0).
 *
 * Honesty contract:
 *   - Never claims "world-first" or guaranteed AI citations/rankings.
 *   - Never fabricates a scan result when no measured audit is supplied.
 */

const PROTOCOL = 'SECOND-OPINION/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const STALE_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const CHECK_PATTERNS = Object.freeze([
  { id: 'llms_txt_present', label: 'AI Agent Readiness (/llms.txt)', re: /\bllms\.txt\b|\bllms-full\.txt\b/i },
  { id: 'robots_txt_ai_crawlers', label: 'AI Crawler Access (/robots.txt)', re: /\brobots\.txt\b|\bgptbot\b|\boai-searchbot\b|\bperplexitybot\b|\bclaudebot\b|\bai\s+crawlers?\b/i },
  { id: 'sitemap_present', label: 'XML Sitemap (/sitemap.xml)', re: /\bsitemap(?:\.xml)?\b/i },
  { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', re: /\bjson-?ld\b|\bschema\.org\b|\bstructured\s+data\b|\bschema\s+markup\b/i },
  { id: 'security_hsts', label: 'HTTPS Strict-Transport-Security (HSTS)', re: /\bhsts\b|\bstrict-transport-security\b/i },
  { id: 'security_csp', label: 'Security Headers (CSP / X-Frame-Options)', re: /\bcsp\b|\bcontent-security-policy\b|\bx-frame-options\b|\bx-content-type-options\b|\bsecurity\s+headers\b/i },
  { id: 'canonical_present', label: 'Canonical URL', re: /\bcanonical\b/i },
  { id: 'meta_description', label: 'Meta Description', re: /\bmeta\s+description\b/i },
  { id: 'title_present', label: 'SEO Title Tag', re: /\btitle\s+tag\b|\bmissing\s+(?:seo\s+)?title\b|\b<title>\b/i },
  { id: 'single_h1', label: 'Single Semantic H1', re: /\bh1\s+tag\b|\bmultiple\s+h1s?\b|\bmissing\s+h1\b|\bsingle\s+h1\b/i },
  { id: 'og_social_cards', label: 'OpenGraph / Social Share Cards', re: /\bopen\s*graph\b|\bog:title\b|\bog:image\b|\bsocial\s+(?:share\s+)?cards?\b/i },
  { id: 'http_200', label: 'HTTP 200 Reachability', re: /\bhttp\s*(?:4\d\d|5\d\d)\b|\bunreachable\b|\bnot\s+returning\s+200\b|\bdowntime\b|\bsite\s+down\b/i },
]);

const PROBLEM_CUE_RE = /\b(missing|absent|no\s+|not\s+(?:found|present|configured|enabled|set|valid|implemented|detected|working|serving|allowed|indexed|included)|isn't|aren't|doesn't|don't|hasn't|blocked|blocking|disallow|fails?|failing|failed|broken|invalid|weak|lacks?|lacking|needs?|without|unconfigured|404|500|502|503|multiple|duplicate|too\s+long|too\s+short|empty|error|issue|warning|gap|fix|add|enable|publish|configure)\b/i;
const PASS_CUE_RE = /\b(present|configured|enabled|valid|found|passes|passed|ok|healthy|properly\s+set|already\s+exists|good)\b/i;
const UNVERIFIABLE_CUE_RE = /\b(guarantee[ds]?\s+(?:#1|top|citations?|rankings?|traffic|revenue)|domain\s+authority|backlink\s+quality|brand\s+vibes?|design\s+feels?|ai\s+sentiment|share\s+of\s+voice|guaranteed\s+chatgpt)\b/i;

const LLMS_EXPRESS_CHECKS = new Set(['llms_txt_present', 'robots_txt_ai_crawlers']);
const SECURITY_KIT_CHECKS = new Set(['security_hsts', 'security_csp']);
const FIX_PACK_CHECKS = new Set([
  'llms_txt_present',
  'robots_txt_ai_crawlers',
  'sitemap_present',
  'structured_jsonld',
  'canonical_present',
  'meta_description',
  'title_present',
  'single_h1',
  'og_social_cards',
]);

function safeDomain(input) {
  const s = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
    .replace(/[^a-z0-9.-]/g, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function splitClaimSegments(rawText) {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9•*-])/)
    .map((s) => s.replace(/^[\s•*\-–—\d.)]+/, '').trim())
    .filter((s) => s.length >= 6)
    .slice(0, 80);
}

function extractClaims(auditText) {
  const segments = splitClaimSegments(auditText);
  const claims = [];
  const seenCheckIds = new Set();

  for (const text of segments) {
    let matchedAny = false;
    const isNegatedProblem = !PROBLEM_CUE_RE.test(text) && PASS_CUE_RE.test(text);
    if (isNegatedProblem) continue;

    for (const pat of CHECK_PATTERNS) {
      if (!pat.re.test(text)) continue;
      matchedAny = true;
      if (seenCheckIds.has(pat.id)) continue;
      seenCheckIds.add(pat.id);
      claims.push({
        checkId: pat.id,
        label: pat.label,
        claimText: text.slice(0, 220),
        claimedState: 'problem',
      });
    }

    if (!matchedAny && UNVERIFIABLE_CUE_RE.test(text)) {
      claims.push({
        checkId: null,
        label: 'Unverifiable / non-technical claim',
        claimText: text.slice(0, 220),
        claimedState: 'unverifiable',
      });
    }
  }
  return claims;
}

function indexAuditChecks(audit) {
  const map = new Map();
  if (!audit || typeof audit !== 'object') return map;
  if (Array.isArray(audit.checks)) {
    for (const c of audit.checks) {
      if (c && c.id) map.set(String(c.id), Boolean(c.pass));
    }
  }
  if (Array.isArray(audit.detectedGaps)) {
    for (const g of audit.detectedGaps) {
      if (g && g.id && !map.has(String(g.id))) map.set(String(g.id), false);
    }
  }
  return map;
}

function _loadShelf(passedShelf) {
  if (Array.isArray(passedShelf)) return passedShelf;
  try {
    return require('../../src/commerce/public-shelf').publicShelf() || [];
  } catch (_) {
    return [];
  }
}

function _pickSku(shelf, preferredIds) {
  for (const id of preferredIds) {
    const sku = shelf.find((r) => r && r.id === id && r.buyable !== false && Number.isFinite(Number(r.priceUsd)));
    if (sku) {
      const listPriceUsd = Number(sku.priceUsd);
      const btcPriceUsd = Number.isFinite(Number(sku.priceBtcPayUsd))
        ? Number(sku.priceBtcPayUsd)
        : Math.round(listPriceUsd * 0.9 * 100) / 100;
      const checkoutUrl = String(sku.ctaHref || '').startsWith('http')
        ? String(sku.ctaHref)
        : PUBLIC_ORIGIN + (sku.ctaHref || ('/checkout/?plan=' + encodeURIComponent(sku.id)));
      return {
        sku: sku.id,
        title: sku.title,
        listPriceUsd,
        btcPriceUsd,
        checkoutUrl,
      };
    }
  }
  return null;
}

/**
 * WP-134 evidence-rule offer mapper: picks the cheapest sufficient live SKU
 * covering ONLY confirmed failing check IDs. Returns null when confirmed = [].
 */
function selectEvidenceOffer(confirmedIds, passedShelf) {
  const ids = Array.isArray(confirmedIds) ? Array.from(new Set(confirmedIds.filter(Boolean))) : [];
  if (ids.length === 0) return null;
  const shelf = _loadShelf(passedShelf);
  const onlyLlms = ids.every((id) => LLMS_EXPRESS_CHECKS.has(id));
  const onlySecurity = ids.every((id) => SECURITY_KIT_CHECKS.has(id));
  const onlyFixPack = ids.every((id) => FIX_PACK_CHECKS.has(id));

  let preferred;
  if (onlyLlms) {
    preferred = ['instant-llms-express', 'instant-ai-fix-pack', 'instant-dfy-fix-starter'];
  } else if (onlySecurity) {
    preferred = ['instant-security-headers-pqc-kit', 'instant-dfy-fix-starter'];
  } else if (onlyFixPack) {
    preferred = ['instant-ai-fix-pack', 'instant-dfy-fix-starter'];
  } else {
    preferred = ['instant-dfy-fix-starter', 'instant-ai-fix-pack'];
  }
  const picked = _pickSku(shelf, preferred);
  if (!picked) return null;
  return {
    ...picked,
    evidenceCheckIds: ids,
    evidenceRule: 'WP-134: mapped strictly to confirmed failing checks only',
  };
}

function evaluateSecondOpinion(input) {
  const opts = input && typeof input === 'object' ? input : {};
  const domain = safeDomain(opts.domain);
  if (!domain) {
    return { ok: false, error: 'invalid_domain' };
  }
  const auditText = String(opts.auditText || '').trim();
  if (!auditText) {
    return { ok: false, error: 'empty_audit_text' };
  }
  if (!opts.freshAudit || typeof opts.freshAudit !== 'object') {
    return { ok: false, error: 'no_measured_audit' };
  }

  const nowMs = Number(opts.nowMs || Date.now());
  const parsedAuditDate = opts.auditDate ? Date.parse(String(opts.auditDate)) : NaN;
  const isAuditOld = Number.isFinite(parsedAuditDate) && (nowMs - parsedAuditDate) > STALE_AGE_MS;

  const freshMap = indexAuditChecks(opts.freshAudit);
  const priorMap = indexAuditChecks(opts.priorAudit);
  const claims = extractClaims(auditText);

  const verdicts = [];
  const counts = { confirmed: 0, contradicted: 0, stale: 0, unverifiable: 0 };
  const confirmedCheckIds = [];

  for (const c of claims) {
    if (!c.checkId || c.claimedState === 'unverifiable') {
      counts.unverifiable += 1;
      verdicts.push({
        checkId: null,
        label: c.label,
        claimText: c.claimText,
        verdict: 'unverifiable',
        measuredPass: null,
        reason: 'Not measurable by live technical HTTP/HTML/header checks (subjective or unverifiable guarantee).',
      });
      continue;
    }

    if (!freshMap.has(c.checkId)) {
      counts.unverifiable += 1;
      verdicts.push({
        checkId: c.checkId,
        label: c.label,
        claimText: c.claimText,
        verdict: 'unverifiable',
        measuredPass: null,
        reason: `Check ${c.checkId} was not present in the measured ZeusAI scan.`,
      });
      continue;
    }

    const passNow = freshMap.get(c.checkId);
    if (!passNow) {
      counts.confirmed += 1;
      confirmedCheckIds.push(c.checkId);
      verdicts.push({
        checkId: c.checkId,
        label: c.label,
        claimText: c.claimText,
        verdict: 'confirmed',
        measuredPass: false,
        reason: `Confirmed by live scan: ${c.checkId} is currently failing.`,
      });
      continue;
    }

    const failedPreviously = priorMap.has(c.checkId) && priorMap.get(c.checkId) === false;
    if (failedPreviously || isAuditOld) {
      counts.stale += 1;
      verdicts.push({
        checkId: c.checkId,
        label: c.label,
        claimText: c.claimText,
        verdict: 'stale',
        measuredPass: true,
        reason: failedPreviously
          ? `Stale: ${c.checkId} failed in the earlier scan, but passes now.`
          : `Stale: competitor audit date is >30 days old and ${c.checkId} passes now.`,
      });
    } else {
      counts.contradicted += 1;
      verdicts.push({
        checkId: c.checkId,
        label: c.label,
        claimText: c.claimText,
        verdict: 'contradicted',
        measuredPass: true,
        reason: `Contradicted by live scan: ${c.checkId} already passes.`,
      });
    }
  }

  const offer = selectEvidenceOffer(confirmedCheckIds, opts.shelf);
  const measurableTotal = counts.confirmed + counts.contradicted + counts.stale;
  const accuracyPct = measurableTotal > 0
    ? Math.round((counts.confirmed / measurableTotal) * 100)
    : null;
  const refereeUrl = `${PUBLIC_ORIGIN}/audit/${domain}`;

  const summary = measurableTotal === 0
    ? `No measurable technical claims found to verify on ${domain} (${counts.unverifiable} unverifiable).`
    : `Checked ${measurableTotal} technical claim(s) on ${domain}: ${counts.confirmed} confirmed, ${counts.contradicted} contradicted, ${counts.stale} stale${counts.unverifiable ? `, ${counts.unverifiable} unverifiable` : ''}.`;

  const offerLine = offer
    ? `Cheapest sufficient fix: ${offer.title} — $${offer.listPriceUsd.toFixed(2)} list (Bitcoin -10%: $${offer.btcPriceUsd.toFixed(2)}).`
    : 'No confirmed technical issues from this audit — pay $0.';

  return {
    ok: true,
    protocol: PROTOCOL,
    domain,
    scannedAt: opts.freshAudit.scannedAt || null,
    measuredScore: Number.isFinite(Number(opts.freshAudit.score)) ? Number(opts.freshAudit.score) : null,
    counts,
    measurableTotal,
    accuracyPct,
    verdicts,
    confirmedCheckIds,
    offer,
    refereeUrl,
    summary,
    shareText: `${summary} ${offerLine} Inspect live evidence: ${refereeUrl}`,
    honestyNote: 'Technical checks measure HTTP/HTML/headers only and do not guarantee AI citations or search rankings.',
  };
}

module.exports = {
  PROTOCOL,
  CHECK_PATTERNS,
  safeDomain,
  extractClaims,
  selectEvidenceOffer,
  evaluateSecondOpinion,
};
