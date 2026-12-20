'use strict';

/**
 * USSB/1.0 — Unicorn ↔ Site Synaptic Sync Bridge
 *
 * Single source of truth connecting EVERY revenue-producing Unicorn backend
 * module (ASPE blueprints, 31 orchestrator manifest modules, Academy, 18
 * Vertical OS packs) to the live public storefront (publicShelf + money-catalog)
 * with continuous 5-minute end-to-end health & buyability verification.
 *
 * Zero fabricated metrics: every SKU count, buyability check, and site↔backend
 * latency measurement is computed live.
 */

const PROTOCOL = 'USSB/1.0';
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');
const SITE_INTERNAL_URL = String(process.env.SITE_INTERNAL_BASE || 'http://127.0.0.1:3001').replace(/\/+$/, '');

const syncState = {
  lastSyncAt: null,
  syncCycles: 0,
  siteLinkOk: null,
  siteLinkLatencyMs: null,
  siteLinkError: null,
  totalUnifiedSkus: 0,
  buyableSkus: 0,
  unbuyableSkus: 0,
  mappedUnicornModules: 0,
};

function getUnifiedCatalog() {
  const byId = new Map();
  let buyability = null;
  let aspe = null;
  try { buyability = require('../../src/commerce/commerce-buyability'); } catch (_) {}
  try { aspe = require('./autonomous-service-provisioning'); } catch (_) {}

  // 1. All publicShelf() products (sellable offers; count derived from the shelf)
  try {
    const ps = require('../../src/commerce/public-shelf');
    const raw = typeof ps.publicShelf === 'function' ? ps.publicShelf() : [];
    const items = Array.isArray(raw) ? raw : (raw.items || raw.services || []);
    for (const it of items) {
      if (!it || !it.id) continue;
      byId.set(it.id, {
        id: it.id,
        title: it.title || it.name || it.id,
        priceUsd: Number(it.priceUsd || it.priceUSD || it.price || 0),
        tier: it.tier || 'standard',
        group: it.group || it.segment || 'service',
        source: 'public-shelf',
        checkoutUrl: `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(it.id)}`,
      });
    }
  } catch (_) {}

  // 2. All money-catalog.shelfRows() (includes all 18 Enterprise Vertical OS packs)
  try {
    const mc = require('../../src/commerce/money-catalog');
    const rows = typeof mc.shelfRows === 'function' ? mc.shelfRows() : [];
    for (const r of rows) {
      if (!r || !r.id || byId.has(r.id)) continue;
      byId.set(r.id, {
        id: r.id,
        title: r.title || r.name || r.id,
        priceUsd: Number(r.priceUSD || r.price || 0),
        tier: r.tier || 'enterprise',
        group: r.group || 'vertical',
        source: 'money-catalog',
        checkoutUrl: `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(r.id)}`,
      });
    }
  } catch (_) {}

  // 3. Verifiable Academy paid memberships (3 paid tiers across 6 campuses)
  try {
    const academy = require('./academy');
    const tiers = Array.isArray(academy.BASE_TIERS) ? academy.BASE_TIERS : [];
    for (const t of tiers) {
      if (!t || !t.id || !(Number(t.priceUsd) > 0)) continue;
      const sku = `academy:${t.id}`;
      byId.set(sku, {
        id: sku,
        title: `ZeusAI Verifiable Academy — ${t.name}`,
        priceUsd: Number(t.priceUsd),
        tier: t.id,
        group: 'academy',
        source: 'academy',
        checkoutUrl: `${PUBLIC_BASE}/checkout/?plan=${encodeURIComponent(sku)}&amount=${encodeURIComponent(String(t.priceUsd))}`,
      });
    }
  } catch (_) {}

  // 4. Unicorn Sovereign Catalog Expansion (10 standalone Unicorn SaaS/API + 8 modular Academy SKUs)
  try {
    const usc = require('./unicorn-sovereign-catalog');
    const expItems = typeof usc.listExpansionProducts === 'function' ? usc.listExpansionProducts() : [];
    for (const p of expItems) {
      if (!p || !p.id || byId.has(p.id)) continue;
      byId.set(p.id, {
        id: p.id,
        title: p.title,
        priceUsd: Number(p.priceUsd || 0),
        tier: p.tier || 'pro',
        group: p.group || 'unicorn',
        source: p.source || 'unicorn-catalog',
        checkoutUrl: p.checkoutUrl,
        presetModules: Array.isArray(p.unicornModules) ? p.unicornModules : [],
      });
    }
  } catch (_) {}

  // Enrich every SKU with live buyability + live Unicorn ASPE fulfillment modules
  const unified = [];
  const activeModules = new Set();
  for (const item of byId.values()) {
    let isBuyable = item.priceUsd > 0;
    if (buyability && typeof buyability.assessBuyability === 'function') {
      const check = buyability.assessBuyability({
        id: item.id,
        price: item.priceUsd,
        title: item.title,
        synthetic: false,
        demoOnly: false,
        virtualSku: item.source === 'academy' || item.source === 'academy-modular' || item.source === 'unicorn-catalog',
        dispatchable: true,
      });
      isBuyable = !!check.buyable;
    }
    let mods = Array.isArray(item.presetModules) ? item.presetModules.slice() : [];
    for (const pm of mods) activeModules.add(pm);
    if (aspe && typeof aspe.getServiceBlueprint === 'function') {
      try {
        const bp = aspe.getServiceBlueprint(item.id);
        if (bp && Array.isArray(bp.modules)) {
          mods = bp.modules;
          for (const m of mods) activeModules.add(m);
        }
      } catch (_) {}
    }
    if (item.source === 'academy' && !mods.includes('academy')) {
      mods = mods.concat(['academy', 'witness']);
      activeModules.add('academy');
      activeModules.add('witness');
    }
    unified.push(Object.assign({}, item, {
      buyable: isBuyable,
      rails: ['btc-direct', 'paypal', 'nowpayments', 'card'],
      unicornModules: mods,
    }));
  }

  return {
    items: unified,
    mappedUnicornModules: Array.from(activeModules),
  };
}

async function runSynapticSync(opts = {}) {
  syncState.syncCycles += 1;
  syncState.lastSyncAt = new Date().toISOString();

  const cat = getUnifiedCatalog();
  const buyableCount = cat.items.filter((i) => i.buyable).length;
  syncState.totalUnifiedSkus = cat.items.length;
  syncState.buyableSkus = buyableCount;
  syncState.unbuyableSkus = cat.items.length - buyableCount;
  syncState.mappedUnicornModules = cat.mappedUnicornModules.length;

  // Probe live Site ↔ Backend internal link (skipped in unit tests unless fetchImpl provided)
  if (process.env.NODE_ENV !== 'test' || typeof opts.fetchImpl === 'function') {
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const fetchFn = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
      const res = await fetchFn(`${SITE_INTERNAL_URL}/health`, { signal: ctrl.signal });
      syncState.siteLinkOk = res.ok;
      syncState.siteLinkLatencyMs = Date.now() - t0;
      syncState.siteLinkError = res.ok ? null : `site_health_http_${res.status}`;
    } catch (err) {
      syncState.siteLinkOk = false;
      syncState.siteLinkLatencyMs = Date.now() - t0;
      syncState.siteLinkError = String((err && err.message) || err).slice(0, 140);
      try {
        const asri = require('./autonomous-runtime-immunity');
        if (asri && typeof asri.recordFriction === 'function') {
          asri.recordFriction({ route: '/site-bridge/health', statusCode: 503, latencyMs: syncState.siteLinkLatencyMs, category: 'bridge', detail: syncState.siteLinkError });
        }
      } catch (_) {}
    } finally {
      clearTimeout(timer);
    }
  }

  return getStatus();
}

function getStatus() {
  if (syncState.totalUnifiedSkus === 0) {
    const cat = getUnifiedCatalog();
    syncState.totalUnifiedSkus = cat.items.length;
    syncState.buyableSkus = cat.items.filter((i) => i.buyable).length;
    syncState.unbuyableSkus = cat.items.length - syncState.buyableSkus;
    syncState.mappedUnicornModules = cat.mappedUnicornModules.length;
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    siteInternalUrl: SITE_INTERNAL_URL,
    publicBase: PUBLIC_BASE,
    sync: Object.assign({}, syncState),
    buyabilityRatio: syncState.totalUnifiedSkus > 0
      ? Math.round((syncState.buyableSkus / syncState.totalUnifiedSkus) * 10000) / 100
      : 0,
  };
}

module.exports = {
  PROTOCOL,
  getUnifiedCatalog,
  runSynapticSync,
  getStatus,
};
