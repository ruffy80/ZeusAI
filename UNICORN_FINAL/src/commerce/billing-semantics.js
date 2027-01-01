'use strict';

/**
 * BILLSEM/1.0 — the permanent billing-semantics contract for the whole
 * shelf (owner directive 2027-01-01). This module is the ONE declarative
 * registry the CI contract (test/billing-semantics-contract.test.js)
 * reads. Every sellable SKU classifies into exactly one archetype, and
 * its delivery cadence must match that archetype:
 *
 *   one_time              Pay once, deliver once (audits, fix packs,
 *                         kits, DFY projects through the FULFIL gate).
 *                         No enrollment, nothing recurs. A bounded
 *                         post-delivery verification window (DFYWATCH,
 *                         45 days) is part of the single delivery, not
 *                         a subscription: it ends on its own.
 *   per_access            Pay per run/access. Each new scan, report or
 *                         generation is a new charge against a prepaid
 *                         credit balance; nothing persists or repeats
 *                         between paid runs, and re-access without a
 *                         balance must not execute.
 *   subscription_monthly  Prepaid 30-day term on the MONBILL machine:
 *                         renewal invoice at T-7 days, 7-day grace
 *                         (runs continue), then paused_unpaid.
 *   subscription_annual   Prepaid 365-day term on the same machine:
 *                         renewal invoice at T-14 days, 7-day grace,
 *                         then paused_unpaid. Price rule: annual is
 *                         10x the monthly price (two months free)
 *                         unless the SKU declares its own annual price.
 *
 * Why prepaid terms instead of true auto-recurring: no payment rail
 * connected to this system can rebill a buyer (one-time BTC / PayPal /
 * NOWPayments invoices, no stored mandate; Whop has no API/webhook
 * integration here), so no real renewal signal exists. A subscription
 * SKU therefore either runs on a registered prepaid-term machine or
 * carries an explicit declaration below — never a silent perpetual
 * enrollment. New SKUs that are not registered here fail CI.
 *
 * Annual variants are DECLARED BUT UNLISTED: they are registered so
 * the price rule and term parameters are pinned, but no checkout path
 * sells them yet. Creating the annual checkout SKUs is a separate,
 * scoped follow-up (see the BILLSEM audit) — a variant must never be
 * half-listed.
 */

const PROTOCOL = 'BILLSEM/1.0';

const ARCHETYPES = Object.freeze([
  'one_time',
  'per_access',
  'subscription_monthly',
  'subscription_annual',
]);

/** Term parameters per subscription archetype (single source; the
 *  MONBILL machine's defaults must equal the monthly row — the
 *  contract test pins that parity). */
const TERM_PARAMS = Object.freeze({
  subscription_monthly: Object.freeze({ termDays: 30, remindDays: 7, graceDays: 7 }),
  subscription_annual: Object.freeze({ termDays: 365, remindDays: 14, graceDays: 7 }),
});

/** Annual price rule: 10x monthly (two months free) unless a SKU
 *  declares its own annual price via ownAnnualPrice on the variant. */
const ANNUAL_PRICE_MULTIPLE = 10;

/** Registered enforcement mechanisms. A subscription SKU must name one
 *  of these or carry an explicit declaration. `kind` is what the
 *  contract test reasons about; `module` is where the code lives. */
const MECHANISMS = Object.freeze({
  MONBILL: Object.freeze({
    kind: 'prepaid_term_machine',
    module: 'src/commerce/monitor-scheduler.js',
    note: 'MONBILL/1.0 prepaid-term machine inside MONSCHED/1.0: paidThrough, T-remind renewal invoice, grace, paused_unpaid; term length and reminder offset are parameters (30d/T-7 monthly, 365d/T-14 annual).',
  }),
  MONSCHED_INCLUDED_WINDOW: Object.freeze({
    kind: 'bounded_included_window',
    module: 'src/commerce/monitor-scheduler.js',
    windowDays: 30,
    note: 'Included weekly regression monitor bundled with the one-time $49 audit (instant-website-audit): on verified payment MONSCHED enrolls the audit order into an included_term window — weekly re-scans for 30 days from purchase, each diffed against the purchase-time audit and emailed, regressions first. It never invoices, never enters grace, cannot renew (recordRenewalPayment refuses it) and expires at window end. The audit stays one_time: the window is a bounded part of the single delivery, like DFYWATCH_WINDOW. Continuation is the separate Monitor SKU.',
  }),
  BRANDRUN_TERM: Object.freeze({
    kind: 'prepaid_term_machine',
    module: 'src/commerce/brand-runner.js',
    note: 'BRANDRUN/1.0 mirrored MONBILL machine inside the brand-presence runner (tier cadence weekly/daily, baseline diffing, emailed run reports). Landed via the PROMISE/1.0 PR (WP-146); before it, no brand-monitor scheduler existed and the family was declared founding-assisted.',
  }),
  RAGREFRESH_TERM: Object.freeze({
    kind: 'prepaid_term_machine',
    module: 'src/commerce/rag-refresh-runner.js',
    note: 'RAGREFRESH/1.0 mirrored MONBILL machine inside the corpus ingestion/refresh/eval runner (tier cadence monthly/weekly/daily, SHA-256 snapshots, dated change manifest, honest eval only after real ingestion, COST-CAP/1.0 fail-closed). Closes #1483.',
  }),
  CITRUN_TERM: Object.freeze({
    kind: 'prepaid_term_machine',
    module: 'src/commerce/citation-runner.js',
    note: 'CITRUN/1.0 mirrored MONBILL machine (term, T-7 invoice, grace, paused_unpaid, renewal folding). Landed via PR #1476 (WP-117b); before it, the runner enrolled perpetually — the defect the BILLSEM audit recorded and #1476 closed.',
  }),
  CAPWATCH_TERM: Object.freeze({
    kind: 'prepaid_term_machine',
    module: 'src/commerce/content-autopilot-service.js',
    note: 'CAPWATCH/1.0 mirrored MONBILL machine: one prepaid term = one 30-day cycle; the watcher stops on paused_unpaid. Landed via PR #1476 (WP-117b).',
  }),
  HAGENT_BILLING: Object.freeze({
    kind: 'workspace_paid_through_gate',
    module: 'src/commerce/hosted-agent-supervisor.js',
    note: 'Workspace billing owned by HAGENT/1.0: paidThrough on the workspace record (MONBILL semantics); renewal payments are recorded against the workspace they address (recordRenewalPayment, idempotent per orderId), and admissionStatus() is the gate the run-admission point must call before executing a run. Run accounting (recordRun) is deliberately not the gate.',
  }),
  MCP_CREDITS_LEDGER: Object.freeze({
    kind: 'per_access_metering',
    module: 'src/commerce/mcp-credits.js',
    note: 'Prepaid credit balance; debit() is idempotent and refuses insufficient_credits, so a run without balance does not execute at the metering layer.',
  }),
  DFYWATCH_WINDOW: Object.freeze({
    kind: 'bounded_verification_window',
    module: 'src/commerce/dfy-automation.js',
    windowDays: 45,
    note: 'DFYWATCH/1.0 fixed 45-day post-delivery verification window attached to a one-time delivery (first check within a day, then every 3 days, window closes with a verdict). Bounded by construction — it is not an enrollment that can run forever.',
  }),
  NONE: Object.freeze({
    kind: 'none',
    module: null,
    note: 'No cadence mechanism. Only lawful for one_time SKUs (deliver once) or subscription SKUs carrying an explicit declaration.',
  }),
});

/** Explicit declarations — the honest alternative to a mechanism.
 *  A subscription SKU with enforcement NONE must name one of these. */
const DECLARATIONS = Object.freeze({
  FOUNDING_ASSISTED_NO_SCHEDULER: 'No scheduler exists for this family anywhere in the repo (verified by code search): nothing enrolls or runs on a cadence. Delivery is founding-assisted and the deliverable says so. Any future runner for this family is born on MONBILL semantics (see the scoped BILLSEM follow-up issue).',
  EXTERNAL_EXECUTION: 'Execution/admission sits outside this repo (ASPE/runtime path); the in-repo module owns the billing truth and exposes the admission gate, and the external admission call site is tracked in the scoped BILLSEM follow-up issue.',
  GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED: 'Metering and balance refusal are implemented in-repo; enforcement at the MCP gateway is founding-assisted until the gateway enforces balances, and the deliverables say so (module header, mcp-credits.js).',
  LABEL_CORRECTION_REQUIRED: 'Registered known defect: the sales copy promises a cadence no mechanism delivers. Kept visible here so the exception cannot silently grow; correction is tracked in the scoped BILLSEM follow-up issue.',
});

/**
 * The shelf registry. One entry per LISTED SKU (87 on 2027-01-01).
 * Fields:
 *   archetype    one of ARCHETYPES
 *   priceUSD     list price; the contract test pins it to the catalogs
 *   enforcement  a key of MECHANISMS
 *   declaration  a key of DECLARATIONS (required when a subscription
 *                SKU has enforcement NONE; allowed as an extra honesty
 *                note alongside a mechanism)
 *   cadence      what actually delivers on a cadence, if anything
 *   cadencePromise  cadence the sales copy promises, when it is not
 *                backed by the enforcement (defect bookkeeping)
 *   note         audit note
 */
const SKUS = Object.freeze({
  /* ---------------- one_time: entry + instant deliverables -------- */
  'instant-llms-express': { archetype: 'one_time', priceUSD: 9, enforcement: 'NONE', note: 'Two tailored files delivered once.' },
  'instant-ai-fix-pack': { archetype: 'one_time', priceUSD: 19, enforcement: 'DFYWATCH_WINDOW', note: 'Fix files delivered once via the FULFIL gate; DFYWATCH verifies the install inside its bounded 45-day window (checkout plan unicorn:ai-fix-pack).' },
  'instant-website-audit': { archetype: 'one_time', priceUSD: 49, enforcement: 'MONSCHED_INCLUDED_WINDOW', cadence: 'weekly regression re-scan for 30 days from purchase, diffed against the purchase audit and emailed (MONSCHED included term)', note: 'One live diagnostic + fix files + 30-day roadmap, delivered once; the promised "weekly ASPE regression monitor" is delivered by the bounded included window (MONSCHED_INCLUDED_WINDOW, 30 days, no renewal) — this entry was the registered LABEL_CORRECTION_REQUIRED exception until the mechanism landed, and the exception set is now empty. Continued weekly monitoring after the window is the separate Monitor SKU.' },
  'instant-logo-kit': { archetype: 'one_time', priceUSD: 99, enforcement: 'NONE' },
  'instant-pitch-deck': { archetype: 'one_time', priceUSD: 499, enforcement: 'NONE' },
  'instant-seo-content-pack': { archetype: 'one_time', priceUSD: 79, enforcement: 'NONE' },
  'instant-landing-page': { archetype: 'one_time', priceUSD: 499, enforcement: 'NONE' },
  'instant-brand-voice': { archetype: 'one_time', priceUSD: 129, enforcement: 'NONE' },
  'instant-social-media-kit': { archetype: 'one_time', priceUSD: 89, enforcement: 'NONE' },
  'instant-email-sequence': { archetype: 'one_time', priceUSD: 119, enforcement: 'NONE' },
  'instant-product-naming': { archetype: 'one_time', priceUSD: 59, enforcement: 'NONE' },
  'instant-resume-makeover': { archetype: 'one_time', priceUSD: 39, enforcement: 'NONE' },
  'instant-endpoint-ledger': { archetype: 'one_time', priceUSD: 79, enforcement: 'NONE' },
  'instant-control-evidence': { archetype: 'one_time', priceUSD: 149, enforcement: 'NONE' },
  'instant-network-partition': { archetype: 'one_time', priceUSD: 129, enforcement: 'NONE' },
  'instant-security-test-brief': { archetype: 'one_time', priceUSD: 199, enforcement: 'NONE' },
  'instant-operations-watch': { archetype: 'one_time', priceUSD: 99, enforcement: 'NONE', note: 'The "watch" is buyer-deployed tooling (triage runbook + Prometheus/Alertmanager rules + workspace) delivered as files once; ZeusAI runs no cadence for this SKU.' },
  'instant-incident-clock': { archetype: 'one_time', priceUSD: 69, enforcement: 'NONE' },
  'instant-security-program': { archetype: 'one_time', priceUSD: 349, enforcement: 'NONE' },
  'instant-security-headers-pqc-kit': { archetype: 'one_time', priceUSD: 99, enforcement: 'NONE' },
  'instant-hybrid-pq-attest-kit': { archetype: 'one_time', priceUSD: 249, enforcement: 'NONE' },
  'instant-dgg-proof-governance-kit': { archetype: 'one_time', priceUSD: 299, enforcement: 'NONE' },
  'instant-security-pqc-governance-bundle': { archetype: 'one_time', priceUSD: 499, enforcement: 'NONE' },
  'instant-ai-skill-safety-kit': { archetype: 'one_time', priceUSD: 99, enforcement: 'NONE' },
  'instant-scam-clone-shield-kit': { archetype: 'one_time', priceUSD: 79, enforcement: 'NONE' },
  'instant-eaa-wcag-fix-kit': { archetype: 'one_time', priceUSD: 79, enforcement: 'NONE' },

  /* ---------------- one_time: DFY projects (FULFIL gate) ---------- */
  'instant-dfy-fix-starter': { archetype: 'one_time', priceUSD: 299, enforcement: 'DFYWATCH_WINDOW', note: 'One DFY project delivered once through the FULFIL acceptance gate; DFYWATCH re-scans inside a bounded 45-day verification window, then the window closes with a verdict.' },
  'instant-dfy-fix-growth': { archetype: 'one_time', priceUSD: 599, enforcement: 'DFYWATCH_WINDOW', note: 'Same one-time semantics as DFY Starter, larger gap cap.' },
  'instant-dfy-fix-scale': { archetype: 'one_time', priceUSD: 999, enforcement: 'DFYWATCH_WINDOW', note: 'Same one-time semantics as DFY Starter, larger gap cap.' },

  /* ---------------- one_time: professional builds ----------------- */
  'professional-saas-mvp': { archetype: 'one_time', priceUSD: 1999, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-ai-agent': { archetype: 'one_time', priceUSD: 2999, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-mobile-app': { archetype: 'one_time', priceUSD: 4499, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-ecommerce-store': { archetype: 'one_time', priceUSD: 2499, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-ai-chatbot': { archetype: 'one_time', priceUSD: 1499, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-data-pipeline': { archetype: 'one_time', priceUSD: 3499, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-ai-marketing': { archetype: 'one_time', priceUSD: 1799, enforcement: 'NONE', note: 'Project build, delivered once; human fulfillment declared on the SKU.' },
  'professional-investor-package': { archetype: 'one_time', priceUSD: 2299, enforcement: 'NONE', note: 'Project package, delivered once; human fulfillment declared on the SKU.' },

  /* ---------------- one_time: enterprise kickoff ------------------ */
  'ent-engagement-kickoff': { archetype: 'one_time', priceUSD: 2500, enforcement: 'NONE', note: 'Catalog billing is explicitly "one-time"; the remaining enterprise rows are contract figures, excluded from the public shelf by real-price.js, and are not SKUs.' },

  /* ---------------- one_time: frontier tools ---------------------- */
  'frontier-refund-shield': { archetype: 'one_time', priceUSD: 199, enforcement: 'NONE', note: 'One-time activation + SDK/integration suite delivered as a file; the live route is platform infrastructure, not a per-buyer cadence.' },
  'frontier-aura-feed': { archetype: 'one_time', priceUSD: 149, enforcement: 'NONE', note: 'One-time activation + widget SDK; the feed streams the platform\u2019s own verified receipts, no per-buyer enrollment.' },
  'frontier-outcome-pricing': { archetype: 'one_time', priceUSD: 399, enforcement: 'NONE' },
  'frontier-checkout-cascade': { archetype: 'one_time', priceUSD: 249, enforcement: 'NONE' },
  'frontier-timelock-discounts': { archetype: 'one_time', priceUSD: 99, enforcement: 'NONE' },
  'frontier-receipt-nft': { archetype: 'one_time', priceUSD: 299, enforcement: 'NONE' },
  'frontier-email-proof': { archetype: 'one_time', priceUSD: 79, enforcement: 'NONE' },
  'frontier-gift-capability': { archetype: 'one_time', priceUSD: 49, enforcement: 'NONE' },
  'frontier-bandit-transparency': { archetype: 'one_time', priceUSD: 179, enforcement: 'NONE' },
  'frontier-carbon-checkout': { archetype: 'one_time', priceUSD: 39, enforcement: 'NONE' },

  /* ---------------- one_time: industry architecture kits ---------- */
  'fintech-os': { archetype: 'one_time', priceUSD: 4999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'health-os': { archetype: 'one_time', priceUSD: 4999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'retail-os': { archetype: 'one_time', priceUSD: 3499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'logistics-os': { archetype: 'one_time', priceUSD: 3999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'manufacturing-os': { archetype: 'one_time', priceUSD: 4499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'energy-os': { archetype: 'one_time', priceUSD: 4499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'agri-os': { archetype: 'one_time', priceUSD: 2999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'edu-os': { archetype: 'one_time', priceUSD: 2499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'govtech-os': { archetype: 'one_time', priceUSD: 5999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'legaltech-os': { archetype: 'one_time', priceUSD: 3499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'hospitality-os': { archetype: 'one_time', priceUSD: 2799, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'media-os': { archetype: 'one_time', priceUSD: 2499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'gaming-os': { archetype: 'one_time', priceUSD: 2999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'realestate-os': { archetype: 'one_time', priceUSD: 3299, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'mobility-os': { archetype: 'one_time', priceUSD: 3499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'biotech-os': { archetype: 'one_time', priceUSD: 5499, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'security-os': { archetype: 'one_time', priceUSD: 4999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'climate-os': { archetype: 'one_time', priceUSD: 3999, enforcement: 'NONE', note: 'Architecture & workspace kit delivered once.' },
  'dropship-listing-desk': { archetype: 'one_time', priceUSD: 49, enforcement: 'NONE', note: 'Listing sheets + CSV + workspace delivered once; physical dispatch activates only with the buyer\u2019s own supplier API key.' },

  /* ---------------- per_access: MCP credit packs ------------------ */
  'instant-mcp-credits-starter': { archetype: 'per_access', priceUSD: 49, enforcement: 'MCP_CREDITS_LEDGER', declaration: 'GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED', cadence: 'per-run debits against the prepaid credit balance (bulk MCP operations)', note: '500 prepaid credits; every bulk operation is a new debit and debit() refuses an insufficient balance.' },
  'instant-mcp-credits-growth': { archetype: 'per_access', priceUSD: 149, enforcement: 'MCP_CREDITS_LEDGER', declaration: 'GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED', cadence: 'per-run debits against the prepaid credit balance (bulk MCP operations)', note: '2,000 prepaid credits; same per-access metering.' },
  'instant-mcp-credits-scale': { archetype: 'per_access', priceUSD: 499, enforcement: 'MCP_CREDITS_LEDGER', declaration: 'GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED', cadence: 'per-run debits against the prepaid credit balance (bulk MCP operations)', note: '10,000 prepaid credits; same per-access metering.' },

  /* ---------------- subscription_monthly -------------------------- */
  'instant-website-audit-monitor': { archetype: 'subscription_monthly', priceUSD: 49, enforcement: 'MONBILL', cadence: 'weekly re-audit + drift report (MONSCHED)', note: 'Reference MONBILL family (WP-117).' },
  'instant-agency-audit-5': { archetype: 'subscription_monthly', priceUSD: 149, enforcement: 'MONBILL', cadence: 'weekly re-audit per client domain (MONSCHED)', note: 'Bundle rides the same MONSCHED enrollment and MONBILL term as Monitor.' },
  'instant-agency-audit-20': { archetype: 'subscription_monthly', priceUSD: 299, enforcement: 'MONBILL', cadence: 'weekly re-audit per client domain (MONSCHED)' },
  'instant-agency-audit-50': { archetype: 'subscription_monthly', priceUSD: 745, enforcement: 'MONBILL', cadence: 'weekly re-audit per client domain (MONSCHED)' },
  'instant-citation-monitor-starter': { archetype: 'subscription_monthly', priceUSD: 59, enforcement: 'CITRUN_TERM', cadence: 'scheduled citation-readiness checks (CITRUN)', note: 'Term machine landed via PR #1476 (WP-117b); before it, CITRUN enrollments ran with no paid-through bound.' },
  'instant-citation-monitor-growth': { archetype: 'subscription_monthly', priceUSD: 99, enforcement: 'CITRUN_TERM', cadence: 'scheduled citation-readiness checks (CITRUN)' },
  'instant-citation-monitor-scale': { archetype: 'subscription_monthly', priceUSD: 179, enforcement: 'CITRUN_TERM', cadence: 'scheduled citation-readiness checks (CITRUN)' },
  'instant-content-autopilot': { archetype: 'subscription_monthly', priceUSD: 149, enforcement: 'CAPWATCH_TERM', cadence: 'monthly page-generation cycle (CAPWATCH)', note: 'Term machine landed via PR #1476 (WP-117b); before it, cycles rolled over forever after one payment.' },
  'instant-hosted-agent-starter': { archetype: 'subscription_monthly', priceUSD: 99, enforcement: 'HAGENT_BILLING', declaration: 'EXTERNAL_EXECUTION', cadence: 'agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps', note: 'This PR adds workspace paid-through + the admission gate in-repo; the runtime call site that must invoke the gate is outside this repo (scoped follow-up issue). Starter run cap is 70/month (WP-151 landing decision): at $99 the WP-091 $1.00/run worst-case net floor requires cap <= 71 runs, so 70 keeps worst-case net/run at $1.02 without weakening the floor.' },
  'instant-hosted-agent-growth': { archetype: 'subscription_monthly', priceUSD: 399, enforcement: 'HAGENT_BILLING', declaration: 'EXTERNAL_EXECUTION', cadence: 'agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps' },
  'instant-hosted-agent-scale': { archetype: 'subscription_monthly', priceUSD: 1299, enforcement: 'HAGENT_BILLING', declaration: 'EXTERNAL_EXECUTION', cadence: 'agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps' },
  'instant-rag-hosted-starter': { archetype: 'subscription_monthly', priceUSD: 99, enforcement: 'RAGREFRESH_TERM', cadence: 'monthly corpus refresh + eval (RAGREFRESH)', note: 'RAGREFRESH/1.0 landed closing #1483; before it this family was declared FOUNDING_ASSISTED_NO_SCHEDULER.' },
  'instant-rag-hosted-growth': { archetype: 'subscription_monthly', priceUSD: 199, enforcement: 'RAGREFRESH_TERM', cadence: 'weekly corpus refresh + eval (RAGREFRESH)' },
  'instant-rag-hosted-scale': { archetype: 'subscription_monthly', priceUSD: 349, enforcement: 'RAGREFRESH_TERM', cadence: 'daily corpus refresh + eval (RAGREFRESH)' },
  'instant-brand-monitor-starter': { archetype: 'subscription_monthly', priceUSD: 199, enforcement: 'BRANDRUN_TERM', cadence: 'weekly brand-presence checks (BRANDRUN)', note: 'BRANDRUN/1.0 landed via the PROMISE/1.0 PR (WP-146); before it this family was declared FOUNDING_ASSISTED_NO_SCHEDULER.' },
  'instant-brand-monitor-growth': { archetype: 'subscription_monthly', priceUSD: 449, enforcement: 'BRANDRUN_TERM', cadence: 'weekly brand-presence checks (BRANDRUN)' },
  'instant-brand-monitor-scale': { archetype: 'subscription_monthly', priceUSD: 999, enforcement: 'BRANDRUN_TERM', cadence: 'daily brand-presence checks (BRANDRUN)' },
});

/**
 * Annual variants for every subscription_monthly SKU: declared in the
 * registry (archetype, computed price, term parameters) but NOT
 * listed — no catalog row, no checkout path. `monthlyId` points back
 * to the listed SKU the price rule derives from.
 */
const ANNUAL_VARIANTS = Object.freeze(Object.fromEntries(
  Object.entries(SKUS)
    .filter(([, e]) => e.archetype === 'subscription_monthly')
    .map(([id, e]) => [id + '-annual', Object.freeze({
      monthlyId: id,
      archetype: 'subscription_annual',
      priceUSD: e.priceUSD * ANNUAL_PRICE_MULTIPLE,
      ownAnnualPrice: false,
      listed: false,
      enforcement: e.enforcement,
      declaration: e.declaration || null,
      note: 'Declared-but-unlisted annual variant (BILLSEM price rule: 10x monthly, two months free; 365-day term, T-14 renewal invoice, 7-day grace). Checkout creation is a scoped follow-up, never half-listed.',
    })]),
));

function entryFor(id) {
  return SKUS[String(id || '')] || ANNUAL_VARIANTS[String(id || '')] || null;
}

function isSubscription(entry) {
  return !!entry && (entry.archetype === 'subscription_monthly' || entry.archetype === 'subscription_annual');
}

module.exports = {
  PROTOCOL,
  ARCHETYPES,
  TERM_PARAMS,
  ANNUAL_PRICE_MULTIPLE,
  MECHANISMS,
  DECLARATIONS,
  SKUS,
  ANNUAL_VARIANTS,
  entryFor,
  isSubscription,
};
