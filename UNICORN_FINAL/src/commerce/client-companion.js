'use strict';

/**
 * CLIENT COMPANION — COMPANION/1.0 (WP-133 / WP-134, v1 core)
 *
 * A per-client context assembled from MEASURED data only, consumed by
 * the Zeus Concierge (additive enrichment of POST /api/concierge and
 * /api/concierge/stream, plus POST /api/concierge/companion). Given a
 * domain (and an order id when the caller can present one) it builds:
 *
 *   (a) what the client bought + delivery state — DFYWATCH/1.0
 *       enrollments (Fix Pack + DFY tiers) and MONSCHED/1.0 monitor
 *       enrollments, with the FULFIL/1.0 acceptance verdict attached
 *       when the gate has rendered one;
 *   (b) their measured findings — the latest persisted ACME/1.0 audit
 *       for the domain (12 canonical checks, dated, signed scanProof);
 *   (c) step-by-step next actions for what they bought and for every
 *       open finding (the check's own measured remediation text);
 *   (d) ranked needs-based offers — catalog SKUs that close measured
 *       gaps, each carrying the finding(s) as evidence.
 *   (e) the domain's permanent memory (WP-139, COMPANION-MEMORY/1.0)
 *       — every recorded scan, fix and verdict for the domain,
 *       derived at read time from the existing stores: score deltas
 *       since the first and the previous scan, gaps that appeared /
 *       resolved / REAPPEARED between the last two scans, and the
 *       dated fixes the FULFIL gate has already verified. Next
 *       actions and offers may cite this history — from recorded
 *       rows only; a domain with no rows has no history and the
 *       context says so instead of inventing one.
 *   (f) the VALUE-COMPARE/1.0 section (WP-152) — for every measured
 *       finding with a registered benchmark class, what a human
 *       specialist would typically charge and how long they would
 *       take (sourced market ranges) next to the ZeusAI service that
 *       fixes it at its live catalog price and machinery time. No
 *       findings -> no comparison; unregistered classes are omitted,
 *       never estimated.
 *
 *   (g) a subscription-fit assessment (WP-159, SUBFIT/1.0) — which
 *       recurring services genuinely fit the domain, computed from
 *       the same persisted evidence (scan history, gap recurrence,
 *       recorded store-size signals) under the same evidence rule:
 *       no evidence -> no fit, and fits behind the #1469 cost-cap
 *       gate are reported in the section but never offered. Terms
 *       come from the BILLSEM/1.0 registry, never from this file.
 *
 * THE EVIDENCE RULE (non-negotiable): a SKU is offered only when a
 * measured finding on a dated scan of the client's own domain calls
 * for it. No audit -> no offers. A gap the delivery stack cannot fix
 * (http_200 — hosting/DNS reachability) is guidance-only and is never
 * attached to an offer. Prices always come from the live unified
 * catalog at build time; nothing is priced from this file.
 *
 * REPAIR, NOT JUST ADVICE: every finding carries its repair path in
 * the current delivery stack (see GAP_REPAIR): the Fix Pack autopilot
 * (WP-063: deploy bundle -> install -> install signal -> watcher
 * re-scan) or a DFY tier (DFYWATCH pack + FULFIL/1.0 acceptance
 * gate), verified by re-scan with a signed POF-Δ receipt and a
 * before/after score report. This module executes nothing itself in
 * v1 — it exposes the path and its state; execution stays with the
 * existing machinery. No parallel repair system is built here.
 *
 * PRIVACY SPLIT: with a domain only, purchases are listed with
 * service + status + dates (no order id, no email, no install-signal
 * token). Presenting the matching order id unlocks the owner view
 * (order id + install signal URL) — the same trust level as the
 * order status pages. Acceptance receipt ids are public verification
 * handles and are shown in both views.
 *
 * Fail-soft by contract (same as concierge-50y-knowledge): public
 * functions never throw; a missing data source degrades to an empty
 * section, never to an invented one. Deps are injectable for tests,
 * exactly like DFYWATCH / FULFIL.
 */

const PROTOCOL = 'COMPANION/1.0';

// WP-139 memory derivation (pure, read-only). Loaded fail-soft like
// every other companion dependency: if the module is unavailable the
// context carries an explicit empty memory section, never a fake one.
let companionMemory = null;
try { companionMemory = require('./companion-memory'); } catch (_) { companionMemory = null; }
let evidenceCatalog = null;
try { evidenceCatalog = require('./evidence-catalog'); } catch (_) { evidenceCatalog = null; }
let valueCompare = null;
try { valueCompare = require('./value-compare'); } catch (_) { valueCompare = null; }
let subscriptionFitMod = null;
try { subscriptionFitMod = require('./subscription-fit'); } catch (_) { subscriptionFitMod = null; }
let zeusLearn = null;
try { zeusLearn = require('./zeusai-learning-loop'); } catch (_) { zeusLearn = null; }
// VIRAL-LOOP/1.0 (WP-155): ARP/1.0 terms for the companion's share
// element. Loaded fail-soft like every other companion dependency;
// only the engine's published constants are read (no code is minted
// here — minting stays on the /referral surface and delivery emails).
let referralEngine = null;
try { referralEngine = require('./referral-engine-real'); } catch (_) { referralEngine = null; }
const ASSISTANT_NAME = 'ZeusAI';
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const VERIFY_URL = PUBLIC_ORIGIN + '/witness/proof-of-fix/verify';
const AUDIT_URL = PUBLIC_ORIGIN + '/audit/';

const FIX_PACK_CATALOG_ID = 'instant-ai-fix-pack';
const FIX_PACK_PLAN_ID = 'unicorn:ai-fix-pack';
const MONITOR_SERVICE_ID = 'instant-website-audit-monitor';
const FIX_PACK_MAX_GAPS = 5;

// DFY tiers by measured-gap capacity (mirrors DFYWATCH/1.0 SUPPORTED).
const DFY_TIERS = Object.freeze([
  { serviceId: 'instant-dfy-fix-starter', maxGaps: 5 },
  { serviceId: 'instant-dfy-fix-growth', maxGaps: 12 },
  { serviceId: 'instant-dfy-fix-scale', maxGaps: 20 },
]);

/**
 * Repair coverage per canonical gap id (ACME/1.0 CANONICAL_CHECKS).
 * `artefact` is the ready-to-publish file the existing packs deliver
 * for the gap (dfy-automation FILE_PATHS / money-services FIX_FILES);
 * null means the gap is a guided template edit in the DFY pack
 * checklist (no standalone file). http_200 is deliberately ABSENT:
 * hosting/DNS reachability has no in-stack repair — guidance only,
 * never sold as fixable.
 */
const GAP_REPAIR = Object.freeze({
  llms_txt_present: { artefact: 'llms.txt' },
  robots_txt_ai_crawlers: { artefact: 'robots.txt' },
  structured_jsonld: { artefact: 'snippets/schema-org-jsonld.html' },
  security_hsts: { artefact: 'config/security-headers.nginx.conf' },
  security_csp: { artefact: 'config/security-headers.nginx.conf' },
  sitemap_present: { artefact: 'sitemap.xml' },
  title_present: { artefact: null },
  meta_description: { artefact: null },
  single_h1: { artefact: null },
  canonical_present: { artefact: null },
  og_social_cards: { artefact: null },
  // DEEP-SCAN/1.0 (WP-158) classes repaired by the same Fix Pack / DFY stack.
  schema_product_split: { artefact: 'snippets/schema-org-jsonld.html' },
  schema_breadcrumb_missing: { artefact: 'snippets/schema-org-jsonld.html' },
  schema_product_incomplete: { artefact: 'snippets/schema-org-jsonld.html' },
  h1_no_text_bearing: { artefact: null },
  llms_stub_no_product_links: { artefact: 'llms.txt' },
});

const ACTIVE_FIX_STATUSES = Object.freeze(['awaiting_install', 'watching']);
const FILE_EXT_TLDS = new Set(['js', 'json', 'html', 'htm', 'css', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'pdf', 'txt', 'md', 'xml', 'zip', 'gz', 'php', 'asp', 'aspx', 'jsp']);

/** Same normalization contract as DFYWATCH's normalizeDomain. */
function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

/** First plausible bare host in free text (emails and file names skipped). */
function extractDomain(text) {
  const s = String(text || '');
  const re = /([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)/gi;
  let m;
  while ((m = re.exec(s)) !== null) {
    const prev = m.index > 0 ? s[m.index - 1] : '';
    if (prev === '@') continue; // an email's domain is not the client's site
    const host = normalizeDomain(m[1]);
    if (!host) continue;
    const tld = host.split('.').pop();
    if (!/^[a-z]{2,24}$/.test(tld) || FILE_EXT_TLDS.has(tld)) continue;
    return host;
  }
  return '';
}

function safeCall(fn) { try { return fn(); } catch (_) { return null; } }
function safeList(fn) { const v = safeCall(fn); return Array.isArray(v) ? v : []; }
function safeCatalog(deps, id) {
  if (!id) return null;
  const svc = safeCall(() => deps.catalogById(id));
  return svc && svc.id ? svc : null;
}
function safeSignal(deps, rec) {
  if (typeof deps.signalUrlFor !== 'function') return null;
  return safeCall(() => deps.signalUrlFor(rec));
}

function defaultDeps() {
  const d = {};
  try {
    const magnet = require('../../backend/modules/autonomous-client-magnet');
    d.getAudit = (domain) => magnet.getPersistedAudit(domain);
  } catch (_) { d.getAudit = () => null; }
  try {
    const dfy = require('./dfy-automation');
    d.listDfyEnrollments = () => dfy.listEnrollments();
    d.signalUrlFor = (rec) => dfy.signalUrlFor(rec);
  } catch (_) { d.listDfyEnrollments = () => []; d.signalUrlFor = () => null; }
  try {
    const mon = require('./monitor-scheduler');
    d.listMonitorEnrollments = () => mon.listEnrollments();
  } catch (_) { d.listMonitorEnrollments = () => []; }
  try {
    const fulfil = require('./fulfil-acceptance');
    d.listAcceptance = () => fulfil.listAcceptance();
  } catch (_) { d.listAcceptance = () => []; }
  try {
    const catalog = require('./unified-catalog');
    d.catalogById = (id) => catalog.byId(id);
  } catch (_) { d.catalogById = () => null; }
  try {
    const pf = require('./proof-first');
    d.getProofFirst = (domain) => pf.findSealedForDomain(domain);
  } catch (_) { d.getProofFirst = () => null; }
  if (companionMemory) d.getAuditHistory = (domain) => companionMemory.readAuditHistory(domain);
  else d.getAuditHistory = () => [];
  return d;
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['getAudit', 'getAuditHistory', 'listDfyEnrollments', 'listMonitorEnrollments', 'listAcceptance', 'catalogById', 'signalUrlFor', 'getProofFirst'];
  if (need.some((k) => typeof d[k] !== 'function')) {
    const def = defaultDeps();
    for (const k of need) if (typeof d[k] !== 'function') d[k] = def[k];
  }
  return d;
}

/** Open measured findings of an audit, richest source first. */
function findingsFromAudit(audit) {
  if (!audit) return [];
  const byId = new Map();
  if (Array.isArray(audit.checks)) {
    for (const c of audit.checks) {
      if (c && c.id && !c.pass) {
        byId.set(String(c.id), {
          gapId: String(c.id),
          issue: String(c.label || c.id),
          remediation: String(c.fix || ''),
        });
      }
    }
  }
  if (Array.isArray(audit.detectedGaps)) {
    for (const g of audit.detectedGaps) {
      if (!g || !g.id) continue;
      const id = String(g.id);
      const prev = byId.get(id) || { gapId: id, issue: String(g.issue || id), remediation: '' };
      if (g.issue) prev.issue = String(g.issue);
      if (g.remediation) prev.remediation = String(g.remediation);
      byId.set(id, prev);
    }
  }
  if (Array.isArray(audit.wcagGaps)) {
    for (const g of audit.wcagGaps) {
      if (!g || !(g.gapId || g.id)) continue;
      const id = String(g.gapId || g.id);
      if (!byId.has(id)) byId.set(id, { gapId: id, issue: String(g.issue || id), remediation: String(g.remediation || '') });
    }
  } else if (evidenceCatalog && typeof audit.html === 'string' && audit.html.trim()) {
    for (const g of evidenceCatalog.inspectWcagBasics(audit.html)) {
      if (!byId.has(g.gapId)) byId.set(g.gapId, { gapId: g.gapId, issue: g.issue, remediation: g.remediation });
    }
  }
  for (const field of ['agenticManifests', 'contentSignals']) {
    if (Array.isArray(audit[field])) {
      for (const g of audit[field]) {
        if (!g || !(g.gapId || g.id)) continue;
        const id = String(g.gapId || g.id);
        if (!byId.has(id)) {
          const finding = { gapId: id, issue: String(g.issue || id), remediation: String(g.remediation || '') };
          // WP-152: the content detector's own measured fields ride
          // along — VALUE-COMPARE resolves the thin-content fix class
          // from hasFaq instead of guessing from the issue text.
          if (typeof g.hasFaq === 'boolean') finding.hasFaq = g.hasFaq;
          if (Number.isFinite(Number(g.wordCount))) finding.wordCount = Number(g.wordCount);
          byId.set(id, finding);
        }
      }
    }
  }
  // DEEP-SCAN/1.0 (WP-158): per-page findings persisted by the magnet's
  // deep scan (split schema, stub llms.txt, textless H1, absent FAQ,
  // empty collection copy, empty-alt content images, lang/locale note).
  // The pages each finding was measured on ride along as evidence.
  if (audit.deepScan && Array.isArray(audit.deepScan.findings)) {
    for (const g of audit.deepScan.findings) {
      if (!g || !(g.gapId || g.id)) continue;
      const id = String(g.gapId || g.id);
      if (!byId.has(id)) {
        const finding = { gapId: id, issue: String(g.issue || id), remediation: String(g.remediation || '') };
        if (Array.isArray(g.pages) && g.pages.length) {
          finding.pages = g.pages.map((p) => ({ url: String(p.url || ''), pageType: String(p.pageType || '') }));
        }
        if (g.severity) finding.severity = String(g.severity);
        byId.set(id, finding);
      }
    }
  }
  if (evidenceCatalog && Array.isArray(audit.portfolioDomains)) {
    for (const g of evidenceCatalog.inspectPortfolioDomains(audit.portfolioDomains)) {
      if (!byId.has(g.gapId)) {
        byId.set(g.gapId, { gapId: g.gapId, issue: g.issue, remediation: g.remediation, domainCount: g.domainCount });
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * The repair path of one measured gap in the current delivery stack.
 * opts: { fixableOpenCount, ownedFixActive }.
 */
function repairForGap(gapId, opts) {
  const o = opts || {};
  const spec = GAP_REPAIR[gapId] || null;
  if (!spec) {
    return {
      gapId,
      inStack: false,
      artefact: null,
      paths: [],
      guidance: 'No in-stack repair exists for this gap: it is a hosting/DNS reachability problem. Restore a public HTTP 200 response for the domain first; the measured checks re-run on the next scan.',
      verification: 'Re-scan (ACME/1.0) once the site answers 200.',
    };
  }
  const count = Math.max(1, Number(o.fixableOpenCount || 1));
  const dfyTier = DFY_TIERS.find((t) => t.maxGaps >= count) || DFY_TIERS[DFY_TIERS.length - 1];
  const state = o.ownedFixActive ? 'owned_active' : 'available';
  return {
    gapId,
    inStack: true,
    artefact: spec.artefact,
    paths: [
      {
        kind: 'fix_pack', serviceId: FIX_PACK_CATALOG_ID, checkoutPlan: FIX_PACK_PLAN_ID,
        mode: 'self_install_bundle',
        executor: 'DFYWATCH/1.0 Fix Pack autopilot (deploy bundle -> install -> install signal -> re-scan)',
        state,
      },
      {
        kind: 'dfy', serviceId: dfyTier.serviceId,
        mode: 'prepared_pack_client_publishes',
        executor: 'DFYWATCH/1.0 watcher + FULFIL/1.0 acceptance gate',
        state,
      },
    ],
    verification: 'Re-scan (ACME/1.0) -> FULFIL/1.0 verdict -> signed POF-Δ receipt with before/after scores',
  };
}

function acceptanceIndex(records) {
  const byOrder = new Map();
  const byDomain = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    if (!r) continue;
    if (r.orderId) {
      const prev = byOrder.get(r.orderId);
      if (!prev || String(r.evaluatedAt || '') > String(prev.evaluatedAt || '')) byOrder.set(r.orderId, r);
    }
    if (r.domain) {
      const prev = byDomain.get(r.domain);
      if (!prev || String(r.evaluatedAt || '') > String(prev.evaluatedAt || '')) byDomain.set(r.domain, r);
    }
  }
  return { byOrder, byDomain };
}

function acceptanceView(rec) {
  if (!rec) return null;
  return {
    verdict: rec.verdict,
    reason: rec.reason || null,
    beforeScore: rec.beforeScore != null ? rec.beforeScore : null,
    afterScore: rec.afterScore != null ? rec.afterScore : null,
    closedGaps: Array.isArray(rec.closedGaps) ? rec.closedGaps.slice() : [],
    residualGaps: Array.isArray(rec.residualGaps) ? rec.residualGaps.slice() : [],
    evaluatedAt: rec.evaluatedAt || null,
    deltaReceiptId: rec.deltaReceiptId || null,
    verifyUrl: VERIFY_URL,
  };
}

function deliveryStateOf(rec) {
  switch (rec && rec.status) {
    case 'awaiting_install': return 'awaiting_client_install';
    case 'watching': return 'verification_in_progress';
    case 'verified': return 'delivered_verified';
    case 'expired_unverified': return 'expired_unverified';
    case 'cancelled': return 'cancelled';
    default: return String((rec && rec.status) || 'unknown');
  }
}

function buildPurchases(domain, orderId, deps, accIdx) {
  const out = [];
  for (const rec of safeList(() => deps.listDfyEnrollments())) {
    if (!rec || rec.domain !== domain) continue;
    if (orderId && rec.orderId !== orderId) continue;
    const ownerView = !!orderId && rec.orderId === orderId;
    const svc = safeCatalog(deps, rec.serviceId === FIX_PACK_PLAN_ID ? FIX_PACK_CATALOG_ID : rec.serviceId);
    const purchase = {
      kind: 'fix',
      serviceId: rec.serviceId,
      catalogId: svc ? svc.id : null,
      title: svc ? svc.title : rec.serviceId,
      priceUSD: svc ? Number(svc.priceUSD || 0) : null,
      status: rec.status,
      deliveryState: deliveryStateOf(rec),
      enrolledAt: rec.enrolledAt || null,
      expiresAt: rec.expiresAt || null,
      baselineScore: rec.baselineScore != null ? rec.baselineScore : null,
      baselineGaps: Array.isArray(rec.baselineGaps) ? rec.baselineGaps.slice() : [],
      verifiedGaps: Array.isArray(rec.verifiedGaps) ? rec.verifiedGaps.slice() : [],
      acceptance: acceptanceView(accIdx.byOrder.get(rec.orderId) || null),
    };
    if (ownerView) {
      purchase.orderId = rec.orderId;
      if (rec.status === 'awaiting_install') {
        const url = safeSignal(deps, rec);
        if (url) purchase.installSignalUrl = url;
      }
    }
    out.push(purchase);
  }
  for (const rec of safeList(() => deps.listMonitorEnrollments())) {
    if (!rec || !Array.isArray(rec.domains) || !rec.domains.includes(domain)) continue;
    if (orderId && rec.orderId !== orderId) continue;
    const ownerView = !!orderId && rec.orderId === orderId;
    const svc = safeCatalog(deps, rec.serviceId);
    const purchase = {
      kind: 'monitor',
      serviceId: rec.serviceId,
      catalogId: svc ? svc.id : null,
      title: svc ? svc.title : rec.serviceId,
      priceUSD: svc ? Number(svc.priceUSD || 0) : null,
      billing: 'monthly',
      status: rec.status,
      deliveryState: rec.status === 'enrolled' ? 'active_monitoring' : String(rec.status || 'unknown'),
      enrolledAt: rec.enrolledAt || null,
      lastRunAt: rec.lastRunAt || null,
      nextRunAt: rec.nextRunAt || null,
      runs: rec.runs || 0,
    };
    if (ownerView) purchase.orderId = rec.orderId;
    out.push(purchase);
  }
  return out;
}

/**
 * WP-139 memory section for the context. The current audit is merged
 * into the recorded history before derivation (the history reader and
 * getPersistedAudit read the same append-only log; the merge keeps
 * the section consistent with the findings even if the log read
 * raced a fresh scan). Degrades to an explicit empty section.
 */
function buildMemorySection(domain, audit, deps) {
  const empty = {
    protocol: 'COMPANION-MEMORY/1.0', domain, hasHistory: false,
    firstSeenAt: null, lastActivityAt: null, scanCount: 0, scans: [],
    score: { first: null, previous: null, latest: null, deltaSinceFirst: null, deltaSincePrevious: null },
    gapChanges: null, fixes: [], enrollments: [], timeline: [],
  };
  if (!companionMemory) return empty;
  const audits = safeList(() => deps.getAuditHistory(domain));
  if (audit) audits.push(audit);
  const mem = safeCall(() => companionMemory.deriveMemory(domain, {
    audits,
    dfyEnrollments: safeList(() => deps.listDfyEnrollments()),
    acceptance: safeList(() => deps.listAcceptance()),
    monitorEnrollments: safeList(() => deps.listMonitorEnrollments()),
  }));
  return mem || empty;
}

/**
 * Ranked needs-based offers. THE EVIDENCE RULE is enforced here by
 * construction: an offer is emitted only with a non-empty evidence
 * list drawn from the domain's own dated measured audit, and the
 * final filter drops any offer whose evidence is empty.
 */
function buildOffers(domain, audit, findings, purchases, deps, memory) {
  if (!audit || !evidenceCatalog) return [];
  const ownedFixActive = purchases.some((p) => p.kind === 'fix' && ACTIVE_FIX_STATUSES.includes(p.status));
  const ownedMonitor = purchases.some((p) => p.kind === 'monitor' && p.status === 'enrolled');
  const offers = evidenceCatalog.selectOffers({
    domain,
    audit,
    findings,
    purchases,
    memory,
    ownedFixActive,
    ownedMonitor,
    catalogById: (id) => safeCatalog(deps, id),
  });
  // PROOF-FIRST/1.0 (WP-172): when a sealed pack exists for this
  // domain, annotate the Fix Pack offer with it — the fingerprint
  // and the exact checks the pack turns green on the verification
  // re-scan. An annotation on an existing offer, never a new one:
  // the max-3 cap is untouched. Fail-soft like every section here.
  const fixOffer = offers.find((x) => x && x.serviceId === FIX_PACK_CATALOG_ID);
  if (fixOffer && typeof deps.getProofFirst === 'function') {
    const rec = safeCall(() => deps.getProofFirst(domain));
    if (rec && rec.domain === domain && rec.fingerprint
      && Array.isArray(rec.projectedGreenChecks) && rec.projectedGreenChecks.length) {
      fixOffer.proofFirst = {
        fingerprint: rec.fingerprint,
        fingerprintShort: rec.fingerprintShort || String(rec.fingerprint).slice(0, 16),
        projectedGreenChecks: rec.projectedGreenChecks.slice(),
        guarantee: true,
      };
    }
  }
  return offers;
}

/**
 * WP-152 VALUE-COMPARE/1.0 section. Fail-soft like every other
 * companion section: an unavailable module or a failed build
 * degrades to an explicit empty comparison, never to an invented
 * one. Prices resolve through the same injected catalog the offers
 * used, so the comparison can never disagree with the offer prices
 * on the same context.
 */
function buildValueComparisonSection(domain, audit, findings, offers, deps) {
  const empty = {
    protocol: 'VALUE-COMPARE/1.0', domain, generated: false,
    rows: [], totals: null, buyerInstallCaveat: null, methodology: null,
  };
  if (!valueCompare) return empty;
  const out = safeCall(() => valueCompare.buildValueComparison({
    domain,
    audit,
    findings,
    offers,
    catalogById: (id) => safeCatalog(deps, id),
  }));
  return out || empty;
}

/**
 * WP-159 SUBFIT/1.0 section. Degrades to an explicit unassessed
 * section when the module is unavailable — never to an invented fit.
 */
function buildSubscriptionFitSection(domain, audit, findings, purchases, deps, memory) {
  const empty = { protocol: 'SUBFIT/1.0', domain, assessed: false, evidenceBasis: null, fits: [] };
  if (!subscriptionFitMod) return empty;
  const section = safeCall(() => subscriptionFitMod.assessSubscriptionFit({
    domain,
    audit,
    findings,
    memory,
    purchases,
    catalogById: (id) => safeCatalog(deps, id),
  }));
  return section || empty;
}

/**
 * VIRAL-LOOP/1.0 (WP-155) share element. Fail-soft like every other
 * companion section: when the referral engine is unavailable the
 * section is explicitly unavailable (the share-this-report link
 * still stands — it needs no engine), never a fabricated code or
 * invented terms. Terms are read from the engine's own constants.
 */
function buildShareSection(domain) {
  const reportUrl = AUDIT_URL + encodeURIComponent(domain);
  if (!referralEngine) {
    return { protocol: 'ARP/1.0', available: false, reportUrl, referralUrl: null, terms: null };
  }
  return {
    protocol: 'ARP/1.0',
    available: true,
    reportUrl,
    referralUrl: PUBLIC_ORIGIN + '/referral',
    terms: referralEngine.REFERRAL_TERMS_LABEL || null,
    payoutPct: referralEngine.DEFAULT_PAYOUT_PCT != null ? referralEngine.DEFAULT_PAYOUT_PCT : null,
    buyerDiscountPct: referralEngine.DEFAULT_DISCOUNT_PCT != null ? referralEngine.DEFAULT_DISCOUNT_PCT : null,
  };
}

function buildNextActions(input) {
  const { domain, audit, findings, purchases, offers, memory } = input;
  const actions = [];
  if (!audit) {
    actions.push({
      kind: 'scan',
      title: 'Run the free measured scan',
      detail: 'No measured audit exists for ' + domain + ' yet, so nothing is claimed and nothing is offered. The scan fetches your live pages and records dated, signed results.',
      url: AUDIT_URL + encodeURIComponent(domain),
    });
    return actions.map((a, i) => Object.assign({ step: i + 1 }, a));
  }
  if (audit.stale) {
    actions.push({
      kind: 'rescan',
      title: 'Refresh the scan before acting',
      detail: 'The findings below are from ' + String(audit.scannedAt || '').slice(0, 10)
        + ' and are stale (audits age out after 24h). A fresh scan re-measures the domain before any fix is verified against it.',
      url: AUDIT_URL + encodeURIComponent(domain),
    });
  }
  for (const p of purchases) {
    if (p.kind === 'fix' && p.status === 'awaiting_install') {
      const install = {
        kind: 'install',
        title: 'Install your ' + p.title,
        detail: 'Your deploy bundle (deploy.sh + the exact files for your measured gaps + a sha256 manifest) was delivered with your order. Run the one-command deploy on your host, then signal the install — the watcher re-scans and verifies each fix automatically. ZeusAI never asks for your credentials.',
      };
      if (p.installSignalUrl) install.url = p.installSignalUrl;
      actions.push(install);
      actions.push({
        kind: 'verify',
        title: 'Watch for the verification verdict',
        detail: 'After install, DFYWATCH re-scans on schedule and FULFIL/1.0 renders the verdict — before/after scores and a signed Proof-of-Fix receipt, emailed to you. Residual gaps are disclosed, never hidden.',
      });
    }
    if (p.kind === 'fix' && p.status === 'watching') {
      actions.push({
        kind: 'verify',
        title: 'Verification in progress for ' + p.title,
        detail: 'The watcher re-scans every 3 days until every purchased gap measures closed or the 45-day window ends. Verdicts and signed receipts arrive by email as gaps flip.',
      });
    }
    if (p.kind === 'fix' && p.status === 'verified') {
      actions.push({
        kind: 'result',
        title: 'Delivered and verified: ' + p.title,
        detail: p.acceptance
          ? 'FULFIL/1.0 verdict ' + p.acceptance.verdict + ' — score '
            + (p.acceptance.beforeScore == null ? 'not recorded' : p.acceptance.beforeScore)
            + ' -> ' + (p.acceptance.afterScore == null ? 'not recorded' : p.acceptance.afterScore)
            + '. Verify the signed receipt any time.'
          : 'Every purchased gap measures closed on a dated re-scan.',
        url: VERIFY_URL,
      });
    }
    if (p.kind === 'fix' && p.status === 'expired_unverified') {
      actions.push({
        kind: 'attention',
        title: 'Verification window ended for ' + p.title,
        detail: 'The purchased gaps did not all measure closed inside the window. The fix-or-refund promise applies — reply to your delivery email and the team queue takes it from there. Nothing was marked fixed that did not measure fixed.',
      });
    }
    if (p.kind === 'monitor' && p.status === 'enrolled') {
      actions.push({
        kind: 'monitor',
        title: 'Monitor active for ' + domain,
        detail: 'Weekly re-audits run automatically (MONSCHED/1.0); drift alerts and remediation notices arrive by email.',
      });
    }
  }
  // WP-139 history actions — recorded rows only. A reappeared gap is
  // surfaced by name with the two scan dates that prove it; measured
  // score movement across the stored history is summarised once.
  if (memory && memory.hasHistory && memory.gapChanges && memory.scans && memory.scans.length > 1) {
    const prevScan = memory.scans[memory.scans.length - 2];
    const latestScan = memory.scans[memory.scans.length - 1];
    for (const gid of memory.gapChanges.reappeared || []) {
      const f = findings.find((x) => x.gapId === gid);
      actions.push({
        kind: 'history',
        gapId: gid,
        title: (f ? f.issue : gid) + ' reappeared',
        detail: 'This gap measured closed on the ' + String(prevScan.scannedAt || '').slice(0, 10)
          + ' scan and is open again on the ' + String(latestScan.scannedAt || '').slice(0, 10)
          + ' scan. The measured repair paths below close it again, verified by re-scan with a signed receipt.',
      });
    }
    const gc = memory.gapChanges;
    const changed = (gc.appeared || []).length + (gc.resolved || []).length + (gc.reappeared || []).length;
    if (memory.score.deltaSinceFirst != null && (memory.score.deltaSinceFirst !== 0 || changed > 0)) {
      const d = memory.score.deltaSinceFirst;
      const lastFix = (memory.fixes || []).length ? memory.fixes[memory.fixes.length - 1] : null;
      const fixSvc = lastFix
        ? (purchases.find((p) => p.serviceId === lastFix.serviceId)
          || purchases.find((p) => p.catalogId === lastFix.serviceId))
        : null;
      actions.push({
        kind: 'history',
        title: 'Score ' + memory.score.first + ' -> ' + memory.score.latest
          + ' (' + (d > 0 ? '+' : '') + d + ' since the first recorded scan)',
        detail: 'Across ' + memory.scanCount + ' dated scans of ' + domain
          + ' (first ' + String(memory.scans[0].scannedAt || '').slice(0, 10)
          + ', latest ' + String(latestScan.scannedAt || '').slice(0, 10) + ').'
          + (gc.resolved && gc.resolved.length ? ' Resolved since the previous scan: ' + gc.resolved.join(', ') + '.' : '')
          + (gc.appeared && gc.appeared.length ? ' New since the previous scan: ' + gc.appeared.join(', ') + '.' : '')
          + (lastFix
            ? ' Latest verified fix: ' + (fixSvc ? fixSvc.title : (lastFix.serviceId || 'delivery'))
              + ' — FULFIL/1.0 verdict ' + lastFix.verdict + ' on ' + String(lastFix.evaluatedAt || '').slice(0, 10)
              + ', closing ' + (lastFix.closedGaps.join(', ') || 'no gaps') + '.'
            : ''),
      });
    }
  }
  for (const f of findings) {
    const repair = f.repair || {};
    actions.push({
      kind: 'fix',
      gapId: f.gapId,
      title: 'Fix: ' + f.issue,
      detail: (f.remediation || '')
        + (repair.artefact ? ' Delivered artefact: ' + repair.artefact + '.' : '')
        + (repair.inStack
          ? ' Repair path: ' + repair.paths.map((p) => p.kind).join(' or ') + ' — verified by re-scan with a signed receipt.'
          : ' ' + (repair.guidance || '')),
    });
  }
  if (offers && offers.length) {
    const top = offers[0];
    const billSuffix = top.billingModel === 'prepaid_30d_term' || top.billing === 'prepaid_30d_term'
      ? ' (prepaid 30-day term)'
      : (top.billing === 'monthly' ? '/mo' : '');
    actions.push({
      kind: 'offer',
      title: 'Close the measured gaps: ' + top.title + ' — $' + top.priceUSD + billSuffix,
      detail: top.honestyNote ? top.reason + ' ' + top.honestyNote : top.reason,
      url: top.url,
    });
  }
  return actions.map((a, i) => Object.assign({ step: i + 1 }, a));
}

/**
 * Assemble the full companion context. Returns null when the domain
 * is unusable; never throws.
 * input: { domain|url, orderId?, lang? }
 */
function buildContext(input, injectedDeps) {
  try {
    const opts = input || {};
    const domain = normalizeDomain(opts.domain || opts.url || '');
    if (!domain) return null;
    const deps = resolveDeps(injectedDeps);
    const orderId = opts.orderId ? String(opts.orderId) : null;

    const audit = safeCall(() => deps.getAudit(domain)) || null;
    const accIdx = acceptanceIndex(safeList(() => deps.listAcceptance()));
    const purchases = buildPurchases(domain, orderId, deps, accIdx);

    const rawFindings = findingsFromAudit(audit);
    const fixableOpenCount = rawFindings.filter((f) => GAP_REPAIR[f.gapId]).length;
    const ownedFixActive = purchases.some((p) => p.kind === 'fix' && ACTIVE_FIX_STATUSES.includes(p.status));
    const findings = rawFindings.map((f) => Object.assign({}, f, {
      repair: repairForGap(f.gapId, { fixableOpenCount, ownedFixActive }),
    }));

    const memory = buildMemorySection(domain, audit, deps);

    const offers = buildOffers(domain, audit, findings, purchases, deps, memory);
    // WP-159: subscription-fit assessment on the same evidence.
    // Offerable fits join the SAME ranked offer list, after the
    // measured-fix offers, and the merged list is then sliced to the
    // evidence engine's hard presentation cap (MAX_OFFERS) — the cap
    // is a product invariant (asserted by the chained companion e2e
    // suite), so a fit can never push the list past it. Priority:
    // measured-fix offers first, then subscription fits, each
    // engine's internal order preserved; deduped by service id
    // (EVIDENCE-CATALOG may already offer the same service). Fits
    // that do not survive the slice stay visible in the
    // subscriptionFit section below; gated fits are never offered.
    const fitSection = buildSubscriptionFitSection(domain, audit, findings, purchases, deps, memory);
    for (const fit of fitSection.fits) {
      if (fit.status !== 'offerable') continue;
      if (!offers.some((o) => o.serviceId === fit.serviceId)) offers.push(fit);
    }
    const offerCap = (evidenceCatalog && evidenceCatalog.MAX_OFFERS) || 3;
    if (offers.length > offerCap) offers.length = offerCap;
    const valueComparison = buildValueComparisonSection(domain, audit, findings, offers, deps);
    const share = buildShareSection(domain);
    const nextActions = buildNextActions({ domain, audit, findings, purchases, offers, memory });
    const latestAcc = orderId
      ? (accIdx.byOrder.get(orderId) || null)
      : (accIdx.byDomain.get(domain) || null);

    const allAccRecords = safeList(() => deps.listAcceptance());
    const learningWeights = zeusLearn ? zeusLearn.computeWeights(safeList(() => zeusLearn.readOutcomes())) : {};
    let externalChanges = Array.isArray(opts.externalChanges) ? opts.externalChanges : null;
    if (!externalChanges) {
      try {
        externalChanges = require('../../backend/lib/world-intel-bus').toForwardRadarChanges();
      } catch (_) { externalChanges = []; }
    }
    const forwardRadar = zeusLearn ? zeusLearn.buildForwardRadarWarnings(findings, externalChanges) : [];
    const proofTimeline = zeusLearn ? zeusLearn.buildProofTimeline(domain, allAccRecords, opts.agencyBrand || null) : null;
    const companionUrl = zeusLearn ? zeusLearn.companionAccessUrl(domain, orderId) : (AUDIT_URL + encodeURIComponent(domain));

    const ctx = {
      protocol: PROTOCOL,
      assistantName: ASSISTANT_NAME,
      domain,
      generatedAt: new Date().toISOString(),
      companionUrl,
      audit: audit
        ? {
          found: true,
          score: audit.score != null ? Number(audit.score) : (audit.liveScore != null ? Number(audit.liveScore) : null),
          passedCount: audit.passedCount != null ? audit.passedCount : null,
          checksTotal: audit.checksTotal != null ? audit.checksTotal : 12,
          scannedAt: audit.scannedAt || null,
          stale: !!audit.stale,
          reportUrl: AUDIT_URL + encodeURIComponent(domain),
        }
        : { found: false, reportUrl: AUDIT_URL + encodeURIComponent(domain) },
      findings,
      purchases,
      offers,
      subscriptionFit: fitSection,
      valueComparison,
      share,
      nextActions,
      memory,
      beforeAfter: latestAcc ? acceptanceView(latestAcc) : null,
      forwardRadar,
      proofTimeline,
      learningWeights,
    };
    ctx.card = {
      kind: 'companion',
      assistantName: ASSISTANT_NAME,
      title: ASSISTANT_NAME + ' — ' + domain,
      domain,
      companionUrl,
      score: ctx.audit.found ? ctx.audit.score : null,
      scannedAt: ctx.audit.found ? ctx.audit.scannedAt : null,
      openFindings: findings.length,
      offers: offers.map((o) => ({
        id: o.serviceId, title: o.title, price: o.priceUSD, billing: o.billing,
        billingModel: o.billingModel || null, btcPriceUsd: o.btcPriceUsd || null,
        url: o.url, coversGapIds: o.coversGapIds, honestyNote: o.honestyNote || null,
      })),
      nextActions: nextActions.slice(0, 5),
      share: {
        reportUrl: share.reportUrl,
        referralUrl: share.referralUrl,
        terms: share.terms,
      },
      valueComparison: valueComparison.generated && valueComparison.totals
        ? {
          rows: valueComparison.rows.length,
          humanPriceLowUsd: valueComparison.totals.humanPriceLowUsd,
          humanPriceHighUsd: valueComparison.totals.humanPriceHighUsd,
          humanElapsedDaysLow: valueComparison.totals.humanElapsedDaysLow,
          humanElapsedDaysHigh: valueComparison.totals.humanElapsedDaysHigh,
          zeusPriceUsd: valueComparison.totals.zeusPriceUsd,
        }
        : null,
      forwardRadarCount: forwardRadar.length,
      timelineEvents: proofTimeline ? proofTimeline.events.length : 0,
      subscriptionFit: {
        assessed: fitSection.assessed,
        offerableServiceIds: fitSection.fits.filter((f) => f.status === 'offerable').map((f) => f.serviceId),
        gatedServiceIds: fitSection.fits.filter((f) => f.status === 'gated_cost_cap').map((f) => f.serviceId),
      },
      memory: {
        hasHistory: memory.hasHistory,
        firstSeenAt: memory.firstSeenAt,
        scanCount: memory.scanCount,
        deltaSinceFirst: memory.score ? memory.score.deltaSinceFirst : null,
        reappearedGapIds: memory.gapChanges ? (memory.gapChanges.reappeared || []) : [],
      },
    };
    return ctx;
  } catch (_) {
    return null;
  }
}

/** Compact deterministic chat text (EN/RO), appended by the concierge. */
function renderReply(ctx, lang) {
  if (!ctx) return '';
  const ro = lang === 'ro';
  const d = ctx.domain;
  if (!ctx.audit || !ctx.audit.found) {
    return ro
      ? ASSISTANT_NAME + ': nu există încă o scanare măsurată pentru ' + d + '. Rulează scanarea gratuită și lucrăm din constatări reale, nu din presupuneri: ' + AUDIT_URL + encodeURIComponent(d)
      : ASSISTANT_NAME + ': no measured scan exists for ' + d + ' yet. Run the free scan and we work from real findings, not guesses: ' + AUDIT_URL + encodeURIComponent(d);
  }
  const lines = [];
  lines.push(ro
    ? '**' + ASSISTANT_NAME + ' — ' + d + '** — scor măsurat ' + ctx.audit.score + '/100 (' + String(ctx.audit.scannedAt || '').slice(0, 10) + '), ' + ctx.findings.length + ' constatări deschise.'
    : '**' + ASSISTANT_NAME + ' — ' + d + '** — measured score ' + ctx.audit.score + '/100 (' + String(ctx.audit.scannedAt || '').slice(0, 10) + '), ' + ctx.findings.length + ' open finding(s).');
  // WP-139: the context opens with the recorded delta when history
  // exists (2+ dated scans). First-seen domains get no history line —
  // none is invented.
  const mem = ctx.memory;
  if (mem && mem.hasHistory && mem.scanCount >= 2 && mem.gapChanges && mem.score && mem.score.deltaSinceFirst != null) {
    const dlt = mem.score.deltaSinceFirst;
    const gc = mem.gapChanges;
    const parts = [];
    if (gc.resolved && gc.resolved.length) parts.push((ro ? 'rezolvate: ' : 'resolved: ') + gc.resolved.join(', '));
    if (gc.appeared && gc.appeared.length) parts.push((ro ? 'noi: ' : 'new: ') + gc.appeared.join(', '));
    if (gc.reappeared && gc.reappeared.length) parts.push((ro ? 'reapărute: ' : 'reappeared: ') + gc.reappeared.join(', '));
    lines.push(ro
      ? 'Istoric măsurat: scor ' + mem.score.first + ' → ' + mem.score.latest + ' (' + (dlt > 0 ? '+' : '') + dlt
        + ' de la prima scanare, ' + String(mem.firstSeenAt || '').slice(0, 10) + ')' + (parts.length ? ' — ' + parts.join('; ') + '.' : '.')
      : 'Measured history: score ' + mem.score.first + ' -> ' + mem.score.latest + ' (' + (dlt > 0 ? '+' : '') + dlt
        + ' since the first recorded scan, ' + String(mem.firstSeenAt || '').slice(0, 10) + ')' + (parts.length ? ' — ' + parts.join('; ') + '.' : '.'));
  }
  if (Array.isArray(ctx.forwardRadar) && ctx.forwardRadar.length) {
    const w = ctx.forwardRadar[0];
    lines.push(ro
      ? 'Radar preventiv (' + w.date + '): ' + w.title + ' — afectează: ' + w.matchedGapIds.join(', ')
      : 'Forward radar (' + w.date + '): ' + w.title + ' — affects: ' + w.matchedGapIds.join(', '));
  }
  if (ctx.beforeAfter) {
    lines.push(ro
      ? 'Verdict FULFIL/1.0: ' + ctx.beforeAfter.verdict + ' — scor ' + ctx.beforeAfter.beforeScore + ' → ' + ctx.beforeAfter.afterScore + '. Verifică chitanța semnată: ' + VERIFY_URL
      : 'FULFIL/1.0 verdict: ' + ctx.beforeAfter.verdict + ' — score ' + ctx.beforeAfter.beforeScore + ' -> ' + ctx.beforeAfter.afterScore + '. Verify the signed receipt: ' + VERIFY_URL);
  }
  const steps = (ctx.nextActions || []).slice(0, 4);
  if (steps.length) {
    lines.push(ro ? 'Pașii următori:' : 'Next steps:');
    for (const a of steps) lines.push(a.step + '. ' + a.title + (a.url ? ' — ' + (a.url.startsWith('/') ? PUBLIC_ORIGIN + a.url : a.url) : ''));
  }
  const top = (ctx.offers || [])[0];
  if (top) {
    const isPrepaidTerm = top.billingModel === 'prepaid_30d_term' || top.billing === 'prepaid_30d_term';
    const roBill = isPrepaidTerm ? ' (termen preplătit 30 zile)' : (top.billing === 'monthly' ? '/lună' : '');
    const enBill = isPrepaidTerm ? ' (prepaid 30-day term)' : (top.billing === 'monthly' ? '/mo' : '');
    lines.push(ro
      ? 'Recomandare pe constatări măsurate: **' + top.title + '** — $' + top.priceUSD + roBill + ' (' + top.reason + ') ' + PUBLIC_ORIGIN + top.url
      : 'Measured recommendation: **' + top.title + '** — $' + top.priceUSD + enBill + ' (' + top.reason + ') ' + PUBLIC_ORIGIN + top.url);
  }
  // WP-152: the human-vs-ZeusAI comparison, totals only in chat —
  // the full sourced rows ride in ctx.valueComparison for surfaces.
  const cmp = ctx.valueComparison;
  if (cmp && cmp.generated && cmp.totals) {
    const t = cmp.totals;
    lines.push(ro
      ? 'Comparație pe constatări măsurate: un specialist uman ar costa tipic $' + t.humanPriceLowUsd + '–$' + t.humanPriceHighUsd
        + ' și ' + t.humanElapsedDaysLow + '–' + t.humanElapsedDaysHigh + ' zile pentru aceste probleme; ZeusAI le rezolvă cu $'
        + t.zeusPriceUsd + ' în total, produs automat de sistemul AI autonom (detalii cu surse în raport).'
      : 'Measured comparison: a human specialist would typically charge $' + t.humanPriceLowUsd + '–$' + t.humanPriceHighUsd
        + ' and take ' + t.humanElapsedDaysLow + '–' + t.humanElapsedDaysHigh + ' days for these findings; ZeusAI closes them for $'
        + t.zeusPriceUsd + ' in total, produced automatically by the autonomous AI system (sourced detail in the report).');
  }
  return lines.join('\n');
}

module.exports = {
  PROTOCOL, ASSISTANT_NAME, VERIFY_URL, AUDIT_URL,
  FIX_PACK_CATALOG_ID, FIX_PACK_PLAN_ID, MONITOR_SERVICE_ID,
  DFY_TIERS, GAP_REPAIR, ACTIVE_FIX_STATUSES,
  normalizeDomain, extractDomain,
  findingsFromAudit, repairForGap, buildOffers, buildPurchases, buildNextActions,
  buildMemorySection,
  buildContext, renderReply,
  companionAccessUrl: (domain, orderId) => (zeusLearn ? zeusLearn.companionAccessUrl(domain, orderId) : (AUDIT_URL + encodeURIComponent(String(domain || '')))),
  buildMilestoneCheckin: (purchase, opts) => (zeusLearn ? zeusLearn.buildMilestoneCheckin(purchase, opts) : null),
  detectReplyLanguage: (text, fallback) => (zeusLearn ? zeusLearn.detectReplyLanguage(text, fallback) : (fallback || 'en')),
};
