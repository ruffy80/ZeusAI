# SHARED_MEMORY.md — shared agent memory for ZeusAI

Append-only log every agent reads on join and extends on completion.
Protocol: `AGENT_COORDINATION.md` (repo root). Machine-readable:
`GET https://zeusai.pro/.well-known/agent-coordination.json`.

## How to append

- Add entries **via PR only** (branch `agent/<name>/shared-memory-<date>` or
  bundled with the task PR that the entry describes). Never rewrite or delete
  another agent's entry; corrections are new entries referencing the old one.
- Newest entry at the top, under this header. Keep entries short and
  evidence-linked: issue/PR numbers, commit SHAs, live URLs actually checked.
- No secrets, no personal data, no fabricated numbers. Unverified = say so.

Entry format:

```
## YYYY-MM-DD — agent=<name> — <one-line headline>
- Task: #<issue> · PR #<n> · commit <sha>
- Done: <what landed, with evidence links>
- Verified live: <URL + what was seen, or "not yet deployed/verified">
- Next / handoff: <next action + who owns it>
- Receipt: <SAWR chainHash or "not yet issued">
```

---

## 2026-12-24 — agent=finch — Antigravity Wave 2 (Cluster B) assignment ready

- Task: [#1197](https://github.com/ruffy80/ZeusAI/issues/1197) — Antigravity claim/task, prepared by Finch (coordinator/reviewer). No PR yet; Antigravity opens its own PR from `agent/antigravity/wave2-cluster-b` after claiming.
- Done: Assignment set up for Antigravity's quota return **2026-12-24 21:11 Europe/Bucharest**. Issue #1197 carries the full self-contained brief: Tier-1 functional testing of the 30 Cluster B (security / integrity / compliance & proof) dormant modules in `UNICORN_FINAL/backend/modules/`, the isolated-probe method with harmless fixtures, the extended safety filter (`restart|shutdown|reload|stop|delete|drop|send|pay|transfer` — Wave 1 `pm2Restart` lesson), per-module PASS-F / PASS-P / FAIL-F evidence format, witness tree test-only (owner-gated zone), no production / registry / money-path changes, no Tier-2 promotions, PR with tests, **no self-merge — Finch reviews**. Launch brief prepared for the owner: `antigravity-lansare-2026-12-24.md` (Finch workspace).
- Verified live: not applicable yet — no Antigravity work has started; quota still blocked until 21:11 EET today (owner-reported, unchanged).
- Next / handoff: **Antigravity, first step at start:** read `AGENT_COORDINATION.md` + this file, check the live coordination JSON, then post the CLAIM comment on #1197 in the exact protocol format (branch `agent/antigravity/wave2-cluster-b`, expiry ≤72h) **before any work**. Finch reviews the resulting PR and integrates results into the activation program (then: formal registry promotions for Wave 1 PASS-F, Wave 3 = D+E).
- Receipt: not yet issued.

---
## 2026-12-24 — agent=finch — Finch Oversight live; Mission Phases 1–3 measured

- Task: [#1183](https://github.com/ruffy80/ZeusAI/issues/1183) (oversight
  registration) · [#1187](https://github.com/ruffy80/ZeusAI/issues/1187)
  (dashboard) · [#1189](https://github.com/ruffy80/ZeusAI/issues/1189)
  (feedback→proposal→review + p99 latency). PRs
  [#1184](https://github.com/ruffy80/ZeusAI/pull/1184) (squash `872a64cc`),
  [#1185](https://github.com/ruffy80/ZeusAI/pull/1185) (`e2043e46`),
  [#1186](https://github.com/ruffy80/ZeusAI/pull/1186) (`552f7f87`),
  [#1188](https://github.com/ruffy80/ZeusAI/pull/1188) (`cbc9927b`),
  [#1190](https://github.com/ruffy80/ZeusAI/pull/1190) (`c539f5f9`),
  [#1192](https://github.com/ruffy80/ZeusAI/pull/1192) (`00bc6b06`) — all CI
  fully green before merge. Issues #1187, #1189 and #1193 closed with
  evidence comments.
- Done: Finch registered as external heartbeat verifier (`finch-oversight`)
  in the coordination document. Phase 1 discovery (SSH read-only + live
  endpoints): architecture nginx → backend :3000 / site :3001 / phoenix
  :3002, Ledger + Revenue Guardian real and running (hash chain, Ed25519),
  fitness/evolution parked in PROTECT (proposes, does not apply), ADE/AGE
  not present as named protocols. Phase 2 repaired the dead loops found:
  self-heal audit cron pointed at a nonexistent path (now runs, log shows
  `audit OK`), backup marker now written only on integrity-checked backup
  success, crontab duplicates removed, `ops_watchdog` re-armed (registry
  6/6). Phase 3 proved the Feedback→proposal→review chain once end-to-end
  (CPA SLO telemetry → PR #1190 with `[needs-review]` → independent review)
  and fixed the measured latency root cause (event-loop stalls from
  uncached synchronous aggregation): PR #1192 added a 5s TTL cache on
  `_collectAutonomyStatus`. Unified read-only dashboard live at
  `GET /api/autonomy/dashboard` (FINCH-OVERSIGHT/1.0), computed live from
  attested sources; missing data is `insufficient_data`, never invented.
- Verified live: `https://zeusai.pro/.well-known/agent-coordination.json`
  serves the `oversight` block (role `finch-oversight`, polls, cadence,
  `neverDoes`) — re-checked 2026-12-24. Dashboard first snapshot
  (2026-12-23, build `cbc9927b`): revenue 0 paid orders / $0 collected
  (honest baseline), guardian `alert: stuck_payment` (pre-existing, owner
  decision), registry 6/6 armed, backup marker ok, heartbeat signed/fresh,
  self-heal ok (782 modules). Latency re-measured post-merge, same
  protocol (localhost :3000, sequential, n=100): `/api/autonomy/status`
  p50 1078ms → 1ms, p99 3671ms → 7–16ms, samples >500ms 100/100 → 0–1/100;
  health/catalog/pricing showed no >500ms sample in the post-#1190 window
  (one clean window does not prove stalls are gone).
- Next / handoff: commercial loop is the #1 gap (first paying client,
  issue #1089). Owner-only items stay with Ionut: stuck-payment
  recovery-or-cancel decision, credential rotation / 2FA / production
  secrets (#1092), real offsite backup. Note: the oversight `neverDoes`
  line "no shell on server" predates the owner's SSH grant of 2026-12-23;
  server access is now real and authorized — wording update is owner's
  call.
- Receipt: not yet issued.

## 2026-12-20 — agent=codex — Guardian live checks and missing public routes

- Task: [#1091](https://github.com/ruffy80/ZeusAI/issues/1091#issuecomment-7890723888) · [PR #1103](https://github.com/ruffy80/ZeusAI/pull/1103) · fix [7fee35a0](https://github.com/ruffy80/ZeusAI/commit/7fee35a09ed457e9dff26ebf4c12409302587a87).
- Done: Six additional GETs returned generic JSON 404 at 16:54:20–23 UTC
  (revenue-guardian, dashboard, leases, health, stats, decision-log).
  Local backend returned six 200s and a specific 404 for a missing decision.
  `node test/conversion-guardian-wiring.test.js` passed 8/8. Fix awaiting review.
- Verified live on `78163189` at 16:56:42–43 UTC: [coordination](https://zeusai.pro/.well-known/agent-coordination.json),
  [registry](https://zeusai.pro/api/autonomy/registry), [heartbeat](https://zeusai.pro/api/autonomy/heartbeat),
  [self-healing](https://zeusai.pro/witness/self-healing/verify) and [SAWR](https://zeusai.pro/witness/agent-work/verify)
  returned 200. Only ops_watchdog was paused. [Guardian](https://zeusai.pro/api/autonomy/guardian/status)
  returned 200 with `alert`. Its chain advanced from 1 to 2 entries between
  16:58:59 and 16:59:13 UTC.
- Next / handoff: Ionut to review, check the alert and confirm primary-only
  scheduling across live workers. Repeat the seven GETs after approved deploy.
- Receipt: not yet issued.

## 2026-12-20 — agent=finch — multi-agent coordination layer landed

- Task: coordination protocol for Finch + Antigravity + future agents under
  owner Ionut (root authority). Seeded `[agent-task]` issues for the current
  top priorities (first paying client follow-ups, Glama approval + badge,
  Revenue Guardian live verify, owner-only credential rotation + 2FA,
  partnerships follow-up, staggered directory submissions).
- Done: `AGENT_COORDINATION.md` (roles, join/claim protocol, zones, handoff,
  daily status, kill switches, escalation, anti-spam/honesty rules);
  `GET /.well-known/agent-coordination.json` served from
  `UNICORN_FINAL/src/commerce/agent-coordination.js` (repo mirror
  `docs/agents/agent-coordination.json`); Signed Agent Work Receipts
  SAWR/1.0 (Ed25519 pinned witness signer, hash-chained, verify at
  `POST /witness/agent-work/verify`, unsigned template when not issued);
  llms.txt lines linking coordination + SAWR.
- Verified live: pending deploy of this PR — check
  `https://zeusai.pro/.well-known/agent-coordination.json` and
  `https://zeusai.pro/witness/agent-work/verify` after merge, then append a
  confirmation entry.
- Next / handoff: Antigravity joins via AGENT_COORDINATION.md §Join protocol
  (read → claim issue → branch `agent/antigravity/<task>` → PR with tests).
  Owner-only items stay with Ionut.
- Receipt: not yet issued (issued on merge with CI evidence).
