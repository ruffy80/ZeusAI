'use strict';

/**
 * SUBSCRIPTION FIT — SUBFIT/1.0 (WP-159) — hermetic test.
 *
 * Verifies the subscription-fit evidence law end to end:
 *   - a store with recurring gaps across dated scans + a large
 *     recorded sitemap gets a Monitor fit whose reasons cite the
 *     measured signals (reappeared gap, scan dates, scan count),
 *     rendered with BILLSEM prepaid-term semantics read from the
 *     registry (30-day term, T-7 invoice, 7-day grace, MONBILL);
 *   - the LLM/variable-cost families (Citation Monitor, Content
 *     Autopilot, Hosted Agent) are ASSESSED from the same evidence
 *     but stay gated_cost_cap and never reach the companion's
 *     offers while the #1469 cost-cap gate is closed;
 *   - a static tiny site with one clean scan gets NO fit;
 *   - an unknown domain gets assessed:false and NO fit;
 *   - an owned monitor enrollment suppresses the monitor fit;
 *   - a measured multi-domain portfolio produces an offerable
 *     Brand Monitor fit on the BRANDRUN term machine;
 *   - every offerable fit carries non-empty evidence and flows
 *     through COMPANION/1.0's existing offer path exactly once.
 */

const assert = require('assert');

const subfit = require('../src/commerce/subscription-fit');
const companionMemory = require('../src/commerce/companion-memory');
const companion = require('../src/commerce/client-companion');
const billingSemantics = require('../src/commerce/billing-semantics');

const CATALOG = {
  'instant-ai-fix-pack': { id: 'instant-ai-fix-pack', title: 'AI-Readiness Drop-In Fix Pack', priceUSD: 19, billing: null, checkoutPlan: 'unicorn:ai-fix-pack' },
  'instant-dfy-fix-starter': { id: 'instant-dfy-fix-starter', title: 'Done-For-You Fix — Starter', priceUSD: 299, billing: null },
  'instant-dfy-fix-growth': { id: 'instant-dfy-fix-growth', title: 'Done-For-You Fix — Growth', priceUSD: 599, billing: null },
  'instant-dfy-fix-scale': { id: 'instant-dfy-fix-scale', title: 'Done-For-You Fix — Scale', priceUSD: 999, billing: null },
  'instant-website-audit-monitor': { id: 'instant-website-audit-monitor', title: 'Website Audit Monthly Monitor', priceUSD: 49, billing: 'monthly' },
  'instant-citation-monitor-starter': { id: 'instant-citation-monitor-starter', title: 'Citation Monitor — Starter', priceUSD: 99, billing: 'monthly' },
  'instant-citation-monitor-growth': { id: 'instant-citation-monitor-growth', title: 'Citation Monitor — Growth', priceUSD: 149, billing: 'monthly' },
  'instant-citation-monitor-scale': { id: 'instant-citation-monitor-scale', title: 'Citation Monitor — Scale', priceUSD: 249, billing: 'monthly' },
  'instant-content-autopilot': { id: 'instant-content-autopilot', title: 'Content Autopilot', priceUSD: 99, billing: 'monthly' },
  'instant-hosted-agent-starter': { id: 'instant-hosted-agent-starter', title: 'Hosted Agent — Starter', priceUSD: 149, billing: 'monthly' },
  'instant-brand-monitor-starter': { id: 'instant-brand-monitor-starter', title: 'Brand Monitor — Starter', priceUSD: 349, billing: 'monthly' },
  'instant-brand-monitor-growth': { id: 'instant-brand-monitor-growth', title: 'Brand Monitor — Growth', priceUSD: 699, billing: 'monthly' },
  'instant-brand-monitor-scale': { id: 'instant-brand-monitor-scale', title: 'Brand Monitor — Scale', priceUSD: 1299, billing: 'monthly' },
};
const catalogById = (id) => CATALOG[id] || null;

function check(id, pass) { return { id, label: id, pass, fix: 'fix ' + id }; }
function auditRow(host, scannedAt, score, gapIds, extra) {
  return Object.assign({
    host, scannedAt, score, passedCount: 12 - gapIds.length, checksTotal: 12,
    checks: gapIds.map((id) => check(id, false)),
    detectedGaps: gapIds.map((id) => ({ id, issue: id, remediation: 'fix ' + id })),
  }, extra || {});
}

/* ---- Store A: a growing store. Three dated scans; llms_txt_present
 * was open, measured closed, then REAPPEARED; one verified fix on
 * record; the latest scan recorded a 1,011-URL sitemap and a thin
 * content signal. ---- */
const STORE = 'shop.example.com';
const scanA1 = auditRow(STORE, '2026-12-20T10:00:00.000Z', 58, ['llms_txt_present', 'title_present']);
const scanA2 = auditRow(STORE, '2026-12-27T10:00:00.000Z', 75, ['title_present']);
const scanA3 = auditRow(STORE, '2027-01-01T10:00:00.000Z', 66, ['llms_txt_present'], {
  sitemapUrlCount: 1011,
  contentSignals: [{ gapId: 'thin_content_no_faq', issue: 'Thin visible copy (120 words, no FAQ markup)', remediation: 'Add FAQ blocks.', wordCount: 120 }],
});
const acceptanceA = [{
  domain: STORE, serviceId: 'unicorn:ai-fix-pack', verdict: 'PARTIAL', reason: 'residual_gaps_open',
  closedGaps: ['llms_txt_present'], residualGaps: ['title_present'], beforeScore: 58, afterScore: 75,
  deltaReceiptId: 'pofd_a_1', evaluatedAt: '2026-12-28T00:00:00.000Z',
}];
const memoryA = companionMemory.deriveMemory(STORE, {
  audits: [scanA1, scanA2, scanA3], dfyEnrollments: [], acceptance: acceptanceA, monitorEnrollments: [],
});
const findingsA = companion.findingsFromAudit(scanA3)
  .concat([{ gapId: 'thin_content_no_faq', issue: 'Thin visible copy (120 words, no FAQ markup)', remediation: 'Add FAQ blocks.', wordCount: 120 }]);

(() => {
  // Fixture sanity: the memory really does record the reappearance.
  assert.deepStrictEqual(memoryA.gapChanges.reappeared, ['llms_txt_present'], 'fixture: llms gap reappeared');
  assert.strictEqual(memoryA.scanCount, 3, 'fixture: three dated scans');
  assert.strictEqual(memoryA.fixes.length, 1, 'fixture: one verified fix');

  // --- Store A: Monitor fit, offerable, reasons cite the signals ---
  const sectionA = subfit.assessSubscriptionFit({
    domain: STORE, audit: scanA3, findings: findingsA, memory: memoryA, purchases: [], catalogById,
  });
  assert.strictEqual(sectionA.protocol, 'SUBFIT/1.0');
  assert.strictEqual(sectionA.assessed, true);
  assert.strictEqual(sectionA.evidenceBasis.sitemapUrlCount, 1011, 'recorded sitemap count is the size signal');
  const monitorFit = sectionA.fits.find((f) => f.serviceId === 'instant-website-audit-monitor');
  assert.ok(monitorFit, 'monitor fit fires on recurring gaps + history');
  assert.strictEqual(monitorFit.status, 'offerable', 'monitor is offerable (MONBILL machine, no LLM gate)');
  assert.strictEqual(monitorFit.priceUSD, 49, 'price resolves from the catalog');
  assert.strictEqual(monitorFit.billingModel, 'prepaid_30d_term');
  assert.strictEqual(monitorFit.billing, 'prepaid_30d_term');
  const termParams = billingSemantics.TERM_PARAMS.subscription_monthly;
  assert.strictEqual(monitorFit.term.termDays, termParams.termDays, 'term days come from the BILLSEM registry');
  assert.strictEqual(monitorFit.term.remindDays, termParams.remindDays, 'T-7 reminder comes from the registry');
  assert.strictEqual(monitorFit.term.graceDays, termParams.graceDays, 'grace comes from the registry');
  assert.strictEqual(monitorFit.term.enforcement, 'MONBILL');
  assert.strictEqual(monitorFit.term.pausesUnpaid, true);
  assert.ok(monitorFit.honestyNote.includes('Prepaid ' + termParams.termDays + '-day term'), 'honesty note renders registry terms');
  assert.ok(monitorFit.reasons.some((r) => r.includes('llms_txt_present') && r.includes('2026-12-27') && r.includes('2027-01-01')),
    'monitor reason cites the reappeared gap and both scan dates');
  assert.ok(monitorFit.reasons.some((r) => r.includes('verified fix')), 'monitor reason cites the verified fixes');
  assert.ok(monitorFit.evidence.length > 0, 'offerable fit carries evidence');
  assert.ok(monitorFit.evidence.some((e) => e.kind === 'reappeared_gap' && e.gapId === 'llms_txt_present'));

  // --- Store A: citation + content fits assessed but gated ---
  const citationFit = sectionA.fits.find((f) => f.family === 'citation_monitor');
  assert.ok(citationFit, 'citation fit is assessed from the open llms gap');
  assert.strictEqual(citationFit.serviceId, 'instant-citation-monitor-growth', 'tier sized by the recorded 1,011-URL sitemap');
  assert.strictEqual(citationFit.status, 'gated_cost_cap', 'citation stays gated while cost caps are unenforced (#1469)');
  assert.strictEqual(citationFit.gate.reason, 'cost_cap_not_enforced');
  const contentFit = sectionA.fits.find((f) => f.family === 'content_autopilot');
  assert.ok(contentFit, 'content fit is assessed from thin copy + large sitemap');
  assert.strictEqual(contentFit.status, 'gated_cost_cap', 'content autopilot stays gated while cost caps are unenforced');
  assert.ok(contentFit.reasons[0].includes('1011'), 'content reason cites the recorded sitemap count');
  assert.ok(!sectionA.fits.some((f) => f.family === 'brand_monitor'), 'no brand fit without a measured portfolio');
  assert.ok(!sectionA.fits.some((f) => f.family === 'hosted_agent'), 'no hosted fit without a measured agent surface');

  // --- Store B: static tiny site, one clean scan -> no fit ---
  const cleanTiny = auditRow('tiny.example.com', '2027-01-01T09:00:00.000Z', 100, [], { sitemapUrlCount: 6 });
  const memoryB = companionMemory.deriveMemory('tiny.example.com', {
    audits: [cleanTiny], dfyEnrollments: [], acceptance: [], monitorEnrollments: [],
  });
  const sectionB = subfit.assessSubscriptionFit({
    domain: 'tiny.example.com', audit: cleanTiny, findings: [], memory: memoryB, purchases: [], catalogById,
  });
  assert.strictEqual(sectionB.assessed, true, 'a measured domain is assessed even when nothing fits');
  assert.deepStrictEqual(sectionB.fits, [], 'one clean scan on a tiny static site fits no subscription');

  // Thin copy alone, on a tiny surface, still fits nothing recurring.
  const thinTiny = auditRow('tiny.example.com', '2027-01-01T09:00:00.000Z', 84, [], {
    sitemapUrlCount: 6,
    contentSignals: [{ gapId: 'thin_content_no_faq', issue: 'Thin visible copy (90 words)', remediation: 'Add FAQ blocks.', wordCount: 90 }],
  });
  const sectionB2 = subfit.assessSubscriptionFit({
    domain: 'tiny.example.com', audit: thinTiny,
    findings: [{ gapId: 'thin_content_no_faq', issue: 'Thin visible copy (90 words)', remediation: 'Add FAQ blocks.', wordCount: 90 }],
    memory: memoryB, purchases: [], catalogById,
  });
  assert.deepStrictEqual(sectionB2.fits, [], 'thin copy on a 6-URL site is a one-time pack, not an autopilot fit');

  // --- Unknown domain: no evidence -> no assessment, no fit ---
  const sectionU = subfit.assessSubscriptionFit({
    domain: 'never-seen.example.com', audit: null, findings: [], memory: null, purchases: [], catalogById,
  });
  assert.strictEqual(sectionU.assessed, false);
  assert.deepStrictEqual(sectionU.fits, [], 'unknown domain -> empty fit (evidence rule)');
  assert.strictEqual(subfit.assessSubscriptionFit({ domain: '', audit: scanA3 }).assessed, false);

  // --- Owned monitor suppresses the monitor fit ---
  const sectionOwned = subfit.assessSubscriptionFit({
    domain: STORE, audit: scanA3, findings: findingsA, memory: memoryA,
    purchases: [{ kind: 'monitor', serviceId: 'instant-website-audit-monitor', catalogId: 'instant-website-audit-monitor', status: 'enrolled' }],
    catalogById,
  });
  assert.ok(!sectionOwned.fits.some((f) => f.family === 'monitor'), 'an owned monitor is never re-sold');

  // --- Brand fit: measured multi-domain portfolio, BRANDRUN terms ---
  const brandAudit = auditRow('agency.example.com', '2027-01-01T08:00:00.000Z', 90, [], {
    portfolioDomains: ['one.example.com', 'two.example.com', 'three.example.com'],
  });
  const sectionBrand = subfit.assessSubscriptionFit({
    domain: 'agency.example.com', audit: brandAudit, findings: [], memory: null, purchases: [], catalogById,
  });
  const brandFit = sectionBrand.fits.find((f) => f.family === 'brand_monitor');
  assert.ok(brandFit, 'brand fit fires on a measured 3-domain portfolio');
  assert.strictEqual(brandFit.serviceId, 'instant-brand-monitor-starter');
  assert.strictEqual(brandFit.status, 'offerable', 'brand monitor runs on the BRANDRUN term machine');
  assert.strictEqual(brandFit.term.enforcement, 'BRANDRUN_TERM');
  assert.ok(brandFit.reasons[0].includes('3 domains'), 'brand reason cites the measured portfolio size');

  // --- Hosted fit: measured agentic manifest, gated today ---
  const hostedAudit = auditRow('agents.example.com', '2027-01-01T08:00:00.000Z', 88, ['agentic_manifest_present']);
  const sectionHosted = subfit.assessSubscriptionFit({
    domain: 'agents.example.com', audit: hostedAudit,
    findings: [{ gapId: 'agentic_manifest_present', issue: 'Public agentic manifest detected', remediation: 'Govern it.' }],
    memory: null, purchases: [], catalogById,
  });
  const hostedFit = sectionHosted.fits.find((f) => f.family === 'hosted_agent');
  assert.ok(hostedFit, 'hosted fit is assessed from the measured manifest');
  assert.strictEqual(hostedFit.status, 'gated_cost_cap', 'hosted agent stays gated while cost caps are unenforced');

  // --- BILLSEM gate: a declaration-only family can never be a fit ---
  assert.strictEqual(subfit.billingGateFor('instant-rag-hosted-starter'), null,
    'RAG hosted (enforcement NONE) fails the BILLSEM gate by construction');
  assert.ok(subfit.billingGateFor('instant-website-audit-monitor'), 'monitor passes the BILLSEM gate');
  assert.strictEqual(subfit.billingGateFor('instant-ai-fix-pack'), null, 'one-time SKUs are not subscription fits');

  // --- COMPANION/1.0 integration: section present, offerable fits
  // flow through the existing offer path exactly once, gated fits
  // never reach the offers. ---
  const depsA = {
    getAudit: () => scanA3,
    getAuditHistory: () => [scanA1, scanA2],
    listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [],
    listAcceptance: () => acceptanceA,
    catalogById,
    signalUrlFor: () => null,
  };
  const ctx = companion.buildContext({ domain: STORE }, depsA);
  assert.ok(ctx, 'companion context builds');
  assert.ok(ctx.subscriptionFit, 'companion response carries the subscriptionFit section');
  assert.strictEqual(ctx.subscriptionFit.protocol, 'SUBFIT/1.0');
  assert.strictEqual(ctx.subscriptionFit.assessed, true);
  const monitorOffers = ctx.offers.filter((o) => o.serviceId === 'instant-website-audit-monitor');
  assert.strictEqual(monitorOffers.length, 1, 'monitor reaches the offers exactly once (no duplicate from two engines)');
  assert.ok(ctx.offers.every((o) => o.status !== 'gated_cost_cap'), 'gated fits never reach the offers');
  assert.ok(!ctx.offers.some((o) => o.family === 'citation_monitor' || o.family === 'content_autopilot'),
    'gated families are assessed in the section but absent from offers');
  assert.ok(ctx.subscriptionFit.fits.some((f) => f.family === 'citation_monitor' && f.status === 'gated_cost_cap'),
    'the section still reports the gated citation assessment');

  // Unknown domain through the companion: empty section, no offers.
  const ctxU = companion.buildContext({ domain: 'never-seen.example.com' }, {
    getAudit: () => null, getAuditHistory: () => [], listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [], listAcceptance: () => [], catalogById, signalUrlFor: () => null,
  });
  assert.strictEqual(ctxU.subscriptionFit.assessed, false);
  assert.deepStrictEqual(ctxU.subscriptionFit.fits, []);
  assert.deepStrictEqual(ctxU.offers, [], 'unknown domain -> no offers at all');

  // --- Offer-cap invariant (WP-159 design decision): offerable fits
  // merge INTO the companion's ranked offer list and the merged list
  // is sliced to the evidence engine's hard cap (MAX_OFFERS = 3).
  // Priority: measured-fix offers first, then subscription fits. ---
  const EXT = Object.assign({}, CATALOG, {
    'instant-llms-express': { id: 'instant-llms-express', title: 'LLMS Express', priceUSD: 29, billing: null },
    'instant-security-headers-pqc-kit': { id: 'instant-security-headers-pqc-kit', title: 'Security Headers + PQC Kit', priceUSD: 79, billing: null },
    'instant-eaa-wcag-fix-kit': { id: 'instant-eaa-wcag-fix-kit', title: 'EAA/WCAG Fix Kit', priceUSD: 79, billing: null },
    'instant-ai-skill-safety-kit': { id: 'instant-ai-skill-safety-kit', title: 'AI Skill Safety Kit', priceUSD: 99, billing: null },
    'instant-dgg-proof-governance-kit': { id: 'instant-dgg-proof-governance-kit', title: 'Proof Governance Kit', priceUSD: 99, billing: null },
    'instant-seo-content-pack': { id: 'instant-seo-content-pack', title: 'SEO Content Pack', priceUSD: 79, billing: null },
    'instant-agency-audit-5': { id: 'instant-agency-audit-5', title: 'Agency Audit 5', priceUSD: 149, billing: 'monthly' },
    'instant-agency-audit-20': { id: 'instant-agency-audit-20', title: 'Agency Audit 20', priceUSD: 299, billing: 'monthly' },
    'instant-agency-audit-50': { id: 'instant-agency-audit-50', title: 'Agency Audit 50', priceUSD: 699, billing: 'monthly' },
  });
  const extById = (id) => EXT[id] || null;
  const depsFor = (audit) => ({
    getAudit: () => audit, getAuditHistory: () => [], listDfyEnrollments: () => [],
    listMonitorEnrollments: () => [], listAcceptance: () => [], catalogById: extById, signalUrlFor: () => null,
  });

  // Rich findings (three measured-fix offers) + an offerable Brand
  // fit: the cap holds at 3, the fix offers are retained, and the fit
  // is reported in the section but does NOT reach the offers.
  const richAudit = {
    host: 'rich.example.com', scannedAt: '2027-01-01T08:00:00.000Z', score: 61, passedCount: 9, checksTotal: 12,
    checks: [check('llms_txt_present', false), check('security_hsts', false), check('title_present', true)],
    detectedGaps: [
      { id: 'llms_txt_present', issue: 'llms_txt_present', remediation: 'fix llms_txt_present' },
      { id: 'security_hsts', issue: 'security_hsts', remediation: 'fix security_hsts' },
    ],
    wcagGaps: [{ id: 'wcag_missing_lang', issue: 'Missing lang attribute', remediation: 'Add lang' }],
    contentSignals: [{ gapId: 'thin_content_no_faq', issue: 'Thin copy (100 words, no FAQ)', remediation: 'Add FAQ blocks.', wordCount: 100, hasFaq: false }],
    portfolioDomains: ['one.example.com', 'two.example.com', 'three.example.com'],
  };
  const ctxRich = companion.buildContext({ domain: 'rich.example.com' }, depsFor(richAudit));
  assert.ok(ctxRich, 'rich companion context builds');
  assert.ok(ctxRich.subscriptionFit.fits.some((f) => f.serviceId === 'instant-brand-monitor-starter' && f.status === 'offerable'),
    'fixture: brand fit is offerable on the measured portfolio');
  assert.strictEqual(ctxRich.offers.length, 3, 'merged offers are sliced to the MAX_OFFERS cap of 3');
  assert.deepStrictEqual(ctxRich.offers.map((o) => o.serviceId),
    ['instant-ai-fix-pack', 'instant-eaa-wcag-fix-kit', 'instant-seo-content-pack'],
    'the three measured-fix offers are retained, in evidence order');
  assert.ok(!ctxRich.offers.some((o) => o.serviceId === 'instant-brand-monitor-starter'),
    'the offerable fit beyond the cap stays in the section, out of the offers');

  // Lean findings (one measured-fix offer) + the same portfolio: the
  // fit joins the list AFTER the fix offers and the total stays
  // within the cap.
  const leanAudit = {
    host: 'lean.example.com', scannedAt: '2027-01-01T08:00:00.000Z', score: 90, passedCount: 12, checksTotal: 12,
    checks: [], detectedGaps: [],
    wcagGaps: [{ id: 'wcag_missing_lang', issue: 'Missing lang attribute', remediation: 'Add lang' }],
    portfolioDomains: ['one.example.com', 'two.example.com', 'three.example.com'],
  };
  const ctxLean = companion.buildContext({ domain: 'lean.example.com' }, depsFor(leanAudit));
  assert.ok(ctxLean.offers.length <= 3, 'lean merged offers stay within the cap');
  assert.strictEqual(ctxLean.offers[0].serviceId, 'instant-eaa-wcag-fix-kit', 'the measured-fix offer leads the merged list');
  assert.strictEqual(ctxLean.offers[ctxLean.offers.length - 1].serviceId, 'instant-brand-monitor-starter',
    'the subscription fit follows the fix offers');
  assert.strictEqual(ctxLean.offers.filter((o) => o.serviceId === 'instant-brand-monitor-starter').length, 1,
    'the fit appears exactly once');

  console.log('subscription-fit.test.js: all assertions passed');
})();
