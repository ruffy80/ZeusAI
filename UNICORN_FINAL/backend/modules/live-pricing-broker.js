// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-28T11:58:17.533Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// live-pricing-broker.js
// Additive live-pricing broker that combines:
//   - serviceMarketplace.getAllServices()  → catalogue
//   - dynamicPricing.getPrice(id)          → AI-negotiated USD price per service
//   - paymentGateway.getBitcoinRate()      → live BTC/USD rate (refresh 60s)
// and publishes a unified snapshot consumable both as a JSON pull
// (GET /api/pricing/live) and a Server-Sent-Events push stream
// (GET /api/pricing/live/stream).
//
// This module is strictly ADDITIVE — it does not replace, mutate or hide
// any existing endpoint or payload shape. It is safe to disable via
// LIVE_PRICING_DISABLED=1 (broker becomes a no-op).
// =====================================================================
'use strict';

const EventEmitter = require('events');

// Lazy/defensive requires so a missing dep can never crash boot.
// `marketplace` is loaded on first use to avoid a circular-dependency warning:
// serviceMarketplace.loadServices() itself walks ./modules/* and pulls this
// file in BEFORE marketplace.module.exports has finished assigning
// `getAllServices`. Loading it lazily breaks the cycle without changing the
// runtime contract.
let marketplace = null;
function _marketplace() {
  if (marketplace) return marketplace;
  try { marketplace = require('./serviceMarketplace'); } catch (_) { marketplace = null; }
  return marketplace;
}
let dynamicPricing = null;
let paymentGateway = null;
let aiNegotiator = null;
try { dynamicPricing = require('./dynamic-pricing'); }   catch (_) {}
try { paymentGateway = require('./paymentGateway'); }    catch (_) {}
try { aiNegotiator   = require('./aiNegotiator'); }      catch (_) {}

// Default 5s so site mirrors backend price moves within the Unicorn↔site SLA.
// Override with LIVE_PRICING_REFRESH_MS (ms). Floor 2s to avoid stampeding BTC APIs.
const REFRESH_MS = Math.max(2000, Number(process.env.LIVE_PRICING_REFRESH_MS || 5_000));
const SATS_PER_BTC = 100_000_000;
// Bitcoin pays COMMERCE_BTC_DISCOUNT_PCT under the list price (default
// 10%), matching checkout in sovereign-commerce.js. priceBtc/btc/sats
// are amounts payable, never the full-list conversion.
const BTC_DISCOUNT_PCT = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));

class LivePricingBroker extends EventEmitter {
  constructor() {
    super();
    // NOTE: `cache` / `cacheTTL` are intentionally retained on the instance.
    // The legacy generator (generate_unicorn_final.js) injects exactly these
    // two assignments after every literal `constructor()` to attach an in-memory
    // cache contract. Keeping them here makes the file stable across any
    // future regeneration pass (otherwise the regenerator silently rewrites
    // the constructor and breaks the syntax). They are also reserved for the
    // upcoming local snapshot caching path; the broker currently caches the
    // snapshot in `_snapshot` directly.
    this.cache = new Map();
    this.cacheTTL = 60000;
    this.setMaxListeners(0);
    this._snapshot = {
      btcRate: { rate: 0, currency: 'USD', source: 'init', updatedAt: null },
      services: [],
      items: [],
      negotiator: { total: 0, active: 0, completed: 0, expired: 0 },
      updatedAt: new Date().toISOString(),
      refreshMs: REFRESH_MS,
    };
    this._timer = null;
    this._refreshing = false;
  }

  getSnapshot() { return this._snapshot; }

  /** IAK/mesh contract — never throws. Honest health (never fake a live stream). */
  getStatus() {
    const snap = this._snapshot || {};
    const rate = snap.btcRate && Number(snap.btcRate.rate);
    const disabled = String(process.env.LIVE_PRICING_DISABLED || '') === '1';
    const running = !!this._timer;
    const serviceCount = Array.isArray(snap.services) ? snap.services.length : 0;
    const itemCount = Array.isArray(snap.items) ? snap.items.length : 0;
    const hasRate = Number(rate) > 0;
    let health;
    let ok;
    let note;
    if (disabled) {
      // Intentional off — not a mesh fault.
      health = 'observe';
      ok = true;
      note = 'LIVE_PRICING_DISABLED';
    } else if (!running) {
      // Autostart skipped (e.g. NODE_ENV=test) — observe-healthy, not degraded spam.
      health = 'observe';
      ok = true;
      note = 'not_started';
    } else if (serviceCount === 0 && itemCount === 0 && !hasRate) {
      health = 'degraded';
      ok = false;
      note = 'empty_snapshot';
    } else {
      health = 'ok';
      ok = true;
    }
    return {
      ok,
      module: 'live-pricing-broker',
      name: 'Live Pricing Broker',
      running,
      refreshMs: snap.refreshMs || REFRESH_MS,
      serviceCount,
      itemCount,
      btcRate: rate || 0,
      btcSource: (snap.btcRate && snap.btcRate.source) || null,
      updatedAt: snap.updatedAt || null,
      health,
      disabled,
      note: note || undefined,
      timestamp: new Date().toISOString(),
    };
  }

  subscribe(cb) {
    this.on('snapshot', cb);
    // immediate hydration
    try { cb(this._snapshot); } catch (_) {}
    return () => this.off('snapshot', cb);
  }

  async _refresh() {
    if (this._refreshing) return;
    this._refreshing = true;
    try {
      // 1) BTC rate (live, with built-in fallback in paymentGateway).
      // Bound the await — under CI / egress flakes axios timeouts can stall
      // far past their configured 2.5s and pin `_refreshing` forever.
      let btcRate = this._snapshot.btcRate;
      if (paymentGateway && typeof paymentGateway.getBitcoinRate === 'function') {
        try {
          btcRate = await Promise.race([
            paymentGateway.getBitcoinRate(),
            new Promise((resolve) => setTimeout(() => resolve(btcRate), 3000)),
          ]);
        } catch (_) { /* keep last */ }
      }
      const rate = Number(btcRate && btcRate.rate) || 0;

      // 2) Catalogue snapshot
      const services = [];
      const seen = new Set();

      // 2a) From the marketplace registry (primary source of truth for the UI).
      // Skip under NODE_ENV=test unless LIVE_PRICING_LOAD_MARKETPLACE=1 —
      // lazy-requiring serviceMarketplace walks every backend module and can
      // block the event loop for minutes (TTS 120s kills).
      const allowMarketplace = process.env.NODE_ENV !== 'test'
        || process.env.LIVE_PRICING_LOAD_MARKETPLACE === '1';
      const _mp = allowMarketplace ? _marketplace() : null;
      if (_mp && typeof _mp.getAllServices === 'function') {
        try {
          for (const s of _mp.getAllServices()) {
            const id = String(s.id);
            seen.add(id);
            const dp = dynamicPricing && typeof dynamicPricing.getPrice === 'function'
              ? safeGetPrice(dynamicPricing, id)
              : null;
            const usd = dp && Number.isFinite(dp.finalPrice) ? dp.finalPrice : Number(s.price) || 0;
            services.push(buildEntry({
              id, name: s.name, category: s.category, description: s.description,
              basePrice: dp ? dp.basePrice : (Number(s.basePrice) || usd),
              usd, dp, rate,
            }));
          }
        } catch (_) { /* swallow */ }
      }

      // 2b) From the dynamic-pricing engine (plans like starter/pro/enterprise)
      if (dynamicPricing && dynamicPricing.BASE_PRICES) {
        for (const id of Object.keys(dynamicPricing.BASE_PRICES)) {
          if (seen.has(id)) continue;
          const dp = safeGetPrice(dynamicPricing, id);
          if (!dp) continue;
          services.push(buildEntry({
            id, name: prettyName(id), category: 'Plan',
            description: `Live-priced ${prettyName(id)} plan`,
            basePrice: dp.basePrice,
            usd: dp.finalPrice,
            dp, rate,
          }));
        }
      }

      // 3) Negotiator stats (informational)
      let negotiator = this._snapshot.negotiator;
      if (aiNegotiator && typeof aiNegotiator.getStats === 'function') {
        try { negotiator = aiNegotiator.getStats(); } catch (_) {}
      }

      this._snapshot = {
        btcRate,
        services,
        // Alias consumed by `UNICORN_FINAL/src/site/v2/shell.js` (`_loadCatalog`
        // SSR enrichment) and `src/site/v2/client.js` (`applyPricingSnapshot`
        // SSE consumer). Both look for `snap.items` — without this alias the
        // live AI-negotiated price never reaches the site and the page shows
        // the static seed price instead. `services` is retained unchanged for
        // back-compat with existing internal consumers (sovereign-extensions,
        // sovereign-commerce, src/index.js mergeBackendServicesIntoCatalogue).
        items: services,
        negotiator,
        updatedAt: new Date().toISOString(),
        refreshMs: REFRESH_MS,
      };
      this.emit('snapshot', this._snapshot);
    } finally {
      this._refreshing = false;
    }
  }

  start() {
    if (this._timer || process.env.LIVE_PRICING_DISABLED === '1') return;
    // initial async refresh
    this._refresh().catch(() => {});
    this._timer = setInterval(() => { this._refresh().catch(() => {}); }, REFRESH_MS);
    if (typeof this._timer.unref === 'function') this._timer.unref();
  }

  stop() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  }
}

function safeGetPrice(dp, id) {
  try { return dp.getPrice(id); } catch (_) { return null; }
}

function prettyName(id) {
  return String(id)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function buildEntry({ id, name, category, description, basePrice, usd, dp, rate }) {
  const safeUsd = Math.max(0, Math.round(Number(usd) * 100) / 100);
  const btcPayUsd = Math.round(safeUsd * (100 - BTC_DISCOUNT_PCT)) / 100;
  const btc = rate > 0 ? Math.round((btcPayUsd / rate) * 1e8) / 1e8 : null; // 8-decimal BTC payable
  const sats = rate > 0 ? Math.round((btcPayUsd / rate) * SATS_PER_BTC) : null;
  const listPriceBtc = rate > 0 ? Math.round((safeUsd / rate) * 1e8) / 1e8 : null;
  const baseNum = Number(basePrice) || safeUsd;
  const deltaPct = baseNum > 0
    ? Math.round(((safeUsd - baseNum) / baseNum) * 1000) / 10
    : 0;
  return {
    id,
    name,
    category: category || 'AI',
    description: description || '',
    basePrice: baseNum,
    usd: safeUsd,
    btc,
    sats,
    // Aliases consumed by the site SSR (`UNICORN_FINAL/src/site/v2/shell.js`
    // `_loadCatalog`) and by the live SSE consumer (`src/site/v2/client.js`
    // `applyPricingSnapshot`). Both expect `priceUsd`/`priceBtc` on every
    // item; without these aliases the AI-negotiated price never reaches the
    // page (the SSR enrichment falls through to the static seed price and
    // the SSE pricing stream becomes a silent no-op). We retain `usd`/`btc`
    // for back-compat with existing internal consumers.
    priceUsd: safeUsd,
    priceBtc: btc,
    // snake_case aliases mirror the documented HTTP contract for the
    // per-service pricing endpoint (`GET /api/pricing/<serviceId>` →
    // `{ price_usd, price_btc, … }`, see backend/index.js:5772-5773 and
    // DYNAMIC-PRICING-INTEGRATED.md). client.js:358/380 reads
    // `it.priceUsd || it.price_usd` (and the same for btc), so emitting
    // both makes the SSE snapshot interchangeable with the HTTP response
    // for any downstream consumer that already targets the HTTP shape.
    price_usd: safeUsd,
    price_btc: btc,
    btcPayUsd,
    btc_pay_usd: btcPayUsd,
    btcDiscountPct: BTC_DISCOUNT_PCT,
    listPriceBtc,
    deltaPct,
    demandFactor: dp ? dp.demandFactor : null,
    surgeActive: dp ? dp.surgeActive : null,
    discountApplied: dp ? dp.discountApplied : null,
    peakHours: dp ? dp.peakHours : null,
    serviceFactor: dp ? dp.serviceFactor : null,
    currency: 'USD',
    btcCurrency: 'BTC',
    updatedAt: new Date().toISOString(),
  };
}

const broker = new LivePricingBroker();
// Autostart in backend contexts. Skip when:
//   • the *site* entrypoint is require.main (SSR used to stall by pulling
//     serviceMarketplace → every backend module)
//   • LIVE_PRICING_DISABLED=1
//   • NODE_ENV=test without LIVE_PRICING_AUTOSTART=1 (unit tests must not
//     pin the event loop on a cold marketplace walk / BTC fan-out)
const __brokerMain = require.main && String(require.main.filename || '');
const __isSiteEntry = /[/\\]src[/\\]index\.js$/.test(__brokerMain);
const __skipAutostart = __isSiteEntry
  || process.env.LIVE_PRICING_DISABLED === '1'
  || (process.env.NODE_ENV === 'test' && process.env.LIVE_PRICING_AUTOSTART !== '1');
if (!__skipAutostart) {
  broker.start();
}
module.exports = broker;
module.exports.buildEntry = buildEntry;
module.exports.LivePricingBroker = LivePricingBroker;
