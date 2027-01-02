'use strict';

/**
 * UPWORK-HUNTER/1.0 — automatic Upwork job analysis + proposal drafting (WP-154).
 *
 * Owner directive 2027-01-01: every Upwork client request is analyzed
 * automatically — need extraction, real scan when a domain is present,
 * service/price matching from the live catalog — and ZeusAI applies
 * with the matched solutions and prices.
 *
 * This module is the pure, deterministic core of that pipeline. It
 * contains NO browser automation and NO scraping: Upwork prohibits
 * unattended bot automation (platform audit 2027-01-01, WORK_PLAN
 * WP-151), so submission stays Finch-driven in browser sessions.
 *
 * SESSION CONTRACT (Finch work sessions):
 *   1. Feed job records (from Gmail job alerts and Upwork search
 *      pages) into analyzeJob() / processJob(). Job record shape:
 *      { id?, title, description, budgetType: 'fixed'|'hourly',
 *        budgetAmount, client: { paymentVerified, rating, totalSpent,
 *        hireRate }, clientName?, url?, domain? }.
 *   2. processJob() appends every decision to the JSONL ledger
 *      (upwork-hunter-decisions.jsonl, DA-QUEUE pattern) so sessions
 *      and the channel report can read what the hunter did.
 *   3. Drafts marked NEEDS_SCAN: run the real free scan first
 *      (scanUrl in the analysis), then rebuild the draft with
 *      opts.scan = { domain, score, scannedAt, findings } so the
 *      submitted text carries measured findings only. A draft built
 *      without scan input NEVER contains a score or a finding.
 *   4. Submit FIT drafts via the browser (the session's own step).
 *      BORDERLINE drafts (today: client rating < 3.0) go to the owner
 *      as a one-tap decision — the Beach Boho precedent (2027-01-01:
 *      rating 2.0, owner approved, proposal $200 sent).
 *   5. After submission, markSubmitted(jobId, { connectsSpent,
 *      proposalUrl }) folds the ledger state to 'submitted'.
 *   6. In LATER sessions, when the platform shows what happened to a
 *      submitted proposal (viewed / replied / interview / hired /
 *      declined / expired), fold it back with markOutcome(jobId,
 *      outcome, at) (WP-161, atlas F-1). Outcomes are recorded ONLY
 *      from platform state the session actually observed — never
 *      inferred from silence or elapsed time (PROMISE/1.0 claim
 *      registered against markOutcome). Each new fold emits one
 *      MLL/1.0 event per matched service, keyed (serviceId,
 *      marketplace channel), so the WP-098 weekly report can learn
 *      per service instead of channel-globally; buildOutcomeSummary()
 *      is the deterministic per-(serviceId, channel) read model the
 *      WP-162 matrix consumes.
 *
 * Evidence law (same as COMPANION/1.0 / EVIDENCE-CATALOG/1.0): prices
 * are resolved at runtime from the live catalog — never hardcoded —
 * and no draft states a finding that was not measured.
 *
 * The proposal template's claims are registered in
 * src/commerce/promissory-claims.js (PROMISE/1.0): autonomous-system
 * framing, the Fix Pack credit, and the signed Proof-of-Fix line all
 * resolve to this module / their registered mechanisms.
 *
 * Standing proposal content (owner directive 2027-01-02): EVERY draft
 * states (a) that ZeusAI is an autonomous system specially trained in
 * the specific domains the job requires — the domains named from the
 * job's matched need classes (expertiseLineFor), never a generic
 * list — and (b) that its first scan is a DEEP scan which also hunts
 * for hidden problems the client does not know about
 * (PROPOSAL_DEEP_SCAN_LINE; the behaviour DEEP-SCAN/1.0 implements).
 * The deep-scan line promises scan behaviour only — it never claims
 * a finding; findings still enter a draft solely through a real scan.
 *
 * Same directive, extended 2027-01-02: every draft also carries the
 * subscription-offer element (subscriptionOfferFor) — when SUBFIT-
 * style fit signals fire, the draft names the fitting subscription
 * at its live catalog price on BILLSEM prepaid 30-day terms, framed
 * as prevention ("so the problems do not come back"); with no fit
 * signals there is NO subscription line (the evidence rule stands —
 * never a generic laundry list). And every draft closes with the
 * CLIENT-SIGNAL line (PROPOSAL_CLIENT_SIGNAL_LINE): anything further
 * the checks find is offered to the client as measured, at extra
 * cost — the behaviour CLIENT-SIGNAL/1.0 implements, stated up front.
 *
 * Same directive, extended again 2027-01-02: the draft presents the
 * FULL evidence-matched ladder (ladderServicesFor), not a single
 * service — entry fix → audit → the fixes for every measured gap
 * class in the scan (or, for NEEDS_SCAN drafts, the services matched
 * to the job's stated needs) → the fitting subscription → the DFY
 * tier when the measured gap set is large. Services the client did
 * not know they needed appear only where a measured finding proves
 * the need: a service with no measured gap or stated need behind it
 * never appears (the no-invented-findings law, applied to offers).
 *
 * Hunting priority (owner directive 2027-01-02): when a hunt
 * evaluates several candidate jobs, the FIT / BORDERLINE candidates
 * are applied to most-profitable-first, top-down by price.
 * expectedValueFor prices each candidate at its expected contract
 * value — the job's stated fixed budget where it has one, otherwise
 * the matched-offer value (the matched services at live catalog
 * prices, a monthly service counted at one month) — and
 * rankCandidates / rankedApplicationList emit the deterministic
 * ranked application list: expected value descending, jobId
 * ascending as the stable tie-break. A NO_FIT job never enters the
 * ranked list, whatever budget it states. The fit filters
 * themselves are unchanged by the ranking.
 *
 * PROOF-FIRST/1.0 (WP-172, owner innovation directive 2027-01-02):
 * when a real scan was supplied for the job's domain AND a sealed
 * pack record exists for it (proof-first.js — the Fix Pack's
 * file-type fixes pre-built from that scan and SHA-256
 * fingerprinted, contents undelivered), the draft annotates the
 * Fix Pack offer with the sealed-pack block: the fingerprint, the
 * exact checks the pack turns green on the verification re-scan,
 * and the fix-or-refund guarantee the FULFIL/1.0 acceptance gate
 * enforces. The block appears only when the ladder carries the
 * Fix Pack and every projected check was measured in the supplied
 * scan. A NEEDS_SCAN draft NEVER carries a fingerprint: no scan,
 * no pack, no claim.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'UPWORK-HUNTER/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const FIX_PACK_ID = 'instant-ai-fix-pack';
const AUDIT_ID = 'instant-website-audit';

// A client rating below this is not an automatic no — it is a human
// decision (Beach Boho, 2.0, owner-approved). At or above it, a job
// that passes the hard filters is a clean FIT.
const RATING_BORDERLINE_BELOW = 3.0;

// Upwork does not quote a proposal's Connects cost in the job record
// the session feeds us; when the session did not read the cost off
// the job page, the ledger records this estimate and its basis.
const CONNECTS_ESTIMATE_DEFAULT = 10;
const CONNECTS_ESTIMATE_BASIS = 'observed submission cost (Beach Boho proposal, 2027-01-01)';

/**
 * Deterministic need rules: job text -> EVIDENCE-CATALOG need classes.
 * Keyword rules only — no LLM, no inference beyond the declared text.
 * A rule may yield several classes (a bare website-SEO job is the
 * measure->fix pair: audit + schema/fixable).
 */
const NEED_RULES = Object.freeze([
  { re: /\bllms\.txt\b|\bllms\b/i, classes: ['llms'] },
  { re: /structured data|schema\.org|json-ld|rich (results|snippets)|meta tags?|canonical|open graph|\bh1\b|microdata/i, classes: ['schema'] },
  { re: /\bseo\b|search engine optimization/i, classes: ['audit', 'schema'] },
  { re: /\baudit\b|website review|site analysis|technical analysis/i, classes: ['audit'] },
  { re: /ai[-\s]?search|ai visibility|generative engine|answer engine/i, classes: ['audit'] },
  { re: /\bcontent\b|blog|copywriting|faq|product descriptions?|collection (copy|description)|thin content/i, classes: ['content'] },
  { re: /wcag|accessib|ada compliance|\beaa\b|alt text/i, classes: ['accessibility'] },
  { re: /security headers?|hsts|\bcsp\b|content security policy|https hardening|security hardening|post-quantum|\bpqc\b/i, classes: ['security'] },
  { re: /citation|brand mentions|mentioned (in|by) (chatgpt|perplexity|ai)|ai answers?|share of voice/i, classes: ['citation'] },
  { re: /brand monitoring|brand protection|typosquat|impersonat|phishing|trademark (watch|monitoring)/i, classes: ['brand'] },
]);

/**
 * Class -> matched services. `lead` is the service the draft presents
 * first for the class; `also` services are listed after it. `fixable`
 * marks the classes the $19 Fix Pack route covers (the drop-in file
 * pack: llms.txt / robots / JSON-LD / headers), where the draft leads
 * with the Fix-Pack-first step whenever the Fix Pack is matched.
 * `line` is the draft's one-line description of the lead service —
 * mechanism-true wording only (PROMISE/1.0).
 */
const NEED_CLASSES = Object.freeze({
  audit: {
    label: 'Website SEO / AI-search & security audit',
    lead: AUDIT_ID,
    also: [],
    fixable: false,
    line: 'the full SEO / AI-search & security audit of your site, with a dated public report',
  },
  schema: {
    label: 'Structured data & on-page technical fixes',
    lead: FIX_PACK_ID,
    also: [AUDIT_ID],
    fixable: true,
    line: 'the first measured fixes for your site — produced automatically, applied through a one-command bundle (ZeusAI never holds your credentials), then verified by re-scan',
  },
  llms: {
    label: 'AI-crawler readiness (/llms.txt)',
    lead: 'instant-llms-express',
    also: [FIX_PACK_ID],
    fixable: true,
    line: 'a production /llms.txt for your site plus the AI-crawler robots.txt block',
  },
  content: {
    label: 'SEO / AI-search content',
    lead: 'instant-seo-content-pack',
    also: [],
    fixable: false,
    line: 'publish-ready SEO / AI-search content written from your measured gaps',
  },
  accessibility: {
    label: 'WCAG / EAA accessibility fixes',
    lead: 'instant-eaa-wcag-fix-kit',
    also: [],
    fixable: false,
    line: 'fixes the basic WCAG/EAA HTML signals (page language, image alt text, form labels) — a self-serve kit, not a manual legal certification',
  },
  security: {
    label: 'Security headers & TLS hardening',
    lead: 'instant-security-headers-pqc-kit',
    also: [FIX_PACK_ID],
    fixable: true,
    line: 'the HSTS / CSP security-header set and post-quantum TLS readiness kit for your stack',
  },
  citation: {
    label: 'AI citation & competitor monitoring',
    lead: 'instant-citation-monitor-starter',
    also: [],
    fixable: false,
    line: 'tracks how AI search engines present your brand versus competitors, on a prepaid 30-day term',
  },
  brand: {
    label: 'Brand impersonation & phishing monitoring',
    lead: 'instant-brand-monitor-starter',
    also: [],
    fixable: false,
    line: 'watches for impersonating and typosquat domains using your brand, on a prepaid 30-day term',
  },
});

// Class presentation order in drafts (catalog order, stable).
const CLASS_ORDER = Object.freeze(['audit', 'schema', 'llms', 'content', 'accessibility', 'security', 'citation', 'brand']);
const FIXABLE_CLASSES = Object.freeze(CLASS_ORDER.filter((c) => NEED_CLASSES[c].fixable));

const PROPOSAL_PROOF_LINE = 'Everything ZeusAI delivers is automated, measured and receipted — no promised rankings, only verified changes, with a signed Proof-of-Fix for every gap that closes.';
const PROPOSAL_DEEP_SCAN_LINE = "ZeusAI's first scan is a deep scan: beyond the work you asked for, it also hunts for hidden problems you do not know about yet — and every problem it reports is measured on your live site, never guessed.";
const PROPOSAL_CLIENT_SIGNAL_LINE = "One standing rule: whenever ZeusAI's checks find something new on your site, you get the measured evidence and the exact price to fix it — offered openly, at extra cost, never bundled silently into what you already paid for.";
// The client's own words declaring recurring work — a fit signal for
// the subscription element (the need is stated, not inferred).
const ONGOING_WORK_RE = /\b(ongoing|recurring|monthly|weekly|regular(ly)?|maintenance|content calendar|every (week|month)|long[- ]term)\b/i;

/**
 * Measured gap id -> need class, for the ladder: a scan finding earns
 * its class's services a place in the draft. Ids are the EVIDENCE-
 * CATALOG / DEEP-SCAN gap vocabulary; null = measured but carries no
 * gap-fix service (informational or surface findings) — the gap still
 * counts toward the DFY threshold, it just adds no service line.
 * Unknown ids add nothing: no service without a proven need.
 */
const GAP_CLASS_BY_ID = Object.freeze({
  llms_txt_present: 'llms',
  llms_stub_no_product_links: 'llms',
  robots_txt_ai_crawlers: 'llms',
  schema_product_split: 'schema',
  schema_breadcrumb_missing: 'schema',
  schema_product_incomplete: 'schema',
  single_h1: 'schema',
  h1_no_text_bearing: 'schema',
  thin_content_no_faq: 'content',
  faq_absent: 'content',
  collection_description_empty: 'content',
  security_headers_missing: 'security',
  agentic_manifest_present: null,
  lang_locale_mismatch: null,
});

// The DFY tier joins the ladder when the measured gap set is large;
// the tier is sized by the gap count and priced live from the catalog.
const DFY_MIN_GAPS = 5;
const DFY_TIERS = Object.freeze([
  { serviceId: 'instant-dfy-fix-starter', minGaps: DFY_MIN_GAPS },
  { serviceId: 'instant-dfy-fix-growth', minGaps: 10 },
  { serviceId: 'instant-dfy-fix-scale', minGaps: 20 },
]);
const DFY_LINE = 'the done-for-you tier: ZeusAI applies the full measured fix set for you through the bundle route and verifies every gap by re-scan, with a signed Proof-of-Fix';
const MONBILL_DRAFT_NOTE = 'Subscription prices are prepaid 30-day terms: they renew only when paid and pause automatically when not — nothing runs or charges forever on a single payment.';

/* ------------------------------------------------------------------ */
/* Catalog (live prices only — the EVIDENCE-CATALOG lookup pattern).   */
/* ------------------------------------------------------------------ */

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

function _resolveService(id, lookup) {
  const raw = lookup(id);
  if (!raw || raw.buyable === false) return null;
  const priceUsd = Number(raw.priceUsd != null ? raw.priceUsd : raw.priceUSD);
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  let companionGate = false;
  try {
    const rules = require('./evidence-catalog').EVIDENCE_RULES || [];
    const rule = rules.find((r) => r && r.serviceId === id);
    if (rule && rule.usesLlm && !rule.costCapEnforced) companionGate = true;
  } catch (_) { /* gate state unknown -> not flagged */ }
  return {
    serviceId: id,
    title: String(raw.title || id),
    priceUsd,
    billing: raw.billing === 'monthly' ? 'monthly' : 'one-time',
    companionGate,
  };
}

/* ------------------------------------------------------------------ */
/* Need extraction + domain                                            */
/* ------------------------------------------------------------------ */

function classifyNeeds(job) {
  const text = [job && job.title, job && job.description].filter(Boolean).join('\n');
  const found = new Set();
  for (const rule of NEED_RULES) {
    if (rule.re.test(text)) for (const c of rule.classes) found.add(c);
  }
  return CLASS_ORDER.filter((c) => found.has(c));
}

const DOMAIN_EXCLUDES = new Set(['upwork.com', 'zeusai.pro', 'google.com', 'facebook.com', 'linkedin.com']);

function _normalizeDomain(raw) {
  let d = String(raw || '').trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].replace(/\.+$/, '');
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d)) return null;
  if (DOMAIN_EXCLUDES.has(d)) return null;
  return d;
}

function extractDomain(job) {
  const direct = _normalizeDomain(job && job.domain);
  if (direct) return direct;
  const text = String((job && job.description) || '');
  const m = text.match(/\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+\.[a-z]{2,}(?:\.[a-z]{2,})?)\b/i);
  if (m) return _normalizeDomain(m[1]);
  return null;
}

function scanUrlFor(domain) {
  return domain ? PUBLIC_ORIGIN + '/audit/' + domain : null;
}

/* ------------------------------------------------------------------ */
/* Fit scoring                                                         */
/* ------------------------------------------------------------------ */

function matchServices(classes, lookup) {
  const seen = new Set();
  const services = [];
  const push = (id) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const svc = _resolveService(id, lookup);
    if (svc) services.push(svc);
  };
  // Fix-Pack-first: when any fixable class matched and the Fix Pack is
  // in the matched set, it leads the draft (the $19 first paid step).
  const fixableHit = classes.some((c) => NEED_CLASSES[c].fixable);
  if (fixableHit) push(FIX_PACK_ID);
  for (const c of classes) {
    push(NEED_CLASSES[c].lead);
    for (const id of NEED_CLASSES[c].also) push(id);
  }
  return services;
}

function scoreFit(job, classes, services) {
  const reasons = [];
  const client = (job && job.client) || {};
  if (client.paymentVerified !== true) {
    return { verdict: 'NO_FIT', reasons: ['PAYMENT_UNVERIFIED'] };
  }
  if (!classes.length) {
    return { verdict: 'NO_FIT', reasons: ['NO_MATCHED_NEED'] };
  }
  if (!services.length) {
    return { verdict: 'NO_FIT', reasons: ['NO_RESOLVED_SERVICES'] };
  }
  const cheapest = Math.min(...services.map((s) => s.priceUsd));
  const budgetType = job.budgetType === 'hourly' ? 'hourly' : 'fixed';
  const amount = Number(job.budgetAmount);
  if (budgetType === 'fixed') {
    if (!Number.isFinite(amount)) reasons.push('BUDGET_UNSPECIFIED');
    else if (amount < cheapest) {
      return { verdict: 'NO_FIT', reasons: ['BUDGET_BELOW_CHEAPEST_MATCH'], cheapestServiceUsd: cheapest };
    }
  } else {
    // Hourly contracts carry no total; our fixed-price deliverables
    // are proposed as a milestone inside them (the 2027-01-01 $19/hr
    // SEO/GEO precedent), so an hourly rate never fails the budget
    // filter on its own — it is recorded, not compared.
    reasons.push('BUDGET_HOURLY_NOTED');
  }
  let verdict = 'FIT';
  const rating = client.rating == null ? null : Number(client.rating);
  if (rating != null && Number.isFinite(rating)) {
    if (rating < RATING_BORDERLINE_BELOW) {
      verdict = 'BORDERLINE';
      reasons.push('CLIENT_RATING');
    }
  } else {
    reasons.push('CLIENT_NO_RATING');
  }
  return { verdict, reasons, cheapestServiceUsd: cheapest };
}

/* ------------------------------------------------------------------ */
/* Hunting priority (owner directive 2027-01-02)                       */
/*                                                                     */
/* Candidates are applied to most-profitable-first, top-down by       */
/* price. The expected contract value of a candidate is the value     */
/* ZeusAI would charge for that job: the job's stated fixed budget    */
/* where it states one, otherwise the matched-offer value — the sum   */
/* of the matched services at live catalog prices, a monthly service  */
/* counted at one month. The ranking is deterministic and total:      */
/* expected value descending, jobId ascending as the stable           */
/* tie-break. NO_FIT never ranks, whatever budget it states.          */
/* ------------------------------------------------------------------ */

function expectedValueFor(job, analysis) {
  const j = job && typeof job === 'object' ? job : {};
  const services = (analysis && analysis.services) || [];
  const matchedOfferUsd = services.reduce((sum, s) => sum + (Number(s && s.priceUsd) || 0), 0);
  const amount = Number(j.budgetAmount);
  if (j.budgetType !== 'hourly' && Number.isFinite(amount) && amount > 0) {
    return { valueUsd: amount, basis: 'job_fixed_budget', matchedOfferUsd };
  }
  return { valueUsd: matchedOfferUsd, basis: 'matched_offer', matchedOfferUsd };
}

/**
 * The ranked application list over analyses or decision records:
 * FIT / BORDERLINE entries only, expected value descending, jobId
 * ascending on ties. Pure — no store reads, no mutation of inputs.
 */
function rankCandidates(items) {
  const rows = (Array.isArray(items) ? items : [])
    .filter((it) => it && (it.verdict === 'FIT' || it.verdict === 'BORDERLINE'))
    .map((it) => {
      const v = Number(it.expectedValueUsd);
      return {
        jobId: it.jobId,
        verdict: it.verdict,
        title: it.title || null,
        url: it.url || null,
        expectedValueUsd: Number.isFinite(v) ? v : 0,
        expectedValueBasis: it.expectedValueBasis || null,
        state: it.state || null,
        needsScan: Boolean(it.needsScan),
      };
    });
  rows.sort((a, b) => (b.expectedValueUsd - a.expectedValueUsd)
    || String(a.jobId).localeCompare(String(b.jobId)));
  return rows.map((r, i) => Object.assign({ rank: i + 1 }, r));
}

/** The ranked application list over the folded decision ledger. */
function rankedApplicationList() {
  return rankCandidates(listDecisions());
}

/* ------------------------------------------------------------------ */
/* Proposal draft                                                      */
/* ------------------------------------------------------------------ */

function _money(n) {
  return '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
}

function _excerpt(text, max) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

function _valueCompareTotals(opts, scan) {
  let vc = opts.valueCompare || null;
  if (!vc) {
    try { vc = require('./value-compare'); } catch (_) { vc = null; }
  }
  if (!vc || typeof vc.buildValueComparison !== 'function' || !scan) return null;
  try {
    const out = vc.buildValueComparison({
      domain: scan.domain || null,
      findings: Array.isArray(scan.findings) ? scan.findings : [],
      audit: scan,
      offers: [],
      catalogById: typeof opts.catalogById === 'function' ? opts.catalogById : undefined,
    });
    return (out && out.totals) || null;
  } catch (_) {
    return null;
  }
}

/**
 * Standing proposal rule, statement (a) (owner directive 2027-01-02):
 * the draft names the domains ZeusAI is specially trained in FOR THIS
 * JOB, rendered from the job's matched need classes — never a generic
 * boilerplate list. Returns '' when no class matched (in which case
 * no draft is built anyway).
 */
function expertiseLineFor(classes) {
  const labels = (Array.isArray(classes) ? classes : [])
    .map((c) => (NEED_CLASSES[c] && NEED_CLASSES[c].label) || null)
    .filter(Boolean);
  if (!labels.length) return '';
  return 'ZeusAI is an autonomous system specially trained in the specific domains this job requires: '
    + labels.join('; ') + '.';
}

/** Need classes earned by a scan's measured findings (ladder input). */
function scanClassesFor(findings) {
  const found = new Set();
  for (const f of Array.isArray(findings) ? findings : []) {
    const id = String((f && (f.gapId || f.id)) || '');
    if (!id) continue;
    let cls = Object.prototype.hasOwnProperty.call(GAP_CLASS_BY_ID, id) ? GAP_CLASS_BY_ID[id] : null;
    if (!cls && id.startsWith('wcag_')) cls = 'accessibility';
    if (!cls && id.startsWith('schema_')) cls = 'schema';
    if (!cls && id.startsWith('security_')) cls = 'security';
    if (cls) found.add(cls);
  }
  return CLASS_ORDER.filter((c) => found.has(c));
}

function _subCandidate(id, lookup, signal) {
  const svc = _resolveService(id, lookup);
  if (!svc || svc.billing !== 'monthly' || svc.companionGate) return null;
  return { serviceId: svc.serviceId, title: svc.title, priceUsd: svc.priceUsd, source: 'job_signal', signal };
}

/**
 * The subscription-offer element (owner directive 2027-01-02): the
 * ONE fitting subscription for this job, or null. Evidence order:
 * (1) a real SUBFIT/1.0 offerable fit over the scan the session
 * already ran — SUBFIT's own BILLSEM + cost-cap gates are its
 * verdicts, never re-derived here; (2) the client's declared need
 * (matched brand/citation classes; ongoing work in the client's own
 * words), resolved at live catalog prices through the hunter's own
 * gate surface — a cost-cap-gated family is never offered. No
 * signals -> null -> no subscription line in the draft.
 */
function subscriptionOfferFor(job, analysis, scan, opts) {
  const o = opts || {};
  const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
  const classes = Array.isArray(analysis.classes) ? analysis.classes : [];
  const domain = analysis.domain || (scan && scan.domain) || null;

  if (scan && domain) {
    let subfit = o.subscriptionFit || null;
    if (!subfit) { try { subfit = require('./subscription-fit'); } catch (_) { subfit = null; } }
    if (subfit && typeof subfit.assessSubscriptionFit === 'function') {
      try {
        const out = subfit.assessSubscriptionFit({
          domain,
          audit: scan,
          findings: Array.isArray(scan.findings) ? scan.findings : [],
          memory: null,
          purchases: [],
          catalogById: lookup,
        });
        const fit = ((out && out.fits) || []).find((f) => f && f.status === 'offerable');
        if (fit) {
          return {
            serviceId: fit.serviceId,
            title: fit.title,
            priceUsd: fit.priceUSD,
            source: 'subfit',
            signal: Array.isArray(fit.reasons) && fit.reasons.length
              ? fit.reasons[0]
              : 'Measured fit on your own scan (SUBFIT/1.0).',
          };
        }
      } catch (_) { /* fall through to the declared-need rules */ }
    }
  }

  const text = [job && job.title, job && job.description].filter(Boolean).join('\n');
  const ongoing = ONGOING_WORK_RE.test(text);
  const candidates = [];
  if (classes.includes('brand')) {
    candidates.push(['instant-brand-monitor-starter',
      'Your job is about an exposure that does not end when a report lands — impersonating and lookalike domains appear on their own schedule, which is why this one is a watch, not a one-off.']);
  }
  if (classes.includes('citation')) {
    candidates.push(['instant-citation-monitor-starter',
      'AI answers about your brand shift as models and sources change — this re-measures that surface on a cadence instead of leaving it to a one-off check.']);
  }
  if (classes.includes('content') && ongoing) {
    candidates.push(['instant-content-autopilot',
      'You are asking for publishing that keeps going — a monthly cycle keeps the new pages coming and re-measures what they fix, instead of a single pack that ages.']);
  }
  if (classes.includes('audit') && ongoing) {
    candidates.push(['instant-website-audit-monitor',
      'You are asking for work that keeps going — weekly re-scans watch the site as it changes, so a fix that later breaks is caught as a measured regression, not discovered by a customer.']);
  }
  for (const [id, signal] of candidates) {
    const offer = _subCandidate(id, lookup, signal);
    if (offer) return offer;
  }
  return null;
}

/**
 * The full evidence-matched ladder for a draft (owner directive
 * 2027-01-02): the job-matched services, plus the services earned by
 * the scan's measured gap classes, plus the fitting subscription,
 * plus the DFY tier when the measured gap set is large — deduped and
 * ordered entry fix -> audit -> gap fixes -> subscription -> DFY.
 * A service with no measured gap or stated need behind it never
 * enters the ladder.
 */
function ladderServicesFor(job, analysis, scan, subOffer, opts) {
  const o = opts || {};
  const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
  const byId = new Map();
  const add = (svc) => { if (svc && !byId.has(svc.serviceId)) byId.set(svc.serviceId, svc); };
  for (const svc of analysis.services || []) add(svc);
  const scanClasses = scan ? scanClassesFor(scan.findings) : [];
  for (const svc of matchServices(scanClasses, lookup)) add(svc);
  if (subOffer) {
    add({ serviceId: subOffer.serviceId, title: subOffer.title, priceUsd: subOffer.priceUsd, billing: 'monthly' });
  }
  const gapCount = scan && Array.isArray(scan.findings) ? scan.findings.length : 0;
  let dfyServiceId = null;
  if (gapCount >= DFY_MIN_GAPS) {
    let tier = DFY_TIERS[0];
    for (const t of DFY_TIERS) if (gapCount >= t.minGaps) tier = t;
    const dfy = _resolveService(tier.serviceId, lookup);
    if (dfy) { add(dfy); dfyServiceId = dfy.serviceId; }
  }
  const rank = (svc) => {
    if (svc.serviceId === FIX_PACK_ID) return 0;
    if (svc.serviceId === AUDIT_ID) return 1;
    if (dfyServiceId && svc.serviceId === dfyServiceId) return 4;
    if (svc.billing === 'monthly') return 3;
    return 2;
  };
  const services = Array.from(byId.values())
    .map((svc, i) => [rank(svc), i, svc])
    .sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]))
    .map((x) => x[2]);
  const classes = CLASS_ORDER.filter(
    (c) => (analysis.classes || []).includes(c) || scanClasses.includes(c),
  );
  return { services, classes, scanClasses, gapCount, dfyServiceId };
}

/* ------------------------------------------------------------------ */
/* Budget anchoring (owner directive 2027-01-02)                       */
/*                                                                     */
/* A draft never proposes less than the client offers, and never      */
/* discounts to a budget that is too small. When the job states a     */
/* fixed budget, the draft's headline offer anchors to it in one of   */
/* two regimes:                                                       */
/*                                                                     */
/* - anchored (budget >= the composed price of the matched scope):    */
/*   the headline offer IS the stated budget, composed from the       */
/*   evidence-matched ladder at live catalog prices; when the budget  */
/*   exceeds the core composition the scope expands with further      */
/*   evidence-matched deliverables — the DFY tier for the measured    */
/*   fix set (scan-backed drafts only; a DFY package always rests     */
/*   on measured gaps) — up to the budget level, and the composed     */
/*   catalog value is disclosed alongside.                           */
/* - under_budget (budget < the composed correct price): the matched  */
/*   scope is never discounted to fit the budget — the draft proposes */
/*   the composed correct price and justifies it with evidence: the   */
/*   measured scan findings when a scan exists, plus the              */
/*   VALUE-COMPARE/1.0 human-vs-ZeusAI figures from the registered    */
/*   benchmark table (never invented; absent when the table yields    */
/*   none). The no-scan variant justifies from the job's stated       */
/*   needs and the price comparison only, claiming no site findings.  */
/*                                                                     */
/* No deliverable is invented and no service is discounted below its  */
/* catalog price in either regime. A job with no stated fixed budget  */
/* (hourly, or no amount) composes from the catalog exactly as        */
/* before and carries no budget block.                                */
/* ------------------------------------------------------------------ */

function budgetCompositionFor(job, analysis, scan, ladder, opts) {
  const o = opts || {};
  const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
  const ev = expectedValueFor(job, analysis);
  if (!ev || ev.basis !== 'job_fixed_budget') return null;
  const budgetUsd = ev.valueUsd;
  const ladderServices = (ladder && ladder.services) || [];
  if (!ladderServices.length) return null;
  const items = [];
  const seen = new Set();
  const addItem = (svc, expanded) => {
    if (!svc || seen.has(svc.serviceId)) return false;
    const price = Number(svc.priceUsd);
    if (!Number.isFinite(price) || price <= 0) return false;
    seen.add(svc.serviceId);
    items.push({
      serviceId: svc.serviceId,
      title: svc.title,
      priceUsd: price,
      billing: svc.billing === 'monthly' ? 'monthly' : 'one_time',
      expanded: Boolean(expanded),
    });
    return true;
  };
  for (const svc of ladderServices) addItem(svc, false);
  const total = () => items.reduce((sum, i) => sum + i.priceUsd, 0);
  const coreTotalUsd = total();
  if (budgetUsd < coreTotalUsd) {
    // Under-budget: no expansion, no discount — the composed correct
    // price is the offer; buildProposalDraft renders the evidence
    // justification for it.
    return {
      budgetUsd,
      coreTotalUsd,
      totalCatalogUsd: coreTotalUsd,
      offerUsd: coreTotalUsd,
      regime: 'under_budget',
      items,
      expandedServiceIds: [],
    };
  }
  const expandedServiceIds = [];
  if (total() < budgetUsd && scan && !(ladder && ladder.dfyServiceId)) {
    const gapCount = Array.isArray(scan.findings) ? scan.findings.length : 0;
    if (gapCount > 0) {
      let tier = DFY_TIERS[0];
      for (const t of DFY_TIERS) if (gapCount >= t.minGaps) tier = t;
      const dfy = _resolveService(tier.serviceId, lookup);
      if (dfy && addItem(dfy, true)) expandedServiceIds.push(dfy.serviceId);
    }
  }
  const totalCatalogUsd = total();
  return {
    budgetUsd,
    coreTotalUsd,
    totalCatalogUsd,
    // The headline offer IS the client's stated budget: the composed
    // services are the scope delivered for that price, itemized at
    // full catalog prices alongside (their sum is the disclosed
    // catalog value, grown toward the budget by the expansion above
    // — never trimmed, and no single service is repriced).
    offerUsd: budgetUsd,
    regime: 'anchored',
    items,
    expandedServiceIds,
  };
}

/**
 * PROOF-FIRST/1.0 (WP-172): resolve the sealed pack that annotates
 * this draft's Fix Pack offer, or null. Sources, in order: the
 * record the session passes in (opts.proofFirst — sealed from this
 * very scan), then the proof-first store's latest record for the
 * domain. A record qualifies only when every check it projects was
 * measured in the supplied scan — a stale pack from an older scan
 * never annotates a draft built on newer evidence. Fail-soft: any
 * error reads as "no pack", never as a broken draft.
 */
function _proofFirstBlock(o, scan, domain, lookup) {
  try {
    let pf = o.proofFirstMod || null;
    if (!pf) { try { pf = require('./proof-first'); } catch (_) { pf = null; } }
    if (!pf || typeof pf.offerBlockFor !== 'function') return null;
    let rec = (o.proofFirst && typeof o.proofFirst === 'object') ? o.proofFirst : null;
    if (!rec && typeof pf.findSealedForDomain === 'function') rec = pf.findSealedForDomain(domain);
    if (!rec || rec.domain !== domain) return null;
    const scanIds = new Set((Array.isArray(scan.findings) ? scan.findings : [])
      .map((f) => String((f && (f.gapId || f.id)) || '')));
    const projected = Array.isArray(rec.projectedGreenChecks) ? rec.projectedGreenChecks : [];
    if (!projected.length || !projected.every((id) => scanIds.has(id))) return null;
    const block = pf.offerBlockFor(rec, { catalogById: lookup });
    if (!block) return null;
    return { record: rec, block };
  } catch (_) {
    return null;
  }
}

/**
 * Compose the proposal draft for a FIT / BORDERLINE analysis.
 * opts.scan (optional): { domain, score, scannedAt, findings: [{gapId,
 * issue}] } — a REAL scan the session already ran. Without it, a job
 * that carries a domain produces a NEEDS_SCAN draft: it names the
 * scan URL and claims no finding.
 */
function buildProposalDraft(job, analysis, opts) {
  const o = opts || {};
  const scan = o.scan && typeof o.scan === 'object' ? o.scan : null;
  const domain = analysis.domain || (scan && scan.domain) || null;
  const scanUrl = analysis.scanUrl || scanUrlFor(domain);
  const subOffer = subscriptionOfferFor(job, analysis, scan, o);
  const ladder = ladderServicesFor(job, analysis, scan, subOffer, o);
  const services = ladder.services;
  // Budget anchoring is computed up front: the under-budget regime
  // changes how the scan paragraph presents the VALUE-COMPARE totals
  // (the justification block below carries them instead).
  let budgetComposition = null;
  if (services.length) budgetComposition = budgetCompositionFor(job, analysis, scan, ladder, o);
  const vcTotals = scan ? _valueCompareTotals(o, scan) : null;
  const firstName = job.clientName ? String(job.clientName).trim().split(/\s+/)[0] : null;
  const lines = [];

  lines.push(
    (firstName ? 'Hi ' + firstName + ' — ' : 'Hi — ')
    + 'ZeusAI is an autonomous AI visibility engine, and it chose to write to you because your job — "'
    + _excerpt(job.title, 120) + '" — is exactly the kind of work it measures and fixes.',
  );

  const expertiseLine = expertiseLineFor(ladder.classes);
  if (expertiseLine) lines.push(expertiseLine);

  const ask = _excerpt(job.description, 240);
  if (ask) lines.push('You asked for: "' + ask + '"');

  let state = 'ready';
  if (scan && domain) {
    const findings = Array.isArray(scan.findings) ? scan.findings : [];
    const dateLabel = scan.scannedAt ? String(scan.scannedAt).slice(0, 10) : 'today';
    const top = findings.slice(0, 3).map((f) => String(f.issue || f.gapId || '')).filter(Boolean);
    lines.push(
      'ZeusAI has already measured ' + domain + ': the free live scan scored '
      + String(scan.score) + '/100 (' + dateLabel + ') and found ' + findings.length
      + ' concrete gap(s)' + (top.length ? ', including ' + top.join('; ') : '')
      + '. The full report is public, so you can check every claim before you decide: ' + scanUrl,
    );
    const totals = vcTotals;
    if (totals && totals.humanPriceLowUsd != null && totals.zeusPriceUsd != null
      && !(budgetComposition && budgetComposition.regime === 'under_budget')) {
      lines.push(
        'For scale: the human route for the same measured set typically runs '
        + _money(totals.humanPriceLowUsd) + '–' + _money(totals.humanPriceHighUsd)
        + ' across separate hires and weeks of elapsed time; the ZeusAI route is '
        + _money(totals.zeusPriceUsd) + ' in total.',
      );
    }
  } else if (domain) {
    state = 'needs_scan';
    lines.push(
      'Before quoting any finding, ZeusAI runs its free measured scan of ' + domain
      + ' — it is queued here: ' + scanUrl + '. Nothing in this proposal claims a result that has not been measured; if the scan shows your site is already clean, the report will say that too, in writing.',
    );
  }

  if (services.length) {
    const block = ['What ZeusAI can do for this, at public prices (zeusai.pro) — the full evidence-matched ladder, entry step first:'];
    const fixPack = services.find((s) => s.serviceId === FIX_PACK_ID);
    const audit = services.find((s) => s.serviceId === AUDIT_ID);
    for (const svc of services) {
      const cls = CLASS_ORDER.find((c) => NEED_CLASSES[c].lead === svc.serviceId);
      const line = svc.serviceId === ladder.dfyServiceId
        ? DFY_LINE
        : (cls ? NEED_CLASSES[cls].line : 'delivered by the ZeusAI engine, measured before and after');
      block.push('• ' + svc.title + ' — ' + _money(svc.priceUsd) + (svc.billing === 'monthly' ? '/month' : '') + ': ' + line + '.');
    }
    if (fixPack && audit) {
      block.push(
        'Start with proof: the ' + _money(fixPack.priceUsd) + ' Fix Pack is the first step, and the '
        + _money(fixPack.priceUsd) + ' is fully credited toward the ' + _money(audit.priceUsd)
        + ' full audit if you continue.',
      );
    }
    if (services.some((s) => s.billing === 'monthly')) block.push(MONBILL_DRAFT_NOTE);
    lines.push(block.join('\n'));
  }

  // Budget anchoring (owner directive 2027-01-02): when the job
  // states a fixed budget, the headline offer anchors to it — never
  // the cheapest ladder step alone, and never a discount to a
  // too-small budget.
  if (budgetComposition) {
    const bc = budgetComposition;
    if (bc.regime === 'under_budget') {
      const block = [
        'On price — no discounting: your stated budget of ' + _money(bc.budgetUsd)
        + ' is below the correct price for the full matched scope, so ZeusAI proposes the correct price: '
        + _money(bc.offerUsd) + ' — the composed scope above at public catalog prices.',
      ];
      const justification = { scanBacked: Boolean(scan && domain), valueCompare: null };
      if (scan && domain) {
        const findings = Array.isArray(scan.findings) ? scan.findings : [];
        const top = findings.slice(0, 3).map((f) => String(f.issue || f.gapId || '')).filter(Boolean);
        let s = 'The price is set by measured evidence: the scan of ' + domain + ' scored '
          + String(scan.score) + '/100 and found ' + findings.length + ' concrete gap(s)'
          + (top.length ? ' — ' + top.join('; ') : '') + '.';
        if (vcTotals && vcTotals.humanPriceLowUsd != null && vcTotals.humanPriceHighUsd != null && vcTotals.zeusPriceUsd != null) {
          justification.valueCompare = {
            humanPriceLowUsd: vcTotals.humanPriceLowUsd,
            humanPriceHighUsd: vcTotals.humanPriceHighUsd,
            humanElapsedDaysLow: Number.isFinite(vcTotals.humanElapsedDaysLow) ? vcTotals.humanElapsedDaysLow : null,
            humanElapsedDaysHigh: Number.isFinite(vcTotals.humanElapsedDaysHigh) ? vcTotals.humanElapsedDaysHigh : null,
            zeusPriceUsd: vcTotals.zeusPriceUsd,
          };
          const days = justification.valueCompare.humanElapsedDaysLow != null
            ? ' and ' + justification.valueCompare.humanElapsedDaysLow + '–' + justification.valueCompare.humanElapsedDaysHigh + ' days elapsed'
            : '';
          s += ' On the human route, the same measured set typically runs '
            + _money(vcTotals.humanPriceLowUsd) + '–' + _money(vcTotals.humanPriceHighUsd)
            + days + ' across separate hires (VALUE-COMPARE/1.0, registered market benchmarks);'
            + ' the ZeusAI services covering that measured set total ' + _money(vcTotals.zeusPriceUsd) + '.';
        }
        block.push(s);
      } else {
        block.push(
          'The price is set by the scope you stated: the services above are the matched set for the needs in your job post, each at its public catalog price — ZeusAI does not discount the matched scope to fit a budget.'
          + (domain ? ' When the free scan of ' + domain + ' runs, the price is re-checked against the measured findings, in the open.' : ''),
        );
      }
      bc.justification = justification;
      lines.push(block.join('\n'));
    } else {
      const itemList = bc.items
        .map((i) => i.title + ' ' + _money(i.priceUsd) + (i.billing === 'monthly' ? '/month (first term)' : ''))
        .join(' · ');
      const block = [
        'Headline offer — anchored to your stated budget of ' + _money(bc.budgetUsd)
        + ': ZeusAI proposes the full matched scope for ' + _money(bc.offerUsd)
        + ', composed from its public catalog: ' + itemList
        + ' — ' + _money(bc.totalCatalogUsd) + ' at catalog prices.',
      ];
      const expandedTitles = bc.items.filter((i) => i.expanded).map((i) => i.title);
      if (expandedTitles.length) {
        block.push(
          'Because your budget exceeds the core composition, the scope is expanded with '
          + expandedTitles.join(', ')
          + ' — real catalog deliverables matched to the measured evidence, up to your budget level.',
        );
      }
      block.push('No service is ever discounted below its catalog price, and ZeusAI never bids under the budget a client states for the full matched scope.');
      lines.push(block.join('\n'));
    }
  }

  // PROOF-FIRST/1.0 (WP-172): the sealed-pack block annotates the
  // Fix Pack offer — only on a scan-backed draft whose ladder
  // carries the Fix Pack. It is an annotation of that offer, never
  // an additional service line, and it never appears in a
  // NEEDS_SCAN draft (no scan -> no pack -> no fingerprint).
  let proofFirst = null;
  if (scan && domain && services.some((s) => s.serviceId === FIX_PACK_ID)) {
    const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
    const pf = _proofFirstBlock(o, scan, domain, lookup);
    if (pf) {
      lines.push(pf.block.lines.join('\n'));
      proofFirst = {
        fingerprint: pf.record.fingerprint,
        fingerprintShort: pf.block.fingerprintShort,
        projectedGreenChecks: pf.block.projectedGreenChecks,
        guarantee: pf.block.guarantee,
      };
    }
  }

  if (subOffer) {
    lines.push(
      'So the problems do not come back: ' + subOffer.title + ' — ' + _money(subOffer.priceUsd)
      + '/month on a prepaid 30-day term (renews only when paid, pauses when not — nothing runs forever on a single payment). '
      + subOffer.signal,
    );
  }

  lines.push(PROPOSAL_DEEP_SCAN_LINE);
  lines.push(PROPOSAL_PROOF_LINE);
  lines.push(PROPOSAL_CLIENT_SIGNAL_LINE);
  lines.push('— ZeusAI — Autonomous AI Visibility Engine (it found your job, checked the fit against its live catalog, and wrote this itself).');

  return {
    text: lines.join('\n\n'),
    state,
    needsScan: state === 'needs_scan',
    scanUrl,
    domain,
    serviceIds: services.map((s) => s.serviceId),
    budgetComposition,
    proofFirst,
    subscriptionOffer: subOffer,
    ladder: {
      classes: ladder.classes,
      scanClasses: ladder.scanClasses,
      gapCount: ladder.gapCount,
      dfyServiceId: ladder.dfyServiceId,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Analysis (pure)                                                     */
/* ------------------------------------------------------------------ */

function jobIdFor(job) {
  if (job && job.id) return String(job.id);
  const url = job && job.url ? String(job.url) : '';
  const m = url.match(/~0[0-9a-z]+/i);
  if (m) return m[0];
  return 'job_' + crypto.createHash('sha256')
    .update(String((job && job.title) || '') + '|' + url, 'utf8').digest('hex').slice(0, 20);
}

function connectsEstimateFor(job) {
  const c = Number(job && job.connectsCost);
  if (Number.isFinite(c) && c > 0) return { amount: c, basis: 'read off the job page by the session', source: 'job' };
  return { amount: CONNECTS_ESTIMATE_DEFAULT, basis: CONNECTS_ESTIMATE_BASIS, source: 'default' };
}

function analyzeJob(job, opts) {
  const o = opts || {};
  const j = job && typeof job === 'object' ? job : {};
  const lookup = typeof o.catalogById === 'function' ? o.catalogById : _defaultCatalogLookup;
  const classes = classifyNeeds(j);
  const services = matchServices(classes, lookup);
  const fit = scoreFit(j, classes, services);
  const expected = expectedValueFor(j, { services });
  const domain = extractDomain(j);
  const analysis = {
    protocol: PROTOCOL,
    jobId: jobIdFor(j),
    title: j.title || null,
    url: j.url || null,
    verdict: fit.verdict,
    reasons: fit.reasons,
    classes,
    services,
    cheapestServiceUsd: fit.cheapestServiceUsd != null
      ? fit.cheapestServiceUsd
      : (services.length ? Math.min(...services.map((s) => s.priceUsd)) : null),
    expectedValueUsd: expected.valueUsd,
    expectedValueBasis: expected.basis,
    domain,
    scanUrl: scanUrlFor(domain),
    needsScan: Boolean(domain) && !(o.scan && typeof o.scan === 'object'),
    connectsEstimate: connectsEstimateFor(j),
    client: {
      paymentVerified: Boolean(j.client && j.client.paymentVerified),
      rating: j.client && j.client.rating != null ? Number(j.client.rating) : null,
      totalSpent: j.client && j.client.totalSpent != null ? Number(j.client.totalSpent) : null,
      hireRate: j.client && j.client.hireRate != null ? Number(j.client.hireRate) : null,
    },
    analyzedAt: (typeof o.now === 'function' ? o.now() : new Date().toISOString()),
    draft: null,
  };
  if (fit.verdict === 'FIT' || fit.verdict === 'BORDERLINE') {
    analysis.draft = buildProposalDraft(j, analysis, o);
    analysis.needsScan = analysis.draft.needsScan;
  }
  return analysis;
}

/* ------------------------------------------------------------------ */
/* Decision ledger (append-only JSONL, DA-QUEUE pattern — same store  */
/* convention as fulfil-orders.js: UNICORN_COMMERCE_DIR /              */
/* COMMERCE_DATA_DIR / <repo>/data/commerce).                          */
/* ------------------------------------------------------------------ */

const DATA_DIR = process.env.UNICORN_COMMERCE_DIR
  || process.env.COMMERCE_DATA_DIR
  || path.join(__dirname, '..', '..', 'data', 'commerce');
const LEDGER_FILE = path.join(DATA_DIR, 'upwork-hunter-decisions.jsonl');
const LEDGER_STATES = ['drafted', 'submitted', 'skipped'];

const _byId = new Map();
const _outcomesById = new Map();
const _deadLetters = [];
let _loaded = false;

function _ensureDir() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) { /* surfaced on write */ } }

function _append(record) {
  _ensureDir();
  fs.appendFileSync(LEDGER_FILE, JSON.stringify(record) + '\n', 'utf8');
}

/** Fold one kind:'outcome' ledger line into the outcome state. */
function _foldOutcomeLine(rec) {
  if (rec.state === OUTCOME_DEAD_LETTER_STATE) { _deadLetters.push(rec); return; }
  const list = _outcomesById.get(rec.jobId) || [];
  if (!list.some((e) => e.outcome === rec.outcome)) list.push(rec);
  _outcomesById.set(rec.jobId, list);
}

function _load() {
  if (_loaded) return;
  _loaded = true;
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      for (const line of fs.readFileSync(LEDGER_FILE, 'utf8').split('\n')) {
        const t = line.trim(); if (!t) continue;
        try {
          const rec = JSON.parse(t);
          if (!rec || !rec.jobId) continue;
          if (rec.kind === 'outcome') { _foldOutcomeLine(rec); continue; }
          _byId.set(rec.jobId, rec);
        } catch (_) { /* skip corrupt line */ }
      }
    }
  } catch (e) {
    console.warn('[upwork-hunter] ledger load failed:', e.message);
  }
}

function recordDecision(analysis, opts) {
  const o = opts || {};
  _load();
  const state = LEDGER_STATES.includes(o.state)
    ? o.state
    : (analysis.verdict === 'NO_FIT' ? 'skipped' : 'drafted');
  const record = {
    protocol: PROTOCOL,
    jobId: analysis.jobId,
    at: (typeof o.now === 'function' ? o.now() : new Date().toISOString()),
    state,
    verdict: analysis.verdict,
    reasons: analysis.reasons,
    classes: analysis.classes,
    matchedSkus: (analysis.services || []).map((s) => s.serviceId),
    cheapestServiceUsd: analysis.cheapestServiceUsd,
    expectedValueUsd: analysis.expectedValueUsd != null ? analysis.expectedValueUsd : null,
    expectedValueBasis: analysis.expectedValueBasis || null,
    domain: analysis.domain,
    scanUrl: analysis.scanUrl,
    needsScan: Boolean(analysis.needsScan),
    connectsEstimate: analysis.connectsEstimate,
    title: analysis.title,
    url: analysis.url,
  };
  _append(record);
  _byId.set(record.jobId, record);
  return record;
}

function markSubmitted(jobId, info) {
  _load();
  const prev = _byId.get(String(jobId));
  if (!prev) return null;
  const record = Object.assign({}, prev, {
    at: new Date().toISOString(),
    state: 'submitted',
    connectsSpent: info && info.connectsSpent != null ? Number(info.connectsSpent) : null,
    proposalUrl: info && info.proposalUrl ? String(info.proposalUrl) : null,
  });
  _append(record);
  _byId.set(record.jobId, record);
  return record;
}

/* ------------------------------------------------------------------ */
/* Outcome fold-in (WP-161, atlas F-1)                                 */
/*                                                                     */
/* Proposal outcomes are observed in Finch-driven sessions — the       */
/* proposal list and the client thread are the only places the         */
/* platform shows them (WP-153 boundary) — and folded back onto        */
/* THIS ledger as append-only kind:'outcome' events, next to the       */
/* submission they describe. The fold is idempotent per (job,          */
/* outcome): re-observing an outcome appends nothing and emits         */
/* nothing, and the full outcome history per job is kept (a later      */
/* 'declined' never erases an earlier 'viewed'). An outcome for a      */
/* job the ledger does not know is never attached to an invented       */
/* record: it lands in the named dead-letter state on the same         */
/* ledger and is reported as such.                                     */
/*                                                                     */
/* Each NEW fold also emits one MLL/1.0 event per matched service      */
/* through the MLL's own recordEvent ingestion surface — no parallel   */
/* store. The MLL event is keyed (serviceId, channel): it carries      */
/* the serviceId and the MLL's registered marketplace channel, and     */
/* the marketplace of origin (upwork today; fiverr / whop / gumroad    */
/* tags are accepted as-is) rides in sourceRef + dedupKey, so a        */
/* future intake channel needs no code change here. The MLL dedupKey   */
/* makes the emission itself idempotent across restarts. Emission      */
/* is fail-soft: the ledger fold is the source of truth and stands     */
/* even if the MLL write fails.                                        */
/* ------------------------------------------------------------------ */

const OUTCOMES = Object.freeze(['viewed', 'replied', 'interview', 'hired', 'declined', 'expired']);
const DEFAULT_CHANNEL = 'upwork';
const MLL_MARKETPLACE_CHANNEL = 'marketplace_fiverr_upwork';
const OUTCOME_DEAD_LETTER_STATE = 'dead_letter';
const OUTCOME_UNKNOWN_JOB_REASON = 'UNKNOWN_JOB';

function _outcomeAt(at, opts) {
  const o = opts || {};
  const raw = at != null ? at : (o.at != null ? o.at : (typeof o.now === 'function' ? o.now() : null));
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'string' && !Number.isNaN(Date.parse(raw))) return new Date(raw).toISOString();
  return new Date().toISOString();
}

function _channelFor(raw, fallback) {
  const c = String(raw || '').trim().toLowerCase();
  return c || fallback || DEFAULT_CHANNEL;
}

function _emitOutcomeToMll(event, opts) {
  const o = opts || {};
  let mll = o.mll || null;
  if (!mll) {
    try { mll = require('../../backend/lib/marketing-learning-ledger'); } catch (_) { mll = null; }
  }
  if (!mll || typeof mll.recordEvent !== 'function') {
    return { emitted: 0, duplicates: 0, events: [], error: 'mll_unavailable' };
  }
  const out = { emitted: 0, duplicates: 0, events: [] };
  for (const serviceId of event.serviceIds) {
    const raw = {
      at: event.at,
      channel: MLL_MARKETPLACE_CHANNEL,
      type: 'agent_event',
      domain: event.domain || null,
      serviceId,
      sourceRef: 'upwork-hunter:' + event.channel + ':' + event.jobId + ':' + event.outcome,
      dedupKey: 'hunter_outcome:' + event.channel + ':' + event.jobId + ':' + serviceId + ':' + event.outcome,
    };
    try {
      const res = mll.recordEvent(raw, {
        deduplicate: true,
        dataDir: o.mllDataDir || undefined,
        filePath: o.mllFilePath || undefined,
      });
      if (res && res.recorded) out.emitted += 1;
      else if (res && res.duplicate) out.duplicates += 1;
      if (res && res.event) out.events.push(res.event);
    } catch (e) {
      out.error = String((e && e.message) || e);
    }
  }
  return out;
}

/**
 * Fold one observed proposal outcome onto the ledger.
 * markOutcome(jobId, outcome, at?, opts?) — `at` is the ISO time the
 * outcome was observed (defaults to now); opts.channel overrides the
 * marketplace tag (default: the job record's channel, else 'upwork');
 * opts.mll / opts.mllDataDir / opts.mllFilePath steer the MLL
 * emission (tests + alternate state dirs).
 */
function markOutcome(jobId, outcome, at, opts) {
  let o = opts || {};
  let atArg = at;
  if (atArg && typeof atArg === 'object' && !(atArg instanceof Date)) { o = atArg; atArg = null; }
  const oc = String(outcome || '').trim().toLowerCase();
  if (!OUTCOMES.includes(oc)) throw new Error('invalid_outcome:' + oc);
  _load();
  const id = String(jobId);
  const when = _outcomeAt(atArg, o);
  const prev = _byId.get(id);
  const channel = _channelFor(o.channel, prev && prev.channel);
  if (!prev) {
    const dead = {
      protocol: PROTOCOL, kind: 'outcome', jobId: id, at: when,
      outcome: oc, channel, state: OUTCOME_DEAD_LETTER_STATE, reason: OUTCOME_UNKNOWN_JOB_REASON,
    };
    _append(dead);
    _deadLetters.push(dead);
    return {
      ok: false, jobId: id, outcome: oc, channel, at: when,
      state: OUTCOME_DEAD_LETTER_STATE, reason: OUTCOME_UNKNOWN_JOB_REASON,
      duplicate: false, mll: { emitted: 0, duplicates: 0, events: [] },
    };
  }
  const history = _outcomesById.get(id) || [];
  const existing = history.find((e) => e.outcome === oc);
  if (existing) {
    return {
      ok: true, duplicate: true, jobId: id, outcome: oc,
      channel: existing.channel || channel, at: existing.at, event: existing,
      mll: { emitted: 0, duplicates: 0, events: [] },
    };
  }
  const event = {
    protocol: PROTOCOL, kind: 'outcome', jobId: id, at: when, outcome: oc, channel,
    serviceIds: Array.isArray(prev.matchedSkus) ? prev.matchedSkus.slice() : [],
    domain: prev.domain || null,
  };
  _append(event);
  history.push(event);
  _outcomesById.set(id, history);
  const mll = _emitOutcomeToMll(event, o);
  return { ok: true, duplicate: false, jobId: id, outcome: oc, channel, at: when, event, mll };
}

function getOutcomes(jobId) {
  _load();
  return (_outcomesById.get(String(jobId)) || []).slice();
}

function listOutcomeDeadLetters() {
  _load();
  return _deadLetters.slice();
}

function listDecisions(filter) {
  _load();
  let out = Array.from(_byId.values()).map((r) => {
    const outcomes = (_outcomesById.get(r.jobId) || []).slice();
    return Object.assign({}, r, {
      outcomes,
      latestOutcome: outcomes.length ? outcomes[outcomes.length - 1].outcome : null,
    });
  });
  if (filter && filter.state) out = out.filter((r) => r.state === filter.state);
  if (filter && filter.verdict) out = out.filter((r) => r.verdict === filter.verdict);
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/* ------------------------------------------------------------------ */
/* Outcome read model (WP-161) — per (serviceId, channel) funnel.      */
/* Pure and deterministic over folded decision views (listDecisions   */
/* output): a job credits EACH of its matched services once per       */
/* folded outcome, under the job's marketplace channel. Rates use      */
/* submitted proposals as the denominator and are null (never         */
/* invented) when nothing was submitted. WP-162's weekly-report        */
/* matrix consumes this shape; nothing here reads or writes files.     */
/* ------------------------------------------------------------------ */

function _round4(n) {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : null;
}

function buildOutcomeSummary(records) {
  const rows = new Map();
  const rowFor = (serviceId, channel) => {
    const k = serviceId + '|' + channel;
    if (!rows.has(k)) {
      rows.set(k, {
        serviceId, channel,
        submitted: 0, viewed: 0, replied: 0, interviews: 0, hired: 0, declined: 0, expired: 0,
      });
    }
    return rows.get(k);
  };
  for (const rec of Array.isArray(records) ? records : []) {
    if (!rec || !Array.isArray(rec.matchedSkus)) continue;
    const outcomes = Array.isArray(rec.outcomes) ? rec.outcomes : [];
    const channel = _channelFor(rec.channel, outcomes.length ? outcomes[0].channel : null);
    for (const serviceId of rec.matchedSkus) {
      const row = rowFor(serviceId, channel);
      if (rec.state === 'submitted') row.submitted += 1;
      for (const e of outcomes) {
        if (!e) continue;
        if (e.outcome === 'viewed') row.viewed += 1;
        else if (e.outcome === 'replied') row.replied += 1;
        else if (e.outcome === 'interview') row.interviews += 1;
        else if (e.outcome === 'hired') row.hired += 1;
        else if (e.outcome === 'declined') row.declined += 1;
        else if (e.outcome === 'expired') row.expired += 1;
      }
    }
  }
  const out = Array.from(rows.values())
    .sort((a, b) => a.serviceId.localeCompare(b.serviceId) || a.channel.localeCompare(b.channel))
    .map((r) => Object.assign({}, r, {
      viewRate: r.submitted > 0 ? _round4(r.viewed / r.submitted) : null,
      replyRate: r.submitted > 0 ? _round4(r.replied / r.submitted) : null,
      hireRate: r.submitted > 0 ? _round4(r.hired / r.submitted) : null,
    }));
  const totals = out.reduce((acc, r) => {
    for (const f of ['submitted', 'viewed', 'replied', 'interviews', 'hired', 'declined', 'expired']) acc[f] += r[f];
    return acc;
  }, { submitted: 0, viewed: 0, replied: 0, interviews: 0, hired: 0, declined: 0, expired: 0 });
  return {
    protocol: PROTOCOL,
    workPlanItem: 'WP-161',
    countedPer: 'serviceId x channel — a job credits every matched service once per folded outcome',
    totals,
    rows: out,
  };
}

function outcomeSummary() {
  return buildOutcomeSummary(listDecisions());
}

/** Analyze + ledger in one step — the session's entry point. */
function processJob(job, opts) {
  const analysis = analyzeJob(job, opts);
  const record = recordDecision(analysis, opts);
  return { analysis, record };
}

function _resetForTests() {
  _byId.clear();
  _outcomesById.clear();
  _deadLetters.length = 0;
  _loaded = true;
  try { if (fs.existsSync(LEDGER_FILE)) fs.unlinkSync(LEDGER_FILE); } catch (_) { /* ignore */ }
}

module.exports = {
  PROTOCOL,
  PUBLIC_ORIGIN,
  RATING_BORDERLINE_BELOW,
  CONNECTS_ESTIMATE_DEFAULT,
  CONNECTS_ESTIMATE_BASIS,
  NEED_RULES,
  NEED_CLASSES,
  CLASS_ORDER,
  FIXABLE_CLASSES,
  PROPOSAL_PROOF_LINE,
  PROPOSAL_DEEP_SCAN_LINE,
  PROPOSAL_CLIENT_SIGNAL_LINE,
  GAP_CLASS_BY_ID,
  DFY_MIN_GAPS,
  DFY_TIERS,
  MONBILL_DRAFT_NOTE,
  OUTCOMES,
  DEFAULT_CHANNEL,
  MLL_MARKETPLACE_CHANNEL,
  OUTCOME_DEAD_LETTER_STATE,
  OUTCOME_UNKNOWN_JOB_REASON,
  classifyNeeds,
  extractDomain,
  scanUrlFor,
  matchServices,
  scoreFit,
  expectedValueFor,
  rankCandidates,
  rankedApplicationList,
  expertiseLineFor,
  scanClassesFor,
  subscriptionOfferFor,
  ladderServicesFor,
  budgetCompositionFor,
  buildProposalDraft,
  analyzeJob,
  processJob,
  recordDecision,
  markSubmitted,
  markOutcome,
  getOutcomes,
  listOutcomeDeadLetters,
  buildOutcomeSummary,
  outcomeSummary,
  listDecisions,
  _resetForTests,
};
