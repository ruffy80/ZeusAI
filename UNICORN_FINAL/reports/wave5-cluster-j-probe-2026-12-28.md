# Wave 5 Execution — Cluster J (Legal, Governance & Industry Verticals) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-014` (prep: `WP-013`, `docs/wave5-cluster-h-i-j-prep.md`)
- **Issue:** [#1366](https://github.com/ruffy80/ZeusAI/issues/1366)
- **Generated:** 2026-12-28T07:15:10.021Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 14 |
| **PASS-F** (clean require + functional proof) | **12** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **1** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **1** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (1)

| # | Module | Reason |
|---:|---|---|
| 7 | `globalEnergyCarbonTrader.js` | intervals_on_require(1) |

## Full Per-Module Results (14)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `aiWorkforce.js` | **PASS-F** | 1 | `getStats` | clean_require_and_functional |
| 2 | `autonomousLegalEntity.js` | **PASS-F** | 0 | `getStatus` | clean_require_and_functional |
| 3 | `aviationModule.js` | **PASS-F** | 0 | `exports_object` | clean_require_and_functional |
| 4 | `carbonExchange.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 5 | `energyGrid.js` | **PASS-F** | 1 | `getStats` | clean_require_and_functional |
| 6 | `energyTrading.js` | **PASS-F** | 1 | `getStatus, process` | clean_require_and_functional |
| 7 | `globalEnergyCarbonTrader.js` | **FAIL-F** | 1 | `getStatus` | intervals_on_require(1) |
| 8 | `governmentModule.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 9 | `healthcareAI.js` | **PASS-F** | 0 | `getStatus, process` | clean_require_and_functional |
| 10 | `industryOS.js` | **PASS-F** | 2 | `getStatus, list` | clean_require_and_functional |
| 11 | `legalContract.js` | **PASS-F** | 0 | `getStats` | clean_require_and_functional |
| 12 | `legalFortress.js` | **PASS-P** | 5 | `getStatus` | missing_npm_dep_in_sandbox: axios, node-cron, nodemailer, qrcode, better-sqlite3 |
| 13 | `riskAnalyzer.js` | **PASS-F** | 1 | `getStats` | clean_require_and_functional |
| 14 | `telecomModule.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
