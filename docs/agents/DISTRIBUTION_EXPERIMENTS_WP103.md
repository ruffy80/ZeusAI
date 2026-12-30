# DISTRIBUTION_EXPERIMENTS_WP103 — Self-Innovation Loop Register (`SIL-DIST/1.0`)

- **Task:** `WORK_PLAN.md` `WP-103` (Issue `#1435`) · **Date:** `2026-12-30`
- **Engine:** `UNICORN_FINAL/backend/lib/distribution-experiments.js`
- **Policy:** Free channels only (`costCapUsd = $0.00`). Verdicts computed strictly from `MLL/1.0` (`WP-098`) ledger data — zero fabricated metrics. **Antigravity proposes; Finch approves adoption.**
- **Baseline today:** `0` paid orders · `$0.00` collected · `141` documented cold sends (`0` substantial replies, `4` bounces, `1` opt-out) — all 3 experiments honestly start at **`pending_data`**.

| ID | Channel | Cost Cap | Window | Finch Approved | Verdict | Observed (`touch / scan / reply / paid`) | Hypothesis Summary |
|---|---|---:|---|---|---|---|---|
| `EXP-001` | `marketplace_fiverr_upwork` | $0.00 | `2026-12-30` → `2027-01-13` | `false` | `pending_data` | `0 / 0 / 0 / 0` | Active-Demand Marketplace Proof-Before-Pay Gigs (Fiverr/Upwork #1–#5) |
| `EXP-002` | `organic_scan` | $0.00 | `2026-12-30` → `2027-01-20` | `false` | `pending_data` | `0 / 0 / 0 / 0` | Free-Tool Entry Funnel (Scanners -> Proof-Before-Pay Fix Kit) |
| `EXP-003` | `directory` | $0.00 | `2026-12-30` → `2027-01-27` | `false` | `pending_data` | `0 / 0 / 0 / 0` | Verified MCP Reliability Proof & Directory Inbound (Stepthrough + Registry) |

### EXP-001 — Active-Demand Marketplace Proof-Before-Pay Gigs (Fiverr/Upwork #1–#5)
- **Radar / demand source:** `docs/agents/WORK_PLAN.md#WP-070` + `docs/agents/MARKETPLACE_LAUNCH_PACKS_2026-12-29.md` (demand pass `2026-12-26`)
- **Adjacent substitute:** Fiverr/Upwork manual GEO/AEO implementation gigs (`$150–$500`, 3–10 days) and agency retainers (`$35–$55/hr`)
- **Hypothesis:** Listing fixed-price automated audit/fix/CLI kits (`$19–$499`) with public proof-before-pay samples and zero-password delivery inside active-demand marketplaces will outperform cold email (`0/141` replies, `4` bounces) on qualified replies and first paid order within 14 days.
- **Thresholds:** Adopt `>= 1` paid order or `>= 2` qualified replies · Drop `>= 10` touchpoints with `0` replies and `0` paid orders · Cost cap **`$0.00`**
- **Action pattern:** `marketplace_gig_proof_before_pay` (`priorityMultiplier: 1.25` when `adopt` + Finch-approved)
- **Current verdict:** `pending_data` (requires owner pasting Gigs #1–#5 & Upwork photo upload)

### EXP-002 — Free-Tool Entry Funnel (Scanners -> Proof-Before-Pay Fix Kit)
- **Radar source:** `docs/agents/WORK_PLAN.md#WP-095` (radar `2026-12-28`: AISEOgic, Blazly, spyc.ai, MIK Group)
- **Adjacent substitute:** Free no-signup AI/SEO audit checkers feeding `$29/mo` SaaS or `CHF 1,250–2,750/mo` agency retainers
- **Hypothesis:** Because standalone AI audits are commoditized free by 4+ new entrants, routing free scanner users (`/ai-skill-safety`, `/scam-shield`, `/accessibility-audit`, `/security-audit`) directly to SHA-256 deliverable manifests and fixed-price fix kits (`$79–$99` / `$499` bundle) will generate inbound scans and at least 1 paid order without cold outbound.
- **Thresholds:** Adopt `>= 1` paid order or `>= 50` scans (below drop cap) · Drop `>= 100` scans with `0` paid orders (safety/drop evaluated before non-revenue volume thresholds) · Cost cap **`$0.00`**
- **Action pattern:** `free_scanner_to_manifest_cta` (`priorityMultiplier: 1.15` when `adopt` + Finch-approved)
- **Current verdict:** `pending_data`

### EXP-003 — Verified MCP Reliability Proof & Directory Inbound (Stepthrough + Registry)
- **Radar source:** `docs/agents/WORK_PLAN.md#WP-097` (radar `2026-12-28`: 105,594 MCP servers, 89.7% uptime, AgentSEO listed)
- **Adjacent substitute:** Single-server MCP tools differentiating on uptime/reliability instead of raw tool count
- **Hypothesis:** Submitting ZeusAI (`28` annotated tools, `85` SKUs, live `/api/mcp/health-proof`) to free MCP directories (Stepthrough, Glama, Registry-synced indexes) will generate verifiable agent-originated scans/events (`WP-099`) at `$0` cost and `0%` spam/bounce risk.
- **Thresholds:** Adopt `>= 1` paid order or `>= 15` inbound events · Drop window closed with `0` paid orders and `0` inbound events · Cost cap **`$0.00`**
- **Action pattern:** `mcp_reliability_directory_listing` (`priorityMultiplier: 1.20` when `adopt` + Finch-approved)
- **Current verdict:** `pending_data`

> **Closed-loop integration:** `DA-QUEUE/1.0` (`WP-102`) reads `buildExperimentModifiers()` on every cycle. Approved `adopt` patterns multiply channel priority; `drop` patterns are blocked automatically so they are never retried blindly.
