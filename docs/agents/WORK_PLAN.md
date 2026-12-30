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
- **Fresh-base rule for shared files (added 2026-12-27, Ionut directive —
  prevention after the #1275/#1298 silent-revert incidents and the
  #1252/#1307 stale-branch conflicts):** any PR that touches
  `docs/agents/WORK_PLAN.md`, `docs/agents/SHARED_MEMORY.md`,
  `AGENT_COORDINATION.md` or `UNICORN_FINAL/package.json` must be branched
  from a `main` no older than 24 hours at push time. If `main` has moved
  since branching, rebuild the change on current `main` (the v2 pattern:
  fresh branch, same change, e.g. #1307 → #1312, #1252 → #1320) instead of
  resolving a stale copy forward. After merge, the author read-back-verifies
  the merged file on `main` (queue rows, memory entries and `test:chain`
  contents intact) before the item is called done. A PR whose copy of a
  shared file would delete queue rows or entries present on current `main`
  is never merged — it is rebuilt.

---

## 3. Ordered master queue

Statuses: `READY` = can be claimed when its lane is free; `IN PROGRESS` = a
valid claim exists; `PARKED` = stop condition applies; `DONE` = evidence linked.
Only Finch changes a status to `DONE`, after review and live verification where
applicable.

### A. Module verification, repair, promotion and permanent tests

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-001 | DONE 2026-12-26 | Antigravity → Finch review | **Finish Cluster E, first 40 modules.** Use the canonical Wave 3 prep denominator and probe plans; isolated Tier-1 probes; extended safety filter; PASS-F/PASS-P/FAIL-F evidence per module; PR only, no self-merge. Finch spot-checks, merges or returns defects. Delivered by PR #1253 (merged 2026-12-25): 28 PASS-F / 9 PASS-P / 3 FAIL-F; Finch review completed via the WP-003 full re-probe (PR #1293). |
| WP-002 | DONE 2026-12-26 | Antigravity → Finch review | **Close the Cluster E denominator.** Probe every remaining Cluster E module not covered by WP-001 (the prep inventory has 54 Cluster E entries), using the same evidence standard. No sampling presented as full-cluster coverage. Delivered by PR #1279 (squash `a555ad08`, merged 2026-12-26 after Finch review + the `test:chain` wiring fix): remainder 14 modules probed (baseline 11 PASS-F / 3 FAIL-F), all 3 FAIL-F repaired in-PR, post-repair 13 PASS-F / 1 PASS-P. |
| WP-003 | DONE 2026-12-26 | Finch | **Cluster E re-probe and registry decision.** Re-probe WP-001/WP-002 PASS-F and resolvable PASS-P modules in an environment with `node_modules`; promote only full PASS-F modules to `prototype` in one registry PR following the WP/Wave-1/Wave-2 mechanism. No Tier-2/`live` promotion without a live route, CI tests and public proof. Publish the new registry counts after live verification. Delivered by PR #1293 (squash `14131101`): Finch re-probe of all 54 modules with `node_modules` — 43 PASS-F / 8 PASS-P / 3 FAIL-F — 40 promoted to `prototype` via `TIER1_EVIDENCE_WAVE3`; FAIL-F repairs opened as #1290/#1291/#1292; counts live-verified on production build `14131101`: live 2 / prototype 127 / dormant 460 / shim 337 / total 926. |
| WP-004 | DONE — CLOSED (issue #1201 closed via PR #1318, merged 2026-12-26) | Codex → Finch review | **Convert Wave 1 proof into permanent CI tests.** Claim and complete existing issue #1201 for the 45 Wave 1 PASS-F modules; PR with test evidence; no self-merge. |
| WP-005 | DONE — CLOSED (issue #1326 closed; CI tests delivered via PR #1348, merged 2026-12-27) | Codex → Finch review | **Convert Cluster E proof into permanent CI tests.** Open/claim a wave-specific issue after WP-003; test only modules confirmed PASS-F in the re-probe; keep financial/destructive methods in CI with mocks. |
| WP-006 | DONE — CLOSED (issue #1242 closed via PR #1320, merged 2026-12-27; Finch status sync 2026-12-30) | Antigravity → Finch review | **Repair #1242 — `unicornGuardian.js`.** Remove top-level `start()` on `require()`; lazy/explicit start only from real entrypoints; unref timers and provide stop; CI load test proves plain `require()` starts nothing. |
| WP-007 | DONE — CLOSED (issue #1236 closed via PR #1308, merged 2026-12-27; Finch status sync 2026-12-30) | Antigravity → Finch review | **Repair #1236 — `ai-cfo-agent.js`.** Remove top-level `init()` and its timer arming on `require()`; explicit start from entrypoints; CI load test proves no timer/subsystem starts on import. |
| WP-008 | DONE — CLOSED (issue #1237 closed via PR #1315, merged 2026-12-27; Finch status sync 2026-12-30) | Antigravity → Finch review | **Repair #1237 — `ai-orchestrator.js`.** Remove or guard the top-level non-unref'd `setInterval(autoRepair, 60_000)`; explicit lifecycle with stop; CI load test proves the event loop is not held by import alone. |
| WP-009 | DONE — CLOSED (issue #1240 closed via PR #1310, merged 2026-12-27; Finch status sync 2026-12-30) | Antigravity → Finch review | **Repair #1240 — `autonomousSynapticHyperMesh.js`.** Remove eager singleton construction/heartbeat from module import; lazy factory or explicit start; no repo writes, subsystem boot or timers on `require()`; CI load test required. This is a high-care refactor: split into smaller PRs if callers make one PR unsafe. |
| WP-010 | DONE — CLOSED (issue #1241 closed via PR #1316, merged 2026-12-27; Finch status sync 2026-12-30) | Antigravity → Finch review | **Repair #1241 — `autonomy-spine.js`.** Remove top-level `spine.start()`; explicit start only from entrypoints; review the eagerly required control-plane path; CI load test proves import starts nothing. |
| WP-011 | READY — prep landed, pending Finch review | Finch + Antigravity | **Prepare F+C+K canonically.** Produce one deduplicated denominator across the three clusters, separating real paths from aliases/virtual rows; write probe plans and commercial-value order before any probing begins. |
| WP-012 | READY — probes landed (#1327), pending Finch re-probe/promotion | Antigravity → Finch | **Execute F+C+K in batches.** Probe in the order fixed by WP-011; each batch gets a report PR and Finch spot-checks. After each cluster: Finch re-probe → registry-promotion PR → Codex CI-test issue. Never merge the three clusters into one undifferentiated result. |
| WP-013 | READY — prep landed (#1375), pending Finch review | Finch + Antigravity | **Prepare H+I+J canonically.** Same denominator, alias and probe-plan discipline as WP-011. |
| WP-014 | READY — probes landed (#1375), pending Finch re-probe/promotion | Antigravity → Finch | **Execute H+I+J in batches.** After each cluster: Finch re-probe → registry-promotion PR → Codex CI-test issue. |
| WP-015 | READY | Finch | **Classify Z before probing.** Manually classify every opaque/Z-named entry into a real functional family, alias, shim, duplicate or unknown. Unknowns stay unpromoted. No Z probe wave starts from names alone. |
| WP-016 | PARKED | Finch + Antigravity | **Cluster L only with a written hypothesis.** Before claiming, record the commercial or technical hypothesis, the exact modules, the fixture, and what result would falsify it. Then prep → probe → re-probe/promotion → Codex tests, in that order. |
| WP-017 | READY | Finch | **Repeat the wave gate after every wave.** For each completed cluster: (1) Antigravity report reviewed; (2) Finch re-probe with dependencies; (3) one promotion PR or an explicit no-promotion decision; (4) Codex test-conversion issue; (5) FAIL-F repair issues opened individually. A wave is not complete until all five are recorded. |

### B. Product integrity and repository protection

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-020 | DONE 2026-12-26 | Finch | **Complete PR #1231 — SCOPE/1.0 guardrail.** Delivered by PR #1231 (merged 2026-12-26T10:33:49Z, head `c6c79caf`): `scope-guardrail.js` + `scope-guardrail.test.js` + enterprise-pipeline/money-catalog wiring. Finch live-verified 2026-12-26: production build `54d6ebb4` healthy and the vertical pages /dubai, /monaco, /india, /global all return 200. |
| WP-021 | DONE — drifts fixed in #1408; live-verified 2026-12-29 by Finch (/services and /openapi-gpt.json show 82 services / 28 MCP tools, zero stale 77/78/27). Standing drift rule stays in force; permanent parity contract test is the Codex WP-021 guard task (branch agent/codex/wire-wave3-and-regression-tests) | Finch | **Close residual count/claim drift immediately when found.** Any public surface that disagrees with the live catalog, MCP tool count or module registry is a P0/P1 fix PR with a contract test where the codebase supports one. Do not leave a known stale claim for a later cleanup. |
| WP-022 | READY | Finch | **Private-core migration — Stage 1.** Add and test a read-only SSH deploy key on the production server; prove a pull/deploy dry run from the private remote path without changing production traffic. Record rollback exactly. |
| WP-023 | READY | Finch | **Private-core migration — Stage 2.** Create the private core repository containing backend/modules and server logic according to the approved staged plan; no public-history rewrite yet; verify access is owner + required deploy identity only. |
| WP-024 | READY | Finch | **Private-core migration — Stage 3.** Reduce the public repository to the showcase layer (README, docs, SDK, listing metadata such as `Dockerfile.glama` and `server.json`) while preserving the public surfaces that listings depend on. |
| WP-025 | PARKED — owner decision at flip | Finch + Ionut | **Private-core migration — Stage 4.** Switch deployment to the private remote only after Ionut chooses: move full Git history or start with clean history. Full deploy test and rollback test required before the old path is retired. |
| WP-026 | READY | Finch | **Private-core migration — Stage 5.** After Stage 4, re-verify Glama, the Official MCP Registry, mcprush, awesome-list PRs, production deploy and public product pages. Separately flag the existing public fork: only Ionut/GitHub Support can address fork removal; privatisation alone does not withdraw it. |
| WP-090 | READY — P2 | Finch | **Trecere unică de accesibilitate + buget de performanță.** Audit de accesibilitate pe paginile comerciale principale (home, produs, checkout, /audit) și praguri de performanță măsurate (aceleași ferestre ca bridge-ul), cu reparații doar pentru defectele găsite, fiecare cu verificare live. O singură trecere, nu program permanent. Acceptance: Raport datat cu defecte găsite/reparate; zero regresii de numărătoare sau de afirmații (porțile WP-021/WP-081 verzi). |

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
| WP-038 | READY — copy-paste kit landed (`MARKETPLACE_LAUNCH_PACKS_2026-12-29.md`), owner picks date | Finch | **Prepare Product Hunt only after the prerequisite listings are live.** Ionut chooses the launch day. No launch date is promised from preparation alone. |
| WP-039 | DONE 2026-12-25 | Finch | **UK market wave 1 (new market).** 20 UK dental/aesthetic clinics (London + Manchester) scanned with the live free scan; 19 retained with real gaps (Gartside Street Dental Lounge 100/100 excluded honestly); first batch of 10 personalized system-voice emails sent with dossier links, 0 bounces at check; 9 reserves ready in `zeusai-uk-pilot-val1-2026-12-25.md`. Wave-2 close-out same day: WP-031 Singapore 7/7 delivered at check, WP-032 Switzerland 7/7 delivered at check, WP-033 USA 5 sent / 4 delivered / 1 hard bounce (shblawyers.com, excluded). **UK wave 2 DONE 2026-12-26:** the 9 reserves sent (same template/structure, own dossier link each), 9/9 sent, 0 bounces at check (~00:10 UTC); delivery corroborated by 3 holiday auto-replies (No Filter Clinic closed to 2027-01-04, Sale Dental Spa back 2027-01-04, The Oliver Clinic closed to 2026-12-28); no substantive replies yet; UK pilot complete at 19/19 retained clinics contacted. |
| WP-050 | READY — recurring | Finch | **Finch-driven Meta social cadence (Facebook Page + Instagram + Threads).** Publish only from verified system outputs: leaderboard changes on zeusai.pro/leaderboards, new directory/registry listings, frontier items actually shipped, and real scan insights (measured counts with dates). System voice: “ZeusAI — Autonomous AI Visibility Engine”; no invented numbers, badges or engagement claims. Cadence per the social content calendar in the goal files; every post logged with its public link. The server viralizer stays OFF (security decision 2026-12-20/24) — this lane is Finch-driven only. First posts published 2026-12-25 (Glama + mcprush claimed, 28 tools; leaderboards live). Page bio still shows stale “87 Autonomous Services / 27 MCP Tools” — the Facebook connector exposes no Page bio edit, so the correction is an owner/manual step in Page settings (target: 77 services / 28 MCP tools). |
| WP-088 | READY — P1 (register landed in `docs/agents/COMMERCIAL_LESSONS_WP088.md`, #1398) | Finch | **Registru de lecții comerciale + protocol de răspuns.** După fiecare val: intrare structurată (variabilă testată, rezultat măsurat, decizie pentru valul următor); consultarea registrului devine criteriu de acceptare pentru orice val nou. Include procedura de răspuns în 24h la primul răspuns substanțial (structură obligatorie, demo pe dosarul clientului, pas următor datat). Acceptance: Registru în `files/` cu intrări pentru toate valurile 2026-12-20→27 (retroactiv, din înregistrări) + o intrare per val nou; procedura de răspuns scrisă și referențiată din WP-030. |
| WP-091 | DONE — repricing live-verified 2026-12-29 by Finch (Agency 50 $699/mo, Hosted Agent $149/$399/$1,299/mo confirmed in the live catalog; PR #1401, deploy success) | Finch | **Aplicarea repricing-ului economic în gardurile aprobate.** Aliniază cele 3 riscuri din auditul economic 2026-12-24 (Agency 50 sub podea, DFY Scale cu scop deschis, Hosted Agent) la podelele și regulile deja aprobate de Ionut. Orice preț în afara limitelor aprobate = decizie owner, parcat separat. Acceptance: PR cu prețurile aliniate + contract-test pe podele; verificare live a paginilor de produs afectate; zero modificări de beneficiari/căi de încasare. |

### D. FRONTIER lane — permanent (added 2026-12-25, Ionut directive: implement anything new immediately, stay one step ahead)

**Standing mechanism — this lane never empties.**

1. **Scan cadence:** Finch runs a frontier scan at least monthly (and whenever a
   major protocol release lands) across: MCP protocol/registry ecosystem, A2A,
   AI-search/GEO citation behaviour, agent commerce (x402/AP2/ACP/UCP),
   MCP/agent directories, and the direct AI-visibility competitors
   (Otterly, Peec, Profound). Scan reports land in the goal files
   (`zeusai-frontier-scan-<date>.md`) with a source and a date per item.
2. **One-cycle rule:** every *verified* new development from a scan becomes a
   queue item in this lane **within one work cycle** of the scan that found it,
   with an owner lane, an effort estimate and acceptance evidence — or an
   explicit no-build decision recorded with its reason (e.g. gated, paused,
   ineligible, demand not real yet). Silence is not a decision.
3. **Honesty gates:** no surface may advertise a protocol version, dialect or
   capability the endpoint does not actually speak (the WP-039 rule); no
   invented standards, scores or demand figures; speculation is labelled
   speculation in the scan and never becomes a public claim.
4. **Priority:** FRONTIER items interleave with lanes A–C by commercial value;
   a FRONTIER item that upgrades the core product (audit/Monitor/MCP) outranks
   a same-size item that only adds a listing. Finch records the ordering call
   in `SHARED_MEMORY.md` when a FRONTIER item jumps the queue.

**Initial items — Frontier Scan #1, 2026-12-25** (full report:
`zeusai-frontier-scan-2026-12-25.md` in the goal files):

| ID | Status | Owner lane | Item |
|---|---|---|---|
| WP-040 | DONE 2026-12-26 | Finch | **MCP App (SEP-1865) for the free AI-visibility check.** `zeus_free_ai_visibility_check` declares `_meta.ui.resourceUri = ui://zeusai/ai-visibility-check`; the MCP endpoint serves a self-contained HTML app resource (no external assets, `text/html;profile=mcp-app`) rendering the measured score, per-check breakdown, detected gaps and the passport/dossier link from the tool result; clients without MCP Apps support receive the identical text result. Evidence: PR #1280, squash `4b8d08ca`; CI lint + full test chain green incl. new `test/mcp-app-visibility.test.js` (tools/list unchanged at 28, resource listed and fetchable, text output identical for non-Apps clients); live-verified 2026-12-26 on build `4b8d08ca` via https://zeusai.pro/api/mcp — initialize OK, tools/list = 28 (only the free check carries the ui linkage), resources/list = 13, resources/read returns the 8,397-byte HTML, real tools/call scan issued a passport URL. The one red CI step (client "Build frontend") is the pre-existing cssnano-10 breakage from #1222/#1223 on main; zero client files in the PR; documented on the PR. |
| WP-041 | READY | Finch | **WebMCP: audit check + zeusai.pro's own tools.** Opera shipped WebMCP support 2026-12-10; Chrome's trial was extended 2026-12-11 with Chrome 162 (~2027-02-02) named as the planned ship version on 2026-12-23; adoption measured at 1/304 business homepages. (a) Add a found/not-found WebMCP check to the audit; (b) register the scan/lead tools on zeusai.pro key pages behind `document.modelContext` feature detection (silent degradation elsewhere; origin-trial token only with Ionut's approval). Labelled pre-standard everywhere. |
| WP-042 | DONE — live-verified 2026-12-29 by Finch (POST /api/tools/agent-visits/parse → 200 on production; shipped in #1402) | Finch | **Agent-visit analytics for Monitor.** Profound shipped Personal Agent Experience on 2026-12-03 and OtterlyAI User Analytics on 2026-12-10: customers now expect to see AI-agent visits to their own site. Extend the existing log-parsing capability into a Monitor report section (known agent crawlers/visitors observed per page; observed facts only, no inflated counts). Acceptance: fixture log → correct report; Monitor copy updated only after it is live. |
| WP-043 | READY — spec-gated | Finch | **Personal Agent Protocol file: audit check first.** Peec AI API v0.49.0 (2026-12-23) added Agent Readiness checks for a Personal Agent Protocol file. Read the primary public spec first; only then define a found/not-found audit check and, if the spec is public and stable enough, publish ZeusAI's own file. No invented file format; if no public spec exists, record that and park. |
| WP-044 | READY | Finch | **GEO corroboration + extractability check group.** December 2026 citation evidence (Jamco study, updated 2026-12-20: third-party lists 34.2%→40.9% of cited sources, vendor pages 52.4%→43.8%; Peec data 2026-12-11: AI Overviews external-link share down to 15.0%) says engines cite corroborated, extractable, fresh pages — per engine, never blended. Add audit checks: per-engine AI-crawler access (OAI-SearchBot, PerplexityBot, …), SSR/answer-block extractability, connected JSON-LD entity, honest freshness signals, third-party corroboration presence (found/not-found only). Follow-on (separate PR): Monitor option for customer-granted read-only Search Console AI-performance data (Google shipped AI clicks in GSC on 2026-12-01 and API/GA access the following week) — no citation-measurement claim until that integration is live. |
| WP-045 | READY — pilot, activation gated | Finch | **x402 v2 dual-schema pilot for ONE premium tool.** Measured market (2026-12-21 analysis): ~$85.5K attributed x402 API revenue in the trailing 30 days across 9,193 services — positioning, not a revenue forecast. Build: x402 v2 payment terms for the deep-audit tool via a public facilitator, BOTH discovery schemas (v2 `extensions.bazaar` + v1 `outputSchema.input` — only ~9% of endpoints carry both, per the 2026-12-24 probe), catalog-price == endpoint-price contract test, human checkout fallback kept, signed receipts reused. Testnet/fixture proof first. **Mainnet activation stays parked until Ionut confirms a settlement destination he has already configured; this item creates no new payout destination.** |
| WP-046 | READY — code landed (agent-task-simulation.js), pending Finch live verify | Finch | **Agent-task simulation check.** Peec AI shipped agent simulation (beta) on 2026-12-17: can an agent complete the money tasks on a customer's site? Add a deterministic scripted probe to the audit — find the price, find the checkout/lead entry, find the contact path — labelled as a scripted simulation, not a live LLM agent. Acceptance: fixture sites with known pass/fail outcomes score correctly. |
| WP-047 | READY | Finch | **Directory verification refresh (supersedes the stale parts of WP-036's targets).** Smithery closed its hosting layer on 2026-10-31 (registry-only, no submission form) and PulseMCP submissions are paused — remove both from active targets; PulseMCP recheck monthly (it will import from the Official Registry). Verify ZeusAI presence on MCP Hunter and MCP.Directory (registry auto-discovery; submit free if absent) and confirm GitHub MCP Registry pickup from the Official Registry entry. Log venue/date/status per surface, same evidence rule as WP-036. |
| WP-048 | READY — JWS signer landed (#1389/#1390), pending Finch live verify | Finch | **A2A trust + agent-commerce watch (monthly).** After WP-039 ships: sign the A2A Agent Card (JWS per the v1.0 spec) using the existing signing infrastructure, and keep the A2A×x402 dialect advertising aligned with what is actually implemented (version-mismatch census, 2026-12-23; x402 issue #4849 opened 2026-12-21). Same monthly recheck covers ACP `/.well-known/acp.json` requirements and UCP merchant eligibility for services — watch only, no build until eligibility is real. |
| WP-049 | READY — dated (protocolVersion negotiation PR #1394 open; baseline unchanged pending live run) | Finch | **MCP 2027-03-30 readiness review.** MCP moved to a fixed two-releases-a-year cadence (announced 2026-11-11); the next revision is targeted 2027-03-30 and the current one (2026-07-28) is stateless (`server/discover`, per-request `_meta` versioning). Before 2027-03-01: inventory what the new revision requires of remote servers, plan ZeusAI's migration with dual-version tolerance, and record the plan here. The endpoint answered protocol 2025-03-26 at the 2026-12-25 check — closing that gap is part of this item's plan. |

### E. Giant-ecosystem entry (added 2026-12-25, Ionut directive: find any route for the giants' ecosystems to use ZeusAI services, act and notify)

Verified map + full application pack: `zeusai-giganti-marketplace-pack-2026-12-25.md` (goal files). Hard fact applied to every item: Ionut operates as an independent, no registered company/CUI/VAT. Statuses below reflect the verified gates, not optimism.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-051 | READY — prepared, submission step blocked via connector | Finch | **Docker MCP Catalog listing (remote server).** Entry files are ready in pack §1 (`servers/zeusai/server.yaml`, `tools.json` = `[]`, `readme.md`). Fork+PR on docker/mcp-registry via the GitHub connector failed 2026-12-25 with 403 "Resource not accessible by integration" — submit via a browser session: fork docker/mcp-registry as ruffy80, add the three files, open the PR, keep CI green. Acceptance: upstream PR open with CI result linked here. |
| WP-052 | READY — owner step | Ionut → Finch | **OpenAI ChatGPT Plugin Directory submission.** Individual identity verification is accepted (no entity required) and is Ionut's step in his OpenAI account; submission at platform.openai.com/plugins in a browser session. Pack §2 has the listing copy (within the verified character limits), the 5 positive + 3 negative test cases, the demo-video script and the domain-challenge step (`/.well-known/openai-apps-challenge`, token issued by the portal during submission). v1 exposes free/read tools only — OpenAI bans selling digital goods inside the plugin; paid stays on zeusai.pro checkout. Acceptance: submission confirmation from the portal. |
| WP-053 | READY — 28/28 annotations landed, pending Finch live verify | Finch | **MCP tool annotation pass.** Add `readOnlyHint` / `destructiveHint` / `openWorldHint` to all 28 tools at https://zeusai.pro/api/mcp, truthfully per tool. Required by the OpenAI plugin review (WP-052) and supports MCP Apps (WP-040). Acceptance: live tools/list shows annotations on 28/28 tools; counts stay 28 tools / 77 services. |
| WP-054 | READY — owner signup + copy pack landed (`MARKETPLACE_LAUNCH_PACKS_2026-12-29.md`) | Ionut → Finch | **AWS Marketplace FREE SaaS listing.** Official seller docs (checked 2026-12-25, pack §3): "Individuals" are an accepted seller type and free products require no tax/VAT/bank data. Ionut's step (browser): AWS account + Individual seller registration in Partner Central. Finch's build: the SaaS registration/fulfillment endpoints AWS requires for SaaS products. Listing copy is ready in pack §3. Acceptance: live AWS Marketplace listing URL. |
| WP-055 | PARKED — gated on Ionut's fiscal/entity decision | Ionut (owner) | **AWS paid listings + AI agents category + APN.** Paid products for EU sellers require VAT registration information (official docs, pack §3); Ionut has none. APN Partner Central registration (flow since 2025-11-30) requires business verification (legal name, country of incorporation, business tax ID) that an unregistered independent cannot complete. Unblocks the moment the entity/VAT decision is taken; pack §3 is submission-ready. |
| WP-056 | PARKED — gated on entity + hosting decision | Ionut (owner) | **Google Cloud Marketplace + Partner Network.** Requires an organization incorporated in a supported region AND the product hosted primarily on Google Cloud (official requirements, pack §4); ZeusAI runs on Hetzner. Listing copy ready in pack §3/§4. |
| WP-057 | PARKED — gated on entity | Ionut (owner) | **Microsoft Marketplace (Azure) + M365/Copilot agents + MAICPP.** Commercial publishing requires a verified Company account; Individual accounts are non-commercial only and cannot be converted (Partner Center docs, pack §5). Do NOT open an Individual account as a stopgap. |
| WP-058 | PARKED — build decision | Finch | **Salesforce AgentExchange (ex-AppExchange).** Needs a built Salesforce solution (managed package or API solution) + security review ($0 for free apps, $999/attempt for paid) + signed PADA distribution agreement (pack §6). Listing copy ready; build only on a written hypothesis per §3 rules. |
| WP-059 | READY — build decision; signup open today | Ionut → Finch | **Shopify App Store.** Partner signup is free and open to solo developers under their own name (browser, Ionut). Listing is gated on building the Shopify app specified in pack §7 (scan-in-admin, no level-2 customer data in v1), the one-time $19 App Store fee (owner payment decision) and identity verification at submission. |
| WP-060 | READY — build decision; signup open today | Ionut → Finch | **Wix App Market.** Dev account free, no listing fee; listing is gated on building the Wix app specified in pack §8 (dashboard-page scan, Wix SDK, Wix Billing for paid plans). Submission is portal-only at dev.wix.com. |
| WP-061 | READY — channels table landed, pending Finch live verify | Finch | **Enterprise-pilot channels table: add the verified marketplace status.** One row per ecosystem with the honest state from the pack (Docker submitted/prepared; OpenAI + AWS-free open via owner browser steps; AWS-paid/APN/Google/Microsoft gated on entity/VAT; Salesforce/Shopify/Wix gated on builds). Acceptance: live /enterprise-pilot shows the rows and every status matches the pack. (The stale "MCP discovery (27 tools)" count on the same page was fixed separately on 2026-12-25.) |
| WP-062 | IN PROGRESS — build done + LIVE-verified 2026-12-25; owner browser steps remain | Finch → Ionut | **ChatGPT Custom GPT (GPT Store) route — the no-identity-verification alternative to WP-052.** A Custom GPT needs no Persona/personal identity check: the builder profile is verified by DOMAIN (zeusai.pro). Build (Finch, claim #1272): minimal OpenAPI 3.1 GPT Actions schema served at https://zeusai.pro/openapi-gpt.json (canonical; the /api/openapi-gpt.json form 404s publicly because nginx proxies /api/* to the backend) covering ONLY free/public endpoints (free scan `POST /api/magnet/instant-audit-teaser`, fix preview `GET /api/magnet/fix-preview`, catalog read `GET /catalog.json`) — the unified /openapi.json is NOT used (it contains checkout/order/payment paths; nothing may be sold inside a GPT). Config pack: goal files `zeusai-gpt-store-pack-2026-12-25.md` (name, description, instructions, starters, Action import + domain-verification steps). Owner steps (Ionut, in his ChatGPT account, ~15 min): create the GPT in the GPT builder, paste the pack config, add the Action by importing the schema URL, verify the builder-profile domain zeusai.pro (DNS TXT or file token OpenAI issues in the flow), publish to the GPT Store. Acceptance: public GPT Store listing URL + a live test conversation where the GPT runs a real free scan through the Action. |

### F. Giant teardown lane — permanent (added 2026-12-26, Ionut directive: continuously analyse what the giants offer and implement services permanently above them, sold and delivered fully automatically)

Teardown pass #1 (2026-12-26): goal files `zeusai-giganti-teardown-2026-12-26.md`. Verified field state: the five platform giants give away their own surface's data free (Google GSC generative-AI report — clicks/CTR since 2026-12-01, API since 2026-12-09; Microsoft Bing AI Performance + Clarity) or sell distribution (OpenAI Plugin Directory, Anthropic Connectors Directory); none sells cross-engine measurement and none sells the fix. The direct competitors sell measurement only: Otterly $29/$189/$489 per mo, Peec $95/$245/$495 (agencies $245/$495/$795), Profound enterprise-only since Sep 2026 (AWS listing $100,000/12 mo; no public price). ZeusAI's structural edges: Ed25519-signed Proof-of-Fix tied to delivery, selling the fix itself, ARP/1.0 agent-referral receipts, public per-scan dossiers/leaderboards, MCP-native self-serve at $49.

**Restoration note (2026-12-26):** PR #1275 was merged from a stale branch and silently dropped §3D, §3E and the WP-050 row from this file (65 lines deleted). This PR restores them verbatim from the pre-#1275 head and re-adds WP-050 to lane C. The A2A dual-stack item that held the WP-039 slot before #1275 (the UK wave took the slot in that merge) is restored below as WP-069 — queue IDs are never reused (§8), and WP-048's "after WP-039" dependency reads as "after WP-069".

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-063 | DONE 2026-12-26 | Finch | **Fix Pack Autopilot — the signed auto-fix loop (teardown #1, rank 1).** On the $19 Fix Pack and DFY Starter ($299) SKUs: scan → KITGEN-generated fix artefacts (llms.txt / robots.txt / JSON-LD / header sets) → install paths (file pack, WordPress/hosted) → automatic re-scan (install signal or scheduled, via DFYWATCH/MONSCHED) → Ed25519 Proof-of-Fix receipt auto-issued with before/after scores. Honest "customer action required" state for fixes that inherently need a human on the customer's server. Shelf delivery label upgrades from founding-assisted to automated only after the loop is live-verified on a real order path. Acceptance: end-to-end fixture order closes with a publicly verifiable receipt and no operator touch. Evidence: PR A #1284 (squash `580497ec` — Fix Pack admitted to DFYWATCH/1.0, bundle + `awaiting_install`), PR B #1295 (squash `31cf663d` — install signal `POST/GET /dfy/installed`, token hashed, live-verified), PR C #1299 (squash `5257b60a`) — the end-to-end acceptance fixture `test/dfy-fixpack-e2e-fixture.test.js` in `test:chain`, CI fully green: real scanner baseline (one gap `structured_jsonld`, 92) persisted → fixture order enrolled with that baseline → bundle installed on a local HTTP fixture site → signal via the real HTTP handler with the real derived token → handler-triggered re-scan measured the flip (100) → real Ed25519 receipt issued, enrollment `verified`, receipt accepted by the public verifier (tampered copy rejected); negative chain: wrong token 401/no transition, signal + unchanged site → no flip, no receipt, never verified. Issue #1283 closed. The shelf-label upgrade stays a separate proposal — the fixture proves the loop on the real code paths, not on a live paid order. |
| WP-064 | READY | Finch | **Monitor+ — first-party AI data inside Monitor (teardown #1, rank 2).** Customer-granted read-only connectors: Google Search Console generative-AI performance (clicks, impressions, CTR, query groups; `generativeAi` API scope live since 2026-12-09) and Bing Webmaster AI Performance (Copilot citations), reported in Monitor next to per-engine readiness facts and fix status, labelled as the customer's own first-party data. Pilot on zeusai.pro's own GSC first. Acceptance: a Monitor report for the pilot property shows real GSC generative-AI figures with source + date, and one customer property connected end-to-end. No citation claim beyond what the first-party data shows. |
| WP-065 | READY | Finch | **Agency Pitch Workspaces (teardown #1, rank 3).** Agencies generate white-label, expiring pitch dossiers from real scans (ZDOS generator; agency branding layer; ZeusAI proof marks intact) with lead capture routed to the agency; conversion path into the existing Agency White-Label Monitor tiers ($149/$299/$499 per mo for 5/20/50 sites). Acceptance: an agency fixture produces a branded pitch link that expires on schedule, captures a lead to the agency, and the paid tier activates automatically on checkout. |
| WP-066 | DONE — live-verified 2026-12-29 by Finch (agent-visit parser live in production; shipped in #1402) | Finch | **Agent Analytics tier on Monitor (teardown #1, rank 4; productises WP-042).** Ship WP-042's agent-visit detector as a Monitor bundle feature: known AI crawlers/agent user-agents, pages read, detectable task signals, via customer snippet or log import; public methodology page; wording is "agent visits observed", never inflated. No standalone SKU (Microsoft Clarity gives a basic version free). Acceptance: methodology page live + Monitor report for one property shows observed agent visits with the raw evidence retained. |
| WP-067 | READY — methodology gate | Finch | **Measured Prompt Panel — citation measurement v1 (teardown #1, rank 5).** Fixed prompt panels per industry (from the customer's category + scan) run on a stated cadence; the dossier and Citation Monitor SKUs ($99/$149/$249 per mo) report visibility, position and cited sources per engine, method labelled per engine (official API vs other allowed route), raw answers stored as evidence. The shelf's "citations: not measured" label is retired per engine only after that engine's route is verified as allowed and reproducible. Hard gate: no consumer-UI scraping of assistants; no published number without a verified route and a cost cap per run. Acceptance: methodology page + one industry panel running with evidence-linked results in a live dossier. |
| WP-068 | READY — recurring | Finch | **Standing giant-teardown cadence.** Repeat the teardown monthly alongside the frontier watch: dated gap-map deltas for Google / OpenAI / Microsoft / Perplexity / Anthropic + Otterly / Peec / Profound, at most five new ranked items per pass into §3F, each with powered-by modules and the missing piece for 100% automatic delivery. Reports land in goal files as `zeusai-giganti-teardown-<date>.md`. No unverified competitor claim is published; third-party figures are labelled as such. **Scope widened 2026-12-26 (root-cause fix after the Soro miss, see SHARED_MEMORY):** the teardown covers not only direct measurement competitors but every ADJACENT category that sells an outcome in our funnel — content autopilots (Soro and peers), AI-content subscriptions, and any tool a prospect might buy INSTEAD of a ZeusAI service. Each pass must explicitly scan the adjacent set and either record dated deltas or state that none were found; a pass that only covers the measurement category is incomplete. |
| WP-069 | READY — A2A v1.0 dual-stack landed (#1388), pending Finch live verify | Finch | **A2A protocol 1.0 dual-stack upgrade (restored; held the WP-039 slot before the #1275 overwrite).** Analysis delivered 2026-12-25 in `docs/agents/a2a-1.0-upgrade-analysis-2026-12-25.md` (issue #1259 closed): live card is 0.2.5 format; `POST /a2a` implements only `message/send`. Plan: dual-stack dispatch first (0.2.5 + 1.0 dialects), then a two-interface card, with scripted interop proof for both dialects before merge. Never advertise a dialect the endpoint does not speak. WP-048 (signed card) depends on this item. Acceptance: interop proof for both dialects + live card check. |

### G. Market-demand lane — permanent (added 2026-12-26, Ionut directive: sell what the market demonstrably pays for, priced under the competition, aimed at named buyers)

Demand pass #1 (2026-12-26): goal files `zeusai-cerere-piata-2026-12-26.md`. Verified paid demand, all public and dated: dedicated trackers sell measurement-only at $29–$295/mo (Otterly from $29, Peec from $95, AthenaHQ Starter $295, Scrunch Core $250; Profound enterprise-only, G2's largest category base at 1,133 reviews); the SEO suites meter AI add-ons at $50–$199/mo (Ahrefs Brand Radar packs from $50, Semrush toolkit $99/mo per domain for 25 prompts, SE Visible from $89, Similarweb AEO from $99–$129); humans on Fiverr/Upwork sell our exact artefact set by hand — GEO/AEO implementation gigs at $150–$500 per site with 3–10 day delivery, an agency program at $1,295/mo, white-label AEO specialists hired at $35–$55/hr with $150 paid trial audits, and Upwork "AI SEO" contracts growing while backlinking declines; Shopify merchants pay $15–$99/mo inside the App Store (Booster 5,447 reviews from $39/mo, SearchPie 2,439 at $39, SEOWILL 1,796 at $29.99), while Shopify has served llms.txt by default since May 2026 — the file is commoditised, the audit/fix/proof is the sellable delta. ZeusAI's fixed cost is under $30/mo, so every price below stays high-margin while sitting under the comparable anchor. WP-063–WP-069 are not duplicated here; WP-070/WP-071 build on WP-063/WP-059/WP-065 as noted.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-070 | READY — Fiverr/Upwork copy-paste packs landed (`MARKETPLACE_LAUNCH_PACKS_2026-12-29.md`), owner posts | Finch | **Freelance-marketplace storefront (demand pass #1, rank 1).** List the existing $49 Instant Audit and $299 DFY Fix Starter on Fiverr (gig) and Upwork (Project Catalog), plus a flat per-client white-label fulfilment offer aimed at agencies hiring AEO/GEO specialists on Upwork ($35–$55/hr budgets; $150 paid-trial norm). Anchors: Fiverr implementation gigs $300–$500 and agency gig $400 / $1,295/mo program — we are under the human band with instant automated delivery instead of 3–10 days. Marketplace order intake wires into the existing lead pipeline (no parallel system); Ionut's offer order applies (their problems → matched services with prices → $49 audit as first step). Acceptance: both listings live with the honest shelf labels, and one marketplace order delivered end-to-end through the standard pipeline. |
| WP-071 | DONE — shipped in #1402 (Shopify profile + snippet + API); Finch flip 2026-12-29 per #1409 handoff | Finch | **Shopify Store AI-Visibility Fix — direct service, no app dependency (demand pass #1, rank 2; feeds WP-059).** Scan any public Shopify store; deliver product-schema/entity/feed fixes + re-scan + signed Proof-of-Fix. Prices: audit $49, Store Fix $149 one-time, Monitor $49/mo — under SearchPie Premium $39/mo + Enterprise $99/mo as a self-administered subscription, and under Fiverr implementation $300–$500, sold as done-for-you. Requires a Shopify-specific check profile (product JSON-LD completeness, llms-full/feed quality — NOT llms.txt presence, which Shopify defaults since May 2026) and a store-owner install path (theme snippet / settings guide). Targeting: Shopify stores in cosmetics/supplements/fashion, US/UK/EU/AE, scanner score <70. Acceptance: check profile live in the scanner + one store fixture closed with a publicly verifiable receipt. |
| WP-072 | READY — table landed (#1397), pending Finch live verify | Finch | **Monitor repositioning — "the $49/mo tracker that also fixes" (demand pass #1, rank 3).** Re-package the shelf and /pricing presentation of Monitor ($49/mo, no price change) against the $89–$99/mo measurement-only entry cluster (SE Visible Basic $89, Semrush toolkit $99 per domain, Similarweb AEO $99–$129, Peec Starter $95): a dated, honest comparison surface (measurement-only vs readiness + fix + signed proof; no per-domain/per-seat metering on ours). Citation claims stay "not measured" until WP-067's gate opens; first-party data joins when WP-064 lands. Acceptance: comparison surface live with every competitor figure carrying its source + check date, and Monitor onboarding offering the fix path from the first report. |
| WP-073 | READY | Finch | **MCP metered subscription + self-serve credit activation (demand pass #1, rank 4).** Add a recurring $99/mo metered agent plan on top of the one-time MCP credit packs ($49/$149/$499), with credit activation automated end-to-end on the existing ledger (today it is founding-assisted). Anchors: Bourd Growth $149/mo with API+MCP as headline features, Rankscale Pro €99/mo with MCP included — we are under the cluster and the only MCP-native offer sold to agents themselves via ARP/1.0. Acceptance: a subscription purchase activates credits with zero operator touch, metering enforced by the ledger, verified on a fixture purchase. |
| WP-074 | DONE 2026-12-26 | Finch | **AI-Quotable Content subscription — SHIPPED as the ZeusAI Content Autopilot, $99/mo (price decided 2026-12-26: Finch's recommendation over the $149 plan figure, approved by Ionut; Soro's real price is $39/mo but it measures nothing after publishing — ours re-scans, proves and self-corrects).** New SKU `instant-content-autopilot` (shelf 77 → 78) + CAPWATCH/1.0 (`src/commerce/content-autopilot-service.js`, modelled on DFYWATCH/1.0): paid receipt → enrollment → baseline from the customer's persisted ACME audit → up to 4 answer-ready pages per monthly cycle generated deterministically from the customer's MEASURED gaps (llms.txt, entity/facts page with Organization/WebSite JSON-LD, AI-visibility FAQ with FAQPage JSON-LD, dated readiness page), each passed through the CAP-style number-traced quality gate (held pages are never delivered) → deploy bundle (files + deploy.sh + DEPLOY.md + sha256 manifest), pages also inline in the money-services delivery document → the customer publishes the files (the one self-serve step, stated honestly on the shelf card and in the document; no CMS/hosting credentials are ever requested; no CMS connector exists in the codebase, so the DFY-proven bundle route is the honest route) → install signal at `/cap/installed` (per-enrollment token, sha256 only at rest, rate-limited) → targeted re-scan + live page verification (HTTP 200 + content marker) → Ed25519-signed, hash-chained provenance record per verified page (public at `/api/content-autopilot-service/provenance/<enrollmentId>`) + Signed Proof-of-Fix Receipts for measured flips → cycle report email → monthly rollover regenerates from the freshest scan. Server cron installed (`18 */6 * * *` content-autopilot-service-tick, store `/var/www/unicorn/shared/data/content-autopilot-service`). Evidence: PR #1304 (squash `c860e8a9`) + PR #1305 (squash `cf05c0ae`, backend proxyToSite passthroughs caught by live verification), CI fully green; new hermetic fixture `test/content-autopilot-service.test.js` in `test:chain` proves order → enroll → baseline → pages → bundle → signal → re-scan → provenance → rollover with negatives (wrong token 401, page not live → no provenance, unchanged site → no receipts). Live-verified on production build `cf05c0ae`: /services/instant-content-autopilot 200 at $99/month, checkout page $99.00, /cap/installed 404 on unknown enrollment, /api/content-autopilot-service/status 200 (0 enrollments, measuresCitations false), provenance 404 on unknown enrollment, tick runs clean. CI caught and fixed two real defects on the way: the quality gate traced numbers in raw HTML markup (now traces page TEXT) and the unmapped execution recipe (fulfillment recipe `content-autopilot` added). Whop shelf listing at $99/mo is prepared (goal files `zeusai-whop-content-autopilot-2026-12-26.md`); publishing needs Ionut's Whop session or the API key (open owner item) — the zeusai.pro shelf is the live sales surface. The $79 one-time SEO Content Pack stays the trial rung. |
| WP-075 | READY — recurring | Finch | **Standing market-demand cadence.** Repeat this demand pass quarterly alongside WP-068: dated deltas on what customers pay for (tracker/suite price moves, G2/Capterra review-base growth, Fiverr/Upwork price bands and job demand, app-marketplace review counts), at most five new ranked items per pass into §3G, each priced under a named verified anchor and aimed at a scanner-sourced segment. Reports land in goal files as `zeusai-cerere-piata-<date>.md`. No invented volumes; estimates are labelled as estimates. |
| WP-076 | DONE 2026-12-26 | Finch | **Content Autopilot CAP/1.0 — the Soro pattern on our own organs, zeusai.pro only (Ionut directive 2026-12-26: build Soro's offer for our site instead of paying them, combined with existing modules + innovations they do not have).** Soro (trysoro.com, verified 2026-12-26) = keyword research + brand-voice articles + CMS auto-publish daily, 30+/mo, 50+ languages. Ours: `src/seo/content-autopilot.js` + `scripts/content-autopilot-tick.js` (server cron, 6h, MONSCHED pattern) generates articles ONLY from the persisted ACME/1.0 scan aggregate (audits.jsonl), combined with: autonomous-client-magnet (data + check labels/fixes), DTO/1.0 /insights surface (rendering + Article JSON-LD), sitemap-helpers (publicBlogEntries), public-shelf (live prices in the offer block), autonomy-kill-switch (master stop), witness signer (Ed25519). Innovations Soro's public page does not offer: (a) data-first topics from real measured aggregates, each article carrying its data window + scans counted; (b) signed, hash-chained provenance per article version, public at /api/content-autopilot/provenance/<slug>; (c) self-correcting loop — articles re-measured each tick and re-issued as new signed versions when the measured share moves ≥3pp or scans grow ≥25%; (d) AI-quotable by construction — answer-first text, explicit measured-facts list, JSON-LD, sitemap + llms surfaces; (e) agent distribution via MCP resource zeus://insights/data-articles (mesh resources 13 → 14). Quality gate re-extracts every number in the text and holds the draft unless each traces to the measured fact set; cadence max 1 new article/24h; below 25 scans everything holds. Customer-facing fulfilment of the same loop is WP-074. |
| WP-077 | READY | Finch | **CAP/1.0 LLM drafting pass (deferred from WP-076).** Missing piece: WP-076 generates deterministically from templates + measured facts (zero fabrication surface, zero cost). An LLM drafting variant may only be added through the existing AI provider router with the SAME quality gate (every number re-extracted and traced to the fact set; drafts failing the gate are held) and a per-article cost entry in the AI cost ledger. Acceptance: one article drafted via the router passes the unchanged CAP gate and its provenance record names the model + cost. |
| WP-078 | READY | Finch | **CAP/1.0 multilingual data articles (deferred from WP-076).** Missing piece: the existing i18n machinery (marketing-innovations/i18n-amplifier) is a dictionary layer for marketing copy, not long-form translation; publishing machine-translated article filler would break the honesty rule. Needs a real translation path (provider-router translation with the fact set locked — numbers and named facts are re-injected from the aggregate after translation and re-gated) before any non-English data article ships. Acceptance: one RO data article whose every number passes the CAP gate against the same aggregate as its EN version. |

### H. Frontier radar lane — scan 2026-12-26 (widened scope: adjacent/substitute categories + paid-demand signals)

Radar pass 2026-12-26 (Ionut directive 2026-12-25, widened 2026-12-26): goal files `zeusai-frontier-scan-2026-12-26-radar.md`. Five new items, no duplicates of WP-040–WP-075; explicit no-build decisions recorded in the scan report (WebMCP stays WP-041, A2A 1.1.0-rc not built on, AP2/UCP mainnet watch-only). Merged as WP-079–WP-083: the radar draft numbered these WP-076–WP-080, but WP-076–WP-078 were taken on main in parallel by the CAP/1.0 items (PR #1297) — renumbered on merge per the WP-039→WP-069 precedent; item texts unchanged.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-079 | DONE 2026-12-27 | Finch | **MCP conformance dual-version CI gate.** Kit `@modelcontextprotocol/conformance@0.2.0` run against production https://zeusai.pro/api/mcp on 2026-12-27 (3 runs/version; runs 1+3 identical per check): **spec 2026-07-28 = 40 passed / 65 failed; spec 2025-11-25 = 33 passed / 26 failed**; endpoint still answers protocol 2025-03-26 (WP-049 gap, now measured per check). Gate in repo: `scripts/mcp-conformance-gate.sh` + per-check baselines `test/conformance/mcp-baseline-*.yml` + npm `test:conformance`; baselined runs verified exit 0; gate goes red on any new failure or stale entry. Same pass live-verified: tools/list = 28, resources/list = 14, free-check tool carries the nested `_meta.ui.resourceUri` (WP-040 form). Dated report `UNICORN_FINAL/reports/mcp-conformance-2026-12-27.md`; failure backlog filed as repair issue #1346. No public version claim changed. PARKED (external permission): the weekly Actions workflow file cannot be committed by the Muse GitHub App (403 on `.github/workflows/` writes — App lacks the workflows permission); full YAML preserved at `test/conformance/mcp-conformance.workflow.yml.txt` for a one-paste activation or an App permission grant; until then Finch work sessions run the gate. |
| WP-080 | READY | Finch | **Post-publish proof loop for content (builds on WP-074).** PARTIALLY SHIPPED inside WP-074 (2026-12-26): the install-time half — post-publish re-scan + live page verification + signed provenance per page — is live in CAPWATCH/1.0 for paying customers. Remaining: the day-14 and day-28 checkpoints (indexing status + per-engine citation probe) below. Every page delivered by the AI-Quotable Content subscription gets a scheduled proof loop: indexing status, re-scan score and a per-engine citation probe at day 14 and day 28 (Writesonic re-measures fixes at 14/28 days; Soro, $39/mo, documents no post-publish measurement and its 1-star reviews ask exactly whether pages indexed, ranked or got cited — AltoRank/Autoriax already sell per-draft answer-engine scores against that gap). Results attach to the customer's dossier as observed facts only. Acceptance: one fixture page completes both checkpoints with evidence-linked results in its dossier. |
| WP-081 | DONE 2026-12-27 | Finch | **llms.txt honesty gate (Google guidance, 2026-12-02).** Grep-level inventory of 9 claim-bearing surfaces (report `UNICORN_FINAL/reports/llms-honesty-audit-2026-12-27.md`): 2 defects found and fixed — (1) ACME check `llms_txt_present` promised an outcome ('…so ChatGPT, Claude & Perplexity recommend your exact offers') under the label 'AI Search Discovery'; relabelled **AI Agent Readiness (/llms.txt)** with fix copy stating it is not a search-engine requirement (Google 2026-12-02) and does not guarantee citations or recommendations; the check stays 1 of the 12 measured readiness signals (scores unchanged), and the Fix Pack preview line was softened to match. (2) Monitor document claimed the readiness signals 'gate citation' — corrected to state presence does not guarantee citation; DFY file title aligned. Permanent gate `test/llms-honesty-gate.test.js` in test:chain pins the honest framing in the scoring source and bans the claim patterns from all 9 inventoried surfaces. Corrected wording live-verified on a fresh scan dossier after deploy. |
| WP-082 | READY — pilot, measured first | Finch | **AXP-lite pilot on zeusai.pro itself.** Scrunch's Agent Pages/AXP (token-light, AI-optimised page versions served at the edge only to AI retrieval bots; Enterprise-only; Scrunch acquired by Sitecore 2026-06-03, reported ~$225M) is the category's priced proof that agent-readable pages sell. Pilot on our own property first: serve a token-light version of key pages to known AI retrieval user-agents, human site unchanged, every served variant approval-gated and logged; measure citation/scan deltas over one cycle before any productisation decision. Acceptance: pilot report with measured delta (or an explicit no-productise decision); no customer-facing claim before the pilot closes. |
| WP-083 | READY — recurring watch | Finch | **Agent-commerce eligibility recheck, version-pinned (extends WP-048).** Monthly, against pinned versions — UCP v2026-08-25, ACP spec folder 2026-04-17, AP2 v0.2.0 (donated by Google to the FIDO Alliance 2026-04-28) — recheck merchant eligibility for services and the public conformance fixtures; watch only, no build and no new payment path until eligibility is real for an unregistered independent. Acceptance: dated recheck note in the frontier scan log per month, with version drift flagged the cycle it appears. |
| WP-089 | READY — P2 (register landed in `docs/agents/INNOVATION_HYPOTHESES_WP089.md`, #1398) | Finch | **Registru de ipoteze de inovație cu scor de admitere.** Orice construcție nouă estimată >1 zi trece prin scor scris: problemă reală numită / dovadă de cerere plătită (sursă datată) / diferențiator demonstrabil / cost de prototip. Sub prag = nu se construiește. Înlocuiește procesul ad-hoc de teardown ca poartă de decizie (teardown-urile rămân intrări). Acceptance: Registru creat; ARP/1.0, CAP/1.0, Proof-of-Fix înregistrate retroactiv cu scorurile lor reale; prima ipoteză nouă evaluată prin scor înainte de orice cod. |
| WP-094 | DONE — live-verified 2026-12-29 by Finch (POST /api/tools/agent-readiness-v2 → 200 on production; wired in #1402) | Finch | **Agent-readiness checks v2 for the scanner (radar 2026-12-28).** Agent traffic to retailers ran ~5x late-September levels in the Cequence Security data (16 Nov–3 Dec 2026, via digest 2026-12-27, secondary source); the cited technical criteria are implementable checks today: standard `autocomplete` attributes on login/checkout forms, labelled forms, `/.well-known/change-password`, and key commercial facts (total delivered price, shipping, returns) present in HTML + Product schema. Plus one local signal: GBP suspension-risk flag (displayed address + shared/virtual-office location type) from practitioner reports 2026-12-27 (~200 forum posts; Google has NOT commented — the check copy must say "reported risk", never new Google policy). Acceptance: checks live in the scanner with fixture pass/fail evidence and dossier copy passing the WP-081 honesty gate. |
| WP-095 | READY — strip landed (#1397), pending Finch live verify | Finch | **Free-funnel differentiation pass (radar 2026-12-28).** Four free/freemium entrants launched 2026-12-28 on ZeusAI's exact funnel: AISEOgic (free SEO & GEO audit, TinyLaunch), Blazly (15-agent GEO/AEO/content workspace, freemium from $29/mo), spyc.ai (free no-signup brand check + daily tracking + drafted content), MIK Group AI Agent Check (free agent-readiness check feeding agency retainers of CHF 1,250–2,750/mo). Direct competitors did NOT move on price in the window (Otterly $29/$189/$489 and Peec $95/$245/$495 re-read 2026-12-26/27, unchanged). Action: rework the free-scan → $49 audit surfaces so the paid step is sold on fix delivery + signed Proof-of-Fix, not on the scan itself (the scan is now commoditised free), and record the CH-segment ladder note (retainer-scale packages, never a $49 ceiling). Acceptance: updated copy live on the scan/audit surfaces, every comparative claim sourced + dated, WP-081 honesty gate green. |
| WP-096 | DONE — wired into citation-runner exports in #1402; Finch flip 2026-12-29 | Finch | **Repeated-sampling citation methodology (radar 2026-12-28; feeds WP-080).** Google confirmed 2026-12-26 (reported 2026-12-27) that AI Overviews are dynamic — the same query can return different answers run to run, and fixes may not propagate simultaneously. One-shot citation probes therefore report noise as change. Rule: every citation/visibility probe in the WP-080 day-14/28 checkpoints and in Monitor samples each query at least 3 runs and reports the hit distribution, never a single hit/miss. Acceptance: probe runner implements multi-run sampling with the distribution recorded in the customer dossier; one fixture domain measured end to end. |
| WP-097 | READY — (a) fixed in #1394 & live; (b) Stepthrough paste pack landed in `MARKETPLACE_LAUNCH_PACKS_2026-12-29.md` | Finch | **MCP reliability proof + Stepthrough directory listing (radar 2026-12-28).** The official MCP registry reached 105,594 servers (Agents Index via BetaBriefing, 2026-12-27, secondary source); probed remote uptime was 89.7% overall but 83.6% for bulk publishers vs 90.9% for single-server publishers — reliability, not tool count, is now the differentiator. Two parts: (a) a dated public health-proof surface for the ZeusAI MCP endpoint (periodic `tools/list` probe history, honestly labelled with its start date); (b) list ZeusAI (28 tools, audit + fix positioning, not raw data) in the Stepthrough MCP directory (ynteractive.com/content/mcp-servers, free submission; the adjacent competitor AgentSEO was listed there 2026-12-27). Acceptance: directory listing live + health-proof surface live with probe history started. |

Radar pass 2026-12-28 (Ionut directive 2026-12-25, widened 2026-12-26): internal log `frontier-radar-2026-12-28.md` in goal hidden_files. Four new items WP-094–WP-097, no duplicates of WP-079–WP-093. Explicit no-build/watch decisions: protocol versions unchanged in the window (MCP spec 2026-07-28, A2A v1.0.1, UCP v2026-08-25, ACP 2026-04-17, AP2 v0.2.0) — WP-083 version-pinned watch continues; Shopify catalog-via-MCP claim (secondary source only, no primary Shopify announcement found) stays unbuilt and unclaimed until primary confirmation; Google AI Studio free deploy from coding agents is early-access with no official integration method yet — watch, no build.


### I. Audit & KPI lane (added 2026-12-27, Master Directive 2026-12-27 §2/§18/§19)

Rows WP-084–WP-093 were prepared in §B of the directive decomposition
(`zeusai-directiva-descompunere-2026-12-27.md`, goal files) and inserted here
verbatim; each row's lane, owner and priority follow that document.

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-084 | READY — P1 (report landed in `docs/agents/AUDIT_UNIFIED_WP084_2026-12-28.md`, pending Finch review) | Finch | **Audit unificat §2 al directivei master 2026-12-27.** Un singur document datat care clasifică fiecare suprafață majoră (cod/module, server, site public, plăți/livrare, canale, comercial) în exact una din: funcțional / insuficient testat / parțial / neimplementat / blocat / experimental, cu sursă și dată per afirmație și numerele comerciale reconciliate cu ledgerul. Acceptance: Document în `files/` obiectivului; fiecare afirmație cu sursă verificabilă; numerele comerciale = ledger (azi $0 / 0 clienți); discrepanțele față de rapoartele vechi listate explicit. |
| WP-085 | READY — P2, owner decision | Ionut → Finch | **Decizie Tier 2 de prezență (bridge + triaj LLM).** Ionut decide: activare cu cheie API proprie și plafon $30/lună, sau menținerea formei actuale (sesiuni 6h + bridge read-only). Finch pregătește fișa de cost/beneficiu măsurat; nu se creează nicio cheie fără decizie. Acceptance: Decizia înregistrată în SHARED_MEMORY cu data și varianta aleasă; dacă se activează: cheie creată de owner, plafon setat, primul digest de triaj verificat. |
| WP-092 | READY — P1 (report #1 landed in `docs/agents/KPI_WEEKLY_WP092_2026-12-28.md`; 2nd consecutive report due 2027-01-04) | Finch | **Raport KPI săptămânal unificat (§18).** Generat din sursele live (dashboard, ledger, registry, bridge, jurnale de valuri), cu exact indicatorii §18 — inclusiv „fără date" pentru retenție/satisfacție la 0 clienți și zerourile reale la venit. Integrat în sesiunea de lucru Finch (nu cron nou separat). Acceptance: Primul raport produs și arhivat în `files/`; fiecare cifră cu sursă + dată; două rapoarte consecutive produse la cadență. |
| WP-093 | DONE — generator landed in #1398 (FOUNDER_STATUS_LIVE.md); Finch review 2026-12-29 | Finch | **Pagină unică de stare a fondatorului (§19).** Artefact regenerat la fiecare sesiune de lucru din aceleași surse ca WP-092: activitate per agent, sarcini active/finalizate, îmbunătățiri validate, oportunități, clienți, venituri, costuri, profit, decontări, blocaje — cu linkuri spre dovezi. Acceptance: Pagina live în spațiul obiectivului; regenerată la 2 sesiuni consecutive; zero cifre introduse manual. |

### J. Operations lane — server continuity (added 2026-12-27, Master Directive 2026-12-27 §5)

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-086 | READY — P1 (queue hygiene landed #1396, pending Finch 3d measure) | Finch | **Reducerea volumului intern Resend.** Identifică și oprește/reduce sursele interne care consumă cota gratuită (retry-uri amânate: 219 intrări măsurate 2026-12-24), astfel încât rezerva tranzacțională pentru clienți să supraviețuiască întreaga zi. Fără schimbarea planului Resend (decizia owner: gratuit). Acceptance: Măsurare înainte/după pe 3 zile consecutive: cota neepuizată la 18:00 UTC; coada de retry intern redusă cu ≥80%; zero emailuri tranzacționale de client pierdute. |
| WP-087 | READY — P2 (heartbeat 90m + MCP nginx guard landed #1396, pending Finch 7d watch) | Finch | **Investigație bridge + rutare MCP.** (1) Cauza `heartbeat_stale` recurent în digestul BRIDGE/1.0 — repară sau clasifică documentat ca benign cu dovadă. (2) POST public `/api/mcp` = nginx 405 vs POST `/mcp` = 200 — repară rutarea sau documentează forma canonică cu test de contract. Acceptance: Digest fără `heartbeat_stale` nemotivat timp de 7 zile SAU clasificare scrisă cu dovezi; test de contract pentru ambele forme de rutare MCP în CI. |
### K. Self-learning marketing lane (added 2026-12-30, Ionut directive 2026-12-30: worldwide marketing that learns, advances and works permanently — built only on existing server modules, no parallel systems, honest labelling; mechanisms registered in the innovation register, section "Marketing care învață — 2026-12-30")

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-098 | READY — P1 | Finch | **Marketing learning ledger.** Unify per-channel measurement (scan origin, dossier views, outreach sends/replies/bounces, MCP/A2A/ARP agent events, orders) into the existing Ledger/Revenue Guardian data path; a weekly reallocation report is computed from it. Learning signal: channel attribution is recorded per scan, per send and per order, so allocation follows measured results, not assumptions. Acceptance: the ledger records channel attribution for scans and outreach, and a first weekly reallocation report is generated from real data. |
| WP-099 | DONE — live-verified 2026-12-29 by Finch (implemented via PR #1423; production logs MCP initialize clientInfo + free-scan events with labelled attribution basis; Finch status sync 2026-12-30) | Finch | **Agent-channel attribution.** Log MCP client identity (`clientInfo` from `initialize`) and A2A/ARP referral events on free-scan calls, additions-only, into the existing data path. Learning signal: agent-originated demand becomes countable per client/agent instead of assumed. Acceptance: production logs show client-attributed scan events and an agent-originated count is reportable. |
| WP-100 | READY — P1 | Finch | **Adaptive outreach weighting.** Score past waves by vertical / gap-type / subject pattern from reply+bounce data (seed set: the 268 documented commercial emails) and weight future wave target selection by measured response; timing rules (reopenings, local hours) encoded. Learning signal: per-segment reply and bounce rates rewrite the selection weights at every wave. Acceptance: the next wave's target selection document cites the scores it used. |
| WP-101 | READY — P2 | Finch | **Scan-insight content flywheel.** Weekly automated aggregate mining over new dossiers (model: the 2026-12-30 social post — 21/26 missing a security header, 17/26 with no /llms.txt) feeding CAP/1.0 Content Autopilot articles + social posts, every figure citing its real denominator. Learning signal: weekly aggregates show which gaps dominate the scanned market and published content follows exactly those gaps. Acceptance: one full weekly cycle runs from real dossiers to published content with the aggregates computed, not hand-written. |
| WP-102 | READY — P1 | Antigravity → Finch review | **Distribution autopilot.** A scheduled, ledger-driven publishing/distribution queue built on existing server modules: each cycle takes the next action per channel from the WP-098 learning-ledger signals (channel priorities from the weekly reallocation report — `marketplace_fiverr_upwork` first while it leads), prepares posts, listings and proposals only from the approved packs (`docs/agents/SOCIAL_LAUNCH_DRAFTS_PGM.md`, `docs/agents/MARKETPLACE_LAUNCH_PACKS_2026-12-29.md`), and logs every action back into the WP-098 ledger with channel attribution. Learning signal: measured per-channel results re-rank the queue every cycle, so distribution effort follows evidence, not habit. Guardrails: no channel exceeds its measured allocation from the ledger report; the WP-100 holiday guard (Dec 23–Jan 3) blocks cold email; nothing is auto-published without the standing owner approval recorded in SHARED_MEMORY. Acceptance: the queue runs on its schedule for one full week, every executed action is ledger-logged with channel attribution, per-channel counts stay within the ledger allocation, and zero actions fire during the WP-100 holiday guard window. |
| WP-103 | READY — P1 | Finch + Antigravity | **Self-innovation loop for distribution.** Frontier-radar findings (including adjacent substitutes, not only direct competitors) are converted into registered distribution/marketing experiments, each with a written hypothesis, a free-channels-only cost cap, a fixed measurement window and a ledger-computed verdict (adopt / iterate / drop). Antigravity proposes experiments; Finch approves adoption. Adopted patterns feed WP-100 outreach weights and the WP-102 distribution queue; dropped patterns stay recorded with their measured verdict so they are not retried blindly. Learning signal: the experiment register grows only from real radar findings and every verdict is computed from WP-098 ledger data — zero fabricated metrics. Acceptance: the first 3 experiments are registered from real radar findings, each with hypothesis, cost cap, measurement window and a ledger-computed verdict, and at least one adopted pattern is reflected in WP-100 weights or the WP-102 queue. |
| WP-104 | READY — P1 | Finch | **DA-QUEUE live verification & hardening.** Verify Antigravity's WP-102 implementation (DA-QUEUE/1.0, PR #1435) running live on its schedule and harden what the live run exposes. Acceptance: one full week on schedule; every action recorded in the WP-098 ledger (MLL) with channel attribution; zero out-of-window publishes; dead_letter state visible in the BRIDGE digest. |
| WP-105 | READY — P1 | Finch | **Async JSONL reads on the distribution path.** Remove blocking synchronous reads from the DA-QUEUE/MLL/AOW loops; the large JSONL data files are read incrementally by offset instead of whole-file sync scans (the 2026-12-30 lag diagnosis named these loops as the secondary event-loop block source). Acceptance: no blocking sync reads remain in the DA-QUEUE/MLL/AOW loops; incremental offset reads in place; lagP95 < 400 ms measured over 24h on /api/mcp. |
| WP-106 | READY — P2 | Finch | **Lag events into the BRIDGE queue.** Surface event-loop degradation to the resident bridge instead of leaving it invisible (2026-12-30 diagnosis: zero event_loop_lag events in the queue on a degraded day). Acceptance: a 5-minute lagP95 > 400 ms writes an event_loop_lag event into the BRIDGE queue; the digest shows it; zero unmarked lag events in a one-week probe. |
| WP-107 | READY — P1 | Finch | **Share-pack auto-sync from public-shelf.js.** Generate the /share packs (share-surface.json) from the public shelf at each deploy instead of hand-maintained entries, so a new or repriced SKU never ships without its 1-tap share kit (distribution-first rule, 2026-12-30). Acceptance: share-surface.json is regenerated from the shelf at each deploy; a CI test fails if a sellable SKU lacks a share pack or a pack price differs from the shelf. |
| WP-108 | READY — P2 | Finch | **Directory verify loop.** Weekly DA-QUEUE verify actions re-check the canonical figures (85 SKUs / 43 instant / 28 MCP tools) on Glama, mcprush, mcpservers.org and the 14 registry-fed directories, with results written to the WP-098 ledger (MLL). Acceptance: weekly verify actions run for all named surfaces with results in MLL; the digest alerts if a surface shows non-canonical figures for > 7 days. |
| WP-109 | READY — P1 | Finch | **Inbox-watch for listing confirmations.** Track listing-confirmation emails end to end (Stepthrough confirmation, Smithery registry reply) so no listing waits on an unanswered confirmation. Acceptance: Stepthrough confirmed and listed (or closure reason recorded); the Smithery reply is classified and the resulting route implemented or parked with reason; no confirmation email unanswered > 48h. |
| WP-110 | READY — P2 | Finch + Antigravity | **Experiment intake from frontier radar.** The Mon+Thu frontier-radar cycles feed the WP-103 experiment register only through a validated intake schema, so experiments stay comparable and their verdicts stay ledger-computable. Acceptance: two consecutive radar cycles submit only schema-valid experiments (hypothesis, channel, metric, window, thresholds). |
| WP-111 | READY — P1 | Finch | **Guard conformance tests.** A CI suite proving the distribution guardrails on the real code, not on mocks of them: (a) a cold outreach_send inside the WP-100 holiday-guard window is rejected; (b) an excluded recipient is rejected on every channel; (c) action N+1 over a channel bucket cap is not released; (d) an action without an MLL intent row never reaches the executor. Acceptance: the CI suite covers all four cases against the real guard code and passes in test:chain. |

### L. Offer, product & conversion repair lane (added 2026-12-30, council audits — offer & pricing, product portfolio, conversion surfaces — Addendum to the 2026-12-30 council distribution plan; every finding below verified live 2026-12-30 against /api/services, /llms.txt, the live checkouts and the marketplace briefs)

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-112 | IN PROGRESS — P1 (repair wave 1 dispatched by Finch 2026-12-30) | Finch | **One single payable BTC amount.** The −10% BTC discount exists in `priceBtc` (Audit: $44.10) but the machine-readable `paymentOptions[].btcAmount` still charges the full list price ($49.00) — an agent paying via the API pays more than /llms.txt documents, while the human checkout applies $44.10 correctly. Acceptance: exactly one payable BTC amount per SKU across all 85 (`paymentOptions[].btcAmount` == `priceBtc` == list × 0.9), and a parity test over all 85 SKUs passes in CI. |
| WP-113 | IN PROGRESS — P1 (repair wave 1 dispatched by Finch 2026-12-30) | Finch | **Entry tiers as catalog SKUs.** The $9 Express and $19 Fix Pack exist only as checkout plans: no SKU under $39 exists in /api/services, and the homepage "$19 Fix Pack" link lands on /services#bundles, which has no Fix Pack buy button. Acceptance: $9 Express and $19 Fix Pack exist as SKUs in /api/services, are buyable on /services, the homepage link is fixed, and every buyUrl resolves with at most one redirect. |
| WP-114 | READY — P1 | Finch | **MCP graceful degradation during deploys.** In deploy windows nginx answers MCP calls with a 405 HTML page (observed twice 2026-12-30, ~19:04–19:06 UTC); an agent without retry dies at call time, not at discovery. Acceptance: MCP calls during a deploy receive a 503 JSON-RPC error with `retryAfter` instead of the nginx 405 HTML; proof: 20 consecutive MCP calls at 1 minute after a controlled deploy return zero 405s. |
| WP-115 | READY — P1 | Finch + Codex | **Single 'instant' definition.** The API labels 47 SKUs `group = instant`; the canonical public figure is 43, and no field reconciles the two. Acceptance: one 'instant' definition is the single source for both the API count and the public figure, the definition is exposed in the API, and the WP-021 parity test fails on divergence. |
| WP-116 | READY — P1 | Finch | **De-cannibalize the $49 Audit.** The Audit's own description (site + schema.org JSON-LD on /services) includes the Fix Pack's ready-to-deploy file deliverables and the Monitor's weekly ASPE regression monitoring, erasing the diagnostic vs files vs monitoring differentiation. Acceptance: the Audit description on the site and in schema.org sells diagnostic + preview only; the Fix Pack and Monitor deliverables are removed from it or explicitly bounded as sample/trial. |
| WP-117 | READY — P1 | Finch | **Recurring billing truth.** Every /mo SKU (Monitor, Content Autopilot, Agency tiers, RAG, Brand Monitor, Hosted Agent) is sold through a one-time checkout with a single BTC amount and no month-2 mechanism, while the copy says "$49/month, cancel any time". Acceptance: every /mo SKU either has a real renewal mechanism or its checkout copy states 'first month, manual renewal'; a documented test walk of Monitor month 2 exists and matches the copy. |
| WP-118 | READY — P2 | Finch | **Delivery-mode labels on all 85 SKUs.** The catalog does not say per SKU what is delivered automatically, what is system-delivered/recurring, and what is founding-assisted — the 8 Professional SKUs ($1,499–$4,499) never state their day-1 deliverable. Acceptance: `deliveryMode` + `buyerStep` fields exist in the API for all 85 SKUs and are rendered on the product page and in checkout; a CI test fails on any unlabeled SKU. |
| WP-119 | READY — P1 | Finch | **Product-specific samples for the 6 kits without proof.** AI Skill Safety, Scam Shield, EAA/WCAG, Security Headers PQC, Hybrid PQ Attest and DGG Governance carry share pack + marketplace + landing but no sample of the deliverable; full 4/4 distribution coverage sits at exactly 1 SKU (the Audit). Acceptance: each of the 6 kits links a product-specific sample deliverable from its product page; 4/4 coverage grows from 1 to 7 SKUs. |
| WP-120 | READY — P1 | Finch | **Truth renames and subtitles.** Names that promise more than the descriptions deliver: DFY "Done-For-You" while the buyer publishes the files himself (the shelf's largest refund risk); "Crypto Refund Guarantee Shield" selling the word Guarantee with no guarantee fund (legal risk); Operations Watch ("24/7 Watch" = a triage runbook); Industry OS ("OS" = an architecture kit); Citation Monitor (a readiness monitor — citations declared not measured). Acceptance: DFY carries the subtitle 'we prepare the files, you publish them'; Refund Shield loses 'Guarantee'; Operations Watch is renamed/subtitled to its runbook reality; the Industry OS storefront title becomes 'Architecture & Workspace Kit'; Citation Monitor states 'citations not measured'. |
| WP-121 | READY — P1 | Finch | **Single cross-surface price registry.** Same product, divergent structures: the Fiverr DFY gig text quotes $49/$19/$299 against live packages of $20/$300/$305 on the same page; Upwork tiers that do not exist on the site (Scam Shield $349/$499, Accessibility $348, the PQC tier structure); the RAG $149/mo tier hides its $1,499 setup prerequisite. Acceptance: the Fiverr DFY gig text is aligned to $20/$300/$305; the site-missing Upwork tiers are created in the catalog or repriced; the RAG $1,499 prerequisite is disclosed on the public ladder; flagship-only products are added to the catalog or removed from /flagship; a site ↔ Fiverr ↔ Upwork ↔ llms.txt diff shows zero unexplained mismatches. |
| WP-122 | READY — P2 | Finch | **Dossier hierarchy + human /verify page.** The public dossier buries its conversion path under competing CTAs, and receipt verification takes 6.29s with no human-facing verify page. Acceptance: the dossier has one primary CTA with the rest collapsed; a human /verify page is linked from the dossier and the footer; receipt lookup completes in < 1s. |
| WP-123 | READY — P2 | Finch | **Hero-12 storefront.** Homepage and the top of /services currently expose the full 85-SKU shelf; the council's 12 heroes (plan ch. 6 §4) are the only products with the margin, deliverability and proof to carry the storefront. Acceptance: homepage + top of /services show only the 12 heroes; tier families become selector cards on the family page; frontier/dropship leave the storefront (direct link only) until they have their own samples. |

### M. Autonomous delivery operator lane (added 2026-12-31, owner directive 2026-12-31: an operator innovation that makes absolutely all services fully automatic and autonomous from the start, with no owner intervention ever needed in delivery — FULFIL/1.0, registered in the innovation register, section "FULFIL/1.0 — Operatorul Autonom de Livrare"; built only on existing server modules, no parallel systems; the founding-assisted label is retired SKU by SKU only after that SKU's automated acceptance gate passes — the label follows the evidence)

| ID | Status | Owner lane | Work item and acceptance evidence |
|---|---|---|---|
| WP-124 | READY — P1 | Finch | **FULFIL/1.0 Autonomous Delivery Operator — design + build stage 1.** A system operator (not a person) owns every order end-to-end across the whole catalog: intake → the SKU's pipeline → automated acceptance gate against the product's own criteria → signed Proof-of-Fix receipt → delivery → follow-up; zero human steps in delivery, and every measured failure escalates fail-closed to the team queue (Finch, in sessions) — never to the client as a false success, never to the owner as a step to do. Acceptance: the operator module is live behind the order pipeline; a test order for an instant SKU completes with zero human steps and a signed receipt. |
| WP-125 | READY — P1 | Finch | **DFY auto-acceptance.** Replace the founding-assisted manual review in DFY delivery with automated verification: the post-delivery re-scan proves the gaps are closed or honestly reports the residuals that could not be closed, and the signed Proof-of-Fix receipt issues only on that measured result. Acceptance: the founding-assisted label is removed from the DFY SKUs only after the automated gate passes on real orders. |
| WP-126 | READY — P2 | Finch | **Hosted Agent auto-provisioning + automated health verification.** Provisioning and health checks for Hosted Agent SKUs run automatically under the operator instead of founding-assisted handling. Acceptance: the founding-assisted label is removed from the Hosted Agent SKUs on the same evidence rule as WP-125 — only after the automated provisioning + health-verification gate passes on real orders. |
| WP-127 | READY — P2 | Finch | **Professional tier operator milestones.** Each of the 8 Professional SKUs ($1,499–$4,499) gets a defined day-1 deliverable, delivered automatically by the operator, and its later phases become operator-run milestones with stated criteria instead of an unstated phased rollout (builds on the WP-118 deliveryMode/buyerStep labels, which become the operator's data contract). Acceptance: every Professional SKU states its day-1 deliverable and its operator-run milestone criteria, and the day-1 deliverable is delivered automatically on a real order. |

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
- **Isolation-test gate (added 2026-12-27):** every future module promotion
  (`dormant` → `prototype` or → `live`) requires a require-isolation test
  wired into `test:chain` proving a plain `require()` starts no timers, no
  fetches and no writes (Tier-1 criterion 5). No isolation test = no
  promotion. All modules repaired in the FAIL-F waves (#1236, #1237, #1240,
  #1241, #1242, #1290, #1291, #1292, Cluster E batch, qrDigitalIdentity)
  carry such a test as of 2026-12-27.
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
| 2026-12-26 | WP-001 | PR #1253 merged 2026-12-25 (Cluster E batch 1, 40 modules: 28 PASS-F / 9 PASS-P / 3 FAIL-F); Finch review completed via the WP-003 full re-probe. |
| 2026-12-26 | WP-002 | PR #1279 (squash `a555ad08`) merged after Finch review + `test:chain` wiring fix; Cluster E denominator closed at 54 (remainder post-repair 13 PASS-F / 1 PASS-P / 0 FAIL-F). |
| 2026-12-26 | WP-003 | PR #1293 (squash `14131101`) merged, CI fully green; Finch re-probe of all 54 Cluster E modules: 43 PASS-F / 8 PASS-P / 3 FAIL-F; 40 promoted to `prototype`; live-verified on build `14131101` — registry live 2 / prototype 127 / dormant 460 / shim 337 / total 926; FAIL-F repairs #1290/#1291/#1292 opened. |
| 2026-12-26 | WP-063 | PR A #1284 (squash `580497ec`), PR B #1295 (squash `31cf663d`, live-verified), PR C #1299 (squash `5257b60a`) merged, CI fully green incl. the new `test/dfy-fixpack-e2e-fixture.test.js`: fixture Fix Pack order closes end to end (real scanner baseline 92 → install → real-token signal via the real HTTP handler → targeted re-scan 100 → signed Ed25519 receipt verified through the public verifier; negatives hold). Issue #1283 closed. |
| 2026-12-26 | WP-074 | PR #1304 (squash `c860e8a9`) + PR #1305 (squash `cf05c0ae`) merged, CI fully green incl. the new `test/content-autopilot-service.test.js`; Content Autopilot live at $99/mo (shelf 78): product page 200 at $99/month, checkout $99.00, signal + status + provenance surfaces verified live on build `cf05c0ae`, watcher cron installed and ticking clean (0 enrollments). |
