# BILLSEM/1.0 — Full-Shelf Billing-Semantics Audit (2027-01-01)

Owner directive (2027-01-01): attention to absolutely all current and future
services on the site — nothing runs forever after a single payment; one-time
services follow one-time logic; subscription services follow subscription
logic. This audit is the evidence base for BILLSEM/1.0, the permanent
billing-semantics contract. Every verdict below comes from code, not labels:
the catalogs that compose the public shelf (`instant-catalog.js`,
`enterprise-catalog.js` minus the `real-price.js` contract figures,
`money-catalog.js` shelf rows — the same composition `public-shelf.js`
publishes), the enrollment/scheduler modules, and the fulfillment fan-out in
`src/site/v2/fulfillment-engine.js` (which enrolls paid receipts into
MONSCHED, DFYWATCH, CAPWATCH and CITRUN — and nothing else).

## Archetype census (87 listed SKUs)

| Archetype | Count | Meaning |
|---|---|---|
| one_time | 67 | Pay once, deliver once; no enrollment. Includes DFY/Fix Pack with the bounded 45-day DFYWATCH verification window. |
| per_access | 3 | MCP credit packs: pay per run against a prepaid balance; no balance, no execution (metering layer). |
| subscription_monthly | 17 | Prepaid 30-day terms (MONBILL semantics), at four different honesty levels — see findings. |
| subscription_annual | 0 listed / 17 declared | Annual variants registered declared-but-unlisted at 10x monthly (table at the end). No checkout sells them yet. |

## Findings (the 17 subscription-labelled SKUs are the whole risk surface)

1. **Monitor + Agency bundles (4 SKUs) — OK.** MONSCHED enrollments carry
   MONBILL/1.0 billing: paidThrough, T-7 renewal invoice, 7-day grace,
   paused_unpaid (WP-117, PR #1461, live on main).
2. **Citation Monitor (3) + Content Autopilot (1) — DEFECT on main, fix in
   flight.** On current main, CITRUN `runDue` iterates every `enrolled`
   record with no billing fields at all, and CAPWATCH rolls cycles over
   forever (`cycleIndex += 1`, no term). PR #1474 (WP-117b) lands the
   mirrored MONBILL machine for both; this PR's registry already names
   those mechanisms with `pendingPr: 1474` so the dependency is explicit.
3. **Hosted Agent (3) — PARTIAL, closed in-repo by this PR.** Execution
   sits in the ASPE/runtime path; the only in-repo module (HAGENT) was a
   metering supervisor whose workspace record had no paid-through state
   and whose `recordRun` only accounts runs that already happened (its
   only callers are the module itself and its test — there is no in-repo
   admission point). This PR adds the workspace billing record
   (paidThrough, renewal recording idempotent per orderId, legacy
   backfill), the `admissionStatus()` gate the admission point must
   call, and a `billing_paused_unpaid` owner alert. The external
   admission call site is declared (EXTERNAL_EXECUTION) and tracked in
   the scoped follow-up issue — no machinery was invented for code that
   lives outside this repo.
4. **RAG Hosted (3) + Brand Monitor (3) — DECLARED.** Code search finds
   no scheduler, runner or enrollment for these families anywhere in
   the repo — only catalog rows, deliverable generators and site
   references. The deliverables already label themselves
   founding-assisted ("until the scheduler owns this"). Nothing runs
   forever because nothing runs; the registry records the explicit
   FOUNDING_ASSISTED_NO_SCHEDULER declaration, and any future runner
   must be born on MONBILL semantics (contract-tested the moment it
   registers a mechanism).
5. **MCP Credits (3) — per_access, OK with declaration.** `mcp-credits.js`
   is a real metering ledger: idempotent debits, `insufficient_credits`
   refusal. Gateway enforcement is founding-assisted and the module
   header + deliverables say so (declaration registered).
6. **instant-website-audit ($49, one_time) — LABEL DEFECT, registered.**
   Its description promises a "weekly ASPE regression monitor", but
   MONSCHED's SUPPORTED set excludes it and no other mechanism enrolls
   it: the cadence words are unbacked. Registered as the single
   LABEL_CORRECTION_REQUIRED exception — the contract test pins the
   exception set to exactly this SKU so it cannot silently grow — and
   the copy correction is in the scoped follow-up issue (WP-116 covers
   the same description's de-cannibalization).
7. **Everything else one_time (66 SKUs) — OK.** File/kit/project
   deliveries with no enrollment path. `instant-operations-watch` is a
   buyer-deployed runbook+YAML pack despite the name; DFY and the Fix
   Pack carry DFYWATCH's fixed 45-day verification window, which closes
   with a verdict — bounded by construction, not a subscription.
8. **Deliverable runMode mislabel — FIXED by this PR.** money-services'
   shared `monitorEnrollment()` printed "MONSCHED/1.0" on citation,
   hosted, RAG and brand deliverables. It now derives the label per
   family (CITRUN/1.0, HAGENT/1.0, founding-assisted for RAG/brand).

## The 87-SKU table

| # | SKU | $ | Declared billing | Archetype | What delivers on a cadence (code evidence) | Term enforcement | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | `instant-agency-audit-20` | 299 | monthly | subscription_monthly | weekly re-audit per client domain (MONSCHED) | MONBILL | OK — MONBILL prepaid term live (paid-through, T-7 invoice, grace, paused_unpaid). |
| 2 | `instant-agency-audit-5` | 149 | monthly | subscription_monthly | weekly re-audit per client domain (MONSCHED) | MONBILL | OK — MONBILL prepaid term live (paid-through, T-7 invoice, grace, paused_unpaid). |
| 3 | `instant-agency-audit-50` | 699 | monthly | subscription_monthly | weekly re-audit per client domain (MONSCHED) | MONBILL | OK — MONBILL prepaid term live (paid-through, T-7 invoice, grace, paused_unpaid). |
| 4 | `instant-brand-monitor-growth` | 699 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 5 | `instant-brand-monitor-scale` | 1299 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 6 | `instant-brand-monitor-starter` | 349 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 7 | `instant-citation-monitor-growth` | 149 | monthly | subscription_monthly | scheduled citation-readiness checks (CITRUN) | CITRUN_TERM | **DEFECT on main → fix in flight** — CITRUN ran enrollments forever; mirrored MONBILL machine lands with PR #1474. |
| 8 | `instant-citation-monitor-scale` | 249 | monthly | subscription_monthly | scheduled citation-readiness checks (CITRUN) | CITRUN_TERM | **DEFECT on main → fix in flight** — CITRUN ran enrollments forever; mirrored MONBILL machine lands with PR #1474. |
| 9 | `instant-citation-monitor-starter` | 99 | monthly | subscription_monthly | scheduled citation-readiness checks (CITRUN) | CITRUN_TERM | **DEFECT on main → fix in flight** — CITRUN ran enrollments forever; mirrored MONBILL machine lands with PR #1474. |
| 10 | `instant-content-autopilot` | 99 | monthly | subscription_monthly | monthly page-generation cycle (CAPWATCH) | CAPWATCH_TERM | **DEFECT on main → fix in flight** — cycles rolled over forever; mirrored MONBILL machine lands with PR #1474. |
| 11 | `instant-hosted-agent-growth` | 399 | monthly | subscription_monthly | agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps | HAGENT_BILLING + EXTERNAL_EXECUTION | **PARTIAL → closed in-repo by this PR** — workspace paid-through + admission gate added; the ASPE/runtime admission call site is outside this repo (declaration + follow-up issue). |
| 12 | `instant-hosted-agent-scale` | 1299 | monthly | subscription_monthly | agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps | HAGENT_BILLING + EXTERNAL_EXECUTION | **PARTIAL → closed in-repo by this PR** — workspace paid-through + admission gate added; the ASPE/runtime admission call site is outside this repo (declaration + follow-up issue). |
| 13 | `instant-hosted-agent-starter` | 149 | monthly | subscription_monthly | agent runs executed by the ASPE runtime; metered by HAGENT with monthly run caps | HAGENT_BILLING + EXTERNAL_EXECUTION | **PARTIAL → closed in-repo by this PR** — workspace paid-through + admission gate added; the ASPE/runtime admission call site is outside this repo (declaration + follow-up issue). |
| 14 | `instant-rag-hosted-growth` | 299 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 15 | `instant-rag-hosted-scale` | 499 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 16 | `instant-rag-hosted-starter` | 149 | monthly | subscription_monthly | none — no runner exists | NONE + FOUNDING_ASSISTED_NO_SCHEDULER | **DECLARED** — subscription label but no scheduler exists anywhere in the repo; founding-assisted delivery, nothing enrolls or runs. Any future runner is born on MONBILL semantics. |
| 17 | `instant-website-audit-monitor` | 49 | monthly | subscription_monthly | weekly re-audit + drift report (MONSCHED) | MONBILL | OK — MONBILL prepaid term live (paid-through, T-7 invoice, grace, paused_unpaid). |
| 18 | `instant-mcp-credits-growth` | 149 | — | per_access | per-run debits against the prepaid credit balance (bulk MCP operations) | MCP_CREDITS_LEDGER + GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED | OK WITH DECLARATION — per-run metering + balance refusal in-repo; gateway enforcement founding-assisted, declared on the SKU and in the module. |
| 19 | `instant-mcp-credits-scale` | 499 | — | per_access | per-run debits against the prepaid credit balance (bulk MCP operations) | MCP_CREDITS_LEDGER + GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED | OK WITH DECLARATION — per-run metering + balance refusal in-repo; gateway enforcement founding-assisted, declared on the SKU and in the module. |
| 20 | `instant-mcp-credits-starter` | 49 | — | per_access | per-run debits against the prepaid credit balance (bulk MCP operations) | MCP_CREDITS_LEDGER + GATEWAY_ENFORCEMENT_FOUNDING_ASSISTED | OK WITH DECLARATION — per-run metering + balance refusal in-repo; gateway enforcement founding-assisted, declared on the SKU and in the module. |
| 21 | `agri-os` | 2999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 22 | `biotech-os` | 5499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 23 | `climate-os` | 3999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 24 | `dropship-listing-desk` | 49 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 25 | `edu-os` | 2499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 26 | `energy-os` | 4499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 27 | `ent-engagement-kickoff` | 2500 | one-time | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 28 | `fintech-os` | 4999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 29 | `frontier-aura-feed` | 149 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 30 | `frontier-bandit-transparency` | 179 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 31 | `frontier-carbon-checkout` | 39 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 32 | `frontier-checkout-cascade` | 249 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 33 | `frontier-email-proof` | 79 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 34 | `frontier-gift-capability` | 49 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 35 | `frontier-outcome-pricing` | 399 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 36 | `frontier-receipt-nft` | 299 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 37 | `frontier-refund-shield` | 199 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 38 | `frontier-timelock-discounts` | 99 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 39 | `gaming-os` | 2999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 40 | `govtech-os` | 5999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 41 | `health-os` | 4999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 42 | `hospitality-os` | 2799 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 43 | `instant-ai-fix-pack` | 19 | — | one_time | nothing — single delivery | DFYWATCH_WINDOW | OK — deliver once (FULFIL gate) + bounded 45-day verification window that closes with a verdict. |
| 44 | `instant-ai-skill-safety-kit` | 99 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 45 | `instant-brand-voice` | 129 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 46 | `instant-control-evidence` | 149 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 47 | `instant-dfy-fix-growth` | 599 | — | one_time | nothing — single delivery | DFYWATCH_WINDOW | OK — deliver once (FULFIL gate) + bounded 45-day verification window that closes with a verdict. |
| 48 | `instant-dfy-fix-scale` | 999 | — | one_time | nothing — single delivery | DFYWATCH_WINDOW | OK — deliver once (FULFIL gate) + bounded 45-day verification window that closes with a verdict. |
| 49 | `instant-dfy-fix-starter` | 299 | — | one_time | nothing — single delivery | DFYWATCH_WINDOW | OK — deliver once (FULFIL gate) + bounded 45-day verification window that closes with a verdict. |
| 50 | `instant-dgg-proof-governance-kit` | 299 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 51 | `instant-eaa-wcag-fix-kit` | 79 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 52 | `instant-email-sequence` | 119 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 53 | `instant-endpoint-ledger` | 79 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 54 | `instant-hybrid-pq-attest-kit` | 249 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 55 | `instant-incident-clock` | 69 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 56 | `instant-landing-page` | 499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 57 | `instant-llms-express` | 9 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 58 | `instant-logo-kit` | 99 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 59 | `instant-network-partition` | 129 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 60 | `instant-operations-watch` | 99 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 61 | `instant-pitch-deck` | 499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 62 | `instant-product-naming` | 59 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 63 | `instant-resume-makeover` | 39 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 64 | `instant-scam-clone-shield-kit` | 79 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 65 | `instant-security-headers-pqc-kit` | 99 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 66 | `instant-security-pqc-governance-bundle` | 499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 67 | `instant-security-program` | 349 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 68 | `instant-security-test-brief` | 199 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 69 | `instant-seo-content-pack` | 79 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 70 | `instant-social-media-kit` | 89 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 71 | `instant-website-audit` | 49 | — | one_time | nothing — single delivery | NONE + LABEL_CORRECTION_REQUIRED | **LABEL DEFECT (registered)** — copy promises a weekly regression monitor; no mechanism enrolls this SKU. Correction in the scoped follow-up issue. |
| 72 | `legaltech-os` | 3499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 73 | `logistics-os` | 3999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 74 | `manufacturing-os` | 4499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 75 | `media-os` | 2499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 76 | `mobility-os` | 3499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 77 | `professional-ai-agent` | 2999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 78 | `professional-ai-chatbot` | 1499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 79 | `professional-ai-marketing` | 1799 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 80 | `professional-data-pipeline` | 3499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 81 | `professional-ecommerce-store` | 2499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 82 | `professional-investor-package` | 2299 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 83 | `professional-mobile-app` | 4499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 84 | `professional-saas-mvp` | 1999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 85 | `realestate-os` | 3299 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 86 | `retail-os` | 3499 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |
| 87 | `security-os` | 4999 | — | one_time | nothing — single delivery | NONE | OK — deliver once; no enrollment exists. |

## Annual variants — declared-but-unlisted (follow-up, not sold)

Registered in `billing-semantics.js` under the BILLSEM price rule
(annual = 10x monthly, two months free; 365-day term, T-14 renewal invoice,
7-day grace — the MONBILL machine already accepts these parameters).
Creating the actual annual checkout SKUs in the catalogs is the immediate
follow-up and is deliberately NOT half-done here: no catalog row, no
checkout path, no buy button exists for any of these.

| Annual variant (unlisted) | Monthly SKU | Monthly $ | Annual $ (10x) | Enforcement | Declaration |
|---|---|---|---|---|---|
| `instant-agency-audit-20-annual` | `instant-agency-audit-20` | 299 | 2990 | MONBILL | — |
| `instant-agency-audit-5-annual` | `instant-agency-audit-5` | 149 | 1490 | MONBILL | — |
| `instant-agency-audit-50-annual` | `instant-agency-audit-50` | 699 | 6990 | MONBILL | — |
| `instant-brand-monitor-growth-annual` | `instant-brand-monitor-growth` | 699 | 6990 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-brand-monitor-scale-annual` | `instant-brand-monitor-scale` | 1299 | 12990 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-brand-monitor-starter-annual` | `instant-brand-monitor-starter` | 349 | 3490 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-citation-monitor-growth-annual` | `instant-citation-monitor-growth` | 149 | 1490 | CITRUN_TERM | — |
| `instant-citation-monitor-scale-annual` | `instant-citation-monitor-scale` | 249 | 2490 | CITRUN_TERM | — |
| `instant-citation-monitor-starter-annual` | `instant-citation-monitor-starter` | 99 | 990 | CITRUN_TERM | — |
| `instant-content-autopilot-annual` | `instant-content-autopilot` | 99 | 990 | CAPWATCH_TERM | — |
| `instant-hosted-agent-growth-annual` | `instant-hosted-agent-growth` | 399 | 3990 | HAGENT_BILLING | EXTERNAL_EXECUTION |
| `instant-hosted-agent-scale-annual` | `instant-hosted-agent-scale` | 1299 | 12990 | HAGENT_BILLING | EXTERNAL_EXECUTION |
| `instant-hosted-agent-starter-annual` | `instant-hosted-agent-starter` | 149 | 1490 | HAGENT_BILLING | EXTERNAL_EXECUTION |
| `instant-rag-hosted-growth-annual` | `instant-rag-hosted-growth` | 299 | 2990 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-rag-hosted-scale-annual` | `instant-rag-hosted-scale` | 499 | 4990 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-rag-hosted-starter-annual` | `instant-rag-hosted-starter` | 149 | 1490 | NONE | FOUNDING_ASSISTED_NO_SCHEDULER |
| `instant-website-audit-monitor-annual` | `instant-website-audit-monitor` | 49 | 490 | MONBILL | — |
