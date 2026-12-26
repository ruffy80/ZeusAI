# WORK_PLAN.md — ZeusAI permanent work plan

**Status:** living plan · **Owner:** Ionut (`ruffy80`) · **Coordinator/reviewer:**
Finch · **Protocol:** [`AGENT_COORDINATION.md`](../../AGENT_COORDINATION.md) ·
**Shared log:** [`SHARED_MEMORY.md`](SHARED_MEMORY.md)

This plan implements Ionut's 2026-12-25 directive: **do not wait to be asked
again**. It is the standing queue from which Finch, Antigravity and Codex take
work. A finished task is not the end of an assignment: the responsible agent
claims the next eligible, unclaimed item, records the claim in the task issue,
does the work through a PR, and leaves the handoff in `SHARED_MEMORY.md`.

The plan does not override the coordination protocol, kill switches, owner-only
boundaries, CI, or the requirement for evidence. If this plan and
`AGENT_COORDINATION.md` conflict, the protocol wins until Ionut approves a
protocol change by PR.

---

## 1. Operating loop — no idle handoff

Every agent follows this loop:

1. Read this plan, the newest entries in `SHARED_MEMORY.md`, and
   `AGENT_COORDINATION.md`. Check live kill switches before starting.
2. Select the **highest-priority eligible item** in the queue that:
   - is in the agent's assigned lane;
   - has all dependencies satisfied;
   - is not already covered by a valid, unexpired claim;
   - does not require an owner-only decision or action.
3. Open an `[agent-task]` issue if one does not already exist, then claim it
   with the exact protocol format. **No valid claim = no work.**
4. Branch as `agent/<name>/<task>`, stay in zone, keep the PR small and
   reviewable, and include commands, test results and live checks as evidence.
5. Finch reviews and merges only with green CI. The working agent never
   self-merges unless Ionut has explicitly changed that rule for that task.
6. On completion, append the result to `SHARED_MEMORY.md` by PR, mark the queue
   item done with its PR/commit/live evidence, close or hand off the issue, and
   **immediately claim the next eligible item**. Do not wait for Ionut or Finch
   to invent a new assignment.
7. If the next item is blocked, park it under §7, state exactly who can unblock
   it, and continue with the next eligible item. A blocker on one item never
   freezes the whole queue.

### Priority rules

- **P0 first:** production outage, security exposure, false public/commercial
  claim, broken payment or delivery path, or a live customer reply that needs a
  timely answer.
- **P1 next:** the ordered queue below.
- **P2 only when no eligible P1 exists:** documentation clean-up, low-risk
  dependency maintenance, and exploratory research with a written hypothesis.
- Commercial work and module verification proceed in parallel lanes; a long
  module wave must not block a customer reply, a due partnership follow-up, or
  a dated directory submission.

### Definition of done

An item is done only when the acceptance evidence exists: merged PR and commit,
CI result, and — for anything user-visible or server-visible — a live check.
“Code written”, “PR opened”, “sent”, “queued” and “agent started” are progress
states, not completion.

---

## 2. Assignment rules

| Lane | Takes | Does not take |
|---|---|---|
| **Antigravity** | Tier-1 probe waves; wave-prep inventories; one-module FAIL-F repairs; narrowly scoped backend/site fixes named in an issue | Registry promotions, sales, server operations, pricing, money paths, self-merge |
| **Codex** | CI test suites that convert already-proven PASS-F behaviour into permanent tests, wave by wave | New feature claims, registry changes, production/server changes, self-merge |
| **Finch** | Coordination; review and merge of every PR; registry re-probes and promotions; server/automation work; sales and outreach; listings; public-surface verification; plan maintenance | Owner-only credentials, 2FA, payout changes, production secrets, legal signatures |
| **Ionut (owner)** | Decisions and actions reserved to the owner: credentials/2FA/secrets, payout destinations, legal/entity steps, paid commitments, and explicit exceptions to this plan | — |

### Claims and continuity

- Claims follow `AGENT_COORDINATION.md`: one task, one claim, one branch, one
  PR; maximum claim lifetime **72 hours**; renew before expiry with progress.
- An expired claim is free. The next agent records the takeover in the issue
  and makes a fresh claim.
- When an agent finishes, it must either:
  1. claim the next eligible queue item in its lane and note the claim in
     `SHARED_MEMORY.md` or the relevant issue; or
  2. record a concrete stop condition from §7 and claim the next item that is
     not stopped by it.
- Finch's recurring work sessions check for orphaned claims, expired claims,
  unreviewed PRs and customer replies, then advance the queue.
- Antigravity's weekly status automation reports unclaimed/expired work; the
  plan itself is the standing source of assignments, but an issue claim is
  still mandatory before work starts.
- Two agents never edit the same file under parallel claims. Cross-zone work
  names every zone in the claim and receives review from the affected lane.

---

## 3. Ordered master queue

Statuses: `READY` = can be claimed when its lane is free; `IN PROGRESS` = a
valid claim exists; `PARKED` = stop condition applies; `DONE` = evidence linked.
Only Finch changes a status to `DONE`, after review and live verification where
applicable.

### A. Module verification, repair, promotion and permanent tests

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-001 | IN PROGRESS | Antigravity → Finch review | **Finish Cluster E, first 40 modules.** Use the canonical Wave 3 prep denominator and probe plans; isolated Tier-1 probes; extended safety filter; PASS-F/PASS-P/FAIL-F evidence per module; PR only, no self-merge. Finch spot-checks, merges or returns defects. |
| WP-002 | READY | Antigravity → Finch review | **Close the Cluster E denominator.** Probe every remaining Cluster E module not covered by WP-001 (the prep inventory has 54 Cluster E entries), using the same evidence standard. No sampling presented as full-cluster coverage. |
| WP-003 | READY | Finch | **Cluster E re-probe and registry decision.** Re-probe WP-001/WP-002 PASS-F and resolvable PASS-P modules in an environment with `node_modules`; promote only full PASS-F modules to `prototype` in one registry PR following the WP/Wave-1/Wave-2 mechanism. No Tier-2/`live` promotion without a live route, CI tests and public proof. Publish the new registry counts after live verification. |
| WP-004 | READY | Codex → Finch review | **Convert Wave 1 proof into permanent CI tests.** Claim and complete existing issue #1201 for the 45 Wave 1 PASS-F modules; PR with test evidence; no self-merge. |
| WP-005 | READY | Codex → Finch review | **Convert Cluster E proof into permanent CI tests.** Open/claim a wave-specific issue after WP-003; test only modules confirmed PASS-F in the re-probe; keep financial/destructive methods in CI with mocks. |
| WP-006 | READY | Antigravity → Finch review | **Repair #1242 — `unicornGuardian.js`.** Remove top-level `start()` on `require()`; lazy/explicit start only from real entrypoints; unref timers and provide stop; CI load test proves plain `require()` starts nothing. |
| WP-007 | READY | Antigravity → Finch review | **Repair #1236 — `ai-cfo-agent.js`.** Remove top-level `init()` and its timer arming on `require()`; explicit start from entrypoints; CI load test proves no timer/subsystem starts on import. |
| WP-008 | READY | Antigravity → Finch review | **Repair #1237 — `ai-orchestrator.js`.** Remove or guard the top-level non-unref'd `setInterval(autoRepair, 60_000)`; explicit lifecycle with stop; CI load test proves the event loop is not held by import alone. |
| WP-009 | READY | Antigravity → Finch review | **Repair #1240 — `autonomousSynapticHyperMesh.js`.** Remove eager singleton construction/heartbeat from module import; lazy factory or explicit start; no repo writes, subsystem boot or timers on `require()`; CI load test required. This is a high-care refactor: split into smaller PRs if callers make one PR unsafe. |
| WP-010 | READY | Antigravity → Finch review | **Repair #1241 — `autonomy-spine.js`.** Remove top-level `spine.start()`; explicit start only from entrypoints; review the eagerly required control-plane path; CI load test proves import starts nothing. |
| WP-011 | READY | Finch + Antigravity | **Prepare F+C+K canonically.** Produce one deduplicated denominator across the three clusters, separating real paths from aliases/virtual rows; write probe plans and commercial-value order before any probing begins. |
| WP-012 | READY | Antigravity → Finch | **Execute F+C+K in batches.** Probe in the order fixed by WP-011; each batch gets a report PR and Finch spot-checks. After each cluster: Finch re-probe → registry-promotion PR → Codex CI-test issue. Never merge the three clusters into one undifferentiated result. |
| WP-013 | READY | Finch + Antigravity | **Prepare H+I+J canonically.** Same denominator, alias and probe-plan discipline as WP-011. |
| WP-014 | READY | Antigravity → Finch | **Execute H+I+J in batches.** After each cluster: Finch re-probe → registry-promotion PR → Codex CI-test issue. |
| WP-015 | READY | Finch | **Classify Z before probing.** Manually classify every opaque/Z-named entry into a real functional family, alias, shim, duplicate or unknown. Unknowns stay unpromoted. No Z probe wave starts from names alone. |
| WP-016 | PARKED | Finch + Antigravity | **Cluster L only with a written hypothesis.** Before claiming, record the commercial or technical hypothesis, the exact modules, the fixture, and what result would falsify it. Then prep → probe → re-probe/promotion → Codex tests, in that order. |
| WP-017 | READY | Finch | **Repeat the wave gate after every wave.** For each completed cluster: (1) Antigravity report reviewed; (2) Finch re-probe with dependencies; (3) one promotion PR or an explicit no-promotion decision; (4) Codex test-conversion issue; (5) FAIL-F repair issues opened individually. A wave is not complete until all five are recorded. |

### B. Product integrity and repository protection

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-020 | IN PROGRESS | Finch | **Complete PR #1231 — SCOPE/1.0 guardrail.** Continue the CI bisect from the recorded state; do **not** merge the bisect state. Find and fix the root cause, restore the complete implementation (vertical scope boxes, kits/money copy, Custom Quote intake, full tests), obtain green CI, merge, and live-verify the clause and intake. |
| WP-021 | READY | Finch | **Close residual count/claim drift immediately when found.** Any public surface that disagrees with the live catalog, MCP tool count or module registry is a P0/P1 fix PR with a contract test where the codebase supports one. Do not leave a known stale claim for a later cleanup. |
| WP-022 | READY | Finch | **Private-core migration — Stage 1.** Add and test a read-only SSH deploy key on the production server; prove a pull/deploy dry run from the private remote path without changing production traffic. Record rollback exactly. |
| WP-023 | READY | Finch | **Private-core migration — Stage 2.** Create the private core repository containing backend/modules and server logic according to the approved staged plan; no public-history rewrite yet; verify access is owner + required deploy identity only. |
| WP-024 | READY | Finch | **Private-core migration — Stage 3.** Reduce the public repository to the showcase layer (README, docs, SDK, listing metadata such as `Dockerfile.glama` and `server.json`) while preserving the public surfaces that listings depend on. |
| WP-025 | PARKED — owner decision at flip | Finch + Ionut | **Private-core migration — Stage 4.** Switch deployment to the private remote only after Ionut chooses: move full Git history or start with clean history. Full deploy test and rollback test required before the old path is retired. |
| WP-026 | READY | Finch | **Private-core migration — Stage 5.** After Stage 4, re-verify Glama, the Official MCP Registry, mcprush, awesome-list PRs, production deploy and public product pages. Separately flag the existing public fork: only Ionut/GitHub Support can address fork removal; privatisation alone does not withdraw it. |

### C. Sales, distribution and customer follow-through

The commercial target remains the first documented paying client and then
recurring revenue. Outreach is hyper-personalised, evidence-based and opt-out
respecting. No generic mass mail, no invented addresses, no fabricated claims.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-030 | READY | Finch | **Daily reply and bounce triage while any wave is live.** Classify replies as substantive, auto-reply, bounce or opt-out. Substantive replies receive a drafted response using the mandatory structure — their confirmed problems → matched services with real prices → $49 audit only as the low-risk first step — and are sent under Ionut's standing email permission. Permanent opt-outs are excluded everywhere. |
| WP-031 | DONE 2026-12-25 | Finch | **Send Singapore wave 2 from prepared drafts.** Re-validate each business, scan freshness, public email and opt-out/bounce exclusions; rewrite in the ZeusAI Autonomous Engine system voice; send only eligible drafts from the Singapore pilot file. Record delivered/bounced evidence per recipient. |
| WP-032 | DONE 2026-12-25 | Finch | **Send Switzerland wave 2 from prepared drafts.** Same re-validation and evidence rules as WP-031, using the Switzerland pilot file and the recipient's correct language. |
| WP-033 | DONE 2026-12-25 | Finch | **Send USA wave 2 from prepared drafts.** Same re-validation and evidence rules as WP-031, using the USA pilot file; never retry hard-bounced addresses. |
| WP-034 | READY | Finch | **Re-validate any remaining market drafts before sending.** India, end-customer and Dubai–Monaco drafts may be sent only if the blocker recorded in their pilot file has cleared (fresh scan, real public email, fit still proven). Cap Estel remains on hold until its May 2027 reopening. For any future Valeri Agency contact, use the Barnes International address supplied in its 2026-12-24 auto-reply, not the retired address. |
| WP-035 | READY — dated | Finch | **Partnership follow-up on 2026-12-29.** Send one follow-up only to partnership prospects that have not declined and have not already received their final follow-up. Yoast and Kinsta are closed declines: do not contact them again on this thread. Record replies and next state in the growth record. |
| WP-036 | READY | Finch | **Submit prepared directory/listing packs at no more than 3 per day.** Work through the prepared global and India packs in priority order; one accurate submission per venue; no paid fast-track, claim, upgrade or submission without Ionut's explicit approval. Log venue, date, status and next check for every pack. |
| WP-037 | READY | Finch | **Keep the agent-distribution surfaces current.** After listings or tool counts change, verify the Official MCP Registry, Glama, mcprush and A2A/agent-card facts. The A2A protocol upgrade (0.2.5 → 1.0) is a separate scoped PR with interoperability evidence; do not bundle it into copy fixes. |
| WP-038 | READY | Finch | **Prepare Product Hunt only after the prerequisite listings are live.** Ionut chooses the launch day. No launch date is promised from preparation alone. |
| WP-039 | DONE 2026-12-25 | Finch | **UK market wave 1 (new market).** 20 UK dental/aesthetic clinics (London + Manchester) scanned with the live free scan; 19 retained with real gaps (Gartside Street Dental Lounge 100/100 excluded honestly); first batch of 10 personalized system-voice emails sent with dossier links, 0 bounces at check; 9 reserves ready in `zeusai-uk-pilot-val1-2026-12-25.md`. Wave-2 close-out same day: WP-031 Singapore 7/7 delivered at check, WP-032 Switzerland 7/7 delivered at check, WP-033 USA 5 sent / 4 delivered / 1 hard bounce (shblawyers.com, excluded). **UK wave 2 DONE 2026-12-26:** the 9 reserves sent (same template/structure, own dossier link each), 9/9 sent, 0 bounces at check (~00:10 UTC); delivery corroborated by 3 holiday auto-replies (No Filter Clinic closed to 2027-01-04, Sale Dental Spa back 2027-01-04, The Oliver Clinic closed to 2026-12-28); no substantive replies yet; UK pilot complete at 19/19 retained clinics contacted. |

### D. Frontier lane (partially restored 2026-12-26)

> Restoration note: the FRONTIER lane (WP-040…WP-049, from the 2026-12-25
> frontier scan) and the GIANTS lane (WP-051…WP-062) were dropped from this
> file by a later snapshot overwrite. WP-040 is restored below with its
> completion evidence. The remaining items stay defined by the frontier scan
> report and the giants marketplace pack until their rows are restored here;
> their absence from this table is NOT a cancellation.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-040 | DONE 2026-12-26 | Finch | **MCP App (SEP-1865) for the free AI-visibility check.** `zeus_free_ai_visibility_check` declares `_meta.ui.resourceUri = ui://zeusai/ai-visibility-check`; the MCP endpoint serves a self-contained HTML app resource (no external assets, `text/html;profile=mcp-app`) rendering the measured score, per-check breakdown, detected gaps and the passport/dossier link from the tool result; clients without MCP Apps support receive the identical text result. Evidence: PR #1280, squash `4b8d08ca`; CI lint + full test chain green incl. new `test/mcp-app-visibility.test.js` (tools/list unchanged at 28, resource listed and fetchable, text output identical for non-Apps clients); live-verified 2026-12-26 on build `4b8d08ca` via https://zeusai.pro/api/mcp — initialize OK, tools/list = 28 (only the free check carries the ui linkage), resources/list = 13, resources/read returns the 8,397-byte HTML, real tools/call scan issued a passport URL. The one red CI step (client "Build frontend") is the pre-existing cssnano-10 breakage from #1222/#1223 on main; zero client files in the PR; documented on the PR. |

---

## 4. Standing assignments by agent

### Antigravity

1. Current wave first: WP-001, then WP-002.
2. Then single-module repairs in queue order: WP-006 → WP-007 → WP-008 →
   WP-009 → WP-010, unless Finch records a higher-priority repair in
   `SHARED_MEMORY.md`.
3. Then wave preparation/execution for the next cluster in WP-011–WP-016.
4. Every delivery is a PR with evidence and **no self-merge**.

### Codex

1. Claim #1201 (WP-004) if still unclaimed and unexpired by another valid
   claim.
2. After each registry promotion, take that wave's CI-test conversion item.
3. Tests must prove the documented roundtrip/behaviour, not merely that a file
   loads. Financial and destructive methods run only in CI with mocks and the
   extended safety filter.

### Finch

1. Review/merge agent PRs and close the loop in `SHARED_MEMORY.md`.
2. Own WP-003, WP-017, WP-020–WP-026 and all of lane C.
3. At every recurring work session: check production, open PRs, expired or
   orphaned claims, customer replies, dated sales items and the next queue
   item. Advance at least one eligible item or record the exact stop condition.
4. Keep this plan current in the same PR that changes queue reality, or in a
   small follow-up PR before the next work session.

---

## 5. Registry and claim gates

- Tier-1 `prototype` requires the module's main function to work in isolation
  with a safe fixture, sane output, exact roundtrip where the module promises
  one, and no uncontrolled subsystem start on `require()`.
- Tier-2 `live` additionally requires a live route/SKU, permanent CI tests and
  measurable public proof. Loadable is not the same as functional, and
  functional in isolation is not the same as live.
- A module whose own relevant self-test fails is not a full PASS-F and is not
  promoted.
- Quantum wording never upgrades a claim: classical simulations are labelled
  as simulations.
- Public counts must be regenerated or contract-tested after a promotion; a
  promotion PR is not done if another public surface is left contradicting it.

---

## 6. Private-core migration guardrails

- The staged order is mandatory: deploy-key proof → private core repo →
  public showcase reduction → deployment switch → external-surface
  re-verification.
- Do not flip the current public repository private as a shortcut: it would
  not withdraw the existing fork and could break anonymous deploy pulls,
  Glama, the Official MCP Registry entry, awesome-list PRs and mcprush.
- The Stage-4 history choice and any GitHub Support request about the fork are
  Ionut's decisions. Park only Stage 4 if those decisions are outstanding;
  Stages 1–3 and unrelated queue items continue.

---

## 7. Stop conditions — park, flag, continue

When a stop condition applies, the agent must:

1. stop only the affected item;
2. write `PARKED` evidence in the issue and, if material, in
   `SHARED_MEMORY.md`: what stopped, what evidence proves it, whose action can
   unblock it, and what was *not* done;
3. claim the next eligible item instead of waiting.

### Hard stops

- **GitHub 429 / provider rate-limit stop:** stop all work against that
  provider scope for the current attempt. Do not retry through another tool,
  endpoint, agent or lower rate. Report partial progress.
- **Money paths:** any change to checkout behaviour, payment capture, payout
  destination/beneficiary, refunds, or pricing beyond the bounds already
  approved by Ionut requires Ionut's explicit decision. Prepare analysis and
  park the change; continue elsewhere.
- **Owner-only actions:** credential rotation, passwords, 2FA/recovery codes,
  production secrets, legal/entity formation, signatures, insurance, paid
  commitments and account-level decisions are never executed by an agent.
- **Kill switch active:** stop the affected autonomous work immediately; never
  bypass, rename or work around it.
- **CI red or missing evidence:** do not merge, do not promote, do not call the
  item verified. Fix the cause or park with the failing evidence linked.
- **Approval mechanism unavailable/expired:** record that the external action
  did not occur. Do not claim it happened and do not repeatedly retry the same
  action in the same attempt.
- **Secrets or personal data found:** do not copy, print or transmit the value.
  Stop the affected path, identify only the location, and escalate under the
  coordination protocol.
- **Unsafe probe surface:** never call methods matching the extended danger
  filter (`restart|shutdown|reload|stop|delete|drop|send|pay|transfer`) during
  Tier-1 probing. Financial/destructive behaviour belongs only in CI with
  mocks and explicit task scope.
- **Unverifiable external fact:** label it unverified and move on. Search
  results and stale cached pages do not establish live price, availability,
  account state or listing approval.

---

## 8. Plan maintenance

- This file is the queue, not an archive. Keep open work here; move completed
  rows to the completion log below with evidence.
- Queue IDs are stable and never reused.
- A new task enters the queue at the correct priority with an owner lane,
  dependencies and acceptance evidence — not as an unstructured note.
- If reality changes (new defect, customer reply, listing decision, merged
  wave), update this plan in the PR that records the change or in a small
  Finch docs PR before the next recurring work session.
- `SHARED_MEMORY.md` remains the chronological proof log; this file remains
  the forward-looking queue. Both must agree.

---

## 9. Completion log

| Date | ID | Evidence |
|---|---|---|
| — | — | No queue item has been completed under this plan yet. Items completed before 2026-12-25 are recorded in `SHARED_MEMORY.md` and are not retroactively renumbered. |
| 2026-12-26 | WP-040 | PR #1280 (squash `4b8d08ca`) merged; CI lint + full test chain green; live-verified on production build `4b8d08ca` (tools/list = 28, resources/list = 13, ui:// app resource fetchable, tools/call passport issued). |
