# Wave 2 Activation — Cluster B (Security / Integrity / Compliance & Proof) Tier-1 Functional Probe Report

- **Issue:** [#1197](https://github.com/ruffy80/ZeusAI/issues/1197)
- **Agent:** `antigravity` (`zone=backend`, branch `agent/antigravity/wave2-cluster-b`)
- **Reviewer:** `finch` (no self-merge)
- **Date:** 2026-12-24
- **Machine-readable evidence:** `UNICORN_FINAL/reports/wave2-cluster-b-probe-2026-12-24.json`

## Summary Totals

- **Total modules probed:** 30
- **PASS-F (full Tier-1 pass):** 24
- **PASS-P (partial pass):** 4
- **FAIL-F (failure):** 2

## Safety & Isolation Attestation

- Each module was probed in its own isolated Node.js child process (`v22.23.5`) with `DISABLE_SELF_MUTATION=1`, `SELF_CONSTRUCTION_APPLY=0`, `ZEUS_CRONS_DISABLED=1`, and temp-dir isolation for configurable state paths.
- Plain `require()` was tested separately without `NODE_ENV=test` (5s timeout) to detect top-level subsystem startup or event-loop hangs.
- **Extended safety filter enforced:** zero methods matching `restart|shutdown|reload|stop|delete|drop|send|pay|transfer` were called.
- **Zero production changes, zero registry changes, zero `witness/**` edits, zero Tier-2 promotions.**
- **Offline-npm sandbox note:** `UNICORN_FINAL/node_modules` was absent in this VM and `registry.npmjs.org` is blocked by sandbox egress (`EAI_AGAIN`), so modules requiring `jsonwebtoken`, `bcryptjs`, or `better-sqlite3` (all declared in `UNICORN_FINAL/package.json`) are honestly graded `PASS-P` where non-DB/stubbed paths were verified.

## Per-Module Verdicts & Evidence (30 Modules)

| # | Module (`UNICORN_FINAL/backend/modules/...`) | Verdict | Plain `require()` | Functions Called & Evidence |
|---|---|---|---|---|
| 1 | `adi-core/key-vault.js` | **PASS-F** | OK (1ms) | `maskKey`, `findKey`, `summarize` · **Roundtrip:** env->findKey->maskKey->summarize |
| 2 | `autonomy-guard.js` | **PASS-F** | OK (1ms) | `shouldScheduleCron`, `defaultLockState`, `withLeaderLock` · **Roundtrip:** acquire->run->release->idle |
| 3 | `complianceEngine.js` | **PASS-F** | OK (1ms) | `checkCompliance`, `generateReport`, `getStats` |
| 4 | `cryptoauth/index.js` | **PASS-P** | OK (10ms) | `handle(/manifest)`, `handle(/register)`, `handle(/login)`, `handle(/me)` · **Roundtrip:** register->challenge->Ed25519_sign->login->me · **Reason:** Offline sandbox lacks jsonwebtoken; verified full Ed25519 register->challenge->login->me roundtrip using HS256 stub |
| 5 | `defenseModule.js` | **PASS-F** | OK (7ms) | `generateQuantumKey`, `quantumEncrypt`, `analyzeThreats`, `secureInfrastructure`, `edgeRefusal` · *Note:* quantumEncrypt uses Node crypto AES-256-GCM with randomBytes(32) key (classical simulation, no decrypt method exported) |
| 6 | `iak/guardian-engines.js` | **PASS-F** | OK (2ms) | `start(stable)`, `getStatus` |
| 7 | `marketing-innovations/abuse-shield.js` | **PASS-F** | OK (7ms) | `record`, `risk`, `status` · **Roundtrip:** record(click+self_referral)->risk(elevated) |
| 8 | `memory-guardian.js` | **PASS-F** | OK (4ms) | `registerTrimmer`, `tick`, `getStatus` |
| 9 | `memory-pressure-guardian.js` | **PASS-F** | OK (1ms) | `registerCacheClearer`, `check`, `getStatus` · **Roundtrip:** sampler(overLimit)->check->cacheClearerRun |
| 10 | `moduleIdentity.js` | **PASS-F** | OK (8ms) | `ensure`, `attest`, `verify` · **Roundtrip:** ensure->attest->verify(true)->tamper(false) |
| 11 | `proof-of-delivery-ledger.js` | **PASS-F** | OK (8ms) | `recordDelivery`, `verifyChain`, `list`, `getStatus` · **Roundtrip:** recordDelivery(x2)->verifyChain(hash-linked) |
| 12 | `proof-of-margin-exchange.js` | **PASS-F** | OK (7ms) | `collectExchangeItems`, `attestSku`, `verifyAttestation`, `createQuote`, `getStatus` · **Roundtrip:** collectExchangeItems->attestSku->verifyAttestation(true)->createQuote |
| 13 | `qrDigitalIdentity.js` | **FAIL-F** | OK (6ms) | `generateIdentity`, `sign`, `verify`, `getAllIdentities` · *Note:* Classical HMAC simulation labelled CRYSTALS-Dilithium (simulated) · **Defect:** sign() computes HMAC-SHA512 with identity.privateKey while verify() computes HMAC-SHA512 with publicKey (two unrelated randomBuffers), so verify() always returns valid:false on legitimate signatures |
| 14 | `sale-search-witness.js` | **PASS-F** | OK (1ms) | `queryPages`, `indexablePaths`, `render`, `viewCount`, `status` · **Roundtrip:** fixtureQuery->render(200)->viewCount |
| 15 | `social-orchestrator/health-guardian.js` | **PASS-F** | OK (2ms) | `checkResources`, `checkDb`, `checkDocker`, `runOnce(dryRun)` |
| 16 | `sovereignAccessGuardian.js` | **PASS-P** | FAIL (node:internal/modules/cjs/loader:1433 |   throw ) | `setupTOTP`, `enableBiometric`, `authenticate`, `verifySession`, `getStatus` · **Roundtrip:** setupTOTP+enableBiometric->authenticate->verifySession · **Reason:** Offline sandbox lacks bcryptjs (declared in package.json); verified full TOTP+biometric+session roundtrip using bcryptjs stub |
| 17 | `sovereign_innovations/aiSovereignIdentityMesh.js` | **PASS-F** | OK (6ms) | `createIdentity`, `verifyIdentity`, `federate`, `getStatus` · **Roundtrip:** createIdentity(Ed25519)->sign->verifyIdentity(true)->tamper(false)->federate |
| 18 | `unicorn-case-study-proof-engine.js` | **PASS-F** | OK (1ms) | `list`, `getStatus` |
| 19 | `unicornGuardian.js` | **FAIL-F** | FAIL (ETIMEDOUT_ON_REQUIRE) | none · **Error:** ETIMEDOUT_ON_REQUIRE |
| 20 | `valueProofLedger.js` | **PASS-F** | OK (7ms) | `record`, `verify`, `totals`, `listForTenant`, `getStatus` · **Roundtrip:** record->verify(true)->listForTenant |
| 21 | `web3Identity.js` | **PASS-F** | OK (7ms) | `verify(evm)`, `verify(btc)`, `verify(invalid)`, `process`, `getStatus` |
| 22 | `witness/contracts.js` | **PASS-P** | OK (10ms) | `getOffer`, `offerForQuery`, `publicKeyBase64`, `findDeliveryForOffer`, `listWitnesses` · **Reason:** Non-DB contract functions (getOffer, offerForQuery, publicKeyBase64, findDeliveryForOffer) passed; openDb() requires better-sqlite3 which is absent in offline sandbox (Cannot find module 'better-sqlite3') |
| 23 | `witness/delivery.js` | **PASS-F** | OK (10ms) | `publishFromInvoice(mock)`, `publishFromInvoice(valid)` |
| 24 | `witness/gsc.js` | **PASS-F** | OK (1ms) | `fetchQueries(fixture)`, `fetchQueries(unconfigured)` |
| 25 | `witness/index.js` | **PASS-P** | OK (11ms) | `publicKeyBase64`, `getOffer`, `proofOfFixDocs`, `testEmptyState` · **Reason:** Non-DB exports (publicKeyBase64, getOffer, proofOfFixDocs) passed; testEmptyState/testSignedFixture require better-sqlite3 absent in offline sandbox (Cannot find module 'better-sqlite3') |
| 26 | `witness/render.js` | **PASS-F** | OK (8ms) | `renderHTML([])`, `renderHTML([signed])`, `renderOne(signed)` |
| 27 | `witness/routes.js` | **PASS-F** | OK (12ms) | `proofOfFixDocs`, `citationBlock`, `getOffer`, `mount`, `syncNow` |
| 28 | `witness/signer.js` | **PASS-F** | OK (7ms) | `signContract`, `verifyContract`, `publicKeyBase64` · **Roundtrip:** signContract(Ed25519)->verifyContract(true)->tamper(false) |
| 29 | `world-standard/proof-of-outcome-protocol.js` | **PASS-F** | OK (8ms) | `openEscrow`, `attachDelivery`, `runProbes`, `release`, `getStatus` · **Roundtrip:** openEscrow->attachDelivery->runProbes->release |
| 30 | `zk-revenue-proof.js` | **PASS-F** | OK (7ms) | `configure`, `process(generate)`, `process(verify)`, `getStatus` · **Roundtrip:** generate->verify(true) |

## Named Defects

1. **`qrDigitalIdentity.js` (`FAIL-F` — signature verification defect):** `sign(userId, message)` computes HMAC-SHA512 using `identity.privateKey`, whereas `verify(publicKey, message, signature)` computes HMAC-SHA512 using `publicKey` (two independent `crypto.randomBytes` buffers). Legitimate signatures always fail `verify()` (`valid: false`). Also uses classical HMAC labelled `CRYSTALS-Dilithium (simulated)`.
2. **`unicornGuardian.js` (`FAIL-F` — `ETIMEDOUT_ON_REQUIRE` + top-level `start()`):** Line 218 invokes `start()` on `require()`, calling `ensureLedger()` (writes `data/guardian/guardian-ledger.json` on load) and eagerly requiring 30+ sub-modules at top-level, causing `require()` to hang past 5s and violating the Tier-1 rule that plain `require()` must not start subsystems.
3. **`witness/index.js` vs `witness/render.js` (stale assertion — reported only, `witness/**` untouched):** `witness/index.js` `testEmptyState()` checks for `'0 contracts signed. This page will populate only when Search Console returns real query rows. No data is fabricated.'`, whereas `witness/render.js` `renderHTML([])` renders `'0 signed records stored yet.'`.
4. **Hardcoded `DATA_DIR` without env override (isolation defect):** `cryptoauth/index.js` (`data/cryptoauth`), `valueProofLedger.js` (`data/value-proof`), and `adi-core/key-vault.js` (`.data`) hardcode repo-relative paths without env overrides, unlike `proof-of-delivery-ledger.js` (`POD_LEDGER_PATH`) or `proof-of-margin-exchange.js` (`POMX_DATA_DIR`).

## Real Tier-2 Candidates

Strongest Cluster B candidates for future Tier-2 promotion (live route + CI tests + public proof):
- **Witness & Proof-of-Fix core (`witness/signer.js`, `witness/render.js`, `witness/routes.js`, `witness/delivery.js`, `witness/gsc.js`, plus `witness/contracts.js` & `witness/index.js` once verified with `better-sqlite3` in CI):** Real Ed25519 signing/verification, audit chain, and live `/witness` routes.
- **`proof-of-delivery-ledger.js`:** Clean hash-chained JSONL ledger with `verifyChain()` roundtrip and `POD_LEDGER_PATH` override.
- **`proof-of-margin-exchange.js` (`PoMX/1.0`):** Clean SKU margin attestation, `verifyAttestation()`, and quote generation.
- **`zk-revenue-proof.js`:** Honest HMAC-signed aggregate revenue attestation (`proofSemantics: HMAC-signed aggregate attestation; not zero-knowledge`) with `configure()` DI and `generate`/`verify` roundtrip.
- **`world-standard/proof-of-outcome-protocol.js` (`PoOP/1.0`):** Full `openEscrow -> attachDelivery -> runProbes -> release` state machine.
- **`moduleIdentity.js` & `sovereign_innovations/aiSovereignIdentityMesh.js`:** Clean DID + HMAC/Ed25519 identity attestations and verification.
- **`autonomy-guard.js`, `memory-guardian.js`, `memory-pressure-guardian.js`, `marketing-innovations/abuse-shield.js`, `complianceEngine.js`:** Clean, deterministic runtime/security guards with zero `require()` side effects.
