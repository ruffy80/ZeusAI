// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-06-12T18:09:30.849Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// priceNegotiator.js — single source for profitable, dynamic product pricing.
// Uses Unicorn dynamic-pricing when available and enforces a hard minimum
// profit floor (>= 30%) per mapped product cost.

const dynamicPricing = (() => {
  try { return require('./dynamic-pricing'); } catch (_) { return null; }
})();

const PRODUCT_ALIASES = Object.freeze({
  'website-audit': 'instant-website-audit',
  'brand-logo-kit': 'instant-logo-kit',
  'pitch-deck': 'instant-pitch-deck',
  'seo-content-pack': 'instant-seo-content-pack',
  'landing-page': 'instant-landing-page',
  'brand-name-icon': 'instant-product-naming',
  'email-onboarding': 'instant-email-sequence',
  'business-launch': 'professional-saas-mvp',
  'decima-inkathon': 'enterprise-decima-inkathon',
});

const BASE_COST_USD = Object.freeze({
  'website-audit': 15,
  'brand-logo-kit': 10,
  'pitch-deck': 20,
  'seo-content-pack': 35,
  'landing-page': 25,
  'brand-name-icon': 8,
  'email-onboarding': 12,
  'business-launch': 50,
  'decima-inkathon': 80,

  'instant-website-audit': 15,
  'instant-logo-kit': 10,
  'instant-pitch-deck': 20,
  'instant-seo-content-pack': 35,
  'instant-landing-page': 25,
  'instant-product-naming': 8,
  'instant-email-sequence': 12,
  'score-full-report': 22.31,
  'professional-saas-mvp': 50,
  'enterprise-decima-inkathon': 80,
});

const BASE_BTC_HINT = Object.freeze({
  'website-audit': 0.00035,
  'brand-logo-kit': 0.00022,
  'pitch-deck': 0.00048,
  'seo-content-pack': 0.00085,
  'landing-page': 0.00060,
  'brand-name-icon': 0.00018,
  'email-onboarding': 0.00028,
  'business-launch': 0.00120,
  'decima-inkathon': 0.00190,
});

const PROFIT_MARGIN = 1.30;

// Bitcoin pays COMMERCE_BTC_DISCOUNT_PCT under the USD quote (default
// 10%), matching checkout in sovereign-commerce.js and the display
// layers fixed in PR1. quote.btc is the amount payable in BTC, never
// the full-list conversion; the full-list figure is listBtc.
const BTC_DISCOUNT_PCT = Math.max(0, Math.min(50, +(process.env.COMMERCE_BTC_DISCOUNT_PCT || 10)));
function btcPayUsd(usd) {
  const cents = Math.round(Number(usd) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round(cents * (100 - BTC_DISCOUNT_PCT) / 100) / 100;
}

function resolveProductId(rawId) {
  const requested = String(rawId || '').trim();
  if (!requested) return { requested: 'unknown', serviceId: 'unknown' };
  return { requested, serviceId: PRODUCT_ALIASES[requested] || requested };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function readCatalogPrice(row) {
  if (!row) return 0;
  const n = Number(row.priceUSD != null ? row.priceUSD : (row.priceUsd != null ? row.priceUsd : row.price));
  return n > 0 ? n : 0;
}

function catalogFloor(serviceId) {
  const id = String(serviceId || '');
  if (!id || id === 'unknown') return 0;
  const mods = [
    '../../src/commerce/instant-catalog',
    '../../src/commerce/enterprise-catalog',
    '../../src/commerce/unified-catalog',
    '../../src/commerce/money-catalog',
  ];
  for (const spec of mods) {
    try {
      const mod = require(spec);
      if (mod && typeof mod.byId === 'function') {
        const hit = readCatalogPrice(mod.byId(id));
        if (hit > 0) return hit;
      }
      if (mod && typeof mod.all === 'function') {
        const row = (mod.all() || []).find((item) => item && item.id === id);
        const hit = readCatalogPrice(row);
        if (hit > 0) return hit;
      }
    } catch (err) {
      catalogFloor.lastError = String(err && err.message || err);
    }
  }
  return 0;
}

function getPriceSync(productId, context = {}) {
  const ids = resolveProductId(productId);
  const cost = Number(BASE_COST_USD[ids.requested] || BASE_COST_USD[ids.serviceId] || 0);
  const minUsd = cost > 0 ? round2(cost * PROFIT_MARGIN) : 0;

  let usd = 0;
  let source = 'fallback';
  let baseSource = null;
  let engineError = null;
  const floor = catalogFloor(ids.serviceId) || catalogFloor(ids.requested);
  const quoted = Number(context.quotedUsd);
  if (Number.isFinite(quoted) && quoted > 0) {
    usd = round2(quoted);
    source = 'priceNegotiator';
    baseSource = 'quoted';
  } else if (dynamicPricing && typeof dynamicPricing.getPrice === 'function') {
    const opts = {
      userId: context.userId || null,
      coupon: context.coupon || null,
    };
    const explicit = Number(context.basePrice);
    const basePrice = explicit > 0 ? explicit : floor;
    if (basePrice > 0) opts.basePrice = basePrice;
    try {
      const q = dynamicPricing.getPrice(ids.serviceId, opts);
      const fromEngine = Number(q && q.finalPrice);
      baseSource = q && q.baseSource || null;
      if (fromEngine > 0 && baseSource !== 'fallback-default') {
        usd = round2(fromEngine);
        source = 'dynamic-pricing';
      }
    } catch (err) {
      engineError = String(err && err.message || err);
    }
  }

  if (!(usd > 0) && floor > 0) {
    usd = round2(floor);
    source = 'catalog-floor';
  }
  if (!(usd > 0)) usd = minUsd || 34.99;
  if (minUsd > 0 && usd < minUsd) usd = minUsd;

  let btc = null;
  let listBtc = null;
  const payUsd = btcPayUsd(usd);
  const rate = Number(context.btcRate || 0);
  if (rate > 0) {
    btc = (payUsd / rate).toFixed(8);
    listBtc = (usd / rate).toFixed(8);
  } else {
    const fallbackBase = Number(BASE_BTC_HINT[ids.requested] || BASE_BTC_HINT[ids.serviceId] || 0);
    const fallbackList = fallbackBase > 0 ? (fallbackBase * PROFIT_MARGIN) : 0.00050;
    listBtc = fallbackList.toFixed(8);
    btc = (fallbackList * (100 - BTC_DISCOUNT_PCT) / 100).toFixed(8);
    source += '-btc-fallback';
  }

  const known = floor > 0 || minUsd > 0 || baseSource === 'quoted' || (baseSource && baseSource !== 'fallback-default');
  return {
    ok: known === true && !engineError,
    error: engineError || (known ? null : 'no_catalog_price'),
    productId: ids.requested,
    serviceId: ids.serviceId,
    usd: round2(usd),
    btc,
    btcPayUsd: payUsd,
    listBtc,
    btcDiscountPct: BTC_DISCOUNT_PCT,
    listUsd: floor > 0 ? floor : null,
    profitMargin: PROFIT_MARGIN,
    source,
    baseSource,
    btcRate: rate > 0 ? rate : null,
  };
}

function getPrice(productId, context = {}) {
  return Promise.resolve(getPriceSync(productId, context));
}

module.exports = { getPrice, getPriceSync, PROFIT_MARGIN, resolveProductId, BTC_DISCOUNT_PCT, btcPayUsd };
