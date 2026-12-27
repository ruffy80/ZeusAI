# Wave 4 Execution — Cluster C (Commerce, Payments, Billing, Pricing & ZACC) Tier-1 Functional Probe Report

- **Work Plan Item:** `WP-012` (prep: `WP-011`, `docs/wave4-cluster-f-c-k-prep.md`)
- **Issue:** [#1327](https://github.com/ruffy80/ZeusAI/issues/1327)
- **Generated:** 2026-12-27T10:35:41.126Z · **Node:** v22.23.5 · **`node_modules` present:** `false` (sandbox)
- **Safety:** Isolated child process per module (6s timeout), `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`, extended method blocklist, network mocked, FS writes redirected to `os.tmpdir()`.

## Summary

| Metric | Count |
|---|---:|
| Total probed | 111 |
| **PASS-F** (clean require + functional proof) | **90** |
| **PASS-P** (clean require, needs `node_modules` or config/fixture for full proof) | **11** |
| **FAIL-F** (require-time side effect, load failure, or unhandled functional error) | **10** |
| Unsafe calls executed | 0 |

## FAIL-F Defects (10)

| # | Module | Reason |
|---:|---|---|
| 4 | `ai-product-generator.js` | intervals_on_require(1) |
| 8 | `ai_future_innovations/universalValueLedger.js` | functional_error: init: engine.registerHook is not a function |
| 24 | `commercial-layer.js` | intervals_on_require(1) |
| 36 | `live-pricing-broker.js` | intervals_on_require(1) |
| 47 | `paymentGateway.js` | functional_error: getStats: Cannot convert object to primitive value |
| 51 | `priceNegotiator.js` | intervals_on_require(1) |
| 52 | `product-offerings.js` | intervals_on_require(1) |
| 69 | `tenant-billing.js` | intervals_on_require(1) |
| 72 | `unicornEconomy.js` | intervals_on_require(1) |
| 73 | `unicornTreasury.js` | intervals_on_require(2) |

## Full Per-Module Results (111)

| # | Module | Verdict | Require (ms) | Calls / Evidence | Notes / Reason |
|---:|---|---|---:|---|---|
| 1 | `abandoned-checkout-recovery.js` | **PASS-F** | 2 | `getStatus` | clean_require_and_functional |
| 2 | `ai-marketplace.js` | **PASS-F** | 0 | `addModule, getModules` | clean_require_and_functional |
| 3 | `ai-personalized-pricing-auto.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 4 | `ai-product-generator.js` | **FAIL-F** | 4 | `getStatus, process, init` | intervals_on_require(1) |
| 5 | `ai-sales-closer-pro.js` | **PASS-F** | 5 | `getStatus, run` | clean_require_and_functional |
| 6 | `ai-sales-closer.js` | **PASS-F** | 1 | `getStatus, process, init` | clean_require_and_functional |
| 7 | `aiNegotiator.js` | **PASS-P** | 1 | `getStatus, process, getStats` | missing_npm_dep_in_sandbox: natural, natural, sentiment |
| 8 | `ai_future_innovations/universalValueLedger.js` | **FAIL-F** | 0 | `-` | functional_error: init: engine.registerHook is not a function |
| 9 | `autoRevenue.js` | **PASS-F** | 4 | `exports_object` | clean_require_and_functional |
| 10 | `autonomous-recurring-revenue-engine/index.js` | **PASS-F** | 9 | `getStatus, health` | clean_require_and_functional |
| 11 | `autonomous-treasury-reconciler/index.js` | **PASS-F** | 5 | `getStatus, health` | clean_require_and_functional |
| 12 | `autonomous-wealth-engine.js` | **PASS-F** | 2 | `getStatus, process, init` | clean_require_and_functional |
| 13 | `autonomousMAdvisor.js` | **PASS-F** | 1 | `getStatus, getStats` | clean_require_and_functional |
| 14 | `autonomousMoneyMachine.js` | **PASS-F** | 2 | `getStatus, status` | clean_require_and_functional |
| 15 | `billing-engine.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: axios, axios, node-cron, express, better-sqlite3 |
| 16 | `billion-revenue-activation-os.js` | **PASS-F** | 1 | `getStatus, init` | clean_require_and_functional |
| 17 | `btc-wallet-truth.js` | **PASS-F** | 1 | `configuredOwnerBtc, invoiceOwnerBtc` | clean_require_and_functional |
| 18 | `btcInvoiceLedger.js` | **PASS-F** | 1 | `getInvoice, usdToSats` | clean_require_and_functional |
| 19 | `btcPaymentVerifier.js` | **PASS-F** | 3 | `isEligibleTx, seenKey` | clean_require_and_functional |
| 20 | `businessBlueprint.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 21 | `capital-protection.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 22 | `closed-loop-commerce-os.js` | **PASS-F** | 2 | `getStatus, process, run` | clean_require_and_functional |
| 23 | `commerce-bond-loop-os.js` | **PASS-F** | 1 | `getStatus, score, discovery` | clean_require_and_functional |
| 24 | `commercial-layer.js` | **FAIL-F** | 4 | `mount` | intervals_on_require(1) |
| 25 | `creditSystem.js` | **PASS-F** | 1 | `getUsage, addUsage` | clean_require_and_functional |
| 26 | `customer-success-autopilot.js` | **PASS-F** | 3 | `getStatus, run, tick` | clean_require_and_functional |
| 27 | `customerHealth.js` | **PASS-F** | 1 | `computeHealthScore, getBulkHealthScores` | clean_require_and_functional |
| 28 | `earn-then-lease.js` | **PASS-P** | 1 | `setProbes, clearProbes` | no_safe_callable_or_empty_output |
| 29 | `enterprise-deal-desk.js` | **PASS-F** | 4 | `getStatus` | clean_require_and_functional |
| 30 | `enterpriseSales.js` | **PASS-F** | 0 | `getStatus, init` | clean_require_and_functional |
| 31 | `globalMonetizationMesh.js` | **PASS-F** | 2 | `getStatus, summary, quote` | clean_require_and_functional |
| 32 | `improvements-pack/revenue-dashboard.js` | **PASS-F** | 1 | `buildSummary` | clean_require_and_functional |
| 33 | `innovation/globalTrustLedger.js` | **PASS-F** | 2 | `getStatus, verify` | clean_require_and_functional |
| 34 | `integrations/module-marketplace.js` | **PASS-F** | 0 | `getStatus, init` | clean_require_and_functional |
| 35 | `investor-engine.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 36 | `live-pricing-broker.js` | **FAIL-F** | 4 | `getStatus` | intervals_on_require(1) |
| 37 | `live-service-preview.js` | **PASS-F** | 1 | `generateLivePreview` | clean_require_and_functional |
| 38 | `maAdvisor.js` | **PASS-F** | 1 | `getStats` | clean_require_and_functional |
| 39 | `merchant-trust-standard.js` | **PASS-F** | 1 | `getStatus, discovery, mountRoutes` | clean_require_and_functional |
| 40 | `money-path-causal-twin.js` | **PASS-F** | 1 | `getStatus, tick, discovery` | clean_require_and_functional |
| 41 | `multi-payment-rails.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 42 | `nowPayments.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 43 | `offer-factory.js` | **PASS-F** | 5 | `getStatus` | clean_require_and_functional |
| 44 | `orderManager.js` | **PASS-F** | 1 | `getStatus, list, init` | clean_require_and_functional |
| 45 | `owner-revenue-dashboard.js` | **PASS-F** | 4 | `getStatus, run` | clean_require_and_functional |
| 46 | `paid-delivery.js` | **PASS-F** | 1 | `writePaidDelivery, queueDeliveryEmail` | clean_require_and_functional |
| 47 | `paymentGateway.js` | **FAIL-F** | 1 | `-` | functional_error: getStats: Cannot convert object to primitive value |
| 48 | `paymentSystems.js` | **PASS-F** | 1 | `exports_object` | clean_require_and_functional |
| 49 | `pnl-time-machine.js` | **PASS-F** | 2 | `getStatus, process` | clean_require_and_functional |
| 50 | `price-autotuner.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 51 | `priceNegotiator.js` | **FAIL-F** | 2 | `getPrice, getPriceSync` | intervals_on_require(1) |
| 52 | `product-offerings.js` | **FAIL-F** | 6 | `mount` | intervals_on_require(1) |
| 53 | `productCatalog.js` | **PASS-F** | 1 | `getStatus, list, init` | clean_require_and_functional |
| 54 | `profit-attribution.js` | **PASS-F** | 2 | `new ProfitAttributionService()` | clean_require_and_functional |
| 55 | `profit-autopilot.js` | **PASS-F** | 2 | `getStatus, process` | clean_require_and_functional |
| 56 | `profit-control-loop.js` | **PASS-F** | 20 | `getStatus` | clean_require_and_functional |
| 57 | `profit-optimization-engine.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 58 | `revenue-autopilot.js` | **PASS-F** | 3 | `status` | clean_require_and_functional |
| 59 | `revenue-conversion-auto.js` | **PASS-F** | 1 | `recordPaidEvent, getMetrics` | clean_require_and_functional |
| 60 | `revenue-flywheel.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 61 | `revenueModules.js` | **PASS-F** | 1 | `getTotalRevenue, getAllStatus` | clean_require_and_functional |
| 62 | `safe-catalog-overlay.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 63 | `serviceCatalog.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 64 | `serviceMarketplace.js` | **PASS-P** | 1 | `exports_object` | missing_npm_dep_in_sandbox: axios, axios, better-sqlite3, express, node-cron, nodemailer, bcryptjs, natural, sentiment, simple-git, chokidar |
| 65 | `sovereignRevenueRouter.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 66 | `sovereign_innovations/globalValueLedger.js` | **PASS-F** | 1 | `getStatus, getAll` | clean_require_and_functional |
| 67 | `subscription-engine.js` | **PASS-F** | 2 | `getStatus, create` | clean_require_and_functional |
| 68 | `tax-engine.js` | **PASS-P** | 1 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 69 | `tenant-billing.js` | **FAIL-F** | 5 | `getStatus` | intervals_on_require(1) |
| 70 | `unicorn-sovereign-catalog.js` | **PASS-F** | 1 | `listExpansionProducts, getById` | clean_require_and_functional |
| 71 | `unicorn-vertical-demand-engine.js` | **PASS-F** | 1 | `getStatus` | clean_require_and_functional |
| 72 | `unicornEconomy.js` | **FAIL-F** | 3 | `getStatus` | intervals_on_require(1) |
| 73 | `unicornTreasury.js` | **FAIL-F** | 16 | `getStatus` | intervals_on_require(2) |
| 74 | `unit-economics-engine.js` | **PASS-P** | 2 | `getStatus` | missing_npm_dep_in_sandbox: express, express |
| 75 | `universalAITrainingMarketplace.js` | **PASS-F** | 2 | `getStatus, getStats` | clean_require_and_functional |
| 76 | `universalMarketNexus.js` | **PASS-P** | 1 | `getStatus, init` | missing_npm_dep_in_sandbox: ccxt, ccxt |
| 77 | `upsell-engine.js` | **PASS-F** | 1 | `stats` | clean_require_and_functional |
| 78 | `whiteLabelEngine.js` | **PASS-F** | 1 | `getTenantBySubdomain, getTenantsByOwner` | clean_require_and_functional |
| 79 | `world-ai-commerce-protocol.js` | **PASS-F** | 1 | `toWacpCatalog, buildOrderEnvelope` | clean_require_and_functional |
| 80 | `world-standard/armed-rails-continuum.js` | **PASS-F** | 1 | `getStatus, discovery` | clean_require_and_functional |
| 81 | `world-standard/attention-revenue-continuum.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 82 | `world-standard/commerce-twin-portable.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 83 | `world-standard/delivery-passport-standard.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 84 | `world-standard/vertical-outcome-machines.js` | **PASS-F** | 2 | `getStatus, discovery` | clean_require_and_functional |
| 85 | `zacc/builder.js` | **PASS-F** | 1 | `new AutoBuilder(), AutoBuilder.status` | clean_require_and_functional |
| 86 | `zacc/catalog-curated.js` | **PASS-F** | 2 | `getCuratedCatalog` | clean_require_and_functional |
| 87 | `zacc/cj-api.js` | **PASS-F** | 1 | `isConfigured, searchProducts` | clean_require_and_functional |
| 88 | `zacc/describe.js` | **PASS-F** | 1 | `template, ai` | clean_require_and_functional |
| 89 | `zacc/fulfillment.js` | **PASS-F** | 8 | `new FulfillmentRouter(), FulfillmentRouter.status` | clean_require_and_functional |
| 90 | `zacc/margin-os.js` | **PASS-F** | 1 | `shopifyTaxOnSale, compareToShopify` | clean_require_and_functional |
| 91 | `zacc/multi.js` | **PASS-F** | 1 | `new MultiInstanceManager(), MultiInstanceManager.status` | clean_require_and_functional |
| 92 | `zacc/notify.js` | **PASS-F** | 1 | `notify, orderPaid` | clean_require_and_functional |
| 93 | `zacc/orders.js` | **PASS-F** | 2 | `new OrderStore(), OrderStore.status` | clean_require_and_functional |
| 94 | `zacc/payments.js` | **PASS-F** | 2 | `exports_object` | clean_require_and_functional |
| 95 | `zacc/pricing.js` | **PASS-F** | 1 | `new PricingEngine(), PricingEngine.status` | clean_require_and_functional |
| 96 | `zacc/product-cover.js` | **PASS-F** | 0 | `renderCoverSvg, coverPath` | clean_require_and_functional |
| 97 | `zacc/profit.js` | **PASS-F** | 1 | `new ProfitMaximizer(), ProfitMaximizer.status` | clean_require_and_functional |
| 98 | `zacc/publisher.js` | **PASS-F** | 8 | `new AutoPublisher(), AutoPublisher.status` | clean_require_and_functional |
| 99 | `zacc/revenue.js` | **PASS-F** | 1 | `new RevenueAutopilot(), RevenueAutopilot.status` | clean_require_and_functional |
| 100 | `zacc/scraper.js` | **PASS-F** | 4 | `new GlobalScraper(), GlobalScraper.status` | clean_require_and_functional |
| 101 | `zacc/shipping.js` | **PASS-F** | 1 | `quote` | clean_require_and_functional |
| 102 | `zacc/store.js` | **PASS-F** | 1 | `load, save` | clean_require_and_functional |
| 103 | `zacc/suppliers/cj.js` | **PASS-F** | 2 | `capabilities, discovery` | clean_require_and_functional |
| 104 | `zacc/suppliers/contract.js` | **PASS-F** | 1 | `envArmed, capabilityMatrix` | clean_require_and_functional |
| 105 | `zacc/suppliers/index.js` | **PASS-F** | 5 | `discovery` | clean_require_and_functional |
| 106 | `zacc/suppliers/printful.js` | **PASS-F** | 1 | `capabilities, discovery` | clean_require_and_functional |
| 107 | `zacc/suppliers/printify.js` | **PASS-F** | 2 | `capabilities, discovery` | clean_require_and_functional |
| 108 | `zacc/suppliers/webhook.js` | **PASS-F** | 1 | `capabilities, discovery` | clean_require_and_functional |
| 109 | `zacc/util.js` | **PASS-F** | 0 | `now, clamp` | clean_require_and_functional |
| 110 | `zacc/world-continuum.js` | **PASS-F** | 2 | `status` | clean_require_and_functional |
| 111 | `zacc/world-feeds.js` | **PASS-F** | 2 | `pullWorldFeeds, fromDummyJson` | clean_require_and_functional |
