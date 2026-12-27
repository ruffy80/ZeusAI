# Wave 4 Execution — Cluster F (Growth, Marketing, SEO, Content, Social & Academy) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-012` (prep: `WP-011`, `docs/wave4-cluster-f-c-k-prep.md`)
- **Issue:** [#1327](https://github.com/ruffy80/ZeusAI/issues/1327)
- **Generated:** 2026-12-27T10:36:00.921Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 67 |
| **PASS-F** (clean require + functional proof) | **48** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **8** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **11** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (11)

| # | Module | Reason |
|---:|---|---|
| 5 | `academy/signals.js` | functional_error: getEducationalSignals: ENOENT: no such file or directory, open '/opt/zeusai/state/snm_private.key' |
| 10 | `autoViralGrowth.js` | intervals_on_require(1) |
| 17 | `growth-engine.js` | intervals_on_require(3), fs_write_on_require(1) |
| 31 | `marketing-innovations/index.js` | intervals_on_require(3), fs_write_on_require(6) |
| 37 | `marketing-innovations/self-innovation-loop.js` | intervals_on_require(1), fs_write_on_require(6) |
| 39 | `marketing-innovations/viral-coefficient-monitor.js` | intervals_on_require(2), fs_write_on_require(6) |
| 44 | `predictive-market-intelligence.js` | intervals_on_require(1) |
| 48 | `sentiment-analysis-engine.js` | intervals_on_require(1) |
| 55 | `social-orchestrator/service-broadcast.js` | fs_write_on_require(1) |
| 57 | `social-orchestrator/social-surface.js` | fs_write_on_require(1) |
| 63 | `unicornGrowth.js` | intervals_on_require(2) |

## Full Per-Module Results (67)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `academy/certificates.js` | **PASS-F** | 2 | `issueCertificate, notarizeTradeThesis` | clean_require_and_functional |
| 2 | `academy/index.js` | **PASS-F** | 6 | `getCampuses, getCampusById` | clean_require_and_functional |
| 3 | `academy/lessons.js` | **PASS-F** | 2 | `getCampuses, getCampusById` | clean_require_and_functional |
| 4 | `academy/routes.js` | **PASS-F** | 7 | `mount` | clean_require_and_functional |
| 5 | `academy/signals.js` | **FAIL-F** | 2 | `-` | functional_error: getEducationalSignals: ENOENT: no such file or directory, open '/opt/zeusai/state/snm_private.key' |
| 6 | `academy/tutor.js` | **PASS-F** | 2 | `askAiTutor` | clean_require_and_functional |
| 7 | `acquisition-engine.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 8 | `auto-marketing.js` | **PASS-F** | 2 | `getStatus, process, init` | clean_require_and_functional |
| 9 | `auto-trend-analyzer.js` | **PASS-F** | 2 | `getStatus, process, analyze` | clean_require_and_functional |
| 10 | `autoViralGrowth.js` | **FAIL-F** | 6 | `exports_object` | intervals_on_require(1) |
| 11 | `brand-spectrum-os.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 12 | `conversion-intelligence-layer.js` | **PASS-F** | 4 | `getStatus, run` | clean_require_and_functional |
| 13 | `conversion-truth-layer.js` | **PASS-F** | 1 | `getStatus, process` | clean_require_and_functional |
| 14 | `expansion-engine.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 15 | `funnel-intelligence.js` | **PASS-F** | 1 | `summary` | clean_require_and_functional |
| 16 | `global-referral-loop.js` | **PASS-F** | 0 | `getStatus, process` | clean_require_and_functional |
| 17 | `growth-engine.js` | **FAIL-F** | 13 | `getRevenueShareOffer, applyForRevenueShare` | intervals_on_require(3), fs_write_on_require(1) |
| 18 | `improvements-pack/funnel-tracker.js` | **PASS-F** | 1 | `summary` | clean_require_and_functional |
| 19 | `innovation/neuroUx.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 20 | `lead-intelligence.js` | **PASS-F** | 1 | `stats` | clean_require_and_functional |
| 21 | `marketAnalytics.js` | **PASS-F** | 2 | `getStatus, process, tick` | clean_require_and_functional |
| 22 | `marketing-innovations/admin-toggle.js` | **PASS-F** | 0 | `status` | clean_require_and_functional |
| 23 | `marketing-innovations/affiliate-revenue.js` | **PASS-F** | 1 | `verify` | clean_require_and_functional |
| 24 | `marketing-innovations/attribution.js` | **PASS-F** | 1 | `summary` | clean_require_and_functional |
| 25 | `marketing-innovations/bandit-optimizer.js` | **PASS-F** | 1 | `summary` | clean_require_and_functional |
| 26 | `marketing-innovations/content-multichannel.js` | **PASS-F** | 1 | `generateMultiChannel, listChannels` | clean_require_and_functional |
| 27 | `marketing-innovations/dashboard.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 28 | `marketing-innovations/engagement-bot.js` | **PASS-F** | 2 | `status` | clean_require_and_functional |
| 29 | `marketing-innovations/growth-experiments.js` | **PASS-F** | 1 | `status, list, create` | clean_require_and_functional |
| 30 | `marketing-innovations/i18n-amplifier.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 31 | `marketing-innovations/index.js` | **FAIL-F** | 15 | `getStatus` | intervals_on_require(3), fs_write_on_require(6) |
| 32 | `marketing-innovations/influencer-crm.js` | **PASS-F** | 2 | `status, list` | clean_require_and_functional |
| 33 | `marketing-innovations/media-forge.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 34 | `marketing-innovations/metrics.js` | **PASS-F** | 2 | `status` | clean_require_and_functional |
| 35 | `marketing-innovations/outbound-publisher.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 36 | `marketing-innovations/outreach-sentiment.js` | **PASS-F** | 1 | `score` | clean_require_and_functional |
| 37 | `marketing-innovations/self-innovation-loop.js` | **FAIL-F** | 4 | `getStatus, tick` | intervals_on_require(1), fs_write_on_require(6) |
| 38 | `marketing-innovations/viral-amplifier.js` | **PASS-F** | 3 | `getStatus` | clean_require_and_functional |
| 39 | `marketing-innovations/viral-coefficient-monitor.js` | **FAIL-F** | 6 | `getStatus, status, tick` | intervals_on_require(2), fs_write_on_require(6) |
| 40 | `marketing-innovations/viral-feed-sse.js` | **PASS-F** | 1 | `status` | clean_require_and_functional |
| 41 | `marketing-innovations/waitlist-mechanic.js` | **PASS-F** | 1 | `summary` | clean_require_and_functional |
| 42 | `moat-engine.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 43 | `opportunityRadar.js` | **PASS-P** | 1 | `getStats` | missing_npm_dep_in_sandbox: axios, axios |
| 44 | `predictive-market-intelligence.js` | **FAIL-F** | 3 | `getStatus, process, init` | intervals_on_require(1) |
| 45 | `referralEngine.js` | **PASS-F** | 1 | `createReferral, getReferralByCode` | clean_require_and_functional |
| 46 | `retention-engine.js` | **PASS-P** | 1 | `getStatus, analyze` | missing_npm_dep_in_sandbox: express, express |
| 47 | `search-console-bridge.js` | **PASS-F** | 2 | `getStatus` | clean_require_and_functional |
| 48 | `sentiment-analysis-engine.js` | **FAIL-F** | 3 | `getStatus, process, init` | intervals_on_require(1) |
| 49 | `site-creator.js` | **PASS-F** | 2 | `getStatus, process, init` | clean_require_and_functional |
| 50 | `social-gravity-os.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 51 | `social-orchestrator/dashboard.js` | **PASS-F** | 1 | `renderAdminSocialNetwork` | clean_require_and_functional |
| 52 | `social-orchestrator/feature-parity.js` | **PASS-F** | 1 | `new().getStatus, new().validate` | clean_require_and_functional |
| 53 | `social-orchestrator/global-presence.js` | **PASS-F** | 1 | `new().getStatus` | clean_require_and_functional |
| 54 | `social-orchestrator/novel-innovations.js` | **PASS-F** | 1 | `new().getStatus` | clean_require_and_functional |
| 55 | `social-orchestrator/service-broadcast.js` | **FAIL-F** | 5 | `broadcastShelf, worldChannels` | fs_write_on_require(1) |
| 56 | `social-orchestrator/service.js` | **PASS-P** | 1 | `getStatus, run` | missing_npm_dep_in_sandbox: dotenv, dotenv, node-cron, dockerode, axios |
| 57 | `social-orchestrator/social-surface.js` | **FAIL-F** | 3 | `new SocialSurface(), stripTheaterPersonas` | fs_write_on_require(1) |
| 58 | `social-orchestrator/viral-engine.js` | **PASS-F** | 0 | `new().getStatus` | clean_require_and_functional |
| 59 | `social-orchestrator/world-standard.js` | **PASS-F** | 2 | `status, list` | clean_require_and_functional |
| 60 | `socialMediaViralizer.js` | **PASS-P** | 2 | `getStats, init` | missing_npm_dep_in_sandbox: axios, axios, node-cron |
| 61 | `traffic-engine.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 62 | `ui-auto-builder.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 63 | `unicornGrowth.js` | **FAIL-F** | 15 | `getStatus` | intervals_on_require(2) |
| 64 | `vertical-growth-page-engine.js` | **PASS-F** | 2 | `getStatus, run` | clean_require_and_functional |
| 65 | `viral-unification-os.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 66 | `visible-social-os.js` | **PASS-F** | 1 | `getStatus, discovery` | clean_require_and_functional |
| 67 | `world-index-500-seeds.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
