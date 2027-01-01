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
 *
 * Evidence law (same as COMPANION/1.0 / EVIDENCE-CATALOG/1.0): prices
 * are resolved at runtime from the live catalog — never hardcoded —
 * and no draft states a finding that was not measured.
 *
 * The proposal template's claims are registered in
 * src/commerce/promissory-claims.js (PROMISE/1.0): autonomous-system
 * framing, the Fix Pack credit, and the signed Proof-of-Fix line all
 * resolve to this module / their registered mechanisms.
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
  const services = analysis.services || [];
  const firstName = job.clientName ? String(job.clientName).trim().split(/\s+/)[0] : null;
  const lines = [];

  lines.push(
    (firstName ? 'Hi ' + firstName + ' — ' : 'Hi — ')
    + 'ZeusAI is an autonomous AI visibility engine, and it chose to write to you because your job — "'
    + _excerpt(job.title, 120) + '" — is exactly the kind of work it measures and fixes.',
  );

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
    const totals = _valueCompareTotals(o, scan);
    if (totals && totals.humanPriceLowUsd != null && totals.zeusPriceUsd != null) {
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
    const block = ['What ZeusAI can do for this, at public prices (zeusai.pro):'];
    const fixPack = services.find((s) => s.serviceId === FIX_PACK_ID);
    const audit = services.find((s) => s.serviceId === AUDIT_ID);
    for (const svc of services) {
      const cls = CLASS_ORDER.find((c) => NEED_CLASSES[c].lead === svc.serviceId);
      const line = cls ? NEED_CLASSES[cls].line : 'delivered by the ZeusAI engine, measured before and after';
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

  lines.push(PROPOSAL_PROOF_LINE);
  lines.push('— ZeusAI — Autonomous AI Visibility Engine (it found your job, checked the fit against its live catalog, and wrote this itself).');

  return {
    text: lines.join('\n\n'),
    state,
    needsScan: state === 'needs_scan',
    scanUrl,
    domain,
    serviceIds: services.map((s) => s.serviceId),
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
let _loaded = false;

function _ensureDir() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) { /* surfaced on write */ } }

function _append(record) {
  _ensureDir();
  fs.appendFileSync(LEDGER_FILE, JSON.stringify(record) + '\n', 'utf8');
}

function _load() {
  if (_loaded) return;
  _loaded = true;
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      for (const line of fs.readFileSync(LEDGER_FILE, 'utf8').split('\n')) {
        const t = line.trim(); if (!t) continue;
        try { const rec = JSON.parse(t); if (rec && rec.jobId) _byId.set(rec.jobId, rec); } catch (_) { /* skip corrupt line */ }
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

function listDecisions(filter) {
  _load();
  let out = Array.from(_byId.values());
  if (filter && filter.state) out = out.filter((r) => r.state === filter.state);
  if (filter && filter.verdict) out = out.filter((r) => r.verdict === filter.verdict);
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/** Analyze + ledger in one step — the session's entry point. */
function processJob(job, opts) {
  const analysis = analyzeJob(job, opts);
  const record = recordDecision(analysis, opts);
  return { analysis, record };
}

function _resetForTests() {
  _byId.clear();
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
  MONBILL_DRAFT_NOTE,
  classifyNeeds,
  extractDomain,
  scanUrlFor,
  matchServices,
  scoreFit,
  buildProposalDraft,
  analyzeJob,
  processJob,
  recordDecision,
  markSubmitted,
  listDecisions,
  _resetForTests,
};
