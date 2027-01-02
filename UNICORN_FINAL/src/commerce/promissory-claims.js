'use strict';

/**
 * Promissory Claims Registry — PROMISE/1.0
 *
 * Owner's standing rule (2027-01-01): if a service's copy promises
 * something, the mechanism must really exist and deliver it.
 *
 * This module is the ONE declarative claim -> mechanism registry for
 * the public shelf. Every promissory claim the shelf copy makes —
 * cadence (weekly / daily / monthly), monitoring, alerts, numbered
 * quantities, signed receipts, refund / guarantee language, prepaid
 * term billing, founding-assisted declarations, turnaround — is
 * registered here against the module that delivers it (with the
 * symbol that must exist in that module), or against an explicit
 * declaration when the honest backing is a declared operating mode
 * (founding-assisted), never a hidden gap.
 *
 * test/promissory-claims-contract.test.js scans every shelf row's
 * public copy (title + when + description) with the fixed PATTERNS
 * below and fails when a hit has no registry coverage, when a backing
 * module/symbol is missing, or when the registry names a SKU that is
 * not on the shelf. Patterns are fixed and deterministic — no NLP.
 *
 * An entry may carry status: 'in-flight' ONLY when another landed
 * mechanism is actively being built for that claim; in-flight
 * entries must carry a note and are capped by the contract test so
 * they cannot quietly become permanent.
 */

const PROTOCOL = 'PROMISE/1.0';

// Fixed claim patterns. `guarantee` matches are filtered for
// negation in scanCopy (a "does not guarantee" disclaimer is not a
// promise). The quantity pattern deliberately excludes the MONBILL
// term boilerplate ("30-day term", "7-day grace") — those are the
// term_billing claim, not a deliverable quantity.
const PATTERNS = [
  { id: 'cadence_weekly', re: /\bweekly\b|\bevery week\b/i },
  { id: 'cadence_daily', re: /\bdaily\b|\bevery day\b/i },
  { id: 'cadence_monthly', re: /\bmonthly (cycle|refresh|report|checks|scans|runs|re-audits)\b|\bmonthly founding-assisted refresh\b|\bevery month\b/i },
  { id: 'real_time', re: /\breal[- ]time\b/i },
  { id: 'continuous_247', re: /24\/7/ },
  { id: 'alerts', re: /\balerts?\b/i },
  { id: 'monitoring', re: /\bmonitor(s|ed|ing)?\b/i },
  { id: 'quantity', re: /(\b\d[\d,]*\+?|\b(two|three|four|five|six|seven|eight|twelve|fourteen)\b)[ -]?(?:[\w-]+ ){0,2}(checks?|files?|pages?|posts?|slides?|emails?|names?|engines?|credits?|variants?|domains?|agents?|runs?|weeks?|modules?|kits?|phases?|reports?|queries|topics|competitors?|taglines?|assets?|headlines?|concepts?|words?|steps?|sections?|listings?|products?|gaps?|sites?|days?\b(?! (grace|term)))\b/i },
  { id: 'signed_receipt', re: /\bEd25519-signed\b|\bSigned Proof-of-Fix\b|\bsigned receipt\b|\bsigned, hash-chained\b/i },
  { id: 'signed_credential', re: /\bEd25519 (delivery )?credentials\b|\boffline-verifiable\b/i },
  { id: 'refund_policy', re: /\bfix-or-refund\b|\brefund (guarantee|intent|desk|policy)\b|\bduplicate charges are always refunded\b/i },
  { id: 'guarantee', re: /\bguarantee[ds]?\b/i },
  { id: 'term_billing', re: /\bprepaid 30-day term\b|\brenewal is manual\b|\b7-day grace\b/i },
  { id: 'founding_assisted', re: /\bfounding-assisted\b/i },
  { id: 'turnaround', re: /\bin ~?\d+ min\b|\bimmediately\b|\binstant\b/i },
  { id: 'four_engine', re: /\bfour-engine\b/i },
  { id: 'twelve_check', re: /\b12-check\b/i },
  { id: 'referral_commission', re: /\breferral commission\b|\bearn 20%\b/i },
];

const NEGATION = /\b(does not|do not|never|not a|no)\b/i;

/**
 * Scan one copy text with the fixed patterns. Returns
 * [{claim, match}] — one entry per claim id, first non-negated hit.
 */
function scanCopy(text) {
  const src = String(text || '');
  const hits = [];
  for (const p of PATTERNS) {
    const re = new RegExp(p.re.source, p.re.flags.includes('i') ? 'gi' : 'g');
    let m;
    let found = null;
    while ((m = re.exec(src)) !== null) {
      if (p.id === 'guarantee') {
        const frag = src.slice(Math.max(0, m.index - 120), m.index).split('.').pop();
        if (NEGATION.test(frag)) continue; // a disclaimer is not a promise
      }
      found = m[0];
      break;
    }
    if (found) hits.push({ claim: p.id, match: found });
  }
  return hits;
}

/* Backing shorthands (module paths are relative to UNICORN_FINAL). */
const MONSCHED = { module: 'src/commerce/monitor-scheduler.js', symbol: 'SUPPORTED' };
const MONSCHED_RUN = { module: 'src/commerce/monitor-scheduler.js', symbol: 'runDue' };
const CITRUN = { module: 'src/commerce/citation-runner.js', symbol: 'SUPPORTED' };
const BRANDRUN = { module: 'src/commerce/brand-runner.js', symbol: 'SUPPORTED' };
const RAGREFRESH = { module: 'src/commerce/rag-refresh-runner.js', symbol: 'SUPPORTED' };
const CAPWATCH = { module: 'src/commerce/content-autopilot-service.js', symbol: 'PAGES_PER_CYCLE' };
const CAPWATCH_RUN = { module: 'src/commerce/content-autopilot-service.js', symbol: 'enrollFromReceipt' };
const DFYWATCH = { module: 'src/commerce/dfy-automation.js', symbol: 'CHECK_EVERY_MS' };
const HAGENT = { module: 'src/commerce/hosted-agent-supervisor.js', symbol: 'admissionStatus' };
const XRAY = { module: 'src/site/four-engine-xray.js', symbol: 'computeFourEngineXray' };
const ACME = { module: 'backend/modules/autonomous-client-magnet/index.js', symbol: 'runProofBeforePayTeaser' };
const POF = { module: 'src/commerce/proof-of-fix.js', symbol: 'issueReceipt' };
const DIP = { module: 'src/commerce/delivery-integrity.js', symbol: 'ANCHORS' };
const UAIC = { module: 'src/commerce/uaic.js' };
const FRONTIER = { module: 'src/frontier-engine.js' };
const WITNESS = { module: 'modules/witness/signer.js', symbol: 'appendAuditChain' };
const REFUND_GATE = { module: 'src/commerce/refund-consumption-gate.js' };
const MCP_CREDITS = { module: 'src/commerce/mcp-credits.js', symbol: 'PACKS' };
const ASP = { module: 'backend/modules/autonomous-service-provisioning/index.js', symbol: '23_module_orchestrator_telemetry' };
const SHELF_DELIVERY = { module: 'src/commerce/shelf-delivery.js' };
const TIERS = (symbol) => ({ module: 'src/commerce/money-services.js', symbol });
const FOUNDING_ASSISTED_DECL = {
  declaration: 'founding-assisted operation, declared in the sales copy itself and in the deliverable (operator-reviewed runs until a scheduler owns the service); no autonomous cadence is claimed',
};
const RAG_REFRESH_DECL = {
  declaration: 'founding-assisted operator-run refresh on the enrolled cadence, declared in the sales copy and in the deliverable (money-services ragHostedReport labelling); automation is tracked as RAGREFRESH/1.0 in scoped issue #1483',
};
const RAG_TERM_DECL = {
  declaration: 'prepaid-term copy matches the founding-assisted operating declaration: no scheduler runs for this family, so no run can continue past a paid term; enrollment + term record are issued with the deliverable (money-services monitorEnrollment)',
};

/**
 * Registry entries: { skus: [ids] | 'ALL', claims: {claimId: backing},
 * status?, note? }. A claim hit on a shelf row is covered when some
 * entry lists the SKU (or 'ALL') and the claim id.
 */
const ENTRIES = [
  {
    skus: 'ALL',
    claims: {
      referral_commission: { module: 'src/commerce/referral-engine-real.js', symbol: 'getOrCreateCode' },
    },
    note: 'ARP/1.0 referral terms (20% commission on referred orders, buyer 10% off, manual BTC payouts from the pending ledger) are delivered by referral-engine-real.js: getOrCreateCode mints the stable per-buyer code, recordRedemption/clawbackRedemption keep the ledger. VIRAL-LOOP/1.0 (WP-155) renders these terms on delivery surfaces (FULFIL verdict email, order_receipt / delivery_artifact emails, companion share element, audit share strip) only from that engine\u2019s constants and minted codes.',
  },
  {
    skus: [
      'instant-website-audit', 'instant-ai-fix-pack',
      'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
      'instant-llms-express', 'instant-seo-content-pack',
    ],
    claims: {
      turnaround: { module: 'src/commerce/value-compare.js', symbol: 'buildValueComparison' },
    },
    note: 'VALUE-COMPARE/1.0 (WP-152): the client-visible human-vs-ZeusAI comparison states these SKUs\u2019 production and verification times; every such figure is computed by value-compare.js from named machinery constants (free scan in the same visit, catalog deliveryMinutes, DFYWATCH CHECK_EVERY_MS / WINDOW_MS) and prices are read live from the catalog. Placed before the shelf-wide entry so the SHELF_DELIVERY turnaround backing still wins in claimsFor for shelf copy itself.',
  },
  {
    skus: 'ALL',
    claims: { turnaround: SHELF_DELIVERY },
    note: 'Instant / minutes-scale delivery is the shelf-wide fulfillment pipeline (shelf-delivery + pay-fulfill + fulfillment-engine fan-out).',
  },
  {
    skus: [
      'instant-website-audit-monitor',
      'instant-citation-monitor-starter', 'instant-citation-monitor-growth', 'instant-citation-monitor-scale',
      'instant-content-autopilot', 'instant-hosted-agent-starter',
      'instant-brand-monitor-starter', 'instant-brand-monitor-growth', 'instant-brand-monitor-scale',
    ],
    claims: { term_billing: { module: 'src/commerce/subscription-fit.js', symbol: 'assessSubscriptionFit' } },
    note: 'SUBFIT/1.0 (WP-159): the subscription-fit copy COMPANION/1.0 emits for these SKUs renders its prepaid-term semantics from the BILLSEM/1.0 registry (TERM_PARAMS) at assessment time — never hardcoded in the fit module. The term machines delivering those terms are registered per family in the entries below; this entry covers the fit copy itself, whose mechanism is the assessor named here.',
  },
  {
    skus: ['instant-website-audit-monitor'],
    claims: {
      cadence_weekly: MONSCHED_RUN, alerts: MONSCHED_RUN, monitoring: MONSCHED,
      term_billing: MONSCHED, four_engine: XRAY, twelve_check: ACME,
      signed_receipt: POF, quantity: MONSCHED,
    },
  },
  {
    skus: ['instant-agency-audit-5', 'instant-agency-audit-20', 'instant-agency-audit-50'],
    claims: {
      cadence_weekly: MONSCHED_RUN, alerts: MONSCHED_RUN, monitoring: MONSCHED,
      term_billing: MONSCHED, twelve_check: ACME, signed_receipt: POF, quantity: MONSCHED,
    },
  },
  {
    skus: ['instant-citation-monitor-starter', 'instant-citation-monitor-growth', 'instant-citation-monitor-scale'],
    claims: {
      cadence_weekly: CITRUN, alerts: CITRUN, monitoring: CITRUN, term_billing: CITRUN,
      four_engine: XRAY, signed_receipt: POF, quantity: TIERS('CITATION_TIERS'),
    },
  },
  {
    skus: ['instant-brand-monitor-starter', 'instant-brand-monitor-growth'],
    claims: {
      cadence_weekly: BRANDRUN, alerts: BRANDRUN, monitoring: BRANDRUN,
      term_billing: BRANDRUN, quantity: TIERS('BRAND_MONITOR_TIERS'),
    },
    note: 'BRANDRUN/1.0 (this registry\u2019s companion PR) schedules brand-impersonation variantsFor + checkPresence on the tier cadence.',
  },
  {
    skus: ['instant-brand-monitor-scale'],
    claims: {
      cadence_daily: BRANDRUN, alerts: BRANDRUN, monitoring: BRANDRUN,
      term_billing: BRANDRUN, quantity: TIERS('BRAND_MONITOR_TIERS'),
    },
  },
  {
    skus: ['instant-rag-hosted-starter'],
    claims: {
      cadence_monthly: RAGREFRESH, quantity: TIERS('RAG_HOSTED_TIERS'),
      term_billing: RAGREFRESH,
    },
    note: 'RAGREFRESH/1.0 (#1483) runs content-addressed corpus refreshes + honest groundedness eval on the prepaid MONBILL/1.0 term with COST-CAP/1.0 fail-closed.',
  },
  {
    skus: ['instant-rag-hosted-growth'],
    claims: {
      cadence_weekly: RAGREFRESH, quantity: TIERS('RAG_HOSTED_TIERS'),
      term_billing: RAGREFRESH,
    },
  },
  {
    skus: ['instant-rag-hosted-scale'],
    claims: {
      cadence_daily: RAGREFRESH, quantity: TIERS('RAG_HOSTED_TIERS'),
      term_billing: RAGREFRESH,
    },
  },
  {
    skus: ['instant-hosted-agent-starter', 'instant-hosted-agent-growth', 'instant-hosted-agent-scale'],
    claims: {
      founding_assisted: FOUNDING_ASSISTED_DECL, term_billing: HAGENT,
      quantity: TIERS('HOSTED_AGENT_TIERS'),
    },
  },
  {
    skus: ['instant-content-autopilot'],
    claims: {
      cadence_monthly: CAPWATCH_RUN, quantity: CAPWATCH,
      signed_receipt: POF, term_billing: CAPWATCH_RUN,
    },
  },
  {
    skus: ['instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale'],
    claims: {
      founding_assisted: FOUNDING_ASSISTED_DECL, signed_receipt: POF, quantity: TIERS('DFY_TIERS'),
    },
    note: 'The verification rescan behind the DFY copy is DFYWATCH/1.0 (dfy-automation.js: 3-day checks inside a 45-day window, POF receipts from measured flips).',
  },
  {
    skus: ['instant-website-audit'],
    claims: {
      cadence_weekly: { module: 'src/commerce/monitor-scheduler.js', symbol: 'INCLUDED_WINDOW_MS' },
      monitoring: { module: 'src/commerce/monitor-scheduler.js', symbol: 'INCLUDED_WINDOW_MS' },
      quantity: DIP,
    },
    note: 'The weekly ASPE regression monitor promised with the $49 audit is delivered by MONSCHED\u2019s bounded included window (AUDIT-INCLUDED/1.0, PR #1481): weekly re-scans for 30 days from purchase, diffed against the purchase audit and emailed; it never renews. Continued monitoring is the separate Monitor SKU.',
  },
  {
    skus: [
      'instant-llms-express', 'instant-ai-fix-pack', 'instant-ai-skill-safety-kit',
      'instant-eaa-wcag-fix-kit', 'instant-scam-clone-shield-kit', 'instant-social-media-kit',
      'instant-email-sequence', 'instant-logo-kit', 'instant-pitch-deck',
      'instant-seo-content-pack', 'instant-product-naming', 'instant-resume-makeover',
      'instant-security-pqc-governance-bundle', 'instant-security-program',
      'instant-security-test-brief', 'professional-ai-agent', 'professional-ai-marketing',
      'professional-investor-package',
    ],
    claims: { quantity: DIP },
    note: 'Numbered deliverable contents (files, posts, slides, names, kits) are anchored in the paid file by DIP/1.0 before checkout.',
  },
  {
    skus: ['instant-ai-fix-pack', 'instant-llms-express'],
    claims: { signed_receipt: UAIC },
  },
  {
    skus: ['instant-mcp-credits-starter', 'instant-mcp-credits-growth', 'instant-mcp-credits-scale'],
    claims: { quantity: MCP_CREDITS },
  },
  {
    skus: ['instant-operations-watch'],
    claims: { alerts: DIP, monitoring: DIP, continuous_247: DIP },
    note: 'A deliverable kit (alert rules + runbook for the buyer\u2019s own 24/7 watch); the description claims the kit contents, not a ZeusAI-staffed watch.',
  },
  {
    skus: ['instant-security-program'],
    claims: { continuous_247: DIP },
    note: 'Bundle copy names the included 24/7 Operations Watch kit; backed as that kit\u2019s deliverable contents.',
  },
  {
    skus: ['professional-ai-chatbot'],
    claims: { continuous_247: SHELF_DELIVERY },
    note: 'The 24/7 assistant is the buyer\u2019s own chatbot built from the delivered workspace + widget kit.',
  },
  {
    skus: ['security-os'],
    claims: { alerts: DIP },
    note: 'Alert-correlation APIs are part of the delivered architecture kit spec (vertical-and-pro-kits), anchored by DIP/1.0.',
  },
  {
    skus: ['frontier-aura-feed'],
    claims: { real_time: { module: 'src/frontier-engine.js', symbol: '/api/aura' } },
  },
  {
    skus: ['frontier-receipt-nft'],
    claims: { signed_credential: WITNESS },
  },
  {
    skus: ['frontier-refund-shield'],
    claims: {
      guarantee: REFUND_GATE,
      refund_policy: { module: 'src/frontier-engine.js', symbol: '/refund' },
    },
    note: 'The shield is the signed refund-intent workflow + consumption-proof gate in front of the /refund desk; it is a workflow product, and the site refund policy (fix-or-refund 14 days) is stated in every deliverable.',
  },
  {
    skus: ['ent-engagement-kickoff'],
    claims: { quantity: ASP },
  },
  {
    skus: [
      'instant-ai-fix-pack', 'instant-website-audit', 'instant-llms-express',
      'instant-seo-content-pack', 'instant-eaa-wcag-fix-kit',
      'instant-security-headers-pqc-kit', 'instant-citation-monitor-starter',
      'instant-brand-monitor-starter',
    ],
    claims: {
      proposal_autonomous_framing: { module: 'src/commerce/upwork-hunter.js', symbol: 'buildProposalDraft' },
      proposal_trained_domains: { module: 'src/commerce/upwork-hunter.js', symbol: 'expertiseLineFor' },
      proposal_deep_scan: { module: 'src/commerce/upwork-hunter.js', symbol: 'PROPOSAL_DEEP_SCAN_LINE' },
      proposal_subscription_offer: { module: 'src/commerce/upwork-hunter.js', symbol: 'subscriptionOfferFor' },
      proposal_client_signal_line: { module: 'src/commerce/upwork-hunter.js', symbol: 'PROPOSAL_CLIENT_SIGNAL_LINE' },
      proposal_evidence_ladder: { module: 'src/commerce/upwork-hunter.js', symbol: 'ladderServicesFor' },
      proposal_proof_of_fix: { module: 'src/commerce/upwork-hunter.js', symbol: 'PROPOSAL_PROOF_LINE' },
      proposal_fix_pack_credit: {
        declaration: 'standing commercial rule (council decision 2026-12-30, applied in live Upwork proposals since 2027-01-01): the Fix Pack price is credited in full toward the full audit when the client continues; UPWORK-HUNTER states it only when both SKUs are in the same matched set, priced from the live catalog at draft time',
      },
    },
    note: 'UPWORK-HUNTER/1.0 (WP-154): the Upwork proposal template is sales copy too. Its claims — the autonomous-system framing, the signed Proof-of-Fix line, and the Fix Pack credit — are registered here against the hunter module that generates every draft, so no draft can word a claim this registry does not back. Standing addendum 2027-01-02 (owner directive): every draft also states (a) the specific domains ZeusAI is specially trained in for that job, rendered by expertiseLineFor from the job\'s matched need classes only — never a generic list (proposal_trained_domains) — and (b) the deep-scan line (proposal_deep_scan): the first scan is a deep scan that also hunts for hidden problems the client does not know about, every reported finding measured on the client\'s live site; the line promises the scan behaviour DEEP-SCAN/1.0 (WP-158) implements and never a finding, so a NEEDS_SCAN draft still claims nothing. Extended the same day: the draft presents the full evidence-matched ladder (proposal_evidence_ladder) — entry fix, audit, the fixes for every measured gap class in the scan, the fitting subscription, and the DFY tier when the measured gap set is large — where a service appears only with a measured gap or a stated need behind it; and when SUBFIT-style fit signals fire, the draft names the fitting subscription at its live price on BILLSEM prepaid 30-day terms, framed as prevention (proposal_subscription_offer — SUBFIT offerable fits over a real scan, or the client\'s declared ongoing/brand/citation need, cost-cap-gated families never offered; no signals, no subscription line), closing with the CLIENT-SIGNAL line (proposal_client_signal_line): anything further the checks find is offered as measured, at extra cost. These claim ids are proposal-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
  {
    skus: [
      'instant-ai-fix-pack',
      'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
    ],
    claims: {
      proof_first_pack_exists: { module: 'src/commerce/proof-first.js', symbol: 'buildSealedPack' },
      proof_first_projected_checks: { module: 'src/commerce/proof-first.js', symbol: 'projectedGreenChecksFor' },
      fix_or_refund_gate: { module: 'src/commerce/fulfil-acceptance.js', symbol: 'evaluateAcceptance' },
    },
    note: 'PROOF-FIRST/1.0 (WP-172, owner innovation directive 2027-01-02): for a scanned prospect domain, the Fix Pack\u2019s file-type fixes are pre-built and sealed before payment, and the offer shows only the pack\u2019s SHA-256 fingerprint and its projected checks. proof_first_pack_exists: the pack is rendered by buildSealedPack from the domain\u2019s measured scan findings through the delivery machinery itself (money-services FIX_FILES rendered via dfy-automation extractFileContent + FILE_PATHS \u2014 byte-identical to what buildDeployBundle ships), fingerprinted over the canonical file set, persisted append-only via jsonl-store, and NEVER delivered or content-leaked before payment (the record carries titles, byte counts and hashes only). proof_first_projected_checks: the offer names exactly the checks projectedGreenChecksFor derives \u2014 only the six canonical checks whose pass condition is the presence/content of a delivered file (llms_txt_present, robots_txt_ai_crawlers, sitemap_present, structured_jsonld, security_hsts, security_csp); theme-edit, copy and schema-merge gaps are never in a pack and never projected. fix_or_refund_gate: the guarantee line is emitted only for the DFYWATCH/1.0 enrollment set the FULFIL/1.0 acceptance gate actually judges (the Fix Pack + the DFY Fix tiers); the gate renders its verdict from the post-install dated re-scan (evaluateAcceptance / recordAcceptance over DFYWATCH re-scans), and a fix that does not verify is a deliverable materially not as described under the standing site fix-or-refund policy (14 days, /refund) \u2014 no gate coverage, no guarantee line. These claim ids are offer-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
  {
    skus: [
      'instant-ai-fix-pack', 'instant-website-audit', 'instant-llms-express',
      'instant-seo-content-pack', 'instant-eaa-wcag-fix-kit',
      'instant-security-headers-pqc-kit', 'instant-citation-monitor-starter',
      'instant-brand-monitor-starter',
    ],
    claims: {
      proposal_outcome_fold: { module: 'src/commerce/upwork-hunter.js', symbol: 'markOutcome' },
      proposal_outcome_summary: { module: 'src/commerce/upwork-hunter.js', symbol: 'buildOutcomeSummary' },
    },
    note: 'OUTCOME-FOLD/1.0 (WP-161, atlas F-1): the learning claim behind the per-service engine — proposal outcomes (viewed / replied / interview / hired / declined / expired) are folded back ONLY from platform state a Finch-driven session actually observed in the proposal list or the client thread, never inferred from silence, elapsed time or hope; an outcome for an unknown job dead-letters instead of inventing a record. Each fold emits one MLL/1.0 event per matched service keyed (serviceId, marketplace channel) through the MLL recordEvent surface, and buildOutcomeSummary computes the per-(serviceId, channel) funnel (submitted / viewed / replied / hired + rates) deterministically from those folds — the numbers the WP-098 weekly report re-ranks by in WP-162 are exactly the outcomes that were observed, with real zeros where nothing was. These claim ids are learning-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
  {
    skus: 'ALL',
    claims: {
      service_channel_matrix: { module: 'backend/lib/marketing-learning-ledger.js', symbol: 'buildServiceChannelPlanMatrix' },
      ranked_service_plan: { module: 'backend/lib/marketing-learning-ledger.js', symbol: 'buildRankedServicePlans' },
    },
    note: 'WP-162 (atlas F-2): the per-service engine\u2019s ranking claims — the WP-098 weekly report ranks each service\u2019s channels ONLY from outcomes recorded in the named stores (MLL/1.0 events, WP-161 hunter outcome folds, CLIENT-SIGNAL/1.0 offers sent, PLATFORM-INTAKE/1.0 settlements), each consumed exactly as recorded; a service x channel cell with no store rows renders as no-data, never as a measured-looking zero, and a kill flag is raised only at the council-frozen attempt thresholds (WP-103 register: E1 marketplace 20 proposals, E2 cold email n=50, first-step offers 20) with zero qualified responses and zero orders — the flag demotes the channel inside that service\u2019s plan only and never moves budgets (reallocation stays with WP-100). ARP/1.0 redemptions carry no serviceId and enter only as MLL arp-channel events. These claim ids are learning-scope only; they do not alter any shelf-copy claim for any SKU.',
  },
  {
    skus: ['instant-website-audit', 'instant-ai-fix-pack'],
    claims: {
      gsc_export_diagnosis: { module: 'src/commerce/gsc-diag.js', symbol: 'diagnoseGscExport' },
      gsc_no_live_access: {
        declaration: 'the diagnosis runs only over the Search Console export the client provides (upload/attachment); ZeusAI holds no Google API credentials and has no live access to any client Search Console, and every output states the export date range as its evidence basis',
      },
    },
    note: 'GSC-DIAG/1.0 (WP-156): the deep-audit intake for clients whose problems live in Search Console data the external scan cannot see. The claim is diagnosis FROM the client-provided dated export — period-over-period drops, CTR collapse against the export\u2019s own baseline, coverage classes, canonical/redirect conflicts, sitemap-vs-indexed gaps — never live GSC access, and every finding cites the export rows behind it. These claim ids are diagnosis-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
  {
    skus: [
      'instant-llms-express', 'instant-security-headers-pqc-kit',
      'instant-eaa-wcag-fix-kit', 'instant-ai-skill-safety-kit',
      'instant-dgg-proof-governance-kit', 'instant-seo-content-pack',
      'instant-ai-fix-pack', 'instant-dfy-fix-starter', 'instant-dfy-fix-growth',
      'instant-dfy-fix-scale', 'instant-website-audit-monitor',
      'instant-agency-audit-5', 'instant-agency-audit-20', 'instant-agency-audit-50',
    ],
    claims: {
      signal_new_finding_notice: { module: 'src/commerce/client-signal.js', symbol: 'evaluateClientSignal' },
      signal_matched_services_live_prices: { module: 'src/commerce/client-signal.js', symbol: 'composeSignalEmail' },
      signal_opt_out: { module: 'src/commerce/client-signal.js', symbol: 'recordOptOut' },
    },
    note: 'CLIENT-SIGNAL/1.0 (WP-157): the post-delivery discovery email is client-facing copy too. Its claims — that ZeusAI notifies a client when a re-scan measures a NEW or REAPPEARED gap on the client\u2019s own domain (backed by COMPANION-MEMORY gap history, the source of truth), that the services named in the email are matched to those measured findings at live catalog prices by EVIDENCE-CATALOG selectOffers, and that the unsubscribe link in every signal email stops future notices — are registered here against the client-signal module that generates and sends every such email. These claim ids are signal-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
  {
    skus: [
      'instant-website-audit', 'instant-ai-fix-pack',
      'instant-dfy-fix-starter', 'instant-dfy-fix-growth', 'instant-dfy-fix-scale',
      'instant-llms-express', 'instant-seo-content-pack', 'instant-eaa-wcag-fix-kit',
    ],
    claims: {
      deep_scan_findings: { module: 'src/commerce/evidence-catalog.js', symbol: 'inspectJsonLd' },
      deep_scan_sampling: { module: 'backend/modules/autonomous-client-magnet/index.js', symbol: '_runDeepScan' },
    },
    note: 'DEEP-SCAN/1.0 (WP-158): the first scan\'s deep findings — split/incomplete Product schema and missing BreadcrumbList (inspectJsonLd), llms.txt present but indexing nothing the store sells (inspectLlmsQuality), H1 elements carrying no text (inspectH1Semantics), absent FAQ and empty collection copy (inspectDeepContent), empty-alt main-content images (inspectWcagBasics) and the informational lang/locale note (inspectLangLocale) — are measured by these named detectors over the bounded sitemap sample the magnet\'s _runDeepScan fetches (homepage + <=2 collections + <=2 products + 1 content page), persisted on the audit record and offered only through EVIDENCE-CATALOG selectOffers. No deep finding exists without a sampled page behind it.',
  },
  {
    skus: 'ALL',
    claims: {
      site_locale_resolution: { module: 'src/site/i18n.js', symbol: 'resolveLocale' },
      site_locale_dictionary: { module: 'src/site/i18n.js', symbol: 'createTranslator' },
    },
    note: 'I18N/1.0 (WP-166): the site presents ONE document in the visitor language. The locale is resolved once per request by resolveLocale — explicit choice (?lang= / the shell switcher, stored in the zeus_lang cookie) -> stored preference cookie -> Accept-Language -> English; no geo-IP source exists in this stack and none is used. The resolved locale drives Content-Language, the html lang attribute, og:locale and the shell chrome + homepage dictionary rendered by createTranslator for the nine door languages (en ro es fr de it pt ja ar), with English fallback for any other supported language or missing string. The /lang/:code doors remain the separate hand-written native layer. Catalog, checkout, audit pages and emails are Phase 2 (WP-167/168/169) and make no localized claim yet.',
  },
  {
    skus: 'ALL',
    claims: {
      agent_fit_manifest_accuracy: { module: 'src/commerce/agent-fit-manifest.js', symbol: 'buildAgentFitManifest' },
      agent_fit_self_check: { module: 'src/commerce/agent-fit-manifest.js', symbol: 'qualifyByGaps' },
    },
    note: 'AGENT-FIT/1.0 (WP-170): the machine-readable fit manifest at /.well-known/agent-fit.json claims, per buyable SKU, the measured gap classes the service resolves, a qualification rule an agent can self-check against a free scan, the live price and BILLSEM archetype, the honest delivery mode (assisted SKUs are labelled assisted), and the machine entry points to act. Every value is generated at build time by buildAgentFitManifest from billing-semantics + public-shelf + evidence-catalog + service-client-atlas — no hand-maintained copy — and checkAgentFitParity is the drift guard that fails on a missing entry or a price/archetype disagreement. The self-check (qualifyByGaps) returns only entries whose registered gap classes were measured (or whose registered gap-count threshold was met); the offer-grade subset is cross-checked through the existing EVIDENCE-CATALOG selectOffers, which stays the one offer engine.',
  },
  {
    skus: [
      'instant-ai-fix-pack', 'instant-website-audit', 'instant-llms-express',
      'instant-seo-content-pack', 'instant-eaa-wcag-fix-kit',
      'instant-security-headers-pqc-kit', 'instant-citation-monitor-starter',
      'instant-brand-monitor-starter',
    ],
    claims: {
      direct_outreach_autonomous_choice: { module: 'src/commerce/direct-outreach.js', symbol: 'DIRECT_OUTREACH_FRAMING_LINE' },
      direct_outreach_measured_findings: { module: 'src/commerce/direct-outreach.js', symbol: 'evaluateProspect' },
      direct_outreach_opt_out_honoured: { module: 'src/commerce/direct-outreach.js', symbol: 'recordOutcome' },
    },
    note: 'DIRECT-OUTREACH/1.0 (WP-174, owner decision 2027-01-02): the direct scan-and-offer lane\'s emails are sales copy too, and their three standing claims are registered here against the lane module that generates every one of them. direct_outreach_autonomous_choice: the framing line states ZeusAI is an autonomous system that scanned the recipient\'s site, measured the findings in the email, and chose to write — true by construction, because composeDirectOfferEmail is only reachable through evaluateProspect, which returns ineligible unless a dated audit record for that domain exists with at least one measured gap and a catalog-matched offer; the recipient address is the public contact the business itself publishes (site or directory listing), never an Upwork-sourced lead — every domain with an active Upwork relationship is excluded, so the lane never circumvents a platform relationship. direct_outreach_measured_findings: the email carries the diagnosis only (score, gap classes, measured issue lines); remediation content stays sealed until payment under the PAYDISC discipline — the composer renders finding.issue and never finding.remediation. direct_outreach_opt_out_honoured: the opt-out line promises permanent exclusion, and recordOutcome makes it mechanical — an opt_out (or bounce) outcome lands on the append-only lane ledger, folds into the exclusion join for every later cycle, and is emitted as an MLL/1.0 event keyed by serviceId on the WP-161 outcome path. These claim ids are lane-scope only; they do not alter any shelf-copy claim for these SKUs.',
  },
];

/** claimId -> backing for one SKU (later entries win per claim). */
function claimsFor(sku) {
  const out = {};
  for (const e of ENTRIES) {
    if (e.skus !== 'ALL' && !e.skus.includes(sku)) continue;
    for (const [claim, backing] of Object.entries(e.claims)) {
      out[claim] = { backing, entry: e };
    }
  }
  return out;
}

function registeredSkus() {
  const set = new Set();
  for (const e of ENTRIES) {
    if (e.skus === 'ALL') continue;
    for (const s of e.skus) set.add(s);
  }
  return set;
}

module.exports = { PROTOCOL, PATTERNS, ENTRIES, scanCopy, claimsFor, registeredSkus };
