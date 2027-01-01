'use strict';

/**
 * SUBSCRIPTION FIT — SUBFIT/1.0 (WP-159)
 *
 * Evidence-based subscription-fit assessment for COMPANION/1.0
 * (owner directive 2027-01-01: every client gets a subscription-fit
 * check as the last step of the universal autonomous pipeline —
 * measured scan -> evidence-matched fixes -> autonomous resolution
 * -> subscription fit — with zero owner intervention).
 *
 * Given a domain's PERSISTED evidence — the latest ACME/1.0 audit,
 * the findings derived from it, and the COMPANION-MEMORY/1.0 history
 * (scan count, gap appearance / resolution / REAPPEARANCE across
 * dated scans, verified FULFIL/1.0 fixes) plus store-size signals
 * the scan itself recorded (e.g. the sitemap URL count, when the
 * audit artifact carries it) — this module decides which recurring
 * services GENUINELY fit that domain, and why, citing the measured
 * signals in every reason string.
 *
 * THE EVIDENCE RULE (same law as COMPANION/1.0 and WP-134): no
 * evidence -> no fit. An unknown domain (no persisted audit) is
 * assessed:false with an empty fit list; a measured domain whose
 * signals fire no rule gets an empty fit list too. Nothing is
 * inferred from the domain name, the industry, or a sales script.
 *
 * BILLING TRUTH COMES FROM BILLSEM/1.0, NEVER FROM THIS FILE: a
 * candidate is a fit only when billing-semantics.js registers it as
 * subscription_monthly AND names a real term-enforcement mechanism
 * (a prepaid-term machine or the HAGENT paid-through gate — kind
 * 'none' families, e.g. the founding-assisted RAG rows, can never
 * be a fit). Term parameters (termDays / remindDays / graceDays)
 * are read from TERM_PARAMS at assessment time and rendered into
 * the fit's honesty note from those values — no term is hardcoded
 * here, so a registry change changes the copy automatically.
 *
 * COST-CAP GATE (fail-closed, #1469 decision 2): a fit whose family
 * the evidence catalog marks as LLM/variable-cost WITHOUT enforced
 * per-subscriber caps (today: Citation Monitor, Content Autopilot,
 * Hosted Agent) is ASSESSED and reported with status
 * 'gated_cost_cap', but is NEVER emitted as an offer. The gate is
 * evaluated per family — the catalog registers the family's rule on
 * its entry tier (e.g. citation starter), and that verdict governs
 * every tier of the family. When the caps land and the catalog rule
 * flips to costCapEnforced, the same fit becomes offerable with no
 * change here. Offerable fits are shaped exactly like
 * EVIDENCE-CATALOG/1.0 offers so COMPANION/1.0 can flow them
 * through its existing offer path.
 *
 * OWNED SERVICES ARE NEVER RE-SOLD: a domain with an active monitor
 * enrollment gets no monitor-family fit, and a fit for a service the
 * domain already owns (per the companion's purchase view) is
 * suppressed.
 *
 * Fail-soft by contract (same as COMPANION/1.0): the public function
 * never throws; missing dependencies degrade to an empty assessment,
 * never to an invented one. Pure and deterministic: no I/O, no clock
 * reads — every date cited comes from a recorded scan row.
 */

let billingSemantics = null;
try { billingSemantics = require('./billing-semantics'); } catch (_) { billingSemantics = null; }
let evidenceCatalog = null;
try { evidenceCatalog = require('./evidence-catalog'); } catch (_) { evidenceCatalog = null; }

const PROTOCOL = 'SUBFIT/1.0';

/* ---- Candidate families (service ids only — prices, titles, URLs
 * and terms all resolve live from the catalog + BILLSEM registry). */
const MONITOR_ID = 'instant-website-audit-monitor';
const CONTENT_ID = 'instant-content-autopilot';
const HOSTED_ID = 'instant-hosted-agent-starter';

/* Store-size thresholds for tier sizing and the content rule. A
 * sitemap URL count is used ONLY when the scan recorded one; an
 * unrecorded count fires nothing that needs a size signal. */
const TIER_GROWTH_MIN_SITEMAP_URLS = 1000;
const TIER_SCALE_MIN_SITEMAP_URLS = 5000;
const CONTENT_MIN_SITEMAP_URLS = 100;
const BRAND_MIN_PORTFOLIO_DOMAINS = 3;

const CITATION_TIERS = Object.freeze([
  { serviceId: 'instant-citation-monitor-starter', minSitemapUrls: 0 },
  { serviceId: 'instant-citation-monitor-growth', minSitemapUrls: TIER_GROWTH_MIN_SITEMAP_URLS },
  { serviceId: 'instant-citation-monitor-scale', minSitemapUrls: TIER_SCALE_MIN_SITEMAP_URLS },
]);
const BRAND_TIERS = Object.freeze([
  { serviceId: 'instant-brand-monitor-starter', minSitemapUrls: 0 },
  { serviceId: 'instant-brand-monitor-growth', minSitemapUrls: TIER_GROWTH_MIN_SITEMAP_URLS },
  { serviceId: 'instant-brand-monitor-scale', minSitemapUrls: TIER_SCALE_MIN_SITEMAP_URLS },
]);

/** Gap ids that measure the AI-citation surface (CITRUN's domain). */
const AI_SURFACE_GAPS = Object.freeze(['llms_txt_present', 'robots_txt_ai_crawlers']);

/**
 * The fit rules, declaratively — the PR-body table in data form.
 * signal: the measured signal(s) that must be present; service: the
 * family the signal maps to; gated: whether the family is behind
 * the #1469 cost-cap gate in the evidence catalog today.
 */
const FIT_RULES = Object.freeze([
  {
    family: 'monitor', serviceId: MONITOR_ID,
    signal: 'memory.gapChanges.reappeared is non-empty (a gap measured closed on an earlier dated scan is open again on the latest)',
    reason: 'measured regression risk — the site changed under a previously closed gap',
  },
  {
    family: 'monitor', serviceId: MONITOR_ID,
    signal: 'memory.fixes is non-empty (FULFIL/1.0 verified fixes on record for the domain)',
    reason: 'verified fixes exist to protect — weekly re-scans catch regressions early',
  },
  {
    family: 'monitor', serviceId: MONITOR_ID,
    signal: 'scanCount >= 2 AND (gapChanges.appeared or gapChanges.persistent is non-empty)',
    reason: 'the measured gap set moves between scans — the site is not static',
  },
  {
    family: 'citation_monitor', serviceId: 'instant-citation-monitor-* (tier by recorded sitemap URL count)',
    signal: 'latest findings include llms_txt_present or robots_txt_ai_crawlers (open AI-citation surface gaps), or such a gap persists across the last two scans',
    reason: 'the AI-citation surface is measurably incomplete on the domain\u2019s own scan',
  },
  {
    family: 'content_autopilot', serviceId: CONTENT_ID,
    signal: 'latest findings include thin_content_no_faq AND the scan recorded a sitemap of >= ' + CONTENT_MIN_SITEMAP_URLS + ' URLs',
    reason: 'measured thin copy on a publishing surface large enough to feed a monthly cycle',
  },
  {
    family: 'hosted_agent', serviceId: HOSTED_ID,
    signal: 'latest findings include agentic_manifest_present (the site already exposes a public agent surface)',
    reason: 'a measured agent surface exists for a hosted agent to operate under governance',
  },
  {
    family: 'brand_monitor', serviceId: 'instant-brand-monitor-* (tier by recorded sitemap URL count)',
    signal: 'the audit recorded a portfolio of >= ' + BRAND_MIN_PORTFOLIO_DOMAINS + ' domains for this client',
    reason: 'a multi-domain brand surface is measured on record — presence drift is a recurring risk',
  },
]);

/** Families gated by #1469 decision 2 — used ONLY as a fail-closed
 * fallback when the evidence catalog cannot be loaded; the live
 * gate is the catalog rule itself (see costCapGateFor). */
const LLM_GATED_FAMILIES = new Set(['citation_monitor', 'content_autopilot', 'hosted_agent']);

function numOrNull(v) { return v != null && Number.isFinite(Number(v)) ? Number(v) : null; }
function strList(v) { return Array.isArray(v) ? v.map((x) => String(x)) : []; }
function dateLabel(ts) { return ts ? String(ts).slice(0, 10) : 'an undated scan'; }

/**
 * The sitemap URL count the scan recorded, when it recorded one.
 * Probes only numeric fields the audit artifact may carry (top
 * level, storeSize block, signals block, or the sitemap check row);
 * returns null when the scan recorded no count — callers must
 * treat null as "no size signal", never as zero.
 */
function probeSitemapUrlCount(audit) {
  if (!audit || typeof audit !== 'object') return null;
  const direct = [audit.sitemapUrlCount, audit.sitemapUrlsCount];
  for (const v of direct) { const n = numOrNull(v); if (n != null) return n; }
  if (Array.isArray(audit.sitemapUrls)) return audit.sitemapUrls.length;
  for (const block of [audit.storeSize, audit.signals, audit.sitemap]) {
    if (!block || typeof block !== 'object') continue;
    for (const key of ['sitemapUrlCount', 'urlCount', 'urls', 'pages', 'pageCount']) {
      const v = block[key];
      if (Array.isArray(v)) return v.length;
      const n = numOrNull(v);
      if (n != null) return n;
    }
  }
  if (Array.isArray(audit.checks)) {
    const row = audit.checks.find((c) => c && c.id === 'sitemap_present');
    if (row) {
      for (const key of ['urlCount', 'count', 'urls']) {
        const v = row[key];
        if (Array.isArray(v)) return v.length;
        const n = numOrNull(v);
        if (n != null) return n;
      }
      if (row.evidence && typeof row.evidence === 'object') {
        const n = numOrNull(row.evidence.urlCount);
        if (n != null) return n;
      }
    }
  }
  return null;
}

/** Unique valid domain count from the audit's portfolio signal. */
function probePortfolioDomainCount(audit, findings) {
  let count = 0;
  if (audit && Array.isArray(audit.portfolioDomains)) {
    count = Math.max(count, new Set(audit.portfolioDomains.map((d) => String(d || '').trim().toLowerCase()).filter(Boolean)).size);
  }
  for (const f of findings || []) {
    if (f && (f.gapId === 'multi_domain_portfolio' || f.id === 'multi_domain_portfolio')) {
      const n = numOrNull(f.domainCount);
      if (n != null) count = Math.max(count, n);
    }
  }
  return count;
}

/**
 * Every measured signal SUBFIT reasons about, extracted from the
 * persisted evidence only. Exported for tests and transparency:
 * the assessment section carries the same basis back to the client.
 */
function extractSignals(audit, findings, memory) {
  const list = Array.isArray(findings) ? findings : [];
  const gapIds = new Set(list.map((f) => String((f && (f.gapId || f.id)) || '')).filter(Boolean));
  const mem = memory && typeof memory === 'object' ? memory : null;
  const gc = mem && mem.gapChanges ? mem.gapChanges : null;
  const scans = mem && Array.isArray(mem.scans) ? mem.scans : [];
  const thin = list.find((f) => f && (f.gapId === 'thin_content_no_faq' || f.id === 'thin_content_no_faq')) || null;
  let thinWordCount = thin ? numOrNull(thin.wordCount) : null;
  if (thinWordCount == null && audit && Array.isArray(audit.contentSignals)) {
    const cs = audit.contentSignals.find((g) => g && (g.gapId === 'thin_content_no_faq' || g.id === 'thin_content_no_faq'));
    if (cs) thinWordCount = numOrNull(cs.wordCount);
  }
  return {
    scannedAt: audit && audit.scannedAt ? String(audit.scannedAt) : null,
    scanCount: mem ? Number(mem.scanCount || scans.length || 0) : 0,
    latestGapIds: Array.from(gapIds),
    reappeared: gc ? strList(gc.reappeared) : [],
    appeared: gc ? strList(gc.appeared) : [],
    persistent: gc ? strList(gc.persistent) : [],
    prevScanAt: scans.length > 1 ? String(scans[scans.length - 2].scannedAt || '') || null : null,
    latestScanAt: scans.length ? String(scans[scans.length - 1].scannedAt || '') || null : null,
    verifiedFixCount: mem && Array.isArray(mem.fixes) ? mem.fixes.length : 0,
    aiSurfaceGaps: AI_SURFACE_GAPS.filter((g) => gapIds.has(g)),
    aiSurfacePersistent: gc ? AI_SURFACE_GAPS.filter((g) => strList(gc.persistent).includes(g)) : [],
    thinContent: !!thin,
    thinWordCount,
    agenticManifest: gapIds.has('agentic_manifest_present'),
    sitemapUrlCount: probeSitemapUrlCount(audit),
    portfolioDomainCount: probePortfolioDomainCount(audit, list),
  };
}

/**
 * BILLSEM gate: the SKU must be a registered subscription_monthly
 * with a real term-enforcement mechanism. Returns { entry, mech,
 * term } or null (not a lawful fit candidate at all).
 */
function billingGateFor(serviceId) {
  if (!billingSemantics) return null;
  const entry = billingSemantics.entryFor(serviceId);
  if (!entry || entry.archetype !== 'subscription_monthly') return null;
  const mech = billingSemantics.MECHANISMS[entry.enforcement];
  if (!mech || mech.kind === 'none') return null;
  const term = billingSemantics.TERM_PARAMS[entry.archetype];
  if (!term) return null;
  return { entry, mech, term };
}

/**
 * #1469 cost-cap gate, read live from the evidence catalog's rules
 * (the same data EVIDENCE-CATALOG/1.0 enforces): a rule that uses
 * an LLM / variable cost without enforced caps closes the gate.
 * The gate is evaluated per family: the catalog registers the
 * family's rule on its entry tier, and that verdict governs every
 * tier of the family (the higher tiers carry no rule of their own).
 * Families with no catalog rule at all (Brand Monitor) are not
 * LLM-gated there and pass. If the catalog cannot be loaded, the
 * known LLM families fail closed via LLM_GATED_FAMILIES.
 */
function costCapGateFor(serviceId, family, familyServiceIds) {
  if (evidenceCatalog && Array.isArray(evidenceCatalog.EVIDENCE_RULES)) {
    const ids = Array.isArray(familyServiceIds) && familyServiceIds.length ? familyServiceIds : [serviceId];
    let sawRule = false;
    for (const id of ids) {
      const rule = evidenceCatalog.EVIDENCE_RULES.find((r) => r && r.serviceId === id);
      if (!rule) continue;
      sawRule = true;
      if (rule.costCapEnforced === false) return 'gated';
      if (rule.usesLlm && !rule.costCapEnforced) return 'gated';
    }
    if (sawRule) return 'open';
    return 'open';
  }
  return LLM_GATED_FAMILIES.has(family) ? 'gated' : 'open';
}

/** Prepaid-term honesty note rendered from the registry values. */
function termNote(term) {
  return 'Prepaid ' + term.termDays + '-day term. No auto-charge: renewal invoice emailed '
    + term.remindDays + ' days before term end, ' + term.graceDays
    + '-day grace period, pauses if unpaid (BILLSEM/1.0).';
}

const GATED_NOTE = 'Assessed as a fit from measured evidence, but not offered yet: per-subscriber variable-cost caps for this family are not yet enforced in the offer engine (fail-closed gate, #1469 decision 2). The fit becomes offerable automatically when the caps land — no re-assessment needed.';

function defaultCatalogById(id) {
  try {
    const catalog = require('./unified-catalog');
    const svc = catalog.byId(id);
    return svc && svc.id ? svc : null;
  } catch (_) { return null; }
}

function checkoutPathFor(raw) {
  if (raw.checkoutPlan) return '/checkout/?plan=' + encodeURIComponent(raw.checkoutPlan);
  if (raw.ctaHref && String(raw.ctaHref).startsWith('/')) return String(raw.ctaHref);
  return '/checkout?service=' + encodeURIComponent(raw.id);
}

function tierFor(tiers, sitemapUrlCount) {
  let chosen = tiers[0];
  for (const t of tiers) {
    if (sitemapUrlCount != null && sitemapUrlCount >= t.minSitemapUrls) chosen = t;
  }
  return chosen.serviceId;
}

function ownedServiceIds(purchases) {
  const set = new Set();
  for (const p of Array.isArray(purchases) ? purchases : []) {
    if (!p || p.status === 'cancelled') continue;
    if (p.serviceId) set.add(String(p.serviceId));
    if (p.catalogId) set.add(String(p.catalogId));
  }
  return set;
}

function monitorOwned(purchases) {
  return (Array.isArray(purchases) ? purchases : [])
    .some((p) => p && p.kind === 'monitor' && p.status === 'enrolled');
}

/**
 * Build one fit. Returns null when the SKU fails the BILLSEM gate,
 * has no live catalog row, or has no price — an unpriceable or
 * unlawful fit is not reported at all.
 */
function makeFit(spec) {
  const gate = billingGateFor(spec.serviceId);
  if (!gate) return null;
  const raw = spec.catalogById(spec.serviceId);
  if (!raw || !raw.id) return null;
  const priceUSD = numOrNull(raw.priceUSD != null ? raw.priceUSD : raw.priceUsd);
  if (priceUSD == null || priceUSD <= 0) return null;
  const gated = costCapGateFor(spec.serviceId, spec.family, spec.familyServiceIds) === 'gated';
  return {
    serviceId: spec.serviceId,
    family: spec.family,
    role: 'subscription_fit',
    rank: 4,
    title: String(raw.title || spec.serviceId),
    priceUSD,
    billing: 'prepaid_30d_term',
    billingModel: 'prepaid_30d_term',
    url: checkoutPathFor(raw),
    term: {
      archetype: gate.entry.archetype,
      termDays: gate.term.termDays,
      remindDays: gate.term.remindDays,
      graceDays: gate.term.graceDays,
      enforcement: gate.entry.enforcement,
      mechanismKind: gate.mech.kind,
      renewsWhenPaid: true,
      pausesUnpaid: true,
    },
    status: gated ? 'gated_cost_cap' : 'offerable',
    gate: gated ? { reason: 'cost_cap_not_enforced', decision: '#1469 decision 2 (fail-closed)' } : null,
    reasons: spec.reasons.slice(),
    signals: spec.signals,
    evidence: spec.evidence.slice(),
    coversGapIds: spec.coversGapIds.slice(),
    honestyNote: gated ? GATED_NOTE : termNote(gate.term),
    evidenceRule: 'SUBFIT/1.0 (WP-159): fit computed only from this domain\u2019s persisted measured evidence; terms from the BILLSEM/1.0 registry',
  };
}

function emptyAssessment(domain, assessed) {
  return { protocol: PROTOCOL, domain: domain || '', assessed: !!assessed, evidenceBasis: null, fits: [] };
}

/**
 * Assess subscription fit for one domain.
 * input: { domain, audit, findings, memory, purchases, catalogById }
 *   audit    — the latest persisted ACME audit (or null)
 *   findings — companion findings derived from that audit
 *   memory   — COMPANION-MEMORY/1.0 section (or null)
 *   purchases— companion purchase view (owned-service suppression)
 * Returns the subscriptionFit section; never throws.
 */
function assessSubscriptionFit(input) {
  try {
    const opts = input || {};
    const domain = String(opts.domain || '').trim().toLowerCase();
    const audit = opts.audit && typeof opts.audit === 'object' ? opts.audit : null;
    if (!domain || !audit) return emptyAssessment(domain, false);
    const findings = Array.isArray(opts.findings) ? opts.findings : [];
    const memory = opts.memory && typeof opts.memory === 'object' ? opts.memory : null;
    const purchases = Array.isArray(opts.purchases) ? opts.purchases : [];
    const catalogById = typeof opts.catalogById === 'function' ? opts.catalogById : defaultCatalogById;
    const s = extractSignals(audit, findings, memory);
    const owned = ownedServiceIds(purchases);
    const fits = [];

    /* ---- Monitor: regression risk measured in the domain's own
     * history (reappeared gaps, verified fixes, a moving gap set). */
    if (!monitorOwned(purchases) && !owned.has(MONITOR_ID)) {
      const reasons = [];
      const evidence = [];
      if (s.reappeared.length) {
        reasons.push('Measured regression: ' + s.reappeared.join(', ')
          + ' measured closed on the ' + dateLabel(s.prevScanAt) + ' scan and open again on the '
          + dateLabel(s.latestScanAt || s.scannedAt) + ' scan.');
        for (const gapId of s.reappeared.slice(0, 5)) {
          evidence.push({ kind: 'reappeared_gap', gapId, issue: 'Gap ' + gapId + ' reappeared between dated scans.', scannedAt: s.scannedAt });
        }
      }
      if (s.verifiedFixCount > 0) {
        reasons.push(s.verifiedFixCount + ' verified fix(es) on record (FULFIL/1.0 verdicts) — weekly re-scans catch regressions while the measured gains are fresh.');
        evidence.push({ kind: 'verified_fix', issue: s.verifiedFixCount + ' verified fix(es) recorded for this domain.', scannedAt: s.scannedAt });
      }
      if (s.scanCount >= 2 && s.appeared.length) {
        reasons.push('The measured gap set is moving: ' + s.appeared.join(', ') + ' appeared for the first time on the latest of ' + s.scanCount + ' dated scans.');
        for (const gapId of s.appeared.slice(0, 5)) {
          evidence.push({ kind: 'gap_churn', gapId, issue: 'Gap ' + gapId + ' is new on the latest scan.', scannedAt: s.scannedAt });
        }
      }
      if (s.scanCount >= 2 && s.persistent.length) {
        reasons.push(s.persistent.length + ' measured gap(s) stayed open across the last two of ' + s.scanCount + ' dated scans (' + s.persistent.join(', ') + ') — an actively changing site, not a static one.');
        for (const gapId of s.persistent.slice(0, 5)) {
          evidence.push({ kind: 'persistent_gap', gapId, issue: 'Gap ' + gapId + ' open on consecutive dated scans.', scannedAt: s.scannedAt });
        }
      }
      if (reasons.length) {
        const fit = makeFit({
          serviceId: MONITOR_ID, family: 'monitor', catalogById, reasons, evidence,
          coversGapIds: [],
          signals: { scanCount: s.scanCount, reappeared: s.reappeared, verifiedFixCount: s.verifiedFixCount, appeared: s.appeared, persistent: s.persistent },
        });
        if (fit) fits.push(fit);
      }
    }

    /* ---- Citation Monitor: the AI-citation surface measured
     * incomplete on the domain's own scan (gated today, see header). */
    const citationGaps = s.aiSurfaceGaps.length ? s.aiSurfaceGaps : s.aiSurfacePersistent;
    if (citationGaps.length) {
      const serviceId = tierFor(CITATION_TIERS, s.sitemapUrlCount);
      if (!owned.has(serviceId)) {
        const reasons = ['AI-citation surface gaps measured open on the ' + dateLabel(s.scannedAt)
          + ' scan: ' + citationGaps.join(', ') + ' — the exact surface citation-readiness checks re-measure on a cadence.'];
        if (s.sitemapUrlCount != null) reasons.push('Store surface on record: ' + s.sitemapUrlCount + ' sitemap URLs on the latest scan (tier sized from that count).');
        const fit = makeFit({
          serviceId, family: 'citation_monitor', catalogById, reasons,
          familyServiceIds: CITATION_TIERS.map((t) => t.serviceId),
          evidence: citationGaps.map((gapId) => ({ kind: 'ai_surface_gap', gapId, issue: 'Gap ' + gapId + ' measured open.', scannedAt: s.scannedAt })),
          coversGapIds: citationGaps.slice(),
          signals: { aiSurfaceGaps: citationGaps, sitemapUrlCount: s.sitemapUrlCount },
        });
        if (fit) fits.push(fit);
      }
    }

    /* ---- Content Autopilot: measured thin copy on a publishing
     * surface large enough to feed a monthly cycle (gated today). */
    if (s.thinContent && s.sitemapUrlCount != null && s.sitemapUrlCount >= CONTENT_MIN_SITEMAP_URLS && !owned.has(CONTENT_ID)) {
      const reasons = ['Thin measured copy (thin_content_no_faq'
        + (s.thinWordCount != null ? ', ' + s.thinWordCount + ' visible words' : '')
        + ') on a publishing surface of ' + s.sitemapUrlCount + ' sitemap URLs recorded on the '
        + dateLabel(s.scannedAt) + ' scan — enough live pages to feed a monthly content cycle.'];
      const fit = makeFit({
        serviceId: CONTENT_ID, family: 'content_autopilot', catalogById, reasons,
        evidence: [{ kind: 'thin_content', gapId: 'thin_content_no_faq', issue: 'Thin visible copy / missing FAQ markup measured on the dated scan.', scannedAt: s.scannedAt }],
        coversGapIds: ['thin_content_no_faq'],
        signals: { thinWordCount: s.thinWordCount, sitemapUrlCount: s.sitemapUrlCount },
      });
      if (fit) fits.push(fit);
    }

    /* ---- Hosted Agent: a measured public agent surface exists
     * for a hosted agent to operate (gated today). */
    if (s.agenticManifest && !owned.has(HOSTED_ID)) {
      const fit = makeFit({
        serviceId: HOSTED_ID, family: 'hosted_agent', catalogById,
        reasons: ['A public agentic manifest was measured on the ' + dateLabel(s.scannedAt) + ' scan — the site already exposes an agent surface a hosted agent can operate under the workspace paid-through gate.'],
        evidence: [{ kind: 'agentic_manifest', gapId: 'agentic_manifest_present', issue: 'Public agentic manifest detected on the dated scan.', scannedAt: s.scannedAt }],
        coversGapIds: ['agentic_manifest_present'],
        signals: { agenticManifest: true },
      });
      if (fit) fits.push(fit);
    }

    /* ---- Brand Monitor: a measured multi-domain brand surface. */
    if (s.portfolioDomainCount >= BRAND_MIN_PORTFOLIO_DOMAINS) {
      const serviceId = tierFor(BRAND_TIERS, s.sitemapUrlCount);
      if (!owned.has(serviceId)) {
        const fit = makeFit({
          serviceId, family: 'brand_monitor', catalogById,
          familyServiceIds: BRAND_TIERS.map((t) => t.serviceId),
          reasons: ['A portfolio of ' + s.portfolioDomainCount + ' domains is on record for this client (measured on the ' + dateLabel(s.scannedAt) + ' scan) — brand presence across that surface drifts between checks and is re-measured on the tier cadence.'],
          evidence: [{ kind: 'multi_domain_portfolio', issue: s.portfolioDomainCount + ' scanned domains on record.', scannedAt: s.scannedAt }],
          coversGapIds: [],
          signals: { portfolioDomainCount: s.portfolioDomainCount, sitemapUrlCount: s.sitemapUrlCount },
        });
        if (fit) fits.push(fit);
      }
    }

    return {
      protocol: PROTOCOL,
      domain,
      assessed: true,
      evidenceBasis: {
        scannedAt: s.scannedAt,
        scanCount: s.scanCount,
        sitemapUrlCount: s.sitemapUrlCount,
        portfolioDomainCount: s.portfolioDomainCount,
        openGapIds: s.latestGapIds,
      },
      fits,
    };
  } catch (_) {
    return emptyAssessment(input && input.domain ? String(input.domain).trim().toLowerCase() : '', false);
  }
}

module.exports = {
  PROTOCOL,
  FIT_RULES,
  AI_SURFACE_GAPS,
  MONITOR_ID,
  CONTENT_ID,
  HOSTED_ID,
  CITATION_TIERS,
  BRAND_TIERS,
  CONTENT_MIN_SITEMAP_URLS,
  BRAND_MIN_PORTFOLIO_DOMAINS,
  probeSitemapUrlCount,
  probePortfolioDomainCount,
  extractSignals,
  billingGateFor,
  costCapGateFor,
  assessSubscriptionFit,
};
