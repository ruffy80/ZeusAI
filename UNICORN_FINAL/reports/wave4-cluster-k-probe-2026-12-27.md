# Wave 4 Execution — Cluster K (Connectors, Integrations, APIs, Notifications & Cloud) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-012` (prep: `WP-011`, `docs/wave4-cluster-f-c-k-prep.md`)
- **Issue:** [#1327](https://github.com/ruffy80/ZeusAI/issues/1327)
- **Generated:** 2026-12-27T10:36:19.264Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 34 |
| **PASS-F** (clean require + functional proof) | **31** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **2** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **1** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (1)

| # | Module | Reason |
|---:|---|---|
| 11 | `global-api-gateway.js` | intervals_on_require(1) |

## Full Per-Module Results (34)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `aethermail-continuum-os.js` | **PASS-F** | 6 | `getStatus, process, tick` | clean_require_and_functional |
| 2 | `api-docs.js` | **PASS-F** | 1 | `extractRoutes` | clean_require_and_functional |
| 3 | `aws-auto-healer.js` | **PASS-F** | 1 | `getStatus, status` | clean_require_and_functional |
| 4 | `azure-cost-optimizer.js` | **PASS-F** | 1 | `getStatus, status` | clean_require_and_functional |
| 5 | `cloud-providers.js` | **PASS-F** | 1 | `awsAutoHeal, azureSecurityScan` | clean_require_and_functional |
| 6 | `cryptoBridge/index.js` | **PASS-F** | 2 | `health, mount` | clean_require_and_functional |
| 7 | `domainAutomationManager.js` | **PASS-F** | 1 | `getStatus, process, init` | clean_require_and_functional |
| 8 | `enterprisePartnership.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 9 | `gcp-cost-optimizer.js` | **PASS-F** | 1 | `getStatus, status` | clean_require_and_functional |
| 10 | `giantIntegrationFabric.js` | **PASS-F** | 1 | `getStatus, list, stats` | clean_require_and_functional |
| 11 | `global-api-gateway.js` | **FAIL-F** | 2 | `getStatus` | intervals_on_require(1) |
| 12 | `improvements-pack/webhook-idempotency.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 13 | `integrations/cloud-migration-wrapper.js` | **PASS-F** | 1 | `getStatus, init` | clean_require_and_functional |
| 14 | `integrations/index.js` | **PASS-F** | 1 | `init` | clean_require_and_functional |
| 15 | `notificationMesh/bridge.js` | **PASS-F** | 1 | `deliverMail, adapt` | clean_require_and_functional |
| 16 | `notificationMesh/channels/nostr.js` | **PASS-F** | 2 | `relays, publicContent` | clean_require_and_functional |
| 17 | `notificationMesh/channels/smtp-fallback.js` | **PASS-F** | 0 | `exports_object` | clean_require_and_functional |
| 18 | `notificationMesh/channels/webpush.js` | **PASS-F** | 1 | `lookupSubscription` | clean_require_and_functional |
| 19 | `notificationMesh/channels/websocket.js` | **PASS-F** | 1 | `ensureServer, port` | clean_require_and_functional |
| 20 | `notificationMesh/index.js` | **PASS-F** | 2 | `getStatus, verify` | clean_require_and_functional |
| 21 | `notificationMesh/receipt.js` | **PASS-F** | 1 | `saveReceipt, getReceipt` | clean_require_and_functional |
| 22 | `notificationMesh/routes.js` | **PASS-F** | 2 | `mount` | clean_require_and_functional |
| 23 | `notificationMesh/signing.js` | **PASS-F** | 0 | `signNotification, verifyNotification` | clean_require_and_functional |
| 24 | `notificationMesh/test.js` | **PASS-P** | 1 | `-` | missing_npm_dep_in_sandbox: ws, ws |
| 25 | `score/ledgerBridge.js` | **PASS-F** | 1 | `record` | clean_require_and_functional |
| 26 | `score/routes.js` | **PASS-F** | 7 | `mount` | clean_require_and_functional |
| 27 | `score/snmBridge.js` | **PASS-F** | 1 | `notify, publishNostr` | clean_require_and_functional |
| 28 | `telegram-credential-continuum.js` | **PASS-F** | 1 | `isRealSecret, sanctumFiles` | clean_require_and_functional |
| 29 | `telegram-mobdial-os.js` | **PASS-F** | 3 | `getStatus, process, tick` | clean_require_and_functional |
| 30 | `telegram-profit-group-os.js` | **PASS-F** | 4 | `getStatus, process, tick` | clean_require_and_functional |
| 31 | `telegram-world-spread.js` | **PASS-F** | 1 | `offerUrl, shareUrl` | clean_require_and_functional |
| 32 | `universal-interchain-nexus.js` | **PASS-F** | 2 | `getStatus, process, init` | clean_require_and_functional |
| 33 | `universalAIConnector.js` | **PASS-P** | 2 | `getStatus, getStats` | missing_npm_dep_in_sandbox: axios, axios |
| 34 | `zacAlertChannel.js` | **PASS-F** | 0 | `getStatus` | clean_require_and_functional |
