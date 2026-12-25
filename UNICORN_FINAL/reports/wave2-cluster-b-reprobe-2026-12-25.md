# Wave 2 Re-Probe — Cluster B Tier-1, with node_modules (Finch, 2026-12-25)

- **Agent:** `finch` (coordinator re-probe; Antigravity ran the original Wave 2 probe, PR #1215)
- **Environment:** production server, deployed release md5-identical to GitHub `main` for all probed files, Node v22.23.2, `node_modules` present (`jsonwebtoken`, `bcryptjs`, `better-sqlite3` confirmed). Probes ran in an isolated shadow copy of the release (no production data written), one child process per module per check, safety flags `DISABLE_SELF_MUTATION=1`, `ENABLE_SELF_CONSTRUCTION=0`, `SELF_CONSTRUCTION_APPLY=0`, `NODE_ENV=test`, `ZEUS_CRONS_DISABLED=1`.
- **Safety filter:** zero calls to methods matching `restart|shutdown|reload|stop|delete|drop|send|pay|transfer`.
- **Scope:** the 28 non-FAIL modules of the Wave 2 probe (24 PASS-F + 4 PASS-P). The 2 FAIL-F (`qrDigitalIdentity.js`, `unicornGuardian.js`) were out of scope.

## Totals

- **Re-probed:** 28
- **PASS-F:** 27 (24 re-confirmed + 3 of 4 sandbox PASS-P resolved)
- **PASS-P:** 1 (`witness/index.js` — see below)
- **FAIL-F:** 0

## PASS-P resolutions

- **`cryptoauth/index.js`** — PASS-P resolved: with real jsonwebtoken present, the full register->challenge->Ed25519 sign->login->/me roundtrip passed end-to-end (login 200, /me returns the registered userId) and _signToken/_verifyToken roundtrip verified with the real HS256 JWT path — no stub.
- **`sovereignAccessGuardian.js`** — PASS-P resolved: plain require() now succeeds (6-7ms, 0 handles) with real bcryptjs; full setupTOTP + enableBiometric -> authenticate (bcrypt password + real TOTP + biometric) -> verifySession roundtrip passed (session user probe-admin).
- **`witness/contracts.js`** — PASS-P resolved: with real better-sqlite3, the DB-backed path runs (listWitnesses returned existing rows); getOffer/offerForQuery/publicKeyBase64/findDeliveryForOffer all match the Wave 2 non-DB evidence.
- **`witness/index.js`** — Remains PASS-P (NOT promoted): all exports callable and testSignedFixture() passes with real better-sqlite3, but testEmptyState() still returns false — the module's own empty-state assertion expects the copy "0 contracts signed. This page will populate only when Search Console returns real query rows. No data is fabricated." while witness/render.js renders different empty-state copy (already reported in the Wave 2 probe). A module whose own self-test fails is not a full Tier-1 pass.

## Per-module evidence

| Module | Was | Now | Plain require | Functional evidence (abridged) |
|---|---|---|---|---|
| `adi-core/key-vault.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"masked": "sk-t***def", "foundAlias": "ZEUS_PROBE_TEST_KEY", "withKeys": 1} |
| `autonomy-guard.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"sched": {"ok": false, "reason": "test"}, "ran": true} |
| `complianceEngine.js` | PASS-F | **PASS-F** | ok 0ms, 0 handles | {"passed": true, "violations": 0, "activeRegulations": 4, "hasReport": true} |
| `cryptoauth/index.js` | PASS-P | **PASS-F** | ok 46ms, 0 handles | {"manifestStatus": 200, "userId": "zid_72b9133653d99d097f380cb5d90d353d", "loginOk": true, "loginStatus": 200, "meJson": {"ok": true, "userId": "zid_72b9133653d99d097f380cb5d90d353… |
| `defenseModule.js` | PASS-F | **PASS-F** | ok 4ms, 0 handles | {"keyBytes": 32, "encKeys": ["recipientId", "encrypted", "iv", "tag"], "threatLevel": "low", "securityScore": 92, "edgeOk": true} |
| `iak/guardian-engines.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"status": {"status": "FULLY_AUTONOMOUS", "mode": "stable", "uptime": 0, "uptimeHuman": "0h 0m 0s", "startedAt": "2026-12-25T06:32:46.834Z", "engines": {"selfHealing": {"active": t… |
| `marketing-innovations/abuse-shield.js` | PASS-F | **PASS-F** | ok 4ms, 0 handles | {"r1": {"ok": true, "suspect": false}, "r2": {"ok": true, "suspect": true, "reason": "self_referral", "fp": "f1bb54d1f5c1f80c"}, "riskScore": 0.5, "events": 2} |
| `memory-guardian.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"registered": 1, "pressure": false, "samplesHeld": 1} |
| `memory-pressure-guardian.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"overLimit": true, "clearersRun": [{"name": "probe", "ok": true, "result": null}], "regOk": true, "checkSane": true, "clearedFlag": true, "status": true} |
| `moduleIdentity.js` | PASS-F | **PASS-F** | ok 4ms, 0 handles | {"did": "did:zeus:45aec6049d9b75ef89f33846", "valid": true, "tamperedValid": false} |
| `proof-of-delivery-ledger.js` | PASS-F | **PASS-F** | ok 5ms, 0 handles | {"count": 2, "valid": true, "statusOk": true} |
| `proof-of-margin-exchange.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"itemCount": 1, "sku": "instant-website-audit", "valid": true, "quoteId": "pomx_q_a14ba1d81410efd4", "totalUsd": 29, "statusOk": true} |
| `sale-search-witness.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"pages": 0, "paths": 1, "renderedStatus": 404, "renderedIndexStatus": 200, "views": 0, "protocol": "SSW/1.0"} |
| `social-orchestrator/health-guardian.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"res": {"ok": false, "memoryUsedPct": 27.51, "cpuLoadPct": 100, "thresholds": {"memWarnPct": 80, "cpuWarnPct": 80}}, "db": {"ok": false, "exists": false, "path": "/tmp/reprobe-app… |
| `sovereignAccessGuardian.js` | PASS-P | **PASS-F** | ok 7ms, 0 handles | {"authOk": true, "sessionUser": "probe-admin", "activeSessions": 1, "totpEnabled": 1} |
| `sovereign_innovations/aiSovereignIdentityMesh.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"id": "did:key:z6fab830d6e09195e97ef52e49cbada99", "valid": true, "tampered": false, "federated": "success", "identities": 1} |
| `unicorn-case-study-proof-engine.js` | PASS-F | **PASS-F** | ok 0ms, 0 handles | {"listOk": true, "cases": 0, "statusOk": true} |
| `valueProofLedger.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"eventId": "val_b12cc4873a399cc0", "verified": true, "totalValueUsd": 49, "tenantCount": 1, "statusOk": true} |
| `web3Identity.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"evmDid": "did:unicorn:evm:cdc8bad4adfd29fc", "btcDid": "did:unicorn:btc:31a9d2e8a70a091d", "badValid": false, "validations": 4} |
| `witness/contracts.js` | PASS-P | **PASS-F** | ok 4ms, 0 handles | {"offerId": "instant-website-audit", "qOfferId": "instant-website-audit", "pubLen": 60, "deliv": null, "witnessCount": 3} |
| `witness/delivery.js` | PASS-F | **PASS-F** | ok 5ms, 0 handles | {"mockIgnored": null, "hash": "d122cffbefd8c460d412188cecbfd26a52d13db0af5e019be68913c0e35c2615", "url": "/deliveries/ord_probe_123/delivery.md"} |
| `witness/gsc.js` | PASS-F | **PASS-F** | ok 1ms, 0 handles | {"rowsFix": [{"query": "example.com audit", "clicks": 3, "impressions": 20}], "rowsEmpty": []} |
| `witness/index.js` | PASS-P | **PASS-P** | ok 6ms, 0 handles | {"pubLen": 60, "offerId": "instant-website-audit", "docsOk": true, "emptyState": false, "signedFixture": true} |
| `witness/render.js` | PASS-F | **PASS-F** | ok 6ms, 0 handles | {"emptyLen": 5165, "listLen": 6201, "oneLen": 5270} |
| `witness/routes.js` | PASS-F | **PASS-F** | ok 7ms, 0 handles | {"routeCount": 14, "docsOk": true, "offerId": "instant-website-audit", "citeLen": 221, "sync": {"created": 0, "skipped": 0, "errors": 0, "message": "no real data yet"}} |
| `witness/signer.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"kid": "34cf28d1bfa6e7ee", "valid": true, "tamperedValid": false, "pubLen": 60} |
| `world-standard/proof-of-outcome-protocol.js` | PASS-F | **PASS-F** | ok 5ms, 0 handles | {"escrowId": "poop_25191220b5426f8f", "attachOk": true, "probesPassed": true, "status": "released"} |
| `zk-revenue-proof.js` | PASS-F | **PASS-F** | ok 3ms, 0 handles | {"genOk": true, "proofKind": "zk-revenue-proof-v1", "satisfies": true, "verified": true, "statusOk": true} |

Machine-readable evidence: `wave2-cluster-b-reprobe-2026-12-25.json` (same directory).

Registry effect (separate PR, PR #1202 mechanism): the 27 PASS-F rows move `dormant` → `prototype` with reason `tier1_functional_probe_pass_2026-12-25` and Tier-1 evidence attached. No Tier-2/`live` promotions. New registry counts: live 2, prototype 87, dormant 500, shim 337 (total 926).
