# Wave 3 Execution — Cluster D (Agents & Orchestration, Batch 1: Modules 1–40) Tier-1 Functional Probe Report

- **Issue:** [#1225](https://github.com/ruffy80/ZeusAI/issues/1225)
- **Prep Plan:** `docs/wave3-cluster-d-e-prep.md` §1 (incorporating Finch's [#1214](https://github.com/ruffy80/ZeusAI/issues/1214) export-list correction for `QuantumInternetProtocol.js`)
- **Canonical Denominator:** 130 non-alias Cluster D modules in `docs/wave3-cluster-d-e-prep.md` §1; this report covers **Batch 1 (first 40 modules, #1–#40 in exact doc order)**
- **Agent:** `antigravity` (`zone=backend`, branch `agent/antigravity/wave3-cluster-d`)
- **Reviewer:** `finch` (no self-merge)
- **Date:** 2026-12-24
- **Machine-readable evidence:** `UNICORN_FINAL/reports/wave3-cluster-d-probe-2026-12-24.json`

## Summary Totals

- **Total modules probed:** 40 (Batch 1 of 130 in Cluster D)
- **PASS-F (full Tier-1 pass):** 34
- **PASS-P (partial pass):** 2
- **FAIL-F (failure):** 4
- **Unsafe methods invoked:** 0

## Safety & Isolation Attestation

- Each module was probed in two isolated Node.js child processes (`v22.23.5`, strict 5s timeout per process):
  1. **Plain `require()` check** (without `NODE_ENV=test`, with `DISABLE_SELF_MUTATION=1`, `SELF_CONSTRUCTION_APPLY=0`, `ZEUS_AUTONOMY_PAUSED=1`, `ZEUS_CRONS_DISABLED=1`) to detect top-level `setInterval` timers, un-unref'd handles holding the event loop open, socket binds, network attempts, or repo file mutations on plain `require()`.
  2. **Functional Tier-1 probe** (with `NODE_ENV=test` and per-module `os.tmpdir()` overrides for all state/data env vars, stubbed outbound network `fetch`/`http`/`https`, and an in-process `fs` repo-write interceptor redirecting any hardcoded repo writes to `os.tmpdir()` while logging them as isolation findings).
- **Extended safety filter enforced programmatically:** zero methods matching `restart|shutdown|reload|stop|delete|drop|send|pay|transfer|pm2Restart|closeServer|exit` were invoked (`unsafeCallsExecuted: 0`).
- **Zero production changes, zero module code changes, zero registry changes, zero `UNICORN_FINAL/data/**` mutations, zero Tier-2 promotions.**
- **Offline-npm sandbox note:** `UNICORN_FINAL/node_modules` is absent in this VM sandbox; modules requiring declared npm dependencies (`better-sqlite3` in `academy/evolution.js`, `axios` in `ai-orchestrator.js`) are reported transparently below.

## Per-Module Verdicts & Evidence (40 Modules, Exact Prep-Doc Order)

| # | Module (`UNICORN_FINAL/backend/modules/...`) | Verdict | Plain `require()` | Functions Called & Evidence |
|---:|---|---|---|---|
| 1 | `AutonomousSpaceComputing.js` | **PASS-F** | OK (2ms) | `process`, `getStatus`, `release`, `getStatus` · **Roundtrip:** process(submit)->getStatus(used=1)->release(job.id)->getStatus(used=0) |
| 2 | `FutureCompatibilityBridge.js` | **PASS-P** | OK (6ms) | `process`, `getStatus` · *Note:* Echo-only stub (18 executable lines after 207 lines of duplicated ownership comment headers); process() returns input echoed with status:operational and performs no real schema/ABI bridging. |
| 3 | `QuantumInternetProtocol.js` | **PASS-F** | OK (1ms) | `createNode`, `createNode`, `openLink`, `process`, `process`, `receive`, `verify`, `process`, `getStatus` · **Roundtrip:** createNode(A,B)->openLink(A,B)->process(create/link)->receive(empty)->verify(bad_mac:false)->getStatus · *Note:* Classical X25519+HMAC-SHA256 simulation (claimsQuantumChannel:false); stays prototype per MREG/1.0. Method `send` intentionally skipped per extended safety filter; Finch #1214 full export list verified. |
| 4 | `academy/evolution.js` | **PASS-P** | OK (7ms) | `getBanditArms` · *Note:* Offline sandbox lacks better-sqlite3 (declared in UNICORN_FINAL/package.json); static exports PROTOCOL/BANDIT_VARIANTS/PROOF_QUIZ verified. |
| 5 | `adaptiveEnginePool.js` | **PASS-F** | OK (26ms) | `listSummary`, `listDescriptors`, `listWorkers`, `getWorker`, `invoke`, `getStatus` · **Roundtrip:** listSummary->listDescriptors->getWorker(AdaptiveModule01)->invoke(dryRun)->getStatus |
| 6 | `adi-core/adapter-gen.js` | **PASS-F** | OK (1ms) | `generateAdapter`, `adapter_call`, `generateAdapter`, `adapter_local_call` · **Roundtrip:** generateAdapter(openai-compat)->call(mocked-fetch)->ok |
| 7 | `adi-core/discovery.js` | **PASS-F** | OK (4ms) | `discover` |
| 8 | `adi-core/index.js` | **PASS-F** | OK (8ms) | `getStatus`, `getOnboarding`, `listProviders`, `getWorld` |
| 9 | `adi-core/provider-catalog.js` | **PASS-F** | OK (2ms) | `all`, `learned`, `paid`, `keyless`, `byId` · **Roundtrip:** all()->byId(firstId)->paid()+keyless() |
| 10 | `adi-core/registry.js` | **PASS-F** | OK (1ms) | `load`, `integrate`, `getAll` · **Roundtrip:** load->integrate(1 healthy + 1 unhealthy)->getAll(contains healthy only) · *Note:* Hardcoded FILE_PATH (UNICORN_FINAL/.data/adi-core-registry.json) without env override; write was safely redirected to tmpdir by probe harness. |
| 11 | `adi-core/router.js` | **PASS-F** | OK (2ms) | `updateRoutes`, `getRoutes`, `call`, `call` · **Roundtrip:** updateRoutes(rank score desc)->getRoutes->call(probe->probe-high)->call(missing->no-route) |
| 12 | `adi-core/self-improve.js` | **PASS-F** | OK (2ms) | `improve` · *Note:* Delegates to adi-core/registry.js (hardcoded .data path redirected to tmpdir by probe harness). |
| 13 | `agent-prepaid-escrow.js` | **PASS-F** | OK (2ms) | `getStatus`, `mintOrCreditAccount`, `executeMeteredCall`, `getStatus` · **Roundtrip:** getStatus(0)->mintOrCreditAccount($5)->executeMeteredCall(catalog_query)->getStatus(activeAccounts=1,settled=$0.01) |
| 14 | `ai-auto-dispatcher.js` | **PASS-F** | OK (1ms) | `getStatus`, `resolveTaskType`, `resolveTaskType`, `dispatch`, `getTask`, `getStatus` · **Roundtrip:** resolveTaskType(coding/analysis)->dispatch->getTask(id)->getStatus(totalDispatched=1) |
| 15 | `ai-cfo-agent.js` | **FAIL-F** | OK (12ms; 1 interval, unref=true) | `getStatus`, `refreshFromReality`, `process`, `getStatus` · **Roundtrip:** getStatus->refreshFromReality->process(override financials)->getStatus · *Note:* DEFECT (Rule 2 violation): Top-level init() at line 226 runs on plain require() and starts a 30-minute background setInterval (unref=true). Functional API itself executes cleanly. |
| 16 | `ai-orchestrator.js` | **FAIL-F** | FAIL (Cannot find module 'axios') | `autoDetectTaskType`, `getStatus`, `getHealthReport`, `getPerformanceReport`, `autoRepair`, `ask` · *Note:* DEFECT (Rule 2 violation): Top-level `setInterval(autoRepair, 60_000)` at line 694 is NOT .unref()d, holding the Node.js event loop open indefinitely on plain require(). Additionally requires `axios` (declared in package.json, absent in offline sandbox; probed functionally with in-memory axios stub). |
| 17 | `ai-sdr-agent.js` | **PASS-F** | OK (1ms) | `getStatus`, `buildQueue`, `run` |
| 18 | `autonomous-bd-engine.js` | **PASS-F** | OK (3ms) | `scoreLead`, `pipeline`, `process`, `getStatus` · **Roundtrip:** scoreLead->pipeline(ranked)->process(dryRun)->getStatus |
| 19 | `autonomous-client-magnet/index.js` | **PASS-F** | OK (6ms; mkdir=1) | `isSafePublicUrl`, `isPrivateOrBlockedHost`, `validatePublicBattleHost`, `getPersistedAudit`, `listPersistedAudits`, `createReferralLink`, `recordReferralHit`, `getDiscoveryManifest`, `getStatus` · **Roundtrip:** isSafePublicUrl(ok)+isPrivateOrBlockedHost(true)->createReferralLink->recordReferralHit(ok)->getPersistedAudit->getStatus · *Note:* runProofBeforePayTeaser intentionally skipped per extended safety filter (`pay`). Constructor creates data/client-magnet directory via mkdirSync on plain require() when ZEUS_STATE_DIR is unset (zero files written). |
| 20 | `autonomous-kpi-os.js` | **PASS-F** | OK (2ms) | `isLikelyBot`, `isLikelyBot`, `dayKey`, `isoWeekKey`, `recordVisit`, `recordAudit`, `recordLead`, `flush`, `getWeeklySnapshot`, `buildWeeklyDigestMessage` · **Roundtrip:** isLikelyBot->recordVisit+recordAudit+recordLead->flush->getWeeklySnapshot->buildWeeklyDigestMessage · *Note:* sendWeeklyExecutiveDigest / maybeSendWeeklyDigest skipped per extended safety filter (`send`). |
| 21 | `autonomous-lead-hunter.js` | **PASS-F** | OK (1ms) | `getStatus`, `listLeads`, `ingestLead`, `listLeads`, `markConverted`, `getStatus` · **Roundtrip:** ingestLead->listLeads->markConverted->getStatus · *Note:* Probed with LEAD_HUNTER_PERSIST=0 (hardcoded DATA_DIR=UNICORN_FINAL/data/leads when persistence enabled); start/stop/sendRaw/sendTelegram skipped. |
| 22 | `autonomous-m2m-commerce-engine/index.js` | **PASS-F** | OK (7ms) | `health`, `getStatus`, `getX402Manifest`, `negotiateAutonomousDeal`, `verifySignedArtifact`, `verifySignedArtifact` · **Roundtrip:** health->getX402Manifest->negotiateAutonomousDeal->verifySignedArtifact(Ed25519:valid)->tamper(valid:false) |
| 23 | `autonomous-organic-distribution.js` | **PASS-F** | OK (1ms) | `getStatus`, `getIndexNowKey`, `collectDistributionUrls`, `pushIndexNow`, `buildSmitheryManifest`, `buildJsonFeed` · **Roundtrip:** getIndexNowKey->collectDistributionUrls->pushIndexNow(dryRun)->buildSmitheryManifest->buildJsonFeed |
| 24 | `autonomous-organism-orchestrator/index.js` | **PASS-F** | OK (6ms) | `verifyExternalRegistryPresence`, `readMeasuredRevenueLoop`, `getMcpDirectoryPack`, `quoteMultiItemBundle`, `getOrganismManifest`, `getStatus`, `health` · **Roundtrip:** verifyExternalRegistryPresence(dry)->readMeasuredRevenueLoop->quoteMultiItemBundle->getOrganismManifest->health · *Note:* _signPayload skipped per extended safety filter (`pay`). |
| 25 | `autonomous-research-syndicator.js` | **PASS-F** | OK (3ms) | `getStatus`, `buildLiveResearchStudy`, `renderPressStudyHtml`, `syndicateToDevto`, `syndicateToBluesky`, `syndicateToMastodon` · **Roundtrip:** buildLiveResearchStudy->renderPressStudyHtml->syndicateTo{Devto,Bluesky,Mastodon}(dryRun)->getStatus |
| 26 | `autonomous-runtime-immunity/index.js` | **PASS-F** | OK (15ms) | `auditSupplyChain`, `sampleRuntimeTelemetry`, `stabilizeRuntime`, `recordRailProbe`, `getImmunityCertificate`, `verifyCertificate`, `getStatus`, `health` · **Roundtrip:** auditSupplyChain->sampleRuntimeTelemetry->getImmunityCertificate(Ed25519)->verifyCertificate(valid:true)->health |
| 27 | `autonomous-service-provisioning/index.js` | **PASS-F** | OK (6ms; mkdir=1) | `getServiceBlueprint`, `getCatalogCapabilities`, `verifyActivationProof`, `getStatus`, `health` · **Roundtrip:** getServiceBlueprint->getCatalogCapabilities->verifyActivationProof(invalid:false)->getStatus->health · *Note:* Constructor creates data/autonomous-services directory via mkdirSync on plain require() when ZEUS_STATE_DIR is unset (zero files written). |
| 28 | `autonomous-viral-strategy-os.js` | **PASS-F** | OK (3ms) | `jaccardSimilarity`, `jaccardSimilarity`, `classifyChannelError`, `canPostToChannel`, `recordOutcome`, `scorePillars`, `selectNextPillarAndAngle`, `getStrategyStatus` · **Roundtrip:** jaccardSimilarity->canPostToChannel->recordOutcome->scorePillars->selectNextPillarAndAngle->getStrategyStatus |
| 29 | `autonomousGlobalDominanceEngine.js` | **PASS-F** | OK (2ms) | `sense`, `scoreGravity`, `tick`, `getStatus`, `getLedger` · **Roundtrip:** sense->scoreGravity->tick(dryRun)->getStatus->getLedger |
| 30 | `autonomousSynapticHyperMesh.js` | **FAIL-F** | FAIL (TIMEOUT/OPEN_LOOP; 18 intervals, 5 un-unref'd; writes 1 file) | `getStatus`, `getNeurons` · *Note:* SEVERE DEFECT (Rule 2 violation): Plain require() eagerly boots singleton AutonomousSynapticHyperMesh (~1.77s), spawns 18 setInterval timers (5 un-unrefd -> holds event loop open >5s timeout), writes UNICORN_FINAL/data/backups/genome/genome-*.json, creates 4 repo data dirs, and attempts 1 outbound network request. |
| 31 | `autonomy-action-continuum-os.js` | **PASS-F** | OK (2ms) | `collectEvidence`, `discovery`, `tick`, `getStatus`, `snapshot`, `listActions` · **Roundtrip:** collectEvidence->discovery->tick(dryRun)->getStatus->snapshot |
| 32 | `autonomy-innovations.js` | **PASS-F** | OK (2ms) | `canonical`, `sha256`, `stateDir`, `autonomyRegistry`, `isOwnerPaused`, `appendChain`, `appendChain`, `readChain`, `verifyChain`, `buildHeartbeat` · **Roundtrip:** canonical->appendChain(x2)->readChain->verifyChain(valid)->autonomyRegistry->buildHeartbeat |
| 33 | `autonomy-kill-switch.js` | **PASS-F** | OK (1ms) | `autonomyKillSwitch`, `autonomyKillSwitch`, `autonomyKillSwitch`, `socialAutoPostEnabled`, `socialAutoPostEnabled`, `socialAutoPostEnabled` · **Roundtrip:** killSwitch(off/on/unicorn_off)->socialAutoPost(default-off/opt-in/blocked-by-killswitch) |
| 34 | `autonomy-public-routes.js` | **PASS-F** | OK (6ms) | `mount` · **Roundtrip:** mount(7 GET routes)->invoke all 7 (200) + missing decision-log/:id (404) |
| 35 | `autonomy-spine.js` | **FAIL-F** | FAIL (TIMEOUT/OPEN_LOOP; 3 intervals, 2 un-unref'd; writes 1 file) | `getStatus`, `getGate`, `canExperiment`, `getDecisions`, `verifyChain`, `on`, `emit` · *Note:* SEVERE DEFECT (Rule 2 violation): Top-level `spine.start()` at line 508 executes on plain require(), writing hardcoded UNICORN_FINAL/data/autonomy/spine-ed25519.json (no env override) and spawning 3 setInterval timers (2 un-unrefd via eagerly required control-plane-agent.js -> holds event loop open >5s timeout). |
| 36 | `autonomyChain.js` | **PASS-F** | OK (3ms) | `append`, `append`, `verify`, `stats`, `slice` · **Roundtrip:** append(x2)->verify(ok:true)->stats(length>=2)->slice |
| 37 | `boot-immortal-os.js` | **PASS-F** | OK (1ms) | `runtimeProfile`, `isStableProfile`, `isGrowthProfile`, `assertStableIdle`, `getStatus` · **Roundtrip:** runtimeProfile->isStableProfile/isGrowthProfile->assertStableIdle->getStatus |
| 38 | `capability-factory.js` | **PASS-F** | OK (1ms) | `isoNow`, `dataRoot`, `hostPlaneSense`, `foreverKeySense`, `createCapability`, `getStatus`, `tick`, `process` · **Roundtrip:** createCapability->tick->process(dryRun)->getStatus |
| 39 | `checkout-recovery-agent.js` | **PASS-F** | OK (9ms) | `getStatus`, `scan`, `recover`, `run` · **Roundtrip:** getStatus->scan(dryRun)->recover(dryRun)->run(dryRun) · *Note:* start/stop/sendRaw/sendTelegram skipped per extended safety filter. |
| 40 | `cognitive-evolution-genome/index.js` | **PASS-F** | OK (7ms; mkdir=1) | `selectGenome`, `recordOutcome`, `recallKnowledge`, `verifyLedgerChain`, `getStatus`, `health` · **Roundtrip:** selectGenome->recordOutcome(distill+sign)->recallKnowledge->verifyLedgerChain(entriesChecked>=1,ok:true)->health · *Note:* _signPayload skipped per extended safety filter (`pay`). Constructor creates data/cognitive-evolution directory via mkdirSync on plain require() when ZEUS_STATE_DIR is unset (zero files written). |

## Named Defects & Partial-Pass Reasons

### FAIL-F (4 modules — Rule 2: Require-Time Side Effects / Event-Loop Hangs)

1. **`#15 ai-cfo-agent.js` (`FAIL-F` — background `setInterval` on plain `require()`):**
   - Line 226 invokes `init()` at module load time, which calls `setInterval(..., 30 * 60 * 1000)` at line 127 (`unref=true`).
   - Violates Mandatory Tier-1 Safety Protocol Rule 2 ("Fail any module that starts background `setInterval` timers, binds listening sockets, or mutates files on plain `require()`").
   - Note: Its functional API (`getStatus`, `refreshFromReality`, `process`) executed cleanly in isolation once loaded.

2. **`#16 ai-orchestrator.js` (`FAIL-F` — un-unref'd `setInterval` on plain `require()` + missing offline `axios`):**
   - Line 694 executes top-level `setInterval(autoRepair, 60_000)` **without `.unref()`**, holding the Node.js event loop open indefinitely on plain `require()`.
   - Also requires `axios` at line 24 (declared in `UNICORN_FINAL/package.json`, absent in offline sandbox). Functional methods (`autoDetectTaskType`, `getStatus`, `getHealthReport`, `getPerformanceReport`, `autoRepair`, `ask`) were additionally verified using an in-memory `axios` stub, confirming the un-unref'd 60s timer defect independently of `axios`.

3. **`#30 autonomousSynapticHyperMesh.js` (`FAIL-F` — severe eager fleet boot, 18 timers, event-loop hang, repo write & net attempt on `require()`):**
   - Line 679 instantiates `new AutonomousSynapticHyperMesh()` at module load time (~1.77s require latency), eagerly requiring the module fleet.
   - Spawns **18 `setInterval` timers** on plain `require()`, **5 of which are NOT `.unref()`'d**, causing `TIMEOUT/OPEN_LOOP` (>5s hang).
   - Writes `UNICORN_FINAL/data/backups/genome/genome-*.json`, calls `mkdirSync` on 4 repo data directories (`data/backups/genome`, `data/economy`, `data/oracle`, `data/money-machine`), and attempts 1 outbound network call during plain `require()`.

4. **`#35 autonomy-spine.js` (`FAIL-F` — top-level `spine.start()`, hardcoded keypair write & event-loop hang on `require()`):**
   - Line 508 calls `spine.start()` at module load time.
   - Hardcodes `DIR = path.join(__dirname, '..', '..', 'data', 'autonomy')` (no env override) and writes `UNICORN_FINAL/data/autonomy/spine-ed25519.json` on plain `require()`.
   - Spawns **3 `setInterval` timers** on plain `require()` (**2 un-unref'd** via eagerly required `control-plane-agent.js` lines 157–158), causing `TIMEOUT/OPEN_LOOP` (>5s hang).

### PASS-P (2 modules)

1. **`#2 FutureCompatibilityBridge.js` (`PASS-P` — echo-only stub):**
   - Plain `require()` is clean (6ms), and `process()` / `getStatus()` return serializable objects, but the file consists of 207 lines of duplicated ownership comment headers followed by an 18-line stub whose `process(input)` simply echoes `{ status: 'operational', component: this.name, futureReady: true, input }` with no real schema/ABI compatibility logic. Honestly graded `PASS-P` (not a real functional module for promotion).
2. **`#4 academy/evolution.js` (`PASS-P` — offline sandbox lacks `better-sqlite3`):**
   - Plain `require()` is clean (7ms) and static exports (`PROTOCOL: 'AAEE/1.0'`, 3 `BANDIT_VARIANTS`, 3 `PROOF_QUIZ` questions) are valid, but DB-backed functions (`getBanditArms()`, etc.) throw `Cannot find module 'better-sqlite3'` (declared in `UNICORN_FINAL/package.json`, absent in offline sandbox). Re-verify in a `node_modules`-enabled CI/Finch environment.

### Isolation & Hygiene Findings (Non-Blocking for PASS-F, Logged for Follow-Up)

1. **Hardcoded repo-relative write paths without env overrides:**
   - `adi-core/registry.js` (and transitively `adi-core/self-improve.js`) hardcodes `UNICORN_FINAL/.data/adi-core-registry.json`.
   - `autonomy-spine.js` hardcodes `UNICORN_FINAL/data/autonomy/{spine-ed25519.json,decisions.jsonl,spine-state.json}`.
   - `autonomous-lead-hunter.js` hardcodes `UNICORN_FINAL/data/leads/{leads.json,state.json}` when `LEAD_HUNTER_PERSIST !== '0'`.
   - Transitive dependency modules invoked during functional calls (catalog/genome/marketing helpers) also attempted writes to `UNICORN_FINAL/data/commerce/enterprise-products.json`, `data/genome/events.jsonl`, `data/marketing/rss.xml`, and `data/marketing/outbound-ledger.jsonl`; all were intercepted and redirected to `os.tmpdir()` by the harness so zero repo files were modified.
2. **Constructor `mkdirSync` on plain `require()` when `ZEUS_STATE_DIR` is unset (zero files written):**
   - `autonomous-client-magnet/index.js` (`data/client-magnet`), `autonomous-service-provisioning/index.js` (`data/autonomous-services`), and `cognitive-evolution-genome/index.js` (`data/cognitive-evolution`) call `mkdirSync(..., { recursive: true })` inside their singleton constructors. All three respect `ZEUS_STATE_DIR` / module-specific `*_DATA_DIR` env overrides and write zero files on `require()`.
3. **Quantum-named module disposition (`MREG/1.0`):**
   - `#3 QuantumInternetProtocol.js` passed full Tier-1 functional verification (X25519 + HMAC-SHA256 node/link/verify roundtrip, explicitly setting `claimsQuantumChannel: false`, and confirming Finch's #1214 full export list). Per `MREG/1.0`, quantum-named classical simulations remain `prototype` with no hardware claim.

## Strongest Candidates for Future Prototype / Tier-2 Review

No registry promotions or Tier-2 changes are made in this PR. Among the **34 `PASS-F`** modules, the strongest production-grade candidates (clean plain `require()`, deterministic state/crypto roundtrips, explicit honesty invariants) are:

- **Autonomy governance & kill-switches:** `autonomy-innovations.js`, `autonomy-kill-switch.js`, `autonomy-public-routes.js`, `autonomyChain.js`, `boot-immortal-os.js`, `capability-factory.js`
- **Signed M2M / runtime / evolution engines:** `agent-prepaid-escrow.js` (`APEL/1.0`), `autonomous-m2m-commerce-engine/index.js` (`SMCE/1.0`, verified Ed25519 sign/verify + tamper rejection), `autonomous-runtime-immunity/index.js` (`ASRI/1.0`, verified Ed25519 immunity certificate), `cognitive-evolution-genome/index.js` (`CEGE/1.0`, verified Ed25519 ledger chain), `autonomous-service-provisioning/index.js` (`ASPE/1.0`), `autonomous-organism-orchestrator/index.js` (`AOSO/1.0`)
- **Growth / distribution / KPI / recovery loops:** `autonomous-client-magnet/index.js` (`ACME/1.0`), `autonomous-kpi-os.js` (`KPIOS/1.0`), `autonomous-organic-distribution.js` (`AODE/1.0`), `autonomous-research-syndicator.js` (`ARSP/1.0`), `autonomous-viral-strategy-os.js`, `autonomous-bd-engine.js`, `ai-sdr-agent.js`, `checkout-recovery-agent.js`, `autonomousGlobalDominanceEngine.js` (`WGC/1.0`), `autonomy-action-continuum-os.js` (`AACOS/1.0`)
- **ADI-Core & dispatchers:** `adi-core/adapter-gen.js`, `adi-core/discovery.js`, `adi-core/index.js`, `adi-core/provider-catalog.js`, `adi-core/router.js`, `adi-core/registry.js` (needs env override), `adi-core/self-improve.js`, `ai-auto-dispatcher.js`, `adaptiveEnginePool.js`, `AutonomousSpaceComputing.js`
