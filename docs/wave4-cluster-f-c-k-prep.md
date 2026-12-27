# Wave 4 Preparation — Clusters F+C+K Canonical Inventory and Tier-1 Probe Plan

> **Status:** CANONICAL PREP (WP-011) · **Issue:** [#1327](https://github.com/ruffy80/ZeusAI/issues/1327) · **Branch:** `agent/antigravity/wp-011-012-fck-prep-probes`
> **Commercial-value execution order:** **Cluster C** (Commerce/Payments/Billing, 111) → **Cluster F** (Growth/Marketing/SEO/Social, 67) → **Cluster K** (Connectors/Integrations/APIs/Notifications, 34).

## Executive Summary

- **Registry total (MREG/1.0):** 926 entries (2 `live`, 127 `prototype`, 460 `dormant`, 337 `shim`).
- **Already covered by prior waves:** Wave 1 (A+G, 45), Wave 2 (B, 30), Wave 3 (D+E, 184).
- **F+C+K deduplicated canonical denominator:** **212** real dormant modules:
  - **Cluster C (Commerce / Payments / Billing / Pricing / ZACC):** **111** modules (Priority 1 — highest commercial value)
  - **Cluster F (Growth / Marketing / SEO / Content / Social / Academy):** **67** modules (Priority 2)
  - **Cluster K (Connectors / Integrations / APIs / Notifications / Cloud):** **34** modules (Priority 3)
- **Separated non-real rows (excluded from probing & promotion):** **5** alias files resolving into F/C/K targets (listed in §4) + **144** virtual pool-worker rows (`AdaptiveModule01-82`, `Engine1-62`).
- **Excluded remaining dormant modules (105):** Reserved for WP-013/WP-014 (Clusters H+I+J: Infra/Deploy/Runtime/Tenants/Legal/Verticals) and WP-015 (Cluster Z: opaque names).

## Mandatory Tier-1 Probe Safety Protocol (WP-012)

1. **Process isolation:** One isolated Node child process per module (6s timeout), env `DISABLE_SELF_MUTATION=1 SELF_CONSTRUCTION_APPLY=0 NODE_ENV=test ZEUS_AUTONOMY_PAUSED=1`.
2. **Zero side effects on `require()` (Criterion 5):** Any module starting `setInterval`, firing network requests, binding sockets, or writing outside `os.tmpdir()` on plain `require()` fails (`FAIL-F`) and gets an individual repair issue.
3. **Extended method blocklist:** Never invoke methods matching `restart|shutdown|reload|stop|delete|drop|send|pay|transfer|pm2Restart|closeServer|exit|nowpayments|paypal`.
4. **External & FS isolation:** Mock `fetch`/`http`/`https`; redirect data writes to `os.tmpdir()`; never touch `UNICORN_FINAL/data/**`.
5. **Per-cluster reporting:** Results for C, F, and K are recorded in separate cluster reports (never merged into one undifferentiated result).

## 1. Cluster C — Commerce, Payments, Billing, Pricing & ZACC (111 modules)

| # | Module (`backend/modules/...`) | Export Hint | Tier-1 Probe Plan | Safety Flags |
|---:|---|---|---|---|
| 1 | `abandoned-checkout-recovery.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 2 | `ai-marketplace.js` | `{ addModule, getModules, addReview }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 3 | `ai-personalized-pricing-auto.js` | `new AIPersonalizedPricing()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 4 | `ai-product-generator.js` | `{ process, getStatus, init, name: 'ai-product-generator' }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon` |
| 5 | `ai-sales-closer-pro.js` | `{ name: NAME, buildPipeline, getStatus, run }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 6 | `ai-sales-closer.js` | `{ process, getStatus, init, addDeal, name: 'ai-sales-closer'` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 7 | `aiNegotiator.js` | `new AINegotiator()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 8 | `ai_future_innovations/universalValueLedger.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 9 | `autoRevenue.js` | `new AutoRevenueEngine()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 10 | `autonomous-recurring-revenue-engine/index.js` | `arre` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 11 | `autonomous-treasury-reconciler/index.js` | `reconciler` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 12 | `autonomous-wealth-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 13 | `autonomousMAdvisor.js` | `instance` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 14 | `autonomousMoneyMachine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 15 | `billing-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, extended-blocklist` |
| 16 | `billion-revenue-activation-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 17 | `btc-wallet-truth.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 18 | `btcInvoiceLedger.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 19 | `btcPaymentVerifier.js` | `{ createPaymentVerifier, isEligibleTx, seenKey, loadSeenOutp` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 20 | `businessBlueprint.js` | `new BusinessBlueprint()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 21 | `capital-protection.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 22 | `closed-loop-commerce-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 23 | `commerce-bond-loop-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 24 | `commercial-layer.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 25 | `creditSystem.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 26 | `customer-success-autopilot.js` | `{ name: NAME, snapshot, tick, buildHealthFor, getStatus, run` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 27 | `customerHealth.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 28 | `earn-then-lease.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 29 | `enterprise-deal-desk.js` | `{ name: NAME, buildQuote, getStatus, run }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 30 | `enterpriseSales.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 31 | `globalMonetizationMesh.js` | `{ listMarketplaces, reach, summary, listings, publishProduct` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 32 | `improvements-pack/revenue-dashboard.js` | `{ buildSummary, toCsv }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 33 | `innovation/globalTrustLedger.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 34 | `integrations/module-marketplace.js` | `{ name: 'module-marketplace', init, getStatus, refreshCatalo` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 35 | `investor-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 36 | `live-pricing-broker.js` | `broker` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, extended-blocklist` |
| 37 | `live-service-preview.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 38 | `maAdvisor.js` | `new MAndAAdvisor()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 39 | `merchant-trust-standard.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 40 | `money-path-causal-twin.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 41 | `multi-payment-rails.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 42 | `nowPayments.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 43 | `offer-factory.js` | `{ name: NAME, title: TITLE, domain: DOMAIN, bundle, listRece` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 44 | `orderManager.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 45 | `owner-revenue-dashboard.js` | `{ name: NAME, snapshot, getStatus, run }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 46 | `paid-delivery.js` | `{ writePaidDelivery, queueDeliveryEmail, deliveryDir, isMock` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 47 | `paymentGateway.js` | `new PaymentGateway()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 48 | `paymentSystems.js` | `new PaymentSystems()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 49 | `pnl-time-machine.js` | `{ name: NAME, configure, getStatus, process: runAction, runA` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 50 | `price-autotuner.js` | `{ start, stop, tuneOnce, getStatus, isEnabled, FLOOR_MULT, C` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 51 | `priceNegotiator.js` | `{ getPrice, getPriceSync, PROFIT_MARGIN, resolveProductId, B` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 52 | `product-offerings.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 53 | `productCatalog.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 54 | `profit-attribution.js` | `service` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 55 | `profit-autopilot.js` | `{ name: NAME, configure, start, refresh, getStatus, process:` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 56 | `profit-control-loop.js` | `loop` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 57 | `profit-optimization-engine.js` | `{ optimize, router, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 58 | `revenue-autopilot.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 59 | `revenue-conversion-auto.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 60 | `revenue-flywheel.js` | `{ name: NAME, configure, start, stop, runCycle, getStatus, L` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 61 | `revenueModules.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon` |
| 62 | `safe-catalog-overlay.js` | `{ PROTOCOL, enrichCatalogItem, getStatus, loadNotes }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 63 | `serviceCatalog.js` | `{ attachSource, list, listSync, byId, count, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 64 | `serviceMarketplace.js` | `new ServiceMarketplace()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, extended-blocklist` |
| 65 | `sovereignRevenueRouter.js` | `{ route, totals, recent, verifyReceipt, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 66 | `sovereign_innovations/globalValueLedger.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 67 | `subscription-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 68 | `tax-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 69 | `tenant-billing.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 70 | `unicorn-sovereign-catalog.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 71 | `unicorn-vertical-demand-engine.js` | `{ VERTICALS, record, getStatus, name: 'unicorn-vertical-dema` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 72 | `unicornEconomy.js` | `{ start, getStatus, getPulse, getBus, forceTick }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 73 | `unicornTreasury.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 74 | `unit-economics-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 75 | `universalAITrainingMarketplace.js` | `instance` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 76 | `universalMarketNexus.js` | `_umn` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon` |
| 77 | `upsell-engine.js` | `{ name: NAME, configure, recommend, stats, registerRoutes }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 78 | `whiteLabelEngine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 79 | `world-ai-commerce-protocol.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 80 | `world-standard/armed-rails-continuum.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 81 | `world-standard/attention-revenue-continuum.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 82 | `world-standard/commerce-twin-portable.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 83 | `world-standard/delivery-passport-standard.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 84 | `world-standard/vertical-outcome-machines.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 85 | `zacc/builder.js` | `{ AutoBuilder, deliveryFor }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 86 | `zacc/catalog-curated.js` | `{ CURATED_PRODUCTS, getCuratedCatalog }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 87 | `zacc/cj-api.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 88 | `zacc/describe.js` | `{ template, ai }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 89 | `zacc/fulfillment.js` | `{ FulfillmentRouter, CJ_SETUP_URL }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 90 | `zacc/margin-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 91 | `zacc/multi.js` | `{ MultiInstanceManager, DEFAULT_NICHES }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 92 | `zacc/notify.js` | `{ notify, orderPaid, orderManualNeeded, orderShipped }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 93 | `zacc/orders.js` | `{ OrderStore, STATUSES, STORE_FILE }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 94 | `zacc/payments.js` | `{ BtcPayments }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 95 | `zacc/pricing.js` | `{ PricingEngine, REPRICE_INTERVAL_MS }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 96 | `zacc/product-cover.js` | `{ renderCoverSvg, coverPath }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 97 | `zacc/profit.js` | `{ ProfitMaximizer, computeRetailUsd, computeNetProfitUsd, MI` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 98 | `zacc/publisher.js` | `{ AutoPublisher }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 99 | `zacc/revenue.js` | `{ RevenueAutopilot }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 100 | `zacc/scraper.js` | `{ GlobalScraper, SEED_PRODUCTS }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 101 | `zacc/shipping.js` | `{ quote, zoneFor, ZONES }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 102 | `zacc/store.js` | `{ load, save, STATE_FILE, SCHEMA_VERSION }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 103 | `zacc/suppliers/cj.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 104 | `zacc/suppliers/contract.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 105 | `zacc/suppliers/index.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 106 | `zacc/suppliers/printful.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 107 | `zacc/suppliers/printify.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 108 | `zacc/suppliers/webhook.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch` |
| 109 | `zacc/util.js` | `{ OWNER_BTC, now, clamp, rng, hash32, slug, shortId, pick, r` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 110 | `zacc/world-continuum.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 111 | `zacc/world-feeds.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |

## 2. Cluster F — Growth, Marketing, SEO, Content, Social & Academy (67 modules)

| # | Module (`backend/modules/...`) | Export Hint | Tier-1 Probe Plan | Safety Flags |
|---:|---|---|---|---|
| 1 | `academy/certificates.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 2 | `academy/index.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 3 | `academy/lessons.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 4 | `academy/routes.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 5 | `academy/signals.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 6 | `academy/tutor.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 7 | `acquisition-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 8 | `auto-marketing.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 9 | `auto-trend-analyzer.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 10 | `autoViralGrowth.js` | `new AutoViralGrowth()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 11 | `brand-spectrum-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 12 | `conversion-intelligence-layer.js` | `{ name: NAME, buildFunnel, getStatus, run }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 13 | `conversion-truth-layer.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 14 | `expansion-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 15 | `funnel-intelligence.js` | `{ name: NAME, record, summary, visitors, productYield, flush` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 16 | `global-referral-loop.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 17 | `growth-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 18 | `improvements-pack/funnel-tracker.js` | `{ track, summary, STAGES, FUNNEL_FILE }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 19 | `innovation/neuroUx.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 20 | `lead-intelligence.js` | `{ name: NAME, configure, scoreLead, pipeline, stats, registe` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 21 | `marketAnalytics.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 22 | `marketing-innovations/admin-toggle.js` | `{ set, get, isEnabled, listFlags, status, KNOWN, _resetForTe` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 23 | `marketing-innovations/affiliate-revenue.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 24 | `marketing-innovations/attribution.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 25 | `marketing-innovations/bandit-optimizer.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 26 | `marketing-innovations/content-multichannel.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 27 | `marketing-innovations/dashboard.js` | `{ render, status }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 28 | `marketing-innovations/engagement-bot.js` | `{ processInbound, whitelist, blacklist, isWhitelisted, isBla` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 29 | `marketing-innovations/growth-experiments.js` | `{ create, pickVariant, track, close, list, get, status, _res` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 30 | `marketing-innovations/i18n-amplifier.js` | `{ pickLocale, t, localizeVariant, listLocales, dictKeys, sta` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 31 | `marketing-innovations/index.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 32 | `marketing-innovations/influencer-crm.js` | `{ add, setStatus, draftOutreach, list, status, TIERS, _reset` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 33 | `marketing-innovations/media-forge.js` | `{ buildOgCard, buildAndCache, loadCached, status }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 34 | `marketing-innovations/metrics.js` | `{ snapshot, toProm, status }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 35 | `marketing-innovations/outbound-publisher.js` | `{ publish, broadcast, status, recent, enabledPlatforms, _res` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 36 | `marketing-innovations/outreach-sentiment.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 37 | `marketing-innovations/self-innovation-loop.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 38 | `marketing-innovations/viral-amplifier.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 39 | `marketing-innovations/viral-coefficient-monitor.js` | `{ tick, sampleNow, evaluate, start, stop, status, getStatus:` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 40 | `marketing-innovations/viral-feed-sse.js` | `{ attach, emit, status, _resetForTests }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 41 | `marketing-innovations/waitlist-mechanic.js` | `{ join, lookup, leaderboard, summary, _resetForTests }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 42 | `moat-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 43 | `opportunityRadar.js` | `new OpportunityRadar()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch` |
| 44 | `predictive-market-intelligence.js` | `{ process, getStatus, init, getPredictions, name: 'predictiv` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon` |
| 45 | `referralEngine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 46 | `retention-engine.js` | `{ analyze, router, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 47 | `search-console-bridge.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 48 | `sentiment-analysis-engine.js` | `{ process, getStatus, init, name: 'sentiment-analysis-engine` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon` |
| 49 | `site-creator.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 50 | `social-gravity-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir` |
| 51 | `social-orchestrator/dashboard.js` | `{ renderAdminSocialNetwork }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 52 | `social-orchestrator/feature-parity.js` | `FeatureParityValidator` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 53 | `social-orchestrator/global-presence.js` | `GlobalPresence` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch` |
| 54 | `social-orchestrator/novel-innovations.js` | `NovelInnovationGenerator` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 55 | `social-orchestrator/service-broadcast.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 56 | `social-orchestrator/service.js` | `{ start, stop, run, getStatus, name: 'service' }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 57 | `social-orchestrator/social-surface.js` | `surface` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 58 | `social-orchestrator/viral-engine.js` | `ViralEngine` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 59 | `social-orchestrator/world-standard.js` | `engine` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 60 | `socialMediaViralizer.js` | `new SocialMediaViralizer()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, extended-blocklist` |
| 61 | `traffic-engine.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 62 | `ui-auto-builder.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 63 | `unicornGrowth.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir` |
| 64 | `vertical-growth-page-engine.js` | `{ name: NAME, calcRoi, renderGrowthHtml, getStatus, run }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 65 | `viral-unification-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 66 | `visible-social-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 67 | `world-index-500-seeds.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |

## 3. Cluster K — Connectors, Integrations, APIs, Notifications & Cloud (34 modules)

| # | Module (`backend/modules/...`) | Export Hint | Tier-1 Probe Plan | Safety Flags |
|---:|---|---|---|---|
| 1 | `aethermail-continuum-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 2 | `api-docs.js` | `{ extractRoutes, docsHtml }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 3 | `aws-auto-healer.js` | `{ status, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 4 | `azure-cost-optimizer.js` | `{ status, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 5 | `cloud-providers.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 6 | `cryptoBridge/index.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 7 | `domainAutomationManager.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |
| 8 | `enterprisePartnership.js` | `new EnterprisePartnership()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 9 | `gcp-cost-optimizer.js` | `{ status, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 10 | `giantIntegrationFabric.js` | `{ list, stats, dispatch, getStatus }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 11 | `global-api-gateway.js` | `new GlobalApiGateway()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, extended-blocklist` |
| 12 | `improvements-pack/webhook-idempotency.js` | `{ seenWebhook, status, _resetForTests, STORE_FILE }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 13 | `integrations/cloud-migration-wrapper.js` | `{ name: 'cloud-migration-wrapper', init, getStatus, pickProv` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 14 | `integrations/index.js` | `{ init, getLoaded, MODULES }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 15 | `notificationMesh/bridge.js` | `{ deliverMail, adapt, meshEnabled }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 16 | `notificationMesh/channels/nostr.js` | `{ send, relays, KEY_FILE, publicContent, isPublicSafe }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 17 | `notificationMesh/channels/smtp-fallback.js` | `{ send }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 18 | `notificationMesh/channels/webpush.js` | `{ send, lookupSubscription, loadVapid, VAPID_FILE }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 19 | `notificationMesh/channels/websocket.js` | `{ send, ensureServer, closeServer, port }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 20 | `notificationMesh/index.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 21 | `notificationMesh/receipt.js` | `{ saveReceipt, getReceipt, listReceipts, RECEIPT_FILE }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir` |
| 22 | `notificationMesh/routes.js` | `{ mount }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 23 | `notificationMesh/signing.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, temp-data-dir, extended-blocklist` |
| 24 | `notificationMesh/test.js` | `object/module` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 25 | `score/ledgerBridge.js` | `{ record }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 26 | `score/routes.js` | `{ mount, handleSite, createFromRequest }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 27 | `score/snmBridge.js` | `{ notify, publishNostr }` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 28 | `telegram-credential-continuum.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 29 | `telegram-mobdial-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, temp-data-dir, extended-blocklist` |
| 30 | `telegram-profit-group-os.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, temp-data-dir, extended-blocklist` |
| 31 | `telegram-world-spread.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, extended-blocklist` |
| 32 | `universal-interchain-nexus.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0` |
| 33 | `universalAIConnector.js` | `new UniversalAIConnector()` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, skip-start-daemon, no-network/mock-fetch, extended-blocklist` |
| 34 | `zacAlertChannel.js` | `{` | Plain `require()` isolation + safe read/status/dry-run probe | `DISABLE_SELF_MUTATION=1, SELF_CONSTRUCTION_APPLY=0, no-network/mock-fetch, extended-blocklist` |

## 4. Separated Alias Files Targeting F+C+K (5 excluded shims)

| # | Alias Path | Target Module | Cluster |
|---:|---|---|---|
| 1 | `autonomous-money-machine.js` | `autonomousMoneyMachine.js` | C |
| 2 | `marketing-innovations/modules/marketing-innovations.js` | `marketing-innovations/index.js` | F |
| 3 | `social-orchestrator/index.js` | `social-orchestrator/orchestrator.js` | F |
| 4 | `tenantBilling.js` | `tenant-billing.js` | C |
| 5 | `unicorn-uaic.js` | `universalAIConnector.js` | K |
