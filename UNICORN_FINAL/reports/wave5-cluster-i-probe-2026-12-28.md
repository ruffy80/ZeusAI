# Wave 5 Execution — Cluster I (Tenants, Enterprise, Foundation & Platform Ops) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-014` (prep: `WP-013`, `docs/wave5-cluster-h-i-j-prep.md`)
- **Issue:** [#1366](https://github.com/ruffy80/ZeusAI/issues/1366)
- **Generated:** 2026-12-28T07:15:07.423Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 18 |
| **PASS-F** (clean require + functional proof) | **16** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **0** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **2** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (2)

| # | Module | Reason |
|---:|---|---|
| 1 | `admin-panel.js` | intervals_on_require(3) |
| 16 | `tenant-gateway.js` | intervals_on_require(1) |

## Full Per-Module Results (18)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `admin-panel.js` | **FAIL-F** | 21 | `exports_object` | intervals_on_require(3) |
| 2 | `capabilityTokens.js` | **PASS-F** | 1 | `listActors` | clean_require_and_functional |
| 3 | `enterprise-standard-os.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 4 | `executiveDashboard.js` | **PASS-F** | 5 | `getStats` | clean_require_and_functional |
| 5 | `iak/request-clock.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 6 | `iak/universal-module-atlas.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 7 | `improvements-pack/tenant-key-rotation.js` | **PASS-F** | 1 | `listScheduledRevocations` | clean_require_and_functional |
| 8 | `live-action-receipts.js` | **PASS-F** | 1 | `snapshot` | clean_require_and_functional |
| 9 | `live-honesty-os.js` | **PASS-F** | 1 | `getStatus, process, tick` | clean_require_and_functional |
| 10 | `mission-control.js` | **PASS-F** | 1 | `getSnapshot` | clean_require_and_functional |
| 11 | `native-capability-desk.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 12 | `platform-foundation.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 13 | `pre-keys-activation.js` | **PASS-F** | 0 | `getStatus, discovery` | clean_require_and_functional |
| 14 | `provisioning-engine.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 15 | `tenant-engine.js` | **PASS-F** | 3 | `exports_object` | clean_require_and_functional |
| 16 | `tenant-gateway.js` | **FAIL-F** | 10 | `getStatus` | intervals_on_require(1) |
| 17 | `tenant-manager.js` | **PASS-F** | 3 | `getStatus` | clean_require_and_functional |
| 18 | `tenant-provisioning.js` | **PASS-F** | 4 | `getStatus, listProvisions` | clean_require_and_functional |
