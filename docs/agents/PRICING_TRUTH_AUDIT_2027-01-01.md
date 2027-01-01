# PRICING-TRUTH/1.0 — Pricing-Truth Audit (WP-147)

Owner directive 2027-01-01: the price must be right — we must not deceive
ourselves. Method: for every one of the 87 listed SKUs (BILLSEM/1.0
registry, `src/commerce/billing-semantics.js`), the real checkout stack
from `src/site/sovereign-commerce.js` was simulated deterministically:

```
list -> BTC rail -10% -> deepest referral coupon the SKU allows
     (discount_pct clamped to 50% at checkout; skipped entirely when
      the SKU is coupon-stack-blocked)
     -> pricing-floors enforcePayableFloor clamp
     -> seller net after 20% referral commission
```

All figures below come from running that simulation against the actual
`pricing-floors.js` functions — pre-fix on main `44ebd331`, post-fix on
this PR's branch. The permanent guard is
`test/pricing-truth-contract.test.js`.

## 1. Verification of the Finch #1469 margin decisions

| #1469 decision | State on main | Evidence |
|---|---|---|
| `instant-llms-express` floor raised to 80% ($7.20) | **Implemented and effective** | `pricing-floors.js`: `EXACT_FLOOR_PCT['instant-llms-express'] = 80`; simulation: floor $7.20 on the $9 list |
| No coupon stacking on llms-express | **Implemented and effective** | `NO_COUPON_STACK_IDS` + checkout consults `isCouponStackBlocked` by id (`sovereign-commerce.js:1254-1257`); worst case is BTC-only: payable $8.10, net **$6.48** |
| No coupon stacking below $10 net on the $19 Fix Pack | **Implemented and effective** | `MIN_NET_AFTER_REFERRAL_USD['instant-ai-fix-pack'] = 10` + `couponStackFloorFor`; checkout passes `couponStacked` into `enforcePayableFloor`; simulated stacked worst case: payable $12.50, net exactly **$10.00** |
| 80%-floor treatment for any SKU whose delivery can touch LLM/manual work | **Written but NOT effective — fixed in this PR** | The rule existed in `categoryFor`/`isCouponStackBlocked` but only fired when the caller passed `usesLlm`/`manualWork` flags. The shelf declares none (`grep usesLlm|manualWork` in `instant-catalog.js` = 0 hits) and checkout forwards the flags only into the coupon-block call, never into the payable-floor items (`sovereign-commerce.js:1295-1297`). See the self-deception list, items 1–4 |
| Hard per-subscriber variable-cost caps (≤40% of net@floor) on $99/mo-class subscriptions | **Designed, partially landed — runtime gap remains** | `subscriber-cost-guard.js` (COST-CAP/1.0) exists, is fail-closed and tested, and #1485 wired it into the AI routers. But the subscription services themselves never invoke it: `grep checkSubscriberBudget` in `content-autopilot-service.js`, `citation-runner.js`, `hosted-agent-supervisor.js`, `brand-runner.js` = 0 hits. The companion correctly keeps the three gated SKUs closed (`costCapEnforced: false` in `evidence-catalog.js`). Recommendation 2 below |

## 2. The fix in this PR

`pricing-floors.js` gains **SKU_CAPABILITY_FLAGS**, the per-SKU
delivery-capability registry of record, plus `capabilityFor(item)`
(explicit item flags win; the registry fills the gaps). `categoryFor`
and `isCouponStackBlocked` resolve through it, so every consumer of
pricing-floors — checkout payable floor, checkout coupon block,
evidence catalog, quotes — now lands LLM/manual SKUs in the 80%
bucket and blocks their coupon stacking **by SKU id**, with no caller
changes. Flagged: citation ×3, content-autopilot, hosted ×3 (LLM);
RAG ×3 (LLM + operator-run manual); professional ×8 +
ent-engagement-kickoff (human-fulfilled, per the BILLSEM registry's
own notes). One stale pin updated with its reason recorded:
`pricing-floors.test.js` asserted the citation starter's floor at 70 —
pre-#1469 behavior that silently proved the rule never fired; it now
asserts 80. A second, worse pin surfaced in CI on this PR:
`evidence-catalog.test.js` asserted content-autopilot's flag-less
cost cap at the 70% floor ($69.30 / net $55.44 / cap $22.18) while the
COST-CAP suite pinned the same SKU at the 80% LLM floor ($79.20 /
$63.36 / $25.34) — two chained suites held contradictory floors for
one SKU, each green only because the flag path differed. The #1469
rule resolves it at 80%; the evidence-catalog pin now asserts the
80% figures with the contradiction documented in a comment.

## 3. Self-deception list (found → state after this PR)

1. **Citation Monitor ×3 — LLM delivery priced as generic recurring.**
   Pre-fix floor 70% and coupon-stackable. Starter worst-case net
   $55.44/mo. → **Fixed:** 80% floor, stack-blocked; worst-case net
   $71.28. (Runtime cost-cap invocation still open — §1, rec. 2.)
2. **Content Autopilot — same class error.** Pre-fix 70%/stackable →
   **Fixed:** 80%/blocked. Its companion offer gate stays closed by
   design until in-service caps are invoked.
3. **Professional builds ×8 + enterprise kickoff — human fulfillment
   at the 60% default floor.** The most expensive mistake available:
   unbounded human time against a worst-case net of 48% of list
   (AI chatbot $1,499 → $719.52). → **Fixed:** 80% floor,
   stack-blocked; worst-case net 64%+ of list (chatbot → $1,079.28,
   BTC-only stack). Human time is still uncappable by construction —
   the floor is the only protection, which is why it had to be 80%.
4. **Hosted Agent ×3 / RAG ×3 — right floor, open coupon door.**
   Id patterns already gave them the 80% floor, but with no flags
   anywhere, coupon stacking was not blocked. → **Fixed** via the
   registry (stack-blocked by id, bundle lines included, since
   checkout's bundle block also resolves through pricing-floors).
5. **COST-CAP is a designed control, not yet a runtime control** in
   the citation / content-autopilot / brand runtimes; hosted-agent
   admission sits outside the repo (BILLSEM `EXTERNAL_EXECUTION`
   declaration). Not a price defect — the prices and caps are right —
   but nobody should believe the 40% cap currently fires inside those
   services. It does not. Rec. 2.
6. **Verified NOT deceptive:** the two wedges ($9 / $19) — §1;
   Monitor/agency/DFY nets (§4); MCP credit packs (80% bucket via the
   credits id pattern; per-access metering refuses insufficient
   balance, so cost cannot run past the prepaid balance).

## 4. Market sanity (benchmarks from issue #1469, Dec 2026)

- **WCAG/EAA kit $79** vs manual audits €750–€4,900+: huge headroom,
  kept honest as a self-serve CLI kit (honesty note in the evidence
  catalog). No change.
- **Technical SEO:** manual audits €1,500–€5,000 vs our $49 audit /
  $19 Fix Pack / $299 DFY Starter. DFY at $299 is 5–15x under market —
  defensible **only** because DFY delivery is fully automated (FULFIL
  gate; evidence registry marks DFY usesLlm=false, manualWork=false).
  The moment a human hour enters DFY delivery, Starter is below cost.
  No price change; the protection is the standing total-autonomy
  delivery rule, now backed by the 75% agency floor (worst-case net
  $179.40 on Starter).
- **MCP security kit $99** vs human reviews from ~$4,900: wedge,
  static checks only, honesty note in place. No change.
- **Agency white-label:** $149/mo for 5 sites = $29.80/site vs
  $99+/site/mo market; deterministic per-site cost; WP-091's
  ≥$10/site worst-case-net pin holds with margin (actual $17.88).
  No change.
- **Content Autopilot $99/mo** vs Outrank $99/site/mo, Soro $39/mo:
  at market. No change.
- **WP-118 adjacency ($19 / $49 / $49):** the $49 Audit now includes a
  bounded 30-day weekly monitor window (AUDIT-INCLUDED/1.0) while
  Monitor sells the same cadence at $49/term. They remain
  distinguishable — the audit's window is one-shot, non-renewable and
  bundled with diagnosis + fix files; Monitor is the continuing term
  — but the adjacency is real. Judgment call, rec. 4.
- **Annual variants:** registered at exactly 10x monthly,
  declared-but-unlisted (follow-up #1477). No market conflict.

## 5. Recommendations for Finch (judgment calls — NOT implemented)

1. **RAGREFRESH/1.0 (#1483)** should invoke the COST-CAP guard from
   day one; until it ships, RAG stays founding-assisted (declared).
2. **Wire `checkSubscriberBudget` into the citation and
   content-autopilot runtimes** (the guard exists and is tested;
   the services don't call it), then flip `costCapEnforced` in the
   evidence catalog and open the companion gate for those SKUs.
   Pricing is ready for either state after this PR.
3. **Negotiation floor mismatch:** the negotiation engine counters
   ent-engagement-kickoff at a 70% rule (pinned by the H2 test) while
   its checkout floor is now 80%. Below-floor deals still require
   human OTP, so this is governed — align the two numbers or accept
   the difference explicitly.
4. **WP-118 copy differentiation:** sharpen the Audit-vs-Monitor copy
   (diagnosis + bounded window vs continuing protection) rather than
   moving either $49 price; judge by the WP-103 experiment data.
5. **CAPWATCH registry tension:** the content-autopilot service
   header claims deterministic generation while EVIDENCE-CATALOG/1.0
   classifies the SKU as LLM-backed. Pricing treats it as LLM
   (conservative) until the registries are reconciled; if delivery is
   proven zero-LLM, both registries should flip together and the
   companion gate can open.

Boundary note: `backend/modules/dynamic-pricing` (LAUNCH50-class
coupons, 60% clamp) serves non-shelf dynamic services, not the 87
SKUs; it was not audited beyond confirming the boundary.

## 6. Unit economics — all 87 SKUs (post-fix)

Worst case = BTC -10
## 6. Unit economics — all 87 SKUs (post-fix)

Worst case = BTC -10% -> deepest allowed coupon (50% referral-code discount, skipped when stack-blocked) -> floor clamp -> net after 20% referral commission. Cost classes: Zero-LLM deterministic (variable cost ≈ compute/bandwidth), LLM-backed (per-call API cost), Human-fulfilled (human time, uncappable).

| SKU | Archetype | List | Floor (post-fix) | Worst-case payable | Worst-case net | Cost class | COST-CAP state / note |
|---|---|---:|---:|---:|---:|---|---|
| instant-llms-express | one_time | $9 | $7.2 | $8.1 | $6.48 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-ai-fix-pack | one_time | $19 | $11.4 | $12.5 | $10 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-website-audit | one_time | $49 | $39 | $39 | $31.2 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-logo-kit | one_time | $99 | $59.4 | $59.4 | $47.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-pitch-deck | one_time | $499 | $299.4 | $299.4 | $239.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-seo-content-pack | one_time | $79 | $47.4 | $47.4 | $37.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-landing-page | one_time | $499 | $299.4 | $299.4 | $239.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-brand-voice | one_time | $129 | $77.4 | $77.4 | $61.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-social-media-kit | one_time | $89 | $53.4 | $53.4 | $42.72 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-email-sequence | one_time | $119 | $71.4 | $71.4 | $57.12 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-product-naming | one_time | $59 | $35.4 | $35.4 | $28.32 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-resume-makeover | one_time | $39 | $23.4 | $23.4 | $18.72 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-endpoint-ledger | one_time | $79 | $47.4 | $47.4 | $37.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-control-evidence | one_time | $149 | $89.4 | $89.4 | $71.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-network-partition | one_time | $129 | $77.4 | $77.4 | $61.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-security-test-brief | one_time | $199 | $119.4 | $119.4 | $95.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-operations-watch | one_time | $99 | $59.4 | $59.4 | $47.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-incident-clock | one_time | $69 | $41.4 | $41.4 | $33.12 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-security-program | one_time | $349 | $209.4 | $209.4 | $167.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-security-headers-pqc-kit | one_time | $99 | $59.4 | $59.4 | $47.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-hybrid-pq-attest-kit | one_time | $249 | $149.4 | $149.4 | $119.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-dgg-proof-governance-kit | one_time | $299 | $179.4 | $179.4 | $143.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-security-pqc-governance-bundle | one_time | $499 | $299.4 | $299.4 | $239.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-ai-skill-safety-kit | one_time | $99 | $59.4 | $59.4 | $47.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-scam-clone-shield-kit | one_time | $79 | $47.4 | $47.4 | $37.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-eaa-wcag-fix-kit | one_time | $79 | $47.4 | $47.4 | $37.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-dfy-fix-starter | one_time | $299 | $224.25 | $224.25 | $179.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-dfy-fix-growth | one_time | $599 | $449.25 | $449.25 | $359.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-dfy-fix-scale | one_time | $999 | $749.25 | $749.25 | $599.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| professional-saas-mvp | one_time | $1999 | $1599.2 | $1799.1 | $1439.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-ai-agent | one_time | $2999 | $2399.2 | $2699.1 | $2159.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-mobile-app | one_time | $4499 | $3599.2 | $4049.1 | $3239.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-ecommerce-store | one_time | $2499 | $1999.2 | $2249.1 | $1799.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-ai-chatbot | one_time | $1499 | $1199.2 | $1349.1 | $1079.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-data-pipeline | one_time | $3499 | $2799.2 | $3149.1 | $2519.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-ai-marketing | one_time | $1799 | $1439.2 | $1619.1 | $1295.28 | Human-fulfilled | human time only; no automated cap possible |
| professional-investor-package | one_time | $2299 | $1839.2 | $2069.1 | $1655.28 | Human-fulfilled | human time only; no automated cap possible |
| ent-engagement-kickoff | one_time | $2500 | $2000 | $2250 | $1800 | Human-fulfilled | human time only; no automated cap possible |
| frontier-refund-shield | one_time | $199 | $119.4 | $119.4 | $95.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-aura-feed | one_time | $149 | $89.4 | $89.4 | $71.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-outcome-pricing | one_time | $399 | $239.4 | $239.4 | $191.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-checkout-cascade | one_time | $249 | $149.4 | $149.4 | $119.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-timelock-discounts | one_time | $99 | $59.4 | $59.4 | $47.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-receipt-nft | one_time | $299 | $179.4 | $179.4 | $143.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-email-proof | one_time | $79 | $47.4 | $47.4 | $37.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-gift-capability | one_time | $49 | $29.4 | $29.4 | $23.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-bandit-transparency | one_time | $179 | $107.4 | $107.4 | $85.92 | Zero-LLM deterministic | n/a (≈$0 variable) |
| frontier-carbon-checkout | one_time | $39 | $23.4 | $23.4 | $18.72 | Zero-LLM deterministic | n/a (≈$0 variable) |
| fintech-os | one_time | $4999 | $2999.4 | $2999.4 | $2399.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| health-os | one_time | $4999 | $2999.4 | $2999.4 | $2399.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| retail-os | one_time | $3499 | $2099.4 | $2099.4 | $1679.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| logistics-os | one_time | $3999 | $2399.4 | $2399.4 | $1919.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| manufacturing-os | one_time | $4499 | $2699.4 | $2699.4 | $2159.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| energy-os | one_time | $4499 | $2699.4 | $2699.4 | $2159.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| agri-os | one_time | $2999 | $1799.4 | $1799.4 | $1439.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| edu-os | one_time | $2499 | $1499.4 | $1499.4 | $1199.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| govtech-os | one_time | $5999 | $3599.4 | $3599.4 | $2879.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| legaltech-os | one_time | $3499 | $2099.4 | $2099.4 | $1679.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| hospitality-os | one_time | $2799 | $1679.4 | $1679.4 | $1343.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| media-os | one_time | $2499 | $1499.4 | $1499.4 | $1199.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| gaming-os | one_time | $2999 | $1799.4 | $1799.4 | $1439.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| realestate-os | one_time | $3299 | $1979.4 | $1979.4 | $1583.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| mobility-os | one_time | $3499 | $2099.4 | $2099.4 | $1679.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| biotech-os | one_time | $5499 | $3299.4 | $3299.4 | $2639.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| security-os | one_time | $4999 | $2999.4 | $2999.4 | $2399.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| climate-os | one_time | $3999 | $2399.4 | $2399.4 | $1919.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| dropship-listing-desk | one_time | $49 | $29.4 | $29.4 | $23.52 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-mcp-credits-starter | per_access | $49 | $39.2 | $39.2 | $31.36 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-mcp-credits-growth | per_access | $149 | $119.2 | $119.2 | $95.36 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-mcp-credits-scale | per_access | $499 | $399.2 | $399.2 | $319.36 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-website-audit-monitor | subscription_monthly | $49 | $34.3 | $34.3 | $27.44 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-agency-audit-5 | subscription_monthly | $149 | $111.75 | $111.75 | $89.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-agency-audit-20 | subscription_monthly | $299 | $224.25 | $224.25 | $179.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-agency-audit-50 | subscription_monthly | $699 | $524.25 | $524.25 | $419.4 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-citation-monitor-starter | subscription_monthly | $99 | $79.2 | $89.1 | $71.28 | LLM-backed | guard not invoked; probes bounded by tier caps |
| instant-citation-monitor-growth | subscription_monthly | $149 | $119.2 | $134.1 | $107.28 | LLM-backed | guard not invoked; probes bounded by tier caps |
| instant-citation-monitor-scale | subscription_monthly | $249 | $199.2 | $224.1 | $179.28 | LLM-backed | guard not invoked; probes bounded by tier caps |
| instant-content-autopilot | subscription_monthly | $99 | $79.2 | $89.1 | $71.28 | LLM-backed | guard exists, not invoked in service; companion gate closed |
| instant-hosted-agent-starter | subscription_monthly | $149 | $119.2 | $134.1 | $107.28 | LLM-backed | ai-cost-ledger metered + monthly run caps; admission gate external |
| instant-hosted-agent-growth | subscription_monthly | $399 | $319.2 | $359.1 | $287.28 | LLM-backed | ai-cost-ledger metered + monthly run caps; admission gate external |
| instant-hosted-agent-scale | subscription_monthly | $1299 | $1039.2 | $1169.1 | $935.28 | LLM-backed | ai-cost-ledger metered + monthly run caps; admission gate external |
| instant-rag-hosted-starter | subscription_monthly | $149 | $119.2 | $134.1 | $107.28 | LLM + human (operator-run) | no runner (founding-assisted); cap n/a until RAGREFRESH #1483 |
| instant-rag-hosted-growth | subscription_monthly | $299 | $239.2 | $269.1 | $215.28 | LLM + human (operator-run) | no runner (founding-assisted); cap n/a until RAGREFRESH #1483 |
| instant-rag-hosted-scale | subscription_monthly | $499 | $399.2 | $449.1 | $359.28 | LLM + human (operator-run) | no runner (founding-assisted); cap n/a until RAGREFRESH #1483 |
| instant-brand-monitor-starter | subscription_monthly | $349 | $244.3 | $244.3 | $195.44 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-brand-monitor-growth | subscription_monthly | $699 | $489.3 | $489.3 | $391.44 | Zero-LLM deterministic | n/a (≈$0 variable) |
| instant-brand-monitor-scale | subscription_monthly | $1299 | $909.3 | $909.3 | $727.44 | Zero-LLM deterministic | n/a (≈$0 variable) |

---

## Addendum — SUBSCRIPTION-REPRICE/1.0 (WP-151, 2027-01-01)

Owner directive 2027-01-01: every subscription price must be correct
for its service, against (a) what one 30-day term concretely delivers
and costs, and (b) the worldwide market. A per-service benchmark was
run the same day; the verdicts below are Finch's decisions and are
implemented by this addendum's PR. The §6 table above is the pre-reprice
snapshot and is superseded for the 13 repriced SKUs by the table below.

### Benchmark sources (public pricing pages, read Dec 2026 – Jan 2027)

- **AI visibility / citation tracking:** Otterly.ai — Lite $29/mo
  (~16–20 prompts daily), Standard $189, Premium $489, measuring actual
  AI answers across up to 11–12 engines. Peec AI — Starter $95/mo
  (50 prompts, daily, actual answers; ≈$1.90/prompt), Pro $245,
  Advanced $495. Scrunch — Core $250/mo (125 prompts / 15,000
  responses). Profound — enterprise-only since Sep 2026.
- **Hosted RAG / knowledge:** CustomGPT.ai — Standard $99/mo (10
  agents, 1,000 queries/mo, 5,000 docs/agent, RAG API), Premium $499
  (25 agents, 5,000 queries, auto-sync) — a live self-serve product.
- **Domain protection (the true Brand Monitor comparable — NOT social
  listening):** nebty €99/$119/mo per brand, monitoring-only, takedowns
  extra; Have I Been Squatted $199.99/domain/yr Pro and $799.99
  Business *including* takedown requests; PhishEye self-serve from
  $239/mo; managed DRP band $20k–35k/yr *with* takedowns + SOC
  (BrandShield $22,000/yr). Brand24/Awario/Mention are social
  listening — a different product, never a valid benchmark here.
- **Hosted agents:** Chatbase $40/$150/$500 (700 / 4,000 / 15,000
  message credits); Relevance AI Pro $19/mo annual ($29 monthly),
  2,500 Actions org-wide, unlimited agents; Lindy $49.99/user/mo.
- **Content services:** Verblio AI+human $0.06/word + $49.50/mo
  (≈$90 per 1,500-word post), 100% human ≈$240/post; ContentWriters
  $110/post; Compose.ly managed from $700–900/mo.
- **SEO monitoring / retainers:** DIY tools $41–$549/mo; agency
  retainers most commonly $501–$1,000/mo (Ahrefs survey) and include
  fix work, not monitoring alone; agencies resell monitoring at
  $50+/site.

### Verdicts and repricing (monthly terms; annual = exactly 10×, derived in the registry)

| SKU | Old | New | Verdict / basis |
|---|---|---|---|
| instant-rag-hosted-starter | $149 | **$99** | TOO HIGH — no scheduler exists (founding-assisted, operator-run); CustomGPT Standard delivers a live product at $99. **Re-benchmark when RAGREFRESH/1.0 (#1483) lands and is proven.** |
| instant-rag-hosted-growth | $299 | **$199** | TOO HIGH — same basis. Re-benchmark with #1483. |
| instant-rag-hosted-scale | $499 | **$349** | TOO HIGH — same basis; $499 becomes defensible only with query serving comparable to CustomGPT Premium. Re-benchmark with #1483. |
| instant-citation-monitor-starter | $99 | **$59** | TOO HIGH for delivered scope — weekly citation-*readiness* + web presence at $9.90/query vs actual-answer daily measurement at ≈$1.90/prompt (Peec) / ≈$1.45–1.81 (Otterly Lite). |
| instant-citation-monitor-growth | $149 | **$99** | TOO HIGH — same basis ($4.97/query). |
| instant-citation-monitor-scale | $249 | **$179** | TOO HIGH — same basis ($3.32/query). |
| instant-brand-monitor-starter | $349 | **$199** | TOO HIGH — detection + reporting only, no takedowns, vs the $119–$239/mo self-serve DRP band. |
| instant-brand-monitor-growth | $699 | **$449** | TOO HIGH — same basis. |
| instant-brand-monitor-scale | $1299 | **$999** | TOO HIGH without a takedown-assist path; the managed band it sat under includes takedowns + SOC. |
| instant-hosted-agent-starter | $149 | **$99** | TOO HIGH per unit — $1.49/run at the 100-run cap vs Relevance/Chatbase unit prices. Landing decision (Finch): price corrected to $99 AND the Starter cap cut 100 → 70 runs, because at $99 the unchanged cap yielded worst-case net/run $0.71 < the locked WP-091 $1.00/run floor; at 70 runs worst-case net/run is $1.02 ≥ floor, with the floor itself untouched. Growth ($0.40/run) and Scale ($0.26/run) are CORRECT, unchanged. |
| instant-content-autopilot | $99 | **$149** | TOO LOW — 4 pages/cycle = $24.75/page vs ≈$90 (Verblio AI+human) to $110–240/page market; even at half the market's per-page value $99 underpriced it. |
| instant-agency-audit-50 | $699 | **$745** | TOO LOW (judgment) — $13.98/site/mo for a weekly full re-audit vs $50+/site agency resale. $799 was first chosen, but it breaks the WP-091 per-site monotonicity contract ($15.98/site > the 20-tier $14.95/site); $745 ($14.90/site) is the highest round price preserving the volume-discount ladder. Agency 5 ($29.80/site) and 20 ($14.95/site) CORRECT, unchanged. |
| instant-website-audit-monitor | $49 | $49 | CORRECT (evidence-strong) — DIY tool band starts at $41/mo for dashboards alone; $49 buys the done-for-you weekly re-audit + drift report at ≈$0 variable cost. Unchanged. |

### Recomputed unit economics at the new prices (same worst-case model as §6)

Worst case = list → BTC −10% → deepest allowed coupon (skipped when
stack-blocked) → floor clamp → net after 20% referral commission.
COST-CAP = 40% of net@floor, recomputed from `pricing-floors.js` at
the new list prices (caps are computed, never carried).

| SKU | List | Floor | Worst-case payable | Worst-case net | Net@floor | COST-CAP (40% of net@floor) |
|---|---|---|---|---|---|---|
| instant-agency-audit-50 | $745 | $558.75 | $558.75 | $447.00 | $447.00 | n/a (deterministic) |
| instant-citation-monitor-starter | $59 | $47.20 | $53.10 | $42.48 | $37.76 | $15.10 |
| instant-citation-monitor-growth | $99 | $79.20 | $89.10 | $71.28 | $63.36 | $25.34 |
| instant-citation-monitor-scale | $179 | $143.20 | $161.10 | $128.88 | $114.56 | $45.82 |
| instant-content-autopilot | $149 | $119.20 | $134.10 | $107.28 | $95.36 | $38.14 |
| instant-hosted-agent-starter | $99 | $79.20 | $89.10 | $71.28 | $63.36 | $25.34 |
| instant-rag-hosted-starter | $99 | $79.20 | $89.10 | $71.28 | $63.36 | $25.34 (n/a until RAGREFRESH #1483) |
| instant-rag-hosted-growth | $199 | $159.20 | $179.10 | $143.28 | $127.36 | $50.94 (n/a until RAGREFRESH #1483) |
| instant-rag-hosted-scale | $349 | $279.20 | $314.10 | $251.28 | $223.36 | $89.34 (n/a until RAGREFRESH #1483) |
| instant-brand-monitor-starter | $199 | $139.30 | $139.30 | $111.44 | $111.44 | n/a (deterministic) |
| instant-brand-monitor-growth | $449 | $314.30 | $314.30 | $251.44 | $251.44 | n/a (deterministic) |
| instant-brand-monitor-scale | $999 | $699.30 | $699.30 | $559.44 | $559.44 | n/a (deterministic) |

Every repriced SKU's worst-case net stays at or above its floor net;
the pricing-truth contract re-simulates all 87 SKUs at the new prices
and pins the 17 subscription list prices so they cannot drift back
without a new benchmark. Annual variants follow at exactly 10× the
new monthly prices via the registry derivation (e.g. Citation Scale
annual $1,790; Brand Scale annual $9,990) and remain declared-but-unlisted.

Cross-cutting: the annual rule (10× monthly ≈ 16.7% off) stays
market-aligned (Otterly/Peec ≈15% off, Chatbase 20%, CustomGPT 10%) —
no change. The open internal item from §5 stands: the ≤40% cost cap
is still not invoked inside the citation / content-autopilot / brand
runtimes, so their companion gate stays closed; that is a runtime
enforcement gap, not a price gap — the prices and caps above are the
correct ones for the delivered scope.
