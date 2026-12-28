# Wave 5 Execution — Cluster H (Infrastructure, Deploy, Runtime Resilience & Observability) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-014` (prep: `WP-013`, `docs/wave5-cluster-h-i-j-prep.md`)
- **Issue:** [#1366](https://github.com/ruffy80/ZeusAI/issues/1366)
- **Generated:** 2026-12-28T07:15:09.316Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 37 |
| **PASS-F** (clean require + functional proof) | **30** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **2** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **5** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (5)

| # | Module | Reason |
|---:|---|---|
| 11 | `global-failover.js` | intervals_on_require(1) |
| 12 | `global-load-balancer.js` | intervals_on_require(1) |
| 24 | `module-performance-ranker.js` | intervals_on_require(1) |
| 27 | `observability.js` | intervals_on_require(1) |
| 32 | `rollback-engine.js` | fs_writes_on_require(1): mkdirSync:/home/antigravity/ruffy80/ZeusAI/UNICORN_FINAL/snapshots/runtime |

## Full Per-Module Results (37)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `ModuleLoader.js` | **PASS-F** | 0 | `getStatus, getAvailableModules` | clean_require_and_functional |
| 2 | `auto-restart.js` | **PASS-F** | 1 | `getStatus, run` | clean_require_and_functional |
| 3 | `autoDeploy.js` | **PASS-P** | 2 | `getStatus, process` | missing_npm_dep_in_sandbox: simple-git, chokidar, dotenv |
| 4 | `canary-controller.js` | **PASS-F** | 2 | `getStatus, evaluate` | clean_require_and_functional |
| 5 | `circuit-breaker.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 6 | `configurationManager.js` | **PASS-F** | 11 | `getStatus` | clean_require_and_functional |
| 7 | `crash-notifier.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 8 | `deepseek-governor.js` | **PASS-F** | 2 | `getStatus` | clean_require_and_functional |
| 9 | `disaster-recovery.js` | **PASS-F** | 5 | `getStatus, process` | clean_require_and_functional |
| 10 | `forward-only-safety.js` | **PASS-F** | 3 | `getStatus` | clean_require_and_functional |
| 11 | `global-failover.js` | **FAIL-F** | 2 | `getStatus` | intervals_on_require(1) |
| 12 | `global-load-balancer.js` | **FAIL-F** | 4 | `listRegions` | intervals_on_require(1) |
| 13 | `improvements-pack/index.js` | **PASS-F** | 5 | `handle` | clean_require_and_functional |
| 14 | `improvements-pack/internal-health.js` | **PASS-F** | 1 | `buildHealth` | clean_require_and_functional |
| 15 | `improvements-pack/rate-limit-ip.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 16 | `improvements-pack/snapshot-cache.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 17 | `innovations-50y/crypto-agility.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 18 | `innovations-50y/did-web.js` | **PASS-F** | 0 | `status, buildDidDocument` | clean_require_and_functional |
| 19 | `innovations-50y/index.js` | **PASS-F** | 9 | `handle` | clean_require_and_functional |
| 20 | `innovations-50y/manifest-merkle.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 21 | `innovations-50y/otel-tracer.js` | **PASS-F** | 1 | `status, recent` | clean_require_and_functional |
| 22 | `innovations-50y/sbom-cyclonedx.js` | **PASS-F** | 1 | `buildSbom` | clean_require_and_functional |
| 23 | `merkle-anchor.js` | **PASS-F** | 1 | `latest` | clean_require_and_functional |
| 24 | `module-performance-ranker.js` | **FAIL-F** | 3 | `getStatus` | intervals_on_require(1) |
| 25 | `mutation-sandbox.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express |
| 26 | `never-down-kernel.js` | **PASS-F** | 1 | `getStatus, process` | clean_require_and_functional |
| 27 | `observability.js` | **FAIL-F** | 2 | `getMetrics` | intervals_on_require(1) |
| 28 | `oob-deploy.js` | **PASS-F** | 1 | `isEnabled` | clean_require_and_functional |
| 29 | `polish-pack/index.js` | **PASS-F** | 1 | `handle` | clean_require_and_functional |
| 30 | `predictive-scaler.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 31 | `quarantineBuffer.js` | **PASS-F** | 1 | `stats, list` | clean_require_and_functional |
| 32 | `rollback-engine.js` | **FAIL-F** | 1 | `getStatus` | fs_writes_on_require(1): mkdirSync:/home/antigravity/ruffy80/ZeusAI/UNICORN_FINAL/snapshots/runtime |
| 33 | `route-cache.js` | **PASS-F** | 1 | `getStats, getCacheStatus` | clean_require_and_functional |
| 34 | `safe-apply-os.js` | **PASS-F** | 1 | `getStatus, process` | clean_require_and_functional |
| 35 | `self-documenter.js` | **PASS-F** | 2 | `getStatus, process` | clean_require_and_functional |
| 36 | `shadow-tester.js` | **PASS-F** | 2 | `getMetrics` | clean_require_and_functional |
| 37 | `validate_manifests.js` | **PASS-F** | 1 | `validateAllManifests` | clean_require_and_functional |
